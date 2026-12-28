/*
 * run_coach.js — the free-play debrief and the armed/fired failure cue (#818), FULL STACK.
 *
 * WHAT IT ASSERTS, AND WHY EACH IS THE CLAIM RATHER THAN THE OUTPUT
 *   1. Free play stays quiet until something happens: no debrief on a steady plant.
 *   2. After an injected Loss of Main Feedwater and a 100 % Large LOCA, the debrief appears
 *      within a few plant-seconds and names, from the indications, what actually happened on
 *      THIS plant: the trip and its recorded cause, the automatic systems that came on (safety
 *      injection only where it ran), the five readings with their live values.
 *   3. HARD RULE 1 by BEHAVIOUR, not only by source scan: with the pressurizer level channel
 *      failed low (reads 20 %), the debrief quotes 20 %, i.e. the instrument the player sees,
 *      not the plant behind it. The source scan beside it is the cheap second guard.
 *   4. A failure that waits for a trigger reports `armed` (PORV stick at full power, where the
 *      valve never lifts) and flips to fired when it does; the debrief says it has not acted.
 *   5. Retry: a checkpoint exists at the instant before the injection, and rewinding to it
 *      removes the failure and the debrief.
 *   6. "Steady" is only said when the readings are: a full-power plant with an armed PORV is
 *      called steady by 10 plant-minutes, a Loss of Main Feedwater is still changing at 10.
 *   7. A walkthrough owns the tab: the debrief is null while one runs.
 *   8-11 (#818 review): a FINISHED walkthrough is free play; "steady" is reached at 3600x; the
 *      debrief never reports a firing only the plant's truth knows; armed/fired is right in shutdown states.
 *
 * Every check here was made to go red by breaking the thing it guards (see the #818 report).
 * Run: node test/run_coach.js
 */
'use strict';
var path = require('path'), fs = require('fs');
var ROOT = path.join(__dirname, '..');
require('../engines/load_mode.js');
require('../engines/pwr/pwr_config.js');
['layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js',
 'engines/pwr2/pwr2_water.js', 'engines/pwr2/pwr2_vtable.js', 'engines/pwr2/pwr2_geometry.js',
 'engines/pwr2/pwr2_core.js', 'engines/pwr2/pwr2_loop.js', 'engines/pwr2/pwr2_kinetics.js',
 'engines/pwr2/pwr2_fuel.js', 'engines/pwr2/pwr2_reactor.js', 'engines/pwr2/pwr2_sources.js',
 'engines/pwr2/pwr2_sg.js', 'engines/pwr2/pwr2_turbine.js', 'engines/pwr2/pwr2_relief.js',
 'engines/pwr2/pwr2_condenser.js', 'engines/pwr2/pwr2_cvcs.js', 'engines/pwr2/pwr2_eccs.js',
 'engines/pwr2/pwr2_afw.js', 'engines/pwr2/pwr2_damage.js', 'engines/pwr2/pwr2_protection.js',
 'engines/pwr2/pwr2_pressurizer.js', 'engines/pwr2/pwr2_dumpctl.js', 'engines/pwr2/pwr2_break.js',
 'engines/pwr2/pwr2_containment.js', 'engines/pwr2/pwr2_rhr.js', 'engines/pwr2/pwr2_true_state.js',
 'engines/pwr2/pwr2_instruments.js', 'engines/pwr2/pwr2_feedwater.js', 'engines/pwr2/pwr2_engine.js',
 'engines/pwr2/pwr2_shell.js',
 'layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js',
 'ui/manual_procedures.js'
].forEach(function (f) { require('../' + f); });
var RD = globalThis.RD;

var nPass = 0, nFail = 0;
function ck(name, ok, detail) {
  ok ? nPass++ : nFail++;
  console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + name + (detail != null ? '\x1b[2m   (' + detail + ')\x1b[0m' : ''));
}
function boot(seed, init) {
  var svc = new RD.SimulationService({ seed: seed || 4242 });
  svc.selectPlant('pwr2', init || 'hot_full_power');
  svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
  svc.runTo = function (t) { var s = null; while (svc.simTime < t) s = svc.tick(); return s || svc.assembleSnapshot(); };
  return svc;
}
function coach(s) { return s && s.instructor && s.instructor.coach; }
function line(c, kind) { var l = c && c.lines.filter(function (x) { return x.kind === kind; })[0]; return l ? l.text : ''; }
function watch(c, label) {
  var l = c && c.lines.filter(function (x) { return x.kind === 'watch'; })[0];
  var it = l && l.items.filter(function (i) { return i.label === label; })[0];
  return it ? it.value : null;
}

