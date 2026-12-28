/* verify_ckl_live_row.js — the walkthrough log follows the LIVE ROW inside a step taller than the log (2026-12-14-develop-l,
 * critic M1). Startup Part 2 step 12 (Raise Power 4 until 2026-12-25) opens at its top (#653) and, before this, nothing brought the later rows into view while
 * they were live (about 12 plant-minutes). Driven in the page at 1440x900 and 1366x768 under the Verdana override (CI's
 * fonts, TUNING_LOG 2026-12-14-develop-i): steps 12 and 13 entered, then its rows met one at a time, a broadcast each; every live row
 * must sit wholly inside #cklLog's visible box, and the step must still open at its top.
 * INJECTION, proven by hand: the live-row block in ui/app.js renderChecklist removed -> the later rows' checks red.
 * #969: "inside" is now above the pinned Continue row too; that rule and the pointer rules are proven in verify_ckl_relevance.js 7d.
 * THE STEP OUTLINES (2026-12-23), ported from the deleted verify_ckl_focus.js checks 7, 8, 10 and 13 (that file drove the removed
 * Three Mile Island walkthrough). setStepOutlines draws a step's glow on the component's own outline. Of the shipped walkthroughs
 * only two steps ring a component drawn as art, both the accumulator valve, a PRESS (pwr_heatup 9, pwr_cooldown 7: every step of
 * all ten swept 2026-12-23), so O1-O3 use pwr_heatup 9 as shipped. No shipped step WATCHES one (a scenario row's pointer cue is a
 * different outline, pointAt), so O4-O5 add "Reactor Vessel" to that step's watch list in page memory.
 * INJECTIONS, each applied, run and reverted 2026-12-23:
 *   app.js cklSyncSil: the setStepOutlines call removed -> O1 O2 O4 O5; its press and watch lists swapped -> O1 O4;
 *   pwr_board.css: the two .bd-halo-sil paint rules removed -> O2 O5; `.bd-focus-sil *` narrowed to `> *` -> O3 (the clone takes the click).
 *   app.js cklArtPress (2026-12-26): `return inside` for the drawing -> O3a (the key's ring stood still after a click that ordered nothing).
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
    await p.evaluate(function () { var svc = RD.__dev.service(); svc.attentionStops = false; svc.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_startup' }); });
    if (!await p.evaluate(function () { var o = document.getElementById('manualOverlay'); return !!o && !o.hidden; })) await p.click('#manualBtn');
    await p.click('#manualNav [data-msec="procedures"]');
    await p.waitForSelector('#manualContent [data-checklist="pwr_startup"]', { timeout: 15000, state: 'attached' });
    await p.evaluate(function () { document.querySelector('#manualContent [data-checklist="pwr_startup"]').click(); });
    await p.waitForFunction(function () { return !!document.querySelector('.ckl-step.ckl-active'); }, { timeout: 20000 });
    /* the plant frozen, so the grader cannot move the rows we set; a broadcast is forced per state */
    var push = function (n, k) { return p.evaluate(function (a) {
      var svc = RD.__dev.service(); if (svc.pause) svc.pause(); else svc.running = false;
      var c = svc.instructor.checklist; for (var i = 0; i < a.n - 1; i++) c.done[i] = true; c.idx = a.n - 1; c.catchUp = false;
      var st = c.proc.steps[a.n - 1]; c.accsState = st.accs.map(function (e, i) { return { streak: 0, met: i < a.k, obs: null, graded_by: null, bag: null, implied: false, overtaken: false, otStreak: 0, voided: null }; });
      svc._broadcast(window.__sn = svc._assembleWithInstructor()); }, { n: n, k: k }).then(function () { return require('./card_tabs').drew(p); }); };
    var where = function () { return p.evaluate(function () {
      var log = document.getElementById('cklLog'), a = log && log.querySelector('.ckl-active'); if (!a) return null;
      var rs = a.querySelectorAll('.ckl-do > li, .ckl-rule'), live = a.querySelector('.ckl-rule-now, .ckl-do-now'), idx = live ? [].indexOf.call(rs, live) : -1;   // the action in work, or the rule that is due (no list of checks since 2026-12-26)
      var K = RD.__dev.service().instructor.checklist, ST = K.proc.steps[K.idx], S = RD.CklShort, C = window.__sn.instructor.checklist, row = S.nextRow(ST, C.accs), flat = function (t) { return t.replace(/\u00a0/g, ' ').replace(/\u2011/g, '-'); }, want = row < 0 ? '' : flat(ST.do[S.marked(ST, C, row)[0]].t).slice(0, 25);
      var g = log.getBoundingClientRect(), s = a.getBoundingClientRect();
      if (!live) return { idx: -1, stepTop: Math.round(s.top - g.top) };
      var r = live.getBoundingClientRect();
      return { idx: idx, says: flat(live.textContent), want: want, row: row, top: Math.round(r.top - g.top), bot: Math.round(r.bottom - g.bottom), stepTop: Math.round(s.top - g.top), tall: a.offsetHeight > log.clientHeight };
    }); };
    await p.mouse.move(5, 5);   /* the launcher click leaves the pointer over the log, which (rightly) freezes its scrolling */
    await push(12, 0); await p.waitForTimeout(500);
    var w0 = await where();
    ck(T + 'step 12 is taller than the log and opens at its own top', w0 && w0.tall && w0.stepTop >= -2 && w0.stepTop <= 40, JSON.stringify(w0));
    /* Raise Power 4 is short now (2026-12-25): Startup Part 2 steps 12 and 13 are the tall ones whose rows go live one after another */
    for (var rw of [[12, 3], [13, 3]]) {
      if (rw[0] === 13) { await push(13, 0); await p.waitForTimeout(500); var w5 = await where();
        ck(T + 'step 13 opens at its own top', w5 && w5.row === 0 && w5.stepTop >= -2 && w5.stepTop <= 40, JSON.stringify(w5)); }
      for (var k = 1; k <= rw[1]; k++) {
        await push(rw[0], k); await p.waitForTimeout(400);
        var w = await where();
        ck(T + 'step ' + rw[0] + ' row ' + 'abcdef'[k] + ' live: wholly inside the log', w && w.want && w.says.indexOf(w.want) >= 0 && w.top >= -1 && w.bot <= 1, JSON.stringify([w.says, w.want, w.idx, w.top, w.bot]));   /* the action in work by its words: it says what the row waits for */
      }
    }
    await p.close();
  }
  // ------------------------------------------------- the step outlines (see the header), on the board players have and on the new one
  for (var NB of [false, true]) { var on = NB ? ' (new board)' : '';
  var q = await b.newPage({ viewport: { width: 1600, height: 1000 } }), VALVE = 'imrppxt2aqd', KEY = 'bdVlvAccum';
  await q.goto((NB ? URL.replace('&channel=public', '&board=new') : URL) + '&init=cold_shutdown'); await q.waitForSelector('#mainMenuBtn');   // cold: the valve starts shut
  var outlines = function () { return q.evaluate(function () {
    var stage = document.querySelector('.pwr-board-stage'), st = RD.PwrBoard.stepOutlineState(), ols = {}, halos = {}, cards = [];
    [].forEach.call(stage.querySelectorAll('.bd-step-ol'), function (o) {
      var cs = getComputedStyle(o), id = o.getAttribute('data-focus-item');
      ols[id] = { kind: st[id], anim: cs.animationName, opacity: +cs.opacity, w: Math.round(o.getBoundingClientRect().width) };
    });
    [].forEach.call(stage.querySelectorAll('.bd-halo'), function (h) {
      var glow = /ckl-(step|watch|check)-glow/.test(h.className); if (!glow) return;
      var painted = getComputedStyle(h).boxShadow !== 'none';
      if (RD.PwrBoard.stepOutlineState()[h.parentNode.getAttribute('data-item')]) halos[h.parentNode.getAttribute('data-item')] = painted; else cards.push(painted);
    });
    return { ols: ols, halos: halos, cards: cards };
  }); };
  await q.evaluate(function () {
    var o = document.getElementById('missionOverlay'); if (o) o.hidden = true;
    RD.__dev.service().attentionStops = false;
    var x = document.createElement('button'); x.setAttribute('data-ckl-start', 'pwr_heatup'); document.body.appendChild(x); x.click(); x.remove();
  });
  await q.waitForFunction(function () { var c = RD.__dev.service().instructor.checklist; return !!(c && c.proc && c.proc.id === 'pwr_heatup'); }, null, { timeout: 15000 });
  await q.waitForTimeout(900);
  var step9 = async function () {
  await q.evaluate(function () {
    var sv = RD.__dev.service(), c = sv.instructor.checklist; for (var i = 0; i < 8; i++) c.done[i] = true;
    c.idx = 8; c.paused = false; c.awaitingAck = false; c.stepAt = null; c.accsState = null; c.cmdSeen = false; c.enterT = null; c.catchUp = false;
    if (!sv.running) sv.start();
  });
  await q.waitForFunction(function () { var e = document.querySelector('#cklRun .ckl-step.ckl-active'); return e && +e.getAttribute('data-ckl-step') === 8; }, null, { timeout: 8000 }).catch(function () {});
  await q.waitForTimeout(700);
  };
  /* the jump to step 9 leaves the shutdown rods at the bottom, which the step would put right first */
  await q.evaluate(function () { var st = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_heatup'; })[0].steps[8]; st.do = st.do.filter(function (d) { return !d.sd; }); st.accs.forEach(function (e) { e.watch.push('Primary Pressure'); }); });   // the step names no gauge of its own any more
  await step9();
  var h9 = await outlines(), vo = h9.ols[VALVE];
  ck('O1 heat-up step 9: the accumulator valve you are asked to PRESS pulses on its own outline' + on, !!vo && vo.kind === 'press' && vo.anim === 'bdStepSil' && vo.w > 5, JSON.stringify(vo || null));
  ck('O2 ...its rectangle keeps its glow class and paints nothing, while a watched card keeps its rectangle' + on,
     h9.halos[VALVE] === false && h9.cards.length >= 1 && h9.cards.every(Boolean), JSON.stringify(h9.halos) + ' cards ' + JSON.stringify(h9.cards));
  var at = await q.evaluate(function (id) {
    var sv = RD.__dev.service(), real = sv.handleCommand.bind(sv); window.__seen = [];
    sv.handleCommand = function (c) { window.__seen.push(c && c.action); return real(c); };
    var r = RD.PwrBoard.tileFor(id).getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, e = document.elementFromPoint(x, y);
    return { x: x, y: y, under: e ? e.localName + '.' + (e.getAttribute('class') || '') : null, clone: !!(e && e.closest('.bd-step-ol')), open: sv.assembleSnapshot().true_state.accumulator_valve_open };
  }, VALVE);
  /* the default board: the click works the valve. The new board: a click on the valve orders nothing, it opens the tab with the valve's key; the key is ringed and does the work */
  var tab = null; await q.mouse.click(at.x, at.y); if (NB) { await q.waitForFunction(function (k) { var t = document.querySelector('[data-item="' + k + '"]'); return t && t.getClientRects().length && t.classList.contains('bd-key-press'); }, KEY, { timeout: 10000 }).catch(function () {});
  tab = await q.evaluate(function (k) { var t = document.querySelector('[data-item="' + k + '"]'), e = t && t.querySelector('button'); return { sent: window.__seen.slice(), tab: RD.BoardCards.state().open, home: RD.BoardCards.home(k), seen: !!(e && e.offsetWidth), lit: !!(t && t.classList.contains('bd-key-press') && getComputedStyle(t, '::after').animationName === 'bdStepSil') }; }, KEY);
  await q.waitForTimeout(400);   /* a wrong stand-down comes with the click's own re-apply */
  tab.lit = tab.lit && await q.evaluate(function (k) { return document.querySelector('[data-item="' + k + '"]').classList.contains('bd-key-press'); }, KEY);
  await require('./card_tabs.js').press(q, KEY); }
  await q.waitForFunction(function () { var c = RD.__dev.service().instructor.checklist; return !!(c.idx > 8 || (c.accsState && c.accsState[0] && c.accsState[0].met)); }, null, { timeout: 25000 }).catch(function () {});
  var got = await q.evaluate(function () { var sv = RD.__dev.service(), c = sv.instructor.checklist;
    return { seen: window.__seen, open: sv.assembleSnapshot().true_state.accumulator_valve_open, row: !!(c.idx > 8 || (c.accsState && c.accsState[0] && c.accsState[0].met)) }; });
  if (NB) ck('O3a a click on the valve through its outline orders nothing and opens the tab with its key, which is ringed' + on, !at.clone && !tab.sent.length && tab.tab === tab.home && tab.seen && tab.lit, JSON.stringify(tab));
  ck((NB ? 'O3 ...and the key opens the valve and checks the row' : 'O3 ...and a click on the valve through its outline opens it and checks the row') + on, !at.clone && at.open === false && got.seen.indexOf('open_accumulator_valve') >= 0 && got.open === true && got.row,
     JSON.stringify(got) + ', was open ' + at.open + ', under the pointer ' + at.under);
  await q.evaluate(function () {
    RD.__dev.cmd({ action: 'stop_checklist' });
    RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_heatup'; })[0].steps[8].accs.forEach(function (e) { e.watch.push('Reactor Vessel'); });
    var x = document.createElement('button'); x.setAttribute('data-ckl-start', 'pwr_heatup'); document.body.appendChild(x); x.click(); x.remove();
  });
  await q.waitForFunction(function () { var c = RD.__dev.service().instructor.checklist; return !!(c && c.proc && c.idx === 0); }, null, { timeout: 15000 });
  await q.waitForTimeout(900);
  await step9();
  var tm = await outlines(), rv = tm.ols.reactorVessel;
  ck('O4 a WATCHED component is outlined on its own art: a standing, steady outline on the reactor vessel' + on, !!rv && rv.kind === 'watch' && rv.anim === 'none' && rv.opacity > 0.9 && rv.w > 20, JSON.stringify(rv || null));
  ck('O5 ...the vessel rectangle paints nothing, and the watched cards keep theirs' + on,
     tm.halos.reactorVessel === false && tm.cards.length >= 1 && tm.cards.every(Boolean), JSON.stringify(tm.halos) + ' cards ' + JSON.stringify(tm.cards));
  await q.close(); }
  await b.close();
  console.log('\n' + pass + '/' + (pass + fail));
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(1); });
