/* run_pwr2_pressurizer.js — Layer 5 gate: the pressurizer (stage 1, owner ruling 2026-08-18
 * "Option 1").
 *
 * WHAT THIS GATE PINS, in order: the sourced constants against their own documents (the WTSM
 * Fig 10.2-3 delta ladder is retyped HERE as independent literals — a drifted engine constant
 * cannot re-derive the reference); the construction round-trip identities; the projection's
 * COMPLIANCE (sign, and the water-solid regime collapse); the control ladder's actuation
 * points, exercised through a stub plant at exact pressures; and the plant-coupled behaviour —
 * a balanced plant SETTLES inside the declared proportional band, an overcooling transient
 * outsurges and recovers on heaters, and the vessel can be DRIVEN SOLID (the regime the TMI
 * curriculum depends on, D2 §25.3).
 *
 * The three formulation failures this file's header records were all found by probes of the
 * kinds below being run BEFORE the gate existed; the gate is those probes made permanent.
 *
 * Run: node test/run_pwr2_pressurizer.js
 */
'use strict';
var path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');
var fs = require('fs');

function loadAll(pzSource) {
  ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_sources',
   'pwr2_cvcs'
  ].forEach(function (f) {
    /* pwr2_water + pwr2_vtable stay CACHED across replays (#513): never this gate's
     * mutation target, and a re-execute discards the vtable's lazily-built ~0.5 s GRID
     * per replay. Kept as a pair (the vtable closes over RD.pwr2.water at load) —
     * see run_pwr2_engine.js's loadAll for the full note. */
    if (f !== 'pwr2_water' && f !== 'pwr2_vtable')
      delete require.cache[require.resolve(path.join(SRC, f + '.js'))];
    require(path.join(SRC, f + '.js'));
  });
  if (pzSource === undefined) {
    delete require.cache[require.resolve(path.join(SRC, 'pwr2_pressurizer.js'))];
    require(path.join(SRC, 'pwr2_pressurizer.js'));
  } else {
    /* eslint-disable no-eval */
    (0, eval)(pzSource);
  }
  return globalThis.RD.pwr2;
}

