import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

/**
 * GET /api/feed
 * Combined feed: friend activity + own recent activity, with reactions/comment counts
 */
router.get('/', async (req, res) => {
  try {
    const { limit = 30, offset = 0 } = req.query;

    // Get friend activity (from connected users)
    const feedResult = await query(`
      SELECT
        a.id, a.user_id, a.entity_type, a.entity_id, a.action, a.details, a.created_at,
        u.username, u.name AS user_name, u.avatar_url,
        COALESCE(r.reaction_count, 0)::int AS reaction_count,
        COALESCE(c.comment_count, 0)::int AS comment_count,
        EXISTS(SELECT 1 FROM oml_feed_reactions fr WHERE fr.activity_id = a.id AND fr.user_id = $1) AS user_reacted
      FROM oml_activity a
      JOIN oml_users u ON u.id = a.user_id
      LEFT JOIN (
        SELECT activity_id, COUNT(*) AS reaction_count FROM oml_feed_reactions GROUP BY activity_id
      ) r ON r.activity_id = a.id
      LEFT JOIN (
        SELECT activity_id, COUNT(*) AS comment_count FROM oml_feed_comments GROUP BY activity_id
      ) c ON c.activity_id = a.id
      WHERE a.user_id IN (
        SELECT invitee_id FROM oml_connections WHERE inviter_id = $1 AND status = 'accepted'
        UNION
        SELECT inviter_id FROM oml_connections WHERE invitee_id = $1 AND status = 'accepted'
        UNION
        SELECT $1
      )
      AND a.action IN ('create', 'update')
      ORDER BY a.created_at DESC
      LIMIT $2 OFFSET $3
    `, [req.user.id, limit, offset]);

    res.json(feedResult.rows);
  } catch (error) {
    console.error('Error fetching feed:', error);
    res.status(500).json({ error: 'Failed to fetch feed' });
  }
});

/**
 * POST /api/feed/:activityId/react
 * Toggle a reaction on an activity
 */
router.post('/:activityId/react', async (req, res) => {
  try {
    const { activityId } = req.params;
    const { type = 'like' } = req.body;

    // Check if already reacted
    const existing = await query(
      'SELECT id FROM oml_feed_reactions WHERE user_id = $1 AND activity_id = $2',
      [req.user.id, activityId]
    );

    if (existing.rows.length > 0) {
      // Remove reaction (toggle off)
      await query('DELETE FROM oml_feed_reactions WHERE user_id = $1 AND activity_id = $2', [req.user.id, activityId]);
      res.json({ reacted: false });
    } else {
      // Add reaction
      await query(
        'INSERT INTO oml_feed_reactions (user_id, activity_id, reaction_type) VALUES ($1, $2, $3)',
        [req.user.id, activityId, type]
      );

      // Notify the activity owner
      try {
        const activityOwner = await query(
          'SELECT user_id FROM oml_activity WHERE id = $1',
          [activityId]
        );
        const ownerId = activityOwner.rows[0]?.user_id;
        if (ownerId && ownerId !== req.user.id) {
          const reactor = await query('SELECT username FROM oml_users WHERE id = $1', [req.user.id]);
          const reactorName = reactor.rows[0]?.username || 'Someone';
          await query(
            `INSERT INTO oml_notifications (user_id, type, title, message, is_read)
             VALUES ($1, 'reaction', $2, $3, false)`,
            [ownerId, `${reactorName} liked your activity`, `${reactorName} reacted to something you shared`]
          );
        }
      } catch (e) { /* notification is best-effort */ }

      res.json({ reacted: true });
    }
  } catch (error) {
    console.error('Error toggling reaction:', error);
    res.status(500).json({ error: 'Failed to react' });
  }
});

/**
 * GET /api/feed/:activityId/comments
 * Get comments on an activity
 */
