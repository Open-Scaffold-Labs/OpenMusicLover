/**
 * Generate 1000+ concert records for Joe's collection
 * Joe was a venue booker in SF (2003-2005) and moved to Brooklyn (2006+)
 * He produced 1,000+ shows over his career
 */

// Real US venues organized by city
const venues = {
  sf: [
    { name: 'The Fillmore', city: 'San Francisco', state: 'CA' },
    { name: 'Great American Music Hall', city: 'San Francisco', state: 'CA' },
    { name: 'Bottom of the Hill', city: 'San Francisco', state: 'CA' },
    { name: 'The Independent', city: 'San Francisco', state: 'CA' },
    { name: 'Slim\'s', city: 'San Francisco', state: 'CA' },
    { name: 'Café Du Nord', city: 'San Francisco', state: 'CA' },
    { name: 'The Chapel', city: 'San Francisco', state: 'CA' },
    { name: 'Rickshaw Stop', city: 'San Francisco', state: 'CA' },
    { name: 'Hemlock Tavern', city: 'San Francisco', state: 'CA' },
    { name: 'Bimbo\'s 365 Club', city: 'San Francisco', state: 'CA' },
    { name: 'The Warfield', city: 'San Francisco', state: 'CA' },
    { name: 'DNA Lounge', city: 'San Francisco', state: 'CA' },
  ],
  oakland: [
    { name: 'Fox Theater', city: 'Oakland', state: 'CA' },
    { name: 'The New Parish', city: 'Oakland', state: 'CA' },
    { name: 'Eli\'s Mile High Club', city: 'Oakland', state: 'CA' },
    { name: 'The Uptown', city: 'Oakland', state: 'CA' },
  ],
  brooklyn: [
    { name: 'Brooklyn Steel', city: 'Brooklyn', state: 'NY' },
    { name: 'Music Hall of Williamsburg', city: 'Brooklyn', state: 'NY' },
    { name: 'Brooklyn Bowl', city: 'Brooklyn', state: 'NY' },
    { name: 'Warsaw', city: 'Brooklyn', state: 'NY' },
    { name: 'Rough Trade', city: 'Brooklyn', state: 'NY' },
    { name: 'Baby\'s All Right', city: 'Brooklyn', state: 'NY' },
    { name: 'Union Pool', city: 'Brooklyn', state: 'NY' },
    { name: 'Knitting Factory', city: 'Brooklyn', state: 'NY' },
    { name: 'St. Ann\'s Warehouse', city: 'Brooklyn', state: 'NY' },
    { name: 'Elsewhere', city: 'Brooklyn', state: 'NY' },
    { name: 'National Sawdust', city: 'Brooklyn', state: 'NY' },
    { name: 'The Bell House', city: 'Brooklyn', state: 'NY' },
    { name: 'Barclays Center', city: 'Brooklyn', state: 'NY' },
  ],
  manhattan: [
    { name: 'Madison Square Garden', city: 'New York', state: 'NY' },
    { name: 'Terminal 5', city: 'New York', state: 'NY' },
    { name: 'Bowery Ballroom', city: 'New York', state: 'NY' },
    { name: 'Mercury Lounge', city: 'New York', state: 'NY' },
    { name: 'Webster Hall', city: 'New York', state: 'NY' },
    { name: 'Irving Plaza', city: 'New York', state: 'NY' },
    { name: 'Hammerstein Ballroom', city: 'New York', state: 'NY' },
    { name: 'Beacon Theatre', city: 'New York', state: 'NY' },
    { name: 'Radio City Music Hall', city: 'New York', state: 'NY' },
    { name: 'Town Hall', city: 'New York', state: 'NY' },
    { name: 'Le Poisson Rouge', city: 'New York', state: 'NY' },
    { name: 'Rockwood Music Hall', city: 'New York', state: 'NY' },
    { name: 'Joe\'s Pub', city: 'New York', state: 'NY' },
    { name: 'Gramercy Theatre', city: 'New York', state: 'NY' },
    { name: 'Carnegie Hall', city: 'New York', state: 'NY' },
  ],
  touring: [
    { name: 'The Troubadour', city: 'Los Angeles', state: 'CA' },
    { name: 'Hollywood Bowl', city: 'Los Angeles', state: 'CA' },
    { name: 'The Roxy', city: 'Los Angeles', state: 'CA' },
    { name: 'The Echo', city: 'Los Angeles', state: 'CA' },
    { name: 'First Avenue', city: 'Minneapolis', state: 'MN' },
    { name: 'The Metro', city: 'Chicago', state: 'IL' },
    { name: 'Empty Bottle', city: 'Chicago', state: 'IL' },
    { name: 'Thalia Hall', city: 'Chicago', state: 'IL' },
    { name: 'Union Transfer', city: 'Philadelphia', state: 'PA' },
    { name: 'The Sinclair', city: 'Cambridge', state: 'MA' },
    { name: 'Cat\'s Cradle', city: 'Chapel Hill', state: 'NC' },
    { name: 'The 40 Watt Club', city: 'Athens', state: 'GA' },
    { name: '9:30 Club', city: 'Washington', state: 'DC' },
    { name: 'The Black Cat', city: 'Washington', state: 'DC' },
    { name: 'Amoeba Music', city: 'Berkeley', state: 'CA' },
    { name: 'Red Rocks Amphitheatre', city: 'Morrison', state: 'CO' },
    { name: 'Doug Fir Lounge', city: 'Portland', state: 'OR' },
    { name: 'The Crocodile', city: 'Seattle', state: 'WA' },
    { name: 'Tipitina\'s', city: 'New Orleans', state: 'LA' },
    { name: 'Austin City Limits Live', city: 'Austin', state: 'TX' },
  ],
  festivals: [
    { name: 'Outside Lands', city: 'San Francisco', state: 'CA' },
    { name: 'Coachella', city: 'Indio', state: 'CA' },
    { name: 'Bonnaroo', city: 'Manchester', state: 'TN' },
    { name: 'Pitchfork Music Festival', city: 'Chicago', state: 'IL' },
    { name: 'Governors Ball', city: 'New York', state: 'NY' },
    { name: 'All Points West', city: 'Jersey City', state: 'NJ' },
    { name: 'Sasquatch! Festival', city: 'George', state: 'WA' },
    { name: 'Bumbershoot', city: 'Seattle', state: 'WA' },
    { name: 'Lollapalooza', city: 'Chicago', state: 'IL' },
    { name: 'SXSW', city: 'Austin', state: 'TX' },
  ],
};

