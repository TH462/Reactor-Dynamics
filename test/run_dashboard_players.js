/*
 * run_dashboard_players.js — the player blocks on the dashboard's Analytics page:
 * Returning players (worker/src/returning.js; owner, 2026-12-15: "Add the returning players to
 * the analytics"). And Feedback (worker/src/feedback.js; owner, 2026-12-15: "Has anybody actually
 * clicked on the feedback button and seen that screen?"): opened by button, sent, closed unsent,
 * and bug reports received in the window, edges included.
 *
 * Renders from FIXTURE ROWS through a fake cfapi.sql keyed on the window each query asks for, so
 * every number below is one the fixture fixes. What it guards:
 *   - the since-edge: rows before the Worker carried the pair read 0 = "first visit", so the read
 *     must carry the 2026-10-01 21:04:53 UTC timestamp (measured) AND double13 >= 0;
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
  'double13-unguarded': ['returning.js', '!Number(any[0] && any[0].n) ? []', 'false ? []'],
  'no-dev-filter': ['returning.js', "WHERE blob1 = 'session_start' AND ${channelSql(site)} AND double13 >= 0", "WHERE blob1 = 'session_start' AND blob2 <> 'dev' AND double13 >= 0"],
  'no-bots': ['returning.js', '${SINCE_SQL}${bots.where}', '${SINCE_SQL}'],
  'week-bucket-off-by-one': ['returning.js', 'test: (d) => d >= 1 && d <= 7', 'test: (d) => d >= 1 && d < 7'],
  'same-day-dropped': ['returning.js', 'test: (d) => d === 0', 'test: (d) => d === -9'],
  'share-of-all-sessions': ['returning.js', 'pct(cur.buckets[i], cur.ret)', 'pct(cur.buckets[i], cur.total)'],
  'first-counted-as-returning': ['returning.js', 'if (Number(row.r) === 1) {', 'if (Number(row.r) >= 0) {'],
  'prior-reaches-edge': ['returning.js', 'if (prior.from <= RETURNING_SINCE_DAY) {', "if (prior.from < '2026-01-01') {"],
  'edge-note-missing': ['returning.js', 'const edge = from < nextDay(RETURNING_SINCE_DAY)', 'const edge = false'],
  'pre-edge-reads-zero': ['returning.js', 'if (to < RETURNING_SINCE_DAY) {', 'if (false) {'],
  'tile-says-players': ['returning.js', '<div class="k">Returning sessions</div>', '<div class="k">Returning players</div>'],
  'nav-no-wrap': ['render.js', 'nav { display:flex; flex-wrap:wrap;', 'nav { display:flex; flex-wrap:nowrap;'],
  'fb-close-counts-sent': ['feedback.js', "(k) => k === 'false'", '(k) => true'],
  'fb-accepted-any': ['feedback.js', "AND blob5 LIKE '%:${ok}' ", ''],
  'fb-accepted-added-up': ['feedback.js', "sentBy('true'), sentBy('false')]);", "3, sentBy('false')]);"],
  'fb-rating-by-id': ['feedback.js', "nameOf((o.kind === 'guided' ? 'scenario:' : o.kind === 'walkthrough' ? '' : 'lesson:') + o.id)", 'o.id'],
  'fb-bundle-upper-inclusive': ['feedback.js', 'ms >= lo && ms < hi', 'ms >= lo && ms <= hi'],
  'fb-bundle-no-cursor': ['feedback.js', 'cursor = listed.truncated ? listed.cursor : undefined;', 'cursor = undefined;'],
  'fb-bundle-oldest-1000': ['feedback.js', "prefix: 'bundles/' + day + '/'", "prefix: 'bundles/'"],
  'fb-bundle-last-evening': ['feedback.js', 'day <= nextDay(to)', 'day <= to'],
  'fb-bundle-no-cap': ['feedback.js', 'days.slice(-92)', 'days.slice(0)'],
  'fb-bundle-all': ['feedback.js', 'if (Number.isFinite(ms) && ms >= lo && ms < hi && (!site || siteOf(o.customMetadata && o.customMetadata.origin) === site)) n++;', 'n++;'],
  'fb-no-dev': ['feedback.js', "AND ${channelSql(site)} AND ${since}${bots.where}`", "AND blob2 <> 'dev' AND ${since}${bots.where}`"],
  'fb-no-bots': ['feedback.js', '${since}${bots.where}`;', '${since}`;'],
  'fb-from-mislabel': ['feedback.js', "keyN('feedback_open', (x) => x === k)", "keyN('feedback_open', (x) => x === 'header')"],
  'fb-empty-says-zero': ['feedback.js', '(opened || tried || quit', '(true'],
  'fb-nudge-pct-of-opened': ['feedback.js', "pctBar((100 * clicked) / shown, Math.round((100 * clicked) / shown) + '%')", "pctBar((100 * clicked) / opened, Math.round((100 * clicked) / opened) + '%')"],
  'fb-rating-kinds-merged': ['feedback.js', "const id = m[1] + ':' + m[2];", 'const id = m[1];'],
  'fb-rating-lesson-dropped': ['feedback.js', '(walkthrough|guided|lesson|mission):(up|down)', '(walkthrough|guided):(up|down)'],
  'fb-rating-pct-of-down': ['feedback.js', 'Math.round((100 * o.up) / (o.up + o.down))', 'Math.round((100 * o.down) / (o.up + o.down))'],
  'fb-step-sorted-by-total': ['feedback.js', 'sort((a, b) => b.down - a.down || (b.up + b.down)', 'sort((a, b) => (b.up + b.down)'],
  'fb-step-kind-dropped': ['feedback.js', "/^(.+)\\.(\\d+):step:(up|down)$/", "/^(.+)\\.(\\d+):stp:(up|down)$/"],
  'fb-step-in-leg-table': ['feedback.js', '(walkthrough|guided|lesson|mission):(up|down)', '(walkthrough|guided|lesson|mission|step):(up|down)'],
  'fb-step-from-unlabelled': ['feedback.js', "  step_rating: '\"Leave feedback\" on a walkthrough or scenario step, after a 👎 there until Dec 21',", ''],
  'fb-step-empty-silent': ['feedback.js', "No step ratings in this window", "No ratings for steps"],
  'fb-scen-step-dropped': ['feedback.js', ":scenario_step:(up|down)$/ :", ":scen_step:(up|down)$/ :"],
  'fb-scen-step-as-walkthrough': ['feedback.js', "const re = kind === 'scenario_step' ?", "const re = false ?"],
  'fb-scen-step-empty-silent': ['feedback.js', 'No scenario step ratings in this window', 'No ratings for scenario steps'],
  'fb-cap-silent': ['feedback.js', 'byKey.length >= 2000 ?', 'byKey.length > 2000 ?'],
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
var FB = {};          // windowStartUtc -> { byKey, byEv }
function rowsForFb(q) {
  var m = /timestamp >= toDateTime\('(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d)'\)/.exec(q);
  return (m && FB[m[1]]) || { byKey: [], byEv: [] };
}
function fakeSql(token, q) {
  var s = String(q).replace(/\s+/g, ' ');
  SEEN_SQL.push(s);
  if (s.indexOf('WHERE double11 = 1') !== -1) {
    if (BOT_FAIL) return Promise.reject(new Error('simulated bot probe failure'));
    return Promise.resolve(BOTS.map(function (b) { return { s: b }; }));
  }
  if (s.indexOf("blob1 IN ('feedback_open', 'feedback_send', 'feedback_close', 'feedback_nudge', 'rating')") !== -1) {
    var fx = rowsForFb(s);
    return Promise.resolve(s.indexOf('blob5 AS k') !== -1 ? fx.byKey : fx.byEv);
  }
  if (s.indexOf("blob1 = 'feedback_send'") !== -1) {     // visits, each once, by how the send went
    var how = /blob5 LIKE '%:(true|false)'/.exec(s), sent = rowsForFb(s).sent || {};
    return Promise.resolve([{ n: how ? sent[how[1]] || 0 : 3 }]);
  }
  if (s.indexOf("blob1 = 'session_start'") !== -1) {
    // Honour the filters the query actually carries, so dropping one lets the fixture's bad rows in.
    var out = rowsFor(s).filter(function (r) {
      if (r.dev && s.indexOf("blob2 = 'public'") === -1) return true;       // the test site's row
      if (r.dev) return false;
      if (r.pre && s.indexOf("timestamp >= toDateTime('2026-10-01 21:04:53')") !== -1) return false;
      if (r.bot && s.indexOf("'" + r.s + "'") !== -1 && s.indexOf('blob4 NOT IN') !== -1) return false;
      return true;
    });
    if (s.indexOf('double13') === -1) return Promise.resolve([{ n: String(out.length) }]);
    if (!out.length) return Promise.reject(new Error('unable to find type of column: double13'));   // the live store's 422
    return Promise.resolve(out.map(function (r) { return { s: r.s, r: r.r, d: r.d }; }));
  }
  return Promise.reject(new Error('unexpected sql: ' + s.slice(0, 120)));
}
globalThis.__RD_FAKE_SQL = fakeSql;
var FAKE_CFAPI = 'export const DATASET = "reactor_dynamics_usage";\nexport const sql = globalThis.__RD_FAKE_SQL;\n'
  + 'export const COLUMNS_SINCE = "0"; export const COLUMNS_SINCE_TS = "0";\n'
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
  ck('tiles count SESSIONS, not players: 10 simulator sessions, 4 first-visit, 6 returning, 60% returning',
     /<div class="v">10<\/div><div class="k">Simulator sessions<\/div>/.test(h1)
     && /<div class="v">4<\/div><div class="k">First-visit sessions<\/div>/.test(h1)
     && /<div class="v">6<\/div><div class="k">Returning sessions<\/div>/.test(h1)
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
  var q1 = SEEN_SQL.filter(function (s) { return s.indexOf('double13') !== -1; })[0] || '';
  ck('the read carries the since-edge, the public site, double13 >= 0 and the bot exclusion',
     q1.indexOf("timestamp >= toDateTime('2026-10-01 21:04:53')") !== -1 && q1.indexOf("blob2 = 'public'") !== -1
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
     && SEEN_SQL.filter(function (s) { return s.indexOf('double13') !== -1; }).length === 1);
  var h2b = await RT.returningSection('tok', '2026-09-01', '2026-09-07');
  ck('a window wholly before the edge says "not recorded", never 0%',
     /^<p class="muted">Not recorded for this window: the simulator started reporting returning players on 2026-10-01/.test(h2b)
     && !/%/.test(h2b));

  /* 3. Empty and degraded windows. */
  head('3. empty window, bot probe failure');
  var h3 = await RT.returningSection('tok', '2026-11-10', '2026-11-12');
  ck('an empty window prints a dash, refuses the comparison, and says no returning players',
     /<div class="v">—<\/div><div class="k">Returning<\/div>/.test(h3)
     && /No comparison: this window has no simulator sessions\./.test(h3) && /No returning visits in this range\./.test(h3));
  BOT_FAIL = true;
  var h4 = await RT.returningSection('tok', '2026-12-01', '2026-12-07');
  BOT_FAIL = false;
  ck('a failed bot probe is said, and the bot session is then counted (11 sessions)',
     /The bot filter could not be read/.test(h4) && /<div class="v">11<\/div><div class="k">Simulator sessions<\/div>/.test(h4));
  ck('the block says what one count is and that no identifier is sent',
     /One count per simulator session \(a browser visit\), not per person/.test(h1));

  /* 4. FEEDBACK (owner, 2026-12-15: "Has anybody actually clicked on the feedback button and seen that
   *    screen?"). The same December week: 7 sessions opened (5 header, 2 settings, 1 level-complete — one
   *    session opened from two buttons), 3 pressed Send (2+1 accepted, 1 failed: one failed then
   *    succeeded), 4 closed without sending. Four stored reports straddle the window's edges; 2 fall in. */
  head('4. the feedback funnel');
  var FBM = await loadEsm(ROOT, 'feedback.js', { 'cfapi.js': FAKE_CFAPI });
  FB['2026-12-01 05:00:00'] = {
    byKey: [{ ev: 'feedback_open', k: 'header', n: 5 }, { ev: 'feedback_open', k: 'settings', n: 2 },
      { ev: 'feedback_open', k: 'level_complete', n: 1 }, { ev: 'feedback_send', k: 'true:true', n: 2 },
      { ev: 'feedback_send', k: 'false:true', n: 1 }, { ev: 'feedback_send', k: 'true:false', n: 1 },
      { ev: 'feedback_close', k: 'false', n: 4 }, { ev: 'feedback_close', k: 'true', n: 3 },
      // The nudge: 10 shown, 2 pressed, 5 timed out, 1 ✕, 2 clicked elsewhere. Ratings: startup leg 1
      // 3 up 1 down, a guided start 0 up 2 down, and the same id under the other kind kept apart.
      { ev: 'feedback_nudge', k: 'shown', n: 10 }, { ev: 'feedback_nudge', k: 'clicked', n: 2 },
      { ev: 'feedback_nudge', k: 'timeout', n: 5 }, { ev: 'feedback_nudge', k: 'x', n: 1 }, { ev: 'feedback_nudge', k: 'outside', n: 2 },
      { ev: 'rating', k: 'pwr_startup:walkthrough:up', n: 3 }, { ev: 'rating', k: 'pwr_startup:walkthrough:down', n: 1 },
      { ev: 'rating', k: 'steam_break_inside:guided:down', n: 2 }, { ev: 'rating', k: 'pwr_startup:guided:up', n: 1 },
      { ev: 'rating', k: 'opener_pwr2_hfp:lesson:up', n: 1 }, { ev: 'rating', k: 'opener_pwr2_hfp:lesson:down', n: 1 },
      // Per step (2026-12-16): heatup 3 1/4, heatup 12 3/2, startup 10 0/2, startup 2 5/0; 2 opened the form from a step's 👎.
      { ev: 'rating', k: 'pwr_startup.2:step:up', n: 5 }, { ev: 'rating', k: 'pwr_startup.10:step:down', n: 2 },
      { ev: 'rating', k: 'pwr_heatup.12:step:up', n: 3 }, { ev: 'rating', k: 'pwr_heatup.12:step:down', n: 2 },
      { ev: 'rating', k: 'pwr_heatup.3:step:up', n: 1 }, { ev: 'rating', k: 'pwr_heatup.3:step:down', n: 4 },
      { ev: 'feedback_open', k: 'step_rating', n: 2 },
      // Scenario rows (2026-12-16): TMI row 4 0/3, outside break row 2 2/1 -- and the SAME id as a walkthrough step kept apart.
      { ev: 'rating', k: 'three_mile_island.4:scenario_step:down', n: 3 }, { ev: 'rating', k: 'steam_break_outside.2:scenario_step:up', n: 2 },
      { ev: 'rating', k: 'steam_break_outside.2:scenario_step:down', n: 1 }, { ev: 'rating', k: 'steam_break_outside.2:step:up', n: 7 }],
    // One visit was accepted twice, with a recording and without: 3 by key, 2 visits.
    sent: { true: 2, false: 1 },
    byEv: [{ ev: 'feedback_open', n: 7 }, { ev: 'feedback_send', n: 3 }, { ev: 'feedback_close', n: 7 }],
  };
  /* An R2-shaped fake: ASCENDING keys, prefix, limit, cursor. bundles/<utc day>/<base36 ms>-<n>. 1500 old
   * reports on 2026-11-20 and 1200 inside the window: one unprefixed list({limit:1000}) would see only the old
   * ones (critic, 2026-12-15). Plus four at the window's edges, of which 2 fall in. In: 1200 + 2 = 1202. */
  var keyAt = function (ms, i) { return 'bundles/' + new Date(ms).toISOString().slice(0, 10) + '/' + ms.toString(36) + '-' + (i || 0) + '.json.gz'; };
  var makeBucket = function (keys) {
    keys = keys.slice().sort();
    return { calls: 0, list: function (o) {
      this.calls++;
      var all = keys.filter(function (k) { return k.indexOf(o.prefix) === 0; });
      var start = o.cursor ? Number(o.cursor) : 0, lim = Math.min(o.limit || 1000, 1000);
      var page = all.slice(start, start + lim), more = start + lim < all.length;
      return Promise.resolve({ objects: page.map(function (k) { return { key: k }; }), truncated: more, cursor: more ? String(start + lim) : undefined });
    } };
  };
  var bkeys = [keyAt(Date.UTC(2026, 11, 1, 4, 59)), keyAt(Date.UTC(2026, 11, 1, 5, 0)), keyAt(Date.UTC(2026, 11, 7, 23, 0)), keyAt(Date.UTC(2026, 11, 8, 3, 0)), keyAt(Date.UTC(2026, 11, 8, 5, 0))];
  for (var bi = 0; bi < 1500; bi++) bkeys.push(keyAt(Date.UTC(2026, 10, 20, 12, 0) + bi, bi));
  for (bi = 0; bi < 1200; bi++) bkeys.push(keyAt(Date.UTC(2026, 11, 3, 12, 0) + bi, bi));
  var BUCKET = makeBucket(bkeys);
  BOTS = ['cbot'];
  SEEN_SQL.length = 0;
  var f1 = await FBM.feedbackSection('tok', { BUNDLES: BUCKET }, '2026-12-01', '2026-12-07');
  var rowOf = function (h, label) { var m = new RegExp(label + '</td><td class="num">(\\d+)</td><td>([^<]*(?:<div class="bar"><i[^>]*></i><b>([^<]*)</b>)?)').exec(h); return m ? m[1] + (m[3] ? ' ' + m[3] : '') : '?'; };
  ck('opened the form: 7 sessions, 100%', rowOf(f1, '<b>Opened the feedback form</b>') === '7 100%', rowOf(f1, '<b>Opened the feedback form</b>'));
  ck('by button: header 5, Settings 2, finished level 1',
     rowOf(f1, 'from the feedback button in the header') === '5' && rowOf(f1, 'from Settings → Send feedback') === '2'
     && rowOf(f1, 'from the &quot;Send feedback&quot; button on a finished level') === '1',
     [rowOf(f1, 'from the feedback button in the header'), rowOf(f1, 'from Settings → Send feedback'), rowOf(f1, 'from the &quot;Send feedback&quot; button on a finished level')].join(' '));
  ck('pressed Send 3 (43%): accepted 2 (a visit that sent twice counts once), failed 1', rowOf(f1, 'Pressed Send') === '3 43%'
     && rowOf(f1, 'report accepted') === '2 29%' && rowOf(f1, 'send failed') === '1 14%',
     [rowOf(f1, 'Pressed Send'), rowOf(f1, 'report accepted'), rowOf(f1, 'send failed')].join(' | '));
  ck('closed without sending: 4 (57%) — a sent close is not the drop-off', rowOf(f1, 'Closed it without sending') === '4 57%', rowOf(f1, 'Closed it without sending'));
  ck('the nudge: saw it 10 (100%), pressed it 2 (20%); timed out 5, ✕ 1, clicked elsewhere 2',
     rowOf(f1, '<b>Saw the note</b>') === '10 100%' && rowOf(f1, 'Pressed it \\(opened the form\\)') === '2 20%'
     && rowOf(f1, 'went away on its own after 10 s') === '5 50%' && rowOf(f1, 'closed with ✕') === '1 10%'
     && rowOf(f1, 'dismissed by a click elsewhere') === '2 20%',
     [rowOf(f1, '<b>Saw the note</b>'), rowOf(f1, 'Pressed it \\(opened the form\\)'), rowOf(f1, 'went away on its own after 10 s'), rowOf(f1, 'closed with ✕'), rowOf(f1, 'dismissed by a click elsewhere')].join(' | '));
  ck('opened from the note: its own row in the by-button list (0 in this fixture, never folded into header)',
     rowOf(f1, 'from the one-time note pointing at the Feedback button') === '0', rowOf(f1, 'from the one-time note pointing at the Feedback button'));
  var rateRow = function (h, id, kind) { var m = new RegExp('<td>' + id + ' <span class="muted">' + kind + '</span></td><td class="num">(\\d+)</td><td class="num">(\\d+)</td><td class="num">(\\d+%)</td>').exec(h); return m ? m.slice(1).join(' ') : '?'; };
  ck('"Was this clear?": startup leg 1 3/1 75%, the guided start 0/2 0%, the same id as a scenario kept apart (1/0 100%), the opener lesson 1/1 50%',
     rateRow(f1, 'Start up the reactor', 'walkthrough') === '3 1 75%' && rateRow(f1, 'Steam break inside containment', 'scenario') === '0 2 0%'
     && rateRow(f1, 'pwr_startup', 'scenario') === '1 0 100%' && rateRow(f1, 'First lesson', 'lesson') === '1 1 50%' && /<th class="num">% 👍<\/th>/.test(f1),
     [rateRow(f1, 'Start up the reactor', 'walkthrough'), rateRow(f1, 'Steam break inside containment', 'scenario'), rateRow(f1, 'pwr_startup', 'scenario')].join(' | '));
  ck('bug reports received in the window: 1203 (one filed 22:00 EST on the last day, UTC 12-08) — past 1000 stored, newest included; Eastern midnight in, the next midnight out',
     /Bug reports received in this window: <b>1203<\/b>/.test(f1), (f1.match(/Bug reports received in this window: <b>\d+/) || ['?'])[0]);
  /* the per-step table (2026-12-16): most 👎 first, ties by total; never folded into the leg table */
  var stepTbl = (/<h3>Was this step clear\?<\/h3><table>([\s\S]*?)<\/table>/.exec(f1) || ['', ''])[1];
  var stepOrder = []; stepTbl.replace(/<td>([^<]+)<\/td><td class="num">(\d+)<\/td><td class="num">(\d+)<\/td><td class="num">(\d+)<\/td><td class="num">(\d+%)<\/td>/g,
    function (_, leg, st, up, dn, pc) { stepOrder.push(leg + '.' + st + ' ' + up + '/' + dn + ' ' + pc); return _; });
  ck('"Was this step clear?": one row per step, most 👎 first, ties by total (heatup 3 1/4, heatup 12 3/2, startup 10 0/2, a step-kind steam_break_outside.2 7/0, startup 2 5/0)',
     stepOrder.join(' | ') === 'Heat up the plant.3 1/4 20% | Heat up the plant.12 3/2 60% | Start up the reactor.10 0/2 0% | steam_break_outside.2 7/0 100% | Start up the reactor.2 5/0 100%'
     && /<th>Walkthrough<\/th><th class="num">Step<\/th>/.test(stepTbl), stepOrder.join(' | ') || '(no step table)');
  var scenTbl = (/<h3>Was this scenario step clear\?<\/h3><table>([\s\S]*?)<\/table>/.exec(f1) || ['', ''])[1];
  var scenOrder = []; scenTbl.replace(/<td>([^<]+)<\/td><td class="num">(\d+)<\/td><td class="num">(\d+)<\/td><td class="num">(\d+)<\/td><td class="num">(\d+%)<\/td>/g,
    function (_, id, st, up, dn, pc) { scenOrder.push(id + '.' + st + ' ' + up + '/' + dn + ' ' + pc); return _; });
  ck('"Was this scenario step clear?": its own table, most 👎 first (TMI row 4 0/3, outside break row 2 2/1), the walkthrough-kind row not folded in',
     scenOrder.join(' | ') === 'Three Mile Island.4 0/3 0% | Steam break outside containment.2 2/1 67%' && /<th>Scenario<\/th><th class="num">Row<\/th>/.test(scenTbl)
     && stepOrder.indexOf('steam_break_outside.2 7/0 100%') >= 0 && !/Three Mile/.test(stepTbl), scenOrder.join(' | ') || '(no scenario table)');
  ck('step ratings stay out of the per-walkthrough table', !/<td>pwr_(heatup|startup)\.\d+ <span class="muted">/.test(f1));
  ck('opened from a step\'s "leave feedback" link: its own row in the by-button list (2)', rowOf(f1, 'from &quot;Leave feedback&quot; on a walkthrough or scenario step, after a 👎 there until Dec 21') === '2',
     rowOf(f1, 'from &quot;Leave feedback&quot; on a walkthrough or scenario step, after a 👎 there until Dec 21'));
  var fq = SEEN_SQL.filter(function (s) { return s.indexOf("blob1 IN ('feedback_open'") !== -1; });
  ck('both reads exclude the test site and bot sessions, over the Eastern window',
     fq.length === 2 && fq.every(function (s) { return s.indexOf("blob2 = 'public'") !== -1 && s.indexOf("blob4 NOT IN ('cbot')") !== -1
       && s.indexOf("timestamp >= toDateTime('2026-12-01 05:00:00') AND timestamp < toDateTime('2026-12-08 05:00:00')") !== -1; }), (fq[0] || '').slice(0, 200));
  var pref = [], seenList = BUCKET.list;
  BUCKET.list = function (o) { pref.push(o.prefix); return seenList.call(this, o); };
  var fAll = await FBM.feedbackSection('tok', { BUNDLES: BUCKET }, '2026-03-01', '2026-12-07');
  BUCKET.list = seenList;
  var dset = {}; pref.forEach(function (x) { dset[x] = 1; });
  ck('an "All" window lists at most the last 92 UTC days (reports expire at 90), and still counts every stored report in them (2704: the window now holds the November 1500 and the 12-01 04:59Z one)',
     Object.keys(dset).length <= 92 && /Bug reports received in this window: <b>2704<\/b>/.test(fAll), Object.keys(dset).length + ' days listed');
  var f2 = await FBM.feedbackSection('tok', { BUNDLES: { list: function () { return Promise.resolve({ objects: [], truncated: false }); } } }, '2026-11-10', '2026-11-12');
  ck('an empty window says no one opened it OR it predates the tracking — never a table of zeros (the step table too)',
     /No one opened the feedback form in this window — or the window is from before/.test(f2) && !/<table>/.test(f2)
     && /No step ratings in this window, or the window is from before the per-step/.test(f2) && /No scenario step ratings in this window/.test(f2)
     && /Bug reports received in this window: <b>0<\/b>/.test(f2));
  /* the read is capped at 2000 rows (critic L3, 2026-12-16): at the cap the page says so, below it nothing */
  var full = []; for (var ti = 0; ti < 2000; ti++) full.push({ ev: 'rating', k: 'pwr_heatup.' + (ti + 1) + ':step:' + (ti % 2 ? 'up' : 'down'), n: 1 });
  FB['2026-11-20 05:00:00'] = { byKey: full, byEv: [] };
  var fT = await FBM.feedbackSection('tok', { BUNDLES: { list: function () { return Promise.resolve({ objects: [], truncated: false }); } } }, '2026-11-20', '2026-11-20');
  ck('a read that hits the 2000-row cap says it was truncated; a smaller one does not', /Truncated at 2000 rows/.test(fT) && !/Truncated at/.test(f1));
  var f3 = await FBM.feedbackSection('tok', { BUNDLES: { list: function () { return Promise.reject(new Error('r2 down')); } } }, '2026-12-01', '2026-12-07');
  ck('a bucket failure is said, not printed as 0', /<p class="err">Bug reports received could not be counted: <span class="mono">r2 down/.test(f3)
     && !/received in this window: <b>/.test(f3));

  /* 5. THE PHONE NAV (critic, 2026-12-15): one row pushed Sign out to 402 px on a 390 px screen
   *    (measured in Chromium at 390 px: Analytics 402 -> 390, Usage 397 -> 390 with this rule). */
  head('5. the nav wraps on a phone');
  var RN = await loadEsm(ROOT, 'render.js', {});
  var nm = /<style>[\s\S]*?<\/style>/.exec(RN.PAGE_HEAD || '') || [''];
  ck('the dashboard nav is a wrapping flex row with Sign out pushed to the end',
     /nav \{ display:flex; flex-wrap:wrap;/.test(nm[0]) && /nav form \{ display:inline; margin:0 0 0 auto; \}/.test(nm[0]),
     (nm[0].match(/nav \{[^}]*\}/) || ['(no nav rule)'])[0]);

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
