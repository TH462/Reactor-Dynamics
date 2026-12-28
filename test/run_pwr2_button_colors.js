/* run_pwr2_button_colors.js — WHAT COLOUR A LIT BUTTON IS (owner, 2026-12-22), on the real plant.
 *
 * A lit button on the PWR board says whether its setting fits the plant now: g green, as it should be; w white, off and
 * right; y yellow, abnormal; r red, off when it should not be. O here is the orange "the plant did this by itself", which
 * outranks them. The table is BUTTON_FIT in pwr_board_wiring.js; this runner is its gate.
 *
 * FULL STACK, no browser: SimulationService + control layer + instructor + the shipped engine, buttons pressed through the
 * board driver's own onButton. Snapshots are kept as they come off the plant, and every check reads the driver's answer for
 * a kept snapshot, so the injections can put a broken table over the same plant without running it again.
 *   1 whole boards: every lit button, exactly     2 the casualties     3 one condition at a time (a kept snapshot with a
 *   named reading changed, said so in the name)    4 no flicker: real crossings, and real noise parked on each threshold
 *   5 injections: every colour in the table swapped, every condition cut, every deadband closed; each must redden a check
 *
 * WHAT IT CANNOT SEE: the painted colour (verify_button_paint's subject), and whether the table is the right table.
 *   node test/run_pwr2_button_colors.js */
'use strict';
var fs = require('fs'), path = require('path');
var ROOT = path.join(__dirname, '..'), WIRING = path.join(ROOT, 'ui', 'diagram', 'board', 'pwr_board_wiring.js');
global.window = global;
function el() {
  return { style: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} }, setAttribute: function () {}, removeAttribute: function () {},
           appendChild: function () {}, removeChild: function () {}, addEventListener: function () {}, remove: function () {} };
}
global.document = { createElement: el, createElementNS: el, getElementById: function () { return null; }, querySelector: function () { return null; },
  querySelectorAll: function () { return []; }, addEventListener: function () {}, removeEventListener: function () {}, body: el(), head: el() };
['engines/load_mode.js', 'engines/pwr/pwr_config.js', 'layers/control/control_kernel.js', 'layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js']
  .forEach(function (f) { require(path.join(ROOT, f)); });
['water', 'vtable', 'geometry', 'core', 'loop', 'kinetics', 'fuel', 'reactor', 'sources', 'sg', 'turbine', 'relief', 'condenser', 'cvcs', 'eccs', 'afw',
 'damage', 'protection', 'pressurizer', 'dumpctl', 'break', 'containment', 'rhr', 'true_state', 'instruments', 'feedwater', 'engine', 'shell']
  .forEach(function (f) { require(path.join(ROOT, 'engines', 'pwr2', 'pwr2_' + f + '.js')); });
['layers/instructor_layer.js', 'layers/simulation_service.js', 'scenarios/start_tmi2.js', 'ui/manual_procedures.js', 'ui/diagram/board/pwr_board_data.js']
  .forEach(function (f) { require(path.join(ROOT, f)); });
require(WIRING);
var SRC = fs.readFileSync(WIRING, 'utf8');   /* read with the module, so an edit made during the ride cannot split the two */
var RD = globalThis.RD, PSI = 145.03774;
function F(f) { return (f - 32) * 5 / 9; }

/* every button that can be lit, by the name on the board */
var ID = {
  'ECCS STOP': 'imrldz0wqds', 'ECCS START': 'imrldymb837', 'ECCS AUTO': 'imrle1mc0lk', 'AFW STOP': 'imrmssoa137', 'AFW AUTO': 'imrmssr9ihq',
  'RCP OFF': 'imrsjy59pnu', 'RCP ON': 'imrsjy1m9g', 'RHR ISOLATE': 'ims3xfeye1q', 'RHR ALIGN': 'ims3wg27iif',
  'CHG MANUAL': 'imrprbi6ui1', 'CHG OFF': 'imrqn630s3b', 'CHG AUTO': 'imrmtg3r8ez', 'LTDN SHUT': 'imrmtin8wm3', 'LTDN OPEN': 'imrmtimyxef',
  'FEED MAN': 'imrsgjuh7l0', 'FEED OFF': 'imrsgjwq1q0', 'FEED AUTO': 'imrsgjmrjfg', 'SPRAY MANUAL': 'imro900yzeq', 'SPRAY OFF': 'imro901sddd', 'SPRAY AUTO': 'imro8zestdm',
  'HTR MANUAL': 'imro96ei9hd', 'HTR OFF': 'imro96h8lip', 'HTR AUTO': 'imro969lnex', 'DUMP MAN': 'imrppquqg16', 'DUMP CLOSE': 'imrppqxggbj', 'DUMP AUTO': 'imrppqg6mcc',
  'ADV MAN': 'bdAdvMan', 'ADV CLOSE': 'bdAdvClose', 'ADV AUTO': 'bdAdvAuto', 'TRIP': 'imro8lddxi', 'UNLOAD': 'imro8len0oi', 'LATCH': 'imro8ktzs3u',
  'BORON STOP': 'imrqp6avzkw', 'SLOW': 'imrpk8169ds', 'MED': 'imrpk8grvcz', 'FAST': 'imrpk8kjsjs'
};
var NAMES = Object.keys(ID);

