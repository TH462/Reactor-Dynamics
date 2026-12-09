/* run_pwr2_cold_water.js — the COLD WATER INJECTION failure gate (owner request, 2026-12-09:
 * "We should add a cold water injection failure with settings for temperature, boration and
 * flow.").
 *
 * WHAT IS UNDER TEST. `inject_failure {failure_id:'cold_water_injection', params:{temp_f,
 * boron_ppm, flow_gpm}}` — a stream at the charging connection (cold leg), on top of normal
 * charging, letdown untouched. Pieces: the catalog row (layers/control/pwr_control.js), the
 * kernel's params path (control_kernel.js resolveParams / injectFailure / save), the shell's
 * door, detector, clear and save (pwr2_shell.js), the stream and the boron term
 * (pwr2_cvcs.js coldWaterStream / mixBoronStream) and the engine wiring (pwr2_engine.js).
 *
 * GROUPS
 *   K  catalog + kernel params (clamp, keep-previous, forward, save)          engine-direct
 *   S  the stream: mass rate, enthalpy, mass/energy/boron conservation         engine-direct + Layer 4 fixture
 *   A  each setting acts on the plant; clear; blackout; save/load round trip  engine-direct
 *   F  full stack (M4+M5+M6): HFP trip timing, HZP time to criticality, cues  SimulationService
 *
 * INJECTION SELF-TEST. Every mutation below is a source edit; each runs the whole suite in a
 * CHILD process (a fresh module graph, nothing leaks between mutants) and must redden at least
 * one check. --no-mutations skips it (mut_flags.js).
 *
 * UNITS: the settings are US at the door (the slider's), SI inside. Output US first. */
'use strict';
var fs = require('fs'), path = require('path'), cp = require('child_process');
var MUT = require('./mut_flags.js');
var ROOT = path.join(__dirname, '..');

var FILES = [
  'engines/load_mode.js', 'engines/pwr/pwr_config.js', 'layers/control/pwr_control.js',
  'engines/pwr/pwr_thermal.js', 'engines/pwr/pwr_pressurizer.js', 'engines/pwr/pwr_pressurizer2.js',
  'engines/pwr/pwr_primary.js', 'engines/pwr/pwr_steam_generator.js', 'engines/pwr/pwr_instruments.js',
  'engines/pwr/pwr_engine.js',
  'engines/rbmk/rbmk_config.js', 'layers/control/rbmk_control.js', 'engines/rbmk/rbmk_kinetics.js',
  'engines/rbmk/rbmk_thermal.js', 'engines/rbmk/rbmk_rods.js', 'engines/rbmk/rbmk_instruments.js',
  'engines/rbmk/rbmk_engine.js', 'engines/bwr/bwr_config.js', 'layers/control/bwr_control.js',
  'engines/bwr/bwr_vessel.js', 'engines/bwr/bwr_recirculation.js', 'engines/bwr/bwr_safety_systems.js',
  'engines/bwr/bwr_instruments.js', 'engines/bwr/bwr_engine.js'
].concat(['water', 'vtable', 'geometry', 'core', 'loop', 'kinetics', 'fuel', 'reactor', 'sources',
  'sg', 'turbine', 'relief', 'condenser', 'cvcs', 'eccs', 'afw', 'damage', 'protection',
  'pressurizer', 'dumpctl', 'break', 'containment', 'rhr', 'true_state', 'instruments',
  'feedwater', 'engine', 'shell'].map(function (f) { return 'engines/pwr2/pwr2_' + f + '.js'; }))
 .concat(['layers/control/control_kernel.js', 'layers/instructor_layer.js',
          'layers/simulation_service.js']);

