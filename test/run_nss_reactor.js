/* run_nss_reactor.js: gate for the NS Savannah reactor (engines/nss/nss_reactor.js), engine step 1, part B.
 *
 * Limits are those of NSS_ENGINE_SPEC.md 11, written before the engine was run; the ship's numbers are retyped here, not
 * read from the engine's data. "study" lines are reports and cannot fail. A DECLARED MISS is a test the engine fails, with its
 * value and its cause: the runner goes red if that value moves either way, better or worse.
 * After the clean run every fault in FAULTS is put into the source in turn. Each must turn a check red, and every check must
 * be turned red by some fault.
 *
 * Run: node test/run_nss_reactor.js        (--no-mutations to skip the faults: forced non-zero, never a baseline)
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var DIR = path.join(__dirname, '..', 'engines', 'nss');
var SRC = {
  data: fs.readFileSync(path.join(DIR, 'nss_data_reactor.js'), 'utf8').replace(/\r\n/g, '\n'),
  engine: fs.readFileSync(path.join(DIR, 'nss_reactor.js'), 'utf8').replace(/\r\n/g, '\n')
};
function load(data, engine) {
  var rt = {}, tail = "(typeof globalThis !== 'undefined' ? globalThis : this)";
  [data, engine].forEach(function (s) { new Function('ROOT', s.split(tail).join('(ROOT)'))(rt); });
  return rt.RD.nss.reactor;
}

var C = function (f) { return (f - 32) / 1.8; }, MPA = function (g) { return (g + 14.696) * 6.894757e-3; };
var LAM = [3.0890, 1.1566, 0.3057, 0.1134, 0.0306, 0.0125], BET = [0.000354, 0.001, 0.002958, 0.001431, 0.001543, 0.000223],
    B = 0.007509, LIFE = 2.7e-5;

/* +dollars at 10 MW, coolant held, 10 s in 1e-5 s steps (Heun), nothing taken from the module: heat to the water in kJ, peak MW.
 * Fuel 5.0 F/MW mean and 5.7 s, power 43.6/56.4, Doppler -0.33/-0.81e-5 x 1.41, the six decay heat groups of ML050910161. */
var DH0 = [0.0268319, 0.0193747, 0.00772324, 0.00597980, 0.00179550, 0.00077507], DHL = [0.0303948, 0.00130630, 0.0000794659, 0.000004476, 3.2932e-7, 2.7328e-8];
function reference(dollars) {
  var h = 1e-5, n = 15, y = new Float64Array(n), a = new Float64Array(n), b = new Float64Array(n), z = new Float64Array(n), f0 = 0, pk = 10, i, j, k;
  y[0] = 10; for (j = 0; j < 6; j++) { y[1 + j] = BET[j] / LAM[j] / LIFE * 10; y[7 + j] = DH0[j] * 10; f0 += DH0[j]; }
  y[13] = 10 * 0.436 * 10; y[14] = 10 * 0.564 * 10;         /* rise over the water, F: 10 F/MW in each half of the fuel */
  var r2 = y[13], r3 = y[14], E = 0;
  function rate(v, o) {
    var S = 0, q = v[0] * (1 - f0), m, rho = dollars * B - 1.41e-5 * (0.33 * (v[13] - r2) + 0.81 * (v[14] - r3));
    for (m = 0; m < 6; m++) { S += LAM[m] * v[1 + m]; q += v[7 + m]; o[1 + m] = BET[m] / LIFE * v[0] - LAM[m] * v[1 + m]; o[7 + m] = DHL[m] * (DH0[m] * v[0] - v[7 + m]); }
    o[0] = (rho - B) / LIFE * v[0] + S;
    o[13] = (4.36 * q - v[13]) / 5.7; o[14] = (5.64 * q - v[14]) / 5.7;
  }
  for (i = 0; i < 1e6; i++) {
    rate(y, a); for (k = 0; k < n; k++) z[k] = y[k] + h * a[k];
    rate(z, b); E += h * 50 * (y[13] + y[14] + z[13] + z[14]);  /* 100 kW per F in each half, mean of the two ends */
    for (k = 0; k < n; k++) y[k] += h / 2 * (a[k] + b[k]);
    if (y[0] > pk) pk = y[0];
  }
  return { e: E, pk: pk };
}
var REF15 = reference(1.5);

