// Live-key guard: only Stripe test keys are accepted unless explicitly opted in.

export function isTestStripeKey(key) {
  return typeof key === 'string' && /^(sk|rk)_test_/.test(key);
}

export function assertStripeKeyAllowed(key, env = process.env) {
  if (isTestStripeKey(key)) return key;
  if (env.STRIPE_ALLOW_LIVE_KEYS === '1') return key;
  const err = new Error(
    'Stripe live keys are refused: only test keys (sk_test_/rk_test_) are allowed unless STRIPE_ALLOW_LIVE_KEYS=1 is set'
  );
  err.status = 503;
  err.code = 'STRIPE_LIVE_KEY_REFUSED';
  throw err;
}
