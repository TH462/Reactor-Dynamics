/* run_pwr2_core.js — Layer 2 gate for the PWR2 engine (#479).
 *
 * D5's ladder calls this the assertion that justifies the rewrite: "A closed loop of N nodes
 * with arbitrary initial enthalpies, no sources, no sinks: total mass constant, total energy
 * constant. If that cannot be made to pass, nothing above it is worth building."
 *
 * FOUR THINGS THAT WOULD MAKE THIS GATE HOLLOW, AND WHAT IS DONE ABOUT EACH:
 *
 *  1. MASS CONSERVATION IS A SMOKE TEST, NOT EVIDENCE. `M_total` is one integrated scalar and
 *     the solve forces the nodes to sum to it, so mass conservation is true BY CONSTRUCTION.
 *     D5 §6.2 says to label it as such. It is asserted, and labelled.
 *  2. ENERGY MUST BE INTERNAL ENERGY. On a rigid system U = SUM(m*h) - P*V is conserved and
 *     enthalpy is NOT — compression adds V*dP of flow work to SUM(m*h). A gate written on
 *     enthalpy would fail a correct solver and pass a wrong one.
 *  3. A CONSERVATION CHECK ON A PLANT WHERE NOTHING MOVES PASSES TRIVIALLY. D5 §1 demands a
 *     vacuity guard, so every conservation case asserts that the replay actually MOVED mass
 *     and enthalpy between nodes, and by how much.
 *  4. THE SUITE ITSELF CAN BE BLIND. Layer 0's injection self-test was hardened after an
 *     independent review found 11 holes in it; the same mechanism runs here.
 *
 * Run: node test/run_pwr2_core.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var LIB = path.join(__dirname, '..', 'engines', 'pwr2', 'pwr2_core.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');
require(path.join(__dirname, '..', 'engines', 'pwr2', 'pwr2_water.js'));
/* The table is loaded so this gate tests the PRODUCTION path. Testing the fallback while
 * shipping the table would gate a plant nobody runs. */
require(path.join(__dirname, '..', 'engines', 'pwr2', 'pwr2_vtable.js'));
var W = globalThis.RD.pwr2.water, VT = globalThis.RD.pwr2.vtable;

