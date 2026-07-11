import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

const FOLLOWEE_TYPES = ['user', 'artist', 'venue'];

// POST /api/follows — follow a user, artist, or venue
router.post('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const { followee_type: followeeType = 'user', followee_id: followeeId } = req.body || {};

    if (!FOLLOWEE_TYPES.includes(followeeType)) {
      return res.status(400).json({ error: `followee_type must be one of: ${FOLLOWEE_TYPES.join(', ')}` });
    }
    if (!followeeId) return res.status(400).json({ error: 'followee_id is required' });
    if (followeeType === 'user' && parseInt(followeeId) === userId) {
      return res.status(400).json({ error: 'You cannot follow yourself' });
    }

    // Validate the target exists
    const targetTable = { user: 'oml_users', artist: 'oml_catalog_artists', venue: 'oml_venues' }[followeeType];
    const target = await query(`SELECT id FROM ${targetTable} WHERE id = $1`, [followeeId]);
    if (target.rows.length === 0) return res.status(404).json({ error: `${followeeType} not found` });

    const result = await query(
      `INSERT INTO oml_follows (follower_id, followee_type, followee_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (follower_id, followee_type, followee_id) DO NOTHING
       RETURNING *`,
      [userId, followeeType, followeeId]
    );

    // Mutual user follows upgrade both rows to close_friend tier
    if (followeeType === 'user') {
      const mutual = await query(
        `SELECT id FROM oml_follows
         WHERE follower_id = $1 AND followee_type = 'user' AND followee_id = $2`,
        [followeeId, userId]
      );
      if (mutual.rows.length > 0) {
        await query(
          `UPDATE oml_follows SET tier = 'close_friend'
           WHERE followee_type = 'user'
             AND ((follower_id = $1 AND followee_id = $2) OR (follower_id = $2 AND followee_id = $1))`,
          [userId, followeeId]
        );
      }

      // Notify the followed user
      try {
        await query(
          `INSERT INTO oml_notifications (user_id, type, title, message, link)
           VALUES ($1, 'new_follower', 'New follower', $2, '/connections')`,
          [followeeId, `${req.user.username || 'Someone'} started following you`]
        );
      } catch { /* notifications are best-effort */ }
    }

    res.status(201).json(result.rows[0] || { already_following: true });
  } catch (err) {
    console.error('Error following:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/follows/:followeeType/:followeeId — unfollow
router.delete('/:followeeType/:followeeId', async (req, res) => {
  try {
    const { followeeType, followeeId } = req.params;
    const result = await query(
      `DELETE FROM oml_follows
       WHERE follower_id = $1 AND followee_type = $2 AND followee_id = $3
       RETURNING id`,
      [req.user.id, followeeType, followeeId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Not following' });

    // Downgrade the reverse edge from close_friend if it existed
    if (followeeType === 'user') {
      await query(
        `UPDATE oml_follows SET tier = 'follow'
         WHERE follower_id = $1 AND followee_type = 'user' AND followee_id = $2`,
        [followeeId, req.user.id]
      );
    }
    res.json({ unfollowed: true });
  } catch (err) {
    console.error('Error unfollowing:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/follows/status/:followeeType/:followeeId
router.get('/status/:followeeType/:followeeId', async (req, res) => {
  try {
    const { followeeType, followeeId } = req.params;
    const result = await query(
      `SELECT tier FROM oml_follows
       WHERE follower_id = $1 AND followee_type = $2 AND followee_id = $3`,
      [req.user.id, followeeType, followeeId]
    );
    res.json({
      following: result.rows.length > 0,
      tier: result.rows[0]?.tier || null,
    });
  } catch (err) {
    console.error('Error checking follow status:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/follows/following — who/what I follow
router.get('/following', async (req, res) => {
  try {
    const result = await query(
      `SELECT f.*,
        CASE f.followee_type
          WHEN 'user' THEN (SELECT COALESCE(u.name, u.username) FROM oml_users u WHERE u.id = f.followee_id)
          WHEN 'artist' THEN (SELECT ca.name FROM oml_catalog_artists ca WHERE ca.id = f.followee_id)
          WHEN 'venue' THEN (SELECT v.name FROM oml_venues v WHERE v.id = f.followee_id)
        END AS followee_name
       FROM oml_follows f
       WHERE f.follower_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error listing following:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/follows/followers — my followers (users only)
router.get('/followers', async (req, res) => {
  try {
    const result = await query(
      `SELECT f.id AS follow_id, f.tier, f.created_at,
              u.id, u.username, u.name AS display_name, u.avatar_url
       FROM oml_follows f
       JOIN oml_users u ON u.id = f.follower_id
       WHERE f.followee_type = 'user' AND f.followee_id = $1
       ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error listing followers:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/follows/counts/:followeeType/:followeeId — public counts
router.get('/counts/:followeeType/:followeeId', async (req, res) => {
  try {
    const { followeeType, followeeId } = req.params;
    const result = await query(
      `SELECT COUNT(*)::int AS followers FROM oml_follows
       WHERE followee_type = $1 AND followee_id = $2`,
      [followeeType, followeeId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error counting followers:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
