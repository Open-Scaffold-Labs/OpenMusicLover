import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

/**
 * GET /api/tracks?album_id=
 * List tracks for an album, ordered by track number
 */
router.get('/', async (req, res) => {
  try {
    const { album_id } = req.query;

    if (!album_id) {
      return res.status(400).json({ error: 'album_id is required' });
    }

    // Verify album ownership
    const albumCheck = await query(
      `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
      [album_id, req.user.id]
    );

    if (albumCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found' });
    }

    const result = await query(
      `SELECT * FROM oml_tracks
       WHERE album_id = $1 AND user_id = $2
       ORDER BY track_number ASC`,
      [album_id, req.user.id]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching tracks:', error);
    res.status(500).json({ error: 'Failed to fetch tracks' });
  }
});

/**
 * POST /api/tracks
 * Add a single track to an album
 */
router.post('/', async (req, res) => {
  try {
    const {
      album_id,
      track_number,
      title,
      duration_ms,
      spotify_id,
      spotify_url,
      preview_url,
      is_favorite,
      notes,
    } = req.body;

    if (!album_id || !track_number || !title) {
      return res.status(400).json({ error: 'album_id, track_number, and title are required' });
    }

    // Verify album ownership
    const albumCheck = await query(
      `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
      [album_id, req.user.id]
    );

    if (albumCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found' });
    }

    const result = await query(
      `INSERT INTO oml_tracks (
        user_id, album_id, track_number, title, duration_ms,
        spotify_id, spotify_url, preview_url, is_favorite, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING *`,
      [
        req.user.id,
        album_id,
        track_number,
        title,
        duration_ms || null,
        spotify_id || null,
        spotify_url || null,
        preview_url || null,
        is_favorite || false,
        notes || null,
      ]
    );

    await logActivity(req.user.id, 'tracks', result.rows[0].id, 'create', { title, album_id });
    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating track:', error);
    res.status(500).json({ error: 'Failed to create track' });
  }
});

/**
 * POST /api/tracks/bulk
 * Import a full tracklist at once (from Spotify or manual batch)
 * Body: { album_id, tracks: [{ track_number, title, duration_ms, spotify_id, spotify_url, preview_url }] }
 */
router.post('/bulk', async (req, res) => {
  try {
    const { album_id, tracks } = req.body;

    if (!album_id || !tracks || !Array.isArray(tracks) || tracks.length === 0) {
      return res.status(400).json({ error: 'album_id and tracks array are required' });
    }

    // Verify album ownership
    const albumCheck = await query(
      `SELECT id FROM oml_albums WHERE id = $1 AND user_id = $2`,
      [album_id, req.user.id]
    );

    if (albumCheck.rows.length === 0) {
      return res.status(404).json({ error: 'Album not found' });
    }

    // Delete existing tracks for this album (replace mode)
    await query(
      `DELETE FROM oml_tracks WHERE album_id = $1 AND user_id = $2`,
      [album_id, req.user.id]
    );

    // Insert all tracks
    const inserted = [];
    for (const track of tracks) {
      const result = await query(
        `INSERT INTO oml_tracks (
          user_id, album_id, track_number, title, duration_ms,
          spotify_id, spotify_url, preview_url
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING *`,
        [
          req.user.id,
          album_id,
          track.track_number,
          track.title,
          track.duration_ms || null,
          track.spotify_id || null,
          track.spotify_url || null,
          track.preview_url || null,
        ]
      );
      inserted.push(result.rows[0]);
    }

    await logActivity(req.user.id, 'tracks', album_id, 'bulk_import', {
      count: inserted.length,
      album_id,
    });

    res.status(201).json(inserted);
  } catch (error) {
    console.error('Error bulk importing tracks:', error);
    res.status(500).json({ error: 'Failed to import tracks' });
  }
});

/**
 * PUT /api/tracks/:id
 * Update a track (toggle favorite, add notes, fix title)
 */
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { title, track_number, duration_ms, spotify_id, spotify_url, preview_url, is_favorite, notes } = req.body;

    const result = await query(
      `UPDATE oml_tracks SET
        title = COALESCE($1, title),
        track_number = COALESCE($2, track_number),
        duration_ms = COALESCE($3, duration_ms),
        spotify_id = COALESCE($4, spotify_id),
        spotify_url = COALESCE($5, spotify_url),
        preview_url = COALESCE($6, preview_url),
        is_favorite = COALESCE($7, is_favorite),
        notes = COALESCE($8, notes),
        updated_at = NOW()
      WHERE id = $9 AND user_id = $10
      RETURNING *`,
      [
        title || null,
        track_number || null,
        duration_ms || null,
        spotify_id || null,
        spotify_url || null,
        preview_url || null,
        is_favorite !== undefined ? is_favorite : null,
        notes || null,
        id,
        req.user.id,
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Track not found' });
    }

    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating track:', error);
    res.status(500).json({ error: 'Failed to update track' });
  }
});

