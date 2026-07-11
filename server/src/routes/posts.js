import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

const POST_TYPES = ['going', 'was_there', 'review', 'collected', 'now_spinning', 'text'];
const ENTITY_TYPES = ['event', 'artist', 'venue', 'album', 'trip'];
const VISIBILITIES = ['public', 'followers', 'friends'];

// Visibility clause: show public posts, own posts, and followers-only posts
// from people the viewer follows. ($n = viewer id)
const visibilityClause = (viewerParam) => `(
  p.visibility = 'public'
  OR p.user_id = ${viewerParam}
  OR (p.visibility = 'followers' AND EXISTS (
    SELECT 1 FROM oml_follows f
    WHERE f.follower_id = ${viewerParam} AND f.followee_type = 'user' AND f.followee_id = p.user_id
  ))
  OR (p.visibility = 'friends' AND EXISTS (
    SELECT 1 FROM oml_connections c
    WHERE c.status = 'accepted'
      AND ((c.inviter_id = ${viewerParam} AND c.invitee_id = p.user_id)
        OR (c.invitee_id = ${viewerParam} AND c.inviter_id = p.user_id))
  ))
)`;

const POST_SELECT = `
  p.*, u.username, u.name AS display_name, u.avatar_url,
  (SELECT COUNT(*) FROM oml_post_reactions r WHERE r.post_id = p.id)::int AS reaction_count,
  (SELECT COUNT(*) FROM oml_posts rep WHERE rep.parent_id = p.id)::int AS reply_count,
  EXISTS (SELECT 1 FROM oml_post_reactions r WHERE r.post_id = p.id AND r.user_id = $1) AS my_reaction
`;

// POST /api/posts — the composer
router.post('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      type = 'text', body, rating, entity_type: entityType, entity_id: entityId,
      visibility = 'public', parent_id: parentId, media = [],
    } = req.body || {};

    if (!POST_TYPES.includes(type)) {
      return res.status(400).json({ error: `type must be one of: ${POST_TYPES.join(', ')}` });
    }
    if (!VISIBILITIES.includes(visibility)) {
      return res.status(400).json({ error: `visibility must be one of: ${VISIBILITIES.join(', ')}` });
    }

    if (parentId) {
      // Reply: inherit anchor from parent
      const parentRes = await query('SELECT id FROM oml_posts WHERE id = $1', [parentId]);
      if (parentRes.rows.length === 0) return res.status(404).json({ error: 'Parent post not found' });
      if (!body || !body.trim()) return res.status(400).json({ error: 'Reply body is required' });
    } else {
      // Top-level: must anchor to an entity
      if (!ENTITY_TYPES.includes(entityType) || !entityId) {
        return res.status(400).json({ error: 'Every post must be anchored to a music entity (entity_type + entity_id)' });
      }
      if (type === 'text' && (!body || !body.trim())) {
        return res.status(400).json({ error: 'Post body is required' });
      }
      if (type === 'review' && rating != null && (rating < 1 || rating > 5)) {
        return res.status(400).json({ error: 'rating must be 1–5' });
      }
    }

    const result = await query(
      `INSERT INTO oml_posts (user_id, type, body, rating, media, entity_type, entity_id, visibility, parent_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        userId, type, body?.trim() || null, rating || null, JSON.stringify(media),
        parentId ? null : entityType, parentId ? null : entityId,
        visibility, parentId || null,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error creating post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/wall/:entityType/:entityId — the wall for any entity
router.get('/wall/:entityType/:entityId', async (req, res) => {
  try {
    const userId = req.user.id;
    const { entityType, entityId } = req.params;
    const { limit = 50, before } = req.query;
    if (!ENTITY_TYPES.includes(entityType)) {
      return res.status(400).json({ error: 'Invalid entity type' });
    }

    const params = [userId, entityType, parseInt(entityId)];
    let beforeClause = '';
    if (before) { params.push(before); beforeClause = `AND p.created_at < $${params.length}`; }
    params.push(Math.min(parseInt(limit), 100));

    const postsRes = await query(
      `SELECT ${POST_SELECT}
       FROM oml_posts p
       JOIN oml_users u ON u.id = p.user_id
       WHERE p.entity_type = $2 AND p.entity_id = $3 AND p.parent_id IS NULL
         ${beforeClause}
         AND ${visibilityClause('$1')}
       ORDER BY p.created_at DESC
       LIMIT $${params.length}`,
      params
    );

    // Event walls also get the "who's going" roster from confirmed orders
    let going = null;
    if (entityType === 'event') {
      const goingRes = await query(
        `SELECT DISTINCT u.id, u.username, u.name AS display_name, u.avatar_url
         FROM oml_orders o JOIN oml_users u ON u.id = o.user_id
         WHERE o.event_id = $1 AND o.status = 'confirmed'
         LIMIT 50`,
        [parseInt(entityId)]
      );
      going = {
        count: goingRes.rows.length,
        users: goingRes.rows,
        viewer_going: goingRes.rows.some((u) => u.id === userId),
      };
    }

    res.json({ posts: postsRes.rows, going });
  } catch (err) {
    console.error('Error loading wall:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/:id/replies
router.get('/:id/replies', async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await query(
      `SELECT ${POST_SELECT}
       FROM oml_posts p
       JOIN oml_users u ON u.id = p.user_id
       WHERE p.parent_id = $2
       ORDER BY p.created_at ASC
       LIMIT 200`,
      [userId, req.params.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error loading replies:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/posts/:id/react — toggle a like
router.post('/:id/react', async (req, res) => {
  try {
    const userId = req.user.id;
    const postId = req.params.id;
    const { reaction_type: reactionType = 'like' } = req.body || {};

    const existing = await query(
      'SELECT id FROM oml_post_reactions WHERE user_id = $1 AND post_id = $2',
      [userId, postId]
    );
    if (existing.rows.length > 0) {
      await query('DELETE FROM oml_post_reactions WHERE id = $1', [existing.rows[0].id]);
      return res.json({ reacted: false });
    }
    await query(
      'INSERT INTO oml_post_reactions (user_id, post_id, reaction_type) VALUES ($1, $2, $3)',
      [userId, postId, reactionType]
    );
    res.json({ reacted: true });
  } catch (err) {
    console.error('Error reacting to post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/user/:userId — a user's posts (profile view)
router.get('/user/:userId', async (req, res) => {
  try {
    const viewerId = req.user.id;
    const result = await query(
      `SELECT ${POST_SELECT}
       FROM oml_posts p
       JOIN oml_users u ON u.id = p.user_id
       WHERE p.user_id = $2 AND p.parent_id IS NULL
         AND ${visibilityClause('$1')}
       ORDER BY p.created_at DESC
       LIMIT 100`,
      [viewerId, req.params.userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error loading user posts:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/posts/:id — delete own post
router.delete('/:id', async (req, res) => {
  try {
    const result = await query(
      'DELETE FROM oml_posts WHERE id = $1 AND user_id = $2 RETURNING id',
      [req.params.id, req.user.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Post not found' });
    res.json({ deleted: true });
  } catch (err) {
    console.error('Error deleting post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
