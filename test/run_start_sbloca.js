/* run_start_sbloca.js — the "Small-break LOCA" free-play start, FULL STACK (service + control layer + instructor +
 * the shipped engine). What it gates: the lineup and a plant that holds still until the press; the list's rows
 * checking off at the times they print on the route they describe (seeds 42 and 7); the claims the rows and the end
 * line make; and the mistake routes the design note quotes (hands off, RCPs left on, a cooldown far past the limit,
 * the setpoint typed without AUTO). The press/countdown/Rewind/save machinery is shared with Three Mile Island and
 * gated by run_start_tmi2.js; the list in the page is verify_start_sbloca.js's.
 *
 * INJECTIONS: every check below names the INJECT=<name> that turns it red (`INJECT=no_and node test/run_start_sbloca.js`).
 * Each was run and seen red on 2026-12-14 (lane/scen4), and all 19 re-run after the two-pump rebuild (#140). Run: node test/run_start_sbloca.js */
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
if (INJ === 'fast_walk') RD.pwr2.dumpctl.RAMP.cooldown_f_per_hr = 240;   // lane/sbfix: the pressure-mode walk at 4x its 60 degF/h, so the dumps do cool 13-25 min
if (INJ === 'porv') DEF.events[0].commands = [{ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }, { action: 'open_porv_manual' }];   // a leak into the relief tank, not the building

function ck(name, ok, note, inj) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '') + (inj ? '   [red: INJECT=' + inj + ']' : '')); }
function boot(seed, ic) { var s = new RD.SimulationService({ seed: seed || 42 }); s.selectPlant('pwr2', ic || IC, null); s.attentionStops = false; return s; }
function to(s, t) { var sn = null; while (s.simTime < t - 1e-6) sn = s.advanceCycles(1); return sn || s.assembleSnapshot(); }
function ids(s) { return s.layer.getActiveFailures().map(function (f) { return f.id; }).sort().join(); }
function psig(mpa) { return mpa * 145.038 - 14.7; }
function F(c) { return c * 1.8 + 32; }
function mmss(t) { return t == null ? 'never' : Math.floor(t / 60) + ':' + ('0' + Math.round(t % 60)).slice(-2); }
function printed(r) { var m = /^(?:(\d+) h)?\s*(?:(\d+)\s*(min|s))?$/.exec(r[0]); if (!m || !(m[1] || m[2])) return null;
  return (m[1] ? +m[1] * 3600 : 0) + (m[2] ? (m[3] === 'min' ? 60 : 1) * +m[2] : 0); }

/* 1. THE LINEUP, AND A PLANT THAT WAITS. MEASURED seed 42, 0-10 min: 99.6 % power, no alarm, nothing fired. */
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

/* 2. THE ROUTE THE LIST DESCRIBES: RCP OFF 30 s after the rule is met; steam dump AUTO and 135 psia typed at 10 min.
 * `o.rcp` false leaves the pumps on; `o.cd` 'ramp' | 'man100' | 'type_only' | 'auto_only' | null; `o.stop` presses ECCS STOP
 * on the first plant-second the cut-back row is checked. TWO high-head SI pumps run (#140). */
