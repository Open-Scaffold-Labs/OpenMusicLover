import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

const APP_URL = process.env.APP_URL || 'https://open-music-lover.vercel.app';

// ─── POST /artist ─────────────────────────────────────────
// Generate a shareable artist message (for iMessage, SMS, clipboard)
router.post('/artist', async (req, res) => {
  try {
    const { artist_id, catalog_artist_id } = req.body;
    let artist = null;

    if (catalog_artist_id) {
      const result = await query(
        'SELECT id, name, genres, image_url, bio FROM oml_artist_catalog WHERE id = $1',
        [catalog_artist_id]
      );
      if (result.rows.length > 0) artist = result.rows[0];
    } else if (artist_id) {
      const result = await query(
        'SELECT id, name, genres, cover_art_url AS image_url FROM oml_artists WHERE id = $1',
        [artist_id]
      );
      if (result.rows.length > 0) artist = result.rows[0];
    }

    if (!artist) return res.status(404).json({ error: 'Artist not found' });

    // Get user's name for the share
    const userRes = await query('SELECT name, username FROM oml_users WHERE id = $1', [req.user.id]);
    const userName = userRes.rows[0]?.name || userRes.rows[0]?.username || 'A friend';

    const genreTag = artist.genres ? ` (${artist.genres.split(',')[0].trim()})` : '';
    const shareUrl = `${APP_URL}`;

    const message = {
      text: `${userName} shared an artist with you on Rizzona: ${artist.name}${genreTag}. Check them out! ${shareUrl}`,
      short_text: `Check out ${artist.name} on Rizzona!`,
      artist_name: artist.name,
      genres: artist.genres,
      image_url: artist.image_url,
      share_url: shareUrl,
    };

    // Log sharing activity
    try {
      await query(
        `INSERT INTO oml_activity (user_id, action, entity_type, entity_id, details)
         VALUES ($1, 'shared', 'artist', $2, $3)`,
        [req.user.id, artist.id, JSON.stringify({ method: 'message', artist_name: artist.name })]
      );
    } catch (logErr) {
      console.error('Share activity log error (non-fatal):', logErr);
    }

    res.json(message);
  } catch (err) {
    console.error('Error generating artist share:', err);
    res.status(500).json({ error: 'Failed to generate share message' });
  }
});

// ─── POST /event ──────────────────────────────────────────
// Generate a shareable event message
router.post('/event', async (req, res) => {
  try {
    const { event_id } = req.body;
    if (!event_id) return res.status(400).json({ error: 'event_id required' });

    const result = await query(
      `SELECT e.id, e.artist_name, e.event_date, e.event_time, e.event_type,
              v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
              COALESCE(MIN(es.price), 0) AS min_price
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id
       WHERE e.id = $1
       GROUP BY e.id, v.name, v.city, v.state`,
      [event_id]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Event not found' });
    const event = result.rows[0];

    const userRes = await query('SELECT name, username FROM oml_users WHERE id = $1', [req.user.id]);
    const userName = userRes.rows[0]?.name || userRes.rows[0]?.username || 'A friend';

    const dateStr = event.event_date
      ? new Date(event.event_date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
      : '';
    const priceStr = event.min_price > 0 ? ` from $${event.min_price}` : '';
    const shareUrl = `${APP_URL}`;

    const message = {
      text: `${userName} wants you to check out: ${event.artist_name} at ${event.venue_name} (${event.venue_city}, ${event.venue_state}) on ${dateStr}${priceStr}. Get tickets on Rizzona! ${shareUrl}`,
      short_text: `${event.artist_name} at ${event.venue_name} — ${dateStr}`,
      event_id: event.id,
      artist_name: event.artist_name,
      venue: `${event.venue_name}, ${event.venue_city}`,
      date: dateStr,
      min_price: event.min_price,
      share_url: shareUrl,
    };

    // Log sharing activity
    try {
      await query(
        `INSERT INTO oml_activity (user_id, action, entity_type, entity_id, details)
         VALUES ($1, 'shared', 'event', $2, $3)`,
        [req.user.id, event.id, JSON.stringify({ method: 'message', artist_name: event.artist_name })]
      );
    } catch (logErr) {
      console.error('Share activity log error (non-fatal):', logErr);
    }

    res.json(message);
  } catch (err) {
    console.error('Error generating event share:', err);
    res.status(500).json({ error: 'Failed to generate share message' });
  }
});

export default router;
