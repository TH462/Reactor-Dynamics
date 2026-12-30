/* pwr2_protection.js — Layer 5: THE REACTOR PROTECTION SYSTEM. (#479)
 *
 * PWR2 could model a core that destroys itself before it could model the system that stops that
 * happening. Measured consequence, recorded in `pwr2_true_state.js` since the shim was written:
 * **a full load rejection is ridden out on relief at ~67 % power where a real plant scrams.** So
 * every casualty this engine can produce started from an UNSCRAMMED plant, which is the wrong
 * initial condition for all of them.
 *
 * ---------------------------------------------------------------------------------------
 * ⚠ WHAT THIS FILE DOES AND DOES NOT DO — the Hard Rule 5 line, drawn where `pwr2_relief.js`
 * draws it.
 *
 * The reactor protection system is AUTOMATIC PLANT HARDWARE, not an operator action, so it acts
 * on its own the way a safety valve lifts on pressure — `pwr2_relief.js` models exactly that split
 * already: its SAFETY valves lift by themselves, while its DUMP takes a demand from the caller
 * because a dump position is a control-layer decision.
 *
 * So this file **evaluates the sourced trip functions against plant state, applies each function's
 * sourced time delay, and LATCHES**. What it does NOT do is move anything:
 *
 *   - it does not insert the rods. It reports `reactor_trip`; the caller drives `rodGroups`.
 *   - it does not start a pump, shut a valve, or isolate anything. It reports `si` and the caller
 *     lines up `pwr2_eccs` / `pwr2_afw`, exactly as those two files' own headers require.
 *
 * That split is the same shape as `pwr2_afw.js` returning a kg/s the caller must add to
 * `drivers.feed`. **A trip reported and not acted on is a WIRING GAP, and it is visible** — the
 * shim will show `scrammed` true while power stays up.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCED — Ginna UFSAR ch15 (ML20339A101) **Table 15.0-6, "Summary of RPS and ESFAS Functions
 * Actuated"**, which gives a setpoint AND an analysis delay for each function. Verbatim rows:
 *
 *     High-Pressurizer Pressure Reactor Trip .................. 2425 psia      2.0 s
 *     Low-Pressurizer Pressure Reactor Trip .................. 1775 psia      2.0 s
 *     Power-Range High Neutron Flux Reactor Trip (Low) ....... 35 %           0.5 s
 *     Power-Range High Neutron Flux Reactor Trip (High) ...... 115 %          0.5 s
 *     Low RCL Flow Reactor Trip .............................. 87 %           1.0 s
 *     Low-Pressurizer Pressure Safety Injection .............. 1715.0 psia
 *     Low Steam Pressure Safety Injection .................... 327.7 psia (lead/lag=12/2)  2.0 s
 *     High-High Steam Flow Setpoint .......................... 155 % of nominal            2.0 s
 *
 * ⚠ THE LAST ROW IS NOT A SAFETY INJECTION (2026-12-14, TUNING_LOG develop-n). The table lists
 * it among the ESFAS functions; what it DOES is Ginna TS Bases B 3.3.2 (ML20339A221) Function 4e,
 * verbatim: "e. Steam Line Isolation-High High Steam Flow Coincident With Safety Injection. This
 * Function provides closure of the MSIVs during a large steam line break to maintain at least one
 * unfaulted SG as a heat sink for the reactor, and to limit the mass and energy release to
 * containment." ... "The main steam lines isolate only if the high-high steam flow signal occurs
 * coincident with an SI signal." What starts SI on a steam line break is Function 1 — 1d
 * Pressurizer Pressure-Low and 1e Steam Line Pressure-Low both name "SLB"; high-high steam flow
 * is not in Function 1. The row ran as an SI initiator until 2026-12-14: MEASURED, one steam-flow
 * channel failed high started SI and tripped the reactor at 2.1 s from hot full power and hot
 * zero power. It is now kind 'msli' — its own kind, the 'fwi'/'cse' precedent — and its only
 * consequence is `msli_steam_flow`, a live coincidence of the tripped bistable with the SI LATCH.
 * 1-of-2 per steam line ("one-out-of-two logic") collapses to the one lumped channel here.
 *
 * The high-flux HIGH setting appears twice in the table: "115%" in the 15.4.2 row (RCCA
 * withdrawal at power) and "118% (high setting)" in the 15.4.5 row (RCCA ejection). **115 % is
 * used (2026-09-27, #808), and the split is NOT an OCR artifact** -- an earlier version of this
 * header said it was, and ran 118 %. The UFSAR states the split on purpose, §15.4.5 item H
 * (lines 6315-6316 of the on-disk copy): "A high neutron flux setpoint of 118% is used which is
 * conservative compared to the 115% setpoint required by the rod withdrawal at power analysis."
 * So 118 % is a deliberately conservative bound for the ejection analysis alone. The general
 * value is 115 %: Ginna TS Bases B 3.4.4 (ML20339A221), "The value for the accident analysis
 * setpoint of the nuclear overpower (high flux) trip is 115%", and UFSAR Table 15.0-8 gives
 * 115 % of rated as the "Maximum overpower trip point per uncertainty analysis" over a NOMINAL
 * setpoint of 108 %. This engine uses ANALYSIS values throughout (the 1775 psia row is
 * also "safety analysis value"), so 115 % is the consistent choice, not 108 %.
 *
 * ---------------------------------------------------------------------------------------
 * ⚠ WHAT IS DELIBERATELY NOT BUILT, AND WHY. Each of these is a REAL protection function that a
 * consumer might expect; every one is absent for a reason, not an oversight.
 *
 * **OVERTEMPERATURE ΔT AND OVERPOWER ΔT — the most important omission, and the best-evidenced.**
 * These are the DNBR protection and they are what a real plant trips on first in most transients.
 * The corpus has BOTH halves and they cannot be joined:
 *
 *   - Ginna UFSAR ch15 Table 15.0-7 gives the CONSTANTS: K1 1.30, K2 0.00093/psi, K3 0.0185/degF,
 *     K4 1.15, K5 0.0014/degF, K6 0.00/degF, T' 564.6-576.0 degF, P' 2250 psia.
 *   - NUREG-1431 Rev 4 Vol 1 (ML12100A222) Table 3.3.1-1 Note 1 gives the EQUATION — and every
 *     single constant in it is a bracketed placeholder, *"These values denoted with [*] are
 *     specified in the COLR"*. The transfer-function structure is also OCR-scrambled on that page.
 *
 * **And the two documents TRANSPOSE THE UNITS on the symbols.** NUREG-1431 has `K2 [*]/degF` and
 * `K3 [*]/psig`; Ginna has K2 in /psi and K3 in /degF. So mapping Ginna's constants onto
 * NUREG-1431's equation requires guessing which symbol carries which term — an inference across
 * two documents that disagree, on a page one of them has already mangled. That is the bracketed-
 * placeholder trap and the OCR-column trap at the same time. **Having the constants is not having
 * the equation.** Left out rather than assembled; an evidence pass owes the plant-specific
 * Technical Specification table.
 *
 * **LOW-LOW STEAM GENERATOR WATER LEVEL — BUILT (2026-08-20, owner ruling this session).** This
 * paragraph used to declare the level trips "not buildable" because `pwr2_true_state.js` had no
 * gauge — a premise that EXPIRED when Option B stage B1 adopted the sourced `sg_mass_map`
 * geometry and the shim started emitting a real `sg_level_pct`. (The premise-ages-independently
 * trap, #460's lesson, caught standing in this file's own header.) The lo-lo function is ONE
 * bistable with TWO consumers [sourced] — Ginna TS Bases B 3.3.1 Function 13 (ML20339A221): the
 * trip Function "also performs the Engineered Safety Feature Actuation System (ESFAS) function
 * of starting the AFW pumps on low low SG level." See the SGLL block below for the
 * setpoint/delay sourcing. HIGH-HIGH level (P-14 class: feedwater regulator closure + turbine
 * trip) — BUILT with the feed train (2026-08-21), which gave the plant the regulating valve
 * the function closes; the kind-'fwi' row and its own `fwi` latch below.
 *
 * **RCP UNDERVOLTAGE AND UNDERFREQUENCY** (57 Hz sourced). NOT BUILT — and the reason has
 * moved (#510 batch 2, was "no electrical model exists"): the two-bus electrical model has
 * existed since #507 wave 4 (`pwr2_engine`'s elec pair; `station_blackout`/`ac_available`
 * are LIVE contract fields), but it carries no voltage or frequency, only bus booleans, so
 * a 57 Hz setpoint still has nothing to read. The LOOP/SBO rows trip the RCPs directly at
 * the facade instead.
 *
 * **TURBINE TRIP / P-9 — REMOVED** (owner ruling 2026-12-10, #933; RULINGS.md, DESIGN_COMPANION
 * §8). A turbine trip does not trip the reactor on this plant. The sourced plant's does above
 * P-9 (Ginna TS Bases B 3.3.1 Function 14, ML20339A221); the departure is declared. Deleted
 * rather than flagged off: P-9 had no other consumer, and a flag nothing sets is dead code.
 *
 * ---------------------------------------------------------------------------------------
 * UNITS ARE SI INTERNALLY. Sourced setpoints are psia and are converted ONCE, at the block below,
 * the same discipline `pwr2_afw.js` uses for gpm.
 */