// ---------------------------------------------------------------- 1 + 2. Loss of Main Feedwater
(function () {
  var svc = boot();
  var s = svc.runTo(10);
  ck('free play, steady plant: no debrief', coach(s) === null, JSON.stringify(coach(s)));
  var cps0 = svc.checkpoints.length;
  svc.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
  var tInj = svc.simTime;
  ck('injection lays the Retry checkpoint at the instant before it', svc.checkpoints.length === cps0 + 1 &&
     Math.abs(svc.checkpoints[svc.checkpoints.length - 1].metadata.sim_time - tInj) < 1e-9,
     cps0 + ' -> ' + svc.checkpoints.length);
  s = svc.runTo(tInj + 5);
  var c = coach(s);
  ck('LOFW: the debrief is up within 5 plant-seconds', !!c && c.lines.length === 4,
     c ? c.lines.map(function (l) { return l.kind; }).join(',') : 'none');
  s = svc.runTo(tInj + 30); c = coach(s);
  var h = line(c, 'happened'), a = line(c, 'auto');
  ck('LOFW: names the trip and the recorded cause (high pressure, #933)', /reactor tripped/.test(h) && /on high pressurizer pressure/.test(h), h);
  ck('LOFW: says main feedwater flow fell, from the indication', /Main feedwater flow has fallen from 100 %/.test(h), h);
  ck('LOFW: automatic actions include reactor trip and the auxiliary feedwater start', /reactor trip/.test(a) && /auxiliary feedwater pumps started/.test(a), a);
  ck('LOFW: no safety injection claimed (none ran)', !/safety injection/.test(a), a);
  ck('LOFW: five readings named, with US-first values', ['Core exit temperature', 'Subcooling margin', 'Reactor coolant pressure', 'Pressurizer level', 'Steam generator level']
     .every(function (k) { return watch(c, k) != null; }) && / °F \(/.test(watch(c, 'Core exit temperature')) && /^\d+ psi \(/.test(watch(c, 'Reactor coolant pressure')),
     line(c, 'watch'));
  ck('LOFW: the quoted pressure is the live instrument', watch(c, 'Reactor coolant pressure').indexOf(String(Math.round(s.instruments.primary_pressure * 145.038))) === 0,
     watch(c, 'Reactor coolant pressure') + ' vs ' + Math.round(s.instruments.primary_pressure * 145.038));
  ck('LOFW: no directive language (the instructor never directs, #212)', !!c && !/\b(you should|you must|now (open|close|start|stop|trip)|secure the|start the|stop the)\b/i.test(c.lines.map(function (l) { return l.text; }).join(' ')),
     'scanned all four lines');
  s = svc.runTo(tInj + 600); c = coach(s);
  ck('LOFW at 10 min: still changing, not called steady (steam generator level is falling)', c && !c.settled && /Still changing/.test(line(c, 'status')), line(c, 'status'));

  // 5. Retry
  var idx = -1, cps = svc.checkpoints;
  for (var i = cps.length - 1; i >= 0; i--) if (c && cps[i].metadata.sim_time <= c.before_t + 1e-6) { idx = i; break; }
  ck('Retry target exists at the moment before the injection', idx >= 0 && Math.abs(cps[idx].metadata.sim_time - tInj) < 1e-9,
     idx >= 0 ? cps[idx].metadata.sim_time : 'none');
  var r = svc.handleCommand({ action: 'rewind', steps: cps.length - idx, exact: true });
  s = svc.runTo(svc.simTime + 1);
  ck('Retry: the plant is back before the injection — no failure, no debrief, not tripped',
     r && r.type !== 'error' && s.active_failures.length === 0 && coach(s) === null && !s.rps_state.scrammed,
     JSON.stringify(s.active_failures) + ' coach=' + !!coach(s));
})();

// ---------------------------------------------------------------- 2. Large LOCA
(function () {
  var svc = boot(); svc.runTo(10);
  svc.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1.0 });
  var t0 = svc.simTime, s = svc.runTo(t0 + 120), c = coach(s);
  var h = line(c, 'happened'), a = line(c, 'auto');
  ck('Large LOCA: safety injection reported as an automatic action', /safety injection/.test(a), a);
  ck('Large LOCA: boiling and containment named from the indications', /Subcooling margin is gone/.test(h) && /Containment pressure is up/.test(h), h);
  ck('Large LOCA: the title is the injected failure', c && /LOCA/.test(c.title), c && c.title);
})();

// ---------------------------------------------------------------- 3. Hard Rule 1, by behaviour
(function () {
  var svc = boot(); svc.runTo(10);
  svc.handleCommand({ action: 'inject_failure', failure_id: 'pzr_level_sensor_low' });
  var s = svc.runTo(svc.simTime + 20), c = coach(s);
  var truth = s.true_state.pzr_level_pct;
  ck('HR1: with the level channel failed low, the debrief quotes the instrument (20 %), not the plant',
     watch(c, 'Pressurizer level') === '20 %' && Math.abs(truth - 20) > 10,
     'debrief ' + watch(c, 'Pressurizer level') + ', instrument ' + s.instruments.pzr_level.toFixed(1) + ', truth ' + (truth != null ? truth.toFixed(1) : '?'));
  var src = fs.readFileSync(path.join(ROOT, 'layers', 'instructor_layer.js'), 'utf8');
  var a = src.indexOf('// ================================================================ free-play debrief (#818)'), b = src.indexOf('// ================================================================ output (§7)');
  var sect = a >= 0 && b > a ? src.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '') : null;
  ck('HR1: the debrief section\'s code never reads true_state', !!sect && sect.indexOf('true_state') === -1,
     sect ? sect.length + ' chars of code scanned' : 'section markers not found');
})();

