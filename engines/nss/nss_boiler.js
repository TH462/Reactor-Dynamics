/* nss_boiler.js: the NS Savannah's two boilers on one shared steam header. NSS_ENGINE_SPEC 5.6, 5.7, 12 (step 1).
 * SI inside: MPa, C, kJ/kg, kg/s, kW, m3, s. Boiler 0 is port (PS-E1), 1 starboard (PS-E2).
 *
 * Each boiler is one closed volume holding a mass M and an energy U; its pressure is the one at which they fill it. Water and
 * steam are at that pressure's saturation, so M and U are all the thermodynamics there is, and both are booked flow by flow.
 * SWELL is a separate state: how much of the steam sits below the surface (void_kg). It moves the level and nothing else,
 * so it cannot make or lose mass, and swell: 'held' freezes it.
 * The shell and drum steel (4.5) is a wall in layers that trades heat with the drum; its energy is kept beside U.
 * The header has no volume: every sub-step finds the header pressure at which the two boilers give what is asked. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, D = RD.nss && RD.nss.data && RD.nss.data.boiler;
  var W = RD.pwr2 && RD.pwr2.water, VT = RD.pwr2 && RD.pwr2.vtable;
  if (!D || !W) throw new Error('nss_boiler: load pwr2 water (and vtable) and nss_data_boiler first');
  var RHO = VT ? VT.rho_from_h : W.rho_from_h, TFH = VT ? VT.T_from_h : W.T_from_h;
  var C = D.CONV, N = D.CELLS, PMIN = W.LIMITS.P_MIN, PMAX = W.LIMITS.P_MAX;

  var H_MAX = 0.25;                                 /* s, longest sub-step; numerical only */
  var W_RATED = D.RATED.steam_lbhr * C.lbhr, PRIM_RATED = D.RATED.primary_Mlbhr * 1e6 * C.lbhr;
  var V = D.VOLUME.full_ft3 * C.ft3, P_ATM = C.atm_psi * C.psi;
  var DRY_KG = D.WATER.program_lb * D.WATER.dry_share * C.lb;

  /* ---------------------------------------------------------------- drum shape: straight part and 2:1 ends */
  var DIA = (D.VOLUME.drum_od_in - 2 * D.VOLUME.drum_wall_in) * C.inch, R = DIA / 2, LEN = D.VOLUME.drum_straight_in * C.inch;
  function drumVolume(h) {
    h = Math.max(0, Math.min(DIA, h));
    return LEN * (R * R * Math.acos(1 - h / R) - (R - h) * Math.sqrt(h * (DIA - h))) + Math.PI * h * h * (1.5 * DIA - h) / 6;
  }
  var V_DRUM = drumVolume(DIA), V_BELOW = V - V_DRUM;     /* V_BELOW: exchanger, risers, downcomers */
  function gaugeToHeight(g) { return R + (g - D.VOLUME.zero_below_center_in) * C.inch; }
  /* Volume under the surface <-> gauge inches. The voids sit below the drum, so the drum holds solid water and a pressure
   * difference gauge reads the surface (5.6). */
  function volumeAt(gauge_in) { return V_BELOW + drumVolume(gaugeToHeight(gauge_in)); }
  function levelOf(vol) {
    var v = vol - V_BELOW, lo = 0, hi = DIA, h = R, i, f, a;
    if (v <= 0) h = 0; else if (v >= V_DRUM) h = DIA;
    else for (i = 0; i < 40; i++) {
      f = drumVolume(h) - v;
      if (f > 0) hi = h; else lo = h;
      if (Math.abs(f) < 1e-10) break;
      a = LEN * 2 * Math.sqrt(h * (DIA - h)) + Math.PI * h * (DIA - h) / 2;     /* surface area */
      h -= f / a; if (!(h > lo && h < hi)) h = (lo + hi) / 2;
    }
    return (h - R) / C.inch + D.VOLUME.zero_below_center_in;
  }

  /* ---------------------------------------------------------------- swell: steam below the surface, steady */
  var VN, VK;
  (function () {
    var q = D.VOID.points.map(function (p) { return p.load * W_RATED / W.rho_v_sat(p.psia * C.psi); });
    VN = Math.log(D.VOID.points[1].ft3 / D.VOID.points[0].ft3) / Math.log(q[1] / q[0]);
    VK = D.VOID.points[0].ft3 * C.ft3 / Math.pow(q[0], VN);
  })();
  function steadyVoid(steam_kgs, P) { return steam_kgs > 0 ? VK * Math.pow(steam_kgs / W.rho_v_sat(P), VN) : 0; }

  /* ---------------------------------------------------------------- pressure from mass and energy */
  function solveP(M, U, P0) {
    var want = M / V, lo = PMIN, hi = PMAX, P = Math.max(lo, Math.min(hi, P0)), i, f, Pb = 0, fb = 0, slope, Pn;
    function miss(p) { return RHO((U + 1000 * p * V) / M, p) - want; }
    for (i = 0; i < 80; i++) {
      f = miss(P);
      if (f > 0) hi = P; else lo = P;
      if (f === 0 || hi - lo < 1e-11) break;
      if (i === 0) { Pb = P * 1.0002 + 1e-7; fb = miss(Pb); }
      slope = (f - fb) / (P - Pb);
      Pn = slope > 0 ? P - f / slope : NaN;
      if (Math.abs(Pn - P) < 1e-10) { P = Pn; break; }
      if (!(Pn > lo && Pn < hi) || (i > 12 && i % 3 === 0)) Pn = (lo + hi) / 2;
      Pb = P; fb = f; P = Pn;
    }
    return Math.max(PMIN, Math.min(PMAX, P));
  }

  /* Everything that follows from M, U and P. x < 0 is a boiler solid with water, x > 1 one with steam only. */
  function phases(b) {
    var P = b.P, h = (b.U_kJ + 1000 * P * V) / b.M_kg, hf = W.h_f(P), hg = W.h_g(P), x = (h - hf) / (hg - hf);
    var rg = W.rho_v_sat(P), Ts = W.T_sat(P), rl = W.rho_l(Ts, P), ms, Vl;
    if (x <= 0) { ms = 0; Vl = V; Ts = TFH(h, P); } else if (x >= 1) { ms = b.M_kg; Vl = 0; Ts = TFH(h, P); } else { ms = x * b.M_kg; Vl = (b.M_kg - ms) / rl; }
    return { h: h, hf: hf, hg: hg, x: x, rg: rg, rl: rl, T: Ts, steam: ms, water: b.M_kg - ms, Vl: Vl };
  }
  function voidVolume(b, p) {
    var a = D.VOID.max_share;
    return Math.max(0, Math.min(b.void_kg / p.rg, a * V_BELOW, a / (1 - a) * p.Vl, 0.95 * (V - p.Vl)));
  }

  /* What leaves by the steam nozzle: dry steam, unless the surface is at the top of the drum or the water is gone. */
  function outlet(b, p) {
    if (p.x <= 0 || p.x >= 1) return { h: p.h, rho: b.M_kg / V, dry: p.x >= 1 ? 1 : 0 };
    var y = Math.max(0, Math.min(1, (V - p.Vl - voidVolume(b, p)) / (D.STEAM.wet_share * V_DRUM)));
    return { h: p.hf + y * (p.hg - p.hf), rho: 1 / ((1 - y) / p.rl + y / p.rg), dry: y };
  }

  /* ---------------------------------------------------------------- heat from the primary, 5.6 */
  /* Conductance for a mean temperature difference dT, kW/K. The load term needs the heat and the heat needs UA: one
   * equation, q x (r0 + load (q/ref)^e) = dT, solved for q. */
  function conductance(flowShare, dT, wet) {
    var u = D.UA, r0 = u.base + u.flow * Math.pow(Math.max(u.flow_min, flowShare), u.flow_exp);
    var ref = u.load_ref_mw * 1000, full = C.ua / (u.base + u.flow + u.load), d = Math.abs(dT) * C.ua * wet, q = d / (r0 + u.load), i, g, s;
    if (!(d > 0)) return u.floor_share * full * wet;
    for (i = 0; i < 30; i++) {
      s = u.load * Math.pow(q / ref, u.load_exp);
      g = q * (r0 + s) - d;
      var qn = q - g / (r0 + s * (1 + u.load_exp));
      if (!(qn > 0)) qn = q / 10;
      if (Math.abs(qn - q) < 1e-9 * q) { q = qn; break; }
      q = qn;
    }
    return Math.max(q / Math.abs(dT), u.floor_share * full * wet);
  }

  /* Heat capacity at normal primary pressure, by table. water.cp_l is the slope along saturation, 2 % too high here. */
  var CPT = [];
  for (var ct = 0; ct <= 356; ct += 4) {
    var tc = Math.max(2, ct), pp = D.psig(D.RATED.primary_psig);
    CPT.push((W.h_l(tc + 2, pp) - W.h_l(tc - 2, pp)) / 4);
  }
  function cpAt(T) { var x = Math.max(0, Math.min(CPT.length - 1.001, T / 4)), i = Math.floor(x); return CPT[i] + (CPT[i + 1] - CPT[i]) * (x - i); }

  /* prim: { flow_kgs, cells_c: [8] } heat follows the loop's own cells, or { flow_kgs, in_c } the cells are marched here,
   * steady along the tube. Returns heat out of each cell, kW (minus: boiler warming a cold loop). */
  function heatFromPrimary(prim, Ts, wet, ua0) {
    var q = new Array(N), i, k, wf = Math.abs(prim.flow_kgs || 0), share = wf / PRIM_RATED, Tc = prim.cells_c, ua = ua0 || 500;
    var Tm = Tc ? mean(Tc) : prim.in_c, T, sum, g, e, was, wcp = wf * cpAt(Tm);
    for (k = 0; k < 40; k++) {
      sum = 0; was = ua;
      if (Tc) {
        /* The loop's cells are mixed, the ship's tube is not: r makes 8 mixed cells take what the tube takes. It is 1.04
         * at rated flow and fades out again in still water, where there is nothing to march. */
        var n = wcp > 0 ? ua / N / wcp : 1e9, r = 1 + 0.5 * n / (1 + 4 * n * n);
        g = ua / N * r;
        for (i = 0; i < N; i++) { q[i] = g * (Tc[i] - Ts); sum += q[i]; }
        ua = conductance(share, sum / ua, wet);
      } else {
        e = wcp > 0 ? Math.exp(-ua / N / wcp) : 0; T = prim.in_c;
        for (i = 0; i < N; i++) { q[i] = wcp * (1 - e) * (T - Ts); T -= (1 - e) * (T - Ts); sum += q[i]; }
        wcp = wf * cpAt((prim.in_c + T) / 2);
        ua = conductance(share, ua > 0 ? sum / ua : 0, wet);
      }
      if (Math.abs(ua - was) <= 1e-8 * ua) break;
    }
    return { cells: q, total: sum, ua: ua, out_c: Tc ? Tc[N - 1] : (wcp > 0 ? T : prim.in_c) };
  }
  function mean(a) { var s = 0; for (var i = 0; i < a.length; i++) s += a[i]; return s / a.length; }

  /* ---------------------------------------------------------------- shell and drum steel, 4.5 */
  var S = D.STEEL, NL = S.layers, SC = S.btuF * C.btuF / NL;                       /* kJ/K per layer */
  var SA = SC * NL / (S.rho_kg_m3 * S.cp_btu * C.btulb * 1.8 * S.wall_in * C.inch);  /* m2: that steel at that thickness */
  var SK = S.k_W_mK * SA / (S.wall_in * C.inch / NL) / 1000;                       /* kW/K between layer centers */
  /* One implicit step, layer 0 at the inside, against the drum at Td. Returns heat given to the drum, kW. */
  function stepSteel(T, Td, wet, h) {
    var film = S.film_dry_W_m2K + (S.film_wet_W_m2K - S.film_dry_W_m2K) * wet;
    var g0 = 1 / (1 / (2 * SK) + 1000 / (film * SA)), r = h / SC, cc = [], dd = [], i, m, lo, up, was = 0, now = 0;
    for (i = 0; i < NL; i++) {
      was += T[i]; lo = i ? SK : g0; up = i < NL - 1 ? SK : 0;
      m = 1 + r * (lo + up) - (i ? r * SK * cc[i - 1] : 0);
      cc[i] = r * up / m; dd[i] = (T[i] + (i ? r * SK * dd[i - 1] : r * g0 * Td)) / m;
    }
    for (i = NL - 1; i >= 0; i--) { T[i] = dd[i] + (i < NL - 1 ? cc[i] * T[i + 1] : 0); now += T[i]; }
    return (was - now) * SC / h;
  }

  /* ---------------------------------------------------------------- steam */
  var KLINE = W_RATED / Math.sqrt(D.STEAM.line_loss_psi * C.psi * W.rho_v_sat(D.psig(D.BLOWDOWN.ref_psig)));
  var KVALVE = (function () { var P = D.psig(D.STEAM.valve_ref_psig); return 2 * W_RATED / Math.sqrt(P * W.rho_v_sat(P)); })();
  var KSAFE = (function () { var P = D.psig(D.SAFETY.rated_psig); return D.SAFETY.pair_lbhr * C.lbhr / 2 / Math.sqrt(P * W.rho_v_sat(P)); })();
  var P_BACK = D.STEAM.back_psia * C.psi;
  function valveFlow(opening, Ph) {
    if (!(opening > 0) || Ph <= P_BACK) return 0;
    return opening * KVALVE * Math.sqrt(Ph * W.rho_v_sat(Ph) * (1 - Math.pow(P_BACK / Ph, 2)));
  }

  /* A broken steam line, kg/s: choked down to 0.55 of the pressure in it, then less, to nothing at the pressure outside.
   * 0.667 is saturated steam's own (Napier: 51.45 lb/h per in2 and psia gives 0.65). Water in it goes by the weight of the mixture */
  function breakFlow(area, P, back, rho) {
    if (!(area > 0) || P <= back) return 0;
    var y = Math.max(0, (back / P - 0.55) / 0.45); return D.STEAM.break_flow * area * Math.sqrt(P * 1e6 * rho * (1 - y * y));
  }
  /* L: per boiler { P0: pressure if no steam left, a: MPa lost per kg/s of steam over this sub-step, c2: line conductance
   * squared x density }. Flow and pressure fall together, so a nearly level pair cannot swing however long the step.
   * A stop-check valve in each line (record 21.8): no flow back into a boiler. */
  function lineFlow(L, Ph) {
    if (!(L.c2 > 0) || L.P0 <= Ph) return 0;
    var w = 2 * (L.P0 - Ph) / (L.a + Math.sqrt(L.a * L.a + 4 * (L.P0 - Ph) / L.c2));
    return Math.min(w, L.max, Math.sqrt(L.c2 * D.STEAM.choke_share * L.P0));
  }
  /* Safeties open during this sub-step: the flow that fits the pressure it leaves. M, U: with everything else booked.
   * In a boiler solid with water a few kg move the pressure from set point to reseat, so the valve opens and shuts inside
   * the step: then it passes just what brings the drum to reseat, and is shut at the end. */
  function safetyFlow(b, M, U, Pe, h, o, can) {
    var n = (b.safety[0] ? 1 : 0) + (b.safety[1] ? 1 : 0), k, i, w, set = D.psig(D.SAFETY.reseat_psig);
    function P(w) { return solveP(M - h * w, U - h * w * o.h, b.P); }
    function full(p) { return n * KSAFE * Math.sqrt(p * o.rho); }
    function root(f, hi) { var lo = 0, m; for (i = 0; i < 40 && hi - lo > 1e-7 * hi; i++) { m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } return (lo + hi) / 2; }
    function flow() { return root(function (x) { return full(P(x)) - x; }, Math.min(can, full(Math.max(Pe, b.P)))); }
    if (n && P(0) <= set) { b.safety = [false, false]; return 0; }
    w = n ? flow() : 0;
    for (k = 0; k < 2; k++) {       /* each is judged at the pressure left with the others already flowing */
      if (!b.safety[k] && (n ? P(w) : Math.max(Pe, b.P)) >= D.psig(D.SAFETY.open_psig[k])) { b.safety[k] = true; n++; w = flow(); }
    }
    if (!n) return 0;
    if (P(w) > set) return w;
    b.safety = [false, false];
    return root(function (x) { return P(x) - set; }, w);
  }
  /* least: the header's lowest pressure, that of the room when it is open to it */
  function solveHeader(L, ask, opening, Pold, torn, least) {
    var top = 0, i, lo = least || P_BACK, hi, P, f, flo, fhi, side = 0;
    for (i = 0; i < 2; i++) if (L[i].c2 > 0) top = Math.max(top, L[i].P0);
    if (!(top > lo)) return { P: opening > 0 || ask > 0 || least ? lo : Pold, w: [0, 0], torn: 0 };
    function gap(p) { return lineFlow(L[0], p) + lineFlow(L[1], p) - ask - valveFlow(opening, p) - torn(p); }
    hi = top; flo = gap(lo); fhi = gap(hi);
    if (flo <= 0) P = lo;                             /* more is asked than both can give */
    else if (fhi >= 0) P = hi;                        /* nothing asked */
    else for (i = 0; i < 60; i++) {
      P = (lo * fhi - hi * flo) / (fhi - flo); f = gap(P);
      if (Math.abs(f) < 1e-9 || hi - lo < 1e-13) break;
      if (f > 0) { lo = P; flo = f; if (side === 1) fhi /= 2; side = 1; } else { hi = P; fhi = f; if (side === -1) flo /= 2; side = -1; }
    }
    var w = [lineFlow(L[0], P), lineFlow(L[1], P)]; return { P: P, w: w, torn: Math.min(torn(P), Math.max(0, w[0] + w[1])) };
  }

  /* ---------------------------------------------------------------- state */
  function pick(x, i, dflt) { var v = Array.isArray(x) ? x[i] : x; return v === undefined || v === null ? dflt : v; }

  /* create(options): each a number for both boilers or [port, stbd].
   *   pressure_mpa            drum pressure; or power_kW with primary [{flow_kgs, in_c | cells_c}, ..]: the pressure that heat needs
   *   level_in (-3.1) or water_kg;  steam_kgs: the steady steam flow the swell starts from (with power_kW: worked out, h_feed)
   *   stop_open (1)   swell: 'physical' | 'held'   steel_c (as the drum); steel: false leaves the steel out */
  function create(o) {
    o = o || {};
    var st = { t: 0, header_mpa: 0, swell: o.swell || 'physical', boilers: [] };
    for (var i = 0; i < 2; i++) {
      var P = pick(o.pressure_mpa, i), Q = pick(o.power_kW, i), ws = pick(o.steam_kgs, i);
      if (P === undefined && Q !== undefined) P = pressureForHeat(o.primary[i], Q);
      if (P === undefined) throw new Error('nss_boiler.create: give pressure_mpa, or power_kW and primary');
      if (ws === undefined) ws = Q > 0 ? Q / (W.h_g(P) - pick(o.h_feed, i, 700)) : 0;
      var rg = W.rho_v_sat(P), rl = W.rho_l(W.T_sat(P), P), vv = steadyVoid(ws, P), wk = pick(o.water_kg, i), Vl;
      Vl = wk !== undefined ? wk / rl : volumeAt(pick(o.level_in, i, -3.1)) - vv;
      if (!(Vl >= 0 && Vl <= V)) throw new Error('nss_boiler.create: that water does not fit');
      var ml = Vl * rl, mg = (V - Vl) * rg;
      var b = { M_kg: ml + mg, U_kJ: ml * W.h_f(P) + mg * W.h_g(P) - 1000 * P * V, P: P, void_kg: vv * rg,
        stop: pick(o.stop_open, i, 1), safety: [false, false], ua: 1000, w: ws };
      b.P = solveP(b.M_kg, b.U_kJ, P);
      b.steel_c = S.on && o.steel !== false ? new Array(NL).fill(pick(o.steel_c, i, W.T_sat(P))) : null;
      st.boilers.push(b); st.header_mpa = Math.max(st.header_mpa, b.P);
    }
    return st;
  }
  function pressureForHeat(prim, Q) {
    var lo = 20, hi = 340, m, i;
    for (i = 0; i < 60; i++) { m = (lo + hi) / 2; if (heatFromPrimary(prim, m, 1).total > Q) lo = m; else hi = m; }
    return W.P_sat(m);
  }

  /* ---------------------------------------------------------------- one sub-step */
  function sub(st, h, dr, acc) {
    var L = [], B = [], i, k, b, p;
    for (i = 0; i < 2; i++) {
      b = st.boilers[i]; p = phases(b);
      var r = { p: p, out: outlet(b, p), prim: pick(dr.primary, i) }, want = Math.max(0, Math.min(1, pick(dr.stop_open, i, b.stop)));
      r.heat = r.prim ? heatFromPrimary(r.prim, p.T, Math.min(1, p.water / DRY_KG), b.ua) : { cells: new Array(N).fill(0), total: 0, ua: 0, out_c: NaN };
      if (r.heat.ua > 0) b.ua = r.heat.ua;
      b.stop = want < b.stop ? Math.max(want, b.stop - h / D.STEAM.stop_shut_s) : Math.min(want, b.stop + h / D.STEAM.stop_open_s);
      r.feed = Math.max(0, pick(dr.feed_kgs, i, 0)); r.h_feed = pick(dr.feed_h, i, 0);
      if (r.feed > 0 && !(r.h_feed > 0)) throw new Error('nss_boiler.step: feed_h missing');
      /* feed line torn: what runs back out of the drum through it, worked out by the ship (nss_whole.js) */
      var can = 0.2 * b.M_kg / h;                    /* never take more than a fifth of what is there in one sub-step */
      r.blow = p.water > 0 && b.P > P_ATM ? Math.min(can, pick(dr.blowdown, i, 0) * D.BLOWDOWN.share_of_steam * W_RATED *
        Math.sqrt((b.P - P_ATM) / (D.psig(D.BLOWDOWN.ref_psig) - P_ATM))) : 0;
      var hb = p.x <= 0 || p.x >= 1 ? p.h : p.hf;
      r.steel = b.steel_c ? stepSteel(b.steel_c, p.T, Math.min(1, p.water / (0.1 * DRY_KG)), h) : 0;
      r.back = Math.min(can, Math.max(0, pick(dr.feed_back_kgs, i, 0))); r.h_back = r.back > 0 ? pick(dr.feed_back_h, i, 0) : 0; r.back_x = r.back > 0 ? Math.max(0, Math.min(1, (r.h_back - p.hf) / (p.hg - p.hf))) : 0;
      if (r.back > 0 && !(r.h_back > 0)) throw new Error('nss_boiler.step: feed_back_h missing');
      r.M = b.M_kg + h * (r.feed - r.blow - r.back);
      r.U = b.U_kJ + h * (r.heat.total + r.steel + r.feed * r.h_feed - r.blow * hb - r.back * r.h_back);
      var P0 = solveP(r.M, r.U, b.P), w = Math.min(can, Math.max(b.w, 0.05 * W_RATED)), a = 0, wl = b.stop > 0 ? b.w : 0;
      function slope() { a = b.stop > 0 ? (P0 - solveP(r.M - h * w, r.U - h * w * r.out.h, P0)) / w : 0; }
      slope();
      r.safe = safetyFlow(b, r.M - h * wl, r.U - h * wl * r.out.h, P0 - a * wl, h, r.out, can);   /* spring valves act by themselves (HR2) */
      if (r.safe > 0) { r.M -= h * r.safe; r.U -= h * r.safe * r.out.h; P0 = solveP(r.M, r.U, b.P); slope(); }
      /* its line torn off: the flow that fits the pressure it leaves, as for the safeties. Before the stop it blows from the drum. After it (at the flow
       * nozzle, between stop and stop-check) it blows from the line: half the line's loss on either side of it [estimate], and the stop ends it */
      var c2 = Math.pow(b.stop * KLINE, 2) * r.out.rho, after = !!pick(dr.line_after, i, false), w0 = after ? Math.min(b.w, Math.sqrt(c2 * D.STEAM.choke_share * P0)) : 0;
      function at(x) { var P = solveP(r.M - h * x, r.U - h * x * r.out.h, b.P); return after ? c2 > 0 ? P - Math.pow(x + w0, 2) / (2 * c2) : 0 : P; }
      function through(x) { var P = at(x); return breakFlow(hole, P, Pb, r.out.rho * Math.max(0, P) / P0); }
      var hole = pick(dr.line_break, i, 0), Pb = pick(dr.line_back_mpa, i, P_ATM), lo = 0, hi, x, n; r.torn = 0;
      if (hole > 0 && P0 > Pb) {
        hi = Math.min(can, breakFlow(hole, P0, Pb, r.out.rho)); if (after) hi = Math.min(hi, Math.sqrt(c2 * D.STEAM.choke_share * P0)); for (n = 0; n < 40 && hi - lo > 1e-7 * hi; n++) { x = (lo + hi) / 2; if (through(x) > x) lo = x; else hi = x; }
        r.torn = (lo + hi) / 2; r.M -= h * r.torn; r.U -= h * r.torn * r.out.h; P0 = solveP(r.M, r.U, b.P); slope();
      }
      r.E = { blow: r.blow * hb, safe: r.safe * r.out.h, torn: r.torn * r.out.h, back: r.back * r.h_back };
      var line = { P0: P0, a: Math.max(0, a), c2: c2, max: can };
      /* the header draws from the line past the break: its pressure, straightened about the last flow */
      if (hole > 0 && after && c2 > 0) { var v = r.torn + w0; line.P0 = Math.min(P0, P0 - (v * v - 2 * v * w0) / (2 * c2)); line.a += v / c2; line.c2 = 2 * c2; }
      L.push(line);
      B.push(r);
    }
    /* Water carried over makes the throttle pass more: by the volume of what the boilers sent last sub-step. */
    var wt = st.boilers[0].w + st.boilers[1].w, vol = 0;
    for (i = 0; i < 2; i++) vol += st.boilers[i].w * B[i].p.rg / B[i].out.rho;
    var wetter = B[0].out.dry < 1 || B[1].out.dry < 1 ? Math.sqrt(wt > 0 ? wt / vol : 1) : 1;
    var hd = solveHeader(L, Math.max(0, dr.steam_kgs || 0), Math.max(0, dr.steam_valve || 0) * wetter, st.header_mpa, function (q) { return breakFlow(dr.header_break, q, dr.header_back_mpa || P_ATM, W.rho_v_sat(q) * wetter * wetter); }, dr.header_break > 0 ? dr.header_back_mpa || P_ATM : 0);
    st.header_mpa = hd.P;
    for (i = 0; i < 2; i++) {
      b = st.boilers[i]; r = B[i]; p = r.p; w = hd.w[i];
      b.M_kg = r.M - h * w; b.U_kJ = r.U - h * w * r.out.h; b.w = w;
      b.P = solveP(b.M_kg, b.U_kJ, L[i].P0 - L[i].a * w);
      var q = phases(b), v0 = voidVolume(b, p);
      if (st.swell === 'held') b.void_kg = v0 * q.rg;              /* same volume below the surface, whatever happens */
      else {
        /* Steam made: all of it, from the steam balance, against what the tubes make after warming the feed. The
         * difference is flashing, of which only a share lifts the surface. Cold feed cuts the second, so the level shrinks. */
        var hfg = q.hg - q.hf, all = r.out.dry * (w + r.safe + r.torn) + r.back_x * r.back + (q.steam - p.steam) / h;
        var tubes = (r.heat.total - r.feed * (q.hf - r.h_feed)) / hfg, f = D.VOID.flash_share;
        var made = q.x > 0 && q.x < 1 ? f * all + (1 - f) * tubes : 0;
        var to = steadyVoid(made, b.P) * q.rg;
        b.void_kg = to + (b.void_kg - to) * Math.exp(-h / D.VOID.tau_s);
      }
      b.void_kg = voidVolume(b, q) * q.rg;
      var A = acc[i];
      for (k = 0; k < N; k++) A.cells[k] += r.heat.cells[k] * h;
      A.steam += w * h; A.steamE += w * h * r.out.h; A.safe += r.safe * h; A.blow += r.blow * h; A.feed += r.feed * h;
      A.lost += (r.E.blow + r.E.safe + r.E.torn + r.E.back) * h; A.back += r.back * h; A.backE += r.E.back * h; A.torn += r.torn * h; A.tornE += r.E.torn * h; A.steel += r.steel * h; A.out_c = r.heat.out_c; A.dry = r.out.dry;
    }
    acc.torn += hd.torn * h; st.t += h;
  }

  /* step(state, dt, drivers): advances by exactly dt. Two-element lists are [port, stbd].
   *   primary    [{ flow_kgs, cells_c: [8] } or { flow_kgs, in_c }]: tube water, inlet end first
   *   feed_kgs, feed_h (kJ/kg)   steam_kgs: imposed total   steam_valve: opening, 1 passes rated flow; both may be given
   *   line_break m2, line_back_mpa, line_after: each boiler's line broken, before its stop or (line_after) between it and the stop-check; header_break m2, header_back_mpa: the shared line
   *   feed_back_kgs, feed_back_h: water or steam that leaves a drum backward through a torn feed line
   *   stop_open 0..1: where each stop is sent   blowdown 0..1: valve opening
   * Returns read(state) with heat and flows averaged over dt. */
  function step(st, dt, dr) {
    var acc = [0, 1].map(function () { return { cells: new Array(N).fill(0), steam: 0, steamE: 0, safe: 0, blow: 0, feed: 0, lost: 0, steel: 0, torn: 0, tornE: 0, back: 0, backE: 0 }; }); acc.torn = 0;
    var n = Math.max(1, Math.ceil(dt / H_MAX - 1e-9));
    for (var i = 0; i < n; i++) sub(st, dt / n, dr || {}, acc);
    var out = read(st);
    acc.forEach(function (A, j) {
      var o = out.boilers[j];
      o.Q_cells_kW = A.cells.map(function (x) { return x / dt; });
      o.Q_kW = o.Q_cells_kW.reduce(function (a, x) { return a + x; }, 0);
      o.primary_out_c = A.out_c; o.steam_kgs = A.steam / dt; o.steam_kW = A.steamE / dt; o.safety_kgs = A.safe / dt;
      o.blowdown_kgs = A.blow / dt; o.feed_kgs = A.feed / dt; o.other_loss_kW = A.lost / dt; o.steam_dryness = A.dry; o.torn_kgs = A.torn / dt; o.torn_kW = A.tornE / dt; o.back_kgs = A.back / dt; o.back_kW = A.backE / dt; o.steel_kW = A.steel / dt;
    });
    out.steam_kgs = out.boilers[0].steam_kgs + out.boilers[1].steam_kgs;
    out.header_torn_kgs = acc.torn / dt;
    return out;
  }

  /* heat [port, stbd], kJ, that the tubes were booked to give and the water in them could not take: it stays in the boiler */
  function giveBack(st, kJ) {
    st.boilers.forEach(function (b, i) { if (kJ[i]) { b.U_kJ += kJ[i]; b.P = solveP(b.M_kg, b.U_kJ, b.P); } });
  }

  function read(st) {
    return {
      header_mpa: st.header_mpa,
      boilers: st.boilers.map(function (b) {
        var p = phases(b), vv = voidVolume(b, p), lv = levelOf(p.Vl + vv), s = D.VOLUME.tap_span_in / 2;
        return {
          pressure_mpa: b.P, T_sat_c: p.T, water_kg: p.water, steam_kg: p.steam, void_m3: vv,
          level_in: lv,                                                  /* true surface */
          gauge_in: Math.max(-s, Math.min(s, lv)),                       /* what the gauge can show; cup and air faults are the instrument's */
          ua_kW_K: b.ua, stop_open: b.stop, safety_open: b.safety.slice(),
          steel_c: b.steel_c ? b.steel_c.slice() : null, steel_kJ: b.steel_c ? SC * b.steel_c.reduce(function (x, y) { return x + y; }, 0) : 0
        };
      })
    };
  }

  RD.nss.boiler = {
    create: create, step: step, giveBack: giveBack, read: read, conductance: conductance, heatFromPrimary: heatFromPrimary, pressureForHeat: pressureForHeat,
    levelOf: levelOf, volumeAt: volumeAt, steadyVoid: steadyVoid, stepSteel: stepSteel,
    SI: { V: V, V_drum: V_DRUM, W_rated: W_RATED, primary_rated: PRIM_RATED }
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
