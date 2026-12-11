/* Targeted E2E control verification — drives the real SimulationService stack
 * for recently-added RBMK and BWR operator controls (the PWR board is run_pwr2_board). Complements engine suites.
 *   node test/run_e2e_controls.js */
'use strict';
var path = require('path');
function load(p) { require(path.join(__dirname, '..', p)); }
[
  'engines/load_mode.js',
  'layers/control/rbmk_control.js', 'engines/rbmk/rbmk_config.js', 'engines/rbmk/rbmk_kinetics.js',
  'engines/rbmk/rbmk_thermal.js', 'engines/rbmk/rbmk_rods.js', 'engines/rbmk/rbmk_instruments.js',
  'engines/rbmk/rbmk_engine.js',
  'engines/bwr/bwr_config.js', 'layers/control/bwr_control.js', 'engines/bwr/bwr_vessel.js',
  'engines/bwr/bwr_recirculation.js', 'engines/bwr/bwr_safety_systems.js', 'engines/bwr/bwr_instruments.js',
  'engines/bwr/bwr_engine.js',
  'layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js',
].forEach(load);
var RD = globalThis.RD;

var G = '\x1b[32m', R = '\x1b[31m', B = '\x1b[1m', X = '\x1b[0m';
var pass = 0, fail = 0;

function svc(plant, init, dv) {
  var s = new RD.SimulationService({ seed: 42 });
  s.selectPlant(plant, init, dv || null);
  return s;
}
// Advance n BROADCAST CYCLES — 0.1 s of sim time each at the 10 Hz default, and only
// 0.05 s once the service decides it is in a transient. Named `cycles` and not `step`
// on purpose (#261): as `step(s, 400)` it read as seconds, and #194 was filed,
// cross-referenced from this file and owner-ruled on the strength of a "400 s" window
// that was really 40 s. For a DURATION, loop on s.simTime.
function cycles(s, n) { for (var i = 0; i < (n || 50); i++) s.advanceCycles(1); }
function ck(desc, ok, obs, exp) {
  if (ok) { pass++; console.log(G + '  ✓' + X + ' ' + desc + ' (' + obs + ')'); }
  else { fail++; console.log(R + '  ✗' + X + ' ' + desc + ' [expected ' + exp + ', got ' + obs + ']'); }
}
console.log('\n' + B + 'RBMK — recently-added controls' + X);
(function () {
  var s = svc('rbmk', 'full_power', 'pre_chernobyl');
  s.handleCommand({ action: 'set_turbine_load', mwe: 400 });
  cycles(s, 30);
  var mwe = s.engine.s.steam_to_turbine * s.engine.cfg.turbine.mwe_rated;
  ck('turbine load set lowers demand', mwe <= 450, mwe.toFixed(0), '<=450');

  s = svc('rbmk', 'full_power', 'pre_chernobyl');
  cycles(s, 250);   // 5 s steady
  s.handleCommand({ action: 'inject_failure', failure_id: 'pressure_tube_rupture', severity: 0.5 });
  cycles(s, 400);   // 8 s drain (matches engine §14 eccs harness)
  var drumLow = s.engine.s.drum_level_pct;
  s.handleCommand({ action: 'set_eccs', active: true });
  cycles(s, 500);   // 10 s recovery
  ck('ECCS recovers drum level after rupture', s.engine.s.drum_level_pct > drumLow, s.engine.s.drum_level_pct.toFixed(1) + ' (was ' + drumLow.toFixed(1), 'higher');
  ck('ECCS active flag', s.engine.s.eccs_active === true, s.engine.s.eccs_active, true);
})();

console.log('\n' + B + 'BWR — recently-added controls' + X);
(function () {
  var s = svc('bwr', 'full_power');
  s.handleCommand({ action: 'set_steam_dump', mode: 'open' });
  cycles(s, 20);
  ck('steam dump open', s.engine.s.steam_dump_override >= 0.9, s.engine.s.steam_dump_override, '>=0.9');

  s = svc('bwr', 'post_scram_sbo');
  s.handleCommand({ action: 'set_ic', active: true });
  cycles(s, 200);
  ck('IC active on SBO', s.engine.s.ic_active === true, s.engine.s.ic_active, true);

  s = svc('bwr', 'full_power');
  s.handleCommand({ action: 'start_lpcs' });
  cycles(s, 20);
  s.handleCommand({ action: 'stop_lpcs' });
  ck('core spray stop', !s.engine.s.lpcs_running, s.engine.s.lpcs_running, false);

  s = svc('bwr', 'full_power');
  s.handleCommand({ action: 'initiate_slc' });
  cycles(s, 10);
  s.handleCommand({ action: 'stop_slc' });
  ck('SLC stop', !s.engine.s.slc_active, s.engine.s.slc_active, false);
})();

console.log('\n' + B + '──────────' + X);
console.log(B + 'E2E controls: ' + (fail ? R : G) + pass + '/' + (pass + fail) + X);
process.exit(fail ? 1 : 0);