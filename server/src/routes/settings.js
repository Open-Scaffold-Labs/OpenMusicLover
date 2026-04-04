import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

/**
 * GET /api/settings
 * Return the current user's full settings row (creates one if missing)
 */
router.get('/', async (req, res) => {
  try {
    let result = await query(
      'SELECT * FROM oml_user_settings WHERE user_id = $1',
      [req.user.id]
    );

    if (result.rows.length === 0) {
      result = await query(
        `INSERT INTO oml_user_settings (user_id) VALUES ($1) RETURNING *`,
        [req.user.id]
      );
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error fetching settings:', error);
    res.status(500).json({ error: 'Failed to fetch settings' });
  }
});

/**
 * GET /api/settings/:key
 * Return a single settings key (e.g., /api/settings/gear_profile)
 */
const VALID_KEYS = [
  'gear_profile',
  'tech_history',
  'genre_timeline',
  'preferences',
  'wizard_complete',
  'wizard_data',
  'seat_preferences',
];

router.get('/:key', async (req, res) => {
  try {
    const { key } = req.params;
    if (!VALID_KEYS.includes(key)) {
      return res.status(400).json({ error: `Invalid key. Must be one of: ${VALID_KEYS.join(', ')}` });
    }

    let result = await query(
      'SELECT * FROM oml_user_settings WHERE user_id = $1',
      [req.user.id]
    );

    if (result.rows.length === 0) {
      result = await query(
        `INSERT INTO oml_user_settings (user_id) VALUES ($1) RETURNING *`,
        [req.user.id]
      );
    }

    res.json({ [key]: result.rows[0][key] });
  } catch (error) {
    console.error('Error fetching setting:', error);
    res.status(500).json({ error: 'Failed to fetch setting' });
  }
});

/**
 * PUT /api/settings/:key
 * Update a single settings key
 * Body: { value: <any> }
 */
router.put('/:key', async (req, res) => {
  try {
    const { key } = req.params;
    if (!VALID_KEYS.includes(key)) {
      return res.status(400).json({ error: `Invalid key. Must be one of: ${VALID_KEYS.join(', ')}` });
    }

    const { value } = req.body;
    if (value === undefined) {
      return res.status(400).json({ error: 'Missing value in request body' });
    }

    // Upsert: create row if it doesn't exist, then update the specific key
    await query(
      `INSERT INTO oml_user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [req.user.id]
    );

    const result = await query(
      `UPDATE oml_user_settings SET ${key} = $1, updated_at = NOW() WHERE user_id = $2 RETURNING *`,
      [key === 'wizard_complete' ? value : JSON.stringify(value), req.user.id]
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating setting:', error);
    res.status(500).json({ error: 'Failed to update setting' });
  }
});

/**
 * PUT /api/settings
 * Bulk update multiple settings at once
 * Body: { gear_profile?: ..., tech_history?: ..., ... }
 */
router.put('/', async (req, res) => {
  try {
    // Upsert base row
    await query(
      `INSERT INTO oml_user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [req.user.id]
    );

    const updates = [];
    const params = [];
    let paramIdx = 1;

    for (const key of VALID_KEYS) {
      if (req.body[key] !== undefined) {
        updates.push(`${key} = $${paramIdx}`);
        params.push(key === 'wizard_complete' ? req.body[key] : JSON.stringify(req.body[key]));
        paramIdx++;
      }
    }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No valid keys provided' });
    }

    updates.push('updated_at = NOW()');
    params.push(req.user.id);

    const result = await query(
      `UPDATE oml_user_settings SET ${updates.join(', ')} WHERE user_id = $${paramIdx} RETURNING *`,
      params
    );

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: 'Failed to update settings' });
  }
});

export default router;
