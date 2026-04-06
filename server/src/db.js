import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

// Ensure .env is loaded before Pool creation using absolute path
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { Pool } = pg;

// Enable SSL for any remote database (Railway, Supabase, etc.)
// Strip sslmode from URL to avoid pg driver conflicts — we handle SSL explicitly
const rawDbUrl = process.env.DATABASE_URL || '';
const dbUrl = rawDbUrl.replace(/[?&]sslmode=[^&]*/g, '').replace(/\?$/, '');
const isRemoteDb = dbUrl && !dbUrl.includes('localhost') && !dbUrl.includes('127.0.0.1');

const sslConfig = isRemoteDb
  ? { rejectUnauthorized: false }
  : false;

const pool = new Pool({
  connectionString: dbUrl,
  ssl: sslConfig,
  max: parseInt(process.env.DB_POOL_SIZE || '10'),
});

export const query = (text, params) => pool.query(text, params);

export default pool;
