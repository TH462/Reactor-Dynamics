/* Reactor Dynamics — per-session drill-down.
 *
 *   ?view=sessions            every visit, one card each, newest first (#797.4; rebuilt 2026-12-23)
 *   ?view=session&sid=<id>    one visit: what happened, in order
 *
 * THE LIST READS EVERY VISIT OF THE RANGE IN ONE QUERY (one row per visit), and sorts, filters and
 * pages here. So "Longest first" is the longest of the range, and a filter is over all of it; the old
 * page sorted and filtered inside the newest 100. The 50 visits on the page are then read in detail.
 *
 * This is the "what did they press and look at" view. Read the three limits below
 * before quoting anything off it — all three are properties of the data, not bugs,
 * and each one makes a different question unanswerable.
 *
 * 1. THE ROWS ARE SAMPLED. Analytics Engine drops rows under load and reports the
 *    weight of what survived in `_sample_interval`. Measured on the live dataset
 *    2026-08-10: `command` stored 42 raw rows against an estimated 64 — about a
 *    THIRD of the presses are simply not there. A session trace is therefore a
 *    sample of what happened, never the whole of it, and "they never pressed X" is
 *    not a conclusion this view can support. The complete record of one session does
 *    exist — but only for a session someone filed a bug report on, in the R2 bundle,
 *    which carries every command with its own timestamp.
 *
 * 2. THE WRITE TIME IS THE BATCH FLUSH; THE "At" COLUMN IS THE PRESS. `site/telemetry.js`
 *    batches events and flushes every BATCH_MS, so a batch's worth of activity lands on
 *    one identical write timestamp. Since 2026-08-10 each event also carries its own
 *    client stamp — `t_page` (seconds since page load, on the wire since the first
 *    release and discarded until then) and `t_session` — so rows are ordered by the
 *    batch first and the client stamp within it. Two consequences worth knowing:
 *    `t_page` RESETS ON RELOAD while the session id survives one, so a drop in it is a
 *    positive detection of a reload and this view draws a band there rather than
 *    smoothing it away; and rows written by a client older than the release that added
 *    `t_session` read -1, shown as "—" rather than as second zero.
 *
 * 3. A VISIT IS A TAB, NOT A SITTING. The id lives in sessionStorage, so a tab left
 *    open spans everything that happens in it — the live data has one session running
 *    from 14:02 to 00:36 the next day. And `session_end` needs the page to go away
 *    cleanly enough for sendBeacon: 2 of the 4 sessions with events have no end row,
 *    so duration and last-panel are missing for half of them rather than zero.
 *
 * 4. -1 IS "NOT REPORTED", NEVER A ZERO. Every column added 2026-08-10 writes -1 when
 *    the client had no opinion, and for `blocked` that is the difference between "the
 *    plant let it through" and "this client predates the column". A query that forgets
 *    `>= 0` reads a whole release as a plant that never refused anything.
 */

import { esc, html, PAGE_HEAD, nav, siteBar, siteQs, readSite, et, etWithDow, dur, etDay } from './render.js';
import { channelSql, CHANNEL_OF, SITE_NAME } from './report_site.js';
import { readRange, rangeBar, rangeFields, rangeParams, attempt, failed, shortDate, keptNote } from './range.js';
import { windowClause } from './returning.js';
import { SIM_ROWS, botFilter, botNote } from './filters.js';
import { sql, DATASET, COLUMNS_SINCE, COLUMNS_SINCE_TS } from './cfapi.js';
import { trend, rankBars, fold, CHART_CSS, CHART_JS } from './charts.js';
import { dayRange } from './stats.js';
import { GUIDED_STARTS, OPENER_BEATS, failureName } from './usage.js';
import { isShip, isShipStart, shipStart, shipFailure } from './ship_names.js';
import { cameWith, jumps, USED, REAL_TRIP, CLOCK_COLUMNS, clockSpan } from './states.js';
import { controlName, panelName, startName, modeName, saveName } from './controls.js';
import { walkthroughName, LESSONS } from './names.js';

const num = (v) => (v == null || v === '' ? 0 : Number(v));

// -1 is the receiver's "not reported" sentinel (worker/src/index.js). Anything that
// renders or sums a new column has to route through here, or a client too old to have
// an opinion is silently counted as a real zero.
const reported = (v) => Number(v) >= 0;

/* A row written BEFORE the columns existed has a short doubles array, which reads back
 * as 0 — not -1, and not null. So the sentinel cannot see it, and every historical
 * event would render "0:00", claiming the whole session happened in its first second.
 * The row's own write time is the only thing that separates the two, so anything that
 * renders or sums a new column asks this first. Both guards are needed; neither is a
 * substitute for the other. See cfapi.js for the measurement and the expiry date.
 */
const hasColumns = (r) => String(r.timestamp || '') >= COLUMNS_SINCE_TS;

// Seconds between two Analytics Engine timestamps ("YYYY-MM-DD HH:MM:SS", always UTC).
// Normalised to explicit ISO-Z rather than trusted to Date's space-separator handling,
// which is implementation-defined and treats the string as LOCAL time in V8.
function spanSecs(a, b) {
  const t = (s) => Date.parse(String(s || '').trim().replace(' ', 'T') + 'Z');
  const d = (t(b) - t(a)) / 1000;
  return isFinite(d) && d > 0 ? d : 0;
}
const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');

// What each event's payload MEANS — the column map is positional (see index.js), so
// the same slot is a panel on one row and an action on the next.
function detailOf(r) {
  const key = r.key || '';
  const refused = hasColumns(r) && reported(r.blocked) && num(r.blocked) === 1
    ? ' · REFUSED' + (r.code ? ' (' + r.code + ')' : '')
    : '';
  switch (r.event) {
    case 'command': return key + refused;
    case 'panel_open': return key;
    case 'panel_close': return key + ' · ' + num(r.secs) + ' s on screen';
    case 'session_start': return 'started in ' + (key || '(unknown)');
    case 'session_end': return 'last panel ' + (key || '(none)') + ' · ' + num(r.secs) + ' s';
    case 'milestone': return key + ' · sim ' + num(r.sim) + ' s';
    case 'plant_mode': return 'Mode ' + num(r.mode) + ' · sim ' + num(r.sim) + ' s';
    default: return key;
  }
}