function runSuite(RD, rec, quiet) {
  var W = RD.water, S = RD.sources, PZ = RD.pressurizer, CV = RD.cvcs;
  /* THE OTHER COPY OF THE NO-LOAD Tavg (#645). Loaded here, NOT in loadAll: it is never this
   * gate's mutation target and it holds only literals, so it must not be re-executed per replay.
   * Reading it is the whole point — retyping 286.11 a third time is the defect, not the check. */
  require(path.join(SRC, 'pwr2_dumpctl.js'));
  var DC = globalThis.RD.pwr2.dumpctl;
  var DT = 0.02, PSI = 145.037738;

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

  /* A stub plant at an exact pressure — stepPressurizer reads only P, node h and mdot_loop,
   * so the ladder can be exercised at the psi it actuates at rather than hoping a transient
   * passes through it. */
  function stub(P_mpa, mdot, pumpTripped) {
    /* pumpTripped is THIRD and explicit (#537): the spray gate's predicate is the pump
     * BREAKER, and a fixture that leaves it undefined tests neither state on purpose.
     * Absent means the breaker is CLOSED, matching createPlant's own `!!opts.pumpTripped`
     * -- the mirror of the `ac_available === false` convention this module uses for power. */
    return { P: P_mpa,
             nodes: [{ id: 'hot_leg', h: W.h_l(310, P_mpa) },
                     { id: 'cold_leg', h: W.h_l(288, P_mpa) }],
             mdot_loop: mdot === undefined ? 1630 : mdot,
             pumpTripped: pumpTripped === true };
  }
  function at(err_psi) { return 15.41 + err_psi / PSI; }
  /* drive a constructed vessel WATER-SOLID by hand: no steam, one liquid pool of subcooled
   * water at T_c — the regime the two-region seat expresses as m_stm = 0 (2026-08-25) */
  function driveSolid(p, T_c) {
    p.m_sat += p.m_stm; p.m_stm = 0;
    p.h_sat = W.h_l(T_c, 15.41);
    p.v_sat = 1000 / W.rho_l(T_c, 15.41);
    p.m_pzr = p.m_sat + p.m_sub;
    return p;
  }

  /* ---- 1. THE SOURCED CONSTANTS, AGAINST THEIR DOCUMENTS ----------------------------------- */
  head('SOURCED CONSTANTS  [independent literals -- the engine cannot re-derive its reference]');
  /* WTSM Fig 10.2-3 (ML11223A287, page image), deltas about the setpoint: */
  ck('proportional heaters FULL ON at -15 psi', PZ.CONTROL.prop_full_on_psi, -15, 0, 'psi');
  ck('proportional heaters OFF at +15 psi', PZ.CONTROL.prop_off_psi, 15, 0, 'psi');
  ck('backup heaters ON at -25 psi (the low alarm)', PZ.CONTROL.backup_on_psi, -25, 0, 'psi');
  ck('backup heaters OFF at -17 psi (sourced hysteresis)', PZ.CONTROL.backup_off_psi, -17, 0, 'psi');
  ck('spray starts at +25 psi', PZ.CONTROL.spray_start_psi, 25, 0, 'psi');
  ck('spray full at +75 psi (the high alarm)', PZ.CONTROL.spray_full_psi, 75, 0, 'psi');
  ck('PORV opens at +100 psi', PZ.CONTROL.porv_open_psi, 100, 0, 'psi');
  /* Ginna TS Bases: 650 ft3 == 87 % -> 747.1 ft3 total, per-MWt to 300 MWt; 0.0283168 m3/ft3 */
  ck('V_pzr is the Ginna-derived, per-MWt-scaled volume',
     PZ.GEOM.V_pzr_m3, (650 / 0.87) * (300 / 1520) * 0.0283168, 0.01, 'm3');
  /* WTSM 3.2: 1794 kW total at 3411 MWt, split 414:1380 */
  ck('heater bank total is the WTSM per-MWt scaling',
     PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW, 1794 * 300 / 3411, 0.5, 'kW');
  ckT('...split in the source\'s own 414:1380 ratio',
      Math.abs(PZ.HEATERS.prop_kW / PZ.HEATERS.backup_kW - 414 / 1380) < 0.01,
      (PZ.HEATERS.prop_kW / PZ.HEATERS.backup_kW).toFixed(3) + ' vs 0.300');
  ckT('...and the scaled bank clears Ginna\'s 100 kW nat-circ floor, per-MWt',
      PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW > 100 * 300 / 1520,
      (PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW).toFixed(0) + ' kW vs the 19.7 kW scaled LCO');
  ck('safety valves open at 2500 psia', PZ.RELIEF.safety_open_mpa * PSI, 2500, 1, 'psia');
  ck('safety reseat is the SOURCED 5 % blowdown', PZ.RELIEF.safety_reseat_frac, 0.95, 0, '-');
  ck('PORV capacity is 2 x 179,000 lb/hr per-MWt scaled',
     PZ.RELIEF.porv_kgs, 2 * 179000 / 7936.64 * 300 / 1520, 0.01, 'kg/s');
  ck('level program full-power point is WTSM 10.3\'s 61.5 %', PZ.GEOM.level_program_full, 0.615, 0, '-');
  ck('high-level trip is Ginna\'s 87 %', PZ.GEOM.hi_level_trip_frac, 0.87, 0, '-');
  /* ---- ONE VESSEL, ONE NUMBER (#583) -------------------------------------------------------
   * The plant's volume ledger and this module both name a pressurizer volume, in two files, and
   * NOTHING asserted they agree. They did not: Layer 1 carried 125.2 ft3 (a design-basis
   * PLACEHOLDER `PWR_DESIGN_BASIS.md` §6 explicitly said "must be checked against #472's own
   * number, not adopted over it") while this module derived 147.5 ft3 from Ginna — an 18 % split
   * between two live numbers for one vessel, on top of the ring ALSO carrying it as a node. This
   * is the check that was missing, and it is a cross-LAYER one: Layer 1 is the ledger, Layer 5
   * owns the vessel, and the ledger row must be the vessel. */
  ckT('the volume ledger\'s pressurizer row IS this vessel, to the last bit (#583)',
      RD.geometry.LEDGER.pressurizer.m3 === PZ.GEOM.V_pzr_m3,
      'ledger ' + RD.geometry.LEDGER.pressurizer.m3 + ' m3 vs GEOM ' + PZ.GEOM.V_pzr_m3 + ' m3');
  ckT('...and the pressurizer is NOT also a ring node — that was the double count',
      !RD.geometry.NODES.some(function (n) { return n.id === 'pressurizer'; }) &&
      RD.loop.OFF_LOOP.indexOf('pressurizer') === -1,
      RD.geometry.NODES.length + ' nodes, off-loop = ' + RD.loop.OFF_LOOP.join(', '));

  /* ---- 2. CONSTRUCTION ROUND-TRIPS --------------------------------------------------------- */
  /* ---- THE SHELL'S METAL (#587) ------------------------------------------------------------
   * The vessel carried no wall from #515 until now; #574 gave the ring's PHANTOM pressurizer
   * node one and #583 deleted it with the node. These assert the EFFECT and the INVARIANT, not
   * that a field exists — a wall that is present and inert is the dark wire this repo keeps
   * finding, and BOTH defects made building this one were in the coupling rather than the mass. */
  head('THE SHELL (#587)  [the metal, its sign, and the regime rule it must not break]');
  (function () {
    var pzW = PZ.createPressurizer({ P: 15.41 });
    /* 1. THE MASS, retyped from the vessel's own volume by hand — so a transcription slip in
     *    the module cannot pass by equalling itself (run_pwr2_geometry's idiom for pipe walls). */
    var GEOx = RD.geometry, V = PZ.GEOM.V_pzr_m3, LD = 5;
    var D = Math.cbrt(4 * V / (LD * Math.PI)), L = LD * D, r = D / 2;
    var t = GEOx.ASME.P_design_mpa * r / (GEOx.ASME.S_allow_mpa - 0.6 * GEOx.ASME.P_design_mpa);
    var M = (Math.PI * L * t * (D + t) + 2 * Math.PI * r * r * t) * GEOx.WALL_MAT.cs.rho;
    ckT('the shell is ASME on the vessel-s OWN volume, retyped independently',
        !!pzW.wall && Math.abs(pzW.wall.M_kg / M - 1) < 1e-9 && pzW.wall.n === 2 * PZ.WALL.bands &&
        Math.abs(pzW.wall.C * pzW.wall.n / (M * GEOx.WALL_MAT.cs.cp) - 1) < 1e-9,
        (pzW.wall ? pzW.wall.M_kg.toFixed(0) : '-') + ' kg (' +
        (pzW.wall ? (pzW.wall.M_kg * 2.20462).toFixed(0) : '-') + ' lbm), ' +
        (pzW.wall ? (pzW.wall.C * pzW.wall.n).toFixed(0) : '-') + ' kJ/K, ' +
        (pzW.wall ? (pzW.wall.t_m * 1000).toFixed(1) : '-') + ' mm, ' +
        (pzW.wall ? pzW.wall.n : '-') + ' lumps');
    /* 2. THE SIGN, BOTH WAYS. This is the check that would have caught this change's first
     *    defect: the wall read the stratified insurge layer as the whole wetted wall, sat 33 K
     *    hot and pushed 92 kW INTO the vessel — a heat sink that heats. A one-sided check
     *    ("the wall exchanges heat") passes on that. */
    function ride(warm) {
      var pz = PZ.createPressurizer({ P: 15.41 });
      var sys = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pz) });
      var Q = 0, r = null;
      for (var i = 0; i < 40 / DT; i++) {
        S.stepPlant(sys, DT, {});
        r = PZ.stepPressurizer(pz, sys, DT,
              { heater_frac: warm ? 1 : 0, spray_frac: warm ? 0 : 1, block_open: false });
        Q += (r.wall_kW || 0) * DT;
      }
      return Q;
    }
    var Qwarm = ride(true);
    ckT('a warming vessel puts heat INTO the metal — the sink is a sink',
        Qwarm <= 0, Qwarm.toFixed(1) + ' kJ net to the fluid over 40 s of full heaters ' +
        '(negative = absorbed; +5,540 kJ was this change-s first defect)');
    /* 3. THE REGIME INVARIANT the second defect broke: the saturated pool is saturated BY
     *    DEFINITION, so the shell must not be able to subcool it. Measured with the pool
     *    coupled: 40.7 kJ/kg subcooled after an insurge. */
    /* ⚠ ASSERTED AS AN A/B, NOT AGAINST AN ABSOLUTE FLOOR — and the first version of this check
     * was the absolute one, at "< 1 kJ/kg". It went red, and the baseline is why: the spray path
     * already leaves the pool 1.49 kJ/kg subcooled at the step boundary in this fixture, WITH THE
     * WALL AND WITHOUT IT ALIKE. The claim (the shell must not subcool the pool) was right and
     * the threshold was invented — measured against the OLD behaviour, as HR10 requires, it says
     * nothing about the wall at all. The A/B form cannot rot on a baseline change and pins the
     * actual defect, which took this to 40.7 kJ/kg. */
    (function () {
      function worstSub(dry) {
        var pz = PZ.createPressurizer({ P: 15.41, dryWall: dry });
        var sys = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41,
                                  extraMass: PZ.extraMassFn(pz) });
        var worst = 0;
        for (var i = 0; i < 60 / DT; i++) {
          S.stepPlant(sys, DT, {});
          PZ.stepPressurizer(pz, sys, DT, { heater_frac: 0, spray_frac: 1, block_open: false });
          if (pz.m_sat > 0) { var d = W.h_f(sys.P) - pz.h_sat; if (d > worst) worst = d; }
        }
        return worst;
      }
      var sw = worstSub(false), sd = worstSub(true);
      ckT('the shell does not subcool the saturated pool — that is wall condensation, unmodelled',
          sw - sd < 0.05,
          'worst pool subcooling ' + sw.toFixed(2) + ' kJ/kg with the metal against ' +
          sd.toFixed(2) + ' without it (this change-s second defect read 40.7)');
    })();
  })();

  head('CONSTRUCTION  [the state, the projection and the level must be ONE consistent object]');
  var pz0 = PZ.createPressurizer({});
  /* #514: the projection reads the vtable while construction uses the direct two-phase
   * split, so "EXACTLY" became "to the table's declared dome accuracy" — 0.005 % of this
   * 1693 kg vessel is 0.085 kg; measured 0.014. The claim (state, projection and level are
   * ONE object, no hidden transformation) is unchanged; a real hidden transformation is
   * kilograms-to-tonnes off, not hundredths. The engine itself is internally consistent:
   * the solve's seat and stepPressurizer's reconciliation read the SAME table function. */
  ck('the projection reproduces the constructed mass (table dome accuracy)',
     PZ.extraMassFn(pz0)(15.41), pz0.m_pzr, 0.1, 'kg');
  ck('...and the derived level reproduces the requested program level',
     100 * pz0.V_liq / pz0.V, 61.5, 1e-9, '%');
  var pz40 = PZ.createPressurizer({ level_frac: 0.40 });
  ck('a 40 % vessel round-trips too -- no hidden dependence on the program point',
     PZ.extraMassFn(pz40)(15.41), pz40.m_pzr, 0.1, 'kg');   /* tolerance: see the note above */
  /* REFIT 2026-08-25 (#515, the two-region vessel): the constructed vessel is TWO REGIONS —
   * saturated steam over a saturated pool, no stratified layer — where it used to be one HEM
   * enthalpy inside the dome. Same claim (genuinely two-phase, ONE consistent object). */
  ckT('the constructed vessel is two-region: saturated steam over a saturated pool, no bottom layer',
      pz0.m_stm > 0 && Math.abs(pz0.h_stm - W.h_g(15.41)) < 1e-9 &&
      pz0.m_sat > 0 && Math.abs(pz0.h_sat - W.h_f(15.41)) < 1e-9 && pz0.m_sub === 0,
      'steam ' + pz0.m_stm.toFixed(1) + ' kg at h_g over a pool of ' + pz0.m_sat.toFixed(1) +
      ' kg at h_f');

  /* ---- 3. COMPLIANCE ----------------------------------------------------------------------- */
  head('COMPLIANCE  [the bubble is soft, monotone -- and water-solid is STIFF, not clipped]');
  var f0 = PZ.extraMassFn(pz0);
  var mono = true, prev = f0(1.0);
  for (var Pm = 1.5; Pm <= 17.0; Pm += 0.5) {
    var mm = f0(Pm);
    if (mm < prev) mono = false;
    prev = mm;
  }
  ckT('the projection is MONOTONE in P across the envelope -- F(P) stays solvable',
      mono, 'formulation 3 in the header inverted this and ran the solve to the floor');
  var softSlope = (f0(15.51) - f0(15.31)) / 0.2;
  var solid = PZ.createPressurizer({ level_frac: 0.999999 });
  driveSolid(solid, 340);                     /* driven SOLID: subcooled liquid fills it */
  var solidSlope = (PZ.extraMassFn(solid)(15.51) - PZ.extraMassFn(solid)(15.31)) / 0.2;
  ckT('water-solid compliance COLLAPSES -- the regime transition, expressed not clamped',
      solidSlope > 0 && solidSlope < softSlope / 5,
      'dM/dP ' + softSlope.toFixed(1) + ' kg/MPa with a bubble vs ' + solidSlope.toFixed(2) +
      ' solid -- D2 §25.3\'s "system compressibility collapses to the liquid bulk modulus"');

  /* ---- 4. THE CONTROL LADDER, AT ITS OWN ACTUATION POINTS ---------------------------------- */
  head('THE LADDER  [each component at the psi the figure puts it, through a stub plant]');
  function once(err_psi, drivers, pzOpts) {
    var p = PZ.createPressurizer(pzOpts || {});
    return PZ.stepPressurizer(p, stub(at(err_psi)), DT, drivers || {});
  }
  ckT('at setpoint: proportional heaters at HALF output, nothing else',
      Math.abs(once(0).heater_frac - 0.5) < 0.01 && once(0).spray_frac === 0 &&
      !once(0).porv_open && !once(0).backup_on,
      'the mid-band idle the WTSM text describes (bypass spray + ambient losses in the real plant)');
  ckT('-15 psi: proportional heaters FULL', once(-15).heater_frac >= 1 - 1e-9, '');
  ckT('+15 psi: proportional heaters OFF', once(15).heater_frac <= 1e-9, '');
  ckT('-25 psi: backup heaters LATCH', once(-25.05).backup_on === true,
      once(-25.05).heater_kW.toFixed(0) + ' kW with the backup bank in  (probed a hundredth ' +
      'below the threshold -- the stub\'s MPa round-trip cannot land EXACTLY on it)');
  /* Each error is HELD for 8 s (4x CONTROL.prop_filter_tau_s) — the bistable answers the
   * lagged control signal since the 2026-08-31 chatter fix, so a single-step probe reads
   * the seed, not the held value. Valid against the pre-filter plant too: holding a
   * constant error longer changes nothing there (checked before the fixture moved). */
  var pzHys = PZ.createPressurizer({});
  function holdErr(p, psi) { for (var kZ = 0; kZ < 400; kZ++) PZ.stepPressurizer(p, stub(at(psi)), DT, {}); }
  holdErr(pzHys, -25.05);
  holdErr(pzHys, -20);
  var hysMid = pzHys.backupOn;
  holdErr(pzHys, -16);
  ckT('...and clear at -17, not -25 -- the sourced hysteresis, not a mirrored threshold',
      hysMid === true && pzHys.backupOn === false,
      'still ON at -20 psi, OFF above -17 -- a symmetric band reds here');
  ck('+50 psi: spray HALF open (linear between +25 and +75)', once(50).spray_frac, 0.5, 1e-9, '-');
  ckT('+75 psi: spray full; +100: PORV OPEN',
      once(75).spray_frac >= 1 - 1e-9 && once(100.5).porv_open === true &&
      once(100.5).relief_kgs > 0, '');
  /* ---- THE SPRAY DOES NOT CHATTER ON CHANNEL NOISE (#755 item 13, 2026-09-15) ------------
   * *(OWNER RULING, 2026-09-15: "The pressurizer spray logic needs to be adjusted so it
   * doesn't rapidly cycle.")* The spray band read the RAW indicated error until that ruling.
   * Its toe (+25 psi) has NO differential, so a loop parked a psi or two under it is carried
   * across by noise alone, tens of times a minute, on a signal whose TRUE motion is under
   * 1 psi. MEASURED on the full shell, re-measured on a quiet tree 2026-09-17 with both
   * ladders built from ONE file a line apart: hot zero power at the 1700 psig stop, 100.8
   * open/close cycles per minute over 300 s BEFORE, 7.4 AFTER; hot full power parked 40 psi
   * low, 10.0 -> 1.4. The figure that decided it is the LEG, not a 300 s window — the WHOLE
   * 5.81-plant-hour `pwr_heatup` step 11 climb from 122 degF to 542 degF went 5,284 open/close
   * cycles to 6, i.e. 15.2 -> 0.0 per minute, while reaching 542 degF at 5.805 -> 5.806
   * plant-hours. NOT ZERO at the two shorter windows: an earlier ungated draft of this work
   * claimed 0.0 at both and both figures were wrong.
   *
   * THE FIXTURE IS ITS OWN CONTROL, and that is the point. A check that only asserted "few
   * cycles" would pass on any fixture whose noise had gone missing -- the hollow-check shape
   * this file's header is about. So the SAME seeded noise stream is scored TWICE: once
   * through the shipped ladder (the lagged error) and once through a RAW-error ladder
   * recomputed here from the published `err_psi`. The claim is the RATIO: the raw ladder must
   * chatter on this stream and the shipped one must not. Neuter the noise and BOTH go to
   * zero, and the ratio check reds. */
  var NOISE_SIG = 2.9 / PSI, NOISE_A = Math.exp(-DT / 0.125);   /* pwr2_instruments' channel */
  var seed = 20260915;
  function rnd() { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; }
  function gauss() { return Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd()); }
  /* Park the CONTROL channel at `parkPsi` above setpoint and shake it with the channel's own
   * AR(1) noise for `secs`, sampling the demand at the player's 0.1 s broadcast. Returns the
   * shipped ladder's open/close cycles per minute and the raw ladder's, on ONE stream. */
  function shake(parkPsi, secs) {
    var pzN = PZ.createPressurizer({}), P0n = PZ.CONTROL.setpoint_default_mpa;
    var nz = 0, onS = null, onR = null, cS = 0, cR = 0, k = Math.round(0.1 / DT);
    var sMax = 0, rMax = 0;
    for (var i = 1; i <= Math.round(secs / DT); i++) {
      nz = NOISE_A * nz + Math.sqrt(1 - NOISE_A * NOISE_A) * NOISE_SIG * gauss();
      var Pind = P0n + parkPsi / PSI + nz;
      /* the PLANT is dead steady at the park point; only the CHANNEL moves (the counterfactual
       * the report turned on -- TRUE pressure alone gives zero cycles either way) */
      var r = PZ.stepPressurizer(pzN, stub(P0n + parkPsi / PSI), DT,
                                 { indicated_pressure_mpa: Pind });
      if (i % k) continue;
      var sOn = r.spray_frac > 0;
      var rawFrac = Math.max(0, Math.min(1, (r.err_psi - PZ.CONTROL.spray_start_psi) /
        (PZ.CONTROL.spray_full_psi - PZ.CONTROL.spray_start_psi)));
      var rOn = rawFrac > 0;
      if (onS !== null && sOn !== onS) cS++;
      if (onR !== null && rOn !== onR) cR++;
      onS = sOn; onR = rOn;
      if (r.spray_frac > sMax) sMax = r.spray_frac;
      if (rawFrac > rMax) rMax = rawFrac;
    }
    return { shipped: (cS / 2) / (secs / 60), raw: (cR / 2) / (secs / 60),
             sMax: sMax, rMax: rMax };
  }
  var shk = shake(24, 300);
  ckT('parked 1 psi UNDER the spray toe, the RAW-error ladder chatters -- the fixture is live',
      shk.raw >= 20,
      shk.raw.toFixed(1) + ' cycles/min on the raw error. THIS IS THE VACUITY GUARD: if the ' +
      'noise stream ever goes missing this reds before the claim below can pass on nothing');
  ckT('...and the SHIPPED ladder does not -- the spray reads the LAGGED error (#755 item 13)',
      shk.shipped <= shk.raw / 5 && shk.shipped <= 20,
      shk.shipped.toFixed(1) + ' cycles/min against the raw ladder\'s ' + shk.raw.toFixed(1) +
      ' on the SAME stream -- ' + (shk.raw / Math.max(shk.shipped, 0.01)).toFixed(1) + 'x. ' +
      'Restore `err_psi` in the sprayAuto line and this reds at the raw figure');
  /* A SPRAY THAT NEVER OPENS ALSO SATISFIES "DOES NOT CHATTER". Both halves against the same
   * object: shaken a clear 15 psi INSIDE the band the valve must sit steady AND open, at the
   * proportional fraction the ladder gives (+40 psi -> (40-25)/50 = 0.30), not at a stop. */
  var shkIn = shake(40, 120);
  ckT('...while a park INSIDE the band still opens the valve, steadily, at its ladder fraction',
      shkIn.shipped <= 1 && shkIn.sMax > 0.2 && shkIn.sMax < 0.45,
      'peak demand ' + (shkIn.sMax * 100).toFixed(1) + ' % at +40 psi (ladder says 30 %), ' +
      shkIn.shipped.toFixed(1) + ' cycles/min -- a lag that CLOSED the valve reds here');
  /* SPRAY WITH THE COOLANT PUMP STOPPED (#973; it replaces the #537 stand-in, which this block used
   * to pin). `sp` is one step on a fresh vessel: err psi, loop kg/s, pump speed share, drivers. */
  var CHG = { charging_kgs: 0.42, charging_h: W.h_l(260, 15.41) };
  function sp(err, speed, d, mdot) {
    var st = stub(at(err), mdot === undefined ? 200 : mdot, speed < 1);
    st.omega = speed * RD.sources.PUMP.w_rated;
    var p = PZ.createPressurizer({}), r = PZ.stepPressurizer(p, st, DT, d || {});
    r._H = p.m_stm * p.h_stm + p.m_sat * p.h_sat + p.m_sub * p.h_sub;
    r._M = p.m_stm + p.m_sat + p.m_sub;
    return r;
  }
  function chg(o) { return Object.assign({}, CHG, o); }
  var sStop = sp(0, 0, chg({ spray_manual: 1 })), sHalf = sp(0, 0, chg({ spray_manual: 0.5 }));
  ckT('pump stopped, spray in hand: the water is the charging stream, the control\'s share of it (#973)',
      sStop.spray_source === 'charging' && sStop.spray_kgs === 0 && Math.abs(sStop.aux_spray_kgs - 0.42) < 1e-12 &&
      Math.abs(sHalf.aux_spray_kgs - 0.21) < 1e-12 && sStop.spray_no_flow === '',
      'full ' + sStop.aux_spray_kgs + ', half ' + sHalf.aux_spray_kgs + ' kg/s; loop water ' + sStop.spray_kgs);
  var sNone = sp(0, 0, { spray_manual: 1 }), sDry = sp(0, 0, chg({ spray_manual: 1, charging_kgs: 0 }));
  ckT('no charging flow: no spray, the demand stands, and the reason is published',
      sNone.spray_frac === 0 && sDry.spray_frac === 0 && sDry.spray_demand_frac === 1 && sDry.spray_no_flow === 'charging',
      'delivered ' + sDry.spray_frac + ', demand ' + sDry.spray_demand_frac + ', reason ' + sDry.spray_no_flow);
  ckT('natural circulation is not a pump: 200 and 1630 kg/s with the rotor at rest carry no loop spray (#537)',
      sp(0, 0, { spray_manual: 1 }, 1630).spray_kgs === 0 && sNone.spray_kgs === 0 &&
      sp(0, 1, { spray_manual: 1 }, 200).spray_kgs === PZ.SPRAY.max_kgs, 'rotor at speed at the same flow: full');
  var sAuto = sp(60, 0, CHG), sAutoOn = sp(60, 1, CHG);
  ckT('AUTO moves the loop spray valves only: pump stopped it delivers nothing and says so (WTSM 10.2)',
      sAuto.spray_frac === 0 && sAuto.spray_demand_frac > 0.02 && sAuto.spray_no_flow === 'auto' &&
      sAutoOn.spray_frac > 0 && sAutoOn.spray_source === 'loop',
      'stopped ' + sAuto.spray_frac + ' of ' + sAuto.spray_demand_frac.toFixed(3) + ' asked; running ' + sAutoOn.spray_frac.toFixed(3));
  ckT('the change-over has no step: 100 slices of pump speed move the delivery evenly, end to end',
      (function () {
        var last = sp(0, 1, chg({ spray_manual: 1 })), big = 0, k, r;
        if (last.aux_spray_kgs !== 0 || last.spray_kgs !== PZ.SPRAY.max_kgs) return false;
        for (k = 99; k >= 0; k--) {
          r = sp(0, k / 100, chg({ spray_manual: 1 }));
          big = Math.max(big, Math.abs(r.spray_frac - last.spray_frac)); last = r;
        }
        return big < 0.0101 && last.spray_kgs === 0 && Math.abs(last.aux_spray_kgs - 0.42) < 1e-12;
      })(), 'largest change per 1 % of speed under 1.01 % of full spray');
  /* the vessel gets the water ITSELF, mass and heat (the loop's half is run_pwr2_engine's ledger) */
  var sShut = sp(0, 0, chg({ spray_manual: 0 }));
  ck('charging water lands in the vessel: its mass', (sStop._M - sShut._M) / DT, 0.42, 1e-6, 'kg/s');
  ck('...and its heat, no more and no less', (sStop._H - sShut._H) / DT, 0.42 * CHG.charging_h, 0.5, 'kW');
  ckT('a SOLID vessel takes no spray from either source, and says so',
      (function () {
        var p = PZ.createPressurizer({ level_frac: 0.999999 }); driveSolid(p, 340);
        PZ.stepPressurizer(p, stub(15.41, 0, true), DT, {});
        var r = PZ.stepPressurizer(p, stub(15.41, 0, true), DT, chg({ spray_manual: 1 }));
        return r.spray_frac === 0 && r.aux_spray_kgs === 0 && r.spray_no_flow === 'solid';
      })(), '');
  ckT('SI SHEDS THE HEATERS (NUREG-0737 II.E.3.1 (7), the #447 requirement)',
      once(-40, { si_active: true }).heater_kW === 0 &&
      once(-40, { si_active: true }).heaters_shed === true,
      'a -40 psi error would otherwise demand every bank');
  /* EACH ACTUATING SIGNAL HAS ITS OWN EDGE (#510 H-6): a LOOP arriving AFTER an SI (the
   * operator re-loaded the heaters between) must shed AGAIN — the old OR'd single edge found
   * the OR already high and never fired, and 157.8 kW rode the diesels through the
   * design-basis LOCA+LOOP order. */
  ckT('a LOOP arriving AFTER an SI (operator re-load between) SHEDS the banks AGAIN',
      (function () {
        var pzE = PZ.createPressurizer({});
        var sysE = stub(15.41, 0);
        PZ.stepPressurizer(pzE, sysE, DT, { si_active: true });          /* the SI edge arms */
        if (pzE.shedLatch !== true) return false;
        pzE.shedLatch = false;                          /* the operator re-load (caller's clear) */
        var r1 = PZ.stepPressurizer(pzE, sysE, DT, { si_active: true });
        if (r1.heaters_shed !== false) return false;    /* a STANDING SI does not re-shed */
        var r2 = PZ.stepPressurizer(pzE, sysE, DT, { si_active: true, offsite_ok: false });
        return r2.heaters_shed === true && pzE.shedLatch === true;
      })(), 'the second signal is its own bus-loading action (NUREG-0737 II.E.3.1)');
  /* THE TWO WAVE-6 FAILURE SEATS (#507): a dead bank and a stuck spray valve — each distinct
   * from the operator's override and from the shed (three seats, three different recoveries) */
  var rHF = once(-40, { heaters_failed: true });
  ckT('FAILED heaters deliver 0 kW while the demand STANDS and nothing is shed',
      rHF.heater_kW === 0 && rHF.heater_frac > 0.9 && rHF.heaters_shed === false,
      'demand ' + rHF.heater_frac.toFixed(2) + ' with dead elements — clearing the failure ' +
      'restores output with no re-lineup (#200)');
  /* STUCK ON (#576): a share of the bank is energized whatever the switch or the controller asks. The level cut and the shed trip
   * the breakers upstream of the stuck control, a dead bus has no power, a dead element makes no heat: each of the four wins. */
  var TOT = PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW, sOff = once(40, { heaters_stuck_on: 1, heaters_manual: 0 }),
      sAuto = once(40, { heaters_stuck_on: 1 }), sPart = once(0, { heaters_stuck_on: 0.5, heaters_manual: 0.3 });
  ckT('heaters STUCK ON heat at full power with the switch OFF, and with the controller calling for none 40 psi high',
      sOff.heater_kW === TOT && sAuto.heater_kW === TOT, sOff.heater_kW.toFixed(1) + ' and ' + sAuto.heater_kW.toFixed(1) + ' kW');
  ckT('...the demand is reported as it was asked, 0, beside the power they draw', sOff.heater_ask_kW === 0 && sAuto.heater_ask_kW === 0 &&
      sOff.heaters_stuck_frac === 1, sOff.heater_ask_kW + ' / ' + sOff.heater_energized_kW.toFixed(1) + ' kW');
  ckT('...with half of them stuck, the other half still follows the demand (30 % asked: 65 %)',
      Math.abs(sPart.heater_energized_kW / TOT - 0.65) < 1e-9, (100 * sPart.heater_energized_kW / TOT).toFixed(1) + ' %');
  var wins = [['safety injection', { si_active: true }], ['a dead bus', { ac_available: false }], ['a dead element', { heaters_failed: true }], ['the 17 % level cut', {}]].map(function (w) {
    var p = PZ.createPressurizer(w[0] === 'the 17 % level cut' ? { level_frac: 0.12 } : {});   /* 12 %: the bank is still 70 % under water */
    return [w[0], PZ.stepPressurizer(p, stub(15.41), DT, Object.assign({ heaters_stuck_on: 1 }, w[1])).heater_energized_kW]; });
  ckT('...and safety injection, a dead bus, a dead element and the 17 % level cut each still end the heat',
      wins.every(function (w) { return w[1] === 0; }), wins.map(function (w) { return w[0] + ' ' + w[1].toFixed(0); }).join(', '));
  var rSS = PZ.stepPressurizer(PZ.createPressurizer({}), stub(15.41), DT,
                               { spray_stick: true, spray_manual: 0 });
  ckT('a STUCK-OPEN spray valve sprays FULL against a manual-zero demand (the porv_stick twin)',
      rSS.spray_frac === 1 && rSS.spray_stuck === true && rSS.spray_kgs > 0,
      rSS.spray_kgs.toFixed(2) + ' kg/s with the operator demanding 0 — the demand moves, ' +
      'the valve does not');
  ckT('...a spray valve stuck open is a LOOP valve: stop the pump and its flow stops, charging untouched',
      (function () { var r = sp(0, 0, chg({ spray_stick: true, spray_manual: 0 })); return r.spray_frac === 0 && r.aux_spray_kgs === 0; })(),
      'WTSM 4.1: the auxiliary line joins downstream of the normal spray valves');
  ckT('safeties open at 2500 psia and reseat 5 % lower, not at the lift point',
      (function () {
        var p = PZ.createPressurizer({});
        var r1 = PZ.stepPressurizer(p, stub(17.25), DT, {});
        var r2 = PZ.stepPressurizer(p, stub(16.60), DT, {});   /* inside the blowdown */
        var r3 = PZ.stepPressurizer(p, stub(16.30), DT, {});   /* below 95 % of lift */
        return r1.safety_open && r2.safety_open && !r3.safety_open;
      })(), 'open at lift, HELD open through the blowdown band, reseat below it');

  /* ---- 5. PLANT-COUPLED BEHAVIOUR ---------------------------------------------------------- */
  head('THE PLANT  [settles in-band at the design point; transients move the right way]');
  var pz = PZ.createPressurizer({});
  var sys = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pz) });
  var pw = 0, pr = null;
  function ride(secs, duty) {
    for (var i = 0; i < secs / DT; i++) {
      var r = S.stepPlant(sys, DT, { corePower: 300000, sgDuty: 300000 * duty + pw });
      pw = r.pumpWork_kW;
      pr = PZ.stepPressurizer(pz, sys, DT, {});
    }
    return pr;
  }
  /* 1,200 s, not 300: the stub's opening outsurge bottoms at ~360 s, and with the heat loss in, 300 s samples the dip */
  ride(quiet ? 120 : 1200, 1.0);
  ckT('a balanced plant SETTLES inside the proportional band -- #486\'s defect, gone',
      Math.abs(pr.err_psi) <= (quiet ? 60 : 15.5) && sys.P > (quiet ? 14.9 : 15.2) && sys.P < 15.6,
      (sys.P * PSI).toFixed(1) + ' psia, err ' + pr.err_psi.toFixed(1) + ' psi -- the plant ' +
      'without this vessel settled at 1285 psia, 490 psi below its own low-pressure trip');
  ckT('...with the level near the program point and the surge asleep',
      Math.abs(pr.level_pct - 61.5) < 8 && Math.abs(pr.surge_kgs) < (quiet ? 1.5 : 0.5),
      pr.level_pct.toFixed(1) + ' %, surge ' + pr.surge_kgs.toFixed(3) + ' kg/s');
  var subc = W.subcooling(W.T_from_h(coreH(sys), sys.P), sys.P);
  ckT('...and the CORE IS SUBCOOLED at power -- saturation is no longer the attractor',
      subc > 15, 'core subcooling ' + (subc * 9 / 5).toFixed(1) + ' degF (' + subc.toFixed(1) +
      ' degC) -- the audit\'s E18 finding was ZERO, by construction, before this vessel');
  var Pbefore = sys.P;
  ride(quiet ? 30 : 60, 1.10);
  ckT('OVERCOOLING outsurges and pressure FALLS -- and the heaters answer',
      pr.surge_kgs < -1 || (sys.P < Pbefore - 0.3 && pr.heater_kW > PZ.HEATERS.prop_kW),
      'P ' + (sys.P * PSI).toFixed(0) + ' psia, level ' + pr.level_pct.toFixed(1) + ' %, ' +
      pr.heater_kW.toFixed(0) + ' kW in -- formulation 2 in the header INVERTED this response');
  var Plow = sys.P;
  ride(quiet ? 60 : 240, 1.0);
  ckT('...and the heaters RECOVER pressure once the duty rebalances',
      sys.P > Plow + (quiet ? 0.05 : 0.2),
      (Plow * PSI).toFixed(0) + ' -> ' + (sys.P * PSI).toFixed(0) + ' psia over 4 minutes');
  function coreH(s) {
    for (var k = 0; k < s.nodes.length; k++) if (s.nodes[k].id === 'core') return s.nodes[k].h;
  }

  /* ---- 5a. WHAT THE HEATERS IDLE FOR (#855, #767). WTSM 3.2: "a small number of heaters are energized
   * to make up for ambient heat losses"; WTSM 10.2 (ML11223A287): and for "the continuous bypass spray
   * flow (approximately one gpm)". Before, the vessel lost nothing: 18.2 kW drove it to +15 psi and a dead
   * bank changed nothing (-2 psi in an hour, MEASURED). */
  head('THE HEAT LOSS  [out of the outer steel, to the containment air; the heaters idle to pay for it]');
  var pzA = PZ.createPressurizer({}), rA = PZ.stepPressurizer(pzA, stub(15.41), DT, {}), idle = 0.5 * PZ.HEATERS.prop_kW;
  ckT('the heat lost and the bypass spray together are what the proportional heaters put out on setpoint (50 %)',
      rA.ambient_loss_kW > 5 && rA.bypass_spray_duty_kW > 0.3 &&
      Math.abs(rA.ambient_loss_kW + rA.bypass_spray_duty_kW - idle) < 0.2 * idle,
      rA.ambient_loss_kW.toFixed(2) + ' + ' + rA.bypass_spray_duty_kW.toFixed(2) + ' kW against ' + idle.toFixed(1));
  ck('the bypass is 1 gpm of the source\'s 840 gpm maximum, as a fraction of max_kgs', rA.bypass_spray_kgs, 3.45 / 840, 1e-6, 'kg/s');
  var rAt = PZ.stepPressurizer(PZ.createPressurizer({}), stub(15.41, 0, true), DT, {});
  ckT('...and it needs the pumps: tripped, no bypass', rAt.bypass_spray_kgs === 0 && rAt.bypass_spray_duty_kW === 0, rAt.bypass_spray_kgs + ' kg/s');
  var rAc = PZ.stepPressurizer(PZ.createPressurizer({}), stub(15.41), DT, { vessel_air_c: 20 });
  ckT('the loss is toward the air the caller passes, not a constant', rAc.ambient_loss_kW > rA.ambient_loss_kW * 1.05,
      rAc.ambient_loss_kW.toFixed(2) + ' kW at 68 degF, ' + rA.ambient_loss_kW.toFixed(2) + ' at 125');
  /* one step, bank dead, two vessels: the steel ends colder by exactly the heat reported, and only the OUTER lumps feel it */
  var pH = PZ.createPressurizer({}), T0h = pH.wall.T.slice(), pI = PZ.createPressurizer({});
  var rH = PZ.stepPressurizer(pH, stub(15.41), DT, { heaters_failed: true });
  PZ.stepPressurizer(pI, stub(15.41), DT, { heaters_failed: true, vessel_air_c: pI.wall.T[pI.wall.n - 1] });
  var dIn = 0, dOut = 0, wn = pH.wall.nb;
  for (var iw = 0; iw < wn; iw++) { dIn += pI.wall.T[iw] - pH.wall.T[iw]; dOut += pI.wall.T[wn + iw] - pH.wall.T[wn + iw]; }
  ckT('...and it comes out of the OUTER steel, all of it, once',
      Math.abs(dOut * pH.wall.C - rH.ambient_loss_kW * DT) < 0.02 * rH.ambient_loss_kW * DT && Math.abs(dIn) < 1e-9,
      (dOut * pH.wall.C / DT).toFixed(2) + ' kW from the outer lumps, ' + rH.ambient_loss_kW.toFixed(2) + ' reported, inner ' + dIn.toFixed(6));
  /* seeded at its steady lean: the plant does not open by warming or cooling its own steel */
  var maxW = 0; for (iw = 0; iw < 2 * wn; iw++) maxW = Math.max(maxW, Math.abs(pH.wall.T[iw] - T0h[iw]) / DT);
  ckT('a new vessel opens with the steel already leaning toward the air', T0h[wn] < T0h[0] - 0.1 && maxW < 0.02,
      'inner ' + T0h[0].toFixed(2) + ', outer ' + T0h[wn].toFixed(2) + ' degC, moving ' + maxW.toFixed(4) + ' degC/s at most');
  var pzF = PZ.createPressurizer({}), sysF = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzF) });
  var pwF = 0, P1F = 0, nF = quiet ? 900 : 1800;
  for (var iF = 0; iF < 2 * nF / DT; iF++) {
    pwF = S.stepPlant(sysF, DT, { corePower: 300000, sgDuty: 300000 + pwF }).pumpWork_kW;
    PZ.stepPressurizer(pzF, sysF, DT, { heaters_failed: true });
    if (iF === Math.round(nF / DT)) P1F = sysF.P;
  }
  var fF = (sysF.P - P1F) * PSI * 3600 / nF;
  ckT('a dead heater bank lets pressure FALL, 60 to 250 psi an hour (TMI-1, 1981, all heaters off: "approximately 110 PSI / hour", ML20067D243)',
      fF < -60 && fF > -250, fF.toFixed(1) + ' psi an hour');

  /* ---- 5b. THE LEVEL CONTROL SYSTEM (stage 2a — WTSM 10.3) --------------------------------- */
  head('LEVEL CONTROL  [PI on charging; the program follows Tavg; two sourced protections]');
  /* ⚠ THIS CHECK IS THE DECISION, WHICH IS WHY IT IS A BARE LITERAL AND MUST STAY ONE. It is
   * the same ruling, on the same quantity, that run_pwr2_dumpctl pins for the Tavg program's
   * copy. It used to be 291.67 degC (557 degF), the WTSM 4-loop plant's own no-load point,
   * adopted with the sourced 25/61.5 % endpoints. RE-ANCHORED to GINNA's 547 degF *(OWNER
   * RULING, 2026-09-06: "Move the pressurizer copy too")*, #645, following #508 — Ginna UFSAR
   * ch15 (ML20339A101) Table 15.0-3 note d: "All analyses assumed a programmed no-load TAVG of
   * 547F." The module header carries the measurements. */
  ck('the level program\'s no-load knot is Ginna\'s PROGRAMMED 547 degF (ML20339A101 Tbl 15.0-3 note d)',
     PZ.LEVEL.tavg_noload_c, 286.11, 1e-9, 'degC');
  /* ...AND IT IS THE SAME NO-LOAD Tavg THE Tavg PROGRAM ITSELF USES, which is the defect #645
   * fixed and the reason the bare literal above is not enough on its own. The level program is
   * linear in Tavg between a no-load and a full-power knot; pwr2_dumpctl's Tref program is
   * linear in load between the SAME two. They are one plant quantity held in two files — the
   * #557 second-copy class — and while they disagreed the two described different coolant
   * expansions: 0.00 points low at no load but 10.95 low at 0.30 dispatch, 7.91 at 0.50.
   * ⚠ IT HID BECAUSE THE PROGRAM CLAMPS. Below the knot levelProgram returns its 25 % floor,
   * and 547-557 degF lay entirely inside that clamp, so the no-load point — the one anybody
   * checks, and the one the check above and every initial condition stand on — read an identical
   * 25.00 % under EITHER anchor. Only the agreement can see it. Exact equality: this is one
   * number in two places, not two roundings of one measurement. */
  ckT('...and it is the SAME no-load Tavg pwr2_dumpctl programs Tref from — one plant quantity, ' +
      'two files (the part-load half of the program is invisible at the no-load knot)',
      PZ.LEVEL.tavg_noload_c === DC.DUMP.tavg_noload_c,
      'level program ' + PZ.LEVEL.tavg_noload_c + ' degC vs Tref program ' +
      DC.DUMP.tavg_noload_c + ' degC');
  /* THE FULL-POWER KNOT IS THE OTHER HALF OF THE SAME OBJECT *(OWNER RULING, 2026-09-06: "A" —
   * keep 580.1 degF and re-derive the dependents from this plant's span)*, #647. It is this
   * plant's own #479 heat-balance design point, not a citation, which is why the literal is
   * bare and must stay one. The equality is the point: pwr2_dumpctl's Tref program and this
   * level program are linear between the SAME two knots, and pwr2_dumpctl's turbine-trip band
   * is now DERIVED from their difference — so a drift in either copy would put three things out
   * of step at once. #645 caught the no-load half of exactly this; nothing was watching this
   * half. */
  ck('the level program\'s full-power knot is this plant\'s design Tavg, 580.1 degF (#479)',
     PZ.LEVEL.tavg_full_c, 304.5, 1e-9, 'degC');
  ckT('...and it is the SAME full-power Tavg pwr2_dumpctl programs Tref to, and derives its ' +
      'turbine-trip band from — one plant quantity, two files',
      PZ.LEVEL.tavg_full_c === DC.DUMP.tavg_full_c,
      'level program ' + PZ.LEVEL.tavg_full_c + ' degC vs Tref program ' +
      DC.DUMP.tavg_full_c + ' degC');
  ck('the program runs 25 % at the no-load Tavg',
     100 * PZ.levelProgram(PZ.LEVEL.tavg_noload_c), 25, 1e-9, '%');
  ck('...to 61.5 % at the full-power Tavg', 100 * PZ.levelProgram(PZ.LEVEL.tavg_full_c), 61.5, 1e-9, '%');
  ckT('...and CLAMPS beyond both ends — a cooldown below no-load does not program a vacuum',
      Math.abs(PZ.levelProgram(280) - 0.25) < 1e-12 &&
      Math.abs(PZ.levelProgram(320) - 0.615) < 1e-12, '');
  /* THE PROGRAM REFERENCE REJECTS INSTRUMENT NOISE (#516 item 10). The caller wires this to
   * the INDICATED Tavg, correctly (HR1) — and the program's slope (1.985 %/degC since #645, and
   * 2.845 when the numbers below were taken) amplifies that
   * channel's noise straight onto the SETPOINT, where the level PI cannot reject it. Measured
   * on the shipped plant at steady full power: TRUE Tavg spanned 0.022 degC, INDICATED 0.63,
   * and the published program swung 1.77 % while charging hunted 0 to 17 gpm.
   *
   * DRIVEN WITH A SQUARE WAVE, not noise: a deterministic +-0.35 degC alternation about the
   * full-power Tavg, which is the measured indicated span and needs no PRNG. */
  var pzN = PZ.createPressurizer({ level_frac: 0.615 });
  var progLo = null, progHi = null, tN = 0;
  for (var iN = 0; iN < Math.round(600 / DT); iN++) {
    var tavgN = 304.5 + (Math.floor(tN / 2) % 2 ? 0.35 : -0.35);   /* 2 s half-period */
    var rN = PZ.stepPressurizer(pzN, stub(15.41), DT, { tavg_c: tavgN });
    tN += DT;
    if (tN > 300) {                       /* after the lag has settled */
      if (progLo === null || rN.level_program_pct < progLo) progLo = rN.level_program_pct;
      if (progHi === null || rN.level_program_pct > progHi) progHi = rN.level_program_pct;
    }
  }
  /* ⚠ THE UNLAGGED REFERENCE IS DERIVED FROM THE PROGRAM, NOT RETYPED (#645, 2026-09-06). This
   * read a literal `2.845` %/degC — a THIRD copy of the program's slope, in the check whose whole
   * claim is a ratio to that slope. The re-anchor moved the slope to 1.985 and the literal did
   * not go red (the lagged swing shrinks by the same factor, so the check stayed comfortably
   * inside its 15 % band) — it would simply have gone on reporting the wrong denominator for
   * ever, which is the failure mode a bare number in a threshold always has. */
  var slopePctPerC = 100 * (PZ.GEOM.level_program_full - PZ.GEOM.level_program_noload) /
                     (PZ.LEVEL.tavg_full_c - PZ.LEVEL.tavg_noload_c);
  var progSwing = progHi - progLo, inSwing = 0.70 * slopePctPerC;   /* what an UNLAGGED program would do */
  ckT('the program reference LAGS its Tavg input, so channel noise does not become setpoint ' +
      'motion (unlagged, a +-0.35 degC channel swings the program ' + inSwing.toFixed(2) + ' %)',
      progSwing < inSwing * 0.15,
      'program swings ' + progSwing.toFixed(3) + ' % of an unlagged ' + inSwing.toFixed(2) + ' %');
  /* THE DISCRIMINATOR: a lag long enough to kill the noise must still TRACK a real ramp, or it
   * has traded one defect for a worse one. At the ruled 100 degF/hr cooldown limit the
   * first-order lag's steady error is tau*rate, and the check names the number rather than
   * asserting the constant — a retune of program_lag_s moves both sides together. */
  var pzR = PZ.createPressurizer({ level_frac: 0.615 });
  /* ⚠ 400 s, NOT 1800. The first draft ramped for 30 min, which at this rate leaves the
   * program's 12.83 degC span entirely — both sides then clamp to the 25 % floor and the check
   * reports a triumphant 0.000 % error while asserting nothing at all. 400 s covers 6.2 degC
   * and stays inside the span, where the two sides can actually differ. */
  var tavgR = 304.5, rateR = 55.556 / 3600;      /* 100 degF/hr in degC/s */
  var rR = null;
  for (var iR = 0; iR < Math.round(400 / DT); iR++) {
    tavgR -= rateR * DT;
    rR = PZ.stepPressurizer(pzR, stub(15.41), DT, { tavg_c: tavgR });
  }
  var trackErr = Math.abs(rR.level_program_pct - 100 * PZ.levelProgram(tavgR));
  ckT('...and it still TRACKS a 100 degF/hr ramp to within 1.5 % of program (tau*rate, not drift)',
      trackErr < 1.5 && trackErr > 0.2 &&
      100 * PZ.levelProgram(tavgR) > 26 && 100 * PZ.levelProgram(tavgR) < 60,
      'lags program by ' + trackErr.toFixed(3) + ' % at tau ' + PZ.LEVEL.program_lag_s + ' s');
  /* ⚠ THIS LINE CARRIED THE SAME CHECK TWICE (#645, 2026-09-06) — two identical `ck(...)` calls on
   * one physical line, so the tally read one higher than the coverage. A duplicate is not merely
   * cosmetic: it inflates the number a reader uses to judge how well-covered this module is, and
   * a check counted twice can never disagree with itself. Deleted the second copy. */
  ck('the low-level cut is the sourced 17 %', PZ.LEVEL.low_cut_pct, 17, 0, '%');
  ck('the high-level alarm is the sourced 70 %', PZ.LEVEL.hi_alarm_pct, 70, 0, '%');
  ck('the anticipatory backup-heater band is the sourced +5 %',
     PZ.LEVEL.backup_above_program_pct, 5, 0, '%');
  /* The +5 % anticipator: a vessel ABOVE program energises the backup heaters even with
   * pressure AT setpoint — "the insurge water is cooler ... automatically energizes the backup
   * heaters in an effort to offset that effect" (WTSM 10.3.4). */
  var pzHi = PZ.createPressurizer({ level_frac: 0.615 + 0.07 });
  var rHi = PZ.stepPressurizer(pzHi, stub(15.41), DT, { tavg_c: 304.5 });
  ckT('level 7 % ABOVE program energises the backup heaters at setpoint pressure',
      rHi.backup_on === true, 'the sourced anticipator, not the pressure ladder (err ' +
      rHi.err_psi.toFixed(1) + ' psi)');
  var pzLo = PZ.createPressurizer({ level_frac: 0.16 });
  var rLo = PZ.stepPressurizer(pzLo, stub(at(-40)), DT, { tavg_c: 304.5 });
  ckT('16 % level CUTS ALL HEATERS and ISOLATES LETDOWN, against a -40 psi error demanding them',
      rLo.heater_kW === 0 && rLo.letdown_isolated === true && rLo.low_level_cut === true,
      'a heater in a steam environment is a damaged one (WTSM 10.3.4)');
  var pzHys2 = PZ.createPressurizer({ level_frac: 0.16 });
  PZ.stepPressurizer(pzHys2, stub(15.41), DT, {});
  pzHys2.V_liq = 0.185 * pzHys2.V;                     /* between cut and restore */
  PZ.stepPressurizer(pzHys2, stub(15.41), DT, {});
  var stillCut = pzHys2.lowLevelCut;
  pzHys2.V_liq = 0.21 * pzHys2.V;
  PZ.stepPressurizer(pzHys2, stub(15.41), DT, {});
  ckT('...and the cut restores above 20 %, not at its own threshold — a latch needs a differential',
      stillCut === true && pzHys2.lowLevelCut === false,
      'still cut at 18.5 %, clear at 21 % — the #447 chatter shape, avoided by construction');
  ckT('a LOW vessel demands more charging than a vessel ON program',
      (function () {
        var a = PZ.createPressurizer({ level_frac: 0.45 });
        var b = PZ.createPressurizer({});
        return PZ.stepPressurizer(a, stub(15.41), DT, { tavg_c: 304.5 }).charging_demand >
               PZ.stepPressurizer(b, stub(15.41), DT, { tavg_c: 304.5 }).charging_demand + 0.2;
      })(), 'the PI\'s proportional half, in the direction the source states');

  /* CLOSED LOOP with the real CVCS: the plant holds its level near program, and a drain is
   * answered with full charging. Rides shortened in quiet mode; the loud run asserts the band. */
  var pzC = PZ.createPressurizer({});
  var sysC = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzC) });
  var cvC = CV.createCVCS({});
  var prC = null, pwC = 0;
  function rideC(secs, sink) {
    for (var i = 0; i < secs / DT; i++) {
      var cr = CV.stepCVCS(cvC, sysC, DT);
      var srcs = (cr.sources || []).slice();
      if (sink) srcs.push({ node: 'cold_leg', mdot: -sink, h: W.h_l(288, sysC.P) });
      var r = S.stepPlant(sysC, DT, { corePower: 300000, sgDuty: 300000 + pwC, sources: srcs });
      pwC = r.pumpWork_kW;
      prC = PZ.stepPressurizer(pzC, sysC, DT, { tavg_c: 304.5 });
      cvC.chargingDemand = prC.charging_demand;
      /* the wiring the FACADE uses since #624 item 14: the 17 % cut drives the protective
       * isolate, not the operator's orifice lineup. A hand-wired loop that writes the cut into
       * `letdownOpen` is testing a plant the shell no longer builds. */
      cvC.letdownIsolated = prC.letdown_isolated;
    }
    return prC;
  }
  rideC(quiet ? 90 : 600, 0);
  ckT('closed-loop with the CVCS, the level HOLDS near program and the demand is off the rails',
      Math.abs(prC.level_pct - prC.level_program_pct) < (quiet ? 10 : 4) &&
      prC.charging_demand < 1 - 1e-9,
      prC.level_pct.toFixed(1) + ' % against program ' + prC.level_program_pct.toFixed(1) +
      ' %, demand ' + prC.charging_demand.toFixed(2) + ' — a railed demand is a wound-up ' +
      'integral, the first closed-loop probe\'s measured defect');
  var lvlPre = prC.level_pct;
  /* 40 -> 60 s (#657 null self-test). THE RED WAS THE DRAIN LEG, NOT THE RECOVERY BELOW:
   * `demDrained >= 1` is the clause that failed, and charging does not rail until the level has
   * fallen far enough. MEASURED at 1 s resolution on this fixture: demand 0.904 at 40 s, 0.99887
   * at 42 s, 1.00000 from 43 s and flat at 1.00000 for the whole remaining 160 s of drain -- so
   * 60 s is 40 % past the edge onto a saturated plateau, not a cliff. The recovery ride below
   * was already clearing its bar at 80 s (+1.86 of a +1 bar) and is untouched. */
  rideC(quiet ? 60 : 120, 6.0);
  var lvlDrained = prC.level_pct, demDrained = prC.charging_demand;
  rideC(quiet ? 80 : 300, 0);
  ckT('a 6 kg/s drain pulls the level down and the controller answers with FULL charging',
      lvlDrained < lvlPre - 10 && demDrained >= 1 - 1e-9 && prC.level_pct > lvlDrained + 1,
      lvlPre.toFixed(1) + ' -> ' + lvlDrained.toFixed(1) + ' % drained, demand ' +
      demDrained.toFixed(2) + ', recovering to ' + prC.level_pct.toFixed(1) +
      ' % — CVCS-scale recovery is SLOW, which is the real plant\'s shape too');

  /* ---- 5c. THE TMI LEVERS (stage 2b) — and the DECEPTION EMERGES --------------------------- */
  head('THE TMI LEVERS  [stuck PORV, block valve, tailpipe — nothing below is scripted]');
  var pzT = PZ.createPressurizer({});
  var sysT = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzT) });
  var cvT = CV.createCVCS({});
  var M0T = sysT.M_total, prT = null, pwT = 0, reliefT = 0, lostT = 0;
  function rideT(secs, drv) {
    for (var i = 0; i < secs / DT; i++) {
      var cr = CV.stepCVCS(cvT, sysT, DT);
      var srcs = (cr.sources || []).slice();
      if (reliefT > 0) {
        srcs.push({ node: 'hot_leg', mdot: -reliefT, h: prT.relief_h });
        lostT += reliefT * DT;
      }
      var r = S.stepPlant(sysT, DT, { corePower: 300000, sgDuty: 300000 + pwT, sources: srcs });
      pwT = r.pumpWork_kW;
      prT = PZ.stepPressurizer(pzT, sysT, DT, Object.assign({ tavg_c: 304.5 }, drv));
      reliefT = prT.relief_kgs;
      cvT.chargingDemand = prT.charging_demand;
      cvT.letdownIsolated = prT.letdown_isolated;   /* same wiring as rideC — #624 item 14 */
    }
    return prT;
  }
  rideT(quiet ? 40 : 120, {});
  ckT('before the failure: tailpipe COLD, no discharge, stuck reads an earned false',
      prT.tailpipe_temp_c < 100 && prT.relief_kgs === 0 && prT.porv_stuck === false,
      'tailpipe ' + prT.tailpipe_temp_c.toFixed(0) + ' degC — a pipe that has never passed');
  /* THE STICK IS A LATCH (owner design, 2026-08-25). Armed alone it moves nothing — pinned,
   * because the pre-latch build opened the valve on arming and the plant never had to lift
   * it. Then ONE second of the operator's lift, released: the latch must hold what the
   * demand no longer asks for. */
  rideT(quiet ? 20 : 60, { porv_stick: true });
  ckT('ARMING the stick lifts nothing: shut, cold, stuck false, armed reported',
      prT.relief_kgs === 0 && prT.porv_stuck === false && prT.porv_stick_armed === true &&
      prT.tailpipe_temp_c < 100,
      'stuck ' + prT.porv_stuck + ', discharge ' + prT.relief_kgs.toFixed(2) + ' kg/s');
  rideT(1, { porv_stick: true, porv_manual: true });
  rideT(quiet ? 40 : 120, { porv_stick: true });
  /* RE-EXPRESSED 2026-08-26 (#515 Build 2): the flow is ONE valve's effective area times the
   * homogeneous critical flux of what the vessel offers it, at THIS pressure — the check tests
   * the LAW, not the rated number (which the constants section pins separately). */
  var lawOne = (PZ.reliefAreas().auto_m2 / 2) * PZ.criticalFlux(prT.relief_h, sysT.P);
  ckT('...which is TMI-2\'s size per MWt: one of Ginna\'s two valves over 3.6 (#933)',
      Math.abs(PZ.RELIEF.porv_kgs / 2 / 3.6 - 1.236) < 0.01 &&
      Math.abs(PZ.reliefAreas().auto_m2 * 3.6 - PZ.reliefAreas().porv_m2) < 1e-12,
      (PZ.RELIEF.porv_kgs / 2 / 3.6).toFixed(3) + ' kg/s rated, 4.45 for the Ginna valve');
  ckT('the PORV sticks: ONE valve\'s area times the choked flux flows, and the tailpipe goes HOT',
      Math.abs(prT.relief_kgs - lawOne) < 1e-9 && prT.relief_kgs > 0 &&
      prT.tailpipe_temp_c > 200 && prT.porv_stuck === true,
      prT.relief_kgs.toFixed(2) + ' kg/s (one valve of two, at ' + (sysT.P * PSI).toFixed(0) +
      ' psia; rated 1.24 at 2350), tailpipe ' + prT.tailpipe_temp_c.toFixed(0) + ' degC');
  /* THE STUCK FRACTION (#408 ruled 2026-08-06, wired 2026-11-13): a numeric stick is how far
   * open the disc stuck. One step at 0.25 against the same vessel state must pass a quarter
   * of the one-valve law -- a RATIO, so it cannot pass by both being zero. Then back to a
   * whole valve, so the ride below is the ride it always was. */
  /* THE OPERATOR'S VALVE is a second, larger one (#933): a whole Ginna PORV, on top of a stick. */
  rideT(1, { porv_stick: true, porv_manual: true });
  var lawM = (PZ.reliefAreas().auto_m2 / 2 + PZ.reliefAreas().porv_m2 / 2) * PZ.criticalFlux(prT.relief_h, sysT.P);
  ckT('a MANUAL OPEN passes a whole Ginna valve, on top of the small one that stuck',
      Math.abs(prT.relief_kgs - lawM) < 1e-9 && lawM > 4 * PZ.reliefAreas().auto_m2 / 2 * PZ.criticalFlux(prT.relief_h, sysT.P),
      prT.relief_kgs.toFixed(2) + ' kg/s');
  rideT(1, { porv_stick: true, porv_manual: true, block_valve: false });
  ckT('...and the block valve isolates both', prT.relief_kgs === 0, '');
  rideT(1, { porv_stick: true, block_valve: true });
  ckT('...and closing it leaves the small valve stuck',
      prT.porv_stuck === true && Math.abs(prT.relief_kgs - (PZ.reliefAreas().auto_m2 / 2) *
      PZ.criticalFlux(prT.relief_h, sysT.P)) < 1e-9, prT.relief_kgs.toFixed(2) + ' kg/s');
  rideT(1, { porv_stick: 0.25 });
  var lawQ = 0.25 * (PZ.reliefAreas().auto_m2 / 2) * PZ.criticalFlux(prT.relief_h, sysT.P);
  ckT('a PARTLY stuck PORV passes its fraction of one valve: 0.25 stuck is a quarter of the law',
      Math.abs(prT.relief_kgs - lawQ) < 1e-9 && prT.relief_kgs > 0 && prT.porv_stuck === true,
      prT.relief_kgs.toFixed(3) + ' kg/s against ' + (4 * lawQ).toFixed(3) + ' fully stuck');
  rideT(1, { porv_stick: true });
  var invMid = 100 * sysT.M_total / M0T;
  rideT(2400, { porv_stick: true });   /* 1200 -> 2400 (2026-12-23): the hot steel boils the pool while pressure falls, so the vessel fills at 2,400 s, not 1,500 (85 % and 99.9 there). 160 -> 200 (2026-12-10): the short replay only. The level is still swelling at 160 s (87.8 %, was 92.2) and full at 480 (99.98 both ways) */
  var invLate = 100 * sysT.M_total / M0T;
  /* ⚠ THE MEASUREMENT THIS STAGE EXISTS FOR. Measured on the first probe: from 3 to 11 minutes
   * stuck, the LEVEL reads 100 % — high-level alarm in — while INVENTORY falls 96 -> 84 %
   * through the open valve. The depressurising loop saturates and swells into the vessel;
   * an operator "going by pressurizer level" throttles injection exactly as TMI-2's did.
   * Nothing here is scripted: the deception is the machinery. */
  ckT('THE TMI DECEPTION: the level reads HIGH while the inventory is LEAVING',
      prT.level_pct > 90 && invLate < invMid - 2 && lostT > 500,
      'level ' + prT.level_pct.toFixed(1) + ' % (hi alarm ' + prT.level_hi_alarm + ') with ' +
      lostT.toFixed(0) + ' kg gone through the valve and inventory ' + invLate.toFixed(1) +
      ' % — the level instrument is telling the truth about the vessel and lying about the plant');
  rideT(quiet ? 40 : 120, { porv_stick: true, block_valve: false });
  var lostAtIso = lostT;
  var tailAtIso = prT.tailpipe_temp_c;
  ckT('CLOSING THE BLOCK VALVE ends the loss — stuck or not',
      prT.relief_kgs === 0 && prT.block_valve_open === false,
      'discharge 0.00 with the PORV still stuck open behind the valve — the operator action ' +
      'that ended TMI-2, at minute 142');
  rideT(quiet ? 80 : 300, { porv_stick: true, block_valve: false });
  ckT('...the inventory loss is FROZEN and the tailpipe cools SLOWLY — the deceptive half',
      lostT === lostAtIso && prT.tailpipe_temp_c < tailAtIso - 20 &&
      prT.tailpipe_temp_c > 100,
      'lost held at ' + lostT.toFixed(0) + ' kg; tailpipe ' + tailAtIso.toFixed(0) + ' -> ' +
      prT.tailpipe_temp_c.toFixed(0) + ' degC — still hot minutes after isolation, which is ' +
      'why a hot pipe proves nothing about the valve');

  /* ---- 6. THE SOLID REGIME IS REACHABLE ---------------------------------------------------- */
  head('WATER SOLID  [drivable, flagged, and the plant stiffens -- the TMI curriculum\'s regime]');
  var pzS = PZ.createPressurizer({ level_frac: 0.90 });
  var sysS = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzS) });
  var prS = null, dPmax = 0, lastP = sysS.P;
  for (var iS = 0; iS < (quiet ? 150 : 400) / DT; iS++) {
    /* charging without letdown: a slow net mass ADD, the classic route to solid */
    var rS = S.stepPlant(sysS, DT, { corePower: 300000, sgDuty: 300000 + pw,
      sources: [{ node: 'cold_leg', mdot: 3.0, h: W.h_l(288, sysS.P) }] });
    prS = PZ.stepPressurizer(pzS, sysS, DT, { spray_manual: 0, heaters_manual: 0 });
    if (Math.abs(sysS.P - lastP) > dPmax) dPmax = Math.abs(sysS.P - lastP);
    lastP = sysS.P;
    if (prS.water_solid) break;
  }
  ckT('charging with no letdown DRIVES THE VESSEL SOLID -- the flag earns true',
      prS.water_solid === true && prS.level_pct > 99.9,
      'solid at t = ' + (iS * DT).toFixed(0) + ' s, ' + (sysS.P * PSI).toFixed(0) + ' psia');
  var Psolid0 = sysS.P, tSolidWin = 0;
  /* the window ends at the first RELIEF step: a solid vessel now passes WATER through the PORV
   * and safeties at the choked liquid flux (#515 Build 2), and a valve-limited rate is a
   * different claim from the liquid-compliance one this check makes */
  for (var iS2 = 0; iS2 < 10 / DT; iS2++) {
    S.stepPlant(sysS, DT, { corePower: 300000, sgDuty: 300000 + pw,
      sources: [{ node: 'cold_leg', mdot: 3.0, h: W.h_l(288, sysS.P) }] });
    prS = PZ.stepPressurizer(pzS, sysS, DT, { spray_manual: 0, heaters_manual: 0, block_valve: false });
    if (prS.relief_kgs > 0) break;
    tSolidWin += DT;
  }
  /* REFIT 2026-08-25 (#515): the old check asserted the solid rate > 8x "the max rate while
   * the bubble lived" (0.21 psi/s). That bubbled rate WAS THE DEFECT D5 §84 measured — the
   * equilibrium vessel could not spike — so the 8x ratio pinned the softness. A physical
   * bubble pressurizes at a few psi/s under 3 kg/s and the solid vessel in the liquid-
   * compliance class (3 kg/s into ~50 kg/MPa of liquid + loop ≈ 9 psi/s). Three claims
   * replace the ratio, each validated on the old build too (old: 10.1 psi/s solid, 0.21
   * bubbled — passes all three). */
  var rateSolid = (sysS.P - Psolid0) * PSI / Math.max(tSolidWin, DT);
  ckT('...and the SOLID plant pressurizes in the liquid-compliance class -- the §25.3 collapse, live',
      rateSolid > 4 && rateSolid < 25,
      rateSolid.toFixed(1) + ' psi/s solid under 3 kg/s over ' + tSolidWin.toFixed(1) +
      ' s with no relief (liquid + loop compliance ~50 kg/MPa)');
  var pzB = PZ.createPressurizer({});
  var sysB = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzB) });
  var Pb0 = sysB.P, prB = null;
  for (var iB = 0; iB < 10 / DT; iB++) {
    S.stepPlant(sysB, DT, { corePower: 300000, sgDuty: 300000 + pw,
      sources: [{ node: 'cold_leg', mdot: 3.0, h: W.h_l(288, sysB.P) }] });
    prB = PZ.stepPressurizer(pzB, sysB, DT, { spray_manual: 0, heaters_manual: 0 });
  }
  var rateBub = (sysB.P - Pb0) * PSI / 10;
  /* MEASURED 2026-08-25: 6.15 psi/s bubbled vs 7.5 solid — on a 10 s window a near-critical
   * steam bubble compresses nearly as stiffly as the liquid (the loop's own 0.24 m3/MPa is the
   * larger compliance); condensation softens it on tau_int's timescale, not in 10 s. The claim
   * is SOFTER, not a ratio: the first draft's "less than half" was a guess, not a source. */
  ckT('...while the same 3 kg/s into a BUBBLED 61.5 % vessel pressurizes more slowly (softer, not solid)',
      rateBub > 0 && rateBub < rateSolid && !prB.water_solid,
      rateBub.toFixed(2) + ' psi/s bubbled vs ' + rateSolid.toFixed(1) + ' solid');
  /* ---- 6b. SOLID IS A VOLUME, NOT A MASS (#856) ---------------------------------------------
   * The hot fill above cannot see this: at 15 MPa 0.5 kg of steam IS ~0.1 % of the vessel. At
   * 28 psia (0.19 MPa) it is 11 %, and the old mass test read level 100 % and "solid" with that
   * much steam left. Cold P-only harness: 40 m3 of 122 degF (50 degC) loop, the vessel at 90 %
   * and 30 psia, 1.3 kg/s of charging, heaters and spray off. */
  var pzC = PZ.createPressurizer({ P: 30 / PSI, level_frac: 0.90 });
  var hC = W.h_l(50, 30 / PSI);
  var sysC = RD.core.createSystem({ nodes: [{ id: 'hot_leg', V: 20, h: hC }, { id: 'cold_leg', V: 20, h: hC }],
                                    P: 30 / PSI, extraMass: PZ.extraMassFn(pzC) });
  var drvC = { spray_manual: 0, heaters_manual: 0, block_valve: false };
  var tC = 0, solidAtC = null, lvlSolidC = null, mFullC = null, tookC = 0, flipsC = 0, wasC = false, relC = null, Vv0 = null;
  for (var iC = 0; iC < 1500 / DT && sysC.P * PSI < 100; iC++) {
    RD.core.step(sysC, DT, { sources: [{ node: 'cold_leg', mdot: 1.3, h: hC }] });
    var rC = PZ.stepPressurizer(pzC, sysC, DT, drvC);
    tC += DT;
    if (rC.water_solid !== wasC) { flipsC++; wasC = rC.water_solid; }
    if (rC.water_solid && solidAtC === null) { solidAtC = tC; lvlSolidC = rC.level_pct; }
    /* what a FULL reading still accepts, from the first time the level says 99.9 % */
    if (mFullC === null && rC.level_pct >= 99.9) mFullC = rC.m_pzr;
    if (mFullC !== null) tookC = rC.m_pzr - mFullC;
    /* at 94 % with under half a kilogram of steam: a copy of the vessel, its PORV held open */
    if (relC === null && rC.level_pct > 94 && pzC.m_stm < 0.5) {
      var pzCr = JSON.parse(JSON.stringify(pzC));
      Vv0 = 100 - rC.level_pct;
      relC = PZ.stepPressurizer(pzCr, sysC, DT, { spray_manual: 0, heaters_manual: 0, porv_manual: true });
    }
  }
  ckT('A COLD VESSEL IS SOLID WHEN IT IS FULL: flagged once, at a level of at least 99.9 % (#856)',
      solidAtC !== null && lvlSolidC >= 99.9 && flipsC === 1,
      'solid at ' + (solidAtC || 0).toFixed(0) + ' s, level ' + (lvlSolidC || 0).toFixed(2) + ' %, ' + flipsC + ' flag changes');
  ckT('...and a level that reads full IS full: under 10 kg (22 lbm) more goes in before 100 psia (0.69 MPa)',
      mFullC !== null && tookC < 10 && sysC.P * PSI >= 100,
      'took ' + tookC.toFixed(1) + ' kg after 99.9 %, ' + (sysC.P * PSI).toFixed(0) + ' psia');
  ckT('...and with 5 % of the vessel still steam an open PORV passes STEAM, not pool water',
      relC !== null && !relC.water_solid && relC.relief_h > W.h_g(sysC.P) - 60,
      relC === null ? 'never sampled' : 'steam space ' + Vv0.toFixed(1) + ' %, relief at ' + relC.relief_h.toFixed(0) + ' kJ/kg');
  /* the same steam over a pool AT saturation still merges into it (2026-12-23: over a colder one it
   * stays steam, which is why the fill above no longer reaches this), and must not read as level */
  var sysAt = function (P) { return RD.core.createSystem({ nodes: [{ id: 'hot_leg', V: 20, h: hC }, { id: 'cold_leg', V: 20, h: hC }], P: P }); };
  var pzM = PZ.createPressurizer({ P: 30 / PSI, level_frac: 0.92 });
  var lvM = PZ.stepPressurizer(pzM, sysAt(30 / PSI), DT, drvC);
  ckT('...and steam carried inside a saturated pool is not read as level',
      pzM.m_stm === 0 && pzM.h_sat > W.h_f(30 / PSI) && Math.abs(lvM.level_pct - 92) < 0.5,
      'merged ' + (pzM.m_stm === 0) + ', level ' + lvM.level_pct.toFixed(2) + ' % of a vessel built at 92');
  /* ---- 7. THE INSURGE COMPRESSES THE STEAM (2026-08-25, #515 — D5 §84/§85) ----------------
   * Ginna UFSAR ch15 Table 15.2-1: a loss of load with no anticipatory trip reaches the 2425
   * psia high-pressure trip in 5.4 s from 2190 (+235 psi). The equilibrium vessel answered the
   * same insurge with +0.6 psi on this harness (+10 on the plant). The two-region vessel:
   * P-ONLY HARNESS — one 1 m3 hot-leg node and the seat, a prescribed +37 kg/s of 316 degC
   * water (200 kg / ~8 level points in 5.4 s), spray/heaters manual 0, the PORV isolated. The
   * code safeties cannot be isolated (by design), so the rides stop at 3.0 s (111 kg), before
   * the isentropic ceiling reaches 2500 psia. tau_int = Infinity is that ceiling; the adopted
   * value must sit BELOW it (condensation does something) and well ABOVE the old vessel. ---- */
  head('THE INSURGE COMPRESSES THE STEAM  [Ginna 15.2-1: +235 psi in 5.4 s; the old vessel: +0.6]');
  var CORE = RD.core, tauSaved = PZ.STRATIFY.tau_int_s;
  function pOnly(mdot, secs, tau, extraDrv) {
    PZ.STRATIFY.tau_int_s = tau;
    var p = PZ.createPressurizer({});
    var s = CORE.createSystem({ nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_l(316, 15.41) },
                                        { id: 'cold_leg', V: 1.0, h: W.h_l(288, 15.41) }],
                                P: 15.41, extraMass: PZ.extraMassFn(p) });
    s.mdot_loop = 1630;                                   /* spray needs RCP head */
    var drv = Object.assign({ spray_manual: 0, heaters_manual: 0, block_valve: false }, extraDrv || {});
    var r = PZ.stepPressurizer(p, s, DT, drv), P0 = s.P, L0 = r.level_pct, hh = W.h_l(316, 15.41);
    var lvlPrev = L0, mono = true, rainMax = 0, boilMax = 0, maxStep = 0, hfg;
    for (var t = 0; t < secs; t += DT) {
      var c = CORE.step(s, DT, { sources: mdot ? [{ node: 'hot_leg', mdot: mdot, h: hh }] : [] });
      if (Math.abs(c.dP) > maxStep) maxStep = Math.abs(c.dP);
      r = PZ.stepPressurizer(p, s, DT, drv);
      if (mdot > 0 && r.level_pct < lvlPrev - 1e-9) mono = false;
      lvlPrev = r.level_pct;
      if (r.rain_kgs > rainMax) rainMax = r.rain_kgs;
      if (r.boil_kgs > boilMax) boilMax = r.boil_kgs;
    }
    PZ.STRATIFY.tau_int_s = tauSaved;
    hfg = W.h_g(s.P) - W.h_f(s.P);
    return { dP_psi: (s.P - P0) * PSI, dLvl: r.level_pct - L0, mono: mono, rainMax: rainMax, boilMax: boilMax,
             maxStep: maxStep, rep: r, pz: p, sys: s,
             singlePhase: (p.m_sat <= 0 || p.h_sat <= W.h_f(s.P) + 1e-9) &&
                          (p.m_sub <= 0 || p.h_sub <= W.h_f(s.P) + 1e-9) &&
                          (p.m_stm <= 0 || p.h_stm >= W.h_g(s.P) - 1e-9) };
  }
  var iInf = pOnly(+37, 3.0, Infinity), iAdopt = pOnly(+37, 3.0, tauSaved), iOut = pOnly(-37, 3.0, tauSaved);
  ckT('tau -> Infinity is the ISENTROPIC CEILING: +37 kg/s for 3 s raises pressure > 120 psi ' +
      '(the equilibrium vessel: +0.4) and < 400 (a rigid steam space would give thousands)',
      iInf.dP_psi > 120 && iInf.dP_psi < 400,
      iInf.dP_psi.toFixed(1) + ' psi for ' + iInf.dLvl.toFixed(2) + ' level points');
  ckT('the ADOPTED tau_int sits below that ceiling and well above the old vessel: condensation ' +
      'does something, and the steam is still compressed',
      iAdopt.dP_psi > 0.5 * iInf.dP_psi && iAdopt.dP_psi < 0.97 * iInf.dP_psi,
      iAdopt.dP_psi.toFixed(1) + ' psi at tau ' + tauSaved + ' s vs ' + iInf.dP_psi.toFixed(1) +
      ' isentropic (' + (100 * iAdopt.dP_psi / iInf.dP_psi).toFixed(0) + ' %)');
  ckT('...at >= 10 psi per level point (was 0.06), the level rising MONOTONICALLY by 3-6 points',
      iAdopt.dP_psi / iAdopt.dLvl >= 10 && iAdopt.mono && iAdopt.dLvl > 3 && iAdopt.dLvl < 6,
      (iAdopt.dP_psi / iAdopt.dLvl).toFixed(1) + ' psi/pt, +' + iAdopt.dLvl.toFixed(2) + ' pts');
  ckT('the OUTSURGE mirror: -37 kg/s for 3 s LOWERS pressure and the expanding steam RAINS OUT',
      iOut.dP_psi < -30 && iOut.rainMax > 0 && iOut.dLvl < -3,
      iOut.dP_psi.toFixed(1) + ' psi, ' + iOut.dLvl.toFixed(2) + ' pts, rain-out up to ' +
      iOut.rainMax.toFixed(2) + ' kg/s');
  ckT('every region is SINGLE-PHASE at the step boundary after both rides (flash and rain-out ' +
      'at the solved P — formulation 1\'s killer, by construction)',
      iAdopt.singlePhase && iOut.singlePhase && iInf.singlePhase,
      'pool subcool ' + iAdopt.rep.pool_subcool_kJkg.toFixed(1) + ' kJ/kg, steam superheat ' +
      iAdopt.rep.steam_superheat_kJkg.toFixed(1) + ' kJ/kg after the insurge');
  ckT('no step of any ride approaches P_JUMP_MAX (2.0 MPa/step)',
      iInf.maxStep < 0.1 && iOut.maxStep < 0.1,
      'max |dP|/step ' + Math.max(iInf.maxStep, iOut.maxStep).toFixed(4) + ' MPa');
  /* ---- WHERE THE INSURGE LANDS, AND WHAT IT BRINGS (#657 blind spots) ----------------------
   * Two mutations survived everything above: the insurge handed to `addPool` (formulation 2
   * re-armed) and the arrival enthalpy dropped to h_f. Neither moves any quantity the checks
   * above read — the pressure still rises, the level still rises monotonically, every region
   * is still single-phase at the boundary, and `singlePhase` asks only that h_sub <= h_f + eps,
   * which a SATURATED layer satisfies exactly. The stratification is the whole reason the
   * bottom layer exists (D5 §84), so it has to be asserted where it is VISIBLE: on the ride
   * that puts 112 kg of 316 degC water into a 344 degC vessel.
   *
   * ⚠ THE FIXTURE IS RE-BUILT HERE rather than read off `iAdopt`, because both claims are about
   * a CHANGE across the surge and `pOnly` keeps only the end state. Same harness, same
   * +37 kg/s for 3.0 s, one step taken first so the "before" is a settled step boundary. */
  var surgeAB = (function () {
    var p = PZ.createPressurizer({});
    var s = CORE.createSystem({ nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_l(316, 15.41) },
                                        { id: 'cold_leg', V: 1.0, h: W.h_l(288, 15.41) }],
                                P: 15.41, extraMass: PZ.extraMassFn(p) });
    s.mdot_loop = 1630;
    var drv = { spray_manual: 0, heaters_manual: 0, block_valve: false }, hh = W.h_l(316, 15.41);
    PZ.stepPressurizer(p, s, DT, drv);
    var m0 = p.m_sub + p.m_sat, E0 = p.m_sub * p.h_sub + p.m_sat * p.h_sat,
        sub0 = p.m_sub, sat0 = p.m_sat;
    for (var t = 0; t < 3.0; t += DT) {
      CORE.step(s, DT, { sources: [{ node: 'hot_leg', mdot: 37, h: hh }] });
      PZ.stepPressurizer(p, s, DT, drv);
    }
    var hotH = null;
    for (var i = 0; i < s.nodes.length; i++) if (s.nodes[i].id === 'hot_leg') hotH = s.nodes[i].h;
    var dmL = (p.m_sub + p.m_sat) - m0;
    return { dSub: p.m_sub - sub0, dSat: p.m_sat - sat0, dmL: dmL, hotH: hotH,
             hArr: ((p.m_sub * p.h_sub + p.m_sat * p.h_sat) - E0) / dmL,
             hf: W.h_f(s.P), h_sub: p.h_sub, P: s.P };
  })();
  /* 1. IT STRATIFIES. The insurge belongs in the BOTTOM layer, not mixed through the saturated
   * pool — that difference is the bubble's job, and handing it to liquid density is the
   * formulation this vessel was rebuilt to leave behind.
   * MEASURED: the liquid inventory gains 112.2 kg, of which 108.4 kg (96.6 %) arrives in the
   * stratified layer and 3.8 kg in the pool (rain-out). With the insurge routed to `addPool`
   * it is 0.0 kg and 113.4 kg — the layer is never created at all. The 80 % bar sits 16.6
   * points inside the measurement and the defect cannot produce any fraction above zero. */
  ckT('an insurge STRATIFIES in the bottom layer -- it does not mix through the saturated pool',
      surgeAB.dmL > 100 && surgeAB.dSub / surgeAB.dmL > 0.80,
      surgeAB.dSub.toFixed(1) + ' of ' + surgeAB.dmL.toFixed(1) + ' kg (' +
      (100 * surgeAB.dSub / surgeAB.dmL).toFixed(1) + ' %) landed in the layer, ' +
      surgeAB.dSat.toFixed(1) + ' kg in the pool; routed to addPool it is 0.0 / 113.4');
  /* 2. AND IT BRINGS THE HOT LEG'S ENTHALPY WITH IT. Asserted on the ENERGY the liquid gains
   * per kg gained, not on h_sub, and deliberately: h_sub also reads wrong when the layer is
   * never created (check 1's defect), while the energy form is placement-blind and answers
   * only the question "what enthalpy arrived".
   * ⚠ THE PRECONDITION IS PART OF THE CHECK. If the hot leg were AT saturation the two
   * formulations would be the same number and this would be an identity — so the fixture's own
   * subcooling is asserted from Layer 0, not assumed. MEASURED: the hot leg sits at
   * 1429.4 kJ/kg against h_f = 1674.2, 244.8 kJ/kg (a 244.8 kJ/kg deficit is ~28 degC of
   * subcooling at this pressure); the liquid gains 1500.3 kJ/kg, 173.9 BELOW saturation.
   * With the arrival dropped to h_f it gains 1732.4 kJ/kg -- 48.7 kJ/kg ABOVE it, the wrong
   * side of the bar by 148.7. The bar is h_f - 100, which is 73.9 inside the measurement. */
  ckT('...at the HOT LEG\'s enthalpy -- the liquid gains energy well BELOW saturation',
      surgeAB.hotH < surgeAB.hf - 150 && surgeAB.hArr < surgeAB.hf - 100,
      surgeAB.hArr.toFixed(1) + ' kJ/kg gained per kg, against h_f ' + surgeAB.hf.toFixed(1) +
      ' and a hot leg at ' + surgeAB.hotH.toFixed(1) + '; an arrival at h_f reads 1732.4');
  /* MANUAL heaters and spray on the design vessel, no surge: the two authorities act on their
   * own regions (heaters boil the liquid, spray condenses the steam) */
  var iHeat = pOnly(0, 60, tauSaved, { heaters_manual: 1 });
  ckT('MANUAL heaters (full bank) RAISE pressure in the 0.2-1.5 psi/s class and BOIL the pool',
      iHeat.dP_psi / 60 > 0.2 && iHeat.dP_psi / 60 < 1.5 && iHeat.boilMax > 0,
      (iHeat.dP_psi / 60).toFixed(2) + ' psi/s, boiling up to ' + iHeat.boilMax.toFixed(3) + ' kg/s');
  var iSpray = pOnly(0, 60, tauSaved, { spray_manual: 1 });
  ckT('MANUAL spray (full) LOWERS pressure by CONDENSING steam into the pool',
      iSpray.dP_psi < -20 && iSpray.rep.spray_cond_kgs > 0 && iSpray.pz.m_stm < iInf.pz.m_stm,
      iSpray.dP_psi.toFixed(1) + ' psi over 60 s, condensing ' + iSpray.rep.spray_cond_kgs.toFixed(3) +
      ' kg/s of steam');
  /* the SAVE MIGRATION: a pre-#515 vessel (m_pzr / h_bar / V_liq) lands on the two-region
   * vessel it implied — same mass to table accuracy, same level */
  var oldPz = PZ.createPressurizer({ level_frac: 0.55 });
  var oldLike = { V: oldPz.V, m_pzr: oldPz.m_pzr, V_liq: 0.55 * oldPz.V,
                  h_bar: (oldPz.m_sat * W.h_f(15.41) + oldPz.m_stm * W.h_g(15.41)) / oldPz.m_pzr,
                  setpoint_mpa: 15.41, backupOn: false, porvOpen: false, safetyOpen: false,
                  waterSolid: false, emptied: false, heatersShed: false, levErrInt: 0,
                  lowLevelCut: false, porvStuck: false, porvManual: false, blockOpen: true, T_tail_c: 50 };
  var migrated = PZ.migrateState(oldLike, 15.41);
  ckT('an OLD save (m_pzr / h_bar / V_liq) migrates to the two-region vessel it implied: same ' +
      'mass to 0.1 kg, same level to 0.5 %, no h_bar left behind',
      migrated.m_stm !== undefined && Math.abs(PZ.extraMassFn(migrated)(15.41) - oldPz.m_pzr) < 0.1 &&
      Math.abs(100 * migrated.V_liq / migrated.V - 55) < 0.5 && migrated.h_bar === undefined,
      'seat ' + PZ.extraMassFn(migrated)(15.41).toFixed(2) + ' vs ' + oldPz.m_pzr.toFixed(2) +
      ' kg, level ' + (100 * migrated.V_liq / migrated.V).toFixed(2) + ' %');
  /* ...AND THE SAVE THAT NEEDS NO OTHER MIGRATION GETS ITS SHELL (#587, blind until #657).
   * A post-#515 save already carries regions, so it takes migrateState's early return — the
   * wall build sits BEFORE that return for exactly this path, and nothing was reading it. The
   * shell checks at the top of this file all build a FRESH vessel, which takes the constructor's
   * own wall seat and says nothing about the restore path.
   * ⚠ ASSERTED AS AN EFFECT AND AN A/B, not as a field: `createPressurizer({ dryWall: true })`
   * IS the pre-#587 save shape (regions, no metal), so the same insurge ride runs three ways.
   * MEASURED over the +37 kg/s, 3 s insurge: the restored vessel exchanges -5.95 kJ with its
   * metal, peaking at 4.17 kW, and that is the SAME number a freshly built vessel exchanges to
   * 0.01 kJ; the metal-less vessel exchanges exactly 0.00. With the build skipped the restored
   * vessel reads 0.00 too and the pressure response is the dry one. */
  var wallAB = (function () {
    function insurge(pz) {
      var s = CORE.createSystem({ nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_l(316, 15.41) },
                                          { id: 'cold_leg', V: 1.0, h: W.h_l(288, 15.41) }],
                                  P: 15.41, extraMass: PZ.extraMassFn(pz) });
      s.mdot_loop = 1630;
      var drv = { spray_manual: 0, heaters_manual: 0, block_valve: false },
          hh = W.h_l(316, 15.41), Q = 0, air = 0, peak = 0, r;
      PZ.stepPressurizer(pz, s, DT, drv);
      var metal = function () { return pz.wall ? pz.wall.C * pz.wall.T.reduce(function (a, b) { return a + b; }, 0) : 0; }, m0 = metal();
      for (var t = 0; t < 3.0; t += DT) {
        CORE.step(s, DT, { sources: [{ node: 'hot_leg', mdot: 37, h: hh }] });
        r = PZ.stepPressurizer(pz, s, DT, drv);
        Q += (r.wall_kW || 0) * DT; air += r.ambient_loss_kW * DT;
        if (Math.abs(r.wall_kW || 0) > peak) peak = Math.abs(r.wall_kW || 0);
      }
      return { Q: Q, air: air, peak: peak, dMetal: metal() - m0 };
    }
    var restored = PZ.migrateState(PZ.createPressurizer({ P: 15.41, dryWall: true }), 15.41);
    var fresh = PZ.createPressurizer({ P: 15.41 });
    return { M: restored.wall ? restored.wall.M_kg : 0,
             Mfresh: fresh.wall ? fresh.wall.M_kg : 0,
             r: insurge(restored), f: insurge(fresh),
             d: insurge(PZ.createPressurizer({ P: 15.41, dryWall: true })) };
  })();
  ckT('...and a save that needs NO other migration still comes back with WORKING shell metal',
      wallAB.M > 0 && wallAB.M === wallAB.Mfresh &&
      wallAB.r.Q < -1 && Math.abs(wallAB.r.Q - wallAB.f.Q) < 0.01 && Math.abs(wallAB.d.Q) < 1e-12,
      wallAB.M.toFixed(0) + ' kg of metal taking ' + (-wallAB.r.Q).toFixed(2) + ' kJ out of the ' +
      'insurge (peak ' + wallAB.r.peak.toFixed(2) + ' kW) against ' + (-wallAB.f.Q).toFixed(2) +
      ' kJ for a freshly built vessel and ' + wallAB.d.Q.toFixed(2) + ' for one with no metal');

  ckT('...and the metal gains exactly what the fluid gives it, less the heat lost outside',
      wallAB.f.dMetal > 1 && Math.abs(wallAB.f.dMetal + wallAB.f.Q + wallAB.f.air) < 0.001,
      'metal +' + wallAB.f.dMetal.toFixed(3) + ' kJ, fluid ' + wallAB.f.Q.toFixed(3) + ' kJ, outside ' + wallAB.f.air.toFixed(3) + ' kJ');

  /* THE SHELL STANDS IN SLICES (2026-12-23). A vessel 30 % full whose pressure is let down through the PORV: the
   * steel below the water boils it and follows saturation; the steel in the steam lags. One temperature for
   * the whole shell cannot do both, and inert steel beside the pool did neither. */
  var slab = (function () {
    var pz = PZ.createPressurizer({ P: 15.41, level_frac: 0.3 }), P = 15.41, r, boil = 0, stored = function () {
      return pz.wall.C * pz.wall.T.reduce(function (a, b) { return a + b; }, 0); };
    var s = CORE.createSystem({ nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_l(250, 15.41) }, { id: 'cold_leg', V: 1.0, h: W.h_l(240, 15.41) }],
                                P: P, extraMass: PZ.extraMassFn(pz) });
    var drv = { spray_manual: 0, heaters_manual: 0 }, m0 = stored(), Q = 0;   /* Q: out of the steel, to the fluid and to the air */
    for (var i = 0; i < 600 / DT; i++) {
      CORE.step(s, DT, { sources: [] });
      r = PZ.stepPressurizer(pz, s, DT, i < 60 / DT ? Object.assign({ porv_manual: true }, drv) : drv);
      Q += (r.wall_kW + r.ambient_loss_kW) * DT; if (i > 60 / DT) boil = Math.max(boil, r.boil_kgs);
    }
    var Ts = W.T_sat(s.P), w = pz.wall;
    /* then cold steel under steam: the film condenses, and the metal gains it */
    var c = PZ.createPressurizer({ P: 7, level_frac: 0.3 }), cs = CORE.createSystem({ nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_f(7) }],
      P: 7, extraMass: PZ.extraMassFn(c) }), k, ms = c.m_stm, cr;
    for (k = 0; k < c.wall.n; k++) c.wall.T[k] -= 40;
    var top0 = c.wall.T[c.wall.nb - 1]; CORE.step(cs, DT, { sources: [] }); cr = PZ.stepPressurizer(c, cs, DT, drv);
    /* and a save from before the slices: one chain of two lumps */
    var o = PZ.createPressurizer({ P: 7 }); o.wall = { n: 2, C: 5 * o.wall.n * o.wall.C / 10, T: [250, 270], M_kg: o.wall.M_kg };
    var n0 = PZ.createPressurizer({ P: 7 }).wall.T; PZ.migrateState(o, 7);
    return { low: w.T[2] - Ts, top: w.T[w.nb - 1] - Ts, err: stored() - m0 + Q, boil: boil, lvl: r.level_pct, P: s.P,
             dTop: c.wall.T[c.wall.nb - 1] - top0, lost: ms - c.m_stm, kW: cr.wall_kW,
             mig: o.wall.nb === PZ.WALL.bands ? Math.max.apply(0, o.wall.T.map(function (x, i) { return Math.abs(x - n0[i]); })) : 1e9, cold: W.T_sat(7) - o.wall.T[0], nb: o.wall.nb };
  })();
  ckT('ten minutes after a relief the steel under water is near saturation, and the steel in steam is still hot',
      Math.abs(slab.low) < 8 && slab.top > 12 && slab.boil > 0.01,
      '20 to 30 % up: ' + (slab.low * 1.8).toFixed(0) + ' degF, top slice +' + (slab.top * 1.8).toFixed(0) + ' degF over saturation, boiling up to ' +
      slab.boil.toFixed(3) + ' kg/s, level ' + slab.lvl.toFixed(0) + ' %, ' + (slab.P * PSI).toFixed(0) + ' psia');
  ckT('...and every kilojoule the steel lost is in the water, the steam or the air outside', Math.abs(slab.err) < 0.01, slab.err.toFixed(4) + ' kJ');
  ckT('steam condenses on steel colder than itself, and the steel warms', slab.dTop > 0 && slab.lost > 0 && slab.kW < -100,
      (-slab.kW).toFixed(0) + ' kW, ' + slab.lost.toFixed(3) + ' kg in a step');
  /* until 2026-12-28 it came back with the same heat: cold steel in the steam, and pressure fell under the accumulators' */
  ckT('a save with one wall temperature comes back in slices as warm as a vessel standing at that pressure', slab.nb === PZ.WALL.bands && slab.mig < 1e-6 && slab.cold < 2,
      slab.nb + ' slices, ' + slab.mig.toFixed(6) + ' degC off, inside ' + slab.cold.toFixed(2) + ' degC under saturation');

  /* A POOL THAT IS ALL DRY STEAM (the last steam merged into no pool) leaves at its own enthalpy. Built directly: the
   * steam line break ride that found it no longer passes through it, its hot steel keeps a steam space. */
  var dry = (function () {
    var pz = PZ.createPressurizer({ P: 3, level_frac: 0.98, dryWall: true }), s = CORE.createSystem({
      nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_f(3) }], P: 3, extraMass: PZ.extraMassFn(pz) });
    var h = W.h_g(3) + 300; pz.m_sub = pz.m_sat; pz.h_sub = W.h_f(3) - 50; pz.m_sat = 0.49; pz.h_sat = h; pz.m_stm = 0;
    pz.m_pzr = pz.m_sub + pz.m_sat;
    PZ.stepPressurizer(pz, s, DT, { spray_manual: 0, heaters_manual: 0 });
    return { want: h, got: pz.m_stm > 0 ? pz.h_stm : pz.h_sat };
  })();
  ckT('a pool of dry steam leaves with its superheat', Math.abs(dry.got - dry.want) < 5, dry.got.toFixed(0) + ' of ' + dry.want.toFixed(0) + ' kJ/kg');

  /* steam hotter than saturation comes up the surge line with its superheat: the vessel's heat rises by V dP and dm x h */
  var hotIn = [0, 300].map(function (sh) {
    var pz = PZ.createPressurizer({ P: 3, level_frac: 0.3, dryWall: true }), P1 = 3.01, s = CORE.createSystem({
      nodes: [{ id: 'hot_leg', V: 1.0, h: W.h_g(3) + sh }], P: 3, extraMass: PZ.extraMassFn(pz) });
    var H = function () { return pz.m_stm * pz.h_stm + pz.m_sub * pz.h_sub + pz.m_sat * pz.h_sat; }, drv = { spray_manual: 0, heaters_manual: 0 };
    PZ.stepPressurizer(pz, s, DT, drv); var h0 = H(), hin = pz.h_fill; s.P = P1;
    var r = PZ.stepPressurizer(pz, s, DT, drv), dm = r.surge_kgs * DT;
    return { dm: dm, err: H() - h0 - dm * hin - 1000 * pz.V * 0.01 };
  });
  ckT('superheated steam coming up the surge line keeps its superheat', hotIn[1].dm > 0.01 && hotIn.every(function (x) { return Math.abs(x.err) < 0.1 * hotIn[1].dm * 300; }),
      hotIn[1].dm.toFixed(3) + ' kg carrying ' + (hotIn[1].dm * 300).toFixed(2) + ' kJ of superheat; out of balance ' + hotIn.map(function (x) { return x.err.toFixed(3); }).join(' / ') + ' kJ');

  /* ---- 8. THE CHOKED RELIEF LAW (#515 Build 2, 2026-08-26) --------------------------------- */
  head('THE CHOKED RELIEF  [area from the rating, flux from Layer 0; steam, then flashing water]');
  var Ar = PZ.reliefAreas(), Pr = PZ.RELIEF.porv_rated_mpa;
  ck('a manually opened PORV passes EXACTLY Ginna\'s rated mass of saturated steam AT the rating pressure',
     Ar.manual_m2 * PZ.criticalFlux(W.h_g(Pr), Pr), PZ.RELIEF.porv_kgs / 2, 1e-9, 'kg/s');
  ck('...and the safeties theirs at 2500 psia',
     Ar.safety_m2 * PZ.criticalFlux(W.h_g(PZ.RELIEF.safety_rated_mpa), PZ.RELIEF.safety_rated_mpa),
     PZ.RELIEF.safety_kgs, 1e-9, 'kg/s');
  var gS16 = PZ.criticalFlux(W.h_g(16.2), 16.2), gS69 = PZ.criticalFlux(W.h_g(6.9), 6.9),
      gL69 = PZ.criticalFlux(W.h_f(6.9), 6.9), gS2 = PZ.criticalFlux(W.h_g(2.0), 2.0);
  var gIdeal = function (P) { var g = 1.3, R = 461.5, T = W.T_sat(P) + 273.15;
    return P * 1e6 * Math.sqrt(g / (R * T)) * Math.pow(2 / (g + 1), (g + 1) / (2 * (g - 1))); };
  ckT('saturated STEAM chokes within 25 % of ideal-gas choked flow at 16.2, 6.9 and 2.0 MPa',
      Math.abs(gS16 / gIdeal(16.2) - 1) < 0.25 && Math.abs(gS69 / gIdeal(6.9) - 1) < 0.25 &&
      Math.abs(gS2 / gIdeal(2.0) - 1) < 0.25,
      gS16.toFixed(0) + ' vs ' + gIdeal(16.2).toFixed(0) + ' kg/m2s at 16.2 MPa; ' +
      gS69.toFixed(0) + ' vs ' + gIdeal(6.9).toFixed(0) + ' at 6.9');
  ckT('...and the steam flux falls with pressure (choked flow ~ P): 6.9 MPa passes 35-50 % of 16.2',
      gS69 / gS16 > 0.35 && gS69 / gS16 < 0.50, (100 * gS69 / gS16).toFixed(0) + ' %');
  ckT('saturated LIQUID chokes at 2-4x the steam flux (flashing water, the Moody class) — and ' +
      'well below the orifice law\'s sqrt(2 rho dP), which overstates flashing flow 10x',
      gL69 / gS69 > 2 && gL69 / gS69 < 4 &&
      gL69 < 0.4 * Math.sqrt(2 * W.rho_l_sat(W.T_sat(6.9)) * 6.8e6),
      'liquid ' + gL69.toFixed(0) + ' vs steam ' + gS69.toFixed(0) + ' kg/m2s at 6.9 MPa; orifice ' +
      Math.sqrt(2 * W.rho_l_sat(W.T_sat(6.9)) * 6.8e6).toFixed(0));
  /* the SOLID vessel relieves WATER: drive the TMI vessel solid and read what leaves */
  var pzR = PZ.createPressurizer({ level_frac: 0.999999 });
  driveSolid(pzR, 330);
  var rR = PZ.stepPressurizer(pzR, stub(at(120), 1630), DT, { porv_manual: true, setpoint_mpa: 17.0 });
  ckT('a SOLID vessel relieves LIQUID through the open valve — at the liquid flux, 2-4x the steam rate',
      rR.relief_h < W.h_f(at(120)) + 1e-6 && rR.water_solid &&
      rR.relief_kgs > 2 * Ar.manual_m2 * PZ.criticalFlux(W.h_g(at(120)), at(120)),
      rR.relief_kgs.toFixed(2) + ' kg/s of water at ' + rR.relief_h.toFixed(0) + ' kJ/kg vs ' +
      (Ar.manual_m2 * PZ.criticalFlux(W.h_g(at(120)), at(120))).toFixed(2) + ' of steam');

  /* ---- THE HR1 SPLIT (2026-08-20, the instrument layer's control switchover) --------------
   * CONTROL (heaters/spray/PORV ladder, level PI, 17 % cut) reads drivers.indicated_*;
   * the CODE SAFETIES read TRUE pressure. Both halves proven on LIES, because a healthy
   * indicated channel is indistinguishable from truth (#220). */
  head('THE HR1 SPLIT  [the ladder believes the instrument; the safeties believe the metal]');
  var pzH = PZ.createPressurizer({});
  var sysH = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzH) });
  for (var kH = 0; kH < 200; kH++) PZ.stepPressurizer(pzH, sysH, 0.02, {});
  /* The lie is HELD 8 s — the ladder answers it through the 2 s control-channel lag
   * (2026-08-31 chatter fix); a one-step read sees the lagged seed. Passes pre-filter too. */
  var rLie = null;
  for (kH = 0; kH < 400; kH++) {
    rLie = PZ.stepPressurizer(pzH, sysH, 0.02,
      { indicated_pressure_mpa: pzH.setpoint_mpa - 30 / 145.03774 });
  }
  ckT('an indicated -30 psi lie drives the heaters FULL with true P at the setpoint',
      rLie.heater_frac === 1 && pzH.backupOn === true,
      'heater frac ' + rLie.heater_frac + ', backup ' + pzH.backupOn);
  var rLie2 = null;
  for (kH = 0; kH < 10; kH++) {
    rLie2 = PZ.stepPressurizer(pzH, sysH, 0.02,
      { indicated_pressure_mpa: pzH.setpoint_mpa + 120 / 145.03774 });
  }
  ckT('an indicated +120 psi lie opens the PORV -- and the code safety stays SHUT (true P fine)',
      pzH.porvOpen === true && pzH.safetyOpen === false,
      'porv ' + pzH.porvOpen + ', safety ' + pzH.safetyOpen);
  /* the mechanical half: true P past 2500 psia while the indicated channel lies LOW */
  sysH.P = 2510 / 145.03774;
  PZ.stepPressurizer(pzH, sysH, 0.02,
    { indicated_pressure_mpa: pzH.setpoint_mpa - 100 / 145.03774 });
  ckT('true P at 2510 psia lifts the CODE SAFETY though the indicated channel lies low',
      pzH.safetyOpen === true,
      'a spring-loaded valve has no instrument in its loop -- the split, both halves');
  var pzL = PZ.createPressurizer({});
  var sysL = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(pzL) });
  for (kH = 0; kH < 200; kH++) PZ.stepPressurizer(pzL, sysL, 0.02, {});
  var rLvl = PZ.stepPressurizer(pzL, sysL, 0.02, { indicated_level_pct: 10 });
  ckT('an indicated 10 % level lie latches the 17 % heater cut with the true level healthy',
      pzL.lowLevelCut === true && rLvl.heater_kW === 0,
      'cut ' + pzL.lowLevelCut + ', heaters ' + rLvl.heater_kW + ' kW');

  /* ---- HEATER ELEVATION (#573) — the ruled physics, and the one case it is FOR -------------
   * *(OWNER RULING, 2026-08-12, answer 3 of five: "physical heater elevation with progressive
   * authority loss", narrowed the same day by "2: keep both" — the bistable above survives ON
   * TOP as protection.)* Catalog rows HE-1 / HE-2 / HE-3; HE-2 is the check immediately above.
   *
   * ⚠ THE FEATURE IS UNREACHABLE ON A HEALTHY PLANT, BY CONSTRUCTION. The band sits below the
   * 17 % cut, so the bistable de-energizes the bank before the derate can do anything. Every
   * check here therefore drives the level channel to LIE — which is not a contrivance, it is
   * HE-3, the case the mechanism exists for. A probe run at a healthy indicated level would
   * pass against a plant with no derate at all. */
  head('HEATER ELEVATION  [progressive loss on TRUE level; the bistable is a different thing]');
  var HEB = PZ.HEATERS.elev_bot_pct, HET = PZ.HEATERS.elev_top_pct;
  /* THE ORDERING IS THE CLAIM, not the two literals. S1 exists to de-energize the bank BEFORE
   * it uncovers; a band straddling the cut would make the protection fire in the middle of its
   * own subject, and the two numbers could drift into that without any probe noticing. */
  ckT('the band sits ENTIRELY below the sourced 17 % cut — the ordering S1 exists for',
      HET < PZ.LEVEL.low_cut_pct && HEB < HET && HEB > 0,
      HEB + ' .. ' + HET + ' % against a cut at ' + PZ.LEVEL.low_cut_pct + ' %');
  /* the level channel STUCK HIGH at 55 %: the latch never fires, so the derate is the only
   * thing left — HE-3's premise, built once and reused down the ramp */
  function atTrueLevel(pct) {
    var p = PZ.createPressurizer({ level_frac: pct / 100 });
    var sy = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(p) });
    return { r: PZ.stepPressurizer(p, sy, 0.02, { indicated_level_pct: 55, heaters_manual: 1 }),
             pz: p };
  }
  var eBelow = atTrueLevel(HEB - 2), eMid = atTrueLevel((HEB + HET) / 2),
      eAbove = atTrueLevel(HET + 5);
  var TOTKW = PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW;
  ckT('HE-1: the wetted fraction RAMPS across the bank — 0 below, 0.5 mid, 1 above',
      eBelow.r.heater_wetted_frac === 0 &&
      Math.abs(eMid.r.heater_wetted_frac - 0.5) < 1e-9 &&
      eAbove.r.heater_wetted_frac === 1,
      eBelow.r.heater_wetted_frac.toFixed(3) + ' / ' + eMid.r.heater_wetted_frac.toFixed(3) +
      ' / ' + eAbove.r.heater_wetted_frac.toFixed(3) + ' — the 0-or-full cliff is what this ' +
      'replaces as the PHYSICS (#348 and #447 are records of what a cliff does)');
  ckT('...and DELIVERED power follows it, half a bank delivering half the kW',
      Math.abs(eMid.r.heater_kW - 0.5 * TOTKW) < 1e-6 &&
      eBelow.r.heater_kW === 0 && Math.abs(eAbove.r.heater_kW - TOTKW) < 1e-6,
      eBelow.r.heater_kW.toFixed(2) + ' / ' + eMid.r.heater_kW.toFixed(2) + ' / ' +
      eAbove.r.heater_kW.toFixed(2) + ' kW against an installed ' + TOTKW.toFixed(2));
  /* THE SPLIT IS THE TRAP, so it gets its own check rather than riding on the one above.
   * The bank is still ENERGIZED when it is dry — a heater kW indication is electrical — and
   * publishing the derated number would walk the operator's demand down on every MANUAL press
   * (#538 by a new road, since the board re-sends its readback as the new demand). */
  ckT('the ENERGIZED bank is full at every level: the gauge is electrical, not thermal',
      Math.abs(eBelow.r.heater_energized_kW - TOTKW) < 1e-6 &&
      Math.abs(eMid.r.heater_energized_kW - TOTKW) < 1e-6,
      'dry bank still drawing ' + eBelow.r.heater_energized_kW.toFixed(2) + ' kW while ' +
      'delivering ' + eBelow.r.heater_kW.toFixed(2) + ' — that difference IS the HE-3 lesson');
  /* HE-3, AS AN EFFECT AND NOT A FRACTION. The standing rule: a row's gate must assert the
   * effect, never the write. Two identical plants, both with the level channel stuck at 55 %,
   * one inside the band and one above it — the uncovered one must pressurize measurably more
   * slowly, and the latch must be FOOLED in both (that is what makes it HE-3 rather than HE-2). */
  /* ⚠ THE PLANT MUST BE STEPPED TOO, and the first version of this probe was not — it stepped
   * the pressurizer alone and both legs read +0.00 psi, because pressure is solved by Layer 2
   * from mass and energy with this vessel's extraMass in it, not returned by this module. A
   * probe that measures 0 on BOTH sides passes any inequality you happen to write; it measured
   * nothing. Core power and SG duty are held at zero so the ONLY thing moving pressure is the
   * heater — the manual-before-auto order, applied to a single term. */
  function riseRate(truePct) {
    var p = PZ.createPressurizer({ level_frac: truePct / 100 });
    var sy = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41, extraMass: PZ.extraMassFn(p) });
    var P0 = sy.P, pwk = 0;
    for (var i = 0; i < 1500; i++) {
      var sr = S.stepPlant(sy, 0.02, { corePower: 0, sgDuty: pwk });
      pwk = sr.pumpWork_kW;
      PZ.stepPressurizer(p, sy, 0.02, { indicated_level_pct: 55, heaters_manual: 1 });
    }
    return { dP_psi: (sy.P - P0) * PSI, cut: p.lowLevelCut, shed: p.heatersShed };
  }
  var hotDry = riseRate(HEB + 0.5), hotWet = riseRate(HET + 10);
  ckT('HE-3: with the level channel STUCK at 55 % the 17 % latch is FOOLED — it never fires',
      hotDry.cut === false && hotDry.shed === false && hotWet.cut === false,
      'lowLevelCut ' + hotDry.cut + ' at a TRUE ' + (HEB + 0.5) + ' % — the operator and the ' +
      'bistable are lied to by the same transmitter (the CA-10 leg)');
  ckT('...and the PHYSICS is then the only thing bounding the deadhead — the dry bank ' +
      'pressurizes far more slowly',
      hotDry.dP_psi < 0.25 * hotWet.dP_psi && hotWet.dP_psi > 0.5,
      '+' + hotDry.dP_psi.toFixed(2) + ' psi over 30 s uncovered against +' +
      hotWet.dP_psi.toFixed(2) + ' covered — #334 ran full power into an uncovered bank to ' +
      '2207 psia with the coolant 240 degC subcooled');


  /* ---- THE OUTSURGE IS PRICED REGION BY REGION (#890) ---------------------------------------
   * A vessel holding a little water and steam, given a pressure fall whose outsurge takes ALL of
   * the water and a whiff of steam. The heat handed to the hot leg must be the enthalpy of what
   * actually left; the shipped code priced the whole of it at the last region's (steam). */
  var pzO = PZ.createPressurizer({ P: 0.83, level_frac: 0.005 }), stO = stub(0.83, 60);
  stO.nodes[0].h = 727;                                       /* the hot leg of the #890 ride */
  PZ.stepPressurizer(pzO, stO, DT, { heaters_manual: 0, spray_manual: 0 });   /* re-freezes the seat */
  var mL0 = pzO.m_sub + pzO.m_sat, dPo = 0;
  var want = null, rO = null;
  for (var kO = 1; kO < 4000 && rO === null; kO++) {            /* the first fall that draws steam too */
    var Po = 0.83 - kO * 1e-4, out = pzO.m_pzr - PZ.extraMassFn(pzO)(Po);
    if (out <= mL0 * 1.0005) continue;
    dPo = Po - pzO.P_ref;
    var hL = (pzO.m_sub * (pzO.h_sub + pzO.v_sub * dPo) + pzO.m_sat * (pzO.h_sat + pzO.v_sat * dPo)) / mL0;
    want = (mL0 * (hL - 727) + (out - mL0) * (pzO.h_stm + pzO.v_stm * dPo - 727)) / DT;
    stO.P = Po;
    rO = PZ.stepPressurizer(pzO, stO, DT, { heaters_manual: 0, spray_manual: 0 });
  }
  ckT('AN OUTSURGE THAT EMPTIES THE LIQUID IS PRICED BY WHAT LEFT, region by region (#890)',
      rO !== null && Math.abs(rO.surge_heat_kW - want) < 1e-3 * Math.abs(want) + 1 &&
      rO.surge_kgs < -mL0 / DT * 1.0001,
      rO === null ? 'the fixture never drew steam' :
      (rO.surge_heat_kW / 1000).toFixed(2) + ' MW delivered vs ' + (want / 1000).toFixed(2) +
      ' MW carried out; all-as-steam would be ' + (-rO.surge_kgs * (pzO.h_stm - 727) / 1e6).toFixed(2) + ' GW');

  /* ---- A SOLID VESSEL HEATED FROM BELOW OVERTURNS, IT DOES NOT STRATIFY UPSIDE DOWN (#888) ----
   * The state the un-fixed vessel reached: hot water at the bottom, 400 kJ/kg colder water above,
   * no steam, heaters on. Merging them in ONE step contracts the vessel's water by 0.1 m3, and in
   * a solid plant that is the pressure solve. Assert the invariant: no step asks the loop for more
   * than a kilogram of make-up (the instant merge asked 84). */
  var pzI = PZ.createPressurizer({ P: 11.73 }), stI = stub(11.73, 1630);
  stI.nodes[0].h = 1104;
  var hfI = W.h_f(11.73);
  pzI.m_stm = 0; pzI.m_sat = 1571; pzI.h_sat = 1015; pzI.m_sub = 1504; pzI.h_sub = hfI - 40;
  pzI.P_ref = 11.73; pzI.v_stm = 0; pzI.v_sub = 1000 / W.rho_from_h(pzI.h_sub, 11.73);
  pzI.v_sat = 1000 / W.rho_from_h(1015, 11.73); pzI.m_liq = 3075; pzI.m_pzr = 3075; pzI.rho_out_liq = 660;
  for (var kI = 0; kI < 3; kI++) PZ.stepPressurizer(pzI, stI, DT, { heaters_manual: 1, spray_manual: 0 });
  var worstI = 0, solidAll = true, gap0 = pzI.h_sub - pzI.h_sat, gapMax = gap0;
  for (kI = 0; kI < 1200 / 0.1; kI++) {
    var rI = PZ.stepPressurizer(pzI, stI, 0.1, { heaters_manual: 1, spray_manual: 0 });
    worstI = Math.max(worstI, Math.abs(rI.surge_kgs) * 0.1);
    if (pzI.m_sub > 1) gapMax = Math.max(gapMax, pzI.h_sub - pzI.h_sat);
    if (!rI.water_solid) solidAll = false;
  }
  ckT('HOT WATER UNDER COLD IN A SOLID VESSEL OVERTURNS -- no step contracts by a kilogram (#888)',
      solidAll && worstI < 1 && gapMax <= gap0 + 1e-6 && pzI.h_sat > 1015 + 50,
      'worst make-up ' + worstI.toFixed(3) + ' kg in one step over 20 min of full heaters; bottom-to-top ' +
      'gap ' + gap0.toFixed(0) + ' -> ' + (pzI.h_sub - pzI.h_sat).toFixed(0) + ' kJ/kg');

  /* ---- LOW-TEMPERATURE OVERPRESSURE PROTECTION, LTOP (#854; OWNER RULING 2026-12-11 "854 = A.") ---
   * Ginna FTI 86-1234820-03 (1997, ML17264B045): "nominal setpoint of 410 psig", low setpoint
   * "whenever the reactor coolant system temperature is less than 322°F"; Westinghouse 1991
   * (ML17262A378 §1.2) ARMED on cooldown below the preset temperature. #952: ARMED WHENEVER COLD,
   * bubble or solid, from any IC -- Ginna TS Bases B 3.4.12 Rev 101 (ML20339A221) applies LTOP in
   * MODE 4 at or below the enable temperature, MODE 5 and MODE 6 head on, with no bubble exception;
   * the 1991 bubble-draw disarm is superseded. Literals retyped from the documents; pressures probed a few psi
   * off each threshold. Ladder setpoint at the 1700 psia board floor, the cold ICs' own seat.
   * Temperatures are given on BOTH leg channels (the declared 2-of-2) unless a check is about
   * one channel. Level is the INDICATED channel: 100 = solid, 25 = the no-load program. */
  head('LTOP  [410 psig below 322 F; armed whenever cold, bubble or solid (#952)]');
  var LT_SP = 11.72, fc = function (f) { return (f - 32) * 5 / 9; };
  function psig(x) { return (x + 14.696) / PSI; }
  ck('LTOP nominal lift is Ginna\'s 410 psig', PZ.RELIEF.ltop_open_mpa * PSI - 14.696, 410, 0.01, 'psig');
  ck('LTOP enable temperature is Ginna\'s 322 F', PZ.RELIEF.ltop_enable_c * 9 / 5 + 32, 322, 0.01, 'F');
  function newLt() { return PZ.createPressurizer({ setpoint_mpa: LT_SP }); }
  /* one step: P_true psig, indicated psig (defaults to true), Tcold/Thot F, indicated level % */
  function lt(p, Pt, tcF, thF, lvl, Pi, extra) {
    p.setpoint_mpa = LT_SP;
    var d = { setpoint_mpa: LT_SP, indicated_pressure_mpa: psig(Pi === undefined ? Pt : Pi), indicated_level_pct: lvl };
    if (tcF !== null) d.indicated_tcold_c = fc(tcF);
    if (thF !== null) d.indicated_thot_c = fc(thF);
    return PZ.stepPressurizer(p, stub(psig(Pt)), DT, Object.assign(d, extra || {}));
  }
  var ltA = lt(newLt(), 414, 122, 122, 100), ltB = lt(newLt(), 406, 122, 122, 100);
  ckT('cold and SOLID (122 F, level 100 %): 414 psig LIFTS the PORV, 406 psig does not',
      ltA.ltop_armed === true && ltA.porv_open === true && ltA.relief_kgs > 0 &&
      ltB.ltop_armed === true && ltB.porv_open === false,
      'armed ' + ltA.ltop_armed + '; open at 414 ' + ltA.porv_open + ', at 406 ' + ltB.porv_open +
      ' (the ladder alone would wait for 1700 + 100 psi)');
  var ltH = lt(newLt(), 414, 400, 400, 100);
  ckT('hot (400 F) and solid: 414 psig does NOT lift -- above 322 F the ladder owns the PORV',
      ltH.ltop_armed === false && ltH.porv_open === false, 'armed ' + ltH.ltop_armed);
  var ltI = lt(newLt(), 414, 122, 122, 100, 400);
  ckT('HR1: the low setpoint reads the pressure CHANNEL (true 414 psig read as 400: shut)',
      ltI.ltop_armed === true && ltI.porv_open === false, 'open ' + ltI.porv_open);
  /* H1 (critic round 1): one cold-leg RTD stuck at 122 F at power cannot arm it, nor can a hot leg
   * stuck cold; and a level channel failed high at power cannot arm it either */
  var ltS1 = lt(newLt(), 2236, 122, 600, 100, undefined, { setpoint_mpa: 15.41 }), ltS2 = lt(newLt(), 2236, 550, 122, 100, undefined, { setpoint_mpa: 15.41 });   /* at the 2235 setpoint: the ladder stays shut */
  ckT('ONE channel cannot arm it at power: Tcold stuck 122 F (Thot 600) or Thot stuck 122 F (Tcold 550), level failed solid',
      ltS1.ltop_armed === false && ltS1.porv_open === false && ltS2.ltop_armed === false && ltS2.porv_open === false,
      'armed ' + ltS1.ltop_armed + ' / ' + ltS2.ltop_armed + ' at 2236 psig');
  var ltT = lt(newLt(), 414, 122, null, 100, undefined, { tavg_c: fc(400) });
  ckT('the cold-leg CHANNEL is read, not Tavg (Tcold 122 F, Tavg 400 F as the hot-leg stand-in: not armed)',
      ltT.ltop_armed === false, 'armed ' + ltT.ltop_armed);
  var ltK = lt(newLt(), 414, null, null, 100, undefined, { tavg_c: fc(122) });
  var ltL = lt(newLt(), 414, null, null, 100);
  ckT('no leg channels falls back to Tavg; no temperature at all is the pre-LTOP plant',
      ltK.ltop_armed === true && ltK.porv_open === true && ltL.ltop_armed === false && ltL.porv_open === false,
      'Tavg-only armed ' + ltK.ltop_armed + '; none armed ' + ltL.ltop_armed);
  /* the cooldown: 330 F with a bubble at 25 % (not armed), through 320 F (ARMED by the crossing),
   * and it STAYS armed with the bubble at normal level -- the 1991 cooldown text */
  var ltC = newLt(); var ltC0 = lt(ltC, 300, 330, 330, 25).ltop_armed;
  var ltC1 = lt(ltC, 300, 320, 320, 25).ltop_armed;
  for (var kC = 0; kC < 50; kC++) lt(ltC, 300, 300, 300, 25);
  var ltC2 = ltC.ltopArmed;
  ckT('cooldown: not armed at 330 F, ARMED crossing 320 F, still armed at 300 F with the bubble at normal level',
      ltC0 === false && ltC1 === true && ltC2 === true, ltC0 + ' / ' + ltC1 + ' / ' + ltC2);
  /* the heatup (#952): solid, level drawn to 60 %, to 26 % = normal, solid again -- ARMED throughout;
   * a boot at 122 F with a bubble at normal level IS armed and lifts at 414 psig, and stays armed. */
  var ltD = newLt(); var ltD0 = lt(ltD, 300, 122, 122, 100).ltop_armed;
  var ltD1 = lt(ltD, 300, 122, 122, 60).ltop_armed, ltD2 = lt(ltD, 300, 122, 122, 26).ltop_armed;
  var ltD3 = lt(ltD, 300, 122, 122, 100).ltop_armed;
  var ltBootP = newLt(), ltBoot = lt(ltBootP, 414, 122, 122, 25);
  for (var kB = 0; kB < 50; kB++) lt(ltBootP, 300, 200, 200, 25);
  var ltBoot2 = ltBootP.ltopArmed;
  ckT('heatup (#952): solid, 60 %, 26 % (bubble drawn, normal level), solid again -- armed throughout',
      ltD0 === true && ltD1 === true && ltD2 === true && ltD3 === true, [ltD0, ltD1, ltD2, ltD3].join(' / '));
  ckT('...and a cold boot with a bubble at normal level IS armed (414 psig lifts), still armed at 200 F (#952)',
      ltBoot.ltop_armed === true && ltBoot.porv_open === true && ltBoot2 === true, 'armed ' + ltBoot.ltop_armed + ' / ' + ltBoot2);
  /* the latch: lift at 414, still open at 402 (between reseat 395 and lift 410), shut at 391 */
  var ltP = newLt(); lt(ltP, 414, 122, 122, 100);
  var ltM = lt(ltP, 402, 122, 122, 100), ltN = lt(ltP, 391, 122, 122, 100);
  ckT('LTOP latch: open at 414, STILL open at 402, shut at 391 psig (15 psi reseat)',
      ltM.porv_open === true && ltN.porv_open === false, 'at 402 ' + ltM.porv_open + ', at 391 ' + ltN.porv_open);
  /* arming hysteresis on the cooldown crossing: armed at 320 F, holds at 322.5, drops at 323.5 */
  var ltQ = newLt(); lt(ltQ, 300, 330, 330, 25); lt(ltQ, 300, 320, 320, 25);
  var ltQ1 = lt(ltQ, 300, 322.5, 322.5, 25).ltop_armed, ltQ2 = lt(ltQ, 300, 323.5, 323.5, 25).ltop_armed;
  ckT('arming hysteresis: armed at 320 F holds at 322.5, drops at 323.5 (1 F band)',
      ltQ1 === true && ltQ2 === false, ltQ1 + ' / ' + ltQ2);
  var ltO = newLt(); delete ltO.ltopArmed; delete ltO.ltopSolidSeen; delete ltO.ltopCold;
  var ltOr = lt(ltO, 414, 122, 122, 100);
  ckT('an old save (no LTOP fields) arms on its first cold step', ltOr.ltop_armed === true && ltOr.porv_open === true, '');
  /* #929 -- THE SEAT ON A VESSEL WITH ALMOST NOTHING IN IT. MEASURED on a cold refill (severity 1.0, blackout cleared at
   * 900 s, 60x, seed 9027, 1,734 s): 44.0 -> 24.4 psia (0.30 -> 0.17 MPa) in one step, the steam priced at the density before
   * the fall, and 807 kg of water in the next step into the room that left: level 0 -> 20 % beside a melted core. */
  function seatSys(P, h, up, out) {
    return { P: P, halfEmpty: true, nodes: [{ id: 'hot_leg', V: 2.0, h: h }, { id: 'cold_leg', V: 2.0, h: 500 }], junctionFlow: { upper_plenum: up, hot_leg: out } };
  }
  function seatFill(p, P) {                          /* the share of the vessel its regions fill at P */
    return ((p.m_stm ? p.m_stm / globalThis.RD.pwr2.vtable.rho_from_h(p.h_stm, P) : 0) + (p.m_sat ? p.m_sat / globalThis.RD.pwr2.vtable.rho_from_h(p.h_sat, P) : 0) +
            (p.m_sub ? p.m_sub / globalThis.RD.pwr2.vtable.rho_from_h(p.h_sub, P) : 0)) / p.V;
  }
  var s0 = 44.0 / 145.0377, s1 = 24.4 / 145.0377, seatOut = [0, 0.02].map(function (lv) {
    var q = PZ.createPressurizer({ P: s0, level_frac: lv, setpoint_mpa: 15.41 }); q.wall = undefined;
    var r = PZ.stepPressurizer(q, seatSys(s1, 438, 0, 0), 0.02, {});
    return { fill: seatFill(q, s1), left: q.m_pzr, r: r };
  });
  ckT('a 20 psi (0.14 MPa) fall in one step leaves the vessel FULL, dry or with 2 % of water in it (#929)',
      seatOut.every(function (x) { return Math.abs(x.fill - 1) < 0.02; }),
      seatOut.map(function (x) { return (100 * x.fill).toFixed(1) + ' % full, ' + x.left.toFixed(2) + ' kg'; }).join('; '));
  /* the other half: the pressure comes back up, and the hot leg held 1.9 t of water a step ago or 0.1 kg */
  var seatIn = [[0.9, 0, 0], [0.9, 30, -20], [1900, 0, 0]].map(function (c) {
    var q = PZ.createPressurizer({ P: s1, level_frac: 0, setpoint_mpa: 15.41 }); q.wall = undefined;
    q.h_fill = 438; var y = seatSys(s1, 438, c[1], c[2]);
    if (c[0] < 1) y.nodes[0].V = 0.001;              /* a hot leg with 0.96 kg in it, at the density of water */
    PZ.stepPressurizer(q, y, 0.02, {});
    var m0 = q.m_pzr, m = PZ.seatMass(q, 34 / 145.0377); return m - m0;
  });
  ckT('an insurge takes no more than the hot leg holds and is being given, and all it needs when that is there (#929)',
      seatIn[0] > 0.5 && seatIn[0] < 1.0 && Math.abs(seatIn[1] - seatIn[0] - 1.0) < 0.05 && seatIn[2] > 500,
      seatIn.map(function (x) { return x.toFixed(2); }).join(' / ') + ' kg: a kilogram there; 50 kg/s more arriving for 0.02 s; a full hot leg');
  /* and the solve may still bisect on it: m(P) never falls as P rises, across both joints of the frozen and the kept price */
  var seatMono = [0, 0.001, 0.02, 0.3, 1].every(function (lv) {
    var q = PZ.createPressurizer({ P: s0, level_frac: lv, setpoint_mpa: 15.41 }), was = -1;
    q.hot_kg = 40;
    for (var pk = 5; pk < 90; pk += 0.25) { var mk = PZ.seatMass(q, pk / 145.0377); if (mk < was - 1e-9) return false; was = mk; }
    return true;
  });
  ckT('the seat rises with pressure from 5 to 90 psia (0.03 to 0.62 MPa) at any level, which the bisection needs (#929)', seatMono, '');
}

