/* run_arcade_parity.js — the DIRECTION-PARITY GATE for the Simplified PWR "arcade" engine
 * (Blueprint/pwr_arcade_engine_spec.md §7, owner-approved 2026-12-17).
 *
 * Both engines run each action from full power and the SAME check function grades both. The checks
 * assert first-move SIGNS and stated ORDERINGS taken from the spec's table — i.e. from PWR2's
 * measured column and from physics — never from the arcade engine's own output (HR10). Magnitudes
 * are free, except the xenon peak time, which the spec defines as PWR2's ÷ 60 (± 15 %).
 *
 * "First move" = the first sample at which |x − x0| reaches 1 % of that quantity's own extreme
 * |x − x0| over the row's window (300 s unless stated). Ties at the sample spacing count as "in
 * order" (≤); the spacing is 0.1 s on both engines.
 *
 * ENGINES
 *   PWR2   — full stack, `SimulationService` seed 4242, `hot_full_power`, Simplified profile,
 *            free-play lineup (heaters, spray, feed, dumps in AUTO). Tick 0.1 s (timeAcceleration 1)
 *            for the fast rows; 60 s (timeAcceleration 600) for the hours-long xenon rides.
 *   ARCADE — engines/pwr_arcade, engine-direct, sampled every 0.1 s (P1 onward; absent in P0).
 *
 * Run: node test/run_arcade_parity.js [--arcade-only] [--rows 1,2,12] [--verbose]
 *   --arcade-only skips the PWR2 half (a quick local loop); the cross-engine xenon checks then
 *   compare against the spec's MEASURED PWR2 peak times. The gate (run_all) runs it bare.
 *
 * P0 (this file's first commit): the PWR2 half alone, which must reproduce the spec's MEASURED
 * column — the row checks pass on PWR2, and the magnitudes the spec quotes are re-measured within
 * the stated tolerance (a canary that the REFERENCE moved, #508).
 *
 * INJECTION RECORD (arcade; the runner re-asserts each one every run — see INJECTIONS below):
 *   P1  row 1  ← sg_pressure_frozen  red: Ps first move, order
 *       row 5  ← no_dump             red: dump opens, Ps at 300 s
 *       row 6  ← feed_no_subcool     red: Tavg first move (+ the P3 listing)
 *       row 7  ← feed_no_subcool     red: Tavg first move, power first move
 *       row 8  ← no_feedback         red: Tavg first move, power peaks first, power returns
 *       row 9  ← no_feedback         red: trough order, power returns
 *       row 10 — (boron_instant retired with the boron drive, 2026-12-17)
 *
 * NO BORON ON THE ARCADE PLANT (owner ruling 2026-12-17: "Let's drop boron from the arcade plant."):
 * row 10 runs on PWR2 only, as a reference; no arcade check is graded on it. The arcade IC parks the
 * control bank mid-travel (314 steps) on a fixed 419.011 ppm.
 *   P2  row 2  ← no_insurge          red: pressure first move
 *       row 3  ← no_expansion        red: level first move, level extreme
 *       row 3  ← relief_leak         red: primary mass unchanged
 *       row 4  ← no_swell            red: SG level first move
 *       row 13 ← no_natcirc          red: flow floor (+ the P3 listing order)
 *       row 14 ← no_heaters          red: pressure first move, pressure at 300 s
 *       row 15 ← no_spray            red: pressure first move (+ the P3 listing)
 *   P3  row 11 ← xenon_uncompressed  red: rise/peak/fall inside the window, peak time
 *       row 12 ← no_decay_heat       red: core heat at 300 s is decay heat
 *       row 12.5 ← xenon_uncompressed red: peak time, 8.5 min
 *       row 16 ← would_trip_latch    red: the list empties
 *   critic round 1 (2026-12-17):
 *       row 13 ← no_coastdown        red: flow at 2 s > 60 %
 *       row 12 ← no_loop_lag         red: Tcold peaks no earlier than 3 s
 *       row 17, 17.5 ← feed_mass_trim red: SG level back toward the 65 % program
 */
'use strict';
var path = require('path');
var ROOT = path.join(__dirname, '..');
var ARGV = process.argv.slice(2);
var ARCADE_ONLY = ARGV.indexOf('--arcade-only') >= 0;
var VERBOSE = ARGV.indexOf('--verbose') >= 0;
var ROWS_ONLY = (function () { var i = ARGV.indexOf('--rows'); return i >= 0 ? ARGV[i + 1].split(',').map(Number) : null; })();

var PSI = 145.0377;                        /* psi per MPa */
function F(c) { return c * 9 / 5 + 32; }   /* degC -> degF */

