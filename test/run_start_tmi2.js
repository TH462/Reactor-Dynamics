/* run_start_tmi2.js — the "Three Mile Island" free-play start (#934), FULL STACK (service + control
 * layer + instructor + the shipped engine). What it gates: the lineup it starts with, a plant that
 * holds still until the player presses, the 5-plant-second countdown at any speed, and that the
 * accident starts exactly once through Rewind, save/load, Reset and a change of start.
 * The list on the Instructor tab is verify_start_tmi2.js's. Run: node test/run_start_tmi2.js */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
global.window = global;
require(path.join(ROOT, 'engines', 'load_mode.js'));
require(path.join(ROOT, 'engines', 'pwr', 'pwr_config.js'));
require(path.join(ROOT, 'layers', 'control', 'control_kernel.js'));
require(path.join(ROOT, 'layers', 'control', 'pwr_control.js'));
require(path.join(ROOT, 'engines', 'pwr', 'pwr_instruments.js'));
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
 'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
 'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
].forEach(function (f) { require(path.join(ROOT, 'engines', 'pwr2', f + '.js')); });
require(path.join(ROOT, 'layers', 'simulation_service.js'));
require(path.join(ROOT, 'layers', 'instructor_layer.js'));
['scenarios/start_tmi2.js', 'scenarios/opener_pwr2_hfp.js', 'ui/manual_procedures.js'].forEach(function (f) { require(path.join(ROOT, f)); });
var RD = globalThis.RD;
var IC = 'three_mile_island', pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
function boot(ic) { var s = new RD.SimulationService({ seed: 42 }); s.selectPlant('pwr2', ic || IC, null); return s; }
function press(s) { return s.handleCommand({ action: 'begin_start_script' }); }
function to(s, t) { var sn = null; while (s.simTime < t - 1e-6) sn = s.advanceCycles(1); return sn || s.assembleSnapshot(); }
function ids(s) { return s.layer.getActiveFailures().map(function (f) { return f.id; }).sort(); }
function fired(s) { var a = ids(s); return a.indexOf('loss_of_feedwater') >= 0 && a.indexOf('condensate_polisher_trip') >= 0; }
function ss(s) { return s.assembleSnapshot().metadata.start_script; }
// the sim time the accident starts at, or null if it has not by `until`
function firesAt(s, until) { while (s.simTime < until - 1e-6) { s.advanceCycles(1); if (fired(s)) return s.simTime; } return null; }

/* 1. THE LINEUP, AND A PLANT THAT WAITS */
var s = boot(), sn = to(s, 0.1);   // one step: the valve's indication is read after it
ck('boots with the stuck relief valve and its stuck lamp already selected, and nothing else',
   ids(s).join() === 'porv_indicator_stuck_closed,stuck_porv_open', ids(s).join());
ck('boots with the AFW block valve shut', sn.true_state.afw_blocked === true && sn.instruments.afw_block_open === false);
ck('boots at 97 % power and 97 MWe', Math.abs(sn.true_state.power_pct - 97) < 0.5 && Math.abs(sn.true_state.mwe_output - 97) < 0.5,
   sn.true_state.power_pct.toFixed(2) + ' %, ' + sn.true_state.mwe_output.toFixed(2) + ' MWe');
ck('reads ready: not pressed, nothing fired', ss(s).armed_at === null && ss(s).starts_at === null && ss(s).fired === 0);
var t0 = sn.true_state, worst = { power_pct: 0, tavg_c: 0, pressure_mpa: 0 }, alarms = {};
s.timeAcceleration = 60;
while (s.simTime < 3600) {
  sn = s.advanceCycles(1);
  Object.keys(worst).forEach(function (k) { worst[k] = Math.max(worst[k], Math.abs(sn.true_state[k] - t0[k])); });
  sn.alarms.forEach(function (a) { if (a.state !== 'clear') alarms[a.id] = 1; });
}
// MEASURED: 0.5 % power, 0.2 degF (0.1 degC), 14 psi (0.10 MPa) over the hour, no alarm
ck('an hour of waiting moves nothing: power within 1 %, Tavg within 1 degF, pressure within 25 psi, no alarm',
   worst.power_pct < 1 && worst.tavg_c < 0.56 && worst.pressure_mpa < 0.172 && !Object.keys(alarms).length,
   worst.power_pct.toFixed(2) + ' %, ' + (worst.tavg_c * 1.8).toFixed(2) + ' degF, ' + (worst.pressure_mpa * 145.038).toFixed(1) + ' psi ' + Object.keys(alarms));
ck('and the accident does not start on its own', !fired(s) && !sn.rps_state.scrammed && ss(s).fired === 0);

/* 2. THE PRESS */
s.handleCommand({ action: 'set_speed', value: 60 });
var tp = s.simTime; press(s);
ck('the press drops the clock to real time', s.timeAcceleration === 1);
var bl = press(s);
ck('a second press is refused and changes nothing', !!bl && bl.type === 'blocked' && ss(s).armed_at === tp);
s.advanceCycles(1);
ck('a paused clock holds the countdown', (function () { var w = s.running; s.stop(); for (var i = 0; i < 50; i++) s.tick(); var ok = s.simTime < tp + 1 && !fired(s); if (w) s.running = true; return ok; })());
var f1 = firesAt(s, tp + 20);
ck('the accident starts 5 plant seconds after the press', f1 != null && Math.abs(f1 - tp - 5) < 0.03, f1 == null ? 'never' : (f1 - tp).toFixed(2) + ' s');
ck('the press is refused once it has started', press(s).type === 'blocked');
[60, 3600].forEach(function (x) {
  var q = boot(); q.configurePacing({ warp: true }); to(q, 2); press(q); q.handleCommand({ action: 'set_speed', value: x });
  var f = firesAt(q, 400);
  ck('the player putting the clock back to ' + x + 'x still gets it at 5 plant seconds', f != null && f - 2 >= 4.99 && f - 2 < 5.6, f == null ? 'never' : (f - 2).toFixed(2) + ' s');
});
/* THE CORE FLOOD TANKS ARE VALVED OFF (2026-12-11; Rogovin, "the core flood tanks had been valved off"), by a LINEUP the
 * operator's own press cannot make at power. INJECTION: drop the start's close_accumulator_valve row -> the first goes red;
 * drop the shell's `_startSetupOpen` strip -> the second does. */
ck('the start finds the core flood tanks valved off, where a plain full-power start has them open', (function () {
  var q = boot(); q.advanceCycles(1); var h = boot('hot_full_power'); h.advanceCycles(1);
  return q.engine.getTrueState().accumulator_valve_open === false && h.engine.getTrueState().accumulator_valve_open === true; })());
ck('a `lineup` close sent through the service at power, outside a start\'s setup, is still refused by the 1600 psig lock', (function () {
  var h = boot('hot_full_power'), r = null; h.advanceCycles(1);
  try { h.handleCommand({ action: 'close_accumulator_valve', lineup: true }); } catch (x) { r = x; }
  h.advanceCycles(1); return h.engine.getTrueState().accumulator_valve_open === true; })());
ck('opening the AFW valve by its own control feeds the steam generator, shut 8 minutes it fed nothing, with no failure left to clear', (function () {
  s.attentionStops = false; s.timeAcceleration = 60; var y = to(s, s.simTime + 480), shut = y.true_state.afw_flow_normalized;
  s.handleCommand({ action: 'set_afw_block', open: true }); var z = to(s, s.simTime + 60);
  return shut === 0 && z.true_state.afw_flow_normalized > 0.1 && ids(s).indexOf('afw_failure') < 0;
})());