function ride(seed, o) {
  var q = boot(seed); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {};
  var r = { crit: null, off: null, eccs: null, unc: 0, dmg: false, clad: 0, inv7200: null, end: null, ramping: null, rate: 0, sub30: null,
            gapEarly: 0, rateEarly: 0, rateCet: 0, cold4055: null, cet4055: null, c40: null, flow: 0, gapEnd: null, holdP: [1e9, 0], holdSub: 0, holdPs: 1e9, cue: null, cueLost: null, sgMax: 0, sgHi: null, afwMax: 0, stopped: null, inv: [] };
  q.timeAcceleration = 60;
  var win = [], cw = [], cdDone = false;
  function find(o, k, d) { if (!o || d > 3) return undefined; if (o[k] !== undefined) return o; for (var j in o) if (o[j] && typeof o[j] === 'object' && j !== 'parent') { var c = find(o[j], k, d + 1); if (c) return c; } return undefined; }
  var ec = find(q.engine, 'hhsiAvail', 0); if (INJ === 'one_pump') ec.hhsiAvail = 0.5;
  function siCause(o, d) { if (!o || d > 3) return undefined; if (o.si_cause) return o.si_cause; for (var k in o) if (o[k] && typeof o[k] === 'object' && k !== 'parent') { var c = siCause(o[k], d + 1); if (c) return c; } return undefined; }
  for (var t = 0; t <= o.end; t++) {
    var z = to(q, t0 + t), ts = z.true_state, P = psig(ts.pressure_mpa), Ps = psig(ts.steam_pressure_mpa), sub = ts.subcooling_c * 1.8;
    if (r.crit === null && ts.eccs_pumps_running && ts.pump_running && P - Ps < 210) { r.crit = t; var E = RD.pwr2.eccs, one = E.hhsiFlow(ts.pressure_mpa) / E.ECCS.hhsi_pumps;   // one pump's delivery at this pressure
      r.pumps = (ts.hpi_flow_normalized || 0) * (E.hhsiFlow(0) + E.lhsiFlow(0)) / one; }
    if (r.accP == null && ts.accumulators_discharging) r.accP = P;
    if ((o.onePumpAt != null && t === o.onePumpAt) || (INJ === 'one_pump_late' && t === 2700)) ec.hhsiAvail = 0.5;   // one of the two pumps lost
    if (o.rcp && r.crit !== null && r.off === null && t >= r.crit + 30) { q.handleCommand({ action: 'set_rcp', running: false }); r.off = t; }
    var cdAt = o.cdAt || 600;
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
    if (o.stop && r.stopped === null && chk[R_BACK] != null) { q.handleCommand({ action: 'set_hpi', active: false }); r.stopped = t; }
    r.unc = Math.max(r.unc, ts.core_uncovered_frac); r.dmg = r.dmg || ts.fuel_damaged; r.clad = Math.max(r.clad, F(ts.clad_temp_c));
    if (t >= 60 && t <= 180) r.sgMin = Math.min(r.sgMin == null ? 1e9 : r.sgMin, z.instruments.sg_level);
    if (r.afwRowL == null && chk[3] != null) r.afwRowL = z.instruments.sg_level;
    if (t <= 300) { r.sgMax = Math.max(r.sgMax, z.instruments.sg_level); if (r.sgHi === null && z.alarms.some(function (a) { return a.id === 'sg_level_high' && a.state !== 'clear'; })) r.sgHi = t; }
    r.afwMax = Math.max(r.afwMax, ts.afw_flow_normalized || 0);
    /* the boiling loop's pressure is its steam's, from the boil to the accumulators */
    if (chk[R_BOIL] != null && chk[R_ACC] == null) r.gapEarly = Math.max(r.gapEarly, Math.abs(P - Ps));
    /* the hold, 50 min to 2 h 20 min: primary pressure, its subcooling, and how low steam goes */
    if (t >= 3000 && t <= 8400) { r.flowSum = (r.flowSum || 0) + ts.pump_flow_pct; r.flowN = (r.flowN || 0) + 1; r.flow = r.flowSum / r.flowN; r.holdP = [Math.min(r.holdP[0], P), Math.max(r.holdP[1], P)]; r.holdSub = Math.max(r.holdSub, sub); r.holdPs = Math.min(r.holdPs, Ps); }
    /* the cut-back cue (subcooling above 18 degF and pressurizer level above 10 %, after the accumulators) and its loss */
    if (r.cue === null && chk[R_ACC] != null && sub > 18 && ts.pzr_level_pct > 10) r.cue = t;
    if (r.cue !== null && r.cueLost === null && sub < 18) r.cueLost = t;
    if (t >= 780 && t <= 1500) { r.dumpMax = Math.max(r.dumpMax || 0, ts.steam_dump_valve_pct || 0); (r.dumpTr = r.dumpTr || []).push(ts.steam_dump_valve_pct || 0); }   // L4: 13-25 min, every second
    if (t === 900) { r.ramping = z.control_state.steam_dump_ramping === true; r.word900 = dumpWord(z); r.dump900 = z.instruments.steam_dump_valve; }
    if (t === 7200) r.inv7200 = ts.core_inventory_pct;
    if (t === 1800) r.sub30 = sub;
    if (t % 1800 === 0) r.inv.push(ts.core_inventory_pct);
    win.push(F(ts.tavg_c)); if (win.length > 601) win.shift();
    cw.push(F(ts.t_core_exit_c)); if (cw.length > 601) cw.shift();
    if (t >= 2100 && t <= 2400 && cw.length === 601) r.rateCet = Math.max(r.rateCet, (cw[0] - cw[600]) * 6);   // core exit, 10-min windows inside 25-40 min
    if (t === 2400) r.c40 = [F(ts.tcold_c), F(ts.t_core_exit_c)];
    if (t === 3300) { r.cold4055 = (r.c40[0] - F(ts.tcold_c)) * 4; r.cet4055 = (r.c40[1] - F(ts.t_core_exit_c)) * 4; }
    if (t >= 900 && win.length === 601) { var rt = (win[0] - win[600]) * 6; r.rate = Math.max(r.rate, rt);   // degF/h over 10 min, from 5 min after the press
      if (t <= 1500) r.rateEarly = Math.max(r.rateEarly, rt); }
    if (t === o.end) r.gapEnd = P - Ps;
    if (t === o.end) r.end = { sub: sub, L: ts.pzr_level_pct, cet: F(ts.t_core_exit_c), P: P, inv: ts.core_inventory_pct };
  }
  if (r.dumpTr) r.dumpMean = r.dumpTr.reduce(function (x, y) { return x + y; }, 0) / r.dumpTr.length;   // 13-25 min, one sample per plant-second
  r.chk = chk; r.q = q;
  return r;
}
var TYP = { rcp: INJ !== 'rcp_stay', cd: INJ === 'no_cd' ? null : INJ === 'man100' ? 'man100' : INJ === 'auto_only' ? 'auto_only' : 'ramp',
            cdAt: INJ === 'cd_late' ? 630 : undefined };   // cd_late: the dump row pressed 30 s late checks past its 11:00 amber line
