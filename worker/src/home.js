/* home.js — the front page of the ops dashboard, GET /dashboard.
 *
 * (OWNER, 2026-12-22: "Revamp the entire analytics site with a dashboard"; "For the dashboard, how
 * many people played, how many return, how many finished each part. Anything else you can think of?
 * Maybe top three countries and referrers for the week.")
 *
 * ONE WINDOW FOR EVERY NUMBER: the last seven FULL Eastern days, ending yesterday, against the
 * seven before. A window that included today would compare a part-day with a whole one. Two things
 * are read past it on purpose and say so: today's own count, and feedback, which is wanted at once.
 *
 * WHAT EACH NUMBER MEANS (site/telemetry.js). The unit is a VISIT (one browser session): nothing
 * links two visits, so no count of distinct people exists and none is claimed.
 *   played     a visit that pressed a control or started a walkthrough, scenario or lesson. Opening
 *              the simulator is not playing: session_start fires as the page loads (MEASURED
 *              2026-12-23, live, 7 days: 335 opened it, 277 pressed a control).
 *   came back  session_start.returning, a yes/no this device works out from a date it keeps
 *              (returning.js). A cleared or different browser reads as new, so it is low.
 *   finished   walkthrough_end{complete}, guided_complete, mission_complete for the lesson.
 *   stopped at walkthrough_end's `step`, the step they were ON (0-based on the wire, printed from 1),
 *              from each visit's LAST ending of that walkthrough, and only if it never finished it
 *              and did not start it again afterwards.
 * Dev builds and bots are left out, as on every other page.
 *
 * A FAILED READ IS SAID, NEVER A ZERO: each block is read on its own through `attempt`, and one that
 * gives no answer in WAIT_MS is a failed read, so one stuck query cannot hold the page blank. */
import { esc, html, PAGE_HEAD, nav, etDay, etFull, etDayStartMs } from './render.js';
import { sql, DATASET } from './cfapi.js';
import { SIM_ROWS, botFilter, botNote } from './filters.js';
import { readReturning, windowClause, RETURNING_SINCE_DAY } from './returning.js';
import { bundlesInWindow } from './feedback.js';
import { groupBy, referrerBreakdown, dailyTotals, priorRange, prevDay, dayRange } from './stats.js';
import { GUIDED_STARTS } from './usage.js';
import { WALKTHROUGHS, walkthroughName } from './names.js';
import { WALKTHROUGH_STEPS } from './walkthrough_steps.js';
import { trend, fold, CHART_CSS, CHART_JS } from './charts.js';
import { readPlayDays, readReturnDays, readSiteDays, visitDays, returnDays } from './daily.js';
import { fetchReleaseMarkers, markersByDay } from './analytics.js';
import { storeRange } from './stats.js';

const PLAYED = "('command', 'walkthrough_start', 'guided_start', 'mission_start', 'failure_inject')";
const LESSONS = { opener_pwr2_hfp: 'First lesson' };
const END_CAP = 20000;
const WAIT_MS = 8000;
const QUIET_HOURS = 24;      // no simulator event for this long and a zero below may be a fault
const NOTES_SHOWN = 3;
const num = (v) => (v == null || v === '' ? 0 : Number(v) || 0);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const count = (n) => Math.round(n).toLocaleString('en-US');
const visits = (n) => count(n) + (n === 1 ? ' visit' : ' visits');

async function attempt(fn) {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error('It took too long: no answer in ' + WAIT_MS / 1000 + ' seconds.')), WAIT_MS);
  });
  try { return { v: await Promise.race([fn(), late]) }; }
  catch (e) { return { err: String((e && e.message) || e).slice(0, 200) }; }
  finally { clearTimeout(timer); }
}
const failed = (what, r) => '<p class="err">' + esc(what) + ' could not be read. This is not a zero. '
  + '<span class="mono">' + esc(r.err) + '</span></p>';

export function weekEnding(today) {
  const to = prevDay(today);
  let from = to;
  for (let i = 0; i < 6; i++) from = prevDay(from);
  return { from, to };
}

// Analytics Engine prints UTC with no zone; an empty table answers the 1970 epoch.
function parseUtc(s) {
  const t = Date.parse(String(s || '').trim().replace(' ', 'T') + 'Z');
  return Number.isFinite(t) && t > 86400000 ? t : null;
}

