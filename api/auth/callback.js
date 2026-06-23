const https = require('https');
const { sign, COOKIE_NAME, MAX_AGE_SECONDS } = require('../../lib/session');

// Handles Google's OAuth redirect: validates state, exchanges the code for
// tokens, verifies the ID token claims, enforces the domain/email allowlist,
// and issues a signed session cookie. The ID token is trusted because it is
// fetched server-to-server directly from Google's token endpoint over TLS.

const DEFAULT_DOMAINS = ['flipcx.com', 'audienhearing.com'];

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function postForm(urlStr, formObj) {
  return new Promise((resolve, reject) => {
    const url = new URL(urlStr);
    const body = new URLSearchParams(formObj).toString();
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (r) => {
        let data = '';
        r.on('data', (c) => { data += c; });
        r.on('end', () => resolve({ statusCode: r.statusCode, data }));
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function decodeJwtPayload(jwt) {
  const parts = String(jwt || '').split('.');
  if (parts.length < 2) return null;
  let s = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  try {
    return JSON.parse(Buffer.from(s, 'base64').toString('utf8'));
  } catch {
    return null;
  }
}

// code: 'denied' = genuine allowlist rejection; 'error' = config/token failure.
function fail(res, code, reason) {
  if (reason) console.error('[auth/callback]', code, '-', reason);
  res.statusCode = 302;
  res.setHeader('Set-Cookie', 'aud_oauth_state=; Path=/; Max-Age=0');
  res.setHeader('Location', `/login.html?${code}=1`);
  res.end();
}

module.exports = async function handler(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    return res.status(500).send('OAuth is not configured.');
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const url = new URL(req.url, `${proto}://${host}`);
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const cookieState = readCookie(req, 'aud_oauth_state');

  if (!code || !state || !cookieState || state !== cookieState) {
    return fail(res, 'error', `state mismatch (code=${!!code}, state=${!!state}, cookie=${!!cookieState})`);
  }

  if (!process.env.SESSION_SECRET) {
    return fail(res, 'error', 'SESSION_SECRET env var is not set');
  }

  const redirectUri = `${proto}://${host}/api/auth/callback`;

  try {
    const tokenRes = await postForm('https://oauth2.googleapis.com/token', {
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    });

    let tokenJson;
    try { tokenJson = JSON.parse(tokenRes.data); } catch { tokenJson = null; }

    if (!tokenJson || tokenJson.error || !tokenJson.id_token) {
      const detail = tokenJson && tokenJson.error
        ? `${tokenJson.error}: ${tokenJson.error_description || ''}`
        : `unexpected token response (status ${tokenRes.statusCode})`;
      return fail(res, 'error', `token exchange failed - ${detail}`);
    }

    const claims = decodeJwtPayload(tokenJson.id_token);
    if (!claims || !claims.email) {
      return fail(res, 'error', 'id_token missing email claim');
    }
    if (claims.email_verified !== true && claims.email_verified !== 'true') {
      return fail(res, 'error', `email not verified (${claims.email})`);
    }

    const email = String(claims.email).toLowerCase();
    const domain = email.split('@')[1] || '';
    const domains = (process.env.ALLOWED_DOMAINS
      ? process.env.ALLOWED_DOMAINS.split(',')
      : DEFAULT_DOMAINS
    ).map((d) => d.trim().toLowerCase()).filter(Boolean);
    const extraEmails = (process.env.ALLOWED_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);

    const allowed = domains.includes(domain) || extraEmails.includes(email);
    if (!allowed) {
      return fail(res, 'denied', `email not in allowlist: ${email} (allowed domains: ${domains.join(',')})`);
    }

    const exp = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
    const token = sign({
      email,
      firstName: claims.given_name || '',
      lastName: claims.family_name || '',
      exp,
    });

    res.statusCode = 302;
    res.setHeader('Set-Cookie', [
      `${COOKIE_NAME}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${MAX_AGE_SECONDS}`,
      'aud_oauth_state=; Path=/; Max-Age=0',
    ]);
    res.setHeader('Location', '/');
    res.end();
  } catch (err) {
    return fail(res, 'error', `exception - ${err && err.message ? err.message : String(err)}`);
  }
};
