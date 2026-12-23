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
 * ALSO at 30 % and 3 % wide range and on seed 7 (critic M2), and every ride must REACH its horizon unheld:
 * `if (w.model_held) break` alone let a held plant pass the covered check on the minutes before the hold.
 *
 * THE INJECTIONS (always run, child processes): the model hold forced at 5 min (the reach check reddens), and the high-head train back to ONE pump — the defect
 * #140 found (pwr2_eccs.js HHSI_PUMPS). The same ride must then uncover the core, or the
 * "covered" check is not looking at the term that decides it.
 */
'use strict';
var path = require('path'), fs = require('fs'), vm = require('vm'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var MUTANT = process.env.FB_MUTANT === 'one_pump', HELD_MUTANT = process.env.FB_MUTANT === 'held', AFW_MUTANT = process.env.FB_MUTANT === 'afw_ok';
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
function ride(bf, minutes, seed) {
  var s = new RD.SimulationService({ seed: seed || 42 });
  s.selectPlant('pwr2', 'hot_full_power', null); s.attentionStops = false; s.timeAcceleration = 60;
  var sn = s.advanceCycles(1);
  while (s.simTime < 60) sn = s.advanceCycles(1);
  var t0 = s.simTime;
  s.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater', severity: 1 });
  if (!AFW_MUTANT) s.handleCommand({ action: 'inject_failure', failure_id: 'afw_failure', severity: 1 });
  var r = { go: null, unc: null, minInv: 1e9, maxClad: 0, maxCladAfter: 0, nAfter: 0, end: 0, held: false, hpiAt1000: null, dry: null };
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
    if (t > 600) { r.maxCladAfter = Math.max(r.maxCladAfter, F(w.clad_temp_c)); r.nAfter++; }
    r.end = t;
    /* INJECTION (critic M2): the plant latches its hold at 5 min -- the ride must then fail the reach check */
    if (HELD_MUTANT && t >= 300) s.engine.eng.sys.beyond_model = true;
    if (w.model_held) { r.held = true; break; }
  }
  return r;
}

if (AFW_MUTANT) { console.log('RESULT ' + JSON.stringify(ride(null, 100))); process.exit(0); }
if (MUTANT || HELD_MUTANT) { console.log('RESULT ' + JSON.stringify(ride(10, 100))); process.exit(0); }

var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }

console.log('PWR2 — last-resort bleed and feed on a loss of all feedwater (#140), full stack, seed 42');
var A = ride(10, 100);
ck('bleed and feed starts at 10 % wide range', A.go !== null, 'at ' + mmss(A.go));
ck('bleed and feed keeps the core covered for 100 min: never uncovered, inventory >= 75 %, cladding no hotter than at power after the first 10 min',
   A.unc === null && A.minInv >= 75 && A.maxCladAfter < 700 && A.maxCladAfter > 0,
   'uncovered ' + mmss(A.unc) + ', inventory floor ' + A.minInv.toFixed(1) + ' %, peak clad after 10 min ' + A.maxCladAfter.toFixed(0) + ' degF');

/* NOT HOLLOW (critic M2): a ride that latched the model hold broke out early and graded only the minutes before it */
function reached(R, min) { return !R.held && R.end >= min * 60 - 1 && R.nAfter > 0; }
ck('...and the ride reached 100 min unheld, with cladding samples after the first 10 min', reached(A, 100),
   'ended ' + mmss(A.end) + ', held ' + A.held + ', samples after 10 min ' + A.nAfter);
