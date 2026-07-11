import { query } from '../db.js';

// ============================================================
// INDEPENDENT VENUE REGISTRY
//
// The small rooms — where scenes actually happen and where
// Rizzona's "face value, fair access" mission lives. This
// registry is permanent and grows over time; venues here are
// flagged independent and prioritized by the venue-direct
// ingestion sweep.
//
// Started with the San Francisco / Bay Area club circuit.
// ============================================================

const INDEPENDENT_VENUES = [
  // ─── SAN FRANCISCO ───
  { name: 'Bottom of the Hill', city: 'San Francisco', state: 'CA', capacity: 350, website: 'https://www.bottomofthehill.com' },
  { name: 'The Independent', city: 'San Francisco', state: 'CA', capacity: 500, website: 'https://www.theindependentsf.com' },
  { name: 'Great American Music Hall', city: 'San Francisco', state: 'CA', capacity: 470, website: 'https://gamh.com' },
  { name: "Bimbo's 365 Club", city: 'San Francisco', state: 'CA', capacity: 800, website: 'https://bimbos365club.com' },
  { name: 'The Chapel', city: 'San Francisco', state: 'CA', capacity: 450, website: 'https://thechapelsf.com' },
  { name: 'Rickshaw Stop', city: 'San Francisco', state: 'CA', capacity: 400, website: 'https://rickshawstop.com' },
  { name: 'DNA Lounge', city: 'San Francisco', state: 'CA', capacity: 800, website: 'https://www.dnalounge.com' },
  { name: 'Cafe du Nord', city: 'San Francisco', state: 'CA', capacity: 300, website: 'https://www.cafedunord.com' },
  { name: 'The Knockout', city: 'San Francisco', state: 'CA', capacity: 250, website: 'https://theknockoutsf.com' },
  { name: 'El Rio', city: 'San Francisco', state: 'CA', capacity: 250, website: 'https://www.elriosf.com' },
  { name: 'Thee Parkside', city: 'San Francisco', state: 'CA', capacity: 250, website: 'https://www.theeparkside.com' },
  { name: 'Brick & Mortar Music Hall', city: 'San Francisco', state: 'CA', capacity: 350, website: 'https://www.brickandmortarmusic.com' },
  { name: 'Neck of the Woods', city: 'San Francisco', state: 'CA', capacity: 350, website: 'https://www.neckofthewoodssf.com' },
  { name: 'The Great Northern', city: 'San Francisco', state: 'CA', capacity: 700, website: 'https://www.thegreatnorthernsf.com' },
  { name: 'Public Works', city: 'San Francisco', state: 'CA', capacity: 600, website: 'https://publicsf.com' },
  { name: 'Hotel Utah Saloon', city: 'San Francisco', state: 'CA', capacity: 100, website: 'https://www.hotelutah.com' },
  { name: 'The Makeout Room', city: 'San Francisco', state: 'CA', capacity: 200, website: 'https://www.makeoutroom.com' },

  // ─── EAST BAY ───
  { name: 'Freight & Salvage', city: 'Berkeley', state: 'CA', capacity: 500, website: 'https://thefreight.org' },
  { name: 'The New Parish', city: 'Oakland', state: 'CA', capacity: 500, website: 'https://thenewparish.com' },
  { name: 'Ivy Room', city: 'Albany', state: 'CA', capacity: 200, website: 'https://ivyroom.com' },
  { name: "Eli's Mile High Club", city: 'Oakland', state: 'CA', capacity: 150, website: 'https://www.elismilehigh.com' },
  { name: 'The UC Theatre', city: 'Berkeley', state: 'CA', capacity: 1400, website: 'https://www.theuctheatre.org' },
];

const slugify = (s) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 190);

export async function seedIndependentVenues() {
  let created = 0, updated = 0;
  for (const v of INDEPENDENT_VENUES) {
    const existing = await query(
      `SELECT id FROM oml_venues WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2)`,
      [v.name, v.city]
    );
    if (existing.rows.length > 0) {
      await query(
        `UPDATE oml_venues SET independent = true,
           website = COALESCE(website, $1), capacity = COALESCE(capacity, $2)
         WHERE id = $3`,
        [v.website, v.capacity, existing.rows[0].id]
      );
      updated++;
    } else {
      await query(
        `INSERT INTO oml_venues (name, slug, city, state, capacity, venue_type, website, independent)
         VALUES ($1, $2, $3, $4, $5, 'club', $6, true)
         ON CONFLICT (slug) DO UPDATE SET independent = true`,
        [v.name, `${slugify(v.name)}-${slugify(v.city)}`, v.city, v.state, v.capacity, v.website]
      );
      created++;
    }
  }
  console.log(`Independent venue registry: ${created} created, ${updated} updated (${INDEPENDENT_VENUES.length} total)`);
}
