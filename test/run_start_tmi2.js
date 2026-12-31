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
['scenarios/start_tmi2.js', 'ui/manual_procedures.js'].forEach(function (f) { require(path.join(ROOT, f)); });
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
/* THE CORE FLOOD TANKS START OPEN (owner 2026-12-23: "why does the accumulator valve start closed?"): the men who shut them say it was
 * during the accident (ML19242D907, start_tmi2.js `setup`). RE-FORMED: this asserted the valve shut. INJECTION: put
 * `{ action: 'close_accumulator_valve', lineup: true }` back in `setup` -> red. */
ck('the start finds the core flood tanks open, as a plain full-power start does', (function () {
  var q = boot(); q.advanceCycles(1); var h = boot('hot_full_power'); h.advanceCycles(1);
  return q.engine.getTrueState().accumulator_valve_open === true && h.engine.getTrueState().accumulator_valve_open === true; })());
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

/* THE LIST DONE AS IT READS, TO THE END (#972, 2026-12-23): the clock steps at their times, the cued ones when the tiles show the cue.
 * Owner: "We don't have to follow their times exactly but we should try to have the same order and reasoning as much as possible."
 * Every reason a row after the START gives is asked of the plant here. Replaces the rides of the 75 % STOP and the heater and letdown
 * band (2026-12-11 to 2026-12-21), whose rows are gone. Seed 42 in the gate; seed 7 measured by hand (start_tmi2.js).
 * RE-FORMED the same day: the list ended 30 min after RCP ON, and the plant did not: the margin was 0 again 3 h later and the pump cavitated (heaters
 * shed, no row to bring them back). The ride now goes ten hours past the last step. The old list's steps on this form: red (no `heat`).
 * INJECTIONS, by hand 2026-12-23: see each check. */
var rowsT = []; RD.FREE_PLAY_STARTS.three_mile_island.list.parts.forEach(function (x) { rowsT = rowsT.concat(x.rows); });
function cueMet(i, z, since) { return [].concat(rowsT[i][3].cue || []).every(function (c) { return RD.startCondMet(c, z.true_state, z.instruments, null, since); }); }
function rowOf(id) { for (var i = 0; i < rowsT.length; i++) if (rowsT[i][3].done.id === id) return i; return -1; }
var SEQ = [['stop2', { action: 'set_hpi', active: false }], ['restart2', { action: 'set_hpi', active: true }], ['vent', { action: 'open_block_valve' }],
           ['shut2', { action: 'close_block_valve' }], ['heat', { action: 'set_heater', auto: true }], ['stop3', { action: 'set_hpi', active: false }], ['rcp_on', { action: 'set_rcp', running: true }], ['let', { action: 'set_letdown', open: true }]];
