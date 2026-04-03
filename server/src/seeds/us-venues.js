import { query } from '../db.js';

// ============================================================
// US CONCERT VENUES — Catalog of Authority Foundation
//
// Major and notable concert venues across the United States.
// This seed covers arenas, amphitheaters, clubs, and theaters
// across every major metro area.
// ============================================================

const US_VENUES = [
  // ─── NEW YORK / TRI-STATE ───
  { name: 'Radio City Music Hall', city: 'New York', state: 'NY', capacity: 5960, venue_type: 'theater', website: 'https://www.rockettes.com/radio-city-music-hall' },
  { name: 'Beacon Theatre', city: 'New York', state: 'NY', capacity: 2894, venue_type: 'theater', website: 'https://www.msg.com/beacon-theatre' },
  { name: 'Webster Hall', city: 'New York', state: 'NY', capacity: 1500, venue_type: 'club', website: 'https://www.websterhall.com' },
  { name: 'Irving Plaza', city: 'New York', state: 'NY', capacity: 1025, venue_type: 'club', website: 'https://www.irvingplaza.com' },
  { name: 'Hammerstein Ballroom', city: 'New York', state: 'NY', capacity: 3500, venue_type: 'club', website: 'https://www.mcstudios.com/hammerstein-ballroom' },
  { name: 'Le Poisson Rouge', city: 'New York', state: 'NY', capacity: 700, venue_type: 'club', website: 'https://lpr.com' },
  { name: 'Music Hall of Williamsburg', city: 'Brooklyn', state: 'NY', capacity: 550, venue_type: 'club', website: 'https://www.musichallofwilliamsburg.com' },
  { name: 'Rough Trade NYC', city: 'Brooklyn', state: 'NY', capacity: 250, venue_type: 'club', website: 'https://www.roughtradenyc.com' },
  { name: 'Forest Hills Stadium', city: 'Queens', state: 'NY', capacity: 13500, venue_type: 'amphitheater', website: 'https://www.foresthillsstadium.com' },
  { name: 'The Capitol Theatre', city: 'Port Chester', state: 'NY', capacity: 1800, venue_type: 'theater', website: 'https://www.thecapitoltheatre.com' },
  { name: 'NYCB Theatre at Westbury', city: 'Westbury', state: 'NY', capacity: 2870, venue_type: 'theater' },
  { name: 'Barclays Center', city: 'Brooklyn', state: 'NY', capacity: 19000, venue_type: 'arena', website: 'https://www.bfrg.net/barclays-center' },
  { name: 'UBS Arena', city: 'Elmont', state: 'NY', capacity: 17255, venue_type: 'arena', website: 'https://www.ubsarena.com' },
  { name: 'Prudential Center', city: 'Newark', state: 'NJ', capacity: 16514, venue_type: 'arena', website: 'https://www.prucenter.com' },
  { name: 'Stone Pony', city: 'Asbury Park', state: 'NJ', capacity: 1000, venue_type: 'club', website: 'https://www.stoneponyonline.com' },
  { name: 'PNC Bank Arts Center', city: 'Holmdel', state: 'NJ', capacity: 17500, venue_type: 'amphitheater' },
  { name: 'Mohegan Sun Arena', city: 'Uncasville', state: 'CT', capacity: 10000, venue_type: 'arena' },

  // ─── LOS ANGELES / SOUTHERN CALIFORNIA ───
  { name: 'Hollywood Bowl', city: 'Los Angeles', state: 'CA', capacity: 17500, venue_type: 'amphitheater', website: 'https://www.hollywoodbowl.com' },
  { name: 'The Forum', city: 'Inglewood', state: 'CA', capacity: 17505, venue_type: 'arena', website: 'https://www.thekiaforum.com' },
  { name: 'SoFi Stadium', city: 'Inglewood', state: 'CA', capacity: 70240, venue_type: 'arena', website: 'https://www.sofistadium.com' },
  { name: 'Crypto.com Arena', city: 'Los Angeles', state: 'CA', capacity: 20000, venue_type: 'arena', website: 'https://www.cryptoarena.com' },
  { name: 'The Wiltern', city: 'Los Angeles', state: 'CA', capacity: 1850, venue_type: 'theater', website: 'https://www.thewiltern.com' },
  { name: 'The Troubadour', city: 'West Hollywood', state: 'CA', capacity: 400, venue_type: 'club', website: 'https://www.troubadour.com' },
  { name: 'The Roxy Theatre', city: 'West Hollywood', state: 'CA', capacity: 500, venue_type: 'club', website: 'https://www.theroxyonsunset.com' },
  { name: 'El Rey Theatre', city: 'Los Angeles', state: 'CA', capacity: 771, venue_type: 'theater' },
  { name: 'The Fonda Theatre', city: 'Los Angeles', state: 'CA', capacity: 1200, venue_type: 'theater', website: 'https://www.fondatheatre.com' },
  { name: 'The Echo', city: 'Los Angeles', state: 'CA', capacity: 350, venue_type: 'club' },
  { name: 'The Echoplex', city: 'Los Angeles', state: 'CA', capacity: 700, venue_type: 'club' },
  { name: 'Shrine Auditorium', city: 'Los Angeles', state: 'CA', capacity: 6300, venue_type: 'theater' },
  { name: 'Greek Theatre', city: 'Los Angeles', state: 'CA', capacity: 5870, venue_type: 'amphitheater', website: 'https://www.lagreektheatre.com' },
  { name: 'Hollywood Palladium', city: 'Los Angeles', state: 'CA', capacity: 3700, venue_type: 'club', website: 'https://www.hollywoodpalladium.com' },
  { name: 'Santa Barbara Bowl', city: 'Santa Barbara', state: 'CA', capacity: 4562, venue_type: 'amphitheater', website: 'https://www.sbbowl.com' },
  { name: 'The Observatory', city: 'Santa Ana', state: 'CA', capacity: 1100, venue_type: 'club' },
  { name: 'The Belly Up', city: 'Solana Beach', state: 'CA', capacity: 600, venue_type: 'club', website: 'https://www.bellyup.com' },

  // ─── SAN FRANCISCO / BAY AREA ───
  { name: 'The Warfield', city: 'San Francisco', state: 'CA', capacity: 2300, venue_type: 'theater', website: 'https://www.thewarfieldtheatre.com' },
  { name: 'Great American Music Hall', city: 'San Francisco', state: 'CA', capacity: 470, venue_type: 'club', website: 'https://www.slimspresents.com' },
  { name: 'The Independent', city: 'San Francisco', state: 'CA', capacity: 500, venue_type: 'club', website: 'https://www.theindependentsf.com' },
  { name: 'Bottom of the Hill', city: 'San Francisco', state: 'CA', capacity: 300, venue_type: 'club', website: 'https://www.bottomofthehill.com' },
  { name: 'Fox Theater', city: 'Oakland', state: 'CA', capacity: 2800, venue_type: 'theater', website: 'https://thefoxoakland.com' },
  { name: 'Shoreline Amphitheatre', city: 'Mountain View', state: 'CA', capacity: 22500, venue_type: 'amphitheater' },
  { name: 'Bill Graham Civic Auditorium', city: 'San Francisco', state: 'CA', capacity: 7000, venue_type: 'arena' },

  // ─── CHICAGO ───
  { name: 'United Center', city: 'Chicago', state: 'IL', capacity: 23500, venue_type: 'arena', website: 'https://www.unitedcenter.com' },
  { name: 'Wrigley Field', city: 'Chicago', state: 'IL', capacity: 41649, venue_type: 'arena' },
  { name: 'The Chicago Theatre', city: 'Chicago', state: 'IL', capacity: 3600, venue_type: 'theater', website: 'https://www.msg.com/the-chicago-theatre' },
  { name: 'Aragon Ballroom', city: 'Chicago', state: 'IL', capacity: 4500, venue_type: 'club' },
  { name: 'Metro Chicago', city: 'Chicago', state: 'IL', capacity: 1100, venue_type: 'club', website: 'https://metrochicago.com' },
  { name: 'Thalia Hall', city: 'Chicago', state: 'IL', capacity: 600, venue_type: 'club', website: 'https://thaliahallchicago.com' },
  { name: 'Empty Bottle', city: 'Chicago', state: 'IL', capacity: 300, venue_type: 'club', website: 'https://www.emptybottle.com' },
  { name: 'Lincoln Hall', city: 'Chicago', state: 'IL', capacity: 500, venue_type: 'club', website: 'https://www.lh-st.com' },
  { name: 'Schubas Tavern', city: 'Chicago', state: 'IL', capacity: 165, venue_type: 'club', website: 'https://www.lh-st.com' },
  { name: 'Riviera Theatre', city: 'Chicago', state: 'IL', capacity: 2500, venue_type: 'theater' },
  { name: 'Huntington Bank Pavilion', city: 'Chicago', state: 'IL', capacity: 30000, venue_type: 'amphitheater' },
  { name: 'Ravinia Festival', city: 'Highland Park', state: 'IL', capacity: 15000, venue_type: 'amphitheater', website: 'https://www.ravinia.org' },
  { name: 'Alpine Valley Music Theatre', city: 'East Troy', state: 'WI', capacity: 37000, venue_type: 'amphitheater' },

  // ─── NASHVILLE ───
  { name: 'Ryman Auditorium', city: 'Nashville', state: 'TN', capacity: 2362, venue_type: 'theater', website: 'https://www.ryman.com' },
  { name: 'Bridgestone Arena', city: 'Nashville', state: 'TN', capacity: 20000, venue_type: 'arena', website: 'https://www.bridgestonearena.com' },
  { name: 'The Bluebird Cafe', city: 'Nashville', state: 'TN', capacity: 90, venue_type: 'club', website: 'https://www.bluebirdcafe.com' },
  { name: 'Marathon Music Works', city: 'Nashville', state: 'TN', capacity: 1500, venue_type: 'club', website: 'https://www.marathonmusicworks.com' },
  { name: 'Ascend Amphitheater', city: 'Nashville', state: 'TN', capacity: 6800, venue_type: 'amphitheater', website: 'https://www.ascendamphitheater.com' },
  { name: 'The Basement East', city: 'Nashville', state: 'TN', capacity: 800, venue_type: 'club' },

  // ─── AUSTIN ───
  { name: 'Moody Center', city: 'Austin', state: 'TX', capacity: 15000, venue_type: 'arena', website: 'https://www.moodycenteratx.com' },
  { name: 'ACL Live at The Moody Theater', city: 'Austin', state: 'TX', capacity: 2750, venue_type: 'theater', website: 'https://acl-live.com' },
  { name: 'Stubb\'s BBQ', city: 'Austin', state: 'TX', capacity: 2100, venue_type: 'club', website: 'https://www.stubbsaustin.com' },
  { name: 'Mohawk', city: 'Austin', state: 'TX', capacity: 700, venue_type: 'club', website: 'https://www.mohawkaustin.com' },
  { name: 'Emo\'s Austin', city: 'Austin', state: 'TX', capacity: 1500, venue_type: 'club' },
  { name: 'The Parish', city: 'Austin', state: 'TX', capacity: 300, venue_type: 'club' },

  // ─── SEATTLE / PACIFIC NORTHWEST ───
  { name: 'Climate Pledge Arena', city: 'Seattle', state: 'WA', capacity: 17100, venue_type: 'arena', website: 'https://www.climatepledgearena.com' },
  { name: 'The Showbox', city: 'Seattle', state: 'WA', capacity: 1100, venue_type: 'club', website: 'https://www.showboxpresents.com' },
  { name: 'Neumos', city: 'Seattle', state: 'WA', capacity: 650, venue_type: 'club', website: 'https://www.neumos.com' },
  { name: 'The Crocodile', city: 'Seattle', state: 'WA', capacity: 500, venue_type: 'club', website: 'https://www.thecrocodile.com' },
  { name: 'Gorge Amphitheatre', city: 'George', state: 'WA', capacity: 27500, venue_type: 'amphitheater' },
  { name: 'The Moore Theatre', city: 'Seattle', state: 'WA', capacity: 1800, venue_type: 'theater' },
  { name: 'Paramount Theatre', city: 'Seattle', state: 'WA', capacity: 2807, venue_type: 'theater' },
  { name: 'Crystal Ballroom', city: 'Portland', state: 'OR', capacity: 1500, venue_type: 'club' },
  { name: 'Doug Fir Lounge', city: 'Portland', state: 'OR', capacity: 250, venue_type: 'club', website: 'https://www.dougfirlounge.com' },
  { name: 'Moda Center', city: 'Portland', state: 'OR', capacity: 19441, venue_type: 'arena' },
  { name: 'Edgefield', city: 'Troutdale', state: 'OR', capacity: 2000, venue_type: 'amphitheater' },

  // ─── BOSTON / NEW ENGLAND ───
  { name: 'TD Garden', city: 'Boston', state: 'MA', capacity: 19580, venue_type: 'arena', website: 'https://www.tdgarden.com' },
  { name: 'House of Blues Boston', city: 'Boston', state: 'MA', capacity: 2425, venue_type: 'club', website: 'https://www.houseofblues.com/boston' },
  { name: 'Paradise Rock Club', city: 'Boston', state: 'MA', capacity: 933, venue_type: 'club' },
  { name: 'Brighton Music Hall', city: 'Allston', state: 'MA', capacity: 400, venue_type: 'club' },
  { name: 'The Sinclair', city: 'Cambridge', state: 'MA', capacity: 525, venue_type: 'club' },
  { name: 'Roadrunner', city: 'Boston', state: 'MA', capacity: 3500, venue_type: 'club' },
  { name: 'Leader Bank Pavilion', city: 'Boston', state: 'MA', capacity: 5000, venue_type: 'amphitheater' },

  // ─── PHILADELPHIA ───
  { name: 'Wells Fargo Center', city: 'Philadelphia', state: 'PA', capacity: 21000, venue_type: 'arena', website: 'https://www.wellsfargocenterphilly.com' },
  { name: 'The Met Philadelphia', city: 'Philadelphia', state: 'PA', capacity: 3500, venue_type: 'theater' },
  { name: 'Union Transfer', city: 'Philadelphia', state: 'PA', capacity: 1200, venue_type: 'club', website: 'https://www.utphilly.com' },
  { name: 'Johnny Brenda\'s', city: 'Philadelphia', state: 'PA', capacity: 200, venue_type: 'club' },
  { name: 'The Fillmore Philadelphia', city: 'Philadelphia', state: 'PA', capacity: 2500, venue_type: 'club' },
  { name: 'TD Pavilion at The Mann', city: 'Philadelphia', state: 'PA', capacity: 14000, venue_type: 'amphitheater' },

  // ─── WASHINGTON DC ───
  { name: 'Capital One Arena', city: 'Washington', state: 'DC', capacity: 20356, venue_type: 'arena', website: 'https://www.capitalonearena.com' },
  { name: '9:30 Club', city: 'Washington', state: 'DC', capacity: 1200, venue_type: 'club', website: 'https://www.930.com' },
  { name: 'The Anthem', city: 'Washington', state: 'DC', capacity: 6000, venue_type: 'theater', website: 'https://www.theanthemdc.com' },
  { name: 'Black Cat', city: 'Washington', state: 'DC', capacity: 650, venue_type: 'club', website: 'https://www.blackcatdc.com' },
  { name: 'Jiffy Lube Live', city: 'Bristow', state: 'VA', capacity: 25000, venue_type: 'amphitheater' },
  { name: 'The Fillmore Silver Spring', city: 'Silver Spring', state: 'MD', capacity: 2000, venue_type: 'club' },
  { name: 'Merriweather Post Pavilion', city: 'Columbia', state: 'MD', capacity: 19319, venue_type: 'amphitheater' },

  // ─── ATLANTA ───
  { name: 'State Farm Arena', city: 'Atlanta', state: 'GA', capacity: 21000, venue_type: 'arena' },
  { name: 'The Tabernacle', city: 'Atlanta', state: 'GA', capacity: 2600, venue_type: 'club' },
  { name: 'The Masquerade', city: 'Atlanta', state: 'GA', capacity: 1500, venue_type: 'club' },
  { name: 'Variety Playhouse', city: 'Atlanta', state: 'GA', capacity: 1100, venue_type: 'theater' },
  { name: 'Center Stage Theater', city: 'Atlanta', state: 'GA', capacity: 1050, venue_type: 'theater' },
  { name: 'Cadence Bank Amphitheatre', city: 'Alpharetta', state: 'GA', capacity: 12000, venue_type: 'amphitheater' },

  // ─── DENVER / COLORADO ───
  { name: 'Ball Arena', city: 'Denver', state: 'CO', capacity: 20000, venue_type: 'arena' },
  { name: 'Mission Ballroom', city: 'Denver', state: 'CO', capacity: 3950, venue_type: 'club', website: 'https://www.missionballroom.com' },
  { name: 'Ogden Theatre', city: 'Denver', state: 'CO', capacity: 1600, venue_type: 'theater' },
  { name: 'Bluebird Theater', city: 'Denver', state: 'CO', capacity: 550, venue_type: 'theater' },
  { name: 'Gothic Theatre', city: 'Englewood', state: 'CO', capacity: 1100, venue_type: 'theater' },
  { name: 'Fiddler\'s Green Amphitheatre', city: 'Greenwood Village', state: 'CO', capacity: 18000, venue_type: 'amphitheater' },
  { name: 'Dillon Amphitheater', city: 'Dillon', state: 'CO', capacity: 3000, venue_type: 'amphitheater' },

  // ─── DETROIT / MIDWEST ───
  { name: 'Little Caesars Arena', city: 'Detroit', state: 'MI', capacity: 20332, venue_type: 'arena' },
  { name: 'The Fillmore Detroit', city: 'Detroit', state: 'MI', capacity: 2900, venue_type: 'theater' },
  { name: 'Saint Andrew\'s Hall', city: 'Detroit', state: 'MI', capacity: 1000, venue_type: 'club' },
  { name: 'El Club', city: 'Detroit', state: 'MI', capacity: 400, venue_type: 'club' },
  { name: 'Pine Knob Music Theatre', city: 'Clarkston', state: 'MI', capacity: 15274, venue_type: 'amphitheater' },
  { name: 'Huntington Center', city: 'Toledo', state: 'OH', capacity: 8000, venue_type: 'arena' },
  { name: 'Rocket Mortgage FieldHouse', city: 'Cleveland', state: 'OH', capacity: 20562, venue_type: 'arena' },
  { name: 'House of Blues Cleveland', city: 'Cleveland', state: 'OH', capacity: 1700, venue_type: 'club' },
  { name: 'Blossom Music Center', city: 'Cuyahoga Falls', state: 'OH', capacity: 23000, venue_type: 'amphitheater' },
  { name: 'Newport Music Hall', city: 'Columbus', state: 'OH', capacity: 1770, venue_type: 'club' },
  { name: 'PromoWest Pavilion', city: 'Columbus', state: 'OH', capacity: 5200, venue_type: 'amphitheater' },

  // ─── MINNEAPOLIS / TWIN CITIES ───
  { name: 'Target Center', city: 'Minneapolis', state: 'MN', capacity: 18978, venue_type: 'arena' },
  { name: 'First Avenue', city: 'Minneapolis', state: 'MN', capacity: 1550, venue_type: 'club', website: 'https://first-avenue.com' },
  { name: '7th Street Entry', city: 'Minneapolis', state: 'MN', capacity: 250, venue_type: 'club' },
  { name: 'The Armory', city: 'Minneapolis', state: 'MN', capacity: 8400, venue_type: 'arena' },
  { name: 'Palace Theatre', city: 'St. Paul', state: 'MN', capacity: 2800, venue_type: 'theater' },

  // ─── DALLAS / HOUSTON / TEXAS ───
  { name: 'American Airlines Center', city: 'Dallas', state: 'TX', capacity: 21000, venue_type: 'arena' },
  { name: 'The Bomb Factory', city: 'Dallas', state: 'TX', capacity: 4300, venue_type: 'club' },
  { name: 'Trees', city: 'Dallas', state: 'TX', capacity: 700, venue_type: 'club' },
  { name: 'Toyota Center', city: 'Houston', state: 'TX', capacity: 18104, venue_type: 'arena' },
  { name: 'White Oak Music Hall', city: 'Houston', state: 'TX', capacity: 3000, venue_type: 'club' },
  { name: 'Warehouse Live', city: 'Houston', state: 'TX', capacity: 1400, venue_type: 'club' },
  { name: 'AT&T Center', city: 'San Antonio', state: 'TX', capacity: 18418, venue_type: 'arena' },

  // ─── MIAMI / FLORIDA ───
  { name: 'Kaseya Center', city: 'Miami', state: 'FL', capacity: 19600, venue_type: 'arena' },
  { name: 'The Fillmore Miami Beach', city: 'Miami Beach', state: 'FL', capacity: 2700, venue_type: 'club' },
  { name: 'Space Miami', city: 'Miami', state: 'FL', capacity: 1000, venue_type: 'club' },
  { name: 'Hard Rock Live', city: 'Hollywood', state: 'FL', capacity: 7000, venue_type: 'theater' },
  { name: 'Amway Center', city: 'Orlando', state: 'FL', capacity: 20000, venue_type: 'arena' },
  { name: 'House of Blues Orlando', city: 'Orlando', state: 'FL', capacity: 2200, venue_type: 'club' },
  { name: 'Daily\'s Place Amphitheater', city: 'Jacksonville', state: 'FL', capacity: 5500, venue_type: 'amphitheater' },
  { name: 'Jannus Live', city: 'St. Petersburg', state: 'FL', capacity: 2000, venue_type: 'club' },

  // ─── PHOENIX / SOUTHWEST ───
  { name: 'Footprint Center', city: 'Phoenix', state: 'AZ', capacity: 18422, venue_type: 'arena' },
  { name: 'The Van Buren', city: 'Phoenix', state: 'AZ', capacity: 1800, venue_type: 'club' },
  { name: 'Crescent Ballroom', city: 'Phoenix', state: 'AZ', capacity: 400, venue_type: 'club' },
  { name: 'Marquee Theatre', city: 'Tempe', state: 'AZ', capacity: 1200, venue_type: 'theater' },
  { name: 'The Rialto Theatre', city: 'Tucson', state: 'AZ', capacity: 1200, venue_type: 'theater' },

  // ─── NEW ORLEANS ───
  { name: 'Smoothie King Center', city: 'New Orleans', state: 'LA', capacity: 17188, venue_type: 'arena' },
  { name: 'Tipitina\'s', city: 'New Orleans', state: 'LA', capacity: 1000, venue_type: 'club', website: 'https://www.tipitinas.com' },
  { name: 'The Joy Theater', city: 'New Orleans', state: 'LA', capacity: 1200, venue_type: 'theater' },
  { name: 'Saenger Theatre', city: 'New Orleans', state: 'LA', capacity: 2600, venue_type: 'theater' },

  // ─── PITTSBURGH / BUFFALO / UPSTATE ───
  { name: 'PPG Paints Arena', city: 'Pittsburgh', state: 'PA', capacity: 19758, venue_type: 'arena' },
  { name: 'Stage AE', city: 'Pittsburgh', state: 'PA', capacity: 5500, venue_type: 'club' },
  { name: 'Mr. Smalls Theatre', city: 'Millvale', state: 'PA', capacity: 600, venue_type: 'theater' },
  { name: 'Town Ballroom', city: 'Buffalo', state: 'NY', capacity: 1000, venue_type: 'club' },
  { name: 'KeyBank Center', city: 'Buffalo', state: 'NY', capacity: 19070, venue_type: 'arena' },
  { name: 'Bethel Woods Center', city: 'Bethel', state: 'NY', capacity: 15000, venue_type: 'amphitheater', website: 'https://www.bethelwoodscenter.org' },

  // ─── NORTH CAROLINA / SOUTHEAST ───
  { name: 'PNC Arena', city: 'Raleigh', state: 'NC', capacity: 19722, venue_type: 'arena' },
  { name: 'Cat\'s Cradle', city: 'Carrboro', state: 'NC', capacity: 750, venue_type: 'club', website: 'https://catscradle.com' },
  { name: 'The Orange Peel', city: 'Asheville', state: 'NC', capacity: 1050, venue_type: 'club', website: 'https://theorangepeel.net' },
  { name: 'Red Hat Amphitheater', city: 'Raleigh', state: 'NC', capacity: 5500, venue_type: 'amphitheater' },
  { name: 'Spectrum Center', city: 'Charlotte', state: 'NC', capacity: 20200, venue_type: 'arena' },

  // ─── SALT LAKE CITY / MOUNTAIN WEST ───
  { name: 'Delta Center', city: 'Salt Lake City', state: 'UT', capacity: 18306, venue_type: 'arena' },
  { name: 'The Depot', city: 'Salt Lake City', state: 'UT', capacity: 1200, venue_type: 'club' },
  { name: 'The Urban Lounge', city: 'Salt Lake City', state: 'UT', capacity: 350, venue_type: 'club' },
  { name: 'USANA Amphitheatre', city: 'West Valley City', state: 'UT', capacity: 20000, venue_type: 'amphitheater' },

  // ─── SAN DIEGO ───
  { name: 'Pechanga Arena', city: 'San Diego', state: 'CA', capacity: 14500, venue_type: 'arena' },
  { name: 'The Casbah', city: 'San Diego', state: 'CA', capacity: 200, venue_type: 'club', website: 'https://www.casbahmusic.com' },
  { name: 'Music Box', city: 'San Diego', state: 'CA', capacity: 600, venue_type: 'club' },
  { name: 'Cal Coast Credit Union Open Air Theatre', city: 'San Diego', state: 'CA', capacity: 4400, venue_type: 'amphitheater' },

  // ─── SACRAMENTO / CENTRAL CALIFORNIA ───
  { name: 'Golden 1 Center', city: 'Sacramento', state: 'CA', capacity: 17608, venue_type: 'arena' },
  { name: 'Ace of Spades', city: 'Sacramento', state: 'CA', capacity: 1000, venue_type: 'club' },
  { name: 'Harlow\'s', city: 'Sacramento', state: 'CA', capacity: 300, venue_type: 'club' },

  // ─── KANSAS CITY / ST. LOUIS ───
  { name: 'T-Mobile Center', city: 'Kansas City', state: 'MO', capacity: 18972, venue_type: 'arena' },
  { name: 'The Truman', city: 'Kansas City', state: 'MO', capacity: 1600, venue_type: 'club' },
  { name: 'RecordBar', city: 'Kansas City', state: 'MO', capacity: 350, venue_type: 'club' },
  { name: 'Enterprise Center', city: 'St. Louis', state: 'MO', capacity: 19150, venue_type: 'arena' },
  { name: 'The Pageant', city: 'St. Louis', state: 'MO', capacity: 2300, venue_type: 'club' },
  { name: 'Delmar Hall', city: 'St. Louis', state: 'MO', capacity: 750, venue_type: 'club' },

  // ─── INDIANAPOLIS / CINCINNATI ───
  { name: 'Gainbridge Fieldhouse', city: 'Indianapolis', state: 'IN', capacity: 20000, venue_type: 'arena' },
  { name: 'The Vogue', city: 'Indianapolis', state: 'IN', capacity: 900, venue_type: 'club' },
  { name: 'Hi-Fi Indianapolis', city: 'Indianapolis', state: 'IN', capacity: 400, venue_type: 'club' },
  { name: 'Heritage Bank Center', city: 'Cincinnati', state: 'OH', capacity: 17072, venue_type: 'arena' },
  { name: 'Bogart\'s', city: 'Cincinnati', state: 'OH', capacity: 1500, venue_type: 'club' },

  // ─── LOUISVILLE / MEMPHIS ───
  { name: 'KFC Yum! Center', city: 'Louisville', state: 'KY', capacity: 22090, venue_type: 'arena' },
  { name: 'Mercury Ballroom', city: 'Louisville', state: 'KY', capacity: 1000, venue_type: 'club' },
  { name: 'FedExForum', city: 'Memphis', state: 'TN', capacity: 18119, venue_type: 'arena' },
  { name: 'Minglewood Hall', city: 'Memphis', state: 'TN', capacity: 1500, venue_type: 'club' },

  // ─── LAS VEGAS ───
  { name: 'T-Mobile Arena', city: 'Las Vegas', state: 'NV', capacity: 20000, venue_type: 'arena' },
  { name: 'Allegiant Stadium', city: 'Las Vegas', state: 'NV', capacity: 65000, venue_type: 'arena' },
  { name: 'The Pearl at Palms', city: 'Las Vegas', state: 'NV', capacity: 2500, venue_type: 'theater' },
  { name: 'Brooklyn Bowl Las Vegas', city: 'Las Vegas', state: 'NV', capacity: 2000, venue_type: 'club' },
  { name: 'House of Blues Las Vegas', city: 'Las Vegas', state: 'NV', capacity: 2500, venue_type: 'club' },
];

export async function seedUSVenues() {
  let inserted = 0;
  let skipped = 0;

  for (const v of US_VENUES) {
    try {
      const slug = v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
      const existing = await query(
        'SELECT id FROM oml_venues WHERE slug = $1 OR (LOWER(name) = LOWER($2) AND LOWER(city) = LOWER($3))',
        [slug, v.name, v.city]
      );
      if (existing.rows.length > 0) {
        // Update website if not set
        if (v.website) {
          await query('UPDATE oml_venues SET website = COALESCE(website, $1) WHERE id = $2', [v.website, existing.rows[0].id]);
        }
        skipped++;
        continue;
      }
      await query(
        `INSERT INTO oml_venues (name, slug, city, state, country, capacity, venue_type, website)
         VALUES ($1, $2, $3, $4, 'US', $5, $6, $7)`,
        [v.name, slug, v.city, v.state, v.capacity || null, v.venue_type || 'venue', v.website || null]
      );
      inserted++;
    } catch (err) {
      // Slug conflict or other — skip
      skipped++;
    }
  }

  console.log(`US Venues: inserted ${inserted}, skipped ${skipped} (already exist)`);
  return { inserted, skipped, total: US_VENUES.length };
}
