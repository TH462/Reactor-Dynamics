/* run_pwr2_h2.js — PRIMARY HYDROGEN (owner, 2026-12-11: "Why not add hydrogen or a simplified fudge?").
 *
 * ENGINE-DIRECT (the facade, no service). What it gates, each a mechanism, not a trajectory:
 *   1. the gas TAKES ROOM: hydrogen in the primary raises the total pressure, and its volume is
 *      nRT/P in the generator tubes first (pwr2_core gasAlloc, solved inside the pressure root);
 *   2. GAS MADE = PRIMARY + CONTAINMENT: oxide made above GEND-061's 1,200 degF onset enters the
 *      primary as 2 mol H2 per mol Zr, and what the PORV vents with its steam reaches the building;
 *   3. the BLANKET: with the pump stopped, gas in the tubes cuts the generator's conductance by its
 *      share of them; with the pump running it does not (forced flow sweeps it, declared);
 *   4. an OLD SAVE (no hydrogen fields) reads 0 in the primary and does not count oxide made before
 *      it as new gas; the healthy plant's corrosion hydrogen (cladding under the onset) is not gas;
 *   5. the building's hydrogen is what was VENTED, not every kilogram made.
 * Each check names its injection. Run: node test/run_pwr2_h2.js */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'engines', 'pwr', 'pwr_config.js'));
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
 'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine'
].forEach(function (f) { require(path.join(ROOT, 'engines', 'pwr2', f + '.js')); });
var P2 = globalThis.RD.pwr2, EN = P2.engine, DG = P2.damage, W = P2.water;
var DT = 0.02, M_H2 = 2.016, R_U = 8.31446, PSI = 145.038;
var pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
/* the PORV block valve SHUT unless a check opens it: the gas's pressure rise reaches the PORV setpoint, and
 * what it vents would leave the ledger the first checks read */
function mk() { var e = EN.createEngine({ initial_state: 'hot_full_power' }); EN.command(e, 'block_valve', false); EN.step(e, DT); return e; }
function run(e, s) { var ts; for (var i = 0; i < Math.round(s / DT); i++) ts = EN.step(e, DT); return ts; }
/* hydrogen is MADE over time, never dropped in at once: a 4 kg slug into a water-solid loop at power
 * moves the pressure root past pwr2_core's 2 MPa per-step jump limit and latches the plant held */
function feed(e, kmol, steps) { for (var i = 0; i < steps; i++) { e.dm.h2_rcs_kmol = (e.dm.h2_rcs_kmol || 0) + kmol / steps; EN.step(e, DT); } }
/* THE CLADDING HELD AT 2,372 degF (1,300 degC) — above GEND-061's 1,200 degF onset, so the damage
 * model's own Baker-Just law makes real oxide and the engine counts its hydrogen as gas. The damage
 * call is wrapped (the engine looks it up per step); the reactor and fuel are untouched. */
var DG_STEP = DG.stepDamage, FORCE_C = null;
DG.stepDamage = function (dm, dt, d) { return DG_STEP(dm, dt, FORCE_C === null ? d : Object.assign({}, d, { cladTemp_c: FORCE_C })); };
function oxidise(e, frac) { FORCE_C = 1300; var n = 0; while (e.dm.w_mg_cm2 < frac * DG.wMax(e.dm.geom) && n++ < 5000) EN.step(e, DT); FORCE_C = null; }
function node(e, id) { return e.sys.nodes.filter(function (n) { return n.id === id; })[0]; }

/* 1. THE GAS TAKES ROOM. 2 kmol (4.0 kg) into one of two identical plants, one step.
 * INJECTION: pwr2_core gasAlloc returning the full V0 for every node -> dP ~ 0 and no gas volume: red. */