(function () {
  var q = boot(); to(q, 2); q.attentionStops = false; press(q); q.timeAcceleration = 60; var t0 = q.simTime, on = {}, chk = {}, at = {}, k = 0, z, ts, ins,
      uncB = { min: Infinity, t: null }, stopT = null, unc2 = 0, acc = 101, lifts0 = null, pk = 0, hot = null, low = Infinity, flowHi = null, flowVent = 0, ven = { p: Infinity, gpm: 0, gas0: null, out: 0, h2: null }, gas = {}, end = null, early = null, spr = 0, cut = 0, unchk = 0, man = null, manCut = null, made = 0, madeUn = 0, tail = { p0: Infinity, p1: 0, low: Infinity, unc: 0 };
  /* TURN-OFF MARGINS (owner 2026-12-16): every evaluation of the two tiles counted from ECCS START (3 h 20 min) to the STOP. */
  var AL = { cooldown_rate_high: { arr: 0, relit: 0, gaps: [] }, otdt_approach: { arr: 0, relit: 0, gaps: [] } }, alT = 0, alPrev = {}, alClr = {}, tv = [], relitAt = [];
  var alL = q.layer, alE = alL._evalAlarms;
  alL._evalAlarms = function (ins, dt) {
    alE.call(this, ins, dt); alT += dt || 0;
    if (stopT !== null || q.simTime - t0 < 12000) return;
    tv.push([alT, q.engine.getTrueState().tavg_c * 1.8]);
    Object.keys(AL).forEach(function (id) { var on = (this.alarmStates[id] || 'clear') !== 'clear';
      if (on && !alPrev[id]) { AL[id].arr++; if (alClr[id] != null) { var g = alT - alClr[id]; AL[id].gaps.push(g.toFixed(0)); if (g < 30) { AL[id].relit++; if (id === 'cooldown_rate_high') relitAt.push(alT); } } }
      if (!on && alPrev[id]) alClr[id] = alT; alPrev[id] = on; }, this);
  };
  var ev = [[480, { action: 'set_afw_block', open: true }], [480, { action: 'set_hpi', active: false }], [4380, { action: 'set_rcp', running: false }],
            [8280, { action: 'close_block_valve' }], [12000, { action: 'set_hpi', active: true }]];
  for (var t = 30; t <= 90000 && !end; t += 30) {
    while (ev.length && ev[0][0] <= t) { to(q, t0 + ev[0][0]); q.handleCommand(ev.shift()[1]); }
    z = to(q, t0 + t); ts = z.true_state; ins = z.instruments;
    (z.metadata.start_script.done || []).forEach(function (i) { if (chk[i] == null) chk[i] = t; });
    acc = Math.min(acc, ts.accumulator_volume_pct);
    if (t >= 8580 && t < 12000 && ts.core_uncovered_frac < uncB.min) { uncB.min = ts.core_uncovered_frac; uncB.t = t; }
    if (t === 12000) lifts0 = ins.safety_lift_count;
    if (t > 14400) unc2 = Math.max(unc2, ts.core_uncovered_frac);
    if (at.restart2 && !at.vent && t > at.restart2 + 600) { flowHi = Math.max(flowHi || 0, ts.hpi_flow_normalized || 0); hot = Math.max(hot || 0, ts.subcooling_c); }
    if (at.vent && !at.shut2) flowVent = Math.max(flowVent, ts.hpi_flow_normalized || 0);
    if (at.vent && t <= at.vent + 900) { ven.p = Math.min(ven.p, ins.primary_pressure * 145.038); ven.gpm = Math.max(ven.gpm, ins.hpi_flow * RD.pwr2.eccs.ratedGpm()); if (ven.gas0 === null) ven.gas0 = ts.rcs_h2_kg; }
    if (at.vent && !ven.out && ts.rcs_h2_kg < ven.gas0 - 0.05) { ven.out = t - at.vent; ven.h2 = ins.ctmt_h2; }
    if (at.rcp_on) { low = Math.min(low, ts.subcooling_c); if (ts.rcp_cavitating) end = 'cavitating'; else if (t >= at.rcp_on + 36000) end = 'smooth';
      if (t >= at.rcp_on + 14400) { tail.p0 = Math.min(tail.p0, ts.pressure_mpa * 145.038); tail.p1 = Math.max(tail.p1, ts.pressure_mpa * 145.038); tail.low = Math.min(tail.low, ts.subcooling_c * 1.8); } }
    if (t > 12000 && !ts.pump_running) spr = Math.max(spr, ts.spray_flow_pct || 0);
    /* SHUT TOO SOON, ON A COPY OF THE PLANT: ten minutes after the block valve opens, shut it, then open it again */
    if (at.vent && !early && t >= at.vent + 600) {
      var c = new RD.SimulationService({ seed: 42 }); c.selectPlant('pwr2', 'hot_full_power', null); c.loadState(JSON.parse(JSON.stringify(q.saveState()))); c.attentionStops = false; c.timeAcceleration = 1;
      var V = rowOf('vent'), S = rowOf('shut2'), dn = function () { var d = ss(c).done; return [d.indexOf(V) >= 0, d.indexOf(S) >= 0].join(); };
      early = [dn()]; c.handleCommand({ action: 'close_block_valve' }); to(c, c.simTime + 5); early.push(dn()); c.handleCommand({ action: 'open_block_valve' }); to(c, c.simTime + 5); early.push(dn());
    }
    if (at.heat && t > at.heat + 60) {
      if (ts.pzr_heaters_shed) cut++; if (ss(q).done.indexOf(rowOf('heat')) < 0) unchk++;
      /* THE CUT ON A COPY OF THE PLANT, MADE BY THE PLAYER'S OWN CONTROLS (2026-12-28): injection and charging off, letdown open. The ride's own dip under 17 % is chance: GitHub's run 52400908877 had none and
       * was red. MEASURED: the level falls from 99.7 % to the cut in 670 s. */
      if (!man) {
        var H = rowOf('heat'), copy = function () { var c2 = new RD.SimulationService({ seed: 42 }); c2.selectPlant('pwr2', 'hot_full_power', null); c2.loadState(JSON.parse(JSON.stringify(q.saveState()))); c2.attentionStops = false; c2.timeAcceleration = 1; return c2; };
        var isOn = function (c2) { return ss(c2).done.indexOf(H) >= 0; }, off = function (c2) { var r = [isOn(c2)]; c2.handleCommand({ action: 'set_heater', power_pct: 0 }); to(c2, c2.simTime + 5); r.push(isOn(c2)); return r; };
        man = off(copy());
        var hc = copy(), h0 = hc.simTime, hz; hc.timeAcceleration = 10;
        [{ action: 'set_hpi', active: false }, { action: 'set_charging_pump', running: false }, { action: 'set_letdown', open: true }].forEach(function (c2) { hc.handleCommand(c2); });
        for (var ht = 10; ht <= 1800 && made < 6; ht += 10) { hz = to(hc, h0 + ht); if (hz.true_state.pzr_heaters_shed) made++; if (!isOn(hc)) madeUn++; }
        if (made) manCut = off(hc);
      }
    }
    if (k < SEQ.length && t > 12060) {
      var row = rowOf(SEQ[k][0]);
      if (cueMet(row, z, t) && (SEQ[k][0] !== 'let' || ts.letdown_flow_actual < 1e-5) && (k < 1 || t >= at[SEQ[k - 1][0]] + 60)) {   // a player who presses as each card lights, a minute between presses
        at[SEQ[k][0]] = t; on[SEQ[k][0]] = { p: ins.primary_pressure * 145.038, sub: ins.subcooling_margin * 1.8, lvl: ins.pzr_level, gas: ts.rcs_h2_kg, h2: ins.ctmt_h2 };
        if (k === 0) stopT = t; q.handleCommand(SEQ[k][1]); k++;
      }
    }
  }
  var txt = function (id) { return id + ' ' + (at[id] / 60) + ' min (' + (on[id] ? on[id].p.toFixed(0) + ' psi, ' + on[id].sub.toFixed(0) + ' degF, ' + on[id].lvl.toFixed(0) + ' %, ' + on[id].gas.toFixed(1) + ' kg gas' : 'never') + ')'; };
  /* #956 (2026-12-18): AFTER THE BLOCK VALVE, NO INJECTION, THE CORE DOES NOT RE-COVER BY ITSELF. 1979: "with all that steam in the
   * system, no natural circulating flow occurs. The system stagnates" (NUREG/CR-1250 Vol. I). MEASURED seeds 42 / 7: lowest 0.631 at 143 min.
   * INJECTION: the pre-#956 plant (circShare and fluidShare both forced to 1) -> 0.000 at 176 min, red. */
  ck('the list\'s own times: from 5 min after the block valve to the ECCS START, with no injection, more than a quarter of the core stays uncovered (#956)',
     uncB.min > 0.25, 'lowest ' + uncB.min.toFixed(3) + ' at ' + (uncB.t / 60) + ' min');
  ck('every cued step after the START finds its cue, in 1979\'s order: STOP, START, block valve open, shut, HEATER AUTO, STOP, RCP ON, LETDOWN open again (the pump start shut it)', k === SEQ.length, SEQ.map(function (x) { return txt(x[0]); }).join('; '));
  /* RE-TIMED 2026-12-23 on the plant whose pressurizer loses heat and drains: the valve shuts at 10 h 5 min (was 10 h 31), the last STOP is 11 h 15 min; seeds 7 / 4660: 10 h 2 / 10 h 5,
   * 11 h 22 / 11 h 15. The rows printed ~11 h and ~12 h -> red here at 45 min; 30 now.
   * 30 -> 40 on 2026-12-27, with the rows at 10 h 30 and 11 h 45: the last bit of the processor's exp and log moves the end of the ride by up to 50 min (GitHub run 52106090196 was red). MEASURED, seed 42
   * as it is, eight times with one-bit noise in Math.exp / log / pow, and seeds 7 and 4660: shut 607.5 to 658 min, the last three 678.5 to 734.5, so 29.5 off at most, and 40 leaves room for a
   * machine not ridden here. The old rows on the latest of them: 58 to 74 off, red. ~11 h 45 min printed as ~10 h 30 min is 49.5 off or more: red.
   * 40 -> 45 on 2026-12-28 (#976): seeds 42 / 7 / 4660 / 1 / 2 / 3 / 5 / 13 shut at 609.5 to 665.5 min and take the last steps at 677 to 743, 38 off at most, so 40 left a machine not ridden here 2 min. ~11 h 45 min printed as ~10 h 30 min is 47 off or more: red.
   * The rows moved to 10 h 45 and 12 h on 2026-12-30: seeds 8 / 21 / 99 shut at 676 / 668 / 634 min and take the last STOP at 746 / 742 / 706, and a play test had 698 and 773. Over the twelve rides that is 53 off at most, was 68 (the listed route on seed 42 is what runs here). */
  var offT = SEQ.map(function (x) { return (at[x[0]] - RD.startRowTime(rowsT[rowOf(x[0])][0]).t) / 60; });
  ck('...each within 45 min of the time its row prints', k === SEQ.length && offT.every(function (d) { return Math.abs(d) <= 45; }), SEQ.map(function (x, i) { return x[0] + ' ' + offT[i].toFixed(1); }).join(', '));
  ck('...and each row checks itself off once its step is taken, the crew\'s STOP not as the last STOP', SEQ.every(function (x) { var c = chk[rowOf(x[0])]; return c != null && c >= at[x[0]] && c <= at[x[0]] + 60; }), JSON.stringify(chk));
  ck('the crew\'s STOP: the pressurizer reads full and the loop boils again, SUBCOOLING MARGIN at 0 within 10 min', !!at.restart2 && on.stop2.lvl > 98 && at.restart2 - at.stop2 <= 600 && on.restart2.sub <= 0.5, txt('restart2'));
  ck('up to the block valve\'s opening the loop stays at boiling, and the open valve lowers pressure and lets more water in', hot !== null && hot * 1.8 < 5 && on.vent && on.shut2 && on.shut2.p < on.vent.p - 50 && flowVent > 0.05,
     'highest margin ' + (hot * 1.8).toFixed(1) + ' degF; ' + txt('vent') + '; ' + txt('shut2') + '; flow ' + flowVent.toFixed(3));
  /* THE ROW'S OWN NUMBERS (owner, 2026-12-29: "I don't see any gas going out on this step or water coming in"): the water within 15 min, the gas after one to three hours, and the hydrogen
   * alarm, which the list waits for before it shuts the valve, within the hours the row prints. INJECTION: INJECT=vent_text prints "1 to 2 hours later" -> red. */
  var vr = rowsT[rowOf('vent')][2]; if (process.env.INJECT === 'vent_text') vr = vr.replace('comes 2 to 4 hours later', 'comes 1 to 2 hours later');   // since 2026-12-31 the row prints the hours to the alarm only; 1,100 psi, 60 gpm, the gas after 1 to 3 hours and 4 % are what it said before
  var vh = /pumps can add water\. The hydrogen alarm comes (\d+) to (\d+) hours later\./.exec(vr), vn = vh ? [vh[0], 1100, 60, 1, 3, 4, vh[1], vh[2]] : [], toAlarm = at.shut2 - at.vent, num = function (i) { return +String(vn[i]).replace(',', ''); };
  ck('what the open row says is what the gauges show: pressure and injection within 15 min, hydrogen only later', !!vn[0] && Math.abs(ven.p - num(1)) <= 60 && Math.abs(ven.gpm - num(2)) <= 15 && ven.out >= num(3) * 3600 && ven.out <= num(4) * 3600 && toAlarm >= num(6) * 3600 && toAlarm <= num(7) * 3600 && on.shut2 && Math.abs(on.shut2.h2 - num(5)) < 0.3,
     ven.p.toFixed(0) + ' psi, ' + ven.gpm.toFixed(0) + ' gpm, gas leaves after ' + (ven.out / 60).toFixed(0) + ' min with ' + (ven.h2 || 0).toFixed(2) + ' % in the containment, the alarm after ' + (toAlarm / 60).toFixed(0) + ' min');
  /* 6.7 -> 7 kg on 2026-12-30: the alarm comes with 6.5 to 6.8 kg left on ten routes (start_tmi2.js). INJECTION, by hand 2026-12-23: the shut row's cue and `and` 6.6 kg raised to 12 and the 4.1 % dropped -> red. */
  ck('gas leaves while it is open until the containment hydrogen alarm (4.1 %) stands, and with the heaters on SUBCOOLING MARGIN passes 50 degF within 90 min of the valve shutting',
     on.shut2 && on.shut2.gas <= 7 && on.shut2.h2 >= 4.1 && at.stop3 - at.shut2 <= 5400, txt('shut2') + ', containment ' + (on.shut2 && on.shut2.h2.toFixed(2)) + ' %; ' + txt('stop3'));
  /* INJECTIONS: `live` dropped from the open row -> red (true,false after the shut); `and` dropped from the shut row -> red (true,true). */
  ck('shut ten minutes after it opened, the block valve checks nothing: the open row un-checks, the shut row stays open, and opening it again takes the list back',
     !!early && early.join(' ') === 'true,false false,false true,false', early && early.join(' '));
  /* THE PLANT'S OWN HEATER CUT DOES NOT UN-CHECK THE PLAYER'S STEP (2026-12-23). On this machine the level dips under 17 % for about 50 s an hour after HEATER AUTO: the heaters cut out and come back, still in AUTO, and
   * the row un-checked and lit its card for a press already made. INJECTIONS: `keep` dropped from the row -> red; its `heater_auto` dropped -> red (OFF in the cut left it checked). */
  ck('the low-level heater cut leaves HEATER AUTO checked, and the player taking the heaters off AUTO un-checks it, during the cut as well', made === 6 && madeUn === 0 && unchk === 0 && man && man.join() === 'true,false' && manCut && manCut.join() === 'true,false', made + ' samples cut on the copy, ' + madeUn + ' un-checked; in the ride ' + cut + ' samples cut, ' + unchk + ' un-checked; ' + man + '; in the cut ' + manCut);
  ck('from 4 h on the core stays covered, no safety valve lifts and the core flood tanks, open all along, never discharge', unc2 === 0 && ins.safety_lift_count === lifts0 && acc > 99.5, 'uncovered ' + unc2 + ', lifts ' + (ins.safety_lift_count - lifts0) + ', tanks ' + acc.toFixed(1) + ' %');
  /* INJECTIONS, by hand 2026-12-23: the `heat` step taken out of SEQ -> red (no STOP cue by 25 h); the `let` step -> red (2,377-2,500 psi, 225 safety lifts). */
  ck('THE END IS AN END: with nothing more pressed the pump runs ten hours without cavitating, never within 25 degF of boiling, and from the fourth hour pressure holds 2,200-2,300 psi', end === 'smooth' && low * 1.8 > 25 && ts.pump_running === true && tail.p0 > 2200 && tail.p1 < 2300 && tail.low > 90,
     end + ', lowest margin ' + (low * 1.8).toFixed(1) + ' degF, then ' + tail.p0.toFixed(0) + '-' + tail.p1.toFixed(0) + ' psi, ' + tail.low.toFixed(0) + ' degF');
  /* the owner has approved (2026-12-23) weaker spray with the pump off: nothing here may lean on it */
  ck('...and no step leans on pressurizer spray while the pump is off: it never opens', spr === 0, spr);
  /* OVERDUE (owner 2026-12-15: "when the time is up for a step, turn that step yellow"): the clock steps check off before their due time.
   * INJECTION, by hand: the STOP at 8 min moved to 10 min -> row 5 late, red. */
  var lateT = rowsT.map(function (row, i) { var due = RD.startRowDue(row); return due != null && !(chk[i] <= due) ? 'row ' + i + ' at ' + chk[i] + ' s, due ' + due + ' s' : null; }).filter(Boolean);
  ck('the list\'s own times: every row checks off, none after its due time', !lateT.length && rowsT.every(function (_, i) { return chk[i] != null; }), lateT.join('; '));
  /* MEASURED seed 42 (2026-12-16), ECCS START to STOP: the cold water cools Tavg at up to 407 degF/hr (226 degC/hr). The 2026-12-16
   * injection (drop `clear_hold_s`: 6 arrivals, 3 re-lit then) no longer reddens this route, below. */
  var cr = AL.cooldown_rate_high, ot = AL.otdt_approach;
  /* A RE-LIGHT WITHIN 30 s IS CHATTER ONLY IF THE PLANT DID NOTHING (re-formed 2026-12-23; it was "none at all"). Seeds 42 / 7 / 4660, one each, 12 to 18 s after the clear at
   * 3 h 49 min: Tavg really stops falling for about 45 s (507.3 to 506.9 degF, 40 degF/hr) and then drops 6 degF in 15 s. Two cooldowns, two alarms. So: before each re-light a
   * 20 s stretch under the 100 degF/hr limit, and then a true fall past 300 degF/hr, which a meter hovering at its limit has not. INJECTION 2026-12-23: the setpoint at -110 degF/hr, where the meter hovers here,
   * and `clear_hold_s` dropped -> red (9 arrivals, 160 / 160). Dropping the hold alone moves nothing on this route now (2 arrivals, 41 s apart); section 5's metered cycle gates the hold. */
  var slope = function (from, to, best) { var v = null; for (var i = 0, j = 0; i < tv.length; i++) { if (tv[i][0] < from) continue; while (j < tv.length && tv[j][0] < tv[i][0] + 20) j++;
    if (j >= tv.length || tv[j][0] > to) break; var x = (tv[i][1] - tv[j][1]) * 3600 / (tv[j][0] - tv[i][0]); v = v === null ? x : best(v, x); } return v; };
  var pauses = relitAt.map(function (t) { return [slope(t - 60, t, Math.min), slope(t - 20, t + 40, Math.max)]; });
  ck('the list\'s own times, ECCS START to STOP: COOLDOWN RATE HI lights for the injection cooldown, and a re-light within 30 s of clearing is a second real cooldown, not chatter',
     cr.arr >= 1 && cr.arr <= 4 && pauses.every(function (x) { return x[0] < 100 && x[1] > 300; }), cr.arr + ' arrivals, gaps ' + (cr.gaps.join('/') || '-') + ' s; true cooldown before / after a re-light ' + pauses.map(function (x) { return x[0].toFixed(0) + ' / ' + x[1].toFixed(0); }).join(', ') + ' degF/hr');
  /* Since #966 the tile lights on the engine's own rod-stop bistable, disarmed on the tripped plant (#846). */
  ck('...and OTdT ROD STOP stays dark from ECCS START to STOP', ot.arr === 0, ot.arr + ' arrivals');
})();

