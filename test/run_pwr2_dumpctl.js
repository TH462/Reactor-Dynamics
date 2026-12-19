/* run_pwr2_dumpctl.js — Layer 5 gate: the steam dump control system (built 2026-08-19 against
 * the ruled §42 criterion A).
 *
 * WHAT THIS GATE PINS: the sourced constants against independent literals (WTSM 11.2 deadband
 * and interlock thresholds, WAT 05 output bands); the Tref program's endpoints; each of the
 * three controllers at its own actuation arithmetic through a stub; the C-7 detector on BOTH
 * sides of both thresholds — an exact 10 % step must NOT arm (the source's "greater than"),
 * 12 % must, a 4 %/min sustained ramp must not, 6 %/min must — because C-7 staying quiet on
 * dispatch moves IS criterion A's mechanism; C-8's auto-selection and self-arming; C-9
 * blocking actuation while the controller output stays visible (the WAT 05 indication lesson);
 * and the pressure mode arming by selection.
 *
 * The plant-coupled acceptance (the criterion-A sweep, the 50 % rejection, the turbine trip)
 * lives in run_pwr2_loadfollow, where the full plant already is.
 *
 * Run: node test/run_pwr2_dumpctl.js
 */
'use strict';
var path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');
var fs = require('fs');

function loadAll(dcSource) {
  /* pwr2_water + pwr2_vtable stay CACHED across replays (#513): never this gate's
   * mutation target, and a re-execute discards the vtable's lazily-built ~0.5 s GRID
   * per replay — see run_pwr2_engine.js's loadAll for the full note. The plain
   * require is a no-op once loaded, which is the point. */
  ['pwr2_water', 'pwr2_vtable'].forEach(function (f) {
    require(path.join(SRC, f + '.js'));
  });
  if (dcSource === undefined) {
    delete require.cache[require.resolve(path.join(SRC, 'pwr2_dumpctl.js'))];
    require(path.join(SRC, 'pwr2_dumpctl.js'));
  } else {
    (0, eval)(dcSource);
  }
  return globalThis.RD.pwr2;
}

/* THE TAVG CHANNEL'S NOISE (#960), from pwr2_instruments' own table and noise-correlation rule, read once —
 * a copy typed here would go stale the day the channel is retuned. */
var NOISE = (function () {
  try {
    var txt = fs.readFileSync(path.join(SRC, 'pwr2_instruments.js'), 'utf8');
    var row = /\{\s*id:\s*'tavg',[^}]*tau_s:\s*([0-9.]+),\s*sigma:\s*([0-9.]+)/.exec(txt);
    var frac = /var NOISE_TAU_FRAC = ([0-9.]+);/.exec(txt);
    return row && frac ? { sigma_c: +row[2], tau_s: Math.max(0.05, +row[1] * +frac[1]) } : null;
  } catch (e) { return null; }
})();

