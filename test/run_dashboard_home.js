/*
 * run_dashboard_home.js — the front page of the ops dashboard (worker/src/home.js; OWNER, 2026-12-22:
 * "Revamp the entire analytics site with a dashboard") and the names it prints (names.js).
 *
 * Drives handleDashboard with a real sign-in, the real SQL text answered by a small reader over
 * fixture events (a filter applies only if the query asks for it), node:sqlite for the daily store
 * and a fake bucket. The clock is fixed. No network.
 *
 *   node test/run_dashboard_home.js [--inject=<name>] [--list-injections] [--html=<folder>]
 */
'use strict';
var fs = require('fs'), path = require('path');
var DatabaseSync = require('node:sqlite').DatabaseSync;
var ROOT = path.join(__dirname, '..');
var nPass = 0, nFail = 0;
function ck(name, cond, note) {
  if (cond) nPass++; else nFail++;
  console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (!cond && note !== undefined ? '  -- ' + note : ''));
}
var INJECT = (/--inject=([\w-]+)/.exec(process.argv.join(' ')) || [])[1] || null;
var OUT = (/--html=(\S+)/.exec(process.argv.join(' ')) || [])[1] || null;
var INJECTIONS = {
  'gap-as-zero': ['daily.js', 'p ? p.opened : null, p ? p.played : null', 'p ? p.opened : 0, p ? p.played : 0'],
  'empty-not-asked-again': ['cfapi.js', 'nothing(rows) ? ask(token, q) : rows', 'rows'],
  'contradiction-printed': ['home.js', "if (!rows.length && starts.some(", 'if (false && starts.some('],
  'gap-joined': ['charts.js', 'if (v == null) { open = false; return; }', 'if (v == null) return;'],
  'utc-days': ['daily.js', "const dayOf = (h) => etDay(Date.parse(String(h).replace(' ', 'T') + 'Z'));", 'const dayOf = (h) => String(h).slice(0, 10);'],
  'today-looks-done': ['charts.js', "data-partial=\"1\"", ''],
  'range-ignored': ['range.js', 'back(today, days - 1)', 'back(today, 29)'],
  'release-unmarked': ['daily.js', 'rel: rel ? rel.get(day)', 'rel: false ? rel.get(day)'],
  'chart-error-silent': ['home.js', "].filter((x) => x[0].err).map((x) => failed(", "].filter((x) => false).map((x) => failed("],
  'small-sample-judged': ['walkthroughs.js', 'export const MIN_STARTS = 8;', 'export const MIN_STARTS = 1;'],
  'fall-unflagged': ['walkthroughs.js', 'f.hit.concat(t.hit)', 't.hit'],
  'slow-unflagged': ['walkthroughs.js', 'f.hit.concat(t.hit)', 'f.hit'],
  'moved-steps-compared': ['walkthroughs.js', 'by.get(r).steps === cur.steps)', 'true)'],
  'newest-by-date': ['walkthroughs.js', 'return i >= 0 ? (a[i] < b[i] ? 1 : -1) : x < y ? 1 : -1;', 'return x < y ? 1 : -1;'],
  'alpha-needed': ['walkthroughs.js', "const rel = order.find((r) => short(r) === short(url.searchParams.get('v') || '')) || order[0];", "const rel = order.find((r) => r === 'Alpha ' + url.searchParams.get('v')) || order[0];"],
  'dates-needed': ['walkthroughs.js', 'if (runsR.err) return fail(runsR.err);', 'if (runsR.err || relR.err) return fail(runsR.err || relR.err);'],
  'dates-silent': ['walkthroughs.js', "(relR.err ? '<p", "(false ? '<p"],
  'sure-unsaid': ['walkthroughs.js', 'fewer than 1 page in 10 would show any warning here', ''],
  'list-sinks-page': ['dashboard.js', 'const listP = attempt(async () => {', 'const listP = (async (f) => ({ v: await f() }))(async () => {'],
  'list-failure-silent': ['dashboard.js', "(list.err ? failed('The reports', list) : ", "(false ? '' : "],
  'report-no-limit': ['dashboard.js', 'const got = await attempt(() => fetchBundle(env, key));', 'const got = { v: await fetchBundle(env, key) };'],
  'expired-is-zero': ['dashboard.js', 'day < oldest ? null : ', ''],
  'expired-unsaid': ['dashboard.js', "empty: 'Nothing to show for these dates.", "none: 'Nothing to show for these dates."],
  'long-word-widens': ['render.js', 'pre-wrap; overflow-wrap:anywhere;', 'pre-wrap;'],
  'card-min-320': ['render.js', 'minmax(min(100%,320px),1fr)', 'minmax(320px,1fr)'],
  'empty-chart-drawn': ['home.js', "empty: site.err || play.err ? '' : 'Nothing was recorded in these dates.'", "empty: ''"],
  'days-400-is-30': ['range.js', "if (raw === 'all' || n > KEPT_DAYS) return", "if (raw === 'all') return"],
  'dip-is-loss': ['walkthroughs.js', 'most = Math.max(most, o.at.has(i) ? o.at.get(i).n : 0);', 'most = o.at.has(i) ? o.at.get(i).n : 0;'],
  'worse-not-on-overview': ['home.js', "!w30.items ? ''", "true ? ''"],
  'parts-dropped': ['walkthroughs.js', 'parts.forEach((r) => {', '[].forEach((r) => {'],
  'missions-as-lessons': ['walkthroughs.js', "!/^opener_/.test(id)) return;", "false) return;"],
  'few-unfolded': ['walkthroughs.js', 'const FEW = 5;', 'const FEW = 0;'],
  'range-dropped': ['render.js', "'?view=' + view + d", "'?view=' + view"],
  'dates-ignored': ['range.js', "if (q('from') || q('to')) {", "if (false) {"],
  'url-range-dropped': ['render.js', "['days', 'from', 'to'].map((k) => (/^", "['from', 'to'].map((k) => (/^"],
  'forged-range': ['render.js', "/^[\\w-]{1,10}$/.test(url.searchParams.get(k) || '')", "url.searchParams.get(k)"],
  'reversed-unsaid': ['range.js', "(r.error ? '<p", "(false ? '<p"],
  'reports-chart-gone': ['dashboard.js', "': ' + inRange + ' in this range", "': ' + 0 + ' in this range"],
  'ratings-gone': ['dashboard.js', "site.</p>' + use.v)", "site.</p>')"],
  'health-unlinked': ['home.js', "<a href=\"?view=health' + siteQs(site) + '\">Health</a></p>", '</p>'],
  'no-auth': ['dashboard.js', "if (!session) return loginPage(", "if (!session && url.searchParams.get('view')) return loginPage("],
  'no-auth-reports': ['dashboard.js', "if (!session) return loginPage(", "if (!session && url.searchParams.get('view') !== 'reports') return loginPage("],
  'opened-is-played': ['home.js', "const PLAYED = \"('command',", "const PLAYED = \"('session_start', 'command',"],
  'includes-today': ['home.js', 'const to = prevDay(today);', 'const to = today;'],
  'short-week': ['home.js', 'i < 6', 'i < 5'],
  'fake-prior': ['home.js', 'const hasPrior = feed.v &&', 'const hasPrior = true || feed.v &&'],
  'bots-counted': ['home.js', "windowClause(a, b)}${bots.where}", 'windowClause(a, b)}'],
  'dev-counted': ['home.js', "`${channelSql(site)} AND blob4 <> ''", "`blob4 <> ''"],
  'throttle-counted': ['home.js', "AND blob4 <> '' AND", 'AND'],
  'quit-though-finished': ['home.js', "if (reason === 'complete') o.done = true;", "o.done = reason === 'complete';"],
  'quit-first-ending': ['home.js', 'o.step = num(r.step);', 'if (o.first == null) o.first = num(r.step); o.step = o.first;'],
  'step-from-zero': ['home.js', "', step ' + (q.step + 1)", "', step ' + q.step"],
  'internal-referrer': ['home.js', "r.kind === 'external'", 'r.host'],
  'error-as-zero': ['range.js', "return { err: String((e && e.message) || e).slice(0, 200) };", 'return { v: 0 };'],
  'always-alive': ['home.js', 'nowMs - feed.v.last > QUIET_HOURS * 3600000', 'false'],
  'gap-unsaid': ['home.js', 'if (missing) problems', 'if (false) problems'],
  'raw-note': ['home.js', "'</span>' + esc(n.text)", "'</span>' + n.text"],
  'raw-name': ['home.js', "'<div class=\"fin\"><div><span>' + esc(f.name)", "'<div class=\"fin\"><div><span>' + f.name"],
  'raw-top': ['charts.js', "'<div class=\"rk\"><div><span>' + esc(r.name)", "'<div class=\"rk\"><div><span>' + (r.name)"],
  'raw-key': ['home.js', 'encodeURIComponent(n.key)', 'n.key'],
  'retired-by-id': ['names.js', "if (own(RETIRED, k)) return RETIRED[k] + ' (retired)';", ''],
  'double9-unguarded': ['home.js', 'const rows = num(any[0] && any[0].n) ?', 'const rows = true ?'],
  'alive-on-site-pages': ['home.js', '${channelSql(site)}${SIM_ROWS}${bots.where}`', '${channelSql(site)}${bots.where}`'],
  'alive-on-bots': ['home.js', '${SIM_ROWS}${bots.where}`', '${SIM_ROWS}`'],
  'gap-says-none': ['home.js', "(missing ? 'Not recorded", "(false ? 'Not recorded"],
  'www-apart': ['home.js', ".replace(/^www\\./, '')", ''],
  'visits-finished': ['home.js', "'Parts finished', sum(fin)", "'Finished', sum(fin)"],
  'footer-all-visits': ['home.js', 'Played and Came back count visits', 'Each number counts visits'],
  'heartbeat-blanks-all': ['home.js', 'const prev = prior(prev0)', 'if (feed.err) { cur.err = feed.err; delete cur.v; } const prev = prior(prev0)'],
  'heartbeat-no-prior': ['home.js', 'feed.err ? { err: feed.err } : hasPrior', 'hasPrior'],
  'no-timeout': ['range.js', "seconds.')), WAIT_MS)", "seconds.')), 60000)"],
  'edge-finish-lost': ['home.js', 'const any = await sql(', 'const any = !starts.length ? [] : await sql('],
  'edge-finish-mixed': ['home.js', 'if (!o.began) f.earlier++;', ''],
  'edge-lesson-mixed': ['home.js', "if (f.kind !== 'Walkthrough')", 'if (false)'],
  'resume-is-quit': ['home.js', 'o.began = true; o.step = null;', 'o.began = true;'],
  'batch-order-lost': ['home.js', 'num(a.st) - num(b.st)', '0'],
  'bot-list-read-again': ['home.js', 'readReturning(t, w.from, w.to, bots, site)', 'readReturning(t, w.from, w.to, null, site)'],
  'bot-error-hidden': ['home.js', "(live ? botNote(bots, esc) : '')", "''"],
  'double13-unguarded': ['returning.js', '!Number(any[0] && any[0].n) ? []', 'false ? []'],
  'wording-unsaid': ['home.js', 'Wording from the newest version.', ''],
  'no-unit': ['home.js', "' <small>' + unit", "' <small>' + ''"],
  'tenth-is-middle': ['walkthroughs.js', '(a, b) => a - b), 0.9)', '(a, b) => a - b), 0.5)'],
  'xx-raw': ['names.js', "if (code === 'XX') return 'Unknown';", ''],
  't1-raw': ['names.js', "if (code === 'T1') return 'Tor';", ''],
  'site-filter-off': ['dashboard.js', "filter((o) => !only || o.site === only)", 'filter(() => true)'],
  'site-lost-on-range': ['range.js', "'days=' + days + siteQs(r.site)", "'days=' + days"],
  'form-both-sites': ['feedback.js', "${channelSql(site)} AND ${since}${bots.where}`).then", "blob2 <> 'dev' AND ${since}${bots.where}`).then"],
  'version-from-old-tab': ['report_site.js', 'if (!last || newer(r.p, last.p)) l.push(r);', 'l.push(r);'],
  'version-later': ['report_site.js', '.filter((v) => v.t <= ms)', '.filter(() => true)'],
  'version-own-unread': ['report_site.js', 'if (own) return own;', ''],
  'site-by-any-name': ['dashboard.js', "Object.prototype.hasOwnProperty.call(ONLY_OLD, old) ? ONLY_OLD[old]", 'ONLY_OLD[old] ? ONLY_OLD[old]'],
  'forged-words': ['dashboard.js', "typeof bundle[k] !== 'string'", 'false'],
  'version-holds-front': ['home.js', "    const keys = [], origins = new Map();\n    let cursor;", "    await readVersions(env.CF_ANALYTICS_TOKEN); const keys = [], origins = new Map();\n    let cursor;"],
  'version-off-front': ['home.js', "fromOf(n, vers.v)", "''"],
  'two-sites-swapped': ['report_site.js', "public: 'public', test: 'preview' }", "public: 'preview', test: 'public' }"],
  'two-sites-test-is-not-dev': ['report_site.js', "blob2 = '${CHANNEL_OF[site === 'test' ? 'test' : 'public']}'", "blob2 <> 'dev'"],
  'two-sites-unmarked-on-public': ['report_site.js', "(site) => `blob2", "(site) => site !== 'test' ? \"blob2 IN ('public', '')\" : `blob2"],
  'two-sites-default-changed': ['render.js', "=== 'test' ? 'test' : DEFAULT_SITE", "=== 'public' ? DEFAULT_SITE : 'test'"],
  'two-sites-menu-drops-it': ['range.js', 'qs: r.qs + siteQs(site)', 'qs: r.qs'],
  'two-sites-form-drops-it': ['range.js', "+ siteField(r.site) + more", '+ more'],
  'two-sites-fixed-pages-drop-it': ['render.js', 'datesOf(range) + siteQs(readSite(range))', 'datesOf(range)'],
  'two-sites-visit-drops-it': ['sessions.js', "'from', 'to', 'site', 'sort'", "'from', 'to', 'sort'"],
  'two-sites-visit-shown-anyway': ['sessions.js', 'if (from !== side)', 'if (false)'],
  'two-sites-overview-play': ['home.js', 'range.to, PLAYED, bots.where, site))', 'range.to, PLAYED, bots.where))'],
  'two-sites-overview-worse': ['home.js', 'SIM_ROWS + bots.where, site)),', 'SIM_ROWS + bots.where)),'],
  'two-sites-website-line-on-test': ['home.js', "from = test ? 1 : 0", 'from = 0'],
  'two-sites-visitors-on-test': ['analytics.js', "if (site === 'test') return testVisitors", "if (false) return testVisitors"],
  'two-sites-players': ['players_view.js', 'windowClause(kept, today), site)', 'windowClause(kept, today))'],
  'two-sites-reports-on-overview': ['home.js', 'bundlesInWindow(env, w.from, today)', 'bundlesInWindow(env, w.from, today, site)'],
  'two-sites-walkthroughs': ['walkthroughs.js', 'readRuns(t, since + SIM_ROWS + b.where, site)', 'readRuns(t, since + SIM_ROWS + b.where)'],
  'two-sites-step-details': ['walkthroughs.js', 'readDetails(t, since + SIM_ROWS + b.where, site)', 'readDetails(t, since + SIM_ROWS + b.where)'],
  'two-sites-speed-on-test': ['health.js', "test ? Promise.resolve({ v: null }) : fn()", 'fn()'],
  'two-sites-unmarked-silent': ['health.js', 'throttleLine + noMark', 'throttleLine'],
  'two-sites-test-unsaid': ['render.js', '<b>This is the test site.</b> ', ''],
  'two-sites-ship-unsaid': ['savannah.js', "total === 0 && site === 'public'", 'false'],
  'two-sites-pending-drops-it': ['pending.js', '(o.url ? siteQs(readSite(o.url))', "(false ? ''"],
  'two-sites-features-drop-it': ['features.js', "'<form method=\"POST\" action=\"?view=features' + more", "'<form method=\"POST\" action=\"?view=features'"],
  'today-feedback-lost': ['home.js', 'bundlesInWindow(env, w.from, today)', 'bundlesInWindow(env, w.from, w.to)'],
  /* THE RULING ITSELF (owner, 2027-01-01), once for every kind of page and for every stored table: the test site's rows let back in. */
  'ruling-overview': ['home.js', '`${channelSql(site)} AND blob4', "`blob2 <> 'dev' AND blob4"],
  'ruling-per-day': ['daily.js', 'WHERE ${channelSql(site)}${SIM_ROWS}', "WHERE blob2 <> 'dev'${SIM_ROWS}"],
  'ruling-returning-per-day': ['daily.js', "'session_start' AND ${channelSql(site)}", "'session_start' AND blob2 <> 'dev'"],
  'ruling-returning': ['returning.js', "blob1 = 'session_start' AND ${channelSql(site)} AND double13", "blob1 = 'session_start' AND blob2 <> 'dev' AND double13"],
  'ruling-versions': ['analytics.js', 'const mine = channelSql(site);', "const mine = \"blob2 <> 'dev'\";"],
  'ruling-playing': ['usage.js', 'const sim = `${channelSql(site)}', "const sim = `blob2 <> 'dev'"],
  'ruling-savannah': ['savannah.js', 'const where = `${channelSql(site)}', "const where = `blob2 <> 'dev'"],
  'ruling-walkthroughs': ['walkthroughs.js', 'const pub = `${channelSql(site)}', "const pub = `blob2 <> 'dev'"],
  'ruling-walkthrough-folds': ['details.js', 'const pub = `${channelSql(site)}', "const pub = `blob2 <> 'dev'"],
  'ruling-visits': ['sessions.js', 'const where = `${channelSql(range.site)}', "const where = `blob2 <> 'dev'"],
  'ruling-health': ['health.js', 'WHERE ${channelSql(site)}${SIM_ROWS}', "WHERE blob2 <> 'dev'${SIM_ROWS}"],
  'ruling-form-use': ['feedback.js', 'IN ${EVENTS} AND ${channelSql(site)}', "IN ${EVENTS} AND blob2 <> 'dev'"],
  'ruling-players': ['players.js', 'AND ${channelSql(site)} AND', "AND blob2 <> 'dev' AND"],
  'ruling-stored-usage': ['stats.js', 'AND channel = ?', 'AND channel <= ?'],
  'ruling-feedback-hidden': ['dashboard.js', ": '';\n}\nconst onlyQs", ": readSite(url);\n}\nconst onlyQs"],
  'ruling-feedback-hidden-on-overview': ['home.js', "      l.objects.forEach((o) => { keys", "      l.objects.filter((o) => siteOf(o.customMetadata && o.customMetadata.origin) !== 'test').forEach((o) => { keys"],
  'ruling-site-unsaid': ['render.js', 'Only the public site is counted here, past days too. Visits that name no site are left out.', ''],
  'ruling-nightly-loses-side': ['rollup.js', "    channel: r.channel || '',\n    release", "    channel: 'public',\n    release"],
};
if (process.argv.indexOf('--list-injections') !== -1) { console.log(Object.keys(INJECTIONS).join('\n')); process.exit(0); }