var typ = {};
[42, 7].forEach(function (seed) {
  var r = typ[seed] = ride(seed, { end: seed === 42 ? 10800 : 9900, rcp: TYP.rcp, cd: TYP.cd, cdAt: TYP.cdAt });
  /* THE LATE SIDE IS THE BOARD'S OWN AMBER LINE (lane/sbfix, 2026-12-21). It was a flat 45 s (or 5 %) both ways; the 10 min
   * dump row checks when the hunting valve first touches its 2 % opening, MEASURED 10:43-10:55 over seeds 42/7/4242 and both
   * broadcast grids. The grid moved when SI ACCUM ALIGNED (1600 psig, lane/accum) began lighting at ~1:30: a newly firing
   * alarm halves the next broadcast (simulation_service _updateCadence, 50 ms), so a 60x runner's 6 s command/sample grid
   * shifts 3 s; the plant is byte-identical with the cadence pinned. The player sees a row late only past RD.startRowDue
   * (11:00 here), so that is the claim; early stays 45 s (or 5 %), and a row with no due (cued) keeps 45 s both ways.
   * The tag was no_after_boil: MEASURED inert on this route (row times identical to the plain ride, the boil row checks at
   * ~2:16, long before 10 min), so it never reddened this check; cd_late (pressed at 10:30, checks 11:16) does. */
  var off = ROWS.map(function (row, i) { var p = printed(row), c = r.chk[i], tol = Math.max(45, 0.05 * p), due = RD.startRowDue(row);
    return c == null ? 'row ' + i + ' never' : (p - c > tol || c > (due != null ? due : p + tol)) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] + (due != null ? ', amber at ' + mmss(due) : '') : null; }).filter(Boolean);
  ck('seed ' + seed + ': every row checks off no more than 45 s (or 5 %) early and before the board marks it late (RD.startRowDue)', !off.length, off.join('; ') || ROWS.map(function (x, i) { return mmss(r.chk[i]); }).join(' '), 'cd_late');
  /* MEASURED 1:25 on cause si_lo_pzr_press (0 psig start, owner 2026-12-15; 1:01 on si_hi_ctmt_press before). HR10: this asserts what the row promises the
   * player, SI by itself inside 90 s, by ANY cause; the cause is printed, not graded, because the containment-first order
   * is a known departure (#799, DESIGN_COMPANION 8.55) and a fix to it must not redden the list. */
  ck('seed ' + seed + ': the reactor trips and SI starts by itself inside the first 90 s (any cause)', r.eccs !== null && r.eccs < 90,
     'ECCS ' + mmss(r.eccs) + ', cause ' + r.siCause, 'sev2');
  /* MEASURED 1:46 both seeds (0 psig start; 1:49 / 1:46 before). The row prints 2 min; the route presses 30 s after. */
  /* The row names what happens since containment starts at 0 psig (owner ruling 2026-12-15, #799): MEASURED trip 1:10 on
   * overtemperature delta-T (1,866 psig), SI 1:25 on low pressurizer pressure; before it, CONTAINMENT PRESSURE HIGH won both at
   * 1:01. Ginna UFSAR ch15 §15.6.4.1.3.4 trips on low pressurizer pressure; the OT delta-T lead is a finding, not graded away.
   * Asserted so a change in either cause reddens the row (HR9). */
  ck('seed ' + seed + ': as the row says, the trip is OVERTEMPERATURE DELTA-T at 1:00-1:20 and SI comes on LOW PRESSURIZER PRESSURE, not containment', r.siCause === 'si_lo_pzr_press' && r.trip != null && r.trip >= 60 && r.trip <= 80 && r.tripCause === 'ot_delta_t',
     'trip ' + mmss(r.trip) + ' (' + r.tripCause + ', ' + (r.tripP || 0).toFixed(0) + ' psig), SI ' + String(r.siCause), 'porv');
  ck('seed ' + seed + ': the RCP rule (ECCS running, plant minus SG pressure under 210 psi) is met between 1:30 and 2:00', r.crit !== null && r.crit >= 90 && r.crit <= 120, mmss(r.crit), 'sev2');
  /* The RCP row quotes Ginna E-0 step 14, "SI pumps - AT LEAST TWO RUNNING": when the rule is met, two high-head pumps run (#140). */
  ck('seed ' + seed + ': when the rule is met, at least two SI pumps are delivering (flow over one pump\'s at that pressure)', r.pumps >= 1.9, r.pumps.toFixed(2), 'one_pump');
  /* The accumulator row prints the pressure they start at. */
  var accN = +(/about (\d+) psi/.exec(INJ === 'acc_text' ? 'about 630 psi' : ROWS[R_ACC][2]) || [])[1];
  ck('seed ' + seed + ': the accumulators start within 15 psi of the "about ' + accN + ' psi" their row prints', r.accP != null && Math.abs(r.accP - accN) < 15, (r.accP || 0).toFixed(0) + ' psig', 'acc_text');
  ck('seed ' + seed + ': the core never uncovers, the fuel is undamaged, cladding never above 660 degF', r.unc === 0 && !r.dmg && r.clad < 660, r.unc.toFixed(4) + ', ' + r.clad.toFixed(0) + ' degF', 'sev40');
  /* The AFW row: main feed carried level past STEAM GENERATOR LEVEL HIGH (75 %) before it isolated, and AFW delivers nothing all run. */
  ck('seed ' + seed + ': STEAM GENERATOR LEVEL HIGH sounds between 2:00 and 3:30, and AFW delivers nothing all run', r.sgMax > 75 && r.sgHi !== null && r.sgHi >= 120 && r.sgHi <= 210 && r.afwMax === 0,
     'max ' + r.sgMax.toFixed(1) + ' %, alarm ' + mmss(r.sgHi) + ', AFW max ' + r.afwMax.toFixed(3), 'man100');
  /* The AFW row: ticks with level above the 38 % top of the AFW band, and the dip it prints ("about N %") is the measured one. */
  var afwN = +(/about (\d+) %/.exec(INJ === 'afw_text' ? 'about 30 %' : ROWS[3][2]) || [])[1];
  ck('seed ' + seed + ': the AFW row ticks with level above 38 %; level dips to within 3 points of the "about ' + afwN + ' %" printed, never under 38 %',
     r.afwRowL > 38 && r.sgMin > 38 && Math.abs(r.sgMin - afwN) < 3, 'at the tick ' + (r.afwRowL || 0).toFixed(1) + ' %, dip ' + (r.sgMin || 0).toFixed(1) + ' %', 'afw_text');
  /* 'sits close above' (the boil row) and 'follows' (the 25 min row): from the boil to the accumulators. */
  ck('seed ' + seed + ': from the boil to the accumulators, primary pressure stays within 120 psi of steam pressure', r.gapEarly < (INJ === 'gap_cut' ? 60 : 120), r.gapEarly.toFixed(1) + ' psi', 'gap_cut');
  /* The 50 min row: 50 min to 2 h 20 min primary pressure holds 540-700 psig, still boiling (subcooling under 8 degF; MEASURED max 5.3), while steam
   * falls below 250 psig. With the RCPs left on the loop keeps circulating and subcooling returns near 57 min, so rcp_stay reds. */
  ck('seed ' + seed + ': 50 min to 2 h 20 min primary holds 540-700 psig and boils while steam falls below 250 psig', r.holdP[0] > 540 && r.holdP[1] < 700 && r.holdSub < 8 && r.holdPs < 250,
     r.holdP[0].toFixed(0) + '-' + r.holdP[1].toFixed(0) + ' psig, max sub ' + r.holdSub.toFixed(1) + ' degF, steam down to ' + r.holdPs.toFixed(0) + ' psig', 'rcp_stay');
  /* "the loop stops circulating to the steam generator": loop flow during the hold. One pump lost at 45 min keeps it circulating. */
  ck('seed ' + seed + ': 50 min to 2 h 20 min loop flow averages under 1.5 % (the loop stops circulating)', r.flow < 1.5, r.flow.toFixed(2) + ' %', 'one_pump_late');
  /* The 10 min row: the dumps start the cooldown at 60 degF/h; from about 25 min the break and the injection water cool faster. */
  /* The 10 min row: the dumps start the cooldown at 60 degF/h (Tavg under 75 to 25 min); from about 25 min the break cools the
   * plant faster with the dumps shut. Measured on CORE EXIT, 25-40 min, every leg saturated. NOT on Tavg after 40 min: tavg_c is
   * the leg mean, and 40-55 min the stagnant cold leg fills with injection water (printed, not graded). */
  ck('seed ' + seed + ': Tavg under 75 degF/h to 25 min; core exit falls over 100 degF/h inside 25-40 min with the dumps shut', r.rateEarly < 75 && r.rateCet > 100,
     r.rateEarly.toFixed(0) + ' then ' + r.rateCet.toFixed(0) + ' degF/h on core exit; 40-55 min Tcold ' + r.cold4055.toFixed(0) + ', core exit ' + r.cet4055.toFixed(0) + ' degF/h', 'sev2');
  ck('seed ' + seed + ': by the end of the ride every row is checked', Object.keys(r.chk).length === ROWS.length, Object.keys(r.chk).join(), 'no_cd');
  /* rc13 CI (run 50639784147, shard 6, 2026-12-20): after #966 the cue sits on a 60 s ladder -- MEASURED 150:52 on the Mac
   * (seed 42 and 7) and 151:52 on CI Linux (both seeds, rerun): one rung apart, 8 s inside the old 151:00 edge locally. A float
   * difference between machines picks the rung; the window now spans both with a rung to spare (2 h 28-33 min). The row's own
   * printed time is graded separately (within 45 s or 5 %). */
  /* The cut-back row: the cue comes at 2 h 27-30 min and is gone again inside 20 min ("for a few minutes"). #799 (2026-12-15):
   * the structural heat sinks moved it 2:27:52 -> 2:29:19 (seed 42, MEASURED); the window moved with the measurement.
   * 2026-12-23 (#855): 150:49 -> 153:46, the pressurizer's heat loss; 2 h 28-33 min -> 2 h 31-36½. It scales with the loss: half of it 152:22, 1.5 times 156:34. */
  ck('seed ' + seed + ': the cut-back cue (subcooling > 18 degF, level > 10 %) first comes at 2 h 31-36½ min and is lost inside 20 min',
     r.cue !== null && r.cue >= 9060 && r.cue <= 9390 && r.cueLost !== null && r.cueLost - r.cue < 1200, 'cue ' + mmss(r.cue) + ', lost ' + mmss(r.cueLost), 'man100');
  if (seed === 42) {
    /* critic round 1 (2026-12-16): this check read the walk flag and called it the card. MEASURED on the card's own word at
     * 15 min (seed 42): the walk is under way but the dumps stand at 0.06 % open — the break is already cooling the plant
     * about as fast — so the card truthfully reads STM PRESS, not RAMPING (RAMPING needs the opening tag above 0). */
    /* #960 (2026-12-18): 0.5 -> 2 %, the 'cd' row's own opening threshold. MEASURED 0.06 % with no positioner lag, 0.85 % with
     * the 3 s lag (INFERRED: it smooths a near-zero demand instead of following it to the seat); the card word is the claim. */
    /* #966 (2026-12-20): the card WORD at the 15 min instant is a bifurcation, not a claim. The valve hunts 0-1.8 % here and the
     * word lights RAMPING at the tag's 1 % line (pwr2_board_wiring `dumpword`): MEASURED 0.85 % (STM PRESS) before #966, 1.17 %
     * (RAMPING) once the delta-T rod stop needs 2 s in its band (one held stop at 65.5 s instead of nine flickers from 56.4 s
     * before the trip), and 0.85 % (STM PRESS) again with that hold set to 0 (round 2, after the in-band fix). No list row prints the word. The claim is the cooldown the dumps are NOT
     * doing: walking, under 2 % open all of 13-25 min, the card in pressure mode (either word of it). */
    /* lane/sbfix (2026-12-21): the PEAK was the same bifurcation. The valve hunts 0-2 % and "under 2 % all of 13-25 min" graded
     * one 1 s sample of it: MEASURED peak 1.67-2.18 % over seeds 42/7/4242 at 60x and 10x and both accumulator setpoints (the
     * alarm-moved broadcast grid alone took seed 42 from 1.85 to 2.04), while the MEAN opening held 0.711-0.742 %. "Not cooling"
     * is the mean: under 1 %, half the 'cd' row's own 2 % opening line. The peak keeps a loose 5 % band (2.3x the measured 2.18) so a
     * burst cannot hide in the mean (critic M1). fast_walk also reddens row timing; it is not an isolated proof of this check. */
    ck('15 min: pressure mode is walking down to the typed 135 (the walk flag), the dumps average under 1 % open over 13-25 min and never pass 5 % (not cooling), and the card reads a pressure-mode word',
       r.ramping === true && r.dumpMean < 1 && r.dumpMax < 5 && (r.word900 === 'STM PRESS' || r.word900 === 'RAMPING'), 'walk ' + r.ramping + ', dump at 15 min ' + (r.dump900 || 0).toFixed(2) + ' %, mean 13-25 min ' + (r.dumpMean || 0).toFixed(3) + ' % (peak ' + (r.dumpMax || 0).toFixed(2) + ' %, printed), card ' + r.word900, 'auto_only + fast_walk');
    /* MEASUREMENT, NOT A GATE (critic 2026-12-18): the pressure-mode dump's hunting in 13-25 min -- reversals over 0.05 % per minute, mean swing, period */
    (function (a) { var ext = a[0], dir = 0, ex = [a[0]];
      for (var i = 1; i < a.length; i++) { var x = a[i];
        if (dir === 0) { if (Math.abs(x - ext) > 0.05) { dir = x > ext ? 1 : -1; ext = x; } continue; }
        if ((dir > 0 && x > ext) || (dir < 0 && x < ext)) ext = x;
        else if (Math.abs(x - ext) > 0.05) { ex.push(ext); dir = -dir; ext = x; } }
      var rev = ex.length - 1, sw = 0; for (var k = 1; k < ex.length; k++) sw += Math.abs(ex[k] - ex[k - 1]);
      console.log('  MEASURE  13-25 min dump (1 s samples, 0.05 % hysteresis): ' + rev + ' reversals in 12 min (' + (rev / 12).toFixed(1) + '/min), period ~' + (rev ? (2 * a.length / rev).toFixed(1) : '-') + ' s, mean swing ' + (rev ? sw / rev : 0).toFixed(3) + ' %, range ' + Math.min.apply(null, a).toFixed(2) + '-' + Math.max.apply(null, a).toFixed(2) + ' %'); })(r.dumpTr || [0]);
    /* AT 3 H (Manuals 02 section 5.6): above RHR's 425 psi permissive, subcooling gone again. MEASURED 535-537 psig, seeds 42 / 7 / 1 (567 with no
     * heat lost from the pressurizer, 530 with 1.5 times as much, #855). */
    ck('the end line: at 3 h primary pressure reads 505-570 psig (about 535) and subcooling is under 18 degF',
       r.end.P > 505 && r.end.P < 570 && r.end.sub < 18,
       r.end.P.toFixed(0) + ' psig, sub ' + r.end.sub.toFixed(1) + ' degF, L ' + r.end.L.toFixed(1) + ' %, CET ' + r.end.cet.toFixed(0) + ' degF, inventory ' + r.end.inv.toFixed(0) + ' %', 'rcp_stay');
  }
});

