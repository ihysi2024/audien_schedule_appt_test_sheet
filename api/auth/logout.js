const { COOKIE_NAME } = require('../../lib/session');

const PASSWORD_COOKIE = 'aud_auth';

// Clears both auth cookies (SSO session + password) and returns the user to the
// login page, so this is a complete "sign me out" for the current browser.
module.exports = function handler(req, res) {
  res.statusCode = 302;
  res.setHeader('Set-Cookie', [
    `${COOKIE_NAME}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
    `${PASSWORD_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`,
  ]);
  res.setHeader('Location', '/login.html');
  res.end();
};
