/* run_damage_clock.js: the clock drops to 1x just before the core is hurt (owner, 2026-12-29: "The fast forward should go to 1x right
 * before it starts animating the melt"). SimulationService._damageNear.
 *
 * FULL STACK, no browser. Part 1 is the shipped service on the shipped plant with three temperatures of the core laid over what the engine
 * publishes, so each limit is approached at a known rate at every speed (above 60x the plant itself refuses while the core is uncovered; a
 * core held in froth by its pumps, #892, is the case that can reach a limit at 3600x). Part 2 is the plant's own ride: the Three Mile
 * Island start with the auxiliary feed never opened, 60x pressed again after every drop.
 *
 * Run: node test/run_damage_clock.js        (every check is replayed against the mutations below) */
'use strict';
var fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
global.window = global;
var SVC = path.join(R, 'layers', 'simulation_service.js'), SRC = fs.readFileSync(SVC, 'utf8');
['engines/load_mode.js', 'engines/pwr/pwr_config.js', 'layers/control/control_kernel.js', 'layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js'].concat(
  ['water', 'vtable', 'geometry', 'core', 'loop', 'kinetics', 'fuel', 'reactor', 'sources', 'sg', 'turbine', 'relief', 'condenser', 'cvcs', 'eccs', 'afw', 'damage', 'protection', 'pressurizer', 'dumpctl', 'break', 'containment', 'rhr', 'true_state', 'instruments', 'feedwater', 'engine', 'shell'].map(function (f) { return 'engines/pwr2/pwr2_' + f + '.js'; }),
  ['layers/simulation_service.js', 'layers/instructor_layer.js', 'scenarios/start_tmi2.js', 'ui/manual_procedures.js']).forEach(function (f) { require(path.join(R, f)); });
var RD = globalThis.RD, LIMIT = { clad_temp_c: (2200 - 32) / 1.8, oxidation_frac: 0.17, fuel_temp_c: 3100 - 273.15 }, FLAG = { clad_temp_c: 'fuel_damaged', oxidation_frac: 'fuel_damaged', fuel_temp_c: 'melted' };

