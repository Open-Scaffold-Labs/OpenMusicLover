import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';
import { encrypt, decrypt } from '../utils/crypto.js';

const router = Router();

const SPOTIFY_CLIENT_ID = process.env.SPOTIFY_CLIENT_ID || '';
const SPOTIFY_CLIENT_SECRET = process.env.SPOTIFY_CLIENT_SECRET || '';
const SPOTIFY_REDIRECT_URI = process.env.SPOTIFY_REDIRECT_URI || '';
const SPOTIFY_SCOPES = 'user-top-read user-read-recently-played user-library-read playlist-read-private';

/**
 * GET /api/spotify/auth-url
 * Generate the Spotify OAuth authorization URL
 */
router.get('/auth-url', (req, res) => {
  if (!SPOTIFY_CLIENT_ID) {
    return res.json({
      configured: false,
      message: 'Spotify integration requires SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET, and SPOTIFY_REDIRECT_URI environment variables.',
    });
  }

  const state = Buffer.from(JSON.stringify({ userId: req.user.id, ts: Date.now() })).toString('base64');
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: SPOTIFY_CLIENT_ID,
    scope: SPOTIFY_SCOPES,
    redirect_uri: SPOTIFY_REDIRECT_URI,
    state,
    show_dialog: 'true',
  });

  res.json({
    configured: true,
    url: `https://accounts.spotify.com/authorize?${params.toString()}`,
  });
});

/**
 * GET /api/spotify/callback
 * Exchange authorization code for access + refresh tokens
 */