function loadFrom(src) {
  var root = { RD: { pwr2: { water: W, vtable: VT } } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.core;';
  return new Function('RD_ROOT', body)(root);
}

function runSuite(C, rec, quiet) {
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(48) +
      'got ' + got.toExponential(3) + ' want ' + want.toExponential(3) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }

  /* A closed ring of N nodes at ONE pressure with DIFFERENT enthalpies, flow going round. */
  function ring(n, P, hs, V) {
    var nodes = [];
    for (var i = 0; i < n; i++) nodes.push({ id: 'n' + i, V: V || 2.0, h: hs[i] });
    return C.createSystem({ nodes: nodes, P: P });
  }
  function ringFlows(sys, mdot) {
    var f = [], n = sys.nodes.length;
    for (var i = 0; i < n; i++) f.push({ from: 'n' + i, to: 'n' + ((i + 1) % n), mdot: mdot });
    return f;
  }

  /* ---- 1. CLOSED SYSTEM: mass and INTERNAL ENERGY conserved --------------------------- */
  if (!quiet) console.log('\nCLOSED SYSTEM  [D5 Layer 1 -- the assertion that justifies the rewrite]');
  [[5, 15.41, [1200, 1250, 1300, 1350, 1280]],
   [8, 7.00,  [900, 1000, 1100, 1150, 1050, 980, 1020, 1120]],
   [3, 1.00,  [500, 700, 640]]].forEach(function (cse) {
    var sys = ring(cse[0], cse[1], cse[2]);
    var M0 = C.totalMass(sys), U0 = C.internalEnergy(sys);
    var hSpread0 = Math.max.apply(null, sys.nodes.map(function (x) { return x.h; })) -
                   Math.min.apply(null, sys.nodes.map(function (x) { return x.h; }));
    var moved = 0, maxIter = 0, maxResid = 0;
    for (var k = 0; k < 400; k++) {
      var r = C.step(sys, 0.02, { flows: ringFlows(sys, 120) });
      moved += r.transfers;
      maxIter = Math.max(maxIter, r.iterations);
      maxResid = Math.max(maxResid, Math.abs(r.residual));
    }
    var tag = cse[0] + ' nodes @ ' + cse[1] + ' MPa';
    ck('mass conserved, ' + tag + '  [SMOKE TEST -- true by construction]',
       (C.totalMass(sys) - M0) / M0, 0, 1e-4, '(rel)');
    /* CONSERVATION AS A BUDGET, not machine precision — D5 §6.2 ruled this and said the number
     * was owed. Measured here for the first time: the drift is SUM(h_i*dm_i), the enthalpy
     * carried by mass redistribution the specified flows do not account for (99.7 % explained).
     * 5e-4 is a CEILING to be driven down by Layer 3's flow solve, NOT a tolerance to widen. */
    /* THE BUDGET IS PRESSURE-DEPENDENT, DELIBERATELY. One loose band would hide the fact that
     * the drift TRIPLES from 15.41 MPa to 1 MPa — and that degradation is not noise, it is
     * D2 §26.3's declared structural limit showing up as a number: "below roughly 1-2 MPa
     * PWR2 resolves the liquid/two-phase transition at the limit of its timestep". Banding each
     * regime separately keeps the limit measurable instead of absorbed. */
    var budget = cse[1] >= 10 ? 5e-4 : (cse[1] >= 5 ? 8e-4 : 1.2e-3);
    ck('INTERNAL ENERGY within the conservation budget (' + budget.toExponential(0) + '), ' + tag,
       (C.internalEnergy(sys) - U0) / Math.abs(U0), 0, budget, '(rel)');
    ck('closure residual after solve, ' + tag, maxResid / M0,
       0, cse[1] >= 5 ? 1e-5 : 5e-4, '(rel)');
    /* VACUITY GUARD (D5 §1): the replay must have MOVED something. */
    var hSpread1 = Math.max.apply(null, sys.nodes.map(function (x) { return x.h; })) -
                   Math.min.apply(null, sys.nodes.map(function (x) { return x.h; }));
    ckT('VACUITY GUARD: the replay moved mass and enthalpy, ' + tag,
        moved >= 400 && hSpread0 > 10 && hSpread1 < hSpread0 * 0.98,
        moved + ' transfers; enthalpy spread ' + hSpread0.toFixed(0) + ' -> ' + hSpread1.toFixed(0) +
        ' kJ/kg (mixing, as it must)');
    ckT('iterations stayed under the ruled cap, ' + tag, maxIter <= 8, 'max ' + maxIter);
  });

  /* ---- 2. HEAT IN AND OUT: energy accounted, not merely conserved -------------------- */
  if (!quiet) console.log('\nHEAT BALANCE  [energy must MOVE correctly, not just stay constant]');
  var sysH = ring(4, 15.41, [1250, 1250, 1250, 1250]);
  var U0h = C.internalEnergy(sysH), Q = 3000;            // kW into one node, out of another
  for (var k2 = 0; k2 < 200; k2++) {
    C.step(sysH, 0.02, { flows: ringFlows(sysH, 150), heats: { n0: Q, n2: -Q } });
  }
  ck('balanced heat in/out leaves U unchanged', (C.internalEnergy(sysH) - U0h) / Math.abs(U0h), 0, 5e-4, '(rel)');
  var sysQ = ring(4, 15.41, [1250, 1250, 1250, 1250]);
  var U0q = C.internalEnergy(sysQ);
  for (var k3 = 0; k3 < 200; k3++) C.step(sysQ, 0.02, { flows: ringFlows(sysQ, 150), heats: { n0: Q } });
  ck('net heat in raises U by Q*t within the budget', C.internalEnergy(sysQ) - U0q, Q * 200 * 0.02, 30.0, 'kJ');
  ckT('and it raised the pressure', sysQ.P > 15.41, sysQ.P.toFixed(3) + ' MPa');

  /* ---- 3. BOUNDARY MASS: sources and sinks are the ONLY thing that moves M_total ----- */
  if (!quiet) console.log('\nBOUNDARY MASS  [M_total moves only by sources/sinks]');
  var sysS = ring(4, 15.41, [1250, 1250, 1250, 1250]);
  var M0s = C.totalMass(sysS);
  for (var k4 = 0; k4 < 100; k4++) {
    C.step(sysS, 0.02, { flows: ringFlows(sysS, 150), sources: [{ node: 'n1', mdot: 5.0, h: 1200 }] });
  }
  ck('injected mass appears exactly', C.totalMass(sysS) - M0s, 5.0 * 100 * 0.02, 1e-3, 'kg');
  ckT('and injection raised the pressure', sysS.P > 15.41, sysS.P.toFixed(3) + ' MPa');

  /* ---- 4. THE CONTRACT WITH THE CLOCK (D2 §24.2) -------------------------------------- */
  if (!quiet) console.log('\nEXACTLY-dt  [the step is a contract with the clock, D2 §24.2]');
  var sysT = ring(4, 15.41, [1200, 1300, 1250, 1280]);
  var t = 0;
  for (var k5 = 0; k5 < 50; k5++) { C.step(sysT, 0.02, { flows: ringFlows(sysT, 150) }); t += 0.02; }
  ck('simTime advanced by exactly the sum of dt', sysT.simTime, t, 1e-12, 's');
  /* A violent transient must ALSO advance exactly dt -- that is where an analysis code would
   * shorten and retry, and where this one may not. */
  var sysV = ring(4, 7.0, [1200, 1300, 1250, 1280]);
  var tv = 0;
  for (var k6 = 0; k6 < 50; k6++) { C.step(sysV, 0.02, { flows: ringFlows(sysV, 400), heats: { n0: 50000 } }); tv += 0.02; }
  ck('simTime exact through a violent transient too', sysV.simTime, tv, 1e-12, 's');

  /* ---- 5. MONOTONICITY -- the property the whole solver rests on ---------------------- */
  if (!quiet) console.log('\nF(P) MONOTONICITY  [the theorem the bracketed solve depends on]');
  [[15.41, [1200, 1626, 1300]], [7.0, [1267, 1500, 2600]], [1.0, [762, 1500, 2400]]].forEach(function (cse) {
    var sys = ring(3, cse[0], cse[1]);
    var bad = 0, prev = null, samples = 0;
    for (var P = Math.max(0.2, cse[0] - 3); P <= cse[0] + 3; P += 0.02) {
      var m = C.totalMass({ nodes: sys.nodes, V_total: sys.V_total, extraMass: null, P: P });
      if (prev !== null && m < prev - 1e-9) bad++;
      prev = m; samples++;
    }
    ckT('mass rises monotonically with P at ' + cse[0] + ' MPa', bad === 0,
        bad + ' non-monotone of ' + samples + ' samples');
  });

  /* ---- 6. THE CAP -- reported, so the design's owed number can be measured ------------ */
  if (!quiet) console.log('\nITERATION CAP  [D2 §23.2 owes a residual-at-cap number]');
  var sysC = ring(6, 15.41, [1626, 1626, 1626, 1626, 1626, 1626]);   // near-saturated, stiff
  var bound = 0, worstW = 0, worstR = 0, n = 0;
  for (var k7 = 0; k7 < 300; k7++) {
    var rc = C.step(sysC, 0.02, { flows: ringFlows(sysC, 200), heats: { n0: 8000, n3: -8000 } });
    n++; if (rc.capBound) bound++;
    worstW = Math.max(worstW, rc.bracketWidth);
    worstR = Math.max(worstR, Math.abs(rc.residual));
  }
  ckT('cap-bound fraction and bracket width are REPORTED', isFinite(worstW),
      (100 * bound / n).toFixed(1) + ' % of steps bound the cap; worst bracket ' +
      worstW.toExponential(2) + ' MPa; worst residual ' + worstR.toExponential(2) + ' kg');
  ckT('even when the cap binds, the residual stays small', worstR / C.totalMass(sysC) < 1e-4,
      (worstR / C.totalMass(sysC)).toExponential(2) + ' relative');

  /* ---- 6b. DIRECTIONAL / LOCAL CHECKS ------------------------------------------------
   * ADDED after this file's own injection self-test reported four BLIND SPOTS the moment the
   * conservation tolerances became a BUDGET rather than machine precision. That is the honest
   * cost of a budget and it generalises: **a conservation check is INTEGRAL, so it can never
   * localise a defect.** Reversed upwinding, heat on the wrong node, a source arriving with the
   * wrong enthalpy and a dead junction diagnostic all conserve energy perfectly while being
   * completely wrong. Each needs a check that asks WHERE, not HOW MUCH. */
  if (!quiet) console.log('\nDIRECTIONAL  [conservation is integral; these ask WHERE]');
  /* Upwinding: a hot slug must move DOWNSTREAM. */
  var sysU = ring(4, 15.41, [1400, 1250, 1250, 1250]);
  C.step(sysU, 0.02, { flows: ringFlows(sysU, 200) });
  ckT('a hot slug moves DOWNSTREAM, not upstream',
      sysU.nodes[1].h > 1250.2 && Math.abs(sysU.nodes[3].h - 1250) < 0.05,
      'n1 ' + sysU.nodes[1].h.toFixed(2) + ' (downstream, must rise), n3 ' +
      sysU.nodes[3].h.toFixed(2) + ' (upstream, must not)');
  /* Heat lands on the node it was addressed to. */
  var sysHl = ring(4, 15.41, [1250, 1250, 1250, 1250]);
  C.step(sysHl, 0.02, { heats: { n2: 20000 } });
  ckT('heat lands on the node it was addressed to',
      sysHl.nodes[2].h > 1250.1 &&
      Math.abs(sysHl.nodes[0].h - 1250) < 0.05 && Math.abs(sysHl.nodes[1].h - 1250) < 0.05,
      'n2 ' + sysHl.nodes[2].h.toFixed(3) + ', others unmoved');
  /* A source arrives carrying ITS OWN enthalpy, not the receiving node's. */
  var sysSr = ring(4, 15.41, [1250, 1250, 1250, 1250]);
  var h0sr = sysSr.nodes[1].h;
  for (var ks = 0; ks < 50; ks++) C.step(sysSr, 0.02, { sources: [{ node: 'n1', mdot: 20, h: 400 }] });
  ckT('injected COLD mass actually cools the node it enters',
      sysSr.nodes[1].h < h0sr - 5,
      'n1 ' + h0sr.toFixed(0) + ' -> ' + sysSr.nodes[1].h.toFixed(1) + ' kJ/kg on 400 kJ/kg injection');
  /* The junction diagnostic must be a live mass difference, not a stub. */
  var sysJ = ring(4, 15.41, [1250, 1250, 1250, 1250]);
  var rj = C.step(sysJ, 0.02, { flows: ringFlows(sysJ, 150), heats: { n0: 20000 } });
  var jsum = rj.junction.reduce(function (a, x) { return a + x.dm_dt; }, 0);
  var jmax = Math.max.apply(null, rj.junction.map(function (x) { return Math.abs(x.dm_dt); }));
  ckT('junction flows are a LIVE mass difference, and they balance',
      jmax > 1e-3 && Math.abs(jsum) < 0.01 * jmax,
      'max |dm/dt| ' + jmax.toExponential(2) + ' kg/s, sum ' + jsum.toExponential(2));

  /* ---- 7. A COMPRESSIBLE VOLUME (the pressurizer's seat) ------------------------------ */
  if (!quiet) console.log('\nEXTRA COMPRESSIBLE MASS  [the m_pzr(P) term §23.2 was missing]');
  var sysE = C.createSystem({
    nodes: [{ id: 'a', V: 2.0, h: 1250 }, { id: 'b', V: 2.0, h: 1250 }],
    P: 15.41,
    extraMass: function (P) { return 400 + 8.0 * (P - 15.41); }   // steam bubble: denser as P rises
  });
  var M0e = C.totalMass(sysE), U0e = C.internalEnergy(sysE);
  for (var k8 = 0; k8 < 100; k8++) C.step(sysE, 0.02, { flows: [{ from: 'a', to: 'b', mdot: 50 }], heats: { a: 500 } });
  ck('closed system with a compressible volume still conserves mass',
     (C.totalMass(sysE) - M0e) / M0e, 0, 1e-4, '(rel)');
  /* THIS CHECK IS NAMED AFTER A COMPARISON AND DID NOT MAKE ONE. It asserted
   * `0 < dP < 3.0 MPa`, a band wide enough to accept the RIGID case too -- so dropping
   * `extraMass` at construction passed it, and an adversarial mutation pass found exactly that.
   * `extraMass` is the seat the pressurizer plugs into (D1 §25.3), so a gate blind to its
   * absence is blind to the pressurizer never connecting.
   *
   * It now builds the rigid twin and compares, which is what the name always claimed. */
  var sysR = C.createSystem({
    nodes: [{ id: 'a', V: 2.0, h: 1250 }, { id: 'b', V: 2.0, h: 1250 }], P: 15.41
  });
  for (var k9 = 0; k9 < 100; k9++) C.step(sysR, 0.02, { flows: [{ from: 'a', to: 'b', mdot: 50 }], heats: { a: 500 } });
  ckT('the compressible volume made pressure softer than a rigid one',
      sysE.P > 15.41 && (sysE.P - 15.41) < 0.5 * (sysR.P - 15.41),
      'dP ' + (sysE.P - 15.41).toFixed(4) + ' MPa with the bubble vs ' +
      (sysR.P - 15.41).toFixed(4) + ' rigid -- a COMPARISON, not a band');
  ckT('...and the caller-supplied extraMass is the one actually used',
      Math.abs(sysE.extraMass(16.41) - 408) < 1e-9,
      'extraMass(16.41 MPa) = ' + sysE.extraMass(16.41).toFixed(1) +
      ' kg -- dropping it at construction would leave null here');

  /* THE SOLVER'S ITERATION CAP MUST BE THE CALLER'S. `iterCap` is how a probe trades accuracy for
   * speed, and how the envelope guard gets exercised; a construction that ignores it silently
   * pins every plant at 8 while appearing to accept the argument. Found by the same pass. */
  var sysI = C.createSystem({ nodes: [{ id: 'a', V: 2.0, h: 1250 }], P: 15.41, iterCap: 3 });
  ck('a caller-supplied iterCap reaches the solver', sysI.iterCap, 3, 0, 'iterations');
  ck('...and omitting it gives the documented default of 8',
     C.createSystem({ nodes: [{ id: 'a', V: 2.0, h: 1250 }], P: 15.41 }).iterCap, 8, 0, 'iterations');

  /* ---- THE COURANT LIMITER AND THE PER-NODE FLOOR (#588, 2026-09-21) ----------------------
   *
   * ⚠⚠ WHAT THESE CHECKS DELIBERATELY DO NOT ASSERT, and it is the whole reason they are here
   * and not on a blowdown fixture. #588's own finding is that this plant's endgame is a
   * BIFURCATION: a one-ulp nudge to the initial pressure moves it across a branch. MEASURED
   * 2026-09-21 on the ruled casualty (`hot_full_power` + `large_loca` + `station_blackout`,
   * seed 0x1234, 1x, 1,200 s) with this change in:
   *
   *     ulp   +0    +1    +2    +3    +8    +32
   *     held  no    no    no    YES   no    no        <- working tree (5 of 6 do not hold)
   *     held  YES   YES   YES   YES   YES   YES       <- HEAD (6 of 6 hold)
   *
   * So "the unmitigated large break no longer leaves the model" is TRUE FIVE TIMES IN SIX and
   * is therefore a BRANCH, not a claim — exactly what #543 forbids a gate to pin, and exactly
   * the coin toss `verify_e2e_ui`'s #520 check was reporting for four CI runs. A check written
   * on that trajectory would be green here and could be red anywhere.
   *
   * These assert THE INVARIANT THE DEFECT VIOLATED instead, on hand-built two-node fixtures
   * with no solver cliff anywhere near them: donor-cell advection obeys a maximum principle,
   * and a vapour node's projection does not floor on liquid. Both are properties of one step,
   * deterministic, and true on every branch. */
  if (!quiet) console.log('\nTHE COURANT LIMITER  [#588 -- donor-cell advection has a maximum principle]');

  /* HALF ONE: BELOW Courant 1 THE LIMITER MUST NOT EXIST. A limiter that quietly bound on a
   * healthy plant would be a retune wearing a stability fix's clothes, and on a trajectory this
   * ulp-sensitive it would be indistinguishable from one. 100 kg/s into a 2 m3 node of water is
   * C ~ 0.001; the landed enthalpy must be the plain explicit update to the last bit. */
  var sysC0 = ring(2, 15.41, [1250, 1400]);
  var mC0 = sysC0.nodes[0].V * (function () {
    var VTl = globalThis.RD.pwr2.vtable; return (VTl ? VTl.rho_from_h : W.rho_from_h)(1250, 15.41);
  })();
  var hExp = 1250 + 0.02 * (100 * 1400 - 100 * 1250) / mC0;    /* the UNLIMITED form, by hand */
  C.step(sysC0, 0.02, { flows: [{ from: 'n1', to: 'n0', mdot: 100 }] });
  ckT('below Courant 1 the advective update is the PLAIN explicit one — the limiter is absent',
      Math.abs(sysC0.nodes[0].h - hExp) < 0.5,
      'landed ' + sysC0.nodes[0].h.toFixed(4) + ' against the unlimited ' + hExp.toFixed(4) +
      ' kJ/kg (C = ' + (0.02 * 100 / mC0).toExponential(2) + ')');

  /* HALF TWO: PAST Courant 1 THE NODE LANDS ON ITS DONOR AND NOT PAST IT. A node swept clean by
   * its own inflow inside one step holds the donor's enthalpy — the exact asymptote of
   * `hbar + (h - hbar)exp(-C)`. The fixture is a 1e-4 m3 node, so its mass is grams and C is
   * ~1e5: the UNLIMITED update lands ~150,000 kJ/kg BELOW the donor, which is the sign-flipped
   * overshoot #588's endgame ran on (measured there: -174,434 kJ/kg on a 1.55 kg hot leg).
   *
   * ⚠ ASSERTED AS AN EQUALITY ON THE DONOR, not as "within the interval". "Between h and h_don"
   * is also satisfied by a limiter that does nothing at all when the two happen to be close, and
   * by one that freezes the node — the same one-sided-check trap the ceiling clamp above records. */
  var sysC1 = C.createSystem({ nodes: [{ id: 'n0', V: 1e-4, h: 1250 }, { id: 'n1', V: 2.0, h: 1400 }],
                               P: 15.41 });
  var mC1 = C.totalMass(sysC1);
  var rC1 = C.step(sysC1, 0.02, { flows: [{ from: 'n1', to: 'n0', mdot: 100 }] });
  ckT('past Courant 1 the node lands ON its donor enthalpy — it does not overshoot past it',
      Math.abs(sysC1.nodes[0].h - 1400) < 25 && isFinite(sysC1.nodes[0].h),
      'landed ' + sysC1.nodes[0].h.toFixed(1) + ' kJ/kg on a donor of 1400; the unlimited form ' +
      'is ' + (1250 + 0.02 * 100 * (1400 - 1250) / (1e-4 * 700)).toExponential(3));
  ckT('...and the step is still finite and still closes mass — the limiter is not an escape hatch',
      isFinite(sysC1.P) && isFinite(sysC1.M_total) && Math.abs(C.totalMass(sysC1) - mC1) < 1e-6 * mC1,
      'P = ' + sysC1.P.toFixed(4) + ' MPa, mass moved ' +
      (C.totalMass(sysC1) - mC1).toExponential(2) + ' kg on a closed system');
  ckT('...and NOTHING clamped — the limiter keeps the state inside the envelope rather than ' +
      'handing the envelope a state to catch',
      rC1.enthalpyClamped === 0,
      rC1.enthalpyClamped + ' node(s) clamped; without the limiter this same fixture drives the ' +
      'node ~150,000 kJ/kg below the liquid floor');

  /* ---- THE RING'S FLOWS, SOLVED INSIDE THE STEP (#929). Four nodes in a ring at 73 psia (0.5 MPa): `n1` is 0.8 kg of
   * steam, `n0` upstream of it cold water, and 100 kg/s runs round. In one 0.02 s step 2 kg of water reaches `n1`. What it
   * may hold at the end is what it held plus what reached it, and that is asked of the flows the step's own mass
   * changes imply, not of anything the solve reports. `gas` puts hydrogen in `n2`. */
  function ringRig(o) {
    var y = C.createSystem({ nodes: [{ id: 'n0', V: 1, h: 130 }, { id: 'n1', V: 0.3, h: 2760 }, { id: 'n2', V: 2, h: 2700 },
                                     { id: 'n3', V: 20, h: 2760 }], P: 0.5 });
    if (o.gas) y.gas = { n_kmol: 0.05, order: [2], cap_frac: 0.9, vapourFirst: true };
    var g = { flows: ringFlows(y, o.mdot === undefined ? 100 : o.mdot), heats: o.heats || {},
              sources: o.src ? [{ node: 'n0', mdot: o.src, h: 130 }] : [] };
    if (o.ring !== false) g.ring = { ids: ['n0', 'n1', 'n2', 'n3'], mdot: g.flows[0].mdot };
    var m0 = y.nodes.map(function (n) { return n.V * VT.rho_from_h(n.h, y.P); }), h0 = y.nodes.map(function (n) { return n.h; });
    var U0 = C.internalEnergy(y), r = C.step(y, 0.02, g);
    return { y: y, r: r, m0: m0, h0: h0, dU: C.internalEnergy(y) - U0, miss: C.totalMass(y) - y.M_total,
             m: y.nodes.map(function (n) { return n.V * VT.rho_from_h(n.h, y.P); }) };
  }
  var rOn = ringRig({}), rOff = ringRig({ ring: false }), rGas = ringRig({ gas: true });
  ckT('a few kilograms of steam swept by water: the pressure stands, where the flows held a step old drop it (#929)',
      rOn.r.ringSolved && Math.abs(rOff.r.dP) > 5 * Math.abs(rOn.r.dP),
      (rOn.r.dP * 145.04).toFixed(2) + ' psi with the ring solved, ' + (rOff.r.dP * 145.04).toFixed(2) + ' without');
  /* ENERGY. What the ring holds changes by the heat put in and by what the last plain step's flows still owe (that step
   * moved their mass and left the enthalpy): nothing owed after a ring solve, dt q (h_donor - h_receiver) before one. */
  function ringBooks(paid, G) {
    var y = C.createSystem({ nodes: [{ id: 'n0', V: 1, h: 130 }, { id: 'n1', V: 0.3, h: 2760 }, { id: 'n2', V: 2, h: 2700 },
                                     { id: 'n3', V: 20, h: 2760 }], P: 0.5 });
    var q = [100, 100, 2, 2], ids = ['n0', 'n1', 'n2', 'n3'], owed = 0;
    var fl = q.map(function (v, i) {
      if (!paid) owed += 0.02 * v * (y.nodes[i].h - y.nodes[(i + 1) % 4].h);
      return { from: ids[i], to: ids[(i + 1) % 4], mdot: v }; });
    if (paid) y.ringPaid = true;
    var kW = -12000, was = C.internalEnergy(y), T = W.T_sat(0.5) - 60;
    var r = C.step(y, 0.02, { flows: fl, heats: { n1: kW }, exchanges: [{ node: 'n1', kW: kW, T_c: T, G_kW_per_K: G }],
                              ring: { ids: ids, mdot: paid ? 2 : 100 } });
    return { r: r, off: C.internalEnergy(y) - was - (kW * 0.02 - (r.refused_kJ ? r.refused_kJ[0] : 0)) - owed, owed: owed };
  }
  var bPaid = ringBooks(true, 330), bOwed = ringBooks(false, 330);
  ckT('the ring solve keeps its energy: after another, and after a plain step whose flows still owe theirs (#929)',
      bPaid.r.ringSolved && bOwed.r.ringSolved && Math.abs(bOwed.owed) > 1000 && Math.abs(bPaid.off) < 60 && Math.abs(bOwed.off) < 60,
      bPaid.off.toFixed(1) + ' kJ after a ring solve, ' + bOwed.off.toFixed(1) + ' kJ after a plain step owing ' + bOwed.owed.toFixed(0));
  /* #946: a break from a settled pipe draws a fluid that is not the node's average. Two identical steps, the second
   * drawing at 1000 kJ/kg above the node: the ring must be poorer by exactly that much more. */
  function drawn(dh) { var y = C.createSystem({ nodes: [{ id: 'n0', V: 1, h: 130 }, { id: 'n1', V: 0.3, h: 2760 }, { id: 'n2', V: 2, h: 2700 },
                                     { id: 'n3', V: 20, h: 2760 }], P: 0.5 });
    var r = C.step(y, 0.02, { flows: ringFlows(y, 100), heats: {}, sources: [{ node: 'n3', mdot: -10, h: 2760 + dh }], ring: { ids: ['n0', 'n1', 'n2', 'n3'], mdot: 100 } });
    return { r: r, U: C.internalEnergy(y) }; }
  var dN = drawn(0), dS = drawn(-1000);
  ck('a withdrawal off the node average takes its own enthalpy out of a solved ring (#946)', dN.r.ringSolved && dS.r.ringSolved ? dS.U - dN.U : NaN, 200, 4, 'kJ');
  ckT('...and the total closes, with hydrogen in the ring too', rGas.r.ringSolved && Math.abs(rOn.miss) < 0.2 && Math.abs(rGas.miss) < 0.2,
      rOn.miss.toExponential(2) + ' and ' + rGas.miss.toExponential(2) + ' kg');
  ckT('...and no node ends outside what it held and what could reach it', rOn.y.nodes.every(function (n, i) {
        var lo = Math.min.apply(null, rOn.h0), hi = Math.max.apply(null, rOn.h0), w = 1000 * n.V * Math.abs(rOn.r.dP) / rOn.m0[i];
        return n.h >= lo - w - 1 && n.h <= hi + w + 1; }), rOn.y.nodes.map(function (n) { return n.h.toFixed(0); }).join(', ') + ' kJ/kg');
  ckT('...and `residual` is the miss of the state it left, not of a projection from the wrong pressure',
      Math.abs(rOn.r.residual - rOn.miss) < 1e-6 && Math.abs(rOff.r.residual - rOff.miss) < 1e-6,
      rOff.r.residual.toExponential(3) + ' reported, ' + rOff.miss.toExponential(3) + ' true');
  /* A KILOGRAM OF STEAM BETWEEN TWO BODIES (critic round 1, H1): a metal wall at 401 degF (205 degC) and a generator at
   * 509 (265), each able to carry far more in a step than the steam can hold. One step, started on the hot body and
   * started on the cold one. The steam has no memory of its own at that stiffness, so both must end at the same place,
   * between the two bodies. And a duty has one value: what the ring, its metal and the caller's body hold
   * together may change only by the last step's owed flows. */
  function betweenBodies(T0, ringOn) {
    var ids = ['n0', 'n1', 'n2', 'n3'], y = C.createSystem({ nodes: [{ id: 'n0', V: 1, h: 130 },
      { id: 'n1', V: 0.5, h: W.h_v(T0, 0.5), wall: { M_kg: 2e4, cp: 0.5, k: 45, A_m2: 1200, t_m: 0.001, lumps: 1 } },
      { id: 'n2', V: 0.3, h: 2760 }, { id: 'n3', V: 20, h: 2760 }], P: 0.5 });
    y.nodes[1].wall.T[0] = 205;
    var G = 1500, kW = G * (265 - VT.T_from_h(y.nodes[1].h, 0.5)), q = [0.5, 0.5, 100, 0.5], owed = 0;
    if (ringOn) y.ringPaid = true;
    var fl = q.map(function (v, i) {
      if (!ringOn) owed += 0.02 * v * (y.nodes[i].h - y.nodes[(i + 1) % 4].h);
      return { from: ids[i], to: ids[(i + 1) % 4], mdot: v }; });
    var g = { flows: ringOn ? fl : [], heats: { n1: kW }, exchanges: [{ node: 'n1', kW: kW, T_c: 265, G_kW_per_K: G }], flowFrac: 0.1 };
    if (ringOn) { g.ring = { ids: ids, mdot: 0.5 }; g.sources = [{ node: 'n2', mdot: 40, h: 130 }]; }
    var was = C.internalEnergy(y), Tw = y.nodes[1].wall.T[0], rr = C.step(y, 0.02, g), back = rr.refused_kJ ? rr.refused_kJ[0] || 0 : 0;
    return { r: rr, h: y.nodes[1].h, T: VT.T_from_h(y.nodes[1].h, y.P), back: back, dTw: y.nodes[1].wall.T[0] - Tw,
             off: C.internalEnergy(y) - was - (kW * 0.02 - back) - (ringOn ? 40 * 0.02 * 130 : 0) };
  }
  var bHot = betweenBodies(262, true), bCold = betweenBodies(208, true), pCold = betweenBodies(208, false), pHot = betweenBodies(262, false);
  ckT('...and a kilogram of steam between a hot body and a cold one settles between them, wherever it started (#929)',
      bHot.r.ringSolved && bCold.r.ringSolved && Math.abs(bHot.T - bCold.T) < 6 && [bHot, bCold].every(function (b) { return b.T > 206 && b.T < 264; }),
      (bHot.T * 1.8 + 32).toFixed(0) + ' degF started hot, ' + (bCold.T * 1.8 + 32).toFixed(0) + ' started cold, bodies at 401 and 509');
  ckT('...and a duty has one value: what the water did not take is back in the metal, or reported to the caller',
      [bHot, bCold, pHot, pCold].every(function (b) { return Math.abs(b.off) < 60 && Math.abs(b.back) > 0; }) && pCold.r.limiterBound > 0 && !pCold.r.ringSolved,
      'ring ' + bHot.off.toFixed(1) + ' / ' + bCold.off.toFixed(1) + ' kJ unaccounted, plain ' + pHot.off.toFixed(1) + ' / ' + pCold.off.toFixed(1) +
      '; handed back to the caller ' + [bHot, bCold, pHot, pCold].map(function (b) { return b.back.toFixed(0); }).join(', '));
  /* a CLIFF. 145 psia (1.0 MPa), the ring running BACKWARD, one node of steam beside water: cold water condenses the steam, which
   * makes room for more, so past one pressure the node has no answer left but full and the total steps by 5 tonnes
   * inside the last bracket. No pressure closes that; the state adopted has to be mixed from the bracket's two ends. */
  function cliffRig() {
    var ids = ['n0', 'n1', 'n2', 'n3'], y = C.createSystem({ nodes: [{ id: 'n0', V: 1, h: 130 }, { id: 'n1', V: 2, h: W.h_f(1) + 1 },
                                                                   { id: 'n2', V: 5, h: 1500 }, { id: 'n3', V: 5, h: 2760 }], P: 1 });
    var r = C.step(y, 0.02, { flows: ringFlows(y, -100), ring: { ids: ids, mdot: -100 } });
    return { r: r, y: y, miss: C.totalMass(y) - y.M_total };
  }
  var rCl = cliffRig();
  ckT('...and where the total has a cliff that no pressure closes, the mass still closes', rCl.r.ringSolved && !rCl.r.unbracketed && Math.abs(rCl.miss) < 0.2,
      rCl.miss.toExponential(2) + ' kg of ' + rCl.y.M_total.toFixed(0) + ', pressure moved ' + (rCl.r.dP * 145.04).toFixed(1) + ' psi');
  /* HYDROGEN GIVES ROOM BACK TO A NODE JUST UNDER BOILING. Below the line water fills that room, above it steam does, so the
   * node weighs a hundred kilograms more on one side of a draw of hotter water than on the other and no draw balances it. Left on
   * one side, its neighbour is charged for water nobody had. Asked of the energy: nothing is heated, nothing is owed. */
  function gasLeavesRig() {
    var P = 0.5, ids = ['n0', 'n1', 'n2', 'n3'], had = 1.4, back = 0.14;           /* m3 of gas in `n1` last step, and gone from it now */
    var y = C.createSystem({ nodes: [{ id: 'n0', V: 1, h: 130 }, { id: 'n1', V: 2, h: W.h_f(P) - 15 }, { id: 'n2', V: 5, h: 900 },
                                     { id: 'n3', V: 20, h: 2760 }], P: P });
    y.gas = { n_kmol: (had - back) * 1000 * P / (8.31446 * (W.T_sat(P) + 273.15)), order: [1], cap_frac: 0.95, vapourFirst: true };
    y.nodes[1].V0 = 2; y.nodes[1].V = 2 - had; y.M_total = C.totalMass(y); y.ringPaid = true;
    var was = C.internalEnergy(y), r = C.step(y, 0.02, { flows: ringFlows(y, 1), ring: { ids: ids, mdot: 1 } });
    return { r: r, off: C.internalEnergy(y) - was, miss: C.totalMass(y) - y.M_total };
  }
  var rGl = gasLeavesRig();
  ckT('...and a node just under boiling that hydrogen gives room back to charges no neighbour for water it never had',
      rGl.r.ringSolved && Math.abs(rGl.off) < 1500 && Math.abs(rGl.miss) < 0.2,
      rGl.off.toFixed(0) + ' kJ made in the step (8,009 left on one side of the jump), ' + rGl.miss.toExponential(2) + ' kg');
  var qOn = ringRig({ mdot: 1, heats: { n3: 500 } }), qOff = ringRig({ mdot: 1, heats: { n3: 500 }, ring: false });
  ckT('...and on a step where no node changes its mass by 10 % it is not there, to the last bit', !qOn.r.ringSolved && qOn.y.P === qOff.y.P &&
      qOn.y.nodes.every(function (n, i) { return n.h === qOff.y.nodes[i].h; }), 'P ' + qOn.y.P);

  /* ---- THE SAME MAXIMUM PRINCIPLE ON HEAT EXCHANGE (#588, second half, 2026-09-21) ----------
   *
   * ⚠⚠ WHAT THESE DELIBERATELY DO NOT ASSERT, for the same reason as the advective half above,
   * and the ulp sweep is again why. MEASURED 2026-09-21, `hot_full_power` + `large_loca` +
   * `station_blackout`, seed 0x1234, 1x, 1,200 s, nudging the system pressure by single ulps at
   * the moment of injection:
   *
   *     ulp        0    +1    +2    +3    +8   +32    -1    -2
   *     HEAD    held    no    no  held    no  held  held  held     <- 5 of 8 hold, 0 of 8 damage
   *     tree      no    no    no    no  held    no    no    no     <- 1 of 8 holds, 5 of 8 damage
   *
   * Peak cladding is 746-998 degF on every HEAD branch and 1,956-3,364 degF on every tree branch,
   * so the shift is systematic — but `fuel_damaged` is FIVE OF EIGHT, and one branch (+8) holds
   * EARLIER than HEAD did. "The damage chain now runs" is therefore a BRANCH, not a claim, and it
   * is asserted NOWHERE. #543 binds exactly as it did for the advective half.
   *
   * These assert THE INVARIANT THE DEFECT VIOLATED instead, on hand-built fixtures with a huge
   * second node anchoring the pressure root so there is no solver cliff anywhere near them: a
   * heat exchange obeys a maximum principle, and its conductance is the HARDWARE'S. */
  if (!quiet) console.log('\nTHE EXCHANGE LIMITER  [#588 -- a relaxation has the same maximum principle]');

  /* HALF ZERO: THE INVERSION ITSELF. The limiter cannot bound anything without knowing where the
   * approach has to stop, and `h(T, P)` is ONE-TO-MANY at saturation — every enthalpy between
   * h_f and h_g is at the same temperature. Both single-phase branches must round-trip, and the
   * saturation seam must give the LOOSEST bound in each direction: h_f cooling, h_g heating.
   * Asserted as EQUALITIES on h_f/h_g, because "near h_f" is also satisfied by an inversion that
   * returns h_g and happens to be at low pressure where the two are close. */
  var invOK = true, invNote = '';
  [[15.41, 290], [15.41, 100], [0.4, 500], [6.0, 800]].forEach(function (c) {
    var P = c[0], T = c[1], hv = C.hAtTarget(T, P, T > W.T_sat(P));
    var back = W.T_from_h(hv, P);
    if (!(Math.abs(back - T) < 1e-6)) { invOK = false; invNote += ' P' + P + '/T' + T + '->' + back.toFixed(6); }
  });
  ckT('the enthalpy-at-a-temperature inversion round-trips on BOTH single-phase branches',
      invOK, invNote || 'liquid 290/100 degC at 15.41 MPa and vapour 500/800 degC at 0.4/6.0 MPa ' +
      'all return to within 1e-6 degC');
  var Psat = 6.0, Tsat6 = W.T_sat(Psat);
  ckT('...and at saturation it is h_f COOLING and h_g HEATING — the loosest bound each way',
      C.hAtTarget(Tsat6, Psat, false) === W.h_f(Psat) &&
      C.hAtTarget(Tsat6, Psat, true) === W.h_g(Psat),
      'at ' + Psat + ' MPa / ' + Tsat6.toFixed(3) + ' degC: cooling ' +
      C.hAtTarget(Tsat6, Psat, false).toFixed(2) + ' = h_f ' + W.h_f(Psat).toFixed(2) +
      ', heating ' + C.hAtTarget(Tsat6, Psat, true).toFixed(2) + ' = h_g ' + W.h_g(Psat).toFixed(2));

  /* the fixture builder: one node with a metal wall, one huge node to anchor the pressure root */
  function exFix(V0, h0, Twall, A_m2) {
    var sx = C.createSystem({ P: 15.41, nodes: [
      { id: 'n0', V: V0, h: h0,
        wall: { M_kg: 2.0e4, cp: 0.50, k: 45, A_m2: A_m2, t_m: 0.20, lumps: 3 } },
      { id: 'big', V: 6.0, h: h0 } ] });
    for (var z = 0; z < sx.nodes[0].wall.T.length; z++) sx.nodes[0].wall.T[z] = Twall;
    return sx;
  }

  /* HALF ONE: BELOW THE BOUND THE LIMITER MUST NOT EXIST. A 2 m3 node of water against a wall
   * 40 K hotter is a Courant number of ~1e-3; the landed enthalpy must be the plain explicit
   * update, and the limiter must report that it did nothing. */
  var sxA = exFix(2.0, 1250, 330, 40);
  var mA = sxA.nodes[0].V * (function () {
    var VTl = globalThis.RD.pwr2.vtable; return (VTl ? VTl.rho_from_h : W.rho_from_h)(1250, 15.41);
  })();
  var G0A = C.wallG0(sxA.nodes[0].wall, 1, W.quality(1250, 15.41));
  var TfA = (globalThis.RD.pwr2.vtable ? globalThis.RD.pwr2.vtable.T_from_h : W.T_from_h)(1250, 15.41);
  var hExpA = 1250 + 0.02 * (G0A * (330 - TfA)) / mA;          /* the UNLIMITED form, by hand */
  var rA = C.step(sxA, 0.02, {});
  ckT('below the bound the exchange update is the PLAIN explicit one — the limiter is absent',
      rA.limiterBound === 0 && rA.limiterWithheld_kJ === 0 &&
      Math.abs(sxA.nodes[0].h - hExpA) < 0.05,
      'landed ' + sxA.nodes[0].h.toFixed(5) + ' against the unlimited ' + hExpA.toFixed(5) +
      ' kJ/kg (G0 = ' + G0A.toFixed(1) + ' kW/K, dt*G0/(m*cp) = ' +
      (0.02 * G0A / (mA * C.cpLocal(1250, 15.41))).toExponential(2) + '), ' +
      rA.limiterBound + ' node(s) bound');

  /* HALF TWO: THE CONDUCTANCE IS THE HARDWARE'S, AND THIS IS THE REGRESSION THAT COST A DAY.
   * The SAME hardware and the SAME node, with the wall ONE MICRO-KELVIN above the fluid instead
   * of 40 K. Nothing about the hardware changed, so nothing about the bound may change — but a
   * secant conductance `Q/(h_target - h)` is a 0/0 here and explodes.
   *
   * ⚠ THE FIXTURE IS ANCHORED ON THE CORRELATION TEMPERATURE, NOT THE TABLE'S, AND THAT IS THE
   * WHOLE FIXTURE. `stepWall` differences through the VTABLE and `hAtTarget` inverts through the
   * CORRELATIONS; at 1250 kJ/kg / 15.41 MPa those two read **1.255e-3 K apart**. Put the wall a
   * micro-kelvin above the CORRELATION temperature and the duty is driven by the 1.255e-3 K SEAM
   * while the enthalpy distance is only `cp * 1e-6` — so the secant returns ~230x the hardware
   * conductance and binds, on a plant sitting at equilibrium. An earlier version of this check
   * anchored on the TABLE temperature instead: the seam then put the enthalpy distance on the
   * OPPOSITE SIDE, the not-a-relaxation guard refused the term for an unrelated reason, and the
   * mutation was BLIND. MEASURED in the wild before any of this existed: `sg_primary` 0.00006 K
   * from its own wall, G = 1.753e+6 kg/s on a 5,500 kg node, 5,059 kJ withheld from a healthy
   * `hot_full_power` ride at t = 242.4 s. */
  var TcorrB = W.T_from_h(1250, 15.41);
  var sxB = exFix(2.0, 1250, TcorrB + 1e-6, 2000);
  var rB = C.step(sxB, 0.02, {});
  ckT('a wall ONE MICRO-KELVIN above the fluid does not bind — the conductance is the ' +
      'hardware conductance, not Q/dh',
      rB.limiterBound === 0 && rB.limiterWithheld_kJ === 0,
      rB.limiterBound + ' node(s) bound, ' + rB.limiterWithheld_kJ.toExponential(2) +
      ' kJ withheld; the table/correlation seam here is ' +
      ((globalThis.RD.pwr2.vtable ? globalThis.RD.pwr2.vtable.T_from_h(1250, 15.41) : TcorrB) -
       TcorrB).toExponential(3) + ' K, and the secant form turns it into ~230x the hardware ' +
      'conductance');

  /* HALF TWO(b): A TERM THE NODE IS MOVING AWAY FROM IS NOT A RELAXATION AND MUST NOT BE BOUNDED.
   * This is not hypothetical: `stepSG` computes its duty from the loop's leg-average Tavg and
   * books it at `sg_primary`, so a node already colder than the secondary is still handed a
   * removal. There is no target for such a term to approach, and bounding it at one would pin the
   * node on the WRONG SIDE of a temperature it is leaving. Declared straight through
   * `drivers.exchanges` so the case is exact rather than waited for. */
  var sxD = C.createSystem({ P: 15.41, nodes: [{ id: 'n0', V: 1e-3, h: 1250 },
                                               { id: 'big', V: 6.0, h: 1250 }] });
  var rD = C.step(sxD, 0.02, { heats: { n0: -2.0e5 },
    exchanges: [{ node: 'n0', kW: -2.0e5, T_c: 330, G_kW_per_K: 1e7 }] });
  ckT('a removal whose target is ABOVE the node is refused by the limiter, not bounded at it',
      rD.limiterBound === 0 && sxD.nodes[0].h < 1250,
      rD.limiterBound + ' node(s) bound; the node went ' + sxD.nodes[0].h.toFixed(1) +
      ' kJ/kg, DOWN from 1250 as -200 MW must — bounded at h(330 degC) it would be pinned ' +
      C.hAtTarget(330, 15.41, false).toFixed(1) + ', i.e. HEATED by a heat sink');

  /* HALF THREE: PAST THE BOUND THE NODE LANDS ON THE TARGET AND NOT PAST IT. A 1e-4 m3 node
   * against 2,000 m2 of wall at 600 degC is a Courant number of ~1e+4: the UNLIMITED update lands
   * tens of thousands of kJ/kg past the metal, which is the fluid ending the step HOTTER THAN THE
   * BODY HEATING IT — the second law run backwards, and the same sign-flipped overshoot the
   * advective half has above.
   *
   * ⚠ ASSERTED AS AN EQUALITY ON THE TARGET. "Somewhere between h and h_target" is also
   * satisfied by a limiter that does nothing when the two are close and by one that freezes the
   * node, which are two separate mutations below. */
  var sxC = exFix(1e-4, 1250, 600, 2000);
  var mC = C.totalMass(sxC);
  var hTgt = C.hAtTarget(600, 15.41, true);
  var rC = C.step(sxC, 0.02, {});
  ckT('past the bound the node lands ON the wall\'s own enthalpy — it does not overshoot past it',
      rC.limiterBound >= 1 && isFinite(sxC.nodes[0].h) &&
      Math.abs(sxC.nodes[0].h - hTgt) < 5,
      'landed ' + sxC.nodes[0].h.toFixed(1) + ' kJ/kg on a wall enthalpy of ' + hTgt.toFixed(1) +
      '; the unlimited form is ' +
      (1250 + 0.02 * C.wallG0(sxC.nodes[0].wall, 1, W.quality(1250, 15.41)) * (600 - TfA) /
       (1e-4 * 700)).toExponential(3));
  ckT('...and the step still closes mass, clamps nothing, and COUNTS what it withheld',
      isFinite(sxC.P) && Math.abs(C.totalMass(sxC) - mC) < 1e-6 * mC &&
      rC.enthalpyClamped === 0 && rC.limiterWithheld_kJ !== 0,
      'P = ' + sxC.P.toFixed(4) + ' MPa, mass moved ' + (C.totalMass(sxC) - mC).toExponential(2) +
      ' kg, ' + rC.enthalpyClamped + ' clamped, ' + rC.limiterWithheld_kJ.toExponential(3) +
      ' kJ withheld and REPORTED rather than swallowed');

  /* THE PRE-CHECK IS EXACT — asserted as exactly that (2026-09-23, owner ruling "option 2").
   * The limiter books an exchange's bound only where `dt*(qIn+gUp) > m` says it could bind.
   * The claim is not "the plant looks the same"; it is "the skip produces the value the full
   * path would", so the fixture is stepped TWICE — with the skip, and with
   * `EXCHANGE_PRECHECK.forceFull` booking every node — and every node enthalpy, every wall lump
   * and the pressure must agree TO THE BIT.
   *
   * THE FIXTURE SPANS THE THRESHOLD ON PURPOSE: six nodes whose exchange Courant numbers
   * dt*G0/(cp*m) are 0.5, 0.9 (skipped — the skip must actually happen, or this compares the full
   * path with itself), 1.2, 1.5, 1.9 (just past it — where a MARGINAL over-skip lives, which
   * nothing else in the pwr2 gates could see: a factor-2 over-skip was measured BLIND to every
   * one of them) and 50 (deep past it), plus a ring flow for the advective half and a wall on
   * the first node. And the limiter must bind, or "identical" is vacuous. */
  (function () {
    var CS = [0.5, 0.9, 1.2, 1.5, 1.9, 50], P0 = 15.41, DTX = 0.02;
    var TFHx = VT ? VT.T_from_h : W.T_from_h, RHOx = VT ? VT.rho_from_h : W.rho_from_h;
    /* a body 3 K above the fluid: enough to relax toward, too little to move a rigid system's
     * pressure past the root-tracking limit (330 degC did, and every step came back HELD) */
    var T_BODY = TFHx(1250, P0) + 3;
    function build() {
      var nodes = CS.map(function (c, k) {
        var n = { id: 'x' + k, V: 0.05 * (k + 1), h: 1244 + 2 * k };
        if (k === 0) n.wall = { M_kg: 2.0e3, cp: 0.50, k: 45, A_m2: 40, t_m: 0.05, lumps: 2 };
        return n;
      });
      nodes.push({ id: 'big', V: 60.0, h: 1250 });
      var s = C.createSystem({ P: P0, nodes: nodes });
      s.nodes[0].wall.T[0] = s.nodes[0].wall.T[1] = T_BODY + 1;
      s._G0 = CS.map(function (c, k) {
        var m = s.nodes[k].V * RHOx(s.nodes[k].h, P0);
        return c * C.cpLocal(s.nodes[k].h, P0) * m / DTX;
      });
      return s;
    }
    function drive(s) {
      var heats = {}, ex = [], flows = [];
      CS.forEach(function (c, k) {
        var id = 'x' + k, kW = s._G0[k] * (T_BODY - TFHx(s.nodes[k].h, s.P));
        heats[id] = kW;
        ex.push({ node: id, kW: kW, T_c: T_BODY, G_kW_per_K: s._G0[k] });
        flows.push({ from: id, to: k + 1 < CS.length ? 'x' + (k + 1) : 'x0', mdot: 0.5 });
      });
      return { heats: heats, exchanges: ex, flows: flows };
    }
    function ride(forceFull) {
      var s = build(), bound = 0, skipped = 0, prev = C.EXCHANGE_PRECHECK.forceFull;
      C.EXCHANGE_PRECHECK.forceFull = forceFull;
      try {
        for (var n = 0; n < 25; n++) {
          var r = C.step(s, DTX, drive(s)); bound += r.limiterBound; skipped += r.exchangeSkipped;
        }
      }
      finally { C.EXCHANGE_PRECHECK.forceFull = prev; }
      var st = [s.P];
      s.nodes.forEach(function (nd) { st.push(nd.h); if (nd.wall) st = st.concat(nd.wall.T); });
      return { st: st, bound: bound, skipped: skipped };
    }
    var fast = ride(false), full = ride(true), diff = 0;
    for (var q = 0; q < full.st.length; q++) if (!Object.is(fast.st[q], full.st[q])) diff++;
    ckT('the exchange pre-check is EXACT — skipping the bound where it cannot bind is bit-identical ' +
        'to booking it everywhere, on a fixture that binds',
        /* non-vacuous BOTH ways: the fast ride must actually SKIP (or the A/B compares the full
         * path with itself) and the limiter must actually BIND (or there is nothing to be exact
         * about); the forced ride must skip nothing (or the switch is dead) */
        diff === 0 && full.bound >= 50 && fast.bound === full.bound &&
          fast.skipped > 0 && full.skipped === 0,
        diff + ' of ' + full.st.length + ' state values differ; ' + fast.skipped +
        ' exchange node-steps skipped (skip ride) vs ' + full.skipped + ' (forced); limiter bound ' + fast.bound +
        ' (skip) vs ' + full.bound + ' (forced full) node-steps over 25 steps, Courant ' +
        CS.join(' / '));
  })();


  /* ---- THE ENTHALPY ENVELOPE (added 2026-08-17) -------------------------------------------
   * The state had no bound while every reader had one, so a node boiling dry ran `h` to 1e+304
   * and then to NaN — invisible, because `T_from_h` and `rho_from_h` saturate and the gauges
   * stayed plausible throughout. Both halves are checked: that it does NOT fire in normal
   * service, and that it DOES fire and holds when driven out of range. */
  if (!quiet) console.log('\nTHE ENTHALPY ENVELOPE  [the state had no wall while every reader had one]');
  /* HALF ONE: a normal step must not clamp. A version that clamped everything would satisfy
   * every "it holds" check below and quietly pin the whole plant at the ceiling. */
  var sysN = ring(3, 15.41, [1250, 1300, 1350]);
  var rN = C.step(sysN, 0.02, { flows: ringFlows(sysN, 100), heats: { n0: 5000 } });
  ckT('a normal step clamps NOTHING and discards no energy',
      rN.enthalpyClamped === 0 && rN.enthalpyDiscarded_kJ === 0,
      'clamped ' + rN.enthalpyClamped + ', discarded ' + rN.enthalpyDiscarded_kJ + ' kJ');

  /* HALF TWO: drive one node past the ceiling. 2e6 kW into a 2 m3 node is the boil-dry case in
   * miniature — the same divide-by-a-vanishing-mass that took the real plant to 1e+304. */
  var sysX = ring(2, 1.0, [2600, 2600]);
  var rX = null;
  for (var xi = 0; xi < 200; xi++) rX = C.step(sysX, 0.02, { heats: { n0: 2.0e6 } });
  /* THE MODEL'S OWN CEILING, and at #516 item 9 that stopped being TV_MAX. Layer 0 now carries a
   * sourced ideal-gas branch above the validated range and `pwr2_core` clamps to TV_EXT_MAX, so a
   * fixture retyping TV_MAX here was a SECOND COPY of the constant that had quietly gone stale —
   * it reported a 4637 kJ/kg ceiling against a plant clamping at 9590. Read from LIMITS, never
   * retyped, so the next time that boundary moves this fixture moves with it. */
  var hCeil = W.h_v(W.LIMITS.TV_EXT_MAX, sysX.P);
  /* ⚠ ASSERTED AS AN EQUALITY, NOT AS "at most". The first version asked only that `h` stay BELOW
   * the ceiling, and the injection self-test found it blind to a ceiling built from the LIQUID
   * limit instead of the vapour one — which pins every steam node ~2400 kJ/kg too low and
   * satisfies "at most" perfectly. A one-sided check on a clamp can only ever see the clamp
   * failing OPEN; the interesting failure is it closing in the wrong place. */
  ckT('a node driven past the vapour ceiling is HELD AT it — not above it and not below it',
      isFinite(sysX.nodes[0].h) && Math.abs(sysX.nodes[0].h - hCeil) < 1.0,
      'h = ' + sysX.nodes[0].h.toFixed(1) + ' kJ/kg against a ceiling of ' + hCeil.toFixed(1));
  ckT('...and the clamp SAYS SO rather than absorbing it silently',
      rX.enthalpyClamped > 0 && rX.enthalpyDiscarded_kJ > 0,
      rX.enthalpyClamped + ' node(s), ' + (rX.enthalpyDiscarded_kJ / 1e6).toFixed(2) +
      ' GJ discarded this step — the absurd size IS the signal that the plant left the range');
  ckT('...and NOTHING in the system is NaN afterwards, which is the whole point',
      sysX.nodes.every(function (n) { return isFinite(n.h); }) && isFinite(sysX.P) &&
      isFinite(sysX.M_total), '');

  /* THE MASS BOOKKEEPING IS THE CHECK THAT CAUGHT MY OWN FIRST VERSION. Clamping AFTER the
   * solve left the solve balancing one set of densities while the state held another — up to
   * 0.24 kg/m3 apart at the table edge, re-introduced every step a node sits out of range. The
   * clamp has to be inside `F(P)`. A closed system's mass is moved only by boundary sources, so
   * with none supplied it must be EXACTLY unmoved however hard the nodes are driven. */
  /* ⚠ 8e6, NOT 2e6, SINCE #516 item 9. This fixture's job is to make the CLAMP BIND HARD, so
   * that clamping inside versus outside the pressure solve gives measurably different densities.
   * The ceiling moved from h_v(1000 degC) to h_v(3000 degC) and 2e6 now lands the raw enthalpy
   * only just past it — the density disagreement fell under the residual and the injection
   * self-test reported this check BLIND to the mutation it exists for. Driving harder restores
   * the separation without changing anything the check claims. */
  var sysM = ring(2, 1.0, [2600, 2600]);
  var M_before = sysM.M_total;
  for (xi = 0; xi < 200; xi++) C.step(sysM, 0.02, { heats: { n0: 8.0e6 } });
  ck('a closed system driven past the ceiling conserves M_total EXACTLY',
     sysM.M_total, M_before, 1e-9, 'kg');
  /* AND THE SOLVE MUST AGREE WITH THE STATE IT STORED. Recomputing node masses from the stored
   * enthalpies has to reproduce M_total. This is what goes wrong when the clamp sits outside the
   * solve — the solve balances one set of densities and the state holds another.
   *
   * ⚠ THE TOLERANCE IS THE SOLVE'S OWN REPORTED RESIDUAL, not a number I chose, and the first
   * version asked for 1e-6 kg and failed at 1.33e-5. That was the check being written tighter
   * than the CAPPED bisection it is measuring through: `solveP` stops at 8 iterations by ruling,
   * so `F(sol.P)` is non-zero BY DESIGN and this file already reports it. Measured here, the
   * reconstruction is out by -1.33e-5 kg against a reported residual of -1.54e-5 — the whole
   * discrepancy is the cap. Asserting against `residual` is what separates the two causes: a
   * clamp outside the solve misses by ~0.5 kg per step and grows, the cap does not. */
  var mSum = 0;
  for (xi = 0; xi < sysM.nodes.length; xi++) {
    mSum += sysM.nodes[xi].V * (VT ? VT.rho_from_h : W.rho_from_h)(sysM.nodes[xi].h, sysM.P);
  }
  var rM = C.step(sysM, 0, {});          /* zero-length step: reports the residual, moves nothing */
  /* ⚠ AND AN ABSOLUTE BOUND, ADDED AT #516 item 9 — because the relative one is SELF-DEFEATING
   * and the injection harness caught it saying so. `residual` is the solve's own miss, and a
   * clamp moved outside the solve inflates BOTH the reconstruction error and the residual it is
   * measured against, so the tolerance grows with the defect. It survived only while the defect
   * outran that growth; once the ceiling moved to the extension the two grew together and this
   * check went BLIND to the mutation it exists for. The absolute half cannot move with the
   * mutant: the file's own measurements are ~1.3e-5 kg for the capped bisection against ~0.5 kg
   * per step and GROWING for a clamp outside the solve, so 1e-3 kg sits two orders clear of the
   * cause this check accepts and hundreds clear of the one it must reject. */
  ckT('...and the STORED enthalpies reproduce that mass to the SOLVE\'S OWN residual',
      Math.abs(mSum - sysM.M_total) <= Math.abs(rM.residual) * 1.5 + 1e-9 &&
      Math.abs(mSum - sysM.M_total) < 1e-3,
      'reconstruction out by ' + (mSum - sysM.M_total).toExponential(3) +
      ' kg against a reported solve residual of ' + rM.residual.toExponential(3) +
      ' — the capped bisection, not the clamp');

  /* ---- THE BEYOND-MODEL LATCH (#487) -------------------------------------------------------
   * The filed failure: a blowdown that made the 0.1 MPa floor mass-inconsistent went NaN one
   * step after the enthalpy clamp first fired. The latch is BOTH-HALVES by design — a solve
   * pinned at the floor (flooredLow) while nodes clamp — because each half alone fires on a
   * healthy plant (the clamp fires transiently in a 50 cm2 break; the floor is touched benignly
   * whenever mass still closes there). Driven here the way the plant cannot be driven from
   * outside: a sink at the floor until the target mass leaves the representable range. */
  if (!quiet) console.log('\nTHE BEYOND-MODEL LATCH (#487)  [held state, flowing time, never NaN]');
  var sysZ = C.createSystem({ nodes: [{ id: 'a', V: 2.0, h: 400 }], P: 0.2 });
  var rZ = null, latchedZ = false, pPre = null, hPre = null;
  for (var kz = 0; kz < 200 && !latchedZ; kz++) {
    pPre = sysZ.P; hPre = sysZ.nodes[0].h;      /* #518 — the state the latching step STARTED from */
    rZ = C.step(sysZ, 0.02, { sources: [{ node: 'a', mdot: -800, h: 400 }], heats: { a: -200000 } });
    if (rZ.beyond_model) latchedZ = true;
  }
  ckT('a floor the solve cannot close mass at LATCHES beyond_model instead of integrating on',
      latchedZ && isFinite(sysZ.P) && isFinite(sysZ.nodes[0].h),
      latchedZ ? 'latched at step ' + kz + ' with P ' + sysZ.P.toFixed(3) +
                 ' MPa and h finite — the pre-latch build went NaN here'
               : 'never latched in 200 sink-driven steps at the floor');
  /* ---- #518: NOTHING IS ADOPTED ON THE LATCHING STEP -----------------------------------------
   * The two blowdown latches used to fire AFTER committing h and P, so the state frozen for the
   * player was the very step the guard had just rejected as uncomputable. MEASURED on a large
   * break with the station blacked out: the last good step read 17.6 psia, the held snapshot read
   * 14.5 — the property floor, i.e. the rejected value — and #520 then put a dialog in front of
   * exactly that board, promising it showed "the last valid reading". The root-jump guard had
   * this right from the start ("hold THIS step, nothing adopted"); these two now match it.
   * BYTE-IDENTICAL is the assertion, not "close": a partial adoption is the defect. */
  ckT('...and the latching step ADOPTS NOTHING — the held state is the one it started from (#518)',
      latchedZ && sysZ.P === pPre && sysZ.nodes[0].h === hPre && rZ.held === true && rZ.dP === 0,
      latchedZ ? 'P ' + sysZ.P.toFixed(4) + ' and h ' + sysZ.nodes[0].h.toFixed(2) +
                 ' byte-identical to the step entry; held true, dP 0'
               : 'never latched');
  var Pz = sysZ.P, hz = sysZ.nodes[0].h, tz = sysZ.simTime;
  var rZ2 = C.step(sysZ, 0.02, { sources: [{ node: 'a', mdot: -800, h: 400 }],
                                 heats: { a: -200000 } });
  ckT('...and the held step FREEZES state while time flows — a hold, not a crash and not physics',
      rZ2.held === true && rZ2.dP === 0 && sysZ.P === Pz && sysZ.nodes[0].h === hz &&
      sysZ.simTime === tz + 0.02 && rZ2.junction.length === 1 && rZ2.junction[0].dm_dt === 0 &&
      rZ2.transfers === 0 && rZ2.iterations === 0,
      'P and h byte-identical through a driven step, simTime += dt exactly, junctions zero, and ' +
      'transfers/iterations ZERO — the signature of the STANDING hold. Without those two the ' +
      'pre-commit guard (#518) satisfies every other clause on this state, so deleting the ' +
      'standing branch went BLIND: the guard re-fires each step and holds it anyway, correctly, ' +
      'but by a different route and at the cost of a solve the frozen plant does not need.');
  /* ---- THE #499 GUARDS, AT THEIR OWN LAYER (migrated 2026-08-20g) ------------------------
   * These lived as facade-gate fixtures until the control/instrument switchovers MOVED the
   * facade trajectories: both now escape through the kinetics-runaway family first, so the
   * inner thermodynamic guards never fire there and their facade mutations went blind. The
   * guards are THIS layer's; direct synthetic states exercise them deterministically —
   * measure at the probe's own layer. */
  (function () {
    /* ROOT-TRACKING: force the target mass FAR from the current root in one step — the solve
     * lands > 2 MPa away and must REFUSE + latch, holding P and h unchanged. */
    var sysJ = ring(4, 15.0, [1400, 1400, 1400, 1400]);
    C.step(sysJ, 0.02, { flows: ringFlows(sysJ, 150) });
    var Pbefore = sysJ.P;
    sysJ.M_total = sysJ.M_total * 1.35;      /* a hand-teleported mass no flow produced */
    var rJ = C.step(sysJ, 0.02, { flows: ringFlows(sysJ, 150) });
    ckT('a hand-moved mass whose root sits far away is REFUSED: latch, hold, report the jump',
        rJ.held === true && rJ.beyond_model === true && sysJ.beyond_model === true &&
        Math.abs(sysJ.P - Pbefore) < 1e-9 && typeof rJ.rootJump_mpa === 'number' &&
        Math.abs(rJ.rootJump_mpa) > 2.0,
        'rootJump ' + (rJ.rootJump_mpa === undefined ? '?' : rJ.rootJump_mpa.toFixed(2)) +
        ' MPa, P held at ' + sysJ.P.toFixed(3));
    /* BOTH-WALLS: the latch counts nodes whose CLAMP BINDS this step, so the excursion must
     * happen IN the step — and it must trip ONLY this guard. Three fixture generations died
     * here, each caught by the injection self-test: pre-placed wall values mix back inside on
     * the first flow (no clamp); symmetric heats on equal volumes move the mass projection so
     * far the FLOOR or ROOT-JUMP guard fires first and masks the mutation. ASYMMETRIC volumes
     * are the answer — two tiny nodes take opposed heats (huge delta-h, negligible mass
     * shift) while two huge nodes anchor the root: P stays at 5.1 MPa, both walls clamp, and
     * only the walls latch can claim the catch. */
    var sysW = C.createSystem({ nodes: [
      { id: 'n0', V: 0.01, h: 1000 }, { id: 'n1', V: 0.01, h: 1000 },
      { id: 'n2', V: 50, h: 1000 }, { id: 'n3', V: 50, h: 1000 }], P: 5.0 });
    var fW = [{ from: 'n0', to: 'n1', mdot: 0.1 }, { from: 'n1', to: 'n2', mdot: 0.1 },
              { from: 'n2', to: 'n3', mdot: 0.1 }, { from: 'n3', to: 'n0', mdot: 0.1 }];
    /* ⚠ 5e6, NOT 2e6, SINCE #516 item 9. The ceiling moved from h_v(1000 degC) to h_v(3000 degC)
     * — 4,637 to 9,590 kJ/kg at this pressure — and 2e6 kW over one 0.02 s step lifts a 0.01 m3
     * node about 5,000 kJ/kg, which used to clear the old ceiling and no longer clears the new
     * one. The fixture stopped producing its own subject and this check went quietly green-then-
     * red. Scaled on BOTH nodes equally so the opposed heats still cancel in the mass projection,
     * which is what keeps the floor and root-jump guards from firing first and masking the
     * mutation — the failure mode the three earlier fixture generations died of. */
    var rW = C.step(sysW, 0.02, { flows: fW, heats: { n0: 5e6, n1: -5e6 } });
    ckT('nodes clamped on BOTH envelope walls at once latch beyond-model (the oscillation)',
        sysW.beyond_model === true && rW.enthalpyClamped === 2 &&
        sysW.P > 4.5 && sysW.P < 5.5,
        'both walls clamped at P ' + sysW.P.toFixed(2) + ' MPa — no floor, no root-jump, ' +
        'only this guard');
  })();

  /* ---- #535: a CEILING-ONLY pin with a healthy pressure root latches on PERSISTENCE.
   * The both-walls fixture above with the negative heat dropped: one tiny node takes heat
   * for ever, pins on hHi and discards every step, while the pressure root never moves and
   * the floor is never touched — so neither older arm can fire. Pre-#535 this ran
   * UNLATCHED indefinitely (the loss-of-heat-sink immortality: 79 % of decay heat deleted
   * for 8 h with every health flag green). The latch must NOT fire on first contact — a
   * 50 cm2 break touches the ceiling for 4.26 s healthy — and MUST fire once the hold
   * passes CEIL_HOLD_LATCH_S = 60 s of continuous discard. ---- */
  (function () {
    var sysC = C.createSystem({ nodes: [
      { id: 'n0', V: 0.01, h: 1000 }, { id: 'n1', V: 0.01, h: 1000 },
      { id: 'n2', V: 50, h: 1000 }, { id: 'n3', V: 50, h: 1000 }], P: 5.0 });
    var fC = [{ from: 'n0', to: 'n1', mdot: 0.1 }, { from: 'n1', to: 'n2', mdot: 0.1 },
              { from: 'n2', to: 'n3', mdot: 0.1 }, { from: 'n3', to: 'n0', mdot: 0.1 }];
    var latchedAt = null, notAt30 = null, rC = null;
    for (var iC = 0; iC < 3300; iC++) {
      /* 5e6 for the same reason as the both-walls fixture above (#516 item 9): the ceiling
       * moved and 2e6 no longer reaches it, so nothing was pinned and nothing could latch. */
      rC = C.step(sysC, 0.02, { flows: fC, heats: { n0: 5e6 } });
      var tC = (iC + 1) * 0.02;
      if (Math.abs(tC - 30) < 0.011) notAt30 = sysC.beyond_model !== true;
      if (sysC.beyond_model === true && latchedAt === null) latchedAt = tC;
    }
    ckT('a ceiling-only pin latches beyond-model on SUSTAINED discard — and not before',
        /* The pressure band is a FIXTURE descriptor, not the claim — it says the ride stayed at
         * a moderate pressure so this is a ceiling-only pin rather than a floor case. The
         * heat was scaled to 5e6 at #516 item 9 to reach the moved ceiling, which carries P to
         * 5.55 instead of 5.5; band widened to match the fixture, and the CLAIM (latches at the
         * 60 s persistence threshold, and not at 30 s) is untouched and still exact. */
        latchedAt !== null && latchedAt > 55 && latchedAt < 66 && notAt30 === true &&
        sysC.P > 4.5 && sysC.P < 6.0,
        'latched at ' + (latchedAt === null ? 'NEVER' : latchedAt.toFixed(2) + ' s') +
        ' (healthy at 30 s: ' + notAt30 + '), P ' + sysC.P.toFixed(2) +
        ' MPa — pre-#535 this state ran unlatched for ever');
  })();

  /* ---- 8. THE METAL WALL (#574) -----------------------------------------------------------
   * *(OWNER, 2026-08-12: "each node should carry the heat capacity of its own metal wall";
   * OWNER RULING, 2026-08-28: "All eleven nodes".)* The specification named `M_wall`, `cp_wall`,
   * `A`, `T_wall[]` and `Q_wall` and the nodes were built without any of them, while
   * `pwr2_geometry` shipped `wallLumps` on all eleven with ZERO consumers — a table that read
   * as a working feature. These checks are what stop that recurring. */
  if (!quiet) console.log('\nMETAL WALLS  [the spec named them and the nodes were built without them]');
  function walledNode(h, lumps, M, A, t) {
    return { id: 'w0', V: 2.0, h: h,
             wall: { M_kg: M, cp: 0.5, k: 40, A_m2: A, t_m: t, lumps: lumps } };
  }
  /* ⚠ THE ZERO CHECK IS THE ONE THAT CATCHES A SIGN ERROR, and it passes on the PRE-#574 plant
   * too (no wall, no heat) — which is what makes it a better check rather than a fitted one. */
  (function () {
    var sysW = C.createSystem({ nodes: [walledNode(1250, 1, 20000, 20, 0.1)], P: 15.41 });
    var r = C.step(sysW, 0.02, {});
    ckT('a wall AT its fluid temperature moves EXACTLY nothing',
        r.wallHeat_kW === 0 && sysW.nodes[0].wall.T[0] === sysW.nodes[0].wall.T[0],
        'wallHeat ' + r.wallHeat_kW + ' kW — the check a sign error cannot survive');
  })();
  /* THE DIRECTION, and the energy that goes with it. */
  (function () {
    var sysW = C.createSystem({ nodes: [walledNode(1250, 1, 20000, 20, 0.1)], P: 15.41 });
    var w = sysW.nodes[0].wall, T0 = w.T[0];
    w.T[0] = T0 + 50;                                   /* metal hotter than its water */
    var U0 = C.internalEnergy(sysW), h0 = sysW.nodes[0].h;
    var Q = 0;
    for (var i = 0; i < 500; i++) Q += C.step(sysW, 0.02, {}).wallHeat_kW * 0.02;
    var U1 = C.internalEnergy(sysW);
    ckT('a HOT wall heats its fluid and cools itself — both, and by the same joules',
        sysW.nodes[0].h > h0 && sysW.nodes[0].wall.T[0] < T0 + 50 && Q > 0,
        'fluid ' + h0.toFixed(1) + ' -> ' + sysW.nodes[0].h.toFixed(1) + ' kJ/kg, wall ' +
        (T0 + 50).toFixed(1) + ' -> ' + sysW.nodes[0].wall.T[0].toFixed(1) + ' degC, ' +
        Q.toFixed(0) + ' kJ moved');
    /* THE WALL'S ENERGY IS IN THE BUDGET. Without it the layer's own 3e-4 conservation claim
     * silently absorbs every joule the metal takes up or gives back, and a budget that absorbs
     * the thing being added has stopped measuring anything. */
    ckT('...and the CLOSED system still conserves internal energy to the layer\'s own budget',
        Math.abs(U1 - U0) / Math.abs(U0) < 3e-4,
        'dU/U = ' + (Math.abs(U1 - U0) / Math.abs(U0)).toExponential(2) +
        ' with the wall counted; counting only the fluid it would read ' +
        (Math.abs(Q / U0)).toExponential(2));
  })();
  /* ⚠ THE LUMP CHAIN IS A CHAIN, AND THIS IS THE CHECK THAT CATCHES IT WIRED IN PARALLEL —
   * which behaves like one fat lump, responds too fast, and looks entirely reasonable from
   * outside. `wallLumps: 3` exists because the vessel shell is 114 mm and its own diffusion
   * time is ~1,080 s; a parallel wiring would throw that away silently. */
  (function () {
    var sysW = C.createSystem({ nodes: [walledNode(1250, 3, 30000, 20, 0.12)], P: 15.41 });
    var w = sysW.nodes[0].wall;
    for (var i = 0; i < 3; i++) w.T[i] += 60;           /* a hot wall, uniformly */
    var d0 = [], seen = [w.T[0], w.T[1], w.T[2]];
    for (i = 0; i < 2000; i++) C.step(sysW, 0.02, {});
    d0 = [seen[0] - w.T[0], seen[1] - w.T[1], seen[2] - w.T[2]];
    ckT('the lumps are a CHAIN: the inner one gives up its heat first, the outer one last',
        d0[0] > d0[1] && d0[1] > d0[2] && d0[2] > 0,
        'dropped ' + d0.map(function (x) { return x.toFixed(2); }).join(' / ') +
        ' degC inner->outer over 40 s — wired in PARALLEL all three would fall together');
    ckT('...and the OUTERMOST lump is adiabatic — no heat leaves the plant through the wall',
        w.T[2] > w.T[1],
        'outer ' + w.T[2].toFixed(2) + ' > middle ' + w.T[1].toFixed(2) +
        ' degC: it can only lose heat INWARD');
  })();
  /* THE FILM FOLLOWS THE FLOW, AND HAS A FLOOR. A stopped loop is exactly when stored wall heat
   * matters; a film that went to zero there would decouple the metal in the one regime the
   * feature exists for. */
  (function () {
    var full = C.wallFilm(1, 0), half = C.wallFilm(0.5, 0), dead = C.wallFilm(0, 0);
    ckT('the wall film scales with flow^0.8 and FLOORS at natural convection',
        Math.abs(full - C.WALL_FILM.h_rated_W_m2K) < 1e-9 &&
        Math.abs(half - C.WALL_FILM.h_rated_W_m2K * Math.pow(0.5, 0.8)) < 1e-9 &&
        dead === C.WALL_FILM.h_stagnant_W_m2K,
        full.toFixed(0) + ' / ' + half.toFixed(0) + ' / ' + dead.toFixed(0) +
        ' W/m2K at flow 1 / 0.5 / 0 — the floor is what keeps the metal coupled on a ' +
        'natural-circulation cooldown');
    /* ⚠ AND IT MUST FALL IN STEAM, WHICH THE FLOW HALF ABOVE CANNOT SEE. Leaving the phase term
     * out was a real defect in this feature's first cut: a dry, superheated core stayed coupled
     * to 88 t of metal through a LIQUID film, the metal absorbed 1,100 MJ, and an unmitigated
     * break with no emergency cooling stopped reaching the 10 CFR 50.46 clad limit at all.
     * BOTH branches need it and they need DIFFERENT factors — forced convection takes the
     * Dittus-Boelter group ratio (0.5), free convection takes the conductivity ratio (~0.1),
     * and using the forced one for the floor was the second half of the same defect. */
    var wetF = C.wallFilm(1, 0), dryF = C.wallFilm(1, 1);
    var wetS = C.wallFilm(0, 0), dryS = C.wallFilm(0, 1);
    ckT('...and it FALLS IN STEAM, on both branches and by different factors',
        Math.abs(dryF / wetF - C.WALL_FILM.vapor_ratio) < 1e-9 &&
        Math.abs(dryS / wetS - C.WALL_FILM.vapor_ratio_free) < 1e-9 &&
        C.WALL_FILM.vapor_ratio_free < C.WALL_FILM.vapor_ratio,
        'forced ' + wetF.toFixed(0) + ' -> ' + dryF.toFixed(0) + ' (x' +
        C.WALL_FILM.vapor_ratio + ', the Dittus-Boelter group), free ' + wetS.toFixed(0) +
        ' -> ' + dryS.toFixed(0) + ' (x' + C.WALL_FILM.vapor_ratio_free +
        ', the conductivity ratio) — one factor for both was worth 1,100 MJ');
  })();
  /* A NODE WITH NO WALL MUST BE UNTOUCHED — Layer 2's own fixtures are rigid and dry, and every
   * check above this section runs on one. If a wall-less node picked up a wall term by default,
   * all of them would be measuring a different plant than they say. */
  (function () {
    var sysD = C.createSystem({ nodes: [{ id: 'd0', V: 2.0, h: 1250 }], P: 15.41 });
    var r = C.step(sysD, 0.02, {});
    ckT('a node with NO wall stays rigid and dry — no wall is not a zero wall',
        sysD.nodes[0].wall === undefined && r.wallHeat_kW === 0, '');
  })();

}

