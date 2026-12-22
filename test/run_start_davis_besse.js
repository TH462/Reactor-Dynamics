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

/* 2. THE ROUTE THE LIST DESCRIBES: STOP at 6 min 16 s (1977's), the block valve at 20 min, START when
 * the board's PRESSURIZER LEVEL tile first reads under 95, STOP when it reads 100 again (the tile since 2026-12-21, #856: the true
 * level crosses 95 % up to 14 min before the tile reads 94, MEASURED over 14 rides). `ride` returns each row's check-off time from the first event, and the plant. */
var FIXED_T = 7200;   // 2 h: before any seed's tile reads 94 (see the low check)
/* The same plant, ECCS started at FIXED_T whatever the tile reads: a copy of the ride's own save, so its cost is the dip
 * only. Returns the lowest pressure in the 30 min after. Never reads the tile (the board's filter belongs to the ride). */
function lowFrom(sv) {
  var f = new RD.SimulationService({ seed: 1 }), lo = 1e9; f.loadState(JSON.parse(JSON.stringify(sv))); f.attentionStops = false; f.timeAcceleration = 60;
  f.handleCommand({ action: 'set_hpi', active: true });
  for (var end = f.simTime + 1800; f.simTime < end;) lo = Math.min(lo, psig(f.advanceCycles(1).true_state));
  return lo;
}
function ride(seed, o) {
  var q = boot(seed); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {}, r = { minP: 1e9, maxL: 0, dip: 1e9, unc: 0, dmg: false, lifts: 0, peakAfter: 0, disc: null, tail: null, unc_at: null, deceive: null, heat10: null };
  q.timeAcceleration = o.accel || 60;
  var tile = null;
  function step(t1) { var sn = null; while (q.simTime < t1 - 1e-6) { sn = q.advanceCycles(1); tile = tileLevel(sn); } return sn || q.assembleSnapshot(); }
  var stopped = false, blocked = false, restart = null, stop2 = null, msiv = null, porv = null, scram = null;
  for (var t = 0; t <= o.end; t += 1) {
    if (!stopped && t >= 376) { q.handleCommand({ action: 'set_hpi', active: false }); stopped = true; }
    if (o.block && !blocked && t >= 1200) { q.handleCommand({ action: 'close_block_valve' }); blocked = true; }
    if (o.fixed && t === FIXED_T && restart === null) r.fixedLow = lowFrom(q.saveState());
    var z = step(t0 + t), ts = z.true_state, L = ts.pzr_level_pct;
    if (blocked && r.true95 == null && L < 95) r.true95 = t;
    if (blocked && restart === null && tile < 95) { q.handleCommand({ action: 'set_hpi', active: true }); restart = t; }
    if (restart !== null && stop2 === null && tile >= 100 && t > restart + 60) { q.handleCommand({ action: 'set_hpi', active: false }); stop2 = t; }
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
  r.chk = chk; r.restart = restart; r.stop2 = stop2; r.msiv = msiv; r.porv = porv; r.scram = scram; r.q = q;
  return r;
}
/* The rows' printed times, read back as plant seconds, and the window each must check off in (MEASURED both seeds:
 * 0:25, 0:59, 1:07, 3:35, 3:50, 6:20, 8:14, 12:05, 20:05, 23:17-23:41, then rows 10/11, tile-cued, at 127:11 / 132:11 and 142:56 / 148:02 at 60x, 2026-12-21). */
/* Read by the service's own parser (RD.startRowTime, text review 2026-12-15): a range checks anywhere in it. */
function offTime(row, c) { var w = RD.startRowTime(row[0]); if (!w || w.t == null) return false; var lo = w.kind === 'range' ? w.lo : w.t;
  /* A REGRESSION PIN FOR SEEDS 42 AND 7 AT 60x, NOT A PLANT LIMIT. A step cued on a reading (`~`) gets 7.5 %, not 5 % (#856, 2026-12-21):
   * the tile reaches 94 on a 2-point-an-hour drift. MEASURED tile-cued, 14 rides (seeds 42 7 1 99 2024 13 3 5 at 60x; 42 7 13 1 at 10x;
   * 42 7 at 1x): START 2 h 7 min - 2 h 24 min, STOP 2 h 23 min - 2 h 40 min; the band reads 2 h 5 min - 2 h 25 min and 2 h 19 min -
   * 2 h 41 min. The time is set by a declared, unsourced threshold (DESIGN_COMPANION 8.48), so another seed may land outside with
   * nothing wrong. The old plant's 1 h 56 min is outside it. */
  function tol(p) { return Math.max(45, (w.kind === 'cue' ? 0.075 : 0.05) * p); } return c < lo - tol(lo) || c > w.t + tol(w.t); }
[42, 7].forEach(function (seed) {
  var r = ride(seed, { end: 12000, block: true, stopAt: 600, fixed: true });
  var off = ROWS.map(function (row, i) { var c = r.chk[i]; return c == null ? 'row ' + i + ' never' : offTime(row, c) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] : null; }).filter(Boolean);
  ck('seed ' + seed + ': every row checks off within 45 s (or 5 %, 7.5 % for a step cued on level) of the time it prints', !off.length, off.join('; ') || ROWS.map(function (x, i) { return mmss(r.chk[i]); }).join(' '));
  ck('seed ' + seed + ': the order is 1977\'s: MSIV, then the relief valve, then the trip, then ECCS', r.msiv < r.porv && r.porv < r.scram && r.scram < r.chk[4], [r.msiv, r.porv, r.scram, r.chk[4]].join(' < '));
  ck('seed ' + seed + ': the water boils and pressurizer level reaches 100 %', r.minSub <= 0.28 && r.maxL >= 99.5, (r.minSub * 1.8).toFixed(1) + ' degF, ' + r.maxL.toFixed(1) + ' %');
  /* PRESSURE BEFORE THE RESTART: MEASURED 1,043 psig (7.29 MPa absolute) on all 14 rides, the hot legs' saturation pressure (row 9 prints
   * 1,060 psi absolute). 1977's 875 psig low (ML19322D924, CE p. 2) is its relief-valve blowdown, a different event from the dip below. */
  ck('seed ' + seed + ': pressure holds 1,000-1,100 psig until the restart', r.minP0 > 1000 && r.minP0 < 1100, r.minP0.toFixed(0) + ' psig');
  /* THE DIP COLD WATER MAKES, FROM A FIXED RESTART TIME (#856 critic round 1, M1). The route's own low follows the restart time, about
   * 1 psi for each 2 min, so a floor on it graded the seed's noise and went 880, 875, 870 as the restart moved. Here ECCS starts at 2 h
   * 0 min on a copy of the same ride, before any tile reads 94. MEASURED low, same 14 rides: 876-878 psig (6.14-6.15 MPa absolute),
   * against 866-875 on the route; the same 876-878 with the vapour threshold at 0.03 % or 0.32 % and the step at 0.01 or 0.04 s, which move the
   * restart minutes. INJECTIONS: INJECT=cold (ECCS water 30 degF, 16.7 degC, colder) 868-869, INJECT=hot (as much hotter) 885-887,
   * both red. The band is the midpoints between those: a regression pin on this plant's condensation, not a sourced limit.
   * The route's low is printed, not graded. */
  ck('seed ' + seed + ': ECCS restarted at a fixed 2 h takes pressure down to 873-882 psig', r.fixedLow != null && r.fixedLow > 873 && r.fixedLow < 882,
     (r.fixedLow == null ? 'the tile read 94 before 2 h' : r.fixedLow.toFixed(1) + ' psig') + '; on the route, restart at ' + mmss(r.restart) + ', ' + r.minP.toFixed(1));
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
     (r.q.assembleSnapshot().metadata.start_script.done || []).slice().sort(function (a, b) { return a - b; }).join() === '0,1,2,3,4,5,6,7,8,9,10,11', (r.q.assembleSnapshot().metadata.start_script.done || []).join());
  /* OVERDUE (owner 2026-12-15: "when the time is up for a step, turn that step yellow"): on the list's own route no row is
   * still unchecked at its due time (RD.startRowDue: the printed time plus 1 min or 10 %), so a player on pace sees no amber.
   * INJECTION, by hand: grace cut to 0 -> rows that check after their printed time (row 0 at 0:25) go red. */
  var lateRows = ROWS.map(function (row, i) { var due = RD.startRowDue(row); return due != null && !(r.chk[i] <= due) ? 'row ' + i + ' at ' + mmss(r.chk[i]) + ' due ' + mmss(due) : null; }).filter(Boolean);
  ck('seed ' + seed + ': on the list\'s route every row checks off before its due time', !lateRows.length, lateRows.join('; ') || 'dues ' + ROWS.map(function (x) { return mmss(RD.startRowDue(x)); }).join(' '));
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

/* 2c. "DROPS TO 99 %" MEANS IT STAYS (critic round 2; `share` since 2026-12-15): the row grades the tile's channel
 * (instruments.pzr_level, 99 when under 99.5) and needs it there for half of the last 2 min (`share: [0.5, 120]`; 80 % of 60 s until #856, see the row). His route (seed 4660, STOP 378.6 s, block valve 1109.3 s from boot): without
 * the hold it ticked 1 s after the block valve on a noise dip, with the tile reading 100 a third of 20-22 min. Asserted: the
 * tile read 99 for at least half of the 120 s before the tick. INJECTION (INJECT=no_hold): the share removed -> red. */
(function () {
  if (process.env.INJECT === 'no_hold') delete ROWS[9][3].done.share;
  var q = boot(4660); to(q, 7.9); q.handleCommand({ action: 'begin_start_script' }); q.timeAcceleration = 10;   /* 10x: one broadcast per plant-second, so the 1 s samples here are the rows' own instants (rows check every plant-second inside a longer broadcast since critic round 3) */
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, tick = null, hist = [];
  to(q, 378.6); q.handleCommand({ action: 'set_hpi', active: false }); to(q, 1109.3); q.handleCommand({ action: 'close_block_valve' });
  for (var t = Math.ceil(1109.3 - t0); t <= 1800 && tick === null; t++) {
    var z = to(q, t0 + t); hist.push(z.instruments.pzr_level);
    if ((z.metadata.start_script.done || []).indexOf(9) >= 0) tick = t;
  }
  var last = hist.slice(-121, -1), held = tick !== null && last.length === 120 && last.filter(function (x) { return x < 99.5; }).length >= 60;
  ck('his route: "PRESSURIZER LEVEL drops to 99 %" ticks only after the tile has read 99 for half of two minutes', held, 'tick ' + mmss(tick) + ', block valve ' + mmss(1109.3 - t0));
})();

/* 2c'. AND THE TILE READS 99 WHEN IT TICKS (layman pass 2026-12-15: it ticked with the tile on 100, inside the 20 % a share
 * allows). MEASURED without the share's now-term, STOP 6:00, block valve 20:00, seeds 1-24 at 10x: seed 13 ticked 23:19 with the
 * level at 99.55 % (tile 100), 23 seeds under 99.5 (at 60x, before rows were checked every plant-second: seeds 2 and 12).
 * INJECTION, by hand 2026-12-15: `ok && ` dropped from the share line in layers/simulation_service.js -> red. */
(function () {
  var q = boot(13); to(q, 2); q.handleCommand({ action: 'begin_start_script' }); q.timeAcceleration = 10;   /* 10x: the reading at the tick is the tick's own */
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, tick = null, lvl = null;
  to(q, t0 + 360); q.handleCommand({ action: 'set_hpi', active: false }); to(q, t0 + 1200); q.handleCommand({ action: 'close_block_valve' });
  for (var t = 1201; t <= 1800 && tick === null; t++) {
    var z = to(q, t0 + t);
    if ((z.metadata.start_script.done || []).indexOf(9) >= 0) { tick = t; lvl = z.instruments.pzr_level; }
  }
  ck('seed 13: the tile reads 99 at the moment "drops to 99 %" ticks', tick !== null && lvl < 99.5, 'tick ' + mmss(tick) + ', level ' + (lvl == null ? '-' : lvl.toFixed(2)) + ' %');
})();

/* 2d. THE CLOCK SPEED DOES NOT MOVE THE LEVEL ROW (critic, 2026-12-15): STOP at 6:00 and the block valve at 20:00, the
 * list's printed route, ridden at 1x and at 60x (seed 42). With the old 60 s `hold` the row ticked 31:01 at 1x and 25:29
 * at 60x (the hold restarts on every noise crossing, and 1x checks more often). Asserted: both inside the printed
 * 23–25 min (give or take 45 s) and within a minute of each other. INJECTIONS: INJECT=hold_back, `share` swapped back for `hold: 60` -> red; INJECT=share_80, the
 * share #856 outgrew ([0.8, 60]) -> red, 23:37 at 1x against 25:53 at 60x. */
(function () {
  if (process.env.INJECT === 'hold_back') { delete ROWS[9][3].done.share; ROWS[9][3].done.hold = 60; }
  if (process.env.INJECT === 'share_80') ROWS[9][3].done.share = [0.8, 60];
  var w = RD.startRowTime(ROWS[9][0]), at = {};
  [1, 60].forEach(function (acc) {
    var q = boot(42); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
    var t0 = q.assembleSnapshot().metadata.start_script.starts_at; q.timeAcceleration = acc;
    to(q, t0 + 360); q.handleCommand({ action: 'set_hpi', active: false });
    to(q, t0 + 1200); q.handleCommand({ action: 'close_block_valve' });
    for (var t = 1200; t <= 2400 && at[acc] == null; t++) if ((to(q, t0 + t).metadata.start_script.done || []).indexOf(9) >= 0) at[acc] = t;
  });
  ck('STOP at 6:00, block valve at 20:00: the level row ticks inside its printed ' + ROWS[9][0] + ' at 1x and at 60x, within a minute of each other',
     at[1] != null && at[60] != null && [at[1], at[60]].every(function (c) { return c >= w.lo - 45 && c <= w.t + 45; }) && Math.abs(at[1] - at[60]) <= 60,
     '1x ' + mmss(at[1]) + ', 60x ' + mmss(at[60]));
})();

/* 3. DUNN'S POINT: the same start with the block valve never closed and ECCS left stopped. MEASURED seed 42: pressurizer
 * level reads 100 % to 2 h 50 min while the water in the system falls to 24 %; the core starts to uncover at
 * 3 h 9 min (now 2 h 33 min, below); a third of it is dry by 6 h, cladding 890 degF (477 degC), the fuel still undamaged.
 * RE-MEASURED 2026-12-21 (#947): uncovers at 2 h 35 min; after #856, 2 h 33 min (153:11-153:23, seeds 42 / 7 / 1 / 13). ADJUDICATED (HR10): the pumps still run, and a driven core now
 * uncovers when its froth dries out (pwr2_fuel `dryout_quality`) rather than only once the loop stalls; the old 3 h 9 min
 * was the stall. The window's floor moves from 2 h 45 min to the 2 h 30 min deception reading it follows: the claim is
 * "the pressurizer reads full, THEN the core uncovers", and that order holds. */
var wi = ride(42, { end: 12000, block: false });
ck('never closing the block valve: at 2 h 30 min the pressurizer reads full while the system holds under 35 % of its water', wi.deceive.L >= 99 && wi.deceive.inv < 35, wi.deceive.L.toFixed(1) + ' %, ' + wi.deceive.inv.toFixed(1) + ' %');
ck('and the core uncovers after that reading, before 3 h 30 min', wi.unc_at !== null && wi.unc_at > 9000 && wi.unc_at < 12600, mmss(wi.unc_at));

console.log('\nDAVIS-BESSE: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
