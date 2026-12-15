/*
 * run_pwr2_hfas.js — HIGH FLUX AT SHUTDOWN, the source-range alarm a boron dilution trips (#904).
 *
 * *(OWNER RULING, 2026-12-13: "Add an alarm in the alarm panel")*. Ginna UFSAR ch15
 * (ML20339A101) §15.4.4.3.1.2 lists "High flux at shutdown alarm" as the source-range warning
 * of a dilution in Modes 3-6, with no trip; WTSM 9.1 (ML11223A263) sets it "approximately one
 * decade above the steady-state shutdown flux level". The row is `hi_flux_shutdown` in
 * pwr_control.js; the baseline machinery is control_kernel `_trackBaseline`; the arming
 * indication is pwr2_shell `control_bank_in`.
 *
 * WHAT THE AUDIT FOUND, AND WHAT THIS PINS. Before #904 the only source-range annunciator was
 * the absolute 5e4 cps caution `sr_high_flux`, and on a dilution from hot zero power it arrives
 * AFTER criticality. The bands, all full stack (M4+M5+M6 through SimulationService, the free-play
 * lineup) on PWR2:
 *
 *   A. THE KERNEL RULE, on a bare layer with synthetic readings: arms only under its condition,
 *      captures after `arm_delay_s`, follows the count rate DOWN and never up, fires at the
 *      factor, and the baseline survives a save/load.
 *   B. THE DILUTION. hot_zero_power, boron target 0 ppm: the alarm is in BEFORE the core goes
 *      critical (true reactivity > 0 — the truth is the referee here, never an input to the
 *      plant), and `sr_high_flux` is not (so the new row is the one doing the work).
 *   C. NO NUISANCE: an hour at steady cold shutdown with the instrument noise running; an hour
 *      after a trip from full power (the detector's re-energization once captured its range
 *      floor as the baseline and lit the alarm 18 min after every trip — measured, 2.3 cps); ten
 *      minutes at power.
 *
 * Injection self-test: each mutation re-executes a module from mutated source and re-runs the
 * checks; a mutation nothing notices fails the gate.
 *
 *   node test/run_pwr2_hfas.js
 */
'use strict';
var fs = require('fs');
var path = require('path');
var MUT = require('./mut_flags.js');
var ROOT = path.join(__dirname, '..');
require('./load_pwr2.js');
require(path.join(ROOT, 'layers', 'instructor_layer.js'));
require(path.join(ROOT, 'layers', 'simulation_service.js'));
var RD = globalThis.RD;

var GREEN = '\x1b[32m', RED = '\x1b[31m', RST = '\x1b[0m', BOLD = '\x1b[1m';
var ID = 'hi_flux_shutdown';

function row() {
  var a = RD.PWR_CONFIG.protection.alarms.filter(function (x) { return x.id === ID; })[0];
  return a ? JSON.parse(JSON.stringify(a)) : null;
}
function mk(ic) {
  var svc = new RD.SimulationService({ seed: 1 });
  svc.selectPlant('pwr2', ic, null, undefined);
  svc.running = true; svc.timeAcceleration = 1; svc.attentionStops = false;
  return svc;
}
function lit(snap, id) {
  var a = (snap.alarms || []).filter(function (x) { return x.id === id; })[0];
  return !!(a && a.state !== 'clear');
}
/* ride for `secs` of plant time; returns the first time (relative) each watched alarm lit */
function ride(svc, secs, onSnap) {
  var t0 = svc.simTime, snap = null;
  while (svc.simTime - t0 < secs) {
    snap = svc.tick();
    if (onSnap && onSnap(snap, svc.simTime - t0) === false) break;
  }
  return snap;
}

