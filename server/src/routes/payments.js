import { Router } from 'express';
import { query } from '../db.js';
import pool from '../db.js';

const router = Router();

// Fan Graph: auto-create a "going" post when an order is confirmed.
// Best-effort — a social post must never block a purchase.
async function createGoingPost(userId, eventId) {
  try {
    const existing = await query(
      `SELECT id FROM oml_posts
       WHERE user_id = $1 AND type = 'going' AND entity_type = 'event' AND entity_id = $2`,
      [userId, eventId]
    );
    if (existing.rows.length > 0) return;
    await query(
      `INSERT INTO oml_posts (user_id, type, entity_type, entity_id, is_auto, visibility)
       VALUES ($1, 'going', 'event', $2, true, 'public')`,
      [userId, eventId]
    );
  } catch (err) {
    console.error('Failed to create going post:', err);
  }
}

// Stripe lazy loader
let stripe = null;
async function loadStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  if (!stripe) {
    const { default: Stripe } = await import('stripe');
    stripe = new Stripe(key, { apiVersion: '2024-12-18.acacia' });
  }
  return stripe;
}

// ============================================================
// POST /api/payments/create-checkout — create Stripe Checkout session
// ============================================================
router.post('/create-checkout', async (req, res) => {
  try {
    const userId = req.user.id;
    const { event_id, event_section_id, quantity } = req.body;

    if (!event_id || !event_section_id || !quantity || quantity < 1) {
      return res.status(400).json({ error: 'event_id, event_section_id, and quantity are required' });
    }

    // Get section + event info
    const sectionRes = await query(
      `SELECT es.*, vs.name AS section_name, vs.section_type,
        e.title AS event_title, e.artist_name, e.event_date, e.start_time, e.doors_time,
        e.image_url AS event_image,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state
       FROM oml_event_sections es
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       JOIN oml_events e ON e.id = es.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       WHERE es.id = $1 AND es.event_id = $2`,
      [event_section_id, event_id]
    );

    if (sectionRes.rows.length === 0) {
      return res.status(404).json({ error: 'Section not found' });
    }

    const section = sectionRes.rows[0];

    // Enforce limits
    if (quantity > (section.max_per_order || 4)) {
      return res.status(400).json({ error: `Maximum ${section.max_per_order || 4} tickets per order` });
    }
    if (quantity > section.available) {
      return res.status(400).json({ error: 'Not enough tickets available' });
    }

    // Check daily purchase limits
    const today = new Date().toISOString().split('T')[0];
    const limitsRes = await query(
      'SELECT tickets_purchased_today FROM oml_purchase_limits WHERE user_id = $1 AND event_date = $2',
      [userId, today]
    );
    const todayPurchased = limitsRes.rows[0]?.tickets_purchased_today || 0;
    if (todayPurchased + quantity > 10) {
      return res.status(400).json({ error: 'Daily ticket purchase limit reached (max 10 per day)' });
    }

    const priceEach = parseFloat(section.price);
    const omlFee = Math.min(Math.round(priceEach * 0.07 * 100) / 100, 15.00);

    // Generate cryptographically secure confirmation code
    const { randomBytes } = await import('crypto');
    const confirmationCode = 'OML-' + randomBytes(4).toString('hex').toUpperCase();

    // Create PENDING order
    const orderRes = await query(
      `INSERT INTO oml_orders (user_id, event_id, event_section_id, quantity, price_each, fees_each, total, confirmation_code, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
      [userId, event_id, event_section_id, quantity, priceEach, 0, priceEach * quantity, confirmationCode, 'pending']
    );

    const order = orderRes.rows[0];

    // Try Stripe
    const stripeClient = await loadStripe();

    if (stripeClient) {
      // --- REAL STRIPE MODE ---
      const eventDate = new Date(section.event_date).toLocaleDateString('en-US', {
        weekday: 'short', month: 'short', day: 'numeric', year: 'numeric'
      });

      const session = await stripeClient.checkout.sessions.create({
        payment_method_types: ['card'],
        mode: 'payment',
        line_items: [{
          price_data: {
            currency: 'usd',
            product_data: {
              name: `${section.artist_name || section.event_title} — ${section.section_name}`,
              description: `${eventDate} · ${section.venue_name}, ${section.venue_city}, ${section.venue_state}`,
              images: section.event_image ? [section.event_image] : [],
            },
            unit_amount: Math.round(priceEach * 100),
          },
          quantity: quantity,
        }],
        metadata: {
          order_id: order.id.toString(),
          event_id: event_id.toString(),
          event_section_id: event_section_id.toString(),
          user_id: userId.toString(),
          confirmation_code: confirmationCode,
        },
        success_url: `${req.headers.origin || process.env.CLIENT_URL || 'https://open-music-lover.vercel.app'}/?checkout=success&order=${order.id}`,
        cancel_url: `${req.headers.origin || process.env.CLIENT_URL || 'https://open-music-lover.vercel.app'}/?checkout=cancelled&order=${order.id}`,
      });

      await query(
        'UPDATE oml_orders SET status = $1, stripe_session_id = $2 WHERE id = $3',
        ['awaiting_payment', session.id, order.id]
      );

      return res.json({
        mode: 'stripe',
        checkout_url: session.url,
        session_id: session.id,
        order_id: order.id,
        confirmation_code: confirmationCode,
      });

    } else {
      // --- DEMO MODE (no Stripe key) ---
      await query('UPDATE oml_orders SET status = $1 WHERE id = $2', ['confirmed', order.id]);

      // Send purchase confirmation notification
      try {
        await query(
          `INSERT INTO oml_notifications (user_id, type, title, message, link)
           VALUES ($1, $2, $3, $4, $5)`,
          [
            userId,
            'purchase_confirmed',
            `Tickets confirmed! ${section.artist_name || section.event_title}`,
            `${quantity}x ${section.section_name} — ${section.venue_name}, ${section.venue_city}. Confirmation: ${confirmationCode}`,
            '/tickets'
          ]
        );
      } catch (notifErr) {
        console.error('Failed to send purchase notification:', notifErr);
      }

      // Fan Graph: join the event wall
      await createGoingPost(userId, event_id);

      // Decrease availability
      await query(
        'UPDATE oml_event_sections SET available = available - $1 WHERE id = $2',
        [quantity, event_section_id]
      );

      // Check sold out
      const availCheck = await query(
        'SELECT SUM(available) AS remaining FROM oml_event_sections WHERE event_id = $1',
        [event_id]
      );
      if (parseInt(availCheck.rows[0]?.remaining || 0) === 0) {
        await query('UPDATE oml_events SET is_sold_out = true WHERE id = $1', [event_id]);
      }

      // Update daily limits
      await query(
        `INSERT INTO oml_purchase_limits (user_id, event_date, tickets_purchased_today, last_purchase_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (user_id, event_date)
         DO UPDATE SET tickets_purchased_today = oml_purchase_limits.tickets_purchased_today + $3, last_purchase_at = NOW()`,
        [userId, today, quantity]
      );

      const ticketmasterComparison = Math.round(priceEach * 1.28 * 100) / 100;

      return res.json({
        mode: 'demo',
        order: { ...order, status: 'confirmed' },
        event: {
          title: section.event_title,
          artist_name: section.artist_name,
          event_date: section.event_date,
          start_time: section.start_time,
          doors_time: section.doors_time,
          venue_name: section.venue_name,
          venue_city: section.venue_city,
          venue_state: section.venue_state,
          section_name: section.section_name,
        },
        price_breakdown: {
          face_value: priceEach,
          oml_service_fee: omlFee,
          venue_fee: 0,
          processing_fee: 0,
          total_per_ticket: priceEach,
          quantity,
          total: priceEach * quantity,
          ticketmaster_comparison: ticketmasterComparison,
          you_saved: Math.round((ticketmasterComparison - priceEach) * quantity * 100) / 100,
        },
      });
    }

  } catch (err) {
    console.error('Error creating checkout:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// ============================================================
// POST /api/payments/webhook — Stripe webhook (mounted WITHOUT auth in index.js)
// This handler is exported separately for special mounting
// ============================================================
export async function handleStripeWebhook(req, res) {
  const stripeClient = await loadStripe();
  if (!stripeClient) return res.status(200).json({ received: true });

  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    if (webhookSecret && sig) {
      event = stripeClient.webhooks.constructEvent(req.body, sig, webhookSecret);
    } else {
      // Fallback: parse raw body (less secure, for dev)
      event = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    }
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const orderId = session.metadata?.order_id;

    if (orderId) {
      try {
        const orderRes = await query('SELECT * FROM oml_orders WHERE id = $1', [orderId]);
        if (orderRes.rows.length === 0) {
          console.error('Webhook: order not found', orderId);
          return res.status(200).json({ received: true });
        }

        const order = orderRes.rows[0];

        if (order.status !== 'confirmed') {
          // Use a transaction for the multi-step confirmation
          const client = await pool.connect();
          try {
            await client.query('BEGIN');

            // Confirm order
            await client.query(
              "UPDATE oml_orders SET status = 'confirmed', stripe_payment_id = $1 WHERE id = $2",
              [session.payment_intent, orderId]
            );

            // Decrease availability
            await client.query(
              'UPDATE oml_event_sections SET available = available - $1 WHERE id = $2',
              [order.quantity, order.event_section_id]
            );

            // Check sold out
            const availCheck = await client.query(
              'SELECT SUM(available) AS remaining FROM oml_event_sections WHERE event_id = $1',
              [order.event_id]
            );
            if (parseInt(availCheck.rows[0]?.remaining || 0) === 0) {
              await client.query('UPDATE oml_events SET is_sold_out = true WHERE id = $1', [order.event_id]);
            }

            // Update daily limits
            const today = new Date().toISOString().split('T')[0];
            await client.query(
              `INSERT INTO oml_purchase_limits (user_id, event_date, tickets_purchased_today, last_purchase_at)
               VALUES ($1, $2, $3, NOW())
               ON CONFLICT (user_id, event_date)
               DO UPDATE SET tickets_purchased_today = oml_purchase_limits.tickets_purchased_today + $3, last_purchase_at = NOW()`,
              [order.user_id, today, order.quantity]
            );

            await client.query('COMMIT');
            console.log(`Payment confirmed for order ${orderId}, confirmation: ${order.confirmation_code}`);

            // Fan Graph: join the event wall
            await createGoingPost(order.user_id, order.event_id);

            // Send purchase confirmation notification
            try {
              const eventRes = await query(
                `SELECT e.artist_name, e.title, e.event_date, v.name AS venue_name, v.city AS venue_city,
                        vs.name AS section_name
                 FROM oml_orders o
                 JOIN oml_events e ON e.id = o.event_id
                 JOIN oml_venues v ON v.id = e.venue_id
                 JOIN oml_event_sections es ON es.id = o.event_section_id
                 JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
                 WHERE o.id = $1`, [orderId]);
              if (eventRes.rows.length > 0) {
                const ev = eventRes.rows[0];
                await query(
                  `INSERT INTO oml_notifications (user_id, type, title, message, link)
                   VALUES ($1, $2, $3, $4, $5)`,
                  [
                    order.user_id,
                    'purchase_confirmed',
                    `Tickets confirmed! ${ev.artist_name || ev.title}`,
                    `${order.quantity}x ${ev.section_name} — ${ev.venue_name}, ${ev.venue_city}. Confirmation: ${order.confirmation_code}`,
                    '/tickets'
                  ]
                );
              }
            } catch (notifErr) {
              console.error('Failed to send purchase notification:', notifErr);
            }
          } catch (txErr) {
            await client.query('ROLLBACK');
            throw txErr;
          } finally {
            client.release();
          }
        }
      } catch (err) {
        console.error('Webhook processing error:', err);
      }
    }
  }

  if (event.type === 'checkout.session.expired') {
    const session = event.data.object;
    const orderId = session.metadata?.order_id;
    if (orderId) {
      await query("UPDATE oml_orders SET status = 'expired' WHERE id = $1 AND status != 'confirmed'", [orderId]);
      console.log(`Checkout expired for order ${orderId}`);
    }
  }

  res.status(200).json({ received: true });
}


// ============================================================
// GET /api/payments/order/:id — get order status (polling after redirect)
// ============================================================
router.get('/order/:id', async (req, res) => {
  try {
    const userId = req.user.id;
    const orderId = req.params.id;

    const orderRes = await query(
      `SELECT o.*,
        e.title AS event_title, e.artist_name, e.event_date, e.start_time, e.doors_time,
        e.image_url AS event_image,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state,
        vs.name AS section_name
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.id = o.event_section_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       WHERE o.id = $1 AND o.user_id = $2`,
      [orderId, userId]
    );

    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const order = orderRes.rows[0];
    const priceEach = parseFloat(order.price_each);
    const omlFee = Math.min(Math.round(priceEach * 0.07 * 100) / 100, 15.00);
    const ticketmasterComparison = Math.round(priceEach * 1.28 * 100) / 100;

    res.json({
      order: {
        id: order.id,
        status: order.status,
        confirmation_code: order.confirmation_code,
        quantity: order.quantity,
        price_each: priceEach,
        total: parseFloat(order.total),
        created_at: order.created_at,
      },
      event: {
        title: order.event_title,
        artist_name: order.artist_name,
        event_date: order.event_date,
        start_time: order.start_time,
        doors_time: order.doors_time,
        venue_name: order.venue_name,
        venue_city: order.venue_city,
        venue_state: order.venue_state,
        section_name: order.section_name,
        image_url: order.event_image,
      },
      price_breakdown: {
        face_value: priceEach,
        oml_service_fee: omlFee,
        venue_fee: 0,
        processing_fee: 0,
        total_per_ticket: priceEach,
        quantity: order.quantity,
        total: parseFloat(order.total),
        ticketmaster_comparison: ticketmasterComparison,
        you_saved: Math.round((ticketmasterComparison - priceEach) * order.quantity * 100) / 100,
      },
    });
  } catch (err) {
    console.error('Error getting order:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// ============================================================
// GET /api/payments/ticket/:confirmationCode — digital ticket verification
// Public-ish endpoint: verifies a ticket by confirmation code
// Used by venue door scanners and QR code verification
// ============================================================
router.get('/ticket/:confirmationCode', async (req, res) => {
  try {
    const { confirmationCode } = req.params;

    const orderRes = await query(
      `SELECT o.*,
        e.title AS event_title, e.artist_name, e.event_date, e.start_time, e.doors_time,
        e.image_url AS event_image,
        v.name AS venue_name, v.city AS venue_city, v.state AS venue_state, v.address AS venue_address,
        vs.name AS section_name, vs.section_type,
        u.name AS buyer_name, u.username AS buyer_username
       FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       JOIN oml_venues v ON v.id = e.venue_id
       JOIN oml_event_sections es ON es.id = o.event_section_id
       JOIN oml_venue_sections vs ON vs.id = es.venue_section_id
       JOIN oml_users u ON u.id = o.user_id
       WHERE o.confirmation_code = $1`,
      [confirmationCode]
    );

    if (orderRes.rows.length === 0) {
      return res.status(404).json({ valid: false, error: 'Ticket not found' });
    }

    const order = orderRes.rows[0];
    const eventDate = new Date(order.event_date);
    const now = new Date();
    const isEventDay = eventDate.toDateString() === now.toDateString();
    const isPast = eventDate < now && !isEventDay;

    res.json({
      valid: order.status === 'confirmed',
      ticket: {
        confirmation_code: order.confirmation_code,
        status: order.status,
        buyer_name: order.buyer_name,
        quantity: order.quantity,
        section: order.section_name,
        section_type: order.section_type,
        event: {
          artist_name: order.artist_name,
          title: order.event_title,
          date: order.event_date,
          start_time: order.start_time,
          doors_time: order.doors_time,
          venue: order.venue_name,
          city: order.venue_city,
          state: order.venue_state,
          address: order.venue_address,
        },
        is_event_day: isEventDay,
        is_past: isPast,
      },
    });
  } catch (err) {
    console.error('Error verifying ticket:', err);
    res.status(500).json({ valid: false, error: 'Verification failed' });
  }
});


// ============================================================
// POST /api/payments/refund/:orderId — request refund
// ============================================================
router.post('/refund/:orderId', async (req, res) => {
  try {
    const { checkAndConsumeStepUp, emptyBody } = await import('../stepup.js');
    if (!emptyBody.safeParse(req.body ?? {}).success) return res.status(400).json({ error: 'Invalid request body' });
    const userId = req.user.id;
    const { orderId } = req.params;

    const orderRes = await query(
      `SELECT o.*, e.event_date FROM oml_orders o
       JOIN oml_events e ON e.id = o.event_id
       WHERE o.id = $1 AND o.user_id = $2 AND o.status = 'confirmed'`,
      [orderId, userId]
    );

    if (orderRes.rows.length === 0) {
      return res.status(404).json({ error: 'Confirmed order not found' });
    }

    const order = orderRes.rows[0];

    // Can only refund > 48 hours before event
    const eventDate = new Date(order.event_date);
    const hoursUntil = (eventDate - new Date()) / (1000 * 60 * 60);
    if (hoursUntil < 48) {
      return res.status(400).json({ error: 'Refunds must be requested at least 48 hours before the event' });
    }

    // STD-62: fresh password step-up bound to this order's total, before any money moves
    const su = await checkAndConsumeStepUp(req, { action: 'payments.refund', amount: order.total });
    if (!su.ok) return res.status(su.status).json({ error: su.error, code: su.code });

    // Stripe refund if applicable
    const stripeClient = await loadStripe();
    if (stripeClient && order.stripe_payment_id) {
      try {
        await stripeClient.refunds.create({ payment_intent: order.stripe_payment_id });
      } catch (stripeErr) {
        console.error('Stripe refund error:', stripeErr);
        return res.status(500).json({ error: 'Refund processing failed' });
      }
    }

    // Update order
    await query("UPDATE oml_orders SET status = 'refunded' WHERE id = $1", [orderId]);

    // Restore availability
    await query(
      'UPDATE oml_event_sections SET available = available + $1 WHERE id = $2',
      [order.quantity, order.event_section_id]
    );

    // Unmark sold out
    await query('UPDATE oml_events SET is_sold_out = false WHERE id = $1 AND is_sold_out = true', [order.event_id]);

    res.json({ message: 'Refund processed', order_id: orderId, refunded: parseFloat(order.total) });
  } catch (err) {
    console.error('Error processing refund:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});


// ============================================================
// GET /api/payments/config — get public Stripe config (publishable key)
// ============================================================
router.get('/config', async (req, res) => {
  const publishableKey = process.env.STRIPE_PUBLISHABLE_KEY;
  const stripeEnabled = !!(await loadStripe());
  res.json({
    stripe_enabled: stripeEnabled,
    publishable_key: publishableKey || null,
    fee_model: {
      service_fee_percent: 7,
      service_fee_cap: 15.00,
      description: 'What you see is what you pay. 7% service fee (max $15) included in listed price. Zero hidden fees.',
    },
    limits: {
      max_per_order: 4,
      max_per_day: 10,
    },
    refund_policy: 'Full refund if requested 48+ hours before the event, or if event is cancelled.',
  });
});

export default router;