/* [label, file, from, to] — each a defect this gate must see */
var MUTATIONS = [
  ['flow converted at RCS density, not the tank\'s', 'engines/pwr2/pwr2_cvcs.js',
   'W.rho_l(T, P_ATM_MPA)', 'W.rho_l(T, P_mpa)'],
  ['stream enthalpy 100 degC too hot', 'engines/pwr2/pwr2_cvcs.js',
   'h: W.h_l(T, P_mpa)', 'h: W.h_l(T + 100, P_mpa)'],
  ['temperature setting ignored', 'engines/pwr2/pwr2_cvcs.js',
   'var T = (cwi.temp_f - 32) * 5 / 9;', 'var T = 20;'],
  ['boron setting ignored (always 0 ppm)', 'engines/pwr2/pwr2_cvcs.js',
   'ppm: cwi.boron_ppm };', 'ppm: 0 };'],
  ['flow setting ignored', 'engines/pwr2/pwr2_cvcs.js',
   'gpmToKgs(cwi.flow_gpm, W.rho_l', 'gpmToKgs(17.5, W.rho_l'],
  ['boron term drops re-concentration (mass-only dilution)', 'engines/pwr2/pwr2_cvcs.js',
   'dt * kgs * (ppm - cv.boron_ppm) / M;', 'dt * kgs * ppm / M;'],
  ['stream never reaches the plant (no source)', 'engines/pwr2/pwr2_engine.js',
   'if (cwS.kgs > 0) srcs.push(', 'if (false) srcs.push('],
  ['boron never mixed', 'engines/pwr2/pwr2_engine.js',
   'CV.mixBoronStream(eng.cv, sys.M_total, cwS.kgs, cwS.ppm, dt);', ''],
  ['stream survives a station blackout', 'engines/pwr2/pwr2_engine.js',
   'if (!acAvail || sys.beyond_model === true) cwS.kgs = 0;', 'if (sys.beyond_model === true) cwS.kgs = 0;'],
  ['stream survives the charging pump being stopped', 'engines/pwr2/pwr2_engine.js',
   'if (eng._chargingPumpOn === false || eng.cv.isolated) cwS.kgs = 0;', ''],
  ['clear does nothing', 'engines/pwr2/pwr2_shell.js',
   "else if (c.failure_id === 'cold_water_injection') { e.cwi = null; e._cwiKgs = 0; }",
   "else if (c.failure_id === 'cold_water_injection') { }"],
  ['detector never lists it', 'engines/pwr2/pwr2_shell.js',
   "if (eng.cwi) out.push('cold_water_injection');", ''],
  ['save drops the settings', 'engines/pwr2/pwr2_shell.js',
   'cwi: e.cwi || null, _cwiKgs', 'cwi: null, _cwiKgs'],
  ['engine-door clamp removed', 'engines/pwr2/pwr2_shell.js',
   'cw[m.key] = Math.max(Math.min(m.min, m.max), Math.min(Math.max(m.min, m.max), v));', 'cw[m.key] = v;'],
  ['flow ceiling typed, not derived from CVCS', 'engines/pwr2/pwr2_shell.js',
   'c.max = +CVm.charging_max_gpm().toFixed(1);', 'c.max = 100;'],
  ['kernel does not forward params', 'layers/control/control_kernel.js',
   'if (params) fwd.params = Object.assign({}, params);', ''],
  ['kernel re-inject resets unsent settings to default', 'layers/control/control_kernel.js',
   'if (!isFinite(v)) v = prev && isFinite(prev[m.key]) ? prev[m.key] : m.default;',
   'if (!isFinite(v)) v = m.default;'],
  ['kernel save drops params', 'layers/control/control_kernel.js',
   'if (f.params) o.params = Object.assign({}, f.params);   /* absent in older saves',
   '/* absent in older saves']
];

var argv = process.argv.slice(2);
var MUTANT = null;
argv.forEach(function (a) { if (a.indexOf('--mutant=') === 0) MUTANT = +a.slice(9); });
var QUIET = MUTANT !== null;

function load() {
  FILES.forEach(function (f) {
    var src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    if (MUTANT !== null && MUTATIONS[MUTANT][1] === f) {
      var m = MUTATIONS[MUTANT];
      if (src.indexOf(m[2]) === -1) throw new Error('mutation anchor not found: ' + m[0]);
      src = src.split(m[2]).join(m[3]);
    }
    (0, eval)(src);
  });
  return globalThis.RD;
}

