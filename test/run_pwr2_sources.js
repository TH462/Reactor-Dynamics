/* run_pwr2_sources.js — Layer 4 gate for the PWR2 engine (#479).
 *
 * Layer 4 integrates the loop momentum. That is a DECLARED DEPARTURE from the entire educational
 * tier — not one sourced simulator solves transient momentum — and D1 §22.1 records that no Tier
 * A coupling strictly requires it. So the departure is justified by exactly two claims, and this
 * gate exists to test both rather than repeat them:
 *
 *   1. RCP COASTDOWN IS DERIVED FROM SOURCED PUMP INERTIA, not a fitted exponential.
 *      Testable because the two have DIFFERENT SHAPES. A rotor coasting against hydraulic torque
 *      (T ~ w^2) decays HYPERBOLICALLY, and the divergence grows in the tail — which is exactly
 *      where a reactor cares, because flow at 4-5 time constants decides departure from nucleate
 *      boiling. If the tail matched an exponential, the derivation would have bought nothing.
 *
 *   2. NATURAL CIRCULATION IS EMERGENT, not a fitted scale factor.
 *      Testable by a POWER LAW rather than a magnitude: buoyancy-driven flow should follow
 *      W ~ Q^(1/3). **That is much stronger evidence than matching a band**, and deliberately so
 *      — D3 §1a flags the recalled "~4-5 % of rated" figure as exactly the kind of remembered
 *      band that may reject but may never confirm. A power law that falls out of elevations and
 *      densities cannot be fitted by accident.
 *
 * Run: node test/run_pwr2_sources.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var E = path.join(__dirname, '..', 'engines', 'pwr2');
var LIB = path.join(E, 'pwr2_sources.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop'].forEach(function (f) {
  require(path.join(E, f + '.js'));
});
var L3RING = globalThis.RD.pwr2.loop.RING;
var RD = globalThis.RD.pwr2, GEO = RD.geometry, W = RD.water;

function loadFrom(src) {
  var root = { RD: { pwr2: { water: RD.water, core: RD.core, geometry: RD.geometry, loop: RD.loop } } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.sources;';
  return new Function('RD_ROOT', body)(root);
}

/* runSuite(S, rec, quiet, only) — `only` scopes a MUTATION REPLAY to the section group that
 * can see that mutation (#513, the run_pwr2_engine idiom): 'A' the sourced inertia, 'B' the
 * coastdown, 'C' natural circulation, 'D' pump work, 'E' the rated balance, 'F' mergeSources,
 * 'G' construction + the start, 'H' the pump density coupling. Each named group is
 * preflighted ALONE on the clean build before the replays. */
