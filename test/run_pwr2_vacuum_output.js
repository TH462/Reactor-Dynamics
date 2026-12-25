/* run_pwr2_vacuum_output.js — WARM COOLING WATER COSTS ELECTRICAL OUTPUT (#968). Full stack.
 *
 * The turbine makes less of the same steam when the condenser is warmer than a clean one on the
 * 50 degF design inlet at the same load (pwr2_condenser COND.work_loss_per_c: source and the
 * straight-line simplification). What this gate pins:
 *   1. THE SIZE against the source, RETYPED here (Webb, POWER magazine, Table 1).
 *   2. EXACTLY ZERO at 50 degF: every true_state and instrument value of every tick, on every
 *      initial condition and through a load change, is bit-identical to a plant whose loss is 0.
 *      The invariant, not a tolerance: a reference with its own lag or inlet fails it.
 *   3. OUTPUT falls on warm water and rises on cold, at full and at half load, by the source's
 *      slope times the condensing temperature the plant itself reports.
 *   4. THE REACTOR DOES NOT MOVE: the governor holds steam, not megawatts (WAT 05 §5.4.4).
 *   5. The lost work is REJECTED as heat: output + exhaust duty = the steam's heat.
 *   6. Saves: a round trip is identical; a save from before #968 loads without a bump.
 *   7. A WALKTHROUGH STARTS AT 50 degF and says so; from 85 degF hold power's OUTPUT row (99.5 MWe)
 *      can be met. Without the reset it cannot (measured by run_walkthrough_routes, 77 and 85 degF).
 *   8. AN AIR LEAK at 50 degF costs output by the same slope, on the saturation temperature of the vacuum the
 *      plant reports (the air's pressure counts, not only the shell's own temperature).
 *   9. The reset raises no false prerequisite: OUTPUT is graded on what it would read on 50 degF water, from the first
 *      tick. A player who moves the water during a run is told only when the water is what holds OUTPUT off the row.
 * NOT COVERED: the drawn card (ui/app.js paints checklist.cw_reset_notice).
 * Run: node test/run_pwr2_vacuum_output.js (part A) | _b | _c | --all
 * SPLIT IN THREE 2026-12-23: it ran past the 45 min limit on CI run 51321022209 with 14 of its shard's 15 runners done. Every part runs
 * the whole suite and every third injection, so a new injection lands in a part by itself.
 */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var MUT = require('./mut_flags.js');
var PART = globalThis.__VACUUM_PART || 0, ALL = process.argv.indexOf('--all') > 0;
var NAME = 'run_pwr2_vacuum_output' + (ALL ? '' : ['', '_b', '_c'][PART]);
var ROOT = path.join(__dirname, '..');
var P2 = 'engines/pwr2/pwr2_';
require('./load_pwr2.js');
var FILES = [P2 + 'turbine', P2 + 'condenser', P2 + 'engine', P2 + 'shell',
             'layers/instructor_layer', 'layers/simulation_service', 'ui/manual_procedures'];
