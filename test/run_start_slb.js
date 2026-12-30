/* run_start_slb.js — the two steam line break free-play starts, FULL STACK (service + control layer + instructor + the
 * shipped engine): "Steam break outside containment" (scenarios/start_slb_outside.js) and "Steam break inside
 * containment" (start_slb_inside.js). What it gates: each lineup and a plant that holds still until the press; the
 * rows checking off at the times they print on the route they describe (seeds 42 and 7); the claims the rows and the
 * end lines make; and the mistake routes (outside: the MSIV never shut; inside: aux feed blocked at 10 min, Ginna's
 * isolation time). The press/countdown/Rewind/save machinery is shared and gated by run_start_tmi2.js; the lists in
 * the page are verify_start_slb.js's.
 *
 * INJECTIONS: every check names the INJECT=<name> that turns it red (`INJECT=o_sev100 node test/run_start_slb.js`).
 * Each was run and seen red on 2026-12-14 (lane/slbscen). Run: node test/run_start_slb.js */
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
require(path.join(ROOT, 'scenarios', 'start_slb_outside.js'));
require(path.join(ROOT, 'scenarios', 'start_slb_inside.js'));
var RD = globalThis.RD, INJ = process.env.INJECT || '', pass = 0, fail = 0;
var OUT = 'steam_break_outside', IN = 'steam_break_inside', DO = RD.FREE_PLAY_STARTS[OUT], DI = RD.FREE_PLAY_STARTS[IN];
function rows(def) { var a = []; def.list.parts.forEach(function (p) { p.rows.forEach(function (r) { a.push(r); }); }); return a; }
var RO = rows(DO), RI = rows(DI);
function ix(R, id) { for (var i = 0; i < R.length; i++) if (R[i][3].done.id === id) return i; return -1; }

/* the injections that edit the lists (the rest edit the routes or the plant) */
if (INJ === 'setup_fail') DO.setup = DI.setup = [{ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }];
if (INJ === 'o_sev100') DO.events[0].commands[0].severity = 1.0;              // a size the isolation DOES catch
if (INJ === 'o_no_cap') RO[ix(RO, 'tell')][3].done.and.splice(0, 1);   // the dumps' shut dropped: ticks in the surge
if (INJ === 'o_band') RO[ix(RO, 'tell')][3].done.and.push({ p: 'steam_out_total', min: 0.2 });   // the old band: an early SHUT strands it
if (INJ === 'o_stop_early') RO[ix(RO, 'stop')][3].done = { id: 'stop', p: 'msiv_open', v: false, after: 'msiv' };
if (INJ === 'o_inside') DO.events[0].commands[0].failure_id = 'steam_line_break_upstream';
if (INJ === 'i_sev100') DI.events[0].commands[0].severity = 1.0;
if (INJ === 'i_no_peak') delete RI[ix(RI, 'over')][3].done.peak;   // critic 2026-12-18 L1: the peaked grade dropped -> ticks at the 45 psig crossing, minutes early
if (INJ === 'i_sev3') DI.events[0].commands[0].severity = 0.03;   // a break too small to overcool 300 degF in 30 min
if (INJ === 'i_outside') DI.events[0].commands[0].failure_id = 'steam_line_break';
if (INJ === 'o_htr_dead') delete RO[ix(RO, 'htr')][3].done.live;
if (INJ === 'i_no_live') delete RI[ix(RI, 'afw')][3].done.live;
if (INJ === 'i_due_all') { var dueOrig = RD.startRowDue; RD.startRowDue = function (r) { return dueOrig([r[0], r[1], r[2], Object.assign({}, r[3], { act: true })]); }; }   // every row falls due, as first built

function ck(name, ok, note, inj) { ok ? pass++ : fail++; console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (note != null ? '   (' + note + ')' : '') + (inj ? '   [red: INJECT=' + inj + ']' : '')); }
function boot(seed, ic) { var s = new RD.SimulationService({ seed: seed || 42 }); s.selectPlant('pwr2', ic, null); s.attentionStops = false; return s; }
function to(s, t) { var sn = null; while (s.simTime < t - 1e-6) sn = s.advanceCycles(1); return sn || s.assembleSnapshot(); }
function ids(s) { return s.layer.getActiveFailures().map(function (f) { return f.id; }).sort().join(); }
function psia(mpa) { return mpa * 145.038; }
function psig(mpa) { return mpa * 145.038 - 14.696; }
function F(c) { return c * 1.8 + 32; }
function mmss(t) { return t == null ? 'never' : Math.floor(t / 60) + ':' + ('0' + Math.round(t % 60)).slice(-2); }
/* Off its printed time, read by the service's own parser (RD.startRowTime): a range checks anywhere in it, give or take the
 * tolerance; `from`, `by` and `~` read the time they print; an `if` row prints none. */
function offTime(r, c, tol) { var w = RD.startRowTime(r[0]); if (!w || w.t == null) return false; var lo = w.kind === 'range' ? w.lo : w.t; return c < lo - tol(lo) || c > w.t + tol(w.t); }
function siCause(o, d) { if (!o || d > 3) return undefined; if (o.si_cause) return o.si_cause; for (var k in o) if (o[k] && typeof o[k] === 'object' && k !== 'parent') { var c = siCause(o[k], d + 1); if (c) return c; } return undefined; }

/* ONE RIDE from the press. 10x (one broadcast per plant-second) for the first 15 min, where the cues are seconds apart,
 * then 60x. `o.msiv`: seconds after the break the player presses SHUT (null: never); `o.afwBlock`: seconds after the
 * break the AFW block valve is shut (the board's set_afw_block open:false). */
