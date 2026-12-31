/* nss_plant.js: the NS Savannah's core plant, step 1: reactor, loops, boilers and pressurizer joined. NSS_ENGINE_SPEC 8, 12.
 * SI inside: MPa, C, kJ/kg, kg/s, kW, s. Boiler and loop 0 is port, 1 starboard. Everything is by hand (HR2): this file
 * takes orders and keeps books. It holds no physics but the seams and the two gauge lags.
 *
 * ORDER IN A STEP, and what each part sees
 *   1 reactor       pass temperatures, voids and pressure of the LAST step -> heat to passes 2 and 3
 *   2 boilers       tube cells and loop flow of the LAST step, orders of this one -> heat taken from each cell
 *   3 loops         both heats of THIS step, the pressurizer as it now stands -> flows, temperatures, pressure, surge
 *   4 pressurizer   pressure and surge of THIS step
 *   5 gauges
 * WHY: heat follows temperatures that move over seconds (a tube cell is swept in 0.22 s, fuel lags 5.7 s), so a lag of one
 * step there is small. Pressure and surge do not: a loop makes 107 psi per F (4.6), so 3 and 4 are solved as one, by the seat.
 * The spec's order (8) puts flows before kinetics; here the loop solves flow and heat balance together, so it comes after.
 *
 * NOTHING LOST AT THE SEAMS. A lag moves heat in time, never in amount: the kJ the reactor gave and the kJ the boilers took
 * are the very numbers the loop is handed. The rest crosses so:
 *   surge     the loop prices it; the pressurizer takes that price (surge_kJ)
 *   spray     owed in kg, taken from the cold leg next step at the enthalpy the pressurizer was given (state.owed)
 *   dry core  heat a dry pass refuses goes back into that pass's fuel
 *   owed heat heat of a surge that empties the surge line: handed to the loop next step (surge_owed_kJ), and only that way
 * state.ledger books what crosses the plant's edge; books(state) is what is inside. seam_kJ and seam_kg are what the loop
 * booked and nobody sent: they have to stay near 0, and are NOT forgiven in the closure.
 *
 * The state is one plain data object (typed arrays inside): no functions between steps. An order stands until changed. */