/* ---- the plant ---- */
function keep(s) { return JSON.parse(JSON.stringify({ metadata: s.metadata, instruments: s.instruments, control_state: s.control_state, rps_state: s.rps_state, alarms: s.alarms, automation: s.automation })); }
function world(ic) {
  var svc = new RD.SimulationService({ seed: 0xB0A2D }), snap = null, w = {};
  svc.selectPlant('pwr2', ic || 'hot_full_power', null, undefined); svc.running = true; svc.attentionStops = false;
  w.cmd = function (c) { try { return svc.handleCommand(c); } catch (e) { return { type: 'error', message: String(e && e.message || e) }; } };
  w.snap = function () { return snap; };
  w.go = function (sec, acc) { svc.timeAcceleration = acc || 10; var t = (snap ? snap.metadata.sim_time : 0) + sec; do { snap = svc.tick(); } while (snap.metadata.sim_time < t - 1e-6); return keep(snap); };
  w.film = function (sec, acc) { svc.timeAcceleration = acc || 1; var out = [], t = snap.metadata.sim_time + sec; while (snap.metadata.sim_time < t - 1e-6) { snap = svc.tick(); out.push(keep(snap)); } return out; };
  w.press = function () { for (var i = 0; i < arguments.length; i++) RD.PwrBoardDriver.onButton({ id: ID[arguments[i]] }, {}); };
  w.fail = function (id, sev) { w.cmd({ action: 'inject_failure', failure_id: id, severity: sev || 1 }); };
  RD.PwrBoard = { lastSnapshot: w.snap };
  RD.PwrBoardDriver.onMount(global.document, { cmd: w.cmd, units: function (u) { return u; }, protection: function () { return svc.layer && svc.layer.config; } }, {});
  w.go(10); return w;
}
var S = {}, FILM = {}, w, i;
(function ride() {
  w = world(); S.full = w.go(60); FILM.full = w.film(600);
  w.press('CHG MANUAL', 'SPRAY MANUAL', 'HTR MANUAL', 'FEED MAN', 'DUMP MAN', 'ADV MAN', 'ECCS START', 'BORON STOP'); S.manual = w.go(5);
  w.press('SPRAY OFF', 'HTR OFF', 'DUMP CLOSE', 'ADV CLOSE', 'ECCS STOP', 'LTDN SHUT', 'CHG OFF'); S.off = w.go(5);
  w.press('FEED OFF'); S.feedOff = w.go(2);
  w = world(); w.press('UNLOAD'); S.unload = w.go(2);
  w = world(); w.cmd({ action: 'scram' }); FILM.trip = w.film(600, 5); S.trip = keep(w.snap());
  w.press('RCP OFF', 'FEED OFF'); S.rcpOffHot = w.go(20);
  w = world('hot_zero_power'); S.hzp = w.go(60);
  w = world('hot_shutdown'); S.mode4 = w.go(60);
  w.press('RHR ISOLATE', 'ECCS STOP', 'CHG OFF', 'ADV CLOSE', 'HTR OFF'); S.mode4off = w.go(10);
  w = world('cold_shutdown'); S.cold = w.go(60);
  w.press('RHR ISOLATE', 'ECCS STOP', 'CHG OFF', 'ADV CLOSE', 'HTR OFF'); S.coldOff = w.go(10);
  /* charging stopped at power with letdown open: the level falls through its low alarm and on to the letdown cut */
  w = world(); w.press('CHG OFF'); S.chgOff = w.go(420, 60); FILM.level = w.film(300); S.chgLow = keep(w.snap()); S.ltdnCut = w.go(700, 60);
  /* a large break: injection called for, then stopped by hand while still called for, then started by hand */
  w = world(); w.fail('large_loca'); FILM.loca = w.film(60); S.loca = keep(w.snap());
  w.go(30); w.press('ECCS STOP'); FILM.locaStop = w.film(60); S.locaStop = keep(w.snap());
  w.press('AFW STOP'); w.go(2); w.press('ECCS START'); S.locaStart = w.go(5);
  /* every feedwater source gone: offsite power lost, then AUX FEED STOP with the level still good */
  w = world(); w.fail('loss_of_offsite_power'); FILM.loop = w.film(120, 5); S.loop = keep(w.snap()); w.press('AFW STOP'); S.afwStop = w.go(10);
  /* AUX FEED STOP with nothing feeding: no level starts a pump (owner, 2026-12-23), after a trip and with main feed turned off; then AUTO */
  w = world(); w.cmd({ action: 'scram' }); w.go(900, 30); w.press('FEED OFF', 'AFW STOP'); FILM.dryTrip = w.film(1500, 10);
  w = world(); w.press('FEED OFF'); w.go(300, 10); w.press('AFW STOP'); FILM.dryOff = w.film(1500, 10); w.press('AFW AUTO'); S.dryAuto = w.go(5);
  /* the dump: AUTO pressed after a trip, and the condenser lost at hot zero power */
  w = world(); w.cmd({ action: 'scram' }); w.go(300); S.dumpOpen = keep(w.snap()); w.press('DUMP AUTO'); S.dumpPress = w.go(10);
  w = world('hot_zero_power'); w.fail('loss_of_condenser_vacuum'); FILM.cond = w.film(120, 5); S.cond = keep(w.snap());
  w = world(); w.cmd({ action: 'set_steam_dump', mode: 'pressure' }); S.dumpOnLine = w.go(5);
  /* a load cut with warm circulating water: the condenser interlock goes out and comes back, over and over */
  w = world(); w.cmd({ action: 'set_condenser_cw_temp', c: F(85) }); w.cmd({ action: 'set_load_rate', mwe_per_min: 200 }); w.go(1200, 10); w.cmd({ action: 'set_load_target', mwe: 60 }); FILM.warm = w.film(1500, 5);
  /* Three Mile Island, the crew's own presses: injection stopped at 8 min, the pumps later, both left that way for an hour */
  w = world('three_mile_island'); w.cmd({ action: 'begin_start_script' }); w.go(480, 60);
  w.press('ECCS STOP'); FILM.tmi = w.film(600, 20); S.tmi = keep(w.snap());
  w.press('RCP OFF'); S.tmiRcp = w.go(20); FILM.tmiHour = w.film(3000, 60);
  /* a heatup with RHR left aligned past Mode 3, the pressure held by hand between its two interlocks */
  w = world('hot_shutdown'); w.cmd({ action: 'set_rhr_hx', pct: 0 }); w.press('RCP ON', 'SPRAY OFF', 'LTDN OPEN'); w.cmd({ action: 'set_heater', power_pct: 50 }); FILM.heat = [];   /* the preset stands in MANUAL at 8.9 %, so the button alone keeps that (#865) */
  for (i = 0; i < 200 && w.snap().instruments.tavg < F(352); i++) {
    S.rhrHot = w.go(60, 60); var p = S.rhrHot.instruments.primary_pressure * PSI - 14.7;
    if (S.rhrHot.instruments.tavg > F(340)) FILM.heat = FILM.heat.concat(w.film(20, 5));
    if (p > 500) w.press('HTR OFF'); else if (p < 450) w.press('HTR MANUAL');
  }
})();

