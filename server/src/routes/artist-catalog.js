import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// Helper: fetch image + genre from iTunes
async function fetchArtistImage(artistName) {
  try {
    const encoded = encodeURIComponent(artistName);
    const res = await fetch(`https://itunes.apple.com/search?term=${encoded}&entity=album&limit=1`);
    if (!res.ok) return null;
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      return data.results[0].artworkUrl100?.replace('100x100', '500x500') || null;
    }
    return null;
  } catch (error) {
    console.error('Error fetching iTunes image:', error);
    return null;
  }
}

// Helper: fetch genre info from iTunes (gathers from artist + albums for rich tags)
async function fetchArtistGenre(artistName) {
  try {
    const encoded = encodeURIComponent(artistName);
    const genres = new Set();
    let primaryGenre = null;

    // 1. Get artist primary genre
    try {
      const res = await fetch(`https://itunes.apple.com/search?term=${encoded}&entity=musicArtist&limit=1`);
      if (res.ok) {
        const data = await res.json();
        if (data.results?.[0]?.primaryGenreName) {
          primaryGenre = data.results[0].primaryGenreName;
          genres.add(primaryGenre.toLowerCase());
        }
      }
    } catch (e) { /* continue */ }

    // 2. Gather genre tags from albums (up to 10 for diversity)
    try {
      const albumRes = await fetch(`https://itunes.apple.com/search?term=${encoded}&entity=album&limit=10`);
      if (albumRes.ok) {
        const albumData = await albumRes.json();
        for (const album of (albumData.results || [])) {
          if (album.primaryGenreName) {
            genres.add(album.primaryGenreName.toLowerCase());
            if (!primaryGenre) primaryGenre = album.primaryGenreName;
          }
        }
      }
    } catch (e) { /* continue */ }

    // 3. Also gather from songs for even more tags
    try {
      const songRes = await fetch(`https://itunes.apple.com/search?term=${encoded}&entity=song&limit=10`);
      if (songRes.ok) {
        const songData = await songRes.json();
        for (const song of (songData.results || [])) {
          if (song.primaryGenreName) {
            genres.add(song.primaryGenreName.toLowerCase());
          }
        }
      }
    } catch (e) { /* continue */ }

    const tags = Array.from(genres);
    return { genre: primaryGenre, tags };
  } catch (error) {
    console.error('Error fetching iTunes genre:', error);
    return { genre: null, tags: [] };
  }
}

