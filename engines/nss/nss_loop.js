/* nss_loop.js: the NS Savannah's vessel paths, two loops and four pumps on one conservation system.
 * NSS_ENGINE_SPEC 4.2 to 4.6. SI inside: MPa, C, kJ/kg, kg/s, kW, m3, s.
 *
 * NODES AND EDGES. Water sits in nodes (nss_core.js owns their state); every edge carries its own signed flow.
 * 36 nodes and 39 edges leave 4 closed circles: two loops, pass 2 with pass 3, rod channels with pass 3. Each
 * sub-step solves ONE linear system for all edge flows and the pressure change together:
 *   each node:   mass that the new enthalpy and pressure leave room for = mass now + net inflow
 *   each circle: inertia, losses, pumps and buoyancy (or "this shut valve passes nothing")
 * then hands the flows to the core, whose bracketed solve has the last word on pressure. If a node's real mass
 * misses its balance, the system is solved again about the new state.
 * WHY SOLVED AND NOT LAGGED: taking last step's expansion flows, as the PWR's loop does, has a gain of
 * (h_donor - h) d(ln rho)/dh, which has no dt in it and passes 1 in steam at low pressure. No step is small enough.
 *
 * What is left over after a sub-step (mass and energy, per node) is carried into the next, so it cannot pile up.
 * ONE PRESSURE in step 1. Every node carries its zone ('reactor', 'port', 'stbd') so a loop can be split off (4.6). */
