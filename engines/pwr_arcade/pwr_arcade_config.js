/* pwr_arcade_config.js — constants for the Simplified PWR "arcade" engine
 * (Blueprint/pwr_arcade_engine_spec.md, owner-approved 2026-12-17).
 *
 * EVERY constant carries one tag:
 *   INHERITED  copied from PWR2; the file:line is given (workbench tree at 8ff61ac3).
 *   MEASURED   stepped on PWR2's Simplified profile, full stack, seed 4242, hot_full_power, 30 s
 *              settle (the spec's probes; re-measured by test/run_arcade_parity.js P0).
 *   DERIVED    computed from INHERITED/MEASURED values by the algebra stated beside it.
 *   PROPOSED   this engine's own number, to be tuned. No recalled plant numbers.
 * SI internally: MPa, degC, kg, s, MW / kW.
 */
(function (root) {
  'use strict';
  var RD = root.RD = root.RD || {};
  var NS = RD.pwr_arcade = RD.pwr_arcade || {};

  var FT3 = 0.0283168466;          /* m3 per ft3 */
  var PSI = 145.0377;              /* psi per MPa */

  /* six-group delayed set, INHERITED pwr2_kinetics.js:149-150; collapsed to one group below */
  var BETA_I = [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273];
  var LAMBDA_I = [0.0124, 0.0305, 0.111, 0.301, 1.14, 3.01];
  var meanDelay = 0; for (var g = 0; g < 6; g++) meanDelay += BETA_I[g] / LAMBDA_I[g];
  meanDelay /= 0.006502;           /* 13.04 s */

  var C = {
    PSI: PSI,
    /* ---- rating ---- */
    Q_rated_MW: 300.0,             /* INHERITED pwr2_turbine.js:78 */
    MWe_rated: 100.0,              /* INHERITED pwr2_turbine.js:77 */

    /* ---- kinetics: one-group point kinetics, exact 2x2 exponential per sub-step ---- */
    beta: 0.006502,                /* INHERITED pwr2_kinetics.js:151 */
    Lambda: 2.0e-5,                /* s, INHERITED pwr2_kinetics.js:155 */
    lambda_c: 1 / meanDelay,       /* s^-1, DERIVED: 1 / (Σβi/λi / β) = 1/13.04 s (pwr2_kinetics.js:149-151) */
    source: 1.0988e-6,             /* fraction of rated per s, INHERITED pwr2_kinetics.js:435 */
    n_max: 20.0,                   /* PROPOSED: a cap on fission power (2000 %) so a prompt excursion stays finite */

    /* ---- reactivity ---- */
    rod_worth_control: 0.04068,    /* dk/k, INHERITED pwr2_kinetics.js:316 */
    rod_worth_shutdown: 0.03676,   /* dk/k, INHERITED pwr2_kinetics.js:317 */
    rod_max_steps: 627,            /* INHERITED pwr2_kinetics.js:335 */
    rod_curve_K: 0.36,             /* S-curve flattening, INHERITED pwr2_kinetics.js:360 (scruve, :741) */
    boron_worth_per_ppm: 1.0e-4,   /* dk/k per ppm, INHERITED pwr2_kinetics.js:279 */
    mod_anchor_pcm_per_F: -31.43,  /* INHERITED pwr2_kinetics.js:197 */
    mod_boron_zero_ppm: 986.0,     /* INHERITED pwr2_kinetics.js:196 */
    mod_cal_T_c: 260.0,            /* the anchor's own temperature, INHERITED pwr2_kinetics.js:202 */
    mod_g_min: -0.076,             /* boron-factor floor, INHERITED pwr2_kinetics.js:627 ("about -0.076") */
    T_mod_ref_c: 304.5,            /* INHERITED pwr2_kinetics.js:311 */
    alpha_D: -2.5e-5,              /* Doppler chord, K^-1, INHERITED pwr2_kinetics.js:373 */
    T_hzp_c: 291.67,               /* INHERITED pwr2_kinetics.js:293 */
    T_fuel_ref_c: 684.2,           /* INHERITED pwr2_kinetics.js:310; the log form is pwr2_kinetics.js:450-457 */
    xenon_worth: 0.025,            /* dk/k at full-power equilibrium, INHERITED pwr2_kinetics.js:397 */

    /* ---- fuel ---- */
    tau_fuel_s: 3.26,              /* INHERITED pwr2_reactor.js:18 */
    fuel_rise_c: 397.3,            /* MEASURED: T_fuel 701.92 − Tavg 304.60 degC at full power */

    /* ---- primary coolant (one lump) ---- */
    V_loop_m3: 858.1 * FT3,        /* 24.30 m3, INHERITED pwr2_geometry.js:70 */
    cp_primary: 5.698,             /* kJ/kg-K, DERIVED pwr2_water.cp_l(304.6 degC, 15.41 MPa) */
    Tavg0_c: 304.599,              /* MEASURED */
    dT_full_c: 32.71,              /* full-power loop delta-T, INHERITED pwr2_sources.js:230 (DESIGN.dt_c) */
    /* liquid density at 15.41 MPa, quartic in x = (T − 300)/50, fitted to pwr2_water.rho_l over
     * 240–345 degC (max error 0.76 kg/m3). DERIVED. */
    rho_fit: [725.8862144523089, -102.31661338554186, -27.085130475582403, -18.08730361626568, -7.857565589424808],

    /* ---- steam generator (one saturated pool) ---- */
    sg_flow_exp: 0.3,              /* duty ∝ flow^0.3, PROPOSED */
    M_sg0_kg: 12785,               /* INHERITED pwr2_sg.js:46 */
    h_feed: 962.0,                 /* kJ/kg, INHERITED pwr2_sg.js:48 */
    Ps0_mpa: 5.6974,               /* MEASURED */
    c_sg: 5.0,                     /* kJ/kg-K effective pool heat capacity, PROPOSED (≈ saturated-liquid cp near 272 degC) */
    /* secondary saturation, fitted to pwr2_water over 150–300 degC, x = (T − 270)/50. DERIVED. */
    lnPsat_fit: [1.7055639623087993, 0.782179871545687, -0.07318228989269245, 0.0077379758324463005, -0.001234672761278228],
    /* primary saturation, ln P(MPa) quartic in x = (T − 330)/40, 280–373.9 degC: DERIVED by least squares on
     * pwr2_water.P_sat at 0.5 degC steps, max error 1.1e-5 relative, 0.034 psi (critic S1) */
    lnPsat_pri_fit: [2.553819483905104, 0.5154269550389331, -0.027028257190093708, 0.004226977940580831, -0.000005436185680786015],
    hfg_fit: [1604.5813929798244, -298.59653719049453, -51.189945476867635, -6.323528212718732],
    hf_fit: [1185.4457936705328, 255.32477917969604, 15.481922667575535, 2.1822399460111828],

    /* ---- turbine, dump, SG safeties ---- */
    tau_governor_s: 2.0,           /* PROPOSED (spec §2 item 7) */
    governor_max: 1.10,            /* PROPOSED valve margin: at 1.00 the valves sit wide open at rated and a
                                    * rods-in transient cannot restore load (MEASURED: power stuck −1.09 % at 300 s) */
    tau_turbine_trip_s: 0.2,       /* PROPOSED: stop-valve closure on a reactor trip */
    dump_open_mpa: 7.03,           /* INHERITED pwr2_sg.js:49 */
    dump_band_mpa: 50 / PSI,       /* full open 50 psi above, PROPOSED */
    dump_capacity: 1.0,            /* × rated steam flow, ruled 2026-12-16 */
    tau_dump_s: 1.0,               /* PROPOSED valve stroke lag */
    sgsv_lift_mpa: (1085.0 + 14.7) / PSI,  /* INHERITED pwr2_relief.js:118-119 */
    sgsv_accum: 0.03,              /* full flow at +3 % accumulation, INHERITED pwr2_relief.js:100 */
    sgsv_capacity: 1.0,            /* × rated steam flow, PROPOSED */

    /* ---- feed ---- */
    tau_feed_s: 2.0,               /* PROPOSED valve/pump lag */
    feed_trim_tau_s: 120.0,        /* AUTO level trim time constant, PROPOSED (ruled 2026-12-17: "a slow trim toward the level program") */
    sg_level_program_pct: 65.0,    /* INHERITED layers/control/pwr_control.js:2010 (program: 65 % NR; = sg_level_nominal, engines/pwr/pwr_config.js:1636) */
    feed_max: 1.5,                 /* × rated, PROPOSED */
    relief_taper_pct: 5,           /* RETIRED by P5 (kept for the relief_taper injection only): the S1 relief taper */
    /* ---- P5 meltdown path ---- */
    void_above_core_frac: 0.5974,  /* loop volume above the core top, fraction: (upper plenum 67.9 + heads 62.9 + hot legs 34.30 + SG tubes 259.3 ft3) / ring 710.47 ft3, DERIVED pwr2_geometry.js:103-122 */
    void_sg_tubes_frac: 0.3650,    /* SG tube volume, fraction: 259.3 / 710.47 ft3, DERIVED pwr2_geometry.js:115 — drains first */
    void_core_frac: 0.1025,        /* core coolant volume, fraction: 72.8 / 710.47 ft3, DERIVED pwr2_geometry.js:107 */
    core_steam_cond_kW_K: 1.0,     /* uncovered fuel → steam conductance, kW/K per whole core, PROPOSED (0.13 % of the rated 755 kW/K); small also because Zr oxidation heat is not modelled */
    quench_tau_s: 5.0,             /* a re-covered hot spot quenches to the water, PROPOSED */
    bj_A: 33.3e6,                  /* mg2/cm4/s, Baker-Just pre-exponential, INHERITED pwr2_damage.js:101 (Ginna UFSAR ch15 §15.3.2.4.2) */
    bj_E_R: 45500 / 1.986,         /* K, INHERITED pwr2_damage.js:102 */
    bj_heat_J_per_g: 1510 * 4.184, /* 1510 cal/g Zr, INHERITED pwr2_damage.js:105 */
    clad_area_m2: 606.3,           /* clad outer surface, INHERITED pwr2_damage.js:57 (from pwr2_fuel.js geometry; same 300 MWt core) */
    zr_w_max_mg_cm2: 2136 / 606.3 * 100,   /* 352.3 mg/cm2 = all the clad's 2,136 kg Zr, INHERITED pwr2_damage.js:57, :160 (mass over surface) */
    clad_limit_c: (2200 - 32) / 1.8,   /* 1204.4 degC: core DAMAGE latches here — 10 CFR 50.46 peak cladding limit, INHERITED pwr2_damage.js:111 */
    uo2_melt_c: 3100 - 273.15,     /* 2826.85 degC: core MELT latches here — UO2 melting point (GEND-061), INHERITED pwr2_damage.js:121 */
    sg_dry_frac: 0.10,             /* SG duty falls linearly to 0 below this fraction of M_sg0 (tube uncovery), PROPOSED (critic B1) */
    sg_cap_floor_frac: 0.05,       /* SG heat-capacity floor, fraction of M_sg0 — keeps the energy equation finite at dryout, PROPOSED (critic B1) */

    /* ---- SG level: collapsed level from mass, plus the void (shrink and swell) ---- */
    sg_level0_pct: 65.0,           /* = the AUTO level program (INHERITED layers/control/pwr_control.js:2010), so the IC is a fixed point; PWR2 MEASURES 65.26 % at full power */
    sg_level_per_kg: 0.0078,       /* PROPOSED: fitted to PWR2's MEASURED −30.7 points in 120 s at 80 % feed */
    sg_void_worth_pct: 25.5,       /* PROPOSED: PWR2's MEASURED gauge drop 63.7 → 38.2 % 10 s after a trip */
    tau_void_s: 5.0,               /* INHERITED PWR2 swell lag (#872, UNVERIFIED there) */
    M_hw0_kg: 35543,               /* MEASURED hotwell mass */

    /* ---- operator drives ---- */
    /* FASTER ARCADE RODS (owner ruling 2026-12-17: "Keep speed for standard plant. Give arcade faster rods.").
     * PROPOSED: a full 627-step stroke in 25 s = 25.08 steps/s (1,505 steps/min). Was 2.4 steps/s (48/min × 3,
     * pwr2_engine.js:124,177), a 261 s stroke. Still rate-limited, so a withdrawal ramps. The full PWR keeps its
     * sourced 72 steps/min maximum. DECLARED DEPARTURE: no real drive runs this fast. */
    rod_stroke_s: 25.0,
    rod_speed_ctrl: 627 / 25.0,
    rod_sd_travel_s: 3.0,          /* INHERITED pwr2_engine.js:176 */
    /* NO BORON CONTROL (owner ruling 2026-12-17: "Let's drop boron from the arcade plant."). DECLARED
     * DEPARTURE: a real PWR runs near all-rods-out on boron; this plant runs on rods parked mid-bank with
     * boron a fixed constant. The full PWR keeps boron. */
    rod_ctrl0: 314,                /* PROPOSED: mid-travel. The integral curve is symmetric about 313.5 steps
                                    * (2,034 pcm each way); at 314: 2,029.6 pcm out, 2,038.4 pcm in */
    boron0_ppm: 419.011,           /* DERIVED: the fixed boron that holds the full-power balance with the bank at
                                    * 314 and PWR2's reactivity budget unchanged (was MEASURED 613.367 at 606 steps) */

    /* ---- pressurizer (P2) ---- */
    V_pzr_m3: 4.176,               /* INHERITED pwr2_pressurizer.js:126 */
    pzr_level0_pct: 61.63,         /* MEASURED */
    p_setpoint_mpa: 15.41,         /* INHERITED pwr2_sources.js:230 (DESIGN.P_mpa); MEASURED control_state.pressure_setpoint 15.41 */
    heater_prop_kW: 36.4,          /* INHERITED pwr2_pressurizer.js:185 */
    heater_backup_kW: 121.4,       /* INHERITED pwr2_pressurizer.js:186 */
    prop_full_on_psi: -15, prop_off_psi: +15, backup_on_psi: -25, backup_off_psi: -17,   /* INHERITED pwr2_pressurizer.js:307-310 */
    spray_start_psi: +25, spray_full_psi: +75,    /* INHERITED pwr2_pressurizer.js:311-312 */
    porv_open_psi: +100,           /* INHERITED pwr2_pressurizer.js:313 */
    porv_reseat_psi: +85,          /* INHERITED pwr2_pressurizer.js:523 */
    porv_kg_s: 179000 / 7936.64,   /* 22.55 kg/s, one PORV, INHERITED pwr2_pressurizer.js:495 ("179,000 lb/hr") */
    safety_open_mpa: 17.24,        /* INHERITED pwr2_pressurizer.js:521 */
    safety_accum: 0.03,            /* pressurizer safeties: +3 % accumulation, PROPOSED by analogy with the SG safeties' INHERITED pwr2_relief.js:100 (critic H1) */
    safety_reseat_mpa: 17.24 * 0.97, /* PROPOSED 3 % blowdown */
    safety_kg_s: 2 * 179000 / 7936.64, /* PROPOSED: two PORVs' worth */
    heater_loss_kW: 16.41,         /* MEASURED: the heater power that holds full power steady */
    rho_steam_pzr: 132.3,          /* kg/m3, DERIVED pwr2_water.rho_v_sat(344.3 degC) */
    tsat_p0_c: 344.315,            /* DERIVED pwr2_water.T_sat(15.41) */
    tsat_slope_c_per_mpa: 5.215,   /* DERIVED pwr2_water, dT_sat/dP at 15.41 MPa */
    K_s_mpa: 1.5,             /* PROPOSED: dP = K_s · (insurge volume / steam volume). Swept 1.0/1.5/2.0/2.5 on a 100→50 MWe cut: peak +49/+69/+92/+99 psi, the last held by the PORV (+100 psi) and venting 14.7 kg. 1.5 keeps 31 psi of margin so the commonest transient costs no inventory; PWR2 MEASURES +108 psi */
    K_h_mpa_per_kJ: 6.0e-6,      /* PROPOSED, fitted: dP/dt per kW of net heater power */
    K_sp_mpa_s: 0.0179,         /* PROPOSED, fitted: dP/dt at full spray, nominal spray ΔT */

    /* ---- loop flow (P2) ---- */
    coast_tau_s: 14.0,             /* PROPOSED: W = 1/(1 + t/14 s), fitted to PWR2 MEASURED 86/58/41 % at 2/10/20 s */
    natcirc_scale: 0.233,          /* PROPOSED: W_nc = 0.233 (Q/Q_rated)^(1/3); shape sourced (CLAUDE.md), scale fitted to PWR2's 20.7 %, not a real-plant figure */
    pump_start_tau_s: 5.0,         /* PROPOSED */
    loop_dt_tau_s: 5.4,            /* the loop ΔT lags by half a loop transit at full flow, scaled 1/W: DERIVED
                                    * 17,403 kg / (300 MW / (5.698 kJ/kg-K × 32.71 K)) = 10.8 s transit; the half is PROPOSED */

    /* ---- decay heat (P3) ---- */
    decay_H0: [0.0268319, 0.0193747, 0.00772324, 0.00855037],              /* INHERITED pwr2_kinetics.js:165 (sum 0.06248) */
    decay_lambda: [0.0303948, 0.00130630, 0.0000794659, 0.00000287062],    /* s^-1, INHERITED pwr2_kinetics.js:166 */
    slow_tau_s: 300,               /* groups with tau over 5 min run × slow_factor (spec §2 item 13) */

    /* ---- iodine / xenon (P3) ---- */
    gamma_I: 0.061, gamma_X: 0.003,            /* INHERITED pwr2_kinetics.js:173-174 */
    lambda_I: 2.87e-5, lambda_X: 2.09e-5,      /* s^-1, INHERITED pwr2_kinetics.js:175-176 */
    sigma_phi: 7.9e-5,                         /* s^-1 at rated flux, INHERITED pwr2_kinetics.js:185 */
    xenon_forecast_s: 600,                     /* the forecast horizon: 10 plant-minutes (ruled 2026-12-17) */
    xenon_forecast_pts: 11,                    /* PROPOSED: one point a minute, 0..10 */
    /* the xenon reference latches ONCE on entering a XENON steady state (critic round 2 H1): at power (P-7),
     * |xenon rate| under steady_xe_rate and iodine within steady_iodine_frac of its equilibrium for the
     * current power, held steady_hold_s. All PROPOSED. */
    steady_xe_rate_pcm_s: 0.02,
    steady_iodine_frac: 0.01,
    steady_hold_s: 30,
    steady_power_rate: 0.0005,     /* /s — the OLD detector, kept only for the old_steady_detector injection */
    steady_tavg_rate_c: 0.01,      /* degC/s — ditto */

    /* ---- trip (P3) ---- */
    scram_ctrl_s: 2.5,             /* control bank insertion, INHERITED pwr2_engine.js:239 */
    scram_sd_s: 2.0,               /* shutdown bank insertion, INHERITED pwr2_engine.js:242 */

    /* ---- would_trip (spec §4): INHERITED pwr2_protection.js, line per entry ---- */
    trip: {
      hi_pzr_press_mpa: 2350 / PSI,        /* :130 */
      lo_pzr_press_mpa: 1775 / PSI,        /* :131 */
      hi_flux_frac: 1.15,                  /* :133 */
      lo_flow_frac: 0.87,                  /* :134 */
      hi_pzr_level_frac: 0.87,             /* :144 */
      p7_frac: 0.08,                       /* :180 */
      si_lo_pzr_press_mpa: 1715 / PSI,     /* :185 */
      si_lo_steam_press_mpa: 327.7 / PSI,  /* :186 */
      sg_lolo_frac: 0.17,                  /* :268 */
      ot_k1: 1.30, ot_k2_per_psi: 0.00093, ot_k3_per_f: 0.0185, op_k4: 1.15,   /* :311-314 */
      ot_t_ref_f: 304.5 * 9 / 5 + 32, ot_p_ref_psia: 2250.0,                   /* :316-317 */
      lead_s: 12.0, lag_s: 2.0,            /* :644 */
      delay: { hi_pzr_press: 2.0, lo_pzr_press: 2.0, hi_flux_hi: 0.5, lo_flow: 1.0, hi_pzr_level: 2.0,
               sg_lolo_level: 2.0, ot_delta_t: 2.0, op_delta_t: 2.0, si_lo_pzr_press: 2.0, si_lo_steam_press: 2.0 }  /* :577-611 */
    },

    /* ---- instruments (P3): first-order lags, PROPOSED; P4 adds seeded noise ---- */
    inst_tau_s: { power: 0.1, pressure: 0.2, pzr_level: 0.5, sg_level: 0.5, flow: 0.2, temp: 1.0, steam_pressure: 0.2 },

    /* ---- time compression (ruled 2026-12-17: 60×, slow processes only) ---- */
    hfg_pri_fit: [5.569642814821396, 0.37254611443025293, 0.004845153323694565, -0.00019681936184336112],   /* kJ/kg, ln hfg = cubic in ln(373.946 − T); DERIVED, fit to pwr2_water.h_fg_T 280–373 degC, max err 0.30 % */
    decay_slow_factor: 60,         /* decay heat's slow groups — PENDING OWNER (60x vs 1x, 2026-12-17; the 60x ruling named xenon). ONE LINE */
    sg_min_approach_c: 1.0,        /* cold leg ≥ SG water + this (R2), PROPOSED */
    slow_factor: 60
  };
  NS.CONFIG = C;
})(typeof globalThis !== 'undefined' ? globalThis : this);
