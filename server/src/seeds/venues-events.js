import { query } from '../db.js';

export async function seedVenuesAndEvents() {
  try {
    // Check if venues already seeded
    const existing = await query('SELECT COUNT(*) FROM oml_venues');
    if (parseInt(existing.rows[0].count) > 0) return;

    console.log('Seeding venues and events...');

    // ─── VENUES ───
    const venues = [
      {
        name: 'Chase Center',
        slug: 'chase-center',
        city: 'San Francisco', state: 'CA', address: '1 Warriors Way', zip: '94158',
        lat: 37.7680, lng: -122.3877,
        capacity: 18064, venue_type: 'arena',
        description: 'State-of-the-art arena in Mission Bay, home of the Golden State Warriors. Hosts world-class concerts, sports, and events.',
        image_url: 'https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?w=800',
        website: 'https://www.chasecenter.com', age_policy: 'All Ages',
        parking_info: 'Parking available in Lot A ($40) and Lot B ($50). Public transit recommended via T-Third Muni line.',
        accessibility_info: 'Fully ADA accessible. Wheelchair seating in all levels. Assistive listening devices available at Guest Services.',
        sections: [
          { name: 'Floor GA', section_type: 'standing', capacity: 3000, color: '#EF4444' },
          { name: 'Lower Bowl', section_type: 'seated', capacity: 5000, row_count: 30, seats_per_row: 20, color: '#F59E0B' },
          { name: 'Club Level', section_type: 'seated', capacity: 2500, row_count: 15, seats_per_row: 18, color: '#8B5CF6' },
          { name: 'Upper Bowl', section_type: 'seated', capacity: 6000, row_count: 25, seats_per_row: 24, color: '#3B82F6' },
          { name: 'Suites', section_type: 'suite', capacity: 1564, color: '#10B981' },
        ],
      },
      {
        name: 'Brooklyn Steel',
        slug: 'brooklyn-steel',
        city: 'Brooklyn', state: 'NY', address: '319 Frost St', zip: '11222',
        lat: 40.7168, lng: -73.9366,
        capacity: 1800, venue_type: 'club',
        description: 'Industrial-chic music venue in Williamsburg, Brooklyn. Standing room with excellent sightlines and sound.',
        image_url: 'https://images.unsplash.com/photo-1501386761578-eac5c94b800a?w=800',
        website: 'https://www.bfrg.net/brooklyn-steel', age_policy: 'All Ages unless noted',
        parking_info: 'Street parking available. Nearest subway: L train to Graham Avenue.',
        accessibility_info: 'ADA accessible entrance on Frost St. Elevated viewing platform available.',
        sections: [
          { name: 'General Admission', section_type: 'standing', capacity: 1600, color: '#3B82F6' },
          { name: 'VIP Balcony', section_type: 'seated', capacity: 200, row_count: 5, seats_per_row: 40, color: '#8B5CF6' },
        ],
      },
      {
        name: 'Bowery Ballroom',
        slug: 'bowery-ballroom',
        city: 'New York', state: 'NY', address: '6 Delancey St', zip: '10002',
        lat: 40.7204, lng: -73.9936,
        capacity: 575, venue_type: 'club',
        description: 'Legendary Lower East Side venue. Three floors of live music since 1997. Known for intimate shows and incredible acoustics.',
        image_url: 'https://images.unsplash.com/photo-1524368535928-5b5e00ddc76b?w=800',
        website: 'https://www.boweryballroom.com', age_policy: '18+ unless noted',
        parking_info: 'No dedicated parking. Street parking and nearby garages. Subway: J/M/Z to Bowery.',
        accessibility_info: 'Main floor ADA accessible. Elevator to mezzanine available upon request.',
        sections: [
          { name: 'Main Floor', section_type: 'standing', capacity: 400, color: '#3B82F6' },
          { name: 'Mezzanine', section_type: 'seated', capacity: 175, row_count: 5, seats_per_row: 35, color: '#F59E0B' },
        ],
      },
      {
        name: 'Madison Square Garden',
        slug: 'madison-square-garden',
        city: 'New York', state: 'NY', address: '4 Pennsylvania Plaza', zip: '10001',
        lat: 40.7505, lng: -73.9934,
        capacity: 20789, venue_type: 'arena',
        description: 'The World\'s Most Famous Arena. Iconic venue hosting concerts, sports, and events since 1968.',
        image_url: 'https://images.unsplash.com/photo-1608732449685-c1b6d2afee5e?w=800',
        website: 'https://www.msg.com', age_policy: 'All Ages',
        parking_info: 'Multiple garages nearby on 31st-33rd St. Direct access via Penn Station (LIRR, NJ Transit, Amtrak, 1/2/3/A/C/E).',
        accessibility_info: 'Fully ADA accessible. Wheelchair and companion seating in all levels. Assistive listening available.',
        sections: [
          { name: 'Floor GA', section_type: 'standing', capacity: 5000, color: '#EF4444' },
          { name: 'Lower Bowl 100s', section_type: 'seated', capacity: 5500, row_count: 22, seats_per_row: 25, color: '#F59E0B' },
          { name: 'Mid-Level 200s', section_type: 'seated', capacity: 4500, row_count: 18, seats_per_row: 22, color: '#8B5CF6' },
          { name: 'Upper Deck 300s', section_type: 'seated', capacity: 4000, row_count: 16, seats_per_row: 24, color: '#3B82F6' },
          { name: 'Suites', section_type: 'suite', capacity: 1789, color: '#10B981' },
        ],
      },
      {
        name: 'The Fillmore',
        slug: 'the-fillmore',
        city: 'San Francisco', state: 'CA', address: '1805 Geary Blvd', zip: '94115',
        lat: 37.7841, lng: -122.4330,
        capacity: 1315, venue_type: 'club',
        description: 'Historic San Francisco music venue since the 1960s. Famous for its psychedelic poster art and tradition of free apples.',
        image_url: 'https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?w=800',
        website: 'https://www.livenation.com/venue/KovZpZAE6eAA/the-fillmore-events', age_policy: 'All Ages',
        parking_info: 'Street parking. Garage at Japan Center. Bus lines 22, 38.',
        accessibility_info: 'ADA accessible main floor. Elevator to balcony. Accessible restrooms.',
        sections: [
          { name: 'Main Floor', section_type: 'standing', capacity: 1000, color: '#3B82F6' },
          { name: 'Balcony', section_type: 'seated', capacity: 315, row_count: 8, seats_per_row: 40, color: '#F59E0B' },
        ],
      },
      {
        name: 'Red Rocks Amphitheatre',
        slug: 'red-rocks-amphitheatre',
        city: 'Morrison', state: 'CO', address: '18300 W Alameda Pkwy', zip: '80465',
        lat: 39.6654, lng: -105.2057,
        capacity: 9525, venue_type: 'amphitheatre',
        description: 'Naturally formed outdoor amphitheatre between two massive red sandstone monoliths. One of the world\'s most iconic concert venues.',
        image_url: 'https://images.unsplash.com/photo-1506157786151-b8491531f063?w=800',
        website: 'https://www.redrocksonline.com', age_policy: 'All Ages',
        parking_info: 'Free parking in upper and lower lots. Shuttle service available from downtown Denver.',
        accessibility_info: 'ADA accessible seating in Row 1. Shuttle from parking available. Note: venue has steep terrain.',
        sections: [
          { name: 'General Admission', section_type: 'seated', capacity: 9000, row_count: 70, seats_per_row: 130, color: '#EF4444' },
          { name: 'VIP Box', section_type: 'suite', capacity: 525, color: '#10B981' },
        ],
      },
      {
        name: 'Terminal 5',
        slug: 'terminal-5',
        city: 'New York', state: 'NY', address: '610 W 56th St', zip: '10019',
        lat: 40.7699, lng: -73.9929,
        capacity: 3000, venue_type: 'club',
        description: 'Multi-level venue in Hell\'s Kitchen with three floors of standing room and great balcony views.',
        image_url: 'https://images.unsplash.com/photo-1459749411175-04bf5292ceea?w=800',
        website: 'https://terminal5nyc.com', age_policy: 'All Ages unless noted',
        parking_info: 'Street parking. Several garages on 10th/11th Ave. Subway: A/C/B/D/1 to Columbus Circle.',
        accessibility_info: 'ADA accessible ground floor. Elevator to upper levels. Accessible restrooms on all floors.',
        sections: [
          { name: 'GA Floor', section_type: 'standing', capacity: 2000, color: '#3B82F6' },
          { name: 'GA Balcony', section_type: 'seated', capacity: 700, row_count: 10, seats_per_row: 70, color: '#F59E0B' },
          { name: 'VIP Mezzanine', section_type: 'seated', capacity: 300, row_count: 6, seats_per_row: 50, color: '#8B5CF6' },
        ],
      },
      {
        name: 'The Greek Theatre',
        slug: 'the-greek-theatre',
        city: 'Berkeley', state: 'CA', address: '2001 Gayley Rd', zip: '94720',
        lat: 37.8739, lng: -122.2536,
        capacity: 8500, venue_type: 'amphitheatre',
        description: 'Gorgeous outdoor amphitheatre in the hills of UC Berkeley. Classic Bay Area concert experience under the stars.',
        image_url: 'https://images.unsplash.com/photo-1429962714451-bb934ecdc4ec?w=800',
        website: 'https://thegreekberkeley.com', age_policy: 'All Ages',
        parking_info: 'Limited on-site parking ($30). Residential street parking nearby. AC Transit bus lines.',
        accessibility_info: 'ADA seating in reserved sections. Accessible drop-off at venue entrance.',
        sections: [
          { name: 'Orchestra Pit', section_type: 'standing', capacity: 1500, color: '#EF4444' },
          { name: 'Reserved Seating', section_type: 'seated', capacity: 5500, row_count: 40, seats_per_row: 138, color: '#3B82F6' },
          { name: 'Lawn', section_type: 'standing', capacity: 1500, color: '#10B981' },
        ],
      },
    ];

    // Insert venues and their sections
    const venueIdMap = {};
    const sectionIdMap = {};

    for (const v of venues) {
      const { sections, ...venueData } = v;
      const venueRes = await query(
        `INSERT INTO oml_venues (name, slug, city, state, address, zip, lat, lng, capacity, venue_type,
          description, image_url, website, age_policy, parking_info, accessibility_info)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING id`,
        [venueData.name, venueData.slug, venueData.city, venueData.state, venueData.address,
         venueData.zip, venueData.lat, venueData.lng, venueData.capacity, venueData.venue_type,
         venueData.description, venueData.image_url, venueData.website, venueData.age_policy,
         venueData.parking_info, venueData.accessibility_info]
      );

      const venueId = venueRes.rows[0].id;
      venueIdMap[v.slug] = venueId;
      sectionIdMap[v.slug] = {};

      for (let i = 0; i < sections.length; i++) {
        const s = sections[i];
        const secRes = await query(
          `INSERT INTO oml_venue_sections (venue_id, name, section_type, capacity, row_count, seats_per_row, color, sort_order)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
          [venueId, s.name, s.section_type, s.capacity, s.row_count || null, s.seats_per_row || null, s.color, i]
        );
        sectionIdMap[v.slug][s.name] = secRes.rows[0].id;
      }
    }

    // ─── EVENTS ─── booked at these venues from the user's collection artists
    const events = [
      {
        venue: 'brooklyn-steel', title: 'Arcade Fire — WE Tour 2026', artist_name: 'Arcade Fire',
        event_date: '2026-06-14', doors_time: '19:00', start_time: '20:00',
        opener: 'Alvvays', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/2b/09/6e/2b096e8c-ae65-fc42-a4b1-19abb4100433/886446576442.jpg/600x600bb.jpg',
        pricing: { 'General Admission': { price: 65, available: 1400 }, 'VIP Balcony': { price: 150, available: 120 } },
      },
      {
        venue: 'bowery-ballroom', title: 'Spoon — Lucifer on the Sofa Tour', artist_name: 'Spoon',
        event_date: '2026-05-30', doors_time: '20:00', start_time: '21:00',
        opener: 'Britt Daniel Solo', age_restriction: '18+',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/a4/8e/d0/a48ed0ef-12b9-defa-e871-24e8066f491a/744861110460.png/600x600bb.jpg',
        pricing: { 'Main Floor': { price: 55, available: 320 }, 'Mezzanine': { price: 75, available: 100 } },
      },
      {
        venue: 'madison-square-garden', title: 'The National — Laugh Track World Tour', artist_name: 'The National',
        event_date: '2026-07-22', doors_time: '18:30', start_time: '19:30',
        opener: 'Bon Iver', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/75/1e/5e/751e5e63-f9f4-de93-b6b0-75578f47aced/652637300369.png/600x600bb.jpg',
        pricing: {
          'Floor GA': { price: 125, available: 4000 },
          'Lower Bowl 100s': { price: 95, available: 4500 },
          'Mid-Level 200s': { price: 75, available: 3800 },
          'Upper Deck 300s': { price: 45, available: 3500 },
        },
      },
      {
        venue: 'terminal-5', title: 'Yeah Yeah Yeahs — Cool It Down Tour', artist_name: 'Yeah Yeah Yeahs',
        event_date: '2026-08-15', doors_time: '19:00', start_time: '20:00',
        opener: 'Dry Cleaning', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/c7/62/af/c762af34-925d-779b-8dc0-d047df9d2ed4/33490.jpg/600x600bb.jpg',
        pricing: { 'GA Floor': { price: 70, available: 1600 }, 'GA Balcony': { price: 60, available: 500 }, 'VIP Mezzanine': { price: 175, available: 200 } },
      },
      {
        venue: 'madison-square-garden', title: 'Radiohead — Kid A Mnesia Redux', artist_name: 'Radiohead',
        event_date: '2026-09-20', doors_time: '17:30', start_time: '19:00',
        opener: 'Thom Yorke (DJ Set)', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/8e/13/bd8e1358-b367-a689-cb84-cebd0b078dc4/634904078263.png/600x600bb.jpg',
        pricing: {
          'Floor GA': { price: 150, available: 3500 },
          'Lower Bowl 100s': { price: 125, available: 4800 },
          'Mid-Level 200s': { price: 95, available: 4000 },
          'Upper Deck 300s': { price: 65, available: 3800 },
          'Suites': { price: 350, available: 40 },
        },
      },
      {
        venue: 'chase-center', title: 'LCD Soundsystem — Live at Chase Center', artist_name: 'LCD Soundsystem',
        event_date: '2026-07-04', doors_time: '19:00', start_time: '20:30',
        opener: null, age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/fb/fe/a5/fbfea51a-0130-d557-c1f4-9e5e98b7bab8/094638511359.jpg/600x600bb.jpg',
        pricing: {
          'Floor GA': { price: 95, available: 2500 },
          'Lower Bowl': { price: 85, available: 4200 },
          'Club Level': { price: 120, available: 1800 },
          'Upper Bowl': { price: 55, available: 5200 },
        },
      },
      {
        venue: 'the-fillmore', title: 'Deerhoof — Actually, You Can Tour', artist_name: 'Deerhoof',
        event_date: '2026-05-17', doors_time: '20:00', start_time: '21:00',
        opener: 'Lightning Bolt', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/a7/5a/73/a75a73f0-711a-b717-0a98-7055211cb1bd/34567.jpg/600x600bb.jpg',
        pricing: { 'Main Floor': { price: 30, available: 800 }, 'Balcony': { price: 40, available: 250 } },
      },
      {
        venue: 'red-rocks-amphitheatre', title: 'Arcade Fire — Red Rocks 2026', artist_name: 'Arcade Fire',
        event_date: '2026-08-02', doors_time: '18:00', start_time: '19:30',
        opener: 'Feist', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/2b/09/6e/2b096e8c-ae65-fc42-a4b1-19abb4100433/886446576442.jpg/600x600bb.jpg',
        pricing: { 'General Admission': { price: 85, available: 8000 }, 'VIP Box': { price: 250, available: 400 } },
      },
      {
        venue: 'the-greek-theatre', title: 'The National — An Evening at The Greek', artist_name: 'The National',
        event_date: '2026-09-05', doors_time: '17:30', start_time: '19:00',
        opener: 'Big Thief', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/75/1e/5e/751e5e63-f9f4-de93-b6b0-75578f47aced/652637300369.png/600x600bb.jpg',
        pricing: { 'Orchestra Pit': { price: 95, available: 1200 }, 'Reserved Seating': { price: 75, available: 4500 }, 'Lawn': { price: 45, available: 1200 } },
      },
      {
        venue: 'chase-center', title: 'Radiohead — Bay Area 2026', artist_name: 'Radiohead',
        event_date: '2026-09-22', doors_time: '17:30', start_time: '19:00',
        opener: 'Jonny Greenwood & The London Contemporary Orchestra', age_restriction: 'All Ages',
        image_url: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/bd/8e/13/bd8e1358-b367-a689-cb84-cebd0b078dc4/634904078263.png/600x600bb.jpg',
        pricing: {
          'Floor GA': { price: 165, available: 2200 },
          'Lower Bowl': { price: 135, available: 4000 },
          'Club Level': { price: 175, available: 2000 },
          'Upper Bowl': { price: 85, available: 5500 },
          'Suites': { price: 400, available: 30 },
        },
      },
    ];

    for (const ev of events) {
      const venueId = venueIdMap[ev.venue];
      if (!venueId) continue;

      const eventRes = await query(
        `INSERT INTO oml_events (venue_id, title, artist_name, event_type, event_date, doors_time, start_time,
          description, image_url, opener, age_restriction, status)
         VALUES ($1,$2,$3,'concert',$4,$5,$6,$7,$8,$9,$10,'on_sale') RETURNING id`,
        [venueId, ev.title, ev.artist_name, ev.event_date, ev.doors_time, ev.start_time,
         ev.description || null, ev.image_url, ev.opener, ev.age_restriction]
      );

      const eventId = eventRes.rows[0].id;

      for (const [sectionName, pricing] of Object.entries(ev.pricing)) {
        const sectionId = sectionIdMap[ev.venue]?.[sectionName];
        if (!sectionId) continue;

        const fees = Math.round(pricing.price * 0.10 * 100) / 100; // 10% service fee
        await query(
          `INSERT INTO oml_event_sections (event_id, venue_section_id, price, fees, available)
           VALUES ($1,$2,$3,$4,$5)`,
          [eventId, sectionId, pricing.price, fees, pricing.available]
        );
      }
    }

    console.log(`Seeded ${venues.length} venues and ${events.length} events`);
  } catch (err) {
    console.error('Error seeding venues/events:', err);
  }
}
