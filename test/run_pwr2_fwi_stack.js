/*
 * run_pwr2_fwi_stack.js — the post-trip feedwater isolation (P-4 + low Tavg, #818), FULL STACK.
 *
 * WHY THIS RUNNER EXISTS. run_pwr2_protection proves the SIGNAL (pwr2_protection, a pure module:
 * setpoint, the reactor-trip coincidence, unlatched). Nothing asserted what the signal DOES to the
 * plant the player drives — the engine's valve closure (pwr2_engine `if (ptr.fwi_lo_tavg) ...`) and
 * the shell's refusal of a main feed restore while it stands. This rides the shipped stack
 * (SimulationService + control kernel + PWR2 shell) from hot full power through a manual trip.
 *
 * WHAT IT ASSERTS (each the claim, not the output):
 *   1. a manual trip from full power isolates main feedwater on its own: the signal stands, the
 *      board's MFW ISOLATED indication is lit, and delivered main feed is under 5 % of rated;
 *   2. both auxiliary feedwater pumps run (the signal starts them — pwr2_protection's declared
 *      stand-in for the shrink-driven low-low start this steam generator does not reproduce);
 *   3. a RESTORE of main feed is refused BY NAME while the signal stands, and changes nothing;
 *   4. NON-LATCHING: once the reactor trip is reset the signal clears, the valves stay shut (no
 *      automatic restoration), and the operator's restore is then accepted and feed flows;
 *   6. an accepted AUX FEED STOP holds while Tavg flickers on its setpoint (#906);
 *   7. ...and the pumps still come back on low-low level, hands off (#906 review, HIGH-1), with the selector in AUTO;
 *   8. THE SELECTOR (owner, 2026-12-23), by hand first, then the automatic starts: STOP keeps every start signal from
 *      starting a pump, AUTO lets each do it, AUTO starts the motor-driven pump only with main feed out of service;
 *   9. HIGH LEVEL: main feed isolated at 90 %, then RESTORE and AUTO just under it does not fill the generator to a second isolation (#810);
 *   5. the control: an untripped full-power plant never isolates.
 *
 * MEASURED 2026-10-02 (hot full power, manual trip at 10 s, 10x): indicated Tavg 577.9 degF at
 * +5 s, 554.8 at +30, 552.5 at +120 (setpoint 554 degF / 290.0 degC); delivered main feed 0.029
 * of rated at +30, 0.000 from +120; the restore after the trip reset delivers 0.262 within 30 s.
 *
 * MUTATIONS: each is replayed in a child process that loads the mutated source; a mutation the
 * clean checks do not turn red is a FAILED check here. `--no-mutations` skips them (forced
 * non-zero: never a baseline).
 *
 * Run: node test/run_pwr2_fwi_stack.js
 */
