import { Router } from 'express';
import { query } from '../db.js';
import pool from '../db.js';

const router = Router();

/**
 * POST /api/seats/generate/:venueSectionId
 * Auto-generate individual seats for a venue section based on row_count/seats_per_row.
 * Admin only. Idempotent — won't duplicate if seats already exist.
 */
router.post('/generate/:venueSectionId', async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin only' });
    }

    const { venueSectionId } = req.params;
    const sectionRes = await query(
      'SELECT * FROM oml_venue_sections WHERE id = $1',
      [venueSectionId]
    );

    if (sectionRes.rows.length === 0) {
      return res.status(404).json({ error: 'Section not found' });
    }

    const section = sectionRes.rows[0];
    const rowCount = section.row_count || 10;
    const seatsPerRow = section.seats_per_row || Math.ceil(section.capacity / rowCount);

    // Check if seats already generated
    const existing = await query(
      'SELECT COUNT(*) AS count FROM oml_seats WHERE venue_section_id = $1',
      [venueSectionId]
    );
    if (parseInt(existing.rows[0].count) > 0) {
      return res.json({ message: 'Seats already exist', count: parseInt(existing.rows[0].count) });
    }

    // Generate seats: rows A, B, C... seats 1, 2, 3...
    let generated = 0;
    for (let r = 0; r < rowCount; r++) {
      const rowLabel = String.fromCharCode(65 + (r % 26)) + (r >= 26 ? String(Math.floor(r / 26)) : '');
      for (let s = 1; s <= seatsPerRow; s++) {
        const isAisle = s === 1 || s === seatsPerRow || s === Math.floor(seatsPerRow / 2) || s === Math.ceil(seatsPerRow / 2) + 1;
        const isAccessible = r === 0 && (s === 1 || s === seatsPerRow); // Front row ends

        await query(
          `INSERT INTO oml_seats (venue_section_id, row_label, seat_number, seat_type, is_accessible, is_aisle, x_offset, y_offset)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           ON CONFLICT (venue_section_id, row_label, seat_number) DO NOTHING`,
          [venueSectionId, rowLabel, s, isAccessible ? 'accessible' : 'standard', isAccessible, isAisle, s, r]
        );
        generated++;
      }
    }

    res.json({ message: `Generated ${generated} seats`, rows: rowCount, seats_per_row: seatsPerRow });
  } catch (err) {
    console.error('Error generating seats:', err);
    res.status(500).json({ error: 'Failed to generate seats' });
  }
});

/**
 * POST /api/seats/generate-for-event/:eventId
 * Auto-generate seats for ALL sections of an event's venue (if they don't exist yet).
 */
router.post('/generate-for-event/:eventId', async (req, res) => {
  try {
    const { eventId } = req.params;
    const eventRes = await query('SELECT venue_id FROM oml_events WHERE id = $1', [eventId]);
    if (eventRes.rows.length === 0) return res.status(404).json({ error: 'Event not found' });

    const venueId = eventRes.rows[0].venue_id;
    const sections = await query(
      'SELECT * FROM oml_venue_sections WHERE venue_id = $1 AND section_type = $2',
      [venueId, 'seated']
    );

    let totalGenerated = 0;
    for (const section of sections.rows) {
      const existing = await query(
        'SELECT COUNT(*) AS count FROM oml_seats WHERE venue_section_id = $1',
        [section.id]
      );
      if (parseInt(existing.rows[0].count) > 0) continue;

      const rowCount = section.row_count || 10;
      const seatsPerRow = section.seats_per_row || Math.ceil(section.capacity / rowCount);

      for (let r = 0; r < rowCount; r++) {
        const rowLabel = String.fromCharCode(65 + (r % 26)) + (r >= 26 ? String(Math.floor(r / 26)) : '');
        for (let s = 1; s <= seatsPerRow; s++) {
          const isAisle = s === 1 || s === seatsPerRow;
          await query(
            `INSERT INTO oml_seats (venue_section_id, row_label, seat_number, is_aisle, x_offset, y_offset)
             VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING`,
            [section.id, rowLabel, s, isAisle, s, r]
          );
          totalGenerated++;
        }
      }
    }

    res.json({ generated: totalGenerated, sections: sections.rows.length });
  } catch (err) {
    console.error('Error generating event seats:', err);
    res.status(500).json({ error: 'Failed to generate seats' });
  }
});

