/*
 * run_pwr2_ctmt_esf.js — THE CONTAINMENT ENGINEERED SAFETY FEATURES, ON THE PLANT. (#784)
 *
 * Containment spray, the containment recirculation fan coolers and the steam-line isolation that
 * shares their bistable, built as AUTO-ONLY systems inside the PWR2 engine
 * *(OWNER RULING, 2026-09-21: "Authorise it — auto-only (Recommended)")*. No board control, no
 * player lever, no new operator command: the only way this plant runs a spray pump is for the
 * plant to decide to, so the only way to test it is to ride a casualty.
 *
 * ---------------------------------------------------------------------------------------------
 * WHY THIS RUNNER IS SHAPED THE WAY IT IS. Four traps, each of which has cost this repo a
 * shipped defect, and each of which a containment-spray gate walks straight into:
 *
 * 1. **IT GATES THE EFFECT, NEVER THE WRITE.** A check that asserts `spray_active === true`, or
 *    that a driver was handed to the containment layer, is a DARK WIRE — #507 wave 6 shipped
 *    three that way and #540 a fourth for six days. Every actuation check here is paired with a
 *    PRESSURE check: containment psig at a fixed time, measured against the same ride with the
 *    mechanism neutered. The actuation timings are reported, but the thing that must move is the
 *    building.
 *
 * 2. **EACH HALF IS SEPARATELY SUFFICIENT TO FAIL** (#295, #545). Spray and the fan coolers both
 *    lower containment pressure, so a one-sided injection lies: break spray and the fans still
 *    bring the peak down, and a check on the peak alone stays green. Band 2 is therefore a
 *    FOUR-WAY decomposition — neither, fans only, spray only, both — and it asserts the ORDER of
 *    the four peaks, which no single half can satisfy on its own.
 *
 * 3. **THE DE-ENERGIZATION IS IN THE DELIVERY, NOT THE DEMAND** (#200/#329/#332). Band 3 rides a
 *    station blackout: the demand must STAND with nothing coming out of the nozzles. A model
 *    that un-actuated the signal on losing AC would look identical on the pressure trace and
 *    would heal itself the moment a bus came back.
 *
 * 4. **A "NOTHING HAPPENS ON A HEALTHY PLANT" CHECK PINS A NON-EVENT.** Band 4 is a
 *    BIFURCATION, not an absence: the same runner has already proved on band 1 that these
 *    systems CAN fire, so the healthy-plant leg is a second branch of a measurement rather than
 *    a claim nothing can falsify.
 *
 * ---------------------------------------------------------------------------------------------
 * THE MUTATION SELF-TEST IS A CHILD PROCESS, and that is not incidental. These are full-stack
 * rides through the service, so the mutation has to reach the ENGINE SOURCE — a runtime constant
 * nudge can prove a setpoint is read but cannot prove a wiring line exists. The runner copies
 * `engines/pwr2` to a temp directory, patches one line, and re-invokes itself with `--probe` so
 * the mutated tree is loaded from scratch in a clean process. A mutation whose anchor text no
 * longer matches is reported BLIND, not caught — an orphaned anchor is a mutation that stopped
 * testing anything (#501–#504).
 *
 *   node test/run_pwr2_ctmt_esf.js
 *   node test/run_pwr2_ctmt_esf.js --no-mutations     (checks only, ~40 s)
 */
'use strict';
var fs = require('fs');
var path = require('path');
var os = require('os');
var cp = require('child_process');

var ROOT = path.join(__dirname, '..');
var ARGV = process.argv.slice(2);
var PROBE = (function () {
  for (var i = 0; i < ARGV.length; i++) if (ARGV[i] === '--probe') return ARGV[i + 1];
  return null;
})();
var NO_MUT = ARGV.indexOf('--no-mutations') >= 0;

/* #929's rides (`solveRide`). RE-CHOSEN 2026-12-23 (#946): the choked break lets the water out about a quarter as fast, and the old
 * nine (severity 0.2 to 1.0, 8 to 30 min) no longer emptied the plant (13 to 30 %, 0.0 GJ refused), so with the defect put back
 * nothing froze. These nine come from 95 rides at severity 0.85 to 1.0, 16 to 30 min, each run on this plant and with the ring
 * solve taken out. Without it rides 0 and 6 FREEZE (450 and 781 s) and the others misplace up to 16 kg and 290 MJ in a step.
 * The energy is counted as the kilograms the nodes gave up (PWR2_VALIDATION 142.5). */
var SOLVE_RIDES = [
  { seed: 9021, secs: 1400, ev: [[20, 'large_loca', 0.9], [22, 'station_blackout', 1]] },          /* freezes without the solve, 450 s */
  { seed: 2185, secs: 1500, ev: [[30.5, 'large_loca', 1], [120.5, 'station_blackout', 1]] },       /* emptiest: 0.3 % */
  { seed: 9063, secs: 1400, ev: [[20, 'large_loca', 1], [22, 'station_blackout', 1]] },
  { seed: 42, secs: 1800, ev: [[20, 'large_loca', 1]] },      /* the break alone: a heat exchange worked at the wrong temperature makes 5 GJ */
  { seed: 9021, secs: 1400, ev: [[20, 'large_loca', 0.9], [110, 'station_blackout', 1]] }          /* the tubes refuse most heat: 0.22 GJ */
  , { seed: 9063, secs: 1500, accel: 60, ev: [[20, 'large_loca', 1], [22, 'station_blackout', 1], [22, 'afw_failure', 1]] }
  /* power back after the fuel has made hydrogen */
  , { seed: 303, secs: 1300, ev: [[20, 'large_loca', 0.92], [22, 'station_blackout', 1], [22, 'afw_failure', 1], [900, 'station_blackout', null]] }
  , { seed: 9021, secs: 1400, ev: [[20, 'large_loca', 1], [22, 'station_blackout', 1], [22, 'afw_failure', 1], [900, 'station_blackout', null]] }
  , { seed: 42, secs: 2100, ev: [[20, 'large_loca', 0.92], [22, 'station_blackout', 1], [22, 'afw_failure', 1], [900, 'station_blackout', null]] }
  /* the vessel has to REFILL once injection runs: hydrogen that leaves the cold leg only with steam holds its room, and the
     injected water goes out of the break (PWR2_VALIDATION 142.9): 0.7 % of rated at the least against 9.9 */
  /* #970: power back at 10 min, before the fuel is damaged. With the ring solved only where a node's mass jumps, the hot leg's flow
   * went back and forth every step from 527 s nearly to the end and the fuel failed at 1,444 s; solved, at 1,849 */
  , { seed: 303, secs: 1700, ev: [[20, 'large_loca', 0.7], [22, 'station_blackout', 1], [22, 'afw_failure', 1], [600, 'station_blackout', null]] }
  /* #970: one break, two noise seeds: the fuel must fail at one time */
  , { seed: 101, secs: 1750, pair: 0, ev: [[20, 'large_loca', 0.45], [22, 'station_blackout', 1], [22, 'afw_failure', 1]] }
  , { seed: 977, secs: 1750, pair: 1, ev: [[20, 'large_loca', 0.45], [22, 'station_blackout', 1], [22, 'afw_failure', 1]] }
];
var SWING_RIDE = 9;
var PSI_PER_MPA = 145.0377;
function psig(mpa) { return mpa * PSI_PER_MPA - 14.696; }
function degF(c) { return c * 9 / 5 + 32; }

/* ------------------------------------------------------------------ THE PROBE (child process) */
/* Loads a PWR2 engine tree (possibly mutated) through the real service and rides three
 * casualties, printing one JSON line. Everything the checks need is measured here; the parent
 * never re-derives a number the probe did not report. */
