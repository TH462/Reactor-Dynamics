/* run_start_short_line.js: A PLAYER WHO READS ONLY THE SHORT LINES of the Three Mile Island list (`line`, scenarios/start_tmi2.js; the bar of a phone, startPhoneLine in ui/app.js) goes through the whole accident. Owner, 2026-12-29: the short version is to
 * "allow the player to see the diagram and exactly what they should do". As run_ckl_phone_line.js does for the walkthroughs.
 * This player knows the bar's words, the clock, the gauges and the lamps they name and the keys, nothing else: no full step, no cue, no route table. Words he cannot read, or a line that never comes true, end the ride.
 * Full stack, no browser. Two seeds to the end of the list and five hours past it (the pressure is judged over the fifth: the heaters need the first four), then three broken lines that must stop him.   node test/run_start_short_line.js [--log] [--seed=N] */
'use strict';
var path = require('path'), ROOT = path.join(__dirname, '..'), LOG = process.argv.indexOf('--log') >= 0, ONLY = +((process.argv.filter(function (a) { return /^--seed=/.test(a); })[0] || '').slice(7) || 0);
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js', 'scenarios/start_tmi2.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = globalThis.RD, pass = 0, fail = 0, L = RD.FREE_PLAY_STARTS.three_mile_island.list, rows = []; L.parts.forEach(function (p) { rows = rows.concat(p.rows); });
function ck(n, ok, note) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + (note ? '\n        ' + note : '')); }
/* what each gauge named in a line reads, in the figures the board shows; a lamp is true or false */
function board(z) { var i = z.instruments, c = z.control_state, t = z.true_state; return { 'Primary pressure': Math.round(i.primary_pressure * 145.038), 'Pressurizer level': Math.round(i.pzr_level), Subcooling: Math.max(0, Math.round(i.subcooling_margin * 1.8)),
  'the hydrogen alarm': (z.alarms || []).some(function (a) { return /hydrogen/i.test(a.id + ' ' + (a.label || a.name || a.message || '')) && a.state !== 'clear'; }), 'the coolant pump': t.pump_running === true, 'the block valve': t.block_valve_open === false, 'Safety injection': t.eccs_pumps_running === false, Letdown: !(t.letdown_flow_actual > 1e-5) }; }
/* one part of "when x is y": true, false, or null for words that are not understood */
function holds(q, b) {
  var m, n = function (x) { return +x.replace(/,/g, ''); }; q = q.trim();
  if ((m = /^(?:with )?(Primary pressure|Pressurizer level|Subcooling)(?: is)? over ([\d,]+) (?:psi|%|\u00b0F)$/.exec(q))) return b[m[1]] > n(m[2]);
  if ((m = /^(Pressurizer level)(?: is)? ([\d,]+) %$/.exec(q))) return b[m[1]] >= n(m[2]);
  if ((m = /^with (Primary pressure) about ([\d,]+) psi or more$/.exec(q))) return b[m[1]] >= n(m[2]) * 0.95;   // "about": within a twentieth
  if ((m = /^(Subcooling) falls to 0$/.exec(q))) return b[m[1]] === 0;
  if (q === 'the hydrogen alarm or the coolant pump is on') return b['the hydrogen alarm'] || b['the coolant pump'];
  if ((m = /^(the block valve|Letdown) is shut$/.exec(q))) return b[m[1]]; if (q === 'Safety injection is stopped') return b['Safety injection'];
  return null;
}
var KEY = [[/^STOP under Safety injection/, { action: 'set_hpi', active: false }], [/^START under Safety injection/, { action: 'set_hpi', active: true }], [/^OFF beside Coolant pump/, { action: 'set_rcp', running: false }], [/^ON beside Coolant pump/, { action: 'set_rcp', running: true }],
  [/^CLOSE beside Block valve/, { action: 'close_block_valve' }], [/^OPEN beside Block valve/, { action: 'open_block_valve' }], [/^AUTO under Heaters/, { action: 'set_heater', auto: true }], [/^OPEN under Letdown/, { action: 'set_letdown', open: true }], [/^OPEN: the auxiliary feed valve/, { action: 'set_afw_block', open: true }]];