/* 3. HANDS OFF (the first mistake route): no RCP trip, no cooldown. MEASURED seed 42: the player's rows never tick; and the
 * plant reaches the cut-back cue near 61 min and 440 psi at 56 min, about 85 min SOONER than the route. That is the RCP trip,
 * not the cooldown (section 4): DESIGN_COMPANION 8.55 "Contradicts the source". INJECT=hands_trip trips the RCPs here. */
var ho = ride(42, { end: 4200, rcp: INJ === 'hands_trip', cd: null });
/* The follows row is an event (after the boil, 2026-12-15): hands off it ticks on the plant near 27 min, as it should (HR9). */
ck('hands off: the RCP, steam-dump and hold rows never check', ho.chk[R_OFF] == null && ho.chk[R_CD] == null && ho.chk[R_HOLD] == null,
   [R_OFF, R_CD, R_HOLD].map(function (i) { return mmss(ho.chk[i]); }).join(' '), 'no_and');
ck('hands off: the cut-back cue comes before 65 min, over 75 min sooner than on the route, the core covered', ho.cue !== null && ho.cue < 3900 && typ[42].cue - ho.cue > 4500 && ho.unc === 0,
   'cue ' + mmss(ho.cue) + ' vs ' + mmss(typ[42].cue), 'hands_trip');

