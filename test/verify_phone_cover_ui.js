/* verify_phone_cover_ui.js: a card that covers the plant on a phone stops the plant, and the short line of an accident list (ui/board_phone_cards.js; owner, 2026-12-29).
 * Every panel at 320x568, 393x659 and 734x343: the plant stands still exactly while most of its rectangle is not in sight. What is in sight is measured here, point by point, not asked of the page.
 *      Closed again, the plant runs at the speed it had; the player's own pause stays one; SCRAM, Play and a tab's key uncover it; a failure pressed in the card is taken at once; a window over the card, a rewind, a turned
 *      phone and a tab in the background leave no hold behind. Desktop and a tablet have none of it.
 * Then every short line of the five lists (`line`, scenarios/start_*.js): two lines at most at 320 and 390 px, whole in every other view; the bar shows the due step's; a tap opens the list at that step.
 * Then the keyboard, and what else can happen under a card: no hold without its card on the screen, and Play always works (review, 2026-12-30). And the chart opened on a standing plant.
 * Each with its defect put back (INJECTED). Run: node test/verify_phone_cover_ui.js [chromium|webkit] [--part=a|b|c]   --shots=<folder>: pictures too */
'use strict';
var path = require('path'), BASE = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1&board=', pass = 0, fail = 0, SHOTS = (process.argv.filter(function (a) { return /^--shots=/.test(a); })[0] || '').slice(8);
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 900) + ')' : '')); }
var PART = (process.argv.filter(function (a) { return /^--part=/.test(a); })[0] || '').slice(7);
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
    for (var k of ['', 'secondary', 'chart']) { await p.evaluate(function (q) { P.view(q); }, k); await wait(150); var r = await p.evaluate(lay, { two: !k && up, own: k }); ck(nm + (k || 'at rest') + ': all ' + r.n + ' short lines ' + (!k && up ? 'on two lines at most, 13 px or more' : 'whole, 12 px or more'), !r.out.length && r.font >= (k ? 12 : 13) && r.n === 65, [r.most, r.font, r.out]); }
    if (z[0] === 320) { await p.evaluate(function () { P.view(''); }); await wait(150); r = await p.evaluate(lay, { two: true, add: ' The plant needs the lost water back.' }); ck('INJECTED ' + nm + 'one more sentence in each line: noticed', r.out.length > 5, r.out.length); }
    ck(nm + 'no page error', !p.errs.length, p.errs); await p.context().close();
  }
}
/* C. THE KEYBOARD, AND EVERY OTHER WAY OUT. A number box with the keyboard moves the board up (lift()), so the plant's place on the screen is empty while nothing covers it. The hold may stand only while the steps or the menu lie over the plant.
 * The browser has no keyboard of its own here: window.visualViewport is a stand-in that P.kb() makes smaller, as a phone's does. */
function keyboard() { var v = new EventTarget(), cut = 0; Object.defineProperty(window, 'visualViewport', { configurable: true, value: v }); Object.defineProperties(v, { height: { get: function () { return window.innerHeight - cut; } }, width: { get: function () { return window.innerWidth; } }, offsetTop: { value: 0 }, offsetLeft: { value: 0 }, scale: { value: 1 } }); window.KB = function (h) { cut = h; v.dispatchEvent(new Event('resize')); }; }
var SIGHT = "function sight() { var c = !!sheet && covers(sheet), v = c ? look() : 1; cover(c && (v === null || v < 0.5)); }", WAS = 'function sight() { var v = look(); if (v !== null) cover(v < 0.5); }',
  FREE = 'function uncover() { if (!covered) return; close(); if (!sheet) cover(false); }', AGAIN = 'if (up && !over) sight();';