function ride(ic, seed, o) {
  var cmd0 = RD.FREE_PLAY_STARTS[ic].events[0].commands[0], sev0 = cmd0.severity;
  if (o.sev != null) cmd0.severity = o.sev;
  var q = boot(seed, ic); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {}, unchk = {};
  var r = { trip: null, si: null, cause: null, msivShut: null, pzrEmpty: null, pzrMin: 1e9, tavgMin: 1e9, pwMax: 0, ctmtMax: 0, ctmtMaxT: null,
            spray: null, unc: 0, dmg: false, clad: 0, sat: null, porv: null, sgSafety: false, invMin: 1e9, sgMassMin: 1e9, at: {}, al: {}, gaugeAt: {}, kgsAfterShut: null, ctmtAtShut: null };
  q.timeAcceleration = 10;
  var eng = q.engine.eng || q.engine;
  for (var t = 0; t <= o.end; t++) {
    if (t === 900) q.timeAcceleration = 60;
    var z = to(q, t0 + t), ts = z.true_state;
    if (o.msiv != null && t === o.msiv && INJ !== 'o_no_msiv_cmd') q.handleCommand({ action: 'close_msiv' });
    if (INJ === 'o_adv_shut' && ic === OUT && t === 0) q.handleCommand({ action: 'set_adv', mode: 'closed' });   // nothing holds the bottled generator
    if (o.afwBlock != null && t === o.afwBlock) q.handleCommand({ action: 'set_afw_block', open: false });
    z.alarms.forEach(function (a) { if (a.state !== 'clear' && r.al[a.id] == null) r.al[a.id] = t; });
    var done = z.metadata.start_script.done || [];
    done.forEach(function (i) { if (chk[i] == null) { chk[i] = t; r.gaugeAt[i] = { flow: z.instruments.sg_steam_flow, turb: z.instruments.steam_flow, ctmt: psig(z.instruments.containment_pressure) }; } });
    Object.keys(chk).forEach(function (i) { if (done.indexOf(+i) < 0 && unchk[i] == null) unchk[i] = t; });
    if (r.trip === null && ts.scrammed) { r.trip = t; r.tripCause = (function f(o, d) { if (!o || d > 3) return undefined; if (o.trip_cause) return o.trip_cause; for (var k in o) if (o[k] && typeof o[k] === 'object' && k !== 'parent') { var c = f(o[k], d + 1); if (c) return c; } return undefined; })(q.engine, 0); }
    if (r.si === null && ts.eccs_pumps_running) { r.si = t; r.cause = siCause(q.engine, 0); }
    if (r.msivShut === null && !ts.msiv_open) { r.msivShut = t; r.ctmtAtShut = psig(ts.containment_pressure_mpa); }
    if (r.msivShut !== null && t === r.msivShut + 30) r.kgsAfterShut = eng._slbKgs || 0;
    if (r.pzrEmpty === null && ts.pzr_level_pct < 1) r.pzrEmpty = t;
    if (r.spray === null && ts.ctmt_spray_active) { r.spray = t; r.ctmtAtSpray = psig(ts.containment_pressure_mpa); }
    if (r.sat === null && ts.subcooling_c <= 0.27) r.sat = t;
    if (r.porvHi == null && ts.porv_open && psia(ts.pressure_mpa) > 2000) r.porvHi = t;
    if (r.porv === null && ts.porv_open) { r.porv = t; r.porvP = psia(ts.pressure_mpa); r.porvTavg = F(ts.tavg_c); r.porvArmed = ts.ltop_armed; }
    if (r.ltop == null && ts.ltop_armed) r.ltop = t;
    if (r.siFlow == null && (ts.hpi_flow_normalized || 0) > 0.001) { r.siFlow = t; r.siFlowP = psia(ts.pressure_mpa); }
    var iso = z.control_state && z.control_state.letdown_isolated === true;
    if (r.ltdnIso == null && iso) r.ltdnIso = t;
    /* #960: the heater cue (the stable row's note): a player who sees the heaters shed presses heater AUTO, once, 30 s after */
    if (o.htr && r.shed == null && ts.pzr_heaters_shed && ts.eccs_pumps_running) r.shed = t;
    if (o.htr && r.shed != null && r.htrPressed == null && t >= r.shed + 30 && INJ !== 'o_no_htr') { q.handleCommand({ action: 'set_heater', auto: true }); r.htrPressed = t; }
    if (r.eccs == null && ts.eccs_pumps_running) r.eccs = t;
    if (o.ltdn && r.ltdnPressed == null && iso && ts.pzr_level_pct > 20) { q.handleCommand({ action: 'set_letdown', open: true }); r.ltdnPressed = t; }
    r.ltdnMax = Math.max(r.ltdnMax || 0, ts.letdown_flow_actual || 0); if (t === 0) r.ltdn0 = ts.letdown_flow_actual;
    r.porvN = r.porvN || 0; if (ts.porv_open && !r.porvWas) r.porvN++; r.porvWas = ts.porv_open;
    r.Pmax = Math.max(r.Pmax || 0, t > 600 ? psia(ts.pressure_mpa) : 0);
    if (r.solid == null && ts.pzr_level_pct >= 99.5) r.solid = t;
    if (t === 0) r.tavg0 = F(ts.tavg_c);
    if (r.tavgLast == null && done.indexOf(rows(RD.FREE_PLAY_STARTS[ic]).length - 1) >= 0) r.tavgLast = F(ts.tavg_c);   // at the closing line
    r.tw = r.tw || []; r.tw.push(F(ts.tavg_c)); if (r.tw.length > 601) r.tw.shift();
    if (r.tw.length === 601) r.rate10 = Math.max(r.rate10 || 0, (r.tw[0] - r.tw[600]) * 6);   // degF/h over 10 min
    r.sgSafety = r.sgSafety || ts.sg_safety_open;
    r.flowMax = Math.max(r.flowMax || 0, z.instruments.sg_steam_flow); if (r.sgLvlMin == null || z.instruments.sg_level < r.sgLvlMin) { r.sgLvlMin = z.instruments.sg_level; r.sgLvlMinT = t; }
    if (t < 600) r.pzrTileMin = Math.min(r.pzrTileMin == null ? 1e9 : r.pzrTileMin, z.instruments.pzr_level);
    r.pzrMin = Math.min(r.pzrMin, ts.pzr_level_pct); r.tavgMin = Math.min(r.tavgMin, F(ts.tavg_c)); r.pwMax = Math.max(r.pwMax, ts.power_pct);
    var cp = psig(ts.containment_pressure_mpa); if (cp > r.ctmtMax) { r.ctmtMax = cp; r.ctmtMaxT = t; }
    r.unc = Math.max(r.unc, ts.core_uncovered_frac); r.dmg = r.dmg || ts.fuel_damaged; r.clad = Math.max(r.clad, F(ts.clad_temp_c));
    r.invMin = Math.min(r.invMin, ts.core_inventory_pct); r.sgMassMin = Math.min(r.sgMassMin, ts.sg_mass_frac);
    if (o.marks && o.marks.indexOf(t) >= 0) r.at[t] = { tavg: F(ts.tavg_c), P: psia(ts.pressure_mpa), Ps: psia(ts.steam_pressure_mpa), ctmt: cp, sg: z.instruments.sg_level,
      mass: ts.sg_mass_frac, pzr: ts.pzr_level_pct, sub: ts.subcooling_c * 1.8, inv: ts.core_inventory_pct, flow: ts.steam_out_total, turb: ts.steam_flow_normalized, afw: ts.afw_flow_normalized, adv: z.instruments.adv_valve, kgs: eng._slbKgs || 0, msiv: ts.msiv_open };
  }
  cmd0.severity = sev0;
  r.chk = chk; r.unchk = unchk; r.q = q;
  return r;
}
function rowTimes(R, r, tol) {
  return R.map(function (row, i) { var c = r.chk[i]; return c == null ? 'row ' + i + ' never' : offTime(row, c, tol) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] : null; }).filter(Boolean);
}
/* A row prints a rounded time: within 20 s, or 10 % past a few minutes. */
function TOL(p) { return Math.max(20, 0.1 * p); }

