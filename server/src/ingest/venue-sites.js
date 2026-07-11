import { query } from '../db.js';
import { sleep, slugify, upsertCatalogArtist, upsertEvent, recordRun } from './common.js';

// ============================================================
// Venue-direct ingestion — the anti-Ticketmaster data source.
//
// Venue websites almost universally embed schema.org Event /
// MusicEvent JSON-LD for SEO. We fetch each catalog venue's site
// (trying common calendar paths), parse the structured data, and
// upsert real shows straight from the source. No API keys, no
// platform dependence, and it works best for exactly the
// independent venues Rizzona champions.
// ============================================================

const CALENDAR_PATHS = ['', '/events', '/calendar', '/shows', '/schedule'];
const FETCH_TIMEOUT_MS = 12000;
const USER_AGENT = 'RizzonaBot/1.0 (+https://open-music-lover.vercel.app; concert listings for fans)';
const MAX_MONTHS_AHEAD = 18;

// ── Fetch a page politely ──
async function fetchPage(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    });
    if (!res.ok) return null;
    const type = res.headers.get('content-type') || '';
    if (!type.includes('html')) return null;
    return await res.text();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ── Extract JSON-LD blocks from HTML ──
export function extractJsonLd(html) {
  const blocks = [];
  const re = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = re.exec(html)) !== null) {
    try {
      blocks.push(JSON.parse(match[1].trim()));
    } catch { /* malformed blocks are common; skip */ }
  }
  return blocks;
}

// ── Flatten blocks (arrays, @graph) into candidate objects ──
function flattenLd(blocks) {
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    out.push(node);
    if (node['@graph']) walk(node['@graph']);
    if (node.subEvent) walk(node.subEvent);
  };
  blocks.forEach(walk);
  return out;
}

const isEventType = (t) => {
  const types = Array.isArray(t) ? t : [t];
  return types.some((x) => typeof x === 'string' &&
    /(^|\/)(Music)?Event$|Festival$|Concert/i.test(x));
};

const first = (v) => (Array.isArray(v) ? v[0] : v);

// Decode the HTML entities that show up in JSON-LD emitted by CMSes
const decodeEntities = (s) => String(s)
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ');

// ── Map one JSON-LD event to our shape ──
export function mapLdEvent(ld, venue) {
  if (!isEventType(ld['@type'])) return null;
  const start = ld.startDate;
  if (!start || typeof start !== 'string') return null;

  const eventDate = start.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)) return null;
  const startTime = start.length > 11 ? start.slice(11, 19) : null;

  // Window: today .. +18 months
  const d = new Date(`${eventDate}T00:00:00`);
  const now = new Date(); now.setHours(0, 0, 0, 0);
  const max = new Date(now); max.setMonth(max.getMonth() + MAX_MONTHS_AHEAD);
  if (isNaN(d) || d < now || d > max) return null;

  const name = typeof ld.name === 'string' ? decodeEntities(ld.name).trim() : null;
  if (!name) return null;

  const performer = first(ld.performer);

  // Precision gate: only music-typed events, or generic Events that at
  // least name a performer. Filters promo "events" (ads, parking, tours).
  const types = (Array.isArray(ld['@type']) ? ld['@type'] : [ld['@type']]).join(' ');
  const isMusicTyped = /Music|Concert|Festival/i.test(types);
  if (!isMusicTyped && !performer) return null;

  // Artist: performer name unless it's schema.org boilerplate, else the title
  let artist = (performer && typeof performer === 'object' ? performer.name : performer);
  if (typeof artist !== 'string' || /^(organization|musicgroup|person|performer|performing ?group)$/i.test(artist.trim())) {
    artist = name;
  } else {
    artist = decodeEntities(artist);
  }
  const offer = first(ld.offers);
  const price = offer && (parseFloat(offer.lowPrice ?? offer.price) || null);
  const soldOut = typeof offer?.availability === 'string' && /soldout/i.test(offer.availability);
  const cancelled = typeof ld.eventStatus === 'string' && /cancelled|canceled/i.test(ld.eventStatus);
  const image = first(ld.image);

  return {
    source: 'venue_site',
    source_id: `${venue.id}:${slugify(name)}:${eventDate}`,
    title: name,
    artist_name: artist.trim().slice(0, 290),
    genre: null,
    event_date: eventDate,
    start_time: startTime,
    status: cancelled ? 'cancelled' : 'on_sale',
    is_sold_out: soldOut,
    ticket_url: offer?.url || ld.url || venue.website || null,
    image_url: typeof image === 'string' ? image : image?.url || null,
    source_url: ld.url || venue.website || null,
    price_min: price,
    price_max: (offer && parseFloat(offer.highPrice)) || null,
    confidence: 0.85,
  };
}

// ── Ingest one venue's website ──
export async function ingestVenueSite(venue, { log = console.log } = {}) {
  const stats = { venue: venue.name, fetched: 0, created: 0, updated: 0, path: null };
  if (!venue.website) return stats;
  const base = venue.website.replace(/\/+$/, '');

  for (const path of CALENDAR_PATHS) {
    const html = await fetchPage(base + path);
    if (!html) continue;

    const candidates = flattenLd(extractJsonLd(html));
    const mapped = candidates.map((ld) => mapLdEvent(ld, venue)).filter(Boolean);
    if (mapped.length === 0) continue;

    // Dedupe within the page (same event often appears twice)
    const seen = new Set();
    for (const m of mapped) {
      if (seen.has(m.source_id)) continue;
      seen.add(m.source_id);
      stats.fetched++;
      await upsertCatalogArtist(m.artist_name, null, null);
      const r = await upsertEvent(m, venue.id);
      if (r.inserted) stats.created++; else stats.updated++;
    }
    stats.path = path || '/';
    break; // first path with events wins
  }

  if (stats.fetched > 0) {
    log(`  ${venue.name}: ${stats.fetched} events (${stats.path}) → ${stats.created} new, ${stats.updated} refreshed`);
  }
  return stats;
}

// ── Sweep venues that have websites ──
export async function ingestAllVenueSites({ limit = 200, city = null, log = console.log } = {}) {
  const params = [];
  let where = `website IS NOT NULL AND website != ''`;
  if (city) { params.push(`%${city}%`); where += ` AND city ILIKE $${params.length}`; }
  params.push(limit);

  const venues = await query(
    `SELECT id, name, city, state, website FROM oml_venues WHERE ${where} ORDER BY id LIMIT $${params.length}`,
    params
  );
  log(`Sweeping ${venues.rows.length} venue websites for schema.org events…`);

  const totals = { venues_with_events: 0, fetched: 0, created: 0, updated: 0 };
  for (const v of venues.rows) {
    try {
      const s = await ingestVenueSite(v, { log });
      if (s.fetched > 0) totals.venues_with_events++;
      totals.fetched += s.fetched; totals.created += s.created; totals.updated += s.updated;
    } catch (err) {
      log(`  ${v.name}: failed — ${err.message}`);
    }
    await sleep(500); // be polite
  }

  await recordRun('venue_sites:sweep', null, totals.fetched);
  return totals;
}
