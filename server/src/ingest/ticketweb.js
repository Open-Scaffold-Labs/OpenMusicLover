// ============================================================
// TicketWeb WordPress plugin parser — tier 2.5 of venue-direct
// ingestion. The `tw-` markup is standard across venues using
// TicketWeb's plugin (The Independent, Bimbo's 365, and many
// clubs nationwide). Usually JS-rendered, so this typically
// runs on headless-rendered HTML.
//
// Date variants seen in the wild:
//   - tw-event-date = "7.10"            (month.day)
//   - tw-event-date = "14" + tw-event-month = "August"
// ============================================================

const MONTHS = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

const strip = (s) => String(s)
  .replace(/<[^>]*>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&#039;|&#8217;/g, "'").replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();

const parseClock = (text) => {
  const m = String(text).match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i);
  if (!m) return null;
  let h = parseInt(m[1]) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return `${String(h).padStart(2, '0')}:${m[2] || '00'}:00`;
};

export function extractTicketWebEvents(html, venue, today = new Date()) {
  if (!html.includes('tw-plugin-upcoming-event-list') && !html.includes('tw-name')) return [];

  const names = [...html.matchAll(/class="tw-name">\s*<a[^>]*href="([^"]+)"[^>]*>([^<]+)</g)];
  const dates = [...html.matchAll(/class="tw-event-date"[^>]*>([^<]*)</g)];
  const months = [...html.matchAll(/class="tw-event-month"[^>]*>([^<]*)</g)];

  const t0 = new Date(today); t0.setHours(0, 0, 0, 0);
  const max = new Date(t0); max.setMonth(max.getMonth() + 18);
  const seen = new Set();
  const events = [];

  const lastBefore = (arr, pos) => {
    let best = null;
    for (const m of arr) { if (m.index < pos) best = m; else break; }
    return best;
  };

  for (let n = 0; n < names.length; n++) {
    const [, pageUrl, rawName] = names[n];
    const pos = names[n].index;
    const chunkEnd = n + 1 < names.length ? names[n + 1].index : html.length;
    const chunk = html.slice(pos, chunkEnd);

    // Resolve the date from the nearest preceding date/month tokens
    const dTok = lastBefore(dates, pos);
    if (!dTok) continue;
    const dText = strip(dTok[1]);
    let month = null, day = null;
    const md = dText.match(/^(\d{1,2})\.(\d{1,2})$/);
    if (md) { month = parseInt(md[1]) - 1; day = parseInt(md[2]); }
    else if (/^\d{1,2}$/.test(dText)) {
      day = parseInt(dText);
      const mTok = lastBefore(months, pos);
      const mName = mTok && strip(mTok[1]).slice(0, 3).toLowerCase();
      if (mName && MONTHS[mName] !== undefined) month = MONTHS[mName];
    }
    if (month === null || day === null) continue;

    let d = new Date(t0.getFullYear(), month, day);
    if (d < t0) d = new Date(t0.getFullYear() + 1, month, day);
    if (isNaN(d) || d > max) continue;
    const pad = (x) => String(x).padStart(2, '0');
    const eventDate = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

    // Ticket link + durable id
    const buy = chunk.match(/<a[^>]*href="(https:\/\/www\.ticketweb\.com\/event\/[^"]+)"[^>]*class="[^"]*tw-buy-tix-btn([^"]*)"/);
    const twId = buy && (buy[1].match(/\/(\d{6,})(?:\?|$)/) || [])[1];
    const sourceId = twId ? `tw:${twId}` : `tw:${venue.id}:${eventDate}:${strip(rawName).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}`;
    if (seen.has(sourceId)) continue;
    seen.add(sourceId);

    const attractions = strip((chunk.match(/class="tw-attractions">([\s\S]*?)<\/div>/) || [])[1] || '')
      .replace(/^with\s+/i, '');
    const showtime = (chunk.match(/class="tw-event-time">([^<]*)</) || [])[1];
    const doortime = (chunk.match(/class="tw-event-door-time">([^<]*)</) || [])[1];
    const image = (chunk.match(/<img[^>]+src="([^"]+)"/) || [])[1] || null;

    events.push({
      source: 'venue_site',
      source_id: sourceId,
      title: strip(rawName),
      artist_name: strip(rawName).slice(0, 290),
      opener: attractions ? attractions.slice(0, 290) : null,
      genre: null,
      event_date: eventDate,
      start_time: parseClock(showtime),
      doors_time: parseClock(doortime),
      status: 'on_sale',
      is_sold_out: /tw_soldout/.test(chunk),
      ticket_url: (buy && buy[1].replace(/&amp;/g, '&')) || pageUrl,
      image_url: image,
      source_url: pageUrl,
      price_min: null,
      price_max: null,
      confidence: 0.85,
    });
  }
  return events;
}
