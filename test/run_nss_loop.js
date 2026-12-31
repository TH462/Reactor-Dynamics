/* run_nss_loop.js: the NS Savannah's two loops, four pumps and vessel paths (engines/nss/nss_loop.js, nss_core.js,
 * nss_data_loop.js) against NSS_ENGINE_SPEC sections 4, 11.1 and 11.2.
 *
 * LIMITS with a section number are the spec's. Those marked [estimate] are not in the spec, and were written AFTER
 * trial runs had been seen (step size, design split 1 %, natural circulation swing, shut loop, idle leg): they
 * guard against change and prove nothing about the ship. R4 is a fit: inertia and rotor time were set on its curve.
 * A DECLARED MISS is a spec limit the engine does not meet, kept with its measured value
 * and cause (11.0 item 5): it goes red if the value moves either way, or if it starts to pass.
 * EVERY CHECK MUST BE SEEN RED: the second half injects one fault at a time and names the check it has to turn.
 *
 * Run: node test/run_nss_loop.js [--no-mutations] [--verbose] */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var SRC = {};
['nss_data_loop', 'nss_core', 'nss_loop'].forEach(function (f) {
  SRC[f] = fs.readFileSync(path.join(ENG, 'nss', f + '.js'), 'utf8').replace(/\r\n/g, '\n');
});
var W = globalThis.RD.pwr2.water, PSI = 6.894757e-3;
var VERBOSE = process.argv.indexOf('--verbose') > 0;

function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  Object.keys(SRC).forEach(function (f) {
    var s = SRC[f];
    if (f === file) { if (s.split(from).length !== 2) throw new Error('fault text not found once: ' + from); s = s.replace(from, function () { return to; }); }
    s = s.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)');
    new Function('RD_ROOT', s)(root);
  });
  return root.RD.nss;
}

var ON = ['full', 'full', 'full', 'full'], OFF = ['off', 'off', 'off', 'off'], L2_BUDGET = 3e-4;   /* 3.4: the core's budget, relative */
var AT80 = { Q_core_pass2_kW: 40000, Q_core_pass3_kW: 40000, Q_boiler_kW: [40300, 40300] };          /* 80 MW + 600 kW of pump heat */
function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }

