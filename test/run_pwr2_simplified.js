/*
 * run_pwr2_simplified.js — the Simplified PWR engine profile (#950, Phase 1a), FULL STACK.
 *
 * WHAT IT IS. `simplified: true` is an engine create option (SimulationService.selectPlant's
 * opts, the shell's constructor opts) saved with the engine. Protection still computes every
 * function, timer and `tripping` flag; the engine takes away the AUTOMATIC actuation at the one
 * point where protection's latches are consumed (pwr2_engine suppressAutoActuation). OWNER,
 * 2026-12-16 (RULINGS.md): "No automatic trip, but it should still have alarms. Maybe when we
 * would be hitting an automatic trip it should start flashing the scram button."
 *
 * WHAT IT ASSERTS (each the claim, not the output):
 *   1. the default is the shipped plant: no flag means `eng.simplified === false` and an open
 *      accumulator valve at power; the flag isolates the accumulators at boot;
 *   2. a 2000 gpm leak: the shipped plant trips on the step `would_trip` first lists a function
 *      (trip cause in the list), latches SI and realigns the containment fans; the simplified
 *      plant lists the SAME function at the SAME time and does none of it — no trip, no SI, no
 *      pumps, no fans — and holds no automatic runback while OTΔT stands (rod stop up);
 *   3. feed to zero: shipped trips on low-low SG level and starts AFW; simplified lists
 *      sg_lolo_level at the same time, no trip, no AFW;
 *   4. the manual trip still works on the simplified plant, trips the turbine, and the
 *      post-trip low-Tavg feed isolation and its AFW start (P-4) do NOT follow;
 *   5. a planted latch of each kind (SI, AFAS, FWI hi-hi, containment) acts on the shipped plant
 *      and does nothing on the simplified one — the per-actuation-line check;
 *   6. the published reactivity breakdown: total === reactivity_pcm, the seven terms sum to it
 *      within 1e-6 pcm on every sampled tick, each named term matches the kinetics module's own
 *      law at a settled plant, and the rods term carries the trip;
 *   7. save/load: the profile survives a save, a load into a default service, and a reset after
 *      it; a save without the flag (old save) loads as the shipped plant; a save without the
 *      prior-step terms loads and publishes terms.
 *
 * MEASURED 2026-12-16 (hot full power, 10x, inbox probes with the same lineup-free boot used
 * here): leak — ot_delta_t tripping at 8 s on both arms, lo_pzr_press 11 s, SI rows 11.5/12 s;
 * loss of feed — sg_lolo_level at 46.5 s on both arms (Phase 0 emulation agreed to the step).
 *
 * MUTATIONS: each replayed in a child process that loads the mutated source; each must turn a
 * check red.
 *
 *   node test/run_pwr2_simplified.js [--no-mutations]
 */
