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
    var st = B.create({ pressure_mpa: 3.8, steam_kgs: on.map(function (x) { return x * w0; }), stop_open: on, steel: o.steel,
      level_in: o.level_in, water_kg: o.water_lb && o.water_lb * LB });
    var m0 = st.boilers.map(function (b) { return b.M_kg; }), out = null, dt = 0.25, dr = null, lead = on[0] ? 0 : 1;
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
  miss('F1', 'FIT  69.5 MW, sea trial, against 510, psi', off(r69, [510]), 10, 10.8, 0.5, 'psi');
  fit('F2', 'FIT  75.7 MW, sea trial', steady(75.7, 508, [1, 1]), [482]);
  fit('F3', 'FIT  42.5 MW, end of run 4D', steady(42.5, 508, [1, 1]), [558]);
  if (say) console.log('  -- test points (kept back, never fitted)');
  /* DECLARED MISSES S3b, T12a, T1.0, one cause (5.6): no smooth rule of load and flow passes through the ship's own points;
   * the rule was fitted to the five above and may not be moved for these. 5.6 declares steam pressure good to about
   * 14 psi; the worst here is 15.2, so say 15. */
  var r55 = steady(55, 508, share(GPM.pair, GPM.alone)), r38 = steady(38, 508.5, share(GPM.same_loop, 0)), r45 = steady(45, 508, [1, 1]);
  miss('S3b', '55 MW, 3 pumps, worst drum against 538 / 545, psi', off(r55, [538, 545]), 10, 15.2, 0.5, 'psi');
  miss('T12a', '38 MW, 2 pumps in one loop, 508.5 F, steaming drum against 500, psi', off(r38, [500]), 10, 11.0, 0.5, 'psi');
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

  (function () {
    var w = FULL, dr = { primary: [{ flow_kgs: w, cells_c: [200, 200, 200, 200, 200, 200, 200, 200] }, { flow_kgs: w, in_c: 200 }] };
    var st = B.create({ pressure_mpa: 4, level_in: -3, steel: false }), u0 = st.boilers.map(function (b) { return b.U_kJ; }), o = ride(st, dr, 1, 0.1);
    var ok = o.boilers.every(function (b, i) { return b.Q_cells_kW.every(function (q) { return q < 0; }) && b.pressure_mpa < 4 && st.boilers[i].U_kJ < u0[i]; });
    ck('U7', 'hot boiler warms a cold loop: every cell takes heat, the drum loses it', ok && o.boilers[1].primary_out_c > 201, f(o.boilers[0].Q_kW) + ' / ' + f(o.boilers[1].Q_kW) + ' kW, loop leaves at ' + f(o.boilers[1].primary_out_c) + ' C');
    var b = r76.out.boilers[0], tin = r76.dr.primary[0].in_c, p = MPA(1735);
    near('U8', 'loop outlet: heat by its temperatures over heat taken', w * (W.h_l(tin, p) - W.h_l(b.primary_out_c, p)) / b.Q_kW, 1, 0.005, '');
    function ua(share) {   /* still loop, a degree of difference: the floor, so UA goes as the water */
      var Ts = W.T_sat(4), c = []; for (var i = 0; i < 8; i++) c.push(Ts + 1);
      return B.step(B.create({ pressure_mpa: 4, water_kg: share * 8500 * LB }), 0.02, { primary: { flow_kgs: 0, cells_c: c } }).boilers[0].ua_kW_K;
    }
    ck('U9', 'UA whole at 55 % of the water, half at 25 %', Math.abs(ua(0.55) / ua(0.95) - 1) < 1e-6 && Math.abs(ua(0.25) / ua(0.95) - 0.5) < 0.01, f(ua(0.55) / ua(0.95)) + ', ' + f(ua(0.25) / ua(0.95)));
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
    within('L6', 'steam below the surface at 80 %', ends[4], 81, 90, 'ft3');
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

  /* T3's demand: 173 % of the 69 MW flow, imposed, feed left where it was. The water runs out, so the gauge must say so. */
  (function () {
    var r = steady(69, 508, [1, 1], { water_lb: 8500 }), pts = [], q = 69000, top = -99, rise = 0, t0 = 0, alarm = 0, wcp = 2 * FULL * CP(C(508));
    r.dr.steam_kgs *= 1.73;
    ride(r.st, r.dr, 240, 0.1, function (t, o) {
      q += (o.boilers[0].Q_kW + o.boilers[1].Q_kW - q) * 0.0125;                 /* loop follows in 8 s, average held at 508 F */
      r.dr.primary.forEach(function (p) { p.in_c = C(508) + q / 2 / wcp; });
      pts.push(o.boilers[0].level_in); if (!alarm && o.boilers[0].level_in < -11.5) alarm = t;
    });
    for (var i = 0; i < 600; i++) if (pts[i] > top) { top = pts[i]; t0 = i; }
    for (i = t0 + 1; i < pts.length; i++) rise = Math.max(rise, pts[i] - pts[i - 1]);
    ck('L8', '173 % steam flow for 4 min, feed unchanged: after its first peak the level only falls, past -11.5 in', rise < 1e-6 && alarm > 0,
      'peak ' + f(top) + ' in at ' + f((t0 + 1) / 10) + ' s, alarm at ' + f(alarm) + ' s, ' + f(pts[pts.length - 1]) + ' in at the end, largest rise ' + f(rise));
  })();

  /* ------------------------------------------------------------ swell: which way first */
  var base = steady(50, 508, [1, 1], { level_in: -1 }), thr = onValve(base), L0 = base.out.boilers[0].level_in;
  function trace(ch, swell, dt) {
    var st = copy(base.st), pts = []; if (swell) st.swell = swell;
    ride(st, Object.assign({}, thr, ch), 120, dt || 0.1, function (t, o) { pts.push([t, o.boilers[0].level_in - L0, o.boilers[0].pressure_mpa, o.boilers[0].water_kg]); });
    return pts;
  }
  function at(p, t) { return p.reduce(function (a, x) { return Math.abs(x[0] - t) < Math.abs(a[0] - t) ? x : a; }); }
  var up = trace({ steam_valve: thr.steam_valve * 1.2 }), upHeld = trace({ steam_valve: thr.steam_valve * 1.2 }, 'held');
  /* Signs only: no size of swell on this ship is on record. Sizes are notes. */
  var peak = up.reduce(function (a, x) { return x[1] > a[1] ? x : a; });
  ck('W1', 'throttle opened 20 % at 50 MW: level is up at 5 s; with swell held it is down', at(up, 5)[1] > 0 && at(upHeld, 5)[1] < 0, f(at(up, 5)[1]) + ' in against ' + f(at(upHeld, 5)[1]));
  ck('W2', '...and falls in the end, held or not', peak[0] < 119 && at(up, 120)[1] < peak[1] && at(upHeld, 120)[1] < at(upHeld, 5)[1], f(at(up, 120)[1]) + ' in at 120 s, held ' + f(at(upHeld, 120)[1]));
  note('its peak: +' + f(peak[1]) + ' in at ' + f(peak[0]) + ' s');
  ck('W3', 'swell changes neither pressure nor water', up.every(function (x, i) { return Math.abs(x[2] - upHeld[i][2]) < 1e-9 && Math.abs(x[3] - upHeld[i][3]) < 1e-6; }), 'both rides alike to 1e-9');
  var coldFeed = { feed_kgs: thr.feed_kgs.map(function (x) { return x * 1.3; }), feed_h: W.h_l(C(100), 6) }, cold = trace(coldFeed), coldHeld = trace(coldFeed, 'held');
  var low = cold.reduce(function (a, x) { return x[1] < a[1] ? x : a; });
  ck('W4', 'cold feed (100 F, 30 % more): level is down at 5 s; with swell held it is up', at(cold, 5)[1] < 0 && at(coldHeld, 5)[1] > 0 && at(cold, 60)[1] > 0, f(at(cold, 5)[1]) + ' in against ' + f(at(coldHeld, 5)[1]) + ', ' + f(at(cold, 60)[1]) + ' at 60 s');
  note('its lowest: ' + f(low[1]) + ' in at ' + f(low[0]) + ' s');
  var warm = trace({ feed_kgs: thr.feed_kgs.map(function (x) { return x * 1.3; }) }), warmLow = Math.min.apply(null, warm.map(function (x) { return x[1]; }));
  note('30 % more feed at its normal temperature: lowest ' + f(warmLow) + ' in, no shrink to see');
  (function () {     /* 63 % of a step in steam made, at a fixed pressure: 5.6's 10 s, fitted to a figure with its 10 s ramp taken out. The drum adds about 3 s; band 4 s */
    var st = copy(base.st), v0 = base.out.boilers[0].void_m3, end = trace({ steam_valve: thr.steam_valve * 1.2 }), t63 = 0, s2 = copy(base.st), fin;
    fin = ride(s2, Object.assign({}, thr, { steam_valve: thr.steam_valve * 1.2 }), 300, 0.5).boilers[0].void_m3;
    ride(st, Object.assign({}, thr, { steam_valve: thr.steam_valve * 1.2 }), 100, 0.1, function (t, o) { t63 = t; return (o.boilers[0].void_m3 - v0) / (fin - v0) < 0.632; });
    within('W5', 'swell 63 % done after a load step', t63, 6, 14, 's');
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

  (function () {
    var lo = 3, hi = 4, P, o, i;
    for (i = 0; i < 40; i++) { P = (lo + hi) / 2; o = B.step(B.create({ pressure_mpa: P, level_in: -3 }), 1e-3, { steam_valve: 1 }); if (PSIG(o.header_mpa) > 460) hi = P; else lo = P; }
    near('H7', 'throttle opening 1 with the header at 460 psig, thousand lb/hr', KLBH(o.steam_kgs), 307.4, 1, 'klb/hr');
    near('H8', '...and the drums stand over it by', PSIG(o.boilers[0].pressure_mpa) - 460, 15, 0.75, 'psi');
    var st = B.create({ pressure_mpa: 4, level_in: -3, stop_open: 0 }), t1 = 0;
    ride(st, { stop_open: 1 }, 2, 0.02, function (t, x) { if (!t1 && x.boilers[0].stop_open === 1) t1 = t; });
    near('H9', 'steam stop opens in', t1, 0.5, 0.03, 's');
    function dry(space) {
      var T = W.T_sat(4), rl = W.rho_l(T, 4);
      return B.step(B.create({ pressure_mpa: 4, water_kg: (B.SI.V - space * B.SI.V_drum) * rl }), 1e-3, {}).boilers[0].steam_dryness;
    }
    ck('H10', 'water goes over once steam space is under 5 % of the drum', dry(0.055) === 1 && Math.abs(dry(0.04) - 0.8) < 0.01, 'dryness ' + f(dry(0.055)) + ' at 5.5 %, ' + f(dry(0.04)) + ' at 4 %');
    /* far more asked than the line can pass: 0.45 of drum pressure drives it, by the same law that loses 15 psi at rated flow */
    o = B.step(B.create({ pressure_mpa: 4, level_in: -3 }), 1e-4, { steam_kgs: 1e5 });
    near('H11', 'most one line passes, over the law at 45 % of drum pressure', o.boilers[0].steam_kgs / (153700 * LB / 3600 * Math.sqrt(0.45 * 4 / (15 * PSI) * W.rho_v_sat(4) / W.rho_v_sat(MPA(480)))), 1, 0.01, '');
  })();

  /* ------------------------------------------------------------ safeties */
  (function () {
    function opens(psig) { return B.step(B.create({ pressure_mpa: MPA(psig), level_in: -3 }), 1e-3, {}).boilers[0].safety_open.join(); }
    ck('V1', 'first safety opens at 795, second at 805 psig', opens(794) === 'false,false' && opens(796) === 'true,false' && opens(804) === 'true,false' && opens(806) === 'true,true', '794 ' + opens(794) + '; 796 ' + opens(796) + '; 804 ' + opens(804) + '; 806 ' + opens(806));
    var st = copy(base.st), dr = copy(thr), re = 0, max = 0, was = false;
    dr.stop_open = [0, 1]; dr.feed_kgs = [0, 25]; dr.primary[0].in_c = 285; dr.primary[1] = { flow_kgs: 0, in_c: 264 };
    ride(st, dr, 300, 0.02, function (t, o) { max = Math.max(max, PSIG(o.boilers[0].pressure_mpa)); });
    ride(st, dr, 100, 0.02, function (t, o) { was = o.boilers[0].safety_open[0]; return !was; });      /* on to a moment with one open */
    dr.primary[0].in_c = 260;
    ride(st, dr, 300, 0.02, function (t, o) { var b = o.boilers[0], open = b.safety_open[0] || b.safety_open[1]; if (was && !open) { re = PSIG(b.pressure_mpa); return false; } was = open; });
    /* First valve flowing at 804.8, heat that would take the drum over 805 in this step were it shut: it copes, the second stays shut */
    function near805() {
      var x = B.create({ pressure_mpa: MPA(804.8), level_in: -3, stop_open: 0, steel: false }); x.boilers[0].safety[0] = true;
      return B.step(x, 0.25, { stop_open: 0, primary: { flow_kgs: FULL, in_c: 279 } }).boilers[0];
    }
    var o1 = near805();
    ck('V6', 'second safety is judged with the first one flowing', o1.safety_open.join() === 'true,false', f(PSIG(o1.pressure_mpa)) + ' psig, ' + o1.safety_open.join());
    ck('V2', '...pressure is held by the safeties', max < 810 && max > 794, 'highest ' + f(max) + ' psig (under 810)');
    near('V3', 'loop cooled while one is open: it reseats at', re, 760, 1, 'psig');
    var s2 = B.create({ pressure_mpa: MPA(806), level_in: -3 }), o = B.step(s2, 0.02, {}).boilers[0];
    near('V4', 'both open at 806 psig pass, thousand lb/hr', KLBH(o.safety_kgs), 108 * (806 + 14.7) / 814.7, 2, 'klb/hr');
  })();

  (function () {     /* solid with water, stop shut, still fed: a few kg move it from set point to reseat */
    var lo = 1e9, hi = 0, sum = 0, st = B.create({ pressure_mpa: 4, level_in: 20, stop_open: 0 });
    ride(st, { stop_open: 0, feed_kgs: 5, feed_h: 650, primary: [0, 1].map(function () { return { flow_kgs: FULL, in_c: 264 }; }) }, 400, 0.5, function (t, o) {
      if (t > 100) { var b = o.boilers[0], p = PSIG(b.pressure_mpa); lo = Math.min(lo, p); hi = Math.max(hi, p); sum += b.safety_kgs / 600; }
    });
    ck('V5', 'solid boiler still fed, 0.5 s steps: safeties hold it between reseat and set point and pass the feed', lo > 759 && hi < 806 && Math.abs(sum - 5) < 0.25, f(lo) + ' to ' + f(hi) + ' psig, ' + f(sum) + ' kg/s for 5');
    lo = 1e9; hi = 0; st = B.create({ pressure_mpa: 4, level_in: 28 });
    ride(st, { feed_kgs: 5, feed_h: 650, steam_kgs: 9 }, 200, 0.5, function (t, o) { if (t > 100) { var p = PSIG(o.boilers[0].pressure_mpa); lo = Math.min(lo, p); hi = Math.max(hi, p); } });
    note('two full boilers fed 10 and asked for 9 kg/s: ' + f(lo) + ' to ' + f(hi) + ' psig');
  })();

  /* ------------------------------------------------------------ shell and drum steel, 4.5 */
  (function () {
    /* Against a wall of 200 thin slices worked here: 3,500 Btu/F of steel 1.85 in thick, cp 0.13, one side in water. */
    var L = 1.85 * 0.0254, rc = 7850 * 0.13 * 4.1868, CW = 3500 * 1.899101, A = CW / rc / L, n = 200, dx = L / n, k = 0.045, T = [], i, t, dt = 0.0015, q = [], u, was = 0, worst = 0;
    for (i = 0; i < n; i++) T.push(0);
    var g0 = 1 / (dx / 2 / k + 1 / 5), a = k / dx, E = 0, eng = (base.st.boilers[0].steel_c || [0]).map(function () { return 0; }), got = 0, text = [], next = [5, 30, 120];
    for (t = 0; next.length; t += dt) {
      if (t >= next[0] - 1e-9) {
        while (was < next[0] - 1e-9) { got -= B.stepSteel(eng, 1, 1, 0.25) * 0.25; was += 0.25; }
        worst = Math.max(worst, Math.abs(got / E - 1)); text.push(next[0] + ' s ' + f(got) + ' / ' + f(E)); next.shift();
      }
      var flux = g0 * (1 - T[0]); E += flux * A * dt;
      for (i = 0; i < n; i++) { u = i < n - 1 ? a * (T[i] - T[i + 1]) : 0; T[i] += dt * (flux - u) / (rc * dx); flux = u; }
    }
    ck('K1', 'heat soaked up after 1 C, kJ, engine / fine wall', worst < 0.05, text.join(', ') + ' (5 %)');
    for (i = 0; i < 20000; i++) got -= B.stepSteel(eng, 1, 1, 0.25) * 0.25;
    near('K2', 'in the end it holds, Btu/F', got / 1.899101, 3500, 5, 'Btu/F');
    var bare = steady(76, 508, [1, 1], { steel: false, T: 600 }), clad = steady(76, 508, [1, 1], { T: 600 });
    near('K3', 'steel does not move the steady drum, 76 MW, psi', gauge(clad) - gauge(bare), 0, 0.1, 'psi');
    var s0 = copy(base.st); s0.boilers.forEach(function (b) { b.steel_c = null; });
    var dr = Object.assign({}, thr, { steam_valve: thr.steam_valve * 1.2 }), a1 = [], a2 = [], pt = function (to) { return function (t, o) { [5, 15, 30, 60].forEach(function (x) { if (Math.abs(t - x) < 1e-6) to.push(PSIG(o.boilers[0].pressure_mpa) - gauge(base)); }); }; };
    ride(copy(base.st), dr, 60, 0.1, pt(a1)); ride(s0, dr, 60, 0.1, pt(a2));
    ck('K4', 'throttle opened 20 %: steel gives heat back, the drum falls slower', a1.every(function (x, i) { return x > a2[i]; }), 'psi at 5, 15, 30, 60 s: ' + a1.map(f).join(', ') + '; without steel ' + a2.map(f).join(', '));
  })();

  /* ------------------------------------------------------------ books */
  /* A rough ride with everything moving, M and U of the boilers against the flows reported. */
  function books(dt) {
    var r = steady(60, 508, [1, 1], { T: 60 }), st = r.st, steel = function () { return st.boilers.reduce(function (a, b) { return a + (b.steel_c || []).reduce(function (x, y) { return x + y / b.steel_c.length; }, 0) * 3500 * 1.899101; }, 0); }, sum = function (k) { return st.boilers[0][k] + st.boilers[1][k]; }, m0 = sum('M_kg'), u0 = sum('U_kJ') + steel(), dm = 0, du = 0, seen = 0;
    var hf = feedH(60), n = Math.round(400 / dt), i, o, dr, t;
    for (i = 0; i < n; i++) {
      t = i * dt;
      dr = { primary: [{ flow_kgs: FULL * (t < 60 ? 1 : 0.05), in_c: 272 }, { flow_kgs: FULL, in_c: t < 200 ? 285 : 230 }], blowdown: 1, feed_kgs: [t < 100 ? 30 : 0, 20], feed_h: hf,
        steam_valve: t < 30 ? 0.8 : t < 200 ? 0 : 1.5, stop_open: [t < 30 || t > 250 ? 1 : 0, 1] };
      o = B.step(st, dt, dr);
      o.boilers.forEach(function (b) { dm += dt * (b.feed_kgs - b.steam_kgs - b.safety_kgs - b.blowdown_kgs); du += dt * (b.Q_kW + b.feed_kgs * hf - b.steam_kW - b.other_loss_kW); seen += dt * b.safety_kgs; });
    }
    return { m: (sum('M_kg') - m0 - dm) / m0, u: (sum('U_kJ') + steel() - u0 - du) / u0, seen: seen };
  }
  var bk = books(0.1);
  ck('B1', 'mass closes over a rough 400 s ride, share', Math.abs(bk.m) < 1e-9 && bk.seen > 1, f(bk.m) + ' (1e-9), safeties passed ' + f(bk.seen) + ' kg');
  ck('B2', 'energy closes, steel counted, share', Math.abs(bk.u) < 1e-9, f(bk.u) + ' (1e-9)');
  (function () {     /* mass and energy fill the volume at the pressure given: worked here from water properties */
    var b = up.length && r76.st.boilers[0], P = b.P, T = W.T_sat(P), rl = W.rho_l(T, P), rg = W.rho_v_sat(P), V = 355 * FT3;
    var x = (b.M_kg / V - rl) / (rg - rl), ml = V * (1 - x) * rl, mg = V * x * rg, u = ml * W.h_f(P) + mg * W.h_g(P) - 1000 * P * V;
    near('B3', 'energy of saturated water and steam filling 355 ft3 at that mass and pressure, over the state\'s', u / b.U_kJ, 1, 1e-4, '');
  })();

  /* ------------------------------------------------------------ dry steam, starting steel */
  (function () {
    var st = B.create({ pressure_mpa: 4, water_kg: 0, steel: false }), b = st.boilers[0]; b.U_kJ += 60 * b.M_kg; b.P = 4;
    var o = B.step(st, 1e-3, {}).boilers[0], h = (b.U_kJ + 1000 * o.pressure_mpa * 355 * FT3) / b.M_kg;
    ck('D5', 'boiler with steam only, heated: superheated, at the temperature of that enthalpy', o.water_kg === 0 && o.T_sat_c > W.T_sat(o.pressure_mpa) + 10 && Math.abs(o.T_sat_c - W.T_from_h(h, o.pressure_mpa)) < 0.5, f(o.T_sat_c) + ' C, saturation ' + f(W.T_sat(o.pressure_mpa)));
    var s2 = B.create({ pressure_mpa: 4, level_in: -3, steel_c: [200, 260] }), t2 = s2.boilers.map(function (x) { return x.steel_c && x.steel_c[0]; }), o2 = ride(s2, {}, 60, 0.1).boilers;
    ck('K5', 'steel started at 200 C takes heat from a 250 C drum, at 260 C gives it', t2.join() === '200,260' && o2[0].steel_kW < 0 && o2[1].steel_kW > 0 && o2[0].pressure_mpa < 4 && o2[1].pressure_mpa > 4, t2.join(' / ') + ' C: ' + f(o2[0].steel_kW) + ' / ' + f(o2[1].steel_kW) + ' kW after 60 s');
  })();

  /* ------------------------------------------------------------ a broken steam line; the formula retyped, Napier's rule as the outside witness */
  (function () {
    var A = 0.0254 * 0.0254, P0 = MPA(500), pa = P0 / PSI, G = 0.667 * A * Math.sqrt(P0 * 1e6 * W.rho_v_sat(P0));
    function one(d, stop, s) { s = s || B.create({ pressure_mpa: P0, level_in: -3, stop_open: stop === undefined ? 1 : stop }); return B.step(s, 1e-3, d).boilers[0]; }
    var t = one({ line_break: [A, 0] }).torn_kgs, nap = 51.45 * pa * LB / 3600;
    ck('X1', 'broken line, 1 in2 at 500 psig: choked steam, within 6 % of Napier\'s rule', Math.abs(t / G - 1) < 0.005 && Math.abs(t / nap - 1) < 0.06, f(t) + ' kg/s, Napier ' + f(nap));
    var u = [0.5, 0.8, 1].map(function (b) { return one({ line_break: [A, 0], line_back_mpa: [b * P0, 0] }).torn_kgs / G; });
    ck('X2', '...pressure outside at 0.5 of the line\'s changes nothing, at 0.8 leaves 83 %, level with it none', Math.abs(u[0] - 1) < 0.005 && Math.abs(u[1] - 0.831) < 0.01 && u[2] < 1e-3, u.map(f).join(', '));
    var v = [one({ line_break: [A, 0], stop_open: [0, 0] }, 0).torn_kgs, one({ line_break: [A, 0], line_after: [true, false], stop_open: [0, 0] }, 0).torn_kgs, one({ line_break: [A, 0], line_after: [true, false] }).torn_kgs];
    ck('X3', '...the shut stop ends a break behind it and not one before it', Math.abs(v[0] / G - 1) < 0.005 && v[1] === 0 && Math.abs(v[2] / G - 1) < 0.02, v.map(f).join(', ') + ' kg/s');
    var s = B.create({ pressure_mpa: P0, level_in: -8, steam_kgs: 0 }), l0 = B.read(s).boilers[0].level_in, l1; for (var i = 0; i < 20; i++) l1 = B.step(s, 0.1, { line_break: [20 * A, 0] }).boilers[0].level_in;
    ck('X4', '...20 in2: the level swells though water is lost', l1 - l0 > 2, f(l0) + ' to ' + f(l1) + ' in in 2 s');
    s = B.create({ pressure_mpa: P0, level_in: -3, stop_open: 0 }); var o = B.step(s, 1, { header_break: 26 * A, stop_open: [0, 0], steam_valve: 1 });
    ck('X5', 'shared line open to the room, both stops shut: it stands at the pressure of the room', Math.abs(s.header_mpa - 0.101325) < 1e-6 && o.header_torn_kgs === 0, f(PSIG(s.header_mpa)) + ' psig');
    var hw = W.h_f(P0), hs = W.h_g(P0), e = [null, hw, hs].map(function (h) { var x = B.create({ pressure_mpa: P0, level_in: -3 }), m = x.boilers[0].M_kg, U = x.boilers[0].U_kJ, o = B.step(x, 0.1, h ? { feed_back_kgs: [50, 0], feed_back_h: [h, 0] } : {}).boilers[0]; return [m - x.boilers[0].M_kg, U - x.boilers[0].U_kJ, o.back_kW]; });
    ck('X6', 'what runs back through a torn feed line leaves with its own mass and heat, water or steam', Math.abs(e[1][0] - e[0][0] - 5) < 0.01 && Math.abs((e[1][1] - e[0][1]) / (5 * hw) - 1) < 0.02 && Math.abs((e[2][1] - e[0][1]) / (5 * hs) - 1) < 0.02 && Math.abs(e[1][2] / (50 * hw) - 1) < 0.001, e.map(function (v) { return v.map(f).join('/'); }).join(', '));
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
  ['broken line always choked', 'engine', '(back / P - 0.55) / 0.45', '0'],
  ['swell does not see the break', 'engine', 'r.out.dry * (w + r.safe + r.torn)', 'r.out.dry * (w + r.safe)'],
  ['every line break before the stop', 'engine', 'after = !!pick(dr.line_after, i, false)', 'after = false'],
  ['broken line passes half', 'data', 'break_flow: 0.667', 'break_flow: 0.333'],
  ['broken shared line falls to a vacuum', 'engine', 'dr.header_break > 0 ? dr.header_back_mpa || P_ATM : 0', '0'],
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
  ['void at 80 % is 70', 'data', 'psia: 526, ft3: 83', 'psia: 526, ft3: 70'],
  ['void at 20 % is 10', 'data', 'psia: 646, ft3: 25', 'psia: 646, ft3: 10'],
  ['swell in 2 s', 'data', 'tau_s: 10', 'tau_s: 2'],
  ['swell in 40 s', 'data', 'tau_s: 10', 'tau_s: 40'],
  ['swell backward', 'engine', 'b.void_kg = to + (b.void_kg - to)', 'b.void_kg = 2 * b.void_kg - to - (b.void_kg - to)'],
  ['cold feed does not cool the risers', 'engine', '- r.feed * (q.hf - r.h_feed)) / hfg', ') / hfg'],
  ['swell adds water', 'engine', 'b.void_kg = voidVolume(b, q) * q.rg;', 'b.void_kg = voidVolume(b, q) * q.rg; b.M_kg += (st.swell === "held" ? 0 : 0.01 * h);'],
  ['held void still moves', 'engine', "if (st.swell === 'held') b.void_kg = v0 * q.rg; ", "if (st.swell === 'none') b.void_kg = v0 * q.rg; "],
  ['stop shuts in 1 s', 'data', 'stop_shut_s: 0.5', 'stop_shut_s: 1.0'],
  ['stop does not shut', 'engine', 'Math.max(want, b.stop - h', 'Math.max(0.3, b.stop - h'],
  ['steam flows back into a boiler', 'engine', "|| L.P0 <= Ph) return 0;", ") return 0;\n    if (L.P0 <= Ph) return -Math.sqrt(L.c2 * (Ph - L.P0));"],
  ['line loss ten times', 'data', 'line_loss_psi: 15', 'line_loss_psi: 150'],
  ['one boiler gives all', 'engine', 'var w = [lineFlow(L[0], P), lineFlow(L[1], P)];', 'var w = [lineFlow(L[0], P) + lineFlow(L[1], P), 0];'],
  ['throttle passes a fixed flow', 'engine', 'opening * KVALVE * Math.sqrt(Ph * W.rho_v_sat(Ph) *', 'opening * KVALVE * Math.sqrt(49 *'],
  ['blowdown 2 %', 'data', 'share_of_steam: 0.01', 'share_of_steam: 0.02'],
  ['safeties set at 830', 'data', 'open_psig: [795, 805]', 'open_psig: [830, 840]'],
  ['safeties reseat at 790', 'data', 'reseat_psig: 760', 'reseat_psig: 790'],
  ['a safety passes a quarter', 'data', 'pair_lbhr: 108000', 'pair_lbhr: 27000'],
  ['safety steam not taken from the mass', 'engine', 'r.M -= h * r.safe; ', ''],
  ['blowdown heat not taken', 'engine', '- r.blow * hb - r.back', '- r.back'],
  ['heat of water run back not taken', 'engine', '- r.back * r.h_back);', ');'],
  ['feed heat 1 % high', 'engine', 'r.steel + r.feed * r.h_feed', 'r.steel + 1.01 * r.feed * r.h_feed'],
  ['void anchored at 490 psia again', 'data', 'psia: 526, ft3: 83', 'psia: 490, ft3: 84'],
  ['no reverse heat', 'engine', 'q[i] = g * (Tc[i] - Ts); sum', 'q[i] = Math.max(0, g * (Tc[i] - Ts)); sum'],
  ['loop outlet is its inlet', 'engine', '(wcp > 0 ? T : prim.in_c)', 'prim.in_c'],
  ['saturation heat capacity, 2 % high', 'engine', 'CPT.push((W.h_l(tc + 2, pp) - W.h_l(tc - 2, pp)) / 4)', 'CPT.push(W.cp_l(tc))'],
  ['dry share 0.2', 'data', 'dry_share: 0.5', 'dry_share: 0.2'],
  ['dry share 0.9', 'data', 'dry_share: 0.5', 'dry_share: 0.9'],
  ['throttle 20 % bigger', 'data', 'valve_ref_psig: 460', 'valve_ref_psig: 380'],
  ['line loss 5', 'data', 'line_loss_psi: 15', 'line_loss_psi: 5'],
  ['stop opens in 5 s', 'data', 'stop_open_s: 0.5', 'stop_open_s: 5'],
  ['water over at 30 % steam space', 'data', 'wet_share: 0.05', 'wet_share: 0.3'],
  ['line not choked', 'data', 'choke_share: 0.45', 'choke_share: 45'],
  ['line choked at a tenth', 'data', 'choke_share: 0.45', 'choke_share: 0.1'],
  ['second safety never opens', 'data', 'open_psig: [795, 805]', 'open_psig: [795, 900]'],
  ['safety does not cycle inside a step', 'engine', 'if (P(w) > set) return w;', 'return w;'],
  ['steel 105 Btu/F short', 'data', 'btuF: 3500', 'btuF: 3395'],
  ['steam may fill the boiler', 'engine', 'Math.min(b.void_kg / p.rg, a * V_BELOW, a / (1 - a) * p.Vl, ', 'Math.min(b.void_kg / p.rg, '],
  ['second safety judged with the first shut', 'engine', '(n ? P(w) : Math.max(Pe, b.P))', 'Math.max(Pe, b.P)'],
  ['dry steam stays at saturation', 'engine', 'Vl = 0; Ts = TFH(h, P); }', 'Vl = 0; }'],
  ['starting steel temperature ignored', 'engine', 'pick(o.steel_c, i, W.T_sat(P))', 'W.T_sat(P)'],
  ['upper swell anchor at 90 % steam', 'data', 'load: 0.777', 'load: 0.9'],
  ['steel as one thin lump', 'engine', 'var g0 = 1 / (1 / (2 * SK)', 'var g0 = 1 / (0 / (2 * SK)'],
  ['steel does not conduct inward', 'data', 'k_W_mK: 45', 'k_W_mK: 4.5'],
  ['steel in two layers', 'data', 'layers: 12', 'layers: 2'],
  ['steel left out', 'data', 'on: true', 'on: false'],
  ['steel heat not given to the drum', 'engine', 'r.heat.total + r.steel + ', 'r.heat.total + '],
  ['steel heat given the wrong way', 'engine', '(was - now) * SC / h', '(now - was) * SC / h'],
  ['a steady leak through the shell', 'engine', 'return (was - now) * SC / h;', 'return (was - now) * SC / h - 300;'],
  ['volume 340 ft3', 'data', 'full_ft3: 355', 'full_ft3: 340'],
  ['pressure forgets P x V', 'engine', 'RHO((U + 1000 * p * V) / M, p)', 'RHO(U / M, p)'],
  ['boiling 3 C hotter than the drum', 'engine', 'heatFromPrimary(r.prim, p.T,', 'heatFromPrimary(r.prim, p.T + 3,'],
  ['steam flow reported 5 % low', 'engine', 'A.steam / dt', '0.95 * A.steam / dt'],
  ['line flow not solved with the pressure', 'engine', '(L.a + Math.sqrt(L.a * L.a + 4', '(0 + Math.sqrt(0 + 4'],
  ['level does not follow the water', 'engine', 'levelOf(p.Vl + vv)', 'levelOf(5 + vv)'],
  ['no water carried over', 'engine', 'var y = Math.max(0, Math.min(', 'var y = 1 || Math.max(0, Math.min(']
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