var rec = [];
function ck(name, ok, note) {
  rec.push({ name: name, ok: !!ok });
  if (!QUIET) console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
}
function head(s) { if (!QUIET) console.log('\n' + s); }
var F = function (c) { return (c * 9 / 5 + 32).toFixed(1) + ' degF (' + c.toFixed(1) + ' degC)'; };

var RD;
try { RD = load(); } catch (e) {
  if (QUIET) { console.log(JSON.stringify({ fail: 1, threw: String(e.message) })); process.exit(0); }
  throw e;
}
var SH = RD.pwr2.shell, CV = RD.pwr2.cvcs, W = RD.pwr2.water, S = RD.pwr2.sources, CORE = RD.pwr2.core;
var DT = 0.02;
function mk(ic) { return new SH.PWR2Engine({ initial_state: ic || 'hot_full_power' }); }
function run(e, sec) { var ts; for (var i = 0, n = Math.round(sec / DT); i < n; i++) ts = e.step(DT); return ts; }
function inj(e, p) { e.applyCommand({ action: 'inject_failure', failure_id: 'cold_water_injection', params: p }); }
/* a group that THROWS records a red check — a throw that silently dropped its checks would
 * leave the clean run green on fewer checks (and a mutant that throws must read as caught) */
function wrapErr(fn) { try { return fn(); } catch (e) { ck('group threw: ' + String(e && e.message).slice(0, 120), false); return null; } }

/* ------------------------------------------------------------------ K: catalog + kernel */
head('K -- CATALOG AND KERNEL PARAMS');
wrapErr(function () {
  var e = mk(), cfg = e.getProtectionConfig(), row = cfg.failures.cold_water_injection;
  var pm = row && row.params_meta, by = {};
  (pm || []).forEach(function (m) { by[m.key] = m; });
  var fmax = +CV.CVCS.charging_max_gpm().toFixed(1);
  ck('the row is on the PWR2 menu with three settings (degF, ppm, gpm)',
     pm && pm.length === 3 && by.temp_f && by.temp_f.unit === '°F' && by.boron_ppm.unit === 'ppm' &&
     by.flow_gpm.unit === 'gpm', pm ? pm.map(function (m) { return m.key + ' ' + m.min + '-' + m.max + ' ' + m.unit; }).join('; ') : 'missing');
  ck('flow ceiling = this plant\'s three-pump charging maximum (180 gpm Ginna, volume-scaled), ' +
     'boron ceiling = CVCS.boric_acid_ppm, temperature 40-212 degF',
     by.flow_gpm && by.flow_gpm.max === fmax && by.boron_ppm.max === CV.CVCS.boric_acid_ppm &&
     by.temp_f.min === 40 && by.temp_f.max === 212,
     'flow max ' + (by.flow_gpm && by.flow_gpm.max) + ' gpm vs ' + fmax);
  var cat = new RD.ControlLayer(e, cfg).getFailureCatalog().filter(function (f) { return f.id === 'cold_water_injection'; })[0];
  ck('getFailureCatalog publishes params_meta (the Failures tab reads it)', cat && cat.params_meta && cat.params_meta.length === 3);
  var pwr1 = RD.PWREngine ? new RD.PWREngine({}) : null;
  ck('the retired engine does not offer it (pwr2_only)',
     pwr1 && pwr1.getProtectionConfig && !pwr1.getProtectionConfig().failures.cold_water_injection,
     pwr1 ? 'hidden' : 'no PWREngine');

  var L = new RD.ControlLayer(e, cfg);
  L.injectFailure({ action: 'inject_failure', failure_id: 'cold_water_injection', params: { temp_f: 70, boron_ppm: 9999, flow_gpm: 999 } });
  var lp = L.getActiveFailures()[0].params;
  ck('the kernel clamps each setting to its row (9999 ppm -> 2500, 999 gpm -> ' + fmax + ')',
     lp.boron_ppm === CV.CVCS.boric_acid_ppm && lp.flow_gpm === fmax && lp.temp_f === 70, JSON.stringify(lp));
  ck('...and the engine holds the SAME settings the kernel reports',
     e.eng.cwi && e.eng.cwi.temp_f === 70 && e.eng.cwi.boron_ppm === lp.boron_ppm && e.eng.cwi.flow_gpm === lp.flow_gpm,
     JSON.stringify(e.eng.cwi));
  L.injectFailure({ action: 'inject_failure', failure_id: 'cold_water_injection', params: { boron_ppm: 300 } });
  lp = L.getActiveFailures()[0].params;
  ck('a re-inject that moves ONE setting keeps the other two',
     lp.boron_ppm === 300 && lp.temp_f === 70 && lp.flow_gpm === fmax && e.eng.cwi.boron_ppm === 300 &&
     e.eng.cwi.temp_f === 70 && L.getActiveFailures().length === 1, JSON.stringify(lp));
  var st = JSON.parse(JSON.stringify(L.saveState()));
  var L2 = new RD.ControlLayer(mk(), cfg);
  L2.loadState(st);
  var lp2 = L2.getActiveFailures()[0] && L2.getActiveFailures()[0].params;
  ck('the kernel save/load round trip keeps the settings',
     lp2 && lp2.boron_ppm === 300 && lp2.temp_f === 70 && lp2.flow_gpm === fmax, JSON.stringify(lp2));

  var e2 = mk();
  inj(e2, { temp_f: -50, boron_ppm: -5, flow_gpm: 1e6 });
  ck('the engine door clamps a caller that skips the kernel',
     e2.eng.cwi.temp_f === 40 && e2.eng.cwi.boron_ppm === 0 && e2.eng.cwi.flow_gpm === fmax, JSON.stringify(e2.eng.cwi));
  var e3 = mk();
  e3.applyCommand({ action: 'inject_failure', failure_id: 'cold_water_injection' });
  ck('no settings = the row defaults (40 degF, 0 ppm, Ginna\'s 120 gpm dilution rate volume-scaled)',
     e3.eng.cwi.temp_f === 40 && e3.eng.cwi.boron_ppm === 0 &&
     e3.eng.cwi.flow_gpm === +(120 * CV.volumeScale()).toFixed(1), JSON.stringify(e3.eng.cwi));
});