/**
 * GET /api/seats/available/:eventId/:venueSectionId
 * Get all seats for a section with availability status for a specific event.
 */
router.get('/available/:eventId/:venueSectionId', async (req, res) => {
  try {
    const { eventId, venueSectionId } = req.params;

    // Get all seats in this section
    const seatsRes = await query(
      `SELECT s.*,
        CASE WHEN sa.id IS NOT NULL THEN 'taken' ELSE 'available' END AS status
       FROM oml_seats s
       LEFT JOIN oml_seat_assignments sa ON sa.seat_id = s.id
         AND sa.event_id = $1
         AND sa.status IN ('confirmed', 'held')
       WHERE s.venue_section_id = $2
       ORDER BY s.row_label ASC, s.seat_number ASC`,
      [eventId, venueSectionId]
    );

    if (seatsRes.rows.length === 0) {
      // No individual seats generated — section uses quantity-only mode
      return res.json({ mode: 'quantity', seats: [], message: 'No individual seats for this section' });
    }

    // Group by row
    const rows = {};
    for (const seat of seatsRes.rows) {
      if (!rows[seat.row_label]) rows[seat.row_label] = [];
      rows[seat.row_label].push({
        id: seat.id,
        seat_number: seat.seat_number,
        row: seat.row_label,
        status: seat.status,
        seat_type: seat.seat_type,
        is_accessible: seat.is_accessible,
        is_aisle: seat.is_aisle,
      });
    }

    const availableCount = seatsRes.rows.filter(s => s.status === 'available').length;
    const totalCount = seatsRes.rows.length;

    res.json({
      mode: 'seat_select',
      rows,
      row_order: Object.keys(rows).sort(),
      available: availableCount,
      total: totalCount,
    });
  } catch (err) {
    console.error('Error getting available seats:', err);
    res.status(500).json({ error: 'Failed to get seat availability' });
  }
});

/**
 * POST /api/seats/purchase
 * Purchase specific seats. Creates order + seat assignments in a transaction.
 * Body: { event_id, event_section_id, seat_ids: [1, 2, 3] }
 */
