/* endurance_stack_lib.js — the shipped PWR held hands-off for a plant-day at the FULL STACK (#883).
 *
 * The parts, one condition each: run_pwr2_endurance_stack.js (hot_full_power, load follow), _b (low_power),
 * _c (hot_shutdown), _d (cold_shutdown), _e (hot_zero_power), _f (50_percent). This file is not a runner.
 *
 * LAYER: SimulationService (M4 + M5 + M6), shipped lineup, 60x, `tick()` driven (never start()).
 * run_pwr2_endurance.js is engine-direct and rides 30-90 min; this rides 24 plant-hours.
 *
 * MEASURED 2026-12-21, seeds 42 and 7, 24 plant-h each (the band numbers below come from these):
 *   holding (hot_full_power, 50_percent, hot_zero_power): 12-24 h fitted slope <= 0.031 degF/hr,
 *     0.018 psi/hr, 0.034 %/hr pressurizer level, 0.0024 %/hr SG level, 0.24 psi/hr steam
 *     pressure; hour 24 against hour 1 <= 0.46 degF, 0.83 psi, 0.50 % level, 3.6 psi steam.
 *   walking (FINDINGS, reported on #883 and #881, not approvals; asserted as walks, two-sided, so a fix or a worsening both redden):
 *     low_power     -4.24 degF/hr, -104 degF and -601 psi steam pressure in 23 h; no trip
 *     hot_shutdown  -0.71 degF/hr, -16 degF; -1.36 to -1.55 psi/hr
 *     cold_shutdown +0.03 degF/hr; -2.1 to -2.4 psi/hr, -46 to -53 psi
 *
 * INJECTION (each CLASS of check proven red, not every check on every condition): RD_ENDUR_INJECT=trip|esf|relief|alarm|boron|pressure|level|
 * rhr|heater|dilute|fastload|feed|load|norods|rods|noload  (see inject() below). RD_ENDUR_IC=<ic> rides one condition, RD_ENDUR_SEED. */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'test', 'load_pwr2.js'));
require(path.join(ROOT, 'layers', 'instructor_layer.js'));
require(path.join(ROOT, 'layers', 'simulation_service.js'));
var RD = globalThis.RD;

var HOURS = 24;
var SEED = +(process.env.RD_ENDUR_SEED || 42);
var INJECT = process.env.RD_ENDUR_INJECT || '';
var ONLY = process.env.RD_ENDUR_IC || '';
var G = '\x1b[32m', R = '\x1b[31m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';
var passed = 0, failed = 0;

function ck(id, what, ok, detail) {
  if (ok) passed++; else failed++;
  console.log('  ' + (ok ? G + 'PASS' : R + 'FAIL') + X + '  ' + id + '  ' + D + what + X +
    (detail ? '\n        ' + detail : ''));
}

var F = function (c) { return c * 9 / 5 + 32; };
var PSI = function (m) { return m * 145.038; };
/* what each sample holds, in the units the bands are written in */
var Q = {
  tavg:  ['Tavg degF', function (t) { return F(t.tavg_c); }],
  p:     ['pressure psia', function (t) { return PSI(t.pressure_mpa); }],
  pzr:   ['PZR level %', function (t) { return t.pzr_level_pct; }],
  sg:    ['SG level %', function (t) { return t.sg_level_pct; }],
  pwr:   ['power %', function (t) { return t.power_pct; }],
  sgp:   ['steam pressure psia', function (t) { return PSI(t.steam_pressure_mpa); }]
};

function boot(ic, accel) {
  var svc = new RD.SimulationService({ seed: SEED });
  var r = svc.selectPlant('pwr2', ic);
  if (r && r.type === 'error') throw new Error(r.message);
  svc.running = true;
  svc.timeAcceleration = accel;
  svc.attentionStops = false;
  return svc;
}
function cmd(svc, c) {
  var r = svc.handleCommand(c);
  if (r && (r.type === 'error' || r.type === 'blocked' || r.type === 'refused')) {
    throw new Error('command rejected: ' + JSON.stringify(c) + ' ' + (r.message || r.code || r.type));
  }
}

