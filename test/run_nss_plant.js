/* run_nss_plant.js: the NS Savannah's four modules as one plant (engines/nss/nss_plant.js) against NSS_ENGINE_SPEC 11.3 and
 * lines 1 to 6 of NSS_COUPLINGS.md. T1 is the one that counts.
 *
 * LIMITS with a section number are the spec's, set before the engine existed. Those marked [estimate] are not in the spec:
 * "seen" means written after a trial run had been seen, so it guards against change and proves nothing about the ship.
 * A DECLARED MISS is a spec limit the plant does not meet, kept with its measured value and cause (11.0 item 5): red if the
 * value moves either way, or if it starts to pass. A Study that misses is handled the same way, but is no fault of the plant.
 * ON THE LIMIT is a value so near a spec limit that rounding decides: held at its measured value like a miss, and not
 * counted as met.
 * T1 and T11b are not fitted: T11b's table was read off the figure before the ride was first run. Points at 0 minutes that are inputs (power, rise) are printed, not counted.
 * EVERY CHECK MUST BE SEEN RED: the second half injects one fault at a time and names checks it has to turn.
 *
 * Groups and faults run as separate processes, two at a time (NSS_JOBS to change).
 * Run: node test/run_nss_plant.js [--no-mutations] [--verbose] [--only=T1,seams] */
'use strict';
if (process.argv.indexOf('--route=__ci_shards_none__') >= 0) { console.log('0 runs, ' + (+process.env.RD_FORK_JOBS || 2) + ' at a time'); process.exit(1); }   /* asked by run_ci_shards.js */
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['nss_data_reactor', 'nss_data_loop', 'nss_data_boiler', 'nss_data_pressurizer', 'nss_core', 'nss_reactor', 'nss_loop', 'nss_boiler', 'nss_pressurizer', 'nss_plant'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var W = globalThis.RD.pwr2.water, PSI = 6.894757e-3, LBH = 2.20462262 * 3600, BTU = 2.326;
var VERBOSE = process.argv.indexOf('--verbose') > 0;

function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) {
    var s = SRC[f];
    if (f === file) { if (s.split(from).length !== 2) throw new Error('fault text not found once: ' + from); s = s.replace(from, function () { return to; }); }
    new Function('RD_ROOT', s.replace("typeof globalThis !== 'undefined' ? globalThis : this", 'RD_ROOT').replace(/\}\)\(root\);\s*$/, '})(RD_ROOT);'))(root);
  });
  return root.RD.nss;
}
function F(c) { return c * 1.8 + 32; }
function psig(p) { return p / PSI - 14.696; }
function pad(x, n) { return String(x).padStart(n); }

/* T1's feed enthalpy, Btu/lb [estimate], OWNER RULING 2026-12-30 (section 13): the ship's own steady points together. Changed from
 * 326 after T1 had been scored, and it helps T1's power, so 326 and 314 stay printed beside it. */
var FEED_T1 = 285, FEED_BESIDE = [326, 314];
/* ---------------------------------------------------------------- the ship, 11.3 */
var SHIP = {
  MW: { ship: [45, 29.7, 18.5, 13.5, 11.7, 11.1, 11.4], lim: [2, 2, 2, 1, 1, 1, 1], text: 'power, MW', d: 1 },
  dT: { ship: [0, 6.6, 11.6, 13.0, 13.0, 11.9, 10.4], lim: [1, 1, 1, 1, 1, 1, 1], text: 'true average, rise, F', d: 1 },
  ps: { ship: [540, 660, 700, 718, 724, 726, 725], lim: [10, 10, 10, 10, 10, 10, 10], text: 'steam, psig', d: 0 }
};
/* Figure 82, MW by minutes, finer than the table: what the ship made in all. 1 MW of reading error is worth 180 MJ at 3 min */
var FIG82 = [[0, 45], [0.2, 44.6], [0.4, 42.4], [0.6, 37.6], [0.8, 33.3], [1, 29.7], [1.2, 26.6], [1.4, 24.1], [1.6, 22], [2, 18.5], [2.5, 15.6], [3, 13.5], [3.5, 12.5], [4, 11.7], [5, 11.1], [6, 11.4]];
/* T11b: Figure V-C1, Reactor Systems Tests PDF p 165, read against the grid lines beside each point, since the page is tilted.
 * Power is % of 50.1 MW (3e-5 A at 1.67 MW per microamp): 86.2, 61.5, 45.5, 36.7, 32.4, 30.7, 28.0. */
