/*
 * run_usage_page.js — the Feature usage view of the ops dashboard (#674).
 *
 *   node test/run_usage_page.js
 *   node test/run_usage_page.js --inject     # prove the gate can go red
 *
 * WHY THIS RUNNER HAS TO EXIST. `worker/src/usage.js` is where the walkthrough telemetry
 * becomes an ANSWER — a completion rate, a drop-off percentage, a p90 — and every one of
 * those is arithmetic this repo performs and Cloudflare does not. The queries return rows;
 * the meaning is assembled here-side. So a wrong denominator, a quantile index off by one
 * or a key parsed on the wrong separator all render a plausible, confident, wrong page,
 * and NOTHING else in the tree looks at it: `run_telemetry` reads the Worker's ingest as
 * TEXT, `run_rollup` drives the scheduled job, `run_dashboard_time` tests render.js's time
 * helpers. The dashboard's own numbers had no coverage of any kind.
 *
 * The failures it guards are the silent ones, all of them:
 *
 *   1. THE FUNNEL'S DENOMINATOR. "Sessions completing step N" is meaningless without
 *      saying "of what". It is of everyone who STARTED the walkthrough, deliberately —
 *      normalising on step 0 instead would make a walkthrough people open and abandon
 *      before checking anything off read as 100 % by definition, which is the single
 *      finding the owner asked for.
 *   2. THE QUANTILE. p90 is the whole point of the time table — a step whose p90 towers
 *      over its median is one most people walk through and some cannot finish. A p90 that
 *      is quietly a median says every step is fine.
 *   3. THE COMPOSITE KEY. blob5 is `id:step:by` or `id:reason`; parsing it on the wrong
 *      part silently attributes every row to one bucket.
 *   4. THE EMPTY-DATASET PATH. Analytics Engine types columns PER RESULT SET, so naming
 *      `double9` in a query no row matches is a 422 rather than an empty table. Before the
 *      client release that emits these events there are no rows at all, so the probe-guard
 *      is the difference between a page that explains itself and five error blocks.
 *
 * NO NETWORK. `cfapi.js` is replaced wholesale by a fake `sql` that dispatches on the
 * query text and returns canned rows, so what is under test is the page's arithmetic and
 * its rendering — not Cloudflare's behaviour, which this could not exercise anyway.
 *
 * The ESM loader is `run_rollup.js`'s idiom (base64 data: URLs, graph resolved bottom-up),
 * extended with a STUB map so a whole dependency can be swapped for a fake.
 */
'use strict';
var path = require('path');
var fs = require('fs');

var BOLD = '\x1b[1m', RED = '\x1b[31m', GREEN = '\x1b[32m', RST = '\x1b[0m';
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  var ok = !!cond;
  if (ok) nPass++; else nFail++;
  console.log((ok ? '  ' + GREEN + 'PASS' + RST + '  ' : '  ' + RED + 'FAIL' + RST + '  ') + name +
    (note ? '  -- ' + note : ''));
  return ok;
}
function head(s) { console.log('\n' + BOLD + s + RST); }

var INJECT = process.argv.indexOf('--inject') >= 0;

/* THE INJECTIONS, one per silent failure named in the header (plus, since #791, the
 * dev-channel filter, the session-clock column and the 100-session truncation note —
 * shared with sessions.js, which reuses this file's fake-sql/loadEsm idiom rather than
 * inventing a second one). Each reverts a fix to its exact original defective text, so
 * the gate is shown to catch the regression rather than merely claimed to. */
function injectSrc(rel, src) {
  if (BREAK && BREAK[0] === rel && src.indexOf(BREAK[1]) >= 0) { BREAK.hit++; src = src.split(BREAK[1]).join(BREAK[2]); }
  if (!INJECT) return src;
  if (rel === 'filters.js') {
    // 31. the bot list read but never applied; 32. a failed bot lookup swallowed.
    return src.split("return { where: use.length ? ' AND blob4 NOT IN (' + use.map(q).join(', ') + ')' : '',")
      .join("return { where: '',")
      .split("  if (b.err) return '<p class=\"warn\">The bot filter").join("  if (false) return '<p class=\"warn\">The bot filter")
      // 33. the empty session id of a throttle row counted as a session (critic, 2026-12-15).
      .split(" AND blob4 <> ''\";").join("\";");
  }
  if (rel === 'sessions.js') {
    return src
      // review round 1: site visits back on the cards; seconds back; the literal back.
      .split('${since}${SIM_ROWS}${filterWhere}').join('${since}${filterWhere}')
      .split("ended: end ? dur(num(end.secs)) : '(no end row)',").join("ended: end ? num(end.secs) + ' s' : '(no end row)',")
      .split("(longest >= 3600 ? ' — the longest here is '").join("(true ? ' — the longest here is 11h 34m' + ''")
      // dev-channel traffic back in the session_start query (defect 3, #791).
      .split("blob1 = 'session_start' AND blob2 <> 'dev' AND ${since}")
      .join("blob1 = 'session_start' AND ${since}")
      // the elapsed-clock query reads the PAGE clock again (defect 4, #791).
      .split('return sql(apiToken, `SELECT blob4 AS session, max(double6) AS t_last')
      .join('return sql(apiToken, `SELECT blob4 AS session, max(double5) AS t_last')
      // the 100-session truncation note is silenced (defect 5, #791).
      .split('truncated = counts.length >= 100;')
      .join('truncated = false;')
      /* --- sortable/filterable Sessions view (#797.4) ------------------------------- */
      // 6. `start_asc` stops changing which 100 rows the SQL fetches — the primary
      //    query's ORDER BY is pinned to DESC regardless of the requested sort.
      .split("const fetchDir = sort === 'start_asc' ? 'ASC' : 'DESC';")
      .join("const fetchDir = 'DESC';")
      // 7. the device filter stops reaching the primary query's WHERE clause.
      .split("if (device !== 'all') filterClauses.push('blob13 = ' + sqlStr(device));")
      .join("if (false) filterClauses.push('blob13 = ' + sqlStr(device));")
      // 8. the referrer-kind filter stops reaching the primary query's WHERE clause.
      .split("if (refKind !== 'all') filterClauses.push('blob10 = ' + sqlStr(refKind));")
      .join("if (false) filterClauses.push('blob10 = ' + sqlStr(refKind));")
      // 9. the day window stops being carried as a hidden field on the filter form, so
      //    submitting it resets the window to the default (the trap named in the brief).
      .split('    + \'<input type="hidden" name="days" value="\' + days + \'">\'')
      .join('    + \'\'')
      // 10. a sort link stops carrying the active device filter forward.
      .split("if (device !== 'all') p.set('device', device);")
      .join("if (false) p.set('device', device);")
      // 11. duration-descending sort stops re-ordering the fetched rows.
      .split('if (sort === \'dur_desc\') rows = rows.slice().sort((a, b) => b.span_secs - a.span_secs);')
      .join('if (sort === \'dur_desc\') { /* no-op */ }')
      // 12. duration-ascending sort stops re-ordering the fetched rows.
      .split('else if (sort === \'dur_asc\') rows = rows.slice().sort((a, b) => a.span_secs - b.span_secs);')
      .join('else if (sort === \'dur_asc\') { /* no-op */ }')
      // 13. the scrammed filter stops removing non-matching sessions.
      .split("rows = rows.filter((r) => (scram === 'yes' ? r.scrams > 0 : r.scrams === 0));")
      .join('rows = rows;')
      // 14. the truncation note stops distinguishing the oldest-100 fetch from the
      //     newest-100 one — it always reads as though the fetch were newest-first.
      .split("? (fetchDir === 'ASC'")
      .join('? (false')
      // 15. a card's own device/country/referrer stops being merged in, so every card
      //     falls back to the '—' placeholder regardless of what `meta` returned.
      .split('(meta || []).forEach((r) => { if (!metaBy[r.session]) metaBy[r.session] = r; });')
      .join('(meta || []).forEach(() => {});');
  }
  return src;
}

// ---------------------------------------------------------------- the fake upstream
/* Dispatch on the query TEXT, most specific first. Matching loosely is how a fake starts
 * answering the wrong question — two of these queries differ only in their GROUP BY.
 * `seen`, if given, collects every query TEXT issued — how #791's dev-channel-filter and
 * session-clock checks confirm what actually reached the wire, not just what a source
 * scan finds (a source scan cannot tell a string is reachable — CLAUDE.md's own standing
 * trap list). */
