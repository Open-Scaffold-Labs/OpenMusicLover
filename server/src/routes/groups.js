import { Router } from 'express';
import { query } from '../db.js';
import pool from '../db.js';

const router = Router();

/**
 * POST /api/groups
 * Create a group ticket session for a specific event + section.
 * The creator becomes the organizer.
 * Body: { event_id, event_section_id, name? }
 */
router.post('/', async (req, res) => {
  try {
    const userId = req.user.id;
    const { event_id, event_section_id, name } = req.body;

    if (!event_id || !event_section_id) {
      return res.status(400).json({ error: 'event_id and event_section_id are required' });
    }

    // Verify event exists and get details
    const eventRes = await query(
      `SELECT e.*, v.name AS venue_name, es.price, vs.name AS section_name, vs.section_type
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.event_id = e.id AND es.id = $2
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE e.id = $1`,
      [event_id, event_section_id]
    );

    if (eventRes.rows.length === 0) {
      return res.status(404).json({ error: 'Event or section not found' });
    }

    const event = eventRes.rows[0];

    // Generate a short share code
    const { randomBytes } = await import('crypto');
    const shareCode = 'GRP-' + randomBytes(3).toString('hex').toUpperCase();

    const groupName = name || `${event.artist_name} Group`;

    const result = await query(
      `INSERT INTO oml_group_sessions (organizer_id, event_id, event_section_id, name, share_code, status)
       VALUES ($1, $2, $3, $4, $5, 'open')
       RETURNING *`,
      [userId, event_id, event_section_id, groupName, shareCode]
    );

    const group = result.rows[0];

    // Auto-add organizer as a member
    await query(
      `INSERT INTO oml_group_members (group_id, user_id, role, status)
       VALUES ($1, $2, 'organizer', 'joined')`,
      [group.id, userId]
    );

    res.status(201).json({
      ...group,
      event: {
        title: event.title,
        artist_name: event.artist_name,
        event_date: event.event_date,
        venue_name: event.venue_name,
        section_name: event.section_name,
        price: event.price,
      },
      members: [{ user_id: userId, role: 'organizer', status: 'joined', name: req.user.name || req.user.username }],
    });
  } catch (err) {
    console.error('Error creating group:', err);
    res.status(500).json({ error: 'Failed to create group session' });
  }
});

/**
 * GET /api/groups/my
 * Get all groups the current user is part of (as organizer or member).
 */
router.get('/my', async (req, res) => {
  try {
    const userId = req.user.id;

    const result = await query(
      `SELECT gs.*,
        e.title AS event_title, e.artist_name, e.event_date, e.image_url AS event_image,
        v.name AS venue_name,
        vs.name AS section_name,
        es.price,
        gm.role AS my_role,
        u.name AS organizer_name, u.username AS organizer_username,
        (SELECT COUNT(*) FROM oml_group_members WHERE group_id = gs.id AND status = 'joined') AS member_count
       FROM oml_group_sessions gs
       JOIN oml_group_members gm ON gm.group_id = gs.id AND gm.user_id = $1
       JOIN oml_events e ON e.id = gs.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.id = gs.event_section_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       JOIN oml_users u ON u.id = gs.organizer_id
       WHERE gm.status IN ('joined', 'invited')
       ORDER BY gs.created_at DESC`,
      [userId]
    );

    res.json(result.rows);
  } catch (err) {
    console.error('Error fetching groups:', err);
    res.status(500).json({ error: 'Failed to fetch groups' });
  }
});

/**
 * GET /api/groups/:id
 * Get full group details with all members and their seat picks.
 */