function probe(engDir) {
  global.window = global;
  var LAYERS = path.join(ROOT, 'layers');
  require(path.join(ROOT, 'engines', 'load_mode.js'));
  require(path.join(ROOT, 'engines', 'pwr', 'pwr_config.js'));
  require(path.join(LAYERS, 'control', 'control_kernel.js'));
  require(path.join(LAYERS, 'control', 'pwr_control.js'));
  ['pwr_instruments'].forEach(function (f) {
    require(path.join(ROOT, 'engines', 'pwr', f + '.js'));
  });
  ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
   'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
   'pwr2_condenser', 'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection',
   'pwr2_pressurizer', 'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr',
   'pwr2_true_state', 'pwr2_instruments', 'pwr2_feedwater', 'pwr2_engine', 'pwr2_shell'
  ].forEach(function (f) { require(path.join(engDir, f + '.js')); });
  require(path.join(LAYERS, 'instructor_layer.js'));
  require(path.join(LAYERS, 'simulation_service.js'));
  var RD = globalThis.RD, P2 = RD.pwr2;

  /* ⚠ NEVER svc.start() — it arms setTimeout(broadcastMs) and advances in WALL time. */
  function ride(opts) {
    var svc = new RD.SimulationService({ seed: 0xC7E84 });
    svc.selectPlant('pwr2', opts.ic || 'hot_full_power', null, undefined);
    svc.running = true; svc.timeAcceleration = 1; svc.attentionStops = false;
    var k;
    for (k = 0; k < 20; k++) svc.tick();
    (opts.inject || []).forEach(function (inj) {
      svc.handleCommand({ action: 'inject_failure', failure_id: inj.id, severity: inj.sev });
    });
    var o = { peak: 0, peak_t: 0, peak_T: 0, at_end: 0, at_end_T: 0, end_t: 0,
              cross_si: null, cross_hihi: null, si: null, msiv: null, cse: null, cse_p: null,
              spray_demand: null, spray: null, fan_demand: null, fan: null,
              spray_kgs_max: 0, fan_kW_max: 0, spray_mass: 0, fan_energy: 0, fan_units_max: 0, fan_units_last: null,
              demand_no_delivery_s: 0, floored: false, clamped: false,
              si_row: null, hihi_row: null, si_blocked_but_armed: null };
    var N = Math.round((opts.secs || 300) / 0.1), tailA = [], tailB = [];
    function mean(a) { return a.reduce(function (x, y) { return x + y; }, 0) / a.length; }
    for (k = 0; k < N; k++) {
      svc.tick();
      var ts = svc.engine.getTrueState(), t = svc.simTime, eng = svc.engine.eng;
      var p = ts.containment_pressure_mpa;
      if (p > o.peak) { o.peak = p; o.peak_t = t; }
      if (ts.containment_temp_c > o.peak_T) o.peak_T = ts.containment_temp_c;
      if (o.cross_si === null && p >= P2.protection.CTMT_ESF.si_mpa) o.cross_si = t;
      if (o.cross_hihi === null && p >= P2.protection.CTMT_ESF.hihi_mpa) o.cross_hihi = t;
      if (o.si === null && (eng.pt && eng.pt.si === true)) o.si = t;
      if (o.msiv === null && ts.msiv_open === false) o.msiv = t;
      if (o.cse === null && eng.pt && eng.pt.cse === true) { o.cse = t; o.cse_p = p; }
      if (o.spray_demand === null && ts.ctmt_spray_demand === true) o.spray_demand = t;
      if (o.spray === null && ts.ctmt_spray_active === true) o.spray = t;
      if (o.fan_demand === null && ts.ctmt_fan_safety === true) o.fan_demand = t;
      if (o.fan === null && ts.ctmt_fan_active === true) o.fan = t;
      /* THE EFFECT the two systems are actually having, off the containment result itself */
      var cr = eng._lastCtr || null;
      if (cr) {
        if (cr.spray_kgs > o.spray_kgs_max) o.spray_kgs_max = cr.spray_kgs;
        if (cr.fan_kW > o.fan_kW_max) o.fan_kW_max = cr.fan_kW;
        /* #894: how many units the containment layer actually ran, normal or realigned */
        o.fan_units_last = cr.fan_units;
        if (!(cr.fan_units <= (o.fan_units_max || 0))) o.fan_units_max = cr.fan_units;
        o.spray_mass = cr.spray_mass_kg; o.fan_energy = cr.fan_energy_kJ;
        if (cr.solver_floored) o.floored = true;
        if (cr.solver_clamped) o.clamped = true;
      }
      /* the #200 split, MEASURED as a duration rather than sampled once */
      if (ts.ctmt_spray_demand === true && ts.ctmt_spray_active === false) o.demand_no_delivery_s += 0.1;
      o.at_end = p; o.at_end_T = ts.containment_temp_c; o.end_t = t;
      if (k >= N - 500) tailA.push(p);
    }
    /* THE TAIL, for `eff-turns-over` alone: nothing above is sampled past `secs`, so every other check reads
     * the ride it always did. 50 s means, 0.1 s samples. CTMT_SHORT: a mutation that does not name it skips it. */
    if (opts.tail && !process.env.CTMT_SHORT) {
      for (; k < Math.round(opts.tail / 0.1); k++) {
        svc.tick();
        if (k >= Math.round(opts.tail / 0.1) - 500) tailB.push(svc.engine.getTrueState().containment_pressure_mpa);
      }
      o.early = mean(tailA); o.late = mean(tailB);
    }
    o.held = svc.engine.getTrueState().model_held === true ? String(svc.engine.getTrueState().model_held_why) : null;
    o.held_t = svc.simTime;
    var rows = (svc.engine.eng.rpsReport || {}).functions || [];
    rows.forEach(function (r) {
      if (r.id === 'si_hi_ctmt_press') o.si_row = { sp: r.setpoint, avail: r.available, armed: r.armed };
      if (r.id === 'ctmt_hihi_press') o.hihi_row = { sp: r.setpoint, avail: r.available, armed: r.armed };
    });
    return o;
  }

  /* #929 — THE RIDES THAT BROKE THE PRESSURE SOLVE, and what a solve that works leaves behind, asked of the state before and
   * after every core step and not of the engine's own report: no freeze; every kilogram placed (`miss`, stored mass less the
   * inventory it should hold); the primary not far below the containment it is open to (`below`, psi); and the energy the
   * step made or lost, net over the ride (`net`, GJ). WHICH ride freezes is a branch (#543, #588); that none does is
   * the claim, and the other three do not depend on the branch. `ev` is [seconds, failure, severity, or null to clear]. */
  function solveRide(o) {
    var C = P2.core, was = C.step, G = P2.sg, unbook = G.unbook, PSI = 145.0377;
    var r = { miss: 0, below: 0, net: 0, step: 0, inv: 1, kmol: 0, held: null, untaken: 0, unbooked: 0, astray: 0, jump: 0, end: 1, gross: 0, swing: 0, fuel: null };
    var PZ = P2.pressurizer || RD.pressurizer, pzWas = PZ.stepPressurizer, level = null;
    var svc = new RD.SimulationService({ seed: o.seed });
    svc.selectPlant('pwr2', 'hot_full_power', null, undefined);
    svc.running = true; svc.timeAcceleration = o.accel || 1; svc.attentionStops = false;
    for (var k = 0; k < 20; k++) svc.tick();
    var t0 = svc.simTime, at = 0, broke = false, hot;
    svc.engine.eng.sys.nodes.forEach(function (n, i) { if (n.id === 'hot_leg') hot = i; });
    var lastFlow = null, lastTurn = 0;
    C.step = function (y, dt, d) {
      /* seconds below half inventory in which the hot leg's flow turned back by over 50 kg/s (110 lb/s) from one step to the next */
      if (broke && y.halfEmpty) {
        var fl = y.junctionFlow.hot_leg, turn = lastFlow === null ? 0 : fl - lastFlow;
        if (turn * lastTurn < 0 && Math.min(Math.abs(turn), Math.abs(lastTurn)) > 50) r.swing += dt;
        lastTurn = turn; lastFlow = fl;
      }
      var U = C.internalEnergy(y), h = y.nodes[hot].h, x = y.M_total - C.totalMass(y) + (y.extraMass ? y.extraMass(y.P) : 0), put = 0, q = was(y, dt, d), id;
      if (q.held || !broke) return q;
      (d.sources || []).forEach(function (s) { put += s.mdot * s.h * dt; });
      for (id in (d.heats || {})) put += d.heats[id] * dt;
      for (id in (q.refused_kJ || {})) {                    /* heat a body outside the loop booked and the water did not take */
        put -= q.refused_kJ[id];
        if (d.exchanges[id].node === 'sg_primary') { r.untaken += Math.abs(q.refused_kJ[id]); r.astray -= q.refused_kJ[id]; }
      }
      /* the surge: water in was the hot leg's at the start of the step (`h_fill`), water out arrives at what the hot leg ends at
       * and the engine books the difference. Pricing both at the start read 137 MJ on a step that made under 32 (142.4). */
      var dx = y.M_total - C.totalMass(y) + (y.extraMass ? y.extraMass(y.P) : 0) - x;
      var off = C.internalEnergy(y) - U - put + dx * (dx > 0 ? h : y.nodes[hot].h);
      r.net += off / 1e6; r.gross += Math.abs(off) / 1e6; r.step = Math.max(r.step, Math.abs(off) / 1000);
      r.miss = Math.max(r.miss, Math.abs(C.totalMass(y) - y.M_total));
      r.kmol = Math.max(r.kmol, y.gas ? y.gas.n_kmol : 0);
      return q;
    };
    /* what the steam generator's own water gains or loses when the engine hands that heat back */
    G.unbook = function (sg, kJ) { var E = sg.mass * sg.h; unbook(sg, kJ); E -= sg.mass * sg.h; r.unbooked += Math.abs(E); r.astray -= E; };
    /* the largest move of the pressurizer's level in ONE step, points (never the display: the vessel's own water) */
    PZ.stepPressurizer = function (p, y, dt, d) {
      var q = pzWas(p, y, dt, d);
      if (broke && !y.beyond_model) { if (level !== null) r.jump = Math.max(r.jump, Math.abs(q.level_pct - level)); level = q.level_pct; }
      return q;
    };
    try {
      while (svc.simTime - t0 < o.secs && !svc.engine.eng.sys.beyond_model) {
        while (at < o.ev.length && svc.simTime - t0 >= o.ev[at][0]) {
          var e = o.ev[at++]; broke = true;
          svc.handleCommand(e[2] === null ? { action: 'clear_failure', failure_id: e[1] } : { action: 'inject_failure', failure_id: e[1], severity: e[2] });
        }
        svc.running = true; svc.timeAcceleration = o.accel || 1; svc.tick();
        var ts = svc.engine.getTrueState(), y = svc.engine.eng.sys;
        if (ts.fuel_damaged && r.fuel === null) r.fuel = svc.simTime - t0;
        if (broke) r.below = Math.max(r.below, (ts.containment_pressure_mpa - ts.pressure_mpa) * PSI);
        r.end = y.M_total / y.M_rated; r.inv = Math.min(r.inv, r.end);
      }
    } finally { C.step = was; G.unbook = unbook; PZ.stepPressurizer = pzWas; }
    if (svc.engine.eng.sys.beyond_model) r.held = svc.simTime - t0;
    return r;
  }
  if (process.env.CTMT_SOLVE) {
    process.stdout.write('@@JSON@@' + JSON.stringify({ rides: SOLVE_RIDES.map(function (o, i) {
      return process.env.CTMT_SOLVE === 'all' || process.env.CTMT_SOLVE.split(',').indexOf(String(i)) >= 0 ? solveRide(o) : null; }) }) + '\n');
    return;
  }

  var out = {
    scale: P2.cvcs.volumeScale(),
    CS: P2.containment.CS,
    CTMT_ESF: P2.protection.CTMT_ESF,
    spray_kgs: P2.containment.sprayFlowKgs(),
    spray_h: P2.containment.sprayEnthalpy(),
    fan_kW_at_140: P2.containment.fanRemovalKW(140),
    fan_kW_at_sink: P2.containment.fanRemovalKW((P2.containment.CS.fan_sink_temp_f - 32) * 5 / 9),
    fan_kW_below_sink: P2.containment.fanRemovalKW((P2.containment.CS.fan_sink_temp_f - 32) * 5 / 9 - 20),
    rows: (function () {
      var ids = {};
      /* the table as DECLARED, read through a constructed plant rather than the source */
      var pr = P2.protection.createProtection({});
      var rep = P2.protection.stepProtection(pr, 0.02, {
        pressure_mpa: 15.4, power_frac: 1.0, flow_frac: 1.0, containment_pressure_mpa: 0.1082 });
      rep.functions.forEach(function (r) { ids[r.id] = { kind: r.kind, sp: r.setpoint, unit: r.unit, avail: r.available }; });
      return ids;
    })(),
    /* the sourced "cannot be blocked by the operator": P-11 takes the other ESFAS rows and
     * not this one. Both legs measured on ONE protection object. */
    blockSI: (function () {
      var pr = P2.protection.createProtection({});
      pr.blockSI = true;
      /* held 3 s, past the containment row's 2.0 s confirmation (#800 ruling A) — one 0.02 s
       * step could only ever show the row ASSERTED, never LATCHED */
      var rep;
      for (var k = 0; k < 150; k++) rep = P2.protection.stepProtection(pr, 0.02, {
        pressure_mpa: 5.0, power_frac: 0.0, flow_frac: 0.0,
        steam_pressure_mpa: 1.0, containment_pressure_mpa: 0.40 });
      var m = {};
      rep.functions.forEach(function (r) {
        if (r.kind === 'esfas') m[r.id] = { armed: r.armed, asserted: r.asserted, would: r.would_assert };
      });
      return { rows: m, si: rep.si, si_cause: rep.si_cause };
    })(),
    /* no containment reading at all -> BOTH rows unavailable, never a silent not-asserted */
    no_reading: (function () {
      var pr = P2.protection.createProtection({});
      var rep = P2.protection.stepProtection(pr, 0.02, {
        pressure_mpa: 15.4, power_frac: 1.0, flow_frac: 1.0 });
      var m = {};
      rep.functions.forEach(function (r) {
        if (r.id === 'si_hi_ctmt_press' || r.id === 'ctmt_hihi_press') m[r.id] = r.available;
      });
      return m;
    })(),
    /* ⚠ 450 s ON THE LOCA IS NOT PADDING, and nor is the tail. At 450 s the mitigated ride is only 0-1 psi under
     * its peak, inside the 1-3 psi (7-20 kPa) the pressure wobbles, so the turnover is read to 1,150 s. */
    loca: ride({ inject: [{ id: 'large_loca', sev: 1.0 }], secs: 450, tail: 1150 }),
    sbo: ride({ inject: [{ id: 'large_loca', sev: 1.0 }, { id: 'station_blackout', sev: 1.0 }], secs: 320 }),   /* 150 s before #946: it crosses 30 psig at 230 s now */
    healthy: ride({ secs: 60 })
  };
  process.stdout.write('@@JSON@@' + JSON.stringify(out) + '\n');
}

