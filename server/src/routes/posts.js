import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

const POST_TYPES = ['going', 'was_there', 'review', 'collected', 'now_spinning', 'text'];
const ENTITY_TYPES = ['event', 'artist', 'venue', 'album', 'trip'];
const VISIBILITIES = ['public', 'followers', 'friends'];

// Visibility clause: show public posts, own posts, and followers-only posts
// from people the viewer follows — and never posts across a block in either
// direction. ($n = viewer id)
const visibilityClause = (viewerParam) => `NOT EXISTS (
  SELECT 1 FROM oml_blocks b
  WHERE (b.user_id = ${viewerParam} AND b.blocked_user_id = p.user_id)
     OR (b.user_id = p.user_id AND b.blocked_user_id = ${viewerParam})
) AND (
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

// GET /api/posts/feed — the Fan Graph home feed: posts from followed
// users plus posts anchored to followed artists/venues, ranked by
// affinity (who/what you follow, your collection) with recency decay.
router.get('/feed', async (req, res) => {
  try {
    const userId = req.user.id;
    const limit = Math.min(parseInt(req.query.limit) || 30, 100);

    const result = await query(
      `WITH my_follows AS (
         SELECT followee_type, followee_id, tier FROM oml_follows WHERE follower_id = $1
       ),
       my_collection AS (
         SELECT DISTINCT LOWER(name) AS name FROM oml_artists WHERE user_id = $1
       ),
       candidate_posts AS (
         SELECT ${POST_SELECT},
           (SELECT tier FROM my_follows mf WHERE mf.followee_type = 'user' AND mf.followee_id = p.user_id) AS author_follow_tier,
           EXISTS (SELECT 1 FROM my_follows mf WHERE mf.followee_type = p.entity_type AND mf.followee_id = p.entity_id) AS anchored_to_followed,
           CASE WHEN p.entity_type = 'artist' THEN
             EXISTS (SELECT 1 FROM oml_catalog_artists ca
               WHERE ca.id = p.entity_id AND LOWER(ca.name) IN (SELECT name FROM my_collection))
           ELSE false END AS anchored_to_collection
         FROM oml_posts p
         JOIN oml_users u ON u.id = p.user_id
         WHERE p.parent_id IS NULL
           AND p.created_at > NOW() - INTERVAL '30 days'
           AND (
             p.user_id = $1
             OR EXISTS (SELECT 1 FROM my_follows mf WHERE mf.followee_type = 'user' AND mf.followee_id = p.user_id)
             OR EXISTS (SELECT 1 FROM my_follows mf WHERE mf.followee_type = p.entity_type AND mf.followee_id = p.entity_id)
           )
           AND ${visibilityClause('$1')}
       )
       SELECT *,
         (CASE WHEN author_follow_tier = 'close_friend' THEN 40
               WHEN author_follow_tier IS NOT NULL THEN 25 ELSE 0 END
          + CASE WHEN anchored_to_followed THEN 20 ELSE 0 END
          + CASE WHEN anchored_to_collection THEN 30 ELSE 0 END
          + LEAST(reaction_count * 3, 15)
          - (EXTRACT(EPOCH FROM (NOW() - created_at)) / 3600 / 6)
         )::numeric(10,2) AS feed_score
       FROM candidate_posts
       ORDER BY feed_score DESC, created_at DESC
       LIMIT $2`,
      [userId, limit]
    );

    // Attach entity labels so the client can render anchors
    const posts = result.rows;
    const artistIds = [...new Set(posts.filter((p) => p.entity_type === 'artist').map((p) => p.entity_id))];
    const venueIds = [...new Set(posts.filter((p) => p.entity_type === 'venue').map((p) => p.entity_id))];
    const eventIds = [...new Set(posts.filter((p) => p.entity_type === 'event').map((p) => p.entity_id))];
    const labels = { artist: {}, venue: {}, event: {} };
    if (artistIds.length) {
      const r = await query(`SELECT id, name FROM oml_catalog_artists WHERE id = ANY($1)`, [artistIds]);
      r.rows.forEach((x) => { labels.artist[x.id] = x.name; });
    }
    if (venueIds.length) {
      const r = await query(`SELECT id, name FROM oml_venues WHERE id = ANY($1)`, [venueIds]);
      r.rows.forEach((x) => { labels.venue[x.id] = x.name; });
    }
    if (eventIds.length) {
      const r = await query(
        `SELECT e.id, e.artist_name || ' @ ' || v.name AS name
         FROM oml_events e JOIN oml_venues v ON v.id = e.venue_id WHERE e.id = ANY($1)`,
        [eventIds]
      );
      r.rows.forEach((x) => { labels.event[x.id] = x.name; });
    }
    posts.forEach((p) => {
      if (p.entity_type && labels[p.entity_type]) p.entity_label = labels[p.entity_type][p.entity_id] || null;
    });

    res.json({ posts });
  } catch (err) {
    console.error('Error loading graph feed:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/:id/share — share text + deep link for a post
router.get('/:id/share', async (req, res) => {
  try {
    const result = await query(
      `SELECT p.*, u.username FROM oml_posts p JOIN oml_users u ON u.id = p.user_id WHERE p.id = $1`,
      [req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Post not found' });
    const p = result.rows[0];
    let label = '';
    if (p.entity_type === 'event') {
      const e = await query(
        `SELECT e.artist_name, v.name AS venue_name, v.city FROM oml_events e
         JOIN oml_venues v ON v.id = e.venue_id WHERE e.id = $1`, [p.entity_id]);
      if (e.rows.length) label = `${e.rows[0].artist_name} at ${e.rows[0].venue_name}, ${e.rows[0].city}`;
    }
    const base = process.env.PUBLIC_URL || 'https://open-music-lover.vercel.app';
    res.json({
      url: `${base}/?post=${p.id}`,
      text: p.type === 'going' ? `I'm going to see ${label} — who's coming? 🎸`
        : p.type === 'review' ? `My take on ${label}: "${(p.body || '').slice(0, 100)}"`
        : `${label ? `${label} — ` : ''}${(p.body || '').slice(0, 120)}`,
    });
  } catch (err) {
    console.error('Error building share link:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/posts/:id/report — report a post to the moderation queue
router.post('/:id/report', async (req, res) => {
  try {
    const { reason = 'other', detail } = req.body || {};
    const postCheck = await query('SELECT id FROM oml_posts WHERE id = $1', [req.params.id]);
    if (postCheck.rows.length === 0) return res.status(404).json({ error: 'Post not found' });

    await query(
      `INSERT INTO oml_reports (reporter_id, post_id, reason, detail)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (reporter_id, post_id) DO UPDATE SET reason = EXCLUDED.reason, detail = EXCLUDED.detail`,
      [req.user.id, req.params.id, reason, detail || null]
    );
    res.status(201).json({ reported: true });
  } catch (err) {
    console.error('Error reporting post:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/posts/reports — moderation queue (admin only), triaged by
// reporter trust score where available
router.get('/reports', async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const result = await query(
      `SELECT r.*, p.body AS post_body, p.type AS post_type, p.user_id AS author_id,
         au.username AS author_username, ru.username AS reporter_username
       FROM oml_reports r
       JOIN oml_posts p ON p.id = r.post_id
       JOIN oml_users au ON au.id = p.user_id
       JOIN oml_users ru ON ru.id = r.reporter_id
       WHERE r.status = 'open'
       ORDER BY r.created_at ASC
       LIMIT 100`
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error loading reports:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/posts/reports/:id — resolve a report (admin only)
router.put('/reports/:id', async (req, res) => {
  try {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Admin only' });
    const { status, delete_post: deletePost } = req.body || {};
    if (!['actioned', 'dismissed'].includes(status)) {
      return res.status(400).json({ error: 'status must be actioned or dismissed' });
    }
    const result = await query(
      'UPDATE oml_reports SET status = $1 WHERE id = $2 RETURNING *',
      [status, req.params.id]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Report not found' });
    if (status === 'actioned' && deletePost) {
      await query('DELETE FROM oml_posts WHERE id = $1', [result.rows[0].post_id]);
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error resolving report:', err);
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
