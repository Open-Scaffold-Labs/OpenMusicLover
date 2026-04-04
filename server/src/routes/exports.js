import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// ─── GET /collection ──────────────────────────────────────
// Export user's full collection as structured JSON (client renders to PDF)
// Query params: ?format=json|csv
router.get('/collection', async (req, res) => {
  try {
    const userId = req.user.id;
    const format = req.query.format || 'json';

    const result = await query(
      `SELECT a.name, a.genres, a.era, a.sound_dna,
              a.rating, a.notes, a.vinyl_count, a.cd_count, a.digital_count,
              a.concert_count, a.years_following,
              a.cover_art_url, a.created_at,
              (SELECT COUNT(*) FROM oml_concerts c WHERE c.artist_id = a.id) AS concerts_logged,
              (SELECT COUNT(*) FROM oml_stories s WHERE s.artist_id = a.id) AS stories_count
       FROM oml_artists a
       WHERE a.user_id = $1
       ORDER BY a.name ASC`,
      [userId]
    );

    // Get user info for the export header
    const userRes = await query(
      'SELECT name, username FROM oml_users WHERE id = $1',
      [userId]
    );

    if (format === 'csv') {
      const header = 'Artist,Genres,Era,Rating,Vinyl,CDs,Digital,Concerts Logged,Stories,Added\n';
      const rows = result.rows.map(r =>
        `"${(r.name || '').replace(/"/g, '""')}","${r.genres || ''}","${r.era || ''}",${r.rating || ''},${r.vinyl_count || 0},${r.cd_count || 0},${r.digital_count || 0},${r.concerts_logged || 0},${r.stories_count || 0},"${r.created_at ? new Date(r.created_at).toLocaleDateString() : ''}"`
      ).join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="rizzona-collection-${new Date().toISOString().split('T')[0]}.csv"`);
      return res.send(header + rows);
    }

    // JSON format for PDF rendering
    res.json({
      export_date: new Date().toISOString(),
      user: userRes.rows[0] || {},
      total_artists: result.rows.length,
      total_vinyl: result.rows.reduce((sum, r) => sum + (parseInt(r.vinyl_count) || 0), 0),
      total_cds: result.rows.reduce((sum, r) => sum + (parseInt(r.cd_count) || 0), 0),
      total_digital: result.rows.reduce((sum, r) => sum + (parseInt(r.digital_count) || 0), 0),
      total_concerts: result.rows.reduce((sum, r) => sum + (parseInt(r.concerts_logged) || 0), 0),
      artists: result.rows,
    });
  } catch (err) {
    console.error('Error exporting collection:', err);
    res.status(500).json({ error: 'Failed to export collection' });
  }
});

// ─── GET /ticket/:confirmationCode ────────────────────────
// Export a single ticket as structured data for PDF generation
router.get('/ticket/:confirmationCode', async (req, res) => {
  try {
    const { confirmationCode } = req.params;
    const userId = req.user.id;

    const result = await query(
      `SELECT o.id AS order_id, o.confirmation_code, o.quantity, o.total_amount,
              o.status, o.created_at AS purchase_date,
              e.artist_name, e.event_date, e.event_time, e.event_type, e.image_url AS event_image,
              v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
              v.address AS venue_address, v.phone AS venue_phone,
              v.parking_info, v.accessibility_info, v.age_policy,
              es.section_name, es.price AS ticket_price
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.id = o.section_id
       WHERE o.confirmation_code = $1 AND o.user_id = $2`,
      [confirmationCode, userId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Ticket not found' });
    }

    const ticket = result.rows[0];

    res.json({
      export_type: 'ticket',
      export_date: new Date().toISOString(),
      ticket: {
        ...ticket,
        qr_data: `RZN-${ticket.confirmation_code}`,
        barcode_text: ticket.confirmation_code,
      },
    });
  } catch (err) {
    console.error('Error exporting ticket:', err);
    res.status(500).json({ error: 'Failed to export ticket' });
  }
});

// ─── GET /concert-history ─────────────────────────────────
// Export full concert attendance history
router.get('/concert-history', async (req, res) => {
  try {
    const userId = req.user.id;
    const format = req.query.format || 'json';

    const result = await query(
      `SELECT c.concert_date, c.venue, c.city, c.notes, c.rating, c.setlist,
              c.companions, c.memorable_moment, c.photos,
              a.name AS artist_name, a.genres AS artist_genres
       FROM oml_concerts c
       JOIN oml_artists a ON a.id = c.artist_id
       WHERE c.user_id = $1
       ORDER BY c.concert_date DESC`,
      [userId]
    );

    if (format === 'csv') {
      const header = 'Date,Artist,Venue,City,Rating,Notes\n';
      const rows = result.rows.map(r =>
        `"${r.concert_date ? new Date(r.concert_date).toLocaleDateString() : ''}","${(r.artist_name || '').replace(/"/g, '""')}","${(r.venue || '').replace(/"/g, '""')}","${r.city || ''}",${r.rating || ''},"${(r.notes || '').replace(/"/g, '""')}"`
      ).join('\n');

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', `attachment; filename="rizzona-concerts-${new Date().toISOString().split('T')[0]}.csv"`);
      return res.send(header + rows);
    }

    const userRes = await query('SELECT name FROM oml_users WHERE id = $1', [userId]);

    res.json({
      export_type: 'concert_history',
      export_date: new Date().toISOString(),
      user: userRes.rows[0] || {},
      total_concerts: result.rows.length,
      unique_venues: [...new Set(result.rows.map(r => r.venue).filter(Boolean))].length,
      unique_artists: [...new Set(result.rows.map(r => r.artist_name).filter(Boolean))].length,
      concerts: result.rows,
    });
  } catch (err) {
    console.error('Error exporting concert history:', err);
    res.status(500).json({ error: 'Failed to export concert history' });
  }
});

export default router;
