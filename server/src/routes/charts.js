import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// GET /api/charts/trending — trending artists based on collection activity
router.get('/trending', async (req, res) => {
  try {
    // Trending = most-added artists in last 30 days across all users
    const result = await query(`
      SELECT
        ca.id AS catalog_id,
        ca.name,
        ca.image_url,
        ca.genres,
        COUNT(DISTINCT a.user_id) AS collector_count,
        COUNT(DISTINCT a.user_id) FILTER (WHERE a.created_at > NOW() - INTERVAL '30 days') AS recent_adds
      FROM oml_catalog_artists ca
      LEFT JOIN oml_artists a ON LOWER(a.name) = LOWER(ca.name)
      GROUP BY ca.id, ca.name, ca.image_url, ca.genres
      HAVING COUNT(DISTINCT a.user_id) FILTER (WHERE a.created_at > NOW() - INTERVAL '30 days') > 0
      ORDER BY recent_adds DESC, collector_count DESC
      LIMIT 20
    `);

    res.json({
      source: 'catalog_activity',
      updated_at: new Date().toISOString(),
      artists: result.rows.map((r, i) => ({
        rank: i + 1,
        catalog_id: r.catalog_id,
        name: r.name,
        image_url: r.image_url,
        genres: r.genres,
        collector_count: parseInt(r.collector_count),
        recent_adds: parseInt(r.recent_adds),
      }))
    });
  } catch (err) {
    console.error('Error fetching trending:', err);
    res.status(500).json({ error: 'Failed to fetch trending artists' });
  }
});

// GET /api/charts/top-collected — all-time most collected artists
router.get('/top-collected', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const genre = req.query.genre;

    let genreFilter = '';
    const params = [limit];

    if (genre) {
      genreFilter = `AND ca.genres ILIKE $2`;
      params.push(`%${genre}%`);
    }

    const result = await query(`
      SELECT
        ca.id AS catalog_id,
        ca.name,
        ca.image_url,
        ca.genres,
        ca.bio,
        COUNT(DISTINCT a.user_id) AS collector_count,
        COALESCE(AVG(a.rating), 0) AS avg_rating
      FROM oml_catalog_artists ca
      LEFT JOIN oml_artists a ON LOWER(a.name) = LOWER(ca.name)
      WHERE 1=1 ${genreFilter}
      GROUP BY ca.id, ca.name, ca.image_url, ca.genres, ca.bio
      HAVING COUNT(DISTINCT a.user_id) > 0
      ORDER BY collector_count DESC, avg_rating DESC
      LIMIT $1
    `, params);

    res.json({
      source: 'catalog_collectors',
      genre_filter: genre || null,
      artists: result.rows.map((r, i) => ({
        rank: i + 1,
        catalog_id: r.catalog_id,
        name: r.name,
        image_url: r.image_url,
        genres: r.genres,
        bio: r.bio ? r.bio.substring(0, 200) : null,
        collector_count: parseInt(r.collector_count),
        avg_rating: parseFloat(parseFloat(r.avg_rating).toFixed(1)),
      }))
    });
  } catch (err) {
    console.error('Error fetching top collected:', err);
    res.status(500).json({ error: 'Failed to fetch top collected' });
  }
});

// GET /api/charts/genres — genre breakdown across the community
router.get('/genres', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        TRIM(genre) AS genre,
        COUNT(*) AS artist_count
      FROM oml_catalog_artists ca,
        LATERAL unnest(string_to_array(ca.genres, ',')) AS genre
      WHERE ca.genres IS NOT NULL AND ca.genres != ''
      GROUP BY TRIM(genre)
      ORDER BY artist_count DESC
      LIMIT 30
    `);

    res.json({
      genres: result.rows.map(r => ({
        name: r.genre,
        artist_count: parseInt(r.artist_count),
      }))
    });
  } catch (err) {
    console.error('Error fetching genres:', err);
    res.status(500).json({ error: 'Failed to fetch genres' });
  }
});

// GET /api/charts/hot-events — most-ticketed upcoming events
router.get('/hot-events', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        e.id,
        e.title,
        e.artist_name,
        e.event_date,
        e.image_url,
        e.event_type,
        v.name AS venue_name,
        v.city AS venue_city,
        v.state AS venue_state,
        COALESCE(SUM(es.available), 0) AS total_available,
        COALESCE(MIN(es.price), 0) AS min_price,
        COUNT(DISTINCT o.id) AS tickets_sold
      FROM oml_events e
      JOIN oml_venues v ON v.id = e.venue_id
      LEFT JOIN oml_event_sections es ON es.event_id = e.id
      LEFT JOIN oml_orders o ON o.event_id = e.id AND o.status = 'confirmed'
      WHERE e.event_date >= CURRENT_DATE
        AND e.status = 'active'
        AND e.is_sold_out = false
      GROUP BY e.id, e.title, e.artist_name, e.event_date, e.image_url, e.event_type,
               v.name, v.city, v.state
      ORDER BY tickets_sold DESC, e.event_date ASC
      LIMIT 10
    `);

    res.json({
      events: result.rows.map((r, i) => ({
        rank: i + 1,
        id: r.id,
        title: r.title,
        artist_name: r.artist_name,
        event_date: r.event_date,
        image_url: r.image_url,
        event_type: r.event_type,
        venue_name: r.venue_name,
        venue_city: r.venue_city,
        venue_state: r.venue_state,
        total_available: parseInt(r.total_available),
        min_price: parseFloat(r.min_price),
        tickets_sold: parseInt(r.tickets_sold),
      }))
    });
  } catch (err) {
    console.error('Error fetching hot events:', err);
    res.status(500).json({ error: 'Failed to fetch hot events' });
  }
});

export default router;
