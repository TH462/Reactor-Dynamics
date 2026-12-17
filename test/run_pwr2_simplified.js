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
 *      prior-step terms loads and publishes terms;
 *   8. the service keeps the profile through reset and start_scenario, and through a load; an
 *      explicit `simplified: false` reset returns the shipped plant;
 *   9. an old save onto a LIVE simplified engine migrates to the shipped plant;
 *   5b/5c. a steam break upstream: shipped shuts the MSIV (msli_steam_flow) and demands spray,
 *      simplified does neither; the accumulator speed hold never fires on the simplified plant.
 * MUTATIONS: a child that fails a check exits 2; a crash (exit 1) is not counted as a catch.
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
  ['the simplified profile does not pass its 100 % dump',
   'engines/pwr2/pwr2_engine.js', "dump_capacity_frac: eng.simplified === true ? 1.0 : undefined", "dump_capacity_frac: undefined"],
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
  ['the trip cause is left standing after the automatic trip is cleared',
   'engines/pwr2/pwr2_engine.js', "{ pr.reactor_trip = false; pr.trip_cause = null; }\n    ptr.reactor_trip = pr.reactor_trip; ptr.trip_cause = pr.trip_cause;",
   "{ pr.reactor_trip = false; }\n    ptr.reactor_trip = pr.reactor_trip; ptr.trip_cause = pr.trip_cause;"],
  ['the high-steam-flow MSIV isolation is left standing',
   'engines/pwr2/pwr2_engine.js', 'ptr.msli_ctmt = false; ptr.msli_steam_flow = false;', 'ptr.msli_ctmt = false;'],
  ['the containment spray demand is left standing',
   'engines/pwr2/pwr2_engine.js', '    ptr.ctmt_spray_demand = false;\n', '\n'],
  ['the accumulator speed hold still fires on the simplified plant',
   'engines/pwr2/pwr2_engine.js', '    if (eng.simplified === true) eng._accHold = false;\n', ''],
  ['the service forgets the profile on a rebuild',
   'layers/simulation_service.js', ": (this._simplified === true && plantId === this.activePlantId);", ": false;"],
  ['a service load does not take the profile from the plant it installed',
   'layers/simulation_service.js', "    this._simplified = !!(eng.eng && eng.eng.simplified === true);\n", ''],
  /* #950 CLOSED SECONDARY — coordinator proposal 2026-12-16 on the owner's "simpler is better" */
  /* re-pointed 2026-12-16 (vent plus instant makeup, coordinator proposal on the owner's words):
   * the closed secondary's reliefCond became reliefMakeup; same claims, same red count (1 each) */
  ['the simplified safeties/ADV leave the loop (the secondary makeup dropped)',
   'engines/pwr2/pwr2_engine.js', "var reliefMakeup = eng.simplified === true ? rr.safety_kgs + rr.adv_kgs : 0;", "var reliefMakeup = 0;"],
  ['the secondary makeup leaks onto the shipped plant (its safeties stop venting)',
   'engines/pwr2/pwr2_engine.js', "var reliefMakeup = eng.simplified === true ?", "var reliefMakeup = true ?"],
  /* replaces 'relief steam "condenses" with the condenser lost (critic M1)': the rule it guarded is
   * retired — the makeup no longer needs the condenser, so gating it on C-9 is now the defect */
  ['the secondary makeup is gated on the condenser again (the retired closed-secondary rule)',
   'engines/pwr2/pwr2_engine.js', "var reliefMakeup = eng.simplified === true ?", "var reliefMakeup = (eng.simplified === true && cr.available) ?"],
  ['the simplified condenser is not sized for the 100 % dump (critic M2: C-9 limit cycle)',
   'engines/pwr2/pwr2_engine.js', "capacity_scale: eng.simplified === true ? SIMPLE_COND_SCALE : undefined,", "capacity_scale: undefined,"],
  /* replaces 'the relief steam returned to the condenser carries no heat' (the inverse is now the
   * rule): a planted 100 kg/s of relief steam in the condenser's duty while the safeties are open */
  ['the relief heat still loads the condenser',
   'engines/pwr2/pwr2_engine.js', "dump_kgs: (eng.cd.last_dump_kgs || 0),", "dump_kgs: (eng.cd.last_dump_kgs || 0) + (eng.simplified === true && eng.rl.safety_open ? 100 : 0),"],
  /* #950 PRIMARY AUTO-FILL (coordinator proposal 2026-12-16 on the owner's words: "Can we make it a
   * toggle option so I can try both and then decide?"; "Don't we want an auto fill for the primary loop
   * that has an on off toggle?"). ON = rc9's makeup (its six mutations come back, re-anchored on the toggle);
   * OFF = c5d0840b's PRT path (its "makeup comes back" becomes "the makeup ignores the toggle", its
   * "bypasses the PRT again" becomes "the PRT bypass ignores the toggle"); plus the toggle's doors. */
  ['ON: the primary makeup is dropped (the relief drains the RCS)',
   'engines/pwr2/pwr2_engine.js', "      if (eng.simplified === true && eng.primary_auto_fill !== false) {\n        var chgIn", "      if (false) {\n        var chgIn"],
  ['the primary makeup leaks onto the shipped plant',
   'engines/pwr2/pwr2_engine.js', "      if (eng.simplified === true && eng.primary_auto_fill !== false) {\n        var chgIn", "      if (true) {\n        var chgIn"],
  ['ON: the primary makeup returns half the relieved mass',
   'engines/pwr2/pwr2_engine.js', "mdot: eng._pzRelief, h: chgIn", "mdot: 0.5 * eng._pzRelief, h: chgIn"],
  ['ON: the primary makeup returns saturated steam, not charging water (critic M1)',
   'engines/pwr2/pwr2_engine.js', "h: chgIn ? chgIn.h : W.h_l(60, sys.P)", "h: W.h_g(sys.P)"],
  ['OFF: the makeup ignores the toggle (the relief keeps the RCS full)',
   'engines/pwr2/pwr2_engine.js', "      if (eng.simplified === true && eng.primary_auto_fill !== false) {\n        var chgIn", "      if (eng.simplified === true) {\n        var chgIn"],
  ['ON: the simplified relief still fills the PRT',
   'engines/pwr2/pwr2_engine.js', "var mPz = eng._pzRelief > 0 && !(eng.simplified === true && eng.primary_auto_fill !== false) ? eng._pzRelief : 0;", "var mPz = eng._pzRelief > 0 ? eng._pzRelief : 0;"],
  ['OFF: the PRT bypass ignores the toggle',
   'engines/pwr2/pwr2_engine.js', "var mPz = eng._pzRelief > 0 && !(eng.simplified === true && eng.primary_auto_fill !== false) ? eng._pzRelief : 0;", "var mPz = eng._pzRelief > 0 && eng.simplified !== true ? eng._pzRelief : 0;"],
  ['the PRT sees no relief on either plant',
   'engines/pwr2/pwr2_engine.js', "var mPz = eng._pzRelief > 0 && !(eng.simplified === true && eng.primary_auto_fill !== false) ? eng._pzRelief : 0;", "var mPz = 0;"],
  ['OFF leaves the level controller able to run (the step guard dropped)',
   'engines/pwr2/pwr2_engine.js', " && !(eng.simplified === true && eng.primary_auto_fill === false)) {", ") {"],
  ['OFF does not take the panel out of AUTO (_plcsAuto left on)',
   'engines/pwr2/pwr2_engine.js', "else { eng._plcsAuto = false; eng.cv.chargingDemand = balancedChargingDemand(eng); }", "else { eng.cv.chargingDemand = balancedChargingDemand(eng); }"],
  ['OFF does not balance charging (the auto demand is left standing)',
   'engines/pwr2/pwr2_engine.js', "else { eng._plcsAuto = false; eng.cv.chargingDemand = balancedChargingDemand(eng); }", "else { eng._plcsAuto = false; }"],
  ['OFF balances charging without the seal injection',
   'engines/pwr2/pwr2_engine.js', "return Math.max(0, Math.min(1, (letdown - seal) / max));", "return Math.max(0, Math.min(1, letdown / max));"],
  ['OFF disables the low-level letdown isolation too (critic M1)',
   'engines/pwr2/pwr2_engine.js', "    if (pzr.letdown_isolated) eng.cv.letdownIsolated = true;", "    if (pzr.letdown_isolated && !(eng.simplified === true && eng.primary_auto_fill === false)) eng.cv.letdownIsolated = true;"],
  ['the switch boots OFF',
   'engines/pwr2/pwr2_engine.js', "eng.simplified ? opts.primary_auto_fill !== false : false;", "eng.simplified ? opts.primary_auto_fill === true : false;"],
  ['the full PWR accepts the switch (no refusal)',
   'engines/pwr2/pwr2_engine.js', "        if (eng.simplified !== true) {\n          throw new Error('pwr2_engine: primary auto-fill REFUSED", "        if (false) {\n          throw new Error('pwr2_engine: primary auto-fill REFUSED"],
  ['the service ignores the switch position (always ON)',
   'engines/pwr2/pwr2_shell.js', "EN.command(e, 'primary_auto_fill', c.on !== false);", "EN.command(e, 'primary_auto_fill', true);"],
  ['the save drops the toggle',
   'engines/pwr2/pwr2_shell.js', "        primary_auto_fill: e.primary_auto_fill === true,\n", ""],
  ['an old simplified save loads with the toggle OFF',
   'engines/pwr2/pwr2_shell.js', "e.primary_auto_fill = e.simplified === true;", "e.primary_auto_fill = false;"],
  ['control_state does not publish the toggle',
   'engines/pwr2/pwr2_shell.js', "      primary_auto_fill: e.primary_auto_fill === true,   /* #950 PRIMARY AUTO-FILL", "      _x: e.primary_auto_fill === true,   /* #950 PRIMARY AUTO-FILL"],
  ['the simplified plant boots with makeup on',
   'engines/pwr2/pwr2_engine.js', "    if (eng.simplified) eng.cd.makeup_enabled = false;\n", ""],
  ['makeup is turned off on the shipped plant too',
   'engines/pwr2/pwr2_engine.js', "    if (eng.simplified) eng.cd.makeup_enabled = false;\n", "    eng.cd.makeup_enabled = false;\n"],
  ['the makeup switch reaches the simplified plant (no refusal)',
   'engines/pwr2/pwr2_engine.js', "        if (eng.simplified === true) {\n          throw new Error('pwr2_engine: hotwell makeup REFUSED", "        if (false) {\n          throw new Error('pwr2_engine: hotwell makeup REFUSED"],
  ['a simplified save carrying makeup on keeps it on',
   'engines/pwr2/pwr2_engine.js', "    if (eng.simplified === true) eng.cd.makeup_enabled = false;\n    if (CD.makeupOn", "    if (CD.makeupOn"],
  ['the old-save migration of the profile is dropped',
   'engines/pwr2/pwr2_shell.js', '    if (st.scalars.simplified === undefined) e.simplified = false;\n', ''],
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
  ck('leak, simplified: no trip cause stands in the protection state or the report after suppression',
     eb.pt.trip_cause === null && eb.rpsReport.trip_cause === null && ea.pt.trip_cause !== null,
     'pt ' + eb.pt.trip_cause + ', report ' + eb.rpsReport.trip_cause + ' (shipped ' + ea.pt.trip_cause + ')');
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
     ra.cause === 'sg_lolo_level' && ea.aw.mdafwRunning === true && ra.would !== null && ra.trip === ra.would.t,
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