/* the line read: { say: null or what is not understood, now: press it now, cmd } */
function read(t, b, clock) {
  if (/^Watch /.test(t)) return { now: false }; var m = /^(.*?)[,:] (?:tap the yellow tag, then )?press (.*)$/.exec(t); if (!m) return { say: t };
  var cmd = KEY.filter(function (k) { return k[0].test(m[2]); })[0]; if (!cmd) return { say: m[2] }; var w = m[1].replace(/^When /, ''), at = /^At ([^,]+?)(?:, (.*))?$/.exec(w), soon = /^or as soon as (.*)$/.exec(at && at[2] || ''), now = true;
  if (at) { var c = RD.startRowTime(at[1]); if (!c) return { say: at[1] }; now = clock >= c.t; w = at[2] || ''; if (soon) { var e = holds(soon[1], b); if (e === null) return { say: soon[1] }; now = now || e; w = ''; } }
  var bad = null; if (w) w.split(/, | and /).forEach(function (q) { var h = holds(q, b); if (h === null) bad = q; else now = now && h; }); return bad ? { say: bad } : { now: now, cmd: cmd[1] };
}
function ride(seed, lines, max) {
  var s = new RD.SimulationService({ seed: seed }), z, R = { log: [], end: null, stop: null, low: 1e9, p0: 1e9, p1: 0, cav: false }; s.selectPlant('pwr2', 'three_mile_island', null); while (s.simTime < 2) s.advanceCycles(1);
  s.attentionStops = false; s.handleCommand({ action: 'begin_start_script' }); s.timeAcceleration = 60; var t0 = s.simTime + 5, last = -1, was = -1, since = 0;
  for (var t = 15; t <= (max || 72000); t += 15) {
    while (s.simTime < t0 + t) z = s.advanceCycles(1); var i = RD.startCurRow(z, rows);
    if (i < 0) { if (R.end === null) { R.end = t; R.lifts = z.instruments.safety_lift_count; R.verdict = RD.startVerdict(L, z.true_state, z.instruments, z.metadata.start_script.done); } if (t > R.end + 14400) { var p = z.true_state.pressure_mpa * 145.038; R.p0 = Math.min(R.p0, p); R.p1 = Math.max(R.p1, p); } R.low = Math.min(R.low, z.true_state.subcooling_c * 1.8); R.cav = R.cav || z.true_state.rcp_cavitating === true; if (t >= R.end + 18000) break; continue; }
    R.end = null; R.low = 1e9; R.p0 = 1e9; R.p1 = 0; R.cav = false; var x = (lines && lines[i]) || rows[i][3].line; if (i !== was) { was = i; since = t; if (LOG) console.log('        ' + (t / 60).toFixed(1) + ' min  ' + x); }
    var q = read(x, board(z), t); if (q.say) { R.stop = 'cannot read "' + q.say + '" in "' + x + '"'; break; } if (t - since > 14400) { R.stop = 'waited four plant-hours on "' + x + '"'; break; }
    if (q.now && t >= last + 60) { last = t; s.handleCommand(q.cmd); R.log.push(i + ' at ' + (t / 60).toFixed(1)); }
  }
  R.lifts = R.end === null ? null : z.instruments.safety_lift_count - R.lifts; return R;
}
function txt(R) { return (R.stop || 'the list ends at ' + (R.end / 60).toFixed(0) + ' min, ' + R.p0.toFixed(0) + ' to ' + R.p1.toFixed(0) + ' psi and subcooling over ' + R.low.toFixed(0) + ' \u00b0F after it, safety valve lifts ' + R.lifts) + '; presses ' + R.log.join(', '); }
/* THE BLOCK VALVE LINE HAS TWO CUES, the time or the pressure: neither may open the valve early (review of 1.13, 2026-12-30: with 200 psi for 2,000 the ride opened it at 3 h 54 min and still ended well) */
var OPEN2 = rows[14][3].line, two = function (t) { var at = function (p, h) { return read(t, { 'Primary pressure': p }, h * 3600); }, a = [at(1990, 4), at(2010, 4), at(1990, 7.4), at(1990, 7.6)]; return a.map(function (q) { return q.say ? '?' : q.now ? 'open' : 'wait'; }).join(' '); };
ck('the block valve is opened at 7 h 30 min or over 2,000 psi, not before', two(OPEN2) === 'wait open wait open', two(OPEN2));
ck('INJECTED 200 psi for 2,000: noticed', two(OPEN2.replace('2,000', '200')) !== 'wait open wait open' && /2,000/.test(OPEN2));
/* 20 °F is where the Low Subcooling Margin alarm stands (11.1 °C, pwr_control.js): the plant stays above it. `cav` asks the pump itself. It was 25; on Linux seed 7 dips to 23.9 °F at 8 h 29 min and climbs again, before and after the lines of 1.13 (MEASURED 2026-12-30 on both) */
(ONLY ? [ONLY] : [42, 7]).forEach(function (sd) { var R = ride(sd); ck('seed ' + sd + ': the short lines alone lead to a stable plant', !R.stop && R.end !== null && /the plant is stable/.test(R.verdict || '') && !R.cav && R.lifts === 0 && R.low > 20 && R.p0 > 2150 && R.p1 < 2300, txt(R)); });
if (!ONLY) {
  var B1 = {}, B2 = {}, B3 = {}; B1[12] = rows[12][3].line.replace('1,300', '3,100'); B2[5] = 'At 8 min, stop the pumps.'; B3[10] = rows[10][3].line.replace('CLOSE', 'OPEN');
  [['another number in the second STOP', B1], ['a line that names no key', B2], ['OPEN for CLOSE at the block valve', B3]].forEach(function (q) { var R = ride(42, q[1], 30000); ck('INJECTED ' + q[0] + ': the player is stuck', !!R.stop, txt(R)); });
}
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
