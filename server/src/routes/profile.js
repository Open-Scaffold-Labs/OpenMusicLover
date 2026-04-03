import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

/**
 * PUT /api/profile
 * Update user profile information (name, email, bio, favorite_genres)
 * Returns updated user row
 */
router.put('/', async (req, res) => {
  try {
    const { name, email, bio, favorite_genres } = req.body;

    const result = await query(
      `UPDATE oml_users SET
        name = COALESCE($1, name),
        email = COALESCE($2, email),
        bio = COALESCE($3, bio),
        favorite_genres = COALESCE($4, favorite_genres),
        updated_at = NOW()
      WHERE id = $5
      RETURNING id, username, name, email, bio, favorite_genres AS "favoriteGenres", avatar_url AS "avatarUrl"`,
      [
        name || null,
        email || null,
        bio || null,
        favorite_genres || null,
        req.user.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = result.rows[0];
    await logActivity(req.user.id, 'user_profile', req.user.id, 'update', {
      fields: Object.keys(req.body),
    });

    res.json(user);
  } catch (error) {
    console.error('Error updating profile:', error);
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

export default router;
