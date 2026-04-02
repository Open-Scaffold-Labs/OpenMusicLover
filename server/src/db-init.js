import { query } from './db.js';

export async function initDb() {
  try {
    // Create users table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(100) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        name VARCHAR(200),
        email VARCHAR(200),
        role VARCHAR(50) DEFAULT 'user',
        avatar_url TEXT,
        bio TEXT,
        favorite_genres JSONB DEFAULT '[]',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create artists table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_artists (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        name VARCHAR(300) NOT NULL,
        image_url TEXT,
        genres JSONB DEFAULT '[]',
        discogs_id VARCHAR(100),
        musicbrainz_id VARCHAR(100),
        discovery_year INT,
        personal_rating INT CHECK (personal_rating BETWEEN 1 AND 5),
        notes TEXT,
        sort_order INT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create albums table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_albums (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        artist_id INT REFERENCES oml_artists(id) ON DELETE CASCADE,
        title VARCHAR(500) NOT NULL,
        cover_url TEXT,
        back_cover_url TEXT,
        release_year INT,
        format VARCHAR(50),
        discogs_id VARCHAR(100),
        musicbrainz_id VARCHAR(100),
        genre VARCHAR(200),
        label VARCHAR(200),
        discovery_date DATE,
        autobiographical_order INT,
        personal_rating INT CHECK (personal_rating BETWEEN 1 AND 5),
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create concerts table (before stories, which references it)
    await query(`
      CREATE TABLE IF NOT EXISTS oml_concerts (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        artist_id INT REFERENCES oml_artists(id) ON DELETE CASCADE,
        venue VARCHAR(500),
        city VARCHAR(200),
        state VARCHAR(100),
        country VARCHAR(100) DEFAULT 'US',
        concert_date DATE,
        setlist JSONB DEFAULT '[]',
        companions TEXT,
        notes TEXT,
        rating INT CHECK (rating BETWEEN 1 AND 5),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create stories table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_stories (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        artist_id INT REFERENCES oml_artists(id) ON DELETE SET NULL,
        album_id INT REFERENCES oml_albums(id) ON DELETE SET NULL,
        concert_id INT REFERENCES oml_concerts(id) ON DELETE SET NULL,
        category VARCHAR(50) NOT NULL,
        title VARCHAR(500),
        content TEXT NOT NULL,
        tags JSONB DEFAULT '[]',
        is_private BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create artifacts table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_artifacts (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        story_id INT REFERENCES oml_stories(id) ON DELETE SET NULL,
        artist_id INT REFERENCES oml_artists(id) ON DELETE SET NULL,
        album_id INT REFERENCES oml_albums(id) ON DELETE SET NULL,
        type VARCHAR(50),
        file_url TEXT,
        thumbnail_url TEXT,
        caption TEXT,
        artifact_date DATE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Create connections table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_connections (
        id SERIAL PRIMARY KEY,
        inviter_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        invitee_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        status VARCHAR(20) DEFAULT 'pending',
        invite_message TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(inviter_id, invitee_id)
      )
    `);

    // Create activity table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_activity (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        entity_type VARCHAR(50),
        entity_id INT,
        action VARCHAR(50),
        details TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // --- Open Ticket: Ticket Exchange Tables ---

    // Ticket listings — tickets available or wanted
    await query(`
      CREATE TABLE IF NOT EXISTS oml_ticket_listings (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        listing_type VARCHAR(20) NOT NULL DEFAULT 'available',
        artist_name VARCHAR(300) NOT NULL,
        venue VARCHAR(500) NOT NULL,
        city VARCHAR(200),
        state VARCHAR(100),
        event_date DATE NOT NULL,
        face_value DECIMAL(10,2),
        asking_price DECIMAL(10,2),
        quantity INT DEFAULT 1 CHECK (quantity BETWEEN 1 AND 4),
        section VARCHAR(200),
        notes TEXT,
        status VARCHAR(20) DEFAULT 'active',
        concert_id INT REFERENCES oml_concerts(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '30 days')
      )
    `);

    // Trust scores — built from community activity
    await query(`
      CREATE TABLE IF NOT EXISTS oml_trust_scores (
        id SERIAL PRIMARY KEY,
        user_id INT UNIQUE REFERENCES oml_users(id) ON DELETE CASCADE,
        score INT DEFAULT 50 CHECK (score BETWEEN 0 AND 100),
        concerts_attended INT DEFAULT 0,
        stories_written INT DEFAULT 0,
        connections_count INT DEFAULT 0,
        successful_exchanges INT DEFAULT 0,
        listings_created INT DEFAULT 0,
        account_age_days INT DEFAULT 0,
        phone_verified BOOLEAN DEFAULT false,
        last_calculated TIMESTAMPTZ DEFAULT NOW(),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Ticket exchange offers — bids on listings
    await query(`
      CREATE TABLE IF NOT EXISTS oml_ticket_offers (
        id SERIAL PRIMARY KEY,
        listing_id INT REFERENCES oml_ticket_listings(id) ON DELETE CASCADE,
        buyer_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        seller_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        offered_price DECIMAL(10,2),
        message TEXT,
        status VARCHAR(20) DEFAULT 'pending',
        is_friend BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Exchange transactions — completed transfers
    await query(`
      CREATE TABLE IF NOT EXISTS oml_ticket_exchanges (
        id SERIAL PRIMARY KEY,
        listing_id INT REFERENCES oml_ticket_listings(id) ON DELETE SET NULL,
        offer_id INT REFERENCES oml_ticket_offers(id) ON DELETE SET NULL,
        seller_id INT REFERENCES oml_users(id) ON DELETE SET NULL,
        buyer_id INT REFERENCES oml_users(id) ON DELETE SET NULL,
        artist_name VARCHAR(300),
        venue VARCHAR(500),
        event_date DATE,
        final_price DECIMAL(10,2),
        face_value DECIMAL(10,2),
        status VARCHAR(20) DEFAULT 'completed',
        completed_at TIMESTAMPTZ DEFAULT NOW(),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Purchase limits — daily purchase tracking for equitable distribution
    await query(`
      CREATE TABLE IF NOT EXISTS oml_purchase_limits (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        event_date DATE NOT NULL,
        tickets_purchased_today INT DEFAULT 0,
        last_purchase_at TIMESTAMPTZ DEFAULT NOW(),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, event_date)
      )
    `);

    // Notifications — alerts for ticket matches, friend activity, etc.
    await query(`
      CREATE TABLE IF NOT EXISTS oml_notifications (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL DEFAULT 'ticket_match',
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        link VARCHAR(255),
        related_id INT,
        is_read BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Migrations — add columns that may not exist on older databases
    await query(`
      ALTER TABLE oml_albums ADD COLUMN IF NOT EXISTS back_cover_url TEXT
    `).catch(() => {});

    console.log('Database tables initialized successfully');
  } catch (err) {
    console.error('Error initializing database:', err);
    throw err;
  }
}
