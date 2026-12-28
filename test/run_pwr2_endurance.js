/* run_pwr2_endurance.js — LONG RIDES: the acceptance windows the #510 review proved missing.
 *
 * THE CLASS THIS RUNNER EXISTS FOR (owner directive, 2026-08-23: "Let's fix your acceptance
 * windows first."): every #510 high finding shipped under a green gate whose ride ended
 * before the failure began — the Mode 4 "HOLDS" check sampled the first 6 % of a monotone
 * 75-minute transient, the ATWS check rode 10 s of a divergence that starts at ~110 s, and
 * the settled-IC checks asserted POSITION bands where the honest claim is EQUILIBRIUM. This
 * runner rides past the horizons and asserts DERIVATIVES:
 *
 *   settled  =  the state's rates of change are ~zero over the ride's LAST window,
 *               not that a sampled value sits inside a band fitted to the first minutes.
 *
 * STRICT EXPECTED-FAILS (the run_meltdown convention, symmetric): every #510 defect this
 * runner can see is listed in XFAIL with its finding id. A check in that set that FAILS
 * counts as expected (the runner stays green); one that PASSES reds the runner with
 * "UNEXPECTED PASS — the fix landed, promote the xfail". So the fix batch cannot land
 * without acknowledging each flip, and the checks themselves are BORN FAILING — measured
 * red by the #510 review before they were written, which is stronger proof they can fail
 * than any injection self-test. (No mutation self-test here: each mutation would re-ride
 * hours of sim, and the live reds already prove the sensing.)
 *
 * Run: node test/run_pwr2_endurance.js          (~11 min alone; parallel-safe in run_all)
 */
'use strict';
var path = require('path');
var E = path.join(__dirname, '..', 'engines', 'pwr2');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_sources',
 'pwr2_kinetics', 'pwr2_fuel', 'pwr2_reactor', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief',
 'pwr2_dumpctl', 'pwr2_condenser', 'pwr2_feedwater', 'pwr2_afw', 'pwr2_cvcs', 'pwr2_eccs',
 'pwr2_rhr', 'pwr2_pressurizer', 'pwr2_break', 'pwr2_containment', 'pwr2_damage',
 'pwr2_protection', 'pwr2_instruments', 'pwr2_true_state', 'pwr2_engine'
].forEach(function (f) { require(path.join(E, f + '.js')); });

var EN = globalThis.RD.pwr2.engine;
var DT = 0.02;

/* ---- THE EXPECTED-FAIL SET — one entry per #510 finding this runner sees ----------------- */
var XFAIL = {
  /* H-1 + H-2 PROMOTED (#510 batch 1, 2026-08-23): the dry-SG wet-fraction collapse +
   * outflow-limited ledger, the RHR low-pressure letdown path, the signed sgDuty and the
   * surge-line energy conservation — the four checks now run as ordinary PASSes above.
   * H-4/H-5/H-6/M-6 PROMOTED (#510 batch 2, 2026-08-24): the electrical completion sweep —
   * aux spray and the RHR pumps carry the vital-bus wire, the shed latch edges on each
   * actuating signal independently, and a dead condenser trips the turbine (sourced,
   * Ginna UFSAR ch.10 §10.1.3.1).
   * H-7 PROMOTED (#510 batch 3, 2026-08-24): the torque class rises toward the breakdown
   * class near synchronous speed — a cold start pulls in at 24.1 s instead of stalling.
   * EVERY #510 ENDURANCE DEFECT IS NOW FIXED — the map stays for the next born-failing
   * entry; strictness is unchanged (an entry that PASSES still reds until promoted). */
};

var rec = [], nPass = 0, nXfail = 0, nFail = 0, nUnexpected = 0;
function ck(id, name, cond, note) {
  var ok = !!cond, xf = XFAIL[id];
  var verdict;
  if (ok && !xf) { verdict = 'PASS'; nPass++; }
  else if (!ok && xf) { verdict = 'XFAIL'; nXfail++; }
  else if (!ok && !xf) { verdict = 'FAIL'; nFail++; }
  else { verdict = 'UNEXPECTED PASS'; nUnexpected++; }
  rec.push({ id: id, verdict: verdict });
  console.log('  ' + (verdict === 'PASS' ? 'PASS ' :
                      verdict === 'XFAIL' ? 'XFAIL' :
                      verdict === 'FAIL' ? 'FAIL ' : 'UNEXPECTED PASS') +
    '  ' + name + (note ? '  -- ' + note : '') +
    (verdict === 'XFAIL' ? '\n         [expected: ' + xf + ']' : '') +
    (verdict === 'UNEXPECTED PASS'
      ? '\n         [the fix for this landed — PROMOTE the xfail: ' + xf + ']' : ''));
}
function head(s) { console.log('\n' + s); }

/* ride(eng, secs, sample) — steps the plant, sampling ts every `every` sim-seconds into a
 * trace the equilibrium law reads. Returns the last ts. */
function ride(eng, secs, trace, every) {
  var ts = null, next = 0;
  for (var t = 0; t < secs; t += DT) {
    ts = EN.step(eng, DT);
    if (trace && t >= next) {
      trace.push({ t: t, tavg: ts.tavg_c, P: ts.pressure_mpa, lvl: ts.pzr_level_pct,
                   pwr: ts.power_pct, M: eng.sys.M_total });
      next += (every || 30);
    }
  }
  return ts;
}

/* THE EQUILIBRIUM LAW: rates over the ride's LAST window plus POSITION against the boot
 * point. THE BANDS' PROVENANCE (2-hour HFP probe, 2026-08-23, five 10-min windows):
 * dTavg −1.0/+2.3/+0.3/−0.6/+0.5 degF/hr, dP −9.5/+17.1/−6.9/−1.2/+9.6 psi/hr, dLvl
 * −2.0/+0.9/−3.9/−1.2/+1.7 %/hr — the rates OSCILLATE IN SIGN about zero (a bounded
 * wander, net ~0 at 2 h: 2237.8 psia / 99.9 %), so the rate bands sit at that measured
 * wander floor, NOT fitted to a failure (the first draft's 2 %/hr level band was tighter
 * than the plant's own noise and reddened on wander phase). What the rate band then
 * excludes — a sustained drift smaller than the wander — is caught by the POSITION
 * clauses instead: a monotone walk cannot stay inside +/-10 level points, +/-60 psi and
 * +/-2.5 degC of the boot point for a 30-minute ride. H-2's 54 %/hr fill reds on the
 * rate band alone in any phase. */
/* RATE = the LEAST-SQUARES slope over every sample in the window, not the endpoint pair
 * (#510 batch 1). The endpoint estimator read a LIMIT CYCLE's phase as drift: the fixed
 * Mode 4 preset holds a flat ~361 psia mean under ~10-min heater cycling of +/-5 psi, and
 * two endpoints caught high-then-low read it as -39 psi/hr. A slope over all 30 samples
 * measures the same law with the cycle averaged out — and every HEAD defect stays red on
 * it: the 54 %/hr fill is monotone (slope = endpoint rate), and the pegged-at-the-wall
 * endings that read rate ~0 were always caught by the POSITION clauses, unchanged here. */