function suite(R, say) {
  var rec = [];
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(6) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + +want.toFixed(4) + ' +-' + +tol.toPrecision(3) + ' ' + unit + ')'); }
  function note(id, text) { if (say) console.log('  study ' + id.padEnd(6) + text); }
  function f(v) { return Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(2) : v.toFixed(3); }
  function flat(tf, psig) { var t = C(tf); return { pass2: { in_c: t, out_c: t }, pass3: { in_c: t, out_c: t }, pressure_mpa: MPA(psig === undefined ? 1735 : psig) }; }
  function withRods(d, o) { return Object.assign({}, d, { rods: o }); }
  function run(s, d, secs, dt) { var o, n = Math.round(secs / dt); for (var i = 0; i < n; i++) o = R.step(s, dt, d); return o; }
  /* A cold clean core at one temperature, fuel as the water. */
  function rhoAt(tf, rods) {
    var d = flat(tf), s = R.create({ power_mw: 1e-9, rods: rods, drivers: d });
    return R.reactivity(s, d);
  }

  /* ------------------------------------------------------------ steady points (11.1) */
  near('S6a', 'critical point the core is fitted to, 85 F, E 58 D 16.5 (fit), cents', rhoAt(85, { E: 58, D: 16.5 }).total, 0, 16, 'cents');
  near('S6', 'critical at 505 F, E 58 D 58 C 28, cents', rhoAt(505, { E: 58, D: 58, C: 28 }).total, 0, 16, 'cents');
  note('S6b', 'same, by temperature, cents: ' + [[178, { E: 58, D: 20.75 }], [346, { E: 58, D: 40.25 }], [423, { E: 58, D: 58, C: 13.5 }]]
    .map(function (p) { return p[0] + ' F ' + rhoAt(p[0], p[1]).total.toFixed(1); }).join(', ') + ' (spec: -10, -66, -42)');
  /* DECLARED MISS. Limit +-16. Cause (spec 11.1 S6c, 13): rod worth changes with pattern and version 1 has one curve a group.
   * One rule for C and D against A was tried and cannot fit both this point and the ship's A calibration.
   * The spec prints 32: its paper model stops the defect at 506 F (-5.4 cents) and joins A's points with straight lines (+2.7). */
  var c6 = rhoAt(508, { A: 30.5, C: 9.9, D: 58, E: 58 }).total, S6C = 29.5;
  ck('S6c', 'DECLARED MISS, limit 16: 508 F, A 30.5 C 9.9 D 58 E 58, cents', Math.abs(c6) > 16 && Math.abs(c6 - S6C) <= 1, f(c6) + ' (declared ' + S6C + ' +-1)');
  var hot = rhoAt(506, {}).total, cold = rhoAt(96, {}).total;
  near('S7', 'temperature defect 96 to 506 F, all feedback on, cents', cold - hot, 563, 25, 'cents');
  var down = -rhoAt(85, {}).total * B;
  ck('S8', 'all rods in at 85 F, % dk below critical', down >= 2, f(down) + ' (at least 2)');
  function atPower(mw) {   /* 495.7 / 520.3 F at 80 MW, 88 % of the flow through the fuel, 43.6 / 56.4 power */
    var a = 508 - 12.3 * mw / 80, r = 24.6 * mw / 80 / 0.88, b = a + 0.436 * r;
    var d = { pass2: { in_c: C(a), out_c: C(b) }, pass3: { in_c: C(b), out_c: C(a + r) }, pressure_mpa: MPA(1735) };
    var q = R.reactivity(R.create({ power_mw: mw, drivers: d, rods: { A: 25.5 } }), d);
    return q.moderator + q.a_group + q.doppler;
  }
  near('S9', 'power coefficient at constant average temperature, 40 to 80 MW, cents per MW', (atPower(80) - atPower(40)) / 40, -1.2, 0.1, 'cents/MW');

  /* ------------------------------------------------------------ kinetics */
  [[8, 0.21], [16, 0.55], [24, 1.05]].forEach(function (p) {
    var d = flat(508), s = R.create({ power_mw: 80e-7, rods: { A: 25.5 }, drivers: d }); R.setCritical(s, d);
    var o = run(s, Object.assign({ external_cents: p[0] }, d), 240, 0.5);
    near('R1.' + p[0], 'startup rate at ' + p[0] + ' cents, decades per minute', o.startup_rate_dpm, p[1], 0.06 * p[1], 'dpm');
  });
  (function () {
    var v = [0.02, 0.5].map(function (dt) { var d = Object.assign({ external_cents: 24 }, flat(508)), s = R.create({ power_mw: 80e-7, rods: { A: 25.5 }, drivers: flat(508) }); R.setCritical(s, flat(508)); run(s, d, 100, 0.5); var p = s.power, o = R.step(s, dt, d); return o.startup_rate_dpm / (Math.log(s.power / p) / Math.LN10 * 60 / dt); });
    ck('K10', 'startup rate is decades per minute whatever the step', v.every(function (x) { return Math.abs(x - 1) < 1e-6; }), v.map(f).join(' and '));
  })();
  /* What void and pressure do to POWER, through step(): 20 s against the same cents given from outside. */
  (function () {
    function end(change) { var d = R.nominalDrivers(40), s = R.create({ power_mw: 40, rods: { A: 25.5 }, drivers: d }); R.setCritical(s, d); change(d); return run(s, d, 20, 0.5).fission_mw; }
    var v = end(function (d) { d.pass3.void_pct = 10; }), v0 = end(function (d) { d.external_cents = -10 * 1.7e-4 * 0.558 / B * 100; });
    ck('V1', '10 % void in pass 3 lowers power in step() by its 12.6 cents', v < 38 && Math.abs(v / v0 - 1) < 1e-6, v.toFixed(3) + ' MW from 40, wanted ' + v0.toFixed(3));
    var p = end(function (d) { d.pressure_mpa = MPA(1935); }), p0 = end(function (d) { d.external_cents = 6; });
    ck('V2', '200 psi more pressure raises power in step() by its 6 cents', p > 41 && Math.abs(p / p0 - 1) < 2e-3, p.toFixed(3) + ' MW from 40, wanted ' + p0.toFixed(3));
  })();
  /* The inhour equation, solved here, against 1 dollar with nothing to stop it. */
  (function () {
    var lo = 0, hi = 1000, i, w; for (i = 0; i < 200; i++) { w = (lo + hi) / 2; if (LIFE * w + BET.reduce(function (a, b, j) { return a + b * w / (w + LAM[j]); }, 0) > B) hi = w; else lo = w; }
    var a = R.advance(1, BET.map(function (b, j) { return b / LAM[j] / LIFE; }), 100, 1, 0), b2 = R.advance(a.P, a.C, 100, 1, 0);
    near('K1', '+1 dollar, growth over one 1 s step against the inhour root', Math.log(b2.P / a.P) / w, 1, 1e-4, 'ratio');
    var e = BET.map(function (b, j) { return b / LAM[j] / LIFE; }), P = 1, E = 0, c = e.slice(), h = 1e-5;   /* small steps, no exponential */
    for (i = 0; i < 50000; i++) { var S = 0, dP; for (var j = 0; j < 6; j++) S += LAM[j] * c[j]; dP = (-4 * B - B) / LIFE * P + S; for (j = 0; j < 6; j++) c[j] += h * (BET[j] / LIFE * P - LAM[j] * c[j]); E += h * P; P += h * dP; }
    var x = R.advance(1, e, -400, 0.5, 0);
    near('K2', '-4 dollars, one 0.5 s step against 50,000 plain steps, end power', x.P / P, 1, 2e-3, 'ratio');
    near('K3', '...and the energy released in it', x.mean * 0.5 / E, 1, 2e-3, 'ratio');
  })();
  (function () {
    function rise(cents, dt) {
      var d = R.nominalDrivers(10), s = R.create({ power_mw: 10, rods: { A: 25.5 }, drivers: d }), pk = 0, e = 0; R.setCritical(s, d);
      for (var t = 0; t < 10 - 1e-9; t += dt) { var o = R.step(s, dt, Object.assign({ external_cents: cents }, d)); pk = Math.max(pk, o.peak_mw); e += (o.heat_kw[0] + o.heat_kw[1]) * dt; }
      return { pk: pk, e: e, f: s.fuel_f[1], end: o.fission_mw, rho: o.rho_cents.total };
    }
    var out = [rise(100, 0.02), rise(100, 0.5)], big = [rise(150, 0.02), rise(150, 0.5)];
    ck('K4', '+1 dollar at 10 MW stays finite, and Doppler turns it', out.every(function (o) { return isFinite(o.end) && o.pk < 8000 && o.rho < 50; }),
       'peak ' + out[0].pk.toFixed(0) + ' MW, reactivity after 10 s ' + out[0].rho.toFixed(1) + ' cents');
    ck('K7', '+1.5 dollars, prompt critical: finite, and the heat agrees within 1 %', big.every(function (o) { return isFinite(o.end) && isFinite(o.pk); }) && Math.abs(big[1].e / big[0].e - 1) < 0.01,
       big[0].e.toFixed(0) + ' and ' + big[1].e.toFixed(0) + ' kJ in 10 s');
    near('K8', '...and the heat is that of a 1e-5 s calculation done here, both step sizes: worst ratio', big.map(function (o) { return o.e / REF15.e; }).sort(function (a, b) { return Math.abs(b - 1) - Math.abs(a - 1); })[0], 1, 0.02, 'ratio');
    near('K9', '...and the published peak inside a 0.5 s step is its peak (' + REF15.pk.toFixed(0) + ' MW)', big[1].pk / REF15.pk, 1, 0.05, 'ratio');
    near('K5', '...and 0.5 s steps give the same heat to the water as 0.02 s', out[1].e / out[0].e, 1, 0.01, 'ratio');
  })();
  (function () {   /* reading 30 counts/s of 1e5 at 1e-7 of full power */
    var s = R.create({ power_mw: 0, drivers: flat(85) }), p0 = s.power, o = run(s, flat(85), 600, 0.5);
    ck('K6', 'shut down cold core holds a source level', Math.abs(p0 / 3e-11 - 1) < 0.05 && Math.abs(o.fission_pct / 100 / p0 - 1) < 0.01, p0.toExponential(2) + ' of full power, after 10 min ' + (o.fission_pct / 100).toExponential(2));
  })();

  /* ------------------------------------------------------------ steady plant, step size, energy */
  (function () {
    var d = R.nominalDrivers(80), s = R.create({ power_mw: 80, rods: { A: 25.5, E: 50, D: 58, C: 12 }, drivers: d }), q = R.setCritical(s, d);
    note('fit', '80 MW with xenon at the clean hot critical pattern, C 12: excess must rise ' + q.off_fit_cents.toFixed(1) + ' cents, xenon 160 and the rest nearly all power defect');
    var o = run(s, d, 600, 0.5);
    near('P1', '80 MW, critical by the one constant, still 80 MW after 10 min', o.fission_mw, 80, 0.01, 'MW');
    near('P2', '...and all of it reaches the water', (o.heat_kw[0] + o.heat_kw[1]) / 1000, 80, 0.01, 'MW');
    near('P3', '...43.6 % of it in pass 2', o.heat_kw[0] / (o.heat_kw[0] + o.heat_kw[1]), 0.436, 1e-6, '');
    near('F1', 'mean fuel rise over the water, F per MW', ((o.fuel_c[0] + o.fuel_c[1]) - (d.pass2.in_c + d.pass2.out_c) / 2 - (d.pass3.in_c + d.pass3.out_c) / 2) * 1.8 / 2 / 80, 5.0, 0.01, 'F/MW');
  })();
  (function () {   /* no power to speak of: fuel follows a water step with one lag */
    var a = flat(508), b = flat(498), s = R.create({ power_mw: 1e-9, drivers: a }), o = run(s, b, 5.7, 0.1);
    near('F2', 'fuel lag: share of a water step left after 5.7 s', (o.fuel_c[0] - C(498)) / (C(508) - C(498)), Math.exp(-1), 0.003, '');
  })();
  function trip(dt, curve) {
    var d = R.nominalDrivers(80), s = R.create({ power_mw: 80, rods: { A: 25.5, E: 50, D: 58, C: 12 }, drivers: d, drop_curve: curve }), log = [], made = 0, out = 0, f0 = s.fuel_f.slice();
    R.setCritical(s, d);
    var n = Math.round(1 / dt), t = 0, o;
    for (var i = 0; t < 21 - 1e-9; i++) {
      var h0 = s.decay.reduce(function (x, y) { return x + y; }, 0);
      o = R.step(s, dt, i === n ? withRods(d, { drop: true }) : d); t = (i + 1) * dt;
      out += (o.heat_kw[0] + o.heat_kw[1]) * dt;
      if (Math.abs(t - Math.round(t * 2) / 2) < 1e-6) log.push([t, o.fission_mw, (o.heat_kw[0] + o.heat_kw[1]) / 1000, o.fuel_c[1]]);
      made += dt * 80e3 * (h0 + s.decay.reduce(function (x, y) { return x + y; }, 0)) / 2;
    }
    return { log: log, out: out, decay: made, dF: [s.fuel_f[0] - f0[0], s.fuel_f[1] - f0[1]], o: o };
  }
  (function () {
    var a = trip(0.02), b = trip(0.5), w = 0, wf = 0;
    a.log.forEach(function (x, i) { w = Math.max(w, Math.abs(b.log[i][1] / x[1] - 1)); wf = Math.max(wf, Math.abs(b.log[i][3] - x[3])); });
    ck('N1', '0.02 s and 0.5 s steps agree through a rod drop, power within 1 %', w < 0.01 && a.log.length === 42 && b.log.length === 42, (100 * w).toFixed(3) + ' %');
    ck('N2', '...and fuel temperature within 1 C', wf < 1, wf.toFixed(3) + ' C');
    ck('N3', '...and heat to the water within 0.5 %', Math.abs(b.out / a.out - 1) < 0.005, (100 * (b.out / a.out - 1)).toFixed(3) + ' %');
    /* Stored heat: 540 Btu/F a pass (1260). Heat out = made + given up by the fuel; fission after the drop from the log. */
    var fis = 0, i;
    var s80 = 80e3 * (1 - 0.06248), d = R.nominalDrivers(80), s = R.create({ power_mw: 80, rods: { A: 25.5, E: 50, D: 58, C: 12 }, drivers: d }); R.setCritical(s, d);
    for (i = 0; i < 1050; i++) { var p = s.power, o = R.step(s, 0.02, i === 50 ? withRods(d, { drop: true }) : d); fis += s80 * 0.01 * (p + s.power); }
    var bal = (fis + a.decay - 540 * 1.05506 * (a.dF[0] + a.dF[1])) / a.out;
    near('E1', 'energy through the drop: made plus fuel heat given up, over heat to the water', bal, 1, 0.01, 'ratio');
  })();

  /* ------------------------------------------------------------ round trip */
  (function () {
    var s = R.create({ power_mw: 1e-9, rods: { A: 25.5, E: 20 }, drivers: flat(508), history: { power_mw: 0 } }), z = R.reactivity(s, flat(508)).total, far = 0, i, T = 508, o;
    function go(to, psig) { while (Math.abs(T - to) > 1e-9) { T += Math.max(-2, Math.min(2, to - T)); o = R.step(s, 0.5, flat(T, psig)); far = Math.max(far, Math.abs(o.rho_cents.total - z)); } }
    o = run(s, withRods(flat(508), { group: { A: -1, E: -1 }, speed_in_min: 15 }), 120, 0.5); far = Math.abs(o.rho_cents.total - z);
    go(300, 900); go(540, 1900); go(508);
    o = run(s, withRods(flat(508), { group: { E: 1 }, speed_in_min: 15 }), 80, 0.5);
    o = run(s, withRods(flat(508), { group: { A: 1 }, speed_in_min: 15 }), 102, 0.5);
    ck('RT', 'round trip in temperature, pressure and rods returns to zero, cents', far > 200 && Math.abs(o.rho_cents.total - z) < 1e-4, (o.rho_cents.total - z).toExponential(1) + ' after going ' + far.toFixed(0) + ' away');
  })();

  /* ------------------------------------------------------------ the coefficients one at a time */
  (function () {
    function slope(a) { return (rhoAt(508.5, { A: a }).total - rhoAt(507.5, { A: a }).total); }
    ck('C1', 'whole coefficient at 508 F, A banked, inside the ship\'s 3.1 to 3.5 cents/F', -slope(25.5) >= 3.1 && -slope(25.5) <= 3.5, f(slope(25.5)));
    near('C2', '...with A in, the table\'s last point, cents/F', slope(0), -2.7, 0.05, 'cents/F');
    var d = flat(508), e = flat(508); e.pass2.void_pct = e.pass3.void_pct = 1;
    var s = R.create({ power_mw: 1e-9, drivers: d });
    near('C3', 'void, 1 % in both passes, dk', (R.reactivity(s, e).total - R.reactivity(s, d).total) * B / 100, -1.7e-4, 1e-8, 'dk');
    near('C4', 'pressure at 508 F, cents per psi', (R.reactivity(s, flat(508, 1835)).total - R.reactivity(s, d).total) / 100, 0.03, 1e-6, 'cents/psi');
    near('C5', 'pressure at 250 F, cents per psi (12.4)', (R.reactivity(s, flat(250, 1835)).total - R.reactivity(s, flat(250)).total) / 100, 0.009, 1e-6, 'cents/psi');
    var t = flat(508); t.pass2.in_c = C(500); t.pass2.out_c = C(516);
    near('C6', 'a pass reads the mean of its inlet and outlet: 500 and 516 F is 508, cents', R.reactivity(s, t).total - R.reactivity(s, d).total, 0, 1e-9, 'cents');
  })();

  /* One pass at a time. Moderator from 508 to 500 F by hand from the ship's table, A in, Doppler taken out. */
  (function () {
    var d = flat(508), s = R.create({ power_mw: 1e-9, drivers: d }), z = R.reactivity(s, d).total, dop = 1.14e-5 * 1.41 / B * 100;
    var whole = 6 * (2.62 + 2.7) / 2 + 2 * (2.7 + 2.726) / 2 - 8 * dop;
    function mod(p) { var e = flat(508); e[p].in_c = e[p].out_c = C(500); return R.reactivity(s, e).total - z; }
    function vd(p) { var e = flat(508); e[p].void_pct = 10; return (R.reactivity(s, e).total - z) * B / 100; }
    function fuel(i) { var q = R.create({ power_mw: 1e-9, drivers: d }); q.fuel_f[i] += 100; return (R.reactivity(q, d).total - z) * B / 100 / 100; }
    near('Q1', 'water 8 F colder in pass 2 alone, cents (0.442)', mod('pass2'), 0.442 * whole, 0.01, 'cents');
    near('Q2', '...in pass 3 alone (0.558)', mod('pass3'), 0.558 * whole, 0.01, 'cents');
    ck('Q3', 'Doppler, fuel of one pass alone: -0.33e-5 and -0.81e-5 x 1.41 dk/F', Math.abs(fuel(0) / (-0.33e-5 * 1.41) - 1) < 1e-6 && Math.abs(fuel(1) / (-0.81e-5 * 1.41) - 1) < 1e-6, fuel(0).toExponential(3) + ', ' + fuel(1).toExponential(3));
    ck('Q4', '10 % void in one pass alone, dk: 44.2 and 55.8 % of the whole [estimate]', Math.abs(vd('pass2') / (-1.7e-3 * 0.442) - 1) < 1e-6 && Math.abs(vd('pass3') / (-1.7e-3 * 0.558) - 1) < 1e-6, vd('pass2').toExponential(3) + ', ' + vd('pass3').toExponential(3));
    near('Q5', 'A group effect stops at 475 F: at 400 F, A banked, cents', rhoAt(400, { A: 25.5 }).a_group, 0.7 * 33, 0.01, 'cents');
    near('Q6', 'coefficient at 540 F, A in: 2.7 + 0.013 x 34 [estimate], cents/F', rhoAt(540.5, {}).total - rhoAt(539.5, {}).total, -3.142, 0.01, 'cents/F');
  })();

  /* ------------------------------------------------------------ rods */
  (function () {
    var tot = { A: 435, B: 400, C: 512, D: 280, E: 272, X: 260 }, bad = '', up = true, g, z;
    for (g in tot) { if (Math.abs(R.groupWorth(g, 58) - tot[g]) > 1e-6) bad += g; for (z = 0; z < 58; z += 0.05) if (R.groupWorth(g, z + 0.05) < R.groupWorth(g, z) - 1e-9) up = false; }
    ck('W1', 'group worths 435, 400, 512, 280, 272, 260 cents', bad === '', bad || 'all six');
    ck('W2', 'no worth curve turns down anywhere', up, up ? 'none' : 'one does');
    near('W3', 'A at base load 25.5 in, cents (5.3)', R.groupWorth('A', 25.5), 278, 3, 'cents');
    var pts = [['E', 9, 48], ['E', 27, 192], ['E', 40, 248], ['D', 11, 48], ['D', 30, 200], ['D', 45, 264], ['C', 10, 64], ['C', 34, 448], ['C', 46, 496], ['B', 34, 350], ['X', 27, 239 * 260 / 300], ['A', 36, 376]];
    var w = Math.max.apply(null, pts.map(function (p) { return Math.abs(R.groupWorth(p[0], p[1]) - p[2]); }));
    ck('W4', 'the curves pass through the ship\'s own points', w < 0.01, 'worst ' + w.toFixed(4) + ' cents in 12');
    var a = rhoAt(508, { A: 25.5 }).rods, b = rhoAt(508, { A: 25.5, A2: 40 }).rods;
    near('W5', 'one A rod moved alone counts for a quarter, cents', b - a, (R.groupWorth('A', 40) - R.groupWorth('A', 25.5)) / 4, 1e-6, 'cents');
    ck('W6', '21 rods, four each of A to E and one X', R.rodIds.length === 21 && 'ABCDE'.split('').every(function (k) { return R.rodIds.filter(function (i) { return i[0] === k; }).length === 4; }), R.rodIds.length + ' rods');
  })();
  function parked(rods) { return R.create({ power_mw: 1e-9, rods: rods, history: { power_mw: 0 } }); }
  (function () {
    var d = R.nominalDrivers(0), s = parked({ C: 20, D: 58 });
    run(s, withRods(d, { group: { C: 1 }, rod: { C3: -1 }, speed_in_min: 12 }), 60, 0.5);
    ck('M1', 'group and single motion: C out 12 in in a minute, C3 in, D still', Math.abs(s.rods.C1.height_in - 32) < 1e-6 && Math.abs(s.rods.C3.height_in - 8) < 1e-6 && s.rods.D1.height_in === 58, s.rods.C1.height_in.toFixed(2) + ', ' + s.rods.C3.height_in.toFixed(2) + ', ' + s.rods.D1.height_in);
    var z = [2, 40, 0].map(function (v) { var q = parked({ C: 20 }); run(q, withRods(d, { group: { C: 1 }, speed_in_min: v }), 60, 0.5); return q.rods.C1.height_in - 20; });
    ck('M2', 'speed is held to 5 to 15 in per minute', Math.abs(z[0] - 5) < 1e-6 && Math.abs(z[1] - 15) < 1e-6 && Math.abs(z[2] - 5) < 1e-6, 'asked 2, 40, 0: ' + z.map(f).join(', '));
    var lo = [590, 610].map(function (g) { var q = parked({ C: 20, B: 20 }); run(q, withRods(flat(508, g), { group: { C: 1, B: -1 }, speed_in_min: 12 }), 60, 0.5); return [q.rods.C1.height_in, q.rods.B1.height_in]; });
    ck('M3', 'no lift at 590 psig, lift at 610, insertion at both', lo[0][0] === 20 && Math.abs(lo[1][0] - 32) < 1e-6 && Math.abs(lo[0][1] - 8) < 1e-6 && Math.abs(lo[1][1] - 8) < 1e-6, JSON.stringify(lo.map(function (p) { return p.map(Math.round); })));
  })();
  (function () {
    function at(curve, times) { var d = R.nominalDrivers(0), s = R.create({ power_mw: 1e-9, rods: { A: 58 }, history: { power_mw: 0 }, drop_curve: curve }), t = 0, o = []; times.forEach(function (x) { while (t < x - 1e-9) { R.step(s, 0.02, withRods(d, t === 0 ? { drop: true } : {})); t += 0.02; } o.push(1 - s.rods.A1.height_in / 58); }); return o; }
    var q = at('test', [0.24, 0.3, 0.5, 1.4, 1.6]), l = at('licence', [0.5, 0.6, 1.5, 4]);
    ck('D1', 'drop: still at 0.24 s, two-thirds in at 0.5 s, all in at 1.6 s and not before', q[0] < 1e-6 && q[1] > 0 && Math.abs(q[2] - 2 / 3) < 1e-6 && q[3] < 1 && q[4] === 1, q.map(function (v) { return v.toFixed(3); }).join(' '));
    ck('D2', 'licence drop: still at 0.5 s, two-thirds in at 1.5 s', l[0] < 1e-6 && l[1] > 0 && Math.abs(l[2] - 2 / 3) < 1e-6 && l[3] === 1, l.map(function (v) { return v.toFixed(3); }).join(' '));
  })();
  (function () {
    var d = R.nominalDrivers(0), s = parked({ A: 25.5, E: 58, D: 58 }), pull = withRods(d, { group: { E: 1 }, speed_in_min: 12 });
    R.step(s, 0.5, withRods(d, { drop: true })); run(s, pull, 229.5, 0.5);
    var at230 = [s.rods.E1.height_in, s.rods.E1.carriage_in, s.rods.A1.latched];
    run(s, pull, 9, 0.5); var still = s.rods.E1.height_in; run(s, pull, 61, 0.5);
    ck('D3', 'after a drop no pull until the carriage is down: 0 in at 230 s and 239 s', at230[0] === 0 && at230[1] > 0 && still === 0, 'rod ' + at230[0] + ', carriage ' + at230[1].toFixed(1) + ' in');
    ck('D4', '...carriages run in over about 4 min, short ones sooner, then the rod lifts', at230[2] === true && Math.abs(s.rods.E1.height_in - 12) < 0.3, 'at 300 s ' + s.rods.E1.height_in.toFixed(2) + ' in');
    var p = parked({ A: 25.5, C: 30 }); run(p, withRods(d, { drop: ['A1', 'C2'] }), 5, 0.5);
    ck('D5', 'a drop can name rods', p.rods.A1.height_in === 0 && p.rods.C2.height_in === 0 && p.rods.A2.height_in === 25.5 && p.rods.C1.height_in === 30, 'A1, C2 in; A2, C1 out');
    p = parked({ C: 20 }); run(p, withRods(d, { drop: true, group: { C: 1 }, speed_in_min: 15 }), 400, 0.5);
    ck('D6', 'no pull while the drop order stands', p.rods.C1.height_in === 0 && p.rods.C1.latched, p.rods.C1.height_in + ' in');
  })();
  (function () {
    var d = R.nominalDrivers(0), s = parked({ C: 58, A: 25.5, B: 58, D: 58, E: 58, X: 58 });
    R.step(s, 0.5, withRods(d, { fast_insert: true })); run(s, withRods(d, { group: { C: 1 } }), 119.5, 0.5);
    var half = s.rods.C1.height_in, a = s.rods.A1.height_in;
    R.step(s, 0.5, withRods(d, { fast_insert: false })); run(s, d, 30, 0.5);
    var held = s.rods.C1.height_in, all = R.rodIds.every(function (i) { return i[0] === 'A' || s.rods[i].height_in === held; }); R.step(s, 0.5, withRods(d, { fast_insert: true })); run(s, d, 121, 0.5);
    ck('D7', 'fast insertion, every rod: half in after 2 min, stops when told, all in after 4', Math.abs(half - 29) < 0.1 && a === 0 && all && held === half && R.rodIds.every(function (i) { return s.rods[i].height_in === 0; }), half.toFixed(2) + ' in, held ' + held.toFixed(2));
  })();

  /* ------------------------------------------------------------ xenon and decay heat */
  (function () {
    var s = R.create({ power_mw: 80 }), e = s.xenon, pk = 0, at = 0;
    for (var t = 60; t <= 40 * 3600; t += 60) { R.advancePoisons(s, 0, 60); if (s.xenon > pk) { pk = s.xenon; at = t / 3600; } }
    ck('R2', 'xenon after shutdown from full: peak 4 to 9 % over equilibrium at 3 to 5 h (fit)', pk / e >= 1.04 && pk / e <= 1.09 && at >= 3 && at <= 5, ((pk / e - 1) * 100).toFixed(1) + ' % at ' + at.toFixed(1) + ' h');
    near('X1', 'xenon at 80 MW equilibrium, cents', R.reactivity(R.create({ power_mw: 80 }), R.nominalDrivers(80)).xenon, -160, 0.01, 'cents');
    var a = R.create({ power_mw: 80 }), b = R.create({ power_mw: 80 }), d = R.nominalDrivers(0); a.power = b.power = 1e-12; a.precursors = [0, 0, 0, 0, 0, 0];
    run(a, d, 1800, 0.5); R.advancePoisons(b, 0, 1800);
    near('X2', 'step() carries it the same: xenon after 30 min', a.xenon / b.xenon, 1, 1e-5, 'ratio');
    var c = R.create({ power_mw: 80 }), k = { iodine: 0, xenon: 0 }, x = c.xenon; R.advancePoisons(k, 1, 200 * 3600);
    ck('X3', 'built up from clean it reaches the same equilibrium, also at the power where the two rates are equal', Math.abs(k.xenon / x - 1) < 1e-4 && [0.6, 0.6418, 0.65, 0.7].every(function (p) { var q = { iodine: 0, xenon: 0 }; R.advancePoisons(q, p, 200 * 3600); return Math.abs(q.xenon / R.steadyPoisons(p).xenon - 1) < 1e-4; }), (k.xenon / x).toFixed(6));
    /* ADAMS ML050910161, WCAP-16009 Table 8-3, ANSI/ANS 5.1-1971: A t^-B, "Includes 20%", taken off; plus U-239 and Np-239, yield 0.7. */
    var DH = function (t) { return (t < 150 ? 0.09192 * Math.pow(t, -0.181) : t < 4e6 ? 0.156 * Math.pow(t, -0.283) : 0.3192 * Math.pow(t, -0.335)) / 1.2; };
    var act = function (t) { var p = 4.91e-4, q = 3.41e-6; return 0.7 / 200 * (0.474 * Math.exp(-p * t) + 0.419 * (p * Math.exp(-q * t) - q * Math.exp(-p * t)) / (p - q)); };
    var w1 = 0, w2 = 0, h, t2, v;
    function H(hrs) { return R.create({ power_mw: 1e-9, history: { power_mw: 80, down_h: hrs } }).decay.reduce(function (m, n) { return m + n; }, 0); }
    for (h = 0.05; h <= 28; h *= 1.3) { t2 = h * 3600; v = H(h) / (DH(t2) + act(t2)) - 1; if (Math.abs(v) > Math.abs(w1)) w1 = v; }
    for (h = 72; h <= 2160; h *= 1.1) { t2 = h * 3600; v = H(h) / (DH(t2) - DH(t2 + 1.18e8) + act(t2)) - 1; if (Math.abs(v) > Math.abs(w2)) w2 = v; }
    ck('H1', 'decay heat on the published curve, 3 min to 28 h, within 7 %', Math.abs(w1) < 0.07, 'worst ' + (w1 * 100).toFixed(1) + ' %');
    ck('H2', '...and 3 to 90 days, within 11 %', Math.abs(w2) < 0.11, 'worst ' + (w2 * 100).toFixed(1) + ' %');
    ck('H3', 'about 6 % of full power at shutdown (5.1)', Math.abs(H(0) - 0.06) < 0.005, (H(0) * 100).toFixed(2) + ' %');
    var one = R.create({ power_mw: 0, rods: {}, history: { power_mw: 12.5, hours: 100, down_h: 24 } }), long = R.create({ power_mw: 0, rods: {}, history: { power_mw: 12.5, down_h: 24 } });
    var a1 = one.decay.reduce(function (m, n) { return m + n; }, 0), a2 = long.decay.reduce(function (m, n) { return m + n; }, 0), want = 12.5 / 80 * (DH(86400) - DH(86400 + 360000) + act(86400));
    ck('H4', 'a 100 h run at 12.5 MW then 24 h down: less than an endless one, within 15 % of the curve', a1 < a2 && Math.abs(a1 / want - 1) < 0.15, (a1 * 80e3).toFixed(1) + ' kW, curve ' + (want * 80e3).toFixed(1));
    var u = R.create({ power_mw: 80 }), y = R.create({ power_mw: 1e-9, history: { power_mw: 80, down_h: 0.5 } }); u.power = 1e-12; u.precursors = [0, 0, 0, 0, 0, 0]; run(u, R.nominalDrivers(0), 1800, 0.5);
    near('H5', 'step() carries it the same: decay heat after 30 min', u.decay.reduce(function (m, n) { return m + n; }, 0) / y.decay.reduce(function (m, n) { return m + n; }, 0), 1, 1e-4, 'ratio');
  })();

  /* ------------------------------------------------------------ R3, neutron part only: a study, coolant imposed */
  if (say) (function () {
    var FL = [[0, 100], [0.5, 57], [1, 35], [2, 20], [3, 13], [4, 9.5], [5, 7], [6, 5.5], [7, 4.5], [9, 3]];   /* 14.3 design curve */
    function flow(t) { for (var i = 1; i < FL.length; i++) if (t <= FL[i][0]) return (FL[i - 1][1] + (FL[i][1] - FL[i - 1][1]) * (t - FL[i - 1][0]) / (FL[i][0] - FL[i - 1][0])) / 100; return 0.03; }
    /* C at 27.8 in is about critical at 80 MW with xenon. worth 0: the rods drop; else that many cents on the licence times. */
    var FULL = { A: 25.5, E: 50, D: 58, C: 27.8 };
    function ride(cv, worth, still) {
      var d = R.nominalDrivers(80), s = R.create({ power_mw: 80, rods: FULL, drivers: d, drop_curve: cv }), out = [], ok = true, k = 0; R.setCritical(s, d);
      /* Each pass: its own water, heated by the fuel, fed at a fixed inlet temperature. 0.62 and 0.77 s at 8.63e6 lb/hr (4.2). */
      var w0 = 9.38e6 / 3600 * 0.88 * 0.4536, cp = 4.94, M = [0.62, 0.77].map(function (x) { return x * 8.63e6 / 3600 * 0.4536; });
      for (var i = 0; i < 500; i++) {
        var t = i * 0.02, w = w0 * flow(t), u = t + 0.01, z = u < 0.5 ? 0 : u < 1.5 ? (u - 0.5) * 2 / 3 : u < 4 ? 2 / 3 + (u - 1.5) / 7.5 : 1;
        var o = R.step(s, 0.02, Object.assign({}, d, worth ? { external_cents: -worth * z } : { rods: i === 0 ? { drop: true } : {} }));
        if (!still) d = { pass2: { in_c: d.pass2.in_c, out_c: d.pass2.out_c + 0.02 * (o.heat_kw[0] - w * cp * (d.pass2.out_c - d.pass2.in_c)) / (M[0] * cp) },
          pass3: { in_c: d.pass3.in_c, out_c: Math.min(327, d.pass3.out_c + 0.02 * (o.heat_kw[1] - w * cp * (d.pass3.out_c - d.pass3.in_c)) / (M[1] * cp)) }, pressure_mpa: d.pressure_mpa };
        if (k < 3 && Math.abs(t + 0.02 - [2, 5, 10][k]) < 1e-6) { ok = ok && Math.abs(o.fission_pct - [18, 9, 5][k]) <= 3; out.push(o.fission_pct.toFixed(1)); k++; }
      }
      return { text: out.join(' / '), ok: ok };
    }
    var all = rhoAt(508, FULL).rods - rhoAt(508, {}).rods, band = [];
    note('R3', 'pumps lost at 80 MW, % fission at 2 / 5 / 10 s (study 18 / 9 / 5 +-3). Rods worth ' + all.toFixed(0) + ' cents: licence drop ' + ride('licence', 0).text + ', test drop ' + ride('test', 0).text + ', licence with the water held ' + ride('licence', 0, true).text);
    for (var W = 300; W <= 1200; W += 20) if (ride('licence', W).ok) band.push(W);
    note('R3', 'all three points fit only a scram worth ' + band[0] + ' to ' + band[band.length - 1] + ' cents; at 600: ' + ride('licence', 600).text);
  })();
  if (say) note('stuck', 'stuck out at 85 F, all else in, cents: ' + 'ABCDE'.split('').map(function (g) {
    function n(k) { var r = {}; for (var i = 1; i <= k; i++) r[g + i] = 58; return rhoAt(85, r).total.toFixed(0); }
    return g + ' four ' + n(4) + ', three ' + n(3);
  }).join('; ') + '. The ship: subcritical with 4 out, 3 if one is a B rod (record 12.4)');
  return rec;
}