// ---------------------------------------------------------------- 4 + 6. armed / fired, and "steady"
(function () {
  var svc = boot(); svc.runTo(10);
  svc.handleCommand({ action: 'inject_failure', failure_id: 'stuck_porv_open' });
  var t0 = svc.simTime, s = svc.runTo(t0 + 30);
  var af = s.active_failures.filter(function (f) { return f.id === 'stuck_porv_open'; })[0];
  ck('stuck PORV at full power: reported armed (the valve has not lifted)', af && af.armed === true, JSON.stringify(af));
  var c = coach(s);
  ck('stuck PORV: the debrief says it was set to wait and leaves "has it acted" to the board',
     /(?:^|\. )(?!It\b)[A-Z][^.]* was set to wait: it sticks open the next time pressure lifts the valve\. Whether that has happened shows only on the board\./.test(line(c, 'happened')), line(c, 'happened'));
  ck('stuck PORV: the catalog carries the plain line and the armed/fired wording', (function () {
    var f = svc.layer.getFailureCatalog().filter(function (x) { return x.id === 'stuck_porv_open'; })[0];
    return !!(f && f.blurb && /^Armed — /.test(f.armed_text) && /^Fired — /.test(f.fired_text));
  })());
  s = svc.runTo(t0 + 600); c = coach(s);
  ck('full power, PORV armed, 10 plant-minutes: called steady', c && c.settled === true && /held steady/.test(line(c, 'status')), line(c, 'status'));
  svc.handleCommand({ action: 'open_porv_manual' });
  s = svc.runTo(svc.simTime + 5);
  af = s.active_failures.filter(function (f) { return f.id === 'stuck_porv_open'; })[0];
  ck('stuck PORV: once the valve lifts, reported fired', af && af.armed === false, JSON.stringify(af));
  var cat = svc.layer.getFailureCatalog();
  /* DERIVED, not listed (#818 review): inject every failure on the menu into one plant and ask the
   * engine which ones it reports armed/fired — each of those must carry both lines */
  var svcAll = boot(); svcAll.runTo(10);
  cat.forEach(function (f) { try { svcAll.handleCommand({ action: 'inject_failure', failure_id: f.id }); } catch (e) { /* a refusal is not this check's business */ } });
  svcAll.runTo(svcAll.simTime + 2);
  var armIds = Object.keys(svcAll.engine.getFailureArming()).sort();
  ck('every failure the engine can report as armed has armed/fired wording (derived from getFailureArming, everything injected)',
     armIds.length >= 5 && armIds.every(function (id) { var f = cat.filter(function (x) { return x.id === id; })[0]; return f && /^Armed — /.test(f.armed_text) && /^Fired — /.test(f.fired_text); }),
     armIds.join(','));
  ck('every failure on the PWR menu has a one-line description', cat.every(function (f) { return f.blurb && f.blurb.split(/\s+/).length <= 18; }),
     cat.filter(function (f) { return !f.blurb || f.blurb.split(/\s+/).length > 18; }).map(function (f) { return f.id; }).join(',') || 'all');
})();

// ---------------------------------------------------------------- 7. a walkthrough owns the tab
(function () {
  var svc = boot(); svc.runTo(10);
  var procs = (RD.MANUAL_PROCEDURES && (RD.MANUAL_PROCEDURES.pwr2 || RD.MANUAL_PROCEDURES.pwr)) || [];
  var p = procs.filter(function (x) { return x.steps && x.steps.length; })[0];
  if (p) svc.instructor.loadChecklist(p, {});
  svc.handleCommand({ action: 'scram' });
  var s = svc.runTo(svc.simTime + 10);
  ck('a walkthrough is running: no free-play debrief', !!p && coach(s) === null, p ? p.id : 'no procedure found');
})();

// ---------------------------------------------------------------- 8. a FINISHED walkthrough is free play (#818 review)
(function () {
  var svc = boot(); svc.runTo(10);
  var procs = (RD.MANUAL_PROCEDURES && (RD.MANUAL_PROCEDURES.pwr2 || RD.MANUAL_PROCEDURES.pwr)) || [];
  var p = procs.filter(function (x) { return x.steps && x.steps.length; })[0];
  svc.instructor.loadChecklist(p, {});
  var s = svc.runTo(svc.simTime + 1);
  ck('a running walkthrough is not free play (the snapshot says so)', s.instructor.free_play === false, String(s.instructor.free_play));
  svc.instructor.checklist.complete = true;
  s = svc.runTo(svc.simTime + 1);
  ck('a finished walkthrough is free play', s.instructor.free_play === true, String(s.instructor.free_play));
  var n0 = svc.checkpoints.length;
  svc.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
  ck('after a finished walkthrough, an injection lays the Retry checkpoint', svc.checkpoints.length === n0 + 1, n0 + ' -> ' + svc.checkpoints.length);
  s = svc.runTo(svc.simTime + 10);
  ck('after a finished walkthrough, the debrief comes up', !!coach(s) && /Loss of Main Feedwater/.test(coach(s).title), coach(s) && coach(s).title);
})();

// ---------------------------------------------------------------- 9. "steady" at 3600x (#818 review)
(function () {
  /* broadcasts at 3600x are 360 plant-seconds apart; the settle window used to need 3 samples
   * inside 300 s and never got them. Measured after the fix, manual trip from full power: first
   * steady at 42.5 / 35.5 / 33.0 plant-minutes at 60x / 600x / 3600x. */
  var svc = boot(); svc.runTo(10); svc.timeAcceleration = 3600;
  svc.handleCommand({ action: 'scram' });
  var t0 = svc.simTime, first = null, s;
  while (svc.simTime < t0 + 90 * 60) { s = svc.tick(); var c = coach(s); if (c && c.settled && first == null) first = svc.simTime - t0; }
  ck('3600x, manual trip from full power: "steady" is said within 90 plant-minutes, not before 20',
     first != null && first >= 20 * 60 && first <= 90 * 60, first == null ? 'never' : (first / 60).toFixed(1) + ' plant-min');
})();

// ---------------------------------------------------------------- 10. HR1: the debrief never reports a firing the board cannot see
(function () {
  var svc = boot(); svc.runTo(10);
  svc.handleCommand({ action: 'inject_failure', failure_id: 'porv_indicator_stuck_closed' });
  svc.handleCommand({ action: 'inject_failure', failure_id: 'stuck_porv_open' });
  var s = svc.runTo(svc.simTime + 20), before = line(coach(s), 'happened');
  svc.handleCommand({ action: 'open_porv_manual' });
  s = svc.runTo(svc.simTime + 5);
  svc.handleCommand({ action: 'close_porv' });
  s = svc.runTo(svc.simTime + 60);
  var af = s.active_failures.filter(function (f) { return f.id === 'stuck_porv_open'; })[0];
  var all = coach(s) ? coach(s).lines.map(function (l) { return l.text; }).join(' ') : '';
  ck('fixture: the valve really is stuck open (truth) and its light reads closed (indication)',
     af && af.armed === false && s.instruments.porv_indicator !== 'open', JSON.stringify(af) + ' light=' + s.instruments.porv_indicator);
  ck('the debrief does not reveal the stuck-open valve: no Fired, no "stuck open", no relief valve open, no change in its armed sentence',
     !!all && !/Fired|is stuck open|has lifted|relief valve (indicates )?open|PORV open/i.test(all) &&
     /set to wait: it sticks open/.test(line(coach(s), 'happened')) && /set to wait: it sticks open/.test(before),
     all.slice(0, 400));
  var src = fs.readFileSync(path.join(ROOT, 'layers', 'instructor_layer.js'), 'utf8');
  var a = src.indexOf('// ================================================================ free-play debrief (#818)'), b = src.indexOf('// ================================================================ output (§7)');
  var sect = a >= 0 && b > a ? src.slice(a, b).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '') : '';
  ck('HR1: the debrief section\'s code never reads a failure\'s armed/fired state', !!sect && !/\.armed\b/.test(sect), sect.length + ' chars of code scanned');
})();

