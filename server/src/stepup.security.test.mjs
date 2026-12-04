// STD-62 attack harness. No real DB (pg pool.query is replaced) and no Stripe network.
// Exercises the Vercel entry point (api/index.js), which is the production app.
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { register } from 'node:module';

// api/index.js lives outside server/, so its bare imports resolve from the repo-root
// node_modules, which CI (server-only install) does not have. Fall back to server's.
const serverEntry = new URL('./index.js', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spec, ctx, next) {
  try { return await next(spec, ctx); } catch (e) {
    const bare = !/^([./]|node:|file:|data:)/.test(spec);
    if (bare && e.code === 'ERR_MODULE_NOT_FOUND' && ctx.parentURL && !ctx.parentURL.includes('/node_modules/')) {
      return next(spec, { ...ctx, parentURL: ${JSON.stringify(serverEntry)} });
    }
    throw e;
  }
}`), import.meta.url);

process.env.DATABASE_URL = 'postgresql://localhost:5432/oml_test_unused';
process.env.SEED_ON_INIT = 'false';
process.env.STRIPE_SECRET_KEY = 'sk_test_fake_for_harness';
delete process.env.STRIPE_WEBHOOK_SECRET;

const JWT_SECRET = 'j'.repeat(22); // production-length: no 32-char minimum on JWT_SECRET
const STEPUP_SECRET = 's'.repeat(40);
const PASSWORD = 'correct-horse-battery';

const usedJti = new Set();
let refundWrites = 0; // order status updates
let stripeRefunds = 0;
let jtiInserts = 0;
let failJtiInsert = false;
let missingTableOnce = false;
const users = {
  1: { id: 1, username: 'a', role: 'user', name: 'A', password: bcrypt.hashSync(PASSWORD, 4) },
  2: { id: 2, username: 'b', role: 'user', name: 'B', password: bcrypt.hashSync(PASSWORD, 4) },
};
let orderTotal = '45.00';
const futureDate = () => new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();

async function fakeQuery(sql, params = []) {
  if (/FROM oml_users WHERE id/.test(sql)) return { rows: [users[params[0]]].filter(Boolean), rowCount: 1 };
  if (/FROM oml_users WHERE username/.test(sql)) {
    const u = Object.values(users).find(x => x.username === params[0]);
    return { rows: u ? [u] : [], rowCount: u ? 1 : 0 };
  }
  if (/FROM oml_orders o/.test(sql)) {
    return { rows: [{ id: 9, user_id: params[1], status: 'confirmed', total: orderTotal, quantity: 2,
      event_section_id: 3, event_id: 4, stripe_payment_id: 'pi_test', event_date: futureDate() }], rowCount: 1 };
  }
  if (/CREATE TABLE IF NOT EXISTS oml_stepup_used_jti/.test(sql)) { missingTableOnce = false; return { rows: [], rowCount: 0 }; }
  if (/INSERT INTO oml_stepup_used_jti/.test(sql)) {
    if (missingTableOnce) throw Object.assign(new Error('relation does not exist'), { code: '42P01' });
    if (failJtiInsert) throw new Error('db down');
    jtiInserts++;
    if (usedJti.has(params[0])) return { rowCount: 0, rows: [] };
    usedJti.add(params[0]);
    return { rowCount: 1, rows: [{ jti: params[0] }] };
  }
  if (/UPDATE oml_orders SET status = 'refunded'/.test(sql)) refundWrites++;
  return { rows: [], rowCount: 0 };
}

let server, base;
before(async () => {
  process.env.JWT_SECRET = JWT_SECRET;
  // Replace the real pool's query before any request; `query` exports delegate to it.
  const { default: pool } = await import('./db.js');
  pool.query = fakeQuery;
  // Stripe: patch the refunds resource so nothing touches the network.
  const { default: Stripe } = await import('stripe');
  const proto = Object.getPrototypeOf(new Stripe('sk_test_fake_for_harness').refunds);
  proto.create = async () => { stripeRefunds++; return { id: 're_test' }; };
  const { default: app } = await import('../../api/index.js');
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());
beforeEach(() => {
  process.env.JWT_SECRET = JWT_SECRET;
  process.env.STEPUP_SECRET = STEPUP_SECRET;
  usedJti.clear();
  refundWrites = stripeRefunds = jtiInserts = 0;
  failJtiInsert = missingTableOnce = false;
  orderTotal = '45.00';
});

const session = (id, tag) => jwt.sign({ id, role: 'user', tag }, JWT_SECRET, { expiresIn: '1h' });
const call = (method, url, { jwtToken, token, body } = {}) => fetch(base + url, {
  method,
  headers: {
    'content-type': 'application/json',
    ...(jwtToken && { authorization: `Bearer ${jwtToken}` }),
    ...(token && { 'x-step-up-token': token }),
  },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const stepUp = async (jwtToken, amount = '45.00', password = PASSWORD) => {
  const r = await call('POST', '/api/auth/step-up', { jwtToken, body: { password, action: 'payments.refund', amount } });
  return { status: r.status, ...(await r.json()) };
};
const refund = (jwtToken, token, body) => call('POST', '/api/payments/refund/9', { jwtToken, token, body });
const forge = (claims, secret = STEPUP_SECRET) => {
  const p = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${p}.${crypto.createHmac('sha256', secret).update(p).digest('base64url')}`;
};
const sbOf = jwtToken => crypto.createHash('sha256').update(jwtToken.split('.')[2]).digest('hex');
const noWrites = () => { assert.equal(refundWrites, 0); assert.equal(stripeRefunds, 0); };

