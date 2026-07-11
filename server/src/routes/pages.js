import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// ============================================================
// Fan Graph Phase 2 — artist/venue pages as social actors,
// page claiming, verified attendance badges, review prompts.
// ============================================================

// GET /api/pages/artist/:id — artist page payload
router.get('/artist/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const artistId = parseInt(req.params.id);

    const artistRes = await query(
      `SELECT id, name, image_url, primary_genre, genre_tags, bio
       FROM oml_catalog_artists WHERE id = $1`,
      [artistId]
    );
    if (artistRes.rows.length === 0) return res.status(404).json({ error: 'Artist not found' });
    const artist = artistRes.rows[0];

    const [followers, following, events, claim] = await Promise.all([
      query(`SELECT COUNT(*)::int AS n FROM oml_follows WHERE followee_type = 'artist' AND followee_id = $1`, [artistId]),
      query(`SELECT 1 FROM oml_follows WHERE follower_id = $1 AND followee_type = 'artist' AND followee_id = $2`, [userId, artistId]),
      query(
        `SELECT e.id, e.title, e.event_date, e.start_time,
           v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
           MIN(es.price) AS min_price
         FROM oml_events e
         JOIN oml_venues v ON v.id = e.venue_id
         LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
         WHERE LOWER(e.artist_name) = LOWER($1) AND e.event_date >= CURRENT_DATE
         GROUP BY e.id, v.id
         ORDER BY e.event_date ASC LIMIT 20`,
        [artist.name]
      ),
      query(
        `SELECT status, role FROM oml_page_claims
         WHERE entity_type = 'artist' AND entity_id = $1 AND status = 'approved' LIMIT 1`,
        [artistId]
      ),
    ]);

    res.json({
      page: artist,
      entity_type: 'artist',
      followers: followers.rows[0].n,
      viewer_following: following.rows.length > 0,
      upcoming_events: events.rows,
      claimed: claim.rows.length > 0,
    });
  } catch (err) {
    console.error('Error loading artist page:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/pages/venue/:id — venue page payload
router.get('/venue/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const venueId = parseInt(req.params.id);

    const venueRes = await query(
      `SELECT id, name, city, state, address, capacity, venue_type, image_url, website
       FROM oml_venues WHERE id = $1`,
      [venueId]
    );
    if (venueRes.rows.length === 0) return res.status(404).json({ error: 'Venue not found' });

    const [followers, following, events, claim] = await Promise.all([
      query(`SELECT COUNT(*)::int AS n FROM oml_follows WHERE followee_type = 'venue' AND followee_id = $1`, [venueId]),
      query(`SELECT 1 FROM oml_follows WHERE follower_id = $1 AND followee_type = 'venue' AND followee_id = $2`, [userId, venueId]),
      query(
        `SELECT e.id, e.title, e.artist_name, e.event_date, e.start_time,
           MIN(es.price) AS min_price
         FROM oml_events e
         LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
         WHERE e.venue_id = $1 AND e.event_date >= CURRENT_DATE
         GROUP BY e.id
         ORDER BY e.event_date ASC LIMIT 20`,
        [venueId]
      ),
      query(
        `SELECT status FROM oml_page_claims
         WHERE entity_type = 'venue' AND entity_id = $1 AND status = 'approved' LIMIT 1`,
        [venueId]
      ),
    ]);

    res.json({
      page: venueRes.rows[0],
      entity_type: 'venue',
      followers: followers.rows[0].n,
      viewer_following: following.rows.length > 0,
      upcoming_events: events.rows,
      claimed: claim.rows.length > 0,
    });
  } catch (err) {
    console.error('Error loading venue page:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/pages/claim — request ownership of an artist/venue page
router.post('/claim', async (req, res) => {
  try {
    const userId = req.user.id;
    const { entity_type: entityType, entity_id: entityId, role = 'owner', note } = req.body || {};
    if (!['artist', 'venue'].includes(entityType) || !entityId) {
      return res.status(400).json({ error: 'entity_type (artist|venue) and entity_id are required' });
    }

    const table = entityType === 'artist' ? 'oml_catalog_artists' : 'oml_venues';
    const target = await query(`SELECT id FROM ${table} WHERE id = $1`, [entityId]);
    if (target.rows.length === 0) return res.status(404).json({ error: `${entityType} not found` });

    const result = await query(
      `INSERT INTO oml_page_claims (entity_type, entity_id, user_id, role, note)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (entity_type, entity_id, user_id) DO UPDATE SET note = EXCLUDED.note
       RETURNING *`,
      [entityType, entityId, userId, role, note || null]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error claiming page:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/pages/claims/:id/review — approve/reject a claim (admin only)
router.put('/claims/:id/review', async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const { status } = req.body || {};
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'status must be approved or rejected' });
    }
    const result = await query(
      `UPDATE oml_page_claims SET status = $1, reviewed_at = NOW() WHERE id = $2 RETURNING *`,
      [status, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Claim not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error reviewing claim:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/pages/me/badges — verified attendance badges from real orders
router.get('/me/badges', async (req, res) => {
  try {
    const userId = req.user.id;
    const statsRes = await query(
      `SELECT
         COUNT(DISTINCT o.event_id)::int AS shows_attended,
         COUNT(DISTINCT e.venue_id)::int AS venues_visited,
         COUNT(DISTINCT v.state)::int AS states_visited,
         COUNT(DISTINCT LOWER(e.artist_name))::int AS artists_seen
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE o.user_id = $1 AND o.status = 'confirmed' AND e.event_date < CURRENT_DATE`,
      [userId]
    );
    const upcoming = await query(
      `SELECT COUNT(DISTINCT o.event_id)::int AS n
       FROM oml_orders o JOIN oml_events e ON e.id = o.event_id
       WHERE o.user_id = $1 AND o.status = 'confirmed' AND e.event_date >= CURRENT_DATE`,
      [userId]
    );
    const s = statsRes.rows[0];

    const badges = [];
    if (s.shows_attended >= 1) badges.push({ id: 'first_show', label: 'First Show', tier: 'bronze' });
    if (s.shows_attended >= 10) badges.push({ id: 'ten_shows', label: '10 Shows Verified', tier: 'silver' });
    if (s.shows_attended >= 50) badges.push({ id: 'fifty_shows', label: '50 Shows Verified', tier: 'gold' });
    if (s.venues_visited >= 5) badges.push({ id: 'venue_hopper', label: '5 Venues', tier: 'bronze' });
    if (s.venues_visited >= 20) badges.push({ id: 'venue_collector', label: '20 Venues', tier: 'silver' });
    if (s.states_visited >= 3) badges.push({ id: 'road_tripper', label: '3 States', tier: 'silver' });
    if (s.artists_seen >= 25) badges.push({ id: 'scene_regular', label: '25 Artists Live', tier: 'gold' });

    res.json({ verified: s, upcoming_shows: upcoming.rows[0].n, badges });
  } catch (err) {
    console.error('Error loading badges:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/pages/me/review-prompts — attended shows with no review yet
router.get('/me/review-prompts', async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await query(
      `SELECT DISTINCT e.id, e.title, e.artist_name, e.event_date,
         v.name AS venue_name, v.city AS venue_city, v.state AS venue_state
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE o.user_id = $1 AND o.status = 'confirmed'
         AND e.event_date < CURRENT_DATE
         AND e.event_date > CURRENT_DATE - INTERVAL '30 days'
         AND NOT EXISTS (
           SELECT 1 FROM oml_posts p
           WHERE p.user_id = $1 AND p.type IN ('review', 'was_there')
             AND p.entity_type = 'event' AND p.entity_id = e.id
         )
       ORDER BY e.event_date DESC
       LIMIT 5`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error loading review prompts:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
