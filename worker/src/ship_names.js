/* ship_names.js — the plain names of the NS Savannah's controls, failures and starting conditions, from the ids the simulator sends ('nss:' in
 * front: ui/app.js, tag()). An id that is not here still prints, with its underscores as spaces. test/run_nss_dashboard.js holds the lists to
 * the ship's own: a handle, a failure or a starting condition without a name is red there. */
const SIDE = { port: 'port', stbd: 'starboard', ahead: 'ahead', astern: 'astern', both: 'both' };
const GATES = { 'PS-3V': 'hot, port', 'PS-4V': 'cold, port', 'PS-5V': 'hot, starboard', 'PS-6V': 'cold, starboard' };
const CONTROLS = {
  scram: 'Scram the reactor', scram_reset: 'Reset after a scram: reactor', throttle_reset: 'Reset after a scram: throttle', fast_insert: 'Fast insert', fast_insert_stop: 'Fast insert: stop',
  mode_switch: 'Operating mode, Start or Run', move_rods: 'Move the rods', set_rod_group: 'Choose a rod group', set_rod: 'Choose one rod', rod_speed: 'Rod speed', rod_lockout: 'Lock a rod out',
  rod_mode: 'Rods: manual or automatic', rod_sequence: 'Rod sequence', rod_dial_select: 'Rod position dial', hi_temp_logic: 'High temperature trip logic', channel_hv: 'Nuclear channel: high voltage',
  channel_select: 'Nuclear meter: range', drum_level_select: 'Boiler level: which gauge', pump_meter_select: 'Pump ammeter: range', station_select: 'Station in control',
  pump: 'Reactor pump', charge_pump: 'Charge pump', booster_pump: 'Booster pump', cw_pump: 'Cooling water pump', circ_pump: 'Sea pump (main circulating pump)', condensate_pump: 'Condensate pump',
  containment_fan: 'Containment fan', service_pump: 'Service pump', air_compressor: 'Air compressor', exhaust_fan: 'Exhaust fan', gate_valve: 'Loop gate', heater_bank: 'Pressurizer heaters',
  spray: 'Pressurizer spray', relief_block: 'Relief block valve', relief_valve: 'Relief valve', letdown: 'Letdown', makeup: 'Makeup', makeup_alt: 'Makeup, second valve', seal_pressure: 'Seal water pressure',
  purif_temp: 'Purification temperature', cw_valve: 'Cooling water valve', makeup_pump: 'Makeup pump', isolation_reset: 'Reset the containment isolation', isolation_bypass: 'Bypass the containment isolation',
  emergency_cooling: 'Emergency core cooling: start', valve: 'Valve', throttle: 'Throttle', throttle_emergency: 'Throttle: fast close or release', astern_guard: 'Astern guard valve', dump: 'Steam dump',
  steam_stop: 'Boiler steam valve', feed_valve: 'Boiler feed valve', feed_pump: 'Feed pump', evaporator: 'Evaporator', tg_breaker: 'Turbine generator breaker', diesel: 'Diesel generator',
  shore_power: 'Shore power', shed_load: 'Spare loads', take_home: 'Take-home motor', emergency_board_select: 'Emergency switchboard', bridge_orders: 'Bridge orders, on or off', telegraph_order: 'Telegraph: an order', telegraph_answer: 'Telegraph: answer',
  alarm_ack: 'Alarms: acknowledge', alarm_silence: 'Alarms: silence', alarm_reset: 'Alarms: reset',
};
/* the Outside Man's work, away from the console: `outside_man:<job>[:<which>]` */
const JOBS = {
  start_main_feed: 'Start main feed pump', stop_main_feed: 'Stop main feed pump', turning_gear: 'Turning gear', emergency_cooling_stop: 'Emergency core cooling: stop',
  take_home: 'Take-home motor by hand', emergency_cooling_valve: 'Emergency cooling valve', hand_valve: 'Hand valve', feed_by_hand: 'Boiler feed by hand', fan: 'Fan', fan_board: 'Fan board',
  service_air: 'Service air', third_oil_unit: 'Third oil unit', emergency_board: 'Emergency switchboard by hand', sample_point: 'Sample point', backflush: 'Backflush', aux_boiler: 'Auxiliary boiler',
  oil_reset: 'Reset the oil', emergency_makeup: 'Emergency makeup', generator: 'Turbine generator: start or stop', single_rod: 'Move one rod', boric_acid: 'Add boric acid', purge: 'Purge the containment',
};
const STARTS = { at_sea: 'At sea', in_port: 'In port', hot_shutdown: 'Hot, reactor off', cold: 'Cold shutdown' };
const FAILURES = {
  'pl-q': 'Port cold leg leak, 0.25 in (6 mm) hole', 'pl-3': 'Port cold leg break, 3 in (7.6 cm) hole', 'pl-all': 'Port cold leg rupture, whole pipe',
  'sl-in': 'Port steam line rupture, inside containment', 'sl-out': 'Port steam line rupture, downstream of the steam stop',
  'main-26': 'Steam main break, 26 in² (168 cm²)', 'main-2': 'Steam main leak, 2 in² (13 cm²)',
  'fl-in': 'Port feed line rupture, inside containment', 'fl-out': 'Port feed line rupture, upstream of the feed stop', 'fl-1': 'Starboard feed line leak, 1 in² (6.5 cm²), inside containment',
};
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const words = (k) => (k ? k.charAt(0).toUpperCase() + k.slice(1).replace(/_/g, ' ') : '(none)');
const which = (x) => (!x ? '' : own(SIDE, x) ? ', ' + SIDE[x] : ' ' + x);

export const isShip = (id) => /^nss:/.test(String(id == null ? '' : id));
/* A control of hers by its name, or '' for what is not one (the simulation speed, for instance, is every plant's). */
export function shipControl(id) {
  if (!isShip(id)) return '';
  const [h, a, b] = String(id).split(':').slice(1);
  if (h === 'outside_man') return 'By hand: ' + (own(JOBS, a) ? JOBS[a] : words(a)) + which(b);
  if (h === 'gate_valve') return 'Loop gate, ' + (own(GATES, a) ? GATES[a] : a);
  if (h === 'diesel' && a === '3') return 'Emergency diesel';
  if (h === 'diesel' && a === 'both') return 'Both diesel generators';
  if (h === 'letdown') return CONTROLS.letdown;
  return own(CONTROLS, h) ? CONTROLS[h] + which(a) : '';
}
export const isShipStart = (k) => own(STARTS, k);
export const shipStart = (k) => (own(STARTS, k) ? STARTS[k] : words(k));
export const shipFailure = (k) => (own(FAILURES, k) ? FAILURES[k] : k || '(none)');
export const LISTS = { controls: CONTROLS, jobs: JOBS, starts: STARTS, failures: FAILURES };   // for the test