/* THE 1979 ACTIONS STILL DAMAGE THE FUEL WITH THE AFW OPENED AT 8 MINUTES (2026-12-11, lane/tmi-core). The list's rows 8 and 9,
 * the meltdown walkthrough (its AFW step 7 and end card, since the owner ruling of 2026-12-11) and Manuals/08 section 6.0 all say so. Before the uncovered-steam bound the fed core
 * parked at 1,603 degF for hours. MEASURED seeds 42 and 7: uncovered 104.2 min, damaged 149.4 min (one pump, STOP 11 min); 102.5 / 147.0-147.5 min on two pumps with STOP at 8 min (#140).
 * MARGIN (critic L4): 102.5 min sits 0.5 min above the 102-min floor (6120 s) -- one 30 s sample. A plant change that
 * uncovers the core 31 s earlier reddens this check; read it as the window's edge, not a defect, before re-cueing the STOP.
 * INJECTION: pwr2_fuel's steam bound replaced by the old stagnant floor -> red (no damage in the window). */
/* RE-FORMED 2026-12-18 (#956, HR10). The old form stopped every pump at 1 h 13 min and asked for damage at 140-150 min; it was
 * met only because the vessel manometer's flow, read as the pumps' froth, kept the stopped core covered for 30 min (uncovered
 * 102.4, damaged 147.4 min). With that flow no longer read as circulation the same route uncovers at 89.0 and damages at 130.8
 * min (seeds 42 / 7 / 4660). 1979's LAST pumps stopped at 1 h 41 min (E111, 05:41:37) and Rogovin dates the damage from there:
 * "Between 5:41 when the last two pumps are turned off and 6:18 when the block valve is closed, the principal core damage
 * begins to take place" (NUREG/CR-1250 Vol. I, the narrative). So the route stops the pumps at 1 h 41 min and the damage window
 * is 101-138 min; the gate's floor is 130 min, from the measurement. MEASURED seeds 42 / 7 / 4660: uncovered 106.35, damaged 135.85-135.95 min (2.1 min inside the edge).
 * BOTH FORMS ON BOTH PLANTS: the pre-#956 plant on this form damages at 147.3-147.5 min -> red; this plant on the old form
 * uncovers at 89.0 -> red. INJECTION: pwr2_sources circShare forced to 1 -> the pre-#956 numbers, red. */
ck('the 1979 actions with the AFW opened at 8 minutes and the last pumps off at 1 h 41 min: the core uncovers at 102-112 min and the fuel is damaged before the block valve, 130-138 min (Rogovin: 101-138)', (function () {
  var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime, unc = null, dmg = null;
  var ev = [[480, { action: 'set_afw_block', open: true }], [480, { action: 'set_hpi', active: false }], [6060, { action: 'set_rcp', running: false }]];
  for (var t = 60; t <= 9600 && dmg === null; t += 60) {
    while (ev.length && ev[0][0] <= t) { to(q, t0 + ev[0][0]); q.handleCommand(ev.shift()[1]); }
    var ts = to(q, t0 + t).true_state;
    if (unc === null && ts.core_uncovered_frac > 0.001) unc = t;
    if (ts.fuel_damaged) dmg = t;
  }
  /* #140 review M1: the historical window, both sides. INJECTION (MEASURED): STOP back at 660 s -> uncovered 111.5, damaged 157.0 min -> red. */
  /* the FLOOR is the measurement's, not a source's (critic round 1: 6060 s was the pump stop, vacuous): 130 min, 5.9 min under
   * the measured 135.85-135.95; the ceiling is Rogovin's block valve, 138 min. */
  return unc !== null && unc >= 6120 && unc <= 6720 && dmg !== null && dmg >= 7800 && dmg <= 8280;
})());

/* A MELTED CORE STAYS INSIDE THE PROPERTY RANGE (critic round 2 H1, 2026-12-11). The crew's actions with the AFW never opened melt
 * the fuel; heat past UO2's melt point handed to the dry core's steam then superheated it ~4,920 degF and froze the plant
 * (`model_held` at 148.4 min). It is kept as debris heat now. MEASURED (one pump, STOP 11 min): melt 126.2 min, no hold to 6 h, Tavg peak 676 degF; two pumps, STOP 8 min: melt 126.5 min.
 * INJECTION: pwr2_fuel's debris kept -> thrown to the coolant: red (held). */
var dry = (function () {
  var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime, melt = null, held = null;
  var ev = [[480, { action: 'set_hpi', active: false }], [4380, { action: 'set_rcp', running: false }]];
  var hot = null, minAfter = Infinity;                    // first reaching the 3,362 degF cladding hold, and the lowest peak after it
  for (var t = 60; t <= 10800 && held === null; t += 60) {
    while (ev.length && ev[0][0] <= t) { to(q, t0 + ev[0][0]); q.handleCommand(ev.shift()[1]); }
    var ts = to(q, t0 + t).true_state, cf = ts.clad_temp_c * 1.8 + 32;
    if (melt === null && ts.melted) melt = t;
    if (ts.model_held) held = t;
    if (hot === null && cf >= 3361) hot = t;
    if (hot !== null && cf < minAfter) minAfter = cf;
  }
  return { melt: melt, held: held, hot: hot, minAfter: minAfter };
})();
ck('the 1979 actions with the AFW never opened melt the fuel, and the plant runs on to 3 h without leaving its property range',
   dry.melt !== null && dry.held === null, 'melt ' + (dry.melt === null ? 'never' : dry.melt / 60 + ' min') + ', held ' + dry.held);
/* A DRY CORE WITH NO INJECTION DOES NOT RECOVER BY ITSELF (#927, 2026-12-14). Filed on a tree before the 2026-12-11
 * uncovered-steam bound (9ae382cc), where dry cladding peaked near 3,400 degF and fell back under 1,900 degF with nothing
 * injected: the 10 W/m2K stagnant floor and loop flow credited to the uncovered rods carried the decay heat. HR9: TMI-2
 * came back only on pump 2B (2 h 54 min) and injection (3 h 20 min), NUREG/CR-1250 Vol. II Pt 2 section II.C.2.
 * Same ride as above, no extra plant time. MEASURED seed 42 (one pump, STOP 11 min): hold from 100 min, 3,362 degF to 270 min; two pumps, STOP 8 min: hold from 99.0 min.
 * INJECTION: pwr2_fuel's uncovered length back on filmCoefficient (the floor, loop flow uncapped by the boil-off) -> red. */
ck('...and with no injection the dry core does not recover by itself: the cladding reaches its 3,362 degF hold by 2 h and stays above 3,000 degF to 3 h',
   dry.hot !== null && dry.hot <= 7200 && dry.minAfter >= 3000,
   dry.hot === null ? 'never at the hold' : 'at the hold from ' + dry.hot / 60 + ' min, lowest after ' + dry.minAfter.toFixed(0) + ' degF');

/* THE RECOVERY HOLDS THE PRESSURIZER IN BAND, AND A COLD VESSEL BELOW 1,100 PSIG (owner ruling 2026-12-11, "2 yes": the
 * reopen-letdown row, on condition a route is tested that keeps the pressurizer from filling; critic round 1: the pressure
 * must respect the 322 degF LTOP enable temperature, ML17264B045 section 2). The late branch is the hard one: AFW 2 h 50 min,
 * ECCS 3 h, then the row as written: heater MANUAL (50 %) below 950 psig, OFF above 1,050, letdown A and B above 500 psig.
 * MEASURED 16 h seeds 42 and 7 (one pump, STOP 11 min; not re-ridden): no safety lift after the STOP, never solid, peak level 60 %, 954-1,052 psig, 5 heater presses.
 * INJECTIONS: the letdown press skipped -> the pressurizer fills (red); heater AUTO instead of the band (the first version
 * of this row) -> 2,226+ psig with Tcold under 322 degF (red). */
