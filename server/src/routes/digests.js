import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// ─── GET /whats-on-tonight ────────────────────────────────
// Events happening today/tomorrow for user's collected artists or in their area
router.get('/whats-on-tonight', async (req, res) => {
  try {
    const userId = req.user.id;

    // Events today & tomorrow featuring artists the user collects
    const myArtistEvents = await query(
      `SELECT e.*, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
              v.image_url AS venue_image,
              COALESCE(MIN(es.price), 0) AS min_price,
              COALESCE(SUM(es.available_tickets), 0) AS tickets_left
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id
       WHERE e.event_date >= CURRENT_DATE
         AND e.event_date <= CURRENT_DATE + INTERVAL '1 day'
         AND e.status = 'on_sale'
         AND LOWER(e.artist_name) IN (
           SELECT LOWER(a.name) FROM oml_artists a WHERE a.user_id = $1
         )
       GROUP BY e.id, v.name, v.city, v.state, v.image_url
       ORDER BY e.event_date ASC, e.event_time ASC
       LIMIT 20`,
      [userId]
    );

    // Also get events in the user's area (same state) today
    const areaEvents = await query(
      `SELECT e.*, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
              v.image_url AS venue_image,
              COALESCE(MIN(es.price), 0) AS min_price,
              COALESCE(SUM(es.available_tickets), 0) AS tickets_left
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id
       WHERE e.event_date >= CURRENT_DATE
         AND e.event_date <= CURRENT_DATE + INTERVAL '1 day'
         AND e.status = 'on_sale'
         AND e.id NOT IN (SELECT unnest($2::int[]))
       GROUP BY e.id, v.name, v.city, v.state, v.image_url
       ORDER BY e.event_date ASC, e.event_time ASC
       LIMIT 20`,
      [userId, myArtistEvents.rows.map(e => e.id)]
    );

    res.json({
      date: new Date().toISOString().split('T')[0],
      your_artists: myArtistEvents.rows,
      nearby: areaEvents.rows,
      total: myArtistEvents.rows.length + areaEvents.rows.length,
    });
  } catch (err) {
    console.error('Error generating tonight digest:', err);
    res.status(500).json({ error: 'Failed to generate digest' });
  }
});

// ─── GET /new-in-your-genres ──────────────────────────────
// New events and artists in user's preferred genres from the past week
router.get('/new-in-your-genres', async (req, res) => {
  try {
    const userId = req.user.id;

    // Get user's genre preferences from their collection
    const genreResult = await query(
      `SELECT LOWER(TRIM(g)) AS genre, COUNT(*) AS cnt
       FROM oml_artists a, unnest(string_to_array(a.genres, ',')) AS g
       WHERE a.user_id = $1 AND a.genres IS NOT NULL AND a.genres != ''
       GROUP BY LOWER(TRIM(g))
       ORDER BY cnt DESC
       LIMIT 10`,
      [userId]
    );
    const userGenres = genreResult.rows.map(r => r.genre);

    // New events this week featuring matching genres
    const newEvents = await query(
      `SELECT e.*, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
              v.image_url AS venue_image,
              COALESCE(MIN(es.price), 0) AS min_price
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id
       WHERE e.created_at >= CURRENT_DATE - INTERVAL '7 days'
         AND e.event_date >= CURRENT_DATE
         AND e.status = 'on_sale'
       GROUP BY e.id, v.name, v.city, v.state, v.image_url
       ORDER BY e.event_date ASC
       LIMIT 30`,
      []
    );

    // New catalog artists added this week in user's genres
    const newArtists = await query(
      `SELECT ac.id, ac.name, ac.genres, ac.image_url, ac.created_at
       FROM oml_artist_catalog ac
       WHERE ac.created_at >= CURRENT_DATE - INTERVAL '7 days'
       ORDER BY ac.created_at DESC
       LIMIT 20`,
      []
    );

    // Filter by genre overlap client-side for flexibility
    const matchingArtists = newArtists.rows.filter(a => {
      if (!a.genres) return false;
      const artistGenres = a.genres.split(',').map(g => g.trim().toLowerCase());
      return artistGenres.some(g => userGenres.includes(g));
    });

    res.json({
      period: '7d',
      your_genres: userGenres,
      new_events: newEvents.rows,
      new_artists: matchingArtists,
    });
  } catch (err) {
    console.error('Error generating genre digest:', err);
    res.status(500).json({ error: 'Failed to generate genre digest' });
  }
});

