/* nss_whole.js: the NS Savannah in one piece: core plant, steam plant, ship, electric plant with cooling water and air, and the
 * reactor auxiliaries, each its own module, joined here. NSS_ENGINE_SPEC 8, step 2. SI: MPa, C, kJ/kg, kg/s, kW, s.
 * It holds no physics. It carries what one part gives to the part that takes it, and keeps count of what is under way.
 *
 * ORDER IN A STEP, and what each part sees
 *   0 protection   the plant as the LAST step left it -> scram, cutouts, pumps let go
 *   1 services     header pressure, heats, loads and calls of the LAST step -> power, motors, cooling water, air
 *   2 core plant   motors of THIS step; feed and auxiliary flows made in the LAST; the opening the steam plant's demand asks for
 *   3 steam plant  the steam the boilers really gave in THIS step -> feed for the next, torque
 *   4 ship         torque of THIS step
 *   5 auxiliaries  primary and motors of THIS step -> flows for the next
 *   6 containment  what broke or was vented in THIS step -> its pressure behind a break, and isolation, for the next
 *   7 radiation    what left the primary in THIS step carries its activity along
 *   8 instruments  show THIS step
 *
 * NOTHING LOST BETWEEN THEM. What is made in one step and used in the next is handed over as kilograms (state.way), never as a rate,
 * so a change of step length loses nothing. Water leaving the primary is priced by the auxiliaries before the loop has priced
 * it; the difference (state.leg_kJ) is put into the next price. closure(state) adds up every part and every hand-over.
 *
 * ORDERS go to the part that owns the thing: order(state, part, id, value). What one part decides for another cannot be ordered:
 * TAKEN lists it. Losing power moves no switch (nss_electric.js). */
