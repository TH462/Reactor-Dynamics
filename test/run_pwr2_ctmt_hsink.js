/*
 * run_pwr2_ctmt_hsink.js — THE CONTAINMENT STRUCTURAL HEAT SINKS (#799).
 *
 * OWNER RULING 2026-12-15: "Add the containment heat sinks". Ginna UFSAR ch6 Rev 29 (ML20339A065)
 * Tables 6.2-19 / 6.2-20, the Uchida coefficient from NUREG-0800 SRP 6.2.1.5 Draft Rev 3
 * (ML052070492) BTP CSB 6-1 Table 3 — sources quoted at `HS` in engines/pwr2/pwr2_containment.js.
 *
 * WHAT IT GATES, each the EFFECT, never the write (#507/#540):
 *   src-*      the transcription: modelled area, the excluded sump rows, Table 6.2-20, Uchida's ends
 *   heat-*     the structures HEAT UP under a break, and an intact building does not move
 *   cons-*     the energy the atmosphere loses is the energy the slabs hold (first law, closed)
 *   cond-*     the heat the walls take comes back out of the atmosphere as CONDENSED water
 *   mig-*      an old save with no `hs` loads at its saved pressure
 *   plant-*    full stack: the large-break peak under the licensed one, lower with the walls than
 *              without; and the small-break TRIP ORDER (tracked red — see that check)
 *
 * MUTATIONS are a child process on a patched copy of engines/pwr2 (the ctmt_esf pattern): an anchor
 * that no longer matches reports BLIND, not caught.
 *
 *   node test/run_pwr2_ctmt_hsink.js                 (checks + mutations)
 *   node test/run_pwr2_ctmt_hsink.js --no-mutations
 */
'use strict';
var fs = require('fs'), path = require('path'), os = require('os'), cp = require('child_process');
var ROOT = path.join(__dirname, '..');
var ARGV = process.argv.slice(2);
var ENG = (function () { var i = ARGV.indexOf('--engdir'); return i >= 0 ? ARGV[i + 1] : path.join(ROOT, 'engines', 'pwr2'); })();
var CHILD = ARGV.indexOf('--engdir') >= 0;
var NOMUT = ARGV.indexOf('--no-mutations') >= 0;
var FAST = process.env.HSINK_FAST === '1';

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
].forEach(function (f) { require(path.join(ENG, f + '.js')); });
require(path.join(ROOT, 'layers', 'instructor_layer.js'));
require(path.join(ROOT, 'layers', 'simulation_service.js'));
var RD = globalThis.RD, P2 = RD.pwr2, C = P2.containment, W = P2.water;
if (process.env.HS_MULT) C.HS.uchida_mult = +process.env.HS_MULT;   /* measurement only */
var PSI = 145.0377;
function psig(mpa) { return mpa * PSI - 14.696; }
function F(c) { return c * 9 / 5 + 32; }

var results = [];
function ck(id, name, cond, got) {
  results.push({ id: id, ok: !!cond });
  if (!CHILD) console.log('  ' + (cond ? 'PASS' : 'FAIL') + '  ' + id + '  ' + name + '  -- ' + got);
}
function head(s) { if (!CHILD) console.log('\n' + s); }

/* ---------------------------------------------------------------- SOURCES (the transcription) */
head('SOURCES  [Ginna UFSAR ch6 Tables 6.2-19, 6.2-20; SRP 6.2.1.5 BTP CSB 6-1 Table 3]');
var areaFt2 = C.HS.sinks.reduce(function (x, s) { return x + s[1]; }, 0);
var nums = C.HS.sinks.map(function (s) { return s[0]; });
ck('src-area', 'modelled area is Table 6.2-19 less the five submerged sump rows: 144,018 ft2 (13,380 m2)',
   Math.abs(areaFt2 - 144018) < 0.5 && [3, 4, 5, 6, 7].every(function (n) { return nums.indexOf(n) < 0; }) && nums.length === 15,
   areaFt2 + ' ft2, ' + nums.length + ' sinks');