/* ------------------------------------------------------------------ the PWR2 adapter */
var PWR2 = (function () {
  var RD = null;
  function load() {
    if (RD) return RD;
    require(path.join(ROOT, 'test', 'load_pwr2.js'));
    require(path.join(ROOT, 'layers', 'instructor_layer.js'));
    require(path.join(ROOT, 'layers', 'simulation_service.js'));
    RD = globalThis.RD; return RD;
  }
  function rec(s) {
    var t = s.true_state, x = t.reactivity_terms_pcm || {}, rg = (s.control_state.rod_groups || []).filter(function (g) { return g.id !== 'shutdown_rods'; })[0];
    return { P: t.power_pct, Q: t.core_heat_pct, Tavg: t.tavg_c, Th: t.thot_c, Tc: t.tcold_c, Prz: t.pressure_mpa,
      L: t.pzr_level_pct, SG: s.instruments.sg_level, Ps: t.steam_pressure_mpa, dump: t.steam_dump_valve_pct,
      xe: t.xenon_pct_eq, xe_pcm: x.xenon, flow: t.pump_flow_pct, mwe: t.mwe_output, B: t.boron_ppm,
      rod: rg ? rg.steps : null, mass: null, wt: ((s.rps_state || {}).would_trip || []).slice() };
  }
  function boot(accel) {
    load();
    var svc = new RD.SimulationService({ seed: 4242 });
    svc.selectPlant('pwr2', 'hot_full_power', null, { simplified: true });
    svc.running = true; svc.attentionStops = false; svc.timeAcceleration = 10;
    for (var i = 0; i < 30; i++) svc.tick();            /* 30 s settle, as the spec's probes */
    svc.timeAcceleration = accel || 1;
    var last = svc.tick(), t0 = svc.simTime;
    return {
      t: function () { return svc.simTime - t0; },
      adv: function () { last = svc.tick(); },
      sample: function () { return rec(last); },
      act: function (a, v) {
        var cs = last.control_state;
        switch (a) {
          case 'load': svc.handleCommand({ action: 'set_load_target', mwe: v }); break;
          case 'feed_manual': svc.handleCommand({ action: 'set_feedwater_flow', pct: v }); break;
          case 'rods': var g = cs.rod_groups.filter(function (g) { return g.id !== 'shutdown_rods'; })[0];
            svc.handleCommand({ action: 'rod_nudge', group_id: g.id, steps: v }); break;
          case 'boron_delta': svc.handleCommand({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: last.true_state.boron_ppm + v, engage: true }); break;
          case 'heaters': svc.handleCommand({ action: 'set_heater', power_pct: v }); break;
          case 'spray': svc.handleCommand({ action: 'set_spray', pct: v }); break;
          case 'rcp_off': svc.handleCommand({ action: 'set_rcp', running: false }); break;
          case 'scram': svc.handleCommand({ action: 'scram' }); break;
          default: throw new Error('PWR2 adapter: unknown action ' + a);
        }
      }
    };
  }
  return { name: 'PWR2', boot: boot, fastAccel: 1, slowAccel: 600 };
})();

/* ------------------------------------------------------------------ the ARCADE adapter */
var ARCADE = (function () {
  var RD = null;
  function load() {
    if (RD) return RD;
    try {
      require(path.join(ROOT, 'engines', 'pwr_arcade', 'pwr_arcade_config.js'));
      require(path.join(ROOT, 'engines', 'pwr_arcade', 'pwr_arcade_engine.js'));
    } catch (e) { if (e.code === 'MODULE_NOT_FOUND') return null; throw e; }
    RD = globalThis.RD; return RD;
  }
  function boot(accel, inject) {
    var E = load().pwr_arcade.createEngine({ inject: inject || null });
    var DT = accel === 'slow' ? 1.0 : 0.1, t = 0;
    return {
      engine: E,
      t: function () { return t; },
      adv: function () { E.step(DT); t += DT; },
      sample: function () {
        var s = E.state;
        return { P: s.power_pct, Q: s.core_heat_pct, Tavg: s.tavg_c, Th: s.thot_c, Tc: s.tcold_c, Prz: s.pressure_mpa,
          L: s.pzr_level_pct, SG: s.inst.sg_level_pct, Ps: s.steam_pressure_mpa, dump: s.dump_pct,
          xe: s.xenon_pct_eq, xe_pcm: s.xenon_pcm, flow: s.flow_pct, mwe: s.mwe, B: s.boron_ppm,
          rod: s.rod_steps, mass: s.rcs_mass_kg, wt: E.wouldTrip().slice() };
      },
      act: function (a, v) {
        switch (a) {
          case 'load': E.command({ action: 'set_load_target', mwe: v }); break;
          case 'feed_manual': E.command({ action: 'set_feedwater_flow', pct: v }); break;
          case 'rods': E.command({ action: 'rod_nudge', group_id: 'control', steps: v }); break;
          case 'boron_delta': E.command({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: E.state.boron_ppm + v }); break;
          case 'heaters': E.command({ action: 'set_heater', power_pct: v }); break;
          case 'spray': E.command({ action: 'set_spray', pct: v }); break;
          case 'rcp_off': E.command({ action: 'set_rcp', running: false }); break;
          case 'scram': E.command({ action: 'scram' }); break;
          default: throw new Error('ARCADE adapter: unknown action ' + a);
        }
      }
    };
  }
  return { name: 'ARCADE', boot: boot, fastAccel: 'fast', slowAccel: 'slow', available: function () { return !!load(); } };
})();