/* ------------------------------------------------------------------ S: the stream */
head('S -- THE STREAM: mass rate, enthalpy, conservation');
wrapErr(function () {
  /* capture what the engine hands Layer 4 */
  var captured = [];
  var real = S.stepPlant;
  S.stepPlant = function (sys, dt, d) {
    (d && d.sources || []).forEach(function (s) { if (s.tag === 'cold_water_injection') captured.push({ m: s.mdot, h: s.h, P: sys.P, dt: dt }); });
    return real(sys, dt, d);
  };
  var e = mk();
  run(e, 2);
  inj(e, { temp_f: 70, boron_ppm: 0, flow_gpm: 26.3 });
  captured.length = 0;
  run(e, 10);
  S.stepPlant = real;
  var T = (70 - 32) * 5 / 9;
  var want = 26.3 / 264.172 / 60 * W.rho_l(T, 0.101325);
  var c0 = captured[0] || { m: NaN, h: NaN, P: NaN };
  ck('26.3 gpm at 70 degF is ' + want.toFixed(4) + ' kg/s on the cold leg (volume at the tank, PD pump)',
     captured.length === 500 && Math.abs(c0.m - want) < 1e-12, c0.m + ' kg/s, ' + captured.length + ' steps');
  ck('...arriving as compressed liquid at 70 degF and RCS pressure',
     Math.abs(c0.h - W.h_l(T, c0.P)) < 1e-9, c0.h.toFixed(3) + ' kJ/kg');
  var sum = captured.reduce(function (a, c) { return a + c.m * c.dt; }, 0);
  ck('the published running total is exactly the mass handed to the plant',
     Math.abs(e.eng.cwi.injected_kg - sum) < 1e-9, sum.toFixed(3) + ' kg in 10 s');

  /* THE CONSERVATION CORE, fed the engine's own captured stream (mdot, h). A 4-node ring at
   * 2235 psia: MASS — the stream alone must add exactly its kg; ENERGY — the stream in at n1
   * and an equal sink at n3's own enthalpy (so pressure holds), dU must equal
   * SUM mdot*(h_in - h_n3)*dt. U is INTERNAL energy (pwr2_core header: SUM m*h - P*V). */
  function ring() {
    var nodes = [];
    for (var k = 0; k < 4; k++) nodes.push({ id: 'n' + k, V: 2.0, h: 1250 });
    return CORE.createSystem({ nodes: nodes, P: 15.41 });
  }
  function flows(sys) { var f = []; for (var k = 0; k < 4; k++) f.push({ from: 'n' + k, to: 'n' + ((k + 1) % 4), mdot: 150 }); return f; }
  var rM = ring(), M0r = CORE.totalMass(rM);
  for (var i = 0; i < 100; i++) CORE.step(rM, DT, { flows: flows(rM), sources: [{ node: 'n1', mdot: c0.m, h: c0.h }] });
  var mIn = c0.m * 100 * DT;
  ck('MASS: the conservation core gains exactly the stream\'s kg (2 s)',
     Math.abs((CORE.totalMass(rM) - M0r) - mIn) < 1e-3,   /* the core gate's own closure tolerance (run_pwr2_core §3) */ (CORE.totalMass(rM) - M0r).toFixed(6) + ' vs ' + mIn.toFixed(6) + ' kg');
  var rE = ring(), U0r = CORE.internalEnergy(rE), eIn = 0;
  for (i = 0; i < 500; i++) {
    var h3 = rE.nodes[3].h;
    CORE.step(rE, DT, { flows: flows(rE), sources: [{ node: 'n1', mdot: c0.m, h: c0.h }, { node: 'n3', mdot: -c0.m, h: h3 }] });
    eIn += c0.m * (c0.h - h3) * DT;
  }
  var dUr = CORE.internalEnergy(rE) - U0r;
  ck('ENERGY: cold in, hot out — internal energy falls by exactly the enthalpy carried (10 s, within 2 %)',
     eIn < 0 && Math.abs(dUr - eIn) / Math.abs(eIn) < 0.02, dUr.toFixed(1) + ' vs ' + eIn.toFixed(1) + ' kJ');

  /* boron: the stream's term alone, on a growing mass */
  var cv = { boron_ppm: 700 }, M = 16000, kg = 1.6, Bm0 = M * 700, bIn = 0;
  for (var j = 0; j < 30000; j++) { CV.mixBoronStream(cv, M, kg, 2500, DT); M += kg * DT; bIn += kg * 2500 * DT; }
  ck('BORON: M*C grows by exactly the boron the stream carried (600 s of 2500 ppm)',
     Math.abs((M * cv.boron_ppm - Bm0) - bIn) / bIn < 1e-3,
     ((M * cv.boron_ppm - Bm0) / bIn).toFixed(6) + ' of carried');

  /* engine level: at hot full power nothing else moves boron (matched lineup), so the whole
   * change must be the stream's: ln(C1/C0) = -SUM kgs*dt/M for unborated water */
  var eB = mk(); run(eB, 2);
  var C0 = eB.eng.cv.boron_ppm, pred = 0;
  inj(eB, { temp_f: 70, boron_ppm: 0, flow_gpm: 26.3 });
  for (i = 0; i < 15000; i++) { var Mn = eB.eng.sys.M_total; eB.step(DT); pred += -eB.eng._cwiKgs * DT / Mn; }
  var got = Math.log(eB.eng.cv.boron_ppm / C0);
  ck('engine boron follows the stream\'s own dilution law over 5 min at HFP (within 1 %)',
     Math.abs(got - pred) / Math.abs(pred) < 0.01,
     C0.toFixed(2) + ' -> ' + eB.eng.cv.boron_ppm.toFixed(2) + ' ppm; ln ratio ' + got.toFixed(5) + ' vs ' + pred.toFixed(5));
  var eM = mk(); run(eM, 2);
  var Cm = eM.eng.cv.boron_ppm;
  inj(eM, { temp_f: 70, boron_ppm: Cm, flow_gpm: 26.3 });
  run(eM, 120);
  ck('water AT the RCS concentration adds inventory and moves boron by nothing',
     Math.abs(eM.eng.cv.boron_ppm - Cm) < 1e-6 && eM.eng.cwi.injected_kg > 150,
     (eM.eng.cv.boron_ppm - Cm).toExponential(2) + ' ppm after ' + eM.eng.cwi.injected_kg.toFixed(0) + ' kg');
});