function groups(N) {
  var L = N.loop, D = N.data.loop, F = D.C2F, C = D.F2C;
  function nodeMass(s) { return s.sys.nodes.reduce(function (a, n) { return a + n.V * globalThis.RD.pwr2.vtable.rho_from_h(n.h, s.sys.P); }, 0); }
  function ride(s, dt, n, drv) { var r; for (var i = 0; i < n; i++) r = L.step(s, dt, typeof drv === 'function' ? drv(i * dt, r) : drv); return r; }
  function flowPct(pumps, T_F) { var s = L.create({ pumps: pumps, T_avg_c: C(T_F) }); return ride(s, 0.5, 80, { pumps: pumps }); }
  /* a crude pressurizer for the long rides only: 1,600 ft3 so that swell does not reach the top of the water table */
  var P0 = D.psig(1735), SOFT = function (P) { return 760 * (43 - 26 * P0 / P); };

  return {
    steady: function (ck) {
      var s = L.create(AT80), a = L.read(s), m0 = nodeMass(s), r = ride(s, 0.02, 6000, AT80);
      ck('S1 cold leg, F', F(r.loops[0].T_cold), 495.7 - 1, 495.7 + 1, '11.1 S1');
      ck('S1 hot leg, F', F(r.loops[0].T_hot), 520.3 - 1, 520.3 + 1, '11.1 S1');
      ck('flow at 80 MW, % of 9.38 Mlb/hr', 100 * r.flow_frac, 97, 103, '11.1 S4');
      ck('closure, steady: mass', (nodeMass(s) - m0) / m0, -L2_BUDGET, L2_BUDGET, '3.4');
      ck('closure, steady: energy', (r.energy_kJ - a.energy_kJ) / a.energy_kJ, -L2_BUDGET, L2_BUDGET, '3.4');
      /* 4.3 and 4.4; 1 % is an [estimate]: the table's last digit */
      [['pass 2', r.pass2.flow, 7.05], ['pass 3', r.pass3.flow, 6.30], ['rod channels', r.rod_channels.flow, 0.75], ['bypass', r.bypass_flow, 1.58]].forEach(function (x) {
        ck('design split, ' + x[0] + ', of 8.63', x[1] / r.vessel_flow * 8.63, x[2] * 0.99, x[2] * 1.01, '4.4');
      });
      ck('design split, port loop share', r.loops[0].flow / r.vessel_flow, 0.495, 0.505, '4.4');
    },
    closure: function (ck) {
      /* power step, pump trip, then an open system: water in at one place, out at another. The sums are kept HERE, not read from the engine. */
      var s = L.create(AT80), a = L.read(s), m0 = nodeMass(s), E = 0, M = 0, T = 0, dt = 0.02, r, hmax = 0;
      for (var i = 0; i < 3000; i++) {
        var t = i * dt, q = t < 5 ? 40000 : 5000, b = t < 8 ? 40300 : 6000;
        r = L.step(s, dt, { pumps: t < 5 ? ON : OFF, Q_core_pass2_kW: q, Q_core_pass3_kW: q, Q_boiler_kW: [b, b * 0.5] });
        s.speed.forEach(function (n) { E += 150 * n * n * n * dt; });
        E += dt * (2 * q - 1.5 * b); hmax = Math.max(hmax, Math.abs(r.dP));
      }
      ck('closure, transient: energy', (r.energy_kJ - a.energy_kJ - E) / a.energy_kJ, -L2_BUDGET, L2_BUDGET, '3.4');
      ck('closure, transient: mass', (nodeMass(s) - m0) / m0, -L2_BUDGET, L2_BUDGET, '3.4');
      s = L.create(merge(AT80, { extraMass: SOFT })); a = L.read(s); m0 = nodeMass(s) + SOFT(s.sys.P); E = 0; M = 0;
      for (i = 0; i < 3000; i++) {
        var hOut = s.sys.nodes[L.NODES.findIndex(function (n) { return n.id === 'port_hot_reactor'; })].h, x0 = SOFT(s.sys.P);
        /* the surge leaves at its node's enthalpy and comes back at the given one */
        var hs = s.sys.nodes[s.surge].h;
        r = L.step(s, dt, merge(AT80, { surge_h: 1500, flows: [{ node: 'port_outlet_head', mdot: 4, h: 200 }, { node: 'port_hot_reactor', mdot: -3 }] }));
        var dx = SOFT(s.sys.P) - x0;
        M += dt; E += dt * (4 * 200 - 3 * hOut) - dx * (dx > 0 ? hs : 1500);
        T += Math.abs(r.surge_kgs) * dt;
      }
      ck('closure, open system: mass', (nodeMass(s) + SOFT(s.sys.P) - m0 - M) / m0, -L2_BUDGET, L2_BUDGET, '3.4');
      ck('closure, open system: energy', (r.energy_kJ - a.energy_kJ - E) / a.energy_kJ, -L2_BUDGET, L2_BUDGET, '3.4');
      ck('closure, open system moved the surge line, kg', T, 1, 1e4, 'vacuity');
    },
    pumps: function (ck) {
      var full = flowPct(ON, 496).vessel_flow, r;
      function pct(p) { r = flowPct(p, 496); return 100 * r.vessel_flow / full; }
      ck('S4 four pumps, % of 9.38 Mlb/hr', 100 * full / L.RATED_KGS, 97, 103, '11.1 S4');
      ck('S4 three pumps, %', pct(['full', 'full', 'full', 'off']), 82 * 0.97, 82 * 1.03, '11.1 S4');
      ck('idle leg leaks back, % of a pump', -100 * r.loops[1].pump_gpm[1] / 5900, 0.8, 1.2, '4.4, 1 % [estimate]');
      ck('S4 two pumps, one per loop, %', pct(['full', 'off', 'full', 'off']), 61 * 0.97, 61 * 1.03, '11.1 S4');
      ck('S4 two pumps, same loop, %', pct(['full', 'full', 'off', 'off']), 53 * 0.97, 53 * 1.03, '11.1 S4');
      ck('S4 one pump, %', pct(['full', 'off', 'off', 'off']), 31 * 0.97, 31 * 1.03, '11.1 S4');
      pct(['full', 'off', 'half', 'off']);
      ck('S4b one full, one half: gpm on the full one', r.loops[0].pump_gpm[0], 7000, 7250, '11.1 S4b');
      ck('S4c one per loop, % (ship 58.5)', pct(['full', 'off', 'full', 'off']), 58.5 * 0.97, 58.5 * 1.03, '11.1 S4c');
      ck('S4c four at half, % (ship 54.5)', pct(['half', 'half', 'half', 'half']), 54.5 * 0.97, 54.5 * 1.03, '11.1 S4c',
         { at: 50.0, band: 0.5, why: 'the pump law takes a quarter of full head at half speed; the ship moved 9 % more. No half speed pump curve in hand (13)' });
      ck('S4c one per loop at half, % (ship 30.8)', pct(['half', 'off', 'half', 'off']), 30.8 * 0.97, 30.8 * 1.03, '11.1 S4c');
    },
    coast: function (ck) {
      var want = { 0.5: 57, 1: 35, 2: 20, 3: 13, 4: 9.5, 5: 7, 6: 5.5, 7: 4.5, 9: 3 };       /* record 14.3 */
      var ship = { 0.5: 97, 1: 86, 1.5: 72, 2: 63, 3: 50, 4: 39, 5: 30 };                    /* 4.4, tools/nss_checks.js for 1.5 s */
      var s = L.create(AT80), y = 1, w1 = 0, w2 = 0, o1 = [], o2 = [];
      for (var i = 1; i <= 450; i++) {
        var r = L.step(s, 0.02, merge(AT80, { pumps: OFF })), t = i * 0.02, f = r.flow_frac;
        y += (1 - Math.exp(-0.02 / 1.6)) * (f * f - y);                                       /* the 1.6 s gauge lag, on flow squared */
        for (var k in want) if (Math.abs(t - k) < 0.005) { w1 = Math.max(w1, Math.abs(100 * f - want[k])); o1.push((100 * f).toFixed(1)); }
        for (k in ship) if (Math.abs(t - k) < 0.005) { w2 = Math.max(w2, Math.abs(100 * Math.sqrt(y) - ship[k])); o2.push((100 * Math.sqrt(y)).toFixed(0)); }
      }
      ck('R4 coastdown, worst miss, points (' + o1.join(' ') + ')', w1, 0, 3, '11.2 R4');
      ck('R4b on the gauge, worst miss, points (' + o2.join(' ') + ')', w2, 0, 4, '11.2 R4b');
    },
    cold: function (ck) {
      /* "Reaches" is read as half of the imposed step at the top of pass 2. The step is made in the last tube cell of both boilers. */
      function run(noSteel) {
        var s = L.create(merge(AT80, { noSteel: noSteel, extraMass: SOFT })), r = ride(s, 0.1, 1200, AT80), T0 = r.pass2.T_in, Tt = r.T.port_tube_8;
        var x = [0, 0, 0, 0, 0, 0, 0, 20000].map(function (v) { return v + 40300 / 8; });
        for (var i = 1; i <= 2000; i++) {
          r = L.step(s, 0.02, merge(AT80, { Q_boiler_kW: [x, x] }));
          if (T0 - r.pass2.T_in > 0.5 * (Tt - r.T.port_tube_8)) return i * 0.02;
        }
        return 99;
      }
      ck('R5 cold water reaches the core, s', run(false), 7, 8, '11.2 R5',
         { at: 11.8, band: 0.4, why: 'transit alone is ' + run(true).toFixed(1) + ' s (spec CHECK 6.5); the 42,400 Btu/F of shield steel at 15 s lag warms the front on its way. "Reaches" is not defined in the record; run again with a real steam break in step 2' });
    },
    split: function (ck) {
      /* the same ride at 0.02 and 0.5 s: power cut, one pump off, load cut. Limits [estimate]: 1 point of flow, 0.5 F, 5 psi */
      function run(dt) {
        var s = L.create(AT80), o = [], r;
        for (var i = 1; i <= Math.round(120 / dt); i++) {
          var t = (i - 1) * dt + 1e-9, q = t < 10 ? 40000 : 25000, b = t < 20 ? 40300 : 25000;
          r = L.step(s, dt, { pumps: t < 30 ? ON : ['full', 'full', 'full', 'off'], Q_core_pass2_kW: q, Q_core_pass3_kW: q, Q_boiler_kW: [b, b] });
          [15, 25, 31, 32, 35, 45, 60, 120].forEach(function (x) { if (Math.abs(i * dt - x) < 1e-6) o.push([100 * r.flow_frac, F(r.pass2.T_in), F(r.loops[0].T_hot), r.P / PSI]); });
        }
        return o;
      }
      var a = run(0.02), b = run(0.5), d = [0, 0, 0, 0];
      a.forEach(function (x, i) { x.forEach(function (v, j) { d[j] = Math.max(d[j], Math.abs(v - b[i][j])); }); });
      ck('0.02 against 0.5 s: flow, points', d[0], 0, 1, '3.4 item 3 [estimate]');
      ck('0.02 against 0.5 s: temperature, F', Math.max(d[1], d[2]), 0, 0.5, '3.4 item 3 [estimate]');
      ck('0.02 against 0.5 s: pressure, psi', d[3], 0, 5, '3.4 item 3 [estimate]');
    },
    natural: function (ck) {
      /* pumps tripped, 2 MW, boilers at 11 % of full UA (4.6) to 500 F steam side: 23.2 kW/K a cell */
      var Q = 2000, s = L.create({ extraMass: SOFT, Q_core_pass2_kW: Q / 2, Q_core_pass3_kW: Q / 2 }), r = L.read(s), lo = 9, hi = -9, Ts = C(500);
      for (var i = 0; i < 14400 && !r.held; i++) {
        var qb = L.LOOPS.map(function (P) { return [1, 2, 3, 4, 5, 6, 7, 8].map(function (k) { return 23.2 * (r.T[P + '_tube_' + k] - Ts); }); });
        r = L.step(s, 0.5, { pumps: OFF, Q_core_pass2_kW: Q / 2, Q_core_pass3_kW: Q / 2, Q_boiler_kW: qb });
        if (i >= 12960) { lo = Math.min(lo, 100 * r.flow_frac); hi = Math.max(hi, 100 * r.flow_frac); }
      }
      ck('natural circulation at 2 MW, % of full', r.held ? NaN : hi, 0.9, 1.6, '4.4, hand balance');
      ck('natural circulation, swing in the last 12 min, points', hi - lo, 0, 0.1, '[estimate]');
    },
    valves: function (ck) {
      var s = L.create({}), r, tHot = null, tCold = null, shut = { gates: { port: { hot: 'shut', cold: 'shut' } } };
      for (var i = 1; i <= 2500; i++) {
        r = L.step(s, 0.1, shut);
        if (tHot === null && r.loops[0].gate_hot === 0) tHot = i * 0.1;
        if (tCold === null && r.loops[0].gate_cold === 0) tCold = i * 0.1;
      }
      ck('hot gate travel, s', tHot, 59, 61, '4.4'); ck('cold gate travel, s', tCold, 236, 244, '4.4');
      ck('shut loop flow, % of full', 100 * Math.abs(r.loops[0].flow) / L.RATED_KGS, 0, 0.1, '4.6 [estimate]');
    },
    b1: function (ck, note) {
      var area = Math.PI / 4 * Math.pow(D.BREAK.pipe_id_in * 0.0254, 2);
      /* 14.7 psia is the hardest fixed pressure; 188 psia is the containment's design peak (record, 186 psig), for the 30 s study point */
      [['cold leg', 'port_cold_reactor', 14.7], ['hot leg', 'stbd_hot_reactor', 14.7], ['cold leg, 188 psia', 'port_cold_reactor', 187.7]].forEach(function (c) {
        var s = L.create(AT80), a = L.read(s), sat = null, up = 0, upAt = 0, upSub = 0, tr = [], sub = 0, forced = 0, r, t4 = 0, held = 0;
        for (var i = 1; i <= 1500; i++) {
          var t = i * 0.02, q = t <= 1.5 ? 40000 : 2400;                                      /* scram at 1 s, 3 % each pass after it */
          r = L.step(s, 0.02, { pumps: t <= 1 ? ON : OFF, Q_core_pass2_kW: q, Q_core_pass3_kW: q, Q_boiler_kW: t <= 1.5 ? [40300, 40300] : [0, 0],
                                breaks: [{ node: c[1], area_m2: area, P_mpa: c[2] * PSI }] });
          if (sat !== null) { if (r.dP > up) { up = r.dP; upAt = t; } upSub = Math.max(upSub, r.up_max_mpa); }
          else if (s.sys.nodes.some(function (n) { return W.quality(n.h, r.P) > 0; })) sat = t;
          if (r.held) { held = t; break; }
          sub = Math.max(sub, r.subSteps); forced += r.forced;
          if (i === 200) t4 = s.sys.nodes.reduce(function (x, n) { return x + n.V * W.voidFraction(n.h, r.P); }, 0) / s.sys.V_total;
          if ([1, 2, 5, 25, 50, 100, 200, 300, 500, 750, 1000, 1250, 1500].indexOf(i) >= 0) tr.push(t + ' s ' + (r.P / PSI).toFixed(0));
        }
        ck('B1 ' + c[0] + ': time to saturation, s', sat === null ? NaN : sat, 0, 1, '11.2 B1');
        ck('B1 ' + c[0] + ': largest upward jump in a step, psi', sat === null ? NaN : Math.max(up, upSub) / PSI, 0, 50, '11.2 B1');
        ck('B1 ' + c[0] + ': energy closure', (r.energy_kJ - a.energy_kJ - s.ledger.energy_kJ) / a.energy_kJ, -L2_BUDGET, L2_BUDGET, '11.2 B1');
        ck('B1 ' + c[0] + ': ran 30 s without a hold (0 = yes)', held, 0, 0, '3.4 item 2');
        note('   ' + c[0] + ', psia: ' + tr.join(' | ') + '; steam at 4 s ' + (100 * t4).toFixed(0) + ' % of volume (record 14.3: about 20); up to ' + sub + ' sub-steps, ' + forced + ' forced');
      });
    }
  };
}

