/*
 * test/run_reachability.js — CAN THE PLANT ACTUALLY REACH ITS OWN SETPOINTS?
 *
 * WHY THIS EXISTS (2026-07-30, from the #249 / #273 pair)
 * ------------------------------------------------------
 * `pwr_mode3_to_mode5` asserted "arrived UNscrammed" and passed for months. It passed
 * because the by-the-book cooldown dumped all four accumulators, overfilled the RCS to
 * the `mass_max` clip — and indicated pressurizer level *physically could not reach its
 * own 97 % high-level trip*, because `level_prog_floor` (28) plus a clipped surplus term
 * pinned it at exactly 88.00 %. The check was not wrong. It was VACUOUS: an assertion
 * that a trip never fired is worth exactly what the gauge can reach.
 *
 * That is not a one-off shape. Every "never scrammed" / "no alarm" / "stayed clear of"
 * assertion in this repo carries the same hidden premise, and nothing checked it. This
 * runner checks it.
 *
 * TWO PARTS, deliberately different in kind:
 *
 *   A. STATIC — every protection/actuation/alarm setpoint must lie STRICTLY inside its
 *      instrument's declared `range`. `control_kernel.crossed()` is strict (`>` / `<`),
 *      so a setpoint sitting ON a range edge can never fire. This is the C1 lesson
 *      (`power_range` widened to [0,200] for exactly this) turned into a gate instead of
 *      a paragraph in the tuning log. Cheap, total coverage, no plant stepped.
 *
 *   B. DYNAMIC — for the claims where "it can't get there" is a real modelling risk,
 *      DRIVE the plant and watch the INDICATED channel cross. Static range checks would
 *      never have caught #249: pzr_level's range is [0,100] and the setpoint is 97, so
 *      part A is perfectly happy. Only stepping the plant finds a clamp.
 *
 * Part B is the expensive half and is deliberately SMALL. It is not "test everything
 * again" — it is the short list of thresholds whose unreachability would silently
 * hollow out an existing gate. Add to it when you write a "never tripped" assertion.
 *
 * PWR only. RBMK/BWR are on hold; their tables are not audited here.
 */
'use strict';

require('./load_pwr2.js');
require('../layers/instructor_layer.js');
require('../layers/simulation_service.js');
var RD = globalThis.RD;

var G = '\x1b[32m', R = '\x1b[31m', D = '\x1b[2m', B = '\x1b[1m', X = '\x1b[0m';
var checks = 0, failed = 0;
function ck(name, observed, ok, expected) {
  checks++;
  if (ok) { console.log('  ' + G + 'PASS' + X + '  ' + name + D + '  [' + observed + ']' + X); }
  else { failed++; console.log('  ' + R + 'FAIL' + X + '  ' + name + D + '  [expected ' + expected + ', observed ' + observed + ']' + X); }
}

// ---------------------------------------------------------------- Part A — static
console.log('\n' + B + 'A. Setpoint inside the instrument range (static)' + X);
console.log(D + '  crossed() is strict, so a setpoint ON a range edge can never fire.' + X);

var ENG = new RD.pwr2.shell.PWR2Engine();
var INS = ENG.instruments.specs || RD.PWR_CONFIG.instruments;
/* PWR2 keeps its trips and actuations inside the engine (run_pwr2_protection fires each one),
 * so the kernel's table here is the alarms. */
var rows = ENG.getProtectionConfig().alarms.map(function (a) { return { kind: 'alarm', id: a.id, r: a }; });

var audited = 0, skipped = [];
rows.forEach(function (row) {
  var r = row.r;
  // Boolean/status signals carry no threshold, and a derived signal (subcooling_margin)
  // has no declared range — neither can be range-checked, and saying so beats a silent pass.
  if (r.direction === 'is_true' || r.setpoint == null) return;
  var spec = INS[r.instrument];
  if (!spec || !spec.range) { skipped.push(row.kind + ' ' + row.id + ' → ' + r.instrument); return; }
  audited++;
  var lo = spec.range[0], hi = spec.range[1];
  var reachable = (r.direction === 'high') ? (r.setpoint < hi) : (r.setpoint > lo);
  ck(row.kind + ' ' + row.id + ' (' + r.instrument + ' ' + r.direction + ' ' + r.setpoint + ')',
    'range [' + lo + ', ' + hi + ']', reachable,
    r.direction === 'high' ? 'setpoint < ' + hi : 'setpoint > ' + lo);
});
ck('audited a meaningful number of thresholds', audited + ' thresholds', audited >= 30, '>= 30');
if (skipped.length) {
  console.log(D + '  no declared range (not range-checkable): ' + skipped.join(', ') + X);
}

