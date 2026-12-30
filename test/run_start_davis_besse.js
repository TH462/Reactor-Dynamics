/* run_start_davis_besse.js — the "Davis-Besse, 1977" free-play start, FULL STACK (service + control layer +
 * instructor + the shipped engine). What it gates: the lineup, a plant that holds still until the press, the
 * scripted sequence, the list's rows checking off at the times they print on the route they describe (seeds 42
 * and 7), the core kept covered on that route, and Dunn's point on the route that never closes the block valve.
 * The press/countdown/Rewind/save machinery is shared with Three Mile Island and gated by run_start_tmi2.js.
 * The list in the page is verify_start_davis_besse.js's. Run: node test/run_start_davis_besse.js */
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
['scenarios/start_tmi2.js', 'scenarios/start_davis_besse.js'].forEach(function (f) { require(path.join(ROOT, f)); });
/* THE BOARD'S OWN LEVEL TILE (#856 critic round 1, M3). The list says "when PRESSURIZER LEVEL is below 95 %" and the player
 * has only the tile: the transmitter, damped 2.5 s, drawn whole. So the route is driven through the shipped driver
 * (RD.PwrBoardDriver.compProps, the call the board makes), not a copy of its filter; the last step is the panel's own
 * Math.round (comp_indicator_panel.js), good only at 0 decimals, checked at boot. A DOM stub just enough for load, as
 * run_start_sbloca. The filter is one per page and steps on each broadcast, so every broadcast must be read (`ride`). */
(function () { function el() { return { style: {}, classList: { add: function () {}, remove: function () {}, toggle: function () {} },
  setAttribute: function () {}, removeAttribute: function () {}, appendChild: function () {}, removeChild: function () {},
  addEventListener: function () {}, remove: function () {} }; }
  if (!global.document) global.document = { createElement: el, createElementNS: el, getElementById: function () { return null; },
    querySelector: function () { return null; }, querySelectorAll: function () { return []; },
    addEventListener: function () {}, removeEventListener: function () {}, body: el(), head: el() }; })();
require(path.join(ROOT, 'ui', 'diagram', 'board', 'pwr_board_data.js'));
require(path.join(ROOT, 'ui', 'diagram', 'board', 'pwr_board_wiring.js'));
function tileProps(z) { return globalThis.RD.PwrBoardDriver.compProps({ id: 'ims2immon9z' }, z); }
function tileLevel(z) { return Math.round(tileProps(z).value); }
function tileSub(z) { return Math.round(globalThis.RD.PwrBoardDriver.compProps({ id: 'ims2immxl2s' }, z).value); }   // the SUBCOOLING MARGIN tile, degF
var RD = globalThis.RD;
var IC = 'davis_besse', DEF = RD.FREE_PLAY_STARTS.davis_besse, pass = 0, fail = 0;
function ck(name, ok, note) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '')); }
function boot(seed) { var s = new RD.SimulationService({ seed: seed || 42 }); s.selectPlant('pwr2', IC, null); s.attentionStops = false; return s; }
function to(s, t) { var sn = null; while (s.simTime < t - 1e-6) sn = s.advanceCycles(1); return sn || s.assembleSnapshot(); }
function ids(s) { return s.layer.getActiveFailures().map(function (f) { return f.id; }).sort().join(); }
function psig(ts) { return ts.pressure_mpa * 145.038 - 14.7; }
function mmss(t) { return t == null ? 'never' : Math.floor(t / 60) + ':' + ('0' + Math.round(t % 60)).slice(-2); }
var ROWS = []; DEF.list.parts.forEach(function (p) { p.rows.forEach(function (r) { ROWS.push(r); }); });

/* 1. THE LINEUP, AND A PLANT THAT WAITS. MEASURED seeds 42 and 7, 10-60 min after the boot: 9.52-9.56 % power,
 * Tavg 550.2-550.4 degF (287.9-288.0 degC), 2,215-2,233 psig (15.37-15.50 MPa absolute), only TURBINE TRIP standing. */
