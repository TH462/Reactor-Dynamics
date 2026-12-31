/* nss_pressurizer.js: the NS Savannah's pressurizer and quench tank. NSS_ENGINE_SPEC 5.5.
 *
 * Started as a COPY of engines/pwr2/pwr2_pressurizer.js, last changed there in commit ae8ef97f, copied at c4d50d65.
 * A later fix to the PWR's file does not arrive here by itself: compare at the start of each build step (3.4 item 2).
 * KEPT: steam over two water layers, the seat in the core's pressure solve, steam condensing on a layered wall, choked relief.
 * NOT KEPT: every PWR number; the pressure and level controllers, program, shed latches, low temperature relief and tail pipe.
 *   HR2: this file takes positions and says what happens. Only the spring valves act by themselves.
 * CHANGED: the vessel has round heads and its level is in inches; the wall is five layers deep, solved implicitly; spray and
 *   relief move real mass; the surge line is a node of its own; an interface rate is exponential in dt.
 *
 * STATE. Each region is one phase at the end of every step:
 *   m_stm, h_stm   steam     m_sat, h_sat   the pool under it     m_sub, h_sub   surge water lying at the bottom
 *
 * HOW IT JOINS THE PRIMARY'S ONE PRESSURE. As in the PWR: not as nodes but as a mass that answers to pressure, m(P), in the
 * core's `extraMass` seat. The core finds the P at which loop and vessel together hold the plant's mass; what the vessel then
 * holds, less what it held, is the surge. A surge flow in and a pressure out would lag by a step, and a solid vessel, or a loop
 * at 107 psi per F (4.6), swings on such a lag. A node pair would need two temperatures and a moving wall in one node.
 * The assembler, each step:
 *   1. loop = LOOP.create({ extraMass: PZ.seat(pz), surge_node: PZ.SURGE_NODE }), once.
 *   2. LOOP.step(loop, dt, { surge_h: pz.h_line, vessel_kg: last.external_kg,
 *        surge_owed_kJ: last.surge_misfit_kJ, flows: [
 *        { node: PZ.SPRAY_NODE, mdot: -last.spray_kg / dt }, { node: PZ.AUX_NODE, mdot: -last.spray_aux_kg / dt }] })
 *      `last` is the step before. The loop owes KILOGRAMS: dt may have changed, and a rate would make or lose water.
 *      Emergency cooling draws from the port hot leg (record 21.2); what its cooler takes out is the caller's to book.
 *   3. out = PZ.step(pz, dt, { P: loop.sys.P, h_hot: that node's enthalpy, h_cold, flow_frac, heaters, spray, relief, ...,
 *        surge_kJ: what the loop booked for the surge in this step, + into the vessel })
 *      LOOP.step returns it. Left out, the vessel prices an insurge at h_hot and the loop at each of its sub-steps' own heat:
 *      measured joined at dt 0.5, 556 kJ apart after a 765 kg insurge (0.06 %), 18 kJ at dt 0.02. Given, they agree.
 *   4. external_kg is spray in less relief out, the vessel's part of the core's total. LOOP.step adds vessel_kg to M_total
 *      itself. With the core alone: sys.M_total += out.external_kg, after PZ.step. One or the other, never both.
 *   5. surge_misfit_kJ is heat the vessel gave that the loop has not booked, + owed to the loop. The next LOOP.step puts it in at
 *      SURGE_NODE. It is 0 unless one step empties the surge line; in a pipe break that is tens of MJ.
 * Between steps the vessel changes by itself (heaters, spray, wall), so m(P) at the old pressure is no longer what it holds:
 * the difference is the next surge. seat(pz).held() is what it truly holds. A loop that takes surge as m(P1) - m(P0) must take
 * held() for the first m(P0), or those kilograms never cross the surge line in its own books.
 *
 * step(state, dt, { surge_kgs }) instead of P finds the pressure for a given surge: the vessel alone, for tests. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, W = RD.pwr2 && RD.pwr2.water, VT = RD.pwr2 && RD.pwr2.vtable;
  var D = RD.nss && RD.nss.data && RD.nss.data.pressurizer;
  if (!W || !VT) throw new Error('nss_pressurizer: load pwr2_water.js and pwr2_vtable.js first');
  if (!D) throw new Error('nss_pressurizer: load nss_data_pressurizer.js first');
  var RHO = VT.rho_from_h, TFH = VT.T_from_h, C = D.CONV;
  var P_LO = W.LIMITS.P_MIN, P_HI = W.LIMITS.P_MAX;

  /* ---------------------------------------------------------------- the vessel: a cylinder with two half spheres (5.5) */
  var R = D.VESSEL.inside_d.value * C.inch / 2, V = D.VESSEL.volume.value * C.ft3;
  var V_HEAD = 2 / 3 * Math.PI * R * R * R, A_CYL = Math.PI * R * R;
  var H = (V - 2 * V_HEAD) / A_CYL + 2 * R;                        /* inside length: 134 in */
  function capHeight(v) { return R * (1 - 2 * Math.sin(Math.asin(clip(1 - v / V_HEAD, -1, 1)) / 3)); }
  function heightOf(v) {                                           /* m above the inside bottom that v m3 of water reaches */
    v = clip(v, 0, V);
    if (v < V_HEAD) return capHeight(v);
    if (v > V - V_HEAD) return H - capHeight(V - v);
    return R + (v - V_HEAD) / A_CYL;
  }
  function volumeAt(z) {
    if (z <= R) return Math.PI * z * z * (3 * R - z) / 3;
    if (z >= H - R) { z = H - z; return V - Math.PI * z * z * (3 * R - z) / 3; }
    return V_HEAD + A_CYL * (z - R);
  }
  /* the gauge's zero: normal level is 27 in with 62 ft3 of water, 28.8 in above the bottom */
  var Z0 = heightOf(D.VESSEL.water_normal.value * C.ft3) - D.VESSEL.level_normal.value * C.inch;
  function levelIn(v) { return (heightOf(v) - Z0) / C.inch; }
  function volumeAtLevel(inches) { return volumeAt(clip(inches * C.inch + Z0, 0, H)); }

  var SPAN = (function () { var P = W.P_sat(C.F2C(D.GAUGE.true_at.value)); return W.rho_l_sat(C.F2C(D.GAUGE.true_at.value)) - W.rho_v_sat(P); })();
  /* what the ship's gauge shows: a density law, true at 617 F, stopped at 0 (section 9; record 37.2) */
  function gaugeIn(trueIn, T, P) {
    return Math.max(0, D.GAUGE.tap.value - (D.GAUGE.tap.value - trueIn) * (W.rho_l(T, P) - W.rho_v_sat(Math.min(P, W.P_sat(T)))) / SPAN);
  }

  /* ---------------------------------------------------------------- heaters (5.5) */
  var ROD_SUM = D.HEATERS.rods.value.reduce(function (a, b) { return a + b; }, 0);
  var BANK_KW = D.HEATERS.rods.value.map(function (n) { return D.HEATERS.total.value * n / ROD_SUM; });
  var Z_ROD = [D.HEATERS.foot.value * C.inch, heightOf(D.HEATERS.covered.value * C.ft3)];

  /* ---------------------------------------------------------------- numbers of the method, not of the ship */
  var NUM = {
    solid_frac: 0.001, solid_release: 2,      /* solid: steam under this share of the vessel; clears at twice it */
    stm_floor_kg: 0.5, merge_lost_frac: 1e-5, /* less steam than this is carried in the pool, unless the merge would make a hole */
    liq_floor_kg: 1.0,                        /* less water than this: empty */
    outsurge_agree: 1e-4, crit_n: 60, quench_h: 0.05
  };

  /* ---------------------------------------------------------------- choked flow, homogeneous, from water properties alone */
  function criticalFlux(h0, P0) {
    var Pmin = 0.1, best = 0, acc = 0, prevP = P0, prevV = 1 / RHO(h0, P0);
    for (var i = 1; i <= NUM.crit_n; i++) {
      var Pt = P0 - (P0 - Pmin) * i / NUM.crit_n, rho = RHO(h0, Pt), v = 1 / rho;
      acc += 0.5 * (v + prevV) * (prevP - Pt) * 1e6; prevP = Pt; prevV = v;
      var g = rho * Math.sqrt(2 * Math.max(0, acc));
      if (g > best) best = g; else if (i > 2) break;
    }
    return best;
  }
  var _area = null;                           /* each valve is the area that passes its rating of saturated steam */
  function areas() {
    if (_area) return _area;
    function a(cap, p) { return cap.value * C.lb_hr / criticalFlux(W.h_g(C.psig(p.value)), C.psig(p.value)); }
    _area = { safety: a(D.SAFETY.capacity, D.SAFETY.opens), relief: a(D.RELIEF.capacity, D.RELIEF.full_at),
              quench: a(D.QUENCH.relief_capacity, D.QUENCH.relief_full) };
    return _area;
  }

  /* ---------------------------------------------------------------- the wall
   * Ten slices of equal height. On a sphere as on a cylinder a slice's inside area is pi D dz, so all are equal in area.
   * Five layers through the steel, each twice the one inside it (3 mm first): spray acts in minutes, the whole wall takes
   * t^2/alpha = 13 min, and 5.5 asks for the difference. Films are textbook relations, not measured on this vessel:
   *   natural convection  Nu = 0.13 Ra^(1/3); for water its value is a line through 100, 200 and 300 C
   *   boiling             Jens and Lottes, dT = 25 q^(1/4) exp(-P/6.2)
   *   condensing          Nusselt on a vertical plate, 1.13; k^3/mu of water 2,000 */
  var WALL = { slices: 10, layers: 5, nat_c: 0.13, water_c0: 253, water_c1: 2.15, jl_K: 25, jl_mpa: 6.2, cond_c: 1.13, k3_mu: 2000 };
  var SHELL = (function () {
    var nb = WALL.slices, nl = WALL.layers, a = Math.PI * 2 * R * H / nb, rho = D.STEEL.density.value * C.lb / C.ft3, k = D.STEEL.k.value;
    var cp = D.STEEL.cp.value * 4.1868, t = D.VESSEL.wall.value * C.inch, th = D.VESSEL.head_wall.value * C.inch, S = [], mass = 0;
    for (var i = 0; i < nb; i++) {
      var mid = (i + 0.5) * H / nb, head = mid < R || mid > H - R;
      var perA = head ? rho * (Math.pow(R + th, 3) - R * R * R) / (3 * R * R) : rho * (Math.pow(R + t, 2) - R * R) / (2 * R);
      var d = perA / rho, s = { C: [], G: [], Ui: 0 }, unit = d / (Math.pow(2, nl) - 1);      /* d: a flat plate of the same steel */
      for (var j = 0; j < nl; j++) {
        s.C.push(perA * a * cp * Math.pow(2, j) * unit / d);                                   /* kJ/K */
        if (j < nl - 1) s.G.push(k * a / (1.5 * Math.pow(2, j) * unit) / 1000);                /* kW/K, centre to centre */
      }
      s.Ui = 2 * k / unit;                                                                     /* W/m2K, face to first centre */
      mass += perA * a; S.push(s);
    }
    return { S: S, a: a, mass_kg: mass, cp: cp, up: k * Math.PI * (2 * R + t) * t / (H / nb) / 1000 };
  })();
  var T_AIR = C.F2C(D.LOSS.air.value);
  var LOSS_UA = D.LOSS.ref.value / (W.T_sat(C.psig(D.LOSS.ref_steam.value)) - T_AIR);          /* kW/K, whole vessel */

  function newWall(T, air) {                  /* with the steady loss already flowing through it */
    var q = LOSS_UA / WALL.slices * (T - air);
    return SHELL.S.map(function (s) {
      var L = [T]; for (var j = 0; j < s.G.length; j++) L.push(L[j] - q / s.G[j]); return L;
    });
  }
  function natFilm(c, dT) { return c * Math.cbrt(Math.abs(dT)); }
  function series(h, U) { return h > 0 ? h * U / (h + U) : 0; }

  /* one step of the wall. The film is taken at the old steel temperature, the steel's new temperature is solved with it
   * (the 3 mm layer answers in half a second), and exactly what the steel loses the water gains. */
  function stepWall(pz, P, hf, hg, dt, air) {
    var nb = WALL.slices, nl = WALL.layers, Ts = W.T_sat(P), a = SHELL.a, i, j, o = { water: 0, loss: 0, boil: 0, cond: 0 };
    var T_stm = pz.m_stm > 0 ? Math.max(Ts, TFH(pz.h_stm, P)) : Ts, T_sub = pz.m_sub > 0 ? TFH(pz.h_sub, P) : Ts;
    var zSub = pz.m_sub > NUM.liq_floor_kg ? heightOf(pz.m_sub / RHO(pz.h_sub, P)) / H : 0;
    var zStm = pz.m_stm > NUM.stm_floor_kg ? heightOf(V - pz.m_stm / RHO(pz.h_stm, P)) / H : 1;
    if (zStm < zSub) zStm = zSub;
    var pool = pz.m_sat > NUM.liq_floor_kg, T_pool = pool ? Math.min(Ts, TFH(pz.h_sat, P)) : Ts;
    var rg = RHO(hg, P), rs = pz.m_stm > 0 ? RHO(pz.h_stm, P) : rg, kv = W.k_v(T_stm, rs), rl = RHO(hf, P);
    var beta = Math.max(0, (1 - W.rho_v(T_stm + 2, P) / W.rho_v(T_stm, P)) / 2);
    var cS = WALL.nat_c * kv * Math.cbrt(9.81 * beta * rs * rs * 1000 * W.cp_v(T_stm, P) / (W.mu_v(T_stm, rs) * kv));
    var cN = WALL.cond_c * Math.pow(9.81 * rl * (rl - rg) * 1000 * (hg - hf) * WALL.k3_mu / H, 0.25);
    var jl = WALL.jl_K * Math.exp(-P / WALL.jl_mpa);
    function wet(Tw, T, Ui) {                 /* W/m2K from first layer to water at T */
      var h = natFilm(WALL.water_c0 + WALL.water_c1 * T, Tw - T);
      if (Tw > Ts) h = Math.max(h, 1e6 * Math.pow((Tw - Ts) / jl, 4) / Math.max(Tw - T, 1e-6));
      return series(h, Ui);
    }
    var qSub = 0, qSat = 0, qStm = 0, qCond = 0, onFilm = [], T0 = pz.wall.map(function (L) { return L.slice(); });
    var c = new Array(nl), d = new Array(nl);
    for (i = 0; i < nb; i++) {
      var s = SHELL.S[i], T = pz.wall[i], old = T0[i], lo = i / nb, hi = (i + 1) / nb, Tw = old[0];
      var fB = Math.max(0, Math.min(hi, zSub) - lo), fT = Math.max(0, hi - Math.max(lo, zStm)), fP = Math.max(0, hi - lo - fB - fT);
      var uB = fB > 0 ? a * fB * nb * wet(Tw, T_sub, s.Ui) / 1000 : 0, uP = fP > 0 && pool ? a * fP * nb * wet(Tw, T_pool, s.Ui) / 1000 : 0, uS = 0, uC = 0;
      if (fT > 0) {
        if (Tw >= Ts) uS = a * fT * nb * series(natFilm(cS, Tw - T_stm), s.Ui) / 1000;
        else uC = a * fT * nb * series(cN / Math.pow(Math.max(Ts - Tw, 0.01), 0.25), s.Ui) / 1000;
      }
      var uA = LOSS_UA / nb, U = uB + uP + uS + uC, UT = uB * T_sub + uP * T_pool + uS * T_stm + uC * Ts;
      for (j = 0; j < nl; j++) {              /* layers against each other and both faces, implicit */
        var gi = j > 0 ? s.G[j - 1] : 0, go = j < nl - 1 ? s.G[j] : 0, m = s.C[j] / dt;
        var axial = SHELL.up * s.C[j] / (s.C[0] * (Math.pow(2, nl) - 1)) * ((i > 0 ? T0[i - 1][j] - old[j] : 0) + (i < nb - 1 ? T0[i + 1][j] - old[j] : 0));
        var b = m + gi + go + (j === 0 ? U : 0) + (j === nl - 1 ? uA : 0);
        var r = m * old[j] + axial + (j === 0 ? UT : 0) + (j === nl - 1 ? uA * air : 0);
        var den = b - (j > 0 ? gi * c[j - 1] : 0);
        c[j] = go / den; d[j] = (r + (j > 0 ? gi * d[j - 1] : 0)) / den;
      }
      T[nl - 1] = d[nl - 1];
      for (j = nl - 2; j >= 0; j--) T[j] = d[j] + c[j] * T[j + 1];
      qSub += uB * (T[0] - T_sub); qSat += uP * (T[0] - T_pool); qStm += uS * (T[0] - T_stm);
      onFilm.push(uC * (T[0] - Ts)); qCond += onFilm[i];
      o.loss += uA * (T[nl - 1] - air);
    }
    /* steam that is not there cannot condense: the steel keeps the rest */
    var dmC = -qCond * dt / Math.max(pz.h_stm - hf, 1);
    if (dmC > 0.5 * pz.m_stm) {
      var keep = 0.5 * pz.m_stm / dmC;
      for (i = 0; i < nb; i++) pz.wall[i][0] += onFilm[i] * (1 - keep) * dt / SHELL.S[i].C[0];
      dmC *= keep; qCond *= keep;
    }
    if (qSub !== 0) pz.h_sub += qSub * dt / pz.m_sub;
    if (qSat !== 0) {
      pz.h_sat += qSat * dt / pz.m_sat;
      if (pz.h_sat > hf) {
        var dmB = Math.min(1, (pz.h_sat - hf) / (hg - hf)) * pz.m_sat;
        pz.m_sat -= dmB; pz.h_sat = hf; addSteam(pz, dmB, hg); o.boil = dmB / dt;
      }
    }
    if (dmC > 0) { pz.m_stm -= dmC; addPool(pz, dmC, hf); o.cond = dmC / dt; } else if (qCond !== 0 && pz.m_stm > 0) qStm += qCond;
    if (qStm !== 0 && pz.m_stm > 0) pz.h_stm += qStm * dt / pz.m_stm;
    o.water = qSub + qSat + qStm + (dmC > 0 ? qCond : 0);
    return o;
  }

  /* ---------------------------------------------------------------- the seat: kg in the vessel at P, regions' heat held
   * Each region is squeezed by dh = v dP from where it was last settled; the room left over is surge water, the room missing
   * is water pushed out, then steam. Densities of what crosses are frozen, so m(P) rises with P and the solve has one root. */
  function seatMass(pz, P) {
    var dP = P - pz.P_ref;
    var vG = pz.m_stm > 0 ? pz.m_stm / RHO(pz.h_stm + pz.v_stm * dP, P) : 0;
    var vB = pz.m_sub > 0 ? pz.m_sub / RHO(pz.h_sub + pz.v_sub * dP, P) : 0;
    var vL = pz.m_sat > 0 ? pz.m_sat / RHO(pz.h_sat + pz.v_sat * dP, P) : 0;
    var slack = V - vG - vB - vL, sum = pz.m_stm + pz.m_sub + pz.m_sat;
    if (slack >= 0) return sum + Math.min(slack * pz.rho_in, pz.avail_kg === null ? Infinity : pz.avail_kg);
    var out = -slack, liq = pz.rho_out_liq > 0 ? pz.m_liq / pz.rho_out_liq : 0;
    var m = out <= liq ? sum - out * pz.rho_out_liq : sum - pz.m_liq - (out - liq) * pz.rho_out_stm;
    /* what stays must fill the vessel at P, whatever the frozen price said */
    var room = V - vG, keep = room <= 0 ? pz.m_stm * V / vG : vL >= room ? pz.m_stm + pz.m_sat * room / vL
      : pz.m_stm + pz.m_sat + (vB > 0 ? pz.m_sub * (room - vL) / vB : 0);
    var tol = NUM.outsurge_agree * pz.m_liq;
    return m < keep - tol ? keep - tol : (m > keep + tol ? keep + tol : m);
  }
  function seat(pz) {
    var f = function (P) { return seatMass(pz, P); };
    f.held = function () { return pz.m_pzr; };
    return f;
  }
  function freeze(pz, P) {
    pz.P_ref = P;
    pz.v_stm = pz.m_stm > 0 ? 1000 / RHO(pz.h_stm, P) : 0;
    pz.v_sub = pz.m_sub > 0 ? 1000 / RHO(pz.h_sub, P) : 0;
    pz.v_sat = pz.m_sat > 0 ? 1000 / RHO(pz.h_sat, P) : 0;
    pz.rho_in = RHO(pz.h_line, P);
    pz.m_liq = pz.m_sub + pz.m_sat;
    pz.rho_out_liq = pz.m_sub > 0 ? RHO(pz.h_sub, P) : (pz.m_sat > 0 ? RHO(pz.h_sat, P) : 0);
    pz.rho_out_stm = pz.m_stm > 0 ? RHO(pz.h_stm, P) : pz.rho_in;
    pz.m_pzr = pz.m_stm + pz.m_sub + pz.m_sat;
  }
  /* the pressure at which the vessel holds m: only for a surge imposed from outside */
  function pressureFor(pz, m) {
    var a = pz.P_ref, fa = seatMass(pz, a) - m, step = 0.01, b, fb, i;
    if (fa === 0) return a;
    for (i = 0; i < 40; i++) {
      b = clip(pz.P_ref + (fa < 0 ? step : -step), P_LO, P_HI); fb = seatMass(pz, b) - m;
      if (fa * fb <= 0 || b === P_LO || b === P_HI) break;
      a = b; step *= 3;
    }
    if (!(fa * fb <= 0)) return b;
    for (i = 0; i < 60 && Math.abs(b - a) > 1e-10; i++) {
      var c = i % 3 === 2 ? (a + b) / 2 : b - fb * (b - a) / (fb - fa);
      if (!(c > Math.min(a, b) && c < Math.max(a, b))) c = (a + b) / 2;
      var fc = seatMass(pz, c) - m;
      if (Math.abs(fc) < 1e-10) return c;
      if (fc * fb < 0) { a = b; fa = fb; }
      b = c; fb = fc;
    }
    return b;
  }

  function addSteam(pz, m, h) { if (m > 0) { pz.h_stm = (pz.m_stm * pz.h_stm + m * h) / (pz.m_stm + m); pz.m_stm += m; } }
  function addPool(pz, m, h) { if (m > 0) { pz.h_sat = (pz.m_sat * pz.h_sat + m * h) / (pz.m_sat + m); pz.m_sat += m; } }
  function share(dt, tau) { return tau > 0 ? 1 - Math.exp(-dt / tau) : 1; }
  /* a solid vessel with hotter water under colder turns over */
  function inverted(pz) { return pz.water_solid && pz.m_sat > 0 && pz.h_sub >= pz.h_sat; }
  function clip(x, a, b) { return x < a ? a : (x > b ? b : x); }
  function or0(x) { return x > 0 ? x : 0; }

  /* ---------------------------------------------------------------- quench tank, record 15.2, 19.2, 26.4
   * Water, its steam and the trapped air at one temperature. Heat lost to the compartment is left out. */
  var QT = { V: D.QUENCH.volume.value * C.ft3, open: C.psig(D.QUENCH.relief.value), full: C.psig(D.QUENCH.relief_full.value),
             gas_min: 0.002, dia: 0, cp_air: 1.005, R_air: 2.87e-4, P0: C.atm_psi * C.psi };
  function segment(x) { var t = 2 * Math.acos(1 - 2 * x); return (t - Math.sin(t)) / (2 * Math.PI); }   /* share of a lying cylinder filled to x of its height */
  function segHeight(f) { var lo = 0, hi = 1; for (var i = 0; i < 40; i++) { var m = (lo + hi) / 2; if (segment(m) < f) lo = m; else hi = m; } return (lo + hi) / 2; }
  QT.dia = D.QUENCH.level.value / segHeight(D.QUENCH.water.value / D.QUENCH.volume.value);     /* in */
  function quenchAt(q, T) {                   /* splits the water into liquid and vapour, and gives the energy they hold */
    var ps = W.P_sat(T), rl = W.rho_l_sat(T), rv = W.rho_v_sat(ps), Vg = clip((QT.V - q.m / rl) / (1 - rv / rl), QT.gas_min * QT.V, QT.V);
    var mv = Math.min(q.m, rv * Vg), ml = q.m - mv;
    return { ml: ml, mv: mv, Vg: Vg, P: ps + q.air * QT.R_air * (T + 273.15) / Vg,
             U: ml * (W.h_l_sat(T) - 1000 * ps / rl) + mv * (W.h_g(ps) - 1000 * ps / rv) + q.air * (QT.cp_air - 0.287) * T };
  }
  function newQuench(T) {
    var q = { m: 0, air: 0, T: T, U: 0, P: QT.P0, level_in: D.QUENCH.level.value }, ps = W.P_sat(T), Vw = D.QUENCH.water.value * C.ft3;
    q.m = Vw * W.rho_l_sat(T) + (QT.V - Vw) * W.rho_v_sat(ps);
    q.air = (QT.P0 - ps) * (QT.V - Vw) / (QT.R_air * (T + 273.15));
    q.U = quenchAt(q, T).U; q.P = quenchAt(q, T).P;
    return q;
  }
  function settle(q) {                        /* the temperature that holds this energy */
    var T = q.T, s;
    for (var i = 0; i < 12; i++) {
      s = quenchAt(q, T); var e = q.U - s.U;
      if (Math.abs(e) < 1e-6 * Math.max(1, q.m)) break;
      T = clip(T + e / ((quenchAt(q, T + 0.01).U - s.U) / 0.01), 1, 300);
    }
    q.T = T; q.P = s.P; return s;
  }
  function ventFlow(h, P) { return P > QT.open ? clip((P - QT.open) / (QT.full - QT.open), 0, 1) * areas().quench * criticalFlux(h, P) : 0; }
  function pushedTo(h, P, kgs) {              /* the pressure at which its relief passes kgs of water */
    var lo = Math.max(P, QT.open), hi = Math.max(lo, QT.full), i;
    for (i = 0; i < 8 && ventFlow(h, hi) < kgs; i++) { lo = hi; hi *= 1.5; }
    for (i = 0; i < 24; i++) { var m = (lo + hi) / 2; if (ventFlow(h, m) < kgs) lo = m; else hi = m; }
    return hi;
  }
  function stepQuench(q, dt, mdot, h) {
    var out = { kgs: 0, air_kgs: 0, h: 0 };
    if (!(mdot > 0) && q.P <= QT.open) return out;
    var n = Math.max(1, Math.ceil(dt / NUM.quench_h - 1e-9)), d = dt / n, H_out = 0;
    for (var i = 0; i < n; i++) {
      q.m += mdot * d; q.U += mdot * h * d;
      var s = settle(q), wet = s.Vg <= 1.05 * QT.gas_min * QT.V, w = ventFlow(wet ? W.h_l_sat(q.T) : W.h_g(W.P_sat(q.T)), q.P) * d;
      /* a full tank cannot hold more: what comes in pushes as much water out, at the pressure that takes */
      var over = wet ? s.ml - (1 - QT.gas_min) * QT.V * W.rho_l_sat(q.T) : 0, push = over > w;
      if (push) w = over;
      if (w > 0) {                            /* gas leaves as it is mixed; with no gas space left, water does */
        var ps = W.P_sat(q.T), x = wet ? 1 : s.mv / (s.mv + q.air), mA = Math.min(q.air, w * (1 - x)), mW = Math.min(q.m, w * x);
        var hW = wet ? W.h_l_sat(q.T) : W.h_g(ps), dH = mW * hW + mA * (QT.cp_air * q.T + 0.287 * 273.15);
        q.m -= mW; q.air -= mA; q.U -= dH;
        out.kgs += mW / dt; out.air_kgs += mA / dt; H_out += mW * hW;
        s = settle(q); if (push && i === n - 1) q.P = pushedTo(W.h_l_sat(q.T), q.P, w / d);
      }
    }
    if (out.kgs > 0) out.h = H_out / (out.kgs * dt);
    q.level_in = QT.dia * segHeight(clip(1 - s.Vg / QT.V, 0, 1));
    return out;
  }

  /* ---------------------------------------------------------------- create
   * options: P_mpa, level_in (true), h_hot or T_hot_c (water in the surge line), T_quench_c, T_air_c
   *   for the tests: wall false; surface_s and layer_s, 0 = at once, Infinity = never; safety_shut gags the safety */
  function create(o) {
    o = o || {};
    var P = o.P_mpa === undefined ? C.psig(D.PRESSURE.normal.value) : o.P_mpa;
    var vl = volumeAtLevel(o.level_in === undefined ? D.VESSEL.level_normal.value : o.level_in), hf = W.h_f(P), hg = W.h_g(P);
    var h = o.h_hot !== undefined ? o.h_hot : W.h_l(Math.min(o.T_hot_c === undefined ? C.F2C(508) : o.T_hot_c, W.T_sat(P)), P);
    var pz = {
      m_stm: RHO(hg, P) * (V - vl), h_stm: hg, m_sat: RHO(hf, P) * vl, h_sat: hf, m_sub: 0, h_sub: hf, V_liq: vl,
      h_line: h, m_line: D.SURGE_LINE.volume.value * C.ft3 * RHO(h, P), avail_kg: null,
      surface_s: o.surface_s === undefined ? D.MIXING.surface_s.value : o.surface_s,
      layer_s: o.layer_s === undefined ? D.MIXING.layer_s.value : o.layer_s,
      wall: o.wall === false ? null : newWall(W.T_sat(P), o.T_air_c === undefined ? T_AIR : o.T_air_c),
      safety_shut: !!o.safety_shut, water_solid: false, emptied: false, safety_open: false, safety_lifts: 0, trimmed_kJ: 0,
      quench: newQuench(o.T_quench_c === undefined ? C.F2C(D.QUENCH.temp.value) : o.T_quench_c)
    };
    pz.water_solid = !(V - vl > NUM.solid_frac * V); pz.emptied = !(pz.m_sat > NUM.liq_floor_kg);
    freeze(pz, P);
    return pz;
  }

  /* step(state, dt, drivers)
   *   P                the solved primary pressure, MPa; or surge_kgs, a surge imposed from outside
   *   h_hot            enthalpy at the loop end of the surge line, kJ/kg; surge_kJ  what the loop booked for the surge
   *   heaters          five numbers 0 to 1. Bank 1 is smooth; the others are on from 0.5 up. Energized, not covered
   *   spray            valve 0 to 1; flow_frac  vessel flow over rated; h_cold  enthalpy at the starboard cold leg
   *   spray_aux_kgs, spray_aux_h    emergency cooling through DK-25, by its own pump
   *   relief           PR-3V 0 to 1; relief_block  PR-2V open 0 to 1, default 1
   *   T_air_c; surge_avail_kg       the most the hot leg can give in a step, when it is nearly dry */
  function step(pz, dt, drv) {
    drv = drv || {};
    if (!(dt > 0)) throw new Error('nss_pressurizer: dt must be more than 0');
    var m0 = pz.m_pzr, P = drv.P === undefined ? pressureFor(pz, m0 + (+drv.surge_kgs || 0) * dt) : drv.P;
    if (!isFinite(P)) throw new Error('nss_pressurizer: pressure is ' + P);
    var beyond = drv.P === undefined && (P <= P_LO || P >= P_HI);
    var hf = W.h_f(P), hg = W.h_g(P), hfg = hg - hf, mv;

    /* 1. The solve settled the mass: take it, and the change is the surge */
    var dm = seatMass(pz, P) - m0, dP = P - pz.P_ref, surge = dm / dt, H_surge = 0, H_line = 0, h_hot = drv.h_hot === undefined ? pz.h_line : drv.h_hot;
    var booked = isFinite(drv.surge_kJ) ? +drv.surge_kJ : dm < 0 ? dm * pz.h_line : dm * h_hot;      /* by the loop */
    if (pz.m_stm > 0) pz.h_stm += pz.v_stm * dP;
    if (pz.m_sub > 0) pz.h_sub += pz.v_sub * dP;
    if (pz.m_sat > 0) pz.h_sat += pz.v_sat * dP;
    if (dm > 0) {                             /* the line's own water first, then the leg's */
      var first = Math.min(dm, pz.m_line);
      H_line = booked; H_surge = first * pz.h_line + (dm - first) * h_hot;
      var hin = H_surge / dm, mw = dm;
      if (hin > hf) { var x = hin >= hg ? 1 : (hin - hf) / hfg; addSteam(pz, x * dm, Math.max(hin, hg)); mw = dm * (1 - x); hin = hf; }
      if (mw > 0) { pz.h_sub = (pz.m_sub * pz.h_sub + mw * hin) / (pz.m_sub + mw); pz.m_sub += mw; }
    } else if (dm < 0) {                      /* bottom water, then the pool, then steam, each at its own heat */
      var out = -dm, take = Math.min(out, pz.m_sub);
      pz.m_sub -= take; out -= take; H_surge -= take * pz.h_sub;
      take = Math.min(out, pz.m_sat); pz.m_sat -= take; out -= take; H_surge -= take * pz.h_sat;
      take = Math.min(out, pz.m_stm); pz.m_stm -= take; H_surge -= take * pz.h_stm;
      var f2 = Math.min(-dm, pz.m_line);
      H_line = f2 < -dm ? -f2 * pz.h_line + (dm + f2) * (H_surge / dm) : booked;
    }
    if (dm === 0) H_line = booked;
    pz.h_line += (H_line - H_surge) / pz.m_line;

    /* 2. One phase to a region: hot water flashes, wet steam rains */
    if (pz.m_sub > 0 && pz.h_sub > hf) { mv = Math.min(1, (pz.h_sub - hf) / hfg) * pz.m_sub; pz.m_sub -= mv; addSteam(pz, mv, mv > 0 && pz.m_sub <= 0 ? pz.h_sub : hg); pz.h_sub = hf; }
    if (pz.m_sat > 0 && pz.h_sat >= hg) { addSteam(pz, pz.m_sat, pz.h_sat); pz.m_sat = 0; pz.h_sat = hf; }
    if (pz.m_sat > 0 && pz.h_sat > hf) { mv = (pz.h_sat - hf) / hfg * pz.m_sat; pz.m_sat -= mv; pz.h_sat = hf; addSteam(pz, mv, hg); }
    if (pz.m_stm > 0 && pz.h_stm < hg) { mv = (1 - Math.max(0, (pz.h_stm - hf) / hfg)) * pz.m_stm; pz.m_stm -= mv; pz.h_stm = hg; addPool(pz, mv, hf); }
    pz.water_solid = !(pz.m_stm > 0 && pz.m_stm / RHO(pz.h_stm, P) > NUM.solid_frac * V * (pz.water_solid ? NUM.solid_release : 1));

    /* 3. The water surface: steam loses its superheat to the pool, a pool below saturation condenses steam */
    var on = share(dt, pz.surface_s), cond = 0;
    if (on > 0 && pz.m_stm > 0) {
      if (pz.h_stm > hg && pz.m_sat > 0) { var e = pz.m_stm * (pz.h_stm - hg) * on; pz.h_stm -= e / pz.m_stm; pz.h_sat += e / pz.m_sat; }
      if (pz.m_sat > 0 && pz.h_sat < hf) { cond = Math.min(pz.m_sat * (hf - pz.h_sat) / hfg * on, pz.m_stm); addPool(pz, cond, pz.h_stm); pz.m_stm -= cond; }
    }

    /* 4. Heaters. A rod in steam heats nothing. The cutout below 6 in is the control layer's (HR2) */
    var zTop = heightOf(pz.V_liq), wetted = clip((zTop - Z_ROD[0]) / (Z_ROD[1] - Z_ROD[0]), 0, 1), kW = 0;
    BANK_KW.forEach(function (k, i) { var p = clip(+(drv.heaters || [])[i] || 0, 0, 1); kW += k * (i === 0 ? p : p >= 0.5 ? 1 : 0); });
    var Q = kW * wetted, dH = Q * dt;
    if (dH > 0) {
      if (pz.m_sub > NUM.liq_floor_kg && inverted(pz)) { e = dH / (pz.m_sub + pz.m_sat); pz.h_sub += e; pz.h_sat += e; }
      else {                                  /* each layer gets the heat of the rods that stand in it */
        var low = pz.m_sub > NUM.liq_floor_kg ? clip((heightOf(pz.m_sub / RHO(pz.h_sub, P)) - Z_ROD[0]) / (Math.min(zTop, Z_ROD[1]) - Z_ROD[0]), 0, 1) : 0;
        if (!(pz.m_sat > NUM.liq_floor_kg)) low = pz.m_sub > 0 ? 1 : 0;
        if (low > 0) pz.h_sub += low * dH / pz.m_sub;
        if (low < 1 && pz.m_sat > 0) pz.h_sat += (1 - low) * dH / pz.m_sat;
        else if (low < 1) Q = 0;
      }
    }

    /* 5. Steel, and the loss through the insulation */
    var w = pz.wall ? stepWall(pz, P, hf, hg, dt, drv.T_air_c === undefined ? T_AIR : drv.T_air_c) : { water: 0, loss: 0, boil: 0, cond: 0 };

    /* 6. The bottom layer mixes up, or joins the pool when it is as hot */
    if (pz.m_sub > 0 && pz.m_sat > 0 && (!pz.water_solid || inverted(pz))) { mv = pz.m_sub * share(dt, pz.layer_s); addPool(pz, mv, pz.h_sub); pz.m_sub -= mv; }
    if (pz.m_sub > 0 && pz.h_sub >= hf && !inverted(pz)) { addPool(pz, pz.m_sub, pz.h_sub); pz.m_sub = 0; }

    /* 7. Spray, in proportion to vessel flow: the head goes as its square. It falls through the steam and arrives saturated */
    var h_cold = drv.h_cold === undefined ? h_hot : drv.h_cold;
    var loopSpray = clip(+drv.spray || 0, 0, 1) * or0(drv.flow_frac) * D.SPRAY.full.value * C.gpm * RHO(h_cold, P), aux = or0(drv.spray_aux_kgs), sprayCond = 0;
    [[loopSpray, h_cold], [aux, drv.spray_aux_h]].forEach(function (s) {
      if (!(s[0] > 0)) return;
      if (!isFinite(s[1])) throw new Error('nss_pressurizer: spray needs its enthalpy');
      var ms = s[0] * dt, c = Math.min(or0(ms * (hf - s[1])) / Math.max(pz.h_stm - hf, 1), pz.m_stm);
      addPool(pz, ms + c, (ms * s[1] + c * pz.h_stm) / (ms + c)); pz.m_stm -= c; sprayCond += c / dt;
    });

    /* 8. Relief and safety. The safety is a spring on true pressure; PR-3V is where its driver says */
    if (!pz.safety_open && !pz.safety_shut && P >= C.psig(D.SAFETY.opens.value)) { pz.safety_open = true; pz.safety_lifts++; }
    else if (pz.safety_open && P <= C.psig(D.SAFETY.reseats.value)) pz.safety_open = false;
    var pos = clip(+drv.relief || 0, 0, 1) * (drv.relief_block === undefined ? 1 : clip(+drv.relief_block, 0, 1));
    var hR = pz.m_stm > 0 ? pz.h_stm : pz.m_sat > 0 ? pz.h_sat : pz.h_sub, gone = 0, safe = 0, H_gone = 0;
    var A_s = pz.safety_open ? areas().safety : 0, A_n = A_s + pos * areas().relief, left = dt;
    if (A_n > 0) {                            /* from the top down: what runs out leaves the rest of the step to what is under it */
      ['stm', 'sat', 'sub'].forEach(function (k) {
        var m = pz['m_' + k]; if (!(m > 0 && left > 0)) return;
        var g = criticalFlux(pz['h_' + k], P) * A_n, all = m <= g * left, kg = all ? m : g * left;
        pz['m_' + k] = all ? 0 : m - kg; left = all ? left - m / g : 0; gone += kg / dt; H_gone += kg * pz['h_' + k];
      });
      safe = gone * A_s / A_n; if (gone > 0) hR = H_gone / (gone * dt);
    }
    var pilot = gone - safe, more = or0(drv.quench_in_kgs), vent = stepQuench(pz.quench, dt, gone + more, more > 0 ? (gone * hR + more * drv.quench_in_h) / (gone + more) : hR);      /* more: letdown's relief */

    /* 9. The last steam joins a pool that can carry it without leaving a hole; then level, limits, and the next seat */
    if (pz.m_stm > 0 && pz.m_stm <= NUM.stm_floor_kg && pz.m_sat > 0) {
      var lost = Math.min(1, or0(pz.m_sat * (hf - pz.h_sat)) / (pz.m_stm * hfg)) * pz.m_stm / RHO(pz.h_stm, P);
      if (lost <= NUM.merge_lost_frac * V) { addPool(pz, pz.m_stm, pz.h_stm); pz.m_stm = 0; }
    }
    pz.emptied = pz.m_sub + pz.m_sat <= NUM.liq_floor_kg;
    var xp = pz.m_sat > 0 ? clip((pz.h_sat - hf) / hfg, 0, 1) : 0;
    pz.V_liq = clip((pz.m_sub > 0 ? pz.m_sub / RHO(pz.h_sub, P) : 0) + (pz.m_sat > 0 ? pz.m_sat * (1 - xp) / RHO(Math.min(pz.h_sat, hf), P) : 0), 0, V);
    if (pz.m_stm > 0) { e = clip(pz.h_stm, hg, W.h_v(W.LIMITS.TV_MAX, P)); pz.trimmed_kJ += (e - pz.h_stm) * pz.m_stm; pz.h_stm = e; }
    pz.avail_kg = drv.surge_avail_kg === undefined ? null : drv.surge_avail_kg;
    freeze(pz, P);

    var lvl = levelIn(pz.V_liq), T_pool = pz.m_sat > 0 ? Math.min(W.T_sat(P), TFH(pz.h_sat, P)) : W.T_sat(P), gauge = gaugeIn(lvl, T_pool, P);
    return {
      P: P, beyond_model: beyond, m_pzr: pz.m_pzr,
      surge_kgs: surge, surge_kW: H_line / dt,                     /* + into the vessel; the heat it carried at the loop end */
      surge_misfit_kJ: booked - H_line,                            /* owed to the loop; not 0 only when a step empties the surge line */
      surge_h: pz.h_line, T_surge_c: TFH(pz.h_line, P),
      external_kg: (loopSpray + aux - gone) * dt,                  /* the core's M_total is owed this, once */
      spray_kg: loopSpray * dt, spray_aux_kg: aux * dt,            /* what the loop owes for this step, kg */
      spray_kgs: loopSpray, spray_aux_kgs: aux, spray_cond_kgs: sprayCond,
      level_in: lvl, level_gauge_in: gauge, level_frac: pz.V_liq / V, heater_cutout: gauge < D.HEATERS.cutout.value,
      heater_kW: Q, heater_energized_kW: kW, heater_wetted: wetted,
      wall_kW: w.water, wall_cond_kgs: w.cond, wall_boil_kgs: w.boil, loss_kW: w.loss, surface_cond_kgs: cond / dt,
      T_steam_c: pz.m_stm > 0 ? TFH(pz.h_stm, P) : W.T_sat(P), T_pool_c: T_pool,
      relief_kgs: gone, safety_kgs: safe, pilot_kgs: pilot, relief_h: hR, safety_open: pz.safety_open, safety_lifts: pz.safety_lifts,
      water_solid: pz.water_solid, emptied: pz.emptied,
      quench: { P: pz.quench.P, T_c: pz.quench.T, level_in: pz.quench.level_in, water_kg: pz.quench.m },
      to_containment: vent                                         /* { kgs, h, air_kgs } */
    };
  }

  /* heat held: water and steam less P V, the surge line, the steel */
  function energy(pz) {
    var e = pz.m_stm * pz.h_stm + pz.m_sat * pz.h_sat + pz.m_sub * pz.h_sub - 1000 * pz.P_ref * V + pz.m_line * pz.h_line;
    if (pz.wall) pz.wall.forEach(function (L, i) { for (var j = 0; j < L.length; j++) e += L[j] * SHELL.S[i].C[j]; });
    return e;
  }

  RD.nss.pressurizer = {
    create: create, step: step, seat: seat, seatMass: seatMass, energy: energy, criticalFlux: criticalFlux, areas: areas,
    levelIn: levelIn, volumeAtLevel: volumeAtLevel, gaugeIn: gaugeIn,
    SURGE_NODE: D.SURGE_LINE.node, SPRAY_NODE: D.SPRAY_NODE, AUX_NODE: D.AUX_NODE, BANK_KW: BANK_KW,
    GEOM: { V_m3: V, length_m: H, inside_d_m: 2 * R, zero_m: Z0, steel_kg: SHELL.mass_kg, loss_UA: LOSS_UA }, NUM: NUM, WALL: WALL
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
