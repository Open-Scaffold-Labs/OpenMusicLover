import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// GET / — list notifications for the current user
router.get('/', async (req, res) => {
  try {
    const result = await query(
      `SELECT * FROM oml_notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 50`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching notifications:', err);
    res.status(500).json({ error: 'Failed to fetch notifications' });
  }
});

// GET /unread-count — quick badge count
router.get('/unread-count', async (req, res) => {
  try {
    const result = await query(
      `SELECT COUNT(*) as count FROM oml_notifications
       WHERE user_id = $1 AND is_read = false`,
      [req.user.id]
    );
    res.json({ count: parseInt(result.rows[0]?.count || 0) });
  } catch (err) {
    res.status(500).json({ error: 'Failed to count notifications' });
  }
});

// PUT /:id/read — mark a single notification as read
router.put('/:id/read', async (req, res) => {
  try {
    await query(
      `UPDATE oml_notifications SET is_read = true WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark notification as read' });
  }
});

// PUT /read-all — mark all as read
router.put('/read-all', async (req, res) => {
  try {
    await query(
      `UPDATE oml_notifications SET is_read = true WHERE user_id = $1`,
      [req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

// DELETE /:id — delete a notification
router.delete('/:id', async (req, res) => {
  try {
    await query(
      `DELETE FROM oml_notifications WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete notification' });
  }
});

export default router;