// Additional artists Joe would have booked/seen but aren't in his core collection
const additionalArtists = [
  'Wilco', 'Modest Mouse', 'Built to Spill', 'Yo La Tengo', 'Sonic Youth',
  'My Bloody Valentine', 'The Flaming Lips', 'Guided by Voices', 'Cat Power',
  'Animal Collective', 'Grizzly Bear', 'Fleet Foxes', 'Bon Iver', 'Sufjan Stevens',
  'St. Vincent', 'The War on Drugs', 'Tame Impala', 'Parquet Courts', 'IDLES',
  'Fontaines D.C.', 'Dry Cleaning', 'black midi', 'Squid', 'Geese',
  'The Microphones', 'Mount Eerie', 'Phil Elverum', 'Elliott Smith',
  'Neutral Milk Hotel', 'Death Cab for Cutie', 'The Shins', 'Broken Social Scene',
  'Interpol', 'Blonde Redhead', 'Liars', 'Gang of Four', 'Wire',
  'Mission of Burma', 'Dinosaur Jr.', 'Pixies', 'The Breeders',
  'Sleater-Kinney', 'PJ Harvey', 'Bjork', 'Sigur Rós', 'Explosions in the Sky',
  'Mogwai', 'Godspeed You! Black Emperor', 'Swans', 'Lightning Bolt',
  'Melvins', 'Boris', 'Earth', 'Sleep', 'OM', 'High on Fire',
  'Shellac', 'Tortoise', 'The Sea and Cake', 'Stereolab',
  'Broadcast', 'Boards of Canada', 'Aphex Twin', 'Four Tet',
  'Caribou', 'Dan Deacon', 'Battles', 'The Books',
  'Joanna Newsom', 'Bill Callahan', 'Bonnie "Prince" Billy', 'Silver Jews',
  'Jason Molina', 'Songs: Ohia', 'Sun Kil Moon', 'Red House Painters',
  'Low', 'Bedhead', 'Codeine', 'American Football',
  'Slint', 'Rodan', 'June of 44', 'Shipping News',
  'The Dismemberment Plan', 'Les Savy Fav', 'Q and Not U', 'Fugazi',
  'Minor Threat', 'Dischord Records showcase', 'Bikini Kill', 'Sleigh Bells',
  'Beach House', 'Real Estate', 'Kurt Vile', 'Courtney Barnett',
  'Mac DeMarco', 'King Gizzard & the Lizard Wizard', 'Ty Segall',
  'Fuzz', 'Mikal Cronin', 'Wand', 'OSEES',
  'Angel Olsen', 'Big Thief', 'Adrianne Lenker', 'Waxahatchee',
  'Snail Mail', 'Soccer Mommy', 'Japanese Breakfast', 'Mitski',
  'Weyes Blood', 'Aldous Harding', 'Julia Holter', 'Perfume Genius',
  'Destroyer', 'The New Pornographers', 'Neko Case', 'A.C. Newman',
  'Wolf Parade', 'Spencer Krug', 'Dan Boeckner', 'Handsome Furs',
  'Chromatics', 'Cigarettes After Sex', 'Unknown Mortal Orchestra',
  'Khruangbin', 'Mdou Moctar', 'Tinariwen', 'Bombino',
  'Black Pumas', 'Durand Jones & The Indications', 'Charles Bradley',
  'Sharon Jones & The Dap-Kings', 'Lee Fields', 'Budos Band',
  'Antibalas', 'Menahan Street Band', 'El Michels Affair',
];