/* [what, file, text in the source, text put in its place] */
var FAULTS = [
  ['rod point fit off by D 6 in', 'data', 'D: 16.5, E: 58', 'D: 22.5, E: 58'],
  ['core fitted 1.7 % down instead of 2.7', 'data', 'D: 16.5, E: 58', 'D: 0, E: 34'],
  ['cold end of the coefficient table halved', 'data', '[256, 1.0], [271, 1.2], [323, 1.3]', '[256, 0.5], [271, 0.6], [323, 0.65]'],
  ['Doppler counted twice', 'engine', '- DOP_SUM * (T - T0); }', '; }'],
  ['Doppler factor left out', 'data', 'doppler_factor:   N(1.41', 'doppler_factor:   N(1.0'],
  ['A group effect left out', 'data', 'a_group_cents_f:  N(0.7', 'a_group_cents_f:  N(0.0'],
  ['pass read at its outlet', 'engine', '(dr.pass2.in_c + dr.pass2.out_c) / 2', 'dr.pass2.out_c'],
  ['void sign', 'data', 'N(-1.7e-4', 'N(1.7e-4'],
  ['pressure term ten times', 'data', '[[250, 0.009], [508, 0.03]]', '[[250, 0.09], [508, 0.3]]'],
  ['temperature kept as a running sum of slopes', 'engine', 's.power = a.P; s.precursors', 's.clean_excess_cents += 1e-4; s.power = a.P; s.precursors'],
  ['lifetime a hundred times too long', 'data', 'N(2.7e-5', 'N(2.7e-3'],
  ['delayed group 5 missing', 'data', '0.001431, 0.001543,', '0.001431, 0.000543,'],
  ['one term in the series', 'engine', 'k <= 12', 'k <= 1'],
  ['energy row dropped', 'engine', '_S[7 * N] = dt;', '_S[7 * N] = 0.9 * dt;'],
  ['no Doppler in the step', 'engine', '/ 2 + dopplerCents(mid), h)', '/ 2 + dopplerCents([T0, T0]), h)'],
  ['long steps not split', 'engine', 'var SUB_QUIET = 0.1, SUB_DROP = 0.02', 'var SUB_QUIET = 9, SUB_DROP = 9'],
  ['fast rise not split', 'engine', 'if (cents > 0) {', 'if (cents > 1e9) {'],
  ['no neutron source', 'engine', '_S[N - 1] = source * dt;', '_S[N - 1] = 0;'],
  ['source ten times', 'data', 'N(3e-11', 'N(3e-10'],
  ['fuel rise 7.3', 'data', 'rise_f_per_mw:    N(5.0', 'rise_f_per_mw:    N(7.3'],
  ['fuel lag doubled', 'data', 'tau_s:            N(5.7', 'tau_s:            N(11.4'],
  ['fuel heat not given up', 'engine', '- TAU / RISE[i] * (s.fuel_f[i] - was)', '- 0'],
  ['power split even', 'data', 'N([0.436, 0.564]', 'N([0.5, 0.5]'],
  ['critical search skips xenon', 'engine', '+= want - reactivity(s, dr).total;', '+= want - reactivity(s, dr).total + reactivity(s, dr).xenon;'],
  ['B left at the C total', 'data', 'total: N(400', 'total: N(512'],
  ['a curve that dips', 'data', '[36, 376], [46, 427]', '[36, 440], [46, 427]'],
  ['A by the pull table', 'data', '[18, 203], [27, 293]', '[18, 192], [27, 336]'],
  ['D pull table shifted', 'data', '1, 30, [31.5, 33', '1, 29, [31.5, 32, 33'],
  ['a lone rod counts for the group', 'engine', '.height_in) / COUNT[IDS[i][0]];', '.height_in) / (IDS[i][0] === "A" ? 2 : 4);'],
  ['a rod missing from the map', 'data', 'E3: [5, 4], ', ''],
  ['rod order does not win over its group', 'engine', '(o.rod && o.rod[id] !== undefined) ? o.rod[id] : ', ''],
  ['speed not limited', 'engine', "Math.max(D.rods.speed_min.value, Math.min(D.rods.speed_max.value, typeof o.speed_in_min === 'number' ? o.speed_in_min : D.rods.speed_default.value))", '(o.speed_in_min || 10)'],
  ['speed 0 read as no order', 'engine', "typeof o.speed_in_min === 'number' ?", 'o.speed_in_min ?'],
  ['lift at any pressure', 'engine', 'psig >= D.rods.lift_psig.value', 'true'],
  ['drop without delay', 'data', 'N(0.24,', 'N(0.0,'],
  ['licence drop nearly as fast as the tests', 'data', "N(1.5, 's to", "N(0.76, 's to"],
  ['pull without the carriage', 'engine', 'if (r.drop_s < 0 && r.carriage_in <= r.height_in) r.latched = true;', 'if (r.drop_s < 0) { r.latched = true; r.carriage_in = r.height_in; }'],
  ['carriages twice as slow', 'data', 'carriage_run_s:   N(240', 'carriage_run_s:   N(480'],
  ['a named drop drops all', 'engine', 'if (dropOrdered(o, IDS[i]) && r.latched', 'if (r.latched'],
  ['pull allowed under a standing drop', 'engine', 'canLift && !dropOrdered(o, id)', 'canLift'],
  ['fast insertion cannot be stopped', 'engine', 's.fast_insert = !!o.fast_insert', 's.fast_insert = s.fast_insert || !!o.fast_insert'],
  ['burnup ratio 1.5', 'data', 'burnup_ratio:     N(0.6', 'burnup_ratio:     N(1.5'],
  ['xenon worth of the older design', 'data', 'worth_cents:      N(160', 'worth_cents:      N(240'],
  ['step() skips xenon', 'engine', 'advancePoisons(s, fission / dt, dt);', ''],
  ['xenon from iodine half', 'engine', '(1 - eX) + LI * (s.iodine - Ieq) * g', '(1 - eX) * 0.9 + LI * (s.iodine - Ieq) * g'],
  ['decay group 3 missing', 'data', '0.0193747, 0.00772324,', '0.0193747, 0.0,'],
  ['long decay groups missing', 'data', '0.00179550, 0.00077507]', '0.0, 0.0]'],
  ['decay heat total 7.5 %', 'data', 'N([0.0268319,', 'N([0.0393,'],
  ['history ignores the length of the run', 'engine', 'if (h.hours === undefined) {', 'if (true) {'],
  ['void left out of the one sum', 'engine', "q.moderator + q['void'] + q.pressure", 'q.moderator + q.pressure'],
  ['pressure left out of the one sum', 'engine', "q['void'] + q.pressure +", "q['void'] +"],
  ['void left out in step() only', 'engine', 'var base = steadyCents(q);', "var base = steadyCents(q) - q['void'];"],
  ['pressure left out in step() only', 'engine', 'var base = steadyCents(q);', 'var base = steadyCents(q) - q.pressure;'],
  ['moderator split swapped', 'data', "moderator_split:  N([0.442, 0.558]", "moderator_split:  N([0.558, 0.442]"],
  ['Doppler passes swapped', 'data', 'N([-0.33e-5, -0.81e-5]', 'N([-0.81e-5, -0.33e-5]'],
  ['all void in pass 2', 'data', 'void_split:       N([0.442, 0.558]', 'void_split:       N([1, 0]'],
  ['startup rate for a fixed 0.5 s', 'engine', 'Math.LN10 * 60 / dt', 'Math.LN10 * 60 / 0.5'],
  ['A group effect below 475 F', 'engine', 'Math.max(T, D.feedback.a_group_from_f.value)', 'T'],
  ['no rise above 506 F', 'data', 'N(0.013', 'N(0.0'],
  ['fast insertion skips D', 'engine', 'if (s.fast_insert) dz', "if (s.fast_insert && id[0] !== 'D') dz"],
  ['peak is the end of the step', 'engine', 'if (s.power > peak) peak = s.power;', 'peak = s.power;'],
  ['step() decays at half rate', 'engine', 'advanceDecay(s, a.mean, h);', 'advanceDecay(s, a.mean, h / 2);']
];

