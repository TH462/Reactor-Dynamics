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
var s = boot(), sn = to(s, 0.1);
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

/* 2. THE ROUTE THE LIST DESCRIBES: STOP at 6 min 16 s (1977's), the block valve at 20 min, START once level is below
 * 95 %, STOP when it is back at 100 %. `ride` returns each row's check-off time from the first event, and the plant. */
function ride(seed, o) {
  var q = boot(seed); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {}, r = { minP: 1e9, maxL: 0, dip: 1e9, unc: 0, dmg: false, lifts: 0, peakAfter: 0, disc: null, tail: null, unc_at: null, deceive: null, heat10: null };
  q.timeAcceleration = 60;
  var stopped = false, blocked = false, restart = null, stop2 = null, msiv = null, porv = null, scram = null;
  for (var t = 0; t <= o.end; t += 1) {
    if (!stopped && t >= 376) { q.handleCommand({ action: 'set_hpi', active: false }); stopped = true; }
    if (o.block && !blocked && t >= 1200) { q.handleCommand({ action: 'close_block_valve' }); blocked = true; }
    var z = to(q, t0 + t), ts = z.true_state, L = ts.pzr_level_pct;
    if (blocked && restart === null && L < 95) { q.handleCommand({ action: 'set_hpi', active: true }); restart = t; }
    if (restart !== null && stop2 === null && L >= 99.9 && t > restart + 60) { q.handleCommand({ action: 'set_hpi', active: false }); stop2 = t; }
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
 * 0:25, 0:59, 1:07, 3:35, 3:50, 6:20, 8:14, 12:05, 20:05, 23:17-23:41, then rows 10/11 at 123:05-128:53 and 138:38-144:38 at 60x since #856, 2026-12-21). */
/* Read by the service's own parser (RD.startRowTime, text review 2026-12-15): a range checks anywhere in it. */
function offTime(row, c) { var w = RD.startRowTime(row[0]); if (!w || w.t == null) return false; var lo = w.kind === 'range' ? w.lo : w.t;
  /* A step cued on a reading (`~`) gets 7.5 %, not 5 % (#856, 2026-12-21): level crosses 95 % on a 2-point-an-hour drift, MEASURED
   * 2 h 3 min - 2 h 19 min over seeds 42 7 1 99 2024 at 1x / 10x / 60x, wider than 5 % either side of any one time. The old plant's
   * 1 h 56 min (seed 42) is still outside it. */
  function tol(p) { return Math.max(45, (w.kind === 'cue' ? 0.075 : 0.05) * p); } return c < lo - tol(lo) || c > w.t + tol(w.t); }
[42, 7].forEach(function (seed) {
  var r = ride(seed, { end: 9000, block: true, stopAt: 600 });
  var off = ROWS.map(function (row, i) { var c = r.chk[i]; return c == null ? 'row ' + i + ' never' : offTime(row, c) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] : null; }).filter(Boolean);
  ck('seed ' + seed + ': every row checks off within 45 s (or 5 %, 7.5 % for a step cued on level) of the time it prints', !off.length, off.join('; ') || ROWS.map(function (x, i) { return mmss(r.chk[i]); }).join(' '));
  ck('seed ' + seed + ': the order is 1977\'s: MSIV, then the relief valve, then the trip, then ECCS', r.msiv < r.porv && r.porv < r.scram && r.scram < r.chk[4], [r.msiv, r.porv, r.scram, r.chk[4]].join(' < '));
  ck('seed ' + seed + ': the water boils and pressurizer level reaches 100 %', r.minSub <= 0.28 && r.maxL >= 99.5, (r.minSub * 1.8).toFixed(1) + ' degF, ' + r.maxL.toFixed(1) + ' %');
  /* MEASURED: before the restart pressure holds at 1,043 psig, the hot legs' saturation pressure (row 9 prints 1,060 psi
   * absolute); the route's low, 880 / 877 psig seeds 42 / 7 (2026-12-21, per-channel seeded noise #851; 880 both before it; was 912-913), comes in the restart's level dip at about 2 h 12 min.
   * 1977's low: 875 psig (ML19322D924, CE p. 2: "pressure was reduced from 2255 psig to 875 psig in approximately twenty-one (21)
   * minutes") — the relief-valve blowdown low, a different event from our condensation dip.
   * FLOOR 880 -> 875 (2026-12-21, #908, critic LOW-1): develop sat at 883, the AFW level-hold retune (pvTau 5 s, minDelta 5)
   * lands 880 (seeds 42 / 7). 875 = never below 1977's recorded low; 5 psi under the measured 880. MEASURED injection:
   * ECCS water 30 degF colder deepens the dip to 868-872 psig and this floor catches it (860 did not). Ceiling unchanged.
   * RE-MEASURED on the #851 seeded stream (2026-12-21, by hand: RD.pwr2.eccs.ECCS.rwst_temp_c -= 30/1.8): 871 / 868 psig seeds
   * 42 / 7, both red. Seed 7's unmutated low 877 sits 2 psi over the floor.
   * FLOOR 875 -> 870 (2026-12-21, #856): the low follows the restart time, about 1 psi for each 2 min, and the restart is 7 min later:
   * 875 / 873 psig seeds 42 / 7 at 60x (867-876 over five seeds and three clock speeds). 1977's 875 is its relief-valve blowdown low, a
   * different event, so it was never a bound on this dip. MEASURED injection, ECCS water 30 degF colder: 866 / 864, both red. */
  ck('seed ' + seed + ': pressure holds 1,000-1,100 psig until the restart, and the route\'s low is 870-960 psig', r.minP0 > 1000 && r.minP0 < 1100 && r.minP > 870 && r.minP < 960,
     r.minP0.toFixed(0) + ' / ' + r.minP.toFixed(0) + ' psig');
  // MEASURED 13:02 both seeds 2026-12-18 (was written 12:53) against 1977's ~5-6 min (unchanged by the automatic PRT spray, 2026-12-18: SFAS/SI at ~3.8 min isolates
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
 * 3 h 9 min; a third of it is dry by 6 h, cladding 890 degF (477 degC), the fuel still undamaged.
 * RE-MEASURED 2026-12-21 (#947): uncovers at 2 h 35 min. ADJUDICATED (HR10): the pumps still run, and a driven core now
 * uncovers when its froth dries out (pwr2_fuel `dryout_quality`) rather than only once the loop stalls; the old 3 h 9 min
 * was the stall. The window's floor moves from 2 h 45 min to the 2 h 30 min deception reading it follows: the claim is
 * "the pressurizer reads full, THEN the core uncovers", and that order holds. */
var wi = ride(42, { end: 12000, block: false });
ck('never closing the block valve: at 2 h 30 min the pressurizer reads full while the system holds under 35 % of its water', wi.deceive.L >= 99 && wi.deceive.inv < 35, wi.deceive.L.toFixed(1) + ' %, ' + wi.deceive.inv.toFixed(1) + ' %');
ck('and the core uncovers after that reading, before 3 h 30 min', wi.unc_at !== null && wi.unc_at > 9000 && wi.unc_at < 12600, mmss(wi.unc_at));

console.log('\nDAVIS-BESSE: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