var recov = (function () {
  var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime;
  var ev = [[480, { action: 'set_hpi', active: false }], [4380, { action: 'set_rcp', running: false }], [8280, { action: 'close_block_valve' }],
            [10200, { action: 'set_afw_block', open: true }], [10800, { action: 'set_hpi', active: true }]];
  var ldRef = null, ldOk = null;
  var reLines = 0, refMax = -1, stop = null, hOn = null, ld = false, lifts0 = 0, maxL = 0, coldP = 0, minTc = 999, z, isoAtStop = null;
  for (var t = 60; t <= 36000; t += 60) {
    while (ev.length && ev[0][0] <= t) { to(q, t0 + ev[0][0]); q.handleCommand(ev.shift()[1]); }
    z = to(q, t0 + t); var ts = z.true_state, psig = ts.pressure_mpa * 145.038 - 14.7, tile = z.instruments.primary_pressure * 145.038, tc = ts.tcold_c * 1.8 + 32;
    if (stop === null && t > 10860 && ts.core_inventory_pct >= 75) { stop = t; q.handleCommand({ action: 'set_hpi', active: false }); lifts0 = z.instruments.safety_lift_count; isoAtStop = z.control_state.letdown_isolated === true; }
    if (stop === null) continue;
    /* the band as printed, on the tile (psia; text review round 3, 2026-12-15) */
    if (hOn !== true && tile < 950) { hOn = true; q.handleCommand({ action: 'set_heater', power_pct: 50 }); }
    else if (hOn === true && tile > 1050) { hOn = false; q.handleCommand({ action: 'set_heater', power_pct: 0 }); }
    /* "LETDOWN OPEN if unlit" is a standing instruction, not one press (#947 adjudication, 2026-12-21): the 17 % cut re-isolates
     * letdown on any dip after the re-line and nothing reopens it but the operator (WTSM 4.1.3.1, ML11223A214, as cited in
     * start_tmi2.js). MEASURED seed 42 after #947: taken 231.0 min at gauge 19.0 %, the level fell back to 17.0 % at 236 min, the cut
     * re-isolated, and a one-shot press left seal injection plus minimum charging (0.32 kg/s) filling the pressurizer 20 -> 82 % by 6 h. */
    if ((!ld || z.control_state.letdown_isolated === true) && psig > 500) { try { q.handleCommand({ action: 'set_letdown', open: true }); if (ld) reLines++; ld = true; if (!ldOk) ldOk = { t: t, lvl: ts.pzr_level_pct, ind: z.instruments.pzr_level }; } catch (e) { if (!/LETDOWN BLOCKED/.test(e.message)) throw e; if (!ldRef) ldRef = { t: t, lvl: ts.pzr_level_pct, ind: z.instruments.pzr_level }; refMax = Math.max(refMax, z.instruments.pzr_level); } }
    maxL = Math.max(maxL, ts.pzr_level_pct); minTc = Math.min(minTc, tc);
    if (tc < 322) coldP = Math.max(coldP, psig);
  }
  var n = z.instruments.safety_lift_count - lifts0, row = ss(q).done.indexOf(13) >= 0;
  return { row: row, iso: isoAtStop, ok: stop !== null && ld && n === 0 && maxL < 95 && minTc < 322 && coldP < 1100,
           ldRef: ldRef, ldOk: ldOk, refMax: refMax,
           note: 'letdown refused first ' + (ldRef ? (ldRef.t / 60).toFixed(1) + ' min (level ' + ldRef.lvl.toFixed(1) + ' %, gauge ' + ldRef.ind.toFixed(1) + ' %)' : 'never') + ', took ' + (ldOk ? (ldOk.t / 60).toFixed(1) + ' min (level ' + ldOk.lvl.toFixed(1) + ' %, gauge ' + ldOk.ind.toFixed(1) + ' %)' : 'never') + ', re-lined ' + reLines + 'x after a re-isolation; stop ' + (stop / 60).toFixed(0) + ' min, lifts after ' + n + ', peak level ' + maxL.toFixed(1) + ' %, peak ' + coldP.toFixed(0) + ' psig with Tcold under 322 degF (min ' + minTc.toFixed(0) + ' degF)' };
})();
ck('the late recovery done as the list says: no safety lift after ECCS STOP, the pressurizer never fills, and under 1,100 psig once Tcold is below 322 degF, to 10 h', recov.ok, recov.note);
/* critic round 2: AUTO unsheds the heaters too, so the row also needs the heaters out of AUTO (graded on the selector since
 * 2026-12-16; a pressure-under-1,100-psig proxy before) and follows it live.
 * INJECTION: heater AUTO instead of the band -> 2,234 psig and this goes red (it ticked before the AUTO term). */
ck('and the heaters-and-letdown row is checked at the end of that ride', recov.row);
/* layman pass 2026-12-15: "LETDOWN OPEN if unlit" -- on this branch it is not. MEASURED seed 42: STOP 3:24:50 with the
 * pressurizer at 0 % and letdown ISOLATED on the 17 % cut; the press at 4:10:53 (level 27 %) re-lines it. */
ck('...and on that branch letdown is isolated at the ECCS STOP, so the row\'s LETDOWN press is needed there', recov.iso === true);
/* #956 critic round 1 (2026-12-18): the row says LETDOWN OPEN "once level is over 20 %". On this branch the press is refused at the
 * STOP (level 0.0 %) and takes only at the cut's release. MEASURED seed 42: refused from 201.0 min, taken 237.0 min at gauge 19.9 %.
 * INJECTION 2026-12-18 (pwr2_shell refuseLetdownUnderCut returns at once): the press takes at the STOP, 201.0 min, gauge 0 % -> 'no refusal', red. */
/* RE-STATED 2026-12-21 (#947 adjudication, HR10): the cut reads the INDICATED level every 0.1 s step (pwr2_pressurizer level_ctl),
 * the press is sampled once a plant-minute, so a rising level can release the cut on an instrument excursion between samples
 * and the press takes with the minute's gauge just under 20 %. MEASURED seed 42: base took at 22.0 % (236 min), after #947 at
 * 19.0 % (231 min, the gauge 19.8-19.9 % over the next two minutes). The claim the row needs is that a player obeying "once level
 * is over 20 %" is never refused, and that the refusal is the cut: refused at low level, never refused at a gauge of 20.5 % or
 * more (the 0.1 s channel's spread, measured |gauge - true| up to 0.7 % on this ride), and taken within 1.5 % of the release.
 * The old form (taken at a gauge of 19.5-25 %) passes base unchanged; the injection below stays red (no refusal). */
ck('...and there the press is refused below the 20 % the row names and takes at it', !!recov.ldRef && !!recov.ldOk && recov.ldRef.ind < 19.5 && recov.refMax < 20.5 && recov.ldOk.ind >= 18.5 && recov.ldOk.ind < 25,
   recov.ldRef && recov.ldOk ? 'refused ' + (recov.ldRef.t / 60).toFixed(1) + ' min at ' + recov.ldRef.ind.toFixed(1) + ' %, highest refused gauge ' + recov.refMax.toFixed(1) + ' %, took ' + (recov.ldOk.t / 60).toFixed(1) + ' min at ' + recov.ldOk.ind.toFixed(1) + ' %' : 'no refusal');