router.get('/:id', async (req, res) => {
  try {
    const groupId = req.params.id;
    const userId = req.user.id;

    // Verify user is a member
    const memberCheck = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, userId]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Not a member of this group' });
    }

    // Get group details
    const groupRes = await query(
      `SELECT gs.*,
        e.title AS event_title, e.artist_name, e.event_date, e.image_url AS event_image,
        e.start_time, e.doors_time,
        v.name AS venue_name, v.city, v.state,
        vs.name AS section_name, vs.section_type, vs.id AS venue_section_id,
        es.price, es.available
       FROM oml_group_sessions gs
       JOIN oml_events e ON e.id = gs.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.id = gs.event_section_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE gs.id = $1`,
      [groupId]
    );

    if (groupRes.rows.length === 0) {
      return res.status(404).json({ error: 'Group not found' });
    }

    const group = groupRes.rows[0];

    // Get all members with their seat picks
    const membersRes = await query(
      `SELECT gm.*, u.name, u.username, u.avatar_url,
        gm.selected_seats
       FROM oml_group_members gm
       JOIN oml_users u ON u.id = gm.user_id
       WHERE gm.group_id = $1
       ORDER BY gm.role DESC, gm.created_at ASC`,
      [groupId]
    );

    // Get seat labels for any selected seats
    const allSeatIds = membersRes.rows.flatMap(m => m.selected_seats || []);
    let seatLabels = {};
    if (allSeatIds.length > 0) {
      const placeholders = allSeatIds.map((_, i) => `$${i + 1}`).join(',');
      const seatsRes = await query(
        `SELECT id, row_label, seat_number FROM oml_seats WHERE id IN (${placeholders})`,
        allSeatIds
      );
      for (const s of seatsRes.rows) {
        seatLabels[s.id] = `Row ${s.row_label}, Seat ${s.seat_number}`;
      }
    }

    const members = membersRes.rows.map(m => ({
      ...m,
      seat_labels: (m.selected_seats || []).map(id => seatLabels[id] || `Seat #${id}`),
    }));

    res.json({
      ...group,
      members,
      total_seats: allSeatIds.length,
      total_cost: allSeatIds.length * parseFloat(group.price),
    });
  } catch (err) {
    console.error('Error fetching group:', err);
    res.status(500).json({ error: 'Failed to fetch group details' });
  }
});

/**
 * POST /api/groups/:id/invite
 * Invite a connection to the group.
 * Body: { user_id } or { username }
 */
router.post('/:id/invite', async (req, res) => {
  try {
    const groupId = req.params.id;
    const userId = req.user.id;
    const { user_id: inviteeId, username } = req.body;

    // Verify organizer or member
    const memberCheck = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2 AND status = $3',
      [groupId, userId, 'joined']
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Only group members can invite' });
    }

    // Resolve invitee
    let targetUserId = inviteeId;
    if (!targetUserId && username) {
      const userRes = await query('SELECT id FROM oml_users WHERE username = $1', [username]);
      if (userRes.rows.length === 0) {
        return res.status(404).json({ error: 'User not found' });
      }
      targetUserId = userRes.rows[0].id;
    }

    if (!targetUserId) {
      return res.status(400).json({ error: 'user_id or username is required' });
    }

    // Check not already a member
    const existingCheck = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, targetUserId]
    );
    if (existingCheck.rows.length > 0) {
      return res.status(409).json({ error: 'User is already in or invited to this group' });
    }

    // Check group isn't full (max 6 members)
    const countRes = await query(
      'SELECT COUNT(*) AS count FROM oml_group_members WHERE group_id = $1',
      [groupId]
    );
    if (parseInt(countRes.rows[0].count) >= 6) {
      return res.status(400).json({ error: 'Group is full (maximum 6 members)' });
    }

    await query(
      `INSERT INTO oml_group_members (group_id, user_id, role, status, invited_by)
       VALUES ($1, $2, 'member', 'invited', $3)`,
      [groupId, targetUserId, userId]
    );

    // Create a notification for the invitee
    await query(
      `INSERT INTO oml_activity (user_id, entity_type, entity_id, action, details)
       VALUES ($1, 'group', $2, 'group_invite', $3)`,
      [targetUserId, groupId, `${req.user.name || req.user.username} invited you to a group ticket session`]
    ).catch(() => {});

    res.json({ message: 'Invitation sent', user_id: targetUserId });
  } catch (err) {
    console.error('Error inviting to group:', err);
    res.status(500).json({ error: 'Failed to send invitation' });
  }
});