function lsSlopePerHr(w, get) {
  var n = w.length, st = 0, sy = 0, stt = 0, sty = 0;
  for (var i = 0; i < n; i++) {
    var t = w[i].t / 3600, y = get(w[i]);
    st += t; sy += y; stt += t * t; sty += t * y;
  }
  var d = n * stt - st * st;
  return d === 0 ? 0 : (n * sty - st * sy) / d;
}
function ratesPerHr(trace, windowS) {
  var tEnd = trace[trace.length - 1].t, t0 = tEnd - windowS;
  var w = trace.filter(function (s) { return s.t >= t0; });
  if (w.length < 2) w = trace.slice(-2);
  return { dTavg: lsSlopePerHr(w, function (s) { return s.tavg; }),           /* degC/hr */
           dP_psi: lsSlopePerHr(w, function (s) { return s.P; }) * 145.038,   /* psi/hr  */
           dLvl: lsSlopePerHr(w, function (s) { return s.lvl; }) };           /* %/hr    */
}
function settled(trace, windowS) {
  var r = ratesPerHr(trace, windowS);
  var boot = trace.filter(function (s) { return s.t >= 55 && s.t <= 95; })[0] || trace[0];
  var end = trace[trace.length - 1];
  return {
    r: r,
    rateOk: Math.abs(r.dTavg) < 3.0 && Math.abs(r.dP_psi) < 30 && Math.abs(r.dLvl) < 6.0,
    posOk: Math.abs(end.tavg - boot.tavg) < 2.5 &&
           Math.abs(end.P - boot.P) * 145.038 < 60 &&
           Math.abs(end.lvl - boot.lvl) < 10,
    note: 'dTavg ' + (r.dTavg * 9 / 5).toFixed(2) + ' degF/hr, dP ' + r.dP_psi.toFixed(1) +
          ' psi/hr, dLvl ' + r.dLvl.toFixed(2) + ' %/hr; pos drift ' +
          ((end.tavg - boot.tavg) * 9 / 5).toFixed(1) + ' degF / ' +
          ((end.P - boot.P) * 145.038).toFixed(0) + ' psi / ' +
          (end.lvl - boot.lvl).toFixed(1) + ' lvl-pts'
  };
}

console.log('\nPWR2 — ENDURANCE: the long windows (#510). XFAIL = a tracked #510 defect;');
console.log('an UNEXPECTED PASS means a fix landed and its xfail must be promoted.\n');

/* ================= 1. EVERY IC, RIDDEN LONG, SETTLEDNESS AS DERIVATIVES ================= */
head('THE ICs, 30 sim-min each (Mode 4: 90 min — past its #510 failure horizon at ~75)');

[['hot_full_power', 1800], ['50_percent', 1800], ['hot_zero_power', 1800]].forEach(function (icd) {
  var name = icd[0], secs = icd[1];
  var eng = EN.createEngine({ initial_state: name });
  var trace = [];
  var ts = ride(eng, secs, trace, 30);
  var s = settled(trace, 900);
  ck('ic-' + name + '-clean', name + ': no trip, no SI, never beyond-model across ' +
     (secs / 60) + ' min',
     ts.scrammed === false && eng.pt.si === false && !eng.sys.beyond_model && !eng._dead,
     'pwr ' + ts.power_pct.toFixed(2) + ' %');
  ck('ic-' + name + '-settled', name + ': SETTLED — rates at the measured wander floor ' +
     'over the last 15 min AND position held against the boot point',
     s.rateOk && s.posOk, s.note);
});

(function () {
  var eng = EN.createEngine({ initial_state: 'hot_shutdown' });
  var trace = [];
  var ts = ride(eng, 5400, trace, 30);
  /* WINDOW = HALF THE RIDE, the same fraction the hot ICs use (900 of 1800 s). The fixed
   * Mode 4 hold is a heater LIMIT CYCLE — ~±5 psi at a ~10-min period about a flat mean —
   * and a 15-min window reads one arc of it as a rate (measured −34 psi/hr on a plant whose
   * 90-min position drift is −10 psi). 45 min averages the cycle; the bands are unchanged,
   * and the HEAD defect never reaches this check (it reds on the inventory check above, and
   * its pegged-at-the-wall ending was always the POSITION clauses' catch). */
  var s = settled(trace, 2700);
  ck('mode4-untouched-holds-inventory',
     'hot_shutdown: 90 min untouched holds level < 60 % and pressure > 200 psia',
     ts.pzr_level_pct < 60 && ts.pressure_mpa * 145.038 > 200 && !eng.sys.beyond_model,
     'level ' + ts.pzr_level_pct.toFixed(1) + ' %, P ' +
     (ts.pressure_mpa * 145.038).toFixed(1) + ' psia at 90 min');
  ck('mode4-settled-derivatives',
     'hot_shutdown: SETTLED — the same rate-plus-position law as the hot ICs',
     s.rateOk && s.posOk, s.note);
})();

(function () {
  /* MODE 5 (#524, 2026-08-31) — the fifth IC, same acceptance law as Mode 4 one step
   * colder. Measured before this check was written: 90 min untouched holds Mode 5 at
   * +1.0 degC total, level flat at 25 %, final-45-min rates 0.79 degF/hr / 2.1 psi/hr /
   * 0.11 %/hr — the charging-exchange class, and NO fill-solid (the RHR low-pressure
   * letdown path closes the inventory loop here exactly as it does at Mode 4). */
  var eng = EN.createEngine({ initial_state: 'cold_shutdown' });
  var trace = [];
  var ts = ride(eng, 5400, trace, 30);
  var s = settled(trace, 2700);
  ck('mode5-untouched-holds',
     'cold_shutdown: 90 min untouched stays Mode 5 — level < 60 %, pressure > 200 psia, ' +
     'Tavg under the 93.3 degC boundary, never held',
     ts.pzr_level_pct < 60 && ts.pressure_mpa * 145.038 > 200 &&
     ts.tavg_c < 93.3 && ts.plant_mode === 5 && !eng.sys.beyond_model,
     'level ' + ts.pzr_level_pct.toFixed(1) + ' %, P ' +
     (ts.pressure_mpa * 145.038).toFixed(1) + ' psia, Tavg ' + ts.tavg_c.toFixed(1) +
     ' degC at 90 min');
  ck('mode5-settled-derivatives',
     'cold_shutdown: SETTLED — the same rate-plus-position law as the other ICs',
     s.rateOk && s.posOk, s.note);
})();

