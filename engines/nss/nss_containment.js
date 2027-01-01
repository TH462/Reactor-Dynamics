/* nss_containment.js: the NS Savannah's containment, one volume. NSS_ENGINE_SPEC 5.11. SI: MPa, C, kg, kJ, kW, s, m.
 * STATE is gas (air and nitrogen), oxygen in it, water (steam and pool), energy, and the temperatures of two steel slabs. Steam, gas and
 * pool are at one temperature, as in the ship's own analysis (SA1 p 133). Upper, lower and dome temperatures are the average with the
 * offsets the ship measured: no layers are modelled. It has one device of its own, the isolation switch, which reads its own sensor.
 *
 * step(state, dt, { sources: [{ kg, kJ, air_kg }] what came in during the step; primary_c, coils: [{ cooled, in_c }, ..], fans: [on, on],
 *   dk_coil: true while its sea water runs, sea_c })
 * orders: purge off | air | nitrogen. fault: 'see:pressure' a psig the switch then reads; false_isolation is in nss_aux.js */
(function (root) {
  'use strict';
  var RD = root.RD, D = RD.nss.data.containment, W = RD.pwr2.water, PSI = 6.894757e-3, ATM = 14.696, FT = 0.3048, BTU = 1.055056;
  var V = D.free_ft3 * FT * FT * FT, R_AIR = 0.287e-3, CV = 0.718, RH = 0;
  function C(f) { return (f - 32) / 1.8; }
  function psig(P) { return P / PSI - ATM; }
  var UA = D.load_kW / (C(D.start_f) - C(D.water_f)), DK_UA = D.dk_coil_kW / (C(D.start_f) - C(D.dk_sea_f));
  var SLAB = ['shell', 'inside'].map(function (k) {
    var s = D[k], q = D.steel, A = s.ft2 * FT * FT, dx = s.lb / q.rho_lbft3 / s.ft2 * FT / s.n;
    return { n: s.n, A: A, C: A * dx * q.rho_lbft3 * 16.01846 * q.c_btulbF * 4.1868, G: A * q.k_btuhrftF * BTU / 3600 / FT * 1.8 / dx };      /* kJ/K a layer; kW/K between layers */
  });
  var LEAD_C = D.lead.btuF * BTU * 1.8, LEAD_G = D.lead.touch_btuhrft2F * D.shell.ft2 * BTU / 3600 * 1.8;
  /* what the water does at T: pool and steam, or steam alone */
  function at(st, T) {
    var ps = W.P_sat(T), rl = W.rho_l_sat(T), rv = W.rho_v_sat(ps), Vg = (V - st.water / rl) / (1 - rv / rl), mv = rv * Vg, x = 1;
    if (mv >= st.water) { x = st.water / (rv * V); mv = st.water; Vg = V; }
    return { steam: mv, pool: st.water - mv, Ps: ps * x, P: ps * x + st.gas * R_AIR * (T + 273.15) / Vg, rl: rl,
      U: (st.water - mv) * (W.h_l_sat(T) - 1000 * ps / rl) + mv * (W.h_g(ps) - 1000 * ps / rv) + st.gas * CV * T };
  }
  function settle(st) {
    var T = st.T, s = at(st, T), i, d;
    for (i = 0; i < 40; i++) { if (Math.abs(st.U - s.U) < 1e-7 * Math.abs(st.U)) break; d = (at(st, T + 0.01).U - s.U) / 0.01; T = Math.max(1, Math.min(340, T + Math.max(-30, Math.min(30, (st.U - s.U) / d)))); s = at(st, T); }
    st.T = T; st.P = s.P; st.steam = s.steam; st.pool = s.pool; return s;
  }
  function film(st) {                                   /* kW/m2-K */
    var r = st.gas / Math.max(st.steam, 1e-6), t = D.film, i, h;
    if (r <= t[0][0]) h = t[0][1]; else if (r >= t[t.length - 1][0]) h = t[t.length - 1][1];
    else { for (i = 1; r > t[i][0]; i++) { /* find the row */ } h = t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (r - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); }
    return h * BTU / 3600 / (FT * FT) * 1.8;
  }
  /* o: temp_f, psig, o2 (share of the gas by volume) */
  function create(o) {
    o = o || {};
    var T = C(o.temp_f === undefined ? D.start_f : o.temp_f), ps = W.P_sat(T), P = (( o.psig === undefined ? D.start_psig : o.psig) + ATM) * PSI;
    var st = { t: 0, T: T, P: P, gas: 0, o2: 0, water: D.start_rh * W.rho_v_sat(ps) * V, U: 0, steam: 0, pool: 0, slab: SLAB.map(function (s) { return new Array(s.n).fill(T); }), lead: T, purge: 'off', stuck: {}, signal: false, coils_kW: [0, 0], dk_kW: 0,
      wall_kW: 0, fan: 1, in: { gas: 0, water: 0, kJ: 0 }, start: null };
    st.gas = (P - D.start_rh * ps) * V / (R_AIR * (T + 273.15)); st.o2 = (o.o2 === undefined ? D.start_o2 : o.o2) * st.gas;
    st.U = at(st, T).U; settle(st); st.start = books(st);
    return st;
  }
  function books(st) { var e = st.U; st.slab.forEach(function (x, k) { x.forEach(function (T) { e += SLAB[k].C * T; }); }); e += LEAD_C * st.lead; return { gas: st.gas, water: st.water, kJ: e }; }
  function closure(st) { var b = books(st); return { kg: b.gas + b.water - st.start.gas - st.start.water - st.in.gas - st.in.water, kJ: b.kJ - st.start.kJ - st.in.kJ }; }

  function step(st, dt, d) {
    d = d || {};
    var n = Math.max(1, Math.ceil(dt / 0.1 - 1e-9)), h = dt / n, i, big = (d.sources || []).some(function (s) { return s.kg > 0.1 * dt; });
    if (!big && st.pool < 1) { n = 1; h = dt; }                   /* nothing fast is going on */
    st.coils_kW = [0, 0]; st.dk_kW = 0; st.wall_kW = 0;
    for (i = 0; i < n; i++) piece(st, h, d, 1 / n);
    st.t += dt;
    var see = st.stuck['see:pressure'] === undefined ? psig(st.P) : st.stuck['see:pressure'];
    st.signal = see > (st.signal ? D.clear_psig : D.isolate_psig);
    if (st.signal) st.purge = 'off';                               /* its valves are manned to be shut at once [sourced] CC-CI-49; that he does it by himself [estimate] */
    return read(st);
  }
  function piece(st, h, d, part) {
    var fan = (d.fans || []).some(Boolean) ? 1 : D.fan_none, coils = d.coils || [], on = coils.map(function (c) { return !!c.cooled; }), k = on.filter(Boolean).length, q, T = st.T;
    function add(gas, o2, water, kJ) { st.gas += gas; st.o2 += o2; st.water += water; st.U += kJ; st.in.gas += gas; st.in.water += water; st.in.kJ += kJ; }
    st.fan = fan;
    (d.sources || []).forEach(function (s) { var a = (s.air_kg || 0) * part; add(a, 0.21 * a, s.kg * part, s.kJ * part + a * 1.005 * T); });
    /* heat from hot steel and pipes, less what the coils take: both follow the air, implicit in its temperature */
    var up = D.load_kW * ((d.primary_c === undefined ? C(D.load_at_f) : d.primary_c) - T) / (C(D.load_at_f) - C(D.start_f)), Cair = st.gas * CV + st.steam * 1.5 + st.pool * 4.2;
    add(0, 0, 0, up * h);
    coils.forEach(function (c, j) { if (!on[j]) return; var g = UA * fan * (k > 1 ? 0.5 : D.one_coil); q = (T - c.in_c) * Cair * (1 - Math.exp(-g * h / Cair)) / h; add(0, 0, 0, -q * h); st.coils_kW[j] += q * part; });
    if (d.dk_coil) { q = (T - (d.sea_c === undefined ? 15.6 : d.sea_c)) * Cair * (1 - Math.exp(-DK_UA * fan * h / Cair)) / h; add(0, 0, 0, -q * h); st.dk_kW += q * part; }
    if (st.purge !== 'off') {                                      /* as much out as in: out goes the mixture */
      var m = D.purge_cfm * FT * FT * FT / 60 * 1.2 * h, out = m / (st.gas + st.steam), g0 = st.gas, w0 = st.steam, hv = W.h_g(W.P_sat(T));
      add(-out * g0, -out * st.o2, -out * w0, -out * (g0 * 1.005 * T + w0 * hv)); add(m, st.purge === 'air' ? 0.21 * m : 0, 0, m * 1.005 * 30);
    }
    settle(st);
    var into = (d.sources || []).reduce(function (a, s) { return a + s.kg * part / h; }, 0), f = film(st) * (1 + Math.min(1, D.stir_per_kgs * into));
    st.slab.forEach(function (x, k) { st.wall_kW += soak(st, x, SLAB[k], f * SLAB[k].A, h) * part; });
    settle(st);
    var x = st.slab[0], i = x.length - 1, a = SLAB[0].C, q2 = (x[i] - st.lead) * (1 - Math.exp(-LEAD_G * h * (1 / a + 1 / LEAD_C))) / (1 / a + 1 / LEAD_C);
    x[i] -= q2 / a; st.lead += q2 / LEAD_C;
  }
  /* one slab, implicit, insulated behind; returns kW taken. The air side is shown its own temperature of now */
  function soak(st, x, S, hA, h) {
    var a = [], b = [], r = [], i, n = S.n, c = S.C / h, g = 1 / (1 / hA + 0.5 / S.G), m, e = 0;
    for (i = 0; i < n; i++) { var lo = i ? S.G : 0, hi = i < n - 1 ? S.G : 0; a[i] = -lo; b[i] = c + lo + hi + (i ? 0 : g); r[i] = c * x[i] + (i ? 0 : g * st.T); }
    for (i = 1; i < n; i++) { m = a[i] / b[i - 1]; b[i] += m * S.G; r[i] -= m * r[i - 1]; }
    for (i = n - 1; i >= 0; i--) { var y = (r[i] + (i < n - 1 ? S.G * x[i + 1] : 0)) / b[i]; e += S.C * (y - x[i]); x[i] = y; }
    st.U -= e; return e / h;
  }

  /* the temperature, F, at which the coils take just what comes in: steel and shielding need half a day to find it. d as for step */
  function restAt(d) {
    var lo = 0, hi = C(D.load_at_f), i, T, fan = (d.fans || []).some(Boolean) ? 1 : D.fan_none, on = d.coils.filter(function (c) { return c.cooled; });
    for (i = 0; i < 40; i++) {
      T = (lo + hi) / 2; var net = D.load_kW * (d.primary_c - T) / (C(D.load_at_f) - C(D.start_f));
      on.forEach(function (c) { net -= UA * fan * (on.length > 1 ? 0.5 : D.one_coil) * (T - c.in_c); });
      if (net > 0) lo = T; else hi = T;
    }
    return T * 1.8 + 32;
  }

  function order(st, id, x) { if (id !== 'purge') return 'no such order'; if (['off', 'air', 'nitrogen'].indexOf(x) < 0) return 'position'; if (x !== 'off' && st.signal) return 'isolated'; st.purge = x; return ''; }
  function fault(st, id, v) { if (id !== 'see:pressure') return 'no such fault'; if (v === false) delete st.stuck[id]; else if (typeof v === 'number' && isFinite(v)) st.stuck[id] = v; else return 'how'; return ''; }
  function levelOf(vol) {                               /* water in a lying drum, m */
    var r = D.dia_ft * FT / 2, L = D.long_ft * FT, lo = 0, hi = 2 * r, i, y;
    if (vol <= 0) return 0;
    for (i = 0; i < 40; i++) { y = (lo + hi) / 2; if (L * (r * r * Math.acos((r - y) / r) - (r - y) * Math.sqrt(2 * r * y - y * y)) < vol) lo = y; else hi = y; }
    return y;
  }
  function read(st) {
    var w = st.fan < 1 ? D.still_share : 1, wet = st.pool > 100 ? 0 : w;           /* full of steam it is all one temperature */
    return { t: st.t, pressure_mpa: st.P, temp_c: st.T, upper_c: st.T + wet * D.upper_f / 1.8, lower_c: st.T + wet * D.lower_f / 1.8, dome_c: st.T + wet * (D.upper_f + D.dome_f) / 1.8,
      oxygen_pct: 100 * st.o2 / st.gas, water_level_m: levelOf(st.pool / W.rho_l_sat(st.T)), pool_kg: st.pool, steam_kg: st.steam, humidity_pct: 100 * (st.pool > 0 ? 1 : st.steam / (W.rho_v_sat(W.P_sat(st.T)) * V)),
      isolate: st.signal, purge: st.purge, coils_kW: st.coils_kW.slice(), dk_coil_kW: st.dk_kW, wall_kW: st.wall_kW };
  }
  RD.nss.containment = { create: create, step: step, read: read, order: order, fault: fault, closure: closure, restAt: restAt, V_m3: V };
})(typeof globalThis !== 'undefined' ? globalThis : this);
