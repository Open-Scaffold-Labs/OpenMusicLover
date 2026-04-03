import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// Helper: fetch image from iTunes
async function fetchArtistImage(artistName) {
  try {
    const encoded = encodeURIComponent(artistName);
    const res = await fetch(`https://itunes.apple.com/search?term=${encoded}&entity=album&limit=1`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      return data.results[0].artworkUrl100?.replace('100x100', '500x500') || null;
    }
    return null;
  } catch (error) {
    console.error('Error fetching iTunes image:', error);
    return null;
  }
}

// Helper: fetch bio from Wikipedia
async function fetchWikipediaBio(artistName) {
  try {
    const encoded = encodeURIComponent(artistName);
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`);
    if (!res.ok) return { bio: null, url: null, image: null };

    const data = await res.json();

    // Wikipedia returns a redirect page if not found
    if (data.type === 'disambiguation') {
      return { bio: null, url: null, image: null };
    }

    const bio = data.extract || null;
    const url = data.content_urls?.desktop?.page || null;
    const image = data.thumbnail?.source || null;

    return { bio, url, image };
  } catch (error) {
    console.error('Error fetching Wikipedia:', error);
    return { bio: null, url: null, image: null };
  }
}

// Helper: generate slug
function generateSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

// ════════════════════════════════════════════════════════════════
// ROUTE ORDER: These routes must be in this order to avoid conflicts
// Routes with specific paths must come BEFORE generic /:id routes
// ════════════════════════════════════════════════════════════════

// ─── GET /api/artist-catalog/genres/list — List genre taxonomy ───
router.get('/genres/list', async (req, res) => {
  try {
    const topResult = await query(`
      SELECT
        id, name, slug, description, color, sort_order AS "sortOrder"
      FROM oml_genres
      WHERE parent_id IS NULL
      ORDER BY sort_order ASC, name ASC
    `);

    const genres = await Promise.all(
      topResult.rows.map(async (parent) => {
        const childResult = await query(`
          SELECT
            id, name, slug, description, color
          FROM oml_genres
          WHERE parent_id = $1
          ORDER BY name ASC
        `, [parent.id]);

        const countResult = await query(`
          SELECT COUNT(DISTINCT catalog_artist_id) as count
          FROM oml_artist_genres
          WHERE genre_id = $1
        `, [parent.id]);

        return {
          ...parent,
          children: childResult.rows,
          artistCount: parseInt(countResult.rows[0]?.count || 0),
        };
      })
    );

    res.json(genres);
  } catch (error) {
    console.error('Error fetching genres:', error);
    res.status(500).json({ error: 'Failed to fetch genres' });
  }
});

// ─── POST /api/artist-catalog/enrich/:id — Enrich single artist ───
router.post('/enrich/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT * FROM oml_catalog_artists WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const artist = result.rows[0];

    const { bio, url, image } = await fetchWikipediaBio(artist.name);

    let imageUrl = image || artist.image_url;
    if (!imageUrl) {
      imageUrl = await fetchArtistImage(artist.name);
    }

    const updateResult = await query(`
      UPDATE oml_catalog_artists
      SET
        bio = COALESCE($2, bio),
        bio_source = CASE WHEN $2 IS NOT NULL THEN 'wikipedia' ELSE bio_source END,
        wikipedia_url = COALESCE($3, wikipedia_url),
        image_url = COALESCE($4, image_url),
        enrichment_status = 'complete',
        last_enriched = NOW(),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, [id, bio, url, imageUrl]);

    res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('Error enriching artist:', error);
    res.status(500).json({ error: 'Failed to enrich artist' });
  }
});

// ─── POST /api/artist-catalog/enrich-batch — Batch enrich ───
router.post('/enrich-batch', async (req, res) => {
  try {
    const { limit = 50 } = req.body;

    const result = await query(`
      SELECT id, name FROM oml_catalog_artists
      WHERE enrichment_status = 'pending'
      ORDER BY created_at ASC
      LIMIT $1
    `, [limit]);

    const artists = result.rows;
    let enriched = 0;

    for (const artist of artists) {
      try {
        await new Promise(resolve => setTimeout(resolve, 200));

        const { bio, url, image } = await fetchWikipediaBio(artist.name);
        let imageUrl = image;
        if (!imageUrl) {
          imageUrl = await fetchArtistImage(artist.name);
        }

        await query(`
          UPDATE oml_catalog_artists
          SET
            bio = COALESCE($2, bio),
            bio_source = CASE WHEN $2 IS NOT NULL THEN 'wikipedia' ELSE bio_source END,
            wikipedia_url = COALESCE($3, wikipedia_url),
            image_url = COALESCE($4, image_url),
            enrichment_status = 'complete',
            last_enriched = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `, [artist.id, bio, url, imageUrl]);

        enriched++;
      } catch (error) {
        console.error(`Error enriching artist ${artist.id}:`, error);
      }
    }

    res.json({ enriched, total: artists.length });
  } catch (error) {
    console.error('Error batch enriching:', error);
    res.status(500).json({ error: 'Failed to batch enrich' });
  }
});

