import { Router } from 'express';
import { query } from '../db.js';
import { logActivity } from '../utils/activity.js';

const router = Router();

// ─── Constants: Equitable Distribution Engine ───
const MAX_TICKETS_PER_EVENT = 4;
const MAX_TICKETS_PER_DAY = 10;
const MAX_LISTING_PRICE_MULTIPLIER = 1.0; // Face value only — no markups

// ─────────────────────────────────────────
// TRUST SCORE CALCULATION
// ─────────────────────────────────────────

async function calculateTrustScore(userId) {
  try {
    // Gather community signals
    const [concerts, stories, connections, exchanges] = await Promise.all([
      query('SELECT COUNT(*) as count FROM oml_concerts WHERE user_id = $1', [userId]),
      query('SELECT COUNT(*) as count FROM oml_stories WHERE user_id = $1', [userId]),
      query("SELECT COUNT(*) as count FROM oml_connections WHERE (inviter_id = $1 OR invitee_id = $1) AND status = 'accepted'", [userId]),
      query("SELECT COUNT(*) as count FROM oml_ticket_exchanges WHERE (seller_id = $1 OR buyer_id = $1) AND status = 'completed'", [userId]),
    ]);

    const user = await query('SELECT created_at FROM oml_users WHERE id = $1', [userId]);
    const accountAgeDays = user.rows.length > 0
      ? Math.floor((Date.now() - new Date(user.rows[0].created_at).getTime()) / (1000 * 60 * 60 * 24))
      : 0;

    const concertsAttended = parseInt(concerts.rows[0]?.count || 0);
    const storiesWritten = parseInt(stories.rows[0]?.count || 0);
    const connectionsCount = parseInt(connections.rows[0]?.count || 0);
    const successfulExchanges = parseInt(exchanges.rows[0]?.count || 0);

    // Score calculation (0-100)
    let score = 20; // Base score for having an account
    score += Math.min(concertsAttended * 3, 20);      // Up to 20 pts for concerts
    score += Math.min(storiesWritten * 2, 10);         // Up to 10 pts for stories
    score += Math.min(connectionsCount * 2, 15);       // Up to 15 pts for connections
    score += Math.min(successfulExchanges * 5, 15);    // Up to 15 pts for successful trades
    score += Math.min(Math.floor(accountAgeDays / 30), 10); // Up to 10 pts for account age (months)
    score += 0; // Phone verification placeholder (future: +10)
    score = Math.min(score, 100);

    // Upsert trust score
    await query(`
      INSERT INTO oml_trust_scores (user_id, score, concerts_attended, stories_written, connections_count, successful_exchanges, account_age_days, last_calculated)
      VALUES ($1, $2, $3, $4, $5, $6, $7, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        score = $2,
        concerts_attended = $3,
        stories_written = $4,
        connections_count = $5,
        successful_exchanges = $6,
        account_age_days = $7,
        last_calculated = NOW()
    `, [userId, score, concertsAttended, storiesWritten, connectionsCount, successfulExchanges, accountAgeDays]);

    return { score, concertsAttended, storiesWritten, connectionsCount, successfulExchanges, accountAgeDays };
  } catch (err) {
    console.error('Error calculating trust score:', err);
    return { score: 20, concertsAttended: 0, storiesWritten: 0, connectionsCount: 0, successfulExchanges: 0, accountAgeDays: 0 };
  }
}

// ─────────────────────────────────────────
// PURCHASE LIMIT CHECK
// ─────────────────────────────────────────

async function checkPurchaseLimit(userId, quantity) {
  const today = new Date().toISOString().split('T')[0];
  const result = await query(
    'SELECT tickets_purchased_today FROM oml_purchase_limits WHERE user_id = $1 AND event_date = $2',
    [userId, today]
  );

  const purchased = result.rows.length > 0 ? result.rows[0].tickets_purchased_today : 0;
  const remaining = MAX_TICKETS_PER_DAY - purchased;

  return {
    allowed: quantity <= remaining,
    purchased,
    remaining,
    limit: MAX_TICKETS_PER_DAY,
  };
}

