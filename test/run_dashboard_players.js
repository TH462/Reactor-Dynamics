/*
 * run_dashboard_players.js — the player blocks on the dashboard's Analytics page:
 * Returning players (worker/src/returning.js; owner, 2026-12-15: "Add the returning players to
 * the analytics").
 *
 * Renders from FIXTURE ROWS through a fake cfapi.sql keyed on the window each query asks for, so
 * every number below is one the fixture fixes. What it guards:
 *   - the since-edge: rows before the Worker carried the pair read 0 = "first visit", so the read
 *     must carry the 2026-10-01 19:04:32 timestamp AND double13 >= 0;
 *   - dev rows and bot sessions are excluded the same way as Feature usage / Sessions;
 *   - the days-since buckets at their boundaries (0 | 1–7 | 8–30 | >30);
 *   - the previous period is the same length, and is refused when it reaches the edge;
 *   - a window before the edge says "not recorded", never 0 %.
 *
 *   node test/run_dashboard_players.js [--inject=<name>] [--list-injections]
 */
'use strict';
var fs = require('fs');
var path = require('path');

var GREEN = '\x1b[32m', RED = '\x1b[31m', BOLD = '\x1b[1m', RST = '\x1b[0m';
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  var ok = !!cond;
  if (ok) nPass++; else nFail++;
  console.log((ok ? '  ' + GREEN + 'PASS' + RST + '  ' : '  ' + RED + 'FAIL' + RST + '  ') + name + (note ? '  -- ' + note : ''));
  return ok;
}
function head(s) { console.log('\n' + BOLD + s + RST); }

var ARG = process.argv.slice(2).join(' ');
var INJECT = (/--inject=([\w-]+)/.exec(ARG) || [])[1] || null;
var INJECTIONS = {
  'no-since-guard': ['returning.js', ' AND timestamp >= ${SINCE_SQL}${bots.where}', '${bots.where}'],
  'no-dev-filter': ['returning.js', "WHERE blob1 = 'session_start' AND blob2 <> 'dev' AND double13 >= 0", "WHERE blob1 = 'session_start' AND double13 >= 0"],
  'no-bots': ['returning.js', '${SINCE_SQL}${bots.where}', '${SINCE_SQL}'],
  'week-bucket-off-by-one': ['returning.js', 'test: (d) => d >= 1 && d <= 7', 'test: (d) => d >= 1 && d < 7'],
  'same-day-dropped': ['returning.js', 'test: (d) => d === 0', 'test: (d) => d === -9'],
  'share-of-all-sessions': ['returning.js', 'pct(cur.buckets[i], cur.ret)', 'pct(cur.buckets[i], cur.total)'],
  'first-counted-as-returning': ['returning.js', 'if (Number(row.r) === 1) {', 'if (Number(row.r) >= 0) {'],
  'prior-reaches-edge': ['returning.js', 'if (prior.from <= RETURNING_SINCE_DAY) {', "if (prior.from < '2026-01-01') {"],
  'edge-note-missing': ['returning.js', 'const edge = from < nextDay(RETURNING_SINCE_DAY)', 'const edge = false'],
  'pre-edge-reads-zero': ['returning.js', 'if (to < RETURNING_SINCE_DAY) {', 'if (false) {'],
  'prior-not-same-length': ['returning.js', 'const prior = priorRange(from, to);', 'const prior = priorRange(to, to);'],
};
if (/--list-injections/.test(ARG)) { Object.keys(INJECTIONS).forEach(function (k) { console.log(k); }); process.exit(0); }