(function (root) {
  'use strict';
  var RD = root.RD || {}, N = RD.nss || {}, W = RD.pwr2 && RD.pwr2.water, P = N.plant, SV = N.services, S = N.steam, SH = N.ship, A = N.aux, PZ = N.pressurizer, RX = N.reactor, PR = N.protection, CT = N.containment, RA = N.radiation, IN = N.instruments, D = N.data && N.data.whole;
  if (!P || !SV || !S || !SH || !A || !PR || !CT || !RA || !IN || !D) throw new Error('nss_whole: load every nss module and nss_data_whole first');
  var PUMPS = ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'], SHUT = ['relief', 'relief_block', 'spray', 'blowdown'] /* isolation shuts these too [sourced] EOP 7; not the steam stops, not the feed */, BANKS = [['1'], ['2'], ['3'], ['4'], ['5A', '5B']], LOOPS = ['port', 'stbd'];
  var RATED = BANKS.map(function (b) { return b.reduce(function (s, x) { return s + N.data.services.HEATERS[x].kW; }, 0); });
  /* set here from another part's answer, so nobody may order them */
  var TAKEN = {
    core: ['pumps', 'heaters', 'steam_kgs', 'steam_valve', 'feed_kgs', 'feed_h', 'flows', 'spray_aux_kgs', 'spray_aux_h', 'quench_in_kgs', 'quench_in_h', 'line_break', 'line_back_mpa', 'line_after', 'header_break', 'feed_back_kgs', 'feed_back_h'],
    steam: ['circ_pump', 'condensate', 'port_feed', 'tg_kw', 'tg_run', 'tap_kgs', 'condensate_out_kgs', 'throttle_trip']
  };
  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }

  /* order(state, part, id, value): '' or why it was refused. part: core (nss_plant.js ORDERS), steam (nss_steam.js ORDERS),
   * services (switches, breakers, valves of water and air, heater_<bank>), aux (nss_aux.js), ship (brake, bell) */
  function order(st, part, id, v) {
    if (TAKEN[part] && TAKEN[part].indexOf(id) >= 0) return 'not by hand';
    if (part === 'services') {
      var i = PUMPS.indexOf(id), no = i < 0 || (v !== 'half' && v !== 'full') ? '' : PR.pumpRefused(st.prot, i, v, view(st));
      return no || SV.order(st.services, id, v);
    }
    if (part === 'protection') return PR.order(st.prot, id, v);
    if (part === 'containment') return CT.order(st.contain, id, v);
    if (part === 'radiation') return RA.order(st.rad, id, v);
    if (part === 'core' && id === 'breaks') {
      if (!Array.isArray(v) || v.some(function (b) { return !!b.outside !== !!v[0].outside; })) return 'position';      /* all inside containment or all outside: the loop tells one sum */
      st.breaks = P.clone(v); return '';
    }
    if (part === 'core' && SHUT.indexOf(id) >= 0) { st.valves[id] = P.clone(v); return ''; }
    if (part === 'aux') return A.order(st.aux, id, v);
    if (part === 'core') { if (!P.ORDERS.hasOwnProperty(id)) return 'no such order'; if (id === 'gates') { for (var l in v) { st.gates[l] = Object.assign({}, st.gates[l], v[l]); } return ''; } st.hand.core[id] = P.clone(v); return ''; }
    if (part === 'steam') { if (!S.ORDERS.hasOwnProperty(id)) return 'no such order'; st.hand.steam[id] = P.clone(v); return ''; }
    if (part === 'ship') { if (id !== 'brake' && id !== 'bell') return 'no such order'; st.hand.ship[id] = P.clone(v); return ''; }
    return 'no such part';
  }

  /* fault(state, part, id, value): services (sense:<sensor> too) and aux keep their own lists; leak: cw_kgs | air_receiver_kgs |
   * air_header_kgs, kg/s. '' or why it was refused */
  function fault(st, part, id, v) {
    if (part === 'services') return SV.fault(st.services, id, v) || '';
    if (part === 'aux') return A.fault(st.aux, id, v) || '';
    if (part === 'protection') return PR.fault(st.prot, id, v);
    if (part === 'containment') return CT.fault(st.contain, id, v);
    if (part === 'radiation') return RA.fault(st.rad, id, v);
    if (part === 'instrument') return IN.fault(st.ins, id, v);
    /* steam line broken: port | stbd, before its quick closing stop, inside containment or not, or (metered) after stop and flow nozzle, always outside; header, in the machinery space. in2 0 mends it */
    if (part === 'steam_line') { if (!D.LINE_IN2.hasOwnProperty(id) || !v || typeof v.in2 !== 'number' || !(v.in2 >= 0 && v.in2 <= D.LINE_IN2[id]) || (v.inside && v.metered)) return 'no such fault'; st.torn[id] = { in2: v.in2, inside: id !== 'header' && !!v.inside, metered: id !== 'header' && !!v.metered }; return ''; }
    /* primary pipe broken in the cold leg between reactor and gate valve, so no valve shuts it off; always in the containment. in2 0 mends it */
    if (part === 'primary_line') { if (id !== 'port' && id !== 'stbd' || !v || typeof v.in2 !== 'number' || !(v.in2 >= 0 && v.in2 <= D.PRIMARY_IN2) || v.inside === false) return 'no such fault'; if (v.in2 > 0 && st.breaks.some(function (b) { return b.outside; })) return 'a hole outside the containment stands'; st.breaks = st.breaks.filter(function (b) { return b.node !== id + '_cold_reactor'; }); if (v.in2 > 0) st.breaks.push({ node: id + '_cold_reactor', area_m2: v.in2 * 6.4516e-4, in2: v.in2 }); return ''; }
    /* a boiler's own feed line: before its stop valve, in the reactor compartment, or (inside) between the stop and the boiler, in the containment. in2 0 mends it */
    if (part === 'feed_line') { if (!st.feed_torn.hasOwnProperty(id) || !v || typeof v.in2 !== 'number' || !(v.in2 >= 0 && v.in2 <= D.FEED_LINE.in2) || !(v.inside === undefined || typeof v.inside === 'boolean')) return 'no such fault'; st.feed_torn[id] = { in2: v.in2, inside: !!v.inside }; return ''; }
    if (part === 'leak' && st.leaks.hasOwnProperty(id) && +v >= 0) { st.leaks[id] = +v; return ''; }
    return 'no such fault';
  }

  /* ---------------------------------------------------------------- one step */
  function speeds(el) { return PUMPS.map(function (id) { var m = el.motors[id]; return !m.running ? 'off' : m.speed < 0.75 ? 'half' : 'full'; }); }
  function shut(gates) { var o = {}; LOOPS.forEach(function (l) { o[l] = { hot: 'stop', cold: 'stop' }; }); return gates ? gates : o; }
  function legsSeen(st, R, dt) {
    var h = R.loop.h[N.data.aux.NODE.letdown], out = st.lastOut;                /* kg/s that left at that price in the last step */
    var fix = out > 0 ? clip(st.leg_kJ / (out * dt), -D.leg_fix_kJkg, D.leg_fix_kJkg) : 0;
    return { h: h - fix, fix: fix };
  }
  function auxDrivers(st, R, s, dt) {
    var x = legsSeen(st, R, dt);
    return Object.assign({ P_mpa: R.P_mpa, P_port_mpa: R.loop.loops[0].P, P_stbd_mpa: R.loop.loops[1].P, hot_h: x.h, services: s, primary_kg: R.loop.water_kg, sea_c: st.sea_c,
      feed: !!st.fed, condensate: s.electric.motors['COND-1'].running || s.electric.motors['COND-2'].running }, st.signals);
  }
  /* what protection is shown: truth, which it reads through its own channels */
  function view(st) {
    var R = P.read(st.core), L = R.loop.loops, C = N.data.steam.CONV, s = st.saw.services, w = st.saw.steam, rods = st.core.reactor ? st.core.reactor.rods : {}, ids = Object.keys(rods);
    return { power: (R.fission_mw || 0) / N.data.protection.FULL_MW, P_psig: R.P_mpa / C.psi - C.atm_psi, hot_f: L.map(function (l) { return fF(l.T_hot); }), loop_f: L.map(function (l) { return fF(l.T_boiler_out); }), core_f: fF(R.T_avg_c),
      flow_gpm: L.map(function (l) { return l.flow / W.rho_l(l.T_cold, l.P) / N.data.loop.CONV.gpm; }), oil_psig: st.saw.aux.rod_oil.pressure_mpa / C.psi - C.atm_psi, level_in: R.now.level_gauge_in, air: s.air.gauges,
      drum_psig: Math.min.apply(null, R.boilers.map(function (b) { return b.pressure_mpa; })) / C.psi - C.atm_psi, cond_psig: -w.condenser.vacuum_inHg * 0.4912, pumps: speeds(s.electric),
      gates: L.map(function (l) { return { hot: l.gate_hot, cold: l.gate_cold }; }), rods_drive: s.electric.rods.drive, rods_safety: s.electric.rods.f_bus, rods_bottomed: ids.every(function (r) { return rods[r].height_in < 0.01; }),
      dropped: st.rods.drop, fast_insert: st.rods.fast_insert };
  }
  function fF(c) { return c * 1.8 + 32; }
  /* the rods get the desk's order less what protection forbids. A rod goes in on its own stored oil: one without it stays */
  function rodOrder(st, g) {
    var o = Object.assign({}, st.rods), can = st.saw.aux.rod_oil.rods;
    if (g.no_withdrawal) ['group', 'rod'].forEach(function (k) { if (o[k]) { o[k] = Object.assign({}, o[k]); for (var id in o[k]) if (o[k][id] > 0) o[k][id] = 0; } });
    if (g.scram && !st.sent) { st.sent = Object.keys(can).filter(function (id) { return can[id].can_scram; }); }
    if (!g.scram) st.sent = null;
    if (st.sent) o.drop = st.sent.concat(Array.isArray(st.rods.drop) ? st.rods.drop : []);
    return o;
  }

  /* What the bus may take of each set, from what steam could make a step ago. Where that falls short of what the bus took, the
   * rest is owed: steam makes it good beside the load, or it comes off the next limits, so the bus never keeps what steam did not make */
  function owed(st, dt) {
    var on = st.saw.services.electric.tg.map(function (g) { return g.kW > 0; }), n = (on[0] ? 1 : 0) + (on[1] ? 1 : 0), q = st.base ? raw(st).tg_given_kJ - st.base.tg_given_kJ : 0;
    return on.map(function (y) { return y && q > 0 ? q / n / Math.max(dt, D.TG_LIMIT.owed_s) : 0; });
  }
  function busLimit(st, dt) {
    if (!st.steam.flow || st.steam.flow.tg1_can_kW === undefined) return undefined;
    var due = owed(st, dt); return st.saw.steam.tg.can_kW.map(function (c, k) { return Math.max(0, c - due[k]); });
  }

  /* A torn feed line. Water comes to the hole from the pumps and, while the way is open, back out of the drum: the check valve stands far behind, at the
   * engine room bulkhead (SA1 PDF p 276). The pressure at the hole is where what comes equals what leaves. The pumps' flow is that of the last step (kgs),
   * against the pressure its valve saw then (saw); for the balance it follows the pressure at the hole, or a small hole behind a shut stop would swing.
   * Nothing goes into the drum but what the pumps gave; air drawn in when the drum is under the pressure outside is not modelled.
   * Gives { P, back, h_back, into }: MPa, kg/s out of the drum, and on into the drum */
  function feedHole(st, k, b, kgs, h, Pout, Pp) {
    var t = st.feed_torn[LOOPS[k]], F = D.FEED_LINE, IN2 = 0.0254 * 0.0254, area = t.in2 * IN2, open = t.inside || !st.feed_stop || st.feed_stop[k], Pd = b.pressure_mpa, wet = clip((b.level_in - F.inlet_in) / F.band_in, 0, 1), hf = W.h_f(Pd), hb = hf + (1 - wet) * (W.h_g(Pd) - hf);
    var saw = st.steam.drum[k], pipe = F.in2 * IN2 * Math.sqrt(2e6 / F.loss), kOut = pipe * Math.sqrt(1 / (wet / W.rho_l_sat(W.T_sat(Pd)) + (1 - wet) / W.rho_v_sat(Pd))), kIn = pipe * Math.sqrt(W.rho_l_sat(W.T_from_h(h, Pd))), flux = RD.pwr2.break_.chokedFlux;
    function pumped(P) { return kgs > 0 && Pp > saw ? kgs * Math.sqrt(Math.max(0, Pp - P) / (Pp - saw)) : kgs; }
    function back(P, w) { return !open ? 0 : P < Pd ? kOut * Math.sqrt(Pd - P) : -Math.min(w, kIn * Math.sqrt(P - Pd)); }
    function out(P, w) { var x = Math.max(0, back(P, w)), s = w + x; return s > 0 ? area * flux((w * h + x * hb) / s, P, Pout, false) : 0; }
    var lo = Pout, hi = Math.max(Pd, Pout, Pp || 0) + 5, i, P, w, x; for (i = 0; i < 40; i++) { P = (lo + hi) / 2; w = pumped(P); if (out(P, w) >= w + back(P, w)) hi = P; else lo = P; }
    P = (lo + hi) / 2; x = back(P, kgs);
    return { P: P, back: Math.max(0, x), h_back: hb, into: Math.max(0, -x) };
  }
  /* step(state, dt, imposed_kW): dt 0.02 to 0.5 s. imposed: core heat with the reactor left still, for create(). Returns read(state) */
  function step(st, dt, imposed) {
    if (st.held) return read(st);
    var way = st.way, sg = st.signals, R0 = P.read(st.core), Ph = R0.header_mpa, a0 = st.saw.aux, i;

    /* 0 */
    if (st.hand.core.rods) { st.rods = st.hand.core.rods; delete st.hand.core.rods; }
    var g = PR.step(st.prot, dt, view(st)), rods = rodOrder(st, g), load = Object.assign({}, a0.load);
    sg.scram = g.scram; sg.start_dk = g.start_dk;
    for (i in g.pumps_off) { SV.order(st.services, PUMPS[i], 'off'); st.pump_trip[i] = g.pumps_off[i]; }
    if (g.heaters_cut) Object.keys(N.data.services.HEATERS).forEach(function (b) { load['heater_' + b] = 0; });
    if (g.throttle_shut) { st.hand.steam.throttle_ahead = 0; st.hand.steam.throttle_astern = 0; }      /* so that a reset opens nothing by itself */
    if (g.dump_shut) st.hand.steam.dump = 0;

    /* 1 */
    SV.advance(st.services, dt, { steam_mpa: Ph, heat_kW: Object.assign({ contain_1: st.contain.coils_kW[0], contain_2: st.contain.coils_kW[1] }, a0.heat_kW), calls: a0.calls, load: load, isolate: a0.isolate, scram: !!sg.scram, emergency_cooling: !!sg.start_dk, tg_exhaust_psig: st.saw.steam.aux_condensers.map(function (c) { return c.pressure_mpa / N.data.steam.CONV.psi - N.data.steam.CONV.atm_psi; }), tg_can_kW: busLimit(st, dt),
      take_home: st.services.el.take_home ? 1 : 0, sea_c: st.sea_c, cw_leak_kgs: st.leaks.cw_kgs, air_leak_receiver_kgs: st.leaks.air_receiver_kgs, air_leak_header_kgs: st.leaks.air_header_kgs });
    var s = SV.read(st.services), el = s.electric, m = el.motors, air = s.air.valves > 0.5;

    /* 2 */
    var drums = R0.boilers.map(function (b) { return b.pressure_mpa; }), holes = LOOPS.map(function (l, k) { return st.feed_torn[l].in2 > 0 ? feedHole(st, k, R0.boilers[k], way.feed_kg[k] / dt, way.feed_h, st.feed_torn[l].inside ? st.contain.P : 0.101325, st.saw.steam.feed.discharge_mpa) : null; });
    holes.forEach(function (z, k) { if (z) drums[k] = z.P; });      /* the feed valves see the hole, not the drum */
    var due = owed(st, dt), so = Object.assign({}, st.hand.steam, { circ_pump: m.MCP.running, condensate: [m['COND-1'].running, m['COND-2'].running], port_feed: m.PFP.running, throttle_trip: g.throttle_shut,
      tg_kw: el.tg.map(function (g, k) { return g.kW > 0 ? g.kW + due[k] : g.kW; }), tg_run: el.tg.map(function (g) { return g.running; }), tap_kgs: a0.from_deaerator_kgs, condensate_out_kgs: a0.makeup.backflush_kgs });
    st.hand.steam = {};
    var supply = { throttle: el.valves.throttle, guard: el.valves.throttle, aux_circ: m['ACP-1'].running || m['ACP-2'].running, air: air, dump: air, aux_boiler: Math.max(el.volts[0], el.volts[1]) > N.data.services.RELAY.under_V /* its fan and feed pump [estimate] */ };
    Object.assign(st.steam.orders, so); Object.assign(st.steam.supply, supply);      /* before the demand, which goes by them */
    var ask = S.demand(st.steam, Ph, st.header_h, { shaft_w: st.ship.w, boiler_mpa: drums });
    var o = Object.assign({}, st.hand.core, { rods: rods, external_cents: -a0.poison.holddown_pct / 100 / N.reactor.beta * 100, pumps: speeds(el), heaters: BANKS.map(function (b, k) { return sum(b.map(function (x) { return el.heaters_kW[x]; })) / RATED[k]; }),
      gates: el.valves.gate ? st.gates : shut(), steam_kgs: 0, steam_valve: ask.steam_valve, feed_kgs: way.feed_kg.map(function (x, k) { return holes[k] ? holes[k].into : x / dt; }), feed_h: way.feed_h, feed_back_kgs: holes.map(function (z) { return z ? z.back : 0; }), feed_back_h: holes.map(function (z) { return z ? z.h_back : 0; }),
      flows: way.flows.map(function (f) { return f.h === undefined ? { node: f.node, mdot: f.kg / dt } : { node: f.node, mdot: f.kg / dt, h: f.h }; }),
      spray_aux_kgs: way.spray_kg / dt, spray_aux_h: way.spray_h, quench_in_kgs: way.quench_kg / dt, quench_in_h: way.quench_h });
    st.hand.core = {};
    SHUT.forEach(function (k) { o[k] = a0.isolate || (!air && k !== 'relief_block') ? 0 : st.valves[k]; });      /* diaphragm valves shut without air: EOP 4, spec 12 */
    o.breaks = st.breaks.map(function (b) { return { node: b.node, area_m2: b.area_m2, P_mpa: b.outside ? b.P_mpa || 0.101325 : st.contain.P }; });
    var IN2 = 0.0254 * 0.0254, tn = st.torn; o.line_break = LOOPS.map(function (k) { return tn[k].in2 * IN2; }); o.line_back_mpa = LOOPS.map(function (k) { return tn[k].inside ? st.contain.P : 0.101325; }); o.line_after = LOOPS.map(function (k) { return tn[k].metered; }); o.header_break = tn.header.in2 * IN2;
    var l0 = { kg: st.core.ledger.steam_kg, kJ: st.core.ledger.steam_kJ, now: Object.assign({}, st.core.ledger, { start: null }) }, R = P.step(st.core, dt, o, imposed);
    if (R.held) { st.held = true; st.held_why = R.held_why; return read(st); }
    /* the loop's own price for what left it, against the price the auxiliaries paid */
    way.flows.forEach(function (f) { if (f.kg < 0) st.leg_kJ += f.kg * ((R0.loop.h[f.node] + R.loop.h[f.node]) / 2 - f.paid); });
    if (way.spray_kg > 0) st.leg_kJ -= way.spray_kg * (R.loop.h[PZ.AUX_NODE] - way.spray_paid);

    /* 3 */
    var kg = st.core.ledger.steam_kg - l0.kg, kJ = st.core.ledger.steam_kJ - l0.kJ, blow = R.now.boilers.map(function (b) { return b.blowdown_kgs; }), bk = sum(blow);
    /* the main mixes what comes in with what it holds, a fixed mass: water from one boiler reaches the users over seconds, not in one step */
    if (kg > 0) { var h0 = st.header_h; st.header_h = (D.MAIN_KG * h0 + kJ) / (D.MAIN_KG + kg); st.main_kJ += D.MAIN_KG * (st.header_h - h0); st.main_out_kJ += kg * st.header_h; }
    st.blow_kg += bk * dt;
    /* what the hole let out: the pumps' water that did not reach the drum, and what the drum gave */
    var spilt = holes.map(function (z, k) { var b = R.now.boilers[k], f = z ? way.feed_kg[k] - b.feed_kgs * dt : 0; st.feed_spilt_kg += f; st.feed_spilt_kJ += f * way.feed_h; return z ? { kg: f + b.back_kgs * dt, kJ: f * way.feed_h + b.back_kW * dt } : { kg: 0, kJ: 0 }; });
    st.feed_line = LOOPS.map(function (l, k) { return { metered_kgs: way.feed_kg[k] / dt, spilt_kgs: spilt[k].kg / dt }; });
    var bh = bk > 0 ? sum(blow.map(function (x, k) { return x * W.h_f(R.boilers[k].pressure_mpa); })) / bk : 0;
    var gone = Math.min(kg, R.now.header_torn_kgs * dt); st.torn_kg += gone;      /* the shared line's break takes its part of what the boilers gave */
    var w = S.step(st.steam, dt, { header_mpa: R.header_mpa, header_h: st.header_h, steam_kgs: (kg - gone) / dt, boiler_mpa: R.boilers.map(function (b, k) { return holes[k] ? holes[k].P : b.pressure_mpa; }), blowdown_kgs: bk, blowdown_h: bh,
      shaft_w: st.ship.w, ship_ms: st.ship.V, sea_c: st.sea_c, shaft_kJ: st.shaft_kJ });
    way.feed_kg = w.feed.kgs.map(function (x) { return x * dt; }); way.feed_h = w.feed.h;
    st.fed = (w.feed.pump_gpm || []).some(function (x) { return x > 0; }) || m.PFP.running;

    /* 4 */
    var y = SH.step(st.ship, dt, Object.assign({ T0_Nm: w.torque.T0_Nm, slope_Nms: w.torque.slope_Nms, take_home_kW: el.take_home_kW, brake: st.brake }, st.hand.ship.bell ? { bell: st.hand.ship.bell } : {}));
    if (st.hand.ship.brake !== undefined) st.brake = +st.hand.ship.brake || 0;
    st.hand.ship = {}; st.shaft_kJ = y.turbine_kJ;

    /* 5 */
    var d = auxDrivers(st, R, s, dt), a = A.step(st.aux, dt, d);
    way.flows = a.flows.map(function (f) { return f.mdot < 0 ? { node: f.node, kg: f.mdot * dt, paid: d.hot_h } : { node: f.node, kg: f.mdot * dt, h: f.h }; });
    way.spray_kg = a.spray_aux.kgs * dt; way.spray_h = a.spray_aux.h; way.spray_paid = d.hot_h;
    way.quench_kg = a.letdown.to_quench_kgs * dt; way.quench_h = a.letdown.to_quench_h; st.quench_sent_kg += way.quench_kg;
    st.lastOut = -sum(a.flows.map(function (f) { return Math.min(0, f.mdot); }));
    /* 6 */
    var l = st.core.ledger, ln = l0.now, out = st.breaks.length && st.breaks[0].outside;
    var sp = a.spill;
    var c = CT.step(st.contain, dt, { sources: [{ kg: sp.inside_kgs * dt, kJ: sp.inside_kgs * sp.inside_h * dt }, { kg: out ? 0 : l.break_kg - ln.break_kg, kJ: out ? 0 : l.break_kJ - ln.break_kJ }, { kg: l.vent_kg - ln.vent_kg, kJ: l.vent_kJ - ln.vent_kJ, air_kg: l.vent_air_kg - ln.vent_air_kg }].concat(LOOPS.map(function (k, j) { var b = R.now.boilers[j], x = st.torn[k].inside ? dt : 0; return { kg: b.torn_kgs * x, kJ: b.torn_kW * x }; }), LOOPS.map(function (k, j) { return st.feed_torn[k].inside ? spilt[j] : { kg: 0, kJ: 0 }; })),
      primary_c: R.T_avg_c, coils: [s.coolers.contain_1, s.coolers.contain_2], fans: [m['CC-P1'].running, m['CC-P2'].running], dk_coil: a.emergency_cooling.containment_coil_kgs > 0, sea_c: st.sea_c });
    sg.isolate = c.isolate;
    /* 7: no leak into boilers or cooling water exists yet (failures); radiation is ready for both */
    var ra = RA.step(st.rad, dt, { power_mw: R.now.fission_mw, primary_kg: R.loop.water_kg, letdown_kgs: a.letdown.flow_kgs, to_air_kg: (out ? 0 : l.break_kg - ln.break_kg) + l.vent_kg - ln.vent_kg + sp.primary_kgs * dt, out_kg: out ? l.break_kg - ln.break_kg : 0,
      steam_kgs: kg / dt, air_m3: CT.V_m3, purge_cfm: c.purge === 'off' ? 0 : N.data.containment.purge_cfm });
    st.bus_kJ += sum(el.tg.map(function (g) { return Math.max(0, g.kW); })) * dt;
    st.t += dt; st.saw = { radiation: ra, containment: c, services: s, steam: w, ship: y, aux: a };
    return shown(st, dt);
  }
  /* 8. Pumps by their switches: one that has tripped should be running */
  function shown(st, dt) {
    var r = read(st), m = r.services.electric.motors;
    r.instruments = st.saw.instruments = IN.step(st.ins, dt, r, { quench: st.core.pz.quench, rods: st.core.reactor.rods, pumps: PUMPS.map(function (id) { return m[id].sw; }), surge_c: r.core.loop.T[PZ.SURGE_NODE], fast_insert: st.rods.fast_insert });
    return r;
  }

  /* ---------------------------------------------------------------- books */
  /* each part's own, and what is handed over; all near 0 but `leg_kJ` and what is on its way */
  function raw(st) {
    var c = P.closure(st.core), w = S.closure(st.steam), a = A.read(st.aux).books, l = st.core.ledger, q = st.steam.ledger, way = st.way;
    return { core_kJ: c.energy_kJ, core_kg: c.primary_kg, boilers_kg: c.boiler_kg, steam_kJ: w.kJ, steam_kg: w.kg, aux_kJ: a.kJ, aux_kg: a.kg, contain_kg: CT.closure(st.contain).kg, contain_kJ: CT.closure(st.contain).kJ, rad_uci: RA.closure(st.rad).uci, ship_J: SH.read(st.ship).closure_J,
      /* boilers' books against the steam plant's */
      steam_given_kg: l.steam_kg - st.torn_kg - q.steam_kg, blow_given_kg: st.blow_kg - q.blow_kg, shaft_given_kJ: q.shaft_kJ - st.steam.last_shaft_kJ + st.shaft_kJ - st.ship.ledger.turbine_J / 1000, feed_given_kg: q.feed_kg - l.feed_kg - st.feed_spilt_kg - sum(way.feed_kg), feed_given_kJ: q.feed_kJ - l.feed_kJ - st.feed_spilt_kJ - sum(way.feed_kg) * way.feed_h,
      /* what the bus carried against what steam made, and the letdown relief's water against the quench tank's own count */
      steam_given_kJ: l.steam_kJ - st.main_kJ - st.main_out_kJ,
      tg_given_kJ: st.bus_kJ - q.tg_kJ * N.data.steam.TG.gen_eff, quench_given_kg: st.quench_sent_kg - l.quench_in_kg - way.quench_kg };
  }
  function closure(st) { var n = raw(st), o = {}; for (var k in n) o[k] = n[k] - st.base[k]; return o; }

  function read(st) {
    var R = P.read(st.core), s = st.saw;
    return { t: st.t, sea_c: st.sea_c, held: st.held, held_why: st.held_why, core: R, services: s.services, steam: s.steam, ship: s.ship, aux: s.aux, containment: s.containment, radiation: s.radiation, instruments: s.instruments, leg_kJ: st.leg_kJ, protection: st.prot.out, pump_trip: st.pump_trip, torn: st.torn, feed_line: st.feed_line };
  }

  /* ---------------------------------------------------------------- create: a plant that stands still */
  /* What the watch does by hand until the plant stands still. Only here: afterwards every valve stands where it was left */
  function hands(st, r, dt, line) {
    var w = r.steam, b = r.core.boilers, n = r.core.now, so = st.steam.orders, PSI = N.data.steam.CONV.psi, atm = N.data.steam.CONV.atm_psi, G = D.HANDS;
    function gauge(p) { return p / PSI - atm; }
    function set(id, x) { order(st, 'steam', id, clip(x, 0, 1)); }
    order(st, 'steam', 'feed_valve', [0, 1].map(function (k) {
      if (line.feed === 'none') return 0;
      var want = n.boilers[k].steam_kgs + n.boilers[k].blowdown_kgs + G.level_s * (st.water[k] - b[k].water_kg);
      return clip(so.feed_valve[k] + G.feed * dt * (want - w.feed.kgs[k]) / G.feed_kgs, 0, 1);
    }));
    set('makeup', (st.da_kg - w.deaerator.kg) / G.da_kg);
    set('exhaust_surplus', so.exhaust_surplus + G.slow * dt * (gauge(w.heater3_mpa || 0.1) - G.heater3_psig));
    set('da_dump', so.da_dump + G.slow * dt * (gauge(w.deaerator.pressure_mpa) - G.da_high_psig));
    set('da_steam', so.da_steam + G.slow * dt * (G.da_low_psig - gauge(w.deaerator.pressure_mpa)));
  }
  /* create(options): lineup: a name in nss_data_whole.js LINEUPS or an object like one; sea_c (12); settle_s */
  function create(o) {
    o = o || {};
    var L = typeof o.lineup === 'object' ? o.lineup : D.LINEUPS[o.lineup || 'in_port']; if (!L) throw new Error('nss_whole: no lineup ' + o.lineup);
    var sea = o.sea_c === undefined ? D.sea_c : o.sea_c, T = L.tavg_f, dt = 0.5, i, half = L.switches['PS-P1'] === 'half', mw = L.power_mw;
    var core = P.create({ power_mw: mw, pumps: PUMPS.map(function (id) { return L.switches[id]; }), tavg_f: T, rods: L.rods, P_mpa: L.P_psig === undefined ? undefined : N.data.loop.psig(L.P_psig), level_in: L.level_in, history: L.history, water_kg: L.boiler_lb === undefined ? undefined : L.boiler_lb * 0.45359237 });
    var sv = SV.create({ sources: L.sources, switches: L.switches, sea_c: sea }), s;
    for (i = 0; i < 50; i++) s = SV.step(sv, 0.1, { steam_mpa: P.read(core).header_mpa, sea_c: sea });
    var R = P.read(core), letdown = N.data.aux.NODE.letdown;
    var st = { t: 0, held: false, held_why: null, lineup: typeof o.lineup === 'object' ? 'own' : o.lineup || 'in_port', sea_c: sea, core: core, services: sv, steam: S.create({ sea_c: sea, orders: L.steam, da_c: L.da_c }), ship: SH.create({ rpm: L.rpm, knots: L.knots, bell: L.bell }),
      aux: null, torn: mended(), torn_kg: 0, feed_torn: whole(), feed_stop: [true, true], feed_line: null, feed_spilt_kg: 0, feed_spilt_kJ: 0, main_kJ: 0, main_out_kJ: 0, hand: { core: {}, steam: {}, ship: {} }, gates: L.gates || {}, brake: L.rpm ? 0 : 1, signals: {}, breaks: [], contain: CT.create(L.contain), rad: RA.create(), ins: IN.create(), valves: {}, leaks: { cw_kgs: 0, air_receiver_kgs: 0, air_header_kgs: 0 }, header_h: W.h_g(R.header_mpa), shaft_kJ: 0, bus_kJ: 0, quench_sent_kg: 0, blow_kg: 0, leg_kJ: 0, lastOut: 0, fed: L.feed !== 'none',
      way: { feed_kg: core.orders.feed_kgs.map(function (x) { return x * dt; }), feed_h: core.orders.feed_h, flows: [], spray_kg: 0, spray_h: 0, spray_paid: 0, quench_kg: 0, quench_h: 0 }, saw: null, base: null, prot: PR.create({ mode: L.mode }), rods: {}, sent: null, pump_trip: {}, water: null, da_kg: 0, level_in: core.now.level_in };
    st.aux = A.create(Object.assign({ P_mpa: R.P_mpa, hot_h: R.loop.h[letdown], services: s, drivers: {} }, L.aux));
    st.da_kg = st.steam.da.kg; st.water = R.boilers.map(function (b) { return b.water_kg; });
    SHUT.forEach(function (k) { st.valves[k] = P.clone(core.orders[k]); });
    st.saw = { containment: CT.read(st.contain), services: s, steam: S.read(st.steam), ship: SH.read(st.ship), aux: A.read(st.aux) };
    BANKS.forEach(function (b, k) { b.forEach(function (x) { SV.order(sv, 'heater_' + x, core.orders.heaters[k]); }); });
    var kW = mw * 1000, r = read(st), n = (o.settle_s || D.settle_s) / dt;
    for (i = 0; i < n; i++) {
      hands(st, r, dt, L);
      if (i % 20 === 0 && i > 60) A.setFor(st.aux, auxDrivers(st, r.core, r.services, dt), { seal_dp_psi: 60, makeup_gpm: clip((r.aux.makeup.main_kgs - r.aux.net_kgs) / A.SI.kgs_per_gpm + (n - i > D.HANDS.still_s / dt ? D.HANDS.makeup_gpm_in * (st.level_in - r.core.level_in) : 0), 0, D.HANDS.makeup_most_gpm) });      /* at the end only what balances */
      /* core heat that holds the average temperature; what the steam plant draws decides it */
      kW = Math.max(0, kW + D.HANDS.heat * dt * (P.read(st.core).T_avg_c - tC(T)) * -1 - D.HANDS.heat_rate * (r.core.T_avg_c - (st.was || r.core.T_avg_c))); st.was = r.core.T_avg_c;
      r = step(st, dt, kW); if (r.held) throw new Error('nss_whole.create: would not settle: ' + r.held_why);
    }
    delete st.was;
    var saw = P.coreSees(st.core), on = L.power_mw > 0; st.core.reactor = RX.create({ power_mw: on ? kW / 1000 : 0, rods: L.rods || P.RODS, drivers: saw, history: L.history });
    if (on) RX.setCritical(st.core.reactor, saw);
    st.core.now.fission_mw = st.core.now.thermal_mw = on ? kW / 1000 : 0;
    var end = st.saw.services, air = { primary_c: r.core.T_avg_c, coils: [end.coolers.contain_1, end.coolers.contain_2], fans: [end.electric.motors['CC-P1'].running, end.electric.motors['CC-P2'].running] };
    st.contain = CT.create(Object.assign({}, L.contain, { temp_f: CT.restAt(air) })); st.saw.containment = CT.step(st.contain, 0.02, air);      /* so that the coils' heat is known */
    st.rad = RA.create({ power_mw: on ? kW / 1000 : 0, history: on ? null : L.history, primary_kg: r.core.loop.water_kg }); st.saw.radiation = RA.read(st.rad);
    st.ins = IN.create(); shown(st, 0);
    if (st.prot.out.scram !== !!L.scram) throw new Error('nss_whole.create: scram ' + (st.prot.out.first || 'missing'));
    st.settled_mw = kW / 1000; st.t = 0; st.leg_kJ = 0; st.base = {}; st.base = raw(st);
    return st;
  }
  function whole() { return { port: { in2: 0, inside: false }, stbd: { in2: 0, inside: false } }; }
  function mended() { return { port: { in2: 0, inside: false, metered: false }, stbd: { in2: 0, inside: false, metered: false }, header: { in2: 0, inside: false, metered: false } }; }
  function tC(f) { return (f - 32) / 1.8; }

  /* a save from before a field was there gets it, at rest; its new books start from here (HR: old saves migrate). Takes the ship or a desk with her in it */
  function restore(text) {
    var d = P.restore(text), st = d && !d.services && d.ship ? d.ship : d, l, k, n; if (!st || !st.services || !st.core || !st.way) return d;
    if (!st.services.seized) st.services.seized = {};
    if (!st.torn) { st.torn = mended(); st.torn_kg = 0; }
    /* a gauge she did not have shows the bottom of its scale until the next step */
    [st.ins && st.ins.gauge, st.saw && st.saw.instruments && st.saw.instruments.gauges].forEach(function (g) { if (g) Object.keys(N.data.instruments.CHANNELS).forEach(function (c) { if (g[c] === undefined) g[c] = N.data.instruments.CHANNELS[c].low; }); });
    if (!st.feed_torn) { st.feed_torn = whole(); st.feed_stop = d !== st && d.stop ? d.stop.slice() : [true, true]; st.feed_line = null; st.feed_spilt_kg = 0; st.feed_spilt_kJ = 0; }
    ['bus_kJ', 'quench_sent_kg', 'main_kJ', 'main_out_kJ'].forEach(function (f) { if (typeof st[f] !== 'number') { st[f] = 0; l = true; } });
    if (!(st.way.quench_kg >= 0)) { st.way.quench_kg = 0; st.way.quench_h = 0; l = true; }
    if (st.core.ledger.quench_in_kg === undefined) { st.core.ledger.quench_in_kg = 0; l = true; }
    if (l && st.base) { n = raw(st); for (k in n) if (/_given_/.test(k) && /^(tg|quench|steam_given_kJ)/.test(k)) st.base[k] = n[k]; }
    return d;
  }
  RD.nss.whole = { create: create, step: step, read: read, order: order, fault: fault, closure: closure, save: P.save, restore: restore, clone: P.clone, TAKEN: TAKEN };
})(typeof globalThis !== 'undefined' ? globalThis : this);
