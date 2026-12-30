/* run_start_sbloca.js — the "Small-break LOCA" free-play start, FULL STACK (service + control layer + instructor +
 * the shipped engine). What it gates: the lineup and a plant that holds still until the press; the list's rows
 * checking off at the times they print on the route they describe (seeds 42, 7 and 123); the claims the rows and the end
 * line make; and the mistake routes the design note quotes (hands off, RCPs left on, no cooldown, a
 * cooldown far past the limit, injection stopped at 10 min and at the cue, the setpoint typed without AUTO). The press/countdown/Rewind/save machinery is shared with Three Mile Island and
 * gated by run_start_tmi2.js; the list in the page is verify_start_sbloca.js's.
 *
 * INJECTIONS: every check below names the INJECT=<name> that turns it red (`INJECT=no_and node test/run_start_sbloca.js`).
 * Rebuilt at 20 % and every injection re-run and seen red on 2026-12-23 (#946).
 * Run: node test/run_start_sbloca.js; SEC=2,4 rides only those sections and SEEDS=42 only those seeds (an injection's quick proof: FILTERED, exits 1). */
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
require(path.join(ROOT, 'scenarios', 'start_sbloca.js'));
/* THE CARD'S OWN WORD (critic round 1, 2026-12-16): the dump status is graded through the board driver, as run_pwr2_board
 * does, not off control_state.steam_dump_ramping, which is only the setpoint walk. A DOM stub just enough for load. */
global.window = global;
(function () { function el() { return { style: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
  setAttribute: function () {}, removeAttribute: function () {}, appendChild: function () {}, removeChild: function () {},
  addEventListener: function () {}, remove: function () {} }; }
  if (!global.document) global.document = { createElement: el, createElementNS: el, getElementById: function () { return null; },
    querySelector: function () { return null; }, querySelectorAll: function () { return []; },
    addEventListener: function () {}, removeEventListener: function () {}, body: el(), head: el() }; })();
require(path.join(ROOT, 'ui', 'diagram', 'board', 'pwr_board_data.js'));
require(path.join(ROOT, 'ui', 'diagram', 'board', 'pwr_board_wiring.js'));
function dumpWord(z) { var r = globalThis.RD.PwrBoardDriver.valueFor({ id: 'imrppq5r7kw' }, z); return r && r.text !== undefined ? String(r.text) : String(r); }
var RD = globalThis.RD, INJ = process.env.INJECT || '';
var IC = 'small_break_loca', DEF = RD.FREE_PLAY_STARTS[IC], pass = 0, fail = 0;
var ROWS = []; DEF.list.parts.forEach(function (p) { p.rows.forEach(function (r) { ROWS.push(r); }); });
function rowIx(id) { for (var i = 0; i < ROWS.length; i++) if (ROWS[i][3].done.id === id) return i; return -1; }
var R_OFF = rowIx('off'), R_CD = rowIx('cd'), R_FOLLOW = rowIx('follow'), R_ACC = rowIx('acc'), R_HOLD = rowIx('hold'), R_BACK = rowIx('back'), R_BOIL = rowIx('boil');
/* the injections that edit the list (the rest edit the route or the plant) */
if (INJ === 'setup_fail') DEF.setup = [{ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }];
if (INJ === 'no_and') delete ROWS[R_CD][3].done.and;
if (INJ === 'no_valve') ROWS[R_CD][3].done.and.splice(0, 1);   // critic 2026-12-18 M1: the row's 'dump at least 2 %' clause dropped
if (INJ === 'follow_cd') ROWS[R_FOLLOW][3].done.after = 'cd';
if (INJ === 'no_after_boil') delete ROWS[R_CD][3].done.after;
if (INJ === 'sev2') DEF.events[0].commands[0].severity = 0.02;
if (INJ === 'sev40') DEF.events[0].commands[0].severity = 0.40;
if (INJ === 'sev5') DEF.events[0].commands[0].severity = 0.05;   // the size the list had to 2026-12-23
if (INJ === 'no_otdt') RD.pwr2.protection.OTDT.k1 = 9;   // overtemperature delta-T out of reach: another function trips the reactor
if (INJ === 'fast_walk') RD.pwr2.dumpctl.RAMP.cooldown_f_per_hr = 240;   // lane/sbfix: the pressure-mode walk at 4x its 60 degF/h, so the dumps do cool 13-25 min

function ck(name, ok, note, inj) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '') + (inj ? '   [red: INJECT=' + inj + ']' : '')); }
function boot(seed, ic) { var s = new RD.SimulationService({ seed: seed || 42 }); s.selectPlant('pwr2', ic || IC, null); s.attentionStops = false; return s; }
function to(s, t) { var sn = null; while (s.simTime < t - 1e-6) sn = s.advanceCycles(1); return sn || s.assembleSnapshot(); }
function ids(s) { return s.layer.getActiveFailures().map(function (f) { return f.id; }).sort().join(); }
function psig(mpa) { return mpa * 145.038 - 14.7; }
function F(c) { return c * 1.8 + 32; }
function mmss(t) { return t == null ? 'never' : Math.floor(t / 60) + ':' + ('0' + Math.round(t % 60)).slice(-2); }
function printed(r) { var w = RD.startRowTime(r[0]); if (w && (w.kind === 'range' || / min \d+ s$/.test(r[0]))) return w.t; var m = /^(?:(\d+) h)?\s*(?:(\d+)\s*(min|s))?$/.exec(r[0]); if (!m || !(m[1] || m[2])) return null;
  return (m[1] ? +m[1] * 3600 : 0) + (m[2] ? (m[3] === 'min' ? 60 : 1) * +m[2] : 0); }