/* ---------------------------------------------------------------- 1. THE LINEUPS, AND PLANTS THAT WAIT */
[OUT, IN].forEach(function (ic) {
  var s = boot(42, ic), sn = to(s, 0.1);
  ck(ic + ': boots with no failure active, at full power, the script armed but not pressed', ids(s) === '' && Math.abs(sn.true_state.power_pct - 99.6) < 0.6 && sn.metadata.start_script && sn.metadata.start_script.armed_at == null,
     ids(s) + ' ' + sn.true_state.power_pct.toFixed(2) + ' %', 'setup_fail');
  s.timeAcceleration = 60;
  if (INJ === 'press') s.handleCommand({ action: 'begin_start_script' });
  var lo = 1e9, hi = 0, al = {};
  while (s.simTime < 300) { sn = s.advanceCycles(1); sn.alarms.forEach(function (a) { if (a.state !== 'clear') al[a.id] = 1; }); lo = Math.min(lo, sn.true_state.power_pct); hi = Math.max(hi, sn.true_state.power_pct); }
  ck(ic + ': for 5 min before the press the plant holds 99-100.5 %, no alarm, MSIV open, nothing fired', lo > 99 && hi < 100.5 && !Object.keys(al).length && sn.metadata.start_script.fired === 0 && sn.true_state.msiv_open,
     lo.toFixed(2) + '-' + hi.toFixed(2) + ' %, ' + Object.keys(al), 'press');
  var other = INJ === 'ic_diff' ? '50_percent' : 'hot_full_power';
  var a = boot(42, ic), b = boot(42, other); a.timeAcceleration = b.timeAcceleration = 10;
  var x = to(a, 70).true_state, y = to(b, 70).true_state, keys = ['power_pct', 'tavg_c', 'pressure_mpa', 'pzr_level_pct', 'boron_ppm', 'steam_pressure_mpa'];
  var diff = keys.filter(function (k) { return Math.abs(x[k] - y[k]) > 1e-9; });
  ck(ic + ': the preset reads exactly as hot_full_power 70 s after boot at 10x', !diff.length, diff.join() || 'identical on ' + keys.length + ' fields', 'ic_diff');
});

/* ---------------------------------------------------------------- 2. OUTSIDE: THE ROUTE THE LIST DESCRIBES (MSIV SHUT at 60 s) */
var oT = {}, O_MSIV = INJ === 'o_late' ? 180 : 60;
[42, 7, 2024].forEach(function (seed) {   // 2024: graded on true state the tell ticked at the trip second (0:26, 1,155 gpm), #851 critic M1
  var r = oT[seed] = ride(OUT, seed, { end: 2100, msiv: O_MSIV, marks: [40, 1500, 1800] });
  var off = rowTimes(RO, r, TOL);
  ck('outside seed ' + seed + ': every row checks off within 20 s (or 10 %) of the time it prints', !off.length, off.join('; ') || RO.map(function (x, i) { return mmss(r.chk[i]); }).join(' '), 'o_late');
  ck('outside seed ' + seed + ': the reactor trips on its own, peak power 110-120 % ("near 115 %")', r.trip !== null && r.trip < 45 && r.pwMax > 110 && r.pwMax < 120, mmss(r.trip) + ', peak ' + r.pwMax.toFixed(1) + ' %', 'o_inside');
  var tl = r.chk[ix(RO, 'tell')], m = r.at[40], g = r.gaugeAt[ix(RO, 'tell')] || {};
  ck('outside seed ' + seed + ': the trip cause is high flux ("on high power")', /flux|power_range|pr_hi/i.test(String(r.tripCause)), String(r.tripCause), 'o_inside');
  /* reviewer M1: the row must tick when the GAUGES say what it says, past the steam dumps' trip surge */
  ck('outside seed ' + seed + ': when the tell row ticks the gauges read STEAM FLOW 200-400 gpm, STEAM under 0.5 %, CTMT under 2 psig', g.flow > 0.2 && g.flow < 0.4 && g.turb < 0.005 && g.ctmt < 2,
     mmss(tl) + ': STEAM FLOW ' + ((g.flow || 0) * 1000).toFixed(0) + ' gpm, STEAM ' + ((g.turb || 0) * 100).toFixed(1) + ' %, CTMT ' + (g.ctmt || 0).toFixed(2) + ' psig', 'o_no_cap');
  ck('outside seed ' + seed + ': the tell at 40 s: STEAM FLOW 200-425 gpm ("near 300"; MEASURED 380-414 gpm at 40 s, seeds 42/7/1/99/2024; it falls ~17 gpm a second there and the trip second follows the noise draw, per-channel noise #851), turbine STEAM 0 %, CTMT under 2 psig', m.flow > 0.2 && m.flow < 0.425 && m.turb < 0.005 && m.ctmt < 2,
     'tell row ' + mmss(tl) + '; STEAM FLOW ' + (m.flow * 1000).toFixed(0) + ' gpm, STEAM ' + (m.turb * 100).toFixed(1) + ' %, CTMT ' + m.ctmt.toFixed(2) + ' psig', 'o_inside');
  var g0 = r.gaugeAt[0] || {}, gs = r.gaugeAt[ix(RO, 'stop')] || {};
  ck('outside seed ' + seed + ': the gauges agree when rows tick: STEAM FLOW over 1,000 gpm at the first, under 100 gpm at "drops under 100"', g0.flow > 1.0 && gs.flow < 0.1,
     ((g0.flow || 0) * 1000).toFixed(0) + ' gpm at ' + mmss(r.chk[0]) + ', ' + ((gs.flow || 0) * 1000).toFixed(0) + ' gpm at ' + mmss(r.chk[ix(RO, 'stop')]), 'o_stop_early');
  ck('outside seed ' + seed + ': shut at 60 s, the break stops (0.0 kg/s 30 s later) and MSIV SHUT sounds', r.kgsAfterShut === 0 && r.al.msiv_closed != null && r.al.msiv_closed <= O_MSIV + 2, r.kgsAfterShut + ' kg/s, MSIV SHUT ' + mmss(r.al.msiv_closed), 'o_inside');
  ck('outside seed ' + seed + ': SG PRESS HI sounds 4-6 min in and the ADV is open (holding it) at 25 min', r.al.sg_press_high >= 240 && r.al.sg_press_high <= 360 && r.at[1500].adv > 0,
     'SG PRESS HI ' + mmss(r.al.sg_press_high) + ', ADV ' + (+r.at[1500].adv).toFixed(1) + ' %', 'o_no_msiv_cmd');
  ck('outside seed ' + seed + ': no safety injection, pressurizer above 20 %, Tavg above 515 degF, core covered', r.si === null && r.pzrMin > 20 && r.tavgMin > 515 && r.unc === 0 && !r.dmg,
     'SI ' + mmss(r.si) + ', pzr min ' + r.pzrMin.toFixed(1) + ' %, Tavg min ' + r.tavgMin.toFixed(1) + ' degF', 'o_late');
  var e = r.at[1500], f = r.at[1800];
  ck('outside seed ' + seed + ': at 25-30 min Tavg 548-558 degF ("near 553"), SG LEVEL 30-40 % ("near 35"), steam under the 1099 psi safeties', e.tavg > 548 && e.tavg < 558 && f.tavg > 548 && f.tavg < 558 && f.sg > 30 && f.sg < 40 && !r.sgSafety,
     'Tavg ' + e.tavg.toFixed(1) + ' / ' + f.tavg.toFixed(1) + ' degF, SG ' + f.sg.toFixed(1) + ' %, steam ' + f.Ps.toFixed(0) + ' psi, safety lifted ' + r.sgSafety, 'o_adv_shut');
});

