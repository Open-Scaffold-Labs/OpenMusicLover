import { query } from '../db.js';

const GENRE_TAXONOMY = [
  {
    name: 'Rock',
    color: '#E53E3E',
    children: ['Classic Rock', 'Garage Rock', 'Psychedelic Rock', 'Prog Rock', 'Post-Rock'],
  },
  {
    name: 'Pop',
    color: '#ED64A6',
    children: ['Synth-pop', 'Indie Pop', 'Dance-pop', 'Pop Punk', 'K-pop'],
  },
  {
    name: 'Hip-Hop',
    color: '#805AD5',
    children: ['Trap', 'Boom Bap', 'Conscious Hip-Hop', 'G-Funk', 'Cloud Rap'],
  },
  {
    name: 'R&B/Soul',
    color: '#D69E2E',
    children: ['Classic Soul', 'Neo Soul', 'Contemporary R&B', 'Funk', 'Smooth R&B'],
  },
  {
    name: 'Country',
    color: '#DD6B20',
    children: ['Outlaw Country', 'Country Rock', 'Honky Tonk', 'Bluegrass', 'Americana'],
  },
  {
    name: 'Jazz',
    color: '#2B6CB0',
    children: ['Bebop', 'Cool Jazz', 'Free Jazz', 'Fusion', 'Modal Jazz'],
  },
  {
    name: 'Blues',
    color: '#2C5282',
    children: ['Delta Blues', 'Chicago Blues', 'Electric Blues', 'Rhythm & Blues', 'British Blues'],
  },
  {
    name: 'Electronic',
    color: '#00B5D8',
    children: ['House', 'Techno', 'Ambient', 'Drum & Bass', 'Synthwave'],
  },
  {
    name: 'Folk',
    color: '#38A169',
    children: ['Indie Folk', 'Folk Rock', 'Traditional Folk', 'Contemporary Folk', 'Freak Folk'],
  },
  {
    name: 'Classical',
    color: '#718096',
    children: ['Symphony', 'Chamber Music', 'Concerto', 'Opera', 'Baroque'],
  },
  {
    name: 'Metal',
    color: '#1A202C',
    children: ['Heavy Metal', 'Thrash Metal', 'Black Metal', 'Death Metal', 'Progressive Metal'],
  },
  {
    name: 'Punk',
    color: '#F56565',
    children: ['Punk Rock', 'Pop Punk', 'Post-Punk', 'Hardcore Punk', 'Garage Punk'],
  },
  {
    name: 'Indie',
    color: '#9F7AEA',
    children: ['Indie Rock', 'Indie Pop', 'Indie Folk', 'Lo-fi', 'Math Rock'],
  },
  {
    name: 'Alternative',
    color: '#667EEA',
    children: ['Alternative Rock', 'Dream Pop', 'Shoegaze', 'Noise Rock', 'Grunge'],
  },
  {
    name: 'Latin',
    color: '#E53E3E',
    children: ['Salsa', 'Reggaeton', 'Bossa Nova', 'Cumbia', 'Bachata'],
  },
  {
    name: 'Reggae',
    color: '#38A169',
    children: ['Roots Reggae', 'Dancehall', 'Dub', 'Reggae Fusion', 'Ska'],
  },
  {
    name: 'World',
    color: '#D69E2E',
    children: ['African Music', 'Asian Music', 'Middle Eastern', 'Celtic', 'Tropical'],
  },
  {
    name: 'Gospel',
    color: '#805AD5',
    children: ['Traditional Gospel', 'Contemporary Gospel', 'Southern Gospel', 'Soul Gospel', 'A Cappella'],
  },
  {
    name: 'Funk',
    color: '#ED8936',
    children: ['Funk Rock', 'Funk Soul', 'Minneapolis Sound', 'P-Funk', 'Boogie Funk'],
  },
  {
    name: 'Americana',
    color: '#C05621',
    children: ['Outlaw Country', 'Roots Rock', 'Alt-Country', 'Bluegrass', 'Honky Tonk'],
  },
];

export async function seedGenreTaxonomy() {
  try {
    // Check if genres already exist
    const existing = await query('SELECT COUNT(*) as count FROM oml_genres');

    if (existing.rows[0].count > 0) {
      console.log('Genre taxonomy already seeded');
      return;
    }

    let sortOrder = 0;

    for (const genre of GENRE_TAXONOMY) {
      // Insert top-level genre
      const parentResult = await query(`
        INSERT INTO oml_genres (name, slug, color, sort_order, description)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id
      `, [
        genre.name,
        genre.name.toLowerCase().replace(/\s+/g, '-'),
        genre.color,
        sortOrder++,
        `${genre.name} music and artists`,
      ]);

      const parentId = parentResult.rows[0].id;

      // Insert subgenres
      for (let i = 0; i < genre.children.length; i++) {
        const child = genre.children[i];
        await query(`
          INSERT INTO oml_genres (name, slug, parent_id, description)
          VALUES ($1, $2, $3, $4)
        `, [
          child,
          child.toLowerCase().replace(/\s+/g, '-'),
          parentId,
          `${child} music`,
        ]);
      }
    }

    console.log('Genre taxonomy seeded successfully');
  } catch (err) {
    console.error('Error seeding genre taxonomy:', err);
    throw err;
  }
}
