/* controls.js — the plain name of every control, panel, starting condition and plant mode the
 * simulator reports by its id. An id that is not here prints with its underscores as spaces, so a
 * new control is readable the day it ships and never hidden. */
const CONTROLS = {
  set_speed: 'Simulation speed', rod_start: 'Rods: press', rod_stop: 'Rods: release', rod_nudge: 'Rods: one step',
  set_rcp: 'Coolant pumps', set_heater: 'Pressurizer heaters', set_spray: 'Pressurizer spray', set_load_target: 'Turbine load target',
  reset_rps: 'Reset the reactor trip', set_afw: 'Auxiliary feedwater', set_hpi: 'Emergency cooling (ECCS)', set_auto_setpoint: 'Automatic control setpoint',
  set_steam_dump: 'Steam dump', acknowledge_alarm: 'Acknowledge one alarm', set_rhr: 'Residual heat removal', set_esf_auto: 'Safety systems: automatic',
  set_trip_block: 'Block a trip', set_pressure_setpoint: 'Pressure setpoint', set_feed_pump_speed: 'Feed pump speed',
  set_letdown_orifices: 'Letdown orifices', scram: 'Trip the reactor', start_checklist: 'Start a walkthrough', set_charging_pump: 'Charging pump',
  latch_turbine: 'Latch the turbine', isolate_feedwater: 'Isolate feedwater', acknowledge_all_alarms: 'Acknowledge all alarms',
  set_feed_coupled: 'Feed follows load', set_auto_channel: 'Automatic control on or off', close_msiv: 'Close the main steam valve (MSIV)',
  open_msiv: 'Open the main steam valve (MSIV)', close_block_valve: 'Close the block valve', open_block_valve: 'Open the block valve',
  checklist_check: 'Check off a step by hand', disconnect_grid: 'Disconnect from the grid', close_accumulator_valve: 'Close the accumulator valve',
  open_accumulator_valve: 'Open the accumulator valve', open_porv_manual: 'Open the relief valve (PORV)', close_porv: 'Close the relief valve (PORV)',
  set_adv: 'Atmospheric dump valve', set_rhr_hx: 'Residual heat exchanger', set_cvcs_auto: 'Charging and letdown: automatic',
  set_afw_block: 'Auxiliary feedwater block valve', plot_1m_point: 'Add a point to the 1/M plot', plot_1m_clear: 'Clear the 1/M plot',
  trip_turbine: 'Trip the turbine', set_charging_flow: 'Charging flow', set_steam_dump_setpoint: 'Steam dump setpoint',
  inject_failure: 'Inject a failure', clear_failure: 'Clear a failure', set_condenser_cw_temp: 'Condenser cooling water temperature',
  instructor_continue: 'Instructor: Continue', set_letdown: 'Letdown', rewind: 'Rewind', begin_start_script: 'Start a scenario',
  stop_scenario: 'End a scenario', trip_rod_mg: 'Cut rod drive power', reset_rod_mg: 'Restore rod drive power', stop_checklist: 'Close a walkthrough',
  remove_start_tag: 'Remove a tag', set_prt_spray: 'Relief tank spray',
};
const PANELS = { indications: 'Indications', instructor: 'Instructor', failures: 'Inject Failure' };
const STARTS = {
  hot_full_power: 'Full power', '50_percent': 'Half power', low_power: 'Low power', hot_zero_power: 'Hot, reactor off', cold_shutdown: 'Cold shutdown',
};
const MODES = { 1: 'Mode 1, At Power', 2: 'Mode 2, Startup', 3: 'Mode 3, Hot Standby', 4: 'Mode 4, Hot Shutdown', 5: 'Mode 5, Cold Shutdown', 6: 'Mode 6, Refueling' };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const plain = (map) => (id) => {
  const k = String(id == null ? '' : id);
  return own(map, k) ? map[k] : k ? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ') : '(none)';
};
export const controlName = plain(CONTROLS);
export const panelName = plain(PANELS);
export const startName = plain(STARTS);
export const modeName = (n) => (own(MODES, n) ? MODES[n] : 'Mode ' + n);
