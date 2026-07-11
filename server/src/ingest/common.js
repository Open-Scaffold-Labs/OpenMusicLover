import { query } from '../db.js';

// ============================================================
// Shared ingestion core — source-agnostic venue/artist/event
// upserts used by every ingest adapter (venue sites, APIs).
// Events dedupe on (source, source_id); venues match by
// name+city before creating; artists get ghost catalog pages.
// ============================================================

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const slugify = (s) =>
  String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 190);

// ── Venue: match existing by name+city, else create ──
export async function upsertVenue(v) {
  if (!v.name || !v.city) return null;
  const existing = await query(
    `SELECT id FROM oml_venues WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2) LIMIT 1`,
    [v.name, v.city]
  );
  if (existing.rows.length > 0) {
    if (v.lat && v.lng) {
      await query(
        `UPDATE oml_venues SET lat = COALESCE(lat, $1), lng = COALESCE(lng, $2) WHERE id = $3`,
        [v.lat, v.lng, existing.rows[0].id]
      );
    }
    return existing.rows[0].id;
  }
  const inserted = await query(
    `INSERT INTO oml_venues (name, slug, city, state, address, zip, lat, lng, venue_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'club')
     ON CONFLICT (slug) DO UPDATE SET city = EXCLUDED.city
     RETURNING id`,
    [v.name, `${slugify(v.name)}-${slugify(v.city)}`, v.city, v.state || null,
     v.address || null, v.zip || null, v.lat || null, v.lng || null]
  );
  return inserted.rows[0].id;
}

// ── Catalog artist: create ghost page if new ──
export async function upsertCatalogArtist(name, genre, imageUrl) {
  if (!name) return;
  await query(
    `INSERT INTO oml_catalog_artists (name, slug, primary_genre, image_url)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (slug) DO NOTHING`,
    [name, slugify(name), genre ? genre.toLowerCase() : null, imageUrl || null]
  ).catch(() => { /* races and odd slugs are non-fatal */ });
}

// ── Event upsert by (source, source_id) ──
export async function upsertEvent(m, venueId) {
  const result = await query(
    `INSERT INTO oml_events
       (venue_id, title, artist_name, opener, event_type, event_date, start_time, doors_time, status,
        is_sold_out, image_url, source, source_url, source_id, ticket_url,
        verified, verified_at, last_checked, confidence, raw_data)
     VALUES ($1, $2, $3, $15, 'concert', $4, $5, $16, $6, $7, $8, $9, $10, $11, $12,
             true, NOW(), NOW(), $13, $14)
     ON CONFLICT (source, source_id) WHERE source_id IS NOT NULL
     DO UPDATE SET
       venue_id = EXCLUDED.venue_id,
       title = EXCLUDED.title,
       artist_name = EXCLUDED.artist_name,
       opener = EXCLUDED.opener,
       event_date = EXCLUDED.event_date,
       start_time = EXCLUDED.start_time,
       doors_time = EXCLUDED.doors_time,
       is_sold_out = EXCLUDED.is_sold_out,
       status = EXCLUDED.status,
       image_url = EXCLUDED.image_url,
       ticket_url = EXCLUDED.ticket_url,
       last_checked = NOW(),
       raw_data = EXCLUDED.raw_data,
       updated_at = NOW()
     RETURNING id, (xmax = 0) AS inserted`,
    [
      venueId, m.title, m.artist_name, m.event_date, m.start_time || null,
      m.status || 'on_sale', m.is_sold_out || false, m.image_url || null,
      m.source, m.source_url || null, m.source_id, m.ticket_url || null,
      m.confidence ?? 0.9,
      JSON.stringify({ price_min: m.price_min ?? null, price_max: m.price_max ?? null, genre: m.genre ?? null }),
      m.opener || null,
      m.doors_time || null,
    ]
  );
  return result.rows[0];
}

// ── Record an ingestion run ──
export async function recordRun(name, url, eventsFound) {
  await query(
    `INSERT INTO oml_event_sources (name, source_type, url, last_scraped, events_found)
     VALUES ($1, 'api', $2, NOW(), $3)`,
    [name, url, eventsFound]
  ).catch(() => {});
}