function service(ic) { var q = new RD.SimulationService({ seed: 42 }); q.selectPlant('pwr2', ic, null); q.configurePacing({ warp: true }); q.advanceCycles(1); return q; }
/* `field` climbs at `rate` a second and crosses its limit `at` plant-seconds from now */
function ramp(speed, field, rate, at, opt) {
  opt = opt || {};
  var q = service('hot_full_power'), t0 = q.simTime, eng = q.engine, real = eng.getTrueState.bind(eng), now = 0, step = eng.step.bind(eng);
  eng.step = function (dt) { now += dt; return step(dt); };
  eng.getTrueState = function () { var ts = Object.assign({}, real()); ts[field] = Math.min(opt.top || 1e9, LIMIT[field] + rate * (now - at)); ts[FLAG[field]] = ts[field] >= LIMIT[field]; if (field === 'fuel_temp_c') ts.fuel_damaged = true; return ts; };
  if (opt.off) q.handleCommand({ action: 'set_attention_stops', value: false });
  var out = { drops: [], reached: 0, stands: null };
  q.handleCommand({ action: 'set_speed', value: speed }); out.got = q.timeAcceleration;
  while (now < at + (opt.past || 30)) {
    var s = q.advanceCycles(1), sn = s.metadata.speed_snap;
    if (sn && /^(core_damage|fuel_melt)$/.test(sn.reason)) { out.drops.push({ why: sn.reason, before: +(at - now).toFixed(1), x: s.metadata.time_acceleration }); q.handleCommand({ action: 'set_speed', value: speed }); out.stands = q.timeAcceleration; }
    else if (q.timeAcceleration < speed) q.handleCommand({ action: 'set_speed', value: speed });
  }
  return out;
}
function suite(rec, quiet) {
  function ck(name, ok, note) { rec.push({ name: name, ok: !!ok }); if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : '')); }
  [[60, 'clad_temp_c', 1.2], [60, 'fuel_temp_c', 0.4], [600, 'clad_temp_c', 0.1], [3600, 'clad_temp_c', 0.1], [3600, 'oxidation_frac', 1e-5], [3600, 'fuel_temp_c', 0.1]].forEach(function (c) {
    var r = ramp(c[0], c[1], c[2], 400), d = r.drops[0] || {};
    ck(c[0] + 'x, ' + c[1] + ': the clock is at 1x 8 to 11 plant-seconds before the limit, once, and the speed pressed next stands',
      r.got === c[0] && r.drops.length === 1 && d.x === 1 && d.before >= 8 && d.before <= 11 && d.why === (c[1] === 'fuel_temp_c' ? 'fuel_melt' : 'core_damage') && r.stands === c[0], JSON.stringify(r));
  });
  var short = ramp(60, 'clad_temp_c', 0.5, 200, { top: LIMIT.clad_temp_c - 60 }), off = ramp(60, 'clad_temp_c', 1.2, 200, { off: true });
  ck('a core that levels off 108 °F (60 °C) short of the limit does not stop the clock', short.drops.length === 0, JSON.stringify(short));
  ck('with the stops switched off in Settings the clock is left alone', off.drops.length === 0, JSON.stringify(off));
}
function ride(rec) {
  function ck(name, ok, note) { rec.push({ name: name, ok: !!ok }); console.log((ok ? '  PASS  ' : '  FAIL  ') + name + '  -- ' + note); }
  var q = service('three_mile_island'), first = null, hurt = null, share = null;
  q.attentionStops = false; q.handleCommand({ action: 'begin_start_script' }); var t0 = q.simTime; q.timeAcceleration = 50;
  function to(t) { while (q.simTime < t0 + t - 1e-6) q.advanceCycles(1); }
  to(480); q.handleCommand({ action: 'set_hpi', active: false }); to(4380); q.handleCommand({ action: 'set_rcp', running: false }); to(5100);
  q.attentionStops = true;
  while (q.simTime < t0 + 5700 && hurt === null) {
    if (q.timeAcceleration < 60) q.handleCommand({ action: 'set_speed', value: 60 });
    var s = q.advanceCycles(1), sn = s.metadata.speed_snap;
    if (sn && sn.reason === 'core_damage' && !first) first = { t: q.simTime - t0, x: s.metadata.time_acceleration, whole: !s.true_state.fuel_damaged, share: s.true_state.clad_damage_share };
    if (s.true_state.fuel_damaged) { hurt = q.simTime - t0; share = s.true_state.clad_damage_share; }
  }
  ck('the plant\'s own meltdown at 60x: 1x with the core still whole, 8 to 17 plant-seconds before it is damaged', first && first.x === 1 && first.whole && hurt - first.t >= 8 && hurt - first.t <= 17, JSON.stringify([first, hurt]));
  ck('...and the damage the drawing gets there starts next to nought', share !== null && share < 0.05, 'share ' + share);
}
console.log('\nTHE CLOCK BEFORE THE CORE IS HURT\n');
var rec = []; suite(rec); ride(rec);
var MUT = [
  ['the clock never drops', "        if (this._damageNear(this._watchAt)) break;\n", ""],
  ['it drops at the limit, not before it', "DAMAGE_LEAD_S = 10", "DAMAGE_LEAD_S = 0"],
  ['it drops, and drops again at every look', "w.said[hit] = true;", ""],
  ['the oxide is not watched', "ts.fuel_damaged ? null : ['core_damage', 'oxidation_frac', D.LIM.oxidation_frac]", "null"],
  ['the fuel\'s melting is not watched', "ts.melted ? null : ['fuel_melt', 'fuel_temp_c', D.TMI.uo2_melt_k - 273.15]", "null"],
  ['nearness alone drops it, however slow the rise', "left <= w.rate[L[1]] * DAMAGE_LEAD_S", "left <= 80"],
  ['the switch in Settings is ignored', "|| !this.attentionStops) return false;\n    var ts = this.engine.getTrueState(), w", ") return false;\n    var ts = this.engine.getTrueState(), w"]
], blind = 0;
console.log('');
MUT.forEach(function (m) {
  if (SRC.split(m[1]).length !== 2) { console.log('  ERROR   anchor: ' + m[0]); blind++; return; }
  (0, eval)(SRC.replace(m[1], function () { return m[2]; })); var r = []; try { suite(r, true); } catch (e) { r.push({ ok: false }); }
  var red = r.filter(function (x) { return !x.ok; }).length; if (!red) blind++; console.log((red ? '  caught  ' : '  BLIND   ') + m[0] + '  (' + red + ' red)');
});
var bad = rec.filter(function (x) { return !x.ok; }).length;
console.log('\n  run_damage_clock: ' + (rec.length - bad) + ' passed, ' + bad + ' failed  (' + rec.length + ' checks)');
process.exit(bad || blind ? 1 : 0);