// Helper: fetch bio from Wikipedia
async function fetchWikipediaBio(artistName) {
  try {
    const encoded = encodeURIComponent(artistName);
    const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`);
    if (!res.ok) return { bio: null, url: null, image: null };

    const data = await res.json();

    // Wikipedia returns a redirect page if not found
    if (data.type === 'disambiguation') {
      return { bio: null, url: null, image: null };
    }

    const bio = data.extract || null;
    const url = data.content_urls?.desktop?.page || null;
    const image = data.thumbnail?.source || null;

    return { bio, url, image };
  } catch (error) {
    console.error('Error fetching Wikipedia:', error);
    return { bio: null, url: null, image: null };
  }
}

// Helper: generate slug
function generateSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .trim();
}

// ════════════════════════════════════════════════════════════════
// ROUTE ORDER: These routes must be in this order to avoid conflicts
// Routes with specific paths must come BEFORE generic /:id routes
// ════════════════════════════════════════════════════════════════

// ─── GET /api/artist-catalog/genres/list — List genre taxonomy ───
router.get('/genres', async (req, res) => {
  try {
    const topResult = await query(`
      SELECT
        id, name, slug, description, color, sort_order AS "sortOrder"
      FROM oml_genres
      WHERE parent_id IS NULL
      ORDER BY sort_order ASC, name ASC
    `);

    const genres = await Promise.all(
      topResult.rows.map(async (parent) => {
        const childResult = await query(`
          SELECT
            id, name, slug, description, color
          FROM oml_genres
          WHERE parent_id = $1
          ORDER BY name ASC
        `, [parent.id]);

        const countResult = await query(`
          SELECT COUNT(DISTINCT catalog_artist_id) as count
          FROM oml_artist_genres
          WHERE genre_id = $1
        `, [parent.id]);

        return {
          ...parent,
          children: childResult.rows,
          artistCount: parseInt(countResult.rows[0]?.count || 0),
        };
      })
    );

    res.json(genres);
  } catch (error) {
    console.error('Error fetching genres:', error);
    res.status(500).json({ error: 'Failed to fetch genres' });
  }
});

// ─── POST /api/artist-catalog/enrich/:id — Enrich single artist ───
router.post('/enrich/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const result = await query(
      `SELECT * FROM oml_catalog_artists WHERE id = $1`,
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const artist = result.rows[0];

    const { bio, url, image } = await fetchWikipediaBio(artist.name);

    let imageUrl = image || artist.image_url;
    if (!imageUrl) {
      imageUrl = await fetchArtistImage(artist.name);
    }

    const updateResult = await query(`
      UPDATE oml_catalog_artists
      SET
        bio = COALESCE($2, bio),
        bio_source = CASE WHEN $2 IS NOT NULL THEN 'wikipedia' ELSE bio_source END,
        wikipedia_url = COALESCE($3, wikipedia_url),
        image_url = COALESCE($4, image_url),
        enrichment_status = 'complete',
        last_enriched = NOW(),
        updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `, [id, bio, url, imageUrl]);

    res.json(updateResult.rows[0]);
  } catch (error) {
    console.error('Error enriching artist:', error);
    res.status(500).json({ error: 'Failed to enrich artist' });
  }
});

// ─── POST /api/artist-catalog/enrich-batch — Batch enrich ───
router.post('/enrich-batch', async (req, res) => {
  try {
    const { limit = 50 } = req.body;

    const result = await query(`
      SELECT id, name FROM oml_catalog_artists
      WHERE enrichment_status IN ('pending', 'partial')
      ORDER BY created_at ASC
      LIMIT $1
    `, [limit]);

    const artists = result.rows;
    let enriched = 0;

    for (const artist of artists) {
      try {
        await new Promise(resolve => setTimeout(resolve, 300));

        const { bio, url, image } = await fetchWikipediaBio(artist.name);
        let imageUrl = image;
        if (!imageUrl) {
          imageUrl = await fetchArtistImage(artist.name);
        }

        // Fetch genre from iTunes
        const { genre, tags } = await fetchArtistGenre(artist.name);

        await query(`
          UPDATE oml_catalog_artists
          SET
            bio = COALESCE($2, bio),
            bio_source = CASE WHEN $2 IS NOT NULL THEN 'wikipedia' ELSE bio_source END,
            wikipedia_url = COALESCE($3, wikipedia_url),
            image_url = COALESCE($4, image_url),
            primary_genre = COALESCE($5, primary_genre),
            genre_tags = CASE WHEN $6::jsonb != '[]'::jsonb THEN $6::jsonb ELSE genre_tags END,
            enrichment_status = 'complete',
            last_enriched = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `, [artist.id, bio, url, imageUrl, genre, JSON.stringify(tags)]);

        enriched++;
      } catch (error) {
        console.error(`Error enriching artist ${artist.id}:`, error);
      }
    }

    res.json({ enriched, total: artists.length });
  } catch (error) {
    console.error('Error batch enriching:', error);
    res.status(500).json({ error: 'Failed to batch enrich' });
  }
});

// ─── POST /api/artist-catalog/enrich-genres — Add genre data to all artists ───
router.post('/enrich-genres', async (req, res) => {
  try {
    const { limit = 50 } = req.body;

    const { force } = req.body;
    const result = await query(`
      SELECT id, name FROM oml_catalog_artists
      ${force ? '' : "WHERE primary_genre IS NULL OR genre_tags = '[]'::jsonb OR jsonb_array_length(genre_tags) < 2"}
      ORDER BY name ASC
      LIMIT $1
    `, [limit]);

    const artists = result.rows;
    let enriched = 0;

    for (const artist of artists) {
      try {
        await new Promise(resolve => setTimeout(resolve, 300));
        const { genre, tags } = await fetchArtistGenre(artist.name);

        if (genre || tags.length > 0) {
          await query(`
            UPDATE oml_catalog_artists
            SET
              primary_genre = COALESCE($2, primary_genre),
              genre_tags = CASE WHEN $3::jsonb != '[]'::jsonb THEN $3::jsonb ELSE genre_tags END,
              updated_at = NOW()
            WHERE id = $1
          `, [artist.id, genre, JSON.stringify(tags)]);
          enriched++;
        }
      } catch (error) {
        console.error(`Error enriching genre for ${artist.name}:`, error);
      }
    }

    res.json({ enriched, total: artists.length });
  } catch (error) {
    console.error('Error enriching genres:', error);
    res.status(500).json({ error: 'Failed to enrich genres' });
  }
});

// ─── POST /api/artist-catalog/seed-from-events — Create catalog from events ───
router.post('/seed-from-events', async (req, res) => {
  try {
    const eventsResult = await query(`
      SELECT DISTINCT artist_name FROM oml_events WHERE artist_name IS NOT NULL
      ORDER BY artist_name ASC
    `);

    let created = 0;
    let linked = 0;

    for (const row of eventsResult.rows) {
      const artistName = row.artist_name;
      if (!artistName) continue;

      let catalogResult = await query(
        `SELECT id FROM oml_catalog_artists WHERE name = $1`,
        [artistName]
      );

      let catalogId;
      if (catalogResult.rows.length === 0) {
        const slug = generateSlug(artistName);
        const imageUrl = await fetchArtistImage(artistName);

        const insertResult = await query(`
          INSERT INTO oml_catalog_artists (name, slug, image_url, enrichment_status)
          VALUES ($1, $2, $3, 'partial')
          RETURNING id
        `, [artistName, slug, imageUrl]);

        catalogId = insertResult.rows[0].id;
        created++;
      } else {
        catalogId = catalogResult.rows[0].id;
      }

      const linkResult = await query(`
        UPDATE oml_events
        SET catalog_artist_id = $1
        WHERE artist_name = $2 AND catalog_artist_id IS NULL
      `, [catalogId, artistName]);

      linked += linkResult.rowCount || 0;
    }

    res.json({ created, linked });
  } catch (error) {
    console.error('Error seeding from events:', error);
    res.status(500).json({ error: 'Failed to seed from events' });
  }
});

// ─── POST /api/artist-catalog/crawl-itunes — Discover artists from iTunes (admin only) ───
// Crawls iTunes Search API by genre + letter prefixes to discover artists
// Call per-genre to stay within serverless timeout: POST /crawl-itunes { genre: "rock" }
// Or crawl all genres in sequence: POST /crawl-itunes { genre: "all" }
router.post('/crawl-itunes', async (req, res) => {
  try {
    // Admin check
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { genre = 'all', letters = null, limit_per_search = 50 } = req.body;

    // iTunes genre IDs mapped to our genre taxonomy
    const itunesGenres = {
      'rock': [21, 'Rock'],
      'pop': [14, 'Pop'],
      'hip-hop': [18, 'Hip-Hop/Rap'],
      'country': [6, 'Country'],
      'electronic': [7, 'Electronic'],
      'r&b': [15, 'R&B/Soul'],
      'jazz': [11, 'Jazz'],
      'classical': [5, 'Classical'],
      'metal': [1153, 'Metal'],
      'folk': [1030, 'Singer/Songwriter'],
      'latin': [12, 'Latin'],
      'reggae': [24, 'Reggae'],
      'blues': [2, 'Blues'],
      'world': [19, 'World'],
      'christian': [22, 'Christian & Gospel'],
      'alternative': [20, 'Alternative'],
      'indie': [50000064, 'Indie'],
      'punk': [1071, 'Punk'],
      'soul': [15, 'Soul'],
      'funk': [1207, 'Funk'],
    };

    // Which genres to crawl — 'any' means no genre filter (broader search)
    const genresToCrawl = genre === 'all'
      ? Object.keys(itunesGenres)
      : genre === 'any'
      ? ['any']
      : [genre.toLowerCase()];

    // Letter prefixes for diverse search results
    const searchLetters = letters
      ? letters.split(',').map(l => l.trim())
      : 'A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z'.split(',');

    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));
    let totalDiscovered = 0;
    let totalCreated = 0;
    let totalSkipped = 0;
    const errors = [];
    const genreResults = {};

    for (const g of genresToCrawl) {
      const isAny = g === 'any';
      const genreInfo = isAny ? [null, null] : itunesGenres[g];
      if (!genreInfo && !isAny) {
        errors.push(`Unknown genre: ${g}`);
        continue;
      }

      const [genreId, genreName] = genreInfo;
      let genreCreated = 0;
      let genreSkipped = 0;
      const discoveredNames = new Set();

      for (const letter of searchLetters) {
        try {
          // Search iTunes for artists starting with this letter (optionally filtered by genre)
          const genreParam = genreId ? `&genreId=${genreId}` : '';
          const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(letter)}&entity=musicArtist${genreParam}&limit=${limit_per_search}`;
          const itunesRes = await fetch(searchUrl);

          if (!itunesRes.ok) {
            errors.push(`iTunes ${itunesRes.status} for genre=${g} letter=${letter}`);
            await delay(1000);
            continue;
          }

          const data = await itunesRes.json();
          const artists = data.results || [];

          for (const artist of artists) {
            const name = artist.artistName?.trim();
            if (!name || name.length < 2 || discoveredNames.has(name.toLowerCase())) continue;
            discoveredNames.add(name.toLowerCase());
            totalDiscovered++;

            // Check if already in catalog
            const existing = await query(
              'SELECT id FROM oml_catalog_artists WHERE LOWER(name) = LOWER($1)',
              [name]
            );

            if (existing.rows.length > 0) {
              genreSkipped++;
              totalSkipped++;
              continue;
            }

            // Insert new artist
            const slug = generateSlug(name);
            const primaryGenre = artist.primaryGenreName || genreName;

            await query(`
              INSERT INTO oml_catalog_artists (name, slug, primary_genre, enrichment_status, created_at)
              VALUES ($1, $2, $3, 'pending', NOW())
              ON CONFLICT DO NOTHING
            `, [name, slug, primaryGenre]);

            genreCreated++;
            totalCreated++;
          }

          // Rate limit: 200ms between searches
          await delay(200);
        } catch (err) {
          errors.push(`Error crawling genre=${g} letter=${letter}: ${err.message}`);
        }
      }

      genreResults[g] = { discovered: discoveredNames.size, created: genreCreated, skipped: genreSkipped };
    }

    res.json({
      total_discovered: totalDiscovered,
      total_created: totalCreated,
      total_skipped: totalSkipped,
      genres: genreResults,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (error) {
    console.error('Error in iTunes crawl:', error);
    res.status(500).json({ error: 'Failed to crawl iTunes', detail: error.message });
  }
});

