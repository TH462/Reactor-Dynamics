/* verify_instructor_ui.js — the Instructor's rules on the page (flag `instructor_rules`), real clicks at 1366x768 and 1600x1000.
 * Heatup step 1: heaters pressed to AUTO too early -> message, light, pause, repair; the same again -> Leave it; tab hidden -> one notice;
 * save and load keep the message; the flag off -> nothing. Then, at 1366x768 only: BORON 900 (a wrong number, typed), RATE 10 in raise power (a message that
 * does not pause), LOAD 50 in lower power step 2, the accumulator valve opened too early (its own Back to step button), a control rod pulled and the card's
 * Rewind step, a page reload and the Main Menu's Continue, the clock's drop to 1x and a speed raised again, heatup steps 1 to 6 done right, and the note
 * sentences the rules replace. NOT COVERED: a phone, the other rules' words, the walkthroughs past those steps.
 * IU_BREAK=<name> breaks one thing on purpose (BREAKS below); the run must then be red, and always exits 1.
 * RD_WIDE_FONT=1 NODE_OPTIONS="--require <repo>/test/wide_font.js" draws it in GitHub's font widths. IR_SHOTS=<dir> writes pictures.
 * Run: node test/verify_instructor_ui.js */
'use strict';
var TAB = require('./card_tabs.js'), path = require('path'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1';
var BREAKS = {
  no_save: 'RD.InstructorLayer.prototype.loadState = (function (f) { return function (d) { if (d && d.checklist) d.checklist.rules = null; if (d && d.instructor && d.instructor.checklist) d.instructor.checklist.rules = null; return f.apply(this, arguments); }; })(RD.InstructorLayer.prototype.loadState);',
  keeps_after_rewind: 'RD.InstructorLayer.prototype.loadState = (function (f) { return function () { var o = this.checklist && this.checklist.rules; var r = f.apply(this, arguments); if (this.checklist && o) { this.checklist.rules = o; o.state.t = -1e9; Object.keys(o.state.rules).forEach(function (k) { if (o.state.rules[k].on) o.state.rules[k].since = 0; }); RD.InstructorRules = Object.assign({}, RD.InstructorRules, { step: function (a, st, s, c) { return { state: Object.assign({}, st, { t: c.t }), message: o.kept }; } }); } return r; }; })(RD.InstructorLayer.prototype.loadState); RD.InstructorRules.step = (function (g) { return function () { var x = g.apply(this, arguments); if (x.message) { var c = RD.__dev.service().instructor.checklist; if (c && c.rules) c.rules.kept = x.message; } return x; }; })(RD.InstructorRules.step);',
  no_drop: 'RD.InstructorLayer.prototype.consumeWatchDrop = function () { this._watchDrop = null; return null; };',
  drops_again: 'RD.InstructorLayer.prototype.consumeWatchDrop = function () { this._watchDrop = null; return this._rulePaused() ? { id: "x", detail: "x" } : null; };',
  nags: 'RD.INSTRUCTOR_RULES.filter(function (r) { return r.id === "heatup.heaters_early"; })[0].when[1].r = "HEATER_ON";',
  notes_shown: 'RD.INSTRUCTOR_NOTES = {};',
  notes_all_gone: 'Object.keys(RD.INSTRUCTOR_NOTES).forEach(function (k) { RD.INSTRUCTOR_NOTES[k] = [""]; });',
  always_pauses: 'RD.INSTRUCTOR_RULES.forEach(function (r) { r.pause = true; });',
  never_pauses: 'RD.INSTRUCTOR_RULES.forEach(function (r) { r.pause = false; });',
  no_light: 'RD.INSTRUCTOR_RULES.forEach(function (r) { r.next.forEach(function (n) { n.hl = []; }); });',
  boron_deaf: 'RD.INSTRUCTOR_RULES.forEach(function (r) { if (r.id === "heatup.boron_low") r.when[0].v = 1; });',
  rate_deaf: 'RD.INSTRUCTOR_RULES.forEach(function (r) { if (r.id === "raise.rate_too_fast") r.when[0].v = 99; });',
  load_deaf: 'RD.INSTRUCTOR_RULES.forEach(function (r) { if (r.id === "lower.load_too_low") r.when[0].v = 1; });',
  trip_hides: 'RD.InstructorLayer.prototype._watchNotice = (function (f) { return function () { return this.checklist && this.checklist.scramSeen ? null : f.call(this); }; })(RD.InstructorLayer.prototype._watchNotice);',
  leave_deaf: 'RD.InstructorLayer.prototype._ruleLeave = function () {};',
  no_ok: 'RD.InstructorLayer.prototype._ruleNotice = (function (f) { return function (c) { var n = f.call(this, c); return n && n.state === "fixed" ? null : n; }; })(RD.InstructorLayer.prototype._ruleNotice);',
  flag_deaf: 'RD.InstructorLayer.prototype.setRules = function () {}; RD.InstructorLayer.prototype.rulesOn = true;',
  tick_anyway: 'RD.InstructorLayer.prototype.checklistCheck = (function (f) { return function (i) { var g = this._rulePaused; this._rulePaused = function () { return false; }; f.call(this, i); this._rulePaused = g; }; })(RD.InstructorLayer.prototype.checklistCheck);',
  no_toast: 'setInterval(function () { var t = document.getElementById("coachToast"); if (t) t.remove(); }, 5);',
  told_twice: 'RD.InstructorLayer.prototype.consumeWatchDrop = function () { var r = this._watchDrop; this._watchDrop = null; if (r) delete r.rule; return r; };',
  tanks_deaf: 'RD.INSTRUCTOR_RULES.forEach(function (r) { if (r.id === "heatup.tanks_emptying") r.steps = [99, 99]; });'
}, BREAK = process.env.IU_BREAK;
if (BREAK && !BREAKS[BREAK]) { console.log('no such break: ' + BREAK); process.exit(1); }
var pass = 0, fail = 0;
function ck(n, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok || note == null ? '' : '   (' + JSON.stringify(note) + ')')); }
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var vp of [{ width: 1366, height: 768 }].concat(BREAK ? [] : [{ width: 1600, height: 1000 }])) {
    var p = await b.newPage({ viewport: vp }), T = vp.width + ': ', errs = [];
    p.on('pageerror', function (e) { errs.push(String(e)); });
    var shot = function (n) { return process.env.IR_SHOTS ? p.screenshot({ path: path.join(process.env.IR_SHOTS, vp.width + '_' + n + '.png') }) : null; };
    /* n plant-seconds by hand on a stopped timer: the cadence is plant time, so the wall clock must not matter */
    var run = function (n) { return p.evaluate(function (n) { var s = RD.__dev.service(); s.stop(); s.running = true; var t = s.simTime; while (s.simTime - t < n) s.tick(); s.running = false; }, n); };
    var look = function () { return p.evaluate(function () {
      var q = function (x) { return document.querySelector(x); }, m = q('#instrCurrent .ins-msg'), s = RD.__dev.service(), c = q('.wt-continue'), t = q('#coachToast');
      return { msg: m && m.innerText, leave: !!q('[data-ins-leave]'), hold: q('.ins-hold') && q('.ins-hold').innerText, card: !!(c && c.offsetWidth), cont: !!(c && !c.disabled), idx: s.instructor.checklist && s.instructor.checklist.idx,
        lit: Array.from(document.querySelectorAll('.ckl-step-glow')).map(function (e) { var i = e.closest('[data-item]') || e.querySelector('[data-item]'); return i && i.getAttribute('data-item'); }), speed: s.timeAcceleration, toast: !!(t && t.classList.contains('show')) && t.innerText }; }); };
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn'); if (BREAK) await p.evaluate(function (x) { (0, eval)(x); }, BREAKS[BREAK]);
    await p.evaluate(function () { var o = document.getElementById('missionOverlay'); if (o) o.hidden = true; var s = RD.__dev.service();
      s.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'cold_shutdown' }); s.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_heatup' }); });
    if (!await p.evaluate(function () { var o = document.getElementById('manualOverlay'); return !!o && !o.hidden; })) await p.click('#manualBtn');
    await p.click('#manualNav [data-msec="procedures"]');
    await p.waitForSelector('#manualContent [data-checklist="pwr_heatup"]', { timeout: 15000, state: 'attached' });
    await p.evaluate(function () { document.querySelector('#manualContent [data-checklist="pwr_heatup"]').click(); });
    await p.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 });
    await run(30); await p.waitForTimeout(300);
    var v = await look();
    ck(T + 'a player who has done nothing wrong hears nothing', !v.msg && !v.hold, v);
    var press = function (id) { return TAB.press(p, id); }, AUTO = 'imro969lnex', OFF = 'imro96h8lip';
    await press(AUTO); var via = await p.evaluate(function () { return RD.__dev.service().assembleSnapshot().control_state.heater_auto; });
    ck(T + 'the heater button took a real click', !!via, via);
    await run(20); await p.waitForTimeout(300); v = await look(); await shot('1_paused');
    ck(T + 'the message says what, why and the one thing to do', /too early/.test(v.msg || '') && /press OFF under Heaters/.test(v.msg || ''), v);
    ck(T + 'one control is lit, and it is HEATER OFF', v.lit.length === 1 && v.lit[0] === OFF, v.lit);
    ck(T + 'the card says it is paused and Continue is dark', v.card && /paused/i.test(v.hold || '') && !v.cont, v);
    var pz = await p.evaluate(function () { return (document.body.innerText.match(/step[^.]{0,12}(?:is )?paused/gi) || []); });
    ck(T + 'the page says once that the step is paused, and that the plant keeps running', pz.length === 1 && /plant keeps running/.test(v.hold || ''), [pz, v.hold]);
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'checklist_check' }); }); await run(1);
    ck(T + 'a paused step cannot be checked off', (await look()).idx === 0);
    await p.evaluate(function () { window.__sv = JSON.parse(JSON.stringify(RD.__dev.service().saveState())); });
    await p.click('[data-ins-leave]', { timeout: 5000 }).catch(function () {}); await run(60); await p.waitForTimeout(300); v = await look(); await shot('2_left');
    ck(T + 'Leave it: message gone, step free, still quiet a minute later', !v.msg && !v.hold, v);
    await p.evaluate(function () { RD.__dev.service().loadState(window.__sv); }); await run(2); await p.waitForTimeout(300); v = await look();
    ck(T + 'a loaded save brings the message back', /too early/.test(v.msg || ''), v);
    await press(OFF); await run(8); await p.waitForTimeout(300); v = await look(); await shot('3_resolved');
    ck(T + 'repaired: one line, and the step goes on', /Back in order/.test(v.msg || '') && !v.hold, v);
    ck(T + 'nothing stays lit from the repaired message', (await look()).lit.indexOf(OFF) < 0);
    await p.evaluate(function () { var t = Array.from(document.querySelectorAll('#tabbar [data-tab]')).filter(function (x) { return x.dataset.tab !== 'instructor'; })[0]; t.click(); RD.__dev.service().handleCommand({ action: 'set_heater', auto: true }); });
    await run(20); await p.waitForTimeout(400); v = await look(); await shot('4_tab_hidden');
    ck(T + 'tab hidden: one small notice', /too early/.test(v.toast || ''), v);
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'set_instructor_rules', on: false }); }); await run(2); await p.waitForTimeout(300);
    ck(T + 'flag off: nothing', !(await look()).msg);
    ck(T + 'no page error', !errs.length, errs);
    await p.close();
  }
  /* ---- the rest: each on a page of its own, started as a player starts it, from the walkthrough's card ---- */
  var ctx, pg, errs2 = [];
  var ev = function (f, a) { return pg.evaluate(f, a); }, wait = function (ms) { return pg.waitForTimeout(ms); };
  var ride = async function (n) { await ev(function (n) { var s = RD.__dev.service(); s.stop(); s.running = true; var t = s.simTime, k = 0; while (s.simTime - t < n && k++ < 20000) s.tick(); s.running = false; }, n); await wait(300); };
  var see = function () { return ev(function () {
    var q = function (x) { return document.querySelector(x); }, vis = function (e) { return !!(e && e.offsetWidth); }, m = q('#instrCurrent .ins-msg'), s = RD.__dev.service(), k = s.instructor.checklist, c = q('.wt-continue'), a = q('.ckl-step.ckl-active');
    return { msg: vis(m) ? m.innerText : null, hold: !!q('.ins-hold'), step: k && k.idx + 1, speed: s.timeAcceleration, back: vis(q('[data-wd-back]')) ? q('[data-wd-back]').innerText : null, cont: !!(c && !c.disabled),
      lit: Array.from(document.querySelectorAll('.ckl-step-glow')).map(function (e) { var i = e.closest('[data-item]') || e.querySelector('[data-item]'); return i && i.getAttribute('data-item'); }), card: a && a.innerText }; }); };
  var touch = false;   // the next page `begin` opens is a touch screen
  var patch = null;   // a piece of ui/app.js taken out of the page `begin` opens
  var board = '';   // '&board=classic': the next page has the classic board
  var begin = async function (leg, step, off, noFlags) {
    if (ctx) await ctx.close();
    ctx = await b.newContext({ viewport: { width: 1366, height: 768 }, hasTouch: touch }); pg = await ctx.newPage(); pg.on('pageerror', function (e) { errs2.push(String(e)); });
    if (noFlags) await pg.route('**/site/flags.js*', function (r) { r.abort(); });
    if (patch) await pg.route('**/ui/app.js*', function (r) { var t = require('fs').readFileSync(path.join(__dirname, '..', 'ui', 'app.js'), 'utf8'); if (t.indexOf(patch) < 0) throw new Error('patch text not found'); r.fulfill({ contentType: 'text/javascript', body: t.split(patch).join('') }); });
    await pg.goto(URL + board); await pg.waitForSelector('#mainMenuBtn');
    if (off) { await ev(function () { RD.Flags.setOverride('instructor_rules', false); }); await pg.reload(); await pg.waitForSelector('#mainMenuBtn'); }   // the switch in Settings, kept by the browser
    if (BREAK) await ev(function (x) { (0, eval)(x); }, BREAKS[BREAK]);
    await ev(function (leg) { document.getElementById('missionOverlay').hidden = true; var p = null; (function w(o) { if (!o || typeof o !== 'object') return; if (o.id === leg && o.steps) p = p || o; else Object.keys(o).forEach(function (k) { w(o[k]); }); })(RD.MANUAL_PROCEDURES);
      RD.__dev.service().handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: p.from }); }, leg);
    if (!await ev(function () { return !document.getElementById('manualOverlay').hidden; })) await pg.click('#manualBtn');
    await pg.click('#manualNav [data-msec="procedures"]'); await pg.waitForSelector('#manualContent [data-checklist="' + leg + '"]', { timeout: 15000, state: 'attached' });
    await ev(function (leg) { document.querySelector('#manualContent [data-checklist="' + leg + '"]').click(); }, leg);
    await pg.waitForSelector('.ckl-step.ckl-active', { timeout: 20000 }); await ride(3);
    if (step > 1) await to(step, off);
  };
  /* on to a later step without doing the earlier ones; the rules look away meanwhile */
  var to = async function (n, off) { await ev(function (a) { var n = a[0]; var s = RD.__dev.service(), k = 0; s.handleCommand({ action: 'set_instructor_rules', on: false }); while (s.instructor.checklist.idx + 1 < n && k++ < 40) { s.handleCommand({ action: 'checklist_check' }); s.running = true; s.tick(); s.tick(); s.running = false; }
    s.handleCommand({ action: 'set_instructor_rules', on: !a[1] }); }, [n, !!off]); await ride(2); };
  /* how often the page shows a sentence, and whether anything visible also speaks of the clock coming down */
  var told = function (re) { return ev(function (src) { var t = document.body.innerText; return { n: (t.match(new RegExp(src, 'g')) || []).length, where: Array.from(document.querySelectorAll('body *')).filter(function (e) { return e.offsetWidth && Array.from(e.childNodes).some(function (c) { return c.nodeType === 3 && new RegExp(src).test(c.nodeValue); }); }).map(function (e) { return (e.id || e.className) + ' in ' + ((e.closest('[id]') || {}).id); }), drop: (/Dropped to real time[^\n]*/.exec(t) || [])[0] || null }; }, re.source); };
  var type = function (id, v) { return TAB.type(pg, id, v); };
  var pic = function (n) { return process.env.IR_SHOTS ? pg.screenshot({ path: path.join(process.env.IR_SHOTS, n + '.png') }) : null; };
  var BORON = 'imrpq29jo7t', LOAD = 'imro8rmka2y', RATE = 'bdLoadRate', v2;

  await begin('pwr_heatup');
  await type(BORON, 900); await ride(10); v2 = await see(); await pic('5_boron');
  ck('BORON 900 typed: the message, the pause, one light on the BORON box', /boron target was lowered/.test(v2.msg || '') && /type 938/.test(v2.msg || '') && v2.hold && v2.lit.join() === BORON, v2);
  await type(BORON, 938); await ride(45); v2 = await see();
  ck('BORON 938 typed: back in order, the pause is over', !/lowered/.test(v2.msg || '') && !v2.hold, v2);

  await begin('pwr_raise_power', 3);
  await type(RATE, 10); await ride(10); v2 = await see(); await pic('6_rate');
  ck('RATE 10 typed: the message and one light on RATE, and the step is not paused', /Load rate is above 2/.test(v2.msg || '') && !v2.hold && !/paused/.test(v2.msg || '') && v2.lit.join() === RATE, v2);
  await type(RATE, 2); await ride(3); v2 = await see();
  ck('RATE 2 typed: back in order', /Back in order/.test(v2.msg || ''), v2);

  await begin('pwr_lower_power', 2);
  await type(LOAD, 50); await ride(10); v2 = await see(); await pic('7_load');
  ck('LOAD 50 typed in step 2: the message, the pause, one light on LOAD', v2.step === 2 && /Load is set below 75/.test(v2.msg || '') && v2.hold && v2.lit.join() === LOAD, v2);
  await type(LOAD, 75); await ride(3); v2 = await see();
  ck('LOAD 75 typed: back in order, the pause is over', /Back in order/.test(v2.msg || '') && !v2.hold, v2);

  /* a message with three actions: a line each */
  await begin('pwr_raise_power', 2);
  await ev(function () { ['ir_high', 'pr_low_setpoint'].forEach(function (x) { RD.__dev.service().handleCommand({ action: 'set_trip_block', trip_id: x, blocked: false }); }); }); await ride(10); v2 = await see(); await pic('7b_blocks');
  var ln = await ev(function () { return Array.from(document.querySelectorAll('#instrCurrent .ins-do p')).map(function (e) { return [Math.round(e.getBoundingClientRect().top), e.innerText.slice(0, 30)]; }); });
  ck('both blocks released in Raise Power step 2: the message, one action on each of three lines', /no longer blocked/.test(v2.msg || '') && ln.length === 3 && ln[0][0] < ln[1][0] && ln[1][0] < ln[2][0], [v2.msg, ln]);

  /* the trip notice stands over the step; on a phone the panel was scrolled past it (MEASURED 2026-12-25: 238 of 377 px down) */
  if (!BREAK) {
    var turbineTrip = function () { return ev(function () { RD.__dev.service().handleCommand({ action: 'inject_failure', failure_id: 'turbine_trip', severity: 1 }); }); };
    var bold = function () { return ev(function () { var e = document.querySelector('.ckl-trip'); if (!e) return null; var b = e.querySelectorAll('b'); return { n: b.length, bold: b[0] && b[0].innerText.replace(/\s+/g, ' '), heavy: b[0] && +getComputedStyle(b[0]).fontWeight >= 600, rest: +getComputedStyle(e).fontWeight, all: e.innerText.replace(/\s+/g, ' ') }; }); };
    var firstOnly = function (o, s) { return !!o && o.n === 1 && o.bold === s && o.heavy && o.rest <= 400 && o.all.indexOf(s + ' ') === 0 && o.all.length > s.length + 40; };
    await begin('pwr_lower_power', 2); await turbineTrip(); await ride(14); var b1a = await bold(); await pic('7d_trip');
    await ev(function () { RD.InstructorLayer.tripWhy = function () { return null; }; }); await ride(2); var b1b = await bold();
    ck('the trip notice: only its first sentence, the cause, is bold; the same with no known cause', firstOnly(b1a, 'The reactor tripped: Primary pressure rose to 2350 psi after the turbine tripped.') && firstOnly(b1b, 'The reactor has tripped.'), [b1a, b1b]);

    /* At this size the page itself opens with the panel below its fold: `seen` is about the panel, not the screen. `down`: how far the player has scrolled the panel; `hand`: their pointer moves in the panel as the notice comes up; `cut`: a line of the page taken out */
    /* CLASSIC BOARD (?board=classic), 2026-12-26: there a small window has the panel in the page, long enough to be scrolled past the notice; the phone board opens it in a sheet from the top */
    var noticeAt = async function (cut, down, hand, finger) {
      touch = !!finger;
      patch = cut; board = '&board=classic'; await begin('pwr_lower_power', 1); board = ''; patch = null; touch = false; await pg.setViewportSize({ width: 393, height: 760 }); await to(2); await ride(3);
      await ev(function (y) { document.getElementById('cklLog').scrollTop = y; }, down); await wait(300);
      var get = function () { return ev(function () { var e = document.querySelector('.ckl-trip'), l = document.getElementById('cklLog'); if (!e || !l) return null; var a = e.getBoundingClientRect(), b = l.getBoundingClientRect(); return { seen: a.top >= b.top - 1 && a.bottom <= b.bottom + 1, top: Math.round(l.scrollTop), text: e.innerText.slice(0, 110) }; }); };
      await turbineTrip(); await ride(6);
      if (hand) { var r = await ev(function () { var l = document.getElementById('cklLog'); l.scrollIntoView({ block: 'end' }); var b = l.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await pg.mouse.move(r[0], r[1]); await pg.mouse.move(r[0] + 3, r[1]); }
      if (finger) { var q = await ev(function () { var l = document.getElementById('cklLog'); l.scrollIntoView({ block: 'end' }); var b = l.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await ride(1.5);
        if (finger === 'tap') { await pg.touchscreen.tap(q[0], q[1]); await wait(150); await ev(function (q) { document.elementFromPoint(q[0], q[1]).dispatchEvent(new PointerEvent('pointermove', { pointerType: 'mouse', clientX: q[0], clientY: q[1], bubbles: true })); }, q); }   // the mouse move WebKit adds after a tap (MEASURED there, 145 to 156 ms)
        else { var cdp = await ctx.newCDPSession(pg), at = function (type, y) { return cdp.send('Input.dispatchTouchEvent', { type: type, touchPoints: type === 'touchEnd' ? [] : [{ x: q[0], y: y }] }); }; await at('touchStart', q[1]); for (var m = 1; m <= 3; m++) await at('touchMove', q[1] + m); } }
      await ride(8); var o = await get(); if (o && finger === 'move') { await at('touchEnd'); await ride(1); o.after = await get(); } if (o && hand) { await pg.mouse.move(2, 2); await ride(1); o.after = await get(); }
      return o;
    };
    var GO = 'cklState.tripPend = false;\n    log.scrollTop = 0;', SEEN = 'if (r.top >= top - 1 && r.bottom <= cklLiveFloor(log) + 1) { cklState.tripPend = false; return; }', HAND = 'if (pointerBusyIn(log) && !lastPtr.up) return;';
    var ns = await noticeAt(null, 1e4), nb = await noticeAt(GO, 1e4);
    ck('a turbine trip at 393x760: the notice names what tripped the reactor and is in view in the panel', ns && ns.seen && /^The reactor tripped: Primary pressure rose to 2350\spsi after the turbine tripped\./.test(ns.text), ns);
    ck('   and it is out of view in the panel with the scroll taken out', nb && !nb.seen, nb);
    var nv = await noticeAt(null, 15), nvb = await noticeAt(SEEN, 15);
    ck('a notice that comes up in view does not move the panel (and does with that line taken out)', nv && nv.seen && nv.top === 15 && nvb && nvb.top === 0, [nv, nvb]);
    var nh = await noticeAt(null, 1e4, true), nhb = await noticeAt(HAND, 1e4, true);
    ck('the panel does not move under the player\'s pointer; the notice is shown when it leaves (and at once with that line taken out)', nh && !nh.seen && nh.top > 50 && nh.after && nh.after.seen && nhb && nhb.seen, [nh, nhb]);
  }

  /* a finger is not a mouse: a tap that has ended is not a hand in the panel, a finger still on it is */
  if (!BREAK) {
    var UP = ' && !lastPtr.up', OWN = ", up: e.type === 'pointermove' && e.pointerType === 'mouse' && Date.now() - upAt < 1000";
    var tp = await noticeAt(null, 1e4, false, 'tap'), tpb = await noticeAt(UP, 1e4, false, 'tap'), tpc = await noticeAt(OWN, 1e4, false, 'tap');
    ck('a tap in the panel just before the trip does not hold the notice back (and does with either part taken out)', tp && tp.seen && tpb && !tpb.seen && tpc && !tpc.seen, [tp, tpb, tpc]);
    var fm = await noticeAt(null, 1e4, false, 'move');
    ck('a finger still moving in the panel does, until it is lifted', fm && !fm.seen && fm.after && fm.after.seen, fm);

    /* Rewind step pressed twice, `gap` ms apart by the events' own times */
    var twice = async function (cut, gap, both, third) {
      patch = cut; await begin('pwr_lower_power', 1); patch = null; await to(4);
      if (both) await ev(function (n) { RD.InstructorLayer.prototype._tripRewind = function () { return this.checklist && this.checklist.idx === 3 ? { step: 4 - n, presses: n } : null; }; }, third ? 3 : 2);
      if (both) { await ev(function () { RD.__dev.service().handleCommand({ action: 'scram' }); }); await ride(3); }
      var where = function () { return ev(function () { var e = document.querySelector('.wt-rewind'); e.scrollIntoView({ block: 'center' }); var r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); }, p = await where();   // read again before a later press: on the new board the key moves with the step's length
      await ev(function () { window.__rw = []; document.addEventListener('click', function (e) { window.__rw.push(e.timeStamp); }, true); });
      if (gap) { await pg.mouse.click(p[0], p[1]); await wait(gap); p = await where(); await pg.mouse.click(p[0], p[1]); } else await pg.mouse.dblclick(p[0], p[1]);
      if (third) { await wait(150); await ev(function () { document.querySelector('.wt-rewind').click(); }); }
      await wait(300); return { step: (await see()).step, gap: await ev(function () { return Math.round(window.__rw[1] - window.__rw[0]); }) };
    };
    var d1 = await twice(null), d1b = await twice(' && !rewindAgain(e)'), d2 = await twice(null, 700), d3 = await twice(null, 0, true);
    ck('Rewind step double-clicked in step 4 goes back one step (two with that part taken out)', d1.step === 3 && d1.gap < 400 && d1b.step === 2, [d1, d1b]);
    var ASK = 'e.timeStamp - rewindLast.at < 5000 ? rewindLast.asked - 1 : 0', d4 = await twice(null, 550, true, true), d4b = await twice(ASK, 550, true, true);
    ck('a notice that asked for three presses gets all three, at any pace (two with that part taken out)', d4.step === 1 && d4b.step === 2, [d4, d4b]);
    ck('two presses apart go back two steps, and so does a double-click when the notice asks for two presses', d2.step === 2 && d2.gap >= 400 && d3.step === 2 && d3.gap < 400, [d2, d3]);
  }

  /* a SCRAM where the card's own notice says that the walkthrough cannot carry on */
  await begin('pwr_heatup', 2);
  await ev(function () { RD.__dev.service().handleCommand({ action: 'scram' }); }); await ride(10); v2 = await see(); await pic('7c_scram');
  var bn = function () { return ev(function () { return !!document.querySelector('.ckl-trip'); }); }, b1 = await bn();
  ck('SCRAM pressed in heatup step 2: the message shows, the step is paused, and nothing says that the walkthrough is over', /SCRAM still reads SCRAMMED/.test(v2.msg || '') && v2.hold && !b1, [v2, b1]);
  await pg.click('[data-ins-leave]', { timeout: 5000 }).catch(function () {}); await ride(3); v2 = await see();
  var two = !/still reads/.test(v2.msg || '') && !(await bn()) && /Press it once to reset it/.test(v2.card || '');   // step 2 asks for the reset itself (`trip_ok`, 2026-12-24)
  await begin('pwr_heatup', 3); await ev(function () { RD.__dev.service().handleCommand({ action: 'scram' }); }); await ride(10);
  await pg.click('[data-ins-leave]', { timeout: 5000 }).catch(function () {}); await ride(3); v2 = await see();
  ck('Leave it: step 2 asks for the reset and goes on, from step 3 the trip notice is back', two && !/still reads/.test(v2.msg || '') && await bn(), [two, v2]);

  await begin('pwr_heatup', 3);
  await TAB.press(pg, 'bdVlvAccum'); await ride(15); v2 = await see(); await pic('8_tanks');
  ck('accumulator valve opened in step 3: the message offers the way back', /tanks are emptying/.test(v2.msg || '') && /Back to step 3/.test(v2.back || ''), v2);
  if (v2.back) await pg.click('[data-wd-back]'); await ride(20); v2 = await see();
  var tank = await ev(function () { var s = RD.__dev.service().assembleSnapshot(); return [s.true_state.accumulator_volume_pct, s.instruments.accum_valve_open && s.instruments.accum_valve_open.value != null ? s.instruments.accum_valve_open.value : s.instruments.accum_valve_open]; });
  ck('Back to step 3 pressed: tanks full, valve shut, no message 20 s later', !v2.msg && v2.step === 3 && tank[0] > 99.5 && !+tank[1], [v2, tank]);

  /* the clock, by the page's own timer. Step 2's own speeds are in play here, so the box that lets the walkthrough set them is off */
  await begin('pwr_heatup', 2);
  await ev(function () { var x = document.querySelector('.warp-row input[type=checkbox]'); if (x && x.checked) x.click(); var s = RD.__dev.service(); s.start(); });
  await pg.click('[data-speed="10"]'); await wait(400); var c0 = (await see()).speed;
  await ev(function () { RD.__dev.service().handleCommand({ action: 'rod_nudge', group_id: 'control', steps: 5, speed: 'normal' }); });
  await pg.waitForFunction(function () { return document.querySelector('#instrCurrent .ins-msg'); }, null, { timeout: 15000 }).catch(function () {}); await wait(500); v2 = await see(); await pic('9_rods');
  ck('a control rod pulled at 10x: the clock comes down to 1x with the message', c0 === 10 && /control rods have moved out/.test(v2.msg || '') && v2.speed === 1, [c0, v2]);
  var dup = await told(/control rods have moved out/g);
  ck('the clock came down and the player is told once: the message in the tab, no toast, no line under the speed buttons', dup.n === 1 && !dup.drop, dup);
  await pg.click('[data-speed="10"]'); await wait(2500); v2 = await see();
  ck('a speed the player raises again stands, with the message still up', /control rods/.test(v2.msg || '') && v2.speed === 10, v2);
  await ev(function () { var s = RD.__dev.service(); s.stop(); s.running = false; });

  await pg.click('[data-wt-rewind]', { timeout: 5000 }); await ride(10); v2 = await see();
  var bank = await ev(function () { return RD.__dev.service().assembleSnapshot().control_state.rod_groups.filter(function (g) { return g.function === 'control'; })[0].steps; });
  ck('Rewind step pressed: one step back, rods in, message and pause gone', !v2.msg && !v2.hold && v2.step === 1 && bank < 0.5, [v2, bank]);

  /* a reload: what the page itself keeps, and the Main Menu's own Continue. The Rewind points do not outlive a reload, message or no message. */
  await ev(function () { RD.__dev.service().handleCommand({ action: 'rod_nudge', group_id: 'control', steps: 5, speed: 'normal' }); }); await ride(20);
  await pg.reload(); await pg.waitForSelector('#mainMenuBtn'); if (BREAK) await ev(function (x) { (0, eval)(x); }, BREAKS[BREAK]);
  if (!await ev(function () { return !!document.querySelector('[data-mcontinue]') && !document.getElementById('missionOverlay').hidden; })) await pg.click('#mainMenuBtn');
  await pg.click('[data-mcontinue]', { timeout: 8000 }); await wait(500); await ride(2); v2 = await see();
  ck('after a page reload and Continue the message is there, the step still paused', v2.step === 1 && /control rods have moved out/.test(v2.msg || '') && v2.hold, v2);
  /* the same slip with the Instructor tab hidden: the one small notice, and nothing else */
  await begin('pwr_heatup', 2);
  await ev(function () { var x = document.querySelector('.warp-row input[type=checkbox]'); if (x && x.checked) x.click(); Array.from(document.querySelectorAll('#tabbar [data-tab]')).filter(function (x) { return x.dataset.tab !== 'instructor'; })[0].click(); RD.__dev.service().start(); });
  await pg.click('[data-speed="10"]'); await wait(400); c0 = (await see()).speed;
  await ev(function () { RD.__dev.service().handleCommand({ action: 'rod_nudge', group_id: 'control', steps: 5, speed: 'normal' }); });
  await pg.waitForFunction(function () { return document.querySelector('#coachToast'); }, null, { timeout: 15000 }).catch(function () {}); await wait(500); v2 = await see(); dup = await told(/control rods have moved out/g);
  ck('tab hidden at 10x: the clock comes down and the player is told once, by the small notice', c0 === 10 && v2.speed === 1 && dup.n === 1 && !dup.drop, [c0, v2.speed, dup]);
  await ev(function () { var s = RD.__dev.service(); s.stop(); s.running = false; });
  /* heatup steps 1 to 6 as the card says; anything the Instructor says is a failure */
  await begin('pwr_heatup'); var said = [], n2 = 0, at = null;
  while ((v2 = await see()).step < 7 && n2++ < 120) {
    if (v2.msg) said.push(v2.step + ': ' + v2.msg.slice(0, 60));
    if (v2.cont) await pg.click('.wt-continue');
    else if (at !== v2.step) { at = v2.step; await ev(function () { var s = RD.__dev.service(), c = s.instructor.checklist, st = c.proc.steps[c.idx]; if (st.cmd) s.handleCommand(st.cmd); }); }
    await ride(10);
  }
  ck('six steps done right: not one message', v2.step === 7 && !said.length, [v2.step, said]);

  /* the note sentences the rules replace. [walkthrough, step, a sentence that goes, a sentence of the same card that stays] */
  /* a short step (`do`) keeps its notes behind More: open it before reading the card */
  var more = async function () { await ev(function () { var b = document.querySelector('.ckl-do') && document.querySelector('[data-ckl-whyfold]'); if (b && b.getAttribute('aria-expanded') !== 'true') b.click(); }); await new Promise(function (r) { setTimeout(r, 600); }); };
  for (var nt of [['pwr_heatup', 8, 'If the heaters are on now', 'Let the pumps heat the plant'], ['pwr_lower_power', 2, 'A faster Load rate makes the steam dump', 'At a Load rate of 5'], ['pwr_heatup', 14, 'If Source range rises or Reactor', 'Steady means the count'],   /* raise power's two went 2026-12-24: the five-step card has one such sentence, in step 1, and the walkthrough passes step 1 by itself on a ready plant */
    ['pwr_cooldown', 11, 'If the Cooldown Rate High alarm', 'Cooldown rate reads negative while']]) {
    await begin(nt[0], nt[1]); await more(); var on = (await see()).card || '';
    if (nt[0] === 'pwr_lower_power') await pic('10_note_on');
    await begin(nt[0], nt[1], true); await more();
    var offT = (await see()).card || ''; if (nt[0] === 'pwr_lower_power') await pic('11_note_off');
    ck('the note of ' + nt[0] + ' step ' + nt[1] + ': gone with the Instructor on, there with it off, the rest stays', on.indexOf(nt[2]) < 0 && offT.indexOf(nt[2]) >= 0 && on.indexOf(nt[3]) >= 0 && offT.indexOf(nt[3]) >= 0, [on.slice(-500), offT.slice(-500)]);
  }
  /* site/flags.js did not load: the rules are off, so the card keeps its sentences */
  await begin('pwr_lower_power', 1, false, true); await to(2, true); await more(); var nf = await see(), rl = await ev(function () { return [!!RD.Flags, !!RD.__dev.service().instructor.rulesOn]; });
  ck('site/flags.js missing: the rules are off and the sentences they replace are on the card', !rl[0] && !rl[1] && (nf.card || '').indexOf('A faster Load rate makes the steam dump') >= 0, [rl, (nf.card || '').slice(0, 200)]);
  ck('no page error on any of these pages', !errs2.length, errs2);
  await ctx.close();
  await b.close(); console.log('verify_instructor_ui: ' + pass + '/' + (pass + fail)); process.exit(fail || BREAK ? 1 : 0);
})().catch(function (e) { console.log(e.stack); process.exit(1); });
