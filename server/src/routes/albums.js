import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';
import { lookupCoverArt, backfillCoverArt, validateImageUrl } from '../utils/cover-art.js';

const router = Router();

/**
 * GET /api/albums
 * List albums with artist name joined and pagination
 * Support filters: ?artist_id= ?search= ?limit=50 ?offset=0
 */
router.get('/', async (req, res) => {
  try {
    const { artist_id, artistId, search, limit = 50, offset = 0 } = req.query;
    const effectiveArtistId = artist_id || artistId;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT
        alb.id, alb.user_id AS "userId", alb.artist_id AS "artistId",
        alb.title, alb.cover_url AS "coverUrl", alb.back_cover_url AS "backCoverUrl",
        alb.release_year AS "year", alb.format,
        alb.discogs_id, alb.musicbrainz_id,
        alb.genre, alb.label,
        alb.discovery_date AS "discoveryDate",
        alb.autobiographical_order AS "autobiographical",
        alb.personal_rating AS "personalRating",
        alb.notes, alb.created_at, alb.updated_at,
        art.name AS "artistName"
      FROM oml_albums alb
      JOIN oml_artists art ON alb.artist_id = art.id
      WHERE alb.user_id = $1
    `;
    const params = [req.user.id];
    let paramIndex = 2;

    if (effectiveArtistId) {
      sql += ` AND alb.artist_id = $${paramIndex}`;
      params.push(effectiveArtistId);
      paramIndex++;
    }

    if (search) {
      sql += ` AND (alb.title ILIKE $${paramIndex} OR art.name ILIKE $${paramIndex})`;
      params.push(`%${search}%`);
      paramIndex++;
    }

    sql += ` ORDER BY alb.autobiographical_order ASC, alb.title ASC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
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
    console.error('Error fetching albums:', error);
    res.status(500).json({ error: 'Failed to fetch albums' });
  }
});

/**
 * GET /api/albums/covers/lookup
 * Look up cover art for an artist + album title
 * Query: ?artist=&title=
 */
router.get('/covers/lookup', async (req, res) => {
  try {
    const { artist, title } = req.query;
    if (!artist || !title) {
      return res.status(400).json({ error: 'artist and title query params required' });
    }
    const coverUrl = await lookupCoverArt(artist, title);
    res.json({ cover_url: coverUrl });
  } catch (error) {
    console.error('Cover lookup error:', error);
    res.status(500).json({ error: 'Cover lookup failed' });
  }
});

/**
 * POST /api/albums/covers/backfill
 * Backfill cover art for all albums missing covers
 */
router.post('/covers/backfill', async (req, res) => {
  try {
    const updated = await backfillCoverArt(query, req.user.id);
    res.json({ message: `Updated ${updated} album covers` });
  } catch (error) {
    console.error('Cover backfill error:', error);
    res.status(500).json({ error: 'Cover backfill failed' });
  }
});

/**
 * POST /api/albums/covers/validate
 * Validate & re-fetch broken cover URLs — self-healing endpoint
 * Checks all albums with cover_url set, HEAD-verifies each, re-lookups broken ones
 */
router.post('/covers/validate', async (req, res) => {
  try {
    const result = await query(`
      SELECT alb.id, alb.title, alb.cover_url AS "coverUrl", art.name AS "artistName"
      FROM oml_albums alb
      JOIN oml_artists art ON alb.artist_id = art.id
      WHERE alb.cover_url IS NOT NULL
      LIMIT 200
    `);

    let checked = 0, fixed = 0, broken = 0;

    for (const album of result.rows) {
      checked++;
      const valid = await validateImageUrl(album.coverUrl);

      if (!valid) {
        // Try to re-fetch from iTunes
        const newUrl = await lookupCoverArt(album.artistName, album.title);
        if (newUrl) {
          await query(
            `UPDATE oml_albums SET cover_url = $1, updated_at = NOW() WHERE id = $2`,
            [newUrl, album.id]
          );
          fixed++;
          console.log(`  ♻ Re-fetched: ${album.artistName} - ${album.title}`);
        } else {
          // Clear the broken URL so fallback UI renders
          await query(
            `UPDATE oml_albums SET cover_url = NULL, updated_at = NOW() WHERE id = $1`,
            [album.id]
          );
          broken++;
          console.log(`  ✗ Cleared broken: ${album.artistName} - ${album.title}`);
        }
        await new Promise(r => setTimeout(r, 300));
      }
    }

    res.json({ checked, fixed, broken, healthy: checked - fixed - broken });
  } catch (error) {
    console.error('Cover validation error:', error);
    res.status(500).json({ error: 'Cover validation failed' });
  }
});

