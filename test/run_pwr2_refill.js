/* run_pwr2_refill.js -- INJECTION REACHES THE CORE, AND EARLIER IS NEVER WORSE (2026-12-10).
 *
 * The plant is the TMI-2 meltdown's, saved with the pumps off and the core about to uncover
 * (test/fixtures/pwr2_stalled_meltdown.json). Injection is restarted as the cladding passes each of
 * a ladder of temperatures, the block valve shut ten seconds later, and the fuel either survives or
 * does not. Engine-direct: no instructor, no speed, so what is graded is the plant.
 *
 * THE INVARIANT IS MONOTONICITY, not a number: a press EARLIER than one that saves the fuel is never
 * lost. Before the boundary term was put into Layer 3's junction walk it was lost, saved, lost, saved:
 * 900 lost, 1,000 saved, 1,100 and 1,200 lost, 1,300 saved, 1,400 lost, 1,500 saved. With the
 * accumulators isolated every press from 932 up was lost.
 *
 * The EDGE is the model's and is not a claim about a real plant: asserted only to lie INSIDE the ladder
 * and to stay put, within a rung, at half the time step -- an edge that moves with the step is not a
 * property of anything. MEASURED 2026-12-14 (lane/fab, #140): 1,300 saved, 1,500 lost, at 0.02 and 0.01 s.
 * It moved up two rungs when the high-head train became the two pumps Ginna's minimum safeguards run
 * (pwr2_eccs.js HHSI_PUMPS = 2): twice the injected flow quenches the rods sooner after the press.
 * ADJUDICATED (HR10, Hard Rule 10), MEASURED: the same ladder with the train held to one pump's flow
 * (hhsiAvail 0.5) reproduces the old pattern exactly -- 700 saved (peak 1,505), 900 saved (1,969),
 * 1,100 lost, at 0.02 s and 0.01 s -- so the move is the pump count and nothing else. Two pumps: 700
 * -> 1,091, 900 -> 1,424, 1,100 -> 1,620, 1,300 -> 1,848, 1,500 lost. No cold-leg break here, so the
 * spilling line (#140 M1) does not apply.
 * It was 900 / 1,100 on one pump (2026-12-11), and 1,900 / 2,100 while an uncovered rod still leaked heat to a saturated coolant through the
 * unsourced 10 W/m2K floor; with that gone the rods heat ADIABATICALLY until the injected water reaches
 * them -- [sourced] Ginna UFSAR ch15 (ML20339A101) §15.6.4.2.3.4: "The hot assembly continues to
 * experience a nearly adiabatic heatup as the lower plenum fills with ECCS water". Measured on two
 * pumps, the cladding climbs a further ~400-550 degF after the press (700 -> peak 1,091; 1,300 -> 1,848).
 *
 * Run: node test/run_pwr2_refill.js  [--no-mutations]
 */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
/* RE-ANCHORED 2026-12-28 (#970), ADJUDICATED (HR10): below half inventory the flows no longer come from Layer 3's walk but from the ring
 * solve, so the walk's boundary term can no longer strand this injection (its mutant saves 1,100 now; run_pwr2_loop still catches
 * it). The solve carries the same term, and that is what is taken out here. */
var ANCHOR = 'R.bnd[A] += dt * s.mdot;', MUTANT = 'if (s.mdot < 0) R.bnd[A] += dt * s.mdot;';

function boot(mutate) {
  ['engines/load_mode', 'engines/pwr/pwr_config', 'layers/control/control_kernel', 'layers/control/pwr_control',
   'engines/pwr/pwr_instruments'].forEach(function (f) { require(path.join(ROOT, f + '.js')); });
  ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics', 'pwr2_fuel', 'pwr2_reactor',
   'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief', 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw',
   'pwr2_damage', 'pwr2_protection', 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
   'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'].forEach(function (f) {
    var p = path.join(ROOT, 'engines', 'pwr2', f + '.js');
    if (f !== 'pwr2_core' || !mutate) { require(p); return; }
    var s = fs.readFileSync(p, 'utf8');
    if (s.indexOf(ANCHOR) === -1) { console.log('ANCHOR MISSING'); process.exit(3); }
    (0, eval)(s.split(ANCHOR).join(MUTANT));
  });
  /* THE RIG KEEPS THE RELIEF VALVE ITS FIXTURE WAS SAVED WITH (Ginna's, before #933 fitted one 1/3.6 the size): what is graded is
   * Layer 3's junction walk under a fast heat-up. On the smaller valve the fuel fails by oxidation at 2,092 degF, so the 2,100
   * rung is never pressed, and the injection below goes blind (measured 2026-12-10). */
  globalThis.RD.pwr2.pressurizer.RELIEF.auto_area_frac = 1;
  return globalThis.RD.pwr2;
}
var FIX = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'pwr2_stalled_meltdown.json'), 'utf8')).engine;

