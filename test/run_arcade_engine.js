/* run_arcade_engine.js — engine-direct acceptance for the Simplified PWR "arcade" engine
 * (Blueprint/pwr_arcade_engine_spec.md §8). The direction-parity rows live in run_arcade_parity.js;
 * this file holds the checks that need only the arcade engine.
 *
 * P1  full power drifts < 0.1 % and < 0.1 degF in 10 min untouched; ≥ 1,000,000 sub-steps/s;
 *     the secondary is closed (SG + hotwell mass constant through a load cut).
 * P3  (added in P3) the xenon effect signals and Hard Rule 1 (would_trip reads instruments).
 *
 * INJECTION RECORD — every check is run again against an engine with ONE coupling broken
 * (createEngine({ inject })) and must go red; the runner asserts that itself, so a check that
 * cannot fail is a red here, not a silent pass:
 *   drift ×2          ← no_bias       (the IC's reactivity balance removed)
 *   sub-steps/s       ← slow_step     (4,000 exp() calls added to every sub-step)
 *   secondary closed  ← hotwell_leak  (the hotwell stops taking back what the SG loses)
 *   P3 forecast       ← forecast_no_iodine   (the iodine term dropped from the closed form)
 *   P3 rate           ← xenon_rate_unscaled  (the published rate loses its ×60)
 *   P3 rod worth ×3   ← rod_worth_k1         (published slope uses K = 1, not the curve's 0.36)
 *   P3 boron worth    ← boron_worth_no_mod   (the moderator's boron factor dropped)
 *   P3 HR1            ← would_trip_truth     (would_trip evaluated on true values)
 *   P3 clears         ← would_trip_latch     (a listed trip stays listed)
 *   P3 scram          ← scram_no_sd          (the shutdown bank stays out on a trip)
 *   P3 reset          ← reset_ignored        (RESET leaves the trip latched)
 *   M2 bounded+signed ← steps_differential   (the old total pcm ÷ differential worth)
 *   M2 zero at latch  ← xe_ref_never         (the reference never latches)
 *   L3 gauge          ← gauge_no_bias        (the error reaches protection but not the gauge)
 *   H1 never zero ×3  ← old_steady_detector  (power/Tavg-rate detector, re-latching every sub-step)
 *   H1 auto latch     ← xe_ref_never         (the reference never latches)
 *   L-b hot leg       ← hot_leg_lag          (Thot lags with the loop, as round 1 had it)
 *
 * The speed floor is the spec's 1,000,000 sub-steps/s on this machine's best of three 1 s windows;
 * the measured figure is printed. Engine-direct only: the service and board are not timed here.
 *
 * Run: node test/run_arcade_engine.js
 */
'use strict';
var path = require('path');
require(path.join(__dirname, '..', 'engines', 'pwr_arcade', 'pwr_arcade_config.js'));
require(path.join(__dirname, '..', 'engines', 'pwr_arcade', 'pwr_arcade_engine.js'));
var NS = globalThis.RD.pwr_arcade;

var pass = 0, fail = 0, n = 0;
function check(name, ok, got) { n++; if (ok) pass++; else fail++; console.log('  ' + (ok ? 'PASS' : 'FAIL') + '  ' + name + (got !== undefined ? '  [' + got + ']' : '')); }

/* the three rides the xenon-reference checks use (critic round 2): two load cuts and a trip followed by a
 * restart through 8 % (reset at 60 s, both banks pulled, load 30 MWe) */
var RIDES = [
  { name: '100→80 MWe', acts: [{ t: 0, c: { action: 'set_load_target', mwe: 80 } }] },
  { name: '100→50 MWe', acts: [{ t: 0, c: { action: 'set_load_target', mwe: 50 } }] },
  { name: 'trip + restart', acts: [{ t: 0, c: { action: 'scram' } }, { t: 60, c: { action: 'reset_rps' } },
    { t: 61, c: { action: 'set_rod_target', group_id: 'shutdown', steps: 627 } }, { t: 65, c: { action: 'set_rod_target', group_id: 'control', steps: 627 } },
    { t: 65, c: { action: 'set_load_target', mwe: 30 } }] }
];