ck('src-mat', 'Table 6.2-20 values: concrete 0.81 / 31.5, carbon steel 28.0 / 54.4 (k Btu/hr-ft-F, rho cp Btu/ft3-F)',
   C.HS.mat.concrete[0] === 0.81 && C.HS.mat.concrete[1] === 31.5 && C.HS.mat.steel[0] === 28.0 && C.HS.mat.steel[1] === 54.4,
   JSON.stringify([C.HS.mat.concrete, C.HS.mat.steel]));
var BTU = 5.678263e-3;
ck('src-uchida', 'Uchida at the table: 4 lb/lb -> 24, beyond 50 -> 2, below 0.1 -> 280 Btu/hr-ft2-F; 1.0x, not the SRP 1.2x',
   Math.abs(C.uchidaKW(4) / BTU - 24) < 1e-9 && Math.abs(C.uchidaKW(500) / BTU - 2) < 1e-9 &&
   Math.abs(C.uchidaKW(0.01) / BTU - 280) < 1e-9 && C.HS.uchida_mult === 1.0,
   [C.uchidaKW(4), C.uchidaKW(500), C.uchidaKW(0.01)].map(function (x) { return (x / BTU).toFixed(2); }).join(' / '));

/* ---------------------------------------------------------------- MODULE: a burst into the building */
/* 60 s of cold-leg liquid at 20 kg/s (2235 psig, 290 degC) into this plant's containment, then 540 s
 * quiet; no fans, no spray. Ridden twice: with the walls, and with them neutered (coefficient 0). */
function burst(withWalls) {
  var keep = C.HS.uchida_mult;
  if (!withWalls) C.HS.uchida_mult = 0;
  var ct = C.createContainment({}), U0 = ct.U_total_kJ, T0 = ct.T_c, h = W.h_l(290, 15.51), r, pk = 0, s0 = null;
  for (var i = 0; i < 600; i++) {
    r = C.stepContainment(ct, 1.0, i < 60 ? { mdot_kgs: 20, h_kJkg: h } : {});
    if (r.pressure_psig > pk) pk = r.pressure_psig;
    if (i === 0) s0 = r.hs_surface_c;
  }
  C.HS.uchida_mult = keep;
  return { ct: ct, r: r, U0: U0, T0: T0, pk: pk, s0: s0,
           content: C.heatSinkContent(ct.hs, T0, C.hsAreaFactor(ct)) };
}
var BW = burst(true), BN = burst(false);
head('THE STRUCTURES TAKE HEAT  [a 60 s, 20 kg/s burst of cold-leg water; no fans, no spray]');
ck('heat-up', 'the walls heat: mean face temperature up by more than 15 degF (8.3 degC) and they hold over 0.5 GJ at 10 min',
   F(BW.r.hs_surface_c) - F(BW.T0) > 15 && BW.content > 5e5,
   'face ' + F(BW.T0).toFixed(1) + ' -> ' + F(BW.r.hs_surface_c).toFixed(1) + ' degF, ' + (BW.content / 1e6).toFixed(3) + ' GJ');
ck('heat-lowers', '...and that lowers containment pressure at 10 min by over 1 psi against the same burst with no walls',
   BW.r.pressure_psig < BN.r.pressure_psig - 1,
   BW.r.pressure_psig.toFixed(2) + ' vs ' + BN.r.pressure_psig.toFixed(2) + ' psig (burst peaks ' + BW.pk.toFixed(2) + ' vs ' + BN.pk.toFixed(2) + ')');
/* conservation: atmosphere change + slab content = energy delivered, to rounding */
var dU = BW.ct.U_total_kJ - BW.U0, Ein = BW.ct.energy_in_kJ;
ck('cons-closed', 'first law: atmosphere change plus what the slabs hold equals the energy delivered (to 1e-6)',
   Math.abs(dU + BW.content - Ein) / Ein < 1e-6 && Math.abs(BW.ct.hs.energy_kJ - BW.content) / BW.content < 1e-6,
   ((dU + BW.content - Ein) / Ein).toExponential(2) + ' relative; ledger ' + (BW.ct.hs.energy_kJ / 1e6).toFixed(4) + ' vs content ' + (BW.content / 1e6).toFixed(4) + ' GJ');
