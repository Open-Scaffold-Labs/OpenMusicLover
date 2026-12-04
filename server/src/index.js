import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { authMiddleware, generateToken, getJwtSecret, AUTH_UNAVAILABLE } from './middleware/auth.js';
import { stepUpRoute } from './stepup.js';
import { initDb } from './db-init.js';
import { seedUsers } from './seeds/users.js';
import { seedDemoData } from './seeds/demo-data.js';
import { query } from './db.js';
import path from 'path';
import { fileURLToPath } from 'url';
import { backfillCoverArt, backfillBackCovers } from './utils/cover-art.js';

// Import route modules
import artistsRouter from './routes/artists.js';
import albumsRouter from './routes/albums.js';
import storiesRouter from './routes/stories.js';
import concertsRouter from './routes/concerts.js';
import artifactsRouter from './routes/artifacts.js';
import connectionsRouter from './routes/connections.js';
import activityRouter from './routes/activity.js';
import ticketsRouter from './routes/tickets.js';
import tracksRouter from './routes/tracks.js';
import widgetsRouter from './routes/widgets.js';
import notificationsRouter from './routes/notifications.js';
import profileRouter from './routes/profile.js';
import eventsRouter from './routes/events.js';
import venuesRouter from './routes/venues.js';
import promotersRouter from './routes/promoters.js';
import agentsRouter from './routes/agents.js';
import settingsRouter from './routes/settings.js';
import spotifyRouter from './routes/spotify.js';
import feedRouter from './routes/feed.js';
import catalogRouter from './routes/catalog.js';
import artistCatalogRouter from './routes/artist-catalog.js';
import chartsRouter from './routes/charts.js';
import paymentsRouter, { handleStripeWebhook } from './routes/payments.js';
import seatsRouter from './routes/seats.js';
import groupsRouter from './routes/groups.js';
import searchRouter from './routes/search.js';
import digestsRouter from './routes/digests.js';
import promotedRouter from './routes/promoted.js';
import exportsRouter from './routes/exports.js';
import sharingRouter from './routes/sharing.js';
import tripsRouter from './routes/trips.js';
import postsRouter from './routes/posts.js';
import followsRouter from './routes/follows.js';
import pagesRouter from './routes/pages.js';
import { seedVenuesAndEvents } from './seeds/venues-events.js';
import { seedUSVenues } from './seeds/us-venues.js';
import { seedGenreTaxonomy } from './seeds/genres.js';
import { seedIndependentVenues } from './seeds/independent-venues.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3008;
const NODE_ENV = process.env.NODE_ENV || 'development';

// Simple in-memory rate limiters
const loginAttempts = new Map();
const apiRequests = new Map();

function checkRateLimit(key, maxRequests, windowMs) {
  const now = Date.now();
  const requests = apiRequests.get(key) || [];
  const recentRequests = requests.filter(time => now - time < windowMs);

  if (recentRequests.length >= maxRequests) {
    return false;
  }

  recentRequests.push(now);
  apiRequests.set(key, recentRequests);
  return true;
}

function checkLoginRateLimit(key) {
  const now = Date.now();
  const attempts = loginAttempts.get(key) || [];
  const recentAttempts = attempts.filter(time => now - time < 15 * 60 * 1000);

  if (recentAttempts.length >= 10) {
    return false;
  }

  recentAttempts.push(now);
  loginAttempts.set(key, recentAttempts);
  return true;
}

// Middleware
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

const allowedOrigins = (process.env.ALLOWED_ORIGINS || 'http://localhost:5176,http://localhost:3008').split(',');
app.use(cors({
  origin: NODE_ENV === 'production' ? true : allowedOrigins,
  credentials: true,
}));

// Stripe webhook needs raw body — mount BEFORE JSON parser
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), handleStripeWebhook);

app.use(express.json({ limit: '10mb' }));

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Auth routes (no middleware)
app.post('/api/auth/login', async (req, res) => {
  if (!getJwtSecret()) return res.status(503).json(AUTH_UNAVAILABLE);
  try {
    const clientIp = req.ip;

    if (!checkLoginRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Too many login attempts, please try again later' });
    }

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
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        name: user.name,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Auth routes (with middleware)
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

// API rate limiting middleware
app.use('/api/', (req, res, next) => {
  const clientIp = req.ip;

  if (!checkRateLimit(clientIp, 200, 60 * 1000)) {
    return res.status(429).json({ error: 'Rate limit exceeded' });
  }

  next();
});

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

// Production SPA fallback
if (NODE_ENV === 'production') {
  const clientPath = path.resolve(__dirname, '../../client/dist');
  app.use(express.static(clientPath));

  app.get('*', (req, res) => {
    if (!req.path.startsWith('/api')) {
      res.sendFile(path.join(clientPath, 'index.html'));
    } else {
      res.status(404).json({ error: 'Not found' });
    }
  });
}

// 404 handler for non-existent routes
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

async function start() {
  try {
    await initDb();
    if (process.env.SEED_ON_INIT !== 'false') {
      await seedUsers();
    }

    app.listen(PORT, () => {
      console.log(`Server running on port ${PORT} in ${NODE_ENV} mode`);
    });

    // Background seeding (non-blocking), then backfill cover art
    seedDemoData()
      .then(() => seedVenuesAndEvents())
      .then(() => seedUSVenues())
      .then(() => seedGenreTaxonomy())
      .then(() => seedIndependentVenues())
      .then(() => {
        console.log('Seed complete — starting cover art backfill...');
        return backfillCoverArt(query);
      })
      .then((count) => {
        console.log(`Front cover backfill finished (${count || 0} updated)`);
        console.log('Starting back cover backfill...');
        return backfillBackCovers(query);
      })
      .then((count) => {
        console.log(`Back cover backfill finished (${count || 0} updated)`);
      })
      .catch(err => console.error('Error in seed/backfill pipeline:', err));
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
