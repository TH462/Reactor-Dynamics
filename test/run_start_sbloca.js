/* run_start_sbloca.js — the "Small-break LOCA" free-play start, FULL STACK (service + control layer + instructor +
 * the shipped engine). What it gates: the lineup and a plant that holds still until the press; the list's rows
 * checking off at the times they print on the route they describe (seeds 42 and 7); the claims the rows and the end
 * line make; and the mistake routes the design note quotes (hands off, RCPs left on, a cooldown far past the limit,
 * the setpoint typed without AUTO). The press/countdown/Rewind/save machinery is shared with Three Mile Island and
 * gated by run_start_tmi2.js; the list in the page is verify_start_sbloca.js's.
 *
 * INJECTIONS: every check below names the INJECT=<name> that turns it red (`INJECT=no_and node test/run_start_sbloca.js`).
 * Each was run and seen red on 2026-12-14 (lane/scen4). Run: node test/run_start_sbloca.js */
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
var RD = globalThis.RD, INJ = process.env.INJECT || '';
var IC = 'small_break_loca', DEF = RD.FREE_PLAY_STARTS[IC], pass = 0, fail = 0;
var ROWS = []; DEF.list.parts.forEach(function (p) { p.rows.forEach(function (r) { ROWS.push(r); }); });
function rowIx(id) { for (var i = 0; i < ROWS.length; i++) if (ROWS[i][3].done.id === id) return i; return -1; }
var R_OFF = rowIx('off'), R_CD = rowIx('cd'), R_FOLLOW = R_CD + 1, R_ACC = R_CD + 2, R_440 = R_CD + 3;
/* the injections that edit the list (the rest edit the route or the plant) */
if (INJ === 'setup_fail') DEF.setup = [{ action: 'inject_failure', failure_id: 'stuck_porv_open', severity: 1 }];
if (INJ === 'no_and') delete ROWS[R_CD][3].done.and;
if (INJ === 'no_after_boil') delete ROWS[R_CD][3].done.after;
if (INJ === 'sev2') DEF.events[0].commands[0].severity = 0.02;
if (INJ === 'sev40') DEF.events[0].commands[0].severity = 0.40;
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
 * `o.rcp` false leaves the pumps on; `o.cd` 'ramp' | 'man100' | 'type_only' | null. */