function loadEsm(entry) {
  return require('./esm_dir.js')(entry, function (rel) {
    var src = fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8');
    var inj = INJECT && INJECTIONS[INJECT];
    if (inj && inj[0] === rel) {
      if (src.indexOf(inj[1]) === -1) throw new Error('injection anchor not found: ' + INJECT);
      src = src.replace(inj[1], function () { return inj[2]; });
    }
    return src;
  });
}

/* Wednesday 2026-12-23, 15:00 Eastern. Week: Dec 16 to 22. Week before: Dec 9 to 15. */
var NOW = Date.parse('2026-12-23T20:00:00Z');
Date.now = function () { return NOW; };
var at = function (day, hhmm) { return Date.parse(day + 'T' + (hhmm || '12:00') + ':00-05:00'); };
var iso = function (ms) { return new Date(ms).toISOString().slice(0, 19).replace('T', ' '); };

var RELEASES = [], WT = { start: [], end: [], step: [], part: [] };
var SHOWN = [];      // the versions each site showed, and since when
var EVENTS = [], ASKED = [], SQL_FAIL = null, HANG = null;
function answer(q) {
  ASKED.push(q);
  if (SQL_FAIL && SQL_FAIL.test(q)) return { status: 500, body: 'store <b>down</b>' };
  var one = /blob1 = '(\w+)'/.exec(q), many = /blob1 IN \(([^)]*)\)/.exec(q);
  var never = (/blob1 NOT IN \(([^)]*)\)/.exec(q) || ['', ''])[1];
  var names = /GROUP BY s, h/.test(q) && !/double13/.test(q) ? null : one ? [one[1]] : many ? many[1].match(/\w+/g) : null;
  var not = (/blob4 NOT IN \(([^)]*)\)/.exec(q) || [])[1], bots = not ? not.match(/[\w-]+/g) : [];
  var lo = 0, hi = Infinity, ch = (/blob2 = '(\w+)'/.exec(q) || [])[1];
  (q.match(/timestamp (>=|<) toDateTime\('[^']+'\)/g) || []).forEach(function (c) {
    var t = Date.parse(/'([^']+)'/.exec(c)[1].replace(' ', 'T') + 'Z');
    if (c.indexOf('>=') > 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
  });
  var rows = EVENTS.filter(function (e) {
    return (!names || names.indexOf(e.ev) !== -1) && never.indexOf("'" + e.ev + "'") === -1 && e.t >= lo && e.t < hi && bots.indexOf(e.s) === -1
      && (!ch || ch === (e.ch || 'public')) && !(/blob2 <> 'dev'/.test(q) && e.dev) && !(/blob4 <> ''/.test(q) && !e.s) && !(/double11 = 1/.test(q) && !e.bot);
  });
  var distinct = function (r) { return new Set(r.map(function (e) { return e.s; })).size; };
  if (/AS since/.test(q)) return SHOWN;
  if (/AS first_seen/.test(q)) return RELEASES;
  if (/GROUP BY s, h/.test(q)) {
    var hr = {}; rows.forEach(function (e) {
      var h = iso(Math.floor(e.t / 3600000) * 3600000), k = e.s + h, r = hr[k] = hr[k] || { s: e.s, h: h, o: 0, p: 0, r: 0 };
      if (e.ev === 'session_start') r.o++;
      if ((/IN \(('command'[^)]*)\)/.exec(q) || ['', ''])[1].indexOf("'" + e.ev + "'") >= 0) r.p++;
      if (e.ret) r.r = 1;
    });
    return Object.keys(hr).map(function (k) { return hr[k]; });
  }
  if (/GROUP BY ev, rel, id/.test(q)) return WT.part;
  if (/GROUP BY rel, id/.test(q)) return WT[/'walkthrough_start'/.test(q) ? 'start' : /'walkthrough_end'/.test(q) ? 'end' : 'step'];
  if (/min\(timestamp\)/.test(q)) {
    var ts = rows.map(function (e) { return e.t; });
    return [{ a: iso(ts.length ? Math.min.apply(null, ts) : 0), b: iso(ts.length ? Math.max.apply(null, ts) : 0) }];
  }
  if (/double11 = 1/.test(q)) return [...new Set(rows.map(function (e) { return e.s; }))].map(function (s) { return { s: s }; });
  if (/double9/.test(q)) {
    if (!rows.length) return { status: 422, body: 'unable to find type of column: double9' };
    return rows.map(function (e) { return { ev: e.ev, s: e.s, k: e.k, step: e.step == null ? -1 : e.step, st: e.st == null ? -1 : e.st, t: iso(e.t) }; });
  }
  if (/double13/.test(q)) {
    if (!rows.length) return { status: 422, body: 'unable to find type of column: double13' };
    var by = {}; rows.forEach(function (e) { by[e.s] = { s: e.s, r: e.ret ? 1 : 0, d: 1 }; });
    return Object.keys(by).map(function (k) { return by[k]; });
  }
  if (/GROUP BY ev, id/.test(q)) {
    var g = {}; rows.forEach(function (e) { (g[e.ev + '|' + e.k] = g[e.ev + '|' + e.k] || []).push(e); });
    return Object.keys(g).map(function (k) { return { ev: g[k][0].ev, id: g[k][0].k, n: String(distinct(g[k])) }; });
  }
  return [{ n: String(/count\(DISTINCT/.test(q) ? distinct(rows) : rows.length) }];
}
var BLANK = null;       // a 200 with nothing in it for the next `left` matching reads (seen live 2026-12-23)
var laterReal = setTimeout, laterFast = function (f, ms) { return laterReal(f, ms >= 1000 && ms <= 10000 ? 20 : ms); };
globalThis.fetch = async function (u, o) {
  if (HANG && HANG.test(String(o.body))) return new Promise(function () {});
  var r = answer(String(o.body));
  if (BLANK && BLANK.re.test(String(o.body)) && BLANK.left-- > 0) return new Response(JSON.stringify({ data: BLANK.zero ? [{ n: '0' }] : [] }));
  return r.status ? new Response(r.body, { status: r.status }) : new Response(JSON.stringify({ data: r }));
};
function d1(schema, fill) {
  var db = new DatabaseSync(':memory:');
  schema.forEach(function (s) { db.exec(s); });
  fill(db);
  return { prepare: function (q) {
    var st = db.prepare(q), args = [];
    var o = { bind: function () { args = [].slice.call(arguments); return o; },
      all: async function () { return { results: st.all.apply(st, args) }; } };
    return o;
  } };
}
function bucket(store) {
  return { get: async function (k) { return Object.prototype.hasOwnProperty.call(store, k) ? { body: new Response(store[k]).body } : null; },
    list: async function (o) { return { objects: Object.keys(store).filter(function (k) { return k.indexOf(o.prefix) === 0; })
      .sort().map(function (k) { return { key: k }; }), truncated: false }; } };
}
function withText(b, store) { var g = b.get; b.get = async function (k) { var o = await g(k); if (o) o.text = async function () { return store[k]; }; return o; }; return b; }
var seq = 0;
function visit(day, o) {
  var s = o.id || 'v' + (++seq), t = at(day, o.at);
  var add = function (ev, x) { EVENTS.push(Object.assign({ ev: ev, s: s, t: t += 1000, k: '', dev: o.dev, ch: o.dev ? 'dev' : o.ch, bot: o.bot }, x || {})); };
  add('session_start', { ret: o.ret });
  if (o.played !== false) add('command', { k: 'set_speed' });
  (o.runs || []).forEach(function (r) {
    add('walkthrough_start', { k: r[0] });
    if (r[1]) add('walkthrough_end', { k: r[0] + ':' + r[1], step: r[2] });
  });
  (o.also || []).forEach(function (a) { add(a[0], { k: a[1] }); });
  return s;
}
var bundleKey = function (ms, n) { return 'bundles/' + new Date(ms).toISOString().slice(0, 10) + '/' + ms.toString(36) + '-' + n + '.json'; };
var tag = function (h) { return h.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '); };

(async function main() {
  var dash = await loadEsm('dashboard.js');
  var rollup = await loadEsm('rollup.js');
  var names = await loadEsm('names.js');
  var steps = await loadEsm('walkthrough_steps.js');
  var home = await loadEsm('home.js');

  var DAYS = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'];
  var fullStore = function (skip, more) { return d1(rollup.SCHEMA, function (db) {
    if (more) more(db);
    DAYS.concat('2026-12-15').forEach(function (d) {
      if (d === skip) return;
      db.prepare('INSERT INTO rollup_runs VALUES (?,?,1,1,0,?)').run(d, d + 'T05:10:00Z', '');
      [['US', 'news.ycombinator.com', 'external', 9], ['US', '', 'direct', 11], ['DE', 'www.google.com', 'external', 6], ['GB', 'www.reddit.com', 'external', 4],
        ['FR', 'duckduckgo.com', 'external', 1], ['US', 'reactordynamics.com', 'internal', 50 * (d === DAYS[0])], ['<i>X', '"><script>x()</script>', 'external', d === DAYS[1] ? 30 : 0]]
        .forEach(function (r) { db.prepare('INSERT INTO traffic_daily VALUES (?,?,?,?,?,?,?,?,?,0,?,?,1)')
          .run(d, r[0], r[1], r[2], '/', 'd', 'b', 'o', 'n', r[3] + 1, r[3]); });
    });
  }); };
  var emptyStore = d1(rollup.SCHEMA, function () {});
  var store = {};
  store[bundleKey(at('2026-12-23', '09:12'), 'a1')] = JSON.stringify({ note: '<img src=x onerror=alert(1)> The steam dump card is hard to find.' });
  store[bundleKey(at('2026-12-20'), 'a2')] = JSON.stringify({ note: 'Loved the Three Mile Island one. Could the graph be wider so that the whole hour fits on the page at once without scrolling back and forth?' });
  store[bundleKey(at('2026-12-18'), 'a3')] = JSON.stringify({ note: '' });
  store[bundleKey(at('2026-12-17'), 'a&b=4')] = JSON.stringify({ note: 'FOURTH' });
  store[bundleKey(at('2026-12-10'), 'a5')] = JSON.stringify({ note: 'LASTWEEK' });
  var mk = function (o) { return Object.assign({ DASHBOARD_PASSWORD: 'pw', DASHBOARD_HMAC_KEY: 'k'.repeat(32),
    CF_ANALYTICS_TOKEN: 't', STATS: fullStore(), BUNDLES: withText(bucket(store), store) }, o || {}); };
  var env = mk(), ORIGIN = 'https://w.example', cookie = '';
  var get = async function (qs, e, c) {
    var url = new URL(ORIGIN + '/dashboard' + (qs || ''));
    var r = await dash.handleDashboard(e || env, url, new Request(url, { headers: { Cookie: c === undefined ? cookie : c } }));
    return { status: r.status, headers: r.headers, text: await r.text() };
  };
  var save = function (n, h) { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, n + '.html'), h); } };

  console.log('\nSigned out');
  for (var qs of ['', '?view=reports', '?view=nonsense', '?key=' + encodeURIComponent(Object.keys(store)[0]), '?view=usage', '?view=sessions', '?view=analytics', '?view=features']) {
    for (var c of ['', 'rd_dash=' + (NOW + 1e7) + '.0123456789abcdef.AAAA']) {
      ASKED.length = 0;
      var out = await get(qs, null, c);
      ck((c ? 'forged cookie' : 'no cookie') + ' gets only the sign-in page: /dashboard' + qs,
        /name="password"/.test(out.text) && !/<nav>|Played|steam dump|Bug reports/.test(out.text) && ASKED.length === 0);
    }
  }
  var u = new URL(ORIGIN + '/dashboard');
  cookie = String((await dash.handleDashboard(env, u, new Request(u, { method: 'POST',
    body: new URLSearchParams({ action: 'login', password: 'pw' }) }))).headers.get('Set-Cookie')).split(';')[0];

  console.log('\nA normal week');
  var i;
  for (i = 0; i < 40; i++) visit(DAYS[i % 7], { ret: i % 4 === 0 });                               // 40 played, 10 back
  for (i = 0; i < 12; i++) visit(DAYS[i % 7], { played: false });                                   // opened only
  for (i = 0; i < 6; i++) visit(DAYS[i], { runs: [['pwr_heatup', 'left', 3]] });
  for (i = 0; i < 4; i++) visit(DAYS[i], { runs: [['pwr_heatup', 'complete', 14]] });
  for (i = 0; i < 2; i++) visit(DAYS[i], { runs: [['pwr_startup', 'stopped', 5]] });
  visit(DAYS[2], { runs: [['pwr_startup', 'stopped', 1], ['pwr_startup', 'stopped', 5]] });        // quits at its LAST ending
  for (i = 0; i < 9; i++) visit(DAYS[3], { runs: [['pwr_raise_power', 'complete', 9], ['pwr_raise_power', 'stopped', 0]] });   // finished, then reopened
  visit(DAYS[3], { runs: [['pwr_raise_power', 'stopped', 2], ['pwr_raise_power', 'complete', 9]] });
  visit(DAYS[4], { runs: [['pwr_tmi2_incident', 'left', 0]] });                                    // retired
  visit(DAYS[4], { runs: [['x<b>y', null]] });
  visit(DAYS[5], { also: [['guided_start', 'three_mile_island'], ['guided_complete', 'three_mile_island']] });
  visit(DAYS[5], { also: [['guided_start', 'three_mile_island'], ['guided_start', 'davis_besse'], ['mission_start', 'opener_pwr2_hfp'], ['mission_complete', 'opener_pwr2_hfp']] });
  visit(DAYS[0], { at: '00:00' });                                                                  // the first minute counts
  for (i = 0; i < 7; i++) visit(DAYS[1], { dev: true });
  for (i = 0; i < 5; i++) visit(DAYS[1], { bot: true, runs: [['pwr_cooldown', 'left', 1]] });
  EVENTS.push({ ev: 'command', s: '', t: at(DAYS[1]), k: '' });                                     // no visit id
  for (i = 0; i < 3; i++) visit('2026-12-23', { at: '13:00' });                                     // today: not in the week
  for (i = 0; i < 50; i++) visit('2026-12-' + String(9 + (i % 7)).padStart(2, '0'), { ret: i < 14, runs: i < 5 ? [['pwr_heatup', 'complete', 14]] : [] });
  /* The test site, in both weeks and today: every number below is without these. */
  for (i = 0; i < 9; i++) visit('2026-12-' + String(9 + i).padStart(2, '0'), { ch: 'preview', ret: true, runs: [['pwr_heatup', i % 2 ? 'complete' : 'stopped', 3]], also: [['guided_start', 'davis_besse'], ['guided_complete', 'davis_besse']] });
  visit('2026-12-23', { at: '13:30', ch: 'preview' });
  visit('2026-12-08', { at: '23:59' });                                                             // before both weeks
  EVENTS.push({ ev: 'page_view', s: 'site', t: NOW - 12 * 60000, k: 'home' }, { ev: 'rate_limited', s: '', t: NOW - 60000, k: '' });
  visit('2026-12-23', { at: '14:50', bot: true });                                                  // none of the three is a player
  var PLAY = 40 + 6 + 4 + 2 + 1 + 9 + 1 + 1 + 1 + 1 + 1 + 1;                                       // 68
  var p = await get(''), h = p.text, x = tag(h);
  save('normal', h);
  ck('it is the front page, on its own nav entry', p.status === 200 && /<nav><a class="on" href="\/dashboard\?days=30">Overview<\/a>/.test(h) && /<h1>This week</.test(h));
  ck('names the seven full days', x.indexOf('Wednesday, Dec 16 to Tuesday, Dec 22, against the seven days before.') !== -1, x.slice(0, 260));
  ck('played: ' + PLAY + ', not opened-only, bots, dev, today or a blank id', x.indexOf('Played ' + PLAY + ' visits ▲ up 18 from 50') !== -1, (/Played .{60}/.exec(x) || [])[0]);
  ck('says how many opened it, and today apart', x.indexOf('80 visits opened the simulator. 3 played so far today.') !== -1, (/\d+ visits opened.{50}/.exec(x) || [])[0]);
  ck('came back: 10, down 4 from 14', x.indexOf('Came back 10 visits ▼ down 4 from 14') !== -1, (/Came back .{60}/.exec(x) || [])[0]);
  for (var bl of [['the rows', /SELECT blob1 AS ev, blob4 AS s, blob5 AS k/, false], ['the count', /SELECT count\(\) AS n[\s\S]*'walkthrough_start', 'walkthrough_end'/, true]]) {
    BLANK = { re: bl[1], left: 1, zero: bl[2] };
    var b1 = tag((await get()).text), used = BLANK.left <= 0;
    ck('one empty answer for ' + bl[0] + ' is asked again: the total stands', used && b1.indexOf('Parts finished 16 parts ▲ up 11 from 5') !== -1, (/Parts finished .{90}/.exec(b1) || [])[0]);
    BLANK = { re: bl[1], left: 99, zero: bl[2] };
    var b2 = tag((await get()).text); BLANK = null;
    ck('an empty answer for ' + bl[0] + ' that stays is said, not printed as a smaller total', /could not be read\. This is not a zero/.test(b2) && !/Parts finished \d+ part/.test(b2), (/Parts finished .{90}/.exec(b2) || [])[0]);
  }
  ck('finished: 16 parts, up 11 from 5, and says one visit can finish several', x.indexOf('Parts finished 16 parts ▲ up 11 from 5') !== -1 && /adds up walkthroughs, scenarios and lessons/.test(x), (/Parts finished .{60}/.exec(x) || [])[0]);
  ck('each part: finished of started', ['Heat up the plant 4 of 10', 'Start up the reactor 0 of 3', 'Raise power 10 of 10', 'Three Mile Island 1 of 2', 'Davis-Besse, 1977 0 of 1', 'First lesson 1 of 1']
    .every(function (s) { return x.indexOf(s) !== -1; }));
  ck('a bot’s walkthrough is not a start', /Not started this week:[^.]*Cool down the plant/.test(x));
  ck('every walkthrough and scenario is named, started or not', Object.values(names.WALKTHROUGHS).every(function (n) { return x.indexOf(n) !== -1; }) && x.indexOf('Small-break LOCA (scenario)') !== -1);
  ck('a retired walkthrough shows by name', x.indexOf('Three Mile Island, first version (retired) 0 of 1') !== -1 && h.indexOf('pwr_tmi2_incident') === -1);
  ck('most people quit: heatup step 4 with its words', h.indexOf('<b>Heat up the plant, step 4</b></p><p>“' + steps.WALKTHROUGH_STEPS.pwr_heatup[3]
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') + '”') !== -1, (/Where most .{120}/.exec(x) || [])[0]);
  ck('and whose wording it is', x.indexOf('” Wording from the newest version. 6 visits') !== -1);
  ck('6 stopped there, of 10 unfinished; a finish cancels a quit', x.indexOf('6 visits stopped here, of 10 that left a walkthrough unfinished.') !== -1, (/\d+ visits? stopped here.{50}/.exec(x) || [])[0]);
  ck('a visit quits at its last ending', x.indexOf('Next: Start up the reactor, step 6 (3)') !== -1, (/Next: .{80}/.exec(x) || [])[0]);
  ck('top countries by name, as bars', /Top countries United States 190 Germany 42 &lt;i&gt;X 30 /.test(x), (/Top countries.{100}/.exec(x) || [])[0]);
  ck('top five referrers: outside sites only, and the rest said', /Top referrers news\.ycombinator\.com 63 google\.com 42 &quot;&gt;&lt;script&gt;x\(\)&lt;\/script&gt; 30 reddit\.com 28 duckduckgo\.com 7 77 more came with no referrer/.test(x), (/Top referrers.{140}/.exec(x) || [])[0]);
  ck('new feedback counts today and links the newest three', x.indexOf('4 reports since') !== -1 && (h.match(/class="fb"/g) || []).length === 3 && x.indexOf('FOURTH') === -1 && x.indexOf('LASTWEEK') === -1, (/\d+ reports? since/.exec(x) || [])[0]);
  ck('data is arriving, and when', x.indexOf('✓ Data is arriving. The last simulator event came 2 hours ago.') !== -1, (/✓.{70}/.exec(x) || [])[0]);
  ck('says visits are not people, and why coming back reads low', /Played and Came back count visits, not people/.test(x) && /a visit that finished three parts counts three times/.test(x) && /another browser counts as new/.test(x));
  ck('no stored string becomes markup', !/<script>x|<img src=x|<b>y|<i>X/.test(h) && h.indexOf('x&lt;b&gt;y') !== -1);
  ck('nothing prints as undefined or NaN', !/undefined|NaN|\[object/.test(x));
  ck('the menu links every page and carries the range', ['usage', 'sessions', 'analytics', 'walkthroughs', 'reports', 'pending', 'features'].map(function (v) { return '?view=' + v + '&amp;days=30'; }).every(function (l) { return h.indexOf('href="' + l + '"') !== -1; }));
  ck('not cached, and no referrer', p.headers.get('Cache-Control') === 'no-store' && p.headers.get('Referrer-Policy') === 'no-referrer');
  var link = (/href="(\?key=[^"]+)"/.exec(h) || [])[1] || '';
  var one = await get(link);
  ck('a feedback link opens its report', /steam dump card/.test(one.text) && /href="\?view=reports">&larr; all reports/.test(one.text));
  var odd = {}; odd[bundleKey(at('2026-12-22'), 'a"><u>&b=4')] = JSON.stringify({ note: 'odd key' });
  ck('a report key is encoded in its link', !/"><u>/.test((await get('', mk({ BUNDLES: withText(bucket(odd), odd) }))).text));
  var list = await get('?view=reports');
  ck('the reports list moved whole to its own address', /<b>5<\/b> reports in the last 90 days, newest first\. Older ones are deleted/.test(list.text) && /<a class="on" href="\?view=reports">Feedback<\/a>/.test(list.text));
  ck('the Feedback page counts reports per day in its range and leads with the list', /Reports per day: 5 in this range/.test(list.text) && list.text.indexOf('class="cards"') < list.text.indexOf('id="ratings"') && /class="tc wide"/.test(list.text));
  ck('...and carries the ratings and the form’s use', /Was this clear\?/.test(list.text) && /The feedback form/.test(list.text));
  ck('the arrival line leads to Health, which has its own menu entry', /class="alive[^]{0,400}?href="\?view=health">Health<\/a><\/p>/.test(h) && /<a class="" href="\?view=health[^"]*">Health<\/a>/.test(list.text));

  var off = mk({ BUNDLES: { list: async function () { throw new Error('bucket <b>down'); }, get: async function () { return null; } } });
  var lf = await get('?view=reports', off).catch(function (e) { return { text: 'THREW ' + e.message }; });
  ck('the bucket down: said, and the ratings and the form still show', /The reports could not be read\. This is not a zero/.test(lf.text) && /bucket &lt;b&gt;down/.test(lf.text) && /Was this clear\?/.test(lf.text) && !/0<\/b> reports|: 0 in this range/.test(lf.text), tag(lf.text).slice(0, 300));
  var stuck = withText(bucket(store), store), g0 = stuck.get, slowKey = Object.keys(store).sort().pop();
  stuck.get = function (k) { return k === slowKey ? new Promise(function () {}) : g0(k); };
  globalThis.setTimeout = laterFast;
  var sl = await Promise.race([get('?view=reports', mk({ BUNDLES: stuck })), new Promise(function (k) { laterReal(function () { k({ text: 'STILL BLANK' }); }, 1500); })]);
  globalThis.setTimeout = laterReal;
  ck('one report that never answers costs its own card', /This report could not be read: It took too long/.test(sl.text) && /Loved the Three Mile Island one/.test(sl.text), tag(sl.text).slice(0, 200));
  var gone = (await get('?view=reports&from=2026-09-20&to=2026-10-01')).text, past = tag((await get('?view=reports&from=2026-08-01&to=2026-08-10')).text);
  ck('days past the 90 kept are gaps, not zeros', /Reports no longer kept/.test(gone) && /Reports 0/.test(gone) && /class="gap"/.test(gone) && /days before Sep 25 are blank, not zero/.test(gone));
  ck('a range wholly before them has nothing to show', /Nothing to show for these dates\. Reports are kept for 90 days/.test(past) && !/no longer kept/.test(past));
  ck('a 400-letter word cannot widen the page', /\.card-note \{[^}]*overflow-wrap:anywhere/.test(list.text) && /minmax\(min\(100%,320px\),1fr\)/.test(list.text));

  console.log('\nWhich site, which version (owner, 2026-12-28)');
  var two = {}, meta = {}, put = function (day, hhmm, n, site, b) { var k = bundleKey(at(day, hhmm), n); two[k] = JSON.stringify(Object.assign({ note: n }, b)); meta[k] = { origin: site }; };
  var LIVE = 'https://reactordynamics.com', DEVS = 'https://develop.reactor-dynamics.pages.dev';
  put('2026-12-22', '09:00', 'LIVENEW', LIVE, { channel: 'public', build: 'alpha · 20b305a' });
  put('2026-12-22', '08:00', 'LIVEOWN', 'https://www.reactordynamics.com', { channel: 'public', release: 'v1.12.2' });
  put('2026-12-10', '09:00', 'LIVEOLD', LIVE, { channel: 'public' });
  put('2026-12-22', '10:00', 'PREV', DEVS, { channel: 'preview' });
  put('2026-12-21', '10:00', 'NOSITE', '', {});
  SHOWN = [{ ch: 'public', rel: 'Alpha 1.11.1', since: '2026-12-01 00:00:00' }, { ch: 'public', rel: 'Alpha 1.11.2', since: '2026-12-15 00:00:00' },
    { ch: 'public', rel: 'Alpha 1.9.0', since: '2026-12-20 00:00:00' }, { ch: 'public', rel: 'v1.12.0', since: '2026-12-23 00:00:00' },
    { ch: 'preview', rel: 'v1.12.0-rc9', since: '2026-12-20 00:00:00' }, { ch: 'preview', rel: 'v1.12.0-rc10', since: '2026-12-22 00:00:00' }];
  var bk = withText(bucket(two), two), li = bk.list, asked = null;
  bk.list = async function (o) { var l = await li(o); asked = asked || o.include; if (o.include) l.objects.forEach(function (x) { x.customMetadata = meta[x.key]; }); return l; };
  var gg = bk.get; bk.get = async function (k) { var o = await gg(k); if (o) o.customMetadata = meta[k]; return o; };
  var E2 = mk({ BUNDLES: bk }), both = await get('?view=reports', E2), rel = await get('?view=reports&days=7&site=release', E2), pre = await get('?view=reports&site=preview', E2);
  save('feedback_both', both.text); save('feedback_preview', pre.text);
  var B = tag(both.text), R = tag(rel.text), V = tag(pre.text);
  ck('the picker counts each site', /Both sites \(5\) Public site \(3\) Test site \(1\)/.test(B) && /public site and from the test site are listed together\. Each one says its site/.test(B) && /LIVENEW/.test(B) && /PREV/.test(B) && B.indexOf('PREV') < B.indexOf('LIVENEW') && B.indexOf('LIVENEW') < B.indexOf('NOSITE') && /count only the public site/.test(B), (/Public site.{60}/.exec(B) || [])[0]);
  ck('Release lists only its own', /LIVENEW/.test(R) && /LIVEOWN/.test(R) && !/PREV|NOSITE/.test(R) && /3 reports from the public site/.test(R));
  ck('Preview lists only its own', /PREV/.test(V) && !/LIVE|NOSITE/.test(V) && /1 report from the test site/.test(V) && /1 older report was stored without the site/.test(V));
  ck('reports per day follow the site, and the dates keep it', /Reports per day: 2 in this range/.test(R) && /view=reports&amp;days=30&amp;only=public/.test(rel.text) && /days=7&amp;only=test/.test(rel.text), (/Reports per day: .{20}/.exec(R) || [])[0]);
  ASKED.length = 0; await get('?view=reports&site=preview', E2);
  var fq = ASKED.filter(function (q) { return /feedback_send/.test(q); });
  ck('the form\u2019s use is that site\u2019s own', fq.length >= 4 && fq.every(function (q) { return /blob2 = 'preview'/.test(q); }), fq.length);
  ck('a report\u2019s own version is printed as it is', /Site Public Version 1\.12\.2 Plant/.test(R), (/LIVEOWN|Version.{40}/.exec(R) || [])[0]);
  ck('an older one by its day: not a later version, not an old tab', /Site Public Version about 1\.11\.2/.test(R) && !/1\.9\.0|1\.12\.0/.test(R));
  ck('...and the earlier report the earlier version', /about 1\.11\.1/.test(B));
  ck('rc10 is newer than rc9', /Site Test Version about 1\.12\.0-rc10/.test(V), (/Version.{40}/.exec(V) || [])[0]);
  ck('nothing recorded is said', /Site not recorded Version not known/.test(B));
  var d1x = tag((await get((/href="(\?key=[^"]+)"/.exec(pre.text) || [])[1].replace(/&amp;/g, '&'), E2)).text);
  ck('the report itself shows both', /Site: Test · Version: about 1\.12\.0-rc10/.test(d1x), d1x.slice(0, 200));
  ck('...and the front page', /Dec 22 · Test site, about 1\.12\.0-rc10/.test(tag((await get('', E2)).text)));
  ck('a made-up site shows both', /<b>5<\/b> reports in the last/.test((await get('?view=reports&site=%3Cb%3E', E2)).text));
  ck('...a built-in name too', /<b>5<\/b> reports in the last/.test((await get('?view=reports&site=constructor', E2)).text));
  var fg = {}, fk = bundleKey(at('2026-12-22'), 'f1'); fg[fk] = JSON.stringify({ note: { toString: 1 }, channel: { toString: 1 }, build: [1], release: { toString: 1 } });
  fg[bundleKey(at('2026-12-21'), 'f2')] = JSON.stringify({ note: 'LONG', release: '1.2.3' + 'x'.repeat(5000) });
  var fe = mk({ BUNDLES: withText(bucket(fg), fg) }), fr = [];
  for (var fq2 of ['?view=reports', '?key=' + encodeURIComponent(fk), '']) fr.push(await get(fq2, fe).then(function (z) { return z.text; }, function (e) { return 'THREW ' + e.message; }));
  ck('a forged report breaks no page and prints no long version', fr.every(function (z) { return !/THREW|x{100}/.test(z); }) && /LONG/.test(fr[0]) && /LONG/.test(fr[2]), fr.map(function (z) { return tag(z).slice(0, 60); }).join(' | '));
  HANG = /AS since/; globalThis.setTimeout = laterFast;
  var hv = tag((await get('', E2)).text); HANG = null; globalThis.setTimeout = laterReal;
  ck('a version read that never answers leaves the front page its reports', /Dec 22 · Test site PREV/.test(hv) && !/The newest reports could not be read/.test(hv));
  SQL_FAIL = /AS since/;
  var nov = tag((await get('?view=reports', E2)).text); SQL_FAIL = null;
  ck('versions unread: the reports still show', /LIVENEW/.test(nov) && /Version not known/.test(nov));
  SHOWN = [];

  console.log('\nFailures are said, never shown as zero');
  SQL_FAIL = /'walkthrough_start', 'guided_start', 'mission_start'/;
  x = tag((await get('')).text); h = (await get('')).text;
  ck('one failed count is named; the rest stand', /Played This number could not be read\. This is not a zero/.test(x) && /Came back 10/.test(x));
  ck('and its message is escaped', /store &lt;b&gt;down/.test(h));
  SQL_FAIL = /./;
  h = (await get('')).text; x = tag(h);
  save('down', h);
  ck('the event store down: no number is printed, feedback and countries still are', /⚠ The simulator’s data could not be read/.test(x) && !/class="n"/.test(h) && !/arriving/.test(x) && /United States 190/.test(x) && /4 reports since/.test(x));
  SQL_FAIL = /min\(timestamp\)/;
  x = tag((await get('')).text);
  ck('only the heartbeat fails: the three numbers stand', /⚠ Whether the simulator is still sending data could not be read/.test(x) && x.indexOf('Played ' + PLAY + ' visits') !== -1 && /Came back 10 visits/.test(x) && /Parts finished 16 parts/.test(x), x.slice(150, 420));
  ck('and the week before is not called missing', (x.match(/The week before could not be read/g) || []).length === 3 && !/No earlier week/.test(x));
  SQL_FAIL = /double11 = 1/;
  x = tag((await get('')).text);
  ck('the bot list fails: said', /The bot filter could not be read/.test(x) && x.indexOf('Played ' + (PLAY + 5) + ' visits') !== -1);
  SQL_FAIL = null;
  ASKED.length = 0; await get('');
  ck('the bot list is read once', ASKED.filter(function (q) { return /double11 = 1/.test(q); }).length === 1);
  globalThis.setTimeout = laterFast;
  for (var hang of [/IN \('command'/, /double11 = 1/]) {
    HANG = hang;
    var got = await Promise.race([get(''), new Promise(function (k) { laterReal(function () { k(null); }, 1500); })]);
    x = got ? tag(got.text) : 'STILL BLANK';
    ck('a query that never answers: ' + hang.source, /took too long: no answer in 8 seconds/.test(x) && /Came back 1\d visits/.test(x) && /United States 190/.test(x), x.slice(0, 200));
  }
  HANG = null; globalThis.setTimeout = laterReal;
  x = tag((await get('', mk({ CF_ANALYTICS_TOKEN: '' }))).text);
  ck('no read token: said', /no CF_ANALYTICS_TOKEN secret is set/.test(x) && /not a zero/.test(x));
  x = tag((await get('', mk({ STATS: undefined }))).text);
  ck('no daily store: said', /⚠ Website visits could not be read/.test(x) && /Countries could not be read/.test(x));
  x = tag((await get('', mk({ BUNDLES: undefined }))).text);
  ck('no bucket: said', /Feedback could not be read\. This is not a zero/.test(x));
  x = tag((await get('', mk({ STATS: fullStore('2026-12-19') }))).text);
  ck('a day missing from the store: said', /⚠ Website visits are missing for 1 of the 7 days/.test(x));
  var places = function (rows) { return mk({ STATS: d1(rollup.SCHEMA, function (db) { DAYS.forEach(function (d) {
    db.prepare('INSERT INTO rollup_runs VALUES (?,?,1,1,0,?)').run(d, d + 'T05:10:00Z', '');
    rows.forEach(function (r) { db.prepare('INSERT INTO traffic_daily VALUES (?,?,?,?,?,?,?,?,?,0,?,?,1)').run(d, r[0], r[1], r[2], '/', 'd', 'b', 'o', 'n', r[3], r[3]); });
  }); }) }); };
  x = tag((await get('', places([['US', 'www.reddit.com', 'external', 3], ['XX', 'reddit.com', 'external', 2], ['T1', 'news.ycombinator.com', 'external', 4], ['', 'old.example', 'external', 1]]))).text);
  ck('one site with and without www. is one place, summed before the sort', /Top referrers reddit\.com 35 news\.ycombinator\.com 28 old\.example 7 /.test(x), (/Top referrers.{90}/.exec(x) || [])[0]);
  ck('XX and a blank country are Unknown, T1 is Tor', /Top countries Tor 28 United States 21 Unknown 21 /.test(x), (/Top countries.{70}/.exec(x) || [])[0]);
  x = tag((await get('', places([]))).text);
  ck('a recorded week with nobody in it says none', (x.match(/None this week/g) || []).length === 2 && !/Not recorded/.test(x));


  console.log('\nQuiet, first and empty weeks');
  var all = EVENTS;
  EVENTS = all.filter(function (e) { return e.t < at('2026-12-22', '08:00'); });
  x = tag((await get('')).text);
  ck('no event for over a day: a zero may be a fault', /⚠ No simulator event has arrived since .*A zero below may be a fault/.test(x) && !/✓/.test(x));
  EVENTS = EVENTS.concat({ ev: 'page_view', s: 'site', t: NOW - 60000, k: 'home' }, { ev: 'rate_limited', s: '', t: NOW - 60000, k: '' }, { ev: 'command', s: 'b9', t: NOW - 60000, k: '', bot: true });
  x = tag((await get('')).text);
  ck('page views, throttle rows and bots do not keep it green', /⚠ No simulator event has arrived since/.test(x) && !/✓/.test(x));
  EVENTS = all.filter(function (e) { return e.t >= at('2026-12-16', '00:00'); });
  h = (await get('')).text; x = tag(h);
  save('first', h);
  ck('a first week compares with nothing', (x.match(/No earlier week yet/g) || []).length === 3 && !/ from \d/.test(x));
  EVENTS = all.filter(function (e) { return e.t < at('2026-12-09') - 864e5; }).concat({ ev: 'session_start', s: 'now', t: NOW - 60000, k: '' }, { ev: 'session_start', s: 'old', t: at('2026-11-01'), k: '' });
  ASKED.length = 0;
  h = (await get('', mk({ STATS: emptyStore, BUNDLES: bucket({}) }))).text; x = tag(h);
  save('empty', h);
  ck('an empty week is plain zeros beside a real earlier zero', /Played 0 visits Same as before \(0\)/.test(x) && /Came back 0 visits/.test(x) && /Parts finished 0 parts/.test(x));
  ck('and says so in words, with no error', /Nobody started a walkthrough, scenario or lesson this week/.test(x) && /Nobody left a walkthrough unfinished/.test(x) && /0 reports since/.test(x) && (x.match(/Not recorded for 7 of the 7 days\./g) || []).length === 2 && !/None this week/.test(x) && !/could not be read/.test(x));
  EVENTS = [];
  x = tag((await get('')).text);
  ck('a store with nothing in it at all', /⚠ No simulator event has ever arrived/.test(x) && !/1970|NaN/.test(x));

  console.log('\nVisits across an edge, resumed or in one batch');
  var ev = function (name, s, t, k, step, st) { return { ev: name, s: s, t: t, k: k, step: step, st: st }; };
  var S = 'walkthrough_start', E = 'walkthrough_end', D3 = at(DAYS[2]), old = ev('session_start', 'old', at('2026-11-01'), '');
  var eve = at('2026-12-15', '23:50'), after = at('2026-12-16', '00:20');
  EVENTS = [old, ev(S, 'm', eve, 'pwr_heatup'), ev(E, 'm', after, 'pwr_heatup:complete', 14)];
  x = tag((await get('')).text);
  ck('a finish whose start was the week before counts and says so', /Parts finished 1 part /.test(x) && x.indexOf('Heat up the plant 1 finished (started the week before)') !== -1 && !/of —/.test(x), (/Finished, by part.{160}/.exec(x) || [])[0]);
  EVENTS = EVENTS.concat(ev(S, 'n', D3, 'pwr_heatup'), ev(E, 'n', D3 + 9e5, 'pwr_heatup:complete', 14), ev(S, 'o', D3, 'pwr_heatup'),
    ev('mission_start', 'm', eve, 'opener_pwr2_hfp'), ev('mission_complete', 'm', after, 'opener_pwr2_hfp'));
  h = (await get('')).text; x = tag(h);
  save('edge', h);
  ck('beside this week’s own: 1 of 2, and 1 more', x.indexOf('Heat up the plant 1 of 2, 1 more finished (started the week before)') !== -1, (/Finished, by part.{160}/.exec(x) || [])[0]);
  ck('the lesson likewise', x.indexOf('First lesson 1 finished (started the week before)') !== -1);
  EVENTS = [old, ev(S, 'r', D3, 'pwr_heatup'), ev(E, 'r', D3 + 5000, 'pwr_heatup:left', 3), ev(S, 'r', D3 + 9000, 'pwr_heatup')];
  x = tag((await get('')).text);
  ck('left, then started again in the same visit: not a quit', /Nobody left a walkthrough unfinished/.test(x), (/Where most .{120}/.exec(x) || [])[0]);
  EVENTS = [old, ev(S, 'r', D3, 'pwr_heatup', null, 40), ev(E, 'r', D3, 'pwr_heatup:stopped', 6, 90), ev(S, 'r', D3, 'pwr_heatup', null, 10), ev(E, 'r', D3, 'pwr_heatup:stopped', 2, 30)];
  x = tag((await get('')).text);
  ck('one batch shares a write time: the visit’s own clock orders it', /Heat up the plant, step 7 /.test(x), (/Where most .{120}/.exec(x) || [])[0]);

  console.log('\nVisits over time');
  EVENTS = []; HANG = null; SQL_FAIL = null;
  visit('2026-12-19', { ret: true }); visit('2026-12-21', { at: '23:30' });
  visit('2026-12-22', {}); visit('2026-12-22', { played: false }); visit('2026-12-23', {});
  RELEASES = [{ release: 'Alpha 9.9.9', first_seen: '2026-12-22 03:00:00' }];
  var env7 = mk({ STATS: fullStore('2026-12-18') });
  var reads = function (h, k) { return JSON.parse(h.split('data-reads="')[k + 1].split('"')[0].replace(/&quot;/g, '"')); };
  var c7 = (await get('?days=7', env7)).text, rd = reads(c7, 0);
  save('charts7', c7);
  ck('seven days are seven points, today last and marked unfinished', rd.length === 7 && /^Thursday, Dec 17:/.test(rd[0]) && /^Wednesday, Dec 23 \(so far today\)/.test(rd[6]) && /data-partial/.test(c7), rd.length);
  ck('90 days are 90 points', reads((await get('?days=90', env7)).text, 0).length === 90);
  ck('a day no simulator event reached is a gap, not a zero', /Opened the simulator no data, Played no data/.test(rd[3]), rd[3]);
  ck('a day the website store missed is a gap, not a zero', /Website visits no data/.test(rd[1]) && !/no data/.test(rd[2]), rd[1]);
  ck('a late evening counts on its Eastern day, with its release', /Opened the simulator 1, Played 1\. Released Alpha 9\.9\.9/.test(rd[4]), rd[4]);
  ck('opened and played are apart', /Opened the simulator 2, Played 1$/.test(rd[5]), rd[5]);
  var line = /<path d="([^"]*)"[^>]*data-series="1"/.exec(c7)[1];
  ck('the line breaks at the gap', (line.match(/M/g) || []).length === 2, line);
  ck('new and returning by day', /New 0, Returning 1/.test(reads(c7, 1)[2]) && /New 2, Returning 0/.test(reads(c7, 1)[5]), reads(c7, 1)[2]);
  ck('a range before anything was recorded says so instead of drawing an empty chart', (tag((await get('?from=2026-01-01&to=2026-01-20', env7)).text).match(/Nothing was recorded in these dates/g) || []).length === 2);
  var c400 = (await get('?days=400', env7)).text;
  ck('days=400 opens as All, not as 30 days', reads(c400, 0).length === 90 && /class="pbtn on" aria-current="true" href="\/dashboard\?days=all"/.test(c400));
  SQL_FAIL = /GROUP BY s, h/;
  var cf = (await get('?days=7', env7)).text; SQL_FAIL = null;
  ck('a failed chart read says so, and the rest of the page stands', /Simulator visits could not be read\. This is not a zero/.test(cf) && /Opened the simulator could not be read/.test(reads(cf, 0)[2]) && /Top countries/.test(cf));

  console.log('\nWalkthroughs: what got worse');
  RELEASES = [['Alpha 2.0.10', '2026-12-10'], ['Alpha 2.0.9', '2026-12-20']].map(function (r) { return { release: r[0], first_seen: r[1] + ' 00:00:00' }; });
  var put = function (id, rel, started, finished, steps) {
    WT.start.push({ rel: rel, id: id, n: started, steps: steps.length }); WT.end.push({ rel: rel, id: id + ':complete', n: finished });
    steps.forEach(function (s, i) { for (var j = 0; j < s[0]; j++) WT.step.push({ rel: rel, id: id, step: i, s: 'w' + j, sec: s[1] * (1 + (j - Math.floor((s[0] - 1) / 2)) / 100) }); });
  };
  var N = 'Alpha 2.0.10', O = 'Alpha 2.0.9';
  put('pwr_raise_power', O, 40, 30, [[40, 20], [32, 180], [30, 30]]); put('pwr_raise_power', N, 40, 9, [[40, 20], [10, 840], [9, 30]]);
  put('pwr_shutdown', O, 4, 4, [[4, 10]]); put('pwr_shutdown', N, 4, 0, [[1, 900]]);
  put('pwr_heatup', O, 30, 20, [[30, 10], [25, 10]]); put('pwr_heatup', N, 30, 20, [[30, 400], [12, 10], [25, 10]]);
  [['guided_start', 'three_mile_island', 4], ['guided_complete', 'three_mile_island', 1], ['mission_start', 'opener_pwr2_hfp', 2], ['mission_complete', 'opener_pwr2_hfp', 1], ['mission_start', 'campaign_x', 9]]
    .forEach(function (r) { WT.part.push({ ev: r[0], rel: 'Alpha 2.0.10', id: r[1], n: r[2] }); });
  WT.start.push({ rel: 'Alpha 2.0.10', id: 'pwr_cooldown', n: 3, steps: 4 }); ['a', 'b'].forEach(function (v) { WT.step.push({ rel: 'Alpha 2.0.10', id: 'pwr_cooldown', step: 0, s: v, sec: 9 }); });
  var ov = tag((await get('')).text), wp = (await get('?view=walkthroughs')).text, wx = tag(wp), worse = wx.slice(wx.indexOf('What got worse'), wx.indexOf('What counts as worse'));
  save('walkthroughs', wp);
  ck('the newest version is found by number: 2.0.10 after 2.0.9, whichever was seen first', /What got worse in 2\.0\.10/.test(wx));
  ck('a fall in finishing is flagged with both counts', /Raise power : Fewer people finish it\. 23 % \(9 of 40\) in 2\.0\.10, 75 % \(30 of 40\) in 2\.0\.9/.test(worse), worse);
  ck('it names the step they stopped at and its time then and now', /stopped at step 2 \(30 of the 40 who reached it\)\. Those who got past it needed 14m 0s \(10 visits\), against 3m 0s \(32 visits\) before/.test(worse), worse);
  ck('a much slower step is flagged by itself', /Step 2 takes much longer\. The middle visit needed 14m/.test(worse), worse);
  ck('a small sample is named, not judged', !/Shut down :/.test(worse) && /Too few visits in 2\.0\.10 to judge how many finish: Shut down/.test(worse), worse);
  ck('steps are not compared when their number changed', !/Heat up the plant :/.test(worse), worse);
  var hu = wx.slice(wx.indexOf('Step by step', wx.indexOf('Heat up the plant Finished')));
  ck('a step opens on its slowest tenth, not its middle', /The slowest tenth of 10 visits needed 14m 3[34]s or more/.test(wx), (wx.match(/The slowest tenth of 10 [^.]*/) || [''])[0]);
  ck('a dip that comes back is not a loss', /^.*?Biggest loss: step 2, where 5 stopped/.test(hu), hu.slice(0, 260));
  ck('...and it says how sure it is', /fewer than 1 page in 10 would show any warning here/.test(worse));
  ck('an older version opens with or without "Alpha" in the address', (await Promise.all(['2.0.9', 'Alpha%202.0.9'].map(function (v) { return get('?view=walkthroughs&v=' + v); }))).every(function (r) { return /Step by step in 2\.0\.9/.test(r.text) && !/Step by step in 2\.0\.10/.test(r.text); }));
  var bare = function (l) { l.forEach(function (r) { r.rel = r.rel.replace('Alpha ', ''); }); }, keep = JSON.stringify(WT);
  [WT.start, WT.end, WT.step, WT.part].forEach(bare);
  var na = tag((await get('?view=walkthroughs&v=2.0.9')).text); WT = JSON.parse(keep);
  ck('...and still once the name drops "Alpha"', /What got worse in 2\.0\.10/.test(na) && /Step by step in 2\.0\.9/.test(na));
  // The change itself: the older version still says "Alpha", the newer one does not.
  [WT.start, WT.end, WT.step, WT.part].forEach(function (l) { l.forEach(function (r) { if (r.rel === N) r.rel = '2.0.10'; }); });
  var mx = tag((await get('?view=walkthroughs')).text), mo = tag((await get('?view=walkthroughs&v=2.0.9')).text); WT = JSON.parse(keep);
  ck('...and with "Alpha" on the older version only, the two are ordered and compared the same way',
    /What got worse in 2\.0\.10/.test(mx) && /Raise power : Fewer people/.test(mx) && /Step by step in 2\.0\.10/.test(mx) && /Step by step in 2\.0\.9/.test(mo), mx.slice(0, 300));
  SQL_FAIL = /first_seen/;
  var wd = tag((await get('?view=walkthroughs')).text), od = tag((await get('')).text); SQL_FAIL = null;
  ck('the release dates failing costs one line, on both pages', /When 2\.0\.10 came out could not be read/.test(wd) && /Raise power : Fewer people/.test(wd) && /Raise power : Fewer people/.test(od), wd.slice(200, 500));
  SQL_FAIL = /walkthrough_step/;
  var wf = (await get('?view=walkthroughs')).text; SQL_FAIL = null;
  ck('the Overview flags what got worse, in short, and links the page', /What got worse in 2\.0\.10/.test(ov) && /Fewer people finish it/.test(ov) && !/The most stopped at/.test(ov));
  ck('scenarios and lessons: finish rate by version', /Three Mile Island Finished, by version 2\.0\.10 25 % \(1 of 4\)/.test(wx) && /First lesson Finished, by version 2\.0\.10 50 % \(1 of 2\)/.test(wx), wx.slice(-700));
  ck('a campaign mission is not a lesson', !/campaign_x/.test(wx));
  ck('fewer than 5 starts folds the step list', /<details class="fold"><summary>Step by step in 2\.0\.10 \(3 starts\)/.test(wp));
  var cu = (await get('?view=walkthroughs&from=2026-12-01&to=2026-12-05')).text;
  ck('picked dates ride the menu and the page', /href="\?view=analytics&amp;from=2026-12-01&amp;to=2026-12-05"/.test(cu) && ASKED.some(function (q) { return q.indexOf("timestamp < toDateTime('2026-12-06 05:00:00')") > 0; }));
  ck('Pending, Features and Feedback pass the range on', (await Promise.all(['pending', 'features', 'reports'].map(function (v) { return get('?view=' + v + '&days=90'); }))).every(function (r) { return /href="\?view=usage&amp;days=90"/.test(r.text); }));
  var bad = (await get('?days=30&from=2026-12-09&to=2026-12-01')).text;
  ck('a reversed range is said, and what is shown instead', /ends before it begins\. Showing the last 30 days/.test(bad));
  ck('a forged range is not copied into the menu', !/evil/.test((await get('?view=pending&days=30%22evil')).text));
  ck('a failed read is said, with no verdict', /could not be read\. This is not a zero/.test(wf) && !/What got worse/.test(wf));

  console.log('\nPublic site or test site (owner, 2027-01-01)');
  /* A TABLE OF EVENTS FROM BOTH SITES, read with the pages' own SQL. A side is right when its page is letter for letter the page of a store that holds
   * that side's rows and nothing else, so no number has to be named here and a new one is checked from its first day. */
  var oldFetch = globalThis.fetch, COLS = [], n;
  for (n = 1; n <= 20; n++) COLS.push('blob' + n);
  for (n = 1; n <= 20; n++) COLS.push('double' + n);
  var ROWS = [], SIDES = { public: ['public', 'v1.12.2', 'US', 7], preview: ['preview', 'v1.13.0-rc4', 'DE', 4], dev: ['dev', 'dev', 'FR', 3], '': ['', 'v1.9.0', 'JP', 2], forged: ['Public', 'v6.6.6', 'BR', 1] };
  var IDOF = function (k, v) { return 'side' + Object.keys(SIDES).indexOf(k) + '-visit' + v; };
  Object.keys(SIDES).forEach(function (k) {
    var o = SIDES[k], v;
    /* The last two visits of each are months old: "All", the trends and the span before read those days too. */
    for (v = 0; v < o[3] + 2; v++) (function () {
      var sid = IDOF(k, v), t = at(v < o[3] ? '2026-12-' + (15 + v) : v === o[3] ? '2026-11-20' : '2026-10-05', '10:00'), sec = 0;
      var ev = function (name, key, x) {
        sec += 40; var r = { timestamp: iso(t + sec * 1000), _sample_interval: 1 };
        COLS.forEach(function (c) { r[c] = c[0] === 'b' ? '' : -1; });
        ROWS.push(Object.assign(r, { blob1: name, blob2: o[0], blob3: o[1], blob4: sid, blob5: key || '', blob6: 'pwr2', blob9: 'from-' + (k || 'none') + '.example', blob10: 'external', blob11: o[2], blob13: 'desktop',
          blob14: 'chrome', blob15: 'mac', double1: 30, double2: sec, double3: 1, double5: sec % 60, double6: sec, double10: 14, double11: 0 }, x));
      };
      ev('session_start', '', { double13: v % 2, double14: v % 2 ? 3 : 0, double18: 2, double19: 9, blob16: 'u' + k, blob17: 'pwr_heatup', blob18: 'x' });
      ev('command', 'mark_' + (k || 'none'), { double7: v % 2 }); ev('command', 'scram'); ev('panel_open', 'trends'); ev('plant_mode', 'power'); ev('milestone', 'grid_sync');
      ev('walkthrough_start', 'pwr_heatup', { blob8: 'pwr_heatup' }); ev('walkthrough_step', 'pwr_heatup', { blob8: 'pwr_heatup', double9: 1 });
      ev('walkthrough_end', 'pwr_heatup:' + (v % 2 ? 'complete' : 'left'), { blob8: 'pwr_heatup', double9: 2 }); ev('failure_inject', 'porv_stuck_open'); ev('guided_start', 'three_mile_island', { blob8: 'three_mile_island' });
      ev('feedback_open', 'x'); ev('feedback_send', 'bug:ok'); ev('page_view', 'home'); ev('page_helpful', 'home:yes');
      if (k !== 'public') { ev('session_start', '', { blob6: 'nss', double13: 0 }); ev('command', 'nss:mark_' + (k || 'none'), { blob6: 'nss', double7: 0 }); ev('milestone', 'nss:scram', { blob6: 'nss' }); }
      ev('session_end', '', { double18: 2, double19: 9, blob16: 'u' + k, blob18: 'x' });
      if (v === 1) { sid = 'bot' + k; sec = 0; ev('session_start', '', { double11: 1, double13: 0 }); ev('command', 'bot_' + k, { double11: 1 }); }
    })();
  });
  var tableOf = function (keep) {
    var db = new DatabaseSync(':memory:'), all = ['timestamp', '_sample_interval'].concat(COLS);
    db.exec('CREATE TABLE reactor_dynamics_usage (' + all.map(function (c) { return c + (c[0] === 'b' || c[0] === 't' ? ' TEXT' : ' REAL'); }).join(',') + ')');
    var st = db.prepare('INSERT INTO reactor_dynamics_usage VALUES (' + all.map(function () { return '?'; }).join(',') + ')');
    ROWS.filter(keep).forEach(function (r) { st.run.apply(st, all.map(function (c) { return r[c]; })); });
    return db;
  };
  var TABLE = null, SQLBAD = [], CLOUD = 0;
  globalThis.fetch = async function (u, o) {
    var own = /\/(site\/(?:flags|channel)\.js)$/.exec(u);      // the Features page reads the registry of the live site
    if (own) return new Response(fs.readFileSync(path.join(ROOT, own[1]), 'utf8'));
    var q = String(o.body);
    if (!/analytics_engine/.test(u)) { CLOUD++; return new Response(JSON.stringify({ data: { viewer: { accounts: [{}] } } })); }
    ASKED.push(q);
    q = q.replace(/toDateTime\(('[^']*')\)/g, '$1').replace(/toStartOfInterval\(timestamp, INTERVAL '1' HOUR\)/g, "strftime('%Y-%m-%d %H:00:00', timestamp)")
      .replace(/NOW\(\) - INTERVAL '1' DAY/g, "'" + iso(NOW - 864e5) + "'").replace(/sumIf\(_sample_interval, ([^)]*)\)/g, 'sum(_sample_interval) FILTER (WHERE $1)').replace(/\bif\(/g, 'iif(');
    try { return new Response(JSON.stringify({ data: TABLE.prepare(q).all() })); } catch (e) { SQLBAD.push(e.message + ' :: ' + q.slice(0, 200)); return new Response(e.message, { status: 422 }); }
  };
  var mine = { public: function (r) { return r.blob2 === 'public'; }, test: function (r) { return r.blob2 === 'preview'; }, notDev: function (r) { return r.blob2 !== 'dev'; } };
  var T = { all: tableOf(function () { return true; }), public: tableOf(mine.public), test: tableOf(mine.test), notDev: tableOf(mine.notDev) };
  var reportsFor = function (site) {
    var keep = {}; Object.keys(two).filter(function (k) { return !site || (site === 'public' ? /reactordynamics\.com$/ : /pages\.dev$/).test(meta[k].origin); }).forEach(function (k) { keep[k] = two[k]; });
    keep['pending/index.json'] = JSON.stringify({ waiting: [{ title: 'W', text: 'x', report: 'r1' }], reports: [{ id: 'r1', title: 'R', status: 'planned', date: '2026-12-20' }] }); keep['pending/r1.md'] = '# R\n\ntext';
    var b = withText(bucket(keep), keep), l0 = b.list, g1 = b.get;
    b.list = async function (o) { var l = await l0(o); if (o.include) l.objects.forEach(function (x) { x.customMetadata = meta[x.key]; }); return l; };
    b.get = async function (k) { var o = await g1(k); if (o && meta[k]) o.customMetadata = meta[k]; return o; };
    return b;
  };
  /* 40 players the nightly job counted before the rows begin: the public site's, so never on the test side. */
  var older = function () { return fullStore(null, function (db) { db.exec("INSERT INTO players_daily (day, what, key_str, who, n) VALUES ('2026-09-01', 'mark', 'new', '', 40), ('2026-09-01', 'read', '', '', 1)"); }); };
  var KV = { get: async function () { return JSON.stringify({ stages: {} }); } };
  var E3 = mk({ BUNDLES: reportsFor(''), STATS: older(), FLAGS: KV }), PAGES = ['', 'analytics', 'usage', 'savannah', 'walkthroughs', 'reports', 'health', 'sessions'];
  var side = async function (table, v, more, e, span) { TABLE = table; return (await get(('?' + (v ? 'view=' + v + '&' : '') + 'days=' + (span || '30') + (more || '')), e || E3)).text; };
  /* Two parts use rows that are not this side's on purpose: how many visits are on neither, and the version printed with a report of the other site. */
  var bare2 = function (h) { return h.replace(/, about 1\.1\d\.\d(?:-rc\d+)?(?=<)|(?:about 1\.1\d\.\d(?:-rc\d+)?|not known)(?=<\/div>)/g, '').replace(/<p class="sub">\d+ visits in the last \d+ days do not say[^<]*<\/p>/g, ''); };
  for (var pg of PAGES) for (var sd of ['public', 'test']) for (var span of ['30', '7', 'all']) {
    if (span !== '30' && pg === 'health') continue;      // fixed windows
    ASKED.length = 0;
    var full = await side(T.all, pg, '&site=' + sd, null, span), astray = ASKED.filter(function (q) { return q.indexOf("blob2 = '" + (sd === 'test' ? 'preview' : 'public') + "'") < 0 && !/blob2 IN \('public', 'preview'\) AND blob3|blob2 NOT IN|blob1 = 'rate_limited'/.test(q); }), alone = await side(T[sd], pg, '&site=' + sd, null, span);
    save('side_' + (pg || 'overview') + '_' + sd + '_' + span, full);
    var fa = bare2(full), al = bare2(alone), df = 0; while (df < fa.length && fa[df] === al[df]) df++;
    ck((pg || 'overview') + ', ' + sd + ' side, ' + span + ' days: the same page as with no other rows in the store', fa === al, fa.slice(df - 60, df + 120) + ' <<>> ' + al.slice(df - 60, df + 120));
    if (pg === 'health') astray = astray.filter(function (q) { return !/double11 = 1/.test(q); });      // the bots among the rows that name no site
    ck('...and every question it asks names the side', ASKED.length > 0 && astray.length === 0, astray[0]);
    if (pg === 'reports') ck('...and it lists both sites, newest first, each marked, and says whose ratings it counts', /pbtn on" aria-current="true" href="[^"]*">Both sites \(5\)</.test(full) && /<b>5<\/b> reports in the last/.test(full) && full.indexOf('PREV') > 0 && full.indexOf('PREV') < full.indexOf('LIVENEW')
      && /Site Test Version/.test(tag(full)) && /Site Public Version/.test(tag(full)) && new RegExp('count only the ' + sd + ' site').test(full));
    else ck('...and it names its side', new RegExp('pbtn on" aria-current="true" href="[^"]*">' + (sd === 'test' ? 'Test' : 'Public') + ' site<').test(full) && /This is the test site\./.test(full) === (sd === 'test') && /Only the public site is counted here, past days too\. Visits that name no site are left out/.test(full) === (sd === 'public'));
    if (!pg) ck('...with the new feedback of both', /<b>4<\/b> reports since[^<]*from both sites/.test(full) && /· Test site/.test(full) && /· Public site/.test(full) && full.indexOf('PREV') < full.indexOf('LIVENEW') && full.indexOf('PREV') > 0);
  }
  ck('every read was one the store could answer', SQLBAD.length === 0, SQLBAD[0]);
  for (pg of PAGES) {
    var dflt = await side(T.all, pg); save('side_' + (pg || 'overview') + '_default', dflt);
    ck((pg || 'overview') + ', no site in the address, or "both", or a made-up one: the public site', dflt === await side(T.all, pg, '&site=public') && dflt === await side(T.all, pg, '&site=both') && dflt === await side(T.all, pg, '&site=constructor'));
  }

  CLOUD = 0; for (pg of PAGES) await side(T.all, pg, '&site=test');
  ck('the test side never asks Cloudflare\u2019s own count', CLOUD === 0, CLOUD);
  var tests = {}; for (pg of PAGES) tests[pg] = tag(await side(T.all, pg, '&site=test'));
  ck('the public site\u2019s stored player totals are on the public side only', /\b40 players/.test(tag(await side(T.all, 'analytics', '&site=public'))) && !/\b40 players/.test(tests.analytics), (/\d+ players/.exec(tag(await side(T.all, 'analytics', '&site=public'))) || [])[0]);
  ck('the test side draws no line for website visits', !/Website visits no data|Website visits[^.]{0,40}Opened the simulator/.test(tests['']) && /Website visits/.test(tag(await side(T.all, ''))));
  ck('the Features page is read here with its forms', /<form method="POST" action="\?view=features&amp;site=test"/.test((await get('?view=features&site=test', E3)).text));
  ck('a quiet test site is not called a fault', /that can be normal/.test(tests['']) && /that can be normal/.test(tests.health) && !/may be a fault/.test(tests[''] + tests.health));
  ck('...and says so where that count would be', ['', 'analytics', 'health'].every(function (k) { return /Not counted for the test site|not counted for the test site/.test(tests[k]) && /it counts the public site only/.test(tests[k]); }));
  ck('page speed is said to be the public site\u2019s', /Not measured for the test site/.test(tests.health));
  ck('the two Health lines that cannot be split say so', /about both sites together: they cannot be split/.test(tests.health) && /about both sites together: they cannot be split/.test(tag(await side(T.all, 'health', '&site=public'))));
  ck('visits with no mark, or a made-up one, are on neither side and are counted out loud', /\b3 visits in the last \d+ days do not say which site/.test(tests.health) && !/do not say which site/.test(await side(T.public, 'health')), (/\d+ visits in the last.{40}/.exec(tests.health) || [])[0]);
  var pubShip = await side(T.all, 'savannah', '&site=public');
  ck('the Savannah on the public side: one line, no number of the test site, and no way there but the switch', /<p>No public visits yet\. She is on the test site only\.<\/p>/.test(pubShip) && !/Who opens her|mark_preview|Show the test site/.test(pubShip)
    && (pubShip.match(/view=savannah[^"]*site=test/g) || []).length === 1 && /Who opens her/.test(await side(T.all, 'savannah', '&site=test')));

  /* EVERY LINK AND FORM of every page keeps the side. Left out: the switch itself, the two of Feedback, and a link that names the other side on purpose. */
  var leaks = function (h, sd) {
    h = h.replace(/<div class="rng" role="group" aria-label="Site">[\s\S]*?<\/div>/g, '').replace(/<a [^>]*>(?:Both sites together|Show the (?:public|test) site|Show it)<\/a>/g, '').replace(/<script[\s\S]*?<\/script>/g, '');
    var bad = (h.match(/href="(?:\/dashboard|\?)[^"]*"/g) || []).filter(function (l) { return (l.indexOf('site=test') < 0) === (sd === 'test'); });
    (h.match(/<form[\s\S]*?<\/form>/g) || []).forEach(function (f) {
      if (sd === 'public' ? /site=test|name="site" value="test"/.test(f) : !/value="logout"/.test(f) && f.indexOf('name="site" value="' + sd + '"') < 0 && !new RegExp('action="[^"]*site=' + sd).test(f)) bad.push(f.slice(0, 120));
    });
    return bad;
  };
  var anyKey = encodeURIComponent(Object.keys(meta).find(function (k) { return /PREV/.test(k); }));
  for (sd of ['public', 'test']) {
    for (var ad of PAGES.map(function (v) { return v ? 'view=' + v : 'days=30'; }).concat(['view=pending', 'view=pending&report=r1', 'view=features', 'view=session&sid=' + IDOF(sd === 'test' ? 'preview' : 'public', 1), 'key=' + anyKey, 'view=sessions&scram=yes&sort=long', 'view=usage&days=7'])) {
      TABLE = T.all; var lk = leaks((await get('?' + ad + '&site=' + sd, E3)).text, sd);
      ck('every link and form keeps ' + sd + ': ' + ad.replace(/key=.*/, 'a report'), lk.length === 0, lk.slice(0, 3).join('  '));
    }
  }
  var wrong = await get('?view=session&sid=' + IDOF('public', 1) + '&site=test', E3), right = await get('?view=session&sid=' + IDOF('public', 1) + '&site=public', E3), bothv = await get('?view=session&sid=' + IDOF('preview', 1) + '', E3), nov = await get('?view=session&sid=' + IDOF('', 1) + '&site=public', E3);
  ck('a public visit is not shown on the test side', /from the public site, not from the test site/.test(tag(wrong.text)) && !/mark_public|version 1\.12\.2/.test(wrong.text));
  ck('...and a visit says its site', /Public site ·/.test(tag(right.text)) && /from the test site, not from the public site/.test(tag(bothv.text)) && /site=test">Show it/.test(bothv.text) && /from a site that was not recorded, not from the public site/.test(tag(nov.text)));
  var repo = (await get('?key=' + anyKey, E3)).text, only = (await get('?key=' + anyKey + '&only=test', E3)).text;
  ck('a report from the test site opens without a question and says its site; the way back keeps the filter', /Site: Test/.test(tag(repo)) && /href="\?view=reports">/.test(repo) && /href="\?view=reports&amp;only=test">/.test(only));
  ck('a picked filter stays when the side changes, a version does not', (function (h) { var g = /aria-label="Site">[\s\S]*?<\/div>/.exec(h)[0]; return /scram=yes/.test(g) && !/v=1/.test(g); })((await get('?view=sessions&scram=yes&v=1.12.2', E3)).text));
  var oldAddr = [['release', 'public'], ['preview', 'test']];
  for (var oa of oldAddr) ck('an old address of this page still opens: site=' + oa[0], await side(T.all, 'reports', '&site=' + oa[0]) === await side(T.all, 'reports', '&only=' + oa[1]));
  var ratedTest = tag(await side(T.all, 'reports', '&site=test')), ratedOnly = tag(await side(T.all, 'reports', '&only=public&site=test'));
  ck('the filter of this page wins over the switch of the others', /count only the test site/.test(ratedTest) && /Both sites \(5\)/.test(ratedTest) && /count only the public site/.test(ratedOnly) && /3 reports from the public site/.test(ratedOnly));

  /* OLD DAYS, AND WHAT IS STORED (owner, 2027-01-01: "Will you separate the dev stats retroactively so I can see the true stats from the past?"). The nightly
   * job runs here over a day in November that has visits from every site, into the real tables. Every row it stores keeps its site; the one table that has no
   * column for it, players_daily, is fed from the public site alone. */
  var oldDay = Date.parse('2026-11-21T05:10:00Z'), night = async function (table) {
    TABLE = table; var db = new DatabaseSync(':memory:'), st = { prepare: function (q) {
      var s0 = db.prepare(q), bound = function (args) { return { bind: function () { return bound([].slice.call(arguments)); }, all: async function () { return { results: s0.all.apply(s0, args) }; }, run: async function () { return s0.run.apply(s0, args); } }; };
      return bound([]);
    }, batch: async function (l) { for (var x of l) await x.run(); } };
    var out = await rollup.runRollup({ STATS: st, CF_ANALYTICS_TOKEN: 'x' }, oldDay);
    await rollup.runRollup({ STATS: st, CF_ANALYTICS_TOKEN: 'x' }, Date.parse('2027-01-01T05:10:00Z'));      // this night makes up for the first days of October
    return { st: st, out: out, all: function (q) { return JSON.stringify(db.prepare(q).all()); } };
  };
  var nAll = await night(T.all), nPub = await night(T.public), nTest = await night(T.test), stats = await loadEsm('stats.js');
  ck('the nightly job reads that day whole', !/failed|absent/.test(nAll.out.notes.join(';')) && nAll.out.day === '2026-11-20', nAll.out.notes.join('; '));
  ck('usage_daily and own_traffic_daily keep the site of every row', ['usage_daily', 'own_traffic_daily'].every(function (tb) {
    return nAll.all('SELECT DISTINCT channel FROM ' + tb + ' ORDER BY channel') === '[{"channel":""},{"channel":"Public"},{"channel":"dev"},{"channel":"preview"},{"channel":"public"}]'
      && nAll.all('SELECT * FROM ' + tb + " WHERE channel = 'public' ORDER BY 1,2,3,4,5,6,7") === nPub.all('SELECT * FROM ' + tb + ' ORDER BY 1,2,3,4,5,6,7'); }), nAll.all('SELECT DISTINCT channel FROM own_traffic_daily'));
  ck('players_daily holds the public site alone, for that day and for the earlier ones it makes up for', nAll.all('SELECT * FROM players_daily ORDER BY 1,2,3,4') === nPub.all('SELECT * FROM players_daily ORDER BY 1,2,3,4') && ['2026-11-20', '2026-10-05'].every(function (d) { return nAll.all("SELECT * FROM players_daily WHERE what = 'visit' AND day = '" + d + "'") !== '[]'; }) && !/"what":"visit"/.test(nTest.all('SELECT * FROM players_daily')));
  var tot = async function (x, c) { return JSON.stringify((await stats.usageTotals(x.st, '2026-11-20', '2026-11-20', 100, c)).sort(function (a, z) { return a.event + a.key + a.plant < z.event + z.key + z.plant ? -1 : 1; })); };
  ck('the reader of usage_daily gives the public site unless another is named', (await tot(nAll)).length > 100 && await tot(nAll) === await tot(nPub) && await tot(nAll, 'preview') === await tot(nTest, 'preview') && await tot(nAll) !== await tot(nAll, 'preview'));
  var readers = fs.readdirSync(path.join(ROOT, 'worker', 'src')).filter(function (f) { return /FROM (?:own_traffic_daily|usage_daily)/.test(fs.readFileSync(path.join(ROOT, 'worker', 'src', f), 'utf8').replace(/DELETE FROM \w+/g, '').replace(/SELECT device, browser, os FROM own_traffic_daily LIMIT 1/, '')); });
  ck('no other file reads those two tables', JSON.stringify(readers) === '["stats.js"]', readers.join());
  var allPub = tag(await side(T.all, 'analytics', '&site=public', null, 'all')), allTest = tag(await side(T.all, 'analytics', '&site=test', null, 'all')), d30 = tag(await side(T.all, 'analytics', '&site=test'));
  ck('"All" holds the old visits of its own side: two more than 30 days do', /Simulator visits 6 that said/.test(allTest) && /Simulator visits 4 that said/.test(d30) && /5 \(|New/.test(allPub), (/Simulator visits \d+/.exec(allTest) || [])[0] + ' / ' + (/Simulator visits \d+/.exec(d30) || [])[0]);
  ck('the website\u2019s own count is said to be the public site\u2019s', /Cloudflare counts the public site only/.test(allPub) && /counts the public site only/.test(tag(await side(T.all, ''))));
  globalThis.fetch = oldFetch; TABLE = null;

  console.log('\nNames');
  globalThis.RD = {};
  require(path.join(ROOT, 'ui', 'manual_procedures.js'));
  var live = RD.MANUAL_PROCEDURES.pwr2, say = require('../tools/default_board.js')(RD);
  ck('every live walkthrough has a name, and no other is called live', JSON.stringify(live.map(function (p) { return p.id; }).sort()) === JSON.stringify(Object.keys(names.WALKTHROUGHS).sort()));
  ck('no live walkthrough is called retired', live.every(function (p) { return !/retired/.test(names.walkthroughName(p.id)); }));
  ck('the step words are current (node tools/gen_guided_starts.js)', live.every(function (p) {
    return JSON.stringify(p.steps.map(function (s) { return say(s.text); })) === JSON.stringify(steps.WALKTHROUGH_STEPS[p.id]); }));
  ck('...in the names of the board players have, not as written for the new one', live.some(function (p) { return p.steps.some(function (s, i) { return s.text !== steps.WALKTHROUGH_STEPS[p.id][i]; }); })
    && !/\b(?:Primary pressure|Pressure setting|Startup rate|Boron target)\b/.test(JSON.stringify(steps.WALKTHROUGH_STEPS)));
  ck('an unknown id prints as itself', names.walkthroughName('constructor') === 'constructor' && names.walkthroughName('') === '(none)');
  ck('the week holds across the clock change', JSON.stringify(home.weekEnding('2026-11-03')) === '{"from":"2026-10-27","to":"2026-11-02"}');

  console.log('\n' + nPass + ' passed  ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
  process.exit(nFail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
