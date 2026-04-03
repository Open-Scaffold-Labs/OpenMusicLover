import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// GET /api/events — list events with venue info + availability
router.get('/', async (req, res) => {
  try {
    const { venue_id, artist, city, state, event_type, status, upcoming, search, limit = 50 } = req.query;

    let sql = `
      SELECT e.*,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image,
        v.slug AS venue_slug,
        MIN(es.price) AS min_price,
        MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available
      FROM oml_events e
      JOIN oml_venues v ON v.id = e.venue_id
      LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
    `;
    const conditions = [];
    const params = [];

    if (venue_id) { params.push(venue_id); conditions.push(`e.venue_id = $${params.length}`); }
    if (artist) { params.push(`%${artist}%`); conditions.push(`e.artist_name ILIKE $${params.length}`); }
    if (city) { params.push(`%${city}%`); conditions.push(`v.city ILIKE $${params.length}`); }
    if (state) { params.push(state); conditions.push(`v.state = $${params.length}`); }
    if (event_type) { params.push(event_type); conditions.push(`e.event_type = $${params.length}`); }
    if (status) { params.push(status); conditions.push(`e.status = $${params.length}`); }
    if (upcoming !== 'false') { conditions.push(`e.event_date >= CURRENT_DATE`); }
    if (search) {
      params.push(`%${search}%`);
      const i = params.length;
      conditions.push(`(e.title ILIKE $${i} OR e.artist_name ILIKE $${i} OR v.name ILIKE $${i} OR v.city ILIKE $${i})`);
    }

    if (conditions.length > 0) sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY e.id, v.id`;
    sql += ` ORDER BY e.event_date ASC, e.start_time ASC`;
    params.push(parseInt(limit));
    sql += ` LIMIT $${params.length}`;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (err) {
    console.error('Error listing events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/for-you — live upcoming concerts via Ticketmaster Discovery API
// Requires TICKETMASTER_API_KEY env var (free at developer.ticketmaster.com)
router.get('/for-you', async (req, res) => {
  try {
    const userId = req.user.id;
    const TM_KEY = process.env.TICKETMASTER_API_KEY;

    // If no API key configured, fall back to DB events
    if (!TM_KEY) {
      const result = await query(
        `SELECT e.*,
          v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
          v.address AS venue_address, v.image_url AS venue_image,
          MIN(es.price) AS min_price, MAX(es.price) AS max_price,
          COALESCE(SUM(es.available), 0) AS total_available,
          TRUE AS in_collection
         FROM oml_events e
         JOIN oml_venues v ON v.id = e.venue_id
         LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
         WHERE e.event_date >= CURRENT_DATE
           AND e.status = 'on_sale'
           AND EXISTS (
             SELECT 1 FROM oml_artists a
             WHERE a.user_id = $1
               AND LOWER(a.name) = LOWER(e.artist_name)
           )
         GROUP BY e.id, v.id
         ORDER BY e.event_date ASC
         LIMIT 20`,
        [userId]
      );
      return res.json(result.rows);
    }

    // Get user's collection artists
    const artistsResult = await query(
      'SELECT name FROM oml_artists WHERE user_id = $1 ORDER BY personal_rating DESC NULLS LAST, created_at DESC',
      [userId]
    );

    if (artistsResult.rows.length === 0) {
      return res.json([]);
    }

    const liveEvents = [];
    let eventIdCounter = 100000;

    // Query Ticketmaster Discovery API per artist — batched with concurrency limit
    const artistNames = artistsResult.rows.map(a => a.name);
    const batchSize = 5;
    const seenEventIds = new Set(); // Deduplicate

    for (let i = 0; i < artistNames.length; i += batchSize) {
      const batch = artistNames.slice(i, i + batchSize);
      const promises = batch.map(async (artistName) => {
        try {
          const params = new URLSearchParams({
            apikey: TM_KEY,
            keyword: artistName,
            classificationName: 'music',
            sort: 'date,asc',
            size: '5',
          });
          const tmRes = await fetch(
            `https://app.ticketmaster.com/discovery/v2/events.json?${params}`,
            { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) }
          );
          if (!tmRes.ok) return [];
          const data = await tmRes.json();
          const events = data?._embedded?.events || [];

          return events.map(e => {
            // Skip duplicates (same TM event found via different artist keywords)
            if (seenEventIds.has(e.id)) return null;
            seenEventIds.add(e.id);

            const venue = e._embedded?.venues?.[0] || {};
            const priceRanges = e.priceRanges || [];
            const minPrice = priceRanges.length > 0 ? Math.min(...priceRanges.map(p => p.min)) : null;
            const maxPrice = priceRanges.length > 0 ? Math.max(...priceRanges.map(p => p.max)) : null;
            const eventDate = e.dates?.start?.localDate || null;
            const startTime = e.dates?.start?.localTime || null;

            // Get best image (prefer 16:9 ratio, largest)
            const images = e.images || [];
            const bestImage = images.find(img => img.ratio === '16_9' && img.width >= 640)
              || images.find(img => img.ratio === '16_9')
              || images[0];

            // Attractions = artists on the bill
            const attractions = e._embedded?.attractions || [];
            const headliner = attractions[0]?.name || artistName;
            const openers = attractions.slice(1).map(a => a.name).join(', ');

            return {
              id: `tm-${eventIdCounter++}`,
              tm_id: e.id,
              artist_name: headliner,
              title: e.name || `${headliner} live`,
              event_date: eventDate,
              start_time: startTime,
              venue_name: venue.name || 'TBA',
              venue_city: venue.city?.name || '',
              venue_state: venue.state?.stateCode || '',
              venue_address: venue.address?.line1 || '',
              min_price: minPrice,
              max_price: maxPrice,
              total_available: null,
              in_collection: true,
              is_sold_out: e.dates?.status?.code === 'offsale',
              image_url: bestImage?.url || null,
              opener: openers || null,
              ticket_url: e.url,
              source: 'ticketmaster',
              offers: e.url ? [{ type: 'Tickets', url: e.url }] : [],
            };
          }).filter(Boolean);
        } catch (err) {
          console.error(`TM lookup failed for ${artistName}:`, err.message);
          return [];
        }
      });

      const results = await Promise.all(promises);
      for (const batch of results) {
        liveEvents.push(...batch);
      }
    }

    // Sort by date
    liveEvents.sort((a, b) => {
      const da = a.event_date || '9999-12-31';
      const db = b.event_date || '9999-12-31';
      return da.localeCompare(db);
    });

    res.json(liveEvents);
  } catch (err) {
    console.error('Error getting live events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/search/live — search Ticketmaster for any keyword (not just collection artists)
router.get('/search/live', async (req, res) => {
  try {
    const TM_KEY = process.env.TICKETMASTER_API_KEY;
    const { q, city, stateCode, size = 20 } = req.query;

    if (!TM_KEY) {
      return res.json([]);
    }
    if (!q || q.trim().length < 2) {
      return res.status(400).json({ error: 'Search query (q) is required' });
    }

    const params = new URLSearchParams({
      apikey: TM_KEY,
      keyword: q.trim(),
      classificationName: 'music',
      sort: 'date,asc',
      size: String(Math.min(parseInt(size), 50)),
    });
    if (city) params.set('city', city);
    if (stateCode) params.set('stateCode', stateCode);

    const tmRes = await fetch(
      `https://app.ticketmaster.com/discovery/v2/events.json?${params}`,
      { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(10000) }
    );

    if (!tmRes.ok) {
      const errText = await tmRes.text();
      console.error('TM search error:', tmRes.status, errText);
      return res.json([]);
    }

    const data = await tmRes.json();
    const events = data?._embedded?.events || [];
    let idCounter = 200000;

    // Check which artists are in user's collection for badge
    const userId = req.user.id;
    const artistsResult = await query(
      'SELECT LOWER(name) AS name FROM oml_artists WHERE user_id = $1',
      [userId]
    );
    const collectionNames = new Set(artistsResult.rows.map(a => a.name));

    const results = events.map(e => {
      const venue = e._embedded?.venues?.[0] || {};
      const priceRanges = e.priceRanges || [];
      const minPrice = priceRanges.length > 0 ? Math.min(...priceRanges.map(p => p.min)) : null;
      const maxPrice = priceRanges.length > 0 ? Math.max(...priceRanges.map(p => p.max)) : null;
      const attractions = e._embedded?.attractions || [];
      const headliner = attractions[0]?.name || q;
      const openers = attractions.slice(1).map(a => a.name).join(', ');
      const images = e.images || [];
      const bestImage = images.find(img => img.ratio === '16_9' && img.width >= 640)
        || images.find(img => img.ratio === '16_9')
        || images[0];

      return {
        id: `tm-${idCounter++}`,
        tm_id: e.id,
        artist_name: headliner,
        title: e.name || `${headliner} live`,
        event_date: e.dates?.start?.localDate || null,
        start_time: e.dates?.start?.localTime || null,
        venue_name: venue.name || 'TBA',
        venue_city: venue.city?.name || '',
        venue_state: venue.state?.stateCode || '',
        venue_address: venue.address?.line1 || '',
        min_price: minPrice,
        max_price: maxPrice,
        total_available: null,
        in_collection: collectionNames.has(headliner.toLowerCase()),
        is_sold_out: e.dates?.status?.code === 'offsale',
        image_url: bestImage?.url || null,
        opener: openers || null,
        ticket_url: e.url,
        source: 'ticketmaster',
        offers: e.url ? [{ type: 'Tickets', url: e.url }] : [],
      };
    });

    res.json(results);
  } catch (err) {
    console.error('Error searching live events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/orders/mine — user's orders (MUST be before /:id)
router.get('/orders/mine', async (req, res) => {
  try {
    const userId = req.user.id;
    const result = await query(
      `SELECT o.*,
        e.title AS event_title, e.artist_name, e.event_date, e.start_time, e.doors_time, e.image_url AS event_image,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        vs.name AS section_name
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.id = o.event_section_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE o.user_id = $1
       ORDER BY e.event_date ASC`,
      [userId]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error getting orders:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/:id — single event with venue, sections, pricing
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    const eventRes = await query(
      `SELECT e.*,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image,
        v.seatmap_svg, v.parking_info, v.accessibility_info, v.website AS venue_website,
        v.phone AS venue_phone, v.slug AS venue_slug, v.age_policy AS venue_age_policy
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE e.id = $1`,
      [id]
    );

    if (eventRes.rows.length === 0) return res.status(404).json({ error: 'Event not found' });

    const sectionsRes = await query(
      `SELECT es.*, vs.name AS section_name, vs.section_type, vs.capacity AS section_capacity,
        vs.color AS section_color, vs.sort_order
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE es.event_id = $1
       ORDER BY vs.sort_order, es.price ASC`,
      [id]
    );

    res.json({
      ...eventRes.rows[0],
      sections: sectionsRes.rows,
    });
  } catch (err) {
    console.error('Error getting event:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/events — create event at a venue
router.post('/', async (req, res) => {
  try {
    const {
      venue_id, title, artist_name, event_type, event_date,
      doors_time, start_time, end_time, description, image_url,
      opener, age_restriction, sections,
    } = req.body;

    if (!venue_id || !title || !event_date) {
      return res.status(400).json({ error: 'venue_id, title, and event_date are required' });
    }

    const eventRes = await query(
      `INSERT INTO oml_events (venue_id, title, artist_name, event_type, event_date,
        doors_time, start_time, end_time, description, image_url, opener,
        age_restriction, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
      [venue_id, title, artist_name, event_type || 'concert', event_date,
       doors_time, start_time, end_time, description, image_url, opener,
       age_restriction, req.user.id]
    );

    const event = eventRes.rows[0];

    // Create section pricing if provided
    if (sections && sections.length > 0) {
      for (const s of sections) {
        await query(
          `INSERT INTO oml_event_sections (event_id, venue_section_id, price, fees, available, max_per_order)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [event.id, s.venue_section_id, s.price, s.fees || 0, s.available, s.max_per_order || 4]
        );
      }
    }

    res.status(201).json(event);
  } catch (err) {
    console.error('Error creating event:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/:id/pricing — transparent price breakdown for an event
router.get('/:id/pricing', async (req, res) => {
  try {
    const { id } = req.params;
    const sectionsRes = await query(
      `SELECT es.*, vs.name AS section_name, vs.section_type, vs.capacity AS section_capacity
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE es.event_id = $1 AND es.status = 'available'
       ORDER BY es.price ASC`,
      [id]
    );

    const breakdown = sectionsRes.rows.map(s => {
      const price = parseFloat(s.price);
      const omlFee = Math.min(Math.round(price * 0.07 * 100) / 100, 15.00);
      const tmComparison = Math.round(price * 1.28 * 100) / 100;
      return {
        section_id: s.id,
        section_name: s.section_name,
        section_type: s.section_type,
        listed_price: price,
        oml_service_fee: omlFee,
        artist_venue_receives: Math.round((price - omlFee) * 100) / 100,
        ticketmaster_would_charge: tmComparison,
        you_save: Math.round((tmComparison - price) * 100) / 100,
        available: s.available,
      };
    });

    res.json({
      event_id: parseInt(id),
      fee_philosophy: "What you see is what you pay. Our 7% service fee is already included in the listed price. No hidden fees. No surprises.",
      breakdown,
    });
  } catch (err) {
    console.error('Error getting pricing:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/events/:id/waitlist — join waitlist for sold-out show
router.post('/:id/waitlist', async (req, res) => {
  try {
    const eventId = req.params.id;
    const userId = req.user.id;
    const { event_section_id, quantity } = req.body;

    // Check if already on waitlist
    const existing = await query(
      'SELECT id FROM oml_waitlist WHERE user_id = $1 AND event_id = $2 AND status = $3',
      [userId, eventId, 'waiting']
    );
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Already on waitlist for this event' });
    }

    // Get position
    const posRes = await query(
      'SELECT COALESCE(MAX(position), 0) + 1 AS next_pos FROM oml_waitlist WHERE event_id = $1',
      [eventId]
    );
    const position = posRes.rows.length > 0 ? posRes.rows[0].next_pos : 1;

    const result = await query(
      `INSERT INTO oml_waitlist (user_id, event_id, event_section_id, quantity, position)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [userId, eventId, event_section_id || null, quantity || 2, position]
    );

    res.status(201).json({ ...result.rows[0], message: `You're #${position} on the waitlist` });
  } catch (err) {
    console.error('Error joining waitlist:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/:id/waitlist — check waitlist status
router.get('/:id/waitlist', async (req, res) => {
  try {
    const eventId = req.params.id;
    const userId = req.user.id;

    const myPos = await query(
      "SELECT * FROM oml_waitlist WHERE user_id = $1 AND event_id = $2 AND status IN ('waiting', 'offered')",
      [userId, eventId]
    );

    const totalWaiting = await query(
      "SELECT COUNT(*) as count FROM oml_waitlist WHERE event_id = $1 AND status = 'waiting'",
      [eventId]
    );

    res.json({
      on_waitlist: myPos.rows.length > 0,
      my_position: myPos.rows[0]?.position || null,
      my_status: myPos.rows[0]?.status || null,
      total_waiting: parseInt(totalWaiting.rows[0]?.count || 0),
    });
  } catch (err) {
    console.error('Error checking waitlist:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// DELETE /api/events/:id/waitlist — leave waitlist
router.delete('/:id/waitlist', async (req, res) => {
  try {
    await query(
      "UPDATE oml_waitlist SET status = 'cancelled' WHERE user_id = $1 AND event_id = $2 AND status = 'waiting'",
      [req.user.id, req.params.id]
    );
    res.json({ message: 'Removed from waitlist' });
  } catch (err) {
    console.error('Error leaving waitlist:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/events/:id/purchase — buy tickets
router.post('/:id/purchase', async (req, res) => {
  try {
    const eventId = req.params.id;
    const userId = req.user.id;
    const { event_section_id, quantity } = req.body;

    if (!event_section_id || !quantity || quantity < 1) {
      return res.status(400).json({ error: 'event_section_id and quantity are required' });
    }

    // Get section + event info
    const sectionRes = await query(
      `SELECT es.*, vs.name AS section_name, e.title AS event_title, e.artist_name, e.event_date,
        e.start_time, e.doors_time, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       JOIN oml_events e ON e.id = es.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE es.id = $1 AND es.event_id = $2`,
      [event_section_id, eventId]
    );

    if (sectionRes.rows.length === 0) return res.status(404).json({ error: 'Section not found' });

    const section = sectionRes.rows[0];

    if (quantity > section.max_per_order) {
      return res.status(400).json({ error: `Maximum ${section.max_per_order} tickets per order` });
    }
    if (quantity > section.available) {
      return res.status(400).json({ error: 'Not enough tickets available' });
    }

    // Generate confirmation code
    const confirmationCode = 'OML-' + Math.random().toString(36).substring(2, 8).toUpperCase();

    const priceEach = parseFloat(section.price);
    // OML transparent fee model: 7% service fee, capped at $15, INCLUDED in listed price
    const omlServiceFee = Math.min(Math.round(priceEach * 0.07 * 100) / 100, 15.00);
    const feesEach = 0; // No additional fees — fee is included in face value
    const artistVenueShare = Math.round((priceEach - omlServiceFee) * 100) / 100;
    const ticketmasterComparison = Math.round(priceEach * 1.28 * 100) / 100;
    const total = priceEach * quantity; // All-in price, no surprise fees

    // Create order
    const orderRes = await query(
      `INSERT INTO oml_orders (user_id, event_id, event_section_id, quantity, price_each, fees_each, total, confirmation_code)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [userId, eventId, event_section_id, quantity, priceEach, feesEach, total, confirmationCode]
    );

    // Decrease availability
    await query(
      'UPDATE oml_event_sections SET available = available - $1 WHERE id = $2',
      [quantity, event_section_id]
    );

    // Check if event is now sold out
    const availCheck = await query(
      'SELECT SUM(available) AS remaining FROM oml_event_sections WHERE event_id = $1',
      [eventId]
    );
    if (parseInt(availCheck.rows[0].remaining) === 0) {
      await query('UPDATE oml_events SET is_sold_out = true WHERE id = $1', [eventId]);
    }

    res.status(201).json({
      order: orderRes.rows[0],
      event: {
        title: section.event_title,
        artist_name: section.artist_name,
        event_date: section.event_date,
        start_time: section.start_time,
        doors_time: section.doors_time,
        venue_name: section.venue_name,
        venue_city: section.venue_city,
        venue_state: section.venue_state,
        section_name: section.section_name,
      },
      price_breakdown: {
        face_value: priceEach,
        oml_service_fee: omlServiceFee,
        venue_fee: 0,
        processing_fee: 0,
        total_per_ticket: priceEach,
        artist_venue_share: artistVenueShare,
        ticketmaster_comparison: ticketmasterComparison,
        you_saved: Math.round((ticketmasterComparison - priceEach) * quantity * 100) / 100,
        quantity: quantity,
        total: total,
      },
    });
  } catch (err) {
    console.error('Error purchasing tickets:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