/* ------------------------------------------------------------------ A: each setting acts */
head('A -- EACH SETTING ACTS; CLEAR; BLACKOUT; SAVE/LOAD');
wrapErr(function () {
  function ride(p, sec, ic) { var e = mk(ic || 'hot_zero_power'); run(e, 2); var b0 = e.eng.cv.boron_ppm; inj(e, p); var ts = run(e, sec); return { e: e, ts: ts, b0: b0 }; }
  var cold = ride({ temp_f: 40, boron_ppm: 719, flow_gpm: 26.3 }, 120);
  var warm = ride({ temp_f: 200, boron_ppm: 719, flow_gpm: 26.3 }, 120);
  var tcC = cold.ts.tcold_c, tcW = warm.ts.tcold_c;
  ck('TEMPERATURE acts: 40 degF water leaves the cold leg colder than 200 degF water (HZP, 2 min)',
     tcW - tcC > 0.5, 'Tcold ' + F(tcC) + ' vs ' + F(tcW) + ', delta ' + ((tcW - tcC) * 9 / 5).toFixed(2) + ' degF');
  var dil = ride({ temp_f: 70, boron_ppm: 0, flow_gpm: 26.3 }, 300);
  var bor = ride({ temp_f: 70, boron_ppm: 2500, flow_gpm: 26.3 }, 300);
  var dDil = dil.e.eng.cv.boron_ppm - dil.b0, dBor = bor.e.eng.cv.boron_ppm - bor.b0;
  ck('BORON acts: 0 ppm dilutes and 2500 ppm borates (HZP, 5 min)',
     dDil < -10 && dBor > 25, dDil.toFixed(1) + ' / +' + dBor.toFixed(1) + ' ppm');
  ck('...and the reactivity moves with it, opposite signs',
     dil.ts.reactivity_pcm > -1137 + 100 && bor.ts.reactivity_pcm < -1137 - 200,
     dil.ts.reactivity_pcm.toFixed(0) + ' / ' + bor.ts.reactivity_pcm.toFixed(0) + ' pcm (from about -1137)');
  var lo = ride({ temp_f: 70, boron_ppm: 0, flow_gpm: 8.8 }, 300);
  var dLo = lo.e.eng.cv.boron_ppm - lo.b0;
  ck('FLOW acts: 26.3 gpm dilutes ~3x as fast as 8.8 gpm (within 8 %)',
     Math.abs(dDil / dLo / (26.3 / 8.8) - 1) < 0.08, (dDil / dLo).toFixed(3) + 'x vs ' + (26.3 / 8.8).toFixed(3));
  var z = ride({ temp_f: 70, boron_ppm: 0, flow_gpm: 0 }, 60);
  ck('...and 0 gpm is no stream (listed, nothing delivered)',
     z.e.eng.cwi.injected_kg === 0 && Math.abs(z.e.eng.cv.boron_ppm - z.b0) < 1e-9 &&
     z.e.getActiveFailures().indexOf('cold_water_injection') >= 0);

  /* clear */
  var eC = dil.e;
  ck('listed while injected', eC.getActiveFailures().indexOf('cold_water_injection') >= 0);
  eC.applyCommand({ action: 'clear_failure', failure_id: 'cold_water_injection' });
  run(eC, 1);
  var bC = eC.eng.cv.boron_ppm; run(eC, 60);
  ck('CLEAR stops the stream: not listed, no flow, boron stands still',
     eC.getActiveFailures().indexOf('cold_water_injection') < 0 && eC.eng._cwiKgs === 0 &&
     Math.abs(eC.eng.cv.boron_ppm - bC) < 1e-6, 'boron moved ' + (eC.eng.cv.boron_ppm - bC).toExponential(2) + ' ppm in 60 s');
  var eK = mk(); inj(eK, { flow_gpm: 10 });
  eK.applyCommand({ action: 'clear_all_failures' });
  ck('clear_all_failures clears it too', eK.eng.cwi === null && eK.getActiveFailures().indexOf('cold_water_injection') < 0);

  /* blackout: the stream rides the charging pumps */
  var eS = mk('hot_zero_power'); run(eS, 2);
  eS.applyCommand({ action: 'inject_failure', failure_id: 'station_blackout' });
  inj(eS, { temp_f: 70, boron_ppm: 0, flow_gpm: 26.3 });
  run(eS, 30);
  ck('a station blackout stops it (the charging pumps are vital loads)', eS.eng.cwi.injected_kg === 0,
     eS.eng.cwi.injected_kg.toFixed(2) + ' kg in 30 s');

  /* the board's own lever: the stream rides the charging pump */
  var eP = mk('hot_zero_power'); run(eP, 2);
  inj(eP, { temp_f: 70, boron_ppm: 0, flow_gpm: 26.3 }); run(eP, 10);
  var kgP = eP.eng.cwi.injected_kg;
  eP.applyCommand({ action: 'set_charging_pump', running: false });
  run(eP, 30);
  ck('stopping the charging pump stops it (the board lever, Ginna §15.4.4.1 "isolating this source")',
     kgP > 10 && eP.eng.cwi.injected_kg === kgP && eP.getActiveFailures().indexOf('cold_water_injection') >= 0,
     kgP.toFixed(1) + ' kg before, +' + (eP.eng.cwi.injected_kg - kgP).toFixed(2) + ' kg in 30 s after');

  /* save/load round trip, bit-exact continuation */
  var eA = mk(); run(eA, 2); inj(eA, { temp_f: 55, boron_ppm: 120, flow_gpm: 12.5 }); run(eA, 30);
  var sv = eA.saveState();
  var eB2 = mk(); eB2.loadState(JSON.parse(JSON.stringify(sv)));
  ck('save/load keeps the settings, the running total and the Failures-tab row',
     eB2.eng.cwi && eB2.eng.cwi.temp_f === 55 && eB2.eng.cwi.boron_ppm === 120 && eB2.eng.cwi.flow_gpm === 12.5 &&
     eB2.eng.cwi.injected_kg === eA.eng.cwi.injected_kg && eB2.getActiveFailures().indexOf('cold_water_injection') >= 0,
     JSON.stringify(eB2.eng.cwi));
  run(eA, 20); run(eB2, 20);
  ck('...and the restored plant continues bit-exact (boron, mass, running total after 20 s)',
     eA.eng.cv.boron_ppm === eB2.eng.cv.boron_ppm && eA.eng.sys.M_total === eB2.eng.sys.M_total &&
     eA.eng.cwi.injected_kg === eB2.eng.cwi.injected_kg,
     (eA.eng.cv.boron_ppm - eB2.eng.cv.boron_ppm).toExponential(2) + ' ppm');
  var old = eA.saveState(); delete old.state.scalars.cwi; delete old.state.scalars._cwiKgs;
  var eO = mk(); eO.loadState(old);
  ck('an old save without the field loads with no injection', !eO.eng.cwi && eO.getActiveFailures().indexOf('cold_water_injection') < 0);
});

