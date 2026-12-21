/* run_pwr2_protection.js — Layer 5 gate: the reactor protection system. (#479)
 *
 * THE CLAIM THIS LAYER MAKES: every setpoint is a row of Ginna UFSAR ch15 Table 15.0-6, retyped
 * here rather than imported, and every delay is that row's own analysis delay. Nothing is chosen.
 *
 * WHAT THIS GATE MUST BE MOST CAREFUL ABOUT is the opposite of the other Layer 5 gates. Those
 * check that a system DOES something. A protection system's characteristic failure is doing
 * something it should not — tripping a healthy plant — and its other characteristic failure is
 * being wired in and never firing. **Both directions are checked for every function**, because a
 * trip asserted only in the direction that trips is a trip nobody has seen hold its fire.
 *
 * ⚠ AND THE DELAY IS WHERE THIS KIND OF MODEL ACTUALLY BREAKS. The existing engine's #433/#403
 * is the worked case: a no-dt harness made a `held_within_s` latch PERMANENT (age `0 <= 60` for
 * ever), so THREE GREEN PROBES certified a steam-line isolation that never fired. Every delay
 * check here is therefore driven with a real dt and checks BOTH that the delay elapses and that
 * an interrupted assertion RESTARTS it.
 *
 * Run: node test/run_pwr2_protection.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var E = path.join(__dirname, '..', 'engines', 'pwr2');
var LIB = path.join(E, 'pwr2_protection.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');

/* pwr2_protection.js reads NOTHING else in the engine — it takes plain readings and compares them
 * to sourced numbers. That independence is deliberate: a protection system that needed the plant
 * object could not be reasoned about without it. */
