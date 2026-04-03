import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// GET /api/events — list events with venue info + availability
router.get('/', async (req, res) => {
  try {
    const { venue_id, artist, city, state, event_type, status, upcoming, search, limit = 50 } = req.query;

    let sql = `
      SELECT e.*,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image,
        v.slug AS venue_slug,
        MIN(es.price) AS min_price,
        MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available
      FROM oml_events e
      JOIN oml_venues v ON v.id = e.venue_id
      LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
    `;
    const conditions = [];
    const params = [];

    if (venue_id) { params.push(venue_id); conditions.push(`e.venue_id = $${params.length}`); }
    if (artist) { params.push(`%${artist}%`); conditions.push(`e.artist_name ILIKE $${params.length}`); }
    if (city) { params.push(`%${city}%`); conditions.push(`v.city ILIKE $${params.length}`); }
    if (state) { params.push(state); conditions.push(`v.state = $${params.length}`); }
    if (event_type) { params.push(event_type); conditions.push(`e.event_type = $${params.length}`); }
    if (status) { params.push(status); conditions.push(`e.status = $${params.length}`); }
    if (upcoming !== 'false') { conditions.push(`e.event_date >= CURRENT_DATE`); }
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      conditions.push(`(e.title ILIKE $${i} OR e.artist_name ILIKE $${i} OR v.name ILIKE $${i} OR v.city ILIKE $${i})`);
    }

    if (conditions.length > 0) sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY e.id, v.id`;
    sql += ` ORDER BY e.event_date ASC, e.start_time ASC`;
    params.push(parseInt(limit));
    sql += ` LIMIT $${params.length}`;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Error listing events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/for-you — personalized events matching user's collection artists
router.get('/for-you', async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await query(
      `SELECT e.*,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image,
        MIN(es.price) AS min_price, MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available,
        TRUE AS in_collection
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
       WHERE e.event_date >= CURRENT_DATE
         AND e.status = 'on_sale'
         AND EXISTS (
           SELECT 1 FROM oml_artists a
           WHERE a.user_id = $1
             AND LOWER(a.name) = LOWER(e.artist_name)
         )
       GROUP BY e.id, v.id
       ORDER BY e.event_date ASC
       LIMIT 20`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error getting personalized events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/orders/mine — user's orders (MUST be before /:id)
router.get('/orders/mine', async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await query(
      `SELECT o.*,
        e.title AS event_title, e.artist_name, e.event_date, e.start_time, e.doors_time, e.image_url AS event_image,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        vs.name AS section_name
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.id = o.event_section_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE o.user_id = $1
       ORDER BY e.event_date ASC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error getting orders:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/:id — single event with venue, sections, pricing
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const eventRes = await query(
      `SELECT e.*,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image,
        v.seatmap_svg, v.parking_info, v.accessibility_info, v.website AS venue_website,
        v.phone AS venue_phone, v.slug AS venue_slug, v.age_policy AS venue_age_policy
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE e.id = $1`,
      [id]
    );

    if (eventRes.rows.length === 0) return res.status(404).json({ error: 'Event not found' });

    const sectionsRes = await query(
      `SELECT es.*, vs.name AS section_name, vs.section_type, vs.capacity AS section_capacity,
        vs.color AS section_color, vs.sort_order
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE es.event_id = $1
       ORDER BY vs.sort_order, es.price ASC`,
      [id]
    );

    res.json({
      ...eventRes.rows[0],
      sections: sectionsRes.rows,
    });
  } catch (err) {
    console.error('Error getting event:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/events — create event at a venue
router.post('/', async (req, res) => {
  try {
    const {
      venue_id, title, artist_name, event_type, event_date,
      doors_time, start_time, end_time, description, image_url,
      opener, age_restriction, sections,
    } = req.body;

    if (!venue_id || !title || !event_date) {
      return res.status(400).json({ error: 'venue_id, title, and event_date are required' });
    }

    const eventRes = await query(
      `INSERT INTO oml_events (venue_id, title, artist_name, event_type, event_date,
        doors_time, start_time, end_time, description, image_url, opener,
        age_restriction, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [venue_id, title, artist_name, event_type || 'concert', event_date,
       doors_time, start_time, end_time, description, image_url, opener,
       age_restriction, req.user.id]
    );

    const event = eventRes.rows[0];

    // Create section pricing if provided
    if (sections && sections.length > 0) {
      for (const s of sections) {
        await query(
          `INSERT INTO oml_event_sections (event_id, venue_section_id, price, fees, available, max_per_order)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [event.id, s.venue_section_id, s.price, s.fees || 0, s.available, s.max_per_order || 4]
        );
      }
    }

    res.status(201).json(event);
  } catch (err) {
    console.error('Error creating event:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/events/:id/purchase — buy tickets
router.post('/:id/purchase', async (req, res) => {
  try {
    const eventId = req.params.id;
    const userId = req.user.id;
    const { event_section_id, quantity } = req.body;

    if (!event_section_id || !quantity || quantity < 1) {
      return res.status(400).json({ error: 'event_section_id and quantity are required' });
    }

    // Get section + event info
    const sectionRes = await query(
      `SELECT es.*, vs.name AS section_name, e.title AS event_title, e.artist_name, e.event_date,
        e.start_time, e.doors_time, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       JOIN oml_events e ON e.id = es.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE es.id = $1 AND es.event_id = $2`,
      [event_section_id, eventId]
    );

    if (sectionRes.rows.length === 0) return res.status(404).json({ error: 'Section not found' });

    const section = sectionRes.rows[0];

    if (quantity > section.max_per_order) {
      return res.status(400).json({ error: `Maximum ${section.max_per_order} tickets per order` });
    }
    if (quantity > section.available) {
      return res.status(400).json({ error: 'Not enough tickets available' });
    }

    // Generate confirmation code
    const confirmationCode = 'OML-' + Math.random().toString(36).substring(2, 8).toUpperCase();

    const priceEach = parseFloat(section.price);
    const feesEach = parseFloat(section.fees) || Math.round(priceEach * 0.10 * 100) / 100;
    const total = (priceEach + feesEach) * quantity;

    // Create order
    const orderRes = await query(
      `INSERT INTO oml_orders (user_id, event_id, event_section_id, quantity, price_each, fees_each, total, confirmation_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [userId, eventId, event_section_id, quantity, priceEach, feesEach, total, confirmationCode]
    );

    // Decrease availability
    await query(
      'UPDATE oml_event_sections SET available = available - $1 WHERE id = $2',
      [quantity, event_section_id]
    );

    // Check if event is now sold out
    const availCheck = await query(
      'SELECT SUM(available) AS remaining FROM oml_event_sections WHERE event_id = $1',
      [eventId]
    );
    if (parseInt(availCheck.rows[0].remaining) === 0) {
      await query('UPDATE oml_events SET is_sold_out = true WHERE id = $1', [eventId]);
    }

    res.status(201).json({
      order: orderRes.rows[0],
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
    });
  } catch (err) {
    console.error('Error purchasing tickets:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
