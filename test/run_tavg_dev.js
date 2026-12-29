/* run_tavg_dev.js — TAVG DEV LO / TAVG DEV HI, Tavg against its programme (#754).
 *
 * The defect (#754, #752 MEASURED): trimming rods only as xenon builds, the plant settles
 * 24.1-24.9 degF (13.4-13.8 degC) below its own Tavg programme at 100 MWe, 23.6 degF above the
 * ABSOLUTE LO TAVG line (532.4 degF / 278 degC) — sixty plant-hours with the panel dark.
 *
 * The fix: two rows on `tavg_tref_dev` (indicated Tavg minus Tref), +/-20 degF (11.1 degC),
 * 1 degF reset differential, gated to Mode 1/2 with the turbine latched. The setpoint is
 * UNVERIFIED / DERIVED (no source in the corpus) — see the row's comment in pwr_control.js.
 *
 * FULL STACK (RD.SimulationService + ControlLayer + instructor), svc.tick() driven, seed 7.
 * Alarm state is read from the control layer EVERY TICK, not sampled, so a one-tick flash
 * (the trip race: Tref falls to the no-load anchor in the same cycle the turbine trips) counts.
 *
 *   TD-1  the rows: instrument, setpoints, differential, priority, gate
 *   TD-2  steady 100 MWe, 6 h, rods untouched: both dark
 *   TD-3  100 -> 70 -> 100 MWe, player trimming rods, 14 h (the #754 datum): both dark
 *   TD-4  STRANDED (+42 ppm boron, bank withdrawn): DEV LO lights, once; HI dark
 *   TD-5  HARD RULE 1: a Tavg transmitter drifting HIGH clears DEV LO while the TRUE deficit is
 *         still past 20 degF; clearing the failure re-lights it
 *   TD-6  dilute back: DEV LO clears
 *   TD-7  reactor trip from 100 MWe: neither row lit on ANY tick for 1 h
 *   TD-8  runaway (rods driven in): DEV LO before LO TAVG
 *   TD-9  hot_shutdown (Mode 4, turbine tripped, 297 degF below Tref): both dark (the gate)
 *   TD-10 100 -> 40 MWe, hands off: DEV HI lights; rods trimmed in: it clears
 *
 * Each in-memory mutation below must redden at least one check (the house injection self-test).
 * `--no-mutations` skips them.
 */
'use strict';
var R = require('path').join(__dirname, '..');
require(R + '/engines/load_mode.js');
require('./load_pwr2.js');
['layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js']
  .forEach(function (f) { require(R + '/' + f); });
var RD = globalThis.RD;
var NO_MUT = process.argv.indexOf('--no-mutations') !== -1;
/* THE SPLIT (2026-12-18): unsplit, this file was 1,862 s on CI shard 5 (run 50327372059) and timed the 1.11.2 release
 * PR's shard 5 out twice; split in two, the planner put both halves in shard 4 and the mutation half alone ran 2,376 s
 * there (run 50359965890, shard timed out). Now four parts of ~120-220 s each on the Mac (MEASURED per family / per
 * mutation 2026-12-18: swing 105, strand 80, steady 44, high 27, trip 9, runaway 3, gate 1; rows_removed 118,
 * band_10F 112, reads_truth 94, no_differential 86, no_turbine_gate 10, no_gate 1):
 *   run_tavg_dev.js    suite: swing, gate, runaway, trip
 *   run_tavg_dev_b.js  suite: steady, strand, high
 *   run_tavg_dev_c.js  mutations: band_10F, no_differential, no_gate
 *   run_tavg_dev_d.js  mutations: rows_removed, reads_truth, no_turbine_gate
 * `--all` runs the whole suite and every mutation here, for local debugging. */
var PART = globalThis.__TAVG_DEV_PART || (process.argv.indexOf('--all') !== -1 ? 'all' : 'a');
var PARTS = {
  a: { fams: ['swing', 'gate', 'runaway', 'trip'], muts: [] },
  b: { fams: ['steady', 'strand', 'high'], muts: [] },
  c: { fams: [], muts: ['band_10F', 'no_differential', 'no_gate'] },
  d: { fams: [], muts: ['rows_removed', 'reads_truth', 'no_turbine_gate'] }
};
var PSEL = PARTS[PART] || null;   // null = all
if (PSEL && !PSEL.muts.length) NO_MUT = true;
var H = 3600, F = function (c) { return c * 1.8 + 32; }, DF = function (c) { return c * 1.8; };
var IDS = ['tavg_dev_low', 'tavg_dev_high'];

