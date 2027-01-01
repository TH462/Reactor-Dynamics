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
  /* 4.8 where the vessel's water would stand if the steam in it all rose: room from bottom to top in three parts, by the cutaway's heights in inches over the
   * outside bottom (bottom head, core, rest, inside of the top head). Pass 1 is spread evenly up to the shields' top, 187 in; dead volume over the core [estimate] */
  var VESSEL_LEVEL = { in: [6, 104.5, 171, 310], pass1_top: 187 };
  /* 4.2 asks for at least 4 and 8. The last shield cell is also the turnaround on top of pass 2 (a manifold of its own
   * was tried: 10 ft3, flat; natural circulation took the same two forms). */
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
    /* [estimate], sum of L/A, fitted to the design coastdown (4.4). At 12.56 in it stands for about 177 ft of pipe;
     * the loop's volume makes about 86. So it also absorbs something else (rotors, pump law off its speed, or the
     * design curve's own assumptions). Do not read a length from it. */
    inertia_per_m: 675,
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

  /* 4.6. bypass: the stop-check valve round each COLD leg gate valve (PR-10V, PR-11V), one way, loop to reactor side
   * [sourced] record 21.1, SA1 PDF pp 158 and 237; its size, 5 gpm at 25 psi, [estimate]. merge_psi: spec 4.6. */
  var ZONE = { bypass_gpm: 5, bypass_psi: 25, merge_psi: 5 };

  /* 4.5, rewritten 2026-12-30. Two sets; the assembler picks one, 'counted' unless told otherwise.
   * counted: C in Btu/F, t_in the conducting thickness in inches (half of a wall wet on both sides), n layers,
   *   outermost adiabatic. 47,700 Btu/F here; boiler shells and drums (3,500 each) sit on the steam side, not here.
   * k_total: the first version, 105,000 Btu/F from K's total, one lag tau in seconds per lump. For T1 both ways. */
  var STEEL = {
    counted: {
      /* [sourced] 1.70 m3 in 1, 2 and 1 in walls wet on both sides: mean half thickness 2/3 in */
      shields: { C: 3900, t_in: 2 / 3, n: 6, mat: 'stainless', film: 'annulus' },
      /* [sourced] 1.43 m3, half in each plenum [estimate]; 1 in plate wet on both sides [estimate] */
      internals_lower: { C: 1600, t_in: 0.5, n: 2, mat: 'stainless', film: 'plenum' },
      internals_upper: { C: 1600, t_in: 0.5, n: 2, mat: 'stainless', film: 'plenum' },
      /* [derived] 28,000 in all, cut by height. 98 in inside, 6 1/2 in wall, 6 in round heads, 26.87 ft high: each head is
       * 15.5 % of the steel and the barrel, 4.6 to 22.3 ft, is 69.0 %. Pass 1 ends at the top of the core, 14.7 ft: 57.2 % of
       * the barrel is below it. So pass 1 has bottom head and lower barrel, 54.9 %; the upper plenum the rest, 45.1 %.
       * The 15 % the spec adds for flanges is spread evenly; all of it at the head joint would make the plenum's part 52 %. */
      vessel_wall: { C: 28000 * 0.549, t_in: 6.5, n: 20, mat: 'carbon', film: 'annulus' },
      vessel_wall_upper: { C: 28000 * 0.296, t_in: 6.5, n: 20, mat: 'carbon', film: 'plenum' },
      vessel_head: { C: 28000 * 0.155, t_in: 6, n: 20, mat: 'carbon', film: 'plenum' },
      /* [estimate], per loop: two pumps at 10,000 lb on the pump leg, the rest in thirds; 1 3/8 in is the pipe wall [sourced].
       * Layers near 1/8 in: with three of them the pump leg gave 76 % of a slab's heat in 10 s */
      hot_loop: { C: (5000 - 400 - 65 - 2600) / 3, t_in: 1.375, n: 10, mat: 'stainless' },
      outlet_head: { C: (5000 - 400 - 65 - 2600) / 3, t_in: 1.375, n: 10, mat: 'stainless' },
      pump_leg: { C: (5000 - 400 - 65 - 2600) / 3 + 2600, t_in: 1.375, n: 10, mat: 'stainless' },
      hot_reactor: { C: 400, t_in: 0.75, n: 6, mat: 'stainless' },
      cold_reactor: { C: 65, t_in: 0.75, n: 6, mat: 'stainless' },
      tubes: { C: 1300 }
    },
    k_total: {
      shields: { C: 42400, tau: 15 }, vessel_head: { C: 40000, tau: 120 }, hot_loop: { C: 10000 - 400 - 65, tau: 120 },
      hot_reactor: { C: 400, tau: 30 }, cold_reactor: { C: 65, tau: 30 }, tubes: { C: 1300 }
    },
    film_share: 0.1                                 /* k_total only [estimate]: film's part of a lump's resistance at rated flow */
  };
  /* k W/mK near 500 F, rho kg/m3; cp 0.13 Btu/lb-F (4.5) */
  var MATERIAL = { stainless: { k: 18, rho: 7900 }, carbon: { k: 45, rho: 7850 }, cp: 0.13 * 4.1868 };
  /* 4.2 CHECK, 4.5: 812 tubes of 25 ft, 0.606 in inside, 3/4 in outside [derived]; stainless */
  var TUBES = { n: 812, L_ft: 25, id_in: 0.606, od_in: 0.75 };

  /* 3.4 item 2: her own wall film. h_rated [derived]: Dittus-Boelter in the tubes, 591 kg/s in 812 tubes,
   * Re 5.6e5, Pr 0.85, gives 34,000 W/m2K. The rest [estimate]: free convection to water near 800, steam half
   * as good when forced and a tenth when still. */
  var FILM = { h_rated_W_m2K: 34000, h_stagnant_W_m2K: 800, dittus_exp: 0.8, vapor_ratio: 0.5, vapor_ratio_free: 0.1 };

  /* W/m2K at rated flow, Dittus-Boelter again [derived], water at 500 F, 1,182 kg/s.
   * annulus: pass 1 is 200 ft3 over 11.1 ft, so 1.67 m2; 0.90 m/s. Wetted 126 m2 (shields 100, vessel 26): 4 V / A = 0.18 m.
   *   Re 1.2e6, Nu 1,600. plenum: the whole 98 in bore, 4.87 m2; 0.31 m/s, Re 5.9e6, Nu 5,600 [estimate: no jets, no baffles]. */
  var FILM_AT = { annulus: 5300, plenum: 1350 };

  /* [estimate] cold water let into steam does not mix at once (nss_loop.js, COLD WATER INTO STEAM). tau: a drop of about
   * 0.1 mm in steam gives up its cold in some tens of ms. share: how much shrinking is allowed at once; under 1. */
  var QUENCH = { share: 0.5, tau_s: 0.02 };

  /* Record 14.3 [sourced]: clad melts at 2,550 F. Steam in a dry pass is not made hotter than that: power given as a
   * number would heat a few pounds of steam without end, where real fuel would stop at its own temperature. */
  var DRY_F = 2550;

  /* B1, record 14.3 and 14.5: the 12.56 in pipe [derived], open to a fixed pressure */
  var BREAK = { pipe_id_in: 12.56 };

  function F2C(f) { return (f - 32) / 1.8; }
  function C2F(c) { return c * 1.8 + 32; }

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.loop = {
    CONV: CONV, RATED: RATED, VESSEL_LEVEL: VESSEL_LEVEL, VOL_FT3: VOL_FT3, CELLS: CELLS, DEAD_EXCHANGE_GPM: DEAD_EXCHANGE_GPM, Z_FT: Z_FT,
    SPLIT: SPLIT, VESSEL_LOSS_SHARE: VESSEL_LOSS_SHARE, PUMP: PUMP, LOOP: LOOP, VESSEL_INERTIA: VESSEL_INERTIA,
    GATE: GATE, ZONE: ZONE, STEEL: STEEL, MATERIAL: MATERIAL, TUBES: TUBES, FILM: FILM, FILM_AT: FILM_AT, QUENCH: QUENCH, DRY_F: DRY_F, BREAK: BREAK,
    F2C: F2C, C2F: C2F,
    psig: function (p) { return (p + CONV.atm_psi) * CONV.psi; }      /* psig -> MPa */
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