/* The faults the injection proofs plant, from 2 plant-h. The "walk" ones repeat hourly. */
function inject(svc, st) {
  var t = svc.simTime / 3600;
  if (!INJECT || t < 2) return;
  var cs = svc.engine.getControlState();
  if (st.boronOn && svc.simTime - st.boronOn > 60) { cmd(svc, { action: 'set_boron_adjust', rate: 0 }); st.boronOn = 0; }
  if (t < (st.next || 2)) return;
  var first = !st.next;
  st.next = (st.next || 2) + 1;
  if (INJECT === 'boron' || INJECT === 'dilute') {
    cmd(svc, { action: 'set_boron_adjust', rate: INJECT === 'boron' ? 0.02 : -0.08 }); st.boronOn = svc.simTime;
  }
  if (INJECT === 'pressure') cmd(svc, { action: 'set_pressure_setpoint', mpa: cs.pressure_setpoint - 0.012 });
  if (INJECT === 'rhr') cmd(svc, { action: 'set_rhr_hx', fraction: cs.rhr_hx_fraction + 0.01 });
  if (!first) return;
  if (INJECT === 'heater') cmd(svc, { action: 'set_heater', pct: 5 });
  if (INJECT === 'trip') cmd(svc, { action: 'scram' });
  if (INJECT === 'esf') cmd(svc, { action: 'set_hpi', active: true });
  if (INJECT === 'relief') cmd(svc, { action: 'open_porv_manual' });
  if (INJECT === 'alarm') cmd(svc, { action: 'set_load_target', mwe: 60 });
  if (INJECT === 'level') cmd(svc, { action: 'set_charging_flow', value: 0.55 });
  if (INJECT === 'feed') cmd(svc, { action: 'set_feed_pump_speed', pct: 45 });
  if (INJECT === 'load') cmd(svc, { action: 'set_load_target', mwe: cs.load_target_mwe * 0.9 });
}

function ride(ic) {
  var svc = boot(ic, 60);
  var s = svc.assembleSnapshot();
  var WATCH_FLAGS = ['hpi_active', 'eccs_pumps_running', 'accumulators_discharging', 'ctmt_spray_active',
    'afw_active', 'afw_pump_running', 'porv_open', 'sg_safety_open', 'ltop_lift', 'prt_disc_ruptured',
    'turbine_tripped', 'scrammed', 'model_held'];
  var init = {}, changed = {}, alarms = {}, samples = [], st = {}, next = 0, trip = null;
  WATCH_FLAGS.forEach(function (k) { init[k] = !!s.true_state[k]; });
  var prt0 = PSI(s.true_state.prt_pressure_mpa), prtMax = prt0;
  function sample() {
    var r = { t: svc.simTime / 3600 };
    Object.keys(Q).forEach(function (k) { r[k] = Q[k][1](s.true_state); });
    r.cst = s.true_state.cst_level_pct;
    r.mwe = s.true_state.mwe_output;
    samples.push(r);
  }
  function scan() {
    WATCH_FLAGS.forEach(function (k) {
      if (!!s.true_state[k] !== init[k] && changed[k] === undefined) changed[k] = svc.simTime / 3600;
    });
    if (s.rps_state && s.rps_state.scrammed && !trip) trip = (s.rps_state.last_trip_reason || '?') + ' at ' + (svc.simTime / 3600).toFixed(2) + ' h';
    prtMax = Math.max(prtMax, PSI(s.true_state.prt_pressure_mpa));
    (s.alarms || []).forEach(function (a) {
      if (a.state !== 'clear' && !alarms[a.id]) alarms[a.id] = { priority: a.priority, at: svc.simTime / 3600, count: 0, on: false };
      var rec = alarms[a.id], lit = a.state !== 'clear' && !a.cleared;
      if (rec) { if (lit && !rec.on) rec.count++; rec.on = lit; }
    });
  }
  scan(); sample(); next = 300;
  while (svc.simTime < HOURS * 3600 - 1e-6) {
    inject(svc, st);
    s = svc.tick();
    scan();
    if (svc.simTime >= next) { sample(); next += 300; }
  }
  return { ic: ic, init: init, changed: changed, alarms: alarms, samples: samples, trip: trip,
    prtRise: prtMax - prt0, dead: !!(svc.engine._dead || (svc.engine.sys && svc.engine.sys.beyond_model)) };
}

