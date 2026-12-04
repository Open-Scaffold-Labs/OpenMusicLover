import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { authMiddleware, generateToken, getJwtSecret, AUTH_UNAVAILABLE } from '../server/src/middleware/auth.js';
import { stepUpRoute } from '../server/src/stepup.js';
import { initDb } from '../server/src/db-init.js';
import { seedUsers } from '../server/src/seeds/users.js';
import { seedDemoData } from '../server/src/seeds/demo-data.js';
import { query } from '../server/src/db.js';

// Import route modules
import artistsRouter from '../server/src/routes/artists.js';
import albumsRouter from '../server/src/routes/albums.js';
import storiesRouter from '../server/src/routes/stories.js';
import concertsRouter from '../server/src/routes/concerts.js';
import artifactsRouter from '../server/src/routes/artifacts.js';
import connectionsRouter from '../server/src/routes/connections.js';
import activityRouter from '../server/src/routes/activity.js';
import ticketsRouter from '../server/src/routes/tickets.js';
import tracksRouter from '../server/src/routes/tracks.js';
import widgetsRouter from '../server/src/routes/widgets.js';
import notificationsRouter from '../server/src/routes/notifications.js';
import profileRouter from '../server/src/routes/profile.js';
import eventsRouter from '../server/src/routes/events.js';
import venuesRouter from '../server/src/routes/venues.js';
import promotersRouter from '../server/src/routes/promoters.js';
import agentsRouter from '../server/src/routes/agents.js';
import settingsRouter from '../server/src/routes/settings.js';
import spotifyRouter from '../server/src/routes/spotify.js';
import feedRouter from '../server/src/routes/feed.js';
import catalogRouter from '../server/src/routes/catalog.js';
import artistCatalogRouter from '../server/src/routes/artist-catalog.js';
import chartsRouter from '../server/src/routes/charts.js';
import paymentsRouter, { handleStripeWebhook } from '../server/src/routes/payments.js';
import seatsRouter from '../server/src/routes/seats.js';
import groupsRouter from '../server/src/routes/groups.js';
import searchRouter from '../server/src/routes/search.js';
import digestsRouter from '../server/src/routes/digests.js';
import promotedRouter from '../server/src/routes/promoted.js';
import exportsRouter from '../server/src/routes/exports.js';
import sharingRouter from '../server/src/routes/sharing.js';
import tripsRouter from '../server/src/routes/trips.js';
import postsRouter from '../server/src/routes/posts.js';
import followsRouter from '../server/src/routes/follows.js';
import pagesRouter from '../server/src/routes/pages.js';
import { seedVenuesAndEvents } from '../server/src/seeds/venues-events.js';
import { seedUSVenues } from '../server/src/seeds/us-venues.js';
import { seedGenreTaxonomy } from '../server/src/seeds/genres.js';
import { seedIndependentVenues } from '../server/src/seeds/independent-venues.js';
import { backfillCoverArt, backfillArtistImages } from '../server/src/utils/cover-art.js';

dotenv.config();

const app = express();
app.set('trust proxy', 1);

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
      imgSrc: ["'self'", 'data:', 'https:'],
      scriptSrc: ["'self'"],
    },
  },
}));

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://open-music-lover.vercel.app,http://localhost:5176,http://localhost:3008').split(',');
app.use(cors({
  origin: function (origin, callback) {
    // Allow requests with no origin (mobile apps, curl, server-to-server)
    if (!origin) return callback(null, true);
    if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Step-Up-Token'],
}));

// Stripe webhook needs raw body — mount BEFORE JSON parser
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), handleStripeWebhook);

app.use(express.json({ limit: '10mb' }));

// In-memory rate limiting (per cold-start instance)
const rateBuckets = new Map();
function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const bucket = rateBuckets.get(key) || [];
  const recent = bucket.filter(t => now - t < windowMs);
  if (recent.length >= maxRequests) return false;
  recent.push(now);
  rateBuckets.set(key, recent);
  return true;
}

// Apply rate limit before all /api routes
app.use('/api/', (req, res, next) => {
  const clientIp = req.headers['x-forwarded-for']?.split(',')[0]?.trim() || req.ip || 'unknown';
  if (!checkRateLimit(clientIp, 200, 60 * 1000)) {
    return res.status(429).json({ error: 'Rate limit exceeded' });
  }
  next();
});