function runSuite(RD, rec, quiet) {
  var DC = RD.dumpctl;
  var DT = 0.02;

  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(58) +
      'got ' + (typeof got === 'number' ? got.toFixed(4) : got) + ' want ' + want +
      ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }

  /* drive the controller with a load SCHEDULE for `secs`, everything else steady */
  function drive(dc, secs, loadOf, extra) {
    var r = null, t = 0;
    for (var i = 0; i < secs / DT; i++) {
      r = DC.stepDumpCtl(dc, DT, Object.assign({
        tavg_c: 304.5, load_frac: loadOf(t), turbine_tripped: false,
        condenser_available: true }, extra || {}));
      t += DT;
    }
    return r;
  }

  head('SOURCED CONSTANTS  [independent literals]');
  ck('the loss-of-load deadband is 5 degF', DC.DUMP.deadband_c * 1.8, 5, 1e-9, 'degF');
  ck('loss-of-load full output at 16.4 degF', DC.DUMP.lol_full_c * 1.8, 16.4, 1e-9, 'degF');
  /* ⚠ THE TURBINE-TRIP BAND IS NO LONGER THE SOURCE'S 27.7 degF *(OWNER RULING, 2026-09-06:
   * "A" — keep the full-power knot at this plant's own 580.1 degF and re-derive the dependents
   * from its span)*, #647. In WAT 05 the band and the Tavg program are ONE object — that plant's
   * program runs 557 - 584.7 degF and its turbine-trip controller reaches full output at
   * 584.7 - 557 = 27.7 — so importing 27.7 alone imported the WAT plant's SPAN as if it were a
   * gain. This plant's span is 547 -> 580.1 degF. The three checks below are the decision, in
   * the order it was made: the full-power knot (a bare literal, and it must stay one — it is
   * this plant's #479 heat-balance design point, not a citation), the IDENTITY that makes the
   * band that span, and the number that falls out. */
  ck('the full-power Tavg knot is this plant\'s own design point, 580.1 degF (#479 heat balance)',
     DC.DUMP.tavg_full_c, 304.5, 1e-9, 'degC');
  ckT('the turbine-trip band IS this plant\'s program span, DERIVED — not a typed copy of it ' +
      '(the structure WAT 05 itself uses)',
      DC.DUMP.tt_full_c === DC.DUMP.tavg_full_c - DC.DUMP.tavg_noload_c,
      'band ' + (DC.DUMP.tt_full_c * 1.8).toFixed(3) + ' degF vs span ' +
      ((DC.DUMP.tavg_full_c - DC.DUMP.tavg_noload_c) * 1.8).toFixed(3) + ' degF');
  ck('...so full output arrives AT full-power Tavg, 33.10 degF above no load',
     DC.DUMP.tt_full_c * 1.8, 33.102, 1e-9, 'degF');
  ck('C-7 ramp threshold is 5 %/min', DC.DUMP.c7_ramp_frac_per_min, 0.05, 0, '-');
  ck('C-7 step threshold is 10 %', DC.DUMP.c7_step_frac, 0.10, 0, '-');
  /* ⚠ THIS CHECK IS THE DECISION, WHICH IS WHY IT IS A BARE LITERAL AND MUST STAY ONE. It used
   * to read 291.67 degC (557 degF), the WTSM/WAT 4-loop plant's figure. RE-ANCHORED to GINNA's
   * 547 degF *(OWNER RULING, 2026-09-05: "547 °F — re-anchor to Ginna")*, #508/#634 — Ginna
   * UFSAR ch15 (ML20339A101) Table 15.0-3 note d: "All analyses assumed a programmed no-load
   * TAVG of 547F." The module header carries the measurements the ruling was made on. */
  ck('the no-load Tavg is Ginna\'s PROGRAMMED 547 degF (ML20339A101 Tbl 15.0-3 note d)',
     DC.DUMP.tavg_noload_c, 286.11, 1e-9, 'degC');
  /* ...AND IT IS THE PLANT'S OWN NO-LOAD STEAM SIDE, which is the defect #508 fixed: every
   * no-load initial condition boots at Tsat(1005 psig) and the program used to start 10.01 degF
   * above it, leaving BOTH Tavg-mode controllers dead at Hot Standby. Asserting the constant
   * alone cannot see that; asserting the AGREEMENT can. Band 0.2 degC, not equality: 547 degF
   * is a rounded programmed value and Tsat is solved. */
  ck('...and it AGREES with the no-load steam side the engine boots every no-load IC at',
     DC.DUMP.tavg_noload_c,
     RD.water.T_sat(DC.createDumpCtl({}).pressure_setpoint_mpa), 0.2, 'degC');
  /* THE DERIVED LAG: 0.10 step / 120 s = exactly the 5 %/min ramp threshold, so the two sourced
   * criteria stay DISTINCT. A shorter lag reads a clean step as a ramp (measured: 30 s read a
   * 10 % step as 20 %/min and armed on the first dispatch move). */
  ckT('the rate unit\'s lag keeps the two C-7 criteria distinct: step/tau == ramp threshold',
      Math.abs(DC.DUMP.c7_step_frac / DC.C7DET.rate_tau_s * 60 -
               DC.DUMP.c7_ramp_frac_per_min) < 1e-12,
      DC.C7DET.rate_tau_s + ' s -- derived from the thresholds\' mutual consistency, not chosen');

  head('THE TREF PROGRAM  [turbine load -> desired Tavg, the plant\'s own span]');
  /* ⚠ RE-POINTED AT THE CONSTANT, NOT RE-BANDED (#508, 2026-09-05). This read `291.67` — a
   * SECOND copy of the anchor, in the check that exists to say the program STARTS at the anchor.
   * The claim was never stale; only the duplicate literal was, and it went red on the re-anchor
   * for a reason that had nothing to do with what it asserts. Reading DUMP.tavg_noload_c makes
   * the check say what its name says and makes it impossible to go stale again; the LITERAL
   * lives once, in the check above, which is where the decision belongs. */
  ck('Tref at zero load is the no-load Tavg', DC.tref(0), DC.DUMP.tavg_noload_c, 1e-12, 'degC');
  ck('Tref at full load is the design Tavg', DC.tref(1), 304.5, 1e-12, 'degC');
  ckT('...and clamps beyond both ends', DC.tref(-0.2) === DC.tref(0) && DC.tref(1.3) === DC.tref(1), '');

  head('C-7  [both sides of both thresholds -- staying quiet on dispatch IS criterion A]');
  /* ⚠ HOT TAVG ON BOTH SIDES OF THE KNIFE-EDGE, so the latch cannot mask the detector: with a
   * flat Tavg the demand is zero and an over-eager arm CLEARS the same tick it sets, hiding a
   * greater-or-equal defect behind the honest disarm. With demand alive, a false arm LATCHES
   * and the check can see it. */
  var dc1 = DC.createDumpCtl({});
  var r1 = drive(dc1, 60, function (t) { return t < 10 ? 1.0 : 0.90; }, { tavg_c: 308 });
  ckT('an EXACT 10 % step does NOT arm -- the source says "greater than 10%"',
      r1.c7 === false && r1.dump_demand === 0,
      'the knife-edge the sweep rides; strict inequality on both detectors, demand alive');
  var dcNA = DC.createDumpCtl({});
  var rNA = drive(dcNA, 30, function () { return 0.95; }, { tavg_c: 310 });
  ckT('DEMAND WITHOUT ARMING moves nothing -- the interlock structure is the mechanism',
      rNA.controller_output > 0.5 && rNA.armed === false && rNA.dump_demand === 0,
      'controller asks ' + rNA.controller_output.toFixed(2) + ', valves get 0 -- no C-7 event ' +
      'has occurred, however hot the plant');
  /* ⚠ the arming fixture must also CREATE DEMAND, or the latch correctly clears the same
   * tick it sets ("within 5 degF of Tref the dumps are fully closed") -- the first version
   * held Tavg flat, armed, and disarmed in one step, and the check read that honest sequence
   * as a failure. A rejection RAISES Tavg; the fixture now says so. */
  var dc2 = DC.createDumpCtl({});
  var r2 = drive(dc2, 60, function (t) { return t < 10 ? 1.0 : 0.88; }, { tavg_c: 308 });
  ckT('a 12 % step ARMS -- and holds while the hot plant keeps the demand alive',
      r2.c7 === true && r2.dump_demand > 0, 'demand ' + r2.dump_demand.toFixed(2));
  var dc3 = DC.createDumpCtl({});
  var r3 = drive(dc3, 300, function (t) { return Math.max(0.7, 1.0 - 0.04 / 60 * t); });
  ckT('a sustained 4 %/min ramp does NOT arm', r3.c7 === false, 'below the sourced threshold');
  var dc4 = DC.createDumpCtl({});
  var r4 = drive(dc4, 300, function (t) { return Math.max(0.5, 1.0 - 0.08 / 60 * t); });
  ckT('a sustained 8 %/min ramp ARMS', r4.c7 === true, 'above it');
  /* THE LATCH AND ITS RESET (#881) -- WTSM 11.2 (ML11223A294): "the system remains armed until the
   * loss-of-load signal is manually reset by a control room operator". The VALVES still shut
   * themselves inside the deadband (WAT 05); only the arm persists. */
  var dc5 = DC.createDumpCtl({});
  var cool85 = { tavg_c: DC.tref(0.85) + 1 }, hot85 = { tavg_c: 310 }, at85 = function () { return 0.85; };
  var r5a = drive(dc5, 30, function (t) { return t < 10 ? 1.0 : 0.85; }, hot85);
  var r5b = drive(dc5, 600, at85, cool85);               /* long past the arming signal */
  ckT('C-7 LATCHES: back inside the deadband the dump shuts itself and stays armed',
      r5a.c7 === true && r5b.c7 === true && r5b.dump_demand === 0, 'demand ' + r5b.dump_demand);
  ckT('...so a hot plant reopens it with no new load cut',
      drive(dc5, 1, at85, hot85).dump_command > 0.5, '');   /* the COMMAND: the valve then strokes (#945) */
  dc5.c7Reset = true;                                    /* the engine's dump_c7_reset door */
  var r5c = drive(dc5, 600, at85, hot85);
  ckT('...and the operator\'s reset disarms it, for good, hot or not',
      r5c.c7 === false && r5c.dump_demand === 0 && r5c.controller_output > 0.5, '');
  drive(dc5, 5, function () { return 0.65; }, hot85);
  ckT('...until the next cut arms it again', drive(dc5, 600, function () { return 0.65; }, hot85).c7 === true, '');
  var dc6 = DC.createDumpCtl({});
  drive(dc6, 30, function (t) { return t < 10 ? 1.0 : 0.80; }, hot85);
  dc6.c7Reset = true;
  ckT('a reset while the arming signal still stands leaves it armed',
      drive(dc6, 1, function () { return 0.80; }, hot85).c7 === true, '');
  [['a turbine trip', { turbine_tripped: true }], ['pressure mode', { mode: 'pressure', steam_pressure_mpa: 7 }],
   ['CLOSE', { mode: 'off' }], ['MAN', { mode: 'manual' }]].forEach(function (c) {
    var d = DC.createDumpCtl({});
    d.c7Armed = true;                                    /* a saved armed flag loads armed */
    var was = drive(d, 1, function () { return 1; }, cool85).c7;
    drive(d, 1, function () { return 1; }, c[1]);
    var back = drive(d, 1, function () { return 1; }, { mode: 'tavg', tavg_c: 310 });
    ckT('an armed flag loads armed, and ' + c[0] + ' clears it', was === true && back.c7 === false, '');
  });

  head('THE THREE CONTROLLERS  [each at its own arithmetic]');
  var dcA = DC.createDumpCtl({});
  drive(dcA, 30, function (t) { return t < 10 ? 1.0 : 0.80; });        /* armed via 20 % step */
  var mid = DC.stepDumpCtl(dcA, DT, { tavg_c: DC.tref(0.80) + (5 + (16.4 - 5) / 2) / 1.8,
    load_frac: 0.80, turbine_tripped: false, condenser_available: true });
  ck('loss-of-load: halfway through the 5..16.4 degF band gives HALF demand',
     mid.dump_command, 0.5, 0.02, '-');   /* the command; the position strokes to it (#945) */
  ckT('...and inside the 5 degF deadband gives ZERO -- the rod system\'s first-response margin',
      DC.stepDumpCtl(dcA, DT, { tavg_c: DC.tref(0.80) + 4 / 1.8, load_frac: 0.80,
        turbine_tripped: false, condenser_available: true }).controller_output === 0, '');
  /* load_frac 0.8, not 0: at zero load Tref IS the no-load Tavg and a controller wired to the
   * wrong reference would read identically. The lagging-impulse instant is where they differ. */
  /* ⚠ THE FIXTURE WAS BUILT AT THE LITERAL ANCHOR — `291.67 + 27.7/2/1.8` — so it was standing
   * ON the very constant it was probing (#508, 2026-09-05). Re-anchored to 547 degF the fixture
   * stayed at the old temperature while the controller's zero moved, and the check read a demand
   * of 0.861 against an expected 0.5 and looked like a controller defect. It was not: the
   * controller is exactly right and the FIXTURE moved out from under it. This is the
   * fixture-built-at-an-envelope-wall trap (#524's P_MIN, #588's blowdown ulp). Re-expressed
   * RELATIVE to the constant, the check asserts what it always meant — half the sourced 27.7 degF
   * band above the controller's own zero gives half demand — and it cannot be moved by an anchor
   * change again. Verified BOTH ways: 0.500 at 291.67 and 0.500 at 286.11. */
  var dcB = DC.createDumpCtl({});
  var tt = DC.stepDumpCtl(dcB, DT, {
    tavg_c: DC.DUMP.tavg_noload_c + DC.DUMP.tt_full_c / 2, load_frac: 0.8,
    turbine_tripped: true, condenser_available: true });
  ckT('C-8 auto-selects the turbine-trip controller AND arms -- half of 27.7 degF, half demand',
      tt.controller === 'turbine_trip' && tt.armed === true &&
      Math.abs(tt.dump_demand - 0.5) < 0.02,
      'demand ' + tt.dump_demand.toFixed(3) + ' against the no-load Tavg, no deadband');
  var dcC = DC.createDumpCtl({ mode: 'pressure', pressure_setpoint_mpa: 7.03 });
  var pm = DC.stepDumpCtl(dcC, DT, { steam_pressure_mpa: 7.33, load_frac: 0,
    turbine_tripped: false, condenser_available: true });
  /* P-12 (#893). The case it exists for: turbine tripped, the Tavg gauge stuck high, the loop cold. */
  (function () {
    function at(dc, loop, more) {
      return DC.stepDumpCtl(dc, DT, Object.assign({ tavg_c: 320, loop_tavg_c: loop, load_frac: 0,
        turbine_tripped: true, condenser_available: true, steam_pressure_mpa: 8 }, more || {}));
    }
    var F = function (f) { return (f - 32) / 1.8; }, dc = DC.createDumpCtl({});
    var warm = at(dc, F(544)), cold = at(dc, F(542)), held = at(dc, F(544)), back = at(dc, F(545.5));
    ckT('P-12 shuts the dump below 543 degF on the LOOP gauges, with the Tavg gauge reading 608, and lets go at 545',
        warm.dump_command === 1 && cold.dump_demand === 0 && cold.p12 === true && cold.controller_output === 1 &&
        held.dump_demand === 0 && back.dump_command === 1 && back.p12 === false,
        [warm, cold, held, back].map(function (r) { return r.dump_command; }).join(' '));   /* #945: release = the command; the valve strokes */
    var pm = at(DC.createDumpCtl({ mode: 'pressure' }), F(542)),
        cd = at(DC.createDumpCtl({ mode: 'pressure', pressure_setpoint_mpa: 0.8274 }), F(542)),
        edge = at(DC.createDumpCtl({ mode: 'pressure', pressure_setpoint_mpa: 6.87 }), F(542)),   /* Tsat 544.2 degF: between the block and its release, it flickered */
        mn = at(DC.createDumpCtl({ mode: 'manual' }), F(542), { manual_frac: 0.2 });
    ckT('...in pressure mode at the no-load target too, but never against a lowered target or a MAN position',
        pm.dump_demand === 0 && pm.p12 === true && cd.dump_demand > 0 && cd.p12 === false && edge.p12 === false &&
        mn.dump_demand === 0.2 && mn.p12 === false,
        pm.dump_demand + ' ' + cd.dump_demand.toFixed(2) + ' ' + mn.dump_demand);
    ckT('...and it reports nothing when it is holding nothing (a cold plant, the dump asking for zero)',
        at(DC.createDumpCtl({}), F(300), { tavg_c: F(300) }).p12 === false);
  })();
  ckT('pressure mode: selecting it IS the arming, and over-pressure opens the dumps',
      pm.controller === 'pressure' && pm.armed === true && pm.dump_demand > 0.3,
      pm.dump_demand.toFixed(2) + ' demand at 0.3 MPa over the setpoint -- the cooldown tool');

  /* THE COOLDOWN RATE LIMIT (OWNER RULING 2026-09-28, the automatic ramp — quoted on the RAMP
   * block in pwr2_dumpctl.js; a DECLARED DEPARTURE, DESIGN_COMPANION §8.38). A typed DUMP
   * SETPOINT is a TARGET; the working setpoint's SATURATION TEMPERATURE falls at the fixed rate.
   * The plant-coupled half (Tavg itself stays under the limit and arrives) is run_pwr2_shell's. */
  head('THE COOLDOWN RATE LIMIT  [declared departure: a lowered setpoint is walked, not stepped]');
  var W = RD.water, lim_c_s = DC.RAMP.cooldown_f_per_hr / 1.8 / 3600;
  var dcR = DC.createDumpCtl({ mode: 'pressure', pressure_setpoint_mpa: 7.03 });
  var tsat0 = W.T_sat(7.03), rR = null;
  for (var iR = 0; iR < 600 / DT; iR++) {
    rR = DC.stepDumpCtl(dcR, DT, { pressure_setpoint_mpa: 0.8274, steam_pressure_mpa: dcR.pressure_setpoint_mpa,
      load_frac: 0, turbine_tripped: true, condenser_available: true });
  }
  ck('a 1020 -> 120 psi target: the working setpoint\'s Tsat falls at the limit (600 s)',
     (tsat0 - W.T_sat(rR.pressure_setpoint_mpa)) * 1.8, DC.RAMP.cooldown_f_per_hr / 6, 0.05, 'degF');
  ckT('...while the TARGET the box shows is what was typed',
      rR.pressure_target_mpa === 0.8274 && rR.pressure_setpoint_mpa > 5.5,
      'target ' + rR.pressure_target_mpa + ' MPa, working ' + rR.pressure_setpoint_mpa.toFixed(3) + ' MPa');
  var hrs = (tsat0 - W.T_sat(0.8274)) * 1.8 / DC.RAMP.cooldown_f_per_hr, dtB = 1;
  for (var jR = 0; jR < (hrs * 3600 + 120) / dtB; jR++) {
    rR = DC.stepDumpCtl(dcR, dtB, { steam_pressure_mpa: dcR.pressure_setpoint_mpa, load_frac: 0,
      turbine_tripped: true, condenser_available: true });
  }
  ck('...and it ARRIVES at the target, no undershoot (' + hrs.toFixed(2) + ' h of walk)',
     rR.pressure_setpoint_mpa, 0.8274, 1e-9, 'MPa');
  var up = DC.stepDumpCtl(dcR, DT, { pressure_setpoint_mpa: 7.03, steam_pressure_mpa: 0.8274,
    load_frac: 0, turbine_tripped: true, condenser_available: true });
  ckT('an UPWARD move is not limited: the working setpoint is the target on the next step',
      up.pressure_setpoint_mpa === 7.03, up.pressure_setpoint_mpa + ' MPa one step after 7.03 was typed');
  var dcT = DC.createDumpCtl({ mode: 'tavg' });
  var tv = DC.stepDumpCtl(dcT, DT, { pressure_setpoint_mpa: 0.8274, tavg_c: 286.11, load_frac: 0,
    turbine_tripped: false, condenser_available: true });
  ckT('TAVG mode is unchanged: a typed setpoint lands at once (nothing reads it there)',
      tv.pressure_setpoint_mpa === 0.8274, tv.pressure_setpoint_mpa + ' MPa');
  var sel = DC.stepDumpCtl(dcT, DT, { mode: 'pressure', steam_pressure_mpa: 7.03, load_frac: 0,
    turbine_tripped: true, condenser_available: true });
  ckT('SELECTING pressure mode under a low target starts the walk from the steam header, not the target',
      Math.abs(sel.pressure_setpoint_mpa - 7.03) < 0.01 && sel.dump_demand < 0.05,
      'working ' + sel.pressure_setpoint_mpa.toFixed(3) + ' MPa, demand ' + sel.dump_demand.toFixed(3) +
      ' (the whole step at once would read ~1)');
  var dcG = DC.createDumpCtl({ mode: 'tavg' });
  var selG = DC.stepDumpCtl(dcG, DT, { mode: 'pressure', steam_pressure_mpa: 7.58, load_frac: 0,
    turbine_tripped: true, condenser_available: true });
  ckT('...but a target AT the ' + DC.RAMP.anchor_mpa + ' MPa no-load anchor lands at once (the post-trip ' +
      'AUTO press: a header as high as the 7.58 MPa safety lift - measured 7.50 on pwr_shutdown)',
      selG.pressure_setpoint_mpa === 7.03, 'working ' + selG.pressure_setpoint_mpa + ' MPa');
  /* A SMALL LOWERED TARGET IS STILL A LOWERED TARGET (2026-09-28 review). The rule before this
   * exempted any gap under 15 degF of Tsat; 908.6 psia (6.2646 MPa) typed under a 1027 psia
   * (7.08 MPa) header is 14 degF, and MEASURED full stack it landed in one step: Tavg -13.5 degF
   * in 33 s. Below the anchor the walk starts from the header whatever the gap. */
  var dcS = DC.createDumpCtl({ mode: 'off' });
  DC.stepDumpCtl(dcS, DT, { pressure_setpoint_mpa: 6.2646, steam_pressure_mpa: 7.08, load_frac: 0,
    turbine_tripped: true, condenser_available: true });
  var gapF = (W.T_sat(7.08) - W.T_sat(6.2646)) * 1.8;
  var selS = DC.stepDumpCtl(dcS, DT, { mode: 'pressure', steam_pressure_mpa: 7.08, load_frac: 0,
    turbine_tripped: true, condenser_available: true });
  ckT('...and a target BELOW the anchor is walked from the header even under a ' + gapF.toFixed(1) +
      ' degF gap (908.6 psia typed, AUTO at 1027 psia)',
      Math.abs(selS.pressure_setpoint_mpa - 7.08) < 0.01 && selS.dump_demand < 0.05 && gapF < 15,
      'working ' + selS.pressure_setpoint_mpa.toFixed(3) + ' MPa, demand ' + selS.dump_demand.toFixed(3) +
      ' (landing at once would read ~1)');

  /* THE OTHER ORDER (owner's small-break LOCA playthrough, 2026-12-15): AUTO first lands on the
   * 1020 psia anchor with the header already at 975 psia (6.723 MPa); 135 psia typed after must walk
   * from the header, not from the anchor (44 psi, about 5 min of shut dumps on his route). */
  var dcO = DC.createDumpCtl({ mode: 'tavg' });
  var hdrO = 975 / 145.038, drvO = function (sp) { var d = { steam_pressure_mpa: hdrO, load_frac: 0,
    turbine_tripped: true, condenser_available: true }; if (sp !== undefined) d.pressure_setpoint_mpa = sp; return d; };
  var dO = drvO(); dO.mode = 'pressure'; DC.stepDumpCtl(dcO, DT, dO);
  for (var kO = 0; kO < 500; kO++) DC.stepDumpCtl(dcO, DT, drvO());   // 10 s on the anchor, the integral winding down
  var onAnchor = dcO.pressure_setpoint_mpa;
  var selO = DC.stepDumpCtl(dcO, DT, drvO(135 / 145.038));
  ckT('AUTO first, THEN a lower target typed: the walk starts from the steam header, not the 1020 psia anchor',
      onAnchor === DC.RAMP.anchor_mpa && Math.abs(selO.pressure_setpoint_mpa - hdrO) < 0.002 && selO.dump_demand < 0.05,
      'on the anchor ' + onAnchor + ' MPa, then working ' + selO.pressure_setpoint_mpa.toFixed(4) + ' MPa vs header ' +
      hdrO.toFixed(4) + ', demand ' + selO.dump_demand.toFixed(3));
  var raO = selO;
  for (kO = 0; kO < 1500; kO++) raO = DC.stepDumpCtl(dcO, DT, drvO(135 / 145.038));
  ckT('...and the dumps begin to open within 30 s of the entry (the walk under a still header)',
      raO.dump_demand > 0.02, 'demand ' + raO.dump_demand.toFixed(3) + ' after 30 s');

  head('C-9 AND THE INDICATION  [a demand with no path must stay visible]');
  var dcD = DC.createDumpCtl({});
  drive(dcD, 30, function (t) { return t < 10 ? 1.0 : 0.80; });
  var noCond = DC.stepDumpCtl(dcD, DT, { tavg_c: 310, load_frac: 0.80,
    turbine_tripped: false, condenser_available: false });
  ckT('C-9 false: dump_demand is ZERO but the CONTROLLER OUTPUT is not',
      noCond.dump_demand === 0 && noCond.controller_output > 0.5 && noCond.c9 === false,
      'WAT 05: "a demand indication does not necessarily mean that the steam dumps are ' +
      'opening" -- the indication survives, the flow does not');

  head('THE VALVE STROKE (#945)  [Ginna UFSAR 10.7.1: positioner 3-20 s, trip-open within 5 s; WTSM 11.2.2.5: 2-3 s]');
  ck('the trip-open stroke is 3 s (inside "within 5 sec" and "two to three seconds")', DC.STROKE.trip_open_s, 3, 1e-9, 's');
  ckT('the positioner stroke sits inside Ginna\'s 3 to 20 s', DC.STROKE.modulate_s >= 3 && DC.STROKE.modulate_s <= 20,
      DC.STROKE.modulate_s + ' s');
  /* C-9 RE-ARMS with Tavg 40 degF over the no-load Tavg after a turbine trip: controller at 100 %,
   * both trip-open bistables set. The valve must not be at 100 % on the first step (the #945 plant
   * was), and must be there by the trip-open stroke. */
  var dcV = DC.createDumpCtl({}), stV = function (c9, extra) {
    return DC.stepDumpCtl(dcV, DT, Object.assign({ tavg_c: DC.DUMP.tavg_noload_c + 40 / 1.8, load_frac: 0,
      turbine_tripped: true, condenser_available: c9 }, extra || {})); };
  stV(false); var v0 = stV(true), v1, vF, tF = null, tt = DT;
  while (tt < 6) { vF = stV(true); tt += DT; if (tt > 1 - 1e-9 && v1 === undefined) v1 = vF; if (tF === null && vF.dump_demand >= 1 - 1e-9) tF = tt; }
  ckT('C-9 re-arming on a 100 % turbine-trip demand opens the valve over the trip-open stroke, not in one step',
      v0.controller_output === 1 && v0.dump_command === 1 && v0.trip_open === true && v0.dump_demand < 0.02 &&
      Math.abs(v1.dump_demand - 1 / 3) < 0.02 && tF !== null && tF > 2.9 && tF < 3.1,
      'first step ' + v0.dump_demand.toFixed(4) + ', at 1 s ' + v1.dump_demand.toFixed(3) + ', full at ' +
      (tF === null ? '-' : tF.toFixed(2)) + ' s');
  var off = stV(false);
  ckT('losing C-9 shuts the valve on the step (the arming solenoids vent the actuator)', off.dump_demand === 0, '');
  /* MANUAL is the positioner alone: no trip-open outside Tavg mode. Since #960 the positioner is a
   * first-order lag (positioner_tau_s) capped at the slew (1/modulate_s per second): a move bigger than
   * tau/modulate_s of the stroke slews until the gap is that size, then closes exponentially. */
  var PT = DC.STROKE.positioner_tau_s, PM = DC.STROKE.modulate_s, gK = PT / PM;
  function t1pct(span) { return span <= gK ? PT * Math.log(span / 0.01) : (span - gK) * PM + PT * Math.log(gK / 0.01); }
  var dcM = DC.createDumpCtl({ mode: 'manual' }), m = null, tM = null, tM1 = null, mAt1 = null, tm = 0;
  DC.stepDumpCtl(dcM, DT, { manual_frac: 0, load_frac: 1, condenser_available: true });
  while (tm < 60) { m = DC.stepDumpCtl(dcM, DT, { manual_frac: 0.5, load_frac: 1, condenser_available: true }); tm += DT;
    if (mAt1 === null && tm > 1 - 1e-9) mAt1 = m.dump_demand;
    if (tM1 === null && m.dump_demand >= 0.49 - 1e-9) tM1 = tm;
    if (tM === null && m.dump_demand === 0.5) tM = tm; }
  ck('MANUAL 0 -> 50 %: the first second is the slew, 1/modulate_s of the stroke', mAt1, 1 / PM, 0.002, 'frac');
  ckT('MANUAL 0 -> 50 % comes within 1 % on the lagged positioner, lands on 50 % exactly, never trip-open',
      tM1 !== null && Math.abs(tM1 - t1pct(0.5)) < 0.15 && tM !== null && m.trip_open === false,
      'within 1 % at ' + (tM1 === null ? '-' : tM1.toFixed(2)) + ' s (want ' + t1pct(0.5).toFixed(2) + '), landed at ' +
      (tM === null ? '-' : tM.toFixed(1)) + ' s');
  var cl = null; for (var ic = 0; ic < 1 / DT; ic++) cl = DC.stepDumpCtl(dcM, DT, { manual_frac: 0, load_frac: 1, condenser_available: true });
  ck('MANUAL 50 -> 0 %: after 1 s the positioner has closed 1/modulate_s of the stroke', cl.dump_demand,
     0.5 - 1 / PM, 0.01, 'frac');
  /* GINNA'S BOUND ON THE LAG: "The valve positioner can stroke a valve fully open in 3 to 20 sec". */
  var dcS = DC.createDumpCtl({ mode: 'manual' }), tS = null, ts = 0, sS;
  DC.stepDumpCtl(dcS, DT, { manual_frac: 0, load_frac: 1, condenser_available: true });
  while (ts < 40 && tS === null) { sS = DC.stepDumpCtl(dcS, DT, { manual_frac: 1, load_frac: 1, condenser_available: true }); ts += DT;
    if (sS.dump_demand >= 0.99 - 1e-9) tS = ts; }
  ckT('the positioner strokes fully open (within 1 %) inside Ginna\'s 3 to 20 s, lag included',
      tS !== null && tS >= 3 && tS <= 20 && PT > 0, (tS === null ? '-' : tS.toFixed(2)) + ' s at tau ' + PT + ' s');
  /* THE CHATTER (#960). The loss-of-load controller holding a steady excess with the Tavg channel's
   * own noise on its input — the INSTRUMENT's sigma and correlation time, read from pwr2_instruments'
   * channel table (passed in; never retyped), as an AR(1) stream from a fixed seed. Plant-free, so the
   * plant's own feedback is absent. MEASURED over seeds 1-5 and 960, 300 s settled: positioner a pure
   * slew (the plant before #960) sd 1.98-2.14 %, 281-312 reversals of 0.5 % or more; tau 3 s, sd
   * 0.97-1.25 %, 64-74. Bars set between: sd 1.6 %, 140 reversals. */
  if (NOISE) {
    var dcC = DC.createDumpCtl({ mode: 'tavg' }), seed = 960, nz = 0, rho = Math.exp(-DT / NOISE.tau_s);
    var rnd = function () {   /* mulberry32 */
      seed = (seed + 0x6D2B79F5) | 0; var q = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      q = (q + Math.imul(q ^ (q >>> 7), 61 | q)) ^ q; return (((q ^ (q >>> 14)) >>> 0) + 0.5) / 4294967296; };
    var cv = [], ext = null, dirC = 0, revC = 0, cr;
    for (var ii = 0; ii < 400 / DT; ii++) {
      var gz = Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
      nz = rho * nz + Math.sqrt(1 - rho * rho) * NOISE.sigma_c * gz;
      cr = DC.stepDumpCtl(dcC, DT, { tavg_c: DC.tref(0.8) + (DC.DUMP.deadband_c + 0.43 * (DC.DUMP.lol_full_c - DC.DUMP.deadband_c)) + nz,
        load_frac: ii * DT < 1 ? 1.0 : 0.8, turbine_tripped: false, condenser_available: true });
      if (ii * DT >= 100 && ii % 25 === 0) {
        var dv = cr.dump_demand * 100; cv.push(dv);
        if (ext === null) ext = dv;
        else if (dirC >= 0 && dv < ext - 0.5) { if (dirC > 0) revC++; dirC = -1; ext = dv; }
        else if (dirC <= 0 && dv > ext + 0.5) { if (dirC < 0) revC++; dirC = 1; ext = dv; }
        else if ((dirC > 0 && dv > ext) || (dirC < 0 && dv < ext)) ext = dv;
      }
    }
    var cm = cv.reduce(function (a, b) { return a + b; }, 0) / cv.length;
    var csd = Math.sqrt(cv.reduce(function (a, b) { return a + (b - cm) * (b - cm); }, 0) / cv.length);
    ckT('the valve does not chatter on the Tavg channel\'s noise: settled sd under 1.6 %, under 140 reversals of 0.5 % in 300 s',
        cr.c7 === true && Math.abs(cm - 43) < 3 && csd < 1.6 && revC < 140,
        'mean ' + cm.toFixed(1) + ' %, sd ' + csd.toFixed(2) + ' %, ' + revC + ' reversals (noise sigma ' +
        NOISE.sigma_c + ' degC, corr ' + NOISE.tau_s + ' s)');
  } else ckT('the Tavg channel spec was found in pwr2_instruments', false, '');
  /* MIGRATION: a controller with no position (a pre-#945 save) lands on its command this once. */
  var dcO = DC.createDumpCtl({ mode: 'manual' });
  ck('a controller with no saved position lands on its command (the restored plant does not jump)',
     DC.stepDumpCtl(dcO, DT, { manual_frac: 0.4, load_frac: 1, condenser_available: true }).dump_demand, 0.4, 1e-12, 'frac');
  var dcE = DC.createDumpCtl({ mode: 'off' });
  ckT('mode OFF: disarmed, no demand, whatever the temperature does',
      DC.stepDumpCtl(dcE, DT, { tavg_c: 320, load_frac: 1.0, turbine_tripped: false,
        condenser_available: true }).dump_demand === 0, '');
}