/* INJECT=cold / hot: ECCS water 30 degF (16.7 degC) colder / hotter, for the low check in section 2. */
if (process.env.INJECT === 'cold') RD.pwr2.eccs.ECCS.rwst_temp_c -= 30 / 1.8;
if (process.env.INJECT === 'hot') RD.pwr2.eccs.ECCS.rwst_temp_c += 30 / 1.8;
var s = boot(), sn = to(s, 0.1);
ck('the level tile draws whole numbers, as tileLevel rounds it', tileProps(sn).decimals === 0, 'decimals ' + tileProps(sn).decimals);
ck('boots with the stuck relief valve and its stuck lamp selected, and nothing else', ids(s) === 'porv_indicator_stuck_closed,stuck_porv_open', ids(s));
ck('boots with the turbine off line and the generator at 0 MWe, at 9.6 % power', sn.true_state.turbine_tripped === true && sn.true_state.mwe_output === 0 && Math.abs(sn.true_state.power_pct - 9.6) < 0.2,
   sn.true_state.power_pct.toFixed(2) + ' %');
s.timeAcceleration = 60;
var lo = { p: 1e9, t: 1e9, P: 1e9 }, hi = { p: 0, t: 0, P: 0 }, al = {}, dump = 1e9;
while (s.simTime < 3600) {
  sn = s.advanceCycles(1); var w = sn.true_state;
  sn.alarms.forEach(function (a) { if (a.state !== 'clear') al[a.id] = 1; });
  if (s.simTime < 600) continue;
  lo.p = Math.min(lo.p, w.power_pct); hi.p = Math.max(hi.p, w.power_pct); lo.t = Math.min(lo.t, w.tavg_c); hi.t = Math.max(hi.t, w.tavg_c);
  lo.P = Math.min(lo.P, psig(w)); hi.P = Math.max(hi.P, psig(w)); dump = Math.min(dump, w.steam_dump_valve_pct);
}
ck('from 10 min to an hour the dumps carry the steam and the plant holds: power 9.3-9.8 %, Tavg within 1 degF, pressure within 50 psi, only the turbine alarm',
   lo.p > 9.3 && hi.p < 9.8 && (hi.t - lo.t) * 1.8 < 1 && hi.P - lo.P < 50 && dump > 5 && Object.keys(al).join() === 'turbine_trip' && !sn.rps_state.scrammed,
   lo.p.toFixed(2) + '-' + hi.p.toFixed(2) + ' %, ' + ((hi.t - lo.t) * 1.8).toFixed(2) + ' degF, ' + lo.P.toFixed(0) + '-' + hi.P.toFixed(0) + ' psig, dumps >= ' + dump.toFixed(1) + ' %, ' + Object.keys(al));
ck('and the incident does not start on its own', sn.metadata.start_script.fired === 0 && ids(s) === 'porv_indicator_stuck_closed,stuck_porv_open');

/* 2. THE ROUTE THE LIST DESCRIBES: STOP at 6 min 16 s (1977's), the block valve at 20 min, START at 25 min on a SUBCOOLING
 * MARGIN that still reads near 0, STOP when the board's PRESSURIZER LEVEL tile reads 100 again. Until 2026-12-23 START waited for a
 * level under 95 %; see the restart row in the scenario. `ride` returns each row's check-off time from the first event, and the
 * plant. `o.block` / `o.start`: seconds of the block valve and of START (null: never). `o.loss`: times the
 * pressurizer's heat loss (#855), whose size is unverified. */