// ─── POST /api/artist-catalog/enrich-pending — Batch enrich pending artists ───
// Enriches artists that were crawled but not yet enriched (bio, image, genre tags)
// Processes in batches to stay within serverless timeout
router.post('/enrich-pending', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { batch_size = 20 } = req.body;
    const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

    // Get pending artists
    const pending = await query(`
      SELECT id, name FROM oml_catalog_artists
      WHERE enrichment_status = 'pending'
      ORDER BY created_at ASC
      LIMIT $1
    `, [batch_size]);

    let enriched = 0;
    let failed = 0;
    const results = [];

    for (const artist of pending.rows) {
      try {
        // Fetch Wikipedia bio
        const { bio, url, image } = await fetchWikipediaBio(artist.name);

        // Fetch iTunes image if Wikipedia didn't have one
        let imageUrl = image;
        if (!imageUrl) {
          imageUrl = await fetchArtistImage(artist.name);
        }

        // Fetch genre tags
        const { genre, tags } = await fetchArtistGenre(artist.name);

        await query(`
          UPDATE oml_catalog_artists
          SET
            bio = COALESCE($2, bio),
            bio_source = CASE WHEN $2 IS NOT NULL THEN 'wikipedia' ELSE bio_source END,
            wikipedia_url = COALESCE($3, wikipedia_url),
            image_url = COALESCE($4, image_url),
            primary_genre = COALESCE($5, primary_genre),
            genre_tags = CASE WHEN $6::jsonb != '[]'::jsonb THEN $6::jsonb ELSE genre_tags END,
            enrichment_status = 'complete',
            last_enriched = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `, [artist.id, bio, url, imageUrl, genre, JSON.stringify(tags)]);

        enriched++;
        results.push({ id: artist.id, name: artist.name, status: 'enriched', hasBio: !!bio, hasImage: !!imageUrl, tags: tags.length });

        // Rate limit
        await delay(300);
      } catch (err) {
        failed++;
        results.push({ id: artist.id, name: artist.name, status: 'failed', error: err.message });

        // Mark as failed so we don't retry endlessly
        await query(
          `UPDATE oml_catalog_artists SET enrichment_status = 'failed' WHERE id = $1`,
          [artist.id]
        );
      }
    }

    // Count remaining
    const remaining = await query(
      `SELECT COUNT(*) as count FROM oml_catalog_artists WHERE enrichment_status = 'pending'`
    );

    res.json({
      enriched,
      failed,
      remaining: parseInt(remaining.rows[0].count),
      results,
    });
  } catch (error) {
    console.error('Error enriching pending:', error);
    res.status(500).json({ error: 'Failed to enrich pending artists', detail: error.message });
  }
});

