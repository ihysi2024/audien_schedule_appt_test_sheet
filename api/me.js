const { verify, COOKIE_NAME } = require('../lib/session');

// Returns the current user's identity for the front-end to decide whether to
// show the SSO ("Signed in as ...") header or the manual identity form.

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

module.exports = function handler(req, res) {
  const token = readCookie(req, COOKIE_NAME);
  const payload = token && verify(token);

  if (payload && payload.email) {
    return res.status(200).json({
      authMethod: 'sso',
      email: payload.email,
      firstName: payload.firstName || '',
      lastName: payload.lastName || '',
    });
  }
  return res.status(200).json({ authMethod: 'password' });
};