(function () {
  /* MODE 5 IS REACHED BY OPERATING, not only by loading (#524) — the integration claim the
   * floor extension exists for: the RHR heat exchanger pulls the WHOLE coupled plant (SG
   * attached, secondary FOLLOWING the primary below the old 211 degF wall instead of pouring
   * §74's ~61 MW of false heat back) across the Mode 5 boundary. Measured before writing:
   * hx 0.15 took Mode 4 to Mode 5 in 0.56 plant-h (0.20 since #864). The HX split here is the operator's
   * rate lever — this split overshoots the 100 degF/hr administrative limit (worst 1-min −159, measured at the same duty),
   * which is the checklist's business, not this physics check's. */
  var eng = EN.createEngine({ initial_state: 'hot_shutdown' });
  eng.rh.hx_fraction = 0.22;   /* 0.20 until #863 gave this preset 215 kW of decay heat: 0.02 more carries it, the same net cooling. */   /* 0.15 until #864 re-sized the exchanger to 0.737x: the same duty. At 0.15 only the time cap failed (Mode 5 at 45.5 min against 45) */
  var ts = null, m5at = null, t = 0;
  for (var i = 0; i < 135000 && m5at === null; i++) {           /* up to 45 plant-min */
    ts = EN.step(eng, DT); t += DT;
    if (ts.plant_mode === 5) m5at = t;
  }
  var sgTsec = globalThis.RD.pwr2.water.T_sat(eng.sg.P);
  ck('mode5-reached-by-cooldown',
     'hot_shutdown driven through the RHR HX crosses into Mode 5 on integrated physics, ' +
     'with the SG secondary tracking BELOW the retired 99.6 degC floor',
     m5at !== null && ts.plant_mode === 5 && sgTsec < 99.0 && !eng.sys.beyond_model,
     (m5at === null ? 'never reached in 45 min' : 'Mode 5 at ' + (m5at / 60).toFixed(1) +
      ' plant-min') + ', SG T_sec ' + sgTsec.toFixed(1) + ' degC (' +
     (sgTsec * 9 / 5 + 32).toFixed(1) + ' degF)');
})();

/* ================= 2. THE #510 WEDGES, RIDDEN PAST THEIR HORIZONS ======================= */
head('THE WEDGES  [each ride extends past where the old gate stopped]');

(function () {  /* H-1a: loss_of_feedwater + ATWS — the old check stopped at 10 s */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'scram_block', true);
  EN.command(eng, 'feed_pump_a', false); EN.command(eng, 'feed_pump_b', false);
  var ts = null, maxPwr = 0;
  for (var t = 0; t < 300; t += DT) {
    ts = EN.step(eng, DT);
    if (ts.power_pct > maxPwr) maxPwr = ts.power_pct;
  }
  ck('atws-lofw-stays-representable',
     'ATWS + loss of feed, 300 s: the plant stays REPRESENTABLE — power < 150 %, never ' +
     'beyond-model (a silently frozen plant is the worst verdict)',
     maxPwr < 150 && !eng.sys.beyond_model && !eng._dead,
     'max power ' + maxPwr.toFixed(1) + ' %, beyond_model ' + !!eng.sys.beyond_model +
     (eng._deadWhy ? ' (' + eng._deadWhy.slice(0, 60) + ')' : ''));
})();

(function () {  /* H-1b: SBO + ATWS — the stable false equilibrium */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'scram_block', true);
  EN.command(eng, 'station_blackout', true);
  var ts = ride(eng, 400);
  var tcold = ts.tcold_c !== undefined ? ts.tcold_c : NaN;
  ck('atws-sbo-no-false-equilibrium',
     'ATWS + blackout, 400 s: no false equilibrium — power < 150 % and the cold leg ' +
     'stays above 200 degF (a 46 degF leg at pressure is not a plant)',
     ts.power_pct < 150 && (isNaN(tcold) || tcold * 9 / 5 + 32 > 200),
     'power ' + ts.power_pct.toFixed(1) + ' %, cold leg ' +
     (isNaN(tcold) ? '?' : (tcold * 9 / 5 + 32).toFixed(1)) + ' degF');
})();

(function () {  /* #515 Build 3: the severity-1 LOCA with the ECCS answering — 30 min */
  /* BORN FAILING (2026-08-26): on the unfixed kinetics this ride died at 160.4 s — power
   * 3.3e6 %, rho +1,239 pcm — when injection boron (2,500 ppm RWST water in a drained loop)
   * flipped the density terms positive; the 40 cm2 ride died at 79.9 s on the two-phase
   * reference alone. Landed as PASS in the same build, the pre-fix red recorded here. */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'break_open', { area_m2: 0.002, node: 'cold_leg' });
  var ts = null, maxRho = -1e9, maxPwr = 0, scr = false, tLatch = null, maxSH = 0;
  for (var t = 0; t < 1800; t += DT) {
    ts = EN.step(eng, DT);
    if (ts.core_superheat_c > maxSH) maxSH = ts.core_superheat_c;      /* #517 */
    if (eng._dead) break;
    if (tLatch === null && eng.sys.beyond_model) tLatch = t;
    if (ts.scrammed) scr = true;
    if (scr && t > 60 && ts.reactivity_pcm > maxRho) maxRho = ts.reactivity_pcm;
    if (scr && t > 60 && ts.power_pct > maxPwr) maxPwr = ts.power_pct;
  }
  /* MEASURED after the fix (2026-08-26): the kinetics never goes positive (max rho -1,411 pcm at
   * 5 s, then -16,000..-30,000 through the blowdown) — but the core's INNER guard latches at
   * 161.1 s (322 psia, quality 0.74, 100 % void, boron 2,393 ppm): the thermodynamic event the
   * kinetics death was riding. That is a HELD plant (the #487/#499 contract), pre-existing and
   * now visible; it is REPORTED here and filed, not asserted away — this ride's claim is the
   * reactivity chain's. */
  /* #517 — THE NEGATIVE CONTROL FOR THE SUPERHEAT WING, and it belongs here because this is the
   * only place the ride runs through the FACADE with injection answering. The wing was built on
   * the ruling that a voided core should be able to express superheat; it is INERT on this ride,
   * and that was measured BEFORE it was built (core quality 0.84-0.88 at the latch, never out of
   * the dome). Engine-direct with no ECCS the identical 0.002 m2 break reaches 138 degC of
   * superheat (run_pwr2_coredamage) — so injection is what holds this core two-phase, and the
   * contrast is the finding. If someone later tunes the superheat factor until THIS ride moves,
   * this check reds: that would be fitting a mechanism to a suite (Hard Rule 10). */
  ck('loca-sev1-eccs-superheat-inert',
     'the severity-1 LOCA with injection stays essentially IN THE DOME — the #517 superheat wing ' +
     'is inert here by measurement, not by hope (engine-direct without ECCS the same break ' +
     'reaches 138 degC)',
     /* BAND RE-MEASURED (#518, a DECLARED REFIT). 40 was fitted to a ride that FROZE at 161 s;
      * with the ring sub-stepped the same ride runs its full 1,800 s — 11x longer to superheat
      * in — and reads 46.0 degC. The claim is unchanged and so is its evidence: this core stays
      * essentially two-phase (the superheat factor is 0.954 here, a 4.6 % effect) against 138
      * degC engine-direct with no injection. Validated on the OLD behaviour too: the pre-#518
      * ride measured 18.6 degC and passes this band as well, so the check is not refitted to the
      * change — it is the same claim with the frozen horizon taken out of it. */
     maxSH < 70,
     'max core superheat ' + maxSH.toFixed(1) + ' degC (was 18.6 when this ride froze at 161 s; ' +
     '138 engine-direct without injection); the freeze on this ride was NOT a property-range ' +
     'event — it was the #518 transport instability, now fixed');

  ck('loca-sev1-eccs-30min',
     'a severity-1 LOCA with the ECCS answering, 30 min: no kinetics death — scrammed, the fuel ' +
     'finite, reactivity never positive after the scram (the void term flipped positive on ' +
     'injection boron and killed it at 160 s before #515 Build 3); the inner-guard latch is reported',
     !eng._dead && scr && maxRho <= 0 && isFinite(ts.fuel_temp_c),
     'dead ' + !!eng._dead + (eng._deadWhy ? ' (' + eng._deadWhy.slice(0, 50) + ')' : '') +
     ', max rho after scram ' + (maxRho === -1e9 ? '?' : maxRho.toFixed(0)) + ' pcm, max power ' +
     maxPwr.toFixed(2) + ' %, boron ' + ts.boron_ppm.toFixed(0) + ' ppm, void ' +
     (ts.core_void_fraction * 100).toFixed(0) + ' %; inner guard latched ' +
     (tLatch === null ? 'never' : 'at ' + tLatch.toFixed(1) + ' s (held, reported)'));
})();