/* 4. RCPs LEFT ON, cooldown as the list (the second mistake route; the RCP row's honesty). MEASURED seed 42: core covered,
 * cladding at its 655 degF at-power peak either way; the cut-back cue at 57 min against the route's 2 h 29 min, and at
 * 2 h the system holds 107 % of its water against the route's 72 %. The rule's direction reversed at this size (#946). */
var rc = ride(42, { end: 7300, rcp: INJ === 'rcpon_off', cd: 'ramp' });
ck('RCPs left on: core covered and peak cladding within 1 degF of the route\'s', rc.unc === 0 && !rc.dmg && Math.abs(rc.clad - typ[42].clad) < 1, rc.clad.toFixed(1) + ' vs ' + typ[42].clad.toFixed(1) + ' degF', 'sev40');
/* The #946 result is declared in Manuals 02 section 5.6 ("The RCP trip costs time here"), no longer on the list's end line
 * (owner 2026-12-15, note 5: "dont we want to fill the loop sooner?"). The measurement stays: it is what that paragraph quotes. */
ck('RCPs left on (02 section 5.6, #946): the cut-back cue over 75 min sooner, and at 2 h the system holds over 95 % of its water against the route\'s under 80 %',
   rc.cue !== null && typ[42].cue - rc.cue > 4500 && rc.inv7200 > 95 && typ[42].inv7200 < 80, 'cue ' + mmss(rc.cue) + ' vs ' + mmss(typ[42].cue) + ', ' + rc.inv7200.toFixed(0) + ' % vs ' + typ[42].inv7200.toFixed(0) + ' %', 'rcpon_off');