var SEC = process.env.SEC, SEEDS = process.env.SEEDS ? process.env.SEEDS.split(',').map(Number) : [42, 7, 123];
function sec(n) { return !SEC || SEC.split(',').indexOf(n) >= 0; }

/* 1. THE LINEUP, AND A PLANT THAT WAITS. MEASURED seed 42, 0-10 min: 99.6 % power, no alarm, nothing fired. */
if (sec('1')) {
var s = boot(), sn = to(s, 0.1);
ck('boots with no failure active, at full power, the script armed but not pressed', ids(s) === '' && Math.abs(sn.true_state.power_pct - 99.6) < 0.6 && sn.metadata.start_script && sn.metadata.start_script.armed_at == null,
   ids(s) + ' ' + sn.true_state.power_pct.toFixed(2) + ' %', 'setup_fail');
s.timeAcceleration = 60;
if (INJ === 'press') s.handleCommand({ action: 'begin_start_script' });
var lo = 1e9, hi = 0, plo = 1e9, phi = 0, al = {};
while (s.simTime < 600) { sn = s.advanceCycles(1); var w = sn.true_state;
  sn.alarms.forEach(function (a) { if (a.state !== 'clear') al[a.id] = 1; });
  lo = Math.min(lo, w.power_pct); hi = Math.max(hi, w.power_pct); plo = Math.min(plo, psig(w.pressure_mpa)); phi = Math.max(phi, psig(w.pressure_mpa)); }
ck('for 10 min before the press the plant holds: power 99-100.5 %, pressure within 20 psi, no alarm, no break',
   lo > 99 && hi < 100.5 && phi - plo < 20 && !Object.keys(al).length && sn.metadata.start_script.fired === 0 && sn.true_state.leak_flow === 0,
   lo.toFixed(2) + '-' + hi.toFixed(2) + ' %, ' + plo.toFixed(0) + '-' + phi.toFixed(0) + ' psig, ' + Object.keys(al), 'press');
/* The preset is hot_full_power under another name (Manuals/09 section 11.0 says so): same readings 70 s at 10x. */
(function () {
  var other = INJ === 'ic_diff' ? '50_percent' : 'hot_full_power';
  var a = boot(42, IC), b = boot(42, other); a.timeAcceleration = b.timeAcceleration = 10;
  var x = to(a, 70).true_state, y = to(b, 70).true_state, keys = ['power_pct', 'tavg_c', 'pressure_mpa', 'pzr_level_pct', 'boron_ppm', 'steam_pressure_mpa'];
  var diff = keys.filter(function (k) { return Math.abs(x[k] - y[k]) > 1e-9; });
  ck('the preset reads exactly as hot_full_power 70 s after boot at 10x', !diff.length, diff.join() || 'identical on ' + keys.length + ' fields', 'ic_diff');
})();
}

/* 2. THE ROUTE THE LIST DESCRIBES: RCP OFF 30 s after the rule is met; steam dump AUTO and 135 psia typed at 5 min.
 * `o.rcp` false leaves the pumps on; `o.cd` 'ramp' | 'man100' | 'type_only' | 'auto_only' | null; `o.stop` presses ECCS STOP
 * on the first plant-second the cut-back row is checked. TWO high-head SI pumps run (#140). */