'use strict';
var path = require('path'), fs = require('fs'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var FILES = ['engines/load_mode.js', 'engines/pwr/pwr_config.js',
  'layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js',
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
  'layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js'];

var MUTATIONS = [
  ['a second shut-off after RESTORE is not marked',
   'engines/pwr2/pwr2_engine.js', 'eng.pt.fwi_after_reset = true;', ''],
  ['every shut-off after a RESTORE is called a second one, however far the level came down',
   'engines/pwr2/pwr2_protection.js', '< SGLL.hi_hi_frac - FWI_AGAIN_BAND) pr.fwi_after_reset = false;', '< 0) pr.fwi_after_reset = false;'],
  ['the clock is not slowed for a second shut-off',
   'layers/simulation_service.js', "if (faRose) return 'feed_again';", ''],
  ['the engine never closes the valves on the signal (the isolation line dropped)',
   'engines/pwr2/pwr2_engine.js', '    if (ptr.fwi_lo_tavg) eng.fw.isolated = true;', '    if (false) eng.fw.isolated = true;'],
  ['the shell lets a main feed restore through while the signal stands',
   'engines/pwr2/pwr2_shell.js', '        if (e.pt.fwi_lo_tavg) {\n          throw', '        if (false) {\n          throw'],
  ['the signal latches (never clears after the trip reset)',
   'engines/pwr2/pwr2_protection.js', 'pr.fwi_lo_tavg = !!(pr.reactor_trip && tavgOk', 'pr.fwi_lo_tavg = !!pr.fwi_lo_tavg || !!(pr.reactor_trip && tavgOk'],
  ['the signal no longer starts the motor-driven auxiliary feedwater pump',
   'engines/pwr2/pwr2_protection.js', "pr.afas_mdafw = true; pr.afas_mdafw_cause = 'fwi_lo_tavg';", "pr.afas_mdafw_cause = 'fwi_lo_tavg';"],
  ['the signal no longer starts the turbine-driven auxiliary feedwater pump',
   'engines/pwr2/pwr2_protection.js', "pr.afas_tdafw = true; pr.afas_tdafw_cause = 'fwi_lo_tavg';", "pr.afas_tdafw_cause = 'fwi_lo_tavg';"],
  ['an aux feed STOP is undone by the first Tavg sample over the setpoint (#906)',
   'engines/pwr2/pwr2_protection.js', '    if (pr.afas_rearm_block) pr.afas_tavg_block = true;', ''],
  ['a standing low-Tavg signal holds the aux feed re-arm block forever (the old line, #906 HIGH-1)',
   'engines/pwr2/pwr2_protection.js', '    if (!aSig || (aSig &', '    if ((!pr.afas_mdafw_live && !pr.afas_tdafw_live) || (false &'],
  ['STOP leaves the automatic starts armed (as it was until 2026-12-23)',
   'engines/pwr2/pwr2_protection.js', '    if (drivers.afw_auto === false) pr.afas_rearm_block = true;', ''],
  ['the selector is not handed to the protection', 'engines/pwr2/pwr2_engine.js', '      afw_auto: eng.aw.auto,\n', ''],
  ['AUTO starts the pump with main feed in service', 'engines/pwr2/pwr2_shell.js', 'var standby = EN.mainFeedInService(e);', 'var standby = false;'],
  ['AUTO never starts the pump', 'engines/pwr2/pwr2_shell.js', 'var standby = EN.mainFeedInService(e);', 'var standby = true;'],
  ['AUTO does not honour a signal that still stands', 'engines/pwr2/pwr2_engine.js', 'if (value) eng.pt.afas_rearm_block = false; break;', 'break;'],
  ['the cold plant boots armed', 'engines/pwr2/pwr2_engine.js', '      eng.aw.auto = false;\n', ''],
  ['AUTO taken over above 65 % works to the level it finds and keeps feeding (#810)', 'engines/pwr2/pwr2_feedwater.js',
   'Math.min(fw.lvlSp, FW.program_pct)) - fw.lvlLag', 'fw.lvlSp) - fw.lvlLag'],
  ['a reset feed isolation arms again on one sample under 90 % (as it was until 1.12.1)', 'engines/pwr2/pwr2_protection.js', 'if (pr.fwi_quiet_s >= FWI_REARM.quiet_s ||', 'if (!pr.fwi_live ||'],
  ['a level that stands over 90 % never arms it', 'engines/pwr2/pwr2_protection.js', 'pr.fwi_over_s >= FWI_REARM.over_s', 'false'],
  ['a level that climbs again never arms it', 'engines/pwr2/pwr2_protection.js', '(pr.fwi_live && lvOk &&', '(false && lvOk &&'],
  ['an old save loads disarmed', 'engines/pwr2/pwr2_shell.js', 'if (e.aw && e.aw.auto === undefined) e.aw.auto = true;', 'if (e.aw && e.aw.auto === undefined) e.aw.auto = false;'],
];

var MUT_IX = process.env.RD_FWI_MUT != null ? +process.env.RD_FWI_MUT : -1;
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
  svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
  svc.runTo = function (t) { var s = null; while (svc.simTime < t) s = svc.tick(); return s || svc.assembleSnapshot(); };
  return svc;
}
function F(c) { return (c * 9 / 5 + 32).toFixed(1) + ' degF'; }
function tryCmd(svc, c) { try { var r = svc.handleCommand(c); return r && r.type === 'blocked' ? { err: r.message } : { r: r }; } catch (e) { return { err: String(e && e.message || e) }; } }

// ---------------------------------------------------------------- 5. control: no trip, no isolation
(function () {
  var svc = boot(), e = svc.engine.eng, s = svc.runTo(70);
  ck('control: an untripped full-power plant does not isolate main feed (70 s)',
     e.pt.fwi_lo_tavg !== true && s.instruments.mfw_isolated !== true && e.fw.feed_frac > 0.9,
     'feed ' + e.fw.feed_frac.toFixed(3) + ' of rated');
})();

