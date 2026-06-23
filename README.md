# Audien × Flip — Outbound Sound Check Tester Guide

A static tester guide (`index.html`) for the Audien **post-delivery Sound Check**
outbound call campaign, deployed on Vercel. Testers fill in their details and a
test persona, trigger an outbound call per scenario, mark pass/fail, and submit
results to a Google Sheet.

> Adapted from the `allivet_vet_referral` tester guide. Same auth + render
> scaffold; Audien scenarios, branding, and a stubbed call trigger.

## Routes

- `/` → serves `index.html` (the tester guide).
- `/audien` → also serves `index.html` (see `vercel.json`).
- `/login.html` → sign-in page (Google SSO + password fallback).

## Access control

The whole site is gated by **Vercel Edge Middleware** (`middleware.js`), which
runs before any file is served (so the static HTML cannot be bypassed via
view-source). Two ways in:

**1. Google SSO (primary).** `/api/auth/login` → Google consent → `api/auth/callback.js`
verifies the ID token, requires `email_verified` plus an email whose domain is in
`ALLOWED_DOMAINS` (`flipcx.com,audienhearing.com` by default) or address in
`ALLOWED_EMAILS`. On success it sets a signed `aud_session` cookie (HMAC-SHA256
over `SESSION_SECRET`, 30-day expiry). SSO users skip identity entry (only the
phone is needed); their email is injected server-side into the sheet by
`api/submit.js` (tamper-proof via `lib/session.js`).

**2. Shared password (fallback).** `api/login.js` validates `SITE_PASSWORD` and
sets the `aud_auth` cookie. Password users enter name + phone manually.

### Required env vars (Vercel → Settings → Environment Variables, Production)

| Variable | Purpose |
| --- | --- |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 client secret |
| `SESSION_SECRET` | Random 32+ char string used to sign the SSO session cookie |
| `ALLOWED_DOMAINS` | Comma-separated allowed email domains (defaults to `flipcx.com,audienhearing.com`) |
| `ALLOWED_EMAILS` | Optional comma-separated extra allowed addresses |
| `SITE_PASSWORD` | Shared password for the fallback path |
| `APPS_SCRIPT_URL` | Google Apps Script Web App `/exec` URL that appends results to the sheet (see below) |

Google Cloud setup: create an OAuth client (Web application) with the authorized
redirect URI `https://<your-vercel-domain>/api/auth/callback`. Consent screen
must be **External** and **Published** (scopes are non-sensitive, so no Google
verification review is required).

## API endpoints (`/api`)

- `api/submit.js` — **LIVE.** Forwards each tester submission to the Google Apps
  Script Web App (`APPS_SCRIPT_URL`), which appends it as a row. For SSO users it
  injects the verified `testerEmail` (and overrides first/last name) from the
  session. Returns 503 if `APPS_SCRIPT_URL` is unset.
- `api/audien-callout.js` — **STUBBED (no-op).** The "Call Me" button posts here.
  The Audien outbound backend (Foxtrot-native, normally Klaviyo-triggered) has no
  on-demand single-call test endpoint yet, so this returns `200 { disabled: true }`
  and the UI shows a neutral "not wired up yet" status. The reference forwarding
  implementation is preserved (commented) at the bottom of the file — swap it in
  and set `UPSTREAM_*` once the endpoint exists.

## Google Sheet integration

1. Create a Google Sheet for results.
2. **Extensions → Apps Script**, paste `apps-script/Code.gs`, Save.
3. **Deploy → New deployment → Web app**: *Execute as* **Me**, *Who has access*
   **Anyone**. Copy the `/exec` URL.
4. Set that URL as `APPS_SCRIPT_URL` in Vercel and redeploy.

The script auto-creates a `Results` sheet with a header row and appends one row
per submission (timestamp, tester identity, persona, scenario, pass/fail,
criteria checklist, notes, and an OBIP deep link).

## Scenarios

**A — Live call:** happy-path phone booking · email-link request · wrong person ·
not interested · representative request (immediate transfer) · no-slot/booking
error (escalate) · wrong email on file · brand-language guardrail.
**B — Voicemail:** full voicemail · voicemail-system detection · mailbox full.
**C — Brand Language Reference** (non-interactive appendix).

To edit scenarios, branding, or persona defaults, edit the embedded JSON in the
`<script id="d">` block at the top of `index.html`. No build step.

## Local / deploy

A Vercel project: static HTML + Node serverless functions in `/api` plus an Edge
middleware gate. Only dependency is `@vercel/edge`. Deploy with the Vercel CLI or
by connecting the repo in the Vercel dashboard. Set the env vars (above) before
sharing the link.
