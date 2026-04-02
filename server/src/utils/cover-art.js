/**
 * Album Cover Art Lookup via iTunes Search API
 * Free, no API key required, returns high-quality artwork URLs
 */

const ITUNES_SEARCH_URL = 'https://itunes.apple.com/search';

/**
 * Look up album cover art from iTunes
 * @param {string} artistName - Artist name
 * @param {string} albumTitle - Album title
 * @returns {string|null} - High-res cover URL or null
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

    const response = await fetch(`${ITUNES_SEARCH_URL}?${params}`, {
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) return null;

    const data = await response.json();

    if (!data.results || data.results.length === 0) return null;

    // Try to find an exact or close match
    const normalizedAlbum = albumTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
    const normalizedArtist = artistName.toLowerCase().replace(/[^a-z0-9]/g, '');

    let bestMatch = null;

    for (const result of data.results) {
      const resultAlbum = (result.collectionName || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      const resultArtist = (result.artistName || '').toLowerCase().replace(/[^a-z0-9]/g, '');

      // Exact album title match with matching artist
      if (resultAlbum === normalizedAlbum && resultArtist.includes(normalizedArtist)) {
        bestMatch = result;
        break;
      }

      // Partial match - album title contains our search
      if (resultAlbum.includes(normalizedAlbum) && resultArtist.includes(normalizedArtist)) {
        bestMatch = result;
      }
    }

    // Fall back to first result if no close match
    if (!bestMatch) {
      bestMatch = data.results[0];
    }

    // Get the artwork URL and upscale to 600x600
    let artworkUrl = bestMatch.artworkUrl100;
    if (artworkUrl) {
      // iTunes provides 100x100 by default; swap to 600x600 for high quality
      artworkUrl = artworkUrl.replace('100x100bb', '600x600bb');
    }

    return artworkUrl || null;
  } catch (error) {
    console.error(`Cover art lookup failed for "${artistName} - ${albumTitle}":`, error.message);
    return null;
  }
}

/**
 * Batch lookup and update cover art for albums missing covers
 * @param {Function} queryFn - Database query function
 * @param {number|null} userId - Optional user ID filter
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
      console.log('No albums need cover art backfill');
      return 0;
    }

    console.log(`Backfilling cover art for ${result.rows.length} albums...`);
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

      // Small delay to be respectful to the API
      await new Promise((resolve) => setTimeout(resolve, 200));
    }

    console.log(`Cover art backfill complete: ${updated}/${result.rows.length} updated`);
    return updated;
  } catch (error) {
    console.error('Cover art backfill error:', error);
    return 0;
  }
}
