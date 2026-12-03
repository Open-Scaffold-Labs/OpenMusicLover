# Security decisions

## 2026-12-02 — Fail closed on unsigned webhooks; never confirm unpaid orders; refuse live keys by default (OpenMusicLover)

Approved-by: Dale (t634s2738)

**Decision:** The payments route no longer trusts unsigned input and never confirms an order without a verified, paid Stripe event. Without a configured Stripe test key, checkout is unavailable rather than "demo-confirmed".

- Webhook (`handleStripeWebhook`) fails closed: missing/empty `STRIPE_WEBHOOK_SECRET` -> 400 `{error:'webhook not configured'}`; missing `stripe-signature` header -> 400; non-raw body -> 400; bad signature -> 400 with no DB access. The unsigned-JSON fallback and the "no Stripe key -> 200" early return are removed. Verification uses the static `Stripe.webhooks.constructEvent`, so it does not depend on the checkout API key. The webhook stays mounted with `express.raw` before `express.json` in `server/src/index.js` and `api/index.js`.
- Orders are confirmed only on `checkout.session.completed` with `payment_status === 'paid'`, or on `checkout.session.async_payment_succeeded`. A completed-but-unpaid session returns 200 and changes nothing. Existing transaction and idempotence (`status !== 'confirmed'`) are unchanged; expiry handling runs only after verification.
- `POST /api/payments/create-checkout` answers 503 `{error:'Payments are not configured'}` immediately after auth when there is no `STRIPE_SECRET_KEY` (no order, inventory, notification or post is touched). The "DEMO MODE" confirm branch is deleted.
- Live-key guard (`server/src/utils/stripe-guard.js`): `loadStripe()` accepts only `sk_test_`/`rk_test_` keys unless `STRIPE_ALLOW_LIVE_KEYS=1` (default off, not set by this change). A refusal returns 503 with code `STRIPE_LIVE_KEY_REFUSED` before any order is inserted; the key is never logged or returned.

**Tests:** `server/src/routes/payments.security.test.mjs` (run with `npm test` in `server/`, `node --test src/`). CI: `.github/workflows/test.yml`.

**Env var names:** `STRIPE_SECRET_KEY` (test key) and `STRIPE_WEBHOOK_SECRET` must exist for payments; `STRIPE_ALLOW_LIVE_KEYS` is an explicit opt-in, default off.

**Rollout note:** Production currently has no `STRIPE_SECRET_KEY` (only `DATABASE_URL` and `JWT_SECRET`). After this change `POST /api/payments/create-checkout` returns 503 until the owner configures a Stripe TEST key plus `STRIPE_WEBHOOK_SECRET`. Previously it confirmed tickets without charging anyone.

**Follow-ups (not fixed here):** `seats.js`, `groups.js` and `events.js` also create orders without any payment step.
