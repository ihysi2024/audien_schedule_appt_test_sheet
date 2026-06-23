import { next } from '@vercel/edge';

// Edge gate. A request is allowed if EITHER:
//   - it carries a valid signed SSO session cookie (aud_session), verified by
//     recomputing HMAC-SHA256(payload, SESSION_SECRET) and checking exp, OR
//   - it carries the shared-password cookie (aud_auth) matching
//     sha256(SITE_PASSWORD).
// Otherwise it is redirected to the branded /login.html (Google + password).

export const config = {
  // Run on everything EXCEPT the login page, auth/login endpoints, and the
  // assets the login page needs (so we never block our own gate).
  matcher: [
    '/((?!api/login|api/auth/login|api/auth/callback|api/auth/logout|login\\.html|audien\\.logo).*)',
  ],
};

const SESSION_COOKIE = 'aud_session';
const PASSWORD_COOKIE = 'aud_auth';

function readCookie(request, name) {
  const header = request.headers.get('cookie') || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) return part.slice(idx + 1).trim();
  }
  return null;
}

async function sha256Hex(input) {
  const data = new TextEncoder().encode(input);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function b64urlToBytes(str) {
  let s = str.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToB64url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function verifySession(token, secret) {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payloadB64, sigB64] = parts;

  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payloadB64));
  if (bytesToB64url(new Uint8Array(sig)) !== sigB64) return false;

  try {
    const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(payloadB64)));
    if (typeof payload.exp !== 'number' || payload.exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export default async function middleware(request) {
  // SSO session
  if (await verifySession(readCookie(request, SESSION_COOKIE), process.env.SESSION_SECRET)) {
    return next();
  }

  // Shared-password fallback
  const sitePw = process.env.SITE_PASSWORD;
  const pwCookie = readCookie(request, PASSWORD_COOKIE);
  if (sitePw && pwCookie && pwCookie === (await sha256Hex(sitePw))) {
    return next();
  }

  return Response.redirect(new URL('/login.html', request.url), 302);
}
