/*
 * run_pwr2_dumpreset.js -- the steam dump's loss-of-load arm (C-7) and its reset, FULL STACK (#881).
 *
 * run_pwr2_dumpctl pins the latch against a stub. This rides the plant the player drives
 * (SimulationService + control kernel + PWR2 shell): hot full power, LOAD 100 -> 80 MW in one press.
 *   1. the cut arms C-7 and opens the dump;
 *   2. rods in: the dump shuts ITSELF inside the 5 degF deadband, and C-7 stays armed;
 *   3. an armed plant saved and loaded is still armed;
 *   4. armed, the rods pulled back out: the dump reopens, with no new load cut;
 *   5. AUTO pressed first (while AUTO is already lit): C-7 resets, and the same pull opens nothing;
 *   6. AUTO pressed while the cut still stands as an arming signal: C-7 stays armed.
 *
 * MUTATIONS: each is replayed in a child process that loads the mutated source; a mutation the clean
 * checks do not turn red is a FAILED check here. `--no-mutations` skips them (forced non-zero).
 *
 * Run: node test/run_pwr2_dumpreset.js
 */
'use strict';
var path = require('path'), fs = require('fs'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
/* the shipped PWR's load order, read from test/load_pwr2.js (the retired engine's files are gone) */
var FILES = ['engines/load_mode', 'engines/pwr/pwr_config', 'layers/control/pwr_control', 'engines/pwr/pwr_instruments']
  .concat(['water', 'vtable', 'geometry', 'core', 'loop', 'kinetics', 'fuel', 'reactor', 'sources', 'sg', 'turbine',
    'relief', 'condenser', 'cvcs', 'eccs', 'afw', 'damage', 'protection', 'pressurizer', 'dumpctl', 'break',
    'containment', 'rhr', 'true_state', 'instruments', 'feedwater', 'engine', 'shell'].map(function (m) { return 'engines/pwr2/pwr2_' + m; }))
  .concat(['layers/control/control_kernel', 'layers/instructor_layer', 'layers/simulation_service'])
  .map(function (f) { return f + '.js'; });

var MUTATIONS = [
  ['C-7 clears itself when the dump shuts (the old auto-clear)',
   'engines/pwr2/pwr2_dumpctl.js', '        if (c7Event) dc.c7Armed = true;\n',
   '        if (c7Event) dc.c7Armed = true;\n        else if (demand <= 0) dc.c7Armed = false;\n'],
  ['AUTO no longer resets C-7',
   'engines/pwr2/pwr2_shell.js', "      if (c.mode === 'auto') EN.command(e, 'dump_c7_reset');", '        '],
  ['the reset beats an arming signal that still stands',
   'engines/pwr2/pwr2_dumpctl.js', '        if (c7Event) dc.c7Armed = true;\n',
   '        if (c7Event && !dc.was) dc.c7Armed = true;\n        dc.was = c7Event;\n'],
];

var MUT_IX = process.env.RD_DR_MUT != null ? +process.env.RD_DR_MUT : -1;
FILES.forEach(function (f) {
  var m = MUTATIONS[MUT_IX];
  if (m && m[1] === f) {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
    if (src.split(m[2]).length !== 2) { console.log('ANCHOR NOT FOUND EXACTLY ONCE: ' + m[0]); process.exit(3); }
    (0, eval)(src.replace(m[2], m[3]));
  } else {
    require(path.join(ROOT, f));
  }
});
var RD = globalThis.RD;

var nPass = 0, nFail = 0, quiet = MUT_IX >= 0;
function ck(name, ok, detail) {
  ok ? nPass++ : nFail++;
  if (!quiet) console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + name + (detail != null ? '\x1b[2m   (' + detail + ')\x1b[0m' : ''));
}
function boot() {
  var svc = new RD.SimulationService({ seed: 4242 });
  svc.selectPlant('pwr2', 'hot_full_power');
  svc.running = true; svc.timeAcceleration = 5; svc.attentionStops = false;
  svc.runTo = function (t) { var s = null; while (svc.simTime < t) s = svc.tick(); return JSON.parse(JSON.stringify(s)); };   // a COPY: the live snapshot is reused
  return svc;
}
var AUTO = { action: 'set_steam_dump', mode: 'auto' };
function rods(n) { return { action: 'rod_nudge', group_id: 'control', steps: n, speed: 'normal' }; }
function word(s) { return 'dump ' + s.instruments.steam_dump_valve.toFixed(0) + ' %, armed ' + s.control_state.steam_dump_c7; }