/**
 * GET /api/albums/:id
 * Get single album with artist name and story count
 */
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT
        alb.id, alb.user_id AS "userId", alb.artist_id AS "artistId",
        alb.title, alb.cover_url AS "coverUrl", alb.back_cover_url AS "backCoverUrl",
        alb.release_year AS "year", alb.format,
        alb.discogs_id, alb.musicbrainz_id,
        alb.genre, alb.label,
        alb.discovery_date AS "discoveryDate",
        alb.autobiographical_order AS "autobiographical",
        alb.personal_rating AS "personalRating",
        alb.notes, alb.created_at, alb.updated_at,
        art.name AS "artistName",
        (SELECT COUNT(*) FROM oml_stories WHERE user_id = $1 AND album_id = alb.id) as story_count
      FROM oml_albums alb
      JOIN oml_artists art ON alb.artist_id = art.id
      WHERE alb.user_id = $1 AND alb.id = $2`,
      [req.user.id, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching album:', error);
    res.status(500).json({ error: 'Failed to fetch album' });
  }
});

/**
 * POST /api/albums
 * Create new album
 * Required: title, artist_id
 * Optional: cover_url, release_year, format, discogs_id, musicbrainz_id, genre, label, discovery_date, autobiographical_order, personal_rating, notes
 */
router.post('/', async (req, res) => {
  try {
    const {
      title,
      artist_id, artistId: bodyArtistId,
      cover_url, coverUrl: bodyCoverUrl,
      release_year, year,
      format,
      discogs_id,
      musicbrainz_id,
      genre,
      label,
      discovery_date,
      autobiographical_order,
      personal_rating,
      notes,
    } = req.body;

    const effectiveArtistId = artist_id || bodyArtistId;
    const effectiveYear = release_year || year;
    const effectiveCoverUrl = cover_url || bodyCoverUrl;

    if (!title || !effectiveArtistId) {
      return res.status(400).json({ error: 'title and artist_id are required' });
    }

    // Verify artist ownership
    const artistCheck = await query(
      `SELECT id FROM oml_artists WHERE id = $1 AND user_id = $2`,
      [effectiveArtistId, req.user.id]
    );

    if (artistCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const result = await query(
      `INSERT INTO oml_albums (
        user_id, artist_id, title, cover_url, release_year, format,
        discogs_id, musicbrainz_id, genre, label, discovery_date,
        autobiographical_order, personal_rating, notes, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())
      RETURNING *`,
      [
        req.user.id,
        effectiveArtistId,
        title,
        effectiveCoverUrl || null,
        effectiveYear || null,
        format || null,
        discogs_id || null,
        musicbrainz_id || null,
        genre || null,
        label || null,
        discovery_date || null,
        autobiographical_order || null,
        personal_rating || null,
        notes || null,
      ]
    );

    const album = result.rows[0];
    await logActivity(req.user.id, 'albums', album.id, 'create', {
      title,
      artist_id: effectiveArtistId,
    });

    // Auto-fetch cover art if not provided (non-blocking)
    if (!effectiveCoverUrl) {
      const artistResult = await query(`SELECT name FROM oml_artists WHERE id = $1`, [effectiveArtistId]);
      if (artistResult.rows.length > 0) {
        lookupCoverArt(artistResult.rows[0].name, title).then(async (coverUrl) => {
          if (coverUrl) {
            await query(`UPDATE oml_albums SET cover_url = $1, updated_at = NOW() WHERE id = $2`, [coverUrl, album.id]);
            console.log(`Auto-fetched cover art for: ${title}`);
          }
        }).catch(() => {});
      }
    }

    res.status(201).json(album);
  } catch (error) {
    console.error('Error creating album:', error);
    res.status(500).json({ error: 'Failed to create album' });
  }
});

/**
 * PUT /api/albums/:id
 * Update album
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      title,
      artist_id,
      cover_url,
      release_year,
      format,
      discogs_id,
      musicbrainz_id,
      genre,
      label,
      discovery_date,
      autobiographical_order,
      personal_rating,
      notes,
    } = req.body;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found' });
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
      `UPDATE oml_albums SET
        title = COALESCE($1, title),
        artist_id = COALESCE($2, artist_id),
        cover_url = COALESCE($3, cover_url),
        release_year = COALESCE($4, release_year),
        format = COALESCE($5, format),
        discogs_id = COALESCE($6, discogs_id),
        musicbrainz_id = COALESCE($7, musicbrainz_id),
        genre = COALESCE($8, genre),
        label = COALESCE($9, label),
        discovery_date = COALESCE($10, discovery_date),
        autobiographical_order = COALESCE($11, autobiographical_order),
        personal_rating = COALESCE($12, personal_rating),
        notes = COALESCE($13, notes),
        updated_at = NOW()
      WHERE id = $14 AND user_id = $15
      RETURNING *`,
      [
        title || null,
        artist_id || null,
        cover_url || null,
        release_year || null,
        format || null,
        discogs_id || null,
        musicbrainz_id || null,
        genre || null,
        label || null,
        discovery_date || null,
        autobiographical_order !== undefined ? autobiographical_order : null,
        personal_rating || null,
        notes || null,
        id,
        req.user.id,
      ]
    );

    const album = result.rows[0];
    await logActivity(req.user.id, 'albums', album.id, 'update', {
      fields: Object.keys(req.body),
    });

    res.json(album);
  } catch (error) {
    console.error('Error updating album:', error);
    res.status(500).json({ error: 'Failed to update album' });
  }
});

/**
 * DELETE /api/albums/:id
 * Delete album
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership
    const checkResult = await query(
      `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found' });
    }

    await query(`DELETE FROM oml_albums WHERE id = $1 AND user_id = $2`, [
      id,
      req.user.id,
    ]);

    await logActivity(req.user.id, 'albums', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting album:', error);
    res.status(500).json({ error: 'Failed to delete album' });
  }
});

export default router;