function rig(ic, mut) {
  var svc = new RD.SimulationService({ seed: 7 });
  svc.selectPlant('pwr2', ic);
  svc.running = true; svc.timeAcceleration = 10;
  if (mut) mut(svc);
  var o = { svc: svc, t: 0, on: {}, trans: {}, litTicks: {}, firstOn: {} };
  IDS.concat(['low_tavg']).forEach(function (id) { o.on[id] = false; o.trans[id] = 0; o.litTicks[id] = 0; });
  o.ins = function () { return svc.layer.lastInstruments; };
  o.dev = function () { return DF(o.ins().tavg_tref_dev); };
  o.trueDev = function () { var s = svc.assembleSnapshot(); return DF(s.true_state.tavg_c - s.instruments.tref); };
  o.lit = function (id) { var st = svc.layer.alarmStates[id]; return !!st && st !== 'clear'; };
  o.cmd = function (b) { return svc.handleCommand(b); };
  /* advance `sec` plant-seconds; every tick: alarm edges; every 30 s optionally trim rods
   * (the player of #754: +/-2 steps when the ROD CONTROL card's deviation leaves +/-1.5 degF) */
  o.run = function (sec, opt) {
    opt = opt || {};
    var t0 = svc.simTime, nextTrim = t0;
    while (svc.simTime - t0 < sec) {
      svc.tick();
      var t = o.t + (svc.simTime - t0);
      Object.keys(o.on).forEach(function (id) {
        var l = o.lit(id);
        if (l) o.litTicks[id]++;
        if (l && !o.on[id]) { o.trans[id]++; if (o.firstOn[id] == null) o.firstOn[id] = t; }
        o.on[id] = l;
      });
      if (opt.trim && svc.simTime >= nextTrim) {
        nextTrim += 30;
        var d = o.dev(), ins = o.ins();
        if (!ins.turbine_tripped) {
          /* 2 steps a nudge, 4 past 5 degF (2026-12-18, #959): with the load walking at RATE (2 MW/min, 5 until 2026-12-28) no step cut arms the
           * dump any more, so the rods follow the whole 30 MWe swing; at 2 steps/30 s the trimmer peaked at +19.8 degF and lit
           * DEV HI 54 ticks -- a fixture tuned to the dump-carried plant, not a plant defect (#959 walkthrough: 3-5 taps/min). */
          var st = Math.abs(d) > 5 ? 4 : 2;
          if (d < -1.5) o.cmd({ action: 'rod_nudge', steps: st });
          else if (d > 1.5) o.cmd({ action: 'rod_nudge', steps: -st });
        }
      }
      if (opt.until && opt.until()) break;
      if (opt.each) opt.each(t);
    }
    o.t += svc.simTime - t0;
  };
  o.reset = function () { Object.keys(o.on).forEach(function (id) { o.trans[id] = 0; o.litTicks[id] = 0; delete o.firstOn[id]; }); };
  return o;
}

