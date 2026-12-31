/* run_nss_plant.js: the NS Savannah's four modules as one plant (engines/nss/nss_plant.js) against NSS_ENGINE_SPEC 11.3 and
 * lines 1 to 6 of NSS_COUPLINGS.md. T1 is the one that counts.
 *
 * LIMITS with a section number are the spec's, set before the engine existed. Those marked [estimate] are not in the spec:
 * "seen" means written after a trial run had been seen, so it guards against change and proves nothing about the ship.
 * A DECLARED MISS is a spec limit the plant does not meet, kept with its measured value and cause (11.0 item 5): red if the
 * value moves either way, or if it starts to pass. A Study that misses is handled the same way, but is no fault of the plant.
 * PINS ARE PROVISIONAL until the loop module's last review round is in: it moves T1.
 * T1 is not fitted. Points at 0 minutes that are inputs (power, rise) are printed, not counted.
 * EVERY CHECK MUST BE SEEN RED: the second half injects one fault at a time and names checks it has to turn.
 *
 * Groups and faults run as separate processes, two at a time (NSS_JOBS to change).
 * Run: node test/run_nss_plant.js [--no-mutations] [--verbose] [--only=T1,seams] */
'use strict';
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

/* ---------------------------------------------------------------- the ship, 11.3 */
var SHIP = {
  MW: { ship: [45, 29.7, 18.5, 13.5, 11.7, 11.1, 11.4], lim: [2, 2, 2, 1, 1, 1, 1], text: 'power, MW', d: 1 },
  dT: { ship: [0, 6.6, 11.6, 13.0, 13.0, 11.9, 10.4], lim: [1, 1, 1, 1, 1, 1, 1], text: 'true average, rise, F', d: 1 },
  ps: { ship: [540, 660, 700, 718, 724, 726, 725], lim: [10, 10, 10, 10, 10, 10, 10], text: 'steam, psig', d: 0 }
};
var THERMO = [508, 510, 514.6, 516.7, 517.6, 517.6, 516.7];
/* Declared misses: check -> { at, band, why }. band: about a tenth of the limit, so a real change shows. */
var WHY = {
  counted: 'T1, counted steel. The plant gives back too little heat after the cut: by 3 min about 350 MJ (330,000 Btu) less than the ship made. Power is then low and the late rise short. Each of these alone brings all power points inside, and none is in the record for this run: 10,000 Btu/F more metal on the loops, 7,000 on the boilers, hand feed cut a minute late, 5,000 lb/hr more steam at the end, feed at 270 to 300 F, letdown (1.2 MW, built in step 2). None closes the temperature; dead water mixed in at once nearly does. With the dead water left out of the mean, the rise misses at 1 and 2 min instead. Not chosen',
  k_total: 'T1, 105,000 Btu/F. Too much heat comes back too soon: power high and the rise 2 F short from 1 to 3 min. It met on paper with one lag a lump and no steel on the boilers',
  steam: 'T1 starts at 552 where the ship had 540: the boiler law of 5.6 was fitted without run 3D (declared good to 15 psi). With UA 20 % lower the start is 518. The early peak rides on that start',
  T3: 'T3: the study used a boiler of 4.83 million Btu/hr-F and nominal Doppler; hers is 6.4 by the ship\'s own tests. With both of the study\'s numbers the plant gives 496.4 F and 410 F. The peak: 173 % of the steam at one feed enthalpy needs 173 % of the heat, so 168 would need feed some 25 F hotter',
  T5: 'T5: her pumps stop in half a second and the core feels it in seconds. The lowest point is near 10 s whatever steel, fuel, feed or boiler law (9 to 12 s); only a rotor that runs on for 15 s brings it to 19 s. The 20 to 40 s is itself an [estimate] in 11.3',
  T6: 'T6: steam pressure runs high after a cut, as in T1. 74 kg pass at 795 psig. With 105,000 Btu/F, twice the boiler steel, or UA 20 % lower, none passes',
  T11: 'T11: as T1, too little heat taken up, and drum pressure 12 psi high to begin with in this range. 714 with 105,000 Btu/F, 712 if the base load is 20 % and not 18',
  T12: 'T12: the boiler law of 5.6 gives too little at 38 MW a boiler (the boiler runner pins the same miss). UA 20 % higher gives 517'
};
var MISS = {
  'T1 counted MW 3': { at: 12.09, band: 0.1, why: 'counted' },
  'T1 counted MW 4': { at: 10.52, band: 0.1, why: 'counted' },
  'T1 counted dT 3': { at: 11.8, band: 0.1, why: 'counted' },
  'T1 counted dT 4': { at: 11.18, band: 0.1, why: 'counted' },
  'T1 counted dT 5': { at: 10.44, band: 0.1, why: 'counted' },
  'T1 counted ps 0': { at: 552.4, band: 1, why: 'steam' },
  'T1 counted ps 1': { at: 682.0, band: 1, why: 'steam' },
  'T1 counted ps 2': { at: 721.8, band: 1, why: 'steam' },
  'T1 counted ps 3': { at: 729.2, band: 1, why: 'steam' },
  'T1 k_total MW 1': { at: 32.13, band: 0.1, why: 'k_total' },
  'T1 k_total MW 2': { at: 20.74, band: 0.1, why: 'k_total' },
  'T1 k_total MW 3': { at: 15.18, band: 0.1, why: 'k_total' },
  'T1 k_total dT 2': { at: 9.452, band: 0.1, why: 'k_total' },
  'T1 k_total dT 3': { at: 10.56, band: 0.1, why: 'k_total' },
  'T1 k_total dT 4': { at: 10.72, band: 0.1, why: 'k_total' },
  'T1 k_total dT 5': { at: 10.55, band: 0.1, why: 'k_total' },
  'T1 k_total ps 0': { at: 552.4, band: 1, why: 'steam' },
  'T1 k_total ps 1': { at: 674.3, band: 1, why: 'steam' },
  'T3 lowest': { at: 492.6, band: 0.2, why: 'T3' },
  'T3 steam': { at: 433.1, band: 1, why: 'T3' },
  'T3 peak': { at: 174.9, band: 0.5, why: 'T3' },
  'T5 time': { at: 9.5, band: 0.6, why: 'T5' },
  'T6 boiler': { at: 73.89, band: 8, why: 'T6' },
  'T11': { at: 721.9, band: 1, why: 'T11' },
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

  function t1(o, dt) {
    var st = P.create(merge({ power_mw: 45, feed_h: 326 * BTU }, o)), w0 = st.orders.steam_kgs, feed = holder(st), r0 = P.read(st), out = { MW: [], dT: [], dF: [], ps: [], tg: [], P: [], lv: [] };
    function put(r) {
      out.MW.push(r.fission_mw); out.dT.push(1.8 * (r.T_water_c - r0.T_water_c)); out.dF.push(1.8 * (r.T_flowing_c - r0.T_flowing_c)); out.ps.push(drum(r));
      out.tg.push(F((r.gauges.hot_c[0] + r.gauges.cold_c[0]) / 2)); out.P.push(psig(r.P_mpa)); out.lv.push(r.level_in);
    }
    put(r0);
    out.end = ride(st, 360, dt, function (t, r) { return { steam_kgs: ramp(w0, 50000 / LBH, t / 23), feed_kgs: feed(r) }; },
      function (r, t) { if (Math.abs(t / 60 - Math.round(t / 60)) < 1e-6) put(r); });
    out.st = st; return out;
  }

  function T1(steel) {
    return function (ck, note) {
      var q = t1({ steel: steel }, 0.02);
      note('T1, steel ' + steel + ': plant / ship at 0 to 6 minutes, * outside the limit');
      ['MW', 'dT', 'ps'].forEach(function (k) {
        var s = SHIP[k];
        note('  ' + s.text.padEnd(28) + q[k].map(function (v, i) { return pad(v.toFixed(s.d) + ' / ' + s.ship[i] + (Math.abs(v - s.ship[i]) > s.lim[i] ? '*' : ' '), 14); }).join(''));
        q[k].forEach(function (v, i) { if (i || k === 'ps') ck('T1 ' + steel + ' ' + k + ' ' + i, s.text + ' at ' + i + ' min, steel ' + steel, v, s.ship[i] - s.lim[i], s.ship[i] + s.lim[i], 'Test T1'); });
      });
      note('  ' + 'thermometers, F (report)'.padEnd(28) + q.tg.map(function (v, i) { return pad(v.toFixed(1) + ' / ' + THERMO[i] + ' ', 14); }).join(''));
      [['dF', 'rise without dead water, F', 1], ['P', 'primary, psig', 0], ['lv', 'pressurizer level, in', 1]].forEach(function (x) { note('  ' + x[1].padEnd(28) + q[x[0]].map(function (v) { return pad(v.toFixed(x[2]) + '        ', 14); }).join('')); });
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
    var st = P.create({ power_mw: 80 }), m0 = P.books(st).primary_kg, sat = false, was = 99, o = { up: 0, held: 0, left: 0, sat: null };
    var r = ride(st, T, dt, function (t) { return breakOrders(node, inches, t); }, function (r, t) {
      if (sat) o.up = Math.max(o.up, r.now.up_max_mpa / PSI, (r.P_mpa - was) / PSI);
      else if (Object.keys(r.loop.h).some(function (k) { return W.quality(r.loop.h[k], r.P_mpa) > 0; })) { sat = true; o.sat = t; }
      was = r.P_mpa;
    });
    var c = P.closure(st); o.left = 100 * c.inside.primary_kg / m0; o.held = r.held ? o.left : 0; o.why = r.held_why; o.t = r.t; o.P = r.P_mpa / PSI;
    o.energy = c.energy_kJ / c.inside.energy_kJ; o.mass = c.primary_kg / m0; o.misfit = st.ledger.surge_owed_kJ; o.kept = st.ledger.kept_kJ; o.fuel = Math.max(st.reactor.fuel_f[0], st.reactor.fuel_f[1]);
    return o;
  }
  function breaks(sizes, dt, T) {
    return function (ck, note) {
      sizes.forEach(function (x) {
        var b = blow(x[0], x[1], T, dt), h = x[1] + ' in ' + x[0].replace('_reactor', '').replace('_', ' ') + ', ' + dt + ' s';
        ck('B ' + h + ' hold', h + ': water left when the plant stops, % (0: it never does)', b.held, 0, 1, '3.4 item 2');
        ck('B ' + h + ' jump', h + ': largest upward jump once boiling, psi', b.sat === null ? NaN : b.up, 0, 50, '11.2 B1');
        ck('B ' + h + ' energy', h + ': energy closure, of what is inside', b.energy, -3e-4, 3e-4, '3.4: L2 budget');
        ck('B ' + h + ' mass', h + ': mass closure', b.mass, -3e-4, 3e-4, '3.4: L2 budget');
        note('  ' + h + ': boils at ' + (b.sat || 0).toFixed(2) + ' s; after ' + b.t.toFixed(0) + ' s ' + b.P.toFixed(0) + ' psia, ' + b.left.toFixed(1) + ' % of the water left, fuel ' + b.fuel.toFixed(0) + ' F; surge heat owed ' + b.misfit.toFixed(1) + ' kJ, heat kept by fuel ' + b.kept.toFixed(0) + ' kJ' + (b.why ? '; ' + b.why : ''));
      });
    };
  }

  return {
    T1: T1('counted'), T1k: T1('k_total'),

    still: function (ck, note) {
      [80, 45, 12.5].forEach(function (mw) {
        var st = P.create({ power_mw: mw }), a = P.read(st), lo = {}, hi = {}, h = 'still ' + mw + ' ';
        function see(k, v) { lo[k] = Math.min(lo[k] === undefined ? v : lo[k], v); hi[k] = Math.max(hi[k] === undefined ? v : hi[k], v); }
        function all(r) { see('MW', r.fission_mw - mw); see('F', F(r.T_avg_c) - 508); see('drum', drum(r) - drum(a)); see('psi', psig(r.P_mpa) - 1735); see('kg', 100 * (r.boilers[0].water_kg / a.boilers[0].water_kg - 1)); }
        all(a); ride(st, 600, 0.1, null, all);
        function worst(k) { return Math.abs(lo[k]) > hi[k] ? lo[k] : hi[k]; }
        ck(h + 'power', 'standing still at ' + mw + ' MW, 10 min: power, MW off', worst('MW'), -0.2, 0.2, '[estimate] seen');
        ck(h + 'average', '  vessel average, F off 508', worst('F'), -0.2, 0.2, '[estimate] seen');
        ck(h + 'drum', '  drum, psi', worst('drum'), -2, 2, '[estimate] seen');
        ck(h + 'primary', '  primary pressure, psi', worst('psi'), -10, 10, '[estimate] seen');
        ck(h + 'water', '  boiler water, %', worst('kg'), -0.1, 0.1, '[estimate] seen');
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
        ck(h + 'loop', d + 'heat the loop booked and nobody sent, kJ', seam, 0, 16, '[estimate]: 1e-6 of the heat made');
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
      var st = P.create({ power_mw: 12.2, feed_h: 326 * BTU }), w0 = st.orders.steam_kgs, feed = holder(st), rows = [], was = 0;
      ride(st, 360, 0.1, function (t, r) { var now = F(r.T_avg_c), e = now - 508 + 30 * (now - (was || now)) / 0.1; was = now; return { steam_kgs: ramp(w0, 175000 / LBH, t / 23), feed_kgs: feed(r), rods: { group: { A: e > 1 ? -1 : e < -1 ? 1 : 0 }, speed_in_min: 5 } }; },
        function (r, t) { if (Math.abs(t / 60 - Math.round(t / 60)) < 1e-6) rows.push(r.fission_mw.toFixed(1) + ' MW ' + F(r.T_avg_c).toFixed(1) + ' F ' + drum(r).toFixed(0) + ' psig'); });
      note('  T2, report only: 50,000 to 175,000 lb/hr in 23 s, group A holding 508 F, minutes 1 to 6: ' + rows.join(' | ') + '. The ship ended at 42.5 MW and 558 psig.');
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
      var one = ['full', 'off', 'full', 'off'];
      var st = P.create({ power_mw: 27.6, demand: 'valve' }), feed = holder(st), lo = 99, at = 0;
      ride(st, 180, 0.1, function (t, r) { return { pumps: one, feed_kgs: feed(r) }; }, function (r, t) { if (r.fission_mw < lo) { lo = r.fission_mw; at = t; } });
      ck('T5 dip', 'pumps 4 to 2 at 27.6 MW: dip, % of 69 MW', 100 * (27.6 - lo) / 69, 0, 7, 'Test T5: 6, +1 for reading');
      ck('T5 time', '  lowest at, s', at, 20, 40, 'Test T5 [estimate] 12.6');
      st = P.create({ power_mw: 27.6, demand: 'valve', pumps: one }); feed = holder(st); var hi = 0; at = 0;
      ride(st, 180, 0.1, function (t, r) { return { pumps: ['full', 'full', 'full', 'full'], feed_kgs: feed(r) }; }, function (r, t) { if (r.fission_mw > hi) { hi = r.fission_mw; at = t; } });
      ck('T5b rise', 'pumps 2 to 4 at 27.6 MW: rise, % of 69 MW', 100 * (hi - 27.6) / 69, 0, 8, 'Test T5b: 7, +1 for reading');
      ck('T5b time', '  highest at, s', at, 0, 24, 'Test T5b');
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
    breaks_long: breaks([['port_cold_reactor', 12.56], ['port_cold_reactor', 4]], 0.5, 300)
  };
}

/* ---------------------------------------------------------------- faults: name, file, text, new text, groups, checks that must go red */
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
  ['pump orders not passed on', 'nss_plant', '{ pumps: o.pumps, gates: o.gates, Q_core', '{ gates: o.gates, Q_core', ['couplings', 'T5'], ['C6 gives less', 'C6 gives more', 'C6 mix', 'T5 time']],
  ['the reactor inlet read from the port leg', 'nss_plant', 'T_in_c: L.T.shield_1,', 'T_in_c: L.T.port_cold_reactor,', ['couplings'], ['C6 mix']],
  ['water lost through a break booked 1 % short', 'nss_plant', 'l.other_kg += restM;', 'l.other_kg += 0.99 * restM;', ['breaks', 'breaks_long'], ['B 12.56 in port cold, 0.02 s mass', 'B 4 in port cold, 0.02 s mass', 'B 4 in stbd hot, 0.02 s mass', 'B 12.56 in port cold, 0.5 s mass', 'B 4 in port cold, 0.5 s mass']],
  ['heat lost through a break booked 1 % short', 'nss_plant', 'l.other_kJ -= R.break_kJ;', 'l.other_kJ -= 0.99 * R.break_kJ;', ['breaks', 'breaks_long'], ['B 12.56 in port cold, 0.02 s energy', 'B 4 in port cold, 0.02 s energy', 'B 4 in stbd hot, 0.02 s energy', 'B 12.56 in port cold, 0.5 s energy', 'B 4 in port cold, 0.5 s energy']],
  ['pressure thrown 87 psi up once', 'nss_plant', 'st.loop.sys.extraMass = null;\n    if (R.held)', 'st.loop.sys.extraMass = null;\n    if (broken1(st)) { st.kick = 1; st.loop.sys.P += 0.6; }\n    function broken1(s) { return s.broken && !s.kick && s.t > 4; }\n    if (R.held)', ['breaks', 'breaks_long'], ['B 12.56 in port cold, 0.02 s jump', 'B 4 in port cold, 0.02 s jump', 'B 4 in stbd hot, 0.02 s jump', 'B 12.56 in port cold, 0.5 s jump', 'B 4 in port cold, 0.5 s jump']],
  ['sub-steps not split when pressure jumps', 'nss_loop', 'H_MIN: 1e-4', 'H_MIN: 0.02', ['breaks', 'breaks_long'], ['B 12.56 in port cold, 0.02 s hold', 'B 12.56 in port cold, 0.5 s hold', 'B 4 in port cold, 0.5 s hold']],
  ['a node of the loop runs out of table at 300 psia', 'nss_loop', 'if (r.envelopeExceeded || r.enthalpyClamped)', 'if (sys.P < 2 || r.envelopeExceeded || r.enthalpyClamped)', ['breaks'], ['B 4 in port cold, 0.02 s hold', 'B 4 in stbd hot, 0.02 s hold']],
  ['long pieces in a break', 'nss_plant', 'broken_s: 0.05', 'broken_s: 0.5', ['breaks_long'], ['B 4 in port cold, 0.5 s hold']],
  ['a tube cell may be carried past the boiler', 'nss_plant', 'if (q > can)', 'if (false)', ['cells'], ['cells']],
  /* the modules, seen through the plant */
  ['moderator does nothing', 'nss_data_reactor', 'moderator_split:  N([0.442, 0.558]', 'moderator_split:  N([0, 0]', ['T1', 'T1k', 'couplings', 'T15'], ['T1 k_total follows', 'C1 follows', 'T15']],
  ['boiler UA 30 % low', 'nss_data_boiler', 'base: 0.198, flow: 0.013, flow_exp: -0.8, load: 0.096', 'base: 0.283, flow: 0.0186, flow_exp: -0.8, load: 0.137', ['T1', 'T1k', 'T11', 'T12', 'T6', 'T3'], ['T1 counted ps 0', 'T1 k_total ps 0', 'T11', 'T12 drum', 'T6 boiler', 'T3 steam']],
  ['a throttle passes the same flow at any pressure', 'nss_boiler', 'opening * KVALVE * Math.sqrt(Ph * W.rho_v_sat(Ph) *', 'opening * KVALVE * Math.sqrt(59.5 *', ['T3'], ['T3b lower']],
  ['feed 100 F hotter at sea', 'nss_plant', '[69.5, 325]', '[69.5, 425]', ['T12'], ['T12 steam']],
  ['pumps take a minute to come up', 'nss_data_loop', 'tau_on_s: 0.05', 'tau_on_s: 60', ['T5'], ['T5b time']],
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
    if (m) ok = !ok && Math.abs(val - m.at) <= m.band;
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
  while (live < (+process.env.NSS_JOBS || 2) && todo.length) (function (id) {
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
    console.log((r.miss && r.ok ? '  MISS* ' : r.ok ? '  ok    ' : '  RED   ') + r.name.padEnd(82) + num(r.val).padStart(9) + '   [' + num(r.lo) + ', ' + num(r.hi) + ']  ' + r.src);
    if (r.miss) console.log('          declared miss at ' + r.miss.at + ' +-' + r.miss.band + ': ' + (WHY[r.miss.why] ? 'cause ' + r.miss.why : r.miss.why));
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
  var fail = rec.filter(function (r) { return !r.ok; }).length + broken;
  console.log('\nrun_nss_plant: ' + CHOSEN.length + ' faults, ' + blind + ' blind spots, ' + rec.filter(function (r) { return r.miss; }).length + ' declared misses  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  console.log(rec.length + ' checks, ' + fail + ' failed');
  process.exit(fail || blind ? 1 : 0);
}
pump();
