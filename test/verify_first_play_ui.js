/*
 * verify_first_play_ui.js: what a newcomer tripped over on the card board (play-test by touch, 390x664, 2026-12-26), on the phone and on the desktop (the default since 1.12). Everything opens at its top; after SCRAM the
 * next action is said first and no trip is counted down to; a walkthrough rings only the key its text asks for now, and says when pressure is still too high after OFF; the words count to the alarm the reading moves toward;
 * Load on its way says so. Each check also runs with its defect put back (INJECTED). Run: node test/verify_first_play_ui.js [webkit|chromium]
 */
'use strict';
var path = require('path'), URL0 = 'file://' + path.join(process.env.TREE || path.join(__dirname, '..'), 'ui', 'shell.html') + '?engine=pwr2&board=new&init=hot_full_power&dev=1', pass = 0, fail = 0;
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + (d != null ? '   (' + JSON.stringify(d).slice(0, 420) + ')' : '')); }
function boot() {
  document.querySelectorAll('.mission-overlay').forEach(function (o) { o.hidden = true; }); var v = RD.__dev.service(); v.attentionStops = false; v.stop(); window.V = v; window.WAIT = function (ms) { return new Promise(function (d) { setTimeout(d, ms); }); };
  window.SHOW = function () { v._broadcast(v._assembleWithInstructor()); return new Promise(function (d) { requestAnimationFrame(function () { requestAnimationFrame(d); }); }); };   // the board paints with the next frame
  window.RUN = function (s) { var e = v.simTime + s, n = 0; while (v.simTime < e && n++ < 40000) v.advanceCycles(1); return SHOW(); };
  window.ON = function (e) { if (!e || !e.getClientRects().length) return false; var r = e.getBoundingClientRect(), h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return r.width > 0 && r.bottom <= innerHeight + 1 && r.top >= -1 && !!h && (e.contains(h) || h.contains(e)); };
  window.KEY = function (i) { return document.querySelector('.cc-panel [data-item="' + i + '"] button, .cc-store [data-item="' + i + '"] button'); }; window.LIT = function () { return [].map.call(document.querySelectorAll('.ckl-step-glow:not(.ckl-step-done)'), function (e) { return e.getAttribute('data-ckl-hl'); }).filter(Boolean); };
  /* the defect of "opens where it was left": nobody can write a 0 into scrollTop */
  window.STICK = function (yes) { var d = window.DESC = window.DESC || Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTop'); Object.defineProperty(Element.prototype, 'scrollTop', yes ? { configurable: true, get: d.get, set: function (x) { if (x) d.set.call(this, x); } } : d); };
  return RUN(2);
}
async function walk(id) { for (var q of ['#manualBtn', '#manualNav [data-msec="procedures"]', '#manualContent [data-checklist="' + id + '"]']) { for (var t = 0; t < 60 && !document.querySelector(q); t++) await WAIT(50); document.querySelector(q).click(); } await WAIT(500); V.stop(); await SHOW(); }
/* 1 */
async function tabs() {
  var s = document.querySelector('.cc-panel .cc-slot'), o = [], K = document.querySelector('.cc-tab[data-tab="primary"]') ? ['reactor', 'primary', 'secondary', 'emergency'] : Object.keys(RD.BoardCol.TABS); /* the phone's tabs, or the four of the desktop's panel */ s.style.maxHeight = '150px'; s.style.overflow = 'auto';   // on the desktop everything fits today: a slot that must scroll
  for (var k of K) { document.querySelector('.cc-tab[data-tab="' + k + '"]').click(); await WAIT(30); o.push(s.scrollTop); s.scrollTop = 90; await WAIT(30); if (s.scrollTop < 20) o.push('did not scroll'); } s.style.maxHeight = s.style.overflow = ''; RD.BoardCards.show(null); return o;
}
async function menu() {
  document.querySelector('#mainMenuBtn').click(); await WAIT(60); var o = [], all = function () { return [].filter.call(document.querySelectorAll('#missionOverlay *'), function (e) { return e.id !== 'mpModes' && !e.closest('#mpModes') && e.scrollHeight > e.clientHeight + 30 && /auto|scroll/.test(getComputedStyle(e).overflowY); }); };
  var M = [].map.call(document.querySelectorAll('[data-mmode]'), function (e) { return e.getAttribute('data-mmode'); }), i; for (i = 0; i < 2 * M.length; i++) { var m = M[i * (M.length > 2 ? M.length - 1 : 1) % M.length]; var b = document.querySelector('[data-mmode="' + m + '"]'); if (!b) continue; b.click(); await WAIT(60); o.push(all().reduce(function (a, e) { return a + e.scrollTop; }, 0)); all().forEach(function (e) { e.scrollTop = 200; }); await WAIT(40); }
  document.getElementById('missionOverlay').hidden = true; V.stop(); return o;
}
async function card(step) {
  var P = RD.BoardPhone, b = document.querySelector('.instr-body'), o = []; P.close(); P.open('instructor'); await WAIT(60); o.push(b.scrollTop); b.scrollTop = 70; await WAIT(40); o.push(b.scrollTop > 20 ? 'scrolled' : 'did not scroll');
  if (step) { V.instructor.checklist.idx++; await WAIT(800); await SHOW(); await WAIT(60); await SHOW(); o.push(b.scrollTop); V.instructor.checklist.idx--; await SHOW(); b.scrollTop = 70; }
  P.close(); P.open('instructor'); await WAIT(60); o.push(b.scrollTop); P.close(); return o;
}
var tops = function (o) { return o.length > 1 && o.every(function (x) { return x === 0 || x === 'scrolled'; }) && o.indexOf(0) >= 0; };
/* 2 */
async function scram() {
  V.handleCommand({ action: 'scram' }); var seen = {}, i; for (i = 0; i < 24; i++) { await RUN(i < 10 ? 3 : 20); [].forEach.call(document.querySelectorAll('.bg-gauge .bg-word'), function (w) { if (/to trip|trip in|trip soon/.test(w.textContent)) seen[w.textContent] = 1; }); }
  var P = RD.BoardPhone, ph = P.active(); if (ph) { P.open('instructor'); await WAIT(60); } else { var t = document.querySelector('[data-tab="instructor"]'); if (t) t.click(); await WAIT(60); }
  var c = document.querySelector('#instrCurrent .coach'), n = c && c.querySelector('.coach-next'), r = c && c.querySelector('[data-coach-retry]'), o = { trip: Object.keys(seen), next: n && n.textContent, seen: ON(n) && ON(r), first: !!n && n.previousElementSibling === c.querySelector('.coach-head') && r.parentNode.previousElementSibling === n, line: ph ? document.querySelector('.bp-line').textContent : 'desktop' }; if (ph) P.close(); return o;
}
/* 3 */
async function early() {
  var o = {}, T = function () { var l = document.querySelector('.bp-line'); return l ? l.textContent : ((document.querySelector('.ckl-do-now') || {}).textContent || '').replace(/\u00a0/g, ' '); }, psi = function () { return Math.round(V._assembleWithInstructor().instruments.primary_pressure * 145.038); };
  V.instructor.checklist.idx = 1; V.handleCommand({ action: 'set_heater', power_pct: 0 }); V.handleCommand({ action: 'set_spray', pct: 0 }); await RUN(1); o.a = LIT(); KEY('imro900yzeq').click(); await RUN(12); o.b = [psi(), LIT(), T()]; KEY('imro901sddd').click(); await RUN(6); await WAIT(30); await SHOW(); o.c = [psi(), LIT(), T()];
  KEY('imro900yzeq').click(); var n = 0; while (psi() > 2199 && n++ < 60) await RUN(1); await RUN(1); o.d = [psi(), LIT(), T()]; return o;
}
var okEarly = function (o) { var M = 'Pressurizer Spray — Manual', F = 'Pressurizer Spray — Off'; return o.a.join() === M && o.b[0] > 2203 && o.b[1].indexOf(F) < 0 && /2200 psi or lower/.test(o.b[2]) && o.c[0] > 2206 && o.c[1].join() === M && /is above 2205 psi/.test(o.c[2]) && /MANUAL/.test(o.c[2]) && o.d[0] <= 2200 && o.d[1].join() === F; };
/* 4 */
async function falling() {
  V.handleCommand({ action: 'set_pressure_setpoint', mpa: 15.03 }); var id = 'ims2immsvn6', o = [], g = RD.BoardGauges.made[id], i, last = null, turns = 0, bad = 0; g.reset(); RD.BoardGauges.tune({ now: function () { return V.simTime; } });   // the player's clock goes with the plant's: 1x
  for (i = 0; i < 40; i++) { await RUN(2); var s = g.state(), w = document.querySelector('.bg-gauge[aria-label^="Primary pressure"] .bg-word').textContent, m = /^(\d+) to (low|high)/.exec(w); if (m && s.zone === 'ok') { /* the side is the word's own, and its number must be that side's distance: read from the number alone, 75 at 2225 psi is both sides (one sample there made three turns) */ var side = Math.abs((m[2] === 'low' ? s.value - s.frame.al : s.frame.ah - s.value) - m[1]) < 1.6 ? m[2] : '?'; if (side === '?') bad++; if (last && side !== last) turns++; last = side; o.push([Math.round(s.value), +m[1], side]); } }
  RD.BoardGauges.tune({ now: function () { return performance.now() / 1000; } }); return { ok: o.length > 3 && !bad && turns <= 1 && o[o.length - 1][2] === 'low', turns: turns, o: o.slice(-4), n: o.length };
}
function aims() { var A = RD.BoardGauges.aim, o = { al: 2149, ah: 2300, lo: 1700, hi: 2500 }, r = [A(o, 2210, -1, 0), A(o, 2210, 1, 0), A(o, 2210, 0, 0), A(o, 2228, 0, -1), A(o, 2228, 0, 1), A(o, 2290, 0, -1), A({ al: null, ah: 9, lo: 0, hi: 10 }, 5, -1, 0), A({ al: 1, ah: null, lo: 0, hi: 10 }, 5, 1, 0)]; return r.join() === '-1,1,-1,-1,1,1,1,-1' ? '' : r.join(); }
/* 5 */
async function load() {
  var T = function () { return [].filter.call(document.querySelectorAll('.cc-panel .cc-going, #ctlCol [data-rd="=way"]'), function (e) { return e.textContent && ON(e); }).map(function (e) { var r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); var x = g.getBoundingClientRect(), row = e.closest('.cc-row, .pp-box, .pp-bx') || e.parentNode.parentNode, hit = [].filter.call(row.querySelectorAll('.cc-title, .cc-copy, .bd-box-title, input, button, .bd-num-frame'), function (q) { var s = q.getBoundingClientRect(), z = document.createRange(); z.selectNodeContents(q); if (/title|copy/.test(q.getAttribute('class'))) s = z.getBoundingClientRect(); return q !== e && s.width && Math.min(s.right, x.right) - Math.max(s.left, x.left) > 1 && Math.min(s.bottom, x.bottom) - Math.max(s.top, x.top) > 2; }); return e.textContent + (x.width > r.width + 1 ? ' CUT ' + Math.round(x.width) + '>' + Math.round(r.width) : '') + (hit.length ? ' OVER ' + hit[0].className : ''); }); };
  var o = { rest: T() }, y = function () { return Math.round(document.querySelector('.cc-panel [data-item="imro8rmka2y"], #ctlCol [data-item="imro8rmka2y"]').getBoundingClientRect().top); }, y0 = y(); V.handleCommand({ action: 'set_load_target', mwe: 96 }); await RUN(2); o.go = T(); o.still = y() === y0; await RUN(20); o.mid = T(); await RUN(130); o.end = T(); V.handleCommand({ action: 'set_load_target', mwe: 100 }); await RUN(150); o.ok = !o.rest.length && o.go.length === 1 && (innerWidth < 1000 ? /^now (99|100|101), 2 MW\/min$/.test(o.go[0]) && /^now 9[789], 2 MW\/min$/.test(o.mid[0]) : /^\u22122\/min$/.test(o.go[0]) && o.mid[0] === o.go[0]) && !o.end.length && o.still; return o;
}
/* 7 the rod stop's note, over every tab, on no key, box, gauge, reading or line of the step; held by a pointer that is really down */
async function stopNote(off) {
  var B = RD.BoardCards, keep = B.note, o = { n: 0, bad: [] }; if (off) B.note = null; var paint = function (why) { var n = V._assembleWithInstructor(); n.control_state.rod_groups.forEach(function (g) { if (g.id === 'control_rods') g.withdraw_block = why; }); RD.PwrBoard.render(n); B.tick(n); };
  for (var k of [null].concat([].map.call(document.querySelectorAll('.cc-tab'), function (e) { return e.getAttribute('data-tab'); }))) {
    B.show(k); await WAIT(30); KEY('imrpk6qzjq8').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 1, isPrimary: true, button: 0, buttons: 1 })); await WAIT(260);   // the phone takes a press after a moment
    for (var why of ['pr_high_flux', 'ir_high_flux', 'delta_t']) {
      paint(why); await WAIT(20); var n = document.getElementById('bdRodStop'), r = n && !n.hidden && n.getBoundingClientRect(); if (!r) { o.bad.push(k + ': no note'); continue; } o.n++; o.at = [r.left, r.top, r.right, r.bottom].map(Math.round).join();
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) o.bad.push(k + ': off the page');
      [].forEach.call(document.querySelectorAll('.app button, .app input, .bd-num-frame, .bg-gauge, .bp-line, .cc-panel .cc-row, .cc-tag'), function (e) { var c = e.getBoundingClientRect(); if (e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && c.left < r.right && c.right > r.left && c.top < r.bottom && c.bottom > r.top) o.bad.push(k + ': ' + e.textContent.trim().slice(0, 12)); });
    }
    if (RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld(); paint(null);
  }
  B.note = keep; B.show(null); o.bad = o.bad.filter(function (x, i) { return o.bad.indexOf(x) === i; }); return o;
}
/* 6 */
function trend() { var g = RD.BoardGauges.made.ims2immsvn6; return g.state().parts; }
(async function () {
  var eng = process.argv[2] === 'chromium' ? 'chromium' : 'webkit', PW = require('playwright'), err = [], r;
  if (!process.argv[2] && !require('fs').existsSync(PW.webkit.executablePath())) { eng = 'chromium'; console.log('no WebKit on this machine: run in Chromium'); }   // GitHub installs Chromium alone
  var b = await PW[eng].launch({ headless: true, args: eng === 'chromium' ? ['--mute-audio'] : [] });
  var open = async function (w, h, id) { var c = await b.newContext(w < 1000 ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } : { viewport: { width: w, height: h } }), p = await c.newPage(); p.on('pageerror', function (e) { err.push(e.message); }); await p.goto(URL0); await p.waitForFunction('window.RD && RD.BoardCards && document.querySelector(".cc-slot")'); await p.waitForTimeout(600); await p.evaluate(boot); if (id) await p.evaluate(walk, id); return p; };
  for (var z of [[390, 664], [1366, 768], [1600, 1000]]) {
    var at = z.join('x') + ': ', ph = z[0] < 1000, p = await open(z[0], z[1]);
    r = await p.evaluate(tabs); ck(at + 'every tab opens at its top', tops(r), r); r = await p.evaluate(menu); ck(at + 'every page of the Main Menu opens at its top', tops(r), r);
    if (z[0] !== 1600) { await p.evaluate('STICK(true)'); r = await p.evaluate(tabs); ck('INJECTED ' + at + 'a tab that opens where the last one was left: noticed', !tops(r), r); if (ph) { r = await p.evaluate(menu); ck('INJECTED ' + at + 'a menu page the same: noticed', !tops(r), r); } await p.evaluate('STICK(false)'); }
    if (ph) { r = await p.evaluate(async function () { var s = document.querySelector('.cc-panel .cc-slot'), o = []; document.querySelector('.cc-tab[data-tab="primary"]').click(); await WAIT(30); s.scrollTop = 70; RD.BoardPhone.open('chart'); await WAIT(80); RD.BoardPhone.close(); await WAIT(80); o.push(s.scrollTop); RD.BoardPhone.open('chart'); RD.BoardPhone.open('instructor'); await WAIT(80); RD.BoardPhone.close(); await WAIT(80); o.push(s.scrollTop); s.scrollTop = 0; await WAIT(30); o.push(s.scrollTop); RD.BoardCards.show(null); return o; }); ck(at + 'a card closed again leaves the tab where it was, also after a second card', r.join() === '70,70,0', r); }
    r = await p.evaluate(load); ck(at + 'Load says that it is on its way and how fast, beside its box, only while it moves', r.ok, r);
    if (ph) { await p.addStyleTag({ content: '.cc-going{display:none!important}' }); r = await p.evaluate(load); ck('INJECTED no word beside Load: noticed', !r.ok); }
    if (ph) {   /* the words of the phone; the forecast of the desktop: verify_gauges_ui.js */ r = await p.evaluate(falling); ck(at + 'pressure falling toward a lower setting: the words count to the low alarm, and stays with it', r.ok, r); }
    r = await p.evaluate(aims); ck(at + 'the side counted to: with the rate, else the nearer, with play', !r, r);
    if (ph) { r = await p.evaluate(function () { var A = RD.BoardGauges, o = { al: 2149, ah: 2300, tl: 1775, th: 2385, loTrip: true, lo: 1700, hi: 2500 }, f = A.fam('ims2immsvn6', false), z = { c: 'ok', q: 1 }, a = { c: 'alarm', q: -1 }; return [A.word('ims2immsvn6', o, z, 2210, f, true, false, -1), A.word('ims2immsvn6', o, z, 2210, f, true), A.word('ims2immsvn6', o, a, 2128, f, true), A.word('ims2immsvn6', Object.assign({ off: true }, o), a, 2128, f, true)]; }); ck('the words: "61 to low" on the way down (INJECTED without the side: "90 to high"); after a trip LOW (INJECTED before it: "353 to trip")', r.join() === '61 to low,90 to high,353 to trip,LOW', r); }
    if (ph) { r = await p.evaluate(trend); await p.setViewportSize({ width: 664, height: 390 }); await p.waitForTimeout(700); await p.evaluate('SHOW()'); var r2 = await p.evaluate(trend); ck('turning the phone keeps the trend lines', r > 20 && r2 >= r, [r, r2]); await p.setViewportSize({ width: 390, height: 664 }); await p.waitForTimeout(700); }
    r = await p.evaluate(scram); ck(at + 'after SCRAM: no gauge counts to a trip', !r.trip.length, r.trip); ck(at + 'after SCRAM: what to do now is the first line of the report, Retry under it, both in sight', r.seen && r.first && /do not have to do anything/.test(r.next) && (!ph || /do not have to do anything/.test(r.line)), r);
    if (ph) { r = await p.evaluate(async function () { var B = RD.InstructorLayer.prototype, o = B._coachBlock; B._coachBlock = function () { var c = o.apply(this, arguments); if (c) c.next = null; return c; }; await SHOW(); await WAIT(50); var n = !!document.querySelector('.coach-next'), l = document.querySelector('.bp-line').textContent; B._coachBlock = o; return [n, l]; }); ck('INJECTED a report without the next action: noticed', !r[0] && !/do not have/.test(r[1]), r); }
    await p.close();
    if (z[0] === 1600) continue; p = await open(z[0], z[1], 'pwr_pressure_control'); if (ph) { r = await p.evaluate(card, true); ck(at + 'the Instructor card and each new step open at the top', tops(r), r); await p.evaluate('STICK(true)'); r = await p.evaluate(card, false); ck('INJECTED a card that opens where it was left: noticed', !tops(r), r); await p.evaluate('STICK(false)'); }
    if (ph) { r = await p.evaluate(async function () { V.instructor.checklist.idx = 1; await SHOW(); document.querySelector('.cc-tab[data-tab="reactor"]').click(); await WAIT(900); await SHOW(); document.querySelector('.cc-tab[data-tab="primary"]').click(); await WAIT(900); await SHOW(); await WAIT(60); var a = ON(KEY('imro900yzeq')); RD.BoardPhone.open('chart'); await WAIT(80); var t = document.querySelector('.cc-tab[data-tab="primary"]').classList.contains('cc-want'); RD.BoardPhone.close(); await WAIT(800); await SHOW(); return [a, t, ON(KEY('imro900yzeq'))]; }); ck(at + 'the key a step asks for comes into sight when its tab opens, also after a card, and under the chart its tab is ringed', r.join() === 'true,true,true', r);
      r = await p.evaluate(async function () { RD.BoardPhone.open('instructor'); await WAIT(80); var h = [].map.call(document.querySelectorAll('#cklRun .wt-rewind, #cklRun .wt-continue'), function (e) { return Math.round(e.getBoundingClientRect().height); }); RD.BoardPhone.close(); return h; }); ck(at + 'Rewind and Continue in the card are 40 px high', r.length > 0 && r.every(function (x) { return x >= 40; }), r); }
    r = await p.evaluate(early); ck(at + 'Pressure Control 2: OFF is ringed at 2200 psi, not before; pressed early the line says so and MANUAL is ringed', okEarly(r), r); await p.close();
    if (ph) { p = await open(z[0], z[1], 'pwr_pressure_control'); r = await p.evaluate(function () { var s = V.instructor.checklist.proc.steps[1], n = 0, d = function (s) { s.accs.forEach(function (a) { if (a.hl_when) { delete a.hl_when; n++; } }); s.do = s.do.filter(function (q) { return !q.fix; }); s.do.forEach(function (q) { delete q.hl; delete q.hl_when; }); }; d(s); Object.keys(RD).forEach(function (k) { var L = RD[k]; if (L && typeof L === 'object') Object.keys(L).forEach(function (e) { (Array.isArray(L[e]) ? L[e] : []).forEach(function (q) { if (q && q.id === 'pwr_pressure_control' && q.steps[1] !== s) d(q.steps[1]); }); }); }); return n; }); r = [r, await p.evaluate(early)]; ck('INJECTED OFF ringed from the start and nothing said: noticed', r[0] > 0 && !okEarly(r[1]), r); await p.close(); }
  }
  for (z of [[1280, 720], [1863, 998], [2391, 1293], [360, 740], [390, 664], [390, 844]]) {
    p = await open(z[0], z[1]); at = z.join('x') + ': '; r = await p.evaluate(stopNote); ck(at + 'the rod stop note is clear of SCRAM and of every key, box, gauge and reading, over every tab', r.n === (z[0] < 1000 ? 24 : 15) /* three reasons over each tab and none */ && !r.bad.length, r);
    if (z[0] === 2391 || z[0] === 1280) { await p.close(); continue; }   /* there the old place is free of everything: nothing to notice. 1280 since 2026-12-30: the wider control panel (LEAST in ui/board_col.js) moved it 24 px off the clock's keys */
    r = await p.evaluate(stopNote, true); ck('INJECTED ' + at + 'the note above WITHDRAW as on the older board: noticed', r.bad.length > 0 && (z[0] < 1000 || /SCRAM|1×/.test(r.bad.join()) /* on the panel of 2026-12-27 it reaches the clock's keys */), r); await p.close();
  }
  ck('no page errors', !err.length, err); await b.close(); console.log(pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();
