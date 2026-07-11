// ============================================================
// SeeTickets white-label parser — tier 2 of venue-direct ingestion.
//
// The SeeTickets US WordPress plugin (used by a large share of
// American independent venues: GAMH, The Chapel, Rickshaw Stop, …)
// renders event cards server-side with stable classes. No JSON-LD,
// but everything a listing needs is in the markup: headliner,
// supporting acts, date, doors/show times, price range, genre,
// image, and a durable event id in the wl.seetickets.us URL.
// ============================================================

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const strip = (s) => String(s)
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(parseInt(n)))
  .replace(/&amp;/g, '&').replace(/&#039;|&apos;|&#8217;/g, "'").replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();

const grab = (chunk, re) => {
  const m = chunk.match(re);
  return m ? strip(m[1]) : null;
};

// "Mon Jul 13" → YYYY-MM-DD (year inferred: today or later, else next year)
export function inferDate(text, today = new Date()) {
  const m = String(text).match(/([A-Za-z]{3,9})\s+(\d{1,2})/);
  if (!m) return null;
  const month = MONTHS[m[1].slice(0, 3).toLowerCase()];
  if (month === undefined) return null;
  const day = parseInt(m[2]);
  const t = new Date(today); t.setHours(0, 0, 0, 0);
  let d = new Date(t.getFullYear(), month, day);
  if (d < t) d = new Date(t.getFullYear() + 1, month, day);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// "6:30PM" / "10PM" → HH:MM:SS
export function parseClock(text) {
  const m = String(text).match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (!m) return null;
  let h = parseInt(m[1]) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return `${String(h).padStart(2, '0')}:${m[2] || '00'}:00`;
}

// ── Extract all event cards from a SeeTickets-powered page ──
// Handles both plugin layouts: list view (GAMH-style cards) and
// calendar view (The Chapel-style month grid).
export function extractSeeTicketsEvents(html, venue, today = new Date()) {
  const seen = new Set();
  return [
    ...parseListChunks(html, seen, today),
    ...parseCalendarChunks(html, seen, today),
  ];
}

function parseListChunks(html, seen, today) {
  const chunks = html.split('seetickets-list-event-container').slice(1);
  const events = [];

  for (const chunk of chunks) {
    const urlMatch = chunk.match(/href="(https:\/\/wl\.seetickets\.us\/event\/[^"]+)"/);
    if (!urlMatch) continue;
    const ticketUrl = urlMatch[1].replace(/&amp;/g, '&');
    const idMatch = ticketUrl.match(/\/event\/[^/]+\/(\d+)/);
    const sourceId = idMatch ? `st:${idMatch[1]}` : null;
    if (!sourceId || seen.has(sourceId)) continue;

    const title = grab(chunk, /class="[^"]*event-title[^"]*"[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/);
    const dateText = grab(chunk, /class="[^"]*event-date[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    const eventDate = dateText && inferDate(dateText, today);
    if (!title || !eventDate) continue;
    seen.add(sourceId);

    const headliner = grab(chunk, /class="[^"]*headliners[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    let opener = grab(chunk, /class="[^"]*supporting-talent[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    if (opener) opener = opener.replace(/^with\s+/i, '');
    const showtime = grab(chunk, /class="see-showtime\s*"[^>]*>([\s\S]*?)<\/span>/);
    const doortime = grab(chunk, /class="see-doortime\s*"[^>]*>([\s\S]*?)<\/span>/);
    const priceText = grab(chunk, /class="price"[^>]*>([\s\S]*?)<\/span>/);
    const genre = grab(chunk, /class="[^"]*\bgenre\b[^"]*"[^>]*>([\s\S]*?)<\/p>/);
    const image = (chunk.match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;

    const prices = priceText ? [...priceText.matchAll(/\$?(\d+(?:\.\d{2})?)/g)].map((x) => parseFloat(x[1])) : [];

    events.push({
      source: 'venue_site',
      source_id: sourceId,
      title,
      artist_name: (headliner || title).slice(0, 290),
      opener: opener ? opener.slice(0, 290) : null,
      genre: genre && genre.length < 60 ? genre : null,
      event_date: eventDate,
      start_time: parseClock(showtime) || parseClock(doortime),
      doors_time: parseClock(doortime),
      status: 'on_sale',
      is_sold_out: /sold\s*out/i.test(chunk),
      ticket_url: ticketUrl,
      image_url: image,
      source_url: ticketUrl,
      price_min: prices.length ? Math.min(...prices) : null,
      price_max: prices.length > 1 ? Math.max(...prices) : null,
      confidence: 0.85,
    });
  }
  return events;
}

// Calendar (month-grid) view. Dates come from two places depending on
// the site's plugin version: the buy button's aria-label ("…on Jul 12"),
// or positionally — month headers ("July 2026") and date-number cells
// preceding each event container in document order.
function parseCalendarChunks(html, seen, today) {
  const events = [];

  // Walk month headers, day cells, and event containers in order
  const tokenRe = /<span class="bold">([A-Za-z]{3,9})<\/span>\s*(\d{4})|date-number">\s*(\d{1,2})\s*<|seetickets-calendar-event-container/g;
  let month = null, year = null, day = null;
  let m;
  while ((m = tokenRe.exec(html)) !== null) {
    if (m[1] !== undefined) {
      const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
      if (mo !== undefined) { month = mo; year = parseInt(m[2]); }
      continue;
    }
    if (m[3] !== undefined) { day = parseInt(m[3]); continue; }

    // Event container — fields live in the next ~2.5KB
    const chunk = html.slice(m.index, m.index + 2500);
    const urlMatch = chunk.match(/href="(https:\/\/wl\.seetickets\.us\/event\/[^"]+)"/);
    if (!urlMatch) continue;
    const ticketUrl = urlMatch[1].replace(/&amp;/g, '&');
    const idMatch = ticketUrl.match(/\/event\/[^/]+\/(\d+)/);
    const sourceId = idMatch ? `st:${idMatch[1]}` : null;
    if (!sourceId || seen.has(sourceId)) continue;

    const title = grab(chunk, /seetickets-calendar-event-title[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/);

    // Date: aria-label if present, else positional month/day
    const ariaDate = grab(chunk, /aria-label="[^"]*\bon\s+([A-Za-z]{3,9}\s+\d{1,2})"/);
    let eventDate = ariaDate && inferDate(ariaDate, today);
    if (!eventDate && month !== null && year !== null && day !== null) {
      eventDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const d = new Date(`${eventDate}T00:00:00`);
      const t = new Date(today); t.setHours(0, 0, 0, 0);
      if (isNaN(d) || d < t) eventDate = null; // past cells
    }
    if (!title || !eventDate) continue;
    seen.add(sourceId);

    let opener = grab(chunk, /Supporting Talent:\s*([\s\S]*?)<\/p>/);
    const showtime = grab(chunk, /Show at\s*([\s\S]*?)<\/p>/);
    const doortime = grab(chunk, /Doors at\s*([\s\S]*?)<\/p>/);
    const image = (chunk.match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;

    events.push({
      source: 'venue_site',
      source_id: sourceId,
      title,
      artist_name: title.slice(0, 290),
      opener: opener ? opener.slice(0, 290) : null,
      genre: null,
      event_date: eventDate,
      start_time: parseClock(showtime) || parseClock(doortime),
      doors_time: parseClock(doortime),
      status: 'on_sale',
      is_sold_out: /sold\s*out/i.test(chunk),
      ticket_url: ticketUrl,
      image_url: image,
      source_url: ticketUrl,
      price_min: null,
      price_max: null,
      confidence: 0.85,
    });
  }
  return events;
}
