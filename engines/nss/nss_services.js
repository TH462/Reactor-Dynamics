/* nss_services.js: the NS Savannah's cooling water and air, on top of her electric plant. NSS_ENGINE_SPEC 5.10; couplings 11 and 12.
 * SI at the door: C, kW, kg/s, MPa, s. Inside, flows and pressures of water and air are in the ship's gpm, psi and cubic feet of
 * free air, as every source gives them.
 *
 * state.el is the electric plant (nss_electric.js); one step here runs both on its grid of 0.1 s:
 *   1 pressure switches ask for compressors   2 electric tick   3 air   4 cooling water
 * What one part hands the next is at most one tick old.
 *
 * COOLING WATER is a closed loop: pumps CW-P3, P4, cooler, valve CW-29V holding header pressure, the coolers in parallel, a surge
 * tank at the suction. Sea water by CW-P1, P2. Flows are solved outright each tick; the water is two mixed halves, cooler outlet
 * side and return side, and what goes in as heat comes out to the sea or stays in it (books).
 * AIR: control air receiver and ship's service air are pressures of fixed volumes. The control header has no volume: it is fed
 * by the receiver through NI-9V and, when opened by hand, by ship's air through NI-8V.
 * NOT here: seal water, letdown, makeup, gauges, trips. They get plain answers from read(). */
