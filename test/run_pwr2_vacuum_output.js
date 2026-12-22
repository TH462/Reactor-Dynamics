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
  ['the reset is silent', S, 'cw_reset_c: cwBack });', 'cw_reset_c: null });'],
  ['the reset line is lost in a save', I, 'cw_reset_c: this.checklist.cwResetC,', 'cw_reset_c: null,'],
  ['the reset line never comes down', I, '      c.cwResetC = null;   // #968', ''],
  ['the line is said on every start', S, 'Math.abs(cs.cw_inlet_temp_c - d) < 0.01) return null;', 'false) return null;']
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