function loadFrom(src) {
  var root = { RD: { pwr2: {} } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.protection;';
  return new Function('RD_ROOT', body)(root);
}

/* THE SOURCE, RETYPED INDEPENDENTLY of the engine's copy — the house discipline. Importing the
 * constants and comparing them to themselves is vacuous.
 *
 * Ginna UFSAR ch15 (ML20339A101) Table 15.0-6, "Summary of RPS and ESFAS Functions Actuated":
 *   "High-Pressurizer Pressure Reactor Trip           2425 psia   2.0"
 *   "Low-Pressurizer Pressure Reactor Trip            1775 psia   2.0"   (Table 15.0-7)
 *   "Power-Range High Neutron Flux Reactor Trip (Low Setting)   35%   0.5"
 *   "15.4.2 ... Power-Range High Neutron Flux Reactor Trip (High Setting)  115%   0.5"
 *   (the 15.4.5 rod-ejection row's "118% (high setting)" is a deliberately conservative bound
 *    for that one analysis -- §15.4.5 H: "118% is used which is conservative compared to the
 *    115% setpoint required by the rod withdrawal at power analysis"; TS Bases B 3.4.4,
 *    ML20339A221: "The value for the accident analysis setpoint of the nuclear overpower (high
 *    flux) trip is 115%". #808, 2026-09-27.)
 *   "Low RCL Flow Reactor Trip                        87%    1.0"
 *   "Low-Pressurizer Pressure Safety Injection        1715.0 psia"
 *   "Low Steam Pressure Safety Injection (SI) Setpoint   327.7 psia (lead/lag=12/2)   2.0"
 *   "High-High Steam Flow Setpoint                    155% of nominal   2.0"
 *   "Low-Low Steam Generator Water Level Reactor Trip   0% NRS   2.0"       (15.2.6 LONF)
 *   "Low-Low Steam Generator Water Level AFW Pump Start 0% NRS   60.0"      (at-full-flow)
 *
 * Ginna UFSAR ch10 (ML20339A040) §10.5.3.1.3 — the INSTALLED lo-lo setpoint the engine carries
 * (the 0% NRS above is the analysis limit; the engine's SGLL block records the choice):
 *   "...will start if one steam generator level decreases to a low-low level of 17%"
 * Ginna TS Bases B 3.3.1 Function 13 (ML20339A221) — one bistable, two consumers:
 *   "This Function also performs the Engineered Safety Feature Actuation System (ESFAS)
 *    function of starting the AFW pumps on low low SG level."
 *
 * THE FEED-TRAIN FUNCTIONS (2026-08-21):
 * Ginna UFSAR ch10: "If both main feedwater pumps fail, the turbine will be tripped and the
 *   motor-driven auxiliary feedwater pumps (MDAFW) will start automatically."
 * Table 15.0-6: "High-High Steam Generator Water Level Feedwater Regulator Valve Closure
 *   100% NRS 22.0" (analysis); WTSM 3.2 (ML11223A213): "a high-high steam generator level
 *   turbine trip to protect the turbine against excessive moisture carryover". The INSTALLED
 *   0.90 is [adopted] from the current engine's P-14 value.
 */
/* #933 (owner, 2026-12-10): the plant departs from the source here, declared. */
var HI_PZR_DECLARED = 2350;
var DOC = {
  hi_pzr_psia: 2425, lo_pzr_psia: 1775,
  flux_lo: 0.35, flux_hi: 1.15,
  lo_flow: 0.87,
  si_pzr_psia: 1715.0, si_steam_psia: 327.7,
  steam_flow: 1.55,
  lolo_frac: 0.17, d_lolo: 2.0, hihi_frac: 0.90, d_hihi: 2.0,
  hi_pzr_level: 0.87, p7_frac: 0.08,   /* RETYPED from Ginna TS Bases B 3.3.1 (ML20339A221):
                                        * "generate a reactor trip above approximately 8% RTP
                                        * (P-7 setpoint)" -- the anchor plant, #753 */
  lead_s: 12.0, lag_s: 2.0,
  d_press: 2.0, d_flux: 0.5, d_flow: 1.0,
  psia_per_mpa: 145.0377,
  p10_frac: 0.08,
  /* RETYPED from WTSM 12.2 §12.2.3.3 (ML11223A301), the intermediate-range trip (#601):
   *   "This trip, Figure 12.2-3, occurs when the current output from at least one of the two
   *    intermediate range channels indicates greater than the equivalent of 25% power. The
   *    intermediate range trip ... can be manually blocked if at least two of the four power
   *    range channels exceed 10% of full power (P-10). If at least three of four (3/4) power
   *    range channels fall below the P-10 setpoint value, the trip function is automatically
   *    reinstated."
   * NOT the rod stop's 20 % (WTSM 8.1 §8.1.7.3) — same channel, two setpoints, and the retired
   * plant conflated them. Ginna publishes no number for this Function ("a pre-selected,
   * manually adjustable setpoint", UFSAR ch15 §B), so the generic figure is the sourced one. */
  ir_trip_frac: 0.25
};
var DT = 0.02;

/* A HEALTHY PLANT AT RATED, in the readings this layer takes. Every "does not trip" check is
 * driven from this, and every "does trip" check perturbs exactly one of them. */
/* THE INTERMEDIATE RANGE TRACKS THE SAME FLUX (#844): the IR trip and stop read `ir_amps`, so a
 * healthy fixture carries it — the power fraction through NIS.K_IR, clipped at the channel's
 * 2.5e-3 A over-range top as the instrument clips it. `withReading('power_frac', x)` moves BOTH
 * (a healthy plant's two ranges agree); a check that wants them apart says so. */
var K_IR_FIX = 8.333e-3, IR_TOP_FIX = 2.5e-3;
function irOf(frac) { return Math.min(Math.max(frac, 0) * K_IR_FIX, IR_TOP_FIX); }
function healthy() {
  return { pressure_mpa: 15.41, power_frac: 1.0, flow_frac: 1.0, ir_amps: irOf(1.0),
           steam_pressure_mpa: 5.688, steam_flow_frac: 1.0, pzr_level_frac: 0.615,
           /* the plant's own settled narrow-range SG level (measured 2026-08-20: true 65.0 %,
            * indicated 64.7 % at the 900 s operating point) */
           sg_level_frac: 0.65 };
}
/* ⚠ A PLANT AT POWER HAS THE LOW FLUX TRIP BLOCKED, and a fixture must SAY SO rather than
 * inherit it. The Power Range Neutron Flux-LOW setting is 35 % RTP — a plant at 100 % is
 * permanently past it, and a real plant blocks it during the startup once P-10 permits. So
 * every at-power fixture here creates protection with the block REQUESTED. The first version of
 * this gate used the default (not requested) and twelve checks went red on a correct model,
 * which is #460's lesson exactly: the probe was inheriting a lineup instead of stating one. */

function runSuite(P, rec, quiet) {
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(58) +
      'got ' + got.toFixed(4) + ' want ' + want.toFixed(4) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }

  /* ride(pr, readings, secs) — hold a set of readings for a real duration at the house dt. */
  function ride(pr, readings, secs) {
    var r = null, n = Math.max(1, Math.round(secs / DT));
    for (var i = 0; i < n; i++) r = P.stepProtection(pr, DT, readings);
    return r;
  }
  function fn(r, id) {
    for (var i = 0; i < r.functions.length; i++) if (r.functions[i].id === id) return r.functions[i];
    return null;
  }
  function withReading(k, v) { var s = healthy(); s[k] = v; if (k === 'power_frac') s.ir_amps = irOf(v); return s; }
  /* PROTECTION LINED UP AS A PLANT AT POWER IS: BOTH STARTUP-NET BLOCKS REQUESTED (#601).
   * It was `blockLowFlux` alone, which was a complete lineup only while one trip was blockable.
   * Adding the 25 % intermediate-range trip reddened 33 checks here in one go, every one of them
   * a fixture riding at rated power on half a lineup — #460's trap exactly ("every probe that
   * broke was inheriting a lineup instead of stating it"), and the reason this helper exists.
   * The plant is right and the fixtures were wrong: a plant that reached 100 % with the IR trip
   * unblocked would have scrammed at 25 % on the way up, so an at-power lineup carrying only one
   * block is a state no operator can produce. */
  function atPower() { return P.createProtection({ blockLowFlux: true, blockIrHigh: true }); }

  /* ---- CONSTRUCTION, WRITTEN FIRST (D1 §31) ----------------------------------------------- */
  head('CONSTRUCTION  [a caller argument that never arrives is invisible to a physics check]');
  ckT('a fresh protection system is UNTRIPPED and carries no cause',
      P.createProtection({}).reactor_trip === false && P.createProtection({}).si === false &&
      P.createProtection({}).trip_cause === null,
      'a default of tripped would make every probe that omits this report a scrammed plant');
  ckT('the low-flux block reaches the plant, and defaults to UNBLOCKED',
      P.createProtection({ blockLowFlux: true }).blockLowFlux === true &&
      P.createProtection({}).blockLowFlux === false,
      'unblocked is the conservative default — a blocked-by-default trip is one nobody remembers ' +
      'is disabled');
  ckT('the intermediate-range block is its OWN request, and also defaults to UNBLOCKED',
      P.createProtection({ blockIrHigh: true }).blockIrHigh === true &&
      P.createProtection({}).blockIrHigh === false &&
      P.createProtection({ blockLowFlux: true }).blockIrHigh === false &&
      P.createProtection({ blockIrHigh: true }).blockLowFlux === false,
      'TWO LEVERS, NOT ONE (#601). The WTSM 12.2 P-10 list is two operator actions — "1. Allows ' +
      'the operator to manually block the intermediate range high flux trip and the C-1 rod ' +
      'stop, 2. Allows the operator to manually block the low setpoint power range high flux ' +
      'trip". A single shared boolean is how the C-1 rod stop came to ride the wrong one.');

  /* ---- THE SETPOINTS ARE THE DOCUMENT'S ---------------------------------------------------- */
  head('SETPOINTS  [retyped from Ginna UFSAR ch15 Table 15.0-6, not imported]');
  ck('high pressurizer pressure, at the DECLARED 2350 (#933; the source\'s is ' + DOC.hi_pzr_psia + ')',
     P.RPS.hi_pzr_press_psia, HI_PZR_DECLARED, 0, 'psia');
  ck('low pressurizer pressure', P.RPS.lo_pzr_press_psia, DOC.lo_pzr_psia, 0, 'psia');
  ck('power-range high flux, low setting', P.RPS.hi_flux_lo_frac, DOC.flux_lo, 1e-12, 'frac');
  ck('power-range high flux, high setting', P.RPS.hi_flux_hi_frac, DOC.flux_hi, 1e-12, 'frac');
  ck('intermediate-range high flux trip', P.IR_TRIP.frac, DOC.ir_trip_frac, 1e-12, 'frac');
  ck('low reactor coolant loop flow', P.RPS.lo_flow_frac, DOC.lo_flow, 1e-12, 'frac');
  ck('safety injection on low pressurizer pressure', P.ESFAS.si_lo_pzr_press_psia,
     DOC.si_pzr_psia, 0, 'psia');
  ck('safety injection on low steam pressure', P.ESFAS.si_lo_steam_press_psia,
     DOC.si_steam_psia, 0, 'psia');
  ck('high-high steam flow', P.ESFAS.hi_hi_steam_flow_frac, DOC.steam_flow, 1e-12, 'frac');
  ck('low-low SG water level is the INSTALLED 17 %, not the 0 % analysis limit',
     P.SGLL.lolo_frac, DOC.lolo_frac, 1e-12, 'frac');
  ck('...with the table\'s 2.0 s trip delay', P.DELAY.sg_lolo_level, DOC.d_lolo, 0, 's');
  ck('high-high SG water level is the adopted P-14 90 %', P.SGLL.hi_hi_frac, DOC.hihi_frac,
     1e-12, 'frac');
  ck('the lead/lag is the table\'s 12/2', P.LEADLAG.lead_s / P.LEADLAG.lag_s,
     DOC.lead_s / DOC.lag_s, 1e-12, '(ratio)');
  /* THE CONVERSION HAPPENS ONCE AND MUST BE RIGHT. A psia setpoint compared against an MPa
   * reading is the unit trap this engine has already paid for elsewhere. */
  ck('the high-pressure setpoint converts to MPa correctly',
     P.functions().filter(function (f) { return f.id === 'hi_pzr_press'; })[0].sp,
     HI_PZR_DECLARED / DOC.psia_per_mpa, 1e-9, 'MPa');
  ckT('...and it lands ABOVE the plant\'s 15.41 MPa operating pressure, or it would trip at rated',
      HI_PZR_DECLARED / DOC.psia_per_mpa > 15.41,
      (HI_PZR_DECLARED / DOC.psia_per_mpa).toFixed(3) + ' MPa against 15.41 operating');

  /* ---- THE HEALTHY PLANT DOES NOT TRIP — the direction that matters most ------------------- */
  head('A HEALTHY PLANT DOES NOT TRIP  [the failure a protection model makes first]');
  var prH = atPower();
  var rH = ride(prH, healthy(), 60);
  ckT('no function asserts at rated conditions, held for a full minute',
      rH.functions.every(function (f) { return f.asserted === false; }),
      rH.functions.filter(function (f) { return f.asserted; }).map(function (f) {
        return f.id; }).join(',') || 'none of ' + rH.functions.length);
  ckT('...so nothing latches', rH.reactor_trip === false && rH.si === false, '');
  /* ⚠ THE LOW FLUX SETTING IS LEGITIMATELY PAST ITS SETPOINT AT RATED, and saying so is more
   * honest than a blanket "everything has margin". Its setpoint is 35 % RTP; a plant at 100 % is
   * permanently past it and is protected by the HIGH setting instead — which is what the Bases
   * says in as many words: *"Above the P-10 setpoint, positive reactivity additions are mitigated
   * by the Power Range Neutron Flux-High trip Function."* */
  ckT('every function EXCEPT the two blocked STARTUP trips has positive margin',
      rH.functions.every(function (f) {
        return !f.available || f.id === 'hi_flux_lo' || f.id === 'ir_high_flux' || f.margin > 0; }),
      'margins: ' + rH.functions.map(function (f) {
        return f.id + ' ' + (f.margin === undefined ? 'n/a' : f.margin.toFixed(2)); }).join(', '));
  ckT('...and BOTH startup trips are past their setpoints, blocked rather than ignored',
      fn(rH, 'hi_flux_lo').margin < 0 && rH.low_flux_blocked === true &&
      fn(rH, 'hi_flux_lo').asserted === false &&
      fn(rH, 'ir_high_flux').margin < 0 && rH.ir_high_blocked === true &&
      fn(rH, 'ir_high_flux').asserted === false,
      'margins ' + fn(rH, 'hi_flux_lo').margin.toFixed(2) + ' / ' +
      fn(rH, 'ir_high_flux').margin.toFixed(2) + ' — a model that simply never asserted them ' +
      'would look identical here and be wrong the moment power fell below P-10. The IR row ' +
      'is the one #601 added: at rated it sits 75 points past its 25 % setpoint, held off by ' +
      'the operator request and nothing else.');

  /* ---- EVERY FUNCTION TRIPS, ONE AT A TIME ------------------------------------------------- */
  head('EVERY FUNCTION TRIPS  [and only the one perturbed — a trip nobody has seen fire is not one]');
  var CASES = [
    ['hi_pzr_press',      'pressure_mpa',       HI_PZR_DECLARED / DOC.psia_per_mpa + 0.5, 'rps'],
    ['lo_pzr_press',      'pressure_mpa',       DOC.lo_pzr_psia / DOC.psia_per_mpa - 0.5, 'rps'],
    ['hi_flux_hi',        'power_frac',         DOC.flux_hi + 0.05,                       'rps'],
    ['lo_flow',           'flow_frac',          DOC.lo_flow - 0.05,                       'rps'],
    ['si_lo_pzr_press',   'pressure_mpa',       DOC.si_pzr_psia / DOC.psia_per_mpa - 0.5, 'esfas'],
    ['hi_hi_steam_flow',  'steam_flow_frac',    DOC.steam_flow + 0.05,                    'msli'],
    ['hi_pzr_level',      'pzr_level_frac',     DOC.hi_pzr_level + 0.05,                  'rps'],
    ['sg_lolo_level',     'sg_level_frac',      DOC.lolo_frac - 0.05,                     'rps']
  ];
  CASES.forEach(function (c) {
    var pr = atPower();
    var r = ride(pr, withReading(c[1], c[2]), 10);
    var f = fn(r, c[0]);
    ckT(c[0] + ' trips when its own reading crosses', f && f.tripping === true,
        f ? (f.value.toFixed(3) + ' against ' + f.setpoint.toFixed(3) + ' ' + f.unit +
             ', held ' + f.held_s.toFixed(1) + ' s') : 'FUNCTION MISSING');
    /* 'msli' (2026-12-14): Ginna B 3.3.2 Fn 4e — high-high steam flow ALONE latches nothing.
     * The row trips (above) and nothing starts: no SI, no reactor trip, and no isolation
     * either, because the coincidence it needs is the SI it must not start. The old 'esfas'
     * form of this row asserted the defect: SI + trip at 2.1 s on one failed channel. */
    ckT('...and it latches the right system, ' + c[3],
        c[3] === 'rps' ? (r.reactor_trip === true && r.trip_cause === c[0])
      : c[3] === 'msli' ? (r.si === false && r.reactor_trip === false &&
                           r.msli_steam_flow === false && r.msli_asserted_now === true)
                        : (r.si === true && r.si_cause === c[0]),
        'trip_cause=' + r.trip_cause + ' si_cause=' + r.si_cause +
        (c[3] === 'msli' ? ' msli_steam_flow=' + r.msli_steam_flow : ''));
  });
  /* THE LOW FLUX SETTING NEEDS ITS OWN CASE, because the healthy plant sits at 100 % — ABOVE its
   * 35 % setpoint. It is a STARTUP trip, and at power it is asserted continuously and blocked. */
  var prLF = P.createProtection({});
  var rLF = ride(prLF, withReading('power_frac', 0.40), 5);
  ckT('the low flux setting asserts at 40 % power, where the high setting does not',
      fn(rLF, 'hi_flux_lo').asserted === true && fn(rLF, 'hi_flux_hi').asserted === false,
      'this is a STARTUP trip: 0.35 low against 1.15 high');
  var prB = P.createProtection({ blockLowFlux: true, blockIrHigh: true });
  var rB = ride(prB, withReading('power_frac', 0.40), 5);
  ckT('...and the block suppresses it WITHOUT touching the high setting',
      fn(rB, 'hi_flux_lo').asserted === false && rB.reactor_trip === false,
      'a block that suppressed both would disable the at-power flux trip and nothing would say so');
  var rB2 = ride(P.createProtection({ blockLowFlux: true, blockIrHigh: true }),
                 withReading('power_frac', 1.25), 5);
  ckT('...and with the block IN, the high setting still trips',
      rB2.reactor_trip === true && rB2.trip_cause === 'hi_flux_hi',
      'blocking the startup trip must not blind the plant at power');
  /* #808 (2026-09-27): the setting moved 118 -> 115 %. The CASES row above rides 1.20, which
   * trips under BOTH values, so it cannot tell them apart. 116 % is the band the move opened:
   * the RCCA-withdrawal-at-power analysis setpoint (TS Bases B 3.4.4) must catch it. */
  var r116 = ride(atPower(), withReading('power_frac', 1.16), 5);
  ckT('at 116 % the high setting TRIPS (115 % is the analysis setpoint, not the 118 % ejection bound)',
      r116.reactor_trip === true && r116.trip_cause === 'hi_flux_hi',
      'trip_cause=' + r116.trip_cause);

  /* ---- THE INTERMEDIATE-RANGE TRIP (#601) — the startup net's FIRST rung ------------------
   * It was missing entirely: this table carried one startup trip where every source has two.
   * The three claims that matter are the setpoint, the LADDER ORDER, and that the two blocks
   * are independent levers. Each is ridden, not read. */
  head('THE STARTUP NET  [two trips, two levers, taken in order — the IR one arrives first]');
  var rIRu = ride(P.createProtection({}), withReading('power_frac', 0.27), 5);
  ckT('an UNBLOCKED plant trips on the INTERMEDIATE RANGE at 27 %, before the 35 % setting',
      rIRu.reactor_trip === true && rIRu.trip_cause === 'ir_high_flux' &&
      fn(rIRu, 'hi_flux_lo').asserted === false,
      'trip_cause=' + rIRu.trip_cause + ' — 25 % is the first rung; the power-range low ' +
      'setting at 35 % is the backstop behind it');
  var rIRq = ride(P.createProtection({}), withReading('power_frac', 0.22), 5);
  ckT('...and at 22 % it is quiet — the ROD STOP is standing there instead, not the trip',
      fn(rIRq, 'ir_high_flux').asserted === false && rIRq.reactor_trip === false &&
      rIRq.rod_stop_causes.ir_high_flux === true,
      'the 20 % stop acts first and the 25 % trip is what happens if it does not hold — the ' +
      'same relationship the 103 % stop has with the 115 % trip. Conflating the two numbers ' +
      'is what the retired plant did.');
  var rIRb = ride(P.createProtection({ blockIrHigh: true }), withReading('power_frac', 0.27), 5);
  ckT('...blocking IT alone rides past 27 % with the power-range low setting STILL ARMED',
      rIRb.reactor_trip === false && fn(rIRb, 'ir_high_flux').armed === false &&
      fn(rIRb, 'hi_flux_lo').armed === true,
      'one lever moves one rung — if it moved both, the ascension would have no backstop and ' +
      'nothing here would say so');
  var rIRl = ride(P.createProtection({ blockIrHigh: true }), withReading('power_frac', 0.40), 5);
  ckT('...and that backstop then catches the ascent at 35 %',
      rIRl.reactor_trip === true && rIRl.trip_cause === 'hi_flux_lo',
      'trip_cause=' + rIRl.trip_cause + ' — miss the second block and the net still trips you');
  var rIRx = ride(P.createProtection({ blockLowFlux: true }), withReading('power_frac', 0.40), 5);
  ckT('...while blocking only the POWER RANGE one leaves the IR trip to catch it',
      rIRx.reactor_trip === true && rIRx.trip_cause === 'ir_high_flux',
      'the mirror of the check above: neither block reaches the other function');
  /* #844: THE IR TRIP READS THE INTERMEDIATE RANGE. With the power range STUCK at a shutdown
   * reading and the IR climbing, the IR trip (and its rod stop) still act; with the IR failed
   * low and the power range climbing, the power-range low setting is the backstop. One stuck
   * channel used to remove every flux trip together (audit #832 F3). */
  var dStuck = Object.assign(healthy(), { power_frac: 0.0, ir_amps: irOf(0.27) });
  var rStuck = ride(P.createProtection({}), dStuck, 5);
  ckT('power range STUCK at 0 %, intermediate range at 27 % current equivalent: the IR trip still trips (#844)',
      rStuck.reactor_trip === true && rStuck.trip_cause === 'ir_high_flux' &&
      fn(rStuck, 'ir_high_flux').unit === 'A', 'trip_cause=' + rStuck.trip_cause);
  var rStuckQ = ride(P.createProtection({}), Object.assign(healthy(), { power_frac: 0.0, ir_amps: irOf(0.22) }), 1);
  ckT('...and at 22 % on the IR alone the IR rod stop stands (#844)',
      rStuckQ.reactor_trip === false && rStuckQ.rod_stop_causes.ir_high_flux === true, '');
  var rIrDead = ride(P.createProtection({}), Object.assign(healthy(), { power_frac: 0.40, ir_amps: 1e-11 }), 5);
  ckT('...while an IR failed low leaves the power-range low setting to catch a 40 % ascent (#844)',
      rIrDead.reactor_trip === true && rIrDead.trip_cause === 'hi_flux_lo', 'trip_cause=' + rIrDead.trip_cause);
  ck('the IR trip setpoint is 25 % current equivalent through K_IR, 2.083e-3 A (#844)',
     fn(rStuck, 'ir_high_flux').setpoint, 0.25 * K_IR_FIX, 1e-9, 'A');

  /* ---- THE AFW STARTS (2026-08-20) — one bistable, two consumers --------------------------
   * TS Bases B 3.3.1 Function 13: the lo-lo trip Function "also performs the ESFAS function of
   * starting the AFW pumps". So the SAME ride must latch the reactor trip AND both AFW starts,
   * SI must start the motor-driven pump ONLY (ch10), and reset must clear all of it. */
  head('THE AFW STARTS  [the lo-lo bistable\'s second consumer, and SI\'s MDAFW-only start]');
  var prA = atPower();
  var loloReading = withReading('sg_level_frac', DOC.lolo_frac - 0.05);
  var rA1 = ride(prA, loloReading, DOC.d_lolo - 0.5);
  ckT('below the sourced delay, lo-lo asserts but latches NOTHING — trip and starts alike',
      fn(rA1, 'sg_lolo_level').asserted === true && rA1.reactor_trip === false &&
      rA1.afas_mdafw === false && rA1.afas_tdafw === false,
      'held ' + fn(rA1, 'sg_lolo_level').held_s.toFixed(2) + ' s against ' + DOC.d_lolo + ' s');
  var rA2 = ride(prA, loloReading, 1.0);
  ckT('past the delay, ONE crossing latches the trip AND both AFW starts together',
      rA2.reactor_trip === true && rA2.trip_cause === 'sg_lolo_level' &&
      rA2.afas_mdafw === true && rA2.afas_mdafw_cause === 'sg_lolo_level' &&
      rA2.afas_tdafw === true && rA2.afas_tdafw_cause === 'sg_lolo_level',
      'one bistable, two consumers — the source\'s own wiring');
  var rA3 = ride(prA, healthy(), 30);
  ckT('the AFW starts LATCH — a recovered level does not un-start a pump demand',
      rA3.afas_mdafw === true && rA3.afas_tdafw === true, '');
  P.reset(prA);
  var rA4 = P.stepProtection(prA, DT, healthy());
  ckT('...and reset clears both AFW-start latches with the rest',
      rA4.afas_mdafw === false && rA4.afas_tdafw === false &&
      rA4.afas_mdafw_cause === null && rA4.afas_tdafw_cause === null, '');
  /* SI STARTS THE MOTOR-DRIVEN PUMPS ONLY [sourced ch10]: "Upon receipt of a safety injection
   * signal, the two motor-driven preferred auxiliary feedwater pumps will start". The TDAFW
   * start needs the lo-lo level; a mutation that cross-wires SI into it must redden HERE. */
  var prS = atPower();
  var rS = ride(prS, withReading('pressure_mpa', DOC.si_pzr_psia / DOC.psia_per_mpa - 0.5), 10);
  ckT('a safety injection starts the MDAFW (cause \'si\') and NOT the TDAFW',
      rS.si === true && rS.afas_mdafw === true && rS.afas_mdafw_cause === 'si' &&
      rS.afas_tdafw === false,
      'mdafw_cause=' + rS.afas_mdafw_cause + ' tdafw=' + rS.afas_tdafw);
  ckT('...and a healthy plant held a minute latches neither start',
      (function () { var r = ride(atPower(), healthy(), 60);
                     return r.afas_mdafw === false && r.afas_tdafw === false; })(), '');
  /* LOSS OF MAIN FEED [sourced ch10] — a STATE signal, so no delay row: the MDAFW start
   * arrives with the breaker fact. TDAFW is NOT in the source's sentence and must not start. */
  var prMF = atPower();
  var sMF = healthy(); sMF.main_feed_lost = true;
  var rMF = P.stepProtection(prMF, DT, sMF);
  ckT('both main feed pumps lost starts the MDAFW (cause \'loss_of_main_feed\'), not the TDAFW',
      rMF.afas_mdafw === true && rMF.afas_mdafw_cause === 'loss_of_main_feed' &&
      rMF.afas_tdafw === false,
      'a state signal — no analog channel, no hold time');
  /* LOSS OF OFFSITE POWER [sourced ch10: "All three preferred auxiliary feedwater pumps will
   * start on loss of offsite power"] — BOTH pumps on this plant's one-of-each lineup (#507
   * wave 4). Isolated from the main-feed path so a cross-wire cannot pass on its neighbour. */
  var prLO = atPower();
  var sLO = healthy(); sLO.loss_of_offsite = true;
  var rLO = P.stepProtection(prLO, DT, sLO);
  ckT('loss of offsite power starts BOTH AFW pumps (cause \'loss_of_offsite_power\')',
      rLO.afas_mdafw === true && rLO.afas_mdafw_cause === 'loss_of_offsite_power' &&
      rLO.afas_tdafw === true && rLO.afas_tdafw_cause === 'loss_of_offsite_power',
      'md cause=' + rLO.afas_mdafw_cause + ' td cause=' + rLO.afas_tdafw_cause);

  /* ---- P-11: THE SHUTDOWN PERMISSIVE (#507 wave 10) -------------------------------------- */
  head('P-11  [the cooldown\'s blocks: taken below it they gate; climbing above REVOKES them]');
  function shutdown() {
    return { pressure_mpa: 2.51, power_frac: 1e-8, flow_frac: 0,
             steam_pressure_mpa: 0.205, steam_flow_frac: 0, pzr_level_frac: 0.30,
             sg_level_frac: 0.65 };
  }
  var prSD = P.createProtection({ blockLoPress: true, blockSI: true });
  var rSD = ride(prSD, shutdown(), 30);
  ckT('a BLOCKED shutdown plant (350 psig, RCPs secured) latches NOTHING — no low-pressure ' +
      'trip, no SI from either pressure, no loss-of-flow trip (its sourced P-7 gate)',
      rSD.reactor_trip === false && rSD.si === false &&
      fn(rSD, 'lo_pzr_press').asserted === false &&
      fn(rSD, 'si_lo_pzr_press').asserted === false &&
      fn(rSD, 'lo_flow').asserted === false,
      'the cooldown\'s own lineup, held');
  var prSD2 = P.createProtection({});
  var rSD2 = ride(prSD2, shutdown(), 30);
  ckT('the SAME plant with the blocks NOT taken cascades — the low-pressure trip and the SI ' +
      'actuation both latch (which is why "block SI" is a cooldown procedure step)',
      rSD2.reactor_trip === true && rSD2.si === true,
      'trip ' + rSD2.trip_cause + ', si ' + rSD2.si_cause);
  var prSD3 = P.createProtection({ blockLoPress: true, blockSI: true });
  /* #848: a ONE-SECOND excursion above P-11 is not a revoke (the 2.0 s confirmation); 2.5 s is */
  var prSD4 = P.createProtection({ blockLoPress: true, blockSI: true });
  ride(prSD4, shutdown(), 5);
  P.stepProtection(prSD4, DT, Object.assign(shutdown(), { pressure_mpa: 13.65 }));   /* one sample */
  ride(prSD4, Object.assign(shutdown(), { pressure_mpa: 13.55 }), 1);
  ride(prSD4, Object.assign(shutdown(), { pressure_mpa: 13.65 }), 1.0);              /* a 1.0 s excursion */
  var rSD4 = ride(prSD4, Object.assign(shutdown(), { pressure_mpa: 13.55 }), 1);
  ckT('ONE noisy sample, or a 1.0 s excursion, above P-11 does NOT take the SI block away (#848, the #752 confirmation)',
      prSD4.blockSI === true && rSD4.si_blocked === true, 'blockSI ' + prSD4.blockSI);
  var prSD5 = atPower(); prSD5.blockLoPress = true;
  var bq = Object.assign(healthy(), { pressure_mpa: 13.0, power_frac: 0.07 });
  ride(prSD5, bq, 2);
  P.stepProtection(prSD5, DT, Object.assign({}, bq, { power_frac: 0.085 }));        /* one sample over P-7 */
  ride(prSD5, bq, 0.5);
  for (var k5 = 0; k5 < 3; k5++) {                                                  /* 3 x 0.9 s, broken */
    ride(prSD5, Object.assign({}, bq, { power_frac: 0.085 }), 0.9);
    ride(prSD5, bq, 0.5);
  }
  ckT('...nor does one sample, or three broken 0.9 s excursions, over P-7 take the low-pressure block away (#848: continuous)',
      prSD5.blockLoPress === true, 'blockLoPress ' + prSD5.blockLoPress);
  var rSD3 = ride(prSD3, Object.assign(shutdown(), { pressure_mpa: 14.0 }), 2.5);
  ckT('climbing above P-11 REVOKES both requests themselves (auto-reinstate — the stale ' +
      'request that re-arms on the next cooldown is the #295 defeatable-trip shape)',
      prSD3.blockLoPress === false && prSD3.blockSI === false &&
      rSD3.p11_permit === false, '');
  /* THE LOW-PRESSURE BLOCK'S SECOND PERMISSIVE (#842) [Ginna TS Bases B 3.3.1: enabled on
   * increasing power by P-7]. 13.0 MPa is inside P-11; power is the only thing that differs. */
  var prBP = atPower(); prBP.blockLoPress = true; prBP.blockSI = true;
  var rBP = ride(prBP, Object.assign(healthy(), { pressure_mpa: 13.0, power_frac: 0.09 }), 2.5);
  var prBQ = atPower(); prBQ.blockLoPress = true;
  var rBQ = ride(prBQ, Object.assign(healthy(), { pressure_mpa: 13.0, power_frac: 0.07 }), 2.5);
  ckT('the low-pressure trip block is REVOKED above P-7 and kept below it; the SI block is P-11 alone (#842)',
      prBP.blockLoPress === false && rBP.lo_press_permit === false && prBP.blockSI === true &&
      prBQ.blockLoPress === true && rBQ.lo_press_permit === true,
      'at 13.0 MPa: 9 % blocked=' + prBP.blockLoPress + ', 7 % blocked=' + prBQ.blockLoPress);
  var prLF = atPower();
  var rLF = ride(prLF, withReading('flow_frac', 0.5), 10);
  ckT('...and lo_flow still trips AT POWER (the P-7 gate blocks it only below 10 %)',
      fn(rLF, 'lo_flow').asserted === true && rLF.reactor_trip === true, '');

  /* ---- HIGH-HIGH LEVEL -> FEEDWATER ISOLATION (kind \'fwi\' — its own latch) ------------- */
  head('THE HIGH-HIGH  [P-14 class: not a reactor trip, not SI — the fwi latch]');
  var prHH = atPower();
  var rHH1 = ride(prHH, withReading('sg_level_frac', DOC.hihi_frac + 0.05), DOC.d_hihi - 0.5);
  ckT('below the delay hi-hi asserts but latches nothing',
      fn(rHH1, 'hi_hi_sg_level').asserted === true && rHH1.fwi === false, '');
  var rHH2 = ride(prHH, withReading('sg_level_frac', DOC.hihi_frac + 0.05), 1.0);
  ckT('past the delay the fwi latch stands with its cause — and NEITHER trip system fired',
      rHH2.fwi === true && rHH2.fwi_cause === 'hi_hi_sg_level' &&
      rHH2.reactor_trip === false && rHH2.si === false,
      'a hi-hi is an actuation, not a scram; the turbine trip is the CALLER\'s half');
  /* THE TURBINE-TRIP HALF (#562, 2026-08-27) [sourced] — WTSM 3.2 (ML11223A213): "a high-high
   * steam generator level turbine trip to protect the turbine against excessive moisture
   * carryover". This module's own header has called the function "P-14 class: feedwater
   * regulator closure + TURBINE TRIP" since it was written and reported only the regulator
   * half — the trip had no field on the report and no consumer in the engine, so a generator
   * filling into its steam lines left the machine on the line. It matters now because #562
   * gave the vessel a wet wall for it to protect against: measured full-stack, this trip
   * fires at t+105 s of a steam-generator overfeed, on a running turbine at 100 MWe. */
  ckT('...and the SAME latch carries the sourced TURBINE TRIP — one bistable, two consumers, ' +
      'so the halves cannot drift apart',
      rHH2.turbine_trip_hi_level === true && rHH1.turbine_trip_hi_level === false,
      'WTSM 3.2: "to protect the turbine against excessive moisture carryover"; it must not ' +
      'lead the fwi latch either — rHH1 is inside the delay');
  var rHH3 = ride(prHH, healthy(), 10);
  /* BOTH consumers must ride the LATCH, not the live signal. Asserting the turbine trip only
   * while the level is still high cannot tell the two apart — the live signal and the latch
   * agree there — and a `!!pr.fwi_live` mutation came back BLIND until this line named the
   * recovery. It is also the behaviour that matters: a machine that re-latched itself the
   * moment level dipped back would put the turbine on the line with water in the steam lines.
   *
   * A first draft also asserted `rHH3.fwi_live === false` — and `fwi_live` is INTERNAL state
   * (`pr.fwi_live`), not a report field, so it read `undefined`. It failed loudly rather than
   * vacuously, which is luck: `undefined === false` is false. The published surface is what a
   * check may read, and the live-vs-latch claim needs no extra field — rHH3 rides a HEALTHY
   * reading, so a trip wired to the live signal is already false here. */
  ckT('the fwi LATCHES through recovery — and so does the turbine trip — and reset clears both',
      rHH3.fwi === true && rHH3.turbine_trip_hi_level === true &&
      (function () { P.reset(prHH);
                     var rR = P.stepProtection(prHH, DT, healthy());
                     return rR.fwi === false && rR.turbine_trip_hi_level === false; })(), '');

  /* ---- THE HIGH-LEVEL TRIP AND P-7 (stage 2b, 2026-08-19; re-sourced #753, 2026-09-14) -----
   * An AT-POWER trip. WTSM 10.3.4.3 gives the generic function's SHAPE ("only active if either
   * reactor power or turbine power is 10% or greater"); the SETPOINT is the anchor plant's, and
   * Ginna TS Bases B 3.3.1 (ML20339A221) puts P-7 at approximately 8% RTP -- the same crossing
   * as P-10, which is what the equality check below pins. Ginna's 87 % level setpoint is TS
   * Bases B 3.4.9. Unlike P-10 there is no operator request in P-7 -- a plain automatic gate --
   * so the two permissives are DIFFERENT SHAPES on purpose even at one number, and the checks
   * pin both sides of the gate plus graceful absence of the reading. */
  head('THE HIGH-LEVEL TRIP  [at-power via P-7 -- a plain gate, not a revoked request]');
  ck("the setpoint is Ginna's 87 %", P.RPS.hi_pzr_level_frac, DOC.hi_pzr_level, 0, 'frac');
  ck("P-7 is the anchor plant's 8 %", P.P7.frac, DOC.p7_frac, 0, 'frac');
  /* THE RULING ITSELF, not only its number *(OWNER RULING, 2026-09-14, #753: "1. Yes, 0.08")*:
   * P-7 and P-10 are ONE CROSSING on this plant, because the anchor plant has them that way.
   * Pinning the EQUALITY and not only the literal is what makes a future edit to either one
   * red -- the pair drifted apart behind two separately-correct literals and nothing noticed. */
  ckT('P-7 and P-10 are the SAME crossing', P.P7.frac === P.P10.frac,
      'both ' + (P.P7.frac * 100).toFixed(0) + ' % -- Ginna TS Bases B 3.3.1');
  var sHiL = withReading('pzr_level_frac', 0.92);
  sHiL.power_frac = 0.05; sHiL.ir_amps = irOf(0.05);                             /* below P-7: the trip is NOT ACTIVE */
  var rP7lo = ride(P.createProtection({}), sHiL, 10);
  ckT('92 % level BELOW P-7 does not even assert -- the at-power gate is real',
      fn(rP7lo, 'hi_pzr_level').asserted === false && rP7lo.reactor_trip === false &&
      rP7lo.p7_met === false,
      "a solid-bound pressurizer at 5 % power is the LTOP/heatup regime, not this trip's");
  var sHiL2 = withReading('pzr_level_frac', 0.92);
  sHiL2.power_frac = 0.12; sHiL2.ir_amps = irOf(0.12);                            /* above P-7, below every flux setpoint */
  var rP7hi = ride(P.createProtection({}), sHiL2, 10);
  ckT('...and the SAME level at 12 % power trips, on this function and no other',
      rP7hi.reactor_trip === true && rP7hi.trip_cause === 'hi_pzr_level' && rP7hi.p7_met === true,
      'held ' + fn(rP7hi, 'hi_pzr_level').held_s.toFixed(1) + ' s past the 2.0 s [open] delay');
  /* THE PROOF THAT THE CONSTANT MOVED SOMETHING (#753). 9 % power is ABOVE the new P-7 and
   * BELOW the old one, so this check is RED on the pre-ruling engine and green on this one --
   * the band the ruling actually opened, asserted rather than described. */
  var sHiL3 = withReading('pzr_level_frac', 0.92);
  sHiL3.power_frac = 0.09; sHiL3.ir_amps = irOf(0.09);
  var rP7band = ride(P.createProtection({}), sHiL3, 10);
  ckT('...and at 9 % power too -- the 8-10 % band the ruling opened',
      rP7band.reactor_trip === true && rP7band.trip_cause === 'hi_pzr_level' &&
      rP7band.p7_met === true,
      'red at P7 = 0.10, green at 0.08');
  var sNoL = healthy();
  delete sNoL.pzr_level_frac;
  var rNoL = ride(atPower(), sNoL, 5);
  ckT('a plant with NO level reading reports the function UNAVAILABLE, not untripped-forever',
      fn(rNoL, 'hi_pzr_level').available === false && rNoL.reactor_trip === false,
      'the optional-reading convention: absence is reported, never silently healthy');
  /* ---- ARMED, and why it is not `asserted` (#556) ----------------------------------------
   * The board's vital-parameter tiles draw the protection line, and the ONLY thing that told
   * them where it was, was a static table belonging to the retired plant — which is how the
   * pressurizer tile came to paint its red edge at 100 % on a plant that scrams at 87 %. It now
   * reads these rows, so the report has to answer "would this setpoint actually catch me right
   * now" separately from "am I past it". The two differ in exactly the case that matters: on a
   * HEALTHY at-power plant the function is ARMED and NOT asserted, and a consumer keying on
   * `asserted` would erase the line whenever the plant was safe — the whole indication. */
  var rArm = ride(atPower(), healthy(), 5);
  ckT('a healthy at-power plant reports the high-level function ARMED but NOT asserted',
      fn(rArm, 'hi_pzr_level').armed === true && fn(rArm, 'hi_pzr_level').asserted === false,
      'armed answers "is this line real", asserted answers "am I past it" — a tile needs the first');
  ckT('below P-7 the SAME function reports NOT armed — there is no line to draw',
      fn(rP7lo, 'hi_pzr_level').armed === false,
      'the at-power gate, reported rather than re-derived by every consumer');
  ckT('an UNAVAILABLE channel is never armed (no reading, no line)',
      fn(rNoL, 'hi_pzr_level').armed === false, 'available false => armed false');

  /* ---- P-10, AND ITS ASYMMETRY IS THE POINT ---------------------------------------------
   * Ginna TS Bases B 3.3.1: the block is MANUAL and only PERMITTED above ~8 % RTP; the unblock
   * is AUTOMATIC below it. A symmetric model — an operator switch that simply holds — would be a
   * DEFEATABLE REACTOR TRIP, which is what this engine's predecessor shipped and had to have
   * superseded (#295 F1/F2). Both directions are checked, and so is the revocation. */
  head('P-9 REMOVED  [a turbine trip does not trip the reactor — owner, #933]');
  function withTT(power, dumps) {
    var d = healthy(); d.power_frac = power; d.ir_amps = irOf(power); d.turbine_tripped = true;
    if (dumps === false) d.steam_dumps_available = false;
    return d;
  }
  /* REMOVED (#933, owner 2026-12-10): a turbine trip does not trip the reactor at any power,
   * dumps or no dumps. The four calls are the four corners of the old two-valued permissive. */
  [[1.0, true], [1.0, false], [0.40, true], [0.40, false]].forEach(function (c) {
    var prT = atPower(), rT = ride(prT, withTT(c[0], c[1] ? undefined : false), 30);
    ckT('a turbine trip at ' + (c[0] * 100) + ' %, dumps ' + (c[1] ? 'available' : 'UNAVAILABLE') + ', does NOT trip the reactor (30 s)',
        rT.reactor_trip === false, 'cause ' + prT.trip_cause);
  });
  var prT5 = atPower();
  var d5 = withTT(1.0); d5.sg_level_frac = DOC.lolo_frac - 0.05;
  var rT5 = ride(prT5, d5, 5);
  ckT('...and the CREDITED SG lo-lo level trip still fires with the turbine tripped',
      rT5.reactor_trip === true && prT5.trip_cause === 'sg_lolo_level',
      'cause ' + prT5.trip_cause);

  /* ---- OT/OP DELTA-T: A COMPUTED SETPOINT, EVERY COEFFICIENT Table 15.0-7's ---------------
   * OT: sp = K1 + K2*(P-P') - K3*(T-T'); OP: sp = K4 (K6 = 0.00 is the table's own value).
   * The f(delta-I) penalty is SOURCED ZERO here: the lumped core's delta-I is identically 0,
   * inside the table's -14/+6 % deadband. The measured full-chain validation (dilution at
   * rods-MANUAL 100 %: OTdT terminates it at t = 2246 s after exactly the 16.4 degF Tavg rise
   * K3's slope predicts) lives in the facade smoke record, PWR2_VALIDATION.md sec 53. */
  head('OT/OP DELTA-T  [the setpoint MOVES with Tavg and pressure -- Table 15.0-7]');
  function dtDrivers(dtFrac, tavgC, pMpa) {
    var d = healthy(); d.delta_t_frac = dtFrac; d.tavg_c = tavgC;
    if (pMpa !== undefined) d.pressure_mpa = pMpa;
    return d;
  }
  var T_REF_C = 304.5;                       /* T' in the engine's own units */
  var prD = atPower();
  var rD = ride(prD, dtDrivers(1.0, T_REF_C), 5);
  var fOT = fn(rD, 'ot_delta_t'), fOP = fn(rD, 'op_delta_t');
  ckT('at the reference point the pair are available and the plant does not trip',
      fOT.available && fOP.available && rD.reactor_trip === false,
      'OT sp ' + fOT.setpoint.toFixed(3) + ', OP sp ' + fOP.setpoint.toFixed(3));
  ck('...and the OT setpoint is K1 plus the P-P-prime correction alone (T at T-prime)',
     fOT.setpoint, 1.30 + 0.00093 * (15.41 * 145.03774 - 2250), 1e-3, 'frac');
  /* K3 BITES: +10 degC of Tavg lowers the setpoint by 0.0185/degF * 18 degF = 0.333 */
  var rD2 = ride(atPower(), dtDrivers(1.0, T_REF_C + 10), 5);
  ck('+10 degC of Tavg lowers the OT setpoint by K3 x 18 degF',
     fn(rD2, 'ot_delta_t').setpoint, fOT.setpoint - 0.0185 * 18, 1e-3, 'frac');
  /* K2 BITES. The reference fixture sits at healthy()'s 15.41 MPa = 2234.9 psia (not at
   * P-prime), so the drop to 2050 psia is 184.9 psi — the first version asserted K2 x 200
   * and redded on its own arithmetic. */
  var rD3 = ride(atPower(), dtDrivers(1.0, T_REF_C, 2050 / 145.03774), 5);
  ck('dropping pressure to 2050 psia lowers the OT setpoint by K2 x the actual 184.9 psi',
     fn(rD3, 'ot_delta_t').setpoint,
     fOT.setpoint - 0.00093 * (15.41 * 145.03774 - 2050), 1e-3, 'frac');
  /* THE TRIP: a hot, high-dT plant crosses the MOVED setpoint and holds through the delay */
  var prD4 = atPower();
  var rD4 = ride(prD4, dtDrivers(1.10, T_REF_C + 12), 3);
  ckT('a hot plant at 110 % delta-T trips OVERTEMPERATURE after its sourced 2 s hold',
      rD4.reactor_trip === true && prD4.trip_cause === 'ot_delta_t',
      'cause ' + prD4.trip_cause + ' (sp ' + fn(rD4, 'ot_delta_t').setpoint.toFixed(3) + ')');
  /* OP trips at the flat K4 even with Tavg AT reference (K6 = 0) */
  var prD5 = atPower();
  var rD5 = ride(prD5, dtDrivers(1.16, T_REF_C), 3);
  ckT('116 % delta-T at reference Tavg trips OVERPOWER (the flat K4 = 1.15)',
      rD5.reactor_trip === true && prD5.trip_cause === 'op_delta_t',
      'cause ' + prD5.trip_cause);
  /* MISSING INPUT: no tavg_c -> the pair are UNAVAILABLE, never silently static */
  var dNoT = healthy(); dNoT.delta_t_frac = 1.4;
  var rD6 = ride(atPower(), dNoT, 5);
  ckT('without Tavg the pair go UNAVAILABLE -- a computed setpoint never falls back to static',
      fn(rD6, 'ot_delta_t').available === false && fn(rD6, 'op_delta_t').available === false &&
      rD6.reactor_trip === false, '1.40 delta-T unseen, correctly');

  /* ---- THE DELTA-T APPROACH SIGNAL (rod stop + runback, ch7 sec 7.2.3.2.1) --------------- */
  head('THE APPROACH SIGNAL  [3 % below a delta-T setpoint: rod stop + runback, with hysteresis]');
  /* Tavg +10 degC drops the OT setpoint to ~0.953 — BELOW the OP band (1.115+), so these
   * fixtures exercise the OT row's band alone. The first version tested at T-prime, where
   * every point within OT's band is already past OP's whole SETPOINT — the signal held on
   * the other row and the clear-check redded on its own fixture. */
  var prA = atPower();
  var rA = ride(prA, dtDrivers(0.5, T_REF_C + 10), 1);
  var spA = fn(rA, 'ot_delta_t').setpoint;
  ckT('well below the band the signal is quiet', rA.runback === false && rA.rod_stop === false,
      'OT sp ' + spA.toFixed(3));
  /* THE HOLD (#966) [derived]: the real signal is a 2-of-4 vote on independent channels
   * (WTSM 8.1 §8.1.7.3), which a single noise sample cannot carry; the single-channel
   * stand-in is a CONTINUOUS DT_APPROACH.hold_s (= DELAY.ot_delta_t, 2.0 s) in the band.
   * MEASURED without it: one protection step (0.02 s at 1x) stopped the rods and started a 5 %
   * runback nibble. */
  var HOLD = P.DT_APPROACH.hold_s;
  /* #966 critic MEDIUM-1: the checks below are written in HOLD, so a hold of 0 reddens them only
   * through a negative ride length. This one is written in protection steps, not in HOLD: a single
   * step in the band from a quiet plant must not stop rods -- the pre-#966 plant does. */
  var prS = atPower();
  ride(prS, dtDrivers(spA - 0.045, T_REF_C + 10), 1);
  var rS = P.stepProtection(prS, DT, dtDrivers(spA - 0.028, T_REF_C + 10));
  ckT('ONE protection step (' + DT + ' s) inside the band does NOT stop rods or start a runback',
      rS.rod_stop === false && rS.runback === false && fn(rS, 'ot_delta_t').approach === false,
      'rod stop ' + rS.rod_stop + ', runback ' + rS.runback);
  rA = ride(prA, dtDrivers(spA - 0.028, T_REF_C + 10), HOLD - 0.2);
  ckT('inside the band for ' + (HOLD - 0.2).toFixed(1) + ' s: NOT yet (the continuous hold is ' + HOLD + ' s)',
      rA.runback === false && rA.rod_stop === false && fn(rA, 'ot_delta_t').approach === false,
      'held ' + (prA.dt_held && prA.dt_held.ot_delta_t).toFixed(2) + ' s');
  ride(prA, dtDrivers(spA - 0.045, T_REF_C + 10), 0.1);   /* one sample out of the band */
  rA = ride(prA, dtDrivers(spA - 0.028, T_REF_C + 10), HOLD - 0.2);
  ckT('an excursion BROKEN by one sample outside the band starts the hold over -- no assert',
      rA.runback === false && rA.rod_stop === false, 'two ' + (HOLD - 0.2).toFixed(1) + ' s runs, 0.1 s apart');
  rA = ride(prA, dtDrivers(spA - 0.028, T_REF_C + 10), 0.3);
  ckT('at 2.8 % below the setpoint, held ' + HOLD + ' s, BOTH consumers assert -- and nothing trips',
      rA.runback === true && rA.rod_stop === true && rA.rod_stop_causes.delta_t === true &&
      fn(rA, 'ot_delta_t').approach === true && fn(rA, 'op_delta_t').approach === false &&
      rA.reactor_trip === false, '');
  rA = ride(prA, dtDrivers(spA - 0.032, T_REF_C + 10), 1);
  ckT('backing off to 3.2 % the signal HOLDS -- the hysteresis rides over channel noise',
      rA.runback === true, 'assert 3.0, clear 3.5: measured without it, noise flicker ' +
      'restarted the pulse timer and the 1.5/30 duty cycle degenerated to continuous ramping');
  rA = ride(prA, dtDrivers(spA - 0.045, T_REF_C + 10), 1);
  ckT('...and at 4.5 % it CLEARS', rA.runback === false, '');

  /* ---- THE TWO FLUX ROD STOPS (#572) ---------------------------------------------------------
   * WTSM 8.1 §8.1.7.3 (ML11223A252) lists FOUR manual rod withdrawal stops and this module
   * carried only the delta-T pair. #572 was filed as "the 1.5 DPM STARTUP-RATE block does not
   * exist" — and the evidence pass found no startup-rate stop in the corpus at all, so what
   * arrived is the two that are real. Sourced three ways; the anchor plant's own wording (Ginna
   * UFSAR ch7, ML20339A027) is *"one-out-of-four high nuclear flux of 103%; one-out-of-two high
   * flux at 20% current equivalent power"*. */
  head('THE FLUX ROD STOPS  [103 % power range, 20 % intermediate range — WTSM 8.1 §8.1.7.3]');
  ckT('the sourced setpoints are the constants, not literals in the logic',
      P.ROD_STOP.pr_frac === 1.03 && P.ROD_STOP.ir_frac === 0.20 &&
      P.ROD_STOP.kind === '[sourced]',
      'pr ' + P.ROD_STOP.pr_frac + ', ir ' + P.ROD_STOP.ir_frac);
  /* THE POWER RANGE STOP is not blockable — it is the overpower stop and there is no permissive
   * for it in any source. It sits BELOW the 115 % high-flux trip, which is the point: the stop
   * acts first and the trip is what happens if it does not hold. */
  var prS = atPower();
  var r103 = ride(prS, withReading('power_frac', 1.02), 1);
  ckT('at 102 % neither flux stop is standing', r103.rod_stop_causes.pr_high_flux === false &&
      r103.rod_stop === false, '');
  r103 = ride(prS, withReading('power_frac', 1.04), 1);
  ckT('at 104 % the POWER RANGE stop asserts, and the plant has NOT tripped (115 % is the trip)',
      r103.rod_stop_causes.pr_high_flux === true && r103.rod_stop === true &&
      r103.reactor_trip === false,
      'the stop acts first; the trip is what happens if it does not hold');
  ckT('...and it is NOT blockable — no source gives the overpower stop a permissive',
      ride(P.createProtection({ blockLowFlux: true, blockIrHigh: true }),
           withReading('power_frac', 1.04), 1)
        .rod_stop_causes.pr_high_flux === true, 'NEITHER P-10 block reaches it');
  /* THE INTERMEDIATE RANGE STOP RIDES THE INTERMEDIATE RANGE TRIP'S LEVER — not the power
   * range one (corrected #601). WTSM 12.2 (ML11223A301) lists P-10's functions as two separate
   * operator actions and puts the stop in the FIRST: *"1. Allows the operator to manually block
   * the intermediate range high flux trip AND THE C-1 ROD STOP, 2. Allows the operator to
   * manually block the low setpoint power range high flux trip"*.
   *
   * #572 declared "one lever, the same block hi_flux_lo rides" and pinned it with a check that
   * asserted exactly that. The check was not wrong about the code — it was wrong about the
   * plant, and it could only pass because the IR block did not exist to ride. THE PAIR BELOW IS
   * WHAT THE OLD CHECK COULD NOT DISTINGUISH: block one lever, block the other, and see which
   * one moves the stop. Both at-power ICs still boot with both requests taken, so nothing about
   * the shipped plant's behaviour moves — only what is TESTABLE about it. */
  var irS = P.createProtection({});                 /* NOT blocked: a startup, pre-P-10 */
  var r20 = ride(irS, withReading('power_frac', 0.18), 1);
  ckT('below 20 % current equivalent the INTERMEDIATE RANGE stop is quiet',
      r20.rod_stop_causes.ir_high_flux === false, '');
  r20 = ride(irS, withReading('power_frac', 0.22), 1);
  ckT('at 22 % it asserts on an UNBLOCKED plant — the startup regime it exists for',
      r20.rod_stop_causes.ir_high_flux === true && r20.rod_stop === true, '');
  var irB = ride(P.createProtection({ blockIrHigh: true }), withReading('power_frac', 0.22), 1);
  ckT('...and the INTERMEDIATE RANGE block clears it — WTSM 12.2 P-10 item 1 pairs the two',
      irB.rod_stop_causes.ir_high_flux === false && irB.rod_stop === false,
      'one operator action takes the trip and the stop together');
  var irW = ride(P.createProtection({ blockLowFlux: true }), withReading('power_frac', 0.22), 1);
  ckT('...and the POWER RANGE block does NOT — the two levers do not reach each other',
      irW.rod_stop_causes.ir_high_flux === true && irW.rod_stop === true,
      'THE CHECK THIS REPLACES ASSERTED THE OPPOSITE (#572) and passed, because there was only ' +
      'one lever to ride. A shared boolean makes a wrong wiring indistinguishable from a right ' +
      'one — the reason `blockable` now NAMES its request.');
  /* THE RUNBACK DOES NOT FOLLOW. No source gives a flux rod stop a turbine runback — that pair
   * belongs to the delta-T functions alone (ch7 §7.2.2.4.1), and lumping them would have the
   * turbine ramping on an overpower condition the operator is being told to fix with rods. */
  ckT('a flux rod stop drives NO runback — that pair is the delta-T functions\' alone',
      r103.runback === false && r20.runback === false,
      'rod_stop true on both, runback false on both');

  head('P-10  [the block is permissive-gated and ALWAYS auto-reinstates -- never defeatable]');
  ck('the permissive setpoint is the sourced 8 % RTP', P.P10.frac, DOC.p10_frac, 1e-12, 'frac');
  var prP = P.createProtection({ blockLowFlux: true });
  var rAbove = ride(prP, withReading('power_frac', 0.40), 1);
  ckT('a block requested ABOVE the permissive takes effect',
      rAbove.p10_met === true && rAbove.low_flux_blocked === true, '');
  /* THE DWELL IS THE PLANT'S OWN, NEVER RETYPED (#752). Every ride below that has to outlast
   * the confirmation time is written as confirm + 1 s, so moving the constant moves the gate
   * with it instead of leaving a fixture pinned to the old behaviour. */
  var CONF = P.P10.confirm_s, PAST = Math.min(CONF, 30) + 1;
  var rBelow = ride(prP, withReading('power_frac', DOC.p10_frac - 0.01), PAST);
  ckT('...and falling BELOW the permissive unblocks it automatically',
      rBelow.p10_met === false && rBelow.low_flux_blocked === false,
      'the operator has no say in the unblock — that is what makes it not defeatable');
  ckT('...and the REQUEST itself is revoked, so it does not silently re-arm on the way back up',
      prP.blockLowFlux === false, '');
  var rBack = ride(prP, withReading('power_frac', 0.40), PAST);
  ckT('...so returning above the permissive leaves it UNBLOCKED until asked again',
      rBack.low_flux_blocked === false,
      'a stale request that re-armed by itself is the defeatable-trip shape the sources do not have');
  var prLow = P.createProtection({ blockLowFlux: true });
  /* #844: THE IR VOTES ON THE REVOKE. A power range reading 0 % (failed low) while the IR still
   * reads at power is one channel, not a coincidence: the blocks stand, and nothing trips. */
  var prV = atPower();
  var rV = ride(prV, Object.assign(healthy(), { power_frac: 0.0 }), PAST + 2);
  ckT('power range at 0 % with the INTERMEDIATE RANGE still at power: both P-10 blocks STAND and nothing trips (#844 vote)',
      prV.blockLowFlux === true && prV.blockIrHigh === true && rV.reactor_trip === false,
      'blocks ' + prV.blockLowFlux + '/' + prV.blockIrHigh + ', trip ' + rV.trip_cause);
  var rLowOnly = ride(prLow, withReading('power_frac', 0.03), PAST);
  ckT('a block requested BELOW the permissive never takes effect at all',
      rLowOnly.low_flux_blocked === false && fn(rLowOnly, 'hi_flux_lo').asserted === false,
      'at 3 % power it is below the 35 % trip too, so the trip is not asserted for its own reason');
  /* THE SECOND REQUEST OBEYS THE SAME LAW, and is checked rather than assumed (#601). A block
   * that revoked one request and not the other would leave the intermediate-range trip disarmed
   * across a shutdown — the defeatable-trip shape, on the rung nearest the startup. */
  var prIR = P.createProtection({ blockIrHigh: true });
  var rIRa = ride(prIR, withReading('power_frac', 0.20), 1);
  ckT('the INTERMEDIATE RANGE request takes effect above the permissive too',
      rIRa.ir_high_blocked === true && fn(rIRa, 'ir_high_flux').armed === false, '');
  var rIRd = ride(prIR, withReading('power_frac', DOC.p10_frac - 0.01), PAST);
  ckT('...and falling below P-10 revokes IT as well, request and all',
      rIRd.ir_high_blocked === false && prIR.blockIrHigh === false &&
      ride(prIR, withReading('power_frac', 0.20), PAST).ir_high_blocked === false,
      'the same auto-reinstate, on the lever the C-1 rod stop also rides');
  ckT('...and revoking one does NOT revoke the other',
      (function () {
        var pr2 = P.createProtection({ blockLowFlux: true, blockIrHigh: true });
        ride(pr2, withReading('power_frac', 0.40), 1);
        pr2.blockIrHigh = false;                       /* operator clears ONE */
        var rr = ride(pr2, withReading('power_frac', 0.40), 1);
        return rr.low_flux_blocked === true && rr.ir_high_blocked === false;
      })(),
      'clearing the IR block must leave the power-range one standing, or a single press ' +
      're-arms a trip the operator did not touch');

  /* ---- THE REVOKE IS CONFIRMED OVER TIME (#752, OWNER RULING 2026-09-14 "Confirmation time
   * (Recommended)") ---------------------------------------------------------------------------
   * `power_frac` is an INSTRUMENT reading (HR1) and this plant's power_range channel carries
   * sigma 0.3 % power. Before this, ONE stray sample below 8 % removed a standing block:
   * MEASURED on the real plant, a block taken with true power parked at 8.250 % was gone 0.04 s
   * later with true power still 8.245 %. The dwell is the single-channel stand-in for the
   * three-out-of-four coincidence the Bases give as the real plant's noise immunity.
   *
   * ⚠ THE FIRST TWO CHECKS ARE THE ONES THAT CANNOT BE HAD FOR FREE. "The block survives a dip"
   * is satisfied by a revoke that never happens at all, and "the block revokes" is satisfied by
   * the defect. They are written as a PAIR against the same pr for that reason, and the dwell
   * check below pins WHEN, not just whether — a confirmation time nobody measures the length of
   * is a gate that would accept 0.02 s or an hour. */
  head('P-10 CONFIRMATION TIME  [#752 — one noisy sample must not take a standing block away]');
  ckT('the confirmation time is DECLARED [derived], not dressed as sourced',
      P.P10.confirm_kind === '[derived]' && P.P10.kind === '[sourced]' && CONF > 0,
      'the 8 % setpoint is sourced and the dwell is not; find_source.js finds no P-10 time delay');
  /* ⚠ THE ONE CHECK THAT PINS THE NUMBER. Every other fixture here is written in terms of
   * P10.confirm_s so that moving the constant moves the gate with it — which is right, and is
   * also exactly why none of them can see the constant move. This one retypes the MEASUREMENT
   * instead: the dwell has to beat the worst spurious excursion the shipped power_range channel
   * produced in 24 plant-hours parked essentially on the setpoint (0.94 s at 8.02 % true power,
   * DT 0.02 s), and it has to stay short enough that the reinstate the startup checklist
   * promises still arrives — measured on the plant, a 5.7 %/min rod ride-down reinstates 7.48 s
   * after the true crossing at 2.0 s of dwell, and the delay scales with it. */
  ckT('...and its LENGTH is inside the measured band, 1.0 s to 5.0 s',
      CONF >= 1.0 && CONF <= 5.0,
      'below 1.0 s the measured 0.94 s worst spurious run is inside its own scatter; above ' +
      '5.0 s the ride-down is stranded well below P-10 with the startup net still blocked');
  ckT('ONE reading below P-10 does NOT revoke a standing block',
      (function () {
        var pr = P.createProtection({ blockLowFlux: true, blockIrHigh: true });
        ride(pr, withReading('power_frac', 0.40), 1);            /* standing, above */
        var r1 = P.stepProtection(pr, DT, withReading('power_frac', DOC.p10_frac - 0.01));
        return r1.low_flux_blocked === true && r1.ir_high_blocked === true &&
               pr.blockLowFlux === true && pr.blockIrHigh === true;
      })(),
      'the shipped defect: at 8.19 % true power the channel produces its first sub-8 sample in ' +
      '0.20 s, measured over a plant-hour');
  ckT('...and it still revokes once the dwell is satisfied -- BOTH requests',
      (function () {
        var pr = P.createProtection({ blockLowFlux: true, blockIrHigh: true });
        ride(pr, withReading('power_frac', 0.40), 1);
        var r = ride(pr, withReading('power_frac', DOC.p10_frac - 0.01), PAST);
        return r.low_flux_blocked === false && r.ir_high_blocked === false &&
               pr.blockLowFlux === false && pr.blockIrHigh === false;
      })(),
      'the paired positive — without it the check above passes on a revoke that never fires');
  ckT('the dwell is confirm_s LONG, to within one step',
      (function () {
        var pr = P.createProtection({ blockLowFlux: true });
        ride(pr, withReading('power_frac', 0.40), 1);
        var low = withReading('power_frac', DOC.p10_frac - 0.01), t = 0;
        /* the cap is ABSOLUTE, not CONF-derived: a constant of 1e9 would otherwise spin this
         * loop 5e10 times and hang the gate instead of reddening it (it did, once) */
        var cap = Math.round(Math.min(CONF + 2, 30) / DT);
        for (var i = 0; i < cap; i++) {
          P.stepProtection(pr, DT, low); t += DT;
          if (!pr.blockLowFlux) break;
        }
        return pr.blockLowFlux === false && t >= CONF - 1e-9 && t <= CONF + 2 * DT;
      })(),
      'pins the LENGTH, not just the existence — a dwell of 0.02 s or of an hour both satisfy ' +
      '"survives a dip and eventually revokes"');
  ckT('the dwell is CONTINUOUS -- a dip that recovers starts it over',
      (function () {
        var pr = P.createProtection({ blockLowFlux: true });
        ride(pr, withReading('power_frac', 0.40), 1);
        var low = withReading('power_frac', DOC.p10_frac - 0.01);
        var hi = withReading('power_frac', 0.40);
        /* twenty spells each just SHORT of the dwell, each ended by one sample back above --
         * far more sub-8 time in total than confirm_s, and none of it continuous */
        for (var k = 0; k < 20; k++) {
          for (var i = 0; i < Math.round(Math.min(CONF - DT, 30) / DT); i++) P.stepProtection(pr, DT, low);
          P.stepProtection(pr, DT, hi);
        }
        return pr.blockLowFlux === true;
      })(),
      'the #433 shape in the other direction: an elapsed-time-since-first-seen timer would ' +
      'have revoked on the first spell');
  ckT('a pre-#752 save carries no timer and still revokes (the migration)',
      (function () {
        var pr = P.createProtection({ blockLowFlux: true });
        ride(pr, withReading('power_frac', 0.40), 1);
        delete pr.p10_below_s;                       /* what a JSON round trip of an old save gives */
        var r = ride(pr, withReading('power_frac', DOC.p10_frac - 0.01), PAST);
        return r.low_flux_blocked === false && pr.blockLowFlux === false &&
               isFinite(pr.p10_below_s);
      })(),
      'undefined + dt is NaN, and a NaN timer can never reach the dwell -- a block that never ' +
      'revokes again, failing on the UNSAFE side (#555 shape)');

  /* AND NEITHER BLOCK MUST REACH THE OTHER FUNCTIONS. Only the two flux settings are blockable. */
  var prOnly = P.createProtection({ blockLowFlux: true, blockIrHigh: true });
  var rOnly = ride(prOnly, withReading('pressure_mpa',
                   DOC.hi_pzr_psia / DOC.psia_per_mpa + 0.5), 5);
  ckT('the blocks reach ONLY the flux settings -- pressure still trips with them in',
      rOnly.reactor_trip === true && rOnly.trip_cause === 'hi_pzr_press', '');

  /* ---- THE DELAY IS REAL, AND IT RESTARTS -------------------------------------------------
   * This is where #433/#403 went wrong in the other engine: a degenerate latch reads exactly
   * like a working feature. Both halves are checked. */
  head('THE DELAY  [a degenerate latch reads exactly like a working feature — #433]');
  var prD = atPower();
  var hot = withReading('pressure_mpa', DOC.hi_pzr_psia / DOC.psia_per_mpa + 0.5);
  var rShort = ride(prD, hot, DOC.d_press - 0.5);
  ckT('a function held for LESS than its sourced delay does NOT trip',
      rShort.reactor_trip === false && fn(rShort, 'hi_pzr_press').asserted === true,
      'asserted at ' + fn(rShort, 'hi_pzr_press').held_s.toFixed(2) + ' s against a ' +
      DOC.d_press + ' s delay — asserted but not tripping is the state that must exist');
  var rLong = ride(prD, hot, 1.0);
  ckT('...and trips once the delay elapses', rLong.reactor_trip === true,
      'held ' + fn(rLong, 'hi_pzr_press').held_s.toFixed(2) + ' s');
  /* THE RESTART. A channel that crosses, clears, and crosses again must start its delay over —
   * otherwise a plant that flickers past a setpoint accumulates its way to a trip it never had. */
  var prR = atPower();
  ride(prR, hot, DOC.d_press - 0.5);
  var rClear = ride(prR, healthy(), 0.5);
  ckT('clearing the condition RESETS the accumulated hold to zero',
      fn(rClear, 'hi_pzr_press').held_s === 0 && rClear.reactor_trip === false, '');
  var rAgain = ride(prR, hot, DOC.d_press - 0.5);
  ckT('...so a flickering signal never accumulates its way to a trip it did not earn',
      rAgain.reactor_trip === false,
      'two sub-delay excursions totalling ' + (2 * (DOC.d_press - 0.5)).toFixed(1) +
      ' s, past the ' + DOC.d_press + ' s delay, and it has NOT tripped');
  /* AND THE DELAYS DIFFER BY FUNCTION, which is only visible if they are compared. */
  var prF = atPower();
  var rFlux = ride(prF, withReading('power_frac', DOC.flux_hi + 0.05), 0.7);
  ckT('the 0.5 s flux delay trips where the 2.0 s pressure delay would not have',
      rFlux.reactor_trip === true,
      'the table gives every function its own delay; one shared number would lose that');

  /* ---- THE LATCH -------------------------------------------------------------------------- */
  head('THE LATCH  [a reactor trip does not un-happen when the plant recovers]');
  var prL = atPower();
  ride(prL, hot, 5);
  var rRec = ride(prL, healthy(), 30);
  ckT('recovering the plant does NOT clear the trip', rRec.reactor_trip === true,
      'cause still ' + rRec.trip_cause);
  ckT('...but ASSERTED-NOW goes false, so a consumer can tell latched from still-crossing',
      rRec.rps_asserted_now === false && rRec.reactor_trip === true,
      'reporting only the latch would make a recovered plant indistinguishable from one still ' +
      'past its setpoint');
  ckT('...and only an explicit reset clears it',
      P.reset(prL).reactor_trip === false &&
      P.stepProtection(prL, DT, healthy()).reactor_trip === false, '');
  /* THE FIRST CAUSE IS KEPT. A cascade trips several functions; the one that got there first is
   * the one that tells you what happened. */
  /* ⚠ THE CASCADE NEEDS TWO FUNCTIONS ON *EACH* SYSTEM, or first-vs-last is invisible. The first
   * version crossed one reading that tripped one RPS and one ESFAS function — with only one
   * candidate per system, "keeps the last" and "keeps the first" give the same answer and the
   * injection self-test said so. A real cascade trips several. */
  /* ⚠ THE CASCADE TOOK THREE ATTEMPTS AND THE INJECTION SELF-TEST REFUSED ALL THREE. Worth the
   * space, because the reason is not obvious and it generalises.
   *
   *   1. One reading crossing one RPS and one ESFAS function. With a single candidate per system,
   *      "keeps the first" and "keeps the last" give the same answer.
   *   2. Two ESFAS functions crossed SIMULTANEOUSLY. They trip on the same step, so the first in
   *      table order is also the last one seen. Same answer again.
   *   3. Staged in time, but with the later function LATER IN THE TABLE. Still the same answer,
   *      because the cause is selected by scanning the function table each step — so on the final
   *      step the earlier-in-table function is picked whether the code keeps first or last.
   *
   * THE ARRANGEMENT THAT ACTUALLY DISCRIMINATES: the function that arrives SECOND IN TIME must sit
   * EARLIER IN THE TABLE. Then "first in time" and "first in table order on the last step" are
   * different functions, and only then does the latch's `!pr.si` guard carry any weight.
   * Generalised: **a check on ordering is vacuous unless the two orderings disagree.** */
  var prC = atPower();
  /* stage 1 — low loop flow (5th in the table) and the containment SI (after the pressure SI).
   * It was high-high steam flow until 2026-12-14; that row is no longer an SI (Fn 4e). 0.20 MPa
   * (14.3 psig) is past the 3.5 psig SI and under the 30 psig high-high. */
  var stage1 = healthy();
  stage1.flow_frac = DOC.lo_flow - 0.05;
  stage1.containment_pressure_mpa = 0.20;
  ride(prC, stage1, 5);
  /* stage 2 — pressure falls, adding low pressurizer pressure (2nd) and its injection (6th),
   * both EARLIER in the table than what already tripped */
  var stage2 = healthy();
  stage2.flow_frac = stage1.flow_frac;
  stage2.containment_pressure_mpa = stage1.containment_pressure_mpa;
  stage2.pressure_mpa = DOC.lo_pzr_psia / DOC.psia_per_mpa - 0.5;
  var rC = ride(prC, stage2, 5);
  ckT('a staged cascade trips more than one function on each system', (function () {
        var n = rC.functions.filter(function (f) { return f.tripping; });
        return n.filter(function (f) { return f.kind === 'rps'; }).length >= 2 &&
               n.filter(function (f) { return f.kind === 'esfas'; }).length >= 2;
      })(),
      'tripping: ' + rC.functions.filter(function (f) { return f.tripping; })
        .map(function (f) { return f.id; }).join(', '));
  ckT('...and each system keeps the cause that arrived FIRST IN TIME, not first in the table',
      rC.trip_cause === 'lo_flow' && rC.si_cause === 'si_hi_ctmt_press',
      'trip_cause=' + rC.trip_cause + ', si_cause=' + rC.si_cause +
      ' — both arrived first in TIME and sit LAST in the table, so a latch that re-wrote itself ' +
      'each step would report the pressure functions instead')

  /* ---- THE LEAD/LAG ON LOW STEAM PRESSURE ------------------------------------------------- */
  head('LEAD/LAG  [the compensation is part of the setpoint, and dropping it cost #433 an isolation]');
  var spSteam = DOC.si_steam_psia / DOC.psia_per_mpa;
  /* A FAST fall must trip EARLIER than the raw crossing, because the lead term drives the
   * compensated signal below the raw one while the input is falling. */
  var prFast = atPower(), tFast = null, t = 0;
  for (var i = 0; i < 5000 && tFast === null; i++) {
    var pFast = 5.688 - 0.05 * t;                       /* 0.05 MPa/s — a break */
    var rf = P.stepProtection(prFast, DT, withReading('steam_pressure_mpa', Math.max(0.1, pFast)));
    if (rf.si) tFast = t;
    t += DT;
  }
  var rawFast = (5.688 - spSteam) / 0.05;
  ckT('a FAST steam pressure fall trips the safety injection EARLIER than the raw crossing',
      tFast !== null && tFast < rawFast,
      'compensated at ' + (tFast === null ? 'never' : tFast.toFixed(1) + ' s') +
      ' against a raw crossing at ' + rawFast.toFixed(1) + ' s');
  /* A SLOW drift must NOT be pulled forward much — that is the discrimination the compensation
   * exists for, and a lead/lag that fires early on everything is just a lower setpoint. */
  var prSlow = atPower(), tSlow = null; t = 0;
  for (i = 0; i < 400000 && tSlow === null; i++) {
    var pSlow = 5.688 - 0.0005 * t;                     /* 0.0005 MPa/s — a hundredth the rate */
    var rs = P.stepProtection(prSlow, DT, withReading('steam_pressure_mpa', Math.max(0.1, pSlow)));
    if (rs.si) tSlow = t;
    t += DT;
  }
  var rawSlow = (5.688 - spSteam) / 0.0005;
  ckT('...while a SLOW drift is barely pulled forward at all',
      tSlow !== null && (rawSlow - tSlow) < (rawFast - tFast) * 3,
      'slow: ' + (rawSlow - tSlow).toFixed(1) + ' s early of ' + rawSlow.toFixed(0) +
      '; fast: ' + (rawFast - tFast).toFixed(1) + ' s early of ' + rawFast.toFixed(1) +
      ' — only a RATE-sensitive channel can tell a break from a drift');

  /* ---- THE CONTAINMENT HIGH-HIGH HOLDS 2.0 s (#848) ------------------------------------------
   * It latched spray and main steam isolation on its first 0.1 s sample. */
  var hhUp = Object.assign(healthy(), { containment_pressure_mpa: P.CTMT_ESF.hihi_mpa + 0.002 });
  var pHH = atPower();
  var rHH1 = ride(pHH, hhUp, 1.0);
  ckT('1.0 s past the 30 psig high-high is NOT yet spray + steam-line isolation (2.0 s hold, #848)',
      rHH1.cse === false && fn(rHH1, 'ctmt_hihi_press').asserted === true, 'cse ' + rHH1.cse);
  var rHH2 = ride(pHH, hhUp, 1.2);
  ckT('...and past 2.0 s it latches (msli_ctmt and spray demand both)',
      rHH2.cse === true && rHH2.msli_ctmt === true && rHH2.ctmt_spray_demand === true, 'cse ' + rHH2.cse);

  /* ---- SAFETY INJECTION TRIPS THE REACTOR (#800) ------------------------------------------ */
  head('SI -> REACTOR TRIP  [sourced — ML11223A310 §12.3.2.2 item 1: "A trip shuts down the reactor if one has not already occurred"]');
  /* The containment backup (3.5 psig) is the one SI path that arrives with every RPS function
   * clear — the regime #800 measured 78.2 s at power in. 0.20 MPa (14.3 psig) is past the SI
   * setpoint and under the 30 psig high-high, so no other row is crossed. */
  var prSI = atPower();
  var rSI0 = P.stepProtection(prSI, DT, healthy());
  var rSI1 = ride(prSI, withReading('containment_pressure_mpa', 0.20), 1.0);
  var rSI = ride(prSI, withReading('containment_pressure_mpa', 0.20), 2.0);
  ckT('a healthy plant at power is neither tripped nor injecting before the step',
      rSI0.reactor_trip === false && rSI0.si === false, '');
  /* #800 ruling A (2026-09-23): the containment channel holds 2.0 s [derived] like the other SI
   * channels, so one noise sample past the setpoint cannot latch an unblockable SI + trip. */
  ckT('...and 1.0 s past the containment setpoint is NOT yet a safety injection (2.0 s hold)',
      rSI1.si === false && rSI1.reactor_trip === false, 'si ' + rSI1.si);
  ckT('safety injection on high containment pressure TRIPS THE REACTOR, cause safety_injection',
      rSI.si === true && rSI.si_cause === 'si_hi_ctmt_press' &&
      rSI.reactor_trip === true && rSI.trip_cause === 'safety_injection' && rSI.rps_asserted_now === false,
      'no RPS function is asserted — the trip is the actuation\'s own consequence');

  /* ---- STEAM LINE ISOLATION ON HIGH-HIGH STEAM FLOW, COINCIDENT WITH SI (2026-12-14) -------- */
  head('HIGH-HIGH STEAM FLOW  [Ginna B 3.3.2 Fn 4e: "isolate only if the high-high steam flow signal occurs coincident with an SI signal"]');
  /* The invariant the defect violated: the row by itself starts NOTHING. Then the coincidence:
   * SI from a Function 1 row (low pressurizer pressure) with the flow past 1.55 closes the
   * MSIVs; the same SI with normal flow does not. Each half of the AND is tested. */
  var hsfHi = withReading('steam_flow_frac', DOC.steam_flow + 0.10);
  var rHA = ride(atPower(), hsfHi, 10);
  ckT('high-high steam flow ALONE, held 10 s: no SI, no reactor trip, no isolation',
      fn(rHA, 'hi_hi_steam_flow').tripping === true && rHA.si === false &&
      rHA.reactor_trip === false && rHA.msli_steam_flow === false,
      'si ' + rHA.si + ', trip ' + rHA.reactor_trip + ' (' + rHA.trip_cause + '), msli ' + rHA.msli_steam_flow);
  var hsfSI = withReading('steam_flow_frac', DOC.steam_flow + 0.10);
  hsfSI.pressure_mpa = DOC.si_pzr_psia / DOC.psia_per_mpa - 0.5;
  var rHB = ride(atPower(), hsfSI, 10);
  ckT('...with SI from low pressurizer pressure, the steam line ISOLATES (the cause stays the pressure row)',
      rHB.si === true && rHB.si_cause === 'si_lo_pzr_press' && rHB.msli_steam_flow === true,
      'si_cause ' + rHB.si_cause + ', msli ' + rHB.msli_steam_flow);
  var rHC = ride(atPower(), withReading('pressure_mpa', DOC.si_pzr_psia / DOC.psia_per_mpa - 0.5), 10);
  ckT('...and the same SI with normal steam flow does NOT isolate (the other half of the AND)',
      rHC.si === true && rHC.msli_steam_flow === false, 'msli ' + rHC.msli_steam_flow);

  /* ---- WHAT IS NOT AVAILABLE IS SAID, NOT ASSUMED SAFE ------------------------------------ */
  head('MISSING READINGS  [an absent secondary must not read as a secondary that is fine]');
  var prN = atPower();
  var bare = { pressure_mpa: 15.41, power_frac: 1.0, flow_frac: 1.0 };
  var rN = P.stepProtection(prN, DT, bare);
  ckT('the secondary functions report UNAVAILABLE when no secondary reading is supplied',
      fn(rN, 'si_lo_steam_press').available === false &&
      fn(rN, 'hi_hi_steam_flow').available === false,
      'available:false is a measurement of ignorance; asserted:false would be a claim');
  ckT('...the lo-lo level row too, and an absent level latches NO AFW start',
      fn(rN, 'sg_lolo_level').available === false && rN.afas_mdafw === false &&
      rN.afas_tdafw === false,
      'a missing gauge that read as "level fine" would be the pre-B1 header\'s fear inverted');
  ckT('...and they report no margin rather than a comfortable one',
      fn(rN, 'si_lo_steam_press').margin === undefined, '');
  ckT('...while the primary functions still work on the readings that ARE there',
      fn(rN, 'hi_pzr_press').available === true && rN.reactor_trip === false, '');

  /* ---- P-6 AND THE SOURCE-RANGE TRIP (OWNER RULING 2026-09-26, "B") ------------------------
   * The source range no longer switches itself off: it trips the reactor at 1e5 cps unless the
   * operator has taken the P-6 block, and the block is revoked below the 5E-11 A reset. Every
   * claim is driven at the house dt and checked in both directions. `sr_cps`/`ir_amps` ride a
   * subcritical fixture so no other row fires for its own reason. */
  head('P-6 + SOURCE RANGE HIGH FLUX  [manual block at P-6; trip at 1e5 cps when not blocked]');
  function lowFlux(cps, amps) {
    return { pressure_mpa: 15.41, power_frac: 0.0, flow_frac: 1.0, steam_pressure_mpa: 7.03,
             steam_flow_frac: 0.0, pzr_level_frac: 0.25, sg_level_frac: 0.50,
             sr_cps: cps, ir_amps: amps };
  }
  var SRT = P.SR_TRIP.cps, P6A = P.P6.amps, P6R = P.P6.reset_amps;
  ck('SR high flux setpoint is the sourced 1e5 cps', SRT, 1e5, 0, 'cps');
  ck('P-6 is 1E-10 A and its reset 5E-11 A (Ginna TS Bases)', P6A + P6R, 1.5e-10, 1e-15, 'A');
  var prS = P.createProtection({});
  var rS0 = ride(prS, lowFlux(9.9e4, 3.0e-9), 2);
  ckT('just UNDER 1e5 cps, unblocked: the SR trip holds its fire',
      rS0.reactor_trip === false && fn(rS0, 'sr_high_flux').armed === true, '');
  var rS1 = ride(prS, lowFlux(1.2e5, 3.8e-9), 0.3);
  ckT('over 1e5 cps it asserts but waits out its 0.5 s delay',
      fn(rS1, 'sr_high_flux').asserted === true && rS1.reactor_trip === false, '');
  var rS2 = ride(prS, lowFlux(1.2e5, 3.8e-9), 0.4);
  ckT('...and past the delay, UNBLOCKED, the source range TRIPS THE REACTOR',
      rS2.reactor_trip === true && rS2.trip_cause === 'sr_high_flux', 'cause ' + rS2.trip_cause);
  var prB = P.createProtection({ blockSR: true });
  var rB = ride(prB, lowFlux(5e5, 1.6e-8), 2);
  ckT('BLOCKED (above P-6), the same count rate does not trip',
      rB.reactor_trip === false && rB.sr_blocked === true && rB.p6_met === true &&
      fn(rB, 'sr_high_flux').armed === false && fn(rB, 'sr_high_flux').would_assert === true, '');
  var rH = ride(prB, lowFlux(2000, 7e-11), 2);
  ckT('between the reset and P-6 a standing block HOLDS (the sourced hysteresis)',
      rH.sr_blocked === true && rH.p6_met === false, '');
  var rR = ride(prB, lowFlux(1500, 4.9e-11), 0.04);
  ckT('below 5E-11 A the block is REVOKED, request and all',
      rR.sr_blocked === false && prB.blockSR === false, '');
  ckT('...and it stays revoked when power comes back over P-6 (no silent re-arm)',
      ride(prB, lowFlux(5000, 2e-10), 1).sr_blocked === false, '');
  var prM = P.createProtection({}); delete prM.blockSR; delete prM.held_s.sr_high_flux;
  var rM = ride(prM, lowFlux(5e5, 1.6e-8), 2);
  ckT('MIGRATION: a pre-change save above 1e5 cps seeds the block TAKEN and does not trip',
      prM.blockSR === true && rM.reactor_trip === false, '');
  var prM2 = P.createProtection({}); delete prM2.blockSR;
  ride(prM2, lowFlux(500, 1.6e-11), 1);
  var rM2 = ride(prM2, lowFlux(2e5, 6e-9), 1);
  ckT('MIGRATION: ...one below it seeds NOT taken, so the restored plant still trips',
      prM2.blockSR === false && rM2.reactor_trip === true, '');
  var prM3 = P.createProtection({}); delete prM3.held_s.sr_high_flux;
  var rM3 = ride(prM3, lowFlux(2e5, 6e-9), 1);
  ckT('MIGRATION: a restored row with NO hold timer still completes its delay (no NaN)',
      rM3.reactor_trip === true && rM3.trip_cause === 'sr_high_flux', '');
  /* rc8f (2026-09-27): the seed reads the INTERMEDIATE range. A real pre-rc8 at-power save
   * carries the SR channel at its 1 cps floor (the retired plant switched the detector off at
   * 1e5 cps), so an SR-keyed seed said "not taken" and the restored plant TRIPPED (measured: Hot
   * Full Power, 50 % and Low Power, all within 50 steps of the load). */
  /* an AT-POWER save carries the at-power lineup (#844: the IR trip reads the IR now, and an
   * at-power IR reading on an unblocked lineup trips — a state no operator can produce) */
  var prM4 = atPower(); delete prM4.blockSR; delete prM4.held_s.sr_high_flux;
  var dM4 = lowFlux(1, IR_TOP_FIX); dM4.power_frac = 1.0;
  var rM4 = ride(prM4, dM4, 1);
  ckT('MIGRATION: an at-power save whose SR reads its 1 cps FLOOR seeds the block TAKEN (off the IR)',
      prM4.blockSR === true && rM4.reactor_trip === false && rM4.sr_blocked === true,
      'blockSR ' + prM4.blockSR + ', IR-equivalent of 1e5 cps ' + P.srTripIrAmps().toExponential(3) + ' A');
  ck('...and that IR equivalent is 1e5 cps x K_IR / K_SR = 3.205e-9 A', P.srTripIrAmps(), 3.205e-9, 0.001e-9, 'A');
  /* rc8f: a FAILED intermediate-range channel does not revoke the block — the declared stand-in
   * for the real plant's two-channel coincidence (one failed channel cannot reset P-6). MEASURED
   * before the fix: one fail-low or dead IR at Hot Full Power revoked it and tripped the reactor
   * on sr_high_flux 0.54 s later. The healthy half is rR above. */
  var prF = P.createProtection({ blockSR: true });
  /* #852: "failed" is now what the INSTRUMENTS say, not the registry: the IR reads under the
   * reset while the power range still reads at power, and the power range outvotes it. */
  var dF = lowFlux(1, 1e-11); dF.power_frac = 1.0;
  var rF = ride(prF, dF, 5);
  ckT('an IR reading under the 5E-11 A reset with the POWER RANGE still at power does NOT revoke the SR block (#852 vote)',
      prF.blockSR === true && rF.sr_blocked === true, '');
  var prF2 = P.createProtection({ blockSR: true });
  ride(prF2, lowFlux(5e5, 1.6e-8), 2);                                  /* power range at 0 for 2 s */
  var dF2 = lowFlux(1, 1e-11); dF2.power_frac = 0.09;
  ride(prF2, dF2, 1);                                                   /* back over P-10 ... */
  var rF2 = ride(prF2, lowFlux(1, 1e-11), 1.0);                         /* ... then only 1.0 s under */
  ckT('...and the power range must be CONFIRMED under P-10 (2.0 s), not one sample, before the IR reset counts (#852)',
      prF2.blockSR === true && rF2.sr_blocked === true, 'blockSR ' + prF2.blockSR);
  var rU = ride(P.createProtection({}), lowFlux(undefined, undefined), 1);
  ckT('with no SR reading the row is UNAVAILABLE and P-6 unmet, never a silent zero',
      fn(rU, 'sr_high_flux').available === false && rU.p6_met === false, '');

  /* ---- P-4 + LOW TAVG FEEDWATER ISOLATION (#818) ---------------------------------------- */
  head('P-4 + LOW TAVG FWI  [WTSM 12.3.6.1: low Tavg coincident with reactor trip; 547 + 7 = 554 degF]');
  var spC = P.p4FwiSetpointC();
  ckT('setpoint is no-load 547 degF + the sourced 7 degF = 554 degF (290.0 degC)',
      Math.abs((spC * 9 / 5 + 32) - 554.0) < 0.05, (spC * 9 / 5 + 32).toFixed(2) + ' degF');
  var cold = withReading('tavg_c', spC - 1);
  var pU = atPower(), rU0 = ride(pU, cold, 1);
  ckT('untripped plant below the setpoint: NO isolation (P-4 not met)',
      rU0.fwi_lo_tavg === false && rU0.afas_mdafw === false, '');
  var pT = atPower(); pT.reactor_trip = true;
  var rT = ride(pT, withReading('tavg_c', spC + 1), 1);
  ckT('tripped plant above the setpoint: NO isolation', rT.fwi_lo_tavg === false, '');
  rT = ride(pT, cold, 1);
  ckT('tripped plant below the setpoint: isolation stands, and both AFW pumps start (declared)',
      rT.fwi_lo_tavg === true && rT.afas_mdafw === true && rT.afas_tdafw === true &&
      rT.afas_mdafw_cause === 'fwi_lo_tavg', '');
  ckT('it is NOT the hi-hi latch (no fwi, so no turbine-trip-on-level cause)', rT.fwi === false, '');
  rT = ride(pT, withReading('tavg_c', spC + 1), 1);
  ckT('UNLATCHED: Tavg back above the setpoint clears the signal (WTSM 12.2 P-4 seals in SI/P-14 only)',
      rT.fwi_lo_tavg === false, '');

  /* ---- THE SI RESET HOLDS UNTIL P-4 CLEARS (2026-10-14) -------------------------------------
   * [sourced — WTSM 12.3.2.3, ML11223A310]: after the reset "all automatic SI actuation signals
   * are disabled until ... the reactor trip input to the reset circuit (permissive P-4) is
   * cleared by closing the reactor trip breakers." The defect: the block cleared when the
   * DELAYED signal dropped, so ONE sample under the setpoint (a noise dip on a containment
   * pressure still above it) re-armed it and SI re-latched 2.0 s later. The reset below is
   * written exactly as pwr2_engine's `reset_si` door writes it. */
  head('SI RESET  [disabled until P-4 clears — a flickering signal does not re-arm it]');
  var ctHi = P.CTMT_ESF.si_mpa + 0.002, ctLo = P.CTMT_ESF.si_mpa - 0.0005;
  var pSR = atPower();
  ride(pSR, withReading('containment_pressure_mpa', ctHi), 5);
  var srLatched = pSR.si === true && pSR.reactor_trip === true;
  pSR.si = false; pSR.si_cause = null; pSR.si_rearm_block = true;        /* the reset door */
  P.stepProtection(pSR, DT, withReading('containment_pressure_mpa', ctLo)); /* one dip */
  var rSR = ride(pSR, withReading('containment_pressure_mpa', ctHi), 10);
  ckT('after an SI reset, a ONE-SAMPLE dip under the setpoint on a signal still above it does ' +
      'NOT re-actuate SI (10 s back above, reactor still tripped)',
      srLatched && rSR.si === false && pSR.si_rearm_block === true,
      'latched ' + srLatched + ', si ' + rSR.si + ', block ' + pSR.si_rearm_block);
  ride(pSR, withReading('containment_pressure_mpa', ctLo), 10);
  var rSR2 = ride(pSR, withReading('pressure_mpa', 11.0), 10);
  ckT('...nor does a signal that CLEARS and a different channel that then asserts — "all ' +
      'automatic SI actuation signals are disabled" while P-4 stands',
      rSR2.si === false && pSR.si_rearm_block === true, 'si ' + rSR2.si);
  pSR.reactor_trip = false; pSR.trip_cause = null;      /* RPS reset: the breakers close, P-4 clears */
  ride(pSR, healthy(), 1);
  var rSR3 = ride(pSR, withReading('containment_pressure_mpa', ctHi), 5);
  ckT('...and once P-4 clears, a FRESH containment assertion actuates SI again (re-armed)',
      pSR.si_rearm_block === false && rSR3.si === true && rSR3.si_cause === 'si_hi_ctmt_press',
      'block ' + pSR.si_rearm_block + ', si ' + rSR3.si + ' (' + rSR3.si_cause + ')');
  /* #850: WHILE THE RE-ARM BLOCK STANDS THE REPORT SAYS SO. Both SI rows used to read armed and
   * tripping with no SI possible; they now read rearm_blocked, not armed, not tripping — while
   * the bistable is still asserted (the source's "the actuation sequence restarts" on P-4). */
  var p850 = atPower();
  var d850 = Object.assign(healthy(), { containment_pressure_mpa: ctHi, pressure_mpa: 11.0 });
  ride(p850, d850, 5);
  var latched850 = p850.si === true;
  p850.si = false; p850.si_cause = null; p850.si_rearm_block = true;    /* the reset door */
  var r850 = ride(p850, d850, 10);
  var rows850 = ['si_lo_pzr_press', 'si_hi_ctmt_press'].map(function (id) { return fn(r850, id); });
  ckT('after an SI reset, both standing SI rows report rearm_blocked, NOT armed, NOT tripping, and the report says re-arm pending (#850)',
      latched850 && r850.si === false && r850.si_rearm_blocked === true &&
      rows850.every(function (f) { return f.rearm_blocked === true && f.armed === false &&
                                          f.tripping === false && f.asserted === true; }),
      rows850.map(function (f) { return f.id + ' armed ' + f.armed + ' tripping ' + f.tripping; }).join('; '));
  /* primary pressure recovered (a low one re-trips the reactor, so P-4 could never clear); the
   * containment signal stands throughout */
  var d850b = Object.assign(healthy(), { containment_pressure_mpa: ctHi });
  ride(p850, d850b, 1);
  p850.reactor_trip = false; p850.trip_cause = null;                      /* P-4 clears */
  var r850b = ride(p850, d850b, 0.1);
  ckT('...and when P-4 clears the standing signal re-latches SI at once and the rows read armed again (#850)',
      r850b.si === true && r850b.si_rearm_blocked === false &&
      fn(r850b, 'si_hi_ctmt_press').armed === true && fn(r850b, 'si_hi_ctmt_press').rearm_blocked === false,
      'si ' + r850b.si);

  /* ---- THE DELTA-T PAIR WITH THE REACTOR NOT OPERATING (#846) ------------------------------ */
  head('DELTA-T, MODE 1-2 ONLY  [Ginna B 3.3.1 Fn 5/6: not required in MODE 3-6 (#846)]');
  function stagnant846(ir) {
    var s = withReading('delta_t_frac', 1.6); s.power_frac = 0; s.tavg_c = 120; s.flow_frac = 0;
    if (ir !== undefined) s.ir_amps = ir; else delete s.ir_amps;
    return s;
  }
  var r846 = ride(P.createProtection({ blockLoPress: true, blockSI: true }), stagnant846(1e-11), 60);
  ckT('legs apart with the reactor not operating (IR under the P-6 reset): no trip, no rod stop, no runback',
      fn(r846, 'op_delta_t').would_assert === true && r846.reactor_trip === false &&
      r846.rod_stop_causes.delta_t === false && r846.runback === false && fn(r846, 'op_delta_t').armed === false,
      'trip ' + r846.trip_cause + ', rod stop ' + r846.rod_stop_causes.delta_t);
  /* #852: FAILED is the instruments disagreeing — IR under the reset, power range above P-10 */
  var up846 = stagnant846(1e-9), fl846 = stagnant846(1e-11); fl846.power_frac = 0.09; fl846.flow_frac = 1.0;
  ckT('...and with the intermediate range ABOVE it, outvoted by the POWER RANGE, or ABSENT the pair still trips',
      [up846, fl846, stagnant846()].every(function (d) {
        return /_delta_t$/.test(ride(P.createProtection({}), d, 60).trip_cause || ''); }), '');

  /* ---- THE AUX FEED STOP SURVIVES A TAVG SAMPLE OVER THE SETPOINT (#906) --------------------
   * Post-trip Tavg settles ON the 554 degF low-Tavg setpoint, so the signal flickers. One sample
   * above it used to clear the re-arm block, and the next re-started both pumps. The reset below
   * is written as pwr2_engine's `reset_afas` door writes it. */
  head('AUX FEED RESET  [a flickering low-Tavg signal does not undo an accepted STOP (#906)]');
  var tLo906 = P.p4FwiSetpointC() - 1, tHi906 = P.p4FwiSetpointC() + 1;
  function scrammed906(t) { var s = withReading('tavg_c', t); s.power_frac = 0.05; s.ir_amps = irOf(0.05); return s; }
  var p906 = atPower(); p906.reactor_trip = true; p906.trip_cause = 'manual';
  ride(p906, scrammed906(tLo906), 2);
  var lat906 = p906.afas_mdafw && p906.afas_tdafw && p906.afas_mdafw_cause === 'fwi_lo_tavg';
  p906.afas_mdafw = p906.afas_tdafw = false;                              /* the reset door */
  p906.afas_mdafw_cause = p906.afas_tdafw_cause = null; p906.afas_rearm_block = true;
  ride(p906, scrammed906(tLo906), 1);
  P.stepProtection(p906, DT, scrammed906(tHi906));                        /* one sample over */
  var r906 = ride(p906, scrammed906(tLo906), 60);
  ckT('after an aux feed reset, ONE Tavg sample over the setpoint does not restart the pumps (60 s)',
      lat906 === true && r906.afas_mdafw === false && r906.afas_tdafw === false,
      'latched ' + lat906 + ', then motor ' + r906.afas_mdafw + ', turbine ' + r906.afas_tdafw);
  var lolo906 = scrammed906(tLo906); lolo906.sg_level_frac = 0.05;
  var rL906 = ride(p906, lolo906, 10);
  ckT('...while a low-low steam generator level still starts both (only the Tavg start is spent)',
      rL906.afas_mdafw === true && rL906.afas_tdafw === true && rL906.afas_mdafw_cause === 'sg_lolo_level',
      String(rL906.afas_mdafw_cause));
  /* HIGH-1 of the #906 review: that sample over the setpoint is what re-armed the low-low start.
   * Here Tavg is SOLIDLY low, as after an ordinary trip, and nothing flickers. */
  function reset906(p) {                                                  /* the reset door */
    p.afas_mdafw = p.afas_tdafw = false; p.afas_mdafw_cause = p.afas_tdafw_cause = null;
    p.afas_rearm_block = true;
  }
  function solid906() {
    var p = atPower(); p.reactor_trip = true; p.trip_cause = 'manual';
    ride(p, scrammed906(tLo906), 2); reset906(p); return p;
  }
  var sL = solid906(), sHold = ride(sL, scrammed906(tLo906), 60).afas_mdafw, rS = ride(sL, lolo906, 10);
  ckT('Tavg solidly low, no flicker: the STOP holds, and a low-low level still starts both',
      sHold === false && rS.afas_mdafw === true && rS.afas_tdafw === true &&
      rS.afas_mdafw_cause === 'sg_lolo_level', 'held ' + !sHold + ', then ' + rS.afas_mdafw_cause);
  reset906(sL);
  var rH = ride(sL, lolo906, 120);
  ckT('...a STOP pressed INTO a standing low-low holds (Manuals/03 17.4), 120 s',
      rH.afas_mdafw === false && rH.afas_tdafw === false, String(rH.afas_mdafw_cause));
  var loop906 = scrammed906(tLo906); loop906.loss_of_offsite = true;
  var sO = solid906(); ride(sO, scrammed906(tLo906), 5);
  var rO = ride(sO, loop906, 1);
  ckT('...a loss of offsite power after a STOP starts both',
      rO.afas_mdafw === true && rO.afas_tdafw === true && rO.afas_mdafw_cause === 'loss_of_offsite_power',
      String(rO.afas_mdafw_cause));
  reset906(sO);
  var oHold = ride(sO, loop906, 60).afas_mdafw;
  var loopLolo = scrammed906(tLo906); loopLolo.loss_of_offsite = true; loopLolo.sg_level_frac = 0.05;
  ckT('...and with that bus still dead: the STOP holds, and a low-low ARRIVING starts both',
      oHold === false && ride(sO, loopLolo, 10).afas_mdafw === true && sO.afas_tdafw === true,
      'held ' + !oHold);
  var q906 = atPower(); q906.reactor_trip = true;
  q906.afas_rearm_block = true; ride(q906, scrammed906(tLo906), 1);
  q906.reactor_trip = false; ride(q906, scrammed906(tHi906), 1);          /* P-4 clears */
  q906.reactor_trip = true;
  ckT('...and once P-4 clears, the next reactor trip arms the low-Tavg start again',
      ride(q906, scrammed906(tLo906), 1).afas_mdafw === true, '');

  /* ---- REFUSALS ---------------------------------------------------------------------------- */
  head('REFUSALS  [this layer will not report a plant un-tripped on a reading it never had]');
  ['pressure_mpa', 'power_frac', 'flow_frac'].forEach(function (k) {
    ckT('omitting ' + k + ' throws rather than assuming the plant is fine', (function () {
      var d = { pressure_mpa: 15.41, power_frac: 1.0, flow_frac: 1.0 };
      delete d[k];
      try { P.stepProtection(P.createProtection({}), DT, d); return false; }
      catch (e) { return new RegExp(k).test(e.message); }
    })(), '');
  });
}