/* ------------------------------------------------------------------------------ words */
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plural = (n, one, many) => n.toLocaleString('en-US') + ' ' + (n === 1 ? one : many || one + 's');
const sub = (s) => '<p class="sub">' + s + '</p>';
/* "Dec 18, 3:40 PM", Eastern. */
export function whenText(ts, today) {
  const e = et(ts), h = Number(e.slice(11, 13));
  return shortDate(e.slice(0, 10), today) + ', ' + ((h % 12) || 12) + e.slice(13, 16) + (h < 12 ? ' AM' : ' PM');
}
const scenarioName = (id) => (own(GUIDED_STARTS, id) ? GUIDED_STARTS[id].title : id);
const lessonName = (id) => (own(LESSONS, id) ? LESSONS[id] : id);
const short = (r) => String(r || '').replace(/^Alpha /, '');
const DEVICES = { mobile: 'Phone', tablet: 'Tablet', desktop: 'Computer', unknown: 'Unknown device' };
const CAME = { direct: 'No link recorded', internal: 'From a page of this site', external: 'From another website', unknown: 'Not reported' };
let regions = null;
function countryName(c) {
  if (!c) return 'Country unknown';
  if (c === 'T1') return 'Tor network';
  try { regions = regions || new Intl.DisplayNames(['en'], { type: 'region' }); return regions.of(c) || c; } catch (e) { return c; }
}

/* ------------------------------------------------------------------------------ the list */
const CAP = 20000, PAGE = 50;
const SORTS = { start_desc: 'Newest first', start_asc: 'Oldest first', dur_desc: 'Longest first', dur_asc: 'Shortest first' };
const DID = { walkthrough: 'Started a walkthrough', scenario: 'Started a scenario', lesson: 'Started a lesson', free: 'Free play only', none: 'No press recorded' };

/* The NS Savannah's rows have 'nss:' in front (ship_names.js). A scram is a scram on either plant; a failure is named from its own plant's list. */
const keyOf = (r) => (r.event === 'milestone' ? String(r.key || '').replace(/^nss:/, '') : String(r.key || ''));
const failureOf = (key) => (isShip(key) ? shipFailure(key.split(':')[1] || '') : failureName(key.split(':')[0]));

/* What kind of visit it was, from its own counts. A visit can be in more than one of the first three. */
export function kindsOf(v) {
  const k = [];
  if (v.w) k.push('walkthrough');
  if (v.g) k.push('scenario');
  if (v.m) k.push('lesson');
  return k.length ? k : [v.c ? 'free' : 'none'];
}

/* Every visit of the range once. The strings are in the GROUP BY because this SQL has no any(); a visit
 * whose version or country changed comes back as two rows and is put together here.
 *
 * ITS LENGTH IS A FLOOR, from the first simulator event to the last, and the larger of two independent floors.
 * The write span misses everything inside one batch; the client's clock (double6, t_session, which survives a
 * reload, unlike double5) misses what a lost row carried. That clock can have started before the first row here. Neither can overstate how long the tab was open; neither is time spent playing. */
export async function readVisits(t, where) {
  const rows = await sql(t, `SELECT blob4 AS session, blob3 AS release, blob13 AS device, blob11 AS country, blob10 AS ref,
      min(timestamp) AS first_seen, max(timestamp) AS last_seen, ${CLOCK_COLUMNS},
      sum(if(${USED.walkthrough}, 1, 0)) AS w, sum(if(${USED.scenario}, 1, 0)) AS g, sum(if(${USED.lesson}, 1, 0)) AS m,
      sum(if(blob1 = 'command', 1, 0)) AS c, sum(if(${REAL_TRIP}, 1, 0)) AS trip
    FROM ${DATASET} WHERE ${where} AND timestamp >= ${COLUMNS_SINCE} GROUP BY session, release, device, country, ref ORDER BY first_seen DESC LIMIT ${CAP}`);
  const by = new Map();
  rows.forEach((r) => {
    const s = String(r.session), v = by.get(s);
    const n = { session: s, release: String(r.release || ''), device: String(r.device || 'unknown'), country: String(r.country || ''), ref: String(r.ref || 'unknown'),
      first_seen: String(r.first_seen), last_seen: String(r.last_seen), t0: num(r.t_first), t: num(r.t_last), w: num(r.w), g: num(r.g), m: num(r.m), c: num(r.c), trip: num(r.trip) };
    if (!v) { by.set(s, n); return; }
    ['w', 'g', 'm', 'c', 'trip'].forEach((k) => { v[k] += n[k]; });
    v.t = Math.max(v.t, n.t); v.t0 = Math.min(v.t0, n.t0);
    if (n.last_seen > v.last_seen) v.last_seen = n.last_seen;
    if (n.first_seen < v.first_seen) ['first_seen', 'release', 'device', 'country', 'ref'].forEach((k) => { v[k] = n[k]; });
  });
  const list = [...by.values()];
  list.forEach((v) => { v.secs = Math.max(spanSecs(v.first_seen, v.last_seen), clockSpan(v.t0, v.t)); v.kinds = kindsOf(v); v.day = etDay(Date.parse(v.first_seen.replace(' ', 'T') + 'Z')); });
  return { list, capped: rows.length >= CAP };
}

