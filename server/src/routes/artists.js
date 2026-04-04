import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

/**
 * GET /api/artists
 * List all artists for user, with optional search filter and pagination
 * Query params: ?search= ?limit=50 ?offset=0
 */
router.get('/', async (req, res) => {
  try {
    const { search, limit = 50, offset = 0 } = req.query;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT
        a.id, a.user_id AS "userId", a.name,
        COALESCE(a.image_url, ca.image_url) AS "imageUrl",
        COALESCE(a.genres, ca.genre_tags) AS "genres",
        a.discogs_id AS "discogsId", a.musicbrainz_id AS "musicbrainzId",
        a.discovery_year AS "discoveryYear", a.personal_rating AS "personalRating",
        a.notes, a.sort_order AS "sortOrder",
        a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        a.catalog_artist_id AS "catalogArtistId",
        ca.bio AS "catalogBio",
        ca.primary_genre AS "primaryGenre",
        ca.wikipedia_url AS "wikipediaUrl"
      FROM oml_artists a
      LEFT JOIN oml_catalog_artists ca ON a.catalog_artist_id = ca.id
      WHERE a.user_id = $1
    `;
    const params = [req.user.id];
    let paramIndex = 2;

    if (search) {
      sql += ` AND (a.name ILIKE $${paramIndex} OR a.genres::text ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    sql += ` ORDER BY a.sort_order ASC, a.name ASC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
    params.push(parsedLimit, parsedOffset);

    const result = await query(sql, params);
    res.json({
      data: result.rows,
      pagination: {
        limit: parsedLimit,
        offset: parsedOffset,
        count: result.rows.length
      }
    });
  } catch (error) {
    console.error('Error fetching artists:', error);
    res.status(500).json({ error: 'Failed to fetch artists' });
  }
});

/**
 * POST /api/artists/link-catalog
 * Backfill: link all personal artists to catalog by name match
 */
router.post('/link-catalog', async (req, res) => {
  try {
    const result = await query(`
      UPDATE oml_artists a
      SET catalog_artist_id = ca.id
      FROM oml_catalog_artists ca
      WHERE LOWER(a.name) = LOWER(ca.name)
        AND a.catalog_artist_id IS NULL
    `);

    res.json({ linked: result.rowCount });
  } catch (error) {
    console.error('Error linking catalog:', error);
    res.status(500).json({ error: 'Failed to link catalog' });
  }
});

/**
 * GET /api/artists/:id
 * Get single artist with story, album, and concert counts
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT
        a.id, a.user_id AS "userId", a.name,
        COALESCE(a.image_url, ca.image_url) AS "imageUrl",
        COALESCE(a.genres, ca.genre_tags) AS "genres",
        a.discogs_id AS "discogsId",
        a.musicbrainz_id AS "musicbrainzId", a.discovery_year AS "discoveryYear",
        a.personal_rating AS "personalRating", a.notes,
        a.sort_order AS "sortOrder",
        a.created_at AS "createdAt", a.updated_at AS "updatedAt",
        a.catalog_artist_id AS "catalogArtistId",
        ca.bio AS "catalogBio",
        ca.primary_genre AS "primaryGenre",
        ca.wikipedia_url AS "wikipediaUrl",
        ca.website_url AS "websiteUrl",
        (SELECT COUNT(*) FROM oml_stories WHERE user_id = $1 AND artist_id = a.id) as story_count,
        (SELECT COUNT(*) FROM oml_albums WHERE user_id = $1 AND artist_id = a.id) as album_count,
        (SELECT COUNT(*) FROM oml_concerts WHERE user_id = $1 AND artist_id = a.id) as concert_count
      FROM oml_artists a
      LEFT JOIN oml_catalog_artists ca ON a.catalog_artist_id = ca.id
      WHERE a.user_id = $1 AND a.id = $2`,
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching artist:', error);
    res.status(500).json({ error: 'Failed to fetch artist' });
  }
});

/**
 * POST /api/artists
 * Create new artist
 * Required: name
 * Optional: image_url, genres, discogs_id, musicbrainz_id, discovery_year, personal_rating, notes, sort_order
 */
router.post('/', async (req, res) => {
  try {
    const {
      name,
      image_url,
      genres,
      discogs_id,
      musicbrainz_id,
      discovery_year,
      personal_rating,
      notes,
      sort_order,
    } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'name is required' });
    }

    // Auto-link to Catalog of Authority by name match
    let catalogArtistId = null;
    try {
      const catalogMatch = await query(
        `SELECT id FROM oml_catalog_artists WHERE LOWER(name) = LOWER($1) LIMIT 1`,
        [name]
      );
      if (catalogMatch.rows.length > 0) {
        catalogArtistId = catalogMatch.rows[0].id;
      }
    } catch (e) { /* catalog lookup optional */ }

    const result = await query(
      `INSERT INTO oml_artists (
        user_id, name, image_url, genres, discogs_id, musicbrainz_id,
        discovery_year, personal_rating, notes, sort_order, catalog_artist_id,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
      RETURNING *`,
      [
        req.user.id,
        name,
        image_url || null,
        genres || null,
        discogs_id || null,
        musicbrainz_id || null,
        discovery_year || null,
        personal_rating || null,
        notes || null,
        sort_order || 0,
        catalogArtistId,
      ]
    );

    const artist = result.rows[0];
    await logActivity(req.user.id, 'artists', artist.id, 'create', {
      name,
      genres,
    });

    res.status(201).json(artist);
  } catch (error) {
    console.error('Error creating artist:', error);
    res.status(500).json({ error: 'Failed to create artist' });
  }
});

/**
 * PUT /api/artists/:id
 * Update artist
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      image_url,
      genres,
      discogs_id,
      musicbrainz_id,
      discovery_year,
      personal_rating,
      notes,
      sort_order,
    } = req.body;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const result = await query(
      `UPDATE oml_artists SET
        name = COALESCE($1, name),
        image_url = COALESCE($2, image_url),
        genres = COALESCE($3, genres),
        discogs_id = COALESCE($4, discogs_id),
        musicbrainz_id = COALESCE($5, musicbrainz_id),
        discovery_year = COALESCE($6, discovery_year),
        personal_rating = COALESCE($7, personal_rating),
        notes = COALESCE($8, notes),
        sort_order = COALESCE($9, sort_order),
        updated_at = NOW()
      WHERE id = $10 AND user_id = $11
      RETURNING *`,
      [
        name || null,
        image_url || null,
        genres || null,
        discogs_id || null,
        musicbrainz_id || null,
        discovery_year || null,
        personal_rating || null,
        notes || null,
        sort_order !== undefined ? sort_order : null,
        id,
        req.user.id,
      ]
    );

    const artist = result.rows[0];
    await logActivity(req.user.id, 'artists', artist.id, 'update', {
      fields: Object.keys(req.body),
    });

    res.json(artist);
  } catch (error) {
    console.error('Error updating artist:', error);
    res.status(500).json({ error: 'Failed to update artist' });
  }
});

/**
 * DELETE /api/artists/:id
 * Delete artist (cascade handled by database)
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    await query(`DELETE FROM oml_artists WHERE id = $1 AND user_id = $2`, [
      id,
      req.user.id,
    ]);

    await logActivity(req.user.id, 'artists', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting artist:', error);
    res.status(500).json({ error: 'Failed to delete artist' });
  }
});

export default router;