/* ---- the checks: (0, eval) of the wiring swaps RD.PwrBoardDriver, so everything asks for it by name each time ---- */
var rec, BOLD = '\x1b[1m', RED = '\x1b[31m', GREEN = '\x1b[32m', RST = '\x1b[0m', quiet = false;
function ck(name, ok, note) { rec.push({ name: name, ok: !!ok }); if (!quiet) console.log((ok ? '  ' + GREEN + 'PASS' : '  ' + RED + 'FAIL') + RST + '  ' + name + (ok || !note ? '' : '  -- ' + note)); }
function forget() { RD.PwrBoardDriver.buttonFit({ id: ID['ECCS STOP'] }, { metadata: { sim_time: 1e12 }, instruments: {}, control_state: { eccs_auto: false } }); }   // the next snapshot is earlier: a fresh history
function color(s, n) { var D = RD.PwrBoardDriver, it = { id: ID[n] }; return D.buttonActuated(it, s) ? 'O' : D.buttonFit(it, s); }
function at(s, n) { forget(); return color(s, n); }
function board(s) { forget(); var o = {}; NAMES.forEach(function (n) { var c = color(s, n); if (c) (o[c] = o[c] || []).push(n); }); return ['g', 'w', 'y', 'r', 'O'].map(function (c) { return o[c] ? c + ': ' + o[c].sort().join(', ') : null; }).filter(Boolean).join(' | '); }
function want(o) { return ['g', 'w', 'y', 'r', 'O'].map(function (c) { return o[c] ? c + ': ' + o[c].slice().sort().join(', ') : null; }).filter(Boolean).join(' | '); }
function whole(name, s, o) { var a = board(s), b = want(o); ck(name, a === b, 'got  ' + a + '\n          want ' + b); }
function is(name, s, n, c) { var a = at(s, n); ck(name + ': ' + n + ' = ' + c, a === c, 'got ' + a); }
/* a kept snapshot with named fields changed. Made once and kept: the injections ask for the same ones 80 times */
var MADE = [], madeAt = 0;
function made(f) { if (!MADE[madeAt]) MADE[madeAt] = f(); return MADE[madeAt++]; }
function edit(s, ins, cs, more) { return made(function () { return edited(s, ins, cs, more); }); }
function edited(s, ins, cs, more) { var o = JSON.parse(JSON.stringify(s)); Object.assign(o.instruments, ins || {}); Object.assign(o.control_state, cs || {}); if (more) more(o); return o; }
/* the changes of one button over a film: 'y>r>y' */
function course(film, n) { forget(); var out = []; film.forEach(function (s) { var c = color(s, n) || '-'; if (out[out.length - 1] !== c) out.push(c); }); return out.join('>'); }
/* real noise: a steady plant's reading about its own mean, parked on a threshold */
function parked(base, field, center) {
  var v = FILM.full.map(function (s) { return s.instruments[field]; }), m = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
  return v.filter(function (x, k) { return k % 2 === 0; }).map(function (x, k) { var o = {}; o[field] = center + x - m; return edited(base, o, null, function (q) { q.metadata.sim_time = k; q.alarms = []; }); });
}
function at350(o) { return Object.assign({ tavg: F(400), primary_pressure: 2000 / PSI, steam_pressure: 600 / PSI, sg_level: 50, pzr_level: 50, pzr_level_dev: 0, power_range: 0 }, o || {}); }

