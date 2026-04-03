import { Router } from 'express';
import bcrypt from 'bcryptjs';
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

/**
 * PUT /api/profile/password
 * Change password — requires current_password and new_password
 */
router.put('/password', async (req, res) => {
  try {
    const { current_password, new_password } = req.body;

    if (!current_password || !new_password) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }

    if (new_password.length < 10) {
      return res.status(400).json({ error: 'New password must be at least 10 characters' });
    }
    if (!/[A-Z]/.test(new_password) || !/[a-z]/.test(new_password) || !/[0-9]/.test(new_password)) {
      return res.status(400).json({ error: 'Password must contain uppercase, lowercase, and a number' });
    }

    // Fetch current hash
    const userResult = await query(
      'SELECT password FROM oml_users WHERE id = $1',
      [req.user.id]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const validPassword = await bcrypt.compare(current_password, userResult.rows[0].password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    // Hash new password and update
    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(new_password, salt);

    await query(
      'UPDATE oml_users SET password = $1, updated_at = NOW() WHERE id = $2',
      [newHash, req.user.id]
    );

    await logActivity(req.user.id, 'user_profile', req.user.id, 'password_change', {});

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    console.error('Error changing password:', error);
    res.status(500).json({ error: 'Failed to change password' });
  }
});

export default router;