if (process.env.INJECT === 'level_cue') {   // the cue before 2026-12-23: level under 99.5 %, then START
  ROWS[9][3].done = { ch: 'instr', p: 'pzr_level', max: 95, hold: 60, after: 'full', and: { p: 'block_valve_open', v: false } };
}
if (process.env.INJECT === 'no_margin') delete ROWS[11][3].done.and;
if (process.env.INJECT === 'old_stop') { ROWS[11][3].done.and = { p: 'subcooling_c', min: 5.6 }; delete ROWS[11][3].cue; }   // the row as it was in 1.12.3-rc1
var AMB = RD.pwr2.pressurizer.AMBIENT, UA0 = AMB.UA_kW_per_K;
function ride(seed, o) {
  var q = boot(seed); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  AMB.UA_kW_per_K = UA0 * (o.loss == null ? 1 : o.loss);
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {}, r = { minP: 1e9, maxL: 0, dip: 1e9, unc: 0, dmg: false, lifts: 0, peakAfter: 0, disc: null, tail: null, unc_at: null, deceive: null, heat10: null };
  q.timeAcceleration = o.accel || 60;
  var tile = null, sub = null;
  function step(t1) { var sn = null; while (q.simTime < t1 - 1e-6) { sn = q.advanceCycles(1); tile = tileLevel(sn); sub = tileSub(sn); } return sn || q.assembleSnapshot(); }
  var stopped = false, blocked = false, restart = null, stop2 = null, msiv = null, porv = null, scram = null;
  for (var t = 0; t <= o.end; t += 1) {
    if (!stopped && t >= 376) { q.handleCommand({ action: 'set_hpi', active: false }); stopped = true; }
    if (o.block && !blocked && t >= o.block) { q.handleCommand({ action: 'close_block_valve' }); blocked = true; }
    var z = step(t0 + t), ts = z.true_state, L = ts.pzr_level_pct;
    if (blocked && restart === null && t > o.block + 60) r.subTile = Math.max(r.subTile == null ? -1 : r.subTile, Math.abs(sub));
    if (o.start && restart === null && t >= o.start) { q.handleCommand({ action: 'set_hpi', active: true }); restart = t; }
    if (o.until && restart !== null && t > restart + 60 && o.until(q.assembleSnapshot())) break;
    if (!o.noStop && restart !== null && stop2 === null && tile >= 100 && t > restart + 60) { q.handleCommand({ action: 'set_hpi', active: false }); stop2 = t; }
    if (stop2 !== null && !r.heat && t >= stop2 + 20) { r.heat = t; if (process.env.INJECT !== 'no_heat') q.handleCommand({ action: 'set_heater', auto: true }); }
    (z.metadata.start_script.done || []).forEach(function (i) { if (chk[i] == null) chk[i] = t; });
    if (msiv === null && !ts.msiv_open) msiv = t;
    if (porv === null && ts.porv_open) porv = t;
    if (scram === null && ts.scrammed) scram = t;
    if (r.disc === null && ts.prt_disc_ruptured) r.disc = t;
    if (r.tail === null && ts.porv_tailpipe_temp_c >= 93.33) r.tail = t;   // 200 degF, 1977's alarm
    if (t === 600) r.heat10 = ts.core_heat_pct;
    if (r.unc_at === null && ts.core_uncovered_frac > 0.001) r.unc_at = t;
    if (t === 9000) r.deceive = { L: L, inv: ts.core_inventory_pct };
    r.minP = Math.min(r.minP, psig(ts)); if (restart === null) r.minP0 = Math.min(r.minP0 == null ? 1e9 : r.minP0, psig(ts)); r.maxL = Math.max(r.maxL, L); r.unc = Math.max(r.unc, ts.core_uncovered_frac); r.dmg = r.dmg || ts.fuel_damaged;
    if (restart !== null && stop2 === null) r.dip = Math.min(r.dip, L);
    if (restart !== null) r.peakAfter = Math.max(r.peakAfter, psig(ts));
    if (o.stopAt && stop2 !== null && t >= stop2 + o.stopAt) break;
    r.minSub = Math.min(r.minSub == null ? 1e9 : r.minSub, ts.subcooling_c);
    r.lifts = z.instruments.safety_lift_count;
  }
  AMB.UA_kW_per_K = UA0;
  r.chk = chk; r.restart = restart; r.stop2 = stop2; r.msiv = msiv; r.porv = porv; r.scram = scram; r.q = q;
  return r;
}
/* The rows' printed times, read back as plant seconds, and the window each must check off in. MEASURED 2026-12-23, seeds 42 / 7 / 1 / 3:
 * boil 9:11-9:14, 100 % 14:59-15:02, STOP 36:35-36:38 (42 / 7, with the heat loss, #855).
 * Read by the service's own parser (RD.startRowTime, text review 2026-12-15): a range checks anywhere in it. */
function offTime(row, c) { var w = RD.startRowTime(row[0]); if (!w || w.t == null) return false; var lo = w.kind === 'range' ? w.lo : w.t;
  function tol(p) { return Math.max(45, 0.05 * p); } return c < lo - tol(lo) || c > w.t + tol(w.t); }
