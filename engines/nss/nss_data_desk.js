/* nss_data_desk.js: what the control desk of the NS Savannah can order and read. NSS_ENGINE_SPEC 8, NSS_PANEL_SPEC 3 to 6.
 * GAUGES: gauge of the console -> channel of nss_data_instruments.js. NUCLEAR, RADIATION: gauges read from protection and radiation.
 * NO_GAUGE: gauges of the console with no reading behind them, and why. JOBS: what the Outside Man does; min: his time [estimate], panel spec 4.5. */
(function (root) {
  'use strict';
  var side = { stbd: 'stbd', port: 'port' }, G = {
    letdown_flow: 'letdown_gpm', purif_press: 'letdown_psig', purif_temp: 'letdown_f', filter_dp: 'filter_dp_psi', cont_press_lo: 'containment_low_psig', cont_press_hi: 'containment_high_psig',
    cont_temp_1: 'containment_upper_f', cont_temp_2: 'containment_lower_f', cont_temp_3: 'containment_dome_f',      /* which point is which [estimate] */
    surge_level: 'seal_tank_in', surge_press: 'seal_tank_psig', surge_temp: 'seal_tank_f', booster_press: 'booster_psig', seal_return_flow: 'seal_back_gpm', charge_press: 'charge_psig', seal_in_flow: 'seal_in_gpm', seal_dp: 'seal_dp_psi',
    icw_press: 'cw_psig', icw_flow: 'cw_gpm', icw_tin: 'cw_in_f', icw_tout: 'cw_out_f', eff_level: 'quench_in', eff_press: 'quench_psig', eff_temp: 'quench_f', stm_flow_total: 'steam_total_klb',
    pzr_level: 'pzr_level_in', pzr_press_wide: 'pzr_wide_psig', pzr_press_narrow: 'pzr_narrow_psig', pzr_temp: 'pzr_f', outlet_press: 'outlet_psig', surge_line_temp: 'surge_f', t_avg_plant: 'tavg_plant_f',
    main_stm_press: 'main_steam_psig', dump_pos: 'dump_pct', cond_vac: 'vacuum_inhg', mfw_temp: 'feed_f', mfw_press: 'feed_psig', deaer_temp: 'da_out_f', deaer_level: 'da_level_in', deaer_press: 'da_psig',
    shaft_rpm: 'shaft_rpm', thr_ahead_pos: 'throttle_ahead_pct', thr_astern_pos: 'throttle_astern_pct', kw_tg1: 'tg1_kw', kw_tg2: 'tg2_kw', kw_dg1: 'dg1_kw', kw_dg2: 'dg2_kw',
    hotwell_level: 'hotwell_in', cond_pump_press: 'condensate_psig', port_fp_press: 'port_feed_psig', hp_exhaust: 'hp_exhaust_psig', sw_temp: 'sea_f', makeup_flow: 'makeup_pump_gpm', filter_flow: 'filter_gpm', shore_amps: 'shore_a', shore_amps_1: 'shore_a', shore_amps_2: 'shore_a', shore_amps_3: 'shore_a',
    t2_level: 'waste_2_in', t3_level: 'waste_3_in', start_air: 'start_air_psig', control_air: 'control_air_psig', aux_cond_1: 'tg1_vacuum_inhg', aux_cond_2: 'tg2_vacuum_inhg'
  };
  Object.keys(side).forEach(function (s) {
    G['blr_level_' + s] = 'drum_level_' + s + '_in'; G['blr_press_' + s] = 'drum_' + s + '_psig'; G['stm_flow_' + s] = 'steam_' + s + '_klb'; G['fw_flow_' + s] = 'feed_' + s + '_klb'; G['t_out_' + s] = 'outlet_' + s + '_f';
    G['dt_' + s] = 'dt_' + s + '_f'; G['t_avg_' + s] = 'tavg_' + s + '_f'; G['t_cold_' + s] = 'cold_' + s + '_f'; G['loop_flow_' + s] = 'flow_' + s + '_pct'; G['rec_blr_' + s] = 'drum_recorder_' + s + '_in';
  });
  /* gate valves: loop and leg, NS_SAVANNAH.md 21.2 */
  var GATES = { 'PS-3V': ['port', 'hot'], 'PS-4V': ['port', 'cold'], 'PS-5V': ['stbd', 'hot'], 'PS-6V': ['stbd', 'cold'] };
  var NM = 'no model of it yet', NO = { purif_cond_in: NM, purif_cond_out: NM, cont_temp_4: 'three points are modelled, not four', cont_hum_1: NM, cont_hum_2: NM, cont_hum_3: NM, cont_hum_4: NM, seal_return_temp: NM, strainer_dp: NM, eff_spare: 'not read on the ship',
    power_heat: NM, shield_temp: NM, shield_level: NM, gland_press: NM, hdr_drain_press: NM, cond_lp_press: NM, desk4_a: 'not read on the ship', desk4_b: 'not read on the ship', t4_level: NM, t1_level: NM, t1_press: NM, t2_press: NM, t3_press: NM,
    t5_level: NM, t6_level: NM, lo_1: NM, lo_2: NM, lo_3: NM, water_press: NM, aux_steam: NM, sw_press: NM, g5_8a: 'not read on the ship', g5_8b: 'not read on the ship', g5_8c: 'not read on the ship', reduc_150: NM, start_red: 'not read on the ship', start_green: 'not read on the ship', vent_flow: NM,
    cavity_1: NM, cavity_2: NM, cavity_3: NM, cavity_4: NM };
  /* minutes [estimate], spec 4.5: 1 to 5 */
  var JOBS = { start_main_feed: 4, stop_main_feed: 2, take_home: 5, fan: 2, fan_board: 3, service_air: 3, third_oil_unit: 3, emergency_board: 2, sample_point: 2, emergency_cooling_stop: 2, emergency_cooling_valve: 2, hand_valve: 3, feed_by_hand: 3, backflush: 3, aux_boiler: 5, generator: 5, single_rod: 3, turning_gear: 3, boric_acid: 5, purge: 3, oil_reset: 5, emergency_makeup: 2 };
  root.RD.nss.data.desk = { GAUGES: G, NO_GAUGE: NO, GATES: GATES, JOBS: JOBS, ROD_SPEED: [5, 15],
    RADIATION: 13, NUCLEAR: { cnt_12: ['CH1', 'CH2'], cnt_34: ['CH3', 'CH4'], cnt_567: ['CH5', 'CH6', 'CH7'], pwr_ch8: ['CH8'], pwr_ch9: ['CH9'], pwr_ch10: ['CH10'] }, RATE: { sur_12: ['CH1', 'CH2'], sur_34: ['CH3', 'CH4'], sur_567: ['CH5', 'CH6', 'CH7'] }, AMPS_FULL_POWER: 1e-4 /* full scale of the console's dial at 100 % [estimate] */ };
})(typeof globalThis !== 'undefined' ? globalThis : this);
