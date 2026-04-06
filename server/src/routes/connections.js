import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

/**
 * GET /api/connections
 * List all connections for user (as inviter and invitee)
 * Includes user names and status
 */
router.get('/', async (req, res) => {
  try {
    const result = await query(
      `SELECT
        c.id, c.inviter_id AS "inviterId", c.invitee_id AS "inviteeId",
        c.status, c.invite_message AS "inviteMessage",
        c.created_at AS "createdAt", c.updated_at AS "updatedAt",
        u_inviter.username as inviter_username,
        u_invitee.username as invitee_username
      FROM oml_connections c
      JOIN oml_users u_inviter ON c.inviter_id = u_inviter.id
      JOIN oml_users u_invitee ON c.invitee_id = u_invitee.id
      WHERE (c.inviter_id = $1 OR c.invitee_id = $1) AND c.status = 'accepted'
      ORDER BY c.created_at DESC`,
      [req.user.id]
    );

    // Reshape to include connectedUser object
    const connections = result.rows.map(row => ({
      ...row,
      connectedUser: {
        username: row.inviterId === req.user.id ? row.invitee_username : row.inviter_username,
      },
    }));

    res.json(connections);
  } catch (error) {
    console.error('Error fetching connections:', error);
    res.status(500).json({ error: 'Failed to fetch connections' });
  }
});
/**
 * GET /api/connections/pending
 * Get pending invitations received by the current user
 */
router.get('/pending', async (req, res) => {
  try {
    const result = await query(
      `SELECT
        c.id, c.inviter_id AS "inviterId", c.invitee_id AS "inviteeId",
        c.status, c.invite_message AS "message",
        c.created_at AS "createdAt", c.updated_at AS "updatedAt",
        u_inviter.username as inviter_username,
        u_inviter.name as inviter_name
      FROM oml_connections c
      JOIN oml_users u_inviter ON c.inviter_id = u_inviter.id
      WHERE c.invitee_id = $1 AND c.status = 'pending'
      ORDER BY c.created_at DESC`,
      [req.user.id]
    );

    // Reshape to include invitingUser object
    const invites = result.rows.map(row => ({
      ...row,
      invitingUser: {
        username: row.inviter_username,
        name: row.inviter_name,
      },
    }));

    res.json(invites);
  } catch (error) {
    console.error('Error fetching pending invites:', error);
    res.status(500).json({ error: 'Failed to fetch pending invites' });
  }
});

/**
 * GET /api/connections/sent
 * Get invitations sent by the current user
 */
router.get('/sent', async (req, res) => {
  try {
    const result = await query(
      `SELECT
        c.id, c.inviter_id AS "inviterId", c.invitee_id AS "inviteeId",
        c.status, c.invite_message AS "message",
        c.created_at AS "createdAt", c.updated_at AS "updatedAt",
        u_invitee.username as invitee_username,
        u_invitee.name as invitee_name
      FROM oml_connections c
      JOIN oml_users u_invitee ON c.invitee_id = u_invitee.id
      WHERE c.inviter_id = $1 AND c.status = 'pending'
      ORDER BY c.created_at DESC`,
      [req.user.id]
    );

    // Reshape to include invitedUser object
    const invites = result.rows.map(row => ({
      ...row,
      invitedUser: {
        username: row.invitee_username,
        name: row.invitee_name,
      },
    }));

    res.json(invites);
  } catch (error) {
    console.error('Error fetching sent invites:', error);
    res.status(500).json({ error: 'Failed to fetch sent invites' });
  }
});
/**
 * POST /api/connections/invite
 * Create connection invitation
 * Required: invitee_username
 * Optional: invite_message
 */