[42, 7].forEach(function (seed) {
  var r = ride(seed, { end: 4500, block: 1200, start: 1500, stopAt: 600 });
  var off = ROWS.map(function (row, i) { var c = r.chk[i]; return c == null ? 'row ' + i + ' never' : offTime(row, c) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] : null; }).filter(Boolean);
  ck('seed ' + seed + ': every row checks off within 45 s (or 5 %) of the time it prints', !off.length, off.join('; ') || ROWS.map(function (x, i) { return mmss(r.chk[i]); }).join(' '));
  ck('seed ' + seed + ': the order is 1977\'s: MSIV, then the relief valve, then the trip, then ECCS', r.msiv < r.porv && r.porv < r.scram && r.scram < r.chk[4], [r.msiv, r.porv, r.scram, r.chk[4]].join(' < '));
  ck('seed ' + seed + ': the water boils and pressurizer level reaches 100 %', r.minSub <= 0.28 && r.maxL >= 99.5, (r.minSub * 1.8).toFixed(1) + ' degF, ' + r.maxL.toFixed(1) + ' %');
  /* PRESSURE BEFORE THE RESTART: MEASURED 1,043 psig (7.29 MPa absolute) on all 14 rides, the hot legs' saturation pressure (row 9 prints
   * 1,060 psi absolute until 2026-12-23). 1977's 875 psig low (ML19322D924, CE p. 2) is its relief-valve blowdown, a different event from the dip below. */
  ck('seed ' + seed + ': pressure holds 1,000-1,100 psig until the restart', r.minP0 > 1000 && r.minP0 < 1100, r.minP0.toFixed(0) + ' psig');
  ck('seed ' + seed + ': the SUBCOOLING MARGIN tile reads 0 or 1 from a minute after the block valve until START', r.subTile <= 1, r.subTile + ' degF');
  /* THE DIP COLD WATER MAKES. START is on the clock now, so this is the route's own low (from 2026-12-21 it was taken from a copy
   * started at a fixed 2 h, because the level cue moved START). MEASURED 928-929 psig (6.50 MPa absolute), seeds 42 and 7 (932 before the vessel lost heat, #855); INJECT=cold (ECCS water 30 degF, 16.7 degC, colder) 922.6-923.4, INJECT=hot 933.8-934.4, both red.
   * #976 (2026-12-28): 929.8 / 930.4 with the hot vessel head at its final 0.13 % and 0.65 %. A regression pin on this plant's condensation,
   * not a sourced limit. */
  ck('seed ' + seed + ': the restarted ECCS takes pressure down to 925.5-931.5 psig', r.minP > 925.5 && r.minP < 931.5, r.minP.toFixed(1) + ' psig');
  // MEASURED 12:59 at 60x, 13:04 at 1x and 10x, 2026-12-21 (13:02 on 12-18, was written 12:53) against 1977's ~5-6 min (unchanged by the automatic PRT spray, 2026-12-18: SFAS/SI at ~3.8 min isolates
  // it before PRT HI TEMP, as in 1977 -- TECo ML19322C362 "quench tank cooling being isolated by the SFAS actuation"); tailpipe 200 degF at 1:08 against 1977's alarm at 1:35
  ck('seed ' + seed + ': the relief tank disc bursts by 15 min and the tailpipe passes 200 degF within 30 s of the valve opening', r.disc !== null && r.disc < 900 && r.tail - r.porv < 30, mmss(r.disc) + ', ' + mmss(r.tail));
  ck('seed ' + seed + ': the restarted ECCS first collapses the level under 60 %, then refills it, with no safety lift and under 2,000 psig', r.dip < 60 && r.stop2 !== null && r.lifts === 0 && r.peakAfter < 2000,
     'dip ' + r.dip.toFixed(1) + ' %, STOP at ' + mmss(r.stop2) + ', peak ' + r.peakAfter.toFixed(0) + ' psig, lifts ' + r.lifts);
  ck('seed ' + seed + ': the core never uncovers and the fuel is undamaged', r.unc === 0 && !r.dmg, r.unc.toFixed(4));
  /* OWNER 2026-12-15 ("After the last step and the pzr filled again, the "when level falls below..." step became white
   * again."): the second STOP is the list reversing the live START row, so that row stays checked (simulation_service.js
   * _checkStartRows `reversed`). This check asserted the opposite before. INJECTION, by hand 2026-12-15: `reversed` made
   * to return false -> done is 0-9,11 and this goes red. */
  ck('seed ' + seed + ': at the end every row is checked, the restart row too: the second STOP does not un-check it',
     (r.q.assembleSnapshot().metadata.start_script.done || []).slice().sort(function (a, b) { return a - b; }).join() === '0,1,2,3,4,5,6,7,8,9,10,11,12', (r.q.assembleSnapshot().metadata.start_script.done || []).join());
  /* OVERDUE (owner 2026-12-15: "when the time is up for a step, turn that step yellow"): on the list's own route no row is
   * still unchecked at its due time (RD.startRowDue: the printed time plus 1 min or 10 %), so a player on pace sees no amber.
   * INJECTION, by hand: grace cut to 0 -> rows that check after their printed time (row 0 at 0:25) go red. */
  var lateRows = ROWS.map(function (row, i) { var due = RD.startRowDue(row); return due != null && !(r.chk[i] <= due) ? 'row ' + i + ' at ' + mmss(r.chk[i]) + ' due ' + mmss(due) : null; }).filter(Boolean);
  ck('seed ' + seed + ': on the list\'s route every row checks off before its due time', !lateRows.length, lateRows.join('; ') || 'dues ' + ROWS.map(function (x) { return mmss(RD.startRowDue(x)); }).join(' '));
  /* THE END IS AN END (review of 1.12.3, 2026-12-30): the list ended at the STOP, and 39 min later the loop boiled and the coolant pump cavitated, for the heaters stayed shed. Ridden three hours past the last step. INJECTION: INJECT=no_heat, AUTO not pressed -> red. */
  if (seed === 42) (function () {
    var q = r.q, t1 = q.simTime, low = 1e9, cav = false, unc = 0, z, L0 = q.assembleSnapshot().instruments.safety_lift_count;
    for (var u = 30; u <= 10800; u += 30) { z = to(q, t1 + u); low = Math.min(low, z.instruments.subcooling_margin * 1.8); cav = cav || !!z.true_state.rcp_cavitating; unc = Math.max(unc, z.true_state.core_uncovered_frac); }
    var p = z.true_state.pressure_mpa * 145.038, v = RD.startVerdict(DEF.list, z.true_state, z.instruments, z.metadata.start_script.done) || '';
    ck('three hours past the last step the plant is as the closing line says: never at boiling, the pump runs smoothly, pressure back at 2,200-2,300 psi', low > 15 && !cav && z.true_state.pump_running && unc === 0 && z.instruments.safety_lift_count === L0 && p > 2200 && p < 2300 && /heaters now bring the pressure back/.test(v),
       'lowest margin ' + low.toFixed(1) + ' degF, ' + p.toFixed(0) + ' psi' + (cav ? ', CAVITATED' : ''));
  })();
  if (seed === 42) ck('decay heat 10 min after the trip is under 0.3 % of rated', r.heat10 < 0.3, r.heat10.toFixed(3) + ' %');
});