(function () {  /* #582: the SMALL-BREAK PLATEAU — CA-20b's mechanism claims, re-derived on PWR2.
   * The retired engine drove the primary 266 psi BELOW its own heat sink and then drained the
   * secondary through the tubes to 202 psi (#451); CA-20b pinned that as a strict expected-fail
   * until the engine swap made it a gate on code no public build runs (owner ruling 2026-08-28:
   * retire it deliberately, build the PWR2 gate it never had). MEASURED here first (2026-08-29,
   * Hard Rule 12): on a 5 cm2 unmitigated cold-leg break the primary RIDES its heat sink — the
   * worst departure below the SG after the trip transient is -31.6 psi at 701 s, the late-ride
   * coupling is within ~10 psi, and the SG's inventory never falls below its initial 12,796 kg
   * (it ENDS at 17,117 kg with AFW throttled to 1/3). The bands below carry those numbers with
   * margin; the MECHANISM asserted is the same two legs CA-20b carried. */
  /* ⚠ LEG A IS A DWELL, NOT AN EXTREMUM (owner ruling, 2026-09-22: "Re-express as a dwell, and
   * file the physics" — taken over widening the band and over leaving it red). #588's
   * primary-side film term (flow- and void-scaled tube-side h) took the worst single excursion
   * from -25.7 psi to -156.0 psi, and a single extremum over a 1,680 s graded ride is the
   * `h.range()` trap: it spans the whole run and cannot tell a SUSTAINED loss of the heat sink
   * from a transient dip. MEASURED on this ride (2026-09-22, Hard Rule 12): the excursion is
   * INTERMITTENT — 25.20 s cumulative below the band, in one 25.02 s episode at 669.6-694.9 s,
   * the window where the core is ~98 % void and loop flow is at its minimum, and the LATE-RIDE
   * plateau is TIGHTER with the term than without it (from 900 s on the gap holds within ~1 psi,
   * against -2 to -8.7 psi severed). Both halves moved (at 600 s P_rcs 742.5 -> 733.6, P_sg
   * 747.7 -> 756.0), so this is not the reference alone (#508).
   *
   * HOW 60 s WAS CHOSEN — the plant's own dwell wander, NOT a fit above the observed value
   * (#524/#543: a threshold set just above the measurement is a fixture on a cliff). The dwell
   * statistic was re-measured across the perturbation class `tools/perturb_sweep.js` uses and
   * the fixture's own free parameter: break area 4.5 cm2 -> 23.00 s, 5.0 -> 25.20 s, 5.5 ->
   * 25.16 s; SG U x0.97 -> 27.28 s. 60 s sat at 2.2x the worst of it, until 2026-12-10.
   *
   * 60 -> 85 s, 2026-12-10 (PWR2_VALIDATION section 137.5). 60 was this file's own figure; the ruling fixed the
   * FORM. Accumulator water now reaches a dry downcomer, and the healthy ride moved. The whole table, from which 85 is
   * taken (between the worst healthy ride and the x0.2 break, 17 s over one and 19 s under the other):
   *   healthy   area 4.5 cm2 58.0 s, 5.0 63.8, 5.5 68.2; U x0.97 65.7
   *   broken    U x0.5 74.4 (passes), x0.35 83.2 (passes), x0.2 104.0 (REDS), x0.1 146.8, x0.05 156.1
   * BLIND SPOT, stated: a 65 % loss of steam-generator heat transfer reads 83 s and passes, as it did at 60.
   * COUNTING ONLY TIME THE ACCUMULATORS ARE SHUT DOES NOT WORK: x0.2 reads 0.0 s, and x0.05 only 44.7.
   *
   * WHAT IT CATCHES, by injection (sg.U scaled at the break -- the SG's ability to hold the primary, broken
   * directly): the table above; the 2026-09-22 numbers at 60 s were x0.5 31.1, x0.35 43.6, x0.2 105.1, x0.05 115.2.
   * The detection floor is a 65 to 80 % loss of steam-generator heat transfer, and that is DECLARED, not
   * hidden. (x0.01 -> 0.00 s: with the tubes effectively gone the SG never pulls the primary
   * down at all, so leg A's one-directional claim is not violated — leg B and the inventory
   * checks are what stand there.)
   *
   * VALIDATED ON THE OLD BEHAVIOUR TOO (Hard Rule 10): with the #588 film term severed
   * (flowFrac 1, voidFrac 0 => U_eff = sg.U, the pre-#588 expression to the bit) this ride reads
   * worst -25.7 psi and 0.00 s of dwell — the new form passes on BOTH plants and reds on the
   * broken mechanism, which is the only shape that is not a refit. */
  var eng = EN.createEngine({});
  ride(eng, 10);
  EN.command(eng, 'break_open', { area_m2: 0.0005, node: 'cold_leg' });
  var DWELL_MAX_S = 85;
  var ts = null, worstGap = 0, worstAt = 0, sgM0 = eng.sg.mass, minSgM = 1e18, held = false;
  var dwellS = 0, runNow = 0, runMax = 0, firstLow = null, lastLow = null;
  for (var t = 0; t < 1800; t += DT) {
    ts = EN.step(eng, DT);
    if (ts.model_held) { held = true; break; }
    if (eng.sg.mass < minSgM) minSgM = eng.sg.mass;
    var gap = (ts.pressure_mpa - eng.sg.P) * 145.038;
    if (t > 120) {
      if (gap < worstGap) { worstGap = gap; worstAt = t; }
      if (gap < -50.8) {
        dwellS += DT; runNow += DT;
        if (firstLow === null) firstLow = t;
        lastLow = t;
      } else {
        if (runNow > runMax) runMax = runNow;
        runNow = 0;
      }
    }
  }
  if (runNow > runMax) runMax = runNow;
  ck('loca-small-break-plateau-legA',
     'the small-break primary never falls a control band below its own heat sink FOR LONGER ' +
     'THAN A TRANSIENT — at most ' + DWELL_MAX_S + ' s cumulative outside the 0.35 MPa (50.8 psi) ' +
     'band over the graded ride, which is the mechanism CA-20b\'s leg A asserted (the retired ' +
     'engine sat 266 psi below for the whole plateau)',
     !held && dwellS <= DWELL_MAX_S,
     'dwell below the band ' + dwellS.toFixed(2) + ' s of ' + DWELL_MAX_S + ' allowed (longest ' +
     'single episode ' + runMax.toFixed(2) + ' s' +
     (firstLow === null ? '' : ', ' + firstLow.toFixed(1) + '-' + lastLow.toFixed(1) + ' s') +
     '); worst (P_rcs - P_sg) after 120 s ' + worstGap.toFixed(1) + ' psi at ' +
     worstAt.toFixed(1) + ' s (23-27 s healthy before 2026-12-10; 58-68 s since; -25.7 psi / 0.00 s with the #588 film ' +
     'term severed; 104 s at a 5x SG-U loss)');
  ck('loca-small-break-plateau-legB',
     'the heat sink is still a heat sink: the secondary is NOT drained through the tubes ' +
     '(CA-20b leg B — the retired engine pulled the SG to 202 psi through the 5 % reverse path)',
     minSgM > 0.9 * sgM0,
     'SG inventory min ' + minSgM.toFixed(0) + ' kg of ' + sgM0.toFixed(0) + ' initial (' +
     (100 * minSgM / sgM0).toFixed(1) + ' %), final ' + eng.sg.mass.toFixed(0) + ' kg, AFW ' +
     (ts.afw_flow_normalized === undefined ? '?' : ts.afw_flow_normalized.toFixed(2)) +
     ' of rated');
})();