/* 2b. THE LIST CHECKS ITSELF OFF (owner, 2026-12-11). Rows count down the whole list: 0-8 the accident (4 is the AFW valve, 6 the boil, after the two 8 min steps), 9 the fuel, 10-20 the recovery (12-16 the crew's and the pump over trapped gas, for a damaged core; 17 the heaters; 20 letdown). */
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
  /* RE-FORMED 2026-12-23: this pump start checked the last row and drew the verdict. The verdict now says the plant is stable, and at 1 h 24 min, the
   * heaters off and ECCS running, it is not: the row waits for the last STOP. INJECTION, by hand: its `after` back to 'restart' -> red. */
  q.handleCommand({ action: 'set_rcp', running: true }); to(q, 5040);
  var LT = RD.FREE_PLAY_STARTS.three_mile_island.list, vz = q.assembleSnapshot();
  ck('restarting the pump before the heaters and the last STOP checks nothing and gives no verdict', done() === '0,1,2,3,4,5,6,7,8,10,11' && RD.startVerdict(LT, vz.true_state, vz.instruments, ss(q).done) === null, done());
  q.handleCommand({ action: 'set_hpi', active: false }); to(q, 5050);
  /* OWNER 2026-12-15 (Davis-Besse playthrough, the same START-then-STOP pair): the STOP row reverses the live START row,
   * so the START row stays checked (simulation_service.js `reversed`); this asserted the un-check before.
   * INJECTION, by hand 2026-12-15: `reversed` returning false -> 0-8,10,12 and red. */
  ck('stopping the restarted ECCS checks the stop row and leaves the start row checked', done() === '0,1,2,3,4,5,6,7,8,10,11,12', done());
  q.handleCommand({ action: 'set_hpi', active: true }); to(q, q.simTime + 5);
  ck('a second START checks its own row and leaves the start and stop rows checked', done() === '0,1,2,3,4,5,6,7,8,10,11,12,13', done());
  q.handleCommand({ action: 'open_block_valve' }); to(q, q.simTime + 5);
  ck('reopening the block valve checks the opening row, and the shut row stays checked: the list reversed it (15, the pump over trapped gas, checks too: the pump is running)', done() === '0,1,2,3,4,5,6,7,8,10,11,12,13,14,15', done());
  q.loadState(JSON.parse(JSON.stringify(sv))); ck('a save brings back the rows checked when it was made', done() === '0,1,2,3,5,6', done());
  /* A SAVE FROM BEFORE THE REORDER (rev 1, no list_rev) checked the same rows under their old numbers: boil 4, STOP 6. It loads
   * renumbered (simulation_service.js renumberDone). INJECTION, by hand 2026-12-15: `renumber` deleted from start_tmi2.js -> '0,1,2,3,4,6', red. */
  var old = JSON.parse(JSON.stringify(sv)); delete old.metadata.start_script.list_rev; old.metadata.start_script.done = [0, 1, 2, 3, 4, 6];
  q.loadState(old); ck('a save from before the 2026-12-15 reorder loads its checked rows renumbered (boil 4 -> 6, STOP 6 -> 5)', done() === '0,1,2,3,5,6' && sv.metadata.start_script.list_rev === 5, done() + ' rev ' + sv.metadata.start_script.list_rev);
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
  /* A REV-3 SAVE (2026-12-23): the heater row (13) is gone and the pump row went from 14 to 17, 19 since rev 5. A pump row is `live`, so the map itself is
   * read here. INJECTION: `3:` deleted from `renumber` -> red. */
  var m3 = RD.FREE_PLAY_STARTS.three_mile_island.list.renumber[3];
  var old3 = JSON.parse(JSON.stringify(sv)); old3.metadata.start_script.list_rev = 3; old3.metadata.start_script.done = [0, 1, 2, 3, 13];
  q.loadState(old3); ck('a rev-3 save with the heater row checked loads with that row dropped, not sent to another', !!m3 && m3[14] === 19 && !has(13) && !has(12) && has(3), done());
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
     z.true_state.pump_running === true && d.indexOf(19) < 0 && v === null, 'done ' + d.join(',') + '; verdict ' + v);
})();