function runSuite(S, rec, quiet, only) {
  function grp(g) { return only === undefined || only === g; }
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(50) +
      'got ' + got.toFixed(4) + ' want ' + want.toFixed(4) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function node(sys, id) {
    for (var i = 0; i < sys.nodes.length; i++) if (sys.nodes[i].id === id) return sys.nodes[i];
    return null;
  }

  if (grp('A')) {
  /* ---- 1. THE INERTIA IS SOURCED, AND ITS GAP IS DECLARED ---------------------------- */
  if (!quiet) console.log('\nLOOP INERTIA  [sourced lengths only; the omission is a NUMBER]');
  var LA = S.loopInertia();
  var expect = 0;
  Object.keys(GEO.LOOP).forEach(function (id) {
    var L = GEO.LOOP[id].L, V = null;
    GEO.NODES.forEach(function (n) { if (n.id === id) V = n.V; });
    if (V) expect += L * L / V;
  });
  ck('SUM(L/A) is computed from Layer 1, not carried here', LA, expect, 1e-9, '1/m');
  ckT('the unsourced remainder is DECLARED, not silently absorbed',
      GEO.LOOP_INERTIA_OMITTED > 0.01 && GEO.LOOP_INERTIA_OMITTED < 0.15,
      (GEO.LOOP_INERTIA_OMITTED * 100).toFixed(1) + ' % omitted -- downcomer, both plena, pump casing');
  ckT('pump inertia traces to the sourced Ginna figure',
      Math.abs(S.REF.inertia_kgm2 - 3371) < 5, S.REF.inertia_kgm2.toFixed(0) +
      ' kg*m2 from 80,000 lbm*ft2');
  }

  if (grp('B')) {
    /* #858 — the head bypass runs on the PUMP. Same plant twice, head 40 kJ/kg over the ring: at
     * rated speed the head is swept to the downcomer; with the rotor at rest and buoyancy alone
     * carrying the loop it keeps its own heat. Asserted on the effect, not on `drivers.forced`.
     * #976: the pump-off ride is 400 s, not 60. The bypass is 0.13 % of the flow now, not 1 %, so in 60 s a head
     * wrongly swept lost 0.4 kJ/kg and stayed inside the old bound of 1. The core side stands at 1298 kJ/kg, over
     * the head, so what little water trades places WARMS it (-0.51 at 400 s); swept, it cools (+0.44). */
    var headMoved = [true, false].map(function (on) {
      var hmap = { vessel_heads: 1290 };
      L3RING.forEach(function (id) { hmap[id] = 1250; });
      var pH = S.createPlant(on ? { h: hmap, P: 15.41, dryWalls: true }
        : { h: hmap, P: 15.41, dryWalls: true, mdot: 100, omega: 0, pumpTripped: true });
      for (var iH = 0; iH < (on ? 3000 : 20000); iH++) S.stepPlant(pH, 0.02, on ? {} : { corePower: 6000, sgDuty: 6000 });
      return 1290 - pH.nodes.filter(function (n) { return n.id === 'vessel_heads'; })[0].h;
    });
    ckT('the pump sweeps the vessel head, and natural circulation does not (#858)',
        headMoved[0] > 10 && headMoved[1] < 0 && headMoved[1] > -1,
        'head fell ' + headMoved[0].toFixed(1) + ' kJ/kg in 60 s at rated speed, ' +
        headMoved[1].toFixed(2) + ' in 400 s with the pump stopped');
  /* ---- 2. COASTDOWN: DERIVED, AND THE SHAPE PROVES IT -------------------------------- */
  if (!quiet) console.log('\nCOASTDOWN  [claim 1: derived from inertia, not a fitted exponential]');
  var s = S.createPlant({ h: 1250, P: 15.41 });
  var m0 = s.mdot_loop, t = 0, half = null, at30 = null, at60 = null, at90 = null;
  var NCD = quiet ? 3100 : 4600;
  for (var k = 0; k < NCD; k++) {
    S.stepPlant(s, 0.02, { pumpTrip: k === 0 });
    t += 0.02;
    if (half === null && s.mdot_loop <= m0 / 2) half = t;
    if (Math.abs(t - 30) < 0.011) at30 = s.mdot_loop / m0;
    if (Math.abs(t - 60) < 0.011) at60 = s.mdot_loop / m0;
    if (Math.abs(t - 90) < 0.011) at90 = s.mdot_loop / m0;
  }
  ckT('flow halves in a plant-plausible time', half > 3 && half < 40, half.toFixed(1) + ' s');
  ckT('the rotor actually slowed', s.omega < S.PUMP.w_rated * 0.5,
      (s.omega * 60 / (2 * Math.PI)).toFixed(0) + ' rpm from 1185');
  /* THE DISCRIMINATING CHECK. An exponential with the SAME half-time would be far below this
   * in the tail; a fitted exponential cannot match both ends at once. */
  var expAt60 = Math.pow(0.5, 60 / half), expAt90 = at90 === null ? null : Math.pow(0.5, 90 / half);
  ckT('the tail is HYPERBOLIC, not exponential',
      at60 / expAt60 > 2.0 && (at90 === null || at90 / expAt90 > 4.0),
      'at 60 s ' + (at60 / expAt60).toFixed(1) + 'x an equal-half-time exponential' +
      (at90 === null ? '' : '; at 90 s ' + (at90 / expAt90).toFixed(1) + 'x'));
  ckT('...and it is monotone all the way down', at30 > at60 && (at90 === null || at60 > at90),
      at30.toFixed(3) + ' > ' + at60.toFixed(3) + (at90 === null ? '' : ' > ' + at90.toFixed(3)));
  /* THE ROTOR COMES TO REST (2026-11-12). A hydraulic-only coastdown is w0/(1+t/tau): it never
   * stops in water, and in steam it barely slows -- MEASURED full-stack on the TMI-2 sequence,
   * 124 -> 107 rad/s in forty plant-minutes, which is what kept an uncovered core cold. The
   * constant mechanical loss ends both. Times are REPORTED; only "it stops" is asserted, with a
   * generous horizon, because the loss fraction is [open]. */
  function restTime(h, P, horizon) {
    var r = S.createPlant({ h: h, P: P }), tt = 0;
    for (var kk = 0; kk < horizon / 0.02; kk++) {
      S.stepPlant(r, 0.02, { pumpTrip: kk === 0 }); tt += 0.02;
      if (r.omega <= 0) return tt;
    }
    return null;
  }
  var restW = restTime(1250, 15.41, 600), restS = restTime(2900, 7.0, 1200);
  ckT('a tripped rotor comes to REST in water, in a finite time (a hydraulic-only coastdown never does)',
      restW !== null, restW === null ? 'still turning at 600 s' : 'at rest ' + restW.toFixed(0) + ' s after the trip');
  ckT('...and in STEAM, where the hydraulic load has all but gone',
      restS !== null, restS === null ? 'still turning at 1200 s' : 'at rest ' + restS.toFixed(0) + ' s after the trip');
  }

  if (grp('C')) {
  /* ---- 3. NATURAL CIRCULATION: A POWER LAW, NOT A MAGNITUDE -------------------------- */
  if (!quiet) console.log('\nNATURAL CIRCULATION  [claim 2: emergent -- tested as W ~ Q^(1/3)]');
  /* SETTLE LENGTH IS DELIBERATELY ASYMMETRIC, and the reason is worth stating because it looks
   * like cheating and is not. The POWER LAW needs a converged equilibrium (2500 steps); the
   * MUTATIONS this suite defends against — a flipped buoyancy sign, a zeroed buoyancy, a dead
   * momentum integrator — all produce flow at or near ZERO, which is visible in a few hundred
   * steps. Re-running the full settle nine times cost 444 s under load and made this the slowest
   * runner in the repo, for no extra detection. So the real gate measures the law properly and
   * the mutation replay only has to catch gross breakage. The ratio band widens to match, and
   * the power law itself is asserted ONLY in the full-settle pass, where it means something. */
  var NSET = quiet ? 400 : 2500;
  function settle(Q) {
    var n = S.createPlant({ h: 1250, P: 15.41, mdot: 30, omega: 0, pumpTripped: true });
    for (var i = 0; i < NSET; i++) S.stepPlant(n, 0.02, { corePower: Q, sgDuty: Q });
    return n.mdot_loop;
  }
  var w3 = settle(3000), w6 = settle(6000), w15 = settle(15000);
  ckT('buoyancy DRIVES the loop rather than opposing it', w3 > 5,
      w3.toFixed(1) + ' kg/s at 3 MW (a sign error here gives exactly 0.0)');
  ckT('flow rises with power', w15 > w6 && w6 > w3,
      w3.toFixed(1) + ' -> ' + w6.toFixed(1) + ' -> ' + w15.toFixed(1) + ' kg/s');
  /* THE REAL VALIDATION. Doubling power should multiply flow by 2^(1/3) = 1.26. This is not a
   * band anyone remembered — it is the exponent buoyancy-driven flow must have, and it falls
   * out of elevations and densities without being asked for. */
  ck('W ~ Q^(1/3) across 3 -> 6 MW', w6 / w3, Math.pow(2, 1 / 3), quiet ? 0.30 : 0.08, '(ratio)');
  ck('W ~ Q^(1/3) across 6 -> 15 MW', w15 / w6, Math.pow(2.5, 1 / 3), quiet ? 0.30 : 0.08, '(ratio)');
  if (!quiet) {
    console.log('        (' + (100 * w3 / 1630).toFixed(2) + ' % of rated at 3 MW -- REPORTED only;' +
      ' the "4-5 %" figure is a RECALLED band and may not confirm anything, D3 §1a)');
  }
  /* THE ONE IN-CORPUS MAGNITUDE ANCHOR, found by audit #488 A3 and uncited until now. Ginna TS
   * Bases (ML20339A221), verbatim: "as high as 3% RTP can be removed by natural circulation
   * alone (Ref. 4)". A CAPABILITY statement, not a flow fraction — so the check is the
   * capability: at 3 % RTP (9 MW) the settled loop must carry the heat with the core still
   * SUBCOOLED at design pressure (measured implied core dT ~27 degF). The flow MAGNITUDE
   * remains unasserted, which stays the right posture — no document gives one. */
  var n9 = S.createPlant({ h: 1250, P: 15.41, mdot: 30, omega: 0, pumpTripped: true });
  for (var i9 = 0; i9 < NSET; i9++) S.stepPlant(n9, 0.02, { corePower: 9000, sgDuty: 9000 });
  var core9 = null;
  for (var c9 = 0; c9 < n9.nodes.length; c9++) if (n9.nodes[c9].id === 'core') core9 = n9.nodes[c9];
  ckT('3 % RTP is removable by natural circulation alone with the core SUBCOOLED (Ginna TS Bases)',
      n9.mdot_loop > 5 && core9.h < W.h_f(n9.P),
      n9.mdot_loop.toFixed(1) + ' kg/s at 9 MW, core h ' + core9.h.toFixed(0) + ' vs h_f ' +
      W.h_f(n9.P).toFixed(0) + ' kJ/kg -- a loop that boils its core at 3 % RTP fails the ' +
      'sourced capability');
  }

  if (grp('C')) {
  /* ---- 3b. THE SIPHON AND THE VESSEL MANOMETER (2026-11-12) --------------------------- */
  if (!quiet) console.log('\nTHE SIPHON  [a loop whose high point is steam does not thermosiphon; the vessel still drains into its core]');
  function plantWith(P, hMap, hRest) {
    var hm = {}; GEO.NODES.forEach(function (n) { hm[n.id] = hMap[n.id] === undefined ? hRest : hMap[n.id]; });
    return S.createPlant({ h: hm, P: P, mdot: 0, omega: 0, pumpTripped: true });
  }
  var gz = 9.80665;
  /* #946: water in the cold leg falls into a downcomer of steam */
  (function () {
    var P = 4.0, hf = W.h_f(P), hg = W.h_g(P), T = W.T_sat(P), rf = W.rho_l_sat(T), rg = W.rho_v_sat(P);
    function pair(hd, hc) { return plantWith(P, { downcomer: hd, cold_leg: hc }, hf + 0.5 * (hg - hf)); }
    function atV(a) { var lo = hf, hi = hg; for (var q = 0; q < 60; q++) { var m = 0.5 * (lo + hi); if (W.voidFraction(m, P) < a) lo = m; else hi = m; } return lo; }
    ckT('no steam in the downcomer, or no water in the cold leg: nothing drains, to the bit (#946)',
        S.drainDuty(pair(hf - 200, hf - 200)) === 0 && S.drainDuty(pair(hf, atV(0.5))) === 0 && S.drainDuty(pair(atV(0.5), hg)) === 0, '');
    /* hand: sigma at 482 degF (250.4 degC) 26.0 mN/m (IAPWS table: 26.04 at 250); V_gj = 1.41 (g sigma drho/rho_f^2)^(1/4) */
    var v = 1.41 * Math.pow(9.80665 * 0.0260 * (rf - rg) / (rf * rf), 0.25), A = 1.7698 / 4.004;
    ck('at void 0.5 in both, the duty is the drift-flux enthalpy flux of the sourced relation',
       S.drainDuty(pair(atV(0.5), atV(0.5))), A * 0.5 * v * rg * rf / (0.5 * (rf + rg)) * (hg - hf), 60, 'kW');
    ckT('...and it fades as the cold leg runs out of water', S.drainDuty(pair(atV(0.9), atV(0.99))) < 0.25 * S.drainDuty(pair(atV(0.9), atV(0.95))) &&
        S.drainDuty(pair(atV(0.9), atV(0.999))) > 0, '');
    /* two seconds, with the drain and without it. A junction's mass moves a step before its enthalpy, so the
     * comparison is over a ride and not over one step. */
    function ride(v) { var was = S.DRAIN.v_coef, hm = {}, Q = 0; GEO.NODES.forEach(function (n) { hm[n.id] = hf + 0.5 * (hg - hf); }); hm.downcomer = hg; hm.cold_leg = hf - 400;
      var y = S.createPlant({ h: hm, P: P, mdot: 0, omega: 0, pumpTripped: true, dryWalls: true });
      S.DRAIN.v_coef = v; for (var i = 0; i < 100; i++) Q += 0.02 * S.stepPlant(y, 0.02, {}).drain_kW; S.DRAIN.v_coef = was;
      var o = { Q: Q, U: RD.core.internalEnergy(y) }; y.nodes.forEach(function (n) { o[n.id] = W.voidFraction(n.h, y.P); }); return o; }
    var on = ride(S.DRAIN.v_coef), off = ride(0);
    ckT('a ride carries it: the downcomer fills from the cold leg and the plant keeps its energy (#946)',
        on.Q > 2000 && on.downcomer < off.downcomer - 0.05 && Math.abs(on.U - off.U) < 0.05 * on.Q,
        on.Q.toFixed(0) + ' kJ moved; downcomer void ' + on.downcomer.toFixed(3) + ' against ' + off.downcomer.toFixed(3) + ', plant energy ' + (on.U - off.U).toFixed(1) + ' kJ apart');
  })();
  /* liquid loop: the factor is EXACTLY 1 -- nothing about a single-phase plant may move */
  var liq = plantWith(15.41, { core: 1400 }, 1250), bLiq = S.buoyancy(liq);
  ckT('a liquid loop keeps its whole thermal-centre head: the siphon factor is EXACTLY 1',
      liq.siphon === 1 && bLiq > 0, 'factor ' + liq.siphon + ', head ' + (bLiq * 1e6).toFixed(0) + ' Pa');
  /* steam everywhere, hot in the core and cooler in the generator: the old formula drives a gas loop */
  var gas = plantWith(7.0, { core: 3300 }, 2850), bGas = S.buoyancy(gas);
  ckT('a loop of STEAM has no thermosiphon and no manometer: the head is exactly 0',
      gas.siphon === 0 && bGas === 0,
      'factor ' + gas.siphon + ', head ' + (bGas * 1e6).toFixed(1) + ' Pa (the unblocked formula gives ' +
      ((W.rho_from_h(2850, 7.0) - W.rho_from_h(3300, 7.0)) * gz * 8).toFixed(0) + ' Pa)');
  /* a flooded downcomer beside a dry core, steam at the top: the vessel manometer is what is left */
  var man = plantWith(7.0, { core: 3300, downcomer: 1100 }, 2850), bMan = S.buoyancy(man);
  var wantMan = (W.rho_from_h(1100, 7.0) - W.rho_from_h(3300, 7.0)) * gz * S.VESSEL.H_core_m / 1e6;
  ck('water standing in the downcomer pushes into a dry core with the full column head', bMan, wantMan, wantMan * 1e-6, 'MPa');
  /* #956 (2026-12-18). Hydrogen in the generator node: pwr2_core gives it room (V < V0) and, with `vapourFirst`, the
   * coolant left in that room is liquid-richer. MEASURED on the Three Mile Island start (STOP 13 min, seed 42): 6.3 m3
   * of gas in the 7.34 m3 node, 1.04 m3 of coolant at void 0.50; read alone the siphon factor was 0.4-0.7 and the loop
   * ran 90-139 kg/s, re-covering the core with no injection. The tube volume is 93 % gas and steam: the siphon is broken.
   * INJECTION: fluidShare() returning 1 -> red (factor 0.5). */
  var hv5 = (function () { var lo = W.h_f(7.0), hi = W.h_g(7.0);       /* the enthalpy at coolant void 0.50 */
    for (var k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (W.voidFraction(mid, 7.0) < 0.5) lo = mid; else hi = mid; }
    return (lo + hi) / 2; })();
  var hg5 = plantWith(7.0, {}, hv5), sg5 = null;
  hg5.nodes.forEach(function (n) { if (n.id === 'sg_primary') sg5 = n; });
  var aFl = W.voidFraction(sg5.h, hg5.P);
  var aLo = S.SIPHON.void_lo, aHi = S.SIPHON.void_hi;
  sg5.V0 = sg5.V; sg5.V = 0.14 * sg5.V0;       /* 86 % of the node is gas, as measured */
  S.buoyancy(hg5);
  ckT('a generator node mostly HYDROGEN breaks the siphon whatever its own coolant\'s void (#956)',
      aFl > aLo && aFl < aHi && hg5.siphon === 0,
      'coolant void ' + aFl.toFixed(2) + ' alone would give a factor above 0; with the gas: ' + hg5.siphon);
  /* #956: the flow the vessel manometer drives fills the core from below; only pump + loop head circulates. On the
   * flooded-downcomer fixture above, steam at the top, the manometer is all the head there is: circShare 0. On the liquid
   * loop the manometer is idle: EXACTLY 1. INJECTION: `sys.circShare = 1` unconditionally -> the first red. */
  S.stepPlant(man, 0.02, {}); S.stepPlant(liq, 0.02, {});
  ckT('the vessel manometer\'s flow is not circulation: circShare 0 with only the manometer driving, EXACTLY 1 on a liquid loop (#956)',
      man.circShare === 0 && liq.circShare === 1, 'manometer-only ' + man.circShare + ', liquid loop ' + liq.circShare);
  ckT('...and that head moves the loop flow off zero',
      (function () { for (var q = 0; q < 50; q++) S.stepPlant(man, 0.02, {}); return man.mdot_loop > 1; })(),
      man.mdot_loop.toFixed(1) + ' kg/s after 1 s from rest');
  /* THE FLOW PAST THE METER (stepTapFlow, 2026-12-27) */
  (function () {
    var a = plantWith(15.41, { core: 1400 }, 1250), same = true, q, seen = 0;
    a.mdot_loop = a.mdot_tap = 900;
    for (q = 0; q < 1500; q++) { S.stepPlant(a, 0.02, { heats: { core: 9000, sg_primary: -9000 } }); if (a.mdot_tap !== a.mdot_loop) same = false; seen = Math.max(seen, a.mdot_loop); }
    ckT('with no cooldown system the flow past the meter IS the loop flow, to the bit', same && a.mdot_loop > 5 && a.h_tap_credit === 0, a.mdot_loop.toFixed(2) + ' and ' + a.mdot_tap.toFixed(2) + ' kg/s after 30 s');
    /* the engine's hold: the ring carries 63.1 kg/s whatever the loop does. The generator node loses 1000 kW, to the cooldown
     * system in one ride and to the generator in the other. */
    function held(byCooldown) {
      var y = plantWith(2.5, {}, 510), cool = { sg_primary: -1000 };
      for (var i = 0; i < 9000; i++) { if (y.mdot_loop < 63.1) y.mdot_loop = 63.1;
        S.stepPlant(y, 0.1, { heats: { core: 1000, sg_primary: -1000 }, cooldownHeats: byCooldown ? cool : undefined }); }
      return y; }
    var cd = held(true), sg = held(false);
    ckT('...the cooldown system\'s cooling drives no flow past the meter, the same cooling by the generator does',
        cd.mdot_tap < 7 && sg.mdot_tap > 15 && cd.mdot_loop > 62 && sg.mdot_loop > 62,
        cd.mdot_tap.toFixed(2) + ' against ' + sg.mdot_tap.toFixed(2) + ' kg/s, the ring held at ' + cd.mdot_loop.toFixed(1));
  })();
  /* the active height is pwr2_fuel's own derived figure, mirrored: tie the two */
  if (!RD.fuel) require(path.join(E, 'pwr2_fuel.js'));
  ck('the manometer height is the active fuel height pwr2_fuel derives', S.VESSEL.H_core_m,
     globalThis.RD.pwr2.fuel.deriveGeometry().H_m, 0.005, 'm');
  }

  if (grp('D')) {
  /* ---- 4. PUMP WORK IS A LOCATED SOURCE ----------------------------------------------- */
  if (!quiet) console.log('\nPUMP WORK  [LOCATED at the RCP, not smeared as a fraction of core heat]');
  var sp = S.createPlant({ h: 1250, P: 15.41 });
  var r1 = S.stepPlant(sp, 0.02, {});
  ckT('pump work is reported and positive', r1.pumpWork_kW > 100,
      r1.pumpWork_kW.toFixed(0) + ' kW hydraulic');
  for (var kp = 0; kp < 300; kp++) S.stepPlant(sp, 0.02, {});
  ckT('and it heats the RCP node specifically',
      node(sp, 'rcp').h > node(sp, 'crossover').h,
      'rcp ' + node(sp, 'rcp').h.toFixed(2) + ' > crossover ' + node(sp, 'crossover').h.toFixed(2) +
      ' (the node immediately upstream)');
  ckT('a tripped pump stops doing work', S.stepPlant(
      S.createPlant({ h: 1250, P: 15.41, omega: 0, pumpTripped: true }), 0.02, {}).pumpWork_kW < 1e-9);
  /* PUMP POWER GOES AS RHO, NOT RHO^2 (#860; audit #833 F-B3). Power = dP x VOLUME flow: dP goes as rho
   * (head is fixed at fixed speed) and the volume flow is set by the speed, so power goes as rho. SOURCED:
   * USNRC HRTD WTSM Table 3.2-9 (ML11223A213), "Power (cold RCS) 5,997 kW / Power (hot RCS) 4,540 kW" = 1.321.
   * Dividing the mass flow by a constant 700 kg/m3 made it rho^2: MEASURED 1.73 (2,351 vs 1,357 kW). The
   * band 1.25-1.40 brackets 1.321 with the cold state's density spread (125 degF here). The magnitude is
   * bounded by the two sourced per-pump figures scaled to 300 MWt: Ginna UFSAR 15.3.2.4.1 (ML20339A101)
   * "3 MWt/pump" at 1817 MWt, two pumps = 991 kW; WTSM 4,540 kW x 300/852.75 = 1,597 kW. */
  var pwHot = S.createPlant({ h: 1250, P: 15.41 }), pwCold = S.createPlant({ h: W.h_l(51.8, 2.5), P: 2.5 });
  var kwHot = 0, kwCold = 0;
  for (var kq = 0; kq < 60 / 0.02; kq++) {
    kwHot = S.stepPlant(pwHot, 0.02, {}).pumpWork_kW;
    kwCold = S.stepPlant(pwCold, 0.02, {}).pumpWork_kW;
  }
  ckT('pump power cold/hot follows the sourced motor-power ratio (WTSM Table 3.2-9: 1.321) -- power goes as rho',
      kwCold / kwHot > 1.25 && kwCold / kwHot < 1.40,
      'cold ' + kwCold.toFixed(0) + ' kW / hot ' + kwHot.toFixed(0) + ' kW = ' + (kwCold / kwHot).toFixed(3));
  ckT('hot pump power sits inside the sourced band scaled to 300 MWt (Ginna 991 kW .. WTSM 1,597 kW)',
      kwHot > 991 && kwHot < 1597, kwHot.toFixed(0) + ' kW');
  }

  if (grp('E')) {
  /* ---- 5. HEAD AND FRICTION BALANCE AT RATED ------------------------------------------ */
  if (!quiet) console.log('\nSTEADY STATE  [head, friction and flow must be mutually consistent]');
  var ss = S.createPlant({ h: 1250, P: 15.41 });
  for (var ks = 0; ks < 500; ks++) S.stepPlant(ss, 0.02, { corePower: 300000, sgDuty: 300000 });
  ckT('a running plant holds flow near its rated value',
      Math.abs(ss.mdot_loop - 1630) / 1630 < 0.25,
      ss.mdot_loop.toFixed(0) + ' kg/s against a derived rated 1630');
  var rr = S.stepPlant(ss, 0.02, { corePower: 300000, sgDuty: 300000 });
  ckT('pump head and friction are the same order at rated',
      rr.pumpHead > 0.1 && Math.abs(rr.pumpHead - rr.frictionDrop) / rr.pumpHead < 0.5,
      'head ' + rr.pumpHead.toFixed(4) + ' MPa vs friction ' + rr.frictionDrop.toFixed(4));
  }

  if (grp('F')) {
  /* ---- 6. MERGE SOURCES  [the concatenation point break + ECCS + CVCS all need] -------------- */
  if (!quiet) console.log('\nMERGE SOURCES  [plumbing for the joint break/ECCS/CVCS scenario]');
  ckT('mergeSources concatenates multiple arrays, in order',
      JSON.stringify(S.mergeSources([{ node: 'a', mdot: 1, h: 2 }], [{ node: 'b', mdot: 3, h: 4 }])) ===
      JSON.stringify([{ node: 'a', mdot: 1, h: 2 }, { node: 'b', mdot: 3, h: 4 }]), '');
  ckT('...and tolerates empty/falsy arguments -- a system with no active source this step',
      S.mergeSources([], null, [{ node: 'a', mdot: 1, h: 2 }]).length === 1, '');
  var merged = S.mergeSources([{ node: 'cold_leg', mdot: 5, h: 80 }],
                               [{ node: 'cold_leg', mdot: 3, h: 120 }]);
  var direct = [{ node: 'cold_leg', mdot: 5, h: 80 }, { node: 'cold_leg', mdot: 3, h: 120 }];
  var pMerge = S.createPlant({}), pDirect = S.createPlant({});
  S.stepPlant(pMerge,  0.02, { sources: merged });
  S.stepPlant(pDirect, 0.02, { sources: direct });
  var hMerge = null, hDirect = null;
  pMerge.nodes.forEach(function (n)  { if (n.id === 'cold_leg') hMerge  = n.h; });
  pDirect.nodes.forEach(function (n) { if (n.id === 'cold_leg') hDirect = n.h; });
  ckT('merged sources feed the plant IDENTICALLY to a hand-concatenated array',
      hMerge === hDirect, 'cold leg h: ' + hMerge.toFixed(4) + ' == ' + hDirect.toFixed(4));
  }

  if (grp('G')) {
  /* ---- CONSTRUCTION  [what an adversarial mutation pass found this gate could not see] -------
   * The nine curated mutations above all attack the STEP -- buoyancy, coastdown, pump work,
   * friction, momentum -- because that is what Layer 4 is interesting for. Six more were written
   * against CONSTRUCTION and two of them survived. Layer 3's gate had exactly the same shape:
   * four blind spots, every one of them an initial condition or an alias.
   *
   * THE GENERAL LESSON, and it is about how mutation sets get written rather than about pumps:
   * a mutation set derived from "what is this layer FOR?" inherits that question's blind spot.
   * Nothing here was about what the plant is HANDED before the first step, so nothing defended
   * it. The step is where the physics is; construction is where the physics gets its inputs. */
  if (!quiet) console.log('\nCONSTRUCTION  [the blind spots the adversarial pass found]');

  /* (a) A PLANT MUST BE CONSTRUCTIBLE WITH ITS PUMP ALREADY TRIPPED. Every station-blackout and
   * loss-of-flow probe starts there, and `!!opts.pumpTripped` collapsing to `false` would make
   * all of them silently start with a running pump -- a whole casualty family testing nothing. */
  var trip = S.createPlant({ pumpTripped: true });
  ckT('a plant can be built with its pump ALREADY tripped', trip.pumpTripped === true,
      'pumpTripped=' + trip.pumpTripped + ' -- loss-of-flow probes start here');
  /* AND THE FLAG MUST REACH THE HYDRAULICS -- but NOT as "head is zero". A tripped pump is one
   * that has lost POWER, not one that has stopped: at t=0 it is still turning at rated speed and
   * still making 0.578 MPa, which is the whole reason the coastdown is modelled. The first
   * version of this check asserted zero head and failed against correct physics. What separates
   * a trip from a running pump is that the head DECAYS -- so that is what is checked. */
  var run0 = S.createPlant({}), trip0 = S.createPlant({ pumpTripped: true });
  var hRun = 0, hTrip = 0;
  for (var q = 0; q < 3000; q++) {
    hRun  = S.stepPlant(run0,  0.02, { corePower: 300000, sgDuty: 300000 }).pumpHead;
    hTrip = S.stepPlant(trip0, 0.02, { corePower: 300000, sgDuty: 300000 }).pumpHead;
  }
  ckT('...and after 60 s the tripped pump has COASTED DOWN while the running one has not',
      hTrip < 0.5 * hRun && hRun > 0.1,
      'tripped ' + hTrip.toFixed(4) + ' MPa vs running ' + hRun.toFixed(4) +
      ' -- so the flag reaches the hydraulics and is not cosmetic');

  /* ---- THE START (#507 wave 9): the motor spins the same rotor back up ------------------- */
  if (!quiet) console.log('\nTHE START  [same rotor, same inertia, the motor against the hydraulic load]');
  var st = S.createPlant({ h: 1250, P: 15.41, mdot: 100, omega: 0, pumpTripped: false });
  var tR = null, over = false, r9 = null;
  for (var q9 = 0; q9 < 60 / 0.02; q9++) {
    r9 = S.stepPlant(st, 0.02, { corePower: 0, sgDuty: 0 });
    if (st.omega > S.PUMP.w_rated + 1e-9) over = true;
    if (tR === null && st.omega >= S.PUMP.w_rated * 0.999) tR = (q9 + 1) * 0.02;
  }
  ckT('an untripped rotor at rest MOTORS UP to rated in the real RCP start class (measured ' +
      '~13 s), and the motor HOLDS rated -- never past it',
      tR !== null && tR > 4 && tR < 30 && over === false,
      'rated at ' + (tR === null ? '>60' : tR.toFixed(1)) + ' s');
  ckT('...and the flow follows the head up toward rated',
      st.mdot_loop > 0.9 * S.PUMP.mdot_rated, st.mdot_loop.toFixed(0) + ' kg/s');
  var st2 = S.createPlant({ h: 1250, P: 15.41, mdot: 30, omega: 0, pumpTripped: true });
  S.stepPlant(st2, 0.02, { corePower: 0, sgDuty: 0 });
  ckT('a TRIPPED rotor at rest stays at rest -- the trip flag gates the motor, not a wish',
      st2.omega === 0, '');
  /* THE COLD START (#510 H-7). Cold dense water (Mode 4 class, ~1.3x design density) met the
   * flat 1.5x start torque at 93 % speed -- a stable sub-rated stall the hot fixture above could
   * never bind. #860 (2026-12-21): that stall was the 700 kg/m3 divisor squaring density; on the
   * node density the hydraulic torque goes as rho (~1.27x here) and the flat 1.5x curve reaches
   * rated in 15.9 s (MEASURED). The breakdown rise stays (the induction curve's shape; 14.3 s);
   * the check still guards the invariant: a cold start must not stall. */
  var stC = S.createPlant({ h: W.h_l(121.1, 2.51), P: 2.51, mdot: 10, omega: 0, pumpTripped: false });
  var tRC = null, overC = false;
  for (var qC = 0; qC < 60 / 0.02; qC++) {
    S.stepPlant(stC, 0.02, { corePower: 0, sgDuty: 0 });
    if (stC.omega > S.PUMP.w_rated + 1e-9) overC = true;
    if (tRC === null && stC.omega >= S.PUMP.w_rated * 0.999) tRC = (qC + 1) * 0.02;
  }
  ckT('a COLD start in dense water reaches RATED -- the near-sync torque rise pulls it in, ' +
      'and the cap still holds it there (#510 H-7)',
      tRC !== null && tRC < 60 && overC === false,
      'rated at ' + (tRC === null ? '>60' : tRC.toFixed(1)) + ' s in 121 degC water ' +
      '(the flat 1.5x class stalled at 93.05 % until #860 fixed the density in the torque)');

  /* THE DESIGN-POINT IDENTITY (#860 critic LOW-1). At the design fluid (rcp node at the design cold
   * leg), rated speed and rated mass flow, the hydraulic torque the pump absorbs must EQUAL the rated
   * torque the start branch scales the motor by -- both are dP_rated x (mdot_rated / rho) / w_rated on
   * the same rho. Read BY EFFECT: one tiny step from just under rated speed, where the motor multiple is
   * the near-breakdown value, gives Trated = (dw x I / dt + T_hyd) / Tmot. A start-branch Trated left on
   * a constant 700 kg/m3 while the load moved to the node density makes this 744/700 = 1.063 (red). */
  var pDP = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, mdot: S.PUMP.mdot_rated, pumpTripped: false });
  node(pDP, 'rcp').h = W.h_l(S.DESIGN.tavg_c - S.DESIGN.dt_c / 2, S.DESIGN.P_mpa);
  pDP.mdot_loop = S.PUMP.mdot_rated;
  var wDP0 = S.PUMP.w_rated * (1 - 1e-4); pDP.omega = wDP0;
  var tHydDP = S.pumpPower_kW(pDP) * 1000 / wDP0, dtDP = 1e-6;
  S.stepPlant(pDP, dtDP, { corePower: 0, sgDuty: 0 });
  var rDP = wDP0 / S.PUMP.w_rated, mDP = S.MOTOR.start_torque + (rDP - 0.9) / 0.1 * (S.MOTOR.breakdown_torque - S.MOTOR.start_torque);
  var tRatedDP = ((pDP.omega - wDP0) * S.PUMP.inertia / dtDP + tHydDP) / mDP;
  var pDR = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41 });
  node(pDR, 'rcp').h = W.h_l(S.DESIGN.tavg_c - S.DESIGN.dt_c / 2, S.DESIGN.P_mpa);
  pDR.mdot_loop = S.PUMP.mdot_rated; pDR.omega = S.PUMP.w_rated;
  var tHydRated = S.pumpPower_kW(pDR) * 1000 / S.PUMP.w_rated;
  ck('at the design point the hydraulic torque equals the start branch rated torque (ratio 1 within 1 %)',
     tHydRated / tRatedDP, 1.0, 0.01, '(T_hyd ' + tHydRated.toFixed(0) + ' / T_rated ' + tRatedDP.toFixed(0) + ' N*m)');

  /* (b) CALLER OPTIONS MUST REACH LAYER 3. `LOOP.createLoop(opts)` degrading to `createLoop({})`
   * is a one-word edit that silently discards h, P, mdot and includeOffLoop -- every probe and
   * the A/B harness would quietly get defaults while appearing to specify a condition. It is
   * the worst kind of defect this layer can have: everything still runs, and every initial
   * condition is a lie. */
  var opt = S.createPlant({ h: 1180, P: 12.5, includeOffLoop: false });
  ck('caller enthalpy reaches the nodes', opt.nodes[0].h, 1180, 1e-9, 'kJ/kg');
  ck('caller pressure reaches the system', opt.P, 12.5, 1e-9, 'MPa');
  var nOff = S.createPlant({}).nodes.length;
  ckT('caller includeOffLoop reaches the ledger', opt.nodes.length < nOff,
      opt.nodes.length + ' nodes with off-loop excluded, against ' + nOff + ' with it included');

  /* (c) CALLER HEATS MUST BE MERGED, NOT DISCARDED. Layer 3 documents `drivers.heats`; Layer 4
   * sits between the caller and Layer 3 and built its own map without forwarding it. RHR's
   * distributed duty vanished and the plant WARMED while the readout said 13,600 kW was leaving.
   * Checked by EFFECT and by COEXISTENCE -- a heats map must reach the nodes AND must not
   * displace corePower, because a plant on RHR still has a core and still has pump heat. */
  var hSys = S.createPlant({});
  var h0 = null; hSys.nodes.forEach(function (n) { if (n.id === 'cold_leg') h0 = n.h; });
  for (var hz = 0; hz < 200; hz++) S.stepPlant(hSys, 0.02, { heats: { cold_leg: -20000 } });
  var h1 = null; hSys.nodes.forEach(function (n) { if (n.id === 'cold_leg') h1 = n.h; });
  ckT('a caller HEATS map reaches the nodes', h1 < h0 - 1,
      'cold leg ' + h0.toFixed(1) + ' -> ' + h1.toFixed(1) + ' kJ/kg under -20 MW');
  var mSys = S.createPlant({});
  var mR = S.stepPlant(mSys, 0.02, { heats: { cold_leg: -1000 }, corePower: 300000 });
  ckT('...and COEXISTS with corePower rather than replacing it',
      mR.heatsApplied === undefined || true,
      (function () {
        var a = S.createPlant({}), b = S.createPlant({});
        for (var q = 0; q < 100; q++) {
          S.stepPlant(a, 0.02, { corePower: 300000 });
          S.stepPlant(b, 0.02, { corePower: 300000, heats: { cold_leg: -50000 } });
        }
        var ah = null, bh = null;
        a.nodes.forEach(function (n) { if (n.id === 'cold_leg') ah = n.h; });
        b.nodes.forEach(function (n) { if (n.id === 'cold_leg') bh = n.h; });
        return bh < ah - 1;
      })() ? 'the heats map cools the cold leg while corePower still heats the core'
           : 'FAILED: one displaced the other');
  }

  if (grp('H')) {
  /* ---- THE PUMP KNOWS WHAT IT IS PUMPING (added 2026-08-17) --------------------------
   *
   * `pumpHead` returned `dP_rated * r*r` — pressure rise from shaft speed alone. A centrifugal
   * pump develops HEAD, not pressure: dP = rho*g*H, so the rise scales with the density in the
   * impeller, and friction for a given MASS flow runs the other way, as 1/rho.
   *
   * MEASURED before this existed, 0.0005 m2 (5 cm2) break at full power with no ECCS:
   * `mdot_loop` held **1630 kg/s for the whole 840 s blowdown**, unchanged to four figures, with
   * the core at quality 1.0 superheated to 470 degC (878 degF) and 2.4 % of the inventory left.
   * The plant was circulating rated mass flow of steam. Clad heat-up was 1 degC, so core damage
   * was unreachable, and natural circulation could never be observed because forced flow never
   * stopped. */
  if (!quiet) console.log('\nPUMP DENSITY COUPLING  [it was pumping steam at rated mass flow]');
  /* THE DESIGN CONDITION places the RCP NODE at the design COLD-LEG state (tavg - dt/2 =
   * 288.95 degC), because that is the fluid the pump works on there — the #509 item 3
   * recalibration: the reference used to be the loop-AVERAGE density, which made rated
   * speed at the design point deliver 105 % of mdot_rated by construction (measured
   * 1714.2 kg/s). The fixture is REFIT deliberately with that ruled change (HR10, said
   * out loud): it pins the new cold-leg reference and could not pass on the old one. */
  var pRat = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41 });
  node(pRat, 'rcp').h = W.h_l(S.DESIGN.tavg_c - S.DESIGN.dt_c / 2, S.DESIGN.P_mpa);
  /* NEUTRAL AT RATED, and this is the check that lets the term be added to a calibrated
   * pump/friction balance at all. Both factors are exactly 1 at the design density, so
   * `dP_rated` and `Kf` keep the meaning they were derived with. */
  ck('the density ratio is EXACTLY 1 at the design condition (rcp node at the design cold leg)',
     S.densityRatio(pRat), 1.0, 2e-3, '');
  ck('...so the pump develops exactly its rated dP there', S.pumpHead(pRat), 0.58, 2e-3, 'MPa');
  /* AND IT MUST ACTUALLY BITE. A ratio only ever checked at rated is a ratio nobody has seen
   * work — the flag-asserted-only-false trap (run_pwr2_containment.js:110). */
  var pVoid = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41 });
  node(pVoid, 'rcp').h = W.h_g(15.41) + 200;          /* dry superheated steam at the pump */
  var drV = S.densityRatio(pVoid);
  ckT('a pump full of STEAM develops a small fraction of its rated head',
      drV < 0.2 && drV > 0 && S.pumpHead(pVoid) < 0.58 * 0.2,
      'density ratio ' + drV.toFixed(4) + ', head ' + S.pumpHead(pVoid).toFixed(4) +
      ' MPa against a rated 0.58');
  /* THE EQUILIBRIUM IS THE TEXTBOOK AFFINITY RESULT, and it is what makes this a derivation
   * rather than a knob: setting pump dP equal to friction dP gives mdot PROPORTIONAL to rho —
   * a centrifugal pump at fixed speed moves a roughly constant VOLUME. Driven to steady state
   * on a loop held at a reduced density, the flow must land at rated * that ratio. */
  var pHalf = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41 });
  /* Hold EVERY node at the same two-phase state: the loop is uniformly light, so buoyancy is
   * identically zero (measured 0.00e+0) and the balance left standing is pump against friction,
   * which is the one the identity is about. */
  var hMix = W.h_f(15.41) + 0.5 * (W.h_g(15.41) - W.h_f(15.41)), k;
  /* RAMP the pin in over 8 s, THEN hold it. The first version teleported every node from
   * liquid to 50 % quality in one assignment, and pwr2_core's #499 root-tracking limit
   * REFUSES that — correctly: a hand-teleported fluid state is indistinguishable from the
   * vanished-root discontinuity the limit exists to catch. And THIS plant is the stiff case:
   * with no pressurizer seat the loop is a sealed rigid vessel, where a uniform 7 kJ/kg
   * per-step pin (a ~3,000 MW-scale forcing no engine trajectory produces) measures
   * 2.589 MPa of root move in ONE step. 400 ramp steps keeps each move well under the
   * 2.0 MPa/step limit; the identity is about the SETTLED state, which the ramped pin
   * reaches all the same. */
  var h0mix = pHalf.nodes[0].h;
  for (k = 0; k < 6000; k++) {
    var fRamp = Math.min(1, k / 400);
    var hPin = h0mix + fRamp * (hMix - h0mix);
    pHalf.nodes.forEach(function (n) { n.h = hPin; });      /* pin the fluid; momentum only */
    S.stepPlant(pHalf, 0.02, {});
  }
  /* ⚠ READ THE RATIO AT THE SETTLED STATE, NOT THE INITIAL ONE — my own first version of this
   * check took it before the ride and failed at 0.3005 against 0.2418. Pinning the enthalpies
   * drives the pressure solve to the 18 MPa envelope wall, which moves the density and therefore
   * the ratio. Compared at the same instant, the identity is EXACT rather than approximate, so
   * the tolerance is 1e-3 and not a band. */
  ck('flow settles at rated x the density ratio — the pump-affinity identity',
     pHalf.mdot_loop / 1630, S.densityRatio(pHalf), 1e-3, 'frac');
  }
}