(function () {  /* H-4 + H-5: the un-carried blackout wires, one dead-plant ride */
  var eng = EN.createEngine({ initial_state: 'hot_shutdown' });
  EN.step(eng, DT);
  EN.command(eng, 'rhr_hx', 1.0);
  EN.command(eng, 'station_blackout', true);
  EN.command(eng, 'pzr_spray_manual', 1.0);
  var ts = ride(eng, 60);
  ck('blackout-kills-aux-spray',
     'a full blackout with the coolant pump stopped leaves no spray at all (#973)',
     eng._pzr.spray_frac === 0,
     'delivered ' + eng._pzr.spray_frac + ' with ac_available ' +
     ts.ac_available);
  var kJ0 = eng.rh.removed_kJ;
  ride(eng, 10);
  /* THE EFFECT, not a state flag (#510 M-10 re-target: rhr_active is the VALVE now, the
   * contract's own semantics, so it stays true through a blackout with the suction open —
   * the ledger is the honest observable). The first form of this check read a
   * field the contract does not publish (`rhr_flow_normalized`), so `undefined || 0`
   * passed it VACUOUSLY over 26.6 MMBtu/hr of unpowered cooling: the hollow-check class
   * this runner exists to kill, caught by its own strict convention on the first run. */
  ck('blackout-kills-rhr',
     'a full blackout kills the RHR pumps (WTSM 5.7.5: all DHR systems except the TDAFW) — ' +
     'an aligned, HX-open system removes ZERO heat unpowered (the removed-energy ledger ' +
     'stands still; the suction valve honestly stays open)',
     eng.rh.valve_open === true && eng.rh.removed_kJ === kJ0,
     'removed ' + (eng.rh.removed_kJ - kJ0).toFixed(1) + ' kJ over 10 s of blackout, valve ' +
     (eng.rh.valve_open ? 'OPEN' : 'shut'));
})();

(function () {  /* H-6: the shed-order hole — SI, recover, re-load, then LOOP.
  * FIXTURE PRECONDITIONS ARE ASSERTED (first-run lesson): the level must have RECOVERED
  * above the 20 % restore point and the re-load must be DELIVERING before the LOOP
  * arrives, or the 17 % low-level cut stands in for the latch and the check passes
  * vacuously — which is exactly what the first fixture did (5e-4 break, 120 s recovery). */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'break_open', { area_m2: 2e-4, node: 'cold_leg' });
  var ts = null;
  for (var t = 0; t < 180 && !(eng.pt.si); t += DT) ts = EN.step(eng, DT);
  EN.command(eng, 'break_close', true);
  /* SI keeps injecting (latched) — ride until level recovers past the restore point.
   * THE SHRINK COMES FIRST (#800): the post-trip shrink takes level through the 17 % cut
   * inside the next minute, so a recovery wait run at break-close exits at once (it did, on
   * every build: loop 0.0 s) and the cut then lands on the re-load. It was masked while the
   * containment SI latched on noise at 23.5 s; with the 2.0 s hold the break runs to 31.5 s,
   * the shrink bottoms below the cut, and the precondition below caught it. Settle, THEN wait
   * (measured: the wait now does 75 s of work). */
  ride(eng, 60);
  for (t = 0; t < 900 && (eng.pz.lowLevelCut || eng.pz.emptied); t += DT) ts = EN.step(eng, DT);
  EN.command(eng, 'pzr_heaters_manual', 1.0);   /* the operator re-load, latch cleared */
  ts = ride(eng, 10);
  var pre = { lowCut: eng.pz.lowLevelCut, kW: (eng._pzr.heater_kW) || 0 };
  ck('shed-fixture-preconditions',
     'fixture: SI standing, level recovered (no low-level cut), the re-load DELIVERING — ' +
     'the vacuity doors are shut before the claim is made',
     eng.pt.si === true && pre.lowCut === false && pre.kW > 100,
     'si ' + eng.pt.si + ', lowLevelCut ' + pre.lowCut + ', heater_kW ' + pre.kW.toFixed(1));
  EN.command(eng, 'offsite_power', false);      /* the SECOND signal */
  ts = ride(eng, 10);
  ck('shed-latches-on-loop-after-si',
     'a LOOP arriving AFTER an SI (heaters re-loaded between) SHEDS the banks — two ' +
     'independent actuating signals, not one OR\'d edge',
     eng.pz.heatersShed === true && ((eng._pzr.heater_kW) || 0) === 0,
     'shed ' + eng.pz.heatersShed + ', heater_kW ' + ((eng._pzr.heater_kW) || 0).toFixed(1));
})();

(function () {  /* H-7: the cold start's speed — the sources-gate fixture sat where 1.5x cannot bind */
  var eng = EN.createEngine({ initial_state: 'hot_shutdown' });
  EN.step(eng, DT);
  EN.command(eng, 'rcp_start', true);
  ride(eng, 60);
  var frac = eng.sys.omega / (1185 * 2 * Math.PI / 60);
  ck('rcp-start-reaches-rated-cold',
     'an RCP start in COLD dense water reaches rated speed within 60 s (the claim §73 ' +
     'makes; the hot fixture could not bind the 1.5x torque margin)',
     frac >= 0.99, (frac * 100).toFixed(2) + ' % of rated at +60 s');
})();