/* The filters, off the address. The countries and versions offered are those of the range. */
export function readFilters(url) {
  const q = (k) => String(url.searchParams.get(k) || '').trim();
  const pick = (k, set) => (own(set, q(k)) ? q(k) : '');
  const country = q('country').toUpperCase();
  return { sort: pick('sort', SORTS) || 'start_desc', did: pick('did', DID), device: pick('device', DEVICES), ref: pick('ref', CAME),
    country: country === 'UNKNOWN' || /^[A-Z][A-Z0-9]$/.test(country) ? country : '', scram: /^(yes|no)$/.test(q('scram')) ? q('scram') : '',
    v: /^[\w.-]{1,24}$/.test(q('v')) ? q('v') : '' };
}
export function applyFilters(list, f) {
  const out = list.filter((v) => (!f.did || v.kinds.indexOf(f.did) >= 0) && (!f.device || v.device === f.device) && (!f.ref || v.ref === f.ref)
    && (!f.country || (v.country || 'UNKNOWN') === f.country) && (!f.scram || (f.scram === 'yes') === (v.trip > 0)) && (!f.v || short(v.release) === f.v));
  const by = { start_desc: (a, b) => (a.first_seen < b.first_seen ? 1 : -1), start_asc: (a, b) => (a.first_seen < b.first_seen ? -1 : 1),
    dur_desc: (a, b) => b.secs - a.secs, dur_asc: (a, b) => a.secs - b.secs };
  return out.sort(by[f.sort]);
}

/* The details of the visits on the page: one row per visit, event and key. The ids come out of our own
 * query and are checked for shape again, because this SQL has no parameter binding. */
const ID = /^[a-z0-9]{1,16}-[a-z0-9]{1,16}$/i;
async function readDid(t, where, ids) {
  const ok = ids.filter((s) => ID.test(s));
  if (!ok.length) return new Map();
  const rows = await sql(t, `SELECT blob4 AS session, blob1 AS event, blob5 AS key, count() AS raw, min(double6) AS t0, max(double6) AS t1,
      min(timestamp) AS a, max(timestamp) AS b, max(double10) AS steps
    FROM ${DATASET} WHERE ${where} AND timestamp >= ${COLUMNS_SINCE} AND blob4 IN (${ok.map((s) => "'" + s + "'").join(', ')})
    GROUP BY session, event, key LIMIT ${CAP}`);
  const by = new Map();
  rows.forEach((r) => { const s = String(r.session); if (!by.has(s)) by.set(s, []); by.get(s).push({ ...r, key: keyOf(r) }); });
  return by;
}

/* What a visit did, in plain words. rows: [{ event, key, raw, a, b, t0, t1, steps }], one per event and key.
 * -> { did: [text], pressed, end: text, damaged }. A step is "got past" when it, or a later one, was checked
 * off: a single check-off can be lost to sampling, the furthest one seen is still a floor. */
export function tell(rows) {
  const at = (r) => [String(r.a), num(r.t0)], before = (x, y) => (x[0] === y[0] ? x[1] - y[1] : x[0] < y[0] ? -1 : 1);
  const of = (ev) => rows.filter((r) => r.event === ev), last = (r) => [String(r.b), num(r.t1)];
  const parts = [];
  /* A lesson's side branches (help, a wrong answer, an early trip) stand among or after its parts, so they are not how far it got. */
  const side = (id, i) => /^ox_|_help|_wrong/.test((own(OPENER_BEATS, id) ? OPENER_BEATS[id] : [])[i] || '');
  const far = (ev, id) => of(ev).filter((r) => r.key.split(':')[0] === id && !(ev === 'opener_beat' && side(id, num(r.key.split(':')[1])))).reduce((m, r) => Math.max(m, num(r.key.split(':')[1]) + 1), 0);
  const has = (ev, key) => rows.some((r) => r.event === ev && r.key === key);
  /* Each walkthrough, scenario or lesson once, off ANY of its rows: its start row can be lost to sampling. */
  const each = (evs) => {
    const by = new Map();
    rows.filter((r) => evs.indexOf(r.event) >= 0).forEach((r) => {
      const id = r.key.split(':')[0], o = by.get(id);
      if (!o) by.set(id, { id, at: at(r), all: num(r.steps) });
      else { if (before(at(r), o.at) < 0) o.at = at(r); o.all = Math.max(o.all, num(r.steps)); }
    });
    return [...by.values()];
  };
  each(['walkthrough_start', 'walkthrough_step']).forEach((r) => {
    const n = far('walkthrough_step', r.id), all = r.all, whole = has('walkthrough_end', r.id + ':complete');
    parts.push({ at: r.at, text: 'Walkthrough “' + walkthroughName(r.id) + '”: ' + (whole ? 'finished it' + (all > 0 ? ', all ' + all + ' steps' : '')
      : n ? 'got past step ' + n + (all > 0 ? ' of ' + all : '') : 'did not get past step 1' + (all > 0 ? ' of ' + all : '')) });
  });
  const guided = each(['guided_start', 'guided_row']);
  guided.forEach((r) => {
    const n = far('guided_row', r.id);
    parts.push({ at: r.at, text: 'Scenario “' + scenarioName(r.id) + '”: ' + (has('guided_complete', r.id) ? 'finished it' : n ? 'reached row ' + n + (r.all > 0 ? ' of ' + r.all : '') : 'no row checked') });
  });
  /* Before 1.11.0 a scenario sent only the press of its start button; its name is the scenario that was loaded last before that. */
  const go = of('command').find((r) => r.key === 'begin_start_script');
  if (go && !guided.length) {
    const was = of('session_start').filter((r) => own(GUIDED_STARTS, r.key) && before(at(r), last(go)) <= 0).sort((x, y) => before(at(y), at(x)))[0];
    parts.push({ at: at(go), text: (was ? 'Scenario “' + scenarioName(was.key) + '”' : 'A scenario') + ': started it. How far they got was not recorded' });
  }
  each(['mission_start', 'opener_beat']).forEach((r) => {
    const n = far('opener_beat', r.id);
    parts.push({ at: r.at, text: 'Lesson “' + lessonName(r.id) + '”: ' + (has('mission_complete', r.id) ? 'finished it' : n ? 'reached part ' + n : 'did not finish it') });
  });
  const aboard = rows.filter((r) => isShip(r.key) || (r.event === 'session_start' && isShipStart(r.key))).sort((x, y) => before(at(x), at(y)))[0];
  if (aboard) parts.push({ at: at(aboard), text: 'Opened the NS Savannah' });
  const f = of('failure_inject'), bare = of('command').find((r) => /^(nss:)?inject_failure$/.test(r.key) || r.key === 'set_instrument_failure');
  if (f.length) parts.push({ at: at(f.slice().sort((x, y) => before(at(x), at(y)))[0]), text: 'Injected ' + f.slice(0, 2).map((r) => failureOf(r.key)).join(' and ') + (f.length > 2 ? ' and ' + plural(f.length - 2, 'more', 'more') : '') });
  else if (bare) parts.push({ at: at(bare), text: 'Injected a failure. Which one was not recorded' });
  parts.sort((x, y) => before(x.at, y.at));
  /* The speed bar, the hand-back of a held rod button and the housekeeping of a walkthrough are not "what they pressed". */
  const presses = of('command').filter((r) => NOT_PLANT.indexOf(r.key) < 0), n = presses.reduce((a, r) => a + num(r.raw), 0);
  const most = presses.slice().sort((x, y) => num(y.raw) - num(x.raw)).slice(0, 3).map((r) => controlName(r.key));
  const pressed = n ? plural(n, 'press', 'presses') + ', most on: ' + most.join('; ') : '';
  const did = parts.map((x) => x.text);
  if (!did.length) did.push(n ? 'Free play' : of('command').length ? 'Free play, changed nothing on the plant' : 'No press recorded');
  /* session_end is sent when the page goes away, a reload included, so it is the end only when nothing came after it. */
  const lastOf = (list) => list.reduce((a, r) => (!a || before(last(a), last(r)) < 0 ? r : a), null);
  const end = lastOf(of('session_end')), any = lastOf(rows.filter((r) => r.event !== 'session_end')), press = lastOf(presses);
  const closed = end && (!any || String(end.b) >= String(any.b));
  const how = closed ? 'Closed or left the page' : 'Not recorded';
  return { did, pressed, damaged: has('milestone', 'core_damage'), tripped: has('milestone', 'scram'), end: how + (press ? '. Last control: ' + controlName(press.key) : ''), closed: !!closed };
}
const NOT_PLANT = ['set_speed', 'rod_stop', 'start_checklist', 'stop_checklist', 'checklist_check', 'instructor_continue', 'instructor_interact', 'begin_start_script',
  'stop_scenario', 'rewind', 'rewind_to_step', 'acknowledge_alarm', 'acknowledge_all_alarms', 'set_attention_stops', 'inject_failure', 'clear_failure', 'plot_1m_point', 'plot_1m_clear'];