function ride(seed, o) {
  var q = boot(seed); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {};
  var r = { crit: null, off: null, eccs: null, unc: 0, uncAt: null, dwell: 0, L10: null, invMin: 999, dmg: false, clad: 0, inv7200: null, end: null, ramping: null, rate: 0, sub30: null,
            gapEarly: 0, rateEarly: 0, rateCet: 0, cold4055: null, cet4055: null, c40: null, flow: 0, gapEnd: null, holdP: [1e9, 0], holdSub: 0, holdPs: 1e9, cue: null, cueLost: null, sgMax: 0, sgHi: null, afwMax: 0, stopped: null, inv: [] };
  if (INJ === 'no_band') q.layer.config.alarms.forEach(function (a) { if (a.id === 'pzr_level_low' || a.id === 'subcooling_low') delete a.clears_above; });
  r.ins = {}; var L_ = q.layer, E_ = L_._evalAlarms, on_ = {}; L_._evalAlarms = function () { E_.apply(this, arguments); ['pzr_level_low', 'subcooling_low'].forEach(function (id) { var on = (L_.alarmStates[id] || 'clear') !== 'clear'; if (on && !on_[id]) r.ins[id] = (r.ins[id] || 0) + 1; on_[id] = on; }); };   // how often each comes in
  q.timeAcceleration = 60;
  var win = [], cw = [], cdDone = false;
  function find(o, k, d) { if (!o || d > 3) return undefined; if (o[k] !== undefined) return o; for (var j in o) if (o[j] && typeof o[j] === 'object' && j !== 'parent') { var c = find(o[j], k, d + 1); if (c) return c; } return undefined; }
  var ec = find(q.engine, 'hhsiAvail', 0); if (INJ === 'one_pump') ec.hhsiAvail = 0.5;
  if (INJ === 'no_lhsi') ec.lhsiAvail = 0;   // the low-pressure pumps deliver nothing
  function siCause(o, d) { if (!o || d > 3) return undefined; if (o.si_cause) return o.si_cause; for (var k in o) if (o[k] && typeof o[k] === 'object' && k !== 'parent') { var c = siCause(o[k], d + 1); if (c) return c; } return undefined; }
  for (var t = 0; t <= o.end; t++) {
    var z = to(q, t0 + t), ts = z.true_state, P = psig(ts.pressure_mpa), Ps = psig(ts.steam_pressure_mpa), sub = ts.subcooling_c * 1.8;
    if (r.crit === null && ts.eccs_pumps_running && ts.pump_running && P - Ps < 210) { r.crit = t; var E = RD.pwr2.eccs, one = E.hhsiFlow(ts.pressure_mpa) / E.ECCS.hhsi_pumps;   // one pump's delivery at this pressure
      r.pumps = (ts.hpi_flow_normalized || 0) * (E.hhsiFlow(0) + E.lhsiFlow(0)) / one; }
    if (r.accP == null && ts.accumulators_discharging) r.accP = P;
    if ((o.onePumpAt != null && t === o.onePumpAt) || (INJ === 'one_pump_late' && t === 2700)) ec.hhsiAvail = 0.5;   // one of the two pumps lost
    if (o.rcp && r.crit !== null && r.off === null && t >= r.crit + 30) { q.handleCommand({ action: 'set_rcp', running: false }); r.off = t; }
    var cdAt = o.cdAt || 300;
    if (o.cd && !cdDone && t >= cdAt) { cdDone = true;
      if (o.cd === 'man100') q.handleCommand({ action: 'set_steam_dump', mode: 'manual', pct: 100 });
      else {
        if (o.cd !== 'type_only' || INJ === 'with_auto') q.handleCommand({ action: 'set_steam_dump', mode: 'auto' });
        if (o.cd !== 'auto_only' && !o.typeLag) q.handleCommand({ action: 'set_steam_dump_setpoint', mpa: 135 / 145.038 });
      } }
    if (o.typeLag && t === cdAt + o.typeLag) q.handleCommand({ action: 'set_steam_dump_setpoint', mpa: 135 / 145.038 });
    if (o.cdAt && t >= cdAt && t <= cdAt + 900) { r.lateDump = Math.max(r.lateDump || 0, ts.steam_dump_valve_pct || 0);
      if (t === cdAt + 60) { r.lateRamp = z.control_state.steam_dump_ramping === true; r.lateWord = dumpWord(z); } }
    if (r.eccs === null && ts.eccs_pumps_running) { r.eccs = t; r.siCause = siCause(q.engine, 0); }
    if (r.trip == null && ts.scrammed) { r.trip = t; r.tripP = P; var pto = find(q.engine, 'trip_cause', 0); r.tripCause = pto ? pto.trip_cause : undefined; }
    (z.metadata.start_script.done || []).forEach(function (i) { if (chk[i] == null) chk[i] = t; });
    if (o.stop && r.stopped === null && (o.stopAt ? t >= o.stopAt : chk[R_BACK] != null)) { q.handleCommand({ action: 'set_hpi', active: false }); r.stopped = t; }
    if (r.uncAt === null && ts.core_uncovered_frac > 0) r.uncAt = t;
    r.invMin = Math.min(r.invMin, ts.core_inventory_pct);
    if (r.L10 === null && chk[R_ACC] != null && ts.pzr_level_pct > 10) r.L10 = t;
    /* what the tiles draw, for the sentences of the pump row and the 1 h 8 min row */
    var pt = z.instruments.primary_pressure * 145.038, lt = z.instruments.pzr_level;
    if (t >= 90 && t <= 5280) r.lvlEarly = Math.max(r.lvlEarly || 0, lt); if (t > 5280) r.lvlLate = Math.max(r.lvlLate || 0, lt);
    if (r.pAtHold == null && chk[R_HOLD] != null) r.pAtHold = pt;
    if (t >= 5700 && t <= 9000) { r.pLate = [Math.min(r.pLate ? r.pLate[0] : 1e9, pt), Math.max(r.pLate ? r.pLate[1] : 0, pt)]; r.pSum = (r.pSum || 0) + pt; r.pN = (r.pN || 0) + 1; (r.pAll = r.pAll || []).push(pt); }
    r.unc = Math.max(r.unc, ts.core_uncovered_frac); r.dmg = r.dmg || ts.fuel_damaged; r.clad = Math.max(r.clad, F(ts.clad_temp_c));
    if (t >= 15 && t <= 180) r.sgMin = Math.min(r.sgMin == null ? 1e9 : r.sgMin, z.instruments.sg_level);
    if (r.afwRowL == null && chk[3] != null) r.afwRowL = z.instruments.sg_level;
    if (t <= 300) { r.sgMax = Math.max(r.sgMax, z.instruments.sg_level); if (r.sgHi === null && z.alarms.some(function (a) { return a.id === 'sg_level_high' && a.state !== 'clear'; })) r.sgHi = t; }
    r.afwMax = Math.max(r.afwMax, ts.afw_flow_normalized || 0);
    /* the boiling loop's pressure is its steam's, from the boil to the accumulators */
    if (chk[R_BOIL] != null && chk[R_ACC] == null) r.gapEarly = Math.max(r.gapEarly, Math.abs(P - Ps));
    /* the hold, 1 h 15 min to 2 h 45 min: primary pressure, and how low steam goes */
    if (t >= 4500 && t <= 9900) { r.flowSum = (r.flowSum || 0) + ts.pump_flow_pct; r.flowN = (r.flowN || 0) + 1; r.flow = r.flowSum / r.flowN; r.holdP = [Math.min(r.holdP[0], P), Math.max(r.holdP[1], P)]; r.holdSub = Math.max(r.holdSub, sub); r.holdPs = Math.min(r.holdPs, Ps); }
    /* the cut-back cue (subcooling above 20 degF, after the accumulators) and its loss */
    if (r.cue === null && chk[R_ACC] != null && sub > 20) r.cue = t;
    if (r.cue !== null && sub > 20) { r.dwell++; r.cueLost = t; }
    if (t >= 1080 && t <= 1800) { r.dumpMax = Math.max(r.dumpMax || 0, ts.steam_dump_valve_pct || 0); (r.dumpTr = r.dumpTr || []).push(ts.steam_dump_valve_pct || 0); }   // 18-30 min, every second
    if (t === 900) { r.ramping = z.control_state.steam_dump_ramping === true; r.word900 = dumpWord(z); r.dump900 = z.instruments.steam_dump_valve; }
    if (t === 7200) r.inv7200 = ts.core_inventory_pct;
    if (t === 1800) r.sub30 = sub;
    if (t % 1800 === 0) r.inv.push(ts.core_inventory_pct);
    win.push(F(ts.tavg_c)); if (win.length > 601) win.shift();
    cw.push(F(ts.t_core_exit_c)); if (cw.length > 601) cw.shift();
    if (t >= 2400 && t <= 2700 && cw.length === 601) r.rateCet = Math.max(r.rateCet, (cw[0] - cw[600]) * 6);   // core exit, 10-min windows inside 30-45 min
    if (t >= 660 && win.length === 601) { var rt = (win[0] - win[600]) * 6; r.rate = Math.max(r.rate, rt);   // degF/h over 10 min, from 5 min after the press
      if (t <= 900) r.rateEarly = Math.max(r.rateEarly, rt); }
    if (t === o.end) r.gapEnd = P - Ps;
    if (t === o.end) r.end = { sub: sub, L: ts.pzr_level_pct, cet: F(ts.t_core_exit_c), P: P, inv: ts.core_inventory_pct };
  }
  if (r.dumpTr) r.dumpMean = r.dumpTr.reduce(function (x, y) { return x + y; }, 0) / r.dumpTr.length;   // 13-25 min, one sample per plant-second
  r.chk = chk; r.q = q;
  return r;
}
var TYP = { rcp: INJ !== 'rcp_stay', cd: INJ === 'no_cd' ? null : INJ === 'man100' ? 'man100' : INJ === 'auto_only' ? 'auto_only' : 'ramp',
            cdAt: INJ === 'cd_late' ? 390 : undefined };   // cd_late: the dump row pressed 90 s late checks past its 7:00 amber line