/* THE END LINE says the fuel stays covered the whole way and nothing more: no "simulator gap", no RCP claim (owner 2026-12-15). */
ck('the end line: the fuel stays covered on the route (both seeds), and the line makes no RCP or "simulator gap" claim',
   typ[42].unc === 0 && typ[7].unc === 0 && /fuel stays covered/.test(DEF.list.end) && !/RCP|simulator|gap/i.test(INJ === 'end_text' ? DEF.list.end + ' a known simulator gap' : DEF.list.end),
   typ[42].unc + ', ' + typ[7].unc + ': ' + DEF.list.end, 'end_text');

/* 5. A COOLDOWN FAR PAST THE LIMIT (the third mistake route): dumps in MAN at 100 % at 10 min. MEASURED: over 1,300 degF/h
 * and subcooling back by 30 min, at 13x the 100 degF/h limit. */
var fa = ride(42, { end: 1800, rcp: true, cd: INJ === 'fast_ramp' ? 'ramp' : 'man100' });
ck('dumps in MAN at 100 %: Tavg falls faster than 500 degF/h and subcooling is above 50 degF at 30 min', fa.rate > 500 && fa.sub30 > 50, fa.rate.toFixed(0) + ' degF/h, ' + fa.sub30.toFixed(0) + ' degF', 'fast_ramp');