/* 2b. THE ROWS MEAN WHAT THEY SAY (critic round 1, L6): `after` is any-of, so the block valve is an `and` term. A player who
 * never presses STOP and shuts the block valve at 5 min, before level ever went off scale: neither "level comes back on
 * scale" (row 9) nor the ECCS restart (row 10) may tick. INJECTION: the old `after: 'block'` / `after: ['stop', 'block']`
 * -> both rows tick by 6 min 40 s (ECCS has run since 3:50, level is 35 %) and this goes red. */
(function () {
  var q = boot(); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at; q.timeAcceleration = 60;
  to(q, t0 + 300); q.handleCommand({ action: 'close_block_valve' }); var z = to(q, t0 + 400), d = z.metadata.start_script.done || [];
  ck('no STOP and the block valve shut at 5 min, before level went off scale: the back-on-scale and restart rows stay unchecked',
     d.indexOf(9) < 0 && d.indexOf(10) < 0 && d.indexOf(8) >= 0 && z.true_state.eccs_pumps_running && z.true_state.pzr_level_pct < 99, d.slice().sort(function (a, b) { return a - b; }).join());
})();

/* 2c. THE CUES HOLD FOR A LATE PLAYER AND FOR ANY SIZE OF HEAT LOSS (2026-12-23). The block valve at 17, 25 and 40 min, START 5 min
 * after it; at 40, with no heat lost to the room and with twice the plant's (#855, its size is UNVERIFIED). Asserted: the margin tile reads 0 or 1 from a minute after the valve until
 * START, the "still boils" row checks within 90 s of the valve, level dips and comes back, and every row ends checked.
 * This replaces three checks of the old level row (2c, 2c', 2d: the tile really reads 99 when "drops to 99 %" ticks, at any clock
 * speed); their purpose, a cue the player can see on the board, is the first assertion here. INJECTION: INJECT=level_cue, the row
 * graded on a level under 95 % again -> red. */