var typ = {};
if (sec('2')) {
SEEDS.forEach(function (seed) {
  var r = typ[seed] = ride(seed, { end: 10800, rcp: TYP.rcp, cd: TYP.cd, cdAt: TYP.cdAt });
  /* THE LATE SIDE IS THE BOARD'S OWN AMBER LINE (lane/sbfix, 2026-12-21): RD.startRowDue where the row has one, else the 45 s (or 5 %)
   * the early side has. The dump row checks at 5:52-5:58 for a press at 5:00 (the valve has to pass 2 %), and falls due at 7:00. */
  /* A LINE THAT TELLS WHAT THE PLANT DOES has 10 s and not 45 (2026-12-29): with 45, "45 s, The water boils" passed while it boiled at 1:21, after #976. INJECT=boil_45 */
  if (INJ === 'boil_45') ROWS[R_BOIL][0] = '45 s';
  var off = ROWS.map(function (row, i) { var p = printed(row), rg = RD.startRowTime(row[0]), c = r.chk[i], tol = Math.max(row[3].act ? 45 : 10, 0.05 * p), due = RD.startRowDue(row);
    return c == null ? 'row ' + i + ' never' : ((rg.kind === 'range' ? rg.lo : p) - c > tol || c > (due != null ? due : p + tol)) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] + (due != null ? ', amber at ' + mmss(due) : '') : null; }).filter(Boolean);
  ck('seed ' + seed + ': every line of the plant checks off within 10 s (or 5 %) of its time, a step no more than 45 s early and before the board marks it late (RD.startRowDue)', !off.length, off.join('; ') || ROWS.map(function (x, i) { return mmss(r.chk[i]); }).join(' '), 'cd_late; boil_45');
  ck('seed ' + seed + ': the reactor trips and SI starts by itself inside the first 45 s (any cause)', r.eccs !== null && r.eccs < 45 && r.trip !== null && r.trip < 45,
     'trip ' + mmss(r.trip) + ', ECCS ' + mmss(r.eccs), 'sev5');
  /* The row names both causes, so a change in either reddens it (HR9). Ginna UFSAR ch15 §15.6.4.1.3.4 trips on low pressurizer
   * pressure; the overtemperature delta-T lead is a declared departure (DESIGN_COMPANION 8.55). */
  ck('seed ' + seed + ': as the row says, the trip is OVERTEMPERATURE DELTA-T and SI comes on LOW PRESSURIZER PRESSURE', r.siCause === 'si_lo_pzr_press' && r.tripCause === 'ot_delta_t',
     'trip ' + r.tripCause + ' at ' + (r.tripP || 0).toFixed(0) + ' psig, SI ' + String(r.siCause), 'no_otdt');
  /* MEASURED 0:52-0:58 (0:40-0:43 until #976, 2026-12-28). */
  ck('seed ' + seed + ': the RCP rule (ECCS running, plant minus SG pressure under 210 psi) is met between 0:34 and 1:00', r.crit !== null && r.crit >= 34 && r.crit <= 60, mmss(r.crit), 'sev5');
  /* The RCP row quotes Ginna E-0 step 14, "SI pumps - AT LEAST TWO RUNNING": when the rule is met, two high-head pumps run (#140). */
  ck('seed ' + seed + ': when the rule is met, at least two SI pumps are delivering (flow over one pump\'s at that pressure)', r.pumps >= 1.9, r.pumps.toFixed(2), 'one_pump');
  /* The accumulator row prints the pressure they start at. */
  var accN = +(/about (\d+) psi/.exec(INJ === 'acc_text' ? 'about 645 psi' : ROWS[R_ACC][2]) || [])[1];
  ck('seed ' + seed + ': the accumulators start within 15 psi of the "about ' + accN + ' psi" their row prints', r.accP != null && Math.abs(r.accP + 14.7 - accN) < 15, ((r.accP || 0) + 14.7).toFixed(0) + ' psi absolute, as the board prints it', 'acc_text');
  ck('seed ' + seed + ': the core never uncovers, the fuel is undamaged, cladding never above 660 degF', r.unc === 0 && !r.dmg && r.clad < 660, r.unc.toFixed(4) + ', ' + r.clad.toFixed(0) + ' degF', 'no_cd');
  /* The AFW row: main feed carries level past STEAM GENERATOR LEVEL HIGH (75 %) before it isolates, and AFW delivers nothing all run. */
  ck('seed ' + seed + ': STEAM GENERATOR LEVEL HIGH sounds between 2:00 and 3:30, and AFW delivers nothing all run', r.sgMax > 75 && r.sgHi !== null && r.sgHi >= 120 && r.sgHi <= 210 && r.afwMax === 0,
     'max ' + r.sgMax.toFixed(1) + ' %, alarm ' + mmss(r.sgHi) + ', AFW max ' + r.afwMax.toFixed(3), 'man100');
  var afwN = +(/about (\d+) %/.exec(INJ === 'afw_text' ? 'about 30 %' : ROWS[3][2]) || [])[1];
  ck('seed ' + seed + ': the AFW row ticks with level above 38 %; level dips to within 3 points of the "about ' + afwN + ' %" printed, never under 38 %',
     r.afwRowL > 38 && r.sgMin > 38 && Math.abs(r.sgMin - afwN) < 3, 'at the tick ' + (r.afwRowL || 0).toFixed(1) + ' %, dip ' + (r.sgMin || 0).toFixed(1) + ' %', 'afw_text');
  /* 'follows steam pressure down' (the 17 min row): from the boil to the accumulators. MEASURED 102-117 psi, 128 on the 10x grid. */
  ck('seed ' + seed + ': from the boil to the accumulators, primary pressure stays within 140 psi of steam pressure', r.gapEarly < (INJ === 'gap_cut' ? 60 : 140), r.gapEarly.toFixed(1) + ' psi', 'gap_cut');
  /* The 1 h 8 min row: primary settles near 100 psig while steam keeps falling. MEASURED 77-138 psig, steam to 17-18. */
  ck('seed ' + seed + ': 1 h 15 min to 2 h 45 min primary holds 60-160 psig while steam falls below 40 psig', r.holdP[0] > 60 && r.holdP[1] < 160 && r.holdPs < 40,
     r.holdP[0].toFixed(0) + '-' + r.holdP[1].toFixed(0) + ' psig, steam down to ' + r.holdPs.toFixed(0) + ' psig', 'no_lhsi');
  /* Played 2026-12-27: "settles near 120 psi" stood on the 1 h 8 min row with 152 on the tile, and "level comes back" beside a level of 0. */
  /* "never 25 off" asked the row for something it does not say, and the plant does not do it: MEASURED 2026-12-27 on the Mac, ten seeds: 97-132 psi in eight, and in seeds 2 and 5 a dip to 90 or 91 that lasts 42 s of the 55 minutes; the
   * mean is 120 or 121 in all. Last-bit rounding noise in Math.exp, log and pow moves seed 42's lowest from 104 to 103 and seed 7's from 103 to 97, so GitHub's 92 (run 52184001699) is the same plant. */
  var stl = +(/settles near (\d+) psi by 1½ hours/.exec(INJ === 'settle_text' ? 'settles near 150 psi by 1½ hours' : ROWS[R_HOLD][1]) || [])[1];
  /* "never 25 off" -> "for a minute at most" (2026-12-28). Near 1 h 45 min some rides dip to 91 for half a minute, then hold 120 to 124. MEASURED, seconds under 95: seeds 42 7 123 11 5, before #976 0 0 0 0 42;
   * with it 0 0 30 42 0. The same dip on both plants; the three seeds here had missed it. */
  var pOff = r.pAll.filter(function (x) { return Math.abs(x - stl) >= 25; }).length;
  ck('seed ' + seed + ': the 1 h 8 min row: the tile reads 140-160 psi when it ticks ("about 150"), and averages within 10 psi of the printed ' + stl + ' from 1 h 35 min to 2 h 30 min, over 25 off for a minute at most and never 35',
     r.pAtHold > 140 && r.pAtHold < 160 && Math.abs(r.pSum / r.pN - stl) < 10 && pOff <= 60 && r.pLate[0] > stl - 35 && r.pLate[1] < stl + 35,
     r.pAtHold.toFixed(0) + ' psi at the tick, then ' + r.pLate[0].toFixed(0) + '-' + r.pLate[1].toFixed(0) + ', mean ' + (r.pSum / r.pN).toFixed(0) + ', ' + pOff + ' s over 25 off', 'settle_text');
  ck('seed ' + seed + ': the pump row: PRESSURIZER LEVEL reads 0 (under 2.5 %) to 1 h 28 min, then "a little water shows" (6-30 %)', r.lvlEarly < 2.5 && r.lvlLate > 6 && r.lvlLate < 30,
     'highest ' + r.lvlEarly.toFixed(1) + ' % before, ' + r.lvlLate.toFixed(1) + ' % after', 'rcp_stay');
  ck('seed ' + seed + ': the closing line: the break lets out "almost half the water" (44-50 % gone at the lowest), and it is being refilled when the last row checks', r.invMin > 50 && r.invMin < 56 && r.inv7200 > 90,
     r.invMin.toFixed(0) + ' % at the lowest, ' + r.inv7200.toFixed(0) + ' % at 2 h', 'no_lhsi');
  /* The 5 min row: the dumps start the cooldown at 60 degF/h (Tavg, 5 to 15 min); later the break cools the plant faster with the
   * dumps shut (core exit, 30-45 min, every leg saturated). */
  ck('seed ' + seed + ': Tavg under 75 degF/h to 15 min; core exit falls over 200 degF/h inside 30-45 min with the dumps shut', r.rateEarly > 45 && r.rateEarly < 75 && r.rateCet > 200,
     r.rateEarly.toFixed(0) + ' then ' + r.rateCet.toFixed(0) + ' degF/h on core exit', 'sev5');
  ck('seed ' + seed + ': by the end of the ride every row is checked', Object.keys(r.chk).length === ROWS.length, Object.keys(r.chk).join(), 'no_cd');
  /* The cut-back row: "a few minutes". */
  ck('seed ' + seed + ': the cut-back cue (subcooling > 20 degF) first comes at 1 h 36-46 min, lasts 2 min or more and is gone for good inside 15 min',
     r.cue !== null && r.cue >= 5760 && r.cue <= 6360 && r.dwell >= 120 && r.cueLost - r.cue < 900, 'cue ' + mmss(r.cue) + ', last ' + mmss(r.cueLost) + ', ' + r.dwell + ' s in all', 'no_lhsi');
  if (seed === 42) {
    /* The dumps are walking to the typed 135 and are shut (the break cools faster): the card reads a pressure-mode word. The mean is the claim and
     * the peak a loose band (lane/sbfix, 2026-12-21: a hunting valve's peak is a bifurcation). MEASURED last over 0.5 % at 15:33. */
    ck('18-30 min: pressure mode is walking down to the typed 135, the dumps average under 0.5 % open and never pass 3 %, and the card reads a pressure-mode word',
       r.ramping === true && r.dumpMean < 0.5 && r.dumpMax < 3 && (r.word900 === 'STM PRESS' || r.word900 === 'RAMPING'), 'walk ' + r.ramping + ', mean ' + (r.dumpMean || 0).toFixed(3) + ' % (peak ' + (r.dumpMax || 0).toFixed(2) + ' %), card ' + r.word900, 'fast_walk');
    ck('at 3 h (Manuals 02 section 5.6): primary 80-140 psig, subcooling under 18 degF, the system over 100 % full',
       r.end.P > 80 && r.end.P < 140 && r.end.sub < 18 && r.end.inv > 100,
       r.end.P.toFixed(0) + ' psig, sub ' + r.end.sub.toFixed(1) + ' degF, L ' + r.end.L.toFixed(1) + ' %, CET ' + r.end.cet.toFixed(0) + ' degF, inventory ' + r.end.inv.toFixed(0) + ' %', 'rcp_stay');
  }
});
}

