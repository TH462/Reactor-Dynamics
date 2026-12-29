/* run_procedures_ride.js: the time warp the Procedures tab gives for the long wait of Start the reactor, step 12, ridden on the full stack by a player who looks up TEN SECONDS LATE (critic, 2026-12-28).
 * Until then the tab said 60x while Reactor power reads 0.0 %. MEASURED, seed 42, Startup rate +0.25 to +0.33 after the taps (the text allows it): at 60 the reactor trips on steam generator low-low level, at 10 the level stays above 26 %.
 * The speed is read from the procedure itself. The same ride at 60x must trip: that is the injection. */
'use strict';
var T = require('path').join(__dirname, '..') + '/'; require(T + 'engines/load_mode.js'); require('./load_pwr2.js'); ['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js'].forEach(function (f) { require(T + f); });
var RD = globalThis.RD, pass = 0, fail = 0, LATE = 100;   // broadcasts of a tenth of a second
function ck(n, ok, d) { ok ? pass++ : fail++; console.log((ok ? '  PASS  ' : '  FAIL  ') + n + '   ' + JSON.stringify(d)); }
function speedOf() {
  var fs = require('fs'), vm = require('vm'), w = { location: { search: '' }, console: console, RD: { BoardCtl: {} } }; w.window = w; vm.createContext(w);
  /var SRC = (\[[^\]]*\])/.exec(fs.readFileSync(T + 'test/run_procedures_tab.js', 'utf8'))[1].match(/'[^']+'/g).forEach(function (f) { vm.runInContext(fs.readFileSync(T + f.slice(1, -1), 'utf8'), w); }); w.RD.BoardCol.words();
  return w.RD.Procedures.build('startup').steps[11].warp;
}
var svc = new RD.SimulationService({ seed: 42 }), snap; svc.selectPlant('pwr2', 'hot_zero_power', null); svc.running = true; svc.configurePacing({ warp: true }); snap = svc.tick();
var I = function () { return snap.instruments; }, cmd = function (c) { return svc.handleCommand(c); }, speed = function (v) { cmd({ action: 'set_speed', value: v }); }, off = function () { return !!snap.true_state.scrammed; }, rod = function () { return snap.true_state.rod_steps; };
function tick(n) { for (var i = 0; i < (n || 1) && !off(); i++) snap = svc.tick() || svc.assembleSnapshot(); }
function until(f, w, max) { speed(w); var a = svc.simTime; while (!f() && svc.simTime - a < max && !off()) tick(); speed(1); }
function plant(s) { var a = svc.simTime; until(function () { return svc.simTime - a >= s; }, 1, s + 1); }
function hold(d, f, sp) { cmd({ action: 'rod_start', group_id: 'control', direction: d, speed: sp }); until(f, 1, 1500); cmd({ action: 'rod_stop', group_id: 'control' }); tick(3); }
function tap(n) { for (var i = 0; i < Math.abs(n); i++) { cmd({ action: 'rod_nudge', group_id: 'control', steps: Math.sign(n), speed: 'slow' }); tick(5); } }
var sur = function () { return I().startup_rate; };
/* steps 2 to 11, short: the plots are left out */
cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 920 }); until(function () { return Math.abs(I().boron_analyzer - 920) <= 1.5; }, 600, 6 * 3600); cmd({ action: 'set_afw', auto: true }); cmd({ action: 'set_steam_dump', mode: 'auto' });
hold(1, function () { return rod() >= 465; }, 'normal'); plant(150); hold(1, function () { return rod() >= 485; }, 'slow'); until(function () { return I().intermediate_range >= 1.1e-10; }, 1, 900); cmd({ action: 'set_trip_block', trip_id: 'sr_high', blocked: true });
hold(1, function () { return rod() >= 490; }, 'slow'); plant(60); hold(1, function () { return sur() >= 0.5; }, 'slow'); until(function () { return I().intermediate_range >= 9e-9; }, 5, 1800); hold(-1, function () { return rod() <= 493; }, 'normal');
for (var k = 0; k < 12; k++) { plant(60); if (sur() > 0.02) tap(-1); else if (sur() < -0.02) tap(1); else break; }
ck('the plant is critical, power reads 0.0 %', !off() && Math.abs(sur()) < 0.05 && I().power_range < 0.05, [rod(), sur(), I().power_range]);
var at = JSON.parse(JSON.stringify(svc.saveState()));
/* step 12, at warp w, ten seconds late at every look */
function ride(w) {
  svc.loadState(JSON.parse(JSON.stringify(at))); svc.running = true; snap = svc.tick(); var low = 99, t0; for (var k = 0; k < 15 && sur() < 0.25 && !off(); k++) { tap(1); plant(60); } var s0 = +sur().toFixed(2), n = 0; speed(w); t0 = svc.simTime;
  while (n < LATE && !off() && svc.simTime - t0 < 7200) { tick(); low = Math.min(low, I().sg_level); if (I().power_range >= 0.95) n++; if (svc.timeAcceleration !== w && !n) speed(w); }
  var wait = function (f, max) { var a = svc.simTime, n = 0; speed(w); while (n < LATE && !off() && svc.simTime - a < max) { tick(); low = Math.min(low, I().sg_level); if (f()) n++; if (svc.timeAcceleration !== w && !n) speed(w); } speed(1); };
  if (sur() > 0.4) { tap(-8); plant(30); } wait(function () { return sur() <= 0.10; }, 1800); cmd({ action: 'set_feed_pump_speed', pct: 5 }); tick(50); cmd({ action: 'set_feed_pump_speed', pct: 10 }); for (n = 0; n < 1800 && !off(); n++) { tick(); low = Math.min(low, I().sg_level); }   // step 13: 50 gpm, then 100
  return { trip: off(), start_rate: s0, sg_low: +low.toFixed(1), power: +I().power_range.toFixed(1), min: +((svc.simTime - t0) / 60).toFixed(0) };
}
var W = speedOf(), w = +(/^(\d+)/.exec(W) || [0, 0])[1], r = ride(w); ck('step 12 of Start the reactor at the time warp it gives (' + W + '), ten seconds late: no trip, steam generator level above 20 %', w > 0 && !/\d.*\d\d\u00d7/.test(W.replace(/^\d+\u00d7/, '')) && !r.trip && r.sg_low > 20, r);
r = ride(60); ck('INJECTED 60\u00d7 -> the same player trips, or the level falls under 20 %', r.trip || r.sg_low <= 20, r);
console.log('\n' + pass + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
