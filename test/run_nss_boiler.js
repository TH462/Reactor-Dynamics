/* run_nss_boiler.js: gate for the NS Savannah's boilers and stand-in header (engines/nss/nss_boiler.js), engine step 1, part C.
 *
 * The primary side is imposed: reactor average temperature as each ship point gives it, loop flows by the pump law of
 * NSS_ENGINE_SPEC 4.4. Limits are the spec's (5.6, 11.1, 11.3), set before the engine was run; the ship's numbers are retyped
 * here, not read from the engine's data. A FIT point was used to build the heat transfer rule and proves only that it is
 * built right; a TEST point was kept back. A DECLARED MISS is a test the engine fails, with its value and cause: the runner
 * goes red if that value moves either way.
 * After the clean run every fault in FAULTS is put into the source in turn. Each must turn a check red, and every check must
 * be turned red by some fault.
 *
 * Run: node test/run_nss_boiler.js        (--no-mutations to skip the faults: forced non-zero, never a baseline)
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
require(path.join(ENG, 'pwr2', 'pwr2_water.js')); require(path.join(ENG, 'pwr2', 'pwr2_vtable.js'));
var W = globalThis.RD.pwr2.water;
var SRC = {
  data: fs.readFileSync(path.join(ENG, 'nss', 'nss_data_boiler.js'), 'utf8').replace(/\r\n/g, '\n'),
  engine: fs.readFileSync(path.join(ENG, 'nss', 'nss_boiler.js'), 'utf8').replace(/\r\n/g, '\n')
};
function load(data, engine) {
  var rt = { RD: { pwr2: globalThis.RD.pwr2 } }, tail = "(typeof globalThis !== 'undefined' ? globalThis : this)";
  [data, engine].forEach(function (s) { new Function('ROOT', s.split(tail).join('(ROOT)'))(rt); });
  return rt.RD.nss.boiler;
}

var LB = 0.45359237, FT3 = 0.028316847, PSI = 6.894757e-3;
var C = function (f) { return (f - 32) / 1.8; }, MPA = function (g) { return (g + 14.696) * PSI; }, PSIG = function (p) { return p / PSI - 14.696; };
var KLBH = function (kgs) { return kgs / LB * 3.6; };
var FULL = 9.38e6 / 2 * LB / 3600;                                          /* kg/s per loop, 4.1 */
var GPM = { four: 11800, pair: 12160, alone: 6950, one_each: 7130, same_loop: 12540 };   /* per loop, 4.4 */
function share(a, b) { return [a / GPM.four, b / GPM.four]; }
/* 5.7: 325 F at 69.5 MW, 340 at 75.7, 345 at most, a straight line down to 270 at base load (12.5). */
function feedH(mw) { return W.h_l(C(mw >= 69.5 ? Math.min(345, 325 + (mw - 69.5) * 15 / 6.2) : Math.max(270, 270 + 55 * (mw - 12.5) / 57)), 6); }
/* Heat capacity as the 80 MW heat balance (S1) counts it: enthalpy at primary pressure. */
function CP(tc) { return (W.h_l(tc + 5, MPA(1735)) - W.h_l(tc - 5, MPA(1735))) / 10; }
function copy(x) { return JSON.parse(JSON.stringify(x)); }

