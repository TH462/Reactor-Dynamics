/* run_pwr2_shell.js — the PWR2Engine shell class's gate (Option B stage B2, 2026-08-20).
 *
 * WHAT IT PINS: the full RD.PWREngine-shaped surface; the REUSED pwr_instruments member fed
 * by the B1-completed contract; THE COMMAND PARTITION — every action in the CURRENT engine's
 * own applyCommand switch (parsed from its source, so a new old-engine action cannot appear
 * unaccounted) is in exactly one of MAPPED/REHOMED/REFUSED, refusals carry reasons and THROW;
 * and the save contract — schema pwr2-1.0 only (pwr-1.0 refused with the D4 §5 reason), with
 * BIT-EXACT round trips over both true_state and the instrument readings.
 *
 * Run: node test/run_pwr2_shell.js
 */
'use strict';
var path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var fs = require('fs');
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');

function loadAll(shellSource) {
  require(path.join(__dirname, '..', 'engines', 'load_mode.js'));
  require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_config.js'));
  require(path.join(__dirname, '..', 'layers', 'control', 'control_kernel.js'));
  require(path.join(__dirname, '..', 'layers', 'control', 'pwr_control.js'));
  require(path.join(__dirname, '..', 'engines', 'pwr', 'pwr_instruments.js'));
  ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
   'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
   'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
   'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
   'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine'].forEach(function (f) {
    /* pwr2_water + pwr2_vtable stay CACHED across replays (#513): never this gate's
     * mutation target, and a re-execute discards the vtable's lazily-built ~0.5 s GRID
     * per replay. Kept as a pair (the vtable closes over RD.pwr2.water at load) —
     * see run_pwr2_engine.js's loadAll for the full note. */
    if (f !== 'pwr2_water' && f !== 'pwr2_vtable')
      delete require.cache[require.resolve(path.join(SRC, f + '.js'))];
    require(path.join(SRC, f + '.js'));
  });
  if (shellSource === undefined) {
    delete require.cache[require.resolve(path.join(SRC, 'pwr2_shell.js'))];
    require(path.join(SRC, 'pwr2_shell.js'));
  } else {
    (0, eval)(shellSource);
  }
  return globalThis.RD.pwr2.shell;
}

var DT = 0.02;

/* ---- THE PARTITION (2026-10-15) -----------------------------------------------------------
 * One part ran 205 checks + 75 replays = 1085-1739 s on CI (runs 38700124714, 38670341210,
 * 38685630351) and set the shard wall, so it is TWO parts on the run_pwr2_engine precedent
 * (#637): PART_B names the groups part B OWNS, part A is everything else, so a NEW grp()
 * block lands in part A and moves its tally rather than vanishing. GROUPS is derived from
 * this file's own source (the `if (` is load-bearing: prose also says grp('X')); 'CR' is
 * the clean-run-only block, which has no grp() call. The lists are CHECKED below: a letter
 * that names no block throws, a letter in both parts is impossible by construction.
 * Re-measure with --groups=X before moving one. `--all` is the unsplit whole. */
var PART_B = ['E', 'L', 'T'];
var PART_NAMES = ['A', 'B'];
var PART = globalThis.__PWR2_SHELL_PART || 0;
var GROUPS_ALL = (function () {
  var seen = {}, re = /if \(grp\('([A-Z][A-Z0-9]*)'\)/g, m, src = fs.readFileSync(__filename, 'utf8');
  while ((m = re.exec(src)) !== null) seen[m[1]] = true;
  seen.CR = true;
  return Object.keys(seen).sort();
})();
PART_B.forEach(function (g) {
  if (GROUPS_ALL.indexOf(g) < 0)
    throw new Error('run_pwr2_shell: PART_B names group ' + g + ', which no `if (grp(...))` block ' +
      'in this file defines (groups: ' + GROUPS_ALL.join(' ') + ')');
});
var ALL = process.argv.indexOf('--all') >= 0 || (!!MUT.mutTag() && !MUT.grpTag());
var GROUPS_FLAG = process.argv.filter(function (s) { return s.indexOf('--groups=') === 0; });
var GROUP_OVERRIDE = GROUPS_FLAG.length
  ? GROUPS_FLAG[0].slice(9).split(',').map(function (s) { return s.trim(); })
  : (MUT.grpTag() ? [MUT.grpTag()] : null);
var MY = {};
GROUPS_ALL.forEach(function (g) {
  if (GROUP_OVERRIDE) { if (GROUP_OVERRIDE.indexOf(g) >= 0) MY[g] = true; }
  else if (ALL || (PART_B.indexOf(g) >= 0 ? 1 : 0) === PART) MY[g] = true;
});
if (GROUPS_FLAG.length) {   /* --grp= arms mut_flags' own guard already */
  var _realExit = process.exit.bind(process);
  process.exit = function (c) { _realExit(c ? c : 1); };
}
var MY_GROUPS = GROUPS_ALL.filter(function (g) { return MY[g]; });
var RUNNER_NAME = 'run_pwr2_shell' + (PART && !ALL && !GROUP_OVERRIDE ? '_' + PART_NAMES[PART].toLowerCase() : '');
var PART_LABEL = GROUP_OVERRIDE ? '--groups=' + MY_GROUPS.join(',')
               : ALL ? 'the UNSPLIT whole (--all)' : 'part ' + PART_NAMES[PART] + ' of 2';

/* runSuite(SH, rec, quiet, only) — `only` scopes a MUTATION REPLAY to the section group that
 * can see that mutation (#513, the run_pwr2_engine idiom): 'A' the surface + the command
 * partition + commands-land (three sections sharing one engine), 'B' the two banks, 'D' the
 * casualty rows, 'D3' the board rails, 'E' the electrical pair, 'F' the SGTR row, 'G' the
 * wave-6 levers, 'H' the ICs through the class, 'I' the rod limit, 'J' the RCP handswitch,
 * 'K' the shutdown preset, 'L' the operator's rate-limited load dial (#624 item 24),
 * 'N' the SUR HI annunciator (#661), 'O' the continuous-withdrawal casualty's RATE (#662),
 * 'S' the save contract, 'T' the AFW throttle on a real drain
 * (#582 — full channel runtime under the control kernel), 'U' the seed is LIVE (#769 —
 * engine.seed is not a silent undefined and actually drives the PRNG, across construction,
 * reset() and a save/load round trip). The CLEAN pass runs everything;
 * each named group is preflighted ALONE on the clean build before the replays. */
function runSuite(SH, rec, quiet, only) {
  /* THE BANK'S OWN CURRENCY (#602 phase 2) — the same helpers the engine gate carries, for the
   * same reason: every step count in this file was a FRACTION of a 200-step bank spelled as an
   * absolute, and they all became wrong at once when the scale moved to the sourced 627. A
   * literal here is now a claim that the number does NOT scale, which is true of none of them. */
  var bank = function () { return globalThis.RD.pwr2.kinetics.RODS.max_steps; };
  var frac = function (f) { return Math.round(f * bank()); };
  function grp(g) { return only === undefined ? MY[g] === true : only === g; }
  function ck(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }
  function run(e, secs) { var t; for (var i = 0; i < secs / DT; i++) t = e.step(DT); return t; }

  if (grp('A')) {
  /* ---- 1. THE SURFACE ----------------------------------------------------------------------- */
  head('THE SURFACE  [every method the M4/M5 stack calls on an engine]');
  var eng = new SH.PWR2Engine({});
  var ts = run(eng, quiet ? 30 : 60);
  ck('step/getTrueState: the plant runs and publishes the completed contract',
     ts.pressure_mpa > 14 && ts.power_pct > 90 && ts.plant_mode === 1 &&
     ts.ac_available === true,
     (ts.pressure_mpa * 145.04).toFixed(0) + ' psia, ' + ts.power_pct.toFixed(1) + ' %');
  var rd = eng.getInstruments();
  ck('getInstruments()/instruments.reading are the SAME dict (control_kernel reads it directly)',
     rd === eng.instruments.reading && typeof rd === 'object', '');
  var nan = Object.keys(rd).filter(function (k) {
    return typeof rd[k] === 'number' && !isFinite(rd[k]);
  });
  ck('every reused-instrument reading is FINITE (reset() primes the lag buffers — measured ' +
     'NaN across all 45 channels without it)', nan.length === 0,
     nan.length ? 'NaN: ' + nan.slice(0, 5).join(', ') : Object.keys(rd).length + ' channels');
  ck('the indicated tavg TRACKS the plant through the reused layer',
     Math.abs(rd.tavg - ts.tavg_c) < 2.0,
     'ind ' + rd.tavg.toFixed(2) + ' vs true ' + ts.tavg_c.toFixed(2) + ' degC');
  /* _copyStatus reads ONLY the extras dict — with {} passed (the shipped B2 defect) all 35
   * status readings were undefined and every board status word defaulted: the RCP handswitch
   * lit OFF over a running pump, AUX FEED read SECURED, the polisher STANDBY (measured on the
   * 2026-08-21 screenshot). boron_sample is LIVE since #507 wave 1 (a standing lab number at
   * boot, the mid-shift-handover convention) — undefined is the defect either way. */
  /* the boron lab, through the shell (#507 wave 1): a standing number at boot, PENDING on a
   * request, a fresh result (seq bumps) when the lab clock expires. The timer is shortened
   * white-box — riding the real 1800 s at shell dt would be a 90 s gate for a counter. */
  ck('the boron lab sample is LIVE: standing number, pending on request, posts with a new seq',
     (function () {
       var rd0 = eng.instruments.reading;
       if (typeof rd0.boron_sample !== 'number' || rd0.boron_sample_seq !== 1) return false;
       eng.applyCommand({ action: 'take_boron_sample' });
       eng.step(0.02);
       if (eng.instruments.reading.boron_sample_pending !== true) return false;
       eng.eng.cv._sample_timer = 0.01;
       eng.step(0.02);
       var r2 = eng.instruments.reading;
       return r2.boron_sample_pending === false && r2.boron_sample_seq === 2 &&
              typeof r2.boron_sample === 'number';
     })(),
     'request -> SAMPLING… -> a rounded ppm with seq 2');
  /* set_boron_adjust LANDS (#510 M-8): the wave-1 repair shipped with NO gate ever issuing
   * the action through the shell — the reviewer reverted the handler and the suite scored
   * its full baseline. Both payload shapes: a rate reaches the engine's rate actuator, a
   * mode reaches the makeup door, and rate 0 idles it again. */
  ck('set_boron_adjust lands: rate -> boron_rate_cmd, mode -> makeupSource, 0 idles',
     (function () {
       eng.applyCommand({ action: 'set_boron_adjust', rate: -0.5 });
       if (eng.eng.cv.boron_rate_cmd !== -0.5) return false;
       eng.applyCommand({ action: 'set_boron_adjust', rate: 0 });
       if (eng.eng.cv.boron_rate_cmd !== 0) return false;
       eng.applyCommand({ action: 'set_boron_adjust', mode: 'borate' });
       return eng.eng.cv.makeupSource === 'borate';
     })(),
     'the #507 wave-1 fix finally has a gate that would red on its revert');
  eng.applyCommand({ action: 'set_boron_adjust', mode: 'match' });   /* restore the lineup */
  var STAT = eng.instruments.specs.status;
  var statMiss = STAT.filter(function (k) { return rd[k] === undefined; });
  ck('all ' + STAT.length + ' STATUS passthroughs are populated at power (the extras dict)',
     statMiss.length === 0 && rd.rcp_running === true && rd.condensate_pump_running === true &&
     rd.rps_scrammed === false && rd.msiv_open === true,
     statMiss.length ? 'undefined: ' + statMiss.slice(0, 6).join(', ')
                     : STAT.length + ' populated, rcp_running/msiv_open true at power');
  /* the deviation gauge measures against PWR2's OWN program line (extras.level_program_fn) —
   * against the old engine's program it read a standing +6.4 % on a settled on-program plant.
   * Asserted as CONSISTENCY (dev == level − PWR2's program at the INDICATED tavg) because it
   * must hold at any fixture time: a near-zero assertion here would sit inside the boot
   * transient (measured: dev −9.5 % at 30 s, −5.9 % at 60 s, then 0.15 % once settled at
   * 900 s — the plant converges to its own program; the early dip is the known settle). */
  var expDev = rd.pzr_level - 100 * globalThis.RD.pwr2.pressurizer.levelProgram(rd.tavg);
  ck('pzr_level_dev measures against PWR2\'s OWN program line, at the INDICATED tavg (HR1)',
     typeof rd.pzr_level_dev === 'number' && Math.abs(rd.pzr_level_dev - expDev) < 0.2,
     'dev ' + rd.pzr_level_dev.toFixed(2) + ' % vs own-program ' + expDev.toFixed(2) + ' %');
  /* ---- THE BANK SCALE REACHES THE BOARD (#602 phase 1) -------------------------------------
   * The engine half is in run_pwr2_engine; this is the surface half. `max_steps` and
   * `position_pct` are what the board draws the rod readout from, and BOTH carried their own
   * literal 200 — so a plant whose bank moved would have published a position percentage
   * computed against a scale it no longer had, which is a wrong number that still renders.
   * Functional, like the engine half: the constant is moved and the publication is read back. */
  (function () {
    var RODS = globalThis.RD.pwr2.kinetics.RODS, was = RODS.max_steps, PROBE = 313;
    try {
      RODS.max_steps = PROBE;
      var eS = new SH.PWR2Engine({ initial_state: 'hot_full_power' });
      eS.step(0.02);
      var g = eS.getControlState().rod_groups;
      ck('the published rod groups carry the plant bank scale, not a copy of it',
         g[0].max_steps === PROBE && g[1].max_steps === PROBE,
         'max_steps ' + g[0].max_steps + ' / ' + g[1].max_steps + ' at a scale of ' + PROBE);
      ck('...and position_pct is computed against THAT scale — a stale divisor still renders',
         Math.abs(g[0].position_pct - 100) < 0.5 && Math.abs(g[1].position_pct - 100) < 0.5,
         'fully-withdrawn bank reads ' + g[0].position_pct.toFixed(1) + ' % / ' +
         g[1].position_pct.toFixed(1) + ' % (a stale 200 divisor would say ' +
         (100 * PROBE / 200).toFixed(1) + ' %)');
    } finally { RODS.max_steps = was; }
  })();
  var cs = eng.getControlState();
  ck('getControlState carries EVERY key the diagram reads (16 measured across ui/diagram)',
     cs.rod_groups.length === 2 &&
     cs.rod_groups[0].id === 'control_rods' && cs.rod_groups[1].id === 'shutdown_rods' &&
     typeof cs.rod_groups[0].steps === 'number' &&
     cs.rod_groups[0].max_steps === globalThis.RD.pwr2.kinetics.RODS.max_steps &&
     typeof cs.rod_groups[0].position_pct === 'number' &&
     typeof cs.pressure_setpoint === 'number' && typeof cs.steam_dump_pct === 'number' &&
     cs.steam_dump_setpoint > 6 && cs.steam_dump_setpoint < 8 &&
     cs.pumps.length === 1 && typeof cs.pumps[0].flow_pct === 'number' &&
     isFinite(cs.pumps[0].flow_pct) &&                       /* the board SPINS on this — a
                                                              * missing field was NaN and froze
                                                              * the RCP impeller (#506.5) */
     typeof cs.letdown_open === 'boolean' &&
     /* the protective isolate is its OWN field (#624 item 14) — a shut orifice lineup and an
      * isolated plant are indistinguishable on the two lamps above */
     typeof cs.letdown_isolated === 'boolean' &&
     typeof cs.feed_pump_speed_pct === 'number' &&
     typeof cs.cvcs_auto === 'boolean' && typeof cs.heater_auto === 'boolean' &&
     typeof cs.porv_block_open === 'boolean' && typeof cs.spray_valve_pct === 'number' &&
     typeof cs.charging_flow_normalized === 'number' && cs.load_mode !== undefined &&
     typeof cs.accumulator_valve_open === 'boolean' &&
     typeof cs.condensate_pump_running === 'boolean',
     Object.keys(cs).length + ' keys; feed speed tracks the coupled train at ' +
     cs.feed_pump_speed_pct.toFixed(0) + ' %');
  /* TURNED AROUND (stage B3): B2 built this as the courier — hand back
   * RD.PWR_CONFIG.protection itself, D4's reading — and B3 SUPERSEDED it with the measured
   * reason: the pwr config's automation channels issue commands PWR2 REFUSES, each refusal
   * throwing inside the service tick. The check now guards the supersession: the ACTING
   * parts empty (trips/actuations/channels/interlocks/ESF/runbacks are the engine's own),
   * the annunciator shape adopted, the failures menu exactly the injectable levers. */
  var pc = eng.getProtectionConfig();
  var baseAlarms = globalThis.RD.PWR_CONFIG.protection.alarms;
  /* THREE overrides since #783 (2026-09-18) — was one. `rod_limit_approach` 40 -> 10 (the
   * sourced RIL+10 in this bank's own step currency), and the two containment-pressure
   * CAPTIONS, which on the shared table name mitigations this plant does not perform — spray,
   * the fan realign, steam-line isolation, and (MEASURED for #783) a containment safety
   * injection PWR2's own protection has no channel for. Every other row must stay shared BY
   * REFERENCE, and a FOURTH silent divergence reds here. The containment arms pin that only
   * the LEARNING CAPTION moved: setpoint, direction, priority, instrument and the industry
   * string are asserted identical to the shared row, so a per-plant setpoint smuggled in
   * behind a caption edit still reds.
   *
   * ⚠ THE #500 OVERRIDE IS GONE AND THAT IS THE POINT OF THIS CHANGE, not an omission. It
   * rebuilt `pzr_level_low` at 17 % because the shared table's FIXED 25.0 % is this plant's
   * own sourced no-load level program point, so a healthy Mode 3, Hot Standby plant rode its
   * indicated level on the annunciator (measured: hot zero power settles 23.6-26.4 % over an
   * hour). The ruling reversed the SHAPE rather than the number *(OWNER RULING, 2026-08-28:
   * "go with as recommended for all")*: the shared row now reads `pzr_level_dev` at -20 points
   * and is correct on BOTH plants, so there is nothing left to override. Asserting the row is
   * shared by reference is therefore a real claim here — re-introducing a per-plant copy reds
   * it — and the second clause below pins the shape so "shared" cannot mean "shared and
   * absolute again". */
  /* capOnly() AND THE TWO CONTAINMENT ENTRIES ARE RETIRED (#784, OWNER RULING 2026-09-21
   * "Drop the override"). They asserted that PWR2 rewrote the two containment captions to
   * name their SETPOINT -- 'Containment Pressure High (3.5 psig)' / 'High-High (30 psig)' --
   * over the shared table's '(SI signal)' / '(spray/MSLI)', which named mitigations this
   * plant did not perform. #784 built them: measured on a large loss-of-coolant accident at
   * severity 1.0, safety injection latches at 5.58 s on the 3.5 psig backup, the fan coolers
   * realign at 49.5 s, the steam-line isolation shuts at 59.6 s and spray delivers at 88.2 s.
   * The shared text is TRUE on this plant, so the override went and the rows are shared again.
   *
   * WHAT GUARDS THEM NOW IS STRONGER, not weaker, and it is the same argument the #500 note
   * above makes: with no entry in OVERRIDDEN these two rows fall to the `a === baseAlarms[i]`
   * IDENTITY clause, so they must be the shared OBJECT -- re-introducing a per-plant copy
   * reds this check even if the copy is byte-identical. The old capOnly() could only say the
   * caption differed and everything else matched. */
  var OVERRIDDEN = {
    rod_limit_approach: function (a, b) { return a.setpoint === 10 && b.setpoint === 40; },
    /* #966: the ΔT rod-stop tiles ARRIVE on the engine's held bistable; every other field —
     * the margin reading they box, its 3 % line, the owner's 6 % turn-off margin — is the base row's */
    otdt_approach: function (a, b) { return dtRow(a, b, 'otdt_rod_stop'); },
    opdt_approach: function (a, b) { return dtRow(a, b, 'opdt_rod_stop'); }
  };
  function dtRow(a, b, sig) {
    if (a.arrive_on !== sig || b.arrive_on !== undefined) return false;
    var ka = Object.keys(a).filter(function (k) { return k !== 'arrive_on'; }), kb = Object.keys(b);
    return ka.length === kb.length && kb.every(function (k) { return a[k] === b[k]; });
  }
  var alarmsOk = Array.isArray(pc.alarms) && pc.alarms.length === baseAlarms.length &&
    pc.alarms.every(function (a, i) {
      if (a.id !== baseAlarms[i].id) return false;
      return OVERRIDDEN[a.id] ? OVERRIDDEN[a.id](a, baseAlarms[i]) : a === baseAlarms[i];
    }) &&
    (function () {
      var lo = pc.alarms.filter(function (a) { return a.id === 'pzr_level_low'; })[0];
      var dev = pc.alarms.filter(function (a) { return a.id === 'pzr_level_dev_low'; })[0];
      /* the two-rung deviation ladder: both on the program-relative channel, the warning
       * DEEPER than the caution, and the absolute rung retired. `pzr_level_lolo` stays
       * absolute on purpose — a hard inventory floor is not a program question. */
      return !!lo && !!dev && lo.instrument === 'pzr_level_dev' &&
             dev.instrument === 'pzr_level_dev' && lo.setpoint < dev.setpoint &&
             lo.priority === 'warning' && dev.priority === 'caution';
    })();
  /* channels carries EXACTLY the boron batch-dose panel since #507 wave 1 — its whole
   * vocabulary (set_boron_adjust {rate}, take_boron_sample, boron_analyzer) is real on this
   * plant now; every other pwr channel stays out (their actuators are internal) */
  ck('getProtectionConfig is PWR2 OWN config: acting parts empty EXCEPT the boron channel',
     pc !== globalThis.RD.PWR_CONFIG.protection &&
     pc.trips.length === 0 && pc.actuations.length === 0 &&
     /* TWO channels since #562, and they are NAMED rather than counted: the point of this
      * clause is that PWR2 admits pwr channels ONE AT A TIME, by an explicit criterion (its
      * whole vocabulary is a command PWR2 has, its input is live). A count would let a third
      * arrive unexamined, which is the thing the emptying rationale exists to prevent.
      * `boron_conc` rides BY REFERENCE off the pwr table; `afw_level` is PWR2's own def,
      * held in pwr2_shell because the retired engine already holds level inside its engine
      * and a second authority over one valve is the duplicate-authority veto. */
     pc.channels.length === 2 &&
     pc.channels.map(function (ch) { return ch.id; }).sort().join(',') === 'afw_level,boron_conc' &&
     pc.channels.filter(function (ch) { return ch.id === 'boron_conc'; })[0] === globalThis.RD.PWR_CONFIG.protection.channels.filter(function (ch) { return ch.id === 'boron_conc'; })[0] &&
     globalThis.RD.PWR_CONFIG.protection.channels.filter(function (ch) { return ch.id === 'afw_level'; }).length === 0 &&
     pc.interlocks.length === 0 && pc.runbacks.length === 0 &&
     alarmsOk &&
     /* 23 menu rows (cold_water_injection joined 2026-12-09, condenser_air_leak #530) + the TMI-2 polisher (2026-10-10), which is
      * scripted-only: in the table so the walkthrough can inject it, not on the menu */
     /* + the steam line break's two locations (owner ruling 2026-12-14) */
     Object.keys(pc.failures).length === 27 && !!pc.failures.condenser_air_leak && !!pc.failures.stuck_pzr_heaters /* #576 */ &&
     !!pc.failures.steam_line_break && !!pc.failures.steam_line_break_upstream &&
     !!pc.failures.condensate_polisher_trip && pc.failures.condensate_polisher_trip.scripted_only === true &&
     !!pc.failures.stuck_porv_open && !!pc.failures.rcp_trip && !!pc.failures.turbine_trip &&
     /* #933 — retired with the trip it failed */
     !pc.failures.anticipatory_trip_failure &&
     !!pc.failures.loss_of_feedwater &&
     /* #507 wave 3 — the rows existing machinery honestly injects */
     !!pc.failures.sg_overfeed && !!pc.failures.loss_of_offsite_power &&
     !!pc.failures.loss_of_condenser_vacuum && !!pc.failures.degraded_hpi &&
     !!pc.failures.large_loca && !!pc.failures.rcp_seal_leak &&
     !!pc.failures.pzr_level_sensor_stuck && !!pc.failures.pzr_level_sensor_low &&
     /* #507 wave 4 — the electrical pair; wave 5 — the tube rupture */
     !!pc.failures.station_blackout && !!pc.failures.sgtr &&
     /* #507 wave 6 — the failure levers + the two unlocked instrument rows */
     !!pc.failures.afw_failure && !!pc.failures.failure_to_scram &&
     !!pc.failures.failed_pzr_heaters && !!pc.failures.stuck_open_spray &&
     !!pc.failures.continuous_rod_withdrawal &&
     !!pc.failures.tavg_sensor_failure && !!pc.failures.porv_indicator_stuck_closed,
     'M4 gets a shape it can hold; the level ladder is program-relative on both plants ' +
     '(#500) so the only overridden rows are rod_limit_approach and the two containment ' +
     'captions (#783, caption only); boron_conc by reference');
  /* THE ONE ESF ENTRY (2026-08-20, the AFAS build). The board's AUX FEED word needs
   * automation.esf.afw === 'auto' to say STANDBY, and the kernel only emits that for a
   * listed system. commands stays empty; the arm is the engine's own selector, read and set through `arm`
   * (2026-12-23), so the kernel's word cannot differ from the plant. */
  ck('esf_systems carries exactly the afw arm, no command list, and its arm IS the engine\'s selector',
     pc.esf_systems.length === 1 && pc.esf_systems[0].id === 'afw' &&
     Array.isArray(pc.esf_systems[0].commands) && pc.esf_systems[0].commands.length === 0 &&
     (function () {
       var lay = new globalThis.RD.ControlLayer(eng, pc), word = function () { return lay.getAutomationState().esf.afw; }, a = [word()];
       lay.setEsfAuto('afw', false); a.push(word(), eng.eng.aw.auto); lay.setEsfAuto('afw', true); a.push(word(), eng.eng.aw.auto);
       eng.applyCommand({ action: 'set_afw', active: false }); a.push(word()); eng.applyCommand({ action: 'set_afw', auto: true }); a.push(word());
       return a.join() === 'auto,manual,false,auto,true,manual,auto';
     })(), 'the word, set_esf_auto and STOP/AUTO move one switch');
  /* THE SEAM THE HEADLESS PASS CAUGHT (2026-08-20): the kernel's channel-less fast path in
   * getAutomationState returned {channels: []} WITHOUT the esf dict — a path only PWR2's
   * config (esf_systems, no channels) reaches, so no PWR1 gate could ever see it and the
   * AUX FEED word read SECURED over an armed AFAS. Pinned here at the exact stack seam the
   * shell ships through: the kernel over THIS engine's config. */
  /* With the boron channel present (#507 wave 1) the kernel takes its FULL path, not the
   * channel-less fast path this check was written against — the esf dict must survive the
   * route change (the 2026-08-20 defect was esf missing on ONE of the two paths). */
  ck('the kernel emits automation.esf.afw = \'auto\' over PWR2\'s config (full path, 1 channel)',
     (function () {
       var lay = new globalThis.RD.ControlLayer(eng, eng.getProtectionConfig());
       var a = lay.getAutomationState();
       return a && a.esf && a.esf.afw === 'auto' && a.channels.length === 2 &&
              a.channels.map(function (c) { return c.id; }).sort().join(',') === 'afw_level,boron_conc';
     })(),
     'the board\'s STANDBY word reads this dict, nothing else');
  ck('getStartupLineup/getActiveFailures exist and answer',
     Array.isArray(eng.getStartupLineup()) && Array.isArray(eng.getActiveFailures()) &&
     eng.getActiveFailures().length === 0, '');
  }

  if (grp('B')) {
  /* ---- 1b. TWO REAL BANKS (#506.3) ----------------------------------------------------------
   * The shutdown group used to be a fabrication: `scrammed ? 0 : 200`, a one-frame snap
   * beside the control bank's ramp — the owner's "shutdown rods moved too fast on scram",
   * verbatim. Both banks are the engine's now, each with its own ramp (control 2.5 s,
   * shutdown 2.0 s) and its own group-routed drive. Sampled MID-RAMP, where the snap and
   * the ramp disagree most. */
  (function () {
    var e2 = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) e2.step(0.02);            /* 2 s of settle */
    e2.applyCommand({ action: 'scram' });
    for (i = 0; i < 50; i++) e2.step(0.02);                 /* 1.0 s into the ramps */
    var g = e2.getControlState().rod_groups;
    ck('mid-scram, BOTH banks are ramping — shutdown ahead of control, neither snapped',
       /* FRACTIONS OF TRAVEL, not steps (#602): at t+1.0 s a 2.5 s ramp has 60 % left and a
        * 2.0 s ramp 50 %. The old 80-140 / 60-120 windows were those fractions of a 200-step
        * bank; the bands travel with the scale, the claim does not move. */
       g[0].steps > frac(0.40) && g[0].steps < frac(0.70) &&
       g[1].steps > frac(0.30) && g[1].steps < frac(0.60) &&
       g[1].steps < g[0].steps,
       'control ' + g[0].steps + ', shutdown ' + g[1].steps + ' at t+1.0 s (snap read 0)');
    for (i = 0; i < 150; i++) e2.step(0.02);
    var g2 = e2.getControlState().rod_groups;
    ck('...and both reach 0', g2[0].steps === 0 && g2[1].steps === 0,
       g2[0].steps + '/' + g2[1].steps);
    /* the shutdown drive is GROUP-ROUTED: before #506 group_id was dropped and this command
     * drove the CONTROL bank (the board's shutdown Withdraw silently moved the wrong bank) */
    var e3 = new SH.PWR2Engine({});
    for (i = 0; i < 50; i++) e3.step(0.02);
    /* "LEAVES THE CONTROL BANK ALONE" means unchanged, so read where it was (#704) — this
     * asserted `=== bank()`, true only while the at-power initial condition booted on its
     * upper stop. Byte-identical on the old plant. */
    var ctl3 = e3.getControlState().rod_groups[0].steps;
    e3.applyCommand({ action: 'rod_nudge', group_id: 'shutdown_rods', steps: -5 });
    for (i = 0; i < 500; i++) e3.step(0.02);
    var g3 = e3.getControlState().rod_groups;
    ck('a shutdown-group nudge moves the SHUTDOWN bank and leaves the control bank alone',
       g3[1].steps < bank() && g3[0].steps === ctl3,
       'control ' + g3[0].steps + ', shutdown ' + g3[1].steps);
  })();
  }

  if (grp('C')) {
  /* ---- 1c. THE RHR ALIGN REFUSALS (#507 wave 2, the #458 ruled shape) -----------------------
   * A refusal, NOT an interlock *(OWNER RULING, 2026-08-12: "A'")*: the message says
   * "lineup", ISOLATE is never refused, and the SI case carries the ruled industry text.
   * Both surfaced to the player by the #505 click path. */
  (function () {
    var e4 = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) e4.step(0.02);
    var msgP = null, msgSI = null, isoOk = false;
    try { e4.applyCommand({ action: 'set_rhr', active: true }); }
    catch (ep) { msgP = String(ep.message); }
    e4.eng.ec.hhsiRunning = true;
    try { e4.applyCommand({ action: 'set_rhr', active: true }); }
    catch (es) { msgSI = String(es.message); }
    e4.eng.ec.hhsiRunning = false;
    try { e4.applyCommand({ action: 'set_rhr', active: false }); isoOk = true; } catch (ei) {}
    ck('ALIGN refuses at power (permissive) and with injection pumps running (the ruled ' +
       'lineup message — #510 LOW: it no longer asserts "(SI actuated)" over a manual pump ' +
       'start); ISOLATE never',
       msgP !== null && /425 psig/.test(msgP) &&
       msgSI !== null && /injection pumps are running/.test(msgSI) &&
       !/interlock/i.test(msgSI) && !/SI actuated/.test(msgSI) &&
       isoOk,
       'power: "' + (msgP || '').slice(0, 40) + '…"; pumps: "' + (msgSI || '').slice(0, 40) + '…"');
  })();
  }

  if (grp('D')) {
  /* ---- 1d. THE CASUALTY ROWS (#507 wave 3) --------------------------------------------------
   * Every new menu row injected against the live shell, each with its OBSERVABLE effect —
   * a menu entry for a lever that does nothing would be a lie wearing a casualty's name.
   * The instrument rows are the two-layer claim: the failure must land on the BOARD's
   * reused layer (this.instruments) as well as the internal RPS channels — measured before
   * the mirror, an injected failure was invisible on the board. */
  (function () {
    var e5 = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) e5.step(0.02);
    e5.applyCommand({ action: 'inject_failure', failure_id: 'pzr_level_sensor_low' });
    e5.step(0.02); e5.step(0.02);
    var boardStuck = e5.instruments.reading.pzr_level === 20 &&
                     Math.abs(e5.eng.ins.reading.pzr_level - 20) < 0.5 &&
                     e5.getTrueState().pzr_level_pct > 40;
    e5.applyCommand({ action: 'clear_failure', failure_id: 'pzr_level_sensor_low' });
    for (i = 0; i < 5; i++) e5.step(0.02);
    var healed = Math.abs(e5.instruments.reading.pzr_level - e5.getTrueState().pzr_level_pct) < 5;
    ck('pzr_level_sensor_low sticks BOTH instrument layers at 20 % over healthy truth, and clears',
       boardStuck && healed,
       'board ' + e5.instruments.reading.pzr_level.toFixed(1) + ' after clear; the pre-mirror defect ' +
       'was a board that never saw the failure');
    e5.applyCommand({ action: 'inject_failure', failure_id: 'degraded_hpi', severity: 0.5 });
    e5.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_condenser_vacuum' });
    e5.applyCommand({ action: 'inject_failure', failure_id: 'rcp_seal_leak' });
    var d0 = e5.eng.brk.discharged_kg;
    for (i = 0; i < 500; i++) e5.step(0.02);
    var leakRate = (e5.eng.brk.discharged_kg - d0) / 10;
    var act = e5.getActiveFailures();
    /* wave 6 (#507): degraded_hpi writes hhsiAvail — the seat the PHYSICS reads. Wave 3
     * wrote ec.avail, which stepECCS never consults, so the row was INERT on flow through
     * two green gate runs; the flow itself is now the assertion (at a pressure below the
     * shutoff head, half availability must deliver half the flow). */
    ck('degraded_hpi halves the SI FLOW the physics delivers, vacuum row secures CW, the ' +
       'seal leak is HOLDABLE — all reported',
       e5.eng.ec.hhsiAvail === 0.5 && e5.eng.cwPumps === false &&
       (function () {
         var full = globalThis.RD.pwr2.eccs.stepECCS(
           { hhsiRunning: true, lhsiRunning: false, hhsiAvail: 1, lhsiAvail: 1, injected_kg: 0 },
           { P: 5.0, nodes: e5.eng.sys.nodes }, 0).hhsi_kgs;
         var half = globalThis.RD.pwr2.eccs.stepECCS(
           { hhsiRunning: true, lhsiRunning: false, hhsiAvail: e5.eng.ec.hhsiAvail,
             lhsiAvail: 1, injected_kg: 0 },
           { P: 5.0, nodes: e5.eng.sys.nodes }, 0).hhsi_kgs;
         return full > 0 && Math.abs(half / full - 0.5) < 1e-9;
       })() &&
       leakRate > 0.5 && leakRate < 1.85 &&
       act.indexOf('degraded_hpi') !== -1 && act.indexOf('loss_of_condenser_vacuum') !== -1 &&
       act.indexOf('rcp_seal_leak') !== -1,
       'leak ' + leakRate.toFixed(2) + ' kg/s vs 1.85 max charging; active [' + act.join(',') + ']');

    /* THE ALL-CLEAR CLEARS EVERYTHING (#510 M-3): pile the wave-3/4/6 levers on top of the
     * three rows already standing, clear all, and the ENGINE-DERIVED list — the same
     * detector the sweep now iterates — must read empty, with the levers measurably reset
     * (the old three-command clear left nine of these standing behind a green "all clear"). */
    e5.applyCommand({ action: 'inject_failure', failure_id: 'failure_to_scram' });
    e5.applyCommand({ action: 'inject_failure', failure_id: 'failed_pzr_heaters' });
    e5.applyCommand({ action: 'inject_failure', failure_id: 'afw_failure' });
    e5.applyCommand({ action: 'inject_failure', failure_id: 'sg_overfeed' });
    e5.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_offsite_power' });
    e5.step(0.02);
    e5.applyCommand({ action: 'clear_all_failures' });
    for (i = 0; i < 5; i++) e5.step(0.02);
    var actClr = e5.getActiveFailures();
    ck('clear_all_failures clears EVERY standing row through its own per-id clear — the ' +
       'derived list reads empty and the levers are genuinely reset (#510 M-3)',
       actClr.length === 0 && e5.eng.scramBlocked !== true && !e5.eng.pzDrivers.heaters_failed &&
       e5.eng.aw.blocked !== true && e5.eng.fw.overfeed !== true && e5.eng.ec.hhsiAvail === 1 &&
       e5.eng.cwPumps === true && e5.eng.elec.offsite === true && (!e5.eng.brk || !e5.eng.brk.open),
       'active after clear-all: [' + actClr.join(',') + ']');
  })();
  }

  if (grp('D2')) {
  /* ---- 1d2. THE OVERFEED SEAT (#510 M-12) --------------------------------------------------- */
  (function () {
    var eO = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) eO.step(0.02);
    eO.applyCommand({ action: 'set_feedwater_flow', pct: 50 });      /* MANUAL at 0.5 */
    for (i = 0; i < 50; i++) eO.step(0.02);
    var man0 = eO.eng.fw.manual_frac, auto0 = eO.eng.fw.auto;
    eO.applyCommand({ action: 'inject_failure', failure_id: 'sg_overfeed' });
    for (i = 0; i < 1500; i++) eO.step(0.02);
    var duringOk = eO.eng.fw.feed_frac > 1.1 && eO.eng.fw.manual_frac === man0 &&
                   eO.eng.fw.auto === auto0 &&
                   eO.getActiveFailures().indexOf('sg_overfeed') !== -1;
    eO.applyCommand({ action: 'clear_failure', failure_id: 'sg_overfeed' });
    for (i = 0; i < 1500; i++) eO.step(0.02);
    ck('sg_overfeed is its own SEAT (#510 M-12): a failed-open valve feeds 1.2x while the ' +
       'operator\'s MANUAL 0.5 lineup stands untouched, reports as active, and the clear ' +
       'releases the valve back to the standing lineup — never force-selecting AUTO',
       duringOk && eO.eng.fw.auto === auto0 && eO.eng.fw.manual_frac === man0 &&
       Math.abs(eO.eng.fw.feed_frac - man0) < 0.1 &&
       eO.getActiveFailures().indexOf('sg_overfeed') === -1,
       'feed ' + eO.eng.fw.feed_frac.toFixed(2) + ' after clear against manual ' + man0 +
       ' (the old row rewrote the demand and the clear flipped the selector)');
  })();
  }

  if (grp('D3')) {
  /* ---- 1d3. THE BOARD RAILS TOO (#510 M-5) --------------------------------------------------- */
  (function () {
    var eR = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) eR.step(0.02);
    eR.applyCommand({ action: 'set_instrument_failure', instrument_id: 'primary_pressure',
                      mode: 'fail_low' });
    eR.step(0.02); eR.step(0.02);
    var spec = eR.eng.ins.channels.primary_pressure.spec;
    ck('fail_low rails the BOARD layer at the channel\'s own range floor (#510 M-5: the old ' +
       '`ch.range` read undefined on every internal channel and the board froze at its ' +
       'healthy reading while the RPS channel railed)',
       eR.instruments.reading.primary_pressure === spec.range[0] &&
       eR.eng.ins.reading.primary_pressure < 0.5,
       'board ' + eR.instruments.reading.primary_pressure + ' vs range floor ' + spec.range[0]);
  })();

  /* ---- 1d3b. EVERY PANEL ROW CAN ACTUALLY BE FAILED (#563 item 1) ----------------------------
   * The advanced instrument-failure panel is the Hard Rule 1 teaching tool, and physics.html
   * sells it. It refused 35 of its own 50 rows with a raw module string until 2026-08-30,
   * because the mirror-only path was hard-coded to ONE id. The regression was invisible to
   * every gate here: the partition check compares the shell's action list against the RETIRED
   * engine's, and `set_instrument_failure` is present in both, so nothing asked whether the
   * ids it accepts are the ids the panel offers.
   *
   * Three separate claims, because they fail separately: the command is accepted; a genuinely
   * unknown id is STILL refused (the property that stops a typo landing silently); and the
   * reading MOVES, which is the only one that cannot be satisfied by a dark wire. */
  (function () {
    var specs = globalThis.RD.PWR_CONFIG.instruments;
    var e0 = new SH.PWR2Engine({});
    var rows = Object.keys(e0.getInstruments()).filter(function (id) { return specs[id]; });

    var threw = [];
    rows.forEach(function (id) {
      var eF = new SH.PWR2Engine({});
      for (var i = 0; i < 20; i++) eF.step(0.02);
      try { eF.applyCommand({ action: 'set_instrument_failure', instrument_id: id, mode: 'dead' }); }
      catch (err) { threw.push(id); }
    });
    ck('every row of the advanced panel accepts an instrument failure — all ' + rows.length +
       ' of them (#563 item 1: 35 threw `pwr2_instruments: no channel "<id>"` at the player, ' +
       'because only porv_indicator was allowed down the mirror-only path)',
       threw.length === 0, threw.length + ' refused' + (threw.length ? ': ' + threw.slice(0, 6).join(', ') : ''));

    var unknownRefused = false;
    var eU = new SH.PWR2Engine({});
    try { eU.applyCommand({ action: 'set_instrument_failure', instrument_id: 'not_a_channel', mode: 'dead' }); }
    catch (err) { unknownRefused = true; }
    ck('...and an id that is not a board channel is STILL refused — the generalised guard tests ' +
       'the numeric channel map, not merely "the engine has never heard of it"',
       unknownRefused, 'accepted a typo');

    /* THE EFFECT, NOT THE WRITE. A count, not one channel: a single hand-picked id is one
     * refactor away from being the only one that works. 21 of the 50 legitimately do not move
     * under `dead` at hot full power — they already read their own range floor there (hpi_flow,
     * afw_flow, adv_valve and friends at zero flow). The derived channels were dark too until
     * #900 (1d3b2 below owns them).
     * MEASURED 2026-08-30 over the same 50 rows: retired 28 move, PWR2 29. */
    var moved = 0;
    rows.forEach(function (id) {
      var a = new SH.PWR2Engine({}), b = new SH.PWR2Engine({});
      for (var i = 0; i < 100; i++) { a.step(0.02); b.step(0.02); }
      try { b.applyCommand({ action: 'set_instrument_failure', instrument_id: id, mode: 'dead' }); }
      catch (err) { return; }
      for (i = 0; i < 5; i++) { a.step(0.02); b.step(0.02); }
      if (a.getInstruments()[id] !== b.getInstruments()[id]) moved++;
    });
    ck('...and the BOARD READING actually moves for at least as many rows as the retired ' +
       'engine managed — 28 of 50 there, measured; accepting the command is not the claim',
       moved >= 28, moved + ' of ' + rows.length + ' rows changed under `dead`');
  })();

  /* ---- 1d3b2. EVERY DERIVED CHANNEL TAKES ITS OWN FAILURE (#900) ---------------------------------
   * Nine of the eleven accepted any failure and kept tracking; `noisy` on subcooling_margin read
   * `undefined`, so neither of its alarms could arm. The list is read off the spec table (`derived`),
   * so a twelfth channel joins by existing. A healthy twin is the reference: a reading that only
   * moved because the plant did is not a failed channel.
   * INJECTION (pwr_instruments, by hand — this runner mutates the shell): `_derived` returning `val`
   * -> red on nine channels; `centre` back to `this.lagged[id]` -> red on the noisy arm. */
  (function () {
    var bad = [], tried = 0;
    ['stuck', 'drift', 'noisy', 'dead'].forEach(function (mode) {
      var ref = new SH.PWR2Engine({}), ids = Object.keys(ref.instruments.specs).filter(function (id) {
        return ref.instruments.specs[id].derived; });
      var eD = new SH.PWR2Engine({});
      for (var i = 0; i < 100; i++) { ref.step(0.02); eD.step(0.02); }
      ids.forEach(function (id) {
        var v = mode === 'stuck' ? ref.instruments.reading[id] + 7 : mode === 'drift' ? 1 : undefined;
        try { eD.applyCommand({ action: 'set_instrument_failure', instrument_id: id, mode: mode, value: v }); }
        catch (err) { bad.push(id + '/' + mode + ' threw'); }
      });
      var spread = {};
      for (i = 0; i < 50; i++) { ref.step(0.02); eD.step(0.02);
        ids.forEach(function (id) { spread[id] = Math.max(spread[id] || 0,
          Math.abs(eD.instruments.reading[id] - ref.instruments.reading[id])); }); }
      ids.forEach(function (id) { tried++;
        var v = eD.instruments.reading[id];
        if (!(typeof v === 'number' && isFinite(v)) || !(spread[id] > 0.05)) bad.push(id + '/' + mode + ' ' + v); });
    });
    ck('#900: every DERIVED channel takes stuck, drift, noisy and dead — the reading leaves the healthy twin ' +
       'and stays a number', tried >= 44 && bad.length === 0, tried + ' cells' + (bad.length ? '; dark: ' + bad.join(', ') : ''));
  })();

  /* ---- 1d3b3. ONE FAILURE, ONE DEFINITION (#899) --------------------------------------------------
   * The gauge must show what protection reads (HR1). Each layer used to apply the failure itself:
   * `noisy` swung protection's pressure 305 psi behind a gauge that moved 29, `stuck` froze at two
   * readings, the rails differed. Asserted EVERY step, not at the end, because two noisy channels
   * can agree at one instant. All twins failed at once: the plant trips, the claim stands.
   * The gauge = the plant's channel PEGGED AT THE GAUGE'S SCALE, and one way only: the scale must
   * never reach back into the plant. The first form of this check asked for plain equality and so
   * pinned a defect: steam flow narrowed to its gauge's 1.2 could not reach the 1.55 SI setpoint. */
  (function () {
    var IC2 = globalThis.RD.PWR_CONFIG, IN2 = globalThis.RD.pwr2.instruments, worst = [], cells = 0;
    ['stuck', 'drift', 'noisy', 'dead', 'fail_low', 'fail_high'].forEach(function (mode) {
      var e = new SH.PWR2Engine({}), ids = Object.keys(e.eng.ins.channels).filter(function (id) { return IC2.instruments[id]; });
      for (var i = 0; i < 100; i++) e.step(0.02);
      var was = {}, gap = {};
      ids.forEach(function (id) { was[id] = e.instruments.reading[id];
        e.applyCommand({ action: 'set_instrument_failure', instrument_id: id, mode: mode }); });
      for (i = 0; i < 100; i++) { e.step(0.02);
        ids.forEach(function (id) { gap[id] = Math.max(gap[id] || 0, Math.abs(
          Math.max(IC2.instruments[id].range[0], Math.min(IC2.instruments[id].range[1], e.eng.ins.reading[id])) -
          e.instruments.reading[id])); }); }
      ids.forEach(function (id) { cells++;
        if (!(gap[id] === 0)) worst.push(id + '/' + mode + ' ' + gap[id]);
        if (mode === 'stuck' && e.instruments.reading[id] !== was[id]) worst.push(id + '/stuck moved off the gauge'); });
    });
    ck('#899: a failed channel reads on the gauge what protection reads, pegged at the gauge scale, every step, in all six modes; ' +
       'a blank `stuck` holds the reading the gauge showed', cells >= 100 && worst.length === 0,
       cells + ' cells' + (worst.length ? '; apart: ' + worst.slice(0, 8).join(', ') : ''));

    var si = [['fail_high'], ['stuck', 2.0]].map(function (m) {
      var eS = new SH.PWR2Engine({});
      for (var q = 0; q < 100; q++) eS.step(0.02);
      /* the row reads the venturi channel, sg_steam_flow (hhsf critic MEDIUM-1, 2026-12-14) */
      eS.applyCommand({ action: 'set_instrument_failure', instrument_id: 'sg_steam_flow', mode: m[0], value: m[1] });
      for (q = 0; q < 500; q++) eS.step(0.02);
      var hh = (eS.eng.rpsReport.functions || []).filter(function (f) { return f.id === 'hi_hi_steam_flow'; })[0];
      return (hh && hh.tripping ? 'tripping' : 'quiet') + '/si ' + eS.eng.pt.si + '@gauge ' + eS.instruments.reading.sg_steam_flow +
             '/plant ' + eS.eng.ins.reading.sg_steam_flow; });
    /* 2026-12-14: the row is steam-line isolation coincident with SI (Ginna B 3.3.2 Fn 4e), no
     * longer an SI initiator. The check's point survives: the 1.2 gauge peg does not disarm the
     * bistable, which still TRIPS — and, alone, starts nothing. It asserted SI until then. */
    ck('...and the gauge scale never disarms protection: a total-steam-flow (venturi) channel failed high still trips the ' +
       'high-high bistable while its gauge pegs at 2.0 and the plant channel reads its own 2.5 rail (and, with no SI, starts nothing)',
       /* the venturi gauge spans 2.0, above the 1.55 setpoint, so the TRIP alone no longer proves the
        * plant channel was not narrowed to the gauge (#899): the plant reading at its own 2.5 rail
        * (failed high) and at the stuck 2.0 (inside both spans) carries that half now */
       si.join() === 'tripping/si false@gauge 2/plant 2.5,tripping/si false@gauge 2/plant 2', si.join(', '));

    var eM = new SH.PWR2Engine({}), refused = 0, still;
    for (var j = 0; j < 50; j++) eM.step(0.02);
    ['none', 'fail_hi', undefined].forEach(function (m) {
      try { eM.applyCommand({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: m }); }
      catch (err) { if (/REFUSED/.test(err.message)) refused++; } });
    still = eM.getActiveFailures().length;
    /* the board-only probe was rcs_flow until #849 made it the RPS transmitter's twin;
     * pzr_spray_flow is still board-only */
    var railed = ['fail_low', 'fail_high'].map(function (m) {
      eM.applyCommand({ action: 'set_instrument_failure', instrument_id: 'pzr_spray_flow', mode: m }); eM.step(0.02);
      return eM.instruments.reading.pzr_spray_flow; });
    ck('...an unknown or missing failure mode is REFUSED and fails nothing, and a board-only channel rails',
       refused === 3 && still === 0 && railed.join() === '0,110', refused + ' refused, ' + still + ' failed; pzr_spray_flow ' + railed.join(' / '));
    /* #849: THE BOARD'S RCS FLOW IS THE RPS's FLOW TRANSMITTER (WTSM 3.2: "This flow signal is
     * used for indication and protection"). Failing it from the board's own list reaches what
     * lo_flow reads, the gauge shows that reading, the Failures tab lists it once under the
     * board id, and the clear heals both. MEASURED before: gauge railed, RPS unmoved, no trip. */
    var eF = new SH.PWR2Engine({});
    for (j = 0; j < 100; j++) eF.step(0.02);
    eF.applyCommand({ action: 'set_instrument_failure', instrument_id: 'rcs_flow', mode: 'fail_low' });
    for (j = 0; j < 100; j++) eF.step(0.02);
    var afF = eF.getActiveFailures();
    var fOk = eF.eng.ins.failure.loop_flow && eF.eng.ins.reading.loop_flow === 0 && eF.instruments.reading.rcs_flow === 0 &&
              eF.eng.pt.reactor_trip === true && eF.eng.pt.trip_cause === 'lo_flow' &&
              afF.filter(function (x) { return x === 'instrument:rcs_flow'; }).length === 1 &&
              afF.indexOf('instrument:loop_flow') < 0;
    eF.applyCommand({ action: 'clear_instrument_failure', instrument_id: 'rcs_flow' });
    for (j = 0; j < 100; j++) eF.step(0.02);
    /* NOISY: the two layers' own noise streams differ, so only the handoff makes them agree */
    var eN = new SH.PWR2Engine({}), gapN = 0;
    for (j = 0; j < 100; j++) eN.step(0.02);
    eN.applyCommand({ action: 'set_instrument_failure', instrument_id: 'rcs_flow', mode: 'noisy' });
    for (j = 0; j < 100; j++) { eN.step(0.02);
      gapN = Math.max(gapN, Math.abs(Math.max(0, Math.min(120, eN.eng.ins.reading.loop_flow)) - eN.instruments.reading.rcs_flow)); }
    ck('#849: rcs_flow failed LOW from the board reaches the RPS flow channel (lo_flow trips), the gauge shows it (noisy: every step), the tab lists it once; the clear heals both',
       fOk && gapN === 0 && !eF.eng.ins.failure.loop_flow && eF.getActiveFailures().length === 0 && eF.instruments.reading.rcs_flow > 90,
       'trip ' + eF.eng.pt.trip_cause + ', failures ' + JSON.stringify(afF) + ', noisy gap ' + gapN + ', gauge after clear ' + eF.instruments.reading.rcs_flow);
    var pf = IC2.physics_failures;
    ck('...and the two layers carry ONE default drift rate and ONE default noise multiplier (#901)',
       IN2.DRIFT_SPAN_PER_MIN === pf.DEFAULT_DRIFT_SPAN_PER_MIN && IN2.NOISY_MULT === pf.DEFAULT_NOISE_SCALE,
       (100 * IN2.DRIFT_SPAN_PER_MIN) + ' % of span a minute, x' + IN2.NOISY_MULT);
  })();

  /* ---- 1d3c. SPRAY WITH THE COOLANT PUMP STOPPED (#973), by the player's own control ----------- */
  (function () {
    function ride(cmds, secs) {
      var e = new SH.PWR2Engine({ initial_state: 'hot_zero_power' });
      e.applyCommand({ action: 'set_rcp', running: false });
      e.applyCommand({ action: 'set_heater', mode: 'manual', pct: 0 });
      cmds.forEach(function (c) { e.applyCommand(c); });
      for (var i = 0; i < secs * 50; i++) e.step(0.02);
      return e;
    }
    function psia(e) { return e.eng.sys.P * 145.038; }
    var SP = { action: 'set_spray', pct: 100 };
    var eOff = ride([{ action: 'set_spray', pct: 0 }], 600), eOn = ride([SP], 600);
    var c = eOn.getControlState();
    ck('set_spray works with the coolant pump stopped, from the charging pumps, and weaker',
       psia(eOff) - psia(eOn) > 150 && psia(eOn) > 1600 && c.spray_source === 'charging' && c.spray_valve_pct < 60,
       'shut ' + psia(eOff).toFixed(0) + ' psia, open ' + psia(eOn).toFixed(0) + ' psia at 600 s; delivered ' + c.spray_valve_pct.toFixed(1) + ' %');
    var eP = ride([SP, { action: 'set_charging_pump', running: false }], 200), cP = eP.getControlState();
    var eB = ride([SP, { action: 'inject_failure', failure_id: 'station_blackout' }], 200), cB = eB.getControlState();
    ck('charging pump off, or no power: nothing arrives, the player\'s 100 % stands, the reason is published',
       [cP, cB].every(function (q) { return q.spray_valve_pct === 0 && q.spray_demand_pct === 100 && q.spray_no_flow === 'charging'; }),
       'pump off ' + cP.spray_valve_pct + ' %, blackout ' + cB.spray_valve_pct + ' %');
    /* a save from before #973, mid-spray with the pump off: no `_pzAuxKgs`, and the retired door's driver */
    var sv = JSON.parse(JSON.stringify(eOn.saveState()));
    delete sv.state.scalars._pzAuxKgs; sv.state.scalars.pzDrivers.aux_spray = 1;
    var eL = new SH.PWR2Engine({ initial_state: 'hot_zero_power' }); eL.loadState(sv);
    for (var i = 0; i < 500; i++) { eL.step(0.02); eOn.step(0.02); }
    ck('an old save in mid-spray with the pump off loads and sprays from the charging pumps',
       eL.getControlState().spray_source === 'charging' && Math.abs(psia(eL) - psia(eOn)) < 1,
       'after 10 s ' + psia(eL).toFixed(1) + ' against ' + psia(eOn).toFixed(1) + ' psia');
  })();
  }

  if (grp('D4')) {
  /* ---- 1d4. HR1 ON THE RHR PERMISSIVE (#510 M-2) --------------------------------------------- */
  (function () {
    var eP = new SH.PWR2Engine({ initial_state: 'hot_shutdown' });
    for (var i = 0; i < 100; i++) eP.step(0.02);
    eP.applyCommand({ action: 'set_rhr', active: false });        /* start unaligned */
    eP.applyCommand({ action: 'set_instrument_failure', instrument_id: 'primary_pressure',
                      mode: 'fail_high' });
    eP.step(0.02); eP.step(0.02);
    var refused = false, msgP = '';
    try { eP.applyCommand({ action: 'set_rhr', active: true }); }
    catch (e2) { refused = true; msgP = e2.message || ''; }
    ck('the RHR permissive reads the INSTRUMENT and the refusal quotes the INDICATED value ' +
       '(#510 M-2 — HR1: a rail-high channel refuses the align on a genuinely depressurized ' +
       'plant; the old form read AND quoted true pressure)',
       refused && /indicates/.test(msgP) && eP.eng.sys.P * 145.038 - 14.7 < 425,
       'true ' + (eP.eng.sys.P * 145.038 - 14.7).toFixed(0) + ' psig; ' + msgP.slice(0, 70));
  })();
  }

  if (grp('D5')) {
  /* ---- 1d5. THE LOFW (Loss Of FeedWater) SEAT (#785) -----------------------------------------
   * SAME SHAPE AS #671's RCP row: `fw.pumpA`/`fw.pumpB` are the operator's own RUN flags
   * (#605, #200) and the injection deliberately leaves them alone (it zeroes pumpAAvail/
   * pumpBAvail instead), so the detector cannot read those flags — reading them made an
   * injected casualty invisible AND made the board's own FEED PUMPS OFF file one nobody
   * injected. Both directions, because a probe written for only one would pass on a detector
   * that still gets the other wrong. */
  head('THE LOFW SEAT  [#785 — invisible+unclearable when injected, filed for free on FEED PUMPS OFF]');
  (function () {
    var i;
    var eLW = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eLW.step(0.02);
    var p0 = eLW.getTrueState().power_pct;
    eLW.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
    for (i = 0; i < 6000; i++) eLW.step(0.02);
    var pAfter = eLW.getTrueState().power_pct;
    ck('#785: an INJECTED loss_of_feedwater appears in the failures list, and the plant ' +
       'actually loses power on it (99.6 -> 0.1 % measured, no casualty is a slow one)',
       eLW.getActiveFailures().indexOf('loss_of_feedwater') !== -1 && pAfter < 50,
       p0.toFixed(1) + ' % -> ' + pAfter.toFixed(1) + ' %, active [' +
       eLW.getActiveFailures().join(',') + ']');
    eLW.applyCommand({ action: 'clear_failure', failure_id: 'loss_of_feedwater' });
    ck('...and clear_failure clears the SEAT without throwing',
       eLW.getActiveFailures().indexOf('loss_of_feedwater') === -1, '');

    /* THE FALSE POSITIVE. The board's own FEED PUMPS OFF is a normal, un-injected action
     * (#605: the selector IS the control) and must never file a casualty against the
     * operator who pressed it. */
    var eLF = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eLF.step(0.02);
    eLF.applyCommand({ action: 'set_feedwater_flow', pct: 0, secure: true });
    for (i = 0; i < 100; i++) eLF.step(0.02);
    ck('#785: securing the feed pumps BY HAND (set_feedwater_flow {pct:0, secure:true}, no ' +
       'injection) files NOTHING — the pre-fix detector reported ["loss_of_feedwater"] here',
       eLF.getActiveFailures().indexOf('loss_of_feedwater') === -1,
       'active [' + eLF.getActiveFailures().join(',') + '], pumpA ' + eLF.eng.fw.pumpA +
       ', pumpB ' + eLF.eng.fw.pumpB);
  })();

  /* ---- THE AFW (Auxiliary FeedWater) BLOCK SEAT (#787) -----------------------------------------
   * SAME SHAPE AS #785's LOFW row and #671's RCP row: `eng.aw.blocked` is shared by the
   * `afw_failure` injection AND the board's own AFW block valve (`set_afw_block`/`block_afw`, an
   * ordinary VALVE_TOGGLE at ui/diagram/board/pwr_board_wiring.js:2706) — both drive it through
   * the SAME `afw_block` command. Both directions, because a probe written for only one would
   * pass on a detector that still gets the other wrong. */
  head('THE AFW BLOCK SEAT  [#787 — filed for free when the player closes the block valve by hand]');
  (function () {
    var i;
    var eAI = new SH.PWR2Engine({});
    eAI.applyCommand({ action: 'inject_failure', failure_id: 'afw_failure' });
    ck('#787: an INJECTED afw_failure appears in the failures list',
       eAI.getActiveFailures().indexOf('afw_failure') !== -1,
       'active [' + eAI.getActiveFailures().join(',') + ']');
    eAI.applyCommand({ action: 'clear_failure', failure_id: 'afw_failure' });
    ck('...and clear_failure clears the SEAT without throwing',
       eAI.getActiveFailures().indexOf('afw_failure') === -1, '');

    /* THE FALSE POSITIVE, measured: set_afw_block {open:false} with no injection ->
     * getActiveFailures() ["afw_failure"]; reopening -> []. This is the TMI-2 walkthrough's
     * own valve (Three Mile Island Unit 2) — closing and reopening it must file nothing. */
    var eAB = new SH.PWR2Engine({});
    eAB.applyCommand({ action: 'set_afw_block', open: false });
    ck('#787: closing the AFW block valve BY HAND (set_afw_block {open:false}, no injection) ' +
       'files NOTHING — the pre-fix detector reported ["afw_failure"] here',
       eAB.getActiveFailures().indexOf('afw_failure') === -1,
       'active [' + eAB.getActiveFailures().join(',') + '], aw.blocked ' + eAB.eng.aw.blocked);
    eAB.applyCommand({ action: 'set_afw_block', open: true });
    ck('...and reopening it BY HAND still files nothing',
       eAB.getActiveFailures().indexOf('afw_failure') === -1,
       'active [' + eAB.getActiveFailures().join(',') + '], aw.blocked ' + eAB.eng.aw.blocked);
  })();
  }

  if (grp('E')) {
  /* ---- 1e. THE ELECTRICAL PAIR (#507 wave 4) ------------------------------------------------ */
  head('THE ELECTRICAL PAIR  [LOOP kills the nonvital bus and clears; SBO kills the vital one too]');
  (function () {
    var e6 = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) e6.step(0.02);
    e6.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_offsite_power' });
    /* 30 s: the feed module's 8 s pump lag must decay (measured 0.535 of rated at 5 s) */
    for (i = 0; i < 1500; i++) e6.step(0.02);
    var ts6 = e6.getTrueState(), act6 = e6.getActiveFailures();
    var loopOk = ts6.ac_available === true && ts6.station_blackout === false &&
                 e6.eng.sys.pumpTripped === true &&
                 e6.eng.fw.pumpA === true && e6.eng.fw.feed_frac < 0.05 &&
                 e6.eng._cdAvail === false &&
                 e6.eng.pt.afas_tdafw === true &&
                 act6.indexOf('loss_of_offsite_power') !== -1;
    ck('a LOOP: RCP tripped, feed dead with its selectors ON, condenser lost, AFW started, ' +
       'vital bus still up — and the row reports active',
       loopOk, 'ac ' + ts6.ac_available + ', feed ' + e6.eng.fw.feed_frac.toFixed(3) +
       ' (pumpA ' + e6.eng.fw.pumpA + '), afas_td cause ' + e6.eng.pt.afas_tdafw_cause);
    ck('...and the heaters SHED on the LOOP (NUREG-0737 latch), with the vital bus alive',
       e6.eng.pz.heatersShed === true && e6.eng.pz.shedLatch === true, '');
    e6.applyCommand({ action: 'clear_failure', failure_id: 'loss_of_offsite_power' });
    for (i = 0; i < 100; i++) e6.step(0.02);
    var cleared = e6.getActiveFailures().indexOf('loss_of_offsite_power') === -1 &&
                  e6.eng._cdAvail === true && e6.eng.sys.pumpTripped === true &&
                  e6.eng.pz.heatersShed === true;
    ck('the clear is the GRID: condenser back, RCPs stay tripped, the shed stays latched ' +
       'until the operator touches the heater control',
       cleared, '');
    e6.applyCommand({ action: 'set_heater', auto: true });
    e6.step(0.02);
    ck('...and the heater command IS the re-load (the old set_heater convention)',
       e6.eng.pz.shedLatch === false, '');

    var e7 = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) e7.step(0.02);
    e7.applyCommand({ action: 'inject_failure', failure_id: 'station_blackout' });
    for (i = 0; i < 1500; i++) e7.step(0.02);
    var ts7 = e7.getTrueState(), act7 = e7.getActiveFailures();
    /* THROUGH THE FACADE WIRE (#510 LOW rebuild): the old form called stepAFW itself with
     * mdafw_power_ok hand-forced at dt = 0 — proving the MODULE, not the wiring. The
     * contract's own afw_flow_normalized = 0.667 IS the claim: both pumps demanded, only
     * the steam-driven one delivering, through the engine's own power wire. */
    ck('an SBO: ac_available false on the contract, heaters DEAD, and the contract reads ' +
       'afw 0.667 — the demanded MDAFW delivers nothing while the steam-driven TDAFW ' +
       'carries the plant THROUGH THE FACADE WIRE (WTSM 5.7.5)',
       ts7.ac_available === false && ts7.station_blackout === true &&
       (e7.eng._pzr.heater_kW || 0) === 0 &&
       e7.eng.aw.mdafwRunning === true &&
       Math.abs(ts7.afw_flow_normalized - 2 / 3) < 0.01 &&
       act7.indexOf('station_blackout') !== -1,
       'afw ' + ts7.afw_flow_normalized.toFixed(3) + ' (TDAFW-only fraction); active [' +
       act7.join(',') + ']');
    e7.applyCommand({ action: 'clear_failure', failure_id: 'station_blackout' });
    e7.step(0.02); var ts7b = e7.getTrueState();
    ck('clearing the SBO restores both buses on the contract (pumps stay where physics left them)',
       ts7b.ac_available === true && ts7b.station_blackout === false &&
       e7.eng.sys.pumpTripped === true, '');

    /* THE LAYERED CLEAR (#510 M-13): a blackout injected ON TOP of a standing LOOP restores
     * only what the blackout took — the diesels answer, the grid is STILL down, and the
     * engine-derived failure list agrees with the ledger the player is looking at. The old
     * unconditional offsite=true made the LOOP vanish from the engine while the Failures tab
     * kept drawing it. */
    var e7c = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) e7c.step(0.02);
    e7c.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_offsite_power' });
    for (i = 0; i < 50; i++) e7c.step(0.02);
    e7c.applyCommand({ action: 'inject_failure', failure_id: 'station_blackout' });
    for (i = 0; i < 50; i++) e7c.step(0.02);
    e7c.applyCommand({ action: 'clear_failure', failure_id: 'station_blackout' });
    e7c.step(0.02);
    var ts7c = e7c.getTrueState(), act7c = e7c.getActiveFailures();
    ck('clearing an SBO that arrived ON a standing LOOP restores the DIESELS ONLY: the grid ' +
       'stays down, ac_available true (vital buses), and the LOOP row still reports',
       ts7c.station_blackout === false && ts7c.ac_available === true &&
       e7c.eng.elec.offsite === false &&
       act7c.indexOf('loss_of_offsite_power') !== -1,
       'active [' + act7c.join(',') + '], offsite ' + e7c.eng.elec.offsite);
    e7c.applyCommand({ action: 'clear_failure', failure_id: 'loss_of_offsite_power' });
    e7c.step(0.02);
    ck('...and clearing the LOOP afterwards restores the grid (the layered recovery lands)',
       e7c.eng.elec.offsite === true &&
       e7c.getActiveFailures().indexOf('loss_of_offsite_power') === -1, '');
  })();

  /* ---- 1e-i. THE TURBINE LATCH (#551, #559) --------------------------------------------------
   * Nothing in the shipped command surface un-latched the turbine: both mappers hard-coded
   * `true`, connect_grid and set_load_mode were REFUSED, and 896 command/payload combinations
   * were fired at a tripped plant without clearing `tb.tripped`. ONE SCRAM ENDED ELECTRICAL
   * GENERATION FOR THE SESSION, while load_target_mwe read back the MWe the operator typed.
   *
   * The half that matters most here is the REFUSAL. A bare un-latch would be accepted and then
   * overwritten on the next step by whichever of the six level-holds is standing — the #509 §79
   * defect, where the plant agrees and nothing happens — so these checks assert the refusal by
   * NAME, not just that a latch sometimes works. ---- */
  head('THE TURBINE LATCH  [#551/#559 — and it must REFUSE rather than be overwritten]');
  (function () {
    var eL = new SH.PWR2Engine({ initial_state: '50_percent' });
    for (i = 0; i < 9000; i++) eL.step(0.02);
    eL.applyCommand({ action: 'trip_turbine' });
    for (i = 0; i < 6000; i++) eL.step(0.02);
    var tsL = eL.getTrueState();
    ck('a turbine trip on a CRITICAL plant is the fixture — 0 MWe with the reactor up',
       tsL.turbine_tripped === true && tsL.mwe_output < 0.01 && tsL.scrammed === false,
       'MWe ' + tsL.mwe_output.toFixed(2) + ', scrammed ' + tsL.scrammed);
    eL.applyCommand({ action: 'latch_turbine' });
    eL.applyCommand({ action: 'set_load_rate', mwe_per_min: 200 });   /* LOAD starts from 0 after a trip (2026-12-26): at 5 MWe/min it read 4.8 MWe after this minute */
    eL.applyCommand({ action: 'set_load_target', mwe: 50 });
    for (i = 0; i < 3000; i++) eL.step(0.02);
    var tsL2 = eL.getTrueState();
    ck('#551: latch_turbine brings the machine back — MWe, rpm and the governor all return',
       tsL2.turbine_tripped === false && tsL2.mwe_output > 45 && tsL2.turbine_rpm > 1700,
       'MWe ' + tsL2.mwe_output.toFixed(2) + ' at ' + tsL2.turbine_rpm.toFixed(0) + ' rpm');
    for (i = 0; i < 30000; i++) eL.step(0.02);
    ck('...and it HOLDS for 600 s — a latch that is overwritten next step is the #509 defect',
       eL.getTrueState().turbine_tripped === false && eL.getTrueState().mwe_output > 45,
       'MWe ' + eL.getTrueState().mwe_output.toFixed(2) + ' at t+600 s');

    /* THE REFUSAL, per standing condition. Each of the six level-holds must NAME itself. */
    var eR = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eR.step(0.02);
    eR.applyCommand({ action: 'scram' });
    for (i = 0; i < 3000; i++) eR.step(0.02);
    var msg = null;
    try { eR.applyCommand({ action: 'latch_turbine' }); } catch (eX) { msg = eX.message; }
    ck('#559: a latch under a STANDING reactor trip REFUSES, and names it',
       msg !== null && /reactor trip is LATCHED/.test(msg), msg ? msg.slice(0, 90) : 'ACCEPTED!');
    ck('...and the refusal carries the SOURCED recipe order — reset first, then latch',
       msg !== null && /reset the protection/.test(msg), '');
    eR.applyCommand({ action: 'reset_rps' });
    for (i = 0; i < 500; i++) eR.step(0.02);
    var msg2 = null;
    try { eR.applyCommand({ action: 'latch_turbine' }); } catch (eX2) { msg2 = eX2.message; }
    ck('...and once the protection is reset the same command is ACCEPTED',
       msg2 === null, msg2 ? msg2.slice(0, 80) : 'accepted');

    /* THE MSIV LEG — a condition the operator can actually clear, so the refusal is not
     * just a post-scram special case. */
    var eM = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eM.step(0.02);
    eM.applyCommand({ action: 'close_msiv' });
    for (i = 0; i < 3000; i++) eM.step(0.02);
    var msg3 = null;
    try { eM.applyCommand({ action: 'latch_turbine' }); } catch (eX3) { msg3 = eX3.message; }
    ck('a shut MSIV names ITSELF in the refusal — the six holds are enumerated, not lumped',
       msg3 !== null && /main steam isolation valve/.test(msg3), msg3 ? msg3.slice(0, 80) : 'ACCEPTED!');

    /* THE CASUALTY SEAT — #551's buried half. */
    var eF = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eF.step(0.02);
    eF.applyCommand({ action: 'inject_failure', failure_id: 'turbine_trip' });
    for (i = 0; i < 250; i++) eF.step(0.02);
    ck('#551: an INJECTED turbine trip appears in the failures list — it never did, so the ' +
       'instructor could inject a casualty that was invisible AND unclearable',
       eF.getActiveFailures().indexOf('turbine_trip') !== -1,
       '[' + eF.getActiveFailures().join(',') + ']');
    var msg4 = null;
    try { eF.applyCommand({ action: 'latch_turbine' }); } catch (eX4) { msg4 = eX4.message; }
    ck('...the operator cannot latch away an instructor casualty',
       msg4 !== null && /injected casualty/.test(msg4), msg4 ? msg4.slice(0, 80) : 'ACCEPTED!');
    eF.applyCommand({ action: 'clear_failure', failure_id: 'turbine_trip' });
    ck('...and clear_failure clears it, without THROWING (a clear is not an operator latch)',
       eF.getActiveFailures().indexOf('turbine_trip') === -1, '');
  })();

  /* ---- 1e-ia2. THE RCP TRIP SEAT (#671) ---------------------------------------------------------
   * SAME SHAPE AS #551's turbine row above: `pump_trip` sets `sys.pumpTripped`, a flag also
   * reached by a LOOP, a blackout, or the operator's own stop_pump/set_rcp OFF — so the
   * detector cannot read the trip state and must read whether THIS injection made it. */
  head('THE RCP TRIP SEAT  [#671 — invisible + unclearable until it reads a seat, not sys.pumpTripped]');
  (function () {
    var i;
    var eG = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eG.step(0.02);
    eG.applyCommand({ action: 'inject_failure', failure_id: 'rcp_trip' });
    for (i = 0; i < 100; i++) eG.step(0.02);
    ck('#671: an INJECTED rcp_trip appears in the failures list, breaker open',
       eG.getActiveFailures().indexOf('rcp_trip') !== -1 && eG.eng.sys.pumpTripped === true,
       '[' + eG.getActiveFailures().join(',') + '], pumpTripped ' + eG.eng.sys.pumpTripped);
    eG.applyCommand({ action: 'clear_failure', failure_id: 'rcp_trip' });
    ck('...and clear_failure clears the SEAT without throwing, and without restarting the ' +
       'pump on its own — the operator\'s own rcp_start/set_rcp stays the real restart path',
       eG.getActiveFailures().indexOf('rcp_trip') === -1 && eG.eng.sys.pumpTripped === true,
       '[' + eG.getActiveFailures().join(',') + '], pumpTripped ' + eG.eng.sys.pumpTripped);
  })();

  /* ---- 1e-ia3. LARGE_LOCA REPORTS AS ITSELF (#671) -----------------------------------------------
   * `large_loca` and a plain `primary_leak` both open a cold_leg-node break with the same area
   * formula, so the detector could not tell them apart by node alone and reported EVERY
   * cold_leg break as `primary_leak` — an id with no catalog def and no menu row. */
  head('LARGE_LOCA REPORTS AS ITSELF  [#671 — was reporting as primary_leak, no catalog id]');
  (function () {
    var i;
    var eH = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eH.step(0.02);
    eH.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1.0 });
    for (i = 0; i < 100; i++) eH.step(0.02);
    var actH = eH.getActiveFailures();
    ck('#671: an INJECTED large_loca reports as ITSELF, not primary_leak',
       actH.indexOf('large_loca') !== -1 && actH.indexOf('primary_leak') === -1 &&
       eH.eng.brk && eH.eng.brk.open === true,
       '[' + actH.join(',') + ']');
    eH.applyCommand({ action: 'clear_failure', failure_id: 'large_loca' });
    ck('...and clear_failure still clears it (both ids were always handled there)',
       eH.getActiveFailures().indexOf('large_loca') === -1 && eH.eng.brk.open === false, '');
  })();

  /* ---- 1e-ia4. ONE BREAK AT A TIME, AND THE LIST AGREES (#895) ------------------------------------
   * Three casualties share the engine's one break slot. A second used to replace the first and any
   * clear closed whichever was open, while the control layer's own list kept both rows. Driven
   * through the control layer, because that list is half the claim. */
  head('ONE BREAK AT A TIME  [#895 — a seal leak used to cure an open LOCA]');
  (function () {
    var i, eB = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eB.step(0.02);
    var lay = new globalThis.RD.ControlLayer(eB, eB.getProtectionConfig());
    function send(c) { try { return lay.handleCommand(c); } catch (err) { return { threw: err.message }; } }
    function listed() { return lay.activeFailures.map(function (f) { return f.id; }).join(','); }
    function state() { return listed() + ' / ' + eB.getActiveFailures().join(',') + ' / ' +
      (eB.eng.brk.open ? eB.eng.brk.area_m2 : 0); }
    send({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
    var s0 = state();
    var r = ['rcp_seal_leak', 'sgtr'].map(function (id) {
      return send({ action: 'inject_failure', failure_id: id, severity: 0.4 }); });
    r.push(send({ action: 'primary_leak', severity: 0.4 }));
    var s1 = state();
    ck('#895: a second break is REFUSED by name and changes nothing — plant, engine list and layer list',
       s0 === 'large_loca / large_loca / 0.002' && s1 === s0 &&
       r.every(function (x) { return x && /BLOCKED.*Small-break LOCA/.test(x.threw || ''); }), s0 + '  ->  ' + s1);
    /* a save from before the #671 tag: the open LOCA reads `primary_leak`, and its own slider still moves it */
    delete eB.eng.brk.injected_id;
    var rOld = send({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
    ck('...and an untagged LOCA from an old save still answers to its own severity slider',
       !(rOld && rOld.threw) && state() === s0, (rOld && rOld.threw) || state());
    send({ action: 'clear_failure', failure_id: 'sgtr' });
    var s2 = state();
    send({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.5 });
    var s3 = state();
    send({ action: 'clear_failure', failure_id: 'large_loca' });
    var s4 = state();
    ck('...clearing a break that is not the open one closes nothing; the slider still moves the open ' +
       'one; its own clear shuts it', s2 === s0 && s3 === 'large_loca / large_loca / 0.001' && s4 === ' /  / 0',
       [s2, s3, s4].join('  ->  '));
    send({ action: 'inject_failure', failure_id: 'sgtr', severity: 0.4 });
    ck('...and a different break opens once the first is cleared', /^sgtr \/ sgtr \//.test(state()), state());
  })();

  /* ---- 1e-ib. THE ROD DRIVE UNDER A LATCHED TRIP (#545) --------------------------------------
   * THE SAME LATCH-INTEGRITY CLASS AS THE BLOCK ABOVE, one system over, and it lives HERE
   * because the operator's rod verbs are the SHELL's — `rod_start`, `rod_nudge`, `rod_stop`
   * and `rod_stop_all` all funnel into the engine's two bank doors and the board sends only
   * these four. run_pwr2_engine proves the doors and the hold; nothing there can tell you the
   * board's own verbs reach them, which is the layer mistake #562 shipped through.
   *
   * [sourced] Ginna TS Bases B 3.3.1 (ML20339A221): "Opening of the RTBs interrupts power to
   * the CRDMs". Measured pre-fix through THIS facade: scram, then `rod_start {direction: 1}`
   * on both groups returned {"ok":true} and the plant went 0/0 -> 200/200 and 2.71 -> 61.18 %
   * true power with SCRAMMED lit on the true state, the instrument and the kernel at once. */
  head('THE ROD DRIVE  [#545 — a latched trip is the breakers open; the board\'s own verbs]');
  (function () {
    var eD = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eD.step(0.02);
    eD.applyCommand({ action: 'scram' });
    for (i = 0; i < 500; i++) eD.step(0.02);
    var s0 = eD.eng.rodSteps, sd0 = eD.eng.sdSteps;
    /* THE BOARD'S OWN PAYLOADS (pwr_board_wiring's startHoldRod): rod_start on press,
     * rod_stop on release, per group_id. A synthetic payload would test a command no
     * player can send. */
    var mW = null, mS = null;
    try { eD.applyCommand({ action: 'rod_start', group_id: 'control_rods', direction: 1, speed: 'fast' }); }
    catch (x1) { mW = x1.message; }
    try { eD.applyCommand({ action: 'rod_start', group_id: 'shutdown_rods', direction: 1, speed: 'fast' }); }
    catch (x2) { mS = x2.message; }
    ck('#545: WITHDRAW on the control bank REFUSES under a latched trip, and names the breakers',
       mW !== null && /ROD DRIVE BLOCKED/.test(mW) && /trip breakers are open/.test(mW),
       mW ? mW.slice(0, 90) : 'ACCEPTED! (the shipped defect)');
    ck('#545: ...and so does the SHUTDOWN bank — group_id is routed, not dropped (#506.3)',
       mS !== null && /ROD DRIVE BLOCKED/.test(mS), mS ? mS.slice(0, 60) : 'ACCEPTED!');
    ck('...and the refusal names the way out, so the operator is not left guessing',
       mW !== null && /Reset the RPS/.test(mW), '');
    /* rod_stop is sent on EVERY button release and its mapper sets target := position. If the
     * guard refused the PRESS rather than the MOTION, letting go would be an error. */
    var mStop = null;
    try {
      eD.applyCommand({ action: 'rod_stop', group_id: 'control_rods' });
      eD.applyCommand({ action: 'rod_stop', group_id: 'shutdown_rods' });
      eD.applyCommand({ action: 'rod_stop_all' });
    } catch (x3) { mStop = x3.message; }
    ck('...while rod_stop and rod_stop_all still take — a refused RELEASE would be a new defect',
       mStop === null, mStop ? ('THREW: ' + mStop.slice(0, 60)) : 'all three accepted');
    for (i = 0; i < 45000; i++) eD.step(0.02);      /* 900 s */
    var tsD = eD.getTrueState(), insD = eD.getInstruments();
    ck('...and 900 s later NEITHER bank has moved and the core is still down (pre-fix: ' +
       '200/200 at 61.18 % with SCRAMMED lit everywhere)',
       eD.eng.rodSteps === s0 && eD.eng.sdSteps === sd0 && tsD.power_pct < 0.5 &&
       tsD.scrammed === true && insD.rps_scrammed === true,
       'rods ' + eD.eng.rodSteps.toFixed(1) + '/' + eD.eng.sdSteps.toFixed(1) + ', power ' +
       tsD.power_pct.toFixed(2) + ' %');
    /* THE WAY OUT WORKS, and leaves no standing demand behind it (Manuals/03 §3.5.1). */
    var mR = null;
    try { eD.applyCommand({ action: 'reset_rps' }); } catch (x4) { mR = x4.message; }
    ck('...the reset is ACCEPTED with the rods in, and snaps both demands to position',
       mR === null && eD.eng.pt.reactor_trip === false &&
       eD.eng.rodTarget === eD.eng.rodSteps && eD.eng.sdTarget === eD.eng.sdSteps,
       mR ? ('THREW: ' + mR.slice(0, 60)) : 'targets ' + eD.eng.rodTarget.toFixed(1) + '/' +
       eD.eng.sdTarget.toFixed(1));
    for (i = 0; i < 1500; i++) eD.step(0.02);
    ck('...and NOTHING moves on its own after it — the reset re-closes breakers, it does not ' +
       'withdraw rods',
       eD.eng.rodSteps === s0 && eD.eng.sdSteps === sd0,
       eD.eng.rodSteps.toFixed(1) + '/' + eD.eng.sdSteps.toFixed(1) + ' after 30 s idle');
    eD.applyCommand({ action: 'rod_start', group_id: 'control_rods', direction: 1, speed: 'fast' });
    for (i = 0; i < 1500; i++) eD.step(0.02);
    /* THE EXPECTED TRAVEL IS READ OFF `ROD_SPEEDS`, NOT TYPED (#668). This check shipped as
     * "~31.6 steps" with the band 28-35 around it, and reddened the moment the drive moved to
     * the sourced 72 steps/min — a stale fixture, not a defect: the claim is that the board's
     * WITHDRAW reaches the drive after a breaker reclose, which is speed-independent. */
    var fastD = globalThis.RD.pwr2.engine.ROD_SPEEDS.fast, expD = fastD * 30;
    ck('...and the board\'s WITHDRAW works again once the breakers are shut — 30 s at fast is ' +
       'the drive\'s own travel (' + expD.toFixed(1) + ' steps at ' + (fastD * 60).toFixed(0) +
       ' steps/min)',
       Math.abs(eD.eng.rodSteps - expD) < 0.1 * expD,
       eD.eng.rodSteps.toFixed(1) + ' steps (' + fastD.toFixed(3) + '/s x 30 s)');

    /* THE ATWS PAIR — the shutdown bank stuck OUT is the one state where `rods_fully_in`
     * being control-bank-only was observable, and where the facade reset had no guard at
     * all. Measured pre-fix: rods 0/200 published `rods_fully_in: true`, and reset_rps at
     * 200/200 returned {"ok":true} and cleared the latch. */
    var eA2 = new SH.PWR2Engine({});
    for (i = 0; i < 3000; i++) eA2.step(0.02);
    var rodA2 = eA2.eng.rodSteps;                 /* where the bank sits, not the stop (#704) */
    eA2.applyCommand({ action: 'inject_failure', failure_id: 'failure_to_scram' });
    eA2.applyCommand({ action: 'scram' });
    for (i = 0; i < 500; i++) eA2.step(0.02);
    var mIn = null;
    try { eA2.applyCommand({ action: 'rod_start', group_id: 'control_rods', direction: -1, speed: 'fast' }); }
    catch (x5) { mIn = x5.message; }
    for (i = 0; i < 1500; i++) eA2.step(0.02);
    var expA2 = globalThis.RD.pwr2.engine.ROD_SPEEDS.fast * 30, dA2 = rodA2 - eA2.eng.rodSteps;
    ck('ATWS: INSERT is accepted and drives the bank in — the breakers failed SHUT, the drive has ' +
       'power (#903; Ginna UFSAR ch15 §15.8.3.2 B, "Manual rod insertion")',
       mIn === null && Math.abs(dA2 - expA2) < 0.1 * expA2,
       mIn ? ('THREW: ' + mIn.slice(0, 60)) : (rodA2.toFixed(1) + ' -> ' + eA2.eng.rodSteps.toFixed(1) +
       ' steps in 30 s (expected ' + expA2.toFixed(1) + ')'));
    eA2.applyCommand({ action: 'rod_stop', group_id: 'control_rods' });
    var mRA = null;
    try { eA2.applyCommand({ action: 'reset_rps' }); } catch (x6) { mRA = x6.message; }
    ck('#545: the FACADE reset is refused with the rods out — it had NO guard, only the kernel ' +
       'permissive did',
       mRA !== null && /RPS RESET BLOCKED/.test(mRA) && eA2.eng.pt.reactor_trip === true,
       mRA ? mRA.slice(0, 95) : 'ACCEPTED! (the shipped defect)');
    /* rods_fully_in is the kernel's RODS_NOT_INSERTED permissive input. Drive the control
     * bank to 0 with the shutdown bank still out — the exact state the missing `every`
     * published as `true`. */
    eA2.eng.rodSteps = 0; eA2.eng.rodTarget = 0;
    eA2.step(0.02);
    ck('#545: rods_fully_in is BOTH banks — a control bank at 0 with the shutdown bank OUT is ' +
       'not "rods in" (the retired engine\'s `.every()`, lost in the second copy)',
       eA2.getInstruments().rods_fully_in === false && eA2.eng.sdSteps === bank(),
       'control 0, shutdown ' + eA2.eng.sdSteps.toFixed(0) + ' -> rods_fully_in ' +
       eA2.getInstruments().rods_fully_in);
    eA2.applyCommand({ action: 'clear_failure', failure_id: 'failure_to_scram' });
  })();

  /* ---- 1e-ic. THE RESET'S OTHER PERMISSIVE (#571) --------------------------------------------
   * `control_kernel.rpsResetBlock` refuses a reset against a live trip signal by iterating
   * `this.config.trips` — and `getProtectionConfig` hands PWR2 an EMPTY trips list, correctly,
   * because this plant's protection lives in the engine (#546/#547, §98). So the loop ran ZERO
   * times, TRIP_SIGNAL_PRESENT could never be returned, and `Manuals/03` §3.5.1 documented it
   * as one of TWO live permissives with its own board caption ("TRIP SIGNAL STANDING") that
   * nothing could light. MEASURED before the fix: a large LOCA holding lo_pzr_press at
   * 1074 psia against 1775 psia, asserted and tripping — rpsResetBlock() null, resetRps() null,
   * the latch cleared, and ONE 0.1 s protection step later it re-latched on the same signal.
   *
   * BOTH PATHS ARE CHECKED because they are different consumers of one derivation: the kernel
   * reads the published instrument (which is what paints the caption BEFORE the press), the
   * facade reads standingTrip() directly (which is what a dev-channel session and any harness
   * reach). They cannot drift — there is one derivation — but each can be wired wrong. */
  head('THE RESET PERMISSIVE  [#571 — a breaker will not hold in against a live trip signal]');
  (function () {
    function kern(e) { return new globalThis.RD.ControlLayer(e, e.getProtectionConfig(), { register: 'learning' }); }
    function ridek(e, k, secs) {
      var acc = 0;
      for (var j = 0, n = Math.round(secs / 0.02); j < n; j++) {
        e.step(0.02); acc += 0.02;
        if (acc >= 0.1 - 1e-9) { k.evaluate(e.getInstruments(), acc); acc = 0; }
      }
    }
    function facReset(e) {
      try { e.applyCommand({ action: 'reset_rps' }); return null; } catch (x) { return x.message; }
    }

    /* A. THE ORDINARY RECOVERY IS UNTOUCHED — the check that would have caught the first draft.
     * Written against the SHARED instrument status list, `no_trip_signal_standing` never reached
     * the reading, `crossed(undefined, 'is_true')` is FALSE, and EVERY reset was refused
     * including this one. A silent-undefined that reads exactly like a working interlock. */
    var eP = new SH.PWR2Engine({}), kP = kern(eP);
    ridek(eP, kP, 60);
    eP.applyCommand({ action: 'scram' });
    ridek(eP, kP, 30);
    ck('a CLEAN scram still resets — no rps row is asserted at Hot Standby, so the new ' +
       'permissive is satisfied and the ordinary post-trip recovery is untouched',
       eP.getInstruments().no_trip_signal_standing === true &&
       kP.rpsResetBlock(eP.getInstruments()) === null && kP.resetRps() === null &&
       eP.eng.pt.reactor_trip === false,
       'no_trip_signal_standing ' + eP.getInstruments().no_trip_signal_standing +
       ', latch ' + eP.eng.pt.reactor_trip);

    /* A2. THE ΔT ROD-STOP TILE IS THE ENGINE'S OWN BISTABLE (#966). The tile used to recompute the
     * margin on this facade's instrument stream; it now ARRIVES on `otdt_rod_stop`, published from
     * the engine's held approach row through the same status list. Ride a slow dilution (the
     * run_pwr2_engine runback fixture: -1 ppm per 2.5 s) into the band: the reading is a real
     * boolean before it (not undefined), and the tile is lit on the first kernel evaluation after
     * the engine's stop stands. INJECTION: drop the two names from the status list -> red. */
    var eD = new SH.PWR2Engine({}), kD = kern(eD);
    ridek(eD, kD, 60);
    var dBefore = eD.getInstruments().otdt_rod_stop, dOn = false, dTile = null;
    for (var dd = 0; dd < 160 && !dOn; dd++) {
      eD.eng.cv.boron_ppm -= 1;
      for (var dj = 0; dj < 125 && !dOn; dj++) {
        eD.step(0.02);
        dOn = eD.eng.pt.dt_stop && eD.eng.pt.dt_stop.ot_delta_t === true;
      }
    }
    if (dOn) { ridek(eD, kD, 0.1); dTile = kD.alarmStates.otdt_approach || 'clear'; }
    ck('#966: the OTΔT ROD STOP tile arrives on the engine\'s own held rod stop — the reading is a ' +
       'boolean before the band, true and the tile lit once the stop stands',
       dBefore === false && dOn && eD.getInstruments().otdt_rod_stop === true && dTile !== 'clear' &&
       eD.eng.pt.reactor_trip === false,
       'before ' + dBefore + ', stop after ' + dd + ' ppm, reading ' + eD.getInstruments().otdt_rod_stop +
       ', tile ' + dTile + ', trip ' + eD.eng.pt.reactor_trip);

    /* B. A STANDING SIGNAL BLOCKS BOTH PATHS. */
    var eQ = new SH.PWR2Engine({}), kQ = kern(eQ);
    ridek(eQ, kQ, 60);
    eQ.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.35 });
    for (i = 0; i < 20 && !eQ.eng.pt.reactor_trip; i++) ridek(eQ, kQ, 10);
    ridek(eQ, kQ, 60);
    var live = (eQ.eng.rpsReport.functions || []).filter(function (f) { return f.kind === 'rps' && f.asserted; });
    ck('the fixture is honest: a trip signal IS standing with the rods seated (lo_pzr_press ' +
       'well under its setpoint), which is the state the manual describes',
       live.length > 0 && eQ.eng.rodSteps === 0 && eQ.eng.sdSteps === 0,
       live.map(function (f) { return f.id + ' ' + (f.value * 145.038).toFixed(0) + ' vs ' +
         (f.setpoint * 145.038).toFixed(0) + ' psia'; }).join(', ') || 'NO SIGNAL — bad fixture');
    var blkQ = kQ.rpsResetBlock(eQ.getInstruments());
    ck('#571: the KERNEL now refuses with TRIP_SIGNAL_PRESENT — the reason the board\'s ' +
       '"TRIP SIGNAL STANDING" caption has been wired for and never received',
       !!blkQ && blkQ.reason === 'TRIP_SIGNAL_PRESENT' && !!blkQ.message,
       blkQ ? blkQ.reason : 'ACCEPTED! (the shipped defect)');
    var rQ = kQ.resetRps();
    ck('...and resetRps() hands back the blocked shape the scanner bar renders, leaving the ' +
       'latch STANDING (pre-fix it cleared and re-latched one 0.1 s step later)',
       !!rQ && rQ.type === 'blocked' && rQ.code === 'INTERLOCK' &&
       rQ.reason === 'TRIP_SIGNAL_PRESENT' && eQ.eng.pt.reactor_trip === true,
       rQ ? (rQ.type + '/' + rQ.reason) : 'null — ACCEPTED');
    var mQ = facReset(eQ);
    ck('...and the FACADE refuses too, naming the channel, its value and its setpoint — the ' +
       'detail a static permissive row cannot carry',
       mQ !== null && /RPS RESET BLOCKED/.test(mQ) && /trip signal is still asserted/.test(mQ) &&
       /Low pressurizer pressure/.test(mQ),
       mQ ? mQ.slice(0, 95) : 'ACCEPTED!');

    /* C. ORDER IS THE MESSAGE: with the rods ALSO out, the trip signal is named first — the
     * kernel's own reasoning, "a breaker will not hold in against a live trip signal ... the
     * most fundamental refusal, so it is checked first". */
    var eR = new SH.PWR2Engine({}), kR = kern(eR);
    ridek(eR, kR, 60);
    eR.applyCommand({ action: 'inject_failure', failure_id: 'failure_to_scram' });
    eR.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.35 });
    for (i = 0; i < 20 && !eR.eng.pt.reactor_trip; i++) ridek(eR, kR, 10);
    ridek(eR, kR, 40);
    var blkR = kR.rpsResetBlock(eR.getInstruments());
    ck('with BOTH permissives failing the trip signal is named FIRST, not rod bottom',
       eR.getInstruments().rods_fully_in === false &&
       eR.getInstruments().no_trip_signal_standing === false &&
       !!blkR && blkR.reason === 'TRIP_SIGNAL_PRESENT',
       'rods_fully_in false, reason ' + (blkR ? blkR.reason : 'null'));

    /* D. IT IS A PERMISSIVE, NOT A WALL — and the release is the operator's own sourced P-11
     * cooldown action, which is also the proof that the GATE is honoured. The derivation reads
     * `asserted`, and `asserted` is already false under a block, so the shell and the kernel's
     * own version agree by construction rather than by a second copy of the gate tests. */
    /* #800: a LATCHED SAFETY INJECTION is now a standing trip signal too (SI trips the reactor,
     * WTSM 12.3.2.2 item 1), so the low-pressure block alone no longer releases it — before
     * #800 that reset was accepted and, once the SI-to-trip wire existed, re-latched a step
     * later. The exit is the sourced order: block the trip, reset SI at its own panel (P-4 and
     * the 45-60 s relay are both met here), then reset the RPS. */
    eQ.applyCommand({ action: 'set_trip_block', trip_id: 'lo_press', blocked: true });
    ridek(eQ, kQ, 2);
    var mSI = facReset(eQ);
    ck('#800: with the low-pressure trip blocked but SI still LATCHED the reset is REFUSED, ' +
       'naming safety injection — not accepted and re-latched',
       eQ.eng.pt.si === true && eQ.getInstruments().no_trip_signal_standing === false &&
       mSI !== null && /safety injection is latched/.test(mSI) && eQ.eng.pt.reactor_trip === true,
       mSI ? mSI.slice(0, 95) : 'ACCEPTED!');
    ck('blocking the low-pressure trip (P-11, the sourced cooldown action) and resetting SI ' +
       'RELEASES the permissive — the derivation honours the gate, so no second copy of the block test',
       (function () {
         /* a build where the refusal above was ACCEPTED has already cleared P-4, so the SI
          * reset throws there — report that as this check's FAIL, not a crashed runner */
         try { eQ.applyCommand({ action: 'set_hpi', active: false }); } catch (x) { return false; }
         ridek(eQ, kQ, 2);
         return eQ.eng.pt.si === false && eQ.getInstruments().no_trip_signal_standing === true &&
                kQ.rpsResetBlock(eQ.getInstruments()) === null && facReset(eQ) === null;
       })(), 'blocked -> released, reset accepted');
    ridek(eQ, kQ, 5);
    /* REWRITTEN 2026-10-14 (the SI re-arm fix). This check read "...and it STAYS reset", and
     * held only because the SI reset's re-arm block survived the RPS reset while the SI signal
     * still stood (the large break keeps pressure under the SI setpoint here). The source says
     * the opposite: "all automatic SI actuation signals are disabled until ... (permissive P-4)
     * is cleared by closing the reactor trip breakers. Before closing the reactor trip breakers,
     * the operator should ensure that all SI actuation signals have cleared. Otherwise ... the
     * actuation sequence restarts" (WTSM 12.3.2.3, ML11223A310). Red on the old law (si false,
     * trip false); the #800 refusal-while-latched claim is the check two above, unchanged. */
    ck('...and closing the breakers on a STANDING SI signal restarts SI, which re-trips the ' +
       'reactor (WTSM 12.3.2.3: "Otherwise ... the actuation sequence restarts")',
       eQ.eng.pt.si_live === true && eQ.eng.pt.si === true && eQ.eng.pt.reactor_trip === true &&
       eQ.eng.pt.trip_cause === 'safety_injection',
       'si_live ' + eQ.eng.pt.si_live + ', si ' + eQ.eng.pt.si + ' (' + eQ.eng.pt.si_cause +
       '), trip ' + eQ.eng.pt.reactor_trip + ' (' + eQ.eng.pt.trip_cause + ') 5 s on');
  })();

  /* ---- 1e-ii. THE AUX FEED COMMAND SURFACE (#541, #562) -------------------------------------
   * THE REACHABILITY CLAIMS, and they live here because the SHELL's registry is what makes a
   * capability reachable. run_pwr2_engine has always proved the two facade doors and passed
   * green while `afw_tdafw` was in NO shell registry — `applyCommand` threw "unknown action",
   * the board's one panel sent `set_afw`, that returned {ok:true}, cleared both actuation
   * latches and secured only the motor-driven pump. Measured on a loss of offsite power: the
   * generator held 52,643 lbm (186.8 % of nominal) one hour AFTER the operator pressed STOP,
   * run lamp lit. A check at the wrong layer (CLAUDE.md trap 4). ---- */
  head('THE AUX FEED COMMAND SURFACE  [#541 per-pump reach, #562 the throttle]');
  (function () {
    var eA = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eA.step(0.02);
    eA.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_offsite_power' });
    for (i = 0; i < 6000; i++) eA.step(0.02);
    ck('the actuation starts BOTH pumps [sourced ch10] — the fixture the stop must clear',
       eA.eng.aw.mdafwRunning === true && eA.eng.aw.tdafwRunning === true, '');
    eA.applyCommand({ action: 'set_afw', active: false });
    ck('#541: ONE board STOP secures BOTH pumps — the turbine-driven pump is reachable at all',
       eA.eng.aw.mdafwRunning === false && eA.eng.aw.tdafwRunning === false,
       'md ' + eA.eng.aw.mdafwRunning + ', td ' + eA.eng.aw.tdafwRunning);
    eA.applyCommand({ action: 'set_afw', active: true, pump: 'tdafw' });
    ck('...and the per-pump discriminator reaches ONLY the pump it names [TS Bases B 3.3.2(a), ' +
       '"one switch for each pump"]',
       eA.eng.aw.mdafwRunning === false && eA.eng.aw.tdafwRunning === true, '');
    var badPump = null;
    try { eA.applyCommand({ action: 'set_afw', active: false, pump: 'lpsi' }); }
    catch (ep) { badPump = ep.message; }
    ck('...and an unknown pump name REFUSES out loud rather than silently securing both',
       badPump !== null && /lpsi/.test(badPump), badPump ? badPump.slice(0, 70) : 'accepted!');

    /* #562: the payload key. `pct` is what control_kernel declares, CONTEXT.md names and
     * ui/app.js sends — and the shell read only `c.normalized`, so `{pct: 0}` fell to its
     * `: 1` default, evaluated `1 > 0` = true and RE-ASSERTED the pump. The payload-key
     * mismatch class from #506 / #507 wave 6, on the plant the site runs. */
    eA.applyCommand({ action: 'set_afw', active: true });
    eA.applyCommand({ action: 'set_afw_flow', pct: 0 });
    eA.step(0.02);
    ck('#562: set_afw_flow {pct:0} SHUTS the valve — the declared payload key, which the shell ' +
       'used to ignore in favour of `normalized` (so {pct:0} re-STARTED the pump)',
       eA.getControlState().afw_throttle_pct === 0 &&
       eA.getTrueState().afw_flow_normalized === 0,
       'throttle ' + eA.getControlState().afw_throttle_pct + ' %, delivered ' +
       eA.getTrueState().afw_flow_normalized);
    ck('...and the pumps are still RUNNING behind it — throttling is delivery, not securing ' +
       '(#200); a shut valve that secured them would heal on the next START',
       eA.eng.aw.mdafwRunning === true && eA.eng.aw.tdafwRunning === true &&
       eA.getTrueState().afw_pump_running === true, '');
    eA.applyCommand({ action: 'set_afw_flow', pct: 60 }); eA.step(0.02);
    ck('the readback is the VALVE, in the same currency as the command — it used to be ' +
       '`running ? 100 : 0`, a second name for the run lamp',
       Math.abs(eA.getControlState().afw_throttle_pct - 60) < 1e-9 &&
       Math.abs(eA.getTrueState().afw_flow_normalized - 0.6) < 1e-9, '');
    eA.applyCommand({ action: 'set_afw_flow', normalized: 0.25 }); eA.step(0.02);
    ck('...and the legacy `normalized` key still lands, so nothing that spoke it breaks',
       Math.abs(eA.getControlState().afw_throttle_pct - 25) < 1e-9, '');

    /* THE CHANNEL IS PART OF THE SURFACE: the kernel only runs channels the plant's config
     * lists, and PWR2's getProtectionConfig admits them one at a time by name. */
    var pcA = eA.getProtectionConfig();
    ck('#562: the afw_level channel is in PWR2\'s config, and its command is one PWR2 HAS',
       pcA.channels.filter(function (c) { return c.id === 'afw_level'; }).length === 1 &&
       pcA.channels.filter(function (c) { return c.id === 'afw_level'; })[0]
         .cmd(50).action === 'set_afw_flow',
       'a channel whose cmd the shell REFUSES would throw inside the service tick — the ' +
       'reason every other pwr channel is excluded');
  })();

  /* ---- THE BREAK-SIZE LABEL TELLS THE TRUTH (#580 stage 1) ---------------------------------
   *
   * The slider's unit read "% of a full pipe shear" while severity 1.0 opened 20 cm2 — 0.75 %
   * of this plant's own double-ended cold leg. Nothing in the tree asserted it: grep of test/
   * for "pipe shear" and "Break Size" returned zero, so the label and the plant were free to
   * mean different things for as long as nobody read both.
   *
   * ASSERT THE EFFECT, NOT THE STRING. The unit's number is parsed out and compared against
   * the area the shell ACTUALLY OPENS at severity 1.0, taken off the live break object. A
   * check that merely grepped for the new wording would pass on a rescaled plant with a stale
   * label — the exact defect, one wording later. And the shear reference is computed from
   * pwr2_geometry rather than retyped, so the manual's "0.75 % of a shear" cannot drift either. */
  (function () {
    var meta = globalThis.RD.PWR_CONFIG.protection.failures.large_loca.severity_meta;
    var m = /(\d+(?:\.\d+)?)\s*cm/.exec(meta.unit);
    var eB = new SH.PWR2Engine({});
    for (var i = 0; i < 50; i++) eB.step(0.02);
    eB.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1.0 });
    eB.step(0.02);
    var area = eB.eng && eB.eng.brk ? eB.eng.brk.area_m2 : null;
    ck('#580: the Break Size unit states the area severity 1.0 actually opens',
       !!m && area !== null && Math.abs(parseFloat(m[1]) - area * 1e4) < 0.05,
       'unit "' + meta.unit + '" vs ' + (area === null ? 'no break' : (area * 1e4).toFixed(2) + ' cm2 opened'));
    /* the claim the OLD unit made, measured against the geometry it was making it about */
    var G = globalThis.RD.pwr2.geometry;
    var nCL = G.NODES.filter(function (n) { return n.id === 'cold_leg'; })[0];
    var degM2 = 2 * (nCL.V / G.LOOP.cold_leg.L);
    ck('...and it no longer claims a pipe shear, which is 130x larger than what it opens',
       !/shear/i.test(meta.unit) && area !== null && degM2 / area > 100,
       'double-ended cold leg ' + (degM2 * 1e4).toFixed(0) + ' cm2 = ' +
       (degM2 / area).toFixed(0) + 'x the slider top (' + (100 * area / degM2).toFixed(2) + ' % of a shear)');
  })();
  }

  if (grp('F')) {
  /* ---- 1f. THE SGTR ROW (#507 wave 5) -------------------------------------------------------- */
  head('THE SGTR ROW  [a break at the tube node, routed into the SG, reported by name]');
  (function () {
    var e8 = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) e8.step(0.02);
    e8.applyCommand({ action: 'inject_failure', failure_id: 'sgtr' });
    for (i = 0; i < 250; i++) e8.step(0.02);
    var actT = e8.getActiveFailures();
    ck('the sgtr row opens the tube-node break at the default 40 % severity and reports ' +
       'as ITSELF (not primary_leak), with the SG receiving the stream',
       e8.eng.brk && e8.eng.brk.node === 'sg_primary' &&
       Math.abs(e8.eng.brk.area_m2 - 0.4 * 4.33e-4) < 1e-9 &&
       e8.eng._sgtrKgs > 10 && actT.indexOf('sgtr') !== -1 &&
       actT.indexOf('primary_leak') === -1,
       'leak ' + e8.eng._sgtrKgs.toFixed(1) + ' kg/s; active [' + actT.join(',') + ']');
    e8.applyCommand({ action: 'clear_failure', failure_id: 'sgtr' });
    e8.step(0.02); e8.step(0.02);
    ck('...and the clear shuts the tube', e8.eng.brk.open === false && e8.eng._sgtrKgs === 0, '');
  })();
  }

  if (grp('G')) {
  /* ---- 1g. THE WAVE-6 ROWS (#507) — each lever with its measured, observable effect ---------- */
  head('THE WAVE-6 ROWS  [failure levers: block, ATWS, dead bank, stuck spray, runaway, drift]');
  (function () {
    /* afw_failure — the TMI-2 tagged-shut valves */
    var eA = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) eA.step(0.02);
    eA.applyCommand({ action: 'set_afw', running: true });
    for (i = 0; i < 100; i++) eA.step(0.02);
    eA.applyCommand({ action: 'inject_failure', failure_id: 'afw_failure' });
    for (i = 0; i < 100; i++) eA.step(0.02);
    var tsA = eA.getTrueState();
    ck('afw_failure: the pumps stay RUNNING, delivery dies, afw_blocked reads true — the ' +
       'TMI-2 shape on the contract',
       tsA.afw_pump_running === true && tsA.afw_active === false && tsA.afw_blocked === true &&
       eA.getActiveFailures().indexOf('afw_failure') !== -1, '');
    eA.applyCommand({ action: 'clear_failure', failure_id: 'afw_failure' });
    for (i = 0; i < 100; i++) eA.step(0.02);
    ck('...and clearing the tags restores delivery at the standing demand',
       eA.getTrueState().afw_active === true, '');

    /* failure_to_scram — the latch stands, the rods do not move, the plant self-limits.
     * ⚠ A 10 s WINDOW pins the MECHANISM only (#510 M-7 class): the divergence this
     * casualty can reach starts at ~110 s (the dry-SG wedge, #510 H-1) and lives in
     * run_pwr2_endurance's 300 s ride — do not read this check as "the ATWS is survivable". */
    var eS = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eS.step(0.02);
    var rodS0 = eS.eng.rodSteps;                  /* where the bank sits, not the stop (#704) */
    eS.applyCommand({ action: 'inject_failure', failure_id: 'failure_to_scram' });
    eS.applyCommand({ action: 'scram' });
    for (i = 0; i < 500; i++) eS.step(0.02);
    var tsS = eS.getTrueState();
    ck('failure_to_scram MECHANISM (10 s window — the long ride is run_pwr2_endurance\'s): ' +
       'the trip LATCHES (turbine trips with it) while the rods STAY FULLY OUT and the core ' +
       'keeps running — measured 76 % at 10 s, feedback-limited, unscripted',
       eS.eng.pt.reactor_trip === true && eS.eng.rodSteps === rodS0 &&
       eS.eng.tb.tripped === true && tsS.power_pct > 50 &&
       eS.getActiveFailures().indexOf('failure_to_scram') !== -1,
       'power ' + tsS.power_pct.toFixed(1) + ' % with the trip annunciated — the ATWS');

    /* #829 (OWNER RULING 2026-12-26: "829: yes") — P-4 IS THE BREAKERS, NOT THE TRIP LATCH. A leak and a
     * failure to scram: past the 60 s relay the latch stands but the breakers are shut, so ECCS STOP is
     * refused and says what to do. Both ways out are ridden: ROD MG puts the rods in; clearing the
     * failure drops them. */
    [['trip_rod_mg', { action: 'trip_rod_mg' }], ['clear_failure', { action: 'clear_failure', failure_id: 'failure_to_scram' }]].forEach(function (way) {
      var eJ = new SH.PWR2Engine({}), msg = null, back = null;
      eJ.applyCommand({ action: 'inject_failure', failure_id: 'failure_to_scram' });
      eJ.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.4 });
      for (i = 0; i < 12000 && !(eJ.eng.pt.si && eJ.eng.pt.si_t > 61); i++) eJ.step(0.02);
      var up = eJ.eng.rodSteps > 1 && eJ.eng.sdSteps > 1 && eJ.eng.pt.reactor_trip === true && eJ.eng.pt.si_t > 61;
      try { eJ.applyCommand({ action: 'set_hpi', active: false }); } catch (xj) { msg = xj.message; }
      var held = eJ.eng.pt.si === true && eJ.eng.ec.hhsiRunning === true && eJ.eng.ec.lhsiRunning === true;
      eJ.applyCommand(way[1]);
      for (i = 0; i < 250; i++) eJ.step(0.02);
      var inNow = eJ.eng.rodSteps <= 0.5 && eJ.eng.sdSteps <= 0.5;
      try { eJ.applyCommand({ action: 'set_hpi', active: false }); } catch (xk) { back = xk.message; }
      eJ.step(0.02);
      ck('#829: failure to scram, breakers shut: ECCS STOP is refused past the relay, names the breakers and ROD MG, and SI and both pumps stand (' + way[0] + ')',
         up && held && msg !== null && /trip breakers are still closed/.test(msg) && /ROD MG/.test(msg), msg || 'ACCEPTED');
      ck('#829: ...and once ' + way[0] + ' has put both banks in, the same press resets SI and stops both pumps',
         inNow && back === null && eJ.eng.pt.si === false && eJ.eng.ec.hhsiRunning === false && eJ.eng.ec.lhsiRunning === false,
         'rods ' + eJ.eng.rodSteps.toFixed(1) + '/' + eJ.eng.sdSteps.toFixed(1) + ', ' + (back || 'accepted'));
    });

    /* failed_pzr_heaters — dead elements under a standing demand */
    var eH = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eH.step(0.02);
    var kw0 = eH.eng._pzr.heater_kW;
    eH.applyCommand({ action: 'inject_failure', failure_id: 'failed_pzr_heaters' });
    for (i = 0; i < 10; i++) eH.step(0.02);
    ck('failed_pzr_heaters: the bank goes from real watts to 0 with nothing shed and the ' +
       'demand standing (measured −31.5 psi over 300 s unattended)',
       kw0 > 10 && eH.eng._pzr.heater_kW === 0 && eH.eng.pz.heatersShed === false &&
       eH.getActiveFailures().indexOf('failed_pzr_heaters') !== -1,
       kw0.toFixed(0) + ' kW -> 0');

    /* stuck_pzr_heaters (#576) — the menu door, the controls, the breakers, the saves */
    var eK = new SH.PWR2Engine({}), kwOf = function (e) { return e.getTrueState().pzr_heater_kw; }, kwT = 157.8;
    run(eK, 2); eK.applyCommand({ action: 'set_heater', power_pct: 0 });
    eK.applyCommand({ action: 'inject_failure', failure_id: 'stuck_pzr_heaters', severity: 0.5 }); run(eK, 0.4);
    var kwH = kwOf(eK); eK.applyCommand({ action: 'inject_failure', failure_id: 'stuck_pzr_heaters', severity: 1 }); run(eK, 0.4);
    var kc = eK.getControlState();
    ck('#576: heaters stuck on by the size asked (half, all), with OFF selected; the controls read the 0 % asked, the indication 100 %',
       Math.abs(kwH - kwT / 2) < 0.1 && Math.abs(kwOf(eK) - kwT) < 0.1 && kc.heater_ask_pct === 0 && kc.heater_demand_pct === 0 && Math.abs(kc.heater_power_pct - 100) < 0.1 &&
       eK.getActiveFailures().indexOf('stuck_pzr_heaters') >= 0 && eK.getTrueState().pzr_heaters_stuck_frac === 1, kwH.toFixed(1) + ' then ' + kwOf(eK).toFixed(1) + ' kW');
    var svK = JSON.parse(JSON.stringify(eK.saveState())), eKl = new SH.PWR2Engine({});
    eKl.loadState(svK); run(eKl, 0.4);
    ck('#576: a save carries it', Math.abs(kwOf(eKl) - kwT) < 0.1 && eKl.getActiveFailures().indexOf('stuck_pzr_heaters') >= 0, kwOf(eKl).toFixed(1) + ' kW');
    /* a save from before has none of the three fields. Read BEFORE any step: loaded and paused, the controls had nothing but a 0 to show */
    var oldK = [40, null].map(function (pct) {
      var e = new SH.PWR2Engine({}), l = new SH.PWR2Engine({}); run(e, 2); if (pct !== null) e.applyCommand({ action: 'set_heater', power_pct: pct }); run(e, 0.4);
      var o = JSON.parse(JSON.stringify(e.saveState())), cut = 0, was = e.getControlState().heater_power_pct;
      (function strip(q) { if (q && typeof q === 'object') Object.keys(q).forEach(function (k) { if (/^(heaters_stuck_on|pzr_heater_ask_kw|pzr_heaters_stuck_frac)$/.test(k)) { delete q[k]; cut++; } else strip(q[k]); }); })(o);
      l.loadState(o); var a = l.getControlState().heater_ask_pct; run(l, 0.4);
      return { was: was, cut: cut, paused: a, then: l.getControlState().heater_ask_pct, now: l.getControlState().heater_power_pct, f: l.getActiveFailures().length }; });
    ck('#576: a save from before, loaded and still paused, shows the heaters at what was asked: 40 % by hand, and in AUTO its own share',
       oldK[0].was > 39.9 && oldK[1].was > 5 && oldK.every(function (r) { return r.cut >= 2 && Math.abs(r.paused - r.was) < 1e-6 && Math.abs(r.then - r.now) < 1e-6 && r.f === 0; }),
       oldK.map(function (r) { return r.was.toFixed(1) + ' -> ' + r.paused.toFixed(1); }).join(', ') + ' %');
    eK.applyCommand({ action: 'clear_failure', failure_id: 'stuck_pzr_heaters' }); run(eK, 0.4);
    ck('#576: cleared, the heaters go back to what was asked, 0', kwOf(eK) === 0 && eK.getActiveFailures().length === 0, kwOf(eK).toFixed(1) + ' kW');
    eK.applyCommand({ action: 'inject_failure', failure_id: 'stuck_pzr_heaters' });
    eK.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_offsite_power' }); run(eK, 0.4); var kwL = kwOf(eK);
    eK.applyCommand({ action: 'set_heater', power_pct: 0 }); run(eK, 0.4); var kwO = kwOf(eK);
    eK.applyCommand({ action: 'set_heater', auto: true }); run(eK, 0.4);
    ck('#576: a loss of outside power opens their breakers, OFF does not close them again, AUTO does',
       kwL === 0 && kwO === 0 && Math.abs(kwOf(eK) - kwT) < 0.1, [kwL, kwO, kwOf(eK)].map(function (v) { return v.toFixed(1); }).join(' -> ') + ' kW');
    /* the plant's answer, by hand first. MEASURED full stack 2026-12-28, three seeds: spray off, the relief valve lifts at 353 to 371 s and
     * holds 2317-2331 psia; in AUTO 2266 psia with the spray at 11 % on the average */
    if (!quiet) {
      var ride = function (byHand, secs) { var e = new SH.PWR2Engine({}), lift = null, ts, t; run(e, 2);
        if (byHand) { e.applyCommand({ action: 'set_spray', pct: 0 }); e.applyCommand({ action: 'set_heater', power_pct: 0 }); }
        e.applyCommand({ action: 'inject_failure', failure_id: 'stuck_pzr_heaters' });
        for (t = 0; t < secs && lift === null; t += DT) { ts = e.step(DT); if (ts.porv_open) lift = t; }
        return { p: ts.pressure_mpa * 145.0377, lift: lift, spray: e.getControlState().spray_valve_pct }; };
      var rM = ride(true, 480), rA = ride(false, 480);
      ck('#576: by hand with the spray off, stuck heaters lift the relief valve in 5 to 7 minutes', rM.lift > 300 && rM.lift < 420, (rM.lift || 0).toFixed(0) + ' s');
      ck('#576: with spray in AUTO they do not: the spray holds the pressure 25 to 40 psi high, open 5 to 20 %',
         rA.lift === null && rA.p > 2260 && rA.p < 2276 && rA.spray > 5 && rA.spray < 20, rA.p.toFixed(0) + ' psia, spray ' + rA.spray.toFixed(1) + ' %');
    }

    /* A TURBINE TRIP DOES NOT TRIP THE REACTOR (#933, owner 2026-12-10) — by hand, by the menu
     * row and by losing both feed pumps, at 100 %. What does trip it is PRESSURE, some seconds
     * later, after the relief valve has opened. The wiring the other way stays: a reactor trip
     * still takes the turbine. */
    [['the TRIP button', { action: 'trip_turbine' }],
     ['the turbine_trip row', { action: 'inject_failure', failure_id: 'turbine_trip' }],
     ['both feed pumps lost', { action: 'inject_failure', failure_id: 'loss_of_feedwater' }]].forEach(function (v) {
      var eA = new SH.PWR2Engine({});
      for (i = 0; i < 100; i++) eA.step(0.02);
      eA.applyCommand(v[1]);
      for (i = 0; i < 250; i++) eA.step(0.02);
      ck('#933: ' + v[0] + ' at 100 % trips the turbine and NOT the reactor (5 s)',
         eA.eng.tb.tripped === true && eA.eng.pt.reactor_trip === false,
         'turbine ' + eA.eng.tb.tripped + ', reactor ' + eA.eng.pt.reactor_trip + ' ' + (eA.eng.pt.trip_cause || ''));
      var tL = null, tR = null, pk = 0, ts9;
      for (i = 250; i < 750; i++) { ts9 = eA.step(0.02); pk = Math.max(pk, ts9.pressure_mpa * 145.0377);
        if (tL === null && ts9.porv_open) tL = i * 0.02;
        if (tR === null && eA.eng.pt.reactor_trip) tR = i * 0.02; }
      ck('#933: ...then the reactor trips on HIGH PRESSURE, 7 to 11 s, under the safeties',
         eA.eng.pt.trip_cause === 'hi_pzr_press' && tR >= 7 && tR <= 11 && pk < 2450,
         eA.eng.pt.trip_cause + ' at ' + (tR === null ? '-' : tR.toFixed(1)) + ' s, valve ' + (tL === null ? 'before 5' : tL.toFixed(1)) + ' s, peak ' + pk.toFixed(0) + ' psia');
    });
    /* ...and the plant still rides out what the sourced one does: Ginna UFSAR 10.7.1
     * (ML20339A040), "a 50% load rejection without inducing a reactor trip". */
    /* `immediate: true` since #959: the operator's dial now WALKS a cut (4.5 %/min), so a dial
     * command is no longer a rejection; the engine door's step, which the automatic paths use, is. */
    [['a 50 % load rejection from 100 %', {}, { action: 'set_load_target', mwe: 50, immediate: true }],
     ['a turbine trip from 50 %', { initial_state: '50_percent' }, { action: 'trip_turbine' }]].forEach(function (v) {
      var eB = new SH.PWR2Engine(v[1]), pB = 0;
      for (i = 0; i < 1000; i++) eB.step(0.02);
      eB.applyCommand(v[2]);
      for (i = 0; i < 3000; i++) pB = Math.max(pB, eB.step(0.02).pressure_mpa * 145.0377);
      ck('#933: ' + v[0] + ' does NOT trip the reactor (60 s)', eB.eng.pt.reactor_trip === false,
         'peak ' + pB.toFixed(0) + ' psia ' + (eB.eng.pt.trip_cause || ''));
    });
    /* ...but not the whole load: the board, Manuals/01 and 03 tell the player this. Since #959 the
     * whole load comes off at once only by UNLOAD (`disconnect_grid`); a dial to 0 walks at 4.5 %/min. */
    var eL0 = new SH.PWR2Engine({}), tL0 = null;
    for (i = 0; i < 1000; i++) eL0.step(0.02);
    eL0.applyCommand({ action: 'disconnect_grid' });
    for (i = 0; i < 1000 && tL0 === null; i++) { eL0.step(0.02); if (eL0.eng.pt.reactor_trip) tL0 = i * 0.02; }
    ck('#933: UNLOAD at 100 % trips the reactor on HIGH PRESSURE, 7 to 11 s',
       eL0.eng.pt.trip_cause === 'hi_pzr_press' && tL0 >= 7 && tL0 <= 11,
       eL0.eng.pt.trip_cause + ' at ' + (tL0 === null ? '-' : tL0.toFixed(1)) + ' s');
    var eRT = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eRT.step(0.02);
    eRT.applyCommand({ action: 'scram' });
    for (i = 0; i < 100; i++) eRT.step(0.02);
    ck('#933: ...and a REACTOR trip still trips the turbine (P-4)',
       eRT.eng.pt.reactor_trip === true && eRT.eng.tb.tripped === true, 'turbine ' + eRT.eng.tb.tripped);
    /* THE RETIRED ROW. An old script's inject, and an old save that carries the seat, must load
     * and do nothing: same plant as a clean one, listed nowhere. */
    var eO = new SH.PWR2Engine({}), eC = new SH.PWR2Engine({});
    eO.applyCommand({ action: 'inject_failure', failure_id: 'anticipatory_trip_failure' });
    var svO = JSON.parse(JSON.stringify(eO.saveState())); svO.state.p9Defeated = true;
    eO.loadState(svO); eC.loadState(JSON.parse(JSON.stringify(eC.saveState())));
    for (i = 0; i < 100; i++) { eO.step(0.02); eC.step(0.02); }
    eO.applyCommand({ action: 'clear_failure', failure_id: 'anticipatory_trip_failure' });
    ck('#933: the retired anticipatory_trip_failure loads and injects as a no-op — plant identical, listed nowhere',
       eO.getActiveFailures().length === 0 && eO.getTrueState().power_pct === eC.getTrueState().power_pct &&
       eO.eng.pt.reactor_trip === false, JSON.stringify(eO.getActiveFailures()));

    /* stuck_open_spray — the porv_stick twin; the plant depressurizes against its heaters */
    var eP = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eP.step(0.02);
    var pP0 = eP.getTrueState().pressure_mpa;
    eP.applyCommand({ action: 'inject_failure', failure_id: 'stuck_open_spray' });
    for (i = 0; i < 6000; i++) eP.step(0.02);
    var tsP = eP.getTrueState();
    ck('stuck_open_spray: full spray against the demand, spray_stuck on the contract, and ' +
       'the plant loses >100 psi in 120 s with the heaters fighting (measured 247 psi)',
       eP.eng._pzr.spray_frac === 1 && tsP.spray_stuck === true &&
       (pP0 - tsP.pressure_mpa) * 145.038 > 100 &&
       eP.getActiveFailures().indexOf('stuck_open_spray') !== -1,
       ((pP0 - tsP.pressure_mpa) * 145.038).toFixed(0) + ' psi down');
    eP.applyCommand({ action: 'clear_failure', failure_id: 'stuck_open_spray' });
    for (i = 0; i < 50; i++) eP.step(0.02);
    ck('...and the cleared valve obeys its controller again', eP.eng._pzr.spray_frac < 1, '');

    /* continuous_rod_withdrawal — needs inserted rods (the shipped IC parks the bank fully
     * out, declared); the drive faults outward and the rod levers are REFUSED.
     *
     * ⚠ THIS FIXTURE CANNOT SEE THE RATE, and that is why #662's defect lived under it for
     * three weeks. The nudge is 25 steps off a railed bank, so the OLD 8.25 steps/s reached
     * `max_steps` in 3.0 s of a 10 s ride and the check sampled a RAILED bank — a saturated
     * observable reads the same at 8.25 steps/s as at 495. The claims below are the
     * rate-INDEPENDENT ones (it drives OUT, power rises, the levers refuse, the row is listed)
     * and they pass on the old plant and the new one alike; the rate itself is asserted in
     * group O, on a fixture with travel left in it. */
    var eR = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eR.step(0.02);
    eR.applyCommand({ action: 'set_load_target', mwe: 60 });
    for (i = 0; i < 6000; i++) eR.step(0.02);
    eR.applyCommand({ action: 'rod_nudge', steps: -25 });
    for (i = 0; i < 3000; i++) eR.step(0.02);
    var st0 = eR.eng.rodSteps, pw0 = eR.getTrueState().power_pct;
    eR.applyCommand({ action: 'inject_failure', failure_id: 'continuous_rod_withdrawal' });
    for (i = 0; i < 500; i++) eR.step(0.02);
    var thrR = false;
    try { eR.applyCommand({ action: 'rod_nudge', steps: -10 }); } catch (e2) { thrR = /REFUSED/.test(e2.message); }
    ck('continuous_rod_withdrawal: the bank drives OUT, power rises, and the rod levers are ' +
       'REFUSED out loud (measured 602->607.9 steps, 86.8->88.7 %; the pre-#662 plant railed ' +
       'at 627 in the same ride)',
       eR.eng.rodSteps > st0 + 1 && eR.getTrueState().power_pct > pw0 + 1 && thrR === true &&
       eR.getActiveFailures().indexOf('continuous_rod_withdrawal') !== -1,
       st0.toFixed(0) + ' -> ' + eR.eng.rodSteps.toFixed(1) + ' steps');
    eR.applyCommand({ action: 'clear_failure', failure_id: 'continuous_rod_withdrawal' });
    var stC = eR.eng.rodSteps;
    for (i = 0; i < 100; i++) eR.step(0.02);
    ck('...and the clear HOLDS position (the latched demand followed the fault — no snap-back)',
       Math.abs(eR.eng.rodSteps - stC) < 0.5 && eR.eng.runaway === null, '');

    /* tavg_sensor_failure — the drift lands on BOTH layers and mis-programs the dumps */
    var eD = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eD.step(0.02);
    eD.applyCommand({ action: 'inject_failure', failure_id: 'tavg_sensor_failure' });
    /* 240 s, not 30 (#901): the drift is 1 % of span a minute now, so the overtemperature trip
     * and the dump opening behind it arrive at about +134 s, not +20 s */
    for (i = 0; i < 12000; i++) eD.step(0.02);
    var tsD = eD.getTrueState();
    var offI = eD.eng.ins.reading.tavg - tsD.tavg_c, offS = eD.instruments.reading.tavg - tsD.tavg_c;
    ck('tavg_sensor_failure: BOTH layers drift off truth together at 1 % of span a minute (4 degC) — ' +
       'and the lying channel drags the TRUE plant down through the dump controller ' +
       '(measured 304.6 -> 275.4 degC true in 240 s)',
       Math.abs(offI - 16) < 2 && offS === offI && tsD.tavg_c < 290,
       'internal +' + offI.toFixed(1) + ', board +' + offS.toFixed(1) + ' over a true ' +
       tsD.tavg_c.toFixed(1) + ' degC');

    /* porv_indicator_stuck_closed — the mirror-only channel: board-layer only, no throw.
     * THE DECEPTION IS THE CLAIM (#510 LOW rebuild): "reads closed" on a healthy plant is
     * healthy-plant-TRUE (the valve IS closed), so the old check's central clause could
     * never fail — the lamp must read "closed" while the valve is GENUINELY OPEN. */
    var eL = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eL.step(0.02);
    eL.applyCommand({ action: 'inject_failure', failure_id: 'porv_indicator_stuck_closed' });
    eL.applyCommand({ action: 'inject_failure', failure_id: 'stuck_porv_open' });
    eL.applyCommand({ action: 'open_porv_manual' });   /* the stick is a LATCH: it needs a lift */
    for (i = 0; i < 50; i++) eL.step(0.02);
    var tsL = eL.getTrueState();
    /* ⚠ AND THE DECEPTION CLAUSE IS NOW LOAD-BEARING (#552, 2026-08-28). The rebuild above
     * fixed the wrong half: "closed over a genuinely open valve" was STILL an identity here,
     * because `open_porv_manual` never reached the lamp at all — measured, with this
     * injection REMOVED the lamp read "closed" over porv_open true just the same, so the
     * failure contributed nothing but its own bookkeeping. What separates the deception from
     * the plant is the DEMAND: the operator asked for open, control_state says open, and the
     * lamp still says closed. Remove the injection now and porv_demand's 'open' makes this
     * clause fail, which is what the honest-lamp check below independently proves. */
    var lampOk = eL.instruments.reading.porv_indicator === 'closed' &&
                 tsL.porv_open === true &&
                 eL.getControlState().porv_demand === 'open' &&
                 !!eL.instruments.failed.porv_indicator &&
                 eL.getActiveFailures().indexOf('instrument:porv_indicator') !== -1;
    eL.applyCommand({ action: 'clear_failure', failure_id: 'stuck_porv_open' });
    eL.applyCommand({ action: 'clear_failure', failure_id: 'porv_indicator_stuck_closed' });
    eL.step(0.02);
    /* THE STUCK FRACTION REACHES THE VALVE (#408 ruled 2026-08-06, wired 2026-11-13). The
     * menu's severity is the fraction of one valve's travel. Asserted on the DISCHARGE, as a
     * ratio between two plants one step apart in everything but the severity -- a write to
     * the driver would pass with the area never reading it. */
    var stuckFlow = function (sev, direct) {
      var eS = new SH.PWR2Engine({}), k;
      for (k = 0; k < 100; k++) eS.step(0.02);
      eS.applyCommand(direct ? { action: 'stuck_porv_open', severity: sev }
                             : { action: 'inject_failure', failure_id: 'stuck_porv_open', severity: sev });
      eS.applyCommand({ action: 'open_porv_manual' });
      for (k = 0; k < 5; k++) eS.step(0.02);
      eS.applyCommand({ action: 'close_porv' });
      for (k = 0; k < 5; k++) eS.step(0.02);
      return eS.eng._pzRelief;
    };
    var fFull = stuckFlow(undefined), fQuarter = stuckFlow(0.25), fHalfDirect = stuckFlow(0.5, true);
    ck('stuck_porv_open\'s severity is the STUCK FRACTION: 25 % passes a quarter of a fully ' +
       'stuck valve, and no severity is fully stuck',
       fFull > 1 && Math.abs(fQuarter / fFull - 0.25) < 0.01 &&
       Math.abs(fHalfDirect / fFull - 0.5) < 0.01,   /* the mapped command door, the second call site */
       fQuarter.toFixed(3) + ' against ' + fFull.toFixed(3) + ' kg/s, ratio ' +
       (fQuarter / fFull).toFixed(4));
    ck('porv_indicator_stuck_closed is the TMI-2 lamp: it reads "closed" over a valve that ' +
       'is GENUINELY OPEN (board-layer only — the internal numeric table cannot host a ' +
       'string lamp, mirror-only, declared), reports active, and clears without a throw',
       lampOk && !eL.instruments.failed.porv_indicator &&
       eL.getActiveFailures().indexOf('instrument:porv_indicator') === -1,
       'lamp "closed" over porv_open ' + tsL.porv_open + ' — the deception, not the healthy state');

  /* THE HONEST LAMP (#552) — the case that could not exist before the fix, and the one that
   * makes the deception above mean something. No failure injected: the operator opens the
   * PORV by hand, and the demand-side surfaces must all say so. Shipped behaviour was lamp
   * "closed" / porv_demand "shut" over a 1,145 psi (7.90 MPa) blowdown — a lie for free, on
   * a plant whose instruments were healthy, which also made the Indications pane flag a
   * permanent indicated-vs-true divergence and left the PORV OPEN annunciator dark. */
  var eH = new SH.PWR2Engine({});
  for (i = 0; i < 100; i++) eH.step(0.02);
  eH.applyCommand({ action: 'open_porv_manual' });
  for (i = 0; i < 50; i++) eH.step(0.02);
  var tsH = eH.getTrueState(), csH = eH.getControlState();
  ck('a hand-opened PORV reaches the LAMP and the demand readback — no failure injected, ' +
     'so nothing here is allowed to lie',
     eH.instruments.reading.porv_indicator === 'open' && csH.porv_demand === 'open' &&
     tsH.porv_open === true && !eH.instruments.failed.porv_indicator,
     'lamp ' + eH.instruments.reading.porv_indicator + ', porv_demand ' + csH.porv_demand +
     ', truth ' + tsH.porv_open + ' — shipped: closed / shut / true');
  ck('porv_demand speaks the CONTRACT\'s words ("open" | "closed", §6.3), not "shut"',
     csH.porv_demand === 'open' &&
     new SH.PWR2Engine({}).getControlState().porv_demand === 'closed',
     'a shut valve reads "' + new SH.PWR2Engine({}).getControlState().porv_demand +
     '" — the retired plant and WIRING_REFERENCE both say "closed"');

    /* the advanced panel's `value` key (latent fix 3) and the seal-leak slider (fix 2) */
    var eV = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eV.step(0.02);
    eV.applyCommand({ action: 'set_instrument_failure', instrument_id: 'tavg', mode: 'stuck',
                      value: 250 });
    eV.step(0.02);
    ck('a typed freeze-at value arrives under the advanced panel\'s `value` key on BOTH ' +
       'layers (it was silently dropped — every panel freeze landed at the current reading)',
       eV.eng.ins.reading.tavg === 250 && eV.instruments.reading.tavg === 250, '');
    var eW = new SH.PWR2Engine({});
    eW.applyCommand({ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 0.25 });
    var a25 = eW.eng.brk.area_m2;
    eW.applyCommand({ action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 1.0 });
    ck('the seal-leak slider is HONORED — linear in area, sev 1.0 at the edge of charging ' +
       '(measured 0.45 / 1.21 / 1.81 kg/s at sev 0.25 / 0.67 / 1.0 vs 1.85 max charging)',
       Math.abs(a25 - 0.25 * 1.6338e-5) < 1e-12 &&
       Math.abs(eW.eng.brk.area_m2 - 1.6338e-5) < 1e-12,
       'wave 3 rendered the slider and discarded it');
    /* #946: the leak chokes now, on an area refitted to the same flow at power. A save from before
     * carries the old area; it must come back as the same leak, and a new save must not grow. */
    eW.step(DT);
    var qNew = eW.eng.brk.discharged_kg / DT, svN = JSON.parse(JSON.stringify(eW.saveState())), svOld = JSON.parse(JSON.stringify(svN));
    svOld.state.brk.area_m2 = 1.2e-5; delete svOld.state.brk.choked;
    var eN = new SH.PWR2Engine({}), eOs = new SH.PWR2Engine({}); eN.loadState(svN); eOs.loadState(svOld);
    ck('a full seal leak still passes 1.82 kg/s at power, and a save from before it choked loads as the same leak (#946)',
       Math.abs(qNew - 1.817) < 0.01 && Math.abs(eOs.eng.brk.area_m2 - 1.6338e-5) < 1e-12 && Math.abs(eN.eng.brk.area_m2 - 1.6338e-5) < 1e-12,
       qNew.toFixed(3) + ' kg/s; old save ' + eOs.eng.brk.area_m2.toExponential(4) + ', new save ' + eN.eng.brk.area_m2.toExponential(4) + ' m2');
  })();
  }

  if (grp('H')) {
  /* ---- 1h. THE INITIAL CONDITIONS THROUGH THE CLASS (#507 §F, wave 7) ----------------------- */
  head('THE ICs THROUGH THE CLASS  [the menu\'s presets are real; the block button reaches the RPS]');
  (function () {
    var e9 = new SH.PWR2Engine({ initial_state: '50_percent' });
    var ts9 = null;
    for (var i = 0; i < 1500; i++) ts9 = e9.step(0.02);
    ck('initial_state rides the service\'s own constructor path: the 50 % preset opens and ' +
       'holds through the class (measured 49.2 % / 50.0 MWe at 30 s)',
       ts9.power_pct > 48 && ts9.power_pct < 51 && Math.abs(ts9.mwe_output - 50) < 1.5,
       ts9.power_pct.toFixed(1) + ' % / ' + ts9.mwe_output.toFixed(1) + ' MWe');
    /* RE-AIMED 2026-08-31 (#524): cold_shutdown exists — the refusal claim keeps its
     * mechanism on a name no registry carries, and the new preset's round trip is asserted. */
    var thrIC = false;
    try { new SH.PWR2Engine({ initial_state: '5_percent' }); }
    catch (e2) { thrIC = /unknown initial_state/.test(e2.message); }
    ck('a preset the engine does not carry throws through the class too — the #502 rule ' +
       '(an accepted-then-ignored preset is a menu that lies)', thrIC === true, '');
    (function () {
      var e5 = new SH.PWR2Engine({ initial_state: 'cold_shutdown' });
      ck('...and its flow gauge opens on the flow at the taps, 0, not on the ring\'s 4 % (2026-12-27)', e5.instruments.reading.rcs_flow < 0.5, e5.instruments.reading.rcs_flow);
      var t5 = e5.step(DT);            /* the class step returns the true state directly */
      ck('cold_shutdown boots THROUGH THE CLASS at Mode 5 (#524) — the picker\'s fifth row ' +
         'is a state the plant actually loads',
         t5.plant_mode === 5 && Math.abs(t5.tavg_c - 50) < 2, 'mode ' + t5.plant_mode +
         ' at ' + (t5.tavg_c * 9 / 5 + 32).toFixed(1) + ' degF');
      /* THE COLD BOARD SHOWS A SHUT ORIFICE LINEUP **AND** LETDOWN FLOWING (#624 items 14/25).
       * That pair is the whole split at the surface: the orifices are OUT (the source's own
       * shutdown lineup) while the RHR cross-connect carries the flow, so a board built on
       * `letdownOpen x rated` painted 0 gpm on a plant passing the full normal magnitude. */
      var cs5 = e5.getControlState();
      ck('the cold board shows the orifices OUT and letdown STILL FLOWING (the cross-connect)',
         cs5.letdown_open === false &&
         cs5.letdown_flow_normalized > 0 && cs5.letdown_isolated === false,
         'open ' + cs5.letdown_open + ', flow ' +
         (cs5.letdown_flow_normalized * 450000).toFixed(2) + ' gpm — the lineup-derived form ' +
         'read 0.00 gpm here');
      /* AND THE PZR HEATERS / PZR SPRAY CARDS OPEN IN HAND ON BOTH COLD BOARDS (#624 / #619
       * item 14, 2026-09-04). This is the surface half of the cold lineup: the two AUTO lamps
       * are DARK and the heater percent box reads 0, so the heatup checklist's "place pressure
       * control in service" step has something to do and the player can see that it did it. On
       * the old boot all three read the other way — AUTO lit, 11.53 % at Mode 5 and 11.56 % at
       * Mode 4 (18.2 kW of a 157.8 kW installed bank) — on plants whose reactor coolant pumps
       * are secured, so the spray in AUTO was a control with no head behind it.
       *
       * ⚠ MODE 4 IS ASSERTED THE SAME WAY, AND IT USED TO BE ASSERTED THE OPPOSITE WAY. For an
       * hour on 2026-09-04 this check read `cs4h.heater_auto === true` as a deliberate scope
       * boundary, because the ruling named the Mode 5 lineup. Then Mode 4 was measured — its
       * AUTO ladder walks the initial condition 364.04 -> 376.28 psia in 60 min (+12.2 psi/hr)
       * against +0.2 psi/hr off — and the boundary went (coordinator's call, 2026-09-04). */
      var e4h = new SH.PWR2Engine({ initial_state: 'hot_shutdown' });
      e4h.step(DT);
      var cs4h = e4h.getControlState();
      /* IN HAND, NOT OFF, since #865: 8.9 % of the bank pays the heat lost through the insulation */
      ck('BOTH cold boards open with PZR HEATERS and PZR SPRAY in hand, the heaters at the idle that holds pressure (#865)',
         cs5.heater_auto === false && cs5.spray_auto === false && cs5.heater_power_pct > 5 && cs5.heater_power_pct < 10 &&
         cs4h.heater_auto === false && cs4h.spray_auto === false && cs4h.heater_power_pct > 5 && cs4h.heater_power_pct < 10,
         'Mode 5 ' + cs5.heater_auto + ' / ' + cs5.spray_auto + ' / ' +
         cs5.heater_power_pct.toFixed(2) + ' %; Mode 4 ' + cs4h.heater_auto + ' / ' +
         cs4h.spray_auto + ' / ' + cs4h.heater_power_pct.toFixed(2) +
         ' % — the AUTO boots read true / true / 11.53 % and 11.56 %');
    })();

    /* the block button's whole path: board -> kernel (empty trips -> FORWARD) -> shell ->
     * engine request; the kernel snapshot carries the ENGINE's own 35 % setpoint */
    var eB = new SH.PWR2Engine({ initial_state: 'hot_zero_power' });
    var kl = new (globalThis.RD.ControlLayer)(eB, eB.getProtectionConfig());
    for (i = 0; i < 100; i++) eB.step(0.02);
    var rps0 = kl.getRpsState();
    ck('the kernel\'s rps snapshot MERGES the engine-owned block surface: pr_low_setpoint ' +
       'present, unblocked, with the engine\'s own 35 % setpoint (not the static table\'s 25)',
       rps0.trip_blocks.pr_low_setpoint === false &&
       rps0.trip_block_status.pr_low_setpoint &&
       rps0.trip_block_status.pr_low_setpoint.setpoint === 35 &&
       rps0.trip_block_status.pr_low_setpoint.can_block === false,
       'can_block false at source level — P-10 gates it');
    /* RE-FORMED #848: the engine's door now REFUSES a P-10 block below P-10 (it used to accept it
     * and the revoke took it 2.0 s later). The claim is unchanged — the kernel FORWARDS to the
     * engine — and the engine's own refusal coming back through the kernel in words is what
     * proves it; the revoke of a STANDING request is pinned in run_pwr2_engine. */
    var rF = kl.handleCommand({ action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true });
    var reqNow = eB.eng.pt.blockLowFlux;
    eB.step(0.02);
    ck('the kernel FORWARDS set_trip_block to the engine (empty trips list), and below P-10 the ' +
       'engine\'s door refuses it IN WORDS and no request lands (#848)',
       rF && rF.type === 'error' && /BLOCKED below P-10/.test(rF.message) && reqNow === false &&
       eB.eng.pt.blockLowFlux === false, rF ? rF.message : 'accepted');
    /* ⚠ THE EXAMPLE HAD TO MOVE (#601). This used `ir_high` as "a trip this RPS does not
     * carry" — true when it was written, and false the moment the intermediate-range trip was
     * built. `lo_flow` is the honest example now and a better one: the plant DOES carry that
     * trip, it simply has no OPERATOR block for it, because WTSM 12.2 §12.2.3.12 makes the
     * low-flow block automatic below P-7. A refusal must distinguish "no such trip" from "not
     * yours to block", and the message names what IS blockable rather than what is not. */
    var rNo = kl.handleCommand({ action: 'set_trip_block', trip_id: 'lo_flow', blocked: true });
    ck('...and a block this RPS does not give the OPERATOR comes back as a REASONED error, ' +
       'not a silence',
       rNo && rNo.type === 'error' && /low-flux/.test(rNo.message) &&
       /intermediate-range/.test(rNo.message), rNo ? rNo.message : 'no error at all');
    /* AND THE ONE IT DOES CARRY NOW LANDS — the flip side, or the check above passes on a
     * plant with no intermediate-range block at all (the absence-that-pins-a-non-event trap). */
    /* above P-10 (the low_power IC, ~9.6 % indicated; it boots with both blocks taken, so
     * release it first through the same path) */
    var eLP = new SH.PWR2Engine({ initial_state: 'low_power' });
    var klLP = new (globalThis.RD.ControlLayer)(eLP, eLP.getProtectionConfig());
    for (i = 0; i < 100; i++) eLP.step(0.02);
    klLP.handleCommand({ action: 'set_trip_block', trip_id: 'ir_high', blocked: false });
    var irOff = eLP.eng.pt.blockIrHigh;
    var rIr = klLP.handleCommand({ action: 'set_trip_block', trip_id: 'ir_high', blocked: true });
    var irReq = irOff === false && eLP.eng.pt.blockIrHigh;
    ck('...while the INTERMEDIATE RANGE block IS the operator action, and reaches the engine (#601)',
       rIr === null && irReq === true &&
       rps0.trip_block_status.ir_high && rps0.trip_block_status.ir_high.setpoint === 25,
       'request ' + irReq + ', published setpoint ' +
       (rps0.trip_block_status.ir_high ? rps0.trip_block_status.ir_high.setpoint : 'ABSENT'));
  })();
  }

  if (grp('I')) {
  /* ---- 1i. THE ROD INSERTION LIMIT SURFACES (#507 §B, wave 8) ------------------------------- */
  head('THE ROD LIMIT SURFACES  [live control-state fields, the margin channel, the 10-step row]');
  (function () {
    var eR = new SH.PWR2Engine({});
    /* ⚠ 4 s WAS INSIDE THE INITIAL-CONDITION TRANSIENT, and the check was passing on its edge.
     * The rod insertion limit is a straight function of power, so sampling before the plant has
     * settled samples the boot ramp: measured 2026-08-28, the DRY plant reads RIL 137 at 4 s —
     * the bottom of this check's own 137-141 band — climbing through 138 at 20 s to 139 at 60 s
     * where it stays. #574's metal walls lengthen that ramp slightly (97.19 % against 97.47 % at
     * 4 s) and took it to 136, one step under.
     * The band was never the problem: 60 s reads 139 on BOTH plants, mid-band, which is what
     * "the LIVE limit, ~139 steps" was always meant to be about. A settled plant is the subject. */
    for (var i = 0; i < 3000; i++) eR.step(0.02);
    var gs = eR.getControlState().rod_groups;
    ck('the control group carries the LIVE limit (a ~70 %-withdrawn floor, not at limit) and ' +
       'the shutdown group stays exempt (its evolutions are deliberate)',
       /* THE LIMIT IS A PERCENTAGE (#602) — RIL is (lo + (hi-lo)*f)/100 * BANK and always
        * was. 137-141 was 69 % of a 200-step bank written as steps. */
       gs[0].insertion_limit_steps >= frac(0.685) && gs[0].insertion_limit_steps <= frac(0.705) &&
       gs[0].at_insertion_limit === false &&
       gs[1].insertion_limit_steps === null && gs[1].at_insertion_limit === false,
       'RIL ' + gs[0].insertion_limit_steps + ' (' +
       (100 * gs[0].insertion_limit_steps / bank()).toFixed(1) + ' % of ' + bank() + ')');
    ck('the board layer\'s rod_limit_margin channel tracks the engine (was pinned at its ' +
       '912 default)',
       Math.abs(eR.instruments.reading.rod_limit_margin - eR.eng._rodLimitMargin) < 1e-9 &&
       eR.instruments.reading.rod_limit_margin < frac(0.5),
       'margin ' + eR.instruments.reading.rod_limit_margin);
    var rowLO = (eR.getProtectionConfig().alarms || []).filter(function (a) {
      return a.id === 'rod_limit_approach';
    })[0];
    ck('ROD LIMIT LO alarms at the sourced RIL+10 in THIS bank\'s own steps — the shared ' +
       'row\'s 40 is the same physical number in pwr1\'s fine-step currency (4 fine/step)',
       rowLO && rowLO.setpoint === 10, 'setpoint ' + (rowLO && rowLO.setpoint));
  })();
  }

  if (grp('J')) {
  /* ---- 1j. THE RCP HANDSWITCH (#507 wave 9) -------------------------------------------------- */
  head('THE RCP HANDSWITCH  [OFF secures, ON restarts, a casualty trip reads LOST not SECURED]');
  (function () {
    var eC = new SH.PWR2Engine({});
    for (var i = 0; i < 100; i++) eC.step(0.02);
    eC.applyCommand({ action: 'set_rcp', running: false });
    for (i = 0; i < 10; i++) eC.step(0.02);
    ck('OFF trips the pump AND latches the SECURED word — the operator stopped it',
       eC.eng.sys.pumpTripped === true && eC.instruments.reading.rcp_secured === true, '');
    eC.applyCommand({ action: 'set_rcp', running: true });
    for (i = 0; i < 750; i++) eC.step(0.02);
    ck('ON is a REAL restart: the motor brings flow back (measured >90 % in ~10 s from ' +
       'rest) and the secured word clears',
       eC.eng.sys.pumpTripped === false && eC.getTrueState().pump_flow_pct > 80 &&
       eC.instruments.reading.rcp_secured === false,
       'flow ' + eC.getTrueState().pump_flow_pct.toFixed(0) + ' %');
    var eD = new SH.PWR2Engine({});
    for (i = 0; i < 100; i++) eD.step(0.02);
    eD.applyCommand({ action: 'inject_failure', failure_id: 'rcp_trip' });
    for (i = 0; i < 10; i++) eD.step(0.02);
    ck('a CASUALTY trip reads LOST, never SECURED — the handswitch tells the truth about ' +
       'who stopped the pump',
       eD.eng.sys.pumpTripped === true && eD.instruments.reading.rcp_secured === false, '');
  })();
  }

  if (grp('K')) {
  /* ---- 1k. THE SHUTDOWN PRESET THROUGH THE CLASS (#507 wave 10) ----------------------------- */
  head('MODE 4 THROUGH THE CLASS  [held, blocked, secured; the P-11 pair on the kernel snapshot]');
  (function () {
    var eE = new SH.PWR2Engine({ initial_state: 'hot_shutdown' });
    var kE = new (globalThis.RD.ControlLayer)(eE, eE.getProtectionConfig());
    for (var i = 0; i < 250; i++) eE.step(0.02);
    var tsE = eE.getTrueState();
    var rpsE = kE.getRpsState();
    ck('the Mode 4 preset opens held through the class — no trip, no SI, the pumps read ' +
       'SECURED (the cooldown stopped them), and the kernel snapshot carries BOTH cooldown ' +
       'blocks with can_clear',
       tsE.plant_mode === 4 && /Hot Shutdown/.test(tsE.plant_mode_name) &&
       tsE.scrammed === false && eE.eng.pt.si === false &&
       eE.instruments.reading.rcp_secured === true &&
       rpsE.trip_blocks.lo_press === true && rpsE.trip_blocks.si_trip === true &&
       rpsE.trip_block_status.si_trip.can_clear === true,
       'mode ' + tsE.plant_mode + ', blocks ' + JSON.stringify(rpsE.trip_blocks));
    var rSiB = kE.handleCommand({ action: 'set_trip_block', trip_id: 'si_trip', blocked: false });
    eE.step(0.02);
    var cleared = eE.eng.pt.blockSI === false;
    kE.handleCommand({ action: 'set_trip_block', trip_id: 'si_trip', blocked: true });
    eE.step(0.02);
    ck('the P-11 pair round-trips through the kernel forward: un-block clears the engine ' +
       'request, re-block below P-11 lands',
       (rSiB === null || rSiB === undefined) && cleared && eE.eng.pt.blockSI === true, '');
  })();
  }

  if (grp('M')) {
  /* ---- 1m. WHICH CONTROLLER "AUTO" SELECTS (#629) ------------------------------------------
   * ONE button, TWO modes, and the turbine decides which. Before this, `auto` mapped
   * unconditionally to Tavg mode, so STEAM PRESSURE mode — the mode WTSM 11.2 assigns to
   * heatup, cooldown and hot standby — was unreachable from the board on any plant not booted
   * in it. Measured consequence (#629, the heatup checklist's own ride): pressing AUTO from
   * Mode 5 changed NOTHING, and the plant heated up on the atmospheric dump valve with the DUMP
   * SETPOINT box an orphan.
   *
   * ⚠ #629's REASON for that no-op was "the Tavg-mode turbine-trip controller only opens above
   * `tavg_noload_c` = 557 °F, ABOVE the atmospheric dump valve relieving at 1040 psig". THAT
   * ORDERING INVERTED at #508/#645 (anchor now 547 °F, 4.2 °F BELOW the valve's 551.2 °F
   * saturation) and the claim is REFUTED — re-measured on the heatup itself, 2026-09-08, #646:
   * Tavg mode parks at 547.4 °F / 1006 psig with the valve SHUT and 0 lbm vented, 0.2 °F from
   * where pressure mode parks it. What rides the valve is a dump left OUT of service (551.6 °F /
   * 1042 psig, valve 8.1 %, 11,005 lbm in two hours) — which is what the Mode 5 IC boots.
   * THE SELECTION IS STILL THE CLAIM, for the SOURCED reason and not that one: WTSM 11.2 assigns
   * pressure mode to heatup/cooldown/hot standby, and it is the only mode that reads the DUMP
   * SETPOINT box, so walking that setpoint down is how a cooldown is driven.
   *
   * THIS BLOCK IS WHERE THE SELECTION IS GATED, and it is the ONLY place: `run_checklist_pwr2`'s
   * heatup leg cannot see it any more (the two modes park within instrument noise of each other),
   * measured under the same revert — 32/32 green there, 161/162 here (#646).
   *
   * THE MODE IS THE CLAIM, not the boolean: `steam_dump_auto` is `mode !== 'off'` and reads
   * TRUE in both branches, which is exactly why a check written on it would have passed on the
   * defect. Read the published word and the controller's own field, and assert BOTH branches —
   * a mutation that hard-coded either one would pass a single-branch check. */
  head('THE DUMP MODE SELECTOR  [#629: AUTO is Tavg on line, steam pressure with the turbine tripped]');
  (function () {
    /* the turbine-tripped branch: the Mode 5 plant a player actually heats up (boots 'off') */
    var eC = new SH.PWR2Engine({ initial_state: 'cold_shutdown' });
    run(eC, 1);
    var boot = eC.getControlState();
    eC.applyCommand({ action: 'set_steam_dump', mode: 'auto' });
    run(eC, 1);
    var csC = eC.getControlState();
    ck('from Mode 5 (turbine tripped, dumps booted OFF) AUTO selects STEAM PRESSURE mode at the ' +
       'Dump SP — the sourced heatup/cooldown/hot-standby mode, and the only one that reads the ' +
       'DUMP SETPOINT box at all',
       eC.eng.tb.tripped === true && boot.steam_dump_mode === 'off' &&
       boot.steam_dump_auto === false &&
       csC.steam_dump_mode === 'pressure' && csC.steam_dump_auto === true &&
       eC.eng.dc.mode === 'pressure' &&
       Math.abs(eC.eng.dc.pressure_setpoint_mpa - csC.steam_dump_setpoint) < 1e-9,
       'boot "' + boot.steam_dump_mode + '" -> "' + csC.steam_dump_mode + '" at ' +
       (csC.steam_dump_setpoint * 145.038 - 14.7).toFixed(0) + ' psig; the boolean reads ' +
       csC.steam_dump_auto + ' either way, which is why it is not the claim');

    /* the on-line branch: unchanged, and the check says so rather than assuming it */
    var eP = new SH.PWR2Engine({});
    run(eP, quiet ? 30 : 60);
    eP.applyCommand({ action: 'set_steam_dump', mode: 'auto' });
    run(eP, 1);
    var csP = eP.getControlState();
    ck('...and with the turbine ON LINE the same button still selects TAVG mode — the at-power ' +
       'mode, whose loss-of-load controller is what C-7 arms',
       eP.eng.tb.tripped === false && csP.steam_dump_mode === 'tavg' &&
       eP.eng.dc.mode === 'tavg' && csP.steam_dump_auto === true,
       'mode "' + csP.steam_dump_mode + '" at ' + eP.getTrueState().power_pct.toFixed(0) + ' % power');

    /* CLOSED still means OFF, and the explicit modes land — the API a checklist or a gate uses
     * when it means ONE of them. `open` and a bare `pct` stay refused BY NAME (#570). */
    var eX = new SH.PWR2Engine({ initial_state: 'hot_zero_power' });
    run(eX, 2);
    var bootHZP = eX.getControlState().steam_dump_mode;
    eX.applyCommand({ action: 'set_steam_dump', mode: 'closed' });
    run(eX, 1);
    var offMode = eX.getControlState();
    eX.applyCommand({ action: 'set_steam_dump', mode: 'tavg' });
    run(eX, 1);
    var explicitTavg = eX.getControlState().steam_dump_mode;
    eX.applyCommand({ action: 'set_steam_dump', mode: 'pressure' });
    run(eX, 1);
    var explicitPress = eX.getControlState().steam_dump_mode;
    /* `pct` WAS refused here until 2026-12-09; the owner ruling ("Can we make the steam dump
     * Manual button work?") made it the manual position door. `open` (no full-open lever) and an
     * unknown mode still refuse by name — the #570 dead-command class this check was built for. */
    var refusedOpen = false, refusedBogus = false;
    try { eX.applyCommand({ action: 'set_steam_dump', mode: 'open' }); } catch (e) { refusedOpen = true; }
    try { eX.applyCommand({ action: 'set_steam_dump', mode: 'bogus' }); } catch (e) { refusedBogus = true; }
    /* #875: the ADV selector, the same dead-command class. An unknown mode was accepted AND
     * published as the selection. */
    eX.applyCommand({ action: 'set_adv', mode: 'closed' });
    var advRefused = [{ mode: 'isolated' }, { block: false }].map(function (pl) {
      try { eX.applyCommand(Object.assign({ action: 'set_adv' }, pl)); return false; }
      catch (e) { return /REFUSED/.test(e.message); }
    });
    ck('set_adv refuses an unknown mode and a payload it cannot read, and the selection stands (#875)',
       advRefused[0] && advRefused[1] && eX.eng._advMode === 'closed',
       'refusals ' + advRefused.join('/') + ', selection "' + eX.eng._advMode + '"');
    /* #875 (owner ruling 2026-12-11): CLOSED holds against the automatic relief. The gauge is stuck
     * above the relief so the demand stands; AUTO and MAN must give the valve back. */
    var eV = new SH.PWR2Engine({}), advAt = function (c) { if (c) eV.applyCommand(c); run(eV, 90); return eV.getTrueState().adv_valve_pct; };
    eV.applyCommand({ action: 'set_instrument_failure', instrument_id: 'steam_pressure', mode: 'stuck', value: 7.6 });
    var vAuto = advAt(), vShut = advAt({ action: 'set_adv', mode: 'closed' });
    var oldSave = JSON.parse(JSON.stringify(eV.saveState())); oldSave.state.scalars.advBlock = true;   /* what a save from before the ruling carries */
    var vMan = advAt({ action: 'set_adv', mode: 'manual', pct: 30 }); advAt({ action: 'set_adv', mode: 'closed' });
    var vBack = advAt({ action: 'set_adv', mode: 'auto' });
    eV.loadState(oldSave); var vOld = advAt();
    ck('ADV CLOSED holds the valve shut against the automatic relief, AUTO and MAN give it back, and an old save in CLOSED is shut (#875)',
       vAuto > 99 && vShut === 0 && vMan > 99 && vBack > 99 && vOld === 0,
       [vAuto, vShut, vMan, vBack, vOld].map(function (v) { return v.toFixed(0); }).join(' / ') + ' % (auto, closed, manual, auto, old save)');
    /* ROW 4 (OWNER RULING 2026-12-14, letdown OPEN/SHUT): a save from the four-lineup board carries
     * `_letdownAB`, and an A-only lineup left the half fraction. It loads OPEN at the full flow. */
    var eLm = new SH.PWR2Engine({}); eLm.applyCommand({ action: 'set_letdown', open: true }); run(eLm, 2);
    var svLm = JSON.parse(JSON.stringify(eLm.saveState()));
    delete svLm.state.scalars._letdownOpen; svLm.state.scalars._letdownAB = { a: true, b: false }; svLm.state.cv.letdownOpen = 0.5;
    var svLs = JSON.parse(JSON.stringify(svLm)); svLs.state.scalars._letdownAB = { a: false, b: false }; svLs.state.cv.letdownOpen = 0;
    var eLm2 = new SH.PWR2Engine({}); eLm2.loadState(svLm);
    var eLs2 = new SH.PWR2Engine({}); eLs2.loadState(svLs);
    ck('an old save with orifice A only loads OPEN at the full letdown fraction, and both out loads SHUT (row 4 migration)',
       eLm2.getControlState().letdown_open === true && eLm2.eng.cv.letdownOpen === 1 &&
       eLs2.getControlState().letdown_open === false && eLs2.eng.cv.letdownOpen === 0,
       'A only -> open ' + eLm2.getControlState().letdown_open + ', fraction ' + eLm2.eng.cv.letdownOpen +
       '; both out -> open ' + eLs2.getControlState().letdown_open + ', fraction ' + eLs2.eng.cv.letdownOpen);
    /* VOTE REMOVAL (OWNER RULING 2026-12-14, "B."): an rc23-rc25 save carries the retired 2-of-3
     * pressure channels, the PORV pair's flags and the class's channel check. It loads with all of
     * them gone, so no frozen deviation is republished and the failure map names only live channels. */
    var svVo = JSON.parse(JSON.stringify(eLm.saveState()));
    svVo.state.ins.failure.primary_pressure_3 = { mode: 'low' }; svVo.state.ins.reading.primary_pressure_3 = 0;
    svVo.state.ins.failure.primary_pressure_2 = null; svVo.state.ins.reading.primary_pressure_2 = 15.4;
    svVo.state.pz.porvOpenA = false; svVo.state.pz.porvOpenB = false;
    svVo.state.shellIns.reading.pzr_press_channel_dev = 15.4; svVo.state.shellIns.lagged.pzr_press_channel_dev = 15.4;
    var eVo = new SH.PWR2Engine({}); eVo.loadState(svVo); var tVo = run(eVo, 2);
    var voLeft = ['primary_pressure_2', 'primary_pressure_3'].filter(function (id) {
      return id in eVo.eng.ins.failure || id in eVo.eng.ins.reading; });
    ck('an rc23-rc25 save with the retired pressure-vote fields loads clean: no channels 2/3, no PORV pair, no channel check (vote removal migration)',
       voLeft.length === 0 && !('porvOpenA' in eVo.eng.pz) && !('porvOpenB' in eVo.eng.pz) &&
       eVo.getInstruments().pzr_press_channel_dev === undefined && tVo.scrammed !== true,
       'left: [' + voLeft.join(', ') + '], pz pair ' + ('porvOpenA' in eVo.eng.pz) + ', channel check ' +
       eVo.getInstruments().pzr_press_channel_dev + ', scrammed ' + tVo.scrammed);
    eX.applyCommand({ action: 'set_steam_dump', pct: 40 });
    run(eX, 1);
    var pctMode = eX.getControlState();
    ck('the Hot Standby preset boots in PRESSURE mode, CLOSED still means OFF, the explicit ' +
       'modes land, `pct` selects MANUAL at that position, and `open`/unknown modes stay refused by name',
       bootHZP === 'pressure' &&
       offMode.steam_dump_mode === 'off' && offMode.steam_dump_auto === false &&
       explicitTavg === 'tavg' && explicitPress === 'pressure' &&
       pctMode.steam_dump_mode === 'manual' && pctMode.steam_dump_manual_pct === 40 && pctMode.steam_dump_auto === false &&
       refusedOpen && refusedBogus,
       'HZP boots "' + bootHZP + '"; closed -> "' + offMode.steam_dump_mode + '"; explicit -> "' +
       explicitTavg + '"/"' + explicitPress + '"; pct 40 -> "' + pctMode.steam_dump_mode + '" ' +
       pctMode.steam_dump_manual_pct + ' %; refusals ' + refusedOpen + '/' + refusedBogus);

    /* THE PUBLISHED WORD IS THE COMMANDED DRIVER, NOT THE CONTROLLER'S ONE-STEP-OLD COPY.
     * Read WITHOUT stepping, which is the only frame where the two disagree — and it is a frame
     * the board renders. Reading `dc.mode` here would light AUTO over a press of CLOSED and name
     * a controller that is no longer in service: the lamps and the status word sourced from two
     * samplers of one selection, which is #606's shape. */
    var eF = new SH.PWR2Engine({});
    run(eF, 2);
    var before = eF.getControlState().steam_dump_mode;
    eF.applyCommand({ action: 'set_steam_dump', mode: 'closed' });
    var sameFrame = eF.getControlState();
    ck('the published mode is the COMMANDED driver: a press of CLOSED darkens the lamp on the ' +
       'SAME frame, with no step in between (the controller\'s own copy is one step behind)',
       before === 'tavg' && eF.eng.dc.mode === 'tavg' &&
       sameFrame.steam_dump_mode === 'off' && sameFrame.steam_dump_auto === false,
       'published "' + sameFrame.steam_dump_mode + '" while the controller still holds "' +
       eF.eng.dc.mode + '"');
  })();
  }

  if (grp('L')) {
  /* ---- 1l. THE OPERATOR'S LOAD DIAL, RATE-LIMITED (#624 / #619 item 24) --------------------
   * The owner: "During startup I always end up with the water level touching the heaters."
   * MEASURED cause: `set_load_target` delivered the whole load change in ZERO time, and the
   * pressurizer shrank through its 17 % low-level cut before the level controller had a
   * disturbance it could answer. The fix is on THIS side of the engine door — see the long
   * note over `stepLoadDial` in pwr2_shell.js for the source, the rate and the declarations.
   *
   * Every threshold below is COMPUTED from the module constants. A literal here would be a
   * second copy of a sourced number, and would keep passing after the number moved. */
  head('THE LOAD DIAL  [#624 item 24 + #959: both directions walk at the RATE box, default 2 MWe/min (owner, 2026-12-28; the sourced 5 %/min of rated before)]');
  var LVL = globalThis.RD.pwr2.pressurizer.LEVEL;
  var ENV = globalThis.RD.pwr2.turbine.ENVELOPE;
  var RATED = globalThis.RD.pwr2.turbine.TURB.mwe_rated;
  var DEF_RATE = 2;   /* MWe/min, OWNER RULING 2026-12-28; written here and in the shell, so either one moving alone reds */

  /* CHECK 1 — THE DEFECT ITSELF. `low_power` is the state the startup checklist hands the
   * player (10 MWe on the grid, rods where the checklist left them). Dial 30 MWe. MEASURED on the pre-limiter build, hands off: indicated
   * level 27.5 -> 16.11 %, THROUGH the 17 % cut, letdown isolated and the heaters shed at
   * 0.78 min. INDICATED, not true, because the cut and the player both read the channel. */
  (function () {
    var e = new SH.PWR2Engine({ initial_state: 'low_power' });
    run(e, 20);
    e.applyCommand({ action: 'set_load_rate', mwe_per_min: 5 });   /* the fastest rate the envelope allows, typed since the default became 2 (2026-12-28) */
    e.applyCommand({ action: 'set_load_target', mwe: 30 });
    /* #870 (2026-12-09): WITH THE CARD'S ROD PULLS, was hands-off. `low_power` is the 920 ppm startup's plant now,
     * and at that boron the water answers temperature less, so a LOAD step sags it further. MEASURED, 10 -> 30 MWe:
     * hands-off 12.89 % indicated inside three minutes (7.25 % at 4.85 min, 497 degF) and letdown isolates -- the plant, not the
     * limiter; raise-power 4b now says to pull 10 steps a plant-minute below 557 degF while OUTPUT climbs. On that
     * route 19.90 %, not isolated; the SAME route with the 5 %/min limiter removed 5.06 %, isolated -- the claim. */
    var loInd = 1e9, loTrue = 1e9, loT = 0, iso = false, cut = false, t = 0, nextPull = 60;
    while (t < 420) {
      var ts = e.step(DT); t += DT;
      if (t >= nextPull && ts.tavg_c * 1.8 + 32 < 557) {
        e.applyCommand({ action: 'rod_nudge', group_id: 'control_rods', steps: 10, speed: 'normal' }); nextPull = t + 60;
      }
      var ind = e.getInstruments().pzr_level;
      if (ind < loInd) { loInd = ind; loT = t / 60; }
      if (ts.pzr_level_pct < loTrue) loTrue = ts.pzr_level_pct;
      if (e.eng.cv.letdownIsolated) iso = true;
      if (e.eng.pz.lowLevelCut) cut = true;
    }
    ck('the load-raise limiter: a 10 to 30 MWe dial step, rods following as raise power 4 says, keeps ' +
       'pressurizer level above its 17 % low-level cut',
       loInd > LVL.low_cut_pct && iso === false && cut === false,
       'min indicated ' + loInd.toFixed(2) + ' % (true ' + loTrue.toFixed(2) + ') @' +
       loT.toFixed(2) + ' min, cut at ' + LVL.low_cut_pct + ' %, isolated ' + iso);
  })();

  /* CHECK 2 — THE DIAL AND THE REFERENCE ARE TWO NUMBERS, and the second one walks. Both
   * halves matter: the board's MW box reads `load_cmd_mwe` and must show what the player
   * typed IMMEDIATELY *(OWNER DIRECTIVE, 2026-08-11)*, while the machine walks. The arrival
   * time is the rate, measured rather than asserted from the constant twice. */
  (function () {
    var e = new SH.PWR2Engine({ initial_state: 'low_power' });
    run(e, 20);
    var from = e.eng.tb.load_target_mwe;
    e.applyCommand({ action: 'set_load_target', mwe: 30 });
    e.step(DT);
    var cs1 = e.getControlState();
    var dialImmediate = Math.abs(cs1.load_cmd_mwe - 30) < 1e-9;
    var refStillLow = cs1.load_target_mwe < from + 0.05;
    var t = 0, arrive = null;
    while (t < 900) {
      e.step(DT); t += DT;
      if (arrive === null && e.eng.tb.load_target_mwe >= 30 - 1e-9) arrive = t;
    }
    var want = (30 - from) / DEF_RATE * 60;          /* seconds, at the ruled default */
    ck('the dial lands INSTANTLY on the board (load_cmd_mwe) while the plant\'s reference ' +
       '(load_target_mwe) walks there at the default ' + DEF_RATE + ' MWe/min',
       dialImmediate && refStillLow && arrive !== null && Math.abs(arrive - want) <= 2 * DT + 1e-9,
       'cmd ' + cs1.load_cmd_mwe + ' MWe, reference ' + cs1.load_target_mwe.toFixed(3) +
       ' MWe one step in, arrived at ' + (arrive === null ? 'never' : (arrive / 60).toFixed(3) +
       ' min vs ' + (want / 60).toFixed(3) + ' expected'));
  })();

  /* CHECK 3 — A REDUCTION WALKS (#959, OWNER RULING 2026-12-18: "We are ramping load up so it would
   * make sense to ramp load down. It does feel very abrupt to cut load and it instantly drops.").
   * At the DEFAULT loading rate, `loadRateMweMin()`, computed, never a literal here. From full
   * power, 100 -> 75 MWe with the rods UNTOUCHED (manual, DESIGN_COMPANION 8.36): (a) the board's
   * box shows the dial at once while the reference walks; (b) it arrives at the rate; (c) C-7
   * never arms and the dump stays shut; (d) reactor power settles within 1.5 points of the
   * load-equivalent through the moderator alone — the coupling the one-step cut hid behind a 54 %
   * dump (MEASURED before #959: C-7 armed, power 91.1 % 2.5 min after the cut). */
  (function () {
    var e = new SH.PWR2Engine({});
    run(e, 60);
    var from = e.eng.tb.load_target_mwe, rods0 = e.eng.rodSteps;
    e.applyCommand({ action: 'set_load_target', mwe: 75 });
    e.step(DT);
    var cs1 = e.getControlState();
    var dialImmediate = Math.abs(cs1.load_cmd_mwe - 75) < 1e-9 && cs1.load_target_mwe > from - 0.05;
    var t = DT, arrive = null, armed = false, dumpMax = 0, pLo = 1e9, pHi = -1e9, ts;
    var want = (from - 75) / SH.loadRateMweMin(e.eng) * 60;
    while (t < want + 20 * 60) {
      ts = e.step(DT); t += DT;
      if (arrive === null && e.eng.tb.load_target_mwe <= 75 + 1e-9) arrive = t;
      if (e.eng.dc.c7Armed) armed = true;
      dumpMax = Math.max(dumpMax, ts.steam_dump_valve_pct);
      if (arrive !== null && t > arrive + 5 * 60) { pLo = Math.min(pLo, ts.power_pct); pHi = Math.max(pHi, ts.power_pct); }
    }
    var eq = 75 / RATED * 100;
    ck('a load REDUCTION walks at the default loading rate (' + SH.loadRateMweMin(e.eng) + ' MWe/min): the box shows ' +
       'the dial at once, C-7 never arms, and with rods untouched power settles within 1.5 points of ' +
       'the load-equivalent',
       from > 99 && dialImmediate && arrive !== null && Math.abs(arrive - want) <= 2 * DT + 1e-9 &&
       !armed && dumpMax < 0.5 && e.eng.rodSteps === rods0 &&
       Math.abs(pLo - eq) <= 1.5 && Math.abs(pHi - eq) <= 1.5,
       from.toFixed(1) + ' -> 75 MWe, cmd ' + cs1.load_cmd_mwe + ' / reference ' + cs1.load_target_mwe.toFixed(3) +
       ' one step in; arrived ' + (arrive === null ? 'never' : (arrive / 60).toFixed(3)) + ' min vs ' +
       (want / 60).toFixed(3) + '; C-7 armed ' + armed + ', dump max ' + dumpMax.toFixed(2) +
       ' %; power ' + pLo.toFixed(2) + '-' + pHi.toFixed(2) + ' % from +5 to +20 min vs ' + eq.toFixed(1));
  })();

  /* CHECK 4 — WHOSE NUMBER THE DEFAULT IS. Until 2026-12-28 it was the envelope's sourced 5 %/min, read live, and this
   * check moved the source and required the plant to follow. The default is the owner's 2 now, a house number, so the same
   * probe is turned round: move the sourced number and the untouched box must NOT follow. */
  (function () {
    var was = ENV.ramp_pct_per_min;
    function dflt(rate) { ENV.ramp_pct_per_min = rate; return new SH.PWR2Engine({ initial_state: 'low_power' }).getControlState().load_rate_mwe_min; }
    var a = dflt(2.5), b = dflt(10); ENV.ramp_pct_per_min = was;
    ck('the default RATE is the ruled 2 MWe/min, no longer the envelope\'s number: moving the envelope leaves it, and it is below the envelope\'s ' + was + ' %/min',
       a === DEF_RATE && b === DEF_RATE && DEF_RATE < was / 100 * RATED, 'envelope 2.5 -> ' + a + ', envelope 10 -> ' + b);
  })();

  /* CHECK 5 — THE OPERATOR'S LOAD RATE, AND C-7 (#959, OWNER RULING 2026-12-18: "1. Let's add the
   * load rate setting."). The steam dump's loss-of-load arm is "a ramp load decrease at a rate
   * GREATER THAN 5 %/min" (pwr2_dumpctl, WTSM 11.2) through a 120 s lag whose fixed point IS the
   * ramp rate. (a) The DEFAULT is 2 (5 until 2026-12-28), and the longest cut at a typed 5 (100 MWe to 0) never
   * arms: the signal converges from underneath (MEASURED 4.99977 %/min; pinned between 4.99 and
   * the threshold so a drift either way reds). (b) The setting is honoured both ways: 100 -> 75 at
   * 2 %/min takes 12.5 min and does not arm; at 10 %/min takes 2.5 min and ARMS — the dial can
   * produce the loss-of-load transient again, by breaking the procedure's rate. A raise at 10 walks
   * at 10; and 6 MWe/min, the first whole number over the arm, ARMS on the same cut (MEASURED before
   * the box was free entry: 6 %/min armed). (c) RATE is a typed box in MWe/min (OWNER RULINGS
   * 2026-12-18): a typed 7 stays 7, 5.4 rounds to 5, 1000 clamps to the 200 ceiling, 0 to the 1 floor.
   * (d) UNLOAD, the control valve position limiter's fast path (WAT 05, ML11216A094: "or rapidly
   * via operation of the control valve position limiter"), still zeroes both numbers in ONE step
   * and arms C-7. */
  (function () {
    var thr = globalThis.RD.pwr2.dumpctl.DUMP.c7_ramp_frac_per_min * 100;
    var e1 = new SH.PWR2Engine({});
    run(e1, 60);
    var dflt = e1.getControlState().load_rate_mwe_min;
    e1.applyCommand({ action: 'set_load_rate', mwe_per_min: 5 });
    e1.applyCommand({ action: 'set_load_target', mwe: 0 });
    var armDial = false, t = 0, rateMax = 0;
    while (t < 21 * 60) {
      e1.step(DT); t += DT;
      if (e1.eng.dc.c7Armed) armDial = true;
      rateMax = Math.max(rateMax, -e1.eng.dc.loadRate * 6000);
    }
    function cut(rate, to) {
      var e = new SH.PWR2Engine({});
      run(e, 60);
      e.applyCommand({ action: 'set_load_rate', mwe_per_min: rate });
      e.applyCommand({ action: 'set_load_target', mwe: to });
      var tt = 0, arr = null, arm = false;
      while (tt < 15 * 60) {
        e.step(DT); tt += DT;
        if (arr === null && e.eng.tb.load_target_mwe <= to + 1e-9) arr = tt;
        if (e.eng.dc.c7Armed) arm = true;
        if (arr !== null && tt > arr + 120) break;
      }
      return { arr: arr, arm: arm, cs: e.getControlState().load_rate_mwe_min };
    }
    var c2 = cut(2, 75), c10 = cut(10, 75), c6 = cut(6, 75);
    var eu = new SH.PWR2Engine({ initial_state: '50_percent' });
    run(eu, 20);
    var fromU = eu.eng.tb.load_target_mwe;
    eu.applyCommand({ action: 'set_load_rate', mwe_per_min: 10 });
    eu.applyCommand({ action: 'set_load_target', mwe: fromU + 10 });
    var tu = 0, arrU = null;
    while (tu < 300 && arrU === null) { eu.step(DT); tu += DT; if (eu.eng.tb.load_target_mwe >= fromU + 10 - 1e-9) arrU = tu; }
    var es = new SH.PWR2Engine({});
    es.applyCommand({ action: 'set_load_rate', mwe_per_min: 7 });
    var s7 = es.getControlState().load_rate_mwe_min;
    es.applyCommand({ action: 'set_load_rate', mwe_per_min: 1000 });
    var s1000 = es.getControlState().load_rate_mwe_min;
    es.applyCommand({ action: 'set_load_rate', mwe_per_min: 5.4 });
    var s54 = es.getControlState().load_rate_mwe_min;
    es.applyCommand({ action: 'set_load_rate', mwe_per_min: 0 });
    var s0 = es.getControlState().load_rate_mwe_min;
    var e2 = new SH.PWR2Engine({});
    run(e2, 60);
    e2.applyCommand({ action: 'disconnect_grid' });
    e2.step(DT);
    var immediate = e2.eng.tb.load_target_mwe === 0 && e2.getControlState().load_cmd_mwe === 0;
    var armDisc = false;
    for (var i = 0; i < 120 / DT; i++) { e2.step(DT); if (e2.eng.dc.c7Armed) armDisc = true; }
    var near = function (a, b) { return a !== null && Math.abs(a - b) <= 2 * DT + 1e-9; };
    ck('RATE: default 2 MWe/min, and the longest cut at 5 (the envelope\'s ' + ENV.ramp_pct_per_min + ' % of rated) never arms C-7; ' +
       '2 MWe/min walks and does not arm, 6 and 10 walk and ARM, a raise walks at the setting; typed values round and clamp ' +
       'to [1, 200]; UNLOAD still zeroes both numbers in one step and arms C-7',
       dflt === DEF_RATE &&
       near(c6.arr, 25 / 6 * 60) && c6.arm === true &&
       s54 === 5 && s0 === 1 &&
       armDial === false && rateMax > 4.99 && rateMax < thr &&
       near(c2.arr, 12.5 * 60) && c2.arm === false && c2.cs === 2 &&
       near(c10.arr, 2.5 * 60) && c10.arm === true &&
       near(arrU, 60) && s7 === 7 && s1000 === 200 && armDisc === true && immediate,
       'default ' + dflt + ' | 100->0 at 5: armed ' + armDial + ', peak C-7 signal ' + rateMax.toFixed(5) +
       ' %/min vs > ' + thr.toFixed(4) + ' | 2 MWe/min: ' + (c2.arr === null ? 'never' : (c2.arr / 60).toFixed(2) + ' min') +
       ', armed ' + c2.arm + ' | 10 MWe/min: ' + (c10.arr === null ? 'never' : (c10.arr / 60).toFixed(2) + ' min') +
       ', armed ' + c10.arm + ' | 6 MWe/min: ' + (c6.arr === null ? 'never' : (c6.arr / 60).toFixed(2) + ' min') +
       ', armed ' + c6.arm + ' | raise +10 MWe at 10: ' + (arrU === null ? 'never' : arrU.toFixed(1) + ' s') +
       ' | typed 7 -> ' + s7 + ', 1000 -> ' + s1000 + ', 5.4 -> ' + s54 + ', 0 -> ' + s0 + ' | UNLOAD: armed ' + armDisc + ', both 0 in one step ' + immediate);
  })();

  /* CHECK 5b — THE CONTROL LAYER'S RUNBACK FORM (`set_load_target` with `immediate: true`, the
   * command pwr_control's PWR_RUNBACKS issue) is an AUTOMATIC path and lands whole, both numbers. */
  (function () {
    var e = new SH.PWR2Engine({});
    run(e, 20);
    e.applyCommand({ action: 'set_load_target', mwe: 80, immediate: true });
    e.step(DT);
    /* and a cut dialled on a TRIPPED turbine lands whole (no steam drawn; pwr_shutdown step 2) */
    var et = new SH.PWR2Engine({});
    run(et, 20);
    et.applyCommand({ action: 'trip_turbine' });
    run(et, 2);
    et.applyCommand({ action: 'set_load_target', mwe: 80, immediate: true });   /* the trip itself set it to 0 (2026-12-26), so there is no cut without a new number */
    et.step(DT); var etUp = et.eng.tb.load_target_mwe;
    et.applyCommand({ action: 'set_load_target', mwe: 0 });
    et.step(DT);
    ck('an `immediate` load command (the automatic runback form) is not walked, nor is a cut on a tripped turbine',
       e.eng.tb.load_target_mwe === 80 && e.getControlState().load_cmd_mwe === 80 &&
       et.eng.tb.tripped === true && etUp === 80 && et.eng.tb.load_target_mwe === 0,
       'immediate: reference ' + e.eng.tb.load_target_mwe.toFixed(3) + ', cmd ' + e.getControlState().load_cmd_mwe +
       ' | tripped: reference ' + et.eng.tb.load_target_mwe.toFixed(3) + ' one step after LOAD 0');
  })();

  /* CHECK 5c — A TURBINE TRIP SETS LOAD TO 0 (2026-12-26; US patent 3,934,128, quoted at the engine's line). Both numbers, by hand and by
   * a scram; once per trip, so a number typed while tripped stands; through a save; a save made tripped by an older build gets it too; and
   * the player who resets and latches 120 s after a full power scram stays latched (100 MWe came back whole: tripped again in 5 s).
   * INJECTION by hand (this runner mutates the shell, the line is the engine's): without the `load_target_mwe = 0` line, red on all but the typed number. */
  (function () {
    var both = function (e) { return [e.eng.tb.load_target_mwe, e.getControlState().load_cmd_mwe].map(function (v) { return +v.toFixed(2); }).join('/'); };
    var h = new SH.PWR2Engine({}); run(h, 5); h.applyCommand({ action: 'trip_turbine' }); h.step(DT); h.step(DT); var hand = both(h);
    var old = JSON.parse(JSON.stringify(h.saveState())); delete old.state.tb.refReset; old.state.tb.load_target_mwe = 100; old.state.scalars._loadDialMwe = 100;
    var o = new SH.PWR2Engine({}); o.loadState(old); o.step(DT); var olds = both(o);
    h.applyCommand({ action: 'set_load_rate', mwe_per_min: 200 }); h.applyCommand({ action: 'set_load_target', mwe: 10 }); run(h, 5); var typed = both(h);
    var n = new SH.PWR2Engine({}); n.loadState(JSON.parse(JSON.stringify(h.saveState()))); n.step(DT); var kept = both(n);
    var s = new SH.PWR2Engine({}); run(s, 5); s.applyCommand({ action: 'scram' }); run(s, 120); var scr = both(s);
    s.applyCommand({ action: 'reset_rps' }); run(s, 1); s.applyCommand({ action: 'latch_turbine' }); run(s, 60);
    var tr = function (e) { return e.eng.tb.load_target_mwe; }, w = new SH.PWR2Engine({}); run(w, 5); w.applyCommand({ action: 'scram' }); run(w, 10);
    w.applyCommand({ action: 'set_load_rate', mwe_per_min: 20 }); w.applyCommand({ action: 'set_load_target', mwe: 100 }); run(w, 110); var before = both(w);
    w.applyCommand({ action: 'reset_rps' }); run(w, 1); w.applyCommand({ action: 'latch_turbine' }); w.step(DT); w.step(DT); var first = tr(w); run(w, 60); var minute = tr(w);
    ck('100 typed 110 s before LATCH, Load rate 20, waits: the box keeps it, and the turbine climbs to it from 0 at Load rate after LATCH (it arrived at once: 37 MW)',
       before === '0/100' && first < 0.1 && minute > 19.8 && minute < 20.2 && w.eng.tb.tripped === false,
       'reference/box before LATCH ' + before + ' | reference 2 steps after ' + first.toFixed(3) + ', 60 s after ' + minute.toFixed(2) + ' MW, tripped ' + w.eng.tb.tripped);
    ck('a turbine trip sets LOAD to 0, both numbers, once per trip, also after a scram and in an older save; latched again 120 s after a full power scram the turbine stays latched',
       hand === '0/0' && olds === '0/0' && typed === '0/10' && kept === '0/10' && scr === '0/0' && s.eng.tb.tripped === false,
       'by hand ' + hand + ' | older save ' + olds + ' | typed while tripped ' + typed + ', saved and loaded ' + kept + ' | scram ' + scr + ', 60 s after LATCH tripped ' + s.eng.tb.tripped);
  })();

  /* CHECK 6 — AN AUTOMATIC CUT IS NOT LIMITED, AND IT MOVES THE ASK. The OTdT/OPdT runback
   * (sourced 200 %/min) is the only path in the plant that lowers the reference on its own.
   * Without `syncLoadDial` the limiter would spend the runback walking the load straight back
   * up — the retired plant's `immediate` note: "it moves the ASK as well so the ramp has
   * nothing to undo."  WHITE-BOX on the signal: `_runbackSig` is written from the protection
   * report at the END of every engine step, so a persistent signal is held here by re-asserting
   * it, which is what a standing delta-T approach does. The RELEASE half is the real assertion
   * — after the signal clears the load must STAY DOWN. */
  (function () {
    var e = new SH.PWR2Engine({});
    run(e, 60);
    var from = e.eng.tb.load_target_mwe;
    for (var i = 0; i < 1.5 / DT; i++) { e.eng._runbackSig = true; e.step(DT); }
    var afterRb = e.eng.tb.load_target_mwe;
    var dialFollowed = Math.abs(e.getControlState().load_cmd_mwe - afterRb) < 1e-9;
    run(e, 60);
    var later = e.eng.tb.load_target_mwe;
    ck('the automatic runback is NOT rate-limited and the DIAL follows it down — the load ' +
       'stays where the runback put it instead of walking back up',
       afterRb < from - 4.0 && dialFollowed && Math.abs(later - afterRb) < 1e-9,
       from.toFixed(2) + ' -> ' + afterRb.toFixed(2) + ' MWe in 1.5 s (dial followed ' +
       dialFollowed + '), still ' + later.toFixed(2) + ' MWe a minute later');
  })();

  /* CHECK 7 — the dial ROUND-TRIPS through the save. A restore taken mid-walk must resume the
   * same walk; the file's own bit-exactness bar. An old save carries no dial at all and lands
   * with effective = dialled, which is the pre-limiter state exactly (asserted separately, by
   * deleting the field from the saved blob). */
  (function () {
    var e = new SH.PWR2Engine({ initial_state: 'low_power' });
    run(e, 20);
    e.applyCommand({ action: 'set_load_target', mwe: 30 });
    run(e, 60);                                            /* mid-walk: ~15 MWe */
    var mid = e.eng.tb.load_target_mwe;
    var blob = e.saveState();
    var b = new SH.PWR2Engine({ initial_state: 'low_power' });
    b.loadState(blob);
    run(e, 120); run(b, 120);
    var resumed = b.eng.tb.load_target_mwe === e.eng.tb.load_target_mwe &&
                  b.getControlState().load_cmd_mwe === 30;
    var old = JSON.parse(JSON.stringify(blob));
    delete old.state.scalars._loadDialMwe;
    var c = new SH.PWR2Engine({ initial_state: 'low_power' });
    c.loadState(old);
    c.step(DT); run(c, 60);
    /* and DOWN (#959): a restore taken mid-reduction resumes the same walk, bit for bit */
    var d = new SH.PWR2Engine({});
    run(d, 20);
    d.applyCommand({ action: 'set_load_rate', mwe_per_min: 2 });
    d.applyCommand({ action: 'set_load_target', mwe: 75 });
    run(d, 120);
    var midDown = d.eng.tb.load_target_mwe;
    var dBlob = d.saveState();
    var d2 = new SH.PWR2Engine({});
    d2.loadState(dBlob);
    run(d, 240); run(d2, 240);
    var resumedDown = d2.eng.tb.load_target_mwe === d.eng.tb.load_target_mwe &&
                      d2.getControlState().load_cmd_mwe === 75 &&
                      d2.getControlState().load_rate_mwe_min === 2 &&
                      d2.getTrueState().power_pct === d.getTrueState().power_pct;
    var oldR = JSON.parse(JSON.stringify(dBlob)); delete oldR.state.scalars._loadRateMweMin;
    var d3 = new SH.PWR2Engine({}); d3.loadState(oldR);
    var oldRate = d3.getControlState().load_rate_mwe_min;
    /* an untouched box: this build's save says 2 and loads 2; the same save without the field is an older one, made while the box read 5 */
    var d4 = new SH.PWR2Engine({}), b4 = d4.saveState(), wrote = b4.state.scalars._loadRateMweMin, d5 = new SH.PWR2Engine({}); d5.loadState(b4);
    var newRate = d5.getControlState().load_rate_mwe_min;
    resumed = resumed && resumedDown && midDown > 94 && midDown < 97 && oldRate === 5 && wrote === 2 && newRate === 2;
    ck('the dialled target rides the save (a mid-walk restore resumes the walk, up or down), and a save ' +
       'that predates it lands with effective = dialled',
       mid > 12 && mid < 20 && resumed &&
       Math.abs(c.eng.tb.load_target_mwe - c.getControlState().load_cmd_mwe) < 1e-9 &&
       Math.abs(c.eng.tb.load_target_mwe - mid) < 1e-9,
       'down at 2 MWe/min: saved at ' + midDown.toFixed(3) + ' MWe, resumed exact ' + resumedDown +
       ', a save without the rate loads ' + oldRate + ' MWe/min, an untouched box saves ' + wrote + ' and loads ' + newRate + ' | up: ' +
       'saved at ' + mid.toFixed(3) + ' MWe -> resumed ' + b.eng.tb.load_target_mwe.toFixed(3) +
       ' vs ' + e.eng.tb.load_target_mwe.toFixed(3) + ' | old save parked at ' +
       c.eng.tb.load_target_mwe.toFixed(3) + ' MWe');
  })();
  }

  if (grp('A')) {
  /* ---- THE HEATER CURRENCY (#538) — set and get must speak the same units ------------------
   * The board's percent box is ONE widget: `set` sends power_pct, `get` reads
   * heater_power_pct. When those disagree the control fights its own indication, and its
   * MANUAL button — which captures the readback as the new demand — becomes a ratchet.
   * Shipped: type 40 %, read back 9.2 %, and four MANUAL presses walked 14.45 kW to 0.04 kW.
   * The round trip is asserted at a value that is neither 0 nor 100 on purpose: 100 was the
   * one point that round-tripped correctly, by accident of a `=== 1` special case, and it is
   * exactly the value the pre-existing checks in this suite happened to use. */
  head('THE HEATER CURRENCY  [one widget, one currency — the round trip is the claim]');
  var eHC = new SH.PWR2Engine({});
  for (i = 0; i < 100; i++) eHC.step(0.02);
  eHC.applyCommand({ action: 'set_heater', power_pct: 37 });
  for (i = 0; i < 25; i++) eHC.step(0.02);
  var hc1 = eHC.getControlState().heater_power_pct;
  ck('what the board types is what the board reads back (37 %, not 0 and not 100)',
     Math.abs(hc1 - 37) < 1e-9,
     'set 37 % -> read ' + hc1.toFixed(3) + ' % (shipped: 8.53 %, a 4.34x prop-bank/total split)');
  /* the MANUAL button, reproduced exactly: pwr_board_wiring re-sends the READBACK as demand */
  eHC.applyCommand({ action: 'set_heater', power_pct: eHC.getControlState().heater_power_pct });
  for (i = 0; i < 25; i++) eHC.step(0.02);
  var hc2 = eHC.getControlState().heater_power_pct;
  eHC.applyCommand({ action: 'set_heater', power_pct: eHC.getControlState().heater_power_pct });
  for (i = 0; i < 25; i++) eHC.step(0.02);
  var hc3 = eHC.getControlState().heater_power_pct;
  ck('pressing MANUAL is a FIXED POINT, not a ratchet — the capture cannot walk the bank down',
     Math.abs(hc2 - 37) < 1e-9 && Math.abs(hc3 - 37) < 1e-9,
     '37 -> ' + hc2.toFixed(3) + ' -> ' + hc3.toFixed(3) + ' % (shipped: 37 -> 8.53 -> 1.97)');
  /* the SECOND caller of the same set path — the automation's disengage, whose own hint
   * promises "Manual = both freeze at their current output" */
  var eBL = new SH.PWR2Engine({});
  for (i = 0; i < 200; i++) eBL.step(0.02);
  var blAuto = eBL.getTrueState().pzr_heater_kw;
  eBL.applyCommand({ action: 'set_heater', power_pct: eBL.getControlState().heater_power_pct });
  for (i = 0; i < 100; i++) eBL.step(0.02);
  ck('the AUTO -> MANUAL hand-back is BUMPLESS, which is what pwr_control\'s own hint promises',
     Math.abs(eBL.getTrueState().pzr_heater_kw - blAuto) < 0.5,
     'heaters ' + blAuto.toFixed(3) + ' -> ' + eBL.getTrueState().pzr_heater_kw.toFixed(3) +
     ' kW across the transfer (shipped: 36.400 -> 8.397)');
  /* ⚠ AND THE ROUND TRIP MUST SURVIVE AN UNCOVERED BANK (#573). The two checks above run at
   * program level, where the heater elevation derate is inert — so they would pass against a
   * plant that published DELIVERED power and walked the demand down the moment the bank went
   * partly dry. That is #538 arriving by a new road, and the only probe that can see it is one
   * standing where the derate bites. The level channel is stuck HIGH so the 17 % bistable does
   * not fire and take the heaters out from under the test. */
  var eUC = new SH.PWR2Engine({});
  for (i = 0; i < 100; i++) eUC.step(0.02);
  eUC.applyCommand({ action: 'set_instrument_failure', instrument_id: 'pzr_level',
                     mode: 'stuck', value: 55 });
  /* Drop the TRUE level into the band by scaling the vessel's LIQUID MASS — the shortest path
   * to the state; draining through the CVCS would take plant-minutes and would measure the
   * charging controller instead of the currency. ⚠ NOT by assigning `pz.V_liq`: that is DERIVED
   * from the masses at the end of every step, so the assignment survives one step and the check
   * silently reverts to measuring a covered bank. The wetted fraction is asserted below, not
   * assumed, for exactly that reason. */
  var PZM = globalThis.RD.pwr2.pressurizer, band = PZM.HEATERS;
  var midPct = (band.elev_bot_pct + band.elev_top_pct) / 2;
  eUC.applyCommand({ action: 'set_heater', power_pct: 40 });
  for (i = 0; i < 25; i++) eUC.step(0.02);
  var ratio = midPct / (100 * eUC.eng.pz.V_liq / PZM.GEOM.V_pzr_m3);
  eUC.eng.pz.m_sub *= ratio; eUC.eng.pz.m_sat *= ratio;
  /* ⚠ ADVANCE UNTIL IT ARRIVES, and assert THERE. The state does not hold: taking the liquid
   * out drops RCS pressure, the subcooled loop expands and the vessel refills within a couple
   * of steps (a pressurizer genuinely sitting in the heater band means a genuinely drained
   * RCS — the LOCA regime, far more plant than this seam needs). A fixed step count would rot
   * the moment the propagation delay changed; this fails loudly if it never arrives. */
  var uc1 = null, ucWet = 1;
  for (i = 0; i < 20 && uc1 === null; i++) {
    eUC.step(0.02);
    if (eUC.eng._pzr.heater_wetted_frac < 0.9) {
      ucWet = eUC.eng._pzr.heater_wetted_frac;
      uc1 = eUC.getControlState().heater_power_pct;
    }
  }
  ck('...the bank really does uncover (the premise, MEASURED — the level is derived state)',
     uc1 !== null && ucWet > 0.05 && ucWet < 0.9,
     'wetted ' + ucWet.toFixed(3) + (uc1 === null ? ' — NEVER REACHED' : ''));
  ck('...and the readback is STILL 40 % with the bank part uncovered — the gauge is electrical',
     uc1 !== null && Math.abs(uc1 - 40) < 1e-9,
     'set 40 % -> reads ' + (uc1 === null ? '?' : uc1.toFixed(3)) + ' % at wetted ' +
     ucWet.toFixed(3) + '; publishing DELIVERED power here would read ' +
     (40 * ucWet).toFixed(1) + ' %, and the MANUAL capture would shrink it again every press');
  /* Read here, not from the module-level SHSRC — that is assigned AFTER runSuite returns.
   * COMMENTS ARE STRIPPED FIRST: the fix's own comment names the retired literal, and a scan
   * that cannot tell prose from code would forbid explaining what was fixed. */
  var shCode = fs.readFileSync(path.join(SRC, 'pwr2_shell.js'), 'utf8')
                 .replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
  /* the manual's own documented payload key, which the plant was dropping — the Mode 1
   * pressure-control procedure sends {open:true} and used to get AUTO for it */
  var eSO = new SH.PWR2Engine({});
  for (i = 0; i < 50; i++) eSO.step(0.02);
  eSO.applyCommand({ action: 'set_spray', open: true });
  var soOpen = eSO.getControlState().spray_auto === false;
  eSO.applyCommand({ action: 'set_spray', open: false });
  for (i = 0; i < 5; i++) eSO.step(0.02);
  ck('set_spray reads the {open} key Manuals/03 documents — it does not silently mean AUTO',
     soOpen && eSO.getControlState().spray_auto === false,
     '{open:true} -> manual demand (spray_auto false), {open:false} -> manual zero; shipped: ' +
     'both fell through to null and re-selected AUTO');
  ck('the total bank capacity is DERIVED in code, never a second typed copy of the constants',
     shCode.indexOf('157.8') === -1,
     'the literal 157.8 is prop_kW + backup_kW written down twice — the cadence failure mode');

  /* ---- 2. THE COMMAND PARTITION -------------------------------------------------------------- */
  head('THE PARTITION  [every action in exactly one registry, refusals reasoned]');
  var names = Object.keys(Object.assign({}, SH.MAPPED, SH.REHOMED, SH.REFUSED));
  var doubled = names.filter(function (a) {
    var n = (SH.MAPPED[a] ? 1 : 0) + (SH.REHOMED[a] ? 1 : 0) + (SH.REFUSED[a] !== undefined ? 1 : 0);
    return n > 1;
  });
  ck('every action is in only one registry (' + names.length + ' actions)', doubled.length === 0, doubled.join(', '));
  var thin = Object.keys(SH.REFUSED).filter(function (a) { return SH.REFUSED[a].length < 20; });
  ck('every refusal carries a real reason', thin.length === 0, thin.join(', '));
  var threw = false;
  try { eng.applyCommand({ action: 'set_containment_spray', enabled: true }); }
  catch (e) { threw = /REFUSED/.test(e.message) && e.message.indexOf(SH.REFUSED.set_containment_spray) !== -1; }   // the registry's own reason, not a word from it (#894 rewrote 'unmodeled' to 'modelled but automatic only')
  ck('a REFUSED command THROWS with its reason — never a silent swallow', threw === true, '');
  var threwU = false;
  try { eng.applyCommand({ action: 'no_such_action' }); } catch (e) { threwU = /unknown/.test(e.message); }
  ck('an unknown action throws too', threwU === true, '');

  /* ---- 3. COMMANDS LAND THROUGH THE CLASS ---------------------------------------------------- */
  head('COMMANDS LAND  [the class is a real door, not a shape]');
  /* THE RIDE IS DERIVED, and on this fixture it is the ORIGINAL ride (#624 / #619 item 24).
   * The plant is at 100 MWe here, so `set_load_target 80` is a REDUCTION — and the limiter is
   * raises only, so the reduction lands whole and this check is untouched by the change. It was
   * briefly extended, when the first build limited both directions and the old 40/60 s ride
   * ended MID-MANEUVER at 95 MWe (as did the gauge-lag check below, which compares against a
   * `t80` that was no longer a settled point). The extension is DERIVED rather than typed so
   * that it re-appears on its own if this fixture ever becomes a raise, or if reductions are
   * ever limited: `walkS` is the walk the rate implies and is 0 in both cases here. */
  eng.applyCommand({ action: 'set_load_target', mwe: 80 });
  var gap80 = 80 - eng.eng.tb.load_target_mwe;   /* #959: a reduction walks too, at the loading rate */
  var walk80 = Math.abs(gap80) /
               ((SH.loadRateMweMin(eng.eng) / 100) *
                globalThis.RD.pwr2.turbine.TURB.mwe_rated) * 60;
  var t80 = run(eng, walk80 + (quiet ? 40 : 60));
  ck('set_load_target moves the plant',
     Math.abs(t80.mwe_output - 80) < 2,
     t80.mwe_output.toFixed(1) + ' MWe' +
     ' after a ' + (walk80 / 60).toFixed(1) + ' min ramp');
  /* THE FEED LEVERS (2026-08-21) — refusals retired; the wire proven with one round trip.
   * pct 50 = 0.5 of rated through the old payload shape; re-coupled after so the rest of
   * the suite inherits the AUTO lineup it states. */
  eng.applyCommand({ action: 'set_feed_pump_speed', pct: 50 });
  var tFd = run(eng, 20);
  ck('set_feed_pump_speed lands: manual 50 % delivers ~0.5 and leaves auto',
     eng.eng.fw.auto === false && Math.abs(eng.eng.fw.feed_frac - 0.5) < 0.05,
     'delivered ' + eng.eng.fw.feed_frac.toFixed(3) + ', auto ' + eng.eng.fw.auto);
  eng.applyCommand({ action: 'set_feed_coupled', active: true });
  run(eng, quiet ? 20 : 40);
  ck('set_feed_coupled restores the three-element controller',
     eng.eng.fw.auto === true, '');
  /* THE #408 CURRENCY (2026-08-21) — the CVCS balance-point finding. The shipped B1/B2 forms
   * published kg/s into charging_flow_actual (read as ~343,000 gpm; the CHG FLOW HI
   * annunciator at 8.0e-5 = 36 gpm stood permanently — the finish list's "120 gpm balance")
   * and read the board setter's gpm/450,000 as a 0..1 demand (any dialed setpoint became
   * ~zero flow). The plant physics was RIGHT all along: the settled balance is the
   * sourced-scaled charging 6.7 + seal 5 = letdown 11.7 gpm (#679 corrected the volume
   * basis — was 7.5 + 5 = 12.5). */
  var rdC = eng.getInstruments();
  ck('the CHG FLOW HI annunciator input is CLEAR — a healthy plant cannot reach 36 gpm',
     typeof rdC.charging_flow === 'number' && rdC.charging_flow < 8.0e-5 &&
     rdC.charging_flow > 0,
     'charging_flow ' + (rdC.charging_flow * 450000).toFixed(1) +
     ' gpm against the 36 gpm setpoint (max charging is the sourced-scaled 26.3)');
  eng.applyCommand({ action: 'set_charging_flow', normalized: 20 / 450000 });
  var tCur = run(eng, 30);
  ck('the board charging setter ROUND-TRIPS the currency: 20 gpm dialed = 20 gpm delivered',
     Math.abs(tCur.charging_flow_actual * 450000 - 20) < 1.0 &&
     Math.abs(eng.getControlState().charging_flow_normalized * 450000 - 20) < 1.0,
     'delivered ' + (tCur.charging_flow_actual * 450000).toFixed(1) + ' gpm, setpoint reads ' +
     (eng.getControlState().charging_flow_normalized * 450000).toFixed(1));
  eng.applyCommand({ action: 'set_cvcs_auto', enabled: true });
  run(eng, quiet ? 10 : 20);
  ck('...and the reused gauges FOLLOW the maneuver (a frozen t=0 gauge reads the old point)',
     Math.abs(eng.getInstruments().tavg - t80.tavg_c) < 2.0,
     'ind ' + eng.getInstruments().tavg.toFixed(2) + ' vs true ' + t80.tavg_c.toFixed(2) +
     ' degC after the load change moved Tavg');
  /* THE CIRCULATING-WATER SINK (#591 item 1) — the door built after the owner's playtest found
   * the box did nothing. It is checked HERE, at the shell, because the defect was never in the
   * physics: pwr2_condenser has computed the vacuum from this temperature since it was written,
   * and the action sat in REFUSED carrying the RETIRED plant's reason. So the claim is the WIRE
   * and the CLAMP, and the assertion is the EFFECT (a landed field is the dark-wire shape #540
   * shipped). Measured through this door, hot full power: 50 degF -> 2.400 in Hg, 92 -> 7.442,
   * 93 -> the C-9 removal turbine trip. */
  (function () {
    var cwE = new SH.PWR2Engine({ initial_state: 'hot_full_power' });
    var f2cL = function (f) { return (f - 32) * 5 / 9; };
    var base = run(cwE, 200).condenser_vacuum_kpa;
    cwE.applyCommand({ action: 'set_condenser_cw_temp', c: f2cL(90) });
    var warm = run(cwE, 200).condenser_vacuum_kpa;
    ck('set_condenser_cw_temp MOVES THE VACUUM (not just a landed field)',
       base - warm > 10,
       'design 50 degF ' + base.toFixed(2) + ' kPa -> 90 degF ' + warm.toFixed(2) + ' kPa');
    cwE.applyCommand({ action: 'set_condenser_cw_temp', c: f2cL(500) });
    var CDmod = globalThis.RD.pwr2.condenser;
    ck('...and the shell CLAMPS to the condenser’s own band, never its own copy of it',
       Math.abs(cwE.eng.cd.cw_inlet_c - f2cL(CDmod.COND.cw_max_f)) < 1e-9,
       'asked 500 degF, landed ' + (cwE.eng.cd.cw_inlet_c * 9 / 5 + 32).toFixed(1) + ' degF');
    cwE.applyCommand({ action: 'set_condenser_cw_temp', c: null });
    ck('...and a null payload leaves the sink where it was rather than clamping it to a bound',
       Math.abs(cwE.eng.cd.cw_inlet_c - f2cL(CDmod.COND.cw_max_f)) < 1e-9, '');
    var csCw = cwE.getControlState();
    /* The band must come from the MODULE, never be retyped here or in the board — that is the
     * whole #557 law. It happens to be the same 35-85 degF the retired engine clipped to, and
     * that is not an inherited constant: the ceiling is sourced (Ginna TS Bases B 3.7.8) and the
     * floor is a standing owner directive. So the claim is PROVENANCE, not a different number. */
    ck('the control state publishes the sink AND its band, read from the condenser module',
       Math.abs(csCw.cw_inlet_temp_c - cwE.eng.cd.cw_inlet_c) < 1e-12 &&
       csCw.cw_inlet_range_c && csCw.cw_inlet_range_c.length === 2 &&
       Math.abs(csCw.cw_inlet_range_c[0] - f2cL(CDmod.COND.cw_min_f)) < 1e-9 &&
       Math.abs(csCw.cw_inlet_range_c[1] - f2cL(CDmod.COND.cw_max_f)) < 1e-9,
       'band ' + csCw.cw_inlet_range_c.map(function (c) { return (c * 9 / 5 + 32).toFixed(0); }).join('-') +
       ' degF, taken from pwr2_condenser.COND rather than restated');
    ck('...and `condenser_cw_temp_fixed` is GONE — the flag that darkened the box',
       csCw.condenser_cw_temp_fixed === undefined, '');
  })();
  eng.applyCommand({ action: 'set_instrument_failure', instrument: 'primary_pressure', mode: 'fail_low' });
  var tF = run(eng, 10);
  ck('an instrument failure through the CLASS reaches the internal RPS — the lying channel trips',
     tF.scrammed === true && eng.eng.pt.trip_cause === 'lo_pzr_press',
     'cause ' + eng.eng.pt.trip_cause + ' — the HR1 chain end to end through applyCommand');
  ck('...and getActiveFailures reports it', eng.getActiveFailures().length > 0,
     eng.getActiveFailures().join(', '));
  eng.applyCommand({ action: 'clear_all_failures' });
  ck('clear_all_failures clears the ledger', eng.getActiveFailures().length === 0, '');
  eng.reset();
  var tR = eng.getTrueState();
  ck('reset() is a fresh plant', tR.scrammed === false && tR.sim_time_s < 1,
     't = ' + tR.sim_time_s.toFixed(2) + ' s, scrammed ' + tR.scrammed);
  }

  if (grp('V')) {
  /* ---- THE CONDENSER AIR LEAK THROUGH THE CLASS (#530 critic H1 + L5) ------------------------ */
  head('THE AIR LEAK  [the casualty door, the retired verb, and the save carries the leak]');
  var eAL = new SH.PWR2Engine({});
  run(eAL, 2);
  eAL.applyCommand({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 0.5 });
  var alIn = eAL.eng.airLeak, alRow = eAL.getActiveFailures().indexOf('condenser_air_leak') >= 0;
  eAL.applyCommand({ action: 'clear_failure', failure_id: 'condenser_air_leak' });
  var alOut = eAL.eng.airLeak, alRowOut = eAL.getActiveFailures().indexOf('condenser_air_leak') >= 0;
  ck('the casualty door sets the leak at its severity and the clear seals it (and the row follows)',
     alIn === 0.5 && alRow && alOut === 0 && !alRowOut,
     'inject 0.5 -> ' + alIn + ' (row ' + alRow + '), clear -> ' + alOut + ' (row ' + alRowOut + ')');
  eAL.applyCommand({ action: 'vacuum_decay', severity: 0.3 });
  var vdIn = eAL.eng.airLeak;
  eAL.applyCommand({ action: 'vacuum_decay', severity: 0 });
  ck('the retired vacuum_decay verb routes to the same leak (no longer refused)',
     vdIn === 0.3 && eAL.eng.airLeak === 0, 'vacuum_decay 0.3 -> ' + vdIn + ', 0 -> ' + eAL.eng.airLeak);
  /* H1: the save carries the leak. Inject, ride, save, load into a FRESH engine, ride both the
   * same N steps: the leak survives and the vacuum agrees bit-for-bit. Measured before the fix:
   * airLeak 0 after load, the row gone, 26.51 inHg against 20.20 at +300 s. */
  var eSv = new SH.PWR2Engine({});
  run(eSv, 2);
  eSv.applyCommand({ action: 'inject_failure', failure_id: 'condenser_air_leak', severity: 1 });
  run(eSv, quiet ? 30 : 60);
  var blobAL = JSON.parse(JSON.stringify(eSv.saveState()));
  var eLd = new SH.PWR2Engine({});
  eLd.loadState(blobAL);
  var vA, vB, same = true;
  for (var iv = 0; iv < (quiet ? 500 : 1500); iv++) {
    vA = eSv.step(DT).condenser_vacuum_kpa; vB = eLd.step(DT).condenser_vacuum_kpa;
    if (vA !== vB) same = false;
  }
  ck('a save taken mid-leak carries it: airLeak survives, the row stands, and the vacuum matches ' +
     'bit-for-bit afterwards (#530 critic H1)',
     eLd.eng.airLeak === 1 && eLd.getActiveFailures().indexOf('condenser_air_leak') >= 0 && same,
     'loaded airLeak ' + eLd.eng.airLeak + ', vacuum ' + vA.toFixed(4) + ' vs ' + vB.toFixed(4) + ' kPa');
  }

  if (grp('S')) {
  /* ---- 4. THE SAVE CONTRACT ------------------------------------------------------------------ */
  head('THE SAVE  [pwr2-1.0 only, and the round trip is BIT-EXACT]');
  var eng2 = new SH.PWR2Engine({});
  /* the save fixture settles 700 s — MEASURED, not guessed: at 400 s the plant is still in
   * its startup-dip recovery with the prop ladder RAILED full on truth and indication alike
   * (htr 157.8 kW, err -21 psi), so a mutant that hands the post-load step truth instead of
   * readings moves NOTHING and is blind. At 700 s the ladder is partial (26.9 kW, 2231 psia)
   * — the indicated-vs-truth difference is load-bearing and the same mutant diverges at
   * step 1. A fixture's operating point is part of what a check asserts. */
  run(eng2, 700);
  var refusedOld = false;
  try { eng2.loadState({ schema: 'pwr-1.0', state: {} }); }
  catch (e) { refusedOld = /pwr2-1\.0/.test(e.message) && /fabrication/.test(e.message); }
  ck('a pwr-1.0 save is REFUSED with the D4 §5 reason — inventing node state is fabrication',
     refusedOld === true, '');
  var save = eng2.saveState();
  ck('the save declares its schema and survives JSON (serializability is proven, not hoped)',
     save.schema === 'pwr2-1.0' && JSON.parse(JSON.stringify(save)).schema === 'pwr2-1.0', '');
  var N = quiet ? 250 : 500, A = [], B = [];
  for (var i = 0; i < N; i++) {
    var ta = eng2.step(DT);
    A.push(ta.pressure_mpa + '|' + ta.tavg_c + '|' + ta.pzr_level_pct + '|' +
           eng2.getInstruments().tavg + '|' + eng2.getInstruments().primary_pressure);
  }
  eng2.loadState(save);
  for (i = 0; i < N; i++) {
    var tb = eng2.step(DT);
    B.push(tb.pressure_mpa + '|' + tb.tavg_c + '|' + tb.pzr_level_pct + '|' +
           eng2.getInstruments().tavg + '|' + eng2.getInstruments().primary_pressure);
  }
  var firstDiff = -1;
  for (i = 0; i < N; i++) { if (A[i] !== B[i]) { firstDiff = i; break; } }
  ck('save -> run ' + N + ' steps -> load -> run again: BIT-EXACT, physics AND instruments',
     firstDiff === -1,
     firstDiff === -1 ? 'every sampled field identical over ' + N + ' steps'
                      : 'first divergence at step ' + firstDiff);

  /* ---- THE RESTORE, AS THE SERVICE ACTUALLY DOES IT (#553/#554/#555/#548/#563 item 3) ------
   * Everything above reloads into the SAME instance, at hot_full_power, on a settled fixture.
   * SimulationService._restore does none of those three: it builds a FRESH shell, and a
   * player can start on any of four presets. Five defects lived in that gap, all invisible
   * to a green 77-check gate. Each check below is written against the FRESH-instance,
   * non-hot-full-power path, because that is the path the plant is restored on. */
  head('THE RESTORE  [a FRESH shell, and a preset that is not Hot Full Power]');
  var SET4 = quiet ? 60 : 120;
  var m4 = new SH.PWR2Engine({ initial_state: 'hot_shutdown' });
  run(m4, SET4);
  var s4 = m4.saveState();

  /* #555 — JSON writes a non-finite reading out as null and isFinite(null) is TRUE, so a
   * restored channel read as a hard ZERO that the three-element feed controller's flow element
   * accepted: a standing -0.0750 error that drove the regulating valve shut. The save NAMES
   * the non-finite ids; the load puts the NaN back. Asserted BEFORE any step — the instrument
   * guard re-latches a stray null on the next update, and a check that stepped first would
   * pass over a broken save.
   *
   * THE NaN IS INJECTED, not borrowed from the fixture (re-written 2026-08-27, #539). This
   * check used to lean on Mode 4 carrying a permanently-NaN `steam_flow`, which it did only
   * because that preset's rated_steam was 0 and pwr2_true_state's truthiness guard therefore
   * never published the driver. #539 froze the scale, the driver came back, the preset has no
   * dead channel left — and the check went red on a plant that got BETTER. A regression pin
   * must assert its own mechanism, not depend on some preset happening to be broken. */
  var m4nan = new SH.PWR2Engine({ initial_state: 'hot_shutdown' });
  run(m4nan, quiet ? 30 : 60);
  m4nan.eng.ins.reading.steam_flow = NaN;                /* a channel that lost its driver */
  var sNan = m4nan.saveState();
  var nf = (sNan.state.ins && sNan.state.ins.nonFinite) || [];
  var jsonRT = JSON.parse(JSON.stringify(sNan));         /* the file path, byte for byte */
  var fresh4 = new SH.PWR2Engine({});                    /* what _restore always constructs */
  fresh4.loadState(jsonRT);
  var rSF = fresh4.eng.ins.reading.steam_flow;
  ck('a non-finite reading is NAMED in the save and comes back NaN — not the 0 a JSON null reads as',
     nf.indexOf('steam_flow') >= 0 &&
     jsonRT.state.ins.reading.steam_flow === null &&      /* JSON really did destroy it */
     typeof rSF === 'number' && isNaN(rSF),
     'nonFinite ' + JSON.stringify(nf) + ', JSON carried ' +
     jsonRT.state.ins.reading.steam_flow + ', restored ' + rSF);
  fresh4.loadState(s4);                                  /* back to the plain Mode 4 save */

  /* #563 item 3, RE-STATED BY #862 (2026-12-09). The old check asserted that `M_nominal` DIFFERS
   * by preset and rides the save; that difference WAS #862's defect — six starts, six
   * denominators, each reading 100 %. Both scales are the RATED one now. What survives from the
   * old claim is its player half: a restore must not move the inventory indication. */
  var hfpNominal = new SH.PWR2Engine({}).eng.M_nominal;
  var invBefore = m4.getTrueState().core_inventory_pct;
  var invAfter = fresh4.getTrueState().core_inventory_pct;
  ck('a restore does not move the CORE INVENTORY indication, and wears the rated scales',
     fresh4.eng.rated_steam === s4.state.scalars.rated_steam &&
     fresh4.eng.M_nominal === hfpNominal && Math.abs(invAfter - invBefore) < 0.1,
     'M_nominal ' + fresh4.eng.M_nominal.toFixed(1) + ' kg, rated_steam ' +
     fresh4.eng.rated_steam.toFixed(4) + ', core inventory ' + invBefore.toFixed(3) + ' -> ' +
     invAfter.toFixed(3) + ' %');
  /* #862 — ONE QUANTITY, ONE DENOMINATOR: the percentage over the mass is the same for every
   * start, and the hot-full-power one reads 100. */
  var invICs = ['hot_full_power', '50_percent', 'hot_zero_power', 'hot_shutdown', 'cold_shutdown'];
  var invKgPerPct = invICs.map(function (n) {
    var eI = new SH.PWR2Engine({ initial_state: n });
    return eI.eng.sys.M_total / eI.step(DT).core_inventory_pct;
  });
  ck('CORE INVENTORY has ONE denominator over every start (#862)',
     invKgPerPct.every(function (k) { return Math.abs(k / invKgPerPct[0] - 1) < 1e-3; }) &&
     Math.abs(invKgPerPct[0] - hfpNominal / 100) < 0.5,
     invICs.map(function (n, q) { return n + ' ' + invKgPerPct[q].toFixed(1); }).join(', ') + ' kg per %');
  /* ...and a pre-#862 save, which carries its own boot mass, does not bring it back */
  var old862 = JSON.parse(JSON.stringify(s4));
  old862.state.scalars.M_nominal = 19889.4;
  delete old862.state.sys.M_rated;                         /* nor (#928) the loop's copy of it */
  var m862 = new SH.PWR2Engine({}); m862.loadState(old862);
  ck('...and an old save does not bring its own denominator back, and its loop gets the rated one (#928)',
     m862.eng.M_nominal === hfpNominal && m862.eng.sys.M_rated === hfpNominal,
     m862.eng.M_nominal.toFixed(1) + ' kg');
  /* #929 MIGRATION: a save from before the ring solve carries the half-inventory flag under its old name, cooling its fill
   * rate still owed a node, and no word on who pays the last flows' enthalpy. The flag moves, the debt goes, and the
   * absent word reads as a plain step before, which is what it was. */
  var old929 = JSON.parse(JSON.stringify(s4)); delete old929.state.sys.halfEmpty; delete old929.state.sys.ringPaid;
  old929.state.sys.flowCeiling = true; old929.state.sys.nodes[0].owed_kJ = 52000;
  var m929 = new SH.PWR2Engine({}); m929.loadState(old929);
  var y929 = m929.eng.sys;
  ck('...and a save from before the ring solve keeps its half-empty flag, drops the owed cooling, and runs (#929)',
     y929.halfEmpty === true && y929.flowCeiling === undefined && y929.nodes.every(function (n) { return n.owed_kJ === undefined; }) &&
     !y929.ringPaid && isFinite(m929.step(DT).pressure_mpa) && y929.ringPaid === false, 'a full plant: the flag is off again one step on, ' + y929.halfEmpty);
  /* ...and a save taken while the ring solve is at work goes on to the same ride, bit for bit: a severity 1.0 break,
   * blacked out 2 s later, saved on the first step that solved the ring once the plant is past half empty. The next
   * step may be a plain one, and only `ringPaid` tells it that the flows it reads have been paid for.
   * #946 (2026-12-23): severity 0.7 for 300 s before. The choked break empties the plant slower: at 0.7 the solve first runs
   * at 488 s and on 32 steps of 20 min; at 1.0 it first runs at 338 s and on 412. */
  var f929 = new SH.PWR2Engine({ initial_state: 'hot_full_power' }), n929 = 0, worst929 = 0, plain929 = 0;
  f929.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
  for (i = 0; i < 100; i++) f929.step(DT);
  f929.applyCommand({ action: 'inject_failure', failure_id: 'station_blackout', severity: 1 });
  for (i = 0; i < 30000 && n929 < 3; i++) {
    f929.step(DT);
    if (!f929.eng.sys.ringPaid || !f929.eng.sys.halfEmpty || i < 3000 * (n929 + 1)) continue;
    n929++;
    var b929 = new SH.PWR2Engine({}); b929.loadState(JSON.parse(JSON.stringify(f929.saveState())));
    /* #970 solves every step below half inventory, so no plain step follows a save by itself any more. Both plants are called over
     * half full for the first 50 steps (their rated inventory halved), which is what a refill does: those steps are plain ones. */
    var M929 = f929.eng.sys.M_rated;
    for (var j929 = 0; j929 < 100; j929++, i++) {
      if (j929 === 0 || j929 === 50) f929.eng.sys.M_rated = b929.eng.sys.M_rated = j929 ? M929 : 0.5 * M929;
      f929.step(DT); b929.step(DT);
      if (!f929.eng.sys.ringPaid) plain929++;
      f929.eng.sys.nodes.forEach(function (n, q) { worst929 = Math.max(worst929, Math.abs(n.h - b929.eng.sys.nodes[q].h)); });
      worst929 = Math.max(worst929, Math.abs(f929.eng.sys.P - b929.eng.sys.P));
    }
  }
  ck('...and a save taken while the ring solve is at work rides on to the same plant, bit for bit (#929)',
     n929 === 3 && plain929 > 10 && worst929 === 0, n929 + ' saves, ' + plain929 + ' plain steps after them, worst difference ' + worst929);
  /* 2026-12-28: a 1.12.0 save has no vessel head in its snapshot. Loaded and left paused, it reads what the same plant reads in a new save. f929 is far into a large break. */
  for (i = 0; i < 20000 && !(f929.getTrueState().vessel_head_void_fraction > 0.05); i++) f929.step(DT);   /* #970: the three saves now fall sooner, before the head has steam */
  var oHd = JSON.parse(JSON.stringify(f929.saveState())), wHd = f929.getTrueState(); delete oHd.state.ts.vessel_head_temp_c; delete oHd.state.ts.vessel_head_void_fraction;
  var mHd = new SH.PWR2Engine({}); mHd.loadState(oHd); var gHd = mHd.getTrueState();
  ck('...and a 1.12.0 save of a large break shows the vessel head\'s own water before the first step', wHd.vessel_head_void_fraction > 0.05 && Math.abs(gHd.vessel_head_temp_c - wHd.vessel_head_temp_c) < 1e-6 && Math.abs(gHd.vessel_head_void_fraction - wHd.vessel_head_void_fraction) < 1e-9,
     JSON.stringify([gHd.vessel_head_temp_c, gHd.vessel_head_void_fraction, wHd.vessel_head_temp_c, wHd.vessel_head_void_fraction]));
  /* #864: nor its own RHR exchanger — a pre-#864 save carries 204.08 kW/K, 1.36x today's hardware */
  var old864 = JSON.parse(JSON.stringify(s4)); old864.state.rh.UA = 204.08;
  var m864 = new SH.PWR2Engine({}), ua864 = new SH.PWR2Engine({}).eng.rh.UA; m864.loadState(old864);
  ck('...and an old save does not bring its own RHR exchanger back (#864)', m864.eng.rh.UA === ua864 && ua864 < 160,
     'UA ' + m864.eng.rh.UA + ' kW/K, fresh plant ' + ua864);
  /* #810 MIGRATION: a 1.12.0 save has no `fw.lvlSp`. Saved with main feed off at Hot Standby and AUTO pressed before one step has run,
   * it takes over like a fresh plant (it asked for 55 % flow at once); saved in AUTO it is on the program */
  var a810 = new SH.PWR2Engine({ initial_state: 'hot_zero_power' }); a810.step(DT);
  var o810 = JSON.parse(JSON.stringify(a810.saveState())); delete o810.state.fw.lvlSp;
  var m810 = new SH.PWR2Engine({}), pk810 = 0; m810.loadState(o810); m810.applyCommand({ action: 'set_feed_coupled', active: true });
  for (i = 0; i < Math.round(30 / DT); i++) { m810.step(DT); pk810 = Math.max(pk810, m810.eng.fw.feed_frac); }
  var p810 = new SH.PWR2Engine({}); p810.step(DT); var q810 = JSON.parse(JSON.stringify(p810.saveState())); delete q810.state.fw.lvlSp;
  var r810 = new SH.PWR2Engine({}); r810.loadState(q810);
  ck('...and a 1.12.0 save with main feed off takes AUTO without a shock, pressed before any step; one saved in AUTO is on the program (#810)',
     o810.state.fw.auto === false && m810.eng.fw.auto === true && pk810 < 0.06 && q810.state.fw.auto === true && r810.eng.fw.lvlSp === 65,
     'most feed in 30 s ' + (100 * pk810).toFixed(1) + ' %, set point ' + m810.eng.fw.lvlSp + '; saved in AUTO ' + r810.eng.fw.lvlSp);

  /* the whole restore, end to end: the same save, run forward in both plants. Feed-valve
   * position is IN the sample because it is what the two defects above actually moved. */
  var N4 = quiet ? 250 : 500, A4 = [], B4 = [];
  var m4b = new SH.PWR2Engine({ initial_state: 'hot_shutdown' });
  run(m4b, SET4);
  var s4b = m4b.saveState();
  for (i = 0; i < N4; i++) { var t4a = m4b.step(DT);
    A4.push([t4a.pressure_mpa, t4a.tavg_c, t4a.pzr_level_pct, m4b.eng.fw.valve,
             m4b.getInstruments().sg_level].join('|')); }
  var m4c = new SH.PWR2Engine({});
  m4c.loadState(s4b);
  for (i = 0; i < N4; i++) { var t4b = m4c.step(DT);
    B4.push([t4b.pressure_mpa, t4b.tavg_c, t4b.pzr_level_pct, m4c.eng.fw.valve,
             m4c.getInstruments().sg_level].join('|')); }
  var d4 = -1; for (i = 0; i < N4; i++) { if (A4[i] !== B4[i]) { d4 = i; break; } }
  ck('Mode 4, Hot Shutdown -> save -> load into a FRESH shell -> ' + N4 +
     ' steps: BIT-EXACT, feed valve included',
     d4 === -1,
     d4 === -1 ? 'feed valve ' + (+B4[N4 - 1].split('|')[3]).toFixed(6) + ' both sides'
               : 'first divergence at step ' + d4 + ': ' + A4[d4] + '  vs  ' + B4[d4]);

  /* #548, re-pointed by #872 — the shrink-and-swell filter state must ride the save. The
   * driver is now ONE filter in the engine (`eng.swell`, a band-pass on steam flow) that both
   * the internal channel and the board layer read; #548's defect was a second, unsaved copy.
   * The fixture is a save taken 1.0 s into a scram (the turbine trips with it), where the
   * filter is load-bearing: a settled plant has f_dev == f_rec and cannot tell the builds
   * apart. Measured before #548: 7.4771 points of narrow range HIGH after the restore. */
  var SETP = quiet ? 120 : 300, NP = quiet ? 200 : 400;
  var pa = new SH.PWR2Engine({});
  run(pa, SETP);
  pa.applyCommand({ action: 'scram' });
  run(pa, 1.0);
  var rateAtSave = pa.eng.swell.f_dev - pa.eng.swell.f_rec;
  var pb = new SH.PWR2Engine({});
  pb.loadState(pa.saveState());
  var rateAfterLoad = pb.eng.swell.f_dev - pb.eng.swell.f_rec;   /* HERE — the ride moves both */
  var worstSg = 0, worstAt = 0;
  for (i = 0; i < NP; i++) {
    pa.step(DT); pb.step(DT);
    var errSg = Math.abs(pa.getInstruments().sg_level - pb.getInstruments().sg_level);
    if (errSg > worstSg) { worstSg = errSg; worstAt = (i + 1) * DT; }
  }
  ck('the BOARD layer\'s shrink-and-swell driver survives a restore taken inside a scram',
     Math.abs(rateAfterLoad - rateAtSave) < 1e-9 && worstSg < 0.5,
     'swell f_dev-f_rec ' + rateAtSave.toFixed(4) + ' at the save, ' + rateAfterLoad.toFixed(4) +
     ' after the load; worst sg_level error ' + worstSg.toFixed(6) +
     ' % NR at t+' + worstAt.toFixed(2) + ' s');

  /* THE MIGRATION, asserted rather than asserted-in-prose. Four fields joined pwr2-1.0 in the
   * #534 save-path cluster and each is documented as absent-tolerant; that is a claim, and a
   * claim about a save format is exactly the kind that rots silently — nothing else in the
   * tree reads an old payload. Strip all four and load: it must not throw, the constants must
   * land on the CONSTRUCTOR's values (the pre-fix behaviour, not a zero), and the plant must
   * step. Same shape as the #511 and #515 migrations above, which have no such check. */
  var mg = new SH.PWR2Engine({});
  run(mg, quiet ? 60 : 120);
  var old = mg.saveState();
  delete old.state.shell;
  delete old.state.scalars.swell;      /* #872: a pre-#872 save carries no swell filter */
  delete old.state.ins.nonFinite;
  delete old.state.scalars.rated_steam;
  var mgB = new SH.PWR2Engine({}), mgThrew = '';
  try { mgB.loadState(old); } catch (e) { mgThrew = e.message; }
  var ctorRated = new SH.PWR2Engine({}).eng.rated_steam;
  /* #872: no swell block in the save -> the constructor's filter (primed by its boot step) stands,
   * i.e. a quiet gauge: f_dev == f_rec, shift 0 */
  var mgRate = mgB.eng.swell && Math.abs((mgB.eng.swell.f_dev || 0) - (mgB.eng.swell.f_rec || 0)) < 1e-12 ? 0 : 1;
  var tsMg = mgThrew ? null : run(mgB, 10);
  ck('a PRE-CLUSTER pwr2-1.0 save still loads, on the constructor\'s values',
     !mgThrew && mgB.eng.rated_steam === ctorRated && mgRate === 0 &&
     !!tsMg && isFinite(tsMg.pressure_mpa) && isFinite(mgB.getInstruments().tavg),
     mgThrew ? 'THREW: ' + mgThrew
             : 'rated_steam ' + mgB.eng.rated_steam.toFixed(4) + ', swell filter primes, plant at ' +
               (tsMg.pressure_mpa * 145.038).toFixed(1) + ' psia after 10 s');

  /* #872 critic H1: the OLD save (no swell filter) into a DEFAULT shell. The fresh shell's boot primed its filter at
   * full-power flow; unless loadState empties it, the saved plant's own (lower) flow reads as a rapid flow drop.
   * MEASURED before the fix: gauge 40 % NR under true on a hot_zero_power save, sg_lolo_level trip inside 60 s.
   * Assert the gauge (board AND internal channel) tracks true within 2 % NR (sensor noise alone reads 0.9-1.1 here; the bug was 40) and nothing trips over 60 s. */
  ['hot_zero_power', 'low_power'].forEach(function (ic) {
    var sa = new SH.PWR2Engine({ initial_state: ic });
    run(sa, 60);
    var sv = sa.saveState(); delete sv.state.scalars.swell;
    var sb = new SH.PWR2Engine({}); sb.loadState(sv);
    var worst = 0, worstI = 0, tsb;
    for (var q = 0; q < 3000; q++) {
      tsb = sb.step(0.02);
      worst = Math.max(worst, Math.abs(sb.getInstruments().sg_level - tsb.sg_level_pct));
      worstI = Math.max(worstI, Math.abs(sb.eng.ins.reading.sg_level - tsb.sg_level_pct));
    }
    ck('#872 an OLD save with no swell block (' + ic + ') loads onto a quiet gauge and does not trip',
       worst < 2 && worstI < 2 && !sb.eng.pt.reactor_trip,
       'board gauge vs true worst ' + worst.toFixed(2) + ' % NR, internal ' + worstI.toFixed(2) + ', trip ' + sb.eng.pt.reactor_trip + ' (' + sb.eng.pt.trip_cause + ')');
  });

  /* THE CASUALTY SEATS RIDE THE SAVE (added on the #671 quality pass, 2026-09-18). Every other
   * row `engineActiveFailures` reports is derived from plant state this blob already carries;
   * `rcp_trip` (#671) and `turbine_trip` (#551) are SEATS exactly because the state they stand
   * for is reachable without the casualty, so they had to be saved explicitly and were not.
   * MEASURED on the shipped code before the fix: inject, save, load into a fresh shell ->
   * getActiveFailures() [] for both while `sys.pumpTripped` was still true and the turbine
   * still latched, i.e. a rewind or a service restore silently un-filed a live casualty and
   * left the Failures tab with nothing to clear. Asserted THROUGH the load, not after a ride. */
  var stA = new SH.PWR2Engine({});
  run(stA, quiet ? 30 : 60);
  stA.applyCommand({ action: 'inject_failure', failure_id: 'rcp_trip' });
  stA.applyCommand({ action: 'inject_failure', failure_id: 'turbine_trip' });
  run(stA, 2);
  var stB = new SH.PWR2Engine({});
  stB.loadState(stA.saveState());
  var stAf = stA.getActiveFailures(), stBf = stB.getActiveFailures();
  ck('an injected rcp_trip AND turbine_trip survive a save/load round trip -- the seats are ' +
     'in the blob (#671/#551)',
     stAf.indexOf('rcp_trip') !== -1 && stAf.indexOf('turbine_trip') !== -1 &&
     stBf.indexOf('rcp_trip') !== -1 && stBf.indexOf('turbine_trip') !== -1,
     'before [' + stAf.join(',') + '] -> after [' + stBf.join(',') + ']');
  /* THE MIGRATION half, same shape as the pre-cluster check above: a save written before the
   * seats joined pwr2-1.0 carries neither key and must load onto a plant with no casualty
   * filed, rather than throwing or inventing one. */
  var stOld = stA.saveState();
  delete stOld.state.scalars._rcpTripInjected;
  delete stOld.state.scalars.tbTripFailed;
  var stC = new SH.PWR2Engine({}), stThrew = '';
  try { stC.loadState(stOld); } catch (err) { stThrew = err.message; }
  var stCf = stThrew ? [] : stC.getActiveFailures();
  ck('...and a PRE-SEAT save still loads, with neither casualty filed (the pre-fix state)',
     !stThrew && stCf.indexOf('rcp_trip') === -1 && stCf.indexOf('turbine_trip') === -1,
     stThrew ? 'THREW: ' + stThrew : '[' + stCf.join(',') + ']');

  /* THE LOFW (Loss Of FeedWater) SEAT RIDES THE SAVE TOO (#785, same trap the #671 quality pass
   * caught for rcp_trip/turbine_trip above: `_rcpTripInjected` and `tbTripFailed` were both
   * added as seats and neither was in the pwr2-1.0 save blob at first, so a rewind or a service
   * restore silently un-filed a live casualty). Asserted through the load, plus the migration
   * half. */
  var lwA = new SH.PWR2Engine({});
  run(lwA, quiet ? 30 : 60);
  lwA.applyCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
  run(lwA, 2);
  var lwB = new SH.PWR2Engine({});
  lwB.loadState(lwA.saveState());
  var lwAf = lwA.getActiveFailures(), lwBf = lwB.getActiveFailures();
  ck('an injected loss_of_feedwater survives a save/load round trip -- the seat is in the ' +
     'blob (#785)',
     lwAf.indexOf('loss_of_feedwater') !== -1 && lwBf.indexOf('loss_of_feedwater') !== -1,
     'before [' + lwAf.join(',') + '] -> after [' + lwBf.join(',') + ']');
  var lwOld = lwA.saveState();
  delete lwOld.state.scalars._lofwInjected;
  var lwC = new SH.PWR2Engine({}), lwThrew = '';
  try { lwC.loadState(lwOld); } catch (errLw) { lwThrew = errLw.message; }
  var lwCf = lwThrew ? [] : lwC.getActiveFailures();
  ck('...and a PRE-SEAT save still loads, with no casualty filed (the pre-fix state)',
     !lwThrew && lwCf.indexOf('loss_of_feedwater') === -1,
     lwThrew ? 'THREW: ' + lwThrew : '[' + lwCf.join(',') + ']');

  /* THE AFW (Auxiliary FeedWater) BLOCK SEAT RIDES THE SAVE TOO (#787, same trap #785 and #671
   * caught: a seat added without its save key comes back un-filed while the underlying state
   * is still exactly as injected). Asserted through the load, plus the migration half. */
  var abA = new SH.PWR2Engine({});
  abA.applyCommand({ action: 'inject_failure', failure_id: 'afw_failure' });
  var abB = new SH.PWR2Engine({});
  abB.loadState(abA.saveState());
  var abAf = abA.getActiveFailures(), abBf = abB.getActiveFailures();
  ck('an injected afw_failure survives a save/load round trip -- the seat is in the blob (#787)',
     abAf.indexOf('afw_failure') !== -1 && abBf.indexOf('afw_failure') !== -1,
     'before [' + abAf.join(',') + '] -> after [' + abBf.join(',') + ']');
  var abOld = abA.saveState();
  delete abOld.state.scalars._afwFailureInjected;
  var abC = new SH.PWR2Engine({}), abThrew = '';
  try { abC.loadState(abOld); } catch (errAb) { abThrew = errAb.message; }
  var abCf = abThrew ? [] : abC.getActiveFailures();
  ck('...and a PRE-SEAT save still loads, with no casualty filed (the pre-fix state)',
     !abThrew && abCf.indexOf('afw_failure') === -1,
     abThrew ? 'THREW: ' + abThrew : '[' + abCf.join(',') + ']');

  /* THE CONTAINMENT ESF CLOCKS RIDE THE SAVE (#910). Saved 400 s into a large break, past both
   * sourced response times (28.5 s spray, 44 s fans): the loaded plant must be running both on
   * its first step, and stay bit-exact. Then the half SI masks: with SI reset, nothing
   * re-raises the one-shot fan realign, so a save that drops it loses the fans for good. */
  var cfA = new SH.PWR2Engine({});
  cfA.applyCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
  /* #872: 120 s, was 90. Main feed now chases the trip's indicated shrink, the generators take
   * more heat, and containment reaches the hi-hi spray signal later (spray demand from ~62 s,
   * MEASURED) — at 90 s spray was 0.5 s short of its 28.5 s response, which the check read as
   * the save dropping it. Past both response times again. #946: 400 s, was 120. The choked break builds the building slower
   * (high-high at 357 s here, spray 28.5 s on, MEASURED). */
  run(cfA, 400);
  var cfB = new SH.PWR2Engine({}); cfB.loadState(cfA.saveState());
  var cfDiff = null, cfOff = 0;
  for (var cfi = 0; cfi < 250; cfi++) {
    cfA.step(DT); cfB.step(DT);
    if (!(cfB.eng._fanActive && cfB.eng._sprayActive)) cfOff++;
    if (cfDiff === null && JSON.stringify(cfA.getTrueState()) !== JSON.stringify(cfB.getTrueState())) cfDiff = cfi;
  }
  ck('a save inside a large break keeps containment spray and fans running, bit-exact (#910)',
     cfA.eng._fanActive && cfA.eng._sprayActive && cfOff === 0 && cfDiff === null,
     'steps with either off: ' + cfOff + ' of 250; first differing step ' + cfDiff + '; live spray ' +
     cfA.eng._sprayActive + ' (' + (cfA.eng._spray_t || 0).toFixed(1) + ' s), fans ' + cfA.eng._fanActive);
  cfA.applyCommand({ action: 'set_hpi', active: false });
  run(cfA, 1);
  var cfC = new SH.PWR2Engine({}); cfC.loadState(cfA.saveState());
  run(cfC, 60);
  ck('...and with SI reset before the save, the fans still run after it (#910)',
     cfA.eng.pt.si !== true && cfA.eng._fanActive === true && cfC.eng._fanActive === true,
     'SI ' + cfA.eng.pt.si + ', fans before ' + cfA.eng._fanActive + ', after ' + cfC.eng._fanActive);
  var cfOld = cfA.saveState(), cfThrew = '';
  ['_spray_t', '_fan_t', 'ctmtFanDemand'].forEach(function (k) { delete cfOld.state.scalars[k]; });
  var cfD = new SH.PWR2Engine({});
  try { cfD.loadState(cfOld); run(cfD, 1); } catch (errCf) { cfThrew = errCf.message; }
  ck('...and a save without the clocks still loads and steps', !cfThrew, cfThrew || 'ok');

  /* THE RUNBACK CYCLE LATCH MIGRATES (#907). A pre-#907 save has no `_rbOn`; its `_rbT` only ran
   * while the approach signal stood, so `_rbT > 0` is a cycle mid-window and must resume, and
   * `_rbT` 0 is idle. */
  var rbS = new SH.PWR2Engine({});
  run(rbS, 1);
  var rbMig = [10, 0].map(function (t) {
    var sv = JSON.parse(JSON.stringify(rbS.saveState()));
    delete sv.state.scalars._rbOn; sv.state.scalars._rbT = t;
    var e2 = new SH.PWR2Engine({}); e2.loadState(sv);
    return e2.eng._rbOn;
  });
  ck('a pre-#907 save migrates the runback cycle: _rbT 10 resumes it, _rbT 0 lands idle (#907)',
     rbMig[0] === true && rbMig[1] === false, '_rbT 10 -> ' + rbMig[0] + ', _rbT 0 -> ' + rbMig[1]);

  /* 2026-12-27: a save from before the flow past the taps was its own state. Cooldown running, pump off: the ring's 4 % is
   * the cooldown system's water, so 0. At power: the loop's own flow. The gauge is a number on the first step. */
  var tapMig = ['cold_shutdown', 'hot_full_power'].map(function (ic) {
    var e1 = new SH.PWR2Engine({ initial_state: ic }); for (var i = 0; i < 100; i++) e1.step(0.02);
    var sv = JSON.parse(JSON.stringify(e1.saveState())); delete sv.state.sys.mdot_tap; delete sv.state.sys.h_tap_credit;
    var e2 = new SH.PWR2Engine({}); e2.loadState(sv); return e2.step(0.02).rcs_flow_dp_pct;
  });
  ck('a save without the flow at the taps loads: 0 beside the cooldown system, the loop flow at power (2026-12-27)',
     tapMig[0] < 0.1 && tapMig[1] > 98 && tapMig[1] < 102, tapMig.join(' / '));

  /* #544: a PRE-AIR-LEDGER save carries the containment ledger water-only under its old name.
   * Hand-build that shape (the rename makes it detectable), load, and require the SAME
   * containment temperature on the next step — the migration reconstructs the total at the
   * saved T, so continuity is exact, not approximate. Without the air term the migrated
   * plant re-solves ~90 degF hot on a mid-blowdown state. */
  var cg = new SH.PWR2Engine({});
  cg.applyCommand({ action: 'inject_failure', failure_id: 'primary_leak', severity: 0.5 });
  run(cg, quiet ? 30 : 60);
  var cgSave = cg.saveState();
  var cgT0 = cg.getTrueState().containment_temp_c;
  var cgCt = cgSave.state.ctm;
  cgCt.U_water_kJ = cgCt.U_total_kJ -
                    cgCt.m_air * 0.718 * (cgCt.T_c + 273.15);  /* the old water-only ledger */
  delete cgCt.U_total_kJ;
  var cgB = new SH.PWR2Engine({});
  cgB.loadState(cgSave);
  var cgT1 = cgB.step(DT).containment_temp_c;
  ck('a PRE-AIR-LEDGER containment save migrates onto the SAME temperature',
     Math.abs(cgT1 - cgT0) < 0.5 && cgB.eng.ctm.U_total_kJ !== undefined &&
     cgB.eng.ctm.U_water_kJ === undefined,
     'saved ' + (cgT0 * 9 / 5 + 32).toFixed(1) + ' degF, migrated re-solves ' +
     (cgT1 * 9 / 5 + 32).toFixed(1) + ' degF (air term dropped: ~+90 degF)');
  }

  if (grp('U')) {
  /* ---- 5. THE SEED IS LIVE (#769) -------------------------------------------------------------
   * `engine.seed` used to be a silent `undefined` — the seed reached the instrument
   * constructor (`new RD.PWRInstruments(cfg, opts.seed)`) and was never stored on the engine.
   * A harness that read or set `engine.seed` directly (rather than seeding through
   * `new SimulationService({seed})`) silently measured ONE noise stream no matter how many
   * "different seeds" it thought it was running — a dead input whose failure mode is a
   * believable, PERFECTLY REPRODUCIBLE number (the #555 plausible-zero class). This is the
   * assertion that would have caught it. */
  head('THE SEED IS LIVE  [engine.seed is not a silent undefined, and it drives the PRNG]');
  var su42a = new SH.PWR2Engine({ seed: 42 });
  var su42b = new SH.PWR2Engine({ seed: 42 });
  var su7 = new SH.PWR2Engine({ seed: 7 });
  var suSecs = quiet ? 20 : 40;
  run(su42a, suSecs); run(su42b, suSecs); run(su7, suSecs);
  var p42a = su42a.getInstruments().primary_pressure;
  var p42b = su42b.getInstruments().primary_pressure;
  var p7 = su7.getInstruments().primary_pressure;
  ck('two engines at the SAME initial condition, DIFFERENT seeds, read DIFFERENT on a ' +
     'noise-carrying instrument',
     p42a !== p7,
     'seed 42: ' + p42a.toFixed(6) + ' MPa, seed 7: ' + p7.toFixed(6) + ' MPa');
  ck('the SAME seed reproduces BIT-EXACTLY across two independently constructed engines',
     p42a === p42b,
     'seed 42, two instances: ' + p42a.toFixed(6) + ' MPa both');
  ck('engine.seed is a NUMBER and equals instruments.seed -- the assertion that would have ' +
     'caught #769',
     typeof su42a.seed === 'number' && su42a.seed === su42a.instruments.seed &&
     typeof su7.seed === 'number' && su7.seed === su7.instruments.seed,
     'seed 42 -> engine.seed ' + su42a.seed + ', seed 7 -> engine.seed ' + su7.seed);
  /* a falsy seed (0) falls through PWRInstruments' own `(seed >>> 0) || 0x9E3779B9` default
   * (pwr_instruments.js:117, untouched by this fix) -- engine.seed must reflect that EFFECTIVE
   * value, not the raw 0 that was asked for, or it would be a second, differently-wrong number. */
  var suZero = new SH.PWR2Engine({ seed: 0 });
  ck('a seed of 0 reads back as the EFFECTIVE (defaulted) seed, not the raw 0 asked for',
     suZero.seed === 0x9E3779B9 && suZero.seed === suZero.instruments.seed,
     'engine.seed ' + suZero.seed + ' (0x9E3779B9 = ' + 0x9E3779B9 + ')');
  /* the two paths besides the constructor that touch instruments.seed: reset() reconstructs
   * the instruments, loadState() calls instruments.load(). Either can leave engine.seed a
   * STALE second copy -- the exact defect class CLAUDE.md's standing list warns about. */
  var suR = new SH.PWR2Engine({ seed: 123 });
  var seedBeforeReset = suR.seed;
  suR._opts.seed = 456;   /* white-box: prove reset() re-reads the CURRENT opts, not a stale
                            * copy carried from construction -- reset() always uses the SAME
                            * seed in normal play, which is exactly why a plain before/after
                            * comparison at the unchanged seed cannot tell a synced copy from a
                            * stale one */
  suR.reset();
  ck('reset() keeps engine.seed in sync with the freshly reconstructed instruments (not a ' +
     'stale copy from construction)',
     suR.seed === suR.instruments.seed && suR.seed !== seedBeforeReset,
     'engine.seed ' + seedBeforeReset + ' (seed 123) before, ' + suR.seed +
     ' (seed 456) after reset()');
  var suS = new SH.PWR2Engine({ seed: 321 });
  run(suS, quiet ? 10 : 20);
  var suL = new SH.PWR2Engine({ seed: 999 });   /* a DIFFERENT seed, so load must overwrite it */
  suL.loadState(suS.saveState());
  ck('loadState() keeps engine.seed in sync with the RESTORED instruments, not the pre-load seed',
     suL.seed === suL.instruments.seed && suL.seed === suS.seed,
     'pre-load seed 999, post-load engine.seed ' + suL.seed + ' (source engine\'s seed ' +
     suS.seed + ')');
  }

  if (grp('N')) {
  /* ---- 4n. THE STARTUP-RATE ANNUNCIATOR REACHES PWR2 (#661) ----------------------------------
   * *(OWNER RULING, 2026-09-08: "B — leave the trip declared absent; build a 1 DPM startup-rate
   * ALARM")* — and the ruling's "build" half was ruled on a FALSE PREMISE. `sur_high` (SUR HI,
   * 1.0 DPM, caution — `pwr_control.js`, moved 2.0 -> 1.0 at #134) already existed and already
   * fired on this plant. The #661 measurement pass that produced the premise logged the ENGINE's
   * protection, permissive and rod-stop flags and never once read the control layer's
   * annunciators, so it reported an "81-second unwarned window" that the plant does not have.
   *
   * WHY THAT WAS POSSIBLE, and what this block fixes: NOTHING ASSERTED IT. The row rides onto
   * PWR2 BY REFERENCE — `getProtectionConfig` does `Object.assign({}, base, …)` and never names
   * `alarms` — so the whole pwr annunciator table is on this plant by a convention that no check
   * had ever exercised. That is the #644 audit shape and the standing trap in CLAUDE.md: a claim
   * about what is BUILT is an unmeasured claim, and here the claim went wrong in the OTHER
   * direction — a working feature reported as absent, with an owner ruling issued on top of it.
   *
   * MEASURED FIRST (2026-09-08, this exact fixture — shell + kernel, DT 0.02, `hot_zero_power`,
   * 60 s settle, `rod_start` normal speed). ONE internally-consistent ride, one layer:
   *
   *     365.24 s   true startup rate reaches 1.0 decades per minute
   *     367.06 s   INDICATED startup rate reaches 1.0 (the channel's own tau = 2 s lag)
   *     367.06 s   `sur_high` clear -> active_unacknowledged   <-- the SAME sample
   *     396.80 s   `sr_high_flux` (5e4 counts per second) annunciates
   *     442.48 s   intermediate-range high-flux ROD STOP, 20 % current equivalent
   *     444.32 s   reactor trip, intermediate-range high flux, 25 %
   *
   * THOSE SIX TIMES ARE HISTORY, NOT THE PLANT (#665, 2026-09-18). `950fbad2` (#668) moved
   * `ROD_SPEEDS.normal` 0.702 -> 0.800 steps/s at 22:13 THAT SAME NIGHT and every time above
   * scaled with it; restoring the old constant reproduces all six to the digit, which is how the
   * drift was identified rather than guessed. The table is kept because it is what the #661 and
   * #665 threads quote — DO NOT cite it as current. This block's ASSERTIONS never typed any of
   * it (they read the row and the plant), so they went green through the whole drift; today the
   * note prints **325.10 s true / 326.76 s indicated**, MEASURED. The remaining three events at
   * THIS layer were not re-measured — `Diagnostic/PWR2_HARNESS_RECONCILIATION_2026-09-18.md`
   * carries the full current timeline and says which layer each figure came from.
   *
   * The annunciator is 1.66 s behind TRUTH (was 1.82 s at the old drive speed) and 0.00 s behind
   * its own INSTRUMENT, which is HR1 working exactly as written: the alarm reads the indicated
   * channel, so its whole delay is the meter's.
   *
   * THE THREE HARNESSES ARE NOW RECONCILED (#665) — the note that stood here calling them
   * "unreconciled" is retired. They were never measuring a different plant; they were reporting
   * a different CLOCK. The ~60 s was the REFERENCE POINT (#661's ride reported relative to
   * `rod_start`, this block and the alarm probe report absolute engine simTime — all three
   * settled 60 s), and the residual ~4.5 s was a TICK-COUNTED clock: that ride assumed
   * "50 steps per tick = 1.000 s", but `SimulationService` halves `broadcastMs` to 50 ms during
   * an active transient, so a tick buys 0.5 s once the plant goes transient. 55.5 = 60 - 4.5.
   * The LAYER carried 0.44 s of it and the SEED 0.20 s, so this block quoting its own layer was
   * right, and was never the thing that differed.
   *
   * THIS FIXTURE PASSES NO SEED (#774) — `new SH.PWR2Engine({initial_state})` below has no
   * `seed:` key, so it rides `PWRInstruments`'s default `0x9E3779B9`, NOT the `0x1234` the #665
   * thread's fixture description claims. Measured worth on these events: 0.20 s indicated,
   * 0.00 s on truth, the rod stop and the trip.
   *
   * THE SETPOINT IS READ OFF THE ROW, NEVER TYPED. A hard 1.0 here would silently desynchronise
   * from a retuned table and then assert a timing relationship between two different numbers.
   * The sourced value (1.0 decades per minute, Westinghouse Technology Systems Manual sec 2.1,
   * ML11223A207, via #220 claim 7) is pinned where setpoint values belong — the manual's own
   * table, gated by `run_manual_setpoints`.
   *
   * IT IS A `caution` AND THAT IS A CLAIM, not a label: since #655 only `critical` and `warning`
   * arrivals drop the clock (`simulation_service.js` ALARM_DROP_PRIORITIES), so this alarm
   * warns a player walking a startup at speed WITHOUT yanking them out of WARP for a rate they
   * were deliberately building. Promote it and every startup at 600x stops dead at 326.76 s. */
  head('SUR HI ON PWR2  [#661: the 1 DPM caution the ruling asked to be BUILT was already here]');
  (function () {
    var eN = new SH.PWR2Engine({ initial_state: 'hot_zero_power' });
    var pcN = eN.getProtectionConfig();
    var layN = new (globalThis.RD.ControlLayer)(eN, pcN);
    var rowN = (pcN.alarms || []).filter(function (a) { return a.id === 'sur_high'; })[0] || null;
    function stN(id) {
      var a = layN.getAlarms().filter(function (x) { return x.id === id; })[0];
      return a ? a.state : 'MISSING';
    }
    var tN = 0;
    function tickN() { var o = eN.step(DT); layN.evaluate(eN.getInstruments(), DT); tN += DT; return o; }
    for (var i = 0; i < Math.round(60 / DT); i++) tickN();          /* settle */
    /* THE DARK-WIRE TEST (the #540 class). A row whose `instrument` names a channel this plant
     * never publishes reads `undefined > setpoint` — false for ever — and is indistinguishable
     * from a healthy quiet annunciator. `typeof` first because `isFinite(null)` is TRUE (#555). */
    var vN = rowN ? eN.getInstruments()[rowN.instrument] : undefined;
    ck('the SUR HI row reaches PWR2 on a channel this plant really publishes, and it is a ' +
       'CAUTION — so it warns without dropping the clock out of WARP (#655: only critical and ' +
       'warning arrivals do)',
       !!rowN && rowN.direction === 'high' && typeof rowN.setpoint === 'number' &&
       rowN.priority === 'caution' && typeof vN === 'number' && isFinite(vN),
       rowN ? rowN.instrument + ' = ' + (typeof vN === 'number' ? vN.toFixed(3) : String(vN)) +
              ' DPM at settle, setpoint ' + rowN.setpoint + ', ' + rowN.priority
            : 'NO sur_high ROW — the pwr alarm table did not reach this plant');
    ck('a settled hot zero power plant does NOT sit on its own startup-rate caution',
       stN('sur_high') === 'clear', 'sur_high = ' + stN('sur_high'));
    /* Drive the bank out and STOP 10 s past the arrival. The trip is 77 s further on and is a
     * different claim (`pwr2_protection`'s own gates own it) — riding to it would triple the
     * cost of this block to assert nothing it asserts. */
    eN.applyCommand({ action: 'rod_start', direction: 1, speed: 'normal' });
    var tCrossN = null, tAlarmN = null, surAtN = null;
    while (tN < 460 && tAlarmN === null) {
      var tsN = tickN();
      if (tCrossN === null && rowN && tsN.startup_rate_dpm >= rowN.setpoint) tCrossN = tN;
      if (stN('sur_high') !== 'clear') { tAlarmN = tN; surAtN = tsN.startup_rate_dpm; }
    }
    for (i = 0; i < Math.round(10 / DT); i++) tickN();
    ck('SUR HI ANNUNCIATES on the runaway withdrawal — active_unacknowledged within 5 s of the ' +
       'published startup rate crossing the ROW\'S OWN setpoint (measured 1.82 s: the meter\'s ' +
       'tau, nothing else)',
       tCrossN !== null && tAlarmN !== null && tAlarmN >= tCrossN &&
       (tAlarmN - tCrossN) <= 5.0 && stN('sur_high') === 'active_unacknowledged',
       (tCrossN === null ? 'the published rate NEVER crossed the setpoint' :
        'crossed ' + rowN.setpoint + ' DPM at ' + tCrossN.toFixed(2) + ' s, alarm ' +
        (tAlarmN === null ? 'NEVER (dark wire)' : 'at ' + tAlarmN.toFixed(2) + ' s (+' +
         (tAlarmN - tCrossN).toFixed(2) + ' s, SUR ' + surAtN.toFixed(2) + ' DPM)')));
  })();
  }

  if (grp('O')) {
  /* ---- 4o. THE CONTINUOUS-WITHDRAWAL CASUALTY RUNS AT A SPEED THE DRIVE HAS (#662) -----------
   * The row shipped at #507 wave 6 driving `severity x (24/912) x max_steps` — the retired
   * engine's 24 fine-steps/s ceiling read as a FRACTION OF TRAVEL and re-expressed on this bank.
   * On 627 steps that is 8.25 steps/s at severity 0.5: **495 steps/min, 6.9x the sourced 72 and
   * 7.8x this plant's own fast drive**, and 990 steps/min at severity 1.0.
   *
   * SOURCED, and the source states the casualty's rate in its own initiating-event line. NRC
   * HRTD "Westinghouse Technology Advanced Transients" (ML11216A094) Transient 5.22, *Fast Rod
   * Withdrawal, 45% Load*: *"Initiating Event: Rod control system controller failure withdraws
   * bank D rods at 72 steps/min"* — and Transient 5.23, *Fast Rod Withdrawal From Source Range*,
   * word for word the same. 72 steps/min is the rod speed program's MAXIMUM (Westinghouse
   * Technology Systems Manual section 8.1, ML11223A252: minimum 8 steps/min, proportional
   * 32 steps/min/degF, *"a maximum rod speed of 72 steps/min… based upon… the physical
   * limitations of the rod drive mechanism, with the latter being the limiting factor"*).
   *
   * ⚠ NOT the accident analysis's rate. Ginna UFSAR chapter 15 (ML20339A101) section 15.4.1.3.3
   * item D assumes 75 pcm/sec and says in the same sentence that it is *"greater than that for
   * the simultaneous withdrawal of the combination of the two control banks having the greatest
   * combined worth at maximum speed"*. A bounding conservatism is not a drive speed.
   *
   * WHAT THE OLD RATE DID TO THE RIDE, measured on this fixture (severity 1.0, hot zero power,
   * 60 s settle): power 368 %, peak startup rate 897 decades per minute, and the reactor tripped
   * on **P-9, the turbine trip** — both flux trips asserted at the same instant but their 0.5 s
   * analysis delays had not elapsed. That is a step reactivity insertion. AFTER: the
   * intermediate-range high-flux ROD STOP at 259 s, the intermediate-range high-flux TRIP at
   * 260 s, peak 32.5 % and 26.0 decades per minute — the startup net catching a runaway, which
   * is the thing this casualty exists to demonstrate.
   *
   * THE BAND IS READ OFF `ROD_SPEEDS`, NEVER TYPED, in the code and here: severity runs the
   * drive linearly slow -> fast, so severity 1.0 IS the plant's own maximum. Continuous rather
   * than three-position because the real speed programmer is continuous (8 -> 32/degF -> 72) and
   * a failed controller can sit anywhere on it; the three-position selector is the OPERATOR's,
   * and it is not what fails here. */
  head('THE RUNAWAY\'S RATE  [#662: a drive fault runs at a speed the drive has]');
  (function () {
    var RS = globalThis.RD.pwr2.engine.ROD_SPEEDS;
    var eO = new SH.PWR2Engine({ initial_state: 'hot_zero_power' });
    var i, tO = 0;
    for (i = 0; i < Math.round(60 / DT); i++) { eO.step(DT); tO += DT; }
    /* the rate the SHELL plants on the engine, per severity. Not a tautology against
     * runawayRodSpeed: the shell is free to plant anything, and for three weeks it did. */
    function rateAt(sev) {
      eO.applyCommand({ action: 'inject_failure', failure_id: 'continuous_rod_withdrawal',
                        severity: sev });
      var r = eO.eng.runaway ? eO.eng.runaway.rate : null;
      eO.applyCommand({ action: 'clear_failure', failure_id: 'continuous_rod_withdrawal' });
      return r;
    }
    var r0 = rateAt(0), rH = rateAt(0.5), r1 = rateAt(1);
    ck('the injected rate is a speed on the plant\'s OWN drive band — severity 0 is the slow ' +
       'drive, 1.0 is the fast drive (the sourced accident\'s "maximum speed"), and nothing ' +
       'lands outside it (was 8.25 steps/s at severity 0.5, 7.8x the fast drive)',
       r0 !== null && r1 !== null && rH !== null &&
       Math.abs(r0 - RS.slow) < 1e-9 && Math.abs(r1 - RS.fast) < 1e-9 &&
       rH > RS.slow && rH < RS.fast,
       'sev 0 / 0.5 / 1.0 = ' + (r0 * 60).toFixed(2) + ' / ' + (rH * 60).toFixed(2) + ' / ' +
       (r1 * 60).toFixed(2) + ' steps/min, against a drive band of ' +
       (RS.slow * 60).toFixed(2) + '-' + (RS.fast * 60).toFixed(2));
    /* THE SLIDER LABEL IS A CLAIM (the #580 Break Size trap). The shared row's meta is the
     * RETIRED plant's fine-step currency — "Withdrawal Rate, steps/s, 0-24, default 12" — so
     * the Failures tab promised 12 steps/s at the default slider while the engine drove 8.25,
     * against a drive whose whole maximum was then 1.053 (1.2 since #668). The UI renders `min + severity x (max-min)`
     * (app.js:6972), which must BE the delivered rate, and both ends are read off ROD_SPEEDS. */
    var mO = eO.getProtectionConfig().failures.continuous_rod_withdrawal.severity_meta;
    var labelAt = function (sev) { return mO.min + sev * (mO.max - mO.min); };
    ck('the Failures-tab slider is labelled in the DRIVE\'S units and its arithmetic lands on ' +
       'the delivered rate at every severity (was "0-24 steps/s", the retired plant\'s ' +
       '912-fine-step currency, promising 12 steps/s where the plant drove 8.25)',
       !!mO && mO.unit === 'steps/min' &&
       Math.abs(mO.min - RS.slow * 60) < 0.05 && Math.abs(mO.max - RS.fast * 60) < 0.05 &&
       Math.abs(labelAt(0) - r0 * 60) < 0.1 && Math.abs(labelAt(0.5) - rH * 60) < 0.1 &&
       Math.abs(labelAt(1) - r1 * 60) < 0.1,
       mO ? '"' + mO.label + '" ' + mO.min + '-' + mO.max + ' ' + mO.unit + ', default ' +
            mO.default + '; label(0.5) = ' + labelAt(0.5).toFixed(2) + ' vs delivered ' +
            (rH * 60).toFixed(2) : 'NO severity_meta');
    /* THE RIDE — severity 1.0, the sourced accident's maximum speed. The first 20 s is the
     * DARK-WIRE half: a rate can be planted and not delivered (#540's class), so the travel is
     * measured against the DERIVATION rather than against whatever was planted. */
    var stO = eO.eng.rodSteps;
    eO.applyCommand({ action: 'inject_failure', failure_id: 'continuous_rod_withdrawal',
                      severity: 1.0 });
    for (i = 0; i < Math.round(20 / DT); i++) { eO.step(DT); tO += DT; }
    var travO = eO.eng.rodSteps - stO;
    ck('...and the bank really travels at it — 20 s of drive fault against the derived rate, ' +
       'on a fixture with travel left in it (the group-G fixture rails and cannot see this)',
       Math.abs(travO - RS.fast * 20) < 0.2 * RS.fast,
       travO.toFixed(2) + ' steps in 20 s, expected ' + (RS.fast * 20).toFixed(2));
    /* ...continued to the trip. The claim is the TRIP CAUSE and the peak, not a timestamp:
     * this is the difference between a withdrawal accident and a step insertion. */
    /* THE OPERATOR TAKES THE P-6 BLOCK (OWNER RULING 2026-09-26, "B"). This ride tests the
     * INTERMEDIATE/POWER-RANGE net, and since the source-range trip exists an UNBLOCKED ride
     * never reaches it: measured on this fixture, it trips on `sr_high_flux` at 267.1 s with
     * peak power 0.0 % and no rod stop — the plant catching it one rung lower, which is the new
     * trip working (run_pwr2_protection holds that half). So the fixture states the lineup a
     * startup operator has, blocking at P-6 the moment the permissive allows. HR10: this is a
     * FIXTURE change, not a refit of the claim — the assertions below are untouched. */
    var srBlockedAtO = null;
    var peakPO = 0, peakSO = 0, stopO = null, tripO = null, causeO = null;
    while (tO < 900 && tripO === null) {
      if (srBlockedAtO === null && eO.eng.rpsReport && eO.eng.rpsReport.p6_met === true) {
        eO.applyCommand({ action: 'set_trip_block', trip_id: 'sr_high', blocked: true });
        srBlockedAtO = tO;
      }
      var tsO = eO.step(DT); tO += DT;
      if (tsO.power_pct > peakPO) peakPO = tsO.power_pct;
      if ((tsO.startup_rate_dpm || 0) > peakSO) peakSO = tsO.startup_rate_dpm;
      if (stopO === null && eO.eng._rodStopSig) stopO = tO;
      if (eO.eng.pt.reactor_trip) { tripO = tO; causeO = eO.eng.pt.trip_cause; }
    }
    ck('THE STARTUP NET CATCHES IT: the rod stop asserts, then a FLUX channel trips the ' +
       'reactor at a plant power the net can hold (re-measured at #668 on the sourced 72 ' +
       'steps/min, on this clock, which counts the 60 s settle: rod stop 288.8 s, ' +
       'intermediate-range high-flux trip 289.5 s, peak 34.9 %, peak 30.8 DPM — it was ' +
       '319.3 / 320.3 s, 32.5 %, 26.0 DPM at the pre-#668 63.18 steps/min). The pre-#662 rate ' +
       'tripped on P-9 TURBINE TRIP at 368 % — the flux ' +
       'trips asserted but their 0.5 s analysis delays had not elapsed',
       stopO !== null && tripO !== null && causeO === 'ir_high_flux' &&
       stopO < tripO && peakPO < 50,
       'SR blocked at ' + (srBlockedAtO === null ? 'NEVER' : srBlockedAtO.toFixed(1) + ' s') + ', ' +
       'rod stop ' + (stopO === null ? 'NEVER' : stopO.toFixed(1) + ' s') + ', trip ' +
       (tripO === null ? 'NEVER in 900 s' : tripO.toFixed(1) + ' s on ' + causeO) +
       ', peak ' + peakPO.toFixed(1) + ' %, peak startup rate ' + peakSO.toFixed(1) + ' DPM');
  })();
  }

  if (grp('P6')) {
  /* ---- THE P-6 SOURCE-RANGE BLOCK AT POWER (rc8f, 2026-09-27; OWNER RULING 2026-09-26 "B") ------
   * Three defects a reviewer MEASURED on the rc8 candidate, each re-measured here before the fix:
   *   1. the SR row never warned: blocked at power it read {asserted:false}, and one release
   *      tripped the reactor on sr_high_flux 0.52 s later — the de-energized SR cannot report its
   *      own would-trip, so the shell now derives it off the INTERMEDIATE range;
   *   2. one failed IR channel (fail low / dead) at Hot Full Power revoked the block and tripped
   *      the reactor 0.54 s later;
   *   3. an old-shape save (no `blockSR`) loaded at power seeded the block NOT taken off the SR's
   *      1 cps floor, energized the SR on every one of 50 steps and TRIPPED the reactor. */
  head('THE P-6 SOURCE-RANGE BLOCK AT POWER  [the warning, a failed IR, an old save]');
  function engCmd(e, a, v) { globalThis.RD.pwr2.engine.command(e.eng, a, v); }
  var eW = new SH.PWR2Engine({ initial_state: 'hot_full_power' }); run(eW, 2);
  var rowW = eW.getTripBlocks().trip_block_status.sr_high;
  ck('at Hot Full Power the SR row is BLOCKED and says releasing it WOULD TRIP (asserted)',
     rowW.blocked === true && rowW.asserted === true && rowW.can_clear === true,
     JSON.stringify({ blocked: rowW.blocked, asserted: rowW.asserted, can_clear: rowW.can_clear }));
  eW.applyCommand({ action: 'set_trip_block', trip_id: 'sr_high', blocked: false });
  var tRel = 0; while (tRel < 5 && !eW.eng.pt.reactor_trip) { eW.step(DT); tRel += DT; }
  ck('...and the warning is TRUE: one release trips the reactor on sr_high_flux',
     eW.eng.pt.reactor_trip === true && eW.eng.pt.trip_cause === 'sr_high_flux',
     eW.eng.pt.reactor_trip ? 'tripped ' + tRel.toFixed(2) + ' s after the release' : 'no trip in 5 s');
  var eZ = new SH.PWR2Engine({ initial_state: 'hot_zero_power' }); run(eZ, 2);
  var rowZ = eZ.getTripBlocks().trip_block_status.sr_high;
  ck('...while at hot zero power (unblocked, SR ~500 cps) the row does NOT warn',
     rowZ.blocked === false && rowZ.asserted === false, JSON.stringify({ blocked: rowZ.blocked, asserted: rowZ.asserted }));
  ['low', 'dead'].forEach(function (mode) {
    var eF = new SH.PWR2Engine({ initial_state: 'hot_full_power' }); run(eF, 2);
    engCmd(eF, 'instrument_fail', { id: 'intermediate_range', mode: mode });
    var maxSr = 0, tF = 0;
    while (tF < 30 && !eF.eng.pt.reactor_trip) {
      var tsF = eF.step(DT); tF += DT; if (tsF.sr_counts_cps > maxSr) maxSr = tsF.sr_counts_cps;
    }
    ck('one FAILED (' + mode + ') intermediate-range channel at Hot Full Power does not revoke the SR ' +
       'block: no trip in 30 s, the source range stays off',
       !eF.eng.pt.reactor_trip && eF.eng.pt.blockSR === true && maxSr === 0,
       (eF.eng.pt.reactor_trip ? 'TRIPPED on ' + eF.eng.pt.trip_cause + ' at ' + tF.toFixed(2) + ' s' : 'no trip') +
       ', blockSR ' + eF.eng.pt.blockSR + ', peak true SR ' + maxSr.toExponential(2) + ' cps, IR reads ' +
       eF.getInstruments().intermediate_range.toExponential(2) + ' A');
  });
  ['hot_full_power', 'low_power', '50_percent'].forEach(function (ic) {
    var eA = new SH.PWR2Engine({ initial_state: ic }); run(eA, 2);
    var blob = eA.saveState(); delete blob.state.pt.blockSR;          /* the pre-rc8 save shape */
    var eB = new SH.PWR2Engine({ initial_state: 'hot_full_power' }); eB.loadState(blob);
    var lit = 0, hi = 0;
    for (var k = 0; k < 50; k++) {
      var tsB = eB.step(DT);
      if (tsB.sr_energized === true || tsB.sr_counts_cps > 0) lit++;
      if (eB.getInstruments().source_range > 1e4) hi++;
    }
    ck('an OLD save (no blockSR) loaded at ' + ic + ': no step publishes the SR energized, the SR ' +
       'reading never nears its alarm, no trip, the block seeds TAKEN',
       lit === 0 && hi === 0 && !eB.eng.pt.reactor_trip && eB.eng.pt.blockSR === true,
       lit + '/50 steps SR energized, ' + hi + '/50 SR reading over 1e4 cps, trip ' + !!eB.eng.pt.reactor_trip +
       ', blockSR ' + eB.eng.pt.blockSR);
  });
  }

  if (grp('T')) {
  /* ---- 5. THE AFW THROTTLE ON A REAL POST-TRIP DRAIN (#582 item 2) ---------------------------
   * #562 landed the flow control valves and the afw_level channel SHIPS ENGAGED; #391's question
   * — is the auxiliary-feed delivery floor derived, or a fixture? — moved to that channel the
   * day it landed, and nothing exercised it in AUTO on a falling level. MEASURED first
   * (2026-08-29, the 30-min decay-heat drain): level falls through the 38 -> 28 % band with the
   * channel opening 0 -> 0.64 -> 1.00 ahead of the pumps; AFAS starts both pumps at lo-lo; full
   * flow recovers the level into the band; and the channel settles at ~36 % NR holding
   * ~0.41-0.46 of rated — which is exactly ff 100 + kp 20 against the decay-heat boil-off,
   * i.e. THE FLOOR IS DERIVED (the P-controller's line meets the boil-off), not a fixture.
   * This fixture shortens the wait by draining at POWER: feed isolated, the boil-off at
   * 300 MWt crashes the level, sg_lolo trips the reactor and starts the pumps for real. */
  head('THE AFW THROTTLE  [#582: full channel runtime on a real drain — the floor is DERIVED]');
  (function () {
    var eT = new SH.PWR2Engine({});
    var layT = new globalThis.RD.ControlLayer(eT, eT.getProtectionConfig());
    layT.engageDefaults();
    function runAuto(secs) {
      var out = null;
      for (var i = 0; i < Math.round(secs / DT); i++) {
        layT.stepAutomation(DT); out = eT.step(DT);
      }
      return out;
    }
    runAuto(10);
    /* trip, isolate main feed, and start BOTH pumps by hand — the drain then approaches the
     * band from ABOVE at decay heat, which is the regime where every claim below is live at
     * once: valve shut above the band with the pumps running, taper across it, settle where
     * the controller's line meets the boil-off. (The AFAS-start variant of this fixture was
     * measured too — the deep drain recovers railed for 15+ min and asserts less.) */
    eT.applyCommand({ action: 'scram' });
    eT.applyCommand({ action: 'isolate_feedwater', value: true });
    eT.applyCommand({ action: 'set_afw', on: true });
    var t = 0, worstFlowAbove = 0, sawAbove = false, sawTaper = false, ts = null;
    var worstDischAbove = 1e9, zeroDelivSec = 0;   /* #786 */
    var thrExt = null, thrDir = 0, thrRev = 0, thrLo = 1e9, thrHi = -1e9;   /* #908 */
    while (t < 1100) {
      layT.stepAutomation(DT); ts = eT.step(DT); t += DT;
      var lvl = eT.getInstruments().sg_level;
      /* 20 s of grace for the controller's first periods, then: above the band the pumps run
       * and the VALVE holds the delivery at zero — throttling is not securing (#562) */
      if (t > 20 && lvl > 40 && ts.afw_pump_running) {
        sawAbove = true;
        if (ts.afw_flow_normalized > worstFlowAbove) worstFlowAbove = ts.afw_flow_normalized;
        /* #786: the gauge beside that run light, on the PLAYER's ordinary route */
        if (ts.afw_discharge_pressure_mpa < worstDischAbove)
          worstDischAbove = ts.afw_discharge_pressure_mpa;
        zeroDelivSec += DT;
      }
      if (lvl < 37.5 && lvl > 33 && ts.afw_flow_normalized > 0.02 &&
          ts.afw_flow_normalized < 0.98) sawTaper = true;
      /* #908: the settled hold, 700-1100 s — throttle reversals of more than 1 point */
      if (t >= 700) {
        var thr = eT.getControlState().afw_throttle_pct;
        if (thrExt === null) thrExt = thr;
        else if (thrDir >= 0 && thr > thrExt) thrExt = thr;
        else if (thrDir >= 0 && thrExt - thr > 1) { if (thrDir > 0) thrRev++; thrDir = -1; thrExt = thr; }
        else if (thrDir < 0 && thr < thrExt) thrExt = thr;
        else if (thrDir < 0 && thr - thrExt > 1) { thrRev++; thrDir = 1; thrExt = thr; }
        thrLo = Math.min(thrLo, thr); thrHi = Math.max(thrHi, thr);
      }
    }
    var lvlEnd = eT.getInstruments().sg_level, flowEnd = ts.afw_flow_normalized;
    ck('above the band the pumps RUN and the valve delivers NOTHING — throttled shut, not secured',
       sawAbove && worstFlowAbove < 0.05 && ts.afw_pump_running === true,
       'max delivered above 40 % NR: ' + worstFlowAbove.toFixed(3) + ' of rated');
    /* #786 — THE GAUGE BESIDE THAT RUN LIGHT, ON THE PLAYER'S OWN ROUTE. The check above is
     * what made this a plant defect rather than a casualty corner: it states that the ordinary
     * post-trip band runs the pumps at 0.000 of rated, and the discharge gauge was gated on
     * DELIVERED flow, so the board drew a running pump at 0.0 psia for every second of it —
     * MEASURED on this very fixture, 496.6 s of the first 1100 s, 45.1 % of the ride. A probe
     * written only on the `afw_failure` injection would have passed on that plant. The value is
     * the pump's shutoff head, because the throttle valve is downstream of both pumps and a
     * centrifugal pump against a shut discharge sits at shutoff. */
    ck('...and the DISCHARGE GAUGE reads the pump shutoff head through all of it — a running ' +
       'pump always has head, on the ORDINARY route, not just under a casualty (#786)',
       worstDischAbove > 8.0 && zeroDelivSec > 300,
       'lowest discharge while running above the band: ' +
       (worstDischAbove * 145.038).toFixed(1) + ' psia (' + worstDischAbove.toFixed(3) +
       ' MPa) over ' + zeroDelivSec.toFixed(1) + ' s of pumps-running/zero-delivered ' +
       '(the delivery gate read 0.0 psia for every one of those seconds)');
    ck('the delivery TAPERS across the sourced 33 +/- 5 % NR band — a ramp, not a step',
       sawTaper, 'partial flow observed inside the band on the way down');
    ck('the drain settles INSIDE the band with the flow throttled off both rails — the ' +
       'delivered floor is DERIVED (the kp 20 / ff 100 line meets decay-heat boil-off), ' +
       'not a fixture (#391\'s question, answered)',
       lvlEnd > 28 && lvlEnd < 40 && flowEnd > 0.1 && flowEnd < 0.9,
       'level ' + lvlEnd.toFixed(1) + ' % NR, flow ' + flowEnd.toFixed(2) +
       ' of rated (measured 0.41-0.46 at the 30-min settle of the AFAS variant)');
    /* #908 (audit #838 A-06): the settled hold stops chasing instrument noise. MEASURED on this
     * fixture, 700-1100 s: 62 reversals with the pre-#908 minDelta 1.0 / pvTau 1.5, 44 with the 5 s
     * lag but minDelta 1.0, 28 with minDelta 5 but the 1.5 s lag, 8 with both. The level claim above
     * still holds on the same ride — the quiet valve is not a dead one. */
    ck('#908: settled in the band, the throttle makes fewer than 20 reversals of more than 1 point ' +
       'in 400 s — the 5 s level lag and the 5-point output deadband both carry it',
       thrRev < 20, thrRev + ' reversals, throttle ' + thrLo.toFixed(1) + '-' + thrHi.toFixed(1) + ' %');
  })();
  }

  /* ---- THE COOLDOWN RATE LIMIT ON THE PLANT (OWNER RULING 2026-09-28, the automatic ramp —
   * quoted on pwr2_dumpctl.js RAMP; DESIGN_COMPANION §8.38) -----------------------------------
   * run_pwr2_dumpctl pins the WORKING SETPOINT's walk against a stub; this is the claim the
   * ruling is about — the PLANT's cooldown. Hot Standby, pressure mode, DUMP SETPOINT typed
   * 1020 -> 814 psi (7.03 -> 5.61 MPa) in one entry: 27 degF (15 degC) of saturation drop, a
   * ~27 plant-minute walk at 60 degF/hr. MEASURED (2026-09-28, engine-direct, this fixture):
   * 1-minute Tavg rate -58 to -68 degF/hr through the walk (the PI modulates the valve 0-4 %),
   * steam 813.6 psia at +30 min against 813.7. The band on the rate is the limit x 1.25 — the
   * PI's own modulation, declared — and the lower band proves the walk is not a crawl.
   * Pre-ruling plant (limiter deleted): the same entry cools at hundreds of degF/hr in the
   * first minutes. The clean run only — shell-source mutations cannot move a dumpctl claim, and
   * a 30-plant-minute ride per untagged replay is ~15 s x the untagged count. */
  if (only === 'CR' || (only === undefined && !quiet && MY.CR === true)) {
  head('THE COOLDOWN RATE LIMIT ON THE PLANT  [a typed DUMP SETPOINT is a target, walked at the limit]');
  (function () {
    var eR = new SH.PWR2Engine({ initial_state: 'hot_zero_power' });
    run(eR, 60);
    var limF = globalThis.RD.pwr2.dumpctl.RAMP.cooldown_f_per_hr;
    var T0 = eR.getTrueState().tavg_c, Tp = T0, worst = 0, arriveMin = null;
    eR.applyCommand({ action: 'set_steam_dump_setpoint', mpa: 5.61 });
    for (var m = 1; m <= 35; m++) {
      run(eR, 60);
      var Tm = eR.getTrueState().tavg_c, rF = (Tm - Tp) * 60 * 1.8;
      Tp = Tm;
      if (rF < worst) worst = rF;
      if (arriveMin === null && eR.eng.dc.pressure_setpoint_mpa <= 5.61 + 1e-9) arriveMin = m;
    }
    var cs = eR.getControlState(), P = eR.eng.sg.P;
    ck('a 1020 -> 814 psi DUMP SETPOINT entry cools the plant no faster than the limit (worst ' +
       '1-minute Tavg rate within ' + limF + ' degF/hr x 1.25)',
       worst >= -1.25 * limF && worst < -0.8 * limF,
       'worst ' + worst.toFixed(1) + ' degF/hr against a ' + limF + ' degF/hr limit');
    ck('...and it still ARRIVES: the working setpoint reaches the target and the steam header ' +
       'sits on it (within 3 psi)',
       arriveMin !== null && Math.abs(P - 5.61) * 145.0377 < 3 &&
       Math.abs(cs.steam_dump_setpoint - 5.61) < 1e-9,
       'working setpoint at target by +' + arriveMin + ' min; steam ' + (P * 145.0377).toFixed(1) +
       ' psia; the box reads ' + (cs.steam_dump_setpoint * 145.0377).toFixed(1) + ' psi throughout');
    eR.applyCommand({ action: 'set_steam_dump_setpoint', mpa: 7.03 });
    run(eR, DT);
    ck('an UPWARD entry is not limited: the working setpoint is back on 1020 psi one step later',
       eR.eng.dc.pressure_setpoint_mpa === 7.03,
       (eR.eng.dc.pressure_setpoint_mpa * 145.0377).toFixed(1) + ' psia working setpoint');
  })();
  }
}

console.log('\nPWR2 -- THE SHELL CLASS (Option B stage B2): the surface the stack holds');
console.log('  ' + PART_LABEL + ' -- groups ' + MY_GROUPS.join(' ') + ' of ' + GROUPS_ALL.join(' '));
var rec = [];
runSuite(loadAll(), rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

/* ---- THE CLEAN-RUN GUARD (#644) -------------------------------------------------------------
 * REFUSE TO SCORE on a red clean run. The replay below counts ABSOLUTE reds in the mutant, so an
 * already-red check is red in every mutant too and EVERY mutation reads as caught — the coverage
 * instrument reporting full coverage exactly when the runner is not green. Placed BEFORE the
 * scope preflight as well: that preflight re-rides every group, and on a red clean build every
 * group reports RED for a reason that has nothing to do with scope. Rationale, the measured case
 * and the refuse-vs-subtract ruling: mut_flags.requireCleanRun's header. */
MUT.requireCleanRun(rec, '  ' + RUNNER_NAME + ': ' + pass + ' passed, ' + fail +
  ' failed  (' + rec.length + ' checks)',
  { hint: 'To measure one group while another is red, scope both passes: --grp=<tag>. ' +
          'Forced non-zero, never a baseline.' });

var SHSRC = fs.readFileSync(path.join(SRC, 'pwr2_shell.js'), 'utf8').replace(/\r\n/g, '\n');
/* Each entry's trailing { grp } names the section group that can SEE it (#513) — the replay
 * runs only that group, and the BLIND check still reds the runner if the tag is wrong. */
var NL_ = '\n';   /* the two-char escape a multi-line anchor needs */
var MUTATIONS = [
  /* #929 */
  ['a save loses the word that the ring solve has paid its flows', "    e.sys.extraMass = PZ.extraMassFn(e.pz);", "    e.sys.extraMass = PZ.extraMassFn(e.pz); delete e.sys.ringPaid;", { grp: 'S' }],
  ["an old save's half-empty flag is lost", "e.sys.halfEmpty = e.sys.flowCeiling; ", "", { grp: 'S' }],
  ["an old save's owed cooling stays on the node", "e.sys.nodes.forEach(function (n) { delete n.owed_kJ; });", "", { grp: 'S' }],
  /* #530 critic H1 / L5 — the air leak's three doors */
  ['the save forgets the air leak (#530 critic H1)',
   '        airLeak: e.airLeak,\n', '', { grp: 'V' }],
  ['the casualty door drops the severity (every leak is the largest)',
   "        EN.command(e, 'condenser_air_leak', c.severity !== undefined ? c.severity : 1.0);",
   "        EN.command(e, 'condenser_air_leak', 1.0);", { grp: 'V' }],
  ['clearing the air leak does nothing',
   "      else if (c.failure_id === 'condenser_air_leak') EN.command(e, 'condenser_air_leak', 0);",
   "      else if (c.failure_id === 'condenser_air_leak') {}", { grp: 'V' }],
  ['the retired vacuum_decay verb drops its severity',
   "      var v = (c && typeof c === 'object') ? (c.severity !== undefined ? c.severity : 1.0)",
   "      var v = (c && typeof c === 'object') ? 1.0", { grp: 'V' }],
  ['the trip latch alone passes for P-4 again: SI resets with the breakers shut (#829)',
   "    if (tripBreakersShut(e)) return 'breakers';", "    if (false) return 'breakers';", { grp: 'G' }],
  ['the SI reset stays refused with the rods in: no way out of a failure to scram (#829)',
   'return e.scramBlocked === true && !(e.rodSteps <= 0.5 && e.sdSteps <= 0.5);',
   'return e.scramBlocked === true;', { grp: 'G' }],
  ['set_adv swallows an unknown mode again (#875)',
   "      if (c.mode === 'auto' || c.mode === 'closed') {\n        e._advMode",
   "      if (c.mode !== undefined) {\n        e._advMode", { grp: 'M' }],
  ['the mapped stuck_porv_open command drops its fraction (the second call site)',
   "stuck_porv_open:   function (e, c) { EN.command(e, 'porv_stick', stickFrac(c)); },",
   "stuck_porv_open:   function (e, c) { EN.command(e, 'porv_stick', true); },", { grp: 'G' }],
  ['the share of the heaters that sticks never reaches them (#576)',
   "EN.command(e, 'pzr_heaters_stuck_on', c.severity !== undefined ? c.severity : 1);\n", "EN.command(e, 'pzr_heaters_stuck_on', 1);\n", { grp: 'G' }],
  ['the heater controls read the stuck power as the demand (#576)', '(ts.pzr_heater_ask_kw !== undefined ? ts.pzr_heater_ask_kw : ts.pzr_heater_kw || 0)', '(ts.pzr_heater_kw || 0)', { grp: 'G' }],
  ['an older save loads with the heater controls at 0 until the first step (#576)', ': ts.pzr_heater_kw || 0)', ': 0)', { grp: 'G' }],
  ['clearing leaves the heaters stuck on (#576)', "EN.command(e, 'pzr_heaters_stuck_on', 0);", ';', { grp: 'G' }],
  ['the menu\'s stuck fraction never reaches the valve (every stick is a whole valve)',
   "    return (typeof s === 'number' && isFinite(s)) ? Math.max(0, Math.min(1, s)) : true;",
   '    return true;', { grp: 'G' }],
  /* THE LETDOWN SURFACE (#624 items 14/25). The first is the SHIPPED form restored: a board
   * flow derived from the operator's LINEUP rather than from what the plant stepped. It reads
   * 0 gpm on a cold plant passing the full normal magnitude through the RHR cross-connect, and
   * it would read normal through a 17 % protective isolate — wrong in both directions, and
   * invisible while every fixture booted with the orifices already in. */
  ['the board derives letdown flow from the LINEUP again (a cold plant reads 0 gpm while ' +
   'passing full letdown)',
   '      letdown_flow_normalized: RD.cvcs.kgsToGpm(e._letdownKgs || 0) / 450000,',
   '      letdown_flow_normalized: e.cv.letdownOpen *\n                               (RD.cvcs.CVCS.charging_normal_gpm() + RD.cvcs.sealInjectionGpm()) / 450000,',
   { grp: 'H' }],
  ['control_state loses the protective isolate (a shut lineup and an isolated plant look ' +
   'identical on the two lamps)',
   '      letdown_isolated: e.cv.letdownIsolated === true,', '', { grp: 'A' }],
  /* THE PZR HEATERS AUTO LAMP (#624 / #619 item 14). Pinned true, it is the board every gate
   * saw before Mode 5 booted the heaters off — nothing but the typeof guard read this field, so
   * a lamp that could not go dark was indistinguishable from one that never needed to.
   * `spray_auto` is already covered from the other end (the set_spray round trip, ~line 1597). */
  ['the AUTO lamp on PZR HEATERS can never go dark (the board that predates the Mode 5 lineup)',
   '      heater_auto: e.pzDrivers.heaters_manual === undefined,',
   '      heater_auto: true,', { grp: 'H' }],
  /* #591 item 1 — the circulating-water sink. TWO anchors because the halves fail separately:
   * sever the door and the vacuum stops answering (the defect the owner actually found), while
   * publishing the RETIRED plant's band leaves the sink working but puts the C-9 removal point
   * outside the box the player types into — a control that works everywhere except the casualty
   * it exists to teach. */
  ['the CW sink door drops its payload (the dark wire, restored)',
   "    set_condenser_cw_temp: function (e, c) { EN.command(e, 'cw_inlet_temp', c.c); },",
   '    set_condenser_cw_temp: function (e, c) { },', { grp: 'A' }],
  ['the published band is RETYPED instead of read from the condenser module',
   '      cw_inlet_range_c: [(CD.COND.cw_min_f - 32) * 5 / 9, (CD.COND.cw_max_f - 32) * 5 / 9],',
   '      cw_inlet_range_c: [4.4444, 37.7778],', { grp: 'A' }],
  /* #571, the three wires behind ONE derivation. They are separately anchored because they
   * fail separately: kill the derivation and both paths go quiet; kill the status-list entry
   * and only the KERNEL path does (silently, reading `undefined`); kill the permissive row and
   * the board's caption goes dark while the facade still refuses. That last pair is the whole
   * argument for checking both paths — a fix that reddens neither would have shipped. */
  ['the standing-trip derivation always says CLEAR (the #571 dead permissive, restored)',
   "      if (fns[i].kind === 'rps' && fns[i].asserted) return fns[i];",
   '', { grp: 'E' }],
  ['the instrument is published but never named in the status list (it reads undefined)',
   "}).concat(['no_trip_signal_standing', 'otdt_rod_stop', 'opdt_rod_stop'])", "}).concat(['otdt_rod_stop', 'opdt_rod_stop'])", { grp: 'E' }],
  ['#966: the ΔT rod-stop bistables are published but never named in the status list (the tiles never light)',
   "}).concat(['no_trip_signal_standing', 'otdt_rod_stop', 'opdt_rod_stop'])", "}).concat(['no_trip_signal_standing'])", { grp: 'E' }],
  /* DROPS the row rather than inverting it: an inverted direction blocks EVERY reset, which
   * reds the clean-recovery check for the opposite reason and would pass as "caught" while
   * proving nothing. Dropped, the FACADE still refuses and only the kernel path — the caption's
   * path — goes quiet, which is the discrimination this mutation exists to make. */
  ['the kernel loses its reset permissive row (the board caption goes dark again)',
   '        }].concat(base.rps_reset_permissive || []),',
   '        }].slice(0, 0).concat(base.rps_reset_permissive || []),', { grp: 'E' }],
  /* #671, ADDED ON THE QUALITY PASS — the 175 -> 179 note claimed "two mutations (both
   * reverts), both caught" and the array held neither; the reverts had been run by hand. One
   * per fix, so the claim is the gate's rather than a session's memory. */
  ['the RCP trip seat is never set (an injected pump trip is invisible in the failures list)',
   '        e._rcpTripInjected = true;', '', { grp: 'E' }],
  /* #785 — the LOFW (Loss Of FeedWater) seat, same shape as the RCP one above. Two anchors
   * because the two directions fail separately: sever the SET and an injected LOFW goes
   * invisible; revert the detector to the old flags and FEED PUMPS OFF files a casualty on
   * its own (caught by the D5 false-positive check, not the injected-appears one). */
  ['the LOFW seat is never set (an injected loss_of_feedwater is invisible in the failures list)',
   '        e._lofwInjected = true;', '', { grp: 'D5' }],
  ['the LOFW row reads the operator\'s run flags again (FEED PUMPS OFF files a casualty nobody injected)',
   "    if (eng._lofwInjected) out.push('loss_of_feedwater');",
   "    if (!eng.fw.pumpA && !eng.fw.pumpB) out.push('loss_of_feedwater');", { grp: 'D5' }],
  /* THE SAVE-KEY GAP, closed rather than inherited (#785 follow-up): the #671 quality pass
   * found `_rcpTripInjected`/`tbTripFailed` shipped as seats that were never added to `scalars`
   * and so never survived a save — caught by hand, not by a gate. This mutation strips ONLY the
   * `_lofwInjected` scalars line (the seat itself, in inject_failure, stays intact) so the S
   * group's save-round-trip check has its own red proof instead of trusting the precedent. */
  ['the LOFW seat is never SAVED (set correctly, but dropped from the scalars blob -- a save/load ' +
   'silently un-files a live casualty, same trap the #671 quality pass found by hand)',
   '        _lofwInjected: e._lofwInjected,', '', { grp: 'S' }],
  ['the containment ESF clocks fall out of the save (#910)',
   '_spray_t: e._spray_t, _fan_t: e._fan_t, ctmtFanDemand', 'ctmtFanDemand', { grp: 'S' }],
  ['the fan realign falls out of the save (#910)',
   ', ctmtFanDemand: e.ctmtFanDemand,', ',', { grp: 'S' }],
  ['an older save loads without a flow at the taps (the gauge is not a number)', '    if (e.sys.mdot_tap === undefined) {', '    if (false) {', { grp: 'S' }],
  ['a pre-#907 save drops a mid-window runback cycle (no _rbOn migration, #907)',
   '    if (st.scalars._rbOn === undefined) e._rbOn = st.scalars._rbT > 0;\n', '', { grp: 'S' }],
  /* #787 — the AFW (Auxiliary FeedWater) block seat, same shape and same two-anchor split as the
   * LOFW one above: sever the SET and an injected afw_failure goes invisible; revert the
   * detector to `eng.aw.blocked` and the board's own block-valve VALVE_TOGGLE files a casualty
   * nobody injected (caught by the false-positive half of the D5 check, not the injected-appears
   * half). */
  ['the AFW block seat is never set (an injected afw_failure is invisible in the failures list)',
   '        e._afwFailureInjected = true;', '', { grp: 'D5' }],
  ['the AFW block row reads eng.aw.blocked again (the board\'s own block valve files a ' +
   'casualty nobody injected)',
   "    if (eng._afwFailureInjected) out.push('afw_failure');",
   "    if (eng.aw.blocked) out.push('afw_failure');", { grp: 'D5' }],
  /* THE SAVE-KEY GAP, closed rather than inherited, same pattern as the LOFW entry above: this
   * mutation strips ONLY the `_afwFailureInjected` half of the combined scalars line (the
   * `_lofwInjected` half stays intact) so the S group's save-round-trip check has its own red
   * proof. */
  ['the AFW block seat is never SAVED (set correctly, but dropped from the scalars blob -- a ' +
   'save/load silently un-files a live casualty)',
   '        _lofwInjected: e._lofwInjected, _afwFailureInjected: e._afwFailureInjected,',
   '        _lofwInjected: e._lofwInjected,', { grp: 'S' }],
  ['the break carries no injected id again (a large LOCA reports as menu-invisible primary_leak)',
   "        if (e.brk) e.brk.injected_id = 'large_loca';", '', { grp: 'E' }],
  ['a second break replaces the first again (#895)',
   '    if (cur === null || cur === id) return;', '    return;', { grp: 'E' }],
  ['an untagged LOCA from an old save refuses its own severity slider (#895)',
   "    if (cur === 'primary_leak' && id === 'large_loca') return;", '', { grp: 'E' }],
  ['any break clear closes whichever break is open (#895)',
   'if (sameBreak(openBreakId(e), c.failure_id)) EN.', 'EN.', { grp: 'E' }],
  ['a REFUSED command is silently swallowed (reads exactly like a plant that survived it)',
   "    if (REFUSED[a] !== undefined) {\n      throw new Error('pwr2_shell: \"' + a + '\" REFUSED — ' + REFUSED[a]);\n    }",
   '    if (REFUSED[a] !== undefined) { return { ok: true, action: a }; }', { grp: 'A' }],
  ['loadState accepts a pwr-1.0 save (node state invented from lumped values)',
   "    if (!saved || saved.schema !== 'pwr2-1.0') {",
   "    if (false) {", { grp: 'S' }],
  ['the readings dict is not saved (one post-load step of truth-fed control)',
   '             reading: insReading, nonFinite: insNonFinite },',
   '             reading: {}, nonFinite: insNonFinite },', { grp: 'S' }],
  ['the pressurizer seat is never re-linked on load (the vessel falls off the plant)',
   '    e.sys.extraMass = PZ.extraMassFn(e.pz);',
   '', { grp: 'S' }],
  /* the three #534 save-path fixes, each with its own revert — a restore is the one path
   * where a dropped field is invisible until the plant has already been handed back */
  ['the rated scale leaves the save again',
   '        rated_steam: e.rated_steam\n',
   '        _icScalesNotSaved: 0\n', { grp: 'S' }],
  ['an old save brings its own inventory denominator back (#862 re-armed through the load path)',
   '    delete st.scalars.M_nominal;', '', { grp: 'S' }],
  ['a 1.12.0 save with main feed off goes straight to the program when AUTO is pressed (#810)',
   "? RD.feedwater.FW.program_pct : null;\n", "? RD.feedwater.FW.program_pct : undefined;\n", { grp: 'S' }],
  ['a 1.12.0 save shows no vessel head until the first step',
   "if (this._ts && this._ts.vessel_head_temp_c === undefined)", "if (false)", { grp: 'S' }],
  ['an old save brings its own RHR exchanger back (#864 through the load path)',
   '    if (e.rh) e.rh.UA = root.RD.pwr2.rhr.designUA();', '', { grp: 'S' }],
  /* the two casualty seats leave the save (added on the #671 quality pass) — the shipped
   * defect, replayed: a rewind or a service restore un-files a live casualty. */
  ['the casualty SEATS leave the save (an injected RCP/turbine trip vanishes on a rewind)',
   '        _rcpTripInjected: e._rcpTripInjected, tbTripFailed: e.tbTripFailed,',
   '', { grp: 'S' }],
  ['the non-finite readings are not re-installed (a dead channel comes back a hard zero)',
   '    (st.ins.nonFinite || []).forEach(function (id) { e.ins.reading[id] = NaN; });',
   '', { grp: 'S' }],
  ['an OLD save keeps the fresh shell\'s full-power swell prime (#872 H1: a false ~40 % NR shrink on load)',
   '    if (!st.scalars.swell) { e.swell = {}; e._sgShift = 0; }\n',
   '', { grp: 'S' }],
  ['the shrink-and-swell filter leaves the save (the board reads level optimistic, #548/#872)',
   '        swell: e.swell,\n',
   '', { grp: 'S' }],
  /* #552 — the PORV demand channel had NO mutation of any kind before 2026-08-28: deleting
   * or corrupting either publish site was caught by nothing, which is how the operator's own
   * lever stayed missing from it. One per site, plus the contract word. */
  /* #538 — the currency, mutated two ways on purpose: a WRONG divisor (which the numeric
   * round trip catches) and the RETYPED literal (which only the source scan catches), so
   * neither check can stand in for the other. */
  ['the heater readback is a fraction of the PROPORTIONAL bank (#538 — a third currency)',
   'ts.pzr_heater_kw / (PZ.HEATERS.prop_kW + PZ.HEATERS.backup_kW) : 0,',
   'ts.pzr_heater_kw / PZ.HEATERS.prop_kW : 0,', { grp: 'A' }],
  /* NO mutation for the retyped-literal case, deliberately: that check reads the file from
   * DISK while this harness mutates an in-memory copy, so a replay can never move it. It is
   * a static drift guard, hand-verified by restoring the literal (red) and removing it
   * (green) — recorded here so the absence reads as a decision, not an oversight. */
  ['set_spray drops the documented {open} key again (the manual\'s step selects AUTO)',
   'if (p === undefined && c.open !== undefined) p = c.open ? 100 : 0;',
   '', { grp: 'A' }],
  ['the PORV lamp loses the OPERATOR again (#552 — a hand-opened valve reads CLOSED)',
   'ex.porv_commanded_open = !!(e.pz.porvOpen || e.pz.porvManual);',
   'ex.porv_commanded_open = !!e.pz.porvOpen;', { grp: 'G' }],
  ['porv_demand loses the OPERATOR again (the control-state readback half)',
   "porv_demand: (e.pz.porvOpen || e.pz.porvManual) ? 'open' : 'closed',",
   "porv_demand: e.pz.porvOpen ? 'open' : 'closed',", { grp: 'G' }],
  ['porv_demand speaks a word the contract does not have ("shut")',
   "porv_demand: (e.pz.porvOpen || e.pz.porvManual) ? 'open' : 'closed',",
   "porv_demand: (e.pz.porvOpen || e.pz.porvManual) ? 'open' : 'shut',", { grp: 'G' }],
  ['the containment ledger migration is severed (#544 — an old save loads water-only)',
   '    root.RD.pwr2.containment.migrateState(e.ctm);',
   '', { grp: 'S' }],
  ['the shell instruments are never updated after construction (every gauge frozen at t=0)',
   '    this.instruments.update(this._ts, dt, this._instrExtras());',
   '', { grp: 'A' }],
  ['the extras dict is dropped again (the shipped B2 defect: all 35 status readings undefined)',
   '    this.instruments.update(this._ts, dt, this._instrExtras());',
   '    this.instruments.update(this._ts, dt, {});', { grp: 'A' }],
  ['the rod groups revert to the one-entry id:\'control\' shape (both board readouts at 0)',
   "        { id: 'control_rods', name: 'Control Rods', function: 'control',",
   "        { id: 'control', name: 'Control Rods', function: 'control',", { grp: 'A' }],
  ['the REFUSED registry is emptied (39 refusals become unknown-action errors with no reasons)',
   'var REFUSED = {',
   'var REFUSED = {}; var REFUSED_gone = {', { grp: 'A' }],
  /* RE-POINTED for #562 (2026-08-27): the filter gained `.concat([AFW_LEVEL_CHANNEL])`, so the
   * old one-line anchor no longer exists and this went BLIND. The runner said ANCHOR MISS,
   * which is the only reason it was caught — a mutation whose anchor a refactor moved reports
   * as "caught" nowhere and quietly stops guarding anything. */
  ['the pwr automation channels LEAK into the config (M4 would command a plant it does not know)',
   "(base.channels || []).filter(function (ch) { return ch.id === 'boron_conc'; })",
   '(base.channels || [])', { grp: 'A' }],
  ['PWR2 own afw_level channel is dropped from the config (#562 — the level hold never runs, ' +
   'and the AFW panel AUTO button goes back to meaning nothing)',
   '.concat([AFW_LEVEL_CHANNEL])', '.concat([])', { grp: 'A' }],
  ['the throttle program moves off the sourced 33 % NR — the settle point is the claim (#582)',
   'program: function () { return 33; },',
   'program: function () { return 70; },', { grp: 'T' }],
  ['the throttle proportional gain is zeroed — the valve never tapers off the rail (#582)',
   'uMin: 0, uMax: 100, kp: 20, ki: 0, db: 0.5, minDelta: 5, period: 3.0, pvTau: 5.0,',
   'uMin: 0, uMax: 100, kp: 0, ki: 0, db: 0.5, minDelta: 5, period: 3.0, pvTau: 5.0,',
   { grp: 'T' }],
  ['#908: the output deadband is undone (minDelta back to 1.0 — the valve moves on noise again)',
   'uMin: 0, uMax: 100, kp: 20, ki: 0, db: 0.5, minDelta: 5, period: 3.0, pvTau: 5.0,',
   'uMin: 0, uMax: 100, kp: 20, ki: 0, db: 0.5, minDelta: 1.0, period: 3.0, pvTau: 5.0,',
   { grp: 'T' }],
  ['#908: the sourced 5 s level lag is undone (pvTau back to 1.5)',
   'uMin: 0, uMax: 100, kp: 20, ki: 0, db: 0.5, minDelta: 5, period: 3.0, pvTau: 5.0,',
   'uMin: 0, uMax: 100, kp: 20, ki: 0, db: 0.5, minDelta: 5, period: 3.0, pvTau: 1.5,',
   { grp: 'T' }],
  ['the charging setter reads the currency as a demand fraction again (any setpoint ~= zero flow)',
   '      var gpm = (c.normalized !== undefined ? c.normalized : c.value) * 450000;\n      e.cv.chargingDemand = Math.max(0, Math.min(1, gpm / RD.cvcs.CVCS.charging_max_gpm()));',
   '      e.cv.chargingDemand = Math.max(0, Math.min(1, c.normalized !== undefined ? c.normalized : c.value));',
   { grp: 'A' }],
  ['the control-state charging setpoint reverts to a raw demand fraction (reads ~180,000 gpm)',
   '      charging_flow_normalized: (e.cv.chargingDemand === null ? 0 : e.cv.chargingDemand) *\n                                RD.cvcs.CVCS.charging_max_gpm() / 450000,',
   '      charging_flow_normalized: e.cv.chargingDemand === null ? 0 : e.cv.chargingDemand,',
   { grp: 'A' }],
  ['the afw esf arm is dropped again (the AUX FEED AUTO button goes dark)',
   "        esf_systems: [{ id: 'afw', label: 'Auxiliary feedwater', commands: [],", "        esf_systems: [{ id: 'none', label: 'Auxiliary feedwater', commands: [],", { grp: 'A' }],
  ['the afw arm stops reading the engine (the word says auto after STOP)',
   'arm: { get: function () { return self.eng.aw.auto !== false; },', 'arm: { get: function () { return true; },', { grp: 'A' }],
  ['the reason for no spray never reaches the board (#973)',
   "spray_no_flow: (e._pzr && e._pzr.spray_no_flow) || '',", "spray_no_flow: '',", { grp: 'D3' }],
  /* #563 item 1 RETURNS: the mirror-only path is hard-coded back to the single id it carried
   * until 2026-08-30. Reds the "every panel row accepts" check (35 of 50 refuse again) and the
   * "reading moves" check with it, while leaving the unknown-id refusal green — which is the
   * discrimination that says the guard was narrowed rather than deleted. */
  ['the gauge stops showing the failed plant transmitter (#899)',
   '    ex.failed_readings = fr;', '', { grp: 'D3' }],
  ['an unknown instrument failure mode freezes the channel again (#899)',
   "if (['stuck', 'drift', 'noisy', 'dead', 'fail_low', 'fail_high'].indexOf(c.mode) < 0) {", 'if (false) {', { grp: 'D3' }],
  ['a blank stuck freezes protection at its own reading, not the gauge reading (#899)',
   '    cmd = this._freezeAtGauge(cmd);', '', { grp: 'D3' }],
  ['the plant channel is narrowed to the gauge scale while failed (#899: SI never starts)',
   "EN.command(e, 'instrument_fail', { id: id, mode: mode, value: val });",
   "var gR = root.RD.PWR_CONFIG.instruments[id].range; EN.command(e, 'instrument_fail', " +
   "mode === 'high' ? { id: id, mode: 'stuck', value: gR[1] } : { id: id, mode: mode, " +
   "value: mode === 'stuck' && typeof val === 'number' ? Math.min(val, gR[1]) : val });", { grp: 'D3' }],
  ['the board\'s rcs_flow is board-only again: failing it never reaches the RPS (#849)',
   '  var BOARD_TWIN = { rcs_flow: \'loop_flow\' };', '  var BOARD_TWIN = {};', { grp: 'D3' }],
  ['the rcs_flow gauge stops showing the RPS transmitter\'s failed reading (#849)',
   '      fr[TWIN_OF_INTERNAL[k] || k] = e.ins.reading[k];', '      fr[k] = e.ins.reading[k];', { grp: 'D3' }],
  ['the Failures tab lists the flow failure twice / under the internal id (#849)',
   "out.push('instrument:' + (TWIN_OF_INTERNAL[id] || id));", "out.push('instrument:' + id);", { grp: 'D3' }],
  ['a board-only channel has no rail (#899)',
   "fr && fr[mode === 'fail_low' ? 0 : 1]);", 'undefined);', { grp: 'D3' }],
  ['the mirror-only path is hard-coded to porv_indicator again (35 of the 50 panel rows throw)',
   '      if (!e.ins.channels[id] && boardNumericChannel(id)) return;',
   "      if (!e.ins.channels[id] && id === 'porv_indicator') return;", { grp: 'D3' }],
  /* anchor grew with the wave-6 modes; the claim is the same collapse */
  ['the instrument-failure command maps every mode to STUCK',
   "      var mode = c.mode === 'fail_low' ? 'low' : c.mode === 'fail_high' ? 'high'\n               : c.mode === 'noisy' ? 'noisy' : c.mode === 'drift' ? 'drift'\n               : c.mode === 'dead' ? 'dead' : 'stuck';",
   "      var mode = 'stuck';", { grp: 'D3' }],
  /* ⚠ INVERTED AT #500's CLOSE (2026-08-29), and it had to be. The old mutation DELETED the
   * pzr_level_low override to prove the override existed; the override is now retired, so that
   * anchor is gone and a mutation whose anchor no longer matches is BLIND, not passing. The
   * claim inverted with it — what must not happen now is a per-plant ABSOLUTE row coming back,
   * so the mutation ADDS one. It reds both halves: the shared-by-reference sweep and the
   * ladder-shape clause beside it. */
  ['a per-plant ABSOLUTE pzr_level_low override is re-introduced (the #500 shape undone)',
   "          if (a.id === 'rod_limit_approach') return Object.assign({}, a, { setpoint: 10 });",
   "          if (a.id === 'pzr_level_low') return Object.assign({}, a, { instrument: 'pzr_level', setpoint: 17.0 });\n          if (a.id === 'rod_limit_approach') return Object.assign({}, a, { setpoint: 10 });", { grp: 'A' }],
  /* #783 — the containment CAPTION override dropped: PWR2 takes back the shared text naming
   * containment spray, the steam-line isolation and a safety-injection signal it has none of.
   * The sweep above then finds the rows shared by reference and the arm that says only the
   * caption may move reds. run_pwr2_kernel band 6 owns the PLANT half (the mitigations
   * measurably do not happen); this is the config half. */
  /* MUTATION RETIRED (#784, OWNER RULING 2026-09-21 "Drop the override"): 'the containment
   * caption override is dropped (the shared spray/MSLI text comes back)'. Its anchor was the
   * override this change removed, so it is ORPHANED -- and, more to the point, it is a
   * mutation whose SUBJECT no longer exists: dropping the override is now the correct state,
   * not a defect. Re-anchoring it would have been pinning a non-event.
   *
   * The claim it carried has not gone anywhere. The two rows now fall to the sweep's
   * `a === baseAlarms[i]` identity clause above, and the mutation that exercises THAT clause
   * -- any per-plant copy of a shared row -- still stands. run_pwr2_kernel's own copy of this
   * mutation was retired the same day for the same reason: it went BLIND the moment #784
   * shipped, because the restored shared text stopped being a false promise. */
  ['the shutdown group reverts to the pre-#506 snap (200 -> 0 in one frame on scram)',
   "          steps: Math.round(e.sdSteps), max_steps: bankSteps()," + NL_ +
   "          position_pct: 100 * e.sdSteps / bankSteps(),",
   "          steps: ts.scrammed ? 0 : bankSteps(), max_steps: bankSteps()," + NL_ +
   "          position_pct: ts.scrammed ? 0 : 100,", { grp: 'B' }],
  ['the rcp pump record loses flow_pct again (the board animation computes NaN and freezes)',
   /* Re-anchored 2026-11-06: #825 inserted the rotor's speed_pct line between `running` and
    * `flow_pct` and this anchor went BLIND (62/63 in the rc10 aggregate). The mutant keeps
    * speed_pct, so it still removes flow_pct and nothing else. */
   "      pumps: [{ id: 'rcp', running: !e.sys.pumpTripped,\n                speed_pct: (e.sys.omega !== undefined && RD.sources.PUMP.w_rated) ? 100 * e.sys.omega / RD.sources.PUMP.w_rated : undefined,\n                flow_pct: ts.pump_flow_pct !== undefined ? ts.pump_flow_pct\n                          : (e.sys.pumpTripped ? 0 : 100) }]",
   "      pumps: [{ id: 'rcp', running: !e.sys.pumpTripped,\n                speed_pct: (e.sys.omega !== undefined && RD.sources.PUMP.w_rated) ? 100 * e.sys.omega / RD.sources.PUMP.w_rated : undefined }]", { grp: 'A' }],
  ['the LOOP row regresses to the wave-3 pump-trip-only shape (#507 wave 4)',
   "        EN.command(e, 'offsite_power', false);",
   "        EN.command(e, 'pump_trip', true);", { grp: 'E' }],
  ['the sgtr row is routed to the cold leg (a tube rupture wearing a LOCA\'s plumbing)',
   "        EN.command(e, 'break_open', { area_m2: holeArea('sgtr', sevT), node: 'sg_primary' });",
   "        EN.command(e, 'break_open', { area_m2: holeArea('sgtr', sevT), node: 'cold_leg' });", { grp: 'F' }],
  ['the advanced panel\'s value key is dropped again (#507 wave 6 latent fix 3 reverted)',
   '      var val = c.stuck_value !== undefined ? c.stuck_value : c.value;',
   '      var val = c.stuck_value;', { grp: 'G' }],
  ['degraded_hpi reverts to the INERT seat (writes a field the physics never reads)',
   "        e.ec.hhsiAvail = Math.max(0, 1 - (c.severity !== undefined ? c.severity : 0.5));",
   "        e.ec.avail = Math.max(0, 1 - (c.severity !== undefined ? c.severity : 0.5));",
   { grp: 'D' }],
  ['the seal-leak slider is discarded again (#507 wave 6 latent fix 2 reverted)',
   "        EN.command(e, 'break_open', { area_m2: holeArea('rcp_seal_leak', sevS), node: 'rcp' });",
   "        EN.command(e, 'break_open', { area_m2: 8e-6, node: 'rcp' });", { grp: 'G' }],
  ['the seal leak chokes on its old area, a quarter less leak at power (#946)',
   'SEAL_FULL_M2 = 1.2e-5 * SEAL_REFIT;', 'SEAL_FULL_M2 = 1.2e-5;', { grp: 'G' }],
  ['an old save brings the seal leak back at the old area (#946)',
   'e.brk.area_m2 *= SEAL_REFIT; e.brk.choked = true;', '', { grp: 'G' }],
  ['the block mapping is severed (the board button reaches a wire that goes nowhere) -- #507 wave 7',
   "        EN.command(e, 'low_flux_block', c.blocked !== false);",
   '', { grp: 'H' }],
  ['the engine-owned block surface loses its setpoint (the power tile paints the static 25 %)',
   '          setpoint: sp',
   '          setpoint: undefined', { grp: 'H' }],
  /* THE ROD INSERTION LIMIT (#507 §B, wave 8) */
  ['the control-state limit fields revert to the pinned nulls',
   '          insertion_limit_steps: e._rilSteps === undefined ? null : e._rilSteps,\n          at_insertion_limit: e._rodAtLimit === true },',
   '          insertion_limit_steps: null, at_insertion_limit: false },', { grp: 'I' }],
  ['the margin channel is severed (the board reads the healthy default for ever)',
   '    ex.rod_limit_margin = e._rodLimitMargin === undefined ? bankSteps() : e._rodLimitMargin;',
   '    ex.rod_limit_margin = bankSteps();', { grp: 'I' }],
  /* THE HOIST ITSELF (#602 phase 1) — the surface half. A stale divisor does not throw and
   * does not blank the readout: it renders a fully-withdrawn 313-step bank as 156.5 %
   * withdrawn, a wrong number that still draws. That is why the check beside it reads
   * position_pct and not only max_steps. */
  ['position_pct keeps its own stale 200 divisor (a full bank renders over 100 %)',
   '          position_pct: 100 * e.rodSteps / bankSteps(),',
   '          position_pct: 100 * e.rodSteps / 200,', { grp: 'A' }],
  ['the ROD LIMIT LO override is dropped (the row fires at 40 of this bank\'s steps — 4x early)',
   /* anchor re-cut when #500's override left the map (2026-08-29) — it used to open with the
    * `: ` that chained off the pzr_level_low arm, and an anchor that no longer matches is a
    * BLIND mutation, not a passing one. The runner's ANCHOR MISS report is what caught it. */
   "          if (a.id === 'rod_limit_approach') return Object.assign({}, a, { setpoint: 10 });",
   '', { grp: 'I' }],
  ['the SECURED latch is dropped (an operator-stopped pump reads LOST) -- #507 wave 9',
   "        e._rcpSecured = true;               /* the OPERATOR stopped it — the handswitch\n                                             * reads SECURED, not LOST (#200's split) */",
   '', { grp: 'J' }],
  ['the P-11 pair mapping is severed (the cooldown blocks are board-unreachable) -- #507 wave 10',
   "      } else if (c.trip_id === 'lo_press') {\n        /* the P-11 pair (#507 wave 10) — the pwr1 board's own ids for the cooldown blocks */\n        EN.command(e, 'lo_press_trip_block', c.blocked !== false);\n      } else if (c.trip_id === 'si_trip') {\n        EN.command(e, 'si_block', c.blocked !== false);\n      }",
   '      }', { grp: 'K' }],
  /* ---- #624 / #619 item 24: the operator's rate-limited load dial ------------------------
   * The limiter's separable claims, each a real shipped or drafted state of this plant: no limit
   * at all, a retyped default, raises only (#624 to #959), the operator's rate ignored, free entry,
   * a rate lost on save, and a limiter that eats the automatic paths. */
  ['the load dial is not rate-limited at all (the shipped defect: a 20 MWe step drains the ' +
   'pressurizer through its 17 % cut)',
   '    EN.command(e, \'load_mwe\', gap <= stepMwe ? e._loadDialMwe\n                                             : e.tb.load_target_mwe + stepMwe);',
   "    EN.command(e, 'load_mwe', e._loadDialMwe);", { grp: 'L' }],
  ['the default RATE is read from the sourced envelope again (5, as before 2026-12-28)',
   "isFinite(r) && r > 0) ? r : LOAD_RATE.def;",
   "isFinite(r) && r > 0) ? r : RD.turbine.ENVELOPE.ramp_pct_per_min / 100 * RD.turbine.TURB.mwe_rated;", { grp: 'L' }],
  ['a save without a RATE loads the new default (a ramp that slows down under the player)',
   'if (st.scalars._loadRateMweMin == null) e._loadRateMweMin = LOAD_RATE.before;', '', { grp: 'L' }],
  /* #959: THE RAISES-ONLY BUILD — the shipped design until 2026-12-18: a reduction lands whole, C-7
   * arms on every dial cut over 10 %, and the dump hides the moderator's answer. */
  ['reductions land whole again (the pre-#959 raises-only build: a dial cut arms C-7)',
   "      EN.command(e, 'load_mwe', -gap <= downMwe ? e._loadDialMwe\n                                                : e.tb.load_target_mwe - downMwe);",
   "      EN.command(e, 'load_mwe', e._loadDialMwe);", { grp: 'L' }],
  ['the operator\'s LOAD RATE is ignored (every walk at the default)',
   "    return (typeof r === 'number' && isFinite(r) && r > 0) ? r : LOAD_RATE.def;",
   '    return LOAD_RATE.def;', { grp: 'L' }],
  ['the RATE box is not clamped to its ceiling and floor (a typed 1000 walks at 1000, 0 freezes the turbine)',
   '      if (isFinite(v)) e._loadRateMweMin = clampLoadRate(v);',
   '      if (isFinite(v)) e._loadRateMweMin = v;', { grp: 'L' }],
  ['the RATE box keeps the old short list (a typed 7 lands on 5)',
   '      if (isFinite(v)) e._loadRateMweMin = clampLoadRate(v);',
   '      if (isFinite(v)) e._loadRateMweMin = [1, 2, 5, 10, 20, 200].reduce(function (b, x) { return Math.abs(x - v) < Math.abs(b - v) ? x : b; }, 1);', { grp: 'L' }],
  ['the LOAD RATE does not ride the save',
   '        _loadRateMweMin: loadRateMweMin(e),\n', '', { grp: 'L' }],
  ['a cut on a TRIPPED turbine walks (the LOAD box runs ahead of a reference that moves no steam)',
   "      if (e.tb.tripped || e.simplified === true) { EN.command(e, 'load_mwe', e._loadDialMwe); return; }",
   '', { grp: 'L' }],
  ['a Load typed on a TRIPPED turbine climbs unseen and arrives whole at LATCH (critic round 2, 2026-12-26)',
   '    if (e.tb.tripped) return;\n', '', { grp: 'L' }],
  ['the control layer\'s `immediate` runback form is walked like a dial',
   '      if (c.immediate === true) setLoadImmediate(e, v); else dialLoad(e, v);',
   '      dialLoad(e, v);', { grp: 'L' }],
  /* the AUTOMATIC paths get eaten by the dial: the runback nibbles the load down and the
   * limiter immediately walks it back up, so a protective action becomes a tug of war. */
  ['an automatic load cut does NOT move the ask (the limiter undoes the runback)',
   '    if (e.tb.load_target_mwe < wasMwe - 1e-9 && e.tb.load_target_mwe < e._loadDialMwe)\n      e._loadDialMwe = e.tb.load_target_mwe;',
   '', { grp: 'L' }],
  /* ---- #629: which controller AUTO selects -------------------------------------------------
   * THREE mutations, because the selector has three separable claims and the first of them was
   * the shipped state of this plant: AUTO always Tavg (steam pressure mode board-unreachable,
   * the heatup rides the atmospheric dump valve), AUTO always pressure (the mirror defect — the
   * at-power plant loses the loss-of-load controller C-7 arms), and the published word going
   * stale against the driver, which is the #606 shape: the lamps would be right and the status
   * readout would name a controller that is not in service. */
  ['AUTO is always Tavg mode again (the #629 defect: steam pressure mode is board-unreachable ' +
   'and the heatup rides the atmospheric dump valve)',
   "      if (c.mode === 'auto') EN.command(e, 'dump_mode', e.tb.tripped ? 'pressure' : 'tavg');",
   "      if (c.mode === 'auto') EN.command(e, 'dump_mode', 'tavg');", { grp: 'M' }],
  ['AUTO is always PRESSURE mode (the mirror defect: the at-power plant loses the loss-of-load ' +
   'controller C-7 arms)',
   "      if (c.mode === 'auto') EN.command(e, 'dump_mode', e.tb.tripped ? 'pressure' : 'tavg');",
   "      if (c.mode === 'auto') EN.command(e, 'dump_mode', 'pressure');", { grp: 'M' }],
  ['the published mode reads the CONTROLLER instead of the commanded driver (the status word ' +
   'goes one selection stale)',
   '    if (e.dcDrivers && e.dcDrivers.mode !== undefined) return e.dcDrivers.mode;\n    return e.dc ? e.dc.mode : \'tavg\';',
   "    return e.dc ? e.dc.mode : 'tavg';", { grp: 'M' }],
  /* ---- #661: the annunciator table's ride onto PWR2 -----------------------------------------
   * The whole pwr alarm table reaches this plant through ONE mapper in getProtectionConfig, and
   * until #661 nothing exercised any row of it on PWR2 — which is precisely why the #661
   * measurement pass could report the 1 DPM startup-rate caution as not existing here, and get
   * an owner ruling issued to build a thing that was already built. Empty the table and every
   * annunciator on the board goes dark while the config still passes every OTHER shape claim
   * (trips/actuations/channels/ESF/failures untouched).
   *
   * FIRST DRAFT OF THIS ENTRY WAS BLIND AND THAT IS THE LESSON: it added `alarms: []` to the
   * `trips: [], actuations: [] …` line, which is EARLIER in the same object literal than the
   * real `alarms:` key below it — a later duplicate key wins, so the mutant was byte-equivalent
   * to the clean build and the harness dutifully reported BLIND TO. An anchor that parses is not
   * an anchor that bites. */
  ['PWR2 stops carrying the pwr annunciator table (SUR HI and every other alarm go dark, and ' +
   'the config still looks correct in every other respect)',
   '        alarms: (base.alarms || []).map(function (a) {',
   '        alarms: [], _alarmsRetired: (base.alarms || []).map(function (a) {', { grp: 'N' }],
  /* #662 — THE SHIPPED RATE RESTORED, exactly as it stood: the retired engine's 24 fine-steps/s
   * ceiling read as a fraction of travel and re-expressed on this bank. It is the whole defect
   * in one expression, and it reds three of group O's four (the band, the measured travel, and
   * the ride's trip cause) while the group-G row — which samples a RAILED bank — stays green,
   * which is the point of splitting them. */
  ['the continuous-withdrawal casualty goes back to the fraction-of-travel rate (495 steps/min ' +
   'at severity 0.5, 7.8x the plant\'s own fast drive)',
   "        EN.command(e, 'rod_runaway', EN.runawayRodSpeed(c.severity));",
   "        EN.command(e, 'rod_runaway', (c.severity !== undefined ? c.severity : 0.5) * " +
   '(24 / 912) * bankSteps());', { grp: 'O' }],
  /* ...and the LABEL half, which fails separately and silently: the plant drives correctly and
   * the Failures tab still quotes the retired plant's 0-24 steps/s. A player reading the slider
   * is told 12 steps/s where the drive's whole maximum was then 1.053 — the #580 Break Size trap, and
   * nothing but this check stands between it and the board. */
  ['the slider label falls back to the shared pwr row (0-24 steps/s, the retired plant\'s ' +
   'fine-step currency) while the plant drives correctly',
   '          if (out.continuous_rod_withdrawal) {',
   '          if (false && out.continuous_rod_withdrawal) {', { grp: 'O' }],
  /* #769 — engine.seed goes back to a silent undefined at each of the three sites that set it.
   * Three separate anchors because the three sync sites fail separately: the constructor's is
   * the one every harness hits by default; reset()'s and loadState()'s are the "stale second
   * copy" failure mode CLAUDE.md's standing list warns about, and neither is visible unless the
   * effective seed genuinely changes across the call (which is why the group's own checks
   * mutate _opts.seed / use a different construction seed before asserting). */
  ['engine.seed goes back to a silent undefined at construction',
   '      this.seed = this.instruments.seed;\n    } else {',
   '    } else {', { grp: 'U' }],
  ['engine.seed is left STALE across reset() (the freshly reconstructed instruments\' seed is ' +
   'never read back)',
   '    this.instruments.reset(this._ts, this._instrExtras());\n' +
   '    this.instruments.update(this._ts, 0.02, this._instrExtras());\n' +
   '    this.seed = this.instruments.seed;   // #769: keep the stored copy in sync with a reset\n' +
   '  };',
   '    this.instruments.reset(this._ts, this._instrExtras());\n' +
   '    this.instruments.update(this._ts, 0.02, this._instrExtras());\n' +
   '  };', { grp: 'U' }],
  /* rc8f: the SR row's would-trip off the intermediate range (group P6) */
  ['the SR row stops deriving its would-trip from the INTERMEDIATE range (a blocked row at power ' +
   'reads BLOCKED and one click trips the reactor)',
   "    if (srB && typeof irRd === 'number' && irRd >= root.RD.pwr2.protection.srTripIrAmps())\n" +
   '      srAsserted = true;\n', '', { grp: 'P6' }],
  ['engine.seed is left STALE across loadState() (the restored instruments\' seed is never ' +
   'read back)',
   '    this.instruments.load(st.shellIns);\n' +
   '    this.seed = this.instruments.seed;   // #769: keep the stored copy in sync with a restore',
   '    this.instruments.load(st.shellIns);', { grp: 'U' }]
];

/* ---- THE NULL MUTATION, ONE PER GROUP (#657) --------------------------------------------
 * GROUPS is the set of `.grp` tags MUTATIONS actually uses (not a hand-written map — the #513
 * property). One no-op replay per group proves the QUIET-shortened ride is not, on its own,
 * red for a group — the convention and rationale are in mut_flags.nullSelfTest. MUT_TOTAL
 * freezes the real mutation count before the null entries are appended, since a null is a
 * self-test OF the instrument, not a unit of coverage. */
var GROUPS = MUTATIONS.map(function (mt) { return mt[3] && mt[3].grp; })
  .filter(function (g, i, a) { return g && a.indexOf(g) === i; });
var MUT_GROUPS = GROUPS.filter(function (g) { return MY[g] === true; });
var NULLS = MUT.nullSelfTest({ groups: GROUPS, expect: MUT_GROUPS, anchor: "'use strict';" });
var MUT_TOTAL = MUTATIONS.length;
MUTATIONS = MUTATIONS.concat(NULLS.entries);

/* ---- SCOPED-CLEAN-PASS PREFLIGHT (#513) ------------------------------------------------
 * Every group a mutation names must be GREEN when run alone on the clean build. In the replay
 * loop a crash counts as caught, so a group whose checks lean on another section's setup would
 * crash there and silently stand in for coverage; here, on the clean module, it fails loudly. */
var scopeBad = 0;
var SH0 = loadAll();
MUT_GROUPS.forEach(function (g) {
    var rg = [], threw = false;
    try { runSuite(SH0, rg, true, g); } catch (e) { threw = true; }
    var fg = rg.filter(function (r) { return !r.ok; }).length;
    if (threw || fg > 0) {
      scopeBad++;
      console.log('  SCOPE ' + g + (threw ? ' THREW' : ' RED (' + fg + ')') +
        ' on the CLEAN build -- the group cannot stand alone; GATE FAILS' +
        (fg ? ' -- ' + rg.filter(function (r) { return !r.ok; })
                         .map(function (r) { return r.name; }).join('; ') : ''));
    }
  });

/* THE OWNERSHIP AUDIT (the run_pwr2_engine form): a mutation whose grp no part owns would
 * never replay in any process, and every part would still print "no blind spots". Every part
 * evaluates it over the FULL list. */
var unowned = [];
MUTATIONS.forEach(function (m) {
  var t = (m[3] && m[3].grp) || null;
  if (!t) unowned.push('NO grp TAG: ' + m[0]);
  else if (GROUPS_ALL.indexOf(t) < 0) unowned.push('grp ' + t + ' IS NOT A GROUP IN THIS FILE: ' + m[0]);
});
unowned.forEach(function (u) { console.log('  UNOWNED MUTATION (' + u + ')'); });
var mine = MUT.select(MUTATIONS).filter(function (m) { return m[3] && MY[m[3].grp] === true; });
var mineReal = mine.filter(function (m) { return !NULLS.is(m[0]); });
console.log('\ninjection self-test (' + mineReal.length + ' of ' + MUT_TOTAL + ' mutations + ' +
  (mine.length - mineReal.length) + ' null self-tests -- this part owns groups ' +
  MY_GROUPS.join(' ') + '):');
var blind = 0;
mine.forEach(function (mt) {
  var grpTag = (mt[3] && mt[3].grp) || undefined;
  var mutated = SHSRC.replace(mt[1], mt[2]);
  if (NULLS.is(mt[0])) {
    if (mutated === SHSRC) { NULLS.score(mt[0], { anchorMiss: true }); return; }
    var recN = [], crashedN = false;
    try { runSuite(loadAll(mutated), recN, true, grpTag); } catch (e) { crashedN = true; }
    NULLS.score(mt[0], { base: SHSRC, mutated: mutated, rec: recN, crashed: crashedN });
    return;
  }
  if (mutated === SHSRC) { console.log('  ANCHOR MISS ' + mt[0]); blind++; return; }
  var rec2 = [], crashed = false;
  try { runSuite(loadAll(mutated), rec2, true, grpTag); }
  catch (e) { crashed = true; }
  /* A crash counts as caught no matter how many checks recorded first (the run_pwr2_engine
   * form) -- but a crash-only catch is REPORTED AS ITSELF rather than wearing a check's face. */
  var realReds = rec2.filter(function (r) { return !r.ok; }).length;
  var f2 = crashed ? 1 : (rec2.length ? realReds : 1);
  if (f2 === 0) { console.log('  BLIND TO  ' + mt[0] + '   <-- THIS GATE CANNOT SEE IT'); blind++; }
  else if (crashed && realReds === 0) {
    console.log('  caught    ' + mt[0].padEnd(70) + 'CRASH only -- no check red (coverage untested)');
  }
  else console.log('  caught    ' + mt[0].padEnd(70) + f2 + ' red');
});
loadAll();

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (mineReal.length - blind) + '/' + mineReal.length +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots') +
  (scopeBad ? '  ** ' + scopeBad + ' GROUP(S) NOT SELF-STANDING **' : ''));
/* printed BEFORE the tally line, never after: run_all scrapes the LAST token-bearing line. */
var nullFail = NULLS.report();
console.log('  ' + RUNNER_NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(fail > 0 || blind > 0 || scopeBad > 0 || nullFail > 0 || unowned.length > 0 ? 1 : 0);