/* cut, rods in, dump shut by itself; then (reset or not) the rods back out */
function ride(reset) {
  var svc = boot(), r = {}, s;
  svc.runTo(10);
  svc.handleCommand({ action: 'set_load_rate', mwe_per_min: 200 });   /* #959: the LOAD box walks at RATE; the fast rate is the player's route to a C-7 cut */
  svc.handleCommand({ action: 'set_load_target', mwe: 80 });
  r.cut = svc.runTo(100);
  svc.handleCommand(rods(-60));
  var peak = 0;
  while (svc.simTime < 900) { s = svc.tick(); }
  r.shut = JSON.parse(JSON.stringify(s));
  if (reset) svc.handleCommand(AUTO);
  r.after = svc.runTo(910);
  if (!reset) {
    var saved = JSON.parse(JSON.stringify(svc.engine.saveState()));
    svc.engine.loadState(saved);
    r.loaded = svc.runTo(915);
  }
  svc.handleCommand(rods(60));
  while (svc.simTime < 1300) { s = svc.tick(); peak = Math.max(peak, s.instruments.steam_dump_valve); }
  r.peak = peak; r.end = s;
  return r;
}

var A = ride(false);
ck('a 20 MW cut arms the dump and opens it',
   A.cut.control_state.steam_dump_c7 === true && A.cut.instruments.steam_dump_valve > 10, word(A.cut));
ck('...rods in: the dump shuts itself, and stays ARMED (WTSM 11.2: "until ... manually reset")',
   A.shut.instruments.steam_dump_valve < 1 && A.shut.control_state.steam_dump_c7 === true &&
   A.shut.control_state.steam_dump_mode === 'tavg', word(A.shut));
ck('...a save of the armed plant loads armed', A.loaded.control_state.steam_dump_c7 === true, word(A.loaded));
ck('...so the rods pulled back out reopen it, with no new load cut', A.peak > 10, 'peak ' + A.peak.toFixed(0) + ' %');

var B = ride(true);
ck('AUTO pressed while AUTO is lit resets it',
   B.shut.control_state.steam_dump_c7 === true && B.after.control_state.steam_dump_c7 === false &&
   B.after.control_state.steam_dump_mode === 'tavg', word(B.shut) + ' -> ' + word(B.after));
ck('...and the same pull then opens nothing', B.peak < 1 && B.end.control_state.steam_dump_c7 === false,
   'peak ' + B.peak.toFixed(0) + ' %');

(function () {
  var svc = boot(), s;
  svc.runTo(10);
  svc.handleCommand({ action: 'set_load_rate', mwe_per_min: 200 });   /* #959: the LOAD box walks at RATE; the fast rate is the player's route to a C-7 cut */
  svc.handleCommand({ action: 'set_load_target', mwe: 80 });
  svc.runTo(30);
  svc.handleCommand(AUTO);
  s = svc.runTo(35);
  ck('AUTO pressed while the cut still stands as an arming signal leaves it armed',
     s.control_state.steam_dump_c7 === true && s.instruments.steam_dump_valve > 5, word(s));
})();

if (quiet) process.exit(nFail > 0 ? 1 : 0);

// ---------------------------------------------------------------- mutations
var NO_MUT = process.argv.indexOf('--no-mutations') >= 0;
if (!NO_MUT) {
  console.log('\nMUTATIONS (each replayed in a child process; each must turn a check red)');
  MUTATIONS.forEach(function (m, i) {
    var res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { RD_DR_MUT: String(i) }), encoding: 'utf8' });
    ck('mutation caught: ' + m[0], res.status === 1, 'child exit ' + res.status + (res.status === 3 ? ' (anchor missing)' : ''));
  });
} else {
  console.log('\n--no-mutations: mutations skipped. Forced non-zero; never a baseline.');
}

console.log('\n' + '='.repeat(74));
console.log('  run_pwr2_dumpreset: ' + nPass + ' passed, ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
console.log('='.repeat(74) + '\n');
process.exit(nFail > 0 || NO_MUT ? 1 : 0);