// ─── GET /api/artist-catalog/crawl-status — Check crawl/enrich progress ───
router.get('/crawl-status', async (req, res) => {
  try {
    const stats = await query(`
      SELECT
        enrichment_status,
        COUNT(*) as count
      FROM oml_catalog_artists
      GROUP BY enrichment_status
      ORDER BY enrichment_status
    `);

    const total = await query('SELECT COUNT(*) as count FROM oml_catalog_artists');
    const withBio = await query('SELECT COUNT(*) as count FROM oml_catalog_artists WHERE bio IS NOT NULL');
    const withImage = await query('SELECT COUNT(*) as count FROM oml_catalog_artists WHERE image_url IS NOT NULL');
    const withTags = await query("SELECT COUNT(*) as count FROM oml_catalog_artists WHERE genre_tags IS NOT NULL AND jsonb_array_length(genre_tags) > 0");

    res.json({
      total: parseInt(total.rows[0].count),
      by_status: Object.fromEntries(stats.rows.map(r => [r.enrichment_status, parseInt(r.count)])),
      with_bio: parseInt(withBio.rows[0].count),
      with_image: parseInt(withImage.rows[0].count),
      with_tags: parseInt(withTags.rows[0].count),
    });
  } catch (error) {
    console.error('Error getting crawl status:', error);
    res.status(500).json({ error: 'Failed to get crawl status' });
  }
});

// ─── POST /api/artist-catalog/submit — Community artist submission with verification ───
// Any logged-in user can submit an artist. System auto-verifies via iTunes + Wikipedia.
// If verification fails, submission goes to admin review queue.
router.post('/submit', async (req, res) => {
  try {
    const { name, reason } = req.body;

    if (!name || name.trim().length < 2) {
      return res.status(400).json({ error: 'Artist name is required (min 2 characters)' });
    }

    const cleanName = name.trim();

    // Check if already in catalog
    const existing = await query(
      'SELECT id, name, enrichment_status FROM oml_catalog_artists WHERE LOWER(name) = LOWER($1)',
      [cleanName]
    );

    if (existing.rows.length > 0) {
      return res.json({
        status: 'already_exists',
        artist: existing.rows[0],
        message: `${existing.rows[0].name} is already in the Catalog of Authority.`,
      });
    }

    // Auto-verification: check iTunes and Wikipedia
    let verificationScore = 0;
    let verificationNotes = [];
    let imageUrl = null;
    let bio = null;
    let wikipediaUrl = null;
    let primaryGenre = null;
    let genreTags = [];

    // Check 1: iTunes presence (has music released)
    try {
      const itunesRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(cleanName)}&entity=musicArtist&limit=5`
      );
      if (itunesRes.ok) {
        const itunesData = await itunesRes.json();
        const exactMatch = (itunesData.results || []).find(
          r => r.artistName?.toLowerCase() === cleanName.toLowerCase()
        );
        if (exactMatch) {
          verificationScore += 40;
          verificationNotes.push('Found on iTunes');
          primaryGenre = exactMatch.primaryGenreName || null;
        } else if (itunesData.results?.length > 0) {
          // Partial match — similar name exists
          verificationScore += 15;
          verificationNotes.push('Similar name found on iTunes');
        }
      }
    } catch (e) { /* iTunes check failed, continue */ }

    // Check 2: Wikipedia presence (notable enough for an article)
    try {
      const wikiResult = await fetchWikipediaBio(cleanName);
      if (wikiResult.bio) {
        verificationScore += 40;
        verificationNotes.push('Has Wikipedia article');
        bio = wikiResult.bio;
        wikipediaUrl = wikiResult.url;
        imageUrl = wikiResult.image;
      }
    } catch (e) { /* Wikipedia check failed, continue */ }

    // Check 3: iTunes image
    if (!imageUrl) {
      try {
        imageUrl = await fetchArtistImage(cleanName);
        if (imageUrl) {
          verificationScore += 10;
          verificationNotes.push('Has album artwork');
        }
      } catch (e) { /* Image check failed */ }
    }

    // Check 4: Genre tags
    try {
      const genreResult = await fetchArtistGenre(cleanName);
      if (genreResult.genre) primaryGenre = primaryGenre || genreResult.genre;
      genreTags = genreResult.tags || [];
      if (genreTags.length > 0) {
        verificationScore += 10;
        verificationNotes.push(`${genreTags.length} genre tags found`);
      }
    } catch (e) { /* Genre check failed */ }

    // Determine verification status
    // 50+ = auto-verified (found on iTunes OR Wikipedia)
    // 15-49 = needs review (partial evidence)
    // 0-14 = flagged (no evidence found)
    let verificationStatus;
    if (verificationScore >= 50) {
      verificationStatus = 'verified';
    } else if (verificationScore >= 15) {
      verificationStatus = 'review';
    } else {
      verificationStatus = 'flagged';
    }

    const slug = generateSlug(cleanName);
    const enrichmentStatus = verificationScore >= 50 ? 'complete' : 'pending';

    const insertResult = await query(`
      INSERT INTO oml_catalog_artists (
        name, slug, bio, bio_source, wikipedia_url, image_url,
        primary_genre, genre_tags, enrichment_status,
        submitted_by, submission_reason, verification_status, verification_score,
        verification_notes, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8::jsonb, $9,
        $10, $11, $12, $13,
        $14, NOW(), NOW()
      )
      RETURNING id, name, verification_status, verification_score
    `, [
      cleanName, slug, bio, bio ? 'wikipedia' : null, wikipediaUrl, imageUrl,
      primaryGenre, JSON.stringify(genreTags), enrichmentStatus,
      req.user?.id || null, reason || null, verificationStatus, verificationScore,
      JSON.stringify(verificationNotes),
    ]);

    const newArtist = insertResult.rows[0];

    const messages = {
      verified: `${cleanName} has been verified and added to the Catalog of Authority!`,
      review: `${cleanName} has been submitted and is pending admin review. We found some evidence but want to double-check.`,
      flagged: `${cleanName} has been submitted but couldn't be verified automatically. An admin will review it.`,
    };

    res.json({
      status: verificationStatus,
      artist: newArtist,
      verification: {
        score: verificationScore,
        notes: verificationNotes,
      },
      message: messages[verificationStatus],
    });
  } catch (error) {
    console.error('Error submitting artist:', error);
    res.status(500).json({ error: 'Failed to submit artist', detail: error.message });
  }
});

