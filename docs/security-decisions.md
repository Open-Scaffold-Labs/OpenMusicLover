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

## 2026-12-04 — STD-62: fresh password step-up before ticket refunds; auth no longer crashes on a missing JWT_SECRET (OpenMusicLover)

**Decision:** `POST /api/payments/refund/:orderId` requires a fresh step-up token in the `X-Step-Up-Token` header in addition to the normal session JWT. A stolen or idle session alone cannot refund a paid order. Pattern ported from OpenLawFirm PR #2 (STD-62).

- `POST /api/auth/step-up` (behind `authMiddleware`) takes `{ password, action, amount }` (zod `.strict()`), re-verifies the password with bcrypt against `oml_users.password`, and returns `{ token, expires_in }`. A wrong password returns 403 and no token. It is mounted in both entry points, `server/src/index.js` (Railway) and `api/index.js` (Vercel).
- Token: `base64url(payload).base64url(HMAC-SHA256(STEPUP_SECRET, payload))`, verified with `timingSafeEqual`. Payload: `uid`, `sb` (SHA-256 of the session JWT signature), `act` (`payments.refund`), `amt` (cents), `jti` (16 random bytes, hex), `exp` (now + 5 minutes). `STEPUP_SECRET` is separate from `JWT_SECRET` and is read on every call.
- What is gated: the refund route only. The amount is not in the request body; it is the order's `total` (DECIMAL) loaded from the database, normalized to cents (`"45.00"` equals `45`). The check runs after the confirmed-order lookup (404) and the 48-hour rule (400), and before the Stripe refund and every DB write. Step-up is always required, including for zero-total orders; a missing token returns 403. The refund body must be empty; unknown keys return 400.
- Single use: the `jti` is inserted into `oml_stepup_used_jti` with `INSERT ... ON CONFLICT (jti) DO NOTHING RETURNING jti`, so consumption is atomic and shared across instances. A token bound to a different amount than the order total is rejected without being consumed. A token consumed by a refund that later fails (for example a Stripe error) is burned; re-authorize. If the table is missing (pg error 42P01) it is created once and the insert retried; any other DB error returns 503 (fail closed).
- 403 vs 401: every step-up failure (missing, malformed, bad signature, expired, replayed, wrong user, session, action or amount) returns 403 with `code: 'STEP_UP_REQUIRED'`. The client treats 401 as an expired session and logs the user out, which is wrong for a failed step-up.
- Fail closed: `STEPUP_SECRET` missing or under 32 characters returns 503 from `/api/auth/step-up` and from the refund route. There is no fallback secret.

**JWT_SECRET handling:** The `process.exit(1)` at import in `server/src/middleware/auth.js` is removed. If `JWT_SECRET` is missing or empty the app still boots, logs one warning that names the variable (never the value), and `authMiddleware` and login return 503 `{error:'Authentication unavailable'}`. That covers `/api/auth/login`, `/api/auth/me`, `/api/auth/step-up` and every protected route; `/health` and `/api/health` keep working. No token is ever issued without a secret. There is deliberately no 32-character minimum on `JWT_SECRET`: the production value on Vercel is shorter, and a length rule would lock every user out. The 32-character minimum applies only to `STEPUP_SECRET`. `server/src/utils/crypto.js` no longer derives its AES key from an empty-string fallback: `encrypt()` throws a clear error naming `JWT_SECRET` and `decrypt()` returns null when it is missing.

**Demo credentials:** The development-only demo-credentials hint is removed from `client/src/pages/Login.jsx`. No other client page displayed credentials. The seeded demo users in `server/src/seeds/users.js` are unchanged and out of scope; they should be reviewed separately.

**Env var names:** `STEPUP_SECRET` (new, at least 32 characters; added to `.env.example` and `server/.env.example` with no value), `JWT_SECRET` (existing).

**DB change:** new table `oml_stepup_used_jti (jti TEXT PRIMARY KEY, user_id INT, expires_at TIMESTAMPTZ NOT NULL, used_at TIMESTAMPTZ DEFAULT NOW())`, created in `initDb` and lazily by the consume path.

**Tests:** `server/src/stepup.security.test.mjs` (`npm test` in `server/`; mocked pool and Stripe, no network). It exercises the Vercel app (`api/index.js`).

**Rollout note:** Production has no `STEPUP_SECRET` yet. Until the owner sets one (32 or more random characters), refunds return 503 and the client shows the error. Setting it needs no other change.

**Client:** The Tickets refund flow opens a confirmation modal with a masked (`type=password`) field, calls step-up, and sends `X-Step-Up-Token`. The password is always required, including for a zero-total order.

**Follow-ups (not fixed here):**
- No rate limit on `/api/auth/step-up` (login has one only in `server/src/index.js`); add before exposing broadly.
- Used `jti` rows are never purged (`expires_at` is stored for a later cleanup job).
- Step-up is password re-entry, not a passkey/WebAuthn challenge.
- Rotating `STEPUP_SECRET` invalidates outstanding tokens (at most 5 minutes of impact).
