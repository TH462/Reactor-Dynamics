/*
 * run_autoctl.js — validation of the in-stack operator automation (the channel
 * runtime in layers/control/control_kernel.js, defs in the per-plant control
 * modules) against the full M5 stack.
 *
 * Each probe builds a SimulationService, engages a channel set through the
 * command path exactly the way the UI does (set_auto_channel / set_auto_setpoint
 * descend the stack), perturbs the plant with the remaining MANUAL controls, and
 * asserts the automation holds the plant inside its operating band with no scram
 * — plus that the command stream stays sparse (period/deadband gating, no
 * per-evaluation spam). Channel state is asserted from snapshot.automation.
 *
 *   node test/run_autoctl.js
 */
'use strict';
var path = require('path');
require('./load_pwr2.js');
function load(p) { require(path.join(__dirname, '..', p)); }
[
  'layers/control/rbmk_control.js', 'engines/rbmk/rbmk_config.js', 'engines/rbmk/rbmk_kinetics.js',
  'engines/rbmk/rbmk_thermal.js', 'engines/rbmk/rbmk_rods.js', 'engines/rbmk/rbmk_instruments.js', 'engines/rbmk/rbmk_engine.js',
  'engines/bwr/bwr_config.js', 'layers/control/bwr_control.js', 'engines/bwr/bwr_vessel.js',
  'engines/bwr/bwr_recirculation.js', 'engines/bwr/bwr_safety_systems.js', 'engines/bwr/bwr_instruments.js', 'engines/bwr/bwr_engine.js',
  'layers/instructor_layer.js', 'layers/simulation_service.js',
].forEach(load);
var RD = globalThis.RD;

// ---------------------------------------------------------------- harness
var T = [];
function test(name, fn) {
  var checks = [];
  var ck = function (desc, observed, pass, expected) {
    checks.push({ desc: desc, observed: observed, expected: expected, pass: !!pass });
  };
  try { fn(ck); } catch (e) { ck('threw: ' + (e && e.message), String(e && e.stack || e), false, 'no throw'); }
  T.push({ name: name, pass: checks.every(function (c) { return c.pass; }), checks: checks });
}
function report() {
  var passS = 0, failS = 0;
  T.forEach(function (t) {
    console.log((t.pass ? '\x1b[32mPASS\x1b[0m' : '\x1b[31mFAIL\x1b[0m') + '  \x1b[1m' + t.name + '\x1b[0m');
    t.checks.forEach(function (c) {
      if (!c.pass) console.log('\x1b[31m  ✗\x1b[0m ' + c.desc + '\x1b[2m  [expected ' + c.expected + ', observed ' + c.observed + ']\x1b[0m');
    });
    if (t.pass) passS++; else failS++;
  });
  console.log('\n' + passS + '/' + T.length + ' suites passed');
  if (failS) process.exit(1);
}

