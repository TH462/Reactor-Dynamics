/* nss_aux.js: the NS Savannah's reactor auxiliaries: letdown and purification, buffer seals, makeup, waste tanks, emergency cooling,
 * soluble poison, rod oil. NSS_ENGINE_SPEC 5.10, 5.11, 5.3, 6; couplings 8, 10, 11. SI: MPa, C, kJ/kg, kg/s, kW, s, m.
 *
 *   port hot leg -> coolers -> PP-7V, 8V, 6V -> [P1] -> beds -> filters -> surge tank SL-T1 -> booster -> charge pumps -> [P2]
 *   P2 -> 21 seals (half into the vessel, half back by SL-8V) | SL-121V, SL-6V, pump flush into the primary | SL-9V, SL-60V back
 *   what comes back goes through the seal cooler into SL-T1. PD-P2, PP-43V bring water in at P1; PD-32V lets it out to PD-T2, T3
 *
 * PRESSURES have no volume behind them. Each step finds P1 and P2 at which what goes in comes out (one falling line each,
 * bracketed), so there is nothing to ring and nothing that depends on dt. The charge pumps are volume pumps: their flow stands and the
 * pressure finds itself. That is the whole of this system's character: shut a way out and pressure climbs until the seals or the
 * relief valves take the flow.
 * STATE is water and heat in five tanks, the cooler shell, valve places, oil, latches. Flows are not state.
 * BY HAND: every valve stands where it was put. What moves by itself is what the ship had moving by itself, each on a switch that
 * can be made to stick (HR1): SL-8V on low seal pressure, booster cutoff, spare booster, spare charge pump, spare oil pump, surge
 * tank drain and fill when on 'auto', the isolation latch. SL-9V, SL-121V, PP-7V, CW-39V get controllers in step 3; until then
 * setFor() finds the place a man would put them.
 * A switch thrown stays thrown: without power, air or water the flow goes, never the position asked for.
 *
 * WHO GIVES WHAT. In: primary pressure and hot leg enthalpy of the last step, services.read(). Out: `flows`, ready for nss_loop.js
 * (each its own kg and price; what leaves the primary carries no h and is priced here at drivers.hot_h: the caller's seam);
 * `heat_kW`, `calls`, `load` and `isolate`, ready for nss_services.js. A motor in `cut` turns but gives nothing. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, D = RD.nss && RD.nss.data && RD.nss.data.aux, W = RD.pwr2 && RD.pwr2.water, VT = RD.pwr2 && RD.pwr2.vtable;
  if (!D || !W || !VT) throw new Error('nss_aux: load pwr2 water and vtable and nss_data_aux first');
  var C = D.CONV, PP = D.PP, SL = D.SL, TK = D.TANK, MK = D.MAKEUP, WS = D.WASTE, DK = D.DK, SP = D.SP, OIL = D.OIL, V = D.VALVES, TAGS = Object.keys(V);
  var F2C = function (f) { return (f - 32) / 1.8; }, GPM = C.gpm * C.rho, GAL = C.gal * C.rho, PA = C.atm_psi * C.psi, H_MAX = 0.5, SOFT = 1e-4;
  var psig = function (p) { return (p + C.atm_psi) * C.psi; }, toPsig = function (P) { return P / C.psi - C.atm_psi; };
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }
  function T_h(h, P) { return VT.T_from_h(h, P); }
  /* flow through an opening, as the root of pressure; one way only. k: kg/s at 1 MPa */
  function root2(k, dp) { return dp > 0 ? k * dp / Math.sqrt(dp + SOFT) : 0; }
  function kOf(gpm, psi) { return gpm * GPM / Math.sqrt(psi * C.psi); }
  function kSeal(gpm, psi) { return gpm * GPM * SL.rods / Math.pow(psi * C.psi, SL.power); }
  var K = { let: kOf(PP.valve_gpm, PP.valve_psi), by: kOf(PP.bypass_gpm, PP.bypass_psi), rel4: PP.relief_gpm * GPM / (PP.relief_full_psi * C.psi), relLow: PP.low_relief_gpm * GPM / (PP.low_relief_full_psi * C.psi),
    sealIn: kSeal(SL.in_gpm, SL.dp_psi), sealOut: kSeal(SL.out_gpm, 1735 + SL.dp_psi - TK.gas_psig), spill: kOf(SL.spill_gpm, SL.spill_psi), hand: kOf(SL.hand_gpm, SL.spill_psi),
    make: kOf(SL.makeup_gpm, SL.makeup_psi), flush: kOf(SL.flush_gpm, SL.makeup_psi), through: kOf(SL.through_gpm, SL.through_psi), relief: 3 * SL.charge_gpm * GPM / (SL.relief_full_psi * C.psi),
    drain: kOf(TK.drain_gpm, TK.drain_psi), lineBreak: 1 / Math.sqrt(SL.break_psig * C.psi) };
  var AREA = Math.PI / 4 * TK.id_ft * TK.id_ft * C.ft2, HEEL = TK.heel_ft3 * C.ft3, FULL = TK.ft3 * C.ft3;
  var DKUA = (function () {
    var P = psig(1735), Ti = F2C(DK.at_f), hi = W.h_l(Ti, P), m = DK.cooler_gpm * C.gpm * W.rho_l(Ti, P), q = DK.rated_btuhr * C.btuhr, Ts = F2C(DK.sea_f);
    var ch = m * (hi - W.h_l(Ts, P)) / (Ti - Ts), cs = DK.sea_gpm * C.gpm * DK.rho_sea * DK.cp_sea, r = ch / cs, e = q / (ch * (Ti - Ts));
    return ch * Math.log((1 - e * r) / (1 - e)) / (1 - r);
  })();

  var UA = (function () {                                          /* the letdown coolers, from their one known point */
    var a = PP.at, P = psig(1735), Ti = F2C(a.in_f), Tc = F2C(a.cw_f), m = a.gpm * GPM, hi = W.h_l(Ti, P), q = m * (hi - W.h_l(F2C(a.out_f), 0.6));     /* read after the pressure is broken down, which warms it 4 F */
    var ch = m * (hi - W.h_l(Tc, P)) / (Ti - Tc), cc = a.cw_gpm * GPM * 4.18, lo = Math.min(ch, cc), r = lo / Math.max(ch, cc), e = q / (lo * (Ti - Tc));
    return lo * Math.log((1 - e * r) / (1 - e)) / (1 - r);
  })();

  /* counterflow cooler, kW. ch, cc: kJ/s per K of the hot and the cold stream */
  function cooler(ch, cc, ua, Th, Tc) {
    if (!(ch > 0 && cc > 0 && Th > Tc)) return 0;
    var lo = Math.min(ch, cc), r = lo / Math.max(ch, cc), n = ua / lo, x = Math.exp(-n * (1 - r));
    return lo * (Th - Tc) * (r > 0.9999 ? n / (1 + n) : (1 - x) / (1 - r * x));
  }
  /* the pressure at which f, falling, is zero */
  function settle(f, lo, hi) {
    var a = f(lo), b = f(hi), x = lo, y, i, side = 0;
    if (a <= 0) return lo; if (b >= 0) return hi;
    for (i = 0; i < 60; i++) {
      x = i % 4 === 3 ? (lo + hi) / 2 : (a * hi - b * lo) / (a - b);
      y = f(x); if (Math.abs(y) < 1e-10 || hi - lo < 1e-12) break;
      if (y > 0) { lo = x; a = y; if (side > 0) b /= 2; side = 1; } else { hi = x; b = y; if (side < 0) a /= 2; side = -1; }
    }
    return x;
  }

  /* ---------------------------------------------------------------- tank SL-T1 */
  function tankT(st) { return T_h(st.tank.H / st.tank.M, 1); }
  function tankVol(st) { return st.tank.M / W.rho_l(clip(tankT(st), 20, 175), 1); }
  function level_in(st) { return (tankVol(st) - HEEL) / AREA / C.inch; }
  /* hydrogen, and the water's own steam, which counts once the tank gets hot */
  function gasP(st, vol) { return st.tank.gas / Math.max(FULL - (vol === undefined ? tankVol(st) : vol), 0.005 * FULL); }
  function tankP(st, vol) { return gasP(st, vol) + W.P_sat(tankT(st)); }

  /* ---------------------------------------------------------------- create */
  /* options: services: read() of a plant that has run a moment (a motor that is
   * not turning yet gets no throttle set for it)   P_mpa, hot_h: the primary it starts beside (1,735 psig, 520 F); letdown_gpm (20), seal_dp_psi (60), makeup_gpm (what
   * closes the balance), letdown_c (43.3); level_in (47); tanks { 'PD-T2': gal, 'PD-T3': gal }; want { tag: position }; oil: false starts
   * the rod oil at rest. Everything stands at its place, no valve is moving. */
  function create(o) {
    o = o || {};
    var hT = W.h_l(F2C(TK.temp_f), 0.5), st = { t: 0, want: {}, pos: {}, tank: { M: 0, H: 0, gas: 0 }, waste: {}, shell_c: [],
      poison: { M: 0, H: 0, solid: 0, acid: 0 }, primary_acid: 0, oil: { gal: 0, tank_in: OIL.tank_in, share: {}, gas: {}, was: false, hot_s: 0, tripped: false },
      dk: { on: false }, iso: { shut: false, bypass: false }, sl8: false, low: false, calls: {}, pump: 'off', from: 'PD-T2', drain_to: 'PD-T2', backflush: false, extra: false, h2: false,
      flush: [0, 0, 0, 0], seal_off_s: 0, seal_wait_s: 0, faults: {}, stuck: {}, in: { kg: 0, kJ: 0 }, now: null };
    for (var c = 0; c < PP.cells; c++) st.shell_c.push(35);
    TAGS.forEach(function (t) { st.want[t] = (o.want && o.want[t] !== undefined ? o.want[t] : D.NORMAL[t]) || 0; });
    var vol = HEEL + (o.level_in === undefined ? TK.normal_in : o.level_in) * C.inch * AREA, vn = HEEL + TK.normal_in * C.inch * AREA;
    st.tank.M = vol * W.rho_l(F2C(TK.temp_f), 0.5); st.tank.H = st.tank.M * hT; st.tank.gas = (psig(TK.gas_psig) - W.P_sat(tankT(st))) * (FULL - vn);
    ['PD-T2', 'PD-T3'].forEach(function (id) { var g = o.tanks && o.tanks[id] !== undefined ? o.tanks[id] : WS.start_gal[id]; st.waste[id] = { M: g * GAL, H: g * GAL * W.h_l(F2C(WS.temp_f), 0.2) }; });
    var r = SP.id_ft / 2 * SP.id_ft / 2 * Math.PI * C.ft2, wp = (SP.ft3 * C.ft3 - r * SP.down_in * C.inch) * W.rho_l(F2C(SP.hold_f), 0.2);
    st.poison.M = wp; st.poison.H = wp * W.h_l(F2C(SP.hold_f), 0.2);
    if (o.oil !== false) st.oil.gal = oilAt(OIL.set_psig);
    OIL.rods.forEach(function (r) { st.oil.share[r] = o.oil === false ? 0 : 1; st.oil.gas[r] = 1; });
    TAGS.forEach(function (t) { st.pos[t] = st.want[t] === 'auto' ? 0 : st.want[t]; });
    var d = Object.assign({ P_mpa: o.P_mpa, hot_h: o.hot_h, services: o.services }, o.drivers);
    setFor(st, d, { letdown_gpm: o.letdown_gpm === undefined ? PP.normal_gpm : o.letdown_gpm, letdown_c: o.letdown_c === undefined ? F2C(110) : o.letdown_c,
      seal_dp_psi: o.seal_dp_psi === undefined ? SL.dp_psi : o.seal_dp_psi, makeup_gpm: o.makeup_gpm }, true);
    var q = see(d), t = clone(st); if (q.cw.flow_kgs > 0) { t.start = { kg: 0, kJ: 0 }; for (var i = 0; i < 40; i++) piece(t, 200, q, {}); st.shell_c = t.shell_c; }      /* the shell as it has long been */
    st.start = inside(st);
    return st;
  }

  /* what a step was given, with everything filled in */
  function see(d) {
    var s = d.services, m = d.motors || (s && s.electric.motors), P = d.P_mpa === undefined ? psig(1735) : d.P_mpa, b = s && s.electric.boards, co = s && s.coolers;
    var idle = { running: false, speed: 0 }, dflt = { 'SL-P4': 1, 'SL-P1': 0.5, 'SL-P2': 0.5, 'RH-1': 1, 'A-105-1': 1 }, up = d.air_supply !== undefined ? d.air_supply : s ? s.air.valves : 1;
    return { P: P, Pp: d.P_port_mpa === undefined ? P : d.P_port_mpa, Ps: d.P_stbd_mpa === undefined ? P : d.P_stbd_mpa, h: d.hot_h === undefined ? W.h_l(271, P) : d.hot_h,
      motor: function (id) { return m ? m[id] || idle : dflt[id] ? { running: true, speed: dflt[id], sw: 'on' } : idle; },
      air: up, gauges: s ? s.air.gauges : up, el: s ? s.electric.valves.emergency_cooling : true,
      cw: d.letdown_cw || (co ? co.letdown : { flow_kgs: 94 * GPM, in_c: 35 }), seal: d.seal_cw || (co ? co.seal : { flow_kgs: 100 * GPM, in_c: 35 }),
      waste: b ? !!b[MK.pump_board].live : true, heater: b ? !!b.D1.live : true, feed: d.feed !== false, condensate: d.condensate !== false, sea_c: d.sea_c === undefined ? 15.6 : d.sea_c, hf: W.h_l(F2C(MK.fresh_f), 6),
      isolate: !!d.isolate, start: !!d.start_dk, scram: d.scram, out: d.rods_out === undefined ? SL.rods : d.rods_out, kg: d.primary_kg || SP.primary_kg };
  }

  /* ---------------------------------------------------------------- orders. '' or why it was refused */
  function word(p, yes, no) { return p === yes || p === no ? '' : 'position'; }
  var ORDERS = {
    emergency_cooling: function (st, p) { if (word(p, 'start', 'stop')) return 'position'; st.dk.on = p === 'start'; D.DK_OPENS.forEach(function (t) { st.want[t] = st.dk.on ? 1 : 0; }); },
    makeup_pump: function (st, p) { if (word(p, 'start', 'stop')) return 'position'; st.pump = p === 'start' ? 'on' : 'off'; },
    makeup_from: function (st, p) { if (!st.waste[p]) return 'tank'; st.from = p; }, drain_to: function (st, p) { if (!st.waste[p]) return 'tank'; st.drain_to = p; },
    backflush: function (st, p) { if (word(p, 'open', 'close')) return 'position'; st.backflush = p === 'open'; }, fresh_extra: function (st, p) { if (word(p, 'open', 'close')) return 'position'; st.extra = p === 'open'; }, hydrogen: function (st, p) { if (word(p, 'open', 'close')) return 'position'; st.h2 = p === 'open'; },
    isolation_reset: function (st) { if (st.now && st.now.signal) return 'signal'; st.iso.shut = false; }, isolation_bypass: function (st, p) { if (word(p, 'on', 'off')) return 'position'; st.iso.bypass = p === 'on'; },
    poison_add: function (st, lb) { var kg = +lb * C.lb, p = st.poison; if (!(kg > 0) || p.solid + p.acid + kg > SP.most_lb * C.lb * 1.0001) return 'amount'; p.solid += kg; },
    standby_reset: function (st, id) { delete st.calls[id]; }, 
    /* the oil units' own trip: motors too hot, or the tank too low. He tops the tank up; hot motors have to cool first, half the time it took [estimate] */
    oil_reset: function (st) { var o = st.oil; if (o.hot_s > OIL.fan_s / 2) return 'still hot'; o.tank_in = Math.max(o.tank_in, OIL.tank_in); o.tripped = false; }
  };
  /* id: a valve tag with open | close | 0..1 (| auto for PD-32V and PP-43V), flush_1 .. flush_4 with 0..1 (behind SL-113V), or a name above */
  function order(st, id, pos) {
    if (ORDERS.hasOwnProperty(id)) return ORDERS[id](st, pos) || '';
    if (/^flush_[1-4]$/.test(id)) { if (!(share(pos) >= 0 && share(pos) <= 1)) return 'position'; st.flush[+id[6] - 1] = share(pos); return ''; }
    if (!V.hasOwnProperty(id)) return 'no such order';
    if (pos === 'auto') { if (id !== 'PD-32V' && id !== 'PP-43V') return 'by hand only'; st.want[id] = 'auto'; return ''; }
    var x = pos === 'open' ? 1 : pos === 'close' ? 0 : share(pos);
    if (!(x >= 0 && x <= 1)) return 'position';
    if (id === 'SL-8V' && x > 0) st.sl8 = false;                   /* opening it again is the reset */
    st.want[id] = x; return '';
  }
  function share(p) { return typeof p === 'number' || (typeof p === 'string' && p.trim()) ? +p : NaN; }      /* null and '' are no position, not shut */
  /* fault(st, id, value): true, a size, or false to mend.
   *   false_isolation   header_break, drive_break: gpm at 1,795 psig, before and after check valve SL-5V   tank_break: gpm at 30 psig
   *   bed_plugged, filter_plugged: times the loss   seals_worn: true   oil_leak: gpm   gas_A1 ..: share of gas lost
   *   a valve tag: stuck where it is   a motor tag: turns but gives nothing
   *   'see:level', 'see:cutoff' (booster cutoff), 'see:seal_dp', 'see:booster', 'see:spill', 'see:oil': that switch sees this value (in, in, psi, psig, share, psig) */
  var SEES = ['level', 'cutoff', 'seal_dp', 'booster', 'spill', 'oil'], KNOWN = ['false_isolation', 'header_break', 'drive_break', 'tank_break', 'bed_plugged', 'filter_plugged', 'seals_worn', 'oil_leak', 'SL-P1', 'SL-P2', 'SL-P3', 'SL-P4', 'SL-P5', 'RH-1', 'RH-2', 'RH-3', 'A-105-1', 'DK-P1', 'DK-P2', 'DK-P3', 'PD-P2'];
  function known(id) { return KNOWN.indexOf(id) >= 0 || V.hasOwnProperty(id) || (/^gas_/.test(id) && OIL.rods.indexOf(id.slice(4)) >= 0) || (/^see:/.test(id) && SEES.indexOf(id.slice(4)) >= 0); }
  function fault(st, id, v) { if (!known(id)) return 'no such fault'; if (v !== false && v !== undefined && v !== true && !(typeof v === 'number' && isFinite(v) && (v >= 0 || /^see:/.test(id)))) return 'how'; var into = id.slice(0, 4) === 'see:' ? st.stuck : st.faults; if (v === false || v === undefined) delete into[id]; else into[id] = v; return ''; }
  function look(st, name, v) { return st.stuck['see:' + name] === undefined ? v : st.stuck['see:' + name]; }

  /* ---------------------------------------------------------------- the two pressures */
  function legs(st) {                                               /* conductances of the purification line */
    var p = st.pos, f = st.faults, pair = Math.max(Math.min(p['PP-1V'], p['PP-3V']), Math.min(p['PP-2V'], p['PP-4V'])), at = PP.at_gpm;
    function bank(tags, by, psi, plug) { var k = 0; tags.forEach(function (t) { k += p[t]; }); return k * kOf(at, psi) / Math.sqrt(plug || 1) + p[by] * kOf(at, psi * PP.bypass_share); }
    var kb = bank(['PP-11V', 'PP-12V', 'PP-13V'], 'PP-29V', PP.bed_psi, f.bed_plugged), kf = bank(['PP-30V', 'PP-31V'], 'PP-34V', PP.filter_psi, f.filter_plugged), kp = kOf(at, PP.pipe_psi);
    return { up: Math.min(pair, p['PP-57V']) * (K.let * (p['PP-7V'] + p['PP-8V']) + K.by * p['PP-6V']), down: kb > 0 && kf > 0 ? 1 / Math.sqrt(1 / (kb * kb) + 1 / (kf * kf) + 1 / (kp * kp)) : 0, front: kb > 0 ? 1 / Math.sqrt(1 / (kb * kb) + 1 / (kp * kp)) : 0,
      bed: kb, filter: kf, beds: p['PP-29V'] < 0.5 };
  }
  function purify(st, q, Pt, on) {
    var k = legs(st), dead = psig(MK.pump_shut_psig), kp = kOf(MK.pump_gpm, MK.pump_shut_psig - MK.pump_psig), fresh = q.feed ? st.pos['PP-43V'] * (MK.fresh_gpm + (st.extra ? MK.extra_gpm : 0)) * GPM : 0;
    var pump = function (P) { return on ? st.pos['PD-35V'] * root2(kp, dead - P) : 0; }, rel = function (P) { return Math.max(0, P - psig(PP.relief_psig)) * K.rel4; };
    /* Pm: between beds and filters, where the low reliefs are; ahead(): the pressure in front of the beds that sends w through them */
    var low = function (Pm) { return Math.max(0, Pm - Math.max(Pt, psig(PP.low_relief_psig))) * K.relLow; }, on1 = function (Pm) { return root2(k.filter, Pm - Pt) + low(Pm); };
    var ahead = function (Pm, w) { var r = w * w / (k.front * k.front); return Pm + (r + Math.sqrt(r * r + 4 * r * SOFT)) / 2; }, into = function (P) { return root2(k.up, q.P - P) + pump(P) + fresh - rel(P); }, top = Math.max(q.P, dead) + 1, P, Pm = null;
    if (k.bed > 0) { Pm = settle(function (x) { var w = on1(x); return into(ahead(x, w)) - w; }, Pt, top); P = ahead(Pm, on1(Pm)); } else P = settle(into, PA, top);
    var a = root2(k.up, q.P - P), b = pump(P), out = rel(P), lo = Pm === null ? 0 : low(Pm);
    return { P: P, letdown: a, pump: b, fresh: fresh, relief: out, on: a + b + fresh - out, low: lo, k: k };
  }
  function inner(dp) { return dp > 0 ? K.sealIn * Math.pow(dp, SL.power) : dp < 0 ? -K.sealIn * Math.pow(-dp, SL.power) : 0; }
  function header(st, q, Pt, sup) {
    var p = st.pos, f = st.faults, w = f.seals_worn ? SL.worn : 1, ko = K.sealOut * w * p['SL-8V'], out = q.out / SL.rods, brk = f.drive_break > 0;
    var port = K.flush * (st.flush[0] + st.flush[1]) * p['SL-113V'], stbd = K.flush * (st.flush[2] + st.flush[3]) * p['SL-113V'];
    function flows(P) {
      /* a rod fully in seats a shoulder: nothing leaves the vessel past it (record 26.5) */
      var i = brk ? 0 : w * inner(P - q.P) * (P < q.P ? out : 1), b = brk || !(P > Pt) ? 0 : ko * Math.pow(P - Pt, SL.power);
      if (i + b < 0) { i = 0; b = 0; }                              /* check valves SL-87V, SL-5V */
      return { seal_in: i, seal_back: b, makeup: root2(K.make * p['SL-121V'], P - q.Pp), alt: root2(K.make * p['SL-6V'], P - q.P), flush_port: root2(port, P - q.Pp), flush_stbd: root2(stbd, P - q.Ps),
        spill: root2(K.spill * p['SL-9V'] + K.hand * p['SL-60V'], P - Pt), relief: Math.max(0, P - psig(SL.relief_psig)) * K.relief,
        lost: root2(((f.header_break || 0) + (f.drive_break || 0)) * GPM * K.lineBreak, P - PA) };
    }
    function sum(x) { var s = 0; for (var k in x) s += x[k]; return s; }
    var P = settle(function (P) { return sup.charge + root2(K.through * sup.open, sup.P - P) - sum(flows(P)); }, PA, psig(SL.relief_psig + 2 * SL.relief_full_psi)), r = flows(P);
    /* nothing in, nothing out: any pressure between the two would do. It has bled down to what the tank side gives */
    if (!(sup.charge > 0) && !(sum(r) > 0)) { P = Math.min(P, Math.max(PA, sup.P)); r = flows(P); }
    /* no seal water: the primary comes out past its own seals, if a rod is up and the return open, or the line broken */
    r.from_vessel = 0;
    if (r.seal_in + r.seal_back <= 0 && out > 0) {
      if (brk) r.from_vessel = -w * out * inner(PA - q.P);
      else if (ko > 0 && q.P > Pt) r.from_vessel = w * out * inner((q.P - Pt) / (1 + Math.pow(K.sealIn * w / ko, 1 / SL.power)));
    } else if (r.seal_in < 0) { r.from_vessel = -r.seal_in; r.seal_in = 0; }     /* header under the vessel, over the return */
    r.P = P; r.drawn = r.makeup + r.alt + r.flush_port + r.flush_stbd + r.spill + r.relief + r.lost + r.seal_in + r.seal_back - (r.seal_back > 0 ? r.from_vessel : 0);
    return r;
  }
  /* what the pumps can give now. most: the water there is, kg/s */
  function supply(st, q, Pt, most) {
    var gal = 0, n = 0, boost = false, f = st.faults;
    ['SL-P4', 'SL-P5'].forEach(function (id) { if (q.motor(id).running && !f[id] && !st.low) boost = true; });
    ['SL-P1', 'SL-P2', 'SL-P3'].forEach(function (id) { var m = q.motor(id); if (m.running && !f[id]) { gal += SL.charge_gpm * m.speed; n++; } });
    var cap = boost ? Infinity : SL.bare_gpm[0] + (SL.bare_gpm[1] - SL.bare_gpm[0]) * Math.max(0, toPsig(Pt)) / (SL.bare_psig[1] - SL.bare_psig[0]);
    /* water at its boiling point does not run to a pump: it flashes in the suction line */
    var suck = clip(gasP(st) / (TK.suction_psi * C.psi), 0, 1), w = Math.min(gal, cap, most / GPM) * suck, dry = most / GPM < 1 || suck <= 0; boost = boost && suck > 0;
    return { charge: w * GPM, P: dry ? PA : Pt + (boost ? (SL.boost_psi - SL.boost_droop_psi * Math.pow(w / 140, 2)) * C.psi : 0), boost: boost, open: dry ? 0 : 1, n: n };
  }

  /* ---------------------------------------------------------------- one piece */
  function move(st, q, h, shut) {
    var a = {}, lv = look(st, 'level', level_in(st) * q.gauges), T = TK;
    /* level switches hang on the pneumatic level signal (spec 9) */
    a['PD-32V'] = lv >= T.drain_in[0] ? 1 : lv <= T.drain_in[1] ? 0 : st.want['PD-32V'] === 'auto' ? (st.auto32 || 0) : 0; st.auto32 = a['PD-32V'];
    a['PP-43V'] = lv <= T.fill_in[0] ? 1 : lv >= T.fill_in[1] ? 0 : (st.auto43 || 0); st.auto43 = a['PP-43V'];
    TAGS.forEach(function (t) {
      var v = V[t], w = st.want[t], s = v.s;
      if (st.faults[t]) return;
      if (w === 'auto') w = a[t];
      if (v.air) w = v.air === 'open' ? w + (1 - w) * (1 - q.air) : w * q.air;
      if (v.el && !q.el) return;                                    /* an electric valve stays */
      if (v.iso && shut) { w = 0; s = v.iso_s || s; }
      if (t === 'SL-8V' && st.sl8) w = 0;
      st.pos[t] += clip(w - st.pos[t], -h / s, h / s);
    });
  }
  function piece(st, h, q, A) {
    var f = st.faults, tk = st.tank, B = st.in, o = st.oil, n = { signal: q.isolate || !!f.false_isolation }, id;
    function add(k, m, x) { var a = A[k] || (A[k] = { kg: 0, kJ: 0 }); a.kg += m * h; a.kJ += m * h * x; }
    function came(m, x) { B.kg += m * h; B.kJ += m * h * x; }

    /* 1 what moves by itself */
    if (n.signal && !st.iso.bypass) st.iso.shut = true;
    var shut = st.iso.shut && !st.iso.bypass, was = st.now;
    if (q.start && !st.dk.was) order(st, 'emergency_cooling', 'start'); st.dk.was = q.start;      /* the signal starts it once; a man may stop it */
    var lv = level_in(st), cut = look(st, 'cutoff', lv);            /* the cutoff is electric, by itself */
    if (cut <= SL.cutoff_in) st.low = true; else if (cut >= SL.cutoff_reset_in) st.low = false;
    if (was) {
      if (look(st, 'seal_dp', was.seal_dp / C.psi) < SL.return_trip_psi) st.sl8 = true;
      if (look(st, 'booster', toPsig(was.booster)) < SL.standby_psig) spare('SL-P4', 'SL-P5');
      if (look(st, 'spill', st.pos['SL-9V']) < SL.standby_spill) ['SL-P1', 'SL-P2', 'SL-P3'].forEach(call);
    }
    function call(id) { if (q.motor(id).sw === 'auto') st.calls[id] = true; }
    function spare(a, b) { call(a); call(b); }
    for (id in st.calls) { var sw = q.motor(id).sw; if (sw !== undefined && sw !== 'auto') delete st.calls[id]; }
    move(st, q, h, shut);

    /* 2 pressures and flows */
    var vol = tankVol(st), Pt = tankP(st, vol), hT = tk.H / tk.M, pumpOn = st.pump === 'on' && q.waste && !f['PD-P2'] && st.waste[st.from].M > 5;
    var pu = purify(st, q, Pt, pumpOn), sup = supply(st, q, Pt, Math.max(0, tk.M / h - 1)), hd = header(st, q, Pt, sup);

    /* 3 letdown cooler. Its shell holds water of its own, cold end first: with cooling water on that only delays the heat; with it
     * off the letdown heats the shell to boiling, hot end first, and then comes through hot */
    var Th = T_h(q.h, q.P), cwf = q.cw.flow_kgs * st.pos['CW-39V'], cc = cwf * 4.18, NC = PP.cells, mc = PP.shell_kg / NC * 4.18, Ql = 0, Qw = 0, ch, i, boil = false;
    var np = Math.max(1, (st.pos['PP-1V'] > 0 ? 1 : 0) + (st.pos['PP-2V'] > 0 ? 1 : 0)), film = function (w, gpm) { return 0.5 * Math.pow(gpm * GPM * np / Math.max(w, 1e-3), PP.film_exp); };
    var ua = np * UA / (film(pu.letdown, PP.at.gpm) + film(cwf > 0 ? cwf : PP.still * PP.at.cw_gpm * GPM * np, PP.at.cw_gpm)), Tk = cc > 0 ? q.cw.in_c : st.shell_c[0], ref = clip(Tk, 20, Math.max(20, Th - 1)), hot = pu.letdown > 0 && Th > 25;
    ch = hot ? pu.letdown * (q.h - W.h_l(Math.min(ref, 350), q.P)) / (Th - ref) : 0;
    if (cc > 0) {
      if (hot) { Ql = cooler(ch, cc, ua, Th, q.cw.in_c); var most = cc * Math.max(0, PP.boil_c - q.cw.in_c); if (Ql > most) { Ql = most; boil = true; } }
      var gone = 1 - Math.exp(-h * cwf / PP.shell_kg), g = hot ? clip(ua * (1 / ch - 1 / cc), 1e-6, 50) : 1e-6; Qw = Ql;
      for (i = 0; i < NC; i++) { var step1 = (q.cw.in_c + Ql / cc * Math.expm1(g * (i + 0.5) / NC) / Math.expm1(g) - st.shell_c[i]) * gone; st.shell_c[i] += step1; Qw -= mc * step1 / h; }
    } else if (hot) {
      var T = Th; for (i = NC - 1; i >= 0; i--) {
        var qi = Math.max(0, ch * (T - st.shell_c[i]) * (1 - Math.exp(-ua / NC / ch))), room = mc * Math.max(0, PP.boil_c - st.shell_c[i]) / h; if (qi > room) { qi = room; boil = true; }
        st.shell_c[i] += qi * h / mc; T -= qi / ch; Ql += qi;
      }
    }
    var hl = pu.letdown > 0 ? q.h - Ql / pu.letdown : 0;

    /* 4 what flows to the surge tank by the beds */
    var wt = st.waste[st.from], hw = wt.H / Math.max(wt.M, 1), inP = pu.letdown + pu.pump + pu.fresh, hp = inP > 0 ? (pu.letdown * hl + pu.pump * hw + pu.fresh * q.hf) / inP : 0;
    add('letdown', pu.letdown, q.h); came(pu.letdown, q.h); came(pu.fresh, q.hf); add('fresh', pu.fresh, q.hf);
    add('quench', pu.relief, hp); came(-pu.relief, hp); B.kJ -= Qw * h;
    wt.M -= pu.pump * h; wt.H -= pu.pump * h * hw; add('waste_pump', pu.pump, hw);
    var dM = pu.on, dH = pu.on * hp;
    if (st.backflush && q.condensate) { var hb = W.h_l(F2C(MK.flush_f), 0.5), wb = MK.flush_gpm * GPM; dM += wb; dH += wb * hb; came(wb, hb); add('backflush', wb, hb); }

    /* 5 the pumps heat the water, and it goes round */
    var ws = Math.max(0, hd.drawn), dPc = Math.max(0, hd.P - sup.P), kWc = sup.charge * dPc / C.rho * 1000 / SL.charge_eff, kWb = ws * Math.max(0, sup.P - Pt) / C.rho * 1000 / SL.boost_eff;
    var hh = ws > 0 ? hT + (kWc + kWb) / ws : hT, back = 0, hBack = hh, Qs = 0;
    dM -= ws; dH -= ws * hT; if (ws > 0) B.kJ += (kWc + kWb) * h;
    ['makeup', 'alt', 'flush_port', 'flush_stbd', 'seal_in'].forEach(function (k) { add(k, hd[k], hh); came(-hd[k], hh); });
    add('lost', hd.lost, hh); came(-hd.lost, hh);
    var brk = f.drive_break > 0, fv = hd.from_vessel;
    /* where it runs: a break at the rod drives is in containment, with what the vessel gives there; the header's is outside */
    var ins = brk ? hd.lost * f.drive_break / (f.drive_break + (f.header_break || 0)) : 0; add('spill_in', ins, hh); if (brk) add('spill_in', fv, q.h);
    if (fv > 0) { add('from_vessel', fv, q.h); if (!brk) came(fv, q.h); }
    var sb = hd.seal_back > 0 ? hd.seal_back : brk ? 0 : fv;        /* back by SL-8V, from the header, the vessel or both */
    back = hd.spill + sb + hd.relief;
    if (back > 0) {
      hBack = ((back - (brk ? 0 : fv)) * hh + (brk ? 0 : fv) * q.h) / back;
      var Tb = T_h(hBack, 1), cb = back * 4.18; Qs = cooler(cb, q.seal.flow_kgs * 4.18, SL.cooler_ua_kW_K, Tb, q.seal.in_c); hBack -= Qs / back; B.kJ -= Qs * h;
    }
    dM += back; dH += back * hBack;
    /* 6 drain, breaks, gas */
    var to = st.waste[st.drain_to], room2 = WS.gal * GAL, other = st.waste[st.drain_to === 'PD-T2' ? 'PD-T3' : 'PD-T2'];
    var dr = Math.min(st.pos['PD-32V'] * root2(K.drain, Pt - PA), Math.max(0, tk.M / h + dM - 1)); if (to.M >= room2) to = other; dr = Math.min(dr, Math.max(0, room2 - to.M) / h);
    dM -= dr; dH -= dr * hT; to.M += dr * h; to.H += dr * h * hT; add('drain', dr, hT);
    if (f.tank_break) { var tb = Math.min(f.tank_break * GPM * Math.sqrt(Math.max(0, Pt - PA) / (30 * C.psi)), Math.max(0, tk.M / h + dM - 1)); dM -= tb; dH -= tb * hT; came(-tb, hT); add('lost', tb, hT); }
    tk.M += dM * h; tk.H += dH * h;
    var over = tk.M - 0.99 * FULL * C.rho; if (over > 0) { hT = tk.H / tk.M; tk.M -= over; tk.H -= over * hT; B.kg -= over; B.kJ -= over * hT; add('lost', over / h, hT); }
    if (st.h2) tk.gas += TK.h2_psi_s * C.psi * h * (FULL - HEEL - TK.normal_in * C.inch * AREA);
    if (st.pos['WL-34V'] > 0) tk.gas = Math.max(Math.max(0, PA - W.P_sat(tankT(st))) * (FULL - vol), tk.gas * Math.exp(-h * st.pos['WL-34V'] / TK.vent_s));
    /* SL-10V, and boiling: gas goes first; then steam goes, and takes its heat, until the water no longer boils at that pressure */
    var Ps = W.P_sat(tankT(st)), Pr = psig(TK.relief_psig), steam = 0;
    if (Pt > Pr) tk.gas = Math.min(tk.gas, Math.max(0, Pr - Ps) * Math.max(FULL - vol, 0.005 * FULL));
    if (Ps > Pr) boilTo(Pr, 1);
    if (st.pos['WL-34V'] > 0 && Ps > PA) boilTo(PA, 1 - Math.exp(-h * st.pos['WL-34V'] / TK.vent_s));
    function boilTo(P, part) { var x = part * Math.max(0, tk.H - tk.M * W.h_f(P)) / (W.h_g(P) - W.h_f(P)); tk.M -= x; tk.H -= x * W.h_g(P); came(-x / h, W.h_g(P)); add('tank_steam', x / h, W.h_g(P)); steam += x; }

    /* 7 the rest */
    emergency(st, h, q, add, came, n); poison(st, h, q, pu, n); oil(st, h, q, n);
    var sealOn = hd.seal_in + hd.seal_back >= SL.flow_ok * (SL.in_gpm + SL.out_gpm) * SL.rods * GPM || (hd.seal_in >= SL.flow_ok * SL.in_gpm * SL.rods * GPM);
    if (!sealOn) { st.seal_off_s += h; st.seal_wait_s = Math.min(SL.wait_most_s, SL.wait_s + st.seal_off_s); } else { st.seal_off_s = 0; st.seal_wait_s = Math.max(0, st.seal_wait_s - h); }
    n.P_pur = pu.P; n.P_seal = hd.P; n.seal_dp = hd.P - q.P; n.booster = sup.P; n.boost = sup.boost; n.letdown_c = pu.letdown > 0 ? T_h(hl, 0.6) : null; n.boiling = boil; n.seal_c = T_h(hh, Math.max(hd.P, 1)); n.low = pu.low; n.tank_boils = steam > 0 || gasP(st, vol) < TK.suction_psi * C.psi; n.back_c = back > 0 ? T_h(hBack, 0.5) : null;
    n.shut = shut; n.kWc = kWc; n.kWb = kWb; n.k = pu.k; n.on = pu.on; n.charge = sup.charge; n.nc = sup.n; n.sealed = sealOn;
    add('Q_letdown', 1, Qw); add('Q_seal', 1, Qs); add('Q_cooler', 1, Ql); add('spill', hd.spill, hh); add('seal_back', sb, hBack); add('charge_relief', hd.relief, hh); add('to_tank', pu.on, hp);
    st.now = n; st.t += h;
  }

  /* ---------------------------------------------------------------- emergency cooling */
  function emergency(st, h, q, add, came, n) {
    var p = st.pos, f = st.faults, run = q.motor('DK-P2').running && !f['DK-P2'], sea = q.motor('DK-P1').running && !f['DK-P1'] ? Math.min(p['DK-4V'], p['DK-32V']) : 0;
    var T = T_h(q.h, q.P), unit = run ? C.gpm * W.rho_from_h(q.h, q.P) * p['DK-21V'] : 0, a = unit * DK.cooler_gpm * p['DK-20V'], b = unit * (DK.pump_gpm - DK.cooler_gpm) * p['DK-19V'], m = a + b, Q = 0;
    if (a > 0 && sea > 0) { var ref = Math.min(q.sea_c, T - 1); Q = cooler(a * (q.h - W.h_l(clip(ref, 20, 350), q.P)) / (T - ref), sea * DK.sea_gpm * C.gpm * DK.rho_sea * DK.cp_sea, DKUA, T, q.sea_c); }
    var ho = m > 0 ? q.h + (DK.pump_kW - Q) / m : q.h, spray = m * DK.spray_share * p['DK-25V'];
    if (m > 0) { add('dk_suction', m, q.h); add('dk_return', m - spray, ho); add('dk_spray', spray, ho); }
    n.dk_kW = Q; n.dk_flow = m; n.dk_out_c = m > 0 ? T_h(ho, q.P) : null; n.coil = sea * DK.coil_gpm * C.gpm * DK.rho_sea; add('Q_dk', 1, Q);
    /* DK-P3, the slow one: hot water from the deaerator, or the poison tank */
    var on = q.motor('DK-P3').running && !f['DK-P3'] && p['DK-17V'] > 0.5, w = DK.makeup_gph / 60 * C.gpm, s = st.poison, hs, c;
    n.dk3 = 0;
    if (on && p['SP-3V'] > 0.5) {
      var Ts = T_h(s.H / s.M, 0.2);
      if (s.M > 10 && Ts > F2C(SP.least_f)) { c = s.acid / s.M; w *= W.rho_l(clip(Ts, 20, 99), 0.2); hs = s.H / s.M; s.M -= w * h; s.H -= w * h * hs; s.acid -= w * h * c; st.primary_acid += w * h * c; came(-w, hs); add('dk_makeup', w, hs); n.dk3 = w; }
    } else if (on && q.feed) { w *= W.rho_l(F2C(MK.fresh_f), 0.5); add('dk_makeup', w, q.hf); n.dk3 = w; n.dk3_fresh = true; }
  }
  /* SP-T1: water, acid as crystals and acid dissolved. M and H are the water's */
  function poison(st, h, q, pu, n) {
    var s = st.poison, T = T_h(s.H / s.M, 0.2), d = SP.dissolves, i = 0;
    while (i < d.length - 2 && T > d[i + 1][0]) i++;
    var most = s.M / 100 * Math.max(0, d[i][1] + (d[i + 1][1] - d[i][1]) * (T - d[i][0]) / (d[i + 1][0] - d[i][0])), all = s.solid + s.acid, to = Math.min(all, most);
    s.acid += (to - s.acid) * (1 - Math.exp(-h / SP.dissolve_s)); s.solid = Math.max(0, all - s.acid);
    var qh = clip(q.heater ? s.M * 4.2 * (F2C(SP.hold_f) - T) / h + SP.loss_kW_K * (T - 25) : 0, 0, SP.heater_kW) - SP.loss_kW_K * (T - 25);
    s.H += qh * h; st.in.kJ += qh * h;
    /* a bed in service takes the acid out of what is let down [estimate] */
    if (pu.k.beds && pu.letdown > 0) st.primary_acid *= Math.exp(-pu.letdown * h / q.kg);
    n.poison_c = T; n.acid_g_kg = 1000 * st.primary_acid / q.kg;
  }

  /* ---------------------------------------------------------------- rod oil, psig and gallons */
  function oilAt(p) { return OIL.header_gal * (1 - (OIL.precharge_psig + C.atm_psi) / (p + C.atm_psi)); }
  function oilP(gal) { return gal > 0 ? (OIL.precharge_psig + C.atm_psi) * OIL.header_gal / (OIL.header_gal - gal) - C.atm_psi : 0; }
  function rodP(o, r) { return OIL.set_psig * o.gas[r] / (1 + (1 / OIL.after_stroke - 1) * (1 - o.share[r])); }
  function oil(st, h, q, n) {
    var o = st.oil, f = st.faults, m = h / 60, pumps = 0, p = oilP(o.gal), leak = f.oil_leak || 0, full = oilAt(OIL.set_psig);
    var fan = q.motor('A-105-1').running && !f['A-105-1'], any = ['RH-1', 'RH-2', 'RH-3'].some(function (id) { return q.motor(id).running; });
    o.hot_s = fan ? Math.max(0, o.hot_s - h) : any ? Math.min(OIL.fan_s, o.hot_s + h) : o.hot_s;
    if (o.hot_s >= OIL.fan_s || o.tank_in <= OIL.trip_in) o.tripped = true;
    if (look(st, 'oil', p) < OIL.standby_psig) ['RH-1', 'RH-2', 'RH-3'].forEach(function (id) { if (q.motor(id).sw === 'auto') st.calls[id] = true; });
    ['RH-1', 'RH-2', 'RH-3'].forEach(function (id) { if (q.motor(id).running && !f[id] && !o.tripped) pumps++; });
    /* a scram uses each rod's own stroke, once, header or no header */
    var hit = q.scram === true ? OIL.rods : Array.isArray(q.scram) ? q.scram : [];
    OIL.rods.forEach(function (r) { var x = hit.indexOf(r) >= 0, w = o.was && o.was[r]; if (x && !w) o.share[r] = Math.max(0, o.share[r] - 1); if (f['gas_' + r] !== undefined) o.gas[r] = 1 - f['gas_' + r]; else o.gas[r] = 1; });
    o.was = {}; hit.forEach(function (r) { o.was[r] = true; });
    var use = 0;
    OIL.rods.forEach(function (r) {
      if (p > rodP(o, r) && p > 0.9 * OIL.set_psig * o.gas[r] && o.share[r] < 1) { var g = Math.min(OIL.refill_gpm * m, (1 - o.share[r]) * OIL.stroke_gal); o.share[r] += g / OIL.stroke_gal; use += g; }
      else if (p < 0.9 * OIL.set_psig) o.share[r] = Math.max(0, o.share[r] - h / OIL.hold_s);
    });
    /* leakage goes with pressure; the pump gives what holds its set pressure, up to its size */
    var x = OIL.use_gpm * m * Math.min(1, p / OIL.set_psig), lk = leak * m * Math.min(1, p / OIL.set_psig), need = full - o.gal + use + x + lk, give = clip(need, 0, pumps * OIL.pump_gpm * m);
    o.gal = Math.max(0, o.gal + give - use - x - lk); o.tank_in = Math.max(0, o.tank_in - Math.min(lk, o.gal + lk) / OIL.gal_in);
    n.oil_gpm = give / m; n.oil_psig = oilP(o.gal); n.oil_pumps = pumps;
  }

  /* ---------------------------------------------------------------- step */
  /* step(state, dt, drivers): dt to 0.5 s, returns read(state). drivers, all may be left out:
   *   P_mpa: reactor side; P_port_mpa, P_stbd_mpa: a loop that is shut off; hot_h: kJ/kg at the port hot leg
   *   services: nss_services read(): motors, coolers, air   (or by hand: motors { id: { running, speed, sw } }, letdown_cw, seal_cw
   *     { flow_kgs, in_c }, air_supply 0..1)
   *   isolate: containment's signal; start_dk: the control layer's signal; scram: true or a list of rods; rods_out: rods not fully in
   *   feed: false when there is no feed water for makeup; condensate: false when no condensate pump runs, for the backflush; sea_c; primary_kg */
  function step(st, dt, d) {
    if (!(dt > 0 && dt <= H_MAX + 1e-9)) throw new Error('nss_aux: dt must be over 0 and at most 0.5 s');
    var A = {}, q = see(d || {}); q.scram = d && d.scram;
    piece(st, dt, q, A);
    var out = {}; for (var k in A) out[k] = { kgs: A[k].kg / dt, h: A[k].kg > 0 ? A[k].kJ / A[k].kg : 0, kW: A[k].kJ / dt };
    st.rates = out;
    return read(st);
  }
  function inside(st) {
    var m = st.tank.M + st.waste['PD-T2'].M + st.waste['PD-T3'].M + st.poison.M;
    return { kg: m, kJ: st.tank.H + st.waste['PD-T2'].H + st.waste['PD-T3'].H + st.poison.H + PP.shell_kg / PP.cells * 4.18 * st.shell_c.reduce(function (a, b) { return a + b; }, 0) };
  }

  /* ---------------------------------------------------------------- answers */
  function read(st) {
    var n = st.now || {}, R = st.rates || {}, r = function (k) { return R[k] ? R[k].kgs : 0; }, kw = function (k) { return R[k] ? R[k].kW : 0; }, flows = [], N = D.NODE, vol = tankVol(st), lv = (vol - HEEL) / AREA, o = st.oil, now = inside(st);
    function into(node, k) { if (r(k) > 0) flows.push({ node: node, mdot: r(k), h: R[k].h, what: k }); }
    function from(node, w, k) { if (w > 0) flows.push({ node: node, mdot: -w, what: k }); }
    from(N.letdown, r('letdown'), 'letdown'); into(N.seals, 'seal_in'); from(N.seals, r('from_vessel'), 'from_vessel'); into(N.makeup, 'makeup'); into(N.makeup_alt, 'alt');
    into(N.flush[0], 'flush_port'); into(N.flush[1], 'flush_stbd'); from(N.dk_suction, r('dk_suction') - r('dk_spray'), 'dk_suction'); into(N.dk_return, 'dk_return'); into(N.dk_return, 'dk_makeup');
    var full = 100 * C.hp / 0.9, load = {}, cut = {};
    if (n.nc) ['SL-P1', 'SL-P2', 'SL-P3'].forEach(function (id) { load[id] = n.charge > 0 ? clip(n.kWc / (n.charge / (SL.charge_gpm * GPM)) / 0.9 / full, 0.2, 1.25) : 0.2; });
    if (st.low) { cut['SL-P4'] = cut['SL-P5'] = true; load['SL-P4'] = load['SL-P5'] = 0; }
    if (o.tripped) ['RH-1', 'RH-2', 'RH-3'].forEach(function (id) { cut[id] = true; load[id] = 0; }); else ['RH-1', 'RH-2', 'RH-3'].forEach(function (id) { load[id] = 0.3 + 0.7 * (n.oil_pumps ? n.oil_gpm / n.oil_pumps / OIL.pump_gpm : 0); });
    var calls = Object.assign({ 'DK-P1': st.dk.on, 'DK-P2': st.dk.on }, st.calls), rods = {}, ready = 0;
    OIL.rods.forEach(function (x) { var p = rodP(o, x); rods[x] = { gas_mpa: psig(p), can_scram: p * (o.share[x] >= 0.95 ? 1 : 0) >= OIL.can_scram_psig }; if (rods[x].can_scram) ready++; });
    function waste(id) { var w = st.waste[id]; return { m3: w.M / C.rho, level_m: w.M / GAL / WS.gal * WS.full_in * C.inch, temp_c: T_h(w.H / Math.max(w.M, 1), 0.2) }; }
    return {
      t: st.t, flows: flows, spray_aux: { kgs: r('dk_spray'), h: R.dk_spray ? R.dk_spray.h : 0 },      /* DK-25: for the pressurizer's spray_aux orders */
      heat_kW: { letdown: Math.max(0, kw('Q_letdown')), seal: kw('Q_seal') }, calls: calls, load: load, cut: cut, isolate: !!n.shut,
      letdown: { flow_kgs: r('letdown'), temp_c: n.letdown_c === undefined ? null : n.letdown_c, pressure_mpa: n.P_pur, cooler_kW: kw('Q_cooler'), boiling: !!n.boiling, shell_c: Math.max.apply(null, st.shell_c), to_quench_kgs: r('quench'), to_quench_h: R.quench ? R.quench.h : 0,
        filter_dp_mpa: n.k && n.k.filter > 0 ? Math.pow((n.on - n.low) / n.k.filter, 2) : 0, bed_dp_mpa: n.k && n.k.bed > 0 ? Math.pow(n.on / n.k.bed, 2) : 0, low_relief_kgs: n.low || 0, filter_kgs: Math.max(0, (n.on || 0) - (n.low || 0)) },      /* filter_kgs: on into SL-T1, where the flow nozzle is */
      seals: { header_mpa: n.P_seal, dp_mpa: n.seal_dp, in_kgs: r('seal_in'), back_kgs: r('seal_back'), from_vessel_kgs: r('from_vessel'), spill_kgs: r('spill'), relief_kgs: r('charge_relief'), supply_c: n.seal_c, after_cooler_c: n.back_c,
        booster_mpa: n.booster, on: !!n.sealed, off_s: st.seal_off_s, rod_wait_s: st.seal_wait_s, return_tripped: st.sl8 },
      makeup: { main_kgs: r('makeup'), alt_kgs: r('alt'), flush_kgs: [r('flush_port'), r('flush_stbd')], fresh_kgs: r('fresh'), waste_pump_kgs: r('waste_pump'), backflush_kgs: r('backflush') },
      net_kgs: r('seal_in') + r('makeup') + r('alt') + r('flush_port') + r('flush_stbd') + r('dk_makeup') - r('letdown') - r('from_vessel'),      /* into the primary */
      surge_tank: { level_m: lv, pressure_mpa: tankP(st, vol), temp_c: tankT(st), boosters_cut: st.low, boiling: !!n.tank_boils, steam_kgs: r('tank_steam'), drain_kgs: r('drain'), lost_kgs: r('lost') },
      /* inside: into containment, primary_kgs of it out of the vessel; outside: the machinery spaces' bilge, header and tank breaks */
      spill: { inside_kgs: r('spill_in'), inside_h: R.spill_in ? R.spill_in.h : 0, primary_kgs: st.faults.drive_break > 0 ? r('from_vessel') : 0, outside_kgs: Math.max(0, r('lost') - (r('spill_in') - (st.faults.drive_break > 0 ? r('from_vessel') : 0))) },
      waste: { 'PD-T2': waste('PD-T2'), 'PD-T3': waste('PD-T3') }, from_deaerator_kgs: r('fresh') + (n.dk3_fresh ? n.dk3 : 0),
      emergency_cooling: { on: st.dk.on, cooler_kW: n.dk_kW || 0, flow_kgs: n.dk_flow || 0, out_c: n.dk_out_c === undefined ? null : n.dk_out_c, makeup_kgs: n.dk3 || 0, containment_coil_kgs: n.coil || 0 },
      poison: { tank_c: n.poison_c, tank_kg: st.poison.M, dissolved_kg: st.poison.acid, solid_kg: st.poison.solid, primary_g_kg: n.acid_g_kg || 0, holddown_pct: (n.acid_g_kg || 0) / SP.g_per_kg_pct },
      rod_oil: { pressure_mpa: psig(oilP(o.gal)), tank_m: o.tank_in * C.inch, pumps: n.oil_pumps || 0, tripped: o.tripped, fan_off_s: o.hot_s, rods: rods, ready: ready },
      isolation: { signal: !!n.signal, shut: !!n.shut, latched: st.iso.shut, bypass: st.iso.bypass }, valves: Object.assign({}, st.pos),
      books: { kg: now.kg - st.start.kg - st.in.kg, kJ: now.kJ - st.start.kJ - st.in.kJ }
    };
  }

  /* ---------------------------------------------------------------- the places a man would find */
  /* setFor(st, drivers, aim, at_once): puts the hand valves where the named result comes out at today's pressures. aim, each may be
   * left out: letdown_gpm (PP-7V, then 8V; PP-6V under 500 psig), letdown_c (CW-39V, short of
   * boiling the cooling water), makeup_gpm (SL-121V), makeup_alt_gpm (SL-6V),
   * seal_dp_psi (SL-9V, then SL-60V). at_once moves the valves too, else they travel. Not a controller: it acts when called. */
  function setFor(st, d, aim, at_once) {
    var q = see(d || {}), Pt = tankP(st), t = clone(st), k, i, lo, hi;
    TAGS.forEach(function (x) { if (!st.now || at_once) t.pos[x] = t.want[x] === 'auto' ? 0 : t.want[x]; });      /* a line that is shut off counts as shut */
    function put(tag, x) { st.want[tag] = t.pos[tag] = t.want[tag] = clip(x, 0, 1); if (at_once) st.pos[tag] = st.want[tag]; }
    if (aim.letdown_gpm !== undefined) {
      var w = aim.letdown_gpm * GPM, P1; k = legs(t); P1 = Pt + (k.down > 0 ? Math.pow(w / k.down, 2) : 0); var need = q.P > P1 ? w / Math.sqrt(q.P - P1) : 1e9;
      if (q.P < psig(500)) { put('PP-6V', need / K.by); put('PP-7V', 0); put('PP-8V', 0); } else { put('PP-6V', 0); put('PP-7V', need / K.let); put('PP-8V', need / K.let - 1); }
    }
    if (aim.letdown_c !== undefined) {
      for (i = 0, lo = 0, hi = 1; i < 30; i++) {
        k = (lo + hi) / 2; var s = clone(t), a = {}; s.pos['CW-39V'] = k; s.want['CW-39V'] = k; s.faults = {}; s.start = s.start || { kg: 0, kJ: 0 }; piece(s, 0.02, q, a);
        if (!(s.now.letdown_c > aim.letdown_c) && !s.now.boiling) hi = k; else lo = k;
      }
      put('CW-39V', hi);
    }
    if (aim.seal_dp_psi !== undefined || aim.makeup_gpm !== undefined || aim.makeup_alt_gpm !== undefined) {
      var dp = (aim.seal_dp_psi === undefined ? SL.dp_psi : aim.seal_dp_psi) * C.psi, Ph = q.P + dp, sup = supply(t, q, Pt, 1e9), mk = aim.makeup_gpm;
      if (mk === undefined && aim.seal_dp_psi !== undefined && !st.now) mk = Math.max(0, (aim.letdown_gpm === undefined ? PP.normal_gpm : aim.letdown_gpm) - K.sealIn * Math.pow(dp, SL.power) / GPM);
      if (mk !== undefined) put('SL-121V', mk * GPM / K.make / Math.sqrt(Math.max(Ph - q.Pp, 1e-6)));
      if (aim.makeup_alt_gpm !== undefined) put('SL-6V', aim.makeup_alt_gpm * GPM / K.make / Math.sqrt(dp));
      if (aim.seal_dp_psi !== undefined) {
        var used = K.sealIn * Math.pow(dp, SL.power) + K.sealOut * t.pos['SL-8V'] * Math.pow(Ph - Pt, SL.power) + root2(K.make * t.pos['SL-121V'], Ph - q.Pp) + root2(K.make * t.pos['SL-6V'], dp)
          + K.flush * t.pos['SL-113V'] * ((t.flush[0] + t.flush[1]) * Math.sqrt(Math.max(0, Ph - q.Pp)) + (t.flush[2] + t.flush[3]) * Math.sqrt(Math.max(0, Ph - q.Ps)));
        var open = Math.max(0, sup.charge - used) / Math.sqrt(Ph - Pt);
        put('SL-9V', Math.min(open / K.spill, open > K.spill ? 0.5 : 1)); put('SL-60V', Math.max(0, open - K.spill * st.want['SL-9V']) / K.hand);
      }
    }
  }
  function clone(x) {
    if (Array.isArray(x)) return x.map(clone);
    if (x && typeof x === 'object') { var o = {}; for (var k in x) o[k] = clone(x[k]); return o; }
    return x;
  }

  RD.nss.aux = { create: create, order: order, fault: fault, step: step, read: read, setFor: setFor, clone: clone, SWITCHES: D.SWITCHES,
    SI: { kgs_per_gpm: GPM, kg_per_gal: GAL, dk_ua_kW_K: DKUA, m2_tank: AREA } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