console.log('\nPWR2 Layer 5 -- STEAM DUMP CONTROL: three controllers, three arming signals');
var rec = [];
runSuite(loadAll(), rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

/* ---- THE CLEAN-RUN GUARD (#644) -------------------------------------------------------------
 * REFUSE TO SCORE on a red clean run. The replay below counts ABSOLUTE reds in the mutant, so an
 * already-red check is red in every mutant too and EVERY mutation reads as caught — the coverage
 * instrument reporting full coverage exactly when the runner is not green. Rationale, the
 * measured case and the refuse-vs-subtract ruling: mut_flags.requireCleanRun's header. */
MUT.requireCleanRun(rec, '  run_pwr2_dumpctl: ' + pass + ' passed, ' + fail +
  ' failed  (' + rec.length + ' checks)');

var DCSRC = fs.readFileSync(path.join(SRC, 'pwr2_dumpctl.js'), 'utf8').replace(/\r\n/g, '\n');
var MUTATIONS = [
  ['C-7 always armed (the dumps become the old engine\'s hidden parallel sink)',
   'if (c7Event) dc.c7Armed = true;',
   'dc.c7Armed = true;'],
  ['C-7 clears itself when the dump shuts (the old auto-clear, #881)',
   'if (c7Event) dc.c7Armed = true;',
   'if (c7Event) dc.c7Armed = true; else if (demand <= 0) dc.c7Armed = false;'],
  ['the reset does nothing (armed for ever)',
   'if (dc.c7Reset) { dc.c7Armed = false; dc.c7Reset = false; }', ''],
  ['the reset beats an arming signal that still stands',
   'if (c7Event) dc.c7Armed = true;', 'if (c7Event && !dc.was) dc.c7Armed = true; dc.was = c7Event;'],
  ['the reset sticks (the plant can never arm again)',
   'dc.c7Armed = false; dc.c7Reset = false; }', 'dc.c7Armed = false; }'],
  ['a turbine trip leaves C-7 armed',
   'demand = clip((tavg - DUMP.tavg_noload_c) / DUMP.tt_full_c, 0, 1);\n        dc.c7Armed = false;',
   'demand = clip((tavg - DUMP.tavg_noload_c) / DUMP.tt_full_c, 0, 1);'],
  ['CLOSE leaves C-7 armed',
   "dc.c7Armed = false;                                  /* mode 'off'", "/* mode 'off'"],
  ['C-7 never arms (a 50 % rejection gets no dump)',
   'if (c7Event) dc.c7Armed = true;',
   'if (false) dc.c7Armed = true;'],
  ['the 5 degF deadband is deleted',
   'var over = (tavg - tr) - DUMP.deadband_c;',
   'var over = (tavg - tr);'],
  /* the >-vs->= distinction sits below the detector's own discretisation (the reference
   * updates before the comparison, so the exact peak is never seen) -- the FIREABLE defect
   * in this class is the threshold drifting, which is what the mutation now injects. */
  ['the step threshold drifts 10 -> 8 % (ordinary dispatch steps arm the dumps)',
   'c7_step_frac: 0.10,',
   'c7_step_frac: 0.08,'],
  ['the rate unit\'s lag collapses to 30 s (a clean step reads as a 20 %/min ramp)',
   'rate_tau_s: 120',
   'rate_tau_s: 30'],
  /* #647: the ruling is that the band is DERIVED. A typed copy is the failure mode it was
   * ruled against — it is how the constant went out of step with the program in the first
   * place — so the injection puts the old literal back. */
  ['the turbine-trip band is TYPED again (the WAT plant\'s 27.7 degF span as a gain)',
   'DUMP.tt_full_c = DUMP.tavg_full_c - DUMP.tavg_noload_c;',
   'DUMP.tt_full_c = 27.7 / 1.8;'],
  ['the turbine-trip controller references Tref instead of the no-load Tavg',
   'demand = clip((tavg - DUMP.tavg_noload_c) / DUMP.tt_full_c, 0, 1);',
   'demand = clip((tavg - tref(load)) / DUMP.tt_full_c, 0, 1);'],
  ['C-9 is ignored (the dumps actuate into an unavailable condenser)',
   'var open = armed && c9 && !p12;',
   'var open = armed && !p12;'],
  /* the 2026-09-28 automatic ramp: the limiter deleted (a lowered target lands at once, the
   * pre-ruling plant), the upward exemption deleted, and the selection edge deleted */
  ['the cooldown limiter is deleted (a lowered target lands on the next step)',
   'if (dc.mode !== \'pressure\' || !(tgt < dc.pressure_setpoint_mpa)) {',
   'if (true) {'],
  ['upward moves creep too (the working setpoint rate-limited in both directions)',
   '!(tgt < dc.pressure_setpoint_mpa)) {\n      dc.pressure_setpoint_mpa = tgt;',
   '!(tgt < dc.pressure_setpoint_mpa)) {\n      dc.pressure_setpoint_mpa = Math.min(tgt, dc.pressure_setpoint_mpa + 0.001);'],
  ['the pressure-mode selection edge is deleted (select under a low target = the whole step)',
   'tgt < RAMP.anchor_mpa && drivers.steam_pressure_mpa > tgt) {',
   'false) {'],
  ['the anchor exemption is deleted (the post-trip AUTO press walks a few psi for minutes)',
   'tgt < RAMP.anchor_mpa && drivers.steam_pressure_mpa > tgt) {',
   'drivers.steam_pressure_mpa > tgt) {'],
  /* the 2026-09-28 review: the rule this replaced, put back — a 14 degF lowered target lands */
  ['the 15 degF entry gap is back (a small lowered target lands in one step)',
   'tgt < RAMP.anchor_mpa && drivers.steam_pressure_mpa > tgt) {',
   '(RD.water.T_sat(drivers.steam_pressure_mpa) - RD.water.T_sat(tgt)) * 1.8 > 15) {'],
  ['a lower target typed after AUTO walks from the anchor (the owner\'s 2026-12-15 playthrough)',
   'drivers.steam_pressure_mpa > tgt && drivers.steam_pressure_mpa < dc.pressure_setpoint_mpa - RAMP.stale_gap_mpa) {',
   'false) {'],
  ['the entry under a wound-down integral keeps it (the dumps wait for the PI to unwind)',
   'if (dc.pErrInt < 0) dc.pErrInt = 0;', ''],
  ['arming is ignored (controller output goes straight to the valves)',
   'var open = armed && c9 && !p12;',
   'var open = c9 && !p12;'],
  /* P-12 (#893) */
  ['P-12 never blocks (the plant before #893: a failed Tavg gauge cools it to 271 degF)',
   'var open = armed && c9 && !p12;', 'var open = armed && c9;'],
  ['P-12 reads the gauge whose failure it exists for',
   'dc.lowTavg = drivers.loop_tavg_c <', 'dc.lowTavg = drivers.tavg_c <'],
  ['P-12 blocks the operator\'s own cooldown',
   "(dc.mode === 'pressure' && RD.water.T_sat(tgt) >= P12.tavg_c + P12.reset_c)", "dc.mode === 'pressure'"],
  ['P-12 does not cover pressure mode at the no-load target (a steam gauge failed high)',
   "(dc.mode === 'pressure' && RD.water.T_sat(tgt) >= P12.tavg_c + P12.reset_c)", 'false'],
  ['P-12 flickers against a target between its block and its release (990 psia)',
   'T_sat(tgt) >= P12.tavg_c + P12.reset_c', 'T_sat(tgt) >= P12.tavg_c'],
  ['P-12 releases where it blocks (1,267 strokes an hour)',
   'reset_c: 2 / 1.8', 'reset_c: 0'],
  /* THE VALVE STROKE (#945) */
  ['the valve lands on its command in one step (the plant before #945)',
   'dc.valvePos = pos;', 'pos = cmd; dc.valvePos = pos;'],
  ['trip-open is deleted (a turbine trip waits on the 10 s positioner)',
   "var fastTo = dc.mode !== 'tavg' ? 0", "var fastTo = true ? 0"],
  ['trip-open works in pressure and manual mode too (the source: Tavg mode only)',
   "var fastTo = dc.mode !== 'tavg' ? 0", "var fastTo = false ? 0"],
  ['losing C-9 lets the positioner close the valve slowly (no spring)',
   'else if (!open) pos = 0;', 'else if (!open) pos = Math.max(0, pos - dt / STROKE.modulate_s);'],
  /* THE POSITIONER'S LAG (#960) */
  ['the positioner is a pure slew again (the plant before #960: the valve chatters on Tavg noise)',
   "var lagStep = STROKE.positioner_tau_s > 0", "var lagStep = false"],
  ['trip-open is lagged too (the source bypasses the positioner)',
   'pos = pos < fastTo ? Math.min(fastTo, cmd, pos + dt / STROKE.trip_open_s)',
   'pos = pos < fastTo ? Math.min(fastTo, cmd, pos + Math.min(dt / STROKE.trip_open_s, lagStep))'],
  ['the lag\'s tail never lands (a held demand reads 49.99 %)',
   'if (Math.abs(cmd - pos) < 1e-6) pos = cmd;', ''],
  ['a pre-#945 save does not land on its command (the restored plant jumps)',
   'if (pos === undefined || pos === null || !isFinite(pos)) pos = cmd;',
   'if (pos === undefined || pos === null || !isFinite(pos)) pos = 0;']
];

console.log('\ninjection self-test (' + MUTATIONS.length + ' mutations):');
var blind = 0;
MUT.select(MUTATIONS).forEach(function (m) {
  var mutated = DCSRC.replace(m[1], m[2]);
  if (mutated === DCSRC) {
    console.log('  ANCHOR MISS ' + m[0]);
    blind++;
    return;
  }
  var rec2 = [];
  try { runSuite(loadAll(mutated), rec2, true); } catch (e) { /* a crash counts as caught */ }
  var f2 = rec2.length ? rec2.filter(function (r) { return !r.ok; }).length : 1;
  if (f2 === 0) { console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); blind++; }
  else console.log('  caught    ' + m[0].padEnd(72) + f2 + ' checks red');
});
loadAll();

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUTATIONS.length - blind) + '/' + MUTATIONS.length +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_dumpctl: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(fail > 0 || blind > 0 ? 1 : 0);