/* which: group names, or null for all */
function suite(N, which, note) {
  var rec = [], g = groups(N);
  Object.keys(g).forEach(function (k) {
    if (which && which.indexOf(k) < 0) return;
    g[k](function (name, val, lo, hi, src, miss) {
      var inside = val >= lo && val <= hi, ok = miss ? !inside && Math.abs(val - miss.at) <= miss.band : inside;
      rec.push({ name: name, id: name.replace(/ \([\d. ]+\)$/, ''), val: val, lo: lo, hi: hi, src: src, ok: ok, miss: miss });
    }, note || function () {});
  });
  return rec;
}
function num(x) { return x === 0 ? '0' : Math.abs(x) < 1e-3 ? x.toExponential(1) : String(+x.toPrecision(5)); }

console.log('\nNS SAVANNAH LOOPS, PUMPS AND VESSEL PATHS\n');
var notes = [], t0 = Date.now(), NOM = load(), rec = suite(NOM, null, function (n) { notes.push(n); });
rec.forEach(function (r) {
  console.log((r.miss && r.ok ? '  MISS* ' : r.ok ? '  ok    ' : '  RED   ') + r.name.padEnd(62) + num(r.val).padStart(10) + '   [' + num(r.lo) + ', ' + num(r.hi) + ']  ' + r.src);
  if (r.miss) console.log('          declared miss at ' + r.miss.at + ' +-' + r.miss.band + ': ' + r.miss.why);
});
console.log('\nB1 trace'); notes.forEach(function (n) { console.log(n); });
console.log('  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');