// ---------------------------------------------------------------- 11. armed/fired is not "fired" in a shutdown state (#818 review)
(function () {
  function armedAt(ic, id, pre) {
    var svc = new RD.SimulationService({ seed: 4242 });
    svc.selectPlant('pwr2', ic); svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
    var run = function (t) { var s = null; while (svc.simTime < t) s = svc.tick(); return s; };
    run(10); if (pre) { pre(svc); run(svc.simTime + 30); }
    svc.handleCommand({ action: 'inject_failure', failure_id: id });
    var s = run(svc.simTime + 30);
    var f = s.active_failures.filter(function (x) { return x.id === id; })[0];
    return f ? f.armed : undefined;
  }
  ck('continuous rod withdrawal injected with the trip latched (rods in, no drive power): Armed',
     armedAt('hot_full_power', 'continuous_rod_withdrawal', function (svc) { svc.handleCommand({ action: 'scram' }); }) === true);
})();

// ---------------------------------------------------------------- 12. what to do now, after a trip (play-test 2026-12-26)
(function () {
  var next = function (s) { var c = coach(s); return c && c.next ? c.next.text : null; }, go = function (cmds, t, pre) { var v = boot(); v.runTo(5); if (pre) { pre.forEach(function (c) { v.handleCommand(c); }); v.runTo(10); } cmds.forEach(function (c) { v.handleCommand(c); }); return v.runTo(v.simTime + t); };
  var inj = function (id) { return { action: 'inject_failure', failure_id: id }; }, S = { action: 'scram' }, s = go([S], 60);
  ck('after a plain SCRAM: nothing to do now, and true: feed and steam dump work by themselves, Cooldown Rate High stands', /^You do not have to do anything now/.test(next(s)) && s.instruments.steam_dump_valve > 0 && s.instruments.afw_pump_running === true && s.alarms.some(function (a) { return a.id === 'cooldown_rate_high' && a.state !== 'clear'; }), next(s));
  s = go([S], 600); ck('ten minutes later the same, and Cooldown Rate High is out by itself', /^You do not have to do anything now/.test(next(s)) && !s.alarms.some(function (a) { return a.id === 'cooldown_rate_high' && a.state !== 'clear'; }), next(s));
  /* THE STATES A PLAYER MEETS (critic, 2026-12-26). Each line with the reading that makes it true; `seq` is every line said, with the second it came. Every failure of the menu was measured the same way, seeds 42 and 7 */
  var brief = function (s) { var c = coach(s); return c && c.next ? c.next.brief : null; }, G = 'inject_failure';
  function ride(o) { var v = boot(o.seed), q = [], last; v.runTo(5); (o.pre || []).forEach(function (c) { v.handleCommand(c); }); if (o.pre) v.runTo(v.simTime + (o.settle || 900)); (o.pre2 || []).forEach(function (c) { v.handleCommand(c); }); if (o.pre2) v.runTo(v.simTime + 900);
    (o.c || [S]).forEach(function (c) { v.handleCommand(c); }); var t0 = v.simTime, l = (o.later || []).slice(), s, trip = null;
    while (v.simTime < t0 + o.t) { if (l.length && v.simTime >= t0 + l[0][0]) v.handleCommand(l.shift()[1]); s = v.tick(); if (!s) continue; if (trip == null && s.rps_state.scrammed) trip = s.metadata.sim_time; var b = brief(s); if (b !== last) { q.push([Math.round(s.metadata.sim_time - t0), b]); last = b; } }
    var back = Infinity; for (var i = 2; i < q.length; i++) if (q[i][1] === q[i - 2][1]) back = Math.min(back, q[i][0] - q[i - 1][0]); return { s: s, q: q, all: q.map(function (x) { return x[1]; }).join(' | '), back: back, I: s.instruments, b: brief(s), n: next(s) }; }
  /* the layer with one line changed back, for the injections */
  var LF = path.join(ROOT, 'layers/instructor_layer.js'), LSRC = fs.readFileSync(LF, 'utf8'), load = function (x) { (0, eval)(x); }, bent = function (a, b, f) { if (LSRC.split(a).length !== 2) return ck('INJECTION TARGET GONE: ' + a, false); load(LSRC.replace(a, b)); try { f(); } finally { load(LSRC); } };
  var A = { c: [inj('failure_to_scram'), S], t: 600 }, r = ride(A), okA = function (r) { return r.I.power_range > 50 && /^Rods still out\. Press ROD MG TRIP twice/.test(r.b) && /still running/.test(r.n) && !/shut down/.test(r.all); };
  ck('N1 no scram: the rods did not go in, at 64 % power, and never "shut down"', okA(r), [r.I.power_range, r.all]);
  bent("if (out) return since < 5 ? null : 'rods';", '', function () { var x = ride(A); ck('INJECTED without the look at the rods: "shut down" at power', !okA(x) && /shut down/.test(x.all), x.all); });
  r = ride({ c: [inj('failure_to_scram'), S], t: 120, later: [[30, { action: 'trip_rod_mg' }]] }); ck('...and that button works: power under 1 % and the line gone', r.I.rods_fully_in === true && r.I.power_range < 1 && !/Rods/.test(r.b), [r.I.power_range, r.all]);
  var C = { pre: [{ action: 'set_pressure_setpoint', mpa: 13.1 }], pre2: [{ action: 'set_trip_block', trip_id: 'lo_press', blocked: true }, { action: 'set_trip_block', trip_id: 'si_trip', blocked: true }, { action: 'set_pressure_setpoint', mpa: 12.0 }], t: 300 };
  var hz = boot; boot = function (seed) { return hz(seed, 'hot_zero_power'); }; r = ride(C); ck('N2 a trip in a cooldown at 1740 psi with its blocks in: nothing to do', r.I.primary_pressure < 12.3 && r.s.alarms.some(function (a) { return a.id === 'pzr_pressure_lolo'; }) && /^You do not have to do anything/.test(r.b) && !/START/.test(r.all), [r.I.primary_pressure, r.all]);
  bent('(lvl < 20 && I.primary_pressure < 12.41)', '(I.primary_pressure < 12.41)', function () { var x = ride(C); ck('INJECTED very low pressure alone: "press START" in a cooldown', /START/.test(x.all), x.all); }); boot = hz;
  var B = { c: [inj('station_blackout')], t: 3400 }; r = ride(B); ck('N3 a blackout for 55 minutes: one line, never START, which moves no water there', r.q.length <= 2 && /^No electric power/.test(r.b) && !/START/.test(r.all) && r.I.hpi_flow < 0.01, r.all);
  ck('...and the text says that injection has no power once pressure is low, and that the pump runs (it delivered in the last 15 minutes)', r.I.primary_pressure < 12.41 && /pump still runs/.test(r.n) && r.I.afw_flow > 0.02, [r.n, r.I.afw_flow]);
  s = go([inj('station_blackout')], 12); ck('"the pump runs" only from water delivered: not at 12 s, with the pump called and no flow', s.instruments.afw_pump_running === true && !(s.instruments.afw_flow > 0.02) && !/still runs/.test(next(s)), next(s));
  s = go([inj('station_blackout'), { action: 'set_afw_block', open: false }], 8); r = go([inj('station_blackout'), { action: 'set_afw_block', open: false }], 60); ck('a blackout with the feed valve shut: OPEN at once, "no water" only when main feed has run down', s.instruments.fw_flow > 0.02 && /press OPEN/.test(next(s)) && !/no water/.test(next(s)) && /no water/.test(next(r)), [s.instruments.fw_flow, next(s), next(r)]);
  r = ride({ c: [inj('station_blackout')], t: 1500, later: [[600, { action: 'set_afw', active: false }], [1200, { action: 'set_afw', auto: true }]] }); ck('a blackout with auxiliary feed stopped: AUTO is asked for, brings water, and the line goes', /Press AUTO, Auxiliary feed/.test(r.all) && /Watch Steam generator level/.test(r.b) && r.I.afw_flow > 0.02, r.all);
  var D = { c: [S, { action: 'set_steam_dump', mode: 'closed' }], t: 1500 }; r = ride(D); ck('N4 steam dump closed: no word of missing water at a high level, no line back within 30 s', !/feed|water/i.test(r.all) && r.back >= 30, r.all);
  r = ride({ c: [inj('loss_of_condenser_vacuum'), S], t: 1500 }); ck('N4 loss of circulating water: the same', !/feed|water/i.test(r.all) && r.back >= 30, r.all);
  bent('noFeed && sg < 30, !noFeed || sg > 35', 'noFeed && I.afw_pump_running !== true, !noFeed', function () { var x = ride(D); ck('INJECTED without the low level: "no water" at 70 %', /No feedwater/.test(x.all), x.all); });
  /* the hold, alone: a red alarm that comes and goes every 3 plant-seconds after a plain trip */
  function chatter() { var v = boot(); v.runTo(5); v.handleCommand(S); var s = JSON.parse(JSON.stringify(v.runTo(v.simTime + 60))), L = Object.create(RD.InstructorLayer.prototype), t0 = s.metadata.sim_time, q = [], last; L._coachSeq = 0; L.register = 'learning'; s.rps_state.scrammed = false; L._coachStep(s, t0 - 1); s.rps_state.scrammed = true;
    for (var t = 0; t < 240; t++) { s.alarms = s.alarms.filter(function (a) { return a.id !== 'rcp_trip'; }); if (Math.floor(t / 3) % 2) s.alarms.push({ id: 'rcp_trip', state: 'active_unacknowledged', priority: 'critical' }); L._coachStep(s, t0 + t); var id = L._coach && L._coach.nextId; if (id !== last) { q.push([t, id]); last = id; } }
    var b = Infinity; for (var i = 2; i < q.length; i++) if (q[i][1] === q[i - 2][1]) b = Math.min(b, q[i][0] - q[i - 1][0]); return { back: b, q: q }; }
  var h = chatter(); ck('a reading at its limit: no line comes back within 30 plant-seconds', h.q.length >= 2 && h.back >= 30, JSON.stringify(h));
  bent('if (G[id] != null && t - G[id] < 30) return;', '', function () { bent2('if (t - c.nextWait.t < 10) return;', '', function () { var x = chatter(); ck('INJECTED without the hold: it comes back at once', x.back < 10, JSON.stringify(x).slice(0, 200)); }); });
  function bent2(a, b, f) { var one = LSRC.replace('if (G[id] != null && t - G[id] < 30) return;', ''); if (one.split(a).length !== 2) return ck('INJECTION TARGET GONE: ' + a, false); load(one.replace(a, b)); f(); }
  r = ride({ c: [S, { action: 'set_afw_block', open: false }], t: 1300, later: [[1100, { action: 'set_afw_block', open: true }]] }); ck('the auxiliary feed valve closed: the line asks for OPEN, which brings water', /Open the auxiliary feed valve/.test(r.all) && r.I.afw_flow > 0.02 && !/valve/.test(r.b) && !/Check/.test(r.all), [r.all, r.I.afw_flow]);
  s = go([inj('large_loca')], 60); ck('a large break: Safety injection is on, leave it on', s.instruments.hpi_active === true && /^Safety injection is on\. Leave it on/.test(next(s)), next(s));
  r = ride({ c: [Object.assign(inj('large_loca'), { severity: 0.02 }), S], t: 330, later: [[300, { action: 'set_hpi', active: true }]] }); ck('a small break: START is asked for; once pressed the line says so, though no signal is in', /START under Safety injection\. \| Safety injection is on/.test(r.all) && r.s.control_state.eccs_pumps_running === true, [r.all, 'signal ' + r.I.hpi_active, r.I.primary_pressure]);
  r = ride({ c: [inj('steam_line_break')], t: 1500, later: [[900, { action: 'set_hpi', active: false }]] }); ck('a steam line break: when subcooling and level are back STOP is allowed, and START is not asked for after it', /may stop\. Press STOP/.test(r.all) && !/STOP.*START/.test(r.all) && r.I.subcooling_margin > 30 && r.I.pzr_level > 22, r.all);
  r = ride({ c: [inj('stuck_porv_open'), { action: 'open_porv_manual' }], t: 500, later: [[120, { action: 'close_block_valve' }]] }); ck('a relief valve stuck open: CLOSE beside Block valve is asked for, and the line goes when it is shut', /Relief valve open/.test(r.all) && !/Relief/.test(r.b), r.all);
  s = go([inj('loss_of_feedwater')], 300); ck('another failure: shut down and cooled, look at the alarms, never "nothing to do"', /Press Alarms/.test(next(s)), next(s));
  s = go([S], 240, [{ action: 'set_afw', active: false }]); ck('auxiliary feed switched off with the level still high: no alarm of missing water yet', s.instruments.afw_pump_running !== true && s.instruments.sg_level > 45 && !/No water/.test(next(s)), [next(s), s.instruments.sg_level]);
  s = go([inj('porv_stuck_open')], 5); ck('no trip: no order is given', !(coach(s) && coach(s).next), next(s));
  /* THE SIMPLIFIED PWR (critic, 2026-12-26): feed is set by hand and no trip stops it */
  function simple(cmds, t, later) { var v = boot(); v.selectPlant('pwr2', 'hot_full_power', null, { simplified: true }); v.running = true; v.timeAcceleration = 10; v.runTo(5); v.handleCommand({ action: 'set_feedwater_flow', pct: 100 }); v.runTo(10); v.handleCommand(S); (cmds || []).forEach(function (c) { v.handleCommand(c); }); var t0 = v.simTime, l = (later || []).slice(), q = [], last, s;
    while (v.simTime < t0 + t) { if (l.length && v.simTime >= t0 + l[0][0]) v.handleCommand(l.shift()[1]); s = v.tick(); if (!s) continue; var b = brief(s); if (b !== last) { q.push(Math.round(s.metadata.sim_time - t0) + ' ' + b); last = b; } } return { s: s, I: s.instruments, F: s.instruments.tavg * 1.8 + 32, b: brief(s), n: next(s), all: q.join(' | ') }; }
  var Z = { action: 'set_feedwater_flow', pct: 0 }, FA = { action: 'set_feed_coupled', active: true }, okS = function (x) { return /^Too much feed\. Move DEMAND to 0/.test(x.b) && x.I.sg_level > 80 && x.F < 540; };
  r = simple([], 90); ck('Simplified PWR, 90 s after SCRAM with feed at 100 %: the line names the slider, never "nothing to do"', okS(r) && !/shut down|Auxiliary|Safety/.test(r.all), [r.F, r.I.sg_level, r.all]);
  bent("return 'feedOver';", ';', function () { var x = simple([], 90); ck('INJECTED without it: "nothing to do" at 537 °F and falling', !okS(x) && /do not have to do anything/.test(x.b) && x.F < 540, [x.F, x.b]); });
  [['DEMAND to 0', Z], ['AUTO', FA]].forEach(function (q) { var x = simple([], 300, [[60, q[1]]]); ck('...and it works, ' + q[0] + ' at 60 s: the line goes, feed stops, Coolant temp is back at 547 °F or more', !/Too much/.test(x.b) && x.I.fw_flow < 0.01 && x.F > 547, [x.F, x.I.fw_flow, x.all]); });
  r = simple([Z], 3600, [[3000, FA]]); ck('...50 minutes without feed: AUTO under Feedwater is asked for, brings water, and nothing names a system this plant lacks', /No feedwater\. Press AUTO, Feedwater/.test(r.all) && !/No feedwater/.test(r.b) && r.I.sg_level > 40 && !/uxiliary|Safety/.test(r.all), [r.all, r.I.sg_level]);
  r = ride({ pre: [{ action: 'set_feedwater_flow', pct: 100 }], settle: 5, t: 200 }); ck('the full plant with feed by hand: the trip stops the feed itself, so the line is not there', !/Too much/.test(r.all), r.all);
})();

