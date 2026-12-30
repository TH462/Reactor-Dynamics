/* run_start_row_stops.js: THE ALARMS A DUE ROW OF A SCENARIO'S LIST NAMES (`stops`, scenarios/start_tmi2.js; `_rowStops`, layers/simulation_service.js; playthrough of 1.13, 2026-12-30, S-2).
 * MEASURED before, Three Mile Island played at 60x to the hydrogen alarm: between 7 h 48 and 8 h 16 Subcooling Lost came and went and took the clock 10 times (seed 42) and 9 times (seed 7); the hydrogen alarm at 10 h 10, for which the row waits, did not
 * stop it. Since: one stop for each on both seeds. Here the alarms are put in by hand on a lit board, on the real service with the row due, so that it takes seconds. Each rule is taken out of the source once (INJECTED).   Run: node test/run_start_row_stops.js */
'use strict';
var fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), pass = 0, fail = 0;
require('../engines/load_mode.js'); require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js'].forEach(function (f) { require(path.join(ROOT, f)); });
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? 'PASS' : 'FAIL') + '  ' + n + '   (' + JSON.stringify(d) + ')'); }
var hit = 0, PRIO = { subcooling_lost: 'critical', ctmt_h2_hi: 'warning', pzr_level_lo: 'critical', probe: 'warning' };
function load(f, inj) { var t = fs.readFileSync(path.join(ROOT, f), 'utf8'); if (inj && inj[0] === f) { hit = t.split(inj[1]).length - 1; t = t.split(inj[1]).join(inj[2]); } (0, eval)(t); }
/* a plant at full power with a caution-free board made lit by a standing warning; the row of `line` is due; the alarms of `seq` come in and go. Returns the speed after each */
function ride(line, seq, speed, inj, before) {
  load('layers/simulation_service.js', inj); load('scenarios/start_tmi2.js', inj); var RD = globalThis.RD, s = new RD.SimulationService({ seed: 42 }), on = {}, out = []; s.selectPlant('pwr2', 'three_mile_island', null); while (s.simTime < 2) s.advanceCycles(1);
  var rows = []; RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (p) { rows = rows.concat(p.rows); }); var at = rows.findIndex(function (r) { return r[3].line.indexOf(line) >= 0; }), all = rows.map(function (r, i) { return i; }).slice(0, at);
  s.startScript.armed_at = s.simTime; s.startScript.fired = 1; s.startScript.done = all; var cur = function () { return RD.startCurRow({ metadata: { start_script: s.startScript }, true_state: s.engine.getTrueState(), instruments: s.engine.getInstruments() }, rows); };
  if (before) for (var k = at - 1; k >= 0; k--) { s.startScript.done = all.filter(function (i) { return i !== k; }); if (cur() === k) { at = k; break; } }   // an earlier step of the player's is due
  s._checkStartRows = function () {}; s._stepStartScript = function () { return false; };   // the accident itself is not needed, only its list
  var sv = null, stub = function () { var real = s.layer.getAlarms.bind(s.layer); s.layer.getAlarms = function () { return real().concat([{ id: 'standing', state: 'active_acknowledged', priority: 'warning', label: 'Standing' }], Object.keys(on).filter(function (k) { return on[k]; }).map(function (k) { return { id: k, state: 'active_unacknowledged', priority: PRIO[k], label: k }; })); }; }; stub();
  s.attentionStops = true; var go = function (n) { for (var i = 0; i < n; i++) s.advanceCycles(1); }; s.handleCommand({ action: 'set_speed', value: speed }); go(3); if (cur() !== at) throw new Error('the row is not due');
  seq.forEach(function (id) {
    if (id === 'next row') { s.startScript.done.push(at); return; } if (id === 'save') { sv = JSON.parse(JSON.stringify(s.saveState())); return; } if (id === 'load') { s.loadState(sv); stub(); return; } if (id === 'wait') { go(20); return; } var short = /!$/.test(id); id = id.replace('!', ''); s.handleCommand({ action: 'set_speed', value: speed }); s.timeAcceleration = speed;
    on[id] = true; go(2); var q = s.assembleSnapshot().alarms.some(function (a) { return a.id === id && a.state !== 'clear'; }); out.push(id + (s.timeAcceleration < speed ? ' stops' : ' rides') + (q ? '' : ' NOT LISTED')); on[id] = false; s.timeAcceleration = speed; go(1); var t = s.simTime; while (!short && s.simTime < t + 330) go(1);   // past the five minutes of the general rule
  });
  return out.join(', ');
}
var SHUT = 'When the hydrogen alarm or the coolant pump is on';
var SEQ = ['subcooling_lost', 'subcooling_lost', 'pzr_level_lo', 'probe', 'subcooling_lost', 'ctmt_h2_hi', 'ctmt_h2_hi'], WANT = 'subcooling_lost stops, subcooling_lost rides, pzr_level_lo stops, probe rides, subcooling_lost rides, ctmt_h2_hi stops, ctmt_h2_hi rides';
var svc = 'layers/simulation_service.js', r = ride(SHUT, SEQ, 60); ck('60x, a lit board, the row waits for the hydrogen alarm: each alarm it names stops the clock once and is listed each time; another critical one stops it, another warning does not', r === WANT, r);
r = ride(SHUT, ['subcooling_lost', 'subcooling_lost', 'next row', 'subcooling_lost'], 60); ck('with the next row due the same alarm stops it again', r === 'subcooling_lost stops, subcooling_lost rides, subcooling_lost stops', r);
var BACK = ['save', 'ctmt_h2_hi', 'load', 'wait', 'ctmt_h2_hi'], TWO = 'ctmt_h2_hi stops, ctmt_h2_hi stops'; r = ride(SHUT, BACK, 60); ck('after a load it stops the clock again, also when it comes in later than the first time (a Rewind takes the same way back)', r === TWO, r);
var SOON = ['subcooling_lost!', 'next row', 'subcooling_lost'], ONE = 'subcooling_lost stops, subcooling_lost stops'; r = ride(SHUT, SOON, 60, null, 1); ck('it stopped the clock seconds before the row was due: it stops it once more for the row', r === ONE, r);
r = ride('press START under Safety injection', ['ctmt_h2_hi', 'subcooling_lost', 'subcooling_lost'], 60); ck('a row that names none: as before', r === 'ctmt_h2_hi rides, subcooling_lost stops, subcooling_lost stops', r);
r = ride(SHUT, ['ctmt_h2_hi'], 60, [svc, "ANY_BOARD_PRIORITIES[a.priority] && row !== 'first'", 'ANY_BOARD_PRIORITIES[a.priority]']); ck('INJECTED the row does not lift the lit-board rule -> goes red', hit === 1 && r === 'ctmt_h2_hi rides', [hit, r]);
r = ride(SHUT, SEQ, 60, [svc, "if (row === 'again') continue;", '']); ck('INJECTED it stops the clock each time -> goes red', hit === 1 && r !== WANT && /subcooling_lost stops, subcooling_lost stops/.test(r), [hit, r]);
r = ride(SHUT, SEQ, 60, [svc, ' this._noteRowStops(snap.alarms, this._prevAlarms);', '']); ck('INJECTED nothing is remembered -> goes red', hit === 1 && r !== WANT, [hit, r]);
r = ride(SHUT, ['ctmt_h2_hi'], 60, ['scenarios/start_tmi2.js', "stops: ['ctmt_h2_hi', 'subcooling_lost'],", '']); ck('INJECTED the row names no alarm -> goes red', hit === 1 && r === 'ctmt_h2_hi rides', [hit, r]);
r = ride(SHUT, BACK, 60, [svc, 'this._rowStopped = null;   // not saved', '//']); ck('INJECTED a load keeps it -> goes red', hit === 1 && r === 'ctmt_h2_hi stops, ctmt_h2_hi rides', [hit, r]);
r = ride(SHUT, SOON, 60, [svc, "this._critAgain(a) && row !== 'first'", 'this._critAgain(a)'], 1); ck('INJECTED the five minutes of the general rule hold for the row -> goes red', hit === 1 && r === 'subcooling_lost stops, subcooling_lost rides', [hit, r]);
console.log('\nrun_start_row_stops: ' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
