const crypto = require('crypto');

// Starts the Google OAuth 2.0 Authorization Code flow: sets a short-lived
// state cookie (CSRF protection) and redirects to Google's consent screen.

const SCOPE = 'openid email profile';

module.exports = function handler(req, res) {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    return res.status(500).send('OAuth is not configured (missing GOOGLE_CLIENT_ID).');
  }

  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  const redirectUri = `${proto}://${host}/api/auth/callback`;

  const state = crypto.randomBytes(16).toString('hex');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    state,
    access_type: 'online',
    prompt: 'select_account',
  });

  res.setHeader(
    'Set-Cookie',
    `aud_oauth_state=${state}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=600`
  );
  res.statusCode = 302;
  res.setHeader('Location', `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  res.end();
};
