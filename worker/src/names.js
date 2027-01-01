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
  pwr_grid_day: 'A day on the grid',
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
// The guided scenarios; usage.js GUIDED_STARTS has their rows (test/run_players.js keeps the names the same).
export const SCENARIOS = {
  davis_besse: 'Davis-Besse, 1977', small_break_loca: 'Small-break LOCA', steam_break_inside: 'Steam break inside containment',
  steam_break_outside: 'Steam break outside containment', three_mile_island: 'Three Mile Island',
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

/* A page's name; the address is printed small beside it. An address that is not here is its own name. */
const PAGES = {
  '/': 'Home page', '/ui/shell': 'Simulator', '/about': 'About', '/physics': 'Physics', '/download': 'Download', '/roadmap': 'Roadmap',
  '/how-to-start-up-a-nuclear-reactor': 'How to start up a reactor', '/pwr-simulator-for-students': 'For students', '/three-mile-island-simulator': 'Three Mile Island', '/xenon-and-decay-heat': 'Xenon and decay heat', '/sls-100': 'The SLS-100', '/ns-savannah': 'The NS Savannah', '/nss-booklet': 'The NS Savannah booklet',
  '/known-issues': 'Known issues', '/changelog-archive': 'Older versions',
  '/changelog': 'What’s new', '/lab/': 'Lab', '/legal': 'Legal terms', '/privacy': 'Privacy', '/contact-us': 'Contact', '/ui/arcade': 'Arcade',
  '/manuals/': 'Manuals, contents', '/manuals/01-general-description': 'Manual 1, general description', '/manuals/02-simulator-user-guide': 'Manual 2, user guide',
  '/manuals/03-controls-and-indications': 'Manual 3, controls', '/manuals/04-normal-operations': 'Manual 4, normal operations', '/manuals/05-mode-transitions': 'Manual 5, changing modes',
  '/manuals/06-alarm-response': 'Manual 6, alarms', '/manuals/07-abnormal-emergency': 'Manual 7, emergencies', '/manuals/08-accident-tmi': 'Manual 8, Three Mile Island',
  '/manuals/09-setpoints-limits': 'Manual 9, setpoints and limits', '/manuals/10-glossary': 'Manual 10, glossary', '/manuals/12-sim-physics': 'Manual 12, simulator physics',
  // the eight chapters of the rewritten manual (the names above stay for visits recorded before it)
  '/manuals/ch1-first-ten-minutes': 'Manual 1, first ten minutes', '/manuals/ch2-board-reactor': 'Manual 2, reactor side of the board',
  '/manuals/ch3-board-steam': 'Manual 3, steam side of the board', '/manuals/ch4-how-it-works': 'Manual 4, how it works',
  '/manuals/ch5-running': 'Manual 5, running the plant', '/manuals/ch6-when-things-go-wrong': 'Manual 6, when things go wrong',
  '/manuals/ch7-three-mile-island': 'Manual 7, Three Mile Island', '/manuals/ch8-reference': 'Manual 8, reference',
};
// -> { name, small }: small is '' when the address is all there is.
export function pageName(path) {
  const p = String(path == null ? '' : path);
  if (!p) return { name: 'Page not reported', small: '' };
  const k = p.replace(/(index)?\.html$/, '') || '/', hit = [k, k + '/', k.replace(/(.)\/$/, '$1')].find((x) => own(PAGES, x));
  return hit ? { name: PAGES[hit], small: p } : { name: p, small: '' };
}

/* Cloudflare's own spellings of browsers, systems, devices and ways to open a page, in ordinary words. One that is new to
 * this list has its joined words split. */
const SPELLED = {
  ChromeMobile: 'Chrome on a phone or tablet', MobileSafari: 'Safari on an iPhone or iPad', FirefoxMobile: 'Firefox on a phone or tablet', OperaMobile: 'Opera on a phone or tablet',
  ChromeMobileWebview: 'Inside an Android app', MobileSafariWebview: 'Inside an iPhone app', SamsungInternet: 'Samsung Internet', ChromeDerivative: 'Another browser built on Chrome',
  ChromeHeadless: 'Chrome without a window', Facebook: 'Inside the Facebook app', Silk: 'Amazon Silk', MacOSX: 'macOS', ChromeOS: 'ChromeOS', iOS: 'iOS (iPhone, iPad)',
  desktop: 'Computer', mobile: 'Phone', tablet: 'Tablet', navigate: 'A link, bookmark or typed address', reload: 'Reloaded', 'back-forward': 'Back or forward button',
  restore: 'Tab opened again', prerender: 'Loaded ahead by the browser', 'routing-apis': 'Moved without a new load',
};
export function spelled(key) {
  const k = String(key == null ? '' : key);
  return !k ? 'Unknown' : own(SPELLED, k) ? SPELLED[k] : k.replace(/([a-z])([A-Z])/g, '$1 $2');
}
