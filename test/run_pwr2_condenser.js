/* run_pwr2_condenser.js — Layer 5 gate: the main condenser. (#479)
 *
 * THE CLAIM THIS LAYER MAKES is that the vacuum is a CONSEQUENCE, not a parameter — that
 * backpressure follows from circulating water temperature, flow and exchanger conductance, so a
 * player can lose it rather than being told it is lost. A model carrying a constant vacuum passes
 * every steady-state check and teaches nothing, so the gate is built around DEGRADATION: each
 * mechanism must move the backpressure, and each must move it for its own reason.
 *
 * ⚠ THE DEAD-CODE FAILURE THIS GATE EXISTS AFTER. The first version of the engine computed a
 * conductance `UA`, degraded it by fouling — and then never used it, because the temperature
 * closure carried a fixed terminal difference and a literal `Q / UA_kW * 0`. Fouling and air
 * binding both reported ZERO effect while the code that computed them ran every step. A check on
 * "does UA exist" or "is fouling applied" would have passed; only measuring the OUTPUT at two
 * fouling levels catches it. Every degradation check below is therefore a COMPARISON, never an
 * assertion about the code path.
 *
 * Run: node test/run_pwr2_condenser.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var E = path.join(__dirname, '..', 'engines', 'pwr2');
var LIB = path.join(E, 'pwr2_condenser.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_sources',
 'pwr2_turbine'].forEach(function (f) { require(path.join(E, f + '.js')); });
var RD = globalThis.RD.pwr2, W = RD.water;

function loadFrom(src) {
  var root = { RD: { pwr2: { water: RD.water, vtable: RD.vtable, turbine: RD.turbine } } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.condenser;';
  return new Function('RD_ROOT', body)(root);
}

/* THE SOURCE, RETYPED INDEPENDENTLY — Ginna UFSAR ch10 §10.4.3 (ML20339A040):
 * "a heat transfer area of 125,000 ft2" per shell, TWO shells; "designed for a circulating water
 * temperature of 50F with an approximate 24.5F temperature rise"; C-9 "< 5 in. Hg backpressure",
 * removed at "7.6 in. Hg". */
var DOC = { area_per_shell_ft2: 125000, shells: 2, ginna_mwt: 1775,
            cw_in_f: 50.0, cw_rise_f: 24.5, c9_in_hg: 5.0, c9_out_in_hg: 7.6 };
var RATED_MWT = 300, REJECT_KW = 200000;      /* 300 MWt x (1 - 1/3) */