function suite() {
  rec = []; madeAt = 0;
  /* 1. WHOLE BOARDS */
  var AUTO = ['ECCS AUTO', 'CHG AUTO', 'LTDN OPEN', 'FEED AUTO', 'SPRAY AUTO', 'HTR AUTO', 'ADV AUTO', 'RCP ON'];
  whole('full power: green and white only', S.full, { g: AUTO.concat('DUMP AUTO', 'LATCH', 'AFW AUTO'), w: ['RHR ISOLATE', 'MED'] });
  ck('full power, 10 minutes: never a yellow or a red', (function () { forget(); return FILM.full.every(function (s) { return NAMES.every(function (n) { var c = color(s, n); return c !== 'y' && c !== 'r'; }); }); })());
  whole('ten minutes after a trip: everything fits, the dump holding temperature too', S.trip,
    { g: AUTO.concat('DUMP AUTO'), w: ['RHR ISOLATE', 'TRIP', 'MED'], O: ['AFW AUTO'] });
  whole('hot zero power', S.hzp, { g: ['ECCS AUTO', 'AFW AUTO', 'CHG AUTO', 'LTDN OPEN', 'SPRAY AUTO', 'HTR AUTO', 'ADV AUTO', 'RCP ON', 'DUMP AUTO'], w: ['RHR ISOLATE', 'FEED OFF', 'TRIP', 'MED'] });
  whole('cooling down, Mode 4', S.mode4, { g: ['ECCS AUTO', 'RHR ALIGN', 'CHG AUTO', 'ADV AUTO', 'HTR MANUAL'], w: ['AFW STOP', 'FEED OFF', 'TRIP', 'MED', 'DUMP CLOSE'], y: ['RCP OFF', 'LTDN SHUT', 'SPRAY OFF'] });
  whole('cold, Mode 5', S.cold, { g: ['ECCS AUTO', 'RHR ALIGN', 'CHG AUTO', 'ADV AUTO', 'HTR MANUAL'], w: ['AFW STOP', 'RCP OFF', 'LTDN SHUT', 'FEED OFF', 'SPRAY OFF', 'DUMP CLOSE', 'TRIP', 'MED'] });
  whole('every MANUAL at full power is yellow, and so is ECCS START with nothing calling for it', S.manual,
    { g: ['RCP ON', 'LTDN OPEN', 'LATCH', 'AFW AUTO'], w: ['RHR ISOLATE', 'BORON STOP', 'MED'], y: ['ECCS START', 'CHG MANUAL', 'FEED MAN', 'SPRAY MANUAL', 'HTR MANUAL', 'DUMP MAN', 'ADV MAN'] });
  whole('every OFF at full power is yellow', S.off,
    { g: ['RCP ON', 'LATCH', 'AFW AUTO'], w: ['RHR ISOLATE', 'BORON STOP', 'MED'], y: ['ECCS STOP', 'CHG OFF', 'LTDN SHUT', 'FEED MAN', 'SPRAY OFF', 'HTR OFF', 'DUMP CLOSE', 'ADV CLOSE'] });
  is('main feed stopped at power', S.feedOff, 'FEED OFF', 'r'); is('main feed stopped after the trip', S.rcpOffHot, 'FEED OFF', 'w');
  is('the turbine being unloaded', S.unload, 'UNLOAD', 'w');
  ['RHR ISOLATE', 'ECCS STOP', 'CHG OFF', 'HTR OFF'].forEach(function (n) { is('Mode 4, set by hand', S.mode4off, n, 'y'); }); is('Mode 4, set by hand', S.mode4off, 'ADV CLOSE', 'w');
  is('cold, set by hand', S.coldOff, 'RHR ISOLATE', 'r'); ['ECCS STOP', 'CHG OFF', 'ADV CLOSE', 'HTR OFF'].forEach(function (n) { is('cold, set by hand', S.coldOff, n, 'w'); });
  is('RHR left aligned into Mode 3, ' + (S.rhrHot.instruments.primary_pressure * PSI - 14.7).toFixed(0) + ' psig', S.rhrHot, 'RHR ALIGN', 'r');
  (function () {   // the rod speed keys are a plain highlight, whichever is picked
    var D = RD.PwrBoardDriver; ['SLOW', 'FAST', 'MED'].forEach(function (n) { D.onButton({ id: ID[n] }, {}); is('rod speed picked', S.full, n, 'w'); });
  })();
  [['cold', S.cold], ['Mode 4', S.mode4]].forEach(function (r) {   // the idle heat is right there; more climbs to the relief valve
    is(r[0] + ', heaters by hand at 20 %', edit(r[1], null, { heater_power_pct: 20 }), 'HTR MANUAL', 'y'); });
  is('hot, heaters by hand at 9 %', edit(S.manual, null, { heater_power_pct: 9 }), 'HTR MANUAL', 'y');
  /* 2. THE CASUALTIES */
  is('coolant pump stopped, hot', S.rcpOffHot, 'RCP OFF', 'r');
  is('charging off, level still good', S.chgOff, 'CHG OFF', 'y'); is('charging off, level low alarm in', S.chgLow, 'CHG OFF', 'r');
  is('the low level shut letdown', S.ltdnCut, 'LTDN SHUT', 'w');
  is('large break, injection running by itself', S.loca, 'ECCS AUTO', 'O'); is('large break', S.loca, 'LTDN SHUT', 'w');
  ck('large break, STOP pressed: the press reset the latch, and pressure is still below the setpoint', S.locaStop.control_state.si_actuated === false && S.locaStop.instruments.primary_pressure * PSI < 1715);
  is('large break, STOP pressed', S.locaStop, 'ECCS STOP', 'r'); is('large break, STOP then START by hand', S.locaStart, 'ECCS START', 'g');
  ck('offsite power lost, aux feed stopped: the press reset its latch and the level is good', S.afwStop.control_state.afas_actuated === false && S.afwStop.instruments.sg_level > 30);
  is('offsite power lost, aux feed stopped, level still good', S.afwStop, 'AFW STOP', 'r');
  [['after a trip, aux feed stopped', FILM.dryTrip], ['main feed off, aux feed stopped', FILM.dryOff]].forEach(function (r) {
    var c = course(r[1], 'AFW STOP'), low = Math.min.apply(null, r[1].map(function (s) { return s.instruments.sg_level; })), ran = r[1].filter(function (s) { return s.instruments.afw_pump_running; }).length;
    ck(r[0] + ': STOP stays red, and the level falls through 17 % with no pump starting', c === 'r' && low < 17 && ran === 0, c + ', lowest ' + low.toFixed(1) + ' %, pump running in ' + ran);
  });
  is('AUTO pressed on that dry generator', S.dryAuto, 'AFW STOP', null); ck('...and the motor-driven pump runs', S.dryAuto.instruments.afw_pump_running === true);
  ck('a large break: AUX FEED STOP is never lit with the selector in AUTO', course(FILM.loca, 'AFW STOP') === '-', course(FILM.loca, 'AFW STOP'));
  ck('the dump is open five minutes after a trip, in its trip controller', S.dumpOpen.control_state.steam_dump_pct > 2 && S.dumpOpen.control_state.steam_dump_mode === 'tavg' && S.dumpOpen.control_state.steam_dump_off_normal === true);
  is('...holding temperature', S.dumpOpen, 'DUMP AUTO', 'g'); is('AUTO pressed after the trip', S.dumpPress, 'DUMP AUTO', 'g');
  is('steam-pressure mode with the turbine on line', S.dumpOnLine, 'DUMP AUTO', 'y');
  is('the condenser lost at hot zero power', S.cond, 'DUMP AUTO', 'y'); is('offsite power lost, and the condenser with it', S.loop, 'DUMP AUTO', 'y');
  ck('Three Mile Island: ECCS STOP is red from the press at 8 minutes through the next hour, no exception', course(FILM.tmi, 'ECCS STOP') === 'r' && course(FILM.tmiHour, 'ECCS STOP') === 'r', course(FILM.tmi, 'ECCS STOP') + ' ' + course(FILM.tmiHour, 'ECCS STOP'));
  ck('Three Mile Island: the pumps are stopped with the loop at saturation', S.tmiRcp.instruments.subcooling_margin < 1, S.tmiRcp.instruments.subcooling_margin.toFixed(1) + ' C');
  is('Three Mile Island, hot and saturated', S.tmiRcp, 'RCP OFF', 'r');
  /* 3. ONE CONDITION AT A TIME: a kept snapshot with the named reading changed */
  var B = edit(S.off, at350()), A = function (id) { return function (o) { o.alarms = [{ id: id, state: 'unacked' }]; }; };
  /* a dump that is shut (2026-12-26): white in a heatup, yellow wherever the plant needs it. The shut dumps of a hot plant are in the whole boards above */
  var SH = edit(B, { rps_scrammed: true, steam_dump_valve: 0, adv_valve: 0 }, { steam_dump_setpoint: 1020 / PSI });
  [['DUMP CLOSE', 'steam_dump_valve'], ['ADV CLOSE', 'adv_valve']].forEach(function (r) { var v = {}; v[r[1]] = 40;
    is('heating up at 400 F, shut', SH, r[0], 'w'); is('...at normal temperature', edit(SH, { tavg: F(547), steam_pressure: 1018 / PSI }), r[0], 'y');
    is('...with the valve still open', edit(SH, v), r[0], 'y'); is('...cold, with the valve still open', edit(SH, Object.assign({ tavg: F(150) }, v)), r[0], 'y');
    is('...the reactor making power', edit(SH, { rps_scrammed: false, power_range: 3 }), r[0], 'y'); is('...3 % on the way down from a trip', edit(SH, { power_range: 3 }), r[0], 'w');
    is('...steam near the safety valves', edit(SH, { steam_pressure: 1070 / PSI }, { steam_dump_setpoint: 1100 / PSI, adv_setpoint: 1100 / PSI }), r[0], 'y'); });
  is('cooling down with the dump set to 120 psi, shut at 400 F', edit(SH, null, { steam_dump_setpoint: 120 / PSI }), 'DUMP CLOSE', 'y'); is('...and the other dump, which holds 1040 psi', edit(SH, null, { steam_dump_setpoint: 120 / PSI }), 'ADV CLOSE', 'w');
  is('steam above what the atmospheric dump holds', edit(SH, null, { adv_setpoint: 500 / PSI }), 'ADV CLOSE', 'y');
  is('nothing calls for injection', B, 'ECCS STOP', 'y');
  is('its latch alone', edit(B, null, { si_actuated: true }), 'ECCS STOP', 'r');
  is('low pressure alone', edit(B, { primary_pressure: 1700 / PSI }), 'ECCS STOP', 'r');
  is('low steam pressure alone', edit(B, { steam_pressure: 300 / PSI }), 'ECCS STOP', 'r');
  is('low pressure with that signal blocked for a cooldown', edit(B, { primary_pressure: 1700 / PSI }, null, function (o) { o.rps_state.trip_blocks.si_trip = true; }), 'ECCS STOP', 'y');
  is('high containment pressure, which no block holds off', edit(B, null, null, function (o) { A('ctmt_press_hi')(o); o.rps_state.trip_blocks.si_trip = true; }), 'ECCS STOP', 'r');
  is('cold, at low pressure', edit(B, { tavg: F(150), primary_pressure: 400 / PSI, steam_pressure: 3 / PSI }), 'ECCS STOP', 'w');
  is('level good, nothing shut it', B, 'LTDN SHUT', 'y');
  [['after an injection reset', { si_rearm_blocked: true }], ['while injection is latched', { si_actuated: true }], ['by the low level cut', { letdown_isolated: true }]].forEach(function (r) { is('letdown shut ' + r[0], edit(B, null, r[1]), 'LTDN SHUT', 'w'); });
  is('letdown shut at low level', edit(B, { pzr_level: 15 }), 'LTDN SHUT', 'w');
  is('level 21 points under its program', edit(B, { pzr_level_dev: -21 }), 'CHG OFF', 'r'); is('level 15 %', edit(B, { pzr_level: 15 }), 'CHG OFF', 'r');
  ['pzr_level_low', 'pzr_level_cutoff', 'pzr_level_lolo'].forEach(function (id) { is('alarm ' + id + ' in', edit(B, null, null, A(id)), 'CHG OFF', 'r'); });
  var X = edit(B, null, { afw_auto: false });
  is('aux feed out of AUTO, 400 F', X, 'AFW STOP', 'r'); is('aux feed out of AUTO, 300 F', edit(X, { tavg: F(300) }), 'AFW STOP', 'w'); is('aux feed out of AUTO, 150 F', edit(X, { tavg: F(150) }), 'AFW STOP', 'w');
  is('aux feed latch in', edit(B, null, { afas_actuated: true }, null), 'AFW AUTO', 'O');
  (function () {   // the 20 seconds, on a history: the interlock in, out at t = 100, back for one reading, out again
    var h = [[99, true], [100, false], [119, false], [120, false], [121, true], [122, false], [141, false], [142, false]].map(function (r) { return edit(S.full, null, { steam_dump_c9: r[1] }, function (o) { o.metadata.sim_time = r[0]; }); });
    forget(); var c = h.map(function (s) { return color(s, 'DUMP AUTO'); }).join('');
    ck('the condenser interlock goes out: yellow after 20 seconds without a break, not before', c === 'gggygggy', c);
  })();
  (function () {   // the 3 seconds of the mode term: steam-pressure mode with the turbine on line from t = 100
    var h = [99, 100, 101, 102, 103.2].map(function (t) { return edit(S.full, null, { steam_dump_off_normal: t >= 100 }, function (o) { o.metadata.sim_time = t; }); });
    forget(); var c = h.map(function (s) { return color(s, 'DUMP AUTO'); }).join('');
    ck('the dump is left in the wrong state at power: yellow after 3 seconds, not before', c === 'ggggy', c);
  })();
  ck('the load cut with warm circulating water: the interlock does go out and come back', FILM.warm.filter(function (s, k) { return k && s.control_state.steam_dump_c9 !== FILM.warm[k - 1].control_state.steam_dump_c9; }).length > 10);
  is('RHR aligned hot, below its open interlock', edit(S.rhrHot, { primary_pressure: 300 / PSI }), 'RHR ALIGN', 'g');
  is('RHR aligned at 300 F, above that pressure', edit(S.rhrHot, { tavg: F(300) }), 'RHR ALIGN', 'g');
  is('main feed off at 10 % power', edit(S.feedOff, { power_range: 10, rps_scrammed: false }), 'FEED OFF', 'r'); is('main feed off at 10 % on the way down from a trip', edit(S.feedOff, { power_range: 10, rps_scrammed: true }), 'FEED OFF', 'w');
  is('main feed off at 2 % power', edit(S.feedOff, { power_range: 2, rps_scrammed: false }), 'FEED OFF', 'w');
  /* 4. NO FLICKER */
  ck('charging off as the level falls through its alarm: yellow, then red, once', course(FILM.level, 'CHG OFF') === 'y>r', course(FILM.level, 'CHG OFF'));
  [['full power', FILM.full], ['ten minutes after a trip', FILM.trip], ['offsite power lost', FILM.loop], ['the condenser lost', FILM.cond], ['a large break', FILM.loca], ['...stopped', FILM.locaStop], ['Three Mile Island', FILM.tmi], ['its next hour', FILM.tmiHour], ['the heatup through Mode 3', FILM.heat], ['a load cut with 85 F circulating water', FILM.warm]].forEach(function (r) {
    var bad = NAMES.map(function (n) { return n + ' ' + course(r[1], n); }).filter(function (x) { var c = x.slice(x.lastIndexOf(' ') + 1).split('>'); return !(r[1] === FILM.heat && /^HTR/.test(x)) &&   /* pressed by hand there */
         c.some(function (y, k) { return c.indexOf(y) !== k; }); });
    ck('no button comes back to a colour it left, ' + r[0], !bad.length, bad.join('; '));
  });
  var O = edit(S.off, at350()), hotRcp = edit(S.rcpOffHot, at350()), rhr = edit(S.rhrHot, at350()), fo = edit(S.feedOff, at350({ rps_scrammed: false }));
  [['tavg', F(350), F(345), hotRcp, 'RCP OFF', 'r', 'y'], ['tavg', F(200), F(205), hotRcp, 'RCP OFF', 'w', 'y'], ['power_range', 5, 3, fo, 'FEED OFF', 'r', 'w'],
   ['primary_pressure', 1715 / PSI, 1765 / PSI, O, 'ECCS STOP', 'r', 'y'], ['steam_pressure', 327.7 / PSI, 347.7 / PSI, O, 'ECCS STOP', 'r', 'y'],
   ['tavg', F(350), F(345), edit(O, null, { afw_auto: false }), 'AFW STOP', 'r', 'w'], ['pzr_level_dev', -20, -16, O, 'CHG OFF', 'r', 'y'], ['pzr_level', 17, 21, O, 'CHG OFF', 'r', 'y'],
   ['primary_pressure', 449.7 / PSI, 439.7 / PSI, rhr, 'RHR ALIGN', 'r', 'g'],
   ['tavg', 278.0, 280.8, SH, 'DUMP CLOSE', 'w', 'y'], ['steam_pressure', 7.33, 7.19, edit(SH, null, { steam_dump_setpoint: 1200 / PSI }), 'DUMP CLOSE', 'y', 'w'],
   ['steam_pressure', 500 / PSI + 0.07, 500 / PSI, edit(SH, null, { steam_dump_setpoint: 500 / PSI }), 'DUMP CLOSE', 'y', 'w']].forEach(function (r) {
    var c = [r[1], (r[1] + r[2]) / 2, r[2]].map(function (x) { return course(made(function () { return parked(r[3], r[0], x); }), r[4]); });
    ck(r[4] + ' with ' + r[0] + ' parked on its threshold, noise and all: one change at most', c.every(function (x) { return x.split('>').length <= 2; }), c.join('  '));
    var past = {}, back = {}, d = r[1] - r[2]; past[r[0]] = r[1] + d; back[r[0]] = r[2] - d;
    var p1 = edit(r[3], past, null, function (q) { q.alarms = []; }), p2 = edit(r[3], back, null, function (q) { q.alarms = []; });   // both made whatever the answers: fixtures are kept by order
    ck('...and it does change across it: ' + r[5] + ' past, ' + r[6] + ' back', at(p1, r[4]) === r[5] && at(p2, r[4]) === r[6]);
  });
  return rec;
}
console.log('\n' + BOLD + 'WHAT COLOUR A LIT BUTTON IS, on the real plant' + RST);
suite();
var nFail = rec.filter(function (r) { return !r.ok; }).length, nAll = rec.length, nPass = nAll - nFail;
require('./mut_flags.js').requireCleanRun(nFail, '  run_pwr2_button_colors: ' + nPass + ' passed, ' + nFail + ' failed  (' + nAll + ' checks)');