// ---------------------------------------------------------------- 5b. steam line break inside containment
(function () {
  /* MEASURED 2026-12-16: shipped, MSIV shut at 4 s on msli_steam_flow, spray demanded at 15.5 s */
  function slb(simp) {
    var svc = boot(simp), e = svc.engine.eng, sprayEver = false;
    svc.handleCommand({ action: 'inject_failure', failure_id: 'steam_line_break_upstream', severity: 1 });
    while (svc.simTime < 30) { svc.tick(); if (e.ctmtSprayDemand) sprayEver = true; }
    return { msiv: e.msiv.open, cause: e.msiv.cause || null, spray: sprayEver };
  }
  var a = slb(false), b = slb(true);
  ck('steam break upstream, shipped: MSIV shuts on high steam flow and containment spray is demanded (30 s)',
     a.msiv === false && a.cause === 'msli_steam_flow' && a.spray === true, JSON.stringify(a));
  ck('steam break upstream, simplified: MSIV stays open, no spray demand', b.msiv === true && b.cause === null && b.spray === false,
     JSON.stringify(b));
})();

// ---------------------------------------------------------------- 5c. the accumulator speed hold
(function () {
  /* planted precondition: pressure inside the accumulator window, rising, tanks shut and not armed
   * this ascent — the hold's own trigger. The shipped plant holds; the simplified one has no tanks
   * to arm (isolated by design) and must not tell the player to arm them. */
  function hold(simp) {
    var svc = boot(simp), e = svc.engine.eng, s;
    svc.handleCommand({ action: 'primary_leak', gpm: 2000 });
    while (svc.simTime < 600 && svc.engine.eng.sys.P > 10.5) svc.tick();
    RD.pwr2.engine.command(e, 'accumulator_valve', false);
    e._accEverOpened = false; e._prevAccP = 0;
    s = svc.tick();
    return { P_psia: +(e.sys.P * 145.038).toFixed(0), hold: s.true_state.speed_hold || null };
  }
  var a = hold(false), b = hold(true);
  ck('accumulator speed hold: shipped plant holds in the window; simplified plant does not',
     typeof a.hold === 'string' && b.hold === null, 'shipped ' + JSON.stringify(a) + ', simplified ' + JSON.stringify(b));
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

// ---------------------------------------------------------------- 8. the service keeps the profile
(function () {
  function leakTrips(svc) {
    svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
    svc.handleCommand({ action: 'primary_leak', gpm: 2000 });
    var e = svc.engine.eng, t0 = svc.simTime;
    while (svc.simTime - t0 < 20) svc.tick();
    return e.pt.reactor_trip === true;
  }
  var S = boot(true);
  S.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' });
  ck('service: a reset keeps the simplified profile (leak, no trip)', S.engine.eng.simplified === true && !leakTrips(S),
     'simplified ' + S.engine.eng.simplified);
  RD.SCENARIOS = RD.SCENARIOS || {};
  RD.SCENARIOS.__simp = { id: '__simp', title: 'simp', plant_id: 'pwr2', design_version: null,
    initial_state: 'hot_full_power', mode: 'demonstration', beats: [] };
  S.handleCommand({ action: 'start_scenario', scenario_id: '__simp' });
  ck('service: start_scenario keeps the simplified profile (leak, no trip)', S.engine.eng.simplified === true && !leakTrips(S),
     'simplified ' + S.engine.eng.simplified);
  var save = S.saveState(), R = new RD.SimulationService({ seed: 4242 });
  R.selectPlant('pwr2', 'hot_full_power'); R.loadState(save);
  R.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power' });
  ck('service: a load (page reload) then a reset keeps the profile', R.engine.eng.simplified === true && R._simplified === true,
     'simplified ' + R.engine.eng.simplified);
  R.handleCommand({ action: 'reset', plant_id: 'pwr2', initial_state: 'hot_full_power', simplified: false });
  ck('service: a reset with simplified:false returns the shipped plant (leak trips)', R.engine.eng.simplified === false && leakTrips(R),
     'simplified ' + R.engine.eng.simplified);
})();

// ---------------------------------------------------------------- 9. old save on a LIVE simplified engine
(function () {
  /* through the migration line, not a fresh engine: a live simplified instance must come back
   * as the shipped plant from a save that carries no profile */
  var A = boot(false), old = A.saveState().engine;
  delete old.state.scalars.simplified;
  var B = boot(true);
  B.engine.loadState(old);
  ck('engine loadState: an old save onto a live simplified engine loads as the shipped plant', B.engine.eng.simplified === false,
     'simplified ' + B.engine.eng.simplified);
})();

/* 10. THE 100 % DUMP (owner 2026-12-16, "Make the dump go to 100%"). A full load rejection from
 * hot full power: the simplified plant's dumps take more than the sourced 28 % of rated steam
 * flow and the shipped plant's dumps stay at the sourced 28 %. */
(function () {
  function rej(simp) {
    var svc = boot(simp), e = svc.engine.eng, t0 = svc.simTime, pk = 0, vent = 0, last = svc.simTime;
    while (svc.simTime - t0 < 20) svc.tick();
    svc.handleCommand({ action: 'set_load_target', mwe: 0, immediate: true });
    t0 = svc.simTime;
    while (svc.simTime - t0 < 120) {
      svc.tick(); var dt = svc.simTime - last; last = svc.simTime;
      pk = Math.max(pk, (e.cd.last_dump_kgs || 0) / e.rated_steam);
      vent += (e.rl && e.rl.safety_open ? 1 : 0) * dt;
    }
    return { pk: pk, safetyOpenS: vent };
  }
  var S = rej(true), F = rej(false);
  ck('simplified: a full load rejection drives the dumps past the shipped 28 % of rated steam flow',
     S.pk > 0.40, 'peak dump ' + (S.pk * 100).toFixed(1) + ' % of rated');
  /* the 28 % is quoted at rated steam pressure (825 psia); at the rejection's higher pressure the
   * flow factor carries the shipped dumps to ~37 % (MEASURED 37.4 %), the simplified to ~130 % */
  ck('shipped: the dumps stay near the sourced 28 % (pressure-scaled), well under the simplified plant',
     F.pk > 0.2 && F.pk < 0.5 && S.pk > 2.5 * F.pk, 'peak dump ' + (F.pk * 100).toFixed(1) + ' % of rated vs ' + (S.pk * 100).toFixed(1) + ' %');
})();

/* 11. THE SIMPLIFIED PLANT'S RELIEF (#950). SECONDARY: the vent plus instant makeup is a coordinator
 * proposal 2026-12-16 on the owner's words (RULINGS.md; "Or we could cap the pressure without losing
 * inventory?"; "We could think of the simplified plant as the 'arcade' version."): the SG code safeties
 * and the steam ADV VENT — the steam leaves with its enthalpy, which caps the pressure — and the same
 * mass returns in the same step into the hotwell; the condenser carries none of the relief heat.
 * PRIMARY: a SWITCH, owner-ruled 2026-12-16 ("3. I'm not sold on this yet. Can we make it a toggle option
 * so I can try both and then decide?"), built as PRIMARY AUTO-FILL (coordinator proposal on the owner's
 * "Don't we want an auto fill for the primary loop that has an on off toggle?"). ON (default): the
 * AUTOMATIC pressurizer level control runs charging and the PORV/safety discharge is made up at once,
 * PRT bypassed. OFF: level control off, charging held at the letdown balance, the relief fills the PRT
 * and leaves the RCS, as on the full PWR.
 * Makeup/reject stays off; the condenser is sized 1.5x (UNVERIFIED, pwr2_engine SIMPLE_COND_SCALE).
 * MEASURED 2026-12-16 from hot full power, rods held (vent plus makeup, scale 1.5):
 *   full rejection (1200 s): 0 C-9 transitions, 0 safety lifts, peak 871.1 psig, backpressure peak
 *     4.57 inHg abs, inventory change 0 kg;
 *   MSIV shut at power (300 s): SG safeties open 291.5 s, peak 1155.5 psig, inventory change 0 kg;
 *   primary figures: see the CHANGELOG / TUNING_LOG 2026-12-16-develop-j entry (the PRT now fills). */
(function () {
  function inv(e) { return e.sg.mass + e.cd.hotwell_kg; }
  function ride(simp, act, T) {
    var svc = boot(simp), e = svc.engine.eng, t0 = svc.simTime;
    /* at construction, before any step (the service steps once on install) */
    var r = { mkBoot: RD.pwr2.engine.createEngine(simp ? { simplified: true } : {}).cd.makeup_enabled,
              pk: 0, liftS: 0, lifts: 0, c9: 0, dutyOpen: 0, svc: svc };
    while (svc.simTime - t0 < 20) svc.tick();
    act(svc, e);
    t0 = svc.simTime; var last = t0, m0 = inv(e), open = false, c9 = e.cd.c9_out;
    while (svc.simTime - t0 < T) {
      svc.tick(); var dt = svc.simTime - last; last = svc.simTime;
      r.pk = Math.max(r.pk, e.sg.P * 145.038 - 14.696);
      if (e.rl.safety_open) { r.liftS += dt; if (!open) r.lifts++; r.dutyOpen = Math.max(r.dutyOpen, e._lastCr.dump_duty_kW || 0); }
      open = e.rl.safety_open;
      if (e.cd.c9_out !== c9) r.c9++;
      c9 = e.cd.c9_out;
    }
    r.dInv = inv(e) - m0; r.mk = e.cd.makeup_enabled;
    return r;
  }
  function rejectAll(svc) { svc.handleCommand({ action: 'set_load_target', mwe: 0, immediate: true }); }
  var S = ride(true, rejectAll, 300), F = ride(false, rejectAll, 200);
  var M = ride(true, function (svc, e) { RD.pwr2.engine.command(e, 'msiv', false); }, 200);
  var W = ride(true, function (svc, e) { RD.pwr2.engine.command(e, 'cw_pumps', false); }, 200);
  ck('relief, simplified: a full rejection never drops C-9 (the condenser takes the 100 % dump) and lifts no safety',
     S.c9 === 0 && S.lifts === 0, S.c9 + ' C-9 transitions, ' + S.lifts + ' safety lifts in 300 s');
  ck('relief, simplified: steam pressure stays bounded at or below 1,100 psig (7.69 MPa) on a full rejection',
     S.pk <= 1100, 'peak ' + S.pk.toFixed(1) + ' psig');
  ck('relief, simplified: a full rejection moves no mass out of SG + hotwell',
     Math.abs(S.dInv) < 1, 'inventory change ' + S.dInv.toFixed(3) + ' kg');
  ck('relief, simplified: MSIV shut at power, the SG safeties vent and the same mass returns (SG + hotwell conserved)',
     M.liftS > 100 && Math.abs(M.dInv) < 1,
     'safeties open ' + M.liftS.toFixed(1) + ' s, inventory change ' + M.dInv.toFixed(3) + ' kg');
  ck('relief, simplified: MSIV shut, steam pressure capped by the safeties at or below 1,200 psig (8.37 MPa)',
     M.pk > 1000 && M.pk <= 1200, 'peak ' + M.pk.toFixed(1) + ' psig');
  /* the dumps sit downstream of the MSIV, so with it shut any condenser dump duty is relief heat */
  ck('relief, simplified: the vented steam carries its heat away — the condenser takes none of it (MSIV shut, safeties open)',
     M.liftS > 100 && M.dutyOpen < 1000, 'condenser dump duty peak ' + (M.dutyOpen / 1000).toFixed(2) + ' MW while the safeties were open');
  ck('relief, simplified: with the circulating water lost the safeties still vent and the mass still returns (no condenser needed)',
     W.liftS > 0 && Math.abs(W.dInv) < 1, 'safeties open ' + W.liftS.toFixed(1) + ' s, inventory change ' + W.dInv.toFixed(3) + ' kg');
  ck('relief, simplified: makeup is off at construction and after the ride; the CST is inert',
     S.mkBoot === false && S.mk === false, 'construction ' + S.mkBoot + ', end ' + S.mk);
  ck('relief, shipped: a full rejection vents to atmosphere (SG safeties lift, inventory falls)',
     F.liftS > 0 && F.dInv < -10, 'safeties open ' + F.liftS.toFixed(1) + ' s, inventory change ' + F.dInv.toFixed(1) + ' kg');
  ck('relief, shipped: makeup stays on', F.mkBoot === true && F.mk === true, 'construction ' + F.mkBoot + ', end ' + F.mk);
  /* the doors: the switch refuses BY NAME (#545 pattern), and an earlier simplified save carrying
   * makeup on loads with it off */
  var e = S.svc.engine.eng, refused = null;
  try { RD.pwr2.engine.command(e, 'hotwell_makeup', true); } catch (err) { refused = String(err.message || err); }
  var sv = S.svc.engine.saveState(); sv.state.cd.makeup_enabled = true;
  S.svc.engine.loadState(sv); S.svc.tick();
  ck('relief, simplified: the makeup switch is REFUSED by name, and a save carrying makeup on loads with it off',
     /REFUSED/.test(refused || '') && e.cd.makeup_enabled === false && S.svc.engine.eng.cd.makeup_enabled === false,
     'refusal ' + (refused ? 'thrown' : 'none') + ', after load ' + S.svc.engine.eng.cd.makeup_enabled);
  /* LOW 1: the 1 h closure claim, gated. set_load_target needs immediate:true or the ramp eats it. */
  var svc = boot(true), eC = svc.engine.eng, t0 = svc.simTime, m0 = inv(eC), steps = [[0, 50], [600, 0], [1200, 100], [2100, 30], [2700, 100]], k = 0;
  while (svc.simTime - t0 < 3600) {
    var t = svc.simTime - t0;
    if (k < steps.length && t >= steps[k][0]) { svc.handleCommand({ action: 'set_load_target', mwe: steps[k][1], immediate: true }); k++; }
    svc.tick();
  }
  ck('relief, simplified: SG + hotwell inventory is conserved over 1 h of load cycling (50, 0, 100, 30, 100 MWe)',
     Math.abs(inv(eC) - m0) < 1, 'inventory change ' + (inv(eC) - m0).toFixed(3) + ' kg');

  /* THE PRIMARY. Heaters 100 %, spray 0 until the relief lifts, then 120 s more. The RCS ledger is
   * sys.M_total less every CVCS kilogram (integrated at the module's own dt, so nothing else moves it on
   * the simplified plant: no SI, no breaks). Block shut forces the code safeties; block open, the PORV. */
  /* critic M1 (rc9): the ON makeup's ENTHALPY, read off the plant step's own source list during the lift */
  var MKH = { n: 0, bad: 0, hMax: 0, hcMin: Infinity }, sp0 = RD.pwr2.sources.stepPlant;
  RD.pwr2.sources.stepPlant = function (sys, dt, d) {
    (d && d.sources || []).forEach(function (q) {
      if (q.tag !== 'relief_makeup' || !(q.mdot > 0)) return;
      var hc = NaN; sys.nodes.forEach(function (n) { if (n.id === 'cold_leg') hc = n.h; });
      MKH.n++; MKH.hMax = Math.max(MKH.hMax, q.h); MKH.hcMin = Math.min(MKH.hcMin, hc);
      if (!(q.h > 0 && q.h <= hc)) MKH.bad++;
    });
    return sp0.apply(this, arguments);
  };
  var CVI = 0, CVL = null, cv0 = RD.pwr2.cvcs.stepCVCS;
  RD.pwr2.cvcs.stepCVCS = function (cv, sys, dt) { var r = cv0.apply(this, arguments); CVI += (r.net_kgs || 0) * dt; CVL = r; return r; };
  function pzRide(simp, block, cap, mkOff) {
    var svc = boot(simp), e = svc.engine.eng, t0 = svc.simTime;
    if (mkOff) svc.handleCommand({ action: 'set_primary_auto_fill', on: false });   /* through the service (HR5) */
    while (svc.simTime - t0 < 20) svc.tick();
    RD.pwr2.engine.command(e, 'pzr_heaters_manual', 1); RD.pwr2.engine.command(e, 'pzr_spray_manual', 0);
    if (!block) RD.pwr2.engine.command(e, 'block_valve', false);
    CVI = 0; t0 = svc.simTime;
    var last = t0, M0 = e.sys.M_total, prtM0 = e.ctm.prt.m_w, prtP0 = e.ctm.prt.P_mpa, tEnd = Infinity,
        r = { pk: 0, relief: 0, safLifts: 0, porvS: 0, dMin: Infinity, dMax: -Infinity }, sa = false;
    while (svc.simTime - t0 < Math.min(cap, tEnd)) {
      svc.tick(); var dt = svc.simTime - last; last = svc.simTime;
      r.pk = Math.max(r.pk, e.sys.P * 145.038 - 14.696);
      r.relief += (e._pzRelief || 0) * dt;
      if (e.pz.safetyOpen && !sa) r.safLifts++; sa = !!e.pz.safetyOpen;
      if (e.pz.porv_open) r.porvS += dt;
      r.dMin = Math.min(r.dMin, e.cv.chargingDemand); r.dMax = Math.max(r.dMax, e.cv.chargingDemand);
      if (e._pzRelief > 0 && tEnd === Infinity) tEnd = svc.simTime - t0 + 120;
    }
    r.resid = e.sys.M_total - M0 - CVI; r.dPrt = e.ctm.prt.m_w - prtM0; r.dPrtP = e.ctm.prt.P_mpa - prtP0;
    return r;
  }
  /* PRIMARY AUTO-FILL (coordinator proposal 2026-12-16 on the owner's words: "Can we make it a toggle
   * option so I can try both and then decide?" / "Don't we want an auto fill for the primary loop that
   * has an on off toggle?"). ON (default) = automatic level control + the rc9 relief makeup: RCS keeps
   * its mass, PRT bypassed. OFF = level control off, charging balanced, the PRT fills (c5d0840b). */
  var PS = pzRide(true, false, 1200), PP = pzRide(true, true, 900);
  var mkhOn = { n: MKH.n, bad: MKH.bad, hMax: MKH.hMax, hcMin: MKH.hcMin }; MKH.n = 0;
  var PSo = pzRide(true, false, 1200, true), PPo = pzRide(true, true, 900, true), mkhOff = MKH.n;
  var PF = pzRide(false, true, 900);
  RD.pwr2.cvcs.stepCVCS = cv0; RD.pwr2.sources.stepPlant = sp0;
  ck('relief, simplified, auto-fill ON: the makeup arrives as charging water, 0 < h <= the cold leg\'s enthalpy, on every lift step',
     mkhOn.n > 10 && mkhOn.bad === 0, mkhOn.n + ' makeup steps, ' + mkhOn.bad + ' out of band, h max ' + mkhOn.hMax.toFixed(1) + ' kJ/kg vs cold leg min ' + mkhOn.hcMin.toFixed(1) + ' kJ/kg');
  ck('relief, simplified, auto-fill ON: the code safeties lift and the RCS keeps its mass (residual under 1 kg)',
     PS.safLifts >= 1 && PS.relief > 30 && Math.abs(PS.resid) < 1,
     PS.safLifts + ' lift(s), ' + PS.relief.toFixed(1) + ' kg relieved, RCS mass less net CVCS ' + PS.resid.toFixed(3) + ' kg');
  ck('relief, simplified, auto-fill ON: the PORV lifts and the RCS keeps its mass (residual under 1 kg)',
     PP.relief > 5 && Math.abs(PP.resid) < 1,
     PP.relief.toFixed(1) + ' kg relieved, RCS mass less net CVCS ' + PP.resid.toFixed(3) + ' kg');
  ck('relief, simplified, auto-fill ON: the PRT sees nothing (mass and pressure unchanged through both lifts)',
     PS.relief > 30 && PP.relief > 5 && Math.abs(PS.dPrt) < 1e-6 && Math.abs(PP.dPrt) < 1e-6 && Math.abs(PS.dPrtP) < 1e-6 && Math.abs(PP.dPrtP) < 1e-6,
     'PRT mass change ' + PS.dPrt.toFixed(6) + ' / ' + PP.dPrt.toFixed(6) + ' kg');
  /* OFF (OWNER 2026-12-16, "Go with your proposals", now one position of the toggle). The ledger is RCS
   * loss against PRT gain: `relief` is sampled once a service tick and is off by up to 20 % either way
   * (41.7 vs 49.1 kg one run, 20.7 vs 17.0 kg another), so it gates only that a lift happened. */
  ck('relief, simplified, auto-fill OFF: no makeup source on any step, and the code safeties lift with the RCS losing what the PRT gains (within 5 %)',
     mkhOff === 0 && PSo.safLifts >= 1 && PSo.relief > 30 && PSo.dPrt > 30 && Math.abs(PSo.resid + PSo.dPrt) < 0.05 * PSo.dPrt,
     mkhOff + ' makeup steps; ' + PSo.safLifts + ' lift(s), ' + PSo.relief.toFixed(1) + ' kg relieved (tick-sampled), PRT +' + PSo.dPrt.toFixed(1) + ' kg, RCS mass less net CVCS ' + PSo.resid.toFixed(1) + ' kg');
  ck('relief, simplified, auto-fill OFF: the PORV lifts and the RCS loses what the PRT gains (within 5 %)',
     PPo.relief > 5 && PPo.dPrt > 5 && Math.abs(PPo.resid + PPo.dPrt) < 0.05 * PPo.dPrt,
     PPo.relief.toFixed(1) + ' kg relieved (tick-sampled), PRT +' + PPo.dPrt.toFixed(1) + ' kg, RCS mass less net CVCS ' + PPo.resid.toFixed(1) + ' kg');
  ck('relief, simplified, auto-fill OFF: the PRT gains mass (over 30 kg / 5 kg) and its pressure rises, both lifts',
     PSo.dPrt > 30 && PPo.dPrt > 5 && PSo.dPrtP > 0 && PPo.dPrtP > 0,
     'PRT +' + PSo.dPrt.toFixed(1) + ' / +' + PPo.dPrt.toFixed(1) + ' kg, +' + (PSo.dPrtP * 145.038).toFixed(2) + ' / +' + (PPo.dPrtP * 145.038).toFixed(2) + ' psi');
  /* PRIMARY AUTO-FILL (coordinator proposal 2026-12-16 on the owner's words: "Don't we want an auto fill
   * for the primary loop that has an on off toggle?"): ON, the automatic level controller moves charging
   * through the heater ride; OFF, charging stands still at the balance it was given. */
  ck('auto-fill ON: the automatic pressurizer level control moves charging through the lift (demand range > 1 % of rating)',
     PS.dMax - PS.dMin > 0.01, 'demand ' + (100 * PS.dMin).toFixed(2) + '-' + (100 * PS.dMax).toFixed(2) + ' %');
  ck('auto-fill OFF: the level controller is held off — charging demand constant through both lifts',
     PSo.dMax - PSo.dMin === 0 && PPo.dMax - PPo.dMin === 0,
     'demand ' + (100 * PSo.dMin).toFixed(3) + '-' + (100 * PSo.dMax).toFixed(3) + ' % / ' + (100 * PPo.dMin).toFixed(3) + '-' + (100 * PPo.dMax).toFixed(3) + ' %');
  /* the toggle's doors: default ON, the full PWR refuses by name, a save carries OFF, an old save loads ON */
  var eS = RD.pwr2.engine.createEngine({ simplified: true }), eF = RD.pwr2.engine.createEngine({}), refF = null;
  try { RD.pwr2.engine.command(eF, 'primary_auto_fill', true); } catch (err) { refF = String(err.message || err); }
  ck('auto-fill switch: ON at construction on the simplified plant, false on the full PWR, which REFUSES the command by name',
     eS.primary_auto_fill === true && eF.primary_auto_fill === false && /REFUSED/.test(refF || ''),
     'simplified ' + eS.primary_auto_fill + ', full ' + eF.primary_auto_fill + ', refusal ' + (refF ? 'thrown' : 'none'));
  RD.pwr2.cvcs.stepCVCS = function (cv, sys, dt) { var r = cv0.apply(this, arguments); CVL = r; return r; };
  var svT = boot(true), tT = svT.simTime; while (svT.simTime - tT < 30) svT.tick();
  var netOn = CVL.net_kgs;
  svT.handleCommand({ action: 'set_primary_auto_fill', on: false }); svT.tick();
  var netOff = CVL.net_kgs, cvAutoOff = svT.assembleSnapshot().control_state.cvcs_auto, dOff = svT.engine.eng.cv.chargingDemand;
  svT.handleCommand({ action: 'set_cvcs_auto', active: true }); tT = svT.simTime; while (svT.simTime - tT < 60) svT.tick();
  var dAfter = svT.engine.eng.cv.chargingDemand;
  RD.pwr2.cvcs.stepCVCS = cv0;
  ck('auto-fill OFF: charging plus seal injection balances letdown at the switch (net under 0.005 kg/s; ON was ' + netOn.toFixed(3) + ' kg/s)',
     Math.abs(netOff) < 0.005 && Math.abs(netOn) > 0.01, 'net ' + netOff.toFixed(5) + ' kg/s after, ' + netOn.toFixed(4) + ' before');
  ck('auto-fill OFF: the panel reads MANUAL (cvcs_auto false) and an AUTO request moves nothing (60 s)',
     cvAutoOff === false && dAfter === dOff, 'cvcs_auto ' + cvAutoOff + ', demand ' + (100 * dOff).toFixed(4) + ' -> ' + (100 * dAfter).toFixed(4) + ' %');
  /* critic M1 (round 2): OFF keeps the AUTOMATIC letdown isolation on low pressurizer level (the 17 % cut,
   * WTSM §4.1.3.1 as cited in pwr2_engine) — a real interlock, declared, not part of the auto-fill. Drain
   * the pressurizer through the PORV with auto-fill OFF; letdown must shut itself. */
  var svI = boot(true), eI = svI.engine.eng, tI = svI.simTime;
  svI.handleCommand({ action: 'set_primary_auto_fill', on: false }); svI.handleCommand({ action: 'open_porv_manual' });
  while (svI.simTime - tI < 900 && !eI.cv.letdownIsolated) svI.tick();
  var isoT = svI.simTime - tI; tI = svI.simTime; while (svI.simTime - tI < 10) svI.tick();
  var siI = svI.assembleSnapshot().instruments;
  ck('auto-fill OFF: letdown still isolates itself on low pressurizer level (PORV held open; within 900 s)',
     eI.cv.letdownIsolated === true && eI.primary_auto_fill === false && siI.letdown_flow < 1e-3,
     'isolated ' + eI.cv.letdownIsolated + ' at ' + isoT.toFixed(0) + ' s, level ' + siI.pzr_level.toFixed(1) + ' %, letdown flow ' + siI.letdown_flow.toExponential(1));
  var csOff = svT.assembleSnapshot().control_state.primary_auto_fill, sav = svT.engine.saveState();
  var svL = boot(true); svL.tick(); svL.engine.loadState(JSON.parse(JSON.stringify(sav)));
  var loadedOff = svL.engine.eng.primary_auto_fill;
  var old = JSON.parse(JSON.stringify(sav)); delete old.state.scalars.primary_auto_fill;
  svL.engine.loadState(old); var oldOn = svL.engine.eng.primary_auto_fill;
  var svF = boot(false); svF.tick(); var oldF = svF.engine.saveState(); delete oldF.state.scalars.primary_auto_fill;
  svF.engine.loadState(oldF);
  ck('auto-fill switch: the service sets OFF (control_state reads it), a save carries OFF, an old save loads ON (simplified) / false (full PWR)',
     csOff === false && loadedOff === false && oldOn === true && svF.engine.eng.primary_auto_fill === false,
     'control_state ' + csOff + ', loaded ' + loadedOff + ', old simplified save ' + oldOn + ', old full save ' + svF.engine.eng.primary_auto_fill);
  ck('relief, simplified: RCS pressure capped by the code safeties at or below 2,500 psig (17.34 MPa)',
     PS.pk > 2400 && PS.pk <= 2500, 'peak ' + PS.pk.toFixed(1) + ' psig');
  ck('relief, shipped: the PORV still fills the PRT and the RCS loses the same mass',
     PF.relief > 5 && PF.dPrt > 0.9 * PF.relief && Math.abs(PF.resid + PF.relief) < 0.1 * PF.relief,
     PF.relief.toFixed(1) + ' kg relieved, PRT +' + PF.dPrt.toFixed(1) + ' kg, RCS mass less net CVCS ' + PF.resid.toFixed(1) + ' kg');
})();

if (quiet) process.exit(nFail > 0 ? 2 : 0);   /* 2 = a check failed; a crash exits 1 and is NOT a catch */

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
      ck('mutation caught: ' + MUTATIONS[i][0], code === 2, 'child exit ' + code + (code === 3 ? ' (anchor missing)' : ''));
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