router.post('/invite', async (req, res) => {
  try {
    const { invitee_username, recipientUsername, invite_message, message } = req.body;
    const effectiveUsername = invitee_username || recipientUsername;
    const effectiveMessage = invite_message || message;

    if (!effectiveUsername) {
      return res.status(400).json({ error: 'recipientUsername is required' });
    }

    // Look up invitee by username
    const inviteeResult = await query(
      `SELECT id FROM oml_users WHERE username = $1`,
      [effectiveUsername]
    );

    if (inviteeResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const invitee_id = inviteeResult.rows[0].id;

    // Prevent self-invites
    if (invitee_id === req.user.id) {
      return res.status(400).json({ error: 'Cannot invite yourself' });
    }
    // Check for existing connection
    const existingResult = await query(
      `SELECT id FROM oml_connections
       WHERE (inviter_id = $1 AND invitee_id = $2) OR
             (inviter_id = $2 AND invitee_id = $1)`,
      [req.user.id, invitee_id]
    );

    if (existingResult.rows.length > 0) {
      return res
        .status(400)
        .json({ error: 'Connection already exists with this user' });
    }

    const result = await query(
      `INSERT INTO oml_connections (
        inviter_id, invitee_id, status, invite_message, created_at, updated_at
      ) VALUES ($1, $2, 'pending', $3, NOW(), NOW())
      RETURNING *`,
      [req.user.id, invitee_id, effectiveMessage || null]
    );

    const connection = result.rows[0];
    await logActivity(req.user.id, 'connections', connection.id, 'create', {
      invitee_id,
      status: 'pending',
    });

    // Notify the invitee
    try {
      const inviter = await query('SELECT username FROM oml_users WHERE id = $1', [req.user.id]);
      const inviterName = inviter.rows[0]?.username || 'Someone';
      await query(
        `INSERT INTO oml_notifications (user_id, type, title, message, link, is_read)
         VALUES ($1, 'connection', $2, $3, '/connections', false)`,
        [invitee_id, `${inviterName} wants to connect`, `${inviterName} sent you a connection request`]
      );
    } catch (e) { /* best-effort */ }

    res.status(201).json(connection);
  } catch (error) {
    console.error('Error creating connection invitation:', error);
    res.status(500).json({ error: 'Failed to create connection invitation' });
  }
});
/**
 * PUT /api/connections/:id/accept
 * Accept connection invitation (only if invitee_id matches req.user.id)
 */
router.put('/:id/accept', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership (user must be the invitee)
    const checkResult = await query(
      `SELECT id, status FROM oml_connections WHERE id = $1 AND invitee_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    if (checkResult.rows[0].status !== 'pending') {
      return res.status(400).json({
        error: `Cannot accept connection with status '${checkResult.rows[0].status}'`,
      });
    }

    const result = await query(
      `UPDATE oml_connections SET
        status = 'accepted',
        updated_at = NOW()
      WHERE id = $1 AND invitee_id = $2
      RETURNING *`,
      [id, req.user.id]
    );

    const connection = result.rows[0];
    await logActivity(req.user.id, 'connections', connection.id, 'accept');

    res.json(connection);
  } catch (error) {
    console.error('Error accepting connection:', error);
    res.status(500).json({ error: 'Failed to accept connection' });
  }
});
/**
 * PUT /api/connections/:id/decline
 * Decline connection invitation (only if invitee_id matches req.user.id)
 */
router.put('/:id/decline', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership (user must be the invitee)
    const checkResult = await query(
      `SELECT id, status FROM oml_connections WHERE id = $1 AND invitee_id = $2`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    if (checkResult.rows[0].status !== 'pending') {
      return res.status(400).json({
        error: `Cannot decline connection with status '${checkResult.rows[0].status}'`,
      });
    }

    const result = await query(
      `UPDATE oml_connections SET
        status = 'declined',
        updated_at = NOW()
      WHERE id = $1 AND invitee_id = $2
      RETURNING *`,
      [id, req.user.id]
    );

    const connection = result.rows[0];
    await logActivity(req.user.id, 'connections', connection.id, 'decline');

    res.json(connection);
  } catch (error) {
    console.error('Error declining connection:', error);
    res.status(500).json({ error: 'Failed to decline connection' });
  }
});
/**
 * DELETE /api/connections/:id
 * Remove connection (either party can remove)
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    // Verify ownership (either inviter or invitee)
    const checkResult = await query(
      `SELECT id FROM oml_connections
       WHERE id = $1 AND (inviter_id = $2 OR invitee_id = $2)`,
      [id, req.user.id]
    );

    if (checkResult.rows.length === 0) {
      return res.status(404).json({ error: 'Connection not found' });
    }

    await query(
      `DELETE FROM oml_connections
       WHERE id = $1 AND (inviter_id = $2 OR invitee_id = $2)`,
      [id, req.user.id]
    );

    await logActivity(req.user.id, 'connections', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting connection:', error);
    res.status(500).json({ error: 'Failed to delete connection' });
  }
});

export default router;