/* THE VERDICT'S PICKER (RD.startVerdict, simulation_service.js): none until the RCP ON row is checked; then by fuel_damaged.
 * INJECTION: the picker's `done` test dropped -> the first goes red. */
(function () {
  var LT = RD.FREE_PLAY_STARTS.three_mile_island.list;
  ck('no verdict before the last step; after it, damaged fuel gets the damaged verdict and intact fuel the saved one',
     RD.startVerdict(LT, { fuel_damaged: true }, {}, [0, 1, 18]) === null &&
     /damaged as in 1979/.test(RD.startVerdict(LT, { fuel_damaged: true, letdown_flow_actual: 1 }, {}, [19]) || '') && RD.startVerdict(LT, { fuel_damaged: true, letdown_flow_actual: 0 }, {}, [19]) === null &&
     /never damaged/.test(RD.startVerdict(LT, { fuel_damaged: false, letdown_flow_actual: 1 }, {}, [19]) || ''));
})();

/* A MELTED CORE ENDS THE LIST, whatever is checked, and no step after ECCS START applies to it (start_tmi2.js `verdict`). INJECTIONS: `now`
 * dropped from the case -> red; `WHOLE` dropped from the HEATER row's `only` -> red. */
(function () {
  var LT = RD.FREE_PLAY_STARTS.three_mile_island.list, M = { fuel_damaged: true, melted: true, block_valve_open: false, rcs_h2_kg: 8, letdown_flow_actual: 0 };
  var left = rowsT.map(function (x, i) { return i; }).filter(function (i) { return i > 11 && (!rowsT[i][3].only || [].concat(rowsT[i][3].only).every(function (c) { return RD.startCondMet(c, M, { subcooling_margin: 0 }); })); });
  ck('a melted core gets its verdict at once and no step after ECCS START', /the core melted/.test(RD.startVerdict(LT, M, {}, [0, 1]) || '') && RD.startVerdict(LT, { fuel_damaged: true, melted: false }, {}, [0, 1]) === null && !left.length, 'steps left ' + left.join());
  ck('a `clock` condition is met from its hour on, and never without a clock', RD.startCondMet({ clock: 27000 }, {}, {}, null, 27000) && !RD.startCondMet({ clock: 27000 }, {}, {}, null, 26999) && !RD.startCondMet({ clock: 27000 }, {}, {}));
})();

/* THE VERDICT'S AND THE END LINE'S CLAIM, ON BOTH ROUTES (critic round 1, 2026-12-15): "AFW at 8 min, block valve and ECCS START by
 * 1 h 40 min save it". With the AFW at 8 min those two at 1 h 40 min keep the fuel intact; with the AFW never opened they do not
 * (critic MEASURED seeds 42 and 7: uncovered 1:19:30, damaged 1:34:00), so the AFW must be in the line.
 * INJECTION: "open the auxiliary feed valve at 8 min," dropped from the damaged verdict -> red. */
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
  var vD = RD.startVerdict(LT, { fuel_damaged: true, letdown_flow_actual: 1 }, {}, [19]) || '';
  ck('block valve and ECCS START at 1 h 40 min save the fuel with the AFW opened at 8 min and not without it, and the damaged verdict and the end line both name the auxiliary feed',
     withA === null && noA !== null && /open the auxiliary feed valve at 8 min, then shut the block valve and start injection by 1 h 40 min/.test(vD) && /open the auxiliary feed valve at 8 min, then shut the block valve and start injection by 1 h 40 min/.test(LT.end),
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
