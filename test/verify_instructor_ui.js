/* verify_instructor_ui.js — the Instructor's rules on the page (flag `instructor_rules`), real clicks at 1366x768 and 1600x1000.
 * Heatup step 1: heaters pressed to AUTO too early -> message, light, pause, repair; the same again -> Leave it; tab hidden -> one notice;
 * save and load keep the message; the flag off -> nothing. FIRST CUT: see the handoff for what it does not cover yet.
 * RD_WIDE_FONT=1 NODE_OPTIONS="--require <repo>/test/wide_font.js" draws it in GitHub's font widths. IR_SHOTS=<dir> writes pictures.
 * Run: node test/verify_instructor_ui.js */
'use strict';
var path = require('path'), URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html') + '?engine=pwr2&dev=1';
var pass = 0, fail = 0;
function ck(n, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + n + (ok || note == null ? '' : '   (' + JSON.stringify(note) + ')')); }
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var vp of [{ width: 1366, height: 768 }, { width: 1600, height: 1000 }]) {
    var p = await b.newPage({ viewport: vp }), T = vp.width + ': ', errs = [];
    p.on('pageerror', function (e) { errs.push(String(e)); });
    var shot = function (n) { return process.env.IR_SHOTS ? p.screenshot({ path: path.join(process.env.IR_SHOTS, vp.width + '_' + n + '.png') }) : null; };
    /* n plant-seconds by hand on a stopped timer: the cadence is plant time, so the wall clock must not matter */
    var run = function (n) { return p.evaluate(function (n) { var s = RD.__dev.service(); s.stop(); s.running = true; var t = s.simTime; while (s.simTime - t < n) s.tick(); s.running = false; }, n); };
    var look = function () { return p.evaluate(function () {
      var q = function (x) { return document.querySelector(x); }, m = q('#instrCurrent .ins-msg'), s = RD.__dev.service(), c = q('.wt-continue'), t = q('#coachToast');
      return { msg: m && m.innerText, leave: !!q('[data-ins-leave]'), hold: q('.ins-hold') && q('.ins-hold').innerText, card: !!(c && c.offsetWidth), cont: !!(c && !c.disabled), idx: s.instructor.checklist && s.instructor.checklist.idx,
        lit: Array.from(document.querySelectorAll('.ckl-step-glow')).map(function (e) { var i = e.closest('[data-item]') || e.querySelector('[data-item]'); return i && i.getAttribute('data-item'); }), speed: s.timeAcceleration, toast: !!(t && t.classList.contains('show')) && t.innerText }; }); };
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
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
    var press = function (id) { return p.click('[data-item="' + id + '"]', { timeout: 5000 }); }, AUTO = 'imro969lnex', OFF = 'imro96h8lip';
    await press(AUTO); var via = await p.evaluate(function () { return RD.__dev.service().assembleSnapshot().control_state.heater_auto; });
    ck(T + 'the heater button took a real click', !!via, via);
    await run(20); await p.waitForTimeout(300); v = await look(); await shot('1_paused');
    ck(T + 'the message says what, why and the one thing to do', /too early/.test(v.msg || '') && /Press OFF under HEATER/.test(v.msg || ''), v);
    ck(T + 'one control is lit, and it is HEATER OFF', v.lit.length === 1 && v.lit[0] === OFF, v.lit);
    ck(T + 'the card says it is paused and Continue is dark', v.card && /paused/i.test(v.hold || '') && !v.cont, v);
    await p.evaluate(function () { RD.__dev.service().handleCommand({ action: 'checklist_check' }); }); await run(1);
    ck(T + 'a paused step cannot be checked off', (await look()).idx === 0);
    await p.evaluate(function () { window.__sv = JSON.parse(JSON.stringify(RD.__dev.service().saveState())); });
    await p.click('[data-ins-leave]'); await run(60); await p.waitForTimeout(300); v = await look(); await shot('2_left');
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
  await b.close(); console.log('verify_instructor_ui: ' + pass + '/' + (pass + fail)); process.exit(fail ? 1 : 0);
})().catch(function (e) { console.log(e.stack); process.exit(1); });
