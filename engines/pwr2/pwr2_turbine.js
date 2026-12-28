/* pwr2_turbine.js — Layer 5: THE TURBINE AND GENERATOR. (#479)
 *
 * The last missing boundary condition. `pwr2_sg.js` takes `drivers.steam` as a mass flow somebody
 * supplies; this file is what supplies it, from an ELECTRICAL LOAD DEMAND — which is how a real
 * unit is actually driven, and the reason it had to exist before A1 could be compared with the
 * current engine at all.
 *
 * ---------------------------------------------------------------------------------------
 * ⚠ WHY THIS BLOCKED THE ACCEPTANCE TEST, recorded because it cost a retracted claim (D4 §20.7).
 *
 * `run_pwr2_loadfollow.js` cut steam MASS FLOW to 57.5 % and compared the result against
 * `CURRICULUM.md`'s A1, which cuts ELECTRICAL DEMAND to 60 MWe. Those are different experiments,
 * and the near-agreement of "57.5 %" with "54–56 %" was a coincidence of two similar-looking
 * percentages. Until a load demand can be given to this plant, the two engines cannot be handed
 * the same command.
 *
 * ---------------------------------------------------------------------------------------
 * THE MODEL, AND WHY IT IS NOT AN ISENTROPIC EXPANSION.
 *
 * Layer 0 has no ENTROPY — `pwr2_water.js` exports h, T, rho, P_sat and the saturation pair, and
 * nothing else. A proper isentropic expansion to a condenser pressure is therefore not available,
 * and faking one with a fitted pressure ratio would be a fitted constant wearing thermodynamic
 * clothing. So the cycle is expressed with the quantities that DO exist:
 *
 *     W_electrical = m_steam * (h_g(P_sg) - h_feed) * eta_cycle
 *
 * The bracket is exactly the heat the steam generator gives up per kg — the same expression
 * `pwr2_sg.js` uses for its own energy balance — so this says: the plant converts `eta_cycle` of
 * the heat it removes into electricity. That is a gross thermal efficiency, and it is a number a
 * source can speak to.
 *
 * ETA_CYCLE IS A SOLVE, not a tuning, and the algebra is one line: at rated the steam flow is
 * defined by 300 MWt / (h_g - h_feed), so W = 300 MW * eta_cycle, and this plant's identity is
 * 300 MWt -> 100 MWe. Hence eta_cycle = 1/3 EXACTLY. Nothing was fitted.
 *
 * SOURCED CORROBORATION, and it is close: Ginna UFSAR ch10 (ML20339A040) Table 10.1-1 gives
 * turbine "Maximum guaranteed, kW **585,000 @ 1775 MWt**" — **32.96 %** — and the text gives a
 * verified gross capability of **612,855 kW at 1775 MWt** (34.53 %). This plant's ruled identity
 * sits at 33.33 %, between the two. The efficiency was NOT chosen to land there; it fell out of a
 * rating that predates this file.
 *
 * ---------------------------------------------------------------------------------------
 * ⚠ WHAT THIS DELIBERATELY DOES NOT MODEL, stated rather than discovered:
 *
 *   NO PART-LOAD EFFICIENCY PENALTY. `eta_cycle` is constant, so output is LINEAR in steam flow.
 *   A real machine loses efficiency at part load. The current engine does not model it either —
 *   `pwr_steam_generator.js:575` computes `mwe_output` as `steam_flow_normalized * mwe_rated *
 *   (rpm/rpm_rated) * (vacuum/vacuum_rated)`, with no enthalpy and no efficiency term at all — so
 *   this is not a regression against it, but neither engine can teach the part-load penalty.
 *
 *   NO FEEDWATER HEATING OR EXTRACTION. Real units bleed steam from the turbine stages to heat
 *   feedwater, which is why Ginna's condenser is sized for 4,235,070 lb/hr (533.6 kg/s) against a
 *   full-power steam flow near 985 kg/s — the condenser sees only about HALF the steam. This model
 *   has one steam path and one feedwater enthalpy, so its condenser duty would be the whole flow.
 *   Nothing downstream reads that yet; it is recorded so that whoever adds a condenser knows the
 *   number cannot be scaled from Ginna's without accounting for extraction.
 *
 *   THE CONDENSER'S EFFECT ON THE WORK IS ONE FACTOR FROM OUTSIDE (#968). `drivers.work_frac` comes
 *   from pwr2_condenser (COND.work_loss_per_c: the source and the straight-line simplification).
 *   It scales the OUTPUT only; steamDemand does not read it. The governor holds STEAM FLOW, not
 *   megawatts [sourced, WAT 05 ML11216A094 §5.4.4: the control "does not incorporate MW or impulse
 *   pressure feedback" and "will attempt to maintain constant steam flow"], so LOAD 100 on warm
 *   water makes fewer than 100 MWe and the reactor does not move.
 *
 *   SHAFT SPEED IS KINEMATIC, NOT A TORQUE BALANCE (#598 item 1, 2026-09-01). Until then speed
 *   was `tripped ? 0 : 1800` and the COLD plant therefore reported rated — see TURB below. It is
 *   now synchronous while steam is admitted (a machine on the grid runs at the grid's speed) and
 *   a first-order coastdown when it is not, on a declared constant. That is enough to make the
 *   states a player sees honest: stopped cold, at rated on load, running down after a trip. It
 *   is NOT a rotor inertia model and speed does not gate output; a real torque/inertia coastdown
 *   wants the rotor's own inertia, which no document in any lane's corpus supplies.
 *
 * UNITS: SI internally — mass flow kg/s, enthalpy kJ/kg, power kW. `mwe` is MEGAwatts electrical
 * because that is what the operator's control is graduated in.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W  = RD && RD.water;

  /* ---- SOURCED / RULED PLANT IDENTITY ------------------------------------------------------ */
  var TURB = {
    mwe_rated:    100.0,     /* [ruled] this plant's gross electrical rating */
    mwt_rated:    300.0,     /* [ruled] this plant's thermal rating */
    rpm_rated:    1800,      /* [sourced] Ginna UFSAR ch10 Table 10.1-1 "Turbine speed, rpm 1800" —
                              * a four-pole half-speed machine, which is what saturated-steam PWR
                              * turbines are. */

    /* ---- THE SHAFT (#598 item 1) ----------------------------------------------------------
     * `rpm` used to be `tb.tripped ? 0 : 1800` — a synthesized two-state constant, flagged as
     * one in pwr2_true_state and never fixed. No initial condition boots tripped, so the COLD
     * plant reported 1800 rpm: the board printed rated speed on a Mode 5 reactor and the
     * turbine-generator art scrolled its blades at full tilt with zero steam admitted. The
     * owner's playtest filed it as "turbine always spinning", and both the tile's hover copy
     * and the board's blade-scroll comment already promised a coastdown that did not exist.
     *
     * THE MODEL, AND IT IS ASYMMETRIC ON PURPOSE.
     *
     *   ADMITTED  -> rated, AT ONCE. A generator on the grid is SYNCHRONOUS: its speed is the
     *     grid's, not the steam's. This engine has no separate roll-and-synchronize evolution,
     *     so steam is admitted only once the machine is carrying load — by which point a real
     *     shaft is locked to line frequency. A first-order spin-up was tried here first and is
     *     what forced the point: measured, it drew 20.0 MWe out of a shaft at 510 rpm five
     *     seconds after loading, which is not a lag, it is an impossibility. There is no
     *     spin-up constant, deliberately, and the step is the synchronization.
     *
     *   NOT ADMITTED -> 0, on a first-order coastdown. This is the half that is a real dynamic
     *     and the half the player is meant to watch: a tripped or unloaded rotor runs down on
     *     windage and bearing losses over many minutes.
     *
     * THE COASTDOWN CONSTANT IS [declared], NOT SOURCED. `tools/find_source.js` finds no turbine
     * rotor inertia and no rundown curve anywhere in the three lanes' corpus (searched
     * 2026-09-01: coastdown / rundown / rotor inertia / turning gear — the only coastdown data
     * in the corpus is the reactor coolant pumps'). 240 s is fitted to read as the long rundown
     * it is and is declared as such rather than dressed up with a citation. MEASURED on this
     * plant from a full-power trip: 95.9 % of rated at 10 s, 77.9 % at 1 min, 28.6 % at 5 min,
     * 8.2 % at 10 min, 0.7 % at 20 min.
     *
     * DECLARED SIMPLIFICATION: speed does not gate OUTPUT. `mwe_output` still follows the steam
     * admitted (the #284 law this file exists to enforce). With no spin-up lag the two cannot
     * disagree in the direction that matters — the shaft is at rated whenever there is steam to
     * make power from — but a coasting rotor still makes no power in this model, where a real
     * one gives back its stored energy for a second or two. Gating output on speed would put
     * the shaft inside the plant's energy balance, a much larger change than the indication
     * defect being fixed here. */
    rpm_coastdown_tau_s: 240.0,   /* [declared] */
    /* Steam flow above which the machine counts as ADMITTED. Rated flow on this plant is
     * ~169 kg/s (100 MWe / (eta * dh)), so 1 kg/s is about 0.6 % — below anything the operator
     * can dial and above the numerical dust of a shut governor valve. */
    rpm_admit_kgs:       1.0,     /* [declared] */
    /* Below this the shaft is reported STOPPED. An exponential never reaches zero, and a blade
     * animation creeping at 0.4 rpm for ever is the same lie in the other direction. */
    rpm_stop:            1.0,     /* rpm */

    /* ---- THE GOVERNOR VALVES (#873, 2026-12-13) ------------------------------------------
     * Until #873 the turbine was admitted whatever mass flow its load demand needed at ANY
     * steam pressure: measured, 50 % Power with the dial walked to 100 MWe and rods untouched
     * made 100.0 MWe at 492 psia (3.394 MPa), 60 % of rated pressure, with the governor gauge
     * reading a normal 99 %. Nothing represented the valves reaching full travel.
     *
     * THE LAW. A wide-open valve passes a mass flow proportional to the pressure upstream of
     * it: VALVE CAPACITY = vwo_margin × rated flow × P / P_rated. The governor opens to pass
     * the demand; when the demand exceeds the capacity the valves sit WIDE OPEN and the
     * turbine gets the capacity, so OUTPUT FALLS SHORT OF DEMAND and becomes a function of
     * steam pressure.
     *   [sourced] Ginna UFSAR ch10 (ML20339A040) §10.2.2: the generator accepts "the gross
     *     kilowatt output of the steam turbine with its control valves wide open at rated steam
     *     conditions" — full output is a property of the valves AND the steam conditions.
     *   [sourced] HRTD Transients WAT 05 (ML11216A094) §5.4.4 item 2: "Cooldown transients
     *     initiated from rated thermal power will cause generator load to drop, since throttle
     *     pressure drops below the range of throttle pressure compensation"; Transient 5.21
     *     point 6: "the control valves remain at their initial positions, and load becomes a
     *     function of steam pressure."
     *   [derived] THE LINEAR FORM — choked (Napier) flow through a fixed opening, the law
     *     pwr2_relief already adopts for every other steam path (#633). No turbine valve curve
     *     is in any lane's corpus (find_source 2026-12-13), so the SHAPE of the knee is
     *     UNVERIFIED; a real first stage is not perfectly choked, which this overstates
     *     slightly at low pressure. Declared, DESIGN_COMPANION §8.47.
     *
     * VWO_MARGIN IS [derived], AN UPPER BOUND READ AS AN EQUALITY. Ginna ch10 Table 10.1-1:
     * "Maximum guaranteed, kW 585,000 @ 1775 MWt" and "Maximum gross output, kW 613,640"; and
     * §10.2.2 says the 613.64 MW generator accepts the valves-wide-open output at rated steam
     * conditions — so VWO output is at most 613,640 / 585,000 = 1.049 of the guaranteed rating.
     * Taken as equal. It is what puts the governor at 95.3 % (not 100 %) at rated: the margin a
     * real unit keeps so a small pressure dip at full load does not cost output. */
    vwo_margin:   613640 / 585000,   /* [derived] Ginna ch10 Table 10.1-1, see above */
    /* The throttle pressure the rating is quoted at — the SG design point, 825 psia
     * (5.688 MPa) [sourced: Ginna ch10 §10.3.2.2, "3.9 x 10^6 lbm/hr saturated steam at
     * 810 psig, at the steam generator outlet nozzle"]. A SECOND COPY of pwr2_sg's createSG
     * default; run_pwr2_turbine asserts the two agree, the same discipline as rated flow. */
    P_rated_mpa:  825 / 145.038,

    /* ---- THE STEAM-PATH LAG (OWNER RULINGS 2026-12-18: "1" — add the output lag; then "Let's
     * make it a 5 second lag" — the reheater constant is 5 s) ----------------------------------
     * Until this, electrical output was the steam admitted THIS step times the specific work:
     * the generator followed the governor valve with no delay at all. A real tandem-compound
     * reheat turbine does not. The valve meters steam into the HP casing; the HP stages make
     * their share of the work within a fraction of a second (the steam chest and inlet piping
     * fill), but the steam that leaves the HP goes through the moisture-separator reheater and
     * the crossover piping before the LP stages see it, and that volume takes seconds to
     * re-pressurize. So roughly half the shaft power follows the valve almost at once and the
     * other half follows it on the reheater's time constant.
     *
     * WHY THE LAG IS OPEN-LOOP HERE. [sourced] HRTD Transients WAT 05 (ML11216A094) §5.4.4: the
     * EHC sets valve POSITION and "does not incorporate MW or impulse pressure feedback"; "a load
     * decrease proceeds as fast as the control valves can close". Nothing closes a loop on MWe,
     * so the steam path's lag shows on the wattmeter as it is, and the valve leads the meter.
     *
     * THE MODEL — the standard reheat-turbine block, two first-order lags IN SERIES:
     *     x_hp' = (P_adm - x_hp) / tau_chest       (steam chest + HP inlet)
     *     x_lp' = (x_hp  - x_lp) / tau_reheat      (MSR + crossover, feeding the LP stages)
     *     P_elec = f_hp * x_hp + (1 - f_hp) * x_lp
     * where P_adm = steam_admitted * dh * eta is what the admitted steam makes AT STEADY STATE —
     * the old instantaneous output, so every steady operating point is unchanged bit for bit.
     * The crossover (~0.7 s) is folded into the reheater: it is a seventh of it and in series.
     *
     * ⚠ THE CONSTANTS ARE [derived] AND UNVERIFIED — no Westinghouse turbine time constant is in
     * any lane's corpus (find_source 2026-12-18: reheater / crossover / time constant / steam
     * chest). They are the generic textbook reheat-turbine values (steam chest ~0.25 s, reheater
     * ~5-10 s, HP-and-IP share ~0.5 of the power), taken from a search-result paraphrase, NOT an
     * opened document; declared as such, DESIGN_COMPANION §8.57. The reheater's 5 s is the owner's
     * pick (2026-12-18: "This is a small plant so I thought the short end is better. Plus I don't
     * want people to wait too long") and the LOW end of that range: a real unit may lag up to
     * twice as long.
     *
     * WHERE THE LAGGED ENERGY GOES (energy is conserved, not lost). The SG still delivers the
     * steam the valve passes — what the PRIMARY sees is unchanged — and the condenser still takes
     * (1 - eta) of it. The share not yet on the wattmeter is held in the steam path:
     *     stored = tau_chest * x_hp + (1 - f_hp) * tau_reheat * x_lp      (kJ, kW s)
     * and d(stored)/dt = P_adm - P_elec exactly (the sum of the two lag equations). On a load
     * increase the path fills (output trails the valve); on a decrease it empties (output
     * trails it down). On a TRIP the generator breaker opens and the intercept valves close:
     * output goes to zero AT ONCE and the stored energy (~275 MJ from 100 %: about 1.4 s of the
     * condenser's rated duty) leaves the books — in a real unit it goes to the condenser through
     * the drains and the rotor's overspeed; here it is discarded, a declared simplification. */
    tau_chest_s:  0.25,    /* [derived] UNVERIFIED — generic steam-chest constant, see above */
    tau_reheat_s: 5.0,     /* [ruled] owner 2026-12-18 "Let's make it a 5 second lag" — the LOW end of the
                            * generic 5-10 s reheater range, so the slowest-responding real units lag
                            * longer than this; UNVERIFIED against any Westinghouse document */
    f_hp:         0.5,     /* [derived] UNVERIFIED — HP(+IP) share of shaft power, see above */
    src: 'Ginna UFSAR ch10 (ML20339A040) Table 10.1-1, §10.1.2.1, §10.2.2; WAT 05 (ML11216A094) §5.4.4'
  };

  /* THE SOLVE. eta = mwe_rated / mwt_rated, exactly — see the header. Written as the division
   * rather than as 0.3333 so that moving either rating re-solves it instead of silently
   * disagreeing with the plant it describes. */
  function etaCycle() { return TURB.mwe_rated / TURB.mwt_rated; }

  /* ---- THE SOURCED LOAD-FOLLOWING ENVELOPE ------------------------------------------------
   * Ginna UFSAR ch10 §10.1.2.1, verbatim: "load changes up to generation step load increases of
   * 10% of full power and ramp increases of 5% of full power per min within the load range of
   * 12.8% to 100% of full power without reactor trip… Similar step and ramp load reductions are
   * possible within the range of 100% to 12.8%."
   *
   * REPORTED, NOT ENFORCED (HR5). This layer says whether a demand is inside the envelope; it does
   * not refuse one. Rate limiting is a control-layer actuation — the current engine puts its
   * `load_rate_pct_per_min` in config and enforces it in `load_mode.js`, which is the control side,
   * and that division is the house rule. */
  var ENVELOPE = {
    min_load_pct: 12.8, max_load_pct: 100.0,
    step_pct: 10.0, ramp_pct_per_min: 5.0,
    src: 'Ginna UFSAR ch10 (ML20339A040) §10.1.2.1'
  };

  function createTurbine(opts) {
    opts = opts || {};
    return {
      load_target_mwe: opts.load_target_mwe === undefined ? TURB.mwe_rated : opts.load_target_mwe,
      tripped:         opts.tripped === undefined ? false : !!opts.tripped,
      mwe_rated:       opts.mwe_rated === undefined ? TURB.mwe_rated : opts.mwe_rated,
      generated_kJ:    opts.generated_kJ === undefined ? 0 : opts.generated_kJ,
      /* SHAFT SPEED IS NOW STATE (#598 item 1). The caller seeds it: a plant that boots at power
       * boots synchronized, a cold or shut-down plant boots STOPPED. Defaulting to rated would
       * re-ship the very defect — every initial condition boots `tripped: false`, which is what
       * made the old `tripped ? 0 : 1800` report 1800 rpm on a Mode 5 reactor — so the default
       * here is 0 and pwr2_engine names the one case that is not. */
      rpm:             opts.rpm === undefined ? 0 : Math.max(0, +opts.rpm)
    };
  }

  /* steamDemand(tb, P_mpa, h_feed) — the mass flow the turbine must be admitted to make its
   * demanded load at the CURRENT steam conditions.
   *
   * This is the pressure compensation, and it is not cosmetic: as secondary pressure rises, h_g
   * falls slightly, so the SAME electrical demand needs slightly MORE steam. Inverting the output
   * expression is what makes the two consistent — a turbine whose demand and output used different
   * enthalpies would silently fail to deliver what it asked for. */
  function steamDemand(tb, P_mpa, h_feed) {
    if (tb.tripped) return 0;
    var dh = W.h_g(P_mpa) - h_feed;
    if (!(dh > 0)) return 0;
    return (tb.load_target_mwe * 1000) / (etaCycle() * dh);      /* kg/s */
  }

  /* valveCapacity(P_mpa, rated_kgs) — the mass flow the governor valves pass WIDE OPEN at
   * steam pressure P (#873; the law and its sources are at TURB.vwo_margin). */
  function valveCapacity(P_mpa, rated_kgs) {
    if (!(P_mpa > 0) || !(rated_kgs > 0)) return 0;
    return TURB.vwo_margin * rated_kgs * P_mpa / TURB.P_rated_mpa;
  }

  /* governorAdmission(tb, P_mpa, h_feed, rated_kgs) — what the governor valves ACTUALLY admit.
   *
   * The load controller asks for steamDemand; the valves pass at most valveCapacity. The
   * position is the fraction of the wide-open flow being passed, so it reads 1.0 exactly when
   * the valves are the limit. `rated_kgs` is the plant's RATED steam scale (pwr2_engine's
   * frozen rated_steam), not the IC's own — the valves do not resize with the dispatch. */
  function governorAdmission(tb, P_mpa, h_feed, rated_kgs) {
    var demand = steamDemand(tb, P_mpa, h_feed);
    var cap = valveCapacity(P_mpa, rated_kgs);
    var steam = Math.min(demand, cap);
    return {
      demand_kgs:   demand,
      capacity_kgs: cap,
      steam_kgs:    steam,
      valve_frac:   tb.tripped ? 0 : (cap > 0 ? steam / cap : 0),
      limited:      !tb.tripped && demand > cap
    };
  }

  /* stepTurbine(tb, dt, drivers) -> what the generator actually made.
   *
   *   drivers.steam_kgs  mass flow the SG ACTUALLY delivered (may differ from the demand: the SG
   *                      can be pressure-limited, isolated, or dry)
   *   drivers.P_mpa      secondary pressure the steam is delivered at
   *   drivers.h_feed     feedwater enthalpy, from the SG's own sourced value
   *   drivers.work_frac  the condenser's factor on the work (#968); absent = 1
   *
   * OUTPUT FOLLOWS THE STEAM ADMITTED, NOT THE LOAD DEMANDED. That distinction is the whole reason
   * the current engine's #284 exists: reading output off the demand meant a load rejection showed
   * full electrical output while the dump vented the difference — the operator asked for 50 MWe
   * and the gauge said 99. */
  function stepTurbine(tb, dt, drivers) {
    drivers = drivers || {};
    if (drivers.steam_kgs === undefined) {
      throw new Error('pwr2_turbine: drivers.steam_kgs is REQUIRED — output follows the steam the ' +
                      'turbine is ADMITTED, and this layer will not read it off the demand.');
    }
    if (drivers.P_mpa === undefined) {
      throw new Error('pwr2_turbine: drivers.P_mpa is REQUIRED — the enthalpy the steam carries ' +
                      'depends on the pressure it arrives at.');
    }
    var h_feed = drivers.h_feed === undefined ? 0 : drivers.h_feed;
    /* WET STEAM MAKES LESS WORK (2026-12-17, independent review W1). `h_steam` is the enthalpy the generator actually
     * exported (pwr2_sg `steam_out_h`); the caller passes it only while the SG carries water over, so dry steam keeps
     * h_g(P) bit for bit. Before: an overfilled SG at 37 % carryover exported 2212 kJ/kg against 2788 dry and the
     * turbine still made 100 MWe on 74.7 % core heat -- 1.338 MWe per % of core heat against 1.004, energy from nowhere.
     * Reachable on the Simplified PWR (no SG hi-hi turbine trip, feed manual) within minutes of an uncompensated cut. */
    var dh = (drivers.h_steam !== undefined ? drivers.h_steam : W.h_g(drivers.P_mpa)) - h_feed;
    if (!(dh > 0)) dh = 0;

    var eta = etaCycle() * (drivers.work_frac === undefined ? 1 : drivers.work_frac);   /* #968 */
    var kW = tb.tripped ? 0 : drivers.steam_kgs * dh * eta;
    if (kW < 0) kW = 0;

    /* ---- THE STEAM-PATH LAG (owner ruling 2026-12-18) — the model, the constants and where
     * the lagged energy goes are at TURB.tau_reheat_s. `kW` above is what the admitted steam
     * makes AT STEADY STATE; what reaches the generator trails it through the two lags.
     * TRIPPED: the breaker is open, output is zero at once and the path's stored energy is
     * dropped (declared there). UNSEEDED (an old save, a fresh IC, a hand-built tb): seed both
     * lags at the steady value, so a plant boots — and an old save loads — settled, with no
     * phantom transient. Exact exponentials per step, the shaft's own discipline below: the ops
     * harness ticks 0.1 s and the campaign coarser, and a forward-Euler lag at 0.25 s would go
     * unstable at a 0.5 s step. */
    if (tb.tripped) { tb.lag_hp_kW = 0; tb.lag_lp_kW = 0; }   /* the breaker: THE one place a trip zeroes output */
    else {
      if (!isFinite(tb.lag_hp_kW) || !isFinite(tb.lag_lp_kW)) { tb.lag_hp_kW = kW; tb.lag_lp_kW = kW; }
      if (dt > 0) {
        tb.lag_hp_kW += (kW - tb.lag_hp_kW) * (1 - Math.exp(-dt / TURB.tau_chest_s));
        tb.lag_lp_kW += (tb.lag_hp_kW - tb.lag_lp_kW) * (1 - Math.exp(-dt / TURB.tau_reheat_s));
      }
    }
    var kW_adm = kW;
    kW = TURB.f_hp * tb.lag_hp_kW + (1 - TURB.f_hp) * tb.lag_lp_kW;
    var stored_kJ = TURB.tau_chest_s * tb.lag_hp_kW + (1 - TURB.f_hp) * TURB.tau_reheat_s * tb.lag_lp_kW;
    tb.generated_kJ += kW * dt;

    /* ---- THE SHAFT (#598 item 1) — see TURB for the model and the declared constants ---- */
    if (tb.rpm === undefined || !isFinite(tb.rpm)) tb.rpm = 0;   /* an old save, or a hand-built tb */
    var admitted = !tb.tripped && drivers.steam_kgs > TURB.rpm_admit_kgs;
    if (admitted) {
      tb.rpm = TURB.rpm_rated;                                   /* synchronous — see TURB */
    } else if (dt > 0) {
      /* exact exponential over the step, not a forward Euler fraction. dt is 0.02 s here and
       * either form would do, but the ops harness runs 0.1 s and the campaign coarser still,
       * and an explicit step is where a lag starts to depend on the cadence it was ticked at
       * (the PROTECTION_DT trap, one layer down). */
      tb.rpm += (0 - tb.rpm) * (1 - Math.exp(-dt / TURB.rpm_coastdown_tau_s));
      if (tb.rpm < TURB.rpm_stop) tb.rpm = 0;
    }

    var pct = (kW / 1000) / tb.mwe_rated * 100;
    return {
      mwe_output:      kW / 1000,
      /* what the admitted steam makes at steady state — the valve's side of the lag — and the
       * energy held in the steam path between the two (TURB.tau_reheat_s). Report fields only;
       * no true_state channel reads them. */
      admitted_mwe:    tb.tripped ? 0 : kW_adm / 1000,
      steam_path_stored_kJ: stored_kJ,
      /* THE LOW-PRESSURE PART'S SHARE (2026-12-28, for the board's drawing): the state behind the reheater, as a share of the
       * full rated output it stands for. It trails the high-pressure part by TURB.tau_reheat_s. A report, nothing reads it back. */
      lp_power_pct:    tb.lag_lp_kW / 1000 / tb.mwe_rated * 100,
      load_target_mwe: tb.tripped ? 0 : tb.load_target_mwe,
      /* THE MISMATCH, reported: the load demanded minus what the METER reads. At steady state a
       * positive value means the turbine is admitted less steam than its demand needs (valves
       * wide open, the SG short of pressure) — the observable that makes a shortfall legible.
       * Since the steam-path lag (owner 2026-12-18) it also swings for seconds on ANY load
       * change: positive for ~5 s after a raise while the reheater fills, negative after a cut.
       * Read it as a shortfall only once the plant has settled. (The board's load_imbalance_mwe
       * is computed separately in pwr2_true_state from the same two quantities.) */
      deficit_mwe:     (tb.tripped ? 0 : tb.load_target_mwe) - kW / 1000,
      steam_kgs:       drivers.steam_kgs,
      specific_work_kJ_per_kg: dh * eta,
      eta_cycle:       eta,
      rpm:             tb.rpm,
      /* THE GOVERNOR POSITION (#873), forwarded from governorAdmission when the caller has
       * one; absent on a hand-driven fixture, which has no valves. */
      valve_frac:      drivers.valve_frac,
      valve_limited:   drivers.valve_limited === true,
      /* THE TRIP LATCH, REPORTED DIRECTLY. pwr2_true_state used to derive `turbine_tripped` from
       * `rpm === 0`, which was exact while rpm was a two-state constant and is WRONG the moment
       * it is continuous: a tripped machine reads a few hundred rpm for twenty minutes on the way
       * down, and every consumer of that flag — the OFF lamp, C-8 on the steam dumps, permissive
       * 9 — would have seen the trip un-latch itself as the rotor slowed. Publish the latch. */
      tripped:         !!tb.tripped,
      generated_kJ:    tb.generated_kJ,
      load_pct:        pct,
      /* THE SOURCED ENVELOPE, reported and never enforced — see ENVELOPE. */
      within_envelope: pct >= ENVELOPE.min_load_pct - 1e-9 && pct <= ENVELOPE.max_load_pct + 1e-9
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.turbine = {
    TURB: TURB, ENVELOPE: ENVELOPE, etaCycle: etaCycle,
    createTurbine: createTurbine, steamDemand: steamDemand, stepTurbine: stepTurbine,
    valveCapacity: valveCapacity, governorAdmission: governorAdmission
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