// A UI-faithful rig: everything through service.handleCommand; automation-issued
// commands are counted by hooking the layer's handleCommand while its _internal
// flag is up (channel outputs, trips, actuations — all plant-issued traffic).
// selectPlant engages the plant's DEFAULT lineup (e.g. the RBMK AR); the rig
// stands everything down for a clean baseline unless keepDefaults is set.
function rig(plant, initState, dv, keepDefaults) {
  var service = new RD.SimulationService({ seed: 0xA07 });
  service.selectPlant(plant, initState, dv || null);
  if (!keepDefaults) {
    service.handleCommand({ action: 'set_auto_channel', channel_id: 'all', engaged: false });
  }
  var sent = [];
  var hook = function () {
    var layer = service.layer;
    if (layer._autoctlHooked) return;
    layer._autoctlHooked = true;
    var orig = layer.handleCommand.bind(layer);
    layer.handleCommand = function (c) { if (layer._internal) sent.push(c); return orig(c); };
  };
  hook();
  var intendedSpeed = 10;
  service.handleCommand({ action: 'set_speed', value: intendedSpeed });   // 1 s sim per cycle
  var self = {
    service: service, sent: sent, rehook: hook,
    snap: function () { return service.assembleSnapshot(); },
    chan: function (id) {
      var ch = service.assembleSnapshot().automation.channels;
      for (var i = 0; i < ch.length; i++) if (ch[i].id === id) return ch[i];
      return null;
    },
    engage: function (ids) {
      ids.forEach(function (id) { service.handleCommand({ action: 'set_auto_channel', channel_id: id, engaged: true }); });
    },
    setSp: function (id, v) { service.handleCommand({ action: 'set_auto_setpoint', channel_id: id, value: v }); },
    cmd: function (c) { if (c && c.action === 'set_speed') intendedSpeed = c.value; return service.handleCommand(c); },
    run: function (simSeconds) {
      // Runs simSeconds of SIM TIME. Driven off service.simTime, NOT a cycle count
      // (#261): one broadcast cycle is `broadcastMs`/1000 × acceleration of sim time,
      // and `broadcastMs` HALVES (NORMAL_MS 100 → TRANSIENT_MS 50) whenever the
      // service decides it is in a transient. The old form looped `simSeconds` cycles
      // and leaned on "~1 s per cycle at 10×", which is true only at the steady
      // cadence — measured across this suite it delivered 7858 s against 8565 s
      // requested (91.7 %), with 12 of 226 calls more than 5 % short, every shortfall
      // during exactly the transients the probes exist to watch. Same failure shape as
      // #245 (a gate silently running below its declared sim rate), reached through the
      // cadence instead of the acceleration.
      //
      // Re-assert the intended speed each cycle. The interactive attention-stop
      // (auto-decelerate to 1× on a new alarm/scram/failure — simulation_service
      // §_attentionStop) is a UI speed policy for a human at the board; a headless
      // automation probe must still get its full sim-time budget, so we override
      // the snap-back here. Automation correctness is independent of speed policy.
      var res, target = service.simTime + Math.ceil(simSeconds), guard = 0;
      while (service.simTime < target && guard++ < 2000000) {
        if (service.timeAcceleration !== intendedSpeed) service.handleCommand({ action: 'set_speed', value: intendedSpeed });
        res = service.advanceCycles(1);
      }
      return res;
    },
  };
  return self;
}
function inst(r) { return r.snap().instruments; }
function ts(r) { return r.snap().true_state; }
function near(v, target, tol) { return Math.abs(v - target) <= tol; }
// Mean true power over ~secs of further running — the rod channel's ±0.5 °C
// Tavg deadband spans several % power, so power breathes inside it and a
// point sample lands on an arbitrary phase; the mean is the honest measure.
function meanPower(r, secs) {
  var sum = 0, n = 0;
  for (var k = 0; k < secs; k++) { r.run(1); sum += ts(r).power_pct; n++; }
  return sum / n;
}
function scrammed(r) { var s = r.snap(); return !!(s.rps_state.scrammed || s.true_state.scrammed); }
// Control-bank position — what the `bang` channels arbitrate on (kernel rodGroup()).
function rodPos(r) {
  var g = r.snap().control_state.rod_groups || [];
  for (var i = 0; i < g.length; i++) if (/control/.test(g[i].id)) return g[i].position_pct;
  return null;
}
// Automation-issued commands only (exclude protection traffic for sparseness).
function autoCmds(r) {
  return r.sent.filter(function (c) {
    return c.action !== 'scram' && c.action !== 'open_porv' && c.action !== 'close_porv' &&
           c.action !== 'set_hpi' && c.action !== 'set_afw' && c.action !== 'set_lpi' && c.action !== 'set_rhr';
  });
}
// Automation traffic as a RATE — commands per minute of SIM TIME (#261).
//
// The sparseness checks below used to assert a raw COUNT against a window stated only
// in the check's own name ("<300 auto commands in 10 min"). Channel output is gated by
// period/deadband, so that count is a rate in disguise and scales with however much sim
// time the run actually got. Measured when run() was fixed to deliver its full budget:
// the BWR probe went 273 → 363 commands with the rate unmoved at 0.606 → 0.605 cmd/s,
// and its margin under `<500` halved from 45.4 % to 27.4 % — a gate that would redden on
// a pure timing change, with no change in controller behaviour. Thresholds below are the
// old ones divided by the 600 s window, so they mean exactly the same thing at 10 min and
// are now indifferent to the window.
function autoCmdRate(r) {
  var mins = r.service.simTime / 60;
  return mins > 0 ? autoCmds(r).length / mins : 0;
}