// ---------------------------------------------------------------- 1-4. manual trip from full power
(function () {
  var svc = boot(), e = svc.engine.eng;
  svc.runTo(10);
  svc.handleCommand({ action: 'scram' });
  var s = svc.runTo(10 + 120);
  ck('manual trip from full power: the P-4 + low Tavg signal stands by +120 s',
     e.pt.fwi_lo_tavg === true, 'indicated Tavg ' + F(s.instruments.tavg));
  ck('...and the board reads main feedwater ISOLATED', s.instruments.mfw_isolated === true, String(s.instruments.mfw_isolated));
  var f120 = e.fw.feed_frac;
  s = svc.runTo(10 + 300);
  ck('...and delivered main feed is under 5 % of rated (+120 s and +300 s)',
     f120 < 0.05 && e.fw.feed_frac < 0.05 && s.instruments.fw_flow < 0.05,
     'engine ' + f120.toFixed(3) + ' / ' + e.fw.feed_frac.toFixed(3) + ', indicated ' + s.instruments.fw_flow.toFixed(3));
  ck('...and BOTH auxiliary feedwater pumps run (the board lamp lit; motor-driven and turbine-driven)',
     s.instruments.afw_pump_running === true && e.aw.mdafwRunning === true && e.aw.tdafwRunning === true,
     'lamp ' + s.instruments.afw_pump_running + ', motor ' + e.aw.mdafwRunning + ', turbine ' + e.aw.tdafwRunning);

  var r = tryCmd(svc, { action: 'isolate_feedwater', active: false });
  s = svc.runTo(svc.simTime + 10);
  ck('a main feed RESTORE is refused by name while the signal stands, and nothing changes',
     !!r.err && /shut off because the reactor tripped and the average coolant temperature is below 554 °F/.test(r.err) && e.fw.isolated === true && e.fw.feed_frac < 0.05,
     (r.err || 'accepted').slice(0, 90));

  var rr = tryCmd(svc, { action: 'reset_rps' });
  s = svc.runTo(svc.simTime + 5);
  ck('NON-LATCHING: the trip reset clears the signal; the valves stay shut until the operator restores',
     !rr.err && e.pt.reactor_trip !== true && e.pt.fwi_lo_tavg === false && e.fw.isolated === true,
     rr.err ? rr.err.slice(0, 90) : 'signal ' + e.pt.fwi_lo_tavg + ', isolated ' + e.fw.isolated);
  var r2 = tryCmd(svc, { action: 'isolate_feedwater', active: false });
  /* #872: the restore is proven with a MANUAL demand. Since the steam-flow shrink, main feed
   * chases the trip's indicated shrink until isolation and the generator sits ~20 points over
   * program afterwards (true peak 85.5 % NR, MEASURED), so the AUTO controller rightly asks for
   * almost nothing (0.028 of rated, MEASURED) — which says nothing about whether the isolation
   * still blocks. The claim is the valves' release, so open them by hand. */
  tryCmd(svc, { action: 'set_feedwater_flow', pct: 50 });
  s = svc.runTo(svc.simTime + 30);
  ck('...and the operator\'s restore is then accepted and main feed flows again',
     !r2.err && e.fw.isolated === false && e.fw.feed_frac > 0.1,
     r2.err ? r2.err.slice(0, 90) : 'feed ' + e.fw.feed_frac.toFixed(3) + ' of rated');
})();

