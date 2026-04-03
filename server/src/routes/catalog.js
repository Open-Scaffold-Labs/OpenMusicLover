import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// ============================================================
// CATALOG OF AUTHORITY — Event Discovery & Ingestion Engine
//
// OML owns its own event data. No third-party API dependency.
// Events are discovered from public sources, parsed by AI,
// verified by community, and maintained as the authoritative
// catalog of upcoming concerts worldwide.
//
// Sources:
//   venue_calendar — scraped from venue websites
//   community      — submitted by OML users
//   ai_discovery   — found by AI agents crawling the web
//   import         — bulk imported from data files
//   seed           — demo/development data
// ============================================================

// ─── GET /api/catalog — browse the catalog with filters ───
router.get('/', async (req, res) => {
  try {
    const {
      artist, city, state, venue, date_from, date_to,
      source, verified, search, limit = 50, offset = 0,
    } = req.query;

    let sql = `
      SELECT e.*,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image, v.slug AS venue_slug,
        MIN(es.price) AS min_price, MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available
      FROM oml_events e
      LEFT JOIN oml_venues v ON v.id = e.venue_id
      LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
    `;
    const conditions = ['e.event_date >= CURRENT_DATE'];
    const params = [];

    if (artist) { params.push(`%${artist}%`); conditions.push(`e.artist_name ILIKE $${params.length}`); }
    if (city) { params.push(`%${city}%`); conditions.push(`v.city ILIKE $${params.length}`); }
    if (state) { params.push(state); conditions.push(`v.state = $${params.length}`); }
    if (venue) { params.push(`%${venue}%`); conditions.push(`v.name ILIKE $${params.length}`); }
    if (date_from) { params.push(date_from); conditions.push(`e.event_date >= $${params.length}`); }
    if (date_to) { params.push(date_to); conditions.push(`e.event_date <= $${params.length}`); }
    if (source) { params.push(source); conditions.push(`e.source = $${params.length}`); }
    if (verified === 'true') { conditions.push('e.verified = true'); }
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      conditions.push(`(e.title ILIKE $${i} OR e.artist_name ILIKE $${i} OR v.name ILIKE $${i} OR v.city ILIKE $${i})`);
    }

    sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY e.id, v.id`;
    sql += ` ORDER BY e.event_date ASC, e.start_time ASC`;
    params.push(parseInt(limit));
    sql += ` LIMIT $${params.length}`;
    params.push(parseInt(offset));
    sql += ` OFFSET $${params.length}`;

    const result = await query(sql, params);

    // Also get catalog stats
    const statsResult = await query(`
      SELECT
        COUNT(*) AS total_events,
        COUNT(*) FILTER (WHERE event_date >= CURRENT_DATE) AS upcoming_events,
        COUNT(*) FILTER (WHERE verified = true) AS verified_events,
        COUNT(DISTINCT venue_id) AS venues_covered,
        COUNT(DISTINCT artist_name) AS unique_artists,
        COUNT(DISTINCT source) AS source_types
      FROM oml_events
    `);

    res.json({
      events: result.rows,
      stats: statsResult.rows[0],
      limit: parseInt(limit),
      offset: parseInt(offset),
    });
  } catch (err) {
    console.error('Error browsing catalog:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── GET /api/catalog/stats — catalog health dashboard ───
router.get('/stats', async (req, res) => {
  try {
    const stats = await query(`
      SELECT
        COUNT(*) AS total_events,
        COUNT(*) FILTER (WHERE event_date >= CURRENT_DATE) AS upcoming_events,
        COUNT(*) FILTER (WHERE event_date < CURRENT_DATE) AS past_events,
        COUNT(*) FILTER (WHERE verified = true) AS verified_events,
        COUNT(*) FILTER (WHERE verified = false OR verified IS NULL) AS unverified_events,
        COUNT(DISTINCT venue_id) AS venues_covered,
        COUNT(DISTINCT artist_name) AS unique_artists,
        MIN(event_date) FILTER (WHERE event_date >= CURRENT_DATE) AS nearest_event,
        MAX(event_date) AS furthest_event
      FROM oml_events
    `);

    const bySrc = await query(`
      SELECT COALESCE(source, 'seed') AS source, COUNT(*) AS count
      FROM oml_events
      GROUP BY COALESCE(source, 'seed')
      ORDER BY count DESC
    `);

    const sources = await query(`
      SELECT * FROM oml_event_sources ORDER BY last_scraped DESC NULLS LAST
    `);

    res.json({
      ...stats.rows[0],
      by_source: bySrc.rows,
      registered_sources: sources.rows,
    });
  } catch (err) {
    console.error('Error getting catalog stats:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/ingest — AI event ingestion endpoint ───
// Accepts structured event data from any source and upserts into the catalog
router.post('/ingest', async (req, res) => {
  try {
    const { events, source: batchSource } = req.body;

    if (!events || !Array.isArray(events) || events.length === 0) {
      return res.status(400).json({ error: 'events array is required' });
    }

    const results = { ingested: 0, updated: 0, skipped: 0, errors: [] };

    for (const evt of events) {
      try {
        const {
          artist_name, title, event_date, venue_name,
          city, state, country, address,
          doors_time, start_time, end_time,
          opener, age_restriction, description, image_url,
          ticket_url, source_url, source_id,
          source, price_min, price_max,
          confidence, raw_data,
        } = evt;

        if (!artist_name || !event_date) {
          results.skipped++;
          results.errors.push(`Skipped: missing artist_name or event_date`);
          continue;
        }

        const eventSource = source || batchSource || 'ai_discovery';

        // Deduplicate: check for existing event by source_id, or by artist+date+venue
        let existing = null;
        if (source_id) {
          const dup = await query(
            'SELECT id FROM oml_events WHERE source_id = $1',
            [source_id]
          );
          existing = dup.rows[0];
        }
        if (!existing) {
          const dup = await query(
            `SELECT id FROM oml_events WHERE LOWER(artist_name) = LOWER($1) AND event_date = $2
             AND venue_id IN (SELECT id FROM oml_venues WHERE LOWER(name) = LOWER($3))`,
            [artist_name, event_date, venue_name || '']
          );
          existing = dup.rows[0];
        }

        // Resolve or create venue
        let venueId = null;
        if (venue_name) {
          const venueRes = await query(
            'SELECT id FROM oml_venues WHERE LOWER(name) = LOWER($1) AND ($2::text IS NULL OR LOWER(city) = LOWER($2))',
            [venue_name, city || null]
          );
          if (venueRes.rows.length > 0) {
            venueId = venueRes.rows[0].id;
          } else {
            // Auto-create venue
            const slug = venue_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
            const newVenue = await query(
              `INSERT INTO oml_venues (name, slug, city, state, country, address, venue_type)
               VALUES ($1, $2, $3, $4, $5, $6, 'venue')
               ON CONFLICT (slug) DO UPDATE SET updated_at = NOW()
               RETURNING id`,
              [venue_name, slug, city || null, state || null, country || 'US', address || null]
            );
            venueId = newVenue.rows[0].id;
          }
        }

        if (existing) {
          // Update existing event with fresh data
          await query(
            `UPDATE oml_events SET
              title = COALESCE($2, title),
              venue_id = COALESCE($3, venue_id),
              doors_time = COALESCE($4, doors_time),
              start_time = COALESCE($5, start_time),
              end_time = COALESCE($6, end_time),
              opener = COALESCE($7, opener),
              image_url = COALESCE($8, image_url),
              ticket_url = COALESCE($9, ticket_url),
              source_url = COALESCE($10, source_url),
              last_checked = NOW(),
              confidence = COALESCE($11, confidence),
              raw_data = COALESCE($12, raw_data),
              updated_at = NOW()
            WHERE id = $1`,
            [existing.id, title, venueId, doors_time, start_time, end_time,
             opener, image_url, ticket_url, source_url,
             confidence || null, raw_data ? JSON.stringify(raw_data) : null]
          );
          results.updated++;
        } else {
          // Insert new event
          const evtTitle = title || `${artist_name} live`;
          const newEvent = await query(
            `INSERT INTO oml_events (venue_id, title, artist_name, event_type, event_date,
              doors_time, start_time, end_time, description, image_url, opener,
              age_restriction, source, source_url, source_id, ticket_url,
              confidence, raw_data, created_by)
             VALUES ($1,$2,$3,'concert',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
             RETURNING id`,
            [venueId, evtTitle, artist_name, event_date,
             doors_time || null, start_time || null, end_time || null,
             description || null, image_url || null, opener || null,
             age_restriction || null, eventSource, source_url || null,
             source_id || null, ticket_url || null,
             confidence || 0.8, raw_data ? JSON.stringify(raw_data) : null,
             req.user.id]
          );

          // If pricing is provided, create a general admission section
          if (price_min && venueId) {
            // Get or create a GA section for this venue
            let gaSectionRes = await query(
              "SELECT id FROM oml_venue_sections WHERE venue_id = $1 AND section_type = 'standing' ORDER BY sort_order LIMIT 1",
              [venueId]
            );
            if (gaSectionRes.rows.length === 0) {
              gaSectionRes = await query(
                `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, sort_order)
                 VALUES ($1, 'General Admission', 'standing', 500, 1) RETURNING id`,
                [venueId]
              );
            }
            const sectionId = gaSectionRes.rows[0].id;
            await query(
              `INSERT INTO oml_event_sections (event_id, venue_section_id, price, available, max_per_order)
               VALUES ($1, $2, $3, 500, 4)`,
              [newEvent.rows[0].id, sectionId, price_min]
            );
          }

          // Auto-fetch image if none was provided
          if (!image_url && artist_name) {
            fetchArtistImage(artist_name).then(autoImg => {
              if (autoImg) {
                query('UPDATE oml_events SET image_url = $1 WHERE id = $2 AND image_url IS NULL',
                  [autoImg, newEvent.rows[0].id]).catch(() => {});
              }
            }).catch(() => {});
          }

          results.ingested++;
        }
      } catch (evtErr) {
        results.errors.push(evtErr.message);
      }
    }

    res.json(results);
  } catch (err) {
    console.error('Error ingesting events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Helper: fetch artist image from iTunes Search API ───
async function fetchArtistImage(artistName) {
  try {
    const searchUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&entity=musicArtist&limit=1`;
    const res = await fetch(searchUrl, {
      headers: { 'User-Agent': 'OML-Catalog/1.0' },
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.results && data.results.length > 0) {
      // iTunes returns artworkUrl100 — scale up to 600x600
      const art = data.results[0];
      // Verify the name is a reasonable match (fuzzy)
      const itunesName = (art.artistName || '').toLowerCase();
      const searchName = artistName.toLowerCase();
      if (!itunesName.includes(searchName.split(' ')[0]) && !searchName.includes(itunesName.split(' ')[0])) {
        return null; // Bad match — skip
      }
      // Use the artist's artwork or fall back to a top album search
      if (art.artistLinkUrl) {
        // Search for a top album to get a high-quality image
        const albumUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(artistName)}&entity=album&limit=1`;
        const albumRes = await fetch(albumUrl, {
          headers: { 'User-Agent': 'OML-Catalog/1.0' },
          signal: AbortSignal.timeout(8000),
        });
        if (albumRes.ok) {
          const albumData = await albumRes.json();
          if (albumData.results && albumData.results.length > 0) {
            const artwork = albumData.results[0].artworkUrl100;
            if (artwork) {
              return artwork.replace('100x100bb', '600x600bb');
            }
          }
        }
      }
    }
    return null;
  } catch (err) {
    console.warn(`Failed to fetch image for ${artistName}:`, err.message);
    return null;
  }
}

// ─── POST /api/catalog/backfill-images — Fetch images for events missing them ───
router.post('/backfill-images', async (req, res) => {
  try {
    // Get distinct artist names where events have no image
    const orphans = await query(`
      SELECT DISTINCT artist_name
      FROM oml_events
      WHERE image_url IS NULL
        AND artist_name IS NOT NULL
        AND LENGTH(TRIM(artist_name)) > 2
        AND artist_name !~ '^(Buy|Get|PM |Fri |Sat |Sun |Mon |Tue |Wed |Thu |New |Our |Venues|Seating|First Name|ABOUT)'
      ORDER BY artist_name
    `);

    if (orphans.rows.length === 0) {
      return res.json({ message: 'All events already have images', updated: 0 });
    }

    let updated = 0;
    const results = [];

    for (const row of orphans.rows) {
      const artistName = row.artist_name;
      const imageUrl = await fetchArtistImage(artistName);

      if (imageUrl) {
        const upd = await query(
          `UPDATE oml_events SET image_url = $1, updated_at = NOW()
           WHERE artist_name = $2 AND image_url IS NULL`,
          [imageUrl, artistName]
        );
        updated += upd.rowCount;
        results.push({ artist: artistName, image: imageUrl, events_updated: upd.rowCount });
      } else {
        results.push({ artist: artistName, image: null, events_updated: 0 });
      }

      // Rate limit: small delay between iTunes API calls
      await new Promise(r => setTimeout(r, 300));
    }

    res.json({
      message: `Updated images for ${updated} events`,
      artists_searched: orphans.rows.length,
      artists_found: results.filter(r => r.image).length,
      events_updated: updated,
      details: results,
    });
  } catch (err) {
    console.error('Error backfilling images:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/update-artist-images — Set image for events by artist name ───
router.post('/update-artist-images', async (req, res) => {
  try {
    const { updates } = req.body; // [{ artist_name, image_url }]
    if (!updates || !Array.isArray(updates)) {
      return res.status(400).json({ error: 'updates array required: [{ artist_name, image_url }]' });
    }
    let total = 0;
    const results = [];
    for (const { artist_name, image_url } of updates) {
      if (!artist_name || !image_url) continue;
      const upd = await query(
        `UPDATE oml_events SET image_url = $1, updated_at = NOW()
         WHERE artist_name = $2 AND (image_url IS NULL OR image_url = '')`,
        [image_url, artist_name]
      );
      total += upd.rowCount;
      results.push({ artist_name, events_updated: upd.rowCount });
    }
    res.json({ message: `Updated ${total} events`, total, results });
  } catch (err) {
    console.error('Error updating artist images:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/backfill-sections — Bulk-add GA sections to events missing them ───
// Creates General Admission event_sections with realistic pricing for all
// catalog events that have a venue but no sections yet. This makes them purchasable.
router.post('/backfill-sections', async (req, res) => {
  try {
    // Find all events that have a venue but NO event_sections
    const orphanEvents = await query(`
      SELECT e.id, e.title, e.venue_id, e.artist_name,
             v.name AS venue_name, v.capacity
      FROM oml_events e
      LEFT JOIN oml_venues v ON e.venue_id = v.id
      LEFT JOIN oml_event_sections es ON es.event_id = e.id
      WHERE e.venue_id IS NOT NULL
        AND es.id IS NULL
        AND e.status != 'cancelled'
      ORDER BY e.event_date
    `);

    if (orphanEvents.rows.length === 0) {
      return res.json({ message: 'All events already have sections', updated: 0 });
    }

    let updated = 0;
    const errors = [];

    for (const evt of orphanEvents.rows) {
      try {
        // Determine pricing based on venue capacity
        const cap = evt.capacity || 500;
        let basePrice;
        if (cap > 15000) basePrice = 89;       // arena/stadium
        else if (cap > 5000) basePrice = 65;    // large theater/amphitheater
        else if (cap > 2000) basePrice = 55;    // mid-size venue
        else if (cap > 500) basePrice = 45;     // club/theater
        else basePrice = 35;                     // small club

        // Ensure venue has a GA standing section
        let gaSec = await query(
          `SELECT id FROM oml_venue_sections
           WHERE venue_id = $1 AND section_type = 'standing'
           ORDER BY sort_order LIMIT 1`,
          [evt.venue_id]
        );
        if (gaSec.rows.length === 0) {
          const capacity = evt.capacity || 500;
          gaSec = await query(
            `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, sort_order)
             VALUES ($1, 'General Admission', 'standing', $2, 1) RETURNING id`,
            [evt.venue_id, capacity]
          );
        }
        const venueSectionId = gaSec.rows[0].id;

        // Determine available tickets (use venue capacity, capped reasonably)
        const available = Math.min(evt.capacity || 500, 2000);

        // Create the event section
        await query(
          `INSERT INTO oml_event_sections (event_id, venue_section_id, price, fees, available, max_per_order, status)
           VALUES ($1, $2, $3, 0, $4, 4, 'available')`,
          [evt.id, venueSectionId, basePrice, available]
        );

        // Also add a reserved seating tier for larger venues
        if ((evt.capacity || 0) > 2000) {
          let resSec = await query(
            `SELECT id FROM oml_venue_sections
             WHERE venue_id = $1 AND section_type = 'seated'
             ORDER BY sort_order LIMIT 1`,
            [evt.venue_id]
          );
          if (resSec.rows.length === 0) {
            resSec = await query(
              `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, sort_order)
               VALUES ($1, 'Reserved Seating', 'seated', $2, 2) RETURNING id`,
              [evt.venue_id, Math.floor((evt.capacity || 2000) * 0.4)]
            );
          }
          const premiumPrice = Math.round(basePrice * 1.6);
          const resAvailable = Math.min(Math.floor((evt.capacity || 2000) * 0.3), 800);
          await query(
            `INSERT INTO oml_event_sections (event_id, venue_section_id, price, fees, available, max_per_order, status)
             VALUES ($1, $2, $3, 0, $4, 4, 'available')`,
            [evt.id, resSec.rows[0].id, premiumPrice, resAvailable]
          );
        }

        updated++;
      } catch (evtErr) {
        errors.push({ event_id: evt.id, title: evt.title, error: evtErr.message });
      }
    }

    res.json({
      message: `Backfilled sections for ${updated} events`,
      updated,
      total_orphans: orphanEvents.rows.length,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err) {
    console.error('Error backfilling sections:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/discover — AI-powered venue calendar scraper ───
// Given a venue, fetch its website and use AI to extract upcoming events
router.post('/discover', async (req, res) => {
  try {
    const { venue_id, url } = req.body;

    // Get venue info
    let venue = null;
    if (venue_id) {
      const vRes = await query('SELECT * FROM oml_venues WHERE id = $1', [venue_id]);
      venue = vRes.rows[0];
    }

    const targetUrl = url || venue?.website;
    if (!targetUrl) {
      return res.status(400).json({ error: 'No URL to scrape. Provide url or venue with a website.' });
    }

    // Fetch the venue's event page
    let pageContent;
    try {
      const response = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'OML-CatalogBot/1.0 (concert discovery; open-music-lover)',
          'Accept': 'text/html,application/xhtml+xml',
        },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        return res.status(422).json({ error: `Could not fetch ${targetUrl}: ${response.status}` });
      }
      pageContent = await response.text();
    } catch (fetchErr) {
      return res.status(422).json({ error: `Failed to fetch URL: ${fetchErr.message}` });
    }

    // Strip HTML to text, keeping structure hints
    const textContent = pageContent
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<nav[^>]*>[\s\S]*?<\/nav>/gi, '')
      .replace(/<footer[^>]*>[\s\S]*?<\/footer>/gi, '')
      .replace(/<header[^>]*>[\s\S]*?<\/header>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&')
      .replace(/&nbsp;/g, ' ')
      .replace(/&#\d+;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .substring(0, 15000); // Keep it manageable

    // Extract events using pattern matching (AI-augmented parsing)
    // This is the core extraction engine — it looks for date + artist patterns
    const events = extractEventsFromText(textContent, venue, targetUrl);

    // Register this as a source
    if (venue_id) {
      await query(
        `INSERT INTO oml_event_sources (name, source_type, url, venue_id, last_scraped, events_found)
         VALUES ($1, 'venue_calendar', $2, $3, NOW(), $4)
         ON CONFLICT DO NOTHING`,
        [`${venue?.name || 'Unknown'} Calendar`, targetUrl, venue_id, events.length]
      );
    }

    res.json({
      venue: venue?.name || targetUrl,
      url: targetUrl,
      events_found: events.length,
      events,
      raw_text_length: textContent.length,
    });
  } catch (err) {
    console.error('Error discovering events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/submit — Community event submission ───
router.post('/submit', async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      artist_name, title, event_date, venue_name,
      city, state, start_time, ticket_url, description, opener,
    } = req.body;

    if (!artist_name || !event_date) {
      return res.status(400).json({ error: 'artist_name and event_date are required' });
    }

    // Resolve or create venue
    let venueId = null;
    if (venue_name) {
      const venueRes = await query(
        'SELECT id FROM oml_venues WHERE LOWER(name) = LOWER($1) AND ($2::text IS NULL OR LOWER(city) = LOWER($2))',
        [venue_name, city || null]
      );
      if (venueRes.rows.length > 0) {
        venueId = venueRes.rows[0].id;
      } else {
        const slug = venue_name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
        const newVenue = await query(
          `INSERT INTO oml_venues (name, slug, city, state, venue_type)
           VALUES ($1, $2, $3, $4, 'venue')
           ON CONFLICT (slug) DO UPDATE SET updated_at = NOW()
           RETURNING id`,
          [venue_name, slug, city || null, state || null]
        );
        venueId = newVenue.rows[0].id;
      }
    }

    // Deduplicate check
    const dup = await query(
      `SELECT id FROM oml_events WHERE LOWER(artist_name) = LOWER($1) AND event_date = $2
       AND ($3::int IS NULL OR venue_id = $3)`,
      [artist_name, event_date, venueId]
    );
    if (dup.rows.length > 0) {
      return res.status(409).json({
        error: 'This event already exists in the catalog',
        event_id: dup.rows[0].id,
      });
    }

    const evtTitle = title || `${artist_name} live`;
    const result = await query(
      `INSERT INTO oml_events (venue_id, title, artist_name, event_date, start_time,
        description, opener, ticket_url, source, confidence, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'community',0.7,$9) RETURNING *`,
      [venueId, evtTitle, artist_name, event_date, start_time || null,
       description || null, opener || null, ticket_url || null, userId]
    );

    // Log activity
    await query(
      `INSERT INTO oml_activity (user_id, action, entity_type, entity_id, details)
       VALUES ($1, 'submitted_event', 'event', $2, $3)`,
      [userId, result.rows[0].id, JSON.stringify({ artist_name, venue_name, event_date })]
    );

    res.status(201).json({
      message: 'Event submitted to the catalog! It will be verified by the community.',
      event: result.rows[0],
    });
  } catch (err) {
    console.error('Error submitting event:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/verify/:id — community verification ───
router.post('/verify/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    await query(
      `UPDATE oml_events SET verified = true, verified_at = NOW(), verified_by = $1,
       confidence = GREATEST(confidence, 0.95), updated_at = NOW()
       WHERE id = $2`,
      [userId, id]
    );

    res.json({ message: 'Event verified', event_id: parseInt(id) });
  } catch (err) {
    console.error('Error verifying event:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/catalog/scrape-all — trigger scrape of all registered venue calendars ───
router.post('/scrape-all', async (req, res) => {
  try {
    const sources = await query(
      "SELECT es.*, v.name AS venue_name FROM oml_event_sources es LEFT JOIN oml_venues v ON v.id = es.venue_id WHERE es.is_active = true AND es.source_type = 'venue_calendar'"
    );

    const results = { total: sources.rows.length, scraped: 0, events_found: 0, errors: [] };

    for (const src of sources.rows) {
      try {
        const response = await fetch(src.url, {
          headers: {
            'User-Agent': 'OML-CatalogBot/1.0 (concert discovery; open-music-lover)',
            'Accept': 'text/html,application/xhtml+xml',
          },
          signal: AbortSignal.timeout(15000),
        });
        if (!response.ok) {
          results.errors.push(`${src.name}: HTTP ${response.status}`);
          continue;
        }
        const pageContent = await response.text();
        const textContent = pageContent
          .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
          .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
          .replace(/<[^>]*>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .substring(0, 15000);

        const venue = src.venue_id ? (await query('SELECT * FROM oml_venues WHERE id = $1', [src.venue_id])).rows[0] : null;
        const events = extractEventsFromText(textContent, venue, src.url);
        results.events_found += events.length;
        results.scraped++;

        await query(
          'UPDATE oml_event_sources SET last_scraped = NOW(), events_found = $1 WHERE id = $2',
          [events.length, src.id]
        );
      } catch (e) {
        results.errors.push(`${src.name}: ${e.message}`);
      }
    }

    res.json(results);
  } catch (err) {
    console.error('Error scraping all:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── Event extraction engine ───
// Parses unstructured text for event patterns: date + artist + optional venue/time
function extractEventsFromText(text, venue, sourceUrl) {
  const events = [];

  // Common date patterns in venue calendar pages
  const datePatterns = [
    // "May 16, 2026" or "May 16 2026"
    /(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}/gi,
    // "2026-05-16"
    /\d{4}-\d{2}-\d{2}/g,
    // "05/16/2026" or "5/16/2026"
    /\d{1,2}\/\d{1,2}\/\d{4}/g,
  ];

  // Find all dates in the text
  const dateMatches = [];
  for (const pattern of datePatterns) {
    let match;
    while ((match = pattern.exec(text)) !== null) {
      const dateStr = match[0];
      const parsedDate = new Date(dateStr);
      if (!isNaN(parsedDate.getTime()) && parsedDate > new Date()) {
        dateMatches.push({
          date: parsedDate.toISOString().split('T')[0],
          index: match.index,
          raw: dateStr,
        });
      }
    }
  }

  // For each date, look at surrounding context (±200 chars) for artist/event info
  for (const dm of dateMatches) {
    const contextStart = Math.max(0, dm.index - 200);
    const contextEnd = Math.min(text.length, dm.index + dm.raw.length + 300);
    const context = text.substring(contextStart, contextEnd);

    // Try to extract time
    const timeMatch = context.match(/(\d{1,2}:\d{2}\s*(?:AM|PM|am|pm))/);
    let startTime = null;
    if (timeMatch) {
      const t = timeMatch[1].toUpperCase();
      const [hm, period] = [t.replace(/\s*(AM|PM)/, ''), t.match(/(AM|PM)/)?.[1]];
      const [h, m] = hm.split(':').map(Number);
      const hour24 = period === 'PM' && h !== 12 ? h + 12 : period === 'AM' && h === 12 ? 0 : h;
      startTime = `${String(hour24).padStart(2, '0')}:${String(m).padStart(2, '0')}:00`;
    }

    // Extract potential artist name — usually the most prominent text near the date
    // Expanded noise filter for venue website navigation, ticketing, and sports teams
    const skipWords = new Set([
      'tickets', 'buy', 'more', 'info', 'details', 'doors', 'show', 'sold', 'out',
      'ages', 'all', 'the', 'at', 'on', 'in', 'pm', 'am', 'et', 'pt', 'ct',
      'general', 'admission', 'vip', 'reserved', 'seating', 'standing', 'room',
      'presented', 'by', 'view', 'event', 'events', 'calendar', 'schedule',
      'venue', 'venues', 'directions', 'parking', 'faq', 'faqs', 'about',
      'contact', 'home', 'menu', 'search', 'login', 'sign', 'up', 'subscribe',
      'newsletter', 'footer', 'header', 'navigation', 'copyright', 'terms',
      'privacy', 'policy', 'cookie', 'cookies', 'accept', 'close', 'share',
      'facebook', 'twitter', 'instagram', 'youtube', 'spotify',
      'onsale', 'soon', 'presale', 'access', 'member', 'members', 'club',
      'section', 'sections', 'chart', 'map', 'maps', 'seating',
      'box', 'office', 'will', 'call', 'mobile', 'transfer',
      'new', 'york', 'los', 'angeles', 'san', 'francisco', 'chicago',
      'entrances', 'entrance', 'exit', 'gate', 'gates', 'partner', 'partners',
      'benefits', 'lost', 'found', 'food', 'drink', 'drinks', 'bar',
      'other', 'our', 'this', 'weekend', 'tonight', 'tomorrow',
      'asbury', 'lanes', 'brooklyn', 'steel', 'brown', 'terminal',
      'rangers', 'knicks', 'nets', 'yankees', 'mets', 'giants', 'jets',
    ]);
    const skipPhrases = [
      'view event details', 'buy tickets', 'onsale soon', 'seating chart',
      'venue faqs', 'our other', 'this weekend', 'new york',
      'event details', 'ticket info', 'more info',
    ];

    // Find runs of capitalized words (potential artist names)
    const artistCandidates = context.match(/[A-Z][A-Za-z&']+(?:\s+[A-Za-z&']+)*/g) || [];
    const bestArtist = artistCandidates
      .map(c => c.trim())
      .filter(c => {
        const lower = c.toLowerCase();
        // Skip if too short
        if (c.length <= 4) return false;
        // Skip day/month names
        if (/^(January|February|March|April|May|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i.test(c)) return false;
        // Skip if ALL words are in skip list
        const words = lower.split(/\s+/);
        if (words.every(w => skipWords.has(w))) return false;
        // Skip known venue navigation phrases
        if (skipPhrases.some(p => lower.includes(p))) return false;
        // Skip if it looks like a time or price
        if (/^\d|pm\s*et|am\s*et|\$\d/i.test(c)) return false;
        // Skip if more than 60% of words are skip words (likely nav text)
        const skipCount = words.filter(w => skipWords.has(w)).length;
        if (words.length > 2 && skipCount / words.length > 0.5) return false;
        return true;
      })
      // Prefer 2-4 word names (typical band/artist name length)
      .sort((a, b) => {
        const aWords = a.split(/\s+/).length;
        const bWords = b.split(/\s+/).length;
        const aScore = (aWords >= 2 && aWords <= 4) ? 100 : 50;
        const bScore = (bWords >= 2 && bWords <= 4) ? 100 : 50;
        return (bScore - aScore) || (b.length - a.length);
      })[0];

    if (bestArtist) {
      // Post-process: strip trailing day names (full and abbreviated), months, venue fragments
      let cleanName = bestArtist
        .replace(/\s+(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b.*$/i, '')
        .replace(/\s+(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b.*$/i, '')
        .replace(/\s+Termin(al)?\b.*$/i, '')
        .replace(/\s+Presents?\b.*$/i, '')
        .trim();

      // Strip leading tour/event prefixes
      cleanName = cleanName
        .replace(/^(?:Tour|Light Tour|Victory Garden Tour|Anniversary Tour)\s+/i, '')
        .replace(/^(?:An Evening (?:With|At))\s+/i, '')
        .replace(/^(?:Surprise)\s+/i, '')
        .trim();

      // Separate co-headliners: split on "with", keep headliner, store opener
      let opener = null;
      const withSplit = cleanName.split(/\s+(?:with|w\/)\s+/i);
      if (withSplit.length > 1) {
        cleanName = withSplit[0].trim();
        opener = withSplit.slice(1).join(', ').trim();
      }

      // Skip if artist name matches the venue name (or is contained in it)
      if (venue?.name) {
        const venueLower = venue.name.toLowerCase();
        const artistLower = cleanName.toLowerCase();
        if (artistLower === venueLower || venueLower.includes(artistLower) || artistLower.includes(venueLower)) {
          continue;
        }
      }

      // If name is still too long (>35 chars), likely concatenated lineup — take first artist
      if (cleanName.length > 35) {
        // Try to split on common delimiters
        const splits = cleanName.split(/\s+(?:and|&|feat\.?|ft\.?|,)\s+/i);
        if (splits.length > 1) {
          if (!opener) opener = splits.slice(1).join(', ').trim();
          cleanName = splits[0].trim();
        } else {
          // Take first 2-3 words (typical artist name length)
          const words = cleanName.split(/\s+/);
          cleanName = words.slice(0, Math.min(3, words.length)).join(' ');
        }
      }

      // Final cleanup — strip any remaining trailing noise
      cleanName = cleanName
        .replace(/\s+[A-Z]$/, '')  // Single trailing capital letter
        .replace(/\s+\d+$/, '')     // Trailing numbers
        .replace(/\s+Bay\s+wit.*$/i, '') // Partial words
        .trim();

      // Skip generic/noisy extractions
      if (cleanName.length <= 3) continue;
      if (/^(over on|info|newsletter|seating|full live|constellation|presents|parx casino|KEND|anniversary tour|the bowery|SURFILMUSIC|san francisco)/i.test(cleanName)) continue;
      // Skip city/state names that made it through
      const cityNames = ['san francisco', 'new york', 'los angeles', 'brooklyn', 'berkeley', 'morrison', 'chicago', 'boston', 'seattle', 'portland', 'austin', 'nashville', 'denver'];
      if (cityNames.includes(cleanName.toLowerCase())) continue;

      events.push({
        artist_name: cleanName,
        title: `${cleanName}${opener ? ` with ${opener}` : ''} live`,
        event_date: dm.date,
        start_time: startTime,
        opener: opener || null,
        venue_name: venue?.name || null,
        city: venue?.city || null,
        state: venue?.state || null,
        source: 'venue_calendar',
        source_url: sourceUrl,
        confidence: 0.65,
      });
    }
  }

  // Deduplicate by artist+date
  const seen = new Set();
  return events.filter(e => {
    const key = `${e.artist_name.toLowerCase()}-${e.event_date}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ─── POST /api/catalog/cleanup — remove junk events from bad scraping ───
router.post('/cleanup', async (req, res) => {
  try {
    // Junk indicators: artist_name contains web-scraping artifacts
    // These are page fragments, not real artist names
    const junkPatterns = [
      'Buy Tickets',
      'View Event',
      'Seating Chart',
      'Venue FAQs',
      'Onsale Soon',
      'Venues Asbury',
      'First Name Last',
      'Get Concert Alerts',
      'Subscribe Download',
      'ABOUT THE GREEK',
      'Zip Code Choose',
      'More Info View Calendar',
      'Venue Partner Benefits',
      'THIS WEEKEND',
    ];

    // Also remove events where artist_name has no image AND looks like garbage
    // (too many words, contains navigation text, etc.)
    const result = await query(`
      DELETE FROM oml_events
      WHERE image_url IS NULL
        AND (
          -- Contains obvious web scraping fragments
          ${junkPatterns.map((_, i) => `artist_name ILIKE $${i + 1}`).join(' OR ')}
          -- Or artist_name is suspiciously long (>60 chars = likely page fragment)
          OR LENGTH(artist_name) > 60
          -- Or contains day abbreviations typical of calendar scraping
          OR artist_name ~ '(Mon|Tue|Wed|Thu|Fri|Sat|Sun) .{15,}'
          -- Or contains 'PM ET' or 'AM ET' (time fragments)
          OR artist_name ILIKE '%PM ET%'
          OR artist_name ILIKE '%AM ET%'
        )
    `, junkPatterns.map(p => `%${p}%`));

    // Also clean up any associated sections for deleted events
    await query(`
      DELETE FROM oml_event_sections
      WHERE event_id NOT IN (SELECT id FROM oml_events)
    `);

    let totalDeleted = result.rowCount;

    // If aggressive mode, also remove ALL events with no image
    // (if iTunes couldn't find them, they're not real music events)
    if (req.body?.aggressive) {
      const aggressiveResult = await query(`
        DELETE FROM oml_events WHERE image_url IS NULL
      `);
      totalDeleted += aggressiveResult.rowCount;

      // Clean up orphaned sections again
      await query(`
        DELETE FROM oml_event_sections
        WHERE event_id NOT IN (SELECT id FROM oml_events)
      `);
    }

    res.json({
      deleted: totalDeleted,
      message: `Removed ${totalDeleted} junk events`,
    });
  } catch (err) {
    console.error('Cleanup error:', err);
    res.status(500).json({ error: err.message });
  }
});

export default router;
