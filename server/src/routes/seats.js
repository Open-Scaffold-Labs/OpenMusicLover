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
 * Auto-generate seats for ALL seated sections of an event's venue.
 * If existing seats don't match the section's configured seats_per_row × row_count,
 * the stale seats are deleted and regenerated with the correct layout.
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
    let regenerated = 0;
    for (const section of sections.rows) {
      const rowCount = section.row_count || 10;
      const seatsPerRow = section.seats_per_row || 40; // sane default, never use capacity/rowCount

      const expectedTotal = rowCount * seatsPerRow;

      const existing = await query(
        'SELECT COUNT(*) AS count FROM oml_seats WHERE venue_section_id = $1',
        [section.id]
      );
      const existingCount = parseInt(existing.rows[0].count);

      // Check if seats exist but with wrong layout (e.g. generated from bad capacity/rowCount fallback)
      if (existingCount > 0) {
        const maxSeatNum = await query(
          'SELECT MAX(seat_number) AS max_num FROM oml_seats WHERE venue_section_id = $1',
          [section.id]
        );
        const maxNum = parseInt(maxSeatNum.rows[0].max_num || 0);

        // If max seat number exceeds configured seats_per_row, seats were generated wrong — nuke and redo
        if (maxNum > seatsPerRow || existingCount !== expectedTotal) {
          // Only delete seats that have no active assignments
          const activeAssignments = await query(
            `SELECT COUNT(*) AS count FROM oml_seat_assignments sa
             JOIN oml_seats s ON s.id = sa.seat_id
             WHERE s.venue_section_id = $1 AND sa.status IN ('confirmed', 'held')`,
            [section.id]
          );
          if (parseInt(activeAssignments.rows[0].count) === 0) {
            await query('DELETE FROM oml_seats WHERE venue_section_id = $1', [section.id]);
            regenerated++;
          } else {
            continue; // skip — can't regenerate while seats have active bookings
          }
        } else {
          continue; // seats are correct, skip
        }
      }

      // Generate seats: rows A, B, C... seats 1, 2, 3...
      for (let r = 0; r < rowCount; r++) {
        const rowLabel = String.fromCharCode(65 + (r % 26)) + (r >= 26 ? String(Math.floor(r / 26)) : '');
        for (let s = 1; s <= seatsPerRow; s++) {
          const isAisle = s === 1 || s === seatsPerRow || s === Math.floor(seatsPerRow / 2) || s === Math.ceil(seatsPerRow / 2) + 1;
          const isAccessible = r === 0 && (s === 1 || s === seatsPerRow);
          await query(
            `INSERT INTO oml_seats (venue_section_id, row_label, seat_number, seat_type, is_accessible, is_aisle, x_offset, y_offset)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8) ON CONFLICT DO NOTHING`,
            [section.id, rowLabel, s, isAccessible ? 'accessible' : 'standard', isAccessible, isAisle, s, r]
          );
          totalGenerated++;
        }
      }
    }

    res.json({ generated: totalGenerated, regenerated, sections: sections.rows.length });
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

/**
 * GET /api/seats/ai-recommend/:eventId/:venueSectionId?count=2
 * AI-powered seat recommendation. Scores every available seat against the user's
 * persistent seat_preferences profile, purchase history patterns, and friend locations.
 *
 * Returns top N seats ranked by personal Seat Score (1-10).
 *
 * Scoring factors (inspired by SeatGeek Deal Score + airline SeatGuru + cinema companion seating):
 *   1. Proximity preference (front-lover vs back-of-house)
 *   2. Position preference (center vs aisle vs edge)
 *   3. Accessibility needs
 *   4. Group adjacency (consecutive seats for the requested count)
 *   5. Friend proximity (sit near friends who already bought tickets for this event)
 *   6. Purchase history learning (which rows/positions user historically picks)
 *   7. Aisle access preference (quick exit vs deep immersion)
 */