// ---------------------------------------------------------------- Part B — dynamic
console.log('\n' + B + 'B. The plant can actually drive the channel there (dynamic, full stack)' + X);

function stack(ic) {
  var svc = new RD.SimulationService({ seed: 4242 });
  svc.selectPlant('pwr2', ic || 'hot_full_power');
  svc.running = true; svc.timeAcceleration = 1; svc.attentionStops = false;
  return svc;
}
// Peak INDICATED value of `field` over `ticks`, driving whatever `each` does.
function peakIndicated(svc, field, ticks, each) {
  var peak = -Infinity, trough = Infinity;
  for (var i = 0; i < ticks; i++) {
    if (each) each(svc, i);
    svc.tick();
    var v = (svc.assembleSnapshot().instruments || {})[field];
    if (v != null) { if (v > peak) peak = v; if (v < trough) trough = v; }
  }
  return { peak: peak, trough: trough };
}

function sp(id) { return rows.filter(function (r) { return r.id === id; })[0].r.setpoint; }
// B1 — letdown isolated and charging flat out must take the INDICATED pressurizer level (what the
// alarm and the operator read, HR1) past its high alarm: the #249 fence, on this plant.
var r1 = peakIndicated(stack('hot_full_power'), 'pzr_level', 6000, function (s, i) {
  if (i !== 10) return;
  s.handleCommand({ action: 'set_cvcs_auto', active: false });
  s.handleCommand({ action: 'set_letdown', open: false });
  s.handleCommand({ action: 'set_charging_flow', normalized: 60 / 450000 });
});
ck('B1 — overcharging drives indicated level past the ' + sp('pzr_level_high') + ' % high alarm',
  'peak ' + r1.peak.toFixed(2) + ' %', r1.peak > sp('pzr_level_high'), '> ' + sp('pzr_level_high') + ' %');

// B2 — a large break reaches the bottom of the level channel and the containment hi-hi.
function loca(s, i) { if (i === 10) s.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); }
var r2 = peakIndicated(stack('hot_full_power'), 'pzr_level', 2000, loca);
ck('B2 — an inventory loss reaches the ' + sp('pzr_level_lolo') + ' % pressurizer lo-lo alarm',
  'trough ' + r2.trough.toFixed(2) + ' %', r2.trough < sp('pzr_level_lolo'), '< ' + sp('pzr_level_lolo') + ' %');
/* 400 s, was 200 (#946, 2026-12-23): the choked break takes containment past the hi-hi at 307 s, not 72. */
var r3 = peakIndicated(stack('hot_full_power'), 'containment_pressure', 4000, loca);
ck('B3 — …and the containment hi-hi alarm', 'peak ' + r3.peak.toFixed(3) + ' MPa',
  r3.peak > sp('ctmt_press_hihi'), '> ' + sp('ctmt_press_hihi') + ' MPa');

// B4 — the cooldown-rate channel (#375) exists for a gross operator error, and a rate channel is
// the easiest instrument in the plant to filter to death. Turbine trip, then Dump SP to 1.0 MPa.
var r4 = peakIndicated(stack('hot_full_power'), 'tavg_rate', 1200, function (s, i) {
  if (i === 10) s.handleCommand({ action: 'inject_failure', failure_id: 'turbine_trip' });
  if (i === 120) s.handleCommand({ action: 'set_steam_dump_setpoint', mpa: 1.0 });
});
ck('B4 — a dump-setpoint cooldown drives indicated tavg_rate past the ' + sp('cooldown_rate_high') + ' °C/hr alarm',
  'trough ' + r4.trough.toFixed(1) + ' °C/hr', r4.trough < sp('cooldown_rate_high'), '< ' + sp('cooldown_rate_high'));

// ---------------------------------------------------------------- tally
// Tally line matches the run_reactivity / run_contract convention so run_all's score
// parser reads it ("N checks passed / M failed"), not a shape of my own invention.
console.log('\n' + B + '──────────────────────────────────────────' + X);
console.log(B + (failed ? R : G) + (checks - failed) + ' checks passed / ' + failed + ' failed' + X + '\n');
process.exit(failed ? 1 : 0);