async function recordPurchase(userId, quantity) {
  const today = new Date().toISOString().split('T')[0];
  await query(`
    INSERT INTO oml_purchase_limits (user_id, event_date, tickets_purchased_today, last_purchase_at)
    VALUES ($1, $2, $3, NOW())
    ON CONFLICT (user_id, event_date) DO UPDATE SET
      tickets_purchased_today = oml_purchase_limits.tickets_purchased_today + $3,
      last_purchase_at = NOW()
  `, [userId, today, quantity]);
}

// ─────────────────────────────────────────
// POST /api/tickets  (alias → /listings)
// Allows client to POST to root for listing creation
// ─────────────────────────────────────────
router.post('/', async (req, res, next) => {
  req.url = '/listings';
  next();
});

// ─────────────────────────────────────────
// GET /api/tickets/trust-score
// Get current user's trust score
// ─────────────────────────────────────────
router.get('/trust-score', async (req, res) => {
  try {
    const trustScore = await calculateTrustScore(req.user.id);
    res.json(trustScore);
  } catch (error) {
    console.error('Error getting trust score:', error);
    res.status(500).json({ error: 'Failed to get trust score' });
  }
});

// ─────────────────────────────────────────
// GET /api/tickets/purchase-limits
// Check user's daily purchase limits
// ─────────────────────────────────────────
router.get('/purchase-limits', async (req, res) => {
  try {
    const limits = await checkPurchaseLimit(req.user.id, 0);
    res.json({
      perEvent: MAX_TICKETS_PER_EVENT,
      perDay: MAX_TICKETS_PER_DAY,
      purchasedToday: limits.purchased,
      remainingToday: limits.remaining,
    });
  } catch (error) {
    console.error('Error checking purchase limits:', error);
    res.status(500).json({ error: 'Failed to check purchase limits' });
  }
});

