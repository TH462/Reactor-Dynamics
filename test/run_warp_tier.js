/* run_warp_tier.js — THE TWO PACING TIERS (#625, 2026-09-04)
 *
 * The service runs PLAY (1x..60x) at PHYSICS_DT = 0.02 s, bit-identical at every speed
 * (run_service_invariance), and WARP (600x and up) at WARP_DT = 0.5 s — the SAME physics at a
 * coarser step, a DECLARED fidelity departure *(OWNER RULING, 2026-09-04: "Yes")*. This gate is
 * what bounds the departure and what proves the tier lets go when it must.
 *
 * FOUR CLAIMS, each with the check that can fail it:
 *   1. FIDELITY.  One sim hour on WARP lands inside a band of the PLAY reference at matched
 *      minutes, in five regimes: steady full power; a scram then decay heat + xenon; hot zero
 *      power; hot shutdown (Mode 4, pumps off, RHR); cold shutdown (Mode 5). The bands are
 *      2x the worst deviation MEASURED 2026-09-04 over 2 h (inbox/625/dt_scan.js) — inside the
 *      instrument noise band on every channel.
 *   2. THE CLIFF IS REAL.  The same leg at a 1.0 s step must BLOW the band — at 1.0 s the quiet
 *      plant trips itself at 18 min. A band that cannot fail is not a band (#485).
 *   3. THE LOCKOUT.  A large break under WARP drops the tier INSIDE the broadcast (steps_done <
 *      steps_requested), credits only the stepped sim time, lands at 60x or below, and refuses
 *      a re-request until the quiet timer runs. A pure rate excursion (no trip, no failure) also
 *      drops it. An authored beat speed never enters WARP.
 *   4. THE STEP BUDGET.  Armed on the timer path, a wall budget stops the loop early and credits
 *      only what it stepped — and the plant is BIT-IDENTICAL with the budget on and off at every
 *      matched instant, because the budget moves broadcast instants and nothing else. Since #631
 *      the budget is PER TIER: WARP spends `warpStepBudgetMs` (70 ms shipped) and PLAY spends
 *      `stepBudgetMs` (40), with WARP falling back to the PLAY figure when none is configured.
 *   plus THE CADENCE FIX that came with it: `_isRapidChange` is a rate per SIM second, so a quiet
 *      plant at 600x sits on the 100 ms cadence (it sat on 50 ms before — measured).
 *
 * Mutations replay claims 3, 4 and the cadence (cheap); the fidelity legs run once.
 *
 * Run: node test/run_warp_tier.js            (~3 min: the five PLAY reference hours dominate)
 *      node test/run_warp_tier.js --no-mutations
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var R = path.join(__dirname, '..');
var SRC = path.join(R, 'engines', 'pwr2');
if (typeof global.window === 'undefined') global.window = global;
var SVC_PATH = path.join(R, 'layers', 'simulation_service.js');
var SVC_SRC = fs.readFileSync(SVC_PATH, 'utf8').replace(/\r\n/g, '\n');
var SHELL_SRC = fs.readFileSync(path.join(SRC, 'pwr2_shell.js'), 'utf8').replace(/\r\n/g, '\n');

var loadedOnce = false;
function loadAll(svcSrc) {
  if (!loadedOnce) {
    ['engines/load_mode.js', 'engines/pwr/pwr_config.js', 'layers/control/control_kernel.js',
     'layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js'].forEach(function (f) {
      require(path.join(R, f));
    });
    ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_sources',
     'pwr2_kinetics', 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
     'pwr2_dumpctl', 'pwr2_condenser', 'pwr2_feedwater', 'pwr2_afw', 'pwr2_cvcs', 'pwr2_eccs',
     'pwr2_rhr', 'pwr2_pressurizer', 'pwr2_break', 'pwr2_containment', 'pwr2_damage',
     'pwr2_protection', 'pwr2_instruments', 'pwr2_true_state', 'pwr2_engine', 'pwr2_shell'
    ].forEach(function (f) { require(path.join(SRC, f + '.js')); });
    require(path.join(R, 'layers', 'instructor_layer.js'));
    loadedOnce = true;
  }
  (0, eval)(svcSrc === undefined ? SVC_SRC : svcSrc);          // eslint-disable-line no-eval
  return globalThis.RD;
}

/* ---- the drive ---------------------------------------------------------------------------- */
function mk(RD, ic, opts) {
  var svc = new RD.SimulationService({ seed: 0x1234 });
  svc.selectPlant('pwr2', ic, null, undefined);
  svc.configurePacing(Object.assign({ warp: true }, opts || {}));
  return svc;
}
function runTo(svc, t, each) { var s = null; var g = 0; while (svc.simTime < t && g++ < 2e6) { s = svc.advanceCycles(1); if (each) each(s); } return s; }
/* the fresh plant rings for ~20 s while its lineup engages (inbox/625/probe.js) — settle first */
function settle(svc, secs) { svc.handleCommand({ action: 'set_speed', value: 10 }); runTo(svc, secs); }

var FIELDS = ['pressure_mpa', 'tavg_c', 'pzr_level_pct', 'power_pct', 'decay_heat_pct',
              'xenon_pct_eq', 'sg_level_pct', 'subcooling_c', 'steam_pressure_mpa'];
/* 2x the worst deviation measured 2026-09-04 over 2 h at 0.5 s (three regimes), in the field's
 * own units. For scale: the pressure channel's noise sigma is 0.02 MPa, level channels 0.3 %. */
var BAND = { pressure_mpa: 0.07, tavg_c: 0.10, pzr_level_pct: 0.70, power_pct: 0.20, decay_heat_pct: 0.01,
             xenon_pct_eq: 0.01, sg_level_pct: 0.60, subcooling_c: 1.00, steam_pressure_mpa: 0.02 };
/* subcooling_c: 0.40 -> 1.00 on the first run. Modes 4 and 5 measured 0.50 / 0.49 degC — the SAME
 * 0.022 MPa (3 psi) pressure deviation as everywhere else, read through the saturation curve at
 * 2.5 MPa where dTsat/dP is ~15 degC/MPa (0.33 degC) plus the 0.07 degC of Tavg. 1.0 degC
 * (1.8 degF) against a Mode 4/5 margin of ~58 degC is what the band now says is harmless.
 * *(OWNER RULING, 2026-09-04: "1A" — keep 1.0 degC, over pressure-only or a Mode 4/5 exemption.)* */

/* INSTRUMENT NOISE OFF FOR THE FIDELITY LEGS (#818 package J, 2026-10-02). The claim is the STEP:
 * the same physics at 0.5 s. Instrument noise is one AR(1) draw PER STEP, so WARP (7,200 steps an
 * hour) and PLAY (180,000) draw different realizations BY CONSTRUCTION, and any controller closing
 * a loop on a noisy channel turns that into a real-plant difference that is not step error. It was
 * small until #818 package D started both AFW pumps on the post-trip feedwater isolation: the
 * `afw_level` hold (kp 20 on a noisy SG level) then runs the whole scrammed hour. MEASURED on
 * WT-1b, hot_full_power scrammed, Tavg worst |PLAY - WARP| in degC:
 *                                  noise ON            noise OFF (both instrument sets)
 *   before package D (77561d51^)   0.068               0.0008
 *   after                          0.109 (red, >0.10)  0.0071
 *   PLAY vs PLAY, ONLY the seed changed, after:  0.061-0.102 over four seed pairs (before: 0.006-0.013)
 * i.e. the red was the noise realization, at the same size a seed change alone produces; the
 * step error it was meant to bound is 7 % of the band. Two noise sources, both zeroed: the PWR2
 * channel set (eng.ins) the protection reads, and the board-facing PWRInstruments set the
 * automation channels read. The bands are UNCHANGED (still the noise-on provenance above) and the
 * cliff (WT-2) is still required to blow them. */