(function () {
  var a = mk(), b = mk();
  for (var i = 0; i < 500; i++) EN.step(a, DT);
  feed(b, 2.0, 500);
  var dP = b.sys.P - a.sys.P, g = b.sys._gasReport, sg = node(b, 'sg_primary'), xo = node(b, 'crossover');
  var nOf = function (id, nd) { return g.byNode[id] * 1000 * b.sys.P / (R_U * (W.T_from_h(nd.h, b.sys.P) + 273.15)); };
  ck('4 kg of hydrogen made over 10 s raises the total pressure of an otherwise identical plant',
     dP > 0.05 && !b.sys.beyond_model, (dP * PSI).toFixed(1) + ' psi');
  /* INJECTION: drop the per-host cap (`g.caps`) in gasAlloc -> the crossover takes it all: red */
  ck('it fills the loop-seal gas space first (half the crossover), then the generator tubes, at nRT/P',
     g && Math.abs(g.byNode.crossover / (0.5 * xo.V0) - 1) < 1e-9 && g.byNode.sg_primary > 0 &&
     Object.keys(g.byNode).length === 2 &&
     Math.abs((nOf('crossover', xo) + nOf('sg_primary', sg)) / b.dm.h2_rcs_kmol - 1) < 0.01,
     g ? 'crossover ' + g.byNode.crossover.toFixed(3) + ' of ' + (0.5 * xo.V0).toFixed(3) + ' m3, tubes ' +
         (g.byNode.sg_primary || 0).toFixed(3) + ' m3' : 'no gas report');
})();

/* 2. GENERATED = PRIMARY + CONTAINMENT. Oxide jumped by hand (the damage model then reports the
 * hydrogen it implies), then the PORV held open for 60 s.
 * INJECTIONS: drop the generation line in pwr2_engine h2Account -> first red; drop the vent's
 * debit of the primary -> the closure red; drop the vent -> the building check red. */
(function () {
  var e = mk();
  var w0 = e.dm.w_mg_cm2;
  oxidise(e, 0.05);                             /* to 5 % of the cladding, at 2,372 degF */
  var rcs = ((e.dm.h2_rcs_kmol || 0) + (e.dm.h2_ctmt_kmol || 0)) * M_H2;   /* a safety may lift on the reaction heat */
  var expect = (e.dm.w_mg_cm2 - w0) * e.dm.geom.clad_surface_m2 / 100 * DG.H2_PER_ZR;
  ck('oxide made above the 1,200 degF onset enters the primary as 2 mol H2 per mol Zr', Math.abs(rcs / expect - 1) < 1e-6 && rcs > 1,
     rcs.toFixed(3) + ' kg vs ' + expect.toFixed(3));
  EN.command(e, 'block_valve', true); EN.command(e, 'porv_manual', true);
  run(e, 60);
  var r2 = (e.dm.h2_rcs_kmol || 0) * M_H2, c2 = (e.dm.h2_ctmt_kmol || 0) * M_H2;
  ck('the open PORV vents hydrogen to the building', c2 > 1e-3, c2.toFixed(4) + ' kg vented, ' + r2.toFixed(3) + ' kg left');
  ck('gas made = primary + containment, to a part in a million',
     Math.abs(r2 + c2 - e.dm.h2_gas_kg) < 1e-6 * e.dm.h2_gas_kg,
     (r2 + c2).toFixed(6) + ' vs ' + e.dm.h2_gas_kg.toFixed(6));
})();

/* 3. THE BLANKET — the Piston Model (NUREG/CR-5855 App. B-2.1). Pump stopped, 32 kg made over
 * 80 s (safeties vent some): gas at the SECONDARY temperature in the passive region, which takes
 * the outlet plenum + tubesheet (0.2035 of the tube bore) before it shortens the condensing length.
 * INJECTIONS: drop the blanket factor in pwr2_sg stepSG -> the UA check red; drop the pumpTripped
 * condition in h2Blanket -> the pump-on check red; drop the plenum allowance in h2Blanket -> the
 * Eq. B-3 check red; drop `T_over` in h2Room -> the secondary-temperature check red. */
