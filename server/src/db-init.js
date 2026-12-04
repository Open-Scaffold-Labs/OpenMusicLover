import { query } from './db.js';
import { STEPUP_TABLE_SQL } from './stepup.js';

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
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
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
    // ─── Open Ticket: Ticket Exchange Tables ───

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
    // ─── Tracks: Song-level data for albums ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_tracks (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        album_id INT REFERENCES oml_albums(id) ON DELETE CASCADE,
        track_number INT NOT NULL,
        title VARCHAR(500) NOT NULL,
        duration_ms INT,
        spotify_id VARCHAR(100),
        spotify_url VARCHAR(500),
        preview_url VARCHAR(500),
        is_favorite BOOLEAN DEFAULT false,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Venues: the foundation for ticketing across verticals ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_venues (
        id SERIAL PRIMARY KEY,
        name VARCHAR(500) NOT NULL,
        slug VARCHAR(200) UNIQUE,
        city VARCHAR(200),
        state VARCHAR(100),
        country VARCHAR(100) DEFAULT 'US',
        address VARCHAR(500),
        zip VARCHAR(20),
        lat DECIMAL(10,7),
        lng DECIMAL(10,7),
        capacity INT,
        venue_type VARCHAR(100) DEFAULT 'arena',
        description TEXT,
        image_url TEXT,
        seatmap_svg TEXT,
        website VARCHAR(500),
        phone VARCHAR(50),
        parking_info TEXT,
        accessibility_info TEXT,
        age_policy VARCHAR(100),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Venue Sections: seating/standing areas within a venue ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_venue_sections (
        id SERIAL PRIMARY KEY,
        venue_id INT REFERENCES oml_venues(id) ON DELETE CASCADE,
        name VARCHAR(200) NOT NULL,
        section_type VARCHAR(50) DEFAULT 'seated',
        capacity INT NOT NULL DEFAULT 0,
        row_count INT,
        seats_per_row INT,
        color VARCHAR(20),
        sort_order INT DEFAULT 0,
        description TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Events: shows/games/etc. booked at venues ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_events (
        id SERIAL PRIMARY KEY,
        venue_id INT REFERENCES oml_venues(id) ON DELETE CASCADE,
        title VARCHAR(500) NOT NULL,
        artist_name VARCHAR(300),
        event_type VARCHAR(50) DEFAULT 'concert',
        event_date DATE NOT NULL,
        doors_time TIME,
        start_time TIME,
        end_time TIME,
        description TEXT,
        image_url TEXT,
        opener VARCHAR(300),
        age_restriction VARCHAR(50),
        status VARCHAR(20) DEFAULT 'on_sale',
        is_sold_out BOOLEAN DEFAULT false,
        created_by INT REFERENCES oml_users(id),
        -- Catalog of Authority provenance fields
        source VARCHAR(50) DEFAULT 'seed',
        source_url TEXT,
        source_id VARCHAR(300),
        ticket_url TEXT,
        verified BOOLEAN DEFAULT false,
        verified_at TIMESTAMPTZ,
        verified_by INT REFERENCES oml_users(id),
        last_checked TIMESTAMPTZ,
        confidence DECIMAL(3,2) DEFAULT 1.00,
        raw_data JSONB,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Migration: add catalog fields to existing oml_events tables
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS source VARCHAR(50) DEFAULT 'seed'`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS source_url TEXT`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS source_id VARCHAR(300)`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS ticket_url TEXT`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS verified BOOLEAN DEFAULT false`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS verified_at TIMESTAMPTZ`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS verified_by INT`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS last_checked TIMESTAMPTZ`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS confidence DECIMAL(3,2) DEFAULT 1.00`);
    await query(`ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS raw_data JSONB`);

    // Independent venue program: first-class flag for the small rooms
    await query(`ALTER TABLE oml_venues ADD COLUMN IF NOT EXISTS independent BOOLEAN DEFAULT false`).catch(() => {});

    // Dedupe key for ingested events (partial: seeds have NULL source_id)
    await query(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_events_source_dedupe
      ON oml_events(source, source_id) WHERE source_id IS NOT NULL
    `).catch(() => {});

    // ─── Event Sources: track where we discover events ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_event_sources (
        id SERIAL PRIMARY KEY,
        name VARCHAR(200) NOT NULL,
        source_type VARCHAR(50) NOT NULL,
        url TEXT,
        venue_id INT REFERENCES oml_venues(id) ON DELETE SET NULL,
        scrape_config JSONB DEFAULT '{}',
        last_scraped TIMESTAMPTZ,
        events_found INT DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Event Sections: per-section pricing & availability for an event ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_event_sections (
        id SERIAL PRIMARY KEY,
        event_id INT REFERENCES oml_events(id) ON DELETE CASCADE,
        venue_section_id INT REFERENCES oml_venue_sections(id) ON DELETE CASCADE,
        price DECIMAL(10,2) NOT NULL,
        fees DECIMAL(10,2) DEFAULT 0,
        available INT NOT NULL DEFAULT 0,
        max_per_order INT DEFAULT 4,
        status VARCHAR(20) DEFAULT 'available',
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Waitlist: users waiting for sold-out events ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_waitlist (
        id SERIAL PRIMARY KEY,
        user_id INTEGER REFERENCES oml_users(id) ON DELETE CASCADE,
        event_id INTEGER REFERENCES oml_events(id) ON DELETE CASCADE,
        event_section_id INTEGER REFERENCES oml_event_sections(id) ON DELETE SET NULL,
        quantity INTEGER DEFAULT 2 CHECK (quantity >= 1 AND quantity <= 4),
        status VARCHAR(20) DEFAULT 'waiting' CHECK (status IN ('waiting', 'offered', 'purchased', 'expired', 'cancelled')),
        position INTEGER,
        notified_at TIMESTAMPTZ,
        expires_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, event_id)
      )
    `);

    // ─── Orders: ticket purchases ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_orders (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE SET NULL,
        event_id INT REFERENCES oml_events(id) ON DELETE SET NULL,
        event_section_id INT REFERENCES oml_event_sections(id) ON DELETE SET NULL,
        quantity INT NOT NULL,
        price_each DECIMAL(10,2) NOT NULL,
        fees_each DECIMAL(10,2) DEFAULT 0,
        total DECIMAL(10,2) NOT NULL,
        confirmation_code VARCHAR(20) UNIQUE NOT NULL,
        status VARCHAR(20) DEFAULT 'confirmed',
        stripe_payment_id VARCHAR(300),
        stripe_session_id VARCHAR(300),
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Migration: add stripe columns to existing orders table
    await query(`ALTER TABLE oml_orders ADD COLUMN IF NOT EXISTS stripe_payment_id VARCHAR(300)`).catch(() => {});
    await query(`ALTER TABLE oml_orders ADD COLUMN IF NOT EXISTS stripe_session_id VARCHAR(300)`).catch(() => {});

    // ─── Individual Seats: per-seat tracking within venue sections ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_seats (
        id SERIAL PRIMARY KEY,
        venue_section_id INT REFERENCES oml_venue_sections(id) ON DELETE CASCADE,
        row_label VARCHAR(10) NOT NULL,
        seat_number INT NOT NULL,
        seat_type VARCHAR(20) DEFAULT 'standard',
        is_accessible BOOLEAN DEFAULT false,
        is_aisle BOOLEAN DEFAULT false,
        x_offset REAL DEFAULT 0,
        y_offset REAL DEFAULT 0,
        UNIQUE(venue_section_id, row_label, seat_number)
      )
    `);

    // ─── Seat Assignments: link purchased tickets to specific seats ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_seat_assignments (
        id SERIAL PRIMARY KEY,
        order_id INT REFERENCES oml_orders(id) ON DELETE CASCADE,
        event_id INT REFERENCES oml_events(id) ON DELETE CASCADE,
        seat_id INT REFERENCES oml_seats(id) ON DELETE CASCADE,
        status VARCHAR(20) DEFAULT 'confirmed',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(event_id, seat_id)
      )
    `);

    // ─── Promoters: book artists into venues, handle marketing & risk ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_promoters (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE SET NULL,
        company_name VARCHAR(500) NOT NULL,
        contact_name VARCHAR(300),
        email VARCHAR(300),
        phone VARCHAR(50),
        website VARCHAR(500),
        logo_url TEXT,
        bio TEXT,
        regions JSONB DEFAULT '[]',
        genres_focus JSONB DEFAULT '[]',
        commission_rate DECIMAL(5,2) DEFAULT 10.00,
        verified BOOLEAN DEFAULT false,
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Agents/Managers: represent artists commercially ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_agents (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE SET NULL,
        company_name VARCHAR(500),
        contact_name VARCHAR(300) NOT NULL,
        email VARCHAR(300),
        phone VARCHAR(50),
        website VARCHAR(500),
        bio TEXT,
        commission_rate DECIMAL(5,2) DEFAULT 15.00,
        roster_size INT DEFAULT 0,
        verified BOOLEAN DEFAULT false,
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Agent–Artist roster: which agents represent which artists ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_agent_artists (
        id SERIAL PRIMARY KEY,
        agent_id INT REFERENCES oml_agents(id) ON DELETE CASCADE,
        artist_id INT REFERENCES oml_artists(id) ON DELETE CASCADE,
        relationship_type VARCHAR(50) DEFAULT 'booking',
        contract_start DATE,
        contract_end DATE,
        commission_override DECIMAL(5,2),
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(agent_id, artist_id)
      )
    `);

    // ─── Venue Managers: link a user to the venue(s) they manage ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_venue_managers (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        venue_id INT REFERENCES oml_venues(id) ON DELETE CASCADE,
        role VARCHAR(50) DEFAULT 'manager',
        permissions JSONB DEFAULT '["events","sections","settings"]',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, venue_id)
      )
    `);

    // ─── Promoter–Event deals: which promoter booked which event ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_event_promoters (
        id SERIAL PRIMARY KEY,
        event_id INT REFERENCES oml_events(id) ON DELETE CASCADE,
        promoter_id INT REFERENCES oml_promoters(id) ON DELETE CASCADE,
        deal_type VARCHAR(50) DEFAULT 'flat_fee',
        guarantee_amount DECIMAL(10,2),
        door_split_pct DECIMAL(5,2),
        marketing_budget DECIMAL(10,2),
        status VARCHAR(20) DEFAULT 'confirmed',
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(event_id, promoter_id)
      )
    `);

    // ─── User Settings: persisted preferences, gear, timeline, wizard data ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_user_settings (
        id SERIAL PRIMARY KEY,
        user_id INT UNIQUE REFERENCES oml_users(id) ON DELETE CASCADE,
        gear_profile JSONB DEFAULT '{}',
        tech_history JSONB DEFAULT '[]',
        genre_timeline JSONB DEFAULT '[]',
        preferences JSONB DEFAULT '{"compactView":false,"showAlbumArt":true,"connectionRequests":true,"sharedStories":true}',
        wizard_complete BOOLEAN DEFAULT false,
        wizard_data JSONB DEFAULT '{}',
        spotify_tokens JSONB,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Feed Reactions: likes/cheers on activity items ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_feed_reactions (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        activity_id INT REFERENCES oml_activity(id) ON DELETE CASCADE,
        reaction_type VARCHAR(20) DEFAULT 'like',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, activity_id)
      )
    `);

    // ─── Feed Comments: comments on activity items ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_feed_comments (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        activity_id INT REFERENCES oml_activity(id) ON DELETE CASCADE,
        content TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Notifications: in-app notification system ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_notifications (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        type VARCHAR(50) NOT NULL DEFAULT 'info',
        title VARCHAR(500),
        message TEXT,
        link VARCHAR(500),
        is_read BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Migrations: add columns that may be missing on existing DBs ───
    await query(`
      ALTER TABLE oml_artifacts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW()
    `).catch(() => {});

    await query(`
      ALTER TABLE oml_user_settings ADD COLUMN IF NOT EXISTS spotify_tokens JSONB
    `).catch(() => {});

    await query(`
      ALTER TABLE oml_user_settings ADD COLUMN IF NOT EXISTS taste_profile JSONB DEFAULT '{}'
    `).catch(() => {});

    await query(`
      ALTER TABLE oml_user_settings ADD COLUMN IF NOT EXISTS taste_profile_updated_at TIMESTAMPTZ
    `).catch(() => {});

    // Seat preferences: persistent AI-powered seat selection profile
    await query(`
      ALTER TABLE oml_user_settings ADD COLUMN IF NOT EXISTS seat_preferences JSONB DEFAULT '{}'
    `).catch(() => {});

    await query(`
      ALTER TABLE oml_albums ADD COLUMN IF NOT EXISTS back_cover_url TEXT
    `).catch(() => {});

    // Add user_type to users for multi-persona support
    await query(`
      ALTER TABLE oml_users ADD COLUMN IF NOT EXISTS user_type VARCHAR(50) DEFAULT 'music_lover'
    `).catch(() => {});

    // Add promoter_id to events for direct linkage
    await query(`
      ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS promoter_id INT REFERENCES oml_promoters(id) ON DELETE SET NULL
    `).catch(() => {});

    // Add agent_id to artists for primary agent linkage
    await query(`
      ALTER TABLE oml_artists ADD COLUMN IF NOT EXISTS agent_id INT REFERENCES oml_agents(id) ON DELETE SET NULL
    `).catch(() => {});

    // ─── GLOBAL ARTIST CATALOG ───
    // Global artist catalog (shared across all users, not per-user)
    await query(`
      CREATE TABLE IF NOT EXISTS oml_catalog_artists (
        id SERIAL PRIMARY KEY,
        name VARCHAR(300) NOT NULL,
        slug VARCHAR(300) UNIQUE,
        image_url TEXT,
        banner_url TEXT,
        bio TEXT,
        bio_source VARCHAR(50),
        website_url TEXT,
        wikipedia_url TEXT,
        primary_genre VARCHAR(100),
        secondary_genre VARCHAR(100),
        genre_tags JSONB DEFAULT '[]',
        origin_city VARCHAR(200),
        origin_country VARCHAR(100),
        formed_year INT,
        years_active VARCHAR(100),
        musicbrainz_id VARCHAR(100),
        spotify_id VARCHAR(100),
        itunes_id VARCHAR(100),
        collector_count INT DEFAULT 0,
        story_count INT DEFAULT 0,
        concert_count INT DEFAULT 0,
        avg_rating DECIMAL(3,2),
        last_enriched TIMESTAMPTZ,
        enrichment_status VARCHAR(20) DEFAULT 'pending',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Add catalog_artist_id to link personal artists to the global catalog
    await query(`
      ALTER TABLE oml_artists ADD COLUMN IF NOT EXISTS catalog_artist_id INT REFERENCES oml_catalog_artists(id) ON DELETE SET NULL
    `).catch(() => {});

    // Genre taxonomy reference table
    await query(`
      CREATE TABLE IF NOT EXISTS oml_genres (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        slug VARCHAR(100) UNIQUE,
        parent_id INT REFERENCES oml_genres(id),
        description TEXT,
        color VARCHAR(7),
        sort_order INT DEFAULT 0,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // Artist genre associations (many-to-many for tags)
    await query(`
      CREATE TABLE IF NOT EXISTS oml_artist_genres (
        id SERIAL PRIMARY KEY,
        catalog_artist_id INT REFERENCES oml_catalog_artists(id) ON DELETE CASCADE,
        genre_id INT REFERENCES oml_genres(id) ON DELETE CASCADE,
        is_primary BOOLEAN DEFAULT false,
        UNIQUE(catalog_artist_id, genre_id)
      )
    `);

    // Similar artists relationships
    await query(`
      CREATE TABLE IF NOT EXISTS oml_similar_artists (
        id SERIAL PRIMARY KEY,
        artist_id INT REFERENCES oml_catalog_artists(id) ON DELETE CASCADE,
        similar_artist_id INT REFERENCES oml_catalog_artists(id) ON DELETE CASCADE,
        similarity_score DECIMAL(3,2) DEFAULT 0.50,
        source VARCHAR(50) DEFAULT 'ai',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(artist_id, similar_artist_id)
      )
    `);

    // Migrations: add catalog links to existing tables
    await query(`
      ALTER TABLE oml_artists ADD COLUMN IF NOT EXISTS catalog_artist_id INT REFERENCES oml_catalog_artists(id)
    `).catch(() => {});

    await query(`
      ALTER TABLE oml_events ADD COLUMN IF NOT EXISTS catalog_artist_id INT REFERENCES oml_catalog_artists(id)
    `).catch(() => {});

    // Migrations: add community submission / verification columns
    await query(`ALTER TABLE oml_catalog_artists ADD COLUMN IF NOT EXISTS submitted_by INT`).catch(() => {});
    await query(`ALTER TABLE oml_catalog_artists ADD COLUMN IF NOT EXISTS submission_reason TEXT`).catch(() => {});
    await query(`ALTER TABLE oml_catalog_artists ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) DEFAULT 'verified'`).catch(() => {});
    await query(`ALTER TABLE oml_catalog_artists ADD COLUMN IF NOT EXISTS verification_score INT DEFAULT 0`).catch(() => {});
    await query(`ALTER TABLE oml_catalog_artists ADD COLUMN IF NOT EXISTS verification_notes JSONB DEFAULT '[]'`).catch(() => {});

    // ─── Migration: fix section_types for balcony/mezzanine sections that should be seated ───
    await query(`
      UPDATE oml_venue_sections SET section_type = 'seated', row_count = 5, seats_per_row = 40
      WHERE name = 'VIP Balcony' AND section_type = 'standing'
    `).catch(() => {});
    await query(`
      UPDATE oml_venue_sections SET section_type = 'seated', row_count = 5, seats_per_row = 35
      WHERE name = 'Mezzanine' AND section_type = 'standing'
    `).catch(() => {});
    await query(`
      UPDATE oml_venue_sections SET section_type = 'seated', row_count = 8, seats_per_row = 40
      WHERE name = 'Balcony' AND section_type = 'standing'
    `).catch(() => {});
    await query(`
      UPDATE oml_venue_sections SET section_type = 'seated', row_count = 10, seats_per_row = 70
      WHERE name = 'GA Balcony' AND section_type = 'standing'
    `).catch(() => {});
    await query(`
      UPDATE oml_venue_sections SET section_type = 'seated', row_count = 6, seats_per_row = 50
      WHERE name = 'VIP Mezzanine' AND section_type = 'standing'
    `).catch(() => {});

    // ─── Group Ticket Sessions: coordinate group seat purchases ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_group_sessions (
        id SERIAL PRIMARY KEY,
        organizer_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        event_id INT REFERENCES oml_events(id) ON DELETE CASCADE,
        event_section_id INT REFERENCES oml_event_sections(id) ON DELETE CASCADE,
        name VARCHAR(300),
        share_code VARCHAR(20) UNIQUE NOT NULL,
        status VARCHAR(20) DEFAULT 'open' CHECK (status IN ('open', 'checked_out', 'cancelled')),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    // ─── Group Members: people in a group ticket session ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_group_members (
        id SERIAL PRIMARY KEY,
        group_id INT REFERENCES oml_group_sessions(id) ON DELETE CASCADE,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('organizer', 'member')),
        status VARCHAR(20) DEFAULT 'invited' CHECK (status IN ('invited', 'joined', 'declined')),
        selected_seats JSONB DEFAULT '[]',
        invited_by INT REFERENCES oml_users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(group_id, user_id)
      )
    `);

    // ═══ Fan Graph (Phase 1): posts, follows, post reactions ═══

    // ─── Posts: entity-anchored social posts (the composer) ───
    // Every top-level post must anchor to a music entity; replies inherit
    // their parent's anchor (enforced by CHECK below).
    await query(`
      CREATE TABLE IF NOT EXISTS oml_posts (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        type VARCHAR(20) NOT NULL DEFAULT 'text'
          CHECK (type IN ('going', 'was_there', 'review', 'collected', 'now_spinning', 'text')),
        body TEXT,
        rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
        media JSONB DEFAULT '[]',
        entity_type VARCHAR(20)
          CHECK (entity_type IN ('event', 'artist', 'venue', 'album', 'trip')),
        entity_id INT,
        visibility VARCHAR(20) NOT NULL DEFAULT 'public'
          CHECK (visibility IN ('public', 'followers', 'friends')),
        parent_id INT REFERENCES oml_posts(id) ON DELETE CASCADE,
        is_auto BOOLEAN DEFAULT false,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        CHECK (parent_id IS NOT NULL OR (entity_type IS NOT NULL AND entity_id IS NOT NULL))
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_posts_entity ON oml_posts(entity_type, entity_id)`).catch(() => {});
    await query(`CREATE INDEX IF NOT EXISTS idx_posts_user ON oml_posts(user_id)`).catch(() => {});
    await query(`CREATE INDEX IF NOT EXISTS idx_posts_parent ON oml_posts(parent_id)`).catch(() => {});

    // ─── Follows: asymmetric follow graph (user → user/artist/venue) ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_follows (
        id SERIAL PRIMARY KEY,
        follower_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        followee_type VARCHAR(20) NOT NULL DEFAULT 'user'
          CHECK (followee_type IN ('user', 'artist', 'venue')),
        followee_id INT NOT NULL,
        tier VARCHAR(20) NOT NULL DEFAULT 'follow'
          CHECK (tier IN ('follow', 'close_friend')),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(follower_id, followee_type, followee_id)
      )
    `);
    await query(`CREATE INDEX IF NOT EXISTS idx_follows_followee ON oml_follows(followee_type, followee_id)`).catch(() => {});

    // ─── Post Reactions: likes on posts (mirrors oml_feed_reactions) ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_post_reactions (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        post_id INT REFERENCES oml_posts(id) ON DELETE CASCADE,
        reaction_type VARCHAR(20) DEFAULT 'like',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, post_id)
      )
    `);

    // ═══ Fan Graph (Phase 2): page claims, reports, blocks ═══

    // ─── Page Claims: artist/venue page ownership ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_page_claims (
        id SERIAL PRIMARY KEY,
        entity_type VARCHAR(20) NOT NULL CHECK (entity_type IN ('artist', 'venue')),
        entity_id INT NOT NULL,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        role VARCHAR(20) NOT NULL DEFAULT 'owner' CHECK (role IN ('owner', 'manager', 'promoter')),
        status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
        note TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        reviewed_at TIMESTAMPTZ,
        UNIQUE(entity_type, entity_id, user_id)
      )
    `);

    // ─── Reports: moderation queue for posts ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_reports (
        id SERIAL PRIMARY KEY,
        reporter_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        post_id INT REFERENCES oml_posts(id) ON DELETE CASCADE,
        reason VARCHAR(50) NOT NULL DEFAULT 'other'
          CHECK (reason IN ('spam', 'harassment', 'hate', 'scam', 'off_topic', 'other')),
        detail TEXT,
        status VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'actioned', 'dismissed')),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(reporter_id, post_id)
      )
    `);

    // ─── Blocks: user-level blocking ───
    await query(`
      CREATE TABLE IF NOT EXISTS oml_blocks (
        id SERIAL PRIMARY KEY,
        user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        blocked_user_id INT REFERENCES oml_users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        UNIQUE(user_id, blocked_user_id)
      )
    `);

    // ─── STD-62: single-use step-up token ids ───
    await query(STEPUP_TABLE_SQL);

    console.log('Database tables initialized successfully');
  } catch (err) {
    console.error('Error initializing database:', err);
    throw err;
  }
}