// ─── GET /api/artist-catalog/review-queue — Admin review queue for submissions ───
router.get('/review-queue', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const result = await query(`
      SELECT
        ca.id, ca.name, ca.slug, ca.image_url, ca.primary_genre,
        ca.verification_status, ca.verification_score, ca.verification_notes,
        ca.submitted_by, ca.submission_reason, ca.created_at,
        u.username as submitted_by_name
      FROM oml_catalog_artists ca
      LEFT JOIN oml_users u ON u.id = ca.submitted_by
      WHERE ca.verification_status IN ('review', 'flagged')
      ORDER BY ca.created_at DESC
    `);

    res.json({ queue: result.rows, count: result.rows.length });
  } catch (error) {
    console.error('Error fetching review queue:', error);
    res.status(500).json({ error: 'Failed to fetch review queue' });
  }
});

// ─── POST /api/artist-catalog/review/:id — Admin approve/reject submission ───
router.post('/review/:id', async (req, res) => {
  try {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { id } = req.params;
    const { action } = req.body; // 'approve' or 'reject'

    if (!['approve', 'reject'].includes(action)) {
      return res.status(400).json({ error: 'Action must be "approve" or "reject"' });
    }

    if (action === 'approve') {
      // Approve and enrich
      const artist = await query('SELECT * FROM oml_catalog_artists WHERE id = $1', [id]);
      if (artist.rows.length === 0) return res.status(404).json({ error: 'Artist not found' });

      const a = artist.rows[0];

      // If not already enriched, do it now
      if (a.enrichment_status !== 'complete') {
        const { bio, url, image } = await fetchWikipediaBio(a.name);
        let imageUrl = image || a.image_url;
        if (!imageUrl) imageUrl = await fetchArtistImage(a.name);
        const { genre, tags } = await fetchArtistGenre(a.name);

        await query(`
          UPDATE oml_catalog_artists SET
            bio = COALESCE($2, bio),
            wikipedia_url = COALESCE($3, wikipedia_url),
            image_url = COALESCE($4, image_url),
            primary_genre = COALESCE($5, primary_genre),
            genre_tags = CASE WHEN $6::jsonb != '[]'::jsonb THEN $6::jsonb ELSE genre_tags END,
            enrichment_status = 'complete',
            verification_status = 'verified',
            last_enriched = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `, [id, bio, url, imageUrl, genre, JSON.stringify(tags)]);
      } else {
        await query(
          `UPDATE oml_catalog_artists SET verification_status = 'verified', updated_at = NOW() WHERE id = $1`,
          [id]
        );
      }

      res.json({ status: 'approved', message: 'Artist approved and added to the Catalog of Authority.' });
    } else {
      // Reject — remove from catalog
      await query('DELETE FROM oml_catalog_artists WHERE id = $1', [id]);
      res.json({ status: 'rejected', message: 'Submission rejected and removed.' });
    }
  } catch (error) {
    console.error('Error reviewing submission:', error);
    res.status(500).json({ error: 'Failed to review submission' });
  }
});

// ─── POST /api/artist-catalog/sounddna — AI Discovery Engine ───
router.post('/sounddna', async (req, res) => {
  try {
    const { artists, limit = 10 } = req.body;

    if (!artists || !Array.isArray(artists) || artists.length === 0) {
      return res.status(400).json({ error: 'artists array is required' });
    }

    const inputArtists = artists.slice(0, 10);

    const inputResult = await query(`
      SELECT id, name, genre_tags FROM oml_catalog_artists
      WHERE name = ANY($1::text[])
    `, [inputArtists]);

    if (inputResult.rows.length === 0) {
      return res.json({ recommendations: [] });
    }

    const inputIds = inputResult.rows.map(a => a.id);
    const allGenreTags = new Set();

    for (const artist of inputResult.rows) {
      if (artist.genre_tags && Array.isArray(artist.genre_tags)) {
        artist.genre_tags.forEach(tag => allGenreTags.add(tag));
      }
    }

    const candidatesResult = await query(`
      SELECT
        ca.id, ca.name, ca.image_url,
        ca.genre_tags,
        ca.primary_genre,
        ca.collector_count
      FROM oml_catalog_artists ca
      WHERE ca.id != ALL($1::int[])
    `, [inputIds]);

    const scored = [];

    for (const candidate of candidatesResult.rows) {
      if (!candidate.genre_tags) continue;

      const shared = candidate.genre_tags.filter(tag =>
        allGenreTags.has(tag)
      );

      if (shared.length < 2) continue;

      const simResult = await query(`
        SELECT AVG(similarity_score) as avg_score FROM oml_similar_artists
        WHERE artist_id = ANY($1::int[]) AND similar_artist_id = $2
      `, [inputIds, candidate.id]);

      const simScore = simResult.rows[0]?.avg_score || 0;

      let score = (shared.length * 2) + simScore;
      if (candidate.collector_count > 10) {
        score += 0.5;
      }

      scored.push({
        ...candidate,
        shared_tags: shared,
        score,
        reason: `Shares your love of ${shared.slice(0, 2).join(', ')}`,
      });
    }

    const recommendations = scored
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ score, ...rest }) => rest);

    res.json({ recommendations, shared_tags: Array.from(allGenreTags) });
  } catch (error) {
    console.error('Error in SoundDNA:', error);
    res.status(500).json({ error: 'Failed to generate recommendations' });
  }
});