// `earlier`: finishes whose start is not in the window (the visit ran across its first midnight).
// -> { finish: [{ kind, name, id, started, finished, earlier }], quits: [{ id, step, n }], left, capped }
async function readFinishes(apiToken, where) {
  const starts = await sql(apiToken, `SELECT blob1 AS ev, blob5 AS id, count(DISTINCT blob4) AS n FROM ${DATASET}
      WHERE blob1 IN ('walkthrough_start', 'guided_start', 'guided_complete', 'mission_start', 'mission_complete')
        AND ${where} GROUP BY ev, id LIMIT 2000`);
  const any = await sql(apiToken, `SELECT count() AS n FROM ${DATASET}
      WHERE blob1 IN ('walkthrough_start', 'walkthrough_end') AND ${where}`);
  // double9 is named only once a row is known to exist: a double no row carries is a 422 (usage.js).
  // The write time is the batch's, shared by up to a batch of events; double6 orders within it (sessions.js).
  const rows = num(any[0] && any[0].n) ? await sql(apiToken, `SELECT blob1 AS ev, blob4 AS s, blob5 AS k, double9 AS step,
      double6 AS st, timestamp AS t FROM ${DATASET}
      WHERE blob1 IN ('walkthrough_start', 'walkthrough_end') AND ${where} LIMIT ${END_CAP}`) : [];

  const by = new Map();
  const get = (kind, id) => {
    const k = kind + '|' + id;
    if (!by.has(k)) {
      const name = kind === 'Walkthrough' ? walkthroughName(id)
        : kind === 'Scenario' ? (own(GUIDED_STARTS, id) ? GUIDED_STARTS[id].title : id)
          : (own(LESSONS, id) ? LESSONS[id] : id);
      by.set(k, { kind, id, name, started: 0, finished: 0, earlier: 0 });
    }
    return by.get(k);
  };
  Object.keys(WALKTHROUGHS).forEach((id) => get('Walkthrough', id));
  Object.keys(GUIDED_STARTS).forEach((id) => get('Scenario', id));
  Object.keys(LESSONS).forEach((id) => get('Lesson', id));

  for (const r of starts) {
    const ev = String(r.ev), id = String(r.id || ''), n = num(r.n);
    if (ev === 'walkthrough_start') get('Walkthrough', id).started += n;
    else if (ev === 'guided_start') get('Scenario', id).started += n;
    else if (ev === 'guided_complete') get('Scenario', id).finished += n;
    else if (/^opener_/.test(id)) get('Lesson', id)[ev === 'mission_start' ? 'started' : 'finished'] += n;
  }

  // visit + walkthrough -> did it finish, and the step it stopped on. A later start is a resume, not a quit.
  const sorted = rows.slice().sort((a, b) => (String(a.t) < String(b.t) ? -1 : String(a.t) > String(b.t) ? 1 : num(a.st) - num(b.st)
    || (a.ev === b.ev ? 0 : a.ev === 'walkthrough_start' ? -1 : 1)));
  const runs = new Map();
  for (const r of sorted) {
    const [id, reason] = String(r.k || '').split(':');
    const key = String(r.s) + '|' + id;
    const o = runs.get(key) || { id, began: false, done: false, step: null };
    runs.set(key, o);
    if (r.ev === 'walkthrough_start') { o.began = true; o.step = null; continue; }
    if (reason === 'complete') o.done = true;
    o.step = num(r.step);
  }
  const at = new Map();
  let left = 0;
  runs.forEach((o) => {
    if (o.done) { const f = get('Walkthrough', o.id); f.finished++; if (!o.began) f.earlier++; return; }
    if (o.step == null) return;
    left++;
    const k = o.id + '|' + o.step;
    const q = at.get(k) || { id: o.id, step: o.step, n: 0 };
    q.n++;
    at.set(k, q);
  });
  by.forEach((f) => { if (f.kind !== 'Walkthrough') f.earlier = Math.max(0, f.finished - f.started); });
  const quits = [...at.values()].sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : a.id > b.id ? 1 : a.step - b.step));
  return { finish: [...by.values()], quits, left, capped: rows.length >= END_CAP || starts.length >= 2000 };
}

