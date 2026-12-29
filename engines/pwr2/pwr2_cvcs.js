/* pwr2_cvcs.js — Layer 5: CHARGING, LETDOWN AND BORON. (#479)
 *
 * Reads Layers 0-4. The second Layer 5 system, after the SG secondary.
 *
 * ---------------------------------------------------------------------------------------
 * WHAT THIS LAYER MAKES EXPRESSIBLE.
 *
 * Until now the loop's mass was closed: `stepPlant` took boundary sources but nothing produced
 * them, so **inventory could not be operated**. Charging and letdown are how a PWR operator
 * actually holds level, and boron is how reactivity is trimmed over a cycle. Both are Tier A
 * material and neither existed.
 *
 * Boron DOES something now: the kinetics layer consumes `boron_ppm` every step
 * (pwr2_kinetics rho_bor, 10 pcm/ppm sourced there) — an earlier note here said the coupling
 * was not built, which went stale the day pwr2_kinetics landed. This layer owns the CHEMISTRY:
 * the mass balance, the blender-shaped rate actuator (#507 wave 1), and the lab sample.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCES, AND THE SCALING BASIS IS DECLARED RATHER THAN ASSUMED.
 *
 *   Ginna UFSAR ch.15 (ML20339A101), the ANCHOR PLANT:
 *     "three positive displacement charging pumps can deliver a maximum of 180 gpm
 *      (charging flow is normally maintained at 46 gpm)"
 *     "The volume of reactor coolant is 5123 ft3. This is the volume of the RCS EXCLUDING the
 *      pressurizer and surge line."   <- RCS ONLY; the denominator needs Ginna's own pressurizer
 *      added back in, see #679 below
 *   Ginna Technical Specification Bases Rev 101 (ML20339A221), the pressurizer PIECE that fix needs:
 *     "If the pressurizer water level is > 650 ft3, which is equivalent to 87%"  -> 650/0.87 =
 *      747 ft3 total pressurizer volume
 *   Westinghouse Technology Systems Manual §4.1, CVCS (ML11223A214), a generic 4-loop plant:
 *     "Normally operators establish a letdown flow of 75 gpm."
 *     "A flow balance is maintained on the VCT by the 75 gpm letdown and 12 gpm seal [return]"
 *   ML11223A220:  "Boron concentration in refueling water storage tank, ppm  2,000 - 2,500"
 *   ML11216A094:  "Boric acid worth: 8 pcm/ppm (BOL)"   <- recorded, NOT used here (kinetics)
 *                 "Maximum dilution rate: 120 gpm"
 *
 * **THE SCALING BASIS IS VOLUME, NOT POWER, AND THAT IS A CHOICE.** Every other scaled quantity in
 * this design set is power-scaled (SG inventory, heat-transfer area, pump casing). CVCS is not,
 * because what charging and letdown *do* is move a FRACTION OF INVENTORY PER MINUTE, and boration
 * moves PPM PER MINUTE — both are volume-normalised by definition. Power-scaling them would
 * preserve gpm and distort the only two numbers an operator reads.
 *
 * The two bases genuinely disagree here, and the size of the disagreement is the reason to state
 * the choice instead of burying it:
 *
 *     Ginna     166.22 m3 at ~1520 MWt = 0.1094 m3/MWt   (RCS 145.07 + pressurizer 21.16 m3)
 *     SLS-100    24.29 m3 at   300 MWt = 0.0810 m3/MWt      <- 26 % TIGHTER
 *
 *     charging max, volume-scaled   180 x 0.1462 = 26.3 gpm      <- USED
 *     charging max, power-scaled    180 x 0.1974 = 35.5 gpm      <- reported by the gate
 *
 * A tighter plant is a twitchier plant: the same gpm moves level faster. Volume-scaling keeps the
 * %/min an operator learns; power-scaling would keep the pump nameplate. This plant is for
 * teaching dynamics, so the operator-facing quantity wins. **The gate reports both.**
 *
 * **#679 (2026-09-10, OWNER RULING "679-a"): the denominator used to be Ginna's RCS volume WITHOUT
 * its pressurizer (5123 ft3) against a numerator (`rcsVolume()`) that INCLUDES ours — a basis
 * mismatch that shipped every charging/letdown rating 14.6 % high (30.14 -> 26.29 gpm max).
 * Fixed on the total-inventory basis: Ginna's pressurizer (747 ft3, sourced above) is now IN the
 * denominator too, so both sides are whole-RCS-plus-pressurizer.**
 *
 * ---------------------------------------------------------------------------------------
 * DECLARED OMISSIONS — stated here, not discovered later.
 *
 *   NO VOLUME CONTROL TANK. Charging draws from an infinite source at the selected boron
 *   concentration and letdown discharges to one. The VCT is a real inventory with a real level
 *   and a real gas space, and it is where "letdown isolated" actually bites. Not modelled.
 *   ONLY ITS BORON HOLDUP IS (#807): a dilution mixes through a fixed VCT liquid volume before
 *   it reaches the charging suction — see CVCS.vct_gal_ginna. Its level and gas are not.
 *
 *   SEAL INJECTION IS NOW BUILT — 5 gpm, UNSCALED, by owner ruling 2026-08-15. See its own note
 *   at the constant. It was the open question this list used to record, and the answer is that a
 *   seal belongs to the pump rather than to the plant.
 *
 *   NO LETDOWN HEAT EXCHANGER, no ion exchange, no degasifier. This layer moves mass and boron.
 *
 * UNITS ARE SI INTERNALLY. P MPa · m kg · mdot kg/s · C ppm.  gpm appears only in the sourced
 * constants and their conversion, and the gate reports US customary first.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W = RD && RD.water, GEO = RD && RD.geometry;
  /* #514: hot-path water properties through the table — pwr2_core's idiom. The boron
   * ledger's 11-node mass sum on the DIRECT rho_from_h was 28 % of the whole engine step
   * (~300 us of 1090). ⚠ The sum is GONE at #583, and the reason it was kept has inverted:
   * it stayed because `sys.M_total` was nodes + the pressurizer (extraMass) while the node sum
   * was "the nodes'", so substituting would have grown the dilution volume by the pressurizer.
   * #583 deleted the phantom pressurizer NODE, so the node sum now MISSES the pressurizer
   * entirely and `M_total` is the honest mixing mass. The hot-path cost goes with it. */
  var VT = RD && RD.vtable;
  var RHO = VT ? VT.rho_from_h : (W && W.rho_from_h);
  var TFH = VT ? VT.T_from_h : (W && W.T_from_h);

  var GAL_PER_M3 = 264.172;
  var FT3_TO_M3 = 0.0283168466;

  /* ---- THE SCALE FACTOR, DERIVED ONCE FROM GEOMETRY -------------------------------------
   * Computed from Layer 1 rather than written down, so it moves when the geometry does. That is
   * the same rule the SG's ratedU() follows and the reason §24's provisional geometry does not
   * silently strand a constant here. */
  var GINNA_RCS_M3 = 5123 * FT3_TO_M3;          // [sourced] Ginna UFSAR ch.15, RCS EXCLUDING
                                                 // the pressurizer and surge line (verbatim)
  /* #679: Ginna's pressurizer, on the SAME "> X ft3 = Y%" basis its own Tech Spec Bases states
   * for the vessel's total capacity. [sourced] ML20339A221: "pressurizer water level is > 650
   * ft3, which is equivalent to 87%" -> 650 / 0.87 = 747 ft3 total. */
  var GINNA_PZR_M3 = (650 / 0.87) * FT3_TO_M3;  // [sourced] Ginna Tech Spec Bases, ML20339A221
  /* THE DENOMINATOR, ON THE SAME TOTAL-INVENTORY BASIS AS THE NUMERATOR (#679, OWNER RULING
   * "679-a", 2026-09-10). Ginna's RCS-only 5123 ft3 explicitly excludes its pressurizer; our
   * `rcsVolume()` explicitly includes ours (#583, see below). Dividing one by the other shipped
   * every charging/letdown rating 14.6 % high. Both sides now carry their pressurizer. */
  var GINNA_RCS_TOTAL_M3 = GINNA_RCS_M3 + GINNA_PZR_M3;
  /* THE WHOLE RCS — nodes PLUS the Layer-5 pressurizer vessel (#583). This used to sum
   * `GEO.NODES` alone, which was the whole plant only while the ring carried a PHANTOM
   * pressurizer node; deleting that node without moving this would have cut charging 15 %
   * on a plant that still has a pressurizer. Layer 1 owns the arithmetic now. */
  function rcsVolume() { return GEO.rcsVolume(); }
  function volumeScale() { return rcsVolume() / GINNA_RCS_TOTAL_M3; }

  var CVCS = {
    /* [derived] from the sourced Ginna figures by the declared volume basis */
    charging_max_gpm:    function () { return 180 * volumeScale(); },
    charging_normal_gpm: function () { return  46 * volumeScale(); },
    /* [sourced] concentrations. The boric acid tank is taken at the TOP of the sourced RWST band
     * because a boration source that cannot out-borate the RCS is not a boration source; 2,000 is
     * the bottom of the same band and the gate reports which end is used. */
    boric_acid_ppm: 2500,          // [sourced] ML11223A220, top of the 2,000-2,500 band
    primary_water_ppm: 0,          // [derived] demineralised makeup carries no boron
    /* [recorded, NOT used] the reactivity coupling belongs to the kinetics layer */
    boron_worth_pcm_per_ppm: 8.0,  // [sourced] ML11216A094, BOL
    /* Letdown backpressure — the orifice discharges to the letdown HX / VCT, not to atmosphere.
     * [derived]: WTSM §4.1 puts the low-pressure letdown line downstream of a pressure control
     * valve holding a few hundred psig to keep the coolant subcooled. Taken as 2.07 MPa (300 psi). */
    letdown_backpressure_mpa: 2.07,

    /* ---- SEAL INJECTION — **UNSCALED, BY RULING** ------------------------------------
     * (OWNER RULING, 2026-08-15: chose "5 gpm per pump, unscaled, declared" from four options —
     * volume-scale, power-scale, unscaled, or omit.)
     *
     * SOURCED VERBATIM, Westinghouse Technology Systems Manual §4.1 (ML11223A214):
     *   "Five gpm per RCP are returned to the RCS via the hydraulic chambers of the RCPs, for an
     *    RCS total of 20 gpm. This flow, plus the 55 gpm normal charging, results in a total of
     *    75 gpm returning to the RCS, matching the letdown flow."
     *
     * FIVE GPM PER PUMP IS THE DOCUMENT'S OWN PER-PUMP FIGURE, not a division performed here —
     * 20 gpm is what it makes of four pumps. **This plant has ONE**, so it gets 5 gpm.
     *
     * WHY IT IS NOT SCALED, AND WHAT THAT COSTS. A seal flow is set by the SEAL — its clearance,
     * its differential pressure, its injection requirement — and a seal on a 300 MWt plant's pump
     * is not a fifth the size of one on a 3,400 MWt plant's. Neither the volume basis (which CVCS
     * uses) nor the power basis (which ECCS and RHR use) has any claim on it.
     *
     * **The consequence is real and is the point of declaring it.** 5 gpm into a 6,251 gal RCS is
     * 0.08 %/min, against 20 gpm into a four-loop plant's much larger inventory. Seal injection is
     * therefore PROPORTIONALLY LARGER here than on any plant it was sourced from — about 40 % of
     * normal makeup rather than a quarter of it. That is a declared departure, not an accident:
     * it follows from a one-pump plant keeping a real pump's seal. */
    seal_injection_gpm_per_pump: 5,   // [sourced] WTSM §4.1, verbatim
    rcp_count: 1,                     // [ruled] SLS-100 is a single-loop plant
    /* ---- THE REGENERATIVE HEAT EXCHANGER, AS AN EFFECTIVENESS --------------------------
     * (#510 H-2). Letdown gives its heat to the incoming charging stream before leaving the
     * CVCS boundary — a real, always-in-service device (WTSM §4.1's letdown path runs
     * through it; the old engine's letdown-isolation interlock comment exists because of
     * it). Without it, a closed charging/letdown loop stands a permanent parasitic cooling
     * on the RCS: ~12.5 gpm arriving at 60 degC against a 121 degC Mode 4 plant is ~200 kW,
     * 7.7 degC/hr — which is what made the shutdown preset's Tavg drift, not any modelled
     * loss. Effectiveness on the RECOVERABLE stream, min(charging+seal, letdown): [tune] 0.9
     * — real charging leaves the regen HX ~500 degF against a ~545 degF cold leg, i.e. the
     * cold-injection effect is real but ~10 % of the raw enthalpy gap, and 0.9 reproduces
     * that class figure. LUMPED, DECLARED: the seal stream rides the same recovery although
     * the physical seal-injection line bypasses the regen HX. */
    regen_effectiveness: 0.9,
    /* Lab turnaround for an RCS boron grab sample. [derived]: adopted from the old engine's
     * real-time figure (#419 wave 1 made it real time there); no corpus document states a
     * turnaround, so the number is a class figure, declared. */
    boron_sample_lab_s: 1800,
    /* ---- THE MAKEUP PATH'S HOLDUP (#807 item 1) -------------------------------------------
     * A boron change used to reach the RCS the instant it was commanded: the blend was applied
     * to the charging stream AT the cold leg, so power moved -0.26 % within 4 s of a +10 ppm
     * boration at hot full power (measured, #807). A real makeup does not do that, and the
     * sourced reason is the ROUTING (WTSM §4.1.3.2, ML11223A214):
     *   BORATE: "boric acid is added from a boric acid tank to the charging pump suction via
     *   the boric acid flow control valve (FCV-110A), the blender, and the blender supply valve
     *   to the charging pumps (FCV-110B)"  -> the charging path only.
     *   DILUTE: "water is added from the primary water storage tank to the VCT via the total
     *   flow control valve (FCV-111A), the blender, and the blender supply valve to the VCT
     *   (FCV-111B)"  -> through the VCT, then the charging path.
     *   ALTERNATE DILUTE "reduces the time for the dilution to take effect in the reactor
     *   coolant, because some of the dilution water does not have to drain from the top of the
     *   VCT to the charging pump suction before it is pumped into the RCS."
     *   NUREG/CR-2798 in ACRS memo AWC-114.2000 (ML082911010), St. Lucie 1 LER 335/80-71:
     *   "Because dilution via the VCT is a slow process, the transient had been in progress
     *   for several minutes before there was any indication of dilution."
     * Built as two well-mixed holdups in series, each draining at the charging-pump throughput
     * (charging + seal injection), carrying the makeup's EXCESS boron (ppm·kg relative to the
     * RCS): a dilution fills the VCT, a boration enters the line directly. No flow, no drain —
     * a stopped charging pump freezes the dose in the pipe. The dose is conserved: what the
     * blender meters is what the RCS eventually receives, so the totalizer keeps counting at
     * the blender, as the real batch integrator does, and the RCS keeps moving after it stops.
     *
     * VCT: [sourced] Ginna 1,500 gal (UFSAR ch.15 §15.7.1.2, ML20339A101: "The volume control
     * tank (1,500 gallons)"), volume-scaled like every CVCS rating here. ⚠ The LIQUID fraction
     * is [tune] UNVERIFIED — no corpus document states the VCT's normal level; 0.5 is a
     * mid-band assumption. At the shipped normal lineup (charging 6.7 + seal 5 gpm) this is a
     * ~9 plant-minute mixing time.
     * LINE: [tune] UNVERIFIED — no corpus document states the charging-path volume (suction
     * header, pump, regenerative HX tube side, charging line). Stated in Ginna gallons (80,
     * ~300 ft of 3-inch line plus the regen HX, an estimate) and volume-scaled, which is
     * ~1 plant-minute at the normal lineup. Loop mixing inside the RCS stays lumped by ruling
     * (pwr2_kinetics). */
    vct_gal_ginna: 1500,          // [sourced] ML20339A101 §15.7.1.2
    vct_liquid_frac: 0.5,         // [tune] UNVERIFIED — normal VCT level not in the corpus
    charging_path_gal_ginna: 80   // [tune] UNVERIFIED — charging path volume, estimate
  };
  /* the two holdups' water masses, kg (cold makeup water, 1000 kg/m3 — the gpmToKgs basis) */
  function vctHoldupKg() { return CVCS.vct_gal_ginna * CVCS.vct_liquid_frac * volumeScale() / GAL_PER_M3 * 1000; }
  function linePathKg() { return CVCS.charging_path_gal_ginna * volumeScale() / GAL_PER_M3 * 1000; }
  /* drain a well-mixed holdup exactly over dt (exp, not Euler — stable at any dt/throughput) */
  function drain(E, flow, M, dt) {
    if (!(E !== 0) || !(flow > 0) || !(M > 0)) return { E: E || 0, out: 0 };
    var keep = Math.exp(-flow * dt / M);
    return { E: E * keep, out: E * (1 - keep) };
  }

  /* Seal injection returns to the RCS through the pump's hydraulic chambers. It is NOT operator
   * demand — it runs whenever the charging pumps are lined up — so it is a property of the lineup
   * rather than a control, and `isolated` is the only thing that stops it. */
  function sealInjectionGpm() {
    return CVCS.seal_injection_gpm_per_pump * CVCS.rcp_count;
  }

  /* ---- LETDOWN IS AN ORIFICE, NOT A SETPOINT -------------------------------------------
   * Flow follows the orifice law, mdot ~ sqrt(dP), the same form `Manuals/12` §12.4b adopted for
   * break discharge under 10 CFR 50 App. K I.C.1.b -- "a discharge coefficient applied to the
   * postulated break area", i.e. a break (and an orifice) is an AREA, not a flow.
   *
   * THE CONSEQUENCE IS THE POINT, and it is a Tier A coupling in miniature: letdown WEAKENS as the
   * plant depressurises, so the same orifice lineup that balances charging at 2235 psi over-charges
   * at 1000 psi. An operator who set-and-forgot letdown during a cooldown fills the pressurizer.
   * A constant-flow letdown would teach the opposite.
   *
   * The coefficient is CALIBRATED ONCE so the orifice passes the normal letdown flow at normal
   * operating pressure -- an algebraic consequence of two derived numbers, not a fitted constant. */
  function orificeK(P_nop) {
    var dP = (P_nop === undefined ? 15.41 : P_nop) - CVCS.letdown_backpressure_mpa;
    return normalLetdownKgs() / Math.sqrt(dP);
  }

  function gpmToKgs(gpm, rho) {
    return gpm / GAL_PER_M3 / 60 * (rho === undefined ? 1000 : rho);
  }

  /* THE INVERSE, exported rather than retyped (#624 item 14). The shell has to turn a stepped
   * kg/s back into the board's gpm currency; a literal 3.78541/60 over there is the #557 class
   * — a second copy of a conversion that agrees with a stale one. */
  function kgsToGpm(kgs, rho) {
    return kgs / (rho === undefined ? 1000 : rho) * 60 * GAL_PER_M3;
  }

  /* Normal letdown balances normal charging at steady state. With no seal injection and no VCT
   * modelled (see the omissions above) that balance is exactly one-to-one -- stated rather than
   * derived from a flow diagram this layer does not have. */
  function normalLetdownKgs() {
    /* LETDOWN BALANCES CHARGING **PLUS SEAL INJECTION**, which is the balance the source states:
     * "This flow, plus the 55 gpm normal charging, results in a total of 75 gpm returning to the
     * RCS, matching the letdown flow." Seal injection is an inflow the operator does not command,
     * so letdown has to carry it or inventory climbs on its own. */
    return gpmToKgs(CVCS.charging_normal_gpm() + sealInjectionGpm(), 1000);
  }

  function createCVCS(opts) {
    opts = opts || {};
    var P_nop = opts.P_nop === undefined ? 15.41 : opts.P_nop;
    return {
      /* charging DEMAND as a fraction of maximum, 0..1 -- the operator's control */
      chargingDemand: opts.chargingDemand === undefined ? null : opts.chargingDemand,
      /* letdown orifice lineup: 0 = isolated, 1 = normal. A real plant picks orifices A/B; this
       * layer carries an open AREA fraction, which is the same physics with fewer valves. */
      letdownOpen: opts.letdownOpen === undefined ? 1 : opts.letdownOpen,
      /* what the charging pumps are lined up to: 'borate' | 'dilute' | 'match' */
      makeupSource: opts.makeupSource === undefined ? 'match' : opts.makeupSource,
      boron_ppm: opts.boron_ppm === undefined ? 700 : opts.boron_ppm,
      /* THE RATE ACTUATOR (#507 wave 1): commanded ppm/s, signed; 0 = the makeupSource lineup.
       * Realized as a BLENDER (the sourced shape — Ginna UFSAR ch.15: "A boric acid blend
       * system allows the operator to match the concentration of reactor coolant makeup water
       * to that existing in the coolant … the composition is determined by the preset flow
       * rates"): the step inverts the mass balance for the blend concentration that meters the
       * commanded rate, clamped to [0, boric_acid_ppm]. THE CLAMP IS THE PHYSICAL CEILING —
       * no separate ppm/s constant: the achievable rate is inFlow*(C_in − C)/M, bounded by the
       * tank concentration and the charging lineup, so boration saturates near the tank and a
       * dilution runs FAST at high boron and slow at low — rate ∝ C, the balance's own
       * proportionality (#510 M-9: this line used to say the opposite of the code below it
       * and of the gate that proves it). The gate reports
       * the achieved ceilings at both lineups; the old engine's flat 0.14 ppm/s clamp is the
       * contrast case. */
      boron_rate_cmd: opts.boron_rate_cmd === undefined ? 0 : opts.boron_rate_cmd,
      /* THE MAKEUP PATH'S HOLDUPS (#807): excess boron in transit, ppm·kg relative to the RCS.
       * An old save lands on undefined, read as 0 — an empty path, the pre-#807 plant at rest. */
      _vctExcess: 0,
      _lineExcess: 0,
      /* THE LAB SAMPLE. A plant handed over mid-shift has a standing lab number, so the
       * constructor seeds one (seq 1) — the old engine's preset-boot convention. NO MIXING
       * LAG: this plant's boron is lumped by ruling (pwr2_kinetics), so the sample reports
       * cv.boron_ppm directly where the old engine reports its 30 s boron_reactive lag — a
       * declared behavioural difference. */
      _sample_timer: 0,
      sample_ppm: opts.boron_ppm === undefined ? 700 : Math.round(opts.boron_ppm),
      sample_seq: 1,
      K: opts.K === undefined ? orificeK(P_nop) : opts.K,
      /* THE PROTECTIVE ISOLATE, SEPARATE FROM THE OPERATOR'S LINEUP (#624 items 14/25,
       * owner-ruled 2026-09-04). The 17 % low-pressurizer-level cut used to be written into
       * `letdownOpen` by the caller — a de-energization written into the operator's DEMAND,
       * which the house rule forbids (#200/#329/#332): it destroyed the player's orifice
       * selection and never healed. This flag stops BOTH letdown paths and leaves the
       * selection alone. Its clear is an OPERATOR ACT, not a latch follower:
       *   [sourced] WTSM §4.1.3.1 (ML11223A214): "The letdown orifice isolation valves
       *   automatically close on low pressurizer level." Nothing in the chapter re-opens them.
       * ⚠ [unverified] whether the real 17 % interlock reaches HCV-128 (the RHR cross-connect)
       * or only LCV-459/460 on the normal letdown line. The ruling says the isolate stops
       * both; that is what is built, and this is the declaration. */
      letdownIsolated: !!opts.letdownIsolated,
      isolated: !!opts.isolated
    };
  }

  /* Draw an RCS grab sample; the result posts after the lab turnaround. A sample already in
   * the lab is not re-drawn (the old engine's rule, kept). */
  function requestBoronSample(cv) {
    if (!(cv._sample_timer > 0)) cv._sample_timer = CVCS.boron_sample_lab_s;
  }

  /* stepCVCS(cv, sys, dt) -> {charging_kgs, letdown_kgs, net_kgs, boron_ppm, sources}
   *
   * `sources` is in the shape Layer 3 wants for `drivers.sources`, so the caller hands it straight
   * to stepPlant rather than unpacking it. Charging enters the COLD LEG and letdown leaves from it
   * -- both are cold-leg connections on a real plant, and putting them on the same node keeps this
   * layer from having an opinion about loop topology that Layer 3 already owns. */
  function stepCVCS(cv, sys, dt, drivers) {
    var node = null;
    for (var i = 0; i < sys.nodes.length; i++) if (sys.nodes[i].id === 'cold_leg') node = sys.nodes[i];
    var rho = node ? RHO(node.h, sys.P) : 700;

    /* THE VITAL BUS (#507 wave 4): the charging pump is a vital load — diesel-carried
     * through a LOOP, dead in a station blackout (WTSM 5.7.5). Absent means powered (the
     * acAvailable convention); the demand and lineup stay where the operator put them
     * (#200), so restored power gives the pump back at its standing demand. Seal injection
     * runs off the same pump suction and dies with it. Letdown is an orifice against system
     * pressure, not a motor load — it keeps flowing while its valve is open, DECLARED. */
    var powered = !drivers || drivers.ac_available !== false;
    var demand = cv.chargingDemand === null
      ? CVCS.charging_normal_gpm() / CVCS.charging_max_gpm()
      : Math.max(0, Math.min(1, cv.chargingDemand));
    var charging = (cv.isolated || !powered) ? 0 : gpmToKgs(demand * CVCS.charging_max_gpm(), 1000);
    /* SEAL INJECTION runs with the charging pump and is not commanded: isolation, a dead bus, or the
     * operator stopping the pump (drivers.pump_running === false; absent means running, the
     * ac_available convention) stops it. It came from the same pump suction all along (above);
     * the OFF lamp used to stop the pump in name only while 5 gpm kept entering. */
    var pumpRunning = !drivers || drivers.pump_running !== false;
    var seal = (cv.isolated || !powered || !pumpRunning) ? 0 : gpmToKgs(sealInjectionGpm(), 1000);

    /* THE PROTECTIVE ISOLATE (#624 items 14/25). One flag, both paths — see createCVCS. It is
     * NOT the operator's lineup: `letdownOpen` stays exactly where the player put it. */
    var iso = cv.letdownIsolated === true;

    /* THE ORIFICE. Negative dP means the sink is above the plant -- letdown cannot run backwards
     * through it, so it stops rather than reversing sign under a square root. */
    var dP = sys.P - CVCS.letdown_backpressure_mpa;
    var orifice = (iso || cv.letdownOpen <= 0 || dP <= 0) ? 0 : cv.letdownOpen * cv.K * Math.sqrt(dP);
    /* THE RHR LOW-PRESSURE LETDOWN PATH (#510 H-2, owner-ruled 2026-08-23). With the plant on
     * shutdown cooling the orifice's 300 psi backpressure strands every inflow — which is how
     * the shipped Mode 4 preset went water-solid on its own 5 gpm of seal injection. The real
     * plant letdowns FROM THE RHR SYSTEM in exactly this regime:
     *   [sourced] WTSM ch.19 (ML11223A342): "Coolant removal is accomplished by letdown,
     *   primarily from the residual heat removal system (RHR)" … "Letdown is via the
     *   RHR-to-CVCS cross-connect valve HCV-128."
     *   [sourced] WTSM §4.1.4.5 (ML11223A214): "A connection from the RHR system … allows
     *   purification of the RCS while the plant is in cold shutdown."
     *   [sourced] NUREG-1431 Rev 4 Bases (ML12100A228): "During LTOP MODES, the RHR System is
     *   operated for decay heat removal and low pressure letdown control."
     * ⚠ NOT THE OPERATOR'S ORIFICE LINEUP, AND THAT WAS THE DEFECT (#624 item 14). This used to
     * read "the NORMAL letdown magnitude behind the operator's own letdown fraction" and was
     * GATED AND SCALED by `cv.letdownOpen` — so shutting the orifices shut the path the source
     * says carries cold letdown, and a cold plant went solid on its own seal injection with the
     * board showing a correct shut-orifice lineup. HCV-128 is a DIFFERENT VALVE and the source
     * has it wide open in this regime:
     *   [sourced] WTSM ch.19 (ML11223A342): "While the plant is in this configuration, HCV-128
     *   (the letdown isolation valve from the RHR system) is fully open … Additional letdown
     *   flow from the CVCS is available through letdown orifices 8149A, B, and C. Since the
     *   pressure in the RCS is low at this time, letdown flow via this piping is extremely low."
     * So: the NORMAL letdown magnitude while the RHR suction is open (the driver; absent = shut,
     * so every at-power fixture is untouched — the 585 psig autoclose keeps it false at power),
     * stopped only by the protective isolate. The cross-connect pulls from RHR flow, not through
     * the orifice, hence no sqrt(dP) — RHR pump head drives it. The orifice keeps whichever flow
     * is larger; they are parallel paths to the same VCT, which is the source's own picture
     * ("additional letdown flow … through letdown orifices"). */
    var rhrPath = (!iso && drivers && drivers.rhr_letdown_ok) ? normalLetdownKgs() : 0;
    var letdown = Math.max(orifice, rhrPath);

    /* ---- BORON, AS A MASS BALANCE ON THE WHOLE RCS -----------------------------------
     * d(M*C)/dt = charging*C_in - letdown*C_rcs. Letdown carries the RCS concentration because it
     * is drawn from the RCS; charging carries whatever the pumps are lined up to. A dilution is
     * therefore FAST at high boron and slow at low — dC/dt = inFlow·(C_in − C)/M, magnitude
     * proportional to C as C_in → 0 — which is the real shape and falls out of the balance
     * rather than being imposed (#510 M-9: this sentence shipped INVERTED in six places
     * while the code and its 4x-proportionality gate were right all along). */
    /* Seal injection is drawn from the SAME charging pump suction, so it carries the same
     * concentration as charging -- it is not a separate chemistry path. */
    var inFlow = charging + seal;
    /* SAFETY INJECTION CARRIES RWST BORON (#510 M-1). The RWST concentration was defined,
     * sourced, and read by NOTHING — 5,363 lb injected moved the RCS boron by zero to seven
     * figures, a parity regression against the old engine the curriculum teaches from. The
     * caller hands the injected flow and its concentration here because this ledger is the
     * plant's ONE boron balance (absent means no injection — every layer-local fixture
     * unchanged). */
    var si = drivers && drivers.si_kgs > 0 ? drivers.si_kgs : 0;
    var C_si = drivers && drivers.si_ppm !== undefined ? drivers.si_ppm : 0;
    /* THE BORON MIXING MASS IS THE WHOLE PLANT (#583). This was the NODE sum, and the header
     * above records the deliberate refusal to substitute `sys.M_total` — "the ledger total
     * includes the pressurizer via extraMass; substituting it would quietly grow the boron
     * dilution volume by the pressurizer". THAT REASONING INVERTED when #583 deleted the
     * phantom pressurizer NODE: the node sum no longer contains a pressurizer at all, so it is
     * now the one that is wrong, and `M_total` (nodes + the Layer-5 seat) is the honest mixing
     * mass. Measured at hot full power: 17,182 kg node-only before, 16,337 kg M_total after —
     * boron moves ~5 % faster, not the ~17 % that leaving this line alone would have produced. */
    var M = sys.M_total;
    /* THE ARCADE DRIVE (#950, simplified profile only — pwr2_engine SIMPLE_BORON_SPEED). The makeup
     * path's BORON transport runs `kB` times the charging-pump throughput: the commanded rate, the
     * blender's ceiling and both holdups' drain all scale by kB. Water flows are NOT touched —
     * charging, seal and letdown mass and the RCS inventory are exactly as before; only the boron
     * flux the makeup carries is faster. Speed up the operator, never the plant (coordinator
     * proposal 2026-12-16, RULINGS.md). Absent or 1, every product below is the sourced path.
     * ⚠ DECLARED: THE BORON BALANCE IS OPEN AT kB > 1. The makeup water still flows at inFlow, so its
     * effective concentration is C + kB·(C_in − C): above the 2,500 ppm acid tank on a boration and
     * NEGATIVE on a dilution (e.g. 700 ppm diluting with pure water reads as about −6,300 ppm). No
     * tank or physical stream carries that; boron is metered in and out outside the water ledger. An
     * arcade simplification, simplified profile only. */
    var kB = (drivers && drivers.boron_speed > 1) ? drivers.boron_speed : 1;
    var bFlow = inFlow * kB, rateCmd = cv.boron_rate_cmd * kB;
    var C_in;
    if (cv.boron_rate_cmd !== 0 && inFlow > 0 && M > 0) {
      /* THE BLENDER INVERSION. The balance below reduces to dC/dt = inFlow*(C_in - C)/M
       * (the letdown terms cancel exactly -- letdown removes at RCS concentration), so the
       * blend that meters the commanded rate is C + rate*M/inFlow, clamped to what the tanks
       * can supply. With zero inflow (isolated lineup) the blender has no stream to blend and
       * the command idles -- physically right, not a special case. */
      C_in = Math.max(0, Math.min(CVCS.boric_acid_ppm,
        cv.boron_ppm + rateCmd * M / bFlow));
    } else {
      C_in = cv.makeupSource === 'borate' ? CVCS.boric_acid_ppm
           : cv.makeupSource === 'dilute' ? CVCS.primary_water_ppm
           : cv.boron_ppm;                            /* 'match' -- inventory only, no shift */
    }
    /* THE DELIVERED RATE, PUBLISHED (#654, owner-ruled 2026-09-07 "as recommended"). The
     * balance reduces to dC/dt = inFlow*(C_in - C)/M for the makeup path, and when the clamp
     * above binds that is LESS than the commanded rate: at hot zero power the charging lineup
     * is ~13 gpm, pure water cannot dilute 719 ppm faster than -0.036 ppm/s, and the kernel's
     * batch totalizer was counting the commanded -0.050 — so a 119 ppm dose landed 81 ppm
     * later and the post-dose lab sample then re-anchored the target to the shortfall
     * (measured: 719 -> 638 against 600 asked; 918 -> 788 against 719). The totalizer now
     * counts this number, the makeup path's own contribution — NOT the whole dC/dt, so an
     * ECCS boration during a dose is still not fought (the design's declared side effect).
     * Zero when no rate is commanded: the 'match' lineup shifts nothing by construction. */
    cv.boron_rate_delivered = (cv.boron_rate_cmd !== 0 && M > 0) ? bFlow * (C_in - cv.boron_ppm) / M : 0;
    /* THE MAKEUP PATH (#807, see the constants). The blender's excess boron flux — exactly what
     * this line used to hand the RCS in the same step — enters the VCT (dilution) or the
     * charging line (boration); the VCT drains into the line, the line into the cold leg, both
     * at the charging-pump throughput. Charging then arrives at the RCS concentration PLUS
     * what the line delivers. */
    var qMakeup = (M > 0 && inFlow > 0) ? bFlow * (C_in - cv.boron_ppm) : 0;
    var Ev = (cv._vctExcess || 0) + (qMakeup < 0 ? qMakeup * dt : 0);
    var El = (cv._lineExcess || 0) + (qMakeup > 0 ? qMakeup * dt : 0);
    var dv = drain(Ev, bFlow, vctHoldupKg(), dt);
    El += dv.out;
    var dl = drain(El, bFlow, linePathKg(), dt);
    cv._vctExcess = dv.E; cv._lineExcess = dl.E;
    var fluxIn = dt > 0 ? dl.out / dt : 0;           /* ppm·kg/s reaching the cold leg */
    /* published for gates and diagnosis: the ppm still in the pipe, and what reached the RCS */
    cv.boron_in_transit_ppm = M > 0 ? (cv._vctExcess + cv._lineExcess) / M : 0;
    cv.boron_rate_arriving = M > 0 ? fluxIn / M : 0;
    if (M > 0) {
      var dC = (inFlow * cv.boron_ppm + fluxIn + si * C_si - letdown * cv.boron_ppm) / M;
      /* the inventory change itself re-concentrates what is left */
      var dM = inFlow + si - letdown;
      cv.boron_ppm = cv.boron_ppm + dt * (dC - cv.boron_ppm * dM / M);
      if (cv.boron_ppm < 0) cv.boron_ppm = 0;
    }

    /* the lab clock runs on plant time */
    if (cv._sample_timer > 0) {
      cv._sample_timer -= dt;
      if (cv._sample_timer <= 0) {
        cv._sample_timer = 0;
        cv.sample_ppm = Math.round(cv.boron_ppm);
        cv.sample_seq = (cv.sample_seq || 0) + 1;
      }
    }

    var h_charge = W.h_l(Math.min(60, TFH(node ? node.h : 1250, sys.P)), sys.P);
    /* THE REGEN HX (#510 H-2, see the constant): the returning stream recovers heat from the
     * letdown it crosses. Recovery scales with min(inflow, letdown) -- no letdown, no recovery,
     * and charging then genuinely arrives cold (isolated-letdown lineups keep the old shape). */
    var h_node = node ? node.h : 1250;
    var h_in = h_charge;
    if (inFlow > 0 && letdown > 0 && h_node > h_charge) {
      h_in = h_charge + CVCS.regen_effectiveness
                        * (Math.min(inFlow, letdown) / inFlow) * (h_node - h_charge);
    }
    /* THE TWO STREAMS PAST THE EXCHANGER, for the drawing only (owner, 2026-12-28: the water that "mysteriously heats up at
     * the pump"). What charging gains letdown gives up. The loop still loses letdown at h_node and takes charging at h_in,
     * so nothing here enters the physics. */
    var h_letOut = letdown > 0 ? h_node - (h_in - h_charge) * inFlow / letdown : h_node;

    return {
      charging_kgs: charging,
      seal_kgs: seal,
      letdown_kgs: letdown,
      /* observable, so a consumer never has to infer the isolate from a zero flow (a shut
       * orifice lineup at low pressure produces the same zero) */
      letdown_isolated: iso,
      net_kgs: charging + seal - letdown,
      charging_temp_c: TFH(h_in, sys.P), letdown_cooled_temp_c: TFH(h_letOut, sys.P),
      boron_ppm: cv.boron_ppm,
      rho_coldleg: rho,
      /* Layer 3's boundary-source shape. Letdown leaves at the node's OWN enthalpy (it is RCS
       * water); charging arrives at the regen-HX outlet -- still below the cold leg, so the
       * cold-injection effect survives at its real ~10 % scale rather than the raw gap. */
      sources: [
        { node: 'cold_leg', mdot: charging + seal,  h: h_in },
        { node: 'cold_leg', mdot: -letdown,  h: h_node }
      ]
    };
  }

  /* REPORTED, never asserted against a remembered band: how fast max charging with letdown
   * isolated moves inventory, as a fraction of RCS mass per minute. */
  function maxFillRateFracPerMin(sys) {
    /* the whole plant's mass, same basis as the boron ledger above (#583) */
    return gpmToKgs(CVCS.charging_max_gpm(), 1000) * 60 / sys.M_total;
  }

  /* ---- COLD WATER INJECTION (owner request, 2026-12-09) -------------------------------------
   * An instructor-set stream at the CHARGING connection: temperature, boron, flow. Two pieces,
   * both here because this module owns the charging connection and the plant's one boron ledger.
   *
   * coldWaterStream(cwi, P) -> { kgs, h, ppm }
   *   FLOW IS VOLUMETRIC AT THE SUCTION. The charging pumps are positive displacement ("three
   *   positive displacement charging pumps can deliver a maximum of 180 gpm", Ginna UFSAR
   *   §15.5, ML20339A101), so the set gpm is a volume per minute at the TANK's density
   *   (atmospheric, at the set temperature) whatever the RCS pressure. DECLARED: the relief-valve
   *   bypass the same paragraph describes at full pressure is not modelled; the ceiling is the
   *   volume-scaled 180 gpm, CVCS.charging_max_gpm().
   *   ENTHALPY IS COMPRESSED LIQUID at the set temperature and the RCS pressure — the water
   *   arrives cold. DECLARED: no regenerative heat exchanger on this stream (the normal charging
   *   stream crosses one); a stream that bypasses it is the conservative, colder case.
   *
   * mixBoronStream(cv, M, kgs, ppm, dt)
   *   The stream's term of stepCVCS's balance, applied after it: d(MC)/dt = kgs*ppm with
   *   dM/dt = kgs, i.e. dC/dt = kgs*(ppm - C)/M. The balance is LINEAR in its streams, so this
   *   is the same term the in-loop form would add (sequencing differs at O(dt^2)). */
  var P_ATM_MPA = 0.101325;
  function coldWaterStream(cwi, P_mpa) {
    if (!cwi || !(cwi.flow_gpm > 0)) return { kgs: 0, h: 0, ppm: 0 };
    var T = (cwi.temp_f - 32) * 5 / 9;
    return { kgs: gpmToKgs(cwi.flow_gpm, W.rho_l(T, P_ATM_MPA)),
             h: W.h_l(T, P_mpa), ppm: cwi.boron_ppm };
  }
  function mixBoronStream(cv, M, kgs, ppm, dt) {
    if (!(kgs > 0) || !(M > 0) || !(dt > 0)) return;
    cv.boron_ppm = cv.boron_ppm + dt * kgs * (ppm - cv.boron_ppm) / M;
    if (cv.boron_ppm < 0) cv.boron_ppm = 0;
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.cvcs = {
    coldWaterStream: coldWaterStream, mixBoronStream: mixBoronStream,
    CVCS: CVCS, createCVCS: createCVCS, stepCVCS: stepCVCS,
    requestBoronSample: requestBoronSample,
    sealInjectionGpm: sealInjectionGpm,
    volumeScale: volumeScale, rcsVolume: rcsVolume, orificeK: orificeK,
    normalLetdownKgs: normalLetdownKgs, gpmToKgs: gpmToKgs, kgsToGpm: kgsToGpm,
    maxFillRateFracPerMin: maxFillRateFracPerMin,
    GINNA_RCS_M3: GINNA_RCS_M3, GINNA_PZR_M3: GINNA_PZR_M3,
    GINNA_RCS_TOTAL_M3: GINNA_RCS_TOTAL_M3
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