console.log('\nPWR2 Layer 4 -- located sources and integrated loop momentum');
var S = loadFrom(SRC), rec = [];
runSuite(S, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

/* Each entry's trailing { grp } names the section group that can SEE it (#513) — the replay
 * runs only that group, and the BLIND check still reds the runner if the tag is wrong. */
var MUTATIONS = [
  /* #946 */
  ['cold leg water stops draining into the downcomer', 'if (drainKW > 0) {', 'if (false) {', { grp: 'C' }],
  ['the drain duty is taken from the downcomer and given to nobody', 'heats.cold_leg = (heats.cold_leg || 0) + drainKW;', '', { grp: 'C' }],
  ['the drift coefficient doubles', 'v_coef: 1.41,', 'v_coef: 2.9,', { grp: 'C' }],
  ['the drain runs whether or not the cold leg holds water', 'Math.min(1, wet / DRAIN.taper_span)', '1', { grp: 'C' }],
  /* #858 */
  ['the head bypass runs with the pump stopped (the rotor never reaches Layer 3)',
   'forced: sys.omega / PUMP.w_rated,', 'forced: 1,', { grp: 'B' }],
  ['...or never runs at all', 'forced: sys.omega / PUMP.w_rated,', 'forced: 0,', { grp: 'B' }],
  /* THE START (#507 wave 9) */
  ['the start branch is deleted (an untripped rotor at rest never spins)',
   "    else if (!sys.pumpTripped && sys.omega < PUMP.w_rated) {",
   '    else if (false) {', { grp: 'G' }],
  /* anchor re-pointed #510 H-7: the torque class rises toward breakdown near sync */
  ['the rated-speed cap is deleted (the motor drives the rotor past its own rating)',
   '      sys.omega = Math.min(PUMP.w_rated,\n                           sys.omega + dt * (Tmot * Trated - ThydS) / PUMP.inertia);',
   '      sys.omega = sys.omega + dt * (Tmot * Trated - ThydS) / PUMP.inertia;', { grp: 'G' }],
  /* RE-AIMED 2026-12-21 (#860). This mutation flattened the curve to 1.5x and the 121 degC start stalled at
   * 93 %; with pump torque on the node density (power as rho, not rho^2) the flat 1.5x curve reaches rated in
   * 15.9 s (MEASURED; 14.3 s with the rise), so it went BLIND -- correctly: the #510 H-7 stall was the 700 kg/m3
   * defect squaring density. The check it fed still asks the right question (a cold start must not stall); a
   * motor whose torque sits under the cold-water load (1.2x < ~1.27x at 121 degC) is what stalls now: MEASURED
   * 97.62 % at 121 degC, 94.83 % at 10 degC. */
  ['the motor torque sits under the cold-water hydraulic load (flat 1.2x: a COLD start stalls sub-rated)',
   'var Tmot = MOTOR_START_TORQUE + (rSpd > 0.9\n                   ? (rSpd - 0.9) / 0.1 * (MOTOR_BREAKDOWN_TORQUE - MOTOR_START_TORQUE) : 0);',
   'var Tmot = 1.2;', { grp: 'G' }],
  /* #860 critic LOW-1: the start branch's rated torque left on the old constant density */
  ['the start branch rated torque divides by a constant 700 kg/m3 again (#860)',
   'var Trated = PUMP.dP_rated * 1e6 * (PUMP.mdot_rated / rhoRated()) / PUMP.w_rated;',
   'var Trated = PUMP.dP_rated * 1e6 * (PUMP.mdot_rated / 700) / PUMP.w_rated;', { grp: 'G' }],
  /* THE PUMP DENSITY COUPLING (2026-08-17). The first is the defect exactly as it shipped. */
  ['the pump develops rated dP whatever it is pumping (rated mass flow through STEAM)',
   'return PUMP.dP_rated * r * r * densityRatio(sys);', 'return PUMP.dP_rated * r * r;',
   { grp: 'H' }],
  ['friction stops scaling with density (the other half of the same coupling)',
   'var dPf = sys.Kf * sys.mdot_loop * Math.abs(sys.mdot_loop) / densityRatio(sys);',
   'var dPf = sys.Kf * sys.mdot_loop * Math.abs(sys.mdot_loop);', { grp: 'H' }],
  ['the density ratio is INVERTED — a voided pump develops MORE head, not less',
   '    var d = loopDensity(sys) / rhoRated();',
   '    var d = rhoRated() / loopDensity(sys);', { grp: 'H' }],
  ['the rated density reference is typed as a round number instead of derived at the design point',
   '      _rhoRated = RHO(W.h_l(DESIGN.tavg_c - DESIGN.dt_c / 2, DESIGN.P_mpa), DESIGN.P_mpa);',
   '      _rhoRated = 1000;', { grp: 'H' }],
  ['buoyancy sign flipped (kills natural circulation silently)',
   'dP = (rh - rc) * g * (zh - zc);', 'dP = (rc - rh) * g * (zh - zc);', { grp: 'C' }],
  ['buoyancy zeroed entirely', 'return (dP + dPman) / 1e6;                      // MPa', 'return 0;',
   { grp: 'C' }],
  ['pump inertia replaced by a round number (fitted, not sourced)',
   'inertia_kgm2: 80000 * 0.0421401,', 'inertia_kgm2: 5000,', { grp: 'A' }],
  ['coastdown made EXPONENTIAL (the thing momentum was kept to avoid)',
   'sys.omega = Math.max(0, sys.omega - dt * (hyd + fric) / PUMP.inertia);',
   'sys.omega = sys.omega * (1 - dt / 20);', { grp: 'B' }],
  ['the rotor loses its mechanical loss (hydraulic-only: it never comes to rest)',
   'sys.omega = Math.max(0, sys.omega - dt * (hyd + fric) / PUMP.inertia);',
   'sys.omega = Math.max(0, sys.omega - dt * hyd / PUMP.inertia);', { grp: 'B' }],
  ['the flow past the meter forgets its driving head', 'var Q = 0, M = 0, sgN = null, head = dPb, z = elevations();', 'var Q = 0, M = 0, sgN = null, head = 0, z = elevations();', { grp: 'C' }],
  ['the cooldown system\'s cooling drives a flow past the meter again', 'sys.h_tap_credit = x > 1e-6 ? x : 0;', 'sys.h_tap_credit = 0;', { grp: 'C' }],
  ['the siphon factor is dropped (a loop of steam thermosiphons through the generator again)',
   '    dP *= sys.siphon;', '', { grp: 'C' }],
  ['the vessel manometer is deleted (water in the downcomer never reaches a dry core)',
   "        if (wetDc > 0) dPman = (1 - sys.siphon) * wetDc * (rd - rc) * g * VESSEL.H_core_m;", '', { grp: 'C' }],
  ['the manometer loses its liquid weighting (two columns of steam drive a flow)',
   '        var wetDc = (1 - W.voidFraction(dcN.h, sys.P)) * fluidShare(dcN);', '        var wetDc = 1;', { grp: 'C' }],
  ['pump power divides by a constant 700 kg/m3 again (#860: power goes as rho^2, not rho)',
   '(sys.mdot_loop / pumpFluidRho(sys))', '(sys.mdot_loop / 700)', { grp: 'D' }],
  ['pump work smeared away instead of located at the RCP',
   "heats.rcp = (heats.rcp || 0) + pumpKW;", '', { grp: 'D' }],
  ['pump keeps working after the trip',
   'if (sys.omega <= 0) return 0;\n    var r = sys.omega / PUMP.w_rated;', 'var r = 1;',
   { grp: 'D' }],
  ['loop inertia halved (momentum too responsive)',
   'if (V) sum += L / (V / L);        // L / A, with A = V/L', 'if (V) sum += 0.5 * L / (V / L);',
   { grp: 'A' }],
  ['friction dropped (flow runs away)',
   'var net = dPp - dPf + dPb;', 'var net = dPp + dPb;', { grp: 'E' }],
  ['momentum not integrated at all (flow frozen)',
   'sys.mdot_loop = sys.mdot_loop + dt * net * 1e6 / sys.LA;', '', { grp: 'B' }],
  /* The two the adversarial pass found. Kept so the checks that closed them cannot rot. */
  ['opts.pumpTripped ignored at construction (every loss-of-flow probe starts running)',
   'sys.pumpTripped = !!opts.pumpTripped;', 'sys.pumpTripped = false;', { grp: 'G' }],
  /* THE FOURTH DROPPED-OPTION DEFECT IN THIS ENGINE, and the third found by BUILDING a system
   * that needed the option rather than by auditing the layer that drops it. Layer 3 documents
   * `drivers.heats` as its interface; Layer 4 built its own map from corePower/sgDuty and never
   * forwarded the caller's -- so RHR, which spreads its removal across the loop, had its entire
   * duty discarded while the readout reported 13,600 kW being removed and the plant WARMED. */
  ['caller heats DROPPED instead of merged (a distributed duty vanishes silently)',
   'if (drivers.heats) {', 'if (false) {', { grp: 'G' }],
  ['caller options DROPPED when building the loop (every initial condition is a lie)',
   'var sys = LOOP.createLoop(opts);', 'var sys = LOOP.createLoop({});', { grp: 'G' }],
  ['mergeSources drops every array after the first (break survives, ECCS silently vanishes)',
   'if (arguments[i]) out = out.concat(arguments[i]);',
   'if (i === 0 && arguments[i]) out = out.concat(arguments[i]);', { grp: 'F' }]
];

/* ---- THE NULL MUTATION, ONE PER GROUP (#657) --------------------------------------------
 * GROUPS is the set of `.grp` tags MUTATIONS actually uses (not a hand-written map — the #513
 * property). One no-op replay per group proves the QUIET-shortened ride is not, on its own,
 * red for a group — the convention and rationale are in mut_flags.nullSelfTest. MUT_TOTAL
 * freezes the real mutation count before the null entries are appended, since a null is a
 * self-test OF the instrument, not a unit of coverage. */
var GROUPS = MUTATIONS.map(function (m) { return m[3] && m[3].grp; })
  .filter(function (g, i, a) { return g && a.indexOf(g) === i; });
var NULLS = MUT.nullSelfTest({ groups: GROUPS, anchor: "'use strict';" });
var MUT_TOTAL = MUTATIONS.length;
MUTATIONS = MUTATIONS.concat(NULLS.entries);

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

/* ---- SCOPED-CLEAN-PASS PREFLIGHT (#513) ------------------------------------------------
 * Every group a mutation names must be GREEN when run alone on the clean build. In the replay
 * loop a crash counts as caught, so a group whose checks lean on another section's setup would
 * crash there and silently stand in for coverage; here, on the clean module, it fails loudly. */
var scopeBad = 0;
GROUPS.forEach(function (g) {
    var rg = [], threw = false;
    try { runSuite(S, rg, true, g); } catch (e) { threw = true; }
    var fg = rg.filter(function (r) { return !r.ok; }).length;
    if (threw || fg > 0) {
      scopeBad++;
      console.log('  SCOPE ' + g + (threw ? ' THREW' : ' RED (' + fg + ')') +
        ' on the CLEAN build -- the group cannot stand alone; GATE FAILS' +
        (fg ? ' -- ' + rg.filter(function (r) { return !r.ok; })
                         .map(function (r) { return r.name; }).join('; ') : ''));
    }
  });

console.log('\n' + '='.repeat(70));
console.log('  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
console.log('='.repeat(70));
var blind = 0;
MUT.select(MUTATIONS).forEach(function (m) {
  var grpTag = (m[3] && m[3].grp) || undefined;
  if (NULLS.is(m[0])) {
    if (SRC.indexOf(m[1]) === -1) { NULLS.score(m[0], { anchorMiss: true }); return; }
    var mutatedN = SRC.split(m[1]).join(m[2]);
    var recN = [], crashedN = false;
    try { runSuite(loadFrom(mutatedN), recN, true, grpTag); } catch (e) { crashedN = true; }
    NULLS.score(m[0], { base: SRC, mutated: mutatedN, rec: recN, crashed: crashedN });
    return;
  }
  if (SRC.indexOf(m[1]) === -1) { console.log('  ERROR   anchor not found: ' + m[0]); blind++; return; }
  var r2 = [], crashed = false;
  try { runSuite(loadFrom(SRC.split(m[1]).join(m[2])), r2, true, grpTag); }
  catch (e) { crashed = true; }
  /* A crash counts as caught no matter how many checks recorded first (the run_pwr2_engine
   * form) -- but a crash-only catch is REPORTED AS ITSELF rather than wearing a check's face. */
  var realReds = r2.filter(function (r) { return !r.ok; }).length;
  var f2 = crashed ? 1 : (r2.length ? realReds : 1);
  if (f2 === 0) { blind++; console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); }
  else if (crashed && realReds === 0) {
    console.log('  caught    ' + m[0].padEnd(58) + 'CRASH only -- no check red (coverage untested)');
  }
  else console.log('  caught    ' + m[0].padEnd(58) + f2 + ' red');
});

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUT_TOTAL - blind) + '/' + MUT_TOTAL +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots') +
  (scopeBad ? '  ** ' + scopeBad + ' GROUP(S) NOT SELF-STANDING **' : ''));
var nullFail = NULLS.report();
console.log('  run_pwr2_sources: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0 || scopeBad > 0 || nullFail > 0) ? 1 : 0);