/* 5. THE INJECTIONS. Every quoted colour in the table, swapped for another; then every condition and deadband by hand. */
var MUTS = [], a = SRC.indexOf('  var BUTTON_FIT = {'), z = SRC.indexOf('\n  };', a), TABLE = SRC.slice(a, z);
TABLE.replace(/'([gwyr])'/g, function (m, c, k) {
  MUTS.push(['colour ' + c + ' at ' + (TABLE.slice(0, k).split('\n').length) + ' (' + TABLE.slice(0, k).match(/\b((?:im|bd)\w+):/g).pop() + ' ' + k + ')', SRC.slice(0, a + k) + "'" + (c === 'g' ? 'y' : c === 'y' ? 'r' : 'g') + "'" + SRC.slice(a + k + 3)]); return m;
});
function mut(name, from, to) { if (SRC.split(from).length !== 2) throw new Error('anchor: ' + name); MUTS.push([name, SRC.split(from).join(to)]); }
mut('the injection latch is not read', "o.siCalled = c.si_actuated === true ||", 'o.siCalled =');
mut('containment pressure is not read', "|| alarmIn(s, 'ctmt_press_hi') || (!blocks", '|| (!blocks');
mut('the block is not read', '(!blocks.si_trip && !o.cold &&', '(!o.cold &&');
mut('low pressure is read cold too', '(!blocks.si_trip && !o.cold &&', '(!blocks.si_trip &&');
mut('low pressure is not read (the call vanishes on the press)', '(o.loPress || o.loSteam)', '(o.loSteam)');
mut('low steam pressure is not read', '(o.loPress || o.loSteam)', '(o.loPress)');
mut('a scenario exception', 'o.siHeld = c.si_rearm_blocked === true;', "o.siHeld = c.si_rearm_blocked === true; if (s.metadata.start_script) o.siCalled = false;");
mut('the reset hold is not read', 'c.siHeld || ', ''); mut('the letdown cut is not read', ' || c.ltdnCut', '');
mut('the low level is not read for letdown', 'c.siHeld || c.pzrLow', 'c.siHeld');
mut('aux feed: STOP lights off the pump, not the selector (as it was)', 'active: function (s) { return !afwArmed(s); }', 'active: function (s) { return !(IN(s).afw_active || IN(s).afw_pump_running); }');
mut('dump: yellow after every trip (as it was)', 'c.steam_dump_off_normal === true && !i.turbine_tripped', 'c.steam_dump_off_normal === true');
mut('dump: the mode is not read', 'f.c9Lost || f.dumpOff', 'f.c9Lost'); mut('dump: the condenser is not read', 'f.c9Lost || f.dumpOff', 'f.dumpOff');
mut('dump: no hold on the condenser', 'var FIT_C9_HOLD_S = 20;', 'var FIT_C9_HOLD_S = 0;'); mut('dump: no hold on the mode', 'now - o.offSince >= FIT_HOLD_S', 'true');
mut('RHR: pressure is not read', 'c.hot && c.aboveRhr', 'c.hot'); mut('RHR: temperature is not read', 'c.hot && c.aboveRhr', 'c.aboveRhr');
mut('feed: the trip is not read', "i.rps_scrammed !== true && band('atPower'", "band('atPower'");
["alarmIn(s, 'pzr_level_low') || ", "alarmIn(s, 'pzr_level_cutoff') || ", "o.lvlDev || ", "o.lvlLow || "].forEach(function (x) { mut('level: without ' + x, x, ''); });
mut('level: without the low-low alarm', " || alarmIn(s, 'pzr_level_lolo');", ';');
[["i.tavg, FIT_F(350), FIT_F(345)", "i.tavg, FIT_F(350), FIT_F(349.9)"], ["i.tavg, FIT_F(200), FIT_F(205)", "i.tavg, FIT_F(200), FIT_F(200.1)"], ['i.power_range, 5, 3', 'i.power_range, 5, 4.99'],
 ['|| 1715) + 50) / psi', '|| 1715) + 0.1) / psi'], ['|| 327.7) + 20) / psi', '|| 327.7) + 0.1) / psi'],
 ['i.pzr_level_dev, -20, -16', 'i.pzr_level_dev, -20, -19.99'], ['i.pzr_level, 17, 21', 'i.pzr_level, 17, 17.01'], ['(rp + 10) / psi, rp / psi', '(rp + 10) / psi, (rp + 9.9) / psi']]
  .forEach(function (r) { mut('deadband closed: ' + r[0], r[0], r[1]); });