(function () {  /* M-6: the vacuum row must reach the turbine eventually */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'cw_pumps', false);
  var ts = ride(eng, 300);
  ck('vacuum-loss-reaches-the-turbine',
     'a dead condenser reaches the TURBINE within 300 s — output falls or the unit trips ' +
     '(100.0000 MWe at zero vacuum is a lamp with no plant behind it)',
     ts.mwe_output < 95 || eng.tb.tripped === true || ts.scrammed === true,
     'mwe ' + ts.mwe_output.toFixed(4) + ', turbine tripped ' + eng.tb.tripped);
})();

/* ================= 3. LONG-CASUALTY SANITY (windows that already pass, kept honest) ===== */
head('LONG CASUALTIES  [green today — the window is the point]');

(function () {  /* the wave-4 LOOP, ridden 30 min UNATTENDED. NOT an equilibrium claim —
  * both AFW pumps stay latched (nothing auto-secures them) and decay heat declines, so
  * the honest unattended shape is a slow AFW overcooling. The claim is BOUNDEDNESS: no
  * wedge, cooldown inside the 100 degF/hr limit class, the SG wet but not runaway.
  * First-run measurement: −69.3 degF/hr at 30 min, SG frac 1.74 and rising — an
  * equilibrium band here would be a band fitted against physics that is not settling. */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'offsite_power', false);
  var trace = [];
  var ts = ride(eng, 1800, trace, 30);
  var r = ratesPerHr(trace, 600);
  ck('loop-30min-bounded',
     'a LOOP ridden 30 min UNATTENDED stays bounded: no beyond-model, the latched-AFW ' +
     'cooldown under 100 degF/hr, the SG wet and below 2.45x nominal (the level map\'s ' +
     'own ceiling)',
     !eng.sys.beyond_model && !eng._dead &&
     Math.abs(r.dTavg * 9 / 5) < 100 &&
     ts.sg_mass_frac > 0.3 && ts.sg_mass_frac < 2.45 &&
     ts.scrammed === true,
     'tavg ' + ts.tavg_c.toFixed(1) + ' degC, SG frac ' + ts.sg_mass_frac.toFixed(2) +
     ', cooldown ' + (r.dTavg * 9 / 5).toFixed(1) + ' degF/hr (latched AFW — unattended)');
})();

(function () {  /* the seal leak at full severity, 30 min: holdable means the INVENTORY is HELD.
  * ⚠ REWRITTEN 2026-09-21. The first form asserted "level > 15 %, no SI" and the `no SI` half was
  * A FIXTURE OF A CONTAINMENT THAT COULD NOT ACTUATE ANYTHING. #784 built the sourced 3.5 psig
  * safety-injection backup — ML11223A310 §12.3, verbatim: *"the high containment pressure signal
  * would initiate an SI actuation if the break is large enough to cause a sufficient increase in
  * containment pressure, but not large enough to trigger an SI actuation from any other signal.
  * The setpoint for this protection signal is 3.5 psig. This SI actuation signal cannot be blocked
  * by the operator."* That band is this leak exactly: MEASURED 1.807 kg/s at 1276 kJ/kg = 2305 kW
  * into a 146,154 ft3 (4,139 m3) containment, 3.5 psig at 425 s, SI at 426 s (337.8 s with
  * instrument noise on — the row's delay is 0.0 s and the channel's sigma is 0.001 MPa / 0.145 psi,
  * so a 3.5-sigma excursion actuates it 88 s early).
  * ⚠ AND #799's MISSING STRUCTURAL HEAT SINK DOES NOT RESCUE THE OLD FORM, which is why this is a
  * rewrite and not a tracked red. Measured with a lumped wall sink wrapped around stepContainment
  * (offline, engine untouched): UA 40 kW/K -> 3.5 psig at 517 s; 100 kW/K -> 735 s; 210 kW/K with
  * 200 MJ/K -> 1329 s. Every plausible sink still crosses INSIDE the 1800 s horizon, so "no SI at
  * 30 min" is unsatisfiable on a corrected containment too, not just on this one.
  * THE ROW'S TEACHING POINT IS UNCHANGED (BUILD_DECISIONS 2026-07-30g, #262 — every slider
  * position sits inside make-up authority) and is asserted below as what it always was: INVENTORY.
  * Measured, level bottoms at 17.7 % and TURNS OVER — 20.4 % at 30 min, 19.0 % at 60 — against
  * 17.4 % / 18.8 % / 30.2 % with the containment row neutered. Charging carries the leak in both
  * plants; what #784 added is a second, sourced lesson on top of it. */
  var eng = EN.createEngine({});
  ride(eng, 30);
  EN.command(eng, 'break_open', { area_m2: 1.2e-5 * 1.3615, node: 'rcp' });
  eng._plcsAuto = true;
  var ts = ride(eng, 1800);
  var psia = ts.pressure_mpa * 145.038;
  var ctmt_psig = ts.containment_pressure_mpa * 145.0377 - 14.696;
  /* the low-pressurizer-pressure SI setpoint, read from protection so the two cannot drift */
  var SI_LO_PSIA = globalThis.RD.pwr2.protection.ESFAS.si_lo_pzr_press_psia;
  ck('seal-leak-30min-held',
     'the full-severity seal leak ridden 30 min is HELD BY MAKE-UP (the row\'s teaching point, ' +
     'asserted at the horizon instead of the first minutes): level > 15 % and the RCS still ' +
     'above the ' + SI_LO_PSIA.toFixed(0) + ' psia low-pressurizer-pressure SI setpoint, so ' +
     'nothing here is an inventory collapse',
     ts.pzr_level_pct > 15 && psia > SI_LO_PSIA &&
     eng.pt.si_cause !== 'si_lo_pzr_press' && !eng.sys.beyond_model,
     'level ' + ts.pzr_level_pct.toFixed(1) + ' %, P ' + psia.toFixed(0) + ' psia at 30 min');
  /* ⚠ 2026-12-15, #799 BUILT — ADJUDICATED, FIXTURE STALE, PLANT RIGHT. The comment above predicted
   * every sink would cross 3.5 psig inside 1800 s; that was a lumped-sink guess. The sourced Ginna
   * sinks (UFSAR Tables 6.2-19/20, ML20339A065) plus the 0 psig start (RULINGS 2026-12-15) give,
   * MEASURED on this fixture: 2.37 psig at 30 min, 2.84 at 60, 3.16 at 120, still creeping ~0.02 psi
   * per 5 min — the 2.3 MW leak is now NOT "large enough to cause a sufficient increase" (the
   * ML11223A310 §12.3 condition quoted above), so the backup does not latch here. The backup itself
   * stays gated where a break IS large enough: run_pwr2_ctmt_esf (row, setpoint 3.5 psig),
   * run_start_slb and run_start_sbloca (si_hi_ctmt_press actuating). What this row keeps is the
   * part still true: containment visibly rises, held below the setpoint by the walls, and nothing
   * actuated on low pressurizer pressure (asserted in the row above). */
  ck('seal-leak-30min-ctmt-rising',
     'and containment shows the leak — up past 2 psig in 30 min — but the #799 heat sinks hold it ' +
     'under the sourced 3.5 psig safety-injection setpoint (a 2.3 MW leak is not large enough), ' +
     'and no safety injection has latched',
     ctmt_psig > 2.0 && ctmt_psig < 3.5 && eng.pt.si !== true,
     'containment ' + ctmt_psig.toFixed(2) + ' psig, si ' + eng.pt.si +
     ' on ' + (eng.pt.si_cause || 'nothing') + ' at 30 min');
})();