(function (root) {
  'use strict';

  var PSIA_PER_MPA = 145.0377;

  /* ---- SOURCED: Ginna UFSAR ch15 Table 15.0-6 ---------------------------------------------- */
  var RPS = {
    kind: '[sourced]',
    /* ⚠ DECLARED DEPARTURE (#933, owner 2026-12-10; DESIGN_COMPANION §8.43). Table 15.0-6's value is
     * 2425. With no trip on the turbine trip this one ends a loss of feed or of the turbine, as it did
     * at TMI-2: 15 psi above the relief valve's lift, so the valve opens first. */
    hi_pzr_press_psia:  2350,
    lo_pzr_press_psia:  1775,
    hi_flux_lo_frac:    0.35,
    hi_flux_hi_frac:    1.15,
    lo_flow_frac:       0.87,
    /* stage 2b (2026-08-19): the HIGH PRESSURIZER LEVEL trip. Ginna TS Bases B 3.4.9
     * (ML20339A221): "the upper limit is the same as the Pressurizer High Level Trip" -- the
     * 650 ft3 / 87 % point this engine's vessel already carries. WTSM 10.3.4.3 gives the
     * generic function's SHAPE: 2-of-3 level channels, "to protect the RCS pressure boundary
     * by tripping the reactor before the pressurizer completely fills", "at a value low enough
     * to prevent the discharge of water through the pressurizer safety valves", and it is an
     * AT-POWER trip -- "only active if either reactor power or turbine power is 10% or greater
     * ('at-power permissive' P-7)". The 4-loop plant's 92 % is noted; Ginna's 87 % is carried
     * (the anchor plant, and the same number the level instrument's own trip flag uses). */
    hi_pzr_level_frac:  0.87,
    src: 'Ginna UFSAR ch15 (ML20339A101) Table 15.0-6; hi level Ginna TS Bases B 3.4.9 + WTSM 10.3.4.3'
  };
  /* P-7, the at-power permissive gating the high-level and low-flow trips. UNLIKE P-10 there is
   * no operator request anywhere in it -- below the permissive the function is simply not active,
   * above it is -- so it is a plain automatic gate, not a revoked request.
   *
   * 0.10 -> 0.08, RE-SOURCED TO THE ANCHOR PLANT (#753, OWNER RULING, 2026-09-14: "1. Yes, 0.08").
   * It carried the GENERIC Westinghouse 10 % (WTSM 10.3 sec 10.3.4.3) while P-10 four hundred
   * lines below carried Ginna's 8 % -- two permissives, one plant, two crossings, and the anchor
   * plant puts BOTH at the same number. Ginna TS Bases B 3.3.1 (ML20339A221), verbatim, on
   * Reactor Coolant Flow-Low -- which is one of the two rows this gate arms:
   *
   *   *"The Reactor Coolant Flow-Low (Single Loop) and (Two Loops) trip Functions utilize three
   *    common flow transmitters per RCS loop to generate a reactor trip above approximately 8%
   *    RTP (P-7 setpoint)."*
   *
   * and on Pressurizer Pressure-Low: *"Function is automatically enabled on increasing power by
   * the P-7 interlock (approximately 8% RTP)."* The same Bases treats every permissive value as
   * nominal ("In situations where the Applicability is associated with a Reactor Trip System
   * Interlock/Permissive (P-6, P-7, P-8, P-9, and P-10), the Applicability value is to be treated
   * as a Nominal value") -- so 8 % is carried as the nominal it is, exactly as P-10 is.
   *
   * WHAT MOVING IT BOUGHT, MEASURED (#753, the shipped `low_power` initial condition, 600 s):
   * indicated power-range mean 9.572 %, min 8.713 %, max 10.472 % -- the channel straddles 10 %
   * and never approaches 8 %. At 0.10 this gate CHATTERED: `p7_met` took 92 transitions in 600 s
   * (one every 6.5 s) and `lo_flow` and `hi_pzr_level` armed and disarmed with it, on a settled
   * plant nobody was touching. At 0.08 both rows sit steadily armed. A permissive whose channel
   * noise spans the setpoint is not a permissive; it is a flicker. */
  /* [adopted] the P-11 pressurizer-pressure permissive — pwr1's ~1970 psig / 13.6 MPa pair
   * (its lo_press/si_trip block permissive); Ginna's own installed figure is not in corpus.
   * Below it the operator MAY block the low-pressure trip and the SI actuation (the
   * cooldown's lineup); above it both requests are REVOKED — see the stepProtection note. */
  /* confirm_s [derived] (#848): the revoke above P-11 (and the low-pressure block's P-7 revoke)
   * is CONFIRMED, not single-sample -- the P-10 law of #752 (owner ruling 2026-09-14,
   * "Confirmation time (Recommended)"), same 2.0 s, same reason: the permissive reads the
   * pressure INSTRUMENT (sigma 0.02 MPa, 2.9 psi), and one noisy sample above 13.6 MPa took a
   * standing block away. No protection cost: both blocked functions trip far below P-11
   * (lo_pzr_press, SI at 1715 psia), so a block standing 2 s above it holds off nothing. */
  var P11 = { kind: '[adopted]', mpa: 13.6, confirm_kind: '[derived]', confirm_s: 2.0 };
  var P7 = {
    kind: '[sourced]',
    frac: 0.08,
    src: 'Ginna TS Bases B 3.3.1 (ML20339A221), Reactor Coolant Flow-Low + Pressurizer Pressure-Low'
  };
  var ESFAS = {
    kind: '[sourced]',
    si_lo_pzr_press_psia:   1715.0,
    si_lo_steam_press_psia: 327.7,
    hi_hi_steam_flow_frac:  1.55,
    src: 'Ginna UFSAR ch15 (ML20339A101) Table 15.0-6'
  };
  /* ---- SOURCED: the two CONTAINMENT PRESSURE actuations (#784) ------------------------------
   * Westinghouse Technology Systems Manual section 12.3 (ML11223A310), verbatim:
   *   safety injection on high containment pressure — *"The setpoint for this protection signal
   *   is 3.5 psig ... This SI actuation signal cannot be blocked by the operator."*
   *   containment spray on the high-high — *"The setpoint is 30 psig."*, the same signal that
   *   isolates main steam (*"(1) a high-high containment pressure signal or (2) high steam flow
   *   coincident with ..."*).
   *
   * ⚠ "CANNOT BE BLOCKED BY THE OPERATOR" IS MODELLED, not just quoted. P-11 disarms the whole
   * `esfas` kind below — both pressure initiating rows (high-high steam flow left the kind 2026-12-14) — and that is right for
   * those two and WRONG for this one. `unblockable` on the row is the sourced exception; it is
   * a named property rather than an id test so the next row that needs it cannot inherit the
   * wrong behaviour silently (the `blockable` lesson from #601, one door over).
   *
   * ⚠ ONE BISTABLE, TWO CONSUMERS — the SGLL shape, for the same reason. The source's hi-hi
   * signal starts containment spray AND isolates main steam; giving each its own row would put
   * two setpoints and two hold timers where the plant has one, and they could then drift apart.
   * The row's kind is 'cse' (containment spray and steam-line isolation) with its own latch, the
   * way the hi-hi level row's 'fwi' has its own.
   *
   * ⚠ NO SOURCED BISTABLE DELAY EXISTS for either row. Table 15.0-6's delay column covers the
   * reactor-trip and ESFAS functions it lists and contains no containment-pressure row, and the
   * response times B 3.6.6 gives (28.5 s for spray, 44 s for the fan coolers) are SYSTEM response
   * times — valve travel, pump start, line fill — not channel delays, and they live where they
   * belong, in `pwr2_containment.js`'s CS block, applied by the caller between DEMAND and
   * DELIVERY. Putting them here would delay the steam-line isolation too, which shares the
   * bistable and has no such travel. Both rows were 0.0 and now carry the module's 2.0 s
   * pressure-channel delay as a [derived] single-channel debounce (#800 for SI, #848 for the
   * high-high) — see DELAY.
   */
  var CTMT_ESF = {
    kind: '[sourced]',
    si_psig:   3.5,
    hihi_psig: 30.0,
    /* gauge -> absolute on the containment model's own ambient datum, converted ONCE here */
    si_mpa:   (3.5  + 14.696) / PSIA_PER_MPA,      /* 0.12546 MPa */
    hihi_mpa: (30.0 + 14.696) / PSIA_PER_MPA,      /* 0.30817 MPa */
    src: 'WTSM 12.3 (ML11223A310) — SI backup "The setpoint for this protection signal is 3.5 ' +
         'psig ... cannot be blocked by the operator"; spray and main steam isolation on the ' +
         'high-high, "The setpoint is 30 psig."'
  };
  /* ---- SOURCED: low-low steam generator water level — ONE bistable, TWO consumers ------------
   * Ginna TS Bases B 3.3.1 Function 13 (ML20339A221): the reactor-trip Function "also performs
   * the Engineered Safety Feature Actuation System (ESFAS) function of starting the AFW pumps
   * on low low SG level" — so ONE table row below carries both the trip and the AFW start,
   * exactly the source's own wiring (and PWR1's, #380).
   *
   * TWO SOURCED VALUES EXIST for the setpoint, and the INSTALLED one is carried:
   *   - ch10 §10.5.3.1.3 (ML20339A040): "The motor-driven preferred auxiliary feedwater system
   *     pumps will start if one steam generator level decreases to a low-low level of 17%"
   *     (narrow-range span) — the plant's field setting.
   *   - Table 15.0-6 (ML20339A101): "0% NRS" — the ANALYSIS limit the ch15 events assume.
   * 17 % is used because this sim models the plant as operated (HR9); the 0 % figure is a
   * bounding assumption, not the bistable's setting. NUREG-1431's "[30.4]%/[32.3]%" are
   * bracketed COLR placeholders, not numbers (the #380 trap, recorded in CLAUDE.md). ch10's
   * "+13.9% error ... at a containment temperature of 286F" adder is deliberately NOT added —
   * it compensates an adverse-environment instrument error this model does not represent.
   *
   * THE SINGLE-LOOP COLLAPSE, DECLARED: the source starts the MDAFW pumps on ONE SG lo-lo and
   * the TDAFW pump on BOTH SGs lo-lo. This plant has one steam generator, so the two conditions
   * are the same event and both pumps start on it. SI starts the MDAFW pumps ONLY (ch10: "Upon
   * receipt of a safety injection signal, the two motor-driven preferred auxiliary feedwater
   * pumps will start") — that distinction survives the collapse and is kept.
   *
   * THE LOSS-OF-MAIN-FEED START — BUILT with the feed train (2026-08-21): "If both main
   * feedwater pumps fail ... the motor-driven auxiliary feedwater pumps (MDAFW) will start
   * automatically" (ch10). Input is drivers.main_feed_lost, a STATE signal (breaker
   * positions — the turbine_tripped convention); the same source sentence's "the turbine
   * will be tripped" is the CALLER's half, wired in the facade.
   *
   * THE LOSS-OF-OFFSITE-POWER START — BUILT with the electrical model (#507 wave 4): "All
   * three preferred auxiliary feedwater pumps will start on loss of offsite power" (ch10).
   * Input is drivers.loss_of_offsite, a STATE signal (bus deadness — the main_feed_lost
   * convention); this plant's one-of-each lineup collapses "all three" to both pumps. The
   * start latches whether or not the MDAFW pump's bus can then turn it — in a blackout the
   * latched demand meets mdafw_power_ok false in pwr2_afw and delivers nothing, which is
   * the #200 running-with-no-flow split doing its job, not a contradiction.
   */
  var SGLL = {
    kind: '[sourced]',
    lolo_frac: 0.17,
    /* THE HIGH-HIGH (P-14 class) — BUILT with the feed train (2026-08-21), which gave the
     * plant the regulating valve the function closes. Consequences [sourced]: "High-High
     * Steam Generator Water Level Feedwater Regulator Valve Closure" (Table 15.0-6, analysis
     * setpoint 100 % NRS, at-closure delay 22.0 s — a consequence figure, the SI-32.0
     * reading) and "a high-high steam generator level turbine trip to protect the turbine
     * against excessive moisture carryover" (WTSM 3.2, ML11223A213). The INSTALLED 0.90 is
     * [adopted] — the current engine's P-14 value (WTSM-derived, pwr_control.js); Ginna's
     * own installed figure is not in corpus and NUREG-1431's is a bracketed placeholder. */
    hi_hi_frac: 0.90,
    src: 'Ginna UFSAR ch10 (ML20339A040) sec 10.5.3.1.3 "low-low level of 17%"; one-bistable-' +
         'two-consumers Ginna TS Bases B 3.3.1 Function 13 (ML20339A221); hi-hi consequences ' +
         'Table 15.0-6 + WTSM 3.2 (ML11223A213), installed value [adopted] from the current engine'
  };
  /* [declared] when a reset feed isolation arms again: 30 s without a break under the set point, or over it
   * and 3 points above the lowest reading since (the level gauge's noise is 0.3 points), or 120 s over it without a break. No source gives a reset band. */
  var FWI_AGAIN_BAND = 0.10;   // under the set point by this much, a later shut-off is a new event with an alarm of its own
  var FWI_REARM = { quiet_s: 30, rise: 0.03, over_s: 120 };
  /* ---- SOURCED: the OT-delta-T / OP-delta-T setpoint coefficients, Table 15.0-7 -------------
   * Ginna UFSAR ch15 (ML20339A101), "Overtemperature and Overpower [delta]T Setpoints" —
   * found IN THE CORPUS on 2026-08-19 after this function had carried "blocked on a source"
   * for days (the find-source-before-declaring-unsourced trap). K1 1.30 and K4 1.15 are the
   * table's own "(safety analysis value)" rows. The trip compares loop delta-T, normalized to
   * full-power delta-T, against a setpoint varied by Tavg and pressure:
   *
   *   OT: sp = K1 + K2*(P - P') - K3*(T - T')     [P psia, T degF — the source's units]
   *   OP: sp = K4 - K6*(T - T')                    [K6 = 0.00/degF, the table's value]
   *
   * DECLARED, each with its reason:
   *   - f(delta-I): the table's penalty has a DEADBAND of -14 % to +6 % delta-I. This plant's
   *     core is one lumped node, so its axial flux difference reads identically zero — INSIDE
   *     the deadband — and the penalty is exactly 0 by the table's own shape. Sourced zero,
   *     not a stub.
   *   - The dynamic compensation (TS Bases B 3.3.1: "for system piping delays from the core
   *     to the temperature measurement system"; footnote b of Table 15.0-6: RTD lag 2.0 s +
   *     hot-leg filter 3.5/6.0 s) corrects MEASUREMENT lag — and this protection reads TRUE,
   *     unlagged values (PWR2 has no instrument layer yet). The compensation comes with the
   *     instrument layer, not before it.
   *   - OP's K5 rate term (0.0014/degF, increasing-Tavg-only) needs its compensation time
   *     constant, which lives in the COLR and is not in the corpus. Omitted, declared; with
   *     K6 = 0.00 the OP setpoint is the flat K4 until then.
   *   - T' is "to be set equal to or less than the full power operating TAVG chosen"
   *     (footnote b of 15.0-7) — set equal to THIS plant's design full-power Tavg. P' is the
   *     table's 2250 psia, kept even though this plant's setpoint is 2235 (the correction is
   *     -0.014 at nominal, the source's own geometry). */
  var OTDT = {
    kind:  '[sourced]',
    k1:    1.30,
    k2_per_psi: 0.00093,
    k3_per_f:   0.0185,
    k4:    1.15,
    k6_per_f:   0.00,
    t_ref_f:    304.5 * 9 / 5 + 32,   /* T' = design full-power Tavg (580.1 degF), per footnote */
    p_ref_psia: 2250.0,
    src: 'Ginna UFSAR ch15 (ML20339A101) Table 15.0-7'
  };
  /* ---- SOURCED: the P-10 permissive, and it is an ASYMMETRIC gate on the low flux trip ------
   * Ginna TS Bases B 3.3.1 (ML20339A221), on Power Range Neutron Flux-Low, verbatim:
   *
   *   *"This Function may be MANUALLY BLOCKED by the operator when two-out-of-four power range
   *    channels are greater than approximately 8% RTP (P-10 setpoint). This Function is
   *    AUTOMATICALLY UNBLOCKED when three-out-of-four power range channels are below the P-10
   *    setpoint. Above the P-10 setpoint, positive reactivity additions are mitigated by the
   *    Power Range Neutron Flux-High trip Function."*
   *
   * ⚠ THE TWO HALVES ARE NOT SYMMETRIC AND THAT IS THE WHOLE MODEL. Blocking is an OPERATOR
   * action that the permissive merely PERMITS; unblocking is AUTOMATIC and the operator has no
   * say in it. So the block is a permissive-gated ENABLE that always auto-reinstates — never a
   * defeatable trip. This engine's predecessor shipped a "proactive block" that was exactly the
   * defeatable version and it had to be superseded (#295 F1/F2).
   *
   * The Bases also says permissive values "are to be treated as a Nominal value", and the text
   * says "approximately" — so 8 % is carried as the nominal it is, not as a precise threshold.
   * Two-out-of-four and three-out-of-four are CHANNEL logic; this plant has one lumped flux
   * signal, so both reduce to the same comparison. Declared, not silently collapsed. */
  var P10 = {
    kind: '[sourced]',
    frac: 0.08,
    src: 'Ginna TS Bases B 3.3.1 (ML20339A221), Power Range Neutron Flux-Low',
    /* ---- THE CONFIRMATION TIME ON THE REVOKE (#752) [derived] -------------------------------
     * OWNER RULING, 2026-09-14, on options put as confirmation time / deadband / document only:
     * *"Confirmation time (Recommended)"*. It is what a bistable plus a relay does, it invents no
     * second setpoint, and it reuses the continuous-hold idiom `held_s` already runs on.
     *
     * WHY IT IS NEEDED. The revoke above acts on `drivers.power_frac`, which pwr2_engine feeds
     * from `ins.reading.power_range` — the INSTRUMENT (HR1), sigma 0.3 % power, AR(1) with a
     * 0.05 s correlation. Before this, ONE stray sample below 8 % removed a standing block.
     * MEASURED on the shipped channel (24 plant-hours per row, DT 0.02 s, true power held):
     *     true power   first reading below 8.0 %   longest CONTINUOUS sub-8.0 run in 24 h
     *       8.02 %              ~0.2 s                          0.94 s
     *       8.05 %               0.18 s                         0.82 s
     *       8.19 %               0.20 s                         0.60 s
     *       8.50 %               0.20 s                         0.28 s
     *       9.36 %             855.2 s                          0.02 s
     * and on the REAL PLANT (low_power IC, rods trimmed to park true power at 8.250 %, both
     * requests taken): the low-flux and IR-high blocks were both gone 0.04 s later — two
     * protection steps — with true power still 8.245 %, well inside the block window.
     *
     * WHY 2.0 s AND NOT 0.5 OR 1.0. The number has to beat the worst SPURIOUS excursion and
     * still clear promptly on a genuine ride-down. 0.94 s is the worst continuous sub-8 run
     * measured in 24 plant-hours of sitting essentially ON the setpoint (8.02 %, 0.07 sigma
     * above it), so 1.0 s clears it by 0.06 s — inside its own scatter — while 2.0 s clears it
     * by better than 2x. The cost of the extra second is small and was measured too: ramping
     * down through 8 % at 5 %/min (the rate a hand rod insertion actually produces here —
     * measured 5.277 %/min on the plant above), the block reinstates at 7.500 % true power with
     * 1.0 s and 7.417 % with 2.0 s. 2.0 s is also the module's own dominant analysis delay
     * (DELAY below: the pressure, level, flow and delta-T rows all carry Ginna Table 15.0-6's
     * 2.0 s), so it is a figure this file already lives with rather than a new one.
     *
     * IT IS NOT SOURCED AND THAT IS DECLARED. `node tools/find_source.js` finds no
     * confirmation or time-delay figure for P-10 in any lane's corpus — the Bases describe the
     * unblock as three-out-of-four COINCIDENCE, which is the real plant's noise immunity and
     * which this one lumped flux signal cannot carry (the same collapse P10.frac already
     * declares). A confirmation time is the single-channel stand-in for it. The one nearby
     * sourced permissive delay is C-20's *"preset time delay for at least 30 sec"* (Ginna UFSAR
     * ch7, ML20339A027) — a different permissive and a different job, quoted here only so the
     * next reader does not have to go and find it to rule it out. */
    confirm_kind: '[derived]',
    confirm_s: 2.0
  };
  /* ---- SOURCED: the INTERMEDIATE RANGE high flux reactor trip (#601) -------------------------
   * The SECOND trip in the startup net, and it was missing: this table carried only the power
   * range low setting, so the net was one trip where every source has two, and the P-10 ladder
   * the manual teaches collapsed to a single button.
   *
   * THE SETPOINT IS NOT GINNA'S, and that is declared rather than papered over. The anchor plant
   * does not publish a number — Ginna UFSAR ch15 (ML20339A101) §B gives only *"a flux above a
   * pre-selected, manually adjustable setpoint"*, and the TS Bases entry (Function 3) carries no
   * value either. WTSM 12.2 §12.2.3.3 (ML11223A301) does, and it is the generic Westinghouse
   * figure this module already leans on for the rod stops:
   *
   *   *"This trip, Figure 12.2-3, occurs when the current output from at least one of the two
   *    intermediate range channels indicates greater than the equivalent of 25% power. The
   *    intermediate range trip, which provides protection against reactivity excursions and
   *    startup accidents, can be manually blocked if at least two of the four power range
   *    channels exceed 10% of full power (P-10). If at least three of four (3/4) power range
   *    channels fall below the P-10 setpoint value, the trip function is automatically
   *    reinstated."*
   *
   * ⚠ IT IS NOT THE ROD STOP'S 20 %, and the two are easy to conflate — the retired plant did,
   * carrying its IR reactor trip at "~20 % (1.67e-3 A)", which is ROD_STOP.ir_frac's number.
   * The rod stop is 20 % current equivalent (WTSM 8.1 §8.1.7.3); the TRIP is 25 % (WTSM 12.2
   * §12.2.3.3). Same channel, two setpoints, and the stop is meant to arrive first.
   *
   * ⚠ IT READS THE INTERMEDIATE RANGE, NOT THE POWER RANGE (#844). It was expressed in
   * power_frac — a comparator on the power-range channel — so the 25 % IR trip, the 35 % and
   * 115 % power-range trips, both flux rod stops and P-7/P-9/P-10 all stood on ONE transmitter,
   * and a stuck power-range channel removed every one of them together (MEASURED, audit #832 F3:
   * a Mode 3 rod runaway with the power range stuck ran to 56.8 % power and was stopped by
   * steam generator low-low level). The source names separate detectors: Ginna TS Bases
   * B 3.3.1 Fn 3 (ML20339A221): *"The NIS intermediate range detectors (N-35 and N-36) are
   * located external to the reactor vessel and measure neutrons leaking from the core"*, and
   * the same paragraph's *"This trip Function provides redundant protection to the Power Range
   * Neutron Flux-Low trip Function"* is redundancy BY those detectors. The setpoint stays
   * 25 % current equivalent: 2.083e-3 A through `pwr2_true_state`'s NIS.K_IR, read at call
   * time (irAmps below — one copy of the mapping, the srTripIrAmps pattern). The IR channel's
   * over-range top moved 2e-3 -> 2.5e-3 A so the trip is on scale (pwr2_instruments).
   *
   * THE RESULTING LADDER: P-10 at 8 % < IR trip at 25 % < power-range low at 35 %. Ascend
   * through P-10, take both blocks, continue; miss either and the net trips you. */
  var IR_TRIP = {
    kind: '[sourced]',
    frac: 0.25,
    src: 'WTSM 12.2 §12.2.3.3 (ML11223A301); blockable per Ginna TS Bases B 3.3.1 (ML20339A221) Fn 3'
  };
  /* ---- SOURCED: the P-6 permissive, and IT WAS THE WRONG SENTENCE OF THE RIGHT DOCUMENT (#642)
   * Ginna TS Bases B 3.3.1 (ML20339A221), Intermediate Range Neutron Flux, P-6 Permissive:
   *
   *   *"The Intermediate Range Neutron Flux, P-6 permissive is actuated when any NIS
   *    intermediate range channel goes approximately one decade (1 E-10 amps) above the minimum
   *    channel reading. If both channels drop below the setpoint, the permissive will
   *    automatically be defeated."*
   *
   * ⚠ 5E-11 A IS A DIFFERENT POINT IN THE SAME PASSAGE, and this plant carried it as P-6 for
   * three weeks. The Bases lists the permissive's two directions, and only the second names
   * that number: *"on decreasing power, the P-6 interlock automatically energizes the NIS
   * source range detectors and enables the Source Range Neutron Flux reactor trip at 5E-11
   * amps."* The quote `pwr2_true_state` cited instead — *"In MODE 2 when both intermediate
   * range channels are < 5E-11 amps (BELOW THE P-6 SETPOINT)"* — says in its own parenthesis
   * that 5E-11 is below the setpoint, not the setpoint. Same trap as #643's uprate artifact and
   * the "(Rate sensitive)" cell: a sourced number that is not the WHOLE source. The manual and
   * `pwr_control.js` had 1e-10 A all along, unsourced and right; the engine had the marker and
   * was wrong, so the number does not move on the board — the PROVENANCE does.
   *
   * MEASURED at the corrected value (facade, hot_zero_power, control bank withdrawn one step at
   * a time): P-6 is met at bank 184/627, ρ = −171 pcm, 3,121 cps, IR 1.000e-10 A. Hot standby
   * (bank 0) reads 1.61e-11 A — still UNMET, so the argument that picked the installed source
   * strength survives the correction with margin, which is the thing that had to be re-checked.
   * At the old 5e-11 A it was bank 157/627 and ρ = −355 pcm.
   *
   * P-6 PERMITS THE MANUAL SOURCE-RANGE BLOCK (2026-09-26). The Bases' P-6 function is
   * *"allows the manual block of the NIS Source Range, Neutron Flux reactor trip"*, and
   * NUREG-1431 B 3.3.1: *"When the source range trip is blocked, the high voltage to the
   * detectors is also removed"*. OWNER RULING, 2026-09-26, replying "B" to *"B: A, plus a manual
   * source-range block at P-6"*. It SUPERSEDES the 2026-09-01 directive (#598 item 7: *"The SR
   * DET button is greyed out. I think we should remove this button and have the SOURCE RANGE
   * disable itself automatically."*), under which the channel de-energized on flux alone at
   * 1e5 cps and P-6 permitted nothing. The source range now stays energized until the operator
   * blocks it, and the source-range high flux trip (SR_TRIP below) fires if nobody does.
   *
   * THE LAW IS P-10's, one permissive down (the #295 F1/F2 lesson carries verbatim): the block
   * is an operator REQUEST that P-6 PERMITS, and the permissive's RESET revokes it. The reset is
   * a separate sourced point in the same Bases passage — *"on decreasing power, the P-6
   * interlock automatically energizes the NIS source range detectors and enables the Source
   * Range Neutron Flux reactor trip at 5E-11 amps"* — so between 5E-11 and 1E-10 A a standing
   * block holds (the relay's own hysteresis, not an invented deadband). No confirmation timer,
   * unlike P-10's: the IR channel the RPS reads carries no noise (pwr2_instruments
   * `intermediate_range`, sigma 0), so the stray-sample case P-10's timer exists for cannot
   * occur here.
   *
   * ONE LEVER, NOT TWO PUSHBUTTONS — a DECLARED simplification. WTSM 9.1 and the McGuire and
   * Robinson procedures describe two momentary switches, one per train; this plant has one
   * lumped SR channel, so the TRIP BLOCKS panel's single row takes the trip block and the high
   * voltage together (the P-10 rows' idiom; DESIGN_CRITERIA Q4 — a second button that must
   * always be pressed with the first teaches nothing the first does not). The sources'
   * one-decade overlap before blocking is PROCEDURE, not interlock, and is left to the
   * procedure. AMPS because that is the channel's own currency and the source's; the
   * amps<->power mapping stays in `pwr2_true_state` (K_IR), one copy. */
  var P6 = {
    kind: '[sourced]',
    amps: 1.0e-10,
    reset_amps: 5.0e-11,
    src: 'Ginna TS Bases B 3.3.1 (ML20339A221), Intermediate Range Neutron Flux, P-6 Permissive'
  };
  /* ---- SOURCED: the SOURCE RANGE high flux reactor trip (2026-09-26) ------------------------
   * WTSM 9.1 p.9.1-7 (ML11223A263): the source range *"HIGH FLUX LEVEL REACTOR TRIP setpoint
   * (10^5 cps)"*. Worked case, Turkey Point 2020 (ML20344A126): a startup stopped only by
   * *"a valid SR Hi Flux RPS trip signal"*. Blockable at P-6 (above); the block also removes the
   * detector high voltage, so a blocked channel reads nothing (pwr2_true_state). */
  var SR_TRIP = {
    kind: '[sourced]',
    cps: 1.0e5,
    src: 'WTSM 9.1 p.9.1-7 (ML11223A263); blockable per Ginna TS Bases B 3.3.1 (ML20339A221), P-6'
  };
  /* the SR trip setpoint in the INTERMEDIATE range's currency, amps [derived]: 1e5 cps
   * x K_IR / K_SR = 3.205e-9 A. Read at call time from pwr2_true_state's NIS scales (one copy);
   * the literal fallback is for a caller that loads this module alone (run_pwr2_protection) and
   * is the same arithmetic on the same two constants. Consumers: the migration seed below and
   * the TRIP BLOCKS panel's "would trip if released" on the SR row (pwr2_shell). */
  /* a fraction of rated as INTERMEDIATE-RANGE amps (#844) — the IR trip and the IR rod stop
   * are "current equivalent" setpoints. Same NIS.K_IR read and literal fallback as below. */
  function irAmps(frac) {
    var N = root.RD && root.RD.pwr2 && root.RD.pwr2.trueState && root.RD.pwr2.trueState.NIS;
    return frac * (N ? N.K_IR : 8.333e-3);
  }
  function srTripIrAmps() {
    var N = root.RD && root.RD.pwr2 && root.RD.pwr2.trueState && root.RD.pwr2.trueState.NIS;
    return SR_TRIP.cps * (N ? N.K_IR / N.K_SR : 8.333e-3 / 2.6e11);
  }

  /* ---- SOURCED: the two FLUX rod stops (#572) ------------------------------------------------
   * WTSM 8.1 §8.1.7.3 (ML11223A252), Manual Rod Withdrawal Stops, items 1 and 2 verbatim:
   * *"1. Power range high flux rod stop, 1/4, power range power > 103%, 2. Intermediate range
   * high flux rod stop, 1/2, intermediate range power > 20%"*. Corroborated on the anchor plant
   * — Ginna UFSAR ch7 (ML20339A027): *"initiated by one-out-of-four high nuclear flux of 103%;
   * one-out-of-two high flux at 20% current equivalent power"* — and in WAT 05 Transients
   * (ML11216A094): *"103 High power rod stop"*, *"20% current equivalent High flux rod stop"*.
   *
   * BOTH ARE EXPRESSED IN power_frac, deliberately. The IR figure is "20 % CURRENT EQUIVALENT
   * power", and on this plant `ir_amps = 8.333e-3 * power_frac` (pwr2_true_state), so 20 %
   * current-equivalent IS 1.667e-3 A — the same number `pwr_config`'s IR channel comment
   * already records for the high-flux trip. Converting here would put a second copy of that
   * mapping in a second file, which is the #557 class; the mapping stays in one place and this
   * module reads the driver it already has. Channel logic (1/4, 1/2) collapses to one
   * comparison on this plant's lumped flux signal, declared — the P-9/P-10 precedent. */
  var ROD_STOP = {
    kind: '[sourced]',
    pr_frac: 1.03,
    ir_frac: 0.20,
    src: 'WTSM 8.1 §8.1.7.3 (ML11223A252); Ginna UFSAR ch7 (ML20339A027)'
  };

  /* THE RESET PERMISSIVE (#512) [sourced — WTSM 12.3.2.3, ML11223A310]: the reset circuit's
   * time-delay relay "produces an output (energizes) some time after it is started (usually
   * 45 - 60 sec)"; the top of the band is used. SI reset additionally requires P-4 (the
   * reactor trip contact, same figure). AFAS/FWI adopt the same logic family [derived —
   * the source details the SI circuit; the actuation circuits share the design]. */
  var RESET = {
    kind: '[sourced]',
    delay_s: 60,
    src: 'WTSM 12.3.2.3 (ML11223A310), the SI reset circuit'
  };

  /* THE POST-TRIP FEEDWATER ISOLATION — P-4 COINCIDENT WITH LOW TAVG (#818, OWNER RULING
   * 2026-10-01 "R1:a") [sourced logic, derived setpoint].
   *   LOGIC — WTSM 12.3.6.1 (ML11223A310): *"Main feedwater to the steam generators is
   *   automatically isolated by each of the following signals: Low Tavg (564°F) coincident with a
   *   reactor trip (permissive P-4), High steam generator water level (permissive P-14) in any
   *   generator, and SI actuation."* Its purpose, same section: *"Overcooling of the reactor
   *   coolant by excessive MFW to the steam generators should be avoided."*
   *   NOT LATCHED — WTSM 12.2 (ML11223A301), P-4's function list: *"2. Isolates main feedwater
   *   with Tavg <564°F in 2/4 loops ... 4. If main feed regulating and bypass valves are closed
   *   by SI or SG high level, P-4 seals in the isolation."* The seal-in names SI and P-14 only,
   *   so this signal is a live coincidence: it stands while the trip breakers are open AND
   *   Tavg is low, and clears when either goes. It has no reset of its own.
   *   NO MAIN FEED PUMP TRIP and NO AFW START of its own — WTSM 12.3.6.2: *"The high steam
   *   generator water level and SI actuation signals also directly trip the main feed pumps"*
   *   (this one does not), and WTSM 12.3.7.1's AFW actuation list (SI, low-low level, bus
   *   undervoltage, trip of all main feed pumps) does not include it. AFW follows on low-low
   *   level, which is WAT 05 Transient 5.11 (ML11216A094) items 11-12: *"The rapid reduction
   *   in feed flow reflects feedwater isolation on reactor trip coincident with low Tavg
   *   (564°F) ... The indicated feed flow reflects operation of the AFW system."*
   *   SETPOINT [derived]: the source plant's 564 °F sits 7 °F above its 557 °F no-load Tavg
   *   (WAT 05's own setpoint table: "564 Low T avg / 557 - 584.7 T avg program from 0% to 100%
   *   power"). This plant's no-load Tavg is Ginna's 547 °F (pwr2_dumpctl tavg_noload_c), so
   *   the line is 547 + 7 = 554 °F (290.0 °C). The anchor plant itself has no such function —
   *   Ginna TS Bases B 3.3.2 Function 5 isolates feed on SG level high and SI only — so this
   *   is the generic Westinghouse logic on this plant's anchor. No delay row: the source
   *   gives none. 2/4 loops collapses to the one loop, the P-9/P-10 precedent. */
  var P4FWI = {
    kind: '[derived]',
    offset_f: 7.0,             /* 564 - 557, WAT 05 setpoint table */
    noload_f: 547.0,           /* fallback only — read from pwr2_dumpctl when loaded */
    src: 'WTSM 12.3.6.1 (ML11223A310); WTSM 12.2 P-4 (ML11223A301); WAT 05 (ML11216A094)'
  };
  function p4FwiSetpointC() {
    var d = root.RD && root.RD.pwr2 && root.RD.pwr2.dumpctl && root.RD.pwr2.dumpctl.DUMP;
    var noloadC = d && typeof d.tavg_noload_c === 'number' ? d.tavg_noload_c
                                                            : (P4FWI.noload_f - 32) * 5 / 9;
    return noloadC + P4FWI.offset_f * 5 / 9;
  }

  /* Analysis delays, same table, same rows. A function must hold CONTINUOUSLY for its delay. */
  var DELAY = {
    kind: '[sourced]',
    hi_pzr_press: 2.0, lo_pzr_press: 2.0,
    hi_flux_lo:   0.5, hi_flux_hi:   0.5,
    sr_high_flux: 0.5,         /* [derived] -- no analysis delay exists for it (Ginna TS Bases
                                * Fn 4); the IR row's carried 0.5 s below, same NIS family */
    ir_high_flux: 0.5,         /* [derived] -- 15.0-6 has no intermediate-range row (the Function
                                * "is not specifically modeled in the accident analysis", Ginna TS
                                * Bases B 3.3.1 Fn 3, so it has no analysis delay to quote). The
                                * power-range flux channels' 0.5 s is carried: same NIS family,
                                * same trip breakers. Correct it if a plant response-time table
                                * turns up -- the SETPOINT is sourced, this number is not. */
    lo_flow:      1.0,
    hi_pzr_level: 2.0,         /* [open] -- not in the 15.0-6 delay set; matches the pressure channels */
    ot_delta_t: 2.0, op_delta_t: 2.0,  /* [sourced] 15.0-6 footnote b: "a delay of 1.5 (or 2.0)
                                        * seconds was assumed to account for electronic delays,
                                        * reactor trip breakers opening, and RCCA gripper
                                        * release" -- the sourced pair's conservative member */
    si_lo_pzr_press: 2.0,      /* see the note below — the table's column is ambiguous here */
    si_lo_steam_press: 2.0,
    hi_hi_steam_flow: 2.0,
    hi_hi_sg_level: 2.0,       /* [derived] signal delay by the module's SI-32.0 precedent; the
                                * table's 22.0 s is the valve's AT-CLOSURE figure, a consequence */
    si_hi_ctmt_press: 2.0,     /* [derived] (#800) — CARRIED from the other SI channels above,
                                * the ir_high_flux precedent; NOT sourced: no containment row
                                * exists in the 15.0-6 delay set, and the B 3.6.6 response times
                                * are SYSTEM times applied by the caller, not channel delays.
                                * It was 0.0 [open] (#784), and on this single-channel plant
                                * (Manuals/12 §12.6 — Ginna votes 2-of-3, UFSAR ch15
                                * §15.1.5.3.1 A.3) one noise sample latched an unblockable SI,
                                * which now trips the reactor, with TRUE containment 0.3 psi
                                * (2.9 sigma) under the setpoint. OWNER RULING (2026-09-23): "A"
                                * — given on the option "2.0 s, marked [derived]". Correct it if
                                * a plant response-time figure turns up. */
    ctmt_hihi_press:  2.0,     /* [derived] (#848) — CARRIED from si_hi_ctmt_press above, the
                                * #800 precedent (owner ruling 2026-09-23, "A"), for the same
                                * reason: it was 0.0 [open] (#784), and a one-sample excursion
                                * on this single-channel plant latched spray AND main steam
                                * isolation on the first 0.1 s protection step (MEASURED, audit
                                * #832 F7, channel failed high). SHARED by the spray and the
                                * steam-line isolation because they are one bistable. NOT
                                * sourced: no containment row exists in the 15.0-6 delay set. */
    sg_lolo_level: 2.0         /* [sourced] 15.0-6, 15.2.6 LONF: "Low-Low Steam Generator Water
                                * Level Reactor Trip 0% NRS 2.0". The SAME table's AFW row reads
                                * "AFW Pump Start 0% NRS 60.0" — that 60 s is the analysis'
                                * pumps-AT-FULL-FLOW figure (diesel loading, valve strokes), a
                                * consequence delay like the SI 32.0 below, not a signal delay.
                                * The one bistable actuates both consumers at 2.0 s here; the
                                * no-spin-up pump model (pwr2_afw.js, declared) then delivers
                                * rated flow immediately, which is OPTIMISTIC against the
                                * analysis' 60 s by that declared simplification's own width. */
  };
  /* ⚠ ONE DELAY IS NOT CLEANLY SOURCED AND IS DECLARED. The 15.1.6 row reads "Low-Pressurizer
   * Pressure Safety Injection 1715.0 psia 32.0", but the SAME table carries "Feedwater Isolation
   * Delay from SI ... 32.0" and "SI Pumps at Full Flow Following SI Signal ... 12.0/22.75". 32 s
   * is far too long to be a SIGNAL delay and matches the feedwater-isolation row exactly, so the
   * column is reporting a consequence delay rather than an actuation delay. 2.0 s is used, matching
   * every other pressure function in the table. THE SETPOINT IS SOURCED; this delay is [derived]
   * from the table's own internal consistency and should be corrected if the plant-specific
   * response-time table turns up. */

  /* ---- THE DELTA-T APPROACH BISTABLE'S CONDITIONING (#966) ---------------------------------
   * assert_frac [sourced]: "3% of rated loop [delta]T below trip setpoints" (Ginna UFSAR ch7
   * §7.2.2.4.1; WTSM 8.1 §8.1.7.3 "loop ΔT > (OTΔT trip setpoint - 3%)").
   * clear_frac [open, anti-chatter]: the source names no deadband (see the bistable below).
   * hold_s [derived]: the real signal is a 2-of-4 vote on four INDEPENDENT loop ΔT channels
   * (WTSM 8.1 §8.1.7.3 "2/4"; Ginna UFSAR ch10 §10.2.1.2.2 "two-of-four coincidence
   * overpower delta T channels or two-of-four coincidence overtemperature delta T channels").
   * A vote rejects one channel's noise; this plant is single-channel (Manuals/12 §12.6), and
   * with no filter one 0.1 s noise sample stopped the rods and started a 5 % runback nibble
   * (MEASURED #966: margin mean 6.1 %, sigma 1.1 points; load 100 -> 75 % and a trip by
   * t = 2712 s on the 20 ppm/min dilution ride, true Tavg flat). The stand-in is a CONTINUOUS
   * hold before the signal asserts, the same law as the trip rows above, and its LENGTH
   * borrows the pair's own trip-path delay (DELAY.ot_delta_t, 15.0-6 fn b) — the si_hi_ctmt_press
   * precedent (owner ruling 2026-09-23). No source gives a rod-stop delay; correct it if one
   * turns up. */
  var DT_APPROACH = {
    assert_frac: 0.03,
    clear_frac: 0.035,
    hold_s: DELAY.ot_delta_t
  };

  /* ---- THE LEAD/LAG ON LOW STEAM PRESSURE, and it is load-bearing ---------------------------
   * The table writes the low-steam-pressure safety injection setpoint as "327.7 psia
   * (lead/lag=12/2)" — the compensation is part of the setpoint, not decoration. The existing
   * engine learned that the expensive way (#433/#403): a steam-line isolation whose rate
   * compensation had been dropped NEVER fired automatically, because the raw crossing arrived
   * ~103 s after a full-area break, long after the latch it fed had expired. Three green probes
   * certified an isolation that could not complete.
   *
   *     (1 + T1*s) / (1 + T2*s),  T1 = 12 s, T2 = 2 s
   *
   * Discretised as y += (dt/T2)*(u - y) + (T1/T2)*(u - u_prev), the standard form: the first term
   * is the lag and the second is the lead acting on the INPUT's change over the step. On a falling
   * pressure the lead term drives the compensated signal BELOW the raw one, which is the whole
   * point — it trips early on a fast transient and not at all on a slow drift. */
  var LEADLAG = { kind: '[sourced]', lead_s: 12.0, lag_s: 2.0,
                  src: 'Ginna UFSAR ch15 Table 15.0-6, "(lead/lag=12/2)"' };

  /* THE FUNCTION TABLE. Each entry is evaluated the same way, so a new one cannot arrive with its
   * own private comparison logic. `dir` is the side that trips: -1 trips LOW, +1 trips HIGH. */
  function functions() {
    return [
      { id: 'hi_pzr_press', name: 'High pressurizer pressure', kind: 'rps', dir: +1,
        sp: RPS.hi_pzr_press_psia / PSIA_PER_MPA, unit: 'MPa', read: 'pressure_mpa',
        delay: DELAY.hi_pzr_press },
      { id: 'lo_pzr_press', name: 'Low pressurizer pressure', kind: 'rps', dir: -1,
        sp: RPS.lo_pzr_press_psia / PSIA_PER_MPA, unit: 'MPa', read: 'pressure_mpa',
        delay: DELAY.lo_pzr_press },
      /* THE STARTUP NET, IN LADDER ORDER (#601). Two rows, two SEPARATE operator blocks, both
       * permitted by P-10 — WTSM 12.2's P-10 list is explicit that they are two actions:
       * *"1. Allows the operator to manually block the intermediate range high flux trip and
       * the C-1 rod stop, 2. Allows the operator to manually block the low setpoint power
       * range high flux trip"*. `blockable` NAMES its request rather than being a bare `true`,
       * so a row cannot inherit the wrong lever the way the C-1 rod stop did. */
      /* the bottom rung (2026-09-26): the SOURCE range trip, P-6's block. Reads the SR
       * INSTRUMENT (HR1); an absent reading is an unavailable row, the sg_level precedent. */
      { id: 'sr_high_flux', name: 'Source range high flux', kind: 'rps', dir: +1,
        sp: SR_TRIP.cps, unit: 'cps', read: 'sr_cps', delay: DELAY.sr_high_flux,
        blockable: 'sr' },
      { id: 'ir_high_flux', name: 'Intermediate range high flux', kind: 'rps', dir: +1,
        sp: irAmps(IR_TRIP.frac), unit: 'A', read: 'ir_amps', delay: DELAY.ir_high_flux,
        blockable: 'ir_high' },
      { id: 'hi_flux_lo', name: 'Power-range high flux (low setting)', kind: 'rps', dir: +1,
        sp: RPS.hi_flux_lo_frac, unit: 'frac', read: 'power_frac', delay: DELAY.hi_flux_lo,
        blockable: 'low_flux' },
      { id: 'hi_flux_hi', name: 'Power-range high flux (high setting)', kind: 'rps', dir: +1,
        sp: RPS.hi_flux_hi_frac, unit: 'frac', read: 'power_frac', delay: DELAY.hi_flux_hi },
      /* atPower (P-7) since #507 wave 10 [sourced — Ginna TS Bases B 3.3.1: the loss-of-flow
       * Functions are required above P-7 and blocked below it]: a shutdown plant with its
       * RCPs deliberately secured is not a loss-of-flow accident. Latent until the first
       * RCPs-off IC existed — every earlier state carried flow. */
      { id: 'lo_flow', name: 'Low reactor coolant loop flow', kind: 'rps', dir: -1,
        sp: RPS.lo_flow_frac, unit: 'frac', read: 'flow_frac', delay: DELAY.lo_flow,
        atPower: true },
      { id: 'hi_pzr_level', name: 'High pressurizer level', kind: 'rps', dir: +1,
        sp: RPS.hi_pzr_level_frac, unit: 'frac', read: 'pzr_level_frac',
        delay: DELAY.hi_pzr_level, atPower: true },
      /* ONE bistable, TWO consumers (the SGLL block above): this row IS the reactor trip, and
       * its `tripping` also drives the AFW-start latches after the loop. kind 'rps' on purpose
       * — inventing a third kind would put the AFW start in this row and the trip in a twin,
       * which is not the source's wiring. */
      { id: 'sg_lolo_level', name: 'Low-low steam generator water level', kind: 'rps', dir: -1,
        sp: SGLL.lolo_frac, unit: 'frac', read: 'sg_level_frac', delay: DELAY.sg_lolo_level },
      /* kind 'fwi': not a reactor trip and not SI -- its own latch. Closes the feed regulating
       * valve and trips the turbine (the SGLL block's sourced consequences). */
      { id: 'hi_hi_sg_level', name: 'High-high steam generator water level', kind: 'fwi', dir: +1,
        sp: SGLL.hi_hi_frac, unit: 'frac', read: 'sg_level_frac', delay: DELAY.hi_hi_sg_level },
      { id: 'si_lo_pzr_press', name: 'Safety injection on low pressurizer pressure',
        kind: 'esfas', dir: -1, sp: ESFAS.si_lo_pzr_press_psia / PSIA_PER_MPA, unit: 'MPa',
        read: 'pressure_mpa', delay: DELAY.si_lo_pzr_press },
      { id: 'si_lo_steam_press', name: 'Safety injection on low steam pressure', kind: 'esfas',
        dir: -1, sp: ESFAS.si_lo_steam_press_psia / PSIA_PER_MPA, unit: 'MPa',
        read: 'steam_pressure_mpa', delay: DELAY.si_lo_steam_press, leadlag: true },
      /* kind 'msli', NOT 'esfas' (2026-12-14, see the header's Table 15.0-6 note): steam-line
       * isolation coincident with SI, Ginna B 3.3.2 Fn 4e. Starts nothing, trips nothing; the
       * coincidence with the SI latch is formed after the latch block below. P-11's SI block does
       * not reach the row — blocking SI removes the coincidence, which is the same disarm. */
      { id: 'hi_hi_steam_flow', name: 'High-high steam flow (steam line isolation with SI)',
        kind: 'msli', dir: +1,
        sp: ESFAS.hi_hi_steam_flow_frac, unit: 'frac', read: 'steam_flow_frac',
        delay: DELAY.hi_hi_steam_flow },
      /* THE TWO CONTAINMENT ROWS (#784) — see the CTMT_ESF block for the source and for why the
       * first one carries `unblockable` and the second carries a kind of its own. */
      { id: 'si_hi_ctmt_press', name: 'Safety injection on high containment pressure',
        kind: 'esfas', dir: +1, sp: CTMT_ESF.si_mpa, unit: 'MPa',
        read: 'containment_pressure_mpa', delay: DELAY.si_hi_ctmt_press, unblockable: true },
      { id: 'ctmt_hihi_press', name: 'High-high containment pressure', kind: 'cse', dir: +1,
        sp: CTMT_ESF.hihi_mpa, unit: 'MPa', read: 'containment_pressure_mpa',
        delay: DELAY.ctmt_hihi_press },
      /* The delta-T pair compare a MEASURED fraction against a COMPUTED setpoint — spFn
       * resolves per step from Tavg and pressure; sp is the nominal-condition value so the
       * row still reads sensibly in a listing. Both need delta_t_frac AND tavg_c: absent
       * either, the row goes unavailable (never silently static). */
      { id: 'ot_delta_t', name: 'Overtemperature delta-T', kind: 'rps', dir: +1,
        sp: OTDT.k1, unit: 'frac', read: 'delta_t_frac', delay: DELAY.ot_delta_t,
        modes12: true,
        spFn: function (d) {
          if (typeof d.tavg_c !== 'number' || !isFinite(d.tavg_c)) return undefined;
          return OTDT.k1 + OTDT.k2_per_psi * (d.pressure_mpa * PSIA_PER_MPA - OTDT.p_ref_psia)
                        - OTDT.k3_per_f * ((d.tavg_c * 9 / 5 + 32) - OTDT.t_ref_f);
        } },
      { id: 'op_delta_t', name: 'Overpower delta-T', kind: 'rps', dir: +1,
        sp: OTDT.k4, unit: 'frac', read: 'delta_t_frac', delay: DELAY.op_delta_t,
        modes12: true,
        spFn: function (d) {
          if (typeof d.tavg_c !== 'number' || !isFinite(d.tavg_c)) return undefined;
          return OTDT.k4 - OTDT.k6_per_f * ((d.tavg_c * 9 / 5 + 32) - OTDT.t_ref_f);
        } }
    ];
  }

  /* createProtection(opts)
   *   opts.blockLowFlux   the OPERATOR'S REQUEST to block the low flux setting. It is a request,
   *                       not a state: P-10 gates whether it takes effect and revokes it
   *                       automatically below 8 % power. Defaults to NOT REQUESTED — the
   *                       conservative end, and the one that cannot silently disable a trip
   *                       nobody remembered was blockable. A plant AT POWER has it requested;
   *                       a fixture that wants that must STATE it (#460's lesson: every probe
   *                       that broke was inheriting a lineup instead of stating it). */
  function createProtection(opts) {
    opts = opts || {};
    var held = {}, fns = functions();
    for (var i = 0; i < fns.length; i++) held[fns[i].id] = 0;
    return {
      held_s: held,                         /* how long each function has been asserted */
      /* how long the power-range reading has been CONTINUOUSLY below P-10 (#752). The revoke's
       * confirmation timer, the same rule as held_s above and reset by any sample back above
       * the permissive. Live signal, not a latch — `reset(pr)` deliberately leaves it alone. */
      p10_below_s: 0,
      /* the P-11 pair's revoke timers (#848), the same confirmation law */
      p11_above_s: 0,
      lo_press_off_s: 0,
      blockLowFlux: !!opts.blockLowFlux,
      /* THE INTERMEDIATE-RANGE BLOCK (#601) — its OWN request, not a share of the one above.
       * Same P-10 law, same asymmetry; two levers because WTSM 12.2's P-10 list is two
       * actions. It also carries the C-1 rod stop (that list's item 1), which is why
       * `irHiFluxStop` below reads THIS and not `blockLowFlux`. */
      blockIrHigh: !!opts.blockIrHigh,
      /* THE SOURCE-RANGE BLOCK (2026-09-26) — P-6's request: the SR trip AND the detector high
       * voltage. Same asymmetric law as the P-10 pair; revoked below P6.reset_amps. */
      blockSR: !!opts.blockSR,
      /* the P-11 pair (#507 wave 10) — a shutdown IC boots with the cooldown's blocks taken */
      blockLoPress: !!opts.blockLoPress,
      blockSI: !!opts.blockSI,
      reactor_trip: false,                  /* LATCHED */
      dtApproach: false,                    /* the rod-stop/runback bistable, with hysteresis */
      dt_stop: { ot_delta_t: false, op_delta_t: false },   /* #966: per-row bistables behind it */
      dt_held: { ot_delta_t: 0, op_delta_t: 0 },           /* #966: continuous time in the band */
      si: false,                            /* LATCHED */
      afas_mdafw: false,                    /* LATCHED — the AFW starts, same law as si */
      afas_tdafw: false,                    /* LATCHED */
      fwi: false,                           /* LATCHED — hi-hi feedwater isolation */
      fwi_lo_tavg: false,                   /* LIVE, not latched — P-4 + low Tavg (#818) */
      /* LATCHED (#784) — containment spray AND steam-line isolation, one bistable at the
       * sourced 30 psig high-high. `cse_spray` is the SAME latch with its release condition
       * applied; see the latch block in stepProtection for why spray releases and isolation
       * does not. `|| false` at the reader guards a pre-#784 save (the p10_below_s migration
       * pattern, #752): `undefined` here reads falsy, which is the SAFE side — a restored
       * plant re-latches the instant the bistable is still met. */
      cse: false,
      cse_cause: null,
      cse_live: false,
      cse_t: 0,
      cse_rearm_block: false,
      trip_cause: null,
      si_cause: null,
      afas_mdafw_cause: null,
      afas_tdafw_cause: null,
      fwi_cause: null,
      /* the LIVE signals (#512) — is the actuating condition present now, latch aside */
      si_live: false, afas_mdafw_live: false, afas_tdafw_live: false, fwi_live: false,
      /* THE RESET LOGIC (#512) [sourced — WTSM 12.3.2.3, ML11223A310]: the reset circuit's
       * time-delay relay ("usually 45 - 60 sec") gates the operator's reset; *_t is each
       * latch's age against it. After a reset "all automatic SI actuation signals are
       * blocked" — *_rearm_block — re-armed by P-4 clearing for SI (2026-10-14, WTSM 12.3.2.3), by the live signal clearing for the rest (the manual
       * re-actuation pushbutton that also re-arms the real circuit is declared unmodeled;
       * the board's START starts pumps directly). */
      si_t: 0, afas_t: 0, fwi_t: 0,
      si_rearm_block: false, afas_rearm_block: false, fwi_rearm_block: false,
      fwi_after_reset: false, fwi_again: false, fwi_quiet_s: 0, fwi_over_s: 0, fwi_low: 9,   /* a save without them starts from here */
      afas_tavg_block: false,               /* #906; a save without it reads falsy, the old law */
      afas_sig: 0,                          /* #906: last step's start signals, as bits */
      ll_y: null, ll_u: null                /* lead/lag state for low steam pressure */
    };
  }

  /* reset(pr) — clear the latches. A real reset is an operator action with permissives; this is
   * the CALLER's, deliberately, and it is the only way a latch ever clears. */
  function reset(pr) {
    pr.reactor_trip = false; pr.si = false;
    pr.afas_mdafw = false; pr.afas_tdafw = false;
    pr.fwi = false;
    pr.cse = false;
    pr.trip_cause = null; pr.si_cause = null;
    pr.afas_mdafw_cause = null; pr.afas_tdafw_cause = null; pr.fwi_cause = null;
    pr.cse_cause = null;
    Object.keys(pr.held_s).forEach(function (k) { pr.held_s[k] = 0; });
    return pr;
  }

  function leadLag(pr, u, dt) {
    if (pr.ll_y === null || !(dt > 0)) { pr.ll_y = u; pr.ll_u = u; return u; }
    var du = u - pr.ll_u;
    pr.ll_y = pr.ll_y + (dt / LEADLAG.lag_s) * (u - pr.ll_y) + (LEADLAG.lead_s / LEADLAG.lag_s) * du;
    pr.ll_u = u;
    return pr.ll_y;
  }

  /* stepProtection(pr, dt, drivers) -> what the protection system SEES and what it has LATCHED.
   *
   *   drivers.pressure_mpa       primary pressure                          REQUIRED
   *   drivers.power_frac         FISSION power, fraction of rated          REQUIRED
   *   drivers.flow_frac          loop flow, fraction of rated              REQUIRED
   *   drivers.steam_pressure_mpa secondary pressure                        optional
   *   drivers.steam_flow_frac    steam flow, fraction of rated             optional
   *   drivers.sg_level_frac      SG narrow-range level, fraction of span   optional
   *                              (drives the lo-lo trip + the AFW starts; absent, that row
   *                              reports available:false — the hi_pzr_level precedent, a
   *                              later-added trip whose reading is not in the REQUIRED three)
   *   drivers.containment_pressure_mpa  containment pressure, ABSOLUTE     optional (#784)
   *                              (drives the 3.5 psig SI backup and the 30 psig high-high
   *                              spray/steam-line isolation; absent, BOTH rows report
   *                              available:false — the sg_level_frac precedent, never a
   *                              silent not-asserted. A caller with no containment model
   *                              should not be made to invent one.)
   *   drivers.main_feed_lost     both main feed pumps failed               optional, STATE
   *                              (starts the MDAFW — sourced ch10; a breaker fact like
   *                              turbine_tripped, so absent simply means "not lost")
   *   drivers.afw_auto           the aux feed selector; false holds off every AFW start    optional, STATE (absent = armed)
   *
   * The three REQUIRED readings are the ones every reactor trip in this table depends on; a caller
   * that omits them would silently get a plant with no protection at all, which is the reassuring
   * answer and is unearned. The two optional ones drive ESFAS functions only, and a caller with no
   * secondary model should not be forced to invent one — those functions report `available: false`
   * rather than a false NOT-ASSERTED. */
  function stepProtection(pr, dt, drivers) {
    drivers = drivers || {};
    function irOkP10() {
      var a = drivers.ir_amps;
      return a !== undefined && a !== null && isFinite(a);
    }
    ['pressure_mpa', 'power_frac', 'flow_frac'].forEach(function (k) {
      if (drivers[k] === undefined) {
        throw new Error('pwr2_protection: drivers.' + k + ' is REQUIRED — every reactor trip in ' +
                        'the sourced table reads it, and this layer will not report a plant as ' +
                        'un-tripped on a reading it never had.');
      }
    });

    /* ---- P-10, EVALUATED BEFORE ANY FUNCTION. Unblocking is AUTOMATIC and beats the operator,
     * so the revoke is applied to the REQUEST itself: below the permissive the request is gone
     * and has to be made again on the way back up. Modelling it as "ignore the request while
     * low" would leave a stale request that silently re-arms as power rises, which is the
     * defeatable-trip shape the sources do not have. */
    var p10Met = drivers.power_frac >= P10.frac;
    /* ⚠ THE REVOKE IS CONFIRMED, NOT INSTANTANEOUS (#752, owner-ruled — see P10.confirm_s for
     * the ruling, the measurements and why 2.0 s). `power_frac` is an INSTRUMENT reading and one
     * stray sample below 8 % used to take a standing block away; the timer is the same
     * continuous-hold rule `held_s` runs below, so a reading that dips and recovers starts it
     * over. It is NOT a latch and NOT a gate: below the permissive for confirm_s the REQUEST
     * itself is still destroyed, which is what keeps the #295 F1/F2 defeatable-trip shape out.
     *   `|| 0` is the MIGRATION: pwr2_shell restores `pt` wholesale from the save, so a save
     * written before this field existed lands here with it undefined, and undefined + dt is NaN
     * — a timer that can never reach confirm_s, i.e. a block that never revokes again. That is
     * the #555 shape (a plausible value no guard rejects) with the failure on the UNSAFE side,
     * so it is handled at the read rather than left to a migration nobody runs. */
    pr.p10_below_s = p10Met ? 0 : (pr.p10_below_s || 0) + (dt > 0 ? dt : 0);
    var prBelowP10 = pr.p10_below_s >= P10.confirm_s;
    /* ⚠ AND THE INTERMEDIATE RANGE MUST AGREE (#844). The real revoke is a coincidence — the
     * Bases' 3-of-4 power-range channels — which this one lumped channel cannot carry. Once the IR
     * trip read its own channel (#844), a power range failed LOW at power revoked the IR block
     * after 2.0 s and the IR, still reading at power, TRIPPED the reactor (MEASURED: Hot Full
     * Power, power_range fail_low, trip on ir_high_flux at 2.50 s; before #844 the same failure
     * revoked both blocks silently and the plant tripped on hi_flux_lo the moment the channel
     * was restored). One failed channel is not a coincidence, so the second instrument votes, as
     * the power range votes on P-6 (#852): the IR at or above P-10's current equivalent holds the
     * blocks. No IR reading does not hold them (the revoke is the safe side). The cost, stated:
     * an IR channel stuck at an at-power reading through a genuine shutdown leaves both requests
     * standing — the board's IR tile shows a channel that has not moved.
     * THE HEALTHY PLANT CHANGES TOO, stated: the IR channel carries sigma 0 (ir_amps =
     * K_IR * power, lag 0.5 s), so "IR below P-10" means TRUE power under 8 %, and power-range
     * noise alone can no longer revoke a block while true power is above it. On the full stack
     * it made no measured difference (2026-12-21, low_power IC parked by load, seeds 4242/7/42):
     * base and lane both held a press 1800 s at 8.19/8.72/9.10/9.36 % (and at 8.00-8.03 %, the
     * longest sub-8 % reading run 1.1 s < confirm_s), and a load ride-down from 8.72 % revoked
     * at 7.38 % true power on both. It shows only where the PR noise outlasts confirm_s above
     * true 8 % — the round-1 critic's protection-module-only rig, own noise, revoked at 38.2 s at 8.19 %
     * before this, never after (INHERITED, not re-measured here). */
    var irAtPower = irOkP10() && drivers.ir_amps >= irAmps(P10.frac);
    var p10Revoke = prBelowP10 && !irAtPower;
    if (p10Revoke && pr.blockLowFlux) pr.blockLowFlux = false;
    if (p10Revoke && pr.blockIrHigh) pr.blockIrHigh = false;   /* the second request, same law (#601) */
    /* ---- P-6 (2026-09-26): the source-range block's permissive and its reset. `ir_amps` is
     * the IR INSTRUMENT (HR1). MIGRATION: a save written before this field existed carries no
     * `blockSR`, and its plant had the SR switched off by flux alone at the trip setpoint — so
     * the request is seeded to exactly that (SR reading at or above SR_TRIP.cps), which
     * reproduces the old board and cannot scram a restored at-power plant. Left undefined until
     * an SR reading exists; the SR row is unavailable on that step anyway. */
    var irA = drivers.ir_amps;
    var irOk = irA !== undefined && irA !== null && isFinite(irA);
    var p6Met = irOk && irA >= P6.amps;
    /* ⚠ THE SEED READS THE INTERMEDIATE RANGE, NOT THE SOURCE RANGE (rc8f, 2026-09-27). The
     * retired plant's SR switched itself OFF at 1e5 cps, so an old at-power save carries a
     * source-range reading of 1 cps (the channel floor), and seeding off it said "not taken" —
     * MEASURED before this fix: an old-shape save loaded at Hot Full Power, 50 % and Low Power
     * TRIPPED THE REACTOR on sr_high_flux within 50 steps. The IR is on scale across the whole
     * band, and its equivalent of 1e5 cps (srTripIrAmps, ~3.2e-9 A) is the same threshold. */
    if (pr.blockSR === undefined) {
      if (irOk) pr.blockSR = irA >= srTripIrAmps();
      else if (drivers.sr_cps !== undefined && drivers.sr_cps !== null && isFinite(drivers.sr_cps))
        pr.blockSR = drivers.sr_cps >= SR_TRIP.cps;
    }
    /* ⚠ A FAILED intermediate-range channel does NOT revoke the block (rc8f, 2026-09-27) —
     * DECLARED SIMPLIFICATION. A real plant resets P-6 only when BOTH IR channels read below it
     * (coincidence), so one failed channel cannot take the block away; this plant has one
     * lumped IR channel, and without this guard a single fail-low or dead IR at power revoked the
     * block, re-energized the source range and TRIPPED THE REACTOR (measured: 0.54 s at Hot Full
     * Power). Since #852 the healthy second vote is the power range (below), not the
     * failure registry. */
    /* ⚠ #852: IT USED TO ASK THE FAILURE REGISTRY (`drivers.ir_failed`), knowledge no
     * instrument carries (HR1). The second vote is now a second INSTRUMENT: the power range,
     * confirmed below P-10 (the #752 timer above). A genuine P-6 reset (IR under 5e-11 A, i.e.
     * ~6e-9 of rated) always has the power range far under 8 %, so the healthy plant loses
     * nothing; an IR channel railed low, dead or stuck while the power range still reads at
     * power is outvoted. The cost moves rather than vanishes: an IR failed low with true power
     * between P-6 and P-10 (a startup) now revokes the block — one real channel of two would
     * not — and a power-range channel stuck above P-10 holds it, stated. */
    var irLowVoted = irOk && irA < P6.reset_amps && prBelowP10;
    if (irLowVoted && pr.blockSR) pr.blockSR = false;
    /* ---- P-11, THE SHUTDOWN PERMISSIVE (#507 wave 10) — the mirror of P-10's law in the
     * other direction: the low-pressure trip block and the SI block are OPERATOR REQUESTS
     * permitted only BELOW P-11, and climbing back above it REVOKES both requests
     * themselves (the auto-reinstate the pwr1 comment records; the revoke-not-gate lesson
     * transfers verbatim — a stale request that silently re-arms on the next cooldown is
     * the #295 defeatable-trip shape). Value [adopted]: pwr1's ~1970 psig / 13.6 MPa pair,
     * the same source lineage as its lo_press/si_trip block permissive. "Block SI is THREE
     * actions on a cooldown" (the house trap): the pressure setpoint comes down first, then
     * lo_press, then si_trip — these are the last two, each its own request. */
    var p11Below = drivers.pressure_mpa !== undefined && drivers.pressure_mpa < P11.mpa;
    /* CONFIRMED, NOT SINGLE-SAMPLE (#848, the #752 law -- see P11.confirm_s). `|| 0` is the
     * p10_below_s migration: a save without the field restores it undefined. */
    var dtPos = dt > 0 ? dt : 0;
    pr.p11_above_s = p11Below ? 0 : (pr.p11_above_s || 0) + dtPos;
    if (pr.p11_above_s >= P11.confirm_s && pr.blockSI) pr.blockSI = false;
    /* ...AND THE LOW-PRESSURE TRIP BLOCK ONLY BELOW P-7 (#842, owner 2026-12-11) [sourced — Ginna TS
     * Bases B 3.3.1, Pressurizer Pressure-Low: "automatically enabled on increasing power by the P-7
     * interlock (approximately 8% RTP)"]. On P-11 alone it was accepted at 50 % power, and the core
     * boiled untripped. Same revoke, for a plant taken back up with the block on. */
    var loPressPermit = p11Below && !(drivers.power_frac >= P7.frac);
    pr.lo_press_off_s = loPressPermit ? 0 : (pr.lo_press_off_s || 0) + dtPos;   /* #848, as above */
    if (pr.lo_press_off_s >= P11.confirm_s) pr.blockLoPress = false;
    /* ⚠ NO `&& p10Met` HERE, AND THE GATE IS WHAT PROVED IT REDUNDANT. The revoke above
     * has already cleared the request whenever the permissive is not met, so an extra
     * gate could never change the answer — the injection self-test could not make a
     * mutation of it fail, which is this repo's definition of a line that is not doing
     * anything. Keeping it would also have hidden which mechanism carries the safety
     * property: it is the REVOKE. Gating without revoking would leave a stale request
     * that re-arms by itself as power rises, and that is the defeatable-trip shape
     * (#295 F1/F2) the sources do not have. */
    /* WHICH REQUEST HOLDS WHICH ROW (#601). Was a single `blockEffective = pr.blockLowFlux`
     * consumed by every `blockable: true` row — fine while one row was blockable, and exactly
     * how the C-1 rod stop came to ride the power-range lever instead of its own. A row now
     * names its request and an unrecognised name blocks NOTHING, which is the conservative
     * end: a typo cannot silently disarm a trip. */
    var BLOCK_REQUEST = { low_flux: pr.blockLowFlux, ir_high: pr.blockIrHigh,
                          sr: pr.blockSR === true };
    var blockEffective = pr.blockLowFlux;

    var out = [], fns = functions(), anyRps = null, anyEsfas = null, sgLolo = false, anyFwi = null,
        anyCse = null, anyMsli = null;
    for (var i = 0; i < fns.length; i++) {
      var f = fns[i];
      var raw = drivers[f.read];
      var available = raw !== undefined && isFinite(raw);
      var value = raw, asserted = false;

      var sp = f.sp;
      if (available && f.spFn) {
        var spDyn = f.spFn(drivers);
        if (spDyn === undefined) available = false;   /* a computed setpoint missing an input
                                                       * is an UNAVAILABLE channel, not a
                                                       * silently-static one */
        else sp = spDyn;
      }
      /* GATED — this function cannot assert right now, whatever the plant does, because a
       * permissive or an operator block is holding it off. Set at each gate below rather than
       * re-derived afterwards: a second copy of a permissive test is the defect class #294,
       * #303 and #557 are all instances of, and the report is read by surfaces (the board's
       * vital tiles, #556) that must not paint a protection line the plant is not standing on.
       * `armed` is its complement over an available channel, and it is the field to read —
       * `asserted` answers a different question (is the limit crossed RIGHT NOW). */
      var gated = false;
      /* THE UNGATED CROSSING (#598 item 15). `asserted` below is zeroed by every block and
       * permissive, which is correct — it answers "is this function tripping". It also destroys
       * the one fact an operator needs before RELEASING a block: would the line fire the instant
       * I let go? The panel could not know, so it offered every release identically and the
       * player's next click scrammed the plant with no warning. Captured before the gates and
       * reported alongside; nothing reads `asserted` differently. */
      var crossing = false;
      if (available) {
        if (f.leadlag) value = leadLag(pr, raw, dt);
        asserted = f.dir > 0 ? (value >= sp) : (value <= sp);
        crossing = asserted;
        if (f.blockable && BLOCK_REQUEST[f.blockable] === true) { asserted = false; gated = true; }
        /* P-11's two blocks (#507 wave 10): the low-pressure REACTOR trip and the whole
         * esfas kind (the SI actuation — both pressure initiating rows are the one disarm the
         * sources describe). Assertion-gated like P-7, so no hold time accumulates. */
        if (f.id === 'lo_pzr_press' && pr.blockLoPress) { asserted = false; gated = true; }
        /* `unblockable` is the SOURCED exception (#784): WTSM 12.3 says of the containment
         * high-pressure SI that it "cannot be blocked by the operator", so P-11 does not
         * reach it. Named on the row, never tested by id. */
        if (f.kind === 'esfas' && f.unblockable !== true && pr.blockSI) { asserted = false; gated = true; }
        /* P-7: an at-power trip is NOT ACTIVE below 10 % power. A plain gate, deliberately --
         * there is no operator request in P-7 to revoke, so the revoke-not-gate lesson from
         * P-10 does not transfer; gating the ASSERTION also zeroes the hold timer below, so
         * nothing stale accumulates while inactive. */
        if (f.atPower && drivers.power_frac < P7.frac) { asserted = false; gated = true; }
        /* THE DELTA-T PAIR IS A MODE 1-2 PAIR (#846) [sourced applicability — Ginna TS Bases
         * B 3.3.1 Functions 5 and 6 (ML20339A221): "In MODE 3, 4, 5, or 6, this trip Function
         * is not required to be OPERABLE because the reactor is not operating and there is
         * insufficient heat production to be concerned about fuel overheating and fuel damage"].
         * With no pump and no RHR the two legs drift apart and the rows read that as power:
         * MEASURED, Mode 4 at 0.0 % power, a trip + feedwater isolation + both AFW pumps at
         * 5423 s. "Not operating" is read off the INTERMEDIATE RANGE under its P-6 reset — the
         * plant's own instrument for it, voted with the power range (#852). [DECLARED DEPARTURE: the quote is an APPLICABILITY — when
         * the trip must be operable — and NOT a disarm. WTSM 12.2 Table 12.2-1 gives the real pair
         * "No Interlocks"; a real crew gets this by the Mode, P-6 is this plant's stand-in.] No reading gates nothing. */
        if (f.modes12 && irLowVoted) {   /* #852: the same two-instrument vote as P-6 */
          asserted = false; gated = true;
        }
      }

      /* THE DELAY IS A CONTINUOUS HOLD, not an elapsed-time-since-first-seen. A function that
       * crosses, clears, and crosses again starts its delay over — which is what a real channel
       * does and is the difference between a trip and a transient. */
      /* `|| 0`: a save written before a row existed restores `held_s` without it, and
       * undefined + dt is NaN — a delay that never completes (the p10_below_s shape, #752) */
      pr.held_s[f.id] = asserted ? (pr.held_s[f.id] || 0) + (dt > 0 ? dt : 0) : 0;
      var tripping = asserted && pr.held_s[f.id] >= f.delay;
      /* THE SI RE-ARM BLOCK, REPORTED (#850). After an SI reset "all automatic SI actuation
       * signals are blocked" until P-4 clears (WTSM 12.3.2.3, the latch block below), so an
       * esfas row cannot latch SI however long it stands -- and it used to report itself
       * `armed: true, tripping: true` for exactly that function (MEASURED, audit #832 F11, a
       * large LOCA with SI reset at +70 s: both SI rows "armed" and "tripping" at +190 s with
       * no SI possible). Only the REPORT changes: `asserted` and the hold run on, because the
       * bistable is genuinely crossed and the source's own warning is that closing the
       * breakers on a standing signal restarts SI at once -- which is what the internal
       * `tripping` below still feeds (anyEsfas, si_live). */
      var rearmHeld = f.kind === 'esfas' && pr.si_rearm_block === true && pr.si !== true;

      if (tripping) {
        if (f.kind === 'rps' && !anyRps) anyRps = f.id;
        if (f.kind === 'esfas' && !anyEsfas) anyEsfas = f.id;
        if (f.id === 'sg_lolo_level') sgLolo = true;   /* the bistable's second consumer */
        if (f.kind === 'fwi' && !anyFwi) anyFwi = f.id;
        if (f.kind === 'cse' && !anyCse) anyCse = f.id;   /* #784 */
        if (f.kind === 'msli' && !anyMsli) anyMsli = f.id;   /* 2026-12-14, Fn 4e */
      }
      out.push({
        id: f.id, name: f.name, kind: f.kind, dir: f.dir, available: available,
        /* ARMED — the channel is live AND no permissive or block is holding it off, so this
         * setpoint is a line the plant will actually trip on. See `gated` above. */
        armed: available && !gated && !rearmHeld,
        value: value, setpoint: sp, unit: f.unit,
        asserted: asserted, held_s: pr.held_s[f.id], delay_s: f.delay,
        tripping: tripping && !rearmHeld,
        rearm_blocked: rearmHeld,      /* #850: held off by the SI reset until P-4 clears */
        /* WOULD IT ASSERT WITH NOTHING HOLDING IT OFF? The setpoint comparison before any block
         * or permissive touched it — see `crossing` above. For an UNGATED function this is
         * identical to `asserted`; the two differ exactly when something is holding the line
         * off, which is the case worth warning about. */
        would_assert: crossing,
        /* SIGNED margin to the setpoint, in the function's own units: positive is safe.
         * A margin that floors at zero hides how far past a limit a plant went. */
        margin: available ? (f.dir > 0 ? sp - value : value - sp) : undefined
      });
    }

    /* MANUAL REACTOR TRIP [sourced] — Ginna TS Bases B 3.3.1 Function 1 (ML20339A221): "The
     * Manual Reactor Trip Function ensures that the control room operator can initiate a
     * reactor trip at any time by using either of two reactor trip pushbuttons on the main
     * control board." No setpoint, no permissive, no delay ("This function has no adjustable
     * trip setpoint"), so it is a latch input, not a table row — and it is evaluated FIRST so
     * that a pushbutton and an automatic function arriving together record the operator's act. */
    if (drivers.manual_trip && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = 'manual'; }

    /* LATCH. A reactor trip and a safety injection both latch in a real plant until reset.
     * The SI latch honours the reset's re-arm block (#512) [sourced — after an SI reset
     * "all automatic SI actuation signals are blocked"]; the SI block clears below when
     * P-4 clears (RPS reset), the others when their live signal drops. */
    if (anyRps && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = anyRps; }
    if (anyEsfas && !pr.si && !pr.si_rearm_block) { pr.si = true; pr.si_cause = anyEsfas; }

    /* SAFETY INJECTION TRIPS THE REACTOR (#800) [sourced] — ML11223A310, Westinghouse TSM
     * §12.3.2.2, item 1 of the SI actuation's own consequence list: "Reactor trip: A trip
     * shuts down the reactor if one has not already occurred." Reads the SI LATCH, which the
     * source calls retentive memory held until the SI reset (§12.3.2.3), so an RPS reset under
     * a standing SI re-trips — reset SI at its own panel first. Evaluated after the credited
     * RPS functions (a same-step setpoint trip keeps its cause) and before the anticipatory
     * turbine trip. Invisible until #784: every other SI path sits past a condition that has
     * already tripped the reactor; the 3.5 psig containment backup reached SI 78.2 s at power. */
    if (pr.si && !pr.reactor_trip) { pr.reactor_trip = true; pr.trip_cause = 'safety_injection'; }

    /* STEAM LINE ISOLATION ON HIGH-HIGH STEAM FLOW COINCIDENT WITH SI [sourced — Ginna TS Bases
     * B 3.3.2 Fn 4e, quoted in the header]: "The main steam lines isolate only if the high-high
     * steam flow signal occurs coincident with an SI signal." Read AFTER the SI latch so an SI
     * arriving this step counts. LIVE, not a latch: it is a close DEMAND to the MSIV, whose own
     * demanded position (pwr2_engine eng.msiv.open) is the memory — a shut valve stays shut until
     * an operator opens it, and an open_msiv while the coincidence stands is overridden again.
     * No new saved field, by construction. */
    var msliSteamFlow = !!(anyMsli && pr.si);

    /* THE AFW STARTS [sourced — the SGLL block]. Same latch law as si; evaluated AFTER the SI
     * latch so a safety injection arriving this very step starts the MDAFW pumps this step.
     * Lo-lo level starts BOTH pumps (the declared single-loop collapse); SI starts the
     * motor-driven pumps ONLY. Reported here, acted on by the caller (HR5) — this module
     * still starts nothing. */
    /* THE SELECTOR (owner, 2026-12-23): out of AUTO, no signal below starts a pump. The hold is the reset's own
     * block, asserted again each step before the latches, so a new signal cannot clear it. Absent driver = armed.
     *   [sourced] Ginna UFSAR 10.5.5.2 (ML20339A040, p. 40-41): "The automatic open signals to the steam admission valves of
     *   the turbine-driven pump can be overridden by the operator to prevent excessive cooldown of the primary system"; "The
     *   automatic start of the preferred auxiliary feedwater motor-driven pumps resulting from the tripping of both main
     *   feedwater pumps may be defeated during startup or shutdown when the turbine generator is off the line. The defeat switch
     *   is automatically bypassed when the turbine is latched. This bypass is alarmed in the control room."; alarm 6, "Engineered safety features equipment lock-off".
     *   NUREG/CR-5898 (Point Beach) and its Callaway twin: "Mispositioning of handswitches and procedural deficiencies have
     *   prevented automatic pump start." DECLARED: one selector for both pumps and every start signal; the source has several.
     *   DECLARED: STOP also holds with the turbine latched, where Ginna bypasses the defeat; the board shows STOP lit red and SECURED. */
    if (drivers.afw_auto === false) pr.afas_rearm_block = true;
    if (sgLolo && !pr.afas_mdafw && !pr.afas_rearm_block) { pr.afas_mdafw = true; pr.afas_mdafw_cause = 'sg_lolo_level'; }
    if (sgLolo && !pr.afas_tdafw && !pr.afas_rearm_block) { pr.afas_tdafw = true; pr.afas_tdafw_cause = 'sg_lolo_level'; }
    if (pr.si && !pr.afas_mdafw && !pr.afas_rearm_block) { pr.afas_mdafw = true; pr.afas_mdafw_cause = 'si'; }
    /* [sourced ch10, the SGLL block]: both main feed pumps failed -> the MDAFW pumps start.
     * A state signal, no delay row — the source gives none and breakers are not analog. */
    if (drivers.main_feed_lost && !pr.afas_mdafw && !pr.afas_rearm_block) {
      pr.afas_mdafw = true; pr.afas_mdafw_cause = 'loss_of_main_feed';
    }
    /* [sourced ch10, the SGLL block]: "All three preferred auxiliary feedwater pumps will
     * start on loss of offsite power" — BOTH pumps on this plant's one-of-each lineup
     * (#507 wave 4). Same state-signal law; evaluated after the level/SI starts so a
     * simultaneous arrival records the credited cause first. */
    if (drivers.loss_of_offsite && !pr.afas_mdafw && !pr.afas_rearm_block) {
      pr.afas_mdafw = true; pr.afas_mdafw_cause = 'loss_of_offsite_power';
    }
    if (drivers.loss_of_offsite && !pr.afas_tdafw && !pr.afas_rearm_block) {
      pr.afas_tdafw = true; pr.afas_tdafw_cause = 'loss_of_offsite_power';
    }
    /* FEEDWATER ISOLATION on high-high level [sourced -- the SGLL block]. Same latch law.
     * (The SI-driven isolation lives in pwr2_feedwater with its own sourced 32 s delay.) */
    var hadFwi = pr.fwi;
    if (anyFwi && !pr.fwi && !pr.fwi_rearm_block) { pr.fwi = true; pr.fwi_cause = anyFwi; }
    /* A SECOND SHUT-OFF (2026-12-28): after a RESTORE, before the level has come down FWI_AGAIN_BAND under the set point. Its alarm is still lit from
     * the first one, so nothing on the board changed but the feed; the board says it from this. Absent in an old save reads as no. */
    if (pr.fwi && !hadFwi) pr.fwi_again = !!pr.fwi_after_reset;
    if (typeof drivers.sg_level_frac === 'number' && drivers.sg_level_frac < SGLL.hi_hi_frac - FWI_AGAIN_BAND) pr.fwi_after_reset = false;
    /* P-4 + LOW TAVG FEEDWATER ISOLATION (#818) — see the P4FWI block: a LIVE coincidence, not
     * a latch. Reads the reactor-trip LATCH (the trip breakers are open while it stands) and
     * the INSTRUMENTED Tavg the caller passes (HR1); an unavailable Tavg asserts nothing. */
    var tavgOk = typeof drivers.tavg_c === 'number' && isFinite(drivers.tavg_c);
    pr.fwi_lo_tavg = !!(pr.reactor_trip && tavgOk && drivers.tavg_c < p4FwiSetpointC());
    /* ...AND THE MDAFW START THAT RIDES IT — A DECLARED DEPARTURE (#818, OWNER RULING 2026-10-01
     * "R1:a": "isolate main feedwater and start AFW"). The source plant does not start AFW on
     * this signal (WTSM 12.3.7.1, quoted in the P4FWI block); it gets AFW from the low-low level
     * start inside the first minute, because its trip SHRINKS the SG below the narrow range
     * (WAT 05 Transient 5.11 item 9: "Steam generator level shrinks to below the bottom of the
     * narrow-range indicating range"). THIS plant's trip does not shrink the level that far
     * (MEASURED, #818: 65.0 -> 69.7 % at +33 s; since #872's steam-flow shrink the gauge dips to
     * 38.2 % at +19 s — still above the 17 % low-low, see pwr2_instruments SWELL for why), so on
     * the sourced logic alone the isolated SG boiled down to the 17 % low-low start 16
     * plant-minutes after the trip. The start here stands in for that missing shrink-driven
     * start; remove it if the SG ever reproduces the shrink.
     * BOTH pumps, as the low-low start it stands in for (MEASURED #818: the motor-driven pump
     * alone, 0.333 of full AFW flow, let the level fall 35.6 -> 17.8 % by 30 plant-minutes). */
    if (pr.fwi_lo_tavg && !pr.afas_mdafw && !pr.afas_rearm_block && !pr.afas_tavg_block) {
      pr.afas_mdafw = true; pr.afas_mdafw_cause = 'fwi_lo_tavg';
    }
    if (pr.fwi_lo_tavg && !pr.afas_tdafw && !pr.afas_rearm_block && !pr.afas_tavg_block) {
      pr.afas_tdafw = true; pr.afas_tdafw_cause = 'fwi_lo_tavg';
    }

    /* CONTAINMENT SPRAY + STEAM-LINE ISOLATION on the sourced 30 psig high-high (#784). Same
     * latch law again: one bistable, one latch, two consumers, reported and not acted on. */
    if (anyCse && !pr.cse && !pr.cse_rearm_block) { pr.cse = true; pr.cse_cause = anyCse; }

    /* LIVE SIGNALS (#512, the owner's per-system unlatch design): is each function's
     * ACTUATING CONDITION present right now, latch aside. The panel's own securing click
     * refuses while its signal is live and resets-then-executes once it clears — so these
     * are the refusal's question, asked of the same bistables the latches fire on (they
     * cannot drift apart). The AFAS lives include the SI LATCH deliberately: the SI latch
     * is itself a standing start signal for the motor-driven pump (the line above), so AFW
     * cannot be unlatched from under a standing SI — reset SI at its own panel first. */
    pr.si_live = !!anyEsfas;
    pr.afas_mdafw_live = !!(sgLolo || pr.si || drivers.main_feed_lost || drivers.loss_of_offsite ||
                            pr.fwi_lo_tavg);
    pr.afas_tdafw_live = !!(sgLolo || drivers.loss_of_offsite || pr.fwi_lo_tavg);
    pr.fwi_live = !!anyFwi;
    pr.cse_live = !!anyCse;

    /* THE RESET PERMISSIVE TIMERS (#512) [sourced — the reset circuit's time-delay relay,
     * "usually 45 - 60 sec"]: each latch's age, zeroed when the latch is clear. The SHELL
     * refuses a securing click until the age passes RESET.delay_s (and, for SI, P-4 —
     * reactor trip — per the same figure); after that the click resets and secures EVEN
     * WITH THE SIGNAL STILL PRESENT — the source is explicit that the reset removes only
     * the start signal and the operator then stops equipment as required. That window is
     * what keeps a deliberate TMI-style termination reachable. */
    var dtT = dt > 0 ? dt : 0;
    pr.si_t   = pr.si ? pr.si_t + dtT : 0;
    pr.afas_t = (pr.afas_mdafw || pr.afas_tdafw) ? pr.afas_t + dtT : 0;
    pr.fwi_t  = pr.fwi ? pr.fwi_t + dtT : 0;
    pr.cse_t  = pr.cse ? (pr.cse_t || 0) + dtT : 0;
    /* THE SI RE-ARM CLEARS ON P-4, NOT ON THE SIGNAL (2026-10-14) [sourced — WTSM 12.3.2.3,
     * ML11223A310]: "After the control room operator resets the SI actuation, all automatic SI
     * actuation signals are disabled until the control room operator manually initiates an SI
     * actuation or until the reactor trip input to the reset circuit (permissive P-4) is
     * cleared by closing the reactor trip breakers." Manual SI is unmodeled, so the RPS reset
     * (reactor_trip false) is the one re-arm. It used to clear when `si_live` dropped — and
     * `si_live` is the DELAYED signal, so ONE noise sample under the setpoint zeroed the 2.0 s
     * hold, cleared the block, and the still-present signal re-latched SI 2.0 s later with TRUE
     * containment 3.83-3.99 psig on the way down (MEASURED, fixture, sigma 0.001 MPa, 5 seeds).
     * Closing the breakers on a standing signal restarts SI next step — the source's own
     * warning ("Otherwise ... the actuation sequence restarts"). AFAS/FWI/CSE keep the old law, with
     * ONE exception: */
    if (!pr.reactor_trip) pr.si_rearm_block = false;
    /* THE LOW-TAVG AUX FEED START IS SPENT BY A RESET, UNTIL P-4 CLEARS (#906). Post-trip Tavg
     * settles ON the 554 degF setpoint, so under the old law one noise sample above it cleared
     * the re-arm block and the same signal restarted both pumps 4.6 s after an accepted STOP.
     * P-4 is this signal's own coincidence, so a new reactor trip arms it again. */
    if (pr.afas_rearm_block) pr.afas_tavg_block = true;
    if (!pr.reactor_trip) pr.afas_tavg_block = false;
    /* ...AND THE OTHER STARTS RE-ARM WITHOUT IT (#906 review, HIGH-1). The low-Tavg signal stands
     * solidly after an ordinary trip, so while it counted here the block never cleared: MEASURED,
     * full power, manual trip, one accepted STOP, hands off — level through 17 % at 956 s, 0 % at
     * 1500 s, no pump. The block holds off the signal the operator reset, no other: it clears when
     * every other start signal is gone, or when one that was NOT standing arrives. A STOP pressed
     * into a standing low-low still holds (Manuals/03 17.4). A save without afas_sig sees no
     * arrival on its first step. */
    var aSig = (sgLolo ? 1 : 0) | (pr.si ? 2 : 0) | (drivers.main_feed_lost ? 4 : 0) |
               (drivers.loss_of_offsite ? 8 : 0);
    if (!aSig || (aSig & ~(pr.afas_sig === undefined ? aSig : pr.afas_sig))) pr.afas_rearm_block = false;
    pr.afas_sig = aSig;
    /* THE FEED ISOLATION RE-ARMS ON A SETTLED READING, NOT ON ONE SAMPLE (1.12.1). RESTORE is accepted with
     * the level still over 90 %; one noisy sample under it cleared the block and the next ones over it isolated
     * main feed again while the level fell with no feed at all (MEASURED from the 10 MWe start, RESTORE and AUTO at
     * 90.4 to 92.5 %: 12 of 96 rides). So: under the set point without a break for FWI_REARM.quiet_s, or over it
     * and FWI_REARM.rise above the lowest reading since the reset -- a level that climbs again still isolates.
     * The gauge ends at 100 %, so from 97 % up it cannot read 3 points more: FWI_REARM.over_s without a break over
     * the set point arms it too (review: 6 of 24 rides by hand never isolated; on AUTO the level is over it for 93 s at most).
     * (Before, RESTORE at 92 % with the feed left by hand filled the generator to 100 % and never isolated.) */
    if (pr.fwi_rearm_block) {
      pr.fwi_quiet_s = pr.fwi_live ? 0 : (pr.fwi_quiet_s || 0) + dtT; pr.fwi_over_s = pr.fwi_live ? (pr.fwi_over_s || 0) + dtT : 0;
      var lvN = drivers.sg_level_frac, lvOk = typeof lvN === 'number' && isFinite(lvN);
      if (lvOk && !(pr.fwi_low <= lvN)) pr.fwi_low = lvN;
      if (pr.fwi_quiet_s >= FWI_REARM.quiet_s || pr.fwi_over_s >= FWI_REARM.over_s || (pr.fwi_live && lvOk && lvN >= pr.fwi_low + FWI_REARM.rise)) pr.fwi_rearm_block = false;
    }
    if (!pr.fwi_rearm_block) { pr.fwi_quiet_s = pr.fwi_over_s = 0; pr.fwi_low = 9; }
    if (!pr.cse_live) pr.cse_rearm_block = false;

    /* THE DELTA-T APPROACH SIGNAL — rod stop + turbine runback [sourced], Ginna UFSAR ch7
     * (ML20339A027) §7.2.2.4.1/§7.2.3.2.1: OT/OP delta-T "at 3% of rated loop [delta]T below
     * trip setpoints" initiate rod stops, and "High overpower delta T and overtemperature
     * delta T will also initiate a turbine runback at 200%/min for 1.5 sec every 30 sec";
     * the design intent verbatim: "[delta]T (rod stop) = [delta]T (trip) - constant, with a
     * programmed turbine runback until [delta]T < [delta]T (rod stop) ... to maintain
     * essentially a constant margin to trip and gives the operator the opportunity to make
     * appropriate adjustments before a reactor trip occurs." ONE signal, TWO consumers —
     * the caller blocks outward rod motion and nibbles the turbine (HR5: reported here,
     * acted on there). 3 % of rated loop delta-T is 0.03 in these normalized units. */
    /* A BISTABLE NEEDS HYSTERESIS: measured without it, channel noise flickered the signal at
     * the 3 % line and, while the facade's runback timer restarted on every re-assertion, the
     * sourced 1.5 s / 30 s duty cycle degenerated into near-continuous ramping. Since #907 the
     * facade's cycle keeps its own 30 s clock and a flicker cannot restart it; the band stays
     * for the rod-stop annunciator. Assert at 3 % below the
     * setpoint [sourced]; clear at 3.5 % [open, anti-chatter — the source names no deadband].
     * The band alone was never enough: the MARGIN's noise is ~1.1 points sigma (MEASURED #966,
     * hot full power — both the delta-T and the computed setpoint carry noise), so the half
     * point bridged nothing and one protection step (0.02 s at 1x) still asserted. Since #966 the assert also
     * needs DT_APPROACH.hold_s continuously in the band (see DT_APPROACH). */
    /* PER FUNCTION, HELD (#966). Each row keeps its own bistable so the board's two tiles
     * (OTΔT / OPΔT ROD STOP) can read the engine's own answer instead of recomputing it;
     * the rod stop and the runback stand on either. Asserting needs the band CONTINUOUSLY for
     * DT_APPROACH.hold_s (any step outside it restarts the count, as the trip rows do);
     * clearing is immediate past the 3.5 % line. A save written before #966 has no `dt_stop`:
     * it inherits the old combined latch on the OT row, which clears on its next step if the
     * plant is not near the line. */
    if (!pr.dt_stop) pr.dt_stop = { ot_delta_t: pr.dtApproach === true, op_delta_t: false };
    if (!pr.dt_held) pr.dt_held = { ot_delta_t: 0, op_delta_t: 0 };
    var dtNear = false;
    for (var oi = 0; oi < out.length; oi++) {
      var of = out[oi];
      if (of.id !== 'ot_delta_t' && of.id !== 'op_delta_t') continue;
      var dOn = pr.dt_stop[of.id] === true;
      if (!of.armed) { dOn = false; pr.dt_held[of.id] = 0; }
      else if (dOn) { if (of.value < of.setpoint - DT_APPROACH.clear_frac) dOn = false; }
      else {
        /* The hold count is compared only WHILE IN THE BAND (#966 critic MEDIUM-1): compared out of
         * band, a hold_s of 0 met `0 >= 0` on every step and the stop stood permanently. */
        var inBand = of.value >= of.setpoint - DT_APPROACH.assert_frac;
        pr.dt_held[of.id] = inBand
          ? (pr.dt_held[of.id] || 0) + (dt > 0 ? dt : 0) : 0;
        if (inBand && pr.dt_held[of.id] >= DT_APPROACH.hold_s - 1e-9) dOn = true;
      }
      if (dOn) pr.dt_held[of.id] = 0;
      pr.dt_stop[of.id] = dOn;
      of.approach = dOn;                  /* the row's own rod-stop bistable, for the board */
      if (dOn) dtNear = true;
    }
    pr.dtApproach = dtNear;
    var dtApproach = dtNear;

    /* THE OTHER TWO MANUAL ROD WITHDRAWAL STOPS (#572) [sourced] — WTSM 8.1 §8.1.7.3
     * (ML11223A252) lists FOUR, and this module carried only the delta-T pair:
     *
     *   1. Power range high flux rod stop, 1/4, power range power > 103%,
     *   2. Intermediate range high flux rod stop, 1/2, intermediate range power > 20%,
     *   3. Overtemperature delta-T rod stop and runback, 2/4, ...
     *   4. Overpower delta-T rod stop and runback, 2/4, ...
     *
     * Corroborated on the ANCHOR PLANT — Ginna UFSAR ch7 (ML20339A027): *"The overpower rod
     * stops are initiated by one-out-of-four high nuclear flux of 103%; one-out-of-two high
     * flux at 20% current equivalent power; two-out-of-four high overtemperature delta T at 3%
     * of rated loop T below trip setpoints; and high overpower delta T at 3% of rated"* — and
     * again in WAT 05 Transients (ML11216A094): *"20% current equivalent High flux rod stop"*,
     * *"103 High power rod stop"*.
     *
     * WHAT THIS REPLACES. #572 was filed as "the 1.5 DPM STARTUP-RATE rod withdrawal block does
     * not exist and the board draws a red band for it". The evidence pass found no such stop in
     * the corpus at all — the 1.5 DPM figure is the retired plant's and is unsourced — while two
     * REAL stops were genuinely missing. So the band goes and these arrive; building the filed
     * number would have shipped an unprototypical interlock behind a sourced-looking citation.
     *
     * THE INTERMEDIATE-RANGE ONE IS BLOCKABLE, and that is what makes it safe as well as right.
     * [sourced] Ginna TS Bases B 3.3.1 (ML20339A221) on the IR function: *"This Function may be
     * manually blocked by the operator when two-out-of-four power range channels are greater
     * than approximately 8% RTP (P-10 setpoint). Above the P-10 setpoint, the Power Range
     * Neutron Flux-High trip provides core protection for a rod withdrawal accident."*
     *
     * ⚠ ON THE INTERMEDIATE-RANGE LEVER, NOT THE POWER-RANGE ONE (corrected #601). This read
     * `!blockEffective` — `blockLowFlux`, the POWER RANGE low setting's request — under a note
     * declaring "one lever". That was true only because the IR block did not exist to ride:
     * WTSM 12.2 §12.2 (ML11223A301) lists P-10's functions as two separate operator actions,
     * *"1. Allows the operator to manually block the intermediate range high flux trip AND THE
     * C-1 ROD STOP, 2. Allows the operator to manually block the low setpoint power range high
     * flux trip"*, so this stop belongs to item 1 and always did. Same P-10 permissive, so a
     * plant that ascended through P-10 taking both blocks behaves identically; the difference
     * is that taking ONE block no longer silently clears the other's interlock.
     *
     * Measured: both shipped at-power ICs boot with both requests taken, so this asserts during
     * an UNBLOCKED startup (where it is the lesson) and is gated at power (where it would
     * otherwise stand for ever, because ir_amps saturates its range top by ~24 % power).
     *
     * 20 % CURRENT EQUIVALENT IS 1.667e-3 A ON THIS PLANT, and that is not a new number:
     * `pwr2_true_state` computes ir_amps = 8.333e-3 * power_frac, and `pwr_config`'s IR channel
     * comment already records "1.67e-3 ≈ 20 %" for the high-flux trip. Expressed here in
     * power_frac, which is the driver the rest of this module reads — the amps mapping is
     * linear and lives in one place, so a second copy of it here would be the #557 class. */
    var prHiFluxStop = drivers.power_frac >= ROD_STOP.pr_frac;
    /* the IR stop reads the IR channel (#844): "intermediate range power > 20%" (WTSM 8.1
     * §8.1.7.3), 20 % current equivalent in amps; no IR reading, no stop (the IR trip row
     * goes unavailable on the same step) */
    var irHiFluxStop = irOk && irA >= irAmps(ROD_STOP.ir_frac) && !pr.blockIrHigh;

    return {
      functions: out,
      /* ONE SIGNAL, FOUR CONTRIBUTORS — the caller inhibits OUTWARD motion on it and nothing
       * else, which is the source's own scope: *"These interlocks or rod stops only prevent
       * outward rod motion. The rods can always be inserted into the core."* The delta-T pair
       * additionally drives the runback, which is why `runback` stays the delta-T signal alone
       * and does NOT gain the flux stops — a flux rod stop has no runback in any source. */
      rod_stop: dtApproach || prHiFluxStop || irHiFluxStop,
      /* WHICH one is standing, so a surface can say so rather than lighting a generic lamp.
       * The board's rod-stop annunciators are per-cause (#311) and a lumped boolean would make
       * the IR one — the only stop a player meets during a startup — indistinguishable from the
       * delta-T pair they meet at power. */
      rod_stop_causes: {
        delta_t: dtApproach,
        pr_high_flux: prHiFluxStop,
        ir_high_flux: irHiFluxStop
      },
      runback: dtApproach,
      reactor_trip: pr.reactor_trip,
      si: pr.si,
      afas_mdafw: pr.afas_mdafw,
      afas_tdafw: pr.afas_tdafw,
      afas_mdafw_cause: pr.afas_mdafw_cause,
      afas_tdafw_cause: pr.afas_tdafw_cause,
      fwi: pr.fwi,
      fwi_cause: pr.fwi_cause,
      /* P-4 + low Tavg feedwater isolation (#818): live, unlatched — the P4FWI block */
      fwi_lo_tavg: !!pr.fwi_lo_tavg,
      fwi_lo_tavg_setpoint_c: p4FwiSetpointC(),
      /* THE HIGH-HIGH LEVEL TURBINE TRIP, NAMED (#562, 2026-08-27) [sourced] — WTSM 3.2
       * (ML11223A213): *"a high-high steam generator level turbine trip to protect the turbine
       * against excessive moisture carryover."*
       *
       * ⚠ THIS FIELD NAMES A CONSEQUENCE THAT WAS ALREADY BUILT. It is `!!pr.fwi` by
       * construction, and pwr2_engine has tripped the turbine off `ptr.fwi` since the FWI line
       * was written, with this same citation in its comment. #562 added it believing the trip
       * half had no consumer — a conclusion drawn from THIS MODULE'S HEADER ("P-14 class:
       * feedwater regulator closure + turbine trip") without grepping the engine, and the
       * duplicate consumer it also added was removed the next day. The field EARNS ITS PLACE
       * anyway, for the reason the mistake shows: one protective function with two consequences
       * reported as one boolean is exactly how a reader concludes the second one is missing.
       * A consumer reading this can see the function has two halves; do not fold it back.
       *
       * It rides the FWI latch — same bistable, same setpoint, same latch — so the halves
       * cannot drift apart, and it is LEVEL-HELD, which is what stops the operator re-latching
       * the turbine into a steam line that is carrying water. */
      turbine_trip_hi_level: !!pr.fwi,
      /* ---- THE CONTAINMENT HIGH-HIGH ACTUATION (#784), ONE BISTABLE AND TWO CONSUMERS ------
       * The latch itself, then each consumer NAMED — the `turbine_trip_hi_level` lesson four
       * lines up, applied on purpose rather than after the fact: a function with two
       * consequences reported as one boolean is how a reader concludes the second is missing.
       *
       * ⚠ THE TWO CONSUMERS DO NOT SHARE A RELEASE CONDITION, and that asymmetry is the
       * substance of this report.
       *   `msli_ctmt` is the LATCH, unconditionally. A main steam isolation valve that shut on
       *   a containment signal stays shut; nothing in any source re-opens it automatically, and
       *   a valve that re-opened itself on falling containment pressure would be the
       *   defeatable-protection shape #295 rejected.
       *   `ctmt_spray_demand` is the latch RELEASED when the building has fallen back below the
       *   SI signal at 3.5 psig. DECLARED INFERENCE, the retired engine's own (its row carries
       *   `reset_below: CTMT_SI_MPA`): WTSM documents an SI reset and no spray-reset logic, and
       *   in an AUTO-ONLY build with no operator surface the securing has to be automatic or a
       *   fired spray runs until the end of the run. This plant has no RWST inventory node, so
       *   "runs forever" is literal.
       * Both are LEVEL-HELD off the latch, so re-crossing the high-high re-demands spray. */
      cse: pr.cse,
      cse_cause: pr.cse_cause,
      cse_live: pr.cse_live,
      msli_ctmt: !!pr.cse,
      /* the OTHER steam-line isolation (2026-12-14): high-high steam flow AND the SI latch */
      msli_steam_flow: msliSteamFlow,
      ctmt_spray_demand: !!pr.cse &&
        drivers.containment_pressure_mpa !== undefined &&
        drivers.containment_pressure_mpa >= CTMT_ESF.si_mpa,
      p10_met: p10Met,
      p11_permit: p11Below,
      lo_press_permit: loPressPermit,
      lo_press_blocked: pr.blockLoPress,
      si_blocked: pr.blockSI,
      /* #850: SI reset, automatic SI re-arm pending P-4 (an RPS reset) */
      si_rearm_blocked: pr.si_rearm_block === true,
      p7_met: drivers.power_frac >= P7.frac,
      low_flux_blocked: blockEffective,
      /* the OTHER P-10 request (#601) — reported separately because the operator takes them
       * separately and a surface must be able to say which one is standing */
      ir_high_blocked: pr.blockIrHigh,
      /* P-6 and its request (2026-09-26). `sr_blocked` is also the detector HIGH VOLTAGE —
       * pwr2_true_state de-energizes the channel off it */
      p6_met: p6Met,
      sr_blocked: pr.blockSR === true,
      trip_cause: pr.trip_cause,
      si_cause: pr.si_cause,
      /* ASSERTED-NOW is distinct from LATCHED, and both are reported. A consumer that only ever
       * sees the latch cannot tell a plant still crossing a setpoint from one that crossed it
       * once and recovered. */
      rps_asserted_now: !!anyRps,
      esfas_asserted_now: !!anyEsfas,
      cse_asserted_now: !!anyCse,
      msli_asserted_now: !!anyMsli
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.protection = {
    /* OTDT is exported for ONE reason (#561): the board's overtemperature/overpower margin gauge
     * is drawn by the reused pwr instrument layer, which computed it from the retired plant's
     * fitted DNB surface. The shell hands these coefficients to that layer so the gauge and the
     * trip are one equation instead of two. Exported as data, not as a second evaluator. */
    OTDT: OTDT,
    RPS: RPS, ESFAS: ESFAS, CTMT_ESF: CTMT_ESF, SGLL: SGLL, DELAY: DELAY, LEADLAG: LEADLAG, P10: P10, P7: P7,
    P11: P11, RESET: RESET, P4FWI: P4FWI, p4FwiSetpointC: p4FwiSetpointC,
    /* P-6 EXPORTED (#642). It was a local, and consequently unpinnable:
     * `run_manual_setpoints` had to carry its manual row as `narrative` — "no single plant
     * constant to check against" — which is how the P-6 row kept a figure the engine disagreed
     * with by 2x. P-6 has one consumer beyond the gate (`pwr2_true_state`'s in-use band); a constant that only a gate reads is still worth exporting, because the
     * alternative is a manual row nothing can contradict. */
    P6: P6, SR_TRIP: SR_TRIP, srTripIrAmps: srTripIrAmps, irAmps: irAmps,
    /* the board reads ROD_STOP.pr_frac / ir_frac so its rod-stop marks come from the PLANT and
     * not from a literal — the #572 defect was exactly a board band drawn from a fallback */
    ROD_STOP: ROD_STOP, IR_TRIP: IR_TRIP, DT_APPROACH: DT_APPROACH,
    PSIA_PER_MPA: PSIA_PER_MPA,
    functions: functions, leadLag: leadLag,
    createProtection: createProtection, stepProtection: stepProtection, reset: reset
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