/* ------------------------------------------------------------------ trajectory helpers */
function ride(ad, accel, actions, window_s, inject) {
  var h = ad.boot(accel, inject), s0 = h.sample(), out = [], ai = 0;
  actions = actions.slice();   /* in order as written; an `at` may be a predicate */
  while (ai < actions.length && actions[ai].at <= 0) { h.act(actions[ai].a, actions[ai].v); ai++; }
  while (h.t() < window_s - 1e-9) {
    h.adv();
    var t = h.t(), s = h.sample(); s.t = t; out.push(s);
    while (ai < actions.length && (typeof actions[ai].at === 'function' ? actions[ai].at(s, out) : actions[ai].at <= t + 1e-9)) {
      h.act(actions[ai].a, actions[ai].v); ai++;
    }
  }
  return { s0: s0, s: out };
}
function d(r, k, s) { return s[k] - r.s0[k]; }
function extreme(r, k, tMax) {
  var best = 0, bt = 0;
  r.s.forEach(function (s) { if (s.t <= tMax + 1e-9) { var x = d(r, k, s); if (Math.abs(x) > Math.abs(best)) { best = x; bt = s.t; } } });
  return { v: best, t: bt };
}
function firstMove(r, k, tMax) {
  tMax = tMax || 300;
  var e = extreme(r, k, tMax), thr = 0.01 * Math.abs(e.v);
  if (!(thr > 0)) return { t: Infinity, sign: 0, ext: 0 };
  for (var i = 0; i < r.s.length; i++) {
    var x = d(r, k, r.s[i]);
    if (Math.abs(x) >= thr) return { t: r.s[i].t, sign: x > 0 ? 1 : -1, ext: e.v, extT: e.t };
  }
  return { t: Infinity, sign: 0, ext: e.v };
}
function at(r, t) { for (var i = 0; i < r.s.length; i++) if (r.s[i].t >= t - 1e-9) return r.s[i]; return r.s[r.s.length - 1]; }
function firstListed(r, id) { for (var i = 0; i < r.s.length; i++) if (r.s[i].wt.indexOf(id) >= 0) return r.s[i].t; return Infinity; }
function argPeak(r, k, sign, tMax) {
  var best = -Infinity, bt = 0;
  r.s.forEach(function (s) { if (s.t <= (tMax || Infinity)) { var x = sign * d(r, k, s); if (x > best) { best = x; bt = s.t; } } });
  return { t: bt, v: sign * best };
}
function sgn(x) { return x > 0 ? '+' : (x < 0 ? '−' : '0'); }
function timeTo(r, k, delta) {   /* first time d(k) crosses delta (signed) */
  for (var i = 0; i < r.s.length; i++) { var x = d(r, k, r.s[i]); if (delta < 0 ? x <= delta : x >= delta) return r.s[i].t; }
  return Infinity;
}

