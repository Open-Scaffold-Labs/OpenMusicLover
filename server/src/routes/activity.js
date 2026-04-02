import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

/**
 * GET /api/activity
 * List recent activity for user
 * Support ?limit= query param (default 50)
 */
router.get('/', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 50, 500);

    const result = await query(
      `SELECT
        id, user_id, entity_type, entity_id, action, details,
        created_at
      FROM oml_activity
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2`,
      [req.user.id, limit]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching activity:', error);
    res.status(500).json({ error: 'Failed to fetch activity' });
  }
});

export default router;