/**
 * POST /api/groups/:id/join
 * Accept an invitation or join via share code.
 * Body: { share_code? } — if joining by code rather than invitation
 */
router.post('/:id/join', async (req, res) => {
  try {
    const groupId = req.params.id;
    const userId = req.user.id;

    // Check if already a member
    const existing = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, userId]
    );

    if (existing.rows.length > 0) {
      if (existing.rows[0].status === 'invited') {
        // Accept invitation
        await query(
          'UPDATE oml_group_members SET status = $1, updated_at = NOW() WHERE group_id = $2 AND user_id = $3',
          ['joined', groupId, userId]
        );
        return res.json({ message: 'Invitation accepted' });
      }
      return res.json({ message: 'Already a member' });
    }

    // Check group capacity
    const countRes = await query(
      'SELECT COUNT(*) AS count FROM oml_group_members WHERE group_id = $1',
      [groupId]
    );
    if (parseInt(countRes.rows[0].count) >= 6) {
      return res.status(400).json({ error: 'Group is full' });
    }

    // Verify group exists and is open
    const groupRes = await query(
      'SELECT * FROM oml_group_sessions WHERE id = $1 AND status = $2',
      [groupId, 'open']
    );
    if (groupRes.rows.length === 0) {
      return res.status(404).json({ error: 'Group not found or not accepting members' });
    }

    await query(
      `INSERT INTO oml_group_members (group_id, user_id, role, status)
       VALUES ($1, $2, 'member', 'joined')`,
      [groupId, userId]
    );

    res.json({ message: 'Joined group' });
  } catch (err) {
    console.error('Error joining group:', err);
    res.status(500).json({ error: 'Failed to join group' });
  }
});

/**
 * POST /api/groups/join-by-code
 * Join a group using a share code.
 * Body: { share_code }
 */
router.post('/join-by-code', async (req, res) => {
  try {
    const userId = req.user.id;
    const { share_code } = req.body;

    if (!share_code) {
      return res.status(400).json({ error: 'share_code is required' });
    }

    const groupRes = await query(
      'SELECT * FROM oml_group_sessions WHERE share_code = $1 AND status = $2',
      [share_code.toUpperCase(), 'open']
    );
    if (groupRes.rows.length === 0) {
      return res.status(404).json({ error: 'Group not found or not accepting members' });
    }

    const group = groupRes.rows[0];

    // Check not already a member
    const existing = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2',
      [group.id, userId]
    );
    if (existing.rows.length > 0) {
      return res.json({ message: 'Already a member', group_id: group.id });
    }

    // Check capacity
    const countRes = await query(
      'SELECT COUNT(*) AS count FROM oml_group_members WHERE group_id = $1',
      [group.id]
    );
    if (parseInt(countRes.rows[0].count) >= 6) {
      return res.status(400).json({ error: 'Group is full' });
    }

    await query(
      `INSERT INTO oml_group_members (group_id, user_id, role, status)
       VALUES ($1, $2, 'member', 'joined')`,
      [group.id, userId]
    );

    res.json({ message: 'Joined group', group_id: group.id });
  } catch (err) {
    console.error('Error joining by code:', err);
    res.status(500).json({ error: 'Failed to join group' });
  }
});

/**
 * PUT /api/groups/:id/seats
 * Update current user's seat selections for the group.
 * Body: { seat_ids: [1, 2] }
 * These are "held" (not purchased yet) — visual only until organizer checks out.
 */
