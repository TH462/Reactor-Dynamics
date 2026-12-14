/* pwr2_eccs.js — Layer 5: EMERGENCY CORE COOLING. (#479)
 *
 * Reads Layers 0-4. Layer 5's third system, after the SG secondary and CVCS.
 *
 * ---------------------------------------------------------------------------------------
 * THIS IS HYDRAULICS ONLY. **NOTHING HERE DECIDES WHEN TO INJECT.**
 *
 * Actuation — the safety injection signal, its permissives, its blocks — is CONTROL, and putting
 * it in the engine is the mistake HR5 exists to prevent. This file answers exactly one question:
 * *given a pump lined up and an RCS at pressure P, how much flow gets in?* The answer is a
 * SOURCED CURVE, and the curve's shape is the whole educational point.
 *
 * ---------------------------------------------------------------------------------------
 * THE SOURCE IS A REAL PUMP CURVE, NOT A CONSTANT — Ginna UFSAR Table 15.6-17, verbatim:
 *
 *   "R. E. Ginna High Head Safety Injection (HHSI) Flow Versus Pressure
 *    Pressure (psia) Flow (gpm)
 *    14.7 300 / 114.7 300 / 214.7 300 / 314.7 300 / 414.7 300 / 514.7 300 / 614.7 289 /
 *    714.7 273 / 814.7 253 / 914.7 229 / 1014.7 201 / 1114.7 167 / 1214.7 125 /
 *    1314.7 62 / 1389.7 0"
 *
 *   "R. E. Ginna Low Head Safety Injection (LHSI) Flow Versus Pressure
 *    Pressure (psia) Flow (gpm)
 *    14.7 1200 / 20 1176 / 40 1083 / 60 980 / 80 866 / 100 735 / 120 570 / 140 220 /
 *    214.7 0"
 *
 * **WHY A CURVE AND NOT A NUMBER IS THE POINT.** Both pumps have a SHUTOFF HEAD: HHSI delivers
 * nothing above 1389.7 psia, LHSI nothing above 214.7. So an RCS that has not depressurised gets
 * NO EMERGENCY COOLING, however many pumps are running — and the operator action that makes ECCS
 * work is the one that lowers pressure. A constant-flow ECCS would teach that injection is
 * automatic and unconditional, which is the opposite of the lesson and the opposite of TMI.
 *
 * The two curves also cross a REGIME BOUNDARY at ~215 psia: above it only the high-head train
 * contributes; below it the low-head train delivers four times as much. That step is why "get the
 * plant below the RHR/LHSI cut-in" is a procedure step and not a preference.
 *
 * ---------------------------------------------------------------------------------------
 * SCALING: **POWER, NOT VOLUME — AND THAT IS DELIBERATELY THE OPPOSITE OF CVCS.**
 *
 * CVCS volume-scales because charging and letdown move a FRACTION OF INVENTORY PER MINUTE and
 * boration moves PPM PER MINUTE; both are volume-normalised by what they are for. ECCS is sized
 * by a different duty: it must carry away DECAY HEAT and keep the core covered, and decay heat is
 * a fraction of RATED POWER. Two systems, two purposes, two bases — stated here rather than left
 * as an apparent inconsistency for someone to "tidy up".
 *
 *     volume basis  x0.1631 -> HHSI 48.9 gpm     (what CVCS uses)
 *     power basis   x0.1974 -> HHSI 59.2 gpm     USED, per pump; two pumps run (HHSI_PUMPS, #140)
 *
 * The gate reports both. The honest counter-argument, recorded because it is real: the REFILL
 * phase of a large break is a volume duty, not a power one, and this plant carries 17 % less water
 * per MWt than Ginna — so power-scaling gives it proportionally MORE refill capacity than the
 * anchor plant has. That is the conservative direction for the phase this plant is least able to
 * model, and the large break is in any case a DECLARED DEMONSTRATION rather than a design
 * requirement (owner ruling, 2026-08-14).
 *
 * ---------------------------------------------------------------------------------------
 * ---------------------------------------------------------------------------------------
 * THE COLD-LEG INJECTION ACCUMULATOR (#511 — was a declared omission until 2026-08-24).
 *
 * ONE accumulator (single-loop plant; the reference plant carries one per cold leg — WTSM 5.2,
 * ML11223A220: "One accumulator is attached to each of the cold legs"). An honest tank, not a
 * curve: borated water under a nitrogen cover, and *"Should the RCS pressure fall below the
 * accumulator pressure, the check valves unseat, and borated water is immediately forced into
 * the RCS by the expansion of the nitrogen volume"* [sourced, same doc §5.2.4.1]. The cover gas
 * expands ISOTHERMALLY as the tank empties (the discharge takes tens of seconds against a large
 * metal tank — the isothermal end of the polytropic band, [derived]), so the driving pressure
 * FALLS as it discharges and the tank stops itself if the RCS holds an intermediate pressure —
 * the state-not-a-curve behaviour the old omission note said this component needed.
 *
 * SOURCED NUMBERS:
 *   cover pressure   650 psig normal / 600 psig minimum  [sourced — WTSM Table 5.2-2]
 *   fill fraction    tank ~2/3 water, 1/3 nitrogen       [sourced — WTSM §5.2.4.1]
 *   water volume     0.435 x RCS volume                  [sourced — Ginna UFSAR T15.6-15 via the
 *                    #408 identity the old engine carries: 2x1,115 ft3 against a 5,123 ft3 RCS;
 *                    the volume itself is DERIVED from this plant's own Layer-1 node volumes]
 *   discharge class  full dump in ~36 s at design dP     [sourced — same Ginna table; the flow
 *                    coefficient below is solved against it, not fitted]
 *   boron            the RWST concentration              [sourced — WTSM §5.2.4.1: "about the
 *                    same as that of the RWST"]
 *   water temp       100-150 degF operating band, mid    [sourced band — WTSM Table 5.2-2]
 *
 * PASSIVE — deliberately NOT gated on ac_available: "The accumulators are passive components,
 * since no operator or control actions are required in order for them to perform their function"
 * [sourced], and CONTEXT §6.3's blackout note says the same. The one lever is the motor-operated
 * ISOLATION VALVE, and its administrative lock (power removed above 1600 psig pressurizer
 * pressure — Ginna TS Bases B 3.5.1) is the SHELL's refusal, not physics here (HR5).
 *
 * NITROGEN INJECTION AFTER EMPTY IS UNMODELED, declared — a real drained accumulator can blow
 * cover gas into the RCS; this one just stops.
 *
 * DECLARED OMISSIONS (unchanged).
 *   NO RECIRCULATION, no sump, no switchover. Injection draws from an infinite RWST.
 *   NO HEAT REMOVAL PATH — this layer delivers cold water; where the heat goes is the loop's.
 *
 * UNITS ARE SI INTERNALLY. P MPa · mdot kg/s.  The sourced curves are psia/gpm and are converted
 * once, at load, so the table in this file stays byte-comparable with the document.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W = RD && RD.water;

  var PSI_PER_MPA = 145.038, GAL_PER_M3 = 264.172;

  /* THE SOURCED TABLES, IN THE DOCUMENT'S OWN UNITS so they can be diffed against it by eye. */
  var HHSI_PSIA_GPM = [
    [14.7, 300], [114.7, 300], [214.7, 300], [314.7, 300], [414.7, 300], [514.7, 300],
    [614.7, 289], [714.7, 273], [814.7, 253], [914.7, 229], [1014.7, 201], [1114.7, 167],
    [1214.7, 125], [1314.7, 62], [1389.7, 0]
  ];
  var LHSI_PSIA_GPM = [
    [14.7, 1200], [20, 1176], [40, 1083], [60, 980], [80, 866], [100, 735], [120, 570],
    [140, 220], [214.7, 0]
  ];

  /* POWER BASIS — declared above. 300 MWt against Ginna's ~1520 MWt. */
  var POWER_SCALE = 300 / 1520;

  /* HIGH-HEAD PUMPS DELIVERING: TWO (#140, 2026-12-14). Table 15.6-17 is ONE PUMP'S DELIVERED
   * FLOW, not the system's, and until this constant the plant ran it as the whole high-head train.
   *   - The table is a large-break bound: "Minimum SI flow is assumed" (ch15 §15.6.4.2.4.1 item e),
   *     "Single failure ECCS: Loss of one train of SI" (Table 15.6-16 item 3.0 i; ch15 ML20339A101),
   *     and the large-break single failure is "one train of SI fails, leaving one LHSI pump and one
   *     HHSI pump operable" (§15.6.4.2 item i). [derived: the table is one pump's curve]
   *   - Cross-check: the table's low-pressure plateau, 300 gpm, is Table 6.3-3's per-pump
   *     "Design flow rate, gpm 300" (UFSAR ch6 Rev 29, ML20339A065; "Number 3"); the same table's
   *     "Maximum flow rate, gpm 625" is runout, which the curve's flat 300 gpm floor does not reach.
   *   - With no broken injection line both minimum pumps deliver: "Minimum safety injection
   *     consists of two-out-of-three safety injection pumps in operation with each pump delivering
   *     flow to a cold leg" (ch15 §15.1.5.4.1 item F); "Three safety injection pumps (50% capacity
   *     each)" (ch6 §6.3.2.1.2).
   * TWO, NOT THREE — the single-failure minimum, [declared, conservative]: with offsite power all
   * three start, and the third pump's split across the two lines is not in the corpus.
   * WHAT IT CHANGES (MEASURED 2026-12-14, hot_full_power, loss of all feed, bleed and feed at 10 %
   * wide range, charging in AUTO): 1 pump: 2.46 kg/s (39 gpm) at 1010 psig against 4.9 kg/s of
   * saturated liquid out the PORV, core uncovered at 77:42, clad 1987 degF. 2 pumps: covered,
   * inventory floor 87 %. The document check reads ONE pump (`scale` given).
   *
   * THE SPILLING LINE (#140 critic M1, 2026-12-14). Ginna's high-head lines are NOT HEADERED: each
   * pump feeds one loop's cold leg, and "high-pressure safety injection flow is always directed to
   * the cold legs of both loops if one of the three pumps should fail" (ch6 §6.3.2.3.2, the 871A/B
   * interlock). A cold-leg break therefore spills the broken loop's line: "the branch line with
   * least resistance (Loop B) is spilling rather than injecting to the RCS. However, the high-head
   * safety injection pumps for Ginna are not headered; therefore, the spilling assumption has no
   * other effect on delivered flow" (ch15 §15.6.4.1.4.2). MODELLED AS DISPLACEMENT (#140 critic
   * round 2, N1): the break is a hole in the cold-leg pipe and its critical flow caps what leaves
   * through it. While a COLD-LEG break is open, spill = min(hh / HHSI_LINES, break flow) of the
   * high-head water leaves through the break IN PLACE OF reactor coolant, not on top of it: the
   * vessel receives hh - spill, the break passes spill of RWST water plus (break - spill) of its
   * node's coolant, and containment receives exactly the break flow. The caller passes the break's
   * flow THIS step (`drivers.cold_leg_break_kgs`; the engine solves the break before this module);
   * the spill's mass and RWST enthalpy are handed back (`spill_kgs`, `spill_h`) for the engine to
   * debit from the break's coolant sink. NOT applied to the low-head train:
   * "The Ginna residual heat removal pumps inject directly to the reactor vessel in the upper plenum
   * region" (§15.6.4.1.3.2), a line no cold-leg break can spill. NOT applied to a hot-leg break, the
   * relief valve or an SGTR (no injection line opens onto them). DECLARED: the spill is a METHOD
   * CHOICE in the source ("Westinghouse LOCA methodology conservatively assumes that one of the
   * injection lines is spilling"); kept because the broken loop's line does open onto the break,
   * and bounded by displacement so it changes where the injected water goes, never how much the
   * hole passes. The spilled flow is the line's share of the curve at RCS pressure. */
  var HHSI_PUMPS = 2;
  /* [sourced] two cold-leg injection lines, one per loop (ch6 §6.3.2.3.2); one spills on a cold-leg break */
  var HHSI_LINES = 2;
  var VOLUME_SCALE_REF = 0.16312;      /* what CVCS uses; carried only so the gate can report it */

  /* Linear interpolation on the sourced points, CLAMPED AT BOTH ENDS.
   *   - above the last pressure: 0. That is the shutoff head and it is the physics.
   *   - below the first pressure: the first flow. The curve is flat there in the document and a
   *     pump does not deliver more because containment is at 5 psia rather than 14.7. */
  function interp(tbl, P_psia) {
    /* NO EARLY RETURN ABOVE THE TABLE, and removing it was a real fix rather than a tidy-up.
     * It read `if (P_psia >= last[0]) return 0;` -- redundant above the table, because the bracket
     * loop finds nothing there and falls through to `return 0` anyway. But at EXACTLY the shutoff
     * pressure it short-circuited, so THE LAST ROW'S VALUE WAS NEVER READ and could have said
     * anything: an adversarial mutation changing [1389.7, 0] to [1389.7, 5] passed every check,
     * including the one that diffs every point against the document.
     *
     * A guard that is redundant in the case it was written for, and load-bearing in a case nobody
     * considered, is worse than no guard -- it makes the masked value untestable while looking
     * like defence in depth. */
    if (P_psia <= tbl[0][0]) return tbl[0][1];
    for (var i = 0; i < tbl.length - 1; i++) {
      var a = tbl[i], b = tbl[i + 1];
      if (P_psia >= a[0] && P_psia <= b[0]) {
        var t = (P_psia - a[0]) / (b[0] - a[0]);
        return a[1] + t * (b[1] - a[1]);
      }
    }
    return 0;                       /* above the table: THE SHUTOFF HEAD */
  }

  function gpmToKgs(gpm, rho) { return gpm / GAL_PER_M3 / 60 * (rho === undefined ? 1000 : rho); }

  /* Flow at RCS pressure, in kg/s, SCALED. `scale` lets the gate ask for the unscaled Ginna curve
   * so the sourced numbers can be checked against the document without arithmetic in the way. */
  function hhsiFlow(P_mpa, scale) {
    /* the PLANT's flow (no scale given): HHSI_PUMPS pumps, power-scaled. With `scale`: ONE
     * Ginna pump's document curve times that scale — the table check reads it byte for byte. */
    var s = scale === undefined ? POWER_SCALE * HHSI_PUMPS : scale;
    return gpmToKgs(interp(HHSI_PSIA_GPM, P_mpa * PSI_PER_MPA) * s, 1000);
  }
  function lhsiFlow(P_mpa, scale) {
    var s = scale === undefined ? POWER_SCALE : scale;
    return gpmToKgs(interp(LHSI_PSIA_GPM, P_mpa * PSI_PER_MPA) * s, 1000);
  }

  var ECCS = {
    HHSI_PSIA_GPM: HHSI_PSIA_GPM,
    LHSI_PSIA_GPM: LHSI_PSIA_GPM,
    POWER_SCALE: POWER_SCALE,
    hhsi_pumps: HHSI_PUMPS,      /* [sourced minimum, #140] pumps delivering; the curve is per pump */
    hhsi_lines: HHSI_LINES,      /* [sourced] injection lines; a cold-leg break spills one (#140 M1) */
    VOLUME_SCALE_REF: VOLUME_SCALE_REF,
    /* [sourced] shutoff heads, read off the tables rather than restated */
    hhsi_shutoff_psia: HHSI_PSIA_GPM[HHSI_PSIA_GPM.length - 1][0],
    lhsi_shutoff_psia: LHSI_PSIA_GPM[LHSI_PSIA_GPM.length - 1][0],
    /* [sourced] injected water is RWST water: cold, and borated at the RWST concentration.
     * ML11223A220 gives the 2,000-2,500 ppm band; the top is used for the same reason CVCS's
     * boric acid tank does — a borating source that cannot out-borate the RCS is not one. */
    rwst_temp_c: 21.1,          // [sourced] 70 degF RWST, the usual technical-specification floor
    rwst_boron_ppm: 2500        // [sourced] ML11223A220, top of the band
  };

  /* ---- THE ACCUMULATOR (#511) — constants per the header block ---------------------------- */
  var FT3_M3 = 0.0283168;
  var ACC = {
    /* p_min_mpa (600 psig, the LCO minimum) WAS HERE AND IS DELETED *(OWNER, 2026-09-03: "Remove
     * the extra constant.")*. It was `[sourced]`-tagged, carried a real citation and a round
     * value, and was READ NOWHERE — and that is exactly why it did damage: the manual set quoted
     * it as the cover gas ELEVEN times across chapters 04, 05 and 12, including 12's trust-class
     * table at trust High, while `p0_mpa` one line above carried the pressure the tank actually
     * sits at. Measured cost of believing it: opening the discharge isolation valve at 609 psia,
     * which the 600 psi figure endorses, backfeeds the tanks 100 % -> 97.2 % and drags boron
     * 918 -> 940 ppm, accepted with no refusal (#608 item 4, #609).
     *
     * DO NOT RE-ADD IT AS DOCUMENTATION. If the LCO minimum is ever needed it belongs where it is
     * used, not in a constants block where the next reader cannot tell it from a live setpoint —
     * that indistinguishability is the whole defect, and nothing gates it. */
    p0_mpa: (650 + 14.7) / PSI_PER_MPA,     // [sourced] 650 psig normal cover pressure (WTSM T5.2-2)
    capacity_frac: 0.435,                   // [sourced] Ginna T15.6-15 via the #408 identity: water = 0.435 x RCS volume
    discharge_s: 36,                        // [sourced] same table — full dump in the ~36 s class
    water_temp_c: 48.9,                     // [sourced band] 100-150 degF operating, midpoint 120 degF
    admin_lock_psig: 1600                   // [sourced] B 3.5.1 / WTSM 5.2.4.1 — power removed from the MOV above it (SHELL enforces)
  };

  /* Volumes DERIVED from this plant's own Layer-1 geometry, resolved once at load — the same
   * "derive, don't type" rule rhoRated follows in pwr2_sources. */
  function accGeometry() {
    var GEO = RD.geometry;
    /* the whole RCS INCLUDING the pressurizer — which since #583 is the Layer-5 vessel and not
     * a ring node, so this must be GEO.rcsVolume() and not a bare `Σ NODES` (that sum stopped
     * being the plant the moment the phantom node went; it would have shrunk the accumulator
     * 15 % while the comment still claimed "incl. pressurizer") */
    var vRcs = GEO.rcsVolume();                                // m3
    var w0 = ACC.capacity_frac * vRcs;                          // m3 water
    return { w0_m3: w0, vg0_m3: w0 / 2 };                       // 2/3 water -> gas space = w0/2
  }

  function createAccumulator(opts) {
    opts = opts || {};
    var g = accGeometry();
    return {
      water_m3: opts.water_m3 === undefined ? g.w0_m3 : opts.water_m3,
      w0_m3: g.w0_m3, vg0_m3: g.vg0_m3,
      /* the ISOLATION valve — default OPEN (the at-power lineup, SR 3.5.1.1); the shutdown
       * preset boots it CLOSED (sourced: closed in Mode 3 below 1600 psig and Modes 4/5/6) */
      valve_open: opts.valve_open === undefined ? true : !!opts.valve_open,
      discharged_kg: 0
    };
  }

  /* Cover-gas pressure NOW: isothermal expansion of the fixed nitrogen charge into the space
   * the discharged water vacated. P·V = P0·V0. */
  function accPressure(ac) {
    var vg = ac.vg0_m3 + (ac.w0_m3 - ac.water_m3);
    return vg > 0 ? ACC.p0_mpa * ac.vg0_m3 / vg : ACC.p0_mpa;
  }

  /* Flow coefficient SOLVED against the sourced ~36 s full-dump class rather than fitted:
   * k = M0 / (36 s x sqrt(P0/2)), i.e. the mean driving head of a full blowdown discharge
   * (cover pressure falling toward its empty-tank value against a depressurized RCS). The
   * gate MEASURES the resulting empty time; this is the anchor, not the assertion. */
  var _accK = null;
  function accK() {
    if (_accK === null) {
      var g = accGeometry();
      var m0 = g.w0_m3 * W.rho_l(ACC.water_temp_c, ACC.p0_mpa);
      _accK = m0 / (ACC.discharge_s * Math.sqrt(ACC.p0_mpa / 2));
    }
    return _accK;
  }

  function createECCS(opts) {
    opts = opts || {};
    return {
      /* Lineup only. NOTHING here decides to inject — that is the control layer's (HR5). */
      hhsiRunning: opts.hhsiRunning === undefined ? false : !!opts.hhsiRunning,
      lhsiRunning: opts.lhsiRunning === undefined ? false : !!opts.lhsiRunning,
      /* fraction of nameplate available: 1 = both trains, 0.5 = one of two, 0 = failed */
      hhsiAvail: opts.hhsiAvail === undefined ? 1 : opts.hhsiAvail,
      lhsiAvail: opts.lhsiAvail === undefined ? 1 : opts.lhsiAvail,
      injected_kg: opts.injected_kg === undefined ? 0 : opts.injected_kg,
      /* high-head water that left through a cold-leg break's spilling line (#140 M1) */
      spilled_kg: opts.spilled_kg === undefined ? 0 : opts.spilled_kg,
      /* the passive tank (#511) */
      acc: createAccumulator(opts.acc)
    };
  }

  /* stepECCS(ec, sys, dt, drivers) -> {hhsi_kgs, lhsi_kgs, total_kgs, sources, ...}
   * `sources` is Layer 3's boundary-mass shape, so the caller hands it straight to stepPlant.
   * drivers.ac_available (#507 wave 4): the SI pumps are VITAL loads — diesel-carried through
   * a LOOP, dead in a station blackout (WTSM 5.7.5's "all decay heat removal systems ... also
   * fail"). Absent means powered. The run flags and the avail FAILURE fractions stay separate
   * seats: a failed train and an unpowered one are different facts with different recoveries. */
  function stepECCS(ec, sys, dt, drivers) {
    var P = sys.P;
    /* #585 — A HELD PLANT ACCEPTS NO INJECTION. Once the core latches `beyond_model` its mass is
     * frozen, so a train that kept delivering would DESTROY the water it discharged (the break's
     * mirror image: it was creating mass at 49 kg/s into containment). Zero flow, and the
     * accumulator keeps its water — the tank must not drain into a plant that refuses it. */
    if (sys.beyond_model === true) {
      var ac0 = ec.acc;
      return {
        hhsi_kgs: 0, lhsi_kgs: 0, acc_kgs: 0, total_kgs: 0, spill_kgs: 0, spill_h: 0,
        injected_kg: ec.injected_kg,
        acc_water_frac: ac0 ? (ac0.w0_m3 > 0 ? ac0.water_m3 / ac0.w0_m3 : 0) : 0,
        acc_pressure_mpa: ac0 ? accPressure(ac0) : 0,
        acc_valve_open: ac0 ? ac0.valve_open === true : false,
        hhsi_shutoff: P * PSI_PER_MPA >= ECCS.hhsi_shutoff_psia,
        lhsi_shutoff: P * PSI_PER_MPA >= ECCS.lhsi_shutoff_psia,
        held: true, running: false,
        sources: []
      };
    }
    var powered = !drivers || drivers.ac_available !== false;
    var hh = (ec.hhsiRunning && powered) ? hhsiFlow(P) * Math.max(0, ec.hhsiAvail) : 0;
    var lh = (ec.lhsiRunning && powered) ? lhsiFlow(P) * Math.max(0, ec.lhsiAvail) : 0;
    /* THE SPILLING LINE (header, #140 M1, critic round 2 N1): drivers.cold_leg_break_kgs = the open
     * cold-leg break's flow this step. One of the HHSI_LINES lines discharges into the break, not the
     * vessel, CAPPED by what the hole passes (displacement, not addition). Its flow is split off the
     * pump total here and returned for the engine; `hhsi_kgs` and `total_kgs` stay DELIVERED. */
    var brkKgs = drivers && drivers.cold_leg_break_kgs > 0 ? drivers.cold_leg_break_kgs : 0;
    var spill = (brkKgs > 0 && hh > 0) ? Math.min(hh / HHSI_LINES, brkKgs) : 0;
    hh -= spill;
    if (dt > 0) ec.spilled_kg = (ec.spilled_kg || 0) + spill * dt;

    /* THE ACCUMULATOR (#511): passive, so NOT behind `powered` (header). Flow whenever the
     * cover gas beats the RCS and the isolation valve is open; sqrt(dP) through the line,
     * capped by the water that is actually left. The check valves are the > comparison. */
    var acFlow = 0;
    var ac = ec.acc;
    if (ac && ac.valve_open && ac.water_m3 > 0) {
      var Pg = accPressure(ac);
      if (Pg > P) {
        acFlow = accK() * Math.sqrt(Pg - P);
        var rho = W.rho_l(ACC.water_temp_c, Pg);
        var maxKgs = ac.water_m3 * rho / (dt > 0 ? dt : 1);
        if (acFlow > maxKgs) acFlow = maxKgs;
        if (dt > 0) {
          ac.water_m3 = Math.max(0, ac.water_m3 - acFlow * dt / rho);
          ac.discharged_kg += acFlow * dt;
        }
      }
    }

    var total = hh + lh + acFlow;
    ec.injected_kg += total * dt;

    /* RWST water at its sourced temperature. Injected into the COLD LEG, which is where a
     * Westinghouse plant's ECCS ties in and also where it does the most good and the most
     * thermal-shock harm — both teachable, neither decided here. The accumulator's water is
     * warmer (its sourced operating band) but lands on the same node; one blended source. */
    var h_inj = W.h_l(ECCS.rwst_temp_c, P);
    var h_acc = W.h_l(ACC.water_temp_c, P);
    var srcs = [];
    if (hh + lh > 0) srcs.push({ node: 'cold_leg', mdot: hh + lh, h: h_inj });
    if (acFlow > 0) srcs.push({ node: 'cold_leg', mdot: acFlow, h: h_acc });

    return {
      hhsi_kgs: hh, lhsi_kgs: lh, acc_kgs: acFlow, total_kgs: total,
      /* the spilling line's flow and enthalpy (RWST water): the engine debits it from the break's coolant sink */
      spill_kgs: spill, spill_h: spill > 0 ? h_inj : 0,
      injected_kg: ec.injected_kg,
      /* the tank's published state (§6.3 fields the board's card reads) */
      acc_water_frac: ac ? (ac.w0_m3 > 0 ? ac.water_m3 / ac.w0_m3 : 0) : 0,
      acc_pressure_mpa: ac ? accPressure(ac) : 0,
      acc_valve_open: ac ? ac.valve_open === true : false,
      /* REPORTED so a caller can see WHY flow is zero without re-deriving it. A shutoff head is
       * not a failure and must not read like one. */
      hhsi_shutoff: P * PSI_PER_MPA >= ECCS.hhsi_shutoff_psia,
      lhsi_shutoff: P * PSI_PER_MPA >= ECCS.lhsi_shutoff_psia,
      running: powered && (ec.hhsiRunning || ec.lhsiRunning),   // a pump is turning, flow or not
      sources: srcs
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.eccs = {
    ECCS: ECCS, ACC: ACC, createECCS: createECCS, stepECCS: stepECCS,
    createAccumulator: createAccumulator, accPressure: accPressure, accK: accK,
    hhsiFlow: hhsiFlow, lhsiFlow: lhsiFlow, interp: interp, gpmToKgs: gpmToKgs
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
