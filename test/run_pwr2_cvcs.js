/* run_pwr2_cvcs.js — Layer 5 gate: charging, letdown and boron. (#479)
 *
 * THIS GATE WAS WRITTEN AFTER §31, AND IT SHOWS. Every other PWR2 gate had its mutation set
 * written from "what is this layer FOR?" and every one of them turned out blind to CONSTRUCTION —
 * ignored options, aliased tables, seeds that heal in one step, defaults nothing pinned. Fourteen
 * survivors across seven layers. So this suite carries a construction section from the first
 * commit rather than acquiring one after somebody attacks it.
 *
 * What it asserts, in order of how much it would hurt to get wrong:
 *
 *   1. LETDOWN IS AN ORIFICE. Flow must FALL as the plant depressurises. A constant-flow letdown
 *      teaches the opposite of the real coupling, and the check is a comparison across two
 *      pressures rather than a band at one.
 *   2. BORON IS A MASS BALANCE. Dilution must be FAST at high concentration and slow at low
 *      (rate ∝ C — #510 M-9: this header used to state the inverse of its own 4x check),
 *      because letdown carries the RCS concentration away. That SHAPE is the evidence the balance
 *      is real; a fitted ppm/min ramp would match a magnitude and get the shape wrong.
 *   3. THE SCALING BASIS IS DECLARED AND BOTH ALTERNATIVES ARE REPORTED. The engine picks volume;
 *      power would give a 21 % different pump. The gate prints both so the choice stays visible
 *      instead of hardening into a number nobody remembers choosing.
 *   4. CONSTRUCTION. Every option a caller can pass must reach the plant.
 *
 * Run: node test/run_pwr2_cvcs.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var E = path.join(__dirname, '..', 'engines', 'pwr2');
var LIB = path.join(E, 'pwr2_cvcs.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop',
 'pwr2_sources'].forEach(function (f) { require(path.join(E, f + '.js')); });
var RD = globalThis.RD.pwr2, W = RD.water, S = RD.sources, GEO = RD.geometry;

function loadFrom(src) {
  var root = { RD: { pwr2: { water: RD.water, core: RD.core, geometry: RD.geometry,
                             loop: RD.loop, sources: RD.sources } } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.cvcs;';
  return new Function('RD_ROOT', body)(root);
}

/* runSuite(C, rec, quiet, only) — `only` scopes a MUTATION REPLAY to the section group that
 * can see that mutation (#513, the run_pwr2_engine idiom): 'A' the sourced anchors/scaling,
 * 'B' the letdown orifice + RHR path + regen HX, 'C' the boron mass balance, 'D' inventory
 * through the real loop, 'E' construction + the vital bus, 'F' the rate actuator + lab
 * sample. The CLEAN pass runs everything; each group is also preflighted ALONE on the clean
 * build before the replays, so a group leaning on another section's setup fails loudly
 * instead of masquerading as a "caught" crash inside a replay. */