/* condensation: the extra liquid the walls make, times the latent heat at the atmosphere's temperature,
 * against the heat they took. Not equal — the walls also take sensible heat from the air and the
 * atmosphere ends colder — but the same size: MEASURED ratio printed. */
var dSump = BW.r.m_sump_kg - BN.r.m_sump_kg;
var hfg = W.h_g(W.P_sat(BW.r.containment_temp_c)) - W.h_f(W.P_sat(BW.r.containment_temp_c));
var ratio = dSump * hfg / BW.content;
ck('cond-matches', 'the heat the walls take comes out as condensate: extra sump water x latent heat is 0.8-1.2x the heat taken',
   ratio > 0.8 && ratio < 1.2, (dSump).toFixed(0) + ' kg extra x ' + hfg.toFixed(0) + ' kJ/kg = ' + ratio.toFixed(3) + ' x the heat');
/* intact: no break, one hour — nothing moves */
var ctI = C.createContainment({}), rI, mx = 0;
for (var j = 0; j < 3600; j++) { rI = C.stepContainment(ctI, 1.0, { fan_normal: true }); mx = Math.max(mx, Math.abs(rI.hs_kW)); }
/* not exactly zero: the atmosphere solve settles 1e-7 degC off its seed, MEASURED 0.015 kW at most */
ck('heat-intact', 'an intact building does not move: 1 h, no break, the walls exchange under 1 kW and it holds 0 psig, 125 degF',
   mx < 1 && Math.abs(rI.pressure_psig - 0.0) < 1e-3 && Math.abs(F(rI.containment_temp_c) - 125) < 1e-3,
   'max |q| ' + mx + ' kW, ' + rI.pressure_psig.toFixed(4) + ' psig, ' + F(rI.containment_temp_c).toFixed(3) + ' degF');
/* migration: a mid-event save from before #799 (no hs) resumes at the pressure it was saved at */
var ctM = C.createContainment({}), rm;
for (var k = 0; k < 60; k++) rm = C.stepContainment(ctM, 1.0, { mdot_kgs: 20, h_kJkg: W.h_l(290, 15.51) });
var Psaved = rm.containment_pressure_mpa;
delete ctM.hs; C.migrateState(ctM);
var rm2 = C.stepContainment(ctM, 0.02, {});
ck('mig-old-save', 'an old save (no `hs`) migrates with walls at its saved temperature: the first step moves pressure under 0.01 psi',
   !!ctM.hs && Math.abs(rm2.containment_pressure_mpa - Psaved) * PSI < 0.01 && Math.abs(rm2.hs_kW) < 1,
   'saved ' + psig(Psaved).toFixed(3) + ', next ' + psig(rm2.containment_pressure_mpa).toFixed(3) + ' psig, ' + rm2.hs_kW.toFixed(3) + ' kW');

/* ---------------------------------------------------------------- FULL STACK */
/* the SRP 6.2.1.5 BTP CSB 6-1 Table 3 rows, typed HERE (not read from the module), Btu/hr-ft2-F -> kW/m2-K */
var UREF = [[0.1, 280], [0.5, 140], [0.8, 98], [1.3, 63], [1.8, 46], [2.3, 37], [3, 29], [4, 24], [5, 21], [7, 17],
            [10, 14], [14, 10], [18, 9], [20, 8], [50, 2]];