console.log('\nNS Savannah reactor, spec 11.1 S6 to S9, 11.2 R1 to R3\n');
var t0 = Date.now(), rec = suite(load(SRC.data, SRC.engine), true), failed = rec.filter(function (r) { return !r.ok; }).length;
var blind = 0, seen = {};
if (failed) console.log('\n  Faults not run: a red check would count as catching every one of them.');
else {
  console.log('\nFaults, and the checks each turns red');
  var todo = MUT.select(FAULTS);
  todo.forEach(function (m) {
    var src = { data: SRC.data, engine: SRC.engine }, parts = src[m[1]].split(m[2]), red;
    if (parts.length !== 2) { blind++; console.log('  ERROR  text found ' + (parts.length - 1) + ' times: ' + m[0]); return; }
    src[m[1]] = parts.join(m[3]);
    try { red = suite(load(src.data, src.engine), false).filter(function (r) { return !r.ok; }).map(function (r) { return r.id; }); }
    catch (e) { red = []; console.log('  threw: ' + e.message); }
    red.forEach(function (id) { seen[id] = 1; });
    if (!red.length) blind++;
    console.log('  ' + (red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(46) + red.join(' '));
  });
  var never = todo.length === FAULTS.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
  if (never.length) console.log('  NEVER RED: ' + never.join(' '));
  blind += never.length;
  console.log('  ' + todo.length + ' faults, ' + blind + ' blind');
}
console.log('\n' + rec.length + ' checks, ' + failed + ' failed  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exit(failed || blind ? 1 : 0);
