#!/usr/bin/env node
// ============================================================
// Ingest real concert data from Ticketmaster Discovery.
//
// Usage:
//   node scripts/ingest-events.js --city "New York" --state NY
//   node scripts/ingest-events.js --all-cities            # every city in the venue catalog
//   node scripts/ingest-events.js --all-cities --limit 10 # first N cities
//
// Requires TICKETMASTER_API_KEY in server/.env
// (free key: developer.ticketmaster.com — 5,000 calls/day)
// ============================================================
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const { query } = await import('../src/db.js');
const { ingestCity } = await import('../src/ingest/ticketmaster.js');

const args = process.argv.slice(2);
const getArg = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : null;
};

const apikey = process.env.TICKETMASTER_API_KEY;
if (!apikey) {
  console.error('Missing TICKETMASTER_API_KEY in server/.env');
  console.error('Get a free key at https://developer.ticketmaster.com (5,000 calls/day).');
  process.exit(1);
}

let targets = [];
if (args.includes('--all-cities')) {
  const limit = parseInt(getArg('limit')) || 100;
  const res = await query(
    `SELECT DISTINCT city, state FROM oml_venues
     WHERE city IS NOT NULL AND state IS NOT NULL
     ORDER BY city LIMIT $1`,
    [limit]
  );
  targets = res.rows.map((r) => ({ city: r.city, stateCode: r.state }));
} else if (getArg('city')) {
  targets = [{ city: getArg('city'), stateCode: getArg('state') }];
} else {
  console.error('Usage: --city "New York" --state NY | --all-cities [--limit N]');
  process.exit(1);
}

console.log(`Ingesting Ticketmaster music events for ${targets.length} cit${targets.length === 1 ? 'y' : 'ies'}…`);
const totals = { fetched: 0, created: 0, updated: 0, skipped: 0 };
for (const t of targets) {
  try {
    const s = await ingestCity({ ...t, apikey });
    totals.fetched += s.fetched; totals.created += s.created;
    totals.updated += s.updated; totals.skipped += s.skipped;
  } catch (err) {
    console.error(`  ${t.city}: FAILED — ${err.message}`);
  }
  await new Promise((r) => setTimeout(r, 400)); // spacing between cities
}

console.log(`\nDone. ${totals.fetched} fetched → ${totals.created} new events, ${totals.updated} refreshed, ${totals.skipped} skipped.`);
const count = await query(`SELECT COUNT(*)::int AS n FROM oml_events WHERE source = 'ticketmaster'`);
console.log(`Ticketmaster events in DB: ${count.rows[0].n}`);
process.exit(0);