(function (root) {
  'use strict';
  var RD = root.RD || {}, N = RD.nss || {}, W = RD.pwr2 && RD.pwr2.water, VT = RD.pwr2 && RD.pwr2.vtable;
  var RX = N.reactor, LP = N.loop, BL = N.boiler, PZ = N.pressurizer;
  if (!W || !VT || !RX || !LP || !BL || !PZ) throw new Error('nss_plant: load pwr2 water and vtable and the four nss modules first');
  var DR = N.data.reactor, DL = N.data.loop, DB = N.data.boiler, C = DL.CONV, F2C = DL.F2C, C2F = DL.C2F;
  var RHO = VT.rho_from_h, TFH = VT.T_from_h, LOOPS = LP.LOOPS, NT = DL.CELLS.tubes;

  var LAG = { thermometer_s: 20, flow_s: 1.6 };      /* 12 step 1: 20 s [spec 12]; 1.6 s on the pressure difference [estimate] 4.4 */
  /* 5.7 feed line, F at MW: 325 and 340 measured, 345 [derived], 270 at base load and straight between [estimate] */
  var FEED = [[12.5, 270], [69.5, 325], [75.7, 340], [80, 345]];
  var SPLIT = DR.fuel.power_split.value;
  /* kJ per F held in each pass's fuel: the reactor's own lump, time constant over rise (nss_reactor.js, step) */
  var FUEL_C = DR.fuel.fuel_split.value.map(function (s) { return 1000 * DR.fuel.tau_s.value * s / DR.fuel.rise_f_per_mw.value; });
  var RODS = { A: 25.5, B: 0, C: 12, D: 58, E: 50, X: 0 };        /* 5.3 [derived]: hot critical by SOP 1104 */
  var ON = ['full', 'full', 'full', 'full'];

  /* numbers of the method: see step() */
  var PIECE = { broken_s: 0.05, least_s: 0.002, line_share: 0.5 };

  function clip(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sum(a) { return a.reduce(function (x, y) { return x + y; }, 0); }
  function feedTemp_c(mw) {
    if (mw <= FEED[0][0]) return F2C(FEED[0][1]);
    for (var i = 1; i < FEED.length - 1 && mw > FEED[i][0]; i++);
    var a = FEED[i - 1], b = FEED[i];
    return F2C(a[1] + (b[1] - a[1]) * (Math.min(mw, b[0]) - a[0]) / (b[0] - a[0]));
  }
  function feedH(mw) { return W.h_l(feedTemp_c(mw), 5); }          /* feed line at about 5 MPa; 1 MPa moves it 0.3 kJ/kg */
  function voidPct(h, P) {
    if (!(W.quality(h, P) > 0)) return 0;
    var l = RHO(W.h_f(P), P), g = RHO(W.h_g(P), P);
    return 100 * clip((l - RHO(h, P)) / (l - g), 0, 1);
  }
  function coreSees(L, P) {
    function pass(p) { return { in_c: p.T_in, out_c: p.T_out, void_pct: (voidPct(p.h_in, P) + voidPct(p.h_out, P)) / 2 }; }
    return { pass2: pass(L.pass2), pass3: pass(L.pass3), pressure_mpa: P };
  }
  function pumpHeat(speed) { return DL.PUMP.heat_kW_each * sum(speed.map(function (s) { return s * s * s; })); }
  function tubeCells(L, k) { var a = []; for (var i = 1; i <= NT; i++) a.push(L.T[LOOPS[k] + '_tube_' + i]); return a; }

  /* ---------------------------------------------------------------- what is inside: mass kg, energy kJ */
  function books(st) {
    var L = LP.read(st.loop), pz = st.pz, o = st.owed, B = BL.read(st.boiler), m = L.water_kg;
    var fuel = !st.reactor ? 0 : FUEL_C[0] * st.reactor.fuel_f[0] + FUEL_C[1] * st.reactor.fuel_f[1];
    var boil = sum(st.boiler.boilers.map(function (b, i) { return b.U_kJ + B.boilers[i].steel_kJ; }));
    return {
      primary_kg: m + pz.m_pzr - o.spray_kg - o.aux_kg, boiler_kg: sum(st.boiler.boilers.map(function (b) { return b.M_kg; })),
      loop_kJ: L.energy_kJ, pressurizer_kJ: PZ.energy(pz), boilers_kJ: boil, fuel_kJ: fuel, owed_kJ: o.surge_kJ - o.spray_kJ,     /* on its way between the two */
      energy_kJ: L.energy_kJ + PZ.energy(pz) + boil + fuel + o.surge_kJ - o.spray_kJ
    };
  }
  var LEDGER = ['core_kJ', 'pump_kJ', 'feed_kJ', 'steam_kJ', 'drain_kJ', 'heater_kJ', 'loss_kJ', 'relief_kJ', 'other_kJ', 'seam_kJ',
    'boiler_kJ', 'feed_kg', 'steam_kg', 'drain_kg', 'relief_kg', 'other_kg', 'seam_kg', 'surge_owed_kJ', 'kept_kJ', 'tube_kept_kJ',
    'break_kg', 'break_kJ', 'vent_kg', 'vent_kJ', 'vent_air_kg', 'quench_in_kg'];      /* parts of the above that end in containment; the vent is the quench tank's */
  function newLedger(st) { var l = {}; LEDGER.forEach(function (k) { l[k] = 0; }); l.start = books(st); return l; }
  /* what the books miss: inside now, less inside at the start, less all that crossed the edge. Both should be 0 */
  function closure(st) {
    var l = st.ledger, b = books(st), a = l.start;
    return {
      energy_kJ: b.energy_kJ - a.energy_kJ - (l.core_kJ + l.pump_kJ + l.feed_kJ + l.heater_kJ + l.other_kJ - l.steam_kJ - l.drain_kJ - l.loss_kJ - l.relief_kJ),
      primary_kg: b.primary_kg - a.primary_kg - l.other_kg + l.relief_kg,
      boiler_kg: b.boiler_kg - a.boiler_kg - l.feed_kg + l.steam_kg + l.drain_kg,
      inside: b
    };
  }

  /* ---------------------------------------------------------------- one step */
  /* A tube cell may not be carried past the boiler's own temperature within a step. Water never comes near that; a cell with
   * a pound of steam in it does, after a break. shown: the cell
   * temperatures the boiler was given. Returns the ones to give it instead, or null if all is well. A first look only: what the
   * cells cannot take after all, the loop hands back (tube_kept_kJ). */
  function tooMuch(st, L, B, dt, shown) {
    var out = null;
    B.boilers.forEach(function (b, k) {
      var P = L.loops[k].P, Ts = b.T_sat_c, hs = Ts < W.T_sat(P) ? W.h_l(Ts, P) : W.h_v(Ts, P), w = Math.abs(L.loops[k].flow) * dt, hin = L.h[LOOPS[k] + '_hot_loop'];
      for (var i = 0; i < NT; i++) {
        var n = st.loop.sys.nodes[NODE[LOOPS[k] + '_tube_' + (i + 1)]], s = b.Q_cells_kW[i] > 0 ? 1 : -1,
          can = Math.max(0, s * (n.V * RHO(n.h, P) * (n.h - hs) + w * (hin - hs))), q = Math.abs(b.Q_cells_kW[i]) * dt;     /* signed: an inlet past the boiler is no room */
        if (q > can) { out = out || clone(shown); out[k][i] = Ts + (shown[k][i] - Ts) * 0.9 * can / q; }
        hin = n.h;
      }
    });
    return out;
  }
  var NODE = {}; LP.NODES.forEach(function (n, i) { NODE[n.id] = i; });

  function gauge(y, was, now, dt, tau) { return y + ((was + now) / 2 - y) * (1 - Math.exp(-dt / tau)); }
  function legs(L) { var a = []; L.loops.forEach(function (x) { a.push(x.T_hot, x.T_cold); }); return a; }
  function heads(L) { return L.loops.map(function (x) { var f = 2 * x.flow / LP.RATED_KGS; return Math.max(0, f * f * (f > 0 ? 1 : 0)); }); }

  /* step(state, dt, orders): advances by exactly dt, 0.02 to 0.5 s, and returns read(state).
   * A step is one piece, except when water rushes through the surge line: a piece then moves half the line's own water, or
   * the loop would be paid for pressurizer water at the price of line water. Any break: pieces of 0.05 s at most, since a
   * tube cell of steam holds heat for less than that. imposed: kW of core heat with the reactor left still, for create(). */
  function step(st, dt, orders, imposed) {
    if (!(dt > 0 && dt <= 0.5)) throw new Error('nss_plant: dt must be over 0 and at most 0.5 s');
    for (var key in orders || {}) { if (orders[key] === undefined) continue; if (!(key in ORDERS)) throw new Error('nss_plant: no order ' + key); st.orders[key] = clone(orders[key]); }
    if (st.held) return read(st);
    var left = dt, sum1 = null, broken = st.orders.breaks.length > 0;
    if (broken && !st.broken) st.now = Object.assign({}, st.now, { surge_kgs: Infinity });      /* a new break: no rate to go by yet */
    st.broken = broken;
    while (left > 1e-9 && !st.held) {
      var h = Math.min(broken ? PIECE.broken_s : dt, Math.max(PIECE.least_s, PIECE.line_share * st.pz.m_line / Math.abs(st.now && st.now.surge_kgs || 0)));
      h = h >= left ? left : left < 2 * h ? left / 2 : h;
      var safe = broken || (st.orders.flows.length > 0) ? clone(st) : null;
      piece(st, h, imposed);
      if (st.held && safe) { var why = st.held_why; Object.assign(st, safe, { held: true, held_why: why }); break; }   /* stops on its last good state */
      left -= h;
      if (h < dt) sum1 = add(sum1, st.now, h);
    }
    if (sum1 && sum1.s > 0) { mean(sum1); st.now = sum1.now; }
    return read(st);
  }
  /* pieces of one step reported as one: rates by time, extremes as extremes */
  var MOST = { peak_mw: 1, up_max_mpa: 1, debt_max: 1 };
  function add(a, now, h) {
    a = a || { s: 0, now: null };
    var n = clone(now), was = a.now;
    ['surge_kgs', 'heater_kW', 'loss_kW', 'spray_kgs', 'relief_kgs', 'break_kgs', 'header_torn_kgs'].forEach(function (k) { n[k] = n[k] * h + (was ? was[k] : 0); });
    n.core_kW = n.core_kW.map(function (x, i) { return x * h + (was ? was.core_kW[i] : 0); });
    n.boilers.forEach(function (b, i) { for (var k in b) if (k === 'cells_kW') b[k] = b[k].map(function (x, j) { return x * h + (was ? was.boilers[i][k][j] : 0); }); else if (k !== 'dryness') b[k] = b[k] * h + (was ? was.boilers[i][k] : 0); });
    if (was) { for (var k in MOST) n[k] = Math.max(n[k], was[k]); n.down_max_mpa = Math.min(n.down_max_mpa, was.down_max_mpa); n.subSteps += was.subSteps; }
    a.now = n; a.s += h; return a;
  }
  function mean(a) {
    var n = a.now, s = a.s;
    ['surge_kgs', 'heater_kW', 'loss_kW', 'spray_kgs', 'relief_kgs', 'break_kgs', 'header_torn_kgs'].forEach(function (k) { n[k] /= s; });
    n.core_kW = n.core_kW.map(function (x) { return x / s; });
    n.boilers.forEach(function (b) { for (var k in b) if (k === 'cells_kW') b[k] = b[k].map(function (x) { return x / s; }); else if (k !== 'dryness') b[k] /= s; });
  }
  function piece(st, dt, imposed) {
    var o = st.orders, l = st.ledger, L0 = LP.read(st.loop), P0 = L0.P, k, prim;

    /* 1 */
    var core = null, heat;
    if (imposed === undefined) {
      var fuel0 = st.reactor.fuel_f.slice(), dr = coreSees(L0, P0);
      dr.rods = o.rods; dr.external_cents = o.external_cents;
      core = RX.step(st.reactor, dt, dr); heat = core.heat_kw;
      l.core_kJ += sum(heat) * dt + sum(FUEL_C.map(function (c, i) { return c * (st.reactor.fuel_f[i] - fuel0[i]); }));
    } else { heat = SPLIT.map(function (s) { return s * imposed; }); l.core_kJ += imposed * dt; }

    /* 2 */
    function boil(cells) {
      prim = [0, 1].map(function (i) { return { flow_kgs: L0.loops[i].flow, cells_c: cells[i] }; });
      return BL.step(st.boiler, dt, { primary: prim, feed_kgs: o.feed_kgs, feed_h: o.feed_h, steam_kgs: o.steam_kgs, steam_valve: o.steam_valve, stop_open: o.stop_open, blowdown: o.blowdown, line_break: o.line_break, line_back_mpa: o.line_back_mpa, line_after: o.line_after, header_break: o.header_break, feed_back_kgs: o.feed_back_kgs, feed_back_h: o.feed_back_h }); 
    }
    var kept = L0.vessel_flow > 0.2 * LP.RATED_KGS && !(W.quality(L0.h.port_tube_1, L0.loops[0].P) > 0 || W.quality(L0.h.stbd_tube_1, L0.loops[1].P) > 0) ? null : clone(st.boiler);
    var shown = [tubeCells(L0, 0), tubeCells(L0, 1)], B = boil(shown);
    for (k = 0; kept && k < 6; k++) {
      var eased = tooMuch(st, L0, B, dt, shown);
      if (!eased) break;
      st.boiler = clone(kept); shown = eased; B = boil(shown);
    }

    /* 3 */
    var ow = st.owed, e0 = st.loop.ledger.energy_kJ, m0 = st.loop.ledger.mass_kg, flows = (o.flows || []).slice();
    if (ow.spray_kg) flows.push({ node: PZ.SPRAY_NODE, mdot: -ow.spray_kg / dt });
    if (ow.aux_kg) flows.push({ node: PZ.AUX_NODE, mdot: -ow.aux_kg / dt });
    st.loop.sys.extraMass = PZ.seat(st.pz);
    var R = LP.step(st.loop, dt, { pumps: o.pumps, gates: o.gates, Q_core_pass2_kW: heat[0], Q_core_pass3_kW: heat[1], T_fuel_c: imposed === undefined ? st.reactor.fuel_f.map(DL.F2C) : undefined,
      Q_boiler_kW: B.boilers.map(function (b) { return b.Q_cells_kW; }), T_boiler_c: B.boilers.map(function (b) { return b.T_sat_c; }), flows: flows, breaks: o.breaks, surge_h: st.pz.h_line, surge_owed_kJ: ow.surge_kJ, vessel_kg: ow.vessel_kg });
    st.loop.sys.extraMass = null;
    if (R.held) { st.held = true; st.held_why = R.held_why; finish(); return; }
    var stay = R.tube_kept_kJ.map(sum);
    if (stay[0] || stay[1]) {
      BL.giveBack(st.boiler, stay);
      B.boilers.forEach(function (b, i) { b.Q_cells_kW = b.Q_cells_kW.map(function (x, j) { return x + R.tube_kept_kJ[i][j] / dt; }); b.Q_kW += stay[i] / dt; });
      l.tube_kept_kJ += Math.abs(stay[0]) + Math.abs(stay[1]);
    }
    var back = [R.pass2.kept_kJ, R.pass3.kept_kJ];
    if (imposed === undefined) for (k = 0; k < 2; k++) st.reactor.fuel_f[k] += back[k] / FUEL_C[k];

    var Qb = sum(B.boilers.map(function (b) { return b.Q_kW; })) * dt;
    /* ordered flows, each at its own kg and price; what leaves is priced at its node's enthalpy, mean of the step's two ends */
    var inKg = 0, inKJ = 0;
    o.flows.forEach(function (x) { var kg = x.mdot * dt; inKg += kg; inKJ += kg * (x.h === undefined || kg < 0 ? (L0.h[x.node] + R.h[x.node]) / 2 : x.h); });
    var rest = st.loop.ledger.energy_kJ - e0 + R.surge_kJ - (sum(heat) * dt - sum(back) + R.pump_kJ - Qb - ow.spray_kJ + ow.surge_kJ - R.break_kJ + inKJ);
    var restM = st.loop.ledger.mass_kg - m0 + ow.spray_kg + ow.aux_kg - inKg;
    l.other_kJ += inKJ - R.break_kJ; l.seam_kJ += rest;
    l.other_kg += inKg - R.break_kg; l.seam_kg += restM + R.break_kg;
    l.break_kg += R.break_kg; l.break_kJ += R.break_kJ;
    l.pump_kJ += R.pump_kJ; l.boiler_kJ += Qb; l.kept_kJ += sum(back);

    /* 4 */
    var hc = R.h[PZ.SPRAY_NODE], Z = PZ.step(st.pz, dt, { P: R.P, h_hot: R.h[PZ.SURGE_NODE], h_cold: hc, surge_kJ: R.surge_kJ, flow_frac: R.flow_frac,
      heaters: o.heaters, spray: o.spray, spray_aux_kgs: o.spray_aux_kgs, spray_aux_h: o.spray_aux_h, relief: o.relief, relief_block: o.relief_block, quench_in_kgs: o.quench_in_kgs, quench_in_h: o.quench_in_h });
    /* emergency cooling: its cooler takes the difference between the leg and spray_aux_h, outside this plant's edge */
    var haux = R.h[PZ.AUX_NODE], cooler = Z.spray_aux_kg > 0 ? Z.spray_aux_kg * (haux - o.spray_aux_h) : 0;
    st.owed = { spray_kg: Z.spray_kg, aux_kg: Z.spray_aux_kg, spray_kJ: Z.spray_kg * hc + Z.spray_aux_kg * haux, vessel_kg: Z.external_kg, surge_kJ: Z.surge_misfit_kJ };
    l.quench_in_kg += Math.max(0, o.quench_in_kgs) * dt; var vt = Z.to_containment; l.vent_kg += vt.kgs * dt; l.vent_kJ += vt.kgs * vt.h * dt; l.vent_air_kg += vt.air_kgs * dt;
    l.surge_owed_kJ += Math.abs(st.owed.surge_kJ);
    l.heater_kJ += Z.heater_kW * dt; l.loss_kJ += Z.loss_kW * dt + cooler; l.relief_kJ += Z.relief_kgs * Z.relief_h * dt; l.relief_kg += Z.relief_kgs * dt;
    for (k = 0; k < 2; k++) {
      var b = B.boilers[k], hf = Array.isArray(o.feed_h) ? o.feed_h[k] : o.feed_h;
      l.feed_kg += b.feed_kgs * dt; l.feed_kJ += b.feed_kgs * hf * dt; l.steam_kg += b.steam_kgs * dt; l.steam_kJ += b.steam_kW * dt;
      l.drain_kg += (b.blowdown_kgs + b.safety_kgs + b.torn_kgs + b.back_kgs) * dt; l.drain_kJ += b.other_loss_kW * dt;
    }
    finish();

    function finish() {
      st.t += dt;
      /* 5: a first order lag, fed the mean of the step's two ends, so its lag does not depend on dt */
      if (!st.held) {
        var a = legs(L0), z = legs(R), p = heads(L0), q = heads(R), g = st.gauges;
        g.legs_c = g.legs_c.map(function (y, i) { return gauge(y, a[i], z[i], dt, LAG.thermometer_s); });
        g.dp = g.dp.map(function (y, i) { return gauge(y, p[i], q[i], dt, LAG.flow_s); });
      }
      st.now = {                                     /* rates of this step, for read() */
        fission_mw: core ? core.fission_mw : 0, thermal_mw: core ? core.thermal_mw : 0, peak_mw: core ? core.peak_mw : 0, core_kW: heat,
        rho_cents: core ? core.rho_cents : null, startup_rate_dpm: core ? core.startup_rate_dpm : 0,
        boilers: B.boilers.map(function (b) { return { Q_kW: b.Q_kW, cells_kW: b.Q_cells_kW, steam_kgs: b.steam_kgs, feed_kgs: b.feed_kgs, blowdown_kgs: b.blowdown_kgs, safety_kgs: b.safety_kgs, torn_kgs: b.torn_kgs, torn_kW: b.torn_kW, back_kgs: b.back_kgs, back_kW: b.back_kW, dryness: b.steam_dryness }; }),
        surge_kgs: R.surge_kgs, heater_kW: Z ? Z.heater_kW : 0, heater_wetted: Z ? Z.heater_wetted : 0, loss_kW: Z ? Z.loss_kW : 0, spray_kgs: Z ? Z.spray_kgs : 0,
        relief_kgs: Z ? Z.relief_kgs : 0, break_kgs: R.break_kgs, header_torn_kgs: B.header_torn_kgs || 0, up_max_mpa: R.up_max_mpa, down_max_mpa: R.down_max_mpa, subSteps: R.subSteps,
        vessel_gap_kg: R.vessel_gap_kg, debt_max: R.debt_max, level_in: Z ? Z.level_in : 0, level_gauge_in: Z ? Z.level_gauge_in : 0, water_solid: Z ? Z.water_solid : false
      };
    }
  }

  /* ---------------------------------------------------------------- orders. feed, stops, blowdown: one number or [port, stbd] */
  var ORDERS = {
    pumps: ON,                     /* P1, P2 port, P3, P4 stbd: off | half | full */
    gates: {},                     /* { port: { hot, cold }, stbd }: open | shut | stop | 0..1 */
    rods: {},                      /* nss_reactor.js step: group, rod, speed_in_min, drop, fast_insert */
    external_cents: 0,             /* for studies that bring their own coefficient */
    heaters: [0, 0, 0, 0, 0], spray: 0, spray_aux_kgs: 0, spray_aux_h: 0, quench_in_kgs: 0, quench_in_h: 0,      /* quench_in: the letdown line's relief, into the quench tank */
    relief: 0, relief_block: 1,    /* PR-3V position; PR-2V open */
    steam_kgs: 0, steam_valve: 0,  /* imposed flow, and a valve opening: both may act (5.7) */
    stop_open: [1, 1], feed_kgs: [0, 0], feed_h: 700, blowdown: 0,
    line_break: [0, 0], line_back_mpa: [0.101325, 0.101325], line_after: [false, false], header_break: 0, feed_back_kgs: [0, 0], feed_back_h: [0, 0],      /* m2: a steam line torn before a boiler's stop or right after it, or the shared one */
    breaks: [], flows: []          /* as nss_loop.js takes them */
  };

  /* ---------------------------------------------------------------- truth and gauges */
  var CIRC = LP.NODES.map(function (n) { return n.id !== 'dead'; });
  function read(st) {
    var L = LP.read(st.loop), B = BL.read(st.boiler), n = st.now || {}, all = 0, va = 0, cir = 0, vc = 0, g = st.gauges;
    LP.NODES.forEach(function (x, i) { all += x.V * L.T[x.id]; va += x.V; if (CIRC[i]) { cir += x.V * L.T[x.id]; vc += x.V; } });
    return {
      t: st.t, held: st.held, held_why: st.held_why, P_mpa: L.P, flow_frac: L.flow_frac,
      T_in_c: L.T.shield_1, T_out_c: L.T.upper_plenum, T_avg_c: (L.T.shield_1 + L.T.upper_plenum) / 2,   /* vessel in and out */
      T_water_c: all / va,                           /* mean of all primary water: what pressurizer level tells (11.3) */
      T_flowing_c: cir / vc,                         /* the same without the dead volume */
      fission_mw: n.fission_mw, thermal_mw: n.thermal_mw, now: n,
      steam_kgs: n.boilers ? n.boilers[0].steam_kgs + n.boilers[1].steam_kgs : 0, header_mpa: B.header_mpa, boilers: B.boilers,
      level_in: n.level_in, loop: L,
      gauges: { hot_c: [g.legs_c[0], g.legs_c[2]], cold_c: [g.legs_c[1], g.legs_c[3]], flow_pct: g.dp.map(function (x) { return 100 * Math.sqrt(x); }) },
      flow_pct: heads(L).map(function (x) { return 100 * Math.sqrt(x); })      /* the truth: nss_instruments.js has a lag of its own */
    };
  }

  /* ---------------------------------------------------------------- save and restore, exact */
  function clone(x) {
    if (x instanceof Float64Array) return x.slice();
    if (Array.isArray(x)) return x.map(clone);
    if (x && typeof x === 'object') { var o = {}; for (var k in x) o[k] = clone(x[k]); return o; }
    if (typeof x === 'function') throw new Error('nss_plant: a function in the state');
    return x;
  }
  /* text form: JSON has no typed arrays, no Infinity, no undefined and no minus zero */
  function save(st) {
    return JSON.stringify(st, function (k, v) {
      if (v instanceof Float64Array) return { f64: Array.from(v, num) };
      return typeof v === 'number' ? num(v) : v === undefined ? { num: 'undefined' } : v;
    });
    function num(v) { return isFinite(v) && !(v === 0 && 1 / v < 0) ? v : { num: v === 0 ? '-0' : String(v) }; }
  }
  function restore(text) {
    var bad = { NaN: NaN, Infinity: Infinity, '-Infinity': -Infinity, '-0': -0 };
    function back(v) {
      if (Array.isArray(v)) return v.map(back);
      if (v && typeof v === 'object') {
        if (v.f64) return Float64Array.from(v.f64, back);
        if (typeof v.num === 'string') return bad[v.num];
        var o = {}; for (var k in v) o[k] = back(v[k]); return o;
      }
      return v;
    }
    return back(JSON.parse(text));
  }

  /* ---------------------------------------------------------------- create: a plant that stands still */
  /* The valve opening that passes `kgs` at header pressure Ph; nss_boiler.js valveFlow turned round. */
  function openingFor(kgs, Ph) {
    var S = DB.STEAM, Pr = DB.psig(S.valve_ref_psig), b = S.back_psia * DB.CONV.psi;
    return kgs / (2 * BL.SI.W_rated) * Math.sqrt(Pr * W.rho_v_sat(Pr) / (Ph * W.rho_v_sat(Ph) * (1 - Math.pow(b / Ph, 2))));
  }
  function blank(o, P, loop, pz, boiler, reactor) {
    var st = { t: 0, held: false, held_why: null, broken: false, orders: clone(ORDERS), reactor: reactor, loop: loop, pz: pz, boiler: boiler,
      owed: { spray_kg: 0, aux_kg: 0, spray_kJ: 0, vessel_kg: 0, surge_kJ: 0 }, gauges: null, now: null, ledger: null, steady: null };
    st.loop.sys.extraMass = null;
    ['pumps', 'gates', 'stop_open', 'blowdown', 'external_cents', 'steam_valve'].forEach(function (k) { if (o[k] !== undefined) st.orders[k] = clone(o[k]); });
    settleGauges(st); st.ledger = newLedger(st);
    return st;
  }
  function settleGauges(st) { var L = LP.read(st.loop); st.gauges = { legs_c: legs(L), dp: heads(L) }; }

  /* options: power_mw (80), tavg_f (508, vessel in and out), pumps, gates, rods { A: in, ... }, feed_h (kJ/kg; the 5.7 line),
   *   blowdown, stop_open, demand 'flow' | 'valve': what holds the steam flow afterwards; steel 'counted' | 'k_total' | 'none';
   *   P_mpa, level_in: pressurizer; water_kg per boiler (the 8,500 lb of 5.6); settle_s (300); history, drop_curve,
   *   external_cents: for the reactor.
   * HOW: core heat is held, steam is set to carry it off with a pull toward tavg, feed equals steam. Twice, the second time
   * with all steel at its own water's temperature. Then the reactor is made critical there: one constant moves, the clean
   * core excess, and state.steady.off_fit_cents says how far from its 85 F fit. */
  function create(o) {
    o = o || {};
    var mw = o.power_mw === undefined ? 80 : o.power_mw, Q = mw * 1000, pumps = o.pumps || ON, T = F2C(o.tavg_f === undefined ? DL.RATED.T_avg_F : o.tavg_f);
    var P = o.P_mpa === undefined ? DL.psig(DL.RATED.P_psig) : o.P_mpa, hF = o.feed_h === undefined ? feedH(mw) : o.feed_h;
    var water = o.water_kg === undefined ? DB.WATER.program_lb * C.lb : o.water_kg, st, h, q, L, B, i, turn, secs = o.settle_s || 300;

    function build(Pdrum, ws) {
      var pz = PZ.create({ P_mpa: P, level_in: o.level_in, T_hot_c: L ? L.T[PZ.SURGE_NODE] : T });
      var loop = LP.create({ P_mpa: P, T_avg_c: T, pumps: pumps, gates: o.gates, Q_core_pass2_kW: SPLIT[0] * Q, Q_core_pass3_kW: SPLIT[1] * Q,
        steel: o.steel, h: h, extraMass: PZ.seat(pz), surge_node: PZ.SURGE_NODE });
      if (q) loop.q.set(q);
      return blank(o, P, loop, pz, BL.create({ pressure_mpa: Pdrum, water_kg: water, steam_kgs: ws, stop_open: o.stop_open }), null);
    }
    var first = LP.read(LP.create({ P_mpa: P, T_avg_c: T, pumps: pumps, gates: o.gates, Q_core_pass2_kW: SPLIT[0] * Q, Q_core_pass3_kW: SPLIT[1] * Q, steel: 'none' }));
    var live = first.loops.map(function (x) { return x.flow > 0.02 * LP.RATED_KGS; }), nLive = live[0] + live[1], heatAll = Q + pumpHeat(pumps.map(function (s) { return DL.PUMP.speed[s]; }));
    if (!nLive) throw new Error('nss_plant.create: a plant with no pump running does not stand still');
    var shares = first.loops.map(function (x, j) { return live[j] ? x.flow / (live[0] * first.loops[0].flow + live[1] * first.loops[1].flow) : 0; });
    var Pd = Math.min.apply(null, [0, 1].filter(function (j) { return live[j]; }).map(function (j) { return BL.pressureForHeat({ flow_kgs: first.loops[j].flow, in_c: first.T.upper_plenum }, shares[j] * heatAll); }));
    /* an idle boiler sits at the temperature of the cold leg water its loop's check valves let back */
    var idle = W.P_sat(first.T.shield_1);
    st = build(live.map(function (y) { return y ? Pd : idle; }), shares.map(function (s) { return s * heatAll / (W.h_g(Pd) - hF); }));

    for (turn = 0; turn < 2; turn++) {
      for (i = 0; i < secs * 2; i++) {
        var r = read(st), b = r.boilers, Ps = r.header_mpa, blow = r.now.boilers ? r.now.boilers.map(function (x) { return x.blowdown_kgs; }) : [0, 0];
        /* 2,000 kW per C: the primary's water and near steel, 118 MJ/C, come home in a minute */
        var w = (heatAll + 2000 * (r.T_avg_c - T) - sum(blow) * (W.h_f(Ps) - hF)) / (W.h_g(Ps) - hF);
        var now = r.now.boilers ? r.now.boilers.map(function (x) { return x.steam_kgs; }) : shares.map(function (s) { return s * w; });
        /* feed is what left, and a tenth of what is missing per second */
        var feed = now.map(function (x, j) { return Math.max(0, x + blow[j] + 0.1 * (water - b[j].water_kg)); });
        r = step(st, 0.5, { steam_kgs: Math.max(0, w), steam_valve: 0, feed_kgs: feed, feed_h: hF, heaters: [0, 0, 0, 0, 0] }, Q);
        if (r.held) throw new Error('nss_plant.create: the plant would not settle: ' + r.held_why);
      }
      L = LP.read(st.loop); B = r; h = {};
      for (var id in L.h) h[id] = L.h[id];
      h.dead = h.upper_plenum; q = st.loop.q.slice();
      if (turn === 0) { st = build(B.boilers.map(function (x) { return x.pressure_mpa; }), now); secs = Math.min(secs, 120); }
    }
    /* the pressurizer starts fresh: its own start is a still one, and settling has pushed water in and out of it */
    var bo = st.boiler, last = r; L = LP.read(st.loop);
    st = build(1, 0); st.boiler = bo;
    var saw = coreSees(LP.read(st.loop), P); saw.external_cents = o.external_cents;
    st.reactor = RX.create({ power_mw: mw, rods: o.rods || RODS, drivers: saw, drop_curve: o.drop_curve, history: o.history });
    var crit = RX.setCritical(st.reactor, saw);
    var out = last.now.boilers.map(function (x) { return x.steam_kgs + x.blowdown_kgs; }), kgs = last.steam_kgs, Z = PZ.step(clone(st.pz), 0.02, { P: P });
    st.orders.feed_h = hF; st.orders.feed_kgs = out;
    st.orders.steam_kgs = o.demand === 'valve' ? 0 : kgs; st.orders.steam_valve = o.demand === 'valve' ? openingFor(kgs, last.header_mpa) : 0;
    /* heater bank 1 carries the vessel's loss */
    st.orders.heaters = [Z.loss_kW / PZ.BANK_KW[0] / wettedAt(st.pz, P), 0, 0, 0, 0];
    st.steady = { clean_excess_cents: crit.clean_excess_cents, off_fit_cents: crit.off_fit_cents, steam_kgs: kgs, header_mpa: last.header_mpa, drift_c: last.T_avg_c - T };
    settleGauges(st); st.ledger = newLedger(st);
    st.now = clone(last.now); st.now.fission_mw = mw; st.now.thermal_mw = mw; st.now.level_in = Z.level_in; st.now.level_gauge_in = Z.level_gauge_in;
    return st;
  }
  function wettedAt(pz, P) { return PZ.step(clone(pz), 0.02, { P: P, heaters: [1, 0, 0, 0, 0] }).heater_wetted; }

  RD.nss.plant = {
    create: create, step: step, read: read, save: save, restore: restore, clone: clone,
    coreSees: function (st) { var L = LP.read(st.loop); return coreSees(L, L.P); },     /* what the reactor will be shown next */
    books: books, closure: closure,
    openingFor: openingFor, feedH: feedH, feedTemp_c: feedTemp_c, ORDERS: ORDERS, LAG: LAG, RODS: RODS
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
