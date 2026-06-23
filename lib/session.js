const crypto = require('crypto');

// Signed session cookie shared by the Node serverless functions and the Edge
// middleware. Format: `<payloadB64>.<sigB64>` where payloadB64 is the base64url
// JSON payload and sigB64 is base64url(HMAC_SHA256(payloadB64, SESSION_SECRET)).
// The middleware recomputes the same HMAC with Web Crypto to verify.

const COOKIE_NAME = 'aud_session';
const MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days

function b64urlEncode(buf) {
  return Buffer.from(buf)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function b64urlDecodeToString(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  return Buffer.from(s, 'base64').toString('utf8');
}

function hmac(payloadB64, secret) {
  return crypto.createHmac('sha256', secret).update(payloadB64).digest();
}

function sign(payloadObj) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET is not set');
  const payloadB64 = b64urlEncode(Buffer.from(JSON.stringify(payloadObj), 'utf8'));
  const sigB64 = b64urlEncode(hmac(payloadB64, secret));
  return `${payloadB64}.${sigB64}`;
}

function verify(token) {
  const secret = process.env.SESSION_SECRET;
  if (!secret || !token) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;

  const expected = b64urlEncode(hmac(payloadB64, secret));
  const a = Buffer.from(sigB64);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  let payload;
  try {
    payload = JSON.parse(b64urlDecodeToString(payloadB64));
  } catch {
    return null;
  }
  if (!payload || typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
    return null;
  }
  return payload;
}

module.exports = { sign, verify, COOKIE_NAME, MAX_AGE_SECONDS };