// ---------------------------------------------------------------- 6. an accepted AFW STOP holds (#906)
(function () {
  var svc = boot(), e = svc.engine.eng;
  svc.timeAcceleration = 1;
  svc.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
  svc.runTo(66);
  /* #933: the reactor trips at 9 s, not 0.2, so the low-Tavg signal that starts the turbine-driven
   * pump comes at about 71 s. Stop them the moment both run, as before. */
  while (svc.simTime < 120 && !(e.aw.mdafwRunning && e.aw.tdafwRunning)) svc.tick();
  var auto = e.aw.mdafwRunning === true && e.aw.tdafwRunning === true;
  /* one pump at a time leaves the selector in AUTO: STOP itself disarms since 2026-12-23 (check 8) */
  var r = tryCmd(svc, { action: 'set_afw', active: false, pump: 'mdafw' }), rT = tryCmd(svc, { action: 'set_afw', active: false, pump: 'tdafw' });
  r = r.err ? r : rT;
  svc.runTo(svc.simTime + 1);
  var off = e.aw.mdafwRunning === false && e.aw.tdafwRunning === false;
  var back = null, t0 = svc.simTime;
  while (svc.simTime < t0 + 60) {
    svc.tick();
    if (back === null && (e.aw.mdafwRunning || e.aw.tdafwRunning)) back = svc.simTime - t0;
  }
  ck('both pumps stopped one at a time, the selector in AUTO, stay stopped for 60 s after a loss of feed, Tavg flickering on its setpoint (#906)',
     auto && !r.err && off && e.pt.reactor_trip === true && back === null,
     r.err ? r.err.slice(0, 90) : 'ran ' + auto + ', stopped ' + off +
       (back === null ? ', stayed off' : ', RESTARTED at +' + back.toFixed(1) + ' s'));
})();

// ------------------------------------- 7. ...and low-low level still brings the pumps back (#906 HIGH-1)
(function () {
  var svc = boot(), e = svc.engine.eng;
  svc.timeAcceleration = 5;
  svc.runTo(5);
  svc.handleCommand({ action: 'scram' });
  while (svc.simTime < 120 && !(e.aw.mdafwRunning && e.aw.tdafwRunning)) svc.tick();
  svc.runTo(svc.simTime + 62);
  /* one pump at a time leaves the selector in AUTO: STOP itself disarms since 2026-12-23 (check 8) */
  var r = tryCmd(svc, { action: 'set_afw', active: false, pump: 'mdafw' }), tS = svc.simTime, back = null, cause = null, lv = null, s;
  var rT = tryCmd(svc, { action: 'set_afw', active: false, pump: 'tdafw' }); r = r.err ? r : rT;
  /* #872: 2400 s, was 1100 — the generator starts the boil-down fuller (main feed chases the
   * trip shrink until isolation), so the hands-off level reaches the 17 % low-low later */
  while (svc.simTime < tS + 2400 && back === null) {
    s = svc.tick();
    if (svc.simTime > tS + 1 && (e.aw.mdafwRunning || e.aw.tdafwRunning)) {
      back = svc.simTime - tS; cause = e.pt.afas_mdafw_cause; lv = s.instruments.sg_level;
    }
  }
  ck('trip, both aux feed pumps stopped with the selector in AUTO, hands off: low-low SG level starts both pumps again (#906 HIGH-1)',
     !r.err && cause === 'sg_lolo_level' && back > 300 && e.aw.mdafwRunning && e.aw.tdafwRunning,
     r.err ? r.err.slice(0, 90) : back === null ? 'NEVER RESTARTED' :
       'at +' + back.toFixed(0) + ' s, ' + cause + ', level ' + lv.toFixed(1) + ' %');
})();