router.post('/purchase', async (req, res) => {
  const client = await pool.connect();
  try {
    const userId = req.user.id;
    const { event_id, event_section_id, seat_ids } = req.body;

    if (!event_id || !event_section_id || !seat_ids || !Array.isArray(seat_ids) || seat_ids.length === 0) {
      return res.status(400).json({ error: 'event_id, event_section_id, and seat_ids[] are required' });
    }

    if (seat_ids.length > 6) {
      return res.status(400).json({ error: 'Maximum 6 seats per order' });
    }

    await client.query('BEGIN');

    // Verify section exists and get pricing
    const sectionRes = await client.query(
      `SELECT es.*, vs.name AS section_name, e.title AS event_title, e.artist_name, e.event_date,
        e.start_time, e.doors_time, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       JOIN oml_events e ON e.id = es.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE es.id = $1 AND es.event_id = $2`,
      [event_section_id, event_id]
    );

    if (sectionRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Section not found' });
    }

    const section = sectionRes.rows[0];
    const quantity = seat_ids.length;

    if (quantity > (section.max_per_order || 4)) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: `Maximum ${section.max_per_order || 4} tickets per order` });
    }

    // Verify all seats are available (lock for update)
    const placeholders = seat_ids.map((_, i) => `$${i + 2}`).join(',');
    const seatCheck = await client.query(
      `SELECT s.id, s.row_label, s.seat_number
       FROM oml_seats s
       WHERE s.id IN (${placeholders}) AND s.venue_section_id = $1
       FOR UPDATE`,
      [section.venue_section_id, ...seat_ids]
    );

    if (seatCheck.rows.length !== seat_ids.length) {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Some selected seats are invalid' });
    }

    // Check none are already taken
    const takenCheck = await client.query(
      `SELECT seat_id FROM oml_seat_assignments
       WHERE event_id = $1 AND seat_id IN (${placeholders}) AND status IN ('confirmed', 'held')`,
      [event_id, ...seat_ids]
    );

    if (takenCheck.rows.length > 0) {
      await client.query('ROLLBACK');
      return res.status(409).json({ error: 'One or more seats are no longer available', taken: takenCheck.rows.map(r => r.seat_id) });
    }

    // Create order
    const { randomBytes } = await import('crypto');
    const confirmationCode = 'OML-' + randomBytes(4).toString('hex').toUpperCase();
    const priceEach = parseFloat(section.price);
    const total = priceEach * quantity;

    const orderRes = await client.query(
      `INSERT INTO oml_orders (user_id, event_id, event_section_id, quantity, price_each, fees_each, total, confirmation_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [userId, event_id, event_section_id, quantity, priceEach, 0, total, confirmationCode]
    );

    const order = orderRes.rows[0];

    // Create seat assignments
    for (const seatId of seat_ids) {
      await client.query(
        `INSERT INTO oml_seat_assignments (order_id, event_id, seat_id, status) VALUES ($1, $2, $3, 'confirmed')`,
        [order.id, event_id, seatId]
      );
    }

    // Decrease section availability
    await client.query(
      'UPDATE oml_event_sections SET available = available - $1 WHERE id = $2',
      [quantity, event_section_id]
    );

    // Check sold out
    const availCheck = await client.query(
      'SELECT SUM(available) AS remaining FROM oml_event_sections WHERE event_id = $1',
      [event_id]
    );
    if (parseInt(availCheck.rows[0]?.remaining || 0) === 0) {
      await client.query('UPDATE oml_events SET is_sold_out = true WHERE id = $1', [event_id]);
    }

    await client.query('COMMIT');

    // Build seat labels for response
    const seatLabels = seatCheck.rows
      .sort((a, b) => a.row_label.localeCompare(b.row_label) || a.seat_number - b.seat_number)
      .map(s => `Row ${s.row_label}, Seat ${s.seat_number}`);

    const priceBreakdown = {
      face_value: priceEach,
      oml_service_fee: Math.min(Math.round(priceEach * 0.07 * 100) / 100, 15.00),
      total_per_ticket: priceEach,
      quantity,
      total,
    };

    res.status(201).json({
      order: { ...order, status: 'confirmed' },
      seats: seatLabels,
      seat_ids: seat_ids,
      event: {
        title: section.event_title,
        artist_name: section.artist_name,
        event_date: section.event_date,
        start_time: section.start_time,
        doors_time: section.doors_time,
        venue_name: section.venue_name,
        venue_city: section.venue_city,
        venue_state: section.venue_state,
        section_name: section.section_name,
      },
      price_breakdown: priceBreakdown,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Error purchasing seats:', err);
    res.status(500).json({ error: 'Failed to complete purchase' });
  } finally {
    client.release();
  }
});

/**
 * GET /api/seats/my-seats/:orderId
 * Get seat assignments for an order (for displaying on ticket).
 */
router.get('/my-seats/:orderId', async (req, res) => {
  try {
    const result = await query(
      `SELECT sa.*, s.row_label, s.seat_number, s.seat_type, s.is_accessible
       FROM oml_seat_assignments sa
       JOIN oml_seats s ON s.id = sa.seat_id
       WHERE sa.order_id = $1
       ORDER BY s.row_label, s.seat_number`,
      [req.params.orderId]
    );

    res.json(result.rows.map(r => ({
      row: r.row_label,
      seat: r.seat_number,
      type: r.seat_type,
      accessible: r.is_accessible,
      label: `Row ${r.row_label}, Seat ${r.seat_number}`,
    })));
  } catch (err) {
    console.error('Error getting seat assignments:', err);
    res.status(500).json({ error: 'Failed to get seats' });
  }
});

export default router;