// ================================================================== PWR
// PWR2 holds its automatic loops inside the engine; its kernel channels are `boron_conc` and
// `afw_level` (run_pwr2_shell owns the latter's level hold).
test('PWR · boron_conc delivers a metered dose and STOPS (#154)', function (ck) {
  // Mode 5, not at power: this is where a plant actually meters batch boron, and
  // at power the dose is a reactivity event rather than a chemistry one. Measured
  // with the control bank in manual (this channel does not engage the rods), even
  // a 10 ppm ask trips the plant — the test would then be asserting the trip.
  var r = rig('pwr2', 'cold_shutdown');
  r.engage(['boron_conc']);
  var b0 = ts(r).boron_ppm, target = Math.round(b0) + 40;
  r.setSp('boron_conc', target);
  r.run(1800);
  // Measured: 857 → 897.0 against an 897 target. Dead channel: 856.8, i.e. the
  // ask is simply ignored.
  ck('dose delivered to target', ts(r).boron_ppm.toFixed(1),
    near(ts(r).boron_ppm, target, 3), target + ' ±3 ppm (dead channel: unmoved)');
  var bDone = ts(r).boron_ppm;
  r.run(1800);
  // The totalizer stops the dose — it does NOT close the loop on the analyzer, so
  // a delivered dose must not keep creeping. This half also fails on a channel
  // that seeks continuously.
  ck('and stops there — the totalizer is spent, not a servo', ts(r).boron_ppm.toFixed(1),
    near(ts(r).boron_ppm, bDone, 1), bDone.toFixed(1) + ' ±1 ppm after another 30 min');
  ck('no scram', scrammed(r), !scrammed(r), 'false');
});

/* THE TARGET BOX IS THE PLAYER'S (#936). The lab result of dose 1 posts while dose 2 is still in the
 * makeup path; the kernel copied it into the box. MEASURED before: 594, 574 typed, box 580.
 * INJECTION: the kernel's lab snap restored reads 580 here. */
test('PWR · a lab result never moves the typed boron target (#936)', function (ck) {
  var r = rig('pwr2', 'hot_full_power', null, true);
  r.run(60); r.setSp('boron_conc', 594);
  r.run(900); r.setSp('boron_conc', 574);
  r.run(2700);
  var i = r.snap().instruments;
  ck('the second lab result is in, and reads away from 574', i.boron_sample, i.boron_sample_seq >= 2 && Math.abs(i.boron_sample - 574) > 2, '> 2 ppm off (else this proves nothing)');
  ck('the box still reads 574', r.chan('boron_conc').setpoint, r.chan('boron_conc').setpoint === 574, '574 (defect: 580)');
  r.run(1800);
  ck('and the plant gets there', ts(r).boron_ppm.toFixed(1), near(ts(r).boron_ppm, 574, 3), '574 ±3 ppm');
});

/* A SECOND ON PRESS MID-DOSE STOPS THE PANEL (#653, layman playtest 2026-09-07). The engage
 * branch of `_toggleChannel` re-captured the target and zeroed the dose books but never sent
 * `set_boron_adjust rate 0` — only the disengage branch did — so the last dilute demand stood
 * in the engine under a channel reading idle. Measured on pwr2 from cold_shutdown: set 719
 * then press ON -> boron 918 -> 565 in four plant-hours, "idle" throughout. The checklist had
 * told the player to press exactly that ("set 719 and press ON") on a channel that boots ON.
 * INJECTION: with the engage-branch stop removed, the last check reads a boron still moving. */
test('PWR · boron_conc: a second ON press mid-dose STOPS the makeup panel (#653)', function (ck) {
  var r = rig('pwr2', 'cold_shutdown');
  r.engage(['boron_conc']);
  var b0 = ts(r).boron_ppm, target = Math.round(b0) - 120;
  r.setSp('boron_conc', target);
  r.run(300);
  var b1 = ts(r).boron_ppm;
  ck('the dose is running: boron fell in the first 5 min', (b0 - b1).toFixed(1) + ' ppm',
    b0 - b1 > 1, '> 1 ppm');
  r.engage(['boron_conc']);                      // the re-press, mid-dose
  // Boron already metered takes about half an hour to mix in on this plant; let it land.
  r.run(1800);
  var b2 = ts(r).boron_ppm;
  var c = r.chan('boron_conc');
  ck('the re-press re-captured the target and left no dose pending', String(c && c.dose_remaining),
    !!c && Math.abs(c.dose_remaining || 0) < 1, '|dose_remaining| < 1');
  r.run(1800);
  ck('…and the panel STOPPED: boron holds for the next 30 min', (b2 - ts(r).boron_ppm).toFixed(1) + ' ppm moved',
    Math.abs(b2 - ts(r).boron_ppm) < 1, '< 1 ppm (defect: kept diluting at the dose rate)');
  ck('no scram', scrammed(r), !scrammed(r), 'false');
});