/* The numbers the rows print, on the tiles (2026-12-27, seeds 42 / 7 / 2024 here; 42 / 7 / 123 by hand: the same). */
Object.keys(oT).forEach(function (seed) { var r = oT[seed], T2 = INJ === 'o_num_text' ? 1500 : 1280;
  ck('outside seed ' + seed + ': the printed numbers: STEAM FLOW jumps to about 1,280 gpm, PRESSURIZER LEVEL bottoms at 22-25 %, STEAM GENERATOR LEVEL LOW sounds within 30 s of the shut and level is back over 30 % by 25 min',
     Math.abs(r.flowMax * 1000 - T2) < 25 && r.pzrTileMin > 22 && r.pzrTileMin < 25.5 && r.al.sg_level_low >= 60 && r.al.sg_level_low <= 90 && r.at[1500].sg > 30 && /about 1,280 gpm/.test(RO[0][2]),
     (r.flowMax * 1000).toFixed(0) + ' gpm, level ' + r.pzrTileMin.toFixed(1) + ' %, alarm ' + mmss(r.al.sg_level_low), 'o_num_text'); });

/* THE NUMBERS HOLD FOR A PLAYER WHO SHUTS IT BETWEEN 55 AND 75 s, not only at 60 (reviewer, 2026-12-27: "by 34 min" and "between 22 and 25 %" were wrong from 65 s on). INJECT=o_num_text: the old words.
 * `ltdn` since #976 (2026-12-28): at 75 s level passes 17 % (17.2 on the tile) and letdown isolates; the player opens it at 20 %, as the letdown row says. Never opened: back at 49:06, past the printed time. */
[55, 75].forEach(function (m) { var r = ride(OUT, 42, { end: 2640, msiv: m, ltdn: true }), w = INJ === 'o_num_text' ? 'falls to 22–25 %' : DO.list.end, n = /falls to (\d+)–(\d+) %/.exec(w), by = RD.startRowTime(INJ === 'o_num_text' ? '28–34 min' : RO[ix(RO, 'stable')][0]), a = RD.startRowTime(RO[ix(RO, 'adv')][0]), st = r.chk[ix(RO, 'stable')], ad = r.chk[ix(RO, 'adv')];
  ck('outside, SHUT at ' + m + ' s: PRESSURIZER LEVEL bottoms in the printed range, the atmospheric dump opens in its printed minutes, the pressure is back by the printed time', !!n && r.pzrTileMin >= +n[1] && r.pzrTileMin <= +n[2] && ad >= a.lo && ad <= a.t && st >= by.lo && st <= by.t,
     r.pzrTileMin.toFixed(1) + ' %, dump ' + mmss(ad) + ', back ' + mmss(st) + ', printed ' + mmss(by.lo) + ' to ' + mmss(by.t), 'o_num_text'); });

/* 3. OUTSIDE, HANDS OFF (the scripted mistake: the MSIV never shut). The isolation does not catch a 6-inch break. */
var oN = ride(OUT, 42, { end: 1800, msiv: INJ === 'o_shut_anyway' ? 60 : null, marks: [1200] });
ck('outside, MSIV never shut: the valve is still open at 30 min (the automatic isolation does not catch 14 %)', oN.msivShut === null && oN.chk[ix(RO, 'msiv')] == null && oN.chk[ix(RO, 'stop')] == null,
   'MSIV shut ' + mmss(oN.msivShut), 'o_sev100');
ck('outside, MSIV never shut (the end line\'s Before): SI by itself and the pressurizer empty by 2 min 30 s (the end line says 2½ min: true level 0 at 2:19, the tile 2:23 / 2:24); on the route it never empties',
   oN.si !== null && oN.pzrEmpty !== null && oN.pzrEmpty < 150 && oT[42].pzrEmpty === null && /With the valve left open, the break empties the pressurizer by 2½ min\./.test(INJ === 'o_end_text' ? '' : DO.list.end),
   'SI ' + mmss(oN.si) + ', empty ' + mmss(oN.pzrEmpty) + ' vs ' + mmss(oT[42].pzrEmpty), 'o_shut_anyway; INJECT=o_end_text');
ck('outside, MSIV never shut: Tavg below 320 degF by 20 min against above 515 on the route, core still covered', oN.at[1200].tavg < 320 && oN.unc === 0,
   'Tavg ' + oN.at[1200].tavg.toFixed(1) + ' degF at 20 min, low ' + oN.tavgMin.toFixed(1) + ' vs ' + oT[42].tavgMin.toFixed(1), 'o_shut_anyway');
/* 3b. OUTSIDE, LATE (printed, not graded beyond the monotone claim): the cost of each minute */
var oL = ride(OUT, 42, { end: 600, msiv: 120 });
ck('outside, MSIV shut at 2 min: SI comes and the pressurizer falls under 10 % (the cost of a minute)', oL.si !== null && oL.pzrMin < 10 && oL.pzrMin > oN.pzrMin,
   'SI ' + mmss(oL.si) + ', pzr min ' + oL.pzrMin.toFixed(1) + ' %, Tavg min ' + oL.tavgMin.toFixed(1) + ' degF', 'o_shut_anyway');

