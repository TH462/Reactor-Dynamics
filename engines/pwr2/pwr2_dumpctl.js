/* pwr2_dumpctl.js — Layer 5: the steam dump control system. The thing that COMPUTES the
 * `dump_demand` pwr2_relief has always taken from its caller — until now supplied by a gate's
 * declared stand-in law, because "commanding a dump position is a control-layer decision by
 * owner ruling, and PWR2 has no control layer yet". Now it has this much of one: the sourced
 * automatic dump controller, plant analog hardware in the same sense as the pressurizer's
 * ladder — it EVALUATES and REPORTS; the caller wires its demand into pwr2_relief.
 *
 * BUILT AGAINST A RULED ACCEPTANCE CRITERION *(OWNER RULING, 2026-08-19: "Defer. A." — the "A"
 * selecting "continuous load-following with rods in MANUAL: reactor power monotone in load
 * target over the dispatch range, no plateau wider than measurement noise" from two options
 * written for him; PWR2_VALIDATION.md §42)*. The criterion is met FOR THE SOURCED REASON, not
 * by tuning: dispatch-rate load changes never satisfy the C-7 arming interlock, so the dumps
 * stay SHUT and cannot become the parallel heat sink that pinned the old engine's power at
 * 76 % across a 15 MWe span (#489). ⚠ THAT IS A STATEMENT ABOUT DISPATCH-RATE CHANGES ONLY
 * (#881). Since 2026-12-18 the board's load dial WALKS a cut at the operator's LOAD RATE
 * (pwr2_shell `LOAD_RATE`, owner rulings that day): at 5 MWe/min (5 %/min of rated) or less, 2 by default since 2026-12-28, it stays under this
 * C-7 ramp arm, at 6 MWe/min and above it arms; UNLOAD (`disconnect_grid`) still drops the load in
 * one step and arms it. Once armed, with the rods left alone (manual, by owner directive: DESIGN_COMPANION 8.36) the dump stays open until the
 * operator inserts them (Manuals/03 §14.3). C-7 then LATCHES until the operator resets it, as the
 * source has it — "remains armed until the loss-of-load signal is manually reset by a control room
 * operator" (WTSM 11.2, ML11223A294) — and the reset is the mode selector there too, so here it is
 * the card's AUTO button (DESIGN_COMPANION 8.30). The dump only acts when its sources say it should — a
 * load rejection beyond the rod system's design capability, a turbine trip, or the operator's
 * pressure mode.
 *
 * EVERYTHING BELOW IS WTSM 11.2 (ML11223A294, fetched into THIS lane's corpus 2026-08-19)
 * unless marked; controller output bands are WAT 05 (ML11216A094) §5-18(E):
 *
 *   MODES (operator selector): Tavg mode at power, steam pressure mode at hot standby /
 *   startup / cooldown. "The position of the mode selector switch and the plant conditions
 *   determine which of the three controllers is in service."
 *
 *   LOSS-OF-LOAD controller (Tavg mode, no turbine trip): input auctioneered-high Tavg and
 *   Tref; "a 5 degF dead band to allow the rod control system to respond ... first"; output
 *   proportional to the excess over the deadband — WAT 05: "5 - 16.4 [degF] generates
 *   0 - 100% output". Valves open ONLY if armed by C-7.
 *
 *   TURBINE-TRIP controller (Tavg mode, C-8 present — auto-selected by the trip relay):
 *   proportional to Tavg minus NO-LOAD Tavg, "no dead band" — WAT 05: "0 - 27.7 generates
 *   0 - 100%". C-8 itself arms the dumps.
 *
 *   STEAM PRESSURE controller: PI on header pressure against an operator setpoint; selecting
 *   the mode IS the arming. Used to hold the plant at the saturation temperature of the
 *   setpoint, and to drive a cooldown by walking the setpoint down.
 *
 *   ARMING (three signals): C-7 loss-of-load — "a ramp load decrease at a rate greater than
 *   5%/min, or a step load decrease of greater than 10% ... sensed from turbine impulse
 *   pressure"; C-8 turbine trip; the pressure-mode selector. C-9 condenser available gates
 *   ACTUATION in every mode — "sufficient vacuum ... and at least one operating condenser
 *   circulating water pump" — and pwr2_relief already enforces it on the flow side; this
 *   layer reports it so a demand-with-no-path is visible.
 *
 * Tref: "generated from turbine impulse pressure" — modelled as the plant's own Tavg program,
 * linear in load fraction from the no-load Tavg (286.11 degC = 547 degF — GINNA's programmed
 * no-load, and this plant's own no-load steam side; see tavg_noload_c below for the #508
 * re-anchor and its measurements) to the full-power design Tavg (304.5 degC), which is this
 * plant's own heat-balance design point from #479 and NOT a citation. Since #645 the
 * pressurizer's level program rides the SAME two knots — one plant quantity, two files, with an
 * equality check in each file's gate.
 *
 * ⚠ THE TURBINE-TRIP BAND IS THAT SPAN, DERIVED — see tt_full_c below *(OWNER RULING,
 * 2026-09-06: "A")*, #647. It was the typed 27.7 degF until then, which is the WAT plant's own
 * span borrowed as if it were a gain. Closing that also closed the question this header used to
 * leave open ("the full-power anchor is the open half"): #647's precondition measured the plant
 * settling 2.4 degF BELOW its own full-power knot and found the cause in the initial
 * conditions' fuel seed, not in the anchor — pwr2_engine's createReactor call carries it.
 *
 * [open] pieces, declared: the C-7 step-reference lowpass (~10 s; the rate unit's 120 s lag is
 * DERIVED — see C7DET); the pressure-mode PI
 * gains (the source says PI, not numbers). No Tavg rate compensation (WAT 05 notes the real
 * signal is rate-compensated) — declared; its absence delays demand slightly on fast
 * transients, pessimistic for the dump's own response time.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  if (!RD) throw new Error('pwr2_dumpctl: load the pwr2 stack first');

  var DUMP = {
    kind: '[sourced]',
    deadband_c: 5 / 1.8,                 /* 5 degF, WTSM 11.2 verbatim (rationale included) */
    lol_full_c: 16.4 / 1.8,              /* WAT 05: 5 - 16.4 degF -> 0 - 100 % */
    /* tt_full_c is DERIVED from the two program knots below — assigned after this literal,
     * because it is this plant's own span and not a number to type. See the block there. */
    /* ⚠ 547 degF, GINNA'S — RE-ANCHORED 2026-09-05 *(OWNER RULING, 2026-09-05: "547 °F —
     * re-anchor to Ginna")*, #508/#634. It used to be 291.67 degC (557 degF), the WTSM/WAT
     * 4-loop plant's figure, and this plant is not that plant: `pwr2_engine` boots EVERY
     * no-load initial condition at Tsat of the sourced 1005 psig no-load steam pressure =
     * 286.113 degC (547.0 degF), so the engine disagreed with its own Tref program by
     * 10.01 degF. At the plant's own Hot Standby point the loss-of-load error sat permanently
     * inside its own 5 degF deadband and turbine-trip demand was 0 — BOTH Tavg-mode dump
     * controllers dead at the point the mode exists to hold. Measured, 1800 s turbine trip
     * from hot_full_power: SG peak 1092.0 -> 1048.5 psia (margin to the 1085 psig main steam
     * safety valve pop 7.7 -> 51.2 psi), park 553.61 -> 549.13 degF, and the heat sink moves
     * off the ATMOSPHERIC DUMP VALVE (42.9 % -> 0.0 %, condenser dumps 0.00 -> 8.75 %):
     * 18,813 lbm (8,533 kg) vented to atmosphere in 30 min after an ordinary turbine trip
     * becomes 0 lbm. (On the tree that also carries #633's pressure-dependent relief the same
     * ride reads a 63.1 psi margin, a 548.71 degF / 1008.8 psig park and 0 lbm vented.)
     *   SOURCE — Ginna UFSAR ch15, ML20339A101, Table 15.0-3 note d, verbatim: "All analyses
     *   assumed a programmed no-load TAVG of 547F." Corroborated by Ginna UFSAR ch10
     *   (ML20339A040): "When the unit is in the MODE 3 (Hot Shutdown) mode, the main steam
     *   system operates to maintain no-load TAVG (547F)."
     * SCOPE, ruled: this copy first, and pwr2_pressurizer.js's level-program copy FOLLOWED it
     * *(OWNER RULING, 2026-09-06: "Move the pressurizer copy too")*, #645 — the two are one
     * plant quantity and each file's gate now asserts the equality. pwr2_kinetics.js's 291.67 is a
     * DIFFERENT quantity — the 975 ppm hot-zero-power boron anchor is BEAVRS / Watts Bar Unit 1
     * Cycle 1 (OSTI 1991715), quoted at WATTS BAR's 557 degF. */
    tavg_noload_c: 286.11,               /* 547 degF — Ginna's PROGRAMMED no-load Tavg */
    tavg_full_c: 304.5,                  /* this plant's design Tavg — see #647 note below */
    /* ⚠ #647 EVIDENCE PASS, 2026-09-11: tavg_full_c IS NOT GINNA'S. Ginna's own full-power
     * TAVG is 576.0 degF (UFSAR ch15, ML20339A101, Table 15.0-3 and its note d — "the high end
     * of the [Tavg] window ... had not changed from the previous licensing basis analyses");
     * this plant's own 580.1 degF (304.5 degC) is a heat-balance design point from #479, not a
     * citation, load-bearing in pwr2_sg.ratedU(), pwr2_kinetics's Doppler/moderator reference
     * temperatures and pwr2_protection's OTDT T' setpoint. Adopting Ginna's 576.0 degF wholesale
     * would move all four; RULED 2026-09-06 ("A") not to, confirmed rather than reopened by the
     * evidence pass. lol_full_c above (WAT-05, 16.4 degF) has no Ginna-specific alternative in
     * the corpus at all — Ginna UFSAR ch10 sec10.7.1 describes its Steam Dump System
     * mechanically (28 % capacity, 8 valves, three modes) with no numeric Tavg-mode bands. */
    c7_ramp_frac_per_min: 0.05,          /* C-7: "ramp load decrease at a rate greater than 5%/min" */
    c7_step_frac: 0.10,                  /* C-7: "step load decrease of greater than 10%" */
    src: 'WTSM 11.2 (ML11223A294); bands WAT 05 (ML11216A094) 5-18(E)'
  };
  /* ⚠ THE TURBINE-TRIP BAND IS THIS PLANT'S OWN PROGRAM SPAN — DERIVED, NEVER TYPED *(OWNER
   * RULING, 2026-09-06: "A" — keep the full-power knot at this plant's own 580.1 degF and
   * re-derive the dependents from its span, over adopting Ginna's full-power Tavg wholesale and
   * over leaving it)*, #647.
   *
   * IN THE SOURCE THE BAND AND THE PROGRAM ARE ONE OBJECT. WAT 05's Tavg program runs
   * 557 -> 584.7 degF, and its turbine-trip controller reaches full output at 584.7 - 557 =
   * 27.7 degF: the band IS the span, so the controller saturates exactly at full-power Tavg.
   * Typing 27.7 here adopted the WAT plant's SPAN as if it were a controller gain, and this
   * plant's span is not that plant's — 547 -> 580.1 degF = 33.10 degF (18.39 degC). Held at
   * 27.7 the controller saturated 5.4 degF BELOW its own full-power Tavg; before the #508
   * re-anchor it was mismatched the other way (a 23.09 degF span against the same 27.7, so
   * the controller could never reach 100 %).
   *
   * DERIVED FROM THE KNOTS, so that moving either anchor re-solves the band instead of leaving
   * a typed 18.39 to go stale — the second-copy trap that put this constant out of step in the
   * first place, and the same reasoning as etaCycle() in pwr2_turbine. */
  DUMP.tt_full_c = DUMP.tavg_full_c - DUMP.tavg_noload_c;
  /* P-12, THE LOW-LOW TAVG INTERLOCK (#893, owner 2026-12-11). [sourced: what it does] WTSM 11.2.2.4
   * (ML11223A294): "provided to prevent an inadvertent cooldown of the reactor coolant due to an
   * instrument failure. If Tavg is less than 553F in two of the four reactor coolant loops, the steam
   * dumps will be interlocked off." [scaled: the number] 553 is 4 degF under THAT plant's 557 degF
   * no-load Tavg; Ginna's own setpoint is in no document we hold. Same 4 degF under this plant's 547.
   * DECLARED DEPARTURE: the real plant has a bypass switch for a normal cooldown. Here the operator
   * asking for a colder plant IS the bypass: a pressure target under the P-12 temperature, or MAN. */
  var P12 = { kind: '[scaled]', tavg_c: DUMP.tavg_noload_c - 4 / 1.8,
              reset_c: 2 / 1.8 };   /* [open] releases 2 degF higher; at one number it chattered, 1,267 strokes an hour */
  var PI_PRESS = {
    kind: '[open]',                      /* the source says PI; the gains are this plant's */
    kp_per_mpa: 2.0,
    ki_per_mpa_s: 1 / 60
  };
  /* ⚠ THE COOLDOWN RATE LIMIT ON A LOWERED SETPOINT — A DECLARED DEPARTURE *(OWNER RULING,
   * 2026-09-28: "I ask for the automatic ramp because manually ramping down is tedious and people
   * get bored with it. Watching the slow ramp down in AUTO will still teach what it needs to
   * without being monotonous." — then, on a proposed manual-rate control: "It's very similar to
   * just having auto (or manual) just automatically limit the cooldown rate.")*,
   * DESIGN_COMPANION §8.
   *
   * THE SOURCE HAS NO SUCH LIMITER. WTSM 11.2.2.1 (ML11223A294): "With the steam pressure
   * controller in automatic, the control room operator can lower the steam pressure setpoint to
   * cause the steam dump valves to open ... With the controller in manual, the operator inputs a
   * signal to modulate the steam dump valves open to maintain the desired cooldown rate." The
   * RATE is the operator's job in the source; here the controller does it, so a typed setpoint
   * is a TARGET and the setpoint the PI actually controls to (`pressure_setpoint_mpa`, the
   * WORKING setpoint) walks down to it.
   *
   * LIMITED IN TEMPERATURE, NOT PRESSURE: the working setpoint's SATURATION TEMPERATURE falls at
   * `cooldown_f_per_hr`. The saturation curve is steep at the bottom — the same 50 psi is ~4x the
   * temperature near 120 psi as near 1000 — so a psi/min limit would be either too slow at the
   * top or past the Cooldown Rate High alarm (100 degF/hr) at the bottom. Tavg follows the SG's
   * boiling temperature, so this IS a Tavg rate limit, feed-forward: no rate instrument in the
   * loop, and nothing for its lag to overshoot on. Rate chosen by measurement — see the
   * DESIGN_COMPANION entry. UPWARD moves, TAVG mode and OFF are unchanged: the working setpoint
   * IS the target whenever the dump is not in pressure mode or the target is not below it. */
  var RAMP = {
    kind: '[declared departure — the rate is this plant\'s, measured]',
    cooldown_f_per_hr: 60,
    stale_gap_mpa: 0.03,                  /* 4.4 psi: a parked working setpoint this far above the header is
                                           * stale (the AUTO-then-type case, 44 psi on the owner's route), not
                                           * the PI's own regulation error; under it a new entry walks as before */
    anchor_mpa: 7.03                      /* the no-load anchor (1020 psia): selecting pressure
                                           * mode walks from the header only to a target BELOW it */
  };
  var C7DET = {
    kind: "[derived from the thresholds' mutual consistency]",
    ref_tau_s: 10,                       /* step detector: load vs a ~10 s lowpass reference */
    /* ⚠ THE RATE UNIT'S LAG IS PINNED BY THE SOURCE'S OWN TWO NUMBERS. A step of dL through a
     * rate unit with lag tau peaks at dL/tau — so for the "step > 10 %" criterion to mean
     * anything, a 10 % step must NOT trip the "ramp > 5 %/min" unit: 0.10/tau <= 5 %/min
     * requires tau >= 120 s. Measured before this was fixed: a 30 s filter read a clean 10 %
     * dispatch step as 20 %/min and armed C-7 on the FIRST step of the criterion-A sweep —
     * the two sourced criteria collapsing into one because the sensing dynamics were guessed
     * instead of derived. At 120 s an exact 10 % step peaks at exactly 5.0 %/min, under the
     * strict inequality; a sustained faster ramp still trips within ~a minute. */
    rate_tau_s: 120
  };

  /* THE VALVE STROKE (#945). Until #945 `dump_demand` landed on the valve in one step, so when C-9
   * re-armed with Tavg well above Tref every dump opened in 20 ms, the condenser lost C-9 again,
   * and the dumps cycled 0 <-> 100 % (MEASURED 76 C-9 changes in 1500 s at 60 MWe, 85 degF inlet).
   * [sourced] Ginna UFSAR §10.7.1 (ML20339A040), the anchor plant: "They are modulating valves, as
   * determined by the air pressure signal converter via a valve positioner. On large temperature
   * errors, provision is made for rapid opening of the dump valves by bypassing the positioner with
   * full upstream air pressure (maximum open signal). The valve positioner can stroke a valve fully
   * open in 3 to 20 sec while the trip open mode can stroke a valve open within 5 sec."
   * WTSM 11.2.2.5 (ML11223A294): "When a high bistable setpoint is exceeded, the trip-open solenoid
   * valves for the first two groups of valves (six valves total) reposition ... The steam dump
   * valves then open fully within two to three seconds. When the bistable resets, ... the air
   * signals from the valve positioners will modulate the steam dump valves closed. A high-high
   * bistable, if actuated, opens the remaining two groups"; the bistables "are effective only in
   * the Tavg mode of control". Setpoints (same section): loss-of-load high 10.7, high-high 16.4 degF;
   * turbine-trip high 13.8, high-high 27.7 degF. On WAT 05's own bands (5-16.4 and 0-27.7 degF for
   * 0-100 %) those are the controller at 50 % and 100 % ((10.7-5)/(16.4-5) = 0.50, 13.8/27.7 = 0.50),
   * and the groups they blow open (two of four, then all four) are the same 50 % and 100 % of the
   * sequential stroke — so here the bistables are written in the controller's own currency, which
   * also carries them onto this plant's derived turbine-trip span (tt_full_c) without retyping a
   * degree. Trip-open changes how FAST the valves reach the controller's demand, never where.
   * [fitted inside the sourced band] modulate_s: Ginna gives 3 to 20 s; DESIGN_COMPANION 8.51.
   * trip_open_s 3: inside both sources ("within 5 sec", "within two to three seconds").
   * DECLARED: losing an arming signal, C-9 or P-12 vents the actuator (the series solenoids) and the
   * spring shuts the valve in one step — no closing time is in the corpus. */
  var STROKE = {
    kind: '[sourced band; modulate_s fitted inside it]',
    modulate_s: 10,                      /* [fitted] inside Ginna's 3-20 s; DESIGN_COMPANION 8.51 */
    trip_open_s: 3,
    trip_hi_frac: 0.5,                   /* loss-of-load 10.7 degF / turbine-trip 13.8 degF */
    trip_hh_frac: 1.0,                   /* loss-of-load 16.4 degF / turbine-trip 27.7 degF */
    positioner_tau_s: 3                  /* [open, bounded by Ginna's 20 s] — the block below */
  };
  /* THE POSITIONER'S LAG (#960, owner report mxt3p0ud: "Adding a slight lag/stroke time to the valve
   * and softening the proportional gain on Tavg - Tref will prevent that initial overshoot and
   * eliminate the small chatter once it settles. -Tim"). Until #960 the positioner was a pure slew
   * limit, 1/modulate_s per second, which passes any move smaller than 10 %/s untouched — and the
   * loss-of-load controller's sourced gain (100 % over 11.4 degF, WAT 05) turns the Tavg channel's
   * 0.27 degF noise (pwr2_instruments, sigma [open]) into a 2.2 % demand wander every half second.
   * MEASURED, the owner's ride (seed 4660, hot_full_power, 100 -> 90 -> 80 MWe), 300-600 s: valve sd
   * 2.00 %, median move 1.40 % per half second, 524 reversals after 150 s — and with the instrument
   * noise switched off, sd 0.38 % and 0 reversals. The chatter was the noise, all of it.
   * THE SOURCE HAS NO INPUT FILTER to give the controller: WTSM 11.2 describes the loss-of-load
   * controller as proportional on auctioneered-high Tavg minus Tref, and WAT 05 §5.4.8 adds only
   * that "The Tavg signal is rate compensated" (which amplifies noise; not modelled, see the header).
   * The gain is WAT 05's band, so softening it is not on the table without a source. What the source
   * DOES give is the positioner's full stroke, 3 to 20 s (Ginna UFSAR 10.7.1, quoted above), and a
   * real diaphragm actuator behind a positioner is a lag, not a slew alone. [open] the shape (first
   * order, capped at the slew) and tau; [bounded] tau by the source: with modulate_s 10 a full stroke
   * takes (modulate_s - tau) + tau * ln(tau / modulate_s / 0.01) to come within 1 % — 17.2 s at 3 s,
   * 20.8 s at 4 s — so 3 s is the largest round value inside "fully open in 3 to 20 sec". MEASURED at
   * 3 s on the same ride: median move 0.22 %, reversals of 0.5 % or more 435 -> 109 (150-600 s).
   * Trip-open BYPASSES the positioner ("bypassing the positioner with full upstream air pressure"),
   * so it is not lagged and still reaches its stroke in 3 s. DESIGN_COMPANION §8.59. */

  function tref(load_frac) {
    var f = load_frac < 0 ? 0 : (load_frac > 1 ? 1 : load_frac);
    return DUMP.tavg_noload_c + f * (DUMP.tavg_full_c - DUMP.tavg_noload_c);
  }

  function createDumpCtl(opts) {
    opts = opts || {};
    return {
      mode: opts.mode === undefined ? 'tavg' : opts.mode,   /* 'tavg' | 'pressure' | 'off' | 'manual' */
      pressure_setpoint_mpa: opts.pressure_setpoint_mpa === undefined
        ? 7.03 : opts.pressure_setpoint_mpa,   /* Ginna 1005 psig no-load — the plant's anchor;
                                                * the WORKING setpoint the PI controls to (RAMP) */
      pressure_target_mpa: opts.pressure_setpoint_mpa === undefined
        ? 7.03 : opts.pressure_setpoint_mpa,   /* the operator's typed TARGET */
      loadRef: opts.load_frac === undefined ? 1.0 : opts.load_frac,   /* C-7 step reference */
      loadRate: 0,                                                    /* C-7 filtered %/s */
      lastLoad: opts.load_frac === undefined ? 1.0 : opts.load_frac,
      c7Armed: false,
      pErrInt: 0
    };
  }

  /* stepDumpCtl(dc, dt, drivers) — drivers:
   *   tavg_c                REQUIRED in tavg mode
   *   loop_tavg_c           the middle of the hot leg, cold leg and average gauges, for P-12; absent, P-12 never blocks
   *   load_frac             turbine load as a fraction of rated (the impulse-pressure proxy)
   *   turbine_tripped       C-8
   *   condenser_available   C-9 (reported; pwr2_relief enforces it on the flow)
   *   steam_pressure_mpa    REQUIRED in pressure mode
   *   mode / pressure_setpoint_mpa   operator actions
   *   manual_frac           the operator's position demand, 0..1 — read ONLY in 'manual' mode
   */
  function stepDumpCtl(dc, dt, drivers) {
    drivers = drivers || {};
    var wasPressure = dc.mode === 'pressure';
    if (drivers.mode !== undefined) dc.mode = drivers.mode;
    /* THE TYPED TARGET, and the WORKING setpoint walked down to it (RAMP above). A save from
     * before the limiter carries no target: it lands on its own working setpoint, which is
     * exactly the plant it saved (the CHANGELOG migration-note pattern). */
    var prevTgt = dc.pressure_target_mpa;
    if (drivers.pressure_setpoint_mpa !== undefined) {
      dc.pressure_target_mpa = drivers.pressure_setpoint_mpa;
    }
    if (dc.pressure_target_mpa === undefined) dc.pressure_target_mpa = dc.pressure_setpoint_mpa;
    var tgt = dc.pressure_target_mpa;
    /* SELECTING pressure mode with a target already below the steam header starts the walk from
     * where the plant IS — otherwise "type 120 psi, then notice the status reads TAVG and press
     * AUTO" would open the dumps on the whole step at once, the jump the limit exists to stop.
     * ONLY FOR A TARGET BELOW THE NO-LOAD ANCHOR. The post-trip AUTO press lands on a header
     * ABOVE the 1020 psi anchor with the anchor as its target — MEASURED, pwr_shutdown's own route
     * (hot_full_power, unload, scram, AUTO 9 s later): 7.50 MPa (1088 psia), and walking that at
     * the limit held the header within ~10 psi of the 1099 psi (7.58 MPa) safety-valve lift for
     * minutes (7.28 MPa still at +270 s) — so a target AT or ABOVE the anchor lands at once, as
     * before the ruling. A target BELOW the anchor is a lowered target whatever the gap: the rule
     * this replaced exempted any gap under 15 degF of Tsat, and MEASURED 2026-09-28 (full stack,
     * hot_zero_power, dump CLOSED, 908.6 psia typed, AUTO at 1027 psia — a 14 degF gap) that
     * landed in one step: Tavg 548.0 -> 534.5 degF in 33 s, about -1470 degF/hr. */
    if (dc.mode === 'pressure' && !wasPressure && drivers.steam_pressure_mpa !== undefined &&
        tgt < RAMP.anchor_mpa && drivers.steam_pressure_mpa > tgt) {
      dc.pressure_setpoint_mpa = drivers.steam_pressure_mpa;
    }
    /* THE SAME RULE IN THE OTHER ORDER (owner's small-break LOCA playthrough, 2026-12-15): AUTO first
     * lands the working setpoint on the 1020 psia anchor; a lower target typed AFTER that walked from
     * the anchor, not the header. MEASURED, his route (seed 4660, AUTO at 24:29 with the header at
     * 975 psia): 44 psi of walk, about 5 min, with the dumps shut before the walk reached the plant.
     * A LOWERED entry under a working setpoint already above the header starts from the header, as
     * the selection does; only ever DOWN (a header above the working setpoint is a walk the valves
     * are already following), and the integral wound down while the setpoint sat above the header
     * is released so the first psi of walk opens them. ONLY PAST RAMP.stale_gap_mpa (4.4 psi): without the
     * floor every stair entry of the cooldown walkthrough snapped onto the PI's own regulation error, and
     * its typical route's peak rate went 94.9 -> 95.1 degF/hr against a 95 band (MEASURED 2026-12-15,
     * run_walkthrough_routes pwr_cooldown step 11); with it, 94.9 as before. */
    if (dc.mode === 'pressure' && wasPressure && prevTgt !== undefined && tgt < prevTgt &&
        drivers.steam_pressure_mpa !== undefined && tgt < RAMP.anchor_mpa &&
        drivers.steam_pressure_mpa > tgt && drivers.steam_pressure_mpa < dc.pressure_setpoint_mpa - RAMP.stale_gap_mpa) {
      dc.pressure_setpoint_mpa = drivers.steam_pressure_mpa;
      if (dc.pErrInt < 0) dc.pErrInt = 0;
    }
    if (dc.mode !== 'pressure' || !(tgt < dc.pressure_setpoint_mpa)) {
      dc.pressure_setpoint_mpa = tgt;
    } else if (dt > 0) {
      var W = RD.water;
      /* a DIFFERENCE of one P_sat fit — P_sat(T_sat(P)) is not P to the step's precision
       * (two separate fits), and a round trip each step would drift the setpoint by that bias */
      var tS = W.T_sat(dc.pressure_setpoint_mpa);
      var pW = dc.pressure_setpoint_mpa +
               W.P_sat(tS - RAMP.cooldown_f_per_hr / 1.8 / 3600 * dt) - W.P_sat(tS);
      dc.pressure_setpoint_mpa = pW > tgt ? pW : tgt;
    }
    var load = drivers.load_frac === undefined ? dc.lastLoad : drivers.load_frac;
    var c8 = !!drivers.turbine_tripped;
    var c9 = drivers.condenser_available === undefined ? true : !!drivers.condenser_available;

    /* ---- C-7 DETECTION, from the load signal the way the source senses it (impulse
     * pressure): a lowpass reference catches the STEP ("greater than 10%"); a filtered
     * derivative catches the RAMP ("greater than 5%/min"). Decreases only — the interlock
     * exists for LOAD REJECTION. ---- */
    if (dt > 0) {
      var dLdt = (load - dc.lastLoad) / dt;                          /* frac per second */
      var aR = dt / (C7DET.rate_tau_s + dt);
      dc.loadRate += aR * (dLdt - dc.loadRate);
      var aS = dt / (C7DET.ref_tau_s + dt);
      dc.loadRef += aS * (load - dc.loadRef);
    }
    dc.lastLoad = load;
    var c7Event = (dc.loadRef - load) > DUMP.c7_step_frac ||
                  (-dc.loadRate * 60) > DUMP.c7_ramp_frac_per_min;

    /* THE RESET (#881): taken BEFORE the arm, so an arming signal still standing wins. */
    if (dc.c7Reset) { dc.c7Armed = false; dc.c7Reset = false; }

    var demand = 0, controller = null, armed = false, tr = tref(load);

    if (dc.mode === 'pressure') {
      /* Selecting the mode IS the arming (WTSM 11.2.2.1). PI on header pressure. */
      controller = 'pressure';
      armed = true;
      var pe = (drivers.steam_pressure_mpa === undefined ? dc.pressure_setpoint_mpa
                : drivers.steam_pressure_mpa) - dc.pressure_setpoint_mpa;
      /* ANTI-WINDUP, opt-in (`drivers.pressure_int_floor_zero`, the Simplified PWR, 2026-12-17). Held at power with the
       * header ~150 psi under the setpoint, the integral sits on its -0.5 clamp, so on a load rejection the proportional
       * term must first cancel it: the dumps start to open only ~36 psi (0.25 MPa) above the setpoint. With the setpoint
       * near the SG safeties' 1048.7 psig reseat the header then hangs above it -- MEASURED, Simplified, immediate full
       * rejection from settled: setpoint 7.00 MPa held a safety open 37.0 s, 7.03 MPa 50.5 s, 6.97 MPa 7.7 s. Flooring the
       * integral at zero (no credit for error while the valves are shut) lets them open at the setpoint. The full PWR
       * keeps the shipped clamp, bit for bit. */
      dc.pErrInt = clip(dc.pErrInt + pe * dt, drivers.pressure_int_floor_zero === true ? 0 : -0.5 / PI_PRESS.ki_per_mpa_s,
                                               0.5 / PI_PRESS.ki_per_mpa_s);
      demand = clip(PI_PRESS.kp_per_mpa * pe + PI_PRESS.ki_per_mpa_s * dc.pErrInt, 0, 1);
      dc.c7Armed = false;
    } else if (dc.mode === 'tavg') {
      var tavg = drivers.tavg_c;
      if (tavg === undefined) {
        throw new Error('pwr2_dumpctl: drivers.tavg_c is REQUIRED in Tavg mode — both of its ' +
                        'controllers read it, and a dump controller with no temperature would ' +
                        'have to invent one.');
      }
      if (c8) {
        /* TURBINE-TRIP controller, auto-selected by the trip relay; C-8 arms. No deadband. */
        controller = 'turbine_trip';
        armed = true;
        demand = clip((tavg - DUMP.tavg_noload_c) / DUMP.tt_full_c, 0, 1);
        dc.c7Armed = false;
      } else {
        /* LOSS-OF-LOAD controller. Demand exists above the 5 degF deadband; the VALVES need
         * C-7, which stays latched until the operator resets it (#881). The VALVES still shut
         * themselves: "within 5 degF of Tref, the steam dumps are fully closed" (WAT 05). */
        controller = 'loss_of_load';
        var over = (tavg - tr) - DUMP.deadband_c;
        demand = clip(over / (DUMP.lol_full_c - DUMP.deadband_c), 0, 1);
        if (c7Event) dc.c7Armed = true;
        armed = dc.c7Armed;
      }
    } else if (dc.mode === 'manual') {
      /* MANUAL POSITION (OWNER RULING 2026-12-09: "Can we make the steam dump Manual button
       * work?"). SOURCED as the steam-pressure controller's manual station — WTSM 11.2.2.1
       * (ML11223A294): "With the controller in manual, the operator inputs a signal to modulate
       * the steam dump valves open to maintain the desired cooldown rate." Ginna UFSAR 10.4
       * (ML20339A040) lists Manual as one of the system's three modes. Selecting it is the
       * arming, as in pressure mode; C-9 still gates ACTUATION below (dump_demand), so a demand
       * with no condenser moves nothing and `c9` says why. */
      controller = 'manual';
      armed = true;
      demand = clip(drivers.manual_frac === undefined ? 0 : +drivers.manual_frac || 0, 0, 1);
      dc.c7Armed = false;
    } else {
      dc.c7Armed = false;                                  /* mode 'off': disarmed, no demand */
    }

    /* P-12 HOLDS THE VALVES SHUT, read off the loop leg gauges and never off `tavg_c`: that is the one
     * instrument whose failure it exists for. `demand > 0` so it reports only when it is holding something. */
    dc.lowTavg = drivers.loop_tavg_c < P12.tavg_c + (dc.lowTavg ? P12.reset_c : 0);
    var p12 = demand > 0 && dc.lowTavg &&
              (dc.mode === 'tavg' || (dc.mode === 'pressure' && RD.water.T_sat(tgt) >= P12.tavg_c + P12.reset_c));

    /* THE VALVE STROKES TOWARD THE COMMAND (STROKE above). A controller built before #945, and a
     * save from before it, carry no position: the valve lands on its command this once, which is
     * exactly the plant that was saved (the CHANGELOG migration-note pattern). */
    var open = armed && c9 && !p12;
    var cmd = open ? demand : 0;
    var pos = dc.valvePos;
    if (pos === undefined || pos === null || !isFinite(pos)) pos = cmd;
    else if (!open) pos = 0;                               /* solenoids vent: the spring shuts it */
    else if (dt > 0) {
      var fastTo = dc.mode !== 'tavg' ? 0
        : (demand >= STROKE.trip_hh_frac ? 1 : (demand >= STROKE.trip_hi_frac ? STROKE.trip_hi_frac : 0));
      /* the positioner's own lag (#960): a step toward the command of (1 - e^(-dt/tau)) of the gap,
       * never faster than the slew. Trip-open bypasses the positioner, so it is not lagged. */
      var lagStep = STROKE.positioner_tau_s > 0
        ? Math.abs(cmd - pos) * (1 - Math.exp(-dt / STROKE.positioner_tau_s)) : Infinity;
      var slew = Math.min(dt / STROKE.modulate_s, lagStep);
      if (cmd > pos) {
        pos = pos < fastTo ? Math.min(fastTo, cmd, pos + dt / STROKE.trip_open_s)
                           : Math.min(cmd, pos + slew);
      } else {
        pos = Math.max(cmd, pos - slew);
      }
      if (Math.abs(cmd - pos) < 1e-6) pos = cmd;           /* the lag's tail lands, so a held demand reads as itself */
    }
    dc.valvePos = pos;

    return {
      /* the demand the caller hands to pwr2_relief — zero unless ARMED, which is the whole
       * point of the interlock structure: a controller output with no arming signal moves
       * nothing, exactly as the source's solenoid arrangement has it. */
      dump_demand: pos,                                    /* the VALVE POSITION (#945) */
      dump_command: cmd,                                   /* what the positioner is driving it to */
      trip_open: open && dc.mode === 'tavg' && demand >= STROKE.trip_hi_frac,
      controller_output: demand,                           /* pre-arming, the indication WAT 05
                                                            * warns "does not necessarily mean
                                                            * that the steam dumps are opening" */
      controller: controller,
      armed: armed,
      c7: dc.c7Armed,
      c8: c8,
      c9: c9,
      p12: p12,
      mode: dc.mode,
      tref_c: tr,
      pressure_setpoint_mpa: dc.pressure_setpoint_mpa,     /* working (ramped) */
      pressure_target_mpa: dc.pressure_target_mpa          /* typed */
    };
  }

  function clip(x, a, b) { return x < a ? a : (x > b ? b : x); }

  root.RD.pwr2.dumpctl = {
    DUMP: DUMP, P12: P12, PI_PRESS: PI_PRESS, C7DET: C7DET, RAMP: RAMP, STROKE: STROKE,
    createDumpCtl: createDumpCtl,
    stepDumpCtl: stepDumpCtl,
    tref: tref
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