/* ---- run + injection self-test -------------------------------------------------------------- */
console.log('\nPWR2 Layer 5 -- THE PRESSURIZER: sourced ladder, the two-region vessel, regimes (#515)');
var rec = [];
runSuite(loadAll(), rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

/* ---- THE CLEAN-RUN GUARD (#644) -------------------------------------------------------------
 * REFUSE TO SCORE on a red clean run. The replay below counts ABSOLUTE reds in the mutant, so an
 * already-red check is red in every mutant too and EVERY mutation reads as caught — the coverage
 * instrument reporting full coverage exactly when the runner is not green. Rationale, the
 * measured case and the refuse-vs-subtract ruling: mut_flags.requireCleanRun's header. */
MUT.requireCleanRun(rec, '  run_pwr2_pressurizer: ' + pass + ' passed, ' + fail +
  ' failed  (' + rec.length + ' checks)');

var PZSRC = fs.readFileSync(path.join(SRC, 'pwr2_pressurizer.js'), 'utf8').replace(/\r\n/g, '\n');
var MUTATIONS = [
  ['the steel beside the pool is inert again', 'fP = pool ? Math.max(0, hi - lo - fB - fT) : 0;', 'fP = 0;'],
  ['the whole shell sits in water (no slice sees steam)', 'fT = Math.max(0, hi - Math.max(lo, zStm))', 'fT = 0'],
  ['the heat loss is reported and never taken (#855)', '(r - upO - qA) * dt / w.C', '(r - upO) * dt / w.C'],
  ['the heat loss comes out of the inner steel', 'w.T[i] -= (qn[i] + qc[i] * cut + r + up) * dt / w.C; w.T[nb + i] += (r - upO - qA) * dt / w.C;',
   'w.T[i] -= (qn[i] + qc[i] * cut + r + up + qA) * dt / w.C; w.T[nb + i] += (r - upO) * dt / w.C;'],
  ['the heat loss ignores the air it is given', 'made, T_air) : 0;', 'made, AMBIENT.air_default_c) : 0;'],
  ['the vessel loses nothing (#855 undone)', 'UA_kW_per_K: 0.0571', 'UA_kW_per_K: 0'],
  ['the bypass spray runs without the pumps (#767)', 'pz.waterSolid || sys.pumpTripped === true ? 0 : SPRAY.max_kgs', 'pz.waterSolid ? 0 : SPRAY.max_kgs'],
  ['steam does not condense on cold steel, but the steel warms all the same', 'if (dmC > 0) { pz.m_stm -= dmC; addPool(pz, dmC, hf); }', ''],
  ['the steel gives heat to the water and keeps it', 'w.T[i] -= (qn[i] + qc[i] * cut + r + up) * dt / w.C;', 'w.T[i] -= (r + up) * dt / w.C;'],
  ['an old save keeps its one-temperature wall', 'if (!w || w.nb !== WALL.bands) {', 'if (!w) {'],
  ['an old save spreads its one temperature over the slices', 'if (!w || w.nb !== WALL.bands) {', 'if (w && w.nb !== WALL.bands) pz.wall = w = buildShell(w.T[0], w.T[w.n - 1]);\n    if (!w) {'],
  ['superheated steam comes up the surge line at saturation',
   'addSteam(pz, xin * dm, Math.max(h_in, hg));', 'addSteam(pz, xin * dm, hg);'],
  ['a pool of dry steam loses its superheat when it flashes',
   'if (pz.m_sat > 0 && pz.h_sat >= hg) {', 'if (false) {'],
  ['LTOP never arms (#854 -- the cold plant relieves at setpoint + 100 psi again)',
   '    var cold = T <= RELIEF.ltop_enable_c ? true',
   '    var cold = false ? true'],
  ['LTOP arms on ONE channel (the 2-of-2 undone -- a stuck-cold RTD arms it at power, critic H1)',
   '    var T = Math.max(tc, th);', '    var T = Math.min(tc, th);'],
  ['LTOP lifts on TRUE pressure (HR1 undone for the low setpoint)',
   '    var ltopLift = pz.ltopArmed && P_ctl >= RELIEF.ltop_open_mpa;',
   '    var ltopLift = pz.ltopArmed && P >= RELIEF.ltop_open_mpa;'],
  ['LTOP reads Tavg, ignoring the cold-leg channel',
   '    var tc = drivers.indicated_tcold_c !== undefined ? drivers.indicated_tcold_c : drivers.tavg_c;',
   '    var tc = drivers.tavg_c;'],
  ['LTOP is stateless (recloses at the lift point -- chatters)',
   '    var ltopHold = pz.ltopArmed && P_ctl > RELIEF.ltop_reseat_mpa;',
   '    var ltopHold = pz.ltopArmed && P_ctl > RELIEF.ltop_open_mpa;'],
  ['LTOP arming has no hysteresis', '             : (pz.ltopCold === true));', '             : false);'],
  ['LTOP arms only water-solid (the pre-#952 cold boot with a bubble: unprotected)',
   '    pz.ltopArmed = cold === true;', '    pz.ltopArmed = cold === true && level_ctl >= 99.5;'],
  ['LTOP arms only on the cooldown crossing (the pre-#952 cold IC: never armed)',
   '    pz.ltopArmed = cold === true;', '    pz.ltopArmed = cold === true && (pz.ltopArmed === true || pz.ltopCold === false);'],
  ['the code safeties read the INDICATED channel (a lying-low channel could hold them shut)',
   '    if (!pz.safetyOpen && P >= RELIEF.safety_open_mpa) { pz.safetyOpen = true;',
   '    if (!pz.safetyOpen && P_ctl >= RELIEF.safety_open_mpa) { pz.safetyOpen = true;'],
  ['the ladder reads TRUTH (the HR1 split undone -- no lie can misdrive the heaters)',
   "    var P_ctl = drivers.indicated_pressure_mpa !== undefined ? drivers.indicated_pressure_mpa\n                                                             : P;",
   '    var P_ctl = P;'],
  ['the level PI and 17 % cut read TRUE level (the level channel cannot lie)',
   "    var level_ctl = drivers.indicated_level_pct !== undefined ? drivers.indicated_level_pct\n                                                              : level_pct;",
   '    var level_ctl = level_pct;'],

  /* re-anchored 2026-08-25 (#515): the seat is the two-region m(P) now */
  ['the projection loses its P-dependence (a rigid vessel wearing a bubble\'s name)',
   'if (slack >= 0) return sum + (pz.hot_kg === undefined ? slack * pz.rho_in : Math.min(slack * pz.rho_in, pz.hot_kg));',
   'if (slack >= 0) return sum;'],
  ['the migration\'s split uses the spaces\' own densities (formulation 1 — an old save lands off-level)',
   'var rf = W.rho_l_sat(W.T_sat(P)), rg = W.rho_v_sat(P);\n    var Vl = (rf - rg) > 1e-9 ? (m - rg * V) / (rf - rg) : V;',
   'var rf = W.rho_from_h(1000, P), rg = W.rho_from_h(2800, P);\n    var Vl = (rf - rg) > 1e-9 ? (m - rg * V) / (rf - rg) : V;'],
  ['the steam region is not compressed (its volume ignores the solve\'s P — a rigid steam space)',
   'var V_stm = pz.m_stm > 0 ? pz.m_stm / RHO(pz.h_stm + pz.v_stm * dP, P) : 0;',
   'var V_stm = pz.m_stm > 0 ? pz.m_stm / RHO(pz.h_stm, pz.P_ref) : 0;'],
  ['the insurge lands in the POOL (formulation 2 re-armed: the bubble\'s job handed to liquid density)',
   'pz.h_sub = (pz.m_sub * pz.h_sub + dm * h_in) / (pz.m_sub + dm);\n        pz.m_sub += dm;',
   'addPool(pz, dm, h_in);'],
  ['the interface is deleted (tau -> Infinity: no condensation, no de-superheat)',
   'if (isFinite(tau) && tau > 0) {',
   'if (false) {'],
  ['the expanding steam never rains out (a wet steam region counts as no liquid)',
   'pz.m_stm -= ml; pz.h_stm = hg; addPool(pz, ml, hf); rain_kgs = ml / dt;',
   'rain_kgs = 0;'],
  ['the pool never flashes (a superheated liquid layer counts as liquid)',
   'mv = Math.min(1, (pz.h_sat - hf) / hfg) * pz.m_sat;',
   'mv = 0;'],
  ['spray condenses nothing (an energy sink with no mass transfer)',
   'var dmS = Math.min(Q_spray_kW * dt / Math.max(pz.h_stm - hf, 1), pz.m_stm);',
   'var dmS = 0;'],
  /* ⚠ RE-ANCHORED AT #587. This named `if (!pz || pz.m_stm !== undefined) return pz;`, which
   * #587 split in two so the shell could be built BEFORE the early return. The mutation then
   * silently stopped applying and the runner reported ANCHOR MISS — the standing trap ("a
   * refactor moves the line its anchor names") arriving in this file. Anchored on the
   * reconstruction's own first line now, which is what the check is actually about. */
  ['the migration returns an old save unreconstructed',
   'if (pz.m_stm !== undefined) return pz;',
   'if (true) return pz;'],
  /* #587 — and the wall must be built for a save that needs no OTHER migration, which is the
   * path that looks like it needs nothing done to it. */
  ['a restored save comes back with no shell metal (the path that needs no other migration)',
   'restoreShell(pz, P);\n    if (pz.m_stm !== undefined) return pz;', 'if (pz.m_stm !== undefined) return pz;'],
  ['the spray reads loop FLOW again instead of the pump (#537: natural circulation sprays)',
   'var loopShare = loopSprayShare(sys);', 'var loopShare = sys.mdot_loop > 100 ? 1 : 0;'],
  ['loop spray keeps full flow with the pump stopped (the retired stand-in, #973)',
   'sprayFrac *= loopShare;', ''],
  ['the change-over steps at the breaker instead of following the rotor (#973)',
   'if (sys.omega === undefined) return', 'if (true) return'],
  ['AUTO opens the charging-pump spray (#973)',
   'var m_aux = drivers.spray_manual === undefined ? 0 : askFrac', 'var m_aux = askFrac'],
  ['the charging spray ignores how much the pump delivers (#973: spray from a stopped pump)',
   'drivers.charging_kgs > 0 && isFinite(drivers.charging_h) ? drivers.charging_kgs : 0', '0.42'],
  ['a stuck loop spray valve draws charging water (#973)',
   'askFrac * (1 - loopShare) * chgKgs', '(pz.sprayStuck ? 1 : askFrac) * (1 - loopShare) * chgKgs'],
  ['the charging water condenses steam and never enters the vessel (#973: its mass vanishes)',
   'addPool(pz, m_aux * dt + dmA, (m_aux * dt * drivers.charging_h + dmA * pz.h_stm) / (m_aux * dt + dmA));',
   'addPool(pz, dmA, pz.h_stm);'],
  ['the reason for no spray is blank (#973)', "      spray_no_flow: noFlow,", "      spray_no_flow: '',"],
  ['the heater FAILURE seat is severed (a failed bank keeps heating) -- #507 wave 6',
   /* RE-ANCHORED at #573: the variable split into energized/delivered, so this anchor moved
    * with it. The mutation is the same one — the failure seat severed. */
   'var Q_ask_kW = (pz.heatersShed || drivers.heaters_failed) ? 0',
   'var Q_ask_kW = pz.heatersShed ? 0'],
  ['heaters stuck on follow the demand again (#576)', '? Q_ask_kW + stuckOn * (HEATERS.prop_kW + HEATERS.backup_kW - Q_ask_kW) : Q_ask_kW;', '? Q_ask_kW : Q_ask_kW;'],
  ['any stuck share is the whole bank (#576)', '? Q_ask_kW + stuckOn * (', '? Q_ask_kW + 1 * ('],
  ['stuck heaters beat the breakers: the level cut and the shed do nothing (#576)', '(stuckOn > 0 && !pz.heatersShed && !drivers.heaters_failed)', '(stuckOn > 0 && !drivers.heaters_failed)'],
  ['a dead element heats when its control sticks (#576)', '(stuckOn > 0 && !pz.heatersShed && !drivers.heaters_failed)', '(stuckOn > 0 && !pz.heatersShed)'],
  ['the demand is reported as the stuck power (#576)', 'heater_ask_kW: Q_ask_kW,', 'heater_ask_kW: Q_energized_kW,'],
  /* ---- HEATER ELEVATION (#573) ---- */
  ['the elevation derate is deleted (the 0-or-full cliff is the physics again)',
   '    var Q_heat_kW = Q_energized_kW * wetted;', '    var Q_heat_kW = Q_energized_kW;'],
  ['the wetted fraction reads the INSTRUMENT instead of the plant (HR1 inverted, HE-3 dead)',
   '      ? clip((level_pct - HEATERS.elev_bot_pct) /',
   '      ? clip((level_ctl - HEATERS.elev_bot_pct) /'],
  ['the band straddles the sourced 17 % cut (protection fires inside its own subject)',
   '    elev_top_pct: 15.0', '    elev_top_pct: 22.0'],
  ['the band loses its floor, so a dry bank still delivers (the deadhead reopens)',
   '    elev_bot_pct: 5.0,', '    elev_bot_pct: -50.0,'],
  ['the wetted fraction is not clipped (an overfull vessel over-delivers)',
   '      ? clip((level_pct - HEATERS.elev_bot_pct) /\n' +
   '             (HEATERS.elev_top_pct - HEATERS.elev_bot_pct), 0, 1)',
   '      ? (level_pct - HEATERS.elev_bot_pct) /\n' +
   '             (HEATERS.elev_top_pct - HEATERS.elev_bot_pct)'],
  ['the ENERGIZED reading is derated too (#538 by a new road: MANUAL walks the demand down)',
   '      heater_energized_kW: Q_energized_kW,', '      heater_energized_kW: Q_heat_kW,'],
  ['the spray stick is severed (a stuck-open valve obeys the demand) -- #507 wave 6',
   '    if (pz.sprayStuck) sprayFrac = 1;',
   ''],
  /* re-anchored #507 wave 4: the shed became a LATCH (armed by SI/LOOP/dead-bus, cleared by
   * the operator's heater command), so the SI term now lives in the ARMING signal — deleting
   * it there means an SI plant never sheds, which must red the shed check */
  /* re-anchored #510 batch 2: the arming signal split into per-signal edges */
  ['the SI heater shed is deleted (the #447 requirement, undone)',
   'var siSig = !!drivers.si_active;',
   'var siSig = false;'],
  ['the LOOP edge rides the SI edge again (#510 H-6 re-armed: LOOP-after-SI never sheds)',
   'if ((siSig && !pz._siPrev) || (loopSig && !pz._loopPrev)) pz.shedLatch = true;',
   'if ((siSig || loopSig) && !(pz._siPrev || pz._loopPrev)) pz.shedLatch = true;'],
  ['backup heaters clear at their own on-point (the sourced -17 hysteresis flattened)',
   'else if (pz.errFiltPsi >= CONTROL.backup_off_psi && !backupOnLevel) pz.backupOn = false;',
   'else if (pz.errFiltPsi >= CONTROL.backup_on_psi && !backupOnLevel) pz.backupOn = false;'],
  ['the safeties reseat at the lift point (the sourced 5 % blowdown deleted)',
   'else if (pz.safetyOpen && P <= RELIEF.safety_open_mpa * RELIEF.safety_reseat_frac) {',
   'else if (pz.safetyOpen && P <= RELIEF.safety_open_mpa) {'],
  ['insurge enthalpy is dropped (the stratified layer arrives SATURATED, not at the hot leg)',
   'var h_in = pz.h_fill;',
   'var h_in = hf;'],
  ['the heaters never reach the energy ledger (a demand with no watts)',
   'if (Q_heat_kW > 0) {',
   'if (false) {'],
  ['the spray band opens at the backup-heater point (a sign confusion on the ladder)',
   'var sprayAuto = clip((pz.errFiltPsi - CONTROL.spray_start_psi) /',
   'var sprayAuto = clip((pz.errFiltPsi - CONTROL.backup_on_psi) /'],
  /* #755 item 13, 2026-09-15 — the ruling itself, injected. Restoring the RAW error is
   * exactly the plant the owner reported, so this mutation IS the defect. */
  ['the spray reads the RAW error again -- #755 item 13 re-armed (the chatter comes back)',
   'var sprayAuto = clip((pz.errFiltPsi - CONTROL.spray_start_psi) /',
   'var sprayAuto = clip((err_psi - CONTROL.spray_start_psi) /'],
  ['water-solid never flags (the regime transition clipped away)',
   'pz.waterSolid = !(pz.m_stm > 0 &&',
   'pz.waterSolid = false && !(pz.m_stm > 0 &&'],
  ['solid is a steam MASS again (#856 re-armed: 11 % of a cold vessel is "solid")',
   'pz.m_stm / RHO(pz.h_stm, P) > STRATIFY.v_stm_solid_frac * V *',
   'pz.m_stm > STRATIFY.m_stm_floor_kg *'],
  ['the vapour a merged pool carries reads as level (#856, the level half)',
   'pz.m_sat * (1 - xPool) / RHO(Math.min(pz.h_sat, hf), P)',
   'pz.m_sat / RHO(pz.h_sat, P)'],
  ['the solid flag has no release band (#856: it flips on the way through)',
   '(pz.waterSolid ? STRATIFY.solid_release : 1));',
   '1);'],
  ['the relief takes pool water while the steam is under half a kilogram (#856)',
   'fromSteam = pz.m_stm > 0 && !pz.waterSolid;',
   'fromSteam = pz.m_stm > STRATIFY.m_stm_floor_kg;'],
  ['the level program is a constant (Tavg never reaches it)',
   'var f = (Tavg_c - LEVEL.tavg_noload_c) / (LEVEL.tavg_full_c - LEVEL.tavg_noload_c);',
   'var f = 1;'],
  ['the 17 % low-level cut is deleted (heaters boil in a steam space)',
   'if (!pz.lowLevelCut && level_ctl <= LEVEL.low_cut_pct) pz.lowLevelCut = true;',
   'if (false) pz.lowLevelCut = true;'],
  ['the level PI acts BACKWARD (a low level throttles charging)',
   'var levErr = program_pct - level_ctl;',
   'var levErr = level_ctl - program_pct;'],
  ['the +5 % anticipatory backup-heater signal is deleted',
   'var backupOnLevel = levErr <= -LEVEL.backup_above_program_pct;',
   'var backupOnLevel = false;'],
  ['the stuck FRACTION is ignored (any stick is a whole valve)',
   '(pz.porvStuck ? stuckFrac * A.auto_m2 / 2 : 0)',
   '(pz.porvStuck ? A.auto_m2 / 2 : 0)'],
  ['the outsurge is priced at the LAST region drawn (#890 re-armed)',
   'surge_heat_kW = (H_out - gone * h_hot) / dt;',
   'surge_heat_kW = gone * ((pz.m_stm > 0 && take > 0 ? pz.h_stm : pz.h_sub) - h_hot) / dt;'],
  ['the outsurge is taken at the density BEFORE the pressure fall (#929 re-armed)',
   'return m < keep - tol ? keep - tol : (m > keep + tol ? keep + tol : m);', 'return m;'],
  ['an insurge fills the room at last step\'s hot-leg density, whatever the hot leg holds (#929 re-armed)',
   'Math.min(slack * pz.rho_in, pz.hot_kg)', 'slack * pz.rho_in'],
  ['...and forgets what the ring is bringing the hot leg', 'dt * (Math.max(0, f.upper_plenum || 0)', '0 * (Math.max(0, f.upper_plenum || 0)'],
  ['an inverted solid vessel never overturns (#888 re-armed: the layer merges in one step)',
   'return pz.waterSolid && pz.m_sat > 0 && pz.h_sub >= pz.h_sat;',
   'return false;'],
  ['the stick lever is dead (a lift never latches)',
   'else if (pz.porvOpen || pz.porvManual) pz.porvStuck = true;',
   'else if (false) pz.porvStuck = true;'],
  ['the stick OPENS the valve on arming (the pre-2026-08-25 build: no latch, no lift needed)',
   'else if (pz.porvOpen || pz.porvManual) pz.porvStuck = true;',
   'else pz.porvStuck = true;'],
  ['the clear does not release the latch',
   'if (!stickArmed) pz.porvStuck = false;',
   'if (false) pz.porvStuck = false;'],
  ['a stuck PORV flows BOTH valves\' capacity (one valve stuck is one valve)',
   '(pz.porvStuck ? stuckFrac * A.auto_m2 / 2 : 0)',
   '(pz.porvStuck ? stuckFrac * A.auto_m2 : 0)'],
  ['the automatic PORVs are Ginna\'s size again (#933)',
   'auto_area_frac: 1 / 3.6,',
   'auto_area_frac: 1,'],
  ['the operator\'s manual open lifts the SMALL valve (#933: last-resort feed and bleed loses the core)',
   '_areas.manual_m2 = _areas.porv_m2 / 2;',
   '_areas.manual_m2 = _areas.auto_m2 / 2;'],
  ['a manual open SHADOWS the stuck valve instead of adding to it (#933)',
   '(pz.porvManual ? A.manual_m2 : 0);',
   '(pz.porvManual ? A.manual_m2 - (pz.porvStuck ? A.auto_m2 / 2 : 0) : 0);'],
  ['the block valve never isolates',
   'var A_porv = !pz.blockOpen ? 0',
   'var A_porv = false ? 0'],
  /* #515 Build 2: the choked law */
  ['the relief flow is PRESSURE-BLIND again (the flux evaluated at the rating pressure)',
   'var G_relief = (A_porv > 0 || pz.safetyOpen) ? criticalFlux(relief_h, P) : 0;',
   'var G_relief = (A_porv > 0 || pz.safetyOpen) ? criticalFlux(relief_h, RELIEF.porv_rated_mpa) : 0;'],
  ['a SOLID vessel relieves at the STEAM flux (the liquid regime, TMI\'s, denied)',
   'else if (pz.m_sat > 0) relief_h = pz.h_sat;',
   'else if (pz.m_sat > 0) relief_h = hg;'],
  ['the choked flux never chokes (the throat search returns the first sample)',
   'if (G > best) best = G; else if (i > 2) break;',
   'if (i === 1) best = G;'],
  ['the tailpipe never heats (the passing indication is dead)',
   'pz.T_tail_c += dt * (W.T_sat(P) - pz.T_tail_c) / RELIEF.tail_tau_heat_s;',
   ''],
  ['the tailpipe cools as fast as it heats (the deceptive half deleted)',
   'pz.T_tail_c += dt * (amb - pz.T_tail_c) / RELIEF.tail_tau_cool_s;',
   'pz.T_tail_c += dt * (amb - pz.T_tail_c) / RELIEF.tail_tau_heat_s;'],
  /* re-anchored #510 batch 2: auxFrac grew the vital-bus gate */
  /* #516 item 10: the program reference goes back to reading the Tavg channel RAW — the
   * shipped defect. The lag STATE is left in place and simply bypassed, so this is a mutation
   * of the CAPABILITY rather than a spelling: with it, 0.63 degC of channel noise becomes
   * 1.8 % of setpoint motion again and the charging controller chases it. */
  ['the level program reads Tavg RAW again (channel noise becomes setpoint motion)',
   'var program_pct = 100 * (drivers.tavg_c !== undefined ? levelProgram(pz.tavgProg_c)',
   'var program_pct = 100 * (drivers.tavg_c !== undefined ? levelProgram(drivers.tavg_c)']
];

/* ---- THE NULL MUTATION (#657) -------------------------------------------------------------
 * This runner has no `grp()` scoping — every replay runs the WHOLE suite quiet — so there is
 * exactly one group: the one short (quiet) ride every real mutation is also replayed on. One
 * no-op edit proves that ride is not, on its own, red. MUT_TOTAL freezes the real count first;
 * a null is a self-test OF the instrument, not a unit of coverage. */
var MUT_TOTAL = MUTATIONS.length;
var NULLS = MUT.nullSelfTest({ groups: ['ALL'], anchor: "'use strict';" });
MUTATIONS = MUTATIONS.concat(NULLS.entries);

console.log('\ninjection self-test (' + MUT_TOTAL + ' mutations + ' + NULLS.entries.length +
  ' null self-tests):');
var blind = 0;
MUT.select(MUTATIONS).forEach(function (m) {
  var mutated = PZSRC.replace(m[1], m[2]);
  if (NULLS.is(m[0])) {
    if (mutated === PZSRC) { NULLS.score(m[0], { anchorMiss: true }); return; }
    var recN = [], crashedN = false;
    try { runSuite(loadAll(mutated), recN, true); } catch (e) { crashedN = true; }
    NULLS.score(m[0], { base: PZSRC, mutated: mutated, rec: recN, crashed: crashedN });
    return;
  }
  if (mutated === PZSRC) {
    console.log('  ANCHOR MISS ' + m[0] + '   <-- mutation did not apply');
    blind++;
    return;
  }
  var rec2 = [];
  try { runSuite(loadAll(mutated), rec2, true); } catch (e) { /* a crash is caught too */ }
  var f2 = rec2.length ? rec2.filter(function (r) { return !r.ok; }).length : 1;
  if (f2 === 0) { console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); blind++; }
  else console.log('  caught    ' + m[0].padEnd(70) + f2 + ' checks red');
});
loadAll();   /* restore the real module for whoever requires after us */

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUT_TOTAL - blind) + '/' + MUT_TOTAL +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
var nullFail = NULLS.report();
console.log('  run_pwr2_pressurizer: ' + pass + ' passed, ' + fail + ' failed  (' +
  rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(fail > 0 || blind > 0 || nullFail > 0 ? 1 : 0);
