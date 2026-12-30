/* run_start_tmi2_b.js — the "Three Mile Island" list's SIDE ROUTES (#972, 2026-12-23), FULL STACK. A player who does what the current step says
 * must reach an end on every branch. The follower below reads the list as ui/app.js draws it (the first unchecked row whose `only` holds; its
 * card lit by `cue`) and presses that card. run_start_tmi2.js rides the listed route; these are the ones that had none:
 *   A. the block valve opened at 3 h 56 min and shut at 4 h by hand: the pump start drops the level under 17 %, letdown shuts, the pressurizer fills
 *      (225 safety lifts in ten hours before the LETDOWN step; whether letdown shuts turns on a level point, so the LETDOWN press is gated by run_start_tmi2);
 *   B. ECCS STOP late and ten minutes between presses: cold water over trapped gas (23 safety lifts by 16 h before the early RCP step).
 * MEASURED by hand to ten hours past the end: A 2,243-2,251 psi, B 2,207-2,261 psi, no lift; the gate rides five.
 * INJECTIONS, by hand: the open row's `live` dropped -> A red; the early RCP row's `only` never met -> B red. */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'engines', 'load_mode.js'));
require(path.join(ROOT, 'engines', 'pwr', 'pwr_config.js'));
require(path.join(ROOT, 'layers', 'control', 'control_kernel.js'));
require(path.join(ROOT, 'layers', 'control', 'pwr_control.js'));
require(path.join(ROOT, 'engines', 'pwr', 'pwr_instruments.js'));
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
 'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
].forEach(function (f) { require(path.join(ROOT, 'engines', 'pwr2', f + '.js')); });
require(path.join(ROOT, 'layers', 'simulation_service.js'));
require(path.join(ROOT, 'layers', 'instructor_layer.js'));
['scenarios/start_tmi2.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = globalThis.RD, pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
var rows = []; RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (x) { rows = rows.concat(x.rows); });
var PRESS = { afw: { action: 'set_afw_block', open: true }, stop: { action: 'set_hpi', active: false }, off: { action: 'set_rcp', running: false }, block: { action: 'close_block_valve' },
  restart: { action: 'set_hpi', active: true }, vent: { action: 'open_block_valve' }, heat: { action: 'set_heater', auto: true }, on: { action: 'set_rcp', running: true }, let: { action: 'set_letdown', open: true } };