function suite(B, say) {
  var rec = [];
  function f(v) { return Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(2); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + +want.toFixed(3) + ' +-' + +tol.toPrecision(3) + ' ' + unit + ')'); }
  function within(id, text, v, lo, hi, unit) { ck(id, text, v >= lo && v <= hi, f(v) + ' (' + lo + ' to ' + hi + ' ' + unit + ')'); }
  function miss(id, text, off, limit, declared, tol, unit) {
    ck(id, 'DECLARED MISS, limit ' + limit + ': ' + text, off > limit && Math.abs(off - declared) <= tol, f(off) + ' (declared ' + declared + ' +-' + tol + ' ' + unit + ')');
  }
  function note(text) { if (say) console.log('  report     ' + text); }

  /* Ride to steady at a power, average temperature and pair of loop flows; water mass held at level_in's start or water_lb. */
  function steady(mw, tavgF, fr, o) {
    o = o || {};
    var on = fr.map(function (x) { return x > 0 ? 1 : 0; }), nOn = on[0] + on[1], hf = feedH(mw), w0 = mw * 1000 / 1900 / nOn;
    var st = B.create({ pressure_mpa: 3.8, steam_kgs: on.map(function (x) { return x * w0; }), stop_open: on,
      level_in: o.level_in, water_kg: o.water_lb && o.water_lb * LB });
    var m0 = st.boilers.map(function (b) { return b.M_kg; }), out = null, dt = 0.1, dr = null, lead = on[0] ? 0 : 1;
    var wcp = (fr[0] + fr[1]) * FULL * CP(C(tavgF));
    for (var i = 0; i < (o.T || 300) / dt; i++) {
      var q = out ? out.boilers[0].Q_kW + out.boilers[1].Q_kW : mw * 1000, hot = C(tavgF) + q / 2 / wcp;
      dr = { primary: fr.map(function (x) { return { flow_kgs: x * FULL, in_c: hot }; }), feed_h: hf,
        steam_kgs: mw * 1000 / (W.h_g(st.boilers[lead].P) - hf),
        feed_kgs: st.boilers.map(function (b, k) { return (out ? out.boilers[k].steam_kgs : 0) + 0.1 * (m0[k] - b.M_kg); }) };
      out = B.step(st, dt, dr);
    }
    dr.feed_kgs = out.boilers.map(function (b) { return b.steam_kgs; });
    return { st: st, out: out, dr: dr };
  }
  /* Opening that passes the steady flow now, so a ride can start from rest on a real throttle. */
  function onValve(r) {
    var lo = 0, hi = 4, m;
    for (var i = 0; i < 40; i++) { m = (lo + hi) / 2; if (B.step(copy(r.st), 1e-3, Object.assign({}, r.dr, { steam_kgs: 0, steam_valve: m })).steam_kgs > r.dr.steam_kgs) hi = m; else lo = m; }
    return Object.assign({}, r.dr, { steam_kgs: 0, steam_valve: m });
  }
  function ride(st, dr, secs, dt, each) { var o; for (var i = 1, n = Math.round(secs / dt); i <= n; i++) { o = B.step(st, dt, dr); if (each && each(i * dt, o) === false) break; } return o; }
  function gauge(r, i) { return PSIG(r.out.boilers[i || 0].pressure_mpa); }
  function off(r, ship) {   /* worst steaming drum against the nearer of the ship's two */
    return Math.max.apply(null, r.out.boilers.filter(function (b) { return b.stop_open > 0; }).map(function (b) {
      return Math.min.apply(null, ship.map(function (s) { return Math.abs(PSIG(b.pressure_mpa) - s); }));
    }));
  }

  /* ------------------------------------------------------------ steady pressure, 5.6 and 11.1 */
  (function () {
    var st = B.create({ pressure_mpa: 4.8, level_in: -9.5 }), p = [0, 1].map(function () { return { flow_kgs: FULL, in_c: C(508) }; });
    near('S2', 'no load, drum pressure', ride(st, { primary: p }, 1500, 0.5).boilers[0].pressure_mpa / PSI, 731, 5, 'psia');
  })();
  if (say) console.log('  -- fit points (used to build the heat transfer rule)');
  var r76 = steady(76, 508, [1, 1]);
  function fit(id, text, r, ship) { ck(id, text, off(r, ship) <= 10, f(gauge(r)) + ' (' + ship.join(' / ') + ' +-10 psig)'); }
  fit('S3a', 'FIT  76 MW, 4 pumps', r76, [478, 481]);
  fit('S3c', 'FIT  40 MW, one pump per loop, 507.5 F', steady(40, 507.5, share(GPM.one_each, GPM.one_each)), [553, 560]);
  /* DECLARED MISS of a fit point. 5.6: this point reads 11 psi off any smooth curve through the ship's others. */
  var r69 = steady(69.5, 508, [1, 1]);
  miss('F1', 'FIT  69.5 MW, sea trial, against 510, psi', off(r69, [510]), 10, 10.9, 0.5, 'psi');
  fit('F2', 'FIT  75.7 MW, sea trial', steady(75.7, 508, [1, 1]), [482]);
  fit('F3', 'FIT  42.5 MW, end of run 4D', steady(42.5, 508, [1, 1]), [558]);
  if (say) console.log('  -- test points (kept back, never fitted)');
  /* DECLARED MISSES S3b, T12a, T1.0, one cause (5.6): no smooth rule of load and flow passes through the ship's own points;
   * the rule was fitted to the five above and may not be moved for these. 5.6 declares steam pressure good to 14 psi. */
  var r55 = steady(55, 508, share(GPM.pair, GPM.alone)), r38 = steady(38, 508.5, share(GPM.same_loop, 0)), r45 = steady(45, 508, [1, 1]);
  miss('S3b', '55 MW, 3 pumps, worst drum against 538 / 545, psi', off(r55, [538, 545]), 10, 15.3, 0.5, 'psi');
  miss('T12a', '38 MW, 2 pumps in one loop, 508.5 F, steaming drum against 500, psi', off(r38, [500]), 10, 11.1, 0.5, 'psi');
  near('T12b', 'TEST ...its steam flow, thousand lb/hr', KLBH(r38.out.boilers[0].steam_kgs), 140, 4.2, 'klb/hr');
  miss('T1.0', 'run 3D start, 45 MW, 4 pumps, against 540, psi', off(r45, [540]), 10, 14.4, 0.5, 'psi');
  /* 11.1 S5 is a test of the whole plant; here with imposed flows. The ship: 113 against 93 thousand lb/hr. */
  var s55 = r55.out.boilers;
  near('S5', 'TEST 3 pumps, 55 MW: share of the loop with both pumps, %', 100 * s55[0].Q_kW / (s55[0].Q_kW + s55[1].Q_kW), 54.9, 1.5, '%');
  note('drums, psig: 55 MW ' + f(gauge(r55)) + ' / ' + f(gauge(r55, 1)) + ', 38 MW ' + f(gauge(r38)) + ' with the idle drum at ' + f(gauge(r38, 1)) + ', 45 MW ' + f(gauge(r45)));

  /* ------------------------------------------------------------ heat transfer, by the formula worked here */
  (function () {
    var K = 1055.056 * 1.8 / 3.6, ua = function (fl, mw, wet) { var d = 10; for (var i = 0; i < 60; i++) d = mw * 1000 / B.conductance(fl, d, wet); return B.conductance(fl, d, wet) / K; };
    near('U1', 'UA at full flow, 38 MW, million Btu/hr-F', ua(1, 38, 1), 1 / 0.307, 0.003, '');
    near('U2', 'UA at 0.59 flow, 20 MW', ua(0.59, 20, 1), 1 / (0.198 + 0.013 * Math.pow(0.59, -0.8) + 0.096 * Math.pow(20 / 38, -0.7)), 0.003, '');
    near('U3', 'a still loop with little load keeps 11 % of full UA', B.conductance(0, 0.5, 1) / K * 0.307, 0.11, 0.001, 'of full');
    near('U4', 'a boiler with a tenth of its tube water, share of the still floor', B.conductance(0, 0.01, 0.1) / B.conductance(0, 0.01, 1), 0.1, 1e-3, '');
    var c = r76.out.boilers[0].Q_cells_kW, down = c.every(function (q, i) { return i === 0 || q < c[i - 1]; }), sum = c.reduce(function (a, b) { return a + b; }, 0);
    ck('U5', 'heat is taken cell by cell, most at the inlet end, 8 cells', c.length === 8 && down && Math.abs(sum - r76.out.boilers[0].Q_kW) < 1e-6 * sum, f(c[0]) + ' to ' + f(c[7]) + ' kW');
    /* the same loop as 8 mixed cells, as the loop module will hand them over */
    var Ts = 240, in_c = 270, w = FULL, a = B.heatFromPrimary({ flow_kgs: w, in_c: in_c }, Ts, 1), T = [], x, q, wcp = w * CP(265), i, n;
    for (i = 0; i < 8; i++) T.push(265);
    for (n = 0; n < 400; n++) { q = B.heatFromPrimary({ flow_kgs: w, cells_c: T }, Ts, 1); x = in_c; for (i = 0; i < 8; i++) { T[i] += 0.3 * (x - q.cells[i] / wcp - T[i]); x = T[i]; } }
    near('U6', 'heat with the loop\'s mixed cells over heat along the tube', q.total / a.total, 1, 0.005, '');
  })();

  /* ------------------------------------------------------------ level, 5.6 */
  near('L1', 'drum inside volume, ft3', B.SI.V_drum / FT3, 198, 1, 'ft3');
  near('L2', 'gauge where 227 of the 355 ft3 is filled, in', B.levelOf(227 * FT3), -3.1, 0.1, 'in');
  near('L3', 'water per inch of level over the program, at 490 psia, lb', (B.volumeAt(2) - B.volumeAt(-9.5)) / 11.5 * W.rho_l_sat(W.T_sat(490 * PSI)) / LB, 240, 5, 'lb/in');
  /* Limit: 5.6's own spread of the void over the wall sizes, 6 ft3, is 300 lb of water. */
  (function () {
    var worst = 0, text = [], ends = [];
    [20, 35, 50, 65, 80].forEach(function (pc) {
      var want = -9.5 + 11.5 * (pc - 20) / 60, r = steady(0.8 * pc, 508, [1, 1], { water_lb: 8500, T: 200 }).out.boilers[0];
      worst = Math.max(worst, Math.abs(B.volumeAt(want) - B.volumeAt(r.level_in)) / FT3 * 50);
      text.push(pc + ' % ' + f(r.level_in)); ends.push(r.void_m3 / FT3);
    });
    ck('L4', '8,500 lb rides the level program 20 to 80 %, worst in lb of water', worst <= 300, f(worst) + ' (300 at most)');
    note('level at 8,500 lb, in: ' + text.join(', ') + ' (program -9.5 to +2.0)');
    within('L5', 'steam below the surface at 20 %', ends[0], 21, 32, 'ft3');
    /* DECLARED MISS. 5.6 gives 81 to 90 at 490 psia, which is this drum near 76 MW. At 80 % (64 MW) it stands at 526 psia:
     * the same steam takes less room. */
    ck('L6', 'DECLARED MISS, limit 81 to 90: steam below the surface at 80 %', Math.abs(ends[4] - 78.1) <= 0.5, f(ends[4]) + ' (declared 78.1 +-0.5 ft3)');
  })();

  /* 80 MW at +2.0 in, feed lost, void frozen; steam flow stays. Limit: 5.6's range over the wall sizes. */
  function feedLost(swell) {
    var r = steady(80, 508, [1, 1], { water_lb: 8756 }), lvl = r.out.boilers[0].level_in, b = r.st.boilers[0], t = 0;
    r = steady(80, 508, [1, 1], { water_lb: 8756 + (B.volumeAt(2) - B.volumeAt(lvl)) / FT3 * 50 });
    lvl = r.out.boilers[0].level_in; r.st.swell = swell; r.dr.feed_kgs = 0; r.dr.steam_kgs = 307400 * LB / 3600;
    ride(r.st, r.dr, 200, 0.1, function (s, o) { t = s; return o.boilers[0].level_in > -11.5; });
    return { t: t, start: lvl };
  }
  var lost = feedLost('held');
  within('L7', 'feed lost at 80 MW, from ' + f(lost.start) + ' in to the -11.5 in alarm, before shrink', lost.t, 72, 76, 's');
  note('the same with swell and shrink working: ' + f(feedLost('physical').t) + ' s');

  /* ------------------------------------------------------------ swell: which way first */
  var base = steady(50, 508, [1, 1], { level_in: -1 }), thr = onValve(base), L0 = base.out.boilers[0].level_in;
  function trace(ch, swell, dt) {
    var st = copy(base.st), pts = []; if (swell) st.swell = swell;
    ride(st, Object.assign({}, thr, ch), 120, dt || 0.1, function (t, o) { pts.push([t, o.boilers[0].level_in - L0, o.boilers[0].pressure_mpa, o.boilers[0].water_kg]); });
    return pts;
  }
  function at(p, t) { return p.reduce(function (a, x) { return Math.abs(x[0] - t) < Math.abs(a[0] - t) ? x : a; }); }
  var up = trace({ steam_valve: thr.steam_valve * 1.2 }), upHeld = trace({ steam_valve: thr.steam_valve * 1.2 }, 'held');
  var peak = up.reduce(function (a, x) { return x[1] > a[1] ? x : a; });
  ck('W1', 'throttle opened 20 % at 50 MW: level goes up first, then falls', at(up, 5)[1] > 0.2 && peak[0] < 90 && at(up, 120)[1] < peak[1] - 0.3,
    '+' + f(at(up, 5)[1]) + ' in at 5 s, peak +' + f(peak[1]) + ' at ' + f(peak[0]) + ' s, ' + f(at(up, 120)[1]) + ' at 120 s');
  ck('W2', '...and without swell it only falls', at(upHeld, 20)[1] < 0 && at(upHeld, 120)[1] < at(upHeld, 20)[1], f(at(upHeld, 20)[1]) + ' in at 20 s, ' + f(at(upHeld, 120)[1]) + ' at 120 s');
  ck('W3', 'swell changes neither pressure nor water', up.every(function (x, i) { return Math.abs(x[2] - upHeld[i][2]) < 1e-9 && Math.abs(x[3] - upHeld[i][3]) < 1e-6; }), 'both rides alike to 1e-9');
  var cold = trace({ feed_kgs: thr.feed_kgs.map(function (x) { return x * 1.3; }), feed_h: W.h_l(C(100), 6) });
  var low = cold.reduce(function (a, x) { return x[1] < a[1] ? x : a; });
  ck('W4', 'cold feed (100 F, 30 % more): level goes down first, then up', low[1] < -0.1 && low[0] < 15 && at(cold, 60)[1] > 0.5, f(low[1]) + ' in at ' + f(low[0]) + ' s, +' + f(at(cold, 60)[1]) + ' at 60 s');
  var warm = trace({ feed_kgs: thr.feed_kgs.map(function (x) { return x * 1.3; }) }), warmLow = Math.min.apply(null, warm.map(function (x) { return x[1]; }));
  note('30 % more feed at its normal temperature: lowest ' + f(warmLow) + ' in, no shrink to see');
  (function () {     /* 63 % of a step in steam made, at a fixed pressure: 5.6's 12 s, read off a figure (3 % of scale, 5 s) */
    var st = copy(base.st), v0 = base.out.boilers[0].void_m3, end = trace({ steam_valve: thr.steam_valve * 1.2 }), t63 = 0, s2 = copy(base.st), fin;
    fin = ride(s2, Object.assign({}, thr, { steam_valve: thr.steam_valve * 1.2 }), 300, 0.5).boilers[0].void_m3;
    ride(st, Object.assign({}, thr, { steam_valve: thr.steam_valve * 1.2 }), 100, 0.1, function (t, o) { t63 = t; return (o.boilers[0].void_m3 - v0) / (fin - v0) < 0.632; });
    within('W5', 'swell 63 % done after a load step', t63, 7, 17, 's');
  })();

  /* ------------------------------------------------------------ header, stops, throttle, blowdown */
  (function () {
    var st = copy(base.st), dr = copy(thr), o, hot = base.dr.primary[0].in_c;
    dr.primary[0].in_c = hot + 4; dr.primary[1].in_c = hot - 4;
    o = ride(st, dr, 200, 0.1); var a = o.boilers[0], b = o.boilers[1];
    ck('H1', 'port loop 14 F hotter: port makes more steam, both drums stand over the header', a.steam_kgs > 1.1 * b.steam_kgs && b.steam_kgs > 0 && a.pressure_mpa > b.pressure_mpa && b.pressure_mpa > o.header_mpa,
      f(KLBH(a.steam_kgs)) + ' / ' + f(KLBH(b.steam_kgs)) + ' klb/hr; ' + f(PSIG(a.pressure_mpa)) + ' / ' + f(PSIG(b.pressure_mpa)) + ' over ' + f(PSIG(o.header_mpa)) + ' psig');
    st = copy(base.st); dr = copy(thr); dr.stop_open = [0, 1]; dr.feed_kgs = [0, 25];
    var shut = 0; o = ride(st, dr, 60, 0.02, function (t, x) { if (!shut && x.boilers[0].stop_open === 0) shut = t; });
    near('H2', 'steam stop shuts in', shut, 0.5, 0.03, 's');
    ck('H3', 'port shut in: no steam from it, its drum rises, starboard feeds the header', o.boilers[0].steam_kgs === 0 && o.boilers[0].pressure_mpa > base.out.boilers[0].pressure_mpa + 0.3 && o.boilers[1].steam_kgs > 1.3 * base.out.boilers[1].steam_kgs,
      f(PSIG(o.boilers[0].pressure_mpa)) + ' psig; starboard ' + f(KLBH(o.boilers[1].steam_kgs)) + ' klb/hr');
    /* a colder boiler must not take steam from the header */
    st = B.create({ pressure_mpa: [4.0, 2.5], level_in: -3 }); var p1 = st.boilers[1].P; o = ride(st, { steam_valve: 0.2 }, 5, 0.1);
    ck('H4', 'a boiler at lower pressure neither gives nor takes steam', o.boilers[1].steam_kgs === 0 && Math.abs(o.boilers[1].pressure_mpa - p1) < 1e-6, f(o.boilers[1].steam_kgs) + ' kg/s');
    var hi = B.step(B.create({ pressure_mpa: 4, level_in: -3 }), 0.02, { steam_valve: 0.3 }), lo = B.step(B.create({ pressure_mpa: 2, level_in: -3 }), 0.02, { steam_valve: 0.3 });
    within('H5', 'same throttle at half the pressure passes, share of the flow', lo.steam_kgs / hi.steam_kgs, 0.47, 0.55, '');
    o = ride(copy(r76.st), Object.assign({}, r76.dr, { blowdown: 1 }), 1, 0.1).boilers[0];
    near('H6', 'blowdown open at 76 MW, % of steam', 100 * o.blowdown_kgs / o.steam_kgs, 1, 0.15, '%');
  })();

  /* ------------------------------------------------------------ safeties */
  (function () {
    var st = copy(base.st), dr = copy(thr), first = 0, re = 0, max = 0, was = false, both = 0;
    dr.stop_open = [0, 1]; dr.feed_kgs = [0, 25]; dr.primary[0].in_c = 285; dr.primary[1] = { flow_kgs: 0, in_c: 264 };
    ride(st, dr, 300, 0.02, function (t, o) { var b = o.boilers[0]; if (b.safety_open[0] && !first) first = PSIG(b.pressure_mpa); max = Math.max(max, PSIG(b.pressure_mpa)); });
    dr.primary[0].in_c = 260;
    ride(st, dr, 300, 0.02, function (t, o) { var b = o.boilers[0], open = b.safety_open[0] || b.safety_open[1]; if (was && !open) { re = PSIG(b.pressure_mpa); return false; } was = open; });
    within('V1', 'shut in with a hot loop: first safety opens', first, 795, 806, 'psig');
    ck('V2', '...pressure is held by the safeties', max < 810 && max > 794, 'highest ' + f(max) + ' psig (under 810)');
    near('V3', 'loop cooled: the last one reseats', re, 760, 1, 'psig');
    var s2 = B.create({ pressure_mpa: MPA(806), level_in: -3 }), o = B.step(s2, 0.02, {}).boilers[0];
    near('V4', 'both open at 806 psig pass, thousand lb/hr', KLBH(o.safety_kgs), 108 * (806 + 14.7) / 814.7, 2, 'klb/hr');
  })();

  /* ------------------------------------------------------------ books */
  /* A rough ride with everything moving, M and U of the boilers against the flows reported. */
  function books(dt) {
    var r = steady(60, 508, [1, 1], { T: 60 }), st = r.st, sum = function (k) { return st.boilers[0][k] + st.boilers[1][k]; }, m0 = sum('M_kg'), u0 = sum('U_kJ'), dm = 0, du = 0, seen = 0;
    var hf = feedH(60), n = Math.round(400 / dt), i, o, dr, t;
    for (i = 0; i < n; i++) {
      t = i * dt;
      dr = { primary: [{ flow_kgs: FULL * (t < 60 ? 1 : 0.05), in_c: 272 }, { flow_kgs: FULL, in_c: t < 200 ? 285 : 230 }], blowdown: 1, feed_kgs: [t < 100 ? 30 : 0, 20], feed_h: hf,
        steam_valve: t < 30 ? 0.8 : t < 200 ? 0 : 1.5, stop_open: [t < 30 || t > 250 ? 1 : 0, 1] };
      o = B.step(st, dt, dr);
      o.boilers.forEach(function (b) { dm += dt * (b.feed_kgs - b.steam_kgs - b.safety_kgs - b.blowdown_kgs); du += dt * (b.Q_kW + b.feed_kgs * hf - b.steam_kW - b.other_loss_kW); seen += dt * b.safety_kgs; });
    }
    return { m: (sum('M_kg') - m0 - dm) / m0, u: (sum('U_kJ') - u0 - du) / u0, seen: seen };
  }
  var bk = books(0.1);
  ck('B1', 'mass closes over a rough 400 s ride, share', Math.abs(bk.m) < 1e-9 && bk.seen > 1, f(bk.m) + ' (1e-9), safeties passed ' + f(bk.seen) + ' kg');
  ck('B2', 'energy closes, share', Math.abs(bk.u) < 1e-9, f(bk.u) + ' (1e-9)');
  (function () {     /* mass and energy fill the volume at the pressure given: worked here from water properties */
    var b = up.length && r76.st.boilers[0], P = b.P, T = W.T_sat(P), rl = W.rho_l(T, P), rg = W.rho_v_sat(P), V = 355 * FT3;
    var x = (b.M_kg / V - rl) / (rg - rl), ml = V * (1 - x) * rl, mg = V * x * rg, u = ml * W.h_f(P) + mg * W.h_g(P) - 1000 * P * V;
    near('B3', 'energy of saturated water and steam filling 355 ft3 at that mass and pressure, over the state\'s', u / b.U_kJ, 1, 1e-4, '');
  })();

  /* ------------------------------------------------------------ step size, stiff cases */
  (function () {
    function end(dt, ch) { var st = copy(base.st), p = []; ride(st, Object.assign({}, thr, ch), 60, dt, function (t, o) { if (Math.abs(t / 5 - Math.round(t / 5)) < 1e-6) p.push([PSIG(o.boilers[0].pressure_mpa), o.boilers[0].level_in, PSIG(o.boilers[1].pressure_mpa)]); }); return p; }
    var ch = { steam_valve: thr.steam_valve * 1.5, feed_kgs: [6, 14] }, a = end(0.02, ch), dp = 0, dl = 0;
    [0.1, 0.5].forEach(function (dt) { end(dt, ch).forEach(function (x, i) { dp = Math.max(dp, Math.abs(x[0] - a[i][0]), Math.abs(x[2] - a[i][2])); dl = Math.max(dl, Math.abs(x[1] - a[i][1])); }); });
    ck('D1', '0.02, 0.1 and 0.5 s steps agree on a 50 % throttle step', dp < 1 && dl < 0.05, f(dp) + ' psi, ' + f(dl) + ' in (1 psi, 0.05 in)');
    /* almost no steam taken from two nearly level drums: the line's flow is steepest there */
    var st = B.create({ pressure_mpa: [4.5, 4.501], level_in: -5 }), flips = 0, last = 0, d, max = 0;
    ride(st, { steam_valve: 0.02, primary: [0, 1].map(function () { return { flow_kgs: FULL, in_c: 262 }; }) }, 100, 0.5, function (t, o) { d = o.boilers[0].steam_kgs - o.boilers[1].steam_kgs; if (d * last < 0) flips++; last = d; if (t > 20) max = Math.max(max, Math.abs(d)); });
    ck('D2', 'level pair on a cracked throttle, 0.5 s steps: they do not swing', flips <= 1 && max < 0.05, flips + ' turns, ' + f(max) + ' kg/s apart');
    /* feed lost and never found: boils dry and stops taking heat; then a boiler pumped solid */
    st = copy(base.st); var o = ride(st, Object.assign({}, thr, { feed_kgs: 0 }), 1500, 0.5), b = o.boilers[0];
    ck('D3', 'boiled dry: no water, no heat taken, still finite', b.water_kg < 1 && b.Q_kW < 1 && isFinite(b.pressure_mpa) && b.gauge_in < -15 && b.gauge_in > -15.5, f(b.water_kg) + ' kg, ' + f(b.Q_kW) + ' kW, gauge ' + f(b.gauge_in));
    st = copy(base.st); o = ride(st, Object.assign({}, thr, { feed_kgs: 40 }), 900, 0.5); b = o.boilers[0];
    ck('D4', 'overfed: water goes over with the steam, no pressure spike', b.steam_dryness < 0.5 && b.pressure_mpa < 5.7 && b.gauge_in > 15 && b.gauge_in < 15.5, 'dryness ' + f(b.steam_dryness) + ', ' + f(PSIG(b.pressure_mpa)) + ' psig');
  })();
  return rec;
}