// ─────────────────────────────────────────
// GET /api/tickets/listings
// Browse available ticket listings
// Filters: ?type=available|wanted&artist=&city=
// ─────────────────────────────────────────
router.get('/listings', async (req, res) => {
  try {
    const { type, artist, city } = req.query;

    let sql = `
      SELECT
        tl.*,
        u.username as seller_username,
        u.name as seller_name,
        ts.score as seller_trust_score,
        CASE WHEN c.id IS NOT NULL THEN true ELSE false END as is_friend
      FROM oml_ticket_listings tl
      JOIN oml_users u ON tl.user_id = u.id
      LEFT JOIN oml_trust_scores ts ON tl.user_id = ts.user_id
      LEFT JOIN oml_connections c ON (
        (c.inviter_id = $1 AND c.invitee_id = tl.user_id AND c.status = 'accepted')
        OR (c.invitee_id = $1 AND c.inviter_id = tl.user_id AND c.status = 'accepted')
      )
      WHERE tl.status = 'active'
        AND tl.event_date >= CURRENT_DATE
        AND tl.expires_at > NOW()
    `;
    const params = [req.user.id];
    let paramIndex = 2;

    if (type) {
      sql += ` AND tl.listing_type = $${paramIndex}`;
      params.push(type);
      paramIndex++;
    }

    if (artist) {
      sql += ` AND LOWER(tl.artist_name) LIKE LOWER($${paramIndex})`;
      params.push(`%${artist}%`);
      paramIndex++;
    }

    if (city) {
      sql += ` AND LOWER(tl.city) LIKE LOWER($${paramIndex})`;
      params.push(`%${city}%`);
      paramIndex++;
    }

    // Friends first, then by date
    sql += ` ORDER BY is_friend DESC, tl.event_date ASC`;

    const result = await query(sql, params);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching listings:', error);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
});

// ─────────────────────────────────────────
// GET /api/tickets/my-listings
// Get current user's listings
// ─────────────────────────────────────────
router.get('/my-listings', async (req, res) => {
  try {
    const result = await query(`
      SELECT
        tl.*,
        (SELECT COUNT(*) FROM oml_ticket_offers WHERE listing_id = tl.id AND status = 'pending') as pending_offers
      FROM oml_ticket_listings tl
      WHERE tl.user_id = $1
      ORDER BY tl.created_at DESC
    `, [req.user.id]);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching my listings:', error);
    res.status(500).json({ error: 'Failed to fetch listings' });
  }
});

// ─────────────────────────────────────────
// POST /api/tickets/listings
// Create a new ticket listing
// Enforces: face-value cap, per-event quantity limits
// ─────────────────────────────────────────
router.post('/listings', async (req, res) => {
  try {
    const {
      listing_type,
      artist_name,
      venue,
      city,
      state,
      event_date,
      face_value,
      asking_price,
      quantity,
      section,
      notes,
      concert_id,
    } = req.body;

    // Validation
    if (!artist_name || !venue || !event_date) {
      return res.status(400).json({ error: 'artist_name, venue, and event_date are required' });
    }

    const qty = quantity || 1;
    if (qty < 1 || qty > MAX_TICKETS_PER_EVENT) {
      return res.status(400).json({
        error: `Quantity must be between 1 and ${MAX_TICKETS_PER_EVENT}. Everyone deserves a fair shot.`,
      });
    }

    // Face-value enforcement for available listings
    const type = listing_type || 'available';
    if (type === 'available' && asking_price && face_value) {
      if (parseFloat(asking_price) > parseFloat(face_value) * MAX_LISTING_PRICE_MULTIPLIER) {
        return res.status(400).json({
          error: 'Open Ticket is face-value only. Asking price cannot exceed face value.',
        });
      }
    }

    // Check active listing count for this user/event combo
    const existingListings = await query(`
      SELECT COALESCE(SUM(quantity), 0) as total_qty
      FROM oml_ticket_listings
      WHERE user_id = $1 AND artist_name = $2 AND venue = $3 AND event_date = $4 AND status = 'active'
    `, [req.user.id, artist_name, venue, event_date]);

    const existingQty = parseInt(existingListings.rows[0].total_qty);
    if (existingQty + qty > MAX_TICKETS_PER_EVENT) {
      return res.status(400).json({
        error: `You can list up to ${MAX_TICKETS_PER_EVENT} tickets per event. You already have ${existingQty} listed.`,
      });
    }

    const result = await query(`
      INSERT INTO oml_ticket_listings (
        user_id, listing_type, artist_name, venue, city, state, event_date,
        face_value, asking_price, quantity, section, notes, concert_id,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
      RETURNING *
    `, [
      req.user.id, type, artist_name, venue, city || null, state || null,
      event_date, face_value || null, asking_price || null, qty,
      section || null, notes || null, concert_id || null,
    ]);

    const listing = result.rows[0];
    await logActivity(req.user.id, 'ticket_listings', listing.id, 'create', {
      type, artist_name, venue, event_date, quantity: qty,
    });

    // ── WANTED↔AVAILABLE MATCHING ENGINE ──
    // When someone posts "available", notify everyone who "wanted" that artist
    // When someone posts "wanted", notify everyone who has it "available"
    try {
      const oppositeType = type === 'available' ? 'wanted' : 'available';
      const matches = await query(
        `SELECT tl.*, u.username FROM oml_ticket_listings tl
         JOIN oml_users u ON u.id = tl.user_id
         WHERE LOWER(tl.artist_name) = LOWER($1)
           AND tl.listing_type = $2
           AND tl.status = 'active'
           AND tl.user_id != $3`,
        [artist_name, oppositeType, req.user.id]
      );

      // Also check if the artist is in any user's collection
      const collectionMatches = await query(
        `SELECT DISTINCT a.user_id FROM oml_artists a
         WHERE LOWER(a.name) = LOWER($1)
           AND a.user_id != $2`,
        [artist_name, req.user.id]
      );

      const notifiedUsers = new Set();

      // Notify users who have matching wanted/available listings
      for (const match of matches.rows) {
        if (notifiedUsers.has(match.user_id)) continue;
        notifiedUsers.add(match.user_id);

        const title = type === 'available'
          ? `${artist_name} ticket now available!`
          : `Someone wants ${artist_name} tickets`;
        const message = type === 'available'
          ? `${artist_name} at ${venue} (${new Date(event_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) — you had this on your wanted list. Face value: $${asking_price || face_value || '?'}.`
          : `A fan is looking for ${artist_name} at ${venue}. You have tickets listed — check your offers.`;

        await query(
          `INSERT INTO oml_notifications (user_id, type, title, message, link)
           VALUES ($1, 'ticket_match', $2, $3, '/tickets')`,
          [match.user_id, title, message]
        );
      }

      // Notify collection holders (only for available listings — "hey, your artist has tickets")
      if (type === 'available') {
        for (const row of collectionMatches.rows) {
          if (notifiedUsers.has(row.user_id)) continue;
          notifiedUsers.add(row.user_id);

          await query(
            `INSERT INTO oml_notifications (user_id, type, title, message, link)
             VALUES ($1, 'ticket_alert', $2, $3, '/tickets')`,
            [
              row.user_id,
              `${artist_name} tickets just listed`,
              `${artist_name} at ${venue} (${new Date(event_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}) — this artist is in your collection. $${asking_price || face_value || '?'} face value.`,
            ]
          );
        }
      }

      if (notifiedUsers.size > 0) {
        console.log(`Notified ${notifiedUsers.size} user(s) about ${artist_name} ticket match`);
      }
    } catch (notifErr) {
      // Don't fail the listing creation if notifications error
      console.error('Notification matching error (non-fatal):', notifErr);
    }

    res.status(201).json(listing);
  } catch (error) {
    console.error('Error creating listing:', error);
    res.status(500).json({ error: 'Failed to create listing' });
  }
});

// ─────────────────────────────────────────
// PUT /api/tickets/listings/:id
// Update a listing
// ─────────────────────────────────────────
router.put('/listings/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { asking_price, notes, status, section, quantity } = req.body;

    // Verify ownership
    const check = await query(
      'SELECT * FROM oml_ticket_listings WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    const listing = check.rows[0];

    // Face-value enforcement on price updates
    if (asking_price && listing.face_value) {
      if (parseFloat(asking_price) > parseFloat(listing.face_value)) {
        return res.status(400).json({ error: 'Asking price cannot exceed face value.' });
      }
    }

    const result = await query(`
      UPDATE oml_ticket_listings SET
        asking_price = COALESCE($1, asking_price),
        notes = COALESCE($2, notes),
        status = COALESCE($3, status),
        section = COALESCE($4, section),
        quantity = COALESCE($5, quantity),
        updated_at = NOW()
      WHERE id = $6 AND user_id = $7
      RETURNING *
    `, [asking_price || null, notes || null, status || null, section || null, quantity || null, id, req.user.id]);

    await logActivity(req.user.id, 'ticket_listings', id, 'update', { fields: Object.keys(req.body) });
    res.json(result.rows[0]);
  } catch (error) {
    console.error('Error updating listing:', error);
    res.status(500).json({ error: 'Failed to update listing' });
  }
});