router.put('/:id/seats', async (req, res) => {
  try {
    const groupId = req.params.id;
    const userId = req.user.id;
    const { seat_ids } = req.body;

    if (!Array.isArray(seat_ids)) {
      return res.status(400).json({ error: 'seat_ids must be an array' });
    }

    // Verify member
    const memberCheck = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2 AND status = $3',
      [groupId, userId, 'joined']
    );
    if (memberCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Not a joined member of this group' });
    }

    // Check seat_ids aren't already picked by another member
    if (seat_ids.length > 0) {
      const otherPicks = await query(
        `SELECT user_id, selected_seats FROM oml_group_members
         WHERE group_id = $1 AND user_id != $2 AND status = 'joined'`,
        [groupId, userId]
      );
      const takenByOthers = new Set();
      for (const m of otherPicks.rows) {
        for (const sid of (m.selected_seats || [])) {
          takenByOthers.add(sid);
        }
      }
      const conflicts = seat_ids.filter(id => takenByOthers.has(id));
      if (conflicts.length > 0) {
        return res.status(409).json({ error: 'Some seats are already picked by another group member', conflicts });
      }
    }

    // Max 2 seats per member (for fairness in groups)
    if (seat_ids.length > 2) {
      return res.status(400).json({ error: 'Maximum 2 seats per group member' });
    }

    await query(
      `UPDATE oml_group_members SET selected_seats = $1, updated_at = NOW()
       WHERE group_id = $2 AND user_id = $3`,
      [JSON.stringify(seat_ids), groupId, userId]
    );

    res.json({ message: 'Seats updated', seat_ids });
  } catch (err) {
    console.error('Error updating group seats:', err);
    res.status(500).json({ error: 'Failed to update seats' });
  }
});

/**
 * POST /api/groups/:id/checkout
 * Organizer checks out for the entire group. Creates one order per member.
 * Seats are locked atomically — all or nothing.
 */