// ---------------------------------------------------------------- 13. the words stand still (owner, 2026-12-27)
(function () {
  /* "I injected reactor coolant pump seal leak and in the instructor tab the line at the bottom kept jumping between different text as the pressurizer and SG levels jumped back and fourth between
   * steady and falling making it unreadable." MEASURED before, whole texts of the last line in a minute of the player's time: 269 at 1x, 81 at 10x, 93 at 60x; after, 0.3, 1 and 4.
   * Claims: that line and the trend words change a few times in that minute at most; a trip shows within 10 plant-seconds; the course of the plant is not lost. */
  var LF = path.join(ROOT, 'layers/instructor_layer.js'), LSRC = fs.readFileSync(LF, 'utf8'), load = function (x) { (0, eval)(x); };
  function bent(pairs, f) { var x = LSRC; pairs.forEach(function (p) { if (x.split(p[0]).length !== 2) { ck('INJECTION TARGET GONE: ' + p[0], false); return; } x = x.replace(p[0], p[1]); }); load(x); try { f(); } finally { load(LSRC); } }
  /* `sp`: speed changes [[plant second, speed], ...]. `bad`: the longest a word stood, in the player's seconds, after its reading had gone back by more than the band from the furthest point it reached
   * the way the word says. The bands are written out here, so a wider one in the layer does not widen the claim. */
  var BAND = { 'Core exit temperature': ['core_exit_temp', 2 / 1.8], 'Subcooling margin': ['subcooling_margin', 2 / 1.8], 'Reactor coolant pressure': ['primary_pressure', 30 / 145.038], 'Pressurizer level': ['pzr_level', 2], 'Steam generator level': ['sg_level', 1.5] };
  function watch(cmds, accel, sec, seed, sp) {
    var v = boot(seed), s, q = [], said, words, nS = 0, nW = 0, first = {}, st = {}, bad = [0, ''], wall = 0, last = null, late = 0; v.runTo(20); sp = (sp || []).slice(); cmds.forEach(function (c) { v.handleCommand(c); }); v.timeAcceleration = accel; var t0 = v.simTime;
    while (v.simTime < t0 + sec) { while (sp.length && v.simTime - t0 >= sp[0][0]) v.timeAcceleration = sp.shift()[1]; s = v.tick(); wall += last == null ? 0 : (s.metadata.sim_time - last) / s.metadata.time_acceleration; last = s.metadata.sim_time; var c = coach(s); if (!c) continue; var l = line(c, 'status'), w = c.lines[2].items.map(function (i) { return i.trend; }).join(), t = s.metadata.sim_time - t0;
      if (said != null && l !== said) { nS++; if (t > 301) late++; } if (words != null && w !== words) nW++; if (l !== said) q.push(Math.round(t) + ' ' + l); said = l; words = w; c.lines[2].items.forEach(function (i) { var k = i.label + ' ' + i.trend; if (first[k] == null) first[k] = t;
        var b = BAND[i.label], x = s.instruments[b[0]], d = { rising: 1, falling: -1 }[i.trend] || 0, z = st[i.label]; if (!z || z.d !== d) z = st[i.label] = { d: d, x: x, at: null }; if ((x - z.x) * d > 0) { z.x = x; z.at = null; }
        if ((z.x - x) * d > b[1]) { if (z.at == null) z.at = wall; if (wall - z.at > bad[0]) bad = [+(wall - z.at).toFixed(1), i.label + ' ' + i.trend + ' at ' + Math.round(t)]; } }); }
    var min = wall / 60; return { bad: bad, late: late, s: +(nS / min).toFixed(1), w: +(nW / min).toFixed(1), q: q, first: first };
  }
  var F = function (id, sev) { var c = { action: 'inject_failure', failure_id: id }; if (sev) c.severity = sev; return c; }, seal = [F('rcp_seal_leak')], few = function (r, n) { return r.s <= n && r.w <= n; }, r;
  [[1, 600, 1], [10, 1800, 3], [60, 7200, 6]].forEach(function (a) { r = watch(seal, a[0], a[1]); ck('seal leak at ' + a[0] + 'x: the last line changes at most ' + a[2] + ' times in a minute of the player\'s time, and says that Pressurizer level falls', few(r, a[2]) && /Falling: [^.]*pressurizer level/.test(r.q.join('|')), JSON.stringify([r.s, r.w, r.q.slice(0, 4)])); });
  r = watch(seal, 10, 1800, 7); ck('...another seed, 10x', few(r, 3), JSON.stringify([r.s, r.w]));
  [['a tube leak', [F('sgtr')], 9], ['a small break', [F('large_loca', 0.02)], 9], ['load from 100 to 70 MW', [F('stuck_porv_open'), { action: 'set_load_target', mwe: 70 }], 6], ['a quiet plant', [F('stuck_porv_open')], 2]].forEach(function (a) {
    r = watch(a[1], 10, 1800); ck(a[0] + ' at 10x: at most ' + a[2] + ' changes in a minute of the player\'s time', few(r, a[2]), JSON.stringify([r.s, r.w])); });
  ck('...and that quiet plant is called steady', /held steady for \d+ plant-minutes/.test(r.q[r.q.length - 1]), r.q[r.q.length - 1]);
  var trip = function (r) { return r.first['Steam generator level falling'] <= 10 && r.first['Core exit temperature falling'] <= 10 && r.first['Reactor coolant pressure falling'] <= 15; };
  r = watch([{ action: 'scram' }], 1, 60); ck('a trip is said at once: level and temperature fall within 10 plant-seconds, pressure within 15', trip(r), JSON.stringify(r.first));
  /* M1 (critic, 2026-12-28): the last line went back and forth between "held steady" and "no reading has moved" as soon as the samples were not 5.00 s apart: after a change of speed, or by themselves. */
  var SP = [[37, 5], [73.3, 60], [151, 10], [263, 1], [281, 10]], oldWin = [['win[win.length - 1].t - c.hist[i].t >= COACH.settle_s - 1e-6', 't - c.hist[i].t >= COACH.settle_s - 1e-6']];
  r = watch([F('stuck_porv_open')], 1, 500, 0, SP); ck('a quiet plant after changes of speed: once steady, the line stays', r.late <= 2 && /held steady/.test(r.q[r.q.length - 1]), JSON.stringify([r.late, r.q]));
  r = watch([F('condenser_air_leak')], 1, 900); ck('a condenser air leak at 1x: at most 2 changes in a minute', few(r, 2), JSON.stringify([r.s, r.w])); var air = r.q.length;
  r = watch([F('condenser_air_leak')], 10, 3600); ck('...at 10x at most 5', few(r, 5), JSON.stringify([r.s, r.w]));
  bent(oldWin, function () { var x = watch([F('stuck_porv_open')], 1, 500, 0, SP); ck('INJECTED the window as it was: the line goes back and forth after changes of speed', x.late > 10, x.late);
    x = watch([F('condenser_air_leak')], 1, 900); ck('INJECTED the same: and by itself in the air leak', x.q.length > 2 * air, JSON.stringify([x.q.length, air])); });
  /* M2: after a peak the word pointed the other way for 17 to 50 s at 1x. */
  var TURNS = [['a turbine trip', [F('turbine_trip')], 200], ['a loss of feedwater', [F('loss_of_feedwater')], 240], ['steam generator overfeed', [F('sg_overfeed')], 200], ['a tube leak', [F('sgtr')], 200], ['a manual trip', [{ action: 'scram' }], 200], ['a small break', [F('large_loca', 0.02)], 450], ['a steam line break', [F('steam_line_break')], 200], ['a seal leak', seal, 400]];
  TURNS.forEach(function (a) { r = watch(a[1], 1, a[2]); ck(a[0] + ' at 1x: no word stands over 5 s once its reading has gone back by its band', r.bad[0] <= 5, JSON.stringify([r.bad, r.w])); });
  bent([['if (q.w && (q.x - v) * q.w >= COACH.band[k])', 'if (false)']], function () { var x = watch([F('turbine_trip')], 1, 200), y = watch([F('sgtr')], 1, 200); ck('INJECTED without the turn: the words point the wrong way', x.bad[0] > 10 && y.bad[0] > 10, JSON.stringify([x.bad, y.bad])); });
  /* Gauntlet of 1.12.0-rc7: "held steady for 5 plant-minutes" stood for up to 5 s beside a word that had just been set by a sudden change. */
  /* TRIP under the turbine pressed on a steady plant; the seconds until the line lets go. MEASURED 1.5 to 1.7 at four places between two samples; without the line 2.0 to 6.0. */
  var jumps = function () { return [0, 1.2, 2.4, 3.6].map(function (at) { var v = boot(0), s, t0; v.runTo(20); v.handleCommand(F('stuck_porv_open')); v.runTo(700 + at); v.timeAcceleration = 1; s = v.tick(); if (!/held steady/.test(line(coach(s), 'status'))) return 99; v.handleCommand({ action: 'turbine_trip' });
    for (t0 = v.simTime; v.simTime < t0 + 12 && /held steady/.test(line(coach(s), 'status'));) s = v.tick(); return +(v.simTime - t0).toFixed(1); }); };
  r = jumps(); ck('TRIP pressed on a steady plant: "held steady" is gone within 2 plant-seconds, wherever between two samples', Math.max.apply(null, r) <= 2, JSON.stringify(r));
  bent([['c.jumpT !== t && ', '']], function () { var x = jumps(); ck('INJECTED without that: it stands until the next sample', Math.max.apply(null, x) > 4, JSON.stringify(x)); });
  /* L1: at 600x a broadcast is a plant-minute, 8 s of the player are 80 of them */
  var warp = function (r) { return r.first['Pressurizer level falling'] <= 61 && r.first['Core exit temperature falling'] <= 61 && r.bad[0] <= 0.3; };
  r = watch([{ action: 'scram' }], 600, 7200); ck('a trip at 600x: said on the first broadcast after it, and the words turn with the readings', warp(r), JSON.stringify([r.bad, r.first]));
  r = watch([{ action: 'scram' }], 3600, 14400); ck('...at 3600x the first broadcast says it too', r.first['Pressurizer level falling'] <= 361 && r.first['Core exit temperature falling'] <= 361, JSON.stringify([r.bad, r.first]));
  bent([['hold_max_s: 900,', 'hold_max_s: 1e9,'], ['turn_max_s: 60, ', 'turn_max_s: 1e9,']], function () { var x = watch([{ action: 'scram' }], 600, 7200); ck('INJECTED holds in the player\'s time alone: at 600x a wrong word stands', !warp(x) && x.bad[0] > 0.5, JSON.stringify(x.bad)); });
  bent([['hist: [{ t: prev.t, v: coachSample(prev.I) }], lastSample: prev.t,', 'hist: [], lastSample: -Infinity,']], function () { var x = watch([{ action: 'scram' }], 600, 600); ck('INJECTED no reading from before the event: the first broadcast at 600x says nothing', !warp(x), JSON.stringify(x.first)); });
  bent([['r = coachFit(c, k, Math.max(q.from, t - COACH.look_s), t, true); if (r === null) return;', 'r = coachRate(c, k, now, t);'], ['leave: 0.5,', 'leave: 1,'], ['hold_s: 8,', 'hold_s: 0,']], function () { var x = watch(seal, 10, 1800); ck('INJECTED one reading against another, one limit, no hold: it jumps', !few(x, 3) && x.w > 10, JSON.stringify([x.s, x.w])); });
  bent([['>= 1.5 * COACH.band[k]', '>= 1e9 * COACH.band[k]']], function () { var x = watch([{ action: 'scram' }], 1, 60); ck('INJECTED without the quick way in: the trip is not said at once', !trip(x), JSON.stringify(x.first)); });
  bent([["(fall ? 'Falling: ' + fall + '.' : '')", "(fall ? 'Falling: ' + fall + ' ' + items[3].value + ' ' + cPress(I.primary_pressure) + '.' : '')"]], function () { var x = watch(seal, 10, 600); ck('INJECTED a figure in the line: it runs with the reading', x.s > 20, JSON.stringify(x.s)); });
})();

console.log('\n' + '='.repeat(74));
console.log('  run_coach: ' + nPass + ' passed, ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
console.log('='.repeat(74) + '\n');
process.exit(nFail > 0 ? 1 : 0);
