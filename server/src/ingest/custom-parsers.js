// ============================================================
// Custom per-venue parsers — tier 3 of venue-direct ingestion.
//
// Some legendary rooms hand-roll their websites. When a venue
// matters enough, it earns a bespoke parser here, keyed by
// hostname. Bottom of the Hill's calendar has been lovingly
// hand-coded HTML for decades — and it has semantic classes.
// ============================================================

const MONTHS = {
  january: 0, february: 1, march: 2, april: 3, may: 4, june: 5,
  july: 6, august: 7, september: 8, october: 9, november: 10, december: 11,
};
const MONTH_RE = /january|february|march|april|may|june|july|august|september|october|november|december/;

const clean = (s) => String(s)
  .replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#8226;|&bull;/g, ' ')
  .replace(/&amp;/g, '&').replace(/&#039;|&#8217;|&apos;/g, "'").replace(/&quot;/g, '"')
  .replace(/\s+/g, ' ').trim();

const parseClock = (text) => {
  // BotH splits times across spans: "8 :00PM" — rejoin before parsing
  const norm = String(text).replace(/\s+:/g, ':').replace(/:\s+/g, ':');
  const m = norm.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  if (!m) return null;
  let h = parseInt(m[1]) % 12;
  if (/pm/i.test(m[3])) h += 12;
  return `${String(h).padStart(2, '0')}:${m[2] || '00'}:00`;
};

// ── Bottom of the Hill: bottomofthehill.com/calendar.html ──
export function parseBottomOfTheHill(html, venue, today = new Date()) {
  // Convert class-tagged markup into a linear token stream.
  // Marker is a control char so band names containing these words survive.
  const M = '';
  const text = html
    .replace(/<[^>]+class="(date|time|cover|band|genre)"[^>]*>/gi, (_, c) => `${M}${c}${M}`)
    .replace(/<[^>]*>/g, ' ');
  const tokens = [...text.matchAll(/(date|time|cover|band|genre)([^]*)/g)];

  // Per-show ticket pages: bottomofthehill.com/YYYYMMDD.html
  const pageLinks = {};
  for (const m of html.matchAll(/href="(https?:\/\/www\.bottomofthehill\.com\/(\d{8})\.html)"/g)) {
    pageLinks[m[2]] = m[1];
  }

  const t0 = new Date(today); t0.setHours(0, 0, 0, 0);
  const max = new Date(t0); max.setMonth(max.getMonth() + 18);
  const events = [];
  let cur = null;
  let dateBuf = '';

  const flush = () => {
    if (!cur || cur.bands.length === 0) { cur = null; return; }
    const key = cur.date.replace(/-/g, '');
    const prices = [...cur.cover.matchAll(/\$\s*(\d+(?:\.\d{2})?)/g)].map((x) => parseFloat(x[1]));
    events.push({
      source: 'venue_site',
      source_id: `both:${key}`,
      title: cur.bands.join(' / ').slice(0, 490),
      artist_name: cur.bands[0].slice(0, 290),
      opener: cur.bands.length > 1 ? cur.bands.slice(1).join(', ').slice(0, 290) : null,
      genre: (cur.genres[0] || '').split(/\s+performing\s+/i)[0].slice(0, 90) || null,
      event_date: cur.date,
      start_time: parseClock((cur.time.match(/music at\s*([\d:APMapm\s.]+)/) || [])[1]) || parseClock(cur.time),
      doors_time: parseClock(cur.time),
      status: 'on_sale',
      is_sold_out: /sold\s*out/i.test(cur.cover + cur.time),
      ticket_url: pageLinks[key] || venue.website,
      image_url: null,
      source_url: pageLinks[key] || venue.website,
      price_min: prices.length ? Math.min(...prices) : null,
      price_max: prices.length > 1 ? Math.max(...prices) : null,
      confidence: 0.8,
    });
    cur = null;
  };

  for (const [, type, raw] of tokens) {
    const seg = clean(raw);
    if (type === 'date') {
      dateBuf += raw; // date fragments split mid-word across spans
      const buf = clean(dateBuf).toLowerCase();
      const dm = buf.match(new RegExp(`(${MONTH_RE.source})\\s+(\\d{1,2})\\s+(20\\d\\d)`));
      if (dm) {
        const d = new Date(parseInt(dm[3]), MONTHS[dm[1]], parseInt(dm[2]));
        dateBuf = '';
        flush();
        if (!isNaN(d) && d >= t0 && d <= max) {
          const pad = (n) => String(n).padStart(2, '0');
          cur = {
            date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
            bands: [], genres: [], time: '', cover: '',
          };
        }
      }
      continue;
    }
    if (!cur) continue;
    if (type === 'band' && seg && seg.length > 1) {
      const band = seg.replace(/\s*(--+>?|Album release.*|record release.*)$/i, '').trim();
      if (band.length > 1 && !cur.bands.includes(band)) cur.bands.push(band);
    }
    else if (type === 'genre' && seg) cur.genres.push(seg);
    else if (type === 'time') cur.time += ` ${seg}`;
    else if (type === 'cover') cur.cover += ` ${seg}`;
  }
  flush();
  return events;
}

// ── Registry: hostname → parser ──
const CUSTOM_PARSERS = {
  'bottomofthehill.com': parseBottomOfTheHill,
  'www.bottomofthehill.com': parseBottomOfTheHill,
};

export function customParserFor(website) {
  try {
    return CUSTOM_PARSERS[new URL(website).hostname] || null;
  } catch {
    return null;
  }
}
