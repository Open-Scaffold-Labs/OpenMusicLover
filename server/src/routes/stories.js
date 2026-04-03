import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

const VALID_CATEGORIES = [
  'discovery',
  'live',
  'people',
  'places',
  'moments',
  'artifacts',
];

/**
 * GET /api/stories
 * List stories with artist and album names joined and pagination
 * Support filters: ?category= ?artist_id= ?album_id= ?search= ?limit=50 ?offset=0
 */
router.get('/', async (req, res) => {
  try {
    const { category, artist_id, artistId, album_id, albumId, search, limit = 50, offset = 0 } = req.query;
    const effectiveArtistId = artist_id || artistId;
    const effectiveAlbumId = album_id || albumId;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT
        s.id, s.user_id AS "userId", s.content, s.category,
        s.artist_id AS "artistId", s.album_id AS "albumId",
        s.concert_id AS "concertId", s.title, s.tags,
        s.is_private AS "isPrivate",
        s.created_at AS "createdAt", s.updated_at AS "updatedAt",
        COALESCE(a.name, '') as "artistName",
        COALESCE(alb.title, '') as "albumTitle"
      FROM oml_stories s
      LEFT JOIN oml_artists a ON s.artist_id = a.id
      LEFT JOIN oml_albums alb ON s.album_id = alb.id
      WHERE s.user_id = $1
    `;
    const params = [req.user.id];
    let paramIndex = 2;

    if (category) {
      if (!VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({
          error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}`,
        });
      }
      sql += ` AND s.category = $${paramIndex}`;
      params.push(category);
      paramIndex++;
    }

    if (effectiveArtistId) {
      sql += ` AND s.artist_id = $${paramIndex}`;
      params.push(effectiveArtistId);
      paramIndex++;
    }

    if (effectiveAlbumId) {
      sql += ` AND s.album_id = $${paramIndex}`;
      params.push(effectiveAlbumId);
      paramIndex++;
    }

    if (search) {
      sql += ` AND (s.content ILIKE $${paramIndex} OR s.title ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    sql += ` ORDER BY s.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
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
    console.error('Error fetching stories:', error);
    res.status(500).json({ error: 'Failed to fetch stories' });
  }
});

/**
 * GET /api/stories/:id
 * Get single story with full joined data
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT
        s.id, s.user_id AS "userId", s.content, s.category,
        s.artist_id AS "artistId", s.album_id AS "albumId",
        s.concert_id AS "concertId", s.title, s.tags,
        s.is_private AS "isPrivate",
        s.created_at AS "createdAt", s.updated_at AS "updatedAt",
        COALESCE(a.name, '') as "artistName",
        COALESCE(alb.title, '') as "albumTitle",
        COALESCE(c.venue, '') as "concertVenue"
      FROM oml_stories s
      LEFT JOIN oml_artists a ON s.artist_id = a.id
      LEFT JOIN oml_albums alb ON s.album_id = alb.id
      LEFT JOIN oml_concerts c ON s.concert_id = c.id
      WHERE s.user_id = $1 AND s.id = $2`,
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching story:', error);
    res.status(500).json({ error: 'Failed to fetch story' });
  }
});

/**
 * POST /api/stories
 * Create new story
 * Required: content, category
 * Optional: artist_id, album_id, concert_id, title, tags, is_private
 */
router.post('/', async (req, res) => {
  try {
    const {
      content,
      category,
      artist_id,
      album_id,
      concert_id,
      title,
      tags,
      is_private,
    } = req.body;

    if (!content || !category) {
      return res
        .status(400)
        .json({ error: 'content and category are required' });
    }

    if (!VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}`,
      });
    }

    // Verify ownership of related entities if provided
    if (artist_id) {
      const artistCheck = await query(
        `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
        [artist_id, req.user.id]
      );
      if (artistCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Artist not found' });
      }
    }

    if (album_id) {
      const albumCheck = await query(
        `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
        [album_id, req.user.id]
      );
      if (albumCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Album not found' });
      }
    }

    if (concert_id) {
      const concertCheck = await query(
        `SELECT id FROM oml_concerts WHERE id = $1 AND user_id = $2`,
        [concert_id, req.user.id]
      );
      if (concertCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Concert not found' });
      }
    }

    const result = await query(
      `INSERT INTO oml_stories (
        user_id, content, category, artist_id, album_id, concert_id,
        title, tags, is_private, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
      RETURNING *`,
      [
        req.user.id,
        content,
        category,
        artist_id || null,
        album_id || null,
        concert_id || null,
        title || null,
        tags || null,
        is_private || false,
      ]
    );

    const story = result.rows[0];
    await logActivity(req.user.id, 'stories', story.id, 'create', {
      category,
      title,
    });

    res.status(201).json(story);
  } catch (error) {
    console.error('Error creating story:', error);
    res.status(500).json({ error: 'Failed to create story' });
  }
});

/**
 * PUT /api/stories/:id
 * Update story
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      content,
      category,
      artist_id,
      album_id,
      concert_id,
      title,
      tags,
      is_private,
    } = req.body;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_stories WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    // Validate category if provided
    if (category && !VALID_CATEGORIES.includes(category)) {
      return res.status(400).json({
        error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}`,
      });
    }

    // Verify ownership of related entities if provided
    if (artist_id) {
      const artistCheck = await query(
        `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
        [artist_id, req.user.id]
      );
      if (artistCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Artist not found' });
      }
    }

    if (album_id) {
      const albumCheck = await query(
        `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
        [album_id, req.user.id]
      );
      if (albumCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Album not found' });
      }
    }

    if (concert_id) {
      const concertCheck = await query(
        `SELECT id FROM oml_concerts WHERE id = $1 AND user_id = $2`,
        [concert_id, req.user.id]
      );
      if (concertCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Concert not found' });
      }
    }

    const result = await query(
      `UPDATE oml_stories SET
        content = COALESCE($1, content),
        category = COALESCE($2, category),
        artist_id = COALESCE($3, artist_id),
        album_id = COALESCE($4, album_id),
        concert_id = COALESCE($5, concert_id),
        title = COALESCE($6, title),
        tags = COALESCE($7, tags),
        is_private = COALESCE($8, is_private),
        updated_at = NOW()
      WHERE id = $9 AND user_id = $10
      RETURNING *`,
      [
        content || null,
        category || null,
        artist_id || null,
        album_id || null,
        concert_id || null,
        title || null,
        tags || null,
        is_private !== undefined ? is_private : null,
        id,
        req.user.id,
      ]
    );

    const story = result.rows[0];
    await logActivity(req.user.id, 'stories', story.id, 'update', {
      fields: Object.keys(req.body),
    });

    res.json(story);
  } catch (error) {
    console.error('Error updating story:', error);
    res.status(500).json({ error: 'Failed to update story' });
  }
});

/**
 * DELETE /api/stories/:id
 * Delete story
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_stories WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Story not found' });
    }

    await query(`DELETE FROM oml_stories WHERE id = $1 AND user_id = $2`, [
      id,
      req.user.id,
    ]);

    await logActivity(req.user.id, 'stories', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting story:', error);
    res.status(500).json({ error: 'Failed to delete story' });
  }
});

export default router;