var TEXT = {};
FILES.forEach(function (f) { TEXT[f] = fs.readFileSync(path.join(ROOT, f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
function loadAll(over) {
  FILES.forEach(function (f) { (0, eval)(over && over.file === f ? over.text : TEXT[f]); });
  return globalThis.RD;
}
var K_DOC = (949 - 885) / 949 / (61.8 - 40.3);   /* the source, retyped */
function f2c(f) { return (f - 32) * 5 / 9; }

function runSuite(RD, rec, quiet) {
  function ck(name, ok, note) {
    rec.push({ name: name, ok: !!ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  [' + note + ']' : ''));
  }
  function mk(ic, simp) {
    var s = new RD.SimulationService({ seed: 42 });
    s.selectPlant('pwr2', ic, null, simp ? { simplified: true } : undefined);
    s.running = true; s.timeAcceleration = 10; s.attentionStops = false;
    return s;
  }
  function to(s, t) { var x; while (s.simTime < t) x = s.tick(); return x; }
  function cw(s, f) { s.handleCommand({ action: 'set_condenser_cw_temp', c: f2c(f) }); }
  var COND = RD.pwr2.condenser.COND;

  ck('the loss per degC is the source\'s end-to-end secant', Math.abs(COND.work_loss_per_c - K_DOC) < 1e-12,
     (COND.work_loss_per_c * 100).toFixed(4) + ' %/degC');

  function fingerprint(ic, simp, k) {
    var keep = COND.work_loss_per_c; COND.work_loss_per_c = k;
    var s = mk(ic, simp), h = crypto.createHash('md5'), cut = false, x;
    while (s.simTime < 150) {
      if (!cut && s.simTime >= 60 && /power$|percent/.test(ic)) { cut = true; s.handleCommand({ action: 'set_load_target', mwe: 30 }); }
      x = s.tick(); h.update(JSON.stringify([x.true_state, x.instruments]));
    }
    COND.work_loss_per_c = keep;
    return h.digest('hex');
  }
  [['hot_full_power'], ['50_percent'], ['low_power'], ['hot_zero_power'], ['hot_shutdown'], ['cold_shutdown'], ['hot_full_power', true]].forEach(function (c) {
    ck('50 degF, ' + c[0] + (c[1] ? ', Simplified' : '') + ': bit-identical to a plant with no loss, 150 s with a load change',
       fingerprint(c[0], c[1], COND.work_loss_per_c) === fingerprint(c[0], c[1], 0));
  });

  function settle(ic, f) {
    var s = mk(ic); cw(s, f); var x = to(s, 400), t = x.true_state, cr = s.engine.eng._lastCr;
    return { s: s, mwe: t.mwe_output, pwr: t.power_pct, stm: t.steam_flow_normalized * 100, dT: cr.T_cond_c - cr.T_ref_c,
             sum: cr.duty_kW / 1000 + t.mwe_output, vac: t.condenser_vacuum_kpa * 0.2953 };
  }
  [['hot_full_power', 100, 5], ['50_percent', 50, 2]].forEach(function (c) {
    var b = settle(c[0], 50), w = settle(c[0], 85), k = settle(c[0], 35);
    ck(c[0] + ': 85 degF costs output', w.mwe < c[1] - c[2] && w.mwe > c[1] - 2 * c[2], b.mwe.toFixed(2) + ' -> ' + w.mwe.toFixed(2) + ' MWe');
    ck(c[0] + ': 35 degF gains output', k.mwe > c[1] * 1.02 && k.mwe < c[1] * 1.03, k.mwe.toFixed(2) + ' MWe');
    ck(c[0] + ': the loss is the source\'s slope times the condensing temperature rise', Math.abs(w.mwe / c[1] - (1 - K_DOC * w.dT)) < 0.002,
       w.dT.toFixed(2) + ' degC');
    ck(c[0] + ': reactor power and steam flow do not move at 85 degF', Math.abs(w.pwr - b.pwr) < 0.1 && Math.abs(w.stm - b.stm) < 0.1,
       'reactor ' + b.pwr.toFixed(2) + ' -> ' + w.pwr.toFixed(2) + ' %, steam ' + b.stm.toFixed(2) + ' -> ' + w.stm.toFixed(2) + ' %');
    ck(c[0] + ': the lost work is rejected as heat (output + exhaust duty = steam heat)', Math.abs(w.sum - 3 * c[1]) < 0.05 * c[1] / 100 + 0.01,
       w.sum.toFixed(3) + ' MW');
    if (c[1] !== 100) return;
    var sv = JSON.parse(JSON.stringify(w.s.saveState())), s2 = mk('hot_full_power'); s2.loadState(sv);
    s2.running = true; s2.timeAcceleration = 10; w.s.timeAcceleration = 10;
    var a = to(w.s, 420).true_state.mwe_output, d = to(s2, 420).true_state.mwe_output;
    ck('a save at 85 degF loads and runs on identically', a === d && a < 95, a + ' / ' + d);
  });

  /* THE AIR LEAK: the shell is not at the vacuum's saturation temperature once air is in it. Saturation from the
   * Antoine equation for water, retyped (P in mmHg, T in degC), so the check does not read the plant's own table. */
  var lk = mk('hot_full_power'); lk.handleCommand({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 1 });
  var lt = to(lk, 300).true_state, lc = lk.engine.eng.cd;
  var Tsat = 1730.63 / (8.07131 - Math.log10((101.325 - lt.condenser_vacuum_kpa) * 7.50062)) - 233.426;
  ck('air leak at 50 degF: OUTPUT is down by the slope times the rise in the vacuum\'s saturation temperature',
     Math.abs(lt.mwe_output / 100 - (1 - K_DOC * (Tsat - lc.T_ref_c))) < 0.003 && lt.mwe_output < 94 && Tsat - lc.T_cond_c > 5,
     lt.mwe_output.toFixed(2) + ' MWe at ' + (lt.condenser_vacuum_kpa * 0.2953).toFixed(2) + ' inHg; saturation ' + Tsat.toFixed(1) + ', shell ' + lc.T_cond_c.toFixed(1) + ', reference ' + lc.T_ref_c.toFixed(1) + ' degC');
  ck('air leak at 50 degF: reactor power does not move', Math.abs(lt.power_pct - 99.6) < 0.2, lt.power_pct.toFixed(2) + ' %');

  /* a save from before #968, taken 10 s into a load cut (the shell is off its steady state) */
  var o = mk('hot_full_power'); to(o, 60); o.handleCommand({ action: 'set_load_target', mwe: 30, immediate: true }); to(o, 70);
  delete o.engine.eng.cd.T_ref_c; delete o.engine.eng.cd.work_frac;
  var worst = 0; while (o.simTime < 130) { o.tick(); worst = Math.max(worst, Math.abs(o.engine.eng.cd.work_frac - 1)); }
  ck('a pre-#968 plant at 50 degF, mid-transient, takes no bump', worst < 1e-9, 'worst |factor - 1| ' + worst.toExponential(1));

  /* THE WALKTHROUGH RESET */
  function start(f) { var s = mk('hot_full_power'); cw(s, f); to(s, 200); var x = s.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_hold_power' }); return { s: s, x: x, ck: x.instructor.checklist }; }
  var warm = start(85), n = warm.ck && warm.ck.cw_reset_notice;
  ck('starting a walkthrough at 85 degF puts the inlet back to 50 degF', Math.abs(warm.x.control_state.cw_inlet_temp_c - 10) < 1e-9,
     warm.x.control_state.cw_inlet_temp_c + ' degC');
  ck('and says so, in both registers', !!n && /50 °F/.test(n.learning) && /50 °F/.test(n.industry), n && n.learning);
  var best = 0, t0 = warm.s.simTime, x9; while (warm.s.simTime < t0 + 120) { x9 = warm.s.tick(); }
  for (var i = 0; i < 20; i++) best += warm.s.tick().instruments.mwe_output / 20;
  ck('OUTPUT is back at 100 MWe two minutes later, so the 99.5 MWe rows can be met', Math.abs(best - 100) < 0.3, best.toFixed(2) + ' MWe on the gauge');
  var sv2 = JSON.parse(JSON.stringify(warm.s.saveState())); warm.s.loadState(sv2);
  ck('the line survives a save and load', !!warm.s.tick().instructor.checklist.cw_reset_notice);
  var after = warm.s.handleCommand({ action: 'checklist_check' });
  ck('the player\'s first check-off takes the line down', after.instructor.checklist && after.instructor.checklist.cw_reset_notice === null);
  ck('a walkthrough started at 50 degF says nothing', start(50).ck.cw_reset_notice === null);

  /* NO FALSE PREREQUISITE. The check runs at once: the banner captures the first read and keeps it. `ticks` are check-offs, s after
   * the start; `leg` is the procedure. An unmet OUTPUT row must publish the gauge's own number, and one that fails the row. */
  function entry(leg, ic, f, o) {
    var s = mk(ic); cw(s, f); if (o.leak) s.handleCommand({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 0.5 });
    if (o.load) s.handleCommand({ action: 'set_load_target', mwe: o.load, immediate: true }); to(s, 200);
    s.timeAcceleration = 1; s.handleCommand({ action: 'start_checklist', procedure_id: leg });
    var r = { bad: 0, seen: 0, msg: 0, t: null, msgT: null, lie: 0, at: {} }, x, t0 = s.simTime, q = (o.ticks || []).slice(), saved = false;
    while (s.simTime < t0 + (o.ride || 20)) {
      x = s.tick(); var e = s.simTime - t0, p = x.instructor.checklist.preconditions; if (e > 1) s.timeAcceleration = 10;
      if (p) {
        r.seen++; if (r.t === null) { r.t = e; r.first = p; } r.last = p; if (!p[0].met) r.bad++;
        [0.1, 60, 180].forEach(function (m) { if (e >= m - 0.01 && r.at[m] === undefined) r.at[m] = p[0].met; });
        if (leg === 'pwr_hold_power' && !p[0].met && (p[0].obs !== x.instruments.mwe_output || p[0].obs >= 98.5)) r.lie++;
      }
      if (/does not match all of its starting conditions/.test(x.instructor.message || '')) { r.msg++; if (r.msgT === null) r.msgT = e; }
      if (q.length && e >= q[0]) { q.shift(); s.handleCommand({ action: 'checklist_check' }); }
      if (o.save && !saved && e >= 10) {
        saved = true; var j = JSON.parse(JSON.stringify(s.saveState())), cj = o.save(j); s = mk(ic); s.loadState(cj); s.running = true; s.timeAcceleration = 10;
      }
    }
    return r;
  }
  var h1 = entry('pwr_hold_power', 'full_power_fresh', 85, { ride: 185 });
  ck('hold power from 85 degF water: OUTPUT is met at 0.1 s, 60 s and 3 min, and no message', h1.bad === 0 && h1.msg === 0 && h1.t < 0.2 &&
     h1.at[0.1] === true && h1.at[60] === true && h1.at[180] === true, h1.seen + ' reads from ' + h1.t.toFixed(1) + ' s, ' + h1.bad + ' unmet; first reads ' + h1.first[0].obs.toFixed(1));
  /* the field of the build that waited: 60 s after the start, as that build wrote it */
  var r2ok = false, h2 = entry('pwr_hold_power', 'full_power_fresh', 85, { ride: 40, save: function (j) {
    var c = (j.instructor || {}).checklist; r2ok = !!c && !('cw_settle_t' in c); if (c) c.cw_settle_t = 1e6; return j; } });
  ck('a save that carries the old wait field loads, and the prerequisites are read on at once', r2ok && h2.bad === 0 && h2.msg === 0 && h2.seen > 40, h2.seen + ' reads');
  var h3 = entry('pwr_lower_power', 'hot_full_power', 85, { ride: 120, ticks: [10, 18, 26] });
  ck('lower power from 85 degF water, check-offs at 10, 18 and 26 s: the first read is at once and REACTOR POWER is met',
     h3.t < 0.2 && h3.first[0].met && h3.first[0].obs > 90 && h3.msg === 0, 'first read at ' + h3.t.toFixed(1) + ' s: ' + h3.first[0].obs.toFixed(1) + ' %; last ' + h3.last[0].obs.toFixed(1) + ' %');
  var h4 = entry('pwr_hold_power', 'hot_full_power', 85, { ticks: [10] });
  ck('hold power with boron under 800 ppm, from 85 degF water, step 1 checked off at 10 s: the message appears at once', !!h4.first && h4.first[0].met && !h4.first[1].met && h4.msgT !== null && h4.msgT < 0.2,
     'message at ' + (h4.msgT === null ? 'never' : h4.msgT.toFixed(1) + ' s'));
  var h5 = entry('pwr_hold_power', 'full_power_fresh', 85, { load: 90 });
  ck('LOAD 90 on 85 degF water: OUTPUT is unmet, and the number published is the gauge\'s', !h5.first[0].met && h5.lie === 0 && h5.first[0].obs < 86, 'reads ' + h5.first[0].obs.toFixed(1));
  var h6 = entry('pwr_hold_power', 'full_power_fresh', 35, { load: 97.5, ride: 10 });
  ck('LOAD 97.5 on 35 degF water: a gauge that meets the row is never published as unmet', h6.first[0].met && h6.first[0].obs >= 98.5 && h6.lie === 0, 'reads ' + h6.first[0].obs.toFixed(1) + ', ' + h6.lie + ' contradictions');

  var h7 = entry('pwr_hold_power', 'full_power_fresh', 50, { leak: true, ride: 5 });
  ck('an air leak running at the start: OUTPUT is unmet, the leak is not worked out of the gauge', !!h7.first && !h7.first[0].met && h7.first[0].obs < 97, h7.first ? 'reads ' + h7.first[0].obs.toFixed(1) : 'never read');
  ck('the card\'s factor for the water is the engine\'s', Math.abs(RD.InstructorLayer.CW_WORK_LOSS_PER_C - RD.pwr2.condenser.COND.work_loss_per_c) < 1e-5,
     RD.InstructorLayer.CW_WORK_LOSS_PER_C + ' against ' + RD.pwr2.condenser.COND.work_loss_per_c.toFixed(6));

  /* THE PLAYER MOVES THE WATER DURING THE RUN */
  function line(x) { var n = x.instructor.checklist.cw_reset_notice; return n ? n.learning + '|' + n.industry : null; }
  function twice(t) { return t + '|' + t; }
  var m1 = start(85); cw(m1.s, 77); var L1 = line(to(m1.s, m1.s.simTime + 60)), gaps = 0, n1 = 0, t1 = m1.s.simTime; m1.s.timeAcceleration = 1;
  while (m1.s.simTime < t1 + 60) { n1++; if (line(m1.s.tick()) !== L1) gaps++; }
  m1.s.timeAcceleration = 10;
  ck('and it stands without a flicker: every tick of 60 s', gaps === 0, gaps + ' of ' + n1 + ' ticks without it');
  ck('77 degF water under an unmet OUTPUT row: the card says so', L1 === twice('WATER TEMP on the CONDENSER COOLING card is 77 °F, so OUTPUT reads low. Set it to 50 °F.'), L1);
  cw(m1.s, 50); m1.s.handleCommand({ action: 'checklist_check' });
  ck('and stops when the water is back at 50 degF', line(m1.s.tick()) === null);
  /* a row that takes OUTPUT from both sides at full load, put in by hand: the shipped last row is "99.5 or more" since 2026-12-24, which cold water can only help */
  var rpL = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_raise_power'; })[0].steps, r5 = rpL[rpL.length - 1].accs, r5was = r5[0]; r5[0] = { p: 'mwe_output', op: '~', v: 100, tol: 1, tick: 'OUTPUT 100 MW', label: 'OUTPUT 100 MW' };
  var m2 = mk('hot_full_power'); m2.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); var x2 = to(m2, 5), k2 = 0;
  while (x2.instructor.checklist.step_index < x2.instructor.checklist.step_total - 1 && k2++ < 40) x2 = m2.handleCommand({ action: 'checklist_check' });
  cw(m2, 35); var L2 = line(to(m2, 60));
  ck('35 degF water over a last row of 100 MW, 1 either way (fixture): the card says OUTPUT reads high', L2 === twice('WATER TEMP on the CONDENSER COOLING card is 35 °F, so OUTPUT reads high. Set it to 50 °F.'), L2);
  /* the same row (it takes 1 MW either way, so cold water CAN hold it) with LOAD cut to 90 */
  m2.handleCommand({ action: 'set_load_target', mwe: 90, immediate: true }); var x3 = to(m2, 120), r3 = x3.instructor.checklist.accs.some(function (a) { return !a.met; });
  ck('cold water with OUTPUT short for another reason (LOAD 90) is not blamed', r3 && line(x3) === null && x3.instruments.mwe_output < 99, x3.instruments.mwe_output.toFixed(1) + ' MWe');

  r5[0] = r5was;

  /* LOAD IS THE REASON: a leg skipped to step `idx`, the water and LOAD set, then every tick for 30 s once it has settled */
  function ride(leg, ic, idx, f, load, leak) {
    var s = mk(ic); s.handleCommand({ action: 'start_checklist', procedure_id: leg }); var x = to(s, 5), k = 0, n = 0, un = 0;
    while (x.instructor.checklist.step_index < idx && k++ < 40) x = s.handleCommand({ action: 'checklist_check' });
    if (leak) s.handleCommand({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 0.5 });
    cw(s, f); if (load) s.handleCommand({ action: 'set_load_target', mwe: load, immediate: true });
    var t0 = s.simTime + (leak ? 120 : 60); to(s, t0);
    while (s.simTime < t0 + 30) { x = s.tick(); n += line(x) ? 1 : 0; un += x.instructor.checklist.accs.some(function (a) { return !a.met; }) ? 1 : 0; }
    return { said: n, unmet: un, idx: x.instructor.checklist.step_index, mwe: x.instruments.mwe_output };
  }
  [['51 degF water, raise power step 3 (row 49.5), LOAD 10', 'pwr_raise_power', 'low_power', 2, 51, 10],
   ['51 degF water, raise power step 5 (row 99.5), LOAD 10', 'pwr_raise_power', 'low_power', 4, 51, 10],
   ['35 degF water, lower power step 3 (OUTPUT 50, 2 either way), LOAD 100', 'pwr_lower_power', 'hot_full_power', 2, 35, 0]].forEach(function (c) {
    var r = ride(c[1], c[2], c[3], c[4], c[5]);
    ck(c[0] + ': the water is not blamed', r.said === 0 && r.unmet > 0 && r.idx === c[3], r.mwe.toFixed(1) + ' MWe, said on ' + r.said + ' ticks');
  });
  var lk2 = ride('pwr_hold_power', 'full_power_fresh', 4, 51, 0, true);
  ck('51 degF water and an air leak, hold power step 5 (row 99.5): the water is not blamed for the leak', lk2.said === 0 && lk2.unmet > 0 && lk2.mwe < 97, lk2.mwe.toFixed(1) + ' MWe, said on ' + lk2.said + ' ticks');
  /* the leak cleared, its air still in the condenser (#969): the condenser's factor holds the leak's loss for many plant-minutes */
  var lc3 = (function () {
    var s = mk('full_power_fresh'); s.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_hold_power' }); var x = to(s, 5), k = 0;
    while (x.instructor.checklist.step_index < 4 && k++ < 40) x = s.handleCommand({ action: 'checklist_check' });
    s.handleCommand({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 0.5 }); to(s, 305);
    s.handleCommand({ action: 'clear_failure', failure_id: 'condenser_air_leak' }); cw(s, 51); var t0 = s.simTime, n = 0, un = 0, act = 0, hi = 0; to(s, t0 + 60);
    while (s.simTime < t0 + 600) { x = s.tick(); if (!(x.instruments.mwe_output < 98)) continue; hi = Math.max(hi, s.simTime - t0); un++; n += line(x) ? 1 : 0; act += (x.active_failures || []).length ? 1 : 0; }
    return { said: n, short: un, act: act, to: hi };
  })();
  ck('51 degF water after an air leak is cleared: the water is not blamed for what the leak left', lc3.said === 0 && lc3.short > 100 && lc3.act === 0,
     'OUTPUT under 98 on ' + lc3.short + ' ticks, to ' + lc3.to.toFixed(0) + ' s after the clear; said on ' + lc3.said);
  var b1 = mk('50_percent'); b1.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_sg_level' }); var xb = to(b1, 5), kb = 0, nb = 0, sb = 0;
  cw(b1, 53); to(b1, 80);
  while (xb.instructor.checklist.step_index < 5 && kb++ < 40) xb = b1.handleCommand({ action: 'checklist_check' });
  b1.timeAcceleration = 1; var tb = b1.simTime;
  while (b1.simTime < tb + 8) { xb = b1.tick(); if (xb.instructor.checklist.accs.some(function (a) { return a.p === 'mwe_output' || !a.met; }) && xb.instruments.mwe_output < 50) { nb++; if (line(xb)) sb++; } }
  ck('53 degF water with OUTPUT inside its band while the row waits out its hold: nothing is said', xb.instructor.checklist.step_index === 5 && nb > 20 && sb === 0, nb + ' ticks under 50 MWe, said on ' + sb);

  var z = mk('hot_zero_power'); cw(z, 85); to(z, 20); var Lz = line(z.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_startup' }));
  ck('with no OUTPUT at the start the line does not say that OUTPUT follows', Lz && /50 °F/.test(Lz) && !/OUTPUT/.test(Lz), Lz);
}

var C = P2 + 'condenser', E = P2 + 'engine', I = 'layers/instructor_layer', S = 'layers/simulation_service';
var MUTATIONS = [
  ['the effect is removed (output does not read the condenser: the plant before #968)', E, 'h_feed: G.SG.h_feed, work_frac: workFrac,', 'h_feed: G.SG.h_feed,'],
  ['the loss is zero', C, 'work_loss_per_c: (949 - 885) / 949 / (61.8 - 40.3),', 'work_loss_per_c: 0,'],
  ['the loss is twice the source', C, 'work_loss_per_c: (949', 'work_loss_per_c: 2 * (949'],
  ['the reference sits on 60 degF water (50 degF makes more than 100 MWe)', C, 'var TrefSS = f2c(COND.cw_design_in_f)', 'var TrefSS = f2c(60)'],
  ['the reference follows the player\'s water (no effect)', C, 'var TrefSS = f2c(COND.cw_design_in_f)', 'var TrefSS = cd.cw_inlet_c'],
  ['the reference is a fixed full-load temperature (half load is wrong)', C, 'f2c(COND.cw_design_in_f) + Q * Rref', 'f2c(COND.cw_design_in_f) + 200000 * Rref'],
  ['the reference has its own lag (a load change moves output at 50 degF)', C, 'Math.exp(-dt / (Csh * Rref))', 'Math.exp(-dt / (2 * Csh * Rref))'],
  ['the governor chases megawatts (the reactor picks up the loss)', E, 'var gov = TB.governorAdmission(eng.tb,',
   'var gov = TB.governorAdmission(Object.assign({}, eng.tb, { load_target_mwe: eng.tb.load_target_mwe / (eng.cd.work_frac || 1) }),'],
  ['the lost work vanishes (the exhaust duty is not raised)', E, '(1 - TB.etaCycle() * workFrac)', '(1 - TB.etaCycle())'],
  ['an old save starts its reference at steady state (a bump mid-transient)', C, '(T_ss !== null ? T0 - T_ss : 0)', '0'],
  ['the walkthrough does not reset the water', S, 'var cwBack = this._cwInletToDesign();', 'var cwBack = null;'],
  ['the reset is silent', S, 'cw_reset_c: cwBack,', 'cw_reset_c: null,'],
  ['the reset line is lost in a save', I, 'cw_reset_c: this.checklist.cwResetC,', 'cw_reset_c: null,'],
  ['the reset line never comes down', I, '      c.cwResetC = null;   // #968', ''],
  ['the line is said on every start', S, 'Math.abs(cs.cw_inlet_temp_c - d) < 0.01) return null;', 'false) return null;'],
  ['the exhaust temperature ignores the air (the leak costs no output of its own)', C, 'var T_exh = cd.air_frac > 0 ? W.T_sat(P_cond) : T_cond;', 'var T_exh = T_cond;'],
  ['OUTPUT is graded as it reads at the start (the first form of #968)', I, " || (pe.p === 'mwe_output' && this._predMet(designOutput(snapshot), pe))", ''],
  ['the prerequisites wait 60 s after a reset (critic round 1\'s form)', I, 'if (c.proc.precond && c.proc.precond.length) {',
   'if (c.t968 === undefined) c.t968 = c.cwResetC != null ? simTime + 60 : 0;\n    if (c.proc.precond && c.proc.precond.length && simTime >= c.t968) {'],
  ['an unmet row publishes the worked-out number, not the gauge\'s', I, 'pv.push({ met: pm, obs: pg.value,', "pv.push({ met: pm, obs: pe.p === 'mwe_output' ? designOutput(snapshot) : pg.value,"],
  ['only the worked-out number is graded (cold water: unmet beside a gauge that meets the row)', I, 'var pm = pg.met || (pe.p', "var pm = (pe.p !== 'mwe_output' && pg.met) || (pe.p"],
  ['the factor is not published', P2 + 'shell', "work_frac: typeof e.cd.work_frac === 'number'", "work_frac_x: typeof e.cd.work_frac === 'number'"],
  ['the water is blamed whenever OUTPUT is off the row (LOAD is not looked at)', I, "return a.op === '~' ? Math.abs(d - a.v) <= (a.tol != null ? a.tol : 1) + CW_NOISE_MWE : d >= a.v - CW_NOISE_MWE;", 'return true;'],
  ['the gauge noise is not allowed for', I, 'var CW_NOISE_MWE = 1;', 'var CW_NOISE_MWE = 0;'],
  ['an air leak is taken for warm water', I, "a.id === 'condenser_air_leak' ||", ''],
  ['the water is blamed for the condenser\'s whole loss, an air leak\'s included (the card before #969)', I, 'd = v / share;', 'd = v / cs.work_frac;'],
  ['the card\'s factor for the water drifts from the engine\'s', I, 'var CW_WORK_LOSS_PER_C = 0.003137;', 'var CW_WORK_LOSS_PER_C = 0.0025;'],
  ['a row that is met but waiting out its hold is blamed on the water', I, ' || self._predMet(v, a) ||', ' ||'],
  ['a change during the run is not explained', I, 'this._cwOffText(this.checklist) ||', ''],
  ['warm and cold are swapped in the words', I, "(warm ? 'low' : 'high')", "(warm ? 'high' : 'low')"],
  ['cold water is blamed for an OUTPUT that is short', I, "(warm ? v > a.v : v < a.v)) return false;\n      return a.op === '~' ? Math.abs(d - a.v) <= (a.tol != null ? a.tol : 1) + CW_NOISE_MWE : d >= a.v - CW_NOISE_MWE;", 'false) return false;\n      return true;'],
  ['cold water is never explained', I, 'if (now === want) return null;', 'if (now === want || !warm) return null;'],
  ['the line promises OUTPUT to a plant that makes none', I, 'cwFollows: !(meta && meta.cw_reset_mwe < CW_OUTPUT_MIN_MWE),', 'cwFollows: true,']
];

var rec = [];
runSuite(loadAll(null), rec, false);
var fail = rec.filter(function (r) { return !r.ok; }).length, pass = rec.length - fail;
if (fail > 0) {
  console.log('  ' + NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- a failing check fails in every mutant too.');
  process.exit(1);
}
console.log('\n  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
var blind = 0, sel = MUT.select(MUTATIONS.filter(function (m, i) { return ALL || i % 3 === PART; }));
sel.forEach(function (m) {
  var t = TEXT[m[1]];
  if (t.split(m[2]).length !== 2) { console.log('  ERROR   anchor not found exactly once: ' + m[0]); blind++; return; }
  var r2 = [];
  try { runSuite(loadAll({ file: m[1], text: t.split(m[2]).join(m[3]) }), r2, true); }
  catch (e) { r2.push({ name: 'threw ' + e.message, ok: false }); }
  var red = r2.filter(function (r) { return !r.ok; });
  if (!red.length) { blind++; console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0] + '  -- ' + red.length + ' red, first: ' + red[0].name);
});
loadAll(null);
console.log('  injection self-test: ' + (sel.length - blind) + '/' + sel.length + ' mutations caught' + (ALL ? '' : ' (of ' + MUTATIONS.length + ', part ' + 'ABC'[PART] + ')') +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  ' + NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
process.exit(blind > 0 ? 1 : 0);