router.post('/:id/checkout', async (req, res) => {
  const client = await pool.connect();
  try {
    const groupId = req.params.id;
    const userId = req.user.id;

    // Verify organizer
    const orgCheck = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2 AND role = $3',
      [groupId, userId, 'organizer']
    );
    if (orgCheck.rows.length === 0) {
      return res.status(403).json({ error: 'Only the organizer can checkout' });
    }

    // Get group with event details
    const groupRes = await query(
      `SELECT gs.*, es.price, es.venue_section_id, es.available, es.id AS es_id,
        e.title AS event_title, e.artist_name, e.event_date, e.start_time, e.doors_time,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        vs.name AS section_name
       FROM oml_group_sessions gs
       JOIN oml_event_sections es ON es.id = gs.event_section_id
       JOIN oml_events e ON e.id = gs.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE gs.id = $1 AND gs.status = 'open'`,
      [groupId]
    );

    if (groupRes.rows.length === 0) {
      return res.status(404).json({ error: 'Group not found or already checked out' });
    }

    const group = groupRes.rows[0];

    // Get all members with seat selections
    const membersRes = await query(
      `SELECT gm.*, u.name, u.username
       FROM oml_group_members gm
       JOIN oml_users u ON u.id = gm.user_id
       WHERE gm.group_id = $1 AND gm.status = 'joined'`,
      [groupId]
    );

    // Collect all seats
    const allSeatIds = [];
    const memberSeats = {};
    for (const m of membersRes.rows) {
      const seats = m.selected_seats || [];
      if (seats.length === 0) continue;
      memberSeats[m.user_id] = seats;
      allSeatIds.push(...seats);
    }

    if (allSeatIds.length === 0) {
      return res.status(400).json({ error: 'No seats selected by any member' });
    }

    // Check availability
    if (allSeatIds.length > parseInt(group.available)) {
      return res.status(400).json({ error: 'Not enough seats available' });
    }

    await client.query('BEGIN');

    // Verify all seats are still available (lock them)
    const placeholders = allSeatIds.map((_, i) => `$${i + 2}`).join(',');
    const takenCheck = await client.query(
      `SELECT seat_id FROM oml_seat_assignments
       WHERE event_id = $1 AND seat_id IN (${placeholders}) AND status IN ('confirmed', 'held')`,
      [group.event_id, ...allSeatIds]
    );

    if (takenCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({
        error: 'Some seats are no longer available',
        taken: takenCheck.rows.map(r => r.seat_id),
      });
    }

    const { randomBytes } = await import('crypto');
    const priceEach = parseFloat(group.price);
    const orders = [];

    // Create one order per member
    for (const member of membersRes.rows) {
      const seats = memberSeats[member.user_id];
      if (!seats || seats.length === 0) continue;

      const quantity = seats.length;
      const total = priceEach * quantity;
      const confirmationCode = 'OML-' + randomBytes(4).toString('hex').toUpperCase();

      const orderRes = await client.query(
        `INSERT INTO oml_orders (user_id, event_id, event_section_id, quantity, price_each, fees_each, total, confirmation_code)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [member.user_id, group.event_id, group.es_id, quantity, priceEach, 0, total, confirmationCode]
      );

      const order = orderRes.rows[0];

      // Create seat assignments
      for (const seatId of seats) {
        await client.query(
          `INSERT INTO oml_seat_assignments (order_id, event_id, seat_id, status) VALUES ($1, $2, $3, 'confirmed')`,
          [order.id, group.event_id, seatId]
        );
      }

      orders.push({
        order,
        member: { user_id: member.user_id, name: member.name, username: member.username },
        seats,
        quantity,
        total,
        confirmation_code: confirmationCode,
      });
    }

    // Decrease section availability
    await client.query(
      'UPDATE oml_event_sections SET available = available - $1 WHERE id = $2',
      [allSeatIds.length, group.es_id]
    );

    // Check sold out
    const availCheck = await client.query(
      'SELECT SUM(available) AS remaining FROM oml_event_sections WHERE event_id = $1',
      [group.event_id]
    );
    if (parseInt(availCheck.rows[0]?.remaining || 0) === 0) {
      await client.query('UPDATE oml_events SET is_sold_out = true WHERE id = $1', [group.event_id]);
    }

    // Mark group as checked out
    await client.query(
      'UPDATE oml_group_sessions SET status = $1, updated_at = NOW() WHERE id = $2',
      ['checked_out', groupId]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Group checkout complete!',
      group_id: groupId,
      orders,
      total_seats: allSeatIds.length,
      grand_total: allSeatIds.length * priceEach,
      event: {
        title: group.event_title,
        artist_name: group.artist_name,
        event_date: group.event_date,
        venue_name: group.venue_name,
        section_name: group.section_name,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error in group checkout:', err);
    res.status(500).json({ error: 'Failed to complete group checkout' });
  } finally {
    client.release();
  }
});

/**
 * DELETE /api/groups/:id/leave
 * Leave a group (non-organizer). Organizer can delete the group entirely.
 */
router.delete('/:id/leave', async (req, res) => {
  try {
    const groupId = req.params.id;
    const userId = req.user.id;

    const memberCheck = await query(
      'SELECT * FROM oml_group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, userId]
    );
    if (memberCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Not a member' });
    }

    if (memberCheck.rows[0].role === 'organizer') {
      // Organizer leaving = delete the group
      await query('DELETE FROM oml_group_members WHERE group_id = $1', [groupId]);
      await query('DELETE FROM oml_group_sessions WHERE id = $1', [groupId]);
      return res.json({ message: 'Group deleted' });
    }

    // Regular member leaves
    await query(
      'DELETE FROM oml_group_members WHERE group_id = $1 AND user_id = $2',
      [groupId, userId]
    );

    res.json({ message: 'Left group' });
  } catch (err) {
    console.error('Error leaving group:', err);
    res.status(500).json({ error: 'Failed to leave group' });
  }
});

export default router;
