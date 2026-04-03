import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

// GET /api/promoters — list all promoters
router.get('/', async (req, res) => {
  try {
    const { search, status } = req.query;
    let sql = `
      SELECT p.*,
        u.name AS user_name, u.avatar_url,
        COUNT(DISTINCT ep.event_id) AS events_booked
      FROM oml_promoters p
      LEFT JOIN oml_users u ON u.id = p.user_id
      LEFT JOIN oml_event_promoters ep ON ep.promoter_id = p.id
    `;
    const conditions = [];
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(p.company_name ILIKE $${params.length} OR p.contact_name ILIKE $${params.length})`);
    }
    if (status) {
      params.push(status);
      conditions.push(`p.status = $${params.length}`);
    }

    if (conditions.length) sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY p.id, u.name, u.avatar_url ORDER BY p.company_name ASC`;

    const result = await query(sql, params);
    res.json({ data: result.rows });
  } catch (err) {
    console.error('Error listing promoters:', err);
    res.status(500).json({ error: 'Failed to list promoters' });
  }
});

// GET /api/promoters/:id — single promoter with events
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const promoterRes = await query(
      `SELECT p.*, u.name AS user_name, u.avatar_url
       FROM oml_promoters p
       LEFT JOIN oml_users u ON u.id = p.user_id
       WHERE p.id = $1`,
      [id]
    );
    if (promoterRes.rows.length === 0) return res.status(404).json({ error: 'Promoter not found' });

    const eventsRes = await query(
      `SELECT e.*, v.name AS venue_name, v.city, v.state, ep.deal_type, ep.guarantee_amount
       FROM oml_event_promoters ep
       JOIN oml_events e ON e.id = ep.event_id
       LEFT JOIN oml_venues v ON v.id = e.venue_id
       WHERE ep.promoter_id = $1
       ORDER BY e.event_date DESC`,
      [id]
    );

    res.json({ data: { ...promoterRes.rows[0], events: eventsRes.rows } });
  } catch (err) {
    console.error('Error fetching promoter:', err);
    res.status(500).json({ error: 'Failed to fetch promoter' });
  }
});

// POST /api/promoters — create promoter
router.post('/', async (req, res) => {
  try {
    const { company_name, contact_name, email, phone, website, bio, regions, genres_focus, commission_rate } = req.body;
    if (!company_name) return res.status(400).json({ error: 'company_name is required' });

    const result = await query(
      `INSERT INTO oml_promoters (user_id, company_name, contact_name, email, phone, website, bio, regions, genres_focus, commission_rate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [req.user.id, company_name, contact_name, email, phone, website, bio,
       JSON.stringify(regions || []), JSON.stringify(genres_focus || []), commission_rate || 10]
    );

    await logActivity(req.user.id, 'promoter', result.rows[0].id, 'created', `Created promoter: ${company_name}`);
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    console.error('Error creating promoter:', err);
    res.status(500).json({ error: 'Failed to create promoter' });
  }
});

// PUT /api/promoters/:id — update promoter
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const fields = ['company_name', 'contact_name', 'email', 'phone', 'website', 'bio', 'regions', 'genres_focus', 'commission_rate', 'status'];
    const updates = [];
    const params = [id];

    fields.forEach(f => {
      if (req.body[f] !== undefined) {
        params.push(f === 'regions' || f === 'genres_focus' ? JSON.stringify(req.body[f]) : req.body[f]);
        updates.push(`${f} = $${params.length}`);
      }
    });

    if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });
    updates.push('updated_at = NOW()');

    const result = await query(`UPDATE oml_promoters SET ${updates.join(', ')} WHERE id = $1 RETURNING *`, params);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Promoter not found' });

    await logActivity(req.user.id, 'promoter', id, 'updated', `Updated promoter: ${result.rows[0].company_name}`);
    res.json({ data: result.rows[0] });
  } catch (err) {
    console.error('Error updating promoter:', err);
    res.status(500).json({ error: 'Failed to update promoter' });
  }
});

// DELETE /api/promoters/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await query(`DELETE FROM oml_promoters WHERE id = $1 AND user_id = $2 RETURNING company_name`, [req.params.id, req.user.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Promoter not found' });
    await logActivity(req.user.id, 'promoter', req.params.id, 'deleted', `Deleted promoter: ${result.rows[0].company_name}`);
    res.json({ message: 'Promoter deleted' });
  } catch (err) {
    console.error('Error deleting promoter:', err);
    res.status(500).json({ error: 'Failed to delete promoter' });
  }
});

// POST /api/promoters/:id/book-event — link promoter to an event
router.post('/:id/book-event', async (req, res) => {
  try {
    const { event_id, deal_type, guarantee_amount, door_split_pct, marketing_budget, notes } = req.body;
    if (!event_id) return res.status(400).json({ error: 'event_id is required' });

    const result = await query(
      `INSERT INTO oml_event_promoters (event_id, promoter_id, deal_type, guarantee_amount, door_split_pct, marketing_budget, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [event_id, req.params.id, deal_type || 'flat_fee', guarantee_amount, door_split_pct, marketing_budget, notes]
    );

    await logActivity(req.user.id, 'event_promoter', result.rows[0].id, 'created', `Promoter booked event #${event_id}`);
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    console.error('Error booking event:', err);
    res.status(500).json({ error: 'Failed to book event' });
  }
});

export default router;
