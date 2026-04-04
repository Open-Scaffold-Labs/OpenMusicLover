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

// GET /api/events/for-you — smart event recommendations using collection + genre DNA + SoundDNA
router.get('/for-you', async (req, res) => {
  try {
    const userId = req.user.id;
    const { state, city, limit: queryLimit = 50 } = req.query;
    const maxResults = Math.min(parseInt(queryLimit), 100);

    // 1. Get user's collection artists + their genres
    const collectionRes = await query(
      `SELECT LOWER(a.name) AS name, a.genres
       FROM oml_artists a WHERE a.user_id = $1`,
      [userId]
    );
    const collectionNames = new Set(collectionRes.rows.map(r => r.name));

    // Build user genre profile from collection
    const genreCounts = {};
    for (const row of collectionRes.rows) {
      let genres = row.genres;
      if (typeof genres === 'string') try { genres = JSON.parse(genres); } catch { genres = []; }
      if (Array.isArray(genres)) {
        for (const g of genres) {
          const key = g.toLowerCase().trim();
          if (key) genreCounts[key] = (genreCounts[key] || 0) + 1;
        }
      }
    }

    // Supplement with Spotify taste profile if available
    let tasteArtists = new Set();
    try {
      const tpRes = await query(
        'SELECT taste_profile FROM oml_user_settings WHERE user_id = $1',
        [userId]
      );
      if (tpRes.rows.length && tpRes.rows[0].taste_profile) {
        let tp = tpRes.rows[0].taste_profile;
        if (typeof tp === 'string') tp = JSON.parse(tp);
        // Merge Spotify genre DNA into genre counts (weighted lower than collection)
        if (tp.genre_dna) {
          for (const { genre, weight } of tp.genre_dna) {
            const key = genre.toLowerCase().trim();
            if (key) genreCounts[key] = (genreCounts[key] || 0) + weight * 0.5;
          }
        }
        // Track Spotify top artists for additional matching
        if (tp.top_artists) {
          for (const a of tp.top_artists) {
            tasteArtists.add(a.name.toLowerCase());
          }
        }
      }
    } catch { /* taste profile is optional */ }

    const topGenres = Object.entries(genreCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([g]) => g);

    // 2. Fetch upcoming events with venue info
    let locationFilter = '';
    const evParams = [];
    if (state) { evParams.push(state); locationFilter += ` AND v.state = $${evParams.length}`; }
    if (city) { evParams.push(`%${city}%`); locationFilter += ` AND v.city ILIKE $${evParams.length}`; }

    const eventsRes = await query(
      `SELECT e.*, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image, v.venue_type,
        MIN(es.price) AS min_price, MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
       WHERE e.event_date >= CURRENT_DATE AND e.is_sold_out IS NOT TRUE
       ${locationFilter}
       GROUP BY e.id, v.id
       ORDER BY e.event_date ASC
       LIMIT 200`,
      evParams
    );

    // 3. Enrich events with catalog genre data for scoring
    const artistNames = [...new Set(eventsRes.rows.map(e => e.artist_name).filter(Boolean))];
    let catalogGenres = {};
    if (artistNames.length > 0) {
      const placeholders = artistNames.map((_, i) => `$${i + 1}`).join(',');
      const catalogRes = await query(
        `SELECT LOWER(name) AS name, genre_tags, primary_genre
         FROM oml_catalog_artists
         WHERE LOWER(name) IN (${placeholders})`,
        artistNames.map(n => n.toLowerCase())
      );
      for (const row of catalogRes.rows) {
        let tags = row.genre_tags;
        if (typeof tags === 'string') try { tags = JSON.parse(tags); } catch { tags = []; }
        catalogGenres[row.name] = {
          tags: Array.isArray(tags) ? tags.map(t => t.toLowerCase()) : [],
          primary: (row.primary_genre || '').toLowerCase(),
        };
      }
    }

    // 4. Score each event
    const scored = eventsRes.rows.map(event => {
      const artistLower = (event.artist_name || '').toLowerCase();
      let score = 0;
      let matchType = 'discovery';
      const reasons = [];

      // Tier 1: Direct collection match (highest priority)
      if (collectionNames.has(artistLower)) {
        score += 100;
        matchType = 'collection';
        reasons.push('In your collection');
      }

      // Tier 1.5: Spotify taste match (not in collection but in Spotify top artists)
      if (!collectionNames.has(artistLower) && tasteArtists.has(artistLower)) {
        score += 70;
        matchType = 'spotify';
        reasons.push('In your Spotify rotation');
      }

      // Tier 2: Genre overlap with user profile
      const eventGenres = catalogGenres[artistLower];
      if (eventGenres && topGenres.length > 0) {
        const allEventGenres = [...eventGenres.tags, eventGenres.primary].filter(Boolean);
        let genreOverlap = 0;
        for (const eg of allEventGenres) {
          for (const ug of topGenres) {
            if (eg.includes(ug) || ug.includes(eg)) {
              genreOverlap++;
            }
          }
        }
        if (genreOverlap > 0) {
          const genreScore = Math.min(genreOverlap * 12, 60);
          score += genreScore;
          if (matchType === 'discovery') matchType = 'genre';
          reasons.push(`${genreOverlap} genre${genreOverlap > 1 ? 's' : ''} you like`);
        }
      }

      // Tier 3: Proximity bonus (sooner events get a small boost)
      const daysAway = Math.max(1, Math.ceil((new Date(event.event_date) - new Date()) / 86400000));
      if (daysAway <= 14) score += 10;
      else if (daysAway <= 30) score += 5;

      // Tier 4: Availability bonus (not almost sold out)
      if (event.total_available > 50) score += 3;

      return {
        ...event,
        match_score: score,
        match_type: matchType,
        match_reasons: reasons,
        in_collection: collectionNames.has(artistLower),
      };
    });

    // 5. Filter out zero-score events, sort by score then date
    const results = scored
      .filter(e => e.match_score > 0)
      .sort((a, b) => b.match_score - a.match_score || new Date(a.event_date) - new Date(b.event_date))
      .slice(0, maxResults);

    res.json({
      events: results,
      profile: {
        collection_size: collectionRes.rows.length,
        top_genres: topGenres.slice(0, 8),
        match_counts: {
          collection: results.filter(e => e.match_type === 'collection').length,
          spotify: results.filter(e => e.match_type === 'spotify').length,
          genre: results.filter(e => e.match_type === 'genre').length,
          discovery: results.filter(e => e.match_type === 'discovery').length,
        },
      },
    });
  } catch (err) {
    console.error('Error getting personalized events:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/events/trending — popular upcoming events (no personalization)
router.get('/trending', async (req, res) => {
  try {
    const { state, limit: queryLimit = 20 } = req.query;
    const params = [];
    let stateFilter = '';
    if (state) { params.push(state); stateFilter = `AND v.state = $${params.length}`; }

    params.push(Math.min(parseInt(queryLimit), 50));
    const result = await query(
      `SELECT e.*, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.image_url AS venue_image, v.venue_type, v.capacity AS venue_capacity,
        MIN(es.price) AS min_price, MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available,
        (SELECT COUNT(*) FROM oml_orders o WHERE o.event_id = e.id AND o.status = 'confirmed') AS tickets_sold
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
       WHERE e.event_date >= CURRENT_DATE AND e.is_sold_out IS NOT TRUE
       ${stateFilter}
       GROUP BY e.id, v.id
       ORDER BY tickets_sold DESC, e.event_date ASC
       LIMIT $${params.length}`,
      params
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Error getting trending events:', err);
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

    // Notify collection holders about new event
    try {
      const { artist_name } = req.body;
      if (artist_name) {
        const collectors = await query(
          `SELECT DISTINCT a.user_id FROM oml_artists a
           WHERE LOWER(a.name) = LOWER($1) AND a.user_id != $2`,
          [artist_name, req.user.id]
        );
        if (collectors.rows.length > 0) {
          const values = collectors.rows.map((c, i) =>
            `($${i*5+1}, $${i*5+2}, $${i*5+3}, $${i*5+4}, $${i*5+5})`
          ).join(',');
          const params = collectors.rows.flatMap(c => [
            c.user_id, 'for_you_event',
            `New show: ${artist_name}!`,
            `${artist_name} just announced a show. Check it out!`,
            '/events'
          ]);
          await query(
            `INSERT INTO oml_notifications (user_id, type, title, message, link) VALUES ${values}`,
            params
          );
        }
      }
    } catch (e) { /* best effort */ }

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

    // Notify user of successful purchase
    try {
      await query(
        `INSERT INTO oml_notifications (user_id, type, title, message, link)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, 'purchase_confirmed',
         `You're going! ${section.artist_name || section.event_title}`,
         `${quantity} ticket(s) secured. Confirmation: ${confirmationCode}`,
         '/tickets']
      );
    } catch (e) { /* best effort */ }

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
