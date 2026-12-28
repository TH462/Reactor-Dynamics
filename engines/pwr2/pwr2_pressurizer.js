/* pwr2_pressurizer.js — Layer 5: the pressurizer. A TWO-REGION (non-equilibrium) vessel — a
 * steam region that is COMPRESSED by an insurge and a stratified liquid below it — plugged into
 * the ONE seat Layer 2 has carried for it since 2026-08-15 (`extraMass`, D1 §25.3).
 *
 * BUILT UNDER AN OWNER RULING (2026-08-18: "Option 1", selecting "build PWR2's own pressurizer
 * now, staged — pressure control first, level machinery second — taking #472's measured findings
 * as design evidence, not its code" from three options put to him). That ruling SUPERSEDES the
 * wait-for-#472 posture D1 §25.3 and D3 §4 recorded — those sections said "must not race #472";
 * the owner was shown exactly that trade and chose to build here. #472's findings that shaped
 * this file: the level constants are ONE object (its four-authority dP was the failure), spray
 * needs RCP flow, heaters shed on SI (#447, NUREG-0737 II.E.3.1 (7)).
 *
 * THE TWO-REGION VESSEL (2026-08-25, #515 — the stage-2 "two-h stratified states" §46 sequenced
 * last, reopened by OWNER RULING 2026-08-25: "A. Then choked porv then void term."). Three
 * regions, each single-phase at every step boundary:
 *
 *     m_stm, h_stm   the STEAM region — compressed by an insurge along dh = v·dP (Layer 2's own
 *                    convention), so it SUPERHEATS on a fast insurge and pressure rises steeply;
 *     m_sat, h_sat   the TOP liquid layer — the interface pool, saturated (or slightly subcooled
 *                    after a compression, re-saturating over tau_int);
 *     m_sub, h_sub   the BOTTOM liquid layer — where insurge water STRATIFIES (real insurge water
 *                    does not mix into the pool; §43.2's formulation 2 measured what happens when
 *                    it is allowed to).
 *
 * The projection into the pressure solve is m(P) at FROZEN intensive states: every region is
 * compressed by the same dh = v·dP law the loop nodes use inside F(P), the regions' volumes at
 * that P are summed, and the SLACK — the vessel volume the regions no longer fill — is liquid
 * that enters at the hot leg's enthalpy (insurge) or the bottom layer's own (outsurge). Regime
 * transitions fall out of the same function with no clips: no steam mass → WATER-SOLID, the
 * compliance is the liquid layers' bulk modulus; no liquid mass → EMPTIED, a steam volume whose
 * surge is steam out / liquid in.
 *
 * WHY (D5 §84, measured against Ginna UFSAR ch15 §15.2.2 / Table 15.2-1): a complete loss of
 * load from full power without the anticipatory trip reaches the 2425 psia high-pressure trip in
 * 5.4 s from 2190 psia (Case 2, no pressure control) — +235 psi in 5.4 s. The single-region
 * saturated-equilibrium vessel this file was until 2026-08-25 answered the same +8-point insurge
 * with +10 psi (P-only harness: +0.6 psi for +9.7 points), because a 600 degF insurge mixed into
 * 653 degF saturated contents CONDENSED the steam it should have COMPRESSED. WTSM 3.2
 * (ML11223A213:495): "This insurge compresses the steam ..."; (:480) the steam responds "in a
 * manner similar to an ideal gas (pressure is proportional to density)".
 *
 * ⚠ FOUR FORMULATIONS WERE BUILT AND MEASURED BEFORE THIS ONE, and the failure modes generalise:
 *   1. Two-space split derived from the SPACES' OWN ρ(h,P): under sustained spray the steam
 *      space's h fell into the dome, its density rose ~5x, and the derived V_liq collapsed —
 *      a DENSE steam space read as VANISHED liquid; level crashed 61.5 → 0 % during an insurge
 *      and the plant rode its own spray to the 18 MPa ceiling. A level must be monotone in
 *      mass. (Here: every region is single-phase when the level is computed — flash and
 *      rain-out at the solved P, step 1a — so the level is V_liq from liquid densities only.)
 *   2. §25.2 split + independent fully-MIXED h_liq/h_steam: settled −0.5 psi, but a ±10 %
 *      duty step INVERTED the pressure response — a 35 degC-subcooled insurge mixed into
 *      2.7 m3 of liquid state densified it ~36 kg/m3 and pulled the plant to 1711 psia
 *      (−524 psi err). A fully-mixed liquid space hands the bubble's job to compressed-liquid
 *      density; real insurge water stratifies and the interface stays saturated. (Here: the
 *      insurge goes to the BOTTOM layer and never touches the pool's state.)
 *   3. State (m, TOTAL H) projected at FROZEN H: the compliance came out INVERTED (∂m/∂P < 0
 *      — at fixed total energy, higher P supports less saturated liquid) and the solve ran
 *      to the floor in one step. Freezing an EXTENSIVE energy drops the compression work;
 *      the frozen variable must be INTENSIVE, which is what every region's h is here.
 *   4. ONE HEM VOLUME AT ONE h̄ (2026-08-18 → 2026-08-25): monotone, regime-continuous, held the
 *      design point — and could not spike. The insurge's enthalpy diluted h̄, the mixture's
 *      quality fell, the vessel absorbed 200 kg at ~constant pressure. Retired for D5 §84's
 *      measured reason, its compliance numbers kept as the reference (226 kg/MPa bubbled,
 *      9.2 solid).
 *
 * ⚠ SETPOINTS ARE CARRIED AS DELTAS ABOUT THE OPERATOR SETPOINT, and that is what the source
 * actually says: WTSM Figure 10.2-3 (ML11223A287, read from the PAGE IMAGE — the text layer
 * does not carry the figure) writes every control actuation as "(N psig above/below setpoint)".
 * The real plant's setpoint is 2235 psig; SLS-100's design point is 2235 psia (15.41 MPa) by
 * plant identity, and the ADOPTED content is the delta ladder about whatever the setpoint is:
 *
 *     +100  PORV opens                     −15  proportional heaters FULL ON
 *      +75  spray fully open (hi alarm)    −17  backup heaters OFF   (hysteresis)
 *      +25  spray starts to open           −25  backup heaters ON    (lo alarm)
 *      +15  proportional heaters OFF
 *
 * The controller is PROPORTIONAL ONLY, deliberately: the figure's own note says the ladder
 * "reflects only proportional output of master controller" and that integral/derivative action
 * shifts actuations. The measured cost: the plant parks within the ±15 psi proportional band
 * rather than exactly on setpoint — inside the real plant's ±25 psi alarm band.
 *
 * DIRECTION OF ERROR, declared per file convention:
 *   - Spray CONDENSES STEAM into the pool (mass steam → liquid inside the vessel) and its own
 *     water's mass stays in the loop. Optimistic on level during spray (real level rises
 *     slightly more); neutral on pressure.
 *   - The interface condensation / de-superheat rate is ONE time constant (tau_int, [open]),
 *     calibrated to Ginna Table 15.2-1's trip time and declared as this vessel's one fitted
 *     constant. The shell's metal (#587) stands in WALL.bands slices, each on the water or steam
 *     beside it; steam condenses on it (the WALL block). Spray falling on it is not modelled.
 *   - Relief discharge is REPORTED (`relief_kgs` at the steam region's own h — superheated when
 *     it is; liquid from the pool when solid) and must be wired by the caller as a negative
 *     source, the same one-step-lag convention as the break.
 *   - ⚠ RESOLVED AT #583 (2026-08-28), and the line it replaces is kept because the shape of the
 *     mistake is the lesson: "The loop's own 3.545 m3 'pressurizer' node (pwr2_geometry) is a
 *     stagnant liquid volume the mass ledger carries alongside this 4.176 m3 seat — a declared
 *     double-count with the surge line, worth ~5 kg/MPa of the fast-insurge compliance (D5 §85)."
 *     DECLARING a double count is not the same as being allowed to keep one: it put 2,539 kg of
 *     RIGID water in the plant, 17.6 % over the ledger's own total, and every inventory fraction
 *     was normalised against it. The node is gone; this vessel is the only pressurizer, and
 *     `run_pwr2_pressurizer` now asserts `GEO.LEDGER.pressurizer.m3 === GEOM.V_pzr_m3`.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W  = RD && RD.water;
  /* #514: the extraMass seat sits INSIDE Layer 2's pressure solve — ~11 evaluations a step —
   * so it goes through the table (pwr2_core's idiom). The table covers the superheated wing
   * (x > 1) the steam region compresses into; nothing here inverts h → T. */
  var VT = RD && RD.vtable;
  var RHO = VT ? VT.rho_from_h : (W && W.rho_from_h);
  /* #587 — the shell's metal talks to a TEMPERATURE, and it is evaluated ONCE a step, outside
   * the pressure solve, so it takes the table for the same reason everything else here does. */
  var TFH = VT ? VT.T_from_h : (W && W.T_from_h);
  if (!W) throw new Error('pwr2_pressurizer: load pwr2_water.js first');

  var PSI = 145.037738;                  /* psi per MPa */
  var LB_HR = 1 / 7936.64;               /* kg/s per lb/hr */

  /* ---- SOURCED / DERIVED CONSTANTS --------------------------------------------------------- */
  var GEOM = {
    kind: '[derived from sourced anchors]',
    /* Ginna TS Bases (ML20339A221) B 3.4.9: "pressurizer water level is > 650 cubic feet, which
     * is equivalent to 87%" -> total = 650/0.87 = 747.1 ft3 at 1520 MWt = 0.4915 ft3/MWt.
     * Scaled per-MWt to 300 MWt: 147.5 ft3 = 4.176 m3. Cross-checks: D2 §25.2's worked example
     * used 4.13 m3 (1.1 % off); the 4-loop WTSM plant implies 0.526 ft3/MWt (7 %).
     * THE SCALING METHOD IS THE CLAIM — per-MWt from the anchor plant, declared, not recalled. */
    V_pzr_m3: 4.176,
    hi_level_trip_frac: 0.87,            /* Ginna TS Bases: the 650 ft3 / high-level-trip point */
    /* ---- THE SHELL'S METAL (#587) --------------------------------------------------------
     * COMPUTED from this vessel's own volume by the rule beside it, never typed — the
     * discipline `pwr2_geometry` uses for every ring node's wall, and the reason a derivation
     * cannot drift away from its value. ASME thin-wall `t = P·r/(S − 0.6P)` at the code-safety
     * design pressure, on the SAME L/D = 5 shape the heater-elevation block above already
     * assumes for this vessel (Westinghouse pressurizers are tall), through Layer 1's own
     * `ASME` inputs and `WALL_MAT.cs` table so there is one rule and one material list.
     *
     *   V 4.176 m3, L/D 5  ->  D 1.021 m, L 5.104 m, t 50.3 mm (1.98 in)
     *   M 7,430 kg (16,381 lbm)   C 3,715 kJ/K   A 18.00 m2
     *
     * ⚠ WHY IT IS WORTH HAVING. 3,715 kJ/K is **28 % of the vessel's own liquid heat capacity**
     * (13,119 kJ/K at the design point) and **9x the steam space's** (~400 kJ/K) — and the
     * steam space is where the insurge superheat and the heater-driven pressure rate both live.
     * The module header declared "no wall metal" from #515 until now; #574 gave the ring's
     * PHANTOM pressurizer node a wall on the same rule, and #583 deleted it with the node.
     *
     * `lumps: 2` by the same conduction-time rule Layer 1 states: this shell is 50.3 mm and its
     * diffusion time `t²/α` is **248 s** against the reactor vessel's 684 s at 3 lumps. A
     * scram reaches its inner lump; a cooldown reaches all of it. */
    wall_LD: 5,
    wall_lumps: 2,                     /* through the thickness; WALL.bands gives the height */
    level_program_full: 0.615,           /* WTSM 10.3 (ML11223A290): "high level setpoint of 61.5%" */
    level_program_noload: 0.25,          /* WTSM 10.3: "low level setpoint of 25%" */
    /* ⚠ #647 EVIDENCE PASS, 2026-09-11: THESE TWO ENDPOINTS ARE A DIFFERENT PLANT'S FROM THE
     * no-load Tavg ANCHOR THEY RIDE. 25 % / 61.5 % is WTSM 10.3's own Westinghouse Four-Loop
     * generic plant (557 -> 584.7 degF span, HRTD 10.3, ML11223A290 p.10.3-4). Ginna's own
     * UFSAR ch15 program (ML20339A101, Table 15.0-3 note f) is 20 % / 60 % over ITS OWN
     * 547 -> 576.0 degF span -- verbatim: "varied linearly from 20% of span at the no-load
     * TAVG of 547F to ... 60% of span at the maximum full power TAVG of 576F." Neither pair
     * reproduces a source's own points-per-degF coefficient against THIS plant's span, because
     * this plant's full-power anchor (tavg_full_c below, 304.5 degC / 580.1 degF) is neither
     * plant's number -- it is this plant's own rated heat-balance design point (#479), and
     * moving it to match either source is a new heat-balance derivation, not an anchor swap.
     * RULED 2026-09-06 ("A"): keep 580.1 degF, keep the WTSM 25/61.5 endpoints, re-derive the
     * DEPENDENTS (tt_full_c below, this file's level slope) from this plant's own span instead
     * of a typed foreign number. Confirmed, not reopened, by the #647 evidence pass. */
    /* ⚠ #680: THE ENDPOINTS ARE SOURCED, THE MECHANISM ONLY PARTLY IS. WTSM 10.3 derives 61.5 %
     * from coolant thermal expansion alone between the no-load and full-power Tavg. That
     * derivation does not carry over to this plant: reaching 61.5 % here from a settled 25 %
     * Mode 3 needs 262.7 kg (579 lbm) of net RCS charging — expansion alone supplies only
     * 491.1 of the 753.8 kg (1,082 of 1,662 lbm) the pressurizer must gain. Cause: this plant's
     * loop-to-pressurizer volume ratio is 4.82 against the anchor plant's 6.86 (Ginna TS Bases
     * ML20339A221), so the pressurizer sits about 42 % larger relative to its loop and the same
     * expansion fills proportionally less of it. MEASURED (ruled A, "accept and document"):
     * a full Mode 5-to-Mode 1 ride reaches the program unaided, charging demand never exceeding
     * 0.44 of maximum (13.4 of 30.1 gpm) — the plant is correct, only the derivation's mechanism
     * does not fully apply here. See `Manuals/12_SIM_PHYSICS.md` §6.3 and issue #680. */
  };

  var HEATERS = {
    kind: '[derived from sourced anchors]',
    /* WTSM 3.2 (ML11223A213): "78 heaters installed for a total capacity of 1794 kW ...
     * proportional heater group ... 414 kW and the backup heater group ... 1380 kW" at the
     * 3411 MWt reference plant -> 0.526 kW/MWt -> 157.8 kW at 300 MWt, split in the source's
     * own 414:1380 ratio. Floor check: Ginna TS Bases requires >= 100 kW at 1520 MWt for
     * natural circulation (0.0658 kW/MWt -> 19.7 kW here); the scaled bank clears it 8x. */
    prop_kW: 36.4,
    backup_kW: 121.4,
    /* Ginna TS Bases B 3.4.9 + NUREG-0737 II.E.3.1 (7) (#447): heaters shed on SI or loss of
     * offsite power, and shed when uncovered (D2 §25.3's emptied regime). */
    shed_on_si: true,

    /* ---- THE ELEVATION BAND (#573, the 2026-08-12 ruling) --------------------------------
     * The bank occupies a BAND of the vessel, and delivered power falls with the WETTED
     * FRACTION of that band as TRUE level passes through it. That is the physics; the sourced
     * 17 %/20 % bistable below survives ON TOP of it as protection *(OWNER RULING, 2026-08-12,
     * answer 3 of five given as "1: B  2: A  3: A  4: A and then B after the pzr  5: yes,
     * behind, rename" — rendered on #472 as "A: physical heater elevation with progressive
     * authority loss"; narrowed the same day, "1: accept as drafted  2: keep both  3: out of
     * scope, but measured", which settles that what the cliff loses is its role as the PHYSICS,
     * not the interlock's existence)*.
     *
     * THE SOURCED HALF is the elevation itself — WTSM 3.2 (ML11223A213): "replaceable,
     * direct-immersion, tubular-sheath type heaters ... located in the LOWER PORTION of the
     * pressurizer vessel". That is why WTSM 10.3 puts a cutoff at 17 % at all: below it the
     * bank is uncovered and operating in steam damages it.
     *
     * THE TWO PERCENTAGES ARE NOT SOURCED and say so. `find_source.js` finds no pressurizer
     * height, diameter, shell thickness or heater-bundle length in any lane's corpus. They are
     * DERIVED from this plant's own vessel, on the same L/D = 5 shape assumption the vessel-mass
     * derivation uses (Westinghouse pressurizers are tall):
     *
     *   V = 4.176 m3 (GEOM above) at L/D = 5  ->  D = (4V/5pi)^(1/3) = 1.021 m, L = 5.104 m
     *   cross-section 0.8183 m2  ->  10 points of VOLUME = 0.510 m of bundle,
     *   sitting from 0.255 m to 0.766 m above the bottom head
     *
     * — roughly the physical depth of an immersion-heater bundle. The retired engine reached
     * the same two percentages on a vessel 2.8 % larger (4.292 m3); they are adopted here BY
     * DERIVATION, not by copying, which is why the arithmetic is written out.
     *
     * ⚠ THE BAND SITS ENTIRELY BELOW THE 17 % CUT, and that ordering is the whole point of the
     * cut: S1 exists to de-energize the bank BEFORE it uncovers, not after. A band straddling
     * 17 % would make the protection fire in the middle of its own subject. The gate asserts
     * `elev_top_pct < LEVEL.low_cut_pct` directly rather than trusting the two literals.
     *
     * ⚠ THESE TWO KEYS ARE THE SINGLE SOURCE FOR THE BOARD (#473). The shell publishes them
     * through `getControlState().heater_elev_pct` and `comp_pressurizer.js` draws the bank
     * between them — move one and the drawn elevation moves with it. There is deliberately no
     * second number to drift, which is the #557 shape.
     *
     * ⚠ AND THE CONSEQUENCE ONLY BITES WHEN THE LEVEL CHANNEL LIES. The band is below the cut,
     * so on a healthy plant the bistable de-energizes the bank before the derate can do
     * anything. The case it exists for is behaviour-catalog HE-3: a stuck transmitter fools the
     * latch exactly as it fools the operator, and the wetted fraction is then the only thing
     * bounding #334's 2207-psi steam-heating deadhead. [declared estimate] */
    elev_bot_pct: 5.0,
    elev_top_pct: 15.0
  };

  var SPRAY = {
    kind: '[derived from sourced anchors]',
    /* WTSM 3.2: "maximum spray flow rate (840 gpm)" at 3411 MWt -> 0.246 gpm/MWt -> 73.9 gpm
     * at 300 MWt = 4.66e-3 m3/s of cold-leg water at the design cold-leg density (740 kg/m3)
     * -> 3.45 kg/s. The +25/+75 psi linear band is corroborated independently by Ginna ch15
     * (ML20339A101) Model 1: "actuated when ... exceeded the initial value by 25 psi ...
     * full-open ... by 75 psi. A linear increase ... between these points."
     * Spray needs a running RCP: the driving head is the loop dP the pump makes (WTSM 3.2,
     * and #472's measured lesson). */
    max_kgs: 3.45,
    /* WITH THE COOLANT PUMP STOPPED THE WATER COMES FROM THE CHARGING PUMPS (#973) *(OWNER RULING,
     * 2026-12-23: "Go with your suggestion.")*. ONE control, two water sources. It replaces the
     * 2026-08-28 stand-in, which gave full loop spray through a blackout.
     *   [sourced] WTSM 4.1 (ML11223A214), Pressurizer Auxiliary Spray: "The charging header can
     *   supply spray to the pressurizer when the reactor coolant pumps are not running. [...] The
     *   auxiliary spray line is routed from the outlet of the regenerative heat exchanger to the
     *   pressurizer spray line downstream of the normal pressurizer spray valves. Auxiliary spray
     *   flow is remotely controlled with an air-operated valve (CV-8145)."
     * HOW MUCH: the control's percentage OF WHAT THE CHARGING PUMP IS DELIVERING (drivers.charging_kgs,
     *   no seal injection). Diverted, never added: the engine takes the same water off the cold leg.
     * HOW COLD: the charging stream's own enthalpy past the regenerative heat exchanger
     *   (drivers.charging_h). Warm with letdown in service, about 140 degF with it isolated. The vessel's
     *   design allows few cold shots: WTSM 3.2 (ML11223A213) lists "Auxiliary spray >320 degF
     *   differential", 400 cycles. No alarm or limit is modelled.
     * AUTO DOES NOT USE IT. The controller moves the loop spray valves only: WTSM 10.2 (ML11223A287),
     *   "place them in the automatic mode of control and allow the master pressure controller to
     *   modulate their positions"; CV-8145 is a separate, remotely operated valve. A spray valve
     *   stuck open (spray_stick) is a loop valve too: stopping the pump ends its flow.
     * WHO HAS THE HEAD: loopSprayShare. DECLARED: the change-over a crew makes by hand happens by
     *   itself as the pump slows, share for share, so there is no step. */
    /* CONTINUOUS BYPASS SPRAY (#767). WTSM 3.2 (ML11223A213, p. 3.2-9): "In parallel with each
     * spray valve is a manual throttle valve which permits a small continuous flow to bypass the
     * spray valves. This small flow (one gpm) is provided to reduce the thermal stresses and/or
     * thermal shock". [derived] 1 gpm against the same source's 840 gpm maximum, kept as that
     * ratio of max_kgs: 0.0041 kg/s here (0.088 gpm; never quote it as a real-plant figure). It
     * needs the reactor coolant pumps' head and is not the operator's lever. About 1.5 kW. */
    bypass_frac: 1 / 840
  };

  /* HEAT LOST THROUGH THE INSULATION (#855) *(OWNER RULING, 2026-12-23: "Build the heat loss from
   * the pressurizer.")*. It leaves the OUTER STEEL, slice by slice, toward the containment air:
   * stepShell. Steam above the water condenses on the cooler steel and the water cools beside it.
   *   [sourced mechanism] WTSM 3.2 (ML11223A213, p. 3.2-7): "During steady-state operations a
   *   small number of heaters are energized to make up for ambient heat losses."
   *   [measured at a plant] TMI-1 hot functional test TP 664/2, 1981 (ML20067D243, GPU to NRC
   *   1982-12-07): all heaters off for two hours at 2163.75 psig, 533 degF, four pumps running.
   *   "The average rate of depressurization was found to be approximately 110 PSI / hour", and
   *   126 kW then held pressure: "pressurizer heat losses do not exceed 126KW".
   * [derived] UA. THE SIZE FOR THIS VESSEL IS UNVERIFIED: 0.0571 kW/K makes loss plus bypass equal
   *   the proportional bank's output at zero error (50 %, 18.2 kW, WTSM Fig 10.2-3), so AUTO holds
   *   the plant on its setpoint: 16.7 kW at 2235 psia. Checked against TMI-1's 126 kW ceiling, on
   *   its 1,500 ft3 vessel (Kemeny report, ML12167A050, for TMI-2: "800 cubic feet of water and
   *   700 cubic feet of steam"): 27 kW here by shell area (V^(2/3)), 12 kW by volume. Ginna's
   *   100 kW (ML20339A221, B 3.4.9) is a heater capacity, 34 kW here by area.
   *   A small vessel has more shell for each pound of water, so it falls FASTER than TMI-1's.
   * The air is the containment model's, or its normal 125 degF (Ginna UFSAR 6.2.2.1.2.2,
   *   ML20339A065). The heat is not booked into that air: its fan coolers are "sized to remove the
   *   normal heat loss from equipment and piping" (6.2.2.1.1.1), and the model's 125 degF is that
   *   balance already struck. DECLARED. */
  var AMBIENT = { kind: '[derived; mechanism sourced, size UNVERIFIED]', UA_kW_per_K: 0.0571, air_default_c: 51.67 };

  var CONTROL = {
    kind: '[sourced]',                   /* the delta ladder, WTSM Fig 10.2-3, page image */
    setpoint_default_mpa: 15.41,         /* SLS-100 design point (plant identity) */
    setpoint_min_mpa: 11.72,             /* WTSM 10.2: operator span "1700 psig to 2500 psig", */
    setpoint_max_mpa: 17.24,             /*   adopted as the same span about this plant's scale */
    prop_full_on_psi:  -15,
    prop_off_psi:      +15,
    backup_on_psi:     -25,              /* also the low-pressure alarm */
    backup_off_psi:    -17,
    spray_start_psi:   +25,
    spray_full_psi:    +75,              /* also the high-pressure alarm */
    porv_open_psi:    +100,
    /* [tune] Control-channel lag on the PROPORTIONAL heater term only (owner report
     * 2026-08-31, "PZR heater cycling on and off rapidly"). The channel's noise sigma is
     * 0.02 MPa (2.9 psi) on this 30 psi proportional band with a 0.125 s correlation
     * (pwr2_instruments: tau_s 0.5 x NOISE_TAU_FRAC 0.25), so the unfiltered bank re-set
     * its output on 859 of 1200 broadcasts, +/-3 % of installed total at ~10 Hz — the
     * same controller-chases-its-own-instrument class as #590's feed loop. A real
     * proportional heater controller has electronics/actuation lag on this order; the
     * backup bistable reads the same lagged signal (its 8 psi hysteresis is 2.8 sigma of
     * the raw noise, 11 sigma of the lagged).
     *   THE SPRAY BAND JOINED THEM 2026-09-15 *(OWNER RULING, 2026-09-15: "The pressurizer
     * spray logic needs to be adjusted so it doesn't rapidly cycle.")*, #755 item 13 — the
     * other half of the same 2026-08-31 report, and this comment used to read "spray and the
     * PORV auto-open keep the RAW error", which is how the omission stayed documented and
     * unfixed for a fortnight. The spray's toe (+25 psi) has NO differential at all, so a
     * closed loop that spray itself holds parks its mean error a psi or two under the toe and
     * the +-2 psi channel noise carries it across, tens of times a minute, on a signal whose
     * TRUE motion is under 1 psi.
     *   RE-MEASURED 2026-09-17 on a QUIET tree, full shell, both ladders built from the SAME
     * file one line apart, sampled at the player's 0.1 s broadcast over 300 s after a
     * 20-minute settle. ⚠ AN EARLIER DRAFT OF THIS COMMENT CLAIMED "0.0 cycles/min AFTER" AT
     * BOTH REGIMES AND BOTH FIGURES ARE WRONG — it was arithmetic on a recorded trace, taken
     * on a tree another agent was editing. The plant's own numbers:
     *     hot zero power, dial at the 1700 psig stop   100.8 -> 7.4 cycles/min,
     *       board AMBER flips 896 -> 148, peak demand 17.09 -> 4.76 %
     *     hot full power, setpoint parked 40 psi low    10.0 -> 1.4 cycles/min,
     *       board AMBER flips 48 -> 0
     *     pwr_heatup step 11, the WHOLE 5.81-plant-hour climb from 122 degF to 542 degF,
     *       which is the leg the report came from:      15.2 -> 0.0 cycles/min
     *       (5,284 open/close cycles -> 6)
     * DUTY GOES UP, NOT DOWN — 44.6 -> 91.3 % at hot zero power — and that is the fix working,
     * not a side effect: a MODULATING valve is supposed to sit open at a small steady demand,
     * and the mean demand barely moves (1.89 -> 1.81 %), so the same heat leaves the vessel.
     * What stops is the slamming. A check that only counted cycles would also pass on a spray
     * welded shut, so the gate below asserts the valve still opens, at its ladder fraction.
     *   WHAT ELSE MOVED — the coupled-regime question, measured rather than assumed. On the
     * heatup leg: 542 degF at 5.805 -> 5.806 plant-hours, 72.35 -> 72.34 degF/hr, 235.4 ->
     * 235.3 psi/hr, and the pressure track agrees within 0.4 psi at every half-hour mark. On a
     * REAL rise the ladder handover does NOT move: ramped at 4 / 30 / 100 / 600 psi/min with
     * the noise off, the PORV lifts at 100.00 psi every time on both sides, and the spray still
     * reaches FULL before it (75.00 -> 94.80 psi at the 600 psi/min extreme). The cost is
     * ~1.96 s of spray delay = +0.13 psi of overshoot at 4 psi/min, +3.3 psi at 100.
     *   The counterfactual that makes it a defect and not a look: the same
     * ladder on TRUE pressure cycles 0 times. The PORV auto-open is the one actuation still on
     * the raw error — see the bistable comment for why it stays there.
     *   MEASURED at 2.0 s, hot full power, 300 s: the
     * 0.1-resolution readback moves 7.2/s +/-3 points before, 2.4/s +/-0.5 after, and the
     * backup bank makes 0 on/off transitions even parked 21 psi below setpoint (the
     * chatter regime). The delay this buys on a real error is ~2 s against a bank whose
     * thermal effect works over minutes. */
    prop_filter_tau_s: 2.0,
    src: 'WTSM Fig 10.2-3 (ML11223A287); spray band corroborated by Ginna ch15 Model 1'
  };

  /* ---- THE LEVEL CONTROL SYSTEM (stage 2a, 2026-08-19) — WTSM 10.3 (ML11223A290) ----------
   * "The difference between the actual pressurizer level and the programmed reference level
   * signal is supplied to the master pressurizer level controller. If an error signal exists,
   * this PI (proportional plus integral) controller varies the chemical and volume control
   * system charging flow." Letdown is CONSTANT in the source's normal lineup; inventory is
   * maintained by charging alone, which is why the output here is a CHARGING DEMAND the caller
   * hands to pwr2_cvcs (cv.chargingDemand) — the same caller-wires-the-systems convention as
   * relief discharge.
   *
   * THE PROGRAM is a function of Tavg — "programmed ... as a function of auctioneered high
   * Tavg, so that it follows the natural expansion characteristics of the reactor coolant" —
   * from 25 % at the no-load Tavg to 61.5 % at full power. The full-power end is this plant's
   * design Tavg (304.5 degC), the sourced PERCENTAGES adopted over the plant's own temperature
   * span; the no-load end is the plant's own no-load Tavg, see tavg_noload_c below.
   *
   * ⚠ #680: THAT QUOTED DERIVATION IS ONLY PARTLY THIS PLANT'S MECHANISM. WTSM 10.3 reaches
   * 61.5 % from Tavg expansion alone; this plant reaches it with 262.7 kg (579 lbm) of net
   * charging on top of 491.1 kg (1,082 lbm) of expansion, because its loop-to-pressurizer
   * volume ratio (4.82) is smaller than the anchor plant's (6.86) — the same expansion fills
   * proportionally less of a proportionally larger vessel. The PI controller above supplies the
   * difference automatically and with margin (measured peak demand 0.44 of maximum charging
   * capacity over a full Mode 5-to-1 ride) — the endpoints are right and the plant reaches them
   * unaided; only the "expansion alone" mechanism in the quote above does not fully apply here.
   *
   * THE PROTECTION LADDER, all sourced (WTSM 10.3.4): level > program + 5 % energises the
   * BACKUP HEATERS (anticipatory — the insurge water is cooler and will drop pressure);
   * level <= 17 % ISOLATES LETDOWN and CUTS ALL HEATERS (steam-environment damage); 70 % is
   * the high-level alarm. The 92 % high-level reactor trip is the 4-loop plant's; Ginna's is
   * the 87 % this file already carries, and the RPS FUNCTION itself is owed to
   * pwr2_protection (recorded, not smuggled in here). The 17 % cut's RESTORE deadband is
   * [open] — the source states the cut only — set at +3 % (restore above 20 %), the shape
   * #447 measured mattering in the old engine (a latch with no differential chatters). */
  var LEVEL = {
    kind: '[sourced percentages over this plant\'s own Tavg span]',
    /* ⚠ 547 degF, GINNA'S — RE-ANCHORED 2026-09-06 *(OWNER RULING, 2026-09-06: "Move the
     * pressurizer copy too")*, #645, following #508's move of the same quantity in
     * pwr2_dumpctl.js *(OWNER RULING, 2026-09-05: "547 °F — re-anchor to Ginna")*. It was
     * 291.67 degC (557 degF), the WTSM 4-loop plant's own no-load point, adopted because the
     * SOURCED PERCENTAGES came from that plant. This plant's no-load Tavg is not that plant's:
     * pwr2_engine boots every no-load initial condition at Tsat of the sourced 1005 psig no-load
     * steam pressure = 286.113 degC (547.0 degF), and #508 moved the Tavg PROGRAM (dumpctl's
     * Tref) to match. The level program is linear in Tavg between a no-load and a full-power
     * knot, so leaving this copy at 291.67 left the two describing DIFFERENT coolant expansions.
     *   MEASURED, against the intended program (25 + 36.5*f points of indicated level, f =
     *   dispatch fraction), before this change: 0.00 points low at no load, -10.95 at f = 0.30
     *   (the peak, at the knee), -7.91 at 0.50 (35.34 % against 43.25 %), -3.16 at 0.80, 0.00 at
     *   full power. After: 0.00 at every point, by construction.
     *   WHY IT HID for two investigations: below 291.67 degC the program CLAMPS at its 25 %
     *   floor, and 547-557 degF lies entirely inside that clamp — so the no-load point, the one
     *   anybody checks, read an identical 25.00 % under either anchor. The error is a part-load
     *   error only, and it peaks where nothing was probing.
     * SCOPE, ruled: this copy and dumpctl's. pwr2_kinetics.js's 291.67 is a DIFFERENT quantity —
     * the 975 ppm hot-zero-power boron anchor is BEAVRS / Watts Bar Unit 1 Cycle 1 (OSTI
     * 1991715), a real measurement quoted at WATTS BAR's 557 degF, and moving it would attach
     * that measurement to a temperature it was not taken at.
     *   THE FULL-POWER HALF IS NOW RULED TOO *(OWNER RULING, 2026-09-06: "A")*, #647: the knot
     * STAYS at this plant's own 304.5 degC — a derived heat-balance quantity from #479, this
     * plant's identity rather than a citation — the level endpoints STAY at the sourced
     * 25 / 61.5 %, and it is the DEPENDENTS that are re-derived from this plant's span. So
     * pwr2_dumpctl's tt_full_c is no longer the typed 27.7 degF but tavg_full_c - tavg_noload_c;
     * see that file. #647 also fixed the reason the plant never REACHED this knot (a 2.4 degF
     * shortfall that held the program at 58.9 %) — pwr2_engine's fuel seed, not the anchor.
     *   SOURCE — Ginna UFSAR ch15, ML20339A101, Table 15.0-3 note d, verbatim: "All analyses
     *   assumed a programmed no-load TAVG of 547F." */
    tavg_noload_c: 286.11,               /* 547 degF — Ginna's PROGRAMMED no-load Tavg */
    tavg_full_c: 304.5,
    backup_above_program_pct: 5,
    low_cut_pct: 17,
    low_cut_restore_pct: 20,             /* [open] deadband, see above */
    hi_alarm_pct: 70,
    /* PI gains — [open], plant-tuned quantities in the real system too. Sized so a 10 % level
     * deficit swings charging by ~half its range about the normal-balance point. The GATE pins
     * the closed-loop behaviour (holds program, restores after a drain, no limit cycle at the
     * 25 % floor), not these two numbers.
     *   ki 1/300 -> 1/1200 (#884, 2026-12-14): THE RESET TIME IS kp/ki, and 1/300 made it 15 s —
     * this comment claimed "~5 min". Against the stratified layer's 600 s mixing (STRATIFY.
     * tau_mix_s), which delays half the level response to a charging change (cold insurge
     * heats and expands as it mixes), a 15 s reset over-corrected and the loop limit-cycled at
     * the program floor whenever the loop ran cold of the pressurizer. MEASURED engine-direct,
     * low_power hands off, last 30 min of 40: at 4 h (Tavg 531 degF) level 23.8-26.2 %,
     * 2210-2247 psia, charging to zero 503 times; at 24 h (439 degF) 22.9-27.1 %, 2183-2252
     * psia. MANUAL FIRST: charging in manual at its mean, heaters in AUTO -> 28.0-28.8 % /
     * 2230-2248 psia, no cycle; heaters in manual, charging AUTO -> the level cycle stays
     * (23.1-26.9 %), so the loop is charging's and pressure only follows it. Mixing off
     * (tau_mix_s infinite) also kills it. After (reset 60 s): 4 h 24.9-25.1 % / 2248-2250 psia,
     * 24 h 24.9-25.1 % / 2246-2249 psia, zero events. 1/3000 and 1/6000 measured equally
     * quiet; the smallest change that cures both states is taken. No source states a reset
     * time (searched: "level controller" + reset/integral/time constant, primary corpus). */
    kp_per_pct: 0.05,
    ki_per_pct_s: 1 / 1200,
    /* THE PROGRAM REFERENCE'S OWN LAG, seconds (#516 item 10, 2026-08-29). The program is a
     * function of Tavg and the caller wires it to the INDICATED channel, correctly (HR1) —
     * but it was reading that channel RAW. The slope here is 36.5 points of level over the
     * 18.39 degC span, i.e. 1.98 % per degC, so instrument noise is AMPLIFIED into setpoint
     * motion. (⚠ EVERY MEASUREMENT BELOW WAS TAKEN AT THE PRE-#645 SLOPE, 2.845 %/degC over a
     * 12.83 degC span — see tavg_noload_c. Noise-into-setpoint and ramp tracking are both LINEAR
     * in the slope, so each figure scales by 1.9848/2.8449 = 0.698; the two ramp-error numbers
     * at the end are RE-MEASURED at the new slope and the conclusion is unchanged, the argument
     * being a ratio of the two costs.) Measured at steady full power with feed in manual:
     * TRUE Tavg spanned 0.022 degC
     * while INDICATED spanned 0.63 degC, and the published program swung 1.77 % — the charging
     * controller chased it from 0 to 17 gpm, which is what "charging in auto doesnt hold the
     * pzr level" looks like from the board.
     *
     * The PI cannot reject this. Its own sourced justification (WTSM 10.3, quoted below) is to
     * ignore "small temporary level perturbations" — noise on the MEASUREMENT — and this noise
     * arrives on the SETPOINT, where no amount of integral action helps.
     *
     * A lag is the physical answer, not merely a filter: the program represents the THERMAL
     * EXPANSION of the coolant, and the bulk inventory of an RCS cannot change volume at the
     * bandwidth of an RTD's noise. Same shape and same reason as pwr2_feedwater's sourced
     * `level_lag_s`.
     *
     * 25 s, and the trade is measured both ways. Program noise falls 2.472 -> 1.018 % and the
     * charging hunt 9.99 -> 7.80 gpm; 60 s would reach 0.593 % but a first-order lag costs
     * tau*rate of TRACKING error on a real ramp, so at the ruled 100 degF/hr limit (0.01543
     * degC/s over the slope) 25 s lags program by 1.10 % and 60 s by 2.63 %. The larger lag
     * buys 0.4 % of noise for 1.5 % of ramp error, which is the wrong way round.
     *   RE-MEASURED on the post-#645 slope, same 400 s / 100 degF/hr ramp: 25 s lags program by
     *   0.765 % and 60 s by 1.835 % (tau*rate*slope exactly). Every term moved by the same 0.698,
     *   so the trade is identical and 25 s stands. */
    program_lag_s: 25.0,
    demand_bias: 46 / 180                /* the source's "normally maintained at 46 gpm" over
                                          * its 180 gpm max — the balance point the PI trims */
  };

  var RELIEF = {
    kind: '[derived from sourced anchors]',
    /* Ginna TS Bases: "two PORVs, each having a relief capacity of 179,000 lb/hr at 2335 psig";
     * Ginna ch15 Model 1: "PSV design relief rate was 288,000 lbm/hr per valve (2 valves)",
     * nominal setpoint 2485 psig, "did not reseat until the pressure dropped 5% below the
     * opening setpoint" (the reseat fraction is SOURCED). Capacities per-MWt scaled
     * 1520 -> 300 MWt. */
    porv_kgs:   2 * 179000 * LB_HR * (300 / 1520),    /* 8.90 kg/s, both valves — the RATING */
    safety_kgs: 2 * 288000 * LB_HR * (300 / 1520),    /* 14.33 kg/s, both valves — the RATING */
    /* ⚠ DECLARED DEPARTURE (#933, owner 2026-12-10; DESIGN_COMPANION §8.43): the automatic pair
     * above is fitted at 1/3.6 of Ginna's area, near TMI-2's size (82 % per MWt, #957), so a stuck valve and a
     * turbine trip play out as they did there. `porv_kgs` stays the sourced rating, and is what
     * the operator's MANUAL valve is cut from: a separate, larger valve (one Ginna PORV, 4.45
     * kg/s), because last-resort feed and bleed needs that much. */
    auto_area_frac: 1 / 3.6,
    /* THE RATINGS ARE AT THE LIFT POINT, and the flow is CHOKED (#515 Build 2, 2026-08-26 —
     * OWNER RULING 2026-08-25: "A. Then choked porv then void term."). "179,000 lb/hr at 2335
     * psig" is the mass a valve passes of saturated STEAM at 2335 psig; the constant flow this
     * file carried until 2026-08-26 passed 4.45 kg/s per stuck valve at 2234 psia and at 400 psia
     * alike, which drained the TMI ride to the accumulators at 53 min instead of holding TMI-2's
     * ~1000 psi plateau (D5 §83). Each valve is ONE EFFECTIVE AREA, derived once from its rating
     * through the SAME flux law that then runs live (criticalFlux below); the mass it passes is
     * area x the homogeneous critical mass flux of whatever the vessel offers it — superheated
     * steam, saturated steam, or (a solid vessel, TMI's regime for 95 % of the ride, measured)
     * flashing liquid. [derived]: no new constant; the sourced rating and Layer 0 fix everything. */
    porv_rated_mpa:   16.20,             /* 2335 psig + 14.7 = 2349.7 psia */
    safety_rated_mpa: 17.24,             /* 2485 psig, the nominal setpoint (the ASME rating point
                                          * carries +3 % accumulation — [declared] at nominal) */
    safety_open_mpa: 17.24,              /* 2485 psig = 2500 psia */
    safety_reseat_frac: 0.95,
    porv_reseat_psi: +85,                /* reclose below +85: a 15 psi deadband, [open] — the
                                          * sources give the opening point only; zero deadband
                                          * chatters at the house cadence */
    /* LOW-TEMPERATURE OVERPRESSURE PROTECTION, LTOP (#854). Below the enable temperature the
     * same automatic PORVs lift on a fixed LOW pressure setpoint instead of the +100 psi ladder
     * point, because a cold vessel is brittle and a water-solid one pressurizes faster than an
     * operator can answer (24 psi/s here, MEASURED: 115 to 1,818 psia in 70 s on 26.3 gpm of
     * unmatched charging before this existed).
     *   [sourced] Ginna LTOP Analyses Summary Report, FTI 86-1234820-03 (Sep 1997, ML17264B045,
     *   Attachment VII) §2: "the Power Operated Relief Valves (PORV) on the pressurizer are reset
     *   to a low setpoint, whenever the reactor coolant system temperature is less than 322°F."
     *   Cover memo: "The analysis is done for an LTOPS actuation setpoint of 430 psig. This
     *   allows sufficient margin from a nominal setpoint of 410 psig to account for instrument
     *   error." The NOMINAL is what is set here: 410 psig + 14.7 = 424.7 psia (2.928 MPa).
     *   Corroboration, older: Westinghouse "R.E. Ginna LTOPS Setpoint Phase II Evaluation"
     *   (Feb 1991, ML17262A378) p. 2: "A PORV LTOPS setpoint of 424 psig or less will provide
     *   overpressure protection with regard to both the RHR System and the 21 EFPY isothermal
     *   Appendix G limits." It sits under the RHR suction's 585 psig autoclose (WTSM 5.1,
     *   ML11223A219), so the relief answers before the RHR isolates — the two-function design
     *   Ginna TS Bases B 3.4.12 (ML20339A221) names: "The LTOP system also protects the RHR
     *   system from overpressurization during the RHR mode of operation."
     *   The actuating channels: NUREG-1431 Rev 4 Bases B 3.4.12 (ML12100A228) "The wide range
     *   RCS temperature indications are auctioneered to select the lowest temperature signal"
     *   and pressure "from a wide range pressure channel" — here the INSTRUMENTED cold leg
     *   (HR1, drivers.indicated_tcold_c) and the one primary pressure channel the ladder reads.
     *   ARMING IS AUTOMATIC, no switch (ltopArmState, its sources there) — *(OWNER RULING,
     *   2026-12-11: "854 = A.")*.
     *   [open] the reseat (15 psi below, the ladder's own deadband — no source gives the LTOP
     *   reclose) and the 1 °F (0.56 °C) arming hysteresis (the channel noise is 0.15 °C sigma;
     *   no source gives one). One combined valve pair, the ladder's own area (auto_m2). */
    ltop_enable_c:    (322 - 32) * 5 / 9,     /* 322 °F = 161.1 °C, Ginna FTI 86-1234820-03 */
    ltop_enable_hyst_c: 5 / 9,                /* disarm 1 °F above it, [open] */
    ltop_open_mpa:    (410 + 14.696) / 145.037738,   /* 410 psig nominal = 2.928 MPa */
    ltop_reseat_mpa:  (395 + 14.696) / 145.037738,   /* 15 psi deadband, [open] */
    /* the tailpipe's two time constants, [open] — the ASYMMETRY is the claim (fast heat from
     * live steam, slow cool through pipe lagging), not the numbers; see step 3b */
    tail_tau_heat_s: 30,
    tail_tau_cool_s: 600
  };

  /* ---- THE TWO-REGION VESSEL'S OWN CONSTANTS (2026-08-25, #515) ----------------------------
   * tau_int_s — the interface time constant: superheated steam de-superheats toward the pool,
   *   and a subcooled pool re-saturates by condensing steam, each over this time. Its two limits
   *   are the two vessels this file has been: tau → 0 is the fully-equilibrated HEM vessel
   *   (formulation 4, +10 psi on the Ginna insurge), tau → ∞ is isentropic compression (the
   *   ceiling — measured on the P-only harness, D5 §85). [open]: `find_source.js
   *   "interfac|condens.*pressurizer"` finds no rate in any lane's corpus (2026-08-25); the value
   *   is CALIBRATED to ONE sourced case — Ginna Table 15.2-1 Case 2's 5.4 s to the 2425 psia trip
   *   — and D5 §85 publishes the sweep so the choice is a table, not a fit. MEASURED on the
   *   shell's Case 2 fixture (2026-08-25, from 2215 psia, mid-cycle feedback): the 2425 psia
   *   setpoint at 5.4 s (τ = ∞), 5.6 (100 s), 5.9 (30 s), 6.9 (10 s), 9.6 (3 s), 11.7 (1 s),
   *   12.2 (0.3 s) — even the equilibrium limit trips, because the stiffness is the
   *   STRATIFICATION (the insurge never mixes with the pool), not the condensation rate.
   *   30 s is adopted: inside the corrected band (5.4 s from 2190 psia ≈ 5.6 s from 2215 with
   *   this plant's feedback and channel lag) without sitting on the isentropic limit. It is
   *   deliberately NOT a `[tune]` constant: the scenario suite does not arbitrate it.
   * v_stm_solid_frac — WATER-SOLID means less than this fraction of the vessel's VOLUME is
   *   vapour. [declared]: 0.1 %, the figure the 0.5 kg floor below was always described by. At the
   *   design point (101 kg/m3) the two agree, 0.12 %.
   * solid_release — once solid, the flag clears at this multiple of the same fraction. The last
   *   vapour flashes and collapses step by step; one threshold flipped the flag 21 times on the
   *   way through at dt 0.02 s, 265 at 0.005 s, with the level inside 99.76-100 %. [declared]
   *   It does NOT stop cycling while the full vessel BOILS under an open relief valve: a stuck-valve
   *   ride (3600 s, injection off) flips the flag 1103 times at dt 0.02 s, every 2-4 s, level 99.80-
   *   99.92 %, with relief mass, energy and final pressure unchanged. An alarm or lamp wired to
   *   `water_solid` needs its own time filter.
   * m_stm_floor_kg — a NUMERICAL floor, not a regime: below this much steam the remnant is
   *   carried in the pool as a saturated mixture, which the pressure solve handles implicitly.
   *   It was also the solid test until #856, and a mass is the wrong measure of that: at 28 psia
   *   (0.19 MPa) steam is ~1 kg/m3, so 0.5 kg is 11 % of the vessel, and a cold fill read level
   *   100 % for 330 s while the vessel took another 900 lbm (408 kg). Making the floor itself a
   *   volume was built and REJECTED on measurement: a few grams of steam over 3,000 kg of
   *   saturated pool is too stiff for the explicit interface step (30 psi (0.20 MPa) steps at
   *   dt 0.02 s, and the solve lost its root at 0.1 s). [declared]
   * v_merge_lost_frac — that merge may not destroy more room than this fraction of the vessel (42 cm3).
   *   [declared], numerical. Worst single step on a 14 % steam line break: 1e-3 42.7 psi, 1e-4 11.3,
   *   1e-5 and 0 both 6.3 (0.29, 0.078, 0.043 MPa); with no such test 84.1 (0.58). Zero is not
   *   used: rounding on a pool at saturation would then hold grams of steam apart from it.
   * m_liq_floor_kg — below this much liquid the vessel is EMPTIED (heaters shed). [declared] */
  var STRATIFY = {
    kind: '[open — one calibrated constant, declared as such]',
    tau_int_s: 30,
    /* [tune] tau_mix_s — THE STRATIFIED LAYER MIXES INTO THE POOL over this time (2026-09-25,
     * workbench-h; OWNER RULING (2026-09-25), selected "C: both, B first" — option text, not
     * verbatim: "add a declared mixing time constant for the pressurizer's bottom water").
     * UNSOURCED, DECLARED: `find_source.js "thermocline|pressurizer.{0,40}mixing|mixing.{0,40}
     * pressurizer"` finds no rate in any lane's corpus. What IS sourced is that the layer does
     * not stay isolated — WTSM 10.3 (ML11223A290, pp. 10.3-4/-5): "over time the cooler water
     * that has entered the pressurizer would cause a pressure reduction", which is why the
     * backup heaters anticipate an insurge — and that the heaters "maintain the steam and water
     * contents at equilibrium conditions" (WTSM 3.2, ML11223A213). Without this term the layer
     * never relaxed: raise power left 893 kg (54 % of the liquid) 63.5 degF (35.3 degC)
     * subcooled at steady 100 %, heaters at 0 kW, and the next outsurge drained the heaters'
     * output back to the hot leg (heaters 0 % vs 100 % moved a lower-power floor 8 psi).
     * THE NUMBER IS A TABLE, NOT A FIT (chain, raise power -> lower power at the card's pace,
     * measured 2026-09-25): tau 300 / 600 / 1200 s all leave 0 kg at the end of raise power and
     * give lower-power floors within 14 psi of each other (2146-2160 psia); 3600 s leaves 575 kg
     * and 2031-2045. 600 s sits in the flat band. Seconds-scale insurge stiffness (Ginna Case 2,
     * 5.4 s, the tau_int calibration above) is untouched: 5 s is 0.8 % of tau_mix. */
    tau_mix_s: 600,
    v_stm_solid_frac: 0.001,
    solid_release: 2,
    m_stm_floor_kg: 0.5,
    v_merge_lost_frac: 1e-5,
    m_liq_floor_kg: 1.0
  };

  /* ---- the saturated-density level split (D2 §25.2 verbatim) — kept for MIGRATION only ----- */
  function satSplit(P, m, V) {
    var rf = W.rho_l_sat(W.T_sat(P)), rg = W.rho_v_sat(P);
    var Vl = (rf - rg) > 1e-9 ? (m - rg * V) / (rf - rg) : V;
    return { Vl: Vl, rf: rf, rg: rg };
  }

  /* ---- THE RELIEF FLUX LAW (#515 Build 2, 2026-08-26) ---------------------------------------
   * criticalFlux(h0, P0) -> kg/m2s: the HOMOGENEOUS critical mass flux of fluid at (h0, P0)
   * through a valve throat, from Layer 0 alone. Along a throttled (isenthalpic) path to a
   * throat pressure P_t the flux is G(P_t) = rho(h0, P_t) * sqrt(2 * Int_{P_t}^{P0} dP / rho),
   * and the CHOKED value is its maximum over P_t — the mixture density collapses as the fluid
   * flashes, so the maximum exists for liquid as well as steam. [derived — a sourced FORM
   * (homogeneous critical flow) on Layer 0's own densities; no correlation text is in any lane's
   * corpus, and Appendix K's Moody is cited only, pwr2_break.js]. Cross-checks, 2026-08-26:
   * saturated steam within 5-18 % of ideal-gas choked flow (23,922 vs 20,184 kg/m2s at 16.2 MPa;
   * 9,438 vs 9,073 at 6.9); saturated LIQUID 1.8-4x the steam flux (43,158 at 16.2, 25,803 at
   * 6.9 — the Moody class), where the orifice law sqrt(2 rho dP) reads 5.7-21x the steam flux and
   * is the known overstatement for flashing water (the break model's own declared error). The
   * throttled path stands in for the isentropic one (Layer 0 carries no entropy) — [declared],
   * direction: slightly HIGH flux. The back pressure is taken as 0.1 MPa: the throat pressure at
   * the maximum sits at 0.55-0.75 P0, far above containment for any P0 the relief sees. */
  var CRIT_N = 60;
  function criticalFlux(h0, P0) {
    var Pmin = 0.1, best = 0, acc = 0, prevP = P0, prevV = 1 / RHO(h0, P0);
    for (var i = 1; i <= CRIT_N; i++) {
      var Pt = P0 - (P0 - Pmin) * i / CRIT_N;
      var rho = RHO(h0, Pt), v = 1 / rho;
      acc += 0.5 * (v + prevV) * (prevP - Pt) * 1e6;                 /* Int dP/rho, J/kg */
      prevP = Pt; prevV = v;
      var G = rho * Math.sqrt(2 * acc);
      if (G > best) best = G; else if (i > 2) break;                  /* past the maximum */
    }
    return best;
  }
  /* the effective areas, derived ONCE from the ratings through the live law: the rated mass of
   * saturated steam at the rated pressure divided by the flux the law gives it there. Lazy —
   * the vtable builds on first use. */
  var _areas = null;
  function reliefAreas() {
    if (_areas) return _areas;
    _areas = {
      porv_m2:   RELIEF.porv_kgs   / criticalFlux(W.h_g(RELIEF.porv_rated_mpa),   RELIEF.porv_rated_mpa),
      safety_m2: RELIEF.safety_kgs / criticalFlux(W.h_g(RELIEF.safety_rated_mpa), RELIEF.safety_rated_mpa)
    };
    _areas.auto_m2 = _areas.porv_m2 * RELIEF.auto_area_frac;
    _areas.manual_m2 = _areas.porv_m2 / 2;
    return _areas;    /* porv_m2: Ginna's pair. auto_m2: the pair fitted here; stuck is half of it */
  }

  /* what the vessel offers its relief valves: steam while there is a steam space, else water from the pool */
  function reliefFromSteam(pz) { return pz.m_stm > 0 && !pz.waterSolid; }
  function reliefH(pz, hg) {
    if (reliefFromSteam(pz)) return pz.h_stm;
    if (pz.m_sat > 0) return pz.h_sat;
    return pz.m_sub > 0 ? pz.h_sub : hg;
  }
  function stuckArea(A, frac) { return frac * A.auto_m2 / 2; }
  /* the flow of a relief valve stuck `frac` open at pressure P, open now or not (pwr2_engine breakFlowNow) */
  function stuckPorvFlow(pz, P, frac) {
    return { kgs: pz.blockOpen ? stuckArea(reliefAreas(), frac) * criticalFlux(reliefH(pz, W.h_g(P)), P) : 0,
             fluid: reliefFromSteam(pz) ? 'steam' : 'water' };
  }

  /* ---- construction ------------------------------------------------------------------------ */
  /* A saturated, unstratified vessel at (P, level): steam at h_g above a pool at h_f, no bottom
   * layer. Densities come from the SAME table the seat reads, so the seat reproduces the
   * constructed mass EXACTLY at P (the regions fill the vessel with zero slack). */
  /* wallSpec() — the shell, from GEOM's own volume through Layer 1's ASME rule and material
   * table. Returned in `pwr2_core.buildWall`'s shape so Layer 5 reuses Layer 2's lump chain
   * rather than growing a second wall model — the thing #574's own note warns is most likely
   * to be built in parallel by mistake, because a parallel chain behaves like one lump and
   * looks perfectly reasonable from outside. */
  function wallSpec() {
    var GEO = RD && RD.geometry;
    if (!GEO || !GEO.ASME || !GEO.WALL_MAT) return null;
    var V = GEOM.V_pzr_m3, LD = GEOM.wall_LD;
    var D = Math.cbrt(4 * V / (LD * Math.PI)), L = LD * D, r = D / 2;
    var A = GEO.ASME, cs = GEO.WALL_MAT.cs;
    var t = A.P_design_mpa * r / (A.S_allow_mpa - 0.6 * A.P_design_mpa);
    var V_metal = Math.PI * L * t * (D + t) + 2 * Math.PI * r * r * t;
    return { M_kg: V_metal * cs.rho, cp: cs.cp, k: cs.k, t_m: t,
             A_m2: Math.PI * D * L + 2 * Math.PI * r * r, lumps: GEOM.wall_lumps };
  }

  /* THE WALL'S FILMS. Four textbook relations by name; no source found gives a pressurizer's own
   * wall coefficients (UNVERIFIED for this vessel). The steel's own conduction, k/(t/4) = 3,200
   * W/m2K, is the larger resistance everywhere but on dry steel at low pressure, so the wetted
   * coefficients barely matter and the steam one does.
   *   natural convection  McAdams, turbulent vertical surface: Nu = 0.13 Ra^(1/3), which drops the
   *                       length: h = C dT^(1/3), C = 0.13 k (g beta rho^2 cp / (mu k))^(1/3).
   *                       Steam: C from Layer 0's vapour properties. Water: C = 253 + 2.15 T(degC),
   *                       a line through the saturated-water values at 100, 200 and 300 degC
   *                       (468, 685, 898).
   *   boiling             Jens-Lottes: T_surface - T_sat = 25 q^(1/4) exp(-P/6.2), MW/m2 and MPa.
   *   film condensation   Nusselt, vertical plate, McAdams' 1.13:
   *                       h = 1.13 [g rho_l (rho_l - rho_g) h_fg k^3 / (mu L dT)]^(1/4),
   *                       k^3/mu = 2,000 (1,110 to 2,175 from 100 to 300 degC, to the 1/4 power).
   * Radiation from dry steel (~10 % of its convection) and spray wetting the wall are left out. */
  var WALL = { bands: 10, nat_c: 0.13, water_c0: 253, water_c1: 2.15, jl_K: 25, jl_mpa: 6.2,
               cond_c: 1.13, k3_mu: 2000 };

  /* buildShell(P, T_in, T_out) — the shell as WALL.bands equal slices of its height, bottom first,
   * each GEOM.wall_lumps lumps deep. ONE chain for the whole shell (the form before 2026-12-23) had
   * one temperature: it could not be hot above the water and cool below it. T is flat, the inner
   * lumps first, every lump the same capacity, so the stored heat is C x sum(T). */
  function buildShell(T_in, T_out) {
    var ws = wallSpec(), CORE = RD && RD.core;
    if (!ws || !CORE || !CORE.buildWall) return undefined;
    var w = CORE.buildWall(ws, T_in), nb = WALL.bands, T = [], i;
    var D = Math.cbrt(4 * GEOM.V_pzr_m3 / (GEOM.wall_LD * Math.PI)), H = GEOM.wall_LD * D;
    for (i = 0; i < nb; i++) T.push(T_in);
    for (i = 0; i < nb; i++) T.push(T_out);
    return { n: 2 * nb, nb: nb, T: T, M_kg: w.M_kg, cp: w.cp, k: w.k, t_m: w.t_m, A_m2: w.A_m2,
             C: w.C / nb, Gc: w.Gc / nb, H_m: H,
             Ui_W: 1000 / (w.R_half_KW * w.A_m2),                       /* half an inner lump, W/m2K */
             Gz: w.k * Math.PI * (D + w.t_m) * (w.t_m / 2) / (H / nb) / 1000 };   /* up the shell, kW/K */
  }
  /* A save from before the bands holds one temperature for the whole shell. Spread over the slices it is cold steel beside the
   * steam: MEASURED on saves of 1.11.2 (2026-12-28), Startup Part 1 step 9 at 687 psi (4.74 MPa): the steam condenses on it, pressure
   * falls to 486 psi (3.35 MPa) in 10 minutes and the accumulators empty into the loop. So it starts as a missing one does, at its
   * steady lean: 763 psi (5.26 MPa), accumulators full, as in the version that wrote the save. */
  function restoreShell(pz, P) {
    var w = pz.wall, Ts = W.T_sat(P);
    if (!w || w.nb !== WALL.bands) {       /* at its steady lean: the loss flows out through it */
      pz.wall = w = buildShell(Ts, Ts);
      if (!w) return;
      var q = AMBIENT.UA_kW_per_K * (Ts - AMBIENT.air_default_c), Ti = Ts - q / (w.Ui_W * w.A_m2 / 1000);
      for (var i = 0; i < w.nb; i++) { w.T[i] = Ti; w.T[w.nb + i] = Ti - q / (w.Gc * w.nb); }
    }
  }
  function natFilm(C, dT) { return C * Math.cbrt(dT > 0 ? dT : -dT); }
  function inSeries(h, U) { return h > 0 ? h * U / (h + U) : 0; }

  /* stepShell — every slice against the water or steam beside it, by height: the bottom layer, the
   * saturated pool, the steam. A slice the surface crosses is split. Heat moves once: what a slice
   * loses a region gains.
   *   layer   natural convection, or boiling where the steel is above saturation.
   *   pool    steel above saturation boils it. Steel below cools
   *           it, and the interface re-saturates it from the steam (1c), as after an insurge.
   *   steam   steel above saturation: natural convection. Below: steam condenses on it, and the
   *           condensate joins the pool.
   * The outer lumps lose heat through the insulation to air at T_air (AMBIENT).
   * Returns kW into the fluid; `made.boil` is the steam raised in the pool, kg/s, and `made.loss`
   * the kW that left the plant. */
  function stepShell(pz, P, hf, hg, dt, made, T_air) {
    var w = pz.wall, nb = w.nb, V = pz.V, Ts = W.T_sat(P), Ui = w.Ui_W, a = w.A_m2 / 1000, i;
    var T_stm = pz.m_stm > 0 ? Math.max(Ts, TFH(pz.h_stm, P)) : Ts, T_sub = pz.m_sub > 0 ? TFH(pz.h_sub, P) : Ts;
    var zSub = pz.m_sub > STRATIFY.m_liq_floor_kg ? clip(pz.m_sub / RHO(pz.h_sub, P) / V, 0, 1) : 0;
    var zStm = pz.m_stm > STRATIFY.m_stm_floor_kg ? 1 - clip(pz.m_stm / RHO(pz.h_stm, P) / V, 0, 1) : 1;
    if (zStm < zSub) zStm = zSub;
    var pool = pz.m_sat > STRATIFY.m_liq_floor_kg, T_pool = pool ? Math.min(Ts, TFH(pz.h_sat, P)) : Ts;
    var rg = RHO(hg, P), rs = pz.m_stm > 0 ? RHO(pz.h_stm, P) : rg, kv = W.k_v(T_stm, rs);
    var beta = Math.max(0, (1 - W.rho_v(T_stm + 2, P) / W.rho_v(T_stm, P)) / 2);
    var Cs = WALL.nat_c * kv * Math.cbrt(9.81 * beta * rs * rs * 1000 * W.cp_v(T_stm, P) / (W.mu_v(T_stm, rs) * kv));
    var rl = RHO(hf, P), Cn = WALL.cond_c * Math.pow(9.81 * rl * (rl - rg) * 1000 * (hg - hf) * WALL.k3_mu / w.H_m, 0.25);
    var water = function (Tw, T) {                                  /* W/m2 from the steel to water at T */
      var U = inSeries(natFilm(WALL.water_c0 + WALL.water_c1 * T, Tw - T), Ui), q = U * (Tw - T);
      if (Tw > Ts) {
        var dJ = WALL.jl_K * Math.pow(Ui * (Tw - Ts) / 1e6, 0.25) * Math.exp(-P / WALL.jl_mpa);
        q = Math.max(q, Ui * (Tw - Ts - dJ));
      }
      return q;
    };
    var qSub = 0, qSat = 0, qStm = 0, qCond = 0, qn = [], qc = [];
    for (i = 0; i < nb; i++) {
      var lo = i / nb, hi = (i + 1) / nb, Tw = w.T[i], q, c = 0, net = 0;
      var fB = Math.max(0, Math.min(hi, zSub) - lo), fT = Math.max(0, hi - Math.max(lo, zStm)), fP = pool ? Math.max(0, hi - lo - fB - fT) : 0;
      if (fB > 0) { q = a * fB * water(Tw, T_sub); qSub += q; net += q; }
      if (fP > 0) { q = a * fP * water(Tw, T_pool); qSat += q; net += q; }
      if (fT > 0) {
        if (Tw >= Ts) { q = a * fT * inSeries(natFilm(Cs, Tw - T_stm), Ui) * (Tw - T_stm); qStm += q; net += q; }
        else { c = a * fT * inSeries(Cn / Math.pow(Math.max(Ts - Tw, 0.01), 0.25), Ui) * (Tw - Ts); qCond += c; }
      }
      qn.push(net); qc.push(c);
    }
    /* the film cannot condense steam that is not there */
    var dmC = -qCond * dt / Math.max(pz.h_stm - hf, 1), cut = dmC > 0.5 * pz.m_stm ? 0.5 * pz.m_stm / dmC : 1;
    dmC *= cut; qCond *= cut;
    if (qSub !== 0) pz.h_sub += qSub * dt / pz.m_sub;
    if (qSat !== 0) {
      pz.h_sat += qSat * dt / pz.m_sat;
      if (pz.h_sat > hf) {                        /* what boils on the steel is steam now, as 1a would make it */
        var dmB = Math.min(1, (pz.h_sat - hf) / (hg - hf)) * pz.m_sat;
        pz.m_sat -= dmB; pz.h_sat = hf; addSteam(pz, dmB, hg); made.boil = dmB / dt;
      }
    }
    if (dmC > 0) { pz.m_stm -= dmC; addPool(pz, dmC, hf); }
    if (qStm !== 0) pz.h_stm += qStm * dt / pz.m_stm;
    var T0 = w.T.slice();
    for (i = 0; i < nb; i++) {
      var r = w.Gc * (T0[i] - T0[nb + i]), up = i < nb - 1 ? w.Gz * (T0[i] - T0[i + 1]) : 0,
          upO = i < nb - 1 ? w.Gz * (T0[nb + i] - T0[nb + i + 1]) : 0;
      var qA = AMBIENT.UA_kW_per_K / nb * (T0[nb + i] - T_air); made.loss += qA;
      w.T[i] -= (qn[i] + qc[i] * cut + r + up) * dt / w.C; w.T[nb + i] += (r - upO - qA) * dt / w.C;
      if (i < nb - 1) { w.T[i + 1] += up * dt / w.C; w.T[nb + i + 1] += upO * dt / w.C; }
    }
    return qSub + qSat + qStm + qCond;
  }

  function createPressurizer(opts) {
    opts = opts || {};
    var P = opts.P === undefined ? CONTROL.setpoint_default_mpa : opts.P;
    var lvl = opts.level_frac === undefined ? GEOM.level_program_full : opts.level_frac;
    var V = GEOM.V_pzr_m3, Vl = lvl * V;
    var hf = W.h_f(P), hg = W.h_g(P);
    var pz = {
      V: V,
      m_stm: RHO(hg, P) * (V - Vl), h_stm: hg,
      m_sat: RHO(hf, P) * Vl,       h_sat: hf,
      m_sub: 0,                     h_sub: hf,
      m_pzr: 0,                          /* the ledger, Σ regions — set below */
      V_liq: Vl,
      P_ref: P,                          /* the pressure the states were last reconciled at */
      v_stm: 0, v_sub: 0, v_sat: 0,      /* dh/dP of each region at P_ref, kJ/kg per MPa */
      h_fill: hf,                        /* what an insurge arrives at (last step's hot leg) */
      rho_in: 0, rho_out_liq: 0, rho_out_stm: 0, m_liq: 0,   /* the seat's frozen fill terms */
      setpoint_mpa: opts.setpoint_mpa === undefined ? CONTROL.setpoint_default_mpa
                                                    : opts.setpoint_mpa,
      backupOn: false,
      porvOpen: false,
      safetyOpen: false,
      safetyLifts: 0,                    /* code-safety openings so far: the board's lift indication reads it (owner 2026-12-11) */
      waterSolid: false,
      emptied: false,
      heatersShed: false,
      levErrInt: 0,                      /* the level PI's integral state, %*s */
      /* the PROGRAM REFERENCE's lagged temperature (#516 item 10). undefined until the first
       * step, which primes it from that step's Tavg — so a boot, a load and a rewind all start
       * on program rather than ramping onto it. Old saves carry no field and prime the same. */
      tavgProg_c: undefined,
      lowLevelCut: false,                /* the 17 % letdown-isolate / heater-cut latch */
      porvStuck: false,                  /* the TMI failure LATCH: set by the first lift while
                                          * drivers.porv_stick is armed, cleared only with it */
      porvManual: false,                 /* the operator's open demand (drivers.porv_manual) */
      blockOpen: true,                   /* the PORV block valve — the operator's isolation */
      ltopArmed: false,                  /* #854: LTOP low setpoint live (ltopArmState) */
      ltopSolidSeen: false,              /* armed by a solid plant (a bubble draw disarms) */
      ltopCold: undefined,               /* last step's 2-of-2 temperature verdict (edges) */
      T_tail_c: opts.tail_c === undefined ? 50 : opts.tail_c
    };
    /* THE SHELL, SEEDED AT THE VESSEL'S OWN SATURATION — not at some plant average. A wall
     * seeded anywhere else makes every initial condition ring for minutes, which is the defect
     * wearing a transient's face (Layer 2's own note, and it applies identically here).
     * `opts.dryWall` builds the pre-#587 vessel so the effect can be A/B'd against its absence. */
    if (!opts.dryWall) restoreShell(pz, P);
    freeze(pz, P);
    return pz;
  }

  /* migrateState(pz, P) — a pre-two-region save (#515) carries m_pzr/h_bar/V_liq and no region
   * states. Reconstruct the regions the HEM vessel implied at P: two-phase h̄ → the saturated
   * split; h̄ ≤ h_f → water-solid (one liquid pool at h̄); h̄ ≥ h_g → emptied (steam at h̄).
   * The old fields are deleted — two authorities for one vessel is the trap. Old saves land
   * on a saturated, unstratified vessel: the pre-build plant exactly. */
  function migrateState(pz, P) {
    if (!pz) return pz;
    /* ⚠ THE SHELL IS ADDED BEFORE THE EARLY RETURN (#587), and that placement is the point: a
     * post-#515 save already HAS regions, so it takes the `return` below and would have skipped
     * the wall entirely — a save restored onto a vessel with no metal, silently, on the one
     * path that looks like it needs no migration. Seeded at the restored plant's saturation
     * rather than at a stored temperature: the wall's own history is not in an old save, and
     * saturation is the state it would have been sitting at. */
    restoreShell(pz, P);
    if (pz.m_stm !== undefined) return pz;
    var V = pz.V === undefined ? GEOM.V_pzr_m3 : pz.V;
    var hf = W.h_f(P), hg = W.h_g(P), m = pz.m_pzr, hb = pz.h_bar;
    pz.V = V;
    if (hb === undefined || !isFinite(hb) || !isFinite(m)) {
      var fresh = createPressurizer({ P: P, level_frac: pz.V_liq !== undefined ? pz.V_liq / V
                                                                                : GEOM.level_program_full });
      pz.m_stm = fresh.m_stm; pz.h_stm = fresh.h_stm; pz.m_sat = fresh.m_sat; pz.h_sat = fresh.h_sat;
    } else if (hb <= hf) {
      pz.m_stm = 0; pz.h_stm = hg; pz.m_sat = m; pz.h_sat = hb;
    } else if (hb >= hg) {
      pz.m_stm = m; pz.h_stm = hb; pz.m_sat = 0; pz.h_sat = hf;
    } else {
      var s = satSplit(P, m, V), Vl = s.Vl < 0 ? 0 : (s.Vl > V ? V : s.Vl);
      pz.m_stm = RHO(hg, P) * (V - Vl); pz.h_stm = hg;
      pz.m_sat = m - pz.m_stm;          /* conserve the saved mass exactly */
      if (pz.m_sat < 0) pz.m_sat = 0;
      pz.h_sat = hf;
    }
    pz.m_sub = 0; pz.h_sub = hf;
    delete pz.h_bar;
    freeze(pz, P);
    return pz;
  }

  /* levelProgram(Tavg_c) -> programmed level FRACTION (WTSM 10.3 Fig 10.3-2, the sourced
   * 25..61.5 % over this plant's own no-load..full-power Tavg span, clamped at both ends). */
  function levelProgram(Tavg_c) {
    var f = (Tavg_c - LEVEL.tavg_noload_c) / (LEVEL.tavg_full_c - LEVEL.tavg_noload_c);
    f = clip(f, 0, 1);
    return GEOM.level_program_noload +
           f * (GEOM.level_program_full - GEOM.level_program_noload);
  }

  /* ---- THE SEAT: m(P) at frozen intensive states --------------------------------------------
   * Each region is compressed by dh = v·dP from the pressure it was last reconciled at (the
   * loop nodes' own discipline inside F(P)), its volume at P read off the table, and the
   * SLACK — vessel volume the regions no longer fill — is liquid at the hot leg's enthalpy
   * (insurge, slack > 0) or the bottom layer's own (outsurge, slack < 0). Monotone in P: every
   * region's volume falls as P rises (compression), so the slack — and the mass — rises.
   *   steam only  →  a steam volume whose surge is steam out / liquid in (EMPTIED);
   *   liquid only →  the liquid layers' bulk-modulus response (WATER-SOLID).
   * ONE function serves the solve AND the reconciliation, so the surge cannot pick up a phantom
   * interpolation-error flow (the #514 rule). */
  var OUTSURGE_AGREE = 1e-4;             /* a numerical tolerance, not a plant number: 0.2 kg of a normal vessel */
  function seatMass(pz, P) {
    var dP = P - pz.P_ref;
    var V_stm = pz.m_stm > 0 ? pz.m_stm / RHO(pz.h_stm + pz.v_stm * dP, P) : 0;
    var V_sub = pz.m_sub > 0 ? pz.m_sub / RHO(pz.h_sub + pz.v_sub * dP, P) : 0;
    var V_sat = pz.m_sat > 0 ? pz.m_sat / RHO(pz.h_sat + pz.v_sat * dP, P) : 0;
    var slack = pz.V - V_stm - V_sub - V_sat, sum = pz.m_stm + pz.m_sub + pz.m_sat;
    /* THE FILL DENSITIES ARE FROZEN AT P_ref (stored by freeze()). Evaluating them at the
     * candidate P made m(P) NON-MONOTONE on a blowdown (a negative slack times a two-phase
     * density that rises with P), the bisection lost its bracket, and the core's ledger
     * drifted 9,560 kg on the accumulator ride (measured 2026-08-25). With the densities
     * constant inside the solve, m(P) is monotone because slack(P) is.
     * AND THE OUTSURGE SATURATES: the surge line passes the vessel's LIQUID first — all of it,
     * at its own density — and steam beyond that. Booking an outsurge at liquid density while
     * the vessel held half a kilogram of liquid (the emptied regime on the same ride) made the
     * seat and the placement disagree 60x per step and pumped the hot leg at +/-2,000 kg/s until
     * the loop's root jumped. Continuous in slack, monotone in P, placed in the same order. */
    /* AN INSURGE STOPS AT WHAT THE HOT LEG HOLDS OR IS BEING GIVEN (#929): `rho_in` is a step old, and a hot leg
     * that has just flashed has no water left to fill the room at it. What does not arrive stays unfilled this step. */
    if (slack >= 0) return sum + (pz.hot_kg === undefined ? slack * pz.rho_in : Math.min(slack * pz.rho_in, pz.hot_kg));
    var Vout = -slack, Vliq = pz.rho_out_liq > 0 ? pz.m_liq / pz.rho_out_liq : 0;
    var m = Vout <= Vliq ? sum - Vout * pz.rho_out_liq : sum - pz.m_liq - (Vout - Vliq) * pz.rho_out_stm;
    /* AND WHAT STAYS BEHIND FILLS THE VESSEL AT THE NEW PRESSURE (#929). The frozen price is the density BEFORE the step:
     * MEASURED, 44.0 -> 24.4 psia (0.30 -> 0.17 MPa) in one step took 2.9 of 4.7 kg of steam where 2.0 fills it,
     * and the next step filled that false room with 807 kg of water. `keep` is what the regions weigh in the
     * vessel's volume at P; it rises with P (each volume falls), so the solve stays monotone. The frozen price stands
     * while the two agree within OUTSURGE_AGREE of the water aboard, which is every step of normal operation. */
    var room = pz.V - V_stm, keep = room <= 0 ? pz.m_stm * pz.V / V_stm
      : V_sat >= room ? pz.m_stm + pz.m_sat * room / V_sat
      : pz.m_stm + pz.m_sat + (V_sub > 0 ? pz.m_sub * (room - V_sat) / V_sub : 0);
    var tol = OUTSURGE_AGREE * pz.m_liq;
    return m < keep - tol ? keep - tol : (m > keep + tol ? keep + tol : m);
  }
  function extraMassFn(pz) {
    return function (P) { return seatMass(pz, P); };
  }

  /* freeze(pz, P) — store the reconciliation pressure, each region's dh/dP, and the ledger. */
  function freeze(pz, P) {
    pz.P_ref = P;
    pz.v_stm = pz.m_stm > 0 ? 1000 / RHO(pz.h_stm, P) : 0;
    pz.v_sub = pz.m_sub > 0 ? 1000 / RHO(pz.h_sub, P) : 0;
    pz.v_sat = pz.m_sat > 0 ? 1000 / RHO(pz.h_sat, P) : 0;
    /* the seat's two fill densities, frozen with the states (see seatMass) */
    pz.rho_in  = RHO(pz.h_fill, P);
    pz.m_liq   = pz.m_sub + pz.m_sat;                            /* what an outsurge draws first */
    pz.rho_out_liq = pz.m_sub > 0 ? RHO(pz.h_sub, P) : (pz.m_sat > 0 ? RHO(pz.h_sat, P) : 0);
    pz.rho_out_stm = pz.m_stm > 0 ? RHO(pz.h_stm, P) : pz.rho_in;
    pz.m_pzr = pz.m_stm + pz.m_sub + pz.m_sat;
  }

  /* region mixers — mass m at enthalpy h joins a region (energy-conserving) */
  function addSteam(pz, m, h) {
    if (m <= 0) return;
    pz.h_stm = (pz.m_stm * pz.h_stm + m * h) / (pz.m_stm + m); pz.m_stm += m;
  }
  function addPool(pz, m, h) {
    if (m <= 0) return;
    pz.h_sat = (pz.m_sat * pz.h_sat + m * h) / (pz.m_sat + m); pz.m_sat += m;
  }

  /* invertedSolid(pz) — a WATER-SOLID vessel whose bottom layer is as hot as the water above it
   * or hotter: buoyantly unstable, so it overturns (#888). False when vapour is above the solid threshold. */
  function invertedSolid(pz) {
    return pz.waterSolid && pz.m_sat > 0 && pz.h_sub >= pz.h_sat;
  }

  /* stepPressurizer(pz, sys, dt, drivers) — call AFTER stepPlant, the same slot as the other
   * Layer 5 systems. Reads the solved pressure, reconciles mass (surge = the exact difference),
   * moves the regions' phases, runs the sourced control ladder, integrates energy by region,
   * reports.
   *
   *   drivers.si_active        heater shed (sourced; #447's NUREG-0737 requirement)
   *   drivers.ac_available     false sheds heaters too (TS Bases: ESF buses)
   *   drivers.offsite_ok       false = a LOOP (#507 wave 4) — arms the shed LATCH below even
   *                            though the diesels keep the buses up: NUREG-0737 II.E.3.1's
   *                            shed is a bus-loading action on SI-or-LOOP, and re-loading
   *                            the heaters is the OPERATOR's (the old engine's set_heater
   *                            convention — here, any pzr_heaters_manual command)
   *   drivers.heaters_manual   0..1 override — the operator's, not the controller's
   *   drivers.heaters_failed   true = the bank elements are DEAD (#507 wave 6) — a failure
   *                            seat, distinct from the manual override and the shed latch
   *   drivers.heaters_stuck_on 0..1 = the share of the bank whose control has stuck ON (#576); the
   *                            shed, the level cut and a dead bus still take its power away
   *   drivers.spray_manual     0..1 override
   *   drivers.spray_stick      true = the spray valve is latched OPEN (#507 wave 6) — the
   *                            porv_stick twin; the demand keeps moving and stays ineffective
   *   drivers.setpoint_mpa     operator setpoint (clamped to the sourced span)
   */
  function ltopArmState(pz, drivers, level_ctl) {
    var tc = drivers.indicated_tcold_c !== undefined ? drivers.indicated_tcold_c : drivers.tavg_c;
    var th = drivers.indicated_thot_c !== undefined ? drivers.indicated_thot_c : drivers.tavg_c;
    if (tc === undefined || th === undefined || !isFinite(tc) || !isFinite(th)) {
      pz.ltopArmed = false; pz.ltopSolidSeen = false; pz.ltopCold = undefined; return;
    }
    var T = Math.max(tc, th);                                    /* 2-of-2 */
    var cold = T <= RELIEF.ltop_enable_c ? true
             : (T >= RELIEF.ltop_enable_c + RELIEF.ltop_enable_hyst_c ? false
             : (pz.ltopCold === true));
    /* #952: ARMED WHENEVER COLD, from any initial condition, bubble or solid (Ginna TS B 3.4.12) */
    pz.ltopArmed = cold === true;
    pz.ltopSolidSeen = false;                                    /* retired by #952; kept for saves */
    pz.ltopCold = cold;
  }

  function stepPressurizer(pz, sys, dt, drivers) {
    drivers = drivers || {};
    var P = sys.P, V = pz.V;

    if (drivers.setpoint_mpa !== undefined) {
      var sp = drivers.setpoint_mpa;
      pz.setpoint_mpa = sp < CONTROL.setpoint_min_mpa ? CONTROL.setpoint_min_mpa
                      : (sp > CONTROL.setpoint_max_mpa ? CONTROL.setpoint_max_mpa : sp);
    }

    /* ---- 1. MASS RECONCILIATION. The solve conserved the projection; adopt it, and the
     * change IS the surge (insurge positive, into the vessel). First the regions are
     * compressed exactly as the seat assumed (dh = v·dP from P_ref — Layer 2's gather-then-
     * integrate discipline), then the surge is PLACED: an insurge arrives in the BOTTOM layer
     * at the hot leg's enthalpy the seat used; an outsurge leaves from the bottom — the
     * stratified layer first, then the pool, then steam. ---- */
    var m_new = seatMass(pz, P);
    var surge_kgs = (m_new - pz.m_pzr) / dt;
    var hf = W.h_f(P), hg = W.h_g(P), hfg = hg - hf;
    var dPr = P - pz.P_ref;
    if (pz.m_stm > 0) pz.h_stm += pz.v_stm * dPr;
    if (pz.m_sub > 0) pz.h_sub += pz.v_sub * dPr;
    if (pz.m_sat > 0) pz.h_sat += pz.v_sat * dPr;
    var h_hot = nodeH(sys, 'hot_leg');
    var surge_heat_kW = 0, dm = surge_kgs * dt;
    if (dm > 0) {
      var h_in = pz.h_fill;
      /* a TWO-PHASE arrival (a voided hot leg) splits at the surge line: its liquid stratifies
       * in the bottom layer, its vapour joins the steam space — the same split step 1a makes,
       * done at entry so the volume the seat booked (a mixture density) is the volume the
       * regions hold. Booking it as liquid and flashing a step later over-filled the vessel and
       * chattered the solve at +/-600 kg/s on the accumulator blowdown (measured 2026-08-25). */
      if (h_in > hf) {
        var xin = h_in >= hg ? 1 : (h_in - hf) / hfg;
        /* superheated steam arrives WITH its superheat: at h_g, 4.2 MJ went missing in a 25 min pumps-off spray ride */
        addSteam(pz, xin * dm, Math.max(h_in, hg));
        dm *= (1 - xin); h_in = hf;
      }
      if (dm > 0) {
        pz.h_sub = (pz.m_sub * pz.h_sub + dm * h_in) / (pz.m_sub + dm);
        pz.m_sub += dm;
      }
    } else if (dm < 0) {
      /* OUTSURGE CONSERVES ENERGY ACROSS THE SURGE LINE (#510 batch 1, measured). The vessel
       * debits its ledger at the donor enthalpy, but the LOOP gains that mass implicitly
       * through the pressure solve at its own node enthalpy — so the difference used to be
       * DESTROYED (~454 kJ/kg at the Mode 4 point). It is reported here and the facade
       * delivers it to the hot leg as heat (one step, the house lag convention). */
      var out = -dm, take, gone = 0, H_out = 0;
      /* the surge line passes the LIQUID first — the stratified layer, then the pool, all of
       * it — and steam beyond that: the same order the seat's saturating outsurge assumed.
       * ⚠ THE DISCHARGE IS PRICED REGION BY REGION (#890). It used to carry ONE `h_out`, the
       * enthalpy of the LAST region drawn, times the WHOLE outsurge — so on the step the liquid
       * ran out, a step that passed 17.5 kg of 726 kJ/kg water and 20 g of 2769 kJ/kg steam was
       * priced as 17.5 kg of steam. MEASURED on `hot_shutdown` + the default small-break LOCA:
       * 1.79 GW into an 870 kg hot leg for that step, which flashed it, refilled the vessel,
       * and repeated larger (1.5, 7.8, 94 GW) until the pressure solve lost its root 18.7 s in.
       * The energy never came out of the vessel: its own ledger debits each region correctly. */
      take = Math.min(out, pz.m_sub);
      if (take > 0) { pz.m_sub -= take; out -= take; gone += take; H_out += take * pz.h_sub; }
      if (out > 0) {
        take = Math.min(out, pz.m_sat);
        if (take > 0) { pz.m_sat -= take; out -= take; gone += take; H_out += take * pz.h_sat; }
      }
      if (out > 0) {
        take = Math.min(out, pz.m_stm);
        if (take > 0) { pz.m_stm -= take; out -= take; gone += take; H_out += take * pz.h_stm; }
      }
      if (h_hot !== undefined && gone > 0) surge_heat_kW = (H_out - gone * h_hot) / dt;
    }

    /* ---- 1a. PHASE BOOKKEEPING AT THE SOLVED P (instant, [declared]). A liquid layer above
     * h_f flashes its excess to steam at h_g — WTSM 3.2: "saturated water will flash to steam
     * to help maintain system pressure"; steam below h_g (an expansion made it wet) rains
     * out to the pool at h_f. Every region is single-phase when the level is computed, which
     * is formulation 1's killer applied by construction. ---- */
    /* A pool with NO liquid left in it (the last steam merged into no pool, step 5) leaves whole, at its own enthalpy: flashed at h_g it lost its
     * superheat, and the room with it (MEASURED: 0.49 kg at 1.2 of the way to dry steam, 82 psi
     * (0.57 MPa) in one step on a steam line break from hot zero power). */
    var boil_kgs = 0, rain_kgs = 0, mv;
    if (pz.m_sub > 0 && pz.h_sub > hf) {
      mv = Math.min(1, (pz.h_sub - hf) / hfg) * pz.m_sub;
      pz.m_sub -= mv; pz.h_sub = hf; addSteam(pz, mv, hg); boil_kgs += mv / dt;
    }
    if (pz.m_sat > 0 && pz.h_sat >= hg) { addSteam(pz, pz.m_sat, pz.h_sat); boil_kgs += pz.m_sat / dt; pz.m_sat = 0; pz.h_sat = hf; }
    if (pz.m_sat > 0 && pz.h_sat > hf) {
      mv = Math.min(1, (pz.h_sat - hf) / hfg) * pz.m_sat;
      pz.m_sat -= mv; pz.h_sat = hf; addSteam(pz, mv, hg); boil_kgs += mv / dt;
    }
    if (pz.m_stm > 0 && pz.h_stm < hg) {
      var ml = (1 - Math.max(0, (pz.h_stm - hf) / hfg)) * pz.m_stm;
      pz.m_stm -= ml; pz.h_stm = hg; addPool(pz, ml, hf); rain_kgs = ml / dt;
    }

    /* ---- WATER-SOLID, BY VOLUME (#856). Read HERE, where the regions fill the vessel exactly at
     * the solved P and every kilogram of vapour (a merged pool's included, just flashed out) is in
     * the steam region — not at the end of the step, after the merge and the relief debit. The one
     * regime test: the flag, the relief's fluid, the mixing and the overturn all read it. ---- */
    pz.waterSolid = !(pz.m_stm > 0 &&
                      pz.m_stm / RHO(pz.h_stm, P) > STRATIFY.v_stm_solid_frac * V *
                      (pz.waterSolid ? STRATIFY.solid_release : 1));

    /* ---- 1c. THE INTERFACE — the one calibrated constant (STRATIFY.tau_int_s). Superheated
     * steam de-superheats toward saturation, its energy into the pool (which then boils at the
     * interface through 1a next step); a subcooled pool re-saturates by CONDENSING steam onto
     * itself. Energy conserved exactly inside the vessel. ---- */
    var cond_kgs = 0, tau = STRATIFY.tau_int_s;
    if (isFinite(tau) && tau > 0) {
      if (pz.m_stm > 0 && pz.h_stm > hg) {
        var dHsh = pz.m_stm * (pz.h_stm - hg) * Math.min(1, dt / tau);
        pz.h_stm -= dHsh / pz.m_stm;
        if (pz.m_sat > 0) pz.h_sat += dHsh / pz.m_sat;
        else if (pz.m_sub > 0) pz.h_sub += dHsh / pz.m_sub;
        else pz.h_stm += dHsh / pz.m_stm;              /* nothing to receive it: no transfer */
      }
      if (pz.m_sat > 0 && pz.h_sat < hf && pz.m_stm > 0) {
        var dmc = Math.min(pz.m_sat * (hf - pz.h_sat) / hfg * Math.min(1, dt / tau), pz.m_stm);
        addPool(pz, dmc, pz.h_stm); pz.m_stm -= dmc;
        cond_kgs = dmc / dt;
      }
    }

    /* ---- 1b. THE LEVEL CONTROL SYSTEM (WTSM 10.3 — see the LEVEL block). Reads LAST step's
     * split (gather-then-integrate); outputs a charging demand for the caller to wire into
     * pwr2_cvcs, and the two sourced level protections. ---- */
    /* ---- HR1 SPLIT (2026-08-20, the instrument layer's control switchover) ----------------
     * CONTROL reads the INSTRUMENT; physics reads the plant. The heater/spray/PORV ladder,
     * the level PI, and the 17 % low-level cut are all instrument-actuated in the real plant,
     * so each takes its channel from drivers.indicated_* when the caller wires an instrument
     * layer — ABSENT means truth, which keeps every layer-local gate's fixture exactly what
     * it was. The CODE SAFETIES stay on TRUE pressure: spring-loaded metal has no instrument
     * in its loop, and that split is the whole TMI-relevant point — a lying pressure channel
     * can misdrive the heaters and the PORV, and can never hold a safety shut. Mass/energy
     * reconciliation, saturation properties and the emptied/solid regimes all stay on truth
     * (they are the vessel, not a reading of it). */
    var level_pct = 100 * pz.V_liq / V;
    var level_ctl = drivers.indicated_level_pct !== undefined ? drivers.indicated_level_pct
                                                              : level_pct;
    /* THE PROGRAM REFERENCE, off the LAGGED indicated Tavg (#516 item 10) — see
     * LEVEL.program_lag_s for the measurement and why a lag rather than a faster controller. */
    if (drivers.tavg_c !== undefined) {
      if (pz.tavgProg_c === undefined || !isFinite(pz.tavgProg_c)) pz.tavgProg_c = drivers.tavg_c;
      else if (dt > 0)
        pz.tavgProg_c += (dt / LEVEL.program_lag_s) * (drivers.tavg_c - pz.tavgProg_c);
    }
    var program_pct = 100 * (drivers.tavg_c !== undefined ? levelProgram(pz.tavgProg_c)
                                                          : GEOM.level_program_full);
    var levErr = program_pct - level_ctl;              /* positive = level LOW, charge more */
    /* ANTI-WINDUP: the integral's authority is capped at ±0.5 of demand (±150 %·s at this Ki)
     * — without the cap the startup transient wound it to the rail and the controller sat at
     * full charging with the level ABOVE program (measured, first closed-loop probe). The PI
     * "prevents the charging flow from reacting to small temporary level perturbations while
     * eliminating steady-state level errors" (WTSM 10.3) — a wound-up integral does neither. */
    pz.levErrInt = clip(pz.levErrInt + levErr * dt, -0.5 / LEVEL.ki_per_pct_s,
                                                     0.5 / LEVEL.ki_per_pct_s);
    var charging_demand = clip(LEVEL.demand_bias + LEVEL.kp_per_pct * levErr +
                               LEVEL.ki_per_pct_s * pz.levErrInt, 0, 1);
    if (!pz.lowLevelCut && level_ctl <= LEVEL.low_cut_pct) pz.lowLevelCut = true;
    else if (pz.lowLevelCut && level_ctl >= LEVEL.low_cut_restore_pct) pz.lowLevelCut = false;
    var backupOnLevel = levErr <= -LEVEL.backup_above_program_pct;   /* the +5 % anticipator */

    /* ---- 2. THE SOURCED CONTROL LADDER (proportional output only — see header). The error
     * is the CONTROL CHANNEL's — see the HR1 split note above. ---- */
    var P_ctl = drivers.indicated_pressure_mpa !== undefined ? drivers.indicated_pressure_mpa
                                                             : P;
    var err_psi = (P_ctl - pz.setpoint_mpa) * PSI;

    /* The proportional bank reads the LAGGED error (CONTROL.prop_filter_tau_s — the
     * derivation and the measured flip counts are on the constant). Old saves carry no
     * filter state and seed from the live error, which is the pre-filter plant exactly. */
    /* `== null` CATCHES BOTH undefined AND null, and the null is the one that matters: `pz` is
     * serialized WHOLE (pwr2_engine's snapshot `pz: pz`), a JSON round trip writes NaN out as
     * null, and `isFinite(null)` is TRUE (#555) — so a dead channel would seed a plausible
     * near-zero error instead of re-seeding from the plant. Was `=== undefined` while only the
     * heaters read this; since #755 item 13 the SPRAY reads it too, which is why it is worth
     * the word. */
    if (pz.errFiltPsi == null || !isFinite(pz.errFiltPsi)) pz.errFiltPsi = err_psi;
    pz.errFiltPsi += (err_psi - pz.errFiltPsi) *
                     clip(dt / Math.max(dt, CONTROL.prop_filter_tau_s), 0, 1);
    var prop = clip((CONTROL.prop_off_psi - pz.errFiltPsi) /
                    (CONTROL.prop_off_psi - CONTROL.prop_full_on_psi), 0, 1);
    /* The backup bistable reads the SAME lagged signal as the proportional bank: its 8 psi
     * hysteresis is 2.8 sigma of the raw channel noise (2.9 psi) but 11 sigma of the lagged
     * one, which is what lets a latched contactor near its threshold stay latched. THE SPRAY
     * BAND READS IT TOO since 2026-09-15 (#755 item 13 — see the ladder below); the PORV
     * auto-open is the one actuation that deliberately keeps the RAW error. That is not an
     * oversight and the reason is the DIFFERENCE IN KIND: the PORV is PROTECTION, not
     * modulation — it sits 75 psi above the spray's toe, nothing has ever reported it
     * cycling — it carries a 15 psi reseat deadband of its own, RELIEF.porv_reseat_psi = +85,
     * which is 5.2 sigma of the raw channel noise where the spray's toe had none —
     * and lagging it would trade a noise fix this valve does not need for ~2 s of delay on a
     * +100 psi excursion. A relief valve that answers late is a different risk from a spray
     * valve that chatters. */
    if (pz.errFiltPsi <= CONTROL.backup_on_psi || backupOnLevel) pz.backupOn = true;
    else if (pz.errFiltPsi >= CONTROL.backup_off_psi && !backupOnLevel) pz.backupOn = false;

    /* Heater shed: SI / no AC (sourced), uncovered heaters (D2 §25.3's emptied regime), or
     * the 17 % low-level cut (WTSM 10.3 — a heater in a steam environment is a damaged one).
     * THE LATCH (#507 wave 4, NUREG-0737 II.E.3.1 (7) + Ginna TS Bases B 3.4.9 — the old
     * engine's rising-edge shape): an SI signal or a LOOP sheds the banks off the emergency
     * buses, and the GRID coming back does not re-load them — an operator does, by touching
     * the heater control (the caller clears pz.shedLatch on its heater command). Old saves
     * carry no latch fields and land healthy-false, the pre-wave-4 plant exactly. */
    /* TWO INDEPENDENT ACTUATING SIGNALS, each with its OWN edge (#510 H-6). The old single
     * OR'd edge meant a LOOP arriving AFTER an SI (heaters re-loaded between) never shed —
     * the second signal found the OR already high and no edge fired; 157.8 kW rode the
     * diesels through the design-basis LOCA+LOOP order. NUREG-0737 II.E.3.1's shed is a
     * bus-loading action on SI-or-LOOP: each arrival is its own action. Old saves carry no
     * _siPrev/_loopPrev and land false — the next standing signal re-arms, conservative. */
    var siSig = !!drivers.si_active;
    var loopSig = drivers.ac_available === false || drivers.offsite_ok === false;
    if ((siSig && !pz._siPrev) || (loopSig && !pz._loopPrev)) pz.shedLatch = true;
    pz._siPrev = siSig;
    pz._loopPrev = loopSig;
    /* the LATCH is the shed (the old engine's reading of the clarification: the source
     * "explicitly contemplates loading the heaters while the SI signal still stands", so a
     * standing signal does not re-shed past the operator's re-load). ac_available stays a
     * DIRECT term — a dead bus is physics, not a loading choice. */
    pz.heatersShed = !!pz.shedLatch || drivers.ac_available === false || pz.emptied ||
                     pz.lowLevelCut;
    var heatFrac = drivers.heaters_manual !== undefined ? clip(drivers.heaters_manual, 0, 1)
                                                        : prop;
    /* drivers.heaters_failed (#507 wave 6): the FAILURE seat — bank elements dead, output 0
     * whatever the demand or the shed state. A third seat, deliberately distinct from the
     * operator's manual override and the shed latch: a failure is not a lineup, and clearing
     * it must not touch either (the #200 split). */
    /* ⚠ THE MANUAL DEMAND SPANS THE INSTALLED TOTAL; AUTO KEEPS THE SOURCED TWO-BANK LADDER
     * (#538, 2026-08-28). The operator's 0..1 used to address the PROPORTIONAL bank alone,
     * with the backup group bolted on at `heaters_manual === 1` — a strict float equality, so
     * 0.999 delivered 36.36 kW and 1.0 delivered 157.80, a 4.34x cliff across a 0.1-point
     * move. The shell publishes heater_power_pct against the TOTAL, and the board's percent
     * box is ONE widget doing both, so the readback was 23 % of what the operator typed and
     * its MANUAL button — which re-sends the readback as the new demand — walked the bank
     * down: measured 14.45 -> 3.36 -> 0.78 -> 0.18 -> 0.04 kW in four presses. The same
     * currency break made the automation's "bumpless" hand-back (pwr_control.js's pzr_pressure
     * disengage, whose own hint promises the heaters freeze at their current output) drop
     * 36.4 kW to 8.4 kW.
     * MANUAL is therefore fraction-of-total, delivered continuously. That continuity is a
     * DECLARED simplification and a small one: the sourced backup group is 60 discrete
     * heaters (WTSM 3.2 — 18 proportional/414 kW, 60 backup/1380 kW), so its real granularity
     * is ~1.7 % of the installed total. AUTO is untouched and stays prototypical: the
     * proportional bank modulates and the backup group is a latched contactor on the sourced
     * pressure/level signals (Ginna UFSAR ch7). */
    /* THE ENERGIZED BANK — the bus load, after the shed latch and the failure seat. This is
     * what the heater kW INDICATION reads, because a real heater indication is electrical. */
    var Q_ask_kW = (pz.heatersShed || drivers.heaters_failed) ? 0
                       : drivers.heaters_manual !== undefined
                         ? heatFrac * (HEATERS.prop_kW + HEATERS.backup_kW)
                         : prop * HEATERS.prop_kW + (pz.backupOn ? HEATERS.backup_kW : 0);
    /* STUCK ON (#576): a share of the heaters stays energized whatever the controller or the switch
     * asks; the rest still follows the demand. [sourced] the event: Ginna TS Bases B 3.4.12
     * (ML20339A221), first heat-input transient, "Inadvertent actuation of pressurizer heaters".
     * WHAT STILL TURNS THEM OFF. The switch and the pressure controller act through the control that
     * has stuck. The level cut and the shed act on the BREAKERS, upstream of it, so they win:
     *   the cut   WTSM 10.3 (ML11223A290, 10.3.4.1): at 17 % it "turns off all pressurizer heaters";
     *             that it is a breaker trip at Ginna, exam ML102320408, ER-INST.1: "IF PRZR low level
     *             heater cut out has occurred" ... "Reset PRZR heaters breakers as necessary".
     *   the shed  TS Bases B 3.4.9: both groups are fed from the 480 V safeguards buses and "are shed
     *             following a loss of offsite power or safety injection signal".
     *   [UNVERIFIED] no document in the corpus describes the heater contactor itself.
     * A dead element makes no heat however its control stands, so heaters_failed wins as well.
     * The demand is untouched (the #200 rule): clearing the failure gives back what was asked. */
    var stuckOn = clip(+drivers.heaters_stuck_on || 0, 0, 1);
    var Q_energized_kW = (stuckOn > 0 && !pz.heatersShed && !drivers.heaters_failed)
                       ? Q_ask_kW + stuckOn * (HEATERS.prop_kW + HEATERS.backup_kW - Q_ask_kW) : Q_ask_kW;

    /* ---- THE WETTED FRACTION (#573) — PHYSICS, ON TRUE LEVEL ------------------------------
     * A rod in steam cannot heat water. `level_pct` is the plant's own liquid volume; the 17 %
     * bistable a few lines above reads `level_ctl`, the INSTRUMENT. That is the same HR1 split
     * this file already makes for the pressure ladder, and it is what makes HE-3 expressible:
     * a stuck level transmitter fools the latch, and this term is then the only thing bounding
     * the damage.
     *
     * ⚠ THE DRY FRACTION DELIVERS NOTHING — a DECLARED simplification, not an oversight. A
     * direct-immersion element in steam does transfer some heat, but through a film
     * coefficient two orders down; it burns out rather than usefully heating the steam space.
     * Crediting it would be re-opening #334's deadhead by arithmetic. Note the energy block
     * below still has an `m_stm` branch for the heater — with this term that branch becomes
     * unreachable, which is exactly the point (HE-3: "#334's 2207-psi steam-heating deadhead
     * becomes unreachable").
     *
     * ⚠ IT IS A VOLUME FRACTION, because `level_pct` is. On a straight-sided vessel that is the
     * height fraction; on this one the heads make them differ, and the BOARD is what has to
     * agree — `comp_pressurizer.js` maps level to a drawn height by volume for that reason
     * (#473). Declared here so the two cannot be reconciled in opposite directions later. */
    var wetted = HEATERS.elev_top_pct > HEATERS.elev_bot_pct
      ? clip((level_pct - HEATERS.elev_bot_pct) /
             (HEATERS.elev_top_pct - HEATERS.elev_bot_pct), 0, 1)
      : (level_pct > HEATERS.elev_top_pct ? 1 : 0);

    /* ⚠ DELIVERED AND ENERGIZED ARE DIFFERENT NUMBERS AND THE SPLIT IS LOAD-BEARING (#573).
     * `Q_heat_kW` is what reaches the water — the energy balance below and
     * `run_pwr2_engine`'s closed energy audit both sum THIS. `Q_energized_kW` is what the
     * gauge reads, and `pwr2_engine` publishes THAT as `pzr_heater_kw`.
     *
     * DERATING THE PUBLISHED NUMBER WOULD RESURRECT #538 BY A NEW ROAD: the shell derives
     * `heater_power_pct` from the published kW and the board's MANUAL button re-sends that
     * readback as the new demand, so a partly-uncovered bank would walk the operator's demand
     * down on every press — the same walk (14.45 -> 0.04 kW in four presses) that #538 fixed
     * from the other end. The readback must stay an identity. */
    var Q_heat_kW = Q_energized_kW * wetted;

    /* THE SPRAY READS THE LAGGED ERROR, the same signal the proportional bank and the backup
     * bistable read *(OWNER RULING, 2026-09-15: "The pressurizer spray logic needs to be
     * adjusted so it doesn't rapidly cycle." — #755 item 13, ruled after three measured
     * options: lag the error, a reset differential, or leave it)*. It was RAW until this
     * change, and the constant's own comment named that as the omission. The PORV auto-open
     * below still reads RAW — see the bistable comment for why the two part company here. */
    var sprayAuto = clip((pz.errFiltPsi - CONTROL.spray_start_psi) /
                         (CONTROL.spray_full_psi - CONTROL.spray_start_psi), 0, 1);
    var sprayFrac = drivers.spray_manual !== undefined ? clip(drivers.spray_manual, 0, 1)
                                                       : sprayAuto;
    /* drivers.spray_stick (#507 wave 6): the porv_stick twin — a PHYSICAL valve latched
     * open regardless of the controller or the operator's demand, which keeps moving and
     * stays ineffective (writing the override into the demand is the #200 trap the old
     * engine's spray_stuck comment names). Still needs RCP head and steam to condense. */
    pz.sprayStuck = !!drivers.spray_stick;
    if (pz.sprayStuck) sprayFrac = 1;
    var askFrac = drivers.spray_manual !== undefined ? clip(drivers.spray_manual, 0, 1) : sprayAuto;
    /* THE PUMP'S HEAD, NOT THE FLOW (#537, #973): natural circulation and the RHR pumps both move
     * the loop with no head across the spray line. */
    var loopShare = loopSprayShare(sys);
    sprayFrac *= loopShare;
    /* what the charging pump can send instead, on the operator's demand only (see SPRAY) */
    var chgKgs = drivers.charging_kgs > 0 && isFinite(drivers.charging_h) ? drivers.charging_kgs : 0;
    var m_aux = drivers.spray_manual === undefined ? 0 : askFrac * (1 - loopShare) * chgKgs;
    if (pz.waterSolid) { sprayFrac = 0; m_aux = 0; }                /* no steam to condense */
    /* WHY NOTHING ARRIVES, for the board: '' whenever it is not asked for or something flows */
    var noFlow = askFrac <= 0.02 || sprayFrac > 0.005 || m_aux > 0 ? ''
               : pz.waterSolid ? 'solid' : drivers.spray_manual === undefined ? 'auto' : 'charging';

    /* ---- 3. RELIEF: controller PORV at +100 psi, mechanical safeties at 2500 psia. Both act
     * on their own (HR5: plant hardware) and are REPORTED for the caller to wire as a sink.
     *
     * THE TMI LEVERS (stage 2b, 2026-08-19; the stick became a LATCH 2026-08-25):
     *   drivers.porv_stick   ARMS the failure. It does NOTHING to a shut valve: the first lift
     *                        — the controller's own +100 psi lift or the operator's manual
     *                        open — latches ONE PORV open (pz.porvStuck), and from then on
     *                        neither the controller's reseat nor a manual close moves it. Only
     *                        clearing the failure releases the latch. TMI-2's valve was a
     *                        LEGITIMATE lift that never reseated, and that is the shape
     *                        *(OWNER DESIGN, 2026-08-25: "The PORV stuck failure injection should
     *                        work like a latch. it shouldnt just open the PORV, it shouldnt
     *                        activate until the PORV is opened. Once the PORV is opened, then the
     *                        failure injection can keep it opened.")*. Before this the injection
     *                        opened the valve itself, so the plant never had to lift it and the
     *                        pressure transient that lifts it was never part of the casualty.
     *                        Half the two-valve capacity, because one valve stuck is one valve.
     *   drivers.porv_manual  the operator's open demand. It opens a SEPARATE, larger valve (one
     *                        Ginna PORV, RELIEF.auto_area_frac's note); closing it shuts that
     *                        one, and a small valve it latched stays stuck. Was routed through the stick
     *                        lever until 2026-08-25, which is why "open PORV" used to be a
     *                        failure injection.
     *   drivers.block_valve  the motor-operated isolation upstream of the PORVs — the operator
     *                        action that ENDED the TMI-2 loss (closed at 142 min). One combined
     *                        valve for the pair, declared (Ginna has one per PORV). Default
     *                        OPEN; closing it zeroes PORV discharge, stuck or commanded, and
     *                        never touches the code safeties, which have no isolation by design.
     * The stick is a FAILURE STATE, not an extra command path: the controller logic above runs
     * untouched, so an un-stuck PORV still cycles on its own ladder. */
    /* LTOP (#854; RELIEF.ltop_* carries the sources). AUTOMATIC, NO SWITCH — *(OWNER RULING,
     * 2026-12-11: "854 = A.")*, option A of the #854 report: automatic arming, no operator switch.
     * THE ARMING LOGIC (#952, 2026-12-16): ARMED WHENEVER THE PLANT IS COLD, from any initial
     *   condition, bubble or solid; DISARMED above 323 F (the 1 F band UNVERIFIED).
     *   [sourced] Ginna TS Bases B 3.4.12, Rev 101 (ML20339A221), APPLICABILITY: "This LCO is
     *     applicable in MODE 4 when any RCS cold leg temperature is less than or equal to the LTOP
     *     enable temperature specified in the PTLR or the RHR system is in the RHR operating mode,
     *     in MODE 5 when the SG primary system manway and pressurizer manway are closed and secured
     *     in position, and in MODE 6 when the reactor vessel head is on"; LCO a.: "A PORV is
     *     OPERABLE for LTOP when its block valve is open, its lift setpoint is set to the limit
     *     required by the PTLR"; B 3.4.11: "The PORV setpoint is reduced for LTOP in MODES 4, 5,
     *     and 6 with the reactor vessel head in place." No bubble or water-solid exception.
     *   ML17264B045 §2 (INHERITED quote): the PORVs "are reset to a low setpoint, whenever the
     *     reactor coolant system temperature is less than 322°F."
     *   SUPERSEDED: the 1991 Westinghouse description (ML17262A378 §1.2, INHERITED quote) that "After
     *     the steam bubble is formed and the pressurizer water level is at its normal value for
     *     no-load operation, the LTOPS is disarmed" — the pre-#952 bubble-draw disarm. It left a
     *     cold boot with a bubble unprotected: heaters on during the Part 1 heat-up took the plant
     *     to 666 psia at 207.6 F and 1,615 psia at 321.5 F with the PORV shut (MEASURED, #952).
     *   Water-solid and the shell's manway/head states are not separate inputs: the model has no
     *     open-manway or head-off state, so the TS's MODE 5/6 conditions are always met cold.
     * THE TEMPERATURE IS 2-OF-2 (cold leg AND hot leg channels both at or below 322 F) — DECLARED,
     *   UNVERIFIED: NUREG-1431 B 3.4.12 auctioneers the LOWEST temperature for the setpoint, and a
     *   real plant arms by an operator act, so one failed-low RTD at power cannot arm it there.
     *   Automatic arming has no operator in the loop; on one channel a stuck-cold Tcold at full
     *   power armed it, lifted the PORV at 2236 psia and held it open to a safety injection
     *   (critic probe, #854 round 1). Thot runs ~25-60 F above Tcold at power and equals it cold.
     *   THE MIRROR, ACCEPTED (critic round 2): max(Tcold, Thot) means ONE RTD failed HIGH on a cold
     *   solid plant BLOCKS arming — that plant then relieves only at setpoint + 100 psi, the
     *   pre-#854 plant. Chosen over the round-1 defect because failing open at power is a LOCA
     *   and failing to arm cold is the condition the real plant's alarms and TS surveillances
     *   (SR 3.4.12.6 COT) exist to catch. Level no longer enters the arming (#952).
     * With no temperature channel at all, never armed (a layer-local fixture is the pre-LTOP
     * plant). Old saves carry none of the three fields and start disarmed with no edge, then
     * arm by the rules above. */
    ltopArmState(pz, drivers, level_ctl);
    var ltopLift = pz.ltopArmed && P_ctl >= RELIEF.ltop_open_mpa;
    var ltopHold = pz.ltopArmed && P_ctl > RELIEF.ltop_reseat_mpa;
    if (!pz.porvOpen && (err_psi >= CONTROL.porv_open_psi || ltopLift)) pz.porvOpen = true;
    else if (pz.porvOpen && err_psi <= RELIEF.porv_reseat_psi && !ltopHold) pz.porvOpen = false;
    /* `safetyLifts` counts the openings, so a lift shorter than a rendered frame still reaches the board: a solid
     * pressurizer lifts for 0.3 s every 14.5 s (MEASURED, TMI start, block valve shut at 20 min), and at 60x one frame
     * holds 10 steps. Display only; nothing in the physics reads it. Old saves lack it: `|| 0`. */
    if (!pz.safetyOpen && P >= RELIEF.safety_open_mpa) { pz.safetyOpen = true; pz.safetyLifts = (pz.safetyLifts || 0) + 1; }
    else if (pz.safetyOpen && P <= RELIEF.safety_open_mpa * RELIEF.safety_reseat_frac) {
      pz.safetyOpen = false;
    }
    pz.porvManual = !!drivers.porv_manual;
    var stickArmed = !!drivers.porv_stick;
    if (!stickArmed) pz.porvStuck = false;                       /* the clear is the only release */
    else if (pz.porvOpen || pz.porvManual) pz.porvStuck = true;  /* the first lift latches it */
    if (drivers.block_valve !== undefined) pz.blockOpen = !!drivers.block_valve;
    /* THE STUCK FRACTION (#408 ruled 2026-08-06, wired here 2026-11-13): a numeric
     * `drivers.porv_stick` is how far open the disc stuck, 0..1 of ONE valve's area. A manual
     * open is a whole valve; so is a boolean stick. Live while armed, so the slider moves it. */
    var stuckFrac = typeof drivers.porv_stick === 'number'
      ? (drivers.porv_stick > 1 ? 1 : (drivers.porv_stick > 0 ? drivers.porv_stick : 0)) : 1;
    /* WHAT THE VESSEL OFFERS THE VALVES: steam from the steam region at ITS enthalpy
     * (superheated when it is); a SOLID vessel offers liquid from the pool — TMI's regime for
     * 95 % of the ride (measured 2026-08-26), where the same valve passes flashing water at
     * 2-4x the steam mass flux (criticalFlux). */
    var relief_h = reliefH(pz, hg), fromSteam = reliefFromSteam(pz);
    /* THE FLOW IS AREA x CHOKED FLUX (#515 Build 2): each valve's effective area comes from its
     * rating through the same law (reliefAreas), so it passes less below the rating pressure —
     * and 2-4x more when the vessel is solid and it passes water. The automatic pair and the
     * operator's valve are separate and add (#933); the block valve isolates both. */
    var A = reliefAreas();
    var A_porv = !pz.blockOpen ? 0 :
      (pz.porvOpen ? A.auto_m2 : (pz.porvStuck ? stuckArea(A, stuckFrac) : 0)) +
      (pz.porvManual ? A.manual_m2 : 0);
    var G_relief = (A_porv > 0 || pz.safetyOpen) ? criticalFlux(relief_h, P) : 0;
    var porv_kgs = A_porv * G_relief;
    var relief_kgs = porv_kgs + (pz.safetyOpen ? A.safety_m2 * G_relief : 0);

    /* ---- 3b. THE TAILPIPE — the TMI indication. A pipe-metal temperature: heats toward the
     * discharge steam's own T_sat while the PORV passes, cools toward ambient when it does not
     * — SLOWLY, which is the deceptive half: TMI-2's operators read a hot tailpipe as "always
     * hot" because it had been passing for years of small lifts. Both taus [open]; the
     * asymmetry (fast heat, slow cool) is the physical claim, not the numbers. */
    if (porv_kgs > 0) {
      pz.T_tail_c += dt * (W.T_sat(P) - pz.T_tail_c) / RELIEF.tail_tau_heat_s;
    } else {
      var amb = drivers.ambient_c === undefined ? 50 : drivers.ambient_c;
      pz.T_tail_c += dt * (amb - pz.T_tail_c) / RELIEF.tail_tau_cool_s;
    }

    /* ---- 4. ENERGY BY REGION. Heaters into the BOTTOM of the liquid (WTSM 3.2: "located in
     * the lower portion of the pressurizer vessel") — the stratified layer if there is one,
     * else the pool; a bottom layer that reaches saturation MERGES into the pool and boils
     * through 1a. Spray CONDENSES STEAM into the pool: m_spray·(h_f − h_cold) of steam
     * enthalpy above h_f is absorbed by the spray water, and that much steam mass becomes pool
     * liquid at h_f (efficiency 1, [declared]); the spray water's own mass stays in the loop.
     * Relief leaves from the steam region at ITS enthalpy (superheated when it is); a solid
     * vessel relieves liquid from the pool. ---- */
    if (Q_heat_kW > 0) {
      var dHh = Q_heat_kW * dt;
      /* ⚠ A BOTTOM LAYER CANNOT STAND HOTTER THAN THE WATER ABOVE IT (#888). With a steam space
       * the pool is saturated and the layer merges on reaching it, so the order never inverts.
       * A WATER-SOLID pool is subcooled, and the layer used to take the whole bank alone:
       * MEASURED on a heatup whose accumulators had filled the vessel, 1,504 kg at 1480 kJ/kg
       * under 1,571 kg at 1015 — 620 degF (327 degC) water under 452 degF (233 degC) — until the
       * layer touched saturation and the whole of it merged in one step. Equal-enthalpy mixing
       * of water that far apart loses 0.105 m3 of 4.176; in a solid vessel that is 4.75 MPa
       * (689 psi) in 0.02 s, and the solve lost its root. Hot water under cold overturns, so from
       * the level point on, the heat goes into all of it (and step 1d mixes what is inverted). */
      if (pz.m_sub > STRATIFY.m_liq_floor_kg && invertedSolid(pz)) {
        pz.h_sub += dHh / (pz.m_sub + pz.m_sat); pz.h_sat += dHh / (pz.m_sub + pz.m_sat);
      }
      else if (pz.m_sub > STRATIFY.m_liq_floor_kg) pz.h_sub += dHh / pz.m_sub;
      else if (pz.m_sat > 0) pz.h_sat += dHh / pz.m_sat;
      else if (pz.m_stm > 0) pz.h_stm += dHh / pz.m_stm;
    }
    /* ---- THE SHELL'S METAL (#587) ------------------------------------------------------------
     * ⚠ ONCE PER STEP, OUTSIDE THE PRESSURE SOLVE — the same rule Layer 2's `stepWall` states
     * for itself. `seatMass(P)` is called ~11x inside Layer 2's bisection and the wall does not
     * depend on the candidate pressure; evaluating it there would be paid eleven times for
     * nothing, and #514's whole point was that this hot path is measured.
     *
     * SLICES BY HEIGHT since 2026-12-23 (`stepShell`). One chain for the whole shell, weighted by
     * level and inert beside the saturated pool, cooled far too slowly: MEASURED on the cooldown
     * walkthrough, all of it still 230 degF (128 degC) above saturation when the spray went shut. */
    var made = { boil: 0, loss: 0 },
        T_air = typeof drivers.vessel_air_c === 'number' && isFinite(drivers.vessel_air_c) ? drivers.vessel_air_c : AMBIENT.air_default_c,
        Q_wall_kW = pz.wall ? stepShell(pz, P, hf, hg, dt, made, T_air) : 0;
    boil_kgs += made.boil;
    /* ---- 1d. THE LAYER MIXES (STRATIFY.tau_mix_s, declared). Mass moves from the bottom layer
     * into the pool at its own enthalpy — energy conserved exactly; the pool, now subcooled,
     * re-saturates by condensing steam through 1c's interface term (the sourced "pressure
     * reduction"), and the heater ladder answers it. A water-solid vessel has nothing to
     * condense, and a COLD layer under warmer water is left as it was; a HOT one under colder
     * water overturns at the same rate (#888). ---- */
    var mix_kgs = 0, tauMix = STRATIFY.tau_mix_s;
    if (isFinite(tauMix) && tauMix > 0 && pz.m_sub > 0 && pz.m_sat > 0 &&
        (!pz.waterSolid || invertedSolid(pz))) {
      var dmx = pz.m_sub * Math.min(1, dt / tauMix);
      addPool(pz, dmx, pz.h_sub); pz.m_sub -= dmx; mix_kgs = dmx / dt;
    }
    if (pz.m_sub > 0 && pz.h_sub >= hf && !invertedSolid(pz)) {
      addPool(pz, pz.m_sub, pz.h_sub); pz.m_sub = 0;
    }
    var Q_spray_kW = 0, m_spray = sprayFrac * SPRAY.max_kgs;
    if (m_spray > 0) {
      var h_cold = nodeH(sys, 'cold_leg');
      if (h_cold !== undefined && h_cold < hf) {
        Q_spray_kW = m_spray * (hf - h_cold);              /* condensing duty */
      }
    }
    /* the continuous bypass (#767): pump head and a steam space, not the lever */
    var m_byp = pz.waterSolid || sys.pumpTripped === true ? 0 : SPRAY.max_kgs * SPRAY.bypass_frac, Q_byp_kW = 0;
    if (m_byp > 0) {
      var h_cb = nodeH(sys, 'cold_leg');
      if (h_cb !== undefined && h_cb < hf) Q_byp_kW = m_byp * (hf - h_cb);
      Q_spray_kW += Q_byp_kW;
    }
    /* CHARGING WATER JOINS THE POOL (#973): mass and all, at the steam's cost of heating it to h_f.
     * The mirror of the relief debit: the engine books the same mass at the hot leg's own enthalpy
     * next step and takes it off the charging stream, so it is counted once. */
    var Q_aux_kW = 0;
    if (m_aux > 0 && pz.m_stm > 0) {
      Q_aux_kW = Math.max(0, m_aux * (hf - drivers.charging_h));
      var dmA = Math.min(Q_aux_kW * dt / Math.max(pz.h_stm - hf, 1), pz.m_stm);
      addPool(pz, m_aux * dt + dmA, (m_aux * dt * drivers.charging_h + dmA * pz.h_stm) / (m_aux * dt + dmA));
      pz.m_stm -= dmA;
    } else m_aux = 0;
    /* THE DUTY IS A TRANSFER TO THE LOOP, NOT A SINK (#857). The spray is cold-leg water; the steam
     * heats it to h_f, and it leaves by the surge line, so the loop gains what the steam lost,
     * m_spray (h_f - h_cold). Its mass never left the loop's ledger here (declared), so only the heat
     * is handed over: `spray_heat_to_loop_kW`, which the engine lands on the hot leg next step, like
     * the outsurge heat. Not back into this vessel: the pool is saturated and would boil again what
     * the spray condensed. Published only when debited (no steam, no debit). */
    var spray_cond_kgs = 0, spray_to_loop_kW = 0;
    if (Q_spray_kW > 0 && pz.m_stm > 0) {
      spray_to_loop_kW = Q_spray_kW;
      var dmS = Math.min(Q_spray_kW * dt / Math.max(pz.h_stm - hf, 1), pz.m_stm);
      var Hgain = dmS * pz.h_stm - Q_spray_kW * dt;         /* = dmS·h_f unless steam ran out */
      pz.m_stm -= dmS;
      if (pz.m_sat + dmS > 0) {
        pz.h_sat = (pz.m_sat * pz.h_sat + Hgain) / (pz.m_sat + dmS); pz.m_sat += dmS;
      }
      spray_cond_kgs = dmS / dt;
    }
    if (relief_kgs > 0) {                                  /* relief_h was fixed in step 3 */
      var dmR = relief_kgs * dt;
      if (fromSteam) pz.m_stm = Math.max(0, pz.m_stm - dmR);
      else if (pz.m_sat > 0) pz.m_sat = Math.max(0, pz.m_sat - dmR);
      else if (pz.m_sub > 0) pz.m_sub = Math.max(0, pz.m_sub - dmR);
    }

    /* ---- 5. THE REGIMES, THE LEVEL, THE FREEZE (D2 §25.3: transitions, not clips). ---- */
    /* THE LAST STEAM MERGES ONLY INTO A POOL THAT CAN CARRY IT. A pool under saturation takes the
     * remnant's heat and condenses it, so its room vanishes: MEASURED on a 14 % steam line break,
     * 0.51 kg of steam (1 % of the vessel) over a pool 49 kJ/kg short of boiling took pressure from
     * 475.8 to 391.6 psia (3.28 to 2.70 MPa) in one 0.02 s step. Such a remnant stays steam, and
     * 1c condenses it at the interface rate. `V_lost` is the room the merge would destroy. */
    var V_lost = pz.m_stm > 0 && pz.m_sat > 0 ?
      Math.min(1, Math.max(0, pz.m_sat * (hf - pz.h_sat)) / (pz.m_stm * hfg)) * pz.m_stm / RHO(pz.h_stm, P) : 0;
    if (pz.m_stm <= STRATIFY.m_stm_floor_kg && V_lost <= STRATIFY.v_merge_lost_frac * V) {
      if (pz.m_stm > 0) { addPool(pz, pz.m_stm, pz.h_stm); pz.m_stm = 0; }
    }
    var m_liq = pz.m_sub + pz.m_sat;
    pz.emptied = m_liq <= STRATIFY.m_liq_floor_kg;
    /* LIQUID volume: the vapour a merged pool carries as a mixture is not level (#856) */
    var xPool = pz.m_sat > 0 ? clip((pz.h_sat - hf) / hfg, 0, 1) : 0;
    var V_liq = (pz.m_sub > 0 ? pz.m_sub / RHO(pz.h_sub, P) : 0) +
                (pz.m_sat > 0 ? pz.m_sat * (1 - xPool) / RHO(Math.min(pz.h_sat, hf), P) : 0);
    pz.V_liq = clip(V_liq, 0, V);
    var hHi = W.h_v(W.LIMITS.TV_MAX, P);                   /* the envelope ceiling, once a step */
    if (pz.m_stm > 0 && pz.h_stm > hHi) pz.h_stm = hHi;
    if (pz.m_stm > 0 && pz.h_stm < hg) pz.h_stm = hg;      /* the interface cannot undercool steam */
    /* what the NEXT insurge arrives at: the hot leg's enthalpy now (one-step lag, the house
     * convention) — this is what makes the bottom layer stratified rather than saturated */
    pz.h_fill = h_hot !== undefined ? h_hot : hf;
    pz.hot_kg = hotLegCanGive(sys, P, dt);                 /* and how much of it there is (seatMass) */
    freeze(pz, P);

    return {
      P: P,
      level_frac: pz.V_liq / V,
      level_pct: 100 * pz.V_liq / V,
      m_pzr: pz.m_pzr,
      surge_kgs: surge_kgs,
      surge_heat_kW: surge_heat_kW,
      sub_mix_kgs: mix_kgs,             /* the stratified layer mixing into the pool (1d) */
      /* DELIVERED into the water (energized x wetted) — the number the energy balance uses and
       * the one `run_pwr2_engine`'s closed audit sums. NOT the gauge; see the split above. */
      heater_kW: Q_heat_kW,
      /* THE SHELL (#587). Reported as the EFFECT — kW into the water, positive when the metal
       * is giving heat back — plus the inner lump's temperature, because a wall that is not
       * tracking its fluid is the failure mode a heat number alone cannot show. */
      wall_kW: Q_wall_kW,
      wall_T_inner_c: pz.wall ? pz.wall.T[0] : undefined,                     /* the bottom slice */
      wall_T_top_c: pz.wall ? pz.wall.T[pz.wall.nb - 1] : undefined,          /* the top one, in steam */
      wall_T_outer_c: pz.wall ? pz.wall.T[pz.wall.n - 1] : undefined,
      /* THE BUS LOAD, un-derated — what an electrical kW indication reads, and what the shell
       * publishes so #538's readback round trip stays an identity on an uncovered bank. */
      heater_energized_kW: Q_energized_kW,
      heater_ask_kW: Q_ask_kW,            /* what the switch or the controller asks for (#576) */
      heaters_stuck_frac: stuckOn,
      /* the fraction of the bank under water, for the gate and for the board's drawing (#473) */
      heater_wetted_frac: wetted,
      heater_frac: heatFrac,
      backup_on: pz.backupOn,
      heaters_shed: pz.heatersShed,
      spray_frac: sprayFrac + m_aux / SPRAY.max_kgs,   /* DELIVERED, both sources, of full loop spray */
      spray_source: m_aux > sprayFrac * SPRAY.max_kgs ? 'charging' : sprayFrac > 0 ? 'loop' : '',
      spray_no_flow: noFlow,
      /* THE DEMAND, SEPARATE FROM THE DELIVERY (#564 item 1). What the operator (or, in AUTO,
       * the controller) is ASKING FOR, before the physical gates below it — the stuck-valve
       * override, water-solid, and the RCP head gate when it is enforced. The module has always
       * kept the split internally; nothing published it, so the board read `spray_frac` twice —
       * once as the operator's own demand box and once as the `asked` half of the SPRAY FLOW
       * readout's "demanded and not arriving" amber, which made that amber an identity that is
       * always zero. Deliberately NOT touched by `spray_stick`: writing an override into a
       * demand is the #200 trap this file's own comment three lines up names. */
      spray_demand_frac: drivers.spray_manual !== undefined
                         ? clip(drivers.spray_manual, 0, 1) : sprayAuto,
      spray_stuck: pz.sprayStuck === true,
      spray_kgs: m_spray,
      spray_duty_kW: Q_spray_kW,          /* loop water's condensing duty, bypass included */
      bypass_spray_kgs: m_byp,            /* #767: past the valve, not through it */
      bypass_spray_duty_kW: Q_byp_kW,
      ambient_loss_kW: made.loss,         /* #855: out through the insulation, leaves the plant */
      spray_heat_to_loop_kW: spray_to_loop_kW,   /* #857: what was debited, for the hot leg */
      aux_spray_kgs: m_aux,
      aux_spray_duty_kW: Q_aux_kW,
      porv_open: pz.porvOpen || ((pz.porvStuck || pz.porvManual) && pz.blockOpen),
      porv_stuck: pz.porvStuck,                /* LATCHED — armed and lifted, not merely armed */
      porv_stick_armed: stickArmed,
      porv_manual: pz.porvManual,
      ltop_armed: pz.ltopArmed === true,       /* #854: the low setpoint is the live lift point */
      ltop_lift: pz.ltopArmed === true && pz.porvOpen === true,   /* the CONTROLLER's demand while armed (not porvManual) */
      ltop_setpoint_mpa: RELIEF.ltop_open_mpa,
      block_valve_open: pz.blockOpen,
      tailpipe_temp_c: pz.T_tail_c,
      safety_open: pz.safetyOpen,
      relief_kgs: relief_kgs,
      relief_h: relief_h,
      water_solid: pz.waterSolid,
      emptied: pz.emptied,
      hi_level_trip: pz.V_liq / V >= GEOM.hi_level_trip_frac,
      err_psi: err_psi,
      /* the level control system (WTSM 10.3) */
      level_program_pct: program_pct,
      charging_demand: charging_demand,
      letdown_isolated: pz.lowLevelCut,
      low_level_cut: pz.lowLevelCut,
      level_hi_alarm: level_pct >= LEVEL.hi_alarm_pct,
      /* the two regions (2026-08-25) */
      m_stm_kg: pz.m_stm,
      m_liq_kg: m_liq,
      steam_superheat_kJkg: pz.m_stm > 0 ? Math.max(0, pz.h_stm - hg) : 0,
      pool_subcool_kJkg: pz.m_sat > 0 ? Math.max(0, hf - pz.h_sat) : 0,
      cond_kgs: cond_kgs,
      boil_kgs: boil_kgs,
      rain_kgs: rain_kgs,
      spray_cond_kgs: spray_cond_kgs
    };
  }

  /* loopSprayShare(sys) -> 0..1, the share of rated spray flow the coolant pump can drive (#973).
   * Head goes as speed squared and flow as the root of head, so this is the rotor's speed over
   * rated: exactly 1 at rated, exactly 0 at rest. Absent a rotor (a layer fixture), the breaker. */
  function loopSprayShare(sys) {
    if (sys.omega === undefined) return sys.pumpTripped === true ? 0 : 1;
    return clip(sys.omega / RD.sources.PUMP.w_rated, 0, 1);
  }
  function nodeH(sys, id) {
    for (var i = 0; i < sys.nodes.length; i++) {
      if (sys.nodes[i].id === id) return sys.nodes[i].h;
    }
    return undefined;
  }
  /* what the hot leg holds now, plus what the ring's last flows bring it in a step, kg. Undefined (no limit) with no ring and
   * above half inventory: a full loop feeds the hot leg from behind inside the step, and a limit there has nowhere to put
   * the water (MEASURED: a vessel drained by hand at full power froze the plant). */
  function hotLegCanGive(sys, P, dt) {
    var f = sys.junctionFlow, n = null;
    for (var i = 0; i < sys.nodes.length; i++) if (sys.nodes[i].id === 'hot_leg') n = sys.nodes[i];
    if (!n || !f || f.hot_leg === undefined || !sys.halfEmpty) return undefined;
    return n.V * RHO(n.h, P) + dt * (Math.max(0, f.upper_plenum || 0) + Math.max(0, -f.hot_leg));
  }
  function clip(x, a, b) { return x < a ? a : (x > b ? b : x); }

  /* idleHeaterFrac(P) -> 0..1 of the INSTALLED bank (the MANUAL currency, #538): the demand that
   * holds a cold plant's pressure by hand. The cold initial conditions boot on it (#865). It pays
   * the heat loss plus what the surge line carries off: level control moves water in and out, and what
   * leaves is the water the heaters warmed (#884). SET BY THE FULL STACK (its charging control trims more
   * than the engine alone): cold shutdown over 24 h, 362.6 psia -> 242.0 at 2.0 kW, 289.0 at 3.5, 313.3 at
   * 4.2, which is the 2 psi/h it had before the vessel lost heat (311.0). */
  var SURGE_IDLE_kW = 4.2;
  function idleHeaterFrac(P) {
    return clip((AMBIENT.UA_kW_per_K * (W.T_sat(P) - AMBIENT.air_default_c) + SURGE_IDLE_kW) /
                (HEATERS.prop_kW + HEATERS.backup_kW), 0, 1);
  }

  root.RD.pwr2.pressurizer = {
    idleHeaterFrac: idleHeaterFrac, AMBIENT: AMBIENT,
    GEOM: GEOM, HEATERS: HEATERS, SPRAY: SPRAY, WALL: WALL, CONTROL: CONTROL, RELIEF: RELIEF, LEVEL: LEVEL,
    STRATIFY: STRATIFY,
    createPressurizer: createPressurizer,
    migrateState: migrateState,
    extraMassFn: extraMassFn,
    seatMass: seatMass,
    criticalFlux: criticalFlux,
    reliefAreas: reliefAreas, stuckPorvFlow: stuckPorvFlow,
    stepPressurizer: stepPressurizer, loopSprayShare: loopSprayShare, nodeH: nodeH,
    levelProgram: levelProgram,
    _satSplit: satSplit
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