/* THE ROW NEEDS THE HEATER PRESS (critic rounds 1 and 2). On the list's own times letdown never isolates and pressure sits near
 * 1,010 psig after the STOP (one pump, STOP 11 min; the check below re-measures it), so letdown flowing under 1,100 psig would tick the row with the heaters still shed from safety
 * injection. MEASURED: unchecked at 5 h with the heaters untouched, checked once MANUAL is pressed.
 * INJECTION: drop the row's `pzr_heaters_shed` term -> the first check goes red. */
(function () {
  var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime, stop = null;
  /* TURN-OFF MARGINS (owner 2026-12-16): every evaluation of the two tiles counted from ECCS START (3 h 20 min) to the STOP.
   * Plant seconds kept from the evaluator's own dt; the save/load probe at the STOP is outside the count. */
  var AL = { cooldown_rate_high: { arr: 0, relit: 0, gaps: [] }, otdt_approach: { arr: 0, relit: 0, gaps: [] } }, alT = 0, alPrev = {}, alClr = {};
  var alL = q.layer, alE = alL._evalAlarms;
  alL._evalAlarms = function (ins, dt) {
    alE.call(this, ins, dt); alT += dt || 0;
    if (stop !== null || q.simTime - t0 < 12000) return;
    Object.keys(AL).forEach(function (id) { var on = (this.alarmStates[id] || 'clear') !== 'clear';
      if (on && !alPrev[id]) { AL[id].arr++; if (alClr[id] != null) { var g = alT - alClr[id]; AL[id].gaps.push(g.toFixed(0)); if (g < 30) AL[id].relit++; } }
      if (!on && alPrev[id]) alClr[id] = alT; alPrev[id] = on; }, this);
  };
  var ev = [[480, { action: 'set_afw_block', open: true }], [480, { action: 'set_hpi', active: false }], [4380, { action: 'set_rcp', running: false }],
            [8280, { action: 'close_block_valve' }], [12000, { action: 'set_hpi', active: true }]], chk = {}, band = {}, uncB = { min: Infinity, t: null };
  for (var t = 60; t <= 18000; t += 60) {
    while (ev.length && ev[0][0] <= t) { to(q, t0 + ev[0][0]); q.handleCommand(ev.shift()[1]); }
    var zz = to(q, t0 + t), ts = zz.true_state;
    (zz.metadata.start_script.done || []).forEach(function (i) { if (chk[i] == null) chk[i] = t; });
    if (t >= 8580 && t < 12000 && ts.core_uncovered_frac < uncB.min) { uncB.min = ts.core_uncovered_frac; uncB.t = t; }
    if (stop === null && t > 12060 && ts.core_inventory_pct >= 75) {
      stop = t; q.handleCommand({ action: 'set_hpi', active: false });
      /* THE BAND AS PRINTED, AT THE STOP (layman pass 2026-12-15): the row ticked on HEATER MANUAL at 1,103 psi on the tile,
       * where it says OFF. Probed from a save, then put back, so the ride below goes on with the heaters untouched.
       * MEASURED seed 42: STOP 3:39:11, tile 1,101 psi, LETDOWN lit OPEN and not isolated.
       * INJECTION: drop the row's first `any` term -> 'MANUAL leaves it unchecked' red. */
      var cs0 = zz.control_state;
      band.ld = cs0.letdown_open === true && cs0.letdown_isolated === false && ts.letdown_flow_actual > 0;
      band.tileStop = zz.instruments.primary_pressure * 145.038;
    }
  }
  /* #956 (2026-12-18): AFTER THE BLOCK VALVE, NO INJECTION, THE CORE DOES NOT RE-COVER BY ITSELF. 1979: "with all that steam in
   * the system, no natural circulating flow occurs. The system stagnates" and injection "just after 7:20 a.m. ... probably
   * covers the core" (NUREG/CR-1250 Vol. I, the narrative). On the pre-#956 plant this route re-covered at 161.8-161.9 min,
   * the vessel manometer's 55-88 kg/s read as the pumps' froth. MEASURED seeds 42 / 7: lowest 0.631 at 143 min, 0.70 at the
   * START. Same ride, no extra plant time. INJECTION: the pre-#956 plant (circShare and fluidShare both forced to 1) -> 0.000 at
   * 176 min, red. */
  ck('the list\'s own times: from 5 min after the block valve to the ECCS START, with no injection, more than a quarter of the core stays uncovered (#956)',
     uncB.min > 0.25, 'lowest ' + uncB.min.toFixed(3) + ' at ' + (uncB.t / 60) + ' min');
  ck('the list\'s own times, at the ECCS STOP: LETDOWN already reads OPEN and flows (the row says press it only if not lit)', band.ld === true);
  var d = function () { return ss(q).done.indexOf(13) >= 0; }, psig = ts.pressure_mpa * 145.038 - 14.7;
  ck('the list\'s own times, 5 h: letdown flowing under 1,100 psig with the heaters untouched leaves the row unchecked',
     stop !== null && !d() && ts.letdown_flow_actual > 0 && psig < 1100 && ts.pzr_heaters_shed === true, psig.toFixed(0) + ' psig');
  q.handleCommand({ action: 'set_heater', power_pct: 50 }); to(q, q.simTime + 120);
  ck('and heater MANUAL checks it', d());
  /* THE HEATERS OFF WHILE ECCS PUSHES PRESSURE UP (2026-12-16, HR9). The row graded "pressure under 1,100 psig" as its proxy for
   * not-AUTO, and on this list's route (heaters OFF above 1,050 psi, ECCS restarted below 60 %) un-checked for 2 min at the second
   * restart, heaters OFF at 1,110 / 1,105 psig true (seeds 42 / 7, 13:59:30 / 14:05:00): a correct action read as wrong. Here, from
   * a save at 5 h: heaters OFF, ECCS START, ride until the pressure is past 1,100 psig; the row must stay checked. Then, from the
   * same save, heater AUTO un-checks it (the selector, not the pressure).
   * INJECTION: put `{ p: 'pressure_mpa', max: 7.69 }` back in the row's `and` -> the first red. */
  var sv5 = JSON.parse(JSON.stringify(q.saveState())), off = { pk: 0, lost: 0, hi: 0, kw: 0 };
  q.handleCommand({ action: 'set_heater', power_pct: 0 }); q.handleCommand({ action: 'set_hpi', active: true });
  for (var te = q.simTime + 10, tEnd = q.simTime + 1800; te <= tEnd && off.hi < 6; te += 10) {
    var ze = to(q, te).true_state, pe = ze.pressure_mpa * 145.038 - 14.7;
    off.pk = Math.max(off.pk, pe); off.kw = Math.max(off.kw, ze.pzr_heater_kw);
    if (pe > 1100) { off.hi++; if (!d()) off.lost++; }
  }
  ck('heaters OFF, ECCS restarted: the row stays checked while the injected water carries pressure past 1,100 psig',
     off.hi >= 6 && off.lost === 0 && off.kw === 0, 'peak ' + off.pk.toFixed(0) + ' psig, ' + off.hi + ' samples over 1,100, ' + off.lost + ' unchecked, ' + off.kw + ' kW');
  /* THE BAND AS PRINTED (layman pass 2026-12-15: the row ticked on HEATER MANUAL at 1,103 psi on the tile, where it says OFF).
   * MOVED 2026-12-18 (#956) from the ECCS STOP, where the tile now reads 973-974 psi (seeds 42 / 7) and the band's upper edge
   * is not reached before 5 h: probed here, with the injected water holding the tile past 1,050 psi.
   * INJECTION: drop the row's first `any` term -> 'MANUAL leaves it unchecked' red. */
  q.handleCommand({ action: 'set_heater', power_pct: 50 }); var zm = to(q, q.simTime + 20);
  band.tileM = zm.instruments.primary_pressure * 145.038; band.man = d(); band.kwM = zm.true_state.pzr_heater_kw;
  q.handleCommand({ action: 'set_heater', power_pct: 0 }); var zo = to(q, q.simTime + 20);
  band.tileO = zo.instruments.primary_pressure * 145.038; band.off = d();
  ck('...HEATER MANUAL above 1,050 psi on the tile leaves the heaters-and-letdown row unchecked; OFF checks it',
     band.tileM > 1050.5 && band.kwM > 0 && band.man === false && band.tileO > 1050.5 && band.off === true,
     'tile ' + (band.tileM || 0).toFixed(0) + ' psi MANUAL ' + band.man + ', tile ' + (band.tileO || 0).toFixed(0) + ' psi OFF ' + band.off + ' (tile at the STOP ' + (band.tileStop || 0).toFixed(0) + ')');
  q.loadState(JSON.parse(JSON.stringify(sv5))); q.timeAcceleration = 60; q.attentionStops = false; to(q, q.simTime + 10);
  /* INJECTION: drop the row's `heater_auto` term -> red (AUTO at ~1,010 psig passes the band and the old pressure term). */
  var wasOn = d(); q.handleCommand({ action: 'set_heater', auto: true }); var za = to(q, q.simTime + 10);
  ck('...and heater AUTO un-checks it at once, whatever the pressure', wasOn && !d() && za.control_state.heater_auto === true,
     'before ' + wasOn + ', after ' + d() + ', ' + (za.true_state.pressure_mpa * 145.038 - 14.7).toFixed(0) + ' psig');
  /* OVERDUE (owner 2026-12-15: "when the time is up for a step, turn that step yellow"): on these, the list's own times,
   * the steps the player takes check off before their due time (RD.startRowDue: `act` rows only, printed + 1 min or 10 %; the STOP at 75 % and the hold carry `due: false`). Row 13
   * waits on the heater press this ride delays to 5 h; row 14 (15 h 50 min) is not ridden: both check on the press.
   * INJECTION, by hand: the STOP at 8 min moved to 10 min -> row 5 late, red. */
  var rowsT = []; RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (x) { rowsT = rowsT.concat(x.rows); });
  var lateT = rowsT.slice(0, 13).map(function (row, i) { var due = RD.startRowDue(row); return due != null && !(chk[i] <= due) ? 'row ' + i + ' at ' + chk[i] + ' s, due ' + due + ' s' : null; }).filter(Boolean);
  /* MEASURED seed 42 (2026-12-16), ECCS START to STOP: the cold water cools Tavg at up to 407 degF/hr (226 degC/hr) and the
   * loop dT channel crosses the OTdT rod stop. Before the margins: COOLDOWN RATE HI 6 arrivals, 3 of them 4-8 s after a clear
   * (the meter swinging -101 to -84 degF/hr around the limit); OTdT ROD STOP 3, one 0.1 s after a clear. With them: 3 and 2,
   * the closest 111 s and 51 s apart. INJECTIONS (2026-12-16): drop `clear_hold_s` from cooldown_rate_high -> the first red
   * (6 arrivals, 3 re-lit); drop `clears_above` from otdt_approach -> the second red (3, 1 re-lit). */
  var cr = AL.cooldown_rate_high, ot = AL.otdt_approach;
  ck('the list\'s own times, ECCS START to STOP: COOLDOWN RATE HI lights for the injection cooldown and never re-lights within 30 s of clearing',
     cr.arr >= 1 && cr.arr <= 4 && cr.relit === 0, cr.arr + ' arrivals, gaps ' + (cr.gaps.join('/') || '-') + ' s');
  /* #956 (2026-12-18): on this route OTdT ROD STOP no longer lights between the START and the STOP (MEASURED seeds 42 / 7: 0
   * arrivals; the pre-#956 plant lit it twice). WHAT HOLDS IT DARK since #966 (critic LOW-1): the tile now lights on the
   * engine's own rod-stop bistable, and the delta-T rows are a Mode 1-2 pair (#846) -- disarmed on the tripped plant, so the
   * bistable cannot assert whatever the pressure does (#956's reason, a 973 psi dip that never passes 1,030, no longer
   * decides it). So the START row no longer promises it, and this check pins that it stays dark; the clears_above margin
   * stays covered by the in-and-out OTdT check below (2.9-4.1 % margin, one arrival). */
  ck('...and OTdT ROD STOP stays dark from ECCS START to STOP, as the START row now reads', ot.arr === 0, ot.arr + ' arrivals, gaps ' + (ot.gaps.join('/') || '-') + ' s');
  ck('the list\'s own times: rows 0-12 check off before their due time', !lateT.length, lateT.join('; ') || rowsT.slice(0, 13).map(function (row, i) { return i + ':' + chk[i] + '/' + RD.startRowDue(row); }).join(' '));
})();