test('happy path: refund proceeds exactly once', async () => {
  const s1 = session(1, 'a');
  const { status, token } = await stepUp(s1, '45.00');
  assert.equal(status, 200);
  assert.ok(token);
  const ok = await refund(s1, token);
  assert.equal(ok.status, 200);
  assert.equal(stripeRefunds, 1);
  assert.equal(refundWrites, 1);
  const again = await refund(s1, token);
  assert.equal(again.status, 403);
  assert.equal(stripeRefunds, 1);
  assert.equal(refundWrites, 1);
});

test('amount normalization: "45" and 45.0 match DECIMAL "45.00"', async () => {
  const s1 = session(1, 'a');
  assert.equal((await refund(s1, (await stepUp(s1, 45)).token)).status, 200);
});

test('no token -> 403 STEP_UP_REQUIRED, no Stripe or DB writes', async () => {
  const r = await refund(session(1, 'a'));
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, 'STEP_UP_REQUIRED');
  noWrites();
});

test('zero-total refund with no token -> 403, no writes', async () => {
  orderTotal = '0.00';
  const r = await refund(session(1, 'a'));
  assert.equal(r.status, 403);
  assert.equal((await r.json()).code, 'STEP_UP_REQUIRED');
  noWrites();
});

test('zero-total refund proceeds once with a step-up for amount 0', async () => {
  orderTotal = '0.00';
  const s1 = session(1, 'a');
  const { status, token } = await stepUp(s1, '0.00');
  assert.equal(status, 200);
  assert.ok(token);
  assert.equal((await refund(s1, token)).status, 200);
  assert.equal(refundWrites, 1);
  assert.equal((await refund(s1, token)).status, 403);
  assert.equal(refundWrites, 1);
});

test('garbage token -> 403', async () => {
  assert.equal((await refund(session(1, 'a'), 'not.a.token')).status, 403);
  assert.equal((await refund(session(1, 'a'), 'x')).status, 403);
  noWrites();
});

test('expired token -> 403', async () => {
  const s1 = session(1, 'a');
  const token = forge({ uid: 1, sb: sbOf(s1), act: 'payments.refund', amt: 4500, jti: 'old', exp: Math.floor(Date.now() / 1000) - 1 });
  assert.equal((await refund(s1, token)).status, 403);
  noWrites();
});

test('token signed with JWT_SECRET -> 403', async () => {
  const s1 = session(1, 'a');
  const token = forge({ uid: 1, sb: sbOf(s1), act: 'payments.refund', amt: 4500, jti: 'z', exp: 9e9 }, JWT_SECRET);
  assert.equal((await refund(s1, token)).status, 403);
  noWrites();
});

test('replayed token -> 403 (second use does nothing)', async () => {
  const s1 = session(1, 'a');
  const { token } = await stepUp(s1);
  assert.equal((await refund(s1, token)).status, 200);
  refundWrites = stripeRefunds = 0;
  assert.equal((await refund(s1, token)).status, 403);
  noWrites();
});

test('token for a different amount than the order total -> 403 and not consumed', async () => {
  const s1 = session(1, 'a');
  const { token } = await stepUp(s1, '10.00');
  const r = await refund(s1, token);
  assert.equal(r.status, 403);
  assert.equal(usedJti.size, 0);
  assert.equal(jtiInserts, 0);
  noWrites();
  orderTotal = '10.00'; // same token is still good for the amount it was minted for
  assert.equal((await refund(s1, token)).status, 200);
});

test('token issued for a different user -> 403', async () => {
  const { token } = await stepUp(session(2, 'a'));
  assert.equal((await refund(session(1, 'a'), token)).status, 403);
  noWrites();
});

test('token bound to a different session -> 403', async () => {
  const { token } = await stepUp(session(1, 'session-one'));
  assert.equal((await refund(session(1, 'session-two'), token)).status, 403);
  noWrites();
});

test('token for a different action -> 403', async () => {
  const s1 = session(1, 'a');
  const token = forge({ uid: 1, sb: sbOf(s1), act: 'payments.other', amt: 4500, jti: 'q', exp: 9e9 });
  assert.equal((await refund(s1, token)).status, 403);
  noWrites();
});

