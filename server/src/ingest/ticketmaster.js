import { query } from '../db.js';

// ============================================================
// Ticketmaster Discovery v2 ingestion — real concert data.
//
// Requires TICKETMASTER_API_KEY (free at developer.ticketmaster.com,
// 5,000 calls/day). Events are upserted by (source='ticketmaster',
// source_id) so re-runs refresh rather than duplicate. Venues are
// matched by name+city (case-insensitive) against the existing
// catalog before new ones are created. Attraction names land in
// oml_catalog_artists so artist pages exist for every ingested show.
// ============================================================

const TM_BASE = 'https://app.ticketmaster.com/discovery/v2/events.json';
const PAGE_SIZE = 100;
const REQUEST_GAP_MS = 300; // stay under TM's 5 req/s

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const slugify = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 190);

// ── Fetch one page of music events for a city ──
export async function fetchTmPage({ city, stateCode, page = 0, apikey }) {
  const params = new URLSearchParams({
    apikey,
    classificationName: 'music',
    countryCode: 'US',
    size: String(PAGE_SIZE),
    page: String(page),
    sort: 'date,asc',
  });
  if (city) params.set('city', city);
  if (stateCode) params.set('stateCode', stateCode);

  const res = await fetch(`${TM_BASE}?${params}`);
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Ticketmaster ${res.status}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

// ── Map a TM event to our shape ──
export function mapTmEvent(e) {
  const venue = e._embedded?.venues?.[0];
  const attraction = e._embedded?.attractions?.[0];
  const classification = e.classifications?.[0];
  const image = (e.images || [])
    .filter((i) => i.ratio === '16_9' && i.width >= 640)
    .sort((a, b) => b.width - a.width)[0] || (e.images || [])[0];
  const price = (e.priceRanges || [])[0];
  const statusCode = e.dates?.status?.code;

  if (!venue || !e.dates?.start?.localDate) return null;

  return {
    source: 'ticketmaster',
    source_id: e.id,
    title: e.name,
    artist_name: attraction?.name || e.name,
    artist_image: attraction?.images?.[0]?.url || null,
    genre: classification?.genre?.name && classification.genre.name !== 'Undefined'
      ? classification.genre.name : null,
    event_date: e.dates.start.localDate,
    start_time: e.dates.start.localTime || null,
    status: statusCode === 'cancelled' ? 'cancelled'
      : statusCode === 'offsale' ? 'off_sale' : 'on_sale',
    is_sold_out: false,
    ticket_url: e.url || null,
    image_url: image?.url || null,
    source_url: e.url || null,
    price_min: price?.min ?? null,
    price_max: price?.max ?? null,
    venue: {
      name: venue.name,
      city: venue.city?.name || null,
      state: venue.state?.stateCode || null,
      address: venue.address?.line1 || null,
      zip: venue.postalCode || null,
      lat: venue.location?.latitude ? parseFloat(venue.location.latitude) : null,
      lng: venue.location?.longitude ? parseFloat(venue.location.longitude) : null,
      source_id: venue.id || null,
    },
  };
}

// ── Venue: match existing by name+city, else create ──
export async function upsertVenue(v) {
  if (!v.name || !v.city) return null;
  const existing = await query(
    `SELECT id FROM oml_venues WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2) LIMIT 1`,
    [v.name, v.city]
  );
  if (existing.rows.length > 0) {
    // Backfill coordinates on catalog venues that lack them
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
    [v.name, `${slugify(v.name)}-${slugify(v.city)}`, v.city, v.state, v.address, v.zip, v.lat, v.lng]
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
    [name, slugify(name), genre ? genre.toLowerCase() : null, imageUrl]
  ).catch(() => { /* races and odd slugs are non-fatal */ });
}

// ── Event upsert by (source, source_id) ──
export async function upsertEvent(m, venueId) {
  const result = await query(
    `INSERT INTO oml_events
       (venue_id, title, artist_name, event_type, event_date, start_time, status,
        is_sold_out, image_url, source, source_url, source_id, ticket_url,
        verified, verified_at, last_checked, confidence, raw_data)
     VALUES ($1, $2, $3, 'concert', $4, $5, $6, $7, $8, $9, $10, $11, $12,
             true, NOW(), NOW(), 0.95, $13)
     ON CONFLICT (source, source_id) WHERE source_id IS NOT NULL
     DO UPDATE SET
       venue_id = EXCLUDED.venue_id,
       title = EXCLUDED.title,
       event_date = EXCLUDED.event_date,
       start_time = EXCLUDED.start_time,
       status = EXCLUDED.status,
       image_url = EXCLUDED.image_url,
       ticket_url = EXCLUDED.ticket_url,
       last_checked = NOW(),
       raw_data = EXCLUDED.raw_data,
       updated_at = NOW()
     RETURNING id, (xmax = 0) AS inserted`,
    [
      venueId, m.title, m.artist_name, m.event_date, m.start_time, m.status,
      m.is_sold_out, m.image_url, m.source, m.source_url, m.source_id, m.ticket_url,
      JSON.stringify({ price_min: m.price_min, price_max: m.price_max, genre: m.genre }),
    ]
  );
  return result.rows[0];
}

// ── Ingest all pages for one city ──
export async function ingestCity({ city, stateCode, apikey, maxPages = 2, log = console.log }) {
  const stats = { city, fetched: 0, created: 0, updated: 0, skipped: 0 };

  for (let page = 0; page < maxPages; page++) {
    const data = await fetchTmPage({ city, stateCode, page, apikey });
    const events = data._embedded?.events || [];
    stats.fetched += events.length;

    for (const raw of events) {
      const m = mapTmEvent(raw);
      if (!m) { stats.skipped++; continue; }
      const venueId = await upsertVenue(m.venue);
      if (!venueId) { stats.skipped++; continue; }
      await upsertCatalogArtist(m.artist_name, m.genre, m.artist_image);
      const r = await upsertEvent(m, venueId);
      if (r.inserted) stats.created++; else stats.updated++;
    }

    const totalPages = data.page?.totalPages ?? 1;
    if (page + 1 >= totalPages) break;
    await sleep(REQUEST_GAP_MS);
  }

  // Record the run
  await query(
    `INSERT INTO oml_event_sources (name, source_type, url, last_scraped, events_found)
     VALUES ($1, 'api', $2, NOW(), $3)`,
    [`ticketmaster:${city}`, TM_BASE, stats.fetched]
  ).catch(() => {});

  log(`  ${city}: ${stats.fetched} fetched → ${stats.created} new, ${stats.updated} refreshed, ${stats.skipped} skipped`);
  return stats;
}