console.log('\nPWR2 Layer 5 -- PROTECTION: the sourced trip table, and it does not enforce');
var P = loadFrom(SRC), rec = [];
runSuite(P, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

var MUTATIONS = [
  /* 2026-12-14, Ginna B 3.3.2 Fn 4e: high-high steam flow is steam-line isolation with SI */
  ['high-high steam flow is an SI initiator again (the pre-2026-12-14 defect: SI + trip on one channel)',
   "        kind: 'msli', dir: +1,", "        kind: 'esfas', dir: +1,"],
  ['the steam-line isolation ignores the SI coincidence (isolates on flow alone)',
   'var msliSteamFlow = !!(anyMsli && pr.si);', 'var msliSteamFlow = !!anyMsli;'],
  ['the steam-line isolation never forms (the coincidence is dropped)',
   'var msliSteamFlow = !!(anyMsli && pr.si);', 'var msliSteamFlow = false;'],
  /* #818 P-4 + low Tavg feedwater isolation */
  ['the P-4 low-Tavg FWI ignores the reactor trip (isolates an untripped plant)',
   'pr.fwi_lo_tavg = !!(pr.reactor_trip && tavgOk', 'pr.fwi_lo_tavg = !!(true && tavgOk'],
  ['the P-4 low-Tavg FWI offset is not the sourced 7 degF',
   'offset_f: 7.0,', 'offset_f: 5.4,'],
  ['the P-4 low-Tavg FWI no longer starts AFW',
   "pr.afas_mdafw = true; pr.afas_mdafw_cause = 'fwi_lo_tavg';", "pr.afas_mdafw_cause = 'fwi_lo_tavg';"],
  /* P-6 and the source-range trip (OWNER RULING 2026-09-26, "B") */
  ['the SR high flux row is gone (the source range can never trip)',
   "{ id: 'sr_high_flux', name: 'Source range high flux', kind: 'rps', dir: +1,",
   "{ id: 'sr_high_flux_DEAD', name: 'Source range high flux', kind: 'x', dir: +1,"],
  ['the P-6 block no longer holds the SR trip off',
   'sr: pr.blockSR === true };', 'sr: false };'],
  ['the P-6 reset never revokes the SR block (a defeatable trip)',
   '    if (irLowVoted && pr.blockSR) pr.blockSR = false;', ''],
  ['the SR block revokes at P-6 itself instead of its reset (no hysteresis)',
   'irA < P6.reset_amps && prBelowP10;', 'irA < P6.amps && prBelowP10;'],
  ['the pre-change save migration is dropped (an at-power restore scrams)',
   '    if (pr.blockSR === undefined) {', '    if (false) {'],
  ['the migration seeds off the SOURCE range (an old at-power save reads its 1 cps floor and scrams)',
   'if (irOk) pr.blockSR = irA >= srTripIrAmps();', 'if (false) pr.blockSR = irA >= srTripIrAmps();'],
  ['a FAILED intermediate-range channel revokes the SR block (one failed channel trips the plant)',
   'var irLowVoted = irOk && irA < P6.reset_amps && prBelowP10;', 'var irLowVoted = irOk && irA < P6.reset_amps;'],
  ['a restored row missing its hold timer never completes its delay (NaN)',
   '(pr.held_s[f.id] || 0) + (dt > 0 ? dt : 0)', 'pr.held_s[f.id] + (dt > 0 ? dt : 0)'],
  ['P-6 reports met below 1E-10 A',
   'var p6Met = irOk && irA >= P6.amps;', 'var p6Met = irOk;'],
  /* #572, the two flux rod stops. Anchored separately because they fail separately, and the
   * third one is the load-bearing pair: dropping the IR stop's `!blockEffective` is the
   * mutation that would have shipped a stop standing for ever at power (ir_amps saturates its
   * range by ~24 %), which is the failure mode that decided the design. */
  ['the POWER RANGE flux rod stop never asserts (the 103 % stop is deleted)',
   'var prHiFluxStop = drivers.power_frac >= ROD_STOP.pr_frac;',
   'var prHiFluxStop = false;'],
  ['the INTERMEDIATE RANGE flux rod stop never asserts (the 20 % stop is deleted)',
   'var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac) && !pr.blockIrHigh;',
   'var irHiFluxStop = false;'],
  ['the IR stop stops honouring the P-10 operator block (it would stand for ever at power)',
   'var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac) && !pr.blockIrHigh;',
   'var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac);'],
  /* THE LEVER ITSELF (#601). Both anchors above were ORPHANED by this change — they named a
   * line that read `!blockEffective` — which is the "a refactor moves the line its anchor
   * names" trap, and the reason the gate reports blind spots rather than silently passing.
   * This one is the correction's own: put the stop back on the power-range lever, which is
   * what shipped from #572 until now, and see whether anything notices. */
  ['the C-1 rod stop rides the POWER RANGE block again (the #572 mis-wiring, restored)',
   'var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac) && !pr.blockIrHigh;',
   'var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac) && !pr.blockLowFlux;'],
  ['the flux stops are reported but never reach the rod_stop signal the caller acts on',
   'rod_stop: dtApproach || prHiFluxStop || irHiFluxStop,',
   'rod_stop: dtApproach,'],
  ['a flux rod stop leaks into the RUNBACK (the turbine ramps on an overpower condition)',
   '      runback: dtApproach,',
   '      runback: dtApproach || prHiFluxStop || irHiFluxStop,'],
  ['the OT setpoint temperature term is DROPPED (the setpoint never comes down to meet a hot plant)',
   "                        - OTDT.k3_per_f * ((d.tavg_c * 9 / 5 + 32) - OTDT.t_ref_f);",
   '                        - 0;'],
  ['the OT pressure term is DROPPED',
   'return OTDT.k1 + OTDT.k2_per_psi * (d.pressure_mpa * PSIA_PER_MPA - OTDT.p_ref_psia)',
   'return OTDT.k1 + 0 * (d.pressure_mpa * PSIA_PER_MPA - OTDT.p_ref_psia)'],
  ['a missing Tavg silently falls back to the STATIC setpoint instead of unavailable',
   '        if (spDyn === undefined) available = false;',
   '        if (spDyn === undefined) spDyn = f.sp;'],
  ['the K1 constant drifts 1.30 -> 1.60',
   '    k1:    1.30,',
   '    k1:    1.60,'],
  ['the approach signal is deleted (the RPS never warns, only trips)',
   '      if (dOn) dtNear = true;',
   ''],
  ['the hysteresis is removed (the bistable chatters at the line)',
   'if (of.value < of.setpoint - DT_APPROACH.clear_frac) dOn = false;',
   'if (of.value < of.setpoint - DT_APPROACH.assert_frac) dOn = false;'],
  ['the band widens 3 % -> 30 % (the warning fires half the operating map)',
   '    assert_frac: 0.03,', '    assert_frac: 0.30,'],
  /* #966: the hold. Either mutant restores the one-sample rod stop + runback nibble. */
  ['the approach hold goes back to 0 s (one noise sample stops rods and nibbles the turbine) -- #966',
   '    hold_s: DELAY.ot_delta_t', '    hold_s: 0'],
  ['the approach hold stops being CONTINUOUS (time in the band accumulates across breaks) -- #966',
   '          ? (pr.dt_held[of.id] || 0) + (dt > 0 ? dt : 0) : 0;',
   '          ? (pr.dt_held[of.id] || 0) + (dt > 0 ? dt : 0) : (pr.dt_held[of.id] || 0);'],
  ['the per-row bistable is not reported (the board tiles go dark for ever) -- #966',
   '      of.approach = dOn;', ''],
  ['the turbine-trip reactor trip comes back (P-9, #933)',
   "    if (pr.si && !pr.reactor_trip) {",
   "    if (drivers.turbine_tripped && drivers.power_frac >= 0.50 && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = 'turbine_trip'; }\n    if (pr.si && !pr.reactor_trip) {"],
  ['the containment SI hold goes back to 0.0 s (one noise sample latches SI + trip) -- #800',
   '    si_hi_ctmt_press: 2.0,', '    si_hi_ctmt_press: 0.0,'],
  ['the SI-to-reactor-trip wire is deleted (injection runs into a critical core) -- #800',
   "    if (pr.si && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = 'safety_injection'; }",
   ''],
  ['the P-7 at-power gate is deleted (the high-level trip fires during heatup)',
   '        if (f.atPower && drivers.power_frac < P7.frac) { asserted = false; gated = true; }',
   ''],
  ['the high-level setpoint drifts 87 -> 95 %',
   '    hi_pzr_level_frac:  0.87,',
   '    hi_pzr_level_frac:  0.95,'],
  ['the high-level trip function is deleted from the table',
   "      { id: 'hi_pzr_level', name: 'High pressurizer level', kind: 'rps', dir: +1,\n        sp: RPS.hi_pzr_level_frac, unit: 'frac', read: 'pzr_level_frac',\n        delay: DELAY.hi_pzr_level, atPower: true },",
   ''],
  ['a healthy plant TRIPS -- the comparison direction is inverted',
   '        asserted = f.dir > 0 ? (value >= sp) : (value <= sp);',
   '        asserted = f.dir > 0 ? (value <= sp) : (value >= sp);'],
  ['the delay is ignored, so any momentary excursion trips',
   '      var tripping = asserted && pr.held_s[f.id] >= f.delay;',
   '      var tripping = asserted;'],
  ['the hold ACCUMULATES instead of restarting (the #433 degenerate latch)',
   '      pr.held_s[f.id] = asserted ? (pr.held_s[f.id] || 0) + (dt > 0 ? dt : 0) : 0;',
   '      pr.held_s[f.id] = (pr.held_s[f.id] || 0) + (dt > 0 ? dt : 0);'],
  ['the delay never elapses, so nothing ever trips',
   '      var tripping = asserted && pr.held_s[f.id] >= f.delay;',
   '      var tripping = false;'],
  ['the reactor trip does not LATCH -- it clears when the plant recovers',
   '    if (anyRps && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = anyRps; }',
   '    pr.reactor_trip = !!anyRps;'],
  ['the SI latch keeps the LAST cause, not the first',
   '    if (anyEsfas && !pr.si && !pr.si_rearm_block) { pr.si = true; pr.si_cause = anyEsfas; }',
   '    if (anyEsfas && !pr.si_rearm_block) { pr.si = true; pr.si_cause = anyEsfas; }'],
  ['the reactor-trip latch keeps the LAST cause, not the first',
   '    if (anyRps && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = anyRps; }',
   '    if (anyRps) { pr.reactor_trip = true; pr.trip_cause = anyRps; }'],
  ['ASSERTED-NOW is reported as the latch, so a recovered plant looks still-tripping',
   '      rps_asserted_now: !!anyRps,', '      rps_asserted_now: pr.reactor_trip,'],
  ['the lead/lag is dropped -- the channel stops being rate sensitive (#433 exactly)',
   '        if (f.leadlag) value = leadLag(pr, raw, dt);', ''],
  ['the lead and lag are transposed (2/12 instead of 12/2)',
   '  var LEADLAG = { kind: \'[sourced]\', lead_s: 12.0, lag_s: 2.0,',
   '  var LEADLAG = { kind: \'[sourced]\', lead_s: 2.0, lag_s: 12.0,'],
  ['a missing reading reads as NOT ASSERTED instead of UNAVAILABLE',
   '      var available = raw !== undefined && isFinite(raw);',
   '      var available = true;'],
  ['a startup-net BLOCK suppresses every function, not just the blockable one',
   '        if (f.blockable && BLOCK_REQUEST[f.blockable] === true) { asserted = false; gated = true; }',
   '        if (BLOCK_REQUEST.low_flux === true) { asserted = false; gated = true; }'],
  /* THE TWO LEVERS ARE ONE AGAIN — the shape this whole change is undoing (#601). Every
   * blockable row reads the power-range request, so blocking either clears both, and the
   * ascension has no backstop. */
  ['the two P-10 blocks collapse back into one lever',
   'var BLOCK_REQUEST = { low_flux: pr.blockLowFlux, ir_high: pr.blockIrHigh,',
   'var BLOCK_REQUEST = { low_flux: pr.blockLowFlux, ir_high: pr.blockLowFlux,'],
  ['the INTERMEDIATE RANGE trip is deleted from the function table',
   "        sp: irAmps(IR_TRIP.frac), unit: 'A', read: 'ir_amps', delay: DELAY.ir_high_flux,",
   "        sp: 9e9, unit: 'A', read: 'ir_amps', delay: DELAY.ir_high_flux,"],
  ['the INTERMEDIATE RANGE trip is carried at the ROD STOP 20 % (the retired plant conflation)',
   '    frac: 0.25,', '    frac: 0.20,'],
  ['the INTERMEDIATE RANGE block request is never revoked below P-10',
   '    if (p10Revoke && pr.blockIrHigh) pr.blockIrHigh = false;', '    if (false) pr.blockIrHigh = false;'],
  ['the high-pressure setpoint moved off its sourced value',
   '    hi_pzr_press_psia:  2350,', '    hi_pzr_press_psia:  2425,'],
  ['the low-pressure setpoint moved off its sourced value',
   '    lo_pzr_press_psia:  1775,', '    lo_pzr_press_psia:  1500,'],
  ['the flux settings are swapped (the startup trip becomes the at-power one)',
   '    hi_flux_lo_frac:    0.35,\n    hi_flux_hi_frac:    1.15,',
   '    hi_flux_lo_frac:    1.15,\n    hi_flux_hi_frac:    0.35,'],
  ['the low-flow setpoint moved off its sourced value',
   '    lo_flow_frac:       0.87,', '    lo_flow_frac:       0.50,'],
  ['the safety-injection steam setpoint moved off its sourced value',
   '    si_lo_steam_press_psia: 327.7,', '    si_lo_steam_press_psia: 200.0,'],
  ['the psia->MPa conversion is dropped, so a psia setpoint is compared to an MPa reading',
   '        sp: RPS.hi_pzr_press_psia / PSIA_PER_MPA, unit: \'MPa\', read: \'pressure_mpa\',',
   '        sp: RPS.hi_pzr_press_psia, unit: \'MPa\', read: \'pressure_mpa\','],
  ['the margin FLOORS at zero, hiding how far past a setpoint a plant went',
   '        margin: available ? (f.dir > 0 ? sp - value : value - sp) : undefined',
   '        margin: available ? Math.max(0, f.dir > 0 ? sp - value : value - sp) : undefined'],
  ['falling below P-10 does not REVOKE the request, so it silently re-arms on the way up',
   '    if (p10Revoke && pr.blockLowFlux) pr.blockLowFlux = false;', ''],
  /* THE CONFIRMATION TIME (#752). Four, because the mechanism has four ways to be wrong and
   * three of them read as a working feature: no dwell at all (the shipped defect), a dwell that
   * never expires, a dwell measured from FIRST SEEN rather than continuously, and a timer that
   * goes NaN on an old save. Each must redden something. */
  ['the confirmation time is ZERO -- one noisy sample takes a standing block away again (#752)',
   '    confirm_s: 2.0', '    confirm_s: 0'],
  /* 60, not 1e9: the band check above catches it either way, and a constant this gate's own
   * fixtures ride against must stay small enough to RUN. 1e9 spun a fixture loop 5e10 times
   * and hung the replay rather than reddening it. */
  ['the confirmation time is far too long -- the block outlives its permissive by a minute',
   '    confirm_s: 2.0', '    confirm_s: 60'],
  ['the dwell is measured from FIRST SEEN, not CONTINUOUSLY (a dip that recovers still revokes)',
   '    pr.p10_below_s = p10Met ? 0 : (pr.p10_below_s || 0) + (dt > 0 ? dt : 0);',
   '    pr.p10_below_s = (pr.p10_below_s || 0) + (!p10Met && dt > 0 ? dt : 0);'],
  ['the old-save migration is dropped -- undefined + dt is NaN and the block never revokes again',
   '    pr.p10_below_s = p10Met ? 0 : (pr.p10_below_s || 0) + (dt > 0 ? dt : 0);',
   '    pr.p10_below_s = p10Met ? 0 : pr.p10_below_s + (dt > 0 ? dt : 0);'],
  ['the P-10 setpoint moved off its sourced 8 %', '    frac: 0.08,', '    frac: 0.50,'],
  /* CONSTRUCTION */
  ['caller blockLowFlux ignored at construction',
   '      blockLowFlux: !!opts.blockLowFlux,', '      blockLowFlux: false,'],
  ['a fresh protection system is created ALREADY TRIPPED',
   '      reactor_trip: false,                  /* LATCHED */',
   '      reactor_trip: true,'],
  ['reset does not actually clear the latch',
   '    pr.reactor_trip = false; pr.si = false;', '    pr.si = false;'],
  /* THE AFW STARTS (2026-08-20) */
  ['the lo-lo setpoint moved off the installed 17 % (toward the 0 % analysis limit)',
   '    lolo_frac: 0.17,', '    lolo_frac: 0.05,'],
  ['the lo-lo delay is zeroed (a degenerate latch reads exactly like a working feature)',
   '    sg_lolo_level: 2.0         /*', '    sg_lolo_level: 0.0         /*'],
  ['the lo-lo table row is DELETED — no trip, no starts, nothing says so',
   "      { id: 'sg_lolo_level', name: 'Low-low steam generator water level', kind: 'rps', dir: -1,\n        sp: SGLL.lolo_frac, unit: 'frac', read: 'sg_level_frac', delay: DELAY.sg_lolo_level },",
   ''],
  ['the bistable\'s second consumer is disconnected (trip fires, AFW never starts)',
   "        if (f.id === 'sg_lolo_level') sgLolo = true;   /* the bistable's second consumer */",
   ''],
  ['SI cross-wired into the TDAFW start (the source starts the motor-driven pumps only)',
   '    if (sgLolo && !pr.afas_tdafw && !pr.afas_rearm_block) { pr.afas_tdafw = true; pr.afas_tdafw_cause = \'sg_lolo_level\'; }',
   '    if ((sgLolo || pr.si) && !pr.afas_tdafw && !pr.afas_rearm_block) { pr.afas_tdafw = true; pr.afas_tdafw_cause = \'sg_lolo_level\'; }'],
  ['the SI->MDAFW start is dropped',
   "    if (pr.si && !pr.afas_mdafw && !pr.afas_rearm_block) { pr.afas_mdafw = true; pr.afas_mdafw_cause = 'si'; }",
   ''],
  ['reset leaves the AFW-start latches standing',
   '    pr.afas_mdafw = false; pr.afas_tdafw = false;', ''],
  ['the loss-of-offsite-power start is dropped (the sourced LOOP start, #507 wave 4)',
   '    if (drivers.loss_of_offsite && !pr.afas_mdafw && !pr.afas_rearm_block) {\n      pr.afas_mdafw = true; pr.afas_mdafw_cause = \'loss_of_offsite_power\';\n    }',
   ''],
  ['the LOOP start reaches only ONE pump (the source says all preferred pumps)',
   '    if (drivers.loss_of_offsite && !pr.afas_tdafw && !pr.afas_rearm_block) {\n      pr.afas_tdafw = true; pr.afas_tdafw_cause = \'loss_of_offsite_power\';\n    }',
   ''],
  /* P-11 (#507 wave 10) */
  ['the P-11 revoke is deleted (a stale block re-arms itself on the next cooldown)',
   '    if (pr.p11_above_s >= P11.confirm_s && pr.blockSI) pr.blockSI = false;',
   ''],
  ['the P-11 revoke acts on ONE sample again (#848: noise takes a standing SI block away)',
   "mpa: 13.6, confirm_kind: '[derived]', confirm_s: 2.0 };", "mpa: 13.6, confirm_kind: '[derived]', confirm_s: 0 };"],
  ['the low-pressure block\'s revoke stops being CONTINUOUS (#848)',
   "pr.lo_press_off_s = loPressPermit ? 0 : (pr.lo_press_off_s || 0) + dtPos;",
   "pr.lo_press_off_s = loPressPermit ? (pr.lo_press_off_s || 0) : (pr.lo_press_off_s || 0) + dtPos;"],
  ['the containment high-high hold goes back to 0.0 s (one sample latches spray + steam isolation) -- #848',
   '    ctmt_hihi_press:  2.0,', '    ctmt_hihi_press:  0.0,'],
  ['an SI re-arm-blocked row reports itself ARMED again (#850)',
   '        armed: available && !gated && !rearmHeld,', '        armed: available && !gated,'],
  ['an SI re-arm-blocked row reports itself TRIPPING again (#850)',
   '        tripping: tripping && !rearmHeld,', '        tripping: tripping,'],
  ['the IR trip reads the POWER RANGE again (#844: one stuck channel removes every flux trip)',
   "        sp: irAmps(IR_TRIP.frac), unit: 'A', read: 'ir_amps', delay: DELAY.ir_high_flux,",
   "        sp: IR_TRIP.frac, unit: 'frac', read: 'power_frac', delay: DELAY.ir_high_flux,"],
  ['the P-10 revoke ignores the INTERMEDIATE RANGE again (#844: a failed-low power range trips the plant on the IR)',
   '    var p10Revoke = prBelowP10 && !irAtPower;', '    var p10Revoke = prBelowP10;'],
  ['the IR rod stop reads the POWER RANGE again (#844)',
   'var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac) && !pr.blockIrHigh;',
   'var irHiFluxStop = drivers.power_frac >= ROD_STOP.ir_frac && !pr.blockIrHigh;'],
  ['the low-pressure block forgets P-7 (#842: the trip is defeatable at 50 % power)',
   'p11Below && !(drivers.power_frac >= P7.frac)', 'p11Below'],
  ['...and the low-pressure half of the revoke is deleted',
   '    if (pr.lo_press_off_s >= P11.confirm_s) pr.blockLoPress = false;', ''],
  ['the SI block gates nothing (a "blocked" shutdown plant injects anyway)',
   /* RE-CUT 2026-09-21 (#784): the line this names grew the `unblockable` exemption, which
    * ORPHANED the old anchor -- the "a refactor moves the line its anchor names" case, and the
    * gate reported it as a BLIND SPOT rather than a pass, which is the gate working. The
    * mutation's meaning is unchanged: delete the P-11 SI gate entirely. */
   "        if (f.kind === 'esfas' && f.unblockable !== true && pr.blockSI) { asserted = false; gated = true; }",
   ''],
  ['the low-pressure trip block gates nothing',
   "        if (f.id === 'lo_pzr_press' && pr.blockLoPress) { asserted = false; gated = true; }",
   ''],
  ['lo_flow loses its P-7 gate (a shutdown plant with secured RCPs reads as a loss-of-flow accident)',
   "        sp: RPS.lo_flow_frac, unit: 'frac', read: 'flow_frac', delay: DELAY.lo_flow,\n        atPower: true },",
   "        sp: RPS.lo_flow_frac, unit: 'frac', read: 'flow_frac', delay: DELAY.lo_flow },"],
  /* THE FEED-TRAIN FUNCTIONS (2026-08-21) */
  ['the hi-hi setpoint moved off the adopted 90 %',
   '    hi_hi_frac: 0.90,', '    hi_hi_frac: 0.99,'],
  ['the hi-hi TURBINE TRIP is dropped from the report (#562 — the machine stays on the line ' +
   'while the steam lines carry water)',
   '      turbine_trip_hi_level: !!pr.fwi,', '      turbine_trip_hi_level: false,'],
  ['the hi-hi turbine trip is wired to the LIVE signal instead of the latch (it un-trips ' +
   'itself the moment level recovers)',
   '      turbine_trip_hi_level: !!pr.fwi,', '      turbine_trip_hi_level: !!pr.fwi_live,'],
  ['the hi-hi row is DELETED (nothing stops an overfeed)',
   "      { id: 'hi_hi_sg_level', name: 'High-high steam generator water level', kind: 'fwi', dir: +1,\n        sp: SGLL.hi_hi_frac, unit: 'frac', read: 'sg_level_frac', delay: DELAY.hi_hi_sg_level },",
   ''],
  ['the fwi latch is disconnected from its row',
   '    if (anyFwi && !pr.fwi && !pr.fwi_rearm_block) { pr.fwi = true; pr.fwi_cause = anyFwi; }', ''],
  ['the loss-of-main-feed start is dropped',
   "    if (drivers.main_feed_lost && !pr.afas_mdafw && !pr.afas_rearm_block) {\n      pr.afas_mdafw = true; pr.afas_mdafw_cause = 'loss_of_main_feed';\n    }",
   ''],
  ['reset leaves the fwi latch standing',
   '    pr.fwi = false;', ''],
  /* 2026-10-14: the SI re-arm law */
  ['the SI re-arm clears on the DELAYED live signal again (the noise-dip re-actuation)',
   '    if (!pr.reactor_trip) pr.si_rearm_block = false;',
   '    if (!pr.si_live) pr.si_rearm_block = false;'],
  ['one Tavg sample over the setpoint undoes an aux feed STOP again (#906)',
   '    if (pr.afas_rearm_block) pr.afas_tavg_block = true;', ''],
  ['the delta-T pair trips a plant that is not operating again (#846)',
   'if (f.modes12 && irLowVoted) {', 'if (false) {'],
  ['a FAILED intermediate range disarms the delta-T pair (#846 over-reach)',
   'if (f.modes12 && irLowVoted) {',
   'if (f.modes12 && irOk && irA < P6.reset_amps) {'],
  ['the delta-T approach signal ignores the mode gate (#846)',
   "      if (!of.armed) { dOn = false; pr.dt_held[of.id] = 0; }",
   "      if (!of.available) { dOn = false; pr.dt_held[of.id] = 0; }"],
  ['the low-Tavg aux feed start stays spent after P-4 clears (#906)',
   '    if (!pr.reactor_trip) pr.afas_tavg_block = false;', ''],
  ['a standing low-Tavg signal holds the aux feed re-arm block forever (#906 HIGH-1, the old line)',
   '    if (!aSig || (aSig &', '    if ((!pr.afas_mdafw_live && !pr.afas_tdafw_live) || (false &'],
  ['an ARRIVING start signal no longer clears the aux feed re-arm block',
   '    if (!aSig || (aSig &', '    if (!aSig || (0 &'],
  ['an aux feed STOP into a standing signal no longer holds',
   '    if (!aSig || (aSig &', '    if (true || (aSig &'],
  ['an aux feed reset spends the low-low level start too (#906 over-reach)',
   "    if (sgLolo && !pr.afas_mdafw && !pr.afas_rearm_block) {", "    if (sgLolo && !pr.afas_mdafw && !pr.afas_rearm_block && !pr.afas_tavg_block) {"],
  ['the SI re-arm never clears (a reset disables automatic SI for ever)',
   '    if (!pr.reactor_trip) pr.si_rearm_block = false;', '']
];

/* ---- THE CLEAN-RUN GUARD ---------------------------------------------------------------- */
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
console.log('  run_pwr2_protection: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0) ? 1 : 0);