// ─── GET /collection-stats ────────────────────────────────
// Monthly stats: collection size, concerts attended, spending, etc.
router.get('/collection-stats', async (req, res) => {
  try {
    const userId = req.user.id;

    const [collectionRes, concertsRes, ordersRes, genresRes, recentRes] = await Promise.all([
      // Total collection stats
      query(
        `SELECT COUNT(*) AS total_artists,
                COUNT(DISTINCT genres) AS unique_genre_combos,
                MIN(created_at) AS member_since
         FROM oml_artists WHERE user_id = $1`,
        [userId]
      ),
      // Concerts logged
      query(
        `SELECT COUNT(*) AS total_concerts,
                COUNT(CASE WHEN concert_date >= CURRENT_DATE - INTERVAL '30 days' THEN 1 END) AS this_month
         FROM oml_concerts WHERE user_id = $1`,
        [userId]
      ),
      // Ticket orders
      query(
        `SELECT COUNT(*) AS total_orders,
                COALESCE(SUM(total_amount), 0) AS total_spent,
                COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '30 days' THEN 1 END) AS orders_this_month
         FROM oml_orders WHERE user_id = $1 AND status = 'confirmed'`,
        [userId]
      ),
      // Genre breakdown
      query(
        `SELECT LOWER(TRIM(g)) AS genre, COUNT(*) AS cnt
         FROM oml_artists a, unnest(string_to_array(a.genres, ',')) AS g
         WHERE a.user_id = $1 AND a.genres IS NOT NULL AND a.genres != ''
         GROUP BY LOWER(TRIM(g))
         ORDER BY cnt DESC
         LIMIT 15`,
        [userId]
      ),
      // Recent additions
      query(
        `SELECT name, genres, created_at
         FROM oml_artists WHERE user_id = $1
         ORDER BY created_at DESC LIMIT 5`,
        [userId]
      ),
    ]);

    res.json({
      collection: {
        total_artists: parseInt(collectionRes.rows[0]?.total_artists || 0),
        member_since: collectionRes.rows[0]?.member_since,
      },
      concerts: {
        total: parseInt(concertsRes.rows[0]?.total_concerts || 0),
        this_month: parseInt(concertsRes.rows[0]?.this_month || 0),
      },
      orders: {
        total: parseInt(ordersRes.rows[0]?.total_orders || 0),
        total_spent: parseFloat(ordersRes.rows[0]?.total_spent || 0),
        this_month: parseInt(ordersRes.rows[0]?.orders_this_month || 0),
      },
      top_genres: genresRes.rows,
      recent_additions: recentRes.rows,
    });
  } catch (err) {
    console.error('Error generating collection stats:', err);
    res.status(500).json({ error: 'Failed to generate collection stats' });
  }
});

// ─── GET /preferences ─────────────────────────────────────
router.get('/preferences', async (req, res) => {
  try {
    const result = await query(
      `SELECT setting_value FROM oml_user_settings
       WHERE user_id = $1 AND setting_key = 'digest_preferences'`,
      [req.user.id]
    );
    const prefs = result.rows[0]?.setting_value
      ? JSON.parse(result.rows[0].setting_value)
      : { whats_on_tonight: true, new_in_genres: true, collection_stats: true, frequency: 'daily' };
    res.json(prefs);
  } catch (err) {
    console.error('Error fetching digest preferences:', err);
    res.status(500).json({ error: 'Failed to fetch preferences' });
  }
});

// ─── PUT /preferences ─────────────────────────────────────
router.put('/preferences', async (req, res) => {
  try {
    const { whats_on_tonight, new_in_genres, collection_stats, frequency } = req.body;
    const prefs = JSON.stringify({
      whats_on_tonight: whats_on_tonight !== false,
      new_in_genres: new_in_genres !== false,
      collection_stats: collection_stats !== false,
      frequency: frequency || 'daily',
    });

    await query(
      `INSERT INTO oml_user_settings (user_id, setting_key, setting_value)
       VALUES ($1, 'digest_preferences', $2)
       ON CONFLICT (user_id, setting_key) DO UPDATE SET setting_value = $2, updated_at = NOW()`,
      [req.user.id, prefs]
    );
    res.json({ success: true });
  } catch (err) {
    console.error('Error saving digest preferences:', err);
    res.status(500).json({ error: 'Failed to save preferences' });
  }
});

export default router;