function fakeSql(rows, seen) {
  return function (token, q) {
    if (seen) seen.push(String(q));
    /* A REJECTED PROMISE, never a synchronous throw. The real `sql()` is async, so a
     * fake that throws on the spot escapes the page's per-query `.catch` and would make
     * a correctly-handled failure look unhandled — the harness reporting a defect it
     * created itself. */
    try { return dispatch(rows, q); } catch (e) { return Promise.reject(e); }
  };
}

function dispatch(rows, q) {
  {
    var asked = String(q);
    function has() {
      for (var i = 0; i < arguments.length; i++) if (asked.indexOf(arguments[i]) === -1) return false;
      return true;
    }
    // The version-filter dropdown's own query (#800) — distinct GROUP BY, cannot collide
    // with any query above or below it.
    if (has('GROUP BY release, channel')) return Promise.resolve(rows.releases || []);
    if (has('WHERE double11 = 1')) return rows.botsErr ? Promise.reject(new Error('422 unable to find type')) : Promise.resolve(rows.bots || []);
    if (has('SELECT count(DISTINCT blob4) AS n FROM')) return Promise.resolve(rows.distinctAll ? [{ n: rows.distinctAll }] : []);
    if (has("LIKE 'walkthrough_%'")) return Promise.resolve(rows.probe);
    // Guided scenarios and failures injected (owner, 2026-12-15).
    if (has("LIKE 'guided_%'")) return Promise.resolve(rows.gdProbe || []);
    if (has("blob1 = 'session_start' AND blob5 IN")) return Promise.resolve(rows.gdOpened || []);
    if (has("'guided_start', 'guided_complete'")) return Promise.resolve(rows.gdCounts || []);
    if (has("blob1 = 'guided_row'", 'LIMIT 20000')) return Promise.resolve(rows.gdPerSession || []);
    if (has("blob1 = 'guided_row'")) return Promise.resolve(rows.gdFunnel || []);
    if (has("blob1 = 'failure_inject'")) return Promise.resolve(rows.fail || []);
    // Guided openers (#811). Probe first: it also names 'opener_beat'.
    if (has("blob1 = 'opener_beat' OR")) return Promise.resolve(rows.opProbe || []);
    if (has("'opener_beat'", 'timestamp AS t')) return Promise.resolve(rows.opBeatRows || []);
    if (has("'opener_beat'", 'GROUP BY k')) return Promise.resolve(rows.opFunnel || []);
    if (has("'mission_complete'", 'GROUP BY s')) return Promise.resolve(rows.opFinishers || []);
    if (has("'mission_start'", 'GROUP BY ev, id')) return Promise.resolve(rows.opEnds || []);
    if (has("'mission_complete'", 'double1 AS seconds')) return Promise.resolve(rows.opTimes || []);
    if (has("'walkthrough_start'")) return Promise.resolve(rows.starts);
    if (has("'walkthrough_end'")) return Promise.resolve(rows.ends);
    if (has("'walkthrough_rewind'")) return Promise.resolve(rows.rewinds);
    if (has("'walkthrough_step'", 'LIMIT 20000')) return Promise.resolve(rows.dwell);
    if (has("'walkthrough_step'", 'blob5 AS k')) return Promise.resolve(rows.mix);
    if (has("'walkthrough_step'", 'GROUP BY wt, step')) return Promise.resolve(rows.funnel);
    /* "The first 60 seconds" (#797 item 7) — matched on the column that names them
     * uniquely: only these two queries select double5 alongside their own blob1 filter
     * ("Most-used controls"/"Panels opened" filter on the same blob1 values but name no
     * double column at all). Injection 13 (double5 -> double6) makes both fall through
     * to the generic empty-result fallback at the bottom of this function, which is the
     * point — the fixture then goes missing and every count built from it goes to 0. */
    // `double5 >= 0` is required IN ADDITION to `double5 AS t` — the SELECT list alone
    // is not enough to prove injection 13 (double5 -> double6 in the WHERE guard) would
    // be caught: that injection leaves `double5 AS t` in the SELECT clause untouched, so
    // a matcher keyed on the SELECT list alone would still serve the fixture as if
    // nothing had changed (measured — it did, before this line named the guard too).
    if (has("blob1 = 'command'", 'double5 AS t', 'double5 >= 0')) return Promise.resolve(rows.firstCmd || []);
    if (has("blob1 = 'panel_open'", 'double5 AS t', 'double5 >= 0')) return Promise.resolve(rows.firstPanel || []);
    // The first-60-seconds denominator — no GROUP BY, which is what keeps it from
    // colliding with "Sessions by starting condition" / "How far through a startup they
    // get" below (both GROUP BY and both also select count(DISTINCT blob4)).
    if (has('count(DISTINCT blob4) AS sessions') && asked.indexOf('GROUP BY') === -1)
      return Promise.resolve(rows.total60 || []);
    /* "Time per session"'s write-span query — a non-empty answer is what lets that
     * section go on to its columns-exist probe and its max(double6) query, the one
     * #791's elapsed-clock check needs to see reach the wire. Injection 10 (#797 item 6)
     * adds a `blob1 = 'session_end'` filter to reproduce the exact bias that produced
     * the wrong 1.9min figure reported to the owner once already (tools/site_report.js's
     * separate usage_length query, same defect shape) — `spansEnded` is the fixture's
     * answer to THAT text, `spans` to the honest, population-complete one. */
    if (has('min(timestamp) AS first_seen', 'max(timestamp) AS last_seen')) {
      return Promise.resolve(has("blob1 = 'session_end'")
        ? (rows.spansEnded || [])
        : (rows.spans || [{ session: 's1', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:05:00' }]));
    }
    // Its own columns-exist probe (no blob1 filter, no GROUP BY) — a non-zero count is
    // what lets the max(double6) query fire at all.
    if (has('SELECT count() AS n FROM', 'timestamp >=')) return Promise.resolve([{ n: 5 }]);
    // The migrated sections. Empty is a legitimate answer and renders "(none)".
    return Promise.resolve([]);
  }
}

function fakeCfapi(sqlBody) {
  return 'export const DATASET = "reactor_dynamics_usage";\n'
    + 'export const COLUMNS_SINCE = "toDateTime(\'2026-08-11 02:54:00\')";\n'
    + 'export const COLUMNS_SINCE_TS = "2026-08-11 02:54:00";\n'
    + 'export const sql = globalThis.__RD_FAKE_SQL;\n'
    + 'export const gql = () => Promise.resolve({});\n'
    + 'export const ACCOUNT = "acct"; export const SITE_TAG = "tag";\n' + (sqlBody || '');
}

function loadEsm(ROOT, entry, stubs) {
  var built = {};
  function build(rel) {
    if (built[rel]) return built[rel];
    var src = Object.prototype.hasOwnProperty.call(stubs, rel)
      ? stubs[rel]
      : injectSrc(rel, fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8'));
    src = src.replace(/from\s+'\.\/([\w.]+\.js)'/g, function (_, dep) {
      return "from '" + build(dep) + "'";
    });
    built[rel] = 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');
    return built[rel];
  }
  return import(build(entry));
}

// ---------------------------------------------------------------- the canned dataset
/* ONE walkthrough, chosen so every arithmetic answer is DISTINCTIVE — no two figures the
 * same, so a check cannot pass by reading a neighbouring column.
 *
 *   5 sessions started `pwr_heatup` (17 steps)
 *   2 completed, 2 left, 1 stopped        -> 40 % completion
 *   step 0: 5 of 5 (100 %)   step 1: 5 of 5, SIX check-offs (a redo)
 *   step 2: 3 of 5 (60 %)    step 3: 1 of 5 (20 %)
 *   step 2 dwell: 10 20 30 40 300 s       -> median 30s, p90 300s, spread 10.0x
 *   `by` mix carries 2 overtaken + 3 caught_up = 5 stuck-signal check-offs
 */
var ROWS = {
  probe: [{ n: 30 }],
  starts: [{ wt: 'pwr_heatup', sessions: 5, n: 6, steps: 17 }],
  ends: [
    { k: 'pwr_heatup:complete', sessions: 2, n: 2 },
    { k: 'pwr_heatup:left', sessions: 2, n: 2 },
    { k: 'pwr_heatup:stopped', sessions: 1, n: 1 },
  ],
  funnel: [
    { wt: 'pwr_heatup', step: 0, sessions: 5, n: 5 },
    { wt: 'pwr_heatup', step: 1, sessions: 5, n: 6 },
    { wt: 'pwr_heatup', step: 2, sessions: 3, n: 3 },
    { wt: 'pwr_heatup', step: 3, sessions: 1, n: 1 },
  ],
  mix: [
    { k: 'pwr_heatup:00:auto', n: 5 },
    { k: 'pwr_heatup:01:auto', n: 4 },
    { k: 'pwr_heatup:01:overtaken', n: 2 },
    { k: 'pwr_heatup:02:caught_up', n: 3 },
    { k: 'pwr_heatup:03:manual', n: 1 },
  ],
  rewinds: [{ wt: 'pwr_heatup', step: 1, sessions: 2, n: 3 }],
  dwell: [10, 20, 30, 40, 300].map(function (s) {
    return { wt: 'pwr_heatup', step: 2, seconds: s };
  }),
  // The version-filter dropdown's own data (#800) — one release, comfortably above the
  // small-sample threshold, so the baseline render above exercises the filter machinery
  // without also triggering the low-sample warning tested separately below.
  releases: [{ release: 'Alpha 1.7.5', channel: 'public', sessions: 20, last_seen: '2026-09-15 10:00:00' }],
};

/* THE HISTOGRAM + FIRST-60-SECONDS FIXTURE (#797 items 6/7), separate from ROWS above so
 * the 94 checks already built on ROWS's exact shape (query counts, NaN-absence, etc.)
 * cannot be disturbed by adding these.
 *
 * TEN SESSIONS for "Time per session": TWO zero-span (the "own category" the histogram
 * has to keep visible), and eight non-zero spans chosen so quantile(secs, .5) is
 * FALSIFIABLE against the zero-span-inclusion bug — removing just ONE zero shifts a
 * ceil()-based quantile index by exactly one slot and can land back on the SAME value
 * by coincidence (proven while building this fixture: it did, for both p50 and p75, on
 * a single-zero version of this set); removing TWO does not. Two of the eight
 * (14400s/20000s) exist ONLY in `spans`, not in `spansEnded` — the "unended long
 * session" injection 10 needs to make disappear from the long bucket.
 *
 *   spans (n=10):     0, 0, 30, 90, 180, 480, 1200, 2700, 14400, 20000 (seconds)
 *   -> zero-span: 2         <1m: 1 (30)        3h+: 2 (14400, 20000, BOTH unended)
 *   -> p50 = quantile(.5) = 180s = "3m 0s"    (WITHOUT the two zeros: 480s = "8m 0s")
 *
 *   spansEnded (n=8, injection 10's population): the same set minus the two unended
 *   long sessions — what "session_end only" sees.
 *
 * FIRST 60 SECONDS: total60 = 10 sessions (the same window), so a hand reader can check
 * every percentage here against one denominator. `firstCmd`/`firstPanel` are raw EVENT
 * rows (not pre-reduced to "first"), because the page itself does the reduction — s1's
 * SECOND command (boron_add @ t=40) is included specifically to prove the earliest one
 * (rod_nudge @ t=5) wins, not the other way around. */
var HIST_ROWS = Object.assign({}, ROWS, {
  spans: [
    { session: 's_zero1', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:00:00' },
    { session: 's_zero2', first_seen: '2026-09-01 11:00:00', last_seen: '2026-09-01 11:00:00' },
    { session: 's_30', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:00:30' },
    { session: 's_90', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:01:30' },
    { session: 's_180', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:03:00' },
    { session: 's_480', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:08:00' },
    { session: 's_1200', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:20:00' },
    { session: 's_2700', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:45:00' },
    // Unended: only "spans" (the whole-population query) carries these two.
    { session: 's_14400', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 14:00:00' },
    { session: 's_20000', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 15:33:20' },
  ],
  spansEnded: [
    { session: 's_zero1', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:00:00' },
    { session: 's_zero2', first_seen: '2026-09-01 11:00:00', last_seen: '2026-09-01 11:00:00' },
    { session: 's_30', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:00:30' },
    { session: 's_90', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:01:30' },
    { session: 's_180', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:03:00' },
    { session: 's_480', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:08:00' },
    { session: 's_1200', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:20:00' },
    { session: 's_2700', first_seen: '2026-09-01 10:00:00', last_seen: '2026-09-01 10:45:00' },
  ],
  total60: [{ sessions: 10 }],
  firstCmd: [
    { session: 's1', action: 'rod_nudge', t: 5 },
    { session: 's1', action: 'boron_add', t: 40 },   // s1's SECOND touch -- must lose to t=5
    { session: 's2', action: 'rod_nudge', t: 12 },
    { session: 's3', action: 'boron_add', t: 3 },
    { session: 's4', action: 'rod_nudge', t: 58 },
  ],
  firstPanel: [
    { session: 's1', panel: 'core', t: 2 },
    { session: 's2', panel: 'core', t: 20 },
    { session: 's5', panel: 'secondary', t: 9 },
  ],
});

/* ⚠ A NONCE, AND IT IS LOAD-BEARING. `import()` caches by URL and a data: URL is its own
 * content, so two renders built from identical source got the SAME module instance — and
 * `sql` is captured at module evaluation, which pinned every later render to the FIRST
 * fake. It did not error: the second and third cases simply re-rendered the first one's
 * data and two checks failed for a reason that had nothing to do with the page. The nonce
 * makes each render its own module graph. */
var nonce = 0;
async function render(rows, token, seen) {
  globalThis.__RD_FAKE_SQL = fakeSql(rows, seen);
  var ROOT = path.join(__dirname, '..');
  var mod = await loadEsm(ROOT, 'usage.js',
    { 'cfapi.js': fakeCfapi('// render ' + (++nonce) + '\n') });
  var url = new URL('https://example.invalid/dashboard?token=t&view=usage&days=30');
  var res = await mod.usagePage({ CF_ANALYTICS_TOKEN: 'x' }, url, token || 't');
  return res.text();
}

// Same idiom as `render()`, but with a caller-chosen query string (days/version) rather
// than the fixed days=30 above — needed to prove the version filter's own behaviour
// (#800), which `render()`'s hard-coded URL cannot exercise.
async function renderQS(rows, qs, seen) {
  globalThis.__RD_FAKE_SQL = fakeSql(rows, seen);
  var ROOT = path.join(__dirname, '..');
  var mod = await loadEsm(ROOT, 'usage.js',
    { 'cfapi.js': fakeCfapi('// render ' + (++nonce) + '\n') });
  var url = new URL('https://example.invalid/dashboard?token=t&view=usage' + qs);
  var res = await mod.usagePage({ CF_ANALYTICS_TOKEN: 'x' }, url);
  return res.text();
}

// ---------------------------------------------------------------- sessions.js (shares
// this file's ESM-loader/fake-sql idiom rather than inventing a second one; sessions.js
// has no dedicated runner of its own, and this repo's convention is one test idiom per
// query-fake shape, not one per source file).
function dispatchSessions(rows, q) {
  var asked = String(q);
  function has() {
    for (var i = 0; i < arguments.length; i++) if (asked.indexOf(arguments[i]) === -1) return false;
    return true;
  }
  var isDetail = asked.indexOf("blob4 = '") !== -1;
  if (has('WHERE double11 = 1')) return Promise.resolve(rows.bots || []);
  /* THE PRIMARY QUERY — sort-aware, playing the role of Analytics Engine itself rather
   * than a canned fixture, because the sort-actually-reorders check (#797.4) has to prove
   * the RENDERED order changes, and `start_asc`'s effect is entirely in the SQL `ORDER BY`
   * (sessions.js has no JS-side re-sort for the two start_* sorts — see its own header
   * comment). A fixture that ignored ASC/DESC here would let that specific defect through
   * silently: the page would render fine, just always in DESC order, and nothing above
   * this fake would ever notice. */
  if (!isDetail && has('GROUP BY session ORDER BY first_seen')) {
    var list = (rows.counts || []).slice();
    var asc = /ORDER BY first_seen ASC/.test(asked);
    list.sort(function (a, b) {
      var d = String(a.first_seen) < String(b.first_seen) ? -1
        : (String(a.first_seen) > String(b.first_seen) ? 1 : 0);
      return asc ? d : -d;
    });
    return Promise.resolve(list);
  }
  if (!isDetail && has("'session_start'", 'GROUP BY session, initial_state')) return Promise.resolve(rows.starts || []);
  // Device/country/referrer FOR DISPLAY — the "for display" query's own GROUP BY, distinct
  // from the one two lines up so the two cannot collide.
  if (!isDetail && has("'session_start'", 'GROUP BY session, device')) return Promise.resolve(rows.meta || []);
  // "Scrammed" — milestone:scram rows, one per session that ever scrammed.
  if (!isDetail && has("blob1 = 'milestone'", "blob5 = 'scram'")) return Promise.resolve(rows.scrams || []);
  // The two probes are DISTINCT floors (cfapi.js's COLUMNS_SINCE vs rollup.js's
  // OWN_COLUMNS_SINCE — sessions.js's own comment on why they are never shared), matched
  // on their own literal timestamps so a test can make one succeed and the other not —
  // the generic fallback below would answer both identically otherwise.
  if (!isDetail && has('SELECT count() AS n', 'timestamp >=', '2026-09-21')) {
    return Promise.resolve(rows.metaProbe || rows.probe || [{ n: 0 }]);
  }
  if (!isDetail && has('SELECT count() AS n', 'timestamp >=')) return Promise.resolve(rows.probe || [{ n: 0 }]);
  if (!isDetail && has('max(double', 'GROUP BY session')) return Promise.resolve(rows.elapsed || []);
  if (!isDetail && has("'session_end'")) return Promise.resolve(rows.ends || []);
  if (isDetail && has('SELECT count() AS n')) return Promise.resolve(rows.detailProbe || [{ n: 0 }]);
  if (isDetail && has('ORDER BY timestamp ASC')) return Promise.resolve(rows.detailRows || []);
  return Promise.resolve([]);
}

function mkSessionsRows(n) {
  var counts = [];
  for (var i = 0; i < n; i++) {
    counts.push({ session: 's' + i, first_seen: '2026-09-19 10:00:00',
                  last_seen: '2026-09-19 10:05:00', raw: 3, est: 3 });
  }
  return {
    counts: counts,
    starts: [{ session: 's0', initial_state: 'cold_shutdown', release: 'Alpha 1.7.0', plant: 'pwr2' }],
    probe: [{ n: 1 }],
    elapsed: [{ session: 's0', t_last: 42 }],
    ends: [{ session: 's0', last_panel: 'board', secs: 10 }],
    meta: [],
    scrams: [],
  };
}

/* Three sessions chosen so RECENCY order and DURATION order DISAGREE — a check that
 * happened to sort the same way regardless of the requested axis would still pass by
 * accident against a fixture where they agreed (#797.4). No `elapsed`/`ends` rows, so
 * each session's duration is purely the write span between first_seen and last_seen. */
function mkSortRows() {
  return {
    counts: [
      { session: 's_new', first_seen: '2026-09-19 11:00:00', last_seen: '2026-09-19 11:00:20', raw: 2, est: 2 },
      { session: 's_mid', first_seen: '2026-09-19 10:00:00', last_seen: '2026-09-19 10:08:20', raw: 2, est: 2 },
      { session: 's_old', first_seen: '2026-09-19 09:00:00', last_seen: '2026-09-19 09:00:50', raw: 2, est: 2 },
    ],
    starts: [], probe: [{ n: 0 }], elapsed: [], ends: [], meta: [], scrams: [],
  };
}

// Two sessions, one that scrammed once and one that never did — the minimum fixture the
// scram filter needs to prove it removes the non-matching session rather than the matching one.
function mkScramRows() {
  return {
    counts: [
      { session: 's_scrammed', first_seen: '2026-09-19 10:00:00', last_seen: '2026-09-19 10:00:05', raw: 1, est: 1 },
      { session: 's_clean', first_seen: '2026-09-19 09:00:00', last_seen: '2026-09-19 09:00:05', raw: 1, est: 1 },
    ],
    starts: [], probe: [{ n: 0 }], elapsed: [], ends: [], meta: [],
    scrams: [{ session: 's_scrammed', n: 1 }],
  };
}

async function renderSessionListQS(rows, qsStr, seen) {
  globalThis.__RD_FAKE_SQL = function (token, q) {
    if (seen) seen.push(String(q));
    try { return dispatchSessions(rows, q); } catch (e) { return Promise.reject(e); }
  };
  var ROOT = path.join(__dirname, '..');
  var mod = await loadEsm(ROOT, 'sessions.js',
    { 'cfapi.js': fakeCfapi('// sessions render ' + (++nonce) + '\n') });
  var url = new URL('https://example.invalid/dashboard?token=t&view=sessions' + qsStr);
  var res = await mod.sessionList({ CF_ANALYTICS_TOKEN: 'x' }, url);
  return res.text();
}

async function renderSessionList(rows, seen) {
  globalThis.__RD_FAKE_SQL = function (token, q) {
    if (seen) seen.push(String(q));
    try { return dispatchSessions(rows, q); } catch (e) { return Promise.reject(e); }
  };
  var ROOT = path.join(__dirname, '..');
  var mod = await loadEsm(ROOT, 'sessions.js',
    { 'cfapi.js': fakeCfapi('// sessions render ' + (++nonce) + '\n') });
  var url = new URL('https://example.invalid/dashboard?token=t&view=sessions&days=30');
  var res = await mod.sessionList({ CF_ANALYTICS_TOKEN: 'x' }, url);
  return res.text();
}

async function renderSessionDetail(rows, sid, seen) {
  globalThis.__RD_FAKE_SQL = function (token, q) {
    if (seen) seen.push(String(q));
    try { return dispatchSessions(rows, q); } catch (e) { return Promise.reject(e); }
  };
  var ROOT = path.join(__dirname, '..');
  var mod = await loadEsm(ROOT, 'sessions.js',
    { 'cfapi.js': fakeCfapi('// session detail render ' + (++nonce) + '\n') });
  var url = new URL('https://example.invalid/dashboard?token=t&view=session&sid=' + sid);
  var res = await mod.sessionDetail({ CF_ANALYTICS_TOKEN: 'x' }, url, sid);
  return res.text();
}

/* ------------------------------------------------------------------ the Playing page and the folds
 * of the Walkthroughs page (rebuilt 2026-12-23). `play(c)` runs every check through c, so that
 * --breaks can run it once per broken line and see the named check go red. */
var BREAK = null;
var REL = 'Alpha 1.7.10', DAY0 = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
function span(i, secs, tl) { var a = Date.parse(DAY0 + 'T16:00:00Z'), f = function (ms) { return new Date(ms).toISOString().slice(0, 19).replace('T', ' '); };
  return { session: 's' + i, first_seen: f(a), last_seen: f(a + secs * 1000), t_last: tl || 0 }; }
function playData() {
  var spans = [0, 30, 90, 200, 400, 400, 900, 2000, 5000, 100, 100].map(function (s, i) { return span(i, s); });
  spans.push(span(11, 10, 20000));                                     // the session clock is the longer
  return { spans: spans,
    releases: [{ release: 'Alpha 1.7.9', channel: 'public', last_seen: '2026-09-02 00:00:00', sessions: 9 }, { release: REL, channel: 'public', last_seen: '2026-09-09 00:00:00', sessions: 2 }],
    session_start: [{ k: 'hot_full_power', sessions: 11, n: 13 }, { k: 'davis_besse', sessions: 1, n: 1 }],
    command: ['scram', 'set_speed', 'set_rcp', 'rod_start', 'rod_stop', 'set_afw', 'set_hpi', 'latch_turbine', '<img src=x>', 'close_porv'].map(function (k, i) { return { k: k, sessions: 10 - i, n: 100 - i }; }),
    panel_open: [{ k: 'failures', sessions: 3, n: 4 }], failure_inject: [{ k: 'stuck_porv_open', sessions: 3, n: 5 }],
    plant_mode: [{ k: 3, sessions: 4, n: 4 }], milestone: [{ k: 'scram', sessions: 6, n: 6 }, { k: 'on_grid', sessions: 5, n: 5 }],
    parts: [{ ev: 'walkthrough_start', n: 4 }],
    refused: [{ action: 'reset_rps', code: '', presses: 10, refused: 6, sessions: 3 }, { action: 'reset_rps', code: 'hot', presses: 10, refused: 1, sessions: 1 }, { action: 'scram', code: '', presses: 9, refused: 0, sessions: 3 }],
    minute: [{ ev: 'command', session: 's1', k: 'set_rcp', t: 30 }, { ev: 'command', session: 's1', k: 'scram', t: 5 }, { ev: 'panel_open', session: 's2', k: 'failures', t: 9 }],
    hours: [{ s: 's1', h: DAY0 + ' 16:00:00', o: 1, p: 1 }, { s: 's2', h: DAY0 + ' 16:00:00', o: 1, p: 0 }] };
}
function playSql(d, seen, fail) {
  return function (_, q) {
    q = String(q); seen.push(q);
    if (fail && fail.test(q)) return Promise.reject(new Error('boom'));
    var m = /AS k, count\(DISTINCT blob4\) AS sessions, sum\(_sample_interval\) AS n\s+FROM \S+ WHERE blob1 = '(\w+)'/.exec(q);
    return Promise.resolve((m ? d[m[1]] : /double11 = 1/.test(q) ? d.bots : /GROUP BY release, channel/.test(q) ? d.releases
      : /AS first_seen, max\(timestamp\) AS last_seen, max\(double6\)/.test(q) ? d.spans : /double5 >= 0 AND double5 <= 60/.test(q) ? d.minute
        : /sumIf/.test(q) ? d.refused : /GROUP BY s, h/.test(q) ? d.hours : /'guided_start', 'mission_start', 'failure_inject', 'walk/.test(q) ? d.parts : []) || []);
  };
}
async function playPage(d, qs, seen, fail) {
  globalThis.__RD_FAKE_SQL = playSql(d, seen || [], fail);
  var mod = await loadEsm(path.join(__dirname, '..'), 'usage.js', { 'cfapi.js': fakeCfapi('// play ' + (++nonce) + '\n'),
    'analytics.js': 'export const fetchReleaseMarkers = async () => []; export const markersByDay = () => new Map();' });
  return (await mod.usagePage({ CF_ANALYTICS_TOKEN: 'x' }, new URL('https://example.invalid/dashboard?view=usage' + (qs || '')))).text();
}
async function play(c) {
  var seen = [], d = playData(), all = await playPage(d, '', seen);
  var sec = function (p, h) { var i = p.indexOf('<h2>' + h); return i < 0 ? '' : p.slice(i, p.indexOf('<div class="box">', i) < 0 ? undefined : p.indexOf('<div class="box">', i)); };
  var row = function (s, name) { var m = new RegExp('<span>' + name + '</span><span>([^<]*)</span>').exec(s); return m ? m[1] : null; };
  c('four questions, in order', /How do they start\?[^]*What do they use\?[^]*How long do they stay\?[^]*What goes wrong\?/.test(all));
  c('two charts over time, both with a table', (all.match(/data-reads=/g) || []).length === 2 && (all.match(/Every day as a table/g) || []).length === 2);
  c('played counts the visits that played, not those that only opened', /Visits that played 1&quot;/.test(sec(all, 'Visits that played')));
  c('the middle length of a day is in minutes', /: Minutes 5&quot;/.test(sec(all, 'Middle visit length')) === false && /: Minutes 3&quot;/.test(sec(all, 'Middle visit length')));
  var few = await playPage(Object.assign({}, d, { spans: d.spans.slice(0, 4) }), '');
  c('a day with few visits has no middle length and says so', /only 4 visits, too few/.test(few));
  c('under ten visits: a warning and no percentages', /Only 4 visits here/.test(few) && row(sec(few, 'Starting condition'), 'Full power') === '11');
  var len = sec(all, 'Visit length');
  c('a length of zero is its own row', row(len, 'No length recorded') === '1 (8 %)' && row(len, 'Under 1 minute') === '1 (8 %)');
  c('the session clock wins when it is longer', row(len, '3 hours or more') === '1 (8 %)');
  c('the middle visit is over every visit', /3m 20s <small>is the middle/.test(len));
  c('eight controls shown, the rest folded, by plain name', row(sec(all, 'Controls</h2>'), 'Trip the reactor') === '10 (83 %)' && /<summary>2 more<\/summary>/.test(sec(all, 'Controls</h2>')));
  c('nothing from the wire is markup', all.indexOf('<img src=x>') < 0 && all.indexOf('&lt;img src=x&gt;') > 0);
  var first = sec(all, 'The first control');
  c('the first control is the earliest one', row(first, 'Trip the reactor') === '1 (8 %)' && row(first, 'Coolant pumps') === null);
  c('touching nothing is counted', row(sec(all, 'Controls and panels touched'), 'Nothing') === '10 (83 %)');
  c('refusals add up per control and say of how many presses', row(sec(all, 'Commands the plant refused'), 'Reset the reactor trip') === '7 of 20 presses' && row(sec(all, 'Commands the plant refused'), 'Trip the reactor') === null);
  c('trips are counted in visits', row(sec(all, 'Trips'), 'The reactor tripped') === '6 (50 %)');
  c('a failure has its menu name', row(sec(all, 'Failures they'), 'PORV Stuck Open') === '3');
  c('versions are newest first by last event', all.indexOf('1.7.10 (2 visits)') > 0 && all.indexOf('1.7.10 (2 visits)') < all.indexOf('1.7.9 (9 visits)'));
  c('no walkthrough steps here', !/Drop-off|Step \d/.test(all) && /view=walkthroughs[^"]*">How far they get/.test(all));
  var ours = seen.filter(function (q) { return !/double11 = 1/.test(q) && !/first_seen, *$|min\(timestamp\) AS first_seen\s+FROM/.test(q); });
  c('test builds and website visits are left out of every read', ours.length >= 12 && ours.filter(function (q) { return /blob2 <> 'dev'/.test(q) && /'page_view', 'cta_click'/.test(q) && /blob4 <> ''/.test(q); }).length >= 12);
  var vs = [], ver = await playPage(d, '&version=' + encodeURIComponent(REL + '|public') + '&days=7', vs);
  var narrowed = vs.filter(function (q) { return q.indexOf("blob3 = '" + REL + "' AND blob2 = 'public'") > 0; }).length;
  c('a picked version narrows every read but the version list', narrowed === 11, narrowed + ' of ' + vs.length);
  c('the version form keeps the range', /name="days" value="7"/.test(ver) && /1\.7\.10\|public" selected/.test(ver));
  var none = await playPage(Object.assign({}, d, { spans: [] }), '&version=nope');
  c('an unknown version shows nothing, never all versions', /No visits to the simulator in the last 30 days on version nope/.test(none));
  var bots = []; await playPage(Object.assign({}, d, { bots: [{ s: 'robot1' }] }), '', bots);
  c('bots are left out', bots.filter(function (q) { return /NOT IN \('robot1'\)/.test(q); }).length >= 12);
  var bad = await playPage(d, '', [], /'milestone'/);
  c('one failed read costs its own box and is not a zero', /Trips could not be read\. This is not a zero/.test(bad) && row(sec(bad, 'Controls</h2>'), 'Trip the reactor') === '10 (83 %)');
  var lost = await playPage(d, '', [], /AS first_seen, max\(timestamp\) AS last_seen/);
  c('without the lengths, no share is made up', row(sec(lost, 'Controls</h2>'), 'Trip the reactor') === '10' && !/Nothing<\/span>/.test(lost));
  var old = await playPage(d, '&from=2026-01-01');
  c('a range past 90 days says what is kept', /kept for 90 days, so nothing before \w+ \d/.test(old) && !/kept for 90 days/.test(all));

  /* details.js, on plain rows */
  globalThis.__RD_FAKE_SQL = function () { return Promise.resolve([]); };
  var D = await loadEsm(path.join(__dirname, '..'), 'details.js', { 'cfapi.js': fakeCfapi('// det ' + (++nonce) + '\n'),
    'analytics.js': 'export const fetchReleaseMarkers = 0; export const markersByDay = 0;' });
  var X = { steps: [{ ev: 'walkthrough_step', rel: 'v', k: 'w:0:auto', step: 0, s: 3, n: 4 }, { ev: 'walkthrough_step', rel: 'v', k: 'w:0:overtaken', step: 0, s: 1, n: 1 },
    { ev: 'walkthrough_rewind', rel: 'v', k: 'w:2', step: 2, s: 2, n: 5 }, { ev: 'walkthrough_rewind', rel: 'old', k: 'w:2', step: 2, s: 9, n: 9 }],
    ends: [{ rel: 'v', k: 'w:stopped', s: 2 }, { rel: 'v', k: 'w:complete', s: 7 }],
    rows: [['a', '00'], ['a', '03'], ['b', '01']].map(function (r) { return { rel: 'v', s: r[0], k: 'davis_besse:' + r[1] }; }),
    beats: [['opener_beat', 'a', '00', '1'], ['opener_beat', 'a', '01', '2'], ['opener_beat', 'a', '03', '2'], ['opener_beat', 'b', '05', '3'], ['mission_complete', 'b', null, '4'], ['mission_abandon', 'a', null, '4']]
      .map(function (r) { return { ev: r[0], rel: 'v', s: r[1], k: 'opener_pwr2_hfp' + (r[2] ? ':' + r[2] : ''), seconds: 60, t: r[3] }; }) };
  var w = D.walkthroughDetails(X, 'w', 'v'), wf = D.walkthroughFold(w), sf = D.scenarioFold(X, 'davis_besse', 'v', 3), lf = D.lessonFold(X, 'opener_pwr2_hfp', 'v', 2);
  c('rewinds: of this version only, steps from 1', row(wf, 'Step 3') === '5' && /Rewound here 5 times, in 2 visits/.test(D.stepNote(w.at.get(2))));
  c('check-offs by kind, in words', /by the plant itself 4, the plant had moved past it 1/.test(D.stepNote(w.at.get(0))));
  c('how unfinished visits ended', row(wf, 'Closed the walkthrough') === '2' && row(wf, 'Left the page') === '0');
  c('a scenario visit counts once, at its furthest row', row(sf, 'No row checked') === '1 of 3' && /4\. The reactor trips/.test(sf.split('Visits that saw')[0]) && (sf.split('Visits that saw')[0].match(/class="rk"/g) || []).length === 3);
  c('a lesson stops at the latest part, finishers left out', row(lf.split('Visits that reached')[0], 'Part 4 \\(o2_watch\\)') === '1' && (lf.split('Visits that reached')[0].match(/class="rk"/g) || []).length === 1);
}
var BREAKS = [
  ['usage.js', '<h2>What goes wrong?</h2>', '<h2>Other</h2>', 'four questions'],
  ['charts.js', 'Every day as a table', 'Table', 'two charts'],
  ['usage.js', '[p ? p.played : null]', '[p ? p.opened : null]', 'played counts'],
  ['usage.js', 'quantile(v, 0.5) / 60', 'quantile(v, 0.9) / 60', 'the middle length of a day'],
  ['usage.js', 'const DAY_MIN = 5', 'const DAY_MIN = 1', 'a day with few'],
  ['usage.js', 'const SMALL_SAMPLE = 10', 'const SMALL_SAMPLE = 0', 'under ten visits'],
  ['usage.js', 'known.filter((s) => s < b.max', 'secs.filter((s) => s < b.max', 'a length of zero'],
  ['usage.js', 'num(r.t_last)) };', '0) };', 'the session clock'],
  ['usage.js', 'at(0.5) + \' <small>', 'at(0.6) + \' <small>', 'the middle visit is'],
  ['usage.js', 'const SHOWN = 8', 'const SHOWN = 80', 'eight controls'],
  ['charts.js', "'<div class=\"rk\"><div><span>' + esc(r.name)", "'<div class=\"rk\"><div><span>' + r.name", 'nothing from the wire'],
  ['usage.js', 'if (!m.has(s) || num(r.t) < m.get(s).t)', 'if (!m.has(s))', 'the first control'],
  ['usage.js', 'Math.max(0, total - v.touched.size)', '0', 'touching nothing'],
  ['usage.js', 'o.refused += num(r.refused);', 'o.refused = num(r.refused);', 'refusals add up'],
  ['usage.js', "['scram', 'core_damage'].map((k) => ({ name: WRONG[k], n:", "['scram', 'core_damage'].map((k) => ({ name: WRONG[k], n: 1 +", 'trips are counted'],
  ['usage.js', 'return FAILURE_NAMES[id] ||', 'return', 'a failure has'],
  ['usage.js', '.sort((a, b) => b.at - a.at)', '.sort((a, b) => (a.release < b.release ? 1 : -1))', 'versions are newest'],
  ['usage.js', 'href="?view=walkthroughs', 'href="?view=x', 'no walkthrough steps'],
  ['usage.js', '${since}${SIM_ROWS}${bots.where}', '${since}${bots.where}', 'test builds'],
  ['usage.js', "mission_start', 'failure_inject', 'walkthrough_rewind', 'feedback_open', 'rating')\n      AND ${where}", "mission_start', 'failure_inject', 'walkthrough_rewind', 'feedback_open', 'rating')\n      AND ${everyone}", 'a picked version'],
  ['usage.js', "+ rangeFields(range)", '', 'the version form'],
  ['usage.js', 'if (total === 0) return', 'if (false) return', 'an unknown version'],
  ['usage.js', '${SIM_ROWS}${bots.where}`', '${SIM_ROWS}`', 'bots are left out'],
  ['usage.js', "(r.err ? failed(what, r) : draw(r.v))", "draw(r.v || [])", 'one failed read'],
  ['usage.js', 'const total = lengths.v ? lengths.v.length : null', 'const total = lengths.v ? lengths.v.length : 99', 'without the lengths'],
  ['usage.js', '+ keptNote(range, today)', '', 'a range past 90'],
  ['details.js', "if (p[0] !== id || String(r.rel) !== rel) return;\n    if (!at", "if (p[0] !== id) return;\n    if (!at", 'rewinds: of this'],
  ['details.js', "(p[2] || '', num(r.n)", "(p[1] || '', num(r.n)", 'check-offs by kind'],
  ['details.js', "at.get(i).by.push([p[2]", "at.get(i).by.push([p[1]", 'check-offs by kind'],
  ['details.js', "ends[p[1]] += num(r.s)", "ends.left += num(r.s)", 'how unfinished'],
  ['details.js', 'if (!best.has(s) || i > best.get(s))', 'if (!best.has(s))', 'a scenario visit'],
  ['details.js', '(at === c.at && i > c.i)', 'false', 'a lesson stops'],
].filter(function (b) { return b[1].indexOf("(p[2] || ''") !== 0; });
// One process per broken line (every load makes a new module graph that is never freed), two at a time.
async function breaks() {
  var at = process.argv[process.argv.indexOf('--breaks') + 1];
  if (at !== undefined) {
    BREAK = BREAKS[at]; BREAK.hit = 0; var red = [];
    try { await play(function (n, v) { if (!v) red.push(n); }); } catch (e) { red.push('CRASH ' + e.message); }
    var good = BREAK.hit && red.some(function (n) { return n.indexOf(BREAK[3]) === 0; });
    if (!good) console.log('NOT RED: ' + BREAK[3] + ' hit=' + BREAK.hit + ' red=' + red.join(' | ').slice(0, 200));
    process.exit(good ? 0 : 1);
  }
  var next = 0, ok = 0;
  async function lane() {
    while (next < BREAKS.length) {
      var i = next++;
      await new Promise(function (done) { require('child_process').execFile(process.execPath, [__filename, '--breaks', String(i)], function (e, out) { if (e) console.log(out.slice(0, 300)); else ok++; done(); }); });
    }
  }
  await Promise.all([lane(), lane()]);
  console.log(ok + ' of ' + BREAKS.length + ' broken lines seen red by their own check'); process.exit(ok === BREAKS.length ? 0 : 1);
}

(async function main() {
  if (process.argv.indexOf('--breaks') >= 0) return breaks();
  head('1. the Playing page, and the folds of the Walkthroughs page');
  await play(ck);

  /* -------------------------------------------------- 12. sessions.js: the dev channel */
  head('12. sessions.js excludes the dev channel on every query (defect 3, #791)');
  var seenS = [];
  await renderSessionList(mkSessionsRows(3), seenS);
  ck('at least 5 queries were issued (counts, starts, elapsed probe, elapsed, ends)',
    seenS.length >= 5, seenS.length + ' queries seen: ' + seenS.map(function (q) { return q.slice(0, 40); }).join(' || '));
  var noDevS = seenS.filter(function (q) { return q.indexOf("blob2 <> 'dev'") === -1; });
  ck('every one of them excludes the dev channel',
    noDevS.length === 0, noDevS.length + ' missing it: ' + noDevS.join(' || ').slice(0, 300));

  var seenD = [];
  await renderSessionDetail({ detailProbe: [{ n: 1 }],
    detailRows: [{ timestamp: '2026-09-19 10:00:00', event: 'command', key: 'scram' }] },
    'abc123-defg5678', seenD);
  ck('sessionDetail()\'s two queries exclude the dev channel too',
    seenD.length >= 2 && seenD.every(function (q) { return q.indexOf("blob2 <> 'dev'") !== -1; }),
    seenD.join(' || ').slice(0, 300));

  /* --------------------------------------------------- 13. sessions.js: session clock */
  head('13. sessions.js reads the SESSION clock (double6), not the PAGE clock (defect 4)');
  var elapsedS = seenS.filter(function (q) { return /max\(double\d+\) AS t_last/.test(q); });
  ck('the elapsed-clock query names double6, never double5',
    elapsedS.length === 1 && /max\(double6\)/.test(elapsedS[0]) && !/max\(double5\)/.test(elapsedS[0]),
    elapsedS.join(' | '));

  /* --------------------------------------------------- 14. sessions.js: the 100-cap */
  head('14. sessions.js says when the 100-session cap truncated the list (defect 5, #791)');
  var full100 = await renderSessionList(mkSessionsRows(100), []);
  ck('a full page of 100 sessions gets a truncation note',
    /Showing the most recent 100 sessions/.test(full100));
  var short3 = await renderSessionList(mkSessionsRows(3), []);
  ck('...and a short page does not', full100.indexOf('Showing the most recent') !== -1
    && short3.indexOf('Showing the most recent') === -1);

  /* ---------------------------------------- 14.1 sessions.js: sort by start time (#797.4) */
  head('14.1 sessions.js: sort by start time actually reorders (#797.4)');
  /* `mkSortRows` is chosen so recency order and duration order DISAGREE (s_mid started
   * in the middle but ran longest) — a check that passed either way by accident is worth
   * nothing here. Asserted on the RENDERED page, not the SQL text (the requirement): the
   * fake `dispatchSessions` plays Analytics Engine and actually honours `ORDER BY
   * first_seen ASC/DESC`, so if sessions.js stopped sending the right direction the
   * fixture's own order would leak through unchanged and this would catch it. */
  var pageNewestFirst = await renderSessionListQS(mkSortRows(), '&days=30&sort=start_desc');
  var pageOldestFirst = await renderSessionListQS(mkSortRows(), '&days=30&sort=start_asc');
  function orderIdx(page, ids) { return ids.map(function (id) { return page.indexOf('sid=' + id); }); }
  var newestOrder = orderIdx(pageNewestFirst, ['s_new', 's_mid', 's_old']);
  var oldestOrder = orderIdx(pageOldestFirst, ['s_old', 's_mid', 's_new']);
  ck('default (Newest first) renders s_new, s_mid, s_old in that order',
    newestOrder[0] < newestOrder[1] && newestOrder[1] < newestOrder[2], newestOrder.join(','));
  ck('Oldest first renders s_old, s_mid, s_new in that order — the OPPOSITE order',
    oldestOrder[0] < oldestOrder[1] && oldestOrder[1] < oldestOrder[2], oldestOrder.join(','));
  ck('...and it is a real reversal, not the same order read backwards by the test',
    pageNewestFirst.indexOf('sid=s_new') < pageOldestFirst.indexOf('sid=s_new'));

  /* ------------------------------------------- 14.2 sessions.js: sort by duration (#797.4) */
  head('14.2 sessions.js: sort by duration actually reorders — "show me the longest" (#797.4)');
  // s_mid = 500s (08:20 span), s_old = 50s, s_new = 20s — write-span only, no elapsed clock.
  var pageLongest = await renderSessionListQS(mkSortRows(), '&days=30&sort=dur_desc');
  var pageShortest = await renderSessionListQS(mkSortRows(), '&days=30&sort=dur_asc');
  var longestOrder = orderIdx(pageLongest, ['s_mid', 's_old', 's_new']);
  var shortestOrder = orderIdx(pageShortest, ['s_new', 's_old', 's_mid']);
  ck('Longest first renders s_mid (500s), s_old (50s), s_new (20s) in that order',
    longestOrder[0] < longestOrder[1] && longestOrder[1] < longestOrder[2], longestOrder.join(','));
  ck('Shortest first renders the OPPOSITE order: s_new, s_old, s_mid',
    shortestOrder[0] < shortestOrder[1] && shortestOrder[1] < shortestOrder[2], shortestOrder.join(','));
  ck('the longest session shows its actual duration ("8m 20s")', pageLongest.indexOf('8m 20s') !== -1);

  /* --------------------------------- 14.3 sessions.js: every param survives (#797.4) */
  head('14.3 sessions.js: sort links and the filter form preserve days + the active filter');
  var page7 = await renderSessionListQS(mkSortRows(), '&days=7&sort=dur_desc&device=mobile');
  ck('the filter form\'s hidden days field carries the ACTUAL window (7)',
    page7.indexOf('<input type="hidden" name="days" value="7">') !== -1);
  ck('a sort link (Newest first) carries days=7 AND the active device filter forward',
    page7.indexOf('href="?view=sessions&days=7&sort=start_desc&device=mobile"') !== -1);
  ck('the ACTIVE sort (Longest first) is bolded, not a link',
    /<b>Longest first<\/b>/.test(page7));

  /* ------------------------------------------- 14.4 sessions.js: a filter reaches the query */
  head('14.4 sessions.js: device/country/referrer filters reach the primary query (#797.4)');
  var seenDevice = [];
  await renderSessionListQS(mkSortRows(), '&days=30&device=mobile', seenDevice);
  ck('the device filter appears in the primary query as blob13',
    seenDevice.some(function (q) { return q.indexOf("blob13 = 'mobile'") !== -1; }));
  ck('...guarded by the 2026-09-20 column floor (OWN_COLUMNS_SINCE)',
    seenDevice.some(function (q) { return q.indexOf("blob13 = 'mobile'") !== -1
      && q.indexOf('2026-09-21') !== -1; }));
  var seenCountry = [];
  await renderSessionListQS(mkSortRows(), '&days=30&country=US', seenCountry);
  ck('the country filter appears in the primary query as blob11',
    seenCountry.some(function (q) { return q.indexOf("blob11 = 'US'") !== -1; }));
  var seenUnknownCountry = [];
  await renderSessionListQS(mkSortRows(), '&days=30&country=unknown', seenUnknownCountry);
  ck('"unknown" country filters on the empty string, not the literal word',
    seenUnknownCountry.some(function (q) { return q.indexOf("blob11 = ''") !== -1; }));
  var seenRef = [];
  await renderSessionListQS(mkSortRows(), '&days=30&ref=external', seenRef);
  ck('the referrer-kind filter appears in the primary query as blob10',
    seenRef.some(function (q) { return q.indexOf("blob10 = 'external'") !== -1; }));
  var seenNone = [];
  await renderSessionListQS(mkSortRows(), '&days=30', seenNone);
  ck('with no filter selected, no query names blob13/blob11/blob10 at all',
    seenNone.every(function (q) { return q.indexOf('blob13 =') === -1 && q.indexOf('blob10 =') === -1
      && q.indexOf('blob11 =') === -1; }));

  /* --------------------------- 14.5 sessions.js: window survives sort + filter TOGETHER */
  head('14.5 sessions.js: the day window survives a sort change AND a filter change at once');
  var seenBoth = [];
  var pageBoth = await renderSessionListQS(mkSortRows(),
    '&days=14&sort=dur_asc&country=US&scram=yes', seenBoth);
  /* 14 whole Eastern days since 2026-12-23: a clause with a start and an end, not a rolling INTERVAL. */
  var spanDays = function (q) { var m = /timestamp >= toDateTime\('([^']+)'\) AND timestamp < toDateTime\('([^']+)'\)/.exec(q); return m ? Math.round((Date.parse(m[2] + 'Z') - Date.parse(m[1] + 'Z')) / 86400000) : 0; };
  ck('the primary query carries the 14-day window',
    seenBoth.some(function (q) { return spanDays(q) === 14; }));
  ck('the filter form\'s hidden days field reads 14, not the 30-day default',
    pageBoth.indexOf('<input type="hidden" name="days" value="14">') !== -1);
  ck('a sort link carries the 14-day window AND the active country + scram filters',
    pageBoth.indexOf('href="?view=sessions&days=14&sort=dur_desc&country=US&scram=yes"') !== -1);

  /* -------------------------------------------------- 14.6 sessions.js: sort-aware cap note */
  head('14.6 sessions.js: the truncation note names WHICH 100 sessions it is showing (#797.4)');
  var capOldest = await renderSessionListQS(mkSessionsRows(100), '&days=30&sort=start_asc');
  ck('sorted oldest-first, the note says OLDEST, not "most recent"',
    /Showing the OLDEST 100 sessions/.test(capOldest) && capOldest.indexOf('most recent') === -1);
  var capDur = await renderSessionListQS(mkSessionsRows(100), '&days=30&sort=dur_desc');
  ck('sorted by duration, the note says the sort applies WITHIN the fetched 100',
    /sorted by duration/.test(capDur) && /within that set/.test(capDur));
  var capFiltered = await renderSessionListQS(mkSessionsRows(100), '&days=30&device=mobile');
  ck('with a filter active and the cap hit, the note says so',
    capFiltered.indexOf('matching this filter') !== -1);
  var capShort = await renderSessionListQS(mkSessionsRows(3), '&days=30&sort=start_asc');
  ck('under the cap, no truncation note at all regardless of sort',
    capShort.indexOf('Showing the') === -1);

  /* ------------------------------------------------------- 14.7 sessions.js: scram filter */
  head('14.7 sessions.js: "scrammed" filters sessions without a second query round (#797.4)');
  var seenScram = [];
  var pageAny = await renderSessionListQS(mkScramRows(), '&days=30', seenScram);
  ck('unfiltered, both sessions render',
    pageAny.indexOf('sid=s_scrammed') !== -1 && pageAny.indexOf('sid=s_clean') !== -1);
  var pageYes = await renderSessionListQS(mkScramRows(), '&days=30&scram=yes');
  ck('scram=yes keeps the scrammed session and drops the clean one',
    pageYes.indexOf('sid=s_scrammed') !== -1 && pageYes.indexOf('sid=s_clean') === -1);
  var pageNo = await renderSessionListQS(mkScramRows(), '&days=30&scram=no');
  ck('scram=no keeps the clean session and drops the scrammed one',
    pageNo.indexOf('sid=s_clean') !== -1 && pageNo.indexOf('sid=s_scrammed') === -1);
  ck('the "scrammed" milestone query never issues a query per already-fetched session — one query total',
    seenScram.filter(function (q) { return q.indexOf("blob5 = 'scram'") !== -1; }).length === 1);

  /* --------------------------------------- 14.8 sessions.js: device/country/referrer shown */
  head('14.8 sessions.js: a card shows its own device/country/referrer');
  var METogo = {
    counts: [{ session: 's_meta', first_seen: '2026-09-19 10:00:00', last_seen: '2026-09-19 10:00:05', raw: 1, est: 1 }],
    starts: [], probe: [{ n: 0 }], metaProbe: [{ n: 1 }], elapsed: [], ends: [],
    meta: [{ session: 's_meta', device: 'mobile', country: 'US', ref_kind: 'external' }],
    scrams: [],
  };
  var pageMeta = await renderSessionListQS(METogo, '&days=30');
  ck('the card shows the device, country and referrer kind for its own session',
    pageMeta.indexOf('mobile') !== -1 && pageMeta.indexOf('>US<') !== -1
    && pageMeta.indexOf('external') !== -1);

  /* THE BEAT-NAME COPY vs THE AUTHORED OPENER. usage.js cannot load scenarios/, so it keeps a
   * copy; a reordered or renamed beat would silently relabel every historical row. */
  globalThis.RD = globalThis.RD || {};
  require(path.join(__dirname, '..', 'scenarios', 'opener_pwr2_hfp.js'));
  globalThis.__RD_FAKE_SQL = function () { return Promise.resolve([]); };
  var umod = await loadEsm(path.join(__dirname, '..'), 'usage.js',
    { 'cfapi.js': fakeCfapi('// names ' + (++nonce) + '\n') });
  var authored = Object.keys(RD.OPENERS || {}).sort();
  ck('OPENER_BEATS covers every authored opener', authored.length > 0
    && JSON.stringify(Object.keys(umod.OPENER_BEATS).sort()) === JSON.stringify(authored),
    authored.join(','));
  ck('...and each copy matches the authored beat list exactly', authored.every(function (id) {
    return JSON.stringify(umod.OPENER_BEATS[id]) === JSON.stringify(RD.OPENERS[id].beats.map(function (x) { return x.id; }));
  }));

  /* THE COPIES vs THE AUTHORED CONTENT. usage.js cannot load scenarios/ or layers/. */
  ['start_tmi2', 'start_davis_besse', 'start_sbloca', 'start_slb_outside', 'start_slb_inside'].forEach(function (f) {
    require(path.join(__dirname, '..', 'scenarios', f + '.js'));
  });
  var starts = RD.FREE_PLAY_STARTS || {};
  var listed = Object.keys(starts).filter(function (id) { return starts[id].list; }).sort();
  var copy = {};
  listed.forEach(function (id) { var rws = []; starts[id].list.parts.forEach(function (p) { p.rows.forEach(function (r) { rws.push(r[1]); }); });
    copy[id] = { title: starts[id].list.title, rows: rws }; });
  ck('GUIDED_STARTS covers every guided start with a list (' + listed.length + ')', listed.length >= 5
    && JSON.stringify(Object.keys(umod.GUIDED_STARTS).sort()) === JSON.stringify(listed), Object.keys(umod.GUIDED_STARTS).join(','));
  ck('...and each title and row text matches the authored list exactly (on drift: node tools/gen_guided_starts.js)', listed.every(function (id) {
    return JSON.stringify(umod.GUIDED_STARTS[id]) === JSON.stringify(copy[id]); }),
    listed.filter(function (id) { return JSON.stringify(umod.GUIDED_STARTS[id]) !== JSON.stringify(copy[id]); }).join(','));
  require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_config.js'));
  require(path.join(__dirname, '..', 'layers', 'control', 'pwr_control.js'));
  var FL = (RD.PWR_PROTECTION || {}).failures || {};
  var menu = Object.keys(FL).filter(function (id) { return !FL[id].scripted_only; }).sort();
  ck('FAILURE_NAMES is the Inject Failure menu exactly (' + menu.length + ' ids, display names)', menu.length >= 20
    && JSON.stringify(Object.keys(umod.FAILURE_NAMES).sort()) === JSON.stringify(menu)
    && menu.every(function (id) { return umod.FAILURE_NAMES[id] === FL[id].display; }),
    menu.filter(function (id) { return umod.FAILURE_NAMES[id] !== FL[id].display; }).join(','));

  console.log('\n' + BOLD + (nFail ? RED + 'FAIL' : GREEN + 'PASS') + RST
    + '  ' + nPass + ' passed, ' + nFail + ' failed'
    + (INJECT ? '  ' + BOLD + '(--inject: failures are the POINT)' + RST : ''));
  console.log(BOLD + '\nUSAGE PAGE: ' + (nFail ? RED + 'FAIL' : GREEN + 'OK') + RST
    + '  ' + nPass + 'passed ' + nFail + 'failed ' + (nPass + nFail) + 'checks\n');
  process.exit(nFail ? 1 : 0);
}()).catch(function (e) {
  console.error(RED + 'RUNNER ERROR' + RST, e && e.stack || e);
  process.exit(2);
});
