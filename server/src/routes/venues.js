import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// GET /api/venues — list all venues with section counts and pagination
// Query params: ?city= ?state= ?venue_type= ?search= ?limit=50 ?offset=0
router.get('/', async (req, res) => {
  try {
    const { city, state, venue_type, search, limit = 50, offset = 0 } = req.query;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT v.*,
        COUNT(vs.id) AS section_count,
        COALESCE(SUM(vs.capacity), 0) AS total_capacity
      FROM oml_venues v
      LEFT JOIN oml_venue_sections vs ON vs.venue_id = v.id
    `;
    const conditions = [];
    const params = [];

    if (city) { params.push(city); conditions.push(`v.city ILIKE $${params.length}`); }
    if (state) { params.push(state); conditions.push(`v.state = $${params.length}`); }
    if (venue_type) { params.push(venue_type); conditions.push(`v.venue_type = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(v.name ILIKE $${params.length} OR v.city ILIKE $${params.length} OR v.address ILIKE $${params.length})`);
    }

    if (conditions.length > 0) sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY v.id ORDER BY v.name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(parsedLimit, parsedOffset);

    const result = await query(sql, params);
    res.json({
      data: result.rows,
      pagination: {
        limit: parsedLimit,
        offset: parsedOffset,
        count: result.rows.length
      }
    });
  } catch (err) {
    console.error('Error listing venues:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/venues/:id — single venue with sections + upcoming events
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const venueRes = await query('SELECT * FROM oml_venues WHERE id = $1', [id]);
    if (venueRes.rows.length === 0) return res.status(404).json({ error: 'Venue not found' });

    const sectionsRes = await query(
      'SELECT * FROM oml_venue_sections WHERE venue_id = $1 ORDER BY sort_order, name',
      [id]
    );

    const eventsRes = await query(
      `SELECT e.*, COUNT(o.id) AS tickets_sold
       FROM oml_events e
       LEFT JOIN oml_orders o ON o.event_id = e.id AND o.status = 'confirmed'
       WHERE e.venue_id = $1 AND e.event_date >= CURRENT_DATE
       GROUP BY e.id
       ORDER BY e.event_date ASC
       LIMIT 20`,
      [id]
    );

    res.json({
      ...venueRes.rows[0],
      sections: sectionsRes.rows,
      upcomingEvents: eventsRes.rows,
    });
  } catch (err) {
    console.error('Error getting venue:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/venues — create venue
router.post('/', async (req, res) => {
  try {
    const {
      name, city, state, country, address, zip, lat, lng,
      capacity, venue_type, description, image_url, seatmap_svg,
      website, phone, parking_info, accessibility_info, age_policy,
      sections,
    } = req.body;

    if (!name) return res.status(400).json({ error: 'Name is required' });

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const venueRes = await query(
      `INSERT INTO oml_venues (name, slug, city, state, country, address, zip, lat, lng,
        capacity, venue_type, description, image_url, seatmap_svg,
        website, phone, parking_info, accessibility_info, age_policy)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *`,
      [name, slug, city, state, country || 'US', address, zip, lat, lng,
       capacity, venue_type || 'arena', description, image_url, seatmap_svg,
       website, phone, parking_info, accessibility_info, age_policy]
    );

    // Create sections if provided
    if (sections && sections.length > 0) {
      for (let i = 0; i < sections.length; i++) {
        const s = sections[i];
        await query(
          `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, row_count, seats_per_row, color, sort_order, description)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [venueRes.rows[0].id, s.name, s.section_type || 'seated', s.capacity || 0,
           s.row_count, s.seats_per_row, s.color, i, s.description]
        );
      }
    }

    res.status(201).json(venueRes.rows[0]);
  } catch (err) {
    console.error('Error creating venue:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/venues/:id — update venue
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name, city, state, country, address, zip, lat, lng,
      capacity, venue_type, description, image_url, seatmap_svg,
      website, phone, parking_info, accessibility_info, age_policy,
    } = req.body;

    const result = await query(
      `UPDATE oml_venues SET
        name = COALESCE($1, name), city = COALESCE($2, city), state = COALESCE($3, state),
        country = COALESCE($4, country), address = COALESCE($5, address), zip = COALESCE($6, zip),
        lat = COALESCE($7, lat), lng = COALESCE($8, lng), capacity = COALESCE($9, capacity),
        venue_type = COALESCE($10, venue_type), description = COALESCE($11, description),
        image_url = COALESCE($12, image_url), seatmap_svg = COALESCE($13, seatmap_svg),
        website = COALESCE($14, website), phone = COALESCE($15, phone),
        parking_info = COALESCE($16, parking_info), accessibility_info = COALESCE($17, accessibility_info),
        age_policy = COALESCE($18, age_policy), updated_at = NOW()
       WHERE id = $19 RETURNING *`,
      [name, city, state, country, address, zip, lat, lng, capacity,
       venue_type, description, image_url, seatmap_svg, website, phone,
       parking_info, accessibility_info, age_policy, id]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Venue not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating venue:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/venues/:id/sections — add section to venue
router.post('/:id/sections', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, section_type, capacity, row_count, seats_per_row, color, sort_order, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Section name is required' });

    const result = await query(
      `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, row_count, seats_per_row, color, sort_order, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [id, name, section_type || 'seated', capacity || 0, row_count, seats_per_row, color, sort_order || 0, description]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error adding section:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
