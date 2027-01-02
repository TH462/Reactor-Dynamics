/* Reactor Dynamics — ops dashboard.
 *
 * Views, all behind one signed session cookie (see AUTH below):
 *
 *   GET  /dashboard                      the week at a glance (home.js)
 *   GET  /dashboard?view=reports         bug reports, newest first
 *   GET  /dashboard?key=<r2 key>         one report
 *   GET  /dashboard?key=<r2 key>&raw=1   the decompressed JSON, as-is
 *   GET  /dashboard?view=analytics       visitors (analytics.js)
 *   GET  /dashboard?view=health          is data arriving, days without data, page speed (health.js)
 *   GET  /dashboard?view=usage           walkthroughs + in-sim feature usage (usage.js)
 *   GET  /dashboard?view=sessions        per-session drill-down (sessions.js)
 *   GET  /dashboard?view=session&sid=…   one session's trace
 *   GET  /dashboard?view=pending         planned work and decisions (pending.js)
 *   GET  /dashboard?view=pending&report=<id> | &img=<name>
 *   POST /dashboard  action=login|logout           the session itself
 *   POST /dashboard?view=features  id=…&stage=…    a feature-flag write
 *   POST /dashboard?view=pending   action=note      a note from the owner (pending.js)
 *
 * Not part of the CORS-fronted ingest API in index.js: this is meant to be opened
 * directly in a browser, not called from the site.
 *
 * ============================== AUTH (#764) ==============================
 *
 * THE OLD DESIGN PUT THE SECRET IN THE QUERY STRING. `?token=` made the bookmark itself
 * the credential: it landed in browser history, in every screenshot of the address bar,
 * and — since the same value gated the feature-flag WRITE — a leaked URL could mutate the
 * live sim. It is replaced by a password typed once per device.
 *
 * TWO Worker secrets, none of them in this repo and none in RD_Ops:
 *
 *   DASHBOARD_PASSWORD   what the operator types. Compared with `safeEqual`.
 *   DASHBOARD_HMAC_KEY   signs the session cookie.
 *
 * DASHBOARD_TOKEN IS GONE (2026-09-20). The cutover block that exchanged an old `?token=`
 * bookmark for a session cookie was deleted a week early *(OWNER RULING, 2026-09-20, on the
 * recommendation to delete it now rather than wait for the 25th: "the two rulings as
 * recommended")*, and the secret was deleted with it. Two reasons it did not need its week:
 * the migration it existed for had ALREADY HAPPENED -- the owner signed in with the password
 * the same day, so his cookie was already minted -- and a review measured the exchange to be
 * the one credential check on this Worker with NO RATE LIMIT. A wrong password burns 1 of 5
 * per minute through LOGIN_LIMITER; a wrong token cost nothing and could be guessed for ever,
 * which made the token strictly weaker than the password it was standing in for.
 * DO NOT REINTRODUCE A BEARER TOKEN IN A URL.
 *
 * ROTATING `DASHBOARD_HMAC_KEY` IS THE REVOKE-ALL-DEVICES SWITCH. Every outstanding
 * cookie fails its MAC check the moment the key changes, and every device has to sign in
 * again. There is no session store and therefore NO OTHER WAY TO LOG OUT A LOST PHONE:
 *
 *     cd worker && wrangler secret put DASHBOARD_HMAC_KEY && wrangler deploy
 *
 * The cookie is a signed session, never the secret itself:
 *
 *     payload = <expireAt epoch ms> "." <16 hex nonce>
 *     cookie  = payload "." base64url(HMAC-SHA256(DASHBOARD_HMAC_KEY, payload))
 *
 * `Path=/dashboard` IS LOAD-BEARING: the telemetry ingest endpoint is at `/` and is
 * public, so the cookie must never be attached to a request the sim makes. Widening the
 * path hands this credential to every beacon the site sends.
 *
 * NO CSRF NONCE, AND THAT IS NOT AN OVERSIGHT. `SameSite=Lax` is what protects the
 * feature-flag POST: the browser does not attach the cookie to a cross-site form submit,
 * so a hostile page cannot flip a flag even knowing the shape of the form. THE WHOLE
 * PROTECTION IS THAT ATTRIBUTE — if anyone ever "fixes" the cookie to `SameSite=None`
 * (the usual reason being an embed or a third-party frame), the write becomes forgeable
 * from any page on the internet and a real CSRF token has to arrive in the same change.
 *
 * Every string that came from a player (the note, anything inside the bundle) is
 * HTML-escaped before it goes on the page — the note is untrusted input rendered as a
 * page an owner reads in a real browser, and it is not the reporter's job to keep it
 * safe to display.
 */

