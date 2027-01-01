/* nss_instruments.js: what the NS Savannah's gauges and alarm windows show. NSS_ENGINE_SPEC 9; the tables are in nss_data_instruments.js.
 * Gauges read the plant through a lag, a scale and, if pneumatic, control air: without air they sink to the bottom stop. They decide
 * nothing: scrams and cutouts have channels of their own (nss_protection.js). Nuclear channels and their rates are read there too.
 * Instruments and windows run on the vital bus: without it gauges drop and windows are dark [estimate].
 *
 * step(state, dt, r, more): r = read() of the ship, more { quench, rods, pumps (off | half | full, as switched), surge_c, fast_insert }. read: gauges {name: value}, alarms {window: true | false}
 * fault(state, channel, how): stuck | high | low | a number | { add } | { drift: units a minute } | false */
(function (root) {
  'use strict';
  var RD = root.RD, D = RD.nss.data.instruments, W = RD.pwr2.water, CH = Object.keys(D.CHANNELS), PSI = 6.894757e-3, KLB = 7.93664, LEG = ['port', 'stbd'];
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }
  function f(c) { return c * 1.8 + 32; }
  function psig(p) { return p / PSI - 14.696; }
  function inch(m) { return m / 0.0254; }
  function gpm(kgs, c) { return kgs / W.rho_l_sat(clip(c === undefined ? 40 : c, 5, 300)) * 60000 / 3.785411784; }
  /* the plant, in the units of the dials */
  function truth(r, x) {
    var c = r.core, L = c.loop.loops, s = r.services, e = s.electric, w = r.steam, a = r.aux, cw = s.cooling, k = r.containment, t = {}, q = x.quench, u = c.now.boilers;
    LEG.forEach(function (n, i) {
      var h = f(L[i].T_hot), l = f(L[i].T_cold), b = c.boilers[i];
      t['outlet_' + n + '_f'] = h; t['cold_' + n + '_f'] = l; t['tavg_' + n + '_f'] = (h + l) / 2; t['dt_' + n + '_f'] = h - l; t['flow_' + n + '_pct'] = c.flow_pct[i];
      t['drum_level_' + n + '_in'] = b.gauge_in; t['drum_' + n + '_psig'] = psig(b.pressure_mpa); t['steam_' + n + '_klb'] = (u[i].steam_kgs + (r.torn && r.torn[n].metered ? u[i].torn_kgs : 0)) * KLB; t['feed_' + n + '_klb'] = (r.feed_line ? r.feed_line[i].metered_kgs : u[i].feed_kgs) * KLB;
    });
    t.tavg_plant_f = (t.tavg_port_f + t.tavg_stbd_f) / 2;
    t.pzr_psig = psig(c.P_mpa); t.pzr_level_in = c.now.level_gauge_in; t.pzr_f = f(W.T_sat(c.P_mpa)); t.surge_f = f(x.surge_c);
    [1, 2, 3, 4].forEach(function (i) { t['amps_p' + i] = e.motors['PS-P' + i].amps; t['cw_p' + i + '_gpm'] = gpm(s.coolers['PS-P' + i].flow_kgs); });
    t.steam_total_klb = t.steam_port_klb + t.steam_stbd_klb;      /* the sum of the two nozzles */ t.main_steam_psig = psig(c.header_mpa); t.da_level_in = w.deaerator.level_in; t.da_psig = psig(w.deaerator.pressure_mpa); t.da_out_f = f(w.deaerator.temp_c); t.feed_f = f(w.feed.temp_c); t.feed_psig = psig(w.feed.discharge_mpa);
    t.vacuum_inhg = w.condenser.vacuum_inHg; t.turbine_exhaust_psig = psig(w.condenser.pressure_mpa);
    w.aux_condensers.forEach(function (y, i) { t['tg' + (i + 1) + '_vacuum_inhg'] = y.vacuum_inHg; t['tg' + (i + 1) + '_exhaust_psig'] = psig(y.pressure_mpa); });
    t.shaft_rpm = r.ship.rpm; t.ship_knots = r.ship.knots; t.throttle_ahead_pct = 100 * w.valves.ahead; t.throttle_astern_pct = 100 * w.valves.astern; t.dump_pct = 100 * w.valves.dump;
    [0, 1].forEach(function (i) { t['tg' + (i + 1) + '_kw'] = e.tg[i].kW; t['dg' + (i + 1) + '_kw'] = e.dg[i].kW; t['bus' + (i + 1) + '_v'] = e.volts[i]; });
    t.letdown_gpm = gpm(a.letdown.flow_kgs, a.letdown.temp_c); t.letdown_f = f(a.letdown.temp_c); t.letdown_psig = psig(a.letdown.pressure_mpa); t.filter_dp_psi = a.letdown.filter_dp_mpa / PSI;
    t.seal_tank_in = inch(a.surge_tank.level_m); t.seal_tank_psig = psig(a.surge_tank.pressure_mpa); t.seal_tank_f = f(a.surge_tank.temp_c); t.booster_psig = psig(a.seals.booster_mpa); t.charge_psig = psig(a.seals.header_mpa);
    t.seal_dp_psi = a.seals.dp_mpa / PSI; t.seal_in_gpm = gpm(a.seals.in_kgs); t.seal_back_gpm = gpm(a.seals.back_kgs);
    t.cw_psig = psig(cw.header_mpa); t.cw_gpm = gpm(cw.flow_kgs); t.cw_out_f = f(cw.supply_c); t.cw_in_f = f(cw.return_c); t.cw_tank_in = inch(cw.tank_level_m);
    t.quench_in = q.level_in; t.quench_psig = psig(q.P); t.quench_f = f(q.T);
    t.oil_psig = psig(a.rod_oil.pressure_mpa); t.oil_tank_in = inch(a.rod_oil.tank_m); t.accumulator_psig = psig(Math.min.apply(null, Object.keys(a.rod_oil.rods).map(function (n) { return a.rod_oil.rods[n].gas_mpa; })));
    t.control_air_psig = psig(s.air.control_mpa); t.start_air_psig = psig(s.air.start_mpa);
    t.containment_psig = psig(k.pressure_mpa); t.containment_upper_f = f(k.upper_c); t.containment_lower_f = f(k.lower_c); t.containment_dome_f = f(k.dome_c); t.containment_o2_pct = k.oxygen_pct; t.containment_water_in = inch(k.water_level_m);
    /* condensate: what the line takes at a pump's flow; without a pump it stands at nothing [estimate] */
    var C = D.CONDENSATE, on = ['COND-1', 'COND-2'].some(function (p) { return e.motors[p].running; }), Q = Math.min(C.gpm[1], C.gpm[0] * w.condenser.hotwell_kg / C.hot_kg), kq = (C.psi[1] - C.psi[0]) / (C.gpm[1] * C.gpm[1] - C.gpm[0] * C.gpm[0]);
    t.hotwell_in = C.normal_in * w.condenser.hotwell_kg / C.hot_kg; t.condensate_psig = on ? psig(w.condenser.pressure_mpa) + C.psi[0] + kq * (Q * Q - C.gpm[0] * C.gpm[0]) : 0;
    t.port_feed_psig = e.motors.PFP.running ? psig(w.feed.discharge_mpa) : 0; t.hp_exhaust_psig = psig(w.turbine.crossover_mpa); t.sea_f = f(r.sea_c);
    t.makeup_pump_gpm = gpm(a.makeup.waste_pump_kgs); t.filter_gpm = gpm(a.letdown.filter_kgs, a.letdown.temp_c || undefined);
    t.shore_a = e.shore.closed && e.volts[0] > 1 ? e.shore.kW * 1000 / (Math.sqrt(3) * e.volts[0] * D.SHORE_PF) : 0;
    t.waste_2_in = inch(a.waste['PD-T2'].level_m); t.waste_3_in = inch(a.waste['PD-T3'].level_m);
    return t;
  }
  /* record 18.3; pumps 1 and 2 are port, 3 and 4 starboard */
  function mixListed(p) {
    var full = p.filter(function (v) { return v === 'full'; }).length, half = p.filter(function (v) { return v === 'half'; }).length, same = function (v) { return (p[0] === v && p[1] === v) || (p[2] === v && p[3] === v); };
    if (!half) return full >= 2;                            /* 4, 3, 2 one a loop, 2 in one loop */
    if (!full) return half >= 3 || (half === 2 && same('half'));
    return full === 1 && half === 2 && same('half');
  }
  function states(r, x, live) {
    var e = r.services.electric, m = x.pumps;
    return { vital_lost: !live, boosters_cut: r.aux.surge_tank.boosters_cut, pump_mix: !mixListed(m), scram: r.protection.scram, fast_insert: !!x.fast_insert, radiation: Object.keys(r.radiation.channels).some(function (c) { return r.radiation.channels[c].alarm; }),
      rod_drive_lost: !e.rods.drive, on_battery: e.vital.on_battery || e.final.on_battery, shed: e.shed, exhaust_fan_off: !e.motors['RS-P1'].running, f_bus_lost: !e.rods.f_bus };
  }
  function create() { return { lag: {}, at: {}, wire: {}, gauge: {}, faults: {}, on: {}, live: true, rods: {} }; }
  function step(st, dt, r, x) {
    var t = truth(r, x), air = r.services.air.gauges, live = st.live = r.services.electric.vital.live;
    CH.forEach(function (c) {
      var d = D.CHANNELS[c], v = t[d.sees || c], z = d.square ? v * Math.abs(v) : v, h = st.faults[c];
      if (d.lag_s) { z = st.lag[c] = st.lag[c] === undefined ? z : z + (st.lag[c] - z) * Math.exp(-dt / d.lag_s); if (d.square) z = Math.sqrt(Math.max(0, z)); }
      if (h) { if (h.add !== undefined) { h.add += (h.drift || 0) * dt / 60; z += h.add; } else z = h.at; }
      st.wire[c] = z = clip(z, d.low, d.high);
      st.gauge[c] = !live ? d.low : d.air ? d.low + (z - d.low) * air : z;
    });
    D.WINDOWS.forEach(function (w) {
      var from = st.gauge, v = from[w.ch], was = st.on[w.n], edge = w.set - w.dir * (was ? w.back : 0), n;
      if (w.or) v = w.dir > 0 ? Math.max(v, from[w.or]) : Math.min(v, from[w.or]);
      n = w.dir * (v - edge) > 0 || (w.high !== undefined && v > w.high - (was ? w.back : 0));
      if (w.only && x.pumps[w.only - 1] !== 'full') n = false;
      st.on[w.n] = n;
    });
    var s = states(r, x, live); Object.keys(D.STATUS).forEach(function (n) { st.on[n] = !!s[D.STATUS[n]]; });
    st.rods = {}; Object.keys(x.rods).forEach(function (n) { st.rods[n] = live ? x.rods[n].height_in : 0; });
    return read(st);
  }
  function read(st) {
    var o = { gauges: Object.assign({}, st.gauge), rods_in: Object.assign({}, st.rods), alarms: {}, lit: [] };
    Object.keys(st.on).forEach(function (n) { o.alarms[n] = st.live && st.on[n]; if (o.alarms[n]) o.lit.push(+n); });
    o.lit.sort(function (a, b) { return a - b; });
    return o;
  }
  function fault(st, c, how) {
    var d = D.CHANNELS[c]; if (!d) return 'no such channel';
    if (how === false) delete st.faults[c];
    else if (how === 'stuck') st.faults[c] = { at: st.wire[c] };
    else if (how === 'high' || how === 'low') st.faults[c] = { at: d[how] };
    else if (typeof how === 'number' && isFinite(how)) st.faults[c] = { at: how };
    else if (how && (isFinite(how.add) || isFinite(how.drift))) st.faults[c] = { add: +how.add || 0, drift: +how.drift || 0 };
    else return 'how';
    return '';
  }
  RD.nss.instruments = { create: create, step: step, read: read, fault: fault, truth: truth, mixListed: mixListed };
})(typeof globalThis !== 'undefined' ? globalThis : this);