/* 6. THE COOLDOWN ROW MEANS WHAT IT SAYS: 135 typed with the dump still in TAVG moves nothing (TAVG ignores the box). */
var ty = ride(42, { end: 1600, rcp: true, cd: 'type_only' });
/* the follows row is an event since 2026-12-15 and may tick on the plant near 27 min; this asserts the step row only */
ck('135 typed without pressing AUTO: the steam-dump row stays unchecked at 26 min', ty.chk[R_CD] == null, mmss(ty.chk[R_CD]), 'with_auto');

/* 6b. LATE TO THE DUMPS (the owner's route, 2026-12-15, note 4): AUTO at 24 min, 135 typed 5 s later, the order he used.
 * The 10 min row says from about 25 min the break cools faster than the dumps' 60 degF an hour, so they stay shut. MEASURED on
 * his route (seed 4660): the dumps never opened in 7 min of AUTO, steam saturation falling about 130 degF an hour. The card
 * reads STM PRESS since 2026-12-16 (it read RAMPING over the shut dumps; the walk flag is still up). INJECT=late_early presses at 10 min instead (the dumps open: red). */
var la = ride(42, { end: INJ === 'late_early' ? 1500 : 2340, rcp: true, cd: 'ramp', cdAt: INJ === 'late_early' ? 600 : 1440, typeLag: 5 });
ck('AUTO pressed late (24 min), 135 typed 5 s after: the walk runs, the dumps stay under 2 % for 15 min, the card reads STM PRESS (nothing to vent) and the cooldown row stays open',
   la.lateDump < 2 && la.lateRamp === true && la.lateWord === 'STM PRESS' && la.chk[R_CD] == null,   // + the row stays open: no dump opening, no tick (critic M1, INJECT=no_valve red)
   'max ' + (la.lateDump || 0).toFixed(1) + ' %, walk ' + la.lateRamp + ', card ' + la.lateWord + ', cooldown row ' + mmss(la.chk[R_CD]), 'late_early; no_valve');