function uchidaRef(r) {
  if (!(r > 0.1)) return 280 * 5.678263e-3;
  for (var i = 1; i < UREF.length; i++) if (r <= UREF[i][0]) {
    var f = Math.log(r / UREF[i - 1][0]) / Math.log(UREF[i][0] / UREF[i - 1][0]);
    return Math.exp(Math.log(UREF[i - 1][1]) + f * Math.log(UREF[i][1] / UREF[i - 1][1])) * 5.678263e-3;
  }
  return 2 * 5.678263e-3;
}
/* Table 6.2-19 less sinks 3-7, 144,018 ft2, on this plant's free-volume scale (typed, not the module's sum) */
var AREA_M2 = 144018 / 10.7639 * (C.freeVolumeM3() / (1.0e6 / 35.3147));
function ride(id, sev, secs, walls, seed) {
  var keep = C.HS.uchida_mult;
  if (!walls) C.HS.uchida_mult = 0;
  var svc = new RD.SimulationService({ seed: seed || 4660 });
  svc.selectPlant('pwr2', 'hot_full_power', null, undefined);
  svc.running = true; svc.timeAcceleration = 1; svc.attentionStops = false;
  for (var i = 0; i < 20; i++) svc.tick();
  svc.handleCommand({ action: 'inject_failure', failure_id: id, severity: sev });
  var t0 = svc.simTime, o = { pk: 0, ct35: null, lp: null, Eb: 0, Ea: 0, Eb_pk: 0, Ea_pk: 0 }, tPrev = 0;
  var T0 = svc.engine.getTrueState().containment_temp_c;
  for (i = 0; i < Math.round(secs / 0.1); i++) {
    svc.tick();
    var ts = svc.engine.getTrueState(), t = svc.simTime - t0, p = psig(ts.containment_pressure_mpa);
    /* THE INDEPENDENT BOUND (critic M2): what the walls could take if their faces never warmed —
     * the test's own copy of the SRP Uchida table x the Table 6.2-19 area x (air - initial). A model
     * that over-absorbs (coefficient, area or a broken face temperature) crosses it. */
    var cr = svc.engine.eng._lastCtr;
    if (cr && walls) {
      o.Eb += uchidaRef(cr.hs_air_steam_ratio) * AREA_M2 * Math.max(0, ts.containment_temp_c - T0) * (t - tPrev);
      /* critic round 2: the FILM bound — the same coefficient and area against the walls' OWN face temperature,
       * so conduction into the slab (which depends on the time to peak) drops out */
      o.Ef = (o.Ef || 0) + uchidaRef(cr.hs_air_steam_ratio) * AREA_M2 * Math.max(0, ts.containment_temp_c - cr.hs_surface_c) * (t - tPrev);
      o.Ea = cr.hs_energy_kJ;
    }
    tPrev = t;
    if (p > o.pk) { o.pk = p; o.Eb_pk = o.Eb; o.Ea_pk = o.Ea; o.Ef_pk = o.Ef; }
    if (o.ct35 === null && p >= 3.5) o.ct35 = t;
    if (o.lp === null && psig(ts.pressure_mpa) <= 1760) o.lp = t;
    if (o.ct35 !== null && o.lp !== null && secs < 300) break;
  }
  C.HS.uchida_mult = keep;
  return o;
}
head('FULL STACK  [large break at severity 1.0; the 5 % small break]');
if (!FAST) {
  var LW = ride('large_loca', 1.0, 400, true), LN = ride('large_loca', 1.0, 400, false);
  /* Licensed: Ginna UFSAR ch6 §6.2.1.2.2.8, "the containment peak pressure and temperature is 55.42
   * psig and 285.0 F" (DEHL, EPU). A conservative analysis bounds a plant as operated from above. */
  ck('plant-lloca-peak', 'large break: the peak is under the licensed 55.42 psig (UFSAR ch6 6.2.1.2.2.8) and lower with the walls than without',
     LW.pk < 55.42 && LW.pk < LN.pk - 3, LW.pk.toFixed(2) + ' psig with, ' + LN.pk.toFixed(2) + ' without');
  /* THE WALLS' FILM, GRADED ON FOUR RUNS (critic rounds 2 and 3). The first form (heat held at the peak against
   * "Uchida x area x (air - INITIAL)") moved 0.141-0.234 with seed and severity, because the uptake is
   * conduction-limited and conduction depends on the time to peak. This form takes the walls' OWN face
   * temperature: the bound is the test's own Uchida table x the Table 6.2-19 area x (air - face), integrated to
   * the peak, so conduction drops out and what is left is the film — coefficient and area. MEASURED 0.859-0.895
   * on every grade (below 1: the paint and the face node's half-thickness sit in series with the film; a one-tick
   * lag on the face temperature). Coefficient x2 reads 1.49-1.64, x0.5 0.46-0.47, area x2 about 1.7. */
  [['a', 1.0, 4660], ['b', 1.0, 819844], ['c', 0.5, 4660], ['d', 0.25, 4660]].forEach(function (q) {
    var r = q[1] === 1.0 && q[2] === 4660 ? LW : ride('large_loca', q[1], 400, true, q[2]);
    var rf = r.Ea_pk / r.Ef_pk;
    ck('plant-walls-film-' + q[0], 'large_loca ' + q[1] + ', seed ' + q[2] + ': heat in the walls at the peak is 0.80-0.95x "Uchida x Table 6.2-19 area x (air - face)"',
       rf > 0.80 && rf < 0.95, (r.Ea_pk / 1e6).toFixed(3) + ' GJ of ' + (r.Ef_pk / 1e6).toFixed(3) + ' = ' + rf.toFixed(3) + ' (peak ' + r.pk.toFixed(2) + ' psig)');
  });
}
/* THE TRIP ORDER (#799; owner ruling 2026-12-15, containment starts at 0 psig). Ginna UFSAR ch15
 * §15.6.4.1.3.4: "Reactor trip occurs when the reactor trip low pressurizer pressure setpoint is
 * reached." The walls alone did not win it: at the analysis' 1.0 psig start containment reached 3.5 psig
 * at 60.3 s, the plant 1,760 psig at 76.6 s (the walls bought 5.1 s of a 21 s gap). At the normal-
 * operation 0 psig (UFSAR ch6 §6.2.2.1.2.2) the order is the source's — numbers in the detail.
 * Injection: the initial condition put back to 1.0 psig reddens it. */