function ride(seed, o) {
  var q = boot(seed); to(q, 2); q.handleCommand({ action: 'begin_start_script' });
  var t0 = q.assembleSnapshot().metadata.start_script.starts_at, chk = {};
  var r = { crit: null, off: null, ctmtAl: null, eccs: null, unc: 0, dmg: false, clad: 0, inv7200: null, maxSub: 0, maxL: 0, end: null, ramping: null, rate: 0, sub30: null, at: {} };
  q.timeAcceleration = 60;
  var win = [], cdDone = false;
  function siCause(o, d) { if (!o || d > 3) return undefined; if (o.si_cause) return o.si_cause; for (var k in o) if (o[k] && typeof o[k] === 'object' && k !== 'parent') { var c = siCause(o[k], d + 1); if (c) return c; } return undefined; }
  for (var t = 0; t <= o.end; t++) {
    var z = to(q, t0 + t), ts = z.true_state, P = psig(ts.pressure_mpa), Ps = psig(ts.steam_pressure_mpa);
    if (r.crit === null && ts.eccs_pumps_running && ts.pump_running && P - Ps < 210) r.crit = t;
    if (o.rcp && r.crit !== null && r.off === null && t >= r.crit + 30) { q.handleCommand({ action: 'set_rcp', running: false }); r.off = t; }
    if (o.cd && !cdDone && t >= 600) { cdDone = true;
      if (o.cd === 'man100') q.handleCommand({ action: 'set_steam_dump', mode: 'manual', pct: 100 });
      else {
        if (o.cd !== 'type_only' || INJ === 'with_auto') q.handleCommand({ action: 'set_steam_dump', mode: 'auto' });
        if (o.cd !== 'auto_only') q.handleCommand({ action: 'set_steam_dump_setpoint', mpa: 135 / 145.038 });
      } }
    if (r.ctmtAl === null && z.alarms.some(function (a) { return a.id === 'ctmt_press_hi' && a.state !== 'clear'; })) r.ctmtAl = t;
    if (r.eccs === null && ts.eccs_pumps_running) { r.eccs = t; r.siCause = siCause(q.engine, 0); }
    (z.metadata.start_script.done || []).forEach(function (i) { if (chk[i] == null) chk[i] = t; });
    r.unc = Math.max(r.unc, ts.core_uncovered_frac); r.dmg = r.dmg || ts.fuel_damaged; r.clad = Math.max(r.clad, F(ts.clad_temp_c));
    if (chk[rowIx('boil')] != null && chk[R_440] == null) r.gap = Math.max(r.gap || 0, Math.abs(P - Ps));
    if (chk[rowIx('boil')] != null) { r.maxSub = Math.max(r.maxSub, ts.subcooling_c * 1.8); r.maxL = Math.max(r.maxL, ts.pzr_level_pct); }
    if (t === 900) r.ramping = z.control_state.steam_dump_ramping === true;
    if (t === 7200) r.inv7200 = ts.core_inventory_pct;
    if (t === 1800) r.sub30 = ts.subcooling_c * 1.8;
    win.push(F(ts.tavg_c)); if (win.length > 601) win.shift();
    if (t >= 900 && win.length === 601) r.rate = Math.max(r.rate, (win[0] - win[600]) * 6);   // degF/h over 10 min, from 5 min after the press
    if (t === o.end) r.end = { sub: ts.subcooling_c * 1.8, L: ts.pzr_level_pct, cet: F(ts.t_core_exit_c), P: P };
  }
  r.chk = chk; r.q = q;
  return r;
}
var TYP = { rcp: true, cd: INJ === 'no_cd' ? null : INJ === 'man100' ? 'man100' : INJ === 'auto_only' ? 'auto_only' : 'ramp' };
var typ = {};
[42, 7].forEach(function (seed) {
  var r = typ[seed] = ride(seed, { end: seed === 42 ? 9000 : 4600, rcp: TYP.rcp, cd: TYP.cd });
  var off = ROWS.map(function (row, i) { var p = printed(row), c = r.chk[i]; return c == null ? 'row ' + i + ' never' : Math.abs(c - p) > Math.max(45, 0.05 * p) ? 'row ' + i + ' at ' + mmss(c) + ' prints ' + row[0] : null; }).filter(Boolean);
  ck('seed ' + seed + ': every row checks off within 45 s (or 5 %) of the time it prints', !off.length, off.join('; ') || ROWS.map(function (x, i) { return mmss(r.chk[i]); }).join(' '), 'no_after_boil');
  /* MEASURED: CONTAINMENT PRESSURE HIGH at 0:55, ECCS at 1:01; nothing commanded before it. */
  /* The row says steam in the building set it off: the latched SI cause is the containment-pressure channel. A stuck
   * PORV in place of the break (INJECT=porv) leaks into the relief tank, so another channel starts SI and this reds. */
  ck('seed ' + seed + ': ECCS starts by itself on CONTAINMENT PRESSURE HIGH (cause si_hi_ctmt_press), inside the first 90 s', r.siCause === 'si_hi_ctmt_press' && r.ctmtAl !== null && r.ctmtAl <= r.eccs && r.eccs < 90,
     'alarm ' + mmss(r.ctmtAl) + ', ECCS ' + mmss(r.eccs) + ', cause ' + r.siCause, 'porv');
  /* MEASURED 1:43 (seed 42) and 1:46 (seed 7). The row prints 2 min; the route presses 30 s after. */
  ck('seed ' + seed + ': the RCP rule (ECCS running, plant minus SG pressure under 210 psi) is met between 1:30 and 2:00', r.crit !== null && r.crit >= 90 && r.crit <= 120, mmss(r.crit), 'sev2');
  ck('seed ' + seed + ': the core never uncovers, the fuel is undamaged, cladding never above 660 degF', r.unc === 0 && !r.dmg && r.clad < 660, r.unc.toFixed(4) + ', ' + r.clad.toFixed(0) + ' degF', 'sev40');
  /* MEASURED: the boiling loop's pressure is its steam's; the row 'Primary pressure follows steam pressure down' and
   * Manuals/02 section 5.6 say so. INJECTION no_cd: hands off the gap still holds, so this one is proven by gap_cut. */
  ck('seed ' + seed + ': from the boil to 440 psi, primary pressure stays within about 50 psi of steam pressure (MEASURED 49.2)', r.gap != null && r.gap < (INJ === 'gap_cut' ? 40 : 52), (r.gap || 0).toFixed(1) + ' psi', 'gap_cut');
  ck('seed ' + seed + ': by the end of the ride every row is checked', Object.keys(r.chk).length === ROWS.length, Object.keys(r.chk).join(), 'no_cd');
  if (seed === 42) {
    ck('15 min: the dump card reads RAMPING (pressure mode walking down to the typed 135)', r.ramping === true, String(r.ramping), 'auto_only');
    /* THE END LINE. MEASURED at 2 h 30 min: subcooling 0, pressurizer 0 %, core exit 417 degF, 284 psig. And from the boil
     * on, subcooling never passes 18 degF nor pressurizer level 10 % (the corpus's only cut-back criteria, Ginna UFSAR ch15
     * pp. 175-176): MEASURED max 0.0 degF and 3.3 %. */
    ck('the end line: at 2 h 30 min subcooling and pressurizer level read 0 and core exit is above 410 degF; neither cut-back criterion was ever met',
       r.end.sub < 0.5 && r.end.L < 1 && r.end.cet > 410 && r.maxSub < 18 && r.maxL < 10,
       'sub ' + r.end.sub.toFixed(1) + ' degF, L ' + r.end.L.toFixed(1) + ' %, CET ' + r.end.cet.toFixed(0) + ' degF, ' + r.end.P.toFixed(0) + ' psig; max sub ' + r.maxSub.toFixed(1) + ' degF, max L ' + r.maxL.toFixed(1) + ' %', 'man100');
  }
});