function runSuite(C, rec, quiet, only) {
  function grp(g) { return only === undefined || only === g; }
  /* #807: ppm still in the makeup path (VCT + charging line); absent (pre-#807) reads 0 */
  function TRANSIT(cv) { return cv.boron_in_transit_ppm || 0; }
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(52) +
      'got ' + got.toFixed(4) + ' want ' + want.toFixed(4) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function plant() { return S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41 }); }
  /* THE MUTATION REPLAY RUNS SHORT LOOPS; THE LIVE MEASUREMENT RUNS FULL ONES.
   *
   * MEASURED, and it is why this exists: this gate reached **25 minutes standalone**. Its boron
   * checks each simulate 10-20 plant-minutes at dt = 0.02 s, and the self-test replays the WHOLE
   * suite once per mutation -- twenty of them. That is hours of simulated plant per run, for a
   * suite whose slowest genuine measurement takes seconds.
   *
   * Same asymmetry Layer 4 and RHR use, for the same reason: the LAW being measured (ppm/min is
   * proportional to concentration; boration approaches the tank and stops) needs a real horizon,
   * while every mutation here -- a dropped transport term, a scaled seal, an unfloored demand --
   * shows up grossly in a fraction of it. The RATIO check that carries the boron claim is asserted
   * with a wider band in quiet mode and its full band in the live pass, where it means something. */
  var SCALE = quiet ? 0.15 : 1;
  var N = function (n) { return Math.max(200, Math.round(n * SCALE)); };
  var GPM = function (kgs) { return kgs / 1000 * 264.172 * 60; };

  if (grp('A')) {
  /* ---- 1. THE SOURCED ANCHORS SURVIVED THE SCALING ------------------------------------ */
  if (!quiet) console.log('\nSOURCED ANCHORS  [Ginna charging; the scaling basis is DECLARED]');
  ck('Ginna RCS volume is the sourced 5123 ft3, EXCLUDING the pressurizer', C.GINNA_RCS_M3,
     5123 * 0.0283168466, 1e-9, 'm3');
  /* #679: the denominator is the RCS-only figure PLUS Ginna's own pressurizer (747 ft3,
   * sourced ML20339A221), on the same total-inventory basis as our numerator. */
  ck('Ginna pressurizer is the sourced 650/0.87 = 747 ft3', C.GINNA_PZR_M3,
     (650 / 0.87) * 0.0283168466, 1e-9, 'm3');
  var vs = C.volumeScale();
  ckT('the volume scale is DERIVED from Layer 1, not written down',
      Math.abs(vs - C.rcsVolume() / C.GINNA_RCS_TOTAL_M3) < 1e-12 && vs > 0.1 && vs < 0.25,
      'x' + vs.toFixed(4) + ' from ' + C.rcsVolume().toFixed(2) + ' m3 against Ginna ' +
      C.GINNA_RCS_TOTAL_M3.toFixed(2));
  /* THE CHOICE, REPORTED. Volume and power bases disagree by 21 % here because this plant carries
   * 17 % less water per MWt than Ginna. Printing both keeps the decision visible. */
  var powerScale = 300 / 1520;
  if (!quiet) {
    console.log('        BASIS (D-CVCS): volume x' + vs.toFixed(4) + ' -> charging max ' +
      C.CVCS.charging_max_gpm().toFixed(1) + ' gpm  |  power x' + powerScale.toFixed(4) +
      ' would give ' + (180 * powerScale).toFixed(1) + ' gpm -- ' +
      (100 * (180 * powerScale) / C.CVCS.charging_max_gpm() - 100).toFixed(0) + ' % apart');
  }
  ckT('charging max is the sourced 180 gpm, volume-scaled',
      Math.abs(C.CVCS.charging_max_gpm() - 180 * vs) < 1e-9,
      C.CVCS.charging_max_gpm().toFixed(1) + ' gpm (Ginna 180 gpm max)');
  ckT('normal charging is the sourced 46 gpm, same basis',
      Math.abs(C.CVCS.charging_normal_gpm() - 46 * vs) < 1e-9,
      C.CVCS.charging_normal_gpm().toFixed(1) + ' gpm (Ginna 46 gpm normal)');
  /* SEAL INJECTION IS UNSCALED, and this check has to live HERE as well as in the cross-file
   * bases gate. The mutation that scales it belongs to this file's self-test, and a self-test can
   * only see what its own suite asserts -- a property checked exclusively in another gate is
   * invisible to this one's mutations. The duplication is the price of that, and it is small. */
  ckT('seal injection is the sourced per-pump figure with NO scale factor',
      Math.abs(C.sealInjectionGpm() - 5 * C.CVCS.rcp_count) < 1e-12 &&
      Math.abs(C.sealInjectionGpm() - 5 * C.CVCS.rcp_count * vs) > 1,
      C.sealInjectionGpm().toFixed(1) + ' gpm = WTSM 5 gpm/RCP x ' + C.CVCS.rcp_count +
      ' pump; scaled it would be ' + (5 * C.CVCS.rcp_count * vs).toFixed(1) +
      ' -- a seal does not shrink because the PLANT is smaller (owner ruling 2026-08-15)');
  ckT('the boric acid tank sits inside the sourced RWST band',
      C.CVCS.boric_acid_ppm >= 2000 && C.CVCS.boric_acid_ppm <= 2500,
      C.CVCS.boric_acid_ppm + ' ppm; ML11223A220 gives 2,000-2,500');
  }

  if (grp('B')) {
  /* ---- 2. LETDOWN IS AN ORIFICE ------------------------------------------------------- */
  if (!quiet) console.log('\nLETDOWN  [an ORIFICE: flow must FALL as the plant depressurises]');
  var sysN = plant(), cvN = C.createCVCS({});
  var rN = C.stepCVCS(cvN, sysN, 0.02);
  /* LETDOWN CARRIES CHARGING **PLUS SEAL INJECTION**, which is the balance WTSM §4.1 states:
   * "This flow, plus the 55 gpm normal charging, results in a total of 75 gpm returning to the
   * RCS, matching the letdown flow." Seal injection is an inflow the operator does not command,
   * so letdown has to carry it or inventory climbs on its own. */
  ck('at NOP the orifice passes charging PLUS seal injection', GPM(rN.letdown_kgs),
     C.CVCS.charging_normal_gpm() + C.sealInjectionGpm(), 1e-6, 'gpm');
  ckT('...and charging balances it, so inventory holds', Math.abs(rN.net_kgs) < 1e-9,
      'net ' + rN.net_kgs.toExponential(2) + ' kg/s at the normal lineup');
  /* THE COMPARISON, not a band. Half the pressure difference is 1/sqrt(2) of the flow. */
  var sysLo = plant(); sysLo.P = 8.74;   /* dP halved: (15.41-2.07)/2 + 2.07 */
  var cvLo = C.createCVCS({}), rLo = C.stepCVCS(cvLo, sysLo, 0.02);
  ck('halving the pressure difference gives 1/sqrt(2) of the flow',
     rLo.letdown_kgs / rN.letdown_kgs, Math.SQRT1_2, 1e-6, '(ratio)');
  ckT('letdown WEAKENS on a depressurisation  [the teachable coupling]',
      rLo.letdown_kgs < rN.letdown_kgs * 0.75,
      GPM(rLo.letdown_kgs).toFixed(2) + ' gpm at 1268 psia against ' +
      GPM(rN.letdown_kgs).toFixed(2) + ' at 2235 -- so a set-and-forget lineup OVER-CHARGES ' +
      'during a cooldown');
  var sysBP = plant(); sysBP.P = 1.0;    /* below the letdown backpressure */
  ckT('below its own backpressure the orifice STOPS, it does not reverse',
      C.stepCVCS(C.createCVCS({}), sysBP, 0.02).letdown_kgs === 0,
      'a sqrt of a negative dP would be NaN, and a signed one would run letdown backwards');
  ckT('an isolated orifice passes nothing',
      C.stepCVCS(C.createCVCS({ letdownOpen: 0 }), plant(), 0.02).letdown_kgs === 0,
      'letdownOpen = 0');

  /* ---- 2b. THE RHR LOW-PRESSURE LETDOWN PATH (#510 H-2, owner-ruled 2026-08-23) --------
   * Sourced at the code: on shutdown cooling, letdown comes FROM the RHR system through the
   * HCV-128 cross-connect (WTSM ch.19 / §4.1.4.5; NUREG-1431 Bases' "low pressure letdown
   * control"), bypassing the orifice's 300 psi backpressure — which is what stranded the
   * Mode 4 preset's 5 gpm of seal injection and sent it water-solid at 75 min. */
  var sysRl = plant(); sysRl.P = 1.0;                    /* below the orifice backpressure */
  var rRl = C.stepCVCS(C.createCVCS({}), sysRl, 0.02, { rhr_letdown_ok: true });
  ckT('below the orifice backpressure the RHR path letdowns at the NORMAL magnitude',
      Math.abs(rRl.letdown_kgs - C.normalLetdownKgs()) < 1e-9,
      GPM(rRl.letdown_kgs).toFixed(2) + ' gpm at 145 psia with the RHR suction open');
  ckT('...only WHILE the RHR suction is open — the driver absent means the old orifice law',
      C.stepCVCS(C.createCVCS({}), (function () { var s = plant(); s.P = 1.0; return s; })(),
                 0.02).letdown_kgs === 0,
      'same 145 psia plant, no rhr_letdown_ok: letdown 0 (the pre-#510 shape, kept at power)');
  /* ⚠ THIS CHECK IS THE OLD ONE INVERTED, AND THAT IS DELIBERATE (#624 item 14, HR10). It used
   * to read "…and the operator's letdown fraction still owns the path — letdownOpen 0 passes
   * nothing through either path", and it PINNED THE DEFECT: the RHR cross-connect was gated and
   * scaled by the orifice lineup, so shutting the orifices shut the path the source says carries
   * cold letdown, and a Mode 4/5 plant with a correct shut-orifice board went solid on its own
   * seal injection. HCV-128 is a different valve and the source has it wide open here (the
   * quote is on the code). Refitting a test to a change is normally the sin; this one is
   * refitted because the CLAIM was wrong, and the claim is what a check is for. */
  ckT('the orifices are NOT the cross-connect: a SHUT orifice lineup still letdowns on RHR',
      Math.abs(C.stepCVCS(C.createCVCS({ letdownOpen: 0 }), sysRl, 0.02,
                          { rhr_letdown_ok: true }).letdown_kgs - C.normalLetdownKgs()) < 1e-12,
      'letdownOpen 0 + RHR suction open at 145 psia -> ' +
      GPM(C.stepCVCS(C.createCVCS({ letdownOpen: 0 }), sysRl, 0.02,
                     { rhr_letdown_ok: true }).letdown_kgs).toFixed(2) +
      ' gpm through HCV-128 (WTSM ch.19: "fully open")');
  /* ---- THE PROTECTIVE ISOLATE (#624 item 14) — one flag, BOTH paths, and neither of them is
   * the operator's lineup. A shut orifice lineup and an isolated plant both read zero flow, so
   * the discriminator is that the isolate stops the path a shut lineup does NOT. */
  var cvIso = C.createCVCS({ letdownIsolated: true });
  ckT('the 17 % protective isolate stops the RHR cross-connect too',
      C.stepCVCS(cvIso, sysRl, 0.02, { rhr_letdown_ok: true }).letdown_kgs === 0 &&
      cvIso.letdownOpen === 1,
      'isolated at 145 psia with RHR open: 0 kg/s — and letdownOpen still 1, the operator\'s ' +
      'selection untouched (#200: take the flow, leave the selector)');
  ckT('...and the orifice as well, at operating pressure with the lineup fully open',
      C.stepCVCS(C.createCVCS({ letdownIsolated: true, letdownOpen: 1 }), plant(), 0.02)
        .letdown_kgs === 0,
      '2235 psia, letdownOpen 1, isolated: 0 gpm — a lineup that would otherwise pass ' +
      GPM(C.stepCVCS(C.createCVCS({}), plant(), 0.02).letdown_kgs).toFixed(2) + ' gpm');
  ckT('the isolate is REPORTED, not inferred from a zero flow',
      C.stepCVCS(C.createCVCS({ letdownIsolated: true }), plant(), 0.02).letdown_isolated === true &&
      C.stepCVCS(C.createCVCS({}), plant(), 0.02).letdown_isolated === false,
      'a shut orifice lineup at low pressure gives the same zero — the flag says which');
  ckT('at power the two paths agree — the RHR driver moves NOTHING at 2235 psia',
      Math.abs(C.stepCVCS(C.createCVCS({}), plant(), 0.02, { rhr_letdown_ok: true }).letdown_kgs -
               C.stepCVCS(C.createCVCS({}), plant(), 0.02).letdown_kgs) < 1e-12,
      'the orifice is calibrated to the normal flow at operating pressure, so max() is a tie');

  /* ---- 2c. THE REGENERATIVE HX (#510 H-2): letdown pre-heats the return ---------------- */
  var sysRg = plant();
  function coldNode(sy) {
    for (var q = 0; q < sy.nodes.length; q++) if (sy.nodes[q].id === 'cold_leg') return sy.nodes[q];
  }
  var rRg = C.stepCVCS(C.createCVCS({}), sysRg, 0.02);
  var rIso = C.stepCVCS(C.createCVCS({ letdownOpen: 0 }), plant(), 0.02);
  ckT('with letdown in service the return arrives NEAR the cold leg (regen recovery), and ' +
      'with letdown isolated it arrives COLD',
      rRg.sources[0].h > 0.8 * coldNode(sysRg).h && rIso.sources[0].h < 0.5 * coldNode(sysRg).h,
      'in-service h ' + rRg.sources[0].h.toFixed(0) + ' vs isolated h ' +
      rIso.sources[0].h.toFixed(0) + ' kJ/kg against a ' + coldNode(sysRg).h.toFixed(0) +
      ' kJ/kg cold leg — the ~10 % residual cold-injection effect is the real one');
  }

  if (grp('C')) {
  /* ---- 3. BORON IS A MASS BALANCE, AND THE SHAPE PROVES IT ---------------------------- */
  if (!quiet) console.log('\nBORON  [a mass balance -- the SHAPE is the evidence, not the rate]');
  function dilute(from, minutes) {
    var sys = plant(), cv = C.createCVCS({ boron_ppm: from, makeupSource: 'dilute' });
    for (var i = 0; i < N(minutes * 3000); i++) C.stepCVCS(cv, sys, 0.02);
    return from - cv.boron_ppm;
  }
  var dHi = dilute(1400, 10), dLo = dilute(350, 10);
  ckT('dilution REMOVES boron', dHi > 0 && dLo > 0,
      dHi.toFixed(1) + ' ppm in 10 min from 1400; ' + dLo.toFixed(1) + ' from 350');
  /* THE DISCRIMINATING CHECK. Letdown carries the RCS concentration out, so ppm/min is
   * proportional to the concentration itself: 4x the boron, ~4x the removal rate. A fitted ramp
   * would remove the same ppm/min at both ends. */
  ck('ppm/min is PROPORTIONAL to concentration  [4x boron -> 4x rate]',
     dHi / dLo, 4.0, quiet ? 1.2 : 0.35, '(ratio)');
  var cvB = C.createCVCS({ boron_ppm: 700, makeupSource: 'borate' });
  var sysB = plant();
  for (var b = 0; b < N(30000); b++) C.stepCVCS(cvB, sysB, 0.02);
  ckT('boration RAISES boron toward the boric acid tank, never past it',
      cvB.boron_ppm > 700 && cvB.boron_ppm < C.CVCS.boric_acid_ppm,
      cvB.boron_ppm.toFixed(1) + ' ppm after 10 min against a ' + C.CVCS.boric_acid_ppm +
      ' ppm source');
  /* SAFETY INJECTION CARRIES RWST BORON (#510 M-1): the sourced 2,500 ppm concentration was
   * defined and read by NOTHING — thousands of kg injected moved the RCS boron by zero. The
   * caller hands the injected stream to this ledger; injection AT the RCS's own concentration
   * is neutral (the discriminator that separates the term from a fitted ramp). */
  ckT('SI RAISES boron toward the RWST concentration — and SI at the RCS\'s own ppm is ' +
      'NEUTRAL (#510 M-1)',
      (function () {
        var s1 = plant(), c1 = C.createCVCS({ boron_ppm: 700 });
        var s2 = plant(), c2 = C.createCVCS({ boron_ppm: 700 });
        var s3 = plant(), c3 = C.createCVCS({ boron_ppm: 700 });
        for (var q = 0; q < N(3000); q++) {
          C.stepCVCS(c1, s1, 0.02, { si_kgs: 5, si_ppm: 2500 });
          C.stepCVCS(c2, s2, 0.02);
          C.stepCVCS(c3, s3, 0.02, { si_kgs: 5, si_ppm: 700 });
        }
        /* the margin RIDES WITH THE WINDOW (#513): +15 ppm was calibrated to the live 60 s;
         * the quiet 9 s window moves ~2-4 ppm, and before the scoped preflight existed this
         * check was silently RED inside every full quiet replay — a hollow catch the old
         * whole-suite replays laundered into their per-mutation red counts */
        var margin = 15 * N(3000) / 3000;
        return c1.boron_ppm > c2.boron_ppm + margin && c1.boron_ppm < 2500 &&
               Math.abs(c3.boron_ppm - c2.boron_ppm) < 0.5;
      })(), N(3000) * 0.02 + ' s at 5 kg/s of 2,500 ppm RWST water against the untouched twin');
  /* A MATCHED LINEUP MUST HOLD BORON **WHILE INVENTORY IS CHANGING** -- and that is the only
   * place the re-concentration term is observable. Adding water at the RCS's own concentration
   * cannot shift concentration, so the transport term (+C*dM/M) and the re-concentration term
   * (-C*dM/M) must cancel EXACTLY. The first version of this check ran the balanced lineup, where
   * dM = 0 and both terms are zero -- it passed with the re-concentration term deleted, because
   * there was nothing for it to do. A conservation check on a system with no net flow is a check
   * on nothing. */
  var cvM = C.createCVCS({ boron_ppm: 700, makeupSource: 'match',
                           chargingDemand: 1, letdownOpen: 0 });
  var sysM = plant();
  for (var m = 0; m < N(30000); m++) {
    var rM = C.stepCVCS(cvM, sysM, 0.02);
    S.stepPlant(sysM, 0.02, { corePower: 300000, sgDuty: 300000, sources: rM.sources });
  }
  ck('a MATCHED lineup holds boron WHILE inventory changes', cvM.boron_ppm, 700, 1e-6, 'ppm');
  /* BORON CANNOT REACH ZERO, AND THAT IS THE BALANCE'S DOING, NOT THE CLIP'S. dC/dt is
   * proportional to -C, so dilution decays ASYMPTOTICALLY: from 5 ppm, 20 minutes of maximum
   * charging with letdown open bottoms out at 4.385 ppm, and even an absurd 50-second step from
   * 1e-9 ppm stays positive. The engine's `if (cv.boron_ppm < 0)` clip is therefore UNREACHABLE
   * under any lineup this layer can produce -- deleting it reddens nothing, and it was measured
   * rather than assumed (D1 §31.1d: a surviving mutation may mean the gate is blind OR the
   * mutated thing does not matter, and only measurement separates them).
   *
   * The clip stays as a guard against a FUTURE step-change source -- an ECCS or RHR slug large
   * enough to overshoot in one step -- and carries no mutation, because a mutation that cannot
   * fail is noise in a self-test that exists to prove things CAN. */
  ckT('dilution decays asymptotically -- the floor is the PHYSICS, not a clip',
      (function () {
        var sy = plant(), cv = C.createCVCS({ boron_ppm: 5, makeupSource: 'dilute',
                                              chargingDemand: 1, letdownOpen: 1 });
        var lo = 1e9;
        for (var q = 0; q < N(60000); q++) { C.stepCVCS(cv, sy, 0.02); if (cv.boron_ppm < lo) lo = cv.boron_ppm; }
        return lo > 0 && isFinite(lo);
      })(), 'bottoms at 4.385 ppm from 5 over 20 min at max charge -- proportional decay, so ' +
      'zero is approached and never crossed');
  }

  if (grp('F')) {
  /* ---- 3b. THE RATE ACTUATOR (#507 wave 1) --------------------------------------------
   * A commanded ppm/s realized as a BLENDER: the step inverts the balance for the blend
   * concentration, clamped to [0, tank]. THE CLAMP IS THE CEILING — no ppm/s constant —
   * so the achievable rate is inFlow*(C_tank − C)/M and the proportional-to-C dilution
   * shape survives the actuator. */
  if (!quiet) console.log('\nRATE ACTUATOR  [a commanded ppm/s, blender-shaped, tank-clamped]');
  /* THE DELIVERED RATE IS PUBLISHED, AND IT IS THE BALANCE'S OWN (#654, owner-ruled 2026-09-07).
   * With a small charging lineup the pure-water clamp binds and the plant dilutes slower than
   * the command; the kernel's batch totalizer used to count the command and landed every such
   * dose short (719 -> 638 against 600 asked at hot zero power). `boron_rate_delivered` is what
   * the makeup path actually moves concentration by, ppm/s — asserted against the realised
   * d(ppm)/dt of the very same steps, and asserted to sit UNDER the command where the clamp
   * binds. Both halves are needed: a field that echoed the command would pass the first only. */
  (function () {
    var s = plant(), cv = C.createCVCS({ boron_ppm: 719, boron_rate_cmd: -0.05, chargingDemand: 0.1 });
    C.stepCVCS(cv, s, 0.02);                           /* one step to seed the field */
    /* #807: what the blender meters enters the MAKEUP PATH first (VCT / charging line) and
     * reaches the RCS later, so "realised" is the RCS change PLUS the change in what is in
     * transit — the dose is conserved, and on the pre-#807 plant (no transit) this is the
     * old assertion exactly. */
    var b0 = cv.boron_ppm + TRANSIT(cv), sum = 0, n = 0;
    for (var q = 0; q < 50; q++) { C.stepCVCS(cv, s, 0.02); sum += cv.boron_rate_delivered; n++; }
    var realised = (cv.boron_ppm + TRANSIT(cv) - b0) / (50 * 0.02);
    ck('boron_rate_delivered IS the realised d(ppm)/dt of the makeup path', sum / n, realised, 2e-4, 'ppm/s');
    ckT('...and sits UNDER the -0.05 command when the pure-water clamp binds (small charging lineup)',
        sum / n < 0 && sum / n > -0.05 + 0.005,
        'delivered ' + (sum / n).toFixed(4) + ' ppm/s against -0.0500 commanded');
    var cvIdle = C.createCVCS({ boron_ppm: 719, boron_rate_cmd: 0 });
    C.stepCVCS(cvIdle, plant(), 0.02);
    ck('...and reads exactly 0 with no rate commanded (the match lineup shifts nothing)', cvIdle.boron_rate_delivered, 0, 0, 'ppm/s');
  })();
  ckT('a rate command RETURNED to 0 is bit-identical to a never-commanded lineup from the ' +
      'same state (#510 LOW rebuild: the old form set 0 on a fresh object whose DEFAULT is ' +
      'already 0 — two constructor defaults compared, a check that could never fail)',
      (function () {
        var s1 = plant(), s2 = plant();
        var c1 = C.createCVCS({}), c2 = C.createCVCS({});
        c2.boron_rate_cmd = 0.05;                     /* USE the actuator... */
        for (var q = 0; q < N(1500); q++) C.stepCVCS(c2, s2, 0.02);
        c2.boron_rate_cmd = 0;                        /* ...then idle it */
        c1.boron_ppm = c2.boron_ppm;                  /* equalize the states */
        /* #807: the makeup path's holdups are PLANT state (water in a pipe), not actuator
         * state — equalized too, so this still catches a residue in the ACTUATOR */
        c1._vctExcess = c2._vctExcess; c1._lineExcess = c2._lineExcess;
        for (q = 0; q < N(1500); q++) { C.stepCVCS(c1, s1, 0.02); C.stepCVCS(c2, s2, 0.02); }
        return c1.boron_ppm === c2.boron_ppm;
      })(), 'residual actuator state after use would red this; the old vacuous form could not');
  var cvR = C.createCVCS({ boron_ppm: 700, chargingDemand: 0.5, letdownOpen: 1 });
  cvR.boron_rate_cmd = 0.02;
  var sysR = plant();
  for (var r2 = 0; r2 < N(6000); r2++) C.stepCVCS(cvR, sysR, 0.02);
  /* #807: METERED = what the blender put into the path — RCS change plus what is in transit */
  ck('an unclamped mid-range command is METERED exactly (ppm/s achieved)',
     (cvR.boron_ppm + TRANSIT(cvR) - 700) / (N(6000) * 0.02), 0.02, 0.001, 'ppm/s');
  /* the ceiling: a firehose demand achieves exactly what tank concentration and the current
   * lineup can carry — measured against the closed form, not a remembered number */
  var cvF = C.createCVCS({ boron_ppm: 700, chargingDemand: 0.5, letdownOpen: 1 });
  cvF.boron_rate_cmd = 99;
  var sysF = plant();
  var res0 = C.stepCVCS(cvF, sysF, 0.02);
  var Mf = 0;
  for (var kf = 0; kf < sysF.nodes.length; kf++) Mf += sysF.nodes[kf].V * W.rho_from_h(sysF.nodes[kf].h, sysF.P);
  var ceil = (res0.charging_kgs + res0.seal_kgs) * (C.CVCS.boric_acid_ppm - 700) / Mf;
  var cF0 = cvF.boron_ppm + TRANSIT(cvF);
  for (r2 = 0; r2 < N(3000); r2++) C.stepCVCS(cvF, sysF, 0.02);
  ck('a firehose demand is CLAMPED to the tank-and-lineup ceiling',
     (cvF.boron_ppm + TRANSIT(cvF) - cF0) / (N(3000) * 0.02), ceil, ceil * 0.05, 'ppm/s');
  ckT('a firehose DILUTION stays PROPORTIONAL to concentration through the actuator — fast ' +
      'at high boron, slow at low (#510 M-9: the old name said the inverse of the assertion)',
      (function () {
        function rate(ppm) {
          var cv = C.createCVCS({ boron_ppm: ppm, chargingDemand: 0.5, letdownOpen: 1 });
          cv.boron_rate_cmd = -99;
          var sy = plant(), p0 = cv.boron_ppm;
          for (var q = 0; q < N(3000); q++) C.stepCVCS(cv, sy, 0.02);
          return (p0 - cv.boron_ppm) / (N(3000) * 0.02);
        }
        var hi = rate(1400), lo = rate(350);
        return hi / lo > 3.4 && hi / lo < 4.6;      /* ~4x, the balance's own proportionality */
      })(), 'C_in clamps at 0, so dilution rate stays proportional to concentration');
  /* ---- 3c. THE MAKEUP PATH'S HOLDUP (#807 item 1) ------------------------------------
   * Owner, playtest of 1.8.0-rc6: "When setting boron the changes start immediately which makes
   * it not seem realistic." Measured before: +10 ppm at hot full power moved power -0.26 % in
   * 4 s. Sourced routing (WTSM §4.1.3.2): boration enters at the charging pump suction, dilution
   * enters the VCT and must "drain from the top of the VCT to the charging pump suction". Each
   * claim below is asserted on the RCS concentration itself, and each has a mutation. */
  function doseRun(rate, secs, stopAt) {
    var cv = C.createCVCS({ boron_ppm: 700 }), sy = plant(), t = 0, met = 0, arr = [], dt = 0.02;
    cv.boron_rate_cmd = rate;
    for (var q = 0; q < Math.round(secs / dt); q++) {
      if (stopAt != null && t >= stopAt) cv.boron_rate_cmd = 0;
      C.stepCVCS(cv, sy, dt); t += dt; met += cv.boron_rate_delivered * dt;
      arr.push({ t: t, dC: cv.boron_ppm - 700, met: met, arriving: cv.boron_rate_arriving || 0,
                 delivered: cv.boron_rate_delivered });
    }
    return { cv: cv, sy: sy, rows: arr };
  }
  function t50(rows) {           /* first time the RCS receives half of what the blender meters */
    for (var i = 0; i < rows.length; i++)
      if (rows[i].delivered !== 0 && rows[i].arriving / rows[i].delivered >= 0.5) return rows[i].t;
    return Infinity;
  }
  (function () {
    var b = doseRun(+0.02, N(1200) * 1.0 > 600 ? 1200 : 600, null);
    var r5 = b.rows[Math.round(5 / 0.02) - 1];
    ckT('a BORATION does not reach the RCS in the same step — after 5 s the RCS has under 15 % ' +
        'of what the blender metered (#807; was 100 %)',
        r5.met > 0 && r5.dC / r5.met < 0.15,
        'RCS +' + r5.dC.toFixed(4) + ' ppm of +' + r5.met.toFixed(4) + ' metered at 5 s (' +
        (100 * r5.dC / r5.met).toFixed(1) + ' %)');
    var last = b.rows[b.rows.length - 1];
    ckT('...but it is a DELAY, not a loss: at 10 min the RCS receives over 90 % of the metered rate',
        last.arriving / last.delivered > 0.9,
        'arriving ' + last.arriving.toFixed(5) + ' of ' + last.delivered.toFixed(5) + ' ppm/s');
    var d = doseRun(-0.02, 1200, null);
    var tb = t50(b.rows), td = t50(d.rows);
    ckT('a DILUTION goes through the VCT and is at least 3x slower to arrive than a boration ' +
        '(WTSM §4.1.3.2: dilution water must "drain from the top of the VCT")',
        isFinite(td) && td > 3 * tb,
        'half-arrival: boration ' + tb.toFixed(0) + ' s, dilution ' + td.toFixed(0) + ' s');
    var c = doseRun(-0.02, 3600, 120);
    var atStop = c.rows[Math.round(120 / 0.02) - 1], end = c.rows[c.rows.length - 1];
    ckT('the dose is CONSERVED: stop the blender and the RCS keeps moving until it has received ' +
        'what was metered (within 2 % after an hour)',
        end.dC < atStop.dC - 0.1 && Math.abs(end.dC - atStop.met) < 0.02 * Math.abs(atStop.met),
        'metered ' + atStop.met.toFixed(3) + ' ppm by the stop (RCS ' + atStop.dC.toFixed(3) +
        '); RCS ' + end.dC.toFixed(3) + ' ppm an hour later');
    var z = doseRun(-0.02, 300, 120);
    var tr0 = TRANSIT(z.cv), c0 = z.cv.boron_ppm;
    z.cv.isolated = true;
    for (var q = 0; q < 3000; q++) C.stepCVCS(z.cv, z.sy, 0.02);
    ckT('no charging flow, no transit — the dose waits in the pipe (isolated 60 s)',
        tr0 < -0.01 && TRANSIT(z.cv) === tr0 && z.cv.boron_ppm === c0,
        TRANSIT(z.cv).toFixed(4) + ' ppm held in transit, RCS ' + z.cv.boron_ppm.toFixed(4) + ' unchanged');
  })();
  /* the lab sample: request -> pending -> posts with a new seq; a pending sample is not
   * re-drawn (the timer is shortened white-box — 1800 s is a counter, not physics) */
  ckT('the lab sample posts on expiry and a pending sample is not re-drawn',
      (function () {
        var cv = C.createCVCS({ boron_ppm: 712 }), sy = plant();
        if (cv.sample_seq !== 1 || typeof cv.sample_ppm !== 'number') return false;
        C.requestBoronSample(cv);
        if (!(cv._sample_timer > 0)) return false;
        cv._sample_timer = 100;
        C.requestBoronSample(cv);                    /* must NOT reset to 1800 */
        if (cv._sample_timer !== 100) return false;
        cv._sample_timer = 0.01;
        C.stepCVCS(cv, sy, 0.02);
        return cv._sample_timer === 0 && cv.sample_seq === 2 && cv.sample_ppm === Math.round(cv.boron_ppm);
      })(), 'seeded seq 1 at boot; request; expiry posts the rounded RCS ppm as seq 2');
  }

  if (grp('D')) {
  /* ---- 4. IT DRIVES THE REAL LOOP ----------------------------------------------------- */
  if (!quiet) console.log('\nINVENTORY  [the sources go straight into Layer 3, unmodified]');
  /* MEASURE THE LEDGER, NOT THE RECONSTRUCTION -- and this cost a blind spot to learn.
   *
   * There are two ways to ask what a plant weighs. `sys.M_total` is the LEDGER: Layer 2 moves it
   * only by boundary sources, so it tracks charging and letdown exactly. `SUM V*rho(h,P)` is
   * RECONSTRUCTED from the state, and a rigid loop pins V -- so it can only represent inventory
   * the property table has a PRESSURE for.
   *
   * Measured, with letdown's sign flipped so 61 kg goes the wrong way:
   *     clean     P 2608 psia   M_total -30.7 kg   SUM V*rho 16917.6
   *     MUTATED   P 2611 psia   M_total +31.0 kg   SUM V*rho 16918.0   <-- unchanged
   * 2611 psia is 18.0 MPa, the property table's ceiling EXACTLY. The mutated plant pegged there
   * and the two mass measures silently diverged by 61 kg. The ledger caught the defect perfectly;
   * the reconstruction could not, and it was the reconstruction being checked.
   *
   * This is the third time this session a probe read numbers from a plant outside its valid
   * regime (D1 §29.5, §31.1b). The regime is now ASSERTED rather than assumed. */
  var sysI = plant();
  var cvI = C.createCVCS({ chargingDemand: 1, letdownOpen: 0 });   /* max charge, no letdown */
  /* TEN SECONDS, NOT SIXTY, AND THE REASON IS THE ENVELOPE. This probe drives 300 MW into a loop
   * whose sink is a fixed number rather than a modelled SG, so pressure climbs on the thermal
   * imbalance alone -- 2235 -> 2602 psia in 5 s before charging contributes anything. At 15 s it
   * reaches 2611 psia, which is 18.0 MPa, the property table's ceiling, and from there the ledger
   * and the reconstruction part company: 0.0012 % at 10 s, 0.44 % at 60 s.
   *
   * The first version ran 60 s and read the reconstruction, so it was reporting a plant that had
   * been pinned at the ceiling for three quarters of the run. FOURTH unphysical fixture this
   * session. The window is now inside the envelope and the guard below ASSERTS that it is. */
  /* ⚠ AND THE 10 s WINDOW WAS NOT ENOUGH — THE FIXTURE RAILED AT 5 s, ON BOTH PLANTS (#574).
   * Shortening 60 -> 10 s cut the DIVERGENCE to 0.0109 %, comfortably under the 1e-3 band, and
   * everyone read that as "inside the envelope". It was not: measured 2026-08-28, this fixture
   * is pinned at 2611 psia — 18.0 MPa, the table ceiling, EXACTLY — from **5 s** onward, dry.
   * The band was measuring how far a railed plant had drifted, not whether it had railed.
   *
   * #574's metal walls changed the enthalpy distribution while the pressure was railed and took
   * the divergence to 0.153 %, which is what surfaced it. THE DRIVE IS THE PROBLEM: 300 MW into
   * a loop whose sink is a fixed number rather than a modelled SG, with no compressible volume,
   * has nowhere to put the redistribution. Halved to 150 MW the plant stays INSIDE the envelope
   * on both — 2398 psia dry, 2466 with walls — and the divergence collapses to 0.0007 %, three
   * orders better than the old fixture managed dry. The charging result is untouched: dM = 21.7 kg
   * at 300, 150, 60 and 30 MW, because the power was scenery and the charging is the subject.
   * The envelope is now asserted DIRECTLY below, not through a proxy for it. */
  var M0 = sysI.M_total;
  var rI = null;
  for (var t = 0; t < 500; t++) {
    rI = C.stepCVCS(cvI, sysI, 0.02);
    S.stepPlant(sysI, 0.02, { corePower: 150000, sgDuty: 150000, sources: rI.sources });
  }
  var M1 = sysI.M_total;
  var recon = 0; sysI.nodes.forEach(function (n) { recon += n.V * W.rho_from_h(n.h, sysI.P); });
  ckT('max charging with letdown isolated ADDS inventory through the loop', M1 > M0,
      (M1 - M0).toFixed(1) + ' kg in 10 s at ' + C.CVCS.charging_max_gpm().toFixed(1) +
      ' gpm  [the LEDGER, not the reconstruction]');
  /* THE SATURATION GUARD. Ledger and reconstruction must agree, or the plant has left the
   * envelope the property table can represent and every number read from it is suspect. Nothing
   * reported this when it happened -- the run looked entirely normal. */
  /* THE ENVELOPE, ASSERTED DIRECTLY. This is the check the divergence band was standing in for,
   * and it would have caught the railed fixture on day one instead of waiting for a physics
   * change to widen the proxy past its threshold. 18.0 MPa is the property table's own ceiling. */
  ckT('the plant stayed INSIDE the property envelope  [the precondition, not a proxy for it]',
      sysI.P < 17.9,
      (sysI.P * 145.037738).toFixed(0) + ' psia against the table ceiling at 2611 -- the 300 MW ' +
      'form of this fixture railed there at 5 s and the divergence band read it as healthy');
  ckT('the ledger and the reconstructed inventory still AGREE  [envelope guard]',
      Math.abs(M1 - recon) / M1 < 1e-3,
      'ledger ' + M1.toFixed(1) + ' vs reconstructed ' + recon.toFixed(1) + ' kg (' +
      (100 * Math.abs(M1 - recon) / M1).toFixed(4) + ' %) -- a plant pinned at the table ceiling ' +
      'reads a plausible mass and is not one');
  /* AND THE OTHER DIRECTION, because the fill probe isolates letdown and so never exercises its
   * SIGN. Letdown enters Layer 3 as a NEGATIVE source; flipped positive it would add inventory
   * while the readout still called it letdown -- and nothing above would have noticed. */
  var sysD = plant();
  var cvD = C.createCVCS({ chargingDemand: 0, letdownOpen: 1 });
  var D0 = sysD.M_total;
  for (var td = 0; td < 500; td++) {
    var rD = C.stepCVCS(cvD, sysD, 0.02);
    S.stepPlant(sysD, 0.02, { corePower: 300000, sgDuty: 300000, sources: rD.sources });
  }
  var D1 = sysD.M_total;
  ckT('letdown with charging secured REMOVES inventory  [the sign, through the loop]', D1 < D0,
      (D1 - D0).toFixed(1) + ' kg in 10 s -- a positive-signed letdown would ADD here while ' +
      'still reading as letdown');

  ckT('the fill rate is REPORTED, never banded',
      isFinite(C.maxFillRateFracPerMin(sysI)) && C.maxFillRateFracPerMin(sysI) > 0,
      (100 * C.maxFillRateFracPerMin(sysI)).toFixed(2) + ' %/min of RCS mass -- NO BAND ' +
      'ASSERTED; the pressurizer level this becomes is #472\'s, not this layer\'s');
  /* CHARGING MUST BE COLDER THAN **THE NODE IT ENTERS** -- not colder than some fixed reference.
   * The first version compared against h_l(304.5 degC), a constant, and it caught the "charging
   * arrives at loop temperature" mutation only because a 60-second run had heated the plant past
   * that constant. Shortening the window to stay inside the envelope made the same check go
   * BLIND: at 10 s the cold leg is 289 degC, below the constant, so the mutated value passed.
   *
   * A check whose subject is a RELATIONSHIP ("colder than the loop") must compare against the
   * loop, or it is measuring the fixture's history instead of the property. */
  var coldLegH = null;
  sysI.nodes.forEach(function (n) { if (n.id === 'cold_leg') coldLegH = n.h; });
  ckT('charging arrives COLDER THAN THE NODE IT ENTERS  [a local cooldown, not just a fill]',
      rI.sources[0].h < coldLegH - 100,
      rI.sources[0].h.toFixed(0) + ' kJ/kg into a cold leg at ' + coldLegH.toFixed(0) +
      ' -- teachable, and the reason charging moves a cold-leg temperature the operator sees');
  }

  if (grp('E')) {
  /* ---- 5. CONSTRUCTION  [written FIRST this time -- §31] ------------------------------- */
  if (!quiet) console.log('\nCONSTRUCTION  [§31: every other layer was blind here. Written first.]');
  var opt = C.createCVCS({ chargingDemand: 0.25, letdownOpen: 0.5, boron_ppm: 1234,
                           makeupSource: 'borate', isolated: true, K: 0.017 });
  ck('caller chargingDemand reaches the plant', opt.chargingDemand, 0.25, 1e-12, '');
  ck('caller letdownOpen reaches the plant', opt.letdownOpen, 0.5, 1e-12, '');
  ck('caller boron reaches the plant', opt.boron_ppm, 1234, 1e-12, 'ppm');
  ck('caller orifice coefficient reaches the plant', opt.K, 0.017, 1e-12, '');
  ckT('caller makeupSource reaches the plant', opt.makeupSource === 'borate', opt.makeupSource);
  ckT('caller isolation reaches the plant AND stops charging', opt.isolated === true &&
      C.stepCVCS(C.createCVCS({ chargingDemand: 1, isolated: true }), plant(), 0.02)
        .charging_kgs === 0,
      'isolated with full demand delivers 0 kg/s -- the flag is not cosmetic');
  /* THE SECOND ISOLATE, and it is a DIFFERENT one (#624 item 14): `isolated` is the whole CVCS
   * (charging, seal injection, letdown); `letdownIsolated` is the 17 % protective cut on the
   * letdown side alone. A construction seam, because the engine's cold boot and every rewind
   * pass it through the constructor. */
  ckT('caller letdownIsolated reaches the plant, and is NOT the whole-CVCS isolate',
      C.createCVCS({ letdownIsolated: true }).letdownIsolated === true &&
      C.createCVCS({}).letdownIsolated === false &&
      C.stepCVCS(C.createCVCS({ letdownIsolated: true }), plant(), 0.02).charging_kgs > 0,
      'letdown-isolated still charges — the two flags are not the same valve');
  /* THE VITAL BUS (#507 wave 4): the charging pump is a motor load and asks ac_available;
   * letdown is an orifice against system pressure and keeps flowing -- DECLARED. */
  var rSbo = C.stepCVCS(C.createCVCS({ chargingDemand: 1, letdownOpen: 1 }), plant(), 0.02,
                        { ac_available: false });
  ckT('a dead vital bus stops charging AND seal injection at full demand',
      rSbo.charging_kgs === 0 && rSbo.seal_kgs === 0,
      'demand stands (the #200 split) -- restored power gives the pump back');
  /* THE OPERATOR'S OFF (2026-12-11): seal injection comes from the same pump suction, so stopping the
   * pump stops it; absent pump_running means running (the ac_available convention). */
  var rOff = C.stepCVCS(C.createCVCS({}), plant(), 0.02, { pump_running: false });
  var rOn = C.stepCVCS(C.createCVCS({}), plant(), 0.02, { pump_running: true });
  ckT('a stopped charging pump stops seal injection; a running one (or no driver) delivers it',
      rOff.seal_kgs === 0 && Math.abs(GPM(rOn.seal_kgs) - C.sealInjectionGpm()) < 1e-6 &&
      Math.abs(GPM(C.stepCVCS(C.createCVCS({}), plant(), 0.02).seal_kgs) - C.sealInjectionGpm()) < 1e-6,
      'pump stopped: ' + GPM(rOff.seal_kgs).toFixed(2) + ' gpm; running: ' + GPM(rOn.seal_kgs).toFixed(2) + ' gpm');
  ckT('...while LETDOWN keeps flowing (an orifice, not a motor load -- declared)',
      rSbo.letdown_kgs > 0, rSbo.letdown_kgs.toFixed(3) + ' kg/s out with the bus dead');
  ckT('absent drivers mean POWERED -- every fixture above holds (acAvailable convention)',
      C.stepCVCS(C.createCVCS({ chargingDemand: 1 }), plant(), 0.02).charging_kgs > 0, '');
  ckT('omitting chargingDemand gives the SOURCED normal flow, not zero and not maximum',
      Math.abs(GPM(C.stepCVCS(C.createCVCS({}), plant(), 0.02).charging_kgs) -
               C.CVCS.charging_normal_gpm()) < 1e-6,
      GPM(C.stepCVCS(C.createCVCS({}), plant(), 0.02).charging_kgs).toFixed(2) +
      ' gpm -- a default of 0 or 1 would make every probe that omits it test a lineup ' +
      'no plant runs');
  ckT('demand is clamped to 0..1 rather than trusted',
      C.stepCVCS(C.createCVCS({ chargingDemand: 9 }), plant(), 0.02).charging_kgs <=
      C.gpmToKgs(C.CVCS.charging_max_gpm(), 1000) + 1e-12 &&
      C.stepCVCS(C.createCVCS({ chargingDemand: -3 }), plant(), 0.02).charging_kgs === 0,
      'demand 9 delivers max, demand -3 delivers nothing');
  }
}

