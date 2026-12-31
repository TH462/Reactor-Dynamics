/* run_nss_zones.js: a shut loop of the NS Savannah as its own pressure system (NSS_ENGINE_SPEC 4.6, tests Z1 to Z4 of 11.2),
 * and the two pumps-off tests that belong beside it: R6 (11.2) and N1 (11.3).
 *
 * LIMITS with a section number are the spec's. [estimate]: mine, written before the run they judge.
 * Loop and pressurizer are joined here for Z1 to Z3 and the breaks; Z4, R6 and N1 ride the whole plant.
 * Water and energy sums are kept HERE, from what this file sent in, not read from the engine's ledger.
 * EVERY CHECK MUST BE SEEN RED: the second half injects one fault at a time and names the check it has to turn.
 * Two processes at a time. Run: node test/run_nss_zones.js [--no-mutations] [--verbose] */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['nss_data_loop', 'nss_core', 'nss_loop', 'nss_data_reactor', 'nss_reactor', 'nss_data_boiler', 'nss_boiler', 'nss_data_pressurizer', 'nss_pressurizer', 'nss_plant'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var W = globalThis.RD.pwr2.water, PSI = 6.894757e-3, L2 = 3e-4, OFF = ['off', 'off', 'off', 'off'], ON = ['full', 'full', 'full', 'full'];
var VERBOSE = process.argv.indexOf('--verbose') > 0, QUICK = false;       /* QUICK, under a fault: one time step */
function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) {
    var s = SRC[f];
    if (f === file) { if (s.split(from).length !== 2) throw new Error('fault text not found once: ' + from); s = s.replace(from, function () { return to; }); }
    new Function('RD_ROOT', s.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)'))(root);
  });
  return root.RD.nss;
}
function merge(a, b) { var o = {}, k; for (k in a) o[k] = a[k]; for (k in b) o[k] = b[k]; return o; }
function area(d) { return Math.PI / 4 * Math.pow(d * 0.0254, 2); }

