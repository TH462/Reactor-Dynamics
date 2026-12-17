/* pwr_arcade_engine.js — the Simplified PWR "arcade" engine (Blueprint/pwr_arcade_engine_spec.md).
 *
 * About twenty states in place of PWR2's node ring. It shows the right TRENDS quickly so a player
 * can tinker; magnitudes are not a claim. The primary water mass is fixed (no CVCS), so pressurizer
 * level comes from thermal expansion alone. Slow processes (iodine, xenon, the long decay-heat
 * groups) run 60× (ruled 2026-12-17); everything else runs in real time.
 *
 * Plain script on globalThis.RD (no module system). Load pwr_arcade_config.js first.
 *
 *   var E = RD.pwr_arcade.createEngine({ inject: null });
 *   E.step(dt);            // any dt; sub-stepped at CONFIG-fixed 0.05 s
 *   E.state                // the published fields (updated at the end of every step call)
 *   E.command({ action: ... })   // the board's commands; anything else is refused out loud
 *
 * `inject` names a deliberately BROKEN coupling, used only by the gates' injection proofs.
 */
(function (root) {
  'use strict';
  var RD = root.RD = root.RD || {};
  var NS = RD.pwr_arcade = RD.pwr_arcade || {};
  var C = NS.CONFIG;
  if (!C) throw new Error('pwr_arcade_engine: load pwr_arcade_config.js first');

  var DT_INTERNAL = 0.05;          /* s, fixed internal step, PROPOSED (spec §6) */
  var K0 = 273.15;

  /* ---------------------------------------------------------------- water fits (DERIVED, see config) */
  function rhoW(T) {               /* primary liquid density, kg/m3 */
    if (T < 200) T = 200; else if (T > 360) T = 360;
    var x = (T - 300) / 50, c = C.rho_fit;
    return c[0] + x * (c[1] + x * (c[2] + x * (c[3] + x * c[4])));
  }
  function poly3(c, x) { return c[0] + x * (c[1] + x * (c[2] + x * c[3])); }
  function psatSec(T) {            /* secondary saturation pressure, MPa */
    if (T < 100) T = 100; else if (T > 320) T = 320;
    var x = (T - 270) / 50, c = C.lnPsat_fit;
    return Math.exp(c[0] + x * (c[1] + x * (c[2] + x * (c[3] + x * c[4]))));
  }
  function psatPri(T) {            /* primary saturation pressure, MPa, 280–373.9 degC; below 280 the secondary fit */
    if (T < 280) return psatSec(T); if (T > 373.9) T = 373.9;   /* above: the critical point */
    var x = (T - 330) / 40, c = C.lnPsat_pri_fit;
    return Math.exp(c[0] + x * (c[1] + x * (c[2] + x * (c[3] + x * c[4]))));
  }
  function tsatPri(P, T0) {        /* inverse of psatPri by Newton from a guess, 280–373.9 degC (critic H1: core boiling) */
    var c = C.lnPsat_pri_fit, lp = Math.log(P), T = T0 > 280 && T0 < 373.9 ? T0 : 340;
    for (var i = 0; i < 4; i++) {
      var x = (T - 330) / 40, f = c[0] + x * (c[1] + x * (c[2] + x * (c[3] + x * c[4]))) - lp;
      var d = (c[1] + x * (2 * c[2] + x * (3 * c[3] + x * 4 * c[4]))) / 40;
      T -= f / d; if (T < 280) T = 280; else if (T > 373.9) T = 373.9;
    }
    return T;
  }
  function tsatSec(P) {            /* inverse, by Newton — initialisation only */
    var T = 270;
    for (var i = 0; i < 40; i++) { var f = psatSec(T) - P, dp = (psatSec(T + 0.01) - psatSec(T - 0.01)) / 0.02; T -= f / dp; }
    return T;
  }
  function hfg(T) { return poly3(C.hfg_fit, (T - 270) / 50); }
  /* primary-side latent heat, 280–373.9 degC (P5 review round 3): the secondary fit above was made over 150–300 degC
   * and overstated hfg by 6.9 % at 347 degC, 12.8 % at 355 and 33.5 % at 365 against PWR2's h_fg_T. This fit:
   * ln hfg = cubic in ln(Tc − T), least squares against pwr2_water.h_fg_T every 0.25 degC; max error 0.30 % (MEASURED). */
  function hfgPri(T) { var u = Math.log(Math.max(1e-3, 373.946 - T)), c = C.hfg_pri_fit; return Math.exp(c[0] + u * (c[1] + u * (c[2] + u * c[3]))); }
  function hf(T) { return poly3(C.hf_fit, (T - 270) / 50); }

  /* ---------------------------------------------------------------- reactivity pieces */
  function scruve(u, K) { return u - K * Math.sin(2 * Math.PI * u) / (2 * Math.PI); }       /* INHERITED pwr2_kinetics.js:741 */
  function scruveSlope(u, K) { return 1 - K * Math.cos(2 * Math.PI * u); }                    /* INHERITED pwr2_kinetics.js:745 */
  var DOP_A = C.alpha_D * (C.T_fuel_ref_c - C.T_hzp_c) / Math.log((C.T_fuel_ref_c + K0) / (C.T_hzp_c + K0)); /* pwr2_kinetics.js:450-453 */
  var MOD_K = (C.mod_anchor_pcm_per_F * 9 / 5 * 1e-5) / ((rhoW(C.mod_cal_T_c + 0.5) - rhoW(C.mod_cal_T_c - 0.5)));  /* dk/k per kg/m3, pwr2_kinetics.js:612-617 */
  var RHO_REF = rhoW(C.T_mod_ref_c);
  function boronFactor(B) { var g = 1 - B / C.mod_boron_zero_ppm; return g < C.mod_g_min ? C.mod_g_min : g; }

  function has(inj, name) { return !!inj && (inj === name || (Array.isArray(inj) && inj.indexOf(name) >= 0)); }

  function createEngine(opts) {
    opts = opts || {};
    var INJ = opts.inject || null;
    var I = {
      no_moderator: has(INJ, 'no_moderator'), no_feedback: has(INJ, 'no_feedback'),
      sg_pressure_frozen: has(INJ, 'sg_pressure_frozen'), no_dump: has(INJ, 'no_dump'),
      feed_no_subcool: has(INJ, 'feed_no_subcool'), boron_cmd_accepted: has(INJ, 'boron_cmd_accepted'),
      no_swell: has(INJ, 'no_swell'),
      no_bias: has(INJ, 'no_bias'), slow_step: has(INJ, 'slow_step'), hotwell_leak: has(INJ, 'hotwell_leak'),
      no_insurge: has(INJ, 'no_insurge'), no_expansion: has(INJ, 'no_expansion'), relief_leak: has(INJ, 'relief_leak'),
      no_heaters: has(INJ, 'no_heaters'), no_spray: has(INJ, 'no_spray'), no_natcirc: has(INJ, 'no_natcirc'),
      no_coastdown: has(INJ, 'no_coastdown'),
      no_decay_heat: has(INJ, 'no_decay_heat'), xenon_uncompressed: has(INJ, 'xenon_uncompressed'),
      would_trip_latch: has(INJ, 'would_trip_latch'), would_trip_truth: has(INJ, 'would_trip_truth'),
      forecast_no_iodine: has(INJ, 'forecast_no_iodine'), rod_worth_k1: has(INJ, 'rod_worth_k1'),
      boron_worth_no_mod: has(INJ, 'boron_worth_no_mod'), xenon_rate_unscaled: has(INJ, 'xenon_rate_unscaled'),
      scram_no_sd: has(INJ, 'scram_no_sd'), reset_ignored: has(INJ, 'reset_ignored'),
      feed_mass_trim: has(INJ, 'feed_mass_trim'), no_loop_lag: has(INJ, 'no_loop_lag'), gauge_no_bias: has(INJ, 'gauge_no_bias'),
      xe_ref_never: has(INJ, 'xe_ref_never'), steps_differential: has(INJ, 'steps_differential'),
      old_steady_detector: has(INJ, 'old_steady_detector'), hot_leg_lag: has(INJ, 'hot_leg_lag'),
      tavg_lumped_gauge: has(INJ, 'tavg_lumped_gauge'), rods_instant: has(INJ, 'rods_instant'), trip_blind: has(INJ, 'trip_blind'),
      no_sg_floor: has(INJ, 'no_sg_floor'), no_psat_floor: has(INJ, 'no_psat_floor'), no_republish: has(INJ, 'no_republish'), no_cmd_validation: has(INJ, 'no_cmd_validation'),
      no_loop_voiding: has(INJ, 'no_loop_voiding'), no_uncovered_heatup: has(INJ, 'no_uncovered_heatup'),
      no_void_reactivity: has(INJ, 'no_void_reactivity'), no_vent_energy: has(INJ, 'no_vent_energy'),
      damage_unlatched: has(INJ, 'damage_unlatched'), no_oxidation: has(INJ, 'no_oxidation'), sat_one_sided: has(INJ, 'sat_one_sided'), old_selector: has(INJ, 'old_selector'), no_migration: has(INJ, 'no_migration'), qvent_pzr_water: has(INJ, 'qvent_pzr_water'), floor_unbounded: has(INJ, 'floor_unbounded'), no_core_boiling: has(INJ, 'no_core_boiling'), no_pzr_flash: has(INJ, 'no_pzr_flash'), boil_pzr_empty_only: has(INJ, 'boil_pzr_empty_only'), sg_tubes_always_wet: has(INJ, 'sg_tubes_always_wet'), sg_level_unclamped: has(INJ, 'sg_level_unclamped'), tcold_unbounded: has(INJ, 'tcold_unbounded'), relief_taper: has(INJ, 'relief_taper'), loadraw_unchecked: has(INJ, 'loadraw_unchecked'), pzr_level_unclamped: has(INJ, 'pzr_level_unclamped')
    };
    var SF = I.xenon_uncompressed ? 1 : C.slow_factor;
    var F0 = 0; for (var k0 = 0; k0 < 4; k0++) F0 += C.decay_H0[k0];
    var YI = C.gamma_I / (C.gamma_I + C.gamma_X), YX = 1 - YI;

    /* ---------------------------------------------------------- derived steady anchors */
    var Ts0 = tsatSec(C.Ps0_mpa);
    var UA = C.Q_rated_MW * 1000 / (C.Tavg0_c - Ts0);                        /* kW/K, DERIVED: 300 MW across Tavg0 − Tsat(Ps0) */
    var m_rated = C.Q_rated_MW * 1000 / (hf(Ts0) + hfg(Ts0) - C.h_feed);   /* kg/s, DERIVED: rated duty / (h_g − h_feed) */
    var M0 = C.V_loop_m3 * rhoW(C.Tavg0_c);                                /* kg primary */
    var sgLc0 = C.sg_level0_pct - C.sg_void_worth_pct;                      /* collapsed level at full power */
    var VL0 = M0 / rhoW(C.Tavg0_c);
    var VLOOP = VL0 - C.pzr_level0_pct / 100 * C.V_pzr_m3;                  /* DERIVED: puts the IC level at 61.63 % */
    var heatFrac0 = C.heater_loss_kW / C.heater_prop_kW;
    var P0 = C.p_setpoint_mpa + (C.prop_off_psi - heatFrac0 * (C.prop_off_psi - C.prop_full_on_psi)) / C.PSI;  /* DERIVED: AUTO heaters = losses */
    var CCORE = C.tau_fuel_s * C.Q_rated_MW * 1000 / C.fuel_rise_c;          /* kJ/K, DERIVED: tau × rated conductance (2,462) */
    var TCAP = (function () { var lo = 300, hi = 373.9; for (var i = 0; i < 60; i++) { var m = 0.5 * (lo + hi); if (psatPri(m) < C.safety_open_mpa) lo = m; else hi = m; } return lo; })();   /* DERIVED: Tsat at the safety lift */
    var SPRAY_DT0 = C.tsat_p0_c - (C.Tavg0_c - C.dT_full_c / 2);

    var st = {
      t: 0,
      n: 1, c: 1, Tf: C.Tavg0_c + C.fuel_rise_c, Ta: C.Tavg0_c, Ts: Ts0,
      Msg: C.M_sg0_kg, Mhw: C.M_hw0_kg, g: 1, dump: 0, fw: m_rated, void: 1,
      M: M0, W: 1, Wp: 1, Wp_off: 1, t_off: 0, P: P0, Vl: VL0, porv: false, safety: false, backup: false,
      heater_auto: true, heater_pct: 0, spray_auto: true, spray_pct: 0,
      D: C.decay_H0.slice(), i: 1, held: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      listed: [false, false, false, false, false, false, false, false, false, false], wt: [],
      dTl: C.dT_full_c, dTq: C.dT_full_c, in_steady: true, steady_s: C.steady_hold_s, xe_ref_t: 0, xe_ref_power: 100, xe_ref: -C.xenon_worth * 1e5, n_prev: 1, Ta_prev: C.Tavg0_c, gauge: null, llY: C.Ps0_mpa, llU: C.Ps0_mpa, inst: null, zc: C.rod_ctrl0, zs: C.rod_max_steps, zc_tgt: C.rod_ctrl0, zs_tgt: C.rod_max_steps,
      uc: 0, Tunc: C.Tavg0_c, damage: false, melt: false, wox: 0, ab: 0, Tpz: 0, Mst: 0,   /* P5: uncovered fraction, hot spot, latches */
      B: C.boron0_ppm, x: 1, q: 1,      /* B is a CONSTANT: no boron control (ruled 2026-12-17) */
      /* operator demands */
      load: C.MWe_rated, feed_auto: true, feed_pct: 100, rcp: true, scram: false
    };

    function rhoParts(s) {
      var u = C.rod_max_steps;
      var rods = -C.rod_worth_control * scruve(1 - s.zc / u, C.rod_curve_K) - C.rod_worth_shutdown * scruve(1 - s.zs / u, C.rod_curve_K);
      var boron = -C.boron_worth_per_ppm * s.B;
      var dop = (I.no_feedback) ? 0 : DOP_A * Math.log((s.Tf + K0) / (C.T_fuel_ref_c + K0));
      var mod = (I.no_feedback || I.no_moderator) ? 0 : MOD_K * boronFactor(s.B) * (rhoW(s.Ta) * Math.max(0, 1 - (I.no_void_reactivity ? 0 : (s.uc || 0) + (s.ab || 0))) - RHO_REF);   /* P5: bare core, and boiling voids */   /* P5: an uncovered core has no moderator */
      var xe = -C.xenon_worth * s.x;
      return { rods: rods, boron: boron, doppler: dop, moderator: mod, xenon: xe };
    }
    function rhoSum(p) { return p.rods + p.boron + p.doppler + p.moderator + p.xenon; }
    /* the bias closes the balance at the initial condition (PWR2's rho_excess plays the same role,
     * pwr2_kinetics.js:820ff), including the source term so the IC is an exact fixed point */
    var RHO_BIAS = I.no_bias ? 0 : -rhoSum(rhoParts(st)) - C.source * C.Lambda / st.n;

    /* ---------------------------------------------------------- cached per-h factors */
    var fcache = { h: -1 };
    function factors(h) {
      if (fcache.h === h) return fcache;
      fcache = { h: h, fuel: Math.exp(-h / C.tau_fuel_s), gov: Math.exp(-h / C.tau_governor_s),
        trip: Math.exp(-h / C.tau_turbine_trip_s), dump: Math.exp(-h / C.tau_dump_s), feed: Math.exp(-h / C.tau_feed_s),
        void: Math.exp(-h / C.tau_void_s), pump: Math.exp(-h / C.pump_start_tau_s),
        iod: Math.exp(-C.lambda_I * SF * h), dec: C.decay_lambda.map(function (l) { return Math.exp(-l * (1 / l > C.slow_tau_s ? C.decay_slow_factor : 1) * h); }),
        inst: {} };
      for (var key in C.inst_tau_s) fcache.inst[key] = Math.exp(-h / C.inst_tau_s[key]);
      return fcache;
    }

    /* exact one-group kinetics over h at constant rho: x' = A x + [S,0] */
    function kinetics(s, rho, h) {
      var a = (rho - C.beta) / C.Lambda, b = C.beta / C.Lambda, lam = C.lambda_c;
      var tr = a - lam, disc = Math.sqrt((a + lam) * (a + lam) + 4 * lam * b);
      var r1 = 0.5 * (tr + disc), r2 = 0.5 * (tr - disc), dr = r1 - r2;
      var e1 = Math.exp(r1 * h), e2 = Math.exp(r2 * h);
      var p1 = Math.abs(r1 * h) < 1e-9 ? h : (e1 - 1) / r1, p2 = Math.abs(r2 * h) < 1e-9 ? h : (e2 - 1) / r2;
      /* E = (e1 (A − r2 I) − e2 (A − r1 I)) / dr ; G = same with p in place of e */
      var E11 = (e1 * (a - r2) - e2 * (a - r1)) / dr, E12 = (e1 - e2) * b / dr;
      var E21 = (e1 - e2) * lam / dr, E22 = (e1 * (-lam - r2) - e2 * (-lam - r1)) / dr;
      var G11 = (p1 * (a - r2) - p2 * (a - r1)) / dr, G21 = (p1 - p2) * lam / dr;
      var n = E11 * s.n + E12 * s.c + G11 * C.source, c = E21 * s.n + E22 * s.c + G21 * C.source;
      if (n > C.n_max) { c *= C.n_max / n; n = C.n_max; }
      s.n = n > 0 ? n : 0; s.c = c > 0 ? c : 0;
    }

    function sub(h) {
      var s = st, f = factors(h);
      /* ---- operator drives ---- */
      if (s.scram) {                                   /* the trip: both banks in on their scram times */
        s.zc_tgt = 0; s.zc = Math.max(0, s.zc - C.rod_max_steps / C.scram_ctrl_s * h);
        if (!I.scram_no_sd) { s.zs_tgt = 0; s.zs = Math.max(0, s.zs - C.rod_max_steps / C.scram_sd_s * h); }
      }
      var dz = I.rods_instant ? C.rod_max_steps : C.rod_speed_ctrl * h;
      if (s.zc < s.zc_tgt) s.zc = Math.min(s.zc_tgt, s.zc + dz); else if (s.zc > s.zc_tgt) s.zc = Math.max(s.zc_tgt, s.zc - dz);
      var dzs = C.rod_max_steps / C.rod_sd_travel_s * h;
      if (s.zs < s.zs_tgt) s.zs = Math.min(s.zs_tgt, s.zs + dzs); else if (s.zs > s.zs_tgt) s.zs = Math.max(s.zs_tgt, s.zs - dzs);

      /* ---- reactivity and kinetics ---- */
      var rho = rhoSum(rhoParts(s)) + RHO_BIAS;
      kinetics(s, rho, h);
      if (I.no_decay_heat) s.q = s.n;
      else {                                           /* four decay-heat groups; the slow ones × 60 */
        var sumD = 0;
        for (var k = 0; k < 4; k++) { var Dk = C.decay_H0[k] * s.n; s.D[k] = Dk + (s.D[k] - Dk) * f.dec[k]; sumD += s.D[k]; }
        s.q = (1 - F0) * s.n + sumD;
      }
      var Qcore = C.Q_rated_MW * 1000 * s.q;           /* kW */

      /* ---- fuel ---- */
      /* ---- P5 MELTDOWN PATH: the uncovered fraction uc (last sub-step's) keeps its heat. Covered fuel hands its
       * heat to the water as before; the uncovered fuel (one lumped hot-spot temperature Tunc) heats with the
       * core's power density and loses heat to steam through a weak conductance. Heat capacity is the fuel's
       * own (tau_fuel × rated conductance). SIMPLIFICATIONS, DECLARED: no Zr–steam oxidation heat (understates
       * the late heat-up), no axial power shape, one hot spot for the whole uncovered length, steam cooling
       * returns its heat to the water at once. */
      var uc = s.uc || 0, Qunc = 0;
      if (uc > 0 && !I.no_uncovered_heatup) {
        var Gst = C.core_steam_cond_kW_K;
        Qunc = Gst * (s.Tunc - s.Ta) * uc;                                  /* steam cooling, kW, back to the water */
        /* Zr–steam oxidation, Baker-Just (INHERITED pwr2_damage.js:100-105, sourced there: Ginna UFSAR ch15,
         * 10 CFR 50 App. K): d(w²)/dt = A exp(−E/RT), w in mg/cm², 1510 cal/g; the second heat source that makes
         * an uncovered core run away. Per unit uncovered fraction, over the whole clad surface. */
        var Qox = 0;
        if (!I.no_oxidation && !s.melt) {
          var w0 = s.wox, w1 = Math.min(C.zr_w_max_mg_cm2, Math.sqrt(w0 * w0 + C.bj_A * Math.exp(-C.bj_E_R / (s.Tunc + 273.15)) * h));
          s.wox = w1; Qox = (w1 - w0) / h * C.clad_area_m2 * 1e4 * 1e-3 * C.bj_heat_J_per_g / 1000;   /* kW */
        }
        s._Qox = Qox * uc;
        s.Tunc += h * (Qcore + Qox - Gst * (s.Tunc - s.Ta)) / CCORE;        /* per unit uncovered fraction: uc cancels */
      } else {
        s.Tunc = s.Ta + (s.Tunc - s.Ta) * Math.exp(-h / C.quench_tau_s);   /* covered: quenched to the water */
      }
      if (s.Tunc > C.uo2_melt_c) s.Tunc = C.uo2_melt_c;                    /* a melted core is not modelled past the melt */
      if (!s.melt && s.Tunc >= C.uo2_melt_c - 1e-9) s.melt = true;
      if (I.damage_unlatched) s.damage = s.Tunc >= C.clad_limit_c; else if (!s.damage && s.Tunc >= C.clad_limit_c) s.damage = true;
      var QcoreW = (uc > 0 && !I.no_uncovered_heatup) ? Qcore * (1 - uc) + Qunc : Qcore;   /* heat reaching the water */
      var Tf_eq = s.Ta + C.fuel_rise_c * s.q;
      s.Tf = Tf_eq + (s.Tf - Tf_eq) * f.fuel;

      /* ---- steam generator duty ---- */
      /* DRYOUT (critic B1): the tubes uncover as the inventory nears empty — duty falls linearly to 0 below
       * sg_dry_frac of the starting mass. Loss of heat sink: the primary heats, pressure rises, protection
       * lists it. The injection removes this and the mass floor below (the NaN route of c630fedd). */
      var wet = I.no_sg_floor ? 1 : Math.max(0, Math.min(1, s.Msg / (C.sg_dry_frac * C.M_sg0_kg)));
      /* P5: the SG tubes are the highest water in the loop and drain first; a drained tube moves no heat.
       * SIMPLIFICATION, DECLARED: no reflux condensation in drained tubes (understates the heat sink late on). */
      var wetSG = (I.no_loop_voiding || I.sg_tubes_always_wet) ? 1 : 1 - Math.max(0, Math.min(1, (s._Vvoid || 0) / (C.void_sg_tubes_frac * VLOOP)));
      var Qsg = wetSG * wet * UA * (s.Ta - s.Ts) * Math.pow(s.W, C.sg_flow_exp);

      /* ---- secondary flows ---- */
      var Ps = I.sg_pressure_frozen ? C.Ps0_mpa : psatSec(s.Ts), pr = Ps / C.Ps0_mpa;
      var gT = s.scram ? 0 : Math.min(C.governor_max, (s.load / C.MWe_rated) / pr);
      s.g = gT + (s.g - gT) * (s.scram ? f.trip : f.gov);
      var dT = I.no_dump ? 0 : Math.max(0, Math.min(1, (Ps - C.dump_open_mpa) / C.dump_band_mpa));
      s.dump = dT + (s.dump - dT) * f.dump;
      var mt = s.g * m_rated * pr, md = s.dump * C.dump_capacity * m_rated * pr;
      var msv = Math.max(0, Math.min(1, (Ps - C.sgsv_lift_mpa) / (C.sgsv_accum * C.sgsv_lift_mpa))) * C.sgsv_capacity * m_rated;
      /* a cold SG has no pressure to push steam (P5: the dry-tube SG of a voided loop cooled to 100 degC and the
       * turbine kept drawing, Ts → −2.7e54 at 7,187 s): steam flow tapers to 0 between 120 and 100 degC, where the
       * saturation fit's own floor sits */
      var cold = Math.max(0, Math.min(1, (s.Ts - 100) / 20)); mt *= cold; md *= cold; msv *= cold;
      var mst = mt + md + msv;
      /* an empty SG cannot send more steam than its feed and what is left (critic B1): the shortfall comes
       * off the turbine first, then the dumps, then the safeties */
      if (!I.no_sg_floor && s.Msg + h * (s.fw - mst) < 0) {
        var cut = mst - Math.max(0, s.fw + s.Msg / h), take;
        take = Math.min(mt, cut); mt -= take; cut -= take;
        take = Math.min(md, cut); md -= take; cut -= take;
        msv = Math.max(0, msv - cut); mst = mt + md + msv;
      }
      /* AUTO: steam-flow feedforward plus a slow trim on (level program − indicated level), read from the
       * gauge (Hard Rule 1). The injection restores the old trim to the starting SG mass (critic M1). */
      var lvl = s.gauge ? s.gauge.sg_level_pct : C.sg_level0_pct;
      var trim = I.feed_mass_trim ? (C.M_sg0_kg - s.Msg) : (C.sg_level_program_pct - lvl) / C.sg_level_per_kg;
      var fwT = s.feed_auto ? mst + trim / C.feed_trim_tau_s : s.feed_pct / 100 * m_rated;
      fwT = Math.max(0, Math.min(C.feed_max * m_rated, fwT));
      s.fw = fwT + (s.fw - fwT) * f.feed;

      /* ---- energy balances ---- */
      var cpM = s.M * C.cp_primary;
      /* a SATURATED primary venting steam loses the latent heat with the mass (P5; replaces the relief taper) */
      /* only once the pressurizer is EMPTY (critic H1): before that the relief draws on the pressurizer's own steam and
       * water, not the loop's; charging it to the lumped loop cooled Ta by 4.9 degC on a pump trip and the MTC drove
       * power UP. The injection restores the old gate. */
      var Qvent = (!I.no_vent_energy && !I.relief_taper && s._satFloor && (s._mRelLiq || 0) > 0 && (I.qvent_pzr_water || s.Vl < VLOOP)) ? s._mRelLiq * Math.max(0, hfgPri(s.Ta)) : 0;
      s.Ta += h * (QcoreW - Qsg - Qvent) / cpM;
      /* BOIL-OFF (P5): a two-phase loop (pressurizer empty) cannot heat its water past saturation at the safety
       * lift — the surplus boils water off through the safeties. Below 2 % of the starting inventory the surplus is
       * dropped (DECLARED: the last water is not tracked; the bare core's own heat-up carries the story). */
      /* EXTENDED (P5 critic round 2, R1): liquid cannot be hotter than saturation at its own pressure, whatever the
       * pressurizer level. Until 154e5d98 this ran only with the pressurizer EMPTY and at Tsat of the safety lift;
       * with core boiling holding the pressurizer full, decay heat heated the lumped liquid to 1,134 degF (612 degC)
       * at 2,300 psia, nothing boiled off (MEASURED, feed 0, decay 1x). Now the surplus boils at Tsat(P) into a steam
       * inventory Mst that sits in the pressurizer's steam space: it raises pressure (compression law) until the PORV
       * or safeties vent it — steam first, carrying the latent heat it already took — so inventory falls and the
       * pressurizer empties. Subcooled water condenses it back. The injection restores the 154e5d98 condition. */
      var TB = I.boil_pzr_empty_only ? TCAP : tsatPri(s.P, s._tsat), dst = 0;
      if (!I.no_loop_voiding && !I.relief_taper && (I.boil_pzr_empty_only ? s.Vl < VLOOP : true) && s.Ta > TB) {
        var dmb = (s.Ta - TB) * cpM / Math.max(1, hfgPri(TB));
        var Mb = s.M; s.M = Math.max(0.02 * M0, s.M - dmb); s._boil = dmb / h; s.Ta = TB;
        if (!I.boil_pzr_empty_only) { dst = Mb - s.M; s.Mst = (s.Mst || 0) + dst; }
      } else {
        s._boil = 0;
        if (!I.boil_pzr_empty_only && (s.Mst || 0) > 0 && s.Ta < TB) {
          var hB = hfgPri(TB), dmc = Math.min(s.Mst, (TB - s.Ta) * cpM / Math.max(1, hB));
          s.Mst -= dmc; s.Ta += dmc * (hB + C.cp_primary * (TB - s.Ta)) / ((s.M + dmc) * C.cp_primary); s.M += dmc; dst = -dmc;
        }
      }
      s._dst = dst; s._TB = TB; s._QcoreW = QcoreW; s._Qvent = Qvent;   /* for the energy-closure gate */
      var hfT = hf(s.Ts), hfgT = hfg(s.Ts);
      var Qfeed = I.feed_no_subcool ? m_rated * (hf(Ts0) - C.h_feed) : s.fw * (hfT - C.h_feed);   /* injection: the sink frozen at its IC value */
      s.Ts += h * (Qsg - mst * hfgT - Qfeed) / ((I.no_sg_floor ? s.Msg : Math.max(s.Msg, C.sg_cap_floor_frac * C.M_sg0_kg)) * C.c_sg);
      var dM = h * (s.fw - mst);
      if (!I.no_sg_floor && s.Msg + dM < 0) dM = -s.Msg;   /* rounding past empty: the ledger stays closed */
      s.Msg += dM; if (!I.hotwell_leak) s.Mhw -= dM;
      /* SWELL: void volume ∝ steam generation / vapour density. The GENERATION term lags (tau_void_s);
       * the density term follows pressure at once — a pressure rise collapses voids immediately.
       * DEPARTURE from spec §2 item 11 ("V_void lags Q_SG/P_s"): with the whole ratio lagged, AUTO feed's
       * own 2 s lag put +120 kg into the SG in 6 s and the level rose first on a load cut (MEASURED +0.12
       * points at 1.5 s), against PWR2's measured shrink. s.void holds the lagged generation term. */
      var vT = I.no_swell ? 1 : Qsg / (C.Q_rated_MW * 1000);
      s.void = vT + (s.void - vT) * f.void;
      s._pr = I.no_swell ? 1 : pr;

      /* ---- loop flow: pump coastdown and the natural-circulation floor ---- */
      if (s.rcp) s.Wp = 1 + (s.Wp - 1) * f.pump;
      else s.Wp = I.no_coastdown ? 0 : s.Wp_off / (1 + (s.t - s.t_off) / C.coast_tau_s);
      var Wnc = I.no_natcirc ? 0 : C.natcirc_scale * Math.cbrt(s.q > 0 ? s.q : 0);
      s.W = Math.max(s.Wp, Wnc, 1e-3);

      /* ---- pressurizer: expansion level, insurge compression, heaters, spray, relief ---- */
      var errPsi = (s.P - C.p_setpoint_mpa) * C.PSI;
      var Qh;
      if (s.heater_auto) {
        var pf = Math.max(0, Math.min(1, (C.prop_off_psi - errPsi) / (C.prop_off_psi - C.prop_full_on_psi)));
        if (errPsi <= C.backup_on_psi) s.backup = true; else if (errPsi >= C.backup_off_psi) s.backup = false;
        Qh = pf * C.heater_prop_kW + (s.backup ? C.heater_backup_kW : 0);
      } else Qh = s.heater_pct / 100 * (C.heater_prop_kW + C.heater_backup_kW);
      if (I.no_heaters) Qh = C.heater_loss_kW;
      var spray = s.spray_auto ? Math.max(0, Math.min(1, (errPsi - C.spray_start_psi) / (C.spray_full_psi - C.spray_start_psi))) : s.spray_pct / 100;
      if (I.no_spray) spray = 0;
      if (!s.porv && errPsi >= C.porv_open_psi) s.porv = true; else if (s.porv && errPsi < C.porv_reseat_psi) s.porv = false;
      if (!s.safety && s.P >= C.safety_open_mpa) s.safety = true; else if (s.safety && s.P < C.safety_reseat_mpa) s.safety = false;
      var mRel = (s.porv ? C.porv_kg_s : 0) + (s.safety ? C.safety_kg_s : 0) + (I.relief_leak ? 0.5 : 0);
      /* relief draws from the pressurizer: it tapers to nothing as the pressurizer empties (critic S1). With the
       * saturation floor holding the valves open, an untripped core otherwise vents the whole loop (MEASURED:
       * mass to 0 and NaN by 500 s, rods to the top). DECLARED SIMPLIFICATION — it UNDERSTATES a real boil-off:
       * loop voiding and core uncovery are P5's (meltdown). */
      /* P5: relief keeps venting once the pressurizer is empty — the loop voids (the S1 relief taper is gone; the
       * injection restores it). Only a nearly empty loop stops it, to keep the arithmetic finite. */
      if (I.relief_taper) mRel *= Math.max(0, Math.min(1, pzrLevelRaw(s) / C.relief_taper_pct));
      var mStOut = Math.min(h * mRel, s.Mst || 0); s.Mst = (s.Mst || 0) - mStOut;   /* boiled steam vents first (R1) */
      var mLiq = (mRel - mStOut / h) * Math.max(0, Math.min(1, (s.M - 0.02 * M0) / (0.03 * M0)));
      mRel = mLiq + mStOut / h;
      s.M -= h * mLiq;                                  /* primary relief: the ONE way the mass changes (ruled 2026-12-16) */
      var VlN = s.M / rhoW(I.no_expansion ? C.Tavg0_c : s.Ta) + (I.no_core_boiling ? 0 : (s.ab || 0) * C.void_core_frac * VLOOP);   /* core boiling voids push water into the pressurizer (critic H1) */
      var ins = VlN - s.Vl; s.Vl = VlN;
      var Vst = Math.max(0.05 * C.V_pzr_m3, C.V_pzr_m3 - (s.Vl - VLOOP));
      var Tc = s.Ta - s.dTl / 2;
      var sprayDT = Math.max(0, C.tsat_p0_c + C.tsat_slope_c_per_mpa * (s.P - C.p_setpoint_mpa) - Tc) / SPRAY_DT0;
      var dVol = (I.no_insurge ? 0 : ins) - h * mLiq * (1 / C.rho_steam_pzr - 1 / rhoW(s.Ta)) + (s._dst || 0) / C.rho_steam_pzr - mStOut / C.rho_steam_pzr;
      s.P += C.K_s_mpa * dVol / Vst + h * (C.K_h_mpa_per_kJ * (Qh - C.heater_loss_kW) - C.K_sp_mpa_s * spray * sprayDT);
      if (s.P < 0.1) s.P = 0.1;
      /* A SOLID PRESSURIZER THAT CONTRACTS FLASHES (critic H1 follow-on). The compression law has no flashing: with
       * the bubble gone (Vst at its 5 % floor) a small outsurge dropped 2,308 psia to 1,140 in 30 s, rods to the top
       * (MEASURED, once the floor stopped reading the unboiled Thot). Solid, the pressurizer's water is saturated at
       * its pressure (Tpz); on outsurge it flashes to fill the volume and pressure follows Psat(Tpz) while the flash
       * cools it: ΔTpz = outsurge · ρv · hfg / (M_liquid · cp). Cleared once a bubble holds pressure above Psat(Tpz)
       * again. DECLARED: only a solid pressurizer tracks Tpz — the normal bubble keeps the compression law. */
      if (!I.no_pzr_flash) {
        if (s.Vl - VLOOP >= C.V_pzr_m3) s.Tpz = Math.max(s.Tpz || 0, tsatPri(Math.max(s.P, 6.5), s._tsat));
        if (s.Tpz > 0) {
          var Pfl = psatPri(s.Tpz);
          if (s.P < Pfl) {
            var Mlq = Math.max(1, s.Vl - VLOOP) * rhoW(s.Tpz);
            s.Tpz = Math.max(280, s.Tpz - Math.max(0, -ins) * C.rho_steam_pzr * hfgPri(s.Tpz) / (Mlq * C.cp_primary));
            s.P = psatPri(s.Tpz);
          } else if (s.Vl - VLOOP < C.V_pzr_m3) s.Tpz = 0;
        }
      }
      s._Qh = Qh; s._spray = spray; s._mRel = mRel; s._mRelLiq = mLiq; s._mStOut = mStOut / h;

      /* ---- loop ΔT: lags by half a loop transit, longer at low flow (critic L2) ---- */
      var dTq = C.dT_full_c * s.q / s.W;
      s.dTl = I.no_loop_lag ? dTq : dTq + (s.dTl - dTq) * Math.exp(-h * Math.max(s.W, 0.2) / C.loop_dt_tau_s);
      s.dTq = dTq;   /* Thot reads the core's ΔT at once; only the cold leg waits for the loop (critic round 2 L-b) */
      /* CORE BOILING (critic H1): an outlet hotter than saturation boils — the outlet sits at Tsat(P) and the excess
       * enthalpy is steam. Exit quality x = cp (Thot − Tsat)/hfg; exit void from x at the pressurizer's steam density
       * (no slip); the core averages half of it (linear quality along the boiling length, PROPOSED). The voids take
       * moderator (power falls) and push water into the pressurizer. Below saturation nothing changes. */
      s._tsat = tsatPri(s.P, s._tsat);
      var ThRaw = s.Ta + dTq / 2;
      var abT = 0;
      if (!I.no_core_boiling && ThRaw > s._tsat) {
        var rl = rhoW(s._tsat), xq = Math.min(1, C.cp_primary * (ThRaw - s._tsat) / Math.max(1, hfgPri(s._tsat)));
        abT = 0.5 * xq * rl / (xq * rl + (1 - xq) * C.rho_steam_pzr);
      }
      s.ab = abT + ((s.ab || 0) - abT) * f.void;   /* voids form and collapse on the void time constant; undelayed, they chattered
                                                      against the pressure they raise (measured: ±800 pcm per 0.05 s sub-step) */
      /* SATURATION FLOOR (critic S1): pressure cannot fall below saturation at the hot leg — the hottest water
       * flashes and its steam holds the pressure there. Binds once the pressurizer is solid and the loop
       * shrinks, or the hot leg passes the pressurizer's saturation. The flashing volume is not tracked
       * (P5's solid-plant work); the injection removes the floor. */
      /* THE FLOOR IS BOUNDED BY THE SAFETIES (critic H1): at low flow Thot = Ta + dT/2 passed the critical point (717 degF)
       * and the floor pinned 22 MPa over a pressurizer still holding water. Past saturation at the safety lift the
       * outlet water BOILS and the safeties pass that steam, holding pressure at lift + 3 % accumulation. Chosen over
       * capping Thot at Tsat(P): that would make the floor vacuous and hide the boiling the safeties are relieving.
       * The injection removes the bound. */
      /* water in the pressurizer: the boiling outlet is AT saturation, so the floor is the BULK water's saturation —
       * Psat(Tavg) (R1, P5 critic round 2). Reading the capped outlet made the floor follow pressure down: a PORV
       * venting from a 6 % steam space crashed 15.83 MPa to 8.07 in 0.2 s with Tavg 347 degC (MEASURED, feed 0). */
      var Psf = psatPri(s.Vl < VLOOP ? s.Ta + s.dTq / 2 : (I.boil_pzr_empty_only ? thotOf(s, s.dTq) : s.Ta));   /* the injection restores ALL of 154e5d98's sink */
      if (!I.floor_unbounded) Psf = Math.min(Psf, C.safety_open_mpa * (1 + C.safety_accum));
      s._satFloor = !I.no_psat_floor && s.P < Psf;
      /* P5: with the pressurizer EMPTY the steam in the loop sits on the hot-side water, so pressure is saturation
       * at Thot both ways — a cooler loop condenses its steam and the pressure falls with it (the S1 plateau held
       * 2,548 psia over a cooling loop). no_psat_floor / no_loop_voiding / relief_taper keep it one-sided. */
      if (!I.no_psat_floor && !I.no_loop_voiding && !I.relief_taper && !I.sat_one_sided && s.Vl < VLOOP) s._satFloor = true;
      /* ---- loop voiding and core uncovery (P5): once the pressurizer is empty the missing volume is steam in the
       * loop. It collects ABOVE the core first (SG tubes, upper plenum, heads, hot legs), then uncovers the core.
       * SIMPLIFICATION, DECLARED: phases separate whether the pumps run or not — a real plant with pumps running
       * carries a two-phase mixture through the core until they trip or cavitate. */
      var Vvoid = I.no_loop_voiding ? 0 : Math.max(0, VLOOP - s.Vl);
      s.uc = Math.max(0, Math.min(1, (Vvoid - C.void_above_core_frac * VLOOP) / (C.void_core_frac * VLOOP)));
      s._Vvoid = Vvoid;
      if (s._satFloor) s.P = Psf;

      /* ---- steady-state detector: the xenon reference tracks xenon while the plant is steady ---- */
      var dn = Math.abs(s.n - s.n_prev) / h, dTa = Math.abs(s.Ta - s.Ta_prev) / h; s.n_prev = s.n; s.Ta_prev = s.Ta;
      /* at power only (P-7, 8 %): a tripped core is quiet, not steady — re-latching there zeroes the
       * very change a restart needs (MEASURED: 0 pcm at 300 s after a trip without this gate) */
      if (I.old_steady_detector) s.steady_s = (s.n >= C.trip.p7_frac && dn < C.steady_power_rate && dTa < C.steady_tavg_rate_c) ? s.steady_s + h : 0;

      /* ---- iodine and xenon, normalised to full-power equilibrium, rates × 60 ---- */
      s.i = s.n + (s.i - s.n) * f.iod;
      var xA = (C.lambda_X + C.sigma_phi) * SF, xB = (C.lambda_X + C.sigma_phi * s.n) * SF;
      s.x = (s.x + h * xA * (YI * s.i + YX * s.n)) / (1 + h * xB);
      if (I.old_steady_detector) { if (s.steady_s >= C.steady_hold_s && !I.xe_ref_never) latchXe(s); }
      else {
        var xeRate = Math.abs(C.xenon_worth * 1e5 * (xA * (YI * s.i + YX * s.n) - xB * s.x));
        var xeSteady = s.n >= C.trip.p7_frac && xeRate < C.steady_xe_rate_pcm_s && Math.abs(s.i - s.n) <= C.steady_iodine_frac * s.n;
        s.steady_s = xeSteady ? s.steady_s + h : 0;
        if (!xeSteady) s.in_steady = false;
        else if (!s.in_steady && s.steady_s >= C.steady_hold_s) {      /* latch ONCE, on entering */
          s.in_steady = true; if (!I.xe_ref_never) latchXe(s);
        }
      }

      /* ---- instruments (lag only; P4 adds noise) and would_trip on them (Hard Rule 1) ---- */
      instruments(s, f, h);
      evalTrips(s, h);

      /* bookkeeping for publish */
      s._Qcore = Qcore; s._Qsg = Qsg; s._mt = mt; s._md = md; s._msv = msv; s._Ps = Ps; s._rho = rho;
      if (I.slow_step) { var w = 0; for (var k = 0; k < 4000; k++) w += Math.exp(-k * 1e-3 * s.n); s._w = w; }
      s.t += h;
    }

    function sgLevel(s) { var v = sgLc0 + C.sg_level_per_kg * (s.Msg - C.M_sg0_kg) + C.sg_void_worth_pct * s.void / (s._pr || 1); return I.sg_level_unclamped ? v : Math.max(0, Math.min(100, v)); }   /* the narrow-range span: a dry SG read −60 %, an overfed one 11,459 % (MEASURED) */
    /* the level span ends at the top of the vessel (critic B2): a water-solid pressurizer reads 100 %, and
     * pzr_solid says so. Past it the steam-space floor (Vst ≥ 5 %) still stands in for liquid compression
     * — the full solid-plant treatment is P5's. */
    function pzrLevelRaw(s) { return 100 * (s.Vl - VLOOP) / C.V_pzr_m3; }
    function pzrLevel(s) { var L = pzrLevelRaw(s); return I.pzr_level_unclamped ? L : L > 100 ? 100 : L < 0 ? 0 : L; }
    /* R2 (P5 critic round 2): once the outlet boils, the single-phase rise is Tsat − Tcold (Thot sits at Tsat, Tavg is
     * the mean), so Tcold ≥ 2·Tavg − Tsat; and the cold leg cannot be colder than the SG water it leaves plus an
     * approach. Before: 32.7·q/W at low flow put Tcold at 444 degF under an SG at 479 degF (MEASURED, pump trip). */
    function tcoldOf(s, dTl) {
      var t = s.Ta - dTl / 2;
      if (I.tcold_unbounded) return t;
      if (s._tsat && s.Ta + (s.dTq || 0) / 2 > s._tsat) t = Math.max(t, 2 * s.Ta - s._tsat);
      return Math.max(t, Math.min(s.Ta, s.Ts + C.sg_min_approach_c));
    }
    function thotOf(s, dTh) { var t = s.Ta + dTh / 2; return (!I.no_core_boiling && s._tsat && t > s._tsat) ? (I.boil_pzr_empty_only ? s._tsat : Math.max(s.Ta, s._tsat)) : t; }   /* never below Tavg (Tsat lags P by a sub-step) */   /* a boiling outlet reads saturation */
    function truthReadings(s, o) {     /* fills `o` in place: no allocation per sub-step */
      var dTl = s.dTl, dTh = I.hot_leg_lag ? s.dTl : s.dTq;
      o = o || {};
      o.power_pct = 100 * s.n; o.pressure_mpa = s.P; o.pzr_level_pct = pzrLevel(s); o.sg_level_pct = sgLevel(s);
      o.core_level_pct = 100 * (1 - (s.uc || 0));   /* P5: a reactor-vessel level reading (RVLIS-like), so the board shows uncovery from an instrument */
      o.flow_pct = 100 * s.W; o.thot_c = thotOf(s, dTh); o.tcold_c = tcoldOf(s, dTl);
      /* the Tavg INSTRUMENT is the mean of its two leg RTDs (critic round 3 N1); the lumped Ta is physics only */
      o.tavg_c = I.tavg_lumped_gauge ? s.Ta : 0.5 * (o.thot_c + o.tcold_c);
      o.steam_pressure_mpa = s._Ps !== undefined ? s._Ps : C.Ps0_mpa;
      return o;
    }
    var INST_TAU = { power_pct: 'power', pressure_mpa: 'pressure', pzr_level_pct: 'pzr_level', sg_level_pct: 'sg_level',
      flow_pct: 'flow', thot_c: 'temp', tcold_c: 'temp', tavg_c: 'temp', steam_pressure_mpa: 'steam_pressure' };
    var instBias = {}, NO_BIAS = {}, TRUTH = truthReadings(st, {}), RD_ = truthReadings(st, {});
    function lag(x, y, a) { return y + (x - y) * a; }
    function instruments(s, f) {               /* explicit fields: this runs every sub-step */
      var tr = truthReadings(s, TRUTH), a = f.inst;
      if (!s.inst) s.inst = truthReadings(s, {});
      var si = s.inst;
      si.power_pct = lag(si.power_pct, tr.power_pct, a.power); si.pressure_mpa = lag(si.pressure_mpa, tr.pressure_mpa, a.pressure);
      si.pzr_level_pct = lag(si.pzr_level_pct, tr.pzr_level_pct, a.pzr_level); si.sg_level_pct = lag(si.sg_level_pct, tr.sg_level_pct, a.sg_level);
      si.core_level_pct = lag(si.core_level_pct !== undefined ? si.core_level_pct : tr.core_level_pct, tr.core_level_pct, a.pzr_level);
      si.flow_pct = lag(si.flow_pct, tr.flow_pct, a.flow); si.thot_c = lag(si.thot_c, tr.thot_c, a.temp);
      si.tcold_c = lag(si.tcold_c, tr.tcold_c, a.temp); si.tavg_c = lag(si.tavg_c, tr.tavg_c, a.temp);
      si.steam_pressure_mpa = lag(si.steam_pressure_mpa, tr.steam_pressure_mpa, a.steam_pressure);
      /* THE GAUGE = the lagged instrument plus any instrument error: the board, the AUTO feed and protection
       * all read this one value (Hard Rule 1; critic L3). The would_trip_truth injection reads truth instead. */
      var g = s.gauge || (s.gauge = {}), b = I.gauge_no_bias ? NO_BIAS : instBias;
      g.power_pct = si.power_pct + (b.power_pct || 0); g.pressure_mpa = si.pressure_mpa + (b.pressure_mpa || 0);
      g.pzr_level_pct = si.pzr_level_pct + (b.pzr_level_pct || 0); g.sg_level_pct = I.sg_level_unclamped ? si.sg_level_pct + (b.sg_level_pct || 0) : Math.max(0, Math.min(100, si.sg_level_pct + (b.sg_level_pct || 0)));
      g.core_level_pct = si.core_level_pct + (b.core_level_pct || 0);
      g.flow_pct = si.flow_pct + (b.flow_pct || 0); g.thot_c = si.thot_c + (b.thot_c || 0); g.tcold_c = si.tcold_c + (b.tcold_c || 0);
      g.tavg_c = si.tavg_c + (b.tavg_c || 0); g.steam_pressure_mpa = si.steam_pressure_mpa + (b.steam_pressure_mpa || 0);
      var src = I.would_trip_truth ? tr : g;
      RD_.power_pct = src.power_pct; RD_.pressure_mpa = src.pressure_mpa; RD_.pzr_level_pct = src.pzr_level_pct;
      RD_.sg_level_pct = src.sg_level_pct; RD_.flow_pct = src.flow_pct; RD_.thot_c = src.thot_c; RD_.tcold_c = src.tcold_c;
      RD_.tavg_c = src.tavg_c; RD_.steam_pressure_mpa = src.steam_pressure_mpa;
    }
    var T = C.trip, TRIP_ORDER = ['hi_pzr_press', 'lo_pzr_press', 'hi_flux_hi', 'lo_flow', 'hi_pzr_level', 'sg_lolo_level',
      'ot_delta_t', 'op_delta_t', 'si_lo_pzr_press', 'si_lo_steam_press'];
    var ON = TRIP_ORDER.map(function () { return false; }), LISTED = st.listed, HELD = st.held,   /* in st: P4's save carries the timers */ DELAYS = TRIP_ORDER.map(function (id) { return T.delay[id]; });
    function evalTrips(s, h) {
      var r = RD_, P = r.pressure_mpa, pw = r.power_pct / 100, atPower = pw >= T.p7_frac;
      var Ta = r.tavg_c, dTf = (r.thot_c - r.tcold_c) / C.dT_full_c, u = r.steam_pressure_mpa;
      s.llY += (h / T.lag_s) * (u - s.llY) + (T.lead_s / T.lag_s) * (u - s.llU); s.llU = u;   /* lead/lag, pwr2_protection.js:636-644 */
      ON[0] = P >= T.hi_pzr_press_mpa;
      ON[1] = atPower && P <= T.lo_pzr_press_mpa;
      ON[2] = pw >= T.hi_flux_frac;
      ON[3] = atPower && r.flow_pct / 100 <= T.lo_flow_frac;
      ON[4] = atPower && r.pzr_level_pct / 100 >= T.hi_pzr_level_frac;
      ON[5] = r.sg_level_pct / 100 <= T.sg_lolo_frac;
      ON[6] = dTf >= T.ot_k1 + T.ot_k2_per_psi * (P * C.PSI - T.ot_p_ref_psia) - T.ot_k3_per_f * ((Ta * 9 / 5 + 32) - T.ot_t_ref_f);
      ON[7] = dTf >= T.op_k4;
      ON[8] = P <= T.si_lo_pzr_press_mpa;
      ON[9] = s.llY <= T.si_lo_steam_press_mpa;
      var changed = false;
      if (I.trip_blind) for (var jb = 0; jb < ON.length; jb++) ON[jb] = false;
      for (var j = 0; j < TRIP_ORDER.length; j++) {
        var id = TRIP_ORDER[j];
        HELD[j] = ON[j] ? HELD[j] + h : 0;
        var listed = HELD[j] >= DELAYS[j] - 1e-9 || (I.would_trip_latch && LISTED[j]);
        if (listed !== LISTED[j]) { LISTED[j] = listed; changed = true; }
      }
      if (changed) {                                 /* clears the moment none stands (ruled 2026-12-17) */
        var list = []; for (var m = 0; m < TRIP_ORDER.length; m++) if (LISTED[m]) list.push(TRIP_ORDER[m]);
        s.wt = list;
      }
    }

    /* ---- the xenon effect signals (ruled 2026-12-17: show xenon by its effect) ---- */
    function rodWorthPcmPerStep(s) {
      var u = 1 - s.zc / C.rod_max_steps, K = I.rod_worth_k1 ? 1 : C.rod_curve_K;
      return 1e5 * C.rod_worth_control / C.rod_max_steps * scruveSlope(u, K);
    }
    function boronWorthPcmPerPpm(s) {        /* −∂rho/∂B: the direct term plus the moderator's boron factor */
      var g = 1 - s.B / C.mod_boron_zero_ppm, modPart = (g > C.mod_g_min && !I.boron_worth_no_mod && !I.no_feedback && !I.no_moderator)
        ? MOD_K * (rhoW(s.Ta) - RHO_REF) / C.mod_boron_zero_ppm : 0;
      return 1e5 * (C.boron_worth_per_ppm + modPart);
    }
    function latchXe(s) { s.xe_ref = -C.xenon_worth * 1e5 * s.x; s.xe_ref_t = s.t; s.xe_ref_power = 100 * s.n; }
    function rodsAt(z) { return -C.rod_worth_control * scruve(1 - z / C.rod_max_steps, C.rod_curve_K) * 1e5; }   /* pcm */
    function xenonSteps(s, dpcm, ratePcmS) {
      var z = s.zc, need = -dpcm, steps, clamped = false;          /* need > 0: rods must come OUT by `need` pcm */
      if (I.steps_differential) steps = (C.xenon_worth * 1e5 * s.x) / rodWorthPcmPerStep(s);   /* the old total ÷ differential */
      else if (need === 0) steps = 0;
      else {
        var lo = z, hi = need > 0 ? C.rod_max_steps : 0, avail = rodsAt(hi) - rodsAt(z);
        if (Math.abs(avail) <= Math.abs(need)) { steps = hi - z; clamped = true; }
        else {
          for (var k = 0; k < 50; k++) { var mid = 0.5 * (lo + hi); if ((rodsAt(mid) - rodsAt(z) - need) * (need > 0 ? 1 : -1) < 0) lo = mid; else hi = mid; }
          steps = 0.5 * (lo + hi) - z;
        }
      }
      /* published with the SIGN OF THE PCM CHANGE: −N = xenon now holds back N more steps */
      var zEq = Math.max(0, Math.min(C.rod_max_steps, z + steps)), wEq = 1e5 * C.rod_worth_control / C.rod_max_steps * scruveSlope(1 - zEq / C.rod_max_steps, C.rod_curve_K);
      return { steps: -steps, clamped: clamped, perMin: wEq > 0 ? 60 * ratePcmS / wEq : 0 };
    }
    function xenonForecast(s) {               /* closed form at the current power, held */
      var a = C.lambda_I * SF, A = (C.lambda_X + C.sigma_phi) * SF, b = (C.lambda_X + C.sigma_phi * s.n) * SF;
      var xc = A * s.n / b, KI = I.forecast_no_iodine ? 0 : A * YI * (s.i - s.n), near = Math.abs(b - a) < 1e-9 * a;
      var Kc = near ? 0 : KI / (b - a), out = [], dtp = C.xenon_forecast_s / (C.xenon_forecast_pts - 1), pk = 0, pkt = 0;
      for (var j = 0; j < C.xenon_forecast_pts; j++) {
        var t = j * dtp, x = near ? xc + (s.x - xc) * Math.exp(-b * t) + KI * t * Math.exp(-a * t)
                                  : xc + Kc * Math.exp(-a * t) + (s.x - xc - Kc) * Math.exp(-b * t);
        var pcm = -C.xenon_worth * 1e5 * x; out.push(pcm);
        if (pcm < pk) { pk = pcm; pkt = t; }
      }
      return { pcm: out, dt_s: dtp, peak_pcm: pk, peak_s: pkt };
    }

    var pub = {};
    /* LOADABLE STATE (critic P4 on P4): only the keys a fresh plant has, plus the per-step scratch fields below,
     * each the type its fresh value has (numbers finite); anything else in a save is ignored, __proto__ and
     * constructor included. A bad field REFUSES the whole save before `st` is touched. The injection restores
     * the old copy-everything load. */
    var ST_REF = JSON.parse(JSON.stringify(st));
    var ST_EXTRA = { _md: 'number', _mRel: 'number', _msv: 'number', _mt: 'number', _pr: 'number', _Ps: 'number', _Qcore: 'number',
      _Qh: 'number', _Qsg: 'number', _rho: 'number', _boil: 'number', _Vvoid: 'number', _Qox: 'number', _tsat: 'number', _TB: 'number', _QcoreW: 'number', _Qvent: 'number', _dst: 'number', _mRelLiq: 'number', _mStOut: 'number', _spray: 'number', _w: 'number', _satFloor: 'boolean' };
    var P5_DEFAULTS = { uc: 0, Tunc: 0, damage: false, melt: false, wox: 0, ab: 0, Tpz: 0, Mst: 0 };
    function scalarOk(v, t) { return t === 'number' ? (typeof v === 'number' && isFinite(v)) : typeof v === t; }
    function loadable(o) {
      var src = o && o.st, out = {}, k, v, r, i;
      if (I.loadraw_unchecked) return JSON.parse(JSON.stringify(src));
      if (!src || typeof src !== 'object') throw new Error('pwr_arcade: save has no plant state');
      function no(key, why) { return new Error('pwr_arcade: save field "' + key + '" ' + why + ' — save REFUSED'); }
      for (k in ST_REF) {
        if (!Object.prototype.hasOwnProperty.call(src, k)) {
          /* MIGRATION: a save from before P5 has no meltdown fields — a covered, undamaged core at the water's
           * temperature, the state that save's plant was in by construction */
          if (!I.no_migration && Object.prototype.hasOwnProperty.call(P5_DEFAULTS, k)) { out[k] = k === 'Tunc' ? +src.Ta : P5_DEFAULTS[k]; continue; }
          throw no(k, 'is missing');
        }
        v = src[k]; r = ST_REF[k];
        if (Array.isArray(r)) {
          if (!Array.isArray(v) || (r.length && v.length !== r.length)) throw no(k, 'is not a list of ' + r.length);
          for (i = 0; i < v.length; i++) if (!scalarOk(v[i], r.length ? typeof r[i] : 'string')) throw no(k + '[' + i + ']', 'has the wrong type');
          out[k] = v.slice();
        } else if (r === null) {
          if (v === null) { out[k] = null; continue; }
          if (typeof v !== 'object' || Array.isArray(v)) throw no(k, 'is not an object');
          var c2 = {};
          for (var j in v) {
            if (!Object.prototype.hasOwnProperty.call(v, j) || j === '__proto__' || j === 'constructor') continue;
            if (!scalarOk(v[j], 'number') && typeof v[j] !== 'boolean') throw no(k + '.' + j, 'is not a finite number');
            c2[j] = v[j];
          }
          out[k] = c2;
        } else {
          if (!scalarOk(v, typeof r)) throw no(k, 'is not a ' + (typeof r === 'number' ? 'finite number' : typeof r));
          out[k] = v;
        }
      }
      for (k in ST_EXTRA) if (Object.prototype.hasOwnProperty.call(src, k)) {
        if (!scalarOk(src[k], ST_EXTRA[k])) throw no(k, 'is not a ' + ST_EXTRA[k]);
        out[k] = src[k];
      }
      return out;
    }
    function publish() {
      var s = st, dTl = s.dTl, dTh = I.hot_leg_lag ? s.dTl : s.dTq;
      pub.t = s.t;
      pub.power_pct = 100 * s.n;
      pub.core_heat_pct = 100 * s.q;
      pub.tavg_c = s.Ta; pub.thot_c = thotOf(s, dTh); pub.tcold_c = tcoldOf(s, dTl);
      pub.fuel_temp_c = s.Tf;
      pub.pressure_mpa = s.P;
      pub.pzr_level_pct = pzrLevel(s); pub.pzr_solid = pzrLevelRaw(s) >= 100; pub.pzr_sat_floor = !!s._satFloor;
      pub.pzr_heater_kw = s._Qh !== undefined ? s._Qh : C.heater_loss_kW; pub.spray_pct = 100 * (s._spray || 0);
      pub.porv_open = s.porv; pub.pzr_safety_open = s.safety; pub.relief_kg_s = s._mRel || 0;
      pub.rcp_running = s.rcp;
      pub.rcs_mass_kg = s.M;
      pub.flow_pct = 100 * s.W;
      pub.steam_pressure_mpa = s._Ps !== undefined ? s._Ps : C.Ps0_mpa;
      pub.t_sg_c = s.Ts;
      pub.sg_mass_kg = s.Msg; pub.hotwell_mass_kg = s.Mhw;
      pub.sg_level_pct = sgLevel(s);
      pub.steam_flow_pct = 100 * ((s._mt || m_rated) + (s._md || 0) + (s._msv || 0)) / m_rated;
      pub.feed_flow_pct = 100 * s.fw / m_rated;
      pub.dump_pct = 100 * s.dump;
      pub.governor_pct = 100 * s.g;
      pub.mwe = C.MWe_rated * (s._mt !== undefined ? s._mt : m_rated) / m_rated;
      pub.boron_ppm = s.B; pub.rod_steps = s.zc; pub.shutdown_rod_steps = s.zs;
      pub.xenon_pct_eq = 100 * s.x; pub.xenon_pcm = -C.xenon_worth * s.x * 1e5;
      var p = rhoParts(s);
      pub.reactivity_terms_pcm = { rods: p.rods * 1e5, boron: p.boron * 1e5, doppler: p.doppler * 1e5, moderator: p.moderator * 1e5,
        xenon: p.xenon * 1e5, bias: RHO_BIAS * 1e5, total: (rhoSum(p) + RHO_BIAS) * 1e5 };
      pub.scrammed = s.scram;
      pub.feed_auto = s.feed_auto; pub.load_target_mwe = s.load;
      pub.inst = s.gauge || truthReadings(s);
      pub.would_trip = s.wt.slice();
      var xr = (C.lambda_X + C.sigma_phi) * SF * (YI * s.i + YX * s.n) - (C.lambda_X + C.sigma_phi * s.n) * SF * s.x;
      if (I.xenon_rate_unscaled) xr /= SF;
      var rw = rodWorthPcmPerStep(s), fc = xenonForecast(s);
      var se = xenonSteps(s, pub.xenon_pcm - s.xe_ref, -C.xenon_worth * 1e5 * xr);
      pub.xenon_effect = { pcm: pub.xenon_pcm, rate_pcm_s: -C.xenon_worth * 1e5 * xr,
        rod_worth_pcm_per_step: rw,
        /* the CHANGE since the last steady state (critic M2), never the total: xenon_change_pcm is signed
         * (negative = more poison); rod_steps_equiv carries the same sign and is the travel, on the INTEGRAL
         * rod curve from the current position, that cancels it — clamped to the steps that exist that way. */
        xenon_ref_pcm: s.xe_ref, xenon_ref_t: s.xe_ref_t, xenon_ref_power_pct: s.xe_ref_power, xenon_change_pcm: pub.xenon_pcm - s.xe_ref,
        rod_steps_equiv: se.steps, rod_steps_clamped: se.clamped, rod_steps_per_min: se.perMin,
        forecast_pcm: fc.pcm, forecast_dt_s: fc.dt_s, forecast_peak_pcm: fc.peak_pcm, forecast_peak_s: fc.peak_s };
      pub.iodine_pct_eq = 100 * s.i;
      pub.decay_heat_pct = 100 * (s.q - (1 - F0) * s.n);
      pub.rcs_inventory_pct = 100 * s.M / M0;
      pub.loop_void_pct = 100 * (s._Vvoid || 0) / VLOOP;
      pub.core_level_pct = 100 * (1 - (s.uc || 0));      /* collapsed level over the core: 100 covered, 0 bare */
      pub.core_hotspot_c = (s.uc || 0) > 0 ? s.Tunc : Math.max(s.Tunc, thotOf(s, s.dTq));   /* covered: the hot leg as the board reads it (a boiling outlet is at Tsat) */
      pub.core_damage = !!s.damage; pub.core_melt = !!s.melt;
      pub.clad_oxidation_frac = s.wox / C.zr_w_max_mg_cm2; pub.oxidation_heat_mw = (s._Qox || 0) / 1000;
      pub.core_state = s.melt ? 'melted' : s.damage ? 'damaged' : (s.uc || 0) > 0 ? 'uncovered' : 'covered';
    }

    function step(dt) {
      if (!(dt > 0)) return;
      var nsub = Math.max(1, Math.round(dt / DT_INTERNAL)), h = dt / nsub;
      for (var i = 0; i < nsub; i++) sub(h);
      publish();
    }

    /* every command republishes (P4): a demand written by a command shows in the state at once, so a
     * checkpoint taken between a command and the next step equals the same state rebuilt by loadRaw */
    function command(c) { var r = commandInner(c); if (!I.no_republish) publish(); return r; }
    function commandInner(c) {
      var s = st;
      if (s.scram && c && (c.action === 'rod_nudge' || c.action === 'set_rod_target' || c.action === 'rod_start'))
        return { ok: false, refused: true, reason: 'reactor tripped: reset before moving rods' };
      switch (c && c.action) {
        /* NUMERIC ARGUMENTS (critic P1 on P4): a missing or non-finite number is REFUSED out loud — the old unary +
         * took 'abc' as NaN, answered ok and killed the session. Key forms follow PWR2's shell so the board can
         * reuse its commands: `value` aliases mwe / pct / steps; for heater and spray `value` is a FRACTION, as in
         * pwr2_shell.js set_heater/set_spray. The injection restores the old unchecked reads. */
        case 'set_load_target': { var v1 = arg(c, ['mwe', 'value']); if (v1.bad) return v1.bad; s.load = Math.max(0, Math.min(C.MWe_rated, v1.v)); return { ok: true }; }
        case 'set_feed_coupled': s.feed_auto = !!(c.coupled !== undefined ? c.coupled : c.value); if (!s.feed_auto) s.feed_pct = 100 * s.fw / m_rated; return { ok: true };
        case 'set_feedwater_flow': { var v2 = arg(c, ['pct', 'value']); if (v2.bad) return v2.bad; s.feed_auto = false; s.feed_pct = Math.max(0, Math.min(100 * C.feed_max, v2.v)); return { ok: true }; }
        case 'rod_nudge': {
          var v3 = c.steps === undefined && c.value === undefined && typeof c.direction === 'number' && isFinite(c.direction) && c.direction !== 0
            ? { v: c.direction > 0 ? 1 : -1 } : arg(c, ['steps', 'value']);
          if (v3.bad) return v3.bad;
          var sd = c.group_id === 'shutdown' || c.group_id === 'shutdown_rods';
          if (sd) s.zs_tgt = clampZ(s.zs + v3.v); else s.zc_tgt = clampZ(s.zc + v3.v);
          return { ok: true };
        }
        case 'set_rod_target': {
          var v4 = arg(c, ['steps', 'value']); if (v4.bad) return v4.bad;
          if (c.group_id === 'shutdown' || c.group_id === 'shutdown_rods') s.zs_tgt = clampZ(v4.v); else s.zc_tgt = clampZ(v4.v);
          return { ok: true };
        }
        case 'rod_start': {
          var v5 = arg(c, ['direction']); if (v5.bad) return v5.bad;
          var tgt = v5.v > 0 ? C.rod_max_steps : 0;
          if (c.group_id === 'shutdown' || c.group_id === 'shutdown_rods') s.zs_tgt = tgt; else s.zc_tgt = tgt;
          return { ok: true };
        }
        case 'rod_stop': s.zc_tgt = s.zc; s.zs_tgt = s.zs; return { ok: true };
        case 'set_heater': {
          if (selectsAuto(c)) { s.heater_auto = true; return { ok: true }; }
          var v6 = pctArg(c, false); if (v6.bad) return v6.bad;
          s.heater_auto = false; s.heater_pct = Math.max(0, Math.min(100, v6.v)); return { ok: true };
        }
        case 'set_spray': {
          if (selectsAuto(c, true)) { s.spray_auto = true; return { ok: true }; }
          var v7 = pctArg(c, true); if (v7.bad) return v7.bad;
          s.spray_auto = false; s.spray_pct = Math.max(0, Math.min(100, v7.v)); return { ok: true };
        }
        case 'set_rcp':
          if (!c.running && s.rcp) { s.rcp = false; s.Wp_off = s.Wp; s.t_off = s.t; }
          else if (c.running) s.rcp = true;
          return { ok: true };
        case 'scram':
          if (!s.scram) { s.scram = true; s.load = 0; }    /* reactor trip trips the turbine; the load demand drops with it */
          return { ok: true };
        case 'xenon_ref': if (!I.xe_ref_never) latchXe(s); return { ok: true };
        case 'reset_rps':
          if (!I.reset_ignored) { s.scram = false; s.zc_tgt = s.zc; s.zs_tgt = s.zs; }
          return { ok: true };
        case 'set_auto_setpoint':
          /* the injection re-opens the old boron command, for the gate's proof only */
          if (I.boron_cmd_accepted && c.channel_id === 'boron_conc') { s.B = Math.max(0, +c.value); return { ok: true }; }
          return { ok: false, refused: true, reason: 'pwr_arcade has no boron control (ruled 2026-12-17): boron is fixed at ' + C.boron0_ppm + ' ppm' };
        default: return refuse(c);
      }
    }
    function arg(c, keys) {
      for (var i = 0; i < keys.length; i++) if (c[keys[i]] !== undefined) {
        var v = c[keys[i]];
        if (I.no_cmd_validation) return { v: +v };
        if (typeof v === 'number' && isFinite(v)) return { v: v };
        return { bad: badArg(c, keys, v) };
      }
      return I.no_cmd_validation ? { v: NaN } : { bad: badArg(c, keys, undefined) };
    }
    /* PWR2's selector rule (pwr2_shell.js set_heater/set_spray): a percent always goes MANUAL at that percent, even
     * with auto:true; with no percent (and no `open` on spray), auto:true, or a missing or null value, selects AUTO */
    function selectsAuto(c, open) {
      if (I.old_selector) return !!c.auto;
      if (c.power_pct !== undefined || c.pct !== undefined || (open && c.open !== undefined)) return false;
      return !!c.auto || c.value === undefined || c.value === null;
    }
    function pctArg(c, open) {             /* percent from power_pct / pct; `value` is a fraction; spray also takes `open` */
      if (c.power_pct !== undefined || c.pct !== undefined) return arg(c, ['power_pct', 'pct']);
      if (open && c.open !== undefined) return { v: c.open ? 100 : 0 };
      var f = arg(c, ['value']); return f.bad ? { bad: badArg(c, open ? ['power_pct', 'pct', 'value', 'open'] : ['power_pct', 'pct', 'value'], c.value) } : { v: 100 * f.v };
    }
    function badArg(c, keys, v) {
      return { ok: false, refused: true, reason: 'pwr_arcade: ' + (c && c.action) + ' needs a finite number in ' + keys.join(' or ') +
        '; got ' + (v === undefined ? 'nothing' : JSON.stringify(v)) };
    }
    function clampZ(z) { return Math.max(0, Math.min(C.rod_max_steps, z)); }
    function refuse(c) { return { ok: false, refused: true, reason: 'pwr_arcade does not model "' + (c && c.action) + '"' }; }

    publish();
    return {
      step: step, command: command, state: pub,
      _st: st,                                 /* raw state, for gates and the P4 shell */
      rhoParts: function () { return rhoParts(st); },
      wouldTrip: function () { return st.wt; },
      setInstrumentBias: function (k, v) { if (v) instBias[k] = v; else delete instBias[k]; },
      rhoPartsOf: function (o) { var c2 = {}; for (var k in st) c2[k] = st[k]; for (var k2 in o) c2[k2] = o[k2]; return rhoParts(c2); },
      tripSetpoints: function () { return C.trip; },
      /* P4 save/restore: the WHOLE plant lives in `st` plus the instrument biases (every other closure
       * variable is a constant or a scratch object rebuilt by publish()). JSON round-trips doubles exactly. */
      saveRaw: function () { return JSON.parse(JSON.stringify({ st: st, bias: instBias })); },
      loadRaw: function (o) {
        var k, src = loadable(o);
        for (k in st) if (Object.prototype.hasOwnProperty.call(st, k)) delete st[k];
        for (k in src) st[k] = src[k];
        for (k in instBias) delete instBias[k];
        var b = (o && o.bias) || {};
        for (k in b) if (Object.prototype.hasOwnProperty.call(b, k) && k !== '__proto__' && k !== 'constructor' && typeof b[k] === 'number' && isFinite(b[k])) instBias[k] = b[k];
        publish();
      },
      /* REFERENCE ONLY, for gates: boron is a constant (ruled 2026-12-17) and the board offers no boron
       * equivalent, so this is not in the published state (critic B3) */
      boronWorthReference: function () { return boronWorthPcmPerPpm(st); },
      derived: { P0_mpa: P0, V_loop_eff_m3: VLOOP, UA_kW_per_K: UA, m_rated_kg_s: m_rated, M0_kg: M0, Ts0_c: Ts0, rho_bias: RHO_BIAS },
      DT_INTERNAL: DT_INTERNAL
    };
  }

  NS.createEngine = createEngine;
  NS.water = { rhoW: rhoW, psatSec: psatSec, psatPri: psatPri, tsatPri: tsatPri, tsatSec: tsatSec, hfg: hfg, hfgPri: hfgPri, hf: hf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