function suite(mut, rec, quiet) {
  function ck(name, ok, detail) {
    rec.push({ name: name, ok: !!ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (detail ? '  — ' + detail : ''));
  }

  /* TD-1 (a static config check: the unmutated suite runs it; a part runs it when it carries 'gate') */
  if (!mut || (!mut.fn && mut.only.indexOf('gate') !== -1)) {
    var rows = rowsOf(rig('hot_full_power').svc);
    var lo = rows.filter(function (a) { return a.id === 'tavg_dev_low'; })[0] || {};
    var hi = rows.filter(function (a) { return a.id === 'tavg_dev_high'; })[0] || {};
    var gateOk = function (a) { var c = JSON.stringify(a.condition || null); return /"!turbine_tripped"/.test(c) && /"plant_mode","in":\[1,2\]/.test(c); };
    ck('TD-1 two rows on tavg_tref_dev, -/+20 degF (11.11 degC), clear at -/+19 degF, caution, Mode 1/2 + turbine latched',
       rows.length === 2 && lo.instrument === 'tavg_tref_dev' && hi.instrument === 'tavg_tref_dev' &&
       lo.direction === 'low' && hi.direction === 'high' &&
       Math.abs(lo.setpoint + 20 * 5 / 9) < 1e-9 && Math.abs(hi.setpoint - 20 * 5 / 9) < 1e-9 &&
       Math.abs(lo.clears_above + 19 * 5 / 9) < 1e-9 && Math.abs(hi.clears_below - 19 * 5 / 9) < 1e-9 &&
       lo.priority === 'caution' && hi.priority === 'caution' && gateOk(lo) && gateOk(hi),
       'rows ' + rows.length + ', lo ' + DF(lo.setpoint).toFixed(2) + ' degF, hi ' + DF(hi.setpoint).toFixed(2) + ' degF');
  }

  var sel = mut ? mut.only : null;
  function want(k) { return !sel || sel.indexOf(k) !== -1; }

  /* TD-2 steady */
  if (want('steady')) {
    var a = rig('hot_full_power', mut && mut.fn), mn = 1e9, mx = -1e9;
    a.run(6 * H, { each: function () { var d = a.dev(); if (d < mn) mn = d; if (d > mx) mx = d; } });
    ck('TD-2 steady 100 MWe 6 h, rods untouched: TAVG DEV LO/HI never lit',
       a.litTicks.tavg_dev_low === 0 && a.litTicks.tavg_dev_high === 0,
       'deviation ' + mn.toFixed(2) + ' .. ' + mx.toFixed(2) + ' degF; lit ticks ' + a.litTicks.tavg_dev_low + '/' + a.litTicks.tavg_dev_high);
  }

  /* TD-3 the #754 datum */
  if (want('swing')) {
    var b = rig('hot_full_power', mut && mut.fn), bmn = 1e9, bmx = -1e9;
    var each = function () { var d = b.dev(); if (d < bmn) bmn = d; if (d > bmx) bmx = d; };
    b.run(600, { trim: true, each: each });
    b.cmd({ action: 'set_load_target', mwe: 70 }); b.run(3 * H, { trim: true, each: each });
    b.cmd({ action: 'set_load_target', mwe: 100 }); b.run(11 * H - 600, { trim: true, each: each });
    ck('TD-3 100 -> 70 -> 100 MWe, player trimming, 14 h (xenon transient): both dark',
       b.litTicks.tavg_dev_low === 0 && b.litTicks.tavg_dev_high === 0 && bmn > -20 && bmx < 20,
       'deviation ' + bmn.toFixed(2) + ' .. ' + bmx.toFixed(2) + ' degF; lit ticks ' + b.litTicks.tavg_dev_low + '/' + b.litTicks.tavg_dev_high);
  }

  /* TD-4..6 stranded, HR1, diluted */
  if (want('strand')) {
    var c = rig('hot_full_power', mut && mut.fn);
    var snap = c.svc.assembleSnapshot();
    var boron0 = snap.automation.channels.filter(function (x) { return x.id === 'boron_conc'; })[0].setpoint;
    c.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: boron0 + 42 });
    c.cmd({ action: 'rod_nudge', steps: 30 });
    c.run(6 * H);
    var dS = c.dev(), tS = c.trueDev();
    ck('TD-4 stranded (+42 ppm, bank withdrawn): TAVG DEV LO lit, ONE arrival, HI dark',
       c.on.tavg_dev_low && c.trans.tavg_dev_low === 1 && c.litTicks.tavg_dev_high === 0 && dS < -20,
       'deviation ' + dS.toFixed(2) + ' degF (true ' + tS.toFixed(2) + '); arrivals ' + c.trans.tavg_dev_low +
       (c.firstOn.tavg_dev_low != null ? ' (first at ' + (c.firstOn.tavg_dev_low / H).toFixed(2) + ' h)' : '') +
       '; LO TAVG ' + (c.on.low_tavg ? 'lit' : 'dark'));
    /* HR1 */
    c.cmd({ action: 'inject_failure', failure_id: 'tavg_sensor_failure' });
    var tAtClear = null, dAtClear = null;
    c.run(600, { until: function () { return !c.lit('tavg_dev_low'); } });
    if (!c.lit('tavg_dev_low')) { tAtClear = c.trueDev(); dAtClear = c.dev(); }
    ck('TD-5 HR1: Tavg transmitter drifting high CLEARS DEV LO while the TRUE deficit is still past 20 degF',
       tAtClear != null && tAtClear < -20 && dAtClear > -20,
       tAtClear == null ? 'never cleared in 600 s (indicated ' + c.dev().toFixed(2) + ' degF)' :
       'cleared at indicated ' + dAtClear.toFixed(2) + ' degF, true ' + tAtClear.toFixed(2) + ' degF');
    c.cmd({ action: 'clear_failure', failure_id: 'tavg_sensor_failure' });
    c.run(600);
    var relit = c.lit('tavg_dev_low');
    c.cmd({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: boron0 });
    c.run(4 * H);
    ck('TD-5b failure cleared: DEV LO back in', relit, 'indicated after 600 s ' + (relit ? 'lit' : 'dark'));
    ck('TD-6 diluted back to the start boron, 4 h: DEV LO clear', !c.on.tavg_dev_low && !c.on.tavg_dev_high,
       'deviation ' + c.dev().toFixed(2) + ' degF');
  }

  /* TD-7 the trip race */
  if (want('trip')) {
    var d7 = rig('hot_full_power', mut && mut.fn), pk = 0;
    d7.run(300);
    d7.cmd({ action: 'scram' });
    d7.run(H, { each: function () { var v = Math.abs(d7.dev()); if (v > pk) pk = v; } });
    ck('TD-7 reactor trip from 100 MWe: neither row lit on any tick for 1 h',
       d7.litTicks.tavg_dev_low === 0 && d7.litTicks.tavg_dev_high === 0,
       'peak |deviation| after the trip ' + pk.toFixed(1) + ' degF (gate shut); lit ticks ' + d7.litTicks.tavg_dev_low + '/' + d7.litTicks.tavg_dev_high);
  }

  /* TD-8 runaway */
  if (want('runaway')) {
    var e = rig('hot_full_power', mut && mut.fn);
    e.cmd({ action: 'rod_start', direction: -1, speed: 'slow' });
    var keep = function () { if (!e.on.low_tavg && e.svc.simTime % 5 < 0.2) e.cmd({ action: 'rod_start', direction: -1, speed: 'slow' }); };
    e.run(2 * H, { until: function () { return e.on.low_tavg; }, each: keep });
    var tDev = e.firstOn.tavg_dev_low, tLo = e.firstOn.low_tavg;
    ck('TD-8 runaway (rods driven in): TAVG DEV LO arrives before LO TAVG',
       tDev != null && tLo != null && tDev < tLo,
       'DEV LO ' + (tDev != null ? (tDev / 60).toFixed(1) + ' min' : 'never') + ', LO TAVG ' + (tLo != null ? (tLo / 60).toFixed(1) + ' min' : 'never'));
  }

  /* TD-9 the gate */
  if (want('gate')) {
    var g = rig('hot_shutdown', mut && mut.fn), gmin = 1e9;
    g.run(600, { each: function () { var d = g.dev(); if (d < gmin) gmin = d; } });
    ck('TD-9 hot_shutdown (Mode 4, turbine tripped): both dark while the deviation reads far past the line',
       g.litTicks.tavg_dev_low === 0 && g.litTicks.tavg_dev_high === 0 && gmin < -100,
       'deviation ' + gmin.toFixed(1) + ' degF, mode ' + g.ins().plant_mode + ', turbine tripped ' + g.ins().turbine_tripped);
  }

  /* TD-10 the high side */
  if (want('high')) {
    var h = rig('hot_full_power', mut && mut.fn);
    h.cmd({ action: 'set_load_target', mwe: 40 });
    h.run(1800);
    var hiLit = h.on.tavg_dev_high, dH = h.dev();
    h.run(3 * H, { trim: true });
    ck('TD-10 100 -> 40 MWe hands off: DEV HI lit; rods trimmed in: it clears; LO never',
       hiLit && !h.on.tavg_dev_high && h.litTicks.tavg_dev_low === 0,
       'at 30 min deviation ' + dH.toFixed(2) + ' degF (' + (hiLit ? 'lit' : 'dark') + '); after trimming ' + h.dev().toFixed(2) +
       ' degF (' + (h.on.tavg_dev_high ? 'lit' : 'clear') + ')');
  }
}