/* [what, file, text, put instead]. The text must occur exactly once. */
var FAULTS = [
  ['heat transfer 10 % better', 'data', 'base: 0.198', 'base: 0.167'],
  ['no load term', 'data', 'load: 0.096', 'load: 0.0'],
  ['load exponent 0.3', 'data', 'load_exp: -0.7', 'load_exp: -0.3'],
  ['no flow term', 'data', 'flow: 0.013', 'flow: 0.0'],
  ['still loop floor missing', 'data', 'floor_share: 0.11', 'floor_share: 0.0'],
  ['dry boiler keeps its UA', 'engine', 'Math.min(1, p.water / DRY_KG)', '1'],
  ['dry share ignored in UA', 'engine', 'C.ua * wet, q = d', 'C.ua, q = d'],
  ['floor does not dry out', 'engine', 'if (!(d > 0)) return u.floor_share * full * wet;', 'if (!(d > 0)) return u.floor_share * full * wet;\n    wet = 1;'],
  ['heat not counted along the tube', 'engine', 'T -= (1 - e) * (T - Ts); sum', 'sum'],
  ['mixed cells not corrected, doubled', 'engine', 'r = 1 + 0.5 * n /', 'r = 1 + 1.5 * n /'],
  ['drum wall 2.5 in', 'data', 'drum_wall_in: 1.85', 'drum_wall_in: 2.5'],
  ['level zero at the drum center', 'data', 'zero_below_center_in: 2.8', 'zero_below_center_in: 0'],
  ['drum shorter', 'data', 'drum_straight_in: 144', 'drum_straight_in: 120'],
  ['gauge without ends', 'data', 'tap_span_in: 30.6', 'tap_span_in: 90'],
  ['void at 80 % is 70', 'data', 'psia: 490, ft3: 84', 'psia: 490, ft3: 70'],
  ['void at 20 % is 10', 'data', 'psia: 655, ft3: 25', 'psia: 655, ft3: 10'],
  ['swell in 2 s', 'data', 'tau_s: 12', 'tau_s: 2'],
  ['swell in 40 s', 'data', 'tau_s: 12', 'tau_s: 40'],
  ['swell backward', 'engine', 'b.void_kg = to + (b.void_kg - to)', 'b.void_kg = 2 * b.void_kg - to - (b.void_kg - to)'],
  ['cold feed does not cool the risers', 'engine', '- r.feed * (q.hf - r.h_feed)) / hfg', ') / hfg'],
  ['swell adds water', 'engine', 'b.void_kg = voidVolume(b, q) * q.rg;', 'b.void_kg = voidVolume(b, q) * q.rg; b.M_kg += (st.swell === "held" ? 0 : 0.01 * h);'],
  ['held void still moves', 'engine', "if (st.swell === 'held') b.void_kg = v0 * q.rg; ", "if (st.swell === 'none') b.void_kg = v0 * q.rg; "],
  ['stop shuts in 1 s', 'data', 'stop_shut_s: 0.5', 'stop_shut_s: 1.0'],
  ['stop does not shut', 'engine', 'Math.max(want, b.stop - h', 'Math.max(0.3, b.stop - h'],
  ['steam flows back into a boiler', 'engine', "|| L.P0 <= Ph) return 0;", ") return 0;\n    if (L.P0 <= Ph) return -Math.sqrt(L.c2 * (Ph - L.P0));"],
  ['line loss ten times', 'data', 'line_loss_psi: 15', 'line_loss_psi: 150'],
  ['one boiler gives all', 'engine', 'w: [lineFlow(L[0], P), lineFlow(L[1], P)]', 'w: [lineFlow(L[0], P) + lineFlow(L[1], P), 0]'],
  ['throttle passes a fixed flow', 'engine', 'opening * KVALVE * Math.sqrt(Ph * W.rho_v_sat(Ph) *', 'opening * KVALVE * Math.sqrt(49 *'],
  ['blowdown 2 %', 'data', 'share_of_steam: 0.01', 'share_of_steam: 0.02'],
  ['safeties set at 830', 'data', 'open_psig: [795, 805]', 'open_psig: [830, 840]'],
  ['safeties reseat at 790', 'data', 'reseat_psig: 760', 'reseat_psig: 790'],
  ['a safety passes a quarter', 'data', 'pair_lbhr: 108000', 'pair_lbhr: 27000'],
  ['safety steam not taken from the mass', 'engine', 'h * (r.feed - r.blow - r.safe)', 'h * (r.feed - r.blow)'],
  ['blowdown heat not taken', 'engine', '- r.blow * hb - r.safe * r.out.h);', '- r.safe * r.out.h);'],
  ['feed heat 1 % high', 'engine', 'r.feed * r.h_feed - r.blow', '1.01 * r.feed * r.h_feed - r.blow'],
  ['volume 340 ft3', 'data', 'full_ft3: 355', 'full_ft3: 340'],
  ['pressure forgets P x V', 'engine', 'RHO((U + 1000 * p * V) / M, p)', 'RHO(U / M, p)'],
  ['boiling 3 C hotter than the drum', 'engine', 'heatFromPrimary(r.prim, p.T,', 'heatFromPrimary(r.prim, p.T + 3,'],
  ['steam flow reported 5 % low', 'engine', 'A.steam / dt', '0.95 * A.steam / dt'],
  ['line flow not solved with the pressure', 'engine', 'a: Math.max(0, a)', 'a: 0'],
  ['no water carried over', 'engine', 'var y = Math.max(0,', 'var y = 1 || Math.max(0,']
];

console.log('\nNS Savannah boilers, spec 5.6, 11.1 S2 S3 S3b S5, 11.3 T12 (boiler part)\n');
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
    console.log('  ' + (red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(42) + red.join(' '));
  });
  var never = todo.length === FAULTS.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
  if (never.length) console.log('  NEVER RED: ' + never.join(' '));
  blind += never.length;
  console.log('  ' + todo.length + ' faults, ' + blind + ' blind');
}
console.log('\n' + rec.length + ' checks, ' + failed + ' failed  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exit(failed || blind ? 1 : 0);