/* ------------------------------------------------------------------ F: full stack */
head('F -- FULL STACK (M4+M5+M6, SimulationService, free-play lineup)');
wrapErr(function () {
  function stack(ic, p, mins, stopAtTrip) {
    var svc = new RD.SimulationService({ seed: 4242 });
    svc.selectPlant('pwr2', ic); svc.running = true; svc.timeAcceleration = 10; svc.attentionStops = false;
    var s = svc.tick();
    var r = svc.handleCommand({ action: 'inject_failure', failure_id: 'cold_water_injection', params: p });
    var t0 = svc.simTime, al = {}, crit = null, trip = null, why = null, hr1 = 0, n = 0;
    while (svc.simTime - t0 < mins * 60) {
      s = svc.tick();
      var t = (svc.simTime - t0) / 60;
      (s.alarms || []).forEach(function (a) { var id = a.id || a; if (a.state && a.state === 'clear') return; if (al[id] === undefined) al[id] = t; });
      if (crit === null && s.true_state.reactivity_pcm > 0) crit = t;
      if (trip === null && s.rps_state && s.rps_state.scrammed) { trip = t; why = s.rps_state.last_trip_reason; if (stopAtTrip) break; }
      n++; if (s.instruments.pzr_level !== s.true_state.pzr_level_pct) hr1++;
    }
    return { r: r, al: al, crit: crit, trip: trip, why: why, hr1: hr1 / n, s: s,
             listed: (s.active_failures || []).some(function (f) { return f.id === 'cold_water_injection' && f.params && f.params.flow_gpm === p.flow_gpm; }) };
  }
  var h = stack('hot_full_power', { temp_f: 70, boron_ppm: 0, flow_gpm: 17.5 }, 12, true);
  ck('HFP, 17.5 gpm of 70 degF unborated water: accepted through the service and listed with its settings',
     !(h.r && h.r.type === 'error') && h.listed);
  ck('...PZR LEVEL ABOVE PROGRAM comes first, then the high-level reactor trip at 6-11 min ' +
     '(Ginna §15.5: ~6 min to the high-level trip at <150 gpm, scaled 21.9 gpm here)',
     h.al.pzr_level_dev_high !== undefined && h.trip !== null && h.al.pzr_level_dev_high < h.trip &&
     h.trip > 6 && h.trip < 11 && /pzr_level/.test(String(h.why)),
     'alarm ' + (h.al.pzr_level_dev_high || NaN).toFixed(2) + ' min, trip ' + (h.trip || NaN).toFixed(2) + ' min (' + h.why + ')');
  ck('HR1: the board level is the instrument channel, not the truth (differs on ' + (h.hr1 * 100).toFixed(0) + ' % of samples)',
     h.hr1 > 0.9);
  var z = stack('hot_zero_power', { temp_f: 70, boron_ppm: 0, flow_gpm: 17.5 }, 45, false);
  ck('HZP, 17.5 gpm unborated: the core reaches criticality at 30-46 min (measured 37.7) — Ginna\'s ' +
     '10 % dilution at its 120 gpm takes "about 25 minutes" (§15.4.4.4.5.2); this plant\'s scaled stream takes ~26.5 for the same fraction',
     z.crit !== null && z.crit > 30 && z.crit < 46, 'critical at ' + (z.crit || NaN).toFixed(2) + ' min');
  ck('...and the board cues it first: PZR LEVEL ABOVE PROGRAM well before criticality',
     z.al.pzr_level_dev_high !== undefined && z.al.pzr_level_dev_high < z.crit - 20,
     'alarm at ' + (z.al.pzr_level_dev_high || NaN).toFixed(2) + ' min');
});