router.get('/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code) return res.status(400).json({ error: 'Missing authorization code' });

    const tokenRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: SPOTIFY_REDIRECT_URI,
      }),
    });

    if (!tokenRes.ok) {
      const err = await tokenRes.json();
      return res.status(400).json({ error: 'Token exchange failed', details: err });
    }

    const tokens = await tokenRes.json();

    // Store tokens in user settings
    await query(
      `INSERT INTO oml_user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [req.user.id]
    );

    // Store tokens encrypted at rest
    const tokenData = JSON.stringify({
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expires_at: Date.now() + (tokens.expires_in * 1000),
      scope: tokens.scope,
    });
    await query(
      `UPDATE oml_user_settings SET
        spotify_tokens = $1,
        updated_at = NOW()
      WHERE user_id = $2`,
      [encrypt(tokenData), req.user.id]
    );

    await logActivity(req.user.id, 'spotify', null, 'connect', 'Connected Spotify account');

    res.json({ success: true, message: 'Spotify connected!' });
  } catch (error) {
    console.error('Spotify callback error:', error);
    res.status(500).json({ error: 'Failed to connect Spotify' });
  }
});

/**
 * Helper: Get fresh Spotify access token (auto-refresh if expired)
 */
async function getSpotifyToken(userId) {
  const result = await query(
    'SELECT spotify_tokens FROM oml_user_settings WHERE user_id = $1',
    [userId]
  );

  if (!result.rows.length || !result.rows[0].spotify_tokens) {
    return null;
  }

  let raw = result.rows[0].spotify_tokens;
  let tokens;
  // Support both encrypted (string with colons) and legacy plaintext JSON
  if (typeof raw === 'string' && raw.includes(':') && !raw.startsWith('{')) {
    const decrypted = decrypt(raw);
    if (!decrypted) return null;
    tokens = JSON.parse(decrypted);
  } else if (typeof raw === 'string') {
    tokens = JSON.parse(raw);
  } else {
    tokens = raw;
  }

  // Refresh if expired (with 60s buffer)
  if (Date.now() > (tokens.expires_at - 60000)) {
    if (!tokens.refresh_token) return null;

    const refreshRes = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Authorization: `Basic ${Buffer.from(`${SPOTIFY_CLIENT_ID}:${SPOTIFY_CLIENT_SECRET}`).toString('base64')}`,
      },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: tokens.refresh_token,
      }),
    });

    if (!refreshRes.ok) return null;

    const newTokens = await refreshRes.json();
    tokens.access_token = newTokens.access_token;
    tokens.expires_at = Date.now() + (newTokens.expires_in * 1000);
    if (newTokens.refresh_token) tokens.refresh_token = newTokens.refresh_token;

    await query(
      'UPDATE oml_user_settings SET spotify_tokens = $1, updated_at = NOW() WHERE user_id = $2',
      [encrypt(JSON.stringify(tokens)), userId]
    );
  }

  return tokens.access_token;
}

/**
 * GET /api/spotify/status
 * Check if Spotify is connected for current user
 */
router.get('/status', async (req, res) => {
  try {
    if (!SPOTIFY_CLIENT_ID) {
      return res.json({ connected: false, configured: false });
    }

    const result = await query(
      'SELECT spotify_tokens FROM oml_user_settings WHERE user_id = $1',
      [req.user.id]
    );

    const tokens = result.rows[0]?.spotify_tokens;
    res.json({
      connected: !!(tokens && (typeof tokens === 'string' ? JSON.parse(tokens) : tokens).access_token),
      configured: true,
    });
  } catch (error) {
    res.json({ connected: false, configured: !!SPOTIFY_CLIENT_ID });
  }
});

/**
 * POST /api/spotify/disconnect
 * Remove Spotify tokens
 */
router.post('/disconnect', async (req, res) => {
  try {
    await query(
      'UPDATE oml_user_settings SET spotify_tokens = NULL, updated_at = NOW() WHERE user_id = $1',
      [req.user.id]
    );
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to disconnect' });
  }
});

/**
 * GET /api/spotify/top-artists
 * Fetch user's top artists from Spotify
 */
router.get('/top-artists', async (req, res) => {
  try {
    const token = await getSpotifyToken(req.user.id);
    if (!token) return res.status(401).json({ error: 'Spotify not connected' });

    const { time_range = 'medium_term', limit = 20 } = req.query;
    const spotifyRes = await fetch(
      `https://api.spotify.com/v1/me/top/artists?time_range=${time_range}&limit=${limit}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!spotifyRes.ok) {
      if (spotifyRes.status === 401) return res.status(401).json({ error: 'Spotify token expired' });
      throw new Error(`Spotify API error: ${spotifyRes.status}`);
    }

    const data = await spotifyRes.json();
    res.json(data.items || []);
  } catch (error) {
    console.error('Spotify top artists error:', error);
    res.status(500).json({ error: 'Failed to fetch top artists' });
  }
});

/**
 * GET /api/spotify/saved-albums
 * Fetch user's saved albums from Spotify
 */