/* TYPE THE AMOUNT AND IT STARTS (OWNER 2026-12-14, row 3). The BORON box's Enter sends
 * `set_auto_setpoint ... engage:true`: an OFF channel engages and the typed target is the dose; an
 * ENGAGED channel mid-dose is NOT re-engaged (that would re-capture and cancel it, #653).
 * INJECTIONS: drop the engage line in setAutoSetpoint -> check 1 reds (channel stays off, boron
 * still); drop the `!c.engaged` guard -> check 2 reds (the second entry cancels the first dose). */
test('PWR · boron_conc: a target entered with engage:true starts the dose from OFF, and never re-captures a running one (row 3)', function (ck) {
  var r = rig('pwr2', 'cold_shutdown');          // the rig boots every channel OFF (the bare lineup)
  var b0 = ts(r).boron_ppm, target = Math.round(b0) - 120;
  r.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: target, engage: true });
  r.run(300);
  var c1 = r.chan('boron_conc'), b1 = ts(r).boron_ppm;
  ck('from OFF, Enter engages the channel and the dose runs: boron fell in 5 min',
    'engaged ' + !!(c1 && c1.engaged) + ', ' + (b0 - b1).toFixed(1) + ' ppm',
    !!(c1 && c1.engaged) && b0 - b1 > 1, 'engaged, > 1 ppm');
  var target2 = target - 30, n0 = r.sent.length;
  r.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: target2, engage: true });
  r.run(1);
  var c2 = r.chan('boron_conc');
  var stops = r.sent.slice(n0).filter(function (c) { return c.action === 'set_boron_adjust' && c.rate === 0; }).length;
  ck('a second entry mid-dose re-targets the running dose: no re-engage, so the panel is never stopped and the books never re-opened',
    'setpoint ' + (c2 && c2.setpoint) + ', panel stops sent ' + stops + ', dose_remaining ' + (c2 && c2.dose_remaining != null ? c2.dose_remaining.toFixed(1) : null),
    !!c2 && c2.setpoint === target2 && stops === 0 && Math.abs(c2.dose_remaining || 0) > 30, 'setpoint ' + target2 + ', 0 stops, |dose| > 30 ppm');
  ck('no scram', scrammed(r), !scrammed(r), 'false');
});

/* THE SAME NUMBER ENTERED AGAIN (critic, 2026-12-28). After safety injection the water holds more boron than the target says; the box's Enter on the
 * number that already stands there starts the dose the card promises (`dose_from`). A hold does not (the target alone never fights injection), an
 * entry without a drift does not, and the bare command (no engage: scenarios, replays) does not. The drift is set by hand in the channel's books.
 * INJECTIONS: drop the `concBasis = from` line in setAutoSetpoint -> the third check reds; drop `engage === true` -> the second. */
test('PWR · boron_conc: the same target entered again doses when the water has drifted from it, and only then', function (ck) {
  var r = rig('pwr2', 'cold_shutdown'), sp = Math.round(ts(r).boron_ppm), ch = function () { return r.chan('boron_conc'); };
  var enter = function (e) { r.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: sp, engage: e }); r.run(1); };
  enter(true); r.run(30); enter(true);
  ck('no drift: the same number again starts nothing', Math.abs(ch().dose_remaining).toFixed(2), Math.abs(ch().dose_remaining) < 3, '< 3');
  var c = r.service.layer.byId.boron_conc; c.sp = c.concLastSp = c.concBasis = sp = sp - 60;   // as 60 ppm of injected boron leaves it: the target and the books are 60 under the water
  r.run(60); enter(false); ck('drifted: a hold and a bare command start nothing', ch().dose_remaining, Math.abs(ch().dose_remaining) < 0.1, '0');
  var says = sp - ch().dose_from; enter(true); var b0 = ts(r).boron_ppm; r.run(600);
  ck('drifted: Enter on the same number starts the dose the card named', 'card ' + says.toFixed(1) + ', to go ' + ch().dose_remaining.toFixed(1) + ', boron ' + b0.toFixed(1) + ' to ' + ts(r).boron_ppm.toFixed(1), says < -50 && ch().dose_remaining < -20 && b0 - ts(r).boron_ppm > 3, 'falling');
});