/* ================= 4. THE HANDS-OFF WALKS (#884) — each drift is the plant; pin its CAUSE ===
 * Audit #835 F-835-07 found three presets walking over days, beyond every gate's horizon. Each
 * was adjudicated (DESIGN_COMPANION 8.52-8.54); a multi-day ride per item would cost minutes,
 * so these rides are one to four plant-hours and assert the MECHANISM with a counterfactual
 * twin: remove the cause and the drift must vanish. Injections proven by hand (TUNING_LOG
 * 2026-12-14-develop-b). Cost ~60 s engine-direct. */
head('THE HANDS-OFF WALKS (#884)  [the drift is the plant; the twin removes its cause]');

/* The plant with its decay heat and its RHR exchanger both taken away: what these presets were until #863, and still the
 * plant on which one small heat flow can be seen by itself (the loop's temperature moves by nothing else). */
function noDecay(eng) { eng.rx.kin.H = eng.rx.kin.H.map(function () { return 0; }); eng.rh.hx_fraction = 0; return eng; }
function pzrRide(eng, secs) {
  var ts = EN.step(eng, DT), P0 = ts.pressure_mpa, T0 = ts.tavg_c;
  for (var t = 0; t < secs; t += DT) ts = EN.step(eng, DT);
  return { dP_psi: (ts.pressure_mpa - P0) * 145.038, dT_F: (ts.tavg_c - T0) * 9 / 5, ts: ts };
}

(function () {  /* A. Mode 5: the bubble needs its heaters; the surge line takes the rest */
  /* The surge line's own share, alone: a vessel that loses nothing, heaters OFF. */
  var AM = globalThis.RD.pwr2.pressurizer.AMBIENT, UA0 = AM.UA_kW_per_K;
  var noLoss = function () {
    AM.UA_kW_per_K = 0;
    var e = noDecay(EN.createEngine({ initial_state: 'cold_shutdown' }));
    e.pzDrivers.heaters_manual = 0;
    return e;
  };
  var held = pzrRide(EN.createEngine({ initial_state: 'cold_shutdown' }), 7200);
  ck('mode5-bubble-held-by-the-idle', 'cold_shutdown as shipped, heaters in hand at the idle: pressure holds within 15 psi over 2 h (#865; the idle is set on the full stack, where charging trims more)',
     Math.abs(held.dP_psi) < 15, held.dP_psi.toFixed(2) + ' psi in 2 h');
  var offE = EN.createEngine({ initial_state: 'cold_shutdown' });
  offE.pzDrivers.heaters_manual = 0;
  var off = pzrRide(offE, 3600);
  ck('mode5-heaters-off-loses-the-bubble', '...and with the heaters OFF it falls 15 to 45 psi in 1 h: the heat lost through the insulation (#855)',
     off.dP_psi < -15 && off.dP_psi > -45, off.dP_psi.toFixed(2) + ' psi in 1 h');
  var ship = pzrRide(noLoss(), 7200);
  var twinE = noLoss();
  twinE._plcsAuto = false;              /* charging held at its boot demand: no net surge */
  var twin = pzrRide(twinE, 3600);
  ck('mode5-bubble-decays-through-the-surge-line',
     'cold_shutdown, no heat loss, heaters OFF: the steam bubble DECAYS, slowly — 2 h fall ' +
     'between 1 and 20 psi (WTSM 19: a bubble is held "by pressurizer heater and spray valve ' +
     'operation")', ship.dP_psi < -1 && ship.dP_psi > -20,
     ship.dP_psi.toFixed(2) + ' psi in 2 h');
  ck('mode5-bubble-no-leak',
     '...and with charging held (no net surge) it holds to 0.5 psi over 1 h: the decay is the ' +
     'cold insurge mixing in, not an energy leak in the vessel',
     Math.abs(twin.dP_psi) < 0.5, twin.dP_psi.toFixed(3) + ' psi in 1 h');
  /* #884 critic L-1: the twin that removes the NAMED cause, with charging still in AUTO. Two roads warm the cold insurge: it
   * mixes into the pool, and since 2026-12-23 the steel beside it carries heat down to it. MEASURED over 3 h: as shipped -8.2 psi,
   * mixing off -8.8, mixing off and no steel 0.01. The old form (mixing off alone) reads -1.7 in 1 h, as the shipped plant does. */
  var ST = globalThis.RD.pwr2.pressurizer.STRATIFY, tmix = ST.tau_mix_s, noMix, nmE = noLoss();
  ST.tau_mix_s = Infinity; delete nmE.pz.wall;
  try { noMix = pzrRide(nmE, 3600); }
  finally { ST.tau_mix_s = tmix; AM.UA_kW_per_K = UA0; }
  ck('mode5-bubble-cold-insurge-is-the-cause',
     '...and with charging still in AUTO but nothing to warm the cold insurge (no mixing, no steel) it holds to 0.5 psi over 1 h',
     Math.abs(noMix.dP_psi) < 0.5, noMix.dP_psi.toFixed(3) + ' psi in 1 h');
})();

(function () {  /* B. Mode 4 without its decay heat and exchanger cools on the charging stream's parasitic */
  var CVm = globalThis.RD.pwr2.cvcs.CVCS, eff = CVm.regen_effectiveness;
  var ship = pzrRide(noDecay(EN.createEngine({ initial_state: 'hot_shutdown' })), 3600);
  CVm.regen_effectiveness = 1.0;
  var twin;
  try { twin = pzrRide(noDecay(EN.createEngine({ initial_state: 'hot_shutdown' })), 3600); }
  finally { CVm.regen_effectiveness = eff; }
  ck('mode4-cools-on-cvcs-parasitic',
     'hot_shutdown with its decay heat and RHR cooling taken away: Tavg falls 0.4-1.5 degF in 1 h, and a perfect ' +
     'regenerative HX takes at least 80 % of that away — the walk is the cold charging stream',
     ship.dT_F < -0.4 && ship.dT_F > -1.5 && Math.abs(twin.dT_F) < 0.2 * Math.abs(ship.dT_F),
     ship.dT_F.toFixed(2) + ' degF/hr, ' + twin.dT_F.toFixed(2) + ' with regen 1.0');
})();