/* 3. HANDS OFF (the first mistake route): no RCP trip, no cooldown. MEASURED: covered, level never back. INJECT=hands_trip trips the RCPs here. */
if (sec('3')) {
var ho = ride(42, { end: 10800, rcp: INJ === 'hands_trip', cd: null });
ck('hands off: the RCP and steam-dump rows never check; the core stays covered', ho.chk[R_OFF] == null && ho.chk[R_CD] == null && ho.unc === 0,
   mmss(ho.chk[R_OFF]) + ' ' + mmss(ho.chk[R_CD]) + ', uncovered ' + ho.unc.toFixed(3), 'no_and; hands_trip');
/* THE ALARMS DO NOT WAVER WITH THEIR GAUGES (play test of 1.12.0-rc6). MEASURED to 2 h 10 min, seeds 42 / 7, without the reset bands: level Far Below Program 8 / 6 times, Low Subcooling Margin 6 / 9; with them 1 and 3 (at 35 s, 47 s and 1 h 55 min: the plant crossing back). */
ck('hands off: Pressurizer Level Far Below Program comes in once, Low Subcooling Margin no more than three times', ho.ins.pzr_level_low === 1 && ho.ins.subcooling_low <= 3, JSON.stringify(ho.ins), 'no_band');
}

/* 4. RCPs LEFT ON, cooldown as the list (the second mistake route), and WHAT THE RCP ROW SAYS THE TRIP DOES. MEASURED on all three
 * seeds: level over 10 % at 1 h 31 min with the pumps off, never in 3 h with them on (#976, 2026-12-28: 1 h 32 min on seeds 42 and 7, 1 h 40 on 123 and 11, 1 h 41 on 5; bound 6000 -> 6300 s). The trip has a cost and 02 section 5.6 says it:
 * with them on the water bottoms at 68 % against 54 %. */