// ---------------------------------------------------------------- 8. the selector (owner, 2026-12-23)
(function () {
  function up(ic) { var s = new RD.SimulationService({ seed: 42 }); s.selectPlant('pwr2', ic, null); s.attentionStops = false; s.timeAcceleration = 5; s.running = true; s.runTo = function (t) { while (s.simTime < t) s.tick(); }; s.runTo(5); return s; }
  function look(s) { var a = s.engine.eng.aw; return (a.auto === false ? 'STOP' : 'AUTO') + ' ' + (a.mdafwRunning ? 'M' : '-') + (a.tdafwRunning ? 'T' : '-'); }
  function go(s, sec) { s.runTo(s.simTime + sec); return look(s); }
  // by hand, before any automatic start: the pump delivers when started and not when stopped
  var svc = up('hot_zero_power'), sn;
  tryCmd(svc, { action: 'set_auto_channel', channel_id: 'afw_level', engaged: false }); tryCmd(svc, { action: 'set_afw_flow', pct: 100 });
  go(svc, 20); sn = svc.assembleSnapshot(); var on = sn.true_state.afw_flow_normalized;
  tryCmd(svc, { action: 'set_afw', active: false }); go(svc, 5); var off = svc.assembleSnapshot().true_state.afw_flow_normalized;
  ck('by hand: the motor-driven pump delivers a third of full flow with its valve open, nothing after STOP', Math.abs(on - 0.333) < 0.005 && off === 0, on.toFixed(3) + ' -> ' + off);
  // the boot lineup and the two buttons, mode by mode
  [['hot_full_power', 'AUTO --', 'AUTO --'], ['hot_zero_power', 'AUTO M-', 'AUTO M-'], ['hot_shutdown', 'STOP --', 'AUTO M-'], ['cold_shutdown', 'STOP --', 'AUTO M-']].forEach(function (m) {
    var s = up(m[0]), a = look(s); tryCmd(s, { action: 'set_afw', active: false }); var b = go(s, 5); tryCmd(s, { action: 'set_afw', auto: true }); var c = go(s, 5);
    ck(m[0] + ': boots ' + m[1] + '; STOP gives STOP --; AUTO gives ' + m[2], a === m[1] && b === 'STOP --' && c === m[2], [a, b, c].join(' | '));
  });
  var h = up('hot_full_power'); tryCmd(h, { action: 'set_afw', active: true, pump: 'mdafw' }); var h1 = go(h, 2); tryCmd(h, { action: 'set_afw', auto: true });
  ck('at power, a pump started by hand goes back to standby on AUTO', h1 === 'AUTO M-' && go(h, 2) === 'AUTO --', h1 + ' | ' + look(h));
  // every start signal, armed and not
  [['loss of main feed', 'loss_of_feedwater', 90, 'AUTO MT'], ['loss of offsite power', 'loss_of_offsite_power', 5, 'AUTO MT'], ['station blackout', 'station_blackout', 5, 'AUTO MT'], ['large break, safety injection', 'large_loca', 15, 'AUTO M-']].forEach(function (c) {
    var r = [false, true].map(function (stop) { var s = up('hot_full_power'); if (stop) tryCmd(s, { action: 'set_afw', active: false }); go(s, 5); s.handleCommand({ action: 'inject_failure', failure_id: c[1], severity: 1 }); return go(s, c[2]); });
    ck(c[0] + ': AUTO starts the pumps, STOP keeps them stopped', r[0] === c[3] && r[1] === 'STOP --', r.join(' | '));
  });
  // low-low level: STOP holds through it, and AUTO then honours the signal that still stands
  var d = up('hot_full_power'); tryCmd(d, { action: 'set_afw', active: false }); d.handleCommand({ action: 'inject_failure', failure_id: 'loss_of_feedwater' });
  while (d.simTime < 1500 && d.assembleSnapshot().instruments.sg_level > 15) go(d, 10);
  var lv = d.assembleSnapshot().instruments.sg_level, held = go(d, 60); tryCmd(d, { action: 'set_afw', auto: true });
  ck('low-low level: no pump with STOP lit; AUTO then starts both on the level that still stands', lv <= 15 && held === 'STOP --' && go(d, 2) === 'AUTO MT', 'level ' + lv.toFixed(1) + ' %, ' + held + ' | ' + look(d));
  // the save carries it; a save from before it was armed
  var v = up('hot_full_power'); tryCmd(v, { action: 'set_afw', active: false }); go(v, 1); var st = v.engine.saveState(), eng = v.engine;
  eng.loadState(st); var kept = eng.eng.aw.auto; delete st.state.aw.auto; eng.loadState(st);
  ck('a save keeps STOP; a save from before the selector loads armed', kept === false && eng.eng.aw.auto === true, kept + ', ' + eng.eng.aw.auto);
})();

// ---------------------------------------------------------------- 9. AUTO just under the high-level isolation (#810)
/* Startup at 10 MWe, main feed by hand at 20 % until the level isolates it and trips the turbine; RESTORE and AUTO as soon as the gauge is under 89.9 %, LATCH, Load 10.
 * MEASURED, 24 seeds: with a set point that walked down from the level AUTO found, 4 isolated a second time (seed 20 one of them) and 67 % took 6 to 10 min; now none, and 4 min. */
