/* run_nss_dashboard.js — the NS Savannah's page of the ops dashboard (worker/src/savannah.js), and that her visits stay off the Playing page.
 *   node test/run_nss_dashboard.js            the page, then every line of BREAKS broken once, each seen red by its own check
 *   node test/run_nss_dashboard.js --html=F   also writes the page with the made-up visits to F
 * No network: cfapi.js is replaced by a small store of made-up rows, and a fake sql() that answers each query from its text. What Cloudflare's SQL
 * accepts was tried on the live store on 2027-01-01 (ORDER BY an alias, LIKE, NOT (...)). */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), OUT = (/--html=(\S+)/.exec(process.argv.join(' ')) || [])[1];
var DAY = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10), at = function (m, s) { return DAY + ' 16:' + ('0' + m).slice(-2) + ':' + ('0' + (s || 0)).slice(-2); };
/* eleven visits: s1..s8 only the Savannah, s9 and s10 both plants, s11 only the SLS-100 */
var V = []; for (var i = 1; i <= 11; i++) V.push({ session: 's' + i, first_seen: at(0), last_seen: at(i), t_first: 0, t_last: i * 60, hers: i === 11 ? 0 : 3, pressed: i <= 7 ? 2 : 0, other: i >= 9 ? 1 : 0 });
var D = { ship: V, session_start: [{ k: 'at_sea', sessions: 8, n: 9 }, { k: 'cold', sessions: 3, n: 3 }], failure_inject: [{ k: 'nss:pl-3:none', sessions: 2, n: 2 }, { k: 'nss:pl-3:at_sea', sessions: 1, n: 5 }], panel_open: [{ k: 'nss:failures', sessions: 4, n: 4 }],
  command: [{ k: 'nss:pump:1', sessions: 6, n: 20 }, { k: 'nss:move_rods', sessions: 7, n: 40 }, { k: 'nss:outside_man:start_main_feed:2', sessions: 1, n: 1 }, { k: 'nss:gate_valve:PS-5V', sessions: 2, n: 3 }, { k: 'nss:<img src=x>', sessions: 1, n: 1 }],
  refused: [{ k: 'nss:move_rods', presses: 40, refused: 9 }, { k: 'nss:pump:1', presses: 20, refused: 0 }, { k: 'nss:letdown:pp6', presses: 5, refused: 1 }, { k: 'nss:letdown:pp7', presses: 7, refused: 2 }], scrams: [{ n: 4 }], only: [{ s: 's1', ship: 1, other: 0 }, { s: 's10', ship: 1, other: 1 }, { s: 's11', ship: 0, other: 1 }] };