/* press_f null = never pressed. -> { saved, peak, pressed } */
function ride(P, press_f, dt, noAcc) {
  var e = new P.shell.PWR2Engine({ initial_state: 'hot_full_power' });
  e.loadState(JSON.parse(JSON.stringify(FIX)));
  if (noAcc) e.eng.ec.acc.valve_open = false;
  var t0 = e.eng.sys.simTime, t = 0, press = null, shut = false, mx = 0, mt = 0;
  while (t < 5400) {
    var c = e._ts.clad_temp_c * 1.8 + 32;
    if (press === null && press_f !== null && c > press_f) { e.applyCommand({ action: 'set_hpi', active: true }); press = t; }
    if (press !== null && !shut && t - press >= 10) { e.applyCommand({ action: 'close_block_valve' }); shut = true; }
    e.step(dt); t = e.eng.sys.simTime - t0; c = e._ts.clad_temp_c * 1.8 + 32;
    if (c > mx) { mx = c; mt = t; }
    if (e._ts.fuel_damaged) return { saved: false, peak: mx, pressed: press !== null };
    if (press !== null && t - press > 240 && mt < t - 240 && c < mx - 150 && c < 1400) break;
  }
  return { saved: true, peak: mx, pressed: press !== null };
}
var LADDER = [700, 900, 1100, 1300, 1500, 1700, 1900];   // 1,700 added 2026-12-23: 1,500 to 1,900 was a wide bracket
if (process.argv[2] === '--mutant-ride') {
  var MP = boot(true);
  MP.sources.DRAIN.v_coef = 0;   /* see the check */
  console.log('MUTANT ' + JSON.stringify([1100].map(function (f) { return ride(MP, f, 0.02, true).saved; })));
  process.exit(0);
}

var P = boot(false), pass = 0, fail = 0;
function ckT(name, ok, note) { if (ok) pass++; else fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + name + '  -- ' + note); }
function backward(saves) {          /* index of a lost press that a LATER press saves, or -1 */
  for (var i = 0; i < saves.length; i++) if (!saves[i] && saves.slice(i + 1).some(Boolean)) return i;
  return -1;
}
function show(R) { return R.map(function (r, i) { return LADDER[i] + (r.saved ? ' saved (' + r.peak.toFixed(0) + ')' : ' LOST'); }).join(', '); }

console.log('\nINJECTION RESTARTED IN THE HEAT-UP  [peak cladding, degF]');
var A = LADDER.map(function (f) { return ride(P, f, 0.02); }), sv = A.map(function (r) { return r.saved; });
ckT('every press was made (the cladding did reach each temperature)', A.every(function (r) { return r.pressed; }), show(A));
ckT('NO EARLIER PRESS IS LOST WHERE A LATER ONE SAVES', backward(sv) === -1, backward(sv) === -1 ? 'one edge' : LADDER[backward(sv)] + ' degF lost below a saved press');
/* GRADED WITH THE ACCUMULATORS ISOLATED since 2026-12-23, ADJUDICATED (HR10). With them in, pressed at 1,200 degF the peak is 1,527
 * against 1,706 for a press at 1,100 (1,527 and 1,707 at half the time step), because the later press comes at a lower pressure and the
 * accumulators inject as well. Isolated, the same ladder rises: 1,273 1,515 1,737 1,903 at 700 / 900 / 1,100 / 1,200. The claim is the pumps'.
 * The last rung was 1,300 until the steel's sourced thickness: it peaked at 2,176, 24 degF under the 2,200 that counts as lost, and is lost now
 * (2,200; the same at 0.01 s). The pressurizer's shell does it, not the vessel's: the fixture's save carries the vessel it was made with. */
var AI = [700, 900, 1100, 1200].map(function (f) { return ride(P, f, 0.02, true); });
ckT('...and by the pumps alone (accumulators isolated), waiting longer never leaves the cladding cooler at its peak',
    AI.every(function (r, i) { return r.saved && (!i || r.peak > AI[i - 1].peak - 5); }), 'peaks ' + AI.map(function (r) { return r.peak.toFixed(0); }).join(' '));
var e0 = sv.indexOf(false);
/* PINNED to the measured pattern (critic round 1 M1, 2026-12-11): "any one edge" let the edge wander two rungs unseen. */
/* MOVED ONE RUNG DOWN 2026-12-18 (#956): 1,300 is now lost. ADJUDICATED (HR10): the vessel manometer's flow, which carries the
 * injected water from the downcomer into the core, used to be read as circulating froth, so `froth_flow` called the core covered
 * once that flow passed 3 % of rated, before the water had filled it; now the core's own void decides (pwr2_sources circShare).
 * The later re-wet is the fix working: Ginna UFSAR ch15 §15.6.4.2.3.4, "The hot assembly continues to experience a nearly
 * adiabatic heatup as the lower plenum fills with ECCS water". MEASURED: 700 saved (1,252), 900 (1,603), 1,100 (1,861), 1,300 lost. */