// Initialize database (runs once per cold start)
let dbReady = null;
function ensureDb() {
  if (!dbReady) {
    dbReady = (async () => {
      await initDb();
      if (process.env.SEED_ON_INIT !== 'false') {
        await seedUsers();
      }
      await seedDemoData().catch(e => console.error('Seed error:', e));
      await seedVenuesAndEvents().catch(e => console.error('Venue seed error:', e));
      await seedUSVenues().catch(e => console.error('US venue seed error:', e));
      await seedGenreTaxonomy().catch(e => console.error('Genre seed error:', e));
      await seedIndependentVenues().catch(e => console.error('Independent venue seed error:', e));
      console.log('DB initialized');
      // Backfill missing artwork in background (non-blocking)
      backfillArtistImages(query).catch(e => console.error('Artist image backfill error:', e));
      backfillCoverArt(query).catch(e => console.error('Cover art backfill error:', e));
    })();
  }
  return dbReady;
}

// Middleware to ensure DB is ready
app.use(async (req, res, next) => {
  try {
    await ensureDb();
    next();
  } catch (error) {
    console.error('DB init error:', error);
    dbReady = null;
    res.status(500).json({ error: 'Database initialization failed' });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth routes (no middleware)
app.post('/api/auth/login', async (req, res) => {
  if (!getJwtSecret()) return res.status(503).json(AUTH_UNAVAILABLE);
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password required' });
    }
    const result = await query(
      'SELECT id, username, password, role, name FROM oml_users WHERE username = $1',
      [username]
    );
    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const user = result.rows[0];
    const passwordMatch = await bcrypt.compare(password, user.password);
    if (!passwordMatch) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    const token = generateToken(user);
    res.json({
      token,
      user: { id: user.id, username: user.username, role: user.role, name: user.name },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  try {
    const result = await query(
      'SELECT id, username, name, email, role, avatar_url AS "avatarUrl", bio, favorite_genres AS "favoriteGenres", created_at AS "createdAt" FROM oml_users WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error('Get user error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// STD-62: password re-verification issuing a short-lived single-use step-up token
app.post('/api/auth/step-up', authMiddleware, ...stepUpRoute);

// Mount protected resource routes
app.use('/api/artists', authMiddleware, artistsRouter);
app.use('/api/albums', authMiddleware, albumsRouter);
app.use('/api/stories', authMiddleware, storiesRouter);
app.use('/api/concerts', authMiddleware, concertsRouter);
app.use('/api/artifacts', authMiddleware, artifactsRouter);
app.use('/api/connections', authMiddleware, connectionsRouter);
app.use('/api/activity', authMiddleware, activityRouter);
app.use('/api/tickets', authMiddleware, ticketsRouter);
app.use('/api/tracks', authMiddleware, tracksRouter);
app.use('/api/widgets', authMiddleware, widgetsRouter);
app.use('/api/notifications', authMiddleware, notificationsRouter);
app.use('/api/profile', authMiddleware, profileRouter);
app.use('/api/events', authMiddleware, eventsRouter);
app.use('/api/venues', authMiddleware, venuesRouter);
app.use('/api/promoters', authMiddleware, promotersRouter);
app.use('/api/agents', authMiddleware, agentsRouter);
app.use('/api/settings', authMiddleware, settingsRouter);
app.use('/api/spotify', authMiddleware, spotifyRouter);
app.use('/api/feed', authMiddleware, feedRouter);
app.use('/api/catalog', authMiddleware, catalogRouter);
app.use('/api/artist-catalog', authMiddleware, artistCatalogRouter);
app.use('/api/charts', authMiddleware, chartsRouter);
app.use('/api/payments', authMiddleware, paymentsRouter);
app.use('/api/seats', authMiddleware, seatsRouter);
app.use('/api/groups', authMiddleware, groupsRouter);
app.use('/api/search', authMiddleware, searchRouter);
app.use('/api/digests', authMiddleware, digestsRouter);
app.use('/api/promoted', authMiddleware, promotedRouter);
app.use('/api/exports', authMiddleware, exportsRouter);
app.use('/api/sharing', authMiddleware, sharingRouter);
app.use('/api/trips', authMiddleware, tripsRouter);
app.use('/api/posts', authMiddleware, postsRouter);
app.use('/api/follows', authMiddleware, followsRouter);
app.use('/api/pages', authMiddleware, pagesRouter);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

export default app;