function noiseOff(svc) {
  var e = svc.engine;
  if (!e || !e.eng || !e.eng.ins || !e.instruments || typeof e.eng.ins.noiseScale !== 'number' ||
      typeof e.instruments.noiseScale !== 'number') throw new Error('noiseOff: instrument noise handles moved');
  e.eng.ins.noiseScale = 0; e.instruments.noiseScale = 0;
}

/* one leg: PLAY reference (60x) and WARP (3600x), sampled at every sim minute, worst |diff| */
function leg(RD, ic, hours, scramAt, warpDt) {
  function walk(speed, dtOpt) {
    var svc = mk(RD, ic, dtOpt ? { warpDt: dtOpt } : null);
    noiseOff(svc);
    settle(svc, 120);
    /* The scram is commanded on PLAY and the plant given `scramAt` seconds to come off its
     * cascade BEFORE the timed hour, so both legs start the hour from the SAME post-trip state.
     * (The first cut scrammed inside the hour on a broadcast boundary — 60 s into the PLAY leg,
     * 360 s into the WARP one — and compared a tripped plant to one still at power.) */
    if (scramAt != null) { svc.handleCommand({ action: 'scram' }); runTo(svc, svc.simTime + scramAt); }
    var t0 = svc.simTime;
    svc.handleCommand({ action: 'set_speed', value: speed });
    var at = {}, series = [], lastMin = -1, stops = 0;
    runTo(svc, t0 + hours * 3600, function (s) {
      if (s.metadata.speed_snap) { stops++; svc.handleCommand({ action: 'set_speed', value: speed }); }
      var min = Math.floor((svc.simTime - t0) / 60 + 1e-9);
      var row = {}; FIELDS.forEach(function (f) { row[f] = s.true_state[f]; }); row.__t = svc.simTime - t0;
      series.push(row);
      if (min !== lastMin) { lastMin = min; at[min] = row; }
    });
    return { at: at, series: series, stops: stops, tier: svc._tier };
  }
  var ref = walk(60), wrp = walk(3600, warpDt);
  var worst = {};
  FIELDS.forEach(function (f) {
    var w = 0, wm = null;
    /* COMPARED AT THE SAME SIM INSTANT (#945). The minute key is "the first broadcast at or after
     * the minute", and a broadcast is 6 s of PLAY (3 s on the transient cadence) — so one cadence
     * flip moved every later PLAY sample 3 s off WARP's. On the scrammed leg xenon climbs
     * 0.0073 %/s: MEASURED 0.0216 of a 0.01 band with the plant states equal at equal time
     * (100.92537 vs 100.92536 at +6 s). PLAY is now interpolated to the WARP sample's own time;
     * PLAY's 6 s spacing is 100x finer than WARP's 360 s, so this is not a smoothing. */
    var n = 0;
    Object.keys(wrp.at).forEach(function (m) {
      var b = wrp.at[m][f], tw = wrp.at[m].__t, S = ref.series, a, k;
      for (k = 1; k < S.length && S[k].__t < tw; k++);
      if (k >= S.length || typeof S[k - 1][f] !== 'number' || typeof S[k][f] !== 'number') a = undefined;
      else { var u = S[k].__t === S[k - 1].__t ? 0 : (tw - S[k - 1].__t) / (S[k].__t - S[k - 1].__t);
             a = S[k - 1][f] + (S[k][f] - S[k - 1][f]) * Math.min(1, Math.max(0, u)); }
      if (typeof a !== 'number' || typeof b !== 'number') return;
      n++;
      var d = Math.abs(a - b); if (d > w) { w = d; wm = m; }
    });
    worst[f] = { d: w, min: wm, n: n };
  });
  return { worst: worst, refStops: ref.stops, warpStops: wrp.stops, warpTier: wrp.tier };
}

/* ---- the suite ----------------------------------------------------------------------------- */
var rec = [];
function ck(id, name, cond, note) {
  rec.push({ id: id, name: name, ok: !!cond });
  console.log('  ' + (cond ? 'PASS' : 'FAIL') + '  ' + id + '  ' + name + (note ? '  -- ' + note : ''));
}
function head(s) { console.log('\n' + s); }

var MIN_CMP = 9;   /* of the 10 WARP instants in one hour (360 s apart) */
function runFidelity(RD) {
  head('FIDELITY  [one sim hour on WARP vs the PLAY reference, five regimes]');
  var LEGS = [['hot_full_power', null], ['hot_full_power', 120], ['hot_zero_power', null],
              ['hot_shutdown', null], ['cold_shutdown', null]];
  LEGS.forEach(function (L, i) {
    var r = leg(RD, L[0], 1, L[1]);
    var over = FIELDS.filter(function (f) { return r.worst[f].d > BAND[f]; });
    /* A COMPARISON THAT COMPARES NOTHING CANNOT PASS (#945 critic L1): WARP broadcasts every 360 s,
     * so an hour gives 10 matched instants per field; fewer than MIN_CMP fails the leg. NOTE: the
     * bands still carry the minute-key provenance above, so with matched-time comparison they are
     * now loose by about an order of magnitude for some fields (WT-1b xenon 0.0003 of 0.01) — not re-banded. */
    var thin = FIELDS.filter(function (f) { return !(r.worst[f].n >= MIN_CMP); });
    var note = FIELDS.map(function (f) { return f + ' ' + r.worst[f].d.toFixed(4) + '/' + BAND[f] + ' n' + r.worst[f].n; }).join(', ');
    ck('WT-1' + String.fromCharCode(97 + i), 'WARP stays inside the band: ' + L[0] + (L[1] != null ? ', scrammed ' + L[1] + ' s before the hour' : ''),
       over.length === 0 && thin.length === 0 && r.warpTier === 'warp',
       (thin.length ? 'TOO FEW MATCHED SAMPLES (< ' + MIN_CMP + '): ' + thin.map(function (f) { return f + ' ' + r.worst[f].n; }).join(', ') + ' — ' : '') +
       (over.length ? 'OVER: ' + over.join(', ') + ' — ' : '') + 'worst/band ' + note + '; warp stops ' + r.warpStops + ', ended on ' + r.warpTier);
  });
  /* THE CLIFF: the band must be able to fail. 1.0 s trips the quiet plant. */
  var c = leg(RD, 'hot_full_power', 1, null, 1.0);
  var overC = FIELDS.filter(function (f) { return c.worst[f].d > BAND[f]; });
  ck('WT-2', 'the band CAN fail: a 1.0 s step blows it (the cliff between 0.5 and 1.0 s is real)',
     overC.length >= 3,
     overC.length + ' fields over the band at 1.0 s: ' + overC.map(function (f) { return f + ' ' + c.worst[f].d.toFixed(3); }).join(', '));
}