(function () {
  var b = mk(), i;
  feed(b, 16.0, 4000);
  var gOn = b.sys._gasReport, VpOn = 0.2035 * node(b, 'sg_primary').V0;
  ck('with the pump running the gas blankets nothing, though it is in the tubes past the plenum',
     b._lastSr.blanket_frac === 0 && gOn.byNode.sg_primary > VpOn + 0.5,
     'blanket ' + b._lastSr.blanket_frac + ', tube gas ' + gOn.byNode.sg_primary.toFixed(2) + ' m3');
  var a = mk(); b = mk();
  EN.command(a, 'pump_trip'); EN.command(b, 'pump_trip');
  for (i = 0; i < 4000; i++) EN.step(a, DT);
  feed(b, 16.0, 4000);
  EN.step(a, DT); EN.step(b, DT);
  var g = b.sys._gasReport, sg = node(b, 'sg_primary'), V0 = sg.V0, Vp = 0.2035 * V0;
  var Tsec = W.T_sat(b.sg.P) + 273.15, Vgas = g.byNode.sg_primary + g.byNode.crossover;
  var Tnode = W.T_from_h(sg.h, b.sys.P) + 273.15;   /* the primary fluid it would otherwise take */
  ck('with the pump stopped the passive gas sits at the secondary temperature (Eq. B-2)',
     Math.abs(Vgas * 1000 * b.sys.P / (R_U * Tsec) / b.dm.h2_rcs_kmol - 1) < 1e-3 && Math.abs(Tnode - Tsec) > 2,
     'n from PV/RT_sec ' + (Vgas * 1000 * b.sys.P / (R_U * Tsec)).toFixed(3) + ' vs ' + b.dm.h2_rcs_kmol.toFixed(3) + ' kmol; secondary ' + (Tsec - 273.15).toFixed(1) + ' C, tube fluid ' + (Tnode - 273.15).toFixed(1) + ' C');
  var bl = b._lastSr.blanket_frac, ratio = b._lastSr.UA_kW_per_K / a._lastSr.UA_kW_per_K;
  var blExp = (g.byNode.sg_primary - Vp) / (0.9 * V0 - Vp);
  ck('the outlet plenum fills before the condensing length shortens (Eq. B-3)',
     bl > 0.1 && Math.abs(bl - blExp) < 0.005, 'blanket ' + bl.toFixed(3) + ' vs ' + blExp.toFixed(3) +
     ' (tube gas ' + g.byNode.sg_primary.toFixed(2) + ' m3, plenum ' + Vp.toFixed(2) + ')');
  /* RE-FORMED 2026-12-18 (#956): against b's OWN unblanketed conductance (U_eff x wet x area), not a's. Since #956 the gas
   * also breaks the siphon (pwr2_sources fluidShare), so b's loop flow -- and with it the primary film in U_eff -- is no longer
   * a's: MEASURED UA_b / UA_a 0.103 against 1 - blanket 0.644. The blanket is the AREA cut and is graded alone here.
   * INJECTION: drop the blanket factor in pwr2_sg stepSG -> red. */
  /* #956 critic round 1: the gas's EFFECT on the loop, on this fixture (pump stopped, 32 kg made over 80 s). Hydrogen in the
   * tubes is empty volume at the top of the loop (pwr2_sources fluidShare): it breaks the siphon, the loop flow falls, and the
   * primary film in U_eff falls with it, on top of the blanket's area cut. MEASURED 2026-12-18: UA_b / UA_a 0.103 (blanket alone
   * 0.644). Band 0.05-0.30 is that measurement with room either side, not a sourced figure.
   * INJECTION: fluidShare() returning 1 -> the pre-#956 ratio, near 1 - blanket, red. */
  ck('hydrogen in the tubes cuts the loop flow and the generator conductance far past the blanket (#956)',
     ratio > 0.05 && ratio < 0.30 && b.sys.mdot_loop < a.sys.mdot_loop,
     'UA_b / UA_a ' + ratio.toFixed(3) + ' (1 - blanket ' + (1 - bl).toFixed(3) + '), loop flow ' + b.sys.mdot_loop.toFixed(1) + ' vs ' + a.sys.mdot_loop.toFixed(1) + ' kg/s');
  var srB = b._lastSr, own = srB.UA_kW_per_K / (srB.U_eff * srB.wet_frac * b.sg.area);
  ck('and the generator\'s conductance falls by the blanketed share',
     Math.abs(own - (1 - bl)) < 0.02, 'UA / (U_eff x wet x area) ' + own.toFixed(3) + ' vs ' + (1 - bl).toFixed(3) + ' (UA_b / UA_a ' + ratio.toFixed(3) + ')');
})();

/* 4. AN OLD SAVE. A save holding 5 % oxide and no hydrogen fields, loaded with the cladding hot.
 * INJECTION: initialise `h2_gen_kg` to 0 instead of the damage model's current figure in h2Account
 * -> the old oxide's 4.7 kg appears as gas on the first hot step: red. */
(function () {
  var e = mk();
  e.dm.w_mg_cm2 = 0.05 * DG.wMax(e.dm.geom);
  var dm = JSON.parse(JSON.stringify(e.dm));
  delete dm.h2_gen_kg; delete dm.h2_rcs_kmol; delete dm.h2_ctmt_kmol; delete dm.h2_gas_kg;
  e.dm = dm;
  FORCE_C = 1300; var ts = EN.step(e, DT); FORCE_C = null;
  var w = (e.dm.h2_rcs_kmol || 0) * M_H2;
  ck('a save from before hydrogen reads 0 in the primary, and its old oxide is not new gas',
     w < 0.01 && ts.rcs_h2_kg !== undefined && ts.rcs_h2_kg < 0.01, w.toExponential(2) + ' kg after one hot step');
})();

