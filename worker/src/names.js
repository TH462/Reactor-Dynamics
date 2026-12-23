/* names.js — the plain name of every walkthrough the simulator has sent an id for.
 *
 * An id is all that is on the wire, and a retired walkthrough's rows outlive it, so its name is
 * kept here. test/run_dashboard_home.js reddens when a live walkthrough has no name, or when a
 * retired one is live again. An id in neither list prints as itself. */
export const WALKTHROUGHS = {
  pwr_heatup: 'Heat up the plant',
  pwr_startup: 'Start up the reactor',
  pwr_raise_power: 'Raise power',
  pwr_hold_power: 'Hold full power',
  pwr_pressure_control: 'Pressure control',
  pwr_sg_level: 'Steam generator level',
  pwr_lower_power: 'Lower power',
  pwr_shutdown: 'Shut down',
  pwr_cooldown: 'Cool down the plant',
};
export const LESSONS = { opener_pwr2_hfp: 'First lesson' };
export const RETIRED = {
  pwr_tmi2_meltdown: 'Three Mile Island walkthrough',
  pwr_tmi2_incident: 'Three Mile Island, first version',
  pwr_heatup_nuclear: 'Heat up the plant with the reactor',
  pwr_atws: 'Failure to trip',
  pwr_loss_of_feedwater: 'Loss of feedwater',
  pwr_post_trip: 'After a trip',
  pwr_rcp_trip: 'Coolant pump trip',
  pwr_rod_withdrawal: 'Uncontrolled rod withdrawal',
  pwr_seal_leak: 'Pump seal leak',
  pwr_sgtr: 'Steam generator tube rupture',
  pwr_stuck_porv: 'Stuck-open relief valve',
  pwr_tmi: 'Three Mile Island, 1979 lesson',
  pwr_turbine_trip: 'Turbine trip',
};
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
export function walkthroughName(id) {
  const k = String(id == null ? '' : id);
  if (own(WALKTHROUGHS, k)) return WALKTHROUGHS[k];
  if (own(RETIRED, k)) return RETIRED[k] + ' (retired)';
  return k || '(none)';
}

export function countryName(code) {
  if (code === 'XX') return 'Unknown';       // Cloudflare's own two: no country, and the Tor network
  if (code === 'T1') return 'Tor';
  if (!/^[A-Z]{2}$/.test(code)) return code || 'Unknown';
  try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch (e) { return code; }
}
