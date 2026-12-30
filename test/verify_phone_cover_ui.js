/* verify_phone_cover_ui.js: a card that covers the plant on a phone stops the plant, and the short line of an accident list (ui/board_phone_cards.js; owner, 2026-12-29).
 * Every panel at 320x568, 393x659 and 734x343: the plant stands still exactly while most of its rectangle is not in sight. What is in sight is measured here, point by point, not asked of the page.
 *      Closed again, the plant runs at the speed it had; the player's own pause stays one; SCRAM, Play and a tab's key uncover it; a failure pressed in the card is taken at once; a window over the card, a rewind, a turned
 *      phone and a tab in the background leave no hold behind. Desktop and a tablet have none of it.
 * Then every short line of the five lists (`line`, scenarios/start_*.js): two lines at most at 320 and 390 px, whole in every other view; the bar shows the due step's; a tap opens the list at that step.
 * Each with its defect put back (INJECTED). Run: node test/verify_phone_cover_ui.js [chromium|webkit]   --shots=<folder>: pictures too */
'use strict';
var path = require('path'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&board=', pass = 0, fail = 0, SHOTS = (process.argv.filter(function (a) { return /^--shots=/.test(a); })[0] || '').slice(8);
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 900) + ')' : '')); }
var SIZES = [[320, 568], [393, 659], [734, 343]], PANELS = ['reactor', 'primary', 'inventory', 'containment', 'secondary', 'turbine', 'emergency', 'alarms', 'chart', 'speed', 'instructor', 'menu'];
function wait(n) { return new Promise(function (d) { setTimeout(d, n); }); }
function boot() {
  document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); var v = RD.__dev.service();
  window.P = {
    v: v, run: function () { return RD.__dev.service().running; }, t: function () { return RD.__dev.service().simTime; },
    /* the share of the plant's own rectangle, machine by machine, that a finger would reach */
    seen: function () { var q = document.querySelector('.cc-bldg').getBoundingClientRect(), e = document.querySelectorAll('.pwr-board-stage > [data-item]'), g = RD.BoardPhone.geo(), n = 0, ok = 0; for (var x = 0.5; x < 20; x++) for (var y = 0.5; y < 12; y++) { var f = document.elementFromPoint(q.left + x * g.dw / 20, q.top + y * q.height / 12); n++; if (f && f.closest('.pwr-board-stage')) ok++; } return Math.round(100 * ok / n); },
    view: function (k) { RD.BoardPhone.close(); RD.BoardCards.show(null); if (/^(alarms|chart|speed|instructor|menu)$/.test(k)) RD.BoardPhone.open(k); else if (k) RD.BoardCards.show(k); },
    go: function (sp) { P.view(''); if (!P.run()) document.getElementById('playBtn').click(); document.querySelector('#speed [data-speed="' + (sp || 10) + '"]').click(); } };
}
async function open(b, z, init, board, extra) { var c = await b.newContext(Object.assign({ viewport: { width: z[0], height: z[1] }, deviceScaleFactor: 2 }, extra || { hasTouch: true })), p = await c.newPage(); p.errs = []; p.on('pageerror', function (e) { p.errs.push(String(e).slice(0, 200)); }); await p.goto(BASE + (board || 'new') + '&init=' + (init || 'hot_full_power')); await p.waitForFunction('window.RD && RD.__dev && RD.__dev.service().simTime >= 0 && document.querySelector(".pwr-board-stage")'); await wait(700); await p.evaluate(boot); return p; }
async function table(p) { var o = {}; for (var k of PANELS) { await p.evaluate(function (q) { P.go(1); P.view(q); }, k); await wait(60); var a = await p.evaluate(function () { return [P.seen(), P.run(), P.t()]; }); await wait(380); var t = await p.evaluate(function () { return P.t(); }); o[k] = { seen: a[0], runs: a[1], moved: t > a[2] }; } return o; }
function right(o) { return Object.keys(o).filter(function (k) { return o[k].runs !== o[k].seen >= 50 || o[k].moved !== o[k].runs; }); }
async function shot(p, z, n) { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, z.join('x') + '_' + n + '.png') }); }
async function partA(b, eng) {
  for (var z of SIZES) {
    var p = await open(b, z), nm = eng + ' ' + z.join('x') + ', ', side = z[0] > z[1], o = await table(p), hid = Object.keys(o).filter(function (k) { return o[k].seen < 50; });
    ck(nm + 'the plant stands still exactly while it is covered', !right(o).length, right(o).length ? [right(o), o] : Object.keys(o).map(function (k) { return k + ' ' + o[k].seen + '% ' + (o[k].runs ? 'runs' : 'stands'); }));
    ck(nm + (side ? 'held sideways no panel covers it' : 'the steps and the menu cover it, the controls, alarms, chart and speed do not'), hid.join() === (side ? '' : 'instructor,menu'), hid);
    if (!side) {
      var r = await p.evaluate(async function (W) {
        var w = function (n) { return new Promise(function (d) { setTimeout(d, n); }); }, sp = function () { return P.v.timeAcceleration; }, q = {}, scr = function () { return document.querySelector('.cc-top .bd-scram'); };
        P.go(10); await w(200); P.view('instructor'); var y = document.querySelector('.bp-why').getBoundingClientRect(), hd = document.querySelector('.bp-head .bp-key').getBoundingClientRect(); q.why = document.elementFromPoint(y.left + 4, y.top + y.height / 2) === document.querySelector('.bp-why') && y.right <= hd.left + 1 && /paused/.test(document.querySelector('.bp-why').textContent) && document.querySelector('.bp-play').classList.contains('bp-paused');
        P.view(''); q.speed = P.run() && sp() === 10;
        document.getElementById('playBtn').click(); var a = P.run(); P.view('menu'); P.view(''); q.own = !a && !P.run();
        P.go(10); P.view('menu'); document.querySelector('.bp-play').click(); q.play = P.run() && sp() === 10 && !RD.BoardPhone.sheet();
        P.view('instructor'); document.querySelector('.cc-tab[data-tab="secondary"]').click(); q.tab = P.run() && !RD.BoardPhone.sheet() && RD.BoardCards.state().open === 'secondary'; P.view('');
        P.view('instructor'); var d = JSON.stringify(RD.__dev.holds ? RD.__dev.holds() : ''); q.window = null; RD.BoardPhone.open('menu'); var g = document.querySelector('#settingsBtn, [data-open-settings]'); if (g) { g.click(); var o1 = !document.getElementById('settingsOverlay').hidden, x = document.querySelector('#settingsOverlay .mp-close, #settingsClose, #settingsOverlay [aria-label*="lose"]'); if (x) x.click(); q.window = o1 && document.getElementById('settingsOverlay').hidden && !P.run(); P.view(''); q.window = q.window && P.run(); }
        P.view('menu'); window.dispatchEvent(new Event('blur')); document.dispatchEvent(new Event('visibilitychange')); q.away = !P.run(); P.view(''); q.away = q.away && P.run();
        P.v._pushCheckpoint(); await w(400); P.view('menu'); P.v.handleCommand({ action: 'rewind', steps: 1 }); q.rewind = !P.run(); P.view(''); q.rewind = q.rewind && P.run();
        P.view('instructor'); var n0 = P.t(); P.v.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater', severity: 1 }); q.fail = P.v.layer.getActiveFailures().some(function (f) { return f.id === 'loss_of_feedwater'; }) && P.t() === n0; P.view('');
        P.v.handleCommand({ action: 'clear_failure', failure_id: 'loss_of_feedwater' }); P.go(10); return q; }, 0);
      Object.keys(r).forEach(function (k) { ck(nm + { why: 'the card says that the plant is paused, clear of Close', speed: 'closed, the plant runs on at the 10× it had', own: 'the player\'s own pause stays one', play: 'Play uncovers it and gives back the 10×', tab: 'a tab\'s key uncovers it', window: 'a window over the card leaves the card\'s hold standing, and none of its own', away: 'a tab in the background changes nothing', rewind: 'a rewind under the card leaves it covered and paused, then it runs', fail: 'a failure pressed in the card is taken at once, on the standing plant' }[k], r[k] === true, r[k]); });
      ck(nm + 'SCRAM under a card trips the reactor and uncovers the plant', await scram(p), await p.evaluate(function () { return [RD.BoardPhone.sheet(), P.run()]; }));
      await p.setViewportSize({ width: z[1], height: z[0] }); await wait(500); await p.evaluate(function () { P.go(1); }); await p.setViewportSize({ width: z[0], height: z[1] }); await wait(500); await p.evaluate(function () { P.go(1); P.view('menu'); }); var t1 = await p.evaluate(function () { return P.run(); }); await p.setViewportSize({ width: z[1], height: z[0] }); await wait(600); var t2 = await p.evaluate(function () { return [RD.BoardPhone.sheet(), P.seen(), P.run()]; });
      ck(nm + 'the phone turned with the menu open: the plant is in sight again and runs', t1 === false && t2[1] >= 50 && t2[2] === true, [t1, t2]);
      await p.setViewportSize({ width: z[0], height: z[1] }); await wait(500);
    }
    if (z[0] === 393) {
      await p.evaluate(function () { P.view(''); P.k = RD.PhoneView.hook().cover; RD.PhoneView.hook().cover = function () {}; }); o = await table(p); ck('INJECTED ' + nm + 'no pause: noticed', right(o).length === 2, right(o));
      await p.evaluate(function () { var pb = document.getElementById('playBtn'); P.view(''); RD.PhoneView.hook().cover = function (c) { if (c === P.run()) pb.click(); }; P.go(10); P.view('menu'); P.view(''); }); ck('INJECTED ' + nm + 'the card uses the player\'s own pause: the 10× is gone, noticed', await p.evaluate(function () { return P.v.timeAcceleration; }) !== 10);
      await p.evaluate(function () { P.view(''); RD.PhoneView.hook().cover = P.k; P.u = RD.BoardPhone.uncover; RD.BoardPhone.uncover = function () {}; }); ck('INJECTED ' + nm + 'SCRAM leaves the card: noticed', !(await scram(p)));
    }
    ck(nm + 'no page error', !p.errs.length, p.errs); await p.context().close();
  }
  for (var y of [[1728, 1000, 'new'], [820, 1180, 'new'], [393, 659, 'classic']]) { p = await open(b, y, null, y[2], {}); var q = await p.evaluate(function () { if (!RD.__dev.service().running) document.getElementById('playBtn').click(); RD.BoardPhone.open && RD.BoardPhone.active() && RD.BoardPhone.open('menu'); return [RD.BoardPhone.active(), !!RD.BoardPhone.covered(), RD.__dev.service().running]; }); ck(eng + ' ' + y.join('x') + ': no phone cards, no hold', !q[0] && !q[1] && q[2], q); await p.context().close(); }
}
/* the trip itself, a new plant each time; two real presses on the key */
async function scram(p) {
  await p.evaluate(function () { P.v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); P.go(1); P.view('instructor'); }); await wait(100); var a = await p.evaluate(function () { return P.run(); });
  for (var i = 0; i < 2; i++) { var r = await p.evaluate(function () { var q = document.querySelector('.cc-top .bd-scram').getBoundingClientRect(); return [q.left + q.width / 2, q.top + q.height / 2]; }); await p.mouse.click(r[0], r[1]); await wait(250); }
  await wait(500); return a === false && await p.evaluate(function () { return P.run() && !RD.BoardPhone.sheet() && P.seen() > 50 && RD.__dev.service().engine.getTrueState().scrammed === true; });
}
/* B. each line in the bar itself: how many lines it takes, and whether every letter is in sight, clear of the keys */
function lay(o) {
  var L = [], X = document.querySelector('.bp-lx'), H = document.querySelector('.bp-lt'), S = document.querySelector('.bp-strip'), out = [], R = document.createRange(), max = 0; Object.keys(RD.FREE_PLAY_STARTS).forEach(function (id) { RD.FREE_PLAY_STARTS[id].list.parts.forEach(function (q) { q.rows.forEach(function (r) { L.push([id, (r[3].act ? 'Your step, ' : 'Watch, ') + r[0] + (r[3].tab && r[3].tab.toLowerCase() !== o.own ? ', ' + r[3].tab + ' tab' : ''), (r[3].line || '') + (o.add || '')]); }); }); });
  L.forEach(function (l) { H.textContent = l[1]; X.textContent = l[2]; [H, X].forEach(function (e, k) { if (!e.getClientRects().length) return; R.selectNodeContents(e); var tops = []; [].forEach.call(R.getClientRects(), function (c) { if (!tops.some(function (t) { return Math.abs(t - c.top) < 5; })) tops.push(c.top); }); var b = R.getBoundingClientRect(), s = S.getBoundingClientRect(), K = [].filter.call(S.querySelectorAll('.bp-key'), function (q) { return q.getClientRects().length; }).map(function (q) { return q.getBoundingClientRect(); });
    if (k) max = Math.max(max, tops.length); if (k && o.two && tops.length > 2 || !l[2] || b.bottom > s.bottom + 1 || b.top < s.top - 1 || b.right > s.right + 1 || K.some(function (q) { return [].some.call(R.getClientRects(), function (c) { return c.left < q.right - 1 && c.right > q.left + 1 && c.top < q.bottom - 2 && c.bottom > q.top + 2; }); })) out.push([l[0], tops.length, k ? l[2] : l[1]]); }); });
  return { n: L.length, most: max, out: out, font: parseFloat(getComputedStyle(X).fontSize) };
}
async function partB(b, eng) {
  for (var z of [[320, 568], [390, 844], [393, 659], [734, 343]]) {
    var p = await open(b, z, 'three_mile_island'), nm = eng + ' ' + z.join('x') + ', ', up = z[0] < z[1]; await p.evaluate(function () { P.v.attentionStops = false; P.go(1); document.querySelector('.bp-line').click(); }); await shot(p, z, 'list_before_the_start');
    var st = await p.evaluate(async function () { var c = document.querySelector('[data-sl-start]'); c.click(); await new Promise(function (d) { setTimeout(d, 500); }); return [RD.BoardPhone.sheet(), P.run(), document.querySelector('.bp-lt').textContent, document.querySelector('.bp-lx').textContent]; });
    ck(nm + 'Start the accident uncovers the plant, which runs, and the bar says what to watch first', (up ? st[0] === null : true) && st[1] && /^Watch, 0 s/.test(st[2]) && /^Watch the main feed pumps/.test(st[3]), st);
    st = await p.evaluate(async function () { P.go(1); P.view(''); P.v.timeAcceleration = 10; while (P.v.simTime < 500) P.v.tick(); P.v.timeAcceleration = 1; await new Promise(function (d) { setTimeout(d, 500); }); var rows = []; RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (q) { rows = rows.concat(q.rows); }); return [document.querySelector('.bp-lt').textContent, document.querySelector('.bp-lx').textContent, rows[4][3].line]; });
    ck(nm + 'at 8 min the bar has the due step, its time, its tab and its own short line', /^Your step, 8 min, Secondary tab$/.test(st[0]) && st[1] === st[2], st); await shot(p, z, 'due_step');
    if (up) { var cl = await p.evaluate(function () { var c = document.querySelector('.bp-clock'), r = document.createRange(); r.selectNodeContents(c); return [c.textContent, +(r.getBoundingClientRect().right - document.querySelector('.bp-time').getBoundingClientRect().right).toFixed(1)]; }); ck(nm + 'the clock the step\'s time is read on is whole', /^(T\+)?00:08:\d\d$/.test(cl[0]) && cl[1] <= 0.5, cl); }
    if (up) { await p.evaluate(function () { P.view('secondary'); }); await wait(300); await shot(p, z, 'due_step_with_its_tab'); await p.evaluate(function () { P.view(''); }); }
    var bx = await p.evaluate(function () { var q = document.querySelector('.bp-lx').getBoundingClientRect(); return [q.left + 20, q.top + 8]; }); await p.mouse.click(bx[0], bx[1]); await wait(300);
    st = await p.evaluate(function () { var r = document.querySelector('tr.sl-cur'), q = r && r.getBoundingClientRect(), f = q && document.elementFromPoint(q.left + q.width / 2, q.top + 12), g = q && document.elementFromPoint(q.left + q.width / 2, q.bottom - 6); return [RD.BoardPhone.sheet(), !!(f && r.contains(f)), !!(g && r.contains(g)), r && r.textContent.slice(0, 60), P.run()]; }); ck(nm + 'a tap opens the list with that step ' + (up ? 'whole ' : '') + 'in sight', st[0] === 'instructor' && st[1] && (st[2] || !up) && st[4] === !up, st); await shot(p, z, 'full_step');
    await p.evaluate(function () { P.view('menu'); }); await wait(200); await shot(p, z, 'menu'); await p.evaluate(function () { P.go(1); document.getElementById('playBtn').click(); });
    for (var k of ['', 'secondary', 'chart']) { await p.evaluate(function (q) { P.view(q); }, k); await wait(150); var r = await p.evaluate(lay, { two: !k && up, own: k }); ck(nm + (k || 'at rest') + ': all ' + r.n + ' short lines ' + (!k && up ? 'on two lines at most, 13 px or more' : 'whole, 12 px or more'), !r.out.length && r.font >= (k ? 12 : 13) && r.n === 64, [r.most, r.font, r.out]); }
    if (z[0] === 320) { await p.evaluate(function () { P.view(''); }); await wait(150); r = await p.evaluate(lay, { two: true, add: ' The plant needs the lost water back.' }); ck('INJECTED ' + nm + 'one more sentence in each line: noticed', r.out.length > 5, r.out.length); }
    ck(nm + 'no page error', !p.errs.length, p.errs); await p.context().close();
  }
}
(async function () {
  var pw = require('playwright'), only = process.argv[2]; for (var e of ['chromium', 'webkit']) { if (/^(chromium|webkit)$/.test(only) && only !== e) continue; var b; try { b = await pw[e].launch(e === 'chromium' ? { args: ['--mute-audio'] } : {}); } catch (x) { console.log('skip ' + e + ': not installed'); continue; } await partA(b, e); await partB(b, e); await b.close(); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