function runSuite(rec, quiet, only) {
  function ck(grp, name, cond, note) {
    if (only && grp !== only) return;
    rec.push({ ok: !!cond, name: name });
    if (!quiet) console.log((cond ? '  ' + GREEN + 'PASS' + RST : '  ' + RED + 'FAIL' + RST) + '  ' + name + (note ? '  -- ' + note : ''));
  }
  function want(grp) { return !only || only === grp; }

  /* ---- A. the kernel rule ------------------------------------------------------------------ */
  if (want('A')) {
    if (!quiet) console.log('\n' + BOLD + 'A. THE KERNEL RULE  [synthetic readings on a bare layer]' + RST);
    var r = row();
    ck('A', 'the row ships: source range, rise x10 (WTSM 9.1 "one decade"), armed on SR energized + control bank in',
       r && r.instrument === 'source_range' && r.direction === 'rise' && r.factor === 10 && r.arm_delay_s === 10 &&
       JSON.stringify(r.condition) === JSON.stringify(['sr_energized', 'control_bank_in']), r && JSON.stringify(r));
    var L = new RD.ControlLayer({ getInstruments: function () { return {}; } }, { alarms: [r], alarm_min_on_s: 0 });
    L._dtSeen = true;
    var ins = function (cps, arm) { return { source_range: cps, sr_energized: arm !== false, control_bank_in: true }; };
    var step = function (cps, arm) { L._evalAlarms(ins(cps, arm), 1.0); return L.alarmStates[ID] !== 'clear'; };
    /* the first 9 s after arming capture nothing: a detector climbing off its floor */
    step(3, true); for (var k = 0; k < 8; k++) step(3 + k * 100, true);
    var noBaseEarly = L.alarmBaseline[ID] === undefined;
    step(1000); var baseAt = L.alarmBaseline[ID];
    ck('A', 'the arming delay: no baseline for 9 s, then the current reading', noBaseEarly && baseAt === 1000,
       'baseline ' + baseAt);
    step(500); var down = L.alarmBaseline[ID]; step(800); var notUp = L.alarmBaseline[ID];
    ck('A', 'the baseline follows the count rate down and never up', down === 500 && notUp === 500, down + ' then ' + notUp);
    var at49 = step(4990), at51 = step(5010);
    ck('A', 'fires above 10x the baseline, not below', !at49 && at51, '4990 cps ' + at49 + ', 5010 cps ' + at51);
    var sv = JSON.parse(JSON.stringify(L.saveState()));
    var L2 = new RD.ControlLayer({ getInstruments: function () { return {}; } }, { alarms: [r], alarm_min_on_s: 0 });
    L2.loadState(sv);
    ck('A', 'the baseline and arming clock survive a save/load (a re-capture mid-dilution would move the setpoint up)',
       L2.alarmBaseline[ID] === 500 && L2.alarmArmFor[ID] === L.alarmArmFor[ID], JSON.stringify(sv.alarmBaseline));
    var old = JSON.parse(JSON.stringify(sv)); delete old.alarmBaseline; delete old.alarmArmFor;
    var L3 = new RD.ControlLayer({ getInstruments: function () { return {}; } }, { alarms: [r], alarm_min_on_s: 0 });
    L3.loadState(old);
    ck('A', 'a pre-#904 save loads with no baseline (re-captures on the next armed sample)',
       L3.alarmBaseline && Object.keys(L3.alarmBaseline).length === 0);
    var off = step(5010, false);
    ck('A', 'disarmed (source range de-energized) drops the baseline and the alarm', !off && L.alarmBaseline[ID] === undefined);
  }

  /* ---- B. the dilution ---------------------------------------------------------------------- */
  if (want('B')) {
    if (!quiet) console.log('\n' + BOLD + 'B. THE DILUTION  [hot_zero_power, boron target 0 ppm, full stack]' + RST);
    var svc = mk('hot_zero_power');
    ride(svc, 600);
    svc.handleCommand({ action: 'set_auto_channel', channel_id: 'boron_conc', engaged: true });
    svc.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 0 });
    var tAl = null, tSr = null, tCrit = null, armedAtStart = null;
    ride(svc, 3 * 3600, function (s, t) {
      if (armedAtStart === null && t > 30) armedAtStart = s.instruments.control_bank_in === true && s.instruments.sr_energized === true;
      if (tAl === null && lit(s, ID)) tAl = t;
      if (tSr === null && lit(s, 'sr_high_flux')) tSr = t;
      if (tCrit === null && s.true_state.reactivity_pcm > 0) tCrit = t;
      return tCrit === null;
    });
    ck('B', 'hot_zero_power is ARMED: control bank on the bottom, source range live (shutdown bank parked out)', armedAtStart === true);
    ck('B', 'the alarm comes in BEFORE criticality, with minutes to spare',
       tAl !== null && tCrit !== null && tCrit - tAl > 180,
       'alarm ' + (tAl === null ? 'never' : (tAl / 60).toFixed(1) + ' min') + ', critical ' +
       (tCrit === null ? 'never' : (tCrit / 60).toFixed(1) + ' min') + ' after the dose starts');
    ck('B', '...and the absolute 5e4 cps caution does not: the new row is the warning',
       tSr === null || (tCrit !== null && tSr >= tCrit), 'sr_high_flux ' + (tSr === null ? 'not by criticality' : (tSr / 60).toFixed(1) + ' min'));
  }

  /* ---- C. no nuisance ----------------------------------------------------------------------- */
  if (want('C')) {
    if (!quiet) console.log('\n' + BOLD + 'C. NO NUISANCE  [steady shutdown, after a trip, at power]' + RST);
    var cs = mk('cold_shutdown'), litC = false, armedC = false, lo = Infinity, hi = 0;
    ride(cs, 3600, function (s, t) {
      if (lit(s, ID)) litC = true;
      if (s.instruments.control_bank_in && s.instruments.sr_energized) armedC = true;
      if (t > 60) { lo = Math.min(lo, s.instruments.source_range); hi = Math.max(hi, s.instruments.source_range); }
    });
    ck('C', 'an hour at steady cold shutdown, armed, noise running: never in', armedC && !litC,
       'source range ' + lo.toFixed(0) + '-' + hi.toFixed(0) + ' cps (' + (hi / lo).toFixed(2) + 'x)');
    var tr = mk('hot_full_power'); ride(tr, 60);
    tr.handleCommand({ action: 'scram' });
    var litT = false, armedT = false;
    ride(tr, 3600, function (s) {
      if (lit(s, ID)) litT = true;
      if (s.instruments.control_bank_in && s.instruments.sr_energized) armedT = true;
    });
    ck('C', 'an hour after a trip from full power — the source range re-energizes and arms — never in',
       armedT && !litT, 'armed ' + armedT + ', lit ' + litT);
    var hp = mk('hot_full_power'), litP = false;
    ride(hp, 600, function (s) { if (lit(s, ID)) litP = true; });
    ck('C', 'ten minutes at power: never in (control bank out, source range secured)', !litP);
  }
}