/* least-squares slope per plant-hour over samples with t >= from */
function slope(S, k, from) {
  var a = S.filter(function (r) { return r.t >= from - 1e-6; });
  var mt = 0, mv = 0, n = a.length;
  a.forEach(function (r) { mt += r.t / n; mv += r[k] / n; });
  var num = 0, den = 0;
  a.forEach(function (r) { num += (r.t - mt) * (r[k] - mv); den += (r.t - mt) * (r.t - mt); });
  return num / den;
}
function mean(S, k, lo, hi) {
  var a = S.filter(function (r) { return r.t >= lo - 1e-6 && r.t <= hi + 1e-6; });
  return a.reduce(function (p, r) { return p + r[k]; }, 0) / a.length;
}
var f2 = function (v) { return (v >= 0 ? '+' : '') + v.toFixed(3); };

/* ---- the checks every condition gets: nothing happens that the operator did not do ---------- */
function ckQuiet(ic, r, expected) {
  var n = ic;
  ck(n + '.no-trip', 'no reactor or turbine trip in ' + HOURS + ' h, plant never held',
    !r.trip && r.changed.scrammed === undefined && r.changed.turbine_tripped === undefined &&
    r.changed.model_held === undefined && !r.dead,
    r.trip ? 'trip: ' + r.trip : (r.changed.turbine_tripped !== undefined ? 'turbine_tripped changed at ' + r.changed.turbine_tripped.toFixed(2) + ' h' : ''));
  var esf = ['hpi_active', 'eccs_pumps_running', 'accumulators_discharging', 'ctmt_spray_active', 'afw_active', 'afw_pump_running']
    .filter(function (k) { return r.changed[k] !== undefined; });
  ck(n + '.no-esf', 'no safeguards actuation (ECCS, accumulators, containment spray; AFW stays as booted)',
    esf.length === 0, esf.map(function (k) { return k + ' changed at ' + r.changed[k].toFixed(2) + ' h'; }).join(', '));
  var rel = ['porv_open', 'sg_safety_open', 'ltop_lift', 'prt_disc_ruptured']
    .filter(function (k) { return r.init[k] || r.changed[k] !== undefined; });
  ck(n + '.no-relief', 'no relief or safety lift (PORV, SG safeties, LTOP), relief tank flat',
    rel.length === 0 && r.prtRise < 1.0, rel.join(', ') + ' PRT rise ' + r.prtRise.toFixed(2) + ' psi');
  var loud = Object.keys(r.alarms).filter(function (id) {
    var p = r.alarms[id].priority;
    return (p === 'warning' || p === 'critical') && expected.indexOf(id) < 0;
  });
  var missing = expected.filter(function (id) { return !r.alarms[id]; });
  ck(n + '.alarms', 'warning/critical alarms are exactly: ' + (expected.join(', ') || 'none'),
    loud.length === 0 && missing.length === 0,
    loud.map(function (id) { return 'NEW ' + id + ' (' + r.alarms[id].priority + ') at ' + r.alarms[id].at.toFixed(2) + ' h'; })
      .concat(missing.map(function (id) { return 'expected ' + id + ' never rose'; })).join(', '));
  console.log(D + '        alarms seen: ' + (Object.keys(r.alarms).map(function (id) {
    return id + '[' + r.alarms[id].priority + ' ' + r.alarms[id].at.toFixed(1) + ' h]'; }).join(' ') || 'none') + X);
}

/* HOLDING: [12-24 h rate limit, hour-24 vs hour-1 limit, hour-24 vs boot limit] */
var HOLD = {
  tavg: [0.10, 1.0, 1.0],
  p:    [0.50, 5.0, 25.0],    /* boot -> hour 1 the controller settles +15 psi (2235 -> 2250), measured */
  pzr:  [0.10, 1.2, 1.2],
  sg:   [0.05, 0.6, 0.8],
  pwr:  [0.02, 0.3, 1.0],
  sgp:  [0.60, 8.0, 8.0]
};
function ckHold(ic, r) {
  var S = r.samples;
  Object.keys(HOLD).forEach(function (k) {
    var L = HOLD[k], m = slope(S, k, 12), end = mean(S, k, 23, 24);
    var d1 = end - mean(S, k, 1, 2), d0 = end - S[0][k];
    ck(ic + '.hold-' + k, Q[k][0] + ': rate <= ' + L[0] + '/h over 12-24 h, hour 24 within ' + L[1] + ' of hour 1 and ' + L[2] + ' of boot',
      Math.abs(m) <= L[0] && Math.abs(d1) <= L[1] && Math.abs(d0) <= L[2],
      'rate ' + f2(m) + '/h, vs hour 1 ' + f2(d1) + ', vs boot ' + f2(d0));
  });
}