/* the other start points and the other seed (critic M2; MEASURED 2026-12-14 at ~13 s a ride): never uncovered */
[[30, 42], [3, 42], [10, 7]].forEach(function (c) {
  var R = ride(c[0], 100, c[1]);
  ck('bleed and feed at ' + c[0] + ' % wide range, seed ' + c[1] + ': covered for 100 min, reached unheld',
     R.go !== null && R.unc === null && R.minInv >= 75 && R.maxCladAfter < 700 && reached(R, 100),
     'start ' + mmss(R.go) + ', uncovered ' + mmss(R.unc) + ', inventory floor ' + R.minInv.toFixed(1) + ' %, peak clad after 10 min ' + R.maxCladAfter.toFixed(0) + ' degF, ended ' + mmss(R.end));
});
var H = ride(null, 150);
/* WHAT THIS CHECK IS FOR: the same accident WITHOUT the procedure must fail the very thing the procedure is graded on, or "bleed and feed keeps
 * the core covered" proves nothing. So it asserts the opposite of check 2, term by term: the core uncovers, the inventory falls under
 * its 75 % floor, and the cladding passes its 700 degF limit, with 100 degF (56 degC) to spare. It used to ask for 1,000 degF, a number the
 * ride happened to reach. MEASURED 2026-12-23, seeds 42 / 7: uncovered at 69:36 / 69:51, inventory floor 10.4 / 10.7 %, cladding 971 / 951 degF
 * (522 / 511 degC), 69:48 / 69:54, 10.6 % and 955 / 954 degF once the pressurizer lost heat (#855). It levels off there because the pressurizer
 * drains sooner and automatic charging comes on at about 110 min. INJECTION (below): aux feed left working, so the accident has no harm in it -> the check goes red. */
function harmed(R) { return R.unc !== null && R.minInv < 40 && R.maxCladAfter > 800; }
ck('hands off, the same loss of feed uncovers the core inside 150 min and heats the cladding past 800 degF (427 degC) — the procedure is the difference',
   harmed(H) && !harmed(A),
   'uncovered ' + mmss(H.unc) + ', peak clad ' + H.maxClad.toFixed(0) + ' degF, inventory floor ' + H.minInv.toFixed(1) + ' %, SG dry ' + mmss(H.dry));

/* INJECTION — the high-head train back to one pump, same ride, separate process */
var out = cp.execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { FB_MUTANT: 'one_pump' }), encoding: 'utf8', maxBuffer: 1 << 24 });
var m = /RESULT (\{.*\})/.exec(out), M = m ? JSON.parse(m[1]) : null;
ck('INJECTION: with ONE high-head pump (the pre-#140 plant) the same bleed and feed uncovers the core — the covered check sees the term that decides it',
   M !== null && M.unc !== null && M.minInv < 60,
   M ? 'uncovered ' + mmss(M.unc) + ', inventory floor ' + M.minInv.toFixed(1) + ' %, peak clad ' + M.maxClad.toFixed(0) + ' degF' : 'mutant produced no result');

var outH = cp.execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { FB_MUTANT: 'held' }), encoding: 'utf8', maxBuffer: 1 << 24 });
var mH = /RESULT (\{.*\})/.exec(outH), MH = mH ? JSON.parse(mH[1]) : null;
ck('INJECTION: the model hold forced at 5 min -- the reach check goes red (the covered check alone would pass hollow)',
   MH !== null && !reached(MH, 100) && MH.unc === null,
   MH ? 'ended ' + mmss(MH.end) + ', held ' + MH.held + ', samples after 10 min ' + MH.nAfter : 'mutant produced no result');

var outF = cp.execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { FB_MUTANT: 'afw_ok' }), encoding: 'utf8', maxBuffer: 1 << 24 });
var mF = /RESULT (\{.*\})/.exec(outF), MF = mF ? JSON.parse(mF[1]) : null;
ck('INJECTION: hands off with auxiliary feed working -- no harm, so the hands-off check goes red',
   MF !== null && !harmed(MF), MF ? 'uncovered ' + mmss(MF.unc) + ', peak clad after 10 min ' + MF.maxCladAfter.toFixed(0) + ' degF' : 'mutant produced no result');

console.log('run_pwr2_feed_bleed: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail ? 1 : 0);