function runSuite(C, rec, quiet) {
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(56) +
      'got ' + got.toFixed(3) + ' want ' + want.toFixed(3) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }
  function at(opts, drv) {
    return C.stepCondenser(C.createCondenser(opts || {}), 0.02,
                           Object.assign({ duty_kW: REJECT_KW }, drv || {}));
  }
  function f2c(f) { return (f - 32) * 5 / 9; }
  function c2f(c) { return c * 9 / 5 + 32; }

  /* ---- CONSTRUCTION, WRITTEN FIRST (D1 §31) ---------------------------------------------- */
  head('CONSTRUCTION  [a caller argument that never arrives is invisible to a physics check]');
  ck('caller circulating-water inlet reaches the plant',
     C.createCondenser({ cw_inlet_c: 22 }).cw_inlet_c, 22, 1e-12, 'degC');
  ck('caller fouling reaches the plant', C.createCondenser({ fouling: 0.3 }).fouling, 0.3,
     1e-12, '');
  ck('caller CW flow reaches the plant', C.createCondenser({ cw_flow_kgs: 999 }).cw_flow_kgs, 999,
     1e-12, 'kg/s');
  ck('caller rating reaches the plant',
     C.createCondenser({ rated_thermal_kW: 4242 }).rated_thermal_kW, 4242, 1e-12, 'kW');
  ckT('the default lineup is CLEAN and at the sourced design inlet',
      C.createCondenser({}).fouling === 0 &&
      Math.abs(C.createCondenser({}).cw_inlet_c - (DOC.cw_in_f - 32) * 5 / 9) < 1e-9,
      'a default of fouled would make every probe that omits it run a degraded condenser');

  /* ---- SOURCED ---------------------------------------------------------------------------- */
  head('SOURCED  [Ginna ch10 §10.4.3, retyped independently of the engine copy]');
  ck('the anchor area is two shells of the sourced area', C.COND.ginna_area_ft2,
     DOC.area_per_shell_ft2 * DOC.shells, 1e-9, 'ft2');
  ck('the design CW inlet matches the source', C.COND.cw_design_in_f, DOC.cw_in_f, 1e-12, 'degF');
  ck('the design CW rise matches the source', C.COND.cw_design_rise_f, DOC.cw_rise_f, 1e-12, 'degF');
  ck('the C-9 permissive matches the source', C.COND.c9_permissive_in_hg, DOC.c9_in_hg,
     1e-12, 'in Hg');
  ck('the C-9 removal point matches the source', C.COND.c9_removed_in_hg, DOC.c9_out_in_hg,
     1e-12, 'in Hg');
  ck('area is POWER-scaled to this plant', C.areaM2() * 10.7639,
     DOC.area_per_shell_ft2 * DOC.shells * RATED_MWT / DOC.ginna_mwt, 5, 'ft2');
  ckT('...on the POWER basis, not the volume one — a condenser rejects HEAT',
      Math.abs(C.COND.POWER_SCALE - RATED_MWT / DOC.ginna_mwt) < 1e-12,
      'run_pwr2_bases pins which system uses which basis; this is ECCS and RHR reasoning');

  /* ---- THE DESIGN POINT ROUND-TRIPS ------------------------------------------------------- */
  head('THE DESIGN POINT  [CW flow was DERIVED from the sourced rise, so the rise must come back]');
  var d = at({}, {});
  ck('at design duty the CW rise reproduces the sourced 24.5 degF', d.cw_rise_c * 9 / 5,
     DOC.cw_rise_f, 0.05, 'degF');
  ckT('...and that is a ROUND TRIP, not an independent check',
      Math.abs(C.cwFlowKgs(300000) - REJECT_KW / (4.18 * DOC.cw_rise_f * 5 / 9)) < 1,
      'the flow was solved FROM the rise, so agreement proves the arithmetic closes and nothing ' +
      'more — an independent check would need a sourced flow, which the corpus does not give');
  /* ⚠ AND IT MUST SCALE WITH THE RATING. The round-trip above compares the flow against the same
   * formula that produced it, so a HARDCODED 3515 -- which is exactly the derived value at 300 MWt
   * -- satisfies it identically. The injection self-test found that. A derivation is only
   * distinguishable from a constant that happens to equal it by moving the input. */
  ckT('CW flow SCALES with the plant rating, so it is a derivation and not a constant',
      Math.abs(C.cwFlowKgs(600000) - 2 * C.cwFlowKgs(300000)) < 1e-6 &&
      C.cwFlowKgs(600000) > C.cwFlowKgs(300000) + 1,
      C.cwFlowKgs(300000).toFixed(0) + ' -> ' + C.cwFlowKgs(600000).toFixed(0) +
      ' kg/s at double the rating');
  ck('the duty is the CYCLE rejection, not the reactor output', d.duty_kW, REJECT_KW, 1e-9, 'kW');
  ckT('backpressure at design is plant-plausible', d.backpressure_in_hg > 1 &&
      d.backpressure_in_hg < 3.5,
      d.backpressure_in_hg.toFixed(2) + ' in Hg — a real PWR runs 1.5-3');

  /* ---- THE VACUUM IS A SATURATION PRESSURE ------------------------------------------------ */
  head('THE VACUUM IS A SATURATION PRESSURE  [not a parameter]');
  ck('condenser pressure IS P_sat at the condensing temperature', d.P_cond_mpa,
     W.P_sat(d.T_cond_c), 1e-12, 'MPa');
  ck('vacuum is atmospheric less the condenser pressure', d.condenser_vacuum_kpa,
     C.P_ATM_KPA - d.P_cond_mpa * 1000, 1e-9, 'kPa');
  ckT('the condensing temperature sits ABOVE the CW outlet, by the exchanger gap',
      d.T_cond_c > d.cw_outlet_c && d.T_cond_c - d.cw_outlet_c < 25,
      (d.T_cond_c - d.cw_outlet_c).toFixed(2) + ' degC = Q/UA — there is no fixed terminal ' +
      'difference constant, which is what makes fouling matter');

  /* ---- DEGRADATION: EVERY MECHANISM MUST MOVE THE ANSWER ---------------------------------- */
  head('DEGRADATION  [comparisons, never assertions -- the dead-UA defect passed every assertion]');
  var warm = at({ cw_inlet_c: 25 }, {});
  var foul = at({ fouling: 0.4 }, {});
  var air  = at({}, { air_binding_frac: 0.5 });
  var trip = at({}, { cw_pumps_running: false });
  ckT('WARMER circulating water raises backpressure',
      warm.backpressure_in_hg > d.backpressure_in_hg * 1.5,
      d.backpressure_in_hg.toFixed(2) + ' -> ' + warm.backpressure_in_hg.toFixed(2) + ' in Hg at 25 degC inlet');
  ckT('FOULING raises backpressure', foul.backpressure_in_hg > d.backpressure_in_hg * 1.3,
      d.backpressure_in_hg.toFixed(2) + ' -> ' + foul.backpressure_in_hg.toFixed(2) +
      ' in Hg at 40 % fouled — this is the one the dead-UA version reported as UNCHANGED');
  ckT('AIR BINDING raises backpressure', air.backpressure_in_hg > d.backpressure_in_hg * 1.3,
      d.backpressure_in_hg.toFixed(2) + ' -> ' + air.backpressure_in_hg.toFixed(2) + ' in Hg');
  ckT('losing the circulating water pumps does NOT step the vacuum (#874) — and C-9 drops on ' +
      'the pump term at once (WTSM 11.2: "at least one operating condenser circulating water pump")',
      Math.abs(trip.backpressure_in_hg - d.backpressure_in_hg) < 0.02 && trip.available === false &&
      trip.cw_lost === true && d.cw_lost === false,
      d.backpressure_in_hg.toFixed(3) + ' -> ' + trip.backpressure_in_hg.toFixed(3) + ' in Hg one ' +
      'step after the pumps stop; the old algebraic shell read > 20 in Hg here');
  ckT('the four mechanisms are INDEPENDENT, not one knob wearing four names',
      Math.abs(warm.backpressure_in_hg - foul.backpressure_in_hg) > 0.2 &&
      Math.abs(foul.backpressure_in_hg - air.backpressure_in_hg) > 0.2,
      'warm ' + warm.backpressure_in_hg.toFixed(2) + ', fouled ' + foul.backpressure_in_hg.toFixed(2) +
      ', air ' + air.backpressure_in_hg.toFixed(2) + ' — they must not coincide');
  ckT('a heavier heat load raises backpressure too',
      at({}, { duty_kW: REJECT_KW * 1.3 }).backpressure_in_hg > d.backpressure_in_hg * 1.1, '');

  /* ---- C-9 IS REPORTED, NEVER ENFORCED ---------------------------------------------------- */
  head('C-9  [reported, never enforced -- an interlock is a control-layer actuation, HR5]');
  ckT('at design the permissive is met', d.c9_permissive_met === true && d.c9_removed === false, '');
  ckT('...and it is LOST before the interlock is removed, in that order',
      warm.backpressure_in_hg > DOC.c9_in_hg && warm.backpressure_in_hg < DOC.c9_out_in_hg &&
      warm.c9_permissive_met === false && warm.c9_removed === false,
      'warm water at ' + warm.backpressure_in_hg.toFixed(2) + ' in Hg sits BETWEEN the two ' +
      'sourced thresholds — the band exists and the plant can be in it');
  ckT('losing the permissive does NOT stop the condenser working',
      warm.duty_kW === REJECT_KW && warm.condenser_vacuum_kpa > 0,
      'this layer reports the interlock state; it does not act on it');

  /* ---- THE OPERATOR'S BAND ---------------------------------------------------------------- */
  /* #591 item 1. The band is not decoration: the RETIRED plant's 35-85 degF stopped BELOW the
   * C-9 removal point, so a board clamped to it could never reach the turbine trip this layer
   * exists to make reachable. Both crossings are checked against the INDEPENDENTLY RETYPED
   * source numbers in DOC, not against COND's own copies. */
  head('THE OPERATOR BAND  [#591 item 1 -- the sink is reachable, and it reaches the casualty]');
  ckT('clampCwInlet holds the declared band at both ends', (function () {
        var lo = C.clampCwInlet(f2c(-40)), hi = C.clampCwInlet(f2c(200));
        return Math.abs(c2f(lo) - C.COND.cw_min_f) < 1e-9 &&
               Math.abs(c2f(hi) - C.COND.cw_max_f) < 1e-9;
      })(), C.COND.cw_min_f + '-' + C.COND.cw_max_f + ' degF');
  ckT('...and refuses a null/non-finite rather than clamping it to a bound',
      C.clampCwInlet(null) === null && C.clampCwInlet(NaN) === null &&
      C.clampCwInlet(undefined) === null,
      'a malformed command must not silently move the heat sink');
  /* THE BAND'S REACH, and the assertion is deliberately NOT "it can reach the casualty". The
   * ceiling is SOURCED (Ginna TS Bases B 3.7.8, service water OPERABLE at <= 85 degF) and a
   * first draft of this row asserted the opposite — that the top must sit ABOVE the C-9 removal
   * point so the player could lose the condenser by dialling lake temperature. That would have
   * required widening a sourced bound to suit a lesson. What the band must do is reach the
   * PERMISSIVE (which it does, at 77 degF) and stop short of the REMOVAL point, which is what
   * `Manuals/03` §13.1 has said in prose since Rev 15: lake temperature alone cannot take the
   * condenser away — that is an equipment casualty, and the pumps/fouling/air-binding levers
   * above are how you stage it. */
  ckT('the band reaches the C-9 PERMISSIVE — the design point is not its ceiling',
      (function () {
        var atTop = at({ cw_inlet_c: f2c(C.COND.cw_max_f) }, {});
        var atBot = at({ cw_inlet_c: f2c(C.COND.cw_min_f) }, {});
        return atBot.backpressure_in_hg < DOC.c9_in_hg &&
               atTop.backpressure_in_hg > DOC.c9_in_hg;
      })(),
      'the bottom must sit under the permissive and the top above it, or the control moves ' +
      'nothing the player can read');
  ckT('...and STOPS SHORT of the C-9 removal point, because the ceiling is SOURCED at 85 degF',
      at({ cw_inlet_c: f2c(C.COND.cw_max_f) }, {}).backpressure_in_hg < DOC.c9_out_in_hg &&
      Math.abs(C.COND.cw_max_f - 85.0) < 1e-9,
      'losing the condenser is an equipment casualty (pumps / fouling / air binding), not a ' +
      'warm day — widening this bound to reach it would be fitting a source to a lesson');
  ckT('backpressure is MONOTONE across the whole band (10 steps)', (function () {
        var prev = -1, ok = true;
        for (var i = 0; i <= 10; i++) {
          var f = C.COND.cw_min_f + (C.COND.cw_max_f - C.COND.cw_min_f) * i / 10;
          var bp = at({ cw_inlet_c: f2c(f) }, {}).backpressure_in_hg;
          if (!(bp > prev)) ok = false;
          prev = bp;
        }
        return ok;
      })(), 'a non-monotone sink would make the control read as broken to a player');


  /* ---- THE SHELL HAS A HEAT CAPACITY (#874 a) --------------------------------------------- */
  head('THE SHELL  [a lumped heat capacity from the sourced tube geometry -- #874 a]');
  function ride(cd, secs, drv) {
    var r, n = Math.round(secs / 0.02);
    for (var i = 0; i < n; i++) r = C.stepCondenser(cd, 0.02, Object.assign({ duty_kW: REJECT_KW }, drv || {}));
    return r;
  }
  /* the capacity, retyped from §10.4.3's tubes: 24,004 x 40 ft x 1 in OD, 22 BWG (0.028 in) */
  var idIn = 1.0 - 2 * 0.028, lenIn = 40 * 12, n = 24004, in3 = 61023.7;
  var capDoc = (n * lenIn * Math.PI / 4 * idIn * idIn / in3 * 1000 * 4.18 +
                n * lenIn * Math.PI / 4 * (1 - idIn * idIn) / in3 * 8000 * 0.50) * RATED_MWT / DOC.ginna_mwt;
  ck('shell capacity is the sourced tube inventory, power-scaled', C.shellCapacity_kJK() / 1000,
     capDoc / 1000, 0.01, 'MJ/K');
  ckT('a fresh condenser carries no shell state until stepped (bumpless first step)',
      C.createCondenser({}).T_cond_c === null, '');
  var cdS = C.createCondenser({}), r0 = C.stepCondenser(cdS, 0.02, { duty_kW: REJECT_KW });
  var r600 = ride(cdS, 600);
  ck('a STEADY duty holds the old algebraic design point for 600 s', r600.backpressure_in_hg,
     r0.backpressure_in_hg, 1e-6, 'in Hg');
  var cdN = C.createCondenser({}); C.stepCondenser(cdN, 0.02, { duty_kW: REJECT_KW });
  var Tn0 = cdN.T_cond_c, rN = ride(cdN, 10, { cw_pumps_running: false });
  ck('with no water the shell warms at Q / C (10 s at design duty)', rN.T_cond_c - Tn0,
     REJECT_KW * 10 / C.shellCapacity_kJK(), 0.01, 'degC');
  var cdQ = C.createCondenser({}); C.stepCondenser(cdQ, 0.02, { duty_kW: 0 });
  var Rd = 1 / (C.cwFlowKgs(300000) * 4.18) + 1 / (C.COND.U_w_m2k * C.areaM2() / 1000);
  var tau = C.shellCapacity_kJK() * Rd, rT = ride(cdQ, tau);
  ck('with water flowing a duty step relaxes as 1 - 1/e at one time constant (' + tau.toFixed(1) + ' s)',
     (rT.T_cond_c - cdQ.cw_inlet_c) / (REJECT_KW * Rd), 1 - Math.exp(-1), 0.01, '');
  ckT('the shell is capped at atmospheric — vacuum floors at zero, never negative', (function () {
        var c = C.createCondenser({}); C.stepCondenser(c, 0.02, { duty_kW: REJECT_KW });
        var r = ride(c, 600, { cw_pumps_running: false });
        return r.condenser_vacuum_kpa < 0.05 && r.T_cond_c <= W.T_sat(C.P_ATM_KPA / 1000) + 1e-9;
      })(), '');

  /* ---- THE DUMPS BRING HEAT (#874 b) ------------------------------------------------------ */
  head('THE DUMPS  [dump steam did no work: it brings h_steam - h_f(shell) in full -- #874 b]');
  var hD = W.h_g(6.0), cdD = C.createCondenser({}); C.stepCondenser(cdD, 0.02, { duty_kW: 0 });
  var rD = ride(cdD, 300, { duty_kW: 0, dump_kgs: 50, dump_h_kJkg: hD });
  var cd0 = C.createCondenser({}); C.stepCondenser(cd0, 0.02, { duty_kW: 0 });
  var r00 = ride(cd0, 300, { duty_kW: 0 });
  ckT('dump flow MOVES the vacuum (Mode 3: no turbine, 50 kg/s dumped)',
      rD.backpressure_in_hg > r00.backpressure_in_hg + 0.3,
      r00.backpressure_in_hg.toFixed(3) + ' -> ' + rD.backpressure_in_hg.toFixed(3) + ' in Hg');
  ck('the dump duty is the FULL enthalpy above the shell liquid, not the cycle (1 - eta)',
     rD.dump_duty_kW, 50 * (hD - W.h_f(W.P_sat(cdD.T_cond_c))), 50 * 0.5, 'kW');
  ckT('a dump flow with no enthalpy is REFUSED, not taken as zero heat', (function () {
        try { C.stepCondenser(C.createCondenser({}), 0.02, { duty_kW: 0, dump_kgs: 10 }); return false; }
        catch (e) { return /dump_h_kJkg/.test(e.message); }
      })(), '');

  /* ---- THE ORDER ON A SLOW LOSS (#874) ---------------------------------------------------- */
  head('THE ORDER  [alarm, then C-9, then the sourced 20 in Hg trip -- each strictly later]');
  var ord = (function () {
    var c = C.createCondenser({}), ev = {}, t = 0, r;
    for (var i = 0; i < 30000; i++) {
      t = i * 0.02; c.fouling = Math.min(0.97, t / 400);
      r = C.stepCondenser(c, 0.02, { duty_kW: REJECT_KW });
      if (ev.alarm === undefined && r.condenser_vacuum_kpa < 84.7) ev.alarm = t;
      if (ev.lost === undefined && !r.c9_permissive_met) ev.lost = t;
      if (ev.removed === undefined && r.c9_removed) ev.removed = t;
      if (ev.trip === undefined && r.low_vacuum_trip) { ev.trip = t; ev.vacTrip = r.condenser_vacuum_kpa * C.IN_HG_PER_KPA; }
    }
    return ev;
  })();
  ckT('the low-vacuum ALARM (25 inHg / 84.7 kPa) precedes the turbine trip by > 0 s',
      ord.alarm !== undefined && ord.trip !== undefined && ord.trip - ord.alarm > 0,
      'alarm ' + ord.alarm + ' s, trip ' + ord.trip + ' s');
  ckT('...C-9 is removed BEFORE the turbine trips — a dump interlock is not a turbine trip',
      ord.removed !== undefined && ord.trip - ord.removed > 0,
      'C-9 removed ' + ord.removed + ' s, trip ' + ord.trip + ' s');
  ck('the turbine trip comes at the sourced 20 in Hg of vacuum (Ginna ch10, the diaphragm)',
     ord.vacTrip, 20.0, 0.05, 'inHg vacuum');

  /* ---- THE AIR LEAK (#530) — the fitted law, each half on its own ------------------------ */
  head('THE AIR LEAK  [blanket toward severity x max on the ejector constant; Dalton; recovery]');
  var A = C.COND, tauA = A.air_ejector_tau_s, maxA = A.air_leak_max_frac;
  ck('a fresh condenser carries no air', C.createCondenser({}).air_frac, 0, 0, '');
  var cA = C.createCondenser({});
  for (var ia = 0; ia < tauA / 0.5; ia++) C.stepCondenser(cA, 0.5, { duty_kW: REJECT_KW, air_leak: 1 });
  ck('one ejector time constant into a full leak: the blanket is (1 - 1/e) of the maximum',
     cA.air_frac, maxA * (1 - Math.exp(-1)), 1e-6, 'frac');
  for (ia = 0; ia < 10 * tauA / 0.5; ia++) C.stepCondenser(cA, 0.5, { duty_kW: REJECT_KW, air_leak: 0.5 });
  ck('a half-size leak settles at half the maximum blanket (the ejectors catch up)',
     cA.air_frac, 0.5 * maxA, 1e-4, 'frac');
  var air0 = cA.air_frac;
  for (ia = 0; ia < tauA / 0.5; ia++) C.stepCondenser(cA, 0.5, { duty_kW: REJECT_KW, air_leak: 0 });
  ck('cleared, the ejectors draw it down: 1/e left after one time constant',
     cA.air_frac / air0, Math.exp(-1), 1e-6, 'ratio');
  /* Dalton at a small duty, where the blanket alone does almost nothing (the HZP case): the
   * same blanket with and without the partial-pressure term must differ by that term. */
  var cB = C.createCondenser({}); cB.air_frac = 0.5;
  var cB2 = C.createCondenser({});
  var rB = C.stepCondenser(cB, 0.02, { duty_kW: 10000, air_leak: 0.5 / maxA });
  var rB2 = C.stepCondenser(cB2, 0.02, { duty_kW: 10000, air_binding_frac: cB.air_frac });
  ck('the air\'s partial pressure adds to the shell (Dalton): backpressure gap at a 5 % duty',
     (rB.P_cond_mpa - rB2.P_cond_mpa) * 1000, cB.air_frac * A.air_kpa_per_frac, 0.05, 'kPa');
  ckT('...and the air leak is not inert at low duty: a full leak at 5 % duty crosses COND VAC LO ' +
      '(84.7 kPa) where the blanket alone would not', (function () {
        var c = C.createCondenser({}), r;
        for (var i = 0; i < 6 * tauA / 0.5; i++) r = C.stepCondenser(c, 0.5, { duty_kW: 10000, air_leak: 1 });
        var c2 = C.createCondenser({}), r2;
        for (i = 0; i < 6 * tauA / 0.5; i++) r2 = C.stepCondenser(c2, 0.5, { duty_kW: 10000, air_binding_frac: maxA });
        return r.condenser_vacuum_kpa < 84.7 && r2.condenser_vacuum_kpa > 84.7;
      })(), '');

  /* ---- THE C-9 LATCH (#530 critic H2) — out at the removal point, back only below the permissive */
  head('THE C-9 LATCH  [out at 7.6 inHg abs, back in only below 5.0 — both INHERITED/UNVERIFIED]');
  (function () {
    /* driven by the bare air_binding_frac handle so each plateau is a steady state:
     * 0.62 -> ~9.6 inHg abs (out), 0.52 -> ~6.4 (between the points), 0 -> 2.40 (in) */
    function settle(c, ab) { var r; for (var i = 0; i < 600; i++) r = C.stepCondenser(c, 0.5, { duty_kW: REJECT_KW, air_binding_frac: ab }); return r; }
    var c = C.createCondenser({}), ok = c.c9_out === false;
    var r0 = settle(c, 0), rOut = settle(c, 0.62), rMid = settle(c, 0.52), rBack = settle(c, 0);
    var cF = C.createCondenser({}), rMidFresh = settle(cF, 0.52);   /* approached from below */
    ckT('C-9 latches out at the removal point and stays out between the points; it re-arms only below ' +
        'the permissive', ok && r0.available && !rOut.available && rOut.backpressure_in_hg >= A.c9_removed_in_hg &&
        rMid.backpressure_in_hg < A.c9_removed_in_hg && rMid.backpressure_in_hg >= A.c9_permissive_in_hg &&
        !rMid.available && rBack.available && rMidFresh.available,
        'out at ' + rOut.backpressure_in_hg.toFixed(2) + ', between at ' + rMid.backpressure_in_hg.toFixed(2) +
        ' (' + (rMid.available ? 'IN' : 'out') + '; from below ' + (rMidFresh.available ? 'IN' : 'out') + '), back in at ' +
        rBack.backpressure_in_hg.toFixed(2) + ' inHg abs');
  })();

  /* ---- REFUSAL ---------------------------------------------------------------------------- */
  head('REFUSAL  [the heat to reject belongs to the cycle, not to this layer]');
  ckT('omitting the duty throws rather than deriving it from a steam flow', (function () {
        try { C.stepCondenser(C.createCondenser({}), 0.02, {}); return false; }
        catch (e) { return /duty_kW/.test(e.message); }
      })(), 'the first version derived it as steam x h_fg and got 395 MW out of a 300 MWt plant');
}

