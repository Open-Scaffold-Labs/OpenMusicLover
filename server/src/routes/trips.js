import { Router } from 'express';
import { query } from '../db.js';
import { cityCoords, roadMiles, driveHours, knownCities } from '../utils/geo.js';

const router = Router();

const MAX_TRIP_DAYS = 21;
const DRIVE_PENALTY_PER_HOUR = 8; // score cost of an hour behind the wheel

// GET /api/trips/cities — known starting cities for the planner UI
router.get('/cities', (req, res) => {
  res.json({ cities: knownCities().sort((a, b) => a.city.localeCompare(b.city)) });
});

// POST /api/trips/plan — build a multi-city, multi-night concert itinerary
//
// Body: {
//   start_city, start_state,        // where the trip begins
//   start_date, end_date,           // YYYY-MM-DD, inclusive
//   max_drive_hours,                // per-day drive cap (default 6)
//   return_home                     // include drive-home estimate (default true)
// }
//
// Picks one show per night from taste-scored events (same DNA scoring as
// /events/for-you), routing greedily: each night choose the best-scoring
// reachable show, penalized by drive time from the previous night's city.
router.post('/plan', async (req, res) => {
  try {
    const userId = req.user.id;
    const {
      start_city: startCity,
      start_state: startState,
      start_date: startDateRaw,
      end_date: endDateRaw,
      max_drive_hours: maxDriveRaw,
      return_home: returnHome = true,
    } = req.body || {};

    // ── Validate inputs ─────────────────────────────────────
    const startDate = new Date(`${startDateRaw}T00:00:00`);
    const endDate = new Date(`${endDateRaw}T00:00:00`);
    if (isNaN(startDate) || isNaN(endDate)) {
      return res.status(400).json({ error: 'start_date and end_date are required (YYYY-MM-DD)' });
    }
    if (endDate < startDate) {
      return res.status(400).json({ error: 'end_date must be on or after start_date' });
    }
    const tripDays = Math.round((endDate - startDate) / 86400000) + 1;
    if (tripDays > MAX_TRIP_DAYS) {
      return res.status(400).json({ error: `Trips are limited to ${MAX_TRIP_DAYS} days` });
    }

    const homeCoords = cityCoords(startCity, startState);
    if (!homeCoords) {
      return res.status(400).json({
        error: `Unknown starting city "${startCity || ''}". Pick a city from /api/trips/cities.`,
      });
    }

    const maxDriveHours = Math.min(Math.max(parseFloat(maxDriveRaw) || 6, 1), 14);

    // ── Build taste profile (mirrors /events/for-you) ───────
    const collectionRes = await query(
      `SELECT LOWER(a.name) AS name, a.genres FROM oml_artists a WHERE a.user_id = $1`,
      [userId]
    );
    const collectionNames = new Set(collectionRes.rows.map((r) => r.name));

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

    let tasteArtists = new Set();
    try {
      const tpRes = await query(
        'SELECT taste_profile FROM oml_user_settings WHERE user_id = $1',
        [userId]
      );
      if (tpRes.rows.length && tpRes.rows[0].taste_profile) {
        let tp = tpRes.rows[0].taste_profile;
        if (typeof tp === 'string') tp = JSON.parse(tp);
        if (tp.genre_dna) {
          for (const { genre, weight } of tp.genre_dna) {
            const key = genre.toLowerCase().trim();
            if (key) genreCounts[key] = (genreCounts[key] || 0) + weight * 0.5;
          }
        }
        if (tp.top_artists) {
          for (const a of tp.top_artists) tasteArtists.add(a.name.toLowerCase());
        }
      }
    } catch { /* taste profile is optional */ }

    const topGenres = Object.entries(genreCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 20)
      .map(([g]) => g);

    // ── Fetch candidate events in the date window ───────────
    const eventsRes = await query(
      `SELECT e.*, v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        v.address AS venue_address, v.image_url AS venue_image, v.venue_type,
        MIN(es.price) AS min_price, MAX(es.price) AS max_price,
        COALESCE(SUM(es.available), 0) AS total_available
       FROM oml_events e
       JOIN oml_venues v ON v.id = e.venue_id
       LEFT JOIN oml_event_sections es ON es.event_id = e.id AND es.status = 'available'
       WHERE e.event_date >= $1 AND e.event_date <= $2
         AND e.event_date >= CURRENT_DATE
         AND e.is_sold_out IS NOT TRUE
       GROUP BY e.id, v.id
       ORDER BY e.event_date ASC
       LIMIT 500`,
      [startDateRaw, endDateRaw]
    );

    // ── Enrich with catalog genres for scoring ──────────────
    const artistNames = [...new Set(eventsRes.rows.map((e) => e.artist_name).filter(Boolean))];
    const catalogGenres = {};
    if (artistNames.length > 0) {
      const placeholders = artistNames.map((_, i) => `$${i + 1}`).join(',');
      const catalogRes = await query(
        `SELECT LOWER(name) AS name, genre_tags, primary_genre
         FROM oml_catalog_artists
         WHERE LOWER(name) IN (${placeholders})`,
        artistNames.map((n) => n.toLowerCase())
      );
      for (const row of catalogRes.rows) {
        let tags = row.genre_tags;
        if (typeof tags === 'string') try { tags = JSON.parse(tags); } catch { tags = []; }
        catalogGenres[row.name] = {
          tags: Array.isArray(tags) ? tags.map((t) => t.toLowerCase()) : [],
          primary: (row.primary_genre || '').toLowerCase(),
        };
      }
    }

    // ── Score + geolocate candidates ────────────────────────
    const candidates = [];
    for (const event of eventsRes.rows) {
      const coords = cityCoords(event.venue_city, event.venue_state);
      if (!coords) continue; // can't route to unknown cities

      const artistLower = (event.artist_name || '').toLowerCase();
      let score = 0;
      let matchType = 'discovery';
      const reasons = [];

      if (collectionNames.has(artistLower)) {
        score += 100;
        matchType = 'collection';
        reasons.push('In your collection');
      }
      if (!collectionNames.has(artistLower) && tasteArtists.has(artistLower)) {
        score += 70;
        matchType = 'spotify';
        reasons.push('In your Spotify rotation');
      }

      const eventGenres = catalogGenres[artistLower];
      if (eventGenres && topGenres.length > 0) {
        const allEventGenres = [...eventGenres.tags, eventGenres.primary].filter(Boolean);
        let genreOverlap = 0;
        for (const eg of allEventGenres) {
          for (const ug of topGenres) {
            if (eg.includes(ug) || ug.includes(eg)) genreOverlap++;
          }
        }
        if (genreOverlap > 0) {
          score += Math.min(genreOverlap * 12, 60);
          if (matchType === 'discovery') matchType = 'genre';
          reasons.push(`${genreOverlap} genre${genreOverlap > 1 ? 's' : ''} you like`);
        }
      }

      if (event.total_available > 50) score += 3;
      if (score <= 0) continue; // only route to shows the user would care about

      candidates.push({
        ...event,
        coords,
        match_score: score,
        match_type: matchType,
        match_reasons: reasons,
        in_collection: collectionNames.has(artistLower),
      });
    }

    // Group candidates by date (YYYY-MM-DD)
    const byDate = {};
    for (const c of candidates) {
      const key = new Date(c.event_date).toISOString().slice(0, 10);
      (byDate[key] = byDate[key] || []).push(c);
    }

    // ── Greedy day-by-day routing ───────────────────────────
    const days = [];
    let position = homeCoords;
    let positionLabel = `${startCity}, ${(startState || '').toUpperCase()}`.replace(/, $/, '');
    const seenArtists = new Set(); // don't book the same artist twice
    let totalMiles = 0;
    let totalDriveHours = 0;

    for (let i = 0; i < tripDays; i++) {
      const date = new Date(startDate.getTime() + i * 86400000);
      const dateKey = date.toISOString().slice(0, 10);
      const options = (byDate[dateKey] || []).filter(
        (c) => !seenArtists.has((c.artist_name || '').toLowerCase())
      );

      let best = null;
      let bestNet = 0;
      for (const c of options) {
        const hours = driveHours(position, c.coords);
        if (hours > maxDriveHours) continue;
        const net = c.match_score - hours * DRIVE_PENALTY_PER_HOUR;
        if (net > bestNet) { bestNet = net; best = { ...c, driveH: hours }; }
      }

      if (best) {
        const miles = Math.round(roadMiles(position, best.coords));
        const hours = Math.round(best.driveH * 10) / 10;
        totalMiles += miles;
        totalDriveHours += hours;
        const { coords, driveH, ...event } = best;
        days.push({
          date: dateKey,
          type: 'show',
          drive: { from: positionLabel, miles, hours },
          event,
        });
        position = best.coords;
        positionLabel = `${best.venue_city}, ${best.venue_state}`;
        seenArtists.add((best.artist_name || '').toLowerCase());
      } else {
        days.push({ date: dateKey, type: 'rest', location: positionLabel });
      }
    }

    // Optional drive-home leg
    let homeLeg = null;
    if (returnHome) {
      const miles = Math.round(roadMiles(position, homeCoords));
      if (miles > 5) {
        const hours = Math.round(driveHours(position, homeCoords) * 10) / 10;
        totalMiles += miles;
        totalDriveHours += hours;
        homeLeg = { from: positionLabel, to: `${startCity}`, miles, hours };
      }
    }

    const shows = days.filter((d) => d.type === 'show');
    res.json({
      trip: {
        start: { city: startCity, state: startState },
        start_date: startDateRaw,
        end_date: endDateRaw,
        max_drive_hours: maxDriveHours,
        days,
        return_home: homeLeg,
        stats: {
          nights: tripDays,
          shows: shows.length,
          cities: [...new Set(shows.map((d) => `${d.event.venue_city}, ${d.event.venue_state}`))],
          total_miles: Math.round(totalMiles),
          total_drive_hours: Math.round(totalDriveHours * 10) / 10,
          est_ticket_cost: shows.reduce((sum, d) => sum + (parseFloat(d.event.min_price) || 0), 0),
        },
      },
      profile: {
        collection_size: collectionRes.rows.length,
        top_genres: topGenres.slice(0, 8),
        candidates_considered: candidates.length,
      },
    });
  } catch (err) {
    console.error('Error planning trip:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