// ─── GET /api/artist-catalog/sounddna/quick/:artistId — Quick recommendations ───
router.get('/sounddna/quick/:artistId', async (req, res) => {
  try {
    const { artistId } = req.params;

    const artistResult = await query(
      `SELECT id, name, genre_tags FROM oml_catalog_artists WHERE id = $1`,
      [artistId]
    );

    if (artistResult.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    const artist = artistResult.rows[0];
    const genreTags = artist.genre_tags || [];

    const similarResult = await query(`
      SELECT
        sa.id, sa.name, sa.image_url,
        sa.primary_genre,
        sa.genre_tags,
        s.similarity_score
      FROM oml_similar_artists s
      JOIN oml_catalog_artists sa ON sa.id = s.similar_artist_id
      WHERE s.artist_id = $1
      ORDER BY s.similarity_score DESC
      LIMIT 8
    `, [artistId]);

    const recommendations = similarResult.rows.map(rec => {
      const shared = (rec.genre_tags || []).filter(tag => genreTags.includes(tag));
      return {
        ...rec,
        shared_tags: shared,
        reason: shared.length > 0
          ? `Shares your love of ${shared.slice(0, 2).join(', ')}`
          : 'Similar artist',
      };
    });

    res.json(recommendations);
  } catch (error) {
    console.error('Error fetching quick recommendations:', error);
    res.status(500).json({ error: 'Failed to fetch recommendations' });
  }
});

// ═══════════════════════════════════════════════════════════════════
// SCOUTLIGHT: Venue-focused artist discovery
// ═══════════════════════════════════════════════════════════════════

// ─── POST /api/artist-catalog/scoutlight — Main ScoutLight engine ───
router.post('/scoutlight', async (req, res) => {
  try {
    const {
      venue_id,
      genre_focus = null,
      capacity_match = true,
      emerging_only = true,
      limit = 10,
    } = req.body;

    if (!venue_id) {
      return res.status(400).json({ error: 'venue_id is required' });
    }

    // 1. Fetch venue details
    const venueResult = await query(
      'SELECT id, name, capacity, venue_type, city, state FROM oml_venues WHERE id = $1',
      [venue_id]
    );

    if (venueResult.rows.length === 0) {
      return res.status(404).json({ error: 'Venue not found' });
    }

    const venue = venueResult.rows[0];

    // 2. Find all past events at this venue and collect genres
    const eventsResult = await query(`
      SELECT DISTINCT ON (ca.id)
        ca.id, ca.name, ca.primary_genre, ca.genre_tags,
        ca.collector_count, ca.image_url, ca.bio,
        e.event_date
      FROM oml_events e
      JOIN oml_catalog_artists ca ON ca.id = e.catalog_artist_id
      WHERE e.venue_id = $1
        AND ca.genre_tags IS NOT NULL
      ORDER BY ca.id, e.event_date DESC
    `, [venue_id]);

    // Collect venue DNA: genre tags from historical artists
    const venueDnaMap = new Map(); // genre -> count
    const historicalArtistIds = new Set();

    for (const event of eventsResult.rows) {
      historicalArtistIds.add(event.id);
      if (event.genre_tags && Array.isArray(event.genre_tags)) {
        for (const tag of event.genre_tags) {
          venueDnaMap.set(tag, (venueDnaMap.get(tag) || 0) + 1);
        }
      }
    }

    const venueDna = Array.from(venueDnaMap.keys());

    // 3. Query candidates: artists matching venue DNA
    if (venueDna.length === 0) {
      return res.json({
        venue: {
          id: venue.id,
          name: venue.name,
          capacity: venue.capacity,
          city: venue.city,
        },
        venue_dna: [],
        recommendations: [],
      });
    }

    // Build query for matching artists
    const excludeIds = Array.from(historicalArtistIds);
    let sql = `
      SELECT
        ca.id, ca.name, ca.image_url, ca.primary_genre,
        ca.genre_tags, ca.collector_count, ca.bio,
        ca.origin_city, ca.origin_country
      FROM oml_catalog_artists ca
      WHERE
        ca.genre_tags IS NOT NULL
        AND jsonb_array_length(ca.genre_tags) > 0
    `;
    const params = [];

    // Exclude artists already booked at this venue
    if (excludeIds.length > 0) {
      params.push(excludeIds);
      sql += ` AND ca.id != ALL($${params.length}::int[])`;
    }

    // Filter by venue DNA overlap using genre_tags text matching
    params.push(venueDna);
    sql += ` AND EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(ca.genre_tags) AS t(tag)
      WHERE t.tag = ANY($${params.length}::text[])
    )`;

    // Apply capacity matching (skip if emerging_only is set — it takes precedence)
    if (capacity_match && !emerging_only) {
      const capacityTier = venue.capacity < 500 ? 'small'
        : venue.capacity < 2000 ? 'mid'
        : 'large';

      if (capacityTier === 'small') {
        // Small venues: prefer indie/emerging artists
        params.push(30);
        sql += ` AND (ca.collector_count < $${params.length} OR ca.collector_count IS NULL)`;
      } else if (capacityTier === 'mid') {
        // Mid-tier: mix of emerging and established — no strict filter
      }
      // Large venues: no strict filter either, let scoring handle it
    }

    // Apply emerging filter
    if (emerging_only) {
      params.push(20);
      sql += ` AND (ca.collector_count < $${params.length} OR ca.collector_count IS NULL)`;
    }

    // Optional genre focus override
    if (genre_focus) {
      params.push(genre_focus);
      sql += ` AND (ca.genre_tags::text ILIKE '%' || $${params.length} || '%')`;
    }

    const candidatesResult = await query(sql, params);

    // 4. Score candidates
    const scored = [];

    for (const candidate of candidatesResult.rows) {
      const sharedGenres = (candidate.genre_tags || [])
        .filter(tag => venueDna.includes(tag));

      if (sharedGenres.length === 0) continue;

      // Scoring: shared genres × 2 + emerging bonus + location bonus
      let fitScore = (sharedGenres.length * 2);
      const isEmerging = !candidate.collector_count || candidate.collector_count < 20;

      if (isEmerging) fitScore += 2;
      if (candidate.origin_city === venue.city) fitScore += 1;

      scored.push({
        id: candidate.id,
        name: candidate.name,
        image_url: candidate.image_url,
        primary_genre: candidate.primary_genre,
        genre_tags: candidate.genre_tags,
        collector_count: candidate.collector_count,
        bio: candidate.bio,
        is_emerging: isEmerging,
        match_reasons: [
          `Matches your ${sharedGenres.slice(0, 2).join(' + ')} profile`,
          ...(isEmerging ? ['Emerging artist'] : []),
          ...(candidate.origin_city === venue.city ? ['Based in your region'] : []),
        ],
        fit_score: fitScore,
      });
    }

    // 5. Sort by fit score and return top N
    const recommendations = scored
      .sort((a, b) => b.fit_score - a.fit_score)
      .slice(0, parseInt(limit));

    res.json({
      venue: {
        id: venue.id,
        name: venue.name,
        capacity: venue.capacity,
        city: venue.city,
      },
      venue_dna: venueDna,
      recommendations,
    });
  } catch (error) {
    console.error('Error in ScoutLight:', error);
    res.status(500).json({ error: 'Failed to run ScoutLight', detail: error.message });
  }
});

// ─── GET /api/artist-catalog/scoutlight/trending — Trending/rising artists ───
router.get('/scoutlight/trending', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        id, name, image_url, primary_genre, genre_tags,
        collector_count, bio, enrichment_status
      FROM oml_catalog_artists
      WHERE enrichment_status = 'complete'
      ORDER BY created_at DESC
      LIMIT 20
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching trending artists:', error);
    res.status(500).json({ error: 'Failed to fetch trending artists' });
  }
});