test('wrong password on step-up -> 403, no token', async () => {
  const r = await stepUp(session(1, 'a'), '45.00', 'nope');
  assert.equal(r.status, 403);
  assert.equal(r.token, undefined);
});

test('step-up requires a session (401 without JWT)', async () => {
  const r = await call('POST', '/api/auth/step-up', { body: { password: PASSWORD, action: 'payments.refund', amount: '45.00' } });
  assert.equal(r.status, 401);
});

test('unknown keys -> 400 on step-up and on the refund body', async () => {
  const s1 = session(1, 'a');
  const r1 = await call('POST', '/api/auth/step-up', { jwtToken: s1, body: { password: PASSWORD, action: 'payments.refund', amount: 45, extra: 1 } });
  assert.equal(r1.status, 400);
  const bad = await call('POST', '/api/auth/step-up', { jwtToken: s1, body: { password: PASSWORD, action: 'trust.disbursement', amount: 45 } });
  assert.equal(bad.status, 400);
  const { token } = await stepUp(s1);
  const r2 = await refund(s1, token, { amount: 1 });
  assert.equal(r2.status, 400);
  noWrites();
  assert.equal(usedJti.size, 0);
  assert.equal((await refund(s1, token, {})).status, 200); // empty object is fine
});

test('missing/short STEPUP_SECRET -> 503 on step-up and refund', async () => {
  const s1 = session(1, 'a');
  for (const v of [undefined, '', 'short', 'x'.repeat(31)]) {
    if (v === undefined) delete process.env.STEPUP_SECRET; else process.env.STEPUP_SECRET = v;
    assert.equal((await stepUp(s1)).status, 503);
    assert.equal((await refund(s1, forge({ uid: 1 }, v || 'k'))).status, 503);
    noWrites();
  }
  assert.equal((await call('GET', '/api/health')).status, 200);
});

test('DB error while consuming the jti -> 503, nothing refunded (fail closed)', async () => {
  const s1 = session(1, 'a');
  const { token } = await stepUp(s1);
  failJtiInsert = true;
  assert.equal((await refund(s1, token)).status, 503);
  noWrites();
});

test('jti table missing (42P01) -> created once, retried, refund succeeds', async () => {
  const s1 = session(1, 'a');
  const { token } = await stepUp(s1);
  missingTableOnce = true;
  assert.equal((await refund(s1, token)).status, 200);
  assert.equal(stripeRefunds, 1);
});

test('refund without a session JWT -> 401 (not 403)', async () => {
  const r = await call('POST', '/api/payments/refund/9');
  assert.equal(r.status, 401);
});

test('missing JWT_SECRET: app does not exit; /health 200; login, me, step-up, protected routes 503', async () => {
  delete process.env.JWT_SECRET;
  assert.equal((await call('GET', '/api/health')).status, 200);
  const login = await call('POST', '/api/auth/login', { body: { username: 'a', password: PASSWORD } });
  assert.equal(login.status, 503);
  assert.deepEqual(await login.json(), { error: 'Authentication unavailable' });
  const hdr = session(1, 'a');
  assert.equal((await call('GET', '/api/auth/me', { jwtToken: hdr })).status, 503);
  assert.equal((await stepUp(hdr)).status, 503);
  assert.equal((await refund(hdr, forge({ uid: 1 }))).status, 503);
  assert.equal((await call('GET', '/api/artists', { jwtToken: hdr })).status, 503);
  noWrites();
  process.env.JWT_SECRET = '';
  assert.equal((await call('POST', '/api/auth/login', { body: { username: 'a', password: PASSWORD } })).status, 503);
});

test('JWT_SECRET of 22 chars (production length) works for login', async () => {
  const r = await call('POST', '/api/auth/login', { body: { username: 'a', password: PASSWORD } });
  assert.equal(r.status, 200);
  assert.ok((await r.json()).token);
});

test('importing the auth module without JWT_SECRET warns and does not exit', async () => {
  const { spawnSync } = await import('node:child_process');
  const code = `process.env.DATABASE_URL='postgresql://localhost:5432/x';delete process.env.JWT_SECRET;` +
    `const m=await import('./middleware/auth.js');console.log('ok',m.getJwtSecret());`;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', code],
    { cwd: new URL('.', import.meta.url).pathname, encoding: 'utf8', env: { PATH: process.env.PATH } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /ok null/);
  assert.match(r.stderr, /JWT_SECRET/);
});

test('crypto util: no JWT_SECRET -> encrypt throws (names variable, no value), decrypt returns null', async () => {
  const { encrypt, decrypt } = await import('./utils/crypto.js');
  const blob = encrypt('hello');
  assert.equal(decrypt(blob), 'hello');
  delete process.env.JWT_SECRET;
  assert.throws(() => encrypt('x'), /JWT_SECRET/);
  assert.equal(decrypt(blob), null);
});
