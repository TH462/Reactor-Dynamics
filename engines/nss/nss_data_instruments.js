/* nss_data_instruments.js: gauges and alarm switches of the NS Savannah. NSS_ENGINE_SPEC 9; NSS_PANEL_SPEC 5, 6.2, 6.2a.
 * CHANNELS: sees (a name in truth() of nss_instruments.js, the channel's own name if left out), low, high (the scale), air true: pneumatic,
 *   lag_s, square: the lag is on the pressure difference. Scales and kinds are the panel spec's, with its tags; the rest [estimate].
 * WINDOWS: number, channel, dir 1 high / -1 low, set, back (how far it must return [estimate]). A window goes by its channel, air and
 *   all. Low alarms on pneumatic channels are the thirteen of EOP 4 [sourced] record 20.4 and no other. STATUS: windows that show a state. */
(function (root) {
  'use strict';
  var T = 20, S = 3;                                       /* s [sourced] 1260: temperature for indication; steam flow */
  var CH = {
    /* primary */
    tavg_port_f: { low: 450, high: 550, lag_s: T }, tavg_stbd_f: { low: 450, high: 550, lag_s: T }, tavg_plant_f: { low: 450, high: 550, lag_s: T },
    outlet_port_f: { low: 0, high: 600, lag_s: T }, outlet_stbd_f: { low: 0, high: 600, lag_s: T }, cold_port_f: { low: 0, high: 600, lag_s: T }, cold_stbd_f: { low: 0, high: 600, lag_s: T },
    dt_port_f: { low: 0, high: 50, lag_s: T }, dt_stbd_f: { low: 0, high: 50, lag_s: T },
    pzr_wide_psig: { sees: 'pzr_psig', low: 1400, high: 2400, air: true }, pzr_narrow_psig: { sees: 'pzr_psig', low: 1650, high: 1850, air: true }, pzr_recorder_psig: { sees: 'pzr_psig', low: 0, high: 2400 },
    outlet_psig: { sees: 'pzr_psig', low: 0, high: 2000, air: true }, outlet_switch_psig: { sees: 'pzr_psig', low: 0, high: 2500 },
    pzr_level_in: { low: 0, high: 75, air: true }, pzr_level_recorder_in: { sees: 'pzr_level_in', low: 0, high: 75 }, pzr_f: { low: 0, high: 660, lag_s: T }, surge_f: { low: 68, high: 650, lag_s: T },
    flow_port_pct: { low: 0, high: 125, air: true, lag_s: 1.6, square: true }, flow_stbd_pct: { low: 0, high: 125, air: true, lag_s: 1.6, square: true },
    flow_port_recorder_pct: { sees: 'flow_port_pct', low: 0, high: 125, lag_s: 1.6, square: true }, flow_stbd_recorder_pct: { sees: 'flow_stbd_pct', low: 0, high: 125, lag_s: 1.6, square: true },
    amps_p1: { low: 0, high: 600 }, amps_p2: { low: 0, high: 600 }, amps_p3: { low: 0, high: 600 }, amps_p4: { low: 0, high: 600 },
    /* boilers and steam */
    drum_level_port_in: { low: -15, high: 15, air: true }, drum_level_stbd_in: { low: -15, high: 15, air: true }, drum_recorder_port_in: { sees: 'drum_level_port_in', low: -15, high: 15 }, drum_recorder_stbd_in: { sees: 'drum_level_stbd_in', low: -15, high: 15 },
    drum_port_psig: { low: 0, high: 1000, air: true }, drum_stbd_psig: { low: 0, high: 1000, air: true }, drum_switch_port_psig: { sees: 'drum_port_psig', low: 0, high: 1000 }, drum_switch_stbd_psig: { sees: 'drum_stbd_psig', low: 0, high: 1000 },
    steam_port_klb: { low: 0, high: 160, air: true, lag_s: S }, steam_stbd_klb: { low: 0, high: 160, air: true, lag_s: S }, feed_port_klb: { low: 0, high: 160, air: true, lag_s: S }, feed_stbd_klb: { low: 0, high: 160, air: true, lag_s: S },
    steam_total_klb: { low: 0, high: 320, air: true, lag_s: S }, main_steam_psig: { low: 0, high: 1000, air: true }, main_steam_switch_psig: { sees: 'main_steam_psig', low: 0, high: 1000 },
    da_level_in: { low: 0, high: 120, air: true }, da_psig: { low: 0, high: 60, air: true }, da_out_f: { low: 0, high: 500, air: true, lag_s: T }, feed_f: { low: 0, high: 500, air: true, lag_s: T }, feed_psig: { low: 0, high: 1000, air: true },
    vacuum_inhg: { low: 0, high: 30, air: true }, turbine_exhaust_psig: { low: -15, high: 15 }, tg1_vacuum_inhg: { low: 0, high: 30 }, tg2_vacuum_inhg: { low: 0, high: 30 }, tg1_exhaust_psig: { low: -15, high: 15 }, tg2_exhaust_psig: { low: -15, high: 15 },
    shaft_rpm: { low: -120, high: 120 }, ship_knots: { low: -12, high: 25 }, throttle_ahead_pct: { low: 0, high: 100 }, throttle_astern_pct: { low: 0, high: 100 }, dump_pct: { low: 0, high: 100 },
    hotwell_in: { low: 0, high: 40, air: true }, condensate_psig: { low: 0, high: 200, air: true }, port_feed_psig: { low: 0, high: 1500, air: true }, hp_exhaust_psig: { low: 0, high: 100, air: true }, sea_f: { low: 0, high: 160, air: true, lag_s: T },
    makeup_pump_gpm: { low: 0, high: 50, air: true }, filter_gpm: { low: 0, high: 60, air: true }, shore_a: { low: 0, high: 1000 },
    /* electrical */
    tg1_kw: { low: 0, high: 3000 }, tg2_kw: { low: 0, high: 3000 }, dg1_kw: { low: 0, high: 1500 }, dg2_kw: { low: 0, high: 1500 }, bus1_v: { low: 0, high: 600 }, bus2_v: { low: 0, high: 600 },
    /* letdown, seals, cooling water */
    letdown_gpm: { low: 0, high: 60, air: true }, letdown_f: { low: 0, high: 200, air: true, lag_s: T }, letdown_switch_f: { sees: 'letdown_f', low: 0, high: 300, lag_s: T }, letdown_high_gpm: { sees: 'letdown_gpm', low: 0, high: 60 }, letdown_psig: { low: 0, high: 200, air: true }, letdown_switch_psig: { sees: 'letdown_psig', low: 0, high: 200 },
    filter_dp_psi: { low: 0, high: 30, air: true }, filter_switch_psi: { sees: 'filter_dp_psi', low: 0, high: 60 },
    seal_tank_in: { low: 0, high: 70, air: true }, seal_tank_switch_in: { sees: 'seal_tank_in', low: 0, high: 70 }, seal_tank_psig: { low: 0, high: 200, air: true }, seal_tank_switch_psig: { sees: 'seal_tank_psig', low: 0, high: 200 }, seal_tank_f: { low: 0, high: 200, air: true, lag_s: T }, seal_tank_switch_f: { sees: 'seal_tank_f', low: 0, high: 250, lag_s: T },
    booster_psig: { low: 0, high: 150, air: true }, charge_psig: { low: 0, high: 2500, air: true }, seal_dp_psi: { low: 0, high: 200, air: true }, seal_in_gpm: { low: 0, high: 75, air: true }, seal_back_gpm: { low: 0, high: 175, air: true }, seal_in_switch_gpm: { sees: 'seal_in_gpm', low: 0, high: 250 }, seal_back_switch_gpm: { sees: 'seal_back_gpm', low: 0, high: 250 },
    cw_psig: { low: 0, high: 100, air: true }, cw_switch_psig: { sees: 'cw_psig', low: 0, high: 150 }, cw_gpm: { low: 0, high: 700, air: true }, cw_out_f: { low: 0, high: 200, lag_s: T }, cw_in_f: { low: 0, high: 400, lag_s: T }, cw_tank_in: { low: 0, high: 24 },
    cw_p1_gpm: { low: 0, high: 60 }, cw_p2_gpm: { low: 0, high: 60 }, cw_p3_gpm: { low: 0, high: 60 }, cw_p4_gpm: { low: 0, high: 60 },
    quench_in: { low: 0, high: 40, air: true }, quench_switch_in: { sees: 'quench_in', low: 0, high: 60 }, quench_psig: { low: 0, high: 100, air: true }, quench_switch_psig: { sees: 'quench_psig', low: 0, high: 100 }, quench_f: { low: 0, high: 400, air: true, lag_s: T },
    /* rod oil, air, containment, waste */
    oil_psig: { low: 0, high: 5000, air: true }, oil_switch_psig: { sees: 'oil_psig', low: 0, high: 5000 }, oil_tank_in: { low: 0, high: 40 }, accumulator_psig: { low: 0, high: 5000 },
    control_air_psig: { low: 0, high: 150, air: true }, control_air_switch_psig: { sees: 'control_air_psig', low: 0, high: 150 }, start_air_psig: { low: 0, high: 400 },
    containment_low_psig: { sees: 'containment_psig', low: 0, high: 15, air: true }, containment_high_psig: { sees: 'containment_psig', low: 0, high: 200, air: true }, containment_switch_psig: { sees: 'containment_psig', low: -5, high: 200 },
    containment_upper_f: { low: 0, high: 400, air: true, lag_s: T }, containment_lower_f: { low: 0, high: 400, air: true, lag_s: T }, containment_dome_f: { low: 0, high: 400, air: true, lag_s: T }, containment_o2_pct: { low: 0, high: 25 }, containment_water_in: { low: 0, high: 120 },
    waste_2_in: { low: 0, high: 100, air: true }, waste_2_switch_in: { sees: 'waste_2_in', low: 0, high: 100 }, waste_3_in: { low: 0, high: 100, air: true }, waste_3_switch_in: { sees: 'waste_3_in', low: 0, high: 100 }
  };
  /* set points [sourced] record 23.2 unless marked */
  var WINDOWS = [
    { n: 1, ch: 'cw_p4_gpm', dir: -1, set: 25, back: 1 }, { n: 2, ch: 'cw_p3_gpm', dir: -1, set: 25, back: 1 }, { n: 3, ch: 'cw_p2_gpm', dir: -1, set: 25, back: 1 }, { n: 4, ch: 'cw_p1_gpm', dir: -1, set: 25, back: 1 },
    { n: 5, ch: 'cw_tank_in', dir: 1, set: 19, back: 0.5 }, { n: 6, ch: 'cw_tank_in', dir: -1, set: 1, back: 0.5 },
    { n: 7, ch: 'cw_switch_psig', dir: 1, set: 60, back: 1 }, { n: 8, ch: 'cw_psig', dir: -1, set: 25, back: 1 },
    { n: 9, ch: 'cw_out_f', dir: 1, set: 100, back: 2 }, { n: 15, ch: 'cw_in_f', dir: 1, set: 200, back: 2 },
    { n: 10, ch: 'seal_tank_switch_f', dir: 1, set: 130 /* [estimate]: no number on the tag */, back: 2 },
    { n: 11, ch: 'seal_tank_switch_in', dir: 1, set: 55, back: 0.5 }, { n: 12, ch: 'seal_tank_in', dir: -1, set: 40, back: 0.5 }, { n: 13, ch: 'seal_tank_switch_psig', dir: 1, set: 50, back: 1 }, { n: 14, ch: 'booster_psig', dir: -1, set: 50, back: 1 },
    { n: 19, ch: 'letdown_high_gpm', dir: 1, set: 25, back: 0.5 }, { n: 20, ch: 'letdown_gpm', dir: -1, set: 10, back: 0.5 },
    { n: 22, ch: 'containment_switch_psig', dir: 1, set: 3, back: 0.2 }, { n: 23, ch: 'letdown_switch_f', dir: 1, set: 130, back: 2 }, { n: 24, ch: 'letdown_switch_psig', dir: 1, set: 90, back: 2 }, { n: 28, ch: 'filter_switch_psi', dir: 1, set: 25, back: 1 },
    { n: 29, ch: 'quench_switch_in', dir: 1, set: 35, back: 0.3 }, { n: 30, ch: 'quench_switch_in', dir: -1, set: 24, back: 0.3 }, { n: 31, ch: 'quench_switch_psig', dir: 1, set: 45, back: 1 },
    { n: 33, ch: 'cold_stbd_f', dir: -1, set: 450, back: 2 }, { n: 34, ch: 'cold_port_f', dir: -1, set: 450, back: 2 },      /* which leg [estimate] */
    { n: 37, ch: 'seal_dp_psi', dir: -1, set: 20, back: 2 },
    { n: 39, ch: 'seal_in_switch_gpm', dir: 1, set: 20, back: 0.5 }, { n: 40, ch: 'seal_back_switch_gpm', dir: 1, set: 15, back: 0.5 },      /* normal, 10 each, and 10 and 5 more */
    { n: 41, ch: 'amps_p3', dir: -1, set: 250, back: 5, only: 3 }, { n: 42, ch: 'amps_p4', dir: -1, set: 250, back: 5, only: 4 }, { n: 43, ch: 'amps_p1', dir: -1, set: 250, back: 5, only: 1 }, { n: 44, ch: 'amps_p2', dir: -1, set: 250, back: 5, only: 2 },      /* only at full speed [derived] panel spec 6.3 */
    { n: 45, ch: 'drum_recorder_stbd_in', dir: 1, set: 14, back: 0.3 }, { n: 46, ch: 'drum_level_stbd_in', dir: -1, set: -11.5, back: 0.3 }, { n: 65, ch: 'drum_recorder_port_in', dir: 1, set: 14, back: 0.3 }, { n: 66, ch: 'drum_level_port_in', dir: -1, set: -11.5, back: 0.3 },
    { n: 47, ch: 'drum_switch_stbd_psig', dir: 1, set: 750, back: 5 }, { n: 63, ch: 'drum_switch_port_psig', dir: 1, set: 750, back: 5 }, { n: 48, ch: 'steam_stbd_klb', dir: 1, set: 142, back: 2 }, { n: 64, ch: 'steam_port_klb', dir: 1, set: 142, back: 2 },
    { n: 49, ch: 'tavg_plant_f', dir: 1, set: 520, back: 1 }, { n: 50, ch: 'outlet_port_f', or: 'outlet_stbd_f', dir: 1, set: 527, back: 1 }, { n: 51, ch: 'pzr_f', dir: 1, set: 650, back: 2 },
    { n: 52, ch: 'flow_stbd_pct', dir: -1, set: 42, back: 1 }, { n: 60, ch: 'flow_port_pct', dir: -1, set: 42, back: 1 },
    { n: 53, ch: 'pzr_level_recorder_in', dir: 1, set: 43, back: 0.5 }, { n: 54, ch: 'pzr_level_in', dir: -1, set: 12, back: 0.5 }, { n: 55, ch: 'pzr_recorder_psig', dir: 1, set: 1900, back: 5 }, { n: 56, ch: 'pzr_wide_psig', dir: -1, set: 1585, back: 5 },
    { n: 61, ch: 'outlet_switch_psig', dir: 1, set: 1915, back: 5 }, { n: 62, ch: 'outlet_switch_psig', dir: -1, set: 1585, back: 5 },
    { n: 72, ch: 'accumulator_psig', dir: -1, set: 2900, back: 20 }, { n: 74, ch: 'oil_tank_in', dir: -1, set: 10, back: 0.3 }, { n: 77, ch: 'oil_switch_psig', dir: -1, set: 2700, back: 20 }, { n: 78, ch: 'oil_switch_psig', dir: -1, set: 2900, back: 20 },
    { n: 81, ch: 'steam_total_klb', dir: 1, set: 275, back: 4 }, { n: 82, ch: 'steam_total_klb', dir: -1, set: 15, back: 1 },
    { n: 84, ch: 'da_level_in', dir: -1, set: 80, high: 108, back: 1 }, { n: 89, ch: 'turbine_exhaust_psig', dir: 1, set: 5, back: 0.5 }, { n: 90, ch: 'main_steam_switch_psig', dir: -1, set: 294, back: 5 },
    { n: 91, ch: 'tg1_exhaust_psig', dir: 1, set: 5, back: 0.5 }, { n: 92, ch: 'tg2_exhaust_psig', dir: 1, set: 5, back: 0.5 }, { n: 137, ch: 'tg1_vacuum_inhg', dir: -1, set: 25, back: 0.5 }, { n: 139, ch: 'tg2_vacuum_inhg', dir: -1, set: 25, back: 0.5 },
    { n: 125, ch: 'waste_2_switch_in', dir: 1, set: 87, back: 1 }, { n: 127, ch: 'waste_3_switch_in', dir: 1, set: 87, back: 1 },
    { n: 129, ch: 'control_air_switch_psig', dir: -1, set: 70, back: 2 }, { n: 130, ch: 'start_air_psig', dir: -1, set: 150, back: 5 }, { n: 138, ch: 'containment_water_in', dir: 1, set: 102, back: 1 }, { n: 146, ch: 'containment_water_in', dir: 1, set: 3.5, back: 0.2 }
  ];
  /* 59: any mix of pumps not in record 18.3 [estimate]; 75 [estimate] */
  var STATUS = { 21: 'vital_lost', 32: 'boosters_cut', 59: 'pump_mix', 68: 'scram', 70: 'fast_insert', 75: 'radiation', 80: 'rod_drive_lost', 141: 'vital_lost', 142: 'on_battery', 143: 'shed', 144: 'exhaust_fan_off', 154: 'f_bus_lost' };
  /* step 2 windows with nothing behind them yet: main turbine, generator, feed pump and diesel oil, diesel water and day tank, shield tank, waste tank
   * pressure, rod motors, seal strainer, void fans, power supply bypass, scram connector */
  var DARK = [35, 57, 58, 69, 79, 85, 86, 87, 88, 93, 94, 95, 96, 103, 104, 105, 106, 107, 119, 124, 126, 140, 151];
  /* main condensate pump: 88 psi at 285 gpm (normal), 106 at 400 (rated) [sourced] SA5 Part 1 p 221 (V-4). A head that rises with the flow is what the line takes, not the
   * pump's own curve [derived]: lift and the deaerator's pressure, and friction by the square of the flow. hot_kg as in nss_data_steam.js.
   * The level gauge stands at half its scale at normal level [estimate] */
  var CONDENSATE = { gpm: [285, 400], psi: [88, 106], hot_kg: 1150, normal_in: 20 }, SHORE_PF = 0.8 /* [estimate], the generators' rating */;
  root.RD.nss.data.instruments = { CONDENSATE: CONDENSATE, SHORE_PF: SHORE_PF, CHANNELS: CH, WINDOWS: WINDOWS, STATUS: STATUS, DARK: DARK, EOP4: [8, 12, 14, 20, 37, 46, 52, 54, 56, 60, 66, 82, 84] };
})(typeof globalThis !== 'undefined' ? globalThis : this);