import { esc, html, PAGE_HEAD, nav, SITES, siteQs, readSite, datesOf, cards, et, etDay, etFull } from './render.js';
import { analyticsPage } from './analytics.js';
import { healthPage } from './health.js';
import { feedbackSection } from './feedback.js';
import { SITE_NAME, siteOf, readVersions, versionOf, reportMs } from './report_site.js';
import { trend, fold, CHART_CSS, CHART_JS } from './charts.js';
import { readRange, rangeBar, attempt, failed, shortDate, back, KEPT_DAYS } from './range.js';
import { dayRange } from './stats.js';
import { usagePage } from './usage.js';
import { savannahPage } from './savannah.js';
import { sessionList, sessionDetail } from './sessions.js';
import { featuresPage, featuresAction } from './features.js';
import { homePage } from './home.js';
import { walkthroughsPage } from './walkthroughs.js';
import { pendingPage, pendingNote, pendingDraft, NOTE_MAX } from './pending.js';

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ======================================================================= the session
 *
 * COOKIE_NAME/COOKIE_PATH are used by BOTH the set and the clear: a logout that spells
 * either of them differently writes a second cookie instead of deleting the first, and
 * the browser then keeps sending the original — a logout that silently does nothing.
 */
const COOKIE_NAME = 'rd_dash';
const COOKIE_PATH = '/dashboard';
const SESSION_DAYS = 30;
const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;   // seconds, for Max-Age

function b64url(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function macOf(env, payload) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(env.DASHBOARD_HMAC_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload))));
}

/* The nonce is not a session id — nothing looks it up, because there is no session store.
 * It exists so two logins in the same millisecond do not mint the same cookie, and so the
 * signed payload is not guessable from the clock alone. */
async function mintCookie(env) {
  const rnd = new Uint8Array(8);
  crypto.getRandomValues(rnd);
  let nonce = '';
  for (let i = 0; i < rnd.length; i++) nonce += rnd[i].toString(16).padStart(2, '0');
  const payload = (Date.now() + SESSION_MAX_AGE * 1000) + '.' + nonce;
  const value = payload + '.' + await macOf(env, payload);
  return COOKIE_NAME + '=' + value + '; HttpOnly; Secure; SameSite=Lax; Path=' + COOKIE_PATH
    + '; Max-Age=' + SESSION_MAX_AGE;
}

function clearCookie() {
  return COOKIE_NAME + '=; HttpOnly; Secure; SameSite=Lax; Path=' + COOKIE_PATH + '; Max-Age=0';
}