(function () {  /* B2. #863 *(OWNER, 2026-12-26: "863: yes, cold starts should probably have some decay heat.")* */
  var K = globalThis.RD.pwr2.kinetics;
  /* the reference is the plant's own step, not the closed form the presets are built with */
  var kin = K.createKinetics({ P: 1 }), sum = K.decaySum, m = function (x) { return 1 - x + x * x / 2; };
  kin.P = 0;
  var lI = K.XENON.lambda_I * 10, lX = K.XENON.lambda_X * 10;   /* second order in the 10 s step: first order drifts 3 % in ninety days */
  for (var t = 0; t < 90 * 86400; t += 10) {
    kin.X = kin.X * m(lX) + kin.I * lI * (1 - (lI + lX) / 2); kin.I *= m(lI);
    for (var j = 0; j < kin.H.length; j++) kin.H[j] *= m(K.DECAY.lambda[j] * 10);
  }
  var ids = ['hot_zero_power', 'hot_shutdown', 'cold_shutdown'];
  var got = ids.map(function (id) { return EN.createEngine({ initial_state: id }).rx.kin; });
  ck('shutdown-presets-carry-decay-heat',
     'the three shutdown starts carry the decay heat, iodine and xenon of ONE history, full power until ninety days ago: within 1 % of that history stepped out; none colder is hotter',
     got.every(function (k, i) { return Math.abs(sum(k.H) / sum(kin.H) - 1) < 0.01 && Math.abs(k.X / kin.X - 1) < 0.01 && Math.abs(k.I / kin.I - 1) < 0.01 &&
                                        (i === 0 || sum(k.H) <= sum(got[i - 1].H)); }),
     got.map(function (k, i) { return ids[i] + ' ' + (sum(k.H) * 100).toFixed(4) + ' %'; }).join(', ') + '; stepped ' + (sum(kin.H) * 100).toFixed(4) + ' %');
  var ppm = got[0].X / got[0].X_eq_full * K.OPEN.xenon_worth.value / K.BORON.worth_per_ppm;
  ck('shutdown-presets-xenon-under-1-ppm', '...and that history leaves less xenon than 1 ppm of boron is worth, so the startup boron and rod numbers do not move',
     ppm < 1, ppm.toFixed(2) + ' ppm');
  ['hot_shutdown', 'cold_shutdown'].forEach(function (id) {
    var a = pzrRide(EN.createEngine({ initial_state: id }), 3600);
    ck(id + '-rhr-carries-the-decay-heat', id + ', nothing touched: RHR carries the decay heat, Tavg within 2 degF over 1 h (SS-7)',
       Math.abs(a.dT_F) < 2, a.dT_F.toFixed(2) + ' degF');
    var e = EN.createEngine({ initial_state: id }); e.rh.valve_open = false;
    var off = pzrRide(e, 3600);
    ck(id + '-heats-with-rhr-shut', '...and with the RHR valve shut it heats up more than 3 degF in that hour', off.dT_F > 3, off.dT_F.toFixed(2) + ' degF');
  });
})();

(function () {  /* C + D. low_power, rods in manual: xenon cools the plant; no level hunt */
  var K = globalThis.RD.pwr2.kinetics, eng = EN.createEngine({ initial_state: 'low_power' });
  function rhoParts(ts) {
    var kin = eng.rx.kin, B = eng.cv.boron_ppm;
    return { mod: K.moderatorReactivity(ts.tavg_c, kin.T_mod_ref_c, B, ts.pressure_mpa) * 1e5,
             dop: K.dopplerReactivity(eng.rx.fuel.T_fuel_c, kin.T_fuel_ref_c) * 1e5,
             xe: -K.OPEN.xenon_worth.value * kin.X / kin.X_eq_full * 1e5, T: ts.tavg_c,
             B: B, rods: eng.rodSteps };
  }
  var ts = EN.step(eng, DT), a = rhoParts(ts), t;
  for (t = 0; t < 4 * 3600; t += DT) ts = EN.step(eng, DT);
  var b = rhoParts(ts);
  var dXe = b.xe - a.xe, net = dXe + (b.mod - a.mod) + (b.dop - a.dop), dT = (b.T - a.T) * 9 / 5;
  ck('lowpower-xenon-cools-the-plant',
     'low_power, rods and boron untouched, 4 h: xenon adds > 30 pcm, Tavg falls > 5 degF, and ' +
     'the moderator + Doppler return balance the xenon to 15 pcm — the fall IS the xenon',
     dXe < -30 && dT < -5 && Math.abs(net) < 15 && b.B === a.B && b.rods === a.rods,
     'xenon ' + dXe.toFixed(0) + ' pcm, mod ' + (b.mod - a.mod).toFixed(0) + ', Doppler ' +
     (b.dop - a.dop).toFixed(0) + ', net ' + net.toFixed(1) + ' pcm; Tavg ' + dT.toFixed(1) +
     ' degF');
  /* #884 critic L-2: the twin with xenon and iodine FROZEN at boot, 4 h: no xenon, no walk.
   * Critic MEASURED -0.02 degF against the shipped -13.84. */
  var engF = EN.createEngine({ initial_state: 'low_power' }), tsF = EN.step(engF, DT), TF0 = tsF.tavg_c;
  var X0 = engF.rx.kin.X, I0 = engF.rx.kin.I;
  for (var tf = 0; tf < 4 * 3600; tf += DT) { tsF = EN.step(engF, DT); engF.rx.kin.X = X0; engF.rx.kin.I = I0; }
  var dTF = (tsF.tavg_c - TF0) * 9 / 5;
  ck('lowpower-xenon-frozen-holds',
     '...and the same 4 h with xenon and iodine frozen at their boot values moves Tavg under ' +
     '0.5 degF: the xenon is the whole walk',
     Math.abs(dTF) < 0.5, dTF.toFixed(2) + ' degF with xenon frozen (shipped ' + dT.toFixed(2) + ')');
  var Lmin = 1e9, Lmax = -1e9, Pmin = 1e9, Pmax = -1e9;
  for (t = 0; t < 1800; t += DT) {
    ts = EN.step(eng, DT);
    if (t < 600) continue;
    Lmin = Math.min(Lmin, ts.pzr_level_pct); Lmax = Math.max(Lmax, ts.pzr_level_pct);
    Pmin = Math.min(Pmin, ts.pressure_mpa); Pmax = Math.max(Pmax, ts.pressure_mpa);
  }
  ck('lowpower-no-level-hunt-at-floor',
     '...and with the level program on its 25 % floor and the loop cold of program, the ' +
     'charging loop does not limit-cycle: 4h10-4h30 level within 1 point, pressure within 15 psi',
     Lmax - Lmin < 1 && (Pmax - Pmin) * 145.038 < 15,
     'level ' + Lmin.toFixed(2) + '-' + Lmax.toFixed(2) + ' %, P ' +
     (Pmin * 145.038).toFixed(0) + '-' + (Pmax * 145.038).toFixed(0) + ' psia');
})();

/* ================= verdict ============================================================== */
console.log('\n' + '='.repeat(70));
console.log('  run_pwr2_endurance: ' + nPass + ' passed, ' + nXfail + ' xfail (tracked #510), ' +
            nFail + ' failed, ' + nUnexpected + ' unexpected-pass');
console.log('  strict: an xfail that PASSES reds this runner until it is promoted.');
console.log('='.repeat(70) + '\n');
process.exit((nFail > 0 || nUnexpected > 0) ? 1 : 0);