console.log('\nPWR2 Layer 5 -- THE MAIN CONDENSER');
var C = loadFrom(SRC), rec = [];
runSuite(C, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

var MUTATIONS = [
  ['the exchanger gap is dropped — fouling and air binding go INERT (the original defect)',
   '1 / (cw * cp) + 1 / UA_kW : null;', '1 / (cw * cp) + 0 / UA_kW : null;'],
  ['fouling stops degrading the conductance',
   '    var degrade = 1 - Math.min(1, Math.max(0, cd.fouling) +',
   '    var degrade = 1 - Math.min(1, 0 * Math.max(0, cd.fouling) +'],
  ['air binding stops degrading the conductance',
   '                                  Math.max(0, Math.min(1, drivers.air_binding_frac || 0)));',
   '                                  0 * Math.max(0, Math.min(1, drivers.air_binding_frac || 0)));'],
  ['the circulating water stops carrying heat away (inlet temperature ignored)',
   '    var T_ss = R !== null ? cd.cw_inlet_c + Q * R : null;', '    var T_ss = R !== null ? 10 + Q * R : null;'],
  ['condenser pressure stops being a SATURATION pressure',
   '    P_cond = W.P_sat(T_cond) + cd.air_frac', '    P_cond = 0.00813 + cd.air_frac'],   /* anchor re-pointed #530 (Dalton term) */
  ['vacuum is measured from zero instead of atmospheric',
   '    var vacuum_kPa = P_ATM_KPA - P_cond_kPa;', '    var vacuum_kPa = P_cond_kPa;'],
  ['CW flow is a typed number instead of deriving from the sourced rise',
   '    return rated_thermal_kW * (1 - eta) / (cp * dT);', '    return 3515;'],
  ['the CW flow forgets the cycle rejects only what it did not convert',
   '    return rated_thermal_kW * (1 - eta) / (cp * dT);',
   '    return rated_thermal_kW / (cp * dT);'],
  ['the area stops being power-scaled', 'POWER_SCALE: 300 / 1775,', 'POWER_SCALE: 1.0,'],
  ['the sourced anchor area moves', 'ginna_area_ft2:   250000,', 'ginna_area_ft2:   125000,'],
  ['the sourced design CW rise moves', 'cw_design_rise_f: 24.5,', 'cw_design_rise_f: 15.0,'],
  ['the C-9 permissive moves off its sourced setpoint', 'c9_permissive_in_hg: 5.0,',
   'c9_permissive_in_hg: 3.0,'],
  ['the C-9 thresholds are swapped, so removal precedes loss of the permissive',
   '      c9_permissive_met: backpressure_in_hg < COND.c9_permissive_in_hg,\n' +
   '      c9_removed:        backpressure_in_hg >= COND.c9_removed_in_hg,',
   '      c9_permissive_met: backpressure_in_hg < COND.c9_removed_in_hg,\n' +
   '      c9_removed:        backpressure_in_hg >= COND.c9_permissive_in_hg,'],
  ['the interlock is ENFORCED rather than reported (protection in the wrong layer)',
   '      duty_kW:              Q,',
   '      duty_kW:              backpressure_in_hg < COND.c9_permissive_in_hg ? Q : 0,'],
  ['losing the CW pumps no longer removes the flow',
   '    if (!running) cw = 0;', ''],
  /* #874 -- the shell, the dumps, the trips */
  ['the shell loses its heat capacity -- the vacuum is algebraic again (the #874 a defect)',
   '      T_cond = T_ss + (T0 - T_ss) * Math.exp(-dt / (Csh * R));', '      T_cond = T_ss;'],
  ['the no-water arm steps the shell to atmospheric again (the #874 a defect)',
   '      T_cond = T0 + Q * dt / Csh;', '      T_cond = cd.cw_inlet_c + 90;'],
  ['the dumps bring no heat (the #874 b defect)',
   '    var Q = drivers.duty_kW + Q_dump;', '    var Q = drivers.duty_kW;'],
  ['the dump heat is charged at the cycle rejection fraction, as if it had done work',
   'drivers.dump_h_kJkg - hLiq)', '(drivers.dump_h_kJkg - hLiq) / 3)'],
  ['the shell capacity loses the sourced tube count', 'tubes_total:      24004,', 'tubes_total:      12002,'],
  ['the low-vacuum trip moves off its sourced 20 in Hg', 'low_vac_trip_in_hg: 20.0,', 'low_vac_trip_in_hg: 22.3,'],
  ['the turbine trip reads the C-9 state again (the old wire)',
   'low_vacuum_trip:   vacuum_kPa * IN_HG_PER_KPA <= COND.low_vac_trip_in_hg', 'low_vacuum_trip:   backpressure_in_hg >= COND.c9_removed_in_hg'],
  ['loss of all circulating water no longer reports itself', '      cw_lost:           !(cw > 0),', '      cw_lost:           false,'],
  /* CONSTRUCTION */
  ['caller CW inlet ignored at construction',
   'cw_inlet_c: opts.cw_inlet_c === undefined ? f2c(COND.cw_design_in_f) : opts.cw_inlet_c,',
   'cw_inlet_c: f2c(COND.cw_design_in_f),'],
  ['caller fouling ignored at construction',
   'fouling: opts.fouling === undefined ? 0 : opts.fouling,', 'fouling: 0,'],
  ['caller CW flow ignored at construction',
   'cw_flow_kgs: opts.cw_flow_kgs === undefined ? null : opts.cw_flow_kgs,', 'cw_flow_kgs: null,'],
  ['the default lineup ships FOULED',
   'fouling: opts.fouling === undefined ? 0 : opts.fouling,',
   'fouling: opts.fouling === undefined ? 0.5 : opts.fouling,'],
  /* #591 item 1 -- the band and its clamp */
  ['the operator band loses its SOURCED ceiling (85 degF, Ginna TS Bases B 3.7.8)',
   'cw_max_f: 85.0,', 'cw_max_f: 95.0,'],
  /* #530 -- the air leak */
  ['the air leak is never integrated (the blanket stays where it was)',
   'cd.air_frac = airSS + (air0 - airSS) * Math.exp(-dt / COND.air_ejector_tau_s);', 'cd.air_frac = air0;'],
  ['the ejectors never remove air (a cleared leak keeps its blanket)',
   'cd.air_frac = airSS + (air0 - airSS) * Math.exp(-dt / COND.air_ejector_tau_s);',
   'cd.air_frac = Math.max(air0, airSS + (air0 - airSS) * Math.exp(-dt / COND.air_ejector_tau_s));'],
  ['the blanket no longer degrades the exchanger',
   'var degrade = 1 - Math.min(1, Math.max(0, cd.fouling) + cd.air_frac +',
   'var degrade = 1 - Math.min(1, Math.max(0, cd.fouling) +'],
  ['the air\'s partial pressure is dropped (Dalton -- the leak goes inert at low load)',
   'P_cond = W.P_sat(T_cond) + cd.air_frac * COND.air_kpa_per_frac / 1000;', 'P_cond = W.P_sat(T_cond);'],
  ['the C-9 latch is removed — the removal point both ways again (#530 critic H2: 224 transitions in 600 s)',
   'if (backpressure_in_hg >= COND.c9_removed_in_hg) c9Out = true;\n    else if (backpressure_in_hg < COND.c9_permissive_in_hg) c9Out = false;',
   'c9Out = backpressure_in_hg >= COND.c9_removed_in_hg;'],
  ['the clamp lets a non-finite through as a bound',
   'if (c == null || !isFinite(c)) return null;', 'if (c == null) return null;']
];

if (fail > 0) {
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
  else console.log('  caught    ' + m[0].padEnd(74) + f2 + ' red');
});

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUTATIONS.length - blind) + '/' + MUTATIONS.length +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_condenser: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0) ? 1 : 0);