if (sec('4')) {
var rc = ride(42, { end: 10800, rcp: INJ === 'rcpon_off', cd: 'ramp' });
ck('the RCP row: the core stays covered with the pumps on or off, and pressurizer level comes back only with them off', rc.unc === 0 && !rc.dmg && rc.L10 === null && typ[42].unc === 0 && typ[42].L10 !== null && typ[42].L10 < 6300,
   'level over 10 % at ' + mmss(typ[42].L10) + ' off, ' + mmss(rc.L10) + ' on; uncovered ' + typ[42].unc + ' and ' + rc.unc, 'rcpon_off');
ck('RCPs left on (02 section 5.6): the water bottoms at least 8 points higher than on the route', rc.invMin - typ[42].invMin > 8, rc.invMin.toFixed(1) + ' % vs ' + typ[42].invMin.toFixed(1) + ' %', 'rcpon_off');
}

/* 4b. NO COOLDOWN (the third): RCPs off, the dump card never touched. The end line's promise is "follow these steps". */
if (sec('4b')) {
var nc = ride(42, { end: 2700, rcp: true, cd: INJ === 'nc_ramp' ? 'ramp' : null });
ck('no cooldown: the core uncovers for a while between 18 and 24 min, undamaged, cladding under 750 degF', nc.uncAt !== null && nc.uncAt > 1080 && nc.uncAt < 1440 && !nc.dmg && nc.clad < 750,
   'uncovers ' + mmss(nc.uncAt) + ' to ' + (100 * nc.unc).toFixed(1) + ' %, ' + nc.clad.toFixed(0) + ' degF', 'nc_ramp');
ck('the end line: the fuel stays covered on the route (all three seeds), and the line makes no RCP or "simulator gap" claim',
   Object.keys(typ).length && Object.keys(typ).every(function (k) { return typ[k].unc === 0; }) && /fuel stays covered/.test(DEF.list.end) && !/RCP|simulator|gap/i.test(INJ === 'end_text' ? DEF.list.end + ' a known simulator gap' : DEF.list.end),
   DEF.list.end, 'end_text');
}

