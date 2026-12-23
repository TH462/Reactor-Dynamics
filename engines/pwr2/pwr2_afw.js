/* pwr2_afw.js — Layer 5: AUXILIARY FEEDWATER, the TMI differentiator. (#479)
 *
 * `Blueprint/PWR2_VALIDATION.md` §31.4 named AFW as independently meaningful — it needs no break,
 * and CURRICULUM.md's Tier C reasoning for it is specific: **a drying steam generator stops
 * absorbing heat WHATEVER THE DUMP DOES**, which is the TMI lesson main feedwater alone cannot
 * teach, because a plant that still has main feed never gets there.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCED, all Ginna UFSAR ch10 §10.4 / ch15 (ML20339A040 / ML20339A101) — the anchor plant:
 *
 *   *"Two motor driven auxiliary feedwater (MDAFW) pumps start to pump 170 gpm to each steam
 *   generator"* (ch15, transient analysis) — the per-pump rated point.
 *
 *   *"The turbine-driven auxiliary feedwater pump (TDAFW) can supply 200% of the required
 *   feedwater and one motor-driven auxiliary feedwater pump (MDAFW) can supply 100% of the
 *   required feedwater for removal of decay heat from the plant."* (ch10) — TDAFW is DOUBLE one
 *   MDAFW's rated point, and *"one MDAFW pump can supply sufficient feedwater for removal of decay
 *   heat from the plant"* on its own (ch10 §10.4, restated) — the sourced basis for giving this
 *   single-loop plant ONE of each rather than Ginna's two-MDAFW-plus-one-TDAFW lineup, the same
 *   "one loop, one pump" convention `pwr2_cvcs.js` and `pwr2_sources.js` already use.
 *
 *   *"Auxiliary feedwater temperature (F) 70 100 100"* (ch15 table) — the design-point 70 degF is
 *   used, the same figure ECCS's RWST anchors on for an unrelated tank, not reused from it.
 *
 * ---------------------------------------------------------------------------------------
 * SCALING: POWER, NOT VOLUME — the same reasoning ECCS and RHR use and CVCS explicitly does not.
 * AFW's duty is carrying away DECAY HEAT, a fraction of rated thermal power, not moving a fraction
 * of RCS inventory. `POWER_SCALE = 300 / 1775`.
 *
 * ---------------------------------------------------------------------------------------
 * DECLARED SIMPLIFICATIONS.
 *   NO PUMP CURVE. Real AFW pumps are centrifugal and their flow falls as SG pressure rises toward
 *   the shutoff head — the corpus gives a single rated point for each pump, not a curve, so this
 *   layer delivers RATED flow whenever a pump is running, independent of SG pressure. That is
 *   OPTIMISTIC at high SG pressure, the same direction pwr2_break.js's overstatement runs.
 *   ⚠ THE SENTENCE THAT USED TO CLOSE THIS PARAGRAPH WAS STALE AND WRONG (#786): *"which is why
 *   `afw_discharge_pressure_mpa` is left declared-missing rather than invented — there is no curve
 *   to read a discharge pressure off."* That field HAS been published by `pwr2_true_state.js` for
 *   as long as that shim has existed, off a hard 8.3 MPa ceiling the CONSUMER held. A module
 *   header restating what the code no longer does is the inherited-claim trap, and this one read
 *   as a deliberate omission for months. `shutoff_mpa` below is the plant's own copy of that
 *   constant — and it is UNVERIFIED; see its note. The absent curve is still real: the discharge
 *   gauge is modelled as the TWO ENDS of the curve (shutoff, and the injection point), not the
 *   line between them.
 *   NO CST INVENTORY. Draws from an unlimited source, same declared omission ECCS makes for the
 *   RWST. A real CST can run dry; this model cannot represent that, so `afw_blocked` — which would
 *   report exactly that condition — stays declared-missing rather than reporting a permanent false.
 *   NO STEAM ADMISSION DRAW FOR THE TDAFW TRAIN. The steam the turbine burns is a small extra draw
 *   on the generator that this layer does not subtract. Declared, not modelled.
 *   THE TDAFW DOES NEED THE STEAM, THOUGH (#877). Until 2026-12-21 it delivered rated flow off a
 *   generator at 1.8 psia (0.0124 MPa), 122 degF — Mode 5, nothing boiling — 4,715 lbm in 590 s.
 *   Its delivery now scales with SG pressure: see `tdafwSteamFactor` below for the sources and
 *   the one declared [derived] shape.
 *   ONE LUMPED GENERATOR STANDS FOR TWO, SO A STEAM-LINE BREAK DOES NOT STARVE THE TDAFW (#877
 *   critic H1). Ginna UFSAR ch10 (ML20339A040): the turbine's steam supply is "tapping off each
 *   steam line" — a break on one line leaves the pump driven from the intact generator. This
 *   plant has one secondary, so the break drags the only pressure there is to 25-50 psia and the
 *   turbine would stop (MEASURED: inside break, 30 min, SG level 5.5 % against 29.0 % before
 *   #877). While a steam-line break is active the engine says so (`drivers.steam_line_break`)
 *   and the turbine takes FULL steam — the intact generator's, which this model does not carry
 *   separately. Declared simplification: it over-drives the pump once the primary has cooled
 *   below 350 degF — 72 s after a full inside break from full power, 543 s after a 14 % one
 *   (MEASURED, #877 critic round 2) — because a real intact generator would follow the primary
 *   down. Pre-#877 behaviour is kept.
 *
 * UNITS ARE SI INTERNALLY. mdot kg/s, h kJ/kg. Sourced constants are gpm/degF and converted once.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W = RD && RD.water;

  var GAL_PER_M3 = 264.172;

  var AFW = {
    /* [sourced] Ginna UFSAR ch15 -- the per-MDAFW-pump rated point. */
    mdafw_ginna_gpm: 170,
    /* [sourced, ratio] Ginna UFSAR ch10 -- TDAFW is 200% of one MDAFW's "required feedwater". */
    tdafw_ginna_gpm: 340,
    ginna_mwt: 1775,
    /* [derived] this plant against the anchor, on the POWER basis -- AFW removes decay HEAT */
    POWER_SCALE: 300 / 1775,
    /* [sourced] ch15 table: "Auxiliary feedwater temperature (F) 70 100 100" -- the design point */
    afw_temp_f: 70.0,
    /* [open, UNVERIFIED] the AFW pump SHUTOFF HEAD, 8.3 MPa (1204 psia / 1189 psig).
     *
     * NOT SOURCED, and stated as such (#786). The 2026-09-19 evidence pass across all three
     * lanes' corpora found NO AFW shutoff head, discharge pressure figure, or pump curve:
     * `node tools/find_source.js 'auxiliary feedwater pump.{0,120}(psig|psia|ft head)'` and
     * `'AFW.{0,80}shutoff'` both EXIT 1 (genuine zero, 41 documents, 3 lanes). What the corpus
     * does give is that the gauge is PROTOTYPICAL — Ginna UFSAR ch10 §10.4 (ML20339A040) lists
     * *"Preferred auxiliary feedwater pump discharge pressure"* and *"Standby auxiliary feedwater
     * pump (SAFW) high discharge pressure"* among the control-room indications — and a shutoff
     * head for the WRONG pump (ch15: the high-head safety injection pumps, *"approximately 1500
     * psi"*, which is what the RETIRED engine's `afw_shutoff_mpa: 10.34` had silently borrowed).
     *
     * THE NUMBER IS NOT NEW AND IS NOT INVENTED HERE: 8.3 MPa is the ceiling `pwr2_true_state.js`
     * has always clipped this gauge at. #786 moved it to the plant rather than changing it —
     * exactly the second-copy-held-by-the-consumer defect `ratedGpm` below was written for.
     * Whoever sources a real figure changes it HERE and the gauge follows.
     *
     * PLAUSIBILITY, not evidence: it must exceed the main steam safety valve pop so the pumps can
     * still feed a generator at its safeties — 1189 psig against `pwr2_relief.js`'s sourced
     * 1085 psig, a 104 psi margin. That it is in the right direction is not that it is right. */
    shutoff_mpa: 8.3,
    /* ---- THE TDAFW STEAM SUPPLY (#877) ----------------------------------------------------
     * [sourced, qualitative] the turbine runs on SG steam, tapped upstream of the MSIV: Ginna
     * UFSAR ch10 (ML20339A040) — "tapping off each steam line, is a steam supply line to the
     * turbine-driven auxiliary feedwater pump (TDAFW), the four main steam safety valves (MSSV),
     * and an atmospheric relief valve (ARV)"; WTSM 11.2 (ML11223A294) — the lo-lo level dump
     * interlock exists "to conserve secondary inventory for steaming the turbine-driven
     * auxiliary feedwater pump". And it stops working when the pressure is gone: Ginna TS Bases
     * B 3.7.5 SR 3.7.5.2 (ML20339A221) defers the TDAFW pump test "because there is
     * insufficient steam pressure to perform the test".
     *
     * [sourced] FULL RATED DELIVERY DOWN TO THE MODE 3 / MODE 4 BOUNDARY — the duty the system
     * is designed for. B 3.7.5 APPLICABILITY (ML20339A221): "the AFW System is required to supply
     * enough makeup water to replace the lost SG secondary inventory as the plant cools to MODE 4
     * conditions. In MODE 4, 5, or 6, the SGs are not normally used for heat removal, and the AFW
     * System is not required." Mode 4 is "200 to 350ºF" (same Bases, B 3.4.6, RCS Loops - MODE 4), so
     * the generator pressure at that boundary is Psat(350 degF) = 134.6 psia (0.928 MPa), DERIVED
     * from Layer 0 here, not typed.
     *
     * [physical] NO DELIVERY AT OR BELOW ATMOSPHERIC (14.7 psia, 0.101 MPa): no pressure
     * difference is left to push steam through the turbine.
     *
     * [derived, UNVERIFIED shape] LINEAR between the two. No pressure for the pump's loss is in
     * the corpus (2026-12-21: `find_source.js 'turbine.driven.{0,200}(psig|psia|steam
     * pressure)'` and `'TDAFW.{0,300}(psig|steam pressure)'`, 0 hits, develop corpus; the
     * workbench/backshop lanes have no sources folder). NUREG-1431's SR note ("until [24 hours]
     * after [1000] psig in the steam generator", ML12100A222) is a BRACKETED template placeholder
     * — the #380 trap — and Ginna's own version of that note names Mode 1, not a pressure; it
     * is not used. Real turbine-driven pumps likely run somewhat below 350 degF, so the ramp
     * is PESSIMISTIC inside Mode 4, where the source says AFW is not required anyway. */
    tdafw_full_steam_f: 350.0,
    P_atm_mpa: 0.101325,
    src: 'Ginna UFSAR ch10 & ch15 (ML20339A040 / ML20339A101)'
  };

  function f2c(f) { return (f - 32) * 5 / 9; }
  function gpmToKgs(gpm, rho) { return gpm / GAL_PER_M3 / 60 * (rho === undefined ? 1000 : rho); }

  function mdafwRatedKgs() { return gpmToKgs(AFW.mdafw_ginna_gpm * AFW.POWER_SCALE, 1000); }
  function tdafwRatedKgs() { return gpmToKgs(AFW.tdafw_ginna_gpm * AFW.POWER_SCALE, 1000); }

  /* THE COMBINED RATING IN GPM — the denominator `afw_flow_normalized` is taken against
   * (stepAFW: `rated = mdafwRatedKgs() + tdafwRatedKgs()`), expressed in the unit the SOURCE
   * quotes and the board renders. Derived from the same two sourced points and the same power
   * scale, not retyped: 510 gpm x 300/1775 = 86.2 gpm.
   *
   * WHY IT IS PUBLISHED (#557). The board renders AFW flow as `indication x full_scale` and
   * held its own literal full scale — 640 gpm, which was the RETIRED plant's basis (its
   * `afw_flow_normalized` was a fraction of RATED FEED, full AFW being 0.15 of it, so
   * 0.15 x 640 = 96 gpm read correctly there). This plant renormalized the same instrument to
   * AFW's OWN rating, and the board constant did not move: measured on a loss of main feedwater,
   * 213 gpm shown against 28.8 gpm (1.81 kg/s) delivered, 7.40x. A second copy of a plant
   * constant, held by the consumer — the class control_kernel's getInterlockState comment
   * already names. The plant says its own number instead. */
  /* tdafwSteamFactor(P) -> 0..1, the fraction of its rated flow the TDAFW turbine can drive off
   * a generator at P MPa absolute (#877). Sources and the declared shape: AFW.tdafw_full_steam_f.
   * ABSENT pressure means full steam — every Layer-5 fixture and old caller behaves as before. */
  function tdafwFullSteamMpa() { return W.P_sat(f2c(AFW.tdafw_full_steam_f)); }
  function tdafwSteamFactor(P_mpa) {
    if (P_mpa === undefined || P_mpa === null) return 1;
    var lo = AFW.P_atm_mpa, hi = tdafwFullSteamMpa();
    var f = (P_mpa - lo) / (hi - lo);
    return isFinite(f) ? Math.min(1, Math.max(0, f)) : 0;
  }

  function ratedGpm() { return (AFW.mdafw_ginna_gpm + AFW.tdafw_ginna_gpm) * AFW.POWER_SCALE; }

  function createAFW(opts) {
    opts = opts || {};
    return {
      /* Lineup only. NOTHING here decides to start AFW -- Lo-Lo SG level, an SI signal, loss of
       * both main feed pumps, station blackout -- that is the control layer's (HR5), the same
       * split pwr2_eccs.js draws. Since 2026-08-20 pwr2_protection.js reports those starts
       * (the SGLL block: lo-lo + SI built, the other two declared deferred) and the engine
       * facade sets these booleans off its latches -- this file still decides nothing. */
      mdafwRunning: opts.mdafwRunning === undefined ? false : !!opts.mdafwRunning,
      tdafwRunning: opts.tdafwRunning === undefined ? false : !!opts.tdafwRunning,
      /* the selector (owner, 2026-12-23): AUTO arms the automatic starts, STOP disarms them. Read by the protection driver
       * `afw_auto`, never by stepAFW. An old save has none and was armed (migrated in the shell). */
      auto: opts.auto === undefined ? true : !!opts.auto,
      mdafwAvail: opts.mdafwAvail === undefined ? 1 : opts.mdafwAvail,
      tdafwAvail: opts.tdafwAvail === undefined ? 1 : opts.tdafwAvail,
      /* THE DISCHARGE BLOCK (#507 wave 6) — the TMI-2 tagged-shut valves: downstream of
       * BOTH pumps, so blocking dead-heads the whole system while every run flag stands.
       * The old engine's afw_failure shape; afw_blocked reports it on the contract. */
      blocked: opts.blocked === undefined ? false : !!opts.blocked,
      /* THE FLOW CONTROL VALVES (#562) — 0..1, and 1 is the boot state, so a plant that never
       * touches them behaves exactly as this module did before.
       *
       * WHY THIS EXISTS AT ALL. Until 2026-08-27 this layer had NO level input and no throttle:
       * `rated x avail`, an on/off. Nothing upstream tapered it either — pwr2_protection LATCHES
       * the pumps on and pwr2_engine re-asserts them every step — so a plain loss of main
       * feedwater filled the generator without bound. THE CONTRACT ALREADY SAID OTHERWISE:
       * `Blueprint/CONTEXT.md` defines afw_flow_normalized as "capacity x throttle x level
       * hold", `afw_throttle_pct` is a declared control-state field that pwr2_shell hard-coded
       * to 100/0, and the Indications tab told the player "this plant's auxiliary feed is
       * level-controlled". The retired engine had both halves (pwr_engine's afw_throttle_frac,
       * pwr_config's afw_level_target 32.0). PWR2 kept the copy and dropped the mechanism.
       *
       * SOURCED, and it is the OPERATOR'S valve, not an automatic one — the level hold lives in
       * the control layer where the player can take it off AUTO (owner ruling, 2026-08-27):
       *   WAT 05 Transients (ML11216A094): *"It is necessary to throttle AFW flow to control RCS
       *   temperature at this point. One symptom that AFW flow needs to be throttled is closure
       *   of all steam dump valves."*
       *   WTSM 7.2 (ML11223A246): *"the AFW flow control valves are throttled closed. The steam
       *   generator water levels are maintained at the appropriate values."*
       *
       * ONE VALVE FOR BOTH TRAINS, deliberately. A real multi-loop plant throttles per steam
       * generator; this plant has ONE, so a per-train split would be two controls the player
       * cannot tell apart (DESIGN_CRITERIA Q4). It sits DOWNSTREAM of both pumps, the same
       * place `blocked` sits and for the same reason, and `afw_throttle_pct` is a single
       * contract field. DECLARED: no valve stroke time — the demand lands in one step. */
      throttle: opts.throttle === undefined ? 1 : Math.min(1, Math.max(0, +opts.throttle)),
      delivered_kg: opts.delivered_kg === undefined ? 0 : opts.delivered_kg
    };
  }

  /* stepAFW(af, dt, drivers) -> {mdafw_kgs, tdafw_kgs, total_kgs, mdafw_running, tdafw_running,
   *                     h_kJkg, delivered_kg, afw_flow_normalized}
   *
   * Returns a plain kg/s and enthalpy rather than a Layer 3 `sources` entry -- AFW feeds the
   * SECONDARY, and pwr2_sg.js's `drivers.feed` already takes exactly this shape (kg/s). A caller
   * adds this to whatever main feedwater is still running rather than replacing it, the same
   * "merge, do not displace" rule pwr2_sources.js's `heats` map follows for RHR.
   *
   * drivers.mdafw_power_ok (#507 wave 4): the MOTOR-driven pump is a vital load -- it rides
   * the diesels through a LOOP and dies in a station blackout. Absent means powered. The
   * TURBINE-driven pump is steam-driven and takes NO power driver -- WTSM 5.7.5's "all decay
   * heat removal systems, except the turbine-driven AFW pump, also fail" is the sourced
   * DO-NOT-GATE note this signature enforces by not having a td_power_ok at all. An unpowered
   * demanded pump is RUNNING with no flow (#200 split), never SECURED.
   *
   * drivers.sg_pressure_mpa (#877): the generator's TRUE pressure, MPa absolute — the steam the
   * TDAFW turbine runs on. It scales the TURBINE train only (tdafwSteamFactor); the motor pump
   * never reads it. Absent means full steam. drivers.steam_line_break === true overrides it to
   * full steam: the intact generator drives the turbine (header). A demanded TDAFW with no steam is RUNNING with no
   * flow and no turning shaft — the same split as a dead motor. */
  function stepAFW(af, dt, drivers) {
    var mdPowered = !drivers || drivers.mdafw_power_ok !== false;
    /* a steam-line break: the turbine draws on the intact line (header, #877 critic H1) */
    var steamF = (drivers && drivers.steam_line_break === true) ? 1
      : tdafwSteamFactor(drivers ? drivers.sg_pressure_mpa : undefined);
    /* the tagged-shut discharge valves dead-head BOTH trains — delivery only, never demand */
    var open = !af.blocked;
    /* THE FLOW CONTROL VALVES (#562) — DELIVERY ONLY, never demand, exactly like `blocked`
     * above and for the same reason: a throttled-shut pump is RUNNING with no flow, not
     * SECURED (the #200/#329/#332 split this file's own header already enforces for power).
     * Absent state means wide open, so an old save and a Layer-5 fixture both behave as
     * before. */
    var thr = af.throttle === undefined ? 1 : Math.min(1, Math.max(0, af.throttle));
    /* avail defaults to 1 when ABSENT, not to NaN (#786). `createAFW` always sets it, so this is
     * identical for every engine-built state; a hand-built Layer-5 fixture that omits it used to
     * get `Math.max(0, undefined)` = NaN and silently poison the whole feed term. */
    var mdAvail = Math.max(0, af.mdafwAvail === undefined ? 1 : af.mdafwAvail);
    var tdAvail = Math.max(0, af.tdafwAvail === undefined ? 1 : af.tdafwAvail);
    var md = (open && af.mdafwRunning && mdPowered) ? mdafwRatedKgs() * mdAvail * thr : 0;
    var td = (open && af.tdafwRunning) ? tdafwRatedKgs() * tdAvail * thr : 0;
    td *= steamF;                                    /* #877: no steam, no turbine */
    var total = md + td;
    af.delivered_kg += total * dt;
    var rated = mdafwRatedKgs() + tdafwRatedKgs();

    return {
      mdafw_kgs: md, tdafw_kgs: td, total_kgs: total,
      /* DEMAND, reported separately from delivery — the house split (#200/#329/#332): a
       * demanded pump with avail 0 is RUNNING with no flow, not SECURED. */
      mdafw_running: !!af.mdafwRunning, tdafw_running: !!af.tdafwRunning,
      /* IS A SHAFT ACTUALLY TURNING — the THIRD reading, and the one a DISCHARGE-PRESSURE gauge
       * needs (#786). The house split above is demand-vs-delivery, and neither half answers it:
       * `mdafw_running` is DEMAND and stands true on a dead motor in a station blackout, while
       * `total_kgs > 0` is DELIVERY and goes to zero the moment the throttle valve shuts with the
       * pump spinning happily behind it. A pump develops head iff it is demanded, its drive is
       * there, and it has not failed — which is exactly the three terms of `md`/`td` above MINUS
       * the two that are downstream of the pump (`blocked`, `thr`). The TDAFW train takes no
       * power term by design (WTSM 5.7.5, the do-not-gate note in this function's header). */
      mdafw_turning: !!af.mdafwRunning && mdPowered && mdAvail > 0,             // each shaft by itself (the board draws both pumps)
      tdafw_turning: !!af.tdafwRunning && tdAvail > 0 && steamF > 0,
      pump_turning: (!!af.mdafwRunning && mdPowered && mdAvail > 0) ||
                    (!!af.tdafwRunning && tdAvail > 0 && steamF > 0),
      blocked: !!af.blocked,
      throttle: thr,
      tdafw_steam_factor: steamF,
      /* THE CONSTANT TRAVELS WITH THE RESULT (#786), the same idiom `adv_rated_kgs` uses for the
       * relief layer: the contract shim reads step RESULTS off ctx and calls into no layer, so a
       * shutoff head it had to import would either be a second copy held by the consumer (which
       * is what 8.3 WAS) or a new dependency across that boundary. */
      shutoff_mpa: AFW.shutoff_mpa,
      h_kJkg: W.h_l(f2c(AFW.afw_temp_f), 0.1),      /* near-atmospheric CST, cold */
      delivered_kg: af.delivered_kg,
      afw_flow_normalized: rated > 0 ? total / rated : 0
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.afw = {
    AFW: AFW, mdafwRatedKgs: mdafwRatedKgs, tdafwRatedKgs: tdafwRatedKgs, ratedGpm: ratedGpm,
    createAFW: createAFW, stepAFW: stepAFW, gpmToKgs: gpmToKgs,
    tdafwSteamFactor: tdafwSteamFactor, tdafwFullSteamMpa: tdafwFullSteamMpa
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