/* 3c. OUTSIDE, SHUT EARLY (32 s, critic round 2): every row still checks; the tell is not stranded by the shut. */
var oE = ride(OUT, 42, { end: 1800, msiv: 32 });
ck('outside, SHUT at 32 s: every row still checks, the tell at 30-55 s (MEASURED 49-52 s, seeds 42/7/1/99, #851; 52 s on the instrumented turbine STEAM, critic M1), no safety injection', Object.keys(oE.chk).length === RO.length && oE.chk[ix(RO, 'tell')] >= 30 && oE.chk[ix(RO, 'tell')] <= 55 && oE.si === null && (oE.gaugeAt[ix(RO, 'stop')] || {}).flow < 0.1,
   RO.map(function (x, i) { return mmss(oE.chk[i]); }).join(' ') + '; STEAM FLOW ' + (((oE.gaugeAt[ix(RO, 'stop')] || {}).flow || 0) * 1000).toFixed(0) + ' gpm at the stop row; pzr min ' + oE.pzrMin.toFixed(1) + ' %', 'o_band');

/* 3d. OUTSIDE, SHUT LATE (1:40, the playtest's route): the pressurizer falls under 20 %, letdown isolates, and the list's letdown cue
 * (the raise-power card's words) is what keeps the pressurizer off solid. */
var oLc = ride(OUT, 42, { end: 3600, msiv: 100, ltdn: INJ !== 'o_no_ltdn', htr: true });   // #960: + the note's heater cue (ECCS 18:48, AUTO 19:18, stable 51:06; INJECT=o_no_htr: never)
var lr = ix(RO, 'ltdn');
ck('outside, SHUT at 1:40, OPEN at the letdown cue: never solid, no PORV lift above 2,000 psi, the cue row ticks within 30 s of the press, and the pressure row takes over 40 min ("about half an hour if the MSIV shut at 1 min")', oLc.chk[ix(RO, 'stable')] > 2400 && oLc.ltdnIso != null && oLc.ltdnPressed != null && oLc.solid == null && oLc.porvHi == null && oLc.chk[lr] != null && oLc.chk[lr] - oLc.ltdnPressed <= 30,
   'stable row ' + mmss(oLc.chk[ix(RO, 'stable')]) + '; ECCS ' + mmss(oLc.eccs) + ', heater AUTO ' + mmss(oLc.htrPressed) + '; isolated ' + mmss(oLc.ltdnIso) + ', OPEN ' + mmss(oLc.ltdnPressed) + ', row ' + mmss(oLc.chk[lr]) + ', pzr low ' + oLc.pzrMin.toFixed(1) + ' %, solid ' + mmss(oLc.solid) + ', max ' + (oLc.Pmax || 0).toFixed(0) + ' psi', 'o_no_ltdn');
/* THE HEATER ROW (Fable's writing review 2026-12-27: the press had stood last in the 34 min reason). Shut at 1 min it checks with the feed row, and a later safety injection opens it again
 * (`live`; INJECT=o_htr_dead drops it). Shut at 2 min, safety injection switches the heaters off: without the press the row stays open and pressure never comes back; with it, both check. */
var hr = ix(RO, 'htr'), oHy = ride(OUT, 42, { end: 4800, msiv: 120, ltdn: true, htr: true }), oHn = ride(OUT, 42, { end: 4800, msiv: 120, ltdn: true, htr: INJ === 'o_htr_anyway', marks: [4800] });
ck('outside, SHUT at 2 min: the heater row and the pressure row check with AUTO pressed; without it both stay open and pressure is under 1,800 psi at 80 min',
   oHy.eccs != null && oHy.htrPressed != null && oHy.chk[hr] != null && oHy.chk[ix(RO, 'stable')] != null && oHn.chk[ix(RO, 'feed')] != null && oHn.chk[hr] == null && oHn.chk[ix(RO, 'stable')] == null && oHn.at[4800].P < 1800,
   'ECCS ' + mmss(oHy.eccs) + ', AUTO ' + mmss(oHy.htrPressed) + ', row ' + mmss(oHy.chk[hr]) + ', stable ' + mmss(oHy.chk[ix(RO, 'stable')]) + '; no press: ' + oHn.at[4800].P.toFixed(0) + ' psi', 'o_no_htr; INJECT=o_htr_anyway');
var hq = oT[42].q, hOn = (hq.assembleSnapshot().metadata.start_script.done || []).indexOf(hr) >= 0; hq.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.2 });
var hz = to(hq, hq.simTime + 180), hOff = (hz.metadata.start_script.done || []).indexOf(hr) < 0;
ck('outside, the route: the heater row is checked with the feed row, and opens again when a later safety injection switches the heaters off', oT[42].chk[hr] === oT[42].chk[ix(RO, 'feed')] && hOn && hz.true_state.pzr_heaters_shed === true && hOff,
   'row ' + mmss(oT[42].chk[hr]) + ', then ' + (hOff ? 'open' : 'still checked') + ', heaters shed ' + hz.true_state.pzr_heaters_shed, 'o_htr_dead');
var oLn = ride(OUT, 42, { end: 3600, msiv: 100, ltdn: INJ === 'o_cue_anyway' });
ck('outside, SHUT at 1:40, letdown left isolated: the cue row stays open, the pressurizer is solid before 50 min and the PORV lifts above 2,000 psi', oLn.chk[lr] == null && oLn.solid != null && oLn.solid < 3000 && oLn.porvHi != null,
   'row ' + mmss(oLn.chk[lr]) + ', solid ' + mmss(oLn.solid) + ', PORV above 2,000 psi ' + mmss(oLn.porvHi) + ', ' + oLn.porvN + ' openings, max ' + (oLn.Pmax || 0).toFixed(0) + ' psi', 'o_cue_anyway');

/* 3d. INSIDE, MSIV SHUT AT 5 s: A ROW THAT REPORTS THE PLANT NEVER GOES AMBER (critic round 1, 2026-12-15). Only a step
 * the player takes falls due (RD.startRowDue, `act`); MEASURED (critic) on this route "CTMT falls back under 60 psig" checks
 * 16:51 against a 14:18 due, "PORV opens" 16:51 against 16:30, "CTMT under 35 psig" 30:18 against 29:42, so with every row
 * due they would light amber for being late through no step of the player's. INJECT=i_due_all: every row falls due -> red. */
var iE = ride(IN, 42, { end: 1860, msiv: 5 });
var iLate = RI.map(function (row, i) { var due = RD.startRowDue(row); return due != null && !(iE.chk[i] <= due) ? 'row ' + i + ' at ' + mmss(iE.chk[i]) + ' due ' + mmss(due) : null; }).filter(Boolean);
ck('inside, MSIV shut at 5 s: no row is ever past its due time (the late CTMT and PORV rows report the plant, and do not fall due)', !iLate.length,
   iLate.join('; ') || RI.map(function (x, i) { return mmss(iE.chk[i]); }).join(' '), 'i_due_all');