/* 4b. THE HEALTHY PLANT'S CORROSION HYDROGEN IS NOT GAS: 600 s at full power, clad near 700 degF.
 * INJECTION: drop the onset condition in h2Account -> 0.07 mol in the primary: red. */
(function () {
  var e = mk(); run(e, 600);
  ck('ten minutes at full power puts no hydrogen gas in the primary (the cladding is under 1,200 degF)',
     !(e.dm.h2_rcs_kmol > 0) && !e.sys.gas && !e.sys._gasVol, e.dm.h2_rcs_kmol || 0);
})();

/* 5. THE BUILDING SEES WHAT WAS VENTED. Oxide made, nothing vented yet (PORV shut).
 * INJECTION: pwr2_true_state's ctmt_h2_pct back on the oxidation fraction -> red. */
(function () {
  var e = mk();
  oxidise(e, 0.05);
  var ts = EN.step(e, DT), ct = e._lastCtr, made = e.dm.h2_gas_kg / M_H2, nc = e.dm.h2_ctmt_kmol || 0;
  var air = ct.m_air / 28.97 + (ct.m_vapour_kg || 0) / 18.02;
  var fromLedger = 100 * nc / (air + nc), fromAll = 100 * made / (air + made);
  ck('the building holds what was vented, not every kilogram made',
     Math.abs(ts.ctmt_h2_pct - fromLedger) < 1e-9 && ts.rcs_h2_kg > 0.5 * made * M_H2 && fromAll > 2 * ts.ctmt_h2_pct,
     'building ' + ts.ctmt_h2_pct.toFixed(3) + ' % (all made would read ' + fromAll.toFixed(3) + ' %), primary ' + ts.rcs_h2_kg.toFixed(3) + ' kg');
})();

/* 6. SAVE/LOAD IN THE MIDDLE OF A GAS EVENT (the shell's pwr2-1.0 save). Pump stopped, 20 kg of
 * gas in the generator, saved, loaded into a fresh engine, both run 20 s.
 * INJECTION: drop `dm` from the shell's saveState body -> the loaded plant has no gas: red. */
['engines/load_mode.js', 'layers/control/control_kernel.js', 'layers/control/pwr_control.js',
 'engines/pwr/pwr_instruments.js', 'engines/pwr2/pwr2_shell.js'].forEach(function (f) { require(path.join(ROOT, f)); });
try { (function () {
  var SH = globalThis.RD.pwr2.shell || globalThis.RD.pwr2;
  var A = new SH.PWR2Engine({ initial_state: 'hot_full_power' });
  A.applyCommand({ action: 'close_block_valve' });
  A.eng.sys.pumpTripped || A.applyCommand({ action: 'set_rcp', running: false });
  for (var i = 0; i < 3000; i++) { A.eng.dm.h2_rcs_kmol = (A.eng.dm.h2_rcs_kmol || 0) + 10 / 3000; A.step(DT); }
  var sv = JSON.parse(JSON.stringify(A.saveState()));
  var B = new SH.PWR2Engine({ initial_state: 'hot_full_power' }); B.loadState(sv);
  var gB = B.eng.sys._gasReport, nB = B.eng.dm.h2_rcs_kmol;
  for (i = 0; i < 1000; i++) { A.step(DT); B.step(DT); }
  ck('a save taken mid gas event loads with its gas and continues bit-exact (20 s)',
     nB > 4 && gB && gB.V_m3 > 0.5 && A.eng.sys.P === B.eng.sys.P && A.eng.dm.h2_rcs_kmol === B.eng.dm.h2_rcs_kmol &&
     A.eng._lastSr.blanket_frac === B.eng._lastSr.blanket_frac,
     (nB * M_H2).toFixed(2) + ' kg at load, gas ' + (gB ? gB.V_m3.toFixed(2) : '-') + ' m3; dP after 20 s ' +
     ((A.eng.sys.P - B.eng.sys.P) * PSI).toExponential(1) + ' psi');
})(); } catch (err) { ck('a save taken mid gas event loads with its gas and continues bit-exact (20 s)', false, 'threw: ' + err.message); }

console.log('\n  run_pwr2_h2: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail ? 1 : 0);
