import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

// GET /api/agents — list all agents with roster counts
router.get('/', async (req, res) => {
  try {
    const { search, status } = req.query;
    let sql = `
      SELECT a.*,
        u.name AS user_name, u.avatar_url,
        COUNT(DISTINCT aa.artist_id) AS roster_count
      FROM oml_agents a
      LEFT JOIN oml_users u ON u.id = a.user_id
      LEFT JOIN oml_agent_artists aa ON aa.agent_id = a.id AND aa.status = 'active'
    `;
    const conditions = [];
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(a.company_name ILIKE $${params.length} OR a.contact_name ILIKE $${params.length})`);
    }
    if (status) {
      params.push(status);
      conditions.push(`a.status = $${params.length}`);
    }

    if (conditions.length) sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY a.id, u.name, u.avatar_url ORDER BY a.contact_name ASC`;

    const result = await query(sql, params);
    res.json({ data: result.rows });
  } catch (err) {
    console.error('Error listing agents:', err);
    res.status(500).json({ error: 'Failed to list agents' });
  }
});

// GET /api/agents/:id — single agent with their artist roster
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const agentRes = await query(
      `SELECT a.*, u.name AS user_name, u.avatar_url
       FROM oml_agents a
       LEFT JOIN oml_users u ON u.id = a.user_id
       WHERE a.id = $1`,
      [id]
    );
    if (agentRes.rows.length === 0) return res.status(404).json({ error: 'Agent not found' });

    const rosterRes = await query(
      `SELECT art.id, art.name, art.image_url, art.genres,
              aa.relationship_type, aa.contract_start, aa.contract_end, aa.status
       FROM oml_agent_artists aa
       JOIN oml_artists art ON art.id = aa.artist_id
       WHERE aa.agent_id = $1
       ORDER BY art.name ASC`,
      [id]
    );

    res.json({ data: { ...agentRes.rows[0], roster: rosterRes.rows } });
  } catch (err) {
    console.error('Error fetching agent:', err);
    res.status(500).json({ error: 'Failed to fetch agent' });
  }
});

// POST /api/agents — create agent
router.post('/', async (req, res) => {
  try {
    const { company_name, contact_name, email, phone, website, bio, commission_rate } = req.body;
    if (!contact_name) return res.status(400).json({ error: 'contact_name is required' });

    const result = await query(
      `INSERT INTO oml_agents (user_id, company_name, contact_name, email, phone, website, bio, commission_rate)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [req.user.id, company_name, contact_name, email, phone, website, bio, commission_rate || 15]
    );

    await logActivity(req.user.id, 'agent', result.rows[0].id, 'created', `Created agent: ${contact_name}`);
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    console.error('Error creating agent:', err);
    res.status(500).json({ error: 'Failed to create agent' });
  }
});

// PUT /api/agents/:id — update agent
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const fields = ['company_name', 'contact_name', 'email', 'phone', 'website', 'bio', 'commission_rate', 'status'];
    const updates = [];
    const params = [id];

    fields.forEach(f => {
      if (req.body[f] !== undefined) {
        params.push(req.body[f]);
        updates.push(`${f} = $${params.length}`);
      }
    });

    if (updates.length === 0) return res.status(400).json({ error: 'No fields to update' });
    updates.push('updated_at = NOW()');

    const result = await query(`UPDATE oml_agents SET ${updates.join(', ')} WHERE id = $1 RETURNING *`, params);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Agent not found' });

    await logActivity(req.user.id, 'agent', id, 'updated', `Updated agent: ${result.rows[0].contact_name}`);
    res.json({ data: result.rows[0] });
  } catch (err) {
    console.error('Error updating agent:', err);
    res.status(500).json({ error: 'Failed to update agent' });
  }
});

// DELETE /api/agents/:id
router.delete('/:id', async (req, res) => {
  try {
    const result = await query(`DELETE FROM oml_agents WHERE id = $1 AND user_id = $2 RETURNING contact_name`, [req.params.id, req.user.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Agent not found' });
    await logActivity(req.user.id, 'agent', req.params.id, 'deleted', `Deleted agent: ${result.rows[0].contact_name}`);
    res.json({ message: 'Agent deleted' });
  } catch (err) {
    console.error('Error deleting agent:', err);
    res.status(500).json({ error: 'Failed to delete agent' });
  }
});

// POST /api/agents/:id/roster — add artist to agent's roster
router.post('/:id/roster', async (req, res) => {
  try {
    const { artist_id, relationship_type, contract_start, contract_end, commission_override } = req.body;
    if (!artist_id) return res.status(400).json({ error: 'artist_id is required' });

    const result = await query(
      `INSERT INTO oml_agent_artists (agent_id, artist_id, relationship_type, contract_start, contract_end, commission_override)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [req.params.id, artist_id, relationship_type || 'booking', contract_start, contract_end, commission_override]
    );

    // Also update the artist's primary agent
    await query(`UPDATE oml_artists SET agent_id = $1 WHERE id = $2`, [req.params.id, artist_id]);

    await logActivity(req.user.id, 'agent_artist', result.rows[0].id, 'created', `Added artist #${artist_id} to agent roster`);
    res.status(201).json({ data: result.rows[0] });
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Artist already on this roster' });
    console.error('Error adding to roster:', err);
    res.status(500).json({ error: 'Failed to add to roster' });
  }
});

// DELETE /api/agents/:id/roster/:artistId — remove artist from roster
router.delete('/:id/roster/:artistId', async (req, res) => {
  try {
    await query(`DELETE FROM oml_agent_artists WHERE agent_id = $1 AND artist_id = $2`, [req.params.id, req.params.artistId]);
    await query(`UPDATE oml_artists SET agent_id = NULL WHERE id = $1 AND agent_id = $2`, [req.params.artistId, req.params.id]);
    res.json({ message: 'Artist removed from roster' });
  } catch (err) {
    console.error('Error removing from roster:', err);
    res.status(500).json({ error: 'Failed to remove from roster' });
  }
});

export default router;