console.log('\nPWR2 Layer 5 -- CVCS: charging, letdown and boron');
var C = loadFrom(SRC), rec = [];
runSuite(C, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

/* ---------------------------------------------------------------- INJECTION SELF-TEST
 * Each entry's trailing { grp } names the section group that can SEE it (#513) — the replay
 * runs only that group, and the BLIND check still reds the runner if the tag is wrong. */
var MUTATIONS = [
  /* anchor re-pointed #624 item 14: the path is no longer gated or scaled by letdownOpen */
  ['the RHR letdown path severed (#510 H-2 re-armed: Mode 4 seal injection has no exit)',
   'var rhrPath = (!iso && drivers && drivers.rhr_letdown_ok) ? normalLetdownKgs() : 0;',
   'var rhrPath = 0;', { grp: 'B' }],
  /* THE SPLIT ITSELF (#624 item 14), one mutation per half of it. The first is the DEFECT
   * restored — the cross-connect back behind the orifice lineup — and it is the one a
   * reasonable editor re-introduces while "tidying" the two paths into one expression. */
  ['the RHR path is scaled by the orifice lineup again (the shipped defect: shut orifices ' +
   'shut the cross-connect)',
   'var rhrPath = (!iso && drivers && drivers.rhr_letdown_ok) ? normalLetdownKgs() : 0;',
   'var rhrPath = (!iso && drivers && drivers.rhr_letdown_ok && cv.letdownOpen > 0)\n                  ? cv.letdownOpen * normalLetdownKgs() : 0;',
   { grp: 'B' }],
  ['the protective isolate is ignored on the RHR path (a 17 % cut the cross-connect never sees)',
   'var rhrPath = (!iso && drivers && drivers.rhr_letdown_ok) ? normalLetdownKgs() : 0;',
   'var rhrPath = (drivers && drivers.rhr_letdown_ok) ? normalLetdownKgs() : 0;', { grp: 'B' }],
  ['the protective isolate is ignored on the ORIFICE (the cut stops nothing at power)',
   'var orifice = (iso || cv.letdownOpen <= 0 || dP <= 0) ? 0 : cv.letdownOpen * cv.K * Math.sqrt(dP);',
   'var orifice = (cv.letdownOpen <= 0 || dP <= 0) ? 0 : cv.letdownOpen * cv.K * Math.sqrt(dP);',
   { grp: 'B' }],
  ['the isolate is never reported (a consumer must infer it from a zero flow)',
   'letdown_isolated: iso,', 'letdown_isolated: false,', { grp: 'B' }],
  ['caller letdownIsolated ignored at construction (a rewind loses the cut)',
   'letdownIsolated: !!opts.letdownIsolated,', 'letdownIsolated: false,', { grp: 'E' }],
  ['the regen recovery deleted (the return arrives cold; the closed loop stands ~200 kW of ' +
   'parasitic cooling)',
   'h_in = h_charge + CVCS.regen_effectiveness', 'h_in = h_charge + 0 * CVCS.regen_effectiveness',
   { grp: 'B' }],
  ['letdown becomes a constant flow (the coupling is destroyed)',
   'cv.letdownOpen * cv.K * Math.sqrt(dP)', 'cv.letdownOpen * cv.K * Math.sqrt(13.34)',
   { grp: 'B' }],
  /* anchor re-pointed #624 item 14: the guard grew the protective isolate */
  ['the orifice runs backwards below its backpressure',
   '(iso || cv.letdownOpen <= 0 || dP <= 0) ? 0 :', '(iso || cv.letdownOpen <= 0) ? 0 :',
   { grp: 'B' }],
  ['the SI boron term is dropped (#510 M-1 re-armed: injection dilutes instead of borating)',
   /* anchor re-pointed #807: charging arrives at the RCS ppm plus the makeup path's delivery */
   'var dC = (inFlow * cv.boron_ppm + fluxIn + si * C_si - letdown * cv.boron_ppm) / M;',
   'var dC = (inFlow * cv.boron_ppm + fluxIn - letdown * cv.boron_ppm) / M;', { grp: 'C' }],
  ['letdown stops carrying the RCS concentration away (boron shape breaks)',
   'var dC = (inFlow * cv.boron_ppm + fluxIn + si * C_si - letdown * cv.boron_ppm) / M;',
   'var dC = (inFlow * cv.boron_ppm + fluxIn + si * C_si - letdown * 0) / M;', { grp: 'C' }],
  ['the re-concentration term dropped (inventory change stops affecting ppm)',
   'cv.boron_ppm = cv.boron_ppm + dt * (dC - cv.boron_ppm * dM / M);',
   'cv.boron_ppm = cv.boron_ppm + dt * dC;', { grp: 'C' }],
  /* SEAL INJECTION, ruled unscaled 2026-08-15. It is not a control -- it runs with the charging
   * pumps -- so the mutations are that it vanishes, that it gets scaled after all, and that
   * letdown stops carrying it. */
  ['seal injection dropped entirely (letdown then over-drains the plant)',
   'var seal = (cv.isolated || !powered || !pumpRunning) ? 0 : gpmToKgs(sealInjectionGpm(), 1000);',
   'var seal = 0;', { grp: 'B' }],
  ['the operator-stopped pump keeps injecting seal water (OFF stops the pump in name only)',
   'var pumpRunning = !drivers || drivers.pump_running !== false;',
   'var pumpRunning = true;', { grp: 'E' }],
  ['the charging power gate is severed (a blacked-out pump keeps charging) -- #507 wave 4',
   'var powered = !drivers || drivers.ac_available !== false;',
   'var powered = true;', { grp: 'E' }],
  ['seal injection SCALED after all (a seal shrinks because the plant is smaller)',
   'return CVCS.seal_injection_gpm_per_pump * CVCS.rcp_count;',
   'return CVCS.seal_injection_gpm_per_pump * CVCS.rcp_count * volumeScale();', { grp: 'A' }],
  ['letdown stops carrying seal injection (inventory climbs on its own)',
   'return gpmToKgs(CVCS.charging_normal_gpm() + sealInjectionGpm(), 1000);',
   'return gpmToKgs(CVCS.charging_normal_gpm(), 1000);', { grp: 'B' }],
  ['the scale factor is written down instead of derived from Layer 1',
   'function volumeScale() { return rcsVolume() / GINNA_RCS_TOTAL_M3; }',
   'function volumeScale() { return 0.20; }', { grp: 'A' }],
  ['charging scaled by POWER instead of the declared volume basis',
   'charging_max_gpm:    function () { return 180 * volumeScale(); },',
   'charging_max_gpm:    function () { return 180 * (300 / 1520); },'],
  ['the boric acid tank leaves the sourced RWST band',
   'boric_acid_ppm: 2500,', 'boric_acid_ppm: 3500,', { grp: 'A' }],
  ['charging arrives at loop temperature instead of cold',
   /* anchor re-pointed #514: the regen-HX read goes through TFH (the vtable idiom) now */
   'var h_charge = W.h_l(Math.min(60, TFH(node ? node.h : 1250, sys.P)), sys.P);',
   'var h_charge = node ? node.h : 1250;', { grp: 'D' }],
  ['letdown leaves as a POSITIVE source (inventory runs away)',
   "{ node: 'cold_leg', mdot: -letdown,  h: h_node }",
   "{ node: 'cold_leg', mdot: letdown,  h: h_node }", { grp: 'D' }],
  ['the orifice coefficient stops being calibrated at NOP',
   'return normalLetdownKgs() / Math.sqrt(dP);', 'return 0.02;', { grp: 'B' }],
  /* CONSTRUCTION -- the class §31 found in every other layer */
  ['caller chargingDemand ignored at construction',
   'chargingDemand: opts.chargingDemand === undefined ? null : opts.chargingDemand,',
   'chargingDemand: null,', { grp: 'E' }],
  ['caller letdownOpen ignored at construction',
   'letdownOpen: opts.letdownOpen === undefined ? 1 : opts.letdownOpen,', 'letdownOpen: 1,',
   { grp: 'E' }],
  ['caller boron ignored at construction',
   'boron_ppm: opts.boron_ppm === undefined ? 700 : opts.boron_ppm,', 'boron_ppm: 700,',
   { grp: 'E' }],
  ['caller makeupSource ignored at construction',
   "makeupSource: opts.makeupSource === undefined ? 'match' : opts.makeupSource,",
   "makeupSource: 'match',", { grp: 'E' }],
  ['caller isolation ignored at construction', 'isolated: !!opts.isolated', 'isolated: false',
   { grp: 'E' }],
  ['the default lineup becomes maximum charging instead of normal',
   'var demand = cv.chargingDemand === null\n      ? CVCS.charging_normal_gpm() / CVCS.charging_max_gpm()\n      : Math.max(0, Math.min(1, cv.chargingDemand));',
   'var demand = cv.chargingDemand === null ? 1 : Math.max(0, Math.min(1, cv.chargingDemand));',
   { grp: 'E' }],
  ['demand no longer clamped (a caller can exceed the pumps)',
   'Math.max(0, Math.min(1, cv.chargingDemand))', 'cv.chargingDemand', { grp: 'E' }],
  /* THE RATE ACTUATOR (#507 wave 1) */
  ['the blender inversion is deleted (a commanded rate falls through to the match lineup)',
   "    if (cv.boron_rate_cmd !== 0 && inFlow > 0 && M > 0) {",
   '    if (false) {', { grp: 'F' }],
  ['the tank clamp is deleted (a firehose demand borates at any rate the caller likes)',
   '      C_in = Math.max(0, Math.min(CVCS.boric_acid_ppm,\n        cv.boron_ppm + rateCmd * M / bFlow));',   /* #950 arcade: rateCmd/bFlow are the shipped cmd/inFlow when boron_speed is absent */
   '      C_in = cv.boron_ppm + rateCmd * M / bFlow;', { grp: 'F' }],
  /* THE MAKEUP PATH'S HOLDUP (#807) — the pre-#807 plant, and each half of the routing */
  ['the makeup path is bypassed (the blend reaches the RCS in the same step — the #807 defect)',
   '      var dC = (inFlow * cv.boron_ppm + fluxIn + si * C_si - letdown * cv.boron_ppm) / M;',
   '      var dC = (inFlow * cv.boron_ppm + qMakeup + si * C_si - letdown * cv.boron_ppm) / M;',
   { grp: 'F' }],
  ['a dilution skips the VCT (enters the charging line like a boration)',
   '    var Ev = (cv._vctExcess || 0) + (qMakeup < 0 ? qMakeup * dt : 0);\n    var El = (cv._lineExcess || 0) + (qMakeup > 0 ? qMakeup * dt : 0);',
   '    var Ev = (cv._vctExcess || 0);\n    var El = (cv._lineExcess || 0) + qMakeup * dt;',
   { grp: 'F' }],
  ['the holdup leaks (drains at a fixed rate with no charging flow)',
   "    if (!(E !== 0) || !(flow > 0) || !(M > 0)) return { E: E || 0, out: 0 };",
   "    if (!(E !== 0) || !(M > 0)) return { E: E || 0, out: 0 }; if (!(flow > 0)) flow = 0.5;",
   { grp: 'F' }],
  ['the lab result never posts (the sample clock counts to nothing)',
   '        cv.sample_ppm = Math.round(cv.boron_ppm);\n        cv.sample_seq = (cv.sample_seq || 0) + 1;',
   '', { grp: 'F' }]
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
    try { runSuite(C, rg, true, g); } catch (e) { threw = true; }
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
console.log('  run_pwr2_cvcs: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0 || scopeBad > 0 || nullFail > 0) ? 1 : 0);