/* 2b. THE LIST CHECKS ITSELF OFF (owner, 2026-12-11). Rows count down the whole list: 0-8 the accident (4 is the AFW valve, 6 the boil, after the two 8 min steps), 9-14 the recovery (10 the fuel, after the block valve; text review 2026-12-15). */
(function () {
  var q = boot(); to(q, 2); q.attentionStops = false;
  var done = function () { return ss(q).done.slice().sort(function (a, b) { return a - b; }).join(); };
  ck('nothing is checked off before the accident begins', done() === '', done());
  press(q); to(q, 8);
  ck('the first row checks off as the accident begins, and no other', done() === '0', done());
  to(q, 30); ck('the relief valve and the reactor trip check off by 30 s', done() === '0,1,2', done());
  q.timeAcceleration = 60; to(q, 200); ck('safety injection checks off when it starts', done() === '0,1,2,3', done());
  /* MEASURED (two pumps): boiling at 510 s (seed 42), 515 s (seed 7), 1,025 psig. */
  to(q, 480); ck('at 8 minutes the stop row waits for the player', done().split(',').indexOf('5') < 0, done());
  q.handleCommand({ action: 'set_hpi', active: false }); to(q, 600);
  ck('by 10 minutes boiling has checked off, and stopping ECCS checks that row, and not the restart', done() === '0,1,2,3,5,6', done());
  var sv = JSON.parse(JSON.stringify(q.saveState()));
  to(q, 4500);
  /* THE CODE SAFETIES LIFT ON THE SOLID PRESSURIZER, AND THE BOARD'S COUNT SAYS SO (owner 2026-12-11, the SAFETY indication).
   * MEASURED on this ride (one pump, STOP 11 min): the first lift at 70.3 min, open 12 s; two pumps, STOP 8 min: 73.9 min since the pressurizer loses heat to the room (2026-12-23, #855;
   * 68.5 on the plant before, 67.7 on this one with no loss), so read at 75 min, was 73. The count is what the SAFETY word reads.
   * INJECTION: drop the `safetyLifts` increment in pwr2_pressurizer.js -> red. */
  var sfN = q.assembleSnapshot().instruments.safety_lift_count;
  ck('the pressurizer safeties have lifted by 75 min with no AFW, and the plant counts it for the board', sfN >= 1, sfN);
  q.handleCommand({ action: 'set_rcp', running: false }); to(q, 4960);
  ck('pumps off and the core uncovering check off; the AFW row waits for the player', done() === '0,1,2,3,5,6,7,8', done());
  q.handleCommand({ action: 'close_block_valve' }); q.handleCommand({ action: 'set_afw_block', open: true }); q.handleCommand({ action: 'set_hpi', active: true });
  to(q, 5000); ck('the AFW row and the two recovery rows check off as they are done; the fuel, ECCS-stop and pump-restart rows do not', done() === '0,1,2,3,4,5,6,7,8,10,11', done());
  q.handleCommand({ action: 'set_rcp', running: true }); to(q, 5040);
  ck('restarting the pump checks the last row', done() === '0,1,2,3,4,5,6,7,8,10,11,14', done());
  /* THE VERDICT (layman pass 2026-12-15: "The ending gives no verdict"). Here the block valve, AFW and ECCS START came at 1 h 22 min,
   * before any damage, so the saved case. INJECTION: `verdict` deleted from start_tmi2.js -> red. */
  var LT = RD.FREE_PLAY_STARTS.three_mile_island.list, vz = q.assembleSnapshot();
  ck('with the pump restarted and the fuel never damaged, the end line gives the saved verdict', vz.true_state.fuel_damaged === false &&
     /never damaged/.test(RD.startVerdict(LT, vz.true_state, vz.instruments, ss(q).done) || ''), RD.startVerdict(LT, vz.true_state, vz.instruments, ss(q).done));
  q.handleCommand({ action: 'set_hpi', active: false }); to(q, 5050);
  /* letdown is still flowing here (the 17 % cut never isolated it), but the heaters are still shed from safety injection, so the
   * heaters-and-letdown row waits for the heater press (critic round 1). INJECTION: drop the row's `and` -> red here. */
  /* OWNER 2026-12-15 (Davis-Besse playthrough, the same START-then-STOP pair): the STOP row reverses the live START row,
   * so the START row stays checked (simulation_service.js `reversed`); this asserted the un-check before.
   * INJECTION, by hand 2026-12-15: `reversed` returning false -> 0-8,10,12,14 and red. */
  ck('stopping the restarted ECCS checks the stop row and leaves the start row checked; letdown flowing alone does not check the heater row', done() === '0,1,2,3,4,5,6,7,8,10,11,12,14', done());
  q.handleCommand({ action: 'set_heater', power_pct: 50 }); var hz = to(q, q.simTime + 2).true_state, hpsig = hz.pressure_mpa * 145.038 - 14.7;
  /* MEASURED here: 2,019 psig, hot plant, letdown flowing, heaters unshed. MANUAL above 1,050 psi on the tile fails the band
   * (graded on the heaters since 2026-12-16; a pressure-under-1,100-psig term did it before, critic round 2), so it stays
   * unchecked; the band ride above proves it checks. */
  ck('heater MANUAL with letdown flowing, the tile far above 1,050 psi, leaves the heaters-and-letdown row unchecked',
     hpsig > 1100 && !hz.pzr_heaters_shed && hz.letdown_flow_actual > 0 && done() === '0,1,2,3,4,5,6,7,8,10,11,12,14', done() + ', ' + hpsig.toFixed(0) + ' psig');
  q.handleCommand({ action: 'set_hpi', active: true }); to(q, q.simTime + 5);
  ck('a second START leaves the start and stop rows checked', done() === '0,1,2,3,4,5,6,7,8,10,11,12,14', done());
  q.handleCommand({ action: 'open_block_valve' }); to(q, q.simTime + 5);
  ck('reopening the block valve un-checks its row and no other', done() === '0,1,2,3,4,5,6,7,8,11,12,14', done());
  q.loadState(JSON.parse(JSON.stringify(sv))); ck('a save brings back the rows checked when it was made', done() === '0,1,2,3,5,6', done());
  /* A SAVE FROM BEFORE THE REORDER (rev 1, no list_rev) checked the same rows under their old numbers: boil 4, STOP 6. It loads
   * renumbered (simulation_service.js renumberDone). INJECTION, by hand 2026-12-15: `renumber` deleted from start_tmi2.js -> '0,1,2,3,4,6', red. */
  var old = JSON.parse(JSON.stringify(sv)); delete old.metadata.start_script.list_rev; old.metadata.start_script.done = [0, 1, 2, 3, 4, 6];
  q.loadState(old); ck('a save from before the 2026-12-15 reorder loads its checked rows renumbered (boil 4 -> 6, STOP 6 -> 5)', done() === '0,1,2,3,5,6' && sv.metadata.start_script.list_rev === 3, done() + ' rev ' + sv.metadata.start_script.list_rev);
  /* A REV-2 SAVE (#956 critic round 1, 2026-12-18): the fuel row moved above the block valve, fuel 10 -> 9, block 9 -> 10. The fuel
   * row is not `live`, so once checked it stays checked through the load's re-grade (the live block valve row would be re-graded
   * against this 10-minute plant, valve open, and drop out -- MEASURED, so it cannot carry the proof). A rev-2 save with its fuel
   * row (10 then) checked loads with row 9 checked and row 10 not.
   * INJECTION 2026-12-18 (the `2:` map deleted, in memory): old 10 lands on the live block valve row, which re-grades off; row 9
   * missing -> red. */
  var has = function (i) { return ss(q).done.indexOf(i) >= 0; };
  var old2 = JSON.parse(JSON.stringify(sv)); old2.metadata.start_script.list_rev = 2; old2.metadata.start_script.done = [0, 1, 2, 3, 10];
  q.loadState(old2); ck('a rev-2 save with its fuel row (10 then) checked loads with the fuel as row 9, row 10 unchecked', has(9) && !has(10), done());
  var old1b = JSON.parse(JSON.stringify(sv)); delete old1b.metadata.start_script.list_rev; old1b.metadata.start_script.done = [0, 1, 2, 3, 9];
  q.loadState(old1b); ck('...and a rev-1 save with its fuel row (9 then, as now) checked keeps row 9', has(9) && !has(10), done());
  delete sv.metadata.start_script.done; q.loadState(JSON.parse(JSON.stringify(sv))); to(q, q.simTime + 60);
  ck('a save from before the check-offs loads, and checks what still holds', done() === '0,1,2,6', done());
})();