function runMechanics(RD, quiet) {
  var out = [];
  function ck2(id, name, cond, note) { out.push({ id: id, ok: !!cond }); if (!quiet) ck(id, name, cond, note); }
  if (!quiet) head('THE LOCKOUT  [a large break under WARP]');
  var svc = mk(RD, 'hot_full_power');
  settle(svc, 120);
  svc.handleCommand({ action: 'set_speed', value: 3600 });
  var s = svc.advanceCycles(1);
  ck2('WT-3a', 'a settled plant ENTERS WARP: tier warp, 0.5 s step, the whole broadcast stepped',
      svc._tier === 'warp' && svc._dt === 0.5 && s.metadata.pacing.steps_done === s.metadata.pacing.steps_requested && s.metadata.pacing.steps_requested === 720,
      'tier ' + svc._tier + ', dt ' + svc._dt + ', ' + s.metadata.pacing.steps_done + '/' + s.metadata.pacing.steps_requested + ' steps');
  var tBefore = svc.simTime;
  svc.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
  s = svc.advanceCycles(1);
  var p = s.metadata.pacing, credited = svc.simTime - tBefore;
  ck2('WT-3b', 'the loop STOPS inside the broadcast on the break — steps_done < requested',
      p.steps_done < p.steps_requested && p.steps_done >= 1,
      p.steps_done + ' of ' + p.steps_requested + ' steps');
  ck2('WT-3c', 'and credits ONLY the stepped sim time', Math.abs(credited - p.steps_done * 0.1) < 1e-9,   // 0.1: the step a break takes (#911, WT-3m)
      credited.toFixed(3) + ' s credited for ' + p.steps_done + ' x 0.1 s');
  ck2('WT-3d', 'the tier is PLAY at 0.02 s and the clock is at 60x or below, with a reason on the snapshot',
      svc._tier === 'play' && svc._dt === 0.02 && svc.timeAcceleration <= 60 && !!s.metadata.speed_snap,
      'tier ' + svc._tier + ', ' + svc.timeAcceleration + 'x, speed_snap ' + JSON.stringify(s.metadata.speed_snap || null));
  /* attention stops OFF for the re-request, or the break's alarm cascade drops the clock to 1x
   * on the same broadcast and its speed_snap masks the refusal this check is about */
  svc.handleCommand({ action: 'set_attention_stops', value: false });
  svc.handleCommand({ action: 'set_speed', value: 3600 });
  s = svc.advanceCycles(1);
  ck2('WT-3e', 'a WARP re-request while locked lands at 60x and says why',
      svc.timeAcceleration === 60 && svc._tier === 'play' && s.metadata.speed_snap && s.metadata.speed_snap.reason === 'warp_locked' && s.metadata.pacing.warp_available === false,
      svc.timeAcceleration + 'x, snap ' + JSON.stringify(s.metadata.speed_snap || null) + ', warp_available ' + s.metadata.pacing.warp_available);

  /* a pure RATE excursion — no trip, no failure, no alarm: the watch's own rate branch. The
   * truth is faked to ramp power 3 %/s so the branch is isolated from what the plant would do
   * (which would be to trip, and prove the wrong branch). */
  var r = mk(RD, 'hot_full_power');
  settle(r, 120);
  r.handleCommand({ action: 'set_speed', value: 3600 });
  r.advanceCycles(1);
  var realTS = r.engine.getTrueState.bind(r.engine), n = 0, base = realTS().power_pct;
  r.engine.getTrueState = function () { var ts = Object.assign({}, realTS()); ts.power_pct = base - 1.5 * (n++); return ts; };
  s = r.advanceCycles(1);
  ck2('WT-3f', 'a pure rate excursion (power 3 %/s, nothing tripped) drops WARP with the rate named',
      r._tier === 'play' && s.metadata.speed_snap && s.metadata.speed_snap.reason === 'transient' && /power moving/.test(s.metadata.speed_snap.detail || ''),
      'tier ' + r._tier + ', snap ' + JSON.stringify(s.metadata.speed_snap || null));

  /* WHICH ALARMS DROP WARP (#655, 2026-09-08): by PRIORITY, on a quiet board. A synthetic alarm is
   * appended to the layer's own list so nothing else in the plant moves — the same isolation
   * WT-3f uses for the rate branch. INJECTION: with ALARM_DROP_PRIORITIES emptied, 3i stays on
   * WARP; with the old quiet-board rule restored, 3h drops (a caution was "any new alarm"). */
  function alarmProbe(prio) {
    var q = mk(RD, 'hot_full_power');
    settle(q, 120);
    q.handleCommand({ action: 'set_attention_stops', value: false });
    q.handleCommand({ action: 'set_speed', value: 3600 });
    q.advanceCycles(2);                                   // on WARP with a baseline established
    var realGet = q.layer.getAlarms.bind(q.layer), fired = false;
    q.layer.getAlarms = function () {
      var list = realGet().slice();
      if (fired) list.push({ id: 'probe_' + prio, state: 'active_unacknowledged', priority: prio, label: 'Probe ' + prio });
      return list;
    };
    fired = true;
    var sp = q.advanceCycles(1);
    return { tier: q._tier, speed: q.timeAcceleration, snap: sp.metadata.speed_snap || null };
  }
  var pc = alarmProbe('caution');
  ck2('WT-3h', 'a new CAUTION alarm does NOT drop WARP (the accumulators-lined-up caution the heatup checklist causes)',
      pc.tier === 'warp' && pc.speed === 3600 && !pc.snap,
      'tier ' + pc.tier + ', ' + pc.speed + 'x, snap ' + JSON.stringify(pc.snap));
  var pw = alarmProbe('warning');
  ck2('WT-3i', 'a new WARNING alarm drops WARP to 60x and NAMES the alarm',
      pw.tier === 'play' && pw.speed === 60 && !!pw.snap && pw.snap.reason === 'transient' && /new alarm: Probe warning/.test(pw.snap.detail || ''),
      'tier ' + pw.tier + ', ' + pw.speed + 'x, snap ' + JSON.stringify(pw.snap));

  /* A NEW CRITICAL ON A LIT BOARD (#965, player report mxtp0xvr). The heatup's Mode 3 board stands three warnings from
   * 350 degF, and COOLANT BOILING (critical) then rode 600x for 1.7 plant-hours. A standing warning lights the board;
   * the boiling alarm arrives on it. A WARNING arriving there still rides (#655). INJECTION: ANY_BOARD_PRIORITIES
   * emptied (the mutation below) -> WT-3w stays on WARP. */
  function litBoardProbe(id, prio, label) {
    var q = mk(RD, 'hot_full_power');
    settle(q, 120);
    q.handleCommand({ action: 'set_attention_stops', value: false });
    var realGet = q.layer.getAlarms.bind(q.layer), fired = false;
    q.layer.getAlarms = function () {
      var list = realGet().slice();
      list.push({ id: 'probe_standing', state: 'active_acknowledged', priority: 'warning', label: 'Probe standing' });
      if (fired) list.push({ id: id, state: 'active_unacknowledged', priority: prio, label: label });
      return list;
    };
    q.handleCommand({ action: 'set_speed', value: 3600 });
    q.advanceCycles(2);                                   // on WARP, the board lit, a baseline taken
    var t0 = q._tier;
    fired = true;
    var sp = q.advanceCycles(1);
    return { before: t0, tier: q._tier, speed: q.timeAcceleration, snap: sp.metadata.speed_snap || null };
  }
  var lc = litBoardProbe('subcooling_lost', 'critical', 'Subcooling Lost — Coolant Boiling');
  ck2('WT-3w', 'a new CRITICAL alarm (Coolant Boiling) drops WARP on a board already lit by a standing warning, and names it',
      lc.before === 'warp' && lc.tier === 'play' && lc.speed === 60 && !!lc.snap && /Coolant Boiling/.test(lc.snap.detail || ''),
      'before ' + lc.before + ', tier ' + lc.tier + ', ' + lc.speed + 'x, snap ' + JSON.stringify(lc.snap));
  var lw = litBoardProbe('probe_late_warning', 'warning', 'Probe late warning');
  ck2('WT-3x', 'a new WARNING on that lit board still rides (#655 quiet-board rule unchanged for warnings)',
      lw.before === 'warp' && lw.tier === 'warp' && lw.speed === 3600 && !lw.snap,
      'before ' + lw.before + ', tier ' + lw.tier + ', ' + lw.speed + 'x, snap ' + JSON.stringify(lw.snap));

  /* THE POST-TRIP BOARD (#911). A trip's own two tiles stand until reset; they must not spend the
   * alarm drop, and an alarm inside the first WARP step must not vanish into the watch's baseline.
   * Before: the relief valve opened 300 s after a scram rode 3600x to 50 % inventory, no drop. */
  var pt = mk(RD, 'hot_full_power');
  settle(pt, 10);
  pt.handleCommand({ action: 'scram' });
  /* #872: 420 s, was 300. Main feed now chases the trip's indicated shrink until isolation, the
   * RCS cools ~4 degF (2.2 degC) further (Tavg 549.9 vs 553.8 degF at +60 s, MEASURED) and
   * pressurizer pressure sits 17 psi (0.12 MPa) lower at +300 s (2138 vs 2155 psia), so PZR
   * PRESS LOW still stood there and broke this fixture's "only the trip's tiles" precondition.
   * Measured clear by +360 s.
   * 420 -> 480 s (2026-12-18, #960): with the 3 s steam dump positioner lag the post-trip dumps close
   * slower and PZR PRESS LOW clears at +440 s (MEASURED, 10 s probe; at positioner_tau_s 0 it is clear
   * by +360 s and WT-3j passes at 420 s). Fixture precondition only; the asserted drop is unchanged.
   * 480 -> 720 s (2026-12-28, #976): the water in the top of the vessel starts at 601 degF and cools to 555 in 6 minutes after the scram; it shrinks, so pressure comes back later. PZR PRESS LOW
   * clears at 515 / 532 / 530 s, seeds 42 / 7 / 123 (377 / 392 / 391 before). The same precondition, nothing else. */
  runTo(pt, 720);
  var lit = pt.layer.getAlarms().filter(function (x) { return x.state !== 'clear' && (x.priority === 'critical' || x.priority === 'warning'); })
    .map(function (x) { return x.id; }).sort().join(',');
  pt.handleCommand({ action: 'open_porv_manual' });
  pt.handleCommand({ action: 'set_speed', value: 3600 });
  var t911 = pt.simTime;
  s = pt.advanceCycles(1);
  ck2('WT-3j', 'post-trip board (only the trip\'s own tiles lit): the relief valve opening drops WARP inside 2 plant-s',
      lit === 'reactor_trip,turbine_trip' && pt._tier === 'play' && pt.simTime - t911 <= 2 &&
      !!s.metadata.speed_snap && /new alarm/.test(s.metadata.speed_snap.detail || ''),
      'lit [' + lit + '], dropped at +' + (pt.simTime - t911).toFixed(2) + ' s, tier ' + pt._tier + ', snap ' + JSON.stringify(s.metadata.speed_snap || null));
  /* SAFETY INJECTION ON A LIT BOARD (#911 review). Relief valve opened 50 s after the scram, when
   * PRESSURIZER PRESSURE LOW and COOLDOWN RATE HIGH already light the board: before, no drop in
   * 4140 plant-s. The speed is pressed again on every drop, as a player would. */
  var li = mk(RD, 'hot_full_power');
  settle(li, 10);
  li.handleCommand({ action: 'scram' });
  runTo(li, 60);
  var litN = li.layer.getAlarms().filter(function (x) { return x.state !== 'clear' && x.priority === 'warning' && x.id !== 'turbine_trip'; }).length;
  li.handleCommand({ action: 'open_porv_manual' });
  var siAt = null, siDrop = null, t912 = li.simTime, g912 = 0;
  while (siDrop === null && li.simTime < t912 + 600 && g912++ < 400) {
    if (li.timeAcceleration < 3600) li.handleCommand({ action: 'set_speed', value: 3600 });
    s = li.advanceCycles(1);
    if (siAt === null && li.engine.eng.pt.si) siAt = li.simTime;
    if (s.metadata.speed_snap && /Safety Injection/.test(s.metadata.speed_snap.detail || '')) siDrop = li.simTime;
  }
  ck2('WT-3l', 'safety injection drops the clock on a board already lit, speed re-pressed',
      litN >= 1 && siAt !== null && siDrop !== null && siDrop - siAt <= 1,
      litN + ' other warning(s) standing, injection at +' + (siAt === null ? 'never' : (siAt - t912).toFixed(1)) + ' s, its drop at +' + (siDrop === null ? 'never' : (siDrop - t912).toFixed(1)) + ' s');

  /* THE FINER WARP STEP WHILE INVENTORY IS LEAVING (#911). 0.5 s puts the relief valve's 50 %
   * inventory 336 s late; 0.25 s matches 0.02 s. Read off the engine's own step sizes. */
  function stepsTaken(f, secs) {
    var v = mk(RD, 'hot_full_power');
    settle(v, 10);
    v.handleCommand({ action: 'set_attention_stops', value: false });
    v._warpWatch = function () { return null; }; v._warpBlocked = function () { return null; };
    v.handleCommand({ action: 'set_speed', value: 3600 });
    f(v);
    v.advanceCycles(1);
    var seen = {}, real = v.engine.step.bind(v.engine), t0 = v.simTime;
    v.engine.step = function (d) { seen[d] = 1; return real(d); };
    runTo(v, t0 + secs);
    return Object.keys(seen).join(',') + ' @' + v.timeAcceleration;
  }
  var sq = stepsTaken(function () {}, 360);
  var sr = stepsTaken(function (v) { v.handleCommand({ action: 'open_porv_manual' }); }, 360);
  var sl = stepsTaken(function (v) { v.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 0.1 }); }, 60);
  var sh = stepsTaken(function (v) { v.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 }); }, 60);
  ck2('WT-3m', 'WARP steps 0.5 s quiet, 0.25 s on an open relief valve, 0.1 s on a break and 0.02 s on one past half inventory (#928), 3600x kept',
      sq === '0.5 @3600' && sr === '0.25 @3600' && sl === '0.1 @3600' && sh === '0.02 @3600', 'quiet ' + sq + ', relief ' + sr + ', break ' + sl + ', full break ' + sh);
  /* ...and a leak that has been CLOSED passes nothing, so it stops costing the finer step (#870; `eng.brk` outlives
   * `break_close` until a reset). Read off the engine, the one owner: closed, with the relief line shut and no SI. */
  var lk = mk(RD, 'hot_full_power'), lkLim = function (id, shut) {
    lk.handleCommand({ action: 'inject_failure', failure_id: id, severity: 0.01 });
    if (shut) lk.handleCommand({ action: 'clear_failure', failure_id: id });
    return lk.engine.eng.brk && (shut === !lk.engine.eng.brk.open) ? lk.engine.warpStepLimit() : 'no leak';
  };
  settle(lk, 5);
  var lkGot = [lkLim('large_loca', false), lkLim('large_loca', true), lkLim('sgtr', false), lkLim('sgtr', true)].join(',');
  ck2('WT-3p', 'a leak open limits the WARP step (0.1 s; 0.25 s on a steam generator tube), the same leak closed does not',
      lkGot === '0.1,,0.25,', lkGot);
  /* ...and below half the rated inventory it is 0.02 s whatever let the water out (#928): nothing is open here, and
   * the 0.02 belongs to the loop's own flag, so it holds to 0.55 on the way back up. */
  var lkE = lk.engine.eng, lkM = lkE.sys.M_total, lkAt = function (f) {
    lkE.sys.M_total = f * lkE.M_nominal; RD.pwr2.loop.stepLoop(lkE.sys, 1e-6, {}); lkE.sys.M_total = lkM;
    return lk.engine.warpStepLimit(); };
  var lkLow = [lkAt(0.51), lkAt(0.49), lkAt(0.51), lkAt(0.56)].join(',');
  ck2('WT-3q', 'below half the inventory limits it to 0.02 s with nothing open, and hands it back above 0.55', lkLow === ',0.02,0.02,', lkLow);
  /* THE FUEL GUARD (#958). The plant is quiet and the core is covered: a fixture lays the fuel channel the guard reads
   * over the engine's true state, so each check isolates ONE signal (a real break would drop the tier for the failure
   * first). Quiet -> rides; uncovered or a fast cladding rise -> dropped in the loop AND refused on a re-press, with the
   * reason; just under either -> rides (the band). The plant itself, uncovering for real, is WT-3t; a normal rod pull is WT-3u. */
  function fuelFx(f) {
    var v = mk(RD, 'hot_full_power');
    settle(v, 10);
    v.handleCommand({ action: 'set_attention_stops', value: false });
    v.handleCommand({ action: 'set_speed', value: 3600 });
    v.advanceCycles(1);
    var real = v.engine.getTrueState.bind(v.engine), t0 = v.simTime, c0 = real().clad_temp_c;
    var acc = 0, realStep = v.engine.step.bind(v.engine);      // plant seconds stepped, not the clock (it is credited at the broadcast's end)
    v.engine.step = function (d) { acc += d; return realStep(d); };
    v.engine.getTrueState = function () { var t = Object.assign({}, real()); f(t, acc, c0); return t; };
    var drop = null, g = 0;
    while (!drop && v.simTime < t0 + 120 && g++ < 40) { var sn = v.advanceCycles(1); if (sn.metadata.speed_snap && sn.metadata.speed_snap.reason === 'transient') drop = sn.metadata.speed_snap.detail; }
    var rode = v._tier === 'warp';
    for (var k = 0; k < 40 && v.simTime < t0 + 400; k++) v.advanceCycles(1);   // a full window of broadcasts for the refusal to read
    v.handleCommand({ action: 'set_speed', value: 3600 });
    var nsn = v.advanceCycles(1), note = nsn.metadata.speed_snap && nsn.metadata.speed_snap.reason === 'warp_locked' ? nsn.metadata.speed_snap.detail : null;
    return { drop: drop, rode: rode, note: note, tier: v._tier, spd: v.timeAcceleration };
  }
  var fxQuiet = fuelFx(function () {}), fxUnc = fuelFx(function (t) { t.core_uncovered_frac = 0.05; }),
      fxUncLo = fuelFx(function (t) { t.core_uncovered_frac = 0.0005; }),
      fxHeat = fuelFx(function (t, dt, c0) { t.clad_temp_c = c0 + 0.3 * dt; }),
      fxHeatLo = fuelFx(function (t, dt, c0) { t.clad_temp_c = c0 + 0.03 * dt; });
  /* The first minute on the tier: the heat-up is laid BEFORE the 3600x press, so the window starts empty with it (fuelFx
   * enters the tier first, and its first broadcast fills the window with flat cladding — that fixture cannot see this). */
  var fxFast = (function () {
    var v = mk(RD, 'hot_full_power');
    settle(v, 10);
    v.handleCommand({ action: 'set_attention_stops', value: false });
    var real = v.engine.getTrueState.bind(v.engine), c0 = real().clad_temp_c, acc = 0, realStep = v.engine.step.bind(v.engine);
    v.engine.step = function (d) { acc += d; return realStep(d); };
    v.engine.getTrueState = function () { var t = Object.assign({}, real()); t.clad_temp_c = c0 + 4.3 * acc; return t; };
    v.handleCommand({ action: 'set_speed', value: 3600 });
    var drop = null, dropAt = null, g = 0;
    while (!drop && acc < 300 && g++ < 200) { var sn = v.advanceCycles(1); if (sn.metadata.speed_snap && sn.metadata.speed_snap.reason === 'transient') { drop = sn.metadata.speed_snap.detail; dropAt = acc; } }
    return { drop: drop, dropAt: dropAt };
  })();
  ck2('WT-3r', 'a core uncovered past 0.1 % of the fuel drops WARP in the loop, names it, and the re-press is refused for it; 0.05 % rides',
      /core uncovered/.test(fxUnc.drop || '') && fxUnc.tier === 'play' && fxUnc.note === 'core uncovered' && fxUncLo.drop === null && fxUncLo.rode && fxQuiet.drop === null && fxQuiet.rode,
      'drop "' + fxUnc.drop + '", refusal "' + fxUnc.note + '"; 0.05 % rode ' + fxUncLo.rode + '; quiet rode ' + fxQuiet.rode);
  ck2('WT-3s', 'cladding heating at 0.3 degC/s (32 degF/min) drops WARP, names it, and the re-press is refused for it; 0.03 degC/s rides',
      /cladding heating/.test(fxHeat.drop || '') && fxHeat.tier === 'play' && /cladding heating/.test(fxHeat.note || '') && fxHeatLo.drop === null && fxHeatLo.rode,
      'drop "' + fxHeat.drop + '", refusal "' + fxHeat.note + '"; 0.03 degC/s rode ' + fxHeatLo.rode);
  /* ...and the first minute on the tier (#958 critic LOW): the window restarts at tier entry, and it read 0 until full,
   * so a 4.3 degC/s heat-up (the #947 shape) rode 60 plant-s, +258 degC. Graded as if full, it drops at the 9 degC budget. */
  ck2('WT-3v', 'a fast cladding rise (4.3 degC/s) drops WARP within 10 plant-s of entering the tier, not after the 60 s window fills, and names the rise and its time (a per-minute rate would understate it)',
      /cladding heating, up \d+ \u00b0F in [\d.]+ s/.test(fxFast.drop || '') && fxFast.dropAt !== null && fxFast.dropAt <= 10,
      'dropped after ' + (fxFast.dropAt === null ? 'never' : fxFast.dropAt.toFixed(1) + ' plant-s') + ' ("' + fxFast.drop + '")');
  /* ...and the plant itself: a full break under repeated 3600x presses is never ON WARP with the core uncovered, and the
   * guard is what said no (the refusal or the drop names the core or the cladding). */
  var rl = mk(RD, 'hot_full_power');
  settle(rl, 10);
  rl.handleCommand({ action: 'set_attention_stops', value: false });
  rl.handleCommand({ action: 'inject_failure', failure_id: 'large_loca', severity: 1 });
  var rlUnc = null, rlBad = 0, rlSaid = 0, rlG = 0, rlPeak = 0;
  while (rl.simTime < 10 + 2400 && rlG++ < 4000 && !(rlUnc !== null && rl.simTime > rlUnc + 300)) {
    rl.handleCommand({ action: 'set_speed', value: 3600 });
    var rs = rl.advanceCycles(1), rts = rl.engine.getTrueState();
    if (rts.core_uncovered_frac > 0.001) { if (rlUnc === null) rlUnc = rl.simTime; if (rl._tier === 'warp') rlBad++; }
    rlPeak = Math.max(rlPeak, rts.clad_temp_c);
    var rsn = rs.metadata.speed_snap;
    if (rsn && /core uncovered|cladding heating/.test(rsn.detail || '')) rlSaid++;
  }
  ck2('WT-3t', 'a full break rides no broadcast on WARP with the core uncovered, and the guard names itself at least once',
      rlUnc !== null && rlBad === 0 && rlSaid >= 1, 'uncovered at ' + (rlUnc === null ? 'never' : rlUnc.toFixed(0) + ' s') + ', ' + rlBad + ' broadcasts on warp uncovered, ' + rlSaid + ' guard notices, peak clad ' + rlPeak.toFixed(0) + ' degC');
  /* ...and the opposite error (critic round 1, MEDIUM-1): a NORMAL rod pull heats the cladding faster than 0.15 degC/s for a
   * few seconds (0.21 here: fast +20 at 50 % power, 5x), so a refusal read over one broadcast span said "cladding heating"
   * after an ordinary pull. Over the 60 s window it is 0.065. Premise measured in the check, then the refusal. */
  var rp = mk(RD, '50_percent');
  settle(rp, 30);
  rp.handleCommand({ action: 'set_attention_stops', value: false });
  rp.handleCommand({ action: 'set_speed', value: 5 });
  rp.advanceCycles(1);
  rp.handleCommand({ action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'fast' });
  var rpPrev = rp.engine.getTrueState().clad_temp_c, rpT = rp.simTime, rpMax = 0, rpRefused = 0, rpG = 0, rpT0 = rp.simTime;
  while (rp.simTime < rpT0 + 150 && rpG++ < 2000) {
    rp.advanceCycles(1);
    var rpC = rp.engine.getTrueState().clad_temp_c, rpD = rp.simTime - rpT;
    if (rpD > 0) rpMax = Math.max(rpMax, (rpC - rpPrev) / rpD);
    rpPrev = rpC; rpT = rp.simTime;
    if (/cladding/.test(rp._warpBlocked() || '')) rpRefused++;
  }
  ck2('WT-3u', 'a normal rod pull at 5x (cladding up 0.21 degC/s for seconds) does not refuse WARP for cladding heating',
      rpMax > 0.15 && rpRefused === 0, 'peak ' + rpMax.toFixed(3) + ' degC/s per broadcast (the old test), ' + rpRefused + ' refusals over 150 s');
  /* ...and one already riding 0.5 s changes step inside the broadcast that opens the leak */
  var mo = mk(RD, 'hot_full_power');
  settle(mo, 10);
  mo.handleCommand({ action: 'set_attention_stops', value: false });
  mo._warpWatch = function () { return null; };
  mo.handleCommand({ action: 'set_speed', value: 3600 });
  mo.advanceCycles(1);
  var moReal = mo.engine.step.bind(mo.engine), moN = 0;
  mo.engine.step = function (d) { if (++moN === 10) mo.layer.handleCommand({ action: 'open_porv_manual' }); return moReal(d); };
  s = mo.advanceCycles(1);
  ck2('WT-3n', 'a valve opening mid-broadcast ends the 0.5 s stepping there',
      s.metadata.pacing.steps_done >= 10 && s.metadata.pacing.steps_done <= 12 && s.metadata.pacing.physics_dt === 0.25,
      s.metadata.pacing.steps_done + ' steps done, next step ' + s.metadata.pacing.physics_dt + ' s');

  /* ...and the quiet-board rule itself stands: any OTHER standing warning still rides */
  function litProbe(standId) {
    var q = mk(RD, 'hot_full_power');
    settle(q, 120);
    q.handleCommand({ action: 'set_attention_stops', value: false });
    var realGet = q.layer.getAlarms.bind(q.layer), fired = false;
    q.layer.getAlarms = function () {
      var list = realGet().slice();
      list.push({ id: standId, state: 'active_acknowledged', priority: 'warning', label: 'Standing' });
      if (fired) list.push({ id: 'probe_new', state: 'active_unacknowledged', priority: 'warning', label: 'Probe new' });
      return list;
    };
    q.advanceCycles(1);
    q.handleCommand({ action: 'set_speed', value: 3600 });
    q.advanceCycles(2);
    var before = q._tier; fired = true;
    q.advanceCycles(1);
    return before + '>' + q._tier;
  }
  var lo = litProbe('some_other_warning'), lt = litProbe('reactor_trip'), lu = litProbe('turbine_trip');
  ck2('WT-3k', 'a casualty\'s standing warning still keeps WARP through the next alarm; the trip\'s own tile does not, a turbine trip alone does',
      lo === 'warp>warp' && lt === 'warp>play' && lu === 'warp>warp', 'other warning standing ' + lo + ', reactor_trip ' + lt + ', turbine_trip alone ' + lu);

  /* an alarm inside the FIRST WARP step must not vanish into the watch's own baseline (no leak here:
   * WT-3j's leak now ends that broadcast by itself) */
  var fw = mk(RD, 'hot_full_power');
  settle(fw, 120);
  fw.handleCommand({ action: 'set_attention_stops', value: false });
  var fwGet = fw.layer.getAlarms.bind(fw.layer), fwOn = false;
  fw.layer.getAlarms = function () { return fwOn ? fwGet().concat([{ id: 'probe_first', state: 'active_unacknowledged', priority: 'warning', label: 'Probe first' }]) : fwGet(); };
  fw.advanceCycles(1);
  fw.handleCommand({ action: 'set_speed', value: 3600 });
  var fwT = fw._tier, fw0 = fw.simTime; fwOn = true;
  fw.advanceCycles(1);
  ck2('WT-3o', 'an alarm arriving inside the first WARP step drops it', fwT === 'warp' && fw._tier === 'play' && fw.simTime - fw0 <= 1,
      fwT + '>' + fw._tier + ' at +' + (fw.simTime - fw0).toFixed(2) + ' s');

  /* authored speed never warps */
  var a = mk(RD, 'hot_full_power');
  settle(a, 60);
  var once = true;
  a.instructor.consumeSpeedRequest = function () { if (once) { once = false; return 3600; } return null; };
  a.advanceCycles(1);
  ck2('WT-3g', 'an AUTHORED 3600x (a beat) stays on PLAY — scripted skips keep the bit-identical plant',
      a._tier === 'play' && a.timeAcceleration === 3600 && a._authoredSpeed === true,
      'tier ' + a._tier + ' at ' + a.timeAcceleration + 'x, authored ' + a._authoredSpeed);

  if (!quiet) head('THE STEP BUDGET  [timer path, faked clock]');
  /* The budgeted leg runs at 600x with a fake clock that advances 5 ms per read: the loop reads
   * it every 25 steps, so the 40 ms budget cuts at the 9th read — 225 steps, 4.5 s — and the
   * instants land on the half-second grid. The reference runs the same plant at 10x (1.0 s per
   * broadcast, no budget); the two share every whole-second instant that is a multiple of 4.5. */
  function budgeted(withBudget) {
    var b = mk(RD, 'hot_full_power', { warp: false, stepBudgetMs: withBudget ? 40 : 0 });
    settle(b, 60);
    b.handleCommand({ action: 'set_speed', value: withBudget ? 600 : 10 });
    var calls = 0; b._perfNow = function () { return 5 * (calls++); };   // 5 ms per read
    var at = {}, first = null;
    b.running = true;
    var t0 = b.simTime;
    while (b.simTime < t0 + 120) {
      b._budgetArmed = true;
      var s2 = b.tick();
      b._budgetArmed = false;
      if (!first) first = { done: s2.metadata.pacing.steps_done, req: s2.metadata.pacing.steps_requested, credited: b.simTime - t0 };
      at[b.simTime.toFixed(2)] = { P: s2.true_state.pressure_mpa, T: s2.true_state.tavg_c, L: s2.true_state.pzr_level_pct };
    }
    return { first: first, at: at };
  }
  var on = budgeted(true), off = budgeted(false);
  ck2('WT-4a', 'with a 40 ms budget the loop stops early and credits only what it stepped',
      on.first.done < on.first.req && Math.abs(on.first.credited - on.first.done * 0.02) < 1e-9,
      on.first.done + ' of ' + on.first.req + ' steps, ' + on.first.credited.toFixed(2) + ' s credited');
  ck2('WT-4b', 'without one, the whole request is stepped', off.first.done === off.first.req && off.first.req === 50, off.first.done + ' of ' + off.first.req);
  var shared = 0, worst = 0;
  Object.keys(on.at).forEach(function (k) {
    if (!off.at[k]) return; shared++;
    ['P', 'T', 'L'].forEach(function (f) { var d = Math.abs(on.at[k][f] - off.at[k][f]); if (d > worst) worst = d; });
  });
  ck2('WT-4c', 'the plant is BIT-IDENTICAL with the budget on and off at every shared instant',
      shared >= 10 && worst === 0, shared + ' shared instants, worst |diff| ' + worst.toExponential(2));

  if (!quiet) head('THE WARP BUDGET  [#631 — the tier spends its own budget, not PLAY\'s]');
  /* Same faked clock (5 ms per read, read every 25 steps), now on the WARP tier. A 70 ms budget
   * must cut at the 15th read — 375 of the 720 steps a 3600x broadcast requests — while a 40 ms
   * one cuts at the 9th, 225 steps. That difference IS the issue: at 40 ms the top rung was
   * unreachable on every machine.
   *
   * The reference for the bit-identical claim is an UNBUDGETED WARP service asked for 1875x,
   * whose broadcast is 375 steps by request. Its instants therefore coincide with the budgeted
   * one's EXACTLY, so every instant is shared instead of one in n — and the two paths through
   * the loop differ (a budget break at i=374 of 720, against a natural exit at i=374 of 375,
   * which routes the final protection evaluation through the post-loop call instead of the
   * in-loop one). Same plant, same order, same readings, or this is not "only the instants
   * move". */
  function warpRun(opts, speed, nBroadcasts, armBudget) {
    var b = mk(RD, 'hot_full_power', opts);
    settle(b, 120);
    b.handleCommand({ action: 'set_speed', value: speed });
    var calls = 0;
    if (armBudget) b._perfNow = function () { return 5 * (calls++); };
    var at = {}, first = null, n = 0;
    b.running = true;
    while (n++ < nBroadcasts && b._tier === 'warp') {
      if (armBudget) b._budgetArmed = true;
      var s3 = b.tick();
      b._budgetArmed = false;
      var pc = s3.metadata.pacing;
      if (!first) first = { done: pc.steps_done, req: pc.steps_requested, tier: pc.tier,
                            budget: pc.step_budget_ms, warpBudget: pc.warp_step_budget_ms };
      at[b.simTime.toFixed(2)] = { P: s3.true_state.pressure_mpa, T: s3.true_state.tavg_c, L: s3.true_state.pzr_level_pct };
    }
    /* A plant that never entered WARP would make every check below a null dereference and the
     * failure would name the wrong thing. Report it as what it is. */
    return { first: first || { done: -1, req: -1, tier: b._tier, budget: -1, warpBudget: -1,
                               why: 'never entered WARP: ' + (b._warpBlocked() || 'unknown') },
             at: at, svc: b };
  }
  var wb = warpRun({ stepBudgetMs: 40, warpStepBudgetMs: 70 }, 3600, 12, true);
  ck2('WT-4d', 'on WARP the loop spends the WARP budget (70 ms = 375 steps), not the PLAY one (40 ms = 225)',
      wb.first.tier === 'warp' && wb.first.done === 375 && wb.first.req === 720 && wb.first.budget === 70,
      wb.first.done + ' of ' + wb.first.req + ' steps on ' + wb.first.tier + ', budget ' + wb.first.budget + ' ms');
  /* THE SAME SERVICE on PLAY. `set_speed` alone moves the tier, so nothing but the rung differs
   * between this check and the one above — which is the claim: PLAY keeps its 40 ms. */
  wb.svc.handleCommand({ action: 'set_speed', value: 60 });
  wb.svc._budgetArmed = true;
  var sPlay = wb.svc.tick();
  wb.svc._budgetArmed = false;
  ck2('WT-4e', 'the SAME service dropped to PLAY spends 40 ms again (225 of 300 steps)',
      sPlay.metadata.pacing.tier === 'play' && sPlay.metadata.pacing.steps_done === 225 &&
      sPlay.metadata.pacing.steps_requested === 300 && sPlay.metadata.pacing.step_budget_ms === 40,
      sPlay.metadata.pacing.steps_done + ' of ' + sPlay.metadata.pacing.steps_requested + ' steps on ' +
      sPlay.metadata.pacing.tier + ', budget ' + sPlay.metadata.pacing.step_budget_ms + ' ms');
  var wf = warpRun({ stepBudgetMs: 40 }, 3600, 1, true);
  ck2('WT-4f', 'with NO warpStepBudgetMs, WARP falls back to the PLAY budget — an unchanged service',
      wf.first.tier === 'warp' && wf.first.done === 225 && wf.first.budget === 40 && wf.first.warpBudget === 0,
      wf.first.done + ' of ' + wf.first.req + ' steps, budget ' + wf.first.budget +
      ' ms, warp budget ' + wf.first.warpBudget);
  var wref = warpRun(null, 1875, 12, false);
  var wShared = 0, wWorst = 0;
  Object.keys(wb.at).forEach(function (k) {
    if (!wref.at[k]) return; wShared++;
    ['P', 'T', 'L'].forEach(function (f) { var d = Math.abs(wb.at[k][f] - wref.at[k][f]); if (d > wWorst) wWorst = d; });
  });
  ck2('WT-4g', 'a WARP broadcast CUT at 375 steps is BIT-IDENTICAL to one that requested 375',
      wShared >= 10 && wWorst === 0, wShared + ' shared instants, worst |diff| ' + wWorst.toExponential(2));

  if (!quiet) head('THE CADENCE  [a slowly drifting plant at 600x on PLAY stays on the 100 ms broadcast]');
  /* 10 s of settle, not 60: the wall-scaled defect showed on the fresh plant's first minutes
   * (its lineup-engagement ring drifts ~10 psi per plant-minute, over the OLD 0.028 MPa per
   * broadcast and nowhere near the rate form's 40 psi/s), so this is where the mutation below
   * has to be visible. A fully settled plant drifts under both forms and would prove nothing. */
  /* #884 (level-controller reset 15 s -> 60 s) quieted that ring below the mutation's 4 psi per
   * plant-minute, and the mutation went blind even at settle 0. A slow, COMMANDED pressure fall
   * restores the discrimination: spray held 10 % open, measured 2026-12-14: real form
   * {"100":10}, wall-scaled form {"50":9,"100":5}. (20 % sets off an attention stop; not used.) */
  var q = mk(RD, 'hot_full_power', { warp: false });
  settle(q, 10);
  q.handleCommand({ action: 'set_spray', pct: 10 });
  q.handleCommand({ action: 'set_speed', value: 600 });
  var hist = {};
  runTo(q, q.simTime + 600, function () { hist[q.broadcastMs] = (hist[q.broadcastMs] || 0) + 1; });
  ck2('WT-5', '`_isRapidChange` is a rate per SIM second: quiet at 600x never flips the cadence',
      !hist[50] && hist[100] > 0, 'cadence histogram ' + JSON.stringify(hist) + ' (was {"50":all} with the wall-scaled form)');

  if (!quiet) head('THE TIMER  [60x is 60x: the wait is less what the tick took, on PLAY only]');
  var p6 = mk(RD, 'hot_full_power', { stepBudgetMs: 40, warpStepBudgetMs: 70 }), clock = 0, cost = 0, waits = [], fire = null, realST = global.setTimeout;
  p6._perfNow = function () { return clock; };
  p6.tick = function () { clock += cost; };   // a tick that takes `cost` ms
  global.setTimeout = function (fn, ms) { fire = fn; waits.push(ms); return 1; };
  try {
    p6._timer = null; p6.running = true; p6.broadcastMs = 100; p6._reschedule();   // the first wait: nothing to take off
    [0, 18, 90].forEach(function (c) { cost = c; fire(); });
    p6._tier = 'warp'; cost = 70; fire();
  } finally { global.setTimeout = realST; p6.running = false; p6._timer = null; }
  ck2('WT-6', 'a tick of 0, 18, 90 ms waits 100, 82, 60 ms on PLAY; one of 70 ms waits the full 100 on WARP',
      waits.join() === '100,100,82,60,100', waits.join());
  return out;
}