[20, 42].forEach(function (seed) {
  var s = new RD.SimulationService({ seed: seed }); s.selectPlant('pwr2', 'low_power', null); s.attentionStops = false; s.timeAcceleration = 10; s.running = true;
  var x = s.tick(), e = s.engine.eng, iso = 0, was = false, tA = null, lA = null, spA = null, pk = 0, t67 = null, next = 0; tryCmd(s, { action: 'set_feedwater_flow', pct: 20 });
  while (s.simTime < 1000) { x = s.tick(); var I = x.instruments.mfw_isolated === true, L = x.instruments.sg_level; if (I && !was) iso++; was = I;
    if (tA === null && I && L < 89.9 && !tryCmd(s, { action: 'isolate_feedwater', active: false }).err) { tryCmd(s, { action: 'set_feed_coupled', active: true }); tA = s.simTime; lA = L; }
    else if (tA !== null) { if (spA === null) spA = e.fw.lvlSp; pk = Math.max(pk, x.true_state.sg_level_pct); if (t67 === null && L < 67) t67 = s.simTime - tA;
      if (s.simTime >= next) { next = s.simTime + 5; tryCmd(s, x.alarms.some(function (a) { return a.id === 'turbine_trip' && a.state !== 'clear'; }) ? { action: 'latch_turbine' } : { action: 'set_load_target', mwe: 10 }); } } }
  ck('seed ' + seed + ': AUTO taken over just under 90 % brings the level down without a second isolation, under 67 % within 5 plant-minutes, and ends at 65 %',
     iso === 1 && lA > 88 && t67 !== null && t67 < 300 && Math.abs(x.true_state.sg_level_pct - 65) < 2 && spA > 80 && e.fw.lvlSp === 65,
     'isolations ' + iso + ', AUTO at ' + (lA === null ? '-' : lA.toFixed(1)) + ' %, highest after it ' + pk.toFixed(1) + ' %, 67 % after ' + (t67 === null ? '-' : (t67 / 60).toFixed(1)) + ' min, end ' + x.true_state.sg_level_pct.toFixed(1) + ' %');
});

// ------------------------------------- 10. RESTORE with the level still over 90 % (1.12.1)
/* MEASURED, 10 MWe start, main feed by hand to the isolation, RESTORE and AUTO 62 to 72 s later: 12 of 96 rides shut main feed a second time on one noisy
 * reading while the level fell with no feed, and ended at 35 %. Seeds 10 and 20 were two of them. Left on manual at 26 %, the level climbs back and must isolate (from RESTORE at 92 % it used to fill to 100 %). */
function overfill(seed, wait, auto, pct) {
  var s = new RD.SimulationService({ seed: seed }), e, t; s.selectPlant('pwr2', 'low_power', null); s.attentionStops = false; s.timeAcceleration = 10; s.running = true; s.tick(); e = s.engine.eng;
  tryCmd(s, { action: 'set_feedwater_flow', pct: pct || 26 }); while (s.simTime < 400 && !e.pt.fwi) s.tick();
  t = s.simTime + wait; while (s.simTime < t) s.tick();
  var o = { lvl: s.assembleSnapshot().instruments.sg_level, err: tryCmd(s, { action: 'isolate_feedwater', active: false }).err, again: null, peak: 0 }; t = s.simTime;
  if (auto) tryCmd(s, { action: 'set_feed_coupled', active: true });
  while (s.simTime < t + 400) { var L = s.tick().true_state.sg_level_pct; o.peak = Math.max(o.peak, L); if (o.again === null && e.pt.fwi) { o.again = s.simTime - t; o.at = L; } o.end = L; }
  return o;
}
[[10, 62], [20, 68]].forEach(function (c) {
  var o = overfill(c[0], c[1], true);
  ck('seed ' + c[0] + ': RESTORE and AUTO with the gauge still over 90 %: main feed is not shut off again while the level falls', !o.err && o.lvl > 90 && o.again === null && Math.abs(o.end - 65) < 2,
     'RESTORE at ' + o.lvl.toFixed(1) + ' %, ' + (o.again === null ? 'no second isolation' : 'ISOLATED AGAIN at +' + o.again.toFixed(0) + ' s') + ', end ' + o.end.toFixed(1) + ' %');
});
[[10, 62], [20, 90], [10, 62, 70]].forEach(function (c) {   /* 70 %: RESTORE near 99 %, where the gauge has no room for a rise */
  var o = overfill(c[0], c[1], false, c[2]);
  ck('seed ' + c[0] + ': RESTORE with the feed left by hand' + (c[2] ? ' at ' + c[2] + ' %' : '') + ': a level that climbs again shuts main feed off again', !o.err && o.again !== null && (c[2] ? o.lvl > 97 && o.again < 140 : o.peak < 96),
     'RESTORE at ' + o.lvl.toFixed(1) + ' %, ' + (o.again === null ? 'NEVER ISOLATED' : 'isolated at +' + o.again.toFixed(0) + ' s, ' + o.at.toFixed(1) + ' %') + ', highest ' + o.peak.toFixed(1) + ' %');
});