var VC1 = {
  MW: { ship: [43.2, 30.8, 22.8, 18.4, 16.2, 15.4, 14.0], lim: [3, 3, 3, 2, 2, 2, 2], text: 'power, MW', d: 1 },
  ps: { ship: [558, 655, 688, 704.5, 707, 706, 704], lim: [10, 10, 10, 10, 10, 10, 10], text: 'steam, psig', d: 0 },
  lv: { ship: [0, 7.6, 10.0, 11.3, 10.5, 8.5, 6.9], lim: [2, 2, 2, 2, 2, 2, 2], text: 'pressurizer level, rise, in', d: 1 },
  thermo: [508.1, 510.7, 515.8, 518.5, 519.3, 519.3, 518.7], P: [1732, 1755, 1767, 1756, 1737, 1725, 1712], level0: 29.6,
  /* steam, 1,000 lb/hr by minutes; the first point is the plant's own steady flow (the figure: about 155) */
  flow: [[0.04, 149], [0.05, 109], [0.08, 96], [0.13, 81], [0.18, 72], [0.27, 65], [0.38, 60.5], [0.5, 59.7], [1.1, 59], [1.25, 45], [1.75, 44], [2, 41], [2.5, 39.5], [3, 40], [5, 41], [5.2, 43.5], [5.7, 40]]
};
function along(p, x) { for (var i = 1; i < p.length; i++) if (x <= p[i][0]) return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * Math.max(0, x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[p.length - 1][1]; }
var THERMO = [508, 510, 514.6, 516.7, 517.6, 517.6, 516.7];
/* Declared misses: check -> { at, band, why }. band: about a tenth of the limit, so a real change shows. */
var WHY = {
  edge: 'T1 rise at 1 min sits on the upper limit: 7.58 against 7.6, two hundredths of a degree. Not a clear pass',
  counted: 'T1, counted steel, feed 285. OPEN. Power misses only at 3 min, by 0.06 MW; the late rise is 0.5 to 1.1 F under its limit from 3 to 5 min. By fission the plant makes 250 MJ less than the ship in 3 min and 310 in 4 (Figure 82 added up: 4,696 at 3 min; 1 MW of reading error is worth 180), and a plant that ends cooler has stored less. The 3 min point comes inside with any of: steam falling as on the ship\'s meter (shape supported, size not); letdown (suggested, not stated; 1.2 MW with all its water returned then overshoots at 5 and 6 min); 10,000 Btu/F more loop steel (beyond its 40 % band); boiler steel twice as heavy (against the sourced weight). None of these lifts the rise; all lower it. What lifts it is the dead water: mixed in at once the rise is inside at 3 and 5 min and a hair short at 4, but it is then 0.2 over at 1 min. A feed cut late is excluded: feed was held to a constant boiler mass',
  k_total: 'T1, 105,000 Btu/F, feed 285. OPEN. Too much heat comes back too soon: power 0.3 to 1.2 MW over its limit from 1 to 4 min, the rise 0.6 to 1.7 F under its limit from 2 to 5. Feed at 326 takes 4 min inside. Nothing else tried helps power: steam tail, letdown, boiler steel and more boiler water all raise it. It met on paper with one lag a lump and no steel on the boilers',
  steam: 'T1 starts at 552 where the ship had 540: the boiler law of 5.6 was fitted without run 3D (declared good to 15 psi). About half of the early excess is that start carried along, 12 of 20 psi at 1 min; the rest is the plant\'s own. The ship\'s points disagree among themselves: 558 psig at 42.5 MW in run 4D and at the start of V-C1, 540 at 45',
  steam_end: 'T1 drum at 5 and 6 min, 0.4 to 3.5 psi under the limit. The boiler follows the water: a start 1 F warmer lifts it 6 psi, feed at 326 lifts it 4. These misses came with the 285 feed',
  T11b: 'T11b, counted steel. OPEN: which steel is hers. The late shortage was the ship\'s steam meter, which is good only above 18 % power: with 40,000 lb/hr on it read as 49,000 to 57,000, power is inside at 5 and 6 min. With the counted steel it is still 2.5 to 4 MW low from 1 to 4 min whatever the reading, and the drum 6 psi over its limit at 1 min: too little heat comes back early. The 105,000 Btu/F meets every scored point, power at 5 min only at 57,000. But in T1 that steel gives too much power from 1 to 3 min. So neither steel meets both rides',
  T3: 'T3: the study used a boiler of 4.83 million Btu/hr-F and nominal Doppler; hers is 6.4 by the ship\'s own tests. With both of the study\'s numbers the plant gives 496.4 F and 410 F. The peak: 173 % of the steam at one feed enthalpy needs 173 % of the heat, so 168 would need feed some 25 F hotter',
  T6: 'T6: steam pressure runs high after a cut, as in T1. 74 kg (164 lb) pass at 795 psig. With 105,000 Btu/F, twice the boiler steel, or UA 20 % lower, none passes',
  T11: 'T11: as T1 and T11b, drum pressure rides high after a cut. 714 with 105,000 Btu/F, 712 if the base load is 20 % and not 18',
  T12: 'T12: the boiler law of 5.6 gives too little at 38 MW a boiler (the boiler runner pins the same miss). UA 20 % higher gives 517'
};
var MISS = {
  'T1 counted MW 3': { at: 12.44, band: 0.1, why: 'counted' },
  'T1 counted dT 1': { at: 7.581, band: 0.1, why: 'edge', edge: true },
  'T1 counted dT 3': { at: 11.54, band: 0.1, why: 'counted' },
  'T1 counted dT 4': { at: 10.87, band: 0.1, why: 'counted' },
  'T1 counted dT 5': { at: 10.17, band: 0.1, why: 'counted' },
  'T1 counted ps 0': { at: 552.4, band: 1, why: 'steam' },
  'T1 counted ps 1': { at: 680, band: 1, why: 'steam' },
  'T1 counted ps 2': { at: 718.9, band: 1, why: 'steam' },
  'T1 counted ps 5': { at: 715.4, band: 1, why: 'steam_end' },
  'T1 counted ps 6': { at: 711.5, band: 1, why: 'steam_end' },
  'T1 k_total MW 1': { at: 32.34, band: 0.1, why: 'k_total' },
  'T1 k_total MW 2': { at: 21.13, band: 0.1, why: 'k_total' },
  'T1 k_total MW 3': { at: 15.66, band: 0.1, why: 'k_total' },
  'T1 k_total MW 4': { at: 13.04, band: 0.1, why: 'k_total' },
  'T1 k_total dT 2': { at: 9.263, band: 0.1, why: 'k_total' },
  'T1 k_total dT 3': { at: 10.33, band: 0.1, why: 'k_total' },
  'T1 k_total dT 4': { at: 10.48, band: 0.1, why: 'k_total' },
  'T1 k_total dT 5': { at: 10.31, band: 0.1, why: 'k_total' },
  'T1 k_total ps 0': { at: 552.4, band: 1, why: 'steam' },
  'T1 k_total ps 1': { at: 671.8, band: 1, why: 'steam' },
  'T1 k_total ps 5': { at: 715.6, band: 1, why: 'steam_end' },
  'T1 k_total ps 6': { at: 713.9, band: 1, why: 'steam_end' },
  'T11b counted MW 1': { at: 27.03, band: 0.1, why: 'T11b' },
  'T11b counted MW 2': { at: 18.72, band: 0.1, why: 'T11b' },
  'T11b counted MW 3': { at: 14.89, band: 0.1, why: 'T11b' },
  'T11b counted MW 4': { at: 13.71, band: 0.1, why: 'T11b' },
  'T11b counted ps 1': { at: 671.3, band: 1, why: 'T11b' },
  'T3 lowest': { at: 492.6, band: 0.2, why: 'T3' },
  'T3 steam': { at: 433.1, band: 1, why: 'T3' },
  'T3 peak': { at: 175, band: 0.5, why: 'T3' },
  'T6 boiler': { at: 74.44, band: 8, why: 'T6' },
  'T11': { at: 722.2, band: 1, why: 'T11' },
  'T12 drum': { at: 484.6, band: 1, why: 'T12' }
};

function groups(N) {
  var P = N.plant, RX = N.reactor, D = N.data;
  function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
  function lbh(x) { return x * LBH; }
  function drum(r) { return (psig(r.boilers[0].pressure_mpa) + psig(r.boilers[1].pressure_mpa)) / 2; }
  /* feed by hand to hold boiler water: what left in the last step, and a tenth of what is missing per second */
  function holder(st) {
    var m = st.boiler.boilers.map(function (b) { return b.M_kg; });
    return function (r) { return r.now.boilers.map(function (b, k) { return Math.max(0, b.steam_kgs + b.blowdown_kgs + b.safety_kgs + 0.1 * (m[k] - st.boiler.boilers[k].M_kg)); }); };
  }
  /* rides to T; orders(t at the end of the step, last read) ; look(r, t) after each step */
  function ride(st, T, dt, orders, look) {
    var r = P.read(st), n = Math.round(T / dt), i;
    for (i = 1; i <= n; i++) { r = P.step(st, dt, orders ? orders(i * dt, r) : undefined); if (look) look(r, i * dt); if (r.held) break; }
    return r;
  }
  function ramp(a, b, x) { return a + (b - a) * Math.max(0, Math.min(1, x)); }

  /* the rise a man would work out from pressurizer level alone: the water that came up the line, at hot leg density, has left
   * the loops, and what is left there has one temperature. How the ship did it is not in hand (11.3), so report only */
  var ROOM = N.loop.NODES.reduce(function (v, n) { return v + n.V; }, 0), RHOT = globalThis.RD.pwr2.vtable;
  function byLevel(r0, r) {
    var T0 = r0.T_water_c, Pm = r0.P_mpa, kg = (N.pressurizer.volumeAtLevel(r.level_in) - N.pressurizer.volumeAtLevel(r0.level_in)) * RHOT.rho_from_h(r.loop.h[N.pressurizer.SURGE_NODE], Pm);
    var want = RHOT.rho_from_h(W.h_l(T0, Pm), Pm) - kg / ROOM, a = T0 - 60, b = T0 + 60;
    for (var i = 0; i < 50; i++) { var m = (a + b) / 2; if (RHOT.rho_from_h(W.h_l(m, Pm), Pm) > want) a = m; else b = m; }
    return 1.8 * ((a + b) / 2 - T0);
  }
  /* a load cut ridden for six minutes, read at every full minute: T1, or T11b by `steam` */
  function t1(o, dt, steam) {
    var st = P.create(merge({ power_mw: 45, feed_h: FEED_T1 * BTU }, o)), w0 = st.orders.steam_kgs, feed = holder(st), r0 = P.read(st), out = { MW: [], dT: [], dF: [], ps: [], tg: [], P: [], lv: [], dL: [], MJ: [], w0: w0 }, made = 0, was = r0.fission_mw;
    function put(r) {
      out.dL.push(byLevel(r0, r)); out.MJ.push(made);
      out.MW.push(r.fission_mw); out.dT.push(1.8 * (r.T_water_c - r0.T_water_c)); out.dF.push(1.8 * (r.T_flowing_c - r0.T_flowing_c)); out.ps.push(drum(r));
      out.tg.push(F((r.gauges.hot_c[0] + r.gauges.cold_c[0]) / 2)); out.P.push(psig(r.P_mpa)); out.lv.push(r.level_in);
    }
    put(r0);
    out.end = ride(st, 360, dt, function (t, r) { return { steam_kgs: steam ? steam(t, w0) : ramp(w0, 50000 / LBH, t / 23), feed_kgs: feed(r) }; },
      function (r, t) { made += (was + r.fission_mw) / 2 * dt; was = r.fission_mw; if (Math.abs(t / 60 - Math.round(t / 60)) < 1e-6) put(r); });
    out.st = st; return out;
  }

  function rows(note, ck, id, src, ship, q, keys, steel) {      /* plant / ship, * outside; checks but for inputs */
    keys.forEach(function (k) {
      var s = ship[k];
      note('  ' + s.text.padEnd(28) + q[k].map(function (v, i) { return pad(v.toFixed(s.d) + ' / ' + s.ship[i] + (Math.abs(v - s.ship[i]) > s.lim[i] ? '*' : ' '), 14); }).join(''));
      if (ck) q[k].forEach(function (v, i) { if (i || k === 'ps') ck(id + ' ' + steel + ' ' + k + ' ' + i, id + ' ' + s.text + ' at ' + i + ' min, steel ' + steel, v, s.ship[i] - s.lim[i], s.ship[i] + s.lim[i], src); });
    });
  }
  /* The ship's meter is good only above 18 % power (Reactor Systems Tests PDF p 158), and in V-C2 (p 166) she holds 15 to 16 MW
   * on a metered 40,000. So: to 1 min the meter as read; from there three inputs, shifted until 40,000 means 49, 53 and 57
   * thousand, and a point is missed only if all three miss it. Scored value: the one of the three nearest the ship. */
  function T11b(steel) {
    var start = { power_mw: 43.2, level_in: VC1.level0, P_mpa: D.loop.psig(1732), steel: steel, feed_h: P.feedH(43.2) };
    function go(shift, o) {
      var q = t1(merge(start, o || {}), 0.1, function (t, w0) { return (along([[0, w0 * LBH / 1000]].concat(VC1.flow), t / 60) + (t > 60 ? shift : 0)) * 1000 / LBH; }), a = q.lv[0];
      q.lv = q.lv.map(function (v) { return v - a; }); return q;
    }
    return function (ck, note) {
      var read = go(0), three = [9, 13, 17].map(function (x) { return go(x); });
      note('T11b, steel ' + steel + ': plant / ship at 0 to 6 minutes, * outside. Start ' + (read.w0 * LBH / 1000).toFixed(1) + ' thousand lb/hr (figure 155), feed ' + (start.feed_h / BTU).toFixed(0) + ' Btu/lb by the 5.7 line');
      note('  steam meter as read (scored to 1 min):'); rows(note, null, '', '', VC1, read, ['MW', 'ps', 'lv'], steel);
      three.forEach(function (q, i) { note('  from 1 min, 40,000 lb/hr on the meter means ' + [49, 53, 57][i] + ',000:'); rows(note, null, '', '', VC1, q, ['MW', 'ps', 'lv'], steel); });
      ['MW', 'ps', 'lv'].forEach(function (k) {
        var s = VC1[k], line = '';
        s.ship.forEach(function (ship, i) {
          var v = i < 2 ? [read[k][i]] : three.map(function (q) { return q[k][i]; }), best = v.reduce(function (a, b) { return Math.abs(b - ship) < Math.abs(a - ship) ? b : a; });
          line += pad((i < 2 ? v[0].toFixed(s.d) : Math.min.apply(null, v).toFixed(s.d) + ' to ' + Math.max.apply(null, v).toFixed(s.d)) + (Math.abs(best - ship) > s.lim[i] ? '* ' : '  '), 14);
          if ((i || k === 'ps') && !(k === 'lv' && i > 3)) ck('T11b ' + steel + ' ' + k + ' ' + i, 'T11b ' + s.text + ' at ' + i + ' min, steel ' + steel + (i < 2 ? '' : ', nearest of three'), best, ship - s.lim[i], ship + s.lim[i], 'Test T11b');
        });
        note('  BAND ' + s.text.padEnd(28) + line + (k === 'lv' ? '   (4 to 6 min report only)' : ''));
      });
      note('  ' + 'thermometers, F (53,000)'.padEnd(28) + three[1].tg.map(function (v, i) { return pad(v.toFixed(1) + ' / ' + VC1.thermo[i] + ' ', 14); }).join(''));
      note('  ' + 'primary, psig (53,000)'.padEnd(28) + three[1].P.map(function (v, i) { return pad(v.toFixed(0) + ' / ' + VC1.P[i] + ' ', 14); }).join(''));
      [326, 239].forEach(function (h) { note('  report only, 53,000 with feed ' + h + ' Btu/lb:'); rows(note, null, '', '', VC1, go(13, { feed_h: h * BTU }), ['MW'], steel); });
    };
  }

  function T1(steel) {
    return function (ck, note) {
      var q = t1({ steel: steel }, 0.02);
      note('T1, steel ' + steel + ': plant / ship at 0 to 6 minutes, * outside the limit');
      note('  feed ' + FEED_T1 + ' Btu/lb. 45 MW and the pumps then make ' + (q.w0 * LBH).toFixed(0) + ' lb/hr, ' + (100 * (1 - q.w0 * LBH / 175000)).toFixed(1) + ' % under the record\'s 175,000. The plant starts there, so that it stands still, and falls to 50,000 in the same 23 s: ' + ((175000 - q.w0 * LBH) * 23 / 7200).toFixed(0) + ' lb less steam in all');
      rows(note, ck, 'T1', 'Test T1', SHIP, q, ['MW', 'dT', 'ps'], steel);
      note('  ' + 'thermometers, F (report)'.padEnd(28) + q.tg.map(function (v, i) { return pad(v.toFixed(1) + ' / ' + THERMO[i] + ' ', 14); }).join(''));
      var made = 0, was = 45, MJ = [0];
      for (var i = 1; i <= 360; i++) { var x1 = along(FIG82, i / 60); made += (was + x1) / 2; was = x1; if (i % 60 === 0) MJ.push(made); }
      note('  ' + 'fission since the cut, MJ'.padEnd(28) + q.MJ.map(function (v, i) { return pad(v.toFixed(0) + ' / ' + MJ[i].toFixed(0) + ' ', 14); }).join('') + '   (ship: Figure 82 added up)');
      [['dL', 'rise read from its level, F', 1], ['dF', 'rise without dead water, F', 1], ['P', 'primary, psig', 0], ['lv', 'pressurizer level, in', 1]].forEach(function (x) { note('  ' + x[1].padEnd(28) + q[x[0]].map(function (v) { return pad(v.toFixed(x[2]) + '        ', 14); }).join('')); });
      FEED_BESIDE.filter(function (h) { return h !== FEED_T1; }).forEach(function (h) {
        note('  report only, feed ' + h + ' Btu/lb (section 13):');
        rows(function (s) { note('  ' + s); }, null, '', '', SHIP, t1({ steel: steel, feed_h: h * BTU }, 0.1), ['MW', 'dT', 'ps'], steel);
      });
      /* 11.3, what must hold for step 1 to close */
      ck('T1 ' + steel + ' follows', 'power falls by itself to the steam load, MW over it at 6 min', q.end.thermal_mw + 0.6 - (q.end.now.boilers[0].Q_kW + q.end.now.boilers[1].Q_kW) / 1000, -2, 2, '11.3 [estimate]');
      ck('T1 ' + steel + ' levels off', 'temperature levels off: change in the last minute, F', q.dT[6] - q.dT[5], -1, 1, '11.3 [estimate] seen');
    };
  }

  function studyRide(coef, valve) {                  /* T3, T4: dump valve fails open at 69 MW, 173 % steam */
    var st = P.create({ power_mw: 69, demand: valve ? 'valve' : 'flow' }), feed = holder(st), w0 = st.orders.steam_kgs, v0 = st.orders.steam_valve, sp = D.reactor.feedback.moderator_split.value;
    var cent = D.reactor.kinetics.beta_total.value / 100, c = coef === null ? 0 : coef / cent;      /* cents per F of moderator, Doppler apart */
    function gap() {                                 /* the study's moderator less ours, cents */
      if (coef === null) return 0;
      var s = P.coreSees(st), q = RX.reactivity(st.reactor, s), t = [s.pass2, s.pass3].map(function (p) { return F((p.in_c + p.out_c) / 2) - 508; });
      return c * (sp[0] * t[0] + sp[1] * t[1]) - q.moderator - q.a_group;
    }
    var g0 = gap(), low = 999, top = 0;
    var r = ride(st, 900, 0.1, function (t, r) { return { steam_kgs: 1.73 * w0, steam_valve: 1.73 * v0, feed_kgs: feed(r), external_cents: gap() - g0 }; },
      function (r) { low = Math.min(low, F(r.T_avg_c)); top = Math.max(top, r.now.peak_mw); });
    return { low: low, top: 100 * top / 69, steam: F(r.boilers[0].T_sat_c), flow: r.steam_kgs / (w0 || st.steady.steam_kgs), end: 100 * r.fission_mw / 69 };
  }

  /* pipe break: rods dropped, pumps, steam and feed off at 1 s */
  function breakOrders(node, inches, t) {
    var x = { breaks: [{ node: node, area_m2: Math.PI / 4 * Math.pow(inches * 0.0254, 2), P_mpa: 14.7 * PSI }], heaters: [0, 0, 0, 0, 0] };
    return t < 1 ? x : merge(x, { rods: { drop: true }, pumps: ['off', 'off', 'off', 'off'], steam_kgs: 0, stop_open: [0, 0], feed_kgs: [0, 0] });
  }
  function blow(node, inches, T, dt) {
    var st = P.create({ power_mw: 80 }), m0 = P.books(st).primary_kg, sat = false, was = 99, o = { up: 0, held: 0, left: 0, sat: null, low: 1e9, over: 0 };
    var r = ride(st, T, dt, function (t) { return breakOrders(node, inches, t); }, function (r, t) {
      if (sat) o.up = Math.max(o.up, r.now.up_max_mpa / PSI, (r.P_mpa - was) / PSI);
      else if (Object.keys(r.loop.h).some(function (k) { return W.quality(r.loop.h[k], r.P_mpa) > 0; })) { sat = true; o.sat = t; }
      was = r.P_mpa; o.low = Math.min(o.low, r.P_mpa / PSI);
      /* steam past what heats it, F. Fuel and boilers are read at the end of the step, so a little is due */
      function past(id, T) { if (W.quality(r.loop.h[id], r.P_mpa) >= 1) o.over = Math.max(o.over, 1.8 * (r.loop.T[id] - Math.max(T, W.T_sat(r.P_mpa)))); }
      past('pass2', (st.reactor.fuel_f[0] - 32) / 1.8); past('pass3', (st.reactor.fuel_f[1] - 32) / 1.8);
      ['port', 'stbd'].forEach(function (L, k) { for (var i = 1; i <= 8; i++) past(L + '_tube_' + i, r.boilers[k].T_sat_c); });
    });
    var c = P.closure(st); o.left = 100 * c.inside.primary_kg / m0; o.held = r.held ? o.left : 0; o.why = r.held_why; o.t = r.t; o.P = r.P_mpa / PSI;
    o.energy = c.energy_kJ / c.inside.energy_kJ; o.mass = c.primary_kg / m0; o.phantom = Math.abs(st.ledger.seam_kg); o.misfit = st.ledger.surge_owed_kJ; o.kept = st.ledger.kept_kJ; o.fuel = Math.max(st.reactor.fuel_f[0], st.reactor.fuel_f[1]);
    return o;
  }
  function breaks(sizes, dt, T, dry) {
    return function (ck, note) {
      sizes.forEach(function (x) {
        var b = blow(x[0], x[1], T, dt), h = x[1] + ' in ' + x[0].replace('_reactor', '').replace('_', ' ') + ', ' + dt + ' s';
        ck('B ' + h + ' hold', h + ': water left when the plant stops, % (0: it never does)', b.held, 0, 1, '3.4 item 2; the 1 % is [estimate]');
        if (b.held) note('  OPEN for B1, step 2: ' + h + ' freezes with ' + b.held.toFixed(2) + ' % of the water left. Emergency water would have to go on from there');
        if (dry) ck('B ' + h + ' floor', h + ': lowest pressure, psia; the air outside is at 14.7', b.low, 14.6, 1e4, 'physics; 0.1 is [estimate]');
        if (dry) ck('B ' + h + ' past', h + ': steam hotter than the fuel or boiler that heats it, F', b.over, 0, 60, 'second law; the 60 is [estimate], for steam that flows on from a hotter cell');
        ck('B ' + h + ' jump', h + ': largest upward jump once boiling, psi', b.sat === null ? NaN : b.up, 0, 50, '11.2 B1');
        ck('B ' + h + ' energy', h + ': energy closure, of what is inside', b.energy, -3e-4, 3e-4, '3.4: L2 budget');
        ck('B ' + h + ' mass', h + ': mass closure', b.mass, -3e-4, 3e-4, '3.4: L2 budget');
        ck('B ' + h + ' phantom', h + ': water the loop booked and nobody sent, kg', b.phantom, 0, 1e-6, '[estimate], as without a break');
        note('  ' + h + ': boils at ' + (b.sat || 0).toFixed(2) + ' s; after ' + b.t.toFixed(0) + ' s ' + b.P.toFixed(0) + ' psia, ' + b.left.toFixed(1) + ' % of the water left, fuel ' + b.fuel.toFixed(0) + ' F; surge heat owed ' + b.misfit.toFixed(1) + ' kJ, heat kept by fuel ' + b.kept.toFixed(0) + ' kJ' + (b.why ? '; ' + b.why : ''));
      });
    };
  }

  return {
    T1: T1('counted'), T1k: T1('k_total'), T11b: T11b('counted'), T11bk: T11b('k_total'),

    flows: function (ck, note) {
      /* the books must see a fault at the seams while a flow order stands */
      [['1 mg/s', [{ node: 'port_hot_reactor', mdot: -1e-6 }], 0.1], ['2 kg/s in and out', [{ node: 'port_cold_reactor', mdot: 2, h: 200 }, { node: 'port_hot_reactor', mdot: -2 }], 6]].forEach(function (x) {
        var st = P.create({ power_mw: 60 }), w = st.orders.steam_kgs, feed = holder(st), e = 0, kg = 0;
        ride(st, 300, 0.1, function (t, r) { return { flows: x[1], steam_kgs: t < 20 ? w : 0.4 * w, feed_kgs: feed(r) }; }, function () { e = Math.max(e, Math.abs(st.ledger.seam_kJ)); kg = Math.max(kg, Math.abs(st.ledger.seam_kg)); });
        var c = P.closure(st);
        ck('flows ' + x[0] + ' heat', 'flow order ' + x[0] + ' standing: heat the loop booked and nobody sent, kJ', e, 0, x[2], '[estimate] seen');
        ck('flows ' + x[0] + ' water', '  water nobody sent, kg', kg, 0, 1e-6, '[estimate]');
        ck('flows ' + x[0] + ' closure', '  primary water closure, kg', c.primary_kg, -0.01, 0.01, '3.4 [estimate]');
      });
    },

    rides: function (ck, note) {
      /* five hard rides. Signs and books only: no ship number is in hand for them */
      function go(id, text, mw, T, orders, valve) {
        var st = P.create({ power_mw: mw, demand: valve ? 'valve' : 'flow' }), w = st.steady.steam_kgs, feed = holder(st), a = P.read(st), o = { top: 0, hi: 0, lo: 99, Pm: 0, seam: 0, lift: 0, safe: 0, cool: 999, a: a };
        var r = ride(st, T, 0.1, function (t, r) { return merge({ feed_kgs: feed(r) }, orders(t, w)); }, function (r) {
          o.top = Math.max(o.top, r.fission_mw); o.lo = Math.min(o.lo, r.fission_mw); o.hi = Math.max(o.hi, F(r.T_out_c)); o.Pm = Math.max(o.Pm, r.P_mpa / PSI); o.seam = Math.max(o.seam, Math.abs(st.ledger.seam_kJ));
          o.cool = Math.min(o.cool, 1.8 * (W.T_sat(r.P_mpa) - r.T_out_c)); o.lift += r.now.relief_kgs * 0.1; o.safe += (r.now.boilers[0].safety_kgs + r.now.boilers[1].safety_kgs) * 0.1;
        });
        var c = P.closure(st); o.r = r;
        ck('R ' + id + ' stands', text + ': seconds not ridden (0 = it never held)', T - r.t, -0.01, 0.01, 'Behavior [estimate]');
        ck('R ' + id + ' energy', '  energy closure, of what is inside', c.energy_kJ / c.inside.energy_kJ, -1e-5, 1e-5, '3.4 [estimate]');
        ck('R ' + id + ' water', '  primary water closure, kg', c.primary_kg, -0.1, 0.1, '3.4 [estimate]');
        note('  ' + text + ', ' + (T / 60) + ' min: power ' + mw + ' to ' + r.fission_mw.toFixed(2) + ' MW (' + o.lo.toFixed(1) + ' to ' + o.top.toFixed(1) + '); average ' + F(r.T_avg_c).toFixed(1) + ' F, outlet at most ' + o.hi.toFixed(1) + '; primary ' + (r.P_mpa / PSI).toFixed(0) + ' psia, at most ' + o.Pm.toFixed(0)
          + '; drums ' + r.boilers.map(function (b) { return psig(b.pressure_mpa).toFixed(0); }).join(' / ') + ' psig, water ' + r.boilers.map(function (b) { return (b.water_kg * 2.2046).toFixed(0); }).join(' / ') + ' lb; loops ' + r.loop.loops.map(function (l) { return (100 * l.flow / N.loop.RATED_KGS).toFixed(2); }).join(' / ') + ' % of vessel flow; through safeties ' + (o.lift * 2.2046).toFixed(0) + ' lb primary, ' + (o.safe * 2.2046).toFixed(0) + ' lb steam; seam ' + o.seam.toFixed(1) + ' kJ' + (r.held ? '; HELD ' + r.held_why : ''));
        return o;
      }
      var x = go('rod', 'rod A1 dropped at 70 MW, steam held', 70, 600, function (t) { return t > 1 && t < 2 ? { rods: { rod: { A1: -1 } } } : {}; });
      ck('R rod dips', '  power dips at once, MW', 70 - x.lo, 1, 70, 'Behavior'); ck('R rod back', '  and cooler water brings it back to the load, MW off', x.r.fission_mw - 70, -1.5, 1.5, 'Behavior [estimate]');
      ck('R rod cooler', '  average, F down', 1.8 * (x.a.T_avg_c - x.r.T_avg_c), 0.5, 100, 'Behavior');
      x = go('feed', 'both feeds lost at 80 MW, no trip, throttle fixed', 80, 600, function (t) { return t > 1 ? { feed_kgs: [0, 0] } : {}; }, true);
      ck('R feed power', '  power falls by itself as the boilers dry, MW at the end', x.r.fission_mw, 0, 20, 'Behavior [estimate]'); ck('R feed hotter', '  primary heats, F', x.hi - F(x.a.T_out_c), 5, 200, 'Behavior [estimate]');
      x = go('gate', 'port cold gate shut at 45 MW, steam held', 45, 600, function (t) { return t > 1 ? { gates: { port: { cold: 'shut' } } } : {}; });
      ck('R gate flow', '  flow left in the port loop, % of vessel flow', 100 * x.r.loop.loops[0].flow / N.loop.RATED_KGS, -0.01, 0.01, 'Behavior'); ck('R gate heat', '  share of the heat the other boiler carries, %', 100 * x.r.now.boilers[1].Q_kW / (x.r.now.boilers[0].Q_kW + x.r.now.boilers[1].Q_kW), 97, 103, 'Behavior [estimate]');
      x = go('pumps', 'all pumps off with a scram at 80 MW, steam cut to 5 %', 80, 900, function (t, w) { return t > 1 ? { pumps: ['off', 'off', 'off', 'off'], rods: { drop: true }, steam_kgs: 0.05 * w } : {}; });
      ck('R pumps cooled', '  outlet stays below boiling, least F below', x.cool, 70, 200, 'Behavior [estimate] seen'); ck('R pumps flow', '  water still goes round: smaller loop, % of vessel flow', 100 * Math.min(x.r.loop.loops[0].flow, x.r.loop.loops[1].flow) / N.loop.RATED_KGS, 0.05, 5, 'Behavior [estimate]');
      note('    outlet rose ' + (x.hi - F(x.a.T_out_c)).toFixed(1) + ' F. The first guess, written before the run, was at most 10 F: missed at 14.6. The check above was written after seeing that');
      x = go('steam', 'steam from 2 MW to full in 10 s, rods still', 2, 600, function (t, w) { return { steam_kgs: ramp(w, N.boiler.SI.W_rated * 2, t / 10) }; });
      ck('R steam follows', '  power goes up after it, MW at the end', x.r.fission_mw, 40, 100, 'Behavior [estimate]'); ck('R steam cooler', '  and the water is cooler, F down', 1.8 * (x.a.T_avg_c - x.r.T_avg_c), 5, 200, 'Behavior [estimate]');
    },

    still: function (ck, note) {
      [80, 45, 12.5].forEach(function (mw) {
        var st = P.create({ power_mw: mw }), a = P.read(st), lo = {}, hi = {}, h = 'still ' + mw + ' ';
        function see(k, v) { lo[k] = Math.min(lo[k] === undefined ? v : lo[k], v); hi[k] = Math.max(hi[k] === undefined ? v : hi[k], v); }
        function all(r) { see('MW', r.fission_mw - mw); see('F', F(r.T_avg_c) - 508); see('drum', drum(r) - drum(a)); see('psi', psig(r.P_mpa) - 1735); see('kg', 100 * (r.boilers[0].water_kg / a.boilers[0].water_kg - 1)); }
        all(a); ride(st, 600, 0.1, null, all);
        function worst(k) { return Math.abs(lo[k]) > hi[k] ? lo[k] : hi[k]; }
        ck(h + 'power', 'standing still at ' + mw + ' MW, 10 min: power, MW off', worst('MW'), -0.01, 0.01, '[estimate] seen');
        ck(h + 'average', '  vessel average, F off 508', worst('F'), -0.05, 0.05, '[estimate] seen');
        ck(h + 'drum', '  drum, psi', worst('drum'), -0.3, 0.3, '[estimate] seen');
        ck(h + 'primary', '  primary pressure, psi', worst('psi'), -3, 3, '[estimate] seen');
        ck(h + 'water', '  boiler water, %', worst('kg'), -0.002, 0.002, '[estimate] seen');
        note('  ' + mw + ' MW: drum ' + drum(a).toFixed(0) + ' psig, steam ' + lbh(a.steam_kgs).toFixed(0) + ' lb/hr, level ' + a.boilers[0].level_in.toFixed(1) + ' in; clean core excess moved ' + st.steady.off_fit_cents.toFixed(0) + ' cents from its 85 F fit, xenon and power defect included (rods A 25.5, C 12, D 58, E 50)');
      });
    },

    seams: function (ck, note) {
      /* one rough ride through every seam: spray, emergency spray, heaters, relief, blowdown, pumps, steam swing, a rod, a stop valve */
      var end = [];
      [0.02, 0.1, 0.5].forEach(function (dt) {
        var st = P.create({ power_mw: 60, blowdown: 1 }), w = st.orders.steam_kgs, feed = holder(st), made = 0, h = 'seams ' + dt + ' ', d = 'rough ride, dt ' + dt + ' s: ', seam = 0, q0;
        var r = ride(st, 300, dt, function (t, r) {
          if (t <= dt * 1.5) q0 = r.thermal_mw;
          return { steam_kgs: w * (t < 20 ? 1 : t < 120 ? 0.4 : 1.2), feed_kgs: feed(r), spray: t > 30 && t < 90 ? 1 : 0, heaters: t > 90 ? [1, 1, 1, 1, 1] : [0.1, 0, 0, 0, 0],
            spray_aux_kgs: t > 200 && t < 230 ? 1 : 0, spray_aux_h: 200, relief: t > 150 && t < 160 ? 1 : 0, pumps: t < 180 ? undefined : ['full', 'off', 'full', 'full'],
            rods: { group: { A: t > 100 && t < 106 ? 1 : 0 } }, stop_open: t > 250 && t < 260 ? [0, 1] : [1, 1] };
        }, function (r) { made += (q0 + r.thermal_mw) / 2 * 1000 * dt; q0 = r.thermal_mw; seam = Math.max(seam, Math.abs(st.ledger.seam_kJ)); });
        var c = P.closure(st), l = st.ledger;
        ck(h + 'energy', d + 'whole plant energy, kJ of ' + (l.core_kJ / 1e6).toFixed(0) + ' million made', c.energy_kJ, -200, 200, '3.4 [estimate]: 1e-5 of the heat made');
        ck(h + 'primary', d + 'primary water, kg', c.primary_kg, -0.1, 0.1, '3.4 [estimate]');
        ck(h + 'boilers', d + 'boiler water, kg', c.boiler_kg, -0.001, 0.001, '3.4 [estimate]');
        ck(h + 'loop', d + 'heat the loop booked and nobody sent, kJ', seam, 0, dt < 0.2 ? 2 : 16, dt < 0.2 ? '[estimate]: 1e-7 of the heat made' : '[estimate] seen at 0.5 s: 1e-6');
        ck(h + 'phantom', d + 'water the loop booked and nobody sent, kg', st.ledger.seam_kg, -1e-6, 1e-6, '[estimate]');
        ck(h + 'core', d + 'heat booked for the core against its power over time, %', 100 * (l.core_kJ / made - 1), -0.1, 0.1, '[estimate]');
        note('  dt ' + dt + ': made ' + (l.core_kJ / 1e3).toFixed(0) + ' MJ, pumps ' + (l.pump_kJ / 1e3).toFixed(1) + ', steam less feed ' + ((l.steam_kJ - l.feed_kJ) / 1e3).toFixed(0) + ', blowdown ' + (l.drain_kJ / 1e3).toFixed(1) + ', heaters ' + (l.heater_kJ / 1e3).toFixed(1) + ', relief ' + (l.relief_kJ / 1e3).toFixed(1) + ', loss and cooler ' + (l.loss_kJ / 1e3).toFixed(1) + '; surge heat owed ' + l.surge_owed_kJ.toFixed(1) + ' kJ; misses ' + c.energy_kJ.toFixed(1) + ' kJ');
        end.push(r);
      });
    },

    steps: function (ck, note) {
      /* T1's ride: the same plant whatever the step */
      var a = t1({}, 0.02);
      [0.1, 0.5].forEach(function (dt) {
        var b = t1({}, dt);
        function apart(k) { return Math.max.apply(null, a[k].map(function (v, i) { return Math.abs(v - b[k][i]); })); }
        ck('dt ' + dt + ' power', 'T1 ride, dt ' + dt + ' against 0.02 s: power, MW', apart('MW'), 0, 0.2, '3.4 item 3 [estimate]');
        ck('dt ' + dt + ' average', '  average, F', apart('dT'), 0, 0.2, '3.4 item 3 [estimate]');
        ck('dt ' + dt + ' drum', '  drum, psi', apart('ps'), 0, 2, '3.4 item 3 [estimate]');
        ck('dt ' + dt + ' primary', '  primary, psi', apart('P'), 0, 5, '3.4 item 3 [estimate]');
      });
    },

    saves: function (ck) {
      var st = P.create({ power_mw: 45 }), w = st.orders.steam_kgs, last;
      function go(s, T) { return ride(s, T, 0.1, function (t) { return { steam_kgs: 0.6 * w, spray: 1, spray_aux_kgs: 0.5, spray_aux_h: 200, heaters: [1, 1, 0, 0, 0], rods: { group: { A: -1 } } }; }); }
      go(st, 30);
      var text = P.save(st), twin = P.restore(text), plain = structuredClone(st);
      ck('save text', 'saved, restored and saved again: characters that differ', P.save(twin) === text ? 0 : 1, 0, 0, '8');
      go(st, 60); last = P.save(st);
      ck('save ride', 'the restored plant rides the same 60 s to the last bit (0 = yes)', (go(twin, 60), P.save(twin) === last ? 0 : 1), 0, 0, '8');
      ck('save plain', 'the state is plain data: its structured copy rides the same (0 = yes)', (go(plain, 60), P.save(plain) === last ? 0 : 1), 0, 0, '8');
    },

    gauges: function (ck) {
      /* thermometer and flow gauge against their own lags, after a sharp change */
      [0.02, 0.5].forEach(function (dt) {
        var st = P.create({ power_mw: 45 }), y = P.read(st).loop.loops[0].T_cold, was = y, dw = Math.pow(2 * P.read(st).loop.loops[0].flow / N.loop.RATED_KGS, 2), d = dw, e1 = 0, e2 = 0, big = 0;
        ride(st, 60, dt, function (t) { return { pumps: ['off', 'full', 'full', 'full'], steam_kgs: 0.5 * st.steady.steam_kgs }; }, function (r) {
          var T = r.loop.loops[0].T_cold, q = Math.pow(2 * r.loop.loops[0].flow / N.loop.RATED_KGS, 2);
          y += ((T + was) / 2 - y) * -Math.expm1(-dt / 20); d += ((q + dw) / 2 - d) * -Math.expm1(-dt / 1.6); was = T; dw = q;
          e1 = Math.max(e1, Math.abs(1.8 * (y - r.gauges.cold_c[0]))); e2 = Math.max(e2, Math.abs(100 * Math.sqrt(d) - r.gauges.flow_pct[0])); big = Math.max(big, 1.8 * Math.abs(T - y));
        });
        ck('gauge T ' + dt, 'thermometer lags 20 s, dt ' + dt + ': F off a lag worked outside', big > 0.5 ? e1 : NaN, 0, 0.01, '12 step 1');
        ck('gauge flow ' + dt, 'flow gauge lags 1.6 s on the pressure difference: % off', e2, 0, 0.01, '4.4');
      });
    },

    T2: function (ck, note) {
      /* report only: base load to 45 MW, A rods moved to hold 508 F */
      var st = P.create({ power_mw: 12.2, feed_h: FEED_T1 * BTU }), w0 = st.orders.steam_kgs, feed = holder(st), rows = [], was = 0;
      ride(st, 360, 0.1, function (t, r) { var now = F(r.T_avg_c), e = now - 508 + 30 * (now - (was || now)) / 0.1; was = now; return { steam_kgs: ramp(w0, 160000 / LBH, t / 23), feed_kgs: feed(r), rods: { group: { A: e > 1 ? -1 : e < -1 ? 1 : 0 }, speed_in_min: 5 } }; },
        function (r, t) { if (Math.abs(t / 60 - Math.round(t / 60)) < 1e-6) rows.push(r.fission_mw.toFixed(1) + ' MW ' + F(r.T_avg_c).toFixed(1) + ' F ' + drum(r).toFixed(0) + ' psig'); });
      note('  T2, report only: base load to 160,000 lb/hr (Figure 84, section 13) in 23 s, feed ' + FEED_T1 + ', group A holding 508 F, minutes 1 to 6: ' + rows.join(' | ') + '. The ship ended at 42.5 MW and 558 psig.');
    },

    T3: function (ck, note) {
      var a = studyRide(-3.2e-4, false), b = studyRide(-3.2e-4, true), c = studyRide(-1.6e-4, false), u = studyRide(null, false);
      ck('T3 lowest', 'dump valve fails open, 173 % flow, -3.2e-4: lowest average, F', a.low, 495, 497, 'Study T3, 496 as printed');
      ck('T3 steam', '  steam at the end, F', a.steam, 412, 414, 'Study T3, 413 as printed');
      ck('T3 peak', '  highest power, % of 69 MW', a.top, 167, 169, 'Study T3, 168 as printed');
      ck('T3b lower', 'same with a real valve: peak lower by, points of 69 MW', a.top - b.top, 10, 100, 'Behavior T3b, "clearly" 10 [estimate]');
      note('  T3b: peak ' + b.top.toFixed(0) + ' %, ends ' + b.end.toFixed(0) + ' %, lowest ' + b.low.toFixed(1) + ' F, steam ' + b.steam.toFixed(0) + ' F');
      note('  T4, report only, source suspect: -1.6e-4 gives lowest ' + c.low.toFixed(1) + ' F, steam ' + c.steam.toFixed(0) + ' F, peak ' + c.top.toFixed(0) + ' % (study prints 472, 398; 482 likely meant)');
      note('  T3 with her own coefficient: lowest ' + u.low.toFixed(1) + ' F, steam ' + u.steam.toFixed(0) + ' F, peak ' + u.top.toFixed(0) + ' %; steam passed ' + (100 * a.flow).toFixed(0) + ' %');
    },

    T5: function (ck, note) {
      var one = ['full', 'off', 'full', 'off'], p;
      function back(pct) { var end = p[p.length - 1], last = 0; p.forEach(function (x, i) { if (Math.abs(x - end) > 0.69 * pct) last = (i + 1) / 10; }); return last.toFixed(0) + ' s'; }
      function told(ship) { return ', settles at ' + p[p.length - 1].toFixed(2) + '; for good within 1 % of 69 MW of that after ' + back(1) + ', within 3 % after ' + back(3) + ' (report only: the source says ' + ship + ' s and not how near)'; }
      var st = P.create({ power_mw: 27.6, demand: 'valve' }), feed = holder(st), lo = 99, at = 0; p = [];
      ride(st, 180, 0.1, function (t, r) { return { pumps: one, feed_kgs: feed(r) }; }, function (r, t) { p.push(r.fission_mw); if (r.fission_mw < lo) { lo = r.fission_mw; at = t; } });
      ck('T5 dip', 'pumps 4 to 2 at 27.6 MW: dip, % of 69 MW', 100 * (27.6 - lo) / 69, 0, 7, 'Test T5: 6, +1 for reading');
      note('  T5: lowest ' + lo.toFixed(2) + ' MW at ' + at.toFixed(1) + ' s' + told(40));
      st = P.create({ power_mw: 27.6, demand: 'valve', pumps: one }); feed = holder(st); var hi = 0; at = 0; p = [];
      ride(st, 180, 0.1, function (t, r) { return { pumps: ['full', 'full', 'full', 'full'], feed_kgs: feed(r) }; }, function (r, t) { p.push(r.fission_mw); if (r.fission_mw > hi) { hi = r.fission_mw; at = t; } });
      ck('T5b rise', 'pumps 2 to 4 at 27.6 MW: rise, % of 69 MW', 100 * (hi - 27.6) / 69, 0, 8, 'Test T5b: 7, +1 for reading');
      note('  T5b: highest ' + hi.toFixed(2) + ' MW at ' + at.toFixed(1) + ' s' + told(24));
    },

    T6: function (ck, note) {
      var st = P.create({ power_mw: 80 }), w = st.orders.steam_kgs, feed = holder(st), top = 0, dr = 0, lift = 0, T = 0, tT = 0, lv = 0, safe = 0, tP = 0;
      ride(st, 600, 0.1, function (t, r) { return { steam_kgs: w * ramp(1, 0.2, t / 3), feed_kgs: feed(r), relief_block: 0 }; }, function (r, t) {
        if (r.P_mpa / PSI > top) { top = r.P_mpa / PSI; tP = t; } dr = Math.max(dr, drum(r)); if (r.now.relief_kgs > 0) lift = 1;
        if (F(r.T_avg_c) > T) { T = F(r.T_avg_c); tT = t; } lv = Math.max(lv, r.level_in); safe += (r.now.boilers[0].safety_kgs + r.now.boilers[1].safety_kgs) * 0.1;
      });
      ck('T6 primary safety', '100 to 20 % steam in 3 s, no relief: pressurizer safety lifts (0 = no)', lift, 0, 0, 'Study T6');
      ck('T6 boiler', '  steam through the boiler safeties, kg (none if they stay shut)', safe, 0, 0, 'Study T6: no safety valve lifts');
      note('  T6: primary peaks at ' + top.toFixed(0) + ' psia, ' + tP.toFixed(0) + ' s (report only; sources 1,790 to 1,945, with relief); average peaks at ' + T.toFixed(1) + ' F, ' + tT.toFixed(0) + ' s; level ' + lv.toFixed(1) + ' in; drums stop at ' + dr.toFixed(0) + ' psig');
    },

    T7: function (ck, note) {
      var st = P.create({ power_mw: 12.5, P_mpa: D.loop.psig(1720) }), feed = holder(st), a = P.read(st);
      var r = ride(st, 4 * 3600, 0.5, function (t, r) { return { heaters: [0, 0, 0, 0, 0], feed_kgs: feed(r) }; });
      ck('T7', 'heaters off from 1720 psig, whole plant at 12.5 MW: psig after 4 h', psig(r.P_mpa), 1545, 1565, 'Fit T7: 1555, gauge 1 % of its wide scale');
      note('  T7: vessel average moved ' + (1.8 * (r.T_avg_c - a.T_avg_c)).toFixed(2) + ' F, level ' + (r.level_in - a.level_in).toFixed(2) + ' in; heat loss ' + r.now.loss_kW.toFixed(1) + ' kW');
    },

    T11: function (ck, note) {
      /* throttle shut in 3 s (its trip time, 5.7); the 18 % base load is governed machines, so a flow */
      var st = P.create({ power_mw: 41.4, demand: 'valve' }), v = st.orders.steam_valve, w = st.steady.steam_kgs, feed = holder(st), top = 0, at = 0;
      ride(st, 600, 0.1, function (t, r) { return { steam_valve: v * 0.7 * ramp(1, 0, t / 3), steam_kgs: 0.3 * w, feed_kgs: feed(r) }; }, function (r, t) { if (drum(r) > top) { top = drum(r); at = t; } });
      ck('T11', 'throttle slammed shut from 60 %, 18 % stays: drum peak, psig', top, 700, 720, 'Test T11');
      note('  T11: from ' + drum(P.read(P.create({ power_mw: 41.4 }))).toFixed(0) + ' psig, peak at ' + at.toFixed(0) + ' s');
    },

    T12: function (ck, note) {
      var st = P.create({ power_mw: 38, pumps: ['full', 'full', 'off', 'off'], stop_open: [1, 0] }), r = ride(st, 600, 0.1, null);
      ck('T12 drum', '38 MW, two pumps in one loop: steaming boiler, psig', psig(r.boilers[0].pressure_mpa), 490, 510, 'Test T12');
      ck('T12 steam', '  its steam, lb/hr', lbh(r.now.boilers[0].steam_kgs), 135800, 144200, 'Test T12: 140,000, 3 %');
      note('  T12: power ' + r.fission_mw.toFixed(1) + ' MW, idle boiler ' + psig(r.boilers[1].pressure_mpa).toFixed(0) + ' psig, idle loop ' + (100 * r.loop.loops[1].flow / N.loop.RATED_KGS).toFixed(1) + ' % of vessel flow');
    },

    T15: function (ck, note) {
      var st = P.create({ power_mw: 5.52, demand: 'valve' }), v = st.orders.steam_valve, feed = holder(st), p = [], end, at = 0, low = 99;
      end = ride(st, 3600, 0.5, function (t, r) { return { steam_valve: v * 5 / 8, feed_kgs: feed(r) }; }, function (r) { p.push(r.fission_mw); low = Math.min(low, r.fission_mw); }).fission_mw;
      p.forEach(function (x, i) { if (Math.abs(x - end) > 0.5) at = (i + 1) * 0.5; });
      ck('T15', '8 to 5 % of 69 MW: within 0.5 MW of final for good after, min', at / 60, 0, 10, 'Test T15: 8 +-2');
      note('  T15: ends at ' + end.toFixed(2) + ' MW, lowest ' + low.toFixed(2) + ', at 8 min ' + p[959].toFixed(2));
    },

    couplings: function (ck, note) {
      /* signs and order of events only. Throttle fixed or moved once, feed by hand */
      function cut(share, mw) {
        var st = P.create({ power_mw: mw, demand: 'valve' }), v = st.orders.steam_valve, feed = holder(st), a = P.read(st), first = {}, rod = P.clone(st.reactor.rods), top = { lv: -99, P: 0 }, sgn = share < 1 ? 1 : -1;
        var r = ride(st, 900, 0.1, function (t, r) { return { steam_valve: v * ramp(1, share, t / 5), feed_kgs: feed(r) }; }, function (r, t) {
          function when(k, yes) { if (first[k] === undefined && yes) first[k] = t; }
          when('steam', sgn * (r.steam_kgs / a.steam_kgs - 1) < -0.05); when('hot', sgn * 1.8 * (r.loop.loops[0].T_cold - a.loop.loops[0].T_cold) > 0.5); when('power', sgn * (r.fission_mw / mw - 1) < -0.05);
          top.lv = Math.max(top.lv, sgn * (r.level_in - a.level_in)); top.P = Math.max(top.P, sgn * (r.P_mpa - a.P_mpa) / PSI);
        });
        return { a: a, r: r, first: first, top: top, rods: JSON.stringify(rod) === JSON.stringify(st.reactor.rods), off: r.thermal_mw + 0.6 - (r.now.boilers[0].Q_kW + r.now.boilers[1].Q_kW) / 1000 };
      }
      var c = cut(0.5, 45), u = cut(1.5, 45), x = c.first;
      ck('C1 order', '1. load cut, rods still: steam, then cold leg, then power (seconds apart, least)', c.rods ? Math.min(x.hot - x.steam, x.power - x.hot) : NaN, 0.1, 600, 'couplings 1');
      ck('C1 follows', '1. power goes down to the load: MW off it after 15 min', c.r.fission_mw < 40 ? c.off : NaN, -0.5, 0.5, 'couplings 1 [estimate]');
      ck('C1 warmer', '1. and the water is warmer, F', 1.8 * (c.r.T_avg_c - c.a.T_avg_c), 0.5, 100, 'couplings 1');
      ck('C1 up', '1. load raised: power rises, MW over the start', u.rods ? u.r.fission_mw - 45 : NaN, 1, 100, 'couplings 1');
      var st = P.create({ power_mw: 70, demand: 'valve' }), feed = holder(st), a = P.read(st), peak = 0;
      var r = ride(st, 1200, 0.1, function (t, r) { return { feed_kgs: feed(r), rods: { group: { A: t <= 10.2 ? 1 : 0 } } }; }, function (r) { peak = Math.max(peak, r.fission_mw - 70); });
      var dT = 1.8 * (r.T_avg_c - a.T_avg_c), dQ = r.fission_mw - 70;
      ck('C2 hotter', '2. A pulled 1.7 in at a fixed throttle: average, F up', dT, 1, 100, 'couplings 2');
      ck('C2 back', '2. power comes back: share of its peak rise that stays', dQ / peak, 0, 0.7, 'couplings 2 [estimate]');
      note('  2: ' + dT.toFixed(1) + ' F and ' + dQ.toFixed(1) + ' MW up after 20 min, peak ' + peak.toFixed(1) + ' (11.5: 4.2 F, 2.1 MW)');
      var p = [2, 12.5, 30, 45, 60, 80].map(function (mw) { return drum(P.read(P.create({ power_mw: mw }))); });
      ck('C3 falls', '3. drum pressure falls with every step of load: smallest fall, psi', Math.min.apply(null, p.slice(1).map(function (v, i) { return p[i] - v; })), 1, 1000, 'couplings 3');
      note('  3: drum at 2, 12.5, 30, 45, 60, 80 MW: ' + p.map(function (v) { return v.toFixed(0); }).join(', ') + ' psig (716 at no load)');
      ck('C4 level', '4. the load cut swells the pressurizer: level, in up', c.top.lv, 1, 100, 'couplings 4');
      ck('C4 pressure', '4. and squeezes its steam: psi up', c.top.P, 5, 1000, 'couplings 4');
      ck('C4 down', '4. a load raised does the opposite: level, in down', u.top.lv, 1, 100, 'couplings 4');
      st = P.create({ power_mw: 45, demand: 'valve' }); a = P.read(st); var v = st.orders.steam_valve, lv = [];
      ride(st, 300, 0.1, function (t) { return { steam_valve: v * ramp(1, 1.3, t / 5) }; }, function (r) { lv.push(r.boilers[0].level_in - a.boilers[0].level_in); });
      ck('C5 swell', '5. more steam, feed untouched: level first rises, in', Math.max.apply(null, lv.slice(0, 600)), 0.2, 20, 'couplings 5');
      ck('C5 falls', '5. then falls: in after 5 min', lv[lv.length - 1], -100, -0.5, 'couplings 5');
      st = P.create({ power_mw: 45, demand: 'valve' }); feed = holder(st); a = P.read(st);
      r = ride(st, 600, 0.1, function (t, r) { return { pumps: ['full', 'off', 'full', 'full'], feed_kgs: feed(r) }; });
      ck('C6 gives less', '6. a port pump stopped: port boiler, MW', (r.now.boilers[0].Q_kW - a.now.boilers[0].Q_kW) / 1000, -100, -0.3, 'couplings 6');
      ck('C6 gives more', '6. the other boiler, MW', (r.now.boilers[1].Q_kW - a.now.boilers[1].Q_kW) / 1000, 0.3, 100, 'couplings 6');
      var t = [0, 1].map(function (k) { return r.loop.loops[k].T_cold; }), mix = (r.loop.loops[0].flow * t[0] + r.loop.loops[1].flow * t[1]) / (r.loop.loops[0].flow + r.loop.loops[1].flow);
      ck('C6 mix', '6. the reactor sees the mix of two unlike cold legs, F off it', Math.abs(t[0] - t[1]) > 0.5 ? 1.8 * (r.T_in_c - mix) : NaN, -0.1, 0.1, 'couplings 6 [estimate]');
      note('  6: boilers ' + r.now.boilers.map(function (b) { return (b.Q_kW / 1000).toFixed(1); }).join(' / ') + ' MW, cold legs ' + t.map(function (y) { return F(y).toFixed(1); }).join(' / ') + ' F');
    },

    cells: function (ck) {
      /* a tube cell holding a pound of steam must not be carried past the boiler's temperature in one step */
      var st = P.create({ power_mw: 80 }), most = 0, a = P.read(st), steam = 0;
      ride(st, 240, 0.05, function (t) { return breakOrders('port_cold_reactor', 4, t); }, function (r) {
        r.now.boilers.forEach(function (b, k) {
          var L = N.loop.LOOPS[k], Ts = a.boilers[k].T_sat_c, Pm = a.P_mpa, hs = Ts < W.T_sat(Pm) ? W.h_l(Ts, Pm) : W.h_v(Ts, Pm), up = a.loop.h[L + '_hot_loop'];
          b.cells_kW.forEach(function (q, i) {
            var h = a.loop.h[L + '_tube_' + (i + 1)], V = N.loop.NODES.filter(function (n) { return n.id === L + '_tube_' + (i + 1); })[0].V;
            var can = V * globalThis.RD.pwr2.vtable.rho_from_h(h, Pm) * Math.abs(h - hs) + Math.abs(a.loop.loops[k].flow) * 0.05 * Math.abs(up - hs);
            if (W.quality(h, Pm) >= 1 && Math.abs(a.loop.T[L + '_tube_' + (i + 1)] - Ts) > 1) {        /* nearer, both sides of the ratio are nothing */
              steam++; most = Math.max(most, Math.abs(q) * 0.05 / can); } up = h;
          });
        });
        a = r;
      });
      ck('cells', '4 in break: heat through a dry tube cell in a step, share of what takes it to boiler temperature', steam > 100 ? most : NaN, 0, 1, '4.2, 5.6');
    },

    breaks: breaks([['port_cold_reactor', 12.56], ['port_cold_reactor', 4], ['stbd_hot_reactor', 4]], 0.02, 300),
    breaks_long: breaks([['port_cold_reactor', 12.56], ['port_cold_reactor', 4]], 0.5, 300),
    breaks_dry: breaks([['port_cold_reactor', 8], ['stbd_cold_reactor', 10], ['stbd_hot_reactor', 12.56]], 0.1, 300, true)      /* these stopped the plant until 2026-12-30 */
  };
}

/* ---------------------------------------------------------------- faults: name, file, text, new text, groups, checks that must go red */
function DRY(what) { return ['8 in port cold', '10 in stbd cold', '12.56 in stbd hot'].map(function (b) { return 'B ' + b + ', 0.1 s ' + what; }); }
var FAULTS = [
  /* the seams, nss_plant.js */
  ['pass 2 gets 5 % less heat than the reactor gave', 'nss_plant', 'Q_core_pass2_kW: heat[0]', 'Q_core_pass2_kW: 0.95 * heat[0]', ['seams', 'still'], ['seams 0.02 energy', 'seams 0.1 energy', 'seams 0.5 energy', 'seams 0.02 loop', 'seams 0.1 loop', 'seams 0.5 loop', 'still 80 average', 'still 45 average', 'still 12.5 average']],
  ['spray never taken from the loop', 'nss_plant', 'st.owed = { spray_kg: Z.spray_kg', 'st.owed = { spray_kg: 0 * Z.spray_kg', ['seams'], ['seams 0.02 primary', 'seams 0.1 primary', 'seams 0.5 primary']],
  ['feed booked 1 % short', 'nss_plant', 'l.feed_kg += b.feed_kgs * dt', 'l.feed_kg += 0.99 * b.feed_kgs * dt', ['seams'], ['seams 0.02 boilers', 'seams 0.1 boilers', 'seams 0.5 boilers']],
  ['heat left in the fuel not booked', 'nss_plant', '+ sum(FUEL_C.map(', '+ 0 * sum(FUEL_C.map(', ['seams'], ['seams 0.02 core', 'seams 0.1 core', 'seams 0.5 core']],
  ['something remembered outside the state', 'nss_plant', 'heat = core.heat_kw;', 'root.K = (root.K || 0) + 1; heat = core.heat_kw.map(function (x) { return x * (1 + 1e-9 * root.K); });', ['saves'], ['save ride', 'save plain']],
  ['a save rounds its numbers', 'nss_plant', 'return Float64Array.from(v.f64, back);', 'return Float64Array.from(v.f64, function (x) { return Math.fround(back(x)); });', ['saves'], ['save text', 'save ride']],
  ['thermometers lag 10 s', 'nss_plant', 'thermometer_s: 20', 'thermometer_s: 10', ['gauges'], ['gauge T 0.02', 'gauge T 0.5']],
  ['flow gauge lags 3 s', 'nss_plant', 'flow_s: 1.6', 'flow_s: 3', ['gauges'], ['gauge flow 0.02', 'gauge flow 0.5']],
  ['the loop runs slow at long steps', 'nss_plant', 'var R = LP.step(st.loop, dt,', 'var R = LP.step(st.loop, dt * (1 - 0.5 * dt),', ['steps'], ['dt 0.1 power', 'dt 0.5 power', 'dt 0.5 average', 'dt 0.5 drum', 'dt 0.5 primary']],
  ['the loop runs a fifth slow at 0.1 s', 'nss_plant', 'var R = LP.step(st.loop, dt,', 'var R = LP.step(st.loop, dt === 0.1 ? 0.08 : dt,', ['steps'], ['dt 0.1 power', 'dt 0.1 average', 'dt 0.1 drum', 'dt 0.1 primary']],
  ['spray valve stuck open', 'nss_plant', 'spray: o.spray,', 'spray: 1,', ['couplings'], ['C4 pressure']],
  ['the reactor is not made critical', 'nss_plant', 'var crit = RX.setCritical(st.reactor, saw);', 'var crit = { clean_excess_cents: 0, off_fit_cents: 0 };', ['still', 'T1', 'T1k'], ['still 80 average', 'still 45 average', 'still 12.5 average', 'still 80 drum', 'still 45 drum', 'still 12.5 drum', 'still 80 primary', 'still 45 primary', 'still 12.5 primary']],
  ['feed half as much again as ordered', 'nss_plant', 'feed_kgs: o.feed_kgs, feed_h', 'feed_kgs: o.feed_kgs.map(function (x) { return 1.5 * x; }), feed_h', ['still', 'couplings'], ['still 80 water', 'still 45 water', 'still 12.5 water', 'C5 falls']],
  ['average temperature rises with power', 'nss_plant', 'T = F2C(o.tavg_f === undefined ? DL.RATED.T_avg_F', 'T = F2C(o.tavg_f === undefined ? DL.RATED.T_avg_F + 0.6 * mw', ['couplings'], ['C3 falls']],
  ['rod orders not passed on', 'nss_plant', 'dr.rods = o.rods;', 'dr.rods = {};', ['couplings'], ['C2 hotter', 'C2 back']],
  ['the reactor feels steam flow at once', 'nss_plant', 'dr.external_cents = o.external_cents;', 'dr.external_cents = o.external_cents - 60 * (1 - sum(st.now.boilers.map(function (b) { return b.steam_kgs; })) / st.steady.steam_kgs);', ['couplings'], ['C1 order']],
  ['pump orders not passed on', 'nss_plant', '{ pumps: o.pumps, gates: o.gates, Q_core', '{ gates: o.gates, Q_core', ['couplings'], ['C6 gives less', 'C6 gives more', 'C6 mix']],
  ['the reactor inlet read from the port leg', 'nss_plant', 'T_in_c: L.T.shield_1,', 'T_in_c: L.T.port_cold_reactor,', ['couplings'], ['C6 mix']],
  ['water lost through a break booked 1 % short', 'nss_plant', 'l.other_kg += inKg - R.break_kg;', 'l.other_kg += inKg - 0.99 * R.break_kg;', ['breaks', 'breaks_long', 'breaks_dry'], ['B 12.56 in port cold, 0.02 s mass', 'B 4 in port cold, 0.02 s mass', 'B 4 in stbd hot, 0.02 s mass', 'B 12.56 in port cold, 0.5 s mass', 'B 4 in port cold, 0.5 s mass'].concat(DRY('mass'))],
  ['heat lost through a break booked 1 % short', 'nss_plant', 'l.other_kJ += inKJ - R.break_kJ;', 'l.other_kJ += inKJ - 0.99 * R.break_kJ;', ['breaks', 'breaks_long', 'breaks_dry'], ['B 12.56 in port cold, 0.02 s energy', 'B 4 in port cold, 0.02 s energy', 'B 4 in stbd hot, 0.02 s energy', 'B 12.56 in port cold, 0.5 s energy', 'B 4 in port cold, 0.5 s energy'].concat(DRY('energy'))],
  ['pressure thrown 87 psi up once', 'nss_plant', 'st.loop.sys.extraMass = null;\n    if (R.held)', 'st.loop.sys.extraMass = null;\n    if (broken1(st)) { st.kick = 1; st.loop.sys.P += 0.6; }\n    function broken1(s) { return s.broken && !s.kick && s.t > 4; }\n    if (R.held)', ['breaks', 'breaks_long', 'breaks_dry'], ['B 12.56 in port cold, 0.02 s jump', 'B 4 in port cold, 0.02 s jump', 'B 4 in stbd hot, 0.02 s jump', 'B 12.56 in port cold, 0.5 s jump', 'B 4 in port cold, 0.5 s jump'].concat(DRY('jump'))],
  ['sub-steps not split when pressure jumps', 'nss_loop', 'H_MIN: 1e-4', 'H_MIN: 0.02', ['breaks', 'breaks_long'], ['B 12.56 in port cold, 0.02 s hold', 'B 12.56 in port cold, 0.5 s hold']],
  ['a node of the loop runs out of table at 300 psia', 'nss_loop', 'if (r.envelopeExceeded || r.enthalpyClamped)', 'if (sys.P < 2 || r.envelopeExceeded || r.enthalpyClamped)', ['breaks', 'breaks_dry'], ['B 4 in port cold, 0.02 s hold', 'B 4 in stbd hot, 0.02 s hold'].concat(DRY('hold'))],
  /* 'long pieces in a break' (broken_s 0.5) stopped the plant until 2026-12-30. Since the loop limits steam by what heats it, it does no harm */
  ['the loop is not told how hot the boilers are', 'nss_plant', 'T_boiler_c: B.boilers.map(function (b) { return b.T_sat_c; }),', '', ['breaks_dry'], ['B 8 in port cold, 0.1 s past']],
  ['the loop is not told how hot the fuel is', 'nss_plant', 'T_fuel_c: imposed === undefined ? st.reactor.fuel_f.map(DL.F2C) : undefined,', '', ['breaks_dry'], ['B 8 in port cold, 0.1 s past']],
  ['heat the tubes could not take is lost', 'nss_plant', 'BL.giveBack(st.boiler, stay);', '', ['breaks_dry'], ['B 8 in port cold, 0.1 s energy']],
  ['a tube cell may be carried past the boiler', 'nss_plant', 'if (q > can)', 'if (false)', ['cells'], ['cells']],
  ['pass 2 short of 5 % while a flow order stands', 'nss_plant', 'Q_core_pass2_kW: heat[0]', 'Q_core_pass2_kW: 0.95 * heat[0]', ['flows', 'rides'], ['flows 1 mg/s heat', 'flows 2 kg/s in and out heat', 'R rod energy', 'R feed energy', 'R gate energy', 'R pumps energy', 'R steam energy']],
  ['0.1 kg/s of water nobody ordered', 'nss_plant', 'flows = (o.flows || []).slice();', "flows = (o.flows || []).slice(); flows.push({ node: 'lower_plenum', mdot: 0.1 });", ['flows', 'seams', 'rides'], ['flows 1 mg/s water', 'flows 2 kg/s in and out water', 'flows 1 mg/s closure', 'flows 2 kg/s in and out closure', 'seams 0.02 phantom', 'seams 0.1 phantom', 'seams 0.5 phantom', 'R rod water', 'R feed water', 'R gate water', 'R pumps water', 'R steam water']],
  ['the plant stops at 500 s', 'nss_plant', 'if (R.held) {', "if (R.held || st.t > 500) {", ['rides'], ['R rod stands', 'R feed stands', 'R gate stands', 'R pumps stands', 'R steam stands']],
  ['rods and scram not passed on', 'nss_plant', 'dr.rods = o.rods;', 'dr.rods = {};', ['rides'], ['R rod dips', 'R rod cooler', 'R pumps cooled']],
  ['feed keeps running when shut', 'nss_plant', 'feed_kgs: o.feed_kgs, feed_h', 'feed_kgs: st.steady ? [st.steady.steam_kgs / 2, st.steady.steam_kgs / 2] : o.feed_kgs, feed_h', ['rides'], ['R feed power', 'R feed hotter']],
  ['the loop tells 1 % too little of what a break lets out', 'nss_loop', 'st.break_kg -= dt * z.mdot;', 'st.break_kg -= 0.99 * dt * z.mdot;', ['breaks', 'breaks_long', 'breaks_dry'], ['B 12.56 in port cold, 0.02 s phantom', 'B 4 in port cold, 0.02 s phantom', 'B 4 in stbd hot, 0.02 s phantom', 'B 12.56 in port cold, 0.5 s phantom', 'B 4 in port cold, 0.5 s phantom'].concat(DRY('phantom'))],
  ['gate orders not passed on', 'nss_plant', '{ pumps: o.pumps, gates: o.gates, Q_core', '{ pumps: o.pumps, gates: {}, Q_core', ['rides'], ['R gate flow', 'R gate heat']],
  ['pumps do not stop', 'nss_plant', '{ pumps: o.pumps, gates: o.gates, Q_core', '{ gates: o.gates, Q_core', ['rides'], ['R pumps flow']],
  ['steam flow stays as it was', 'nss_plant', 'steam_kgs: o.steam_kgs, steam_valve: o.steam_valve, stop_open', 'steam_kgs: st.steady ? st.steady.steam_kgs : o.steam_kgs, steam_valve: o.steam_valve, stop_open', ['rides', 'T11b', 'T11bk'], ['R steam follows', 'R steam cooler']],
  /* the modules, seen through the plant */
  ['moderator does nothing', 'nss_data_reactor', 'moderator_split:  N([0.442, 0.558]', 'moderator_split:  N([0, 0]', ['T1', 'T1k', 'couplings', 'T15', 'rides'], ['C1 follows', 'T15', 'R rod back']],
  ['boiler UA 30 % low', 'nss_data_boiler', 'base: 0.198, flow: 0.013, flow_exp: -0.8, load: 0.096', 'base: 0.283, flow: 0.0186, flow_exp: -0.8, load: 0.137', ['T1', 'T1k', 'T11b', 'T11bk', 'T11', 'T12', 'T6', 'T3'], ['T11b counted ps 0', 'T11b k_total ps 0', 'T1 counted ps 0', 'T1 k_total ps 0', 'T11', 'T12 drum', 'T6 boiler', 'T3 steam']],
  ['a throttle passes the same flow at any pressure', 'nss_boiler', 'opening * KVALVE * Math.sqrt(Ph * W.rho_v_sat(Ph) *', 'opening * KVALVE * Math.sqrt(59.5 *', ['T3'], ['T3b lower']],
  ['feed 100 F hotter at sea', 'nss_plant', '[69.5, 325]', '[69.5, 425]', ['T12'], ['T12 steam']],
  ['almost no Doppler', 'nss_data_reactor', 'doppler_factor:   N(1.41,', 'doppler_factor:   N(0.1,', ['T5', 'T3', 'T1', 'T1k'], ['T5b rise', 'T3 peak', 'T3 lowest']],
  ['moderator twice as strong', 'nss_data_reactor', 'moderator_split:  N([0.442, 0.558]', 'moderator_split:  N([0.884, 1.116]', ['T5'], ['T5 dip']],
  ['steam does not condense on the water', 'nss_data_pressurizer', 'surface_s: N(20,', 'surface_s: N(1e9,', ['T6'], ['T6 primary safety']],
  ['heat loss of the pressurizer doubled', 'nss_data_pressurizer', "N(8.15, 'kW'", "N(16.3, 'kW'", ['T7'], ['T7']],
  ['swell held still', 'nss_boiler', "swell: o.swell || 'physical'", "swell: 'held'", ['couplings'], ['C5 swell']]
];

/* ---------------------------------------------------------------- one group in this process */
function runGroup(N, g) {
  var rec = [], notes = [], t = Date.now(), threw = null;
  function ck(id, name, val, lo, hi, src) {
    var ok = typeof val === 'number' && val >= lo && val <= hi, m = MISS[id];
    if (m) ok = (m.edge || !ok) && Math.abs(val - m.at) <= m.band;
    rec.push({ id: id, name: name, val: val, lo: lo, hi: hi, src: src, miss: m, ok: ok });
  }
  try { groups(N)[g](ck, function (s) { notes.push(s); }); } catch (e) { threw = String(e.stack || e).split('\n').slice(0, 3).join(' '); }
  return { rec: rec, notes: notes, threw: threw, ms: Date.now() - t };
}
if (process.argv[2] === '--child') {
  var job = process.argv[3], N1 = job[0] === 'g' ? load() : load(FAULTS[+job.slice(1)][1], FAULTS[+job.slice(1)][2], FAULTS[+job.slice(1)][3]);
  var res1 = { rec: [], notes: [], threw: null, ms: 0 };
  (job[0] === 'g' ? [job.slice(1)] : FAULTS[+job.slice(1)][4]).forEach(function (g) { var x = runGroup(N1, g); res1.rec = res1.rec.concat(x.rec); res1.notes = res1.notes.concat(x.notes); res1.threw = res1.threw || x.threw; res1.ms += x.ms; });
  fs.writeSync(1, JSON.stringify(res1, function (k, v) { return typeof v === 'number' && !isFinite(v) ? null : v; }));
  process.exit(0);
}

var GROUPS = Object.keys(groups(load())), only = (process.argv.filter(function (a) { return a.indexOf('--only=') === 0; })[0] || '').slice(7);
if (only) GROUPS = GROUPS.filter(function (g) { return only.split(',').indexOf(g) >= 0; });
var CHOSEN = only ? [] : MUT.select(FAULTS), res = {}, t0 = Date.now(), live = 0;
var todo = GROUPS.map(function (g) { return 'g' + g; }).concat(CHOSEN.map(function (m) { return 'f' + FAULTS.indexOf(m); }));
function pump() {
  while (live < (+process.env.NSS_JOBS || +process.env.RD_FORK_JOBS || 2) && todo.length) (function (id) {
    live++;
    var c = require('child_process').spawn(process.execPath, [__filename, '--child', id], { stdio: ['ignore', 'pipe', 'inherit'] }), s = '';
    c.stdout.on('data', function (d) { s += d; });
    c.on('close', function () { live--; try { res[id] = JSON.parse(s); } catch (e) { res[id] = { rec: [], notes: [], threw: 'child gave no result', ms: 0 }; } pump(); });
  })(todo.shift());
  if (!live && !todo.length) report();
}
function num(x) { return typeof x !== 'number' ? 'NaN' : Math.abs(x) >= 1000 ? x.toFixed(0) : Math.abs(x) >= 0.01 || x === 0 ? String(+x.toFixed(2)) : x.toExponential(1); }
function report() {
  var rec = [], notes = [], broken = 0, blind = 0, seen = {};
  console.log('\nNS SAVANNAH, WHOLE PLANT, ALL BY HAND\n');
  GROUPS.forEach(function (g) {
    var x = res['g' + g]; if (x.threw) { broken++; console.log('  RED   group ' + g + ': ' + x.threw); }
    if (VERBOSE) notes.push('[' + g + ' ' + (x.ms / 1000).toFixed(1) + ' s]');
    rec = rec.concat(x.rec); notes = notes.concat(x.notes);
  });
  rec.forEach(function (r) {
    console.log((r.miss && r.miss.edge && r.ok ? '  LIMIT ' : r.miss && r.ok ? '  MISS* ' : r.ok ? '  ok    ' : '  RED   ') + r.name.padEnd(82) + num(r.val).padStart(9) + '   [' + num(r.lo) + ', ' + num(r.hi) + ']  ' + r.src);
    if (r.miss) console.log('          ' + (r.miss.edge ? 'on the limit, not counted as met: ' : 'declared miss at ') + r.miss.at + ' +-' + r.miss.band + ': ' + (WHY[r.miss.why] ? 'cause ' + r.miss.why : r.miss.why));
  });
  Object.keys(WHY).forEach(function (k) { if (rec.some(function (r) { return r.miss && r.miss.why === k; })) console.log('  cause ' + k + ': ' + WHY[k]); });
  console.log('\nReport only'); notes.forEach(function (n) { console.log(n); });
  if (CHOSEN.length) console.log('\nINJECTED FAULTS (each must turn its checks red)');
  CHOSEN.forEach(function (m) {
    var x = res['f' + FAULTS.indexOf(m)], red = x.rec.filter(function (r) { return !r.ok; }).map(function (r) { return r.id; });
    var not = m[5].filter(function (p) { return red.indexOf(p) < 0; });
    red.forEach(function (n) { seen[n] = true; });
    if (not.length || x.threw) blind++;
    console.log((not.length || x.threw ? '  BLIND   ' : '  caught  ') + m[0].padEnd(60) + red.length + ' red' + (x.threw ? '; ' + x.threw : '') + (not.length ? '; NOT: ' + not.join(', ') : '') + (VERBOSE ? '\n            ' + red.join('; ') : ''));
  });
  if (CHOSEN.length && CHOSEN.length === FAULTS.length) rec.forEach(function (r) { if (!seen[r.id]) { blind++; console.log('  BLIND   no fault turned this check red: ' + r.id); } });
  /* the opening drum pressure of T1 is one miss: at rest the steel does not matter */
  var gone = rec.filter(function (r) { return r.miss && !r.miss.edge && r.id !== 'T1 k_total ps 0'; }), other = gone.filter(function (r) { return r.id.indexOf(' k_total ') > 0; }).length, tests = {};
  gone.forEach(function (r) { tests[r.id.split(' ')[0]] = 1; });
  var misses = 'declared misses: ' + (gone.length - other) + ' as built (counted steel), ' + other + ' more with the other steel, in ' + Object.keys(tests).length + ' tests (' + Object.keys(tests).join(', ') + ')';
  var fail = rec.filter(function (r) { return !r.ok; }).length + broken;
  console.log('\nrun_nss_plant: ' + CHOSEN.length + ' faults, ' + blind + ' blind spots, ' + misses + ', ' + rec.filter(function (r) { return r.miss && r.miss.edge; }).length + ' on the limit  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  console.log(rec.length + ' checks, ' + fail + ' failed');
  process.exit(fail || blind ? 1 : 0);
}
pump();