/* ---------------------------------------------------------------- 4. INSIDE: THE ROUTE THE LIST DESCRIBES (MSIV SHUT at 60 s, AFW left on) */
var iT = {};
[42, 7].forEach(function (seed) {
  var r = iT[seed] = ride(IN, seed, { end: 2100, msiv: 60, afwBlock: INJ === 'i_block' ? 600 : null, marks: [1500, 1800, 2100] });
  var off = rowTimes(RI, r, TOL);
  ck('inside seed ' + seed + ': every row checks off within 20 s (or 10 %) of the time it prints', !off.length, off.join('; ') || RI.map(function (x, i) { return mmss(r.chk[i]); }).join(' '), 'i_sev100');
  ck('inside seed ' + seed + ': SI and the trip on CONTAINMENT PRESSURE HIGH (si_hi_ctmt_press) inside 20 s', r.si !== null && r.si < 20 && r.trip !== null && r.trip <= r.si + 1 && r.cause === 'si_hi_ctmt_press',
     mmss(r.si) + ', ' + r.cause, 'i_outside');
  ck('inside seed ' + seed + ': SI actuates inside 20 s; injection flow begins at 1:40-2:40 ("near 2 min"), below the pumps\' head', r.siFlow != null && r.siFlow >= 100 && r.siFlow <= 160 && r.si < 20,
     'actuated ' + mmss(r.si) + ', flow ' + mmss(r.siFlow) + ' at ' + (r.siFlowP || 0).toFixed(0) + ' psi', 'i_sev100');
  ck('inside seed ' + seed + ': the MSIV does not stop it: still over 20 kg/s 30 s after the shut, CTMT climbs over 20 psi more', r.kgsAfterShut > 20 && r.ctmtMax - r.ctmtAtShut > 20,
     r.kgsAfterShut.toFixed(1) + ' kg/s, CTMT ' + r.ctmtAtShut.toFixed(1) + ' -> peak ' + r.ctmtMax.toFixed(1) + ' psig at ' + mmss(r.ctmtMaxT), 'i_outside');
  ck('inside seed ' + seed + ': containment peaks 48-53 psig (under the 60 psig design since the #799 walls and the 0 psig start; was 62.7), core covered, fuel intact', r.ctmtMax > 48 && r.ctmtMax < 53 && r.unc === 0 && !r.dmg,
     r.ctmtMax.toFixed(1) + ' psig at ' + mmss(r.ctmtMaxT) + ', clad ' + r.clad.toFixed(0) + ' degF', 'i_sev100');
  ck('inside seed ' + seed + ': CONTAINMENT PRESSURE HIGH-HIGH (30 psig) sounds first; spray flows at 90-140 s ("2 min"), CTMT 30-45 psig, after the MSIV row', r.al.ctmt_press_hihi != null && r.spray > r.al.ctmt_press_hihi && r.spray > r.chk[ix(RI, 'msiv')] && r.spray >= 90 && r.spray <= 140 /* 130 -> 140 MEASURED 2026-12-21: the #848 2.0 s high-high confirmation (#800 ruling) moved spray 2:10 -> 2:13-2:14 on seeds 42/7; 2:10 sat ON the old edge. The row the player reads says '2 min', still true. */ && r.ctmtAtSpray > 30 && r.ctmtAtSpray < 45,
     'hi-hi ' + mmss(r.al.ctmt_press_hihi) + ', spray ' + mmss(r.spray) + ' at ' + r.ctmtAtSpray.toFixed(1) + ' psig', 'i_sev100');
  ck('inside seed ' + seed + ': (02 section 5.7) the pressurizer empties at 1:50-2:10 and injection has it full (99 %+) by 25 min, the relief valve lifting', r.pzrEmpty >= 110 && r.pzrEmpty <= 130 && r.at[1500].pzr >= 99 && r.porv !== null,
     'empty ' + mmss(r.pzrEmpty) + ', ' + r.at[1500].pzr.toFixed(1) + ' % at 25 min, PORV first open ' + mmss(r.porv), 'i_sev100');
  ck('inside seed ' + seed + ': the feed row: STEAM GENERATOR LEVEL CRITICAL LOW sounds near 5 min (4:15-5:45), and the tile bottoms at 5-7.5 % ("about 6 %") at 10:30-14:00', r.al.sg_level_lolo >= 255 && r.al.sg_level_lolo <= 345 && r.sgLvlMin > 5 && r.sgLvlMin < 7.5 && r.sgLvlMinT >= 630 && r.sgLvlMinT <= 840,
     'alarm ' + mmss(r.al.sg_level_lolo) + ', ' + (+r.sgLvlMin).toFixed(1) + ' % at ' + mmss(r.sgLvlMinT), 'i_sev100');
  /* critic round 2 MEDIUM-1: low-temperature overpressure protection (LTOP) arms itself on the cooldown (OWNER RULING 2026-12-11,
   * "854 = A.") and opens the PORV, which stays open; the 15 min row names it. */
  ck('inside seed ' + seed + ': LTOP arms and opens the PORV at 11.5-13.75 min (Tavg under 322 degF), primary 500-560 psi at 30 min ("near 520"), pressurizer full by 20 min',
     r.ltop != null && r.porv === r.ltop && r.porv >= 690 && r.porv <= 825 /* 810-1020 -> 690-825 MEASURED 2026-12-23: 12:34-12:40, four seeds; rc30 opens at 13:52 and fails this. 840 -> 810 MEASURED 2026-12-21: #860 (pump heat follows density) cools the loop faster, LTOP 14:28 -> 13:55-13:56 on seeds 42/7 */ && r.porvTavg <= 322 && r.at[1800].P > 500 && r.at[1800].P < 560 && r.solid != null && r.solid <= 1200,
     'armed ' + mmss(r.ltop) + ', PORV ' + mmss(r.porv) + ' at ' + (r.porvP || 0).toFixed(0) + ' psi, Tavg ' + (r.porvTavg || 0).toFixed(1) + ' degF; ' + r.at[1800].P.toFixed(0) + ' psi at 30 min; full ' + mmss(r.solid), 'i_sev100');
  /* critic round 2 MEDIUM-2: the overcooling the end line names */
  var drop = r.tavg0 - r.at[1800].tavg;
  ck('inside seed ' + seed + ': Tavg falls 270-330 degF in 30 min ("300"), 5.4-6.6 times the 100 degF/h limit, and 280-310 degF by the last row ("almost 300"), as the closing line says',
     drop > 270 && drop < 330 && r.tavg0 - r.tavgLast > 280 && r.tavg0 - r.tavgLast < 310 && /cooled the plant by almost 300 °F in 20 min; the normal limit is 100 °F an hour/.test(INJ === 'i_end_text' ? '' : DI.list.verdict.cases[0].text),
     r.tavg0.toFixed(1) + ' -> ' + r.at[1800].tavg.toFixed(1) + ' degF = ' + (drop * 2).toFixed(0) + ' degF/h average; the fastest 10 min ' + r.rate10.toFixed(0) + ' degF/h', 'i_sev3; INJECT=i_end_text');
  var f = r.at[1800];
  ck('inside seed ' + seed + ': at 30 min CTMT under 35 psig and falling, SG LEVEL back over 25 %, AFW row still checked', f.ctmt < 35 && r.at[2100].ctmt < f.ctmt && f.sg > 25 && r.unchk[ix(RI, 'afw')] == null,
     'CTMT ' + f.ctmt.toFixed(1) + ' -> ' + r.at[2100].ctmt.toFixed(1) + ' psig, SG ' + f.sg.toFixed(1) + ' %, Tavg ' + f.tavg.toFixed(1) + ' degF', 'i_block');
});
/* 5. INSIDE, HANDS OFF: the MSIV shuts itself (the 30 psig high-high) "near 100 s", as the MSIV row says (#799 and the 0 psig start: was near 70 s). */
/* REWIND ACROSS THE PEAK (critic 2026-12-18 R2-M1): the `peak` row's running maximum is not saved, so a rewind must start it
 * again. Checkpoint at 6:00 (containment ~48.4 psig, rising), ride to 7:40 (past the 7:23 peak, the row not yet ticked),
 * rewind one step: the row must wait for the NEW peak, not tick at once on the old maximum. INJECT=rw_keep skips the reset. */