ck('late to the dumps: the follows row still ticks on the plant before 30 min (an event, not gated on the dumps)', la.chk[R_FOLLOW] != null && la.chk[R_FOLLOW] <= 1800,
   mmss(la.chk[R_FOLLOW]), 'follow_cd');

/* 7. "LEAVE IT RUNNING" (the cut-back row and the end line): ECCS STOP pressed the second the cue comes. MEASURED seed 42: the
 * system's water falls from about 80 % to under 55 % by 4 h and is still falling. INJECT=no_stop leaves the pumps on. */
var st = ride(42, { end: 14400, rcp: true, cd: 'ramp', stop: INJ !== 'no_stop' });
var inv = st.inv, falling = inv[inv.length - 1] < inv[inv.length - 2];
ck('ECCS STOP at the cue: at 4 h the system holds under 55 % of its water and is still falling, the core covered so far', st.stopped !== null && st.end.inv < 55 && falling && st.unc === 0,
   'stopped ' + mmss(st.stopped) + ', inventory every 30 min ' + inv.map(function (x) { return x.toFixed(0); }).join(' ') + ' %', 'no_stop');

/* 8. WHAT HOLDS THE PLATEAU (the 50 min row and 02 section 5.6): one of the two pumps lost at 45 min, the rest as the list. MEASURED
 * seed 42: the loop keeps circulating and primary follows steam down, near 305 psig at 2 h 30 min. INJECT=no_drop keeps both. */
var op = ride(42, { end: 9000, rcp: true, cd: 'ramp', onePumpAt: INJ === 'no_drop' ? null : 2700 });
ck('one SI pump from 45 min: no plateau, primary under 350 psig and within 80 psi of steam at 2 h 30 min', op.end.P < 350 && op.gapEnd < 80,
   op.end.P.toFixed(0) + ' psig, gap ' + op.gapEnd.toFixed(0) + ' psi, loop flow mean ' + op.flow.toFixed(1) + ' %', 'no_drop');

console.log('\nSMALL-BREAK LOCA: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