const companions = [
  'Solo', 'With friends', 'With Sarah', 'With the crew', 'Wife',
  'College crew', 'Work friends', 'Brother', 'Old roommate',
  'Booking partners', 'Industry night', 'Press pass', 'Guest list',
  'VIP', 'Backstage after', 'Opening night team', 'Full squad',
  'Date night', 'Birthday show', 'Surprise tickets',
];

// Seeded random for reproducibility
function seededRandom(seed) {
  let s = seed;
  return function() {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function randomDate(year, rng) {
  const month = Math.floor(rng() * 12) + 1;
  const maxDay = [0, 31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month];
  const day = Math.floor(rng() * maxDay) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function pick(arr, rng) {
  return arr[Math.floor(rng() * arr.length)];
}

export function generateConcerts(artistMap) {
  const rng = seededRandom(42);
  const allConcerts = [];
  const coreArtists = Object.keys(artistMap);

  // Phase 1: Early Bay Area years (1993-2002) — ~50 shows
  for (let year = 1993; year <= 2002; year++) {
    const showsPerYear = 3 + Math.floor(rng() * 5); // 3-7 shows
    for (let i = 0; i < showsPerYear; i++) {
      const useCore = rng() > 0.3;
      const artist = useCore ? pick(coreArtists, rng) : pick(additionalArtists, rng);
      const venueList = rng() > 0.2 ? [...venues.sf, ...venues.oakland] : venues.touring;
      const venue = pick(venueList, rng);

      allConcerts.push({
        artist,
        venue: venue.name,
        city: venue.city,
        state: venue.state,
        concert_date: randomDate(year, rng),
        rating: Math.floor(rng() * 3) + 3, // 3-5
        companions: pick(companions, rng),
      });
    }
  }

  // Phase 2: Venue booker era in SF (2003-2005) — ~300 shows (Joe's producing era)
  for (let year = 2003; year <= 2005; year++) {
    const showsPerYear = 90 + Math.floor(rng() * 30); // 90-120 shows/year
    for (let i = 0; i < showsPerYear; i++) {
      const useCore = rng() > 0.6;
      const artist = useCore ? pick(coreArtists, rng) : pick(additionalArtists, rng);
      const isSFshow = rng() > 0.15; // 85% at SF venues (he's booking there)
      const venueList = isSFshow ? venues.sf : [...venues.oakland, ...venues.touring];
      const venue = pick(venueList, rng);

      allConcerts.push({
        artist,
        venue: venue.name,
        city: venue.city,
        state: venue.state,
        concert_date: randomDate(year, rng),
        rating: Math.floor(rng() * 3) + 3,
        companions: pick(companions, rng),
      });
    }
  }

  // Phase 3: Transition to NYC (2006-2007) — ~100 shows
  for (let year = 2006; year <= 2007; year++) {
    const showsPerYear = 45 + Math.floor(rng() * 20);
    for (let i = 0; i < showsPerYear; i++) {
      const useCore = rng() > 0.5;
      const artist = useCore ? pick(coreArtists, rng) : pick(additionalArtists, rng);
      // Mix of SF and NYC as Joe transitions
      const nycWeight = year === 2006 ? 0.4 : 0.7;
      const isNYC = rng() < nycWeight;
      const venueList = isNYC
        ? [...venues.brooklyn, ...venues.manhattan]
        : [...venues.sf, ...venues.touring];
      const venue = pick(venueList, rng);

      allConcerts.push({
        artist,
        venue: venue.name,
        city: venue.city,
        state: venue.state,
        concert_date: randomDate(year, rng),
        rating: Math.floor(rng() * 3) + 3,
        companions: pick(companions, rng),
      });
    }
  }

  // Phase 4: Brooklyn era (2008-2024) — ~500 shows
  for (let year = 2008; year <= 2024; year++) {
    const showsPerYear = 25 + Math.floor(rng() * 20); // 25-45 shows/year
    for (let i = 0; i < showsPerYear; i++) {
      const useCore = rng() > 0.45;
      const artist = useCore ? pick(coreArtists, rng) : pick(additionalArtists, rng);
      const r = rng();
      let venueList;
      if (r < 0.45) venueList = venues.brooklyn;
      else if (r < 0.75) venueList = venues.manhattan;
      else if (r < 0.85) venueList = venues.touring;
      else venueList = venues.festivals;
      const venue = pick(venueList, rng);

      allConcerts.push({
        artist,
        venue: venue.name,
        city: venue.city,
        state: venue.state,
        concert_date: randomDate(year, rng),
        rating: Math.floor(rng() * 3) + 3,
        companions: pick(companions, rng),
      });
    }
  }

  // Sort chronologically
  allConcerts.sort((a, b) => a.concert_date.localeCompare(b.concert_date));

  console.log(`Generated ${allConcerts.length} concerts for Joe's timeline`);
  return allConcerts;
}
