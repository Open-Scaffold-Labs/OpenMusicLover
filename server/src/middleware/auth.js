import jwt from 'jsonwebtoken';

// Read per call so a missing secret never crashes the app and never falls back
// to a hardcoded key. Only missing/empty counts as unavailable (no length rule:
// the production value is shorter than 32 characters).
export function getJwtSecret() {
  const s = process.env.JWT_SECRET;
  return s ? s : null;
}

if (!getJwtSecret()) {
  console.warn('WARNING: JWT_SECRET environment variable is not set. Authentication is disabled (503) until it is configured.');
}

export const AUTH_UNAVAILABLE = { error: 'Authentication unavailable' };

export function authMiddleware(req, res, next) {
  const secret = getJwtSecret();
  if (!secret) return res.status(503).json(AUTH_UNAVAILABLE);

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, secret);
    req.user = decoded;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

// Callers must check getJwtSecret() first and return 503; this is the backstop.
export function generateToken(user) {
  const secret = getJwtSecret();
  if (!secret) throw new Error('JWT_SECRET is not set');
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      role: user.role,
    },
    secret,
    { expiresIn: '24h' }
  );
}