/* MOVED TWO RUNGS UP 2026-12-23, ADJUDICATED by commit: the surge line carries heat both ways (bbe77949). A cold outsurge used to
 * arrive in the hot leg at the hot leg's own heat, up to 135 MJ from nowhere in a loss of coolant; without it the core is cooler and
 * the pressure lower, so the accumulators reach it. The steel slices move no rung (held tree 1,839 at 1,500, with them 1,835). */
ckT('THE EDGE IS WHERE IT WAS MEASURED: 700 to 1,500 degF saved, 1,700 and 1,900 lost', sv.join() === 'true,true,true,true,true,false,false', show(A));
var never = ride(P, null, 0.02);
ckT('with no press at all the fuel IS damaged', !never.saved, 'peak ' + never.peak.toFixed(0));
var fLo = 1500, fHi = 1700;   /* pinned: the two rungs either side of the 0.02 s edge (M1; moved 900/1100 -> 1300/1500 by #140; 1100/1300 by #956) */
var h1 = ride(P, fLo, 0.01), h2 = ride(P, fHi, 0.01);
ckT('the edge is the same at HALF the time step: 1,500 degF saved, 1,700 lost at 0.01 s', h1.saved && !h2.saved, '0.01 s: ' + fLo + ' ' + (h1.saved ? 'saved' : 'LOST') + ', ' + fHi + ' ' + (h2.saved ? 'saved' : 'lost'));
var n5 = ride(P, 1300, 0.02, true);
/* the third term is what the plant before 2026-12-23 fails: it lost 1,300 with the accumulators too */
ckT('injection alone does it up to 1,200 degF; above, it takes the accumulators too (1,300 is saved with them and lost without)', AI[3].saved && !n5.saved && sv[3], '1,200 peak ' + AI[3].peak.toFixed(0) + ', 1,300 ' + (n5.saved ? 'saved' : 'lost') + ' without, ' + (sv[3] ? 'saved' : 'lost') + ' with');

if (process.argv.indexOf('--no-mutations') === -1) {
  var out = cp.execFileSync(process.execPath, [__filename, '--mutant-ride'], { encoding: 'utf8' }), m = /MUTANT (.*)/.exec(out);
  var ms = m ? JSON.parse(m[1]) : null;
  /* graded with the accumulators isolated, where the term is the whole difference: lost on six of six one-ulp-off maths libraries. Not on
   * whether the full ladder goes backward, which is the platform's last bit (one of four such libraries went forward). */
  /* RUNG MOVED 900 -> 1100 2026-12-21 (#947), ADJUDICATED (HR10), MEASURED: the driven-core dryout law credits the vapour a circulating
   * flow carries past a dry length, and the mutant's restart circulates -- mutant, isolated: 700 saved (1,342), 900 saved (1,619), 1,100
   * LOST (2,200); before #947 900 was lost (2,200). The clean run, isolated, saves 1,100 at 1,925 (the check above), so 1,100 is the rung
   * where the term is still the whole difference. */
  /* WITH THE COLD LEG'S DRAIN OFF, BOTH RIDES, 2026-12-23 (#946), ADJUDICATED (HR10), MEASURED: a stalled cold leg now drains to the
   * vessel by gravity, and that carries in the very water the mutant strands: with the drain the mutant saves 900 to 1,300 (1,100 at
   * 1,718), so on this plant the term no longer decides the core. It is still what puts the injection into the junction flows
   * (run_pwr2_loop, ring closure). Drain off, isolated: clean 900 / 1,100 / 1,200 saved (1,516, 1,740, 1,905), mutant 900 saved,
   * 1,100 and 1,200 lost, the same at 0.01 s. */
  var D = P.sources.DRAIN, v0 = D.v_coef; D.v_coef = 0;
  var twin = ride(P, 1100, 0.02, true); D.v_coef = v0;
  ckT('INJECTION: with the cold leg not draining and the accumulators isolated, 1,100 degF is saved, and LOST when the ring solve leaves the injected water out of its node',
      twin.saved && !!ms && ms.join() === 'false', 'clean ' + (twin.saved ? 'saved, peak ' + twin.peak.toFixed(0) : 'LOST') + '; ' + out.trim());
}
console.log('  run_pwr2_refill: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail ? 1 : 0);