router.get('/:activityId/comments', async (req, res) => {
  try {
    const { activityId } = req.params;
    const result = await query(`
      SELECT c.id, c.content, c.created_at, u.username, u.name AS user_name, u.avatar_url
      FROM oml_feed_comments c
      JOIN oml_users u ON u.id = c.user_id
      WHERE c.activity_id = $1
      ORDER BY c.created_at ASC
    `, [activityId]);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching comments:', error);
    res.status(500).json({ error: 'Failed to fetch comments' });
  }
});

/**
 * POST /api/feed/:activityId/comments
 * Add a comment on an activity
 */
router.post('/:activityId/comments', async (req, res) => {
  try {
    const { activityId } = req.params;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return res.status(400).json({ error: 'Comment cannot be empty' });
    }

    const result = await query(
      `INSERT INTO oml_feed_comments (user_id, activity_id, content)
       VALUES ($1, $2, $3) RETURNING *`,
      [req.user.id, activityId, content.trim()]
    );

    // Get the comment with user info
    const comment = await query(`
      SELECT c.id, c.content, c.created_at, u.username, u.name AS user_name, u.avatar_url
      FROM oml_feed_comments c
      JOIN oml_users u ON u.id = c.user_id
      WHERE c.id = $1
    `, [result.rows[0].id]);

    // Notify the activity owner
    try {
      const activityOwner = await query(
        'SELECT user_id FROM oml_activity WHERE id = $1',
        [activityId]
      );
      const ownerId = activityOwner.rows[0]?.user_id;
      if (ownerId && ownerId !== req.user.id) {
        const commenter = await query('SELECT username FROM oml_users WHERE id = $1', [req.user.id]);
        const commenterName = commenter.rows[0]?.username || 'Someone';
        await query(
          `INSERT INTO oml_notifications (user_id, type, title, message, is_read)
           VALUES ($1, 'comment', $2, $3, false)`,
          [ownerId, `${commenterName} commented`, `${commenterName} commented on your activity`]
        );
      }
    } catch (e) { /* notification is best-effort */ }

    res.status(201).json(comment.rows[0]);
  } catch (error) {
    console.error('Error adding comment:', error);
    res.status(500).json({ error: 'Failed to add comment' });
  }
});

/**
 * GET /api/feed/concerts/nearby
 * Discover upcoming concerts using Bandsintown API (free alternative to Songkick)
 * Based on user's collection artists
 */
router.get('/concerts/nearby', async (req, res) => {
  try {
    // Get user's top artists
    const artistsResult = await query(
      'SELECT name FROM oml_artists WHERE user_id = $1 ORDER BY personal_rating DESC NULLS LAST, created_at DESC LIMIT 10',
      [req.user.id]
    );

    if (artistsResult.rows.length === 0) {
      return res.json({ events: [], message: 'Add artists to your collection to discover nearby concerts' });
    }

    const events = [];
    // Query Bandsintown for each artist (free public API)
    for (const artist of artistsResult.rows.slice(0, 5)) {
      try {
        const encodedName = encodeURIComponent(artist.name);
        const bitRes = await fetch(
          `https://rest.bandsintown.com/artists/${encodedName}/events?app_id=oml_open_music_lover&date=upcoming`,
          { headers: { Accept: 'application/json' } }
        );

        if (bitRes.ok) {
          const data = await bitRes.json();
          if (Array.isArray(data)) {
            events.push(...data.slice(0, 3).map(e => ({
              artist: artist.name,
              title: e.title || `${artist.name} live`,
              venue: e.venue?.name || 'TBA',
              city: e.venue?.city || '',
              region: e.venue?.region || '',
              country: e.venue?.country || '',
              date: e.datetime,
              url: e.url,
              lineup: e.lineup || [artist.name],
              source: 'bandsintown',
            })));
          }
        }
      } catch (e) {
        // Skip individual artist failures
        console.error(`Bandsintown lookup failed for ${artist.name}:`, e.message);
      }
    }

    // Sort by date
    events.sort((a, b) => new Date(a.date) - new Date(b.date));

    res.json({ events: events.slice(0, 20) });
  } catch (error) {
    console.error('Error discovering concerts:', error);
    res.status(500).json({ error: 'Failed to discover concerts' });
  }
});

export default router;