async function openC(b, z, inj, init) {
  var c = await b.newContext({ viewport: { width: z[0], height: z[1] }, deviceScaleFactor: 2, hasTouch: true }), p = await c.newPage(); p.errs = []; p.on('pageerror', function (e) { p.errs.push(String(e).slice(0, 200)); }); await p.addInitScript(keyboard);
  if (inj) await p.route('**/board_phone_cards.js*', function (g) { var t = require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'board_phone_cards.js'), 'utf8'); inj.forEach(function (q) { if (t.split(q[0]).length !== 2) throw new Error('the injection does not fit: ' + q[0]); t = t.replace(q[0], function () { return q[1]; }); }); g.fulfill({ contentType: 'text/javascript', body: t }); });
  await p.goto(BASE + 'new&init=' + (init || 'hot_full_power')); await p.waitForFunction('window.RD && RD.__dev && RD.__dev.service().simTime >= 0 && document.querySelector(".pwr-board-stage")'); await wait(700); await p.evaluate(boot);
  await p.evaluate(function () { P.say = function () { return { card: RD.BoardPhone.sheet(), hold: RD.__dev.holds().indexOf('covered') >= 0, own: RD.BoardPhone.covered(), runs: P.run(), seen: P.seen(), up: !!document.querySelector('.bp-stage').parentNode.style.translate, line: !!document.querySelector('.bp-why').getClientRects().length }; };
    /* a hold needs its card on the screen, with its line; and the page and the shell say the same */
    P.right = function (q) { return q.hold === q.own && (!q.hold || /^(instructor|menu)$/.test(q.card || '') && q.line && q.seen < 50) && !(q.hold && q.runs); };
    P.play = function () { document.querySelector('.bp-play').click(); }; }); return p;
}
async function boxUp(p) {   // the number box of Secondary (the dump setting), tapped; the keyboard comes
  await p.evaluate(function () { P.go(10); P.view('secondary'); }); await wait(150); var q = await p.evaluate(function () { var L = [].filter.call(document.querySelectorAll('.cc-slot input'), function (x) { return x.getClientRects().length && !x.disabled; }), i = L[L.length - 1]; i.scrollIntoView({ block: 'end' }); var r = i.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await wait(800);
  await p.mouse.click(q[0], q[1]); await p.evaluate(function () { KB(330); }); await wait(350); return p.evaluate(function () { return P.say(); });
}
async function typed(b, z, inj) {
  var p = await openC(b, z, inj), o = { bad: [] }, say = function () { return p.evaluate(function () { var q = P.say(); q.right = P.right(q); return q; }); }, note = async function (n, more) { var q = await say(); if (!q.right || !more(q)) o.bad.push([n, q]); return q; };
  for (var k of ['alarms', 'speed', 'chart']) {   // the key takes the focus from the box, the keyboard goes
    var a = await boxUp(p); if (!a.up || !a.runs) o.bad.push(['the board is up and the plant runs', a]);
    await p.evaluate(function (q) { document.activeElement.blur(); (q === 'alarms' ? document.querySelector('.bp-alarms') : q === 'chart' ? document.querySelector('.bp-chart') : document.querySelector('.cc-top [aria-label="Speed"]')).click(); }, k); await note(k + ' opened', function (q) { return q.card === k; }); await wait(250); await p.evaluate(function () { KB(0); }); await wait(300);
    await note(k + ' open, the keyboard gone', function (q) { return q.card === k && q.runs && !q.up; }); await p.evaluate(function () { P.view(''); });
  }
  await boxUp(p); await p.evaluate(function () { document.querySelector('.bp-alarms').click(); RD.BoardPhone.close(); }); await wait(100); await note('Alarms opened and closed, the box still has the keyboard', function (q) { return q.runs; });
  o.frees = await p.evaluate(function () { if (P.run()) return true; P.play(); return P.run(); }); await p.evaluate(function () { KB(0); }); await wait(300); await note('the keyboard gone, the box still in hand', function (q) { return q.runs && !q.up; });
  o.play = await p.evaluate(function () { var L = [], b = P.run(); P.play(); L.push(P.run() !== b); P.play(); L.push(P.run() === b); return L.join(); }); if (o.play !== 'true,true') o.bad.push(['Play stops and starts it', o.play]);
  await p.evaluate(function () { document.activeElement.blur(); P.go(10); }); await boxUp(p); await p.evaluate(function () { document.querySelector('.cc-top [aria-label="Menu"]').click(); }); await wait(100); await note('the menu over a box with the keyboard', function (q) { return q.card === 'menu' && q.hold; });
  await p.evaluate(function () { KB(0); document.activeElement.blur(); }); await wait(300); await note('the menu, the keyboard gone', function (q) { return q.card === 'menu' && q.hold; }); await p.evaluate(function () { RD.BoardPhone.close(); }); await note('the menu closed', function (q) { return q.runs && !q.hold; });
  o.errs = p.errs; await p.context().close(); return o;
}
/* the menu lies over the plant and something else happens. After each: no hold without its card; the card closed, the plant runs, and Play stops and starts it */
async function ways(b, inj) {
  var z = [393, 659], bad = [], n = 0, W = {
    'the phone turned': async function (p) { await p.setViewportSize({ width: 659, height: 393 }); await wait(600); }, 'turned and turned back': async function (p) { await p.setViewportSize({ width: 659, height: 393 }); await wait(500); await p.setViewportSize({ width: 393, height: 659 }); await wait(600); },
    'a lower window': async function (p) { await p.setViewportSize({ width: 393, height: 560 }); await wait(600); }, 'as wide as a tablet': async function (p) { await p.setViewportSize({ width: 900, height: 1100 }); await wait(800); },
    'the page loaded again': async function (p) { await p.reload(); await p.waitForFunction('window.RD && RD.__dev && document.querySelector(".pwr-board-stage")'); await wait(900); await p.evaluate(boot); await p.evaluate(p.more); },
    'a save loaded': async function (p) { await p.evaluate(function () { var v = P.v; v.loadState(JSON.parse(JSON.stringify(v.saveState()))); v._broadcast(v._assembleWithInstructor()); }); await wait(300); },
    'a rewind': async function (p) { await p.evaluate(function () { P.v._pushCheckpoint(); P.v.handleCommand({ action: 'rewind', steps: 1 }); }); await wait(300); },
    'the drop to 1x': async function (p) { await p.evaluate(function () { P.v.handleCommand({ action: 'set_speed', value: 1 }); P.v._broadcast(Object.assign(P.v._assembleWithInstructor(), { type: 'speed_snap', reason: 'Reactor trip', value: 1 })); }); await wait(300); },
    'another plant, the scenario over': async function (p) { await p.evaluate(function () { P.v.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_zero_power' }); }); await wait(500); },
    'Reset under the menu': async function (p) { await p.evaluate(function () { var r = document.querySelector('#resetBtn'); if (r) { r.click(); r.click(); } }); await wait(700); },
    'a window opened, the phone turned twice, the window closed': async function (p) { await p.evaluate(function () { document.querySelector('#settingsBtn, [data-open-settings]').click(); }); await p.setViewportSize({ width: 659, height: 393 }); await wait(500); await p.setViewportSize({ width: 393, height: 659 }); await wait(600); await p.keyboard.press('Escape'); await wait(200); await p.evaluate(function () { if (!document.getElementById('settingsOverlay').hidden) document.querySelector('#settingsOverlay .mp-close, #settingsClose, #settingsOverlay [aria-label*="lose"]').click(); }); await wait(200); }
  };
  for (var k of Object.keys(W)) {
    var p = await openC(b, z, inj); p.more = await p.evaluate(function () { return '(function(){P.say=' + P.say + ';P.right=' + P.right + ';P.play=' + P.play + '})()'; }); await p.evaluate(function () { P.go(10); P.view('menu'); }); await wait(150); var a = await p.evaluate(function () { return P.say(); }); if (!a.hold) bad.push([k, 'not covered', a]);
    await W[k](p); n++; var q = await p.evaluate(function () { var q = RD.BoardPhone.active() ? P.say() : { card: null, hold: RD.__dev.holds().indexOf('covered') >= 0, own: RD.BoardPhone.covered(), runs: P.run(), tablet: true }; q.right = q.tablet ? !q.hold && !q.own : P.right(q) && (q.card !== 'menu' || q.seen > 50 || q.hold); q.holds = RD.__dev.holds().join(); return q; }); if (!q.right) bad.push([k, q]);
    q = await p.evaluate(function () { if (RD.BoardPhone.active()) RD.BoardPhone.close(); var b = document.getElementById('playBtn'), L = [RD.__dev.holds().indexOf('covered') < 0]; if (!P.run()) b.click(); L.push(P.run()); b.click(); L.push(!P.run()); b.click(); L.push(P.run()); return L.join(); }); if (q !== 'true,true,true,true') bad.push([k, 'closed, then Play', q]); if (p.errs.length) bad.push([k, p.errs]); await p.context().close();
  } return { n: n, bad: bad };
}
/* the chart of a plant that stands still is drawn for its card, not left as it was: drawn once more it is the same */
async function chartStands(b, inj) {
  var p = await openC(b, [393, 659], inj), r = await p.evaluate(async function () { var w = function (n) { return new Promise(function (d) { setTimeout(d, n); }); }; P.go(10); while (P.v.simTime < 60) P.v.tick(); await w(300); document.getElementById('playBtn').click(); await w(300);
    var look = function () { return [].map.call(document.querySelectorAll('.strip-chart *'), function (e) { var q = e.getBoundingClientRect(); return e.children.length || !q.width ? '' : [e.textContent.trim(), Math.round(q.left), Math.round(q.top), Math.round(q.width), Math.round(q.height)].join(); }).filter(Boolean); }; RD.BoardPhone.open('chart'); await w(400); var a = look(); window.dispatchEvent(new Event('resize')); RD.PhoneView.hook().drawChart(); await w(400); var c = look(); return { run: P.run(), n: a.length, diff: a.filter(function (x) { return c.indexOf(x) < 0; }).concat(c.filter(function (x) { return a.indexOf(x) < 0; })).slice(0, 8) }; });
  await p.context().close(); return r;
}
async function partC(b, eng) {
  var r; for (var z of [[320, 568], [393, 659]]) { r = await typed(b, z); ck(eng + ' ' + z.join('x') + ', a number box with the keyboard, then Alarms, Speed, Chart, the menu: the plant stands only behind the menu, and Play works', !r.bad.length && r.frees && !r.errs.length, r); }
  r = await ways(b); ck(eng + ' 393x659, ' + r.n + ' things that happen under the menu: no hold without its card, and Play works after each', r.n === 11 && !r.bad.length, r.bad);
  r = await chartStands(b); ck(eng + ' 393x659, the chart opened on a standing plant is drawn for its card', !r.run && r.n > 8 && !r.diff.length, r);
  var OFF = [[SIGHT, WAS], [FREE, 'function uncover() { if (covered) close(); }'], [AGAIN, '']], names = function (o) { return o.bad.map(function (x) { return x[0]; }); };
  r = await typed(b, [393, 659], OFF); ck('INJECTED ' + eng + ', as it was: Alarms and Speed hold the plant, and Play does not free it', names(r).indexOf('alarms open, the keyboard gone') >= 0 && names(r).indexOf('speed open, the keyboard gone') >= 0 && !r.frees && names(r).indexOf('Play stops and starts it') >= 0, [names(r), r.frees]);
  r = await typed(b, [393, 659], [OFF[0], OFF[2]]); ck('INJECTED ' + eng + ', only the rule of the card taken out: noticed, and Play alone frees the plant', names(r).indexOf('alarms open, the keyboard gone') >= 0 && r.frees, [names(r), r.frees]);
  r = await typed(b, [393, 659], [OFF[0], OFF[1]]); ck('INJECTED ' + eng + ', the same with the second look: the hold ends with the keyboard', names(r).indexOf('alarms opened') >= 0 && names(r).indexOf('alarms open, the keyboard gone') < 0, names(r));
  r = await ways(b, [["cover(c && (v === null || v < 0.5));", 'if (v !== null) cover(c && v < 0.5);']]); ck('INJECTED ' + eng + ', a card opened under a window counts as no card: the plant runs behind the menu, noticed', r.bad.length === 1 && /^a window/.test(r.bad[0][0]), r.bad);
  r = await chartStands(b, [["if (p === 'chart' && h) { window.dispatchEvent(new Event('resize')); h.drawChart(); }", '']]); ck('INJECTED ' + eng + ', the chart is not drawn when its card opens: noticed', r.diff.length > 0, r);
}
(async function () {
  var pw = require('playwright'), only = process.argv[2]; for (var e of ['chromium', 'webkit']) { if (/^(chromium|webkit)$/.test(only) && only !== e) continue; var b; try { b = await pw[e].launch(e === 'chromium' ? { args: ['--mute-audio'] } : {}); } catch (x) { console.log('skip ' + e + ': not installed'); continue; } if (!PART || PART === 'a') await partA(b, e); if (!PART || PART === 'b') await partB(b, e); if (!PART || PART === 'c') await partC(b, e); await b.close(); }
  console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
