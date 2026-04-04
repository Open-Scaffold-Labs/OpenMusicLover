import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

/**
 * GET /api/search?q=radiohead
 * Universal search across artists, albums, stories, concerts, events, venues
 * Returns aggregated results grouped by type
 */
router.get('/', async (req, res) => {
  try {
    const { q } = req.query;

    // Return empty results if query is too short
    if (!q || q.trim().length < 2) {
      return res.json({
        artists: [],
        catalogArtists: [],
        albums: [],
        stories: [],
        concerts: [],
        events: [],
        venues: [],
      });
    }

    const searchTerm = `%${q.trim()}%`;
    const userId = req.user.id;

    // Execute all searches in parallel
    const [
      artistsRes,
      catalogRes,
      albumsRes,
      storiesRes,
      concertsRes,
      eventsRes,
      venuesRes,
    ] = await Promise.all([
      // Personal collection artists
      query(
        `
        SELECT a.id, a.name,
               COALESCE(a.image_url, ca.image_url) AS image_url,
               COALESCE(a.genres, ca.genre_tags) AS genres,
               'collection' AS source
        FROM oml_artists a
        LEFT JOIN oml_catalog_artists ca ON a.catalog_artist_id = ca.id
        WHERE a.user_id = $1 AND a.name ILIKE $2
        ORDER BY a.name ASC
        LIMIT 5
      `,
        [userId, searchTerm]
      ),

      // Catalog artists
      query(
        `
        SELECT id, name, image_url,
               primary_genre AS genre,
               'catalog' AS source
        FROM oml_catalog_artists
        WHERE name ILIKE $1
        ORDER BY collector_count DESC
        LIMIT 8
      `,
        [searchTerm]
      ),

      // Albums from personal collection (join to artists for artist name)
      query(
        `
        SELECT al.id, al.title, a.name AS artist_name,
               al.cover_url AS image_url
        FROM oml_albums al
        LEFT JOIN oml_artists a ON al.artist_id = a.id
        WHERE al.user_id = $1 AND (al.title ILIKE $2 OR a.name ILIKE $2)
        ORDER BY al.title ASC
        LIMIT 5
      `,
        [userId, searchTerm]
      ),

      // Stories
      query(
        `
        SELECT id, title, category,
               created_at AS "createdAt"
        FROM oml_stories
        WHERE user_id = $1 AND (title ILIKE $2 OR content ILIKE $2)
        ORDER BY created_at DESC
        LIMIT 5
      `,
        [userId, searchTerm]
      ),

      // Concerts from personal collection (join to artists for artist name)
      query(
        `
        SELECT c.id, a.name AS artist_name, c.venue, c.city,
               c.concert_date AS "concertDate"
        FROM oml_concerts c
        LEFT JOIN oml_artists a ON c.artist_id = a.id
        WHERE c.user_id = $1 AND (a.name ILIKE $2 OR c.venue ILIKE $2 OR c.city ILIKE $2)
        ORDER BY c.concert_date DESC
        LIMIT 5
      `,
        [userId, searchTerm]
      ),

      // Upcoming events
      query(
        `
        SELECT e.id, e.title, e.artist_name,
               e.event_date AS "eventDate",
               v.name AS venue_name, v.city AS venue_city
        FROM oml_events e
        JOIN oml_venues v ON v.id = e.venue_id
        WHERE (e.title ILIKE $1 OR e.artist_name ILIKE $1 OR v.name ILIKE $1)
        AND e.event_date >= CURRENT_DATE
        ORDER BY e.event_date ASC
        LIMIT 5
      `,
        [searchTerm]
      ),

      // Venues
      query(
        `
        SELECT id, name, city, country,
               venue_type AS "venueType"
        FROM oml_venues
        WHERE name ILIKE $1 OR city ILIKE $1
        ORDER BY name ASC
        LIMIT 8
      `,
        [searchTerm]
      ),
    ]);

    res.json({
      artists: artistsRes.rows,
      catalogArtists: catalogRes.rows,
      albums: albumsRes.rows,
      stories: storiesRes.rows,
      concerts: concertsRes.rows,
      events: eventsRes.rows,
      venues: venuesRes.rows,
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ error: 'Search failed' });
  }
});

export default router;