/* THE SECOND SHUT-OFF IS TOLD (2026-12-28). The high level's alarm stays lit from the first one, so the clock was not slowed and nothing was said (seed 10, by hand at 26 %).
 * The clock's stops are on here and the player picks 10x again after every drop. `cut`: the level is brought down to 65 % on AUTO first, and only then driven up again. */
function told(auto, cut) {
  var s = new RD.SimulationService({ seed: 10 }), e, t, o = { snaps: [], again: [], alarm: null }; s.selectPlant('pwr2', 'low_power', null); s.timeAcceleration = 10; s.running = true; s.tick(); e = s.engine.eng;
  var go = function (sec, till) { var end = s.simTime + sec; while (s.simTime < end && !(till && till())) { s.timeAcceleration = 10; var n = s.tick(), r = n.metadata.speed_snap; if (r) o.snaps.push(r.reason); var a = n.control_state.mfw_shut_again; if (a !== o.last) { o.again.push(a); o.last = a; }
    if (a && o.alarm === null) o.alarm = n.alarms.some(function (x) { return x.id === 'sg_level_hihi' && x.state !== 'clear'; }); } };
  tryCmd(s, { action: 'set_feedwater_flow', pct: 26 }); go(400, function () { return e.pt.fwi; }); go(62); o.first = o.snaps.join(); o.snaps = [];
  o.err = tryCmd(s, { action: 'isolate_feedwater', active: false }).err; if (auto || cut) tryCmd(s, { action: 'set_feed_coupled', active: true }); go(cut ? 700 : 400, function () { return e.pt.fwi; });
  if (cut) { o.low = s.assembleSnapshot().instruments.sg_level; tryCmd(s, { action: 'set_feedwater_flow', pct: 40 }); go(900, function () { return e.pt.fwi; }); go(1); }
  else if (!auto) { go(62); tryCmd(s, { action: 'set_feed_coupled', active: true }); o.err = o.err || tryCmd(s, { action: 'isolate_feedwater', active: false }).err; go(400); o.end = s.assembleSnapshot().true_state.sg_level_pct; o.shut = e.pt.fwi; }
  o.n = o.snaps.filter(function (r) { return r === 'feed_again'; }).length; return o;
}
var tl = told(false);
ck('a second shut-off after RESTORE slows the clock once and gives the board its message, while its alarm is still lit', !tl.err && tl.n === 1 && !/feed_again/.test(tl.first) && tl.alarm === true && tl.again.join() === 'false,true,false', JSON.stringify(tl));
ck('AUTO, then RESTORE, as the message says: main feed stays open and the level comes back', tl.shut === false && Math.abs(tl.end - 65) < 3, 'shut ' + tl.shut + ', end ' + (tl.end || 0).toFixed(1) + ' %');
tl = told(true); ck('RESTORE and AUTO: no second shut-off and no message', tl.n === 0 && tl.again.join() === 'false', JSON.stringify(tl));
tl = told(false, true); ck('a shut-off after the level has come down is a new one: its alarm tells it, not this message', tl.low < 80 && tl.n === 0 && tl.again.join() === 'false' && tl.snaps.indexOf('alarm') >= 0, JSON.stringify(tl));

if (quiet) process.exit(nFail > 0 ? 1 : 0);

// ---------------------------------------------------------------- mutations
var NO_MUT = process.argv.indexOf('--no-mutations') >= 0;
if (!NO_MUT) {
  console.log('\nMUTATIONS (each replayed in a child process; each must turn a check red)');
  MUTATIONS.forEach(function (m, i) {
    var res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { RD_FWI_MUT: String(i) }), encoding: 'utf8' });
    ck('mutation caught: ' + m[0], res.status === 1, 'child exit ' + res.status + (res.status === 3 ? ' (anchor missing)' : ''));
  });
} else {
  console.log('\n--no-mutations: mutations skipped. Forced non-zero; never a baseline.');
}

console.log('\n' + '='.repeat(74));
console.log('  run_pwr2_fwi_stack: ' + nPass + ' passed, ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
console.log('='.repeat(74) + '\n');
process.exit(nFail > 0 || NO_MUT ? 1 : 0);
