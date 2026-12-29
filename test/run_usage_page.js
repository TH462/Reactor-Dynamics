/*
 * run_usage_page.js — the Playing and Visits one by one pages of the ops dashboard (#674).
 *
 *   node test/run_usage_page.js
 *   node test/run_usage_page.js --breaks     # every broken line, each seen red by its own check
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

/* ------------------------------------------------------------------ the Playing page and the folds
 * of the Walkthroughs page (rebuilt 2026-12-23). `play(c)` runs every check through c, so that
 * --breaks can run it once per broken line and see the named check go red. */
var BREAK = null;
var SHORT0 = '';
var REL = 'Alpha 1.7.10', DAY0 = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
function span(i, secs, tl) { var a = Date.parse(DAY0 + 'T16:00:00Z'), f = function (ms) { return new Date(ms).toISOString().slice(0, 19).replace('T', ' '); };
  return { session: 's' + i, first_seen: f(a), last_seen: f(a + secs * 1000), t_first: 0, t_last: tl || 0 }; }
function playData() {
  var spans = [0, 30, 90, 200, 400, 400, 900, 2000, 5000, 100, 100].map(function (s, i) { return span(i, s); });
  spans.push(span(11, 10, 20000));                                     // the session clock is the longer
  spans[1].t_first = 5000000; spans[1].t_last = 5000030;               // a tab that was open for weeks before the first row here
  var st = function (s, event, key, sim, t, mode) { return { s: s, event: event, key: key, sim: sim, t: t, mode: mode || 0 }; };
  return { spans: spans,
    releases: [{ release: 'Alpha 1.7.9', channel: 'public', last_seen: '2026-09-02 00:00:00', sessions: 9 }, { release: REL, channel: 'public', last_seen: '2026-09-09 00:00:00', sessions: 2 }],
    session_start: [{ k: 'hot_full_power', sessions: 11, n: 13 }, { k: 'davis_besse', sessions: 1, n: 1 }],
    command: ['scram', 'set_speed', 'set_rcp', 'rods', 'set_steam_dump', 'set_afw', 'set_hpi', 'latch_turbine', '<img src=x>', 'close_porv'].map(function (k, i) { return { k: k, sessions: 10 - i, n: 100 - i }; }),
    rods: [{ k: 'rod_start', sessions: 6, n: 40 }, { k: 'rod_nudge', sessions: 5, n: 57 }],
    panel_open: [{ k: 'failures', sessions: 3, n: 4 }], news: [{ k: 'news_fold:fine:lg', n: 3 }, { k: 'news_fold:coarse:xs', n: 2 }, { k: 'news_tour:fine:lg', n: 1 }], save_use: [{ k: 'saved', sessions: 4, n: 6 }, { k: 'continue_free_day', sessions: 2, n: 2 }, { k: 'file_other_plant', sessions: 1, n: 1 }], failure_inject: [{ k: 'stuck_porv_open', sessions: 3, n: 5 }, { k: 'instr.drift.pzr_level', sessions: 1, n: 1 }],
    /* s1 loads a plant (grid and Mode 5 at once), then trips it 3 plant seconds later with SCRAM. s2 reaches Mode 4 and the grid itself, and rewinds
     * into Mode 1. s3 opens a saved plant that had tripped. s4 trips by itself, at high speed late in the visit. s5: a client without the visit clock. */
    states: [st('s1', 'milestone', 'on_grid', 0, 30), st('s1', 'plant_mode', '', 0, 30, 5), st('s1', 'command', 'scram', 0, 40), st('s1', 'milestone', 'scram', 3, 40), st('s1', 'plant_mode', '', 3, 40, 3),
      st('s2', 'plant_mode', '', 900, 100, 4), st('s2', 'milestone', 'on_grid', 2000, 200), st('s2', 'command', 'rewind_to_step', 0, 300), st('s2', 'plant_mode', '', 700, 301, 1),
      st('s3', 'milestone', 'scram', 80000, 2), st('s4', 'milestone', 'scram', 9000, 60), st('s4', 'plant_mode', '', 9000, 60, 3), st('s5', 'milestone', 'scram', 500, -1)],
    parts: [{ part: 'walkthrough', n: 4 }, { part: 'feedback', n: 1 }, { part: 'save', n: 6 }, { part: '', n: 12 }],
    firsts: [{ part: 'walkthrough', first_seen: '2026-01-01 00:00:00' }, { part: 'feedback', first_seen: DAY0 + ' 16:00:20' }, { part: 'save', first_seen: DAY0 + ' 16:00:20' }], named: [{ first_seen: DAY0 + ' 16:02:00' }],
    refused: [{ action: 'reset_rps', code: '', presses: 10, refused: 6, sessions: 3 }, { action: 'reset_rps', code: 'hot', presses: 10, refused: 1, sessions: 1 }, { action: 'scram', code: '', presses: 9, refused: 0, sessions: 3 }],
    minute: [{ ev: 'command', session: 's1', k: 'set_rcp', t: 30 }, { ev: 'command', session: 's1', k: 'scram', t: 5 }, { ev: 'panel_open', session: 's2', k: 'failures', t: 9 }, { ev: 'command', session: 's3', k: 'rod_nudge', t: 9 }, { ev: 'command', session: 's4', k: 'rod_start', t: 9 }],
    hours: [{ s: 's1', h: DAY0 + ' 16:00:00', o: 1, p: 1 }, { s: 's2', h: DAY0 + ' 16:00:00', o: 1, p: 0 }] };
}
function playSql(d, seen, fail) {
  return function (_, q) {
    q = String(q); seen.push(q);
    if (fail && fail.test(q)) return Promise.reject(new Error('boom'));
    var m = /AS k, count\(DISTINCT blob4\) AS sessions, sum\(_sample_interval\) AS n\s+FROM \S+ WHERE blob1 = '(\w+)'/.exec(q);
    if (/blob1 = 'cta_click' AND blob5 LIKE 'news_%'/.test(q)) return Promise.resolve(/'page_view'/.test(q) ? [] : d.news || []);
    return Promise.resolve((m ? d[m[1]] : /AS part, min\(/.test(q) ? d.firsts : /AS part, count/.test(q) ? d.parts : /SELECT min\(timestamp\)/.test(q) ? d.named
      : /AS mode, double2 AS sim/.test(q) ? d.states : /sumIf\(_sample_interval, blob5 <> 'rod_stop'\)/.test(q) ? (/if\(blob5 IN/.test(q) ? d.command : d.rods) : /double11 = 1/.test(q) ? d.bots : /GROUP BY release, channel/.test(q) ? d.releases
      : /AS first_seen, max\(timestamp\) AS last_seen, /.test(q) ? d.spans : /double5 >= 0 AND double5 <= 60/.test(q) ? d.minute
        : /sumIf/.test(q) ? d.refused : /GROUP BY s, h/.test(q) ? d.hours : []) || []);
  };
}
async function playPage(d, qs, seen, fail) {
  globalThis.__RD_FAKE_SQL = playSql(d, seen || [], fail);
  var mod = await loadEsm(path.join(__dirname, '..'), 'usage.js', { 'cfapi.js': fakeCfapi('// play ' + (++nonce) + '\n'),
    'analytics.js': 'export const fetchReleaseMarkers = async () => []; export const markersByDay = () => new Map();' });
  return (await mod.usagePage({ CF_ANALYTICS_TOKEN: 'x' }, new URL('https://example.invalid/dashboard?view=usage' + (qs || '')))).text();
}
async function play(c) {
  SHORT0 = new Date(DAY0 + 'T16:02:00Z').toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
  var seen = [], d = playData(), all = await playPage(d, '', seen);
  var sec = function (p, h) { var i = p.indexOf('<h2>' + h); return i < 0 ? '' : p.slice(i, p.indexOf('<div class="box">', i) < 0 ? undefined : p.indexOf('<div class="box">', i)); };
  var row = function (s, name) { var m = new RegExp('<span>' + name + '</span><span>([^<]*)</span>').exec(s); return m ? m[1] : null; };
  c('four questions, in order', /How do they start\?[^]*What do they use\?[^]*How long do they stay\?[^]*What goes wrong\?/.test(all));
  c('two charts over time, both with a table', (all.match(/data-reads=/g) || []).length === 2 && (all.match(/Every day as a table/g) || []).length === 2);
  c('played counts the visits that played, not those that only opened', /Visits that played 1&quot;/.test(sec(all, 'Visits that played')));
  c('the middle length of a day is in minutes', /: Minutes 5/.test(sec(all, 'Middle visit length')) === false && /: Minutes 3\.3&quot;/.test(sec(all, 'Middle visit length')));
  var few = await playPage(Object.assign({}, d, { spans: d.spans.slice(0, 4) }), '');
  c('a day with few visits has no middle length and says so', /only 4 visits, too few/.test(few));
  c('under ten visits: a warning and no percentages', /Only 4 visits here/.test(few) && row(sec(few, 'Starting condition'), 'Full power') === '11');
  var len = sec(all, 'Visit length');
  c('a length of zero is its own row', row(len, 'No length recorded') === '1 (8 %)' && row(len, 'Under 1 minute') === '1 (8 %)');
  c('time before the first simulator event is not in the length', !/138\d+h/.test(len) && row(len, '3 hours or more') === '1 (8 %)' && row(len, 'Under 1 minute') === '1 (8 %)');
  c('the session clock wins when it is longer', row(len, '3 hours or more') === '1 (8 %)');
  c('the middle visit is over every visit', /3m 20s <small>is the middle/.test(len));
  c('eight controls shown, the rest folded, by plain name', row(sec(all, 'Controls</h2>'), 'Trip the reactor \\(SCRAM\\)') === '10 (83 %)' && /<summary>2 more<\/summary>/.test(sec(all, 'Controls</h2>')) && !/let go/.test(all));
  var ctl = sec(all, 'Controls</h2>'), rq = seen.filter(function (q) { return /if\(blob5 IN/.test(q); })[0] || '';
  c('the rods are one control, how they were moved is folded', row(ctl, 'Control rods') === '7 (58 %)' && !/Rods:/.test(ctl) && /if\(blob5 IN \('rod_start', 'rod_nudge', 'rod_stop'\), 'rods', blob5\)/.test(rq)
    && row(ctl.split('<summary>Control rods')[1] || '', 'Button held down') === '6 (50 %)' && row(ctl.split('<summary>Control rods')[1] || '', 'One step at a time') === '5 (42 %)');
  c('letting go of a rod is no touch in the first minute', seen.some(function (q) { return /double5 <= 60/.test(q) && /blob5 <> 'rod_stop'/.test(q); }));
  var sv = sec(all, 'Saving, loading and Continue');
  c('saves and Continue have plain names', row(sv, 'Saved a plant to a file') === '4 (40 % of 10 since ' + SHORT0 + ')' && row(sv, 'Continued free play, save under a day old') === '2 (20 % of 10 since ' + SHORT0 + ')' && row(sv, 'A file did not load: it was for another plant') === '1 (10 % of 10 since ' + SHORT0 + ')' && !/continue_free|file_other/.test(sv), row(sv, 'Saved a plant to a file'));
  c('the played count does not count a save', !/save_use/.test(seen.filter(function (q) { return /GROUP BY s, h/.test(q); }).join(' ')) && seen.some(function (q) { return /GROUP BY s, h/.test(q); }));
  var nw = sec(all, 'Announcements in the Main Menu');
  c('the presses in the Announcements have their own box, both sizes of screen together', row(nw, 'Hide') === '5' && row(nw, 'The quick tour') === '1', nw.slice(0, 200));
  c('the played count reads no press in the menu', !/cta_click/.test((/IN \([^)]*'command'[^)]*\)/.exec(seen.filter(function (q) { return /GROUP BY s, h/.test(q); }).join(' ')) || ["cta_click"])[0]));
  c('nothing from the wire is markup', all.indexOf('<img src=x>') < 0 && all.indexOf('&lt;img src=x&gt;') > 0);
  var first = sec(all, 'The first control');
  c('the first control is the earliest one', row(first, 'Trip the reactor \\(SCRAM\\)') === '1 (8 %)' && row(first, 'Coolant pumps') === null && row(first, 'Control rods') === '2 (17 %)');
  c('touching nothing is counted', row(sec(all, 'Controls and panels touched'), 'Nothing recorded') === '8 (67 %)');
  c('it says that pressing Play is not recorded', /Pressing Play is not recorded/.test(sec(all, 'Controls and panels touched')));
  c('refusals add up per control and say of how many presses', row(sec(all, 'Commands the plant refused'), 'Reset the reactor trip') === '7 of 20 presses' && row(sec(all, 'Commands the plant refused'), 'Trip the reactor \\(SCRAM\\)') === null);
  c('trips are counted in visits', row(sec(all, 'Trips'), 'The reactor tripped') === '3 (25 %)');
  c('a trip that came with a saved plant is said and not counted', /1 visit began with a saved plant that had already tripped/.test(all));
  c('a grid that came with the plant is not a connection', /At least 1 visit connected the generator/.test(all) && /In 1 visit that one report came from a plant/.test(all));
  var md = sec(all, 'Plant modes');
  c('a loaded mode is not a reached one, a trip after 3 seconds is', row(md, 'Mode 5, Cold Shutdown') === null && row(md, 'Mode 3, Hot Standby') === '2 (17 %)' && row(md, 'Mode 4, Hot Shutdown') === '1 (8 %)');
  c('a mode that a rewind brought back is not a reached one', row(md, 'Mode 1, At Power') === null);
  var pt = sec(all, 'Parts and features');
  c('a newer part is a share of the visits since its first row, with the date', row(pt, 'Opened the feedback form') === '1 (10 % of 10 since ' + SHORT0 + ')' && row(pt, 'Started a walkthrough') === '4 (33 %)', row(pt, 'Opened the feedback form'));
  var pq = seen.filter(function (q) { return /AS part, count/.test(q); })[0] || '';
  c('scenarios and failures are counted by their older commands too', /'begin_start_script'\)\), 'scenario'/.test(pq) && /'inject_failure', 'set_instrument_failure'\)\)\), 'failure'/.test(pq));
  c('the first row of a part is asked without range or version', seen.some(function (q) { return /AS part, min\(/.test(q) && !/timestamp >/.test(q) && !/blob3 =/.test(q); }));
  c('the failures say since when they are named', /Which failure it was is recorded since /.test(sec(all, 'Failures they')));
  c('every share says of what', (all.match(/% of the 12 visits counted here/g) || []).length === 9, (all.match(/% of the 12 visits counted here/g) || []).length + '');
  c('how many pressed SCRAM is counted, not guessed', /Of the 3 visits with a trip, 1 also pressed SCRAM\./.test(all) && !/on purpose/.test(all));
  c('a failure has its menu name', row(sec(all, 'Failures they'), 'PORV Stuck Open') === '3');
  c('an instrument failure is in words', row(sec(all, 'Failures they'), 'Instrument failure: pzr level \\(drift\\)') === '1');
  c('versions are newest first by last event', all.indexOf('1.7.10 (2 visits)') > 0 && all.indexOf('1.7.10 (2 visits)') < all.indexOf('1.7.9 (9 visits)'));
  c('no walkthrough steps here', !/Drop-off|Step \d/.test(all) && /view=walkthroughs[^"]*">How far they get/.test(all));
  var ours = seen.filter(function (q) { return !/double11 = 1/.test(q) && !/first_seen, *$|min\(timestamp\) AS first_seen\s+FROM/.test(q); });
  c('test builds and website visits are left out of every read', ours.length >= 12 && ours.filter(function (q) { return /blob2 <> 'dev'/.test(q) && /'page_view', 'cta_click'/.test(q) && /blob4 <> ''/.test(q); }).length >= 12);
  var vs = [], ver = await playPage(d, '&version=' + encodeURIComponent(REL + '|public') + '&days=7', vs);
  var narrowed = vs.filter(function (q) { return q.indexOf("blob3 = '" + REL + "' AND blob2 = 'public'") > 0; }).length;
  c('a picked version narrows every read but the version list', narrowed === 13, narrowed + ' of ' + vs.length);
  c('the version form keeps the range', /name="days" value="7"/.test(ver) && /1\.7\.10\|public" selected/.test(ver));
  var none = await playPage(Object.assign({}, d, { spans: [] }), '&version=nope');
  c('an unknown version shows nothing, never all versions', /No visits to the simulator in the last 30 days on version nope/.test(none));
  var bots = []; await playPage(Object.assign({}, d, { bots: [{ s: 'robot1' }] }), '', bots);
  c('bots are left out', bots.filter(function (q) { return /NOT IN \('robot1'\)/.test(q); }).length >= 12);
  var bad = await playPage(d, '', [], /AS mode, double2/);
  c('one failed read costs its own box and is not a zero', /Trips could not be read\. This is not a zero/.test(bad) && row(sec(bad, 'Controls</h2>'), 'Trip the reactor \\(SCRAM\\)') === '10 (83 %)');
  var lost = await playPage(d, '', [], /AS first_seen, max\(timestamp\) AS last_seen/);
  c('without the lengths, no share is made up', row(sec(lost, 'Controls</h2>'), 'Trip the reactor \\(SCRAM\\)') === '10' && !/Nothing recorded<\/span>/.test(lost));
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
  c('the warning about a step that does not fit shows only with such a step', /signs of a step/.test(wf) && !/signs of a step/.test(D.walkthroughFold({ at: new Map([[0, { by: [['auto', 4]], rewinds: 0, rewound: 0 }]]), ends: w.ends })));
  c('a scenario visit counts once, at its furthest row', row(sf, 'No row checked') === '1 of 3' && /4\. The reactor trips/.test(sf.split('Visits that saw')[0]) && (sf.split('Visits that saw')[0].match(/class="rk"/g) || []).length === 3);
  c('a lesson stops at the latest part, finishers left out', row(lf.split('Visits that reached')[0], 'Part 4 \\(o2_watch\\)') === '1' && (lf.split('Visits that reached')[0].match(/class="rk"/g) || []).length === 1);
}
var BREAKS = [
  ['usage.js', "where.replace(SIM_ROWS, \" AND blob4 <> ''\")", 'where', 'the presses in the Announcements'],
  ['usage.js', "split(':')[0]; by.set", 'slice(0); by.set', 'the presses in the Announcements'],
  ['usage.js', "const PLAYED = \"('command',", "const PLAYED = \"('command', 'cta_click',", 'the played count reads'],
  ['usage.js', '<h2>What goes wrong?</h2>', '<h2>Other</h2>', 'four questions'],
  ['charts.js', 'Every day as a table', 'Table', 'two charts'],
  ['usage.js', '[p ? p.played : null]', '[p ? p.opened : null]', 'played counts'],
  ['usage.js', 'quantile(v, 0.5) / 60', 'quantile(v, 0.9) / 60', 'the middle length of a day'],
  ['usage.js', 'const DAY_MIN = 5', 'const DAY_MIN = 1', 'a day with few'],
  ['usage.js', 'const SMALL_SAMPLE = 10', 'const SMALL_SAMPLE = 0', 'under ten visits'],
  ['usage.js', 'known.filter((s) => s < b.max', 'secs.filter((s) => s < b.max', 'a length of zero'],
  ['usage.js', 'clockSpan(r.t_first, r.t_last)) };', '0) };', 'the session clock'],
  ['states.js', 'num(last) - num(first)', 'num(last)', 'time before the first'],
  ['charts.js', 'o.digits ? n.toLocale', 'false ? n.toLocale', 'the middle length of a day'],
  ['usage.js', 'at(0.5) + \' <small>', 'at(0.6) + \' <small>', 'the middle visit is'],
  ['usage.js', 'const SHOWN = 8', 'const SHOWN = 80', 'eight controls'],
  ['usage.js', "const RODS = ['rod_start', 'rod_nudge', 'rod_stop']", "const RODS = ['rod_start', 'rod_stop']", 'the rods are one'],
  ['usage.js', "blob5 <> 'rod_stop' AND ${where}", '${where}', 'letting go of a rod is no'],
  ['usage.js', '(RODS.indexOf(k) < 0 ? controlName(k) : ROD_NAME)', 'controlName(k)', 'the first control'],
  ['usage.js', 'Pressing Play is not recorded, so', 'So', 'it says that pressing'],
  ['states.js', 'if (sim <= LOAD_S) return', 'if (false) return', 'a loaded mode'],
  ['states.js', 'export const LOAD_S = 1;', 'export const LOAD_S = 5;', 'a loaded mode'],
  ['states.js', "r.key === 'on_grid') {", 'false) {', 'a grid that came'],
  ['states.js', 't - x.t <= AFTER_S', 'false', 'a mode that a rewind'],
  ['states.js', "sim > t + AHEAD_S ? 'load' : ''", "false ? 'load' : ''", 'a trip that came with'],
  ['usage.js', 'filter((x) => x.end >= at)', 'filter((x) => true)', 'a newer part'],
  ['states.js', "blob5 = 'begin_start_script'", "blob5 = 'x'", 'scenarios and failures are'],
  ['states.js', "('inject_failure', 'set_instrument_failure')", "('x')", 'scenarios and failures are'],
  ['usage.js', "blob2 <> 'dev'${SIM_ROWS} GROUP BY part", "${where} GROUP BY part", 'the first row of a part'],
  ['usage.js', "Inject Failure tab.' + which)", "Inject Failure tab.')", 'the failures say'],
  ['usage.js', "(v) => top(v, total, { none: 'No panel was opened.' }) + ofAll", "(v) => top(v, total, { none: 'No panel was opened.' })", 'every share'],
  ['usage.js', "if (m) return 'Instrument", "if (false) return 'Instrument", 'an instrument failure'],
  ['charts.js', "'<div class=\"rk\"><div><span>' + esc(r.name)", "'<div class=\"rk\"><div><span>' + r.name", 'nothing from the wire'],
  ['usage.js', 'if (!m.has(s) || num(r.t) < m.get(s).t)', 'if (!m.has(s))', 'the first control'],
  ['usage.js', 'Math.max(0, total - v.touched.size)', '0', 'touching nothing'],
  ['usage.js', 'o.refused += num(r.refused);', 'o.refused = num(r.refused);', 'refusals add up'],
  ['usage.js', 'trips: got.scram.size', 'trips: got.scram.size + 1', 'trips are counted'],
  ['usage.js', '[...got.scram].filter((s) => press.has(s)).length', 'press.size + 1', 'how many pressed'],
  ['usage.js', 'return FAILURE_NAMES[id] ||', 'return', 'a failure has'],
  ['usage.js', '.sort((a, b) => b.at - a.at)', '.sort((a, b) => (a.release < b.release ? 1 : -1))', 'versions are newest'],
  ['usage.js', 'href="?view=walkthroughs', 'href="?view=x', 'no walkthrough steps'],
  ['usage.js', '${since}${SIM_ROWS}${bots.where}', '${since}${bots.where}', 'test builds'],
  ['usage.js', 'WHERE ${where} GROUP BY part', 'WHERE ${everyone} GROUP BY part', 'a picked version'],
  ['usage.js', "+ rangeFields(range)", '', 'the version form'],
  ['usage.js', 'if (total === 0) return', 'if (false) return', 'an unknown version'],
  ['usage.js', '${SIM_ROWS}${bots.where}`', '${SIM_ROWS}`', 'bots are left out'],
  ['usage.js', "(r.err ? failed(what, r) : draw(r.v))", "draw(r.v || { modes: [], trips: 0, damaged: 0, grid: 0, gridLoaded: 0, capped: false })", 'one failed read'],
  ['usage.js', 'const total = lengths.v ? lengths.v.length : null', 'const total = lengths.v ? lengths.v.length : 99', 'without the lengths'],
  ['usage.js', '+ keptNote(range, today)', '', 'a range past 90'],
  ['details.js', "if (p[0] !== id || String(r.rel) !== rel) return;\n    if (!at", "if (p[0] !== id) return;\n    if (!at", 'rewinds: of this'],
  ['details.js', "(p[2] || '', num(r.n)", "(p[1] || '', num(r.n)", 'check-offs by kind'],
  ['details.js', "at.get(i).by.push([p[2]", "at.get(i).by.push([p[1]", 'check-offs by kind'],
  ['details.js', "!by.has('caught_up') && !by.has('overtaken')", 'false', 'the warning about'],
  ['details.js', "ends[p[1]] += num(r.s)", "ends.left += num(r.s)", 'how unfinished'],
  ['details.js', 'if (!best.has(s) || i > best.get(s))', 'if (!best.has(s))', 'a scenario visit'],
  ['details.js', '(at === c.at && i > c.i)', 'false', 'a lesson stops'],
].filter(function (b) { return b[1].indexOf("(p[2] || ''") !== 0; });
/* ------------------------------------------------------------------ Visits one by one (sessions.js,
 * rebuilt 2026-12-23). `visits(c)` runs every check through c, so that --breaks can run it on a broken page. */
var VID = function (n) { return 'aaaa' + n + '-bbbb' + n; };
function visitRow(n, over) {
  var a = Date.parse(DAY0 + 'T' + (over.at || '16:00:00') + 'Z'), f = function (ms) { return new Date(ms).toISOString().slice(0, 19).replace('T', ' '); };
  return Object.assign({ session: VID(n), release: 'Alpha 1.7.10', device: 'desktop', country: 'US', ref: 'direct', first_seen: f(a), last_seen: f(a + (over.secs || 0) * 1000), t_first: 0, t_last: -1, w: 0, g: 0, m: 0, c: 0, trip: 0 }, over);
}
function visitData() {
  var ev = function (n, event, key, o) { return Object.assign({ session: VID(n), event: event, key: key, raw: 1, a: DAY0 + ' 16:00:00', b: DAY0 + ' 16:00:00', t0: 1, t1: 1, steps: -1 }, o); };
  return { list: [visitRow(1, { at: '20:40:00', secs: 20, w: 1, c: 4 }), visitRow(2, { at: '19:00:00', secs: 500, g: 1, trip: 1, country: '', device: 'mobile' }),
      visitRow(3, { at: '18:00:00', secs: 50, c: 3, country: 'DE' }), visitRow(4, { at: '17:00:00', secs: 1, t_last: 4000, release: 'Alpha 1.7.9' }),
      // one visit that comes back as two rows, because its version changed
      visitRow(5, { at: '16:00:00', secs: 60, m: 1 }), visitRow(5, { at: '16:10:00', secs: 60, c: 2, release: 'Alpha 1.7.11' })],
    // a tab opened long before its first row here; a scenario from before 1.11.0; a walkthrough and a lesson whose start rows were lost
    odd: [visitRow(6, { at: '15:00:00', secs: 30, t_first: 5000000, t_last: 5000040, g: 1, c: 5 })],
    oddDid: [ev(6, 'session_start', 'three_mile_island', { t0: 1 }), ev(6, 'command', 'begin_start_script', { t0: 9 }), ev(6, 'command', 'inject_failure', { t0: 12 }),
      ev(6, 'walkthrough_step', 'pwr_heatup:03:auto', { t0: 20, steps: 16 }), ev(6, 'walkthrough_step', 'pwr_heatup:05:auto', { t0: 25, steps: 16 }), ev(6, 'opener_beat', 'opener_pwr2_hfp:02', { t0: 30 })],
    loaded: [['session_start', 'hot_full_power', 5000000, 0], ['milestone', 'on_grid', 5000005, 0], ['plant_mode', '', 5000005, 0, 5], ['command', 'scram', 5000010, 4], ['milestone', 'scram', 5000010, 4], ['plant_mode', '', 5000010, 4, 3],
      ['command', 'rewind', 5000020, 0], ['plant_mode', '', 5000021, 400, 1], ['failure_inject', 'instr.drift.pzr_level:none', 5000030, 0]].map(function (r) {
      return { timestamp: DAY0 + ' 20:40:00', event: r[0], key: r[1], secs: 0, sim: r[3], mode: r[4] || 0, t_sess: r[2], t_page: r[2], blocked: 0, code: '', steps: -1, release: REL, device: 'desktop', country: 'US', ref: 'external', si: 1 }; }),
    did: [ev(1, 'walkthrough_start', 'pwr_raise_power', { steps: 17 }), ev(1, 'walkthrough_step', 'pwr_raise_power:00:auto'), ev(1, 'walkthrough_step', 'pwr_raise_power:04:auto'), ev(1, 'walkthrough_step', 'pwr_heatup:09:auto'),
      ev(1, 'command', 'set_rcp', { raw: 3, t1: 5 }), ev(1, 'command', 'set_spray', { raw: 1, t1: 9 }), ev(1, 'command', 'set_speed', { raw: 9, t1: 99 }), ev(1, 'session_end', 'none', { b: DAY0 + ' 16:01:00', t1: 100 }),
      ev(2, 'guided_start', 'davis_besse', { steps: 12 }), ev(2, 'guided_row', 'davis_besse:06'), ev(2, 'milestone', 'scram'), ev(2, 'milestone', 'core_damage'), ev(2, 'session_end', 'none'), ev(2, 'panel_open', 'failures', { b: DAY0 + ' 16:09:00' }),
      ev(3, 'command', '<img src=x>', { raw: 3 }), ev(5, 'mission_start', 'opener_pwr2_hfp'), ev(5, 'opener_beat', 'opener_pwr2_hfp:03'), ev(5, 'opener_beat', 'opener_pwr2_hfp:23')],
    one: [['session_start', 'hot_full_power', 0, 0], ['command', 'set_rcp', 10, 10], ['command', 'set_rcp', 20, 20, 1], ['command', 'rod_start', 30, 30], ['command', 'rod_stop', 31, 31], ['panel_open', 'failures', 40, 40], ['panel_open', 'instructor', 41, 41], ['panel_open', 'help:procedures:lower:3', 42, 42],
      ['milestone', 'scram', 50, 50], ['walkthrough_step', 'pwr_raise_power:04:auto', 400, 400], ['guided_row', 'davis_besse:06', 401, 3]].map(function (r) {
      return { timestamp: DAY0 + ' 20:40:00', event: r[0], key: r[1], secs: 90, t_sess: r[2], t_page: r[3], blocked: r[4] || 0, code: '', steps: -1, release: REL, device: 'desktop', country: 'US', ref: 'external', si: 1 }; }) };
}
async function visitPage(d, qs, seen, fail) {
  globalThis.__RD_FAKE_SQL = function (_, q) {
    q = String(q); (seen || []).push(q);
    if (fail && fail.test(q)) return Promise.reject(new Error('HTTP 500'));
    if (/double11 = 1/.test(q)) return Promise.resolve(d.bots || []);
    if (/GROUP BY session, release/.test(q)) return Promise.resolve(d.list);
    if (/GROUP BY session, event/.test(q)) return Promise.resolve(d.did.filter(function (r) { return q.indexOf("'" + r.session + "'") > 0; }));
    if (/blob4 = '/.test(q)) return Promise.resolve(d.one);
    return Promise.reject(new Error('unexpected query ' + q.slice(0, 80)));
  };
  var mod = await loadEsm(path.join(__dirname, '..'), 'sessions.js', { 'cfapi.js': fakeCfapi('// visits ' + (++nonce) + '\n'),
    'analytics.js': 'export const fetchReleaseMarkers = async () => []; export const markersByDay = () => new Map();' });
  var url = new URL('https://example.invalid/dashboard?' + qs), sid = url.searchParams.get('sid');
  var res = sid ? await mod.sessionDetail({ CF_ANALYTICS_TOKEN: 'x' }, url, sid) : await mod.sessionList({ CF_ANALYTICS_TOKEN: 'x' }, url);
  return { status: res.status, text: await res.text() };
}
async function visits(c) {
  var d = visitData(), seen = [], all = (await visitPage(d, 'view=sessions', seen)).text;
  var cards = function (p) { return p.split('<a class="vc"').slice(1); };
  var order = function (p) { return cards(p).map(function (x) { return /sid=aaaa(\d+)/.exec(x)[1]; }).join(''); };
  var card = function (p, n) { return cards(p).filter(function (x) { return x.indexOf('sid=' + VID(n)) > 0; })[0] || ''; };
  var get = async function (qs, s, f) { return (await visitPage(d, 'view=sessions' + qs, s, f)).text; };
  c('one card per visit, newest first', order(all) === '12345', order(all));
  var et = new Date(DAY0 + 'T20:40:00Z').toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).replace(/[  ]/g, ' ');
  c('a card says when, in Eastern time', card(all, 1).indexOf('<b>' + et + '</b>') > 0, et);
  c('a visit in two rows is one visit, from its first to its last', /1[01]m \d+s/.test(card(all, 5)) && /<b>5 visits<\/b>/.test(all) && card(all, 5).indexOf('1.7.10') > 0);
  c('the visit clock wins when it is longer', card(all, 4).indexOf('1h 7m') > 0);
  c('the furthest step of its own walkthrough, counted from 1', card(all, 1).indexOf('Walkthrough “Raise power”: got past step 5 of 17') > 0);
  c('the furthest row of a scenario', card(all, 2).indexOf('Scenario “Davis-Besse, 1977”: reached row 7 of 12') > 0);
  c('the furthest part of a lesson, side branches left out', card(all, 5).indexOf('Lesson “First lesson”: reached part 4<') > 0);
  c('speed changes are not in the presses', card(all, 1).indexOf('4 presses, most on: Coolant pumps; Pressurizer spray') > 0);
  c('how it ended, and the last control', card(all, 1).indexOf('How it ended: Closed or left the page. Last control: Pressurizer spray.') > 0);
  c('a page end that more events follow is not the end', card(all, 2).indexOf('How it ended: Not recorded') > 0);
  c('trips and core damage are marked', /Reactor tripped/.test(card(all, 2)) && /Core damaged/.test(card(all, 2)) && !/Reactor tripped/.test(card(all, 1)));
  c('nothing from the wire is markup in a card', all.indexOf('<img src=x>') < 0 && all.indexOf('&lt;img src=x&gt;') > 0);
  c('country and device in words', card(all, 2).indexOf('Country unknown · Phone') > 0 && card(all, 3).indexOf('Germany · Computer') > 0);
  c('three reads: bots, visits, details', seen.length === 3, seen.length + '');
  c('test builds and website visits are left out of the list', seen.slice(1).every(function (q) { return /blob2 <> 'dev'/.test(q) && /'page_view', 'cta_click'/.test(q) && /blob4 <> ''/.test(q); }));
  c('the length is off the visit clock, not the page clock', /max\(double6\) AS t_last/.test(seen[1]) && !/double5/.test(seen[1]));
  var bots = []; d.bots = [{ s: 'robot1' }]; await get('', bots); delete d.bots;
  c('bots are left out of the list', bots.slice(1).every(function (q) { return /NOT IN \('robot1'\)/.test(q); }));
  c('longest and shortest first', order(await get('&sort=dur_desc')) === '45231' && order(await get('&sort=dur_asc')) === '13254' && order(await get('&sort=start_asc')) === '54321');
  var f = await get('&days=7&device=mobile&sort=dur_desc');
  c('a filter is applied, said, and can be taken off alone', order(f) === '2' && /Showing only: [^]*Longest first ✕[^]*Phone ✕/.test(f) && f.indexOf('href="?view=sessions&amp;days=7&amp;sort=dur_desc" aria-label="Remove: Phone"') > 0);
  c('the form keeps the range and shows the choice', /name="days" value="7"/.test(f) && /<option value="mobile" selected>/.test(f));
  c('a card link keeps range and filters', card(f, 2).indexOf('days=7&amp;sort=dur_desc&amp;device=mobile&amp;sid=') > 0);
  c('trip, country, version and kind filter', order(await get('&scram=yes')) === '2' && order(await get('&scram=no')) === '1345' && order(await get('&country=unknown')) === '2'
    && order(await get('&country=DE')) === '3' && order(await get('&v=1.7.9')) === '4' && order(await get('&did=free')) === '3' && order(await get('&did=none')) === '4' && order(await get('&did=lesson')) === '5');
  c('the chart is of the visits shown; a filtered-out day is a zero, a day without data is not', /: Visits 5&quot;/.test(all) && /: Visits 1&quot;/.test(f) && /: Visits no data&quot;/.test(all)
    && /: Visits 0&quot;/.test((await visitPage(Object.assign({}, d, { list: d.list.concat([visitRow(6, { first_seen: PREV + ' 16:00:00', last_seen: PREV + ' 16:00:00' })]) }), 'view=sessions&device=mobile')).text));
  var many = []; for (var i = 10; i < 130; i++) many.push(visitRow(i, { secs: i }));
  var p2 = await visitPage(Object.assign({}, d, { list: many }), 'view=sessions&sort=dur_desc&page=2');
  c('pages of fifty over the whole range', cards(p2.text).length === 50 && /sid=aaaa79-/.test(cards(p2.text)[0]) && /Page 2 of 3/.test(p2.text) && /Shown here: 51 to 100/.test(p2.text));
  var bad = await get('', [], /GROUP BY session, event/);
  c('without the details the cards stay and it is said', order(bad) === '12345' && /What each visit did could not be read\. This is not a zero/.test(bad) && card(bad, 1).indexOf('Started a walkthrough') > 0);
  var gone = await get('', [], /GROUP BY session, release/);
  c('a failed list is not an empty one', /The visits could not be read\. This is not a zero/.test(gone) && !/No visits/.test(gone));

  var ds = [], one = (await visitPage(d, 'view=session&sid=' + VID(1) + '&days=7&device=mobile', ds)).text, li = one.split('<li class="').slice(1);
  c('one read for a visit, without test builds', ds.length === 1 && /blob2 <> 'dev'/.test(ds[0]));
  c('presses close together are one entry, with what was refused', li.some(function (x) { return x.indexOf('Pressed Coolant pumps (2), Rods: hold to move. 3 presses. The plant refused 1') > 0; }));
  c('letting go of a rod button is not an entry', one.split('Every row')[0].indexOf('let go') < 0);
  c('going between tabs is one entry', li.some(function (x) { return x.indexOf('Opened the tabs Inject Failure, Instructor') > 0; }));
  c('the "?" of a procedure is not a tab', li.some(function (x) { return x.indexOf('Pressed &quot;?&quot; in Lower power, step 3') > 0 || x.indexOf('Pressed "?" in Lower power, step 3') > 0; }));
  c('a silence is drawn', /Nothing recorded for 5m 50s/.test(one));
  c('a reload is drawn', (one.match(/The page was reloaded/g) || []).length === 1);
  c('a step is counted from 1, with its time', /<time>6:40<\/time><div>Raise power: step 5 checked off after 1m 30s/.test(one));
  c('a trip stands out', li.some(function (x) { return /^bad"/.test(x) && /The reactor tripped/.test(x); }));
  c('every row is kept, folded', /<details class="fold"><summary>Every row \(11\)<\/summary>/.test(one) && (one.split('Every row (11)')[1].match(/<td class="mono">/g) || []).length === 22);
  c('back keeps range and filters', /class="backlink" href="\?days=7&amp;device=mobile&amp;view=sessions"/.test(one));
  var od = await visitPage(Object.assign({}, d, { list: d.odd, did: d.oddDid }), 'view=sessions', seen = []), oc = card(od.text, 6);
  c('time before the first row is not in a visit’s length', oc.indexOf('<span>40.0s</span>') > 0 || oc.indexOf('<span>40s</span>') > 0, (/<\/b><span>([^<]*)/.exec(oc) || [])[1]);
  c('a scenario from before its own event is a scenario, by name', oc.indexOf('Scenario “Three Mile Island”: started it. How far they got was not recorded') > 0 && /'begin_start_script'\)\), 1, 0\)\) AS g/.test(seen[1]));
  c('a walkthrough and a lesson without a start row are found from their steps', oc.indexOf('Walkthrough “Heat up the plant”: got past step 6 of 16') > 0 && /and 1 more/.test(oc) && /'walkthrough_step'\), 1, 0\)\) AS w/.test(seen[1]) && /'opener_beat'\), 1, 0\)\) AS m/.test(seen[1]));
  c('a trip that came with a saved plant is not counted in the list', /blob5 = 'scram' AND NOT \(double6 >= 0 AND double6 <= 5 AND double2 > double6 \+ 15\), 1, 0\)\) AS trip/.test(seen[1]));
  var lo = (await visitPage(Object.assign({}, d, { one: d.loaded }), 'view=session&sid=' + VID(1))).text, tl = lo.split('Every row (')[0];
  c('a loaded state is said as loaded, not as an act', /<time>0:05<\/time><div>Loaded: the generator on the grid/.test(tl) && /Loaded: Mode 5, Cold Shutdown/.test(tl) && !/Connected the generator/.test(tl));
  c('a trip right after the load is a trip', /<time>0:10<\/time><div>The reactor tripped/.test(tl) && /The plant went into Mode 3/.test(tl));
  c('a rewound state is said as rewound', /Rewound to: Mode 1, At Power/.test(tl));
  c('the clock of a visit starts at its first row', /<time>0:00<\/time><div>Started: Full power/.test(tl) && /for 30(\.0)?s/.test(tl) && lo.split('Every row (')[1].indexOf('<td class="mono">0:30</td>') > 0, (/>for [^<]*/.exec(tl) || [])[0]);
  c('an instrument failure has the wording of the other page', /Injected a failure: Instrument failure: pzr level \(drift\)/.test(tl));
  var evil = await visitPage(d, 'view=session&sid=' + encodeURIComponent("x' OR 1=1"), ds);
  c('an id of another shape never reaches the query', evil.status === 400 && ds.length === 1);

  /* THE NAMES OF THE CONTROLS against the board: every command it can send has a name of its own. */
  var C = await loadEsm(path.join(__dirname, '..'), 'controls.js', {}), wiring = fs.readFileSync(path.join(__dirname, '..', 'ui', 'diagram', 'board', 'pwr_board_wiring.js'), 'utf8');
  var own9 = {}; fs.readFileSync(path.join(__dirname, '..', 'ui', 'procedures.js'), 'utf8').replace(/\{ id: '(\w+)', group: '\w+', walk: '\w+', part: '[^']+', title: '([^']+)'/g, function (m, a, b) { own9[a] = b; });
  ck('the "?" of the procedures: all nine named as in the Procedures tab', Object.keys(own9).length === 9 && JSON.stringify(own9) === JSON.stringify(C.PROCEDURES) && C.panelName('help:procedures:lower:3') === '"?" in Lower power, step 3' && C.panelName('help:procedures:hold') === '"?" in Hold full power' && C.panelName('failures') === 'Inject Failure', JSON.stringify([own9, C.PROCEDURES]));
  var ids = {}; (wiring.match(/action: (?:[^',}]*\? )?'\w+'(?: : '\w+')?/g) || []).forEach(function (x) { x.match(/'\w+'/g).forEach(function (y) { if (y.indexOf('_') > 0 || y === "'scram'") ids[y.slice(1, -1)] = 1; }); });
  var bare = Object.keys(ids).filter(function (k) { return C.controlName(k) === k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ') && !/^(set_steam_dump|set_letdown)$/.test(k); });
  c('every command of the board has a plain name (' + Object.keys(ids).length + ')', Object.keys(ids).length > 30 && !bare.length, bare.join(' '));
  c('RESTORE is still the only use of isolate_feedwater, boron of the auto setpoint', (wiring.match(/action: 'isolate_feedwater'(?!, active: false)/g) || []).length === 0 && /Restore/.test(C.controlName('isolate_feedwater'))
    && (wiring.match(/action: 'set_auto_setpoint'(?!, channel_id: 'boron_conc')/g) || []).length === 0 && C.controlName('set_auto_setpoint') === 'Boron setpoint');
}
var PREV = new Date(Date.now() - 4 * 86400000).toISOString().slice(0, 10);
var VBREAKS = [
  ['sessions.js', "start_desc: (a, b) => (a.first_seen < b.first_seen ? 1 : -1)", "start_desc: (a, b) => (a.first_seen < b.first_seen ? -1 : 1)", 'one card per visit'],
  ['sessions.js', 'const e = et(ts), h', "const e = String(ts), h", 'a card says when'],
  ['sessions.js', 'if (n.last_seen > v.last_seen) v.last_seen = n.last_seen;', '', 'a visit in two rows'],
  ['sessions.js', 'Math.max(spanSecs(v.first_seen, v.last_seen), clockSpan(v.t0, v.t))', 'spanSecs(v.first_seen, v.last_seen)', 'the visit clock wins'],
  ['sessions.js', "of(ev).filter((r) => r.key.split(':')[0] === id &&", 'of(ev).filter((r) =>', 'the furthest step'],
  ['sessions.js', "&& !(ev === 'opener_beat' && side(id, num(r.key.split(':')[1])))", '', 'the furthest part'],
  ['sessions.js', "far('guided_row', r.id)", "of('guided_row').length", 'the furthest row'],
  ['sessions.js', "const NOT_PLANT = ['set_speed', ", 'const NOT_PLANT = [', 'speed changes'],
  ['sessions.js', "press = lastOf(presses)", 'press = presses[0]', 'how it ended'],
  ['sessions.js', '(!any || String(end.b) >= String(any.b))', 'true', 'a page end'],
  ['sessions.js', "damaged: has('milestone', 'core_damage')", 'damaged: false', 'trips and core damage'],
  ['sessions.js', "(d.pressed ? sub(esc(d.pressed)) : '')\n      :", "(d.pressed ? sub(d.pressed) : '')\n      :", 'nothing from the wire is markup in a card'],
  ['sessions.js', "if (!c) return 'Country unknown';", '', 'country and device'],
  ['sessions.js', "const all = await attempt(() => readVisits(t, where));", 'await attempt(() => readVisits(t, where)); const all = await attempt(() => readVisits(t, where));', 'three reads'],
  ['sessions.js', '${since}${SIM_ROWS}${bots.where}', '${since}${bots.where}', 'test builds and website'],
  ['sessions.js', '${CLOCK_COLUMNS}', 'min(double5) AS t_first, max(double5) AS t_last', 'the length is off'],
  ['sessions.js', '${SIM_ROWS}${bots.where}`', '${SIM_ROWS}`', 'bots are left out of the list'],
  ['sessions.js', 'dur_desc: (a, b) => b.secs - a.secs', 'dur_desc: (a, b) => 0', 'longest and shortest'],
  ['sessions.js', '(!f.device || v.device === f.device)', 'true', 'a filter is applied'],
  ['sessions.js', 'value="sessions">\' + rangeFields(range)', 'value="sessions">\'', 'the form keeps'],
  ['sessions.js', '{ ...keep, ...change }', 'change', 'a card link'],
  ['sessions.js', "(f.scram === 'yes') === (v.trip > 0)", 'v.trip > 0', 'trip, country'],
  ['sessions.js', "(v.country || 'UNKNOWN') === f.country", 'v.country === f.country', 'trip, country'],
  ['sessions.js', "return k.length ? k : [v.c ? 'free' : 'none'];", "return k.length ? k : ['free'];", 'trip, country'],
  ['sessions.js', 'seen.has(day) ? perDay.get(day) || 0 : null', 'perDay.get(day) || 0', 'the chart is of'],
  ['sessions.js', 'list.forEach((v) => perDay', 'all.v.list.forEach((v) => perDay', 'the chart is of'],
  ['sessions.js', 'list.slice((at - 1) * PAGE, at * PAGE)', 'list.slice(0, PAGE)', 'pages of fifty'],
  ['sessions.js', "(det.err ? failed('What each visit did', det) : '')", "''", 'without the details'],
  ['sessions.js', "if (all.err) return page(bar + failed('The visits', all));", 'if (all.err) all.v = { list: [] };', 'a failed list'],
  ["sessions.js", "WHERE blob4 = '${sid}' AND blob2 <> 'dev'", "WHERE blob4 = '${sid}'", 'one read for a visit'],
  ['sessions.js', 'num(r.blocked) === 1) run.no++', 'false) run.no++', 'presses close together'],
  ['sessions.js', "if (r.key === 'rod_stop') return; ", '', 'letting go'],
  ['sessions.js', "r.event === 'panel_open' && prev && prev.tabs", 'false', 'going between'],
  ['sessions.js', "isHelp(r.key) ? 'Pressed '", "false ? 'Pressed '", 'of a procedure is not a tab'],
  ['sessions.js', 'const GAP_S = 120', 'const GAP_S = 1200', 'a silence'],
  ['sessions.js', "flush(); out.push({ at: null, cls: 'q', text: 'The page was reloaded' });", '', 'a reload'],
  ['sessions.js', "p = String(r.key || '').split(':'), n = num(p[1]) + 1", "p = String(r.key || '').split(':'), n = num(p[1])", 'a step is counted'],
  ['sessions.js', "? 'bad' : '', text", "? '' : '', text", 'a trip stands out'],
  ['sessions.js', "fold('Every row ('", "String('Every row ('", 'every row is kept'],
  ['sessions.js', "['days', 'from', 'to', 'sort', 'did', 'device',", "['days', 'from', 'to', 'sort', 'did',", 'back keeps'],
  ['sessions.js', 'if (!ID.test(sid))', 'if (false)', 'an id of another'],
  ['controls.js', "latch_turbine: 'Latch the turbine',", '', 'every command'],
  ['controls.js', "isolate_feedwater: 'Restore main feedwater'", "isolate_feedwater: 'Isolate feedwater'", 'RESTORE is still'],
];
VBREAKS.push(
  ['states.js', 'num(last) - num(first)', 'num(last)', 'time before the first row'],
  ['sessions.js', "if (go && !guided.length)", 'if (false)', 'a scenario from before'],
  ['sessions.js', "each(['walkthrough_start', 'walkthrough_step'])", "each(['walkthrough_start'])", 'a walkthrough and a lesson'],
  ['sessions.js', '${REAL_TRIP}', "blob1 = 'milestone' AND blob5 = 'scram'", 'a trip that came with a saved'],
  ['states.js', 'if (sim <= LOAD_S) return', 'if (false) return', 'a loaded state is said'],
  ['states.js', 'export const LOAD_S = 1;', 'export const LOAD_S = 5;', 'a trip right after'],
  ['states.js', "indexOf(r.key) >= 0 ? 'rewind'", "indexOf(r.key) >= 0 ? ''", 'a rewound state'],
  ['sessions.js', 'num(r.t_sess) - zero : null', 'num(r.t_sess) : null', 'the clock of a visit'],
  ['sessions.js', "return 'Injected a failure: ' + failureName(p[0])", "return 'Injected a failure: ' + p[0]", 'an instrument failure has'],
);
/* ------------------------------------------------------------------ the Walkthroughs page, through walkthroughsPage. The fake
 * HOLDS rows of a test version and of a bot, and gives them to any query that does not leave them out. */
function walkSql(seen, few) {
  var n = few ? 9 : 12, V = 'Alpha 1.7.10', T = 'Alpha 1.8.0-rc1', times = []; for (var i = 1; i <= n; i++) times.push(i * 60);
  return function (_, q) {
    q = String(q); seen.push(q);
    if (/double11 = 1/.test(q)) return Promise.resolve([{ s: 'robot1' }]);
    var pub = /blob2 = 'public'/.test(q), bot = /NOT IN \('robot1'\)/.test(q) ? 0 : 1;
    var both = function (f) { return Promise.resolve(f(V, bot).concat(pub ? [] : f(T, 0))); };
    if (/blob1 = 'walkthrough_start'/.test(q)) return both(function (v, b) { return [{ rel: v, id: 'pwr_raise_power', n: n + b, steps: 2 }]; });
    if (/LIKE '%:complete'/.test(q)) return both(function (v) { return [{ rel: v, id: 'pwr_raise_power:complete', n: 3 }]; });
    if (/blob1 = 'walkthrough_step'/.test(q)) {
      var m = /quantileExactWeighted\((0\.\d+)\)\(double1, _sample_interval\) AS p90/.exec(q), at = function (p) { return times[Math.ceil(p * n) - 1]; };
      return both(function (v, b) { return m ? [{ rel: v, id: 'pwr_raise_power', step: 0, n: n + b, med: at(0.5), p90: at(Number(m[1])) }]
        : times.map(function (s, k) { return { rel: v, id: 'pwr_raise_power', step: 0, s: 'v' + k, sec: s }; }); });
    }
    if (/'walkthrough_step', 'walkthrough_rewind'/.test(q)) return both(function (v, b) { return [{ ev: 'walkthrough_step', rel: v, k: 'pwr_raise_power:00:auto', step: 0, s: n, n: n + b }, { ev: 'walkthrough_rewind', rel: v, k: 'pwr_raise_power:01', step: 1, s: 2, n: 5 + b }]; });
    if (/blob1 = 'walkthrough_end'/.test(q)) return both(function (v, b) { return [{ rel: v, k: 'pwr_raise_power:stopped', s: 4 + b }]; });
    if (/'guided_complete'/.test(q)) return both(function (v, b) { return [{ ev: 'guided_start', rel: v, id: 'davis_besse', n: 2 + b }, { ev: 'mission_start', rel: v, id: 'opener_pwr2_hfp', n: 1 + b }]; });
    if (/blob1 = 'guided_row'/.test(q)) return both(function (v, b) { return [{ rel: v, s: 'a', k: 'davis_besse:02' }].concat(b ? [{ rel: v, s: 'robot1', k: 'davis_besse:02' }] : []); });
    if (/'opener_beat'/.test(q)) return both(function (v, b) { return [{ ev: 'opener_beat', rel: v, s: 'a', k: 'opener_pwr2_hfp:01', seconds: 0, t: '1' }].concat(b ? [{ ev: 'opener_beat', rel: v, s: 'robot1', k: 'opener_pwr2_hfp:01', seconds: 0, t: '1' }] : []); });
    return Promise.reject(new Error('unexpected query ' + q.slice(0, 90)));
  };
}
async function walkPage(seen, few) {
  globalThis.__RD_FAKE_SQL = walkSql(seen, few);
  var mod = await loadEsm(path.join(__dirname, '..'), 'walkthroughs.js', { 'cfapi.js': fakeCfapi('// walk ' + (++nonce) + '\n'),
    'analytics.js': "export const fetchReleaseMarkers = async () => [{ release: 'Alpha 1.8.0-rc1', first_seen: '2026-09-09 00:00:00' }, { release: 'Alpha 1.7.10', first_seen: '2026-09-02 00:00:00' }]; export const markersByDay = () => new Map();" });
  return (await mod.walkthroughsPage({ CF_ANALYTICS_TOKEN: 'x' }, new URL('https://example.invalid/dashboard?view=walkthroughs'))).text();
}
async function walk(c) {
  var seen = [], p = await walkPage(seen), few = await walkPage([], true), all = seen.filter(function (q) { return !/double11 = 1/.test(q); });
  var row = function (s, name) { var m = new RegExp('<span>' + name + '</span><span>([^<]*)</span>').exec(s); return m ? m[1] : null; };
  c('walkthroughs: public versions only, in every read', all.length === 8 && all.every(function (q) { return /blob2 = 'public'/.test(q); }) && !/1\.8\.0-rc1/.test(p), all.length + '');
  c('walkthroughs: bots and website rows are in no read', all.every(function (q) { return /NOT IN \('robot1'\)/.test(q) && /'page_view', 'cta_click'/.test(q); }));
  c('walkthroughs: the folds hold this version’s numbers', row(p, 'Step 2') === '5' && row(p, 'By the plant itself') === '12' && row(p, 'Closed the walkthrough') === '4' && row(p, 'No row checked') === '1 of 2' && /Row by row \(2 starts\)/.test(p) && /Part by part \(1 start\)/.test(p));
  c('walkthroughs: the slowest tenth is the 90th percentile', /The slowest tenth of 12 visits needed 11m 0s or more/.test(p), (/The slowest tenth[^<]*/.exec(p) || [])[0]);
  c('walkthroughs: under ten visits there is no slowest tenth', /9 visits, too few for a slowest tenth/.test(few) && !/The slowest tenth/.test(few));
  c('walkthroughs: the finish rate says of what', /% of the visits that started it\./.test(p) && row(p, '1\\.7\\.10') === '25 % (3 of 12)');
}
var WBREAKS = [
  ['walkthroughs.js', "const pub = `blob2 = 'public' AND ${where}`", 'const pub = `${where}`', 'walkthroughs: public'],
  ['details.js', "const pub = `blob2 = 'public' AND ${where}`", 'const pub = `${where}`', 'walkthroughs: public'],
  ['walkthroughs.js', 'readDetails(t, since + SIM_ROWS + b.where)', 'readDetails(t, since + SIM_ROWS)', 'walkthroughs: bots'],
  ['details.js', "blob1 = 'guided_row'", "blob1 = 'guided_start'", 'walkthroughs: the folds'],
  ['walkthroughs.js', '(a, b) => a - b), 0.9)', '(a, b) => a - b), 0.5)', 'walkthroughs: the slowest'],
  ['walkthroughs.js', 'const TENTH_MIN = 10', 'const TENTH_MIN = 1', 'walkthroughs: under ten'],
  ['walkthroughs.js', '% of the visits that started it.', '', 'walkthroughs: the finish'],
];
BREAKS = BREAKS.concat(VBREAKS, WBREAKS);
// One process per broken line (every load makes a new module graph that is never freed, about 1.6 GB), one at a time.
async function breaks() {
  var at = process.argv[process.argv.indexOf('--breaks') + 1];
  if (at !== undefined) {
    BREAK = BREAKS[at]; BREAK.hit = 0; var red = [];
    try { await (WBREAKS.indexOf(BREAK) >= 0 ? walk : VBREAKS.indexOf(BREAK) >= 0 ? visits : play)(function (n, v) { if (!v) red.push(n); }); } catch (e) { red.push('CRASH ' + e.message); }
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
  await lane();
  console.log(ok + ' of ' + BREAKS.length + ' broken lines seen red by their own check'); process.exit(ok === BREAKS.length ? 0 : 1);
}

(async function main() {
  if (process.argv.indexOf('--breaks') >= 0) return breaks();
  head('1. the Playing page, and the folds of the Walkthroughs page');
  await play(ck);

  head('2. Visits one by one');
  await visits(ck);

  head('3. the Walkthroughs page, by its queries');
  await walk(ck);

  head('4. the names copied from the simulator');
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
  var copy = {}, say = require('../tools/default_board.js')(RD);   // in the names of the board players have
  listed.forEach(function (id) { var rws = []; starts[id].list.parts.forEach(function (p) { p.rows.forEach(function (r) { if (!(r[3] && r[3].quiet)) rws.push(say(r[1])); }); });   // a side step is not sent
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