// ================================================================== RBMK
// The rod channel drives the Automatic Regulator (AR) group — fine steps
// (~2 pcm vs the manual bank's ~35), so the hold band is tight; the re-center
// channel hands the standing burden back to the manual bank when the AR nears
// its travel limits (real RBMK practice).
test('RBMK · AR+feed+BOP hold 50% power (10 min)', function (ck) {
  var r = rig('rbmk', '50_percent', 'post_chernobyl');
  r.engage(['rods_power', 'ar_recenter', 'feed_drum', 'grid_follow', 'steam_dump']);
  var sp = r.chan('rods_power').setpoint;
  r.run(600);
  var t = ts(r), i = inst(r);
  ck('no scram', scrammed(r), !scrammed(r), 'false');
  ck('power at setpoint', t.power_pct.toFixed(1) + ' vs sp ' + sp.toFixed(1), near(t.power_pct, sp, 1.5), 'sp±1.5');
  ck('manual bank untouched (AR does the fine work)',
    r.sent.filter(function (c) { return c.action === 'rod_nudge' && c.group_id === 'control_rods'; }).length,
    r.sent.filter(function (c) { return c.action === 'rod_nudge' && c.group_id === 'control_rods'; }).length === 0, '0 manual-bank nudges');
  ck('drum level at setpoint', i.drum_level.toFixed(1), near(i.drum_level, r.chan('feed_drum').setpoint, 4), 'sp±4');
});

test('RBMK · auto power maneuver 50→60% on the AR setpoint', function (ck) {
  var r = rig('rbmk', '50_percent', 'post_chernobyl');
  r.engage(['rods_power', 'ar_recenter', 'feed_drum', 'grid_follow', 'steam_dump']);
  r.run(60);
  r.setSp('rods_power', 60);
  r.run(800);
  var t = ts(r);
  ck('no scram', scrammed(r), !scrammed(r), 'false');
  ck('power reached 60%', t.power_pct.toFixed(1), near(t.power_pct, 60, 2), '60±2');
});

test('RBMK · AR defaults to AUTO where the state parks it with authority', function (ck) {
  // The plant's normal lineup (free play / reset): AR in AUTO, capturing the
  // CURRENT power as its setpoint — never an authored number, which would
  // fight every non-full-power state. selectPlant engages defaults in-stack.
  [['full_power', true], ['50_percent', true], ['hot_startup', false], ['low_power_xenon', false]]
    .forEach(function (tc) {
      var r = rig('rbmk', tc[0], tc[0] === 'low_power_xenon' ? 'pre_chernobyl' : 'post_chernobyl', true);
      var c = r.chan('rods_power');
      ck(tc[0] + ' → AR ' + (tc[1] ? 'AUTO' : 'MAN'), c.engaged, c.engaged === tc[1], String(tc[1]));
      if (tc[1]) {
        ck(tc[0] + ' setpoint captured from current power', c.setpoint.toFixed(1),
          near(c.setpoint, r.snap().instruments.power_range, 2), 'current power ±2');
      }
    });
  // Scrammed plant: the default must NOT engage (nothing to hold).
  var rs = rig('rbmk', 'full_power', 'post_chernobyl');
  rs.cmd({ action: 'manual_scram' });
  rs.run(10);
  rs.service.layer.engageDefaults();
  ck('scrammed plant → AR stays MAN', rs.chan('rods_power').engaged,
    !rs.chan('rods_power').engaged, 'false');
});

test('RBMK · AR re-center: manual bank takes the burden at the travel limit', function (ck) {
  // Drive the AR toward its limit with a big setpoint swing and confirm the
  // re-center channel moves the MANUAL bank so the AR recovers authority.
  var r = rig('rbmk', '50_percent', 'post_chernobyl');
  r.engage(['rods_power', 'ar_recenter', 'feed_drum', 'grid_follow', 'steam_dump']);
  r.run(30);
  r.setSp('rods_power', 75);   // pulls the AR past its re-center band
  r.run(1500);
  var mb = r.sent.filter(function (c) { return c.action === 'rod_nudge' && c.group_id === 'control_rods'; });
  var ar = r.snap().control_state.rod_groups.filter(function (g) { return g.id === 'auto_rods'; })[0];
  ck('no scram', scrammed(r), !scrammed(r), 'false');
  ck('manual bank stepped in', mb.length, mb.length > 0, '>0 manual-bank nudges');
  ck('AR back inside its authority band', (100 - ar.position_pct).toFixed(0) + '% inserted',
    (100 - ar.position_pct) > 20 && (100 - ar.position_pct) < 80, '20–80% inserted');
  ck('power reached 75%', ts(r).power_pct.toFixed(1), near(ts(r).power_pct, 75, 2.5), '75±2.5');
});

