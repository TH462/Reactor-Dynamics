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
 * Groups and faults run as separate processes, three at a time.
 * Run: node test/run_nss_loop.js [--no-mutations] [--verbose] */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var SRC = {};
['nss_data_loop', 'nss_core', 'nss_loop', 'nss_data_pressurizer', 'nss_pressurizer'].forEach(function (f) {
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

var QUICK = false;      /* a fault needs one break and 120 s to show */
function groups(N) {
  var L = N.loop, D = N.data.loop, F = D.C2F, C = D.F2C;
  var PZ = N.pressurizer;
  function nodeMass(s) { return s.sys.nodes.reduce(function (a, n) { return a + n.V * globalThis.RD.pwr2.vtable.rho_from_h(n.h, s.sys.P); }, 0); }
  function ride(s, dt, n, drv) { var r; for (var i = 0; i < n; i++) r = L.step(s, dt, typeof drv === 'function' ? drv(i * dt, r) : drv); return r; }
  function flowPct(pumps, T_F) { var s = L.create({ pumps: pumps, T_avg_c: C(T_F) }); return ride(s, 0.5, 80, { pumps: pumps }); }
  /* a crude pressurizer for the long rides only: 1,600 ft3 so that swell does not reach the top of the water table */
  var P0 = D.psig(1735), SOFT = function (P) { return 760 * (43 - 26 * P0 / P); };

  function area(d) { return Math.PI / 4 * Math.pow(d * 0.0254, 2); }
  /* loop and pressurizer joined as the assembler does it: spray owed in kg, vessel_kg the vessel's outside dealings */
  function join() {
    var pz = PZ.create({ T_hot_c: C(520.3) });
    return { pz: pz, x: null, s: L.create(merge(AT80, { extraMass: PZ.seat(pz), surge_node: PZ.SURGE_NODE })) };
  }
  function both(j, dt, drv, pd) {
    var x = j.x, owed = x ? (x.spray_kg !== undefined ? x.spray_kg : x.spray_kgs * x.dt) : 0;
    var r = L.step(j.s, dt, merge(drv, { surge_h: j.pz.h_line, vessel_kg: x ? x.external_kg : 0, surge_owed_kJ: j.owed || 0, flows: owed ? [{ node: PZ.SPRAY_NODE, mdot: -owed / dt }] : [] }));
    if (r.held) return r;
    j.x = PZ.step(j.pz, dt, merge(pd, { P: r.P, h_hot: r.h[PZ.SURGE_NODE], h_cold: r.h.stbd_cold_reactor, flow_frac: r.flow_frac, surge_kJ: r.surge_kJ }));
    j.x.dt = dt;
    /* what crossed the outside of both, counted here and not by the loop's ledger, which would hide a heat it dropped */
    j.outside = (j.outside || 0) + r.pump_kJ - r.break_kJ - r.pass2.kept_kJ - r.pass3.kept_kJ +
      dt * (drv.Q_core_pass2_kW + drv.Q_core_pass3_kW - drv.Q_boiler_kW[0] - drv.Q_boiler_kW[1] + j.x.heater_kW - j.x.loss_kW - j.x.relief_kgs * j.x.relief_h);
    j.owed = j.x.surge_misfit_kJ;
    j.most = Math.max(j.most || 0, Math.abs(j.owed));
    return r;
  }
  /* one break for 300 s: scram at 1 s, then 2.4 MW a pass. pz: with the real pressurizer */
  function blow(node, d, dt, inj, pz, at, whole) {
    var j = pz ? join() : { s: L.create(AT80) }, s = j.s, a = L.read(s), pz0 = pz ? PZ.energy(j.pz) : 0, o = { owed: 0, up: 0, left: 0, gap: 0, way: 0, books: 0, low: 1e9 }, sat = false, r, t;
    for (var i = 1; i <= Math.round((QUICK && !whole ? 120 : 300) / dt); i++) {
      t = i * dt; var q = t <= 1.5 ? 40000 : 2400, drv = {
        pumps: t <= 1 ? ON : OFF, Q_core_pass2_kW: q, Q_core_pass3_kW: q, Q_boiler_kW: t <= 1.5 ? [40300, 40300] : [0, 0],
        breaks: [{ node: node, area_m2: area(d), P_mpa: 14.7 * PSI }], flows: inj && t > 8 ? [{ node: at || 'upper_plenum', mdot: inj, h: 160 }] : [] };
      r = pz ? both(j, dt, drv, {}) : L.step(s, dt, drv);
      if (sat) o.up = Math.max(o.up, r.up_max_mpa / PSI, r.dP / PSI); else sat = s.sys.nodes.some(function (n) { return W.quality(n.h, r.P) > 0; });
      var miss = r.energy_kJ - a.energy_kJ - s.ledger.energy_kJ;
      o.way = Math.max(o.way, Math.abs(miss) / a.energy_kJ); o.books = Math.max(o.books, Math.abs(miss - s.eDebt.reduce(function (x, y) { return x + y; }, 0))); o.low = Math.min(o.low, r.P / PSI);
      o.owed = Math.max(o.owed, r.debt_max); o.gap = Math.max(o.gap, Math.abs(r.vessel_gap_kg));
      if (r.held) { o.left = 100 * r.mass_kg / a.mass_kg; break; }
    }
    o.clos = Math.abs(r.energy_kJ - a.energy_kJ - s.ledger.energy_kJ) / a.energy_kJ;
    o.held = r.held ? 1 : 0; o.wait = Math.abs(r.owed_kJ) / 1000;
    if (pz) o.both = Math.abs(r.energy_kJ - a.energy_kJ + PZ.energy(j.pz) - pz0 - j.outside + j.owed) / (a.energy_kJ + pz0);
    o.text = d + ' in ' + node.replace('_reactor', '').replace('_', ' ') + (inj ? ' +' + inj + ' kg/s' : '') + ': ' + (r.held ? 'HELD at ' + t.toFixed(1) + ' s, ' : '') + (r.P / PSI).toFixed(0) + ' psia, ' + (100 * r.mass_kg / a.mass_kg).toFixed(1) + ' %' + (pz ? ', most heat owed ' + (j.most / 1000).toFixed(0) + ' MJ' : '');
    return o;
  }
  function blows(ck, note, dt, pz) {
    var list = [['port_cold_reactor', 3], ['port_cold_reactor', 4], ['stbd_hot_reactor', 3], ['stbd_hot_reactor', 4]].concat(pz ? [['port_cold_reactor', 12.56]] : []), w = { left: 0, owed: 0, up: 0, clos: 0, gap: 0, both: 0, way: 0, books: 0, wait: 0 }, tx = [];
    if (QUICK) list = [list[pz ? 4 : 3]];
    else if (!pz) list.push(['port_cold_reactor', 4, 20]);
    list.forEach(function (c) { var o = blow(c[0], c[1], dt, c[2], pz); for (var k in w) w[k] = Math.max(w[k], o[k] || 0); tx.push(o.text); });
    var h = (pz ? 'breaks with pressurizer, ' : '3 and 4 in breaks, ') + dt + ' s: ';
    ck(h + 'most water left at a hold, %', w.left, 0, 1, '3.4; ruled 1 %');
    ck(h + 'most a node owes, share of its mass', w.owed, 0, 1e-2, '[estimate]');
    ck(h + 'largest upward jump, psi', w.up, 0, 50, '11.2 B1');
    ck(h + 'energy closure, loop', w.clos, 0, L2_BUDGET, '3.4');
    ck(h + 'worst energy closure on the way', w.way, 0, L2_BUDGET, '3.4');
    ck(h + 'energy missing that no node owes, worst, kJ', w.books, 0, 5, '[estimate]: the waiting cold is 5,000');
    if (pz) ck(h + 'surge heat still waiting at the end, MJ', w.wait, 0, 1, '[estimate]');
    if (pz) ck(h + 'energy, both together', w.both, 0, L2_BUDGET, '3.4');
    if (pz) ck(h + 'loop and vessel books, kg apart', w.gap, 0, 0.05, '[estimate]');
    note('   ' + dt + ' s' + (pz ? ', pressurizer' : '') + ', at 300 s: ' + tx.join(' | '));
  }
  function joined(ck, note, what, T, pd, boiler) {
    var P = [], tx = [];
    if (QUICK) T = 10;
    [0.02, 0.1, 0.5].forEach(function (dt) {
      var j = join(), e0 = L.read(j.s).energy_kJ + PZ.energy(j.pz), m0 = nodeMass(j.s) + j.pz.m_pzr, E = 0, M = 0, r, owed = 0, gap = 0, sk = 0, l0 = 27;
      for (var i = 1; i <= Math.round(T / dt); i++) {
        var qb = boiler ? boiler(i * dt) : 40300;
        r = both(j, dt, merge(AT80, { Q_boiler_kW: [qb, qb] }), pd);
        if (r.held) break;
        var x = j.x; owed = Math.max(owed, r.debt_max); gap = Math.max(gap, Math.abs(r.vessel_gap_kg)); sk = Math.max(sk, Math.abs(r.surge_kg - x.surge_kgs * dt));
        E += dt * (80600 - 2 * qb + x.heater_kW - x.loss_kW - x.relief_kgs * x.relief_h); M += x.external_kg;
      }
      /* spray leaves the loop one step after the vessel has it */
      var late = j.x && j.x.spray_kgs * dt || 0, h = 'pressurizer, ' + what + ', ' + dt + ' s: ';
      ck(h + 'energy, both together', r.held ? NaN : (L.read(j.s).energy_kJ + PZ.energy(j.pz) - e0 - E - late * r.h.stbd_cold_reactor) / e0, -L2_BUDGET, L2_BUDGET, '3.4');
      ck(h + 'mass, both together', r.held ? NaN : (nodeMass(j.s) + j.pz.m_pzr - m0 - late) / m0, -L2_BUDGET, L2_BUDGET, '3.4');
      ck(h + 'most a node owes', r.held ? NaN : owed, 0, 1e-2, '[estimate]');
      ck(h + 'surge, loop against vessel, kg', r.held ? NaN : Math.max(sk, gap), 0, 0.05, '[estimate]');
      P.push(r.P / PSI); tx.push(dt + ' s ' + (r.P / PSI).toFixed(1) + ' psia, ' + (j.x ? j.x.level_in.toFixed(1) : '-') + ' in');
    });
    ck('pressurizer, ' + what + ': pressure, 0.02 to 0.5 s, psi apart', Math.max.apply(null, P) - Math.min.apply(null, P), 0, 5, '3.4 item 3 [estimate]');
    note('   ' + what + ' after ' + T + ' s: ' + tx.join(' | '));
  }

  /* pumps tripped, power held 2 h, boilers at 11 % of full UA (4.6) to 500 F steam side: 23.2 kW/K a cell.
   * from: the power whose temperatures the ride starts with; 0 = its own */
  function calm(Q, from) {
    var q0 = from || Q, s = L.create({ extraMass: SOFT, Q_core_pass2_kW: q0 / 2, Q_core_pass3_kW: q0 / 2 }), r = L.read(s), Ts = C(500), o = { lo: 9, hi: -9, boil: null };
    for (var i = 1; i <= 14400 && !r.held; i++) {
      var qb = L.LOOPS.map(function (P) { return [1, 2, 3, 4, 5, 6, 7, 8].map(function (k) { return 23.2 * (r.T[P + '_tube_' + k] - Ts); }); });
      r = L.step(s, 0.5, { pumps: OFF, Q_core_pass2_kW: Q / 2, Q_core_pass3_kW: Q / 2, Q_boiler_kW: qb });
      if (o.boil === null && Math.max(W.quality(r.h.pass2, r.P), W.quality(r.h.pass3, r.P)) > 0) o.boil = i / 120;
      if (i > 12960) { o.lo = Math.min(o.lo, 100 * r.flow_frac); o.hi = Math.max(o.hi, 100 * r.flow_frac); }
    }
    o.flow = 100 * r.flow_frac; o.up = F(r.T.upper_plenum); o.held = r.held ? i / 120 : 0;
    o.text = Q / 1000 + ' MW: ' + o.flow.toFixed(2) + ' %, ' + (o.boil === null ? 'no boiling' : 'boils at ' + o.boil.toFixed(0) + ' min') + ', upper plenum ' + o.up.toFixed(0) + ' F' + (r.held ? ', HELD at ' + o.held.toFixed(0) + ' min, ' + (r.P / PSI).toFixed(0) + ' psia' : '');
    return o;
  }
  function still(ck, note, from) {
    var h = 'N1 from ' + (from ? '80 MW' : 'its own power') + ', ', a = calm(800, from), b = calm(2000, from), c = calm(4000, from);
    /* 4 MW is reported, not pinned: two stable forms, about 1.4 % or 0.34 to 0.58 % with the plant heating up, and 1 % of power decides which */
    ck(h + '0.8 MW, % of full', a.flow, 0.18, 0.38, '11 N1; pinned');
    ck(h + 'most of the three, % of full', Math.max(a.flow, b.flow, c.flow), 0, 2.5, '11 N1');
    if (from) note('   ' + h + '2 h: ' + [a, b, c].map(function (x) { return x.text; }).join(' | '));
    else {
      ck('natural circulation at 2 MW, % of full', b.held ? NaN : b.hi, 0.9, 1.6, '4.4, hand balance',
         { at: 0.31, band: 0.1, why: 'AND A FUEL PASS BOILS AT ABOUT 23 MIN, the upper plenum is near 630 F at 2 h and still rising. The path inside the vessel is sourced (1260 PDF p 79; UFSAR Rev V PDF p 127): up pass 2, through the orifices, down the rod channels. The hand balance leaves out that this heat enters high in the upper plenum, above the boilers, where it gives the loops no draught. There are two stable forms; with the k_total steel 2 MW ends in either (0.4 or 1.1 %), and 1 % of power decides which' });
      ck('natural circulation at 2 MW: a fuel pass boils at, min', b.boil === null ? NaN : b.boil, 20, 27, 'pinned, with the miss above');
      ck('natural circulation at 2 MW: upper plenum at 2 h, F', b.up, 620, 640, 'pinned, with the miss above');
      ck('natural circulation, swing in the last 12 min, points', b.hi - b.lo, 0, 0.1, '[estimate]');
      note('   ' + h + '2 h: ' + [a, b, c].map(function (x) { return x.text; }).join(' | ') + '. The hold is the top of the water table (2,611 psia): the boilers take 3.2 of 4 MW and this crude pressurizer has no relief valve');
    }
  }

  return {
    breaks: function (ck, note) { blows(ck, note, 0.02); },
    refill: function (ck, note) {
      /* the whole 300 s also under a fault: the holds come late */
      var rows = [[20, 'stbd_cold_reactor'], [40, 'stbd_cold_reactor'], [80, 'stbd_cold_reactor'], [20, 'shield_1'], [40, 'upper_plenum'], [80, 'upper_plenum']].map(function (x) {
        var o = blow('stbd_hot_reactor', 12.56, 0.02, x[0], false, x[1], true); o.text = x[0] + ' kg/s into ' + x[1] + ': ' + o.text.split(': ')[1]; return o;
      });
      ck('12.56 in hot leg break refilled at 20 to 80 kg/s: rides that hold, of 6', rows.reduce(function (n, o) { return n + o.held; }, 0), 0, 0, '3.4; ruled 1 %',
         { at: 1, band: 1, why: 'cold water condenses steam near 15 psia and a node is swept or out of balance at the shortest sub-step; 5 of 6 held until the solver learned the slope for falling pressure. Which rides hold moves with small changes. No ride with the plant\'s own water alone holds' });
      ck('12.56 in hot leg break refilled: lowest pressure, psia', rows.reduce(function (n, o) { return Math.min(n, o.low); }, 1e9), 14.7, 200, 'the containment is at 14.7',
         { at: 4.7, band: 2, why: 'a break lets water out and nothing back in: no air or steam returns, so condensing pulls the plant under the containment' });
      note('   12.56 in hot leg break refilled, 0.02 s: ' + rows.map(function (o) { return o.text; }).join(' | '));
    },
    waiting: function (ck) {
      /* cold that waits: what leaves carries it, never colder than it came, and it is gone in a few times 0.02 s */
      function out(perKg, coldest, before) {
        var s = L.create({ extraMass: SOFT }), k = L.NODES.findIndex(function (n) { return n.id === 'port_hot_reactor'; }), n = s.sys.nodes[k];
        if (before) { s.coldest[k] = before; L.step(s, 1e-4, {}); coldest = Math.min(coldest, s.coldest[k]); }
        s.unmixed[k] = perKg * n.V * globalThis.RD.pwr2.vtable.rho_from_h(n.h, s.sys.P); s.coldest[k] = coldest;
        var h = n.h, r = L.step(s, 1e-4, { breaks: [{ node: 'port_hot_reactor', area_m2: area(4), P_mpa: 0.1 }] });
        return [r.break_kJ / (r.break_kgs * 1e-4), h];
      }
      var x = out(-100, 100); ck('waiting cold leaves with the water, kJ/kg', x[1] - x[0], 98, 102, 'conservation');
      x = out(-5000, 500); ck('water with waiting cold leaves no colder than it came, kJ/kg', x[0], 498, 502, 'conservation');
      /* once the cold is gone its mark goes too: water at 160 that has mixed must not let later water at 500 leave colder than 500 */
      x = out(-5000, 500, 160); ck('a cold mark is wiped when its water has mixed, kJ/kg', x[0], 498, 502, 'conservation');
      var s = L.create({ extraMass: SOFT }), k = L.NODES.findIndex(function (n) { return n.id === 'dead'; }), r;
      s.unmixed[k] = -1000; s.coldest[k] = 500; ride(s, 0.02, 3, {});
      ck('waiting cold left after 0.06 s, share', s.unmixed[k] / -1000, 0, 0.1, '4: some tens of ms [estimate]');
      /* water from outside into a dry node */
      var h = L.read(L.create({})).h; h.dead = 3000; s = L.create({ h: h, extraMass: SOFT }); L.step(s, 0.001, { flows: [{ node: 'dead', mdot: 10, h: 160 }] });
      var alone = L.create({ h: h, extraMass: SOFT }); L.step(alone, 0.001, {});        /* the plenum breathes into it as well */
      ck('cold water from outside into steam waits too, share of its cold', (s.unmixed[k] - alone.unmixed[k]) / (-0.01 * 2840), 0.3, 1, 'same rule');
      /* mass lost through a break against area times choked flux at the start */
      s = L.create({ extraMass: SOFT }); r = L.read(s); var G = globalThis.RD.pwr2.break_.chokedFlux(r.h.port_cold_reactor, s.sys.P, 0.1, false), m0 = r.mass_kg;
      r = L.step(s, 0.001, { breaks: [{ node: 'port_cold_reactor', area_m2: area(4), P_mpa: 0.1 }] });
      ck('break flow against area times choked flux', (m0 - r.mass_kg) / (0.001 * area(4) * G), 0.98, 1.02, '3.4 item 2');
    },
    steel: function (ck) {
      /* 4.5 against a slab worked out here from the spec's own sizes: 80 thin layers, bare film, 36 F hotter than its water at the start.
       * Heat given back, engine over slab. Limits [estimate], set after a first look: six wall layers gave 0.69 at 10 s and failed them. */
      var cp = 0.13 * 4.1868, parts = {
        /* area m2, thickness m, k, rho, film W/m2K, water */
        shields: [1.70 / (2 / 3 * 0.0254), 2 / 3 * 0.0254, 18, 7900, 5300],
        vessel_wall: [28000 * 1.899101 * 0.549 / cp / 7850 / 0.1651, 0.1651, 45, 7850, 5300],
        vessel_wall_upper: [28000 * 1.899101 * 0.296 / cp / 7850 / 0.1651, 0.1651, 45, 7850, 1350],
        vessel_head: [28000 * 1.899101 * 0.155 / cp / 7850 / 0.1524, 0.1524, 45, 7850, 1350],
        internals_upper: [1600 * 1.899101 / cp / 7900 / 0.0127, 0.0127, 18, 7900, 1350],
        /* both loops: a third of 1,935 Btu/F and two pumps, 1 3/8 in */
        pump_leg: [2 * 3245 * 1.899101 / cp / 7900 / 0.034925, 0.034925, 18, 7900, 34000]
      };
      function heat(list) { return list.reduce(function (a, x) { return a + x.w.C * x.w.T.reduce(function (b, t) { return b + t; }, 0); }, 0); }
      function cap(list) { return list.reduce(function (a, x) { return a + x.w.C * x.w.n; }, 0) / 1.899101; }
      var all = L.create({}).steel, vessel = all.filter(function (x) { return /^vessel/.test(x.part); });
      ck('steel in all, Btu/F', cap(all), 47700 * 0.99, 47700 * 1.01, '4.5, less 7,000 on the steam side');
      ck('vessel steel on the upper plenum, %', 100 * cap(vessel.filter(function (x) { return L.NODES[x.n].id === 'upper_plenum'; })) / cap(vessel), 44.6, 45.6, 'by height: pass 1 ends at 14.7 ft');
      Object.keys(parts).forEach(function (p) {
        var s = L.create({ extraMass: SOFT }), g = parts[p], n = 80, dx = g[1] / n, T = [], Q = 0, dt = 0.1, w, i, j;
        s.steel = s.steel.filter(function (x) { return x.part === p; });
        s.steel.forEach(function (x) { for (var a = 0; a < x.w.n; a++) x.w.T[a] += 20; });
        var e0 = heat(s.steel), T0 = L.read(s).T.shield_1 + 20, K = 1 / (1 / g[4] + dx / 2 / g[2]);
        for (i = 0; i < n; i++) T.push(T0);
        for (var step = 1; step <= 3000; step++) {
          var r = L.step(s, dt, { Q_boiler_kW: [300, 300] }), sub = Math.ceil(dt / (0.4 * dx * dx * g[3] * cp * 1000 / g[2])), d = dt / sub;
          w = p === 'pump_leg' ? (r.T.port_pump_leg + r.T.stbd_pump_leg) / 2 : /upper|head/.test(p) ? r.T.upper_plenum : (r.T.shield_1 + r.T.shield_2 + r.T.shield_3 + r.T.shield_4) / 4;
          for (j = 0; j < sub; j++) {
            var into = -K * (T[0] - w); Q -= into * g[0] * d / 1000;
            for (i = 0; i < n; i++) { var nx = i < n - 1 ? g[2] / dx * (T[i] - T[i + 1]) : 0; T[i] += (into - nx) * d / (g[3] * cp * 1000 * dx); into = nx; }
          }
          if (step === 100 || step === 3000) ck('steel, ' + p + ': heat given in ' + (step === 100 ? '10 s' : '5 min') + ', over a slab', (e0 - heat(s.steel)) / Q, 0.93, 1.07, '4.5 [estimate]');
        }
      });
    },
    breaks_long: function (ck, note) { blows(ck, note, 0.1); blows(ck, note, 0.5); },
    breaks_pz: function (ck, note) { blows(ck, note, 0.02, true); },
    breaks_pz_long: function (ck, note) { blows(ck, note, 0.1, true); blows(ck, note, 0.5, true); },
    pz_heaters: function (ck, note) { joined(ck, note, 'heaters', 120, { heaters: [1, 1, 1, 1, 1] }); },
    pz_spray: function (ck, note) { joined(ck, note, 'spray', 120, { spray: 1 }); },
    /* 15.3 MW too much on each loop for 42 s: swells about 21 ft3 (5.5) up the surge line */
    pz_surge: function (ck, note) { joined(ck, note, '21 ft3 surge', 90, {}, function (t) { return t > 5 && t <= 47 ? 25000 : 40300; }); },
    held: function (ck) {
      /* driven off the top of the water table: 80 MW, no boiler, no pressurizer. The held plant must show its last good state. */
      var s = L.create(AT80), a = L.read(s), r, i, big = 0, k;
      for (i = 0; i < 3000 && !(r && r.held); i++) r = L.step(s, 0.02, { Q_core_pass2_kW: 40000, Q_core_pass3_kW: 40000 });
      ck('hold: comes, s', r.held ? i * 0.02 : NaN, 4, 12, '4.6: 861 psi at 107 psi/F, 8 s');
      for (k in r.flow) big = Math.max(big, Math.abs(r.flow[k]));
      ck('hold: largest flow shown, share of rated', big / L.RATED_KGS, 0.5, 1.1, 'M1 [estimate]');
      ck('hold: hottest water shown, F', Math.max.apply(null, Object.keys(r.T).map(function (n) { return F(r.T[n]); })), 520, 545, 'M1: outlet 520 and 8 F more');
      ck('hold: energy closure', (r.energy_kJ - a.energy_kJ - s.ledger.energy_kJ) / a.energy_kJ, -L2_BUDGET, L2_BUDGET, 'M1');
      ck('hold: closure, kJ', r.energy_kJ - a.energy_kJ - s.ledger.energy_kJ, -1, 1, 'M1 [estimate]: steel and water both put back');
    },
    parts: function (ck) {
      /* pump heat at half speed: 150 kW each, by the cube */
      var h4 = ['half', 'half', 'half', 'half'], s = L.create({ pumps: h4 }), a = L.read(s), r = ride(s, 0.5, 400, { pumps: h4 });
      ck('pump heat, four at half speed, kW', (r.energy_kJ - a.energy_kJ) / 200, 74, 76, '4.4 [derived]');
      /* dead volume: warm it a little and time its return, 196.7 ft3 at 150 gpm */
      var hs = L.read(L.create({})).h; hs.dead += 40; s = L.create({ h: hs, extraMass: SOFT }); r = L.read(s);
      var d0 = r.h.dead - r.h.upper_plenum, w0 = r.h.dead; r = ride(s, 0.5, 360, { Q_boiler_kW: [300, 300] });
      ck('dead volume turns over in, min', 3 * 0.5 * (d0 + r.h.dead - r.h.upper_plenum) / (w0 - r.h.dead), 9, 11, '4.2 "about 10 min"');
      /* record 14.3: an opening cold gate reaches 90 % flow at 60 s, a quarter open; curve read to 3 % */
      s = L.create({ gates: { port: { cold: 0.25 } } }); r = ride(s, 0.5, 60, {});
      ck('quarter open gate, loop flow, %', 100 * r.loops[0].flow / (L.RATED_KGS / 2), 87, 93, 'record 14.3');
      /* a shut loop's steel feels still water: its tubes, set 36 F colder, are still colder after a second; at vessel flow they are not */
      s = L.create({ gates: { port: { cold: 0 } } });
      var tb = s.steel.filter(function (x) { return x.part === 'tubes' && x.loop === 0; }); tb.forEach(function (x) { x.w.T[0] -= 20; });
      r = ride(s, 0.02, 50, {});
      ck('idle loop steel, share of its lag left after 1 s', (r.T.port_tube_4 - tb[3].w.T[0]) / 20, 0.7, 1, '4.5, own flow [estimate]');
      /* 4.6: the surge line joins the starboard hot leg. Cool the plant, feed hot water out of the pressurizer, see which leg warms */
      s = L.create({ extraMass: SOFT }); r = ride(s, 0.5, 40, { Q_boiler_kW: [20000, 20000], surge_h: 1600 });
      ck('surge line warms the starboard hot leg, not port, F', F(r.loops[1].T_boiler_in) - F(r.loops[0].T_boiler_in), 0.5, 50, '4.6');
      s = L.create(AT80); r = L.read(s);
      /* 4.4: 56 % of 0.097 ft per (thousand gpm)^2 at vessel flow, in the water of the turnaround */
      var gpm = r.vessel_flow / globalThis.RD.pwr2.water.rho_l(r.T.shield_4, r.P) / 6.309e-5 / 1000;
      ck('pass 2 friction, share of the vessel loss', r.pass2.dp_friction_pa / (0.097 * gpm * gpm * 0.3048 * 9.80665 * globalThis.RD.pwr2.water.rho_l(r.T.shield_4, r.P)), 0.55, 0.57, '4.4');
      ck('pass 2 column, psi', r.pass2.dp_column_pa / 6894.757, 1.80, 1.95, '4.2: 5.5 ft of water at 500 F');
    },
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
      /* passes by 0.3 %, and only because the check valve hole, an [estimate], is 1 % of pump flow: with no hole the law gives 60.4 and misses */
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
      /* the water's travel time, steel left out: half of a step made in the last tube cell of both boilers, seen at the top of pass 2 */
      var s = L.create(merge(AT80, { steel: 'none', extraMass: SOFT })), r = ride(s, 0.1, 600, AT80), T0 = r.pass2.T_in, Tt = r.T.port_tube_8, t = NaN;
      var x = [0, 0, 0, 0, 0, 0, 0, 20000].map(function (v) { return v + 40300 / 8; });
      for (var i = 1; i <= 2000 && !(t > 0); i++) {
        r = L.step(s, 0.02, merge(AT80, { Q_boiler_kW: [x, x] }));
        if (T0 - r.pass2.T_in > 0.5 * (Tt - r.T.port_tube_8)) t = i * 0.02;
      }
      ck('R5 cold water travels to the core, s', t, 7, 8, '11.2 R5',
         { at: 6.3, band: 0.2, why: 'the volumes and flow of 4.2 give 6.5 s (CHECK). The ship counts from the rupture, so the boiler cooling first is inside her number; run again with a real steam break in step 2' });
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
    natural: function (ck, note) { still(ck, note, 80000); },
    natural_low: function (ck, note) { still(ck, note, 0); },
    valves: function (ck) {
      var s = L.create({}), r, one = null, tHot = null, tCold = null, shut = { gates: { port: { hot: 'shut', cold: 'shut' } } };
      for (var i = 1; i <= 2500; i++) {
        r = L.step(s, 0.1, shut);
        if (tHot === null && r.loops[0].gate_hot === 0) tHot = i * 0.1;
        if (i === 1000) one = r;                                       /* 100 s: hot valve shut, cold one still on its way */
        if (tCold === null && r.loops[0].gate_cold === 0) tCold = i * 0.1;
      }
      ck('hot gate travel, s', tHot, 59, 61, '4.4'); ck('cold gate travel, s', tCold, 236, 244, '4.4');
      ck('one valve shut: loop flow, % of full', 100 * Math.abs(one.loops[0].flow) / L.RATED_KGS, 0, 0.1, '4.6 item 5 [estimate]');
      ck('one valve shut: the loop keeps the reactor side\'s pressure (1 = yes)', one.loops[0].split ? 0 : 1, 1, 1, '4.6 item 5');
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
          sub = Math.max(sub, r.subSteps); forced += r.shortest;
          if (i === 200) t4 = s.sys.nodes.reduce(function (x, n) { return x + n.V * W.voidFraction(n.h, r.P); }, 0) / s.sys.V_total;
          if ([1, 2, 5, 25, 50, 100, 200, 300, 500, 750, 1000, 1250, 1500].indexOf(i) >= 0) tr.push(t + ' s ' + (r.P / PSI).toFixed(0));
        }
        ck('B1 ' + c[0] + ': time to saturation, s', sat === null ? NaN : sat, 0, 1, '11.2 B1');
        ck('B1 ' + c[0] + ': largest upward jump in a step, psi', sat === null ? NaN : Math.max(up, upSub) / PSI, 0, 50, '11.2 B1');
        ck('B1 ' + c[0] + ': energy closure', (r.energy_kJ - a.energy_kJ - s.ledger.energy_kJ) / a.energy_kJ, -L2_BUDGET, L2_BUDGET, '11.2 B1');
        ck('B1 ' + c[0] + ': ran 30 s without a hold (0 = yes)', held, 0, 0, '3.4 item 2');
        note('   ' + c[0] + ', psia: ' + tr.join(' | ') + '; steam at 4 s ' + (100 * t4).toFixed(0) + ' % of the volume, record 14.3 about 20 (report only); up to ' + sub + ' sub-steps, ' + forced + ' at the shortest length');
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
  ['shields hold 260 ft3', 'nss_data_loop', 'pass1: 200,', 'pass1: 260,', ['cold'], ['R5']],
  ['steel gives heat it does not have', 'nss_loop', 'prev = -x.Q, i', 'prev = -0.5 * x.Q, i', ['closure', 'b1', 'breaks', 'breaks_long', 'breaks_pz', 'breaks_pz_long', 'held'], ['hold: energy', '3 and 4 in breaks, 0.02 s: energy', '3 and 4 in breaks, 0.1 s: energy', '3 and 4 in breaks, 0.5 s: energy', 'breaks with pressurizer, 0.02 s: energy', 'breaks with pressurizer, 0.1 s: energy', 'breaks with pressurizer, 0.5 s: energy', 'closure, transient: energy', 'B1 cold leg: energy', 'B1 hot leg: energy', 'B1 cold leg, 188 psia: energy']],
  ['a leak of one part in a million a step', 'nss_core', 'sys.M_total = M_target;', 'sys.M_total = M_target * 0.999999;', ['steady', 'closure'], ['closure, steady: mass', 'closure, transient: mass']],
  ['half of the added water is lost', 'nss_loop', 'src.push({ n: a, mdot: mdot,', 'src.push({ n: a, mdot: mdot > 0 ? mdot / 2 : mdot,', ['closure'], ['closure, open system: mass']],
  ['extra flows ignored', 'nss_loop', '(drv.flows || []).forEach', '([]).forEach', ['closure'], ['closure, open system: energy']],
  ['no pressurizer connected', 'nss_loop', 'extraMass: o.extraMass', 'extraMass: null', ['closure'], ['closure, open system moved']],
  ['the clock runs 10 % ahead of the sub-steps', 'nss_loop', 'spent += h;', 'spent += 1.1 * h;', ['split'], ['0.02 against 0.5 s: pressure']],
  ['pump speed moves per sub-step, not per second', 'nss_loop', 'Math.exp(-h / (t > x', 'Math.exp(-0.02 / (t > x', ['split'], ['0.02 against 0.5 s: flow']],
  ['steel cools per sub-step, not per second', 'nss_loop', '(prev - next) * dt / w.C', '(prev - next) * 0.02 / w.C', ['split'], ['0.02 against 0.5 s: temperature']],
  ['no buoyancy', 'nss_loop', 'row[NQ] = buoy[c];', 'row[NQ] = 0;', ['natural', 'natural_low'], ['natural circulation at 2 MW, %', 'natural circulation at 2 MW: a', 'natural circulation at 2 MW: u', 'N1 from 80 MW, 0.8', 'N1 from its own power, 0.8']],
  ['stopped pumps still turn at a tenth', 'nss_data_loop', 'speed: { off: 0,', 'speed: { off: 0.1,', ['natural', 'natural_low'], ['N1 from 80 MW, most', 'N1 from its own power, most']],
  ['buoyancy flips every 5 min', 'nss_loop', 'row[NQ] = buoy[c];', 'row[NQ] = buoy[c] * (st.simTime % 600 < 300 ? 1 : 0.5);', ['natural_low'], ['natural circulation, swing']],
  ['gate travel times swapped', 'nss_data_loop', 'hot_travel_s: 60, cold_travel_s: 240', 'hot_travel_s: 240, cold_travel_s: 60', ['valves'], ['hot gate', 'cold gate']],
  ['one shut gate still leaks', 'nss_loop', 'if (cold0 || hot0) {', 'if (false) {', ['valves'], ['one valve shut: loop flow']],
  ['a loop is split with one valve shut', 'nss_loop', 'st.gates[k].hot < D.GATE.shut_below && st.gates[k].cold < D.GATE.shut_below; }', 'st.gates[k].hot < D.GATE.shut_below; }', ['valves'], ['one valve shut: the loop']],
  ['gate valves stop 3 % open', 'nss_loop', "order === 'shut' ? 0 :", "order === 'shut' ? 0.03 :", ['valves'], ['shut loop']],
  ['break a hundred times too small', 'nss_loop', 'addSrc(b.node, -g * b.area_m2,', 'addSrc(b.node, -g * b.area_m2 / 100,', ['b1', 'refill'], ['12.56 in hot leg break refilled at', '12.56 in hot leg break refilled: lowest', 'B1 cold leg: time', 'B1 hot leg: time', 'B1 cold leg, 188 psia: time']],
  ['sub-steps not split when pressure jumps', 'nss_loop', 'H_MIN: 1e-4', 'H_MIN: 0.02', ['b1'], ['B1 cold leg: ran', 'B1 hot leg: ran', 'B1 cold leg, 188 psia: ran']],
  ['3 MW into each kilogram of water for 0.1 s', 'nss_loop', 'heat[NI.pass2] = drv.Q_core_pass2_kW || 0;', 'if (st.simTime >= 10 && st.simTime < 10.1) for (i = 0; i < NN; i++) heat[i] = 3000 * m[i];', ['b1', 'breaks', 'breaks_long', 'breaks_pz', 'breaks_pz_long'], ['3 and 4 in breaks, 0.02 s: largest', '3 and 4 in breaks, 0.1 s: largest', '3 and 4 in breaks, 0.5 s: largest', 'B1 cold leg: largest', 'B1 hot leg: largest', 'B1 cold leg, 188 psia: largest']],
  ['gate loss ten times too high', 'nss_data_loop', 'k: 0.039', 'k: 0.39', ['parts'], ['quarter open']],
  ['pump heat goes as speed, not its cube', 'nss_loop', 'Math.pow(st.speed[2 * i], 3) + Math.pow(st.speed[2 * i + 1], 3)', 'st.speed[2 * i] + st.speed[2 * i + 1]', ['parts'], ['pump heat']],
  ['dead volume exchange ten times too high', 'nss_data_loop', 'DEAD_EXCHANGE_GPM = 150', 'DEAD_EXCHANGE_GPM = 1500', ['parts'], ['dead volume']],
  ['surge line on the port side', 'nss_loop', "|| 'stbd_hot_reactor'", "|| 'port_hot_reactor'", ['parts'], ['surge line']],
  ['idle steel sees vessel flow', 'nss_loop', 'x.loop < 0 ? st.flowFrac', 'true ? st.flowFrac', ['parts'], ['idle loop steel']],
  ['pass 2 takes 40 % of the vessel loss', 'nss_data_loop', 'pass2: 0.56, pass3: 0.44', 'pass2: 0.40, pass3: 0.60', ['parts'], ['pass 2 friction']],
  ['pass 2 column a foot too tall', 'nss_data_loop', 'core_top: 14.7', 'core_top: 15.7', ['parts'], ['pass 2 column']],
  ['steel not put back after a refused sub-step', 'nss_loop', 'function no(why) { restore();', 'function no(why) { restore(); steelSoak(st, dt);', ['held'], ['hold: closure, kJ']],
  ['cold water mixes into steam at once', 'nss_data_loop', 'share: 0.5,', 'share: 1e9,', ['breaks', 'breaks_long'], ['3 and 4 in breaks, 0.02 s: most water', '3 and 4 in breaks, 0.1 s: most water', '3 and 4 in breaks, 0.5 s: most water']],
  ['a sub-step off the water table is kept', 'nss_loop', "if (r.envelopeExceeded || r.enthalpyClamped) return no('outside the water table');", '', ['held'], ['hold: comes', 'hold: largest', 'hold: hottest', 'hold: energy']],
  ['the core loses one part in 100,000 a sub-step', 'nss_core', 'sys.M_total = M_target;', 'sys.M_total = M_target * 0.99999;', ['pz_heaters', 'pz_spray', 'pz_surge'], ['pressurizer, heaters: pressure', 'pressurizer, spray: pressure', 'pressurizer, 21 ft3 surge: pressure', 'pressurizer, heaters, 0.5 s: mass', 'pressurizer, 21 ft3 surge, 0.5 s: mass']],
  ['pump heat ten times too high, joined', 'nss_data_loop', 'heat_kW_each: 600 / 4', 'heat_kW_each: 1500', ['pz_heaters', 'pz_spray', 'pz_surge'], ['pressurizer, heaters, 0.02 s: energy', 'pressurizer, spray, 0.02 s: energy', 'pressurizer, 21 ft3 surge, 0.02 s: energy']],
  ['a node reads 0.95 % light', 'nss_loop', 'hx[i] = mk[i] - (', 'hx[i] = 0.9905 * mk[i] - (', ['breaks', 'breaks_long', 'breaks_pz', 'breaks_pz_long', 'pz_heaters', 'pz_spray', 'pz_surge'], ['3 and 4 in breaks, 0.02 s: most a node', 'pressurizer, heaters, 0.02 s: most a node']],
  ['surge reported 0.1 kg too high', 'nss_loop', 'st.surge_kg += surgeM;', 'st.surge_kg += surgeM + 0.1;', ['pz_heaters', 'pz_spray', 'pz_surge'], ['pressurizer, heaters, 0.02 s: surge', 'pressurizer, spray, 0.02 s: surge', 'pressurizer, 21 ft3 surge, 0.02 s: surge']],
  ['the spray and relief never reach the books', 'nss_loop', 'sys.M_total += drv.vessel_kg', 'sys.M_total += 0', ['pz_spray'], ['pressurizer, spray, 0.1 s: surge', 'pressurizer, spray, 0.5 s: surge']],
  ['heat owed for a big outsurge is dropped', 'nss_loop', 'heat[st.surge] += give;', '', ['breaks_pz', 'breaks_pz_long'], ['breaks with pressurizer, 0.02 s: energy, both', 'breaks with pressurizer, 0.1 s: energy, both', 'breaks with pressurizer, 0.5 s: energy, both']],
  ['owed heat goes in all at once', 'nss_loop', 'if (give > 0 && st.surge_h !== undefined)', 'if (false)', ['breaks_pz_long'], ['breaks with pressurizer, 0.5 s: most water']],
  ['owed heat waits for good above surge_h', 'nss_loop', ' + st.owed_kJ / NUM.OWED_S', '', ['breaks_pz_long'], ['breaks with pressurizer, 0.5 s: surge heat']],
  ['owed heat is never given', 'nss_loop', 'var give = st.owed_kJ / (dt - spent);', 'var give = 0;', ['breaks_pz', 'breaks_pz_long'], ['breaks with pressurizer, 0.02 s: surge heat', 'breaks with pressurizer, 0.1 s: surge heat', 'breaks with pressurizer, 0.5 s: surge heat']],
  ['energy without the waiting cold', 'nss_loop', ' + st.unmixed.reduce(function (a, x) { return a + x; }, 0)', '', ['breaks', 'breaks_long', 'breaks_pz', 'breaks_pz_long'], ['3 and 4 in breaks, 0.02 s: energy missing', 'breaks with pressurizer, 0.02 s: energy missing', '3 and 4 in breaks, 0.1 s: energy missing', 'breaks with pressurizer, 0.1 s: energy missing', '3 and 4 in breaks, 0.5 s: energy missing', 'breaks with pressurizer, 0.5 s: energy missing']],
  ['waiting cold stays behind when water leaves', 'nss_loop', 'hd[i] = st.unmixed[i] < 0 ?', 'hd[i] = false ?', ['waiting'], ['waiting cold leaves']],
  ['no floor under what leaves', 'nss_loop', 'Math.max(h0[i] + st.unmixed[i] / m0[i], Math.min(st.coldest[i], h0[i]))', 'h0[i] + st.unmixed[i] / m0[i]', ['waiting'], ['water with waiting']],
  ['cold waits 2 s, not 0.02', 'nss_data_loop', 'tau_s: 0.02 }', 'tau_s: 2 }', ['waiting'], ['waiting cold left']],
  ['water from outside mixes at once', 'nss_loop', 's.mdot > 0 ? mixes(s.d, s.n) : s.d', 's.d', ['waiting'], ['cold water from outside']],
  ['break flow doubled', 'nss_loop', 'addSrc(b.node, -g * b.area_m2,', 'addSrc(b.node, -2 * g * b.area_m2,', ['waiting'], ['break flow']],
  ['shields 42,400 Btu/F', 'nss_data_loop', 'shields: { C: 3900,', 'shields: { C: 42400,', ['steel'], ['steel in all', 'steel, shields: heat given in 10 s', 'steel, shields: heat given in 5 min']],
  ['no shields', 'nss_loop', "o.shields.push('shield_' + i);", '', ['steel'], ['steel in all', 'steel, shields: heat given in 10 s']],
  ['vessel wall ten times too thin', 'nss_data_loop', '0.549, t_in: 6.5,', '0.549, t_in: 0.65,', ['steel'], ['steel, vessel_wall: heat given in 10 s', 'steel, vessel_wall: heat given in 5 min']],
  ['vessel wall three times too thin', 'nss_data_loop', '0.549, t_in: 6.5,', '0.549, t_in: 2.17,', ['steel'], ['steel, vessel_wall: heat given in 10 s', 'steel, vessel_wall: heat given in 5 min']],
  ['upper vessel wall three times too thin', 'nss_data_loop', '0.296, t_in: 6.5,', '0.296, t_in: 2.17,', ['steel'], ['steel, vessel_wall_upper: heat given in 10 s', 'steel, vessel_wall_upper: heat given in 5 min']],
  ['vessel wall in one layer', 'nss_data_loop', '0.549, t_in: 6.5, n: 20', '0.549, t_in: 6.5, n: 1', ['steel'], ['steel, vessel_wall: heat given in 10 s']],
  ['vessel wall in six layers', 'nss_data_loop', '0.549, t_in: 6.5, n: 20', '0.549, t_in: 6.5, n: 6', ['steel'], ['steel, vessel_wall: heat given in 10 s']],
  ['carbon steel conducts like stainless', 'nss_data_loop', 'carbon: { k: 45', 'carbon: { k: 18', ['steel'], ['steel, vessel_wall: heat given in 10 s', 'steel, vessel_wall: heat given in 5 min', 'steel, vessel_wall_upper: heat given in 5 min']],
  ['shields with the boiler tubes\' film', 'nss_data_loop', 'annulus: 5300', 'annulus: 34000', ['steel'], ['steel, vessel_wall: heat given in 10 s']],
  ['vessel head three times too thin', 'nss_data_loop', '0.155, t_in: 6,', '0.155, t_in: 2,', ['steel'], ['steel, vessel_head: heat given in 10 s', 'steel, vessel_head: heat given in 5 min']],
  ['vessel head in one layer', 'nss_data_loop', '0.155, t_in: 6, n: 20', '0.155, t_in: 6, n: 1', ['steel'], ['steel, vessel_head: heat given in 10 s']],
  ['upper internals ten times too thick', 'nss_data_loop', 'internals_upper: { C: 1600, t_in: 0.5', 'internals_upper: { C: 1600, t_in: 5', ['steel'], ['steel, internals_upper: heat given in 10 s', 'steel, internals_upper: heat given in 5 min']],
  ['pump leg steel ten times too thick', 'nss_data_loop', '+ 2600, t_in: 1.375', '+ 2600, t_in: 13.75', ['steel'], ['steel, pump_leg: heat given in 10 s', 'steel, pump_leg: heat given in 5 min']],
  ['pump leg steel in three layers', 'nss_data_loop', '+ 2600, t_in: 1.375, n: 10', '+ 2600, t_in: 1.375, n: 3', ['steel'], ['steel, pump_leg: heat given in 10 s']],
  ['the mark of the coldest water is never wiped', 'nss_loop', 'if (!(st.unmixed[i] < -1e-6)) st.coldest[i] = Infinity;', ';', ['waiting'], ['a cold mark']],
  ['the whole barrel on pass 1', 'nss_data_loop', '28000 * 0.549', '28000 * 0.845', ['steel'], ['vessel steel on']],
  ['the vessel is booked 0.1 kg too high', 'nss_loop', 'if (drv.vessel_kg) sys.M_total += drv.vessel_kg;', 'sys.M_total += (drv.vessel_kg || 0) + 0.1;', ['breaks_pz', 'breaks_pz_long'], ['breaks with pressurizer, 0.02 s: loop', 'breaks with pressurizer, 0.1 s: loop', 'breaks with pressurizer, 0.5 s: loop']],
  ['surge counted from the old pressure, not from what is held', 'nss_loop', 'ex.held ? ex.held() : ex(P0)', 'ex(P0)', ['pz_heaters'], ['pressurizer, heaters, 0.5 s: most']]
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
  while (live < 3 && next < jobs.length) (function (id) {
    live++;
    exec(process.execPath, [__filename, '--job=' + id], { maxBuffer: 1 << 24, timeout: 300000 }, function (err, so) {
      try { res[id] = JSON.parse(so); } catch (e) { res[id] = { rec: [], notes: [], threw: 'no answer in 60 s' }; }
      live--; if (next < jobs.length || live) pump(); else report();
    });
  })(jobs[next++]);
}
function report() {
  var rec = [], notes = [], broken = 0, blind = 0, seen = {};
  console.log('\nNS SAVANNAH LOOPS, PUMPS AND VESSEL PATHS\n');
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
  console.log('\nrun_nss_loop: ' + rec.length + ' checks, ' + fail + ' failed; ' + CHOSEN.length + ' faults, ' + blind + ' blind spots; ' +
    rec.filter(function (r) { return r.miss; }).length + ' declared misses  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  process.exit(fail || blind ? 1 : 0);
}
pump();