/* 5. A COOLDOWN FAR PAST THE LIMIT: dumps in MAN at 100 % at 5 min. MEASURED 1,432 degF/h, 14x the 100 degF/h limit; the cue at 23 min. */
if (sec('5')) {
var fa = ride(42, { end: 1800, rcp: true, cd: INJ === 'fast_ramp' ? 'ramp' : 'man100' });
ck('dumps in MAN at 100 %: Tavg falls faster than 500 degF/h and the cue comes before 30 min', fa.rate > 500 && fa.cue !== null, fa.rate.toFixed(0) + ' degF/h, cue ' + mmss(fa.cue), 'fast_ramp');
}

/* 6. THE COOLDOWN ROW MEANS WHAT IT SAYS: 135 typed with the dump still in TAVG moves nothing (TAVG ignores the box). */
if (sec('6')) {
var ty = ride(42, { end: 1600, rcp: true, cd: 'type_only' });
/* the follows row is an event since 2026-12-15 and may tick on the plant near 27 min; this asserts the step row only */
ck('135 typed without pressing AUTO: the steam-dump row stays unchecked at 26 min', ty.chk[R_CD] == null, mmss(ty.chk[R_CD]), 'with_auto');
}

/* 6b. LATE TO THE DUMPS: AUTO at 24 min, 135 typed 5 s later (the owner's order, 2026-12-15). The 5 min row says that by then the break cools
 * faster than 60 degF an hour, so they stay shut. INJECT=late_early presses at 5 min instead (the dumps open: red). */