(function () {
  if (INJ === 'rw_keep') RD.__startKeepTimed = true;
  var q = boot(42, IN); to(q, 2); q.handleCommand({ action: 'begin_start_script' }); q.timeAcceleration = 10;
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, OV = ix(RI, 'over'), rew = false, tick = null, cpAt = null;
  for (var t = 0; t <= 720; t++) { var z = to(q, t0 + t);
    if (t === 60) q.handleCommand({ action: 'close_msiv' });
    if (t === 360) { q._pushCheckpoint(); cpAt = psig(z.true_state.containment_pressure_mpa); }
    if ((z.metadata.start_script.done || []).indexOf(OV) >= 0) { tick = { t: q.simTime - t0, p: psig(z.true_state.containment_pressure_mpa), rew: rew }; break; }
    if (t === 460 && !rew) { rew = true; q.handleCommand({ action: 'rewind', steps: 1 }); t = Math.round(q.simTime - t0); } }
  delete RD.__startKeepTimed;
  ck('inside, rewound from 7:40 to 6:00 (past the peak, back before it): the peaked row waits for the new peak, 7:40-8:30, not at once',
     tick && tick.rew && tick.t >= 460 && tick.t <= 510, tick ? 'ticked at ' + mmss(tick.t) + ' (' + tick.p.toFixed(2) + ' psig), checkpoint ' + mmss(360) + ' at ' + (cpAt || 0).toFixed(2) + ' psig, after rewind ' + tick.rew : 'never', 'rw_keep');
})();
/* A FORWARD FILE RESTORE (critic round 2 follow-up): the restore path clears the timed maps too. Service A rides the MSIV-at-5-s
 * route to 7:00 (its peak map near 57 psig); it then loads a save taken at 7:10 on the MSIV-at-60-s route (about 48.8 psig,
 * still rising) -- later plant time, so the clock check does not fire. The row must wait for that plant's own peak.
 * INJECT=rw_keep skips the reset: the stale 57 psig maximum ticks it at once. */
(function () {
  if (INJ === 'rw_keep') RD.__startKeepTimed = true;
  var OV = ix(RI, 'over');
  function go(msiv, upTo) { var q = boot(42, IN); to(q, 2); q.handleCommand({ action: 'begin_start_script' }); q.timeAcceleration = 10;
    var t0 = q.assembleSnapshot().metadata.start_script.starts_at;
    for (var t = 0; t <= upTo; t++) { to(q, t0 + t); if (t === msiv) q.handleCommand({ action: 'close_msiv' }); } return { q: q, t0: t0 }; }
  var B = go(60, 430), save = B.q.saveState(), pB = psig(B.q.assembleSnapshot().true_state.containment_pressure_mpa);
  var A = go(5, 420), pA = psig(A.q.assembleSnapshot().true_state.containment_pressure_mpa);
  A.q.loadState(save); var tick = null;
  for (var k = 0; k <= 120; k++) { var z = to(A.q, B.t0 + 430 + k);
    if ((z.metadata.start_script.done || []).indexOf(OV) >= 0) { tick = { t: A.q.simTime - B.t0, p: psig(z.true_state.containment_pressure_mpa) }; break; } }
  delete RD.__startKeepTimed;
  ck('inside, a save from 7:10 (MSIV at 60 s, ' + pB.toFixed(1) + ' psig) loaded over a 7:00 plant at ' + pA.toFixed(1) + ' psig: the peaked row waits for the loaded plant\'s own peak (after 7:30)',
     tick && tick.t >= 450 && tick.t <= 520, tick ? 'ticked at ' + mmss(tick.t) + ' (' + tick.p.toFixed(2) + ' psig)' : 'never in 2 min', 'rw_keep');
})();
var iH = ride(IN, 42, { end: 240, msiv: null });
ck('inside, hands off: the MSIV shuts itself at 90-115 s ("near 100 s") and the MSIV row checks with it', iH.msivShut !== null && iH.msivShut >= 90 && iH.msivShut <= 115 && iH.chk[ix(RI, 'msiv')] != null,
   'shut ' + mmss(iH.msivShut) + ', row ' + mmss(iH.chk[ix(RI, 'msiv')]), 'i_sev100');
/* 5b. THE SIZE (the header's choice): at 100 % SI, the trip and the MSIV land inside 5 s and the peak passes 65 psig before 3 min
 * (#799 walls: 70.2 psig at 1:44; was past 75). */