/* WALKING: the measured walk, two-sided. kind 'rate' = 12-24 h slope; 'move' = hour 24 minus hour 1 */
function ckWalk(ic, r, k, kind, lo, hi) {
  var S = r.samples;
  var v = kind === 'rate' ? slope(S, k, 12) : mean(S, k, 23, 24) - mean(S, k, 1, 2);
  ck(ic + '.walk-' + k + '-' + kind, 'FINDING: ' + Q[k][0] + (kind === 'rate' ? ' walks, 12-24 h rate' : ' moves, hour 1 to 24') +
    ' in [' + lo + ', ' + hi + ']' + (kind === 'rate' ? '/h' : ''), v >= lo && v <= hi, 'measured ' + f2(v));
}
/* a quantity that does hold on a walking condition */
function ckFlat(ic, r, k, rate, move, from) {
  var S = r.samples, m = slope(S, k, 12), d = mean(S, k, 23, 24) - mean(S, k, from, from + 1);
  ck(ic + '.hold-' + k, Q[k][0] + ': rate <= ' + rate + '/h, hour 24 within ' + move + ' of hour ' + from,
    Math.abs(m) <= rate && Math.abs(d) <= move, 'rate ' + f2(m) + '/h, move ' + f2(d));
}

var CONDITIONS = {
  hot_full_power: function (ic, r) { ckQuiet(ic, r, []); ckHold(ic, r); },
  '50_percent':   function (ic, r) { ckQuiet(ic, r, []); ckHold(ic, r); },
  /* turbine_trip stands from boot because the turbine is tripped in Mode 3 */
  hot_zero_power: function (ic, r) {
    ckQuiet(ic, r, ['turbine_trip']); ckHold(ic, r);
    var end = r.samples[r.samples.length - 1].cst, c = slope(r.samples, 'cst', 12);
    ck(ic + '.cst', 'condensate tank: 80 % falls to about 63 % by hour 6 (AFW feeding), then holds',
      end > 60 && end < 67 && Math.abs(c) <= 0.05, 'hour 24 ' + end.toFixed(2) + ' %, rate ' + f2(c) + ' %/h');
  },
  low_power: function (ic, r) {
    ckQuiet(ic, r, ['low_tavg']);
    var at = r.alarms.low_tavg ? r.alarms.low_tavg.at : NaN;
    ck(ic + '.low-tavg-time', 'FINDING: LO TAVG warns between 3 and 7 h on an untouched plant', at >= 3 && at <= 7, at.toFixed(2) + ' h');
    /* 6 / 8 / 16 activations (seeds 99 / 42 / 7) with no reset differential; 1 on each with 1 degF */
    var n = r.alarms.low_tavg ? r.alarms.low_tavg.count : 0;
    ck(ic + '.low-tavg-once', 'LO TAVG comes in once as Tavg walks through it, not once per noise crossing', n === 1, n + ' activation(s)');
    ckWalk(ic, r, 'tavg', 'rate', -5.5, -3.0);
    ckWalk(ic, r, 'tavg', 'move', -125, -85);
    ckWalk(ic, r, 'sgp', 'rate', -25, -14);
    ckWalk(ic, r, 'sgp', 'move', -700, -500);
    ckFlat(ic, r, 'p', 0.8, 8, 1);
    ckFlat(ic, r, 'pzr', 0.1, 1.0, 6);      /* level settles onto its program over the first 6 h */
    ckFlat(ic, r, 'sg', 0.05, 0.6, 1);
    ckFlat(ic, r, 'pwr', 0.02, 0.3, 1);
  },
  hot_shutdown: function (ic, r) {
    ckQuiet(ic, r, []);
    /* -0.90..-0.50 and -20..-12 until 2026-12-26 (#863): it made no heat and cooled on the charging stream. MEASURED with 230 kW of decay heat and
     * HX SPLIT at 1.7 %: -0.125 degF/h, -3.5 degF in 23 h */
    ckWalk(ic, r, 'tavg', 'rate', -0.30, 0.05);
    ckWalk(ic, r, 'tavg', 'move', -7, -1);
    ckWalk(ic, r, 'p', 'rate', -2.3, -0.7);
    ckWalk(ic, r, 'p', 'move', -60, -5);   /* -45..-18 -> -60..-5 (2026-12-23, #855 / #865): MEASURED -46 on this seed and -14 on seed 42, heaters in hand at the 14 kW idle; at 11.8 kW it lost 97 */
    ckFlat(ic, r, 'pzr', 0.1, 0.6, 1);
    ckFlat(ic, r, 'sg', 0.05, 0.6, 1);
  },
  cold_shutdown: function (ic, r) {
    ckQuiet(ic, r, []);
    /* 0.1..0.35 and 2.5..7 until 2026-12-26 (#863): the preset made no heat and only the idle heaters' 4 kW warmed it. RHR now carries its 230 kW of
     * decay heat at HX SPLIT 10 %, and Tavg stands: MEASURED -0.004 degF/h, +0.29 degF in 23 h. */
    ckWalk(ic, r, 'tavg', 'rate', -0.10, 0.10);
    ckWalk(ic, r, 'tavg', 'move', -1.5, 1.5);
    ckWalk(ic, r, 'p', 'rate', -3.5, -1.0);
    ckWalk(ic, r, 'p', 'move', -70, -30);
    ckFlat(ic, r, 'pzr', 0.1, 0.6, 1);
    ckFlat(ic, r, 'sg', 0.05, 0.6, 1);
  }
};