router.get('/ai-recommend/:eventId/:venueSectionId', async (req, res) => {
  try {
    const userId = req.user.id;
    const { eventId, venueSectionId } = req.params;
    const count = Math.min(parseInt(req.query.count) || 2, 6);

    // 1. Fetch user's seat preferences
    const settingsRes = await query(
      'SELECT seat_preferences FROM oml_user_settings WHERE user_id = $1',
      [userId]
    );
    const prefs = settingsRes.rows[0]?.seat_preferences || {};

    // Default preferences
    const proximity = prefs.proximity || 'close';      // 'close' | 'mid' | 'far'
    const position = prefs.position || 'center';        // 'center' | 'aisle' | 'any'
    const needsAccessible = prefs.accessible || false;
    const avoidEdge = prefs.avoid_edge ?? true;
    const preferAisle = prefs.prefer_aisle_access ?? false;
    const companions = prefs.companions || [];          // friend user IDs to sit near

    // 2. Fetch all available seats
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
      return res.json({ recommendations: [], reason: 'No seats available' });
    }

    // Build row metadata
    const allSeats = seatsRes.rows;
    const rowLabels = [...new Set(allSeats.map(s => s.row_label))].sort();
    const totalRows = rowLabels.length;
    const seatsPerRow = Math.max(...rowLabels.map(r => allSeats.filter(s => s.row_label === r).length));
    const centerSeat = Math.ceil(seatsPerRow / 2);

    // 3. Find friends' seat locations for this event (companion seating)
    let friendSeatLocations = [];
    if (companions.length > 0) {
      const friendOrders = await query(
        `SELECT sa.seat_id, s.row_label, s.seat_number
         FROM oml_seat_assignments sa
         JOIN oml_seats s ON s.id = sa.seat_id
         JOIN oml_orders o ON o.id = sa.order_id
         WHERE sa.event_id = $1 AND o.user_id = ANY($2) AND sa.status = 'confirmed'`,
        [eventId, companions]
      );
      friendSeatLocations = friendOrders.rows;
    }

    // 4. Learn from purchase history (which row indexes and seat positions user tends to pick)
    const historyRes = await query(
      `SELECT s.row_label, s.seat_number, vs.capacity
       FROM oml_seat_assignments sa
       JOIN oml_seats s ON s.id = sa.seat_id
       JOIN oml_orders o ON o.id = sa.order_id
       JOIN oml_venue_sections vs ON vs.id = s.venue_section_id
       WHERE o.user_id = $1 AND sa.status = 'confirmed'
       ORDER BY sa.created_at DESC LIMIT 20`,
      [userId]
    );
    // Compute average position tendencies from history
    let historyRowBias = 0.5; // 0=front, 1=back
    let historyCenterBias = 0.5; // 0=edge, 1=center
    if (historyRes.rows.length > 0) {
      const rowIndexes = historyRes.rows.map(r => {
        const idx = r.row_label.charCodeAt(0) - 65;
        return idx / Math.max(totalRows - 1, 1);
      });
      historyRowBias = rowIndexes.reduce((a, b) => a + b, 0) / rowIndexes.length;
    }

    // 5. Score every available seat
    const available = allSeats.filter(s => s.status === 'available');
    if (needsAccessible) {
      const accessibleAvail = available.filter(s => s.is_accessible);
      if (accessibleAvail.length >= count) {
        // Prefer accessible seats
        available.length = 0;
        available.push(...accessibleAvail, ...allSeats.filter(s => s.status === 'available' && !s.is_accessible));
      }
    }

    const scored = available.map(seat => {
      const rowIndex = rowLabels.indexOf(seat.row_label);
      const rowPct = totalRows > 1 ? rowIndex / (totalRows - 1) : 0.5; // 0=front, 1=back
      const seatPct = seatsPerRow > 1 ? (seat.seat_number - 1) / (seatsPerRow - 1) : 0.5;
      const distFromCenter = Math.abs(seat.seat_number - centerSeat) / Math.max(centerSeat, 1);

      let score = 0;

      // Proximity (30 pts max)
      if (proximity === 'close') {
        score += (1 - rowPct) * 30;
      } else if (proximity === 'far') {
        score += rowPct * 30;
      } else {
        // 'mid' — peak score at 0.3-0.5 of the way back
        const midDist = Math.abs(rowPct - 0.4);
        score += (1 - midDist * 2) * 30;
      }

      // Position (25 pts max)
      if (position === 'center') {
        score += (1 - distFromCenter) * 25;
      } else if (position === 'aisle') {
        score += (seat.is_aisle ? 25 : (distFromCenter > 0.7 ? 15 : 5));
      } else {
        score += 15; // 'any' — moderate baseline
      }

      // Aisle access preference (10 pts)
      if (preferAisle) {
        score += seat.is_aisle ? 10 : 0;
      }

      // Avoid edge seats (5 pts)
      if (avoidEdge && (seat.seat_number === 1 || seat.seat_number === seatsPerRow)) {
        score -= 5;
      }

      // Accessibility match (15 pts)
      if (needsAccessible && seat.is_accessible) {
        score += 15;
      }

      // History learning bias (10 pts) — nudge toward their habitual zone
      if (historyRes.rows.length >= 3) {
        const rowDiff = Math.abs(rowPct - historyRowBias);
        score += (1 - rowDiff) * 10;
      }

      // Friend proximity (15 pts max) — closer to friends = better
      if (friendSeatLocations.length > 0) {
        const minDist = Math.min(...friendSeatLocations.map(f => {
          const rowDist = Math.abs(rowLabels.indexOf(f.row_label) - rowIndex);
          const seatDist = Math.abs(f.seat_number - seat.seat_number);
          return rowDist + seatDist;
        }));
        score += Math.max(0, 15 - minDist * 3);
      }

      // Normalize to 1-10 scale
      const maxPossible = 30 + 25 + 10 + 15 + 10 + 15; // 105
      const seatScore = Math.max(1, Math.min(10, Math.round((score / maxPossible) * 9 + 1)));

      return {
        ...seat,
        seat_score: seatScore,
        raw_score: Math.round(score * 10) / 10,
        factors: {
          proximity: Math.round((proximity === 'close' ? (1 - rowPct) : proximity === 'far' ? rowPct : (1 - Math.abs(rowPct - 0.4) * 2)) * 100),
          center: Math.round((1 - distFromCenter) * 100),
          accessible: seat.is_accessible,
          near_friends: friendSeatLocations.length > 0 ? Math.min(...friendSeatLocations.map(f => Math.abs(rowLabels.indexOf(f.row_label) - rowIndex) + Math.abs(f.seat_number - seat.seat_number))) : null,
        },
      };
    });

    // 6. Find best adjacent cluster of `count` seats
    scored.sort((a, b) => b.raw_score - a.raw_score);

    // Group by row for adjacency search
    const byRow = {};
    for (const s of scored) {
      if (!byRow[s.row_label]) byRow[s.row_label] = [];
      byRow[s.row_label].push(s);
    }

    let bestCluster = null;
    let bestClusterScore = -Infinity;

    for (const rowLabel of rowLabels) {
      const rowAvail = (byRow[rowLabel] || []).sort((a, b) => a.seat_number - b.seat_number);
      if (rowAvail.length < count) continue;

      for (let i = 0; i <= rowAvail.length - count; i++) {
        const cluster = rowAvail.slice(i, i + count);
        // Check adjacency
        let adjacent = true;
        for (let j = 1; j < cluster.length; j++) {
          if (cluster[j].seat_number - cluster[j - 1].seat_number > 2) {
            adjacent = false;
            break;
          }
        }
        if (!adjacent) continue;

        const clusterScore = cluster.reduce((sum, s) => sum + s.raw_score, 0);
        if (clusterScore > bestClusterScore) {
          bestClusterScore = clusterScore;
          bestCluster = cluster;
        }
      }
    }

    // Fallback: if no adjacent cluster, pick top N individual seats
    if (!bestCluster) {
      bestCluster = scored.slice(0, count);
    }

    const recommendation = bestCluster.map(s => ({
      id: s.id,
      row: s.row_label,
      seat_number: s.seat_number,
      seat_score: s.seat_score,
      is_accessible: s.is_accessible,
      is_aisle: s.is_aisle,
      factors: s.factors,
      label: `Row ${s.row_label}, Seat ${s.seat_number}`,
    }));

    // Average seat score
    const avgScore = Math.round(recommendation.reduce((sum, s) => sum + s.seat_score, 0) / recommendation.length * 10) / 10;

    res.json({
      recommendations: recommendation,
      avg_seat_score: avgScore,
      preferences_used: {
        proximity,
        position,
        accessible: needsAccessible,
        prefer_aisle_access: preferAisle,
        companions_found: friendSeatLocations.length,
        history_samples: historyRes.rows.length,
      },
      reason: friendSeatLocations.length > 0
        ? `Seats near your friends, ${proximity} to stage, ${position} position`
        : `Best ${proximity} ${position} seats based on your profile`,
    });
  } catch (err) {
    console.error('Error generating AI recommendation:', err);
    res.status(500).json({ error: 'Failed to generate recommendation' });
  }
});

export default router;
