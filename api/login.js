const crypto = require('crypto');

// Validates a submitted password against the SITE_PASSWORD env var. On success,
// sets an HttpOnly cookie holding sha256(SITE_PASSWORD) so the plaintext never
// lives in the cookie. The Edge middleware recomputes the same hash to verify.

const COOKIE_NAME = 'aud_auth';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

module.exports = function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const secret = process.env.SITE_PASSWORD;
  if (!secret) {
    return res.status(500).json({ ok: false, error: 'Auth not configured' });
  }

  const submitted = (req.body && req.body.password) || '';
  if (submitted !== secret) {
    return res.status(401).json({ ok: false, error: 'Incorrect password' });
  }

  const token = crypto.createHash('sha256').update(secret).digest('hex');
  res.setHeader(
    'Set-Cookie',
    `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_SECONDS}`
  );
  return res.status(200).json({ ok: true });
};
