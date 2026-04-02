import pg from 'pg';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

// Ensure .env is loaded before Pool creation using absolute path
const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../.env') });

const { Pool } = pg;

// Only use SSL for Railway or when DATABASE_URL explicitly requires it
const isRailway = process.env.RAILWAY_ENVIRONMENT || process.env.RAILWAY_PROJECT_ID;
const dbUrl = process.env.DATABASE_URL || '';
const urlRequiresSsl = dbUrl.includes('sslmode=require') || dbUrl.includes('.railway.app');

const sslConfig = (isRailway || urlRequiresSsl)
  ? { rejectUnauthorized: false }
  : false;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig,
  max: parseInt(process.env.DB_POOL_SIZE || '10'),
});

export const query = (text, params) => pool.query(text, params);

export default pool;