// ─── POST /api/artist-catalog/seed-from-events — Create catalog from events ───
router.post('/seed-from-events', async (req, res) => {
  try {
    const eventsResult = await query(`
      SELECT DISTINCT artist_name FROM oml_events WHERE artist_name IS NOT NULL
      ORDER BY artist_name ASC
    `);

    let created = 0;
    let linked = 0;

    for (const row of eventsResult.rows) {
      const artistName = row.artist_name;
      if (!artistName) continue;

      let catalogResult = await query(
        `SELECT id FROM oml_catalog_artists WHERE name = $1`,
        [artistName]
      );

      let catalogId;
      if (catalogResult.rows.length === 0) {
        const slug = generateSlug(artistName);
        const imageUrl = await fetchArtistImage(artistName);

        const insertResult = await query(`
          INSERT INTO oml_catalog_artists (name, slug, image_url, enrichment_status)
          VALUES ($1, $2, $3, 'partial')
          RETURNING id
        `, [artistName, slug, imageUrl]);

        catalogId = insertResult.rows[0].id;
        created++;
      } else {
        catalogId = catalogResult.rows[0].id;
      }

      const linkResult = await query(`
        UPDATE oml_events
        SET catalog_artist_id = $1
        WHERE artist_name = $2 AND catalog_artist_id IS NULL
      `, [catalogId, artistName]);

      linked += linkResult.rowCount || 0;
    }

    res.json({ created, linked });
  } catch (error) {
    console.error('Error seeding from events:', error);
    res.status(500).json({ error: 'Failed to seed from events' });
  }
});