var fail = rec.filter(function (r) { return !r.ok; }).length, pass = rec.length - fail;

if (QUIET) { console.log(JSON.stringify({ fail: fail, names: rec.filter(function (r) { return !r.ok; }).map(function (r) { return r.name.slice(0, 60); }) })); process.exit(0); }

if (fail > 0) {
  console.log('  run_pwr2_cold_water: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- the clean run is red.');
  process.exit(1);
}
console.log('\n' + '='.repeat(70));
console.log('  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
console.log('='.repeat(70));
var blind = 0, sel = MUT.select(MUTATIONS);
sel.forEach(function (m) {
  var i = MUTATIONS.indexOf(m);
  var out = cp.spawnSync(process.execPath, [__filename, '--mutant=' + i], { encoding: 'utf8', maxBuffer: 1 << 24 });
  var lines = String(out.stdout || '').trim().split('\n'), res = null;
  try { res = JSON.parse(lines[lines.length - 1]); } catch (e) { res = { fail: 0, threw: 'unparsed: ' + (out.stderr || '').slice(0, 200) }; }
  if (!(res.fail > 0)) { blind++; console.log('  BLIND TO  ' + m[0] + (res.threw ? '  (' + res.threw + ')' : '') + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0].padEnd(58) + res.fail + ' red' + (res.threw ? ' (threw: ' + res.threw + ')' : ''));
});
console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (sel.length - blind) + '/' + sel.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_cold_water: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit(blind > 0 ? 1 : 0);
