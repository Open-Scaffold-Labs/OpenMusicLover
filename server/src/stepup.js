// STD-62: fresh step-up (password re-verification) before money-out.
// Token = base64url(payload) + '.' + base64url(HMAC-SHA256(STEPUP_SECRET, payload)).
// Bound to user id, session (hash of the presenting JWT signature), action and
// amount in cents. Valid 5 minutes, single use (jti recorded in the database).
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query } from './db.js';
import { validateBody } from './utils/validate.js';

const TTL_SECONDS = 5 * 60;
const MIN_SECRET_LENGTH = 32;
export const ACTIONS = ['payments.refund'];

export const STEPUP_TABLE_SQL = `CREATE TABLE IF NOT EXISTS oml_stepup_used_jti (
  jti TEXT PRIMARY KEY,
  user_id INT,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ DEFAULT NOW()
)`;

const UNAVAILABLE = { status: 503, error: 'Step-up verification unavailable' };

// Read per call so a missing/short secret fails closed (never a fallback).
export function getSecret() {
  const s = process.env.STEPUP_SECRET;
  return s && s.length >= MIN_SECRET_LENGTH ? s : null;
}

// Whole-cents value of a non-negative amount with at most 2 decimal places, or
// null. "45.00" (pg DECIMAL), "45", 45, 45.5 and "0.00" normalize to 4500, 4500, 4500, 4550, 0.
export function parseCents(amount) {
  if (typeof amount !== 'number' && typeof amount !== 'string') return null;
  const m = /^(\d{1,12})(?:\.(\d{1,2}))?$/.exec(String(amount).trim());
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] || '').padEnd(2, '0'));
}

// Non-negative amounts, including zero (zero-total refunds still require step-up).
export function toCents(amount) {
  const c = parseCents(amount);
  return c !== null && c >= 0 ? c : null;
}

const amountField = z.union([z.number(), z.string()])
  .refine(v => toCents(v) !== null, 'amount must be a non-negative number with at most 2 decimals');

function sessionBinding(req) {
  const jwt = String(req.headers.authorization || '').replace('Bearer ', '');
  return crypto.createHash('sha256').update(jwt.split('.')[2] || jwt).digest('hex');
}

const b64 = buf => Buffer.from(buf).toString('base64url');
const sign = (secret, data) => crypto.createHmac('sha256', secret).update(data).digest();

export function issueToken(secret, { uid, sb, act, cents }, now = Date.now()) {
  const payload = b64(JSON.stringify({
    uid, sb, act, amt: cents,
    jti: crypto.randomBytes(16).toString('hex'),
    exp: Math.floor(now / 1000) + TTL_SECONDS,
  }));
  return `${payload}.${b64(sign(secret, payload))}`;
}

// 403 (not 401) throughout: the client treats 401 as an expired session and logs out.
// Returns { status, error } on failure or { claims } on success. Does not consume.
function verifyToken(secret, token, { uid, sb, act, cents }, now = Date.now()) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 2) return { status: 403, error: 'Step-up token required' };
  const given = Buffer.from(parts[1], 'base64url');
  const expected = sign(secret, parts[0]);
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    return { status: 403, error: 'Invalid step-up token' };
  }
  let c;
  try { c = JSON.parse(Buffer.from(parts[0], 'base64url').toString()); } catch { c = null; }
  if (!c || typeof c.jti !== 'string' || !Number.isFinite(c.exp)) {
    return { status: 403, error: 'Invalid step-up token' };
  }
  if (c.exp * 1000 <= now) return { status: 403, error: 'Step-up token expired' };
  if (c.uid !== uid || c.sb !== sb || c.act !== act || c.amt !== cents) {
    return { status: 403, error: 'Step-up token does not match this request' };
  }
  return { claims: c };
}

// Atomic single-use: only the first INSERT of a jti succeeds. If the table is
// missing (42P01) create it once and retry; any other error propagates (fail closed).
async function consumeJti(claims) {
  const insert = () => query(
    `INSERT INTO oml_stepup_used_jti (jti, user_id, expires_at)
     VALUES ($1, $2, to_timestamp($3)) ON CONFLICT (jti) DO NOTHING RETURNING jti`,
    [claims.jti, claims.uid, claims.exp]
  );
  let r;
  try {
    r = await insert();
  } catch (err) {
    if (err?.code !== '42P01') throw err;
    await query(STEPUP_TABLE_SQL);
    r = await insert();
  }
  return r.rowCount === 1;
}

// Inline gate for money-out handlers whose amount comes from the database.
// `amount` is the amount to be moved (number or DECIMAL string). Returns
// { ok: true } or { status, error, code }. A token for any other amount fails
// verification and is NOT consumed. Call it before any write or external call.
export async function checkAndConsumeStepUp(req, { action, amount }) {
  const secret = getSecret();
  if (!secret) return { ...UNAVAILABLE, code: 'STEP_UP_UNAVAILABLE' };
  const cents = parseCents(amount);
  // Always require a token, including for a zero-total order. An unparseable
  // amount falls through to verification, where no token can match it.
  const r = verifyToken(secret, req.get('X-Step-Up-Token'), {
    uid: req.user.id, sb: sessionBinding(req), act: action, cents,
  });
  if (r.error) return { status: r.status, error: r.error, code: 'STEP_UP_REQUIRED' };
  try {
    if (!(await consumeJti(r.claims))) {
      return { status: 403, error: 'Step-up token already used', code: 'STEP_UP_REQUIRED' };
    }
  } catch (err) {
    console.error('Step-up consume error:', err);
    return { ...UNAVAILABLE, code: 'STEP_UP_UNAVAILABLE' };
  }
  return { ok: true };
}

// Body schema for routes that take no body: absent or {} only.
export const emptyBody = z.object({}).strict();

const stepUpBody = z.object({
  password: z.string().min(1).max(200),
  action: z.enum(ACTIONS),
  amount: amountField,
}).strict();

// POST /api/auth/step-up (mount after authMiddleware)
export const stepUpRoute = [validateBody(stepUpBody), async (req, res) => {
  const secret = getSecret();
  if (!secret) return res.status(503).json({ error: UNAVAILABLE.error });
  try {
    const { rows } = await query('SELECT password FROM oml_users WHERE id = $1', [req.user.id]);
    const hash = rows[0]?.password;
    if (!hash || !(await bcrypt.compare(req.body.password, hash))) {
      console.warn(`step_up_failed user=${req.user.id} action=${req.body.action}`);
      return res.status(403).json({ error: 'Invalid credentials' });
    }
    const token = issueToken(secret, {
      uid: req.user.id, sb: sessionBinding(req), act: req.body.action, cents: toCents(req.body.amount),
    });
    res.json({ token, expires_in: TTL_SECONDS });
  } catch (err) {
    console.error('Step-up error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
}];