'use strict';
var path = require('path'), fs = require('fs'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var FILES = ['engines/load_mode.js', 'engines/pwr/pwr_config.js',
  'layers/control/pwr_control.js', 'engines/pwr/pwr_instruments.js',
  'engines/pwr2/pwr2_water.js', 'engines/pwr2/pwr2_vtable.js', 'engines/pwr2/pwr2_geometry.js',
  'engines/pwr2/pwr2_core.js', 'engines/pwr2/pwr2_loop.js', 'engines/pwr2/pwr2_kinetics.js',
  'engines/pwr2/pwr2_fuel.js', 'engines/pwr2/pwr2_reactor.js', 'engines/pwr2/pwr2_sources.js',
  'engines/pwr2/pwr2_sg.js', 'engines/pwr2/pwr2_turbine.js', 'engines/pwr2/pwr2_relief.js',
  'engines/pwr2/pwr2_condenser.js', 'engines/pwr2/pwr2_cvcs.js', 'engines/pwr2/pwr2_eccs.js',
  'engines/pwr2/pwr2_afw.js', 'engines/pwr2/pwr2_damage.js', 'engines/pwr2/pwr2_protection.js',
  'engines/pwr2/pwr2_pressurizer.js', 'engines/pwr2/pwr2_dumpctl.js', 'engines/pwr2/pwr2_break.js',
  'engines/pwr2/pwr2_containment.js', 'engines/pwr2/pwr2_rhr.js', 'engines/pwr2/pwr2_true_state.js',
  'engines/pwr2/pwr2_instruments.js', 'engines/pwr2/pwr2_feedwater.js', 'engines/pwr2/pwr2_engine.js',
  'engines/pwr2/pwr2_shell.js',
  'layers/control/control_kernel.js', 'layers/instructor_layer.js', 'layers/simulation_service.js'];

var MUTATIONS = [
  ['the profile line is dropped (the simplified plant trips like the shipped one)',
   'engines/pwr2/pwr2_engine.js', '    if (eng.simplified === true) suppressAutoActuation(eng.pt, ptr);', ''],
  ['the suppression also wipes the manual trip',
   'engines/pwr2/pwr2_engine.js', "if (pr.reactor_trip && pr.trip_cause !== 'manual')", 'if (pr.reactor_trip)'],
  ['the SI latch is left standing',
   'engines/pwr2/pwr2_engine.js', '    pr.si = false; pr.si_cause = null; pr.si_t = 0;\n', '\n'],
  ['the AFAS latches are left standing (report side too)',
   'engines/pwr2/pwr2_engine.js', '    ptr.afas_mdafw = false; ptr.afas_tdafw = false;', '    ptr.afas_mdafw_cause = null; ptr.afas_tdafw_cause = null;'],
  ['the hi-hi feed isolation is left standing',
   'engines/pwr2/pwr2_engine.js', '    ptr.fwi = false; ptr.fwi_cause = null;', '    ptr.fwi_cause = null;'],
  ['the post-trip low-Tavg feed isolation is left standing',
   'engines/pwr2/pwr2_engine.js', 'ptr.fwi_lo_tavg = false; ptr.turbine_trip_hi_level', 'ptr.turbine_trip_hi_level'],
  ['the containment isolation (MSIV) is left standing',
   'engines/pwr2/pwr2_engine.js', 'ptr.msli_ctmt = false; ptr.msli_steam_flow = false;', 'ptr.msli_steam_flow = false;'],
  ['the automatic runback is left standing',
   'engines/pwr2/pwr2_engine.js', '    ptr.runback = false;      /*', '    void 0;      /*'],
  ['the accumulators are not isolated by the profile',
   'engines/pwr2/pwr2_engine.js', '    if (eng.simplified && eng.ec.acc) eng.ec.acc.valve_open = false;', ''],
  ['the profile is not saved',
   'engines/pwr2/pwr2_shell.js', '        simplified: e.simplified === true,\n', ''],
  ['a reset after a load forgets the profile',
   'engines/pwr2/pwr2_shell.js', "    this._opts = Object.assign({}, this._opts, { simplified: e.simplified === true });\n", ''],
  ['would_trip omits the ESFAS functions',
   'engines/pwr2/pwr2_shell.js', "(f.kind === 'rps' || f.kind === 'esfas')", "(f.kind === 'rps')"],
  ['the kernel drops would_trip from rps_state',
   'layers/control/control_kernel.js', '             would_trip: engTB ? engTB.would_trip : undefined,\n', ''],
  ['the breakdown is not extrapolated to the midpoint (terms miss the total)',
   'engines/pwr2/pwr2_kinetics.js', "termsPcm[k] = (tl && typeof tl[k] === 'number' ? v + 0.5 * (v - tl[k]) : v) * 1e5;", 'termsPcm[k] = v * 1e5;'],
  ['the doppler term is left out of the breakdown',
   'engines/pwr2/pwr2_kinetics.js', 'doppler: rho_dop, moderator', 'doppler: 0, moderator'],
];

var MUT_IX = process.env.RD_SIMP_MUT != null ? +process.env.RD_SIMP_MUT : -1;
FILES.forEach(function (f) {
  var m = MUTATIONS[MUT_IX];
  if (m && m[1] === f) {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8').replace(/\r\n/g, '\n');
    if (src.split(m[2]).length !== 2) { console.log('ANCHOR NOT FOUND EXACTLY ONCE: ' + m[0]); process.exit(3); }
    (0, eval)(src.replace(m[2], m[3]));
  } else {
    require(path.join(ROOT, f));
  }
});
var RD = globalThis.RD;

var nPass = 0, nFail = 0, quiet = MUT_IX >= 0;
function ck(name, ok, detail) {
  ok ? nPass++ : nFail++;
  if (!quiet) console.log((ok ? '\x1b[32mPASS' : '\x1b[31mFAIL') + '\x1b[0m  ' + name + (detail != null ? '\x1b[2m   (' + detail + ')\x1b[0m' : ''));
}
function boot(simp, ic) {
  var svc = new RD.SimulationService({ seed: 4242 });
  svc.selectPlant('pwr2', ic || 'hot_full_power', null, simp ? { simplified: true } : undefined);
  svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
  return svc;
}
var termErr = 0, termTotalErr = 0, termTicks = 0;
function sampleTerms(s) {
  var ts = s.true_state, t = ts.reactivity_terms_pcm;
  if (!t) { termErr = Infinity; return; }
  var sum = t.excess + t.rods + t.doppler + t.moderator + t.void + t.boron + t.xenon;
  termErr = Math.max(termErr, Math.abs(sum - t.total));
  termTotalErr = Math.max(termTotalErr, Math.abs(t.total - ts.reactivity_pcm));
  termTicks++;
}
/* ride T seconds; record the first time each function is tripping, the first non-empty
 * would_trip, and the step the reactor trip latches */
function ride(svc, T, every) {
  var e = svc.engine.eng, t0 = svc.simTime, r = { first: {}, would: null, trip: null, cause: null, wouldAtTrip: null,
    runbackWhileOt: false, rodStopWhileOt: false, s: null };
  while (svc.simTime - t0 < T) {
    var s = svc.tick(); var t = +(svc.simTime - t0).toFixed(2);
    if (s && s.true_state) sampleTerms(s);
    (e.rpsReport.functions || []).forEach(function (f) { if (f.tripping && !(f.id in r.first)) r.first[f.id] = t; });
    var wt = (s && s.rps_state && s.rps_state.would_trip) || [];
    if (wt.length && r.would === null) r.would = { t: t, ids: wt.slice() };
    if (e.pt.reactor_trip && r.trip === null) { r.trip = t; r.cause = e.pt.trip_cause; r.wouldAtTrip = wt.slice(); }
    if (r.first.ot_delta_t !== undefined && e.rpsReport.functions.some(function (f) { return f.id === 'ot_delta_t' && f.tripping; })) {
      if (e._runbackSig) r.runbackWhileOt = true;
      if (e.rpsReport.rod_stop) r.rodStopWhileOt = true;
    }
    r.s = s;
  }
  return r;
}

// ---------------------------------------------------------------- 1. default vs flag at boot
(function () {
  var a = boot(false), b = boot(true);
  ck('default (no flag) is the shipped plant: eng.simplified false, accumulator valve open at power',
     a.engine.eng.simplified === false && a.engine.eng.ec.acc.valve_open === true,
     'simplified ' + a.engine.eng.simplified + ', acc open ' + a.engine.eng.ec.acc.valve_open);
  ck('the flag sets eng.simplified and isolates the accumulators at boot',
     b.engine.eng.simplified === true && b.engine.eng.ec.acc.valve_open === false,
     'simplified ' + b.engine.eng.simplified + ', acc open ' + b.engine.eng.ec.acc.valve_open);
})();

// ---------------------------------------------------------------- 2. the 2000 gpm leak
(function () {
  var A = boot(false), B = boot(true);
  A.handleCommand({ action: 'primary_leak', gpm: 2000 }); B.handleCommand({ action: 'primary_leak', gpm: 2000 });
  var ra = ride(A, 20), rb = ride(B, 20), ea = A.engine.eng, eb = B.engine.eng;
  ck('leak, shipped: the reactor trips on the step would_trip first lists a function, its cause in the list',
     ra.trip !== null && ra.would !== null && ra.trip === ra.would.t && ra.wouldAtTrip.indexOf(ra.cause) >= 0,
     'trip ' + ra.trip + ' s ' + ra.cause + ', would_trip first ' + JSON.stringify(ra.would));
  ck('leak, shipped: SI latched, pumps started, containment fans realigned (the actuations exist to suppress)',
     ea.pt.si === true && ea.ec.hhsiRunning === true && ea.ctmtFanDemand === true,
     'si ' + ea.pt.si + ', hhsi ' + ea.ec.hhsiRunning + ', fans ' + ea.ctmtFanDemand);
  ck('leak, simplified: would_trip lists the same function at the same time (within one 0.5 s tick)',
     rb.would !== null && ra.would !== null && rb.would.ids[0] === ra.would.ids[0] && Math.abs(rb.would.t - ra.would.t) <= 0.5,
     'simplified ' + JSON.stringify(rb.would) + ' vs shipped ' + JSON.stringify(ra.would));
  ck('leak, simplified: SI rows computed (tripping) but no trip, no SI, no pumps, no AFW, no fans, no feed isolation, MSIV open',
     rb.first.si_lo_pzr_press !== undefined && rb.trip === null && eb.pt.si === false && !eb.ec.hhsiRunning && !eb.ec.lhsiRunning &&
     !eb.aw.mdafwRunning && !eb.aw.tdafwRunning && !eb.ctmtFanDemand && !eb.fw.isolated && eb.msiv.open === true && !eb.tb.tripped,
     'first ' + JSON.stringify(rb.first) + '; trip ' + rb.trip + ', si ' + eb.pt.si + ', hhsi ' + eb.ec.hhsiRunning + ', afw ' +
       eb.aw.mdafwRunning + ', fans ' + eb.ctmtFanDemand + ', msiv ' + eb.msiv.open);
  ck('leak, simplified: the rps_state publishes would_trip and the drawn rows carry `tripping`',
     Array.isArray(rb.s.rps_state.would_trip) && rb.s.rps_state.would_trip.indexOf('lo_pzr_press') >= 0 &&
     rb.s.rps_state.would_trip.indexOf('si_lo_pzr_press') >= 0 &&   /* ESFAS: the SI latch trips the reactor */
     rb.s.rps_state.trip_setpoints.some(function (r) { return r.id === 'lo_pzr_press' && r.tripping === true; }),
     JSON.stringify(rb.s.rps_state.would_trip));
  ck('leak, simplified: no automatic runback while OTΔT stands (its approach did stand: rod stop up)',
     rb.rodStopWhileOt === true && rb.runbackWhileOt === false && !eb._rbOn,
     'rod stop seen ' + rb.rodStopWhileOt + ', runback seen ' + rb.runbackWhileOt);
})();

// ---------------------------------------------------------------- 3. feed to zero
(function () {
  var A = boot(false), B = boot(true);
  A.handleCommand({ action: 'set_feedwater_flow', pct: 0 }); B.handleCommand({ action: 'set_feedwater_flow', pct: 0 });
  var ra = ride(A, 60), rb = ride(B, 60), ea = A.engine.eng, eb = B.engine.eng;
  ck('loss of feed, shipped: trips on sg_lolo_level and starts AFW',
     ra.cause === 'sg_lolo_level' && ea.aw.mdafwRunning === true && ra.trip === ra.would.t,
     'trip ' + ra.trip + ' s ' + ra.cause + ', mdafw ' + ea.aw.mdafwRunning);
  ck('loss of feed, simplified: sg_lolo_level listed at the shipped trip time (±0.5 s), no trip, no AFW',
     rb.would && rb.would.ids.indexOf('sg_lolo_level') >= 0 && Math.abs(rb.would.t - ra.trip) <= 0.5 &&
     rb.trip === null && !eb.aw.mdafwRunning && !eb.aw.tdafwRunning,
     'would ' + JSON.stringify(rb.would) + ', trip ' + rb.trip + ', mdafw ' + eb.aw.mdafwRunning);
})();

// ---------------------------------------------------------------- 4. manual trip on the simplified plant
(function () {
  var B = boot(true), eb = B.engine.eng;
  B.handleCommand({ action: 'scram' });
  var rb = ride(B, 60);
  ck('simplified: the manual trip latches, drops the rods, trips the turbine',
     eb.pt.reactor_trip === true && eb.pt.trip_cause === 'manual' && rb.s.true_state.scrammed === true && eb.rodTarget === 0 && eb.tb.tripped === true,
     'trip ' + eb.pt.reactor_trip + ' ' + eb.pt.trip_cause + ', rods target ' + eb.rodTarget + ', turbine ' + eb.tb.tripped);
  ck('simplified, after the manual trip: no low-Tavg feed isolation and no AFW start (60 s)',
     !eb.fw.isolated && !eb.aw.mdafwRunning && !eb.aw.tdafwRunning && eb.pt.fwi_lo_tavg === false,
     'Tavg ' + (rb.s.true_state.tavg_c * 9 / 5 + 32).toFixed(1) + ' degF, fw isolated ' + eb.fw.isolated + ', afw ' + eb.aw.mdafwRunning);
  ck('simplified, after the manual trip: the rods term carries the trip (< -5000 pcm)',
     rb.s.true_state.reactivity_terms_pcm.rods < -5000, 'rods ' + rb.s.true_state.reactivity_terms_pcm.rods.toFixed(0) + ' pcm');
})();

// ---------------------------------------------------------------- 5. planted latches, per actuation line
(function () {
  function plant(simp) {
    var svc = boot(simp), e = svc.engine.eng;
    svc.tick();
    e.pt.si = true; e.pt.si_cause = 'planted';
    e.pt.afas_mdafw = true; e.pt.afas_tdafw = true;
    e.pt.fwi = true; e.pt.fwi_cause = 'planted';
    e.pt.cse = true; e.pt.cse_cause = 'planted';
    svc.tick();
    return { si: e.ec.hhsiRunning, mdafw: e.aw.mdafwRunning, tdafw: e.aw.tdafwRunning, fwi: e.fw.isolated,
             tb: e.tb.tripped, msiv: e.msiv.open, fans: !!e.ctmtFanDemand, spray: !!e.ctmtSprayDemand, trip: e.pt.reactor_trip };
  }
  var a = plant(false), b = plant(true);
  ck('planted latches, shipped: SI pumps, both AFW, feed isolated, turbine tripped, MSIV shut, fans, reactor trip',
     a.si && a.mdafw && a.tdafw && a.fwi && a.tb && a.msiv === false && a.fans && a.trip, JSON.stringify(a));
  ck('planted latches, simplified: none of them acts',
     !b.si && !b.mdafw && !b.tdafw && !b.fwi && !b.tb && b.msiv === true && !b.fans && !b.spray && !b.trip, JSON.stringify(b));
})();

// ---------------------------------------------------------------- 6. the reactivity breakdown
(function () {
  /* each term against the kinetics module's OWN term law at a settled plant, so a term dropped or
   * mislabelled in the breakdown cannot hide behind a sum that still closes */
  var A = boot(false), e = A.engine.eng, K = RD.pwr2.kinetics, s, i;
  for (i = 0; i < 20; i++) s = A.tick();
  var t = s.true_state.reactivity_terms_pcm, kin = e.rx.kin;
  var dop = K.dopplerReactivity(e.rx.fuel.T_fuel_c, kin.T_fuel_ref_c) * 1e5;
  var bor = -K.BORON.worth_per_ppm * s.true_state.boron_ppm * 1e5;
  var xe = -K.OPEN.xenon_worth.value * (kin.X / kin.X_eq_full) * 1e5;
  ck('breakdown: doppler, boron, xenon and excess each match the kinetics law at hot full power (1 pcm)',
     Math.abs(t.doppler - dop) < 1 && Math.abs(t.boron - bor) < 1 && Math.abs(t.xenon - xe) < 1 &&
     Math.abs(t.excess - kin.rho_excess * 1e5) < 1e-6 && Math.abs(t.doppler) > 10,
     'doppler ' + t.doppler.toFixed(2) + ' vs ' + dop.toFixed(2) + ', boron ' + t.boron.toFixed(2) + ' vs ' + bor.toFixed(2) +
       ', xenon ' + t.xenon.toFixed(2) + ' vs ' + xe.toFixed(2));
})();
ck('breakdown: total === reactivity_pcm and the seven terms sum to it within 1e-6 pcm, every sampled tick',
   termTicks > 100 && termErr < 1e-6 && termTotalErr === 0,
   termTicks + ' ticks, max |sum - total| ' + termErr.toExponential(2) + ' pcm, max |total - reactivity_pcm| ' + termTotalErr);

// ---------------------------------------------------------------- 7. save / load
(function () {
  var B = boot(true); B.handleCommand({ action: 'primary_leak', gpm: 2000 }); ride(B, 5);
  var save = B.saveState();
  var C = boot(false); C.loadState(save);
  var ec = C.engine.eng;
  C.handleCommand({ action: 'primary_leak', gpm: 2000 }); var rc = ride(C, 12);
  ck('save/load: a simplified save loads into a default service as the simplified plant (no trip through the leak)',
     ec.simplified === true && rc.trip === null && rc.would !== null, 'simplified ' + ec.simplified + ', trip ' + rc.trip);
  C.engine.reset();
  ck('save/load: a reset after the load rebuilds the simplified plant', C.engine.eng.simplified === true &&
     C.engine.eng.ec.acc.valve_open === false, 'simplified ' + C.engine.eng.simplified);
  var old = JSON.parse(JSON.stringify(save));
  delete old.engine.state.scalars.simplified;
  delete old.engine.state.rx.kin.rho_terms_last;
  var D = boot(true); D.loadState(old);
  var sd = D.tick(); sd = D.tick();
  ck('save/load: an old save (no profile scalar, no prior-step terms) loads as the shipped plant and publishes terms',
     D.engine.eng.simplified === false && sd.true_state.reactivity_terms_pcm &&
     typeof sd.true_state.reactivity_terms_pcm.total === 'number',
     'simplified ' + D.engine.eng.simplified + ', terms ' + !!sd.true_state.reactivity_terms_pcm);
})();

if (quiet) process.exit(nFail > 0 ? 1 : 0);

// ---------------------------------------------------------------- mutations
var NO_MUT = process.argv.indexOf('--no-mutations') >= 0;
if (!NO_MUT) {
  console.log('\nMUTATIONS (each replayed in a child process; each must turn a check red)');
  var kids = MUTATIONS.map(function (m, i) {
    return new Promise(function (res) {
      var ch = cp.spawn(process.execPath, [__filename], { env: Object.assign({}, process.env, { RD_SIMP_MUT: String(i) }) });
      ch.stdout.on('data', function () {}); ch.stderr.on('data', function () {});
      ch.on('close', function (code) { res(code); });
    });
  });
  Promise.all(kids).then(function (codes) {
    codes.forEach(function (code, i) {
      ck('mutation caught: ' + MUTATIONS[i][0], code === 1, 'child exit ' + code + (code === 3 ? ' (anchor missing)' : ''));
    });
    finish();
  });
} else {
  console.log('\n--no-mutations: mutations skipped. Forced non-zero; never a baseline.');
  finish();
}
function finish() {
  console.log('\n' + '='.repeat(74));
  console.log('  run_pwr2_simplified: ' + nPass + ' passed, ' + nFail + ' failed  (' + (nPass + nFail) + ' checks)');
  console.log('='.repeat(74) + '\n');
  process.exit(nFail > 0 || NO_MUT ? 1 : 0);
}
