/* run_pwr2_feed_bleed.js — #140: last-resort bleed and feed keeps the core covered.
 *
 * FULL STACK (SimulationService + control + PWR2), advanceCycles at 60x, never svc.start().
 * IC hot_full_power, seed 42. At t = 60 s: loss_of_feedwater + afw_failure (no feed of any kind).
 *
 * THE PROCEDURE (Ginna FR-H.1 shape, ML102320408 JPM): when the steam generator is nearly dry,
 * trip the reactor, stop the RCP (step 4), start safety injection, open the block valve and the
 * relief valve. Ginna's criterion is "S/G level - WIDE RANGE GREATER THAN 50 inches"; that has no
 * sourced mapping to this plant's wide-range %, so the ride uses 10 % — UNVERIFIED as a mapping,
 * and the late side of what the scoping measured (inbox/SCEN4_PLAN.md item 2).
 *
 * WHAT IS ASSERTED, and why it is the outcome the source supports: Ginna's Technical Specification
 * Bases (ML20339A221, B 3.4.11): "The PORVs may also be used for feed and bleed core cooling in
 * the case of multiple equipment failure events ... such as a total loss of feedwater and
 * auxiliary feedwater". The JPM's critical task frames the alternative: failure to restore feed
 * leaves the crew "to rely upon the lower-priority action of having to initiate RCS Bleed and
 * Feed to minimize the possibility of core uncovery". So: bleed and feed must keep the core
 * covered, and doing nothing must not.
 *
 * THE INJECTION (always run, a child process): the high-head train back to ONE pump — the defect
 * #140 found (pwr2_eccs.js HHSI_PUMPS). The same ride must then uncover the core, or the
 * "covered" check is not looking at the term that decides it.
 */
'use strict';
var path = require('path'), fs = require('fs'), vm = require('vm'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var MUTANT = process.env.FB_MUTANT === 'one_pump';
global.window = global;
function load(rel, patch) {
  var p = path.join(ROOT, rel), src = fs.readFileSync(p, 'utf8');
  if (patch) { if (src.indexOf(patch[0]) < 0) throw new Error('mutation anchor missing: ' + patch[0]); src = src.replace(patch[0], patch[1]); }
  vm.runInThisContext(src, { filename: p });
}
load('engines/load_mode.js');
load('engines/pwr/pwr_config.js');
load('layers/control/control_kernel.js');
load('layers/control/pwr_control.js');
load('engines/pwr/pwr_instruments.js');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
 'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
].forEach(function (f) {
  load('engines/pwr2/' + f + '.js', MUTANT && f === 'pwr2_eccs' ? ['var HHSI_PUMPS = 2;', 'var HHSI_PUMPS = 1;'] : null);
});
load('layers/simulation_service.js');
load('layers/instructor_layer.js');
var RD = globalThis.RD;

function F(c) { return c * 1.8 + 32; }
function psig(mpa) { return mpa * 145.038 - 14.7; }
function mmss(t) { return t == null ? 'never' : Math.floor(t / 60) + ':' + ('0' + Math.round(t % 60)).slice(-2); }

/* one ride; bf = wide-range % that starts bleed and feed, or null for hands off */
function ride(bf, minutes) {
  var s = new RD.SimulationService({ seed: 42 });
  s.selectPlant('pwr2', 'hot_full_power', null); s.attentionStops = false; s.timeAcceleration = 60;
  var sn = s.advanceCycles(1);
  while (s.simTime < 60) sn = s.advanceCycles(1);
  var t0 = s.simTime;
  s.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater', severity: 1 });
  s.handleCommand({ action: 'inject_failure', failure_id: 'afw_failure', severity: 1 });
  var r = { go: null, unc: null, minInv: 1e9, maxClad: 0, maxCladAfter: 0, hpiAt1000: null, dry: null };
  while (s.simTime - t0 < minutes * 60) {
    sn = s.advanceCycles(1);
    var w = sn.true_state, t = s.simTime - t0;
    if (bf !== null && r.go === null && w.sg_level_wide_pct < bf) {
      r.go = t;
      s.handleCommand({ action: 'scram' });
      s.handleCommand({ action: 'set_rcp', running: false });
      s.handleCommand({ action: 'set_hpi', active: true });
      s.handleCommand({ action: 'open_block_valve' });
      s.handleCommand({ action: 'open_porv_manual' });
    }
    if (r.dry === null && w.sg_level_wide_pct <= 1) r.dry = t;
    if (r.unc === null && w.core_uncovered_frac > 0) r.unc = t;
    r.minInv = Math.min(r.minInv, w.core_inventory_pct);
    r.maxClad = Math.max(r.maxClad, F(w.clad_temp_c));
    if (t > 600) r.maxCladAfter = Math.max(r.maxCladAfter, F(w.clad_temp_c));
    if (w.model_held) break;
  }
  return r;
}

if (MUTANT) { console.log('RESULT ' + JSON.stringify(ride(10, 100))); process.exit(0); }

var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

console.log('PWR2 — last-resort bleed and feed on a loss of all feedwater (#140), full stack, seed 42');
var A = ride(10, 100);
ck('bleed and feed starts at 10 % wide range', A.go !== null, 'at ' + mmss(A.go));
ck('bleed and feed keeps the core covered for 100 min: never uncovered, inventory >= 75 %, cladding no hotter than at power after the first 10 min',
   A.unc === null && A.minInv >= 75 && A.maxCladAfter < 700,
   'uncovered ' + mmss(A.unc) + ', inventory floor ' + A.minInv.toFixed(1) + ' %, peak clad after 10 min ' + A.maxCladAfter.toFixed(0) + ' degF');

var H = ride(null, 150);
ck('hands off, the same loss of feed heats the core: cladding past 1000 degF (538 degC) inside 150 min — the procedure is the difference',
   H.maxClad > 1000 && H.minInv < 40,
   'peak clad ' + H.maxClad.toFixed(0) + ' degF, inventory floor ' + H.minInv.toFixed(1) + ' %, SG dry ' + mmss(H.dry));

/* INJECTION — the high-head train back to one pump, same ride, separate process */
var out = cp.execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { FB_MUTANT: 'one_pump' }), encoding: 'utf8', maxBuffer: 1 << 24 });
var m = /RESULT (\{.*\})/.exec(out), M = m ? JSON.parse(m[1]) : null;
ck('INJECTION: with ONE high-head pump (the pre-#140 plant) the same bleed and feed uncovers the core — the covered check sees the term that decides it',
   M !== null && M.unc !== null && M.minInv < 60,
   M ? 'uncovered ' + mmss(M.unc) + ', inventory floor ' + M.minInv.toFixed(1) + ' %, peak clad ' + M.maxClad.toFixed(0) + ' degF' : 'mutant produced no result');

console.log('run_pwr2_feed_bleed: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail ? 1 : 0);