function injectSrc(rel, src) {
  if (!INJECT) return src;
  var spec = INJECTIONS[INJECT];
  if (!spec) throw new Error('unknown injection: ' + INJECT);
  if (spec[0] !== rel) return src;
  if (src.indexOf(spec[1]) < 0) throw new Error('injection "' + INJECT + '" did not match its anchor in ' + rel);
  return src.split(spec[1]).join(spec[2]);
}
function loadEsm(ROOT, entry, stubs) {
  var built = {};
  function build(rel) {
    if (built[rel]) return built[rel];
    var src = Object.prototype.hasOwnProperty.call(stubs, rel) ? stubs[rel]
      : injectSrc(rel, fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8'));
    src = src.replace(/from\s+'\.\/([\w.]+\.js)'/g, function (_, dep) { return "from '" + build(dep) + "'"; });
    built[rel] = 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64');
    return built[rel];
  }
  return import(build(entry));
}

/* ---- the fake store. Keyed on the UTC start the window clause asks for (Eastern midnight). */
var SESSIONS = {};   // windowStartUtc -> rows {s, r, d, dev?, bot?, pre?}
var BOTS = [];       // session ids the bot probe returns
var BOT_FAIL = false;
var SEEN_SQL = [];
function rowsFor(q) {
  var m = /timestamp >= toDateTime\('(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)'\)/.exec(q);
  return (m && SESSIONS[m[1]]) || [];
}
function fakeSql(token, q) {
  var s = String(q).replace(/\s+/g, ' ');
  SEEN_SQL.push(s);
  if (s.indexOf('WHERE double11 = 1') !== -1) {
    if (BOT_FAIL) return Promise.reject(new Error('simulated bot probe failure'));
    return Promise.resolve(BOTS.map(function (b) { return { s: b }; }));
  }
  if (s.indexOf("blob1 = 'session_start'") !== -1) {
    // Honour the filters the query actually carries, so dropping one lets the fixture's bad rows in.
    var out = rowsFor(s).filter(function (r) {
      if (r.dev && s.indexOf("blob2 <> 'dev'") === -1) return true;
      if (r.dev) return false;
      if (r.pre && s.indexOf("timestamp >= toDateTime('2026-10-01 19:04:32')") !== -1) return false;
      if (r.bot && s.indexOf("'" + r.s + "'") !== -1 && s.indexOf('blob4 NOT IN') !== -1) return false;
      return true;
    });
    return Promise.resolve(out.map(function (r) { return { s: r.s, r: r.r, d: r.d }; }));
  }
  return Promise.reject(new Error('unexpected sql: ' + s.slice(0, 120)));
}
globalThis.__RD_FAKE_SQL = fakeSql;
var FAKE_CFAPI = 'export const DATASET = "reactor_dynamics_usage";\nexport const sql = globalThis.__RD_FAKE_SQL;\n'
  + 'export const gql = () => { throw new Error("no gql"); };\nexport const ACCOUNT = "a"; export const SITE_TAG = "t";\n';

function rets(prefix, days) { return days.map(function (d, i) { return { s: prefix + 'r' + i, r: 1, d: d }; }); }
function firsts(prefix, n) { var a = []; for (var i = 0; i < n; i++) a.push({ s: prefix + 'f' + i, r: 0, d: 0 }); return a; }

(async function main() {
  var ROOT = path.join(__dirname, '..');
  var RT = await loadEsm(ROOT, 'returning.js', { 'cfapi.js': FAKE_CFAPI });
  console.log(BOLD + '\nDashboard player blocks' + RST + (INJECT ? RED + '   [INJECTED: ' + INJECT + ']' + RST : ''));

  /* 1. A December week (EST: Eastern midnight = 05:00Z). Current: 4 first visits + 6 returning
   *    at the bucket boundaries 0, 3, 7, 8, 30, 31, plus a dev row and a bot row that must not
   *    count. Previous 7 days: 4 first + 1 returning = 20 %. */
  head('1. new vs returning, the buckets, and the previous period');
  SESSIONS['2026-12-01 05:00:00'] = firsts('c', 4).concat(rets('c', [0, 3, 7, 8, 30, 31]))
    .concat([{ s: 'cdev', r: 1, d: 2, dev: true }, { s: 'cbot', r: 1, d: 2, bot: true }]);
  SESSIONS['2026-11-24 05:00:00'] = firsts('p', 4).concat(rets('p', [5]));
  BOTS = ['cbot'];
  SEEN_SQL.length = 0;
  var h1 = await RT.returningSection('tok', '2026-12-01', '2026-12-07');
  ck('tiles: 10 simulator sessions, 4 new, 6 returning, 60% returning',
     /<div class="v">10<\/div><div class="k">Simulator sessions<\/div>/.test(h1)
     && /<div class="v">4<\/div><div class="k">New players<\/div>/.test(h1)
     && /<div class="v">6<\/div><div class="k">Returning players<\/div>/.test(h1)
     && /<div class="v">60%<\/div><div class="k">Returning<\/div>/.test(h1),
     (h1.match(/<div class="v">[^<]*<\/div><div class="k">[^<]*/g) || []).join(' | '));
  ck('previous period is the 7 days before, 20% (1 of 5), "up 40 points"',
     /Previous 7 day\(s\) \(2026-11-24 to 2026-11-30\): <b>20% returning<\/b> \(1 of 5 sessions\), so up 40 points\./.test(h1));
  ck('buckets at their boundaries: same day 1 | 1–7 days 2 (3, 7) | 8–30 days 2 (8, 30) | over 30 days 1 (31)',
     /came back the same day<\/td><td class="num">1<\/td>/.test(h1)
     && /came back after 1–7 days<\/td><td class="num">2<\/td>/.test(h1)
     && /came back after 8–30 days<\/td><td class="num">2<\/td>/.test(h1)
     && /came back after more than 30 days<\/td><td class="num">1<\/td>/.test(h1));
  ck('bucket shares are of returning players (1 of 6 = 16.7%, 2 of 6 = 33.3%), not of all sessions',
     /came back the same day<\/td><td class="num">1<\/td><td><div class="bar"><i style="width:16.7%"><\/i><b>16.7%<\/b>/.test(h1)
     && /1–7 days<\/td><td class="num">2<\/td><td><div class="bar"><i style="width:33.3%"><\/i><b>33.3%<\/b>/.test(h1));
  var q1 = SEEN_SQL.filter(function (s) { return s.indexOf("blob1 = 'session_start'") !== -1; })[0] || '';
  ck('the read carries the since-edge, the dev filter, double13 >= 0 and the bot exclusion',
     q1.indexOf("timestamp >= toDateTime('2026-10-01 19:04:32')") !== -1 && q1.indexOf("blob2 <> 'dev'") !== -1
     && q1.indexOf('double13 >= 0') !== -1 && q1.indexOf("blob4 NOT IN ('cbot')") !== -1, q1.slice(0, 160));
  ck('the window is Eastern midnight to midnight: 2026-12-01 05:00Z up to 2026-12-08 05:00Z',
     q1.indexOf("timestamp >= toDateTime('2026-12-01 05:00:00') AND timestamp < toDateTime('2026-12-08 05:00:00')") !== -1);
  ck('no edge note on a window wholly after the edge', !/Counted from 2026-10-01/.test(h1));

  /* 2. A window starting on the edge day: counted from the edge, prior period refused. Pre-edge
   *    rows (written by the old Worker, reading 0 = "first visit") must not count. EDT: 04:00Z. */
  head('2. the since-edge');
  SESSIONS['2026-10-01 04:00:00'] = firsts('e', 1).concat(rets('e', [2]))
    .concat([{ s: 'old1', r: 0, d: 0, pre: true }, { s: 'old2', r: 0, d: 0, pre: true }]);
  SEEN_SQL.length = 0;
  var h2 = await RT.returningSection('tok', '2026-10-01', '2026-10-07');
  ck('pre-edge rows are not counted as first visits: 2 sessions, 50% returning',
     /<div class="v">2<\/div><div class="k">Simulator sessions<\/div>/.test(h2) && /<div class="v">50%<\/div>/.test(h2));
  ck('the page says it counts from 2026-10-01 (Alpha 1.8.1)', /Counted from 2026-10-01 \(Alpha 1\.8\.1\)/.test(h2));
  ck('the previous 7 days reach the edge, so no comparison is made (and none is queried)',
     /No earlier period to compare: the 7 day\(s\) before this window \(2026-09-24 to 2026-09-30\)/.test(h2)
     && SEEN_SQL.filter(function (s) { return s.indexOf("blob1 = 'session_start'") !== -1; }).length === 1);
  var h2b = await RT.returningSection('tok', '2026-09-01', '2026-09-07');
  ck('a window wholly before the edge says "not recorded", never 0%',
     /^<p class="muted">Not recorded for this window: the simulator started reporting returning players on 2026-10-01/.test(h2b)
     && !/%/.test(h2b));

  /* 3. Empty and degraded windows. */
  head('3. empty window, bot probe failure');
  var h3 = await RT.returningSection('tok', '2026-11-10', '2026-11-12');
  ck('an empty window prints a dash, refuses the comparison, and says no returning players',
     /<div class="v">—<\/div><div class="k">Returning<\/div>/.test(h3)
     && /No comparison: this window has no simulator sessions\./.test(h3) && /No returning players in this window\./.test(h3));
  BOT_FAIL = true;
  var h4 = await RT.returningSection('tok', '2026-12-01', '2026-12-07');
  BOT_FAIL = false;
  ck('a failed bot probe is said, and the bot session is then counted (11 sessions)',
     /The bot filter could not be read/.test(h4) && /<div class="v">11<\/div><div class="k">Simulator sessions<\/div>/.test(h4));
  ck('the block says what one count is and that no identifier is sent',
     /One count per simulator session \(a browser visit\), not per person/.test(h1));

  tally();
})().catch(function (e) {
  ck('the run completed without an unhandled exception', false, String(e && e.message || e).slice(0, 160));
  tally();
});

function tally() {
  console.log('\n' + BOLD + (nFail === 0 ? GREEN + 'PASS' : RED + 'FAIL') + RST + '  ' + nPass + ' passed, ' + nFail + ' failed, ' + (nPass + nFail) + ' checks');
  if (INJECT) {
    var caught = nFail > 0;
    console.log((caught ? GREEN + 'INJECTION CAUGHT' : RED + 'INJECTION MISSED') + RST + ' — "' + INJECT + '" reddened ' + nFail + ' check(s).');
    process.exit(caught ? 0 : 1);
  }
  process.exit(nFail === 0 ? 0 : 1);
}
