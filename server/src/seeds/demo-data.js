import { query } from '../db.js';

export async function seedDemoData() {
  try {
    // Get joe's user_id
    const userResult = await query(
      'SELECT id FROM oml_users WHERE username = $1',
      ['joe']
    );

    if (userResult.rows.length === 0) {
      console.log('User joe not found, skipping demo data seed');
      return;
    }

    const joeId = userResult.rows[0].id;

    // Check if demo data already exists for joe
    const existingArtists = await query(
      'SELECT COUNT(*) as count FROM oml_artists WHERE user_id = $1',
      [joeId]
    );

    const artistsAlreadySeeded = existingArtists.rows[0].count > 0;
    if (artistsAlreadySeeded) {
      console.log('Demo data already seeded for joe (skipping artists/stories/concerts)');
    }

  if (!artistsAlreadySeeded) {
    // ============================================================
    // ARTIST DATA
    // Joe Raaen: Sausalito kid, Bay Area finance, then talent buyer/
    // promoter at Café Du Nord Partners (~2003-2005) booking
    // Café Du Nord, Swedish American Music Hall, and Hotel Utah Saloon.
    // Produced 1,000+ shows. Later moved to Brooklyn (Carroll Gardens).
    // ============================================================
    const artists = [
      // === YOUTH & BAY AREA ROOTS ===
      {
        name: 'The Grateful Dead',
        genres: ['psychedelic rock', 'jam'],
        discovery_year: 1988,
        personal_rating: 4,
      },
      {
        name: 'Primus',
        genres: ['alt metal', 'funk'],
        discovery_year: 1993,
        personal_rating: 4,
      },
      {
        name: 'Pavement',
        genres: ['indie rock', 'lo-fi'],
        discovery_year: 1994,
        personal_rating: 5,
      },
      {
        name: 'Radiohead',
        genres: ['alternative', 'electronic'],
        discovery_year: 1997,        personal_rating: 5,
      },
      {
        name: 'Grandaddy',
        genres: ['indie rock', 'space rock'],
        discovery_year: 1998,
        personal_rating: 5,
      },
      // === ARTISTS JOE BOOKED AT HIS VENUES (2003-2005) ===
      {
        name: 'The Decemberists',
        genres: ['indie folk', 'literary rock'],
        discovery_year: 2003,
        personal_rating: 5,
      },
      {
        name: 'Spoon',
        genres: ['indie rock', 'new wave'],
        discovery_year: 2002,
        personal_rating: 5,
      },
      {
        name: 'Iron and Wine',
        genres: ['indie folk', 'singer-songwriter'],
        discovery_year: 2003,
        personal_rating: 4,
      },
      {
        name: 'Brian Jonestown Massacre',
        genres: ['psych rock', 'shoegaze'],        discovery_year: 2000,
        personal_rating: 4,
      },
      {
        name: 'Deerhoof',
        genres: ['noise pop', 'experimental'],
        discovery_year: 2001,
        personal_rating: 4,
      },
      {
        name: 'Thee Oh Sees',
        genres: ['garage rock', 'psych'],
        discovery_year: 2004,
        personal_rating: 5,
      },
      // === BROOKLYN ERA (2007+) ===
      {
        name: 'TV on the Radio',
        genres: ['indie rock', 'art rock'],
        discovery_year: 2006,
        personal_rating: 5,
      },
      {
        name: 'Yeah Yeah Yeahs',
        genres: ['indie rock', 'garage rock'],
        discovery_year: 2003,
        personal_rating: 5,
      },
      {
        name: 'LCD Soundsystem',        genres: ['dance-punk', 'electronic'],
        discovery_year: 2005,
        personal_rating: 5,
      },
      {
        name: 'The National',
        genres: ['indie rock'],
        discovery_year: 2005,
        personal_rating: 5,
      },
      {
        name: 'Arcade Fire',
        genres: ['indie rock', 'art rock'],
        discovery_year: 2004,
        personal_rating: 5,
      },
    ];

    // Insert artists and store their IDs
    const artistMap = {};
    for (const artist of artists) {
      const result = await query(
        `INSERT INTO oml_artists (user_id, name, genres, discovery_year, personal_rating)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [joeId, artist.name, JSON.stringify(artist.genres), artist.discovery_year, artist.personal_rating]
      );
      artistMap[artist.name] = result.rows[0].id;
      console.log(`Seeded artist: ${artist.name}`);
    }    // ============================================================
    // ALBUM DATA - autobiographical ordering through Joe's life
    // ============================================================
    const albums = [
      // Pavement (autobio 1-2) — college at Berkeley
      {
        artist: 'Pavement',
        title: 'Slanted and Enchanted',
        release_year: 1992,
        format: 'vinyl',
        genre: 'indie rock',
        label: 'Matador Records',
        personal_rating: 5,
        autobiographical_order: 1,
      },
      {
        artist: 'Pavement',
        title: 'Crooked Rain, Crooked Rain',
        release_year: 1994,
        format: 'cd',
        genre: 'indie rock',
        label: 'Matador Records',
        personal_rating: 5,
        autobiographical_order: 2,
      },
      // Radiohead (autobio 3-5) — finance years into NYC
      {
        artist: 'Radiohead',
        title: 'OK Computer',
        release_year: 1997,        format: 'cd',
        genre: 'alternative rock',
        label: 'EMI',
        personal_rating: 5,
        autobiographical_order: 3,
      },
      {
        artist: 'Radiohead',
        title: 'Kid A',
        release_year: 2000,
        format: 'cd',
        genre: 'electronic rock',
        label: 'EMI',
        personal_rating: 5,
        autobiographical_order: 4,
      },
      {
        artist: 'Radiohead',
        title: 'In Rainbows',
        release_year: 2007,
        format: 'vinyl',
        genre: 'alternative rock',
        label: 'XL Recordings',
        personal_rating: 5,
        autobiographical_order: 5,
      },
      // Primus (autobio 6) — Bay Area youth
      {
        artist: 'Primus',
        title: 'Sailing the Seas of Cheese',        release_year: 1991,
        format: 'cd',
        genre: 'alt metal',
        label: 'Interscope Records',
        personal_rating: 4,
        autobiographical_order: 6,
      },
      // The Grateful Dead (autobio 7-8) — Sausalito childhood
      {
        artist: 'The Grateful Dead',
        title: 'Live/Dead',
        release_year: 1969,
        format: 'vinyl',
        genre: 'psychedelic rock',
        label: 'Warner Bros. Records',
        personal_rating: 4,
        autobiographical_order: 7,
      },
      {
        artist: 'The Grateful Dead',
        title: 'American Beauty',
        release_year: 1970,
        format: 'vinyl',
        genre: 'psychedelic rock',
        label: 'Warner Bros. Records',
        personal_rating: 4,
        autobiographical_order: 8,
      },
      // Grandaddy (autobio 9-10) — late 90s Bay Area
      {        artist: 'Grandaddy',
        title: 'Under the Western Freeway',
        release_year: 1997,
        format: 'cd',
        genre: 'indie rock',
        label: 'Will Records',
        personal_rating: 5,
        autobiographical_order: 9,
      },
      {
        artist: 'Grandaddy',
        title: 'The Sophtware Slump',
        release_year: 2000,
        format: 'vinyl',
        genre: 'space rock',
        label: 'V2 Records',
        personal_rating: 5,
        autobiographical_order: 10,
      },
      // Spoon (autobio 11-12) — booked them at Café Du Nord
      {
        artist: 'Spoon',
        title: 'Kill the Moonlight',
        release_year: 2002,
        format: 'cd',
        genre: 'indie rock',
        label: 'Merge Records',
        personal_rating: 5,
        autobiographical_order: 11,
      },      {
        artist: 'Spoon',
        title: 'Gimme Fiction',
        release_year: 2005,
        format: 'vinyl',
        genre: 'indie rock',
        label: 'Merge Records',
        personal_rating: 5,
        autobiographical_order: 12,
      },
      // The Decemberists (autobio 13-14) — booked early shows
      {
        artist: 'The Decemberists',
        title: 'Castaways and Cutouts',
        release_year: 2002,
        format: 'cd',
        genre: 'indie folk',
        label: 'Kill Rock Stars',
        personal_rating: 5,
        autobiographical_order: 13,
      },
      {
        artist: 'The Decemberists',
        title: 'Picaresque',
        release_year: 2005,
        format: 'vinyl',
        genre: 'literary rock',
        label: 'Kill Rock Stars',
        personal_rating: 5,
        autobiographical_order: 14,      },
      // Iron and Wine (autobio 15) — booked at Hotel Utah
      {
        artist: 'Iron and Wine',
        title: 'The Creek Drank the Cradle',
        release_year: 2002,
        format: 'cd',
        genre: 'indie folk',
        label: 'Sub Pop Records',
        personal_rating: 4,
        autobiographical_order: 15,
      },
      {
        artist: 'Iron and Wine',
        title: 'Our Endless Numbered Days',
        release_year: 2004,
        format: 'vinyl',
        genre: 'indie folk',
        label: 'Sub Pop Records',
        personal_rating: 4,
        autobiographical_order: 16,
      },
      // Brian Jonestown Massacre (autobio 17) — SF scene staple
      {
        artist: 'Brian Jonestown Massacre',
        title: 'Strung Out in Heaven',
        release_year: 1998,
        format: 'vinyl',
        genre: 'psych rock',
        label: 'TVT Records',        personal_rating: 4,
        autobiographical_order: 17,
      },
      // Deerhoof (autobio 18-19) — SF noise legends, booked them
      {
        artist: 'Deerhoof',
        title: 'The Runners Four',
        release_year: 2005,
        format: 'cd',
        genre: 'experimental',
        label: 'Polyvinyl Records',
        personal_rating: 4,
        autobiographical_order: 18,
      },
      {
        artist: 'Deerhoof',
        title: 'Friend Opportunity',
        release_year: 2007,
        format: 'vinyl',
        genre: 'experimental',
        label: 'Polyvinyl Records',
        personal_rating: 4,
        autobiographical_order: 19,
      },
      // Thee Oh Sees (autobio 20-21) — SF garage, booked early shows
      {
        artist: 'Thee Oh Sees',
        title: 'The Master\'s Bedroom Is Worth Spending a Night In',
        release_year: 2008,
        format: 'cd',        genre: 'garage rock',
        label: 'Tomlab',
        personal_rating: 5,
        autobiographical_order: 20,
      },
      {
        artist: 'Thee Oh Sees',
        title: 'Floating Coffin',
        release_year: 2013,
        format: 'vinyl',
        genre: 'garage rock',
        label: 'Castle Face Records',
        personal_rating: 5,
        autobiographical_order: 21,
      },
      // Arcade Fire (autobio 22-23) — NYC era discovery
      {
        artist: 'Arcade Fire',
        title: 'Funeral',
        release_year: 2004,
        format: 'cd',
        genre: 'indie rock',
        label: 'Merge Records',
        personal_rating: 5,
        autobiographical_order: 22,
      },
      {
        artist: 'Arcade Fire',
        title: 'Neon Bible',
        release_year: 2007,        format: 'vinyl',
        genre: 'indie rock',
        label: 'Merge Records',
        personal_rating: 5,
        autobiographical_order: 23,
      },
      // Yeah Yeah Yeahs (autobio 24-25)
      {
        artist: 'Yeah Yeah Yeahs',
        title: 'Fever to Tell',
        release_year: 2003,
        format: 'cd',
        genre: 'indie rock',
        label: 'Interscope Records',
        personal_rating: 5,
        autobiographical_order: 24,
      },
      {
        artist: 'Yeah Yeah Yeahs',
        title: 'Show Your Bones',
        release_year: 2006,
        format: 'vinyl',
        genre: 'indie rock',
        label: 'Interscope Records',
        personal_rating: 5,
        autobiographical_order: 25,
      },
      // TV on the Radio (autobio 26-27)
      {
        artist: 'TV on the Radio',        title: 'Return to Cookie Mountain',
        release_year: 2006,
        format: 'cd',
        genre: 'indie rock',
        label: 'Touch and Go Records',
        personal_rating: 5,
        autobiographical_order: 26,
      },
      {
        artist: 'TV on the Radio',
        title: 'Dear Science',
        release_year: 2008,
        format: 'vinyl',
        genre: 'indie rock',
        label: 'Touch and Go Records',
        personal_rating: 5,
        autobiographical_order: 27,
      },
      // LCD Soundsystem (autobio 28-29)
      {
        artist: 'LCD Soundsystem',
        title: 'Sound of Silver',
        release_year: 2007,
        format: 'vinyl',
        genre: 'electronic',
        label: 'DFA Records',
        personal_rating: 5,
        autobiographical_order: 28,
      },
      {        artist: 'LCD Soundsystem',
        title: 'This Is Happening',
        release_year: 2010,
        format: 'vinyl',
        genre: 'dance-punk',
        label: 'DFA Records',
        personal_rating: 5,
        autobiographical_order: 29,
      },
      // The National (autobio 30-31)
      {
        artist: 'The National',
        title: 'Boxer',
        release_year: 2007,
        format: 'cd',
        genre: 'indie rock',
        label: '4AD',
        personal_rating: 5,
        autobiographical_order: 30,
      },
      {
        artist: 'The National',
        title: 'High Violet',
        release_year: 2010,
        format: 'vinyl',
        genre: 'indie rock',
        label: '4AD',
        personal_rating: 5,
        autobiographical_order: 31,
      },    ];

    // Insert albums
    const albumMap = {};
    for (const album of albums) {
      const artistId = artistMap[album.artist];
      const result = await query(
        `INSERT INTO oml_albums (user_id, artist_id, title, release_year, format, genre, label, personal_rating, autobiographical_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
        [
          joeId,
          artistId,
          album.title,
          album.release_year,
          album.format,
          album.genre,
          album.label,
          album.personal_rating,
          album.autobiographical_order,
        ]
      );
      albumMap[`${album.artist} - ${album.title}`] = result.rows[0].id;
      console.log(`Seeded album: ${album.artist} - ${album.title}`);
    }

    // ============================================================
    // STORIES — Joe's real arc: Sausalito → finance → promoter → Brooklyn
    // ============================================================
    const stories = [
      // --- SAUSALITO & YOUTH ---
      {
        artist: 'The Grateful Dead',
        category: 'discovery',
        title: 'Sausalito Kid, Fillmore Tapes',
        content:
          "My dad had this tape of Live/Dead recorded at the Fillmore East. I was eight, maybe nine. Sausalito was a small world — you could walk down Gate 5 Road and see the houseboats, the fog rolling in off the bay. That tape became my escape hatch. By sixteen, I'd driven to the Fillmore a dozen times, just to stand outside. The city felt huge compared to Marin, but the music made it make sense.",
        tags: ['sausalito', 'marin', 'childhood', 'discovery', 'place'],
      },
      {
        artist: 'Primus',
        category: 'discovery',
        title: 'Weird Is the Gateway Drug',
        content:
          "Primus in the early nineties. Les Claypool's bass was from another planet. My older cousin played Sailing the Seas of Cheese at a family gathering. My mom thought it was chaos. But I was locked in. That's when I realized weird music wasn't the end of the line — it was the beginning. If you could sit with Primus being that strange, every other guitar-based music suddenly made sense. They taught me that complexity and funk could coexist.",
        tags: ['early-90s', 'bass', 'funk', 'weird', 'discovery'],
      },
      {
        artist: 'Pavement',
        category: 'discovery',
        title: 'College Radio Revelation',
        content:
          "Sophomore year at Berkeley, I was at KALX with a friend who worked the late shift. Three AM on a Tuesday. Slanted and Enchanted came on. Stephen Malkmus slurring, the guitars all fractured and perfect. My friend didn't say anything, just turned it up. We sat there for the whole album. That lo-fi disinterest became my religion. Pavement proved you didn't need polish to break your heart.",
        tags: ['college', 'berkeley', 'discovery', 'radio', 'lo-fi'],
      },
      // --- GRANDADDY ---
      {
        artist: 'Grandaddy',
        category: 'discovery',
        title: 'The Sophtware Slump and the End of California',
        content:          "The Sophtware Slump dropped in 2000 and it felt like a secret about California nobody else had found yet. Jason Lytle writing these vast, lonely, beautiful songs about technology and failure from Modesto — not LA, not SF, just the Central Valley where the state's promise goes to decompose. I played it on repeat during the dot-com bust. Everyone around me was watching their portfolios collapse, and Lytle was singing about broken machines and dying lawns. It was the most honest record about what was actually happening in this state.",
        tags: ['grandaddy', 'california', 'dot-com', 'space-rock', 'loss'],
      },
      // --- THE PROMOTER YEARS (2003-2005) ---
      {
        artist: 'The Decemberists',
        category: 'people',
        title: 'Booking The Decemberists Before Anyone Cared',
        content:
          "One of my first real bookings at Café Du Nord was The Decemberists. Colin Meloy and this ragged crew from Portland playing literary folk rock to maybe forty people in a basement bar on Market Street. Their label rep sent me Castaways and Cutouts on a burned CD. I listened once and called back within an hour. They played the Du Nord twice before Picaresque came out and suddenly everyone wanted them. That's the thing about talent buying — you hear a hundred demos, and then one makes you pick up the phone. I still have the setlist taped inside my desk drawer.",
        tags: ['cafe-du-nord', 'booking', 'promoter', 'decemberists', 'early-days'],
      },
      {
        artist: 'Spoon',
        category: 'live',
        title: 'Spoon at Café Du Nord — The Perfect Room',
        content:
          "Spoon at Café Du Nord, 2004. I booked them on the strength of Kill the Moonlight alone. Britt Daniel's guitar tone in that basement room — the low ceiling, the wood paneling, the 320-capacity crowd pressed close — it was like the venue was built for that band. Tight, minimal, every note deliberate. After the show, Britt and I talked for an hour at the bar about the economics of touring mid-level indie. He understood the business side better than most musicians I'd met. That was the night I realized I wasn't just booking acts, I was curating something.",
        tags: ['cafe-du-nord', 'booking', 'promoter', 'spoon', 'perfect-show'],
      },
      {
        artist: 'Iron and Wine',
        category: 'live',
        title: 'Sam Beam Solo at Hotel Utah',
        content:
          "Iron and Wine at Hotel Utah Saloon — just Sam Beam and an acoustic guitar. The Hotel Utah was my quietest room, intimate like a living room with a stage. Sub Pop had sent me The Creek Drank the Cradle and I knew immediately: this guy needs the Utah, not the Du Nord. You could hear every whisper, every fingerpick. The audience barely breathed. Forty people in that old saloon, the ornate Belgian back bar behind him, and Sam singing like he was alone in his bedroom. I booked him three more times. Each time the crowd got bigger. By Our Endless Numbered Days, he'd outgrown every room I had.",
        tags: ['hotel-utah', 'booking', 'promoter', 'iron-and-wine', 'intimate'],
      },
      {
        artist: 'Brian Jonestown Massacre',        category: 'moments',
        title: 'Anton Newcombe Almost Destroyed My Venue',
        content:
          "You haven't really promoted shows until Anton Newcombe has threatened to cancel mid-soundcheck. BJM at Café Du Nord — I knew the reputation, I'd seen Dig!, but I booked them anyway because Strung Out in Heaven is a masterpiece and the SF psych community would've rioted if I didn't. Anton showed up three hours late, got into a screaming match with the sound guy, played one of the most transcendent sets I've ever witnessed, then tried to leave through the kitchen without paying the bar tab. That's the promoter life: you're part therapist, part bouncer, part art patron. I wouldn't trade those nights for anything.",
        tags: ['cafe-du-nord', 'bjm', 'chaos', 'promoter', 'psych-rock'],
      },
      {
        artist: 'Deerhoof',
        category: 'places',
        title: 'Deerhoof and the Art of the Double Bill',
        content:
          "One of the things I got good at was building double bills — pairing a headliner with an opener that would make both audiences stay. Deerhoof at the Swedish American Music Hall, paired with a local noise act. The Swedish American was my biggest room, upstairs from the Du Nord, beautiful old hall with real acoustics. Deerhoof's chaos needed that space. Satomi's voice ricocheting off the walls, Greg Saunier's drums like controlled demolition. The local opener brought fifty people who'd never heard Deerhoof. By the end of the night, they were converts. That's what a good promoter does — builds a congregation.",
        tags: ['swedish-american-hall', 'booking', 'promoter', 'deerhoof', 'double-bill'],
      },
      {
        artist: 'Thee Oh Sees',
        category: 'discovery',
        title: 'John Dwyer Before the Garage Explosion',
        content:
          "I booked John Dwyer's earlier projects at the Du Nord before Thee Oh Sees became the name everyone knew. He was constantly reinventing, band names changing every few months, but the energy was always unmistakable. Psych garage that felt like it could collapse at any moment but never did. I put him on a Tuesday night — my experimental slot, low risk, see what happens. The room was half full but the energy was like a sold-out Saturday. John Dwyer taught me that the size of the crowd doesn't determine the size of the moment. Some of my best shows at the Du Nord were Tuesday nights.",
        tags: ['cafe-du-nord', 'thee-oh-sees', 'garage-rock', 'promoter', 'tuesday-nights'],
      },
      {
        artist: null,
        category: 'moments',
        title: 'A Thousand Shows',
        content:
          "Three years. Three venues. Café Du Nord, the Swedish American Music Hall, the Hotel Utah Saloon. Over a thousand shows. I went from trading equities at Genesis Merchant Group to trading in something that actually mattered to me. Every night was a negotiation — with labels, with agents, with bands who wanted more money than the door could cover, with sound guys who'd seen it all. I learned to read a room before the doors opened. I learned that a half-empty Tuesday could be more important than a sold-out Friday if the right people were there. I learned that music is a business, and the business is keeping the music alive. When I finally left to move to New York, I packed a box of flyers and setlists. That box is still in my closet in Carroll Gardens.",
        tags: ['cafe-du-nord', 'swedish-american-hall', 'hotel-utah', 'promoter', 'thousand-shows', 'career'],
      },      // --- TRANSITION TO NYC ---
      {
        artist: 'Radiohead',
        category: 'moments',
        title: 'Kid A and Starting Over in Brooklyn',
        content:
          "I'd been to New York before, but moving there in 2007 was different. I wasn't a kid with a backpack. I was a guy who'd run three music venues and traded derivatives, trying to figure out what comes next. Kid A had been my soundtrack for reinvention once before — that digital alienation, the sense that the old rules don't apply anymore. Playing it again in my new apartment in Carroll Gardens, unpacking boxes, I realized I'd been listening to that album at every turning point. Some records don't belong to a moment. They belong to every moment where you start over.",
        tags: ['brooklyn', 'carroll-gardens', 'move', 'nyc', 'reinvention'],
      },
      // --- BROOKLYN ERA ---
      {
        artist: 'TV on the Radio',
        category: 'people',
        title: 'Brooklyn Had Its Own Thing Going',
        content:
          "Coming from the SF scene, I thought I understood indie music communities. Brooklyn humbled me. TV on the Radio were doing something nobody in San Francisco had attempted — that feedback and soul mixture, art rock with a gospel heart. As a former promoter, I watched their rise with professional admiration. Tunde Adebimpe's voice cutting through electronics, David Sitek's production chaos. I knew what it took to fill a room, and these guys could've filled any room I'd ever booked. The Brooklyn scene wasn't better or worse than SF — it was its own animal entirely.",
        tags: ['brooklyn', 'scene', 'tv-on-the-radio', 'art-rock', 'promoter-eye'],
      },
      {
        artist: 'Yeah Yeah Yeahs',
        category: 'live',
        title: 'Bowery Ballroom, 2008 — A Promoter in the Crowd',
        content:
          "Yeah Yeah Yeahs at Bowery Ballroom. Karen O commanding the stage like the room was her living room. As someone who'd booked a thousand shows, I watched differently than most people in the audience. I watched the lighting cues, the monitor mix, the way the crowd moved. But Karen O made me forget all of that. She made me just be a fan again. Raw and confident, chaotic and precise. That's the rarest thing — an artist who makes even the industry people stop calculating and just feel it.",
        tags: ['concert', 'bowery-ballroom', 'nyc', 'yeah-yeah-yeahs', 'fan-again'],
      },
      {
        artist: 'Arcade Fire',
        category: 'discovery',
        title: 'Someone Handed Me Funeral at a Party',        content:
          "2004, some girl at a party in the Mission. 'You need to hear this,' she said, handing me a burned CD. I was still in San Francisco, still booking the Du Nord. Funeral. I listened on headphones that night and called my contact at Merge Records the next morning asking if Arcade Fire would play one of my rooms. They were already too big. The orchestration, Win Butler's voice — it felt like I'd never heard rock music before. That's the promoter's curse: you hear something transcendent and your first thought is 'I need to book this.'",
        tags: ['san-francisco', 'mission', 'arcade-fire', 'discovery', 'promoter-instinct'],
      },
      {
        artist: 'LCD Soundsystem',
        category: 'live',
        title: 'Madison Square Garden, April 2, 2011 — The Last Show',
        content:
          "Everyone was there that night. The whole city felt like it was in that room. James Murphy with tears running down his face during 'All My Friends.' I'd been in a thousand rooms watching a thousand bands. I'd seen sound checks go wrong, egos explode, magic happen in half-empty bars on Tuesday nights. But this was something else. Twenty thousand people mourning and celebrating at the same time. I thought about the Du Nord, the Hotel Utah — rooms where you could reach out and touch the band. This was the opposite scale, but the same alchemy. When the lights came up, nobody moved.",
        tags: ['concert', 'madison-square-garden', 'nyc', 'transcendent', 'farewell'],
      },
      {
        artist: 'The National',
        category: 'live',
        title: 'Beacon Theatre — The Baritone Moment',
        content:
          "The National at Beacon Theatre. Matt Berninger's baritone fills that old theater like it was built for him. He sings about regret and longing and American malaise, and in that moment, you're not alone with those feelings anymore. I'd booked baritone singers at the Du Nord — guys with big voices in small rooms. But the Beacon is a different beast. Two thousand seven hundred seats, and Berninger made every one of them feel intimate. After the show, we went to a dive bar on the Upper West Side. That's what I missed about promoting — the after-show drink where everything that just happened sinks in.",
        tags: ['concert', 'beacon-theatre', 'nyc', 'the-national', 'baritone'],
      },
      {
        artist: 'LCD Soundsystem',
        category: 'people',
        title: 'Dancing on Rooftops',
        content:
          "Sound of Silver was the soundtrack to my first years in New York. 'All My Friends' on repeat. Rooftop parties in Carroll Gardens and the Lower East Side, dancing until the F train stopped running. After years of being the guy behind the board — the promoter, the talent buyer, the one watching the room instead of the stage — I was finally just a person at the party. Nobody knew I'd produced a thousand shows. Nobody cared. The music was the only credential that mattered.",
        tags: ['brooklyn', 'carroll-gardens', 'rooftops', 'dancing', 'nyc', 'freedom'],
      },
      {
        artist: 'Grandaddy',        category: 'people',
        title: 'The Forum and the Faithful',
        content:
          "I'm still on the Grandaddy forum. Jason Lytle retired the band, came back, retired again. The rest of us are still there, talking about Under the Western Freeway like it came out yesterday. There's something about Grandaddy that attracts a certain kind of person — people who think technology is beautiful and sad at the same time, people who grew up in California but never quite fit the California narrative. The Sophtware Slump is our Sgt. Pepper's. I've never met most of these people, but I know them better than some friends I see every week.",
        tags: ['grandaddy', 'online-community', 'forum', 'california', 'fandom'],
      },
      {
        artist: 'Spoon',
        category: 'discovery',
        title: 'Gimme Fiction and the Art of Restraint',
        content:
          "Gimme Fiction came out the year I left the venues. Spoon had become the band I measured every other booking against — consistent, smart, never wasting a note. Britt Daniel understood something most musicians don't: what you leave out matters more than what you put in. I learned the same thing promoting. Don't overbook a night. Don't oversell a room. Let the music breathe. Gimme Fiction is the sound of a band that knows exactly what it is. I aspire to that kind of clarity.",
        tags: ['spoon', 'restraint', 'gimme-fiction', 'philosophy', 'promoter-lessons'],
      },
    ];

    // Insert stories
    const storyMap = {};
    for (const story of stories) {
      const artistId = story.artist ? artistMap[story.artist] : null;
      const result = await query(
        `INSERT INTO oml_stories (user_id, artist_id, category, title, content, tags, is_private)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [joeId, artistId, story.category, story.title, story.content, JSON.stringify(story.tags), true]
      );
      storyMap[story.title] = result.rows[0].id;
      console.log(`Seeded story: ${story.title}`);
    }

    // ============================================================
    // CONCERT DATA — 1000+ shows generated from Joe's timeline
    // ============================================================
    const { generateConcerts } = await import('./concert-generator.js');
    const generatedConcerts = generateConcerts(artistMap);

    // Also keep a few hand-picked memorable ones with setlists
    const memorableConcerts = [
      {
        artist: 'The Decemberists',
        venue: 'Café Du Nord',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2003-09-12',
        rating: 5,
        companions: 'Promoted this show',
        setlist: ['July, July!', 'Here I Dreamt I Was an Architect', 'The Soldiering Life', 'Red Right Ankle', 'I Was Meant for the Stage'],
      },
      {
        artist: 'Spoon',
        venue: 'Café Du Nord',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2004-03-20',
        rating: 5,
        companions: 'Promoted this show',
        setlist: ['The Way We Get By', 'Small Stakes', 'Paper Tiger', 'Jonathon Fisk', 'Everything Hits at Once'],
      },
      {
        artist: 'Iron and Wine',
        venue: 'Hotel Utah Saloon',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2003-06-14',        rating: 5,
        companions: 'Promoted this show',
        setlist: ['Bird Stealing Bread', 'Upward Over the Mountain', 'Lion\'s Mane', 'Naked as We Came', 'The Trapeze Swinger'],
      },
      {
        artist: 'Brian Jonestown Massacre',
        venue: 'Café Du Nord',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2004-10-30',
        rating: 4,
        companions: 'Promoted this show (barely survived)',
        setlist: ['Anemone', 'Straight Up and Down', 'Nevertheless', 'When Jokers Attack', 'Servo'],
      },
      {
        artist: 'Deerhoof',
        venue: 'Swedish American Music Hall',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2005-04-22',
        rating: 5,
        companions: 'Promoted this show',
        setlist: ['Paradise Girls', 'Panda Panda Panda', 'The Perfect Me', '+81', 'Sealed with a Kiss'],
      },
      {
        artist: 'Thee Oh Sees',
        venue: 'Café Du Nord',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2004-08-17',        rating: 5,
        companions: 'Promoted this show (Tuesday night)',
        setlist: ['Block of Ice', 'The Dream', 'Contraption', 'I Was Denied', 'Tidal Wave'],
      },
      {
        artist: 'Primus',
        venue: 'The Fillmore',
        city: 'San Francisco',
        state: 'CA',
        concert_date: '2003-12-31',
        rating: 4,
        companions: 'Cousin from Marin',
        setlist: ['Jerry Was a Race Car Driver', 'My Name Is Mud', 'Sailing the Seas of Cheese', 'Mr. Knowitall', 'Too Many Puppies'],
      },
      // === BROOKLYN ERA SHOWS ===
      {
        artist: 'Yeah Yeah Yeahs',
        venue: 'Bowery Ballroom',
        city: 'New York',
        state: 'NY',
        concert_date: '2008-04-17',
        rating: 5,
        companions: 'Solo',
        setlist: ['Rich', 'Gold Lion', 'Maps', 'Y Control', 'Pin', 'Cheated Hearts'],
      },
      {
        artist: 'TV on the Radio',
        venue: 'Music Hall of Williamsburg',
        city: 'Brooklyn',
        state: 'NY',        concert_date: '2008-09-23',
        rating: 5,
        companions: 'Brooklyn friends',
        setlist: ['Staring at the Sun', 'DLZ', 'Wolf Like Me', 'Lover\'s Day', 'Province'],
      },
      {
        artist: 'LCD Soundsystem',
        venue: 'Madison Square Garden',
        city: 'New York',
        state: 'NY',
        concert_date: '2011-04-02',
        rating: 5,
        companions: 'Wife',
        setlist: [
          'All My Friends',
          'Get Innocuous!',
          'Daft Punk Is Playing at My House',
          'Dance Yrself Clean',
          'New York I Love You',
        ],
      },
      {
        artist: 'Arcade Fire',
        venue: 'United Palace Theatre',
        city: 'New York',
        state: 'NY',
        concert_date: '2007-11-15',
        rating: 5,
        companions: 'Solo',
        setlist: ['Neighborhood #1 (Tunnels)', 'Power Out', 'No Cars Go', 'Wake Up', 'Rebellion (Lies)'],      },
      {
        artist: 'The National',
        venue: 'Beacon Theatre',
        city: 'New York',
        state: 'NY',
        concert_date: '2010-06-11',
        rating: 5,
        companions: 'Wife',
        setlist: ['Fake Empire', 'Bloodbuzz Ohio', 'About Today', 'Boxer', 'Mr. November', 'Terrible Love'],
      },
      {
        artist: 'Radiohead',
        venue: 'Roseland Ballroom',
        city: 'New York',
        state: 'NY',
        concert_date: '2011-09-28',
        rating: 5,
        companions: 'College friend visiting',
        setlist: ['Paranoid Android', 'Bloom', 'The National Anthem', 'Fake Plastic Trees', 'Everything In Its Right Place'],
      },
    ];

    // Insert memorable concerts (with setlists)
    for (const concert of memorableConcerts) {
      const artistId = artistMap[concert.artist];
      await query(
        `INSERT INTO oml_concerts (user_id, artist_id, venue, city, state, concert_date, rating, companions, setlist)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          joeId, artistId, concert.venue, concert.city, concert.state,
          concert.concert_date, concert.rating, concert.companions,
          JSON.stringify(concert.setlist || []),
        ]
      );
    }
    console.log(`Seeded ${memorableConcerts.length} memorable concerts with setlists`);

    // Insert 1000+ generated concerts (batch insert for speed)
    console.log(`Seeding ${generatedConcerts.length} generated concerts...`);
    const BATCH_SIZE = 50;
    for (let i = 0; i < generatedConcerts.length; i += BATCH_SIZE) {
      const batch = generatedConcerts.slice(i, i + BATCH_SIZE);
      const values = [];
      const params = [];
      let paramIdx = 1;

      for (const concert of batch) {
        const artistId = artistMap[concert.artist] || null;
        values.push(`($${paramIdx}, $${paramIdx+1}, $${paramIdx+2}, $${paramIdx+3}, $${paramIdx+4}, $${paramIdx+5}, $${paramIdx+6}, $${paramIdx+7})`);
        params.push(joeId, artistId, concert.venue, concert.city, concert.state, concert.concert_date, concert.rating, concert.companions);
        paramIdx += 8;
      }

      await query(
        `INSERT INTO oml_concerts (user_id, artist_id, venue, city, state, concert_date, rating, companions)
         VALUES ${values.join(', ')}`,
        params
      );

      if ((i + BATCH_SIZE) % 200 === 0 || i + BATCH_SIZE >= generatedConcerts.length) {
        console.log(`  Seeded ${Math.min(i + BATCH_SIZE, generatedConcerts.length)}/${generatedConcerts.length} concerts`);
      }
    }
    console.log(`✓ Total concerts seeded: ${memorableConcerts.length + generatedConcerts.length}`);

    // Create connections (joe to admin and joe to demo)
    const adminResult = await query('SELECT id FROM oml_users WHERE username = $1', ['admin']);
    const demoResult = await query('SELECT id FROM oml_users WHERE username = $1', ['demo']);

    if (adminResult.rows.length > 0) {
      const adminId = adminResult.rows[0].id;
      const existingConn = await query(
        'SELECT id FROM oml_connections WHERE inviter_id = $1 AND invitee_id = $2',
        [adminId, joeId]
      );

      if (existingConn.rows.length === 0) {
        await query(
          `INSERT INTO oml_connections (inviter_id, invitee_id, status)
           VALUES ($1, $2, $3)`,
          [adminId, joeId, 'accepted']
        );
        console.log('Seeded connection: admin -> joe (accepted)');
      }
    }

    if (demoResult.rows.length > 0) {
      const demoId = demoResult.rows[0].id;
      const existingConn = await query(
        'SELECT id FROM oml_connections WHERE inviter_id = $1 AND invitee_id = $2',
        [demoId, joeId]
      );

      if (existingConn.rows.length === 0) {
        await query(
          `INSERT INTO oml_connections (inviter_id, invitee_id, status)
           VALUES ($1, $2, $3)`,
          [demoId, joeId, 'accepted']
        );
        console.log('Seeded connection: demo -> joe (accepted)');
      }
    }

  } // end if (!artistsAlreadySeeded)

    // ============================================================
    // CONCERT CATCH-UP — Seed generated concerts if missing
    // This runs even when artists already exist (e.g. after DB was
    // seeded before the concert generator was added)
    // ============================================================
    const existingConcerts = await query(
      'SELECT COUNT(*) as count FROM oml_concerts WHERE user_id = $1',
      [joeId]
    );
    const concertCount = parseInt(existingConcerts.rows[0].count);

    if (concertCount < 100) {
      console.log(`Only ${concertCount} concerts found — running concert generator catch-up...`);

      // Build artistMap from existing artists in the DB
      const existingArtistRows = await query(
        'SELECT id, name FROM oml_artists WHERE user_id = $1',
        [joeId]
      );
      const catchUpArtistMap = {};
      for (const row of existingArtistRows.rows) {
        catchUpArtistMap[row.name] = row.id;
      }

      const { generateConcerts } = await import('./concert-generator.js');
      const generatedConcerts = generateConcerts(catchUpArtistMap);

      console.log(`Seeding ${generatedConcerts.length} generated concerts (catch-up)...`);
      const BATCH_SIZE = 50;
      for (let i = 0; i < generatedConcerts.length; i += BATCH_SIZE) {
        const batch = generatedConcerts.slice(i, i + BATCH_SIZE);
        const values = [];
        const params = [];
        for (const concert of batch) {
          const artistId = catchUpArtistMap[concert.artist] || null;
          const offset = params.length;
          values.push(`($${offset+1}, $${offset+2}, $${offset+3}, $${offset+4}, $${offset+5}, $${offset+6}, $${offset+7}, $${offset+8})`);
          params.push(joeId, artistId, concert.venue, concert.city, concert.state, concert.concert_date, concert.rating, concert.companions);
        }
        if (values.length > 0) {
          await query(
            `INSERT INTO oml_concerts (user_id, artist_id, venue, city, state, concert_date, rating, companions)
             VALUES ${values.join(', ')}`,
            params
          );
          console.log(`  Seeded ${Math.min(i + BATCH_SIZE, generatedConcerts.length)}/${generatedConcerts.length} concerts (catch-up)`);
        }
      }
      console.log(`✓ Concert catch-up complete: ${generatedConcerts.length} concerts added`);
    } else {
      console.log(`${concertCount} concerts already exist — skipping concert catch-up`);
    }

    // ============================================================
    // OPEN TICKET — Seed the Equitable Distribution Engine
    // ============================================================
    const existingListings = await query(
      'SELECT COUNT(*) as count FROM oml_ticket_listings'
    );

    if (parseInt(existingListings.rows[0].count) === 0) {
      console.log('Seeding Open Ticket exchange data...');

      const adminRes = await query('SELECT id FROM oml_users WHERE username = $1', ['admin']);
      const demoRes = await query('SELECT id FROM oml_users WHERE username = $1', ['demo']);
      const adminId2 = adminRes.rows.length > 0 ? adminRes.rows[0].id : null;
      const demoId2 = demoRes.rows.length > 0 ? demoRes.rows[0].id : null;

      // Seed ticket listings — upcoming shows, face value only
      const ticketListings = [];

      if (adminId2) {
        ticketListings.push(
          // Admin has spare tickets
          {
            user_id: adminId2,
            listing_type: 'available',
            artist_name: 'LCD Soundsystem',
            venue: 'Brooklyn Steel',
            city: 'Brooklyn',
            state: 'NY',
            event_date: '2026-06-14',
            face_value: 75.00,
            asking_price: 75.00,
            quantity: 2,
            section: 'GA Floor',
            notes: 'Can\'t make it — want these to go to a real fan',
          },
          {
            user_id: adminId2,
            listing_type: 'available',
            artist_name: 'The National',
            venue: 'Beacon Theatre',            city: 'New York',
            state: 'NY',
            event_date: '2026-07-08',
            face_value: 95.00,
            asking_price: 95.00,
            quantity: 2,
            section: 'Orchestra Row K',
            notes: 'Great seats, work conflict came up',
          },
          {
            user_id: adminId2,
            listing_type: 'available',
            artist_name: 'Fontaines D.C.',
            venue: 'Webster Hall',
            city: 'New York',
            state: 'NY',
            event_date: '2026-05-22',
            face_value: 45.00,
            asking_price: 45.00,
            quantity: 1,
            section: 'GA',
            notes: 'Solo ticket, balcony view is solid',
          },
        );
      }

      if (demoId2) {
        ticketListings.push(
          {
            user_id: demoId2,            listing_type: 'available',
            artist_name: 'Thee Oh Sees',
            venue: 'Music Hall of Williamsburg',
            city: 'Brooklyn',
            state: 'NY',
            event_date: '2026-06-28',
            face_value: 35.00,
            asking_price: 35.00,
            quantity: 2,
            section: 'GA',
            notes: 'High energy show, passing these to the community',
          },
          {
            user_id: demoId2,
            listing_type: 'available',
            artist_name: 'Radiohead',
            venue: 'Madison Square Garden',
            city: 'New York',
            state: 'NY',
            event_date: '2026-08-15',
            face_value: 125.00,
            asking_price: 125.00,
            quantity: 2,
            section: 'Section 101 Row 12',
            notes: 'Face value, no markup. Real fans only.',
          },
          // Demo wants a ticket
          {
            user_id: demoId2,
            listing_type: 'wanted',            artist_name: 'Arcade Fire',
            venue: 'United Palace Theatre',
            city: 'New York',
            state: 'NY',
            event_date: '2026-09-20',
            face_value: null,
            asking_price: 85.00,
            quantity: 2,
            section: null,
            notes: 'Looking for 2 tickets, willing to pay face value',
          },
        );
      }

      // Joe also wants a ticket
      ticketListings.push({
        user_id: joeId,
        listing_type: 'wanted',
        artist_name: 'Pavement',
        venue: 'Kings Theatre',
        city: 'Brooklyn',
        state: 'NY',
        event_date: '2026-07-19',
        face_value: null,
        asking_price: 65.00,
        quantity: 2,
        section: null,
        notes: 'Desperate for Pavement tickets. Name your price (face value obv)',
      });      // Joe has a spare ticket too
      ticketListings.push({
        user_id: joeId,
        listing_type: 'available',
        artist_name: 'Spoon',
        venue: 'Bowery Ballroom',
        city: 'New York',
        state: 'NY',
        event_date: '2026-05-30',
        face_value: 55.00,
        asking_price: 55.00,
        quantity: 1,
        section: 'GA',
        notes: 'One extra from my pair. Britt Daniel never disappoints.',
      });

      for (const listing of ticketListings) {
        await query(
          `INSERT INTO oml_ticket_listings (
            user_id, listing_type, artist_name, venue, city, state, event_date,
            face_value, asking_price, quantity, section, notes, status,
            expires_at, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'active',
            NOW() + INTERVAL '30 days', NOW(), NOW())`,
          [
            listing.user_id, listing.listing_type, listing.artist_name,
            listing.venue, listing.city, listing.state, listing.event_date,
            listing.face_value, listing.asking_price, listing.quantity,
            listing.section || null, listing.notes || null,
          ]        );
        console.log(`Seeded ticket listing: ${listing.artist_name} at ${listing.venue} (${listing.listing_type})`);
      }

      // Seed initial trust scores
      const usersToScore = [joeId];
      if (adminId2) usersToScore.push(adminId2);
      if (demoId2) usersToScore.push(demoId2);

      for (const userId of usersToScore) {
        const [userConcerts, userStories, userConnections] = await Promise.all([
          query('SELECT COUNT(*) as count FROM oml_concerts WHERE user_id = $1', [userId]),
          query('SELECT COUNT(*) as count FROM oml_stories WHERE user_id = $1', [userId]),
          query("SELECT COUNT(*) as count FROM oml_connections WHERE (inviter_id = $1 OR invitee_id = $1) AND status = 'accepted'", [userId]),
        ]);

        const concertsCount = parseInt(userConcerts.rows[0].count);
        const storiesCount = parseInt(userStories.rows[0].count);
        const connectionsCount = parseInt(userConnections.rows[0].count);

        let score = 20;
        score += Math.min(concertsCount * 3, 20);
        score += Math.min(storiesCount * 2, 10);
        score += Math.min(connectionsCount * 2, 15);
        score = Math.min(score, 100);

        await query(
          `INSERT INTO oml_trust_scores (user_id, score, concerts_attended, stories_written, connections_count, successful_exchanges, account_age_days, last_calculated)
           VALUES ($1, $2, $3, $4, $5, 0, 30, NOW())
           ON CONFLICT (user_id) DO UPDATE SET score = $2, concerts_attended = $3, stories_written = $4, connections_count = $5, last_calculated = NOW()`,
          [userId, score, concertsCount, storiesCount, connectionsCount]
        );
        console.log(`Seeded trust score for user ${userId}: ${score}`);
      }

      console.log('Open Ticket seed data completed');
    }

    console.log('Demo data seeding completed successfully for joe');
  } catch (err) {
    console.error('Error seeding demo data:', err);
    throw err;
  }
}