// ─────────────────────────────────────────
// DELETE /api/tickets/listings/:id
// Remove a listing
// ─────────────────────────────────────────
router.delete('/listings/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const check = await query(
      'SELECT id FROM oml_ticket_listings WHERE id = $1 AND user_id = $2',
      [id, req.user.id]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Listing not found' });
    }

    await query('DELETE FROM oml_ticket_listings WHERE id = $1 AND user_id = $2', [id, req.user.id]);
    await logActivity(req.user.id, 'ticket_listings', id, 'delete');
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting listing:', error);
    res.status(500).json({ error: 'Failed to delete listing' });
  }
});

// ─────────────────────────────────────────
// POST /api/tickets/offers
// Make an offer on a listing
// ─────────────────────────────────────────
router.post('/offers', async (req, res) => {
  try {
    const { listing_id, offered_price, message } = req.body;

    if (!listing_id) {
      return res.status(400).json({ error: 'listing_id is required' });
    }

    // Get listing details
    const listingResult = await query(
      'SELECT * FROM oml_ticket_listings WHERE id = $1 AND status = $2',
      [listing_id, 'active']
    );
    if (listingResult.rows.length === 0) {
      return res.status(404).json({ error: 'Listing not found or no longer active' });
    }

    const listing = listingResult.rows[0];

    // Can't offer on your own listing
    if (listing.user_id === req.user.id) {
      return res.status(400).json({ error: 'Cannot make an offer on your own listing' });
    }

    // Check daily purchase limits
    const limits = await checkPurchaseLimit(req.user.id, listing.quantity);
    if (!limits.allowed) {
      return res.status(400).json({
        error: `Daily purchase limit reached. You've acquired ${limits.purchased} tickets today (limit: ${limits.limit}). Try again tomorrow — everyone gets a fair shot.`,
      });
    }

    // Check if this is a friend connection
    const friendCheck = await query(`
      SELECT id FROM oml_connections
      WHERE ((inviter_id = $1 AND invitee_id = $2) OR (invitee_id = $1 AND inviter_id = $2))
        AND status = 'accepted'
    `, [req.user.id, listing.user_id]);
    const isFriend = friendCheck.rows.length > 0;

    // Check for existing pending offer
    const existingOffer = await query(
      "SELECT id FROM oml_ticket_offers WHERE listing_id = $1 AND buyer_id = $2 AND status = 'pending'",
      [listing_id, req.user.id]
    );
    if (existingOffer.rows.length > 0) {
      return res.status(400).json({ error: 'You already have a pending offer on this listing' });
    }

    const result = await query(`
      INSERT INTO oml_ticket_offers (listing_id, buyer_id, seller_id, offered_price, message, is_friend, created_at, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())
      RETURNING *
    `, [listing_id, req.user.id, listing.user_id, offered_price || listing.asking_price, message || null, isFriend]);

    await logActivity(req.user.id, 'ticket_offers', result.rows[0].id, 'create', {
      listing_id, artist: listing.artist_name,
    });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    console.error('Error creating offer:', error);
    res.status(500).json({ error: 'Failed to create offer' });
  }
});