(function (root) {
  'use strict';
  var RD = root.RD || {}, D = RD.nss && RD.nss.data && RD.nss.data.loop, CORE = RD.nss && RD.nss.core;
  var W = RD.pwr2 && RD.pwr2.water, VT = RD.pwr2 && RD.pwr2.vtable;
  if (!D || !CORE || !W) throw new Error('nss_loop: load pwr2 water and vtable, nss_data_loop and nss_core first');
  var RHO = VT ? VT.rho_from_h : W.rho_from_h, TFH = VT ? VT.T_from_h : W.T_from_h;
  var C = D.CONV, G = C.g;

  var LOOPS = ['port', 'stbd'];
  var RATED_KGS = D.RATED.flow_Mlbhr * C.Mlbhr;
  var KGPM = 1 / (C.gpm * 1000);                    /* m3/s -> thousand gpm */
  var FT_PA = G * C.ft;                             /* ft of head x density -> Pa */

  /* Numerical limits, none of them plant numbers. */
  var NUM = {
    COURANT: 0.8,          /* share of a node swept per sub-step; past 1 the core's limiter would bind */
    H_MAX: 0.25,           /* s, longest sub-step */
    H_MIN: 1e-4,           /* s: below it a sub-step is taken as it is and counted in r.forced */
    DP_MAX: 0.2,           /* MPa per sub-step: past it the sub-step is halved */
    ITER: 8, TOL: 1e-4,    /* node mass balance, share of node mass */
    CORE_ITER: 18          /* halvings of the core's pressure bracket */
  };

  /* ---------------------------------------------------------------- layout, once */
  var NODES = [], EDGES = [], NI = {}, EI = {};
  function node(id, V_ft3, z_ft, zone, steel) {
    NI[id] = NODES.length; NODES.push({ id: id, V: V_ft3 * C.ft3, z: z_ft * C.ft, zone: zone, steel: steel || null });
  }
  /* k: ft per (thousand gpm)^2 of this edge's own flow. z: height of the junction. */
  function edge(id, from, to, k, inertia, z_ft, extra) {
    var e = { id: id, from: NI[from], to: NI[to], k: k, I: inertia, z: z_ft * C.ft, kind: null, loop: -1 };
    for (var x in extra || {}) e[x] = extra[x];
    EI[id] = EDGES.length; EDGES.push(e);
  }
  (function layout() {
    var V = D.VOL_FT3, Z = D.Z_FT, S = D.SPLIT, i, n1 = D.CELLS.pass1, nt = D.CELLS.tubes;
    var z1 = function (i) { return Z.cold_nozzle + (Z.core_top - Z.cold_nozzle) * i / n1; };
    for (i = 1; i <= n1; i++) node('shield_' + i, V.pass1 / n1, (z1(i - 1) + z1(i)) / 2, 'reactor', { C: D.STEEL.pass1.C / n1, tau: D.STEEL.pass1.tau });
    var mid = (Z.core_bottom + Z.core_top) / 2;
    node('pass2', V.pass2, mid, 'reactor');
    node('lower_plenum', V.lower_plenum, Z.core_bottom, 'reactor');
    node('pass3', V.pass3, mid, 'reactor');
    node('rod_channels', V.rod_channels, mid, 'reactor');
    node('upper_plenum', V.upper_plenum, Z.hot_nozzle, 'reactor', D.STEEL.upper_plenum);
    node('dead', V.dead, Z.hot_nozzle, 'reactor');
    for (i = 1; i < n1; i++) edge('shield_' + i, 'shield_' + i, 'shield_' + (i + 1), 0, D.VESSEL_INERTIA.pass1 / n1, z1(i));
    var top = 'shield_' + n1, kv = D.PUMP.vessel_loss, sh = D.VESSEL_LOSS_SHARE;
    var k = function (share, flow) { return share * kv * Math.pow(S.vessel / flow, 2); };   /* 4.4: loss at this split = share of the vessel loss */
    var path = function (id, a, b, kk, I, za, zb) {
      edge(id + '_in', a, id, kk / 2, I / 2, za); edge(id + '_out', id, b, kk / 2, I / 2, zb);
    };
    path('pass2', top, 'lower_plenum', k(sh.pass2, S.pass2), D.VESSEL_INERTIA.pass2, Z.core_top, Z.core_bottom);
    path('pass3', 'lower_plenum', 'upper_plenum', k(sh.pass3, S.pass3), D.VESSEL_INERTIA.pass3, Z.core_bottom, Z.core_top);
    path('rod_channels', 'lower_plenum', 'upper_plenum', k(sh.pass3, S.rods), D.VESSEL_INERTIA.rods, Z.core_bottom, Z.core_top);
    edge('bypass', top, 'upper_plenum', k(1, S.bypass), D.VESSEL_INERTIA.bypass, Z.core_top);
    edge('dead', 'upper_plenum', 'dead', 0, 1, Z.hot_nozzle);
    LOOPS.forEach(function (L, li) {
      var p = L + '_', kl = D.PUMP.loop_loss, a = D.LOOP.loss, I = D.LOOP.inertia, It = D.LOOP.inertia_per_m;
      node(p + 'hot_reactor', V.hot_reactor, Z.hot_nozzle, 'reactor', D.STEEL.hot_reactor);
      node(p + 'hot_loop', V.hot_loop, (Z.hot_nozzle + Z.boiler) / 2, L, D.STEEL.hot_loop);
      for (i = 1; i <= nt; i++) node(p + 'tube_' + i, V.tubes / nt, Z.boiler, L, { C: D.STEEL.tubes.C / nt, tubes: 1 / nt });
      node(p + 'outlet_head', V.outlet_head, Z.boiler, L);
      node(p + 'pump_leg', V.pump_leg, (Z.boiler + Z.cold_nozzle) / 2, L);
      node(p + 'cold_reactor', V.cold_reactor, Z.cold_nozzle, 'reactor', D.STEEL.cold_reactor);
      edge(p + 'hot_nozzle', 'upper_plenum', p + 'hot_reactor', kl * a.hot_nozzle, It * I.hot_nozzle, Z.hot_nozzle);
      edge(p + 'hot_gate', p + 'hot_reactor', p + 'hot_loop', kl * a.hot_gate, It * I.hot_gate, Z.hot_nozzle, { kind: 'gate', loop: li });
      for (i = 1; i <= nt; i++) edge(p + 'tube_' + i, i === 1 ? p + 'hot_loop' : p + 'tube_' + (i - 1), p + 'tube_' + i,
        kl * a.tubes / nt, It * I.tubes / nt, Z.boiler);
      edge(p + 'tubes_out', p + 'tube_' + nt, p + 'outlet_head', kl * a.tubes_out, It * I.tubes_out, Z.boiler);
      edge(p + 'pump_suction', p + 'outlet_head', p + 'pump_leg', kl * a.pump_suction, It * I.pump_suction, Z.boiler);
      edge(p + 'cold_gate', p + 'pump_leg', p + 'cold_reactor', 0, It * I.cold_gate, Z.cold_nozzle, { kind: 'pump', loop: li });
      edge(p + 'cold_nozzle', p + 'cold_reactor', 'shield_1', kl * a.cold_nozzle, It * I.cold_nozzle, Z.cold_nozzle);
    });
  })();
  var NN = NODES.length, NE = EDGES.length, NQ = NE + 1, TOP = 'shield_' + D.CELLS.pass1;

  /* The four circles: signed edge lists. The loops close through the bypass path. */
  var CIRCLES = (function () {
    function plus(ids) { return ids.map(function (id) { return [EI[id], 1]; }); }
    var sh = []; for (var i = 1; i < D.CELLS.pass1; i++) sh.push('shield_' + i);
    var loops = LOOPS.map(function (L) {
      var ids = []; for (var x in EI) if (x.indexOf(L + '_') === 0) ids.push(x);
      return plus(ids.concat(sh, ['bypass']));
    });
    return loops.concat([
      plus(['pass2_in', 'pass2_out', 'pass3_in', 'pass3_out']).concat([[EI.bypass, -1]]),
      plus(['rod_channels_in', 'rod_channels_out']).concat([[EI.pass3_in, -1], [EI.pass3_out, -1]])
    ]);
  })();
  /* Buoyancy: Pa per kg/m3 of node density, circle by circle. Walking an edge, half of each node's column. */
  var BUOY = CIRCLES.map(function (c) {
    var b = new Float64Array(NN);
    c.forEach(function (x) {
      var e = EDGES[x[0]];
      b[e.from] -= x[1] * G * (e.z - NODES[e.from].z);
      b[e.to] -= x[1] * G * (NODES[e.to].z - e.z);
    });
    return b;
  });
  var HEATED = [NI.pass2, NI.pass3];

  /* ---------------------------------------------------------------- pumps (4.4) */
  var HOLE = D.PUMP.hole_at_ft / Math.pow(D.PUMP.hole_kgpm, 2);
  /* one pump's flow (thousand gpm) when its loop asks `H` ft of it. e: head it makes at no flow */
  function pumpQ(H, e, out) {
    var x = e - H, a = D.PUMP.a, r;
    if (x >= 0) { r = Math.sqrt(x / a); out.s += r; out.d += r > 1e-9 ? 1 / (2 * a * r) : 1e9; return r; }
    r = Math.sqrt(-x / HOLE); out.s -= r; out.d += r > 1e-9 ? 1 / (2 * HOLE * r) : 1e9; return -r;   /* check valve shut, but for its hole */
  }
  /* two pumps side by side passing Q: the head they add, its slope, and each one's flow */
  function pumpPair(Q, n1, n2) {
    var h0 = D.PUMP.head_full, e1 = h0 * n1 * n1, e2 = h0 * n2 * n2, o = { s: 0, d: 0 };
    var q = Math.abs(Q), hi = Math.max(e1, e2) + HOLE * q * q, lo = Math.min(e1, e2) - D.PUMP.a * q * q - 1e-9, H, q1, q2;
    for (var i = 0; i < 60; i++) {
      H = 0.5 * (lo + hi); o.s = 0; o.d = 0;
      q1 = pumpQ(H, e1, o); q2 = pumpQ(H, e2, o);
      if (o.s > Q) lo = H; else hi = H;
      if (hi - lo < 1e-9) break;
    }
    return { H: H, slope: -1 / o.d, q1: q1, q2: q2 };
  }

  /* ---------------------------------------------------------------- steel (4.5) */
  function wallSpec(s) {
    var Cm = s.C * C.btuF, k = D.TUBES.k_W_mK, h = D.FILM.h_rated_W_m2K;
    if (s.tubes) {
      var T = D.TUBES, A = Math.PI * T.id_in * C.inch * T.L_ft * C.ft * T.n * s.tubes;
      return { M_kg: Cm / 0.5, cp: 0.5, k: k, A_m2: A, t_m: (T.od_in - T.id_in) / 2 * C.inch, lumps: 1 };
    }
    /* area and thickness that give the lump's own lag, with film_share of the resistance in the film */
    var g = Cm / s.tau, Ax = g * 1000 / D.STEEL.film_share / h;
    return { M_kg: Cm / 0.5, cp: 0.5, k: k, A_m2: Ax, t_m: 2 * k * Ax * (1 - D.STEEL.film_share) / (g * 1000), lumps: 1 };
  }

  /* ---------------------------------------------------------------- first guess of the flows, by the pump law alone */
  function network(speeds, Rho) {
    var kl = D.PUMP.loop_loss, kv = D.PUMP.vessel_loss, i;
    function loopQ(li, need) {                       /* flow a loop passes against `need` ft across the vessel */
      var lo = 0, hi = 30;
      if (!(speeds[2 * li] > 0 || speeds[2 * li + 1] > 0)) hi = 0;
      for (var j = 0; j < 45; j++) { var q = (lo + hi) / 2; if (pumpPair(q, speeds[2 * li], speeds[2 * li + 1]).H - kl * q * q > need) lo = q; else hi = q; }
      if (hi < 1e-6 && need > 0) return -2 * Math.sqrt(need / HOLE);
      return (lo + hi) / 2;
    }
    var a = 0, b = 60, q1, q2;
    for (i = 0; i < 45; i++) { var Q = (a + b) / 2; q1 = loopQ(0, kv * Q * Q); q2 = loopQ(1, kv * Q * Q); if (q1 + q2 > Q) a = Q; else b = Q; }
    return [q1 * Rho / KGPM, q2 * Rho / KGPM];
  }

  /* ---------------------------------------------------------------- create */
  /* options: P_mpa, T_avg_c, pumps [4], gates { port:{hot,cold}, stbd:{..} } 0..1,
   *   Q_core_pass2_kW, Q_core_pass3_kW: start with the profile of that power, both boilers sharing it by flow
   *   extraMass f(P) kg: a pressurizer; it breathes through surge_node (default stbd_hot_reactor, 5.5) */
  function create(o) {
    o = o || {};
    var P = o.P_mpa === undefined ? D.psig(D.RATED.P_psig) : o.P_mpa;
    var Tav = o.T_avg_c === undefined ? D.F2C(D.RATED.T_avg_F) : o.T_avg_c;
    var pumps = (o.pumps || ['full', 'full', 'full', 'full']).slice();
    var speeds = pumps.map(function (s) { return speedOf(s); });
    var Q2 = o.Q_core_pass2_kW || 0, Q3 = o.Q_core_pass3_kW || 0, S = D.SPLIT;
    var hAv = W.h_l(Tav, P), w = network(speeds, RHO(hAv, P)), Wv = w[0] + w[1];
    var base = Math.max(Wv, 0.01 * RATED_KGS), rise = (Q2 + Q3) / base, hc = hAv - rise / 2, hh = hAv + rise / 2;
    var h2 = hc + Q2 / (base * S.pass2 / S.vessel), h3 = h2 + Q3 / (base * S.pass3 / S.vessel), nt = D.CELLS.tubes;
    var nodes = NODES.map(function (n) {
      var id = n.id, h = hc;
      if (id === 'pass2' || id === 'lower_plenum' || id === 'rod_channels') h = h2;
      else if (id === 'pass3') h = h3;
      else if (id === 'upper_plenum' || id === 'dead' || /_hot_/.test(id)) h = hh;
      else if (/_tube_/.test(id)) h = hh - rise * (+id.split('_')[2]) / nt;
      if (o.h) h = typeof o.h === 'object' ? o.h[id] : o.h;
      var r = { id: id, V: n.V, h: h };
      if (n.steel && !o.noSteel) r.wall = wallSpec(n.steel);
      return r;
    });
    var sys = CORE.createSystem({ nodes: nodes, P: P, iterCap: NUM.CORE_ITER, wallFilm: D.FILM,
                                  P_jump_max: NUM.DP_MAX, extraMass: o.extraMass });
    var gates = LOOPS.map(function (L) { var g = (o.gates || {})[L] || {}; return { hot: g.hot === undefined ? 1 : g.hot, cold: g.cold === undefined ? 1 : g.cold }; });
    var st = {
      sys: sys, pumps: pumps, speed: speeds, gates: gates, surge: NI[o.surge_node || 'stbd_hot_reactor'],
      q: new Float64Array(NE), dq: null, mDebt: new Float64Array(NN), eDebt: new Float64Array(NN),
      hTry: NUM.H_MAX, simTime: 0, beyond_model: false,
      ledger: { mass_kg: 0, energy_kJ: 0 }           /* what has crossed the boundary, in */
    };
    EDGES.forEach(function (e, i) {
      var id = e.id, m = id.match(/^(port|stbd)_/);
      st.q[i] = m ? w[LOOPS.indexOf(m[1])] : /^shield/.test(id) ? Wv : id === 'dead' ? 0
        : Wv * S[id.replace(/_(in|out)$/, '').replace('rod_channels', 'rods')] / S.vessel;
    });
    return st;
  }
  function speedOf(s) {
    var v = D.PUMP.speed[s];
    if (v === undefined) throw new Error('nss_loop: pump order must be off, half or full, not ' + s);
    return v;
  }

  /* ---------------------------------------------------------------- the linear system */
  var A = [], X = new Float64Array(NQ);
  for (var ar = 0; ar < NQ; ar++) A.push(new Float64Array(NQ + 1));
  function solveLinear() {
    var n = NQ, i, j, k;
    for (i = 0; i < n; i++) {                        /* scale rows: kg and Pa share this matrix */
      var r = A[i], big = 0;
      for (j = 0; j < n; j++) if (Math.abs(r[j]) > big) big = Math.abs(r[j]);
      if (!(big > 0)) return false;
      for (j = 0, big = 1 / big; j <= n; j++) r[j] *= big;
    }
    for (k = 0; k < n; k++) {
      var p = k, best = Math.abs(A[k][k]);
      for (i = k + 1; i < n; i++) if (Math.abs(A[i][k]) > best) { best = Math.abs(A[i][k]); p = i; }
      if (!(best > 1e-14)) return false;
      if (p !== k) { var t = A[p]; A[p] = A[k]; A[k] = t; }
      var rk = A[k], inv = 1 / rk[k];
      for (i = k + 1; i < n; i++) {
        var ri = A[i];
        if (ri[k] === 0) continue;
        var f = ri[k] * inv;
        for (j = k + 1; j <= n; j++) ri[j] -= f * rk[j];
      }
    }
    for (i = n - 1; i >= 0; i--) {
      var s = A[i][n], ra = A[i];
      for (j = i + 1; j < n; j++) s -= ra[j] * X[j];
      X[i] = s / ra[i];
    }
    return true;
  }

  /* ---------------------------------------------------------------- one sub-step */
  /* Tries to advance by dt. Returns null when dt is too long (state restored), else the core's result. */
  function attempt(st, dt, src, heat, stirOn, force) {
    var sys = st.sys, P0 = sys.P, i, e, k, c;
    var h0 = new Float64Array(NN), m0 = new Float64Array(NN), rho0 = new Float64Array(NN);
    for (i = 0; i < NN; i++) { h0[i] = sys.nodes[i].h; rho0[i] = RHO(h0[i], P0); m0[i] = rho0[i] * NODES[i].V; }
    var walls = sys.nodes.map(function (n) { return n.wall ? n.wall.T.slice() : null; });
    var M0 = sys.M_total, t0 = sys.simTime, hold0 = sys._ceilHold, ex = sys.extraMass, ex0 = ex ? ex(P0) : 0;
    function restore() {
      sys.P = P0; sys.M_total = M0; sys.simTime = t0; sys._ceilHold = hold0; sys.beyond_model = false;
      for (var j = 0; j < NN; j++) { sys.nodes[j].h = h0[j]; if (walls[j]) sys.nodes[j].wall.T = walls[j].slice(); }
    }
    var srcM = new Float64Array(NN), E0 = new Float64Array(NN);        /* E0: kJ into the node that no edge brings */
    for (i = 0; i < NN; i++) E0[i] = heat[i] * dt - st.eDebt[i];
    src.forEach(function (s) { srcM[s.n] += s.mdot * dt; E0[s.n] += dt * s.mdot * (s.h - h0[s.n]); });
    for (i = 0; i < NN; i++) {                                         /* steel, so that the linear system knows it */
      var w = sys.nodes[i].wall;
      if (w) E0[i] += dt * CORE.wallG0(w, st.flowFrac, W.quality(h0[i], P0)) * (w.T[0] - TFH(h0[i], P0));
    }
    var up = NI.upper_plenum, de = NI.dead, stir = stirOn;
    E0[up] += dt * stir * (h0[de] - h0[up]); E0[de] += dt * stir * (h0[up] - h0[de]);

    /* circle terms that do not change inside the sub-step */
    var col = rho0.slice();                                            /* column density */
    HEATED.concat([NI.rod_channels]).forEach(function (n) {
      /* a heated node's state is its outlet's; the column is the mean of what enters and what leaves,
       * or the core's thermal center would sit half a core too low (4.2: only 1 ft to spare) */
      var into = EDGES[EI[NODES[n].id + '_in']], out = EDGES[EI[NODES[n].id + '_out']];
      var don = st.q[EI[into.id]] > 0 ? into.from : (st.q[EI[out.id]] < 0 ? out.to : n);
      col[n] = 0.5 * (rho0[n] + rho0[don]);
    });
    var buoy = BUOY.map(function (b) { var s = 0; for (var j = 0; j < NN; j++) s += b[j] * col[j]; return s; });

    var q = st.q.slice(), dhk = new Float64Array(NN), mk = m0.slice(), dPk = 0, corr = new Float64Array(NN);
    var surgeE = 0, surgeUsed = 0, surgeM = 0, r = null, iter, worst = 0;
    var f = new Float64Array(NE), fp = new Float64Array(NE), rh = new Float64Array(NN), rp = new Float64Array(NN);
    for (iter = 0; iter < NUM.ITER; iter++) {
      var Pk = P0 + dPk;
      for (i = 0; i < NN; i++) {
        var hk = h0[i] + dhk[i], rk = mk[i] / NODES[i].V;
        rh[i] = (RHO(hk + 0.5, Pk) - rk) / 0.5; rp[i] = (RHO(hk, Pk + 0.005) - rk) / 0.005;
      }
      var exk = ex ? ex(Pk) : 0, exp = ex ? (ex(Pk + 0.005) - exk) / 0.005 : 0;
      for (var turn = 0; turn < 4; turn++) {                           /* again if a flow changed direction */
        for (i = 0; i < NE; i++) {
          e = EDGES[i];
          var don = q[i] >= 0 ? e.from : e.to, rd = rho0[don], kk = e.k, g = 1;
          if (e.kind) { g = e.kind === 'gate' ? st.gates[e.loop].hot : st.gates[e.loop].cold; g = Math.max(g, D.GATE.shut_below); kk += D.GATE.k * (1 / (g * g) - 1); }
          var cc = FT_PA * kk * KGPM * KGPM / rd;                      /* Pa per (kg/s)^2 */
          f[i] = cc * q[i] * Math.abs(q[i]); fp[i] = 2 * cc * Math.abs(q[i]);
          if (e.kind === 'pump') {
            var pp = pumpPair(q[i] * KGPM / rd, st.speed[2 * e.loop], st.speed[2 * e.loop + 1]);
            f[i] -= rd * FT_PA * pp.H; fp[i] -= FT_PA * pp.slope * KGPM;
          }
        }
        for (i = 0; i < NQ; i++) A[i].fill(0);
        for (i = 0; i < NN; i++) {
          var Ai = A[i], a = NODES[i].V * rh[i] / m0[i];               /* kg per kJ into the node */
          Ai[NE] = NODES[i].V * rp[i] + a * 1000 * NODES[i].V;
          Ai[NQ] = m0[i] - st.mDebt[i] + srcM[i] - mk[i] + NODES[i].V * rh[i] * dhk[i] + NODES[i].V * rp[i] * dPk - a * (E0[i] + corr[i]);
          if (ex && i === st.surge) {
            Ai[NE] += exp; Ai[NQ] += ex0 - exk + exp * dPk - a * surgeE;
          }
        }
        for (i = 0; i < NE; i++) {
          e = EDGES[i];
          var F = e.from, T = e.to;
          A[F][i] += dt; A[T][i] -= dt;
          if (q[i] >= 0) A[T][i] += dt * (NODES[T].V * rh[T] / m0[T]) * (h0[F] - h0[T]);
          else A[F][i] -= dt * (NODES[F].V * rh[F] / m0[F]) * (h0[T] - h0[F]);
        }
        for (c = 0; c < 4; c++) {
          var row = A[NN + c], li = c < 2 ? c : -1, L = c < 2 ? LOOPS[c] : '';
          var cold0 = c < 2 && st.gates[li].cold < D.GATE.shut_below, hot0 = c < 2 && st.gates[li].hot < D.GATE.shut_below;
          if (cold0 || hot0) {                                         /* one shut valve stops the loop; the open end still breathes. Both shut: 4.6, step 2 */
            row[EI[L + (cold0 ? '_cold_gate' : '_hot_gate')]] = 1; continue;
          }
          row[NQ] = buoy[c];
          for (k = 0; k < CIRCLES[c].length; k++) {
            var x = CIRCLES[c][k], j = x[0], s = x[1];
            row[j] += s * (EDGES[j].I / dt + fp[j]);
            row[NQ] += s * (EDGES[j].I / dt * st.q[j] - f[j] + fp[j] * q[j]);
          }
        }
        if (!solveLinear()) { restore(); return null; }
        var flip = false;
        for (i = 0; i < NE; i++) { if ((X[i] >= 0) !== (q[i] >= 0)) flip = true; q[i] = X[i]; }
        if (!flip) break;
      }
      /* the core divides by the old mass; energy is kept only if it is the new one. Hand it the difference. */
      var dP = X[NE], hx = new Float64Array(NN), dEin = E0.slice(), out = new Float64Array(NN), inn = new Float64Array(NN);
      for (i = 0; i < NE; i++) {
        var F2 = EDGES[i].from, T2 = EDGES[i].to, aq = Math.abs(q[i]) * dt;
        if (q[i] >= 0) { dEin[T2] += aq * (h0[F2] - h0[T2]); inn[T2] += aq; out[F2] += aq; }
        else { dEin[F2] += aq * (h0[T2] - h0[F2]); inn[F2] += aq; out[T2] += aq; }
      }
      var swept = false;
      for (i = 0; i < NN; i++) {
        if (inn[i] + Math.max(0, srcM[i]) > m0[i]) swept = true;
        var mNew = m0[i] - st.mDebt[i] + inn[i] - out[i] + srcM[i];
        if (ex && i === st.surge) { mNew -= ex(P0 + dP) - ex0; dEin[i] += surgeE; }
        if (!(mNew > 0.2 * m0[i])) swept = true;
        corr[i] = (m0[i] - mNew) * (dEin[i] + 1000 * NODES[i].V * dP) / Math.max(mNew, 1e-6);
      }
      if (swept && !force) { restore(); return null; }
      var flows = [], heats = {};
      for (i = 0; i < NE; i++) flows.push({ from: NODES[EDGES[i].from].id, to: NODES[EDGES[i].to].id, mdot: q[i] });
      flows.push({ from: 'upper_plenum', to: 'dead', mdot: stir }, { from: 'dead', to: 'upper_plenum', mdot: stir });
      for (i = 0; i < NN; i++) heats[NODES[i].id] = heat[i] + (corr[i] - st.eDebt[i] + (ex && i === st.surge ? surgeE : 0)) / dt;
      if (iter > 0) restore();
      r = CORE.step(sys, dt, {
        flows: flows, heats: heats, flowFrac: st.flowFrac, splitOnJump: !force,
        sources: src.map(function (s) { return { node: NODES[s.n].id, mdot: s.mdot, h: s.h }; })
      });
      if (r.held) { if (!force || r.splitWanted) { restore(); return null; } break; }
      dPk = sys.P - P0; worst = 0; surgeUsed = surgeE;
      surgeM = ex ? ex(sys.P) - ex0 : 0;                           /* kg that left through the surge line */
      for (i = 0; i < NN; i++) {
        dhk[i] = sys.nodes[i].h - h0[i]; mk[i] = NODES[i].V * RHO(sys.nodes[i].h, sys.P);
        hx[i] = mk[i] - (m0[i] - st.mDebt[i] + inn[i] - out[i] + srcM[i] - (ex && i === st.surge ? surgeM : 0));
        worst = Math.max(worst, Math.abs(hx[i]) / m0[i]);
      }
      if (ex) surgeE = surgeM < 0 ? -surgeM * ((st.surge_h === undefined ? h0[st.surge] : st.surge_h) - h0[st.surge]) : 0;
      if (worst < NUM.TOL) break;
    }
    if (!r.held && worst >= 100 * NUM.TOL && !force) { restore(); return null; }

    /* accept, and carry what did not balance. Per node, exactly:
     * d(m h) - V dP = heat in + sum(m_in h_donor) - m_out h, so the misses telescope instead of adding up. */
    r.iters = iter + 1; r.worst = worst;
    if (r.held) return r;
    var hs = st.surge_h === undefined ? h0[st.surge] : st.surge_h;
    for (i = 0; i < NN; i++) {
      var net = mk[i] - m0[i] + st.mDebt[i] - hx[i], Ein = dEin[i] + h0[i] * net;
      if (ex && i === st.surge) Ein += surgeE - surgeUsed;
      st.mDebt[i] = hx[i];
      st.eDebt[i] = mk[i] * (h0[i] + dhk[i]) - m0[i] * h0[i] - 1000 * NODES[i].V * dPk - Ein;
    }
    st.q = q;
    var L0 = st.ledger;
    for (i = 0; i < NN; i++) { L0.mass_kg += srcM[i]; L0.energy_kJ += heat[i] * dt; }
    src.forEach(function (z) { L0.energy_kJ += dt * z.mdot * z.h; });
    L0.energy_kJ -= surgeM * (surgeM < 0 ? hs : h0[st.surge]);
    st.surge_kgs = surgeM / dt;                                        /* + into the pressurizer */
    return r;
  }

  /* ---------------------------------------------------------------- step */
  function slew(x, order, dt, travel) {
    if (order === undefined || order === 'stop') return x;
    var to = order === 'open' ? 1 : order === 'shut' ? 0 : +order, d = dt / travel;
    if (!(to >= 0 && to <= 1)) throw new Error('nss_loop: gate order must be open, shut, stop or 0 to 1, not ' + order);
    return Math.abs(to - x) <= d ? to : x + (to > x ? d : -d);
  }
  function orZero(x) { return x === undefined ? 0 : x; }

  /* step(state, dt, drivers): advances by exactly dt.
   *   pumps [P1, P2 (port), P3, P4 (stbd)]: 'off' | 'half' | 'full'
   *   gates { port: { hot, cold }, stbd: {..} }: 'open' | 'shut' | 'stop' | 0..1
   *   Q_core_pass2_kW, Q_core_pass3_kW; Q_boiler_kW [port, stbd]: TAKEN from the water, each a number or 8 cell values
   *   flows [{ node, mdot, h }]: extra water, + in; without h it leaves at the node's own
   *   breaks [{ node, area_m2, P_mpa }]: openings to a fixed pressure, choked flow by pwr2's chokedFlux (3.4 item 2)
   *   surge_h: enthalpy of water coming out of the pressurizer */
  function step(st, dt, drv) {
    drv = drv || {};
    var sys = st.sys, spent = 0, n = 0, i, up = 0, dn = 0, forced = 0, iters = 0, last = null, jumpP = sys.P, solves = 0, bound = 0, brk = 0;
    if (drv.pumps) st.pumps = drv.pumps.slice();
    var target = st.pumps.map(speedOf), Pstart = sys.P;
    st.surge_h = drv.surge_h;
    var QB = drv.Q_boiler_kW || [0, 0], nt = D.CELLS.tubes;
    while (dt - spent > 1e-12) {
      if (st.beyond_model) break;
      var m = new Float64Array(NN), sw = new Float64Array(NN), src = [], cap = Math.min(NUM.H_MAX, dt - spent);
      for (i = 0; i < NN; i++) m[i] = NODES[i].V * RHO(sys.nodes[i].h, sys.P);
      for (i = 0; i < NE; i++) sw[st.q[i] >= 0 ? EDGES[i].to : EDGES[i].from] += Math.abs(st.q[i]);
      (drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); });
      brk = 0;
      (drv.breaks || []).forEach(function (b) {
        var nd = sys.nodes[NI[b.node]], g = RD.pwr2.break_.chokedFlux(nd.h, sys.P, b.P_mpa, false);
        addSrc(b.node, -g * b.area_m2); brk += g * b.area_m2;
      });
      for (i = 0; i < NN; i++) if (sw[i] > 0) cap = Math.min(cap, NUM.COURANT * m[i] / sw[i]);
      var h = Math.min(cap, st.hTry), speed0 = st.speed.slice(), gate0 = st.gates.map(function (g) { return { hot: g.hot, cold: g.cold }; }), r;
      if (dt - spent < 1.5 * h && dt - spent > h) h = (dt - spent) / 2;          /* no slivers */
      for (;;) {
        var last1 = h <= NUM.H_MIN;
        st.speed = speed0.map(function (x, k) {
          var t = target[k]; return t + (x - t) * Math.exp(-h / (t > x ? D.PUMP.tau_on_s : D.PUMP.tau_off_s));
        });
        st.gates = gate0.map(function (g, k) {
          var o = (drv.gates || {})[LOOPS[k]] || {};
          return { hot: slew(g.hot, o.hot, h, D.GATE.hot_travel_s), cold: slew(g.cold, o.cold, h, D.GATE.cold_travel_s) };
        });
        st.flowFrac = Math.abs(vesselFlow(st)) / RATED_KGS;
        var heat = new Float64Array(NN);
        heat[NI.pass2] = drv.Q_core_pass2_kW || 0; heat[NI.pass3] = drv.Q_core_pass3_kW || 0;
        for (i = 0; i < 2; i++) {
          for (var k = 1; k <= nt; k++) heat[NI[LOOPS[i] + '_tube_' + k]] = -(typeof QB[i] === 'object' ? orZero(QB[i][k - 1]) : orZero(QB[i]) / nt);
          heat[NI[LOOPS[i] + '_pump_leg']] = D.PUMP.heat_kW_each * (Math.pow(st.speed[2 * i], 3) + Math.pow(st.speed[2 * i + 1], 3));
        }
        var stir = D.DEAD_EXCHANGE_GPM * C.gpm * RHO(sys.nodes[NI.upper_plenum].h, sys.P) * Math.min(1, st.flowFrac);
        r = attempt(st, h, src, heat, stir, last1);
        if (r) break;
        st.speed = speed0; st.gates = gate0;
        if (last1) { st.beyond_model = true; r = { held: true, iters: 0 }; break; }
        h = Math.max(h / 2, NUM.H_MIN);
      }
      if (r.held) { st.beyond_model = true; last = r; break; }
      if (last1) forced++;
      /* the pressure has left the water table (0.002 to 18 MPa) even at the shortest sub-step: hold, and say so */
      if (last1 && r.envelopeExceeded) st.beyond_model = true;
      n++; iters = Math.max(iters, r.iters); solves += r.iters; bound += r.limiterBound; spent += h;
      st.hTry = Math.min(NUM.H_MAX, 1.6 * h);
      up = Math.max(up, sys.P - jumpP); dn = Math.min(dn, sys.P - jumpP); jumpP = sys.P; last = r;
    }
    st.simTime += dt;
    var out = read(st);
    out.dP = sys.P - Pstart; out.up_max_mpa = up; out.down_max_mpa = dn; out.subSteps = n; out.iterMax = iters; out.coreSteps = solves;
    out.forced = forced; out.limiterBound = bound; out.held = st.beyond_model; out.break_kgs = brk;
    return out;

    function addSrc(id, mdot, hh) {
      var a = NI[id];
      if (a === undefined) throw new Error('nss_loop: no node ' + id);
      if (!mdot) return;
      src.push({ n: a, mdot: mdot, h: hh === undefined || mdot < 0 ? sys.nodes[a].h : hh });
      if (mdot > 0) sw[a] += mdot; else sw[a] = Math.max(sw[a], -mdot);
    }
  }

  function vesselFlow(st) { return st.q[EI.port_cold_nozzle] + st.q[EI.stbd_cold_nozzle]; }

  /* what the assembler reads. Flows kg/s, signed along the normal direction; temperatures C. */
  function read(st) {
    var sys = st.sys, P = sys.P, T = {}, h = {}, F = {}, i;
    for (i = 0; i < NN; i++) { h[NODES[i].id] = sys.nodes[i].h; T[NODES[i].id] = TFH(sys.nodes[i].h, P); }
    for (i = 0; i < NE; i++) F[EDGES[i].id] = st.q[i];
    function pass(id, above, below) {                /* inlet: where the water comes from now */
      var a = F[id + '_in'], b = F[id + '_out'];
      return { flow: a, T_in: T[a >= 0 ? above : below], T_out: T[id], h_in: h[a >= 0 ? above : below], h_out: h[id], flow_out: b };
    }
    return {
      P: P, T: T, h: h, flow: F, vessel_flow: vesselFlow(st), flow_frac: vesselFlow(st) / RATED_KGS,
      pass2: pass('pass2', TOP, 'lower_plenum'), pass3: pass('pass3', 'lower_plenum', 'upper_plenum'),
      rod_channels: pass('rod_channels', 'lower_plenum', 'upper_plenum'), bypass_flow: F.bypass,
      loops: LOOPS.map(function (L, k) {
        var e = EI[L + '_cold_gate'], r0 = RHO(sys.nodes[NI[L + '_pump_leg']].h, P);
        var pp = pumpPair(st.q[e] * KGPM / r0, st.speed[2 * k], st.speed[2 * k + 1]);
        return { flow: st.q[e], T_hot: T[L + '_hot_reactor'], T_cold: T[L + '_cold_reactor'], T_boiler_in: T[L + '_hot_loop'],
                 T_boiler_out: T[L + '_outlet_head'], head_ft: pp.H, pump_gpm: [1000 * pp.q1, 1000 * pp.q2],
                 gate_hot: st.gates[k].hot, gate_cold: st.gates[k].cold };
      }),
      pump_speed: st.speed.slice(), surge_kgs: st.surge_kgs || 0, spray_drive: Math.max(0, vesselFlow(st) / RATED_KGS),
      mass_kg: sys.M_total, energy_kJ: CORE.internalEnergy(sys)
    };
  }

  RD.nss.loop = {
    create: create, step: step, read: read, NODES: NODES, EDGES: EDGES, LOOPS: LOOPS, CIRCLES: CIRCLES,
    RATED_KGS: RATED_KGS, NUM: NUM, pumpPair: pumpPair, network: network
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