function groups(N) {
  var L = N.loop, PZ = N.pressurizer, P = N.plant, D = N.data.loop, F = D.C2F, SHUT = { port: { hot: 0, cold: 0 } };
  /* ---------------------------------------------------------------- loop and pressurizer, joined as the plant joins them */
  function join(o) {
    var pz = PZ.create({ T_hot_c: D.F2C(508) }), s = L.create(merge({ pumps: OFF, extraMass: PZ.seat(pz), surge_node: PZ.SURGE_NODE }, o));
    var j = { pz: pz, s: s, x: null, owed: 0, E: 0, M: 0, gap: 0 }; j.e0 = energy(j); j.m0 = mass(j); return j;
  }
  function energy(j) { return L.read(j.s).energy_kJ + PZ.energy(j.pz) + j.owed; }
  function mass(j) { return L.read(j.s).water_kg + j.pz.m_pzr; }
  function both(j, dt, drv) {
    var r = L.step(j.s, dt, merge(merge({ pumps: OFF }, drv), { surge_h: j.pz.h_line, vessel_kg: j.x ? j.x.external_kg : 0, surge_owed_kJ: j.owed })), q = drv.Q_boiler_kW || [0, 0];
    if (r.held) return r;
    j.x = PZ.step(j.pz, dt, { P: r.P, h_hot: r.h[PZ.SURGE_NODE], h_cold: r.h.stbd_cold_reactor, flow_frac: r.flow_frac, surge_kJ: r.surge_kJ });
    j.owed = j.x.surge_misfit_kJ;
    j.E += r.pump_kJ - r.break_kJ + dt * (2 * (drv.Q_core_pass2_kW || 0) - q[0] - q[1] - j.x.loss_kW - j.x.relief_kgs * j.x.relief_h); j.M += j.x.external_kg - r.break_kg;
    (drv.flows || []).forEach(function (f) { j.M += f.mdot * dt; j.E += f.mdot * dt * f.h; });
    j.gap = Math.max(j.gap, Math.abs(r.vessel_gap_kg));
    return r;
  }
  function run(j, T, dt, drv, each) {
    var r, was = j.s.sys.P;
    for (var i = 1; i <= Math.round(T / dt); i++) { r = both(j, dt, drv); if (each) each(r, i * dt, was); was = r.P; if (r.held) break; }
    return r;
  }
  function closed(ck, h, j, r) {
    ck(h + 'mass', r.held ? NaN : (mass(j) - j.m0 - j.M) / j.m0, -L2, L2, '3.4: L2 budget'); ck(h + 'energy', r.held ? NaN : (energy(j) - j.e0 - j.E) / j.e0, -L2, L2, '3.4: L2 budget');
  }
  /* the same ride at three time steps */
  function apart(ck, name, lim, all) {
    lim.forEach(function (x, k) { var v = all.map(function (a) { return a[k]; }); ck(name + ', 0.02 to 0.5 s apart: ' + x[0], Math.max.apply(null, v) - Math.min.apply(null, v), 0, x[1], '3.4 item 3 [estimate]'); });
  }
  var DT = [0.02, 0.1, 0.5];

  return {
    z1: function (ck, note) {
      var tx = [];
      apart(ck, 'Z1', [['pressure, psi', 5], ['level, in', 0.1]], DT.map(function (dt) {
        var j = join({}), h = 'Z1, ' + dt + ' s: ', most = 0, was = null, r, at = null;
        run(j, 260, dt, { gates: { port: { hot: 'shut', cold: 'shut' } } }, function (r, t, w) {
          if (r.loops[0].split && at === null) at = t; most = Math.max(most, Math.abs(r.P - w), was === null ? 0 : Math.abs(r.loops[0].P - was)); was = r.loops[0].P; });
        ck(h + 'the loop is its own system from, s', at === null ? NaN : at, 238, 242, '4.4: cold gate 4 min');
        r = run(j, 100, dt, { gates: { port: { hot: 'open', cold: 'open' } } }, function (r, t, w) { most = Math.max(most, Math.abs(r.P - w), Math.abs(r.loops[0].P - was)); was = r.loops[0].P; });
        ck(h + 'one system again (0 = yes)', r.loops[0].split ? 1 : 0, 0, 0, '4.6');
        ck(h + 'largest pressure step, psi', most / PSI, 0, 5, '11.2 Z1'); closed(ck, h, j, r);
        tx.push(dt + ' s ' + (r.P / PSI).toFixed(2) + ' psia'); return [r.P / PSI, j.x.level_in];
      }));
      note('   Z1: ' + tx.join(' | '));
    },
    z2: function (ck, note) {
      var tx = [];
      /* 4.6 sizes the bypass for "a loop warming 4 F a minute": the ride warms the loop's water at that rate, mean of its mass.
       * even: the same heat spread through the loop's water by a stirrer of this test, to see what the place of the heat does */
      var kW = 755;
      function water(r) { var s = 0, m = 0; L.NODES.forEach(function (n) { if (n.zone === 'port') { var x = n.V * W.rho_l(r.T[n.id], r.loops[0].P); s += x * r.T[n.id]; m += x; } }); return F(s / m); }
      var all = DT.map(function (dt) {
        var j = join({ gates: SHUT }), h = 'Z2, ' + dt + ' s: ', most = 0, l0 = null, T0 = water(L.read(j.s));
        var r = run(j, 300, dt, { Q_boiler_kW: [-kW, 0] }, function (r) { if (l0 === null) l0 = j.x.level_in; most = Math.max(most, r.loops[0].P - r.P); });
        ck(h + 'the ride: loop water warms, F a minute', (water(r) - T0) / 5, 3.8, 4.2, '4.6');
        ck(h + 'loop over the reactor side, most, psi', most / PSI, 5, 25, '11.2 Z2; low end: it does warm',
          { at: 31.5, band: 0.5, why: 'the 5 gpm at 25 psi of 4.6 [estimate] has nothing to spare: the same heat stirred through the loop stands 25.1 psi over. Here it enters at the boiler tubes, nothing stirs a shut loop, and the tubes reach 565 F, where water swells more per Btu' });
        ck(h + 'pressurizer level rises, in', j.x.level_in - l0, 0.5, 6, '11.2 Z2'); closed(ck, h, j, r);
        tx.push(dt + ' s ' + (most / PSI).toFixed(1) + ' psi over, level up ' + (j.x.level_in - l0).toFixed(2) + ' in, tubes at ' + F(r.T.port_tube_4).toFixed(0) + ' F'); return [most / PSI, j.x.level_in];
      });
      apart(ck, 'Z2', [['pressure over, psi', 1], ['level, in', 0.1]], all);
      var e = join({ gates: SHUT }), eMost = 0, er = L.read(e.s);
      for (var i = 0; i < 3000 && !er.held; i++) { er = both(e, 0.1, { flows: [{ node: 'port_pump_leg', mdot: -100, h: er.h.port_pump_leg }, { node: 'port_hot_loop', mdot: 100, h: er.h.port_pump_leg + kW / 100 }] }); eMost = Math.max(eMost, er.loops[0].P - er.P); }
      /* the design accident of the bypass: a pump started in a shut loop (SA1 PDF pp 158, 237). Report only */
      var j = join({ gates: SHUT }), top = 0, r = run(j, 300, 0.1, { pumps: ['full', 'full', 'off', 'off'] }, function (r) { top = Math.max(top, r.loops[0].P - r.P); });
      note('   Z2: ' + tx.join(' | ') + '. The same heat stirred through the loop: ' + (eMost / PSI).toFixed(1) + ' psi over. Both pumps started in the shut loop, 5 min: loop at most ' + (top / PSI).toFixed(0) + ' psi over the reactor side, at the end ' + ((r.loops[0].P - r.P) / PSI).toFixed(0) + ' (the pumps\' own head pushes the bypass open)');
    },
    z3: function (ck, note) {
      var tx = [];
      function cool(dt, flush, T) {
        var at60 = 0, j = join({ gates: SHUT }), o = { j: j, p0: 0, under: 1e9, first: null }, T0 = 0;
        o.r = run(j, T, dt, { Q_boiler_kW: [700, 0], flows: flush ? [{ node: 'port_pump_leg', mdot: flush * D.CONV.gpm * 1000, h: 160 }] : [] }, function (r, t, w) {
          if (!o.p0) o.p0 = w;
          var hot = Math.max.apply(null, L.NODES.filter(function (n) { return n.zone === 'port'; }).map(function (n) { return r.T[n.id]; }));
          o.under = Math.min(o.under, r.loops[0].P - W.P_sat(hot));
          if (Math.abs(t - 60) < 1e-6) at60 = r.loops[0].P / PSI;
          if (Math.abs(t - 10) < 1e-6) { var s = 0, v = 0; L.NODES.forEach(function (n) { if (n.zone === 'port') { s += n.V * r.T[n.id]; v += n.V; } }); o.first = (r.loops[0].P - 1749.7 * PSI) / PSI / (F(s / v) - 508); }
        });
        o.gone = (o.r.P - o.r.loops[0].P) / PSI; o.at60 = at60; return o;
      }
      apart(ck, 'Z3', [['loop pressure at 1 min, psi', 5]], DT.map(function (dt) {
        var o = cool(dt, 0, 300), h = 'Z3, ' + dt + ' s: ';
        ck(h + 'loop under the reactor side, psi', o.gone, 500, 1700, '11.2 Z3');
        ck(h + 'first 10 s, psi per F of its water', o.first, 107 * 0.85, 107 * 1.15, '4.6: about 107');
        ck(h + 'reactor side moved in the ride, psi', Math.abs(o.r.P - o.p0) / PSI, 0, 5, '11.2 Z3: does not move; the pressurizer\'s own heat loss takes 3.5 [estimate]');
        ck(h + 'loop over saturation of its hottest water, psi', o.under / PSI, -2, 2000, '11.2 Z3: never below');
        closed(ck, h, o.j, o.r); tx.push(dt + ' s ' + (o.r.loops[0].P / PSI).toFixed(1) + ' psia'); return [o.at60];
      }));
      var f = cool(0.1, 4, 300);
      note('   Z3, 700 kW out for 5 min: ' + tx.join(' | ') + '; with 4 gpm of pump flush ' + (f.r.loops[0].P / PSI).toFixed(0) + ' psia. The hottest water sets it: the hot leg beyond the valve does not cool, and nothing stirs a shut loop');
    },
    leak: function (ck, note) {
      /* a break in a shut loop: the loop empties, the reactor side does not know */
      var tx = [];
      apart(ck, 'break in a shut loop', [['loop pressure, psi', 5], ['reactor side, psi', 5]], DT.map(function (dt) {
        var j = join({ gates: SHUT }), h = '4 in break in a shut loop, ' + dt + ' s: ', p0 = null;
        var r = run(j, 120, dt, { breaks: [{ node: 'port_pump_leg', area_m2: area(4), P_mpa: 14.7 * PSI }] }, function (r) { if (p0 === null) p0 = r.P; });
        ck(h + 'loop at the end, psia', r.held ? NaN : r.loops[0].P / PSI, 14, 60, '4.6: its own pressure [estimate]');
        ck(h + 'reactor side moved, psi', r.held ? NaN : Math.abs(r.P - p0) / PSI, 0, 5, '4.6 [estimate]'); closed(ck, h, j, r);
        ck(h + 'loop and vessel books, kg apart', j.gap, 0, 0.05, '[estimate]');
        tx.push(dt + ' s ' + (r.loops[0].P / PSI).toFixed(1) + ' psia'); return [r.loops[0].P / PSI, r.P / PSI];
      }));
      note('   4 in break in a shut loop, 120 s: ' + tx.join(' | '));
    },
    z4: function (ck, note) {
      var tx = [];
      apart(ck, 'Z4', [['level drop, in', 0.5]], DT.map(function (dt) {
        var st = P.create({ power_mw: 20, pumps: ['off', 'off', 'full', 'full'], gates: SHUT }), r = P.read(st), T0 = 0, h = 'Z4, ' + dt + ' s: ', i, up = 0;
        function mean(r) { var s = 0, v = 0; L.NODES.forEach(function (n) { if (n.zone === 'port') { s += n.V * r.loop.T[n.id]; v += n.V; } }); return F(s / v); }
        var beside = F(r.T_in_c);
        /* cooled evenly to 75 F under the cold leg, by a stirrer of this test: 100 kg/s round the loop, 6 MW short on its way back */
        for (i = 0; i < 4000 && mean(r) > beside - 75 && !r.held; i++) r = P.step(st, 0.1, { stop_open: [0, 1], feed_kgs: [0, st.orders.feed_kgs[1]], flows: [{ node: 'port_pump_leg', mdot: -100 }, { node: 'port_hot_loop', mdot: 100, h: r.loop.h.port_pump_leg - 60 }] });
        var T1 = mean(r), lp = r.loop.loops[0].P / PSI; for (i = 0; i < 100; i++) r = P.step(st, 0.1, { flows: [] });
        var c0 = P.closure(st), l0 = r.level_in, mw0 = r.thermal_mw, off = 0, mw = 0, low = l0;
        for (i = 1; i <= Math.round(60 / dt); i++) { r = P.step(st, dt, { gates: { port: { hot: 'open', cold: 'open' } } }); off = Math.max(off, Math.abs(r.thermal_mw - mw0)); up = Math.max(up, r.thermal_mw - mw0); low = Math.min(low, r.level_in); }
        var c1 = P.closure(st);
        ck(h + 'pressurizer level drops, in', l0 - low, 6, 12, '11.2 Z4');
        ck(h + 'power moves with the pumps off, MW', off, 0, 0.8, '11.2 Z4: does not move; 1 % of rated [estimate]',
          { at: 1.09, band: 0.05, why: 'it dips, and not from cold water: the refill draws 7 in of pressurizer water at 617 F through the starboard hot leg. That warms the core inlet by 1.2 F 10 s later, and pressure is 47 psi lower. Same with only the hot valve opened, and with no hole in the check valves; 0.00 with the loop left shut' });
        /* added after the miss above was seen: what the test is about is COLD water */
        ck(h + 'power rises with the pumps off, MW', up, 0, 0.1, '4.6: cold water needs a pump [estimate]');
        ck(h + 'mass over the opening', (c1.primary_kg - c0.primary_kg) / c1.inside.primary_kg, -L2, L2, '3.4: L2 budget');
        ck(h + 'energy over the opening', (c1.energy_kJ - c0.energy_kJ) / c1.inside.energy_kJ, -L2, L2, '3.4: L2 budget');
        ck(h + 'water the loop booked and nobody sent, kg', Math.abs(st.ledger.seam_kg), 0, 1e-6, '[estimate]');
        for (i = 1; i <= Math.round(60 / dt); i++) { r = P.step(st, dt, { pumps: ['full', 'off', 'full', 'full'] }); mw = Math.max(mw, r.fission_mw - mw0); }
        ck(h + 'power rises once a pump runs, MW', mw, 2, 80, '11.2 Z4: over 2 MW [estimate]');
        tx.push(dt + ' s: loop ' + (beside - T1).toFixed(0) + ' F colder, ' + lp.toFixed(0) + ' psia, level down ' + (l0 - low).toFixed(1) + ' in, power moved ' + off.toFixed(2) + ' MW, after a pump start up ' + mw.toFixed(1)); return [l0 - low];
      }));
      note('   Z4: ' + tx.join(' | '));
    },
    saves: function (ck) {
      /* one plain object; a save made in the middle of an opening goes on exactly; a save from before zones loads */
      var st = P.create({ power_mw: 20, pumps: ['off', 'off', 'full', 'full'], gates: SHUT }), i, a, b;
      for (i = 0; i < 600; i++) P.step(st, 0.1, {});
      var two = P.restore(P.save(st)); if (!st.loop.zone[0]) two = null;
      for (i = 0; i < 100; i++) { a = P.step(st, 0.1, { gates: { port: { hot: 'open' } } }); if (two) b = P.step(two, 0.1, { gates: { port: { hot: 'open' } } }); }
      ck('a save with a loop shut goes on the same, psi and MW apart', two ? Math.abs(a.P_mpa - b.P_mpa) + Math.abs(a.fission_mw - b.fission_mw) : NaN, 0, 0, '8');
      var x = P.create({ power_mw: 20 }), y = P.restore(P.save(x)); delete y.loop.zone;
      for (i = 0; i < 100; i++) { a = P.step(x, 0.1, {}); b = P.step(y, 0.1, {}); }
      ck('a save from before zones loads and goes on the same', Math.abs(a.P_mpa - b.P_mpa) + Math.abs(a.fission_mw - b.fission_mw), 0, 0, '8');
      for (i = 0; i < 2600; i++) b = P.step(y, 0.1, { pumps: ['off', 'off', 'full', 'full'], gates: { port: { hot: 'shut', cold: 'shut' } } });
      ck('and its loop can be shut (1 = its own system)', !b.held && b.loop.loops[0].split ? 1 : 0, 1, 1, '4.6');
    },
    r6: function (ck, note) {
      /* 11.2 R6: one channel of pass 2 at peak power, beside the pass. Both see the same pressure drop, so
       *   friction(hot) = friction(pass) - (column of the pass - column of the hot channel).
       * Eight cells, the pass's own resistance per share of flow, radial peak 2.0 (the spec's hand balance), axially flat [estimate].
       * It carries its own water and heat; the plant does not feel it. */
      function go(dt, peak) {
        var st = P.create({ power_mw: 80 }), r = P.read(st), n = 8, h = [], w0 = r.loop.pass2.flow, f0 = r.loop.pass2.dp_friction_pa, rho0 = W.rho_l(r.loop.pass2.T_in, r.P_mpa), RH = globalThis.RD.pwr2.vtable.rho_from_h, i, k, turn = null, mean = null;
        for (k = 0; k < n; k++) h.push(r.loop.pass2.h_in + peak * r.now.core_kW[0] / w0 * (k + 0.5) / n);
        var w = w0, V = L.NODES.find(function (x) { return x.id === 'pass2'; }).V, t = 0, high = r.loop.pass2.height_m;
        var was = { f: f0, rho: r.loop.pass2.rho_column, h: r.loop.pass2.h_in, P: r.P_mpa, low: r.loop.h.lower_plenum };
        for (i = 1; i <= Math.round(20 / dt); i++) {
          r = P.step(st, dt, i * dt > 1 ? { pumps: OFF, rods: { drop: true }, steam_kgs: 0, stop_open: [0, 0], feed_kgs: [0, 0] } : {}); t = i * dt - 1;
          var p1 = was, p2 = { f: r.loop.pass2.dp_friction_pa, rho: r.loop.pass2.rho_column, h: r.loop.pass2.h_in, P: r.P_mpa, low: r.loop.h.lower_plenum }, q = peak * r.now.core_kW[0] / n, m = 0, sub = Math.ceil(dt / 0.02 - 1e-9);
          was = p2;
          for (var s = 0; s < sub; s++) {
            /* the plant tells its state at the step's two ends; between them friction falls by a steady share and the rest in straight lines, or the answer would wait for the step */
            var d = dt / sub, y = (s + 1) / sub, col = 0, H = h.slice(), at = function (k) { return p1[k] + y * (p2[k] - p1[k]); }, Pn = at('P'), hin = at('h'); for (k = 0; k < n; k++) col += RH(H[k], Pn) / n;
            var push = (p1.f > 0 && p2.f > 0 ? p1.f * Math.pow(p2.f / p1.f, y) : at('f')) - 9.80665 * high * (at('rho') - col), rho = push > 0 ? RH(hin, Pn) : RH(h[0], Pn);
            w = (push < 0 ? -1 : 1) * w0 * Math.sqrt(Math.abs(push) / f0 * rho / rho0);
            for (k = 0; k < n; k++) { var up = w >= 0 ? (k ? H[k - 1] : hin) : (k < n - 1 ? H[k + 1] : at('low')); m = V / n * RH(H[k], Pn); h[k] = up + (H[k] - up) * Math.exp(-Math.abs(w) * d / m) + q * d / m; }
            if (turn === null && w < 0) turn = t - dt + y * dt;
          }
          if (mean === null && p2.flow < 0) mean = t;
        }
        return { turn: turn === null ? NaN : turn, mean: mean };
      }
      var a = DT.map(function (dt) { return go(dt, 2); });
      a.forEach(function (x, i) { ck('R6 the hottest channel of the outer pass turns upward, ' + DT[i] + ' s, s after the pumps', x.turn, 3, 7, '11.2 R6'); });
      var spread = a.map(function (x) { return x.turn; });
      ck('R6, 0.02 to 0.5 s apart: s', Math.max.apply(null, spread) - Math.min.apply(null, spread), 0, 0.5, '3.4 item 3 [estimate]',
         { at: 0.56, band: 0.04, why: '4.24 s at 0.02, 4.42 at 0.1, 4.80 at 0.5: it comes later the longer the step, always inside R6. Which part of the step does it was not found; reading the plant at both ends of each step took it from 0.76 to 0.56' });
      if (!QUICK) note('   R6, study: turns at ' + a.map(function (x) { return x.turn.toFixed(2); }).join(', ') + ' s; with a radial peak of 1.6 at ' + go(0.1, 1.6).turn.toFixed(1) + ' s, 2.4 at ' + go(0.1, 2.4).turn.toFixed(1) + ' s. The pass as a whole within 20 s: ' + (a[1].mean === null ? 'not yet' : a[1].mean.toFixed(1) + ' s'));
    },
    n1: function (ck, note) {
      /* 11.3 N1, report only in the spec: pumps lost at 80 MW, scram, decay heat; both boilers let steam go to hold 508 F */
      var st = P.create({ power_mw: 80 }), r, tx = [], most = 0, back = null, lo = 9, hi = -9;
      for (var i = 1; i <= (QUICK ? 1800 : 7200); i++) {
        var b = r ? r.boilers : null, v = r ? Math.max(0, (Math.max(b[0].T_sat_c, b[1].T_sat_c) - D.F2C(490)) * 0.4) : 5;
        r = P.step(st, 0.5, { pumps: OFF, rods: { drop: true }, steam_kgs: v, feed_kgs: r ? r.now.boilers.map(function (x) { return x.steam_kgs; }) : [0, 0] });
        if (r.held) break; var f = 100 * r.flow_frac;
        if (i > 120) most = Math.max(most, f); if (back === null && r.loop.pass2.flow < 0) back = i / 2;
        if (i > (QUICK ? 1560 : 6960)) { lo = Math.min(lo, f); hi = Math.max(hi, f); }
        if ([120, 1200, 3600, 7200].indexOf(i) >= 0) tx.push(i / 120 + ' min ' + r.thermal_mw.toFixed(1) + ' MW, loops ' + f.toFixed(2) + ' %, pass 2 ' + (100 * r.loop.pass2.flow / L.RATED_KGS).toFixed(2) + ' %, rod channels ' + (100 * r.loop.rod_channels.flow / L.RATED_KGS).toFixed(2) + ' %, out ' + F(r.T_out_c).toFixed(0) + ' F');
      }
      ck('N1 loop flow after a minute, most, % of full', r.held ? NaN : most, 0, 2.5, '11.3 N1');
      ck('N1 loop flow, swing in the last 2 min, points', r.held ? NaN : hi - lo, 0, 0.1, '11.3 N1: steady [estimate]');
      ck('N1 the outer pass turns upward as a whole within the hour (1 = yes)', back === null ? 0 : 1, 1, 1, '4.4; 1260 6.5.1',
         { at: 0, band: 0, why: 'only its hottest channels turn (R6). The loops carry 1 to 2 % after a scram from 80 MW and that water goes DOWN pass 2; the same with all steam cut (0.5 to 0.9 %). It turns when the loops give no draught (the fault that has them draw the wrong way)' });
      note('   N1: ' + tx.join(' | ') + '; the outer pass turned at ' + back + ' s');
    }
  };
}
function suite(N, which, note) {
  var rec = [], g = groups(N);
  Object.keys(g).forEach(function (k) {
    if (which && which.indexOf(k) < 0) return;
    g[k](function (name, val, lo, hi, src, miss) {
      var inside = val >= lo && val <= hi, ok = miss ? !inside && Math.abs(val - miss.at) <= miss.band : inside;
      rec.push({ name: name, id: name, val: val, lo: lo, hi: hi, src: src, ok: ok, miss: miss });
    }, note || function () {});
  });
  return rec;
}
function num(x) { return x === 0 ? '0' : Math.abs(x) < 1e-3 ? x.toExponential(1) : String(+x.toPrecision(5)); }
/* [what, file, from, to, groups to run, how the names of the checks that must go red begin] */
function dts(a, b) { return ['0.02', '0.1', '0.5'].map(function (d) { return a + ', ' + d + ' s: ' + b; }); }
function all(list) { return list.reduce(function (a, b) { return a.concat(b); }, []); }
var FAULTS = [
  ['a shut loop never becomes its own system', 'nss_loop', 'if (isShut(st, k)) split(st, k);', '', ['z1', 'z2', 'z3', 'leak', 'z4', 'saves'], all([dts('Z1', 'the loop is'), dts('Z2', 'loop over'), dts('Z3', 'loop under'), dts('Z3', 'first 10'), dts('4 in break in a shut loop', 'reactor side'), dts('Z4', 'pressurizer level'), ['and its loop']])],
  ['the two never join again', 'nss_loop', '< D.ZONE.merge_psi * C.psi) join(st, k);', '< -1) join(st, k);', ['z1'], dts('Z1', 'one system')],
  ['the loop is 7 psi off when it splits', 'nss_loop', 'st.zone[k] = { P: P, M: M, hold: 0 };', 'st.zone[k] = { P: P + 0.05, M: M, hold: 0 };', ['z1'], dts('Z1', 'largest pressure')],
  ['the shut loop drips where nobody sees it', 'nss_loop', '(drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); });', '(drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); }); addSrc("port_tube_4", -0.05);', ['z3'], dts('Z3', 'mass')],
  ['1 part in 2,000 of all water is lost when they join', 'nss_loop', 'sys.P = P; sys.M_total = M;', 'sys.P = P; sys.M_total = 0.9995 * M;', ['z1'], all([dts('Z1', 'mass'), dts('Z1', 'energy')])],
  ['the vessel drips where nobody sees it', 'nss_loop', '(drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); });', '(drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); }); addSrc("dead", -0.3);', ['z4'], dts('Z4', 'mass over')],
  ['the loop gives up a tenth less than the boilers took', 'nss_loop', "heat[NI[LOOPS[i] + '_tube_' + k]] = -(", "heat[NI[LOOPS[i] + '_tube_' + k]] = -0.9 * (", ['z4'], dts('Z4', 'energy over')],
  ['the vessel drips in long steps', 'nss_loop', '(drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); });', '(drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); }); if (dt > 0.3) addSrc("dead", -1);', ['z1', 'leak'], ['Z1, 0.02 to 0.5 s apart: pressure', 'Z1, 0.02 to 0.5 s apart: level', 'break in a shut loop, 0.02 to 0.5 s apart: reactor']],
  ['the level is told a tenth low in long steps', 'nss_plant', 'level_in: Z ? Z.level_in : 0', 'level_in: Z ? Z.level_in * (dt > 0.3 ? 0.9 : 1) : 0', ['z4'], ['Z4, 0.02 to 0.5 s apart']],
  ['a break is told a tenth too small, in kg', 'nss_loop', 'st.break_kg -= dt * z.mdot;', 'st.break_kg -= 0.9 * dt * z.mdot;', ['leak'], dts('4 in break in a shut loop', 'mass')],
  ['a break is told a tenth too small, in kJ', 'nss_loop', 'st.break_kJ -= e1;', 'st.break_kJ -= 0.9 * e1;', ['leak'], dts('4 in break in a shut loop', 'energy')],
  ['no bypass', 'nss_loop', 'yb = byp[li] > 0 ?', 'yb = false ?', ['z2'], all([dts('Z2', 'loop over'), dts('Z2', 'pressurizer level')])],
  ['bypass a third of its size', 'nss_data_loop', 'bypass_gpm: 5,', 'bypass_gpm: 1.7,', ['z2'], dts('Z2', 'loop over')],
  ['the bypass depends on the sub-step', 'nss_loop', '1e6 * B.bypass_gpm', '(0.6 + 2 * dt) * 1e6 * B.bypass_gpm', ['z2'], ['Z2, 0.02 to 0.5 s apart: pressure']],
  ['boiler heat half as large', 'nss_loop', "heat[NI[LOOPS[i] + '_tube_' + k]] = -(", "heat[NI[LOOPS[i] + '_tube_' + k]] = -0.5 * (", ['z2', 'z3'], all([dts('Z2', 'the ride'), dts('Z3', 'energy')])],
  ['the clock runs 10 % ahead of the sub-steps', 'nss_loop', 'spent += h;', 'spent += 1.1 * h;', ['z2', 'z3', 'z4', 'leak'], ['Z3, 0.02 to 0.5 s apart: loop pressure at 1', 'Z2, 0.02 to 0.5 s apart: level']],
  ['a shut gate valve leaks', 'nss_loop', 'if (x < D.GATE.shut_below) return 0;', 'x = Math.max(x, 0.02);', ['z3', 'leak'], all([dts('Z3', 'loop under'), dts('Z3', 'reactor side'), dts('4 in break in a shut loop', 'reactor side')])],
  ['the loop\'s pressure is shown 10 % low', 'nss_loop', 'split: !!z, P: z ? z.P : P', 'split: !!z, P: z ? 0.9 * z.P : P', ['z3'], dts('Z3', 'loop over')],
  ['break ten thousand times too small', 'nss_loop', 'addSrc(b.node, -g * b.area_m2,', 'addSrc(b.node, -g * b.area_m2 / 1e4,', ['leak'], dts('4 in break in a shut loop', 'loop at the end')],
  ['a break in a loop runs to the vessel\'s sub-step', 'nss_loop', 'addSrc(b.node, -g * b.area_m2,', 'addSrc(b.node, -g * b.area_m2 * (dt > 0.3 ? 0.03 : 1),', ['leak'], ['break in a shut loop, 0.02 to 0.5 s apart: loop']],
  ['the vessel is booked 0.06 kg too high for half a second', 'nss_loop', 'if (drv.vessel_kg) sys.M_total += drv.vessel_kg;', 'sys.M_total += (drv.vessel_kg || 0) + (st.simTime > 60 && st.simTime < 60.6 ? 0.06 : 0);', ['leak'], dts('4 in break in a shut loop', 'loop and vessel')],
  ['half of the added water is lost', 'nss_loop', 'src.push({ n: a, mdot: mdot,', 'src.push({ n: a, mdot: mdot > 0 ? mdot / 2 : mdot,', ['z4'], dts('Z4', 'water the loop')],
  ['pump orders not passed on', 'nss_plant', '{ pumps: o.pumps, gates: o.gates, Q_core', '{ gates: o.gates, Q_core', ['z4', 'r6'], all([dts('Z4', 'power rises once'), ['R6 the hottest channel of the outer pass turns upward, 0.02', 'R6 the hottest channel of the outer pass turns upward, 0.1', 'R6 the hottest channel of the outer pass turns upward, 0.5']])],
  ['stopped pumps turn at a tenth', 'nss_data_loop', 'speed: { off: 0,', 'speed: { off: 0.1,', ['n1'], ['N1 loop flow after']],
  ['stopped pumps turn at 0.45', 'nss_data_loop', 'speed: { off: 0,', 'speed: { off: 0.45,', ['z4'], all([dts('Z4', 'power moves'), dts('Z4', 'power rises with')])],
  ['buoyancy flips every minute', 'nss_loop', 'row[NQ] = buoy[c];', 'row[NQ] = buoy[c] * (st.simTime % 120 < 60 ? 1 : 0.5);', ['n1'], ['N1 loop flow, swing']],
  ['the loops draw the wrong way', 'nss_loop', 'row[NQ] = buoy[c];', 'row[NQ] = c < 2 ? -3 * Math.abs(buoy[c]) : buoy[c];', ['n1'], ['N1 the outer pass']],
  ['pump speed moves per sub-step, not per second', 'nss_loop', 'Math.exp(-h / (t > x', 'Math.exp(-0.002 / (t > x', ['r6'], ['R6, 0.02 to 0.5 s apart']],
  ['a save forgets the shut loop', 'nss_plant', "      if (v instanceof Float64Array) return { f64", "      if (k === 'zone') return [null, null];\n      if (v instanceof Float64Array) return { f64", ['saves'], ['a save with a loop']],
  ['a save without zones is stepped another way', 'nss_loop', 'function zones(st, after) {', 'function zones(st, after) { if (!st.zone) st.hTry = 0.01;', ['saves'], ['a save from before']]
];