/* ---- mutations: each edits the LIVE config of one rig family and must redden a check ---- */
function rowsOf(svc) { return svc.layer.config.alarms.filter(function (a) { return IDS.indexOf(a.id) !== -1; }); }
var MUTS = [
  { id: 'no_gate', only: ['gate'], fn: function (svc) { rowsOf(svc).forEach(function (a) { delete a.condition; }); } },
  { id: 'band_10F', only: ['swing'], fn: function (svc) { rowsOf(svc).forEach(function (a) { a.setpoint = (a.setpoint < 0 ? -1 : 1) * 10 * 5 / 9; a.clears_above = a.setpoint < 0 ? -9 * 5 / 9 : undefined; a.clears_below = a.setpoint > 0 ? 9 * 5 / 9 : undefined; }); } },
  { id: 'no_differential', only: ['strand'], fn: function (svc) { rowsOf(svc).forEach(function (a) { delete a.clears_above; delete a.clears_below; }); } },
  { id: 'rows_removed', only: ['strand', 'runaway', 'high'], fn: function (svc) { var c = svc.layer.config; c.alarms = c.alarms.filter(function (a) { return IDS.indexOf(a.id) === -1; }); } },
  { id: 'reads_truth', only: ['strand'], fn: function (svc) {
      /* the HR1 violation: the alarm compares TRUE Tavg with Tref instead of the indicated reading */
      var L = svc.layer, orig = L._evalAlarms;
      L._evalAlarms = function (ins, dt) {
        var s = svc.engine && svc.engine.getTrueState ? svc.engine.getTrueState() : null;
        var tc = s && s.tavg_c, tr = ins && ins.tref;
        var o = ins;
        if (typeof tc === 'number' && typeof tr === 'number') { o = Object.assign({}, ins); o.tavg_tref_dev = tc - tr; }
        return orig.call(this, o, dt);
      };
    } },
  { id: 'no_turbine_gate', only: ['trip'], fn: function (svc) { rowsOf(svc).forEach(function (a) { a.condition = [{ instrument: 'plant_mode', in: [1, 2, 3] }]; }); } },
];

