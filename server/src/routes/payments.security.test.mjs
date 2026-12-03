import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.DATABASE_URL = 'postgres://fake:fake@localhost:5432/fake';

const { default: Stripe } = await import('stripe');
const { default: pool } = await import('../db.js');
const { default: router, handleStripeWebhook, __resetStripeForTests } = await import('./payments.js');
const { isTestStripeKey, assertStripeKeyAllowed } = await import('../utils/stripe-guard.js');

const SECRET = 'whsec_testfixture';
const ENV_KEYS = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_ALLOW_LIVE_KEYS'];

let calls;
let connectCalls;
let savedEnv;
const origQuery = pool.query;
const origConnect = pool.connect;
const origLog = console.error;
const origInfo = console.log;

function orderRow(status = 'awaiting_payment') {
  return { id: 7, user_id: 1, event_id: 2, event_section_id: 3, quantity: 2, confirmation_code: 'OML-TEST', status };
}

beforeEach(() => {
  savedEnv = Object.fromEntries(ENV_KEYS.map((k) => [k, process.env[k]]));
  ENV_KEYS.forEach((k) => delete process.env[k]);
  __resetStripeForTests();
  calls = [];
  connectCalls = [];
  pool.query = async (text, params) => {
    calls.push({ text, params });
    if (/SELECT \* FROM oml_orders/.test(text)) return { rows: [orderRow()] };
    return { rows: [] };
  };
  pool.connect = async () => ({
    query: async (text, params) => {
      connectCalls.push({ text, params });
      return { rows: [{ remaining: 5 }] };
    },
    release() {},
  });
  console.error = () => {};
  console.log = () => {};
});

afterEach(() => {
  pool.query = origQuery;
  pool.connect = origConnect;
  console.error = origLog;
  console.log = origInfo;
  for (const k of ENV_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  __resetStripeForTests();
});

function mockRes() {
  return {
    statusCode: 200,
    body: undefined,
    status(c) { this.statusCode = c; return this; },
    json(b) { this.body = b; return this; },
    send(b) { this.body = b; return this; },
  };
}

function eventPayload(type, session) {
  return JSON.stringify({ id: 'evt_test', object: 'event', type, data: { object: session } });
}

function signed(payload, secret = SECRET) {
  return Stripe.webhooks.generateTestHeaderString({ payload, secret });
}

async function webhook({ payload, sig, body }) {
  const req = { headers: sig ? { 'stripe-signature': sig } : {}, body: body !== undefined ? body : Buffer.from(payload) };
  const res = mockRes();
  await handleStripeWebhook(req, res);
  return res;
}

const paidSession = (extra = {}) => ({ id: 'cs_test_1', payment_intent: 'pi_test_1', payment_status: 'paid', metadata: { order_id: '7' }, ...extra });
const confirmed = () => connectCalls.some((c) => /status = 'confirmed'/.test(c.text));
const dbTouched = () => calls.length + connectCalls.length;

test('webhook without STRIPE_WEBHOOK_SECRET -> 400, no db calls', async () => {
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ payload, sig: signed(payload) });
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: 'webhook not configured' });
  assert.equal(dbTouched(), 0);
});

test('webhook with empty STRIPE_WEBHOOK_SECRET -> 400', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = '';
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ payload, sig: signed(payload) });
  assert.equal(res.statusCode, 400);
  assert.equal(dbTouched(), 0);
});

test('webhook without signature header -> 400, no db calls', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ payload });
  assert.equal(res.statusCode, 400);
  assert.equal(dbTouched(), 0);
});

test('webhook with forged signature -> 400, no db calls', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ payload, sig: signed(payload, 'whsec_wrongfixture') });
  assert.equal(res.statusCode, 400);
  assert.equal(dbTouched(), 0);
});

test('webhook with non-raw (parsed) body -> 400, no db calls', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ sig: signed(payload), body: JSON.parse(payload) });
  assert.equal(res.statusCode, 400);
  assert.equal(dbTouched(), 0);
});

