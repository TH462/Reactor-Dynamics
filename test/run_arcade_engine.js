/* run_arcade_engine.js — engine-direct acceptance for the Simplified PWR "arcade" engine
 * (Blueprint/pwr_arcade_engine_spec.md §8). The direction-parity rows live in run_arcade_parity.js;
 * this file holds the checks that need only the arcade engine.
 *
 * P1  full power drifts < 0.1 % and < 0.1 degF in 10 min untouched; ≥ 1,000,000 sub-steps/s;
 *     the secondary is closed (SG + hotwell mass constant through a load cut).
 * P3  (added in P3) the xenon effect signals and Hard Rule 1 (would_trip reads instruments).
 *
 * INJECTION RECORD — every check is run again against an engine with ONE coupling broken
 * (createEngine({ inject })) and must go red; the runner asserts that itself, so a check that
 * cannot fail is a red here, not a silent pass:
 *   drift ×2          ← no_bias       (the IC's reactivity balance removed)
 *   sub-steps/s       ← slow_step     (4,000 exp() calls added to every sub-step)
 *   secondary closed  ← hotwell_leak  (the hotwell stops taking back what the SG loses)
 *
 * The speed floor is the spec's 1,000,000 sub-steps/s on this machine's best of three 1 s windows;
 * the measured figure is printed. Engine-direct only: the service and board are not timed here.
 *
 * Run: node test/run_arcade_engine.js
 */
'use strict';
var path = require('path');
require(path.join(__dirname, '..', 'engines', 'pwr_arcade', 'pwr_arcade_config.js'));
require(path.join(__dirname, '..', 'engines', 'pwr_arcade', 'pwr_arcade_engine.js'));
var NS = globalThis.RD.pwr_arcade;

var pass = 0, fail = 0, n = 0;
function check(name, ok, got) { n++; if (ok) pass++; else fail++; console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + name + (got !== undefined ? '  [' + got + ']' : '')); }

/* each probe returns [ [name, ok, got], ... ] for an engine built with `inject` */
var PROBES = [
  { name: 'P1 drift', inj: 'no_bias', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), p0 = E.state.power_pct, t0 = E.state.tavg_c;
    for (var i = 0; i < 6000; i++) E.step(0.1);
    var dp = E.state.power_pct - p0, dt = (E.state.tavg_c - t0) * 1.8;
    return [['full power drifts < 0.1 % in 600 s untouched', Math.abs(dp) < 0.1, dp.toExponential(2) + ' %'],
            ['Tavg drifts < 0.1 °F in 600 s untouched', Math.abs(dt) < 0.1, dt.toExponential(2) + ' °F']];
  } },
  { name: 'P1 speed', inj: 'slow_step', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), best = 0;
    for (var k = 0; k < 3; k++) {
      var t0 = Date.now(), m = 0;
      while (Date.now() - t0 < 1000) { E.step(1.0); m += 20; }
      best = Math.max(best, m / ((Date.now() - t0) / 1000));
    }
    return [['≥ 1,000,000 sub-steps/s engine-direct (dt 0.05 s)', best >= 1e6, Math.round(best).toLocaleString('en-US') + ' /s']];
  } },
  { name: 'P1 closure', inj: 'hotwell_leak', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), s = E.state, m0 = s.sg_mass_kg + s.hotwell_mass_kg, dmax = 0;
    E.command({ action: 'set_load_target', mwe: 50 });
    for (var i = 0; i < 3000; i++) { E.step(0.1); dmax = Math.max(dmax, Math.abs(E.state.sg_mass_kg + E.state.hotwell_mass_kg - m0)); }
    return [['secondary closed: SG + hotwell mass constant through a 50 % load cut (≤ 1e-6 kg)', dmax <= 1e-6, dmax.toExponential(2) + ' kg']];
  } }
];

PROBES.forEach(function (p) {
  console.log(p.name);
  p.run(null).forEach(function (c) { check(c[0], c[1], c[2]); });
  var red = p.run(p.inj).filter(function (c) { return !c[1]; });
  check('injection ' + p.inj + ' reddens "' + p.name + '"', red.length > 0, red.length + ' red');
});

console.log('  run_arcade_engine: ' + pass + ' passed, ' + fail + ' failed  (' + n + ' checks)');
process.exit(fail ? 1 : 0);
