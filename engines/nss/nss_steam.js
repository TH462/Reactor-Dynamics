/* nss_steam.js: the NS Savannah's steam plant and feed plant, all by hand. NSS_ENGINE_SPEC 5.7, 7, 8. Data: nss_data_steam.js.
 * SI inside: MPa, C, kJ/kg, kg/s, kW, s. Boiler 0 is port, 1 starboard. The shaft and the ship are nss_ship.js.
 *
 * STEAM: header -> throttle -> nozzles -> high pressure turbine -> bleed to deaerator -> moisture separator -> low pressure turbine
 *   -> bleed to first heater and evaporators -> main condenser. Beside it: astern turbine, dump, two generators on their own
 *   condensers, feed pump turbines (exhaust heats the third heater), ejectors, ship's low pressure steam, blowdown heating.
 * WATER: hotwell -> condensate pumps -> ejectors -> first heater -> deaerator -> main or port feed pumps -> third heater -> feed valves.
 *
 * ORDER WITH THE BOILERS. Steam drawn depends on header pressure and the boiler module finds that pressure, so:
 *   1 demand(state, header_mpa, header_h)  the last header's -> steam_kgs, and steam_valve, the opening that asks for the same
 *   2 boiler.step with steam_valve         flow falls with pressure inside the step, as a real valve's does
 *   3 step(state, dt, { header_mpa, header_h, steam_kgs, ... })   steam_kgs is what the boilers really gave
 * What was given and not drawn is owed (state.owed): it is in the books and is taken back within seconds. Without steam_kgs what
 * is drawn is what was given.
 *
 * NO CONTROL HERE (HR2). Trips and regulators act through the orders and belong to the control layer: dump below 410 psig drum or
 * above 5 psig condenser, throttle on low oil, generator back pressure, deaerator pressure and makeup, feed. What acts by itself is
 * mechanical: check valves, reliefs, the clutch, and the lock that keeps ahead and astern steam apart (5.7).
 * BOOKS: books(state) is what is inside, state.ledger what crossed the edge, closure(state) the difference: both near 0, always. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, D = RD.nss && RD.nss.data && RD.nss.data.steam, W = RD.pwr2 && RD.pwr2.water;
  if (!D || !W) throw new Error('nss_steam: load pwr2 water and nss_data_steam first');
  var C = D.CONV, LBH = C.lbhr, PSI = C.psi, PATM = C.atm_psi * PSI, H = 0.5;     /* s, longest sub-step */
  /* where a rising function crosses 0: false position, the stuck end halved (Illinois). Returns an end if it never does */
  function cross(f, lo, hi) {
    var a = f(lo), b = f(hi), x, y, side = 0, i;
    if (a >= 0) return lo; if (b <= 0) return hi;
    for (i = 0; i < 50; i++) {
      x = (lo * b - hi * a) / (b - a); y = f(x);
      if (Math.abs(y) < 1e-10 || hi - lo < 1e-12) break;
      if (y > 0) { hi = x; b = y; if (side === 1) a /= 2; side = 1; } else { lo = x; a = y; if (side === -1) b /= 2; side = -1; }
    }
    return x;
  }
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }

  /* ---------------------------------------------------------------- saturated water and steam, by table on ln P. The shared water file
   * stops at 20 C; a condenser in a cold sea does not, so below 22 C: Clausius-Clapeyron, 4.184 and 1.85 kJ/kg-C [standard] */
  var TAB = [], LP0 = Math.log(6e-4), LP1 = Math.log(9), NP = 480, DLP = (LP1 - LP0) / NP;
  function hfT(T) { return T < 22 ? W.h_l_sat(22) - 4.184 * (22 - T) : W.h_l_sat(T); }
  var HFG22 = W.h_fg_T(22), P22 = W.P_sat(22);
  function psatT(T) { return T < 22 ? P22 * Math.exp(-HFG22 / 0.4615 * (1 / (T + 273.15) - 1 / 295.15)) : W.P_sat(T); }
  function tsatP(P) { if (P >= P22) return W.T_sat(P); return 1 / (1 / 295.15 - 0.4615 / HFG22 * Math.log(P / P22)) - 273.15; }
  (function () {
    var s = 0, T0 = 0, h0 = 0, P0 = 0, i, P, T, hf, hg;
    for (i = 0; i <= NP; i++) {
      P = Math.exp(LP0 + i * DLP); T = tsatP(P); hf = hfT(T); hg = T < 22 ? hfT(22) + HFG22 - 1.85 * (22 - T) : W.h_g(P);
      if (i) s += (hf - h0 - (P - P0)) / ((T + T0) / 2 + 273.15);          /* dh - v dP, v = 0.001 m3/kg, MPa to kJ */
      TAB.push([T, hf, hg, s, s + (hg - hf) / (T + 273.15)]); T0 = T; h0 = hf; P0 = P;
    }
  })();
  function sat(P, k) { var x = clip((Math.log(P) - LP0) / DLP, 0, NP - 1e-9), i = Math.floor(x), a = TAB[i][k]; return a + (TAB[i + 1][k] - a) * (x - i); }
  /* water's temperature from its enthalpy, by table every 4 kJ/kg. Above saturation pressure by dP MPa: 0.63 kJ/kg of it is pressure
   * at 150 C, where the feed line works [derived], so 0.1 C at most is lost */
  var TL = [];
  (function () { for (var i = 0, T = 0, k; i <= 300; i++) { for (k = 0; k < 40; k++) T -= (hfT(T) - 4 * i) / 4.3; TL.push(T); } })();
  function tl(h, dP) { var x = clip((h - 0.63 * (dP || 0)) / 4, 0, 299.999), i = Math.floor(x); return TL[i] + (TL[i + 1] - TL[i]) * (x - i); }
  function hf(P) { return sat(P, 1); }
  function hg(P) { return sat(P, 2); }
  /* enthalpy after an expansion without loss from (P1, h1) to P2 */
  function expand(P1, h1, P2) {
    var T = sat(P1, 0) + 273.15, g = hg(P1), s, s2, T2;
    s = h1 <= g ? sat(P1, 4) - (g - h1) / T : sat(P1, 4) + (h1 - g) / (T + (h1 - g) / 5);
    s2 = sat(P2, 4); T2 = sat(P2, 0) + 273.15;
    return s <= s2 ? hg(P2) - T2 * (s2 - s) : hg(P2) + T2 * (s - s2);
  }
  /* flow through a nozzle or valve: 1 while choked, then down an ellipse to 0 at equal pressures */
  var RC = D.AHEAD.critical_ratio;
  function psi(r) { return r >= 1 ? 0 : r <= RC ? 1 : Math.sqrt(1 - Math.pow((r - RC) / (1 - RC), 2)); }
  /* valve of coefficient c in front of something whose pressure is k times its flow: flow per unit of pressure */
  function through(c, k) {
    if (!(c > 0)) return 0;
    if (k * c <= RC) return c;
    var lo = 0, hi = Math.min(c, 1 / k), m, i;
    for (i = 0; i < 40; i++) { m = (lo + hi) / 2; if (c * psi(k * m) > m) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }

  /* ---------------------------------------------------------------- data in SI */
  var A = D.AHEAD, B = D.ASTERN, G = D.TG, U = D.USERS, F = D.FEED, X = D.COND, per = LBH / PSI;    /* lb/hr per psia -> kg/s per MPa */
  var NOZ = A.nozzle_lbhr_psia * per, KFIRST = A.first_stage_psia_per_lbhr / per, KX = A.crossover_psia_per_lbhr / per, KB = A.lp_bleed_psia_per_lbhr / per;
  var UA3 = D.H3.UA_btuhrF * C.btuhrF, UA1 = D.LPH.UA_btuhrF * C.btuhrF, HP = C.hp, GAL = C.gal;
  /* chest pressure over flow for n open nozzles: choked, or on the ellipse, where first stage pressure also follows flow */
  function chest(n) {
    var a = 1 / (n * NOZ), k = KFIRST;
    if (k / a <= RC) return a;
    var lo = Math.max(a, k), hi = 20 * lo, m, i;
    for (i = 0; i < 60; i++) { m = (lo + hi) / 2; if (n * NOZ * m * psi(k / m) < 1) lo = m; else hi = m; }
    return (lo + hi) / 2;
  }
  var CHEST = {}, SW = {};
  function chestK(n) { return CHEST[n] || (CHEST[n] = chest(n)); }
  /* the throttle: steam goes as its position. [sourced] The builder's computer study of 1962 (o4741092, 5.5.1, Figure 6) has steam flow over valve
   * position as a function of steam temperature alone */
  function swallow(x, n) {                               /* kg/s per MPa of steam at the throttle */
    if (!(x > 0) || !(n > 0)) return 0;
    if (SW.x === x && SW.n === n) return SW.y;
    SW.x = x; SW.n = n; SW.y = x * through(A.valve_lbhr_psia * per, chestK(n)); return SW.y;
  }
  /* a wheel's torque line, turbine shaft referred to the propeller's: best efficiency at best speed, falling as a parabola */
  function wheel(w, drop, eff, best, ref) {
    if (!(w > 0) || !(drop > 0)) return { T0: 0, sl: 0 };
    var wx = best * Math.PI / 30 * Math.sqrt(drop / ref), p = 1000 * w * drop * eff;
    return { T0: 2 * p / wx, sl: p / (wx * wx) };
  }

  /* ---------------------------------------------------------------- orders: stand until changed. All by hand */
  var ORDERS = {
    throttle_ahead: 0, throttle_astern: 0, throttle_fast: false,   /* 0..1 where each throttle is sent; fast: emergency speed */
    throttle_trip: false,                                          /* true: ahead shuts in 3 s and stays shut */
    astern_guard: 0, nozzles: A.nozzles_normal,                    /* 0..1; nozzles open at the turbine, by hand there */
    dump: 0, bleed: D.DA.bleed_normal, da_steam: 0, exhaust_dump: D.H3.dump_normal,     /* 0..1 valve openings */
    exhaust_surplus: 0, da_dump: 0,                                /* 0..1: feed pump exhaust, and deaerator steam, to the main condenser */
    tg_kw: [0, 0],                                                 /* electric load on each generator; 0 with run false = off */
    tg_run: [false, false], main_feed: [false, false], feed_over_psi: F.over_psi, port_feed: false, port_suction: 'da',
    feed_valve: [0, 0], feed_local: [false, false],                /* local: a man at the valve, air not needed */
    /* evaporator: 1 is 9,760 gallons a day */
    circ_pump: false, condensate: [false, false], ejector: true, gland: true, evaporator: 1, hotel_kgs: U.hotel_lbhr * LBH,
    makeup: 0, tank_refill_kgs: 0, tap_kgs: 0,                     /* tap: primary makeup taken after the feed pumps */
    aux_boiler: false, condensate_out_kgs: 0                       /* condensate_out: to the filter backflush, before the deaerator */
  };
  /* What other systems give. All true unless told: power to each motor, control air */
  var SUPPLY = { throttle: true, guard: true, circ: true, condensate: [true, true], port_feed: true, aux_circ: true, aux_condensate: true, dump: true, air: true, aux_boiler: true };

  /* ---------------------------------------------------------------- state */
  function condenser(T, kg, tube, air) { return { T: T, kg: kg, tube: tube, air_kg: air }; }
  function create(o) {
    o = o || {};
    var sea = o.sea_c === undefined ? 12 : o.sea_c, da = o.da_c === undefined ? 131 : o.da_c, lv = o.da_level_in === undefined ? D.DA.normal_in : o.da_level_in;
    var st = {
      t: 0, orders: clone(ORDERS), supply: clone(SUPPLY), pos: { ahead: 0, astern: 0, guard: 0, dump: 0, feed: [0, 0] }, pump: [0, 0],
      cond: condenser(o.cond_c === undefined ? sea + 8 : o.cond_c, X.hot_kg * 0.6, X.tube_kJK, 0.0), aux: [], da: { kg: 0, h: 0 }, h3_c: o.h3_c === undefined ? da : o.h3_c,
      tank: { kg: D.MAKEUP.tank_gal * GAL * 997, h: hfT(D.MAKEUP.tank_c) }, owed: { kg: 0, kJ: 0 }, shaft_owed_kJ: 0, last_shaft_kJ: 0, work: null
    };
    st.aux = [0, 1].map(function () { return condenser(sea + 5, G.hot_kg, G.tube_kJK, 0); });
    st.da.h = hfT(da); st.da.kg = (lv * D.DA.gal_in + D.DA.below_gal) * GAL * W.rho_l_sat(da);
    set(st.orders, o.orders, ORDERS, 'order'); set(st.supply, o.supply, SUPPLY, 'supply');
    ['ahead', 'astern'].forEach(function (k) { st.pos[k] = st.orders['throttle_' + k]; });
    st.pos.guard = st.orders.astern_guard; st.pos.dump = st.orders.dump; st.pos.feed = st.orders.feed_valve.slice(); st.pump = st.orders.main_feed.map(Number);
    if (o.cond_air_kg !== undefined) st.cond.air_kg = o.cond_air_kg;
    st.ledger = {}; LEDGER.forEach(function (k) { st.ledger[k] = 0; }); st.ledger.start = books(st);
    return st;
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function set(to, from, known, what) {
    for (var k in from || {}) { if (!(k in known)) throw new Error('nss_steam: no ' + what + ' ' + k); if (from[k] !== undefined) to[k] = clone(from[k]); }
  }
  var LEDGER = ['steam_kg', 'steam_kJ', 'blow_kg', 'blow_kJ', 'refill_kg', 'refill_kJ', 'auxb_kg', 'auxb_kJ', 'pump_kJ',
    'feed_kg', 'feed_kJ', 'tap_kg', 'tap_kJ', 'loss_kg', 'loss_kJ', 'shaft_kJ', 'tg_kJ', 'sea_kJ', 'hotel_kJ'];
  var IN = 9;                                        /* the first nine come in, the rest go out */
  function condE(c) { return c.kg * hfT(c.T) + c.tube * c.T; }
  function books(st) {
    var m = st.cond.kg + st.da.kg + st.tank.kg + st.owed.kg, e = condE(st.cond) + st.da.kg * st.da.h + st.tank.kg * st.tank.h + D.H3.metal_kJK * st.h3_c + st.owed.kJ + st.shaft_owed_kJ;
    st.aux.forEach(function (c) { m += c.kg; e += condE(c); });
    return { kg: m, kJ: e };
  }
  function closure(st) {
    var l = st.ledger, b = books(st), kg = b.kg - l.start.kg, kJ = b.kJ - l.start.kJ;
    LEDGER.forEach(function (k, i) { var s = i < IN ? 1 : -1; if (/_kg$/.test(k)) kg -= s * l[k]; else kJ -= s * l[k]; });
    return { kg: kg, kJ: kJ };
  }

  /* ---------------------------------------------------------------- pressures inside */
  function airP(c, V) { return c.air_kg * 0.287 * (c.T + 273.15) / V / 1000; }
  function condP(c, V) { return psatT(c.T) + airP(c, V); }
  function daT(st) { return tl(st.da.h); }
  function daLevel(st) { return (st.da.kg / W.rho_l_sat(daT(st)) / GAL - D.DA.below_gal) / D.DA.gal_in; }

  /* ---------------------------------------------------------------- every steam flow at a header pressure and shaft speed */
  /* The separator in the steam main, ahead of every user (ST 115): its water goes to the deaerator, dry steam to the rest */
  function separator(P, h) {
    var m = clip((hg(P) - h) / (hg(P) - hf(P)), 0, U.separator_most);
    return { m: m, h: m > 0 ? (h - m * hf(P)) / (1 - m) : h };
  }
  function flows(st, Ph, h, w, blow) {
    var o = st.orders, q = {}, i, live = clip(2 * (Ph / (U.dead_psia * PSI) - 1.02), 0, 1), full = live * clip(Ph / (U.full_at_psia * PSI), 0, 1), Pc = condP(st.cond, X.V_m3), Pd = psatT(daT(st));
    var from = o.aux_boiler && st.supply.aux_boiler ? 1 : 0;                 /* the auxiliary boiler takes the 150 psig users: ejectors, glands, hotel */
    q.ejector = o.ejector ? U.ejector_lbhr * LBH * (from ? 1 : full) : 0;
    q.hotel = Math.min(o.hotel_kgs, 7500 * LBH) * (from ? 1 : full);
    q.auxb = from ? Math.min(D.AUXB.lbhr * LBH, q.ejector + q.hotel) : 0;
    q.losses = live * U.losses_lbhr * LBH * clip(Ph / (455 * PSI), 0, 1);
    q.blowheat = U.blow_heat_lb_lb * (blow || 0) * full;
    q.da_steam = o.da_steam * U.da_steam_lbhr * LBH / (455 * PSI) * Ph * psi(Pd / Ph);
    q.da_steam *= live;
    q.dump = live * st.pos.dump * D.DUMP.lbhr * LBH / (D.DUMP.at_psia * PSI) * Ph * psi(Pc / Ph);

    q.tg = [0, 1].map(function (k) {
      var pa = condP(st.aux[k], G.V_m3), dr = Math.max(1, h - expand(Ph, h, pa)), r = tgRef() / dr, most, kw, s;
      if (Ph <= pa) return { w: 0, kW: 0, can_kW: 0, h: h };
      most = (G.idle_lbhr + G.lbhr_kW * G.rated_kW * G.overload) * Math.min(1.1, Ph / (445 * PSI));       /* lb/hr, valves wide open */
      var can = clip((most / r - G.idle_lbhr) / G.lbhr_kW, 0, G.rated_kW * G.overload);
      /* no more than what the nozzles pass against this back pressure makes, nor than the heat in it: the bus is told, so it cannot take more */
      var idle = G.idle_lbhr * Math.min(1, Ph / (100 * PSI)), pass = live * most * LBH * Math.sqrt(1 - Math.pow(pa / Ph, 2)), per = r * LBH * dr * G.gen_eff;
      can = clip(Math.min(can, (pass / (r * LBH) - idle) / G.lbhr_kW, G.lbhr_kW * per < 1 ? idle * per / (1 - G.lbhr_kW * per) : can), 0, can);
      if (!o.tg_run[k]) return { w: 0, kW: 0, can_kW: can, h: h };
      kw = Math.min(Math.max(0, o.tg_kw[k]), can); s = (idle + G.lbhr_kW * kw) * r * LBH;
      s = Math.min(s, pass); if (!(s > 1e-6)) return { w: 0, kW: 0, can_kW: 0, h: h }; kw = Math.min(kw, s * dr * G.gen_eff);
      return { w: s, kW: kw, can_kW: can, h: h - kw / G.gen_eff / s };
    });

    q.live = live; q.feed = feedPumps(st, Ph, h, Pd, live);
    var other = q.ejector + q.hotel - q.auxb + q.losses + q.blowheat + q.da_steam + q.dump + q.tg[0].w + q.tg[1].w + q.feed.steam;

    /* main turbines: flow is a fixed share of throttle pressure, and that falls with all the steam in the line */
    var ya = st.pos.astern > 0 ? 0 : live * swallow(st.pos.ahead, o.nozzles);
    var yb = st.pos.ahead > 0 ? 0 : live * st.pos.astern * through(B.valve_lbhr_psia * per * st.pos.guard, 1 / (B.flow_lbhr_psia * per));
    var kl = D.MAIN.loss_psi * PSI / Math.pow(D.MAIN.loss_at_lbhr * LBH, 2) * (D.MAIN.loss_psia * PSI) / Ph, y = ya + yb, a = kl * y;
    /* Pt = Ph - kl (other + y Pt)^2 */
    var bb = 2 * kl * other * y + 1, cc = kl * other * other - Ph, cone, Pt = a * y > 0 ? 2 * -cc / (bb + Math.sqrt(bb * bb - 4 * a * y * cc)) : -cc / bb;
    /* Back pressure: a row of stages passes sqrt(1 - (outlet/inlet)^2) of what it passes into a vacuum (Stodola) [standard] */
    for (i = 0; i < 6 && y > 0 && Pc > 0.02 * Ph; i++) {
      var cone = Math.sqrt(Math.max(0, 1 - Math.pow(Pc / Math.max(Pt, 1e-3), 2))), y1 = y * cone;
      a = kl * y1; bb = 2 * kl * other * y1 + 1; var P1 = a * y1 > 0 ? 2 * -cc / (bb + Math.sqrt(bb * bb - 4 * a * y1 * cc)) : -cc / bb;
      if (Math.abs(P1 - Pt) < 1e-9) break; Pt = P1;
    }
    Pt = Math.max(1e-3, Pt); q.Pt = Pt; cone = Math.sqrt(Math.max(0, 1 - Math.pow(Pc / Pt, 2))); ya *= cone; yb *= cone;
    ahead(q, st, ya * Pt, Pt, h, w, Pc, Pd); astern(q, yb * Pt, h, w, Pc);
    q.total = other + (q.ahead.w + q.astern.w) + q.ahead.evap_main;
    q.Pc = Pc; q.Pd = Pd;
    return q;
  }
  var TGREF = 0;
  function tgRef() { if (!TGREF) { var P = G.ref_psia * PSI; TGREF = hg(P) - expand(P, hg(P), G.ref_cond_inHg * C.inHg); } return TGREF; }

  /* Water carried over from a flooded boiler: the separator never takes all the flow, a heater never gets less than LEAST kJ/kg [numerical] */
  var WETTEST = 0.9, LEAST = 100;
  var HOOD = X.hood_inHg * C.inHg / Math.pow(X.hood_lbhr * LBH, 2) * X.hood_at_inHg * C.inHg;
  function ahead(q, st, w, Pt, h, om, Pc, Pd) {
    var o = st.orders, r = { w: w, T0: 0, sl: 0, bleed: 0, sep: 0, lpb: 0, evap: 0, evap_main: 0, exhaust: 0, Pch: Pc, Pfirst: Pc, Px: Pc, Pb: Pc, work: 0 };
    var ev = o.evaporator * U.evaporator_lbhr * LBH;
    q.ahead = r; r.lph = heater1(st, 0, 0, 0, 0, 0);
    if (!(w > 1e-6)) { r.evap_main = q.live * ev * clip(Pt / (U.full_at_psia * PSI), 0, 1); r.h_x = r.h_b = r.h_e = h; return; }
    /* hood: exhaust is 0.74 of throttle flow, near enough for a small loss. */
    Pc += HOOD * Math.pow(0.74 * w, 2) / Pc;
    r.Pch = Math.max(Pc, chestK(o.nozzles) * w); r.Pfirst = Math.max(Pc, KFIRST * w);
    /* crossover pressure: what is left after bleed and separator has to pass the low pressure blades */
    var lo = Pc, hi = Math.max(Pc * 1.0001, KX * w), P, dr, hx, bl, sp, Wa, hs, m, kb = o.bleed * D.DA.bleed_lbhr_psia * per;
    var lines = null;
    function hp(P) {
      dr = Math.max(0, h - expand(r.Pch, h, P)); lines = wheel(w, dr, A.eff_hp * A.fit, A.best_rpm, A.drop_hp_kJ);
      r.whp = (lines.T0 - lines.sl * om) * om / 1000; hx = h - r.whp / w;
      bl = P > Pd ? Math.min(0.5 * w, kb * P * psi(Pd / P)) : 0;
      m = clip((hg(P) - hx) / (hg(P) - hf(P)), 0, WETTEST); sp = m > A.outlet_moisture ? (w - bl) * (m - A.outlet_moisture) / (1 - A.outlet_moisture) : 0;
      return w - bl - sp;
    }
    P = cross(function (p) { return p - KX * hp(p); }, lo, hi); Wa = hp(P); r.Px = P; r.bleed = bl; r.sep = sp; r.h_x = hx; r.h_s = hf(P); r.T0 = lines.T0; r.sl = lines.sl;
    hs = (hx * (Wa + sp) - r.h_s * sp) / Wa; r.h_lp = hs;
    dr = Math.max(0, hs - expand(P, hs, Pc)); lines = wheel(Wa, dr, A.eff_lp * A.fit, A.best_rpm, A.drop_lp_kJ);
    r.Pb = clip(KB * Wa, Pc, P);
    /* the low pressure wheels share one speed line; the steam bled half way has done its part of the drop */
    var share = dr > 0 ? clip((hs - expand(P, hs, r.Pb)) / dr, 0, 1) : 0, per1;
    per1 = (lines.T0 - lines.sl * om) * om / 1000 / Wa;                        /* kJ/kg if all went through */
    r.h_b = hs - per1 * share;
    var evs = clip((r.Pb - 0.055) / 0.02, 0, 1);
    r.evap = Math.min(0.2 * Wa, ev * evs); r.evap_main = q.live * (ev - r.evap) * clip(Pt / (U.full_at_psia * PSI), 0, 1);
    r.lph = heater1(st, r.Pb, r.h_b, r.sep, r.h_s, 0.3 * Wa); r.lpb = r.lph.steam;
    var gone = (r.lpb + r.evap) / Wa, eff = 1 - gone * (1 - share);
    r.T0 += lines.T0 * eff; r.sl += lines.sl * eff; r.wlp = per1 * Wa * eff;
    r.exhaust = Wa - r.lpb - r.evap; r.h_e = hs - per1; r.work = r.whp + r.wlp; r.Wa = Wa;
  }
  function astern(q, w, h, om, Pc) {
    var r = { w: w, T0: 0, sl: 0, work: 0, h_e: h, Pch: Pc }; q.astern = r;
    if (!(w > 1e-6)) return;
    Pc += HOOD * w * w / Pc;
    r.Pch = Math.max(Pc, w / (B.flow_lbhr_psia * per));
    var l = wheel(w, h - expand(r.Pch, h, Pc), B.eff, B.best_rpm, B.drop_kJ);
    r.T0 = -l.T0; r.sl = l.sl; r.work = (r.T0 - r.sl * om) * om / 1000; r.h_e = h - r.work / w;
  }
  /* First heater: condensate against the low pressure bleed and the separator's drains. No store of its own */
  function heater1(st, Pb, hb, drains, hd, most) {
    var o = st.orders, c = condensate(st), w = c.main + c.aux[0] + c.aux[1], hin = 0, r = { w: w, steam: 0, in_c: st.cond.T, out_c: st.cond.T, Q: 0 };
    r.pumps = c; if (!(w > 1e-6)) return r;
    hin = (c.main * hfT(st.cond.T) + c.aux[0] * hfT(st.aux[0].T) + c.aux[1] * hfT(st.aux[1].T)) / w;
    r.h_in = hin; r.in_c = tl(hin); r.out_c = r.in_c;
    if (!(Pb > 0)) return r;
    var Ts = sat(Pb, 0), hs = hf(Pb);
    /* the ejectors have warmed it first, by about 4 C; the difference to the shell is what counts */
    r.Q = Math.max(0, w * 4.19 * (1 - Math.exp(-UA1 / (w * 4.19))) * (Ts - r.in_c));
    r.steam = clip((r.Q - drains * Math.max(0, hd - hs)) / Math.max(LEAST, hb - hs), 0, most || 0);
    r.out_c = r.in_c + r.Q / (w * 4.19); return r;
  }
  function condensate(st) {
    var o = st.orders, s = st.supply, i, main = 0, aux;
    for (i = 0; i < 2; i++) if (o.condensate[i] && s.condensate[i]) main += Math.min(D.CPUMP.rated_gpm, D.CPUMP.normal_gpm * st.cond.kg / X.hot_kg);
    aux = st.aux.map(function (c) { return s.aux_condensate ? Math.min(D.CPUMP.aux_rated_gpm, D.CPUMP.aux_gpm * c.kg / G.hot_kg) * C.gpm * 995 : 0; });
    return { main: main * C.gpm * 995, aux: aux };
  }

  /* ---------------------------------------------------------------- feed pumps, third heater, feed valves */
  function feedPumps(st, Ph, h, Pd, live) {
    var o = st.orders, dr = st.drum || [Ph, Ph], T = daT(st), rho = W.rho_l_sat(T), dry = daLevel(st) <= 0, i, r = { main: 0, port: 0, steam: 0, tank: 0, w: [0, 0] };
    var held = Math.min(F.shutoff_psig * PSI + Pd, Math.max(dr[0], dr[1]) + (st.supply.air ? o.feed_over_psi : F.shutoff_psig) * PSI);
    var top = [0, 1].map(function (k) { return Pd + Math.pow(st.pump[k], 2) * (held - Pd); });
    var strength = live * Ph / (F.rated_psia * PSI), pq = F.rated_gpm * F.rated_psi;                       /* gpm x psi the turbine can lift */
    function main1(k, P) {
      if (!(st.pump[k] > 0.05) || dry) return 0;
      var most = Math.min(F.main_gpm * st.pump[k], pq * strength / Math.max(50, (P - Pd) / PSI) - F.recirc_gpm);
      return Math.max(0, most) * clip((top[k] - P) / (F.droop_psi * PSI), 0, 1) * C.gpm * rho;
    }
    var tank = o.port_suction === 'tank', Ps = tank ? PATM : Pd, on = o.port_feed && st.supply.port_feed && (tank ? st.tank.kg > 50 : !dry);
    function port(P) {
      if (!on) return 0;
      return F.port_gpm * Math.sqrt(clip((F.port_shut_psi - (P - Ps) / PSI) / (F.port_shut_psi - F.port_psi), 0, F.port_most * F.port_most)) * C.gpm * rho;
    }
    var kv = F.valve_lbhr * LBH / Math.sqrt(F.valve_psi * PSI);
    function valves(P) { for (var k = 0, s = o.tap_kgs; k < 2; k++) { r.w[k] = P > dr[k] ? st.pos.feed[k] * kv * Math.sqrt(P - dr[k]) : 0; s += r.w[k]; } return s; }
    var lo = Pd, hi = Math.max(top[0], top[1], Ps + F.port_shut_psi * PSI), P;
    P = cross(function (p) { return valves(p) - main1(0, p) - main1(1, p) - port(p); }, lo, hi); r.each = [main1(0, P), main1(1, P)]; r.main = r.each[0] + r.each[1]; r.port = port(P);
    /* the pumps' sum and the valves' agree to the search; whatever is left goes to neither */
    var ask = valves(P), give = r.main + r.port, k = ask > 0 ? Math.min(1, give / ask) : 0; r.w[0] *= k; r.w[1] *= k; r.tap = o.tap_kgs * k; r.total = r.w[0] + r.w[1] + r.tap;
    var cut = give > 0 ? r.total / give : 0; r.main *= cut; r.port *= cut; r.each[0] *= cut; r.each[1] *= cut;
    r.P = P; r.tank = tank ? r.port : 0; r.kW = 0; r.h_ex = h; r.recirc = 0;
    for (i = 0; i < 2; i++) if (st.pump[i] > 0.05) {
      var gpm = r.each[i] / rho / C.gpm + (dry ? 0 : F.recirc_gpm * st.pump[i]), hh = gpm * Math.max(0, P - Pd) / PSI / 1714;
      var s = Math.min(F.idle_lbhr * st.pump[i] + F.lbhr_hp * hh, 1.2 * (F.idle_lbhr + F.lbhr_hp * 257) * strength) * LBH, kw = hh / F.pump_eff * HP;
      kw = Math.min(kw, 0.15 * h * s); r.steam += s; r.kW += kw;
    }
    if (r.steam > 0) r.h_ex = h - r.kW / r.steam;
    r.port_kW = r.port / rho * 1000 * Math.max(0, P - Ps) / F.port_eff;                                    /* m3/s x kPa */
    return r;
  }
  /* Exhaust of the feed pumps: a hand valve lets part go to the deaerator, the heater condenses the rest at the pressure that takes */
  function heater3(st, w, hx, Pd, sat3) {
    var kd = st.orders.exhaust_dump * D.H3.dump_lbhr * LBH / (D.H3.dump_psia * PSI), g = 2 * UA3, lo, hi = (D.H3.relief_psig + C.atm_psi) * PSI, P, d, c, e;
    var ks = st.orders.exhaust_surplus * D.H3.surplus_lbhr * LBH / ((D.H3.surplus_psig + C.atm_psi) * PSI), Pk = condP(st.cond, X.V_m3);
    lo = ks > 0 ? Math.min(Pd, Pk) : Pd;                             /* with its valve to the condenser open the heater can sit below the deaerator */
    if (!(w > 0)) return { P: Pd, dump: 0, cond: 0, relief: 0, surplus: 0, Q: 0, h_d: hf(Pd) };
    function gives(P) { return Math.max(LEAST, hx - hf(P)); }
    function takes(P) { d = kd * P * psi(Pd / P); c = Math.max(0, g * (sat(P, 0) - st.h3_c)) / gives(P); e = ks * P * psi(Pk / P); return d + c + e; }
    if (takes(hi) < w) { P = hi; return { P: P, dump: d, cond: c, surplus: e, relief: w - d - c - e, Q: c * gives(P), h_d: hx - gives(P) }; }
    if (takes(lo) >= w) { P = lo; c = w; return { P: P, dump: 0, cond: w, surplus: 0, relief: 0, Q: w * gives(P), h_d: hx - gives(P) }; }
    P = cross(function (p) { return takes(p) - w; }, lo, hi); takes(P); c = w - d - e; return { P: P, dump: d, cond: c, surplus: e, relief: 0, Q: c * gives(P), h_d: hx - gives(P) };
  }

  /* ---------------------------------------------------------------- one condenser over one sub-step, implicit in its temperature */
  function stepCond(c, h, inKg, inKJ, outKgs, sea_kgs, sea_c, UA) {
    var Cs = sea_kgs * 3.99, eff = Cs > 0 ? Cs * (1 - Math.exp(-UA / Cs)) : 0, out = Math.min(outKgs * h, 0.5 * c.kg), hO = hfT(c.T);
    var kg = c.kg + inKg - out, E = condE(c) + inKJ - out * hO, T = c.T, i, f;
    for (i = 0; i < 12; i++) {
      f = kg * hfT(T) + c.tube * T + h * eff * (T - sea_c) - E;
      var d = f / (kg * 4.2 + c.tube + h * eff); T -= d; if (Math.abs(d) < 1e-10) break;
    }
    var Q = (E - kg * hfT(T) - c.tube * T); c.kg = kg; c.T = T;                /* heat to the sea is what is left: the books close */
    return { kg: out, kJ: out * hO, sea_kJ: Q, sea_out_c: Cs > 0 ? sea_c + Q / h / Cs : sea_c };
  }
  function stepAir(c, V, h, leak, ej) {
    var full = X.ejector_full_inHg * C.inHg, k = ej ? X.ejector_lbhr * LBH : 0, Pa = airP(c, V), m;
    var into = leak * LBH * clip(1 - condP(c, V) / PATM, 0, 1);
    /* removed in proportion to air pressure, up to ten times: implicit while proportional */
    if (Pa < X.hog * full) { m = k * 0.287 * (c.T + 273.15) / V / 1000 / full; c.air_kg = (c.air_kg + into * h) / (1 + m * h); } else c.air_kg = c.air_kg + (into - X.hog * k) * h;
    c.air_kg = Math.max(0, c.air_kg);
  }
  function seaFlow(st, V) {
    var kn = Math.max(0, V || 0) / C.kn, pump = st.orders.circ_pump && st.supply.circ ? X.pump_gpm : 0;
    return Math.max(st.scoop_blocked ? 0 : X.scoop_gpm * kn / X.scoop_kn, pump);                      /* swing checks: the stronger one feeds */
  }

  /* ---------------------------------------------------------------- one sub-step */
  function move(x, to, full, h) { return x < to ? Math.min(to, x + h / full) : Math.max(to, x - h / full); }
  function sub(st, h, inp, Ph, hh, acc) {
    var o = st.orders, s = st.supply, p = st.pos, K = D.STROKE, i, L = st.ledger;
    /* valves. Ahead and astern steam are never on together: each waits for the other to be shut */
    var toA = o.throttle_trip ? 0 : clip(o.throttle_ahead, 0, 1), toB = clip(o.throttle_astern, 0, 1);
    if (p.astern > 0 || (toB > 0 && toA > 0)) toA = 0;
    if (p.ahead > 0) toB = 0;
    if (o.throttle_trip) p.ahead = move(p.ahead, 0, K.trip, h);
    else if (s.throttle) p.ahead = move(p.ahead, toA, o.throttle_fast ? K.ahead_fast : K.ahead, h);
    if (s.throttle) p.astern = move(p.astern, toB, o.throttle_fast ? K.astern_fast : K.astern, h);
    if (s.guard) p.guard = move(p.guard, clip(o.astern_guard, 0, 1), K.guard, h);
    p.dump = move(p.dump, s.dump && s.air ? clip(o.dump, 0, 1) : 0, K.dump, h);
    for (i = 0; i < 2; i++) {
      p.feed[i] = move(p.feed[i], s.air || o.feed_local[i] ? clip(o.feed_valve[i], 0, 1) : 0, K.feed_air, h);
      st.pump[i] = move(st.pump[i], o.main_feed[i] ? 1 : 0, o.main_feed[i] ? F.start_s : F.coast_s, h);
    }
    st.drum = inp.boiler_mpa ? inp.boiler_mpa.slice() : [Ph, Ph];
    var blow = inp.blowdown_kgs || 0, hb = blow > 0 ? inp.blowdown_h : 0, w = inp.shaft_w || 0, sea = inp.sea_c === undefined ? 12 : inp.sea_c;
    var main = separator(Ph, hh), hs = main.h, q = flows(st, Ph, hs, w, blow), a = q.ahead, b = q.astern, f = q.feed, daH = st.da.h, x3 = heater3(st, f.steam, f.h_ex, q.Pd);

    /* turbine windage: air and steam in the casing drag on the wheels; the heat stays in the condenser */
    var n = w * 30 / Math.PI, wind = A.windage_hp_atm * HP * 1000 * Math.pow(Math.abs(n) / A.windage_rpm, 3) * q.Pc / PATM, Tw = Math.abs(w) > 1e-3 ? wind / w : 0;
    var T0 = a.T0 + b.T0 - Tw, sl = a.sl + b.sl, shaft = (T0 - sl * w) * w / 1000 * h;

    /* main condenser */
    var ownKg = h * (a.exhaust + b.w + q.dump), ownKJ = h * (a.exhaust * a.h_e + b.w * b.h_e + q.dump * hs + wind / 1000);
    /* surplus exhaust, and steam let out of the deaerator */
    var off = Math.min(st.orders.da_dump * D.DA.dump_lbhr_psia * per * q.Pd * psi(q.Pc / q.Pd), 0.02 * st.da.kg / h), offH = hg(q.Pd);
    ownKg += h * (x3.surplus + off); ownKJ += h * (x3.surplus * f.h_ex + off * offH);
    var mk = o.makeup > 0 ? Math.min(st.tank.kg, h * o.makeup * D.MAKEUP.gpm * C.gpm * 997 * Math.sqrt(clip(1 - q.Pc / PATM, 0, 1))) : 0;
    ownKg += mk; ownKJ += mk * st.tank.h;
    /* the ship's own account of the shaft work it took last step (it books at its mean speed): the difference is heat here */
    ownKJ += st.shaft_owed_kJ; st.shaft_owed_kJ = 0;
    var gpm = seaFlow(st, inp.ship_ms), kgs = gpm * C.gpm * 1025;
    var drawn = q.total / (1 - main.m), moist = drawn - q.total;
    var c = stepCond(st.cond, h, ownKg, ownKJ, a.lph.pumps.main, kgs, sea, X.UA_kW_K * Math.sqrt(gpm / X.UA_gpm)), cx = [], kaux = s.aux_circ ? G.sea_gpm * C.gpm * 1025 : 0;
    for (i = 0; i < 2; i++) cx.push(stepCond(st.aux[i], h, h * q.tg[i].w, h * q.tg[i].w * q.tg[i].h, a.lph.pumps.aux[i], kaux, sea, G.UA_btuhrF * C.btuhrF));
    var ab = o.aux_boiler && s.aux_boiler, steam150 = o.ejector && (ab || Ph > 100 * PSI), seal = o.gland && (ab || Ph > 100 * PSI);
    stepAir(st.cond, X.V_m3, h, X.leak_lbhr * (seal ? 1 : X.gland_lost), steam150);
    st.aux.forEach(function (y) { stepAir(y, G.V_m3, h, X.leak_lbhr / 5 * (seal ? 1 : X.gland_lost), steam150); });
    st.sealed = !!seal;

    /* deaerator: everything that comes together there */
    var kg = c.kg + cx[0].kg + cx[1].kg, kJ = c.kJ + cx[0].kJ + cx[1].kJ;
    function add(m, e) { kg += h * m; kJ += h * m * e; }
    add(moist, hf(Ph)); add(q.ejector, hs); add(a.lpb, a.h_b); add(a.sep, a.h_s || 0); add(a.bleed, a.h_x); add(q.da_steam, hs); add(q.blowheat, hs); add(blow, hb);
    var cOut = Math.max(0, o.condensate_out_kgs), hOut = hfT(D.MAKEUP.flush_c); add(-cOut, hOut); L.tap_kg += h * cOut; L.tap_kJ += h * cOut * hOut;
    add(-off, offH); add(x3.dump, f.h_ex); add(x3.cond, x3.h_d);
    var evIn = a.evap * a.h_b + a.evap_main * hs, evKg = a.evap + a.evap_main; add(evKg, U.evaporator_drain_btulb * C.btulb); add(q.hotel, U.hotel_drain_btulb * C.btulb);
    var hotel = h * (evIn - evKg * U.evaporator_drain_btulb * C.btulb + q.hotel * (hs - U.hotel_drain_btulb * C.btulb));
    /* feed out; the pumps' work goes into the water, and what recirculates brings its share back */
    var fromDa = f.total - f.tank, hin = f.total > 0 ? (fromDa * daH + f.tank * st.tank.h) / f.total : daH, work = f.kW + f.port_kW, hp = hin, back = 0;
    var rec = [0, 1].reduce(function (z, k) { return z + (st.pump[k] > 0.05 ? F.recirc_gpm * st.pump[k] * C.gpm * 930 : 0); }, 0);
    if (f.total > 0) { back = f.kW * rec / (rec + f.main || 1); hp = hin + (work - back) / f.total; } else back = work;
    kJ += h * back;
    st.da.kg += kg - h * fromDa; var E = (st.da.kg - kg + h * fromDa) * daH + kJ - h * fromDa * daH;
    st.tank.kg -= mk + h * f.tank;
    st.da.h = E / st.da.kg;
    /* third heater */
    var wf = f.w[0] + f.w[1], Cw = wf * 4.4, Tin = tl(hp, 3), e3 = Cw > 0 ? Cw * (1 - Math.exp(-2 * UA3 / Cw)) : 0;
    var Tm = (st.h3_c * D.H3.metal_kJK + h * (x3.Q + e3 * Tin)) / (D.H3.metal_kJK + h * e3), Qf = e3 * (Tm - Tin), hfeed = wf > 0 ? hp + Qf / wf : hp;
    st.h3_c = Tm;
    /* vents, reliefs and overflow */
    var lost = h * (q.losses + x3.relief), lostE = h * (q.losses * hs + x3.relief * f.h_ex), vents = 0;
    [st.cond].concat(st.aux).forEach(function (y, k) {
      var V = k ? G.V_m3 : X.V_m3, Po = (X.vent_psig + C.atm_psi) * PSI, over = (condP(y, V) - Po) / (X.vent_full_psi * PSI); if (!(over > 0)) return;
      /* what boils off cools the rest; never more than brings it back to the vent's pressure. A dry condenser passes steam on as it came */
      var g = Math.max(hg(Po), k ? q.tg[k - 1].h : ownKg > 0 ? Math.min(ownKJ / ownKg, hs) : 0), T1 = sat(Po, 0), can = y.T > T1 ? (condE(y) - y.kg * hfT(T1) - y.tube * T1) / (g - hfT(T1)) : 0, m = Math.min(can, 0.95 * y.kg, h * X.vent_lbhr * LBH * Math.min(1, over)), E = condE(y) - m * g, T = y.T, n;
      y.kg -= m; for (n = 0; n < 12; n++) { var dT = (y.kg * hfT(T) + y.tube * T - E) / (y.kg * 4.2 + y.tube); T -= dT; if (Math.abs(dT) < 1e-10) break; }
      y.T = T; y.air_kg *= Math.exp(-h * Math.min(1, over) / 5); vents += m; lost += m; lostE += E - condE(y) + m * g;
    });
    var Pr = (D.DA.relief_psig + C.atm_psi) * PSI, Pd = psatT(daT(st)), v;
    var daRel = 0, spill = 0;
    if (Pd > Pr) { v = Math.min(0.02 * st.da.kg, st.da.kg * (st.da.h - hf(Pr)) / hg(Pr) * Math.min(1, h)); st.da.h = (st.da.kg * st.da.h - v * hg(Pr)) / (st.da.kg - v); st.da.kg -= v; lost += v; lostE += v * hg(Pr); daRel = v; }
    v = (daLevel(st) - D.DA.top_in) * D.DA.gal_in * GAL * 930; if (v > 0) { v *= Math.min(1, h / 5); st.da.kg -= v; lost += v; lostE += v * st.da.h; spill = v; }
    if (o.tank_refill_kgs > 0) { var rf = h * o.tank_refill_kgs, hr = hfT(D.MAKEUP.tank_c); st.tank.h = (st.tank.kg * st.tank.h + rf * hr) / (st.tank.kg + rf); st.tank.kg += rf; L.refill_kg += rf; L.refill_kJ += rf * hr; }

    /* the steam main: given against drawn, the separator's water included. The auxiliary boiler's share comes in at the same price as the header's */
    var given = inp.steam_kgs === undefined ? drawn : inp.steam_kgs;
    st.owed.kg += h * (given - drawn); st.owed.kJ += h * (given - drawn) * hh;
    L.steam_kg += h * given; L.steam_kJ += h * given * hh; L.blow_kg += h * blow; L.blow_kJ += h * blow * hb; L.auxb_kg += h * q.auxb; L.auxb_kJ += h * q.auxb * hs;
    L.pump_kJ += h * f.port_kW; L.feed_kg += h * wf; L.feed_kJ += h * wf * hfeed; L.tap_kg += h * f.tap; L.tap_kJ += h * f.tap * hp;
    L.loss_kg += lost; L.loss_kJ += lostE; L.shaft_kJ += shaft; L.tg_kJ += h * (q.tg[0].kW + q.tg[1].kW) / G.gen_eff; L.sea_kJ += c.sea_kJ + cx[0].sea_kJ + cx[1].sea_kJ; L.hotel_kJ += hotel;
    st.last_shaft_kJ += shaft; st.t += h;

    /* what the outside reads, averaged over the step */
    var u = { main_turbine_kgs: a.w, astern_kgs: b.w, dump_kgs: q.dump, tg1_kgs: q.tg[0].w, tg2_kgs: q.tg[1].w, feed_pump_kgs: f.steam, ejector_kgs: q.ejector, hotel_kgs: q.hotel,
      blowdown_heating_kgs: q.blowheat, da_steam_kgs: q.da_steam, evaporator_main_kgs: a.evap_main, losses_kgs: q.losses, total_kgs: drawn, aux_boiler_kgs: q.auxb,
      hp_bleed_kgs: a.bleed, separator_kgs: a.sep, lp_bleed_kgs: a.lpb, evaporator_bleed_kgs: a.evap, exhaust_kgs: a.exhaust, moisture_kgs: moist,
      feed_port_kgs: f.w[0], feed_stbd_kgs: f.w[1], feed_kJs: wf * hfeed, tap_kgs: f.tap, condensate_kgs: (c.kg + cx[0].kg + cx[1].kg) / h,
      T0: T0, sl: sl, sea_kW: c.sea_kJ / h, tg1_kW: q.tg[0].kW, tg2_kW: q.tg[1].kW, tg1_can_kW: q.tg[0].can_kW, tg2_can_kW: q.tg[1].can_kW,
      makeup_kgs: mk / h, port_feed_kW: f.port_kW, relief_kgs: x3.relief, da_relief_kgs: daRel / h, da_overflow_kgs: spill / h, vent_kgs: vents / h, exhaust_surplus_kgs: x3.surplus, da_dump_kgs: off };
    for (var k in u) acc[k] = (acc[k] || 0) + u[k] * h;
    st.work = { Pt: q.Pt, chest: a.Pch, first: a.Pfirst, Px: a.Px, Pb: a.Pb, astern_chest: b.Pch, sea_out_c: c.sea_out_c, sea_gpm: gpm, heater1_out_c: a.lph.out_c, h3_mpa: x3.P,
      pump_mpa: f.P, feed_c: wf > 0 ? tl(hfeed, 3) : Tin, feed_h: hfeed, shaft_kW: a.work + b.work, feed_pump_gpm: f.each.map(function (z) { return z / C.gpm / 930; }) };
  }

  /* step(state, dt, inputs): exactly dt.
   *   header_mpa, header_h      main steam at the header (boilers' own read())
   *   steam_kgs                 what the boilers gave in this step; left out: what is drawn
   *   boiler_mpa [port, stbd]   drum pressures, for the feed valves (left out: the header's)
   *   blowdown_kgs, blowdown_h  both boilers together
   *   shaft_w, ship_ms, sea_c   shaft speed rad/s and ship speed m/s (nss_ship.js), sea water C (12)
   *   shaft_kJ                  turbine_kJ of the ship's last step
   *   orders, supply            changes to ORDERS and to SUPPLY (power and air); they stand until changed
   * Returns read(state): flows averaged over dt; torque { T0_Nm, slope_Nms } for the ship; feed { kgs [2], h }. */
  function step(st, dt, inp) {
    inp = inp || {}; set(st.orders, inp.orders, ORDERS, 'order'); set(st.supply, inp.supply, SUPPLY, 'supply');
    if (inp.scoop_blocked !== undefined) st.scoop_blocked = !!inp.scoop_blocked;
    if (!(inp.header_mpa > 0) || !(inp.header_h > 0)) throw new Error('nss_steam.step: header_mpa and header_h are needed');
    if (inp.shaft_kJ !== undefined) { st.shaft_owed_kJ += st.last_shaft_kJ - inp.shaft_kJ; st.ledger.shaft_kJ += inp.shaft_kJ - st.last_shaft_kJ; }
    st.last_shaft_kJ = 0;
    var n = Math.max(1, Math.ceil(dt / H - 1e-9)), acc = {}, Ph = Math.max(2e-3, inp.header_mpa);
    for (var i = 0; i < n; i++) sub(st, dt / n, inp, Ph, inp.header_h, acc);
    for (var k in acc) acc[k] /= dt;
    st.flow = acc; return read(st);
  }
  /* What the header should give now. steam_valve is the boiler module's own throttle law turned round: its stand-in valve then draws
   * what this plant would, and less as pressure falls. */
  function demand(st, Ph, h, inp) {
    inp = inp || {}; st.drum = inp.boiler_mpa ? inp.boiler_mpa.slice() : st.drum;
    Ph = Math.max(2e-3, Ph); var s = separator(Ph, h), q = flows(st, Ph, s.h, inp.shaft_w || 0, inp.blowdown_kgs || 0), w = Math.max(0, q.total / (1 - s.m) - st.owed.kg / 2), DB = RD.nss.data.boiler, o = 0;
    if (DB) {
      var Pr = DB.psig(DB.STEAM.valve_ref_psig), k = 2 * DB.RATED.steam_lbhr * LBH / Math.sqrt(Pr * W.rho_v_sat(Pr)), back = DB.STEAM.back_psia * PSI;
      if (Ph > 1.01 * back) o = w / (k * Math.sqrt(Ph * W.rho_v_sat(Ph) * (1 - Math.pow(back / Ph, 2))));
      /* w is what all of it weighs, water too: the boilers' valve law adds the water's weight by itself, so it is taken off here */
      var rg = W.rho_v_sat(Ph), wet = clip((hg(Ph) - h) / (hg(Ph) - hf(Ph)), 0, 1); o *= Math.sqrt(rg * (wet / W.rho_l_sat(tl(hf(Ph))) + (1 - wet) / rg));
    }
    return { steam_kgs: w, steam_valve: o };
  }

  function read(st) {
    var f = st.flow || {}, w = st.work || {}, Pc = condP(st.cond, X.V_m3), T = daT(st), wf = (f.feed_port_kgs || 0) + (f.feed_stbd_kgs || 0);
    return {
      t: st.t, flows: f, torque: { T0_Nm: f.T0 || 0, slope_Nms: f.sl || 0 },
      feed: { kgs: [f.feed_port_kgs || 0, f.feed_stbd_kgs || 0], h: wf > 0 ? f.feed_kJs / wf : w.feed_h || st.da.h, temp_c: w.feed_c, discharge_mpa: w.pump_mpa, pump_gpm: w.feed_pump_gpm },
      valves: clone(st.pos), feed_pump_speed: st.pump.slice(),
      turbine: { throttle_mpa: w.Pt, chest_mpa: w.chest, first_stage_mpa: w.first, crossover_mpa: w.Px, lp_bleed_mpa: w.Pb, astern_chest_mpa: w.astern_chest, wheel_kW: w.shaft_kW },
      condenser: { pressure_mpa: Pc, vacuum_inHg: (PATM - Pc) / C.inHg, temp_c: st.cond.T, hotwell_kg: st.cond.kg, air_kg: st.cond.air_kg, sea_out_c: w.sea_out_c, sea_gpm: w.sea_gpm, sealed: st.sealed },
      aux_condensers: st.aux.map(function (c) { var P = condP(c, G.V_m3); return { pressure_mpa: P, vacuum_inHg: (PATM - P) / C.inHg, temp_c: c.T, hotwell_kg: c.kg }; }),
      tg: { kW: [f.tg1_kW || 0, f.tg2_kW || 0], can_kW: [f.tg1_can_kW || 0, f.tg2_can_kW || 0] },
      deaerator: { temp_c: T, pressure_mpa: psatT(T), level_in: daLevel(st), kg: st.da.kg }, heater1_out_c: w.heater1_out_c, heater3_mpa: w.h3_mpa, makeup_tank_kg: st.tank.kg,
      owed_kg: st.owed.kg, closure: closure(st)
    };
  }

  RD.nss.steam = { create: create, step: step, demand: demand, read: read, books: books, closure: closure, ORDERS: ORDERS, SUPPLY: SUPPLY,
    expand: expand, sat: sat, psatT: psatT, swallow: swallow, chestK: chestK };
})(typeof globalThis !== 'undefined' ? globalThis : this);