function readCookie(request, name) {
  const raw = (request && request.headers && request.headers.get('Cookie')) || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

/* TWO independent reasons to reject, and both must stay. Verifying the MAC without
 * checking `expireAt` makes the cookie permanent — a correctly signed session from a
 * phone lost last year still opens the dashboard — and checking the expiry without the
 * MAC lets anyone type one. */
async function validSession(env, value) {
  const parts = String(value || '').split('.');
  if (parts.length !== 3) return false;
  const [expireAt, nonce, mac] = parts;
  if (!/^\d{1,15}$/.test(expireAt) || !/^[0-9a-f]{16}$/.test(nonce)) return false;
  if (!safeEqual(mac, await macOf(env, expireAt + '.' + nonce))) return false;
  return Number(expireAt) > Date.now();
}

async function authed(env, request) {
  const raw = readCookie(request, COOKIE_NAME);
  return raw ? validSession(env, raw) : false;
}

/* THE LOGIN PAGE CARRIES NO DASHBOARD CONTENT — not a count, not a nav bar. It is what an
 * unauthenticated request gets, so anything on it is public. 200 rather than 401 because
 * the owner meets this on a phone and a browser's own 401 chrome is not a form.
 *
 * The form posts to `/dashboard` itself with an `action` field rather than to a new route:
 * index.js routes exactly one dashboard path, and every other POST falls through into the
 * CORS-fronted ingest handler. A `/dashboard/login` route would have to be added there, to
 * the cookie Path, and to the CORS boundary's list of exceptions. */
/* `carry` (Pending page only) goes through the sign-in as hidden fields: where to land, and a
 * note whose session had run out, so what was typed on a phone is not lost. It is the sender's
 * own text handed back, escaped; `next` is compared to one word and never used as an address. */
function loginPage(msg, extra, status, carry) {
  const c = carry || {};
  const hidden = (name, v) => (v ? '<input type="hidden" name="' + name + '" value="' + esc(v) + '">' : '');
  // same-origin when carrying: under no-referrer this form would post `Origin: null` and lose the note.
  const headers = Object.assign({ 'X-Robots-Tag': 'noindex' }, carry ? { 'Referrer-Policy': 'same-origin' } : {}, extra || {});
  return html('<!doctype html><html><head>' + PAGE_HEAD
    + '<title>Sign in — Reactor Dynamics</title></head><body>'
    + '<h1>Reactor Dynamics — ops</h1>'
    + (msg ? '<p class="warn">' + esc(msg) + '</p>' : '')
    + '<form method="POST" action="/dashboard">'
    + '<input type="hidden" name="action" value="login">'
    + hidden('next', c.next) + hidden('about', c.about) + hidden('text', c.text)
    + '<p><input type="password" name="password" autocomplete="current-password" '
    + 'autofocus style="padding:8px;font-size:16px;width:260px;max-width:70vw"></p>'
    + '<p><button type="submit" style="padding:8px 18px;font-size:15px">Sign in</button></p>'
    + '</form></body></html>', status || 200, headers);
}

// bundles/<day>/<base36 ms>-<8 random chars>.json[.gz] — see index.js handleBundle.
function parseKey(key) {
  const parts = key.split('/');
  const day = parts[1] || '';
  const id = (parts[2] || '').replace(/\.json(\.gz)?$/, '');
  const ms = parseInt(id.split('-')[0], 36);
  // Match the Analytics Engine format the other two views print ("YYYY-MM-DD HH:MM:SS")
  // rather than raw ISO — milliseconds and a T are noise in a column someone scans.
  // This stays UTC: it is the wire format, and `etWithDow` converts it at RENDER (2026-08-12).
  // The `day` fallback is a bare date and the ET helpers pass it through unconverted — see
  // the DATE_ONLY note in render.js for why converting it would list a report a day early.
  const when = Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 19).replace('T', ' ') : day;
  return { day, id, when };
}

// Returns the server-stamped Origin alongside the parsed body so a caller never needs a
// second R2 request (a plain `.head()`) just to learn where a report came from.
async function fetchBundle(env, key) {
  const obj = await env.BUNDLES.get(key);
  if (!obj) return null;
  const text = key.endsWith('.gz')
    ? await new Response(obj.body.pipeThrough(new DecompressionStream('gzip'))).text()
    : await obj.text();
  /* The report's own words are text or nothing: anybody can post one, and an object in their place threw where it was printed. */
  const parsed = JSON.parse(text), bundle = parsed && typeof parsed === 'object' ? { ...parsed } : {};
  ['note', 'channel', 'build', 'release'].forEach((k) => { if (bundle[k] != null && typeof bundle[k] !== 'string') bundle[k] = ''; });
  return { bundle, origin: (obj.customMetadata && obj.customMetadata.origin) || '' };
}

const FIRST = 6;       // reports shown before the fold; more would push the charts out of reach on a phone
const REPORTS_CSS = `<style>
  .fbp { max-width:1500px; margin:0 auto; } .fbg { display:grid; grid-template-columns:1fr 1fr; gap:10px; align-items:start; }
  .fbx { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; } .fbx h3 { margin:4px 0 8px; }
  .fbx.slim svg.wide { display:none !important; } .fbx.slim svg.slim { display:block !important; max-width:620px; } .fbx th, .fbx td.num { overflow-wrap:normal; } .fbx td.num { white-space:nowrap; }
  .fbx table { display:block; overflow-x:auto; max-width:100%; }
  @media (max-width:1100px) { .fbg { grid-template-columns:1fr; } }
</style>`;
/* FEEDBACK IS THE ONE PAGE THAT SHOWS BOTH SITES (OWNER, 2027-01-01: "It should exclude results from the dev site except for feedback."). The reports of
 * both are listed, newest first, each with its site, whatever the other pages' switch says. `only` is this page's own filter; `release` and `preview` were
 * its words of 2026-12-28. Ratings and form use are numbers, not reports: one site, the filter's or the switch's. */