const STYLE = `<style>
  .vs { max-width:1680px; margin:0 auto; font-size:15px; } .vs h1 { font-size:22px; } .vs h2 { font-size:16px; color:#d7e0e8; text-transform:none; margin:0 0 8px; }
  .vs .sub { color:#8fa2b3; font-size:13px; } .vs p { margin:6px 0; }
  .vs .box, .vc { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; }
  .vt { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr)); gap:10px; margin:10px 0; align-items:start; }
  .vl { display:grid; grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr)); gap:10px; margin:10px 0; }
  a.vc { display:block; color:inherit; text-decoration:none; } a.vc:hover, a.vc:focus-visible { border-color:#3987e5; }
  .vc .h { display:flex; justify-content:space-between; gap:10px; font-size:16px; } .vc .h b { color:#7cc4e8; } .vc .h span { white-space:nowrap; }
  .vc p { margin:5px 0 0; } .chip { display:inline-block; border:1px solid #3a4757; border-radius:12px; padding:2px 10px; margin:2px 4px 2px 0; font-size:13px; color:#d7e0e8; }
  .chip.bad { border-color:#fbb315; color:#fbb315; }
  .ff { display:flex; flex-wrap:wrap; gap:10px 16px; align-items:end; } .ff label { display:block; font-size:13px; color:#8fa2b3; } .ff select { display:block; margin-top:3px; font-size:16px; max-width:100%; }
  .tl { list-style:none; margin:10px 0; padding:0; } .tl li { display:grid; grid-template-columns:62px 1fr; gap:14px; }
  .tl time { text-align:right; color:#8fa2b3; font-variant-numeric:tabular-nums; padding:6px 0; }
  .tl div { border-left:2px solid #26374a; padding:6px 0 6px 16px; position:relative; min-width:0; overflow-wrap:anywhere; }
  .tl div::before { content:""; position:absolute; left:-6px; top:12px; width:10px; height:10px; border-radius:50%; background:#3987e5; }
  .tl .q div { color:#8fa2b3; font-size:13px; } .tl .q div::before { display:none; } .tl .q div { border-left-style:dashed; }
  .tl .p div::before { background:#111823; border:2px solid #3987e5; width:6px; height:6px; } .tl .bad div::before { background:#fbb315; }
  .raw { overflow-x:auto; } .kd summary { cursor:pointer; font-size:16px; font-weight:600; } .kd[open] summary { margin-bottom:8px; }
</style>`;
const shell = (title, menu, body, status) => html('<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + CHART_CSS + STYLE
  + '<title>' + title + ' — Reactor Dynamics</title></head><body>' + menu + '<div class="vs">' + body + '</div>' + CHART_JS + '</body></html>', status);