[[1020, 1], [1500, 1], [2400, 0], [2400, 2]].forEach(function (c) {
  var r = ride(42, { end: c[0] + 2400, block: c[0], start: c[0] + 300, stopAt: 30, loss: c[1] });
  var d = (r.q.assembleSnapshot().metadata.start_script.done || []).length;
  ck('block valve at ' + c[0] / 60 + ' min, ' + c[1] + ' times the heat loss: the margin reads 0 or 1 until START, and every row checks',
     r.subTile <= 1 && r.chk[9] != null && r.chk[9] - c[0] <= 90 && r.stop2 !== null && r.dip < 60 && r.lifts === 0 && r.unc === 0 && d === 13,
     'margin ' + r.subTile + ' degF, row 9 at ' + mmss(r.chk[9]) + ', dip ' + r.dip.toFixed(0) + ' %, STOP at ' + mmss(r.stop2) + ', ' + d + ' rows');
});

/* 2d. STOP PRESSED BEFORE THE DIP DOES NOT END THE LIST. Level still reads near 100 % for the first seconds after START, so a player can press STOP on
 * it at once. The last row stays open (its margin term) and the START row opens again. INJECTION: INJECT=no_margin -> red. */
(function () {
  var r = ride(42, { end: 1500, block: 1200, start: 1500 }), q = r.q, t = q.simTime;
  to(q, t + 5); q.handleCommand({ action: 'set_hpi', active: false });
  var d = to(q, t + 65).metadata.start_script.done || [];
  ck('STOP pressed seconds after START: the last row stays open, and the START row opens again', d.indexOf(11) < 0 && d.indexOf(10) < 0 && d.indexOf(9) >= 0, d.join());
})();

/* 2e. THE LAST STOP COUNTS ONLY AT THE TWO READINGS THE STEP NAMES (review of 1.12.3-rc1: pressed at 33 min, at 72 % and 19 degF, it ticked, and the loop boiled again within the hour). The route's own STOP, with the tile back at
 * 100 %, ticks on eight seeds and finds the card lit. INJECTION: INJECT=old_stop -> red. */
function lit2(z) { return [].concat(ROWS[11][3].cue || []).every(function (c) { return RD.startCondMet(c, z.true_state, z.instruments); }); }
(function () {
  /* The rows after a STOP by hand: 12, the heater row is still the player's. */
  var r = ride(42, { end: 1980, block: 1200, start: 1500 }), q = r.q, z = q.assembleSnapshot(), l = tileLevel(z), u = tileSub(z), on = lit2(z);
  q.handleCommand({ action: 'set_hpi', active: false });
  var d = to(q, q.simTime + 60).metadata.start_script.done || [];
  ck('STOP at 33 min, before the level is back: its card is dark, it does not tick, and the START row opens again', l < 98 && u < 30 && !on && d.indexOf(11) < 0 && d.indexOf(10) < 0, l + ' %, ' + u + ' degF, card ' + (on ? 'lit' : 'dark') + ', ' + d.join());
  q.handleCommand({ action: 'set_hpi', active: true }); var t0 = q.simTime, took = null; z = to(q, t0 + 60);
  while (took === null && q.simTime < t0 + 2400) { z = to(q, q.simTime + 5); if (lit2(z) && tileLevel(z) >= 100) { q.handleCommand({ action: 'set_hpi', active: false }); took = q.simTime - t0; } }
  d = to(q, q.simTime + 30).metadata.start_script.done || [];
  ck('...and START, then STOP at the two readings, checks it all the same', took !== null && d.length === 12, took + ' s after START, ' + d.length + ' rows');
})();
(function () {
  var out = [1, 2, 3, 5, 13, 42, 7, 4660].map(function (seed) {
    var r = ride(seed, { end: 3000, block: 1200, start: 1500, stopAt: 1 }), z = r.q.assembleSnapshot(), on = lit2(z), d = to(r.q, r.q.simTime + 30).metadata.start_script.done || [];
    return { ok: r.stop2 !== null && on && d.length === 12, t: seed + ': ' + mmss(r.stop2) + ' ' + tileLevel(z) + ' % ' + tileSub(z) + ' degF' + (on ? '' : ' DARK') + ' ' + d.length };
  });
  ck('the listed route on eight seeds: at the STOP the card is lit and the row ticks', out.every(function (x) { return x.ok; }), out.map(function (x) { return x.t; }).join('; '));
})();

