// STUB (no-op). The "Call Me" button posts here to trigger a single outbound
// Sound Check test call to the tester's own phone. The Audien outbound backend
// (Foxtrot-native, normally driven by the Klaviyo webhook) does not yet expose
// an on-demand single-call test endpoint, so this intentionally short-circuits
// and returns 200 { disabled: true } without contacting any upstream service.
//
// The front-end recognises `disabled: true` and shows a neutral "not wired up
// yet" status instead of a success or error toast.
//
// TO ENABLE once a single-call test endpoint exists: replace the stub handler
// below with the commented forwarding implementation at the bottom of this file
// and set the UPSTREAM_* constants / env vars to point at it.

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

  return res.status(200).json({
    disabled: true,
    message: 'Outbound call backend not yet connected. Call Me is stubbed for now.',
  });
};

/* ----------------------------------------------------------------------------
 * REFERENCE IMPLEMENTATION — re-enable when a single-call test endpoint exists.
 * Mirrors the Allivet vet-referral callout: rings the tester's own phone, with
 * the agent addressing them as the test persona (customer_first_name).
 *
 * const https = require('https');
 *
 * const UPSTREAM_HOST = 'callouts.eujo.prod.k8s-flip.com';
 * const UPSTREAM_SUBGROUP = process.env.AUDIEN_SUBGROUP || 'audien_sandbox';
 * const UPSTREAM_PATH = '/ecomm/audien-soundcheck-single?subgroup=' + encodeURIComponent(UPSTREAM_SUBGROUP);
 *
 * function pick() {
 *   for (let i = 0; i < arguments.length; i++) {
 *     const v = arguments[i];
 *     if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
 *   }
 *   return undefined;
 * }
 *
 * module.exports = function handler(req, res) {
 *   // ...CORS / method guard as above...
 *   const b = (req.body && typeof req.body === 'object') ? req.body : {};
 *   const upstreamBody = {
 *     phone_number: pick(b.default_phone_number_e164, b.phone_number),
 *     first_name: pick(b.customer_first_name, b.first_name),
 *     email: pick(b.customer_email, b.email),
 *     order_id: pick(b.order_id),
 *     shipping_zip: pick(b.shipping_zip),
 *     delivery_date: pick(b.delivery_date),
 *     force_voicemail: b.force_voicemail === true,
 *   };
 *   if (!upstreamBody.phone_number) {
 *     return res.status(400).json({ error: 'Missing phone number' });
 *   }
 *   // ...POST JSON to UPSTREAM_HOST + UPSTREAM_PATH, relay status + body...
 * };
 * -------------------------------------------------------------------------- */