/* NO VERDICT FROM A PUMP BUMPED BACK ON MID-ACCIDENT (#955, owner playtest mxsyilq2, public 1.11.1): pumps off at 80.15 min, one
 * back on 6 s later, before the block valve or any ECCS restart. With the row's old `after: 'off'` it checked and the verdict read
 * "never damaged" for 1.3 min, 70 min before his damage latched. INJECTION: `after: 'restart'` back to 'off' -> red. */
(function () {
  var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime;
  to(q, t0 + 480); q.handleCommand({ action: 'set_afw_block', open: true }); q.handleCommand({ action: 'set_hpi', active: false });
  to(q, t0 + 4810); q.handleCommand({ action: 'set_rcp', running: false });
  to(q, t0 + 4816); q.handleCommand({ action: 'set_rcp', running: true }); var z = to(q, t0 + 4846);
  var LT = RD.FREE_PLAY_STARTS.three_mile_island.list, d = ss(q).done || [], v = RD.startVerdict(LT, z.true_state, z.instruments, d);
  ck('a pump bumped back on at 80 min, before the block valve or an ECCS restart, does not check the last row or give a verdict',
     z.true_state.pump_running === true && d.indexOf(14) < 0 && v === null, 'done ' + d.join(',') + '; verdict ' + v);
})();

