/* nss_data_services.js: the numbers of the NS Savannah's electric plant, cooling water and control air. NSS_ENGINE_SPEC 5.9, 5.10.
 * Values are in the source's units; the modules make them SI. "record" is Blueprint/NS_SAVANNAH.md. Sources by PDF page:
 *   SA1  Safety Assessment I 1960          SA4  Safety Assessment IV 1960      ST   Sea Trials 1962 (SA5 part 1)
 *   RST  Reactor Systems Tests 1962        FSR  final safety report, rev. VIII ED, CA, CW, EOP  the ship's procedures
 *   FIG  SA1 Figure 70, the one-line diagram, PDF pp 419 and 420, read on the picture
 * Rule 3.4 item 9: only an [estimate] may move, and only with a note here. */
(function (root) {
  'use strict';

  var CONV = { gpm: 6.30902e-5 /* m3/s */, ft3: 0.028316847, inch: 0.0254, psi: 6.894757e-3, atm_psi: 14.696, btuhr: 1.055056 / 3600 /* kW */,
    hp: 0.7457, cfm: 0.028316847 / 60 /* m3/s of free air */, air: 1.2 /* kg/m3, free air */ };

  /* ---------------------------------------------------------------- electric */
  var TICK_S = 0.1;              /* [ruled] 3.4: protection acts every 0.1 s. All switching and all books run on this one grid */

  var VOLTS = {
    bus: 450,                    /* [sourced] ED-52 */
    vital: 117, final: 120, dc: 125,   /* [sourced] ED-52; FIG; FSR p 99 */
    contactor_in: 380, contactor_out: 292,   /* [estimate]: a starter holds down to 65 % and pulls in at 85 % */
    power_factor: 0.80           /* [estimate] 5.9 */
  };

  var GENERATORS = {
    tg: { kW: 1500, overload: 1.25, overload_s: 7200,        /* [sourced] SA1 p 378 */
      full_psig: 430,            /* [derived]: makes 125 % at the main turbine's design throttle pressure (record 15.4; same steam range, ST p 123) */
      least_psig: 50,            /* [estimate]: below this it gives nothing */
      most: 1.5,                 /* [estimate]: valves wide open at high steam pressure */
      steam_lb_kWh: 20.5,        /* [derived]: at rating; with the no-load flow below, 15 % of 307,400 lb/hr (5.9) at the 2,169 kW of sea load */
      noload_share: 0.10,        /* [estimate]: of the flow at rating, taken when turning unloaded */
      runup_s: 120, coast_s: 60, /* [estimate] */
      motoring_kW: 75 },         /* [estimate]: 5 %, what it draws from the bus when its steam is gone */
    dg: { kW: 750, most: 1.30,   /* [sourced] SA1 p 378; most [estimate]: tested at 125 % (RST p 66), governor stop just above */
      dead_bus_s: 10,            /* [sourced] RST p 66, measured: start signal to first breaker, dead bus. SA1 p 378 also says 10 */
      live_bus_s: 60,            /* [sourced] RST p 66, measured: "approximately 1 minute with the main bus energized". Papers: 10 to 15 s */
      second_s: 5,               /* [estimate]: "almost immediately after the first" (SA4 p 71) */
      least_start_psig: 100 },   /* [estimate]: start air below this does not turn it over */
    edg: { kW: 300, most: 1.30,  /* [sourced] SA1 p 379; most [estimate], tested at 125 % for two hours (RST p 67) */
      ready_s: 5 },              /* [sourced] RST p 67, measured, start signal to switchboard alive */
    shore: { kW: 500, most: 1.25 }   /* 625 kVA, 800 A [sourced] ST p 135, at 0.8 power factor; most [estimate] */
  };

  /* Relays, as data (HR3). Volts are bus volts. */
  var RELAY = {
    under_V: 380, under_s: 0.3,          /* [sourced] SA1 p 379 for the emergency diesel; used for every undervoltage relay [estimate]; time [estimate] */
    over_share: 1.25, over_s: 2,         /* turbine generator overcurrent signal: starts diesels, sheds. Set at the overload rating [estimate] */
    trip_share: 1.25, trip_sum: 2.5,     /* [estimate]: breaker opens when the excess over 125 %, summed over time, passes 2.5: 150 % for 10 s */
    reverse_s: 2,                        /* [estimate] */
    exhaust_trip_psig: -5,               /* the back pressure trip is [sourced] SA1 p 378, its set point is not: about 20 in Hg of vacuum gone [estimate] */
    starter_V: 380, starter_s: 1,        /* [estimate]: undervoltage release of the starters that wait for a hand: primary pumps at full speed
                                          * (NO_RESTART) and small propulsion auxiliaries (BLOCKS, restart: false). Slower than the relays that call
                                          * the diesels, faster than a diesel's overload trip, so a stalling diesel loses these, not the ship */
    transfer_s: 0.3, return_s: 5,        /* [estimate]: transfer switches; no times in hand */
    final_down_V: 98, final_up_V: 114    /* [sourced] record 43.2 */
  };
  /* What starts both diesels and drops the loads that are not vital [sourced] SA4 pp 69, 70; press kit pp 24 to 26.
   * Low oil pressure and overspeed trip the turbine, so they come in as a trip. Each acts for either machine or section by itself. */
  var SIGNALS = { tg_trip: true, tg_overcurrent: true, tg_reverse: true, scram: true, undervoltage: true };

  /* Sensors of the devices that belong to a machine or a board: relays, transfer switches, automatic start switches, CW-29V [ruled]
   * 3.4 item 8, 2026-12-30. Each device sees its own sensor, never the truth. Sound sensors read true. fault(st, 'sense:<name>', how):
   * 'stuck' holds what it read then, 'high' and 'low' are the ends of its scale, 'dead' gives nothing and the device does nothing, a
   * number is read as it stands, false mends it. Scales [estimate]. Units: V; share of rated current; psig. */
  var SENSORS = { volts: [0, 600], amps: [0, 3], power: [-1, 1], final: [0, 150], start_air: [0, 300], control_air: [0, 150], water: [0, 100], exhaust: [-14.7, 30] };

  /* Boards and their two feeds, first the normal one [sourced] FIG, traced on the picture. 1, 2: main sections (1 starboard, 2 port:
   * SA1 p 381). E: emergency switchboard. auto: transfer switch works by itself; false: by hand (record 27.3). */
  var BOARDS = {
    S1: { feed: [1] }, S2: { feed: [2] },
    A1: { feed: [1, 2], auto: true }, A2: { feed: [2, 1], auto: true },
    C1: { feed: [2, 1], auto: true }, C2: { feed: [1, 2], auto: true },   /* crossed: C1 is normally on section 2 */
    RD: { feed: [2, 1], auto: true },                    /* rod drive oil pumps */
    V3: { feed: [2, 1], auto: true },                    /* 120 V three phase bus */
    LF: { feed: [1, 2], auto: true }, LA: { feed: [2, 1], auto: true },   /* lighting centers, [sourced] FSR p 105 */
    D1: { feed: [1, 'E'], auto: true }, D2: { feed: [2, 'E'], auto: true },
    F2: { feed: [2, 1], auto: false },                   /* fan board B-109-2: bus 2, bus 1, by hand [sourced] FSR p 105 */
    EM: { feed: ['E'] }
  };

  /* Motors. hp [sourced] FIG unless marked. Power drawn is hp x 0.7457 / efficiency: the pumps in hand need about their
   * nameplate (675 gpm at 65 psi is 26 hp of water, 40 hp motor). restart: closes again by itself when power returns. */
  var EFF = 0.90;                /* [estimate] */
  var MOTORS = {
    /* primary pumps: kW [derived] 5.9. The two windings hang on different boards */
    'PS-P1': { full: 'S1', half: 'D1', kW: 200, kW_half: 25 }, 'PS-P3': { full: 'S1', half: 'D1', kW: 200, kW_half: 25 },
    'PS-P2': { full: 'S2', half: 'D2', kW: 200, kW_half: 25 }, 'PS-P4': { full: 'S2', half: 'D2', kW: 200, kW_half: 25 },
    'CW-P1': { board: 'A1', hp: 25 }, 'CW-P2': { board: 'A2', hp: 25 },          /* sea water */
    'CW-P3': { board: 'A1', hp: 40 }, 'CW-P4': { board: 'A2', hp: 40 },          /* fresh water */
    'NI-P1': { board: 'A1', hp: 20 }, 'NI-P2': { board: 'A2', hp: 20 },          /* control air */
    'SA-P1': { board: 'A1', hp: 25 }, 'SA-P2': { board: 'A2', hp: 25 },          /* diesel starting and ship's service air; tags are ours */
    'SL-P4': { board: 'A1', hp: 10 }, 'SL-P5': { board: 'A2', hp: 10 },          /* seal booster */
    'SL-P1': { board: 'A1', hp: 100, hp_half: 50 }, 'SL-P2': { board: 'A2', hp: 100, hp_half: 50 }, 'SL-P3': { board: 'A2', hp: 100, hp_half: 50 },
    'COND-1': { board: 'C1', hp: 40 }, 'COND-2': { board: 'C2', hp: 40 }, 'PFP': { board: 'C2', hp: 100 },   /* condensate; port feed pump */
    'LO-1': { board: 'C1', hp: 40 }, 'LO-2': { board: 'C2', hp: 40 }, 'MCP': { board: 'C1', hp: 150 },       /* turbine oil; main circulating */
    'ACP-1': { board: 'C1', hp: 20 }, 'ACP-2': { board: 'C2', hp: 20 },          /* auxiliary circulating */
    /* salt water service: 950 gpm at 35 psi, 25 hp [sourced] ST p 242. Boards [estimate]: they are not on FIG (all three sheets read as
     * pictures) nor in the panel list of FSR p 105. One on each section, no transfer: a section lost takes its pump, and the ship's
     * air compressors stay without water until the other is started (read().no_cooling) */
    'SW-1': { board: 'S1', hp: 25 }, 'SW-2': { board: 'S2', hp: 25 },
    'RH-1': { board: 'RD', hp: 20 }, 'RH-2': { board: 'RD', hp: 20 }, 'RH-3': { board: 'RD', hp: 20 },       /* rod drive oil */
    'CC-P1': { board: 'D1', hp: 7.5 }, 'CC-P2': { board: 'D2', hp: 7.5 },        /* containment fans */
    'DK-P1': { board: 'D2', hp: 7.5 }, 'DK-P2': { board: 'D2', hp: 15 }, 'DK-P3': { board: 'D1', hp: 3 },    /* DK-P2 on D2: the 1965 page wins, record 27.3; FIG has D1 */
    'RS-P1': { board: 'D2', hp: 5 }, 'A-105-1': { board: 'F2', hp: 5 }           /* boards [sourced] record 27.3; hp [estimate] */
  };
  /* The full speed primary pump breakers stay open after a loss of power until the operator works the switch again [estimate]:
   * otherwise 800 kW falls on the first diesel, and a pump would start past its interlocks. They also let go when the volts sag
   * (RELAY.starter_V, starter_s). The half speed windings, 25 kW each, do not. All other switches hold their place
   * (EOP 2 C1 has the operator turn the seal pumps off so that they do not start again). */
  var NO_RESTART = { 'PS-P1': true, 'PS-P2': true, 'PS-P3': true, 'PS-P4': true };

  /* Pressurizer heaters, kW [sourced] FIG; 1 and 2 as in 1965 (record 27.3), crossed on FIG. */
  var HEATERS = { 1: { board: 'D2', kW: 16.7 }, 2: { board: 'D1', kW: 16.7 }, 3: { board: 'A2', kW: 33.4 }, 4: { board: 'A1', kW: 56 },
    '5A': { board: 'A1', kW: 50 }, '5B': { board: 'A1', kW: 50 } };

  /* Loads that are not motors above. The totals are the sea column of SA1 Table VII, p 382 [sourced]; how each line is cut up is
   * [estimate], to leave each line's total right. shed: not vital. 336 = 2,169 at sea less the 1,833 left after one generator is
   * lost and the loads have dropped, SA4 p 70 [derived].
   * restart: false: its starters drop out with the volts and wait for a hand (order machinery_1, _2: on | off). SA1 p 378: either diesel
   * alone is enough for decay heat and essential services. p 384 lists what the diesels are for: primary pumps, containment fans, heaters,
   * charge pumps, rod drive oil, both cooling loops. These auxiliaries are not on it, and most serve the engine, which is stopped. That
   * they wait for a hand is [estimate]. General lighting is not on the list either, but its two centers move by themselves to the live
   * section (FSR p 105), so it is taken to stay on. */
  var BLOCKS = {
    nonvital_1: { board: 'S1', kW: 168, shed: true }, nonvital_2: { board: 'S2', kW: 168, shed: true },
    light_fwd: { board: 'LF', kW: 69.5 }, light_aft: { board: 'LA', kW: 69.5 },
    hotel_1: { board: 'S1', kW: 7.9 }, hotel_2: { board: 'S2', kW: 7.9 },
    machinery_1: { board: 'S1', kW: 119.2, restart: false }, machinery_2: { board: 'S2', kW: 119.2, restart: false },    /* drain, gland and other small propulsion auxiliaries */
    rod_cubicle: { board: 'V3', kW: 23 },                /* 120 V, not vital: "C" bus */
    emergency: { board: 'EM', kW: 7 }                    /* emergency power and light 67 kW; 60 of it is on the final bus, below */
  };

  /* Two batteries, not one. VITAL: the instrument battery behind the motor generator sets. FINAL: the ship's emergency battery. */
  var VITAL = {
    acdc_kW: 40, dcac_kW: 25,    /* [sourced] ST p 135; each set carries it all */
    ac_load_kW: 15, dc_load_kW: 5, eff: 0.85,   /* [estimate] */
    battery_s: 3600,             /* [sourced] ED-52: must carry its load for one hour. Capacity is that load times that hour [derived] */
    empty_V: 112,                /* [sourced] ED-52 F1 */
    charge_kW: 10, charge_eff: 0.8   /* [estimate] */
  };
  var FINAL = {
    load_kW: 60,                 /* [derived]: 500 A at 120 V for 30 min [sourced] SA1 p 380; close to the 67 kW of emergency light and talk */
    battery_kWh: 30,             /* [derived] the same */
    charge_kW: 7.5, charge_eff: 0.8   /* rectifiers [sourced] FIG; efficiency [estimate] */
  };
  var TAKE_HOME = { kW: 716 };   /* [sourced] record, ST IV-20: 8.2 knots at 38 rpm. Motor 750 hp */
  /* ED-52 A4, POS ED-52: under this much capacity, shut down and cut load. A rule for the operator, never a trip. */
  var LEAST_KW = 1500;

  /* ---------------------------------------------------------------- cooling water */
  var CW = {
    fresh_gpm: 675, fresh_psi: 65, suction_psig: 15,     /* [sourced] FSR p 128 */
    shutoff_psi: 80,             /* [estimate]: no pump curve in hand */
    sea_gpm: 1491,               /* [sourced] FSR p 128 */
    set_psig: 50,                /* [estimate]: CW-29V, between the alarms at 25 and 60; the compressors' branch valve holds 45 (FSR p 131) */
    fixed_psi: 10, valve_open_psi: 5,    /* [estimate]: cooler and strainer; CW-29V wide open; at rated flow */
    /* [sourced] FSR p 129: fresh 143 to 95 F, sea 85 to 106 F. The conductance follows from these four and the fresh flow [derived].
     * They make 16.0 million Btu/hr. SA1 p 245 prints 6.02, which does not fit its own temperatures: RST p 37 measured 11 with "at
     * least 5" to spare, so 16.02 with a digit lost. */
    design_F: { hot_in: 143, hot_out: 95, sea_in: 85, sea_out: 106 },
    film_exp: 0.8,               /* [estimate]: half the resistance on each side, each as flow^0.8 */
    water_gal: 1500,             /* [estimate]: all water in the loop outside the tank */
    tank_ft3: 26.7,              /* [sourced] FSR p 131 */
    tank_ft2: 10, normal_in: 10, /* [estimate]: midway between the alarms at 19 and 1 in */
    makeup_gpm: 20,              /* [estimate]: float valve CW-90V, fed by the condensate pumps (FSR p 131) */
    normal_btuhr: 6.0e6,         /* [sourced] RST p 37: normal load, "about" */
    cp: 4.18, cp_sea: 3.99, rho: 992, rho_sea: 1025,     /* water, kJ/kg-K and kg/m3 */
    ok_c: 60,                    /* [estimate]: water hotter than this cools nothing here */
    ok_share: 0.25,              /* [estimate]: of its normal flow, the least that still counts as cooling; the primary pumps have their own */
    boil_c: 144,                 /* [derived]: saturation at the header's pressure. A cooler takes no more heat than brings its water there */
    two_sea_share: 1.4,          /* [estimate]: sea flow with both pumps on, against one */
    extra_makeup: 3,             /* [estimate]: CW-159V, 87V, 157V all open (CW-47 E1), times the float valve */
    sea_c: 15.6                  /* [estimate]: 60 F when no sea temperature is given */
  };
  /* Coolers on the header. gpm at the set pressure and kW at sea. inside: its return valve is one of the containment isolation
   * valves, "air to open" [sourced] FSR p 63 (CW-209V: p 62), so it shuts on isolation and without air. Flows are [estimate] unless marked; they
   * add up to 675. Heats are defaults, used until the module that owns the cooler gives its own. */
  var COOLERS = {
    'PS-P1': { gpm: 30, kW: 30, inside: 'CW-207V' }, 'PS-P2': { gpm: 30, kW: 30, inside: 'CW-208V' },   /* needs 23, alarm 25 [sourced] record 18.3, 23.2 */
    'PS-P3': { gpm: 30, kW: 30, inside: 'CW-209V' }, 'PS-P4': { gpm: 30, kW: 30, inside: 'CW-210V' },   /* kW [estimate]: 15 % motor loss */
    letdown: { gpm: 94, kW: 1200, inside: 'CW-201V' },     /* [derived]: at 45 gpm of letdown the water just boils (record 18); 1.2 MW at 20, 5.10 */
    shield: { gpm: 60, kW: 88, inside: 'CW-203V' },
    contain_1: { gpm: 60, kW: 70, inside: 'CW-205V' }, contain_2: { gpm: 60, kW: 70, inside: 'CW-206V' },   /* 477,000 Btu/hr for the pair [sourced] FSR p 132 */
    seal: { gpm: 100, kW: 150 }, air: { gpm: 20, kW: 17 }, rod_oil: { gpm: 30, kW: 17 }, small: { gpm: 131, kW: 26 }
  };
  /* Pumps without cooling water, s [sourced] record 28.2: Allis-Chalmers. half: at half speed */
  var PUMP_CLOCK = { least_gpm: 23, full_s: 900, half_s: 1800 };      /* at the end the pump seizes: spec 4.4, the limits [sourced], seizing [estimate] */

  /* ---------------------------------------------------------------- air */
  var AIR = {
    ctl_ft3: 12, ctl_cfm: 80,                            /* [sourced] SA1 p 425: one receiver, each compressor */
    /* pressure switches, psig: hand load, unload; auto start, stop [sourced] CA-SSA-85 */
    ctl_hand: [90, 100], ctl_auto: [80, 100],
    /* Use: [derived], a fit: 95 psig down to 20 in 3.5 min, the middle of EOP 5's "3 to 4 minutes" */
    ctl_use_cfm: 17.5, use_falls_psig: 30,               /* below 30 the users take less, in proportion */
    reg_valves_psig: 40, reg_gauges_psig: 30,            /* [sourced] record 41.6 */
    gauge_full_psig: 20, gauge_zero_psig: 3,             /* [estimate]: 3 to 15 psi signals need about 20 of supply */
    valve_free_psig: 20, valve_gone_psig: 10,            /* [estimate]: spring starts to move, and has moved, the valve */
    uncooled_s: 600,                                     /* [estimate] 5.10: a compressor running without cooling water, all told; the count goes back only with water on */
    unloaded_share: 0.30,                                /* [estimate]: motor power when running unloaded */
    tie_cfm: 80,                                         /* [estimate]: NI-8V, by hand */
    leak_ref_psig: 100,
    ctl_relief_psig: 120, ship_relief_psig: 275,         /* [estimate]: relief valves, 10 to 20 % over the top of the working range; needed when a switch fails */
    /* ship's service air [sourced] SA1 p 425: 113 ft3 in three bottles at 250; one bottle serves the ship since 1962 (RST p 66) */
    start_ft3: 113 * 2 / 3, ship_cfm: 70,
    ship_ft3: 113 / 3 + 35 * 100 / 250,                  /* [derived]: that bottle, and the 35 ft3 service tank at 100 psi counted as bottle at 250 */
    ship_hand: [230, 250], ship_auto: [235, 250],        /* [sourced] CA-SSA-85, as printed, though odd: the spare starts first */
    ship_use_cfm: 10,                                    /* [estimate] */
    ship_reg_psig: 100,                                  /* [sourced] ST p 126 (SA1 says 125) */
    /* Twelve starts from the two bottles without recharging [sourced] RST p 66; taken as 250 down to the alarm at 150 [derived] */
    starts: 12, start_from_psig: 250, start_to_psig: 150
  };
  /* Where a valve goes without air [sourced] EOP 4 D. Every other air valve shuts. */
  var AIR_VALVES = { open: ['CW-29V', 'CW-39V', 'CW-129V', 'PP-29V', 'PP-34V', 'NI-5V', 'NI-7V', 'FEED_PUMP_SPEED'],
    /* those EOP 4 B10 has the operator shut by button, since they "may not close" */
    may_stay: ['PP-1V', 'PP-2V', 'PP-3V', 'PP-4V', 'SA-1V', 'SA-4V', 'WL-1V'] };

  /* The windows these systems feed, for the control layer [sourced] record 23.2. Not used by the engine. */
  var ALARMS = { pump_cw_gpm: 25, cw_tank_in: [1, 19], cw_psig: [25, 60], cw_out_F: 100, cw_in_F: 200, control_air_psig: 70, start_air_psig: 150 };

  /* Lineup at sea [sourced] ED-52, CA-SSA-85, 5.10; which of a pair runs is [estimate]. */
  var SEA = { 'PS-P1': 'full', 'PS-P2': 'full', 'PS-P3': 'full', 'PS-P4': 'full', 'CW-P1': 'on', 'CW-P3': 'on', 'NI-P1': 'on', 'NI-P2': 'auto',
    'SA-P1': 'on', 'SA-P2': 'auto', 'SL-P4': 'on', 'SL-P5': 'auto', 'SL-P1': 'half', 'SL-P2': 'half', 'SL-P3': 'auto', 'COND-1': 'on',
    'LO-1': 'on', 'LO-2': 'auto', 'ACP-1': 'on', 'SW-1': 'on', 'RH-1': 'on', 'RH-2': 'auto', 'CC-P1': 'on', 'RS-P1': 'on', 'A-105-1': 'on' };

  root.RD = root.RD || {};
  root.RD.nss = root.RD.nss || {};
  root.RD.nss.data = root.RD.nss.data || {};
  root.RD.nss.data.services = {
    CONV: CONV, TICK_S: TICK_S, VOLTS: VOLTS, GENERATORS: GENERATORS, RELAY: RELAY, SIGNALS: SIGNALS, SENSORS: SENSORS, BOARDS: BOARDS, EFF: EFF, MOTORS: MOTORS,
    NO_RESTART: NO_RESTART, HEATERS: HEATERS, BLOCKS: BLOCKS, VITAL: VITAL, FINAL: FINAL, TAKE_HOME: TAKE_HOME, LEAST_KW: LEAST_KW,
    CW: CW, COOLERS: COOLERS, PUMP_CLOCK: PUMP_CLOCK, AIR: AIR, AIR_VALVES: AIR_VALVES, ALARMS: ALARMS, SEA: SEA,
    psig: function (p) { return (p + CONV.atm_psi) * CONV.psi; },   /* psig -> MPa */
    toPsig: function (P) { return P / CONV.psi - CONV.atm_psi; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