async function readTraffic(db, w) {
  if (!db) throw new Error('no STATS binding');
  const [days, countries, refs] = await Promise.all([dailyTotals(db, w.from, w.to),
    groupBy(db, 'country', w.from, w.to, 1000), referrerBreakdown(db, w.from, w.to, 1000)]);
  // Summed by the name PRINTED, before the cut to three: two stored keys can be one place.
  const top = (rows) => [...rows.reduce((m, r) => m.set(r.key, (m.get(r.key) || 0) + r.n), new Map())]
    .map(([key, n]) => ({ key, n })).filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n || (a.key < b.key ? -1 : 1)).slice(0, 3);
  return {
    missing: days.filter((d) => d.missing).length,
    total: countries.reduce((a, r) => a + r.visits, 0),
    countries: top(countries.map((r) => ({ key: countryName(r.key), n: r.visits }))),
    referrers: top(refs.filter((r) => r.kind === 'external').map((r) => ({ key: r.host.replace(/^www\./, ''), n: r.visits }))),
    direct: refs.filter((r) => r.kind === 'direct').reduce((a, r) => a + r.visits, 0),
  };
}

/* The newest reports, read through dashboard.js's own bundle reader. Days are walked newest first
 * and the walk stops at the window's first day. */
async function readNewest(env, w, today, fetchBundle) {
  const out = [];
  const tomorrow = dayRange(w.from, today).reverse();
  // Bucket days are UTC, which runs up to five hours ahead of Eastern: start one day later.
  const nextUtc = new Date(etDayStartMs(today) + 36 * 3600000).toISOString().slice(0, 10);
  for (const day of [nextUtc].concat(tomorrow)) {
    const keys = [];
    let cursor;
    do {
      const l = await env.BUNDLES.list({ prefix: 'bundles/' + day + '/', limit: 1000, cursor });
      l.objects.forEach((o) => keys.push(String(o.key)));
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
    for (const key of keys.sort().reverse()) {
      const ms = parseInt((key.split('/')[2] || '').split('-')[0], 36);
      if (!Number.isFinite(ms) || ms < etDayStartMs(w.from)) continue;
      let text;
      try { const b = await fetchBundle(env, key); text = (b && b.bundle && b.bundle.note) || '(no message)'; }
      catch (e) { text = '(this report could not be opened)'; }
      text = String(text).replace(/\s+/g, ' ').trim();
      out.push({ key, when: ms, text: text.length > 110 ? text.slice(0, 110) + '…' : text });
      if (out.length >= NOTES_SHOWN) return out;
    }
  }
  return out;
}

export function countryName(code) {
  if (code === 'XX') return 'Unknown';       // Cloudflare's own two: no country, and the Tor network
  if (code === 'T1') return 'Tor';
  if (!/^[A-Z]{2}$/.test(code)) return code || 'Unknown';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch (e) { return code; }
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// An Eastern 'YYYY-MM-DD' in words. The string is already a calendar day, so UTC here converts nothing.
function plainDay(day) {
  const d = new Date(day + 'T00:00:00Z');
  return WEEKDAYS[d.getUTCDay()] + ', ' + MONTHS[d.getUTCMonth()] + ' ' + d.getUTCDate();
}

function ago(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  if (m < 2) return 'a minute ago';
  if (m < 90) return m + ' minutes ago';
  const h = Math.round(ms / 3600000);
  return h < 48 ? h + ' hours ago' : Math.round(h / 24) + ' days ago';
}

/* The change from the week before, in words: an arrow or a colour alone would need a key, and a
 * percentage of a handful of visits is noise. `prev` null = there is no earlier week. */
function change(cur, prev) {
  if (prev == null) return 'No earlier week to compare yet';
  const d = cur - prev;
  if (!d) return 'Same as the week before (' + count(prev) + ')';
  return '<b>' + (d > 0 ? '▲ up ' : '▼ down ') + count(Math.abs(d)) + '</b> from ' + count(prev) + ' the week before';
}

const STYLE = `<style>
  .home { max-width:1500px; margin:0 auto; font-size:15px; }
  .home h1 { font-size:22px; margin:0; }
  .home h2 { font-size:16px; color:#d7e0e8; text-transform:none; margin:0 0 8px; }
  .home p { margin:6px 0; }
  .home .sub { color:#8fa2b3; font-size:13px; }
  .alive { margin:8px 0 14px; padding:8px 12px; border-radius:6px; background:#111823; border-left:3px solid #0aac23; }
  .alive.bad { border-left-color:#fbb315; }
  .kpis { display:grid; grid-template-columns:repeat(3,1fr); gap:10px; }
  .box { background:#111823; border:1px solid #1c2531; border-radius:8px; padding:12px 14px; min-width:0; overflow-wrap:anywhere; }
  .kpis .n { font-size:34px; line-height:1.15; font-weight:600; }
  .kpis .hero .n { font-size:52px; }
  .kpis .n small { font-size:16px; font-weight:400; color:#8fa2b3; }
  .grid { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:10px; align-items:start; }
  .rng { margin:0 0 8px; } .rng a.pbtn { padding:7px 12px; font-size:14px; }
  .stack { display:grid; gap:10px; }
  .pair { display:grid; grid-template-columns:1fr 1fr; gap:10px; }
  .home ol { list-style:none; margin:0; padding:0; }
  .home li { display:flex; justify-content:space-between; gap:10px; padding:4px 0; }
  .home li span:last-child { white-space:nowrap; font-variant-numeric:tabular-nums; }
  .fin { margin:0 0 9px; }
  .fin div { display:flex; justify-content:space-between; gap:10px; }
  .fin div span:last-child { white-space:nowrap; font-variant-numeric:tabular-nums; }
  .fin div span.wide { white-space:normal; text-align:right; }
  .fin i { display:block; height:8px; margin-top:3px; border-radius:0 4px 4px 0; background:#1d3350; }
  .fin i u { display:block; height:8px; border-radius:0 4px 4px 0; background:#3987e5; }
  .home h3 { font-size:13px; color:#8fa2b3; margin:12px 0 6px; font-weight:600; }
  a.fb { display:block; padding:8px 0; text-decoration:none; color:#d7e0e8; border-top:1px solid #1c2531; }
  a.fb span { display:block; color:#8fa2b3; font-size:13px; }
  .more a { display:block; padding:9px 0; }
  .more { display:grid; grid-template-columns:repeat(4,1fr); gap:10px; margin-top:22px; }
  @media (max-width:720px) {
    .home { font-size:16px; }
    .kpis { grid-template-columns:1fr 1fr; }
    .kpis .hero { grid-column:1 / -1; }
    .grid, .pair { grid-template-columns:1fr; }
    .more { grid-template-columns:1fr 1fr; }
  }
</style>`;

const big = (n, unit) => '<div class="n">' + count(n) + ' <small>' + unit + (n === 1 ? '' : 's') + '</small></div>';
const tile = (cls, label, r, prev, note, unit) => '<div class="box' + cls + '"><h2>' + label + '</h2>'
  + (r.err ? failed('This number', r) : big(r.v, unit) + '<p>' + change(r.v, prev) + '</p>')
  + (note ? '<p class="sub">' + note + '</p>' : '') + '</div>';

function finishBox(r) {
  const shown = r.finish.filter((f) => f.started || f.finished);
  const none = r.finish.filter((f) => !f.started && !f.finished);
  const group = (kind, head) => {
    const rows = shown.filter((f) => f.kind === kind).sort((a, b) => b.started - a.started || (a.name < b.name ? -1 : 1));
    return rows.length ? '<h3>' + head + '</h3>' + rows.map((f) => {
      const here = f.finished - f.earlier, w = f.started ? Math.min(100, (100 * here) / f.started) : 100;
      const across = f.earlier ? count(f.earlier) + (f.started ? ' more' : '') + ' finished (started the week before)' : '';
      return '<div class="fin"><div><span>' + esc(f.name) + '</span><span' + (across ? ' class="wide"' : '') + '>'
        + (f.started ? count(here) + ' of ' + count(f.started) + (across ? ', ' : '') : '') + across + '</span></div><i><u style="width:' + w.toFixed(1) + '%"></u></i></div>';
    }).join('') : '';
  };
  return '<p class="sub">Visits that finished, of the visits that started it.</p>'
    + (shown.length ? group('Walkthrough', 'Walkthroughs') + group('Scenario', 'Scenarios') + group('Lesson', 'Lesson')
      : '<p>Nobody started a walkthrough, scenario or lesson this week.</p>')
    + (shown.length && none.length ? '<p class="sub">Not started this week: ' + none.map((f) => esc(f.name)
      + (f.kind === 'Scenario' ? ' (scenario)' : '')).join(', ') + '.</p>' : '')
    + (r.capped ? '<p class="warn">Too many rows to read; these counts are short.</p>' : '');
}

function quitBox(r) {
  if (!r.quits.length) return '<p>Nobody left a walkthrough unfinished this week.</p>';
  const text = (q) => ((own(WALKTHROUGH_STEPS, q.id) ? WALKTHROUGH_STEPS[q.id] : [])[q.step] || '');
  const at = (q) => esc(walkthroughName(q.id)) + ', step ' + (q.step + 1);
  const best = r.quits[0], rest = r.quits.slice(1, 3);
  return '<p><b>' + at(best) + '</b></p>' + (text(best) ? '<p>“' + esc(text(best)) + '”</p>'
    + '<p class="sub">Wording from the newest version.</p>' : '')
    + '<p class="sub">' + visits(best.n) + ' stopped here, of ' + count(r.left) + ' that left a walkthrough unfinished.</p>'
    + (rest.length ? '<p class="sub">Next: ' + rest.map((q) => at(q) + ' (' + count(q.n) + ')').join('; ') + '.</p>' : '');
}

const topList = (rows, missing) => (rows.length ? '<ol>' + rows.map((r) => '<li><span>' + esc(r.key)
  + '</span><span>' + count(r.n) + '</span></li>').join('') + '</ol>'
  : '<p>' + (missing ? 'Not recorded for ' + missing + ' of the 7 days.' : 'None this week.') + '</p>');

const MORE = '<div class="more">'
  + '<div><h2>Players</h2><a href="?view=usage&amp;days=7">What they did in the simulator</a><a href="?view=sessions&amp;days=7">Visits one by one</a></div>'
  + '<div><h2>Website</h2><a href="?view=analytics&amp;days=7">Visitors, countries, referrers, pages and speed</a></div>'
  + '<div><h2>Feedback</h2><a href="?view=reports">Every report</a><a href="?view=analytics&amp;days=7#feedback">Use of the feedback form, and ratings</a></div>'
  + '<div><h2>Your pages</h2><a href="?view=pending">Pending work and decisions</a><a href="?view=features">Feature switches</a></div></div>';

/* THE CHART'S RANGE is its own (7, 30, 90 days or all); the tiles stay on the full week. 'all' starts
 * at the first day either source holds. */
const RANGES = [['7', '7 days'], ['30', '30 days'], ['90', '90 days'], ['all', 'All']];
const back = (day, n) => { let d = day; for (let i = 0; i < n; i++) d = prevDay(d); return d; };
export function rangeOf(raw) { return RANGES.some((r) => r[0] === raw) ? raw : '30'; }
const rangeBar = (on) => '<div class="rng" role="group" aria-label="Range of the charts">' + RANGES.map((r) => '<a class="pbtn' + (r[0] === on ? ' on" aria-current="true' : '')
  + '" href="/dashboard?days=' + r[0] + '">' + r[1] + '</a>').join('') + '</div>';

function visitChart(range, from, today, site, play, rel) {
  const lost = [[site, 'Website visits'], [play, 'Simulator visits'], [rel, 'New versions']].filter((x) => x[0].err).map((x) => failed(x[1], x[0])).join('');
  const days = visitDays(from, today, site.v || null, play.v || null, rel.v || null);
  const gapText = (d, k) => (k === 0 ? (site.err ? 'could not be read' : d.partial ? 'counted tonight' : 'no data')
    : play.err ? 'could not be read' : 'no data');
  return '<div class="box"><h2>Visits over time</h2>' + rangeBar(range) + lost
    + trend(days, ['Website visits', 'Opened the simulator', 'Played'], { dayText: plainDay, gapText, label: 'Visits per day' })
    + '<p class="sub">Today is unfinished (hollow point). A break in a line is a day without data, not a zero.</p>'
    + (play.v && play.v.capped ? '<p class="warn">Too many rows to read; the simulator lines are short.</p>' : '')
    + fold('How these are counted', '<p class="sub">Website visits come from Cloudflare, which some browsers block, so the simulator’s own count can be higher. '
      + 'Played means the visit pressed a control or started a walkthrough, scenario or lesson. A visit that runs past midnight counts on both days. '
      + 'Simulator data is kept for three months. Bots and test builds are left out.</p>') + '</div>';
}

function returnChart(from, today, ret) {
  return '<div class="box" style="margin-top:10px"><h2>New and returning visits over time</h2>' + (ret.err ? failed('New and returning visits', ret)
    : trend(returnDays(from, today, ret.v), ['New', 'Returning'], { dayText: plainDay, label: 'New and returning visits per day' })
      + '<p class="sub">A returning visitor on another browser counts as new, so Returning is a low count.</p>'
      + (ret.v.capped ? '<p class="warn">Too many rows to read; these counts are short.</p>' : '')) + '</div>';
}

export async function homePage(env, fetchBundle, url) {
  const range = rangeOf(url && url.searchParams.get('days'));
  const nowMs = Date.now(), today = etDay(nowMs);
  const w = weekEnding(today), p = priorRange(w.from, w.to), t = env.CF_ANALYTICS_TOKEN;
  const span = (a, b) => plainDay(a) + ' to ' + plainDay(b);

  const live = !!t, noToken = { err: 'no CF_ANALYTICS_TOKEN secret is set' };
  const ask = (fn) => (live ? attempt(fn) : Promise.resolve(noToken));
  const sinceSql = `timestamp >= toDateTime('${new Date(etDayStartMs(p.from)).toISOString().slice(0, 19).replace('T', ' ')}')`;
  const store = range === 'all' ? await attempt(() => storeRange(env.STATS)) : {};
  // 89 days back is the simulator's whole memory; 'all' goes further only if the website's store does.
  const oldest = back(today, 89);
  const cFrom = range !== 'all' ? back(today, Number(range) - 1) : store.v && store.v.first < oldest ? store.v.first : oldest;
  const botFrom = cFrom < p.from ? cFrom : p.from;
  const botRead = await ask(() => botFilter(t, botFrom === p.from ? sinceSql
    : `timestamp >= toDateTime('${new Date(etDayStartMs(botFrom)).toISOString().slice(0, 19).replace('T', ' ')}')`));
  const bots = botRead.v || { where: '', err: live ? botRead.err : '' };
  const where = (a, b) => `blob2 <> 'dev' AND blob4 <> '' AND ${windowClause(a, b)}${bots.where}`;
  const played = (a, b) => ask(async () => num(((await sql(t, `SELECT count(DISTINCT blob4) AS n FROM ${DATASET}
      WHERE blob1 IN ${PLAYED} AND ${where(a, b)}`))[0] || {}).n));

  // The earlier week is read alongside, then shown only if there was one.
  const [feed, cur, prev0, now, ret, retPrev0, fin, finPrev0, traffic, reports, newest, cSite, cPlay, cRet, cRel] = await Promise.all([
    // SIMULATOR ROWS ONLY, no bots: website page views keep coming while the simulator sends nothing.
    ask(async () => {
      const r = (await sql(t, `SELECT min(timestamp) AS a, max(timestamp) AS b FROM ${DATASET}
        WHERE blob2 <> 'dev'${SIM_ROWS}${bots.where}`))[0] || {};
      return { first: parseUtc(r.a), last: parseUtc(r.b) };
    }),
    played(w.from, w.to), played(p.from, p.to), played(today, today),
    ask(() => readReturning(t, w.from, w.to, bots)),
    p.from > RETURNING_SINCE_DAY ? ask(() => readReturning(t, p.from, p.to, bots)) : { v: null },
    ask(() => readFinishes(t, where(w.from, w.to))), ask(() => readFinishes(t, where(p.from, p.to))),
    attempt(() => readTraffic(env.STATS, w)),
    attempt(async () => { const b = await bundlesInWindow(env, w.from, today); if (b.err) throw new Error(b.err); return b.n; }),
    attempt(() => readNewest(env, w, today, fetchBundle)),
    attempt(() => readSiteDays(env.STATS, cFrom, today)),
    ask(() => readPlayDays(t, cFrom, today, PLAYED, bots.where)),
    ask(() => readReturnDays(t, cFrom, today, bots.where)),
    ask(async () => markersByDay(await fetchReleaseMarkers(t), dayRange(cFrom, today))),
  ]);
  // An earlier week exists only if data was already arriving when it opened.
  const hasPrior = feed.v && feed.v.first != null && feed.v.first <= etDayStartMs(p.from);
  const prior = (r) => (feed.err ? { err: feed.err } : hasPrior ? r : { v: null });
  const prev = prior(prev0), retPrev = prior(retPrev0), finPrev = prior(finPrev0);

  // An earlier week that could not be READ is not an earlier week that does not exist.
  const withPrev = (label, cls, r, pr, note, unit) => (pr.err && !r.err
    ? '<div class="box' + cls + '"><h2>' + label + '</h2>' + big(r.v, unit) + failed('The week before', pr)
      + (note ? '<p class="sub">' + note + '</p>' : '') + '</div>'
    : tile(cls, label, r, pr.v, note, unit));
  const sum = (r) => (r.err || r.v == null ? r : { v: r.v.finish.reduce((a, f) => a + f.finished, 0) });
  const cameBack = (r) => (r.err || r.v == null ? r : { v: r.v.ret });

  const quiet = feed.v && (feed.v.last == null || nowMs - feed.v.last > QUIET_HOURS * 3600000);
  const missing = traffic.v ? traffic.v.missing : 0;
  const problems = [];
  if (feed.err) problems.push((cur.err ? 'The simulator’s data could not be read (' : 'Whether the simulator is still sending data could not be read (')
    + esc(feed.err) + ').');
  else if (quiet) problems.push((feed.v.last == null ? 'No simulator event has ever arrived.' : 'No simulator event has arrived since '
    + esc(etFull(feed.v.last)) + '.') + ' A zero below may be a fault.');
  if (missing) problems.push('Website visits are missing for ' + missing + ' of the 7 days, so countries and referrers are short.');
  if (traffic.err) problems.push('Website visits could not be read.');
  const alive = '<p class="alive' + (problems.length ? ' bad' : '') + '">' + (problems.length ? '⚠ ' + problems.join(' ')
    : '✓ Data is arriving. The last simulator event came ' + ago(nowMs - feed.v.last) + '.') + '</p>';

  const block = (title, r, what, draw) => '<div class="box"><h2>' + title + '</h2>' + (r.err ? failed(what, r) : draw(r.v)) + '</div>';
  const opened = ret.v ? ret.v.total : 0;
  const playedNote = (ret.v ? visits(opened) + ' opened the simulator. ' : '') + (now.err ? '' : count(now.v) + ' played so far today.');

  return html('<!doctype html><html lang="en"><head><meta charset="utf-8">' + PAGE_HEAD + STYLE + CHART_CSS
    + '<title>Dashboard — Reactor Dynamics</title></head><body>' + nav('') + '<div class="home">'
    + '<h1>This week</h1><p class="sub">' + esc(span(w.from, w.to)) + ', seven full days, Eastern time.</p>'
    + alive + (live ? botNote(bots, esc) : '')
    + '<div class="kpis">'
    + withPrev('Played', ' hero', cur, prev, playedNote, 'visit')
    + withPrev('Came back', '', cameBack(ret), cameBack(retPrev), 'Visits from a browser that had been here before.', 'visit')
    + withPrev('Parts finished', '', sum(fin), sum(finPrev), 'Walkthroughs, scenarios and lessons. One visit can finish several.', 'part')
    + '</div>' + '<div style="margin-top:10px">' + visitChart(range, cFrom, today, cSite, cPlay, cRel) + '</div>'
    + returnChart(cFrom, today, cRet)
    + '<div class="grid"><div class="stack">'
    + '<div class="pair">'
    + block('Top countries', traffic, 'Countries', (v) => topList(v.countries, v.missing))
    + block('Top referrers', traffic, 'Referrers', (v) => topList(v.referrers, v.missing)
      + (v.direct ? '<p class="sub">' + count(v.direct) + ' more came with no referrer.</p>' : ''))
    + '</div>'
    + block('Where most people quit', fin, 'The step people stop at', quitBox)
    + '<div class="box"><h2>New feedback</h2>'
    + (reports.err ? failed('Feedback', reports) : '<p><b>' + count(reports.v) + '</b> report' + (reports.v === 1 ? '' : 's')
      + ' since ' + esc(plainDay(w.from)) + ', today included.</p>')
    + (newest.err ? (reports.err ? '' : failed('The newest reports', newest)) : newest.v.map((n) => '<a class="fb" href="?key='
      + encodeURIComponent(n.key) + '"><span>' + esc(plainDay(etDay(n.when))) + '</span>' + esc(n.text) + '</a>').join(''))
    + '</div></div><div class="stack">' + block('Finished, by part', fin, 'Finishes', finishBox) + '</div></div>'
    + fold('What these numbers count', '<p class="sub">Played and Came back count visits, not people: nothing links two visits, so one person on two days counts twice. '
    + 'Parts finished adds up the list of parts, so a visit that finished three parts counts three times. '
    + 'Someone who returns on another browser counts as new. Countries and referrers count visits to the whole website.</p>')
    + MORE + '</div>' + CHART_JS + '</body></html>');
}
