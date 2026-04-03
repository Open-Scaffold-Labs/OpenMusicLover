import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

// Ensure .env is loaded before Pool creation using absolute path
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { Pool } = pg;

// Only use SSL when DATABASE_URL explicitly requires it (e.g. external managed DB)
// Internal Railway Postgres containers don't support SSL
const dbUrl = process.env.DATABASE_URL || '';
const urlRequiresSsl = dbUrl.includes('sslmode=require');

const NODE_ENV = process.env.NODE_ENV || 'development';
const sslConfig = urlRequiresSsl
  ? { rejectUnauthorized: NODE_ENV === 'production' }
  : false;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig,
  max: parseInt(process.env.DB_POOL_SIZE || '10'),
});

export const query = (text, params) => pool.query(text, params);

export default pool;
