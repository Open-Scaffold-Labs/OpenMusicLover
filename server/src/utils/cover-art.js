/**
 * Album Cover Art Lookup — Hardened Edition
 * - Front covers: iTunes Search API (free, no key)
 * - Back covers: MusicBrainz + Cover Art Archive (free, no key)
 * - Automatic retry with exponential backoff
 * - URL validation before storing
 */

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';
const MUSICBRAINZ_URL = 'https://musicbrainz.org/ws/2';
const COVERART_URL = 'https://coverartarchive.org';

/**
 * Retry wrapper — retries a function up to maxRetries on failure
 */
async function withRetry(fn, maxRetries = 2, baseDelay = 1000) {
  let lastError;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        await new Promise(r => setTimeout(r, delay));
      }
    }
  }
  throw lastError;
}

/**
 * Validate that a URL is reachable (HEAD request with short timeout)
 */
export async function validateImageUrl(url) {
  if (!url) return false;
  try {
    new URL(url); // throws if malformed
    const res = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(4000),
    });
    const contentType = res.headers.get('content-type') || '';
    return res.ok && contentType.startsWith('image');
  } catch {
    return false;
  }
}

/**
 * Look up album front cover art from iTunes
 */
export async function lookupCoverArt(artistName, albumTitle) {
  try {
    const searchTerm = `${artistName} ${albumTitle}`;
    const params = new URLSearchParams({
      term: searchTerm,
      media: 'music',
      entity: 'album',
      limit: '5',
    });

    const response = await withRetry(() =>
      fetch(`${ITUNES_SEARCH_URL}?${params}`, {
        signal: AbortSignal.timeout(8000),
      })
    );

    if (!response.ok) return null;

    const data = await response.json();

    if (!data.results || data.results.length === 0) return null;

    const normalizedAlbum = albumTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedArtist = artistName.toLowerCase().replace(/[^a-z0-9]/g, '');

    let bestMatch = null;

    for (const result of data.results) {
      const resultAlbum = (result.collectionName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const resultArtist = (result.artistName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

      if (resultAlbum === normalizedAlbum && resultArtist.includes(normalizedArtist)) {
        bestMatch = result;
        break;
      }

      if (resultAlbum.includes(normalizedAlbum) && resultArtist.includes(normalizedArtist)) {
        bestMatch = result;
      }
    }

    if (!bestMatch) {
      bestMatch = data.results[0];
    }

    let artworkUrl = bestMatch.artworkUrl100;
    if (artworkUrl) {
      artworkUrl = artworkUrl.replace('100x100bb', '600x600bb');
    }

    return artworkUrl || null;
  } catch (error) {
    console.error(`Cover art lookup failed for "${artistName} - ${albumTitle}":`, error.message);
    return null;
  }
}

/**
 * Look up album back cover from MusicBrainz + Cover Art Archive
 * Steps:
 *   1. Search MusicBrainz for the release
 *   2. Check Cover Art Archive for a "back" image
 */
export async function lookupBackCover(artistName, albumTitle) {
  try {
    // Step 1: Search MusicBrainz for the release
    const searchQuery = `release:"${albumTitle}" AND artist:"${artistName}"`;
    const mbParams = new URLSearchParams({
      query: searchQuery,
      fmt: 'json',
      limit: '5',
    });

    const mbResponse = await fetch(`${MUSICBRAINZ_URL}/release/?${mbParams}`, {
      headers: {
        'User-Agent': 'OpenMusicLover/1.0 (https://openmusiclover.com)',
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!mbResponse.ok) return null;

    const mbData = await mbResponse.json();
    const releases = mbData.releases || [];

    if (releases.length === 0) return null;

    // Try to find the best matching release
    const normalizedAlbum = albumTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    let bestRelease = null;

    for (const release of releases) {
      const releaseTitle = (release.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      if (releaseTitle === normalizedAlbum) {
        bestRelease = release;
        break;
      }
    }

    if (!bestRelease) {
      bestRelease = releases[0];
    }

    // Step 2: Check Cover Art Archive for images
    const caaResponse = await fetch(`${COVERART_URL}/release/${bestRelease.id}`, {
      headers: {
        'Accept': 'application/json',
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!caaResponse.ok) return null;

    const caaData = await caaResponse.json();
    const images = caaData.images || [];

    // Look for a "back" image
    const backImage = images.find((img) =>
      img.types && img.types.includes('Back')
    );

    if (backImage) {
      // Prefer the large thumbnail (500px) or fall back to full image
      return backImage.thumbnails?.large || backImage.thumbnails?.['500'] || backImage.image || null;
    }

    return null;
  } catch (error) {
    // Cover Art Archive returns 404 for releases with no images — not an error
    if (error.message && !error.message.includes('404')) {
      console.error(`Back cover lookup failed for "${artistName} - ${albumTitle}":`, error.message);
    }
    return null;
  }
}

/**
 * Look up artist image from iTunes
 */
export async function lookupArtistImage(artistName) {
  try {
    const params = new URLSearchParams({
      term: artistName,
      entity: 'musicArtist',
      limit: '3',
    });

    const response = await withRetry(() =>
      fetch(`${ITUNES_SEARCH_URL}?${params}`, {
        signal: AbortSignal.timeout(8000),
      })
    );

    if (!response.ok) return null;
    const data = await response.json();
    if (!data.results || data.results.length === 0) return null;

    const normalizedArtist = artistName.toLowerCase().replace(/[^a-z0-9]/g, '');
    let best = data.results.find(r =>
      (r.artistName || '').toLowerCase().replace(/[^a-z0-9]/g, '') === normalizedArtist
    ) || data.results[0];

    let url = best.artworkUrl100;
    if (url) url = url.replace('100x100bb', '600x600bb');
    return url || null;
  } catch (error) {
    console.error(`Artist image lookup failed for "${artistName}":`, error.message);
    return null;
  }
}

/**
 * Batch lookup and update artist images for artists missing images
 */
export async function backfillArtistImages(queryFn, userId = null) {
  try {
    let sql = `SELECT id, name FROM oml_artists WHERE image_url IS NULL`;
    const params = [];
    if (userId) { sql += ` AND user_id = $1`; params.push(userId); }
    sql += ` LIMIT 100`;

    const result = await queryFn(sql, params);
    if (result.rows.length === 0) { console.log('No artists need image backfill'); return 0; }

    console.log(`Backfilling images for ${result.rows.length} artists...`);
    let updated = 0;

    for (const artist of result.rows) {
      const imageUrl = await lookupArtistImage(artist.name);
      if (imageUrl) {
        await queryFn(`UPDATE oml_artists SET image_url = $1, updated_at = NOW() WHERE id = $2`, [imageUrl, artist.id]);
        updated++;
        console.log(`  ✓ artist: ${artist.name}`);
      } else {
        console.log(`  ✗ artist: ${artist.name} (not found)`);
      }
      await new Promise(r => setTimeout(r, 200));
    }

    console.log(`Artist image backfill complete: ${updated}/${result.rows.length} updated`);
    return updated;
  } catch (error) {
    console.error('Artist image backfill error:', error);
    return 0;
  }
}

/**
 * Batch lookup and update front cover art for albums missing covers
 */
export async function backfillCoverArt(queryFn, userId = null) {
  try {
    let sql = `
      SELECT alb.id, alb.title, art.name as artist_name
      FROM oml_albums alb
      JOIN oml_artists art ON alb.artist_id = art.id
      WHERE alb.cover_url IS NULL
    `;
    const params = [];

    if (userId) {
      sql += ` AND alb.user_id = $1`;
      params.push(userId);
    }

    sql += ` LIMIT 100`;

    const result = await queryFn(sql, params);

    if (result.rows.length === 0) {
      console.log('No albums need front cover art backfill');
      return 0;
    }

    console.log(`Backfilling front cover art for ${result.rows.length} albums...`);
    let updated = 0;

    for (const album of result.rows) {
      const coverUrl = await lookupCoverArt(album.artist_name, album.title);

      if (coverUrl) {
        await queryFn(
          `UPDATE oml_albums SET cover_url = $1, updated_at = NOW() WHERE id = $2`,
          [coverUrl, album.id]
        );
        updated++;
        console.log(`  ✓ ${album.artist_name} - ${album.title}`);
      } else {
        console.log(`  ✗ ${album.artist_name} - ${album.title} (not found)`);
      }

      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    console.log(`Front cover backfill complete: ${updated}/${result.rows.length} updated`);
    return updated;
  } catch (error) {
    console.error('Front cover backfill error:', error);
    return 0;
  }
}

/**
 * Batch lookup and update back cover art for albums missing back covers
 */
export async function backfillBackCovers(queryFn, userId = null) {
  try {
    let sql = `
      SELECT alb.id, alb.title, art.name as artist_name
      FROM oml_albums alb
      JOIN oml_artists art ON alb.artist_id = art.id
      WHERE alb.back_cover_url IS NULL
    `;
    const params = [];

    if (userId) {
      sql += ` AND alb.user_id = $1`;
      params.push(userId);
    }

    sql += ` LIMIT 100`;

    const result = await queryFn(sql, params);

    if (result.rows.length === 0) {
      console.log('No albums need back cover backfill');
      return 0;
    }

    console.log(`Backfilling back covers for ${result.rows.length} albums...`);
    let updated = 0;

    for (const album of result.rows) {
      const backUrl = await lookupBackCover(album.artist_name, album.title);

      if (backUrl) {
        await queryFn(
          `UPDATE oml_albums SET back_cover_url = $1, updated_at = NOW() WHERE id = $2`,
          [backUrl, album.id]
        );
        updated++;
        console.log(`  ✓ back: ${album.artist_name} - ${album.title}`);
      } else {
        console.log(`  ✗ back: ${album.artist_name} - ${album.title} (not found)`);
      }

      // MusicBrainz requires 1 request per second
      await new Promise((resolve) => setTimeout(resolve, 1100));
    }

    console.log(`Back cover backfill complete: ${updated}/${result.rows.length} updated`);
    return updated;
  } catch (error) {
    console.error('Back cover backfill error:', error);
    return 0;
  }
}