var rec = [];
console.log('\nrun_tavg_dev — TAVG DEV LO / HI (#754), full stack, seed 7\n');
var FSEL = process.env.RD_TAVG_FAMS ? process.env.RD_TAVG_FAMS.split(',') : (PSEL ? PSEL.fams : null);
if (!FSEL || FSEL.length) suite(FSEL ? { only: FSEL, fn: null } : null, rec, false);
var mutRed = 0, mutN = 0;
if (!NO_MUT) {
  console.log('\nmutations (each must redden at least one check):');
  var MSEL = process.env.RD_TAVG_MUTS ? process.env.RD_TAVG_MUTS.split(',') : (PSEL ? PSEL.muts : null);
  MUTS.filter(function (m) { return !MSEL || MSEL.indexOf(m.id) !== -1; }).forEach(function (m) {
    var r = [];
    suite(m, r, true);
    var red = r.filter(function (x) { return !x.ok; }).map(function (x) { return x.name.split(' ')[0]; });
    mutN++;
    var ok = red.length > 0;
    if (ok) mutRed++;
    rec.push({ name: 'MUT ' + m.id, ok: ok });
    console.log((ok ? '  PASS  ' : '  FAIL  ') + 'MUT ' + m.id + ' reddens ' + (red.join(',') || 'NOTHING'));
  });
}
var fails = rec.filter(function (x) { return !x.ok; }).length;
console.log('\n  run_tavg_dev' + (PSEL && PART !== 'a' ? '_' + PART : '') + ': ' + (rec.length - fails) + ' passed, ' + fails + ' failed  (' + rec.length + ' checks)');
process.exit(fails ? 1 : 0);