mut('the alarm alone, no deadband of its own (the shipped-first form)', 'o.pzrLow = o.lvlDev || o.lvlLow || ', 'o.pzrLow = ');
mut('dump shut: the valve is not read', "c[id + 'Open'] ? 'y' : ", ''); mut('dump shut: the temperature is not read', 'c.belowTemp && ', ''); mut('dump shut: power is not read', ' && !c.making', '');
mut('dump shut: the safety valves are not thought of', ' && !c.sgNear', ''); mut('dump shut: its own setting is not read', " && !c[id + 'Wants']", ''); mut('dump shut: a trip is taken for power', "o.making = i.rps_scrammed !== true && ", 'o.making = ');
mut('dump shut: the wrong setting', 'i.steam_pressure - c.adv_setpoint', 'i.steam_pressure - c.steam_dump_setpoint');
mut('deadband closed: normal temperature', 'nt, nt + 2.8', 'nt, nt + 0.01'); mut('deadband closed: near the safety valves', 'hi, hi - 0.14', 'hi, hi - 0.001'); mut('deadband closed: the dump setting', 'c.steam_dump_setpoint, 0.07, 0)', 'c.steam_dump_setpoint, 0.001, 0)');
quiet = true; var blind = 0, t1 = Date.now();
console.log('\ninjections (' + MUTS.length + '):');
MUTS.forEach(function (m) {
  (0, eval)(m[1]); var red; try { red = suite().filter(function (r) { return !r.ok; }).length; } catch (e) { red = 0; console.log('  threw: ' + e.message); }
  if (!red) { blind++; console.log('  BLIND TO  ' + m[0]); }
});
(0, eval)(SRC);
if (process.env.TIMES) console.log('injections ' + (Date.now() - t1) + ' ms, all ' + process.uptime().toFixed(0) + ' s');
console.log('  ' + (MUTS.length - blind) + '/' + MUTS.length + ' caught' + (blind ? '  ** BLIND SPOTS -- GATE FAILS **' : ''));
console.log('  run_pwr2_button_colors: ' + nPass + ' passed, ' + nFail + ' failed  (' + nAll + ' checks)');
process.exit(nFail || blind ? 1 : 0);
