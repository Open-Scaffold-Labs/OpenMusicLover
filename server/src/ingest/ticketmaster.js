import { sleep, upsertVenue, upsertCatalogArtist, upsertEvent, recordRun } from './common.js';
export { upsertVenue, upsertCatalogArtist, upsertEvent };

// NOTE: This adapter is DORMANT by choice — Rizzona's positioning is
// anti-Ticketmaster, so venue-direct ingestion (venue-sites.js) is the
// primary source. Kept for optional coverage backfill if ever wanted.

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
  await recordRun(`ticketmaster:${city}`, TM_BASE, stats.fetched);

  log(`  ${city}: ${stats.fetched} fetched → ${stats.created} new, ${stats.updated} refreshed, ${stats.skipped} skipped`);
  return stats;
}
