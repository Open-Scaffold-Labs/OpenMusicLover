import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

const VALID_TYPES = [
  'photo',
  'ticket',
  'setlist',
  'poster',
  'flyer',
  'wristband',
  'other',
];

/**
 * GET /api/artifacts
 * List artifacts with optional filters and pagination
 * Support filters: ?story_id= ?artist_id= ?album_id= ?type= ?limit=50 ?offset=0
 */
router.get('/', async (req, res) => {
  try {
    const { story_id, artist_id, album_id, type, limit = 50, offset = 0 } = req.query;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT
        id, user_id, type, story_id, artist_id, album_id, file_url,
        thumbnail_url, caption, artifact_date, created_at, updated_at
      FROM oml_artifacts
      WHERE user_id = $1
    `;
    const params = [req.user.id];
    let paramIndex = 2;

    if (story_id) {
      sql += ` AND story_id = $${paramIndex}`;
      params.push(story_id);
      paramIndex++;
    }

    if (artist_id) {
      sql += ` AND artist_id = $${paramIndex}`;
      params.push(artist_id);
      paramIndex++;
    }

    if (album_id) {
      sql += ` AND album_id = $${paramIndex}`;
      params.push(album_id);
      paramIndex++;
    }

    if (type) {
      if (!VALID_TYPES.includes(type)) {
        return res.status(400).json({
          error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}`,
        });
      }
      sql += ` AND type = $${paramIndex}`;
      params.push(type);
      paramIndex++;
    }

    sql += ` ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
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
    console.error('Error fetching artifacts:', error);
    res.status(500).json({ error: 'Failed to fetch artifacts' });
  }
});

/**
 * GET /api/artifacts/:id
 * Get single artifact
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT
        id, user_id, type, story_id, artist_id, album_id, file_url,
        thumbnail_url, caption, artifact_date, created_at, updated_at
      FROM oml_artifacts
      WHERE user_id = $1 AND id = $2`,
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artifact not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching artifact:', error);
    res.status(500).json({ error: 'Failed to fetch artifact' });
  }
});

/**
 * POST /api/artifacts
 * Create new artifact
 * Required: type
 * Optional: story_id, artist_id, album_id, file_url, thumbnail_url, caption, artifact_date
 */
router.post('/', async (req, res) => {
  try {
    const {
      type,
      story_id,
      artist_id,
      album_id,
      file_url,
      thumbnail_url,
      caption,
      artifact_date,
    } = req.body;

    if (!type) {
      return res.status(400).json({ error: 'type is required' });
    }

    if (!VALID_TYPES.includes(type)) {
      return res.status(400).json({
        error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}`,
      });
    }

    // Verify ownership of related entities if provided
    if (story_id) {
      const storyCheck = await query(
        `SELECT id FROM oml_stories WHERE id = $1 AND user_id = $2`,
        [story_id, req.user.id]
      );
      if (storyCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Story not found' });
      }
    }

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

    const result = await query(
      `INSERT INTO oml_artifacts (
        user_id, type, story_id, artist_id, album_id, file_url,
        thumbnail_url, caption, artifact_date, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), NOW())
      RETURNING *`,
      [
        req.user.id,
        type,
        story_id || null,
        artist_id || null,
        album_id || null,
        file_url || null,
        thumbnail_url || null,
        caption || null,
        artifact_date || null,
      ]
    );

    const artifact = result.rows[0];
    await logActivity(req.user.id, 'artifacts', artifact.id, 'create', {
      type,
    });

    res.status(201).json(artifact);
  } catch (error) {
    console.error('Error creating artifact:', error);
    res.status(500).json({ error: 'Failed to create artifact' });
  }
});

/**
 * PUT /api/artifacts/:id
 * Update artifact
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { type, story_id, artist_id, album_id, file_url, thumbnail_url, caption, artifact_date } = req.body;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_artifacts WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Artifact not found' });
    }

    if (type && !VALID_TYPES.includes(type)) {
      return res.status(400).json({
        error: `Invalid type. Must be one of: ${VALID_TYPES.join(', ')}`,
      });
    }

    const result = await query(
      `UPDATE oml_artifacts SET
        type = COALESCE($1, type),
        story_id = COALESCE($2, story_id),
        artist_id = COALESCE($3, artist_id),
        album_id = COALESCE($4, album_id),
        file_url = COALESCE($5, file_url),
        thumbnail_url = COALESCE($6, thumbnail_url),
        caption = COALESCE($7, caption),
        artifact_date = COALESCE($8, artifact_date),
        updated_at = NOW()
      WHERE id = $9 AND user_id = $10
      RETURNING *`,
      [
        type || null,
        story_id || null,
        artist_id || null,
        album_id || null,
        file_url || null,
        thumbnail_url || null,
        caption || null,
        artifact_date || null,
        id,
        req.user.id,
      ]
    );

    const artifact = result.rows[0];
    await logActivity(req.user.id, 'artifacts', artifact.id, 'update', {
      fields: Object.keys(req.body),
    });

    res.json(artifact);
  } catch (error) {
    console.error('Error updating artifact:', error);
    res.status(500).json({ error: 'Failed to update artifact' });
  }
});

/**
 * DELETE /api/artifacts/:id
 * Delete artifact
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_artifacts WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Artifact not found' });
    }

    await query(`DELETE FROM oml_artifacts WHERE id = $1 AND user_id = $2`, [
      id,
      req.user.id,
    ]);

    await logActivity(req.user.id, 'artifacts', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting artifact:', error);
    res.status(500).json({ error: 'Failed to delete artifact' });
  }
});

export default router;