/* [what, file, from, to, groups to run, how the names of the checks that must go red begin] */
var FAULTS = [
  ['pump heat four times too high', 'nss_data_loop', 'heat_kW_each: 600 / 4', 'heat_kW_each: 600', ['steady'], ['S1 cold leg', 'S1 hot leg', 'closure, steady: energy']],
  ['pump head 346 -> 300 ft', 'nss_data_loop', 'head_full: 346', 'head_full: 300', ['steady', 'pumps'], ['flow at 80 MW', 'S4 four pumps', 'S4b']],
  ['vessel loss 0.097 -> 0.4', 'nss_data_loop', 'vessel_loss: 0.097', 'vessel_loss: 0.4', ['pumps'], ['S4 three', 'S4 two pumps, one per loop', 'S4 two pumps, same loop', 'S4 one pump']],
  ['loop loss 0.661 -> 1.5', 'nss_data_loop', 'loop_loss: 0.661', 'loop_loss: 1.5', ['pumps'], ['S4 four pumps', 'S4 one pump', 'S4c one per loop, %']],
  ['half speed is 0.54', 'nss_data_loop', 'half: 0.5,', 'half: 0.54,', ['pumps'], ['S4c four at half', 'S4c one per loop at half']],
  ['check valve hole five times too big', 'nss_data_loop', 'hole_kgpm: 0.059', 'hole_kgpm: 0.3', ['pumps'], ['idle leg']],
  ['vessel split wrong', 'nss_data_loop', 'pass2: 7.05, pass3: 6.30', 'pass2: 6.5, pass3: 5.5', ['steady'], ['design split, pass 2', 'design split, pass 3', 'design split, rod', 'design split, bypass']],
  ['starboard hot nozzle resists 5 times as much', 'nss_loop', 'kl * a.hot_nozzle,', 'kl * a.hot_nozzle * (li ? 5 : 1),', ['steady'], ['design split, port']],
  ['loop inertia doubled', 'nss_data_loop', 'inertia_per_m: 675', 'inertia_per_m: 1350', ['coast'], ['R4 ', 'R4b']],
  ['shield steel follows in 1,500 s', 'nss_data_loop', 'tau: 15 }', 'tau: 1500 }', ['cold'], ['R5']],
  ['steel gives heat it does not have', 'nss_core', 'if (i === 0) net -= Q;', 'if (i === 0) net -= 0.5 * Q;', ['closure', 'b1'], ['closure, transient: energy', 'B1 cold leg: energy', 'B1 hot leg: energy', 'B1 cold leg, 188 psia: energy']],
  ['a leak of one part in a million a step', 'nss_core', 'sys.M_total = M_target;', 'sys.M_total = M_target * 0.999999;', ['steady', 'closure'], ['closure, steady: mass', 'closure, transient: mass']],
  ['half of the added water is lost', 'nss_loop', 'src.push({ n: a, mdot: mdot,', 'src.push({ n: a, mdot: mdot > 0 ? mdot / 2 : mdot,', ['closure'], ['closure, open system: mass']],
  ['extra flows ignored', 'nss_loop', '(drv.flows || []).forEach', '([]).forEach', ['closure'], ['closure, open system: energy']],
  ['no pressurizer connected', 'nss_loop', 'extraMass: o.extraMass', 'extraMass: null', ['closure'], ['closure, open system moved']],
  ['the clock runs 10 % ahead of the sub-steps', 'nss_loop', 'spent += h;', 'spent += 1.1 * h;', ['split'], ['0.02 against 0.5 s: pressure']],
  ['pump speed moves per sub-step, not per second', 'nss_loop', 'Math.exp(-h / (t > x', 'Math.exp(-0.02 / (t > x', ['split'], ['0.02 against 0.5 s: flow']],
  ['steel cools per sub-step, not per second', 'nss_core', 'dT[i] = net * dt / w.C;', 'dT[i] = net * 0.02 / w.C;', ['split'], ['0.02 against 0.5 s: temperature']],
  ['no buoyancy', 'nss_loop', 'row[NQ] = buoy[c];', 'row[NQ] = 0;', ['natural'], ['natural circulation at 2 MW']],
  ['buoyancy flips every 5 min', 'nss_loop', 'row[NQ] = buoy[c];', 'row[NQ] = buoy[c] * (st.simTime % 600 < 300 ? 1 : 0.5);', ['natural'], ['natural circulation, swing']],
  ['gate travel times swapped', 'nss_data_loop', 'hot_travel_s: 60, cold_travel_s: 240', 'hot_travel_s: 240, cold_travel_s: 60', ['valves'], ['hot gate', 'cold gate']],
  ['a shut gate still leaks', 'nss_loop', 'if (cold0 || hot0) {', 'if (false) {', ['valves'], ['shut loop']],
  ['break a hundred times too small', 'nss_loop', 'addSrc(b.node, -g * b.area_m2)', 'addSrc(b.node, -g * b.area_m2 / 100)', ['b1'], ['B1 cold leg: time', 'B1 hot leg: time', 'B1 cold leg, 188 psia: time']],
  ['sub-steps not split when pressure jumps', 'nss_loop', 'H_MIN: 1e-4', 'H_MIN: 0.02', ['b1'], ['B1 cold leg: ran', 'B1 hot leg: ran', 'B1 cold leg, 188 psia: ran']],
  ['core pressure 87 psi too high once a second', 'nss_core', 'sys.P = sol.P;', 'sys.P = sol.P + (sys.simTime > 5 && Math.floor(sys.simTime / 0.02) % 50 === 0 ? 0.6 : 0);', ['b1'], ['B1 cold leg: largest', 'B1 hot leg: largest', 'B1 cold leg, 188 psia: largest']]
];
var fail = rec.filter(function (r) { return !r.ok; }).length, blind = 0, seen = {};
if (process.argv.indexOf('--no-mutations') < 0) {
  console.log('\nINJECTED FAULTS (each must turn its checks red)');
  MUT.select(FAULTS).forEach(function (m) {
    var red;
    try { red = suite(load(m[1], m[2], m[3]), m[4]).filter(function (r) { return !r.ok; }).map(function (r) { return r.id; }); }
    catch (e) { red = []; console.log('    threw: ' + e.message); }
    var miss = m[5].filter(function (p) { return !red.some(function (n) { return n.indexOf(p) === 0; }); });
    red.forEach(function (n) { seen[n] = true; });
    if (miss.length) blind++;
    console.log((miss.length ? '  BLIND   ' : '  caught  ') + m[0].padEnd(56) + red.length + ' red' + (miss.length ? '; NOT: ' + miss.join(', ') : '') + (VERBOSE ? '\n            ' + red.join('; ') : ''));
  });
  if (!MUT.partial()) rec.forEach(function (r) { if (!seen[r.id]) { blind++; console.log('  BLIND   no fault turned this check red: ' + r.id); } });
}
console.log('\nrun_nss_loop: ' + rec.length + ' checks, ' + fail + ' failed; ' + blind + ' blind spots; ' +
  rec.filter(function (r) { return r.miss; }).length + ' declared misses  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
process.exit(fail || blind ? 1 : 0);