router.get('/saved-albums', async (req, res) => {
  try {
    const token = await getSpotifyToken(req.user.id);
    if (!token) return res.status(401).json({ error: 'Spotify not connected' });

    const { limit = 20, offset = 0 } = req.query;
    const spotifyRes = await fetch(
      `https://api.spotify.com/v1/me/albums?limit=${limit}&offset=${offset}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!spotifyRes.ok) throw new Error(`Spotify API error: ${spotifyRes.status}`);

    const data = await spotifyRes.json();
    res.json(data);
  } catch (error) {
    console.error('Spotify saved albums error:', error);
    res.status(500).json({ error: 'Failed to fetch saved albums' });
  }
});

/**
 * GET /api/spotify/recently-played
 * Fetch user's recently played tracks
 */
router.get('/recently-played', async (req, res) => {
  try {
    const token = await getSpotifyToken(req.user.id);
    if (!token) return res.status(401).json({ error: 'Spotify not connected' });

    const spotifyRes = await fetch(
      `https://api.spotify.com/v1/me/player/recently-played?limit=50`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!spotifyRes.ok) throw new Error(`Spotify API error: ${spotifyRes.status}`);

    const data = await spotifyRes.json();
    res.json(data.items || []);
  } catch (error) {
    console.error('Spotify recently played error:', error);
    res.status(500).json({ error: 'Failed to fetch recently played' });
  }
});

/**
 * POST /api/spotify/import-top-artists
 * Import Spotify top artists into OML collection
 */
router.post('/import-top-artists', async (req, res) => {
  try {
    const token = await getSpotifyToken(req.user.id);
    if (!token) return res.status(401).json({ error: 'Spotify not connected' });

    const { time_range = 'long_term' } = req.body;
    const spotifyRes = await fetch(
      `https://api.spotify.com/v1/me/top/artists?time_range=${time_range}&limit=50`,
      { headers: { Authorization: `Bearer ${token}` } }
    );

    if (!spotifyRes.ok) throw new Error(`Spotify API error: ${spotifyRes.status}`);
    const data = await spotifyRes.json();

    let imported = 0;
    let skipped = 0;

    for (const artist of (data.items || [])) {
      // Check if already in collection
      const existing = await query(
        `SELECT id FROM oml_artists WHERE user_id = $1 AND LOWER(name) = LOWER($2)`,
        [req.user.id, artist.name]
      );

      if (existing.rows.length > 0) {
        skipped++;
        continue;
      }

      const genres = (artist.genres || []).slice(0, 5);
      await query(
        `INSERT INTO oml_artists (user_id, name, image_url, genres, discovery_year)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          req.user.id,
          artist.name,
          artist.images?.[0]?.url || null,
          JSON.stringify(genres),
          new Date().getFullYear(),
        ]
      );
      imported++;
    }

    await logActivity(req.user.id, 'spotify', null, 'import', `Imported ${imported} artists from Spotify`);

    res.json({ imported, skipped, total: (data.items || []).length });
  } catch (error) {
    console.error('Spotify import error:', error);
    res.status(500).json({ error: 'Failed to import artists' });
  }
});

/**
 * POST /api/spotify/build-taste-profile
 * Pull all Spotify data (3 time ranges of top artists + recently played)
 * and compute a weighted taste profile: genre DNA, top artists, energy levels
 */
router.post('/build-taste-profile', async (req, res) => {
  try {
    const token = await getSpotifyToken(req.user.id);
    if (!token) return res.status(401).json({ error: 'Spotify not connected' });

    const headers = { Authorization: `Bearer ${token}` };

    // Fetch top artists across all 3 time ranges in parallel
    const [longRes, medRes, shortRes, recentRes] = await Promise.all([
      fetch('https://api.spotify.com/v1/me/top/artists?time_range=long_term&limit=50', { headers }),
      fetch('https://api.spotify.com/v1/me/top/artists?time_range=medium_term&limit=50', { headers }),
      fetch('https://api.spotify.com/v1/me/top/artists?time_range=short_term&limit=50', { headers }),
      fetch('https://api.spotify.com/v1/me/player/recently-played?limit=50', { headers }),
    ]);

    const [longData, medData, shortData, recentData] = await Promise.all([
      longRes.ok ? longRes.json() : { items: [] },
      medRes.ok ? medRes.json() : { items: [] },
      shortRes.ok ? shortRes.json() : { items: [] },
      recentRes.ok ? recentRes.json() : { items: [] },
    ]);

    // Weight: long_term=1x, medium_term=2x, short_term=3x (recent taste matters more)
    const genreWeights = {};
    const artistScores = {};
    const popularities = [];

    function processArtists(artists, weight) {
      for (let i = 0; i < artists.length; i++) {
        const a = artists[i];
        const positionWeight = weight * (1 - i * 0.01); // top of list = slightly more

        // Artist scoring
        const key = a.name.toLowerCase();
        artistScores[key] = (artistScores[key] || 0) + positionWeight;
        if (!artistScores[key + '__img']) {
          artistScores[key + '__img'] = a.images?.[0]?.url || null;
          artistScores[key + '__name'] = a.name;
          artistScores[key + '__id'] = a.id;
        }

        // Genre scoring
        for (const g of (a.genres || [])) {
          genreWeights[g] = (genreWeights[g] || 0) + positionWeight;
        }

        if (a.popularity) popularities.push(a.popularity);
      }
    }

    processArtists(longData.items || [], 1);
    processArtists(medData.items || [], 2);
    processArtists(shortData.items || [], 3);

    // Extract recently played artist names for recency signal
    const recentArtists = {};
    for (const item of (recentData.items || [])) {
      const name = item.track?.artists?.[0]?.name;
      if (name) recentArtists[name.toLowerCase()] = (recentArtists[name.toLowerCase()] || 0) + 1;
    }

    // Build sorted genre DNA
    const genreDna = Object.entries(genreWeights)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 30)
      .map(([genre, weight]) => ({ genre, weight: Math.round(weight * 100) / 100 }));

    // Build top artists list
    const topArtists = Object.entries(artistScores)
      .filter(([k]) => !k.includes('__'))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 40)
      .map(([key, score]) => ({
        name: artistScores[key + '__name'] || key,
        spotify_id: artistScores[key + '__id'] || null,
        image_url: artistScores[key + '__img'] || null,
        score: Math.round(score * 100) / 100,
        recently_played: recentArtists[key] || 0,
      }));

    // Compute taste stats
    const avgPopularity = popularities.length > 0
      ? Math.round(popularities.reduce((a, b) => a + b, 0) / popularities.length)
      : null;

    const tasteProfile = {
      genre_dna: genreDna,
      top_artists: topArtists,
      recent_artists: Object.entries(recentArtists)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 20)
        .map(([name, plays]) => ({ name, plays })),
      stats: {
        total_genres: genreDna.length,
        total_artists_tracked: topArtists.length,
        avg_popularity: avgPopularity,
        mainstream_score: avgPopularity, // 0-100, higher = more mainstream
        data_sources: {
          long_term: (longData.items || []).length,
          medium_term: (medData.items || []).length,
          short_term: (shortData.items || []).length,
          recently_played: (recentData.items || []).length,
        },
      },
      built_at: new Date().toISOString(),
    };

    // Persist to user settings
    await query(
      `INSERT INTO oml_user_settings (user_id) VALUES ($1) ON CONFLICT (user_id) DO NOTHING`,
      [req.user.id]
    );
    await query(
      `UPDATE oml_user_settings SET taste_profile = $1, taste_profile_updated_at = NOW(), updated_at = NOW() WHERE user_id = $2`,
      [JSON.stringify(tasteProfile), req.user.id]
    );

    await logActivity(req.user.id, 'spotify', null, 'taste_profile', `Built taste profile: ${genreDna.length} genres, ${topArtists.length} artists`);

    res.json(tasteProfile);
  } catch (error) {
    console.error('Build taste profile error:', error);
    res.status(500).json({ error: 'Failed to build taste profile' });
  }
});

/**
 * GET /api/spotify/taste-profile
 * Return stored taste profile for the current user
 */
router.get('/taste-profile', async (req, res) => {
  try {
    const result = await query(
      'SELECT taste_profile, taste_profile_updated_at FROM oml_user_settings WHERE user_id = $1',
      [req.user.id]
    );

    if (!result.rows.length || !result.rows[0].taste_profile) {
      return res.json({ profile: null, message: 'No taste profile yet. Connect Spotify and build one.' });
    }

    let profile = result.rows[0].taste_profile;
    if (typeof profile === 'string') profile = JSON.parse(profile);

    res.json({
      profile,
      updated_at: result.rows[0].taste_profile_updated_at,
    });
  } catch (error) {
    console.error('Get taste profile error:', error);
    res.status(500).json({ error: 'Failed to get taste profile' });
  }
});

export default router;