// ─── POST /api/artist-catalog/sounddna — AI Discovery Engine ───
router.post('/sounddna', async (req, res) => {
  try {
    const { artists, limit = 10 } = req.body;

    if (!artists || !Array.isArray(artists) || artists.length === 0) {
      return res.status(400).json({ error: 'artists array is required' });
    }

    const inputArtists = artists.slice(0, 10);

    const inputResult = await query(`
      SELECT id, name, genre_tags FROM oml_catalog_artists
      WHERE name = ANY($1::text[])
    `, [inputArtists]);

    if (inputResult.rows.length === 0) {
      return res.json({ recommendations: [] });
    }

    const inputIds = inputResult.rows.map(a => a.id);
    const allGenreTags = new Set();

    for (const artist of inputResult.rows) {
      if (artist.genre_tags && Array.isArray(artist.genre_tags)) {
        artist.genre_tags.forEach(tag => allGenreTags.add(tag));
      }
    }

    const candidatesResult = await query(`
      SELECT
        ca.id, ca.name, ca.image_url AS "imageUrl",
        ca.genre_tags AS "genreTags",
        ca.primary_genre AS "primaryGenre",
        ca.collector_count AS "collectorCount"
      FROM oml_catalog_artists ca
      WHERE ca.id != ALL($1::int[])
    `, [inputIds]);

    const scored = [];

    for (const candidate of candidatesResult.rows) {
      if (!candidate.genreTags) continue;

      const sharedTags = candidate.genreTags.filter(tag =>
        allGenreTags.has(tag)
      );

      if (sharedTags.length < 2) continue;

      const simResult = await query(`
        SELECT AVG(similarity_score) as avg_score FROM oml_similar_artists
        WHERE artist_id = ANY($1::int[]) AND similar_artist_id = $2
      `, [inputIds, candidate.id]);

      const simScore = simResult.rows[0]?.avg_score || 0;

      let score = (sharedTags.length * 2) + simScore;
      if (candidate.collectorCount > 10) {
        score += 0.5;
      }

      scored.push({
        ...candidate,
        sharedTags,
        score,
        reason: `Shares your love of ${sharedTags.slice(0, 2).join(', ')}`,
      });
    }

    const recommendations = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ score, ...rest }) => rest);

    res.json({ recommendations, sharedTags: Array.from(allGenreTags) });
  } catch (error) {
    console.error('Error in SoundDNA:', error);
    res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

// ─── GET /api/artist-catalog/sounddna/quick/:artistId — Quick recommendations ───
router.get('/sounddna/quick/:artistId', async (req, res) => {
  try {
    const { artistId } = req.params;

    const artistResult = await query(
      `SELECT id, name, genre_tags FROM oml_catalog_artists WHERE id = $1`,
      [artistId]
    );

    if (artistResult.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const artist = artistResult.rows[0];
    const genreTags = artist.genre_tags || [];

    const similarResult = await query(`
      SELECT
        sa.id, sa.name, sa.image_url AS "imageUrl",
        sa.primary_genre AS "primaryGenre",
        sa.genre_tags AS "genreTags",
        s.similarity_score AS "similarityScore"
      FROM oml_similar_artists s
      JOIN oml_catalog_artists sa ON sa.id = s.similar_artist_id
      WHERE s.artist_id = $1
      ORDER BY s.similarity_score DESC
      LIMIT 8
    `, [artistId]);

    const recommendations = similarResult.rows.map(rec => {
      const sharedTags = (rec.genreTags || []).filter(tag => genreTags.includes(tag));
      return {
        ...rec,
        sharedTags,
        reason: sharedTags.length > 0
          ? `Shares your love of ${sharedTags.slice(0, 2).join(', ')}`
          : 'Similar artist',
      };
    });

    res.json(recommendations);
  } catch (error) {
    console.error('Error fetching quick recommendations:', error);
    res.status(500).json({ error: 'Failed to fetch recommendations' });
  }
});

// ─── GET /api/artist-catalog — Browse all artists with filtering ───
router.get('/', async (req, res) => {
  try {
    const {
      search, genre, tag, letter, limit = 50, offset = 0, sort = 'name'
    } = req.query;

    let sql = `
      SELECT
        ca.id, ca.name, ca.slug, ca.image_url AS "imageUrl",
        ca.primary_genre AS "primaryGenre", ca.secondary_genre AS "secondaryGenre",
        ca.genre_tags AS "genreTags",
        ca.collector_count AS "collectorCount",
        ca.story_count AS "storyCount",
        ca.concert_count AS "concertCount",
        ca.avg_rating AS "avgRating",
        ca.created_at AS "createdAt", ca.updated_at AS "updatedAt"
      FROM oml_catalog_artists ca
      WHERE 1=1
    `;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      sql += ` AND (ca.name ILIKE $${params.length} OR ca.bio ILIKE $${params.length})`;
    }

    if (genre) {
      params.push(genre);
      sql += ` AND (ca.primary_genre = $${params.length} OR ca.secondary_genre = $${params.length})`;
    }

    if (tag) {
      params.push(tag);
      sql += ` AND ca.genre_tags::text ILIKE $${params.length}`;
    }

    if (letter) {
      params.push(`${letter}%`);
      sql += ` AND ca.name ILIKE $${params.length}`;
    }

    if (sort === 'popular') {
      sql += ` ORDER BY ca.collector_count DESC`;
    } else if (sort === 'recent') {
      sql += ` ORDER BY ca.created_at DESC`;
    } else {
      sql += ` ORDER BY ca.name ASC`;
    }

    params.push(parseInt(limit));
    sql += ` LIMIT $${params.length}`;
    params.push(parseInt(offset));
    sql += ` OFFSET $${params.length}`;

    const result = await query(sql, params);

    res.json({
      artists: result.rows,
      limit: parseInt(limit),
      offset: parseInt(offset),
      count: result.rows.length,
    });
  } catch (error) {
    console.error('Error browsing artist catalog:', error);
    res.status(500).json({ error: 'Failed to browse catalog' });
  }
});

// ─── GET /api/artist-catalog/:idOrSlug — Get full artist profile ───
router.get('/:idOrSlug', async (req, res) => {
  try {
    const { idOrSlug } = req.params;

    let result = await query(
      `SELECT * FROM oml_catalog_artists WHERE id = $1`,
      [parseInt(idOrSlug)]
    );

    if (result.rows.length === 0) {
      result = await query(
        `SELECT * FROM oml_catalog_artists WHERE slug = $1`,
        [idOrSlug]
      );
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const artist = result.rows[0];

    const genresResult = await query(`
      SELECT g.id, g.name, g.slug, ag.is_primary AS "isPrimary"
      FROM oml_artist_genres ag
      JOIN oml_genres g ON g.id = ag.genre_id
      WHERE ag.catalog_artist_id = $1
      ORDER BY ag.is_primary DESC, g.name ASC
    `, [artist.id]);

    const similarResult = await query(`
      SELECT
        sa.id, sa.name, sa.image_url AS "imageUrl",
        sa.primary_genre AS "primaryGenre",
        s.similarity_score AS "similarityScore", s.source
      FROM oml_similar_artists s
      JOIN oml_catalog_artists sa ON sa.id = s.similar_artist_id
      WHERE s.artist_id = $1
      ORDER BY s.similarity_score DESC
      LIMIT 10
    `, [artist.id]);

    const eventsResult = await query(`
      SELECT
        e.id, e.title, e.artist_name AS "artistName",
        e.event_date AS "eventDate", e.start_time AS "startTime",
        v.name AS "venueName", v.city AS "venueCity", v.state AS "venueState"
      FROM oml_events e
      LEFT JOIN oml_venues v ON v.id = e.venue_id
      WHERE (e.catalog_artist_id = $1 OR e.artist_name = $2)
        AND e.event_date >= CURRENT_DATE
      ORDER BY e.event_date ASC
      LIMIT 10
    `, [artist.id, artist.name]);

    const response = {
      ...artist,
      genres: genresResult.rows,
      similarArtists: similarResult.rows,
      upcomingEvents: eventsResult.rows,
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching artist profile:', error);
    res.status(500).json({ error: 'Failed to fetch artist profile' });
  }
});

export default router;
