#!/usr/bin/env node
// ============================================================
// Ingest real concert data straight from venue websites
// (schema.org JSON-LD). No API keys required.
//
// Usage:
//   node scripts/ingest-venue-sites.js                 # all venues with websites
//   node scripts/ingest-venue-sites.js --limit 20      # first N
//   node scripts/ingest-venue-sites.js --city Nashville
// ============================================================
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const { ingestAllVenueSites } = await import('../src/ingest/venue-sites.js');
const { query } = await import('../src/db.js');

const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};

const totals = await ingestAllVenueSites({
  limit: parseInt(getArg('limit')) || 200,
  city: getArg('city'),
  independentOnly: args.includes('--independent'),
});

console.log(`\nDone. ${totals.venues_with_events} venues yielded events; ${totals.fetched} fetched → ${totals.created} new, ${totals.updated} refreshed.`);
const count = await query(`SELECT COUNT(*)::int AS n FROM oml_events WHERE source = 'venue_site'`);
console.log(`Venue-direct events in DB: ${count.rows[0].n}`);
process.exit(0);