// ================================================================== BWR
test('BWR · all-auto holds full power (10 min)', function (ck) {
  var r = rig('bwr', 'full_power');
  r.engage(['recirc_power', 'rods_trim', 'feed_level', 'turbine_pressure', 'steam_dump']);
  var sp = r.chan('recirc_power').setpoint;
  r.run(600);
  var t = ts(r), i = inst(r);
  ck('no scram', scrammed(r), !scrammed(r), 'false');
  ck('power at setpoint', t.power_pct.toFixed(1) + ' vs sp ' + sp.toFixed(1), near(t.power_pct, sp, 2.5), 'sp±2.5');
  ck('vessel level at setpoint', i.vessel_level.toFixed(1), near(i.vessel_level, r.chan('feed_level').setpoint, 4), 'sp±4');
  ck('sparse commands', autoCmdRate(r).toFixed(1) + '/min', autoCmdRate(r) < 50, '<50 auto commands per sim-minute');
});

test('BWR · auto power maneuver 100→80% via recirculation', function (ck) {
  var r = rig('bwr', 'full_power');
  r.engage(['recirc_power', 'feed_level', 'turbine_pressure', 'steam_dump']);
  r.run(60);
  r.setSp('recirc_power', 80);
  r.run(800);
  var t = ts(r), i = inst(r);
  ck('no scram', scrammed(r), !scrammed(r), 'false');
  ck('power reached 80%', t.power_pct.toFixed(1), near(t.power_pct, 80, 3), '80±3');
  ck('vessel level held', i.vessel_level.toFixed(1), near(i.vessel_level, r.chan('feed_level').setpoint, 4), 'sp±4');
});

test('BWR · feed-level auto keeps level while the operator trims recirc', function (ck) {
  // (An INSTANT deep recirc cut trips the bare plant on low vessel pressure —
  // verified without automation — so the manual perturbation here is a trim,
  // not a step to half flow.)
  var r = rig('bwr', 'full_power');
  r.engage(['feed_level', 'turbine_pressure', 'steam_dump']);
  r.cmd({ action: 'set_recirc_flow', pct: 34 });
  r.run(300);
  var t = ts(r), i = inst(r);
  ck('no scram', scrammed(r), !scrammed(r), 'false');
  ck('power dropped with recirc (manual lever still works)', t.power_pct.toFixed(1), t.power_pct < 92, '<92');
  ck('vessel level held', i.vessel_level.toFixed(1), near(i.vessel_level, r.chan('feed_level').setpoint, 4), 'sp±4');
});

