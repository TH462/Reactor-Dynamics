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
  function tsatSec(P) {            /* inverse, by Newton — initialisation only */
    var T = 270;
    for (var i = 0; i < 40; i++) { var f = psatSec(T) - P, dp = (psatSec(T + 0.01) - psatSec(T - 0.01)) / 0.02; T -= f / dp; }
    return T;
  }
  function hfg(T) { return poly3(C.hfg_fit, (T - 270) / 50); }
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
      feed_no_subcool: has(INJ, 'feed_no_subcool'), boron_instant: has(INJ, 'boron_instant'),
      no_swell: has(INJ, 'no_swell'),
      no_bias: has(INJ, 'no_bias'), slow_step: has(INJ, 'slow_step'), hotwell_leak: has(INJ, 'hotwell_leak'),
      no_insurge: has(INJ, 'no_insurge'), no_expansion: has(INJ, 'no_expansion'), relief_leak: has(INJ, 'relief_leak'),
      no_heaters: has(INJ, 'no_heaters'), no_spray: has(INJ, 'no_spray'), no_natcirc: has(INJ, 'no_natcirc'),
      no_coastdown: has(INJ, 'no_coastdown')
    };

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
    var SPRAY_DT0 = C.tsat_p0_c - (C.Tavg0_c - C.dT_full_c / 2);

    var st = {
      t: 0,
      n: 1, c: 1, Tf: C.Tavg0_c + C.fuel_rise_c, Ta: C.Tavg0_c, Ts: Ts0,
      Msg: C.M_sg0_kg, Mhw: C.M_hw0_kg, g: 1, dump: 0, fw: m_rated, void: 1,
      M: M0, W: 1, Wp: 1, Wp_off: 1, t_off: 0, P: P0, Vl: VL0, porv: false, safety: false, backup: false,
      heater_auto: true, heater_pct: 0, spray_auto: true, spray_pct: 0, zc: C.rod_ctrl0, zs: C.rod_max_steps, zc_tgt: C.rod_ctrl0, zs_tgt: C.rod_max_steps,
      B: C.boron0_ppm, B_tgt: C.boron0_ppm, x: 1, q: 1,
      /* operator demands */
      load: C.MWe_rated, feed_auto: true, feed_pct: 100, rcp: true, scram: false
    };

    function rhoParts(s) {
      var u = C.rod_max_steps;
      var rods = -C.rod_worth_control * scruve(1 - s.zc / u, C.rod_curve_K) - C.rod_worth_shutdown * scruve(1 - s.zs / u, C.rod_curve_K);
      var boron = -C.boron_worth_per_ppm * s.B;
      var dop = (I.no_feedback) ? 0 : DOP_A * Math.log((s.Tf + K0) / (C.T_fuel_ref_c + K0));
      var mod = (I.no_feedback || I.no_moderator) ? 0 : MOD_K * boronFactor(s.B) * (rhoW(s.Ta) - RHO_REF);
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
        void: Math.exp(-h / C.tau_void_s), pump: Math.exp(-h / C.pump_start_tau_s) };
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
      var dz = C.rod_speed_ctrl * h;
      if (s.zc < s.zc_tgt) s.zc = Math.min(s.zc_tgt, s.zc + dz); else if (s.zc > s.zc_tgt) s.zc = Math.max(s.zc_tgt, s.zc - dz);
      var dzs = C.rod_max_steps / C.rod_sd_travel_s * h;
      if (s.zs < s.zs_tgt) s.zs = Math.min(s.zs_tgt, s.zs + dzs); else if (s.zs > s.zs_tgt) s.zs = Math.max(s.zs_tgt, s.zs - dzs);
      if (I.boron_instant) s.B = s.B_tgt;
      else { var dB = C.boron_rate_ppm_s * h; if (s.B < s.B_tgt) s.B = Math.min(s.B_tgt, s.B + dB); else if (s.B > s.B_tgt) s.B = Math.max(s.B_tgt, s.B - dB); }

      /* ---- reactivity and kinetics ---- */
      var rho = rhoSum(rhoParts(s)) + RHO_BIAS;
      kinetics(s, rho, h);
      s.q = s.n;                                       /* P3 adds decay heat */
      var Qcore = C.Q_rated_MW * 1000 * s.q;           /* kW */

      /* ---- fuel ---- */
      var Tf_eq = s.Ta + C.fuel_rise_c * s.q;
      s.Tf = Tf_eq + (s.Tf - Tf_eq) * f.fuel;

      /* ---- steam generator duty ---- */
      var Qsg = UA * (s.Ta - s.Ts) * Math.pow(s.W, C.sg_flow_exp);

      /* ---- secondary flows ---- */
      var Ps = I.sg_pressure_frozen ? C.Ps0_mpa : psatSec(s.Ts), pr = Ps / C.Ps0_mpa;
      var gT = s.scram ? 0 : Math.min(C.governor_max, (s.load / C.MWe_rated) / pr);
      s.g = gT + (s.g - gT) * (s.scram ? f.trip : f.gov);
      var dT = I.no_dump ? 0 : Math.max(0, Math.min(1, (Ps - C.dump_open_mpa) / C.dump_band_mpa));
      s.dump = dT + (s.dump - dT) * f.dump;
      var mt = s.g * m_rated * pr, md = s.dump * C.dump_capacity * m_rated * pr;
      var msv = Math.max(0, Math.min(1, (Ps - C.sgsv_lift_mpa) / (C.sgsv_accum * C.sgsv_lift_mpa))) * C.sgsv_capacity * m_rated;
      var mst = mt + md + msv;
      var fwT = s.feed_auto ? mst + (C.M_sg0_kg - s.Msg) / C.feed_trim_tau_s : s.feed_pct / 100 * m_rated;
      fwT = Math.max(0, Math.min(C.feed_max * m_rated, fwT));
      s.fw = fwT + (s.fw - fwT) * f.feed;

      /* ---- energy balances ---- */
      var cpM = s.M * C.cp_primary;
      s.Ta += h * (Qcore - Qsg) / cpM;
      var hfT = hf(s.Ts), hfgT = hfg(s.Ts);
      var Qfeed = I.feed_no_subcool ? m_rated * (hf(Ts0) - C.h_feed) : s.fw * (hfT - C.h_feed);   /* injection: the sink frozen at its IC value */
      s.Ts += h * (Qsg - mst * hfgT - Qfeed) / (s.Msg * C.c_sg);
      var dM = h * (s.fw - mst);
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
      s.M -= h * mRel;                                  /* primary relief: the ONE way the mass changes (ruled 2026-12-16) */
      var VlN = s.M / rhoW(I.no_expansion ? C.Tavg0_c : s.Ta);
      var ins = VlN - s.Vl; s.Vl = VlN;
      var Vst = Math.max(0.05 * C.V_pzr_m3, C.V_pzr_m3 - (s.Vl - VLOOP));
      var Tc = s.Ta - C.dT_full_c * s.q / s.W / 2;
      var sprayDT = Math.max(0, C.tsat_p0_c + C.tsat_slope_c_per_mpa * (s.P - C.p_setpoint_mpa) - Tc) / SPRAY_DT0;
      var dVol = (I.no_insurge ? 0 : ins) - h * mRel * (1 / C.rho_steam_pzr - 1 / rhoW(s.Ta));
      s.P += C.K_s_mpa * dVol / Vst + h * (C.K_h_mpa_per_kJ * (Qh - C.heater_loss_kW) - C.K_sp_mpa_s * spray * sprayDT);
      if (s.P < 0.1) s.P = 0.1;
      s._Qh = Qh; s._spray = spray; s._mRel = mRel;

      /* bookkeeping for publish */
      s._Qcore = Qcore; s._Qsg = Qsg; s._mt = mt; s._md = md; s._msv = msv; s._Ps = Ps; s._rho = rho;
      if (I.slow_step) { var w = 0; for (var k = 0; k < 4000; k++) w += Math.exp(-k * 1e-3 * s.n); s._w = w; }
      s.t += h;
    }

    var pub = {};
    function publish() {
      var s = st, dTl = C.dT_full_c * s.q / Math.max(0.01, s.W);
      pub.t = s.t;
      pub.power_pct = 100 * s.n;
      pub.core_heat_pct = 100 * s.q;
      pub.tavg_c = s.Ta; pub.thot_c = s.Ta + dTl / 2; pub.tcold_c = s.Ta - dTl / 2;
      pub.fuel_temp_c = s.Tf;
      pub.pressure_mpa = s.P;
      pub.pzr_level_pct = 100 * (s.Vl - VLOOP) / C.V_pzr_m3;
      pub.pzr_heater_kw = s._Qh !== undefined ? s._Qh : C.heater_loss_kW; pub.spray_pct = 100 * (s._spray || 0);
      pub.porv_open = s.porv; pub.pzr_safety_open = s.safety; pub.relief_kg_s = s._mRel || 0;
      pub.rcp_running = s.rcp;
      pub.rcs_mass_kg = s.M;
      pub.flow_pct = 100 * s.W;
      pub.steam_pressure_mpa = s._Ps !== undefined ? s._Ps : C.Ps0_mpa;
      pub.t_sg_c = s.Ts;
      pub.sg_mass_kg = s.Msg; pub.hotwell_mass_kg = s.Mhw;
      pub.sg_level_pct = sgLc0 + C.sg_level_per_kg * (s.Msg - C.M_sg0_kg) + C.sg_void_worth_pct * s.void / (s._pr || 1);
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
      pub.inst = { sg_level_pct: pub.sg_level_pct };  /* P3 adds the lagged instrument layer */
    }

    function step(dt) {
      if (!(dt > 0)) return;
      var nsub = Math.max(1, Math.round(dt / DT_INTERNAL)), h = dt / nsub;
      for (var i = 0; i < nsub; i++) sub(h);
      publish();
    }

    function command(c) {
      var s = st;
      switch (c && c.action) {
        case 'set_load_target': s.load = Math.max(0, Math.min(C.MWe_rated, +c.mwe)); return { ok: true };
        case 'set_feed_coupled': s.feed_auto = !!(c.coupled !== undefined ? c.coupled : c.value); if (!s.feed_auto) s.feed_pct = 100 * s.fw / m_rated; return { ok: true };
        case 'set_feedwater_flow': s.feed_auto = false; s.feed_pct = Math.max(0, Math.min(100 * C.feed_max, +c.pct)); return { ok: true };
        case 'rod_nudge': {
          var sd = c.group_id === 'shutdown' || c.group_id === 'shutdown_rods';
          if (sd) s.zs_tgt = clampZ(s.zs + (+c.steps)); else s.zc_tgt = clampZ(s.zc + (+c.steps));
          return { ok: true };
        }
        case 'set_rod_target': {
          if (c.group_id === 'shutdown' || c.group_id === 'shutdown_rods') s.zs_tgt = clampZ(+c.steps); else s.zc_tgt = clampZ(+c.steps);
          return { ok: true };
        }
        case 'rod_start': {
          var tgt = (+c.direction) > 0 ? C.rod_max_steps : 0;
          if (c.group_id === 'shutdown' || c.group_id === 'shutdown_rods') s.zs_tgt = tgt; else s.zc_tgt = tgt;
          return { ok: true };
        }
        case 'rod_stop': s.zc_tgt = s.zc; s.zs_tgt = s.zs; return { ok: true };
        case 'set_heater':
          if (c.auto) { s.heater_auto = true; return { ok: true }; }
          s.heater_auto = false; s.heater_pct = Math.max(0, Math.min(100, +c.power_pct)); return { ok: true };
        case 'set_spray':
          if (c.auto) { s.spray_auto = true; return { ok: true }; }
          s.spray_auto = false; s.spray_pct = Math.max(0, Math.min(100, +c.pct)); return { ok: true };
        case 'set_rcp':
          if (!c.running && s.rcp) { s.rcp = false; s.Wp_off = s.Wp; s.t_off = s.t; }
          else if (c.running) s.rcp = true;
          return { ok: true };
        case 'set_auto_setpoint':
          if (c.channel_id !== 'boron_conc') return refuse(c);
          s.B_tgt = Math.max(0, +c.value); return { ok: true };
        default: return refuse(c);
      }
    }
    function clampZ(z) { return Math.max(0, Math.min(C.rod_max_steps, z)); }
    function refuse(c) { return { ok: false, refused: true, reason: 'pwr_arcade does not model "' + (c && c.action) + '"' }; }

    publish();
    return {
      step: step, command: command, state: pub,
      _st: st,                                 /* raw state, for gates and the P4 shell */
      rhoParts: function () { return rhoParts(st); },
      wouldTrip: function () { return []; },    /* P3 */
      derived: { P0_mpa: P0, V_loop_eff_m3: VLOOP, UA_kW_per_K: UA, m_rated_kg_s: m_rated, M0_kg: M0, Ts0_c: Ts0, rho_bias: RHO_BIAS },
      DT_INTERNAL: DT_INTERNAL
    };
  }

  NS.createEngine = createEngine;
  NS.water = { rhoW: rhoW, psatSec: psatSec, tsatSec: tsatSec, hfg: hfg, hf: hf };
})(typeof globalThis !== 'undefined' ? globalThis : this);