if (PROBE) { probe(PROBE); return; }

/* ------------------------------------------------------------------------- the parent runner */
function runProbe(engDir) {
  var r = cp.spawnSync(process.execPath,
    [__filename, '--probe', engDir], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  var line = (r.stdout || '').split('\n').filter(function (l) { return l.indexOf('@@JSON@@') === 0; })[0];
  if (!line) return { error: ((r.stderr || '') + (r.stdout || '')).slice(-700) || 'no output' };
  return JSON.parse(line.slice(8));
}

var TMP = path.join(os.tmpdir(), 'rd784_' + process.pid);
var MUT_N = 0;
var rec = [];
function ck(id, name, cond, got) {
  rec.push({ id: id, ok: !!cond });
  console.log((cond ? '  PASS  ' : '  FAIL  ') + id.padEnd(22) + name + (got ? '  -- ' + got : ''));
}
function head(s) { console.log('\n' + s); }

console.log('PWR2 — CONTAINMENT ENGINEERED SAFETY FEATURES (#784)');
var B = runProbe(path.join(ROOT, 'engines', 'pwr2'));
if (B.error) { console.log('  PROBE FAILED:\n' + B.error); process.exit(1); }

/* ---------------------------------------------------------- band 0: the sourced declarations */
head('0 -- THE SOURCED NUMBERS, read off the BUILT plant (not the file)');
var DOC = {
  /* retyped from the documents, so a constant edited in the engine reds here rather than
   * agreeing with itself. WTSM 12.3 (ML11223A310); Ginna TS Bases B 3.6.6 + UFSAR ch15
   * Tables 15.6-18a / 15.6-11H (ML20339A221 / ML20339A101). */
  si_psig: 3.5, hihi_psig: 30.0,
  spray_gpm: 1800.0, rwst_f: 50.0, spray_response_s: 28.5, crfc_response_s: 44.0
};
ck('src-setpoints', 'the two containment setpoints are the SOURCED psig values',
   B.CTMT_ESF.si_psig === DOC.si_psig && B.CTMT_ESF.hihi_psig === DOC.hihi_psig,
   B.CTMT_ESF.si_psig + ' / ' + B.CTMT_ESF.hihi_psig + ' psig');
ck('src-converted', '...converted ONCE to absolute MPa, and they agree with the psig',
   Math.abs(psig(B.CTMT_ESF.si_mpa) - DOC.si_psig) < 1e-6 &&
   Math.abs(psig(B.CTMT_ESF.hihi_mpa) - DOC.hihi_psig) < 1e-6,
   psig(B.CTMT_ESF.si_mpa).toFixed(4) + ' / ' + psig(B.CTMT_ESF.hihi_mpa).toFixed(4) + ' psig');
ck('src-capacities', 'spray flow, RWST temperature and both response times are the SOURCED values',
   B.CS.spray_gpm_per_pump === DOC.spray_gpm && B.CS.rwst_temp_f === DOC.rwst_f &&
   B.CS.spray_response_s === DOC.spray_response_s && B.CS.crfc_response_s === DOC.crfc_response_s,
   B.CS.spray_gpm_per_pump + ' gpm, ' + B.CS.rwst_temp_f + ' degF, ' +
   B.CS.spray_response_s + ' s / ' + B.CS.crfc_response_s + ' s');
/* THE SOURCED FLOW ACTUALLY REACHES A MASS FLOW. 1800 gpm of 50 degF water is 113.5 kg/s at the
 * anchor plant's scale; this plant is volume-scaled, so the check is the SCALED figure and the
 * unscaled one it came from — a scale silently dropped would leave the second right and the
 * first 6.8x too big. */
var UNSCALED = B.spray_kgs / B.scale;
ck('src-spray-mass', 'the sourced gpm becomes a real mass flow, scaled on the VOLUME basis',
   Math.abs(UNSCALED - 113.5) < 1.5 && Math.abs(B.spray_kgs - 113.5 * B.scale) < 0.2,
   B.spray_kgs.toFixed(2) + ' kg/s on this plant (' + UNSCALED.toFixed(1) +
   ' kg/s at the anchor plant, scale ' + B.scale.toFixed(4) + ')');
ck('src-spray-enthalpy', 'spray enters at the RWST\'s own sourced temperature, not at ambient',
   B.spray_h > 30 && B.spray_h < 55,
   B.spray_h.toFixed(1) + ' kJ/kg (liquid at ' + DOC.rwst_f + ' degF)');
/* THE FAN TERM IS SELF-LIMITING AT THE SOURCED PRE-ACCIDENT CONDITION. A term that did not go to
 * zero there would drag a recovered containment below the state the source says it sits at, and
 * the realign is a one-shot with no automatic securing. */
ck('fan-self-limit', 'the fan-cooler term is ZERO at and below the sourced pre-accident 125 degF',
   B.fan_kW_at_sink === 0 && B.fan_kW_below_sink === 0 && B.fan_kW_at_140 > 1000,
   'at 125 degF ' + B.fan_kW_at_sink.toFixed(1) + ' kW, at 89 degF ' +
   B.fan_kW_below_sink.toFixed(1) + ' kW, at 284 degF ' +
   (B.fan_kW_at_140 / 1000).toFixed(2) + ' MW');
/* GEND-061, verbatim: "Heat transfer from the containment atmosphere to containment sprays is
 * rapid compared to heat removal by containment coolers". The ORDERING is sourced even though
 * the fan coefficient is fitted, so it is asserted. MARGIN 1.5 -> 1.1 (2026-12-12, four units at power,
 * owner ruling): the source says "rapid compared to", an ORDERING; 1.5 was an authored buffer, not a
 * sourced ratio. With all four fans kept through the realign the measured ratio is 9.1/7.5 = 1.21
 * (was 9.1/3.8 = 2.4 on two). 1.1 still reddens if the fans overtake spray. */
ck('src-ordering', 'spray outruns the fan coolers, as the source orders them',
   B.loca.spray_kgs_max > 0 && B.loca.fan_kW_max > 0 &&
   B.loca.spray_kgs_max * 550 > B.loca.fan_kW_max * 1.1,
   'spray ~' + (B.loca.spray_kgs_max * 550 / 1000).toFixed(1) + ' MW vs fans ' +
   (B.loca.fan_kW_max / 1000).toFixed(1) + ' MW at their peaks');
ck('rows-declared', 'both rows are in the protection table, on the containment channel',
   B.rows.si_hi_ctmt_press && B.rows.ctmt_hihi_press &&
   B.rows.si_hi_ctmt_press.kind === 'esfas' && B.rows.ctmt_hihi_press.kind === 'cse' &&
   B.rows.si_hi_ctmt_press.avail === true && B.rows.ctmt_hihi_press.avail === true,
   'si kind ' + (B.rows.si_hi_ctmt_press || {}).kind + ', hi-hi kind ' +
   (B.rows.ctmt_hihi_press || {}).kind);
ck('rows-unavailable', 'with NO containment reading both rows report unavailable, not not-asserted',
   B.no_reading.si_hi_ctmt_press === false && B.no_reading.ctmt_hihi_press === false,
   'si ' + B.no_reading.si_hi_ctmt_press + ', hi-hi ' + B.no_reading.ctmt_hihi_press);

/* ------------------------------------------------- band 1: the actuation, on a real casualty */
head('1 -- THE ACTUATION, ridden: large loss-of-coolant accident, severity 1.0, 450 s');
var L = B.loca;
ck('act-si-backup', 'safety injection latches when containment crosses the sourced 3.5 psig',
   /* 1.5 s for the transmitter lag and noise, plus the row's 2.0 s confirmation hold (#800
    * ruling A, [derived]) — the window was cross + 1.5 while the hold was 0.0 */
   L.cross_si !== null && L.si !== null && L.si <= L.cross_si + 2.0 + 1.5,
   'crossed 3.5 psig at ' + fmt(L.cross_si) + ', SI latched at ' + fmt(L.si));
/* #799 (2026-12-15): with the structural heat sinks containment climbs through 30 psig slower, and the
 * high-high latch (and the valve with it) now comes 0.36 s BEFORE the TRUE pressure crosses — 71.54 s
 * against 71.90 s, MEASURED: the bistable reads the instrumented channel (HR1), whose noise reaches
 * the setpoint first on a slow rise. The old `msiv > cross` assumed the instrument lags; the window is
 * now 1 s either side of the true crossing for the latch, and the valve shut within 1 s of the latch.
 * #946 (2026-12-23): the choked break crosses 30 psig at 307 s, not 72, at 0.055 psi/s: the channel's noise then holds off the row's
 * 2.0 s confirmation for 8.2 s. A window in seconds graded that slope, so the claim is now in what the bistable reads: the
 * building stands within 1 psi (7 kPa) of the setpoint when it latches. 30.45 psig here; the old plant's 0.36 s early was inside it too. */
ck('act-hihi-msiv', 'the high-high latches with the building within 1 psi of its 30 psig and SHUTS the main steam isolation valve',
   L.cross_hihi !== null && L.cse !== null && Math.abs(psig(L.cse_p) - DOC.hihi_psig) < 1 &&
   L.msiv !== null && L.msiv >= L.cse - 1e-9 && L.msiv <= L.cse + 1,
   'crossed 30 psig at ' + fmt(L.cross_hihi) + ', latch at ' + fmt(L.cse) + ' (' + (L.cse_p === null ? '-' : psig(L.cse_p).toFixed(2)) + ' psig), valve shut at ' + fmt(L.msiv));
ck('act-hihi-spray', '...and containment spray is DEMANDED on the same bistable',
   L.spray_demand !== null && Math.abs(L.spray_demand - L.msiv) < 3,
   'spray demanded at ' + fmt(L.spray_demand) + ', valve at ' + fmt(L.msiv));
/* THE SOURCED RESPONSE TIMES, asserted as the DELAY between demand and delivery — not as
 * absolute clock times, which would pin the casualty's own pacing instead of the system's. */
ck('resp-spray', 'spray delivers ' + DOC.spray_response_s + ' s after the demand [sourced B 3.6.6]',
   L.spray !== null && L.spray_demand !== null &&
   Math.abs((L.spray - L.spray_demand) - DOC.spray_response_s) < 1.0,
   (L.spray === null || L.spray_demand === null ? 'never' :
    (L.spray - L.spray_demand).toFixed(2) + ' s') + ' (want ' + DOC.spray_response_s + ')');
ck('resp-fan', 'the fan coolers deliver ' + DOC.crfc_response_s + ' s after the safety injection [sourced B 3.6.6]',
   L.fan !== null && L.fan_demand !== null &&
   Math.abs((L.fan - L.fan_demand) - DOC.crfc_response_s) < 1.0,
   (L.fan === null || L.fan_demand === null ? 'never' :
    (L.fan - L.fan_demand).toFixed(2) + ' s') + ' (want ' + DOC.crfc_response_s + ')');
ck('act-fan-on-si', 'the fan realign keys on the SAFETY INJECTION, not on containment pressure',
   L.fan_demand !== null && L.si !== null && Math.abs(L.fan_demand - L.si) < 0.3 &&
   L.fan_demand < L.cross_hihi,
   'realign demanded at ' + fmt(L.fan_demand) + ', SI at ' + fmt(L.si) +
   ', high-high not reached until ' + fmt(L.cross_hihi));
/* THE EFFECT, not the flag: water and joules actually left the building. */
ck('eff-spray-mass', 'spray puts REAL WATER into containment while it runs',
   L.spray_mass > 100 && Math.abs(L.spray_kgs_max - B.spray_kgs) < 0.01,
   L.spray_mass.toFixed(0) + ' kg delivered at ' + L.spray_kgs_max.toFixed(2) + ' kg/s');
ck('eff-fan-energy', 'the fan coolers remove REAL ENERGY while they run (normal or realigned — #894)',
   L.fan_energy > 1e5 && L.fan_kW_max > 1000,
   (L.fan_energy / 1e6).toFixed(2) + ' GJ removed, peak ' + (L.fan_kW_max / 1000).toFixed(2) + ' MW');
ck('solver-sane', 'the containment solver sits on neither of its bounds through all of it',
   L.floored === false && L.clamped === false,
   'floored ' + L.floored + ', clamped ' + L.clamped);

/* ---------------------------------- band 2: THE EFFECT — a four-way peak decomposition (A/B) */
/* ⚠ THIS BAND IS THE ONE THAT CANNOT BE SATISFIED BY ONE HALF. It rides the same casualty four
 * times with the mechanism neutered in three different ways, and asserts the ORDER of the four
 * containment peaks. Break spray and legs 2 and 4 collapse onto legs 1 and 3; break the fan
 * coolers and 1 and 3 collapse onto 2 and 4. Either way an ordering check reds. */
head('2 -- THE EFFECT: containment pressure, four ways (the separately-sufficient decomposition)');
var LEGS = null;
if (NO_MUT) {
  console.log('  SKIPPED (--no-mutations) — band 2 spawns probes');
} else {
  LEGS = {};
  [['none',  { crfc_ua_kw_per_k_per_unit: 0, spray_gpm_per_pump: 0 }],
   ['fans',  { spray_gpm_per_pump: 0 }],
   ['spray', { crfc_ua_kw_per_k_per_unit: 0 }]
  ].forEach(function (leg) {
    var d = mutate([['/*__CS_PATCH__*/', csPatch(leg[1])]], 'pwr2_containment.js');
    LEGS[leg[0]] = d.error ? d : runProbe(d.dir);
  });
  LEGS.both = B;
  var P = {};
  ['none', 'fans', 'spray', 'both'].forEach(function (k) {
    P[k] = LEGS[k] && LEGS[k].loca ? psig(LEGS[k].loca.at_end) : NaN;
  });
  console.log('    at 450 s:  neither ' + P.none.toFixed(1) + ' psig | fan coolers only ' +
    P.fans.toFixed(1) + ' | spray+isolation only ' + P.spray.toFixed(1) + ' | both ' +
    P.both.toFixed(1));
  ck('eff-fans-alone', 'the FAN COOLERS ALONE lower containment pressure',
     isFinite(P.fans) && isFinite(P.none) && P.none - P.fans > 1.0,
     (P.none - P.fans).toFixed(2) + ' psi lower than with neither');
  ck('eff-spray-alone', 'SPRAY ALONE lowers containment pressure',
     isFinite(P.spray) && isFinite(P.none) && P.none - P.spray > 1.0,
     (P.none - P.spray).toFixed(2) + ' psi lower than with neither');
  ck('eff-ordered', 'and BOTH is below EITHER, which no single half can satisfy',
     /* #799: margin 0.5 -> 2.0 psi. With the structural heat sinks, spray with its COLDNESS dropped leaves
      * `both` within 0.06 psi of fans-alone at the peak (44.53 vs 44.59 psig, MEASURED) yet the 0.5 psi bar
      * went BLIND at 450 s; the clean margins are 6.9 and 6.5 psi. */
     P.both < P.fans - 2.0 && P.both < P.spray - 2.0 && P.fans < P.none && P.spray < P.none,
     'both ' + P.both.toFixed(2) + ' < fans ' + P.fans.toFixed(2) + ' and < spray ' +
     P.spray.toFixed(2) + ' < neither ' + P.none.toFixed(2) + ' psig');
  /* RESTATED 2026-12-10, and RED ON PURPOSE ON fix/batch2. The old form compared the single highest sample with
   * the end of a 450 s ride; the 1-3 psi (7-20 kPa) wobble decides that. Now a change of 50 s means, 400-450 s to
   * 1,100-1,150 s, psi:      both   spray   fans   neither
   *   816a5acc              -10.4   -5.0   +4.7    +13.6
   *   f90718c0              -10.1   -3.5   +5.0    +15.4
   *   fix/batch2             -8.9   -4.6   +6.2    FROZEN at about 315 s
   * The second half is against the fans-only ride, because fans alone also rise: without it, fans quietly
   * running in the unmitigated ride would pass. NOT YET FIXED: on fix/batch2 (f90718c0 + the #868 cold boron) the unmitigated
   * ride's primary falls from 2.0 to 0.009 MPa in 15 s and the engine latches model_held. Do not re-band it. */
  var dB = turn(B), dN = turn(LEGS.none), dF = turn(LEGS.fans);
  ck('eff-turns-over', 'with both running the ride TURNS OVER; with neither it is still climbing',
     turnsOver(dB, dN, dF),
     'mitigated ' + dB.toFixed(1) + ' psi, unmitigated ' + dN.toFixed(1) + ', fans alone ' + dF.toFixed(1) +
     ' (mean of 400-450 s to mean of 1,100-1,150 s)');
}

/* ------------------------------------------- band 3: the AC gate and the #200 demand/delivery */
head('3 -- STATION BLACKOUT: the demand STANDS, the delivery stops, the building does not move');
var S = B.sbo;
ck('sbo-no-delivery', 'neither system delivers with no AC',
   S.spray === null && S.fan === null,
   'spray ' + fmt(S.spray) + ', fans ' + fmt(S.fan));
ck('sbo-demand-stands', '...but the DEMAND stands — de-energize the delivery, never the demand',
   S.spray_demand !== null && S.demand_no_delivery_s > 50,
   'demanded at ' + fmt(S.spray_demand) + ', standing unsatisfied for ' +
   S.demand_no_delivery_s.toFixed(1) + ' s');
ck('sbo-msiv-still-shuts', 'the steam-line isolation still shuts — it is not a motor load',
   S.msiv !== null && S.cross_hihi !== null && S.msiv > S.cross_hihi,
   'crossed 30 psig at ' + fmt(S.cross_hihi) + ', valve shut at ' + fmt(S.msiv));
if (!NO_MUT && LEGS && LEGS.none && LEGS.none.sbo) {
  ck('sbo-unchanged', 'and the blacked-out containment ride is UNCHANGED by this whole build (#588)',
     Math.abs(S.peak - LEGS.none.sbo.peak) < 1e-9,
     'peak ' + psig(S.peak).toFixed(2) + ' psig vs ' + psig(LEGS.none.sbo.peak).toFixed(2) +
     ' with neither system built');
}

/* --------------------------------------------------------- band 4: the healthy-plant branch */
head('4 -- THE OTHER BRANCH: a healthy plant actuates nothing (bifurcation, not an absence)');
var H = B.healthy;
ck('quiet-nothing', 'nothing actuates on a plant with no casualty',
   H.si === null && H.msiv === null && H.spray_demand === null && H.spray === null &&
   H.fan_demand === null && H.fan === null && H.spray_mass === 0,
   'containment held ' + psig(H.at_end).toFixed(2) + ' psig at ' + degF(H.at_end_T).toFixed(0) + ' degF');
ck('quiet-vs-fired', '...on the same plant that fired all four on band 1',
   L.si !== null && L.msiv !== null && L.spray !== null && L.fan !== null,
   'the absence above is one branch of a measurement, not a non-event');

/* #894: the fan coolers RUN in normal operation (TS Bases B 3.6.6, "During normal operation, at least two
 * fan units are typically operating"; UFSAR 6.2.2.1.2.1 design: "all four CRFC units during MODES 1 and 2", owner 2026-12-12) — on the quiet plant, with the SI realign tile still dark — and a
 * blackout stops them like every other AC load. Paired: the same count on the healthy ride, zero on the SBO. */
ck('normal-fans-run', 'the fan coolers run in NORMAL operation on the quiet plant, realign still dark',
   H.fan_units_last === B.CS.crfc_units_normal && B.CS.crfc_units_normal === 4 && H.fan === null,
   H.fan_units_last + ' units running, realign ' + (H.fan === null ? 'not lit' : 'LIT'));
ck('normal-fans-ac', '...and a station blackout stops them (an AC load, like the realign)',
   B.sbo.fan_units_max === 0 && H.fan_units_last > 0,
   'blackout ride ran at most ' + B.sbo.fan_units_max + ' units');

/* -------------------------------------------------- band 5: "cannot be blocked by the operator" */
head('5 -- WTSM 12.3: the containment SI "cannot be blocked by the operator"');
var BK = B.blockSI.rows;
var blockedOthers = Object.keys(BK).filter(function (k) {
  return k !== 'si_hi_ctmt_press' && BK[k].armed === false;
}).length;
ck('p11-others-blocked', 'P-11 disarms the other safety-injection rows',
   blockedOthers >= 2, blockedOthers + ' of ' + (Object.keys(BK).length - 1) + ' disarmed');
ck('p11-ctmt-exempt', '...and does NOT reach the containment row, which stays armed and fires',
   BK.si_hi_ctmt_press && BK.si_hi_ctmt_press.armed === true &&
   BK.si_hi_ctmt_press.asserted === true && B.blockSI.si === true &&
   B.blockSI.si_cause === 'si_hi_ctmt_press',
   'armed ' + (BK.si_hi_ctmt_press || {}).armed + ', latched ' + B.blockSI.si +
   ' by ' + B.blockSI.si_cause);

/* ------------------------------------------------------------------------ band 6: no frozen ride */
var HELD = heldRides(LEGS || { plant: B });
ck('no-ride-held', 'no ride in this file ends with the engine HELD (model_held)', HELD.length === 0,
   HELD.length ? HELD.join('; ') : Object.keys(LEGS || { plant: B }).length * 3 + ' rides, none held');

function solveRides(engDir, only) {                       /* `only`: the rides a mutation is proved on; the clean pass takes all */
  process.env.CTMT_SOLVE = only ? only.join(',') : 'all';
  var r = runProbe(engDir);
  delete process.env.CTMT_SOLVE;
  return r;
}
/* Each names what the ring solve protects. Bounds MEASURED 2026-12-22 on the final tree; see the numbers each prints.
 * `ran`: under 12 % of rated inventory, and hydrogen on the first, or the ride never got to the regime. */
var ENERGY_GJ = 0.25 /* was 1.0; the nine are under 0.06 on this break (#946) */, STEP_MJ = 120, LEVEL_PTS = 5, REFILL = 0.25, EMPTY = 0.05;
var STEADY_S = 20, GROSS_GJ = 1.5;
var SOLVE = {
  'solve-no-freeze': function (x, i) { return x.held === null && (x.inv < 0.12 /* 0.10 until #970: the solved ring wastes less accumulator water, 0.100 at the most */ || i >= SWING_RIDE) && (i !== 0 && i < 6 || i >= SWING_RIDE || x.kmol > 0.01); },
  'solve-mass': function (x) { return x.miss < 1; },
  'solve-below': function (x, i) { return x.below < (i === 0 || i >= 6 ? 58 : 40); },
  'solve-energy': function (x) { return Math.abs(x.net) < ENERGY_GJ; },
  'solve-step': function (x) { return x.step < STEP_MJ; },
  'solve-level': function (x) { return x.jump < LEVEL_PTS; },
  /* + the floor, 2026-12-23: with the break choked the fault no longer keeps the vessel from refilling by the end (28.7 % against
   * 27.2), it empties it first (0.7 % against 9.9) */
  'solve-refill': function (x, i) { return i !== 8 || x.end > REFILL && x.inv > EMPTY; },
  /* #970. Every ride: the flow turns back and forth for seconds, not minutes, and the energy misplaced step by step, signs ignored, is small */
  'solve-steady': function (x) { return x.swing < STEADY_S; },
  'solve-gross': function (x) { return x.gross < GROSS_GJ; },
  'solve-later': function (x, i) { return i !== SWING_RIDE || x.fuel === null && x.end > REFILL; },   /* the ride ends at 1,700 s; the fuel fails at 1,849 */
  'solve-agree': function (x, i, all) { var p = SOLVE_RIDES[i].pair; return !p || !all[i - 1] || x.fuel !== null && all[i - 1].fuel !== null && Math.abs(x.fuel - all[i - 1].fuel) < 10; },
  /* the ride between the generator and its tubes must actually refuse heat, or handing it back proves nothing */
  'solve-one-duty': function (x, i) { return Math.abs(x.astray) < 1e-3 * x.untaken + 100 && (i !== 4 || x.untaken > 1e5); }
};
function solveOk(r, id) { return !!r.rides && r.rides.every(function (x, i) { return x === null || SOLVE[id](x, i, r.rides); }); }
function solveSays(r, f) { return r.rides ? r.rides.filter(Boolean).map(f).join('; ') : r.error; }
var SOL = solveRides(path.join(ROOT, 'engines', 'pwr2'));
ck('solve-no-freeze', 'none of the twelve break-and-blackout rides freezes, hydrogen and power restored included (#928, #929)', solveOk(SOL, 'solve-no-freeze'),
   solveSays(SOL, function (x) { return (x.held === null ? 'ran, down to ' + (100 * x.inv).toFixed(1) + ' %' : 'HELD at ' + x.held.toFixed(0) + ' s') + (x.kmol ? ', ' + x.kmol.toFixed(2) + ' kmol' : ''); }));
ck('solve-mass', '...and every step of them places every kilogram, to 1 kg (2.2 lb)', solveOk(SOL, 'solve-mass'),
   'worst ' + solveSays(SOL, function (x) { return x.miss.toFixed(2); }) + ' kg');
ck('solve-below', '...and the primary never falls 40 psi (0.28 MPa) below the containment it is open to, 58 (0.40) with hydrogen', solveOk(SOL, 'solve-below'),
   solveSays(SOL, function (x) { return x.below.toFixed(1); }) + ' psi');
ck('solve-energy', '...and the steps make or lose under ' + ENERGY_GJ.toFixed(2) + ' GJ over a ride', solveOk(SOL, 'solve-energy'),
   solveSays(SOL, function (x) { return x.net.toFixed(2); }) + ' GJ');
ck('solve-step', '...and no one step makes or loses ' + STEP_MJ + ' MJ', solveOk(SOL, 'solve-step'), solveSays(SOL, function (x) { return x.step.toFixed(0); }) + ' MJ');
ck('solve-level', '...and the pressurizer level never moves ' + LEVEL_PTS + ' points in one step', solveOk(SOL, 'solve-level'),
   solveSays(SOL, function (x) { return x.jump.toFixed(1); }) + ' points');
ck('solve-refill', '...and with injection back at 900 s the vessel never falls under ' + 100 * EMPTY + ' % of rated and is past ' + 100 * REFILL + ' % at 35 min, hydrogen and all', solveOk(SOL, 'solve-refill'),
   SOL.rides ? 'down to ' + (100 * SOL.rides[8].inv).toFixed(1) + ' %, then ' + (100 * SOL.rides[8].end).toFixed(1) + ' %' : SOL.error);
ck('solve-one-duty', '...and what the loop does not give the steam generator, the steam generator does not have', solveOk(SOL, 'solve-one-duty'),
   solveSays(SOL, function (x) { return (x.untaken / 1e6).toFixed(3) + ' GJ refused, ' + x.astray.toFixed(0) + ' kJ astray'; }));

ck('solve-steady', '...and below half inventory the hot leg\'s flow does not turn back and forth step by step for more than ' + STEADY_S + ' s of a ride (#970)', solveOk(SOL, 'solve-steady'),
   solveSays(SOL, function (x) { return x.swing.toFixed(1); }) + ' s');
ck('solve-gross', '...and what the steps make and lose, added without signs, stays under ' + GROSS_GJ + ' GJ (#970)', solveOk(SOL, 'solve-gross'),
   solveSays(SOL, function (x) { return x.gross.toFixed(2); }) + ' GJ');
ck('solve-later', '...and with power back at 10 min the vessel refills and the fuel is whole at 28 min (without the solve it fails at 24) (#970)', solveOk(SOL, 'solve-later'),
   SOL.rides ? (SOL.rides[SWING_RIDE].fuel === null ? 'no fuel damage, ' : 'fuel damaged at ' + SOL.rides[SWING_RIDE].fuel.toFixed(0) + ' s, ') + (100 * SOL.rides[SWING_RIDE].end).toFixed(1) + ' % of rated' : SOL.error);
ck('solve-agree', '...and two noise seeds of one break damage the fuel within 10 s of each other (#970)', solveOk(SOL, 'solve-agree'),
   SOL.rides ? SOL.rides.slice(-2).map(function (x) { return x.fuel === null ? 'never' : x.fuel.toFixed(1); }).join(' and ') + ' s' : SOL.error);

function turn(pb) { return pb && pb.loca && pb.loca.late != null ? psig(pb.loca.late) - psig(pb.loca.early) : NaN; }
function turnsOver(both, none, fans) { return both < -3 && none > 3 && none - fans > 3; }
/* every ride of a set of probes that ended with the model HELD: a frozen plant has a flat, quiet trace that most
 * of this file's checks would pass. */
function heldRides(set) {
  var out = [];
  Object.keys(set).forEach(function (k) {
    ['loca', 'sbo', 'healthy'].forEach(function (n) {
      if (!set[k] || !set[k][n]) out.push(k + '/' + n + ' did not run');
      else if (set[k][n].held) out.push(k + '/' + n + ': ' + set[k][n].held);
    });
  });
  return out;
}

function fmt(t) { return t === null || t === undefined ? 'never' : t.toFixed(2) + ' s'; }

/* ------------------------------------------------------------------- mutation plumbing */
/* The containment constants are patched through ONE marker line so band 2's legs and the
 * mutation list below share a mechanism — a leg that patched a different line from the one the
 * mutations patch would be testing a different plant. */
function csPatch(fields) {
  return Object.keys(fields).map(function (k) {
    return 'CS.' + k + ' = ' + fields[k] + ';';
  }).join(' ');
}
function mutate(pairs, file, also) {                      /* `also`: a second [file, from, to] */
  var dir = path.join(TMP, 'm' + (MUT_N++));
  fs.mkdirSync(dir, { recursive: true });
  var srcDir = path.join(ROOT, 'engines', 'pwr2');
  fs.readdirSync(srcDir).forEach(function (f) {
    fs.copyFileSync(path.join(srcDir, f), path.join(dir, f));
  });
  var p = path.join(dir, file);
  var s = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
  for (var i = 0; i < pairs.length; i++) {
    if (s.indexOf(pairs[i][0]) < 0) return { error: 'BLIND — anchor not found: ' + pairs[i][0] };
    s = s.replace(pairs[i][0], pairs[i][1]);
  }
  fs.writeFileSync(p, s);
  if (also) {
    p = path.join(dir, also[0]); s = fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    if (s.indexOf(also[1]) < 0) return { error: 'BLIND — anchor not found: ' + also[1] };
    fs.writeFileSync(p, s.replace(also[1], also[2]));
  }
  return { dir: dir };
}

var GAS_WITH_WATER = 'if (g && mBr > 0 && g.byNode[br.source.node] > 0) {';
var MUTATIONS = [
  /* engine wiring — the lines a refactor deletes */
  ['the steam-line isolation line is deleted', 'pwr2_engine.js',
   'if (ptr.msli_ctmt || ptr.msli_steam_flow) eng.msiv.open = false;', 'if (ptr.msli_steam_flow) eng.msiv.open = false;',
   ['act-hihi-msiv', 'sbo-msiv-still-shuts']],
  ['the fan realign stops keying on the safety injection', 'pwr2_engine.js',
   'if (ptr.si) eng.ctmtFanDemand = true;', '',
   /* #894: only the FLAG checks can see this now — the normal-operation fans run the same four units at the
    * same coefficient, so the realign moves no energy of its own and `eff-fan-energy` / `eff-ordered`
    * measure the fans in EITHER mode. Measured: 5 kg/s for 1800 s, normal only vs normal + realign, 0 psi. */
   ['act-fan-on-si', 'resp-fan']],
  ['the spray demand never reaches the plant', 'pwr2_engine.js',
   'eng.ctmtSprayDemand = !!ptr.ctmt_spray_demand;', 'eng.ctmtSprayDemand = false;',
   ['act-hihi-spray', 'resp-spray', 'eff-spray-mass', 'eff-ordered', 'sbo-demand-stands']],
  ['the drivers stop reaching the containment layer (the DARK WIRE)', 'pwr2_engine.js',
   'ctDrv.spray_active = sprayActive;', 'ctDrv.spray_active = false;',
   ['eff-spray-mass', 'eff-ordered', 'eff-turns-over']],
  ['the AC gate is removed, so a blackout sprays anyway', 'pwr2_engine.js',
   "var sprayActive = eng.ctmtSprayDemand && eng._spray_t >= CT.CS.spray_response_s && acAvail;",
   "var sprayActive = eng.ctmtSprayDemand && eng._spray_t >= CT.CS.spray_response_s;",
   ['sbo-no-delivery', 'sbo-unchanged']],
  ['the sourced spray response time is skipped (demand = delivery)', 'pwr2_engine.js',
   'eng._spray_t >= CT.CS.spray_response_s', 'true',
   ['resp-spray']],
  ['#894: the normal-operation fans never reach the containment layer', 'pwr2_engine.js',
   'ctDrv.fan_normal = acAvail;', 'ctDrv.fan_normal = false;',
   ['normal-fans-run']],
  ['#894: the normal-operation fans ignore the AC gate', 'pwr2_engine.js',
   'ctDrv.fan_normal = acAvail;', 'ctDrv.fan_normal = true;',
   ['normal-fans-ac']],
  /* the containment physics */
  ['spray adds its mass but not its COLDNESS (the energy term is dropped)', 'pwr2_containment.js',
   'ct.U_total_kJ += dms * sprayEnthalpy();', 'ct.U_total_kJ += dms * W.h_l_sat(ct.T_c);',
   ['eff-ordered', 'eff-turns-over']],
  ['the fan removal is booked and never subtracted', 'pwr2_containment.js',
   'ct.U_total_kJ -= fan_kW * dt;', '',
   ['eff-ordered']],
  /* +20 %, was +15 %. The check reds when fan peak x 1.1 > spray 9.138 MW, i.e. fans > 8.307 MW.
   * At +15 % (172.5) the fan peak was 8.322 MW at rc2, caught by 0.015 MW, and 8.285 MW at rc3
   * (#907 + #872 shift the pre-LOCA state; unmutated peak 7.494 -> 7.482 MW): BLIND. At +20 %
   * (180) it is 8.902 MW at rc3, 0.6 MW past the line, and src-ordering is the only red
   * (MEASURED, 2026-12-12). The fan peak is not linear in the coefficient: +15 % gave +11 %. */
  /* #799: 20 % (150 -> 180) went BLIND once the walls cooled the atmosphere: fans peak 6.8 MW against spray's 9.1
   * (was 7.5), so +20 % no longer overtakes. +50 % does (10.2 > 9.1). */
  ['the fan coefficient rises 50 % (the fans overtake the sourced spray ordering; 150 -> 225)', 'pwr2_containment.js',
   'crfc_ua_kw_per_k_per_unit: 150.0,', 'crfc_ua_kw_per_k_per_unit: 225.0,',
   ['src-ordering']],
  ['the fan term stops self-limiting at the sourced pre-accident condition', 'pwr2_containment.js',
   'var dT = T_c - f2c(CS.fan_sink_temp_f);', 'var dT = T_c - f2c(30.0);',
   ['fan-self-limit']],
  /* the protection rows */
  ['the sourced 3.5 psig safety-injection backup moves out of reach', 'pwr2_protection.js',
   'si_psig:   3.5,', 'si_psig:   990.0,',
   ['src-setpoints', 'act-si-backup', 'p11-ctmt-exempt']],
  ['the sourced 30 psig high-high moves out of reach', 'pwr2_protection.js',
   'hihi_psig: 30.0,', 'hihi_psig: 990.0,',
   ['src-setpoints', 'act-hihi-msiv', 'act-hihi-spray', 'eff-ordered']],
  ['P-11 is allowed to block the containment safety injection', 'pwr2_protection.js',
   'read: \'containment_pressure_mpa\', delay: DELAY.si_hi_ctmt_press, unblockable: true },',
   'read: \'containment_pressure_mpa\', delay: DELAY.si_hi_ctmt_press },',
   ['p11-ctmt-exempt']],
  ['the two rows no longer share ONE bistable (the high-high gets its own latch)',
   'pwr2_protection.js', "if (anyCse && !pr.cse && !pr.cse_rearm_block) { pr.cse = true;",
   "if (false && anyCse && !pr.cse && !pr.cse_rearm_block) { pr.cse = true;",
   ['act-hihi-msiv', 'act-hihi-spray', 'eff-ordered']],
  ['the engine latches held mid-ride and every later frame repeats', 'pwr2_engine.js',
   'function step(eng, dt) {', 'function step(eng, dt) { if (eng.simTime > 100 && eng.sys) eng.sys.beyond_model = true;',
   ['no-ride-held']],
  ['#929 re-armed: the ring is never solved', 'pwr2_loop.js', 'ring: { ids: RING', 'ring: false && { ids: RING',
   /* `solve-step` moved here 2026-12-23 (#855): every ride of this fault makes or loses 159 to 373 MJ in one step against the 120 bound. It rested on
    * the wrong-temperature fault below, on one ride of nine: 113 MJ once the pressurizer lost heat. */
   /* `solve-no-freeze` left this row 2026-12-26: which ride freezes is a branch, and with the longer decay heat curve and a Load
    * that a trip sets to 0 none of the nine does (MEASURED; some did on both trees before the merge). The three here do not depend on it. */
   ['solve-mass', 'solve-energy', 'solve-step']],          /* not `solve-below`: 30 to 60 psi by luck, under the bound on some machines */
  /* so the freeze is shown its own: the model stops 300 s into a ride */
  ['a break ride freezes (the model stops at 300 s)', 'pwr2_engine.js',
   'function step(eng, dt) {', 'function step(eng, dt) { if (eng.simTime > 300 && eng.sys) eng.sys.beyond_model = true;',
   ['solve-no-freeze'], [1]],
  /* so `solve-below` is shown its own fault: the building's pressure thrown up in one step, 82 psi (0.57 MPa) over the primary */
  ['the building jumps far over the primary (40 GJ put into it at 900 s; 15 at 300 s before #946: the choked break keeps the primary higher)', 'pwr2_containment.js',
   'var mdot = drivers.mdot_kgs || 0;', 'var mdot = drivers.mdot_kgs || 0; ct.ran = (ct.ran || 0) + dt; if (ct.ran > 900 && !ct.jolt) { ct.jolt = true; ct.U_total_kJ += 4e7; }',
   ['solve-below'], [1]],
  ['#970 re-armed: below half inventory the ring is solved only where a node\'s mass jumps', 'pwr2_loop.js', 'solve: !!sys.halfEmpty,', 'solve: false,',
   ['solve-steady', 'solve-gross', 'solve-later'], [9]],
  ['whether a ride solves the ring is a coin toss (here: every other ride)', 'pwr2_loop.js', 'solve: !!sys.halfEmpty,', 'solve: !!sys.halfEmpty && (sys.coin === undefined ? sys.coin = globalThis.coin970 = !globalThis.coin970 : sys.coin),',
   ['solve-agree'], [10, 11]],
  ['the ring is not solved once there is hydrogen in it', 'pwr2_core.js', 'function ringStart() {', 'function ringStart() { if (gasOn) return;',
   /* `solve-no-freeze` dropped here 2026-12-23: on the choked break none of 34 rides with this fault freezes (severity 0.85 to 0.95), it
    * misplaces up to 7.8 kg */
   ['solve-mass']],
  ['the steam generator keeps heat the loop did not give it', 'pwr2_engine.js', 'if (pr.sgRefused_kJ) G.unbook(', 'if (false) G.unbook(',
   ['solve-one-duty']],
  ['a heat exchange is worked at the temperature the water started with', 'pwr2_core.js', 'ex.G += g0; ex.GT += g0 * xT[i];', 'g0 *= 1e-9; ex.G += g0; ex.GT += dt * xQ[i];',
   ['solve-energy']],
  ['...and the hydrogen ride past 1,500 s sees that by itself (0.64 GJ)', 'pwr2_core.js', 'ex.G += g0; ex.GT += g0 * xT[i];', 'g0 *= 1e-9; ex.G += g0; ex.GT += dt * xQ[i];',
   ['solve-energy'], [5]],
  /* the level check, shown a jump: half a tonne of water put into the vessel in one step. The fault that once made one (an
   * outsurge at the density before the pressure fall) is held by run_pwr2_pressurizer: here it took the gas held too, on one ride,
   * and last-bit noise in the maths library hid it 10 times of 10. A node just at boiling that hydrogen leaves went the same way,
   * 5 of 10, and is a one-step fixture in run_pwr2_core. */
  ['the pressurizer level jumps in one step (500 kg, 1,100 lb, of water put in at 300 s)', 'pwr2_pressurizer.js',
   'var boil_kgs = 0, rain_kgs = 0, mv;', 'var boil_kgs = 0, rain_kgs = 0, mv; if (sys.simTime > 300 && !pz.jumped) { pz.jumped = true; addPool(pz, 500, hf); }',
   ['solve-level'], [1]],
  ['a break takes gas only with steam, never with the water of its own leg', 'pwr2_engine.js', GAS_WITH_WATER, 'if (false) {',
   ['solve-refill'], [8]]
];

var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;
var NAME = path.basename(__filename, '.js');

if (NO_MUT) {
  console.log('\n  ' + NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' + rec.length +
              ' checks)   MUTATIONS SKIPPED');
  process.exit(fail ? 1 : 0);
}
if (fail > 0) {
  console.log('\n  ' + NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- ' + fail + ' check(s) failed in the CLEAN run.');
  process.exit(1);
}

head('MUTATION SELF-TEST — break the mechanism, the named checks must go RED');
var caught = 0, blind = 0;
MUTATIONS.forEach(function (m) {
  var d = mutate([[m[2], m[3]]], m[1], m[6]);
  if (d.error) { console.log('  BLIND  ' + m[0] + '  -- ' + d.error); blind++; return; }
  if (SOLVE[m[4][0]]) {                         /* EVERY check it names has to go red, not one of them */
    var dr = solveRides(d.dir, m[5]), red = m[4].filter(function (id) { return !solveOk(dr, id); });
    if (red.length === m[4].length) { console.log('  caught ' + m[0] + '  -- red: ' + red.join(', ')); caught++; }
    else { console.log('  BLIND  ' + m[0] + '  -- red only: ' + (red.join(', ') || 'nothing')); blind++; }
    console.log('         ' + solveSays(dr, function (x) { return (x.held === null ? 'ran' : 'HELD ' + x.held.toFixed(0) + ' s') + ', ' + x.miss.toFixed(1) + ' kg, ' + x.below.toFixed(1) + ' psi, ' + x.net.toFixed(2) + ' GJ, ' + x.step.toFixed(0) + ' MJ, ' + x.jump.toFixed(1) + ' points, ' + (100 * x.end).toFixed(1) + ' % at the end'; }));
    return;
  }
  if (m[4].indexOf('eff-turns-over') < 0) process.env.CTMT_SHORT = '1'; else delete process.env.CTMT_SHORT;
  var r = runProbe(d.dir);
  if (r.error) { console.log('  caught (THREW) ' + m[0]); caught++; return; }
  /* re-grade ONLY the checks this mutation names, on the mutated probe */
  var reds = regrade(r, m[4]);
  if (reds.length) { console.log('  caught ' + m[0] + '  -- red: ' + reds.join(', ')); caught++; }
  else { console.log('  BLIND  ' + m[0] + '  -- nothing went red'); blind++; }
});
/* THE OTHER HALF OF `eff-turns-over`: a system quietly running in the UNMITIGATED ride (or neither in the
 * mitigated one). Each leg is a ride already taken, so swapping it in costs nothing. */
var SWAPS = [['spray quietly runs in the unmitigated ride', B, LEGS.spray], ['the fan coolers quietly run in it', B, LEGS.fans],
             ['both quietly run in it', B, B], ['neither runs in the mitigated ride', LEGS.none, LEGS.none]];
SWAPS.forEach(function (w) {
  if (!turnsOver(turn(w[1]), turn(w[2]), turn(LEGS.fans))) { console.log('  caught ' + w[0] + '  -- red: eff-turns-over'); caught++; }
  else { console.log('  BLIND  ' + w[0]); blind++; }
});
console.log('\n  ' + NAME + ': ' + pass + ' passed, ' + fail + ' failed  (' + rec.length +
            ' checks)   mutations ' + caught + '/' + (MUTATIONS.length + SWAPS.length) +
            (blind ? '  BLIND ' + blind : '  no blind spots'));
try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* temp */ }
process.exit(fail || blind ? 1 : 0);

/* Re-evaluate a named subset of the checks against a mutated probe. Deliberately a SECOND
 * implementation of the predicates rather than a replay of `rec`: a mutation self-test that
 * re-ran the same closure would be proving the closure runs, not that the check discriminates. */
function regrade(r, ids) {
  var out = [], L2 = r.loca, S2 = r.sbo;
  function no(id, cond) { if (ids.indexOf(id) >= 0 && !cond) out.push(id); }
  no('src-setpoints', r.CTMT_ESF.si_psig === DOC.si_psig && r.CTMT_ESF.hihi_psig === DOC.hihi_psig);
  no('fan-self-limit', r.fan_kW_at_sink === 0 && r.fan_kW_below_sink === 0 && r.fan_kW_at_140 > 1000);
  no('act-si-backup', L2.cross_si !== null && L2.si !== null && L2.si <= L2.cross_si + 2.0 + 1.5);
  /* the SAME window as the clean check (#799 critic M1: the old `msiv > cross` failed the unmutated plant) */
  no('act-hihi-msiv', L2.cross_hihi !== null && L2.cse !== null && Math.abs(psig(L2.cse_p) - DOC.hihi_psig) < 1 && L2.msiv !== null && L2.msiv >= L2.cse - 1e-9 &&
                      L2.msiv <= L2.cse + 1);
  no('act-hihi-spray', L2.spray_demand !== null && L2.msiv !== null &&
                       Math.abs(L2.spray_demand - L2.msiv) < 3);
  no('resp-spray', L2.spray !== null && L2.spray_demand !== null &&
                   Math.abs((L2.spray - L2.spray_demand) - DOC.spray_response_s) < 1.0);
  no('resp-fan', L2.fan !== null && L2.fan_demand !== null &&
                 Math.abs((L2.fan - L2.fan_demand) - DOC.crfc_response_s) < 1.0);
  no('act-fan-on-si', L2.fan_demand !== null && L2.si !== null &&
                      Math.abs(L2.fan_demand - L2.si) < 0.3 && L2.fan_demand < L2.cross_hihi);
  no('src-ordering', L2.spray_kgs_max > 0 && L2.fan_kW_max > 0 && L2.spray_kgs_max * 550 > L2.fan_kW_max * 1.1);
  no('eff-spray-mass', L2.spray_mass > 100);
  no('eff-fan-energy', L2.fan_energy > 1e5 && L2.fan_kW_max > 1000);
  no('no-ride-held', heldRides({ m: r }).length === 0);
  no('sbo-no-delivery', S2.spray === null && S2.fan === null);
  no('normal-fans-run', r.healthy.fan_units_last === 4 && r.healthy.fan === null);
  no('normal-fans-ac', S2.fan_units_max === 0);
  no('sbo-demand-stands', S2.spray_demand !== null && S2.demand_no_delivery_s > 50);
  no('sbo-msiv-still-shuts', S2.msiv !== null && S2.cross_hihi !== null && S2.msiv > S2.cross_hihi);
  no('sbo-unchanged', LEGS && LEGS.none && LEGS.none.sbo &&
                      Math.abs(S2.peak - LEGS.none.sbo.peak) < 1e-9);
  no('p11-ctmt-exempt', r.blockSI.rows.si_hi_ctmt_press &&
                        r.blockSI.rows.si_hi_ctmt_press.armed === true &&
                        r.blockSI.si === true && r.blockSI.si_cause === 'si_hi_ctmt_press');
  /* THE BAND-2 ORDERING, re-asked of the mutated plant against the CLEAN legs. This is the
   * check no single half can satisfy: break spray and the mutated ride collapses onto the
   * fans-only leg, break the fans and it collapses onto the spray-only leg — either way one
   * of the two inequalities fails. */
  if (LEGS && LEGS.none && LEGS.fans && LEGS.spray) {
    var pf = psig(LEGS.fans.loca.at_end), ps = psig(LEGS.spray.loca.at_end),
        pb = psig(L2.at_end);
    no('eff-ordered', pb < pf - 2.0 && pb < ps - 2.0);
    no('eff-turns-over', turnsOver(turn(r), turn(LEGS.none), turn(LEGS.fans)));
  }
  return out;
}