/**
 * DELETE /api/tracks/:id
 */
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const check = await query(
      `SELECT id FROM oml_tracks WHERE id = $1 AND user_id = $2`,
      [id, req.user.id]
    );

    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Track not found' });
    }

    await query(`DELETE FROM oml_tracks WHERE id = $1 AND user_id = $2`, [id, req.user.id]);
    await logActivity(req.user.id, 'tracks', id, 'delete');

    res.status(204).send();
  } catch (error) {
    console.error('Error deleting track:', error);
    res.status(500).json({ error: 'Failed to delete track' });
  }
});

/**
 * GET /api/tracks/spotify/search?q=artist+album
 * Proxy to Spotify search API to find album tracklists
 * Uses client credentials flow (no user login needed)
 */
router.get('/spotify/search', async (req, res) => {
  try {
    const { q } = req.query;

    if (!q) {
      return res.status(400).json({ error: 'Search query (q) is required' });
    }

    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(503).json({
        error: 'Spotify not configured',
        message: 'Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to enable Spotify search',
      });
    }

    // Get access token via client credentials
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: 'grant_type=client_credentials',
    });

    const tokenData = await tokenRes.json();

    if (!tokenData.access_token) {
      return res.status(502).json({ error: 'Failed to authenticate with Spotify' });
    }

    // Search for albums
    const searchRes = await fetch(
      `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=album&limit=5`,
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    const searchData = await searchRes.json();
    const albums = (searchData.albums?.items || []).map((a) => ({
      spotify_id: a.id,
      name: a.name,
      artist: a.artists?.[0]?.name,
      image: a.images?.[1]?.url || a.images?.[0]?.url,
      release_date: a.release_date,
      total_tracks: a.total_tracks,
    }));

    res.json(albums);
  } catch (error) {
    console.error('Spotify search error:', error);
    res.status(500).json({ error: 'Spotify search failed' });
  }
});

/**
 * GET /api/tracks/spotify/album/:spotifyAlbumId
 * Fetch full tracklist from a Spotify album
 */
router.get('/spotify/album/:spotifyAlbumId', async (req, res) => {
  try {
    const { spotifyAlbumId } = req.params;

    const clientId = process.env.SPOTIFY_CLIENT_ID;
    const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(503).json({ error: 'Spotify not configured' });
    }

    // Get access token
    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      },
      body: 'grant_type=client_credentials',
    });

    const tokenData = await tokenRes.json();

    // Fetch album tracks
    const albumRes = await fetch(
      `https://api.spotify.com/v1/albums/${spotifyAlbumId}`,
      {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      }
    );

    const albumData = await albumRes.json();

    const tracks = (albumData.tracks?.items || []).map((t) => ({
      track_number: t.track_number,
      title: t.name,
      duration_ms: t.duration_ms,
      spotify_id: t.id,
      spotify_url: t.external_urls?.spotify || null,
      preview_url: t.preview_url || null,
    }));

    res.json({
      album_name: albumData.name,
      artist: albumData.artists?.[0]?.name,
      cover_url: albumData.images?.[0]?.url,
      tracks,
    });
  } catch (error) {
    console.error('Spotify album fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch Spotify album' });
  }
});

/**
 * GET /api/tracks/apple/search?q=artist+album
 * Search iTunes for albums — NO API KEY NEEDED
 */
router.get('/apple/search', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q) return res.status(400).json({ error: 'Search query (q) is required' });

    const searchRes = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=album&limit=8`
    );
    const data = await searchRes.json();

    const albums = (data.results || []).map((a) => ({
      collection_id: a.collectionId,
      name: a.collectionName,
      artist: a.artistName,
      image: a.artworkUrl100?.replace('100x100', '300x300'),
      release_date: a.releaseDate,
      total_tracks: a.trackCount,
      apple_url: a.collectionViewUrl,
    }));

    res.json(albums);
  } catch (error) {
    console.error('Apple Music search error:', error);
    res.status(500).json({ error: 'Apple Music search failed' });
  }
});

/**
 * GET /api/tracks/apple/album/:collectionId
 * Fetch full tracklist from an iTunes/Apple Music album — NO API KEY NEEDED
 */
router.get('/apple/album/:collectionId', async (req, res) => {
  try {
    const { collectionId } = req.params;

    const lookupRes = await fetch(
      `https://itunes.apple.com/lookup?id=${collectionId}&entity=song`
    );
    const data = await lookupRes.json();

    // First result is the album itself, rest are tracks
    const results = data.results || [];
    const albumInfo = results.find((r) => r.wrapperType === 'collection');
    const songResults = results.filter((r) => r.wrapperType === 'track');

    const tracks = songResults.map((t) => ({
      track_number: t.trackNumber,
      title: t.trackName,
      duration_ms: t.trackTimeMillis,
      spotify_id: null,
      spotify_url: t.trackViewUrl || null,  // Apple Music URL stored in spotify_url field for playback
      preview_url: t.previewUrl || null,
    }));

    res.json({
      album_name: albumInfo?.collectionName || '',
      artist: albumInfo?.artistName || '',
      cover_url: albumInfo?.artworkUrl100?.replace('100x100', '600x600') || null,
      tracks,
    });
  } catch (error) {
    console.error('Apple Music album fetch error:', error);
    res.status(500).json({ error: 'Failed to fetch Apple Music album' });
  }
});

export default router;