// ─────────────────────────────────────────
// GET /api/tickets/offers
// Get offers for current user (both sent and received)
// ─────────────────────────────────────────
router.get('/offers', async (req, res) => {
  try {
    const { direction } = req.query; // 'sent' or 'received'

    let sql;
    if (direction === 'sent') {
      sql = `
        SELECT o.*, tl.artist_name, tl.venue, tl.event_date, tl.face_value,
               u.username as seller_username, u.name as seller_name
        FROM oml_ticket_offers o
        JOIN oml_ticket_listings tl ON o.listing_id = tl.id
        JOIN oml_users u ON o.seller_id = u.id
        WHERE o.buyer_id = $1
        ORDER BY o.created_at DESC
      `;
    } else {
      sql = `
        SELECT o.*, tl.artist_name, tl.venue, tl.event_date, tl.face_value,
               u.username as buyer_username, u.name as buyer_name,
               ts.score as buyer_trust_score
        FROM oml_ticket_offers o
        JOIN oml_ticket_listings tl ON o.listing_id = tl.id
        JOIN oml_users u ON o.buyer_id = u.id
        LEFT JOIN oml_trust_scores ts ON o.buyer_id = ts.user_id
        WHERE o.seller_id = $1
        ORDER BY o.is_friend DESC, o.created_at ASC
      `;
    }

    const result = await query(sql, [req.user.id]);
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching offers:', error);
    res.status(500).json({ error: 'Failed to fetch offers' });
  }
});