/* ---- run ------------------------------------------------------------------------------------ */
var RD = loadAll(undefined);
runFidelity(RD);
runMechanics(RD, false);

/* ---- THE CLEAN-RUN GUARD (#644) -------------------------------------------------------------
 * REFUSE TO SCORE on a red clean run. The replay below counts ABSOLUTE reds in the mutant, so an
 * already-red check is red in every mutant too and EVERY mutation reads as caught — the coverage
 * instrument reporting full coverage exactly when the runner is not green. Conservative on
 * purpose: a FIDELITY red also stops the scoring, though only MECHANICS checks are replayed. The
 * ruling and the measured case: mut_flags.requireCleanRun's header. */
MUT.requireCleanRun(rec, '  run_warp_tier: ' +
  rec.filter(function (r) { return r.ok; }).length + ' passed, ' +
  rec.filter(function (r) { return !r.ok; }).length + ' failed  (' + rec.length + ' checks)');

/* ---- mutations: each must redden a mechanics check ------------------------------------------ */
var MUTATIONS = [
  ['the cladding window reads 0 until a full minute exists (#958 critic LOW)',
   "return (c - hist[0][1]) / Math.max(t - hist[0][0], CLAD_WINDOW_S);",
   "var age = t - hist[0][0]; return age >= CLAD_WINDOW_S ? (c - hist[0][1]) / age : 0;"],
  /* #958, the four halves of the fuel guard: the in-loop uncovery drop, the in-loop cladding rate, and the two refusals */
  ['WARP rides through an uncovered core in the loop',
   "if (ts && ts.core_uncovered_frac > CORE_UNCOVERED_FRAC) return 'core uncovered ('", "if (false) return 'core uncovered ('"],
  ['WARP rides through a fast cladding rise in the loop',
   "if (cladRate > CLAD_HEAT_C_PER_S) {", "if (false) {"],
  ['WARP may be re-entered over an uncovered core',
   "if (ts && ts.core_uncovered_frac > CORE_UNCOVERED_FRAC) return 'core uncovered';", ""],
  ['the refusal reads the cladding over one broadcast, not a minute',
   "this._lastCladRate = cladWindowRate(this._cladHist || (this._cladHist = []), this._cladT, snap.true_state.clad_temp_c);",
   "this._lastCladRate = (snap.true_state.clad_temp_c - prev.clad_temp_c) / span;"],
  ['WARP may be re-entered while the cladding heats fast',
   "if (this._lastCladRate > CLAD_HEAT_C_PER_S) return 'cladding heating';", ""],
  ['the in-loop WARP watch is disabled (only the post-loop one remains)',
   "if (this._tier === 'warp') {\n          var why = this._warpWatch(covered);",
   "if (false) {\n          var why = this._warpWatch(covered);"],
  ['the clock credits the REQUEST, not what was stepped',
   'this.simTime += stepped * dt;', 'this.simTime += steps * dt;'],
  /* `broadcastMs / 1000`, not `/ 500`: the rates are 2x the old per-broadcast numbers
   * (1.0 % and 0.14 MPa per 0.5 s), so this divisor reproduces the shipped thresholds EXACTLY —
   * `/ 500` made a detector twice as deaf as the defect and the first run was BLIND to it. */
  ['the transient detector goes back to the wall-scaled form',
   'var span = this._lastSpanS > 0 ? this._lastSpanS : this.timeAcceleration * this.broadcastMs / 1000;',
   'var span = this.broadcastMs / 1000;'],
  ['authored beat speeds are allowed to warp',
   'var warp = this.pacing.warp && !this._authoredSpeed && this.timeAcceleration >= WARP_MIN_SPEED;',
   'var warp = this.pacing.warp && this.timeAcceleration >= WARP_MIN_SPEED;'],
  ['a WARP request is never refused',
   'if (why) {\n        v = Math.min(v, WARP_DROP_SPEED);', 'if (false) {\n        v = Math.min(v, WARP_DROP_SPEED);'],
  ['the rate branch of the watch is gone',
   "if (Math.abs(power - prev.power) / spanS > RAPID_POWER_PCT_PER_S) return 'power moving '",
   "if (false) return 'power moving '"],
  /* #911, the two halves: each alone lets the relief valve ride */
  ['a trip\'s own tiles light the board again',
   "if (tripped && TRIP_OWN_TILES[alarms[i].id]) continue;", ''],
  ['the watch takes its baseline from its own first reading again',
   "if (!this._prevAlarms) return null;", 'return null;'],
  /* #965: hpi_active is critical, so emptying ANY_BOARD_ALARMS alone is now subsumed by the critical rule (it went BLIND);
   * the mutation takes the whole lit-board exception away instead */
  ['nothing drops the clock on a lit board again (safety injection and criticals ride)',
   "if (anyBoardOnly && !ANY_BOARD_ALARMS[a.id] && !ANY_BOARD_PRIORITIES[a.priority] && row !== 'first') continue;", "if (anyBoardOnly) continue;"],
  /* #965 */
  ['a new critical alarm on a lit board rides again', "var ANY_BOARD_PRIORITIES = { critical: true };", "var ANY_BOARD_PRIORITIES = {};"],
  ['WARP keeps the 0.5 s step through a leak', "if (this._tier !== 'warp' || !this.engine.warpStepLimit) return this._dt;", 'return this._dt;'],
  ['a leak opening mid-broadcast rides the old step out', "if (this._stepDt() < dt) break;", ''],
  ['low inventory alone does not limit the step', 'if (e.sys.halfEmpty) return 0.02;', '', 'shell'],
  ['a closed leak keeps the finer step until reset', '(e.brk && e.brk.open)', '(e.brk)', 'shell'],
  ['every standing alarm is ignored (the quiet-board rule is gone)',
   "if (alarms[i].state !== 'clear' && ALARM_DROP_PRIORITIES[alarms[i].priority]) return false;", ''],
  /* #631, the three ways the per-tier budget can be wrong: WARP capped at PLAY's figure (the
   * shipped defect the issue is about), PLAY handed WARP's (the same mistake mirrored — 70 ms
   * of a 100 ms broadcast leaves nothing for input on the tier where the player is clicking),
   * and the snapshot reporting the configured PLAY number while the loop spends the WARP one. */
  ['the WARP tier is capped by the PLAY budget',
   "if (this._tier === 'warp' && this.pacing.warpStepBudgetMs > 0) return this.pacing.warpStepBudgetMs;",
   'if (false) return this.pacing.warpStepBudgetMs;'],
  ['PLAY is handed the WARP budget as well',
   "if (this._tier === 'warp' && this.pacing.warpStepBudgetMs > 0) return this.pacing.warpStepBudgetMs;",
   'if (this.pacing.warpStepBudgetMs > 0) return this.pacing.warpStepBudgetMs;'],
  ['the snapshot publishes the CONFIGURED budget, not the effective one',
   'step_budget_ms: this._budgetForTier(),', 'step_budget_ms: this.pacing.stepBudgetMs,'],
];
console.log('\n' + '='.repeat(70));
console.log('  INJECTION SELF-TEST — every mutation MUST redden a mechanics check');
console.log('='.repeat(70));
var blind = 0;
/* PARTS (2026-12-20, run_ci_shards: 2069 s CI alone). The fidelity legs and the clean-run guard (59 s local) run in EVERY part; the 24
 * mutations are cut by index into three slices, 0-7 / 8-15 / 16-23 (~21 s each local): run_warp_tier.js, _b.js, _c.js. So the three parts
 * each score the same 39 checks (they do NOT sum to the parent's 39); the 24 mutations are partitioned exactly (8 + 8 + 8). */