function fake(d, seen, fail) {
  return function (_, q) {
    q = String(q); seen.push(q); if (fail && fail.test(q)) return Promise.reject(new Error('boom'));
    var m = /blob1 = '(\w+)' AND \(blob6 = 'nss' OR/.exec(q);
    return Promise.resolve(/AS hers/.test(q) ? d.ship : /AS ship, max/.test(q) ? d.only : /AS refused\s+FROM/.test(q) ? d.refused : /'nss:scram' AND/.test(q) ? d.scrams : m ? d[m[1]] || [] : []);
  };
}
var BREAK = null, built = {};      /* one break to a process, so every module is built once */
function load(entry) {
  function build(rel) {
    if (built[rel]) return built[rel];
    var src = rel === 'cfapi.js' ? 'export const DATASET="d",COLUMNS_SINCE="c",COLUMNS_SINCE_TS="2026-08-11 02:54:00",ACCOUNT="a",SITE_TAG="t";export const sql=(t,q)=>globalThis.__RD_FAKE_SQL(t,q);export const gql=()=>Promise.resolve({});'
      : rel === 'analytics.js' ? 'export const fetchReleaseMarkers = async () => []; export const markersByDay = () => new Map();' : fs.readFileSync(path.join(ROOT, 'worker', 'src', rel), 'utf8');
    if (BREAK && BREAK[1] === rel) { if (src.indexOf(BREAK[2]) < 0) throw new Error('nothing to break: ' + BREAK[2]); src = src.split(BREAK[2]).join(BREAK[3]); }
    src = src.replace(/from\s+'\.\/([\w.]+\.js)'/g, function (_, dep) { return "from '" + build(dep) + "'"; });
    return (built[rel] = 'data:text/javascript;base64,' + Buffer.from(src, 'utf8').toString('base64'));
  }
  return import(build(entry));
}
async function show(entry, fn, qs, d, seen, fail) {
  globalThis.__RD_FAKE_SQL = fake(d, seen || [], fail);
  return (await (await load(entry))[fn]({ CF_ANALYTICS_TOKEN: 'x' }, new URL('https://example.invalid/dashboard?view=x' + qs))).text();
}
/* her own lists, read from the ship */
function ship() {
  var g = {}; require('vm').createContext(g);
  var src = fs.readFileSync(path.join(ROOT, 'ui/nss/nss_console_data.js'), 'utf8'), m = /CASUALTIES = (\[\[[^]*?\]\]);/.exec(src);
  require('vm').runInContext('var C = ' + m[1], g);
  var shell = fs.readFileSync(path.join(ROOT, 'engines/nss/nss_data_whole.js'), 'utf8'), desk = fs.readFileSync(path.join(ROOT, 'engines/nss/nss_desk.js'), 'utf8');
  var cmd = desk.slice(desk.indexOf('var CMD = {'), desk.indexOf('function command(')), job = cmd.slice(cmd.indexOf('var JOB = {')), ids = function (s) { var o = {}; s.replace(/(?:^ {4}|[,{] )([a-z_]+): (?:function \(|station\(|motor\(|handy\()/gm, function (_, k) { o[k] = 1; }); return Object.keys(o); };
  return { failures: g.C.map(function (c) { return c[0]; }), starts: (shell.slice(shell.indexOf('var LINEUPS')).match(/^ {4}([a-z_]+): \{/gm) || []).map(function (s) { return s.trim().split(':')[0]; }), commands: ids(cmd.slice(0, cmd.indexOf('var JOB = {'))), jobs: ids(job) };
}
async function run(c) {
  var seen = [], p = await show('savannah.js', 'savannahPage', '', D, seen);
  var sec = function (h, q) { q = q || p; var i = q.indexOf('<h2>' + h + '</h2>'), j = q.indexOf('<div class="box">', i); return i < 0 ? '' : q.slice(i, j < 0 ? undefined : j); };
  var row = function (s, name) { var m = new RegExp('<span>' + name + '</span><span>([^<]*)</span>').exec(s); return m ? m[1] : null; };
  c('the menu has her page, marked as the open one', /class="on" href="\?view=savannah[^"]*">Savannah</.test(p));
  c('a visit with no row of hers is not counted', />10 <small>visits opened her/.test(sec('Visits')));
  c('visits that pressed a control, and visits that opened the SLS-100 too', /<p>7 \(70 %\) pressed/.test(sec('Visits')) && /<p>2 \(20 %\) opened the SLS-100 too/.test(sec('Visits')));
  c('the middle length leaves out a visit that opened both', /only her open lasted 4m 0s/.test(sec('Visits')), (/lasted [^.]*/.exec(sec('Visits')) || [])[0]);
  c('the chart has both lines', /Opened her 10, Pressed a control 7/.test(sec('Visits per day')));
  c('controls by name, most visits first', row(sec('Controls'), 'Move the rods') === '7 (70 %)' && row(sec('Controls'), 'Reactor pump 1') === '6 (60 %)' && sec('Controls').indexOf('Move the rods') < sec('Controls').indexOf('Reactor pump 1'));
  c('which one of them it was is said', row(sec('Controls'), 'By hand: Start main feed pump 2') === '1 (10 %)' && row(sec('Controls'), 'Loop gate, hot, starboard') === '2 (20 %)');
  c('a failure is one row wherever it was tried: presses add up, visits do not', row(sec('Failures they injected'), 'Port cold leg break, 3 in \\(7\\.6 cm\\) hole') === '2' && /<td class="num">7<\/td>/.test(sec('Failures they injected')));
  c('starting conditions by name', row(sec('Starting condition'), 'At sea') === '8 (80 %)' && row(sec('Starting condition'), 'Cold shutdown') === '3 (30 %)');
  c('panels by name', row(sec('Panels'), 'Inject Failure') === '4 (40 %)');
  c('refusals say of how many presses, and nothing that was never refused', row(sec('Commands she refused'), 'Move the rods') === '9 of 40 presses' && row(sec('Commands she refused'), 'Reactor pump 1') === null && row(sec('Commands she refused'), 'Letdown') === '3 of 12 presses');
  c('scrams are counted in visits', /<p class="n">4 \(40 %\)/.test(sec('Scrams')));
  c('nothing from the wire is markup', p.indexOf('<img src=x>') < 0 && /&lt;img src=x&gt;/i.test(p));
  c('no query reads a development build or the test site', seen.every(function (q) { return /blob2 = 'public'/.test(q); }));
  var s2 = [], tst = await show('savannah.js', 'savannahPage', '&site=test', D, s2);
  c('the test site can be read by itself', s2.filter(function (q) { return /AS hers/.test(q) && /blob2 = 'preview'/.test(q); }).length === 1 && /<b>This is the test site\.<\/b>/.test(tst) && /pbtn on"[^>]*>Test site</.test(tst));
  c('an unknown site is the public site', !/blob2 (?!= 'public')/.test((await (async function () { var s = []; await show('savannah.js', 'savannahPage', "&site=x'y", D, s); return s; }())).join(' ')));
  var none = await show('savannah.js', 'savannahPage', '', Object.assign({}, D, { ship: [V[10]] }));
  c('nobody yet is said in words', /No public visits yet\. She is on the test site only\./.test(none) && !/Controls<\/h2>/.test(none));
  var nopub = await show('savannah.js', 'savannahPage', '&site=public', Object.assign({}, D, { ship: [V[10]] })), pub = await show('savannah.js', 'savannahPage', '&site=public', D);
  c('the public site without her: one line, and no step to the test site but the switch', /<p>No public visits yet\. She is on the test site only\.<\/p>/.test(nopub) && nopub === none && !/Show the test site/.test(nopub) && !/No public visits yet/.test(pub));
  var few = await show('savannah.js', 'savannahPage', '', Object.assign({}, D, { ship: V.slice(0, 3) }));
  c('few visits: a warning and no percentages', /Only 3 visits here/.test(few) && row(sec('Controls', few), 'Move the rods') === '7');
  var bad = await show('savannah.js', 'savannahPage', '', D, [], /AS hers/);
  c('a read that failed says so and is no zero', /This is not a zero/.test(bad) && !/Nobody has opened/.test(bad) && row(sec('Controls', bad), 'Move the rods') === '7');
  var ps = [], play = await show('usage.js', 'usagePage', '', D, ps), rest = ps.filter(function (q) { return /AS k, count\(DISTINCT/.test(q) || /GROUP BY s, h/.test(q) || /AS last_seen, /.test(q); });
  c('the Playing page leaves out her rows and the visits that opened only her', rest.length >= 5 && rest.every(function (q) { return /AND NOT \(blob6 = 'nss' OR blob5 LIKE 'nss:%'\) AND blob4 NOT IN \('s1'\)/.test(q); }), rest.length + ' queries');
  c('any row of hers tells a visit of hers, not only its start', ps.some(function (q) { return /AS ship, max/.test(q) && !/WHERE blob1 = 'session_start'/.test(q) && /max\(if\(\(blob6 = 'nss' OR blob5 LIKE 'nss:%'\), 1, 0\)\) AS ship/.test(q); }));
  c('the Playing page says where she is', /view=savannah[^"]*">a page of her own/.test(play));
  var mod = await load('sessions.js'), told = mod.tell([{ event: 'session_start', key: 'cold', raw: 1, a: at(0), b: at(0), t0: 0, t1: 0 }, { event: 'command', key: 'nss:pump:1', raw: 3, a: at(1), b: at(1), t0: 60, t1: 60 }, { event: 'failure_inject', key: 'nss:fl-1:none', raw: 1, a: at(2), b: at(2), t0: 120, t1: 120 }]);
  c('one visit: the ship, her control and her failure by name', told.did[0] === 'Opened the NS Savannah' && /^Injected Starboard feed line leak/.test(told.did[1]) && /Reactor pump 1/.test(told.pressed), JSON.stringify(told));
  var nm = await load('ship_names.js'), her = ship(), has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); }, miss = her.failures.filter(function (k) { return !has(nm.LISTS.failures, k); }).concat(her.starts.filter(function (k) { return !has(nm.LISTS.starts, k); }),
    her.commands.filter(function (k) { return k !== 'outside_man' && !has(nm.LISTS.controls, k); }), her.jobs.filter(function (k) { return k !== 'fault' && !has(nm.LISTS.jobs, k); }));
  c('every handle, job, failure and start of the ship has a name', her.failures.length === 10 && her.starts.length === 4 && her.commands.length > 50 && her.jobs.length > 15 && !miss.length, [her.failures.length, her.starts.length, her.commands.length, her.jobs.length].join('/') + ' ' + miss.join(' '));
  return p;
}
var BREAKS = [
  ['a visit with no row of hers is not counted', 'savannah.js', 'rows.filter((r) => num(r.hers) > 0)', 'rows'],
  ['the middle length leaves out', 'savannah.js', 'list.filter((x) => !x.other).map((x) => x.secs)', 'list.map((x) => x.secs)'],
  ['visits that pressed a control', 'savannah.js', 'pressed: num(r.pressed) > 0', 'pressed: true'],
  ['controls by name', 'ship_names.js', "move_rods: 'Move the rods', ", ''],
  ['a failure is one row', 'savannah.js', 'o.n = Math.max(o.n, num(r.sessions))', 'o.n += num(r.sessions)'],
  ['refusals say of how many', 'savannah.js', 'filter((o) => o.n > 0)', 'slice()'],
  ['refusals say of how many', 'savannah.js', 'o.of += num(r.presses)', 'o.of = num(r.presses)'],
  ['no query reads a development', 'savannah.js', '`${channelSql(site)} AND ${since}', "`blob2 <> 'dev' AND ${since}"],
  ['an unknown site is', 'render.js', "=== 'test' ? 'test'", "? 'test'"],
  ['the public site without her', 'savannah.js', "total === 0 && site === 'public'", 'false'],
  ['the test site can be read', 'report_site.js', "test: 'preview' }", "test: 'public' }"],
  ['nobody yet is said', 'savannah.js', 'if (total === 0', 'if (false'],
  ['few visits: a warning', 'savannah.js', 'SMALL_SAMPLE = 10', 'SMALL_SAMPLE = 1'],
  ['a read that failed', 'savannah.js', 'total = list ? list.length : null', 'total = list ? list.length : 0'],
  ['the Playing page leaves out', 'usage.js', 'const everyone = sim + ship.where', 'const everyone = sim'],
  ['the Playing page leaves out', 'usage.js', 'bots.where + ship.where + mine', 'bots.where + mine'],
  ['the Playing page leaves out', 'filters.js', 'Number(r.ship) && !Number(r.other)', 'Number(r.ship)'],
  ['one visit: the ship', 'sessions.js', 'isShip(key) ? shipFailure', 'false ? shipFailure'],
  ['every handle, job', 'ship_names.js', "astern_guard: 'Astern guard valve', ", ''],
];
(async function () {
  var k = process.argv.indexOf('--break'), ok = 0, bad = 0;
  if (k > 0) { BREAK = BREAKS[+process.argv[k + 1]]; var red = []; try { await run(function (n, v) { if (!v) red.push(n); }); } catch (e) { red.push('threw: ' + e.message); } console.log(JSON.stringify(red)); return; }
  var page = await run(function (n, v, note) { if (v) ok++; else bad++; console.log((v ? '  PASS  ' : '  FAIL  ') + n + (!v && note ? '  -- ' + note : '')); });
  if (OUT) fs.writeFileSync(OUT, page);
  var next = 0, cp = require('child_process');
  await Promise.all([0, 1, 2, 3].map(async function () {
    while (next < BREAKS.length) {
      var i = next++, out = await new Promise(function (r) { cp.execFile(process.execPath, [__filename, '--break', String(i)], function (e, o) { r(o); }); }), red = []; try { red = JSON.parse(out); } catch (e) { red = ['no answer']; }
      var hit = red.some(function (n) { return n.indexOf(BREAKS[i][0]) === 0; }); if (hit) ok++; else bad++;
      console.log((hit ? '  PASS  ' : '  FAIL  ') + 'broken: ' + BREAKS[i][0] + (hit ? '' : '  -- red: ' + red.join(' | ')));
    }
  }));
  console.log('\nSAVANNAH PAGE: ' + (bad ? 'FAIL' : 'PASS') + '  ' + ok + ' passed, ' + bad + ' failed'); process.exit(bad ? 1 : 0);
}());