var ACT = { 4: ['afw', 480], 5: ['stop', 480], 7: ['off', 4380], 10: ['block', 8280], 11: ['restart', 12000], 12: ['stop'], 13: ['restart'], 14: ['vent'], 15: ['on'], 16: ['block'], 17: ['heat'], 18: ['stop'], 19: ['on'], 20: ['let'] };
ck('the follower knows every step of the player\'s', rows.every(function (r, i) { return !r[3].act === !ACT[i]; }));
if (process.env.INJECT === 'old_gas') { rows[16][3].cue[0].any[0].max = 6.6; rows[16][3].done.and.any[0].max = 6.6; }   // the shut row's limit until 1.12.3-rc1
function ride(seed, gap, extra, late, brief) {
  var s = new RD.SimulationService({ seed: seed }), z; s.selectPlant('pwr2', 'three_mile_island', null);
  while (s.simTime < 2) s.advanceCycles(1);
  s.attentionStops = false; s.handleCommand({ action: 'begin_start_script' }); s.timeAcceleration = 60;
  var t0 = s.simTime + 5, last = -9999, shut = null, log = [], end = null, R = { low: Infinity, p0: Infinity, p1: 0, cav: false };
  for (var t = 15; t <= 90000; t += 15) {
    while (s.simTime < t0 + t) z = s.advanceCycles(1);
    var ts = z.true_state, ins = z.instruments, done = z.metadata.start_script.done || [], met = function (c) { return RD.startCondMet(c, ts, ins, null, t); }, cur = -1;
    if (shut && shut.ok === undefined) { shut.ok = done.indexOf(16) >= 0 && done.indexOf(14) >= 0; if (brief) break; }
    while (extra.length && t >= extra[0][0]) s.handleCommand(PRESS[extra.shift()[1]]);
    for (var k = 0; k < rows.length && cur < 0; k++) {
      var o = rows[k][3];
      if (done.indexOf(k) >= 0 || (o.only && ![].concat(o.only).every(met))) continue;
      if (!o.act && rows.some(function (r, j) { return j > k && r[3].act && done.indexOf(j) >= 0; })) continue;
      cur = k;
    }
    if (cur >= 0) end = null;
    if (cur >= 0 && ACT[cur] && t >= (ACT[cur][1] || 0) + (cur === 10 ? (late || 0) * 60 : 0) && t >= last + gap && (brief && cur === 16 ? ins.ctmt_h2 >= 4.1 : [].concat(rows[cur][3].cue || []).every(met))) {
      s.handleCommand(PRESS[ACT[cur][0]]); last = t; log.push(cur + ' at ' + t / 60); if (cur === 16 && !shut) shut = { h2: ins.ctmt_h2, gas: ts.rcs_h2_kg, t: t / 60 };
    }
    if (cur < 0 && end === null) { end = t; R = { low: Infinity, p0: Infinity, p1: 0, cav: false, lifts: ins.safety_lift_count, verdict: RD.startVerdict(RD.FREE_PLAY_STARTS.three_mile_island.list, ts, ins, done) }; }
    if (end !== null) {
      R.cav = R.cav || ts.rcp_cavitating === true; R.low = Math.min(R.low, ts.subcooling_c * 1.8);
      if (t > end + 14400) { R.p0 = Math.min(R.p0, ts.pressure_mpa * 145.038); R.p1 = Math.max(R.p1, ts.pressure_mpa * 145.038); }
      if (t >= end + 18000) break;
    }
  }
  R.shut = shut; R.end = end; R.lifts = ins.safety_lift_count - R.lifts; R.log = log.join(', '); R.rows = log.map(function (x) { return +x.split(' ')[0]; });
  return R;
}
function stable(R) { return R.end !== null && /the plant is stable/.test(R.verdict || '') && !R.cav && R.lifts === 0 && R.low > 25 && R.p0 > 2150 && R.p1 < 2300; }
function txt(R) { return 'end ' + (R.end === null ? 'never' : R.end / 60 + ' min') + ', lifts ' + R.lifts + ', lowest margin ' + R.low.toFixed(0) + ' degF, ' + R.p0.toFixed(0) + '-' + R.p1.toFixed(0) + ' psi; ' + R.log; }
var A = ride(42, 60, [[480, 'stop'], [14160, 'vent'], [14400, 'block']]);
ck('block valve opened and shut at 4 h: the list asks for it again and ends stable', stable(A) && A.rows.indexOf(14) >= 0, txt(A));
var B = ride(7, 600, []);
ck('ten minutes between presses: cold water over the gas asks for the pump before the valve is shut, and the list ends stable', stable(B) && B.rows.indexOf(15) >= 0 && B.rows.indexOf(15) < B.rows.indexOf(16), txt(B));
/* C. RCP ON pressed at 5 h, before the list asks: the pump holds 37 degF of margin at 1,378 psi, and the block valve's card waited for a margin near 0 that never came
 *    (dark to 25 h, seed 42). INJECTION: `pump_running` dropped from the open row's cue -> red (end never). */
var C = ride(42, 60, [[18000, 'on']]), v7 = +((/(?:^|, )14 at ([\d.]+)/.exec(C.log) || [])[1]);
ck('RCP ON pressed at 5 h: the block valve step still comes due at 7 h 30 min, and the list ends stable', stable(C) && v7 >= 450 && v7 <= 452, txt(C));
/* D, E. THE BLOCK VALVE SHUT LATE (review of 1.12.3-rc1): the row says to shut the opened valve at the hydrogen alarm, so a press there ticks it and leaves the opening ticked. D, 17 min late: the alarm comes with more gas left than on time.
 * E, 32 min late: it stands already when the valve is opened. Both press at the gauge's 4.1 %, lit card or not, and stop at the tick; MEASURED by hand to ten hours past the end, seeds 42 / 7: 2,226-2,233 psi, no lift. INJECTION: INJECT=old_gas -> both red. */
function shutTxt(R) { return R.shut ? 'shut at ' + R.shut.t + ' min, hydrogen ' + R.shut.h2.toFixed(2) + ' %, ' + R.shut.gas.toFixed(1) + ' kg left' : 'never shut'; }
var D = ride(7, 15, [], 17, true);
ck('block valve 17 min late: shut at the hydrogen alarm, the step ticks and the opening stays ticked', !!D.shut && D.shut.ok && D.shut.h2 >= 4.1 && D.shut.h2 < 4.2, shutTxt(D));
var E = ride(42, 15, [], 32, true);
ck('block valve 32 min late: the alarm stands at the opening, the valve is shut again at once, the step ticks and the opening stays ticked', !!E.shut && E.shut.ok && E.shut.t < 455, shutTxt(E));
console.log('\n' + pass + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