(function (root) {
  'use strict';
  var RD = root.RD || {}, D = RD.nss && RD.nss.data && RD.nss.data.services, E = RD.nss && RD.nss.electric;
  if (!D || !E) throw new Error('nss_services: load nss_data_services and nss_electric first');
  var W = D.CW, A = D.AIR, C = D.CONV, H = D.TICK_S, IDS = Object.keys(D.COOLERS), F2C = function (f) { return (f - 32) / 1.8; };
  var KGS = C.gpm * W.rho, HEAD = W.set_psig - W.suction_psig, SCF = C.cfm * C.air;      /* kg/s per gpm; psi over the coolers; kg/s per cfm */
  var ATM = C.atm_psi, HALF = W.water_gal * C.gpm * 60 * W.rho / 2 * W.cp;               /* kJ/K of each half of the loop */
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }

  /* conductance of the cooler at design flows, from its four design temperatures */
  var UA0 = (function () {
    var d = W.design_F, a = (d.hot_in - d.sea_out) / 1.8, b = (d.hot_out - d.sea_in) / 1.8;
    return W.fresh_gpm * KGS * W.cp * (d.hot_in - d.hot_out) / 1.8 / ((a - b) / Math.log(a / b));
  })();
  /* kW taken to the sea per K between returning water and sea */
  function coolerK(gpm, sea) {
    if (!(gpm > 0 && sea > 0)) return 0;
    var n = W.film_exp, ua = UA0 / (0.5 * Math.pow(W.fresh_gpm / gpm, n) + 0.5 * Math.pow(W.sea_gpm / sea, n));
    var f = gpm * KGS * W.cp, s = sea * C.gpm * W.rho_sea * W.cp_sea, lo = Math.min(f, s), r = lo / Math.max(f, s), x = Math.exp(-ua / lo * (1 - r));
    return lo * (r > 0.9999 ? ua / lo / (1 + ua / lo) : (1 - x) / (1 - r * x));
  }

  /* create(options): sources 'tg' | 'dg' | 'shore' | 'none', switches (the sea lineup when left out), heaters, sea_c,
   * control_air_psig (95), ship_air_psig (240), heat_kW {cooler: kW}, scram: true if one stands already. Water starts at its steady temperatures. */
  function create(o) {
    o = o || {};
    var st = { t: 0, due: 0, el: E.create({ sources: o.sources, switches: o.switches || D.SEA, heaters: o.heaters, scram: o.scram }),
      cw: { hot_c: 0, cold_c: 0, tank_in: W.normal_in, starved: false, valve: 'auto', kv: W.valve_open_psi / (W.fresh_gpm * W.fresh_gpm), makeup: 'auto', shut: {}, gpm: {}, heat: {}, header_psig: W.suction_psig, flow: 0, sea: 0, sea_kW: 0 },
      air: { ctl: o.control_air_psig === undefined ? 95 : o.control_air_psig, ship: o.ship_air_psig === undefined ? 240 : o.ship_air_psig, start: o.ship_air_psig === undefined ? 240 : o.ship_air_psig,
        ni8: false, ni9: true, header: 0, loaded: {}, uncooled: {}, starts: [0, 0] },
      pump_clock: {}, seized: {}, books: { heat_kJ: 0, sea_kJ: 0, worst_kW: 0, air_in: 0, air_out: 0, water_in: 0, water_out: 0, tie: 0 } };
    st.air.header = st.air.ctl; st.air.starts = st.el.dg.map(function (g) { return g.starts; });
    var sea = o.sea_c === undefined ? W.sea_c : o.sea_c, q = 0, on = st.el.V[0] > 0 && (o.switches || D.SEA)['CW-P3'] !== 'off';
    IDS.forEach(function (id) { q += on ? heatOf(id, o.heat_kW, st) : 0; });
    st.cw.hot_c = sea + (q ? q / coolerK(W.fresh_gpm, W.sea_gpm) : 0); st.cw.cold_c = st.cw.hot_c - q / (W.fresh_gpm * KGS * W.cp);
    st.start = inside(st);
    return st;
  }
  function inside(st) { return { kJ: HALF * (st.cw.hot_c + st.cw.cold_c), scf: (A.ctl_ft3 * st.air.ctl + A.ship_ft3 * st.air.ship + A.start_ft3 * st.air.start) / ATM, gal: st.cw.tank_in / 12 * W.tank_ft2 * 7.480519 }; }

  /* orders for water and air; anything else goes to the electric plant. '' or why it was refused */
  function order(st, id, pos) {
    if (id === 'CW-29V') { if (pos !== 'auto' && !(+pos >= 0 && +pos <= 1)) return 'position'; st.cw.valve = pos === 'auto' ? pos : +pos; return ''; }
    if (id === 'cw_makeup') { if (['auto', 'open', 'shut'].indexOf(pos) < 0) return 'position'; st.cw.makeup = pos; return ''; }                   /* auto | open (every source) | shut */
    if (st.seized[id] && pos !== 'off') return 'seized';
    if (id === 'NI-8V') { st.air.ni8 = pos === 'open'; return ''; }
    if (id === 'NI-9V') { st.air.ni9 = pos === 'open'; return ''; }
    if (/^CW-(20[1-35-9]|210)V$/.test(id)) { st.cw.shut[id] = pos === 'close'; return ''; }   /* open | close. 202V: the standby letdown coolers, no flow here */
    return E.order(st.el, id, pos);
  }
  /* fault(st, id, on): the electric plant's faults by name; compressors and pumps by tag. Mending one also cools it down.
   * fault(st, 'sense:<sensor>', 'stuck' | 'high' | 'low' | 'dead' | number | false): the sensor of a relay or switch (nss_electric.js: sense) */
  function fault(st, id, on) { if (/^sense:/.test(id)) return E.fail(st.el, id.slice(6), on); if (!E.known(id)) return 'no such fault'; if (on) st.el.faults[id] = true; else { delete st.seized[id]; delete st.el.faults[id]; delete st.air.uncooled[id]; } return ''; }

  /* ---------------------------------------------------------------- air */
  /* how far air valves answer, and how much of a true reading a pneumatic gauge gives */
  function valveAir(st) { return clip((Math.min(st.air.header, A.reg_valves_psig) - A.valve_gone_psig) / (A.valve_free_psig - A.valve_gone_psig), 0, 1); }
  function gaugeAir(st) { return clip((Math.min(st.air.header, A.reg_gauges_psig) - A.gauge_zero_psig) / (A.gauge_full_psig - A.gauge_zero_psig), 0, 1); }
  /* where an air valve really is, for the position its controller or button asks, 0..1 */
  function valvePosition(st, tag, wanted) {
    var a = valveAir(st);
    return D.AIR_VALVES.open.indexOf(tag) >= 0 ? wanted + (1 - wanted) * (1 - a) : wanted * a;
  }
  /* A pressure switch each. On hand the motor runs on and the machine loads and unloads; on auto the motor starts and stops. */
  function ask(st, id, p, hand, auto) {
    p = E.sense(st.el, 'switch_' + id, p);                 /* a dead switch leaves things as they are */
    var on = !!st.air.loaded[id], s = st.el.sw[id] === 'auto' ? auto : hand;
    st.air.loaded[id] = p < s[0] ? true : p >= s[1] ? false : on;
  }
  function compressors(st, ids, cooled, h) {
    var n = 0;
    ids.forEach(function (id) {
      var m = E.motor(st.el, id), u = st.air.uncooled;
      if (m.running && !cooled) { u[id] = (u[id] || 0) + h; if (u[id] >= A.uncooled_s - 1e-6) st.el.faults[id] = true; }
      else if (u[id] && cooled && !st.el.faults[id]) u[id] = Math.max(0, u[id] - h);
      if (m.running && st.air.loaded[id]) n++;
    });
    return n;
  }
  function saltWater(st) { return E.motor(st.el, 'SW-1').running || E.motor(st.el, 'SW-2').running; }
  function airTick(st, dr, h) {
    var a = st.air, m = h / 60, B = st.books, rec = (dr.air_leak_receiver_kgs || 0) / SCF, hdr = (dr.air_leak_header_kgs || 0) / SCF, k, p0;
    /* leaks are given at 100 psig and go with the pressure */
    var made = A.ctl_cfm * compressors(st, ['NI-P1', 'NI-P2'], cooled(st, 'air'), h);
    var sup = Math.min(A.ship_reg_psig, a.ship), tie = 0, low, use, ref = A.leak_ref_psig;
    var shipMade = A.ship_cfm * compressors(st, ['SA-P1', 'SA-P2'], saltWater(st), h);
    if (a.ni8 && a.ni9) tie = A.tie_cfm * clip((sup - a.ctl) / 10, 0, 1);
    low = a.ctl < A.use_falls_psig; k = m * ATM / A.ctl_ft3; p0 = a.ctl;
    var open = a.ni9 ? 1 : 0, prop = rec / ref + open * (hdr / ref + (low ? A.ctl_use_cfm / A.use_falls_psig : 0));
    a.ctl = Math.max(0, (p0 + k * (made + tie - (low ? 0 : open * A.ctl_use_cfm))) / (1 + k * prop));
    /* booked from the flows, not from the change in pressure: the two must agree */
    B.air_in += made * m; B.air_out += (prop * a.ctl + (low ? 0 : open * A.ctl_use_cfm)) * m; B.tie += tie * m;
    if (a.ctl > A.ctl_relief_psig) { B.air_out += (a.ctl - A.ctl_relief_psig) * A.ctl_ft3 / ATM; a.ctl = A.ctl_relief_psig; }
    a.header = a.ctl;
    if (!a.ni9) {                                       /* receiver cut off: the header lives on ship's air, if at all */
      use = sup > 0 ? A.ctl_use_cfm * Math.min(1, sup / A.use_falls_psig) + hdr * sup / ref : 0;
      a.header = a.ni8 ? sup * Math.min(1, use > 0 ? A.tie_cfm / use : 1) : 0;
      if (a.ni8) { tie = Math.min(use, A.tie_cfm); B.air_out += tie * m; B.tie += tie * m; }
    }
    /* diesel starts come out of the start bottles; the ship's compressors fill whichever is lower */
    st.el.dg.forEach(function (g, i) { var n = g.starts - a.starts[i]; if (n > 0) { var d = Math.min(a.start, n * (A.start_from_psig - A.start_to_psig) / A.starts); a.start -= d; B.air_out += d * A.start_ft3 / ATM; } a.starts[i] = g.starts; });
    if (a.start < a.ship) a.start += shipMade * m * ATM / A.start_ft3; else a.ship += shipMade * m * ATM / A.ship_ft3;
    B.air_in += shipMade * m;
    use = A.ship_use_cfm * Math.min(1, a.ship / A.use_falls_psig);
    a.ship -= (use + tie) * m * ATM / A.ship_ft3;       /* both fade out with its pressure */
    B.air_out += use * m; B.tie -= tie * m;
    if (a.ship > A.ship_relief_psig) { B.air_out += (a.ship - A.ship_relief_psig) * A.ship_ft3 / ATM; a.ship = A.ship_relief_psig; }
    if (a.start > A.ship_relief_psig) { B.air_out += (a.start - A.ship_relief_psig) * A.start_ft3 / ATM; a.start = A.ship_relief_psig; }
  }

  /* ---------------------------------------------------------------- cooling water */
  function heatOf(id, given, st) {
    if (given && given[id] !== undefined) return given[id];
    var q = D.COOLERS[id].kW, i;
    if (/^PS-/.test(id)) return E.motor(st.el, id).running ? q * Math.pow(E.motor(st.el, id).speed, 3) : 0;
    if (id === 'air') { q = 0; ['NI-P1', 'NI-P2'].forEach(function (c) { q += E.motor(st.el, c).kW; }); return q; }
    if (id === 'rod_oil') { q = 0; for (i = 1; i <= 3; i++) q += E.motor(st.el, 'RH-' + i).kW; return q; }
    return q;
  }
  function cooled(st, id) {
    var g = st.cw.gpm[id], c = D.COOLERS[id];
    if (g === undefined) g = c.gpm;                    /* before the first tick */
    return g >= (/^PS-/.test(id) ? D.PUMP_CLOCK.least_gpm : W.ok_share * c.gpm) && st.cw.cold_c < W.ok_c;
  }
  function waterTick(st, dr, h) {
    var w = st.cw, el = st.el, B = st.books, n = (E.motor(el, 'CW-P3').running ? 1 : 0) + (E.motor(el, 'CW-P4').running ? 1 : 0);
    var s = (E.motor(el, 'CW-P1').running ? 1 : 0) + (E.motor(el, 'CW-P2').running ? 1 : 0), leak = (dr.cw_leak_kgs || 0) / KGS, ct = 0, open = {}, q2, dp;
    w.sea = s === 2 ? W.two_sea_share * W.sea_gpm : s * W.sea_gpm;
    /* the tank feeds the suction: empty, the pumps lose it until there is an inch again */
    if (w.tank_in <= 0) w.starved = true; else if (w.tank_in >= 1) w.starved = false;
    var air = valveAir(st);
    IDS.forEach(function (id) {
      var v = D.COOLERS[id].inside;
      open[id] = !v ? 1 : dr.isolate || w.shut[v] ? 0 : air;                     /* air to open: isolation or no air shuts it */
      ct += open[id] * D.COOLERS[id].gpm;
    });
    /* pump head less friction = pressure over the coolers, all as flow squared; CW-29V takes what is over at the set pressure */
    var ref = W.fresh_gpm * W.fresh_gpm, a = (W.shutoff_psi - W.fresh_psi) / ref, all = ct + leak;
    if (n && !w.starved && all > 0) {
      var kc = HEAD / (all * all), fixed = a / (n * n) + W.fixed_psi / ref, least = W.valve_open_psi / ref, kv = least;
      if (w.valve === 'auto') {
        /* the controller moves the valve until its sensor shows the set pressure. A failed sensor does not follow, so the valve runs to
         * one end, or stays put when it shows the set pressure or nothing */
        var see = E.sense(el, 'CW-29V', w.header_psig), off = see - W.set_psig;
        kv = !el.sensors['CW-29V'] ? Math.max(least, (W.shutoff_psi - HEAD) / (HEAD / kc) - fixed) : off > 0.5 ? 1e9 : off < -0.5 ? least : w.kv;
      }
      else if (w.valve > 0) kv = least / (w.valve * w.valve);
      else kv = 1e9;
      w.kv = kv;
      kv = 1 / Math.pow(air / Math.sqrt(kv) + (1 - air) / Math.sqrt(least), 2);  /* CW-29V opens without air */
      q2 = W.shutoff_psi / (fixed + kv + kc); dp = q2 * kc; w.header_psig = W.suction_psig + dp;
    } else { dp = 0; w.header_psig = w.starved ? 0 : n && !(all > 0) ? W.suction_psig + W.shutoff_psi : W.suction_psig; }
    var f = Math.sqrt(dp / HEAD), lk = w.starved ? 0 : leak * (dp > 0 ? f : Math.sqrt(W.suction_psig / W.set_psig));
    w.flow = ct * f;
    /* heat: a cooler with no water takes none; the module that owns it reads what was taken */
    var qin = 0, mcp = w.flow * KGS * W.cp;
    IDS.forEach(function (id) {
      var g = w.gpm[id] = open[id] * D.COOLERS[id].gpm * f, q = Math.min(heatOf(id, dr.heat_kW, st), Math.max(0, g * KGS * W.cp * (W.boil_c - w.cold_c)));
      w.heat[id] = g > 0 ? q : 0; qin += w.heat[id];
    });
    /* both halves at once, implicit */
    var sea = dr.sea_c === undefined ? W.sea_c : dr.sea_c, r = mcp * h / HALF, k = coolerK(w.flow, w.sea), kx = k * h / HALF, x = w.hot_c + qin * h / HALF, y = w.cold_c + kx * sea;
    var e0 = w.hot_c + w.cold_c, hot = (x * (1 + r) + r * y) / ((1 + r) * (1 + r) - r * (r - kx));
    w.cold_c = (y + (r - kx) * hot) / (1 + r); w.hot_c = hot; w.sea_kW = k * (hot - sea);
    B.heat_kJ += qin * h; B.sea_kJ += w.sea_kW * h;
    B.worst_kW = Math.max(B.worst_kW, Math.abs((w.hot_c + w.cold_c - e0) * HALF / h - qin + w.sea_kW));
    /* tank: float valve, off the condensate pumps or the port feed pump (FSR p 131) */
    var fed = ['COND-1', 'COND-2', 'PFP'].some(function (id) { return E.motor(el, id).running; });
    var mk = !fed || w.makeup === 'shut' ? 0 : W.makeup_gpm * (w.makeup === 'open' ? (w.tank_in < 2 * W.normal_in ? W.extra_makeup : 0) : clip(W.normal_in - w.tank_in, 0, 1));
    var inch = 1 / 7.480519 / W.tank_ft2 * 12, t0 = w.tank_in;
    if (w.starved && leak > 0) lk = Math.min(mk, leak);                          /* what is made up runs out of the break */
    lk = Math.min(lk, mk + t0 / inch * 60 / h);                                  /* no more than there is */
    w.tank_in = Math.max(0, t0 + (mk - lk) * h / 60 * inch);
    B.water_in += mk * h / 60; B.water_out += lk * h / 60;
    /* clocks of the primary pumps without cooling: 1 is the end of the time the ship allowed */
    ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'].forEach(function (id) {
      var m = E.motor(el, id), c = st.pump_clock[id] || 0, P = D.PUMP_CLOCK;
      st.pump_clock[id] = m.running && !cooled(st, id) ? c + h / (m.speed > 0.75 ? P.full_s : P.half_s) : Math.max(0, c - h / P.full_s);
      if (st.pump_clock[id] > 1 - 1e-9 && m.running) { st.seized[id] = true; st.el.faults[id] = true; }      /* it stops, and will not turn again */
    });
  }

  /* ---------------------------------------------------------------- step */
  /* step(state, dt, drivers). Everything may be left out.
   *   steam_mpa, tg_trip, scram, emergency_cooling, calls, load, take_home, shore: see nss_electric.js
   *   sea_c   heat_kW {cooler: kW}   isolate: true while containment is isolated
   *   cw_leak_kgs: out of the main header, at its set pressure   air_leak_receiver_kgs, air_leak_header_kgs: at 100 psig
   * Returns read(state); advance() does the same and returns nothing, for a caller that takes many small steps. */
  function step(st, dt, dr) { advance(st, dt, dr); return read(st); }
  function advance(st, dt, dr) {
    dr = dr || {}; st.due += dt;
    while (st.due > H - 1e-7) { tick(st, dr); st.due -= H; }
  }
  function tick(st, dr) {
    var a = st.air, e = Object.assign({}, dr), id;
    ask(st, 'NI-P1', a.ctl, A.ctl_hand, A.ctl_auto); ask(st, 'NI-P2', a.ctl, A.ctl_hand, A.ctl_auto);
    var p = Math.min(a.ship, a.start);
    ask(st, 'SA-P1', p, A.ship_hand, A.ship_auto); ask(st, 'SA-P2', p, A.ship_hand, A.ship_auto);
    e.calls = Object.assign({}, dr.calls); e.load = Object.assign({}, dr.load);
    for (id in a.loaded) { e.calls[id] = a.loaded[id]; e.load[id] = a.loaded[id] ? 1 : A.unloaded_share; }
    e.start_air = a.start >= D.GENERATORS.dg.least_start_psig;
    E.tick(st.el, e);
    airTick(st, dr, H); waterTick(st, dr, H); st.t = st.el.t;
  }

  /* ---------------------------------------------------------------- answers */
  function read(st) {
    var w = st.cw, a = st.air, el = E.read(st.el), coolers = {}, now = inside(st), b = st.books, mp = function (p) { return (p + ATM) * C.psi; };
    IDS.forEach(function (id) {
      var g = w.gpm[id] === undefined ? 0 : w.gpm[id], q = w.heat[id] || 0;
      coolers[id] = { cooled: cooled(st, id) && g > 0, flow_kgs: g * KGS, in_c: w.cold_c, out_c: g > 0 ? w.cold_c + q / (g * KGS * W.cp) : w.cold_c, heat_kW: q };
    });
    /* true: this machine has no cooling water now, running or not. The time it has left is in air.uncooled_s and pump_clock */
    var dry = { 'NI-P1': !cooled(st, 'air'), 'NI-P2': !cooled(st, 'air'), 'SA-P1': !saltWater(st), 'SA-P2': !saltWater(st) };
    ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'].forEach(function (id) { dry[id] = !cooled(st, id); });
    return {
      t: st.t, electric: el, coolers: coolers, no_cooling: dry,
      cooling: { supply_c: w.cold_c, return_c: w.hot_c, header_mpa: mp(w.header_psig), flow_kgs: w.flow * KGS, sea_flow_kgs: w.sea * C.gpm * W.rho_sea, sea_kW: w.sea_kW,
        tank_level_m: w.tank_in * C.inch, suction_lost: w.starved },
      air: { control_mpa: mp(a.ctl), header_mpa: mp(a.header), ship_mpa: mp(a.ship), start_mpa: mp(a.start), valves: valveAir(st), gauges: gaugeAir(st), lost: gaugeAir(st) < 1,
        compressors: { 'NI-P1': !!a.loaded['NI-P1'], 'NI-P2': !!a.loaded['NI-P2'] }, uncooled_s: Object.assign({}, a.uncooled) },
      pump_clock: Object.assign({}, st.pump_clock), seized: Object.assign({}, st.seized),
      books: { electric_kW: el.books.worst_kW, water_kW: b.worst_kW,
        heat_kJ: now.kJ - st.start.kJ - b.heat_kJ + b.sea_kJ, air_scf: now.scf - st.start.scf - b.air_in + b.air_out, tank_gal: now.gal - st.start.gal - b.water_in + b.water_out }
    };
  }

  RD.nss.services = { create: create, order: order, fault: fault, step: step, advance: advance, read: read, valvePosition: valvePosition, coolerK: coolerK,
    SI: { UA_kW_K: UA0, kgs_per_gpm: KGS, kgs_per_cfm: SCF } };
})(typeof globalThis !== 'undefined' ? globalThis : this);