// ─── GET /api/artist-catalog/scoutlight/genres/:venueId — Venue DNA breakdown ───
router.get('/scoutlight/genres/:venueId', async (req, res) => {
  try {
    const { venueId } = req.params;

    const result = await query(`
      SELECT
        ca.genre_tags,
        COUNT(e.id) as event_count
      FROM oml_events e
      LEFT JOIN oml_catalog_artists ca ON ca.id = e.catalog_artist_id
      WHERE e.venue_id = $1 AND ca.id IS NOT NULL
      GROUP BY ca.genre_tags
    `, [venueId]);

    // Flatten genre tags and count occurrences
    const genreMap = new Map();

    for (const row of result.rows) {
      if (row.genre_tags && Array.isArray(row.genre_tags)) {
        for (const genre of row.genre_tags) {
          genreMap.set(genre, (genreMap.get(genre) || 0) + (row.event_count || 1));
        }
      }
    }

    // Sort by frequency
    const breakdown = Array.from(genreMap.entries())
      .map(([genre, count]) => ({ genre, count }))
      .sort((a, b) => b.count - a.count);

    res.json(breakdown);
  } catch (error) {
    console.error('Error fetching venue DNA:', error);
    res.status(500).json({ error: 'Failed to fetch venue DNA' });
  }
});

// ─── GET /api/artist-catalog — Browse all artists with filtering ───
router.get('/', async (req, res) => {
  try {
    const {
      search, genre, tag, letter, limit = 50, offset = 0, sort = 'name'
    } = req.query;

    let sql = `
      SELECT
        ca.id, ca.name, ca.slug, ca.image_url,
        ca.bio, ca.primary_genre, ca.secondary_genre,
        ca.genre_tags, ca.origin_city, ca.origin_country, ca.years_active,
        ca.collector_count, ca.story_count, ca.concert_count,
        ca.avg_rating, ca.enrichment_status,
        ca.created_at, ca.updated_at
      FROM oml_catalog_artists ca
      WHERE 1=1
    `;
    const params = [];

    if (search) {
      params.push(`%${search}%`);
      sql += ` AND (ca.name ILIKE $${params.length} OR ca.bio ILIKE $${params.length})`;
    }

    if (genre) {
      params.push(genre);
      sql += ` AND (ca.primary_genre ILIKE $${params.length} OR ca.secondary_genre ILIKE $${params.length})`;
    }

    if (tag) {
      params.push(`%${tag}%`);
      sql += ` AND ca.genre_tags::text ILIKE $${params.length}`;
    }

    if (letter) {
      params.push(`${letter}%`);
      sql += ` AND ca.name ILIKE $${params.length}`;
    }

    if (sort === 'popular') {
      // Rank artists with rich content first, then by collector engagement
      sql += ` ORDER BY
        CASE WHEN ca.image_url IS NOT NULL AND ca.bio IS NOT NULL THEN 0
             WHEN ca.image_url IS NOT NULL OR ca.bio IS NOT NULL THEN 1
             ELSE 2 END ASC,
        ca.collector_count DESC,
        ca.name ASC`;
    } else if (sort === 'recent' || sort === 'recently-added') {
      sql += ` ORDER BY ca.created_at DESC`;
    } else {
      sql += ` ORDER BY ca.name ASC`;
    }

    params.push(parseInt(limit));
    sql += ` LIMIT $${params.length}`;
    params.push(parseInt(offset));
    sql += ` OFFSET $${params.length}`;

    const result = await query(sql, params);

    res.json({ data: result.rows });
  } catch (error) {
    console.error('Error browsing artist catalog:', error);
    res.status(500).json({ error: 'Failed to browse catalog' });
  }
});

