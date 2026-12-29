/* controls.js — the plain name of every control, panel, starting condition and plant mode the
 * simulator reports by its id. An id that is not here prints with its underscores as spaces, so a
 * new control is readable the day it ships and never hidden.
 *
 * Read against the board on 2026-12-23 (ui/diagram/board/pwr_board_wiring.js). Four ids do not mean what they
 * say: isolate_feedwater is sent only by the RESTORE button, set_auto_setpoint only by the boron box,
 * set_auto_channel only by the boron card's STOP (its ON button went on 2026-12-14; the feedwater AUTO sends it only on a
 * plant that does not report feed_coupled, which this one does), and disconnect_grid is the turbine card's UNLOAD. */
const CONTROLS = {
  set_speed: 'Simulation speed', rod_start: 'Rods: hold to move', rod_stop: 'Rods: let go', rod_nudge: 'Rods: one step', rod_speed: 'Rods: speed',
  set_rcp: 'Coolant pumps', set_heater: 'Pressurizer heaters', set_spray: 'Pressurizer spray', set_load_target: 'Turbine load target',
  reset_rps: 'Reset the reactor trip', set_afw: 'Auxiliary feedwater', set_hpi: 'Emergency cooling (ECCS)', set_auto_setpoint: 'Boron setpoint',
  set_steam_dump: 'Steam dump', acknowledge_alarm: 'Acknowledge one alarm', set_rhr: 'Residual heat removal (RHR)', set_esf_auto: 'Auxiliary feed or ECCS: automatic',
  set_trip_block: 'Block a trip', set_pressure_setpoint: 'Pressure setpoint', set_feed_pump_speed: 'Main feedwater flow',
  set_letdown_orifices: 'Letdown orifices', scram: 'Trip the reactor (SCRAM)', start_checklist: 'Start a walkthrough', set_charging_pump: 'Charging pump',
  latch_turbine: 'Latch the turbine', isolate_feedwater: 'Restore main feedwater', acknowledge_all_alarms: 'Acknowledge all alarms',
  set_feed_coupled: 'Main feedwater: automatic', set_auto_channel: 'Boron control: on or off', close_msiv: 'Close the main steam valve (MSIV)',
  open_msiv: 'Open the main steam valve (MSIV)', close_block_valve: 'Close the PORV block valve', open_block_valve: 'Open the PORV block valve',
  checklist_check: 'Check off a step by hand', disconnect_grid: 'Unload the generator', close_accumulator_valve: 'Close the accumulator valve',
  open_accumulator_valve: 'Open the accumulator valve', open_porv_manual: 'Open the relief valve (PORV)', close_porv: 'Close the relief valve (PORV)',
  set_adv: 'Atmospheric dump valve', set_adv_setpoint: 'Atmospheric dump setpoint', set_load_rate: 'Turbine load rate', set_rhr_hx: 'RHR heat exchanger split', set_cvcs_auto: 'Charging: automatic or manual',
  set_afw_block: 'Auxiliary feedwater block valve', plot_1m_point: 'Add a point to the 1/M plot', plot_1m_clear: 'Clear the 1/M plot',
  trip_turbine: 'Trip the turbine', set_charging_flow: 'Charging flow', set_steam_dump_setpoint: 'Steam dump setpoint',
  inject_failure: 'Inject a failure', clear_failure: 'Clear a failure', set_condenser_cw_temp: 'Condenser cooling water temperature',
  instructor_continue: 'Instructor: Continue', set_letdown: 'Letdown', rewind: 'Rewind', begin_start_script: 'Start a scenario',
  stop_scenario: 'End a scenario', trip_rod_mg: 'Cut rod drive power (ROD MG)', reset_rod_mg: 'Restore rod drive power (ROD MG)', stop_checklist: 'Close a walkthrough',
  remove_start_tag: 'Remove a tag', set_prt_spray: 'Relief tank spray', set_primary_auto_fill: 'Primary auto-fill', set_attention_stops: 'Fast-forward dropout setting',
  rewind_to_step: 'Walkthrough: back to a step', set_instrument_failure: 'Fail an instrument', clear_instrument_failure: 'Repair an instrument',
};
/* The Announcements in the Main Menu (`cta_click`, so these visits count as playing only if they also did something). */
const NEWS = { news_fold: 'Hide', news_unfold: 'Show', news_all_changes: 'All changes', news_tour: 'The quick tour', news_link: 'A page of the site' };
/* Save, load and Continue (the `save_use` event's one word). */
const AGES = { hour: 'under an hour old', day: 'under a day old', week: 'under a week old', older: 'a week old or more' };
const WHY = { unreadable: 'it could not be read', other_plant: 'it was for another plant', refused: 'the simulator refused it' };
const SAVES = { saved: 'Saved a plant to a file', loaded: 'Loaded a plant from a file' };
Object.keys(WHY).forEach((k) => { SAVES['file_' + k] = 'A file did not load: ' + WHY[k]; SAVES['continue_' + k] = 'Continue did not work: ' + WHY[k]; });
SAVES.continue_unreadable = 'The automatic save could not be read';
Object.keys(AGES).forEach((k) => { SAVES['continue_walkthrough_' + k] = 'Continued a walkthrough, save ' + AGES[k]; SAVES['continue_free_' + k] = 'Continued free play, save ' + AGES[k]; });
const PANELS = { indications: 'Indications', instructor: 'Instructor', procedures: 'Procedures', failures: 'Inject Failure' };
/* the procedures of the Procedures tab, by the names a player sees (ui/procedures.js INDEX; test/run_usage_page.js compares them) */
export const PROCEDURES = {
  heatup: 'Heat the plant up', startup: 'Start the reactor', raise: 'Raise power', hold: 'Hold full power', lower: 'Lower power', shutdown: 'Shut the reactor down', cooldown: 'Cool the plant down',
  pressure: 'Control the pressure by hand', sg_level: 'Control the steam generator level by hand',
};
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
const tabName = plain(PANELS);
/* the "?" of a procedure is a panel_open too (`help:procedures:<procedure>[:<step the player was in>]`): where the page did not explain itself */
export const isHelp = (id) => /^help:/.test(String(id == null ? '' : id));
export const panelName = (id) => {
  if (!isHelp(id)) return tabName(id);
  const p = String(id).split(':');
  return '"?" in ' + (own(PROCEDURES, p[2]) ? PROCEDURES[p[2]] : tabName(p[2] || p[1])) + (p[3] ? ', step ' + p[3] : '');
};
export const newsName = plain(NEWS);
export const saveName = plain(SAVES);
export const startName = plain(STARTS);
export const modeName = (n) => (own(MODES, n) ? MODES[n] : 'Mode ' + n);