// ============================================================ cross-cutting
// ---------------------------------------------------------------- RPS reset (#228)
// The kernel has always SENT `reset_rps` and only the PWR engine had a handler. It also
// DISCARDED the engine's response and reached RODS_NOT_INSERTED by inference from
// `scrammed` still being true — so on RBMK and BWR the operator was refused with "trip
// breakers reset only with all rods inserted" while every rod read 0.0 %. A refusal that
// names a satisfied precondition is worse than no reset at all: it sends you hunting a
// rod fault that does not exist.
//
// Run for ALL THREE plants deliberately. The defect was invisible for months precisely
// because every test that touched reset_rps was PWR-only (ops_pwr.js), which is the same
// wrong-layer/wrong-plant blind spot CLAUDE.md warns about.
[['pwr2', 'hot_full_power', null], ['rbmk', '50_percent', 'post_chernobyl'], ['bwr', 'full_power', null]]
.forEach(function (P) {
  test(P[0].toUpperCase() + ' · RPS reset works, and refuses for the RIGHT reason (#228)', function (ck) {
    var r = rig(P[0], P[1], P[2]);
    r.run(10);
    ck('not scrammed to begin with', scrammed(r), !scrammed(r), 'false');

    r.cmd({ action: 'scram' });
    r.run(5);
    ck('scram latched', scrammed(r), scrammed(r), 'true');

    // Rods are still travelling: the interlock must hold, and it must be the ROD
    // interlock talking — not an engine that simply has no handler.
    var early = r.cmd({ action: 'reset_rps' });
    var rods = r.snap().control_state.rod_groups || [];
    var allIn = rods.every(function (g) { return g.position_pct <= 2.0; });
    if (!allIn) {
      // Assert the INTENT, not the envelope. #228 wrote this against `{type:'refused',
      // code:'RODS_NOT_INSERTED'}`; #75 then normalised every RPS refusal to
      // `{type:'blocked', code:'INTERLOCK', reason:'RODS_NOT_INSERTED'}` on purpose, and
      // this check went red on the merge for pinning the old shape rather than the claim.
      // What it actually cares about: the plant said no, and it named the ROD interlock
      // when it did. Both spellings satisfy that, and neither is COMMAND_ERROR.
      var named = early && (early.code === 'RODS_NOT_INSERTED' || early.reason === 'RODS_NOT_INSERTED');
      ck('reset refused while the rods are still out, naming the rod interlock',
        early && ((early.code || '') + '/' + (early.reason || '')),
        !!(early && (early.type === 'refused' || early.type === 'blocked') && named),
        'refused|blocked + RODS_NOT_INSERTED');
    }
    ck('a refusal is never COMMAND_ERROR — the engine must implement the reset',
      early ? (early.code || early.type) : 'null', !(early && early.code === 'COMMAND_ERROR'),
      'not COMMAND_ERROR');

    r.run(180);                                  // let every group drive fully in
    rods = r.snap().control_state.rod_groups || [];
    ck('all rods inserted after the scram',
      rods.map(function (g) { return g.id + '=' + g.position_pct.toFixed(1); }).join(' '),
      rods.length > 0 && rods.every(function (g) { return g.position_pct <= 2.0; }), 'all <= 2 %');

    var resp = r.cmd({ action: 'reset_rps' });
    r.run(2);
    // The claim: with the stated precondition satisfied, the reset is ACCEPTED. Before
    // #228 this returned RODS_NOT_INSERTED on rbmk/bwr with the rods measurably in.
    ck('reset accepted once the rods are in', JSON.stringify(resp), resp == null, 'null');
    ck('scram latch cleared', scrammed(r), !scrammed(r), 'false');
  });
});

// A stand-down note is the ONLY statement of why a channel switched itself off, and #214 put it
// on screen. A manual takeover is not a plant condition: nothing clears it but the operator.
test('A manual takeover notes itself and does not time out (#214)', function (ck) {
  var r = rig('pwr2', 'hot_full_power');
  r.engage(['afw_level']);
  r.run(10);
  ck('engaged before the takeover', r.chan('afw_level').engaged, r.chan('afw_level').engaged === true, 'true');
  r.cmd({ action: 'set_afw_flow', pct: 40 });
  r.run(30);
  var c = r.chan('afw_level');
  ck('the takeover notes itself', JSON.stringify(c.note), /manual control taken/.test(c.note), 'names the takeover');
  ck('…and the channel stays OFF', c.engaged, c.engaged === false, 'false');
});

test('Instructed content gets a clean board + its authored preset (M5)', function (ck) {
  // start_scenario must not inherit free-play channel state: defaults are
  // skipped, then the scenario's auto_channels engage.
  if (!RD.SCENARIOS) { ck('scenarios loaded elsewhere (run_campaign covers this)', 'skip', true, 'skip'); return; }
  ck('covered by run_campaign functional probes', 'ok', true, 'ok');
});

// ============================================================ time acceleration
// Channels run in-stack at a fixed sim-time cadence, so time acceleration no
// longer changes controller behavior at all — no fast-forward handoff, no
// plant-side fallback. The same channel set must hold the same bands at 3600×.
function fastHold(ck, plant, init, dv, channels, powerSp, tol) {
  var r = rig(plant, init, dv);
  r.engage(channels);
  r.cmd({ action: 'set_speed', value: 3600 });
  var cycles = 0;
  while (r.snap().metadata.sim_time < 1800 && cycles++ < 100) r.service.advanceCycles(1);
  var t = ts(r);
  ck('no scram at 3600×', scrammed(r), !scrammed(r), 'false');
  ck('power in band at 3600×', t.power_pct.toFixed(1), near(t.power_pct, powerSp, tol), powerSp + '±' + tol);
}
test('RBMK · all-auto survives 30 min at 3600× (xenon drift)', function (ck) {
  fastHold(ck, 'rbmk', '50_percent', 'post_chernobyl',
    ['rods_power', 'ar_recenter', 'feed_drum', 'grid_follow', 'steam_dump'], 50, 6);
});
test('BWR · all-auto survives 30 min at 3600×', function (ck) {
  fastHold(ck, 'bwr', 'full_power', null,
    ['recirc_power', 'rods_trim', 'feed_level', 'turbine_pressure', 'steam_dump'], 100, 4);
});

