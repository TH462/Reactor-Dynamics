/* nss_data_loop.js: the numbers of the NS Savannah's two loops, vessel paths, pumps and steel.
 * NSS_ENGINE_SPEC sections 4.1 to 4.6. Values are in the source's units; CONV and si() make them SI.
 * Each block says [sourced], [derived] or [estimate] and its section. Rule 3.4 item 9: only an [estimate]
 * may move, and only with a note here. */
(function (root) {
  'use strict';

  var CONV = {
    ft: 0.3048, ft3: 0.028316847, inch: 0.0254, lb: 0.45359237, Mlbhr: 125.99788,   /* kg/s per million lb/hr */
    btuF: 1.899101,             /* kJ/K per Btu/F */
    psi: 6.894757e-3, atm_psi: 14.696, gpm: 6.30901964e-5, g: 9.80665
  };

  /* 4.1 [sourced] */
  var RATED = {
    Q_kW: 80000, flow_Mlbhr: 9.38, T_avg_F: 508, T_in_F: 495.7, T_out_F: 520.3, P_psig: 1735
  };

  /* 4.2 [derived from the 1260 transit times], per loop where marked; gate valve splits 4.6 [derived], good to 3 ft3 */
  var VOL_FT3 = {
    pass1: 200, pass2: 24.5, lower_plenum: 145, pass3: 27.6, upper_plenum: 363,
    rod_channels: 3.3,                              /* 4.4 [estimate], taken from the dead volume */
    dead: 200 - 3.3,                                /* 4.2 [estimate] */
    hot_reactor: 26, hot_loop: 41.2 - 26, tubes: 43.5, outlet_head: 37.7, pump_leg: 32.8 - 5, cold_reactor: 5
  };
  /* 4.2 asks for at least 4 and 8. The last shield cell is also the turnaround on top of pass 2. */
  var CELLS = { pass1: 4, tubes: 8 };
  var DEAD_EXCHANGE_GPM = 150;                      /* 4.2 [estimate], at full flow, in proportion to vessel flow */

  /* 4.2 heights, ft over the outside bottom of the vessel [derived], good to 0.5 ft */
  var Z_FT = {
    cold_nozzle: 3.6, core_bottom: 9.2, core_center: 11.9, core_top: 14.7, boiler: 12.9, pumps: 16.5, hot_nozzle: 17.6
  };

  /* 4.3 [sourced], million lb/hr of 8.63 */
  var SPLIT = { vessel: 8.63, pass2: 7.05, pass3: 6.30, rods: 0.75, bypass: 1.03 + 0.55 };
  var VESSEL_LOSS_SHARE = { pass2: 0.56, pass3: 0.44 };   /* 4.4 [estimate] */

  /* 4.4 [derived]: head in ft, flow in thousands of gpm at 496 F */
  var PUMP = {
    head_full: 346, a: 5.78, loop_loss: 0.661, vessel_loss: 0.097,
    speed: { off: 0, half: 0.5, full: 1 },
    heat_kW_each: 600 / 4,                          /* 4.4 [sourced], four at full speed; goes as speed cubed [derived] */
    /* 4.4 [estimate]: the hole passes 1 % of pump flow. Taken at 67 ft, the head across an idle leg
     * beside a running pump with the other loop on both pumps (0.661 x 6.95^2 + 0.097 x 19.1^2). */
    hole_kgpm: 0.059, hole_at_ft: 67,
    /* [estimate], 4.4 R4: a canned rotor has little inertia, not none. Fitted to the design coastdown with
     * LOOP.inertia_per_m. tau_on: as short as a motor start allows; record 14.3 wants 90 % flow in 0.6 s. */
    tau_off_s: 0.2, tau_on_s: 0.05
  };

  /* How the loop loss and inertia lie along the loop [estimate]: only their sums are known, and only the
   * sums matter until the edges carry different flows (a break). Shares of 1. */
  var LOOP = {
    inertia_per_m: 675,                             /* [estimate], sum of L/A, fitted to the design coastdown (4.4) */
    loss: { hot_nozzle: 0.1, hot_gate: 0.1, tubes: 0.5, tubes_out: 0.1, pump_suction: 0.1, cold_nozzle: 0.1 },
    inertia: { hot_nozzle: 0.25, hot_gate: 0.1, tubes: 0.1, tubes_out: 0.05, pump_suction: 0.2, cold_gate: 0.2, cold_nozzle: 0.1 }
  };
  /* L/A of the vessel paths, 1/m [derived]: active length 66 in over V/L; orifices and plenums small [estimate] */
  var VESSEL_INERTIA = { pass1: 2.2, pass2: 4.1, pass3: 3.6, rods: 30, bypass: 5 };

  /* 4.4 [sourced] record 14.5: travel */
  var GATE = {
    hot_travel_s: 60, cold_travel_s: 240,
    /* [derived] record 14.3: an opening cold gate gives 90 % flow at 60 s, a quarter open.
     * loss k (1/x^2 - 1); 15 k = (1/0.81 - 1) x 2.494, the whole loss in ft per (loop kgpm)^2. */
    k: 0.039, shut_below: 0.002
  };

  /* 4.5 [sourced total, derived and estimated shares], Btu/F and s */
  var STEEL = {
    pass1: { C: 42400, tau: 15 },
    upper_plenum: { C: 40000, tau: 120 },
    hot_loop: { C: 10000 - 400 - 65, tau: 120 },
    hot_reactor: { C: 400, tau: 30 },
    cold_reactor: { C: 65, tau: 30 },
    tubes: { C: 1300 },
    film_share: 0.1                                 /* [estimate] film's part of a lump's resistance at rated flow */
  };
  /* 4.2 CHECK, 4.5: 812 tubes of 25 ft, 0.606 in inside, 3/4 in outside [derived]; stainless */
  var TUBES = { n: 812, L_ft: 25, id_in: 0.606, od_in: 0.75, k_W_mK: 18 };

  /* 3.4 item 2: her own wall film. h_rated [derived]: Dittus-Boelter in the tubes, 591 kg/s in 812 tubes,
   * Re 5.6e5, Pr 0.85, gives 34,000 W/m2K. The rest [estimate]: free convection to water near 800, steam half
   * as good when forced and a tenth when still. */
  var FILM = { h_rated_W_m2K: 34000, h_stagnant_W_m2K: 800, dittus_exp: 0.8, vapor_ratio: 0.5, vapor_ratio_free: 0.1 };

  /* B1, record 14.3 and 14.5: the 12.56 in pipe [derived], open to a fixed pressure */
  var BREAK = { pipe_id_in: 12.56 };

  function F2C(f) { return (f - 32) / 1.8; }
  function C2F(c) { return c * 1.8 + 32; }

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.loop = {
    CONV: CONV, RATED: RATED, VOL_FT3: VOL_FT3, CELLS: CELLS, DEAD_EXCHANGE_GPM: DEAD_EXCHANGE_GPM, Z_FT: Z_FT,
    SPLIT: SPLIT, VESSEL_LOSS_SHARE: VESSEL_LOSS_SHARE, PUMP: PUMP, LOOP: LOOP, VESSEL_INERTIA: VESSEL_INERTIA,
    GATE: GATE, STEEL: STEEL, TUBES: TUBES, FILM: FILM, BREAK: BREAK,
    F2C: F2C, C2F: C2F,
    psig: function (p) { return (p + CONV.atm_psi) * CONV.psi; }      /* psig -> MPa */
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
