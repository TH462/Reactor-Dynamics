/* nss_data_aux.js: the numbers of the NS Savannah's reactor auxiliaries. NSS_ENGINE_SPEC 5.10, 5.11, 5.3, 6.
 * Values are in the source's units; nss_aux.js makes them SI. "record" is Blueprint/NS_SAVANNAH.md. Sources by PDF page:
 *   SA1  Safety Assessment I 1960      ST  Sea Trials 1962 (SA5 part 1)     RST  Reactor Systems Tests 1962 (SA5 part 2)
 *   FSR  final safety report, rev. V   POS, EFP, EOP, SOP  the ship's procedures     HAER  HAER DC-64 report
 * A gpm here is a gpm of cold water, as her flow nozzles stand in cold lines: 992 kg/m3. Rule 3.4 item 9: only an [estimate] may
 * move, and only with a note here. */
(function (root) {
  'use strict';
  var CONV = { gpm: 6.30902e-5 /* m3/s */, gal: 3.785412e-3, ft3: 0.028316847, ft2: 0.09290304, inch: 0.0254, psi: 6.894757e-3, atm_psi: 14.696, lb: 0.45359237,
    btuhr: 1.055056 / 3600 /* kW */, hp: 0.7457, rho: 992 /* kg/m3, the cold gpm */ };

  /* Where the lines join the primary, by node of nss_loop.js. Connection data, since the letdown side is disputed (spec 5.10). */
  var NODE = {
    letdown: 'port_hot_reactor',          /* [sourced] record 21.2, disputed 28.5 */
    dk_suction: 'port_hot_reactor',       /* [sourced] record 21.2: DK-22, off the letdown line ahead of PP-1V */
    dk_return: 'stbd_cold_reactor',       /* [sourced] record 21.2: DK-24 */
    makeup: 'port_outlet_head',           /* [sourced] record 43.1: SL-121V, loop side. FSR p 115 has both boilers */
    makeup_alt: 'stbd_cold_reactor',      /* [sourced] record 43.1: SL-6V */
    seals: 'dead',                        /* [derived]: 21 drives on the vessel head, record 21.2; the dead volume is mostly the head */
    flush: ['port_pump_leg', 'stbd_pump_leg']    /* [sourced] record 21.5: SL-114V to 117V at the pumps */
  };

  /* ---------------------------------------------------------------- letdown and purification */
  var PP = {
    normal_gpm: 20,                       /* [sourced] FSR p 111 */
    valve_gpm: 45, valve_psi: 1685,       /* [estimate]: PP-7V or 8V wide open at 1,735 psig. One is used to 30, both to 45 (POS PP-21). From 35 after the
                                           * first run: both must pass 60 at 350 F and lower pressure (RST pp 29, 30) */
    bypass_gpm: 200, bypass_psi: 100,     /* [estimate]: PP-6V. 60 gpm at 125 psig (SOP 1101 II) needs about 150. From 150 after the first run */
    /* 20 psi at 20 gpm over all: 50 psig ahead of the beds with 30 in the tank [derived] FSR p 111, 113. The split is [estimate]; it
     * keeps one filter under 25 psi at 30 gpm (POS PP-21). Beds and filters: each as if alone.
     * The pipe's share lies ahead of the beds: behind them it would lift the 60 psig reliefs at the 60 gpm the ship allowed (RST p 30) */
    pipe_psi: 4, bed_psi: 8, filter_psi: 8, at_gpm: 20,
    bypass_share: 0.1,                    /* [estimate]: loss of an open bypass PP-29V, 34V, against one bed or filter */
    relief_psig: 150, relief_full_psi: 15, relief_gpm: 100,   /* PR-4V: set [sourced] FSR p 112; the rest [estimate] */
    low_relief_psig: 60, low_relief_full_psi: 5, low_relief_gpm: 60,    /* PP-61V to 65V, one on each bed's outlet and each filter: set [sourced] FSR p 112, the rest
                                           * [estimate]. The filters' go to the surge tank [sourced]; the beds' go to a filter's flush nozzle and are taken with them [estimate] */
    /* One pair of coolers. Its conductance is [derived] from this point: 44 gpm from 521 F with the 94 gpm and 95 F of cooling
     * water (nss_data_services.js) comes out at 130 F, the most the ship allowed (POS PP-21). It goes with both flows as
     * the rule of nss_data_services.js has it: half the resistance on each side, each as flow^0.8 [estimate]. */
    at: { gpm: 44, in_f: 521, out_f: 130, cw_gpm: 94, cw_f: 95 }, film_exp: 0.8, still: 0.5,    /* still [estimate]: standing shell water, soon boiling, passes heat
                                           * as half the flow would. From 0.25 after the first runs, where the outlet jumped the moment the flow stopped */
    boil_c: 144,                          /* [derived]: as nss_data_services.js, saturation at the cooling header's pressure */
    shell_kg: 280, cells: 12              /* [estimate]: water in the shells of a pair, each 30 in x 21 in (FSR p 111) and two-thirds water */
  };

  /* ---------------------------------------------------------------- seals */
  var SL = {
    charge_gpm: 70,                       /* [sourced] FSR p 114: each, full speed; 35 at half. A volume pump: pressure does not change it */
    charge_eff: 0.85,                     /* [estimate]: water power over shaft power. 70 gpm at 1,800 psi is then 86 of its 100 hp */
    relief_psig: 2250, relief_full_psi: 50,   /* set [sourced] FSR p 114; full open [estimate]; it passes all three pumps */
    boost_psi: 45, boost_droop_psi: 5,    /* [estimate]: booster head at no flow, and what it loses at 140 gpm. "50 psig or more" with 30 in the tank (POS) */
    boost_eff: 0.5,                       /* [estimate] */
    /* Charge pumps without booster [sourced] RST p 33: one at half speed with no tank pressure, two at full with normal pressure. A
     * straight line between [derived] */
    bare_gpm: [35, 140], bare_psig: [0, 30],
    through_gpm: 100, through_psi: 20,    /* [estimate]: booster water through a charge pump standing still. SOP 1101 I fills the plant this way */
    standby_psig: 50,                     /* [sourced] RST p 32: the spare booster starts */
    standby_spill: 0.05,                  /* [estimate]: SL-9V nearly shut works a limit switch that starts the spare charge pump, [sourced] RST p 33 */
    cutoff_in: 5, cutoff_reset_in: 10,    /* boosters trip [derived] spec 10, window 32; reset [estimate] */
    /* 21 seals, about 1 gpm each, half in and half back [sourced] SA1 p 241, FSR p 115 (about 10 and 10) */
    rods: 21, in_gpm: 0.5, out_gpm: 0.5, dp_psi: 60, worn: 1.5,    /* 60 psi [sourced] POS PP-21; worn seals pass 1.5 times [sourced] SA1 p 241 */
    /* Flow as pressure to this power [derived], a bound: EOP 6 D has a broken line pass "something less than 10 gpm per seal"
     * with 1,735 psi across the inner seal; from 0.5 at 60 that means under 0.89. 0.8 gives 7.3 */
    power: 0.8,
    return_trip_psi: 5,                   /* [sourced] SOP 1101: SL-8V shuts; POS PP-21 says 10 */
    spill_gpm: 70, spill_psi: 1770,       /* SL-9V wide open [sourced] RST p 34, cut down from 140; at seal over tank pressure */
    hand_gpm: 150,                        /* [estimate]: SL-60V, round it, same pressure */
    makeup_gpm: 50, makeup_psi: 60,       /* [estimate]: SL-121V or 6V wide open; 10 needed in normal running (FSR p 115) */
    flush_gpm: 2,                         /* [sourced] POS PP-21: 0.5 to 2 each; the top taken as wide open at 60 psi [estimate] */
    cooler_ua_kW_K: 15,                   /* [estimate]: seal water under 120 F, POS */
    break_psig: 1795,                     /* a break in the header is given as its flow at this pressure */
    /* Rods without seal water [sourced] POS PP-21 12c: no withdrawal for 15 min plus the time off, 4 h at most */
    wait_s: 900, wait_most_s: 14400, flow_ok: 0.5    /* flow_ok [estimate]: share of normal seal flow that counts as on */
  };

  /* ---------------------------------------------------------------- surge tank SL-T1 */
  var TANK = {
    ft3: 87, id_ft: 4,                    /* [sourced] FSR p 113. 7.83 gal an inch [derived] */
    heel_ft3: 8.4,                        /* [estimate]: under gauge zero, a 2:1 head. The pumps draw to the bottom of it */
    normal_in: 47,                        /* [estimate] spec 5.10 */
    gas_psig: 30,                         /* [sourced] FSR p 114, hydrogen */
    relief_psig: 100,                     /* [estimate]: SL-10V; the tank is built for 186 (FSR p 113) */
    suction_psi: 3,                       /* [estimate]: with less gas than this over the water's own steam pressure the pumps begin to lose suction */
    vent_s: 600, h2_psi_s: 0.02,          /* [estimate]: WL-34V, time constant; hydrogen bottle open, psi per second at normal level */
    /* Level switches: open at the alarms, 55 and 40 [sourced] record 23.2; both shut at normal level [sourced] RST p 32, 47 [estimate] */
    drain_in: [55, 47], fill_in: [40, 47],
    drain_gpm: 40, drain_psi: 30,         /* [estimate]: PD-32V wide open, by tank pressure */
    temp_f: 115                           /* [estimate]: at the start; it finds its own */
  };

  /* ---------------------------------------------------------------- water from outside */
  var MAKEUP = {
    /* PP-43V, through two block orifices of 2 gpm each [sourced] RST p 30; 270 F, record 38.4. Extra, round them by hand: up to 10 in all (EOP 1) */
    fresh_gpm: 4, extra_gpm: 6, fresh_f: 270,
    pump_gpm: 41, pump_psig: 76,          /* PD-P2 [sourced] RST p 30 */
    pump_shut_psig: 129,                  /* [derived]: 41 at 76 and the 50 gpm of EOP 1 at 50 psig, the beds' normal pressure */
    pump_board: 'A2',                     /* [estimate]: PD-P2 is not in the services' motor list */
    flush_gpm: 30, flush_f: 100           /* filter backflush from condensate [sourced] EOP 1; temperature [estimate] */
  };
  var WASTE = {
    gal: 2000,                            /* each [sourced] ST p 268 */
    start_gal: { 'PD-T2': 1200, 'PD-T3': 200 },    /* [estimate] spec 5.10; at 1,800 the console's 80 in gauge began off its scale */
    temp_f: 100, full_in: 92              /* [estimate]; the high alarm is at 87 in (record 23.2) */
  };

  /* ---------------------------------------------------------------- emergency cooling */
  var DK = {
    pump_gpm: 240, cooler_gpm: 40,        /* [sourced] SA1 p 242: at reactor temperature */
    pump_kW: 11,                          /* [estimate]: DK-P2, 15 hp, all of it into the water */
    rated_btuhr: 4e6, at_f: 500,          /* [sourced] SA1 p 242 */
    sea_gpm: 90, coil_gpm: 100, motor_gpm: 5,    /* [sourced] SA1 p 242 */
    sea_f: 85,                            /* [estimate]: the sea the cooler was rated at, as the cooling water's (FSR p 129). UA is [derived] from these */
    rho_sea: 1025, cp_sea: 3.99,
    makeup_gph: 31,                       /* [sourced] ST p 274, POS DK-48; FSR p 109 */
    spray_share: 0.05,                    /* [estimate]: of the pump's flow through DK-25 to the pressurizer spray, wide open: 12 gpm */
    valve_s: 15                           /* [estimate]: the electric valves */
  };

  /* ---------------------------------------------------------------- soluble poison, all by hand */
  var SP = {
    ft3: 28,                              /* [sourced] FSR p 110 */
    down_in: 8, id_ft: 3,                 /* filled to 8 in under the top [sourced] POS SP-28; width [estimate] */
    hold_f: 200, least_f: 150,            /* [sourced] POS SP-28; EFP SP-28: under 150 it crystallizes */
    most_lb: 400,                         /* [sourced] FSR p 110; POS keeps 175 beside the tank */
    dissolve_s: 300,                      /* [estimate], with the agitator */
    heater_kW: 4, loss_kW_K: 0.015,       /* [estimate] */
    g_per_kg_pct: 0.3,                    /* [sourced] SA1 p 243: holds down 1 % dk */
    /* g of boric acid that 100 g of water dissolve, by C: handbook of chemistry, not a ship number */
    dissolves: [[20, 4.7], [40, 8.1], [60, 13.0], [80, 19.1], [100, 27.5]],
    primary_kg: 29300                     /* [derived]: 1,270 + 62 ft3 at 508 F, when the caller gives no mass */
  };

  /* ---------------------------------------------------------------- rod oil */
  var OIL = {
    pump_gpm: 6.9, set_psig: 3075,        /* [sourced] HAER p 10; POS CRD-86. The pump holds its set pressure itself */
    standby_psig: 2900,                   /* [derived]: the spare starts itself on a pump trip "or" on the 2,900 psig alarm (EFP CRD-86 D) */
    rods: ['A1', 'A2', 'A3', 'A4', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'D4', 'E1', 'E2', 'E3', 'E4', 'X1'],
    header_gal: 10, precharge_psig: 2000, /* [estimate]: the pump units' own accumulators. No size in hand */
    use_gpm: 1.5,                         /* [estimate]: leakage and balance oil. With both above: 3,075 to 2,700 in about 40 s with no pump */
    stroke_gal: 0.4,                      /* [estimate]: one rod's stroke */
    after_stroke: 0.6,                    /* [estimate]: gas pressure left after it, as a share */
    refill_gpm: 0.6,                      /* [estimate]: most into one rod's accumulator */
    hold_s: 43200,                        /* [estimate]: a rod's check valve lets one stroke by in this time once the header is down. From 2 h after the first
                                           * run, where the rods lost their scram in 6 min; now 36 */
    can_scram_psig: 2000,                 /* [estimate]: less than this in its accumulator and a rod does not go in at full speed */
    tank_in: 16, trip_in: 5, gal_in: 8,   /* [estimate]: oil level, low level trip, 200 gal tank (ST p 106). Alarm 10 in (record 23.2) */
    fan_s: 3600                           /* [sourced] record 27.4, "about an hour": motors hot with fan A-105-1 stopped, then they trip */
  };

  /* ---------------------------------------------------------------- valves: s to stroke; air: where it goes without air
   * (nss_data_services.js AIR_VALVES, EOP 4 D); iso: shut by containment isolation [sourced] EOP 7; iso_s: slower then.
   * Strokes are [estimate]; "PP-7V closes slowly as air bleeds off" is [sourced] EOP 7. No air entry: by hand or electric. */
  var VALVES = {
    'PP-1V': { s: 5, air: 'shut', iso: 1 }, 'PP-3V': { s: 5, air: 'shut', iso: 1 }, 'PP-2V': { s: 5, air: 'shut', iso: 1 }, 'PP-4V': { s: 5, air: 'shut', iso: 1 },
    'PP-6V': { s: 10, air: 'shut', iso: 1 }, 'PP-7V': { s: 10, air: 'shut', iso: 1, iso_s: 60 }, 'PP-8V': { s: 10, air: 'shut', iso: 1, iso_s: 60 },
    'PP-57V': { s: 5, air: 'shut', iso: 1 }, 'CW-39V': { s: 10, air: 'open' },
    'PP-11V': { s: 5, air: 'shut' }, 'PP-12V': { s: 5, air: 'shut' }, 'PP-13V': { s: 5, air: 'shut' }, 'PP-29V': { s: 5, air: 'open' },
    'PP-30V': { s: 5, air: 'shut' }, 'PP-31V': { s: 5, air: 'shut' }, 'PP-34V': { s: 5, air: 'open' },
    'SL-8V': { s: 5, air: 'shut', iso: 1 }, 'SL-9V': { s: 10, air: 'shut' }, 'SL-121V': { s: 10, air: 'shut' }, 'SL-6V': { s: 10, air: 'shut' },
    'SL-60V': { s: 20 }, 'SL-113V': { s: 20 }, 'PP-43V': { s: 5, air: 'shut' }, 'PD-32V': { s: 5, air: 'shut' }, 'PD-35V': { s: 5 }, 'WL-34V': { s: 5, air: 'shut' },
    'DK-4V': { s: 15, el: 1 }, 'DK-21V': { s: 15, el: 1 }, 'DK-32V': { s: 15, el: 1 }, 'DK-19V': { s: 15, el: 1 }, 'DK-20V': { s: 15, el: 1 },
    'DK-17V': { s: 5 }, 'DK-25V': { s: 20 }, 'SP-3V': { s: 5 }
  };
  /* What the emergency cooling button opens [sourced] EOP 2, record 17.6 */
  var DK_OPENS = ['DK-4V', 'DK-19V', 'DK-20V', 'DK-21V', 'DK-32V'];
  /* Normal positions [sourced] record 21.4, 21.5, POS PP-21 and DK-48. The throttled ones are found by setFor() */
  var NORMAL = { 'PP-1V': 1, 'PP-3V': 1, 'PP-57V': 1, 'PP-12V': 1, 'PP-31V': 1, 'CW-39V': 1, 'SL-8V': 1, 'PP-43V': 'auto', 'PD-32V': 0, 'PD-35V': 1 };
  /* Switches these systems need in nss_services.js beside its own sea lineup */
  var SWITCHES = { 'DK-P1': 'auto', 'DK-P2': 'auto', 'DK-P3': 'off' };

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.aux = { CONV: CONV, NODE: NODE, PP: PP, SL: SL, TANK: TANK, MAKEUP: MAKEUP, WASTE: WASTE, DK: DK, SP: SP, OIL: OIL, VALVES: VALVES,
    DK_OPENS: DK_OPENS, NORMAL: NORMAL, SWITCHES: SWITCHES };
})(typeof globalThis !== 'undefined' ? globalThis : this);