if (sec('6b')) {
var la = ride(42, { end: INJ === 'late_early' ? 1200 : 2340, rcp: true, cd: 'ramp', cdAt: INJ === 'late_early' ? 300 : 1440, typeLag: 5 });
ck('AUTO pressed late (24 min), 135 typed 5 s after: the walk runs, the dumps stay under 2 % for 15 min, the card reads STM PRESS (nothing to vent) and the cooldown row stays open',
   la.lateDump < 2 && la.lateRamp === true && la.lateWord === 'STM PRESS' && la.chk[R_CD] == null,   // + the row stays open: no dump opening, no tick (critic M1, INJECT=no_valve red)
   'max ' + (la.lateDump || 0).toFixed(1) + ' %, walk ' + la.lateRamp + ', card ' + la.lateWord + ', cooldown row ' + mmss(la.chk[R_CD]), 'late_early; no_valve');
ck('late to the dumps: the follows row still ticks on the plant before 25 min (an event, not gated on the dumps)', la.chk[R_FOLLOW] != null && la.chk[R_FOLLOW] <= 1500,
   mmss(la.chk[R_FOLLOW]), 'follow_cd');
}

/* 7. "LEAVE SAFETY INJECTION ON": ECCS STOP pressed the second the cue comes, and at 10 min. MEASURED: the core uncovers at 3:23:10-3:26:22
 * (cladding to 813-930 degF), and at 20:22-20:25 (1,234). INJECT=no_stop leaves the pumps on. */
if (sec('7')) {
var st = ride(42, { end: 14400, rcp: true, cd: 'ramp', stop: INJ !== 'no_stop' });
ck('ECCS STOP at the cue: the core uncovers between 1 and 2 h later, as the row says', st.stopped !== null && st.uncAt !== null && st.uncAt - st.stopped > 3600 && st.uncAt - st.stopped < 7200,
   'stopped ' + mmss(st.stopped) + ', uncovers ' + mmss(st.uncAt) + ', ' + st.clad.toFixed(0) + ' degF', 'no_stop');
var s10 = ride(42, { end: 3000, rcp: true, cd: 'ramp', stop: INJ !== 'no_stop', stopAt: 600 });
ck('ECCS STOP at 10 min: the core uncovers before 25 min and cladding passes 1,000 degF', s10.uncAt !== null && s10.uncAt < 1500 && s10.clad > 1000, mmss(s10.uncAt) + ', ' + s10.clad.toFixed(0) + ' degF', 'no_stop');
}

/* 8. A SAVE FROM BEFORE 2026-12-23 (rev 1, the 5 % list): it loads, keeps its ticks but the 600 psi hold's, and runs on. */
if (sec('8')) {
var ov = boot(42); to(ov, 2); ov.handleCommand({ action: 'begin_start_script' }); to(ov, 120);
var blob = JSON.parse(JSON.stringify(ov.saveState())), where = blob.metadata && blob.metadata.start_script ? blob.metadata.start_script : (function find(o, d) { if (!o || typeof o !== 'object' || d > 5) return null; if (o.start_script) return o.start_script; for (var k in o) { var c = find(o[k], d + 1); if (c) return c; } return null; })(blob, 0);
where.list_rev = INJ === 'rev_now' ? DEF.list.rev : 1; where.done = [0, 1, 2, 3, 4, 8, 9, 10];   // 4 was the boil in rev 1 and 2; the pumps run, so the pump row has no tick
var nv = boot(42), threw = '';
try { nv.loadState(blob); nv.attentionStops = false; to(nv, nv.simTime + 30); } catch (e) { threw = e.message; }
var kept = threw ? [] : nv.assembleSnapshot().metadata.start_script.done.slice().sort(function (a, b) { return a - b; });
ck('an old save of the 5 % list loads and runs; its ticks stand except the 600 psi row', !threw && [0, 1, 2, 3, 5, 8, 10].every(function (i) { return kept.indexOf(i) >= 0; }) && kept.indexOf(9) < 0 && kept.indexOf(R_OFF) < 0, threw || kept.join(), 'rev_now');
}

console.log('\nSMALL-BREAK LOCA: ' + (pass + fail) + ' checks, ' + fail + ' failed');
if (SEC || process.env.SEEDS) console.log('FILTERED');
process.exit(fail || SEC || process.env.SEEDS ? 1 : 0);
