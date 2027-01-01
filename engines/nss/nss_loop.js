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
 * What is left over after a sub-step (mass and energy, per node) is owed to the next ones, so it cannot pile up. It is
 * repaid at a fixed rate, NUM.REPAY_S, never at once: a debt of a 1,000 kg node pushed through a node of steam in
 * 0.1 ms is a flow that grows as 1/dt, and then halving the sub-step makes it worse, not better.
 *
 * COLD WATER INTO STEAM (D.QUENCH). A node is one well mixed state. Let cold water into superheated steam and the mix
 * SHRINKS: at 300 kJ/kg of superheat 1 kg in makes room for 1.7 more. A boiling mixture shrinks the same way at low pressure,
 * and the rule acts there too. In the node's mass balance the inflow then has the
 * wrong sign: a node that needs a little water has no solution at any sub-step (assume inflow, get outflow, and back),
 * and pass 3 drying out in a 3 in break froze the plant. Instant mixing is what is wrong. So where the shrinking passes
 * QUENCH.share of the water's own mass, the rest of its cold waits in st.unmixed (kJ, real energy, in the books) and
 * reaches the steam at QUENCH.tau_s. Water from outside (flows) obeys the same rule. What leaves carries its share of the
 * waiting cold, but is never colder than the coldest water that came in (st.coldest). Below that share nothing is changed.
 * STEEL is kept here, not in the core: a node may touch several walls, and each wall sees its own loop's flow.
 *
 * PRESSURE ZONES (4.6). Both gate valves of a loop shut: its nodes beyond them become a system of their own, with their own
 * pressure and mass (st.zone[loop] = { P, M }; null while the loop shares the reactor side). st.sys is then the reactor side:
 * its P and M_total, but still the list of ALL nodes. The one linear system gets one more pressure, and that loop's circle is
 * replaced by two rows, one per gate valve: what it passes at the pressures the sub-step ENDS with, so nothing can ring. The
 * core then solves each zone by itself. The cold gate's edge carries the bypass (PR-10V, PR-11V) while the valve is shut.
 * The zones meet again when a valve is open and the pressures are within ZONE.merge_psi: see join(). A loop never split runs
 * exactly the step it ran before zones. What the crew lets into a shut loop (pump flush, SL-121V) is an ordinary flow. */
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
    H_MIN: 1e-4,           /* s: refused at this length, the plant holds on its last good state; r.shortest counts those taken */
    DP_MAX: 0.2,           /* MPa per sub-step: past it the sub-step is halved */
    ITER: 8, TOL: 1e-4,    /* node mass balance, share of node mass: iterate until under TOL */
    MISS_MAX: 1e-2,        /* past this a sub-step is refused, whatever its length */
    OWED_S: 10,            /* s: owed surge heat that finds its node already as hot as surge_h still goes in, at this pace */
    REPAY_S: 0.02,         /* s, time to repay a node's leftover mass and energy */
    GATE_TOL: 0.01, GATE_PA: 50,   /* a split loop's gates: pressure across settled to 1 %; Pa under which flow goes as pressure, not its root */
    CORE_ITER: 18          /* halvings of the core's pressure bracket */
  };

  /* ---------------------------------------------------------------- layout, once */
  var NODES = [], EDGES = [], NI = {}, EI = {}, TOP = 'shield_' + D.CELLS.pass1;
  function node(id, V_ft3, z_ft, zone) {
    NI[id] = NODES.length; NODES.push({ id: id, V: V_ft3 * C.ft3, z: z_ft * C.ft, zone: zone });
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
    for (i = 1; i <= n1; i++) node('shield_' + i, V.pass1 / n1, (z1(i - 1) + z1(i)) / 2, 'reactor');
    var mid = (Z.core_bottom + Z.core_top) / 2;
    node('pass2', V.pass2, mid, 'reactor');
    node('lower_plenum', V.lower_plenum, Z.core_bottom, 'reactor');
    node('pass3', V.pass3, mid, 'reactor');
    node('rod_channels', V.rod_channels, mid, 'reactor');
    node('upper_plenum', V.upper_plenum, Z.hot_nozzle, 'reactor');
    node('dead', V.dead, Z.hot_nozzle, 'reactor');
    for (i = 1; i < n1; i++) edge('shield_' + i, 'shield_' + i, 'shield_' + (i + 1), 0, D.VESSEL_INERTIA.pass1 / n1, z1(i));
    var top = TOP, kv = D.PUMP.vessel_loss, sh = D.VESSEL_LOSS_SHARE;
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
      node(p + 'hot_reactor', V.hot_reactor, Z.hot_nozzle, 'reactor');
      node(p + 'hot_loop', V.hot_loop, (Z.hot_nozzle + Z.boiler) / 2, L);
      for (i = 1; i <= nt; i++) node(p + 'tube_' + i, V.tubes / nt, Z.boiler, L);
      node(p + 'outlet_head', V.outlet_head, Z.boiler, L);
      node(p + 'pump_leg', V.pump_leg, (Z.boiler + Z.cold_nozzle) / 2, L);
      node(p + 'cold_reactor', V.cold_reactor, Z.cold_nozzle, 'reactor');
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
  var NN = NODES.length, NE = EDGES.length;
  /* zone number of each node: 0 reactor side, 1 port, 2 starboard */
  var ZI = NODES.map(function (n) { return LOOPS.indexOf(n.zone) + 1; });
  var GATE_OF = {}; EDGES.forEach(function (e, i) { if (e.kind) GATE_OF[i] = true; });
  function zoneOf(st, k) { return st.zone ? st.zone[k] : null; }           /* a state saved before zones has none */
  function nodeP(st, i) { var z = ZI[i] ? zoneOf(st, ZI[i] - 1) : null; return z ? z.P : st.sys.P; }
  function isShut(st, k) { return st.gates[k].hot < D.GATE.shut_below && st.gates[k].cold < D.GATE.shut_below; }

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
  /* part -> nodes it touches; a part missing from the chosen set is not there */
  var TOUCHES = (function () {
    var o = { shields: [], internals_lower: ['lower_plenum'], internals_upper: ['upper_plenum'],
              vessel_wall: [], vessel_wall_upper: ['upper_plenum'], vessel_head: ['upper_plenum'] };
    for (var i = 1; i <= D.CELLS.pass1; i++) { o.shields.push('shield_' + i); o.vessel_wall.push('shield_' + i); }
    return o;
  })();
  /* the film at rated flow belongs to the place: tube, shield annulus or plenum (D.FILM_AT) */
  function filmOf(p) {
    if (!p.film) return D.FILM;
    var f = {}; for (var k in D.FILM) f[k] = D.FILM[k];
    f.h_rated_W_m2K = D.FILM_AT[p.film]; return f;
  }
  function wallSpec(p, share) {
    var M = D.MATERIAL, Cm = p.C * C.btuF * share, h = filmOf(p).h_rated_W_m2K, A, t, T = D.TUBES, m = M[p.mat || 'stainless'];
    if (p.t_in) { t = p.t_in * C.inch; A = Cm / M.cp / m.rho / t; }              /* real thickness, 4.5 */
    else if (p.tau) {                                /* area and thickness that give the lump's own lag */
      var g = Cm / p.tau; A = g * 1000 / D.STEEL.film_share / h; t = 2 * m.k * A * (1 - D.STEEL.film_share) / (g * 1000);
    } else { t = (T.od_in - T.id_in) / 2 * C.inch; A = Math.PI * T.id_in * C.inch * T.L_ft * C.ft * T.n * share; }
    return { M_kg: Cm / M.cp, cp: M.cp, k: m.k, A_m2: A, t_m: t, lumps: p.n || 1 };
  }
  function buildSteel(set, T) {                      /* T: node temperatures; steel starts at its water's */
    var S = D.STEEL[set], out = [];
    if (!S) throw new Error('nss_loop: steel must be counted, k_total or none, not ' + set);
    function put(part, id, share, loop) {
      out.push({ part: part, n: NI[id], loop: loop, w: CORE.buildWall(wallSpec(S[part], share), T[NI[id]], filmOf(S[part])), Q: 0, G: 0 });
    }
    for (var part in TOUCHES) if (S[part]) TOUCHES[part].forEach(function (id) { put(part, id, 1 / TOUCHES[part].length, -1); });
    LOOPS.forEach(function (L, li) {
      ['hot_reactor', 'hot_loop', 'outlet_head', 'pump_leg', 'cold_reactor'].forEach(function (p) { if (S[p]) put(p, L + '_' + p, 1, li); });
      for (var i = 1; i <= D.CELLS.tubes; i++) put('tubes', L + '_tube_' + i, 1 / D.CELLS.tubes, li);
    });
    return out;
  }
  /* heat from each wall over dt, at the state now. The water relaxes toward the wall and may not pass it, so in a node
   * of little steam the exact exponential is used, not the first step of it. In boiling water the temperature stands. */
  function steelHeat(st, dt, E) {
    var sys = st.sys;
    st.steel.forEach(function (x) {
      var P = nodeP(st, x.n), h = sys.nodes[x.n].h, v = W.quality(h, P), Tf = TFH(h, P), dT = x.w.T[0] - Tf;
      var fr = x.loop < 0 ? st.flowFrac : 2 * Math.abs(st.q[EI[LOOPS[x.loop] + '_tubes_out']]) / RATED_KGS;
      x.G = CORE.wallG0(x.w, fr, v);
      var z = v > 0 && v < 1 ? 0 : x.G * dt / (NODES[x.n].V * RHO(h, P) * CORE.cpLocal(h, P, Tf));
      x.Q = x.G * dT * (z > 1e-6 ? (1 - Math.exp(-z)) / z : 1);
      E[x.n] += x.Q * dt;
    });
  }
  function steelSoak(st, dt) {                       /* the wall's side of the same heat, once the sub-step is accepted */
    st.steel.forEach(function (x) {
      var w = x.w, T = w.T, n = w.n, prev = -x.Q, i, next;
      for (i = 0; i < n; i++) {                      /* prev: kW entering this layer from the inside */
        next = i < n - 1 ? w.Gc * (T[i] - T[i + 1]) : 0;
        T[i] += (prev - next) * dt / w.C; prev = next;
      }
    });
  }
  function steelEnergy(st) { return st.steel.reduce(function (a, x) { return a + x.w.C * x.w.T.reduce(function (b, t) { return b + t; }, 0); }, 0); }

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
   *   steel 'counted' (default) | 'k_total' | 'none' (4.5)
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
      return { id: id, V: n.V, h: h };
    });
    var sys = CORE.createSystem({ nodes: nodes, P: P, iterCap: NUM.CORE_ITER, wallFilm: D.FILM,
                                  P_jump_max: NUM.DP_MAX, extraMass: o.extraMass });
    var gates = LOOPS.map(function (L) { var g = (o.gates || {})[L] || {}; return { hot: g.hot === undefined ? 1 : g.hot, cold: g.cold === undefined ? 1 : g.cold }; });
    var st = {
      sys: sys, pumps: pumps, speed: speeds, gates: gates, surge: NI[o.surge_node || 'stbd_hot_reactor'],
      q: new Float64Array(NE), dq: null, mDebt: new Float64Array(NN), eDebt: new Float64Array(NN), unmixed: new Float64Array(NN),
      coldest: new Float64Array(NN).fill(Infinity),  /* enthalpy of the coldest water whose cold still waits in the node */
      steel: o.steel === 'none' ? [] : buildSteel(o.steel || 'counted', nodes.map(function (n) { return TFH(n.h, P); })),
      zone: [null, null], hTry: NUM.H_MAX, simTime: 0, exHeld: null, owed_kJ: 0, surge_kg: 0, surge_kJ: 0, beyond_model: false,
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

  /* ---------------------------------------------------------------- pressure zones (4.6) */
  function massAt(st, i, P) { return NODES[i].V * RHO(st.sys.nodes[i].h, P); }
  /* Both valves have just shut: same water, same pressure, two systems. A node may still owe a little mass (st.mDebt), and the
   * debts of ONE system have to sum to nothing: the loop's sum is handed over the valve as water of its own node. */
  function split(st, k) {
    var i, M = 0, owe = 0, a = NI[LOOPS[k] + '_pump_leg'], b = NI[LOOPS[k] + '_cold_reactor'], P = st.sys.P;
    for (i = 0; i < NN; i++) if (ZI[i] === k + 1) { M += massAt(st, i, P); owe += st.mDebt[i]; }
    var hx = st.sys.nodes[owe > 0 ? a : b].h;
    st.mDebt[a] -= owe; st.mDebt[b] += owe; st.eDebt[a] -= owe * hx; st.eDebt[b] += owe * hx;
    if (!st.zone) st.zone = [null, null];
    st.zone[k] = { P: P, M: M, hold: 0 };
    st.sys.M_total -= M;
  }
  /* The valve is open and the pressures have met, to ZONE.merge_psi. Every node goes to one pressure as if squeezed without
   * heat, and the pressure is the one that keeps the total mass. A node then holds a little more or less than it should: that is
   * booked in the debts and moves as water in the next sub-steps, so nothing is made or lost. */
  function join(st, k) {
    var sys = st.sys, z = st.zone[k], ex = sys.extraMass, i, M = sys.M_total + z.M, m = [], P0 = [], h0 = [];
    for (i = 0; i < NN; i++) { P0.push(nodeP(st, i)); m.push(massAt(st, i, P0[i])); h0.push(sys.nodes[i].h); }
    function hAt(i, P) { return h0[i] + 1000 * NODES[i].V / m[i] * (P - P0[i]); }
    function live(i) { return !ZI[i] || ZI[i] === k + 1 || !zoneOf(st, ZI[i] - 1); }    /* the other loop may still be shut */
    var lo = Math.min(sys.P, z.P), hi = Math.max(sys.P, z.P), P = lo;
    for (var n = 0; n < 60 && hi - lo > 0; n++) {
      P = 0.5 * (lo + hi);
      var sum = ex ? ex(P) : 0;
      for (i = 0; i < NN; i++) if (live(i)) sum += NODES[i].V * RHO(hAt(i, P), P);
      if (sum > M) hi = P; else lo = P;
    }
    for (i = 0; i < NN; i++) if (live(i)) {
      var h1 = hAt(i, P), m1 = NODES[i].V * RHO(h1, P);
      sys.nodes[i].h = h1; st.mDebt[i] += m1 - m[i]; st.eDebt[i] += m1 * h1 - m[i] * h0[i] - 1000 * NODES[i].V * (P - P0[i]);
    }
    if (ex) {
      var s = st.surge, out = ex(P) - st.exHeld, hs = out < 0 && st.surge_h !== undefined ? st.surge_h : h0[s];
      st.mDebt[s] += out; st.eDebt[s] += out * hs;
      st.surge_kg += out; st.surge_kJ += out * hs; st.ledger.energy_kJ -= out * hs; st.exHeld = ex(P);
    }
    sys.P = P; sys.M_total = M; st.zone[k] = null;
  }
  function zones(st, after) {                        /* after: an accepted sub-step has just ended */
    for (var k = 0; k < 2; k++) {
      if (!zoneOf(st, k)) { if (isShut(st, k)) split(st, k); }
      else if (after && !isShut(st, k) && Math.abs(st.zone[k].P - st.sys.P) < D.ZONE.merge_psi * C.psi) join(st, k);
    }
  }

  /* ---------------------------------------------------------------- the linear system */
  var A = [], X = new Float64Array(NE + 3);          /* all edge flows, and one to three pressures */
  for (var ar = 0; ar < NE + 3; ar++) A.push(new Float64Array(NE + 4));
  function solveLinear(n) {
    var i, j, k;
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
  function attempt(st, dt, src, heat, stirOn, dPs) {
    var sys = st.sys, P0 = sys.P, i, e, k, c;
    /* cz: which pressure each node lives at, 0 the reactor side; Pz: those pressures at the start; own: loop -> its number, or 0 */
    var own = [0, 0], Pz = [P0], cz = new Uint8Array(NN), zone0 = [null, null];
    for (k = 0; k < 2; k++) if (zoneOf(st, k)) { zone0[k] = { P: st.zone[k].P, M: st.zone[k].M, hold: st.zone[k].hold }; own[k] = Pz.length; Pz.push(zone0[k].P); }
    var nP = Pz.length, NQ = NE + nP;
    if (nP > 1) for (i = 0; i < NN; i++) cz[i] = ZI[i] ? own[ZI[i] - 1] : 0;
    var h0 = new Float64Array(NN), m0 = new Float64Array(NN), rho0 = new Float64Array(NN);
    for (i = 0; i < NN; i++) { h0[i] = sys.nodes[i].h; rho0[i] = RHO(h0[i], Pz[cz[i]]); m0[i] = rho0[i] * NODES[i].V; }
    var M0 = sys.M_total, t0 = sys.simTime, hold0 = sys._ceilHold, ex = sys.extraMass, ex0 = !ex ? 0 : st.exHeld !== null ? st.exHeld : ex.held ? ex.held() : ex(P0);
    function restore() {
      sys.P = P0; sys.M_total = M0; sys.simTime = t0; sys._ceilHold = hold0; sys.beyond_model = false;
      for (var j = 0; j < NN; j++) sys.nodes[j].h = h0[j];
      for (j = 0; j < 2; j++) if (own[j]) { st.zone[j].P = zone0[j].P; st.zone[j].M = zone0[j].M; st.zone[j].hold = zone0[j].hold; }
    }
    function no(why) { restore(); st.refused = why; return null; }
    var srcM = new Float64Array(NN), E0 = new Float64Array(NN);        /* E0: kJ into the node that no edge brings */
    var part = Math.min(1, dt / NUM.REPAY_S), mD = new Float64Array(NN), eD = new Float64Array(NN), Qs = new Float64Array(NN);
    for (i = 0; i < NN; i++) { mD[i] = part * st.mDebt[i]; eD[i] = part * st.eDebt[i]; }
    steelHeat(st, dt, Qs);
    var due = Math.min(1, dt / D.QUENCH.tau_s), rel = new Float64Array(NN), wait = new Float64Array(NN);
    /* what leaves a node takes its share of the unmixed cold along: hd is the enthalpy it carries */
    var hd = new Float64Array(NN);
    for (i = 0; i < NN; i++) hd[i] = st.unmixed[i] < 0 ? Math.max(h0[i] + st.unmixed[i] / m0[i], Math.min(st.coldest[i], h0[i])) : h0[i];
    /* cold (kJ/kg) that water from `don` brings into `to` within this sub-step */
    var sl = new Float64Array(NN);
    for (i = 0; i < NN; i++) {
      sl[i] = (RHO(h0[i] + 0.5, Pz[cz[i]]) - rho0[i]) / 0.5 / rho0[i];
      /* waiting cold comes in at tau_s, and no faster than would draw QUENCH.share of the node's mass in that time */
      rel[i] = due * Math.max(st.unmixed[i], -D.QUENCH.share * m0[i] / Math.max(-sl[i], 1e-9));
      E0[i] = heat[i] * dt + Qs[i] - eD[i] + rel[i];
    }
    function brings(don, to) { return mixes(hd[don] - h0[to], to); }
    function mixes(d, to) {                                            /* d: enthalpy of the water less the node's */
      var kap = sl[to] * d;                      /* kg of new room per kg let in, less the kg itself */
      return kap > D.QUENCH.share ? d * D.QUENCH.share / kap : d;
    }
    var extra = new Float64Array(NN), fwd = new Float64Array(NE), bwd = new Float64Array(NE);
    for (i = 0; i < NE; i++) { fwd[i] = brings(EDGES[i].from, EDGES[i].to); bwd[i] = brings(EDGES[i].to, EDGES[i].from); }
    src.forEach(function (s) { srcM[s.n] += s.mdot * dt; s.d = s.h - h0[s.n]; s.b = s.mdot > 0 ? mixes(s.d, s.n) : s.d; E0[s.n] += dt * s.mdot * s.b; });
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

    var q = st.q.slice(), dhk = new Float64Array(NN), mk = m0.slice(), dPz = [0, 0, 0], dPk = 0, corr = new Float64Array(NN);
    var surgeE = 0, surgeUsed = 0, surgeM = 0, r = null, iter, worst = 0;
    var f = new Float64Array(NE), fp = new Float64Array(NE), rh = new Float64Array(NN), rp = new Float64Array(NN);
    /* a split loop's gates: pressure across each at the end of the sub-step, as last guessed. Pa, from -> to. The pump's head
     * stands on the bypass only: across an open valve the loop has one pressure, as it has when it is not split */
    var across = {}, byp = {}, headL = [0, 0];
    for (k = 0; k < 2; k++) if (own[k]) {
      headL[k] = pumpPair(0, st.speed[2 * k], st.speed[2 * k + 1]).H * FT_PA * rho0[NI[LOOPS[k] + '_pump_leg']];
      across[EI[LOOPS[k] + '_hot_gate']] = 1e6 * (P0 - Pz[own[k]]); across[EI[LOOPS[k] + '_cold_gate']] = 1e6 * (Pz[own[k]] - P0);
      byp[k] = across[EI[LOOPS[k] + '_cold_gate']] + headL[k];
    }
    for (iter = 0; iter < NUM.ITER; iter++) {
      var Pk;
      for (i = 0; i < NN; i++) {
        Pk = Pz[cz[i]] + dPz[cz[i]];
        var hk = h0[i] + dhk[i], rk = mk[i] / NODES[i].V;
        rh[i] = (RHO(hk + 0.5, Pk) - rk) / 0.5; rp[i] = (RHO(hk, Pk + dPs) - rk) / dPs;
      }
      Pk = P0 + dPk;
      var exk = ex ? ex(Pk) : 0, exp = ex ? (ex(Pk + dPs) - exk) / dPs : 0;
      for (var turn = 0; turn < (nP > 1 ? 30 : 4); turn++) {           /* again if a flow changed direction, or a split loop's gate its share */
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
          Ai[NE + cz[i]] = NODES[i].V * rp[i] + a * 1000 * NODES[i].V;
          Ai[NQ] = m0[i] - mD[i] + srcM[i] - mk[i] + NODES[i].V * rh[i] * dhk[i] + NODES[i].V * rp[i] * dPz[cz[i]] - a * (E0[i] + corr[i]);
          if (ex && i === st.surge) {
            Ai[NE] += exp; Ai[NQ] += ex0 - exk + exp * dPk - a * surgeE;
          }
        }
        for (i = 0; i < NE; i++) {
          e = EDGES[i];
          var F = e.from, T = e.to;
          A[F][i] += dt; A[T][i] -= dt;
          if (q[i] >= 0) A[T][i] += dt * (NODES[T].V * rh[T] / m0[T]) * fwd[i];
          else A[F][i] -= dt * (NODES[F].V * rh[F] / m0[F]) * bwd[i];
        }
        for (c = 0; c < 4; c++) {
          var row = A[NN + c], li = c < 2 ? c : -1, L = c < 2 ? LOOPS[c] : '';
          var cold0 = c < 2 && st.gates[li].cold < D.GATE.shut_below, hot0 = c < 2 && st.gates[li].hot < D.GATE.shut_below;
          if (c < 2 && own[li]) { gateRows(li, row, A[NN + 3 + own[li]]); continue; }
          if (cold0 || hot0) {                                         /* one shut valve stops the loop; the open end still breathes */
            row[EI[L + (cold0 ? '_cold_gate' : '_hot_gate')]] = 1; continue;
          }
          row[NQ] = buoy[c];
          for (k = 0; k < CIRCLES[c].length; k++) {
            var x = CIRCLES[c][k], j = x[0], s = x[1];
            row[j] += s * (EDGES[j].I / dt + fp[j]);
            row[NQ] += s * (EDGES[j].I / dt * st.q[j] - f[j] + fp[j] * q[j]);
          }
        }
        if (!solveLinear(NQ)) return no('no solution');
        var flip = false;
        for (k = 0; k < 2; k++) if (own[k]) {
          var hg = EI[LOOPS[k] + '_hot_gate'], cg = EI[LOOPS[k] + '_cold_gate'], d1 = 1e6 * (Pz[own[k]] + X[NE + own[k]] - P0 - X[NE]);
          if (Math.abs(d1 - across[cg]) > Math.max(NUM.GATE_TOL * Math.abs(d1), NUM.GATE_PA)) flip = true;
          across[cg] = d1; across[hg] = -d1; byp[k] = d1 + headL[k];
        }
        for (i = 0; i < NE; i++) { if ((X[i] >= 0) !== (q[i] >= 0)) flip = true; q[i] = X[i]; }
        if (!flip) break;
      }
      /* the core divides by the old mass; energy is kept only if it is the new one. Hand it the difference. */
      wait.fill(0); extra.fill(0);
      var dP = X[NE], dz = [dP, X[NE + 1], X[NE + 2]], hx = new Float64Array(NN), dEin = E0.slice(), out = new Float64Array(NN), inn = new Float64Array(NN);
      for (i = 0; i < NE; i++) {
        var F2 = EDGES[i].from, T2 = EDGES[i].to, aq = Math.abs(q[i]) * dt;
        if (q[i] >= 0) { dEin[T2] += aq * fwd[i]; extra[T2] += aq * (fwd[i] - h0[F2] + h0[T2]); wait[T2] += aq * (hd[F2] - h0[T2] - fwd[i]); wait[F2] -= aq * (hd[F2] - h0[F2]); inn[T2] += aq; out[F2] += aq; }
        else { dEin[F2] += aq * bwd[i]; extra[F2] += aq * (bwd[i] - h0[T2] + h0[F2]); wait[F2] += aq * (hd[T2] - h0[F2] - bwd[i]); wait[T2] -= aq * (hd[T2] - h0[T2]); inn[F2] += aq; out[T2] += aq; }
      }
      src.forEach(function (z) {
        if (z.mdot < 0) wait[z.n] += dt * z.mdot * (hd[z.n] - h0[z.n]);
        else { wait[z.n] += dt * z.mdot * (z.d - z.b); extra[z.n] += dt * z.mdot * (z.b - z.d); }
      });
      var swept = false;
      for (i = 0; i < NN; i++) {
        if (inn[i] + Math.max(0, srcM[i]) > m0[i]) swept = true;
        var mNew = m0[i] - mD[i] + inn[i] - out[i] + srcM[i];
        if (ex && i === st.surge) { mNew -= ex(P0 + dP) - ex0; dEin[i] += surgeE; }
        if (!(mNew > 0.2 * m0[i])) swept = true;
        corr[i] = (m0[i] - mNew) * (dEin[i] + 1000 * NODES[i].V * dz[cz[i]]) / Math.max(mNew, 1e-6);
      }
      if (swept) return no('node swept');
      var flows = [], heats = {};
      for (i = 0; i < NE; i++) flows.push({ from: NODES[EDGES[i].from].id, to: NODES[EDGES[i].to].id, mdot: q[i] });
      flows.push({ from: 'upper_plenum', to: 'dead', mdot: stir }, { from: 'dead', to: 'upper_plenum', mdot: stir });
      for (i = 0; i < NN; i++) heats[NODES[i].id] = heat[i] + (Qs[i] + corr[i] - eD[i] + rel[i] + extra[i] + (ex && i === st.surge ? surgeE : 0)) / dt;
      if (iter > 0) restore();
      var inlets = src.map(function (s) { return { node: NODES[s.n].id, mdot: s.mdot, h: s.h, n: s.n }; });
      r = nP > 1 ? byZone(flows, heats, inlets) : CORE.step(sys, dt, { flows: flows, heats: heats, splitOnJump: true, sources: inlets });
      if (r.held) return no(r.splitWanted ? 'pressure jump' : 'outside the water table');
      if (r.envelopeExceeded || r.enthalpyClamped) return no('outside the water table');
      dPk = sys.P - P0; dPz[0] = dPk; for (k = 0; k < 2; k++) if (own[k]) dPz[own[k]] = st.zone[k].P - Pz[own[k]];
      worst = 0; surgeUsed = surgeE;
      surgeM = ex ? ex(sys.P) - ex0 : 0;                           /* kg that left through the surge line */
      for (i = 0; i < NN; i++) {
        dhk[i] = sys.nodes[i].h - h0[i]; mk[i] = NODES[i].V * RHO(sys.nodes[i].h, Pz[cz[i]] + dPz[cz[i]]);
        hx[i] = mk[i] - (m0[i] - mD[i] + inn[i] - out[i] + srcM[i] - (ex && i === st.surge ? surgeM : 0));
        worst = Math.max(worst, Math.abs(hx[i]) / m0[i]);
      }
      if (ex) surgeE = surgeM < 0 ? -surgeM * ((st.surge_h === undefined ? h0[st.surge] : st.surge_h) - h0[st.surge]) : 0;
      if (worst < NUM.TOL) break;
    }
    if (!(worst < NUM.MISS_MAX)) return no('mass balance');

    /* accept, and carry what did not balance. Per node, exactly:
     * d(m h) - V dP = heat in + sum(m_in h_donor) - m_out h, so the misses telescope instead of adding up. */
    r.iters = iter + 1; r.worst = worst;
    var hs = st.surge_h === undefined ? h0[st.surge] : st.surge_h;
    for (i = 0; i < NN; i++) {
      var net = mk[i] - m0[i] + mD[i] - hx[i], Ein = dEin[i] + h0[i] * net;
      if (ex && i === st.surge) Ein += surgeE - surgeUsed;
      st.unmixed[i] += wait[i] - rel[i];
      st.mDebt[i] += hx[i] - mD[i];
      st.eDebt[i] += -eD[i] + mk[i] * (h0[i] + dhk[i]) - m0[i] * h0[i] - 1000 * NODES[i].V * dPz[cz[i]] - Ein;
    }
    for (i = 0; i < NE; i++) {
      var to = q[i] >= 0 ? EDGES[i].to : EDGES[i].from, fr = q[i] >= 0 ? EDGES[i].from : EDGES[i].to;
      if (hd[fr] - h0[to] < (q[i] >= 0 ? fwd[i] : bwd[i])) st.coldest[to] = Math.min(st.coldest[to], hd[fr]);
    }
    src.forEach(function (z) { if (z.mdot > 0 && z.d < z.b) st.coldest[z.n] = Math.min(st.coldest[z.n], z.h); });
    for (i = 0; i < NN; i++) if (!(st.unmixed[i] < -1e-6)) st.coldest[i] = Infinity;
    st.q = q;
    steelSoak(st, dt);
    var L0 = st.ledger;
    for (i = 0; i < NN; i++) { L0.mass_kg += srcM[i]; L0.energy_kJ += heat[i] * dt; }
    src.forEach(function (z) { var e1 = dt * z.mdot * (z.mdot < 0 ? hd[z.n] : z.h); L0.energy_kJ += e1; if (z.brk) { st.break_kJ -= e1; st.break_kg -= dt * z.mdot; } });
    var surgeH = surgeM * (surgeM < 0 ? hs : hd[st.surge]);            /* + into the pressurizer */
    if (ex && surgeM > 0) st.unmixed[st.surge] -= surgeM * (hd[st.surge] - h0[st.surge]);
    L0.energy_kJ -= surgeH;
    st.surge_kg += surgeM; st.surge_kJ += surgeH;
    st.exHeld = ex ? ex(sys.P) : null;                                 /* only an accepted sub-step moves it */
    return r;

    /* What a split loop's two gates pass: flow = Y x pressure across at the END of the sub-step, Y from the last guess of that
     * pressure. Such a flow can bring the two together but never carry them past each other, however long the sub-step. */
    function gateRows(li, hot, cold) {
      var zn = NE + own[li], hgI = EI[LOOPS[li] + '_hot_gate'], cgI = EI[LOOPS[li] + '_cold_gate'];
      function open(id, x, extraK) {
        if (x < D.GATE.shut_below) return 0;
        var dd = across[id], up = dd >= 0 ? EDGES[id].from : EDGES[id].to, kk = EDGES[id].k + extraK + D.GATE.k * (1 / (x * x) - 1);
        return 1 / Math.sqrt(FT_PA * kk * KGPM * KGPM / rho0[up] * (Math.abs(dd) + NUM.GATE_PA));
      }
      var y = open(hgI, st.gates[li].hot, 0) * 1e6;                    /* kg/s per MPa, hot_reactor -> hot_loop */
      hot[hgI] = 1; hot[NE] = -y; hot[zn] = y; hot[NQ] = y * (P0 - Pz[own[li]]);
      y = open(cgI, st.gates[li].cold, D.PUMP.loop_loss * D.LOOP.loss.cold_nozzle) * 1e6;
      var rl = rho0[EDGES[cgI].from], B = D.ZONE, yb = byp[li] > 0 ? 1e6 * B.bypass_gpm * C.gpm * Math.sqrt(rl * rl / (B.bypass_psi * C.psi * 1e6) / (byp[li] + NUM.GATE_PA)) : 0;
      cold[cgI] = 1; cold[zn] = -(y + yb); cold[NE] = y + yb; cold[NQ] = (y + yb) * (Pz[own[li]] - P0) + yb * headL[li] / 1e6;
    }
    /* the same step for the core, one system per zone; the nodes are the same objects, so their enthalpies move in place */
    function byZone(flows, heats, inlets) {
      var all = null, done = [];
      for (var c1 = 0; c1 < nP; c1++) {
        var li1 = own.indexOf(c1), ns = [], V = 0;
        for (var j = 0; j < NN; j++) if (cz[j] === c1) { ns.push(sys.nodes[j]); V += NODES[j].V; }
        var view = { nodes: ns, V_total: V, P: Pz[c1], extraMass: c1 ? null : ex, iterCap: sys.iterCap, P_jump_max: sys.P_jump_max,
                     simTime: t0, M_total: c1 ? zone0[li1].M : M0, _ceilHold: c1 ? zone0[li1].hold : hold0 };
        var mine = inlets.filter(function (s) { return cz[s.n] === c1; }), inside = [];
        flows.forEach(function (fl, j) {
          if (!GATE_OF[j] || cz[EDGES[j].from] === cz[EDGES[j].to]) { if (cz[NI[fl.from]] === c1) inside.push(fl); return; }
          var a = EDGES[j].from, b = EDGES[j].to, dn = fl.mdot >= 0 ? a : b;       /* over a gate valve: out of one system, into the other */
          if (cz[a] === c1) mine.push({ node: NODES[a].id, mdot: -fl.mdot, h: h0[dn] });
          if (cz[b] === c1) mine.push({ node: NODES[b].id, mdot: fl.mdot, h: h0[dn] });
        });
        var r1 = CORE.step(view, dt, { flows: inside, heats: heats, splitOnJump: true, sources: mine });
        if (r1.held || r1.envelopeExceeded || r1.enthalpyClamped) return r1;       /* the caller refuses and puts everything back */
        done.push(view);
        if (all) all.limiterBound += r1.limiterBound; else all = r1;
      }
      sys.P = done[0].P; sys.M_total = done[0].M_total; sys.simTime = done[0].simTime; sys._ceilHold = done[0]._ceilHold;
      for (var k1 = 0; k1 < 2; k1++) if (own[k1]) { var v1 = done[own[k1]]; st.zone[k1].P = v1.P; st.zone[k1].M = v1.M_total; st.zone[k1].hold = v1._ceilHold; }
      return all;
    }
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
   *   T_fuel_c [pass2, pass3]: the fuel's own temperatures, the limit for steam in the passes; what is kept: pass2.kept_kJ, pass3
   *   T_boiler_c [port, stbd]: the boilers' own temperatures. With them no tube cell is carried past its boiler, and what the
   *     cells could not take or give comes back as tube_kept_kJ, per cell, + for the boiler to keep
   *   flows [{ node, mdot, h }]: extra water, + in; without h it leaves at the node's own
   *   breaks [{ node, area_m2, P_mpa }]: openings to a fixed pressure, choked flow by pwr2's chokedFlux (3.4 item 2)
   *   surge_h: enthalpy of water coming out of the pressurizer
   *   surge_owed_kJ: heat of an outsurge larger than the surge line held, which surge_h did not tell (the pressurizer's
   *     surge_misfit_kJ of the step before); booked in the ledger at once, given to the surge node evenly over this
   *     step while the node is colder than surge_h, else over NUM.OWED_S. What waits is in energy_kJ and published as owed_kJ
   *   vessel_kg: mass the pressurizer took from or gave to anything but the surge line since the last step (spray in less
   *     relief out: its external_kg). The one entry for it; nobody else writes sys.M_total.
   * Returns read() and, over the step, surge_kg and surge_kJ (+ into the pressurizer, at the loop's own price),
   *   break_kJ and break_kg (out through the breaks), pump_kJ (pump heat),
   *   vessel_gap_kg (what the pressurizer says it holds less what the loop's books leave for it: near 0, or vessel_kg is wrong). */
  function step(st, dt, drv) {
    drv = drv || {};
    var sys = st.sys, spent = 0, n = 0, i, up = 0, dn = 0, forced = 0, gap = 0, iters = 0, jumpP = sys.P, worst = 0, keptBy = [0, 0], tubeKept = [new Array(D.CELLS.tubes).fill(0), new Array(D.CELLS.tubes).fill(0)], solves = 0, bound = 0, brk = 0, pumpE = 0;
    if (drv.pumps) st.pumps = drv.pumps.slice();
    var target = st.pumps.map(speedOf), Pstart = sys.P;
    st.surge_h = drv.surge_h; st.surge_kg = 0; st.surge_kJ = 0; st.break_kJ = 0; st.break_kg = 0;
    /* between steps the vessel lives its own life (heaters, spray, relief): what it holds NOW is held(), not m(old P) */
    st.exHeld = null;
    if (drv.surge_owed_kJ) { st.owed_kJ += drv.surge_owed_kJ; st.ledger.energy_kJ += drv.surge_owed_kJ; }
    if (drv.vessel_kg) sys.M_total += drv.vessel_kg;
    if (sys.extraMass) {
      gap = (sys.extraMass.held ? sys.extraMass.held() : sys.extraMass(sys.P)) - sys.M_total;
      for (i = 0; i < NN; i++) if (!ZI[i] || !zoneOf(st, ZI[i] - 1)) gap += NODES[i].V * RHO(sys.nodes[i].h, sys.P);
    }
    var QB = drv.Q_boiler_kW || [0, 0], nt = D.CELLS.tubes;
    zones(st, false);
    while (dt - spent > 1e-12) {
      if (st.beyond_model) break;
      var m = new Float64Array(NN), sw = new Float64Array(NN), src = [], cap = Math.min(NUM.H_MAX, dt - spent);
      for (i = 0; i < NN; i++) m[i] = massAt(st, i, nodeP(st, i));
      for (i = 0; i < NE; i++) sw[st.q[i] >= 0 ? EDGES[i].to : EDGES[i].from] += Math.abs(st.q[i]);
      (drv.flows || []).forEach(function (x) { addSrc(x.node, x.mdot, x.h); });
      brk = 0;
      (drv.breaks || []).forEach(function (b) {
        var nd = sys.nodes[NI[b.node]], g = RD.pwr2.break_.chokedFlux(nd.h, nodeP(st, NI[b.node]), b.P_mpa, false);
        addSrc(b.node, -g * b.area_m2, undefined, true); brk += g * b.area_m2;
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
        /* owed heat warms the node to the heat of the water that carried it; the rest follows over OWED_S. 388 MJ at once would
         * ask for 9,600 kJ/kg; and with no pace of its own the rest would wait for good once the node boils dry above surge_h */
        var give = st.owed_kJ / (dt - spent);
        if (give > 0 && st.surge_h !== undefined) give = Math.min(give, Math.max(0, st.surge_h - sys.nodes[st.surge].h) * m[st.surge] / h + st.owed_kJ / NUM.OWED_S);
        heat[st.surge] += give;
        /* Steam in a pass is carried no further than its fuel's own temperature, nor over DRY_F, and the fuel no further than the
         * steam's; the fuel keeps the rest. With grams left the fuel's heat of one step took steam 4,000 F past it */
        var kept = HEATED.map(function (a, x) {
          var nd = sys.nodes[a], full = heat[a], Tf = Math.min(D.F2C(D.DRY_F), drv.T_fuel_c ? drv.T_fuel_c[x] : Infinity), Tsat = W.T_sat(sys.P);
          if (full > 0 && (drv.T_fuel_c || nd.h > W.h_g(sys.P))) heat[a] = Math.min(full, Math.max(0, W.h_v(Math.max(Tf, Tsat), sys.P) - nd.h) * m[a] / h);
          else if (full < 0 && drv.T_fuel_c && W.quality(nd.h, sys.P) > 0) heat[a] = Math.max(full, Math.min(0, (Tf < Tsat ? W.h_l(Tf, sys.P) : W.h_v(Tf, sys.P)) - nd.h) * m[a] / h);
          return (full - heat[a]) * h;
        });
        /* A tube cell with grams of water left: its heat may not carry it past its boiler's own temperature within the sub-step.
         * The boiler keeps the rest (tube_kept_kJ). The caller cannot do this: it does not know what the cell holds by then */
        var keptT = [new Array(nt).fill(0), new Array(nt).fill(0)];
        for (i = 0; i < 2; i++) {
          for (var k = 1; k <= nt; k++) {
            var tn = NI[LOOPS[i] + '_tube_' + k], ask = -(typeof QB[i] === 'object' ? orZero(QB[i][k - 1]) : orZero(QB[i]) / nt), can = ask;
            if (drv.T_boiler_c) {
              var tP = nodeP(st, tn), Ts = drv.T_boiler_c[i], room = ((Ts < W.T_sat(tP) ? W.h_l(Ts, tP) : W.h_v(Ts, tP)) - sys.nodes[tn].h) * m[tn] / h;
              can = ask > 0 ? Math.min(ask, Math.max(0, room)) : Math.max(ask, Math.min(0, room));
            }
            heat[tn] = can; keptT[i][k - 1] = (ask - can) * h;
          }
          /* a pump turning in steam has little to push on: its work goes as the density of what is in it */
          var pl = NI[LOOPS[i] + '_pump_leg'], pP = nodeP(st, pl), wet = Math.min(1, RHO(sys.nodes[pl].h, pP) / W.rho_l(W.T_sat(pP), pP));
          heat[pl] = wet * D.PUMP.heat_kW_each * (Math.pow(st.speed[2 * i], 3) + Math.pow(st.speed[2 * i + 1], 3));
        }
        var stir = D.DEAD_EXCHANGE_GPM * C.gpm * RHO(sys.nodes[NI.upper_plenum].h, sys.P) * Math.min(1, st.flowFrac);
        /* water just short of boiling answers a falling pressure some hundred times more than a rising one: if the slope
         * taken upward fails, the one taken downward is tried before the sub-step is cut */
        r = attempt(st, h, src, heat, stir, 0.005) || attempt(st, h, src, heat, stir, -0.005);
        if (r) break;
        st.speed = speed0; st.gates = gate0;
        if (last1) { st.beyond_model = true; st.held_why = st.refused; break; }
        h = Math.max(h / 2, NUM.H_MIN);
      }
      if (!r) break;
      if (last1) forced++;
      zones(st, true);
      st.owed_kJ -= give * h; st.ledger.energy_kJ -= give * h;           /* booked when it was handed over */
      pumpE += (heat[NI.port_pump_leg] + heat[NI.stbd_pump_leg]) * h;
      keptT.forEach(function (a, x) { a.forEach(function (y, z) { tubeKept[x][z] += y; }); });
      keptBy[0] += kept[0]; keptBy[1] += kept[1];
      n++; iters = Math.max(iters, r.iters); solves += r.iters; bound += r.limiterBound; spent += h; worst = Math.max(worst, r.worst);
      st.hTry = Math.min(NUM.H_MAX, 1.6 * h);
      up = Math.max(up, sys.P - jumpP); dn = Math.min(dn, sys.P - jumpP); jumpP = sys.P;
    }
    st.simTime += dt;
    var out = read(st);
    out.surge_kg = st.surge_kg; out.surge_kJ = st.surge_kJ; out.surge_kgs = st.surge_kg / dt; out.vessel_gap_kg = gap;
    out.dP = sys.P - Pstart; out.up_max_mpa = up; out.down_max_mpa = dn; out.subSteps = n; out.iterMax = iters; out.coreSteps = solves;
    out.tube_kept_kJ = tubeKept; out.shortest = forced; out.miss_max = worst; out.pass2.kept_kJ = keptBy[0]; out.pass3.kept_kJ = keptBy[1]; out.limiterBound = bound; out.held = st.beyond_model; out.held_why = st.held_why || null; out.break_kgs = brk; out.break_kJ = st.break_kJ; out.break_kg = st.break_kg; out.pump_kJ = pumpE;
    return out;

    function addSrc(id, mdot, hh, brk1) {
      var a = NI[id];
      if (a === undefined) throw new Error('nss_loop: no node ' + id);
      if (!mdot) return;
      src.push({ n: a, mdot: mdot, h: hh === undefined || mdot < 0 ? sys.nodes[a].h : hh, brk: brk1 });
      if (mdot > 0) sw[a] += mdot; else sw[a] = Math.max(sw[a], -mdot);
    }
  }

  function vesselFlow(st) { return st.q[EI.port_cold_nozzle] + st.q[EI.stbd_cold_nozzle]; }

  function waterEnergy(st) {                         /* kJ, internal: each zone at its own pressure */
    if (!zoneOf(st, 0) && !zoneOf(st, 1)) return CORE.internalEnergy(st.sys);
    var E = 0;
    for (var i = 0; i < NN; i++) { var P = nodeP(st, i); E += massAt(st, i, P) * st.sys.nodes[i].h - 1000 * P * NODES[i].V; }
    return E;
  }
  /* what the assembler reads. Flows kg/s, signed along the normal direction; temperatures C. */
  function read(st) {
    var sys = st.sys, P = sys.P, T = {}, h = {}, F = {}, debt = 0, i, water = 0;
    for (i = 0; i < NN; i++) { h[NODES[i].id] = sys.nodes[i].h; T[NODES[i].id] = TFH(sys.nodes[i].h, nodeP(st, i)); water += massAt(st, i, nodeP(st, i)); }
    for (i = 0; i < NE; i++) F[EDGES[i].id] = st.q[i];
    for (i = 0; i < NN; i++) debt = Math.max(debt, Math.abs(st.mDebt[i]) / massAt(st, i, nodeP(st, i)));
    function pass(id, above, below) {                /* inlet: where the water comes from now */
      var a = F[id + '_in'], b = F[id + '_out'];
      return { flow: a, T_in: T[a >= 0 ? above : below], T_out: T[id], h_in: h[a >= 0 ? above : below], h_out: h[id], flow_out: b };
    }
    /* pass 2, along its normal direction, down (Pa): what friction takes and what the water column gives. For the hot channel, R6 */
    var p2 = pass('pass2', TOP, 'lower_plenum'), nz = NODES[NI.pass2].z, rin = RHO(p2.h_in, P), rown = RHO(p2.h_out, P);
    p2.dp_friction_pa = 0;
    ['pass2_in', 'pass2_out'].forEach(function (id) {
      var e = EDGES[EI[id]], w = st.q[EI[id]], up = w >= 0 ? e.from : e.to;
      p2.dp_friction_pa += FT_PA * e.k * KGPM * KGPM * w * Math.abs(w) / RHO(sys.nodes[up].h, P);
    });
    p2.height_m = 2 * (EDGES[EI.pass2_in].z - nz); p2.rho_column = 0.5 * (rin + rown);
    p2.dp_column_pa = G * p2.rho_column * p2.height_m;
    return {
      P: P, T: T, h: h, flow: F, vessel_flow: vesselFlow(st), flow_frac: vesselFlow(st) / RATED_KGS,
      pass2: p2, pass3: pass('pass3', 'lower_plenum', 'upper_plenum'),
      rod_channels: pass('rod_channels', 'lower_plenum', 'upper_plenum'), bypass_flow: F.bypass,
      loops: LOOPS.map(function (L, k) {
        var e = EI[L + '_cold_gate'], z = zoneOf(st, k), r0 = RHO(sys.nodes[NI[L + '_pump_leg']].h, z ? z.P : P);
        var pp = pumpPair(st.q[e] * KGPM / r0, st.speed[2 * k], st.speed[2 * k + 1]);
        return { flow: st.q[e], T_hot: T[L + '_hot_reactor'], T_cold: T[L + '_cold_reactor'], T_boiler_in: T[L + '_hot_loop'],
                 T_boiler_out: T[L + '_outlet_head'], head_ft: pp.H, pump_gpm: [1000 * pp.q1, 1000 * pp.q2],
                 gate_hot: st.gates[k].hot, gate_cold: st.gates[k].cold,
                 /* 4.6: its own pressure while split; what the bypass and, once opening, the cold gate let out to the reactor side */
                 split: !!z, P: z ? z.P : P, to_reactor_kgs: z ? st.q[e] - st.q[EI[L + '_hot_gate']] : 0 };
      }),
      vessel: vesselWater(st), pump_speed: st.speed.slice(), spray_drive: Math.max(0, vesselFlow(st) / RATED_KGS),
      debt_max: debt,                                  /* largest mass still owed by a node, share of its own */
      mass_kg: sys.M_total + (zoneOf(st, 0) ? st.zone[0].M : 0) + (zoneOf(st, 1) ? st.zone[1].M : 0), water_kg: water, owed_kJ: st.owed_kJ, energy_kJ: waterEnergy(st) + steelEnergy(st) + st.owed_kJ + st.unmixed.reduce(function (a, x) { return a + x; }, 0)
    };
  }

  /* 4.8: the nodes are mixed steam and water, so there is no surface in them. This is where the water would stand if it all settled */
  var LV = (function () {
    var v = D.VOL_FT3, L = D.VESSEL_LEVEL, a = L.in, p = v.pass1 / (L.pass1_top - a[0]);
    return { ids: ['pass2', 'pass3', 'lower_plenum', 'upper_plenum', 'rod_channels', 'dead'].concat(NODES.map(function (n) { return n.id; }).filter(function (i) { return /^shield_/.test(i); })),
      room: [v.lower_plenum + p * (a[1] - a[0]), v.pass2 + v.pass3 + v.rod_channels + p * (a[2] - a[1]), v.upper_plenum + v.dead + p * (L.pass1_top - a[2])] };
  })();
  function vesselWater(st) {
    var all = 0, water = 0, left, k, a = D.VESSEL_LEVEL.in;
    LV.ids.forEach(function (id) { var i = NI[id], x = W.voidFraction(st.sys.nodes[i].h, st.sys.P); all += NODES[i].V; water += NODES[i].V * (1 - x); });
    left = water / all * (LV.room[0] + LV.room[1] + LV.room[2]);
    for (k = 0; k < 2 && left > LV.room[k]; k++) left -= LV.room[k];
    return { water: water / all, level_in: a[k] + (a[k + 1] - a[k]) * left / LV.room[k] };
  }

  RD.nss.loop = {
    create: create, step: step, read: read, NODES: NODES, EDGES: EDGES, LOOPS: LOOPS, CIRCLES: CIRCLES,
    RATED_KGS: RATED_KGS, NUM: NUM, pumpPair: pumpPair, network: network
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