var rec = [];
runSuite(rec, false);
var nFail = rec.filter(function (r) { return !r.ok; }).length;
MUT.requireCleanRun(rec, '  run_pwr2_hfas: ' + (rec.length - nFail) + ' passed, ' + nFail + ' failed');

var SRCS = {
  K:  { file: path.join(ROOT, 'layers', 'control', 'control_kernel.js') },
  SH: { file: path.join(ROOT, 'engines', 'pwr2', 'pwr2_shell.js') }
};
Object.keys(SRCS).forEach(function (k) { SRCS[k].text = fs.readFileSync(SRCS[k].file, 'utf8').replace(/\r\n/g, '\n'); });
var MUTS = [
  ['the baseline follows the count rate UP too (the alarm chases its own rise)', 'K',
   "if (typeof b !== 'number' || v < b) this.alarmBaseline[alarm.id] = v;", "this.alarmBaseline[alarm.id] = v;", 'A'],
  ['the baseline follows the count rate up — seen on the plant', 'K',
   "if (typeof b !== 'number' || v < b) this.alarmBaseline[alarm.id] = v;", "this.alarmBaseline[alarm.id] = v;", 'B'],
  ['no arming delay (captures the detector\'s range floor after a trip)', 'K',
   "if (this._dtSeen && alarm.arm_delay_s && held < alarm.arm_delay_s) return;", "", 'C'],
  ['the rise comparison never fires', 'K',
   "return typeof b === 'number' && typeof v === 'number' && v > b * alarm.factor;", "return false;", 'B'],
  ['the arming condition is ignored', 'K',
   "(!alarm.condition || this._evaluateCondition(alarm.condition, ins));", "true;", 'A'],
  ['the baseline is not saved', 'K',
   "      alarmBaseline: Object.assign({}, this.alarmBaseline || {}),", "", 'A'],
  ['control_bank_in demands BOTH banks (hot_zero_power never arms)', 'SH',
   "    ex.control_bank_in = e.rodSteps <= 0.5;", "    ex.control_bank_in = e.rodSteps <= 0.5 && e.sdSteps <= 0.5;", 'B']
];
console.log('\ninjection self-test (' + MUTS.length + ' mutations):');
var blind = 0;
MUTS.forEach(function (m) {
  var S = SRCS[m[1]], mutated = S.text.replace(m[2], m[3]);
  if (mutated === S.text) { console.log('  ANCHOR MISS ' + m[0]); blind++; return; }
  var r2 = [], crashed = false;
  try { (0, eval)(mutated); runSuite(r2, true, m[4]); } catch (e) { crashed = true; }
  (0, eval)(S.text);
  var reds = r2.filter(function (r) { return !r.ok; }).length;
  if (!reds && !crashed) { blind++; console.log('  BLIND TO  ' + m[0]); }
  else console.log('  caught    ' + m[0].slice(0, 70).padEnd(72) + (reds ? reds + ' red' : 'threw ONLY'));
});
console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUTS.length - blind) + '/' + MUTS.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_hfas: ' + (rec.length - nFail) + ' passed, ' + nFail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(nFail > 0 || blind > 0 ? 1 : 0);
