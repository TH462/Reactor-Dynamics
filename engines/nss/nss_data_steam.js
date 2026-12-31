/* nss_data_steam.js: the numbers of the NS Savannah's steam plant, feed plant, shaft and hull. NSS_ENGINE_SPEC 5.7, 5.8.
 * Values are in the source's units; CONV makes them SI. Tags: [ruled] [sourced] [derived] [estimate]. Only an [estimate] may move,
 * and only with a note here. Sources:
 *   ST  = Sea Trials 1962 (SA5 Part 1), PDF page;  TABLE = its Table 1, PDF pp 151 to 155, two measured runs: "normal"
 *         20,236 shp at 69.5 MW and "maximum" 22,318 shp at 75.7 MW
 *   F6, F7 = the shipyard's heat balance and flow diagrams at 20,000 and 22,000 shp, SA1 PDF pp 85 to 88 and 89 to 92 (design)
 *   K   = the 1962 AEC book, as Blueprint/NS_SAVANNAH.md 15.4 quotes it;  UFSAR = UFSAR Rev V, PDF page */
(function (root) {
  'use strict';
  var LB = 0.45359237;
  var CONV = {
    lb: LB, lbhr: LB / 3600, gal: 0.003785412, gpm: 0.003785412 / 60, psi: 6.894757e-3, atm_psi: 14.696, inHg: 3.386389e-3, /* MPa */
    btulb: 2.326, hp: 0.7456999, btuhrF: 1055.056 * 1.8 / 3.6e6,   /* kW/K per Btu/hr-F */
    kn: 0.5144444, ft: 0.3048
  };

  /* ---- main steam and the ahead turbine */
  var MAIN = {
    /* [derived] TABLE: mean of both drums to the turbine, 23.4 psi on the normal run and 26.8 on the maximum, less the 15 to the header
     * that the boiler module has: 8.4 at 257,900 lb/hr and 11.8 at 289,100. Taken between; grows as the square of the flow */
    loss_psi: 9.5, loss_at_lbhr: 273500, loss_psia: 490
  };
  var AHEAD = {
    /* Critical pressure ratio of saturated steam 0.577 [sourced: standard]. Between it and 1 the flow falls on an ellipse (Stodola) */
    critical_ratio: 0.577,
    /* [derived] TABLE, normal run: 196,289 lb/hr through 22 nozzles, chest 481.6 psig, first stage 270: choked. The maximum run, 27
     * nozzles, 215,480 at 450, comes out at 459 psia against 464.7: the check of this rule */
    nozzle_lbhr_psia: 17.98,
    nozzles_normal: 22, nozzles_most: 27,       /* [sourced] TABLE. 27 is the most ever seen open; how many there are is not in hand */
    first_stage_psia_per_lbhr: 1.4555e-3,       /* [derived] TABLE: 284.7 and 314.7 psia; the two runs agree to 0.7 % */
    valve_lbhr_psia: 2660,                      /* [derived] TABLE, maximum run: 453 to 450 psig across the open valve. F6 (design) has 8 psi */
    valve_power: 2,                             /* [estimate]: valve area goes as the square of its travel */
    /* [derived] TABLE: crossover 45.9 and 52.7 psia, bleed belt 13.9 and 16.3, over the steam this model then has entering the low
     * pressure turbine, about 174,000 and 197,000 lb/hr */
    crossover_psia_per_lbhr: 2.66e-4, lp_bleed_psia_per_lbhr: 0.812e-4,
    outlet_moisture: 0.02,                      /* [sourced] ST 112: steam enters the low pressure turbine about 2 % wet */
    /* Stage efficiency at best speed [derived]: F7 gives 0.785 high and 0.78 low pressure; both times ONE factor, 0.88, so that the two
     * measured runs make their power on their steam (V3, a fit): the ship was 5 % thirstier than designed. Speed of best efficiency: taken as the design speed [estimate] */
    eff_hp: 0.785, eff_lp: 0.78, fit: 0.88,
    best_rpm: 110, drop_hp_kJ: 402, drop_lp_kJ: 540,  /* [derived] isentropic drops at the design point */
    /* [derived] SA1 385: take-home motor, turbine turning in air 640 shp and 6.8 knots, in 26.5 in vacuum 7.2 knots */
    windage_hp_atm: 135, windage_rpm: 35
  };
  var ASTERN = {
    flow_lbhr_psia: 557,          /* [derived] ST 170: chest 217 psig; steam from the condenser's own heat, 20,000 gpm x 14.7 F */
    valve_lbhr_psia: 1700,        /* [estimate]: ahead valve x (8 in / 10 in line)^2, line sizes [sourced] ST 115 */
    best_rpm: 150,                /* [estimate] */
    /* [derived] ST 170: 5,423.5 shp at 74.6 rpm on that steam */
    eff: 0.39, drop_kJ: 850
  };
  var STROKE = {                  /* s, full travel */
    ahead: 27, ahead_fast: 9, astern: 19, astern_fast: 9, trip: 3,   /* [sourced] 5.7 */
    dump: 16,                     /* [sourced] 5.7 */
    guard: 10, hand: 5, feed_air: 5     /* [estimate] */
  };

  /* ---- other users of main steam */
  var DUMP = { lbhr: 190000, at_psia: 495 };    /* [sourced] 5.7 the flow; pressure [estimate], the drum near 76 MW less the line */
  var TG = {
    /* [derived]: a straight line per machine through TABLE (29,700 lb/hr for 1,992 kW, two machines) and F7 (34,535 for 2,408) */
    idle_lbhr: 3275, lbhr_kW: 11.6, ref_psia: 455, ref_cond_inHg: 1.0,
    rated_kW: 1500, overload: 1.25,             /* [sourced] 5.9 */
    gen_eff: 0.93,                              /* [estimate]: gear and generator */
    cond_ft2: 2000, UA_btuhrF: 0.70e6,          /* [derived] TABLE: 28.8 to 28.9 in Hg, sea 53.7 to 65.5 F. K's design point gives 1.17 */
    sea_gpm: 2490,                              /* [sourced] K */
    hot_kg: 100, tube_kJK: 3300, V_m3: 10       /* [estimate]; tubes and their water by area from the main one [derived] */
  };
  var USERS = {
    ejector_lbhr: 1373,                         /* [sourced] TABLE, F6, F7 */
    blow_heat_lb_lb: 0.842,                     /* [sourced] F7: 2,190 lb of steam to 2,600 of blowdown */
    hotel_lbhr: 1500,                           /* [sourced] TABLE; F7 has 705. Up to 7,500 */
    hotel_drain_btulb: 325,                     /* [sourced] F7 */
    evaporator_lbhr: 1970, evaporator_drain_btulb: 148,   /* [sourced] F7, one plant; they ran harder on trial */
    separator_most: 0.9,                        /* [estimate], numerical: water the main's separator can take out, share of the flow */
    losses_lbhr: 1000,                          /* [sourced] TABLE; 770 in F7 */
    da_steam_lbhr: 20000,                       /* [estimate]: makeup steam valve to the deaerator, wide open at 455 psia */
    dead_psia: 0.7,                             /* the boiler module's header with nothing in it (its back_psia): nobody draws from that */
    full_at_psia: 165                           /* 150 psig stations [sourced] ST 119; below it these users fall with pressure */
  };

  /* ---- condensers */
  var COND = {
    /* Measured beats designed (3.4 item 7). Sea water rose 17.1 F on both trial runs (TABLE), so the scoop gave about 16,500 gpm at
     * 22 knots [derived], half of the 32,600 the papers print. Linear with ship speed [estimate] */
    scoop_gpm: 16500, scoop_kn: 21.9,
    pump_gpm: 20000,                            /* [sourced] UFSAR 92 */
    UA_kW_K: 4900, UA_gpm: 16500,               /* [derived] TABLE: 78.3 F condensate, sea 53.7 to 70.8 F. As root of flow [estimate] */
    tube_kJK: 36700,                            /* [derived]: 22,360 ft2 of 18 BWG tube, 8,700, and the 6.8 m3 of sea water in it, 28,000 */
    hot_kg: 1150,                               /* [estimate]: hotwell at normal level, about 300 gal */
    V_m3: 100, leak_lbhr: 10, gland_lost: 30,   /* [estimate] steam space; air in-leak; and how many times more with no gland steam */
    ejector_lbhr: 33.8, ejector_full_inHg: 0.05, hog: 10,   /* [sourced] K the flow; the air pressure for it, and ten times it at most, [estimate] */
    /* [derived] TABLE: the turbine casing reads 28.6 in Hg while the condenser reads 29.0 at 29.0: 0.37 in Hg lost in the exhaust hood on
     * the normal run, taken as going with flow squared over density */
    hood_inHg: 0.37, hood_lbhr: 146000, hood_at_inHg: 0.92,
    /* A vent on each condenser, so that lost cooling ends in steam to the sky and not in a burst casing. No page shows one: [estimate],
     * set above the 5 psig at which the dump shuts [sourced] 5.7; wide open 5 psi higher, able to pass all the steam there is */
    vent_psig: 10, vent_full_psi: 5, vent_lbhr: 320000
  };
  var CPUMP = { normal_gpm: 285, rated_gpm: 400, aux_gpm: 28, aux_rated_gpm: 60 };   /* [sourced] K. Flow follows hotwell level [estimate] */
  var MAKEUP = { tank_gal: 7200, gpm: 30, tank_c: 25, flush_c: 37.8 /* 100 F, as nss_data_aux.js has the backflush */ };           /* [sourced] ST 118; most by vacuum drag, and temperature, [estimate] */

  /* ---- feed heating */
  var LPH = { UA_btuhrF: 0.40e6 };              /* [derived] TABLE: 92.5 to 201 F with the shell at 16.0 psia, 317,000 less drains */
  var DA = {
    gal_in: 34, normal_in: 94,                  /* [derived] 5.7; middle [estimate] */
    below_gal: 1800,                            /* [derived]: 5,000 gal held, 3,200 of them above gauge zero */
    top_in: 120,                                /* [sourced] record 45: end of the gauge. Above it: overflow [estimate] */
    bleed_lbhr_psia: 230,                       /* [derived]: high pressure bleed valve wide open: 40 % open (ST 149) it held 270 F on the maximum run */
    bleed_normal: 0.8,                          /* [estimate]: what the normal run then needs */
    dump_lbhr_psia: 500,                        /* [estimate]: valve that lets excess deaerator steam go to the condensers [sourced] ST 120 */
    relief_psig: 40                             /* [estimate]; a relief is there [sourced] ST 120 */
  };
  var H3 = {
    UA_btuhrF: 0.78e6,                          /* [derived] TABLE: 0.757 and 0.805 million, from the shell pressures and feed ends */
    metal_kJK: 1870,                            /* [derived] ST 224: 8,200 lb */
    dump_lbhr: 12600, dump_psia: 139,           /* [derived] ST 149, TABLE: half open it takes what the heater does not, maximum run */
    dump_normal: 0.5,                           /* [sourced] ST 149, maximum run */
    surplus_lbhr: 35000, surplus_psig: 125,     /* exhaust held at 125 psi, the surplus dumped to the condensers [sourced] ST 120; size: both pumps' [estimate] */
    relief_psig: 140                            /* [sourced] ST 224: shell design pressure; a relief there [estimate] */
  };
  var FEED = {
    main_gpm: 650,                              /* [derived] 5.7: the most one delivers */
    recirc_gpm: 60,                             /* [sourced] TABLE */
    over_psi: 150,                              /* [sourced] TABLE: 650 against 505 psig, 630 against 480. The spec says 100 [estimate] */
    shutoff_psig: 825,                          /* [sourced] ST 223 */
    droop_psi: 15,                              /* [estimate] */
    rated_gpm: 735, rated_psi: 600, rated_psia: 445,   /* [sourced] ST 223: power it has, falling with steam pressure [estimate] */
    /* [derived] TABLE: 21,000 lb/hr with one pump, 30,937 with two; checks against F7, 21,240 for 21,500 */
    idle_lbhr: 7560, lbhr_hp: 60.8, pump_eff: 0.70,    /* pump efficiency [derived] ST 223: 650 gpm, 615 psi, 333 hp */
    start_s: 20, coast_s: 10,                   /* [estimate] */
    port_gpm: 125, port_psi: 710, port_shut_psi: 825, port_eff: 0.6, port_most: 1.2,   /* [sourced] ST 223; efficiency, and most flow over rated, [estimate] */
    valve_lbhr: 230000, valve_psi: 150          /* [estimate]: one feed valve wide open: 1.5 times its share of 80 MW */
  };
  var AUXB = { lbhr: 7500, psig: 150 };         /* [sourced] SA1 385, record 13.2 */

  /* ---- shaft and ship */
  var SHIP = {
    /* [sourced] ST 166 */
    rpm: [29.0, 71.0, 89.4, 95.2, 109.5, 112.05], kn: [6.21, 15.59, 19.26, 20.23, 21.97, 22.32], shp: [341.7, 4781.7, 9781.1, 12295.9, 20352, 21954],
    /* The speed table and the reversals were run light: 20,352 shp gave 21.97 knots, where the full load design has 20.25 on 20,000. By
     * the Admiralty rule (tons^2/3 x knots^3 / shp) that is about 0.72 of the 21,850 long tons of full load [sourced, SA1 24], less if the
     * design kept a margin. 17,500 [estimate]. A loaded ship is create({tons}); her speed table would differ and is not in hand */
    tons: 17500, full_load_tons: 21850,
    carried: 0.08,                              /* [estimate] 5.8 */
    D_ft: 22,                                   /* [sourced] record 24.1 */
    /* Propeller, all four quarters by one form: a n|n| - b |n|V, and a stopped propeller's drag c V|V|. Torque a and b by least squares on
     * the table above [derived]. Thrust at standstill and at no thrust: usual for five blades at pitch 0.97 [estimate]. None of it
     * is fitted to the reversals any more */
    KT0: 0.42, J_zero: 1.10, wake: 0.24, deduct: 0.18,
    /* Stopped propeller's drag: 0.46 is a solid disk of her diameter, drag coefficient 1.17 [standard] x area pi/4 x 1/2. No propeller can
     * hold back more, so it is a ceiling and not a fit [estimate]. V2 would like twice that: declared a miss instead. The track (ST 168) shows
     * her losing speed faster than this from the first minute, and swinging 40 degrees; drag from the swing has no term here */
    lock_drag: 0.46, lock_torque: 0.04, lock_fade: 0.7,   /* torque and fade [estimate] */
    astern_thrust: 1.00,                        /* [estimate]: against ahead thrust at standstill. 1 is its ceiling: blades cambered for ahead push no harder backwards */
    /* Steady astern: 5,423.5 shp at 74.6 rpm [sourced] ST 170; 11 knots [derived], read off the track in ST 168, 276 ft in 15 s, good to
     * 10 %. The propeller's torque and the hull's resistance going astern are set to meet it */
    astern_shp: 5423.5, astern_rpm: 74.6, astern_kn: 11,
    inertia_kgm2: 7.5e5,                        /* [estimate]: propeller 65,000 lb, wheels and rotors through 42.3 and 28 to 1 */
    /* [derived]: F7 has 22,381 hp in the wheels and 22,046 on the shaft; less windage */
    friction_hp: 190, friction_rpm: 110,
    brake_kNm: 72,                              /* [derived]: stops the shaft from 20 rpm in 52.5 s [sourced, record 24] with 6 knots on the ship [estimate] */
    home_kW: 612.6, home_rpm: 38, home_torque: 1.5     /* [sourced] ST 162: 821.6 shp at 38 rpm; torque limit below that [estimate] */
  };
  var BELL = { stop: 0, stand_by: 0, slow: 20, half: 40, full: 60, sea: 108, finished: 0 };   /* 5.8: speeds [sourced], pairing inferred */

  root.RD = root.RD || {}; root.RD.nss = root.RD.nss || {}; root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.steam = { CONV: CONV, MAIN: MAIN, AHEAD: AHEAD, ASTERN: ASTERN, STROKE: STROKE, DUMP: DUMP, TG: TG, USERS: USERS, COND: COND,
    CPUMP: CPUMP, MAKEUP: MAKEUP, LPH: LPH, DA: DA, H3: H3, FEED: FEED, AUXB: AUXB, SHIP: SHIP, BELL: BELL };
})(typeof globalThis !== 'undefined' ? globalThis : this);