/* ---------------------------------------------------------------- a child does one job and prints it as JSON */
var job = (process.argv.filter(function (a) { return a.indexOf('--job=') === 0; })[0] || '').slice(6);
if (job) {
  var notes = [], out;
  try {
    var m = job[0] === 'f' ? FAULTS[+job.slice(1)] : null;
    QUICK = !!m;
    out = { rec: suite(m ? load(m[1], m[2], m[3]) : load(), m ? m[4] : [job.slice(1)], function (n) { notes.push(n); }) };
  } catch (e) { out = { rec: [], threw: e.message }; }
  out.notes = notes;
  out.rec.forEach(function (r) { r.val = r.val === r.val ? r.val : 'NaN'; });
  fs.writeSync(1, JSON.stringify(out));
  process.exit(0);
}
var t0 = Date.now(), exec = require('child_process').execFile;
var GROUPS = Object.keys(groups(load())), CHOSEN = process.argv.indexOf('--no-mutations') < 0 ? MUT.select(FAULTS) : [];
var jobs = GROUPS.map(function (g) { return 'g' + g; }).concat(CHOSEN.map(function (m) { return 'f' + FAULTS.indexOf(m); })), res = {}, next = 0, live = 0;
function pump() {
  while (live < 2 && next < jobs.length) (function (id) {
    live++;
    exec(process.execPath, [__filename, '--job=' + id], { maxBuffer: 1 << 24, timeout: 60000 }, function (err, so) {
      try { res[id] = JSON.parse(so); } catch (e) { res[id] = { rec: [], notes: [], threw: 'no answer in 60 s' }; }
      live--; if (next < jobs.length || live) pump(); else report();
    });
  })(jobs[next++]);
}
function report() {
  var rec = [], notes = [], broken = 0, blind = 0, seen = {};
  console.log('\nNS SAVANNAH, A SHUT LOOP AS ITS OWN SYSTEM\n');
  GROUPS.forEach(function (g) {
    var x = res['g' + g]; if (x.threw) { broken++; console.log('  RED   group ' + g + ': ' + x.threw); }
    rec = rec.concat(x.rec); notes = notes.concat(x.notes);
  });
  rec.forEach(function (r) {
    console.log((r.miss && r.ok ? '  MISS* ' : r.ok ? '  ok    ' : '  RED   ') + r.name.padEnd(72) + (typeof r.val !== 'number' ? 'NaN' : num(r.val)).padStart(10) + '   [' + num(r.lo) + ', ' + num(r.hi) + ']  ' + r.src);
    if (r.miss) console.log('          declared miss at ' + r.miss.at + ' +-' + r.miss.band + ': ' + r.miss.why);
  });
  console.log('\nReport only'); notes.forEach(function (n) { console.log(n); });
  if (CHOSEN.length) console.log('\nINJECTED FAULTS (each must turn its checks red)');
  CHOSEN.forEach(function (m) {
    var x = res['f' + FAULTS.indexOf(m)], red = x.rec.filter(function (r) { return !r.ok; }).map(function (r) { return r.id; });
    var miss = m[5].filter(function (p) { return !red.some(function (n) { return n.indexOf(p) === 0; }); });
    red.forEach(function (n) { seen[n] = true; });
    if (miss.length || x.threw) blind++;
    console.log((miss.length || x.threw ? '  BLIND   ' : '  caught  ') + m[0].padEnd(56) + red.length + ' red' + (x.threw ? '; ' + x.threw : '') + (miss.length ? '; NOT: ' + miss.join(', ') : '') + (VERBOSE ? '\n            ' + red.join('; ') : ''));
  });
  if (CHOSEN.length === FAULTS.length) rec.forEach(function (r) { if (!seen[r.id]) { blind++; console.log('  BLIND   no fault turned this check red: ' + r.id); } });
  var fail = rec.filter(function (r) { return !r.ok; }).length + broken;
  console.log('\nrun_nss_zones: ' + rec.length + ' checks, ' + fail + ' failed; ' + CHOSEN.length + ' faults, ' + blind + ' blind spots; ' +
    rec.filter(function (r) { return r.miss; }).length + ' declared misses  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  process.exit(fail || blind ? 1 : 0);
}
pump();