/* each probe returns [ [name, ok, got], ... ] for an engine built with `inject` */
var PROBES = [
  { name: 'P1 drift', inj: 'no_bias', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), p0 = E.state.power_pct, t0 = E.state.tavg_c;
    for (var i = 0; i < 6000; i++) E.step(0.1);
    var dp = E.state.power_pct - p0, dt = (E.state.tavg_c - t0) * 1.8;
    return [['full power drifts < 0.1 % in 600 s untouched', Math.abs(dp) < 0.1, dp.toExponential(2) + ' %'],
            ['Tavg drifts < 0.1 °F in 600 s untouched', Math.abs(dt) < 0.1, dt.toExponential(2) + ' °F']];
  } },
  { name: 'P1 speed', inj: 'slow_step', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), best = 0;
    for (var k = 0; k < 3; k++) {
      var t0 = Date.now(), m = 0;
      while (Date.now() - t0 < 1000) { E.step(1.0); m += 20; }
      best = Math.max(best, m / ((Date.now() - t0) / 1000));
    }
    return [['≥ 1,000,000 sub-steps/s engine-direct (dt 0.05 s)', best >= 1e6, Math.round(best).toLocaleString('en-US') + ' /s']];
  } },
  { name: 'P1 closure', inj: 'hotwell_leak', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), s = E.state, m0 = s.sg_mass_kg + s.hotwell_mass_kg, dmax = 0;
    E.command({ action: 'set_load_target', mwe: 50 });
    for (var i = 0; i < 3000; i++) { E.step(0.1); dmax = Math.max(dmax, Math.abs(E.state.sg_mass_kg + E.state.hotwell_mass_kg - m0)); }
    return [['secondary closed: SG + hotwell mass constant through a 50 % load cut (≤ 1e-6 kg)', dmax <= 1e-6, dmax.toExponential(2) + ' kg']];
  } },

  /* ---- P3: the xenon effect signals (ruled 2026-12-17) ---- */
  { name: 'P3 forecast', inj: 'forecast_no_iodine', run: function (inject) {
    /* 300 s after a trip fission power is near source level, so "power held" is the true future:
     * the closed-form forecast must match the plant it forecasts. */
    var E = NS.createEngine({ inject: inject }); E.command({ action: 'scram' });
    for (var i = 0; i < 3000; i++) E.step(0.1);
    var fc = E.state.xenon_effect.forecast_pcm.slice(), dtp = E.state.xenon_effect.forecast_dt_s, err = 0;
    for (var j = 1; j < fc.length; j++) { for (var k = 0; k < dtp * 10; k++) E.step(0.1); err = Math.max(err, Math.abs(E.state.xenon_pcm - fc[j])); }
    return [['10-minute xenon forecast matches the plant within 10 pcm (300 s after a trip)', err <= 10, err.toFixed(2) + ' pcm; peak forecast ' + Math.min.apply(null, fc).toFixed(0) + ' pcm']];
  } },
  { name: 'P3 rate', inj: 'xenon_rate_unscaled', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.command({ action: 'scram' });
    for (var i = 0; i < 1200; i++) E.step(0.1);
    var r = E.state.xenon_effect.rate_pcm_s, a = E.state.xenon_pcm; E.step(0.5); E.step(0.5); var num = (E.state.xenon_pcm - a) / 1.0;
    return [['published d(pcm)/dt matches the plant\'s own slope within 2 %', Math.abs(r - num) <= 0.02 * Math.abs(num), r.toFixed(3) + ' vs ' + num.toFixed(3) + ' pcm/s']];
  } },
  { name: 'P3 rod worth', inj: 'rod_worth_k1', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), z = E._st.zc, out = [];
    [z, 400, 200].forEach(function (zz) {
      var d = (E.rhoPartsOf({ zc: zz + 0.5 }).rods - E.rhoPartsOf({ zc: zz - 0.5 }).rods) * 1e5;
      E._st.zc = zz; E.step(0.05); var w = E.state.xenon_effect.rod_worth_pcm_per_step;
      out.push(['differential rod worth at ' + zz + ' steps matches the rod curve within 1 %', Math.abs(w - d) <= 0.01 * d, w.toFixed(3) + ' vs ' + d.toFixed(3) + ' pcm/step']);
    });
    return out;
  } },
  { name: 'P3 boron worth', inj: 'boron_worth_no_mod', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E._st.Ta += 20; E.step(0.05);
    var B = E._st.B, Ta = E._st.Ta, p = function (b) { var r = E.rhoPartsOf({ B: b, Ta: Ta }); return r.boron + r.moderator; };
    var d = -(p(B + 0.5) - p(B - 0.5)) * 1e5, w = E.state.xenon_effect.boron_worth_pcm_per_ppm;
    return [['boron worth (Tavg 20 K off reference) matches −∂rho/∂B within 0.5 %', Math.abs(w - d) <= 0.005 * Math.abs(d), w.toFixed(3) + ' vs ' + d.toFixed(3) + ' pcm/ppm']];
  } },

  /* ---- P3: would_trip reads instruments (Hard Rule 1) and clears at once (ruled 2026-12-17) ---- */
  { name: 'P3 HR1', inj: 'would_trip_truth', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.setInstrumentBias('pressure_mpa', 1.0);
    for (var i = 0; i < 30; i++) E.step(0.1);
    return [['a +1 MPa pressure-instrument error lists high pressure with the true plant at ' + (E.state.pressure_mpa * 145.0377).toFixed(0) + ' psia',
      E.wouldTrip().indexOf('hi_pzr_press') >= 0 && E.state.pressure_mpa < 2350 / 145.0377, '[' + E.wouldTrip().join(',') + ']']];
  } },
  { name: 'P3 clears', inj: 'would_trip_latch', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.setInstrumentBias('pressure_mpa', 1.0);
    for (var i = 0; i < 30; i++) E.step(0.1);
    var was = E.wouldTrip().length; E.setInstrumentBias('pressure_mpa', 0); E.step(0.1);
    return [['the list empties on the first step after the condition goes', was > 0 && E.wouldTrip().length === 0, was + ' → ' + E.wouldTrip().length]];
  } },

  /* ---- critic round 2 H1: the xenon reference latches ONCE, on a xenon steady state ---- */
  { name: 'H1 never zero while xenon moves', inj: 'old_steady_detector', run: function (inject) {
    var out = [];
    RIDES.forEach(function (rd) {
      var E = NS.createEngine({ inject: inject }), bad = 0, n = 0;
      rd.acts.filter(function (a) { return a.t === 0; }).forEach(function (a) { E.command(a.c); });
      for (var t = 1; t <= 3600; t++) {
        E.step(1.0); rd.acts.filter(function (a) { return a.t === t; }).forEach(function (a) { E.command(a.c); });
        var x = E.state.xenon_effect; if (Math.abs(x.rate_pcm_s) > 0.1) { n++; if (Math.abs(x.xenon_change_pcm) < 1e-6) bad++; }
      }
      out.push(['xenon_change_pcm ≠ 0 whenever |rate| > 0.1 pcm/s — ' + rd.name, bad === 0, bad + ' of ' + n + ' moving samples read 0']);
    });
    return out;
  } },
  { name: 'H1 automatic latch', inj: 'xe_ref_never', run: function (inject) {
    var E = NS.createEngine({ inject: inject }), ref0 = E.state.xenon_effect.xenon_ref_pcm, latches = 0, prev = ref0, rateAt = null, chAt = null;
    E.command({ action: 'set_load_target', mwe: 80 });
    for (var t = 1; t <= 3600; t++) {
      E.step(1.0); var x = E.state.xenon_effect;
      if (x.xenon_ref_pcm !== prev) { latches++; prev = x.xenon_ref_pcm; rateAt = x.rate_pcm_s; chAt = x.xenon_change_pcm; }
    }
    return [['after 100→80 MWe the reference latches by itself exactly once, on a quiet xenon (|rate| < 0.02 pcm/s)',
      latches === 1 && Math.abs(rateAt) < 0.02 && Math.abs(chAt) < 1,
      latches + ' latch(es); rate there ' + (rateAt === null ? '-' : rateAt.toFixed(4)) + ' pcm/s, ref ' + prev.toFixed(0) + ' pcm']];
  } },

  /* ---- critic round 2 L-b: Thot reads the core ΔT at once; only Tcold waits for the loop ---- */
  { name: 'L-b hot leg undelayed', inj: 'hot_leg_lag', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.command({ action: 'set_rcp', running: false });
    for (var i = 0; i < 20; i++) E.step(0.1);
    var st = E._st, want = 32.71 * st.q / st.W / 2, got = E.state.thot_c - E.state.tavg_c;
    return [['2 s into a pump trip, Thot − Tavg is the core’s half-ΔT', Math.abs(got - want) <= 0.01 * want, got.toFixed(2) + ' vs ' + want.toFixed(2) + ' °C']];
  } },

  /* ---- critic round 1 M2: the rod-step equivalent of the xenon CHANGE since the last steady state ---- */
  { name: 'M2 steps bounded and signed', inj: 'steps_differential', run: function (inject) {
    var bad = 0, badSign = 0, n = 0, maxAbs = 0;
    RIDES.forEach(function (rd) {
      var E = NS.createEngine({ inject: inject });
      rd.acts.filter(function (a) { return a.t === 0; }).forEach(function (a) { E.command(a.c); });
      for (var t = 1; t <= 1200; t++) {
        E.step(1.0); rd.acts.filter(function (a) { return a.t === t; }).forEach(function (a) { E.command(a.c); });
        var x = E.state.xenon_effect, st = x.rod_steps_equiv, dp = x.xenon_change_pcm; n++;
        maxAbs = Math.max(maxAbs, Math.abs(st));
        if (!(Math.abs(st) <= 627 && isFinite(st))) bad++;
        /* a CLAMPED zero is right: the bank has no travel left that way */
        var ok = Math.sign(st) === Math.sign(Math.abs(dp) < 1e-9 ? 0 : dp) || (Math.abs(st) < 1e-9 && (Math.abs(dp) < 1e-9 || x.rod_steps_clamped));
        if (!ok) badSign++;
      }
    });
    return [['rod-step equivalent always within [0, 627] (both cuts and a trip + restart, 1,200 s each)', bad === 0, bad + ' of ' + n + ' out; max |' + maxAbs.toFixed(1) + '| steps'],
            ['its sign matches the xenon pcm change', badSign === 0, badSign + ' of ' + n + ' mismatched']];
  } },
  { name: 'M2 zero at the latch', inj: 'xe_ref_never', run: function (inject) {
    /* after a trip: below P-7 nothing re-latches on its own, so the change is large until the command */
    var E = NS.createEngine({ inject: inject }); E.command({ action: 'scram' });
    for (var i = 0; i < 300; i++) E.step(1.0);
    var before = E.state.xenon_effect.xenon_change_pcm; E.command({ action: 'xenon_ref' }); E.step(0.05);
    var x = E.state.xenon_effect;
    return [['0 pcm and 0 steps right after the xenon reference is latched', Math.abs(x.xenon_change_pcm) < 0.5 && Math.abs(x.rod_steps_equiv) < 0.1,
      'before ' + before.toFixed(0) + ' pcm; after ' + x.xenon_change_pcm.toFixed(2) + ' pcm, ' + x.rod_steps_equiv.toFixed(2) + ' steps']];
  } },

  /* ---- critic round 1 L3: the gauge and protection read the same instrument value ---- */
  { name: 'L3 gauge = protection', inj: 'gauge_no_bias', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.setInstrumentBias('pressure_mpa', 1.0);
    for (var i = 0; i < 30; i++) E.step(0.1);
    var d = E.state.inst.pressure_mpa - E.state.pressure_mpa;
    return [['an instrument error moves the gauge by its full size (+1 MPa) and protection lists it', Math.abs(d - 1) < 0.01 && E.wouldTrip().indexOf('hi_pzr_press') >= 0,
      'gauge − truth ' + d.toFixed(3) + ' MPa; [' + E.wouldTrip().join(',') + ']']];
  } },

  /* ---- P3: trip and reset ---- */
  { name: 'P3 scram', inj: 'scram_no_sd', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.command({ action: 'scram' });
    for (var i = 0; i < 25; i++) E.step(0.1);
    return [['a trip inserts both banks fully within 2.5 s', E.state.rod_steps === 0 && E.state.shutdown_rod_steps === 0, E.state.rod_steps + ' / ' + E.state.shutdown_rod_steps + ' steps']];
  } },
  { name: 'P3 reset', inj: 'reset_ignored', run: function (inject) {
    var E = NS.createEngine({ inject: inject }); E.command({ action: 'scram' }); E.step(5);
    var before = E.command({ action: 'rod_nudge', group_id: 'control', steps: 10 }).ok;
    E.command({ action: 'reset_rps' }); var after = E.command({ action: 'rod_nudge', group_id: 'control', steps: 10 }).ok; E.step(0.1);
    return [['rods refuse to move while tripped and move after RESET', before === false && after === true && E.state.scrammed === false, 'before ' + before + ', after ' + after]];
  } }
];

PROBES.forEach(function (p) {
  console.log(p.name);
  p.run(null).forEach(function (c) { check(c[0], c[1], c[2]); });
  var red = p.run(p.inj).filter(function (c) { return !c[1]; });
  check('injection ' + p.inj + ' reddens "' + p.name + '"', red.length > 0, red.length + ' red');
});

console.log('  run_arcade_engine: ' + pass + ' passed, ' + fail + ' failed  (' + n + ' checks)');
process.exit(fail ? 1 : 0);
