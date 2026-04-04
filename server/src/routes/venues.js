import { Router } from 'express';
import { query } from '../db.js';

const router = Router();

// Helper: fetch venue info + image from Wikipedia
async function fetchVenueWikipedia(venueName, city) {
  try {
    // Try with city qualifier first for disambiguation
    const searchTerms = [`${venueName} ${city || ''}`.trim(), venueName];
    for (const term of searchTerms) {
      const encoded = encodeURIComponent(term);
      const res = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encoded}`);
      if (!res.ok) continue;
      const data = await res.json();
      if (data.type === 'disambiguation' || data.type === 'not_found') continue;

      // Verify it's about a venue/arena/theater
      const extract = (data.extract || '').toLowerCase();
      const isVenue = ['arena', 'stadium', 'theater', 'theatre', 'venue', 'amphitheater',
        'amphitheatre', 'concert', 'hall', 'pavilion', 'center', 'centre', 'club',
        'auditorium', 'coliseum', 'garden', 'ballpark', 'field'].some(kw => extract.includes(kw));

      if (isVenue || data.thumbnail?.source) {
        // Get a higher-res image
        let imageUrl = data.thumbnail?.source || null;
        if (imageUrl) {
          imageUrl = imageUrl.replace(/\/\d+px-/, '/800px-');
        }
        return {
          description: data.extract || null,
          image: imageUrl,
          wikipedia_url: data.content_urls?.desktop?.page || null,
        };
      }
    }
    return { description: null, image: null, wikipedia_url: null };
  } catch (error) {
    console.error('Error fetching venue Wikipedia:', error);
    return { description: null, image: null, wikipedia_url: null };
  }
}

// Helper: try Unsplash-style search for venue photos via Wikipedia Commons
async function fetchVenueImage(venueName, city) {
  try {
    // Use Wikipedia's image search as a backup
    const searchTerm = `${venueName} ${city || ''}`.trim();
    const encoded = encodeURIComponent(searchTerm);
    const res = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encoded}&srnamespace=6&srlimit=3&format=json&origin=*`
    );
    if (!res.ok) return null;
    const data = await res.json();
    const results = data?.query?.search || [];

    for (const result of results) {
      const title = result.title;
      if (!title.match(/\.(jpg|jpeg|png)$/i)) continue;

      // Get image URL from Commons
      const imgRes = await fetch(
        `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(title)}&prop=imageinfo&iiprop=url&iiurlwidth=800&format=json&origin=*`
      );
      if (!imgRes.ok) continue;
      const imgData = await imgRes.json();
      const pages = imgData?.query?.pages || {};
      for (const page of Object.values(pages)) {
        const thumbUrl = page?.imageinfo?.[0]?.thumburl;
        if (thumbUrl) return thumbUrl;
      }
    }
    return null;
  } catch (error) {
    console.error('Error fetching venue image from Commons:', error);
    return null;
  }
}

