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
  var dP = b.sys.P - a.sys.P, g = b.sys._gasReport, sg = node(b, 'sg_primary');
  var Vexp = b.dm.h2_rcs_kmol * R_U * (W.T_from_h(sg.h, b.sys.P) + 273.15) / (1000 * b.sys.P);
  ck('4 kg of hydrogen made over 10 s raises the total pressure of an otherwise identical plant',
     dP > 0.05 && !b.sys.beyond_model, (dP * PSI).toFixed(1) + ' psi');
  ck('and sits in the generator tubes first, at nRT/P',
     g && g.byNode.sg_primary && Math.abs(g.byNode.sg_primary / Vexp - 1) < 0.01 && Object.keys(g.byNode).length === 1,
     g ? g.byNode.sg_primary.toFixed(3) + ' m3 vs ' + Vexp.toFixed(3) : 'no gas report');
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

/* 3. THE BLANKET. INJECTION: drop the blanket factor in pwr2_sg stepSG -> the pump-off check red;
 * drop the pumpTripped condition in pwr2_engine h2Blanket -> the pump-on check red. */
(function () {
  var a = mk(), b = mk();
  for (var i = 0; i < 500; i++) EN.step(a, DT);
  feed(b, 3.0, 500);
  ck('with the pump running the gas blankets nothing', b._lastSr.blanket_frac === 0, b._lastSr.blanket_frac);
  EN.command(a, 'pump_trip'); EN.command(b, 'pump_trip');
  EN.step(a, DT); EN.step(b, DT); EN.step(a, DT); EN.step(b, DT);
  var bl = b._lastSr.blanket_frac, ratio = b._lastSr.UA_kW_per_K / a._lastSr.UA_kW_per_K;
  ck('with the pump stopped the tubes it fills stop exchanging: conductance falls by its share',
     bl > 0.1 && Math.abs(ratio - (1 - bl)) < 0.02, 'blanket ' + bl.toFixed(3) + ', UA ratio ' + ratio.toFixed(3));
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

console.log('\n  run_pwr2_h2: ' + pass + ' passed, ' + fail + ' failed  (' + (pass + fail) + ' checks)');
process.exit(fail ? 1 : 0);