/* ------------------------------------------------------------------ the rows (spec §7) */
/* Each row: run(ad, inject) -> data; checks(data, ctx) -> [{name, ok, got}]; info(data) -> string. */
var LOAD50 = [{ at: 0, a: 'load', v: 50 }];
var ROWS = [
  { n: 1, title: 'Load 100→50 MWe: Ps ↑, then Tcold ↑, then power ↓ (A1)', ride: { act: LOAD50, w: 300 }, shared: 'load50',
    checks: function (r) {
      var ps = firstMove(r, 'Ps'), tc = firstMove(r, 'Tc'), p = firstMove(r, 'P');
      return [
        ['Ps first move +', ps.sign > 0, sgn(ps.sign) + ' @' + ps.t.toFixed(1) + ' s'],
        ['Tcold first move +', tc.sign > 0, sgn(tc.sign) + ' @' + tc.t.toFixed(1) + ' s'],
        ['power first move −', p.sign < 0, sgn(p.sign) + ' @' + p.t.toFixed(1) + ' s'],
        /* DEPARTURE from spec §7 ("Ps ↑, then Tcold ↑, then power ↓"): at 0.1 s PWR2 MEASURES Tcold's first
         * move at 1.6 s and power's at 1.4 s (its moderator reads the core node, not the loop's cold leg),
         * so only the first link of the chain is asserted. */
        ['order Ps first (Ps ≤ Tcold, Ps ≤ power)', ps.t <= tc.t && ps.t <= p.t, ps.t.toFixed(1) + ' ≤ ' + tc.t.toFixed(1) + ', ' + p.t.toFixed(1)]
      ];
    },
    info: function (r) { return 'Ps ' + (d(r, 'Ps', at(r, 2)) * PSI).toFixed(1) + ' psi, Tc ' + (d(r, 'Tc', at(r, 2)) * 1.8).toFixed(2) + ' °F, P ' + d(r, 'P', at(r, 2)).toFixed(1) + ' % at 2 s; P ' + d(r, 'P', at(r, 20)).toFixed(1) + ' % at 20 s'; },
    measured: function (r) { return [['power at 20 s ≈ −25.4 %', d(r, 'P', at(r, 20)), -25.4, 0.25]]; } },
  { n: 2, title: 'Same: pressurizer pressure ↑ while Tavg rises (A3)', shared: 'load50',
    checks: function (r) {
      var pz = firstMove(r, 'Prz'), ta = firstMove(r, 'Tavg'), pk = argPeak(r, 'Prz', 1), tk = argPeak(r, 'Tavg', 1);
      return [
        ['pressure first move +', pz.sign > 0, sgn(pz.sign) + ' @' + pz.t.toFixed(1) + ' s'],
        ['Tavg first move +', ta.sign > 0, sgn(ta.sign) + ' @' + ta.t.toFixed(1) + ' s'],
        ['pressure peaks while Tavg still rising (t_pk P ≤ t_pk Tavg)', pk.t <= tk.t, pk.t.toFixed(1) + ' ≤ ' + tk.t.toFixed(1)]
      ];
    },
    info: function (r) { var pk = argPeak(r, 'Prz', 1); return 'peak +' + (pk.v * PSI).toFixed(0) + ' psi at ' + pk.t.toFixed(1) + ' s'; },
    measured: function (r) { var pk = argPeak(r, 'Prz', 1); return [['pressure peak ≈ +103 psi', pk.v * PSI, 103, 0.25]]; } },
  { n: 3, title: 'Same: pressurizer level ↑, primary mass unchanged (A4)', shared: 'load50',
    checks: function (r) {
      var l = firstMove(r, 'L'), out = [['level first move +', l.sign > 0, sgn(l.sign) + ' @' + l.t.toFixed(1) + ' s'],
        ['level extreme +', l.ext > 0, '+' + l.ext.toFixed(2) + ' pts']];
      if (r.s0.mass !== null) {
        var dm = 0; r.s.forEach(function (s) { dm = Math.max(dm, Math.abs(s.mass - r.s0.mass)); });
        out.push(['primary mass unchanged (|Δm| ≤ 1e-9·m)', dm <= 1e-9 * r.s0.mass, dm.toExponential(2) + ' kg']);
      }
      return out;
    },
    info: function (r) { var pk = argPeak(r, 'L', 1); return 'level +' + pk.v.toFixed(1) + ' pts at ' + pk.t.toFixed(0) + ' s' + (r.s0.mass === null ? ' (mass: not asserted — PWR2 runs CVCS)' : ''); },
    measured: function (r) { return [['level at 40 s ≈ +14.1 pts', d(r, 'L', at(r, 40)), 14.1, 0.25]]; } },
  { n: 4, title: 'Same: indicated SG level ↓ first (A9)', shared: 'load50',
    checks: function (r) { var g = firstMove(r, 'SG'); return [['SG level first move −', g.sign < 0, sgn(g.sign) + ' @' + g.t.toFixed(1) + ' s']]; },
    info: function (r) { return 'SG ' + r.s0.SG.toFixed(1) + ' → ' + at(r, 14).SG.toFixed(1) + ' % at 14 s'; },
    measured: function (r) { return [['SG level at 14 s ≈ 48.3 %', at(r, 14).SG, 48.3, 0.15]]; } },
  { n: 5, title: 'Load 100→0 MWe: dump opens; Ps held near 1,020 psia', ride: { act: [{ at: 0, a: 'load', v: 0 }], w: 300 },
    checks: function (r) {
      var dm = 0, pmax = 0; r.s.forEach(function (s) { dm = Math.max(dm, s.dump); pmax = Math.max(pmax, s.Ps); });
      var pEnd = at(r, 300).Ps * PSI;
      /* no "safeties stay shut" claim: PWR2 MEASURES a 1,109 psia peak, past the 1,099.7 psia lift */
      return [['dump opens (peak ≥ 10 %)', dm >= 10, dm.toFixed(1) + ' %'],
        ['Ps at 300 s within 1,020 ± 50 psia', Math.abs(pEnd - 1020) <= 50, pEnd.toFixed(0) + ' psia']];
    },
    info: function (r) { return 'dump ' + at(r, 10).dump.toFixed(1) + ' % at 10 s; Ps ' + (at(r, 300).Ps * PSI).toFixed(0) + ' psia at 300 s'; },
    measured: function (r) { return [['dump at 10 s ≈ 47.6 %', at(r, 10).dump, 47.6, 0.30]]; } },
  { n: 6, title: 'Feed 80 % manual: SG ↓, then Tavg ↑, power ↓; low-low SG listed (A5)', ride: { act: [{ at: 0, a: 'feed_manual', v: 80 }], w: 300 },
    checks: function (r) {
      var g = firstMove(r, 'SG'), ta = firstMove(r, 'Tavg'), p = firstMove(r, 'P'), tl = firstListed(r, 'sg_lolo_level');
      return [['SG level first move −', g.sign < 0, sgn(g.sign) + ' @' + g.t.toFixed(1)],
        ['Tavg first move +', ta.sign > 0, sgn(ta.sign) + ' @' + ta.t.toFixed(1)],
        ['power first move −', p.sign < 0, sgn(p.sign) + ' @' + p.t.toFixed(1)],
        /* DEPARTURE from spec §7 ("level ↓, then Tavg ↑, power ↓"): PWR2 MEASURES the first moves at SG 7.7 s,
         * Tavg 5.4 s, power 5.0 s (its level gauge lags and carries noise), so signs only. */
        ['low-low SG level listed by 300 s', tl <= 300, isFinite(tl) ? tl.toFixed(1) + ' s' : 'never']];
    },
    info: function (r) { return 'SG ' + d(r, 'SG', at(r, 120)).toFixed(1) + ' pts, Tavg ' + (d(r, 'Tavg', at(r, 120)) * 1.8).toFixed(2) + ' °F at 120 s; lo-lo listed ' + firstListed(r, 'sg_lolo_level').toFixed(1) + ' s'; },
    measured: function (r) { return [['SG at 120 s ≈ −30.7 pts', d(r, 'SG', at(r, 120)), -30.7, 0.30]]; } },
  { n: 7, title: 'Feed 120 % manual: SG ↑, Tavg ↓, power ↑', ride: { act: [{ at: 0, a: 'feed_manual', v: 120 }], w: 300 },
    checks: function (r) {
      var g = firstMove(r, 'SG'), ta = firstMove(r, 'Tavg'), p = firstMove(r, 'P');
      return [['SG level first move +', g.sign > 0, sgn(g.sign) + ' @' + g.t.toFixed(1)],
        ['Tavg first move −', ta.sign < 0, sgn(ta.sign) + ' @' + ta.t.toFixed(1)],
        ['power first move +', p.sign > 0, sgn(p.sign) + ' @' + p.t.toFixed(1)]];
    },
    info: function (r) { var s = at(r, 120); return 'SG ' + d(r, 'SG', s).toFixed(1) + ' pts, Tavg ' + (d(r, 'Tavg', s) * 1.8).toFixed(2) + ' °F, P ' + d(r, 'P', s).toFixed(1) + ' % at 120 s'; },
    measured: function (r) { return [['SG at 120 s ≈ +30.7 pts', d(r, 'SG', at(r, 120)), 30.7, 0.30]]; } },
  { n: 8, title: 'Rods out 10 steps: power peaks before Tavg; power returns (A8)', ride: { act: [{ at: 0, a: 'rods', v: 10 }], w: 300 }, shared: 'rods_out',
    checks: function (r) {
      var p = firstMove(r, 'P'), ta = firstMove(r, 'Tavg'), pp = argPeak(r, 'P', 1), tp = argPeak(r, 'Tavg', 1), pe = d(r, 'P', at(r, 300));
      return [['power first move +', p.sign > 0, sgn(p.sign)], ['Tavg first move +', ta.sign > 0, sgn(ta.sign)],
        ['power peaks before Tavg', pp.t < tp.t, pp.t.toFixed(1) + ' < ' + tp.t.toFixed(1)],
        ['power returns (|ΔP(300)| ≤ 25 % of its peak)', Math.abs(pe) <= 0.25 * Math.abs(pp.v), pe.toFixed(2) + ' vs peak ' + pp.v.toFixed(2)]];
    },
    info: function (r) { return 'P ' + d(r, 'P', at(r, 5)).toFixed(1) + ' % at 5 s, ' + d(r, 'P', at(r, 120)).toFixed(1) + ' % at 120 s; Tavg ' + (argPeak(r, 'Tavg', 1).v * 1.8).toFixed(2) + ' °F peak'; },
    measured: function (r) { return [['power at 5 s ≈ +5.1 %', d(r, 'P', at(r, 5)), 5.1, 0.35]]; } },
  { n: 9, title: 'Rods in 10 steps: mirror of row 8', ride: { act: [{ at: 0, a: 'rods', v: -10 }], w: 300 }, shared: 'rods_in',
    checks: function (r) {
      var p = firstMove(r, 'P'), ta = firstMove(r, 'Tavg'), pp = argPeak(r, 'P', -1), tp = argPeak(r, 'Tavg', -1), pe = d(r, 'P', at(r, 300));
      return [['power first move −', p.sign < 0, sgn(p.sign)], ['Tavg first move −', ta.sign < 0, sgn(ta.sign)],
        ['power trough before Tavg trough', pp.t < tp.t, pp.t.toFixed(1) + ' < ' + tp.t.toFixed(1)],
        ['power returns (|ΔP(300)| ≤ 25 % of its trough)', Math.abs(pe) <= 0.25 * Math.abs(pp.v), pe.toFixed(2) + ' vs ' + pp.v.toFixed(2)]];
    },
    info: function (r) { return 'P ' + d(r, 'P', at(r, 5)).toFixed(1) + ' % at 5 s; Tavg ' + (argPeak(r, 'Tavg', -1).v * 1.8).toFixed(2) + ' °F trough; −2 % at ' + timeTo(r, 'P', -2).toFixed(1) + ' s'; },
    measured: function (r) { return [['power at 5 s ≈ −5.2 %', d(r, 'P', at(r, 5)), -5.2, 0.35]]; } },
  { n: 10, pwr2Only: true, title: 'Boron +50 ppm: power, Tavg ↓, slower than row 9 (PWR2 reference only: the arcade plant has no boron)', ride: { act: [{ at: 0, a: 'boron_delta', v: 50 }], w: 300 }, needs: 9,
    checks: function (r, ctx) {
      var p = firstMove(r, 'P'), ta = firstMove(r, 'Tavg'), t10 = timeTo(r, 'P', -2), t9 = ctx.row9 ? timeTo(ctx.row9, 'P', -2) : NaN;
      return [['power first move −', p.sign < 0, sgn(p.sign)], ['Tavg first move −', ta.sign < 0, sgn(ta.sign)],
        ['slower than rods in (time to −2 %)', t10 > t9, t10.toFixed(1) + ' s > ' + t9.toFixed(1) + ' s']];
    },
    info: function (r) { return 'P ' + d(r, 'P', at(r, 10)).toFixed(1) + ' % at 10 s; Tavg ' + (d(r, 'Tavg', at(r, 120)) * 1.8).toFixed(1) + ' °F at 120 s; B +' + d(r, 'B', at(r, 10)).toFixed(1) + ' ppm at 10 s, +' + d(r, 'B', at(r, 60)).toFixed(1) + ' at 60 s'; },
    measured: function (r) { return [['power at 10 s ≈ −2.8 %', d(r, 'P', at(r, 10)), -2.8, 0.35]]; } },
  { n: 11, title: 'Load 100→80 MWe, wait: xenon ↑, peak, ↓; peak ≈ PWR2 ÷ 60 ± 15 % (A7)', slow: true,
    ride: { act: [{ at: 0, a: 'load', v: 80 }], w: { PWR2: 10 * 3600, ARCADE: 10 * 60 } },
    checks: function (r, ctx, ad) {
      var x = firstMove(r, 'xe', Infinity), pk = argPeak(r, 'xe', 1), end = r.s[r.s.length - 1], xp = firstMove(r, 'xe_pcm', Infinity);
      var out = [['xenon first move +', x.sign > 0, sgn(x.sign)], ['xenon pcm first move − (more negative)', xp.sign < 0, sgn(xp.sign)],
        ['xenon peaks inside the window and falls back (end ≤ peak − 1 pt)', end.xe <= r.s0.xe + pk.v - 1 && pk.t < end.t, 'peak ' + (r.s0.xe + pk.v).toFixed(1) + ' %, end ' + end.xe.toFixed(1) + ' %']];
      if (ad === 'ARCADE') { var ref = ctx.xe11_pwr2 / 60; out.push(['peak time ≈ PWR2 ÷ 60 ± 15 %', Math.abs(pk.t - ref) <= 0.15 * ref, pk.t.toFixed(0) + ' s vs ' + ref.toFixed(0) + ' s']); }
      return out;
    },
    info: function (r) { var pk = argPeak(r, 'xe', 1); return 'peak ' + (r.s0.xe + pk.v).toFixed(1) + ' % at ' + (pk.t / 3600).toFixed(2) + ' h (' + (pk.t / 60).toFixed(2) + ' min)'; },
    measured: function (r) { var pk = argPeak(r, 'xe', 1); return [['xenon peak ≈ 109.4 %', r.s0.xe + pk.v, 109.4, 0.02], ['peak time ≈ 4.61 h', pk.t / 3600, 4.61, 0.05]]; } },
  { n: 12, title: 'Trip: heat ↓ to decay; Thot, level, pressure ↓; SG level ↓ first (A6)', ride: { act: [{ at: 0, a: 'scram' }], w: 300 },
    checks: function (r) {
      var q = firstMove(r, 'Q'), th = firstMove(r, 'Th'), l = firstMove(r, 'L'), pz = firstMove(r, 'Prz'), g = firstMove(r, 'SG'), q300 = at(r, 300).Q;
      return [['core heat first move −', q.sign < 0, sgn(q.sign)], ['core heat at 300 s is decay heat, not 0 (> 0.3 %)', q300 > 0.3, q300.toFixed(2) + ' %'],
        ['Thot first move −', th.sign < 0, sgn(th.sign)], ['pressurizer level first move −', l.sign < 0, sgn(l.sign)],
        ['Tcold peaks no earlier than 3 s (loop transit)', argPeak(r, 'Tc', 1, 60).t >= 3, '+' + (argPeak(r, 'Tc', 1, 60).v * 1.8).toFixed(1) + ' °F at ' + argPeak(r, 'Tc', 1, 60).t.toFixed(1) + ' s'],
        ['pressure first move −', pz.sign < 0, sgn(pz.sign)], ['SG level first move −', g.sign < 0, sgn(g.sign)]];
    },
    info: function (r) { return 'Q ' + d(r, 'Q', at(r, 2)).toFixed(1) + ' % at 2 s, ' + at(r, 300).Q.toFixed(2) + ' % at 300 s; L ' + extreme(r, 'L', 300).v.toFixed(1) + ' pts; P ' + (extreme(r, 'Prz', 300).v * PSI).toFixed(0) + ' psi; SG ' + r.s0.SG.toFixed(1) + ' → ' + at(r, 10).SG.toFixed(1) + ' % at 10 s'; },
    measured: function (r) { return [['core heat at 2 s ≈ −87.8 %', d(r, 'Q', at(r, 2)), -87.8, 0.10], ['SG at 10 s ≈ 38.2 %', at(r, 10).SG, 38.2, 0.15]]; } },
  { n: 12.5, title: 'Trip, long: xenon peak ≈ PWR2 ÷ 60 ± 15 % (A6)', slow: true, ride: { act: [{ at: 0, a: 'scram' }], w: { PWR2: 14 * 3600, ARCADE: 14 * 60 } },
    checks: function (r, ctx, ad) {
      var pk = argPeak(r, 'xe', 1), out = [['xenon rises after the trip', pk.v > 0, '+' + pk.v.toFixed(1) + ' pts']];
      if (ad === 'ARCADE') {
        var ref = ctx.xe12_pwr2 / 60; out.push(['peak time ≈ PWR2 ÷ 60 ± 15 %', Math.abs(pk.t - ref) <= 0.15 * ref, pk.t.toFixed(0) + ' s vs ' + ref.toFixed(0) + ' s']);
        out.push(['P3: peak at 8.5 min ± 10 %', Math.abs(pk.t - 510) <= 51, (pk.t / 60).toFixed(2) + ' min']);
      }
      return out;
    },
    info: function (r) { var pk = argPeak(r, 'xe', 1); return 'peak ' + (r.s0.xe + pk.v).toFixed(1) + ' % at ' + (pk.t / 3600).toFixed(2) + ' h (' + (pk.t / 60).toFixed(2) + ' min)'; },
    measured: function (r) { var pk = argPeak(r, 'xe', 1); return [['xenon peak ≈ 189.5 %', r.s0.xe + pk.v, 189.5, 0.02], ['peak time ≈ 8.48 h', pk.t / 3600, 8.48, 0.05]]; } },
  { n: 17, title: 'Feed AUTO returns SG level toward the 65 % program after a load cut (§9 item 5)', ride: { act: LOAD50, w: 600 },
    checks: function (r) { var e = at(r, 600).SG, worst = 0; r.s.forEach(function (s) { worst = Math.max(worst, Math.abs(s.SG - 65)); });
      return [['SG level within 5 pts of 65 % at 600 s and closer than its worst', Math.abs(e - 65) <= 5 && Math.abs(e - 65) < worst, e.toFixed(1) + ' % (worst ' + worst.toFixed(1) + ' pts off)']]; },
    info: function (r) { return 'SG ' + at(r, 300).SG.toFixed(1) + ' % at 300 s, ' + at(r, 600).SG.toFixed(1) + ' % at 600 s'; } },
  { n: 17.5, title: 'Feed AUTO returns SG level toward the 65 % program after a trip', ride: { act: [{ at: 0, a: 'scram' }], w: 600 },
    checks: function (r) { var e = at(r, 600).SG, worst = 0; r.s.forEach(function (s) { worst = Math.max(worst, Math.abs(s.SG - 65)); });
      return [['SG level within 10 pts of 65 % at 600 s and closer than its worst', Math.abs(e - 65) <= 10 && Math.abs(e - 65) < worst, e.toFixed(1) + ' % (worst ' + worst.toFixed(1) + ' pts off)']]; },
    info: function (r) { return 'SG ' + at(r, 300).SG.toFixed(1) + ' % at 300 s, ' + at(r, 600).SG.toFixed(1) + ' % at 600 s'; } },
  { n: 13, title: 'RCPs off: flow ↓ to a floor > 0; Thot ↑, Tcold ↓; low flow, then OTΔT', ride: { act: [{ at: 0, a: 'rcp_off' }], w: 300 },
    checks: function (r) {
      var f = firstMove(r, 'flow'), th = firstMove(r, 'Th'), tc = firstMove(r, 'Tc'), fmin = Infinity;
      r.s.forEach(function (s) { fmin = Math.min(fmin, s.flow); });
      var lf = firstListed(r, 'lo_flow'), ot = firstListed(r, 'ot_delta_t');
      var f2 = at(r, 2).flow;
      return [['flow first move −', f.sign < 0, sgn(f.sign)], ['flow floor > 5 %', fmin > 5, fmin.toFixed(1) + ' %'],
        ['pumps coast down: flow at 2 s > 60 % (spec: −14 % at 2 s)', f2 > 60, f2.toFixed(1) + ' %'],
        ['Thot first move +', th.sign > 0, sgn(th.sign)], ['Tcold first move −', tc.sign < 0, sgn(tc.sign)],
        ['low flow listed, then OTΔT', isFinite(lf) && isFinite(ot) && lf < ot, lf.toFixed(1) + ' s, ' + ot.toFixed(1) + ' s']];
    },
    info: function (r) { var fmin = Infinity; r.s.forEach(function (s) { fmin = Math.min(fmin, s.flow); }); return 'flow ' + d(r, 'flow', at(r, 2)).toFixed(1) + ' % at 2 s, floor ' + fmin.toFixed(1) + ' %; lo flow ' + firstListed(r, 'lo_flow').toFixed(1) + ' s, OTΔT ' + firstListed(r, 'ot_delta_t').toFixed(1) + ' s'; },
    measured: function (r) { var fmin = Infinity; r.s.forEach(function (s) { fmin = Math.min(fmin, s.flow); }); return [['flow floor ≈ 20.7 %', fmin, 20.7, 0.15]]; } },
  { n: 14, title: 'Heaters 100 %: pressure ↑', ride: { act: [{ at: 0, a: 'heaters', v: 100 }], w: 300 },
    checks: function (r) { var p = firstMove(r, 'Prz'); return [['pressure first move +', p.sign > 0, sgn(p.sign)], ['pressure up at 300 s', d(r, 'Prz', at(r, 300)) > 0, '+' + (d(r, 'Prz', at(r, 300)) * PSI).toFixed(1) + ' psi']]; },
    info: function (r) { return '+' + (d(r, 'Prz', at(r, 300)) * PSI).toFixed(1) + ' psi at 300 s'; },
    measured: function (r) { return [['pressure at 300 s ≈ +30 psi', d(r, 'Prz', at(r, 300)) * PSI, 30, 0.35]]; } },
  { n: 15, title: 'Spray 100 %: pressure ↓; low pressurizer pressure listed', ride: { act: [{ at: 0, a: 'spray', v: 100 }], w: 360 },
    checks: function (r) { var p = firstMove(r, 'Prz'), tl = firstListed(r, 'lo_pzr_press'); return [['pressure first move −', p.sign < 0, sgn(p.sign)], ['low pressurizer pressure listed by 360 s', tl <= 360, isFinite(tl) ? tl.toFixed(1) + ' s' : 'never']]; },
    info: function (r) { return (d(r, 'Prz', at(r, 10)) * PSI).toFixed(1) + ' psi at 10 s, ' + (d(r, 'Prz', at(r, 300)) * PSI).toFixed(0) + ' psi at 300 s; listed ' + firstListed(r, 'lo_pzr_press').toFixed(1) + ' s'; },
    measured: function (r) { return [['pressure at 10 s ≈ −26 psi', d(r, 'Prz', at(r, 10)) * PSI, -26, 0.35], ['pressure at 300 s ≈ −451 psi', d(r, 'Prz', at(r, 300)) * PSI, -451, 0.15]]; } },
  { n: 16, title: 'Row 15, then spray 0 + heaters 100 %: would_trip empties once back inside', ride: {
      act: [{ at: 0, a: 'spray', v: 100 },
        { at: function (s) { return s.wt.length > 0; }, a: 'spray', v: 0 },
        { at: function (s, out) { return out.length > 1 && out[out.length - 2].wt.length > 0; }, a: 'heaters', v: 100 }], w: 1200 },
    checks: function (r) {
      var tl = Infinity, i0 = -1; for (var i = 0; i < r.s.length; i++) if (r.s[i].wt.length) { tl = r.s[i].t; i0 = i; break; }
      /* Under spray the FIRST listing is OTΔT on both engines' physics: its setpoint falls with pressure
       * (k2 term) and crosses the full-power ΔT near 1,927 psia, before low pressure (1,775). PWR2 MEASURES
       * OTΔT listed at 174.8 s, empty at 177.3 s, a 0.2 s noise re-listing at 196.9 s, then empty. So the
       * claim is "it clears", graded on the last 600 s, not "it never flickers at the boundary". */
      var tc = Infinity; if (i0 >= 0) for (var j = i0; j < r.s.length; j++) if (!r.s[j].wt.length) { tc = r.s[j].t; break; }
      var lastFull = true; r.s.forEach(function (s) { if (s.t >= 600 && s.wt.length) lastFull = false; });
      var end = r.s[r.s.length - 1];
      return [['a trip is listed', isFinite(tl), isFinite(tl) ? tl.toFixed(1) + ' s [' + r.s[i0].wt.join(',') + ']' : 'never'],
        ['the list empties after the listing', isFinite(tc), isFinite(tc) ? tc.toFixed(1) + ' s' : 'never'],
        ['and stays empty over 600–1,200 s, pressure recovering', lastFull && end.Prz > at(r, tc).Prz, 'end ' + (end.Prz * PSI).toFixed(0) + ' psia']];
    },
    info: function () { return ''; } }
];