// GET /api/venues — list all venues with section counts and pagination
// Query params: ?city= ?state= ?venue_type= ?search= ?limit=50 ?offset=0
router.get('/', async (req, res) => {
  try {
    const { city, state, venue_type, search, limit = 50, offset = 0 } = req.query;
    const parsedLimit = Math.min(parseInt(limit) || 50, 1000);
    const parsedOffset = Math.max(parseInt(offset) || 0, 0);

    let sql = `
      SELECT v.*,
        COUNT(vs.id) AS section_count,
        COALESCE(SUM(vs.capacity), 0) AS total_capacity
      FROM oml_venues v
      LEFT JOIN oml_venue_sections vs ON vs.venue_id = v.id
    `;
    const conditions = [];
    const params = [];

    if (city) { params.push(city); conditions.push(`v.city ILIKE $${params.length}`); }
    if (state) { params.push(state); conditions.push(`v.state = $${params.length}`); }
    if (venue_type) { params.push(venue_type); conditions.push(`v.venue_type = $${params.length}`); }
    if (search) {
      params.push(`%${search}%`);
      conditions.push(`(v.name ILIKE $${params.length} OR v.city ILIKE $${params.length} OR v.address ILIKE $${params.length})`);
    }

    if (conditions.length > 0) sql += ` WHERE ${conditions.join(' AND ')}`;
    sql += ` GROUP BY v.id ORDER BY v.name ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(parsedLimit, parsedOffset);

    const result = await query(sql, params);
    res.json({
      data: result.rows,
      pagination: {
        limit: parsedLimit,
        offset: parsedOffset,
        count: result.rows.length
      }
    });
  } catch (err) {
    console.error('Error listing venues:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// GET /api/venues/:id — single venue with sections + upcoming events
// Auto-enriches venue image + description from Wikipedia on first view
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const venueRes = await query('SELECT * FROM oml_venues WHERE id = $1', [id]);
    if (venueRes.rows.length === 0) return res.status(404).json({ error: 'Venue not found' });

    let venue = venueRes.rows[0];

    // Auto-enrich: if missing image or description, try Wikipedia
    const needsImage = !venue.image_url || venue.image_url.includes('unsplash.com/photo-');
    const needsDescription = !venue.description;

    if (needsImage || needsDescription) {
      try {
        const wikiData = await fetchVenueWikipedia(venue.name, venue.city);

        let newImage = venue.image_url;
        let newDescription = venue.description;

        if (needsImage && wikiData.image) {
          newImage = wikiData.image;
        } else if (needsImage && !wikiData.image) {
          // Try Commons as fallback
          const commonsImage = await fetchVenueImage(venue.name, venue.city);
          if (commonsImage) newImage = commonsImage;
        }

        if (needsDescription && wikiData.description) {
          newDescription = wikiData.description;
        }

        // Update if we got anything new
        if ((newImage !== venue.image_url) || (newDescription !== venue.description)) {
          const updateRes = await query(
            `UPDATE oml_venues SET
              image_url = COALESCE($2, image_url),
              description = COALESCE($3, description),
              updated_at = NOW()
            WHERE id = $1 RETURNING *`,
            [id, newImage, newDescription]
          );
          if (updateRes.rows.length > 0) venue = updateRes.rows[0];
        }
      } catch (enrichErr) {
        console.error('Venue enrichment error (non-fatal):', enrichErr);
      }
    }

    const sectionsRes = await query(
      'SELECT * FROM oml_venue_sections WHERE venue_id = $1 ORDER BY sort_order, name',
      [id]
    );

    const eventsRes = await query(
      `SELECT e.*, COUNT(o.id) AS tickets_sold
       FROM oml_events e
       LEFT JOIN oml_orders o ON o.event_id = e.id AND o.status = 'confirmed'
       WHERE e.venue_id = $1 AND e.event_date >= CURRENT_DATE
       GROUP BY e.id
       ORDER BY e.event_date ASC
       LIMIT 20`,
      [id]
    );

    res.json({
      ...venue,
      sections: sectionsRes.rows,
      upcomingEvents: eventsRes.rows,
    });
  } catch (err) {
    console.error('Error getting venue:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/venues — create venue
router.post('/', async (req, res) => {
  try {
    const {
      name, city, state, country, address, zip, lat, lng,
      capacity, venue_type, description, image_url, seatmap_svg,
      website, phone, parking_info, accessibility_info, age_policy,
      sections,
    } = req.body;

    if (!name) return res.status(400).json({ error: 'Name is required' });

    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

    const venueRes = await query(
      `INSERT INTO oml_venues (name, slug, city, state, country, address, zip, lat, lng,
        capacity, venue_type, description, image_url, seatmap_svg,
        website, phone, parking_info, accessibility_info, age_policy)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
       RETURNING *`,
      [name, slug, city, state, country || 'US', address, zip, lat, lng,
       capacity, venue_type || 'arena', description, image_url, seatmap_svg,
       website, phone, parking_info, accessibility_info, age_policy]
    );

    // Create sections if provided
    if (sections && sections.length > 0) {
      for (let i = 0; i < sections.length; i++) {
        const s = sections[i];
        await query(
          `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, row_count, seats_per_row, color, sort_order, description)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [venueRes.rows[0].id, s.name, s.section_type || 'seated', s.capacity || 0,
           s.row_count, s.seats_per_row, s.color, i, s.description]
        );
      }
    }

    res.status(201).json(venueRes.rows[0]);
  } catch (err) {
    console.error('Error creating venue:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// PUT /api/venues/:id — update venue
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name, city, state, country, address, zip, lat, lng,
      capacity, venue_type, description, image_url, seatmap_svg,
      website, phone, parking_info, accessibility_info, age_policy,
    } = req.body;

    const result = await query(
      `UPDATE oml_venues SET
        name = COALESCE($1, name), city = COALESCE($2, city), state = COALESCE($3, state),
        country = COALESCE($4, country), address = COALESCE($5, address), zip = COALESCE($6, zip),
        lat = COALESCE($7, lat), lng = COALESCE($8, lng), capacity = COALESCE($9, capacity),
        venue_type = COALESCE($10, venue_type), description = COALESCE($11, description),
        image_url = COALESCE($12, image_url), seatmap_svg = COALESCE($13, seatmap_svg),
        website = COALESCE($14, website), phone = COALESCE($15, phone),
        parking_info = COALESCE($16, parking_info), accessibility_info = COALESCE($17, accessibility_info),
        age_policy = COALESCE($18, age_policy), updated_at = NOW()
       WHERE id = $19 RETURNING *`,
      [name, city, state, country, address, zip, lat, lng, capacity,
       venue_type, description, image_url, seatmap_svg, website, phone,
       parking_info, accessibility_info, age_policy, id]
    );

    if (result.rows.length === 0) return res.status(404).json({ error: 'Venue not found' });
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Error updating venue:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// POST /api/venues/:id/sections — add section to venue
router.post('/:id/sections', async (req, res) => {
  try {
    const { id } = req.params;
    const { name, section_type, capacity, row_count, seats_per_row, color, sort_order, description } = req.body;
    if (!name) return res.status(400).json({ error: 'Section name is required' });

    const result = await query(
      `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, row_count, seats_per_row, color, sort_order, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [id, name, section_type || 'seated', capacity || 0, row_count, seats_per_row, color, sort_order || 0, description]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('Error adding section:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// ─── POST /api/venues/:id/enrich ────────────────────────────────
// Enrich venue with business-level data (Vibe Prospecting integration point)
// Pulls capacity estimates, revenue class, website, social links, and business type
// When Vibe Prospecting MCP is connected, this swaps in real firmographic data
router.post('/:id/enrich', async (req, res) => {
  try {
    const { id } = req.params;
    const venueRes = await query('SELECT * FROM oml_venues WHERE id = $1', [id]);
    if (venueRes.rows.length === 0) return res.status(404).json({ error: 'Venue not found' });

    const venue = venueRes.rows[0];

    // Estimate business data from what we know
    // In production, this calls Vibe Prospecting MCP for real firmographics
    const capacityNum = parseInt(venue.capacity) || 0;
    const revenueClass = capacityNum > 15000 ? 'enterprise' :
                         capacityNum > 5000 ? 'mid-market' :
                         capacityNum > 1000 ? 'small-business' : 'micro';

    const businessData = {
      venue_id: venue.id,
      name: venue.name,
      business_type: venue.venue_type || 'venue',
      capacity_tier: revenueClass,
      estimated_capacity: capacityNum || null,
      city: venue.city,
      state: venue.state,
      website: venue.website || null,
      phone: venue.phone || null,
      parking_available: !!venue.parking_info,
      accessible: !!venue.accessibility_info,
      age_policy: venue.age_policy || 'all_ages',
      enrichment_source: 'internal',
      enriched_at: new Date().toISOString(),
    };

    // Try Wikipedia for additional data if description is missing
    if (!venue.description) {
      try {
        const wikiData = await fetchVenueWikipedia(venue.name, venue.city);
        if (wikiData.description) {
          businessData.description = wikiData.description;
          businessData.wikipedia_url = wikiData.wikipedia_url;
          // Persist the description
          await query(
            `UPDATE oml_venues SET description = $2, updated_at = NOW() WHERE id = $1`,
            [id, wikiData.description]
          );
        }
        if (wikiData.image && (!venue.image_url || venue.image_url.includes('unsplash.com'))) {
          businessData.image_url = wikiData.image;
          await query(
            `UPDATE oml_venues SET image_url = $2, updated_at = NOW() WHERE id = $1`,
            [id, wikiData.image]
          );
        }
      } catch (wikiErr) {
        console.error('Wikipedia enrichment error (non-fatal):', wikiErr);
      }
    }

    // Count upcoming events at this venue
    const eventsCount = await query(
      `SELECT COUNT(*) AS upcoming FROM oml_events WHERE venue_id = $1 AND event_date >= CURRENT_DATE`,
      [id]
    );
    businessData.upcoming_events = parseInt(eventsCount.rows[0]?.upcoming || 0);

    // Revenue estimate from ticket sales
    const revenueEst = await query(
      `SELECT COALESCE(SUM(o.total_amount), 0) AS revenue, COUNT(o.id) AS orders
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       WHERE e.venue_id = $1 AND o.status = 'confirmed'`,
      [id]
    );
    businessData.ticket_revenue = parseFloat(revenueEst.rows[0]?.revenue || 0);
    businessData.total_orders = parseInt(revenueEst.rows[0]?.orders || 0);

    res.json(businessData);
  } catch (err) {
    console.error('Error enriching venue:', err);
    res.status(500).json({ error: 'Failed to enrich venue' });
  }
});

export default router;