var SB = ride('large_loca', 0.05, 200, true);
ck('plant-sbloca-order', 'small break (5 %, 1.0 cm2): the plant reaches the 1,760 psig low-pressure trip before containment reaches 3.5 psig',
   SB.lp !== null && (SB.ct35 === null || SB.lp < SB.ct35), 'low pressure ' + (SB.lp || 0).toFixed(1) + ' s, containment 3.5 psig ' + (SB.ct35 || 0).toFixed(1) + ' s');

if (CHILD) { process.stdout.write('@@JSON@@' + JSON.stringify(results) + '\n'); process.exit(0); }

/* ---------------------------------------------------------------- MUTATIONS */
var pass = results.filter(function (r) { return r.ok; }).length, fail = results.length - pass;
var MUT = [
  ['the atmosphere is not debited for the heat the walls take', 'pwr2_containment.js',
   'ct.U_total_kJ -= hs_kW * dt;', 'ct.U_total_kJ -= 0 * hs_kW * dt;', ['cons-closed', 'heat-lowers', 'cond-matches']],
  ['the slabs are never stepped (coefficient lost)', 'pwr2_containment.js',
   'hs_h = uchidaKW(hs_ratio);', 'hs_h = 0;', ['heat-up', 'heat-lowers', 'plant-lloca-peak']],
  ['the ledger books a different flux than the slabs took', 'pwr2_containment.js',
   'hs.energy_kJ += q * dt;', 'hs.energy_kJ += 1.1 * q * dt;', ['cons-closed']],
  ['an old save gets 125 degF walls instead of its own temperature', 'pwr2_containment.js',
   'if (ct && !ct.hs) ct.hs = createHeatSinks(ct.T_c);', 'if (ct && !ct.hs) ct.hs = createHeatSinks(51.667);', ['mig-old-save']],
  ['a new building seeds its walls cold (68 degF) instead of at the air', 'pwr2_containment.js',
   'hs: createHeatSinks(T)', 'hs: createHeatSinks(20)', ['heat-intact']],
  ['the walls over-absorb: coefficient doubled', 'pwr2_containment.js',
   'uchida_mult: 1.0,', 'uchida_mult: 2.0,', ['plant-walls-film-a', 'plant-walls-film-b', 'plant-walls-film-c', 'plant-walls-film-d'], 'all'],
  ['the walls over-absorb: every area doubled', 'pwr2_containment.js',
   'A: s[1] / 10.7639,', 'A: 2 * s[1] / 10.7639,', ['plant-walls-film-a', 'plant-walls-film-b', 'plant-walls-film-c', 'plant-walls-film-d'], 'all'],
  ['the walls under-absorb: coefficient halved', 'pwr2_containment.js',
   'uchida_mult: 1.0,', 'uchida_mult: 0.5,', ['plant-walls-film-a', 'plant-walls-film-b', 'plant-walls-film-c', 'plant-walls-film-d'], 'all'],
  ['containment starts at the analysis\' 1.0 psig instead of the normal 0 psig', 'pwr2_containment.js',
   'initial_psig:          0.0,', 'initial_psig:          1.0,', ['plant-sbloca-order', 'heat-intact']],
  ['the SRP 1.2x multiplier taken', 'pwr2_containment.js',
   'uchida_mult: 1.0,', 'uchida_mult: 1.2,', ['src-uchida']],
  ['the sump rows put back (sink 3, the basement floor)', 'pwr2_containment.js',
   "      [8,   6132,", "      [3, 6576, [['overcoat', 0.005], ['concrete', 24.0]]],\n      [8,   6132,", ['src-area']],
  ['the wall back-face couples to the face (conduction sign flipped)', 'pwr2_containment.js',
   'a[i] = -gl; c[i] = -gr; b[i] = Cdt + gl + gr;', 'a[i] = -gl; c[i] = -gr; b[i] = Cdt + gl - gr;', ['cons-closed']]
];
var caught = 0, blind = 0;
if (!NOMUT) {
  console.log('\nMUTATIONS');
  MUT.forEach(function (m) {
    var src = fs.readFileSync(path.join(ROOT, 'engines', 'pwr2', m[1]), 'utf8');
    if (src.indexOf(m[2]) < 0) { blind++; console.log('  BLIND     ' + m[0] + ' (anchor gone)'); return; }
    var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hsink-'));
    fs.readdirSync(path.join(ROOT, 'engines', 'pwr2')).forEach(function (f) {
      fs.copyFileSync(path.join(ROOT, 'engines', 'pwr2', f), path.join(dir, f));
    });
    fs.writeFileSync(path.join(dir, m[1]), src.replace(m[2], m[3]));
    var r = cp.spawnSync(process.execPath, [__filename, '--engdir', dir], { encoding: 'utf8', env: process.env, maxBuffer: 1 << 26 });
    fs.rmSync(dir, { recursive: true, force: true });
    var line = (r.stdout || '').split('\n').filter(function (l) { return l.indexOf('@@JSON@@') === 0; })[0];
    var res = line ? JSON.parse(line.slice(8)) : null;
    var red = res ? res.filter(function (x) { return !x.ok && m[4].indexOf(x.id) >= 0; }).map(function (x) { return x.id; }) : ['(crashed)'];
    if (m[5] === 'all' && res && red.length < m[4].length) red = [];   /* red on EVERY grade, or blind */
    if (red.length) { caught++; console.log('  caught    ' + m[0] + '  ' + red.join(', ')); }
    else { blind++; console.log('  BLIND     ' + m[0]); }
  });
}
console.log('\n  run_pwr2_ctmt_hsink: ' + (NOMUT ? '' : caught + '/' + MUT.length + ' ') + pass + ' passed, ' + fail + ' failed  (' + results.length + ' checks)');
process.exit(fail || blind ? 1 : 0);