/* THE VERDICT'S PICKER (RD.startVerdict, simulation_service.js): none until the RCP ON row is checked; then by fuel_damaged.
 * INJECTION: the picker's `done` test dropped -> the first goes red. */
(function () {
  var LT = RD.FREE_PLAY_STARTS.three_mile_island.list;
  ck('no verdict before the last step; after it, damaged fuel gets the damaged verdict and intact fuel the saved one',
     RD.startVerdict(LT, { fuel_damaged: true }, {}, [0, 1, 13]) === null &&
     /damaged, as in 1979/.test(RD.startVerdict(LT, { fuel_damaged: true }, {}, [14]) || '') &&
     /never damaged/.test(RD.startVerdict(LT, { fuel_damaged: false }, {}, [14]) || ''));
})();

/* THE VERDICT'S AND THE END LINE'S CLAIM, ON BOTH ROUTES (critic round 1, 2026-12-15): "AFW at 8 min, block valve and ECCS START by
 * 1 h 40 min save it". With the AFW at 8 min those two at 1 h 40 min keep the fuel intact; with the AFW never opened they do not
 * (critic MEASURED seeds 42 and 7: uncovered 1:19:30, damaged 1:34:00), so the AFW must be in the line.
 * INJECTION: "AFW at 8 min, " dropped from the damaged verdict -> red. */
(function () {
  function ride(afw) {
    var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime, dmg = null;
    var ev = [[480, { action: 'set_hpi', active: false }], [4380, { action: 'set_rcp', running: false }], [6000, { action: 'close_block_valve' }], [6000, { action: 'set_hpi', active: true }]];
    if (afw) ev.unshift([480, { action: 'set_afw_block', open: true }]);
    for (var t = 60; t <= 10800 && dmg === null; t += 60) {
      while (ev.length && ev[0][0] <= t) { to(q, t0 + ev[0][0]); q.handleCommand(ev.shift()[1]); }
      if (to(q, t0 + t).true_state.fuel_damaged) dmg = t;
    }
    return dmg;
  }
  var withA = ride(true), noA = ride(false), LT = RD.FREE_PLAY_STARTS.three_mile_island.list;
  var vD = RD.startVerdict(LT, { fuel_damaged: true }, {}, [14]) || '';
  ck('block valve and ECCS START at 1 h 40 min save the fuel with the AFW opened at 8 min and not without it, and the damaged verdict and the end line both name the AFW',
     withA === null && noA !== null && /AFW at 8 min, block valve and ECCS START by 1 h 40 min/.test(vD) && /AFW at 8 min, block valve and ECCS START by 1 h 40 min/.test(LT.end),
     'AFW 8 min: ' + (withA === null ? 'never damaged' : 'damaged ' + withA / 60 + ' min') + '; no AFW: ' + (noA === null ? 'never damaged' : 'damaged ' + noA / 60 + ' min'));
})();

/* 3. REWIND */
var r = boot(); to(r, 30); r.checkpoints = []; press(r);
ck('the press lays a Rewind point', r.checkpoints.length === 1);
to(r, 33); r._pushCheckpoint(); to(r, 60); r._pushCheckpoint();
ck('it has started by 60 s', fired(r));
r.handleCommand({ action: 'clear_failure', failure_id: 'loss_of_feedwater' });
r.handleCommand({ action: 'rewind', steps: 1, exact: true });
r.handleCommand({ action: 'clear_failure', failure_id: 'loss_of_feedwater' }); to(r, 90);
ck('Rewind to after the start does not start it again', ids(r).indexOf('loss_of_feedwater') < 0 && ids(r).indexOf('condensate_polisher_trip') >= 0, ids(r).join());
r.handleCommand({ action: 'rewind', steps: 2, exact: true });
ck('Rewind into the countdown: not started yet, still armed', !fired(r) && ss(r).armed_at != null && r.simTime < 34);
var f2 = firesAt(r, 60);
ck('and it starts at the same moment as the first time', f2 != null && Math.abs(f2 - 35) < 0.12, f2);
r.handleCommand({ action: 'rewind', steps: r.checkpoints.length, exact: true });
ck('Rewind to before the press brings the button back', ss(r).armed_at === null && !fired(r));
to(r, 90); ck('and nothing starts until it is pressed', !fired(r));
press(r); ck('a new press starts it', firesAt(r, 100) != null);

/* 4. SAVE AND LOAD, into a fresh page */
function reload(from) { var n = new RD.SimulationService({ seed: 42 }); n.selectPlant('pwr2', 'hot_full_power', null); n.loadState(JSON.parse(JSON.stringify(from.saveState()))); return n; }
var a = boot(); to(a, 10); var a0 = reload(a);
ck('a save before the press loads ready', ss(a0) && ss(a0).armed_at === null && press(a0).type !== 'blocked');
press(a); to(a, 12); var a1 = reload(a), f3 = firesAt(a1, 40);
ck('a save in the countdown resumes it', f3 != null && Math.abs(f3 - 15) < 0.12, f3);
var a2 = reload(a1);
ck('a save after it keeps the polisher failed and does not start it again', fired(a2) && ss(a2).fired === 1 && press(a2).type === 'blocked');
/* THE AFW VALVE'S TAG (owner, 2026-12-11): hung at boot, lifted by its command, the valve untouched; a save
 * and a Rewind carry which side of the lift they are on. INJECTION: drop tag_off from copyScript -> 2 red. */
var g = boot(); to(g, 5); g._pushCheckpoint(); to(g, 8);
var g0 = ss(g).tag_off, gr = g.handleCommand({ action: 'remove_start_tag' }), gs = g.assembleSnapshot();
ck('the tag hangs at boot, and lifting it leaves the AFW valve shut', g0 === false && gr.type !== 'blocked' && ss(g).tag_off === true && gs.true_state.afw_blocked === true, g0 + ' ' + ss(g).tag_off);
ck('a save keeps it lifted', reload(g).startScript.tag_off === true);
g.handleCommand({ action: 'rewind', steps: 1, exact: true });
ck('a Rewind to before the lift hangs it again', ss(g).tag_off === false);
ck('another starting condition has no tag to lift', boot('hot_full_power').handleCommand({ action: 'remove_start_tag' }).type === 'blocked');
var old = JSON.parse(JSON.stringify(boot('hot_full_power').saveState())); delete old.metadata.start_script;
var o = boot('hot_full_power'); o.loadState(old);
ck('a save from before this start loads with no script', ss(o) === null);

/* 5. LEAVING IT */
var l = boot(); press(l); to(l, 20);
l.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: IC });
ck('Reset returns to the start, ready', l.simTime === 0 && ss(l).armed_at === null && !fired(l) && ids(l).length === 2);
press(l); l.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' }); to(l, 20);
ck('another starting condition cancels a countdown and carries no failure', ss(l) === null && !ids(l).length);
l.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: IC }); press(l);
l.handleCommand({ action: 'start_checklist', procedure_id: RD.MANUAL_PROCEDURES.pwr2[0].id }); to(l, 20);
ck('a walkthrough started on it cancels the countdown', ss(l) === null && !fired(l));
l.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: IC }); press(l);
l.handleCommand({ action: 'start_opener', opener_id: 'opener_pwr2_hfp' });
ck('so does the guided opener', ss(l) === null && !ids(l).length);

