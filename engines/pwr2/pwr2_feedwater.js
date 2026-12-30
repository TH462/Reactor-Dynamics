/* pwr2_feedwater.js — Layer 5: THE FEED TRAIN, retiring feed ≡ steam. (#479)
 *
 * Until 2026-08-21 the facade fed the SG exactly what left it ({feed: out, steam: out} — the
 * same variable), a declared simplification whose measured cost was the one A/B row the old
 * engine won (R6: ~41 points of missing level transient on a 30 % load swing,
 * PWR2_VALIDATION.md §60). This module makes dM = feed + afw − steam real: two main feed
 * pumps, one regulating valve, the sourced three-element controller, and feedwater isolation.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCED:
 *
 *   Ginna UFSAR ch10 (ML20339A040) p.7: *"In the event of failure of one feedwater pump, the
 *   feedwater pump remaining in service will carry approximately 60% of full load feedwater
 *   flow. If both main feedwater pumps fail, the turbine will be tripped and the motor-driven
 *   auxiliary feedwater pumps (MDAFW) will start automatically."* — two pumps, 60 % of
 *   full-load flow each; the loss-of-both consequence is the caller's (HR5) and this module
 *   only REPORTS main_feed_lost.
 *
 *   WTSM 11.1 (ML11223A293), the steam generator water level control chapter — the
 *   three-element design verbatim: steam flow vs feed flow gives the FLOW ERROR; actual level
 *   "first conditioned by a lag unit" so that "shrink and swell effects [do not mask] actual
 *   steam generator inventory changes"; the level error feeds a PI whose *"time constant
 *   associated with the integral portion of the controller is two minutes"*; the total error
 *   (flow error + level PI) positions the feed regulating valve — *"An opening signal to the
 *   valve results when either (1) the actual level is less than the programmed level or (2)
 *   feed flow is less than steam flow."*
 *
 *   WAT 05 (ML11216A094) §5.3.2: the level lag is 5 seconds — "the output reaches a specific
 *   value 5 seconds after the actual parameter reaches that value ... This prevents an
 *   inappropriate response to shrink and swell."
 *
 *   Ginna UFSAR ch15 (ML20339A101) Table 15.0-6: *"Feedwater Isolation Delay from SI ...
 *   32.0"* — the SI-driven isolation's analysis delay; and ch15 §15.1.5's narrative: "The
 *   safety injection signal stops normal feedwater flow by closing the main feedwater
 *   isolation valves". WTSM 11.1 §11.1.4: feedwater isolation "causes automatic closure of
 *   all feed regulating and bypass valves ... and main feedwater isolation valves" and
 *   OVERRIDES the level control system — which is why `isolated` zeroes the valve here rather
 *   than merely gating the flow.
 *
 *   THE PROGRAM LEVEL IS 65 % NARROW RANGE *(OWNER RULING #355, 2026-08-08: "Program to
 *   65 %" — adopted; it is the sourced mass map's own reading at nominal inventory, so the
 *   at-power plant holds Ginna's 85,359 lbm)*. Ginna ch15 Table 15.0-4 note (g) models "a
 *   constant 52% narrow range span" — DECLINED, declared: that is the accident ANALYSES'
 *   modeling value, not the operating program, and adopting it would un-anchor the adopted
 *   map's nominal-mass knot. WTSM 11.1's 33→44 % ramp is the 4-loop training plant's.
 *
 * ---------------------------------------------------------------------------------------
 * ADOPTED / TUNE:
 *   pump_tau_s 8.0        [adopted, pwr_config.js feed_pump_tau [tune]] — pump+train response
 *   kp_lvl, kv_per_s      [tune] — the two PI gains; the source gives the STRUCTURE (two PI
 *                         stages) and one time constant (the 2-minute integral); the gains are
 *                         this plant's, arbitrated by the stability pass in the gates.
 *
 * DECLARED SIMPLIFICATIONS:
 *   NO FEED PUMP SPEED CONTROL. WTSM 11.1.2.2's pump-speed system exists to keep the valve
 *   mid-travel; with no valve-wear model there is nothing for it to protect. The valve alone
 *   carries the authority, so it rides ~0.83 at full power instead of mid-travel.
 *   CONSTANT FEED ENTHALPY. Feed arrives at pwr2_sg's sourced 435 degF (224 degC) h_feed even
 *   seconds after a trip — no condensate/heater train inventory to cool it down.
 *   ONE VALVE, LUMPED PUMPS. Same one-loop convention as pwr2_afw/pwr2_cvcs.
 *
 * HR5: this module EVALUATES and REPORTS. It does not trip the turbine, start AFW, or scram —
 * `main_feed_lost` is a report the caller (and the protection layer) consume.
 * UNITS: everything here is a FRACTION of rated full-load feed (= rated steam); the caller
 * converts to kg/s once.
 */