console.log('\nPWR2 Layer 2 -- node/junction conservation core');
var C = loadFrom(SRC), rec = [];
runSuite(C, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

var MUTATIONS = [
  /* ---- THE METAL WALL (#574) ---- */
  ['the wall heat never reaches the fluid (the metal stores heat and nothing comes back)',
   '      dH[i] += Qw;', '      dH[i] += 0 * Qw;'],
  ['the wall heat has the wrong SIGN (a hot wall cools its fluid)',
   '    var Q = G0 * (w.T[0] - T_fluid);', '    var Q = G0 * (T_fluid - w.T[0]);'],
  ['the lumps are wired in PARALLEL — all of them see the fluid, none sees its neighbour',
   '      if (i === 0) net -= Q;\n      if (i > 0) net += w.Gc * (w.T[i - 1] - w.T[i]);\n' +
   '      if (i < w.n - 1) net += w.Gc * (w.T[i + 1] - w.T[i]);',
   '      net -= Q / w.n;'],
  ['the outermost lump leaks to ambient (heat leaves the plant through the vessel wall)',
   '      if (i < w.n - 1) net += w.Gc * (w.T[i + 1] - w.T[i]);',
   '      if (i < w.n - 1) net += w.Gc * (w.T[i + 1] - w.T[i]);\n' +
   '      else net += w.Gc * (20 - w.T[i]);'],
  ['the wall energy is left out of the conservation budget (the layer stops measuring)',
   '      for (var j = 0; j < w.n; j++) H += w.C * w.T[j];', ''],
  /* RE-ANCHORED when the film gained its PHASE term (#574) — the same two mutations, on the
   * lines the phase split moved them to. A third joins them: the phase term is what stops a
   * dry, superheated core being coupled to 88 t of metal through a LIQUID film, and leaving it
   * out cost 1,100 MJ of absorbed heat and made a core-melt sequence unreachable. */
  ['the film loses its natural-convection floor (a stopped loop decouples the metal)',
   '    return forced > floor ? forced : floor;', '    return forced;'],
  ['the film stops tracking flow (Dittus-Boelter\'s exponent dropped)',
   '                 ((1 - v) + v * WALL_FILM.vapor_ratio);',
   '                 ((1 - v) + v * WALL_FILM.vapor_ratio) * Math.pow(f, -WALL_FILM.dittus_exp);'],
  ['the film loses its PHASE term (steam coupled to the metal through a LIQUID film)',
   '    var floor  = WALL_FILM.h_stagnant_W_m2K * ((1 - v) + v * WALL_FILM.vapor_ratio_free);',
   '    var floor  = WALL_FILM.h_stagnant_W_m2K;'],
  ['the wall is constructed at a fixed temperature instead of its fluid\'s (every IC rings)',
   '      if (n.wall) node.wall = buildWall(n.wall, TFH(n.h, spec.P));',
   '      if (n.wall) node.wall = buildWall(n.wall, 20);'],
  ['the half-lump of metal in series with the film is dropped (a thick wall responds thin)',
   '    return 1 / (1 / hA + w.R_half_KW);', '    return hA;'],
  ['the root-tracking limit is deleted (a vanished root is ADOPTED as a teleport)',
   'var P_JUMP_MAX = 2.0;',
   'var P_JUMP_MAX = 1e9;'],
  /* ⚠ ANCHORS RE-CUT (#518). The two latches were separate post-commit statements; they are now
   * ONE pre-commit condition, because latching after adopting meant the held plant was the very
   * step the guard had just rejected. Each half is still mutated on its own. */
  ['the both-walls latch is deleted (the near-floor oscillation runs unlatched)',
   '(wallHi > 0 && wallLo > 0)', '(false)'],
  ['the ceiling persistence latch is deleted (#535 — loss of heat sink is immortal again)',
   '        sys._ceilHold > CEIL_HOLD_LATCH_S', '        false'],
  ['the ceiling hold never accumulates (#535 — the counter resets every step)',
   "    sys._ceilHold = ceilClamped > 0 ? (sys._ceilHold || 0) + dt : 0;",
   "    sys._ceilHold = 0;"],
  ['the beyond-model latch never fires (#487 — the pre-latch build, which went NaN)',
   '(sol.flooredLow && clampedNodes > 0)', '(false)'],
  /* The latch STAGES the new enthalpies and adopts them only past the guards (#518). Writing
   * them straight into the nodes is the pre-#518 behaviour: the held plant becomes the very step
   * the guard rejected. */
  ['the latch ADOPTS the rejected step before holding (#518 — the held plant is the blow-up)',
   'h_next[i] = R ? R.H[i] : h_new;                     /* #518 — STAGED, not written yet */',
   'sys.nodes[i].h = h_new; h_next[i] = h_new;'],
  ['the held step keeps integrating (the hold is announced but not performed)',
   '    if (sys.beyond_model) {\n      sys.simTime += dt;', '    if (false) {\n      sys.simTime += dt;'],
  /* THE COURANT LIMITER AND THE PER-NODE FLOOR (#588, 2026-09-21). Four ways to lose them, and
   * the first two are the ones a later reader is most likely to produce by "simplifying". */
  ['the Courant limiter is deleted (the advective update overshoots past its own donor)',
   'if (cIn > 0 && dt * cIn > m_n[i]) {', 'if (false) {'],
  /* The limiter must be ONE-SIDED. Applying it whenever there is any inflow at all makes every
   * node land on its donor every step — which satisfies "does not overshoot" perfectly and
   * destroys the plant. This is the mutation that makes HALF ONE of the check load-bearing. */
  /* ⚠ 11 red -> 6 red since the exchange pre-check (2026-09-23), and that is expected, not a
   * lost check: this mutant replaces the bind test the pre-check's proof is written against, so
   * on a node where the pre-check has skipped booking, `gIn` is 0 and the mutant teleports the
   * node to its ADVECTIVE donor only. The pre-check's own two mutations below cover the skip. */
  ['the limiter binds ALWAYS, not only past Courant 1 (every node teleports to its donor)',
   'if (cIn > 0 && dt * cIn > m_n[i]) {', 'if (cIn > 0) {'],
  /* The limited value must be the DONOR-WEIGHTED mean, not the node's own enthalpy frozen.
   * "Freeze the node when the step is too big" is the obvious wrong fix and it is stable, so
   * nothing but an equality check on the donor can tell the two apart. */
  ['the limiter FREEZES the node instead of landing it on the donor (stable, and wrong)',
   'var aLim = chIn / cIn + dt * dHq / m_n[i];', 'var aLim = sys.nodes[i].h;'],
  /* THE RING SOLVE (#929) */
  ['#929 re-armed: the ring is never solved', 'var R = null, ring = drivers.ring;', 'var R = null, ring = null;'],
  ['the ring is solved on every step', 'if (Math.abs(want - m_n[n10]) > RING_TRIGGER * m_n[n10])', 'if (true)'],
  ['the last plain step\'s flows are never settled', 'if (!carried) ringOwed();', ''],
  ['a ring solve\'s own flows are carried a second time', 'var carried = !!(drivers.ring && sys.ringPaid);', 'var carried = false;'],
  ['water drawn upstream is not taken out of the node it came from', 'A -= gaveE; B -= gave;', ''],
  ['a heat exchange gives the water half of what the other side booked', 'R.took[x.k] = x.G * (x.T - T + short); }\n    return h;', 'R.took[x.k] = x.G * (x.T - T + short); }\n    return (A + 0.5 * sum) / B;'],
  ['an exchange is worked at the enthalpy the water started with', 'ex.G += g0; ex.GT += g0 * xT[i];', 'g0 *= 1e-9; ex.G += g0; ex.GT += dt * xQ[i];'],
  ['the wall keeps the heat the water did not take', 'xOf[i].T[0] += xBack[i] / xOf[i].C;', ''],
  ['the caller is not told what the water did not take', 'refused[xOf[i]] = (refused[xOf[i]] || 0) + xBack[i];', 'refused[xOf[i]] = 0;'],
  ['a plain step at the bound hands nothing back', 'xBack[kb] = dt * xQ[kb] -', 'xBack[kb] = 0 * dt * xQ[kb] - 0 *'],
  ['a break off the node average pays nothing into the ring solve (#946)',
   'else if (s.mdot < 0) R.num[A] += dt * s.mdot * (s.h - R.h0[A]);', ''],
  ['a cliff in the total is left open', 'if (Math.abs(ringWalk(R, sol.P)) <= 0.1 ||', 'ringWalk(R, sol.P); if (true ||'],
  ['a node hydrogen leaves, just at boiling, is left on one side of the jump', 'if (Math.abs(m - reach + skip - q) > 0.01 &&', 'if (false &&'],
  ['arrivals are left out of the mixing', 'B += past; }', '}'],
  ['residual projects from the wrong pressure again', 'residual: held - M_target,', 'residual: F(sol.P),'],
  ['hydrogen steps are not solved', 'R.T_K = gasOn ? T_K : null;', 'R.T_K = null;'],
  /* ---- THE EXCHANGE HALF (#588, second half, 2026-09-21). Five ways to lose it, and the
   * SECOND is the one I actually built, measured and had to throw away. ---- */
  ['the exchange limiter is deleted (a heat exchange drives its fluid past the body it cools to)',
   '      gIn[node_i] += G;', '      gIn[node_i] += 0;'],
  /* THE CONDUCTANCE MUST BE THE HARDWARE'S. `Q/(h_target - h)` is the same thing algebraically
   * and a 0/0 numerically: it explodes as the fluid approaches the body, so the limiter fires
   * hardest on a plant at equilibrium. MEASURED with this form in: `sg_primary` 0.00006 K from
   * its own wall returned G = 1.753e+6 kg/s on a 5,500 kg node and withheld 5,059 kJ from a
   * healthy `hot_full_power` ride. This is the mutation the near-equilibrium check exists for. */
  ['the exchange conductance is the SECANT Q/dh, not the hardware G0/cp (it poles at equilibrium)',
   '      var G = G0_kW_per_K / cpLocal(sys.nodes[node_i].h, sys.P, T_fluid_c);   /* kW/K -> kg/s */',
   /* ⚠ REPLACEMENT RE-CUT 2026-09-23: `G` is now computed where the exchange is RECORDED, before
    * `dh` exists (the bound `h_t` is deferred to where it can bind), so the secant is spelled out
    * in full. Same defect, same value of `G` as the pre-split mutant. */
   '      var G = Q_kW / (hAtTarget(T_target_c, sys.P, Q_kW > 0) - sys.nodes[node_i].h);'],
  /* The limited value must be the TARGET, not the node frozen — the same one-sided-check trap as
   * the advective half, on the other conductance. */
  ['the exchange lands the node on its OWN enthalpy instead of the target (stable, and wrong)',
   '      ghIn[node_i] += G * h_t;', '      ghIn[node_i] += G * sys.nodes[node_i].h;'],
  /* The sign carve-out: a duty whose heat and whose temperature difference disagree is not a
   * relaxation on this node and must ride the unlimited remainder. Dropping the guard bounds a
   * term at a target it is moving AWAY from. */
  ['the not-a-relaxation carve-out is dropped (a term is bounded at a target it moves away from)',
   '      if (!(Q_kW * dh > 0)) return;', '      if (false) return;'],
  /* The inversion is one-to-many at saturation and the EQUALITY decides the branch. Swapping it
   * bounds a condensing node at h_g and freezes it with the wall still colder. */
  ['the inversion takes the wrong saturation branch (a condensing node is bounded at h_g)',
   '    if (heating ? (T_c < Ts) : (T_c <= Ts)) return W.h_l(T_c, P_mpa);',
   '    if (heating ? (T_c <= Ts) : (T_c < Ts)) return W.h_l(T_c, P_mpa);'],
  /* THE PRE-CHECK (2026-09-23, owner ruling "option 2"). The exchange bound is booked only where
   * `dt*(qIn + gUp) > m` says it could bind. Two ways to make the skip TOO AGGRESSIVE — skipping
   * where the bound does bind — and each must redden the exchange fixtures above. */
  ['the exchange pre-check skips ALWAYS (the bound is never booked, even where it binds)',
   'if (xUnsure[i] || !(dt * cUp <= m_n[i]) || EXCHANGE_PRECHECK.forceFull) {',
   'if (EXCHANGE_PRECHECK.forceFull) {'],
  /* THE MARGINAL ONE, and the reason the exactness check above exists: a skip that is too
   * aggressive by a factor of two was measured BLIND to every pwr2 gate (2026-09-23) while it
   * moved the core-damage chain's milestones ~9 s. Only the Courant 1.2 / 1.5 / 1.9 nodes see it. */
  ['the exchange pre-check is too aggressive by a factor of TWO (skips a bound at Courant 1-2)',
   '!(dt * cUp <= m_n[i])', '!(dt * cUp <= 2 * m_n[i])'],
  ['the exchange pre-check bounds with the ADVECTIVE half only (the conductance it skips is ignored)',
   'var cUp = qIn[i] + gUp[i];', 'var cUp = qIn[i];'],
  /* THE ENTHALPY ENVELOPE (2026-08-17). Three ways to get it wrong, and the third is the one
   * that actually happened to me: the clamp applied AFTER the solve instead of inside it. */
  ['the enthalpy state loses its ceiling (a dry node runs to 1e+304 and then NaN)',
   'var h_new = hClamp(h_raw);                 /* THE SAME function the solve used */',
   'var h_new = h_raw;'],
  ['the clamp binds SILENTLY — nothing is reported, so a caller cannot tell it left the range',
   'if (h_new !== h_raw) { clampedNodes++; discardedKJ += (h_raw - h_new) * (R ? R.D[i] : m_n[i]); }',
   'if (h_new !== h_raw) { discardedKJ += 0; }'],
  /* ⚠ RETIRED at #516 item 9 (2026-08-29), and retired rather than quietly deleted, because the
   * REASON is the interesting part and it may reverse.
   *
   * This mutation moved `hClamp` out of the pressure solve's density sum — the defect whose fix
   * the check "the STORED enthalpies reproduce that mass" was written for, and which the file's
   * own comment measures at ~0.5 kg per step and growing. Once Layer 0's ceiling moved from
   * h_v(1000 degC) to h_v(3000 degC) it stopped being observable at all: MEASURED clean against
   * mutant, the reconstruction error and the solved pressure agree TO THE LAST DIGIT
   * (2.832e-6 kg, P 1.7559) across every fixture tried — 1, 3, 10 and 200 steps, drives from
   * 2e6 to 2e8 kW, and a floor-side cold drive. The clamp normalises each node's stored enthalpy
   * every step, so the next step's PROJECTION starts at the ceiling and never travels far enough
   * above it for the in-solve clamp to bind; at the old, much lower ceiling the density
   * derivative was steep enough that it did.
   *
   * THE GUARD STAYS IN THE CODE. It is correct, it is cheap, and it binds again the moment the
   * ceiling comes down or a node arrives from outside already far out of range. What is retired
   * is the CLAIM THAT THIS GATE COVERS IT — manufacturing a fixture that separates a
   * behaviourally-inert mutation would be coverage theatre, and a green blind-spot count that
   * was earned that way is worth less than an honest note. Restore this entry if TV_EXT_MAX is
   * ever lowered. */
  /* ⚠ ANCHOR RE-POINTED at #516 item 9, when the clamp moved to the extension ceiling. */
  ['the envelope ceiling becomes the LIQUID limit (every vapour node pinned far too low)',
   'var hHi = W.h_v(W.LIMITS.TV_EXT_MAX, sys.P);', 'var hHi = W.h_l(W.LIMITS.T_MAX, sys.P);'],
  ['energy check fooled: drop the flow-work term from U',
   'return H - sys.P * 1000 * sys.V_total;', 'return H;'],
  ['donor-cell upwinding reversed (front smears backwards)',
   'var don = md > 0 ? A : B, rec = md > 0 ? B : A', 'var don = md > 0 ? B : A, rec = md > 0 ? A : B'],
  ['node mass integrated instead of derived (the over-determination)',
   'm_n[i] = sys.nodes[i].V * RHO(sys.nodes[i].h, sys.P);', 'm_n[i] = sys.nodes[i].V * 700;'],
  ['the isentropic term dropped from the closure',
   'a[k] + v[k] * (P - sys.P)', 'a[k]'],
  ['specific volume halved (the unit trap, at half strength)',
   'v[i] = 1000 * sys.nodes[i].V / m_n[i];', 'v[i] = 500 * sys.nodes[i].V / m_n[i];'],
  ['M_total moved by internal flows, not just boundary sources',
   'var M_target = sys.M_total + dt * dM;', 'var M_target = sys.M_total + dt * dM + 1e-4;'],
  ['simTime credited before the solve, not after (clock drifts)',
   'sys.simTime += dt;', 'sys.simTime += dt * 1.000001;'],
  ['iteration cap ignored',
   'while (iters < cap) {', 'while (iters < cap * 8) {'],
  ['bracket expansion gives up early (silent non-convergence)',
   'for (k = 0; k < 60; k++) {', 'for (k = 0; k < 1; k++) {'],
  ['heat applied to the wrong node',
   "dH[i] = heats[sys.nodes[i].id] || 0;", "dH[i] = heats[sys.nodes[(i + 1) % N].id] || 0;"],
  ['source enthalpy ignored (mass arrives with the wrong energy)',
   'dH[A] += s.mdot * (s.h - sys.nodes[A].h);', 'dH[A] += 0;'],
  ['junction flow reported as a modelled value, not a mass difference',
   'var rate = (m_new - m_n[i]) / dt;', 'var rate = 0;']
,
  /* The two an adversarial CONSTRUCTION pass found. Layers 3 and 4 had six more of the same
   * shape (D1 §31): every blind spot in this engine so far has been an initial condition, an
   * alias, or a dropped option -- never the physics the curated mutations were aimed at. */
  ['the extraMass hook silently dropped at construction (the pressurizer never connects)',
   'extraMass: spec.extraMass || null,', 'extraMass: null,'],
  ['a caller-supplied iterCap ignored (every plant pinned at the default)',
   'iterCap: spec.iterCap === undefined ? 8 : spec.iterCap,', 'iterCap: 8,']];

/* ---- THE CLEAN-RUN GUARD --------------------------------------------------------------
 * A MUTATION SELF-TEST IS ONLY MEANINGFUL IF THE UNMUTATED SUITE IS GREEN. If any check fails in
 * the clean run it fails in every mutant too, so `f2 > 0` holds unconditionally and EVERY mutation
 * is reported as caught. Coverage then reads 25/25 while the suite is measuring nothing.
 *
 * MEASURED in run_pwr2_kinetics.js, 2026-08-16: a fixture producing NaN made one check fail in the
 * clean run. The self-test reported 23/25. Fixing that ONE check dropped it to 21/25 -- the two
 * extra "caught" mutations had never been caught by anything, and both were genuinely blind.
 *
 * So the tally is REFUSED, not annotated, when the clean run is red. */
if (fail > 0) {
  /* PRINT THE SCORE FIRST. run_all parses this line to report drift; exiting without it
   * makes a legitimately-failing gate read as `score ?`, which is LESS informative than
   * before the guard existed. The guard refuses the MUTATION TALLY, not the tally line. */
  console.log('  ' + require('path').basename(__filename, '.js') + ': ' + pass +
              ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- ' + fail + ' check(s) failed in the CLEAN run.');
  console.log('  A failing check fails in every mutant too, so every mutation would report as');
  console.log('  caught and the coverage number would be a lie. Fix the check first.');
  process.exit(1);
}

console.log('\n' + '='.repeat(70));
console.log('  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
console.log('='.repeat(70));
var blind = 0;
MUT.select(MUTATIONS).forEach(function (m) {
  if (SRC.indexOf(m[1]) === -1) { console.log('  ERROR   anchor not found: ' + m[0]); blind++; return; }
  var r2 = [];
  try { runSuite(loadFrom(SRC.split(m[1]).join(m[2])), r2, true); }
  catch (e) { r2.push({ name: 'threw', ok: false }); }
  var f2 = r2.filter(function (r) { return !r.ok; }).length;
  if (f2 === 0) { blind++; console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0].padEnd(56) + f2 + ' red');
});

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUTATIONS.length - blind) + '/' + MUTATIONS.length +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_core: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0) ? 1 : 0);