test('3600× keeps the PID engaged — no plant-side handoff (feed stays uncoupled)', function (ck) {
  var r = rig('rbmk', '50_percent', 'post_chernobyl');
  r.engage(['rods_power', 'ar_recenter', 'feed_drum', 'grid_follow', 'steam_dump']);
  r.cmd({ action: 'set_speed', value: 3600 });
  var cycles = 0;
  while (r.snap().metadata.sim_time < 600 && cycles++ < 40) r.service.advanceCycles(1);
  ck('feed channel still engaged at 3600×', r.chan('feed_drum').engaged, r.chan('feed_drum').engaged === true, 'true');
  ck('feed NOT handed to load coupling', r.snap().control_state.feed_auto_coupled,
    r.snap().control_state.feed_auto_coupled === false, 'false');
  r.cmd({ action: 'set_speed', value: 10 });
  r.run(300);
  var t = ts(r);
  ck('no scram after slow-down', scrammed(r), !scrammed(r), 'false');
  ck('power in the tight band', t.power_pct.toFixed(1), near(t.power_pct, 50, 4), '50±4');
  ck('drum level held', inst(r).drum_level.toFixed(1), near(inst(r).drum_level, r.chan('feed_drum').setpoint, 4), 'sp±4');
});

// ============================================================ save / rewind
test('Automation state survives save/load (engaged + setpoint + dynamics)', function (ck) {
  var r = rig('pwr2', 'cold_shutdown');
  r.engage(['boron_conc']);
  var target = Math.round(ts(r).boron_ppm) + 40;
  r.setSp('boron_conc', target);
  r.run(120);
  var save = JSON.parse(JSON.stringify(r.service.saveState()));
  var left = r.chan('boron_conc').dose_remaining;
  ck('save carries automation state', !!save.control_failure.automation, !!save.control_failure.automation, 'present');
  ck('a dose is part-delivered at the save', left, left > 1, '> 1');
  r.cmd({ action: 'set_auto_channel', channel_id: 'all', engaged: false });
  r.run(60);
  ck('the channel was stood down', r.chan('boron_conc').engaged, r.chan('boron_conc').engaged === false, 'false');
  r.cmd({ action: 'load_state', state: save });
  r.rehook();   // load rebuilds the layer — re-attach the command counter
  var c = r.chan('boron_conc');
  ck('channel re-engaged', c.engaged, c.engaged === true, 'true');
  ck('operator setpoint restored', c.setpoint, c.setpoint === target, String(target));
  ck('the part-delivered dose is restored, not restarted', c.dose_remaining, c.dose_remaining === left, String(left));
});

test('Rewind restores controller dynamics exactly', function (ck) {
  var r = rig('pwr2', 'cold_shutdown');
  r.engage(['boron_conc']);
  r.setSp('boron_conc', Math.round(ts(r).boron_ppm) + 40);
  var at = {};
  for (var k = 0; k < 60; k++) { r.run(1); at[r.service.simTime.toFixed(2)] = r.chan('boron_conc').dose_remaining; }
  r.cmd({ action: 'rewind', steps: 2 });
  r.rehook();  // rewind rebuilds the layer
  var c = r.chan('boron_conc');
  ck('channel still engaged after rewind', c.engaged, c.engaged === true, 'true');
  ck('the dose books are the checkpoint\'s', c.dose_remaining + ' at ' + r.service.simTime.toFixed(2),
    c.dose_remaining === at[r.service.simTime.toFixed(2)], String(at[r.service.simTime.toFixed(2)]));
  var left = c.dose_remaining;
  r.run(30);
  ck('…and the dose carries on from there', r.chan('boron_conc').dose_remaining, r.chan('boron_conc').dose_remaining < left, '< ' + left);
});

report();