/* ------------------------------------------------------------------ driver */
var pass = 0, fail = 0, rec = [];
function check(name, ok, got) { rec.push({ name: name, ok: ok }); if (ok) pass++; else fail++; console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + name + (got !== undefined ? '  [' + got + ']' : '')); }
function rowRide(ad, row, inject) {   /* inject: arcade only */
  var w = typeof row.ride.w === 'object' ? row.ride.w[ad.name] : row.ride.w;
  return ride(ad, row.slow ? ad.slowAccel : ad.fastAccel, row.ride.act, w, inject);
}
var SPEC_XE11_S = 4.61 * 3600, SPEC_XE12_S = 8.48 * 3600;  /* the spec's MEASURED PWR2 peak times */

function runEngine(ad, ctx) {
  var cache = {}, results = {};
  ROWS.forEach(function (row) {
    if (ROWS_ONLY && ROWS_ONLY.indexOf(Math.floor(row.n)) < 0 && !(row.n === 9 && ROWS_ONLY.indexOf(10) >= 0)) return;
    if (row.pwr2Only && ad.name !== 'PWR2') return;
    var src = row.ride ? row : ROWS.filter(function (x) { return x.shared === row.shared && x.ride; })[0];
    var key = row.shared || ('row' + row.n), t0 = Date.now();
    var r = cache[key] || (cache[key] = rowRide(ad, src));
    results[row.n] = r;
    if (row.n === 9) ctx.row9 = r;
    if (ad.name === 'PWR2' && row.n === 11) ctx.xe11_pwr2 = argPeak(r, 'xe', 1).t;
    if (ad.name === 'PWR2' && row.n === 12.5) ctx.xe12_pwr2 = argPeak(r, 'xe', 1).t;
    console.log('[' + ad.name + '] row ' + row.n + ' — ' + row.title + '  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s wall)');
    var info = row.info(r); if (info) console.log('    ' + info);
    row.checks(r, ctx, ad.name).forEach(function (c) { check(ad.name + ' row ' + row.n + ': ' + c[0], c[1], c[2]); });
    if (ad.name === 'PWR2' && row.measured) row.measured(r).forEach(function (m) {
      var got = m[1], ref = m[2], tol = m[3], ok = isFinite(got) && Math.abs(got - ref) <= Math.abs(ref) * tol;
      check('PWR2 row ' + row.n + ' reproduces MEASURED: ' + m[0] + ' (± ' + (tol * 100).toFixed(0) + ' %)', ok, got.toFixed(2));
    });
  });
  return results;
}

