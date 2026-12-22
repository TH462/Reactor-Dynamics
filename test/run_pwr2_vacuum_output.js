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
 *   9. The reset raises no false prerequisite: the check waits 60 s for OUTPUT to follow, then runs. And a player
 *      who moves the water during a run is told, warm or cold, while the step waits on OUTPUT.
 * NOT COVERED: the drawn card (ui/app.js paints checklist.cw_reset_notice).
 * Run: node test/run_pwr2_vacuum_output.js
 */
'use strict';
var fs = require('fs'), path = require('path'), crypto = require('crypto');
var MUT = require('./mut_flags.js');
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

  /* NO FALSE PREREQUISITE. `early` presses the check-off 10 s in, which takes the card line down: the wait must not end with it. */
  function entry(ic, early, save) {
    var s = mk(ic); cw(s, 85); to(s, 200);
    s.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_hold_power' });
    var r = { bad: 0, seen: 0, msg: 0, t: null }, x, t0 = s.simTime, did = false;
    while (s.simTime < t0 + 120) {
      x = s.tick();
      if (!did && s.simTime >= t0 + 10) {
        did = true;
        if (early) s.handleCommand({ action: 'checklist_check' });
        if (save) { var j = JSON.parse(JSON.stringify(s.saveState())); s = mk(ic); s.loadState(j); s.running = true; s.timeAcceleration = 10; }
        continue;
      }
      var p = x.instructor.checklist.preconditions;
      if (p) { r.seen++; if (r.t === null) r.t = s.simTime - t0; r.last = p; if (!p[0].met) r.bad++; }
      if (/does not match all of its starting conditions/.test(x.instructor.message || '')) r.msg++;
    }
    return r;
  }
  [['', false, false], [', first check-off at 10 s', true, false], [', saved and loaded at 10 s', false, true]].forEach(function (c) {
    var e = entry('full_power_fresh', c[1], c[2]);
    ck('hold power from 85 degF water publishes no unmet prerequisite and no "may not work from here" message' + c[0],
       e.bad === 0 && e.msg === 0 && e.seen > 50, e.seen + ' reads, ' + e.bad + ' with OUTPUT unmet, ' + e.msg + ' with the message');
  });
  var g = entry('hot_full_power', false, false);
  ck('and a prerequisite that is really unmet (boron under 800 ppm) is still reported, from 60 s', g.last && g.last[0].met && !g.last[1].met && g.msg > 0 && g.t >= 60 && g.t < 65,
     'first read at ' + (g.t === null ? 'never' : g.t.toFixed(1) + ' s') + ', message on ' + g.msg + ' ticks');

  /* THE PLAYER MOVES THE WATER DURING THE RUN */
  function line(x) { var n = x.instructor.checklist.cw_reset_notice; return n ? n.learning + '|' + n.industry : null; }
  function twice(t) { return t + '|' + t; }
  var m1 = start(85); cw(m1.s, 77); var L1 = line(to(m1.s, m1.s.simTime + 30));
  ck('77 degF water under an unmet OUTPUT row: the card says so', L1 === twice('The water temperature on the CONDENSER COOLING card is 77 °F, so OUTPUT reads low. Set it to 50 °F.'), L1);
  cw(m1.s, 50); m1.s.handleCommand({ action: 'checklist_check' });
  ck('and stops when the water is back at 50 degF', line(m1.s.tick()) === null);
  var m2 = mk('hot_full_power'); m2.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_raise_power' }); var x2 = to(m2, 5), k2 = 0;
  while (x2.instructor.checklist.step_index < x2.instructor.checklist.step_total - 1 && k2++ < 40) x2 = m2.handleCommand({ action: 'checklist_check' });
  cw(m2, 35); var L2 = line(to(m2, 60));
  ck('35 degF water over raise power\'s last row (OUTPUT 100 MW, 1 either way): the card says OUTPUT reads high', L2 === twice('The water temperature on the CONDENSER COOLING card is 35 °F, so OUTPUT reads high. Set it to 50 °F.'), L2);
  /* the same row (it takes 1 MW either way, so cold water CAN hold it) with LOAD cut to 90 */
  m2.handleCommand({ action: 'set_load_target', mwe: 90, immediate: true }); var x3 = to(m2, 120), r3 = x3.instructor.checklist.accs.some(function (a) { return !a.met; });
  ck('cold water with OUTPUT short for another reason (LOAD 90) is not blamed', r3 && line(x3) === null && x3.instruments.mwe_output < 99, x3.instruments.mwe_output.toFixed(1) + ' MWe');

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
  ['the prerequisites are checked at once after a reset', I, '!(c.cwSettleT != null && simTime < c.cwSettleT)', 'true'],
  ['the prerequisites are never checked after a reset', I, 'simTime < c.cwSettleT)', 'true)'],
  ['the wait ends with the first check-off', I, '(c.cwSettleT != null &&', '(c.cwResetC != null && c.cwSettleT != null &&'],
  ['the wait is lost in a save', I, 'cw_settle_t: this.checklist.cwSettleT,', 'cw_settle_t: null,'],
  ['a change during the run is not explained', I, 'this._cwOffText(this.checklist) ||', ''],
  ['warm and cold are swapped in the words', I, "(warm ? 'low' : 'high')", "(warm ? 'high' : 'low')"],
  ['cold water is blamed for an OUTPUT that is short', I, '(warm ? v < a.v : v > a.v)', 'true'],
  ['cold water is never explained', I, 'if (now === want) return null;', 'if (now === want || !warm) return null;'],
  ['the line promises OUTPUT to a plant that makes none', I, 'cwFollows: !(meta && meta.cw_reset_mwe < CW_OUTPUT_MIN_MWE),', 'cwFollows: true,']
];

var rec = [];
runSuite(loadAll(null), rec, false);
var fail = rec.filter(function (r) { return !r.ok; }).length, pass = rec.length - fail;
if (fail > 0) {
  console.log('  run_pwr2_vacuum_output: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- a failing check fails in every mutant too.');
  process.exit(1);
}
console.log('\n  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
var blind = 0, sel = MUT.select(MUTATIONS);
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
console.log('  injection self-test: ' + (sel.length - blind) + '/' + sel.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_vacuum_output: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
process.exit(blind > 0 ? 1 : 0);
