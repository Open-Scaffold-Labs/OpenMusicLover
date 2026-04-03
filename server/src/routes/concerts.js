import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

/**
 * GET /api/concerts
 * List concerts with artist name joined and pagination
 * Support filters: ?artist_id= ?limit=50 ?offset=0
 */
router.get('/', async (req, res) => {
  try {
    const { artist_id, artistId, limit = 50, offset = 0 } = req.query;
    const effectiveArtistId = artist_id || artistId;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT
        c.id, c.user_id AS "userId", c.artist_id AS "artistId",
        c.venue, c.concert_date AS "concertDate", c.city,
        c.state, c.country, c.setlist, c.companions, c.notes, c.rating,
        c.created_at AS "createdAt", c.updated_at AS "updatedAt",
        a.name as "artistName"
      FROM oml_concerts c
      JOIN oml_artists a ON c.artist_id = a.id
      WHERE c.user_id = $1
    `;
    const params = [req.user.id];
    let paramIndex = 2;

    if (effectiveArtistId) {
      sql += ` AND c.artist_id = $${paramIndex}`;
      params.push(effectiveArtistId);
      paramIndex++;
    }

    sql += ` ORDER BY c.concert_date DESC NULLS LAST LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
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
    console.error('Error fetching concerts:', error);
    res.status(500).json({ error: 'Failed to fetch concerts' });
  }
});

/**
 * GET /api/concerts/upcoming/list
 * Get upcoming concerts (concert_date >= today)
 */
router.get('/upcoming/list', async (req, res) => {
  try {
    const result = await query(
      `SELECT
        c.id, c.user_id AS "userId", c.artist_id AS "artistId",
        c.venue, c.concert_date AS "concertDate", c.city,
        c.state, c.country, c.setlist, c.companions, c.notes, c.rating,
        c.created_at AS "createdAt", c.updated_at AS "updatedAt",
        a.name as "artistName"
      FROM oml_concerts c
      JOIN oml_artists a ON c.artist_id = a.id
      WHERE c.user_id = $1 AND c.concert_date >= CURRENT_DATE
      ORDER BY c.concert_date ASC`,
      [req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching upcoming concerts:', error);
    res.status(500).json({ error: 'Failed to fetch upcoming concerts' });
  }
});

/**
 * GET /api/concerts/:id
 * Get single concert with artist name and story count
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT
        c.id, c.user_id AS "userId", c.artist_id AS "artistId",
        c.venue, c.concert_date AS "concertDate", c.city,
        c.state, c.country, c.setlist, c.companions, c.notes, c.rating,
        c.created_at AS "createdAt", c.updated_at AS "updatedAt",
        a.name as "artistName",
        (SELECT COUNT(*) FROM oml_stories WHERE user_id = $1 AND concert_id = c.id) as "storyCount"
      FROM oml_concerts c
      JOIN oml_artists a ON c.artist_id = a.id
      WHERE c.user_id = $1 AND c.id = $2`,
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Concert not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching concert:', error);
    res.status(500).json({ error: 'Failed to fetch concert' });
  }
});

/**
 * POST /api/concerts
 * Create new concert
 * Required: artist_id, venue, concert_date
 * Optional: city, state, country, setlist, companions, notes, rating
 */
router.post('/', async (req, res) => {
  try {
    const {
      artist_id,
      venue,
      concert_date,
      city,
      state,
      country,
      setlist,
      companions,
      notes,
      rating,
    } = req.body;

    if (!artist_id || !venue || !concert_date) {
      return res
        .status(400)
        .json({ error: 'artist_id, venue, and concert_date are required' });
    }

    // Verify artist ownership
    const artistCheck = await query(
      `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
      [artist_id, req.user.id]
    );

    if (artistCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const result = await query(
      `INSERT INTO oml_concerts (
        user_id, artist_id, venue, concert_date, city, state, country,
        setlist, companions, notes, rating, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
      RETURNING *`,
      [
        req.user.id,
        artist_id,
        venue,
        concert_date,
        city || null,
        state || null,
        country || null,
        setlist || null,
        companions || null,
        notes || null,
        rating || null,
      ]
    );

    const concert = result.rows[0];
    await logActivity(req.user.id, 'concerts', concert.id, 'create', {
      artist_id,
      venue,
      concert_date,
    });

    res.status(201).json(concert);
  } catch (error) {
    console.error('Error creating concert:', error);
    res.status(500).json({ error: 'Failed to create concert' });
  }
});

/**
 * PUT /api/concerts/:id
 * Update concert
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      artist_id,
      venue,
      concert_date,
      city,
      state,
      country,
      setlist,
      companions,
      notes,
      rating,
    } = req.body;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_concerts WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Concert not found' });
    }

    // Verify artist ownership if changing artist
    if (artist_id) {
      const artistCheck = await query(
        `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
        [artist_id, req.user.id]
      );

      if (artistCheck.rows.length === 0) {
        return res.status(404).json({ error: 'Artist not found' });
      }
    }

    const result = await query(
      `UPDATE oml_concerts SET
        artist_id = COALESCE($1, artist_id),
        venue = COALESCE($2, venue),
        concert_date = COALESCE($3, concert_date),
        city = COALESCE($4, city),
        state = COALESCE($5, state),
        country = COALESCE($6, country),
        setlist = COALESCE($7, setlist),
        companions = COALESCE($8, companions),
        notes = COALESCE($9, notes),
        rating = COALESCE($10, rating),
        updated_at = NOW()
      WHERE id = $11 AND user_id = $12
      RETURNING *`,
      [
        artist_id || null,
        venue || null,
        concert_date || null,
        city || null,
        state || null,
        country || null,
        setlist || null,
        companions || null,
        notes || null,
        rating || null,
        id,
        req.user.id,
      ]
    );

    const concert = result.rows[0];
    await logActivity(req.user.id, 'concerts', concert.id, 'update', {
      fields: Object.keys(req.body),
    });

    res.json(concert);
  } catch (error) {
    console.error('Error updating concert:', error);
    res.status(500).json({ error: 'Failed to update concert' });
  }
});

/**
 * DELETE /api/concerts/:id
 * Delete concert
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_concerts WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Concert not found' });
    }

    await query(`DELETE FROM oml_concerts WHERE id = $1 AND user_id = $2`, [
      id,
      req.user.id,
    ]);

    await logActivity(req.user.id, 'concerts', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting concert:', error);
    res.status(500).json({ error: 'Failed to delete concert' });
  }
});

export default router;