/* INJECTION PROOFS (arcade only). Each entry breaks ONE coupling in the arcade engine (the engine's
 * `inject` option) and the named row must go red — at least one of its checks fails. Recorded results
 * are in the header block "INJECTION RECORD" below the driver. */
var INJECTIONS = [
  { row: 1, inj: 'sg_pressure_frozen' },   /* steam pressure no longer follows the SG pool */
  { row: 5, inj: 'no_dump' },              /* the dump never opens */
  { row: 6, inj: 'feed_no_subcool' },      /* feed flow no longer changes the SG's heat sink */
  { row: 7, inj: 'feed_no_subcool' },
  { row: 8, inj: 'no_feedback' },          /* Doppler and moderator off: power never returns */
  { row: 9, inj: 'no_feedback' },
  { row: 2, inj: 'no_insurge' },           /* the insurge no longer compresses the steam space */
  { row: 3, inj: 'no_expansion' },         /* the level no longer follows Tavg */
  { row: 3, inj: 'relief_leak' },          /* 0.5 kg/s leaves the primary: the mass check must see it */
  { row: 4, inj: 'no_swell' },             /* the SG level reads collapsed mass only */
  { row: 13, inj: 'no_natcirc' },          /* no natural-circulation floor */
  { row: 14, inj: 'no_heaters' },          /* heater demand no longer reaches the pressure */
  { row: 15, inj: 'no_spray' },            /* spray demand no longer reaches the pressure */
  { row: 11, inj: 'xenon_uncompressed' },  /* xenon at 1×: no peak inside the 10-minute window */
  { row: 12, inj: 'no_decay_heat' },       /* core heat = fission power: falls to ~0 */
  { row: 12.5, inj: 'xenon_uncompressed' },
  { row: 16, inj: 'would_trip_latch' },    /* a listed trip never clears */
  { row: 13, inj: 'no_coastdown' },        /* flow drops straight to the natural-circulation floor (critic L1) */
  { row: 12, inj: 'no_loop_lag' },         /* loop ΔT follows core heat at once (critic L2) */
  { row: 17, inj: 'feed_mass_trim' },      /* AUTO trims to the starting SG mass, not the level program (critic M1) */
  { row: 17.5, inj: 'feed_mass_trim' }
];
function runInjections(ctx) {
  INJECTIONS.forEach(function (j) {
    if (ROWS_ONLY && ROWS_ONLY.indexOf(Math.floor(j.row)) < 0) return;
    var row = ROWS.filter(function (x) { return x.n === j.row; })[0];
    var src = row.ride ? row : ROWS.filter(function (x) { return x.shared === row.shared && x.ride; })[0];
    var c2 = Object.assign({}, ctx);
    if (j.row === 10) c2.row9 = rowRide(ARCADE, ROWS.filter(function (x) { return x.n === 9; })[0]);
    var r = rowRide(ARCADE, src, j.inj);
    var res = row.checks(r, c2, 'ARCADE'), red = res.filter(function (c) { return !c[1]; });
    check('ARCADE injection ' + j.inj + ' reddens row ' + j.row, red.length > 0, red.length ? red.map(function (c) { return c[0]; }).join('; ') : 'row stayed green');
  });
}

var ctx = { xe11_pwr2: SPEC_XE11_S, xe12_pwr2: SPEC_XE12_S };
var T0 = Date.now();
if (!ARCADE_ONLY) runEngine(PWR2, ctx);
if (ARCADE.available()) {
  runEngine(ARCADE, ctx);
  runInjections(ctx);
}
module.exports.ROWS = ROWS; module.exports.ride = ride; module.exports.ARCADE = ARCADE;
console.log('\n  wall ' + ((Date.now() - T0) / 1000).toFixed(0) + ' s');
console.log('  run_arcade_parity: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
process.exit(fail ? 1 : 0);