// ─────────────────────────────────────────
// PUT /api/tickets/offers/:id/accept
// Accept an offer — creates exchange transaction
// ─────────────────────────────────────────
router.put('/offers/:id/accept', async (req, res) => {
  const client = await require('../db.js').pool.connect();
  try {
    const { id } = req.params;

    // Start transaction
    await client.query('BEGIN');

    // Get offer and verify ownership of listing
    const offerResult = await client.query(`
      SELECT o.*, tl.artist_name, tl.venue, tl.event_date, tl.face_value, tl.quantity
      FROM oml_ticket_offers o
      JOIN oml_ticket_listings tl ON o.listing_id = tl.id
      WHERE o.id = $1 AND o.seller_id = $2 AND o.status = 'pending'
    `, [id, req.user.id]);

    if (offerResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Offer not found' });
    }

    const offer = offerResult.rows[0];

    // Record the purchase against buyer's daily limit
    const today = new Date().toISOString().split('T')[0];
    await client.query(`
      INSERT INTO oml_purchase_limits (user_id, event_date, tickets_purchased_today, last_purchase_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (user_id, event_date) DO UPDATE SET
        tickets_purchased_today = oml_purchase_limits.tickets_purchased_today + $3,
        last_purchase_at = NOW()
    `, [offer.buyer_id, today, offer.quantity || 1]);

    // Accept the offer
    await client.query("UPDATE oml_ticket_offers SET status = 'accepted', updated_at = NOW() WHERE id = $1", [id]);

    // Decline all other pending offers on this listing
    await client.query(
      "UPDATE oml_ticket_offers SET status = 'declined', updated_at = NOW() WHERE listing_id = $1 AND id != $2 AND status = 'pending'",
      [offer.listing_id, id]
    );

    // Mark listing as sold
    await client.query("UPDATE oml_ticket_listings SET status = 'sold', updated_at = NOW() WHERE id = $1", [offer.listing_id]);

    // Create exchange record
    const exchange = await client.query(`
      INSERT INTO oml_ticket_exchanges (listing_id, offer_id, seller_id, buyer_id, artist_name, venue, event_date, final_price, face_value)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *
    `, [offer.listing_id, id, req.user.id, offer.buyer_id, offer.artist_name, offer.venue, offer.event_date, offer.offered_price, offer.face_value]);

    // Commit transaction
    await client.query('COMMIT');
    client.release();

    // Post-transaction operations (outside of transaction)
    await logActivity(req.user.id, 'ticket_exchanges', exchange.rows[0].id, 'create', {
      buyer_id: offer.buyer_id, artist: offer.artist_name,
    });

    // Recalculate trust scores for both parties
    await calculateTrustScore(req.user.id);
    await calculateTrustScore(offer.buyer_id);

    res.json({ exchange: exchange.rows[0], message: 'Offer accepted! Transfer your ticket to the buyer.' });
  } catch (error) {
    await client.query('ROLLBACK');
    client.release();
    console.error('Error accepting offer:', error);
    res.status(500).json({ error: 'Failed to accept offer' });
  }
});

// ─────────────────────────────────────────
// PUT /api/tickets/offers/:id/decline
// Decline an offer
// ─────────────────────────────────────────
router.put('/offers/:id/decline', async (req, res) => {
  try {
    const { id } = req.params;
    const check = await query(
      "SELECT id FROM oml_ticket_offers WHERE id = $1 AND seller_id = $2 AND status = 'pending'",
      [id, req.user.id]
    );
    if (check.rows.length === 0) {
      return res.status(404).json({ error: 'Offer not found' });
    }

    await query("UPDATE oml_ticket_offers SET status = 'declined', updated_at = NOW() WHERE id = $1", [id]);
    res.json({ message: 'Offer declined' });
  } catch (error) {
    console.error('Error declining offer:', error);
    res.status(500).json({ error: 'Failed to decline offer' });
  }
});

// ─────────────────────────────────────────
// GET /api/tickets/exchanges
// Get user's exchange history
// ─────────────────────────────────────────
router.get('/exchanges', async (req, res) => {
  try {
    const result = await query(`
      SELECT e.*,
        CASE WHEN e.seller_id = $1 THEN 'sold' ELSE 'bought' END as direction,
        su.username as seller_username, su.name as seller_name,
        bu.username as buyer_username, bu.name as buyer_name
      FROM oml_ticket_exchanges e
      LEFT JOIN oml_users su ON e.seller_id = su.id
      LEFT JOIN oml_users bu ON e.buyer_id = bu.id
      WHERE e.seller_id = $1 OR e.buyer_id = $1
      ORDER BY e.completed_at DESC
    `, [req.user.id]);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching exchanges:', error);
    res.status(500).json({ error: 'Failed to fetch exchanges' });
  }
});

// ─────────────────────────────────────────
// GET /api/tickets/stats
// Exchange stats for dashboard
// ─────────────────────────────────────────
router.get('/stats', async (req, res) => {
  try {
    const [activeListings, completedExchanges, trustScore] = await Promise.all([
      query("SELECT COUNT(*) as count FROM oml_ticket_listings WHERE status = 'active' AND event_date >= CURRENT_DATE"),
      query('SELECT COUNT(*) as count FROM oml_ticket_exchanges'),
      calculateTrustScore(req.user.id),
    ]);

    res.json({
      activeListings: parseInt(activeListings.rows[0].count),
      completedExchanges: parseInt(completedExchanges.rows[0].count),
      trustScore: trustScore.score,
      faceValueOnly: true,
      maxPerEvent: MAX_TICKETS_PER_EVENT,
      maxPerDay: MAX_TICKETS_PER_DAY,
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

export default router;