/* SUBCOOLING LOST DOES NOT CHATTER AT SATURATION (owner's playtest 2026-12-15: "it came back later ... and the ack all
 * didn't help"). MEASURED, his bundle replayed (seed 4660): true margin 0.00 for 11,083-11,385 s while the meter read
 * -0.85 to +2.85 degF in a ~21 s swing; with a bare 0 clear the CRITICAL tile re-arrived unacknowledged 7 times in
 * 141 s, with the 2.8 degC (5 degF) clear twice in 900 s (both at real events). Fed here to the PWR2 alarm evaluator at
 * the measured range and period: lit once, it stays lit, and a real recovery past +5 degF still clears it.
 * INJECTION: drop `clears_above` from subcooling_lost -> the first check goes red (8 arrivals). */
(function () {
  var q = boot(), L = q.layer, ins = JSON.parse(JSON.stringify(to(q, 1).instruments)), arr = 0, prev = 'clear', st;
  function step(m) { ins.subcooling_margin = m; L._evalAlarms(ins, 0.1); st = L.alarmStates.subcooling_lost || 'clear';
    if (prev === 'clear' && st !== 'clear') arr++; prev = st; }
  for (var t = 0; t < 5; t += 0.1) step(-0.3);
  for (t = 0; t < 141; t += 0.1) step((1.0 + 1.85 * Math.sin(2 * Math.PI * t / 21)) / 1.8);
  ck('subcooling lost, metered -0.85 to +2.85 degF around saturation for 141 s: arrives once and stays lit', arr === 1 && st !== 'clear', arr + ' arrivals');
  for (t = 0; t < 5; t += 0.1) step(6 / 1.8);
  ck('and clears once the margin is really back (+6 degF)', st === 'clear', st);
})();

/* COOLDOWN RATE HI'S TURN-OFF MARGIN IS TIME, AND IT NEVER BLINDS THE TILE (owner 2026-12-16, "2. Yes, add a turn off margin").
 * The meter is the smaller of a 600 s and a 30 s filter, so in a cooldown hovering at the limit it follows the fast one: MEASURED
 * on the small-break LOCA (run_start_sbloca), -100 to -30 degF/hr in a ~30 s cycle, lit ~17 s, quiet 6-15 s; 186 arrivals over the
 * runner, 135 within 30 s of a clear. Fed here at that shape: lit once, it stays lit; a real arrival is never delayed; a real
 * recovery clears it 25 s later; a save taken mid-hold and restored clears at the same moment (critic H2, #151). INJECTION (2026-12-16): drop `clear_hold_s` from cooldown_rate_high -> the second and third go red. */
(function () {
  var q = boot(), L = q.layer, ins = JSON.parse(JSON.stringify(to(q, 1).instruments)), arr = 0, prev = 'clear', st, clearedAt = null, T = 0;
  function step(fph) { ins.tavg_rate = fph / 1.8; L._evalAlarms(ins, 0.1); T += 0.1; st = L.alarmStates.cooldown_rate_high || 'clear';
    if (prev === 'clear' && st !== 'clear') arr++; if (prev !== 'clear' && st === 'clear' && clearedAt == null) clearedAt = T; prev = st; }
  for (var t = 0; t < 5; t += 0.1) step(-20);
  var lit0 = st;
  step(-101);
  ck('Cooldown Rate High: a cooldown past 100 degF/hr lights it on the first evaluation', lit0 === 'clear' && st !== 'clear', lit0 + ' -> ' + st);
  for (t = 0; t < 317; t += 0.1) step((t % 30) < 17 ? -101 : -30 - 20 * Math.sin(Math.PI * ((t % 30) - 17) / 13));
  ck('...metered -101 to -30 degF/hr in a 30 s cycle for 5 min, lit 17 s of each: arrives once and stays lit', arr === 1 && st !== 'clear', arr + ' arrivals');
  var t1 = T; clearedAt = null;
  for (t = 0; t < 60; t += 0.1) step(-20);
  var dly = clearedAt == null ? null : clearedAt - t1;
  ck('...and clears 25 s after the rate is really back under the limit (-20 degF/hr)', dly != null && dly > 24 && dly < 26.5, dly == null ? 'never' : dly.toFixed(1) + ' s');
  /* SAVE MID-HOLD (critic H2, 2026-12-16): the dropout timer rides in the layer's save. INJECTION (2026-12-16): drop
   * `alarmClearFor` from ControlLayer.saveState -> red (the restored copy clears 25 s after the restore). */
  for (t = 0; t < 5; t += 0.1) step(-101);
  for (t = 0; t < 10; t += 0.1) step(-20);
  var sv = JSON.parse(JSON.stringify(L.saveState())), tS = T, a1 = null, a2 = null;
  while (a1 == null && T - tS < 60) { step(-20); if (st === 'clear') a1 = T - tS; }
  L.loadState(sv); prev = L.alarmStates.cooldown_rate_high || 'clear'; T = tS;
  while (a2 == null && T - tS < 60) { step(-20); if (st === 'clear') a2 = T - tS; }
  ck('...and a save taken 10 s into the hold, restored, clears when the original did', a1 != null && a2 != null && Math.abs(a1 - a2) < 0.15,
     'original ' + (a1 == null ? 'never' : a1.toFixed(1)) + ' s, restored ' + (a2 == null ? 'never' : a2.toFixed(1)) + ' s after the save');
})();

/* THE OTdT / OPdT ROD STOP TILES CLEAR AT TWICE THE STOP LINE (owner 2026-12-16), as their interlocks do. A margin that dips under
 * 3 %, climbs to 4 % and dips again is one approach, not two. INJECTIONS (2026-12-16): drop `clears_above` from otdt_approach -> its check red (2 arrivals); from opdt_approach -> its check red.
 * #966: the tiles ARRIVE on the engine's own held rod-stop bistable (`otdt_rod_stop` / `opdt_rod_stop`, `arrive_on`), not on this
 * reading crossing 3 %: the ride drives both, the bistable as the engine reports it. A dip of the board's margin under 3 % with
 * the engine's stop NOT standing (a noise sample on the facade's own stream) lights nothing. INJECTION (#966): drop `arrive_on`
 * from the pwr2_shell override -> the dip check red (the tile lights on the margin alone, 1 arrival). */
(function () {
  var q = boot(), L = q.layer, ins = JSON.parse(JSON.stringify(to(q, 1).instruments)), seq = [];
  ['otdt', 'opdt'].forEach(function (k) {
    var id = k + '_approach', arr = 0, prev = 'clear', st;
    function step(m, stop, s) { for (var t = 0; t < s; t += 0.1) { ins[k + '_margin'] = m; ins[k + '_rod_stop'] = stop; L._evalAlarms(ins, 0.1); st = L.alarmStates[id] || 'clear';
      if (prev === 'clear' && st !== 'clear') arr++; prev = st; } }
    step(50, false, 3); step(2.9, false, 1); var dip = arr;
    step(2.9, true, 1); step(4.1, false, 5); step(2.9, true, 1); step(4.1, false, 5);
    var held = st; step(7, false, 3);
    seq.push(k + ' ' + arr + ' arrivals (' + dip + ' on the margin dip alone), ' + held + ' at 4.1 %, ' + st + ' at 7 %');
    ck((k === 'otdt' ? 'OTdT' : 'OPdT') + ' ROD STOP: a margin dip with the engine stop not standing lights nothing; in and out between 2.9 and 4.1 % it arrives once; above 6 % it clears',
       dip === 0 && arr === 1 && held !== 'clear' && st === 'clear', seq[seq.length - 1]);
  });
})();

console.log('\nSTART: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
