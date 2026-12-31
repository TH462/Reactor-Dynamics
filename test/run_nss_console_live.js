/* run_nss_console_live.js: the console page as the player opens it, with the ship's engine behind it (ui/nss/nss_live.js). One page for each fault, eight at a time.
 * The board itself is held by run_nss_console_page.js (made up readings), the adapter by run_nss_console_plant.js; here only that they are joined.
 *   node test/run_nss_console_live.js --no-faults   the checks alone */
'use strict';
var fs = require('fs'), path = require('path'), pw; try { pw = require('playwright-core'); } catch (e) { pw = require('playwright'); }
var UI = path.join(__dirname, '..', 'ui', 'nss'), URL = 'file://' + path.join(UI, 'console.html');
var LIVE = 'nss_live.js', LINK = 'nss_console_link.js', PAGE = 'nss_console.js', PLANT = 'nss_plant.js', PANE = 'nss_reactor_pane.js';

async function look(b, fault) {
  var out = [], errs = []; function ck(id, n, ok, note) { out.push([id, n, !!ok, note]); }
  async function open(q) {
    var x = await b.newContext({ viewport: { width: 1366, height: 800 }, reducedMotion: 'reduce' }), p = await x.newPage(); p.on('pageerror', function (e) { errs.push(e.message); });
    if (fault) await p.route('**/ui/nss/' + fault[1] + '*', function (r) { var s = fs.readFileSync(path.join(UI, fault[1]), 'utf8'), t = s.split(fault[2]).join(fault[3]); if (t === s) { console.log('fault anchor lost: ' + fault[0]); process.exit(2); } r.fulfill({ contentType: /html$/.test(fault[1]) ? 'text/html' : 'text/javascript', body: t }); });
    p.setDefaultTimeout(5000); await p.goto(URL + q); return p;
  }
  var p = await open('#panel=3'), r;
  await p.waitForFunction(function () { return /Simulated plant|did not start/.test(document.getElementById('notice').textContent); }, null, { timeout: 60000 }).catch(function () {});
  r = await p.evaluate(function () { var N = RD.nss, L = N.live, S = N.page.S; if (!L) return null; return { say: document.getElementById('notice').textContent, t: [S.g.t_avg_plant, L.r.gauges.t_avg_plant], p: [S.g.pzr_press_wide, L.r.gauges.pzr_press_wide], rpm: S.g.shaft_rpm }; });
  ck('V1', 'the engine is behind the board in port: the notice says so, and the gauges are hers', r && /in port/.test(r.say) && r.t[0] === r.t[1] && r.p[0] === r.p[1] && Math.abs(r.t[0] - 508) < 2 && Math.abs(r.rpm) < 1, r);
  if (!r) { await p.context().close(); return { out: out, errs: errs }; }
  r = await p.evaluate(function () {
    var N = RD.nss, S = N.page.S, h = N.live.handles(), bad = [], n = 0;
    N.console.ITEMS.forEach(function (i) { var w = h[i.id]; if (w == null || i.act === 'tog' || i.spring) return; n++; if (typeof w === 'number') { if (Math.abs(S.dem[i.id] - w) > 1) bad.push([i.id, w, S.dem[i.id]]); return; } var L = i.pos || (i.parts || []).map(function (q) { return q.l; }), got = i.kind === 'station' ? (S.sw[i.id] ? 'AUTO' : 'HAND') : L[S.sw[i.id]]; if (got !== w) bad.push([i.id, w, got]); });
    return { n: n, bad: bad }; });
  ck('V2', 'every handle stands where the plant is at takeover', r.n > 75 && !r.bad.length, r);
  /* a place that is not simulated: the handle goes back. The clock: a page that was held up three seconds has them in the plant */
  r = await p.evaluate(async function () { var N = RD.nss, S = N.page.S, el, a = [], t; N.page.go(3); await new Promise(function (f) { setTimeout(f, 400); }); el = N.page.live.filter(function (o) { return o.it.id === 'heater-2' && o.own !== 'pic'; })[0].el; el.focus(); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })); a.push(S.sw['heater-2']); el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); a.push(S.sw['heater-2'], document.getElementById('said').textContent); return a; });
  ck('V8', 'a place that is not simulated: said, also to the ear, and the handle is back where it was', r[1] === r[0] && /^Not simulated/.test(r[2]), r);
  r = await p.evaluate(async function () { var L = RD.nss.live, w = function (ms) { return new Promise(function (f) { setTimeout(f, ms); }); }, t0 = performance.now(), a = L.s.t, e; await w(1100); e = performance.now() + 3000; while (performance.now() < e); await w(2200); return [L.s.t - a, (performance.now() - t0) / 1000]; });
  ck('V9', 'plant time keeps up with the wall, also over three seconds of a busy page', Math.abs(r[0] - r[1]) < 1.3, r);
  r = await p.evaluate(function () { var N = RD.nss, n = N.page.live.filter(function (o) { return o.own !== 'pic' && o.el.getAttribute('tabindex') === '0' && o.it.p !== 3; }).length, order = document.getElementById('bar').compareDocumentPosition(document.querySelector('main')) & 4; return [n, order, document.getElementById('bar').getBoundingClientRect().top > document.querySelector('main').getBoundingClientRect().top]; });
  ck('V10', 'Tab: Scram comes before the board, and only the chosen panel is in the way', r[0] === 0 && r[1] === 4 && r[2], r);
  /* the reactor cut open, beside the board: her own rods, now and as they move; its names are seen; it closes, and the keys stay with the button */
  r = await p.evaluate(async function () { var w = function (ms) { return new Promise(function (f) { setTimeout(f, ms); }); }, q = function (s) { return document.querySelector(s); }, L = RD.nss.live, a = {}, lift = function () { return +/translate\(0 (-?[\d.]+)\)/.exec(q('#rxpane .rod[data-rod=A2] .lift').getAttribute('transform'))[1]; };
    q('#rx').click(); await w(300); a.a = [q('#rxpane').hidden, -lift(), L.cut().rods.A2.height_in, q('#rxpane tr[data-g=A] td').textContent]; L.d.ship.core.reactor.rods.A2.height_in = 20; await w(2400); a.b = [-lift(), L.cut().rods.A2.height_in, document.querySelectorAll('#rxpane .rxpic .off').length > 0, / to /.test(q('#rxpane tr[data-g=A] td').textContent)]; L.d.ship.core.reactor.rods.A2.height_in = L.d.ship.core.reactor.rods.A1.height_in;
    q('[data-rx=big]').click(); await w(200); a.names = q('#rxpane .nm text').getBoundingClientRect().width; a.focus = document.activeElement.dataset.rx; q('[data-rx=shut]').click(); a.end = [q('#rxpane').hidden, document.activeElement.id]; return a; });
  ck('V16', 'inside the reactor: the rods of the engine, one off its group is marked, the names are seen, Close gives the keys back', !r.a[0] && Math.abs(r.a[1] - r.a[2]) < 0.2 && r.a[1] > 20 && Math.abs(r.b[0] - r.b[1]) < 0.3 && r.b[0] < 21 && r.b[2] && r.b[3] && r.names > 20 && r.focus === 'big' && r.end[0] && r.end[1] === 'rx', r);
  /* the words of a refusal are not covered by the card of the part under the pointer, at three window sizes */
  r = []; for (var z of [[1280, 800], [1440, 900], [1920, 1080]]) { await p.setViewportSize({ width: z[0], height: z[1] }); for (var id of ['thr-ahead', 'st-dump']) { await p.evaluate(function (q) { RD.nss.page.go(RD.nss.console.ITEMS.filter(function (i) { return i.id === q; })[0].p); }, id); await p.waitForTimeout(500);
    var at = await p.evaluate(function (q) { var b = RD.nss.page.live.filter(function (o) { return o.it.id === q && o.own !== 'pic'; })[0].el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height * 0.4]; }, id); await p.mouse.move(at[0], at[1]); await p.waitForTimeout(400);
    await p.evaluate(function (q) { document.getElementById('sheet').hidden = true; }, id); await p.mouse.click(at[0], at[1]); await p.evaluate(function () { RD.nss.page.tell('A sentence.'); }); await p.mouse.move(at[0] + 2, at[1] + 1); await p.waitForTimeout(300); if (id === 'thr-ahead' && z[0] === 1440 && process.env.NSS_SHOT) await p.screenshot({ path: process.env.NSS_SHOT });
    r.push(await p.evaluate(function () { var a = document.getElementById('tip'), s = document.getElementById('sheet'); if (getComputedStyle(a).display === 'none') return 0; a = a.getBoundingClientRect(); s = s.getBoundingClientRect(); return Math.max(0, Math.min(a.right, s.right) - Math.max(a.left, s.left)) * Math.max(0, Math.min(a.bottom, s.bottom) - Math.max(a.top, s.top)); })); await p.mouse.move(5, 5); } }
  ck('V13', 'the card of the part under the pointer does not cover a message', r.every(function (v) { return v === 0; }), r); await p.setViewportSize({ width: 1500, height: 900 });
  /* an alarm that came and went within a caught-up stretch, and a report while he is choosing */
  r = await p.evaluate(async function () { var N = RD.nss, L = N.live, real = L.step, k = 0, was = L.alarms; delete N.page.S.win[53]; L.step = function (s) { k += s; return real.call(L, s); }; var k0 = null; L.alarms = function () { var a = was.call(L).filter(function (n) { return n !== 53; }); return k > 1.5 && k < 3 ? a.concat(53) : a; };
    var e = performance.now() + 5000; k = 0; while (performance.now() < e); await new Promise(function (f) { setTimeout(f, 700); }); var out = [k, N.page.S.win[53]]; L.step = real; L.alarms = was; delete N.page.S.win[53]; return out; });
  ck('V14', 'an alarm that comes and goes in a stretch that is caught up is held on the board', r[0] > 4.5 && !!r[1], r);
  r = await p.evaluate(async function () { var L = RD.nss.live, was = L.news, a = [], n = 0; RD.nss.page.go('cab'); await new Promise(function (f) { setTimeout(f, 300); }); document.querySelector('[data-job=job-valve]').click(); L.news = function () { return n++ ? undefined : 'He is back.'; }; await new Promise(function (f) { setTimeout(f, 1600); }); a.push(document.querySelectorAll('#sheet .pickd').length, document.getElementById('said').textContent); document.querySelector('#sheet .x').click(); a.push(document.getElementById('sheet').textContent); L.news = was; document.querySelector('#sheet .x').click(); RD.nss.page.go(3); return a; });
  ck('V15', 'a report waits until the list he is choosing from is closed', r[0] > 1 && r[1] === 'He is back.' && /He is back/.test(r[2]), r);
  await p.click('#scram'); await p.waitForTimeout(100);
  r = await p.evaluate(function () { var N = RD.nss; N.live.step(20); N.link.pull(N.live, N.page.S); return { scram: !!N.live.s.prot.scram, mw: N.page.S.g.power_nuclear }; }); await p.waitForTimeout(1300);
  r.win = await p.evaluate(function () { return RD.nss.page.S.win[68]; });
  r.bar = await p.textContent('#horn'); await p.click('#bar [data-do=ack]'); r.desk = await p.evaluate(function () { var d = RD.nss.live.d; return [d.horn, Object.keys(d.win).filter(function (n) { return d.win[n] === 'new'; }).length]; });
  ck('V11', 'the bar names SCRAM first, and Acknowledge there reaches the desk of the engine', /SCRAM/.test(r.bar) && r.desk[0] === false && r.desk[1] === 0, [r.bar, r.desk]);
  ck('V3', 'Scram on the page scrams the reactor, power falls and window 68 lights', r.scram && r.mw < 3 && r.win === 'new', r);
  await p.evaluate(function () { RD.nss.page.go('cab'); }); await p.waitForTimeout(100); r = {};
  try {
  await p.click('[data-job="job-mfp"]'); await p.click('#sheet [data-pick="0"]'); r.went = await p.textContent('#sheet'); r.man = await p.evaluate(function () { return RD.nss.live.d.man && RD.nss.live.d.man.job; });
  await p.click('[data-job="job-mfp"]'); await p.click('#sheet [data-pick="1"]'); r.busy = await p.textContent('#sheet');
  await p.evaluate(function () { RD.nss.live.step(250); }); await p.waitForTimeout(1300); r.back = await p.textContent('#sheet');
  await p.click('[data-job="job-tech"]'); r.none = await p.textContent('#sheet');
  } catch (e) { r.stopped = e.message.split('\n')[0]; }
  ck('V4', 'the Outside Man goes, is busy meanwhile, reports back; a job without a model says so', r.man === 'start_main_feed' && /on his way. Start pump 1. About 4/.test(r.went) && /still on another job/.test(r.busy) && /reports: Start pump 1: done/.test(r.back) && /Not simulated/.test(r.none), r);
  r = await p.evaluate(function () { document.querySelector('#demo [data-do=again]').click(); var N = RD.nss, a = [!!N.live.s.prot.scram, N.live.s.t, N.page.S.win[68] || '']; document.querySelector('#demo [data-do=order]').click(); a.push(N.live.d.bell.order, N.console.ITEMS.filter(function (i) { return i.kind === 'telegraph'; })[0].pos[N.page.S.order]); return a; });
  /* two reports wait behind a list: both are shown when it closes; Start over drops what waits */
  var two = await p.evaluate(async function () { var L = RD.nss.live, was = L.news, a = [], q = function (s) { return document.querySelector(s); }, w = function (ms) { return new Promise(function (f) { setTimeout(f, ms); }); }; RD.nss.page.go('cab'); await w(300);
    for (var k = 0; k < 2; k++) { var n = 0; q('[data-job=job-valve]').click(); L.news = function () { return ['First.', 'Second.'][n++]; }; for (var i = 0; i < 40 && n < 3; i++) await w(100); L.news = function () {}; a.push(n > 2 && document.querySelectorAll('#sheet .pickd').length > 1); q(k ? '#demo [data-do=again]' : '#sheet .x').click(); a.push(q('#sheet').hidden ? '' : q('#sheet').textContent); if (!q('#sheet').hidden) q('#sheet .x').click(); }
    L.news = was; RD.nss.page.go(3); return a; });
  ck('V17', 'two reports behind a list are both shown; Start over drops them', two[0] && /First\. Second\./.test(two[1]) && two[2] && !/First|Second/.test(two[3]), two);
  var why = await p.evaluate(async function () { document.querySelector('#demo [data-do=again]').click(); RD.nss.live.send('start-run', 'mode_switch', { target: '', position: 'RUN' }); await new Promise(function (f) { setTimeout(f, 2300); }); var a = document.getElementById('sheet').textContent; document.querySelector('#demo [data-do=log]').click(); return [a, document.getElementById('sheet').textContent]; });
  ck('V12', 'a scram she makes herself: the cause is shown, and is in the alarm log', /scrammed: too few primary pumps/.test(why[0]) && /scrammed: too few primary pumps/.test(why[1]), why);
  ck('V5', 'Start over gives the ship back as she was; a bridge order reaches her and shows on the telegraph', r[0] === false && r[1] < 5 && r[2] === '' && r[3] !== 'stop' && r[4] !== 'STOP' && r[4].toLowerCase().indexOf(r[3].replace('_', ' ')) >= 0, r);
  await p.context().close();
  if (!fault || fault[4] === 'V6') { p = await open('?demo#panel=3'); await p.waitForTimeout(fault ? 4000 : 1500); r = await p.evaluate(function () { return [!!RD.nss.live, document.getElementById('notice').textContent, document.getElementById('break').offsetHeight]; }); ck('V6', '?demo keeps the made up readings, the page says they are, and there is nothing to break', !r[0] && /made up/.test(r[1]) && r[2] === 0, r); await p.context().close(); }
  return { out: out, errs: errs };
}
var FAULTS = [
  ['never connected', LIVE, 'NSS.page.connect(NSS.live = new NSS.Plant())', 'NSS.live = new NSS.Plant()', 'V1'], ['handles from the drawing', PAGE, 'plant.handles && plant.handles()', 'null', 'V2'], ['levers not set', LINK, "S.dem[i.id] = h; if", 'if', 'V2'], ['stations on AUTO forgotten', LINK, "S.sw[i.id] = h === 'AUTO' ? 1 : 0", 'S.sw[i.id] = 0', 'V2'],
  ['alarms not told', PLANT, 'return P.n.instruments.lit.map(Number)', 'return []', 'V3'], ['Scram stays on the page', PLANT, 'P.send = function (id, command, q) {', "P.send = function (id, command, q) { if (command === 'scram') return;", 'V3'],
  ['nobody answers the phone', PAGE, 'plant.jobs ? plant.jobs(id) : []', '[]', 'V4'], ['no report', PAGE, 'plant.news && plant.news()', '0', 'V4'], ['wrong pump asked for', PLANT, "'start_main_feed', '1'", "'stop_main_feed', '1'", 'V4'],
  ['start over does nothing', PLANT, 'P.load(K.restore(P.zero));', '', 'V5'], ['order lost', PLANT, "P.ask('telegraph_order', bell(BY.telegraph.pos[i]));", '', 'V5'], ['refused handle stays', PAGE, "if (/^Not simulated/.test(no) && !it.spring) S.sw[it.id] = was;", '', 'V8'], ['clock of fixed steps', PAGE, 'dt = then ? (now - then) / 1000 : 0.12', 'dt = still.matches ? 1 : 0.12', 'V9'], ['every panel in the tab order', PAGE, "o.it.p === panel ? '0' : '-1'", "'0'", 'V10'],
  ['bar stays on the page', PAGE, "send('bar', 'alarm_' + f, { target: 'ALL', down: true });", '', 'V11'], ['cause not said', PLANT, "'The reactor scrammed: ' + trips([s.first]) + '.'", "''", 'V12'],
  ['card over the words', PAGE, 'clear(t, W, H); }', '}', 'V13'], ['caught up in one stride', PAGE, 'Math.min(left, 1)', 'left', 'V14'], ['report over the list', PAGE, 'tell(said, true)', 'tell(said)', 'V15'],
  ['second report over the first', PAGE, "wait = wait ? wait + ' ' + m : m;", 'wait = m;', 'V17'], ['old report after Start over', PAGE, "start(); wait = ''; shut();", 'start(); shut();', 'V17'],
  ['pane drawn once', PANE, 'views.forEach(function (v) { v.set(s); }); map.set(s);', 'if (!pane.seen) { pane.seen = 1; views.forEach(function (v) { v.set(s); }); map.set(s); }', 'V16'], ['pane keeps the keys', PANE, 'open(false); btn.focus();', 'open(false);', 'V16'],
  ['casualties without a ship', 'console.html', 'id="break" hidden', 'id="break"', 'V6'],
  ['demo not kept', LIVE, 'test(location.search)) return', 'test(location.search)) 0', 'V6']
];
(async function () {
  var b; try { b = await pw.chromium.launch(); } catch (e) { b = await pw.chromium.launch({ channel: 'chrome' }); }
  var t0 = Date.now(), r = await look(b), bad = 0, blind = 0, hit = {};
  r.out.push(['V7', 'no error on the page', !r.errs.length, r.errs]); r.out.forEach(function (c) { if (!c[2]) bad++; console.log((c[2] ? 'ok    ' : 'FAIL  ') + c[0] + '  ' + c[1] + (c[2] ? '' : '   ' + JSON.stringify(c[3]))); });
  if (process.argv.indexOf('--no-faults') < 0) {
    var todo = FAULTS.slice(); async function lane() { var f; while ((f = todo.shift())) { var q, red; try { q = await look(b, f); red = q.out.filter(function (c) { return !c[2]; }).map(function (c) { return c[0]; }); } catch (e) { red = ['stopped: ' + e.message.split('\n')[0]]; } var ok = red.indexOf(f[4]) >= 0; if (ok) hit[f[4]] = 1; else blind++; console.log((ok ? 'caught ' : 'MISSED ') + f[0] + '  ' + red.join(' ')); } }
    await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(lane)); r.out.forEach(function (c) { if (!hit[c[0]] && c[0] !== 'V7') { blind++; console.log('IDLE   no fault turns ' + c[0] + ' red'); } });
  }
  await b.close(); console.log('\nrun_nss_console_live: ' + FAULTS.length + ' faults, ' + blind + ' blind  (' + Math.round((Date.now() - t0) / 1000) + ' s)\n' + r.out.length + ' checks, ' + (bad + blind) + ' failed'); process.exit(bad || blind ? 1 : 0);
})();