var i100 = ride(IN, 42, { end: 300, msiv: null, sev: INJ === 'i_size' ? 0.14 : 1 });
ck('inside at 100 % (why the list is built at 14 %): SI, trip and MSIV inside 5 s, the peak past 65 psig before 3 min; at 14 % the MSIV shuts after 60 s and the peak comes after 6 min',
   i100.si <= 5 && i100.trip <= 5 && i100.msivShut <= 5 && i100.ctmtMax > 65 && i100.ctmtMaxT < 180 && iT[42].msivShut >= 55 && iH.msivShut >= 60 && iT[42].ctmtMaxT > 360,
   '100 %: SI ' + mmss(i100.si) + ', MSIV ' + mmss(i100.msivShut) + ', spray ' + mmss(i100.spray) + ', peak ' + i100.ctmtMax.toFixed(1) + ' psig at ' + mmss(i100.ctmtMaxT) + '; 14 %: MSIV (hands off) ' + mmss(iH.msivShut) + ', peak at ' + mmss(iT[42].ctmtMaxT), 'i_size');
/* 6. INSIDE, AUX FEED BLOCKED AT 10 MIN (2 h -> 2 h 30 min, MEASURED 2026-12-23: Tavg 547 degF at 2 h, 659 at 2 h 30; rc30 584 and 664. The claim, that
 * the plant reheats past 600 degF, is unchanged) (the scripted mistake; Ginna's isolation time, UFSAR ch15 15.1.5.8). */
var iB = ride(IN, 42, { end: 9000, msiv: 60, afwBlock: INJ === 'i_no_block' ? null : 600, marks: [1800, 9000] });
ck('inside, AFW blocked at 10 min: the AFW row un-checks when the block valve shuts', iB.unchk[ix(RI, 'afw')] != null && Math.abs(iB.unchk[ix(RI, 'afw')] - 600) <= 2,
   'un-checked ' + mmss(iB.unchk[ix(RI, 'afw')]), 'i_no_live');
ck('inside, AFW blocked at 10 min (the end line\'s Before): by 2 h 30 min the generator is dry and the primary heats past 600 degF, against under 300 degF with AFW on',
   iB.at[9000].mass < 0.02 && iB.at[9000].tavg > 600 && iT[42].at[1800].tavg < 300 && /Only auxiliary feed gives water to the steam generator\. If you block it at 10 min, the plant heats up past 600 °F within 2½ hours/.test(INJ === 'i_end_text' ? '' : DI.list.end),
   'SG mass ' + iB.at[9000].mass.toFixed(3) + ', Tavg ' + iB.at[9000].tavg.toFixed(1) + ' degF, subcooling ' + iB.at[9000].sub.toFixed(0) + ' degF, inventory ' + iB.at[9000].inv.toFixed(0) + ' %, PORV open at ' + mmss(iB.porv) + ', saturated at ' + mmss(iB.sat) + ', PORV first (LTOP) ' + mmss(iB.porv) + ', again above 2,000 psi ' + mmss(iB.porvHi), 'i_no_block; INJECT=i_end_text');

/* THE ROWS TICK AT ANY CLOCK SPEED (critic round 3, 2026-12-15). Rows were checked once per broadcast: 60 plant-s at 600x,
 * 360 at 3600x. The outside break's first row (break flow over 1.1 kg/s, ~25 s) was stepped over and the trip row after it
 * never ticked. Now checked every plant-second inside the broadcast. Ridden with no action, seed 42, against
 * what 10x checks: outside 0-2 by 15 min, inside 0-9 by 3 h. MEASURED per broadcast (old): outside none at 600x or 3600x,
 * inside 0-5 at 3600x; Davis-Besse, Three Mile Island and the small break LOCA lost none (3 h, 600x and 3600x).
 * INJECTION: INJECT=row_speed checks once per broadcast again (the in-loop calls dropped) -> red at 600x and 3600x. */
[[OUT, '0,1,2', 900], [IN, '0,1,2,3,4,5,6,7,8,9', 10800]].forEach(function (c) {
  [600, 3600].forEach(function (acc) {
    var q = boot(42, c[0]); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
    if (INJ === 'row_speed') { var f0 = q._checkStartRows; q._checkStartRows = function (a, b, at) { if (at == null) return f0.call(this, a, b); }; }
    var t0 = q.assembleSnapshot().metadata.start_script.starts_at; q.timeAcceleration = acc;
    var d = (to(q, t0 + c[2]).metadata.start_script.done || []), want = c[1].split(',').map(Number);
    ck((c[0] === OUT ? 'outside' : 'inside') + ' at ' + acc + 'x: the rows that need no player (' + c[1] + ') tick, as at 10x, by ' + c[2] / 60 + ' min', want.every(function (n) { return d.indexOf(n) >= 0; }),
       'checked [' + d.slice().sort(function (a, b) { return a - b; }).join() + ']', 'row_speed');
  });
});

/* HEATUP RATE HI'S TURN-OFF MARGIN (owner 2026-12-16, "2. Yes, add a turn off margin"). Outside, MSIV shut at 3 min: the bottled
 * generator reheats the primary past 100 degF/hr at about 16½ min. MEASURED seed 7 (2026-12-16): no hold, 2 arrivals, re-lit 2 s after
 * it cleared (993 s, 1,002 s); with the 25 s clear hold, 1. Seeds 42 / 7 both light at 993 s; seed 42 never re-lit, so this rides seed 7.
 * INJECTION: INJECT=heat_nohold (the hold dropped) -> red, 2 arrivals, 1 re-lit. */
(function () {
  var A = RD.PWR_PROTECTION.alarms.filter(function (a) { return a.id === 'heatup_rate_high'; })[0], h0 = A.clear_hold_s;
  if (INJ === 'heat_nohold') delete A.clear_hold_s;
  var q = boot(7, OUT); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, T = 0, was = false, clr = null, arr = 0, relit = 0, L = q.layer, E = L._evalAlarms;
  L._evalAlarms = function (ins, dt) { E.call(this, ins, dt); T += dt || 0; var on = (this.alarmStates.heatup_rate_high || 'clear') !== 'clear';
    if (on && !was) { arr++; if (clr != null && T - clr < 30) relit++; } if (!on && was) clr = T; was = on; };
  q.timeAcceleration = 10;
  for (var t = 1; t <= 1400; t += (t < 900 ? 1 : 10)) { if (t >= 900) q.timeAcceleration = 60; if (t === 180) { to(q, t0 + 180); q.handleCommand({ action: 'close_msiv' }); } to(q, t0 + t); }
  if (h0 != null) A.clear_hold_s = h0;
  ck('outside, MSIV shut at 3 min, seed 7: HEATUP RATE HI lights for the reheat and never re-lights within 30 s of clearing', arr >= 1 && relit === 0,
     arr + ' arrivals, ' + relit + ' re-lit', 'heat_nohold');
})();

console.log('\nSTEAM LINE BREAK STARTS: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