test('valid signature + paid session confirms the order without any Stripe key', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ payload, sig: signed(payload) });
  assert.equal(res.statusCode, 200);
  assert.ok(confirmed());
});

test('valid signature + unpaid session does NOT confirm', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  const payload = eventPayload('checkout.session.completed', paidSession({ payment_status: 'unpaid' }));
  const res = await webhook({ payload, sig: signed(payload) });
  assert.equal(res.statusCode, 200);
  assert.ok(!confirmed());
  assert.equal(dbTouched(), 0);
});

test('valid signature + async_payment_succeeded confirms', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  const payload = eventPayload('checkout.session.async_payment_succeeded', paidSession());
  const res = await webhook({ payload, sig: signed(payload) });
  assert.equal(res.statusCode, 200);
  assert.ok(confirmed());
});

test('already-confirmed order is not confirmed twice', async () => {
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
  pool.query = async (text, params) => {
    calls.push({ text, params });
    return /SELECT \* FROM oml_orders/.test(text) ? { rows: [orderRow('confirmed')] } : { rows: [] };
  };
  const payload = eventPayload('checkout.session.completed', paidSession());
  const res = await webhook({ payload, sig: signed(payload) });
  assert.equal(res.statusCode, 200);
  assert.ok(!confirmed());
});

function checkoutHandler() {
  const layer = router.stack.find((l) => l.route && l.route.path === '/create-checkout');
  return layer.route.stack[0].handle;
}

async function checkout() {
  const res = mockRes();
  const req = { user: { id: 1 }, headers: {}, body: { event_id: 2, event_section_id: 3, quantity: 2 } };
  await checkoutHandler()(req, res);
  return res;
}

test('create-checkout with no STRIPE_SECRET_KEY -> 503, no db calls, no order', async () => {
  const res = await checkout();
  assert.equal(res.statusCode, 503);
  assert.deepEqual(res.body, { error: 'Payments are not configured' });
  assert.equal(dbTouched(), 0);
  assert.ok(!calls.some((c) => /INSERT INTO oml_orders/.test(c.text)));
});

test('create-checkout with live-looking key and no opt-in -> 503 STRIPE_LIVE_KEY_REFUSED, no db calls', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_live_fake';
  const res = await checkout();
  assert.equal(res.statusCode, 503);
  assert.equal(res.body.code, 'STRIPE_LIVE_KEY_REFUSED');
  assert.ok(!JSON.stringify(res.body).includes('sk_live_fake'));
  assert.equal(dbTouched(), 0);
});

test('GET /config with a refused live key reports Stripe disabled instead of throwing', async () => {
  process.env.STRIPE_SECRET_KEY = 'sk_live_fake';
  const layer = router.stack.find((l) => l.route && l.route.path === '/config');
  const res = mockRes();
  await layer.route.stack[0].handle({ headers: {} }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.stripe_enabled, false);
});

test('guard: test keys allowed', () => {
  assert.equal(isTestStripeKey('sk_test_fake'), true);
  assert.equal(isTestStripeKey('rk_test_fake'), true);
  assert.equal(assertStripeKeyAllowed('sk_test_fake', {}), 'sk_test_fake');
});

test('guard: live keys refused by default, with status and code, key not leaked', () => {
  assert.equal(isTestStripeKey('sk_live_fake'), false);
  assert.throws(
    () => assertStripeKeyAllowed('sk_live_fake', {}),
    (err) => err.status === 503 && err.code === 'STRIPE_LIVE_KEY_REFUSED' && !err.message.includes('sk_live_fake')
  );
  assert.throws(() => assertStripeKeyAllowed('sk_live_fake', { STRIPE_ALLOW_LIVE_KEYS: 'true' }));
});

test('guard: live key allowed only with STRIPE_ALLOW_LIVE_KEYS=1', () => {
  assert.equal(assertStripeKeyAllowed('sk_live_fake', { STRIPE_ALLOW_LIVE_KEYS: '1' }), 'sk_live_fake');
});
