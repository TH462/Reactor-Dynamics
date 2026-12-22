/* verify_ckl_live_row.js — the walkthrough log follows the LIVE ROW inside a step taller than the log (2026-12-14-develop-l,
 * critic M1). Raise power 4 has 11 rows; it opens at its top (#653) and, before this, nothing brought 4f-4h into view while
 * they were live (about 12 plant-minutes). Driven in the page at 1440x900 and 1366x768 under the Verdana override (CI's
 * fonts, TUNING_LOG 2026-12-14-develop-i): step 4 entered, then its rows met one at a time, a broadcast each; every live row
 * must sit wholly inside #cklLog's visible box, and the step must still open at its top.
 * INJECTION, proven by hand: the live-row block in ui/app.js renderChecklist removed -> the later rows' checks red.
 * #969: "inside" is now above the pinned Continue row too; that rule and the pointer rules are proven in verify_ckl_relevance.js 7d.
 * Run: node test/verify_ckl_live_row.js */
'use strict';
var path = require('path');
var URL = 'file://' + path.join(__dirname, '..', 'ui', 'shell.html').replace(/\\/g, '/') + '?engine=pwr2&dev=1&channel=public';
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
(async function () {
  var b = await require('playwright').chromium.launch({ headless: true });
  for (var vp of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    var p = await b.newPage({ viewport: vp }), T = vp.width + 'x' + vp.height + ': ';
    await p.goto(URL); await p.waitForSelector('#mainMenuBtn');
    await p.addStyleTag({ content: 'body, body * { font-family: Verdana, sans-serif !important; }' });
    await p.evaluate(function () { var o = document.getElementById('missionOverlay'); if (o && !o.hidden) o.hidden = true; });
    await p.evaluate(function () { var svc = RD.__dev.service(); svc.attentionStops = false; svc.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); });
    if (!await p.evaluate(function () { var o = document.getElementById('manualOverlay'); return !!o && !o.hidden; })) await p.click('#manualBtn');
    await p.click('#manualNav [data-msec="procedures"]');
    await p.waitForSelector('#manualContent [data-checklist="pwr_raise_power"]', { timeout: 15000, state: 'attached' });
    await p.evaluate(function () { document.querySelector('#manualContent [data-checklist="pwr_raise_power"]').click(); });
    await p.waitForFunction(function () { return !!document.querySelector('.ckl-step.ckl-active'); }, { timeout: 20000 });
    /* the plant frozen, so the grader cannot move the rows we set; a broadcast is forced per state */
    var push = function (n, k) { return p.evaluate(function (a) {
      var svc = RD.__dev.service(); if (svc.pause) svc.pause(); else svc.running = false;
      var c = svc.instructor.checklist; for (var i = 0; i < a.n - 1; i++) c.done[i] = true; c.idx = a.n - 1; c.catchUp = false;
      var st = c.proc.steps[a.n - 1]; c.accsState = st.accs.map(function (e, i) { return { streak: 0, met: i < a.k, obs: null, graded_by: null, bag: null, implied: false, overtaken: false, otStreak: 0, voided: null }; });
      svc._broadcast(svc._assembleWithInstructor()); }, { n: n, k: k }); };
    var where = function () { return p.evaluate(function () {
      var log = document.getElementById('cklLog'), a = log && log.querySelector('.ckl-active'); if (!a) return null;
      var rs = a.querySelectorAll('.ckl-crit'), live = null, idx = -1;
      for (var q = 0; q < rs.length; q++) { var c = rs[q].classList; if (!c.contains('ckl-crit-met') && !c.contains('ckl-crit-wait')) { live = rs[q]; idx = q; break; } }
      var g = log.getBoundingClientRect(), s = a.getBoundingClientRect();
      if (!live) return { idx: -1, stepTop: Math.round(s.top - g.top) };
      var r = live.getBoundingClientRect();
      return { idx: idx, top: Math.round(r.top - g.top), bot: Math.round(r.bottom - g.bottom), stepTop: Math.round(s.top - g.top), tall: a.offsetHeight > log.clientHeight };
    }); };
    await p.mouse.move(5, 5);   /* the launcher click leaves the pointer over the log, which (rightly) freezes its scrolling */
    await push(4, 0); await p.waitForTimeout(500);
    var w0 = await where();
    ck(T + 'step 4 is taller than the log and opens at its own top', w0 && w0.tall && w0.stepTop >= -2 && w0.stepTop <= 40, JSON.stringify(w0));
    for (var k = 1; k <= 8; k++) {
      await push(4, k); await p.waitForTimeout(400);
      var w = await where();
      ck(T + 'step 4 row ' + 'abcdefghi'[k] + ' live: wholly inside the log', w && w.idx >= 0 && w.top >= -1 && w.bot <= 1, JSON.stringify(w));
    }
    await p.close();
  }
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