// ─── GET /api/artist-catalog/:idOrSlug — Get full artist profile ───
router.get('/:idOrSlug', async (req, res) => {
  try {
    const { idOrSlug } = req.params;
    const numericId = parseInt(idOrSlug);
    let result;

    if (!isNaN(numericId)) {
      result = await query(
        `SELECT * FROM oml_catalog_artists WHERE id = $1`,
        [numericId]
      );
    }

    if (!result || result.rows.length === 0) {
      result = await query(
        `SELECT * FROM oml_catalog_artists WHERE slug = $1`,
        [idOrSlug]
      );
    }

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Artist not found' });
    }

    let artist = result.rows[0];

    // ─── Auto-enrich on view: if artist is missing bio or image, fetch on demand ───
    const needsEnrich = !artist.bio || !artist.image_url;
    if (needsEnrich) {
      try {
        // Fetch Wikipedia bio + image
        const wikiData = await fetchWikipediaBio(artist.name);

        // Fetch iTunes image as fallback
        let imageUrl = wikiData.image || artist.image_url;
        if (!imageUrl) {
          imageUrl = await fetchArtistImage(artist.name);
        }

        // Fetch genre data if missing
        let genreData = { genre: artist.primary_genre, tags: [] };
        if (!artist.primary_genre) {
          genreData = await fetchArtistGenre(artist.name);
        }

        // Update the database
        const updatedRes = await query(`
          UPDATE oml_catalog_artists
          SET
            bio = COALESCE($2, bio),
            bio_source = CASE WHEN $2 IS NOT NULL AND bio IS NULL THEN 'wikipedia' ELSE bio_source END,
            wikipedia_url = COALESCE($3, wikipedia_url),
            image_url = COALESCE($4, image_url),
            primary_genre = COALESCE($5, primary_genre),
            genre_tags = CASE WHEN genre_tags = '[]'::jsonb AND $6::jsonb != '[]'::jsonb THEN $6::jsonb ELSE genre_tags END,
            enrichment_status = 'complete',
            last_enriched = NOW(),
            updated_at = NOW()
          WHERE id = $1
          RETURNING *
        `, [
          artist.id,
          wikiData.bio,
          wikiData.url,
          imageUrl,
          genreData.genre || artist.primary_genre,
          JSON.stringify(genreData.tags || []),
        ]);

        if (updatedRes.rows.length > 0) {
          artist = updatedRes.rows[0];
        }
      } catch (enrichErr) {
        console.error('Auto-enrich failed (non-blocking):', enrichErr.message);
        // Continue with what we have — don't block the response
      }
    }

    // Fetch iTunes discography (top albums) for rich display
    let discography = [];
    try {
      const itunesRes = await fetch(
        `https://itunes.apple.com/search?term=${encodeURIComponent(artist.name)}&entity=album&limit=12&sort=recent`
      );
      if (itunesRes.ok) {
        const itunesData = await itunesRes.json();
        discography = (itunesData.results || [])
          .filter(a => a.collectionType === 'Album' && a.artistName?.toLowerCase() === artist.name?.toLowerCase())
          .map(a => ({
            name: a.collectionName,
            artwork: a.artworkUrl100?.replace('100x100', '600x600'),
            year: a.releaseDate ? new Date(a.releaseDate).getFullYear() : null,
            genre: a.primaryGenreName,
            track_count: a.trackCount,
            itunes_url: a.collectionViewUrl,
          }));
      }
    } catch (discErr) {
      // Non-blocking
    }

    const genresResult = await query(`
      SELECT g.id, g.name, g.slug, ag.is_primary
      FROM oml_artist_genres ag
      JOIN oml_genres g ON g.id = ag.genre_id
      WHERE ag.catalog_artist_id = $1
      ORDER BY ag.is_primary DESC, g.name ASC
    `, [artist.id]);

    const similarResult = await query(`
      SELECT
        sa.id, sa.name, sa.image_url, sa.primary_genre,
        s.similarity_score, s.source
      FROM oml_similar_artists s
      JOIN oml_catalog_artists sa ON sa.id = s.similar_artist_id
      WHERE s.artist_id = $1
      ORDER BY s.similarity_score DESC
      LIMIT 10
    `, [artist.id]);

    const eventsResult = await query(`
      SELECT
        e.id, e.title, e.artist_name,
        e.event_date, e.start_time,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state
      FROM oml_events e
      LEFT JOIN oml_venues v ON v.id = e.venue_id
      WHERE (e.catalog_artist_id = $1 OR e.artist_name = $2)
        AND e.event_date >= CURRENT_DATE
      ORDER BY e.event_date ASC
      LIMIT 10
    `, [artist.id, artist.name]);

    const response = {
      ...artist,
      genres: genresResult.rows,
      similar_artists: similarResult.rows,
      upcoming_events: eventsResult.rows,
      discography,
    };

    res.json(response);
  } catch (error) {
    console.error('Error fetching artist profile:', error);
    res.status(500).json({ error: 'Failed to fetch artist profile' });
  }
});

export default router;