/* ---- load follow -------------------------------------------------------------------------- */
/* Ride from hot_full_power at 10x. `steps` = [[minutes, LOAD MWe]...]; `rods` = a scripted
 * operator on the manual rod switch: every 20 s, if Tavg is more than 1.5 degF off the program
 * (546.8 no load to 580.1 full power), nudge toward it. The bank starts 21 steps below full out (606 of 627) and is stopped 3 short of the
 * top: full out raises ROD BANK FULL OUT (xenon after half an hour at half power eats the margin). */
function follow(steps, rods) {
  var svc = boot('hot_full_power', 10);
  var s = svc.assembleSnapshot(), nextOp = 0, out = { legs: [], alarms: {}, safetyAt: null, trip: null, tripAt: null };
  var top = s.control_state.rod_groups[0].max_steps - 3;
  if (INJECT === 'fastload') cmd(svc, { action: 'set_load_rate', mwe_per_min: 200 });
  steps.forEach(function (leg) {
    if (leg[1] !== null && INJECT !== 'noload') cmd(svc, { action: 'set_load_target', mwe: leg[1] });
    var end = svc.simTime + leg[0] * 60;
    while (svc.simTime < end - 1e-6) {
      if (rods && svc.simTime >= nextOp) {
        nextOp = svc.simTime + 20;
        var e = F(s.instruments.tavg) - (546.8 + 33.3 * s.true_state.load_target_mwe / 100);
        var bank = s.control_state.rod_groups[0].steps;
        var n = Math.max(1, Math.min(4, Math.round(Math.abs(e) / 2)));
        if (e > 1.5) cmd(svc, { action: 'rod_nudge', group_id: 'control_rods', steps: -n });
        else if (e < -1.5 && bank < top) cmd(svc, { action: 'rod_nudge', group_id: 'control_rods', steps: Math.min(n, top - bank) });
      }
      s = svc.tick();
      if (s.true_state.sg_safety_open && out.safetyAt === null) out.safetyAt = svc.simTime / 60;
      if (s.rps_state.scrammed && !out.trip) { out.trip = s.rps_state.last_trip_reason || '?'; out.tripAt = svc.simTime / 60; }
      (s.alarms || []).forEach(function (a) {
        if (a.state !== 'clear' && !out.alarms[a.id]) out.alarms[a.id] = { priority: a.priority, at: svc.simTime / 60 };
      });
    }
    var t = s.true_state;
    out.legs.push({ load: t.load_target_mwe, mwe: t.mwe_output, pwr: t.power_pct, tavg: F(t.tavg_c), cst: t.cst_level_pct });
  });
  return out;
}
function legText(o) {
  return o.legs.map(function (l) { return 'LOAD ' + l.load.toFixed(0) + ' -> ' + l.mwe.toFixed(1) + ' MWe, ' + l.pwr.toFixed(1) + ' % power'; }).join('; ');
}
/* `want` = the LOAD the script asked for at the end of each leg. Grading against `l.load` alone passed with every
 * load command swallowed (critic, 2026-12-21): 100 -> 100 -> 100 MWe "follows" itself. */