(function (root) {
  'use strict';

  var FW = {
    kind: '[sourced/adopted per field — header]',
    /* [sourced] ch10: one pump carries ~60 % of full-load flow */
    pump_frac_each: 0.60,
    /* [adopted tune] pwr_config feed_pump_tau — pump/train response to a demand change */
    pump_tau_s: 8.0,
    /* [ruled #355, adopted] the programmed level, % narrow range */
    program_pct: 65.0,
    /* [sourced] WAT 05 §5.3.2 — the anti-shrink/swell level lag */
    level_lag_s: 5.0,
    /* [sourced] WTSM 11.1 — the level PI's integral time constant, "two minutes" */
    level_ti_s: 120.0,
    /* [tune] level PI proportional gain, flow-fraction per % narrow range */
    kp_lvl: 0.02,
    /* [tune] the FLOW controller's INTEGRAL gain, valve fraction per unit flow error per second */
    kv_per_s: 0.25,
    /* [tune] the FLOW controller's PROPORTIONAL gain — THE HALF THAT WAS MISSING (#516 item 2,
     * 2026-08-29). This module's own header says the source gives TWO PI controllers, and the
     * comment on kv_per_s used to say the second was "the total-error PI realized as valve RATE
     * (its integral)". A PI realized as pure rate is an I. Measured on the shipped plant at
     * steady full power, no disturbance: the level limit-cycled 2.26 % detrended with 85
     * direction reversals in 30 min and the valve swung 0.158, while the SAME plant in MANUAL
     * held level to 0.003 %. The frequency is the pure integrator's own: with kv 0.25/s into
     * the 8 s pump lag and the 1 s flow instrument, crossover computes at 0.155 rad/s = a 40.5 s
     * period against a MEASURED ~42 s, and the phase margin there is 30 degrees. Detuning kv
     * does not fix it — at 0.05 the valve calms and the LEVEL gets worse (2.82 %), because a
     * slower flow loop tracks the level controller's demand less well. The proportional term
     * puts a zero in the loop instead, which is what buys phase back. */
    kp_flow: 1.6,
    /* [derived, DECLARED] THE PROPORTIONAL TERM'S INPUT LAG (#908, audit #838 B-04). kp_flow reads
     * the steam-flow minus feed-flow error off two venturi channels (pwr2_instruments: sigma 0.01
     * each, correlation 0.25 s), so unfiltered it turned ~0.014 of flow-error noise into a valve
     * that never sat still — MEASURED, hot full power, 30 min hands-off: demand 89.1-110.9 %, 7,167
     * reversals of more than 1 point, while true level held 64.80-65.21 %. No document in the corpus
     * gives a lag on the flow elements (searched, find_source, develop lane; workbench/backshop carry
     * no corpus). DERIVED instead from the two timescales either side of it: several times the
     * noise correlation (0.25 s) to average it, far under the loop's own crossover period (~40 s,
     * the #516 note above). 1 s, not 3: MEASURED 30 min at hot full power, 998 reversals at 1 s,
     * 389 at 3 s, 279 at 5 s — but 3 s and 5 s each moved the shipped walkthroughs (a new unnamed
     * PZR level caution in lower-power step 2; three raise-power injections blind), 1 s moved none.
     * The floor under ~1.4 % demand sd is the INTEGRAL path's honest response to the noise's
     * low-frequency content, which no input lag removes. It lags the PROPORTIONAL path only — the integral
     * already averages noise and keeps the raw error, which is the pressurizer's precedent
     * (pwr2_pressurizer prop_filter_tau_s). The measured before/after and the transient check are
     * in Diagnostic/TUNING_LOG.md under #908. */
    flow_filter_tau_s: 1.0,
    /* THE TAKE-OVER (#810). See takeOver below. */
    /* [TUNE] how fast the level set point walks to the program after AUTO takes over, % NR per s:
     * at no steam flow, plus this much times the SQUARE of the steam flow fraction. MEASURED, full stack, Hot Standby,
     * 37 -> 65 %: 0.10 cools the coolant 9.0 degF, 0.05 3.9, 0.03 0.2 — the pumps' and the decay heat
     * warm that much feed and no more. It grows with steam flow because the heat does: NRC HRTD
     * 15.9.5 (ML11251A048) "an adequate response at 5% power would be much too slow at 15% power".
     * SQUARED, because the shock is a low-power one and a low level is a high-power risk. It makes the new
     * low-level trips fewer, it does not remove them. MEASURED at 50 % power, AUTO at 40 %, all feed lost 40 s later
     * for 60 s: +0.10 x steam and +0.40 x steam trip, +2.0 x steam squared does not (lowest 25 %; 36 % with no walk).
     * But over 48 rides (30 to 70 % power, level 30 to 50 %, feed lost 10, 25 or 40 s after AUTO for 60 s): 18 trips
     * with this walk, 11 with none, seven of them new. 5 and 10 % power cool the same with either form. */
    sp_walk_per_s: 0.03,
    sp_walk_per_steam: 2.0,
    /* [sourced] WTSM 19.0 step 15 (ML11223A342): "33 +/- 5% narrow-range level" at low power. The
     * walk never starts lower: below it the level is lost, and AUTO feeds hard at once. */
    sp_floor_pct: 33.0,
    /* [sourced] Table 15.0-6 "Feedwater Isolation Delay from SI ... 32.0" */
    si_fwi_delay_s: 32.0,
    src: 'Ginna UFSAR ch10 (ML20339A040); WTSM 11.1 (ML11223A293); WAT 05 (ML11216A094) ' +
         '5.3.2; Ginna UFSAR ch15 (ML20339A101) Table 15.0-6; program level OWNER RULING #355'
  };

  function clip(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

  function createFeedwater(opts) {
    opts = opts || {};
    var atPower = opts.at_power !== false;      /* the engine's only IC is Hot Full Power */
    return {
      pumpA: opts.pumpA === undefined ? true : !!opts.pumpA,
      pumpB: opts.pumpB === undefined ? true : !!opts.pumpB,
      pumpAAvail: opts.pumpAAvail === undefined ? 1 : opts.pumpAAvail,
      pumpBAvail: opts.pumpBAvail === undefined ? 1 : opts.pumpBAvail,
      auto: opts.auto === undefined ? true : !!opts.auto,
      manual_frac: opts.manual_frac === undefined ? 1.0 : opts.manual_frac,
      /* THE OVERFEED SEAT (#510 M-12): the regulating valve failed OPEN — its own failure
       * seat, NOT a rewrite of the operator's demand (#200): the auto/manual selector and
       * manual_frac stay where the operator put them, demands keep moving and stay
       * ineffective (the porv_stick shape), and clearing the seat hands control back to
       * whatever lineup was standing. Old saves carry no field and land false — healthy. */
      overfeed: opts.overfeed === undefined ? false : !!opts.overfeed,
      isolated: false,                          /* the FWI latch — operator-reset only */
      valve: atPower ? 1.0 / (2 * FW.pump_frac_each) : 0,   /* mid-load position at rated */
      /* the flow controller's INTEGRAL STATE (#516 item 2). `valve` is the position everything
       * else reads — integral PLUS proportional; this is the integral half alone. Old saves
       * carry no field and are primed from `valve` at the first step, which is bumpless because
       * the proportional term is zero at zero error. */
      valveI: atPower ? 1.0 / (2 * FW.pump_frac_each) : 0,
      feed_frac: atPower ? 1.0 : 0,             /* DELIVERED, behind the pump lag */
      lvlLag: FW.program_pct,                   /* primed on-program: no boot kick */
      lvlInt: 0,                                /* % NR · s */
      /* the level AUTO is holding NOW: the program, except while it walks there after a take-over.
       * null = AUTO is not in control (the next step in control takes over). An old save has no
       * field and lands on the program, the plant it was saved on. */
      lvlSp: FW.program_pct,
      _siHeld_s: 0
    };
  }

  /* AUTO TAKES OVER (#810): from MAN, a feed isolation, or dead feed pumps. MEASURED before, full
   * stack, Hot Standby: the 65 % program against 37 % standing asked for 55 % feed flow in one go,
   * and the level overshot to 71 % while the coolant fell 12.8 degF (7.1 degC) in 2 min.
   * Now the controller starts from the flow that is flowing and the level that stands, and walks the
   * level set point to the program (FW.sp_walk_per_s).
   *   [sourced] real plants of this kind do not use this controller there at all: WTSM 11.1
   *     (ML11223A293) "Below 20% power, feedwater flow is controlled through manual operation of the
   *     6-inch feed regulating bypass valves", and its level program starts at 33 % at no load.
   *   [sourced] where a controller does refill a steam generator with little heat coming in, it is
   *     held to "a flow demand signal of sufficient magnitude to fill, but not overcool, the steam
   *     generator" (NRC HRTD, Combustion Engineering plants, 15.9.2.3, ML11251A048).
   *   DECLARED: one controller at every power, and this walk, are this plant's own.
   * FROM ABOVE THERE IS NO WALK. Too much water is the trouble there, and feed less than steam cannot cool the coolant. MEASURED,
   * Startup at 10 MWe, feed by hand to the 90 % isolation, then RESTORE and AUTO: a set point that walked down from 88 % kept feeding,
   * the level swelled back over 90 % and the turbine tripped a second time. So AUTO works to the program at once, still from the flow it
   * finds, and `lvlSp` only follows the level down, so that the card says TO 65 % until it is there. Diagnostic/TUNING_LOG.md. */
  function takeOver(fw, lvl) {
    fw.lvlSp = Math.max(FW.sp_floor_pct, lvl);
    fw.lvlLag = lvl;                            /* the lag stood still while AUTO was out */
    fw.lvlInt = 0;
    fw.errFilt = null;                          /* the proportional lag re-seeds from the live error (#908) */
    fw.valveI = clip(fw.feed_frac / (2 * FW.pump_frac_each), 0, 1);
  }

  /* stepFeedwater(fw, dt, drivers) — drivers, all INDICATED where a channel exists (HR1):
   *   sg_level_pct       narrow-range level, %        (element 1)
   *   steam_flow_frac    steam flow / rated           (element 2)
   *   fw_flow_frac       feed flow / rated            (element 3)
   *   si_active          the LATCHED SI signal — drives isolation after the sourced delay
   *   power_ok           the NONVITAL bus (#507 wave 4) — the main feed pumps are non-vital
   *                      loads (they die with the grid, diesels or not); absent means
   *                      powered, the acAvailable(s) convention. The selectors stay where
   *                      the operator put them (#200) — and see the LOST-vs-SECURED split below.
   *   suction_frac       0..1, the hotwell's allowance (#950); absent = full suction
   */
  function stepFeedwater(fw, dt, drivers) {
    drivers = drivers || {};
    var capacity = drivers.power_ok === false ? 0 :
                   FW.pump_frac_each * ((fw.pumpA ? Math.max(0, fw.pumpAAvail) : 0) +
                                        (fw.pumpB ? Math.max(0, fw.pumpBAvail) : 0));
    /* A LOST TRAIN IS A LOST TRAIN, HOWEVER IT GOT THAT WAY (#605, after getting this wrong once).
     * `main_feed_lost` reads CAPACITY, selector included — an operator securing both pumps at
     * power has lost the heat sink exactly as surely as a pump failure, and no real breaker-
     * position signal can tell intent apart. The first cut of #605 made this availability-only so
     * that the Mode 4/5 lineup would not fire the casualty chain; `run_pwr2_engine` caught the
     * cost — securing both pumps at 100 % power stopped tripping the turbine.
     * WHERE THE MODE DISTINCTION LIVES: in the CALLER, which is where HR5 puts it (this module
     * EVALUATES and REPORTS, see the header). pwr2_engine arms the sourced turbine-trip/MDAFW
     * chain only when the RCS is not on RHR — see the block around `_mainFeedLost` there. */
    var lost = capacity <= 0;

    /* SI -> feedwater isolation, the sourced 32 s behind the LATCHED signal. Held-time, not
     * edge: a reset that clears si before the delay elapses cancels the isolation. */
    if (drivers.si_active) {
      fw._siHeld_s += (dt > 0 ? dt : 0);
      if (fw._siHeld_s >= FW.si_fwi_delay_s) fw.isolated = true;
    } else fw._siHeld_s = 0;

    if (fw.isolated) {
      /* WTSM 11.1 §11.1.4: isolation closes the regulating valve and OVERRIDES the SGWLCS.
       * Isolation beats the overfeed seat too — the FWI function trips the pumps as well as
       * the valve, DECLARED (a failed-open valve alone cannot defeat it). */
      fw.valve = 0;
    } else if (fw.overfeed) {
      /* the failed-open valve (#510 M-12): the controller and the operator keep issuing
       * demands and none of them move it */
      fw.valve = 1;
    } else if (fw.auto) {
      var lvl = drivers.sg_level_pct;
      var wS = drivers.steam_flow_frac, wF = drivers.fw_flow_frac;
      if (lvl !== undefined && isFinite(lvl) && dt > 0) {
        if (lost) fw.lvlSp = null;              /* it can ask, but nothing answers: not in control */
        else if (fw.lvlSp === null) takeOver(fw, lvl);
        else if (fw.lvlSp === undefined) fw.lvlSp = FW.program_pct;                /* an old save */
        else if (fw.lvlSp > FW.program_pct) fw.lvlSp = Math.max(FW.program_pct, Math.min(fw.lvlSp, fw.lvlLag));   /* from above: no walk, only how far it has come */
        else {
          var walk = (FW.sp_walk_per_s + FW.sp_walk_per_steam * (isFinite(wS) ? wS * wS : 0)) * dt;
          fw.lvlSp += clip(FW.program_pct - fw.lvlSp, -walk, walk);
        }
        fw.lvlLag += (dt / FW.level_lag_s) * (lvl - fw.lvlLag);
        var lvlErr = (fw.lvlSp === null ? FW.program_pct : Math.min(fw.lvlSp, FW.program_pct)) - fw.lvlLag;   /* % NR */
        /* ANTI-WINDUP, both halves — measured without them (2026-08-21): a one-pump
         * boil-down banks ~100 s of +40 % error, and the discharge refills the SG to
         * 100 % NR / 17,033 kg after the trip. (1) no integration while the valve is
         * RAILED — a saturated actuator cannot use more demand; (2) the bank is capped
         * at a 0.25 flow-fraction contribution, a real trim, never the whole valve. */
        /* the anti-windup gate reads the EFFECTIVE valve (integral + proportional), because that
         * is the one that rails — gating on the integral state alone would let the level bank
         * error while the actuator was already hard over (#516 item 2). */
        if (fw.valve > 0.02 && fw.valve < 0.98) {
          fw.lvlInt = clip(fw.lvlInt + lvlErr * dt,
                           -0.25 / FW.kp_lvl * FW.level_ti_s, 0.25 / FW.kp_lvl * FW.level_ti_s);
        }
        var pi = FW.kp_lvl * (lvlErr + fw.lvlInt / FW.level_ti_s);    /* flow-fraction */
        var flowErr = (wS !== undefined && wF !== undefined && isFinite(wS) && isFinite(wF))
                      ? (wS - wF) : 0;
        /* THE FLOW CONTROLLER, PI AT LAST (#516 item 2). The total error is the level PI's trim
         * on top of the steam/feed mismatch — the three-element form, unchanged. What changed is
         * that it now drives BOTH an integral state and a proportional term, instead of the
         * integral alone. The integral still carries the steady-state position (a flow
         * controller must, or the valve cannot hold against a standing mismatch); the
         * proportional term is what stops the loop ringing at its own crossover. */
        var totalErr = pi + flowErr;
        if (fw.valveI === undefined) fw.valveI = fw.valve;   /* old saves: prime, bumplessly */
        fw.valveI = clip(fw.valveI + FW.kv_per_s * totalErr * dt, 0, 1);
        /* the proportional half reads the LAGGED total error (FW.flow_filter_tau_s, #908). `== null`
         * catches the null a JSON round trip writes for NaN (#555); an old save seeds from the live
         * error, which is the pre-filter plant exactly. */
        if (fw.errFilt == null || !isFinite(fw.errFilt)) fw.errFilt = totalErr;
        fw.errFilt += (totalErr - fw.errFilt) * clip(dt / Math.max(dt, FW.flow_filter_tau_s), 0, 1);
        fw.valve = clip(fw.valveI + FW.kp_flow * fw.errFilt, 0, 1);
      }
    } else {
      /* MANUAL: the operator's demand is a flow fraction; the valve is slaved so a later
       * re-engage of auto starts from the position that carries today's flow */
      fw.valve = capacity > 0 ? clip(fw.manual_frac / (2 * FW.pump_frac_each), 0, 1) : fw.valve;
      /* the integral state is slaved too (#516 item 2) — re-engaging AUTO must start from the
       * position that carries today's flow, and with the split that position lives in valveI. */
      fw.valveI = fw.valve;
    }
    if (fw.isolated || fw.overfeed || !fw.auto) fw.lvlSp = null;   /* the next step in AUTO takes over */

    var demand = fw.isolated ? 0
               : clip((fw.overfeed ? 1
                       : fw.auto ? fw.valve
                       : clip(fw.manual_frac / (2 * FW.pump_frac_each), 0, 1))
                      * 2 * FW.pump_frac_each, 0, capacity);
    /* THE HOTWELL'S SUCTION (2026-12-16, #950): the pumps deliver at most `suction_frac` of
     * their capacity — the caller reads it off the hotwell inventory (pwr2_condenser's law).
     * It cuts DELIVERY, not demand and not `main_feed_lost`: the pumps are running and the
     * selector stands, they are short of water (Ginna ch10 lists low suction as an ALARM). */
    var sf = drivers.suction_frac;
    var deliverable = (typeof sf === 'number' && sf < 1) ? Math.min(demand, capacity * Math.max(0, sf))
                                                           : demand;
    if (dt > 0) fw.feed_frac += (deliverable - fw.feed_frac) * (dt / FW.pump_tau_s);
    if (fw.feed_frac < 0) fw.feed_frac = 0;

    return {
      feed_frac: fw.feed_frac,                  /* DELIVERED main feed, fraction of rated */
      demand_frac: demand,
      valve: fw.valve,
      capacity_frac: capacity,
      suction_frac: (typeof sf === 'number' && sf < 1) ? Math.max(0, sf) : 1,
      isolated: fw.isolated,
      /* [sourced ch10] the loss-of-both-pumps fact the caller's turbine trip and the
       * protection layer's MDAFW start both consume — a STATE signal (breaker positions),
       * not an analog channel, the turbine_tripped convention */
      main_feed_lost: lost
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.feedwater = {
    FW: FW, createFeedwater: createFeedwater, stepFeedwater: stepFeedwater
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
