const https = require('https');
const { verify, COOKIE_NAME } = require('../lib/session');

// LIVE: forwards each tester submission to the Audien Google Apps Script Web
// App, which appends it as a row in the results sheet.
//
// Set the Web App URL via the APPS_SCRIPT_URL environment variable (Vercel →
// Settings → Environment Variables). See apps-script/Code.gs for the script to
// deploy and the column order it expects.
//
// Apps Script responds to the POST with a 302 redirect to a
// script.googleusercontent.com/macros/echo URL that must be fetched with GET
// to retrieve the script's output. We POST once, then follow redirects with
// GET (this is what a browser does).
const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL || '';

const REDIRECT_CODES = [301, 302, 303, 307, 308];
const MAX_REDIRECTS = 5;

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return part.slice(idx + 1).trim();
  }
  return null;
}

function postJson(targetUrl, body) {
  return new Promise((resolve, reject) => {
    const url = new URL(targetUrl);
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
      },
      (r) => {
        let data = '';
        r.on('data', (c) => { data += c; });
        r.on('end', () => resolve({ statusCode: r.statusCode, location: r.headers.location, data }));
      }
    );
    req.on('error', reject);
    req.write(body);
    req.end();
  });
}

function getUrl(targetUrl) {
  return new Promise((resolve, reject) => {
    const url = new URL(targetUrl);
    const req = https.request(
      {
        hostname: url.hostname,
        path: url.pathname + url.search,
        method: 'GET',
      },
      (r) => {
        let data = '';
        r.on('data', (c) => { data += c; });
        r.on('end', () => resolve({ statusCode: r.statusCode, location: r.headers.location, data }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Accept');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!APPS_SCRIPT_URL) {
    return res.status(503).json({ success: false, error: 'APPS_SCRIPT_URL is not configured' });
  }

  // For SSO users, override identity from the verified session cookie so it is
  // authoritative (cannot be spoofed via the form). Password users keep the
  // form-provided values and carry no email.
  const payloadObj = (req.body && typeof req.body === 'object') ? { ...req.body } : {};
  const session = verify(readCookie(req, COOKIE_NAME));
  if (session && session.email) {
    payloadObj.testerEmail = session.email;
    if (session.firstName) payloadObj.firstName = session.firstName;
    if (session.lastName) payloadObj.lastName = session.lastName;
  }
  const body = JSON.stringify(payloadObj);

  try {
    let result = await postJson(APPS_SCRIPT_URL, body);
    let hops = 0;
    while (REDIRECT_CODES.includes(result.statusCode) && result.location && hops < MAX_REDIRECTS) {
      hops += 1;
      result = await getUrl(result.location);
    }

    let parsed;
    try { parsed = JSON.parse(result.data); } catch { parsed = { raw: result.data }; }
    return res.status(result.statusCode).json(parsed);
  } catch (err) {
    return res.status(502).json({ success: false, error: err.message });
  }
};