/* 2f. A NOISY LEVEL GAUGE DOES NOT LOSE THE LAST STOP (review of 1.12.3: seeds 17 and 71 pressed at 100 % and 34 degF, no tick, and START opened again). At the lit card the gauge's next reading may be 2 points down (97.9 %, seed 46). The list is given
 * the STOP with the gauge at 97 and at 90 %: it counts, it does not. INJECTION: INJECT=tight_level, the limit at 98.5 % -> red. */
(function () {
  if (process.env.INJECT === 'tight_level') ROWS[11][3].done.and[0].min = 98.5;
  var q = ride(42, { end: 3000, block: 1200, start: 1500, noStop: true, until: function (z) { return lit2(z); } }).q, z = q.assembleSnapshot(), keep = q.startScript.done.slice();
  var at = function (l) { q.startScript.done = keep.slice(); q._checkStartRows(Object.assign({}, z.true_state, { eccs_pumps_running: false }), Object.assign({}, z.instruments, { pzr_level: l }), q.simTime); return q.startScript.done.indexOf(11) >= 0; };
  ck('STOP with the level gauge 3 points down from full counts, at 90 % it does not', keep.length === 11 && at(97) && !at(90), keep.length + ' rows before');
})();

/* THE STOP ROW LIGHTS WHEN STOP WORKS (gauntlet, 1.12.0-rc5: it lit at 4.0 min, and STOP was refused for 58 s more). `lit_when` on the row reads `eccs_stop_ready`; STOP is pressed
 * every second from the start of injection. INJECTION: INJECT=no_wait drops the condition -> red. */
(function () {
  var q = boot(42), row = ROWS[5][3], lit = null, si = null, took = null; to(q, 2); q.handleCommand({ action: 'begin_start_script' }); q.timeAcceleration = 1;
  if (process.env.INJECT === 'no_wait') delete row.lit_when;
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at; q.timeAcceleration = 10;
  for (var t = 0; t <= 330 && took === null; t += 1) {
    while (q.simTime < t0 + t - 1e-6) q.advanceCycles(1); var z = q.assembleSnapshot(); if (!z.true_state.eccs_pumps_running) continue; if (si === null) si = t;
    var on = !row.lit_when || RD.startCondMet(row.lit_when, z.true_state, z.instruments, z.control_state); if (on && lit === null) lit = t;
    if (q.handleCommand({ action: 'set_hpi', active: false }).type !== 'blocked') took = t;
  }
  ck('the STOP row lights in the second in which STOP is first accepted, a minute after injection starts', took !== null && lit === took && took - si > 50 && took < 360, 'injection ' + mmss(si) + ', lit ' + mmss(lit) + ', accepted ' + mmss(took));
})();

/* 3. DUNN'S POINT: the same start with the block valve never closed and ECCS left stopped. MEASURED seed 42: pressurizer
 * level reads 100 % to 2 h 50 min while the water in the system falls to 24 %; the core starts to uncover at
 * 3 h 9 min (now 2 h 33 min, below); a third of it is dry by 6 h, cladding 890 degF (477 degC), the fuel still undamaged.
 * RE-MEASURED 2026-12-21 (#947): uncovers at 2 h 35 min; after #856, 2 h 33 min (153:11-153:23, seeds 42 / 7 / 1 / 13). ADJUDICATED (HR10): the pumps still run, and a driven core now
 * uncovers when its froth dries out (pwr2_fuel `dryout_quality`) rather than only once the loop stalls; the old 3 h 9 min
 * was the stall. The window's floor moves from 2 h 45 min to the 2 h 30 min deception reading it follows: the claim is
 * "the pressurizer reads full, THEN the core uncovers", and that order holds. */
var wi = ride(42, { end: 12000 });
ck('never closing the block valve: at 2 h 30 min the pressurizer reads full while the system holds under 35 % of its water', wi.deceive.L >= 99 && wi.deceive.inv < 35, wi.deceive.L.toFixed(1) + ' %, ' + wi.deceive.inv.toFixed(1) + ' %');
ck('and the core uncovers after that reading, before 3 h 30 min', wi.unc_at !== null && wi.unc_at > 9000 && wi.unc_at < 12600, mmss(wi.unc_at));

console.log('\nDAVIS-BESSE: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