/* 3. HANDS OFF (the first mistake route): no RCP trip, no cooldown. MEASURED seed 42: the player's rows never tick;
 * the accumulators at 82:46 (24 min later) and 440 psi at 99:19 (25 min later); the core covered. */
var ho = ride(42, { end: 6100, rcp: false, cd: INJ === 'hands_cools' ? 'ramp' : null });
ck('hands off: the RCP, steam-dump and pressure-follows rows never check', ho.chk[R_OFF] == null && ho.chk[R_CD] == null && ho.chk[R_FOLLOW] == null,
   [R_OFF, R_CD, R_FOLLOW].map(function (i) { return mmss(ho.chk[i]); }).join(' '), 'no_and');
var dA = ho.chk[R_ACC] - typ[42].chk[R_ACC], d4 = ho.chk[R_440] - typ[42].chk[R_440];
ck('hands off: the accumulators and 440 psi come 20-30 min later than on the route, the core still covered', dA >= 1200 && dA <= 1800 && d4 >= 1200 && d4 <= 1800 && ho.unc === 0,
   'accumulators ' + mmss(ho.chk[R_ACC]) + ' (+' + mmss(dA) + '), 440 psi ' + mmss(ho.chk[R_440]) + ' (+' + mmss(d4) + ')', 'hands_cools');

/* 4. RCPs LEFT ON, cooldown as the list (the second mistake route; the RCP row's honesty). MEASURED seed 42: the core
 * stays covered with cladding at its 655 degF at-power peak either way; 440 psi at 85:07, 11 min after the route;
 * and at 2 h the system holds 106 % of its water against the route's 63 %. That last is the RCP trip costing something
 * at this size (DESIGN_COMPANION 8.55; the 10-40 % case is #946). Pinned so a plant change that moves it reddens here. */
var rc = ride(42, { end: 7300, rcp: INJ === 'rcpon_off', cd: 'ramp' });
var d4r = rc.chk[R_440] - typ[42].chk[R_440];
ck('RCPs left on: core covered and peak cladding within 1 degF of the route\'s', rc.unc === 0 && !rc.dmg && Math.abs(rc.clad - typ[42].clad) < 1, rc.clad.toFixed(1) + ' vs ' + typ[42].clad.toFixed(1) + ' degF', 'sev40');
ck('RCPs left on: 440 psi comes 5-20 min later, and at 2 h the system holds over 95 % of its water against the route\'s under 75 %',
   d4r >= 300 && d4r <= 1200 && rc.inv7200 > 95 && typ[42].inv7200 < 75, '+' + mmss(d4r) + ', ' + rc.inv7200.toFixed(0) + ' % vs ' + typ[42].inv7200.toFixed(0) + ' %', 'rcpon_off');

/* 5. A COOLDOWN FAR PAST THE LIMIT (the third mistake route): dumps in MAN at 100 % at 10 min. MEASURED: over 1,300 degF/h
 * and subcooling back by 30 min, the only route found to the cut-back criteria — at 13x the 100 degF/h limit. */
var fa = ride(42, { end: 1800, rcp: true, cd: INJ === 'fast_ramp' ? 'ramp' : 'man100' });
ck('dumps in MAN at 100 %: Tavg falls faster than 500 degF/h and subcooling is above 50 degF at 30 min', fa.rate > 500 && fa.sub30 > 50, fa.rate.toFixed(0) + ' degF/h, ' + fa.sub30.toFixed(0) + ' degF', 'fast_ramp');

/* 6. THE COOLDOWN ROW MEANS WHAT IT SAYS: 135 typed with the dump still in TAVG moves nothing (TAVG ignores the box). */
var ty = ride(42, { end: 1500, rcp: true, cd: 'type_only' });
ck('135 typed without pressing AUTO: the steam-dump and pressure-follows rows stay unchecked at 25 min', ty.chk[R_CD] == null && ty.chk[R_FOLLOW] == null, mmss(ty.chk[R_CD]), 'with_auto');

console.log('\nSMALL-BREAK LOCA: ' + (pass + fail) + ' checks, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