function follows(o, want) {
  return o.legs.length === want.length && o.legs.every(function (l, i) {
    return Math.abs(l.load - want[i]) <= 0.5 && Math.abs(l.mwe - want[i]) <= 0.5 && Math.abs(l.pwr - want[i]) <= 3.0;
  });
}
function loadFollow() {
  console.log('\n' + B + 'LOAD FOLLOW at the shipped 2 MWe/min (full stack)' + X);
  var rods = INJECT !== 'norods';
  var a = follow([[5, null], [35, 70], [35, 100]], false);
  ck('lf-mtc-100-70-100', 'rods untouched, 100 -> 70 -> 100: power follows the load on temperature feedback alone, no safety lift, no trip',
    follows(a, [100, 70, 100]) && a.safetyAt === null && !a.trip, legText(a) + (a.safetyAt !== null ? '; SG safety at ' + a.safetyAt.toFixed(1) + ' min' : ''));
  var b = follow([[5, null], [35, 50], [35, 100]], rods);
  ck('lf-rods-100-50-100', 'operator holds Tavg on program with the rods, 100 -> 50 -> 100: power follows, no safety lift, no trip, no warning',
    follows(b, [100, 50, 100]) && b.safetyAt === null && !b.trip && !Object.keys(b.alarms).some(function (id) { return b.alarms[id].priority !== 'caution' && b.alarms[id].priority !== 'status'; }),
    legText(b) + (b.safetyAt !== null ? '; SG safety at ' + b.safetyAt.toFixed(1) + ' min' : '') + (b.trip ? '; trip ' + b.trip : ''));
  var c = follow([[5, null], [45, 50], [50, null]], INJECT === 'rods');
  /* at the old default of 5 MWe/min: safety at 10 to 20 min, trip at 50 to 75; 2 since 2026-12-28 */
  var at30 = c.legs[1];
  ck('lf-handsoff-50-safety', 'FINDING: rods untouched, LOAD 50: SG safety valves lift at 20-35 min and power stays above 58 %',
    c.safetyAt !== null && c.safetyAt >= 20 && c.safetyAt <= 35 && at30.pwr > 58 && at30.pwr < 70,
    'safety at ' + (c.safetyAt === null ? 'never' : c.safetyAt.toFixed(1) + ' min') + ', power ' + at30.pwr.toFixed(1) + ' % at LOAD 50');
  ck('lf-handsoff-50-trip', 'FINDING: left there, the plant trips on SG low-low level between 70 and 95 min with the condensate tank drained',
    c.trip === 'sg_lolo_level' && c.tripAt >= 70 && c.tripAt <= 95 && c.legs[2].cst < 5,
    c.trip ? 'trip "' + c.trip + '" at ' + c.tripAt.toFixed(1) + ' min, CST ' + c.legs[2].cst.toFixed(1) + ' %' : 'no trip');
}

function run(name, ics, withLoadFollow) {
  console.log(B + name + X + D + '  full stack, seed ' + SEED + ', ' + HOURS + ' plant-h per condition' +
    (INJECT ? ', INJECT=' + INJECT : '') + X);
  ics.forEach(function (ic) {
    if (ONLY && ONLY !== ic) return;
    console.log('\n' + B + ic + X);
    var t0 = Date.now();
    var r = ride(ic);
    CONDITIONS[ic](ic, r);
    console.log(D + '        ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s wall' + X);
  });
  if (withLoadFollow && (!ONLY || ONLY === 'load_follow')) loadFollow();
  console.log('\n' + B + 'Result: ' + passed + ' passed, ' + failed + ' failed' + X);
  process.exit(failed ? 1 : 0);
}
module.exports = { run: run };