export async function sessionList(env, url) {
  const t = env.CF_ANALYTICS_TOKEN, today = etDay(Date.now()), range = readRange(url, today), f = readFilters(url);
  const page = (body) => shell('Visits one by one', nav('sessions', range), '<h1>Visits one by one</h1>' + body);
  if (!t) return page('<p class="warn">The visits cannot be read: no <span class="mono">CF_ANALYTICS_TOKEN</span> secret is set.</p>');

  /* `blob2 <> 'dev'` throughout this file (OWNER RULING, 2026-09-20): these pages claim to show what players
   * do, and the dev channel is a local checkout, i.e. an agent's headless run, never a real visitor. */
  const since = windowClause(range.from, range.to);
  const botRead = await attempt(() => botFilter(t, since, range.site)), bots = botRead.v || { where: '', err: botRead.err };
  const where = `${channelSql(range.site)} AND ${since}${SIM_ROWS}${bots.where}`;
  const all = await attempt(() => readVisits(t, where));

  /* EVERY LINK AND EVERY FORM FIELD IS BUILT FROM THIS, so no click drops a choice it did not change. */
  const keep = { sort: f.sort === 'start_desc' ? '' : f.sort, did: f.did, device: f.device, ref: f.ref, country: f.country, scram: f.scram, v: f.v };
  const link = (view, change) => {
    const p = new URLSearchParams([['view', view]].concat(rangeParams(range)));
    Object.entries({ ...keep, ...change }).forEach(([k, v]) => { if (v) p.set(k, String(v)); });
    return esc('?' + p.toString());
  };
  /* Another site has other versions, so the version is the one choice the switch drops. */
  const bar = siteBar('sessions', range.site, range.dates + Object.keys(keep).filter((k) => k !== 'v' && keep[k]).map((k) => '&amp;' + k + '=' + encodeURIComponent(keep[k])).join(''),
    { mixed: 'Visits to the public site and to the test site are listed together here.' }) + rangeBar('sessions', range, today, keep) + keptNote(range, today) + botNote(bots, esc);
  if (all.err) return page(bar + failed('The visits', all));

  const list = applyFilters(all.v.list, f), pages = Math.max(1, Math.ceil(list.length / PAGE));
  const at = Math.min(pages, Math.max(1, Math.floor(num(url.searchParams.get('page'))) || 1)), shown = list.slice((at - 1) * PAGE, at * PAGE);
  const det = await attempt(() => readDid(t, where, shown.map((v) => v.session)));

  const names = { sort: (v) => SORTS[v], did: (v) => DID[v], device: (v) => DEVICES[v], ref: (v) => CAME[v], country: (v) => countryName(v === 'UNKNOWN' ? '' : v),
    scram: (v) => (v === 'yes' ? 'The reactor tripped' : 'No reactor trip'), v: (v) => 'Version ' + v };
  const active = Object.keys(keep).filter((k) => keep[k]);
  const chips = active.length ? '<p>Showing only: ' + active.map((k) => '<a class="chip" href="' + link('sessions', { [k]: '' }) + '" aria-label="Remove: ' + esc(names[k](keep[k])) + '">' + esc(names[k](keep[k])) + ' ✕</a>').join('')
    + ' <a href="' + link('sessions', { sort: '', did: '', device: '', ref: '', country: '', scram: '', v: '' }) + '">Clear all</a></p>' : '';
  const tally = (key) => { const m = new Map(); all.v.list.forEach((v) => { const k = key(v); m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
  const select = (name, label, opts, any) => {
    const cur = f[name] || '', o = opts.some((x) => x[0] === cur) || !cur ? opts : [[cur, names[name](cur)]].concat(opts);
    return '<label>' + label + '<select name="' + name + '">' + (any ? '<option value="">' + any + '</option>' : '')
      + o.map(([v, text]) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(text) + '</option>').join('') + '</select></label>';
  };
  const form = '<details class="fold"><summary>Filter and sort</summary><form class="ff" method="get" action="/dashboard"><input type="hidden" name="view" value="sessions">' + rangeFields(range)
    + select('sort', 'Order', Object.entries(SORTS)) + select('did', 'What they did', Object.entries(DID), 'Anything')
    + select('country', 'Country', tally((v) => v.country).map(([c, n]) => [c || 'UNKNOWN', countryName(c) + ' (' + n + ')']), 'All')
    + select('device', 'Device', Object.entries(DEVICES), 'All') + select('ref', 'How they came', Object.entries(CAME), 'Any way')
    + select('scram', 'Reactor trip', [['yes', 'Yes'], ['no', 'No']], 'Either') + select('v', 'Version', tally((v) => short(v.release)).filter((x) => x[0]).map(([v, n]) => [v, v + ' (' + n + ')']), 'All')
    + '<button type="submit">Show</button></form></details>';

  const perDay = new Map(), seen = new Set(all.v.list.map((v) => v.day));
  list.forEach((v) => perDay.set(v.day, (perDay.get(v.day) || 0) + 1));
  /* A day with no visit at all is a day without data, not a zero; a day whose visits the filter left out is a zero. */
  const days = dayRange(range.from, range.to).map((day) => ({ day, partial: day === today, v: [seen.has(day) ? perDay.get(day) || 0 : null] }));
  const kinds = Object.keys(DID).map((k) => ({ name: DID[k], n: list.filter((v) => v.kinds.indexOf(k) >= 0).length }));

  const card = (v) => {
    const d = det.v ? tell(det.v.get(v.session) || []) : null;
    const line = d ? d.did.slice(0, 3).map((x) => '<p>' + esc(x) + '</p>').join('') + (d.did.length > 3 ? '<p>and ' + (d.did.length - 3) + ' more</p>' : '') + (d.pressed ? sub(esc(d.pressed)) : '')
      : '<p>' + esc(v.kinds.map((k) => DID[k]).join(', ')) + '</p>';
    return '<a class="vc" href="' + link('session', { sid: v.session, page: at > 1 ? at : '' }) + '"><div class="h"><b>' + esc(whenText(v.first_seen, today)) + '</b><span>' + (v.secs ? esc(dur(v.secs)) : 'no length') + '</span></div>'
      + sub(esc(countryName(v.country) + ' · ' + (DEVICES[v.device] || v.device) + (v.release ? ' · ' + short(v.release) : ''))) + line
      + (v.trip || (d && d.damaged) ? '<p>' + (v.trip ? '<span class="chip bad">Reactor tripped</span>' : '') + (d && d.damaged ? '<span class="chip bad">Core damaged</span>' : '') + '</p>' : '')
      + (d ? sub('How it ended: ' + esc(d.end) + '.') : '') + '</a>';
  };
  const turn = pages < 2 ? '' : '<p>' + (at > 1 ? '<a class="pbtn" href="' + link('sessions', { page: at > 2 ? at - 1 : '' }) + '">← Before</a> ' : '')
    + 'Page ' + at + ' of ' + pages + (at < pages ? ' <a class="pbtn" href="' + link('sessions', { page: at + 1 }) + '">Next →</a>' : '') + '</p>';
  const longest = list.reduce((m, v) => Math.max(m, v.secs), 0);

  return page(bar + chips + form
    + (all.v.capped ? '<p class="warn">Too many visits to read at once: the oldest are missing. Pick a shorter range.</p>' : '')
    + (list.length ? '<div class="vt"><div class="box"><h2>Visits per day</h2>' + trend(days, ['Visits'], { dayText: (d) => shortDate(d, today), label: 'Visits per day' }) + '</div>'
      + '<details class="box kd" open><summary>What they did</summary>' + rankBars(kinds.map((k) => ({ ...k, note: k.n.toLocaleString('en-US') + ' (' + Math.round((100 * k.n) / list.length) + ' %)' })), { max: list.length })
      + sub('% of the ' + plural(list.length, 'visit') + ' counted here. A visit that did two of the first three is in both.') + '</details></div><script>if(innerWidth<=720)document.querySelector(".kd").open=false</script>' : '')
    + (det.err ? failed('What each visit did', det) : '')
    + '<p><b>' + (list.length ? plural(list.length, 'visit') : 'No visits') + '</b> in ' + esc(range.label) + (active.some((k) => k !== 'sort') ? ' with these filters' : '')
    + (pages > 1 ? '. Shown here: ' + ((at - 1) * PAGE + 1) + ' to ' + Math.min(list.length, at * PAGE) : '') + '. Times are <b>Eastern</b>. Tap a visit to see what happened in it.</p>'
    + '<div class="vl">' + shown.map(card).join('') + '</div>' + turn
    + fold('How to read these', sub('A visit is one browser tab, not a person and not a sitting: a tab left open spans hours'
      + (longest >= 3600 ? '. The longest here is ' + esc(dur(longest)) : '') + '. The length is from the first event in the simulator to the last one, within the chosen dates, so it is a low count, and it is time the tab was open, not time spent playing. '
      + '“No length” means that everything arrived at once.')
      + sub('The data store drops a small share of the rows, so a press or a step can be missing: “no press recorded” is not proof that nothing was pressed. Quick repeats of one control count as one press. '
      + '“How it ended: not recorded” means that the browser did not report the page closing, which is common on phones.')
      + sub('Only the simulator is here. Bots, copies on a developer’s own computer and visits that only saw the website are left out. The rows are kept for three months.')));
}

/* ------------------------------------------------------------------------------ one visit */
const GAP_S = 120;      // a silence longer than this is drawn
const RUN_S = 60;       // presses closer together than this are one entry

/* One event in plain words, or '' for one that is not worth a line. A press is grouped by story(). */
function sayEvent(r) {
  const p = String(r.key || '').split(':'), n = num(p[1]) + 1, q = (s) => '“' + s + '”';
  switch (r.event) {
    case 'session_start': return 'Started: ' + (own(GUIDED_STARTS, r.key) ? 'scenario ' + q(scenarioName(r.key)) : isShipStart(r.key) ? 'NS Savannah, ' + shipStart(r.key).toLowerCase() : startName(r.key));
    case 'session_end': return 'Closed, reloaded or left the page' + (r.key && r.key !== 'none' ? ', last on the ' + panelName(r.key) + ' tab' : '');
    case 'panel_open': return 'Opened the ' + panelName(r.key) + ' tab';
    case 'milestone': if (r.came) return (r.came === 'rewind' ? 'Rewound to: ' : 'Loaded: ') + ({ scram: 'a plant that had already tripped', core_damage: 'a plant with a damaged core', on_grid: 'the generator on the grid' }[r.key] || r.key);
      return r.key === 'scram' ? 'The reactor tripped' : r.key === 'core_damage' ? 'The core was damaged' : r.key === 'on_grid' ? 'Connected the generator to the grid' : r.key;
    case 'plant_mode': return (r.came === 'rewind' ? 'Rewound to: ' : r.came ? 'Loaded: ' : 'The plant went into ') + modeName(num(r.mode));
    case 'walkthrough_start': return 'Started the walkthrough ' + q(walkthroughName(r.key));
    case 'walkthrough_step': return walkthroughName(p[0]) + ': step ' + n + ' checked off' + (num(r.secs) ? ' after ' + dur(num(r.secs)) : '');
    case 'walkthrough_rewind': return walkthroughName(p[0]) + ': rewound from step ' + n;
    case 'walkthrough_end': return walkthroughName(p[0]) + ': ' + ({ complete: 'finished', stopped: 'closed before the end', switched: 'left for another one', left: 'still open when they left' }[p[1]] || p[1] || 'ended');
    case 'guided_start': return 'Started the scenario ' + q(scenarioName(r.key));
    case 'guided_row': return 'Row ' + n + ' checked: ' + ((own(GUIDED_STARTS, p[0]) && GUIDED_STARTS[p[0]].rows[n - 1]) || scenarioName(p[0]));
    case 'guided_complete': return 'Finished the scenario ' + q(scenarioName(r.key));
    case 'mission_start': return 'Started the lesson ' + q(lessonName(r.key));
    case 'mission_complete': return 'Finished the lesson ' + q(lessonName(r.key));
    case 'mission_abandon': return 'Ended the lesson ' + q(lessonName(r.key)) + ' early';
    case 'opener_beat': return 'Lesson: part ' + n;
    case 'failure_inject': return 'Injected a failure: ' + failureOf(String(r.key || ''));
    case 'save_use': return saveName(p[0]);
    case 'feedback_open': return 'Opened the feedback form';
    case 'feedback_send': return p[1] === 'true' ? 'Sent feedback' : 'Tried to send feedback; it did not arrive';
    case 'feedback_close': return p[0] === 'true' ? '' : 'Closed the feedback form without sending';
    case 'feedback_nudge': return p[0] === 'shown' ? 'Was asked for feedback' : '';
    case 'rating': return 'Rated ' + (p[1] === 'walkthrough' ? walkthroughName(p[0]) : p[0]) + ': ' + (p[2] === 'up' ? 'good' : p[2] === 'down' ? 'bad' : p[2] || '');
    case 'panel_close': return '';
    default: return String(r.event).replace(/_/g, ' ') + (r.key ? ': ' + r.key : '');
  }
}

/* The visit clock can have started before the first row (the tab was on the website, or older rows are gone). Every time shown counts from the first row. */
const firstClock = (rows) => rows.reduce((m, r) => (hasColumns(r) && reported(r.t_sess) ? Math.min(m, num(r.t_sess)) : m), Infinity);

/* The visit as a list of entries: { at: seconds|null, cls, text }. rows: in time order.
 * A DROP in t_page is a page reload: the stamp is relative to the page load while the visit's id survives
 * one. It gets its own entry, rather than letting a clock that appears to run backwards read as noise. */
export function story(rows) {
  const out = [];
  let run = null, prevPage = null, prevAt = null;
  const zero = firstClock(rows);
  const flush = () => {
    if (!run) return;
    const n = [...run.by.values()].reduce((a, b) => a + b, 0), top = [...run.by.entries()].sort((a, b) => b[1] - a[1]);
    out.push({ at: run.at, cls: 'p', text: 'Pressed ' + top.slice(0, 4).map(([k, c]) => controlName(k) + (c > 1 ? ' (' + c + ')' : '')).join(', ')
      + (top.length > 4 ? ' and ' + plural(top.length - 4, 'other control') : '') + (n > 1 && top.length > 1 ? '. ' + plural(n, 'press', 'presses') : '')
      + (run.no ? '. The plant refused ' + run.no : '') });
    run = null;
  };
  rows.forEach((r) => {
    const known = hasColumns(r), tp = num(r.t_page);
    if (known && reported(r.t_page)) {
      if (prevPage !== null && tp < prevPage) { flush(); out.push({ at: null, cls: 'q', text: 'The page was reloaded' }); }
      prevPage = tp;
    }
    const at = known && reported(r.t_sess) ? num(r.t_sess) - zero : null;
    if (at !== null) {
      if (prevAt !== null && at - prevAt >= GAP_S) { flush(); out.push({ at: null, cls: 'q', text: 'Nothing recorded for ' + dur(at - prevAt) }); }
      prevAt = at;
    }
    if (r.event === 'command') {
      if (r.key === 'rod_stop') return;            // the release of a held rod button, not a press
      if (run && at !== null && run.last !== null && at - run.last > RUN_S) flush();
      if (!run) run = { at, by: new Map(), no: 0 };
      run.last = at;
      run.by.set(r.key, (run.by.get(r.key) || 0) + 1);
      if (known && num(r.blocked) === 1) run.no++;
      return;
    }
    const text = sayEvent(r);
    if (!text) return;
    flush();
    const prev = out[out.length - 1];
    if (r.event === 'panel_open' && prev && prev.tabs) {      // going back and forth between tabs is one entry
      const n = panelName(r.key);
      if (prev.tabs.indexOf(n) < 0) prev.tabs.push(n);
      prev.text = prev.tabs.length > 1 ? 'Opened the tabs ' + prev.tabs.join(', ') : prev.text;
      return;
    }
    out.push({ at, tabs: r.event === 'panel_open' ? [panelName(r.key)] : null, cls: /^(scram|core_damage)$/.test(r.key) && r.event === 'milestone' && !r.came ? 'bad' : '', text });
  });
  flush();
  return out;
}

const ROWS = 2000;
export async function sessionDetail(env, url, sid) {
  const t = env.CF_ANALYTICS_TOKEN, today = etDay(Date.now());
  const back = new URLSearchParams([...url.searchParams].filter(([k]) => ['days', 'from', 'to', 'site', 'sort', 'did', 'device', 'ref', 'country', 'scram', 'v', 'page'].indexOf(k) >= 0));
  back.set('view', 'sessions');
  const page = (body, status) => shell('One visit', nav('sessions', url), '<a class="backlink" href="' + esc('?' + back.toString()) + '">&larr; All visits</a>' + body, status);
  if (!t) return page('<p class="warn">The visit cannot be read: no <span class="mono">CF_ANALYTICS_TOKEN</span> secret is set.</p>');

  // The id is interpolated into SQL, so it must be exactly the shape the client mints (telemetry.js).
  // Anything else is rejected rather than escaped: there is no parameter binding on this API.
  if (!ID.test(sid)) return page('<p class="err">bad session id</p>', 400);

  /* The batch write time is the OUTER sort (never wrong ACROSS batches) and the client stamps break the tie
   * WITHIN one, t_session first, because it survives a reload.
   *
   * ORDER BY RESOLVES AGAINST THE SELECT PROJECTION, not against the table: `ORDER BY double6` is a 422 on the
   * very query that selects `double6 AS t_sess`. Measured 2026-08-11. The columns of 2026-08-10 are named without
   * asking first whether a row carries them: every row still kept is younger than they are. */
  const read = await attempt(() => sql(t, `SELECT timestamp, blob1 AS event, blob5 AS key, double1 AS secs, double2 AS sim, double3 AS mode,
      double5 AS t_page, double6 AS t_sess, double7 AS blocked, blob7 AS code, double10 AS steps, blob3 AS release, blob2 AS channel, blob13 AS device,
      blob11 AS country, blob10 AS ref, _sample_interval AS si
    FROM ${DATASET} WHERE blob4 = '${sid}' AND blob2 <> 'dev' AND blob1 NOT IN ('page_view', 'cta_click')
    ORDER BY timestamp ASC, t_sess ASC, t_page ASC LIMIT ${ROWS}`));
  if (read.err) return page('<h1>One visit</h1>' + failed('This visit', read));
  const rows = read.v.map((r) => ({ ...r, key: keyOf(r) }));
  if (!rows.length) return page('<h1>One visit</h1><p>Nothing is kept for this visit. Rows are deleted after three months.</p>');

  const channel = String(rows[0].channel || ''), from = Object.keys(CHANNEL_OF).find((k) => CHANNEL_OF[k] === channel), side = readSite(url);
  /* A side is picked and the visit is not from it: it is not shown as if it were. */
  if (side && from !== side) return page('<h1>One visit</h1><p>This visit is ' + (from ? 'from the ' + from + ' site' : 'from a site that was not recorded') + ', not from the ' + side + ' site. <a href="?view=session&amp;sid='
    + esc(sid) + (from ? siteQs(from) : siteQs('')) + '">Show it</a></p>');

  const first = rows[0], zero = firstClock(rows), secs = Math.max(spanSecs(first.timestamp, rows[rows.length - 1].timestamp), ...rows.map((r) => (hasColumns(r) && reported(r.t_sess) ? num(r.t_sess) - zero : 0)));
  /* What was loaded, not played, is marked once, for the time line and for the words above it. */
  const state = rows.map((r) => ({ event: r.event, key: String(r.key || ''), sim: r.sim, t: hasColumns(r) ? num(r.t_sess) : -1 })), near = jumps(state);
  rows.forEach((r, i) => { if (r.event === 'plant_mode' || r.event === 'milestone') r.came = cameWith(state[i], near); });
  const by = new Map();
  rows.filter((r) => !(r.event === 'milestone' && r.came)).forEach((r) => {
    const k = r.event + '|' + r.key, o = by.get(k), ts = String(r.timestamp), s = num(r.t_sess);
    if (!o) by.set(k, { event: r.event, key: String(r.key || ''), raw: 1, a: ts, b: ts, t0: s, t1: s, steps: num(r.steps) });
    else { o.raw++; o.b = ts; o.t1 = Math.max(o.t1, s); o.steps = Math.max(o.steps, num(r.steps)); }
  });
  const d = tell([...by.values()]), list = story(rows);
  const clock = (s) => (s === null ? '' : s >= 3600 ? Math.floor(s / 3600) + ':' + mmss(s % 3600).padStart(5, '0') : mmss(s));

  let prevPage = null, load = 1;
  const trs = rows.map((r) => {
    const known = hasColumns(r), tp = num(r.t_page);
    let band = '';
    if (known && reported(r.t_page)) {
      if (prevPage !== null && tp < prevPage) { load++; band = '<tr><td class="muted" colspan="5">— page reload · load ' + load + ' —</td></tr>'; }
      prevPage = tp;
    }
    // The session clock; the page clock, starred, for a client older than that release; a dash for neither, because "0:00" would be a claim.
    const at = !known ? '—' : reported(r.t_sess) ? mmss(num(r.t_sess) - zero) : reported(r.t_page) ? mmss(tp) + '*' : '—';
    return band + '<tr><td class="mono">' + esc(at) + '</td><td class="mono muted">' + esc(etWithDow(r.timestamp)) + '</td><td class="mono">' + esc(r.event) + '</td><td>' + esc(detailOf(r)) + '</td>'
      + '<td class="num muted">' + (num(r.si) > 1 ? '×' + num(r.si) : '') + '</td></tr>';
  }).join('');

  return page('<h1>' + esc(whenText(first.timestamp, today)) + (secs ? ' <span class="muted">for ' + esc(dur(secs)) + '</span>' : '') + '</h1>'
    + '<p>' + esc([from ? SITE_NAME[from] + ' site' : 'Site not recorded', countryName(first.country), DEVICES[first.device] || 'Unknown device', first.release ? 'version ' + short(first.release) : '', (CAME[first.ref] || CAME.unknown).toLowerCase()].filter(Boolean).join(' · ')) + '</p>'
    + '<div class="vt"><div class="box"><h2>What they did</h2>' + d.did.map((x) => '<p>' + esc(x) + '</p>').join('') + (d.pressed ? sub(esc(d.pressed)) : '')
    + (d.tripped || d.damaged ? '<p>' + (d.tripped ? '<span class="chip bad">Reactor tripped</span>' : '') + (d.damaged ? '<span class="chip bad">Core damaged</span>' : '') + '</p>' : '')
    + sub('How it ended: ' + esc(d.end) + '.') + '</div></div>'
    + (rows.length >= ROWS ? '<p class="warn">Only the first ' + ROWS.toLocaleString('en-US') + ' events are shown; the end of this visit is missing.</p>' : '')
    + '<div class="box"><h2>What happened</h2>' + sub('Minutes and seconds since the visit’s first event in the simulator.') + '<ol class="tl">'
    + list.map((e) => '<li class="' + e.cls + '"><time>' + clock(e.at) + '</time><div>' + esc(e.text) + '</div></li>').join('') + '</ol></div>'
    + fold('How to read this', sub('This is a sample of the visit, not the whole of it: the data store drops some rows, so a press can be missing. A silence means that nothing was recorded, for example while they read or let the plant run. '
      + 'The length is from the first event in the simulator to the last one. “Loaded” marks a state that came with a plant they opened or reset. Presses less than a minute apart are one entry.'))
    + fold('Every row (' + rows.length.toLocaleString('en-US') + ')', sub('“At” is when it happened; “Written” is when the batch was stored, Eastern, so a whole batch shares one time. A starred time counts from the last page load. '
      + '“Weight” marks a row that stands for more than one event. Visit <span class="mono">' + esc(sid) + '</span>.')
      + '<div class="raw"><table><tr><th>At</th><th>Written (ET)</th><th>Event</th><th>Detail</th><th class="num">Weight</th></tr>' + trs + '</table></div>'));
}
