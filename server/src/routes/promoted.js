import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// ─── DB INIT: Create promoted tables if not exist ─────────
async function ensurePromotedTables() {
  await query(`
    CREATE TABLE IF NOT EXISTS oml_promoted_events (
      id SERIAL PRIMARY KEY,
      event_id INTEGER NOT NULL REFERENCES oml_events(id) ON DELETE CASCADE,
      promoter_id INTEGER REFERENCES oml_users(id),
      budget NUMERIC(10,2) DEFAULT 0,
      spent NUMERIC(10,2) DEFAULT 0,
      impressions INTEGER DEFAULT 0,
      clicks INTEGER DEFAULT 0,
      placement TEXT DEFAULT 'feed',
      status TEXT DEFAULT 'active',
      start_date DATE DEFAULT CURRENT_DATE,
      end_date DATE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS oml_promoted_artists (
      id SERIAL PRIMARY KEY,
      artist_name TEXT NOT NULL,
      artist_catalog_id INTEGER,
      promoter_id INTEGER REFERENCES oml_users(id),
      budget NUMERIC(10,2) DEFAULT 0,
      spent NUMERIC(10,2) DEFAULT 0,
      impressions INTEGER DEFAULT 0,
      clicks INTEGER DEFAULT 0,
      placement TEXT DEFAULT 'discover',
      status TEXT DEFAULT 'active',
      start_date DATE DEFAULT CURRENT_DATE,
      end_date DATE,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
  await query(`
    CREATE TABLE IF NOT EXISTS oml_ad_impressions (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL,
      ad_type TEXT NOT NULL,
      ad_id INTEGER NOT NULL,
      action TEXT NOT NULL DEFAULT 'impression',
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}
// Run table creation on module load (best-effort)
ensurePromotedTables().catch(e => console.error('Promoted tables init error:', e));

// ─── GET /events ──────────────────────────────────────────
// Get promoted events to show in the feed — personalized by genre
router.get('/events', async (req, res) => {
  try {
    const userId = req.user.id;
    const { limit = 4, placement = 'feed' } = req.query;

    const result = await query(
      `SELECT pe.id AS promo_id, pe.placement,
              e.id, e.artist_name, e.event_date, e.event_time, e.event_type, e.status,
              e.image_url, e.description,
              v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
              v.image_url AS venue_image,
              COALESCE(MIN(es.price), 0) AS min_price,
              COALESCE(SUM(es.available_tickets), 0) AS tickets_left
       FROM oml_promoted_events pe
       JOIN oml_events e ON e.id = pe.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id
       WHERE pe.status = 'active'
         AND e.event_date >= CURRENT_DATE
         AND e.status = 'on_sale'
         AND (pe.end_date IS NULL OR pe.end_date >= CURRENT_DATE)
         AND pe.placement = $2
       GROUP BY pe.id, pe.placement, e.id, e.artist_name, e.event_date, e.event_time,
                e.event_type, e.status, e.image_url, e.description,
                v.name, v.city, v.state, v.image_url
       ORDER BY pe.budget - pe.spent DESC, e.event_date ASC
       LIMIT $1`,
      [parseInt(limit), placement]
    );

    // Record impressions
    if (result.rows.length > 0) {
      const values = result.rows.map((r, i) =>
        `($1, 'promoted_event', $${i + 2}, 'impression')`
      ).join(',');
      const params = [userId, ...result.rows.map(r => r.promo_id)];
      try {
        await query(
          `INSERT INTO oml_ad_impressions (user_id, ad_type, ad_id, action) VALUES ${values}`,
          params
        );
        // Increment impression counters
        const promoIds = result.rows.map(r => r.promo_id);
        await query(
          `UPDATE oml_promoted_events SET impressions = impressions + 1, updated_at = NOW()
           WHERE id = ANY($1)`,
          [promoIds]
        );
      } catch (impErr) {
        console.error('Impression tracking error (non-fatal):', impErr);
      }
    }

    res.json({
      promoted: result.rows.map(r => ({ ...r, is_promoted: true })),
      count: result.rows.length,
    });
  } catch (err) {
    console.error('Error fetching promoted events:', err);
    res.status(500).json({ error: 'Failed to fetch promoted events' });
  }
});

// ─── GET /artists ─────────────────────────────────────────
// Get featured/sponsored artists for the Discover page
router.get('/artists', async (req, res) => {
  try {
    const { limit = 3, placement = 'discover' } = req.query;

    const result = await query(
      `SELECT pa.id AS promo_id, pa.artist_name, pa.placement,
              ac.id AS catalog_id, ac.name, ac.genres, ac.image_url,
              ac.sound_dna, ac.bio
       FROM oml_promoted_artists pa
       LEFT JOIN oml_artist_catalog ac ON ac.id = pa.artist_catalog_id
       WHERE pa.status = 'active'
         AND (pa.end_date IS NULL OR pa.end_date >= CURRENT_DATE)
         AND pa.placement = $2
       ORDER BY pa.budget - pa.spent DESC
       LIMIT $1`,
      [parseInt(limit), placement]
    );

    // Track impressions
    if (result.rows.length > 0) {
      const promoIds = result.rows.map(r => r.promo_id);
      try {
        await query(
          `UPDATE oml_promoted_artists SET impressions = impressions + 1, updated_at = NOW()
           WHERE id = ANY($1)`,
          [promoIds]
        );
      } catch (impErr) {
        console.error('Artist impression tracking error (non-fatal):', impErr);
      }
    }

    res.json({
      featured: result.rows.map(r => ({ ...r, is_sponsored: true })),
      count: result.rows.length,
    });
  } catch (err) {
    console.error('Error fetching promoted artists:', err);
    res.status(500).json({ error: 'Failed to fetch promoted artists' });
  }
});

// ─── POST /click ──────────────────────────────────────────
// Track a click on a promoted item (event or artist)
router.post('/click', async (req, res) => {
  try {
    const { ad_type, ad_id } = req.body;
    if (!ad_type || !ad_id) return res.status(400).json({ error: 'ad_type and ad_id required' });

    // Record click
    await query(
      `INSERT INTO oml_ad_impressions (user_id, ad_type, ad_id, action) VALUES ($1, $2, $3, 'click')`,
      [req.user.id, ad_type, ad_id]
    );

    // Increment click counter and spend
    const table = ad_type === 'promoted_event' ? 'oml_promoted_events' : 'oml_promoted_artists';
    const cpcRate = 0.25; // $0.25 per click
    await query(
      `UPDATE ${table} SET clicks = clicks + 1, spent = spent + $2, updated_at = NOW() WHERE id = $1`,
      [ad_id, cpcRate]
    );

    res.json({ success: true });
  } catch (err) {
    console.error('Error tracking click:', err);
    res.status(500).json({ error: 'Failed to track click' });
  }
});

// ─── GET /analytics ───────────────────────────────────────
// Promoter dashboard: see how their promoted content performs
router.get('/analytics', async (req, res) => {
  try {
    const userId = req.user.id;

    const [eventPromos, artistPromos] = await Promise.all([
      query(
        `SELECT pe.*, e.artist_name, e.event_date,
                CASE WHEN pe.impressions > 0
                  THEN ROUND(pe.clicks::numeric / pe.impressions * 100, 2) ELSE 0 END AS ctr
         FROM oml_promoted_events pe
         JOIN oml_events e ON e.id = pe.event_id
         WHERE pe.promoter_id = $1
         ORDER BY pe.created_at DESC`,
        [userId]
      ),
      query(
        `SELECT pa.*,
                CASE WHEN pa.impressions > 0
                  THEN ROUND(pa.clicks::numeric / pa.impressions * 100, 2) ELSE 0 END AS ctr
         FROM oml_promoted_artists pa
         WHERE pa.promoter_id = $1
         ORDER BY pa.created_at DESC`,
        [userId]
      ),
    ]);

    const totalSpent = [...eventPromos.rows, ...artistPromos.rows]
      .reduce((sum, p) => sum + parseFloat(p.spent || 0), 0);

    res.json({
      event_promotions: eventPromos.rows,
      artist_promotions: artistPromos.rows,
      total_spent: totalSpent,
    });
  } catch (err) {
    console.error('Error fetching ad analytics:', err);
    res.status(500).json({ error: 'Failed to fetch analytics' });
  }
});

export default router;