const ONLY_OLD = { release: 'public', preview: 'test' };
function readOnly(url) {
  const s = url.searchParams.get('only'), old = url.searchParams.get('site');
  return SITES.some((x) => x[0] === s) ? s : Object.prototype.hasOwnProperty.call(ONLY_OLD, old) ? ONLY_OLD[old] : '';
}
const onlyQs = (only) => (only ? '&amp;only=' + only : '');
function onlyBar(url, only, every) {
  const more = datesOf(url) + siteQs(readSite(url)), n = (k) => (every ? ' (' + (k ? every.filter((o) => o.site === k).length : every.length) + ')' : '');
  return '<div class="rng" role="group" aria-label="Site">' + [['', 'Both sites']].concat(SITES).map(([k, name]) => '<a class="pbtn' + (only === k ? ' on" aria-current="true' : '')
      + '" href="/dashboard?view=reports' + more + onlyQs(k) + '">' + name + n(k) + '</a>').join('') + '</div>'
    + '<p class="msite">' + (only ? 'Only reports from the ' + only + ' site are listed.' : 'Reports from the public site and from the test site are listed together. Each one says its site.') + '</p>';
}
async function reportList(env, url) {
  const today = etDay(Date.now()), t = env.CF_ANALYTICS_TOKEN, side = readSite(url), only = readOnly(url), counted = only || side;
  /* REPORTS EXPIRE AFTER 90 DAYS (the bucket's lifecycle rule, worker/README.md), the same span the simulator's rows are
   * kept: "All" is that, and an older day is a gap, never a zero. */
  const r = readRange(url, today), oldest = back(today, KEPT_DAYS - 1);
  /* THE LIST AND THE RATINGS FAIL APART: the bucket down still shows the ratings. */
  const listP = attempt(async () => {
    if (!env.BUNDLES) throw new Error('no bucket bound');
    // Keys sort newest-first as plain strings: the date segment dominates, and within a
    // day the base36-millisecond id segment is monotonic too.
    const out = [];
    let cursor;
    do {     // every page: the store lists OLDEST first, so one page of 1000 would hide the newest
      const l = await env.BUNDLES.list({ prefix: 'bundles/', limit: 1000, cursor, include: ['customMetadata'] });   // the stamped Origin, without opening a report
      l.objects.forEach((o) => out.push({ key: o.key, site: siteOf(o.customMetadata && o.customMetadata.origin) }));
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
    return out.sort((a, b) => (a.key < b.key ? 1 : -1));
  });
  const verP = attempt(async () => { if (!t) throw new Error('no CF_ANALYTICS_TOKEN secret is set'); return readVersions(t); });
  const useP = attempt(async () => { if (!t) throw new Error('no CF_ANALYTICS_TOKEN secret is set'); return feedbackSection(t, env, r.from, r.to, null, counted); });
  const list = await listP, every = list.v || [], keys = every.filter((o) => !only || o.site === only).map((o) => o.key);
  const unsaid = every.filter((o) => !o.site).length, versions = (await verP).v;
  const dayOf = (key) => { const ms = parseInt((String(key).split('/')[2] || '').split('-')[0], 36); return Number.isFinite(ms) ? etDay(ms) : ''; };
  const daysOf = keys.map(dayOf).filter(Boolean);
  const perDay = new Map();
  daysOf.forEach((day) => perDay.set(day, (perDay.get(day) || 0) + 1));
  const inRange = daysOf.filter((day) => day >= r.from && day <= r.to).length;
  const shown = keys.slice(0, 50);

  const rows = await Promise.all(shown.map(async (key) => {
    const { when } = parseKey(key);
    let note = '', plant = '', from = '', version = '';
    // Each report has its own time limit: one that never answers costs its own card.
    const got = await attempt(() => fetchBundle(env, key));
    if (got.err) note = '(This report could not be read: ' + got.err + ')';
    else {
      const fetched = got.v;
      const bundle = fetched && fetched.bundle;
      note = (bundle && bundle.note) || '';
      const manifest = bundle && bundle.bundle && bundle.bundle.manifest;
      plant = (manifest && manifest.plant_id) || '';
      from = siteOf(fetched && fetched.origin, bundle && bundle.channel);
      version = versionOf(bundle, from, reportMs(key), versions);
    }
    // The card CLAMPS the note in CSS, so the preview no longer has to be truncated to a
    // single line's worth here — 400 chars is a card's worth of reading, and anything past
    // it is a click away. The old 140 was sized for a table cell.
    const preview = note.length > 400 ? note.slice(0, 400) + '…' : note;
    return {
      title: shortDate(etDay(when), today) + ', ' + et(when).slice(11, 16),
      meta: [
        { k: 'Site', v: SITE_NAME[from] || 'not recorded' },
        { k: 'Version', v: version || 'not known' },
        { k: 'Plant', v: plant || '—', mono: true },
      ],
      body: preview || '(no note)',
      href: '?key=' + encodeURIComponent(key) + (onlyQs(only) + siteQs(side)).replace(/&amp;/g, '&'),
      hrefLabel: 'view report →',
    };
  }));

  const pick = onlyBar(url, only, list.err ? null : every);
  const use = await useP;
  /* A day within the 90 kept and with no report is a real zero; a day older than that is a gap. */
  const chart = trend(dayRange(r.from, r.to).map((day) => ({ day, partial: day === today, rel: null, v: [day < oldest ? null : perDay.get(day) || 0] })), ['Reports'],
    { dayText: (day) => shortDate(day, today), label: 'Reports per day', gapText: () => 'no longer kept', empty: 'Nothing to show for these dates. Reports are kept for ' + KEPT_DAYS + ' days.' });
  return html('<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + CHART_CSS + REPORTS_CSS
    + '<title>Feedback — Reactor Dynamics</title></head><body>' + nav('reports', url) + '<div class="fbp">'
    + '<h1>Feedback</h1>' + pick + (list.err ? failed('The reports', list) : '<p class="muted"><b>' + keys.length + '</b> report' + (keys.length === 1 ? '' : 's') + (only ? ' from the ' + only + ' site' : '') + ' in the last ' + KEPT_DAYS + ' days, newest first. Older ones are deleted. Times are Eastern. <a href="#ratings">Ratings and reports per day</a></p>'
      + '<p class="sub muted">“about” before a version: the report did not carry one, so it is the version that site had on that day.'
      + (only && unsaid ? ' ' + unsaid + ' older report' + (unsaid === 1 ? ' was' : 's were') + ' stored without the site, and ' + (unsaid === 1 ? 'is' : 'are') + ' listed only under “Both sites”.' : '') + '</p>')
    + (list.err ? '' : cards(rows.slice(0, FIRST)))
    + (rows.length > FIRST ? fold('The ' + (rows.length - FIRST) + ' before these' + (keys.length > rows.length ? ' (older ones are not listed)' : ''), cards(rows.slice(FIRST))) : '')
    + '<h2 id="ratings">Over time</h2>' + rangeBar('reports', r, today, { only })
    + '<div class="fbg"><section class="fbx slim"><h3>Reports per day' + (list.err ? '</h3>' + failed('Reports per day', list) : ': ' + inRange + ' in this range</h3>' + chart
      + (r.from < oldest && r.to >= oldest ? '<p class="sub muted">Reports are kept for ' + KEPT_DAYS + ' days, so days before ' + esc(shortDate(oldest, today)) + ' are blank, not zero.</p>' : '')) + '</section>'
    + '<section class="fbx">' + (use.err ? failed('Ratings and form use', use) : '<p class="msite">Ratings and form use count only the ' + counted + ' site.</p>' + use.v) + '</section></div></div>' + CHART_JS + '</body></html>');
}

async function reportDetail(env, key, url) {
  let fetched;
  try { fetched = await fetchBundle(env, key); }
  catch (e) { return html('failed to read report: ' + esc(e.message), 500); }
  if (!fetched) return html('not found', 404);
  const bundle = fetched.bundle;

  const b = bundle.bundle || {};
  const manifest = b.manifest || {};
  const events = Array.isArray(b.events) ? b.events : [];
  const commands = Array.isArray(b.commands) ? b.commands : [];
  const perf = b.performance || {};
  const { when, id } = parseKey(key);
  const from = siteOf(fetched.origin, bundle.channel), t = env.CF_ANALYTICS_TOKEN;
  const versions = bundle.release || !t ? null : (await attempt(() => readVersions(t))).v;
  const version = versionOf(bundle, from, reportMs(key), versions);

  const eventRows = events.slice(0, 200).map((e) =>
    '<tr><td class="mono muted">' + esc(e.t) + '</td><td>' + esc(e.type || e.kind || '')
    + '</td><td class="mono muted">' + esc(JSON.stringify(e)) + '</td></tr>'
  ).join('');
  const cmdRows = commands.slice(0, 200).map((c) =>
    '<tr><td class="mono muted">' + esc(c.t) + '</td><td>' + esc(c.action || c.cmd || '')
    + '</td><td>' + esc(c.blocked ? 'blocked' : (c.error || '')) + '</td></tr>'
  ).join('');

  const more = onlyQs(readOnly(url)) + siteQs(readSite(url)), backHref = '?view=reports' + more;
  const rawHref = '?key=' + encodeURIComponent(key) + '&amp;raw=1' + more;

  return html('<!doctype html><html><head>' + PAGE_HEAD
    + '<title>Report ' + esc(id) + '</title></head><body>' + nav('reports', url)
    + '<a class="backlink" href="' + backHref + '">&larr; all reports</a>'
    + '<h1>' + esc(etFull(when)) + ' — <span class="mono">' + esc(id) + '</span></h1>'
    + '<p>Site: <b>' + esc(SITE_NAME[from] || 'not recorded') + '</b> · Version: <b>' + esc(version || 'not known') + '</b></p>'
    + '<p class="muted">Channel: <span class="mono">' + esc(bundle.channel || '—')
    + '</span> · Build: <span class="mono">' + esc(bundle.build || '—')
    + '</span> · Origin: <span class="mono">' + esc(fetched.origin || '—') + '</span></p>'
    + '<section><h2>Note</h2><pre>' + esc(bundle.note || '(no note)') + '</pre></section>'
    + '<section><h2>Manifest</h2><pre>' + esc(JSON.stringify(manifest, null, 2)) + '</pre></section>'
    + '<section><h2>Events (' + events.length + ')</h2><table><tr><th>t</th><th>type</th><th>raw</th></tr>' + eventRows + '</table></section>'
    + '<section><h2>Commands (' + commands.length + ')</h2><table><tr><th>t</th><th>action</th><th>flag</th></tr>' + cmdRows + '</table></section>'
    + '<section><h2>Performance</h2><pre>' + esc(JSON.stringify(perf, null, 2)) + '</pre></section>'
    + '<p><a href="' + rawHref + '">raw json</a></p>'
    + '</body></html>');
}

// One charge against LOGIN_LIMITER for this attempt; false = over budget. No binding = no throttle.
async function loginAllowed(env, request) {
  if (!env.LOGIN_LIMITER) return true;
  const ip = (request.headers.get('CF-Connecting-IP')) || 'unknown';
  const { success } = await env.LOGIN_LIMITER.limit({ key: ip });
  return !!success;
}

export async function handleDashboard(env, url, request) {
  if (!env.DASHBOARD_PASSWORD || !env.DASHBOARD_HMAC_KEY) {
    return html('dashboard not configured — DASHBOARD_PASSWORD and DASHBOARD_HMAC_KEY '
      + 'are Worker secrets and at least one is unset', 503);
  }

  if (request && request.method === 'POST') {
    /* ONE read of the body, up front: a Request's body is a stream and reading it twice
     * throws. The action decides what happens; the features write is the fall-through. */
    const form = await request.formData();
    const action = String(form.get('action') || '');

    if (action === 'logout') return loginPage('Signed out.', { 'Set-Cookie': clearCookie() });

    /* ONLY OUR OWN PAGE'S TEXT IS CARRIED (critic, 2026-12-22). SameSite=Lax withholds the cookie
     * from another site's POST, so that POST arrives here looking like an expired session; carried,
     * its text would come back after sign-in as the owner's own words. */
    const ours = !!request.headers.get('Origin') && request.headers.get('Origin') === url.origin;
    const carry = String(form.get('next') || '') === 'pending' || action === 'note'
      ? {
        next: 'pending',
        about: ours ? String(form.get('about') || '').slice(0, 80) : '',
        text: ours ? String(form.get('text') || '').replace(/\r\n?/g, '\n').slice(0, NOTE_MAX) : '',
      } : null;

    if (action === 'login') {
      /* THE THROTTLE IS CHARGED BY EVERY ATTEMPT, AND BEFORE THE PASSWORD IS LOOKED AT
       * (dashboard review 2026-12-15, HIGH). It used to be charged only by a FAILURE, after
       * the comparison — so an IP over budget still had its next guess COMPARED, and a correct
       * one walked in: the 429 was a message, not a lock, and the guess rate was unlimited.
       * Now no password is compared while the IP is over budget.
       *
       * WHY "CHARGE EVERY ATTEMPT" and not "limit() first only after a recent failure": the
       * ratelimit binding has no peek, so remembering the failure needs state. A cookie flag is
       * the attacker's to drop; a KV flag is eventually consistent across colos (the reason the
       * binding was chosen over KV, wrangler.toml) and costs a write per guess. Charging every
       * attempt needs neither. The budget (5 per 60 s, wrangler.toml) is four sign-ins — the
       * owner's four devices inside one minute — plus one typo; the session cookie lasts, so a
       * sign-in is rare. The IP is the limiter KEY and is never written anywhere — same promise
       * index.js makes for the ingest endpoint, and privacy.html depends on it. */
      if (!await loginAllowed(env, request)) return loginPage('Too many attempts — wait a minute.', {}, 429, carry);
      if (safeEqual(String(form.get('password') || ''), env.DASHBOARD_PASSWORD)) {
        if (carry && carry.text) {
          const back = await pendingDraft(env, carry.about, carry.text, 'You are signed in again. Press Send to save this note.');
          back.headers.append('Set-Cookie', await mintCookie(env));
          return back;
        }
        return new Response(null, {
          status: 303,
          headers: {
            Location: '/dashboard' + (carry ? '?view=pending' : ''),
            'Set-Cookie': await mintCookie(env),
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
          },
        });
      }
      return loginPage('Wrong password.', {}, 401, carry);
    }

    if (action === 'note') {
      if (!await authed(env, request)) return loginPage(carry.text ? 'Session expired. Sign in and your note comes back, ready to send.' : 'Sign in first.', {}, 200, carry);
      return pendingNote(env, url, request, form);
    }

    /* The feature-flag write. It needs the SAME session as the reads —
     * before #764 it shared the read token, so any leaked URL could mutate the live sim.
     * Answered with a 303 so a refresh cannot resubmit the change. */
    if (!await authed(env, request)) return loginPage('Session expired — sign in again.');
    if (url.searchParams.get('view') !== 'features') return html('no such action', 404);
    return featuresAction(env, url, form);
  }

  const session = await authed(env, request);
  if (!session) return loginPage('', {}, 200, url.searchParams.get('view') === 'pending' ? { next: 'pending' } : null);

  const view = url.searchParams.get('view');
  if (view === 'pending') return pendingPage(env, url);
  if (view === 'analytics') return analyticsPage(env, url);
  if (view === 'health') return healthPage(env, url);
  if (view === 'usage') return usagePage(env, url);
  if (view === 'savannah') return savannahPage(env, url);
  if (view === 'walkthroughs') return walkthroughsPage(env, url);
  if (view === 'sessions') return sessionList(env, url);
  if (view === 'features') return featuresPage(env, url);
  if (view === 'session') return sessionDetail(env, url, url.searchParams.get('sid') || '');

  const key = url.searchParams.get('key');
  if (!key) return view === 'reports' ? reportList(env, url) : homePage(env, fetchBundle, url);

  if (url.searchParams.get('raw') === '1') {
    let fetched;
    try { fetched = await fetchBundle(env, key); }
    catch (e) { return html('failed to read: ' + esc(e.message), 500); }
    if (!fetched) return html('not found', 404);
    return new Response(JSON.stringify(fetched.bundle, null, 2), {
      // A report bundle is a player's own words and a recording of their session. It is
      // the last thing that should sit in a shared device's cache — same rule as html().
      headers: {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      },
    });
  }

  return reportDetail(env, key, url);
}