var WT_PART = globalThis.__WT_PART || 0;
var WT_SLICE = MUTATIONS.filter(function (m, i) { return Math.floor(i / 8) === WT_PART; });
if (WT_SLICE.length !== 8 || MUTATIONS.length !== 24) throw new Error('run_warp_tier: the 3-way mutation split assumes 24 mutations, 8 per part (have ' + MUTATIONS.length + '): re-cut the 8/8/8 slices here and the BASELINES notes of the parts');
MUT.select(WT_SLICE).forEach(function (m) {
  var shell = m[3] === 'shell';   // a mutation of engines/pwr2/pwr2_shell.js instead of the service
  if ((shell ? SHELL_SRC : SVC_SRC).indexOf(m[1]) === -1) { console.log('  ERROR   anchor not found: ' + m[0]); blind++; return; }
  var r2;
  try {
    if (shell) (0, eval)(SHELL_SRC.split(m[1]).join(m[2]));          // eslint-disable-line no-eval
    r2 = runMechanics(loadAll(shell ? undefined : SVC_SRC.split(m[1]).join(m[2])), true);
  }
  catch (e) { r2 = [{ id: 'threw', ok: false }]; }
  if (shell) (0, eval)(SHELL_SRC);          // eslint-disable-line no-eval
  var red = r2.filter(function (x) { return !x.ok; });
  if (!red.length) { console.log('  BLIND     ' + m[0]); blind++; }
  else console.log('  caught    ' + m[0].padEnd(62) + red.length + ' red (' + red.map(function (x) { return x.id; }).join(' ') + ')');
});
loadAll(undefined);

var nFail = rec.filter(function (r) { return !r.ok; }).length;
console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (WT_SLICE.length - blind) + '/' + WT_SLICE.length + ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS — GATE FAILS **' : ', no blind spots'));
console.log('  run_warp_tier: ' + (rec.length - nFail) + ' passed, ' + nFail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((nFail > 0 || blind > 0) ? 1 : 0);
