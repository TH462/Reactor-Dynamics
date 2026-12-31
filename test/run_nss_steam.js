/* run_nss_steam.js: gate for the NS Savannah's steam plant, feed plant, shaft and ship (engines/nss/nss_steam.js, nss_ship.js), engine
 * step 2. NSS_ENGINE_SPEC 5.7, 5.8, 11.0, 11.4. Alone: main steam is imposed, by the trial's drum pressures or by a load line, except in
 * the last group, which joins it to the boiler module.
 *
 * LIMITS follow 11.0: panel gauge 1 % of scale (vacuum 30 in, feed and deaerator 500 F, rpm 120), steam flow 3 %, spec 11.4 for the
 * ship. The ship's numbers are retyped here, not read from the engine's data. FIT: used to build the engine. TEST: kept back. STUDY: a
 * design calculation. MISS: a declared miss, pinned at its value; red if that value moves either way.
 * SAID PLAINLY: the limits are rules set beforehand, but the numbers of the two measured runs were on screen while the fits were made.
 * Books are checked after every step of every ride.
 * After the clean run every fault in FAULTS is put into the source in turn. Each must turn a check red, and every check must be turned
 * red by some fault.   Run: node test/run_nss_steam.js        (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
require(path.join(ENG, 'pwr2', 'pwr2_water.js')); require(path.join(ENG, 'pwr2', 'pwr2_vtable.js'));
var W = globalThis.RD.pwr2.water, SRC = {};
[['data', 'nss_data_steam'], ['steam', 'nss_steam'], ['ship', 'nss_ship'], ['bdata', 'nss_data_boiler'], ['boiler', 'nss_boiler']].forEach(function (f) {
  SRC[f[0]] = fs.readFileSync(path.join(ENG, 'nss', f[1] + '.js'), 'utf8').replace(/\r\n/g, '\n');
});
function load(src) {
  var rt = { RD: { pwr2: globalThis.RD.pwr2 } }, tail = "(typeof globalThis !== 'undefined' ? globalThis : this)";
  ['bdata', 'boiler', 'data', 'steam', 'ship'].forEach(function (k) { new Function('ROOT', src[k].split(tail).join('(ROOT)'))(rt); });
  return rt.RD.nss;
}
var LB = 0.45359237 / 3600, PSI = 6.894757e-3, KN = 0.5144444, FT = 0.3048, HP = 745.6999, RPM = Math.PI / 30;
function C(f) { return (f - 32) / 1.8; } function F(c) { return c * 1.8 + 32; } function G(p) { return (p + 14.696) * PSI; }
function copy(x) { return JSON.parse(JSON.stringify(x)); }

function suite(N, say) {
  var S = N.steam, P = N.ship, rec = [], worst = { kg: 0, kJ: 0, J: 0 };
  function f(v) { return typeof v !== 'number' ? String(v) : Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(2); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + +want.toFixed(3) + ' +-' + +tol.toPrecision(3) + ' ' + (unit || '') + ')'); }
  function miss(id, text, v, want, tol, pinned, pin, unit) {
    ck(id, 'MISS  ' + text, Math.abs(v - want) > tol && Math.abs(v - pinned) <= pin, f(v) + ' (' + want + ' +-' + +tol.toPrecision(3) + ' ' + unit + '; pinned at ' + pinned + ' +-' + pin + ')');
  }
  function note(t) { if (say) console.log('  report     ' + t); }
  function head(t) { if (say) console.log('\n' + t); }
  function see(r, s) { worst.kg = Math.max(worst.kg, Math.abs(r.closure.kg)); worst.kJ = Math.max(worst.kJ, Math.abs(r.closure.kJ)); if (s) worst.J = Math.max(worst.J, Math.abs(s.closure_J)); if (!isFinite(r.closure.kg + r.closure.kJ)) worst.kg = Infinity; }
  /* the main steam line the plant sees when the boilers are not here: 731 psia at no load, 490 at 257,900 lb/hr, straight */
  function line(lbhr) { return PSI * Math.max(150, 731 - 241 * lbhr / 257900); }

  /* A steady run at fixed shaft and ship speed. A man trims feed and makeup, and the throttle if o.hold(r) (-1..1) is given */
  function steady(o) {
    var st = S.create({ sea_c: C(o.sea), da_c: C(o.da || 268), orders: Object.assign({ throttle_ahead: 0, tg_run: [true, true], tg_kw: [o.kw / 2, o.kw / 2], condensate: [true, true],
      main_feed: [true, false], feed_valve: [0.5, 0.5] }, o.orders) });
    var r = null, dt = 0.5, m0 = st.da.kg, blow = (o.blow || 0) * LB, total = o.guess || 2e5, w = (o.rpm || 0) * RPM;
    for (var i = 0; i < (o.T || 800) / dt; i++) {
      var Ph = o.drum ? G(o.drum - 15) : line(total), hh = W.h_g(Ph) - (o.wet || 0) * W.h_fg(Ph), Pd = o.drum ? G(o.drum) : Ph + 15 * PSI, ord = {};
      if (r) {
        var need = (r.flows.total_kgs + blow - 0) / 2;
        ord.feed_valve = [0, 1].map(function (k) { return Math.max(0, Math.min(1, st.orders.feed_valve[k] + 0.02 * dt * (need - r.feed.kgs[k]) / need)); });
        ord.makeup = Math.max(0, Math.min(1, (m0 - st.da.kg) / 300));
        if (o.dump) ord.dump = Math.max(0, Math.min(1, st.orders.dump + 0.01 * dt * o.dump(r)));
        if (o.hold) ord.throttle_ahead = Math.max(0, Math.min(1, st.orders.throttle_ahead + 0.03 * dt * o.hold(r, st)));
      }
      r = S.step(st, dt, { header_mpa: Ph, header_h: hh, boiler_mpa: [Pd, Pd], blowdown_kgs: blow, blowdown_h: W.h_f(Pd), shaft_w: w, ship_ms: (o.kn || 0) * KN, sea_c: C(o.sea), orders: ord });
      total = r.flows.total_kgs / LB; see(r);
      /* heat out of the boilers, MW; the reactor's is 0.8 more: purification 1.2, losses 0.2, less 0.6 from the pumps [sourced] ST 62, record 12.2 */
      r.Q = (r.flows.total_kgs * (hh - r.feed.h) + blow * (W.h_f(Pd) - r.feed.h)) / 1000; r.MW = r.Q + 0.8;
      r.shp = ((r.torque.T0_Nm - r.torque.slope_Nms * w) * w - 190 * HP * Math.pow((o.rpm || 0) / 110, 2)) / HP;
    }
    r.lb = total; r.st = st; return r;
  }
  /* A ride of plant and ship together on the load line. script(t, ship) gives the orders */
  function ride(o) {
    var st = o.st || S.create({ sea_c: 12, orders: Object.assign({ tg_run: [true, true], tg_kw: [1000, 1000], condensate: [true, true], main_feed: [true, false], feed_valve: [0.4, 0.4], circ_pump: true }, o.orders) });
    var sh = o.sh || P.create({ rpm: o.rpm, knots: o.kn }), s = P.read(sh), r = null, e = { at: {} }, total = o.guess || 2.5e5, kJ, dt = o.dt || 0.25, inp;
    for (var i = 1; i <= Math.round(o.T / dt); i++) {
      var Ph = line(total), x0 = s, t = i * dt; inp = Object.assign({ header_mpa: Ph, header_h: W.h_g(Ph), shaft_w: sh.w, ship_ms: sh.V, sea_c: 12, shaft_kJ: kJ, orders: o.script ? o.script(t - dt, s) : {} }, o.also);
      r = S.step(st, dt, inp); s = P.step(sh, dt, Object.assign({ T0_Nm: r.torque.T0_Nm, slope_Nms: r.torque.slope_Nms }, o.ship ? o.ship(t - dt, s) : {}));
      kJ = s.turbine_kJ; total = r.flows.total_kgs / LB; see(r, s);
      e.both = Math.max(e.both || 0, Math.min(r.valves.ahead, r.valves.astern));
      if (!e.stop && x0.rpm * s.rpm < 0) e.stop = t;
      if (!e.dead && x0.knots * s.knots < 0) { e.dead = t; e.ft = Math.abs(s.distance_m / FT); }
      if (o.full && !e.full && s.rpm / o.full >= 0.99) e.full = t;
      if (o.marks && o.marks.indexOf(t) >= 0) e.at[t] = { rpm: s.rpm, knots: s.knots };
      if (o.vac) e.vac = Math.min(e.vac || 99, t > o.vac ? r.condenser.vacuum_inHg : 99);
    }
    e.r = r; e.s = s; e.st = st; e.sh = sh; return e;
  }
  /* the ship alone at a fixed shaft speed */
  function atRpm(n) {
    var lo = 0, hi = 16 * (n < 0 ? -1 : 1), m, i;
    for (i = 0; i < 50; i++) { m = (lo + hi) / 2; if (Math.abs(P.propThrust(n * RPM, m)) * Math.sign(P.propThrust(n * RPM, m) * n) > Math.abs(P.resistance(m))) lo = m; else hi = m; }
    return { kn: m / KN, shp: P.propTorque(n * RPM, m) * n * RPM / HP };
  }
  var v, r, e, i;

  /* ------------------------------------------------------------------------------------------- the two measured runs */
  head('Sea trial, 24 April 1962 (Sea Trials PDF pp 151 to 155): throttle wide open, 22 and 27 nozzles');
  var n = steady({ sea: 53.7, kw: 2008, kn: 21.8, rpm: 108, drum: 505, blow: 2400, wet: 4348 / 257900, orders: { throttle_ahead: 1, evaporator: 15864 / 9760 } });
  var x = steady({ sea: 51, kw: 1975, kn: 22.3, rpm: 112.1, drum: 479.8, blow: 2600, wet: 6923 / 289857, da: 271, orders: { throttle_ahead: 1, nozzles: 27, main_feed: [true, true], bleed: 0.4, evaporator: 17016 / 9760 } });
  near('V3a', 'FIT  shaft power, normal run', n.shp, 20236, 405, 'shp'); near('V3b', 'FIT  reactor power, normal run', n.MW, 69.5, 1.39, 'MW');
  near('V3c', 'FIT  shaft power, maximum run', x.shp, 22318, 446, 'shp'); near('V3d', 'FIT  reactor power, maximum run', x.MW, 75.7, 1.51, 'MW');
  near('H1a', 'total steam, normal run, flow meter', n.lb, 257900, 7737, 'lb/hr'); near('H1b', 'total steam, maximum run', x.lb, 289857, 8696, 'lb/hr');
  near('H2a', 'steam to the main turbine, normal run', n.flows.main_turbine_kgs / LB, 196289, 5889, 'lb/hr'); near('H2b', 'same, maximum run', x.flows.main_turbine_kgs / LB, 215480, 6464, 'lb/hr');
  near('H3a', 'FIT  feed pump steam, one pump', n.flows.feed_pump_kgs / LB, 21000, 630, 'lb/hr'); near('H3b', 'FIT  feed pump steam, two pumps', x.flows.feed_pump_kgs / LB, 30937, 928, 'lb/hr');
  near('H4', 'FIT  generator steam', (n.flows.tg1_kgs + n.flows.tg2_kgs) / LB, 29900, 897, 'lb/hr');
  near('H5a', 'FIT  vacuum, normal run', n.condenser.vacuum_inHg, 29.0, 0.3, 'in Hg'); near('H5b', 'vacuum, maximum run', x.condenser.vacuum_inHg, 28.93, 0.3, 'in Hg');
  near('H6a', 'FIT  sea water leaving, normal run', F(n.condenser.sea_out_c), 70.8, 2, 'F'); miss('H6b', 'sea water leaving, maximum run', F(x.condenser.sea_out_c), 67.9, 2, DECL.H6b[0], DECL.H6b[1], 'F');
  near('H7a', 'FIT  condensate after the first heater, normal run', F(n.heater1_out_c), 191.3, 5, 'F'); near('H7b', 'same, maximum run', F(x.heater1_out_c), 201, 5, 'F');
  near('H8a', 'deaerator, normal run', F(n.deaerator.temp_c), 265.8, 5, 'F'); near('H8b', 'FIT  deaerator, maximum run', F(x.deaerator.temp_c), 270, 5, 'F');
  near('H9a', 'feed to the boilers, normal run', F(n.feed.temp_c), 325, 5, 'F'); near('H9b', 'FIT  feed to the boilers, maximum run', F(x.feed.temp_c), 340, 5, 'F');
  near('H10a', 'FIT  crossover pressure, normal run', n.turbine.crossover_mpa / PSI, 45.9, 2, 'psia'); near('H10b', 'crossover pressure, maximum run', x.turbine.crossover_mpa / PSI, 52.7, 2, 'psia');
  near('H11a', 'FIT  first stage pressure, normal run', n.turbine.first_stage_mpa / PSI, 284.7, 5, 'psia'); near('H11b', 'first stage pressure, maximum run', x.turbine.first_stage_mpa / PSI, 314.7, 5, 'psia');
  near('H12', 'FIT  feed pump discharge, normal run', n.feed.discharge_mpa / PSI - 14.7, 650, 10, 'psig');

  /* ------------------------------------------------------------------------------------------- design and 80 MW */
  head('Heat balances: the shipyard\'s at 20,000 shp and 64 MW (SA1 Figure 6, a design), and 80 MW');
  r = steady({ sea: 75, kw: 2168.7, kn: 20.25, rpm: 107, drum: 470.3, blow: 2400, orders: { throttle_ahead: 1, nozzles: 27, hotel_kgs: 705 * LB, throttle_ahead: 0.6, exhaust_dump: 0, bleed: 1 }, hold: function (q) { return (20040 - q.shp) / 20040 * 2; } });
  miss('D1', 'STUDY  heat from the boilers at 20,040 shp', r.Q, 64.03, 1.92, DECL.D1[0], DECL.D1[1], 'MW');
  miss('D2', 'STUDY  steam', r.lb, 245923, 7378, DECL.D2[0], DECL.D2[1], 'lb/hr');
  miss('D3', 'STUDY  vacuum with 75 F sea', r.condenser.vacuum_inHg, 28.41, 0.3, DECL.D3[0], DECL.D3[1], 'in Hg');
  miss('D4', 'STUDY  feed', F(r.feed.temp_c), 348, 5, DECL.D4[0], DECL.D4[1], 'F');
  r = steady({ sea: 60, kw: 2000, kn: 22.3, rpm: 112, drum: 466, blow: 3000, orders: { throttle_ahead: 1, nozzles: 27, main_feed: [true, true], bleed: 0.4, dump: 0.1 }, dump: function (q) { return (80 - q.MW) / 80; } });
  var top = r.flows.main_turbine_kgs / LB, dump = r.flows.dump_kgs / LB;
  miss('E1', '80 MW, turbine wide open and the dump making it up: total steam', r.lb, 307400, 3074, DECL.E1[0], DECL.E1[1], 'lb/hr'); near('E2', 'the dump could hold 80 MW', r.MW, 80, 0.4, 'MW');
  miss('E3', '80 MW: feed', F(r.feed.temp_c), 345, 5, DECL.E3[0], DECL.E3[1], 'F');
  note('at 80 MW the turbine swallows ' + top.toFixed(0) + ' lb/hr and gives ' + r.shp.toFixed(0) + ' shp; the dump takes ' + dump.toFixed(0));

  /* ------------------------------------------------------------------------------------------- part load */
  head('Part load');
  r = steady({ sea: 55, kw: 2000, kn: 16.5, rpm: 76, guess: 1.6e5, da: 255, orders: { throttle_ahead: 0.35 }, hold: function (q) { return (45 - q.MW) / 45 * 2; } });
  near('L1', 'TEST  feed enthalpy at 45 MW (section 13: 285 good to 15)', r.feed.h / 2.326, 285, 15, 'Btu/lb'); var part = r;
  note('at 45 MW: ' + r.shp.toFixed(0) + ' shp at 76 rpm, feed ' + F(r.feed.temp_c).toFixed(0) + ' F, deaerator ' + F(r.deaerator.temp_c).toFixed(0) + ' F');
  r = steady({ sea: 55, kw: 2000, kn: 0, rpm: 0, guess: 5e4, da: 269, orders: { circ_pump: true, da_steam: 0.2, feed_valve: [0.1, 0.1] } });
  miss('L2', 'TEST  base load, shaft stopped, sea lineup (5.7 load line: 12.5; 10 %)', r.MW, 12.5, 1.25, DECL.L2[0], DECL.L2[1], 'MW');
  r = steady({ sea: 55, kw: 1300, kn: 0, rpm: 0, guess: 3e4, da: 269, T: 600, orders: { circ_pump: true, main_feed: [false, false], port_feed: true, da_steam: 0.12, feed_valve: [0.05, 0.05] } });
  note('in port on the port feed pump, 1,300 kW: ' + f(r.MW) + ' MW');
  ck('L3', 'the port feed pump alone keeps up in port, within its 125 gpm', r.feed.kgs[0] + r.feed.kgs[1] > 0.98 * r.flows.total_kgs && (r.feed.kgs[0] + r.feed.kgs[1]) / LB < 125 * 7.79 * 60 * 1.05, ((r.feed.kgs[0] + r.feed.kgs[1]) / LB).toFixed(0) + ' lb/hr for ' + r.lb.toFixed(0));
  near('L4', 'feed in port, no exhaust steam: at deaerator temperature', F(r.feed.temp_c) - F(r.deaerator.temp_c), 0, 5, 'F');

  /* ------------------------------------------------------------------------------------------- the ship */
  head('Ship');
  var tab = [[29.0, 6.21, 341.7], [71.0, 15.59, 4781.7], [89.4, 19.26, 9781.1], [95.2, 20.23, 12295.9], [109.5, 21.97, 20352], [112.05, 22.32, 21954]], dk = 0, dp = 0;
  tab.forEach(function (q) { var a = atRpm(q[0]); dk = Math.max(dk, Math.abs(a.kn / q[1] - 1)); dp = Math.max(dp, Math.abs(a.shp / q[2] - 1)); });
  near('V1k', 'FIT  speed and power table, worst speed', 100 * dk, 0, 3, '%'); near('V1p', 'FIT  same, worst power', 100 * dp, 0, 3, '%');
  dk = [[52, 11.4], [10, 2.1], [20, 4.2], [40, 8.6], [60, 13]].map(function (q) { return 100 * (atRpm(q[0]).kn / q[1] - 1); });
  ck('V1b', 'TEST  52, 10, 20, 40, 60 rpm against 11.4, 2.1, 4.2, 8.6, 13 knots, 3 %', dk.every(function (q) { return Math.abs(q) <= 3; }), dk.map(f).join(' ') + ' %');
  var AH = { throttle_ahead: 1, nozzles: 27 };
  e = ride({ rpm: 112, kn: 22.32, T: 360, orders: AH, script: function () { return { throttle_ahead: 0, astern_guard: 1, throttle_astern: 0.47 }; }, marks: [347] }); var v2 = e;
  near('V2t', 'FIT  full ahead to full astern: dead in the water', e.dead, 242, 20, 's'); near('V2d', 'FIT  reach', e.ft, 4380, 440, 'ft');
  miss('V2s', 'shaft stopped', e.stop, 95, 10, DECL.V2s[0], DECL.V2s[1], 's'); near('V2r', 'FIT  astern at 5:47', e.at[347].rpm, -75, 2, 'rpm');
  ck('V2x', 'ahead and astern throttles never open together', e.both === 0, f(e.both));
  e = ride({ rpm: -74.6, kn: -11, T: 330, guess: 1.8e5, full: 112, orders: { throttle_astern: 0.375, astern_guard: 1, nozzles: 27 }, script: function () { return { throttle_astern: 0, throttle_ahead: 1 }; }, marks: [300] });
  near('V2b1', 'TEST  full astern to full ahead: dead in the water', e.dead, 77, 10, 's'); near('V2b2', 'TEST  reach', e.ft, 840, 85, 'ft');
  near('V2b3', 'TEST  shaft stopped', e.stop, 12, 5, 's'); miss('V2b4', 'TEST  shaft speed at 5:00', e.at[300].rpm, 112, 1.2, DECL.V2b4[0], DECL.V2b4[1], 'rpm');
  e = ride({ rpm: 112, kn: 22.32, T: 90, orders: AH, script: function () { return { throttle_fast: true, throttle_ahead: 0, astern_guard: 1, throttle_astern: 1 }; }, marks: [80] });
  miss('V2c', "TEST  builder's trial at the fastest: astern rpm at 1:20", -e.at[80].rpm, 75, 1.2, DECL.V2c[0], DECL.V2c[1], 'rpm'); note('there the shaft stopped at ' + f(e.stop) + ' s; the ship 30 s');
  e = ride({ rpm: -74.6, kn: -11, T: 500, dt: 0.5, guess: 1.8e5, orders: { throttle_astern: 0.375, astern_guard: 1 }, also: { sea_c: C(50) } });
  near('A1', 'FIT  astern endurance run: shaft speed', -e.s.rpm, 74.6, 2, 'rpm'); near('A2', 'FIT  chest pressure', e.r.turbine.astern_chest_mpa / PSI - 14.7, 217, 20, 'psig');
  near('A3', 'TEST  vacuum, pump and 50 F sea', e.r.condenser.vacuum_inHg, 29.3, 0.3, 'in Hg'); near('A4', 'sea water leaving', F(e.r.condenser.sea_out_c), 64.7, 2, 'F');
  e = ride({ rpm: 0, kn: 0, T: 1800, dt: 0.5, guess: 3e4, ship: function () { return { take_home_kW: 716 }; } });
  near('V4a', 'TEST  take-home motor on 716 kW', e.s.knots, 8.2, 0.246, 'knots'); near('V4b', 'TEST  its shaft speed', e.s.rpm, 38, 1.14, 'rpm');
  e = ride({ rpm: 88, kn: 19, T: 900, dt: 0.5, vac: 400, orders: { throttle_ahead: 0.6, circ_pump: false }, script: function (t, s) { return { throttle_ahead: Math.max(0, Math.min(1, 0.02 * (20.5 - s.rpm))) }; } });
  near('S1', 'TEST  scoop alone holds vacuum down to 20 rpm (29.5 seen)', Math.min(e.vac, 29.5), 29.5, 0.3, 'in Hg'); note('at the end ' + f(e.s.rpm) + ' rpm, vacuum ' + f(e.r.condenser.vacuum_inHg));
  /* V5, this part's share: the throttles shut at a scram from 108 rpm; the crew stops the shaft with a little of the stored steam, then brake and motor */
  var home = 0;
  e = ride({ rpm: 108, kn: 21.8, T: 600, dt: 0.5, orders: { throttle_ahead: 1, bleed: 0 }, script: function (t, s) { return { throttle_ahead: 0, throttle_trip: true, astern_guard: 1, throttle_astern: t > 120 && t < 200 && s.rpm > 3 ? 0.4 : 0 }; },
    ship: function (t, s) { if (s.home_on && !home) home = t; return { brake: t > 120 && !s.home_on ? 1 : 0, take_home_kW: t > 200 ? 716 : 0 }; } });
  ck('V5', 'TEST  take-home motor on in under 10 min after a scram at sea', home > 0 && home < 600 && e.s.rpm > 20, f(home) + ' s, then ' + f(e.s.rpm) + ' rpm');
  e = ride({ rpm: 60, kn: 13, T: 60, orders: { throttle_ahead: 0 }, ship: function () { return { take_home_kW: 716 }; } }); ck('V5b', 'the motor does not go in on a turning shaft', !e.s.home_on, String(e.s.home_on));
  e = ride({ rpm: 20, kn: 6, T: 120, orders: { throttle_ahead: 0 }, ship: function () { return { brake: 1 }; }, marks: [50, 60] });
  ck('V5c', 'FIT  shaft brake: from 20 rpm to rest in 50 to 60 s (52.5)', e.at[60].rpm < 0.1 && e.at[50].rpm > 0.1, f(e.at[50].rpm) + ' rpm at 50 s, ' + f(e.at[60].rpm) + ' at 60');
  e = ride({ rpm: 112, kn: 22.32, T: 600, dt: 0.5, orders: AH, script: function () { return { throttle_ahead: 0 }; }, ship: function () { return { bell: { direction: 'astern', order: 'half' } }; }, marks: [60, 300] });
  ck('V6', 'coast-down: slower all the way, shaft and ship; half the speed gone within 5 to 6 min', e.at[60].knots > e.at[300].knots && e.at[300].knots > e.s.knots && e.at[300].knots < 12.5 && e.at[300].knots > 9, [e.at[60].knots, e.at[300].knots, e.s.knots].map(f).join(' ') + ' knots');
  ck('V7', 'a bell order is kept and shown, and moves nothing', e.s.bell_rpm === -40 && e.r.valves.astern === 0, e.s.bell_rpm + ' rpm asked');

  /* ------------------------------------------------------------------------------------------- valves and pumps by hand */
  head('Valves, pumps, supplies');
  function still(o, inp, T, dt) { var st = o.st || S.create(o), q; dt = dt || 0.25; for (var k = 0; k < T / dt - 1e-9; k++) { q = S.step(st, dt, Object.assign({ header_mpa: 3.4, header_h: W.h_g(3.4), sea_c: 12 }, k ? {} : inp, inp && inp.drive)); see(q); if (o.until && o.until(q)) return { t: st.t, r: q, st: st }; } return { t: st.t, r: q, st: st }; }
  v = [[{ throttle_ahead: 1 }, 'ahead', 27], [{ throttle_ahead: 1, throttle_fast: true }, 'ahead', 9], [{ throttle_astern: 1, astern_guard: 1 }, 'astern', 19], [{ throttle_astern: 1, throttle_fast: true }, 'astern', 9], [{ dump: 1 }, 'dump', 16]].map(function (q) {
    return Math.abs(still({ until: function (z) { return z.valves[q[1]] >= 1; } }, { orders: q[0] }, 40).t - q[2]); });
  v.push(Math.abs(still({ orders: { throttle_ahead: 1 }, until: function (z) { return z.valves.ahead <= 0; } }, { orders: { throttle_trip: true } }, 40).t - 3));
  ck('P1', 'travel: ahead 27 and 9 s, astern 19 and 9, dump 16, trip 3', Math.max.apply(null, v) <= 0.26, 'worst ' + f(Math.max.apply(null, v)) + ' s off');
  r = still({ orders: { throttle_astern: 1 } }, {}, 5).r; ck('P2', 'guard valve shut: the astern throttle passes nothing', r.flows.astern_kgs === 0 && r.torque.T0_Nm === 0, f(r.flows.astern_kgs));
  r = still({ orders: { dump: 1, circ_pump: true } }, { header_mpa: 495 * PSI, header_h: W.h_g(495 * PSI) }, 1).r; near('P3', 'dump wide open', r.flows.dump_kgs / LB, 190000, 1900, 'lb/hr');
  var L80 = 307400 * LB, low = { boiler_mpa: [G(480), G(480)], header_mpa: G(465), header_h: W.h_g(G(465)) };
  function pumpRun(orders, supply, T) { var st = S.create({ orders: Object.assign({ feed_valve: [1, 1] }, orders), supply: supply }), q, t = 0; for (; t < (T || 1); t += 0.25) { q = S.step(st, 0.25, Object.assign({ sea_c: 12 }, low)); see(q); if (T > 1 && q.feed.kgs[0] + q.feed.kgs[1] <= 0) break; } return { r: q, t: t, st: st }; }
  var one = pumpRun({ main_feed: [true, false] }).r, two = pumpRun({ main_feed: [true, true] }).r;
  near('P4', 'one main feed pump at most, against the steam of 79 MW (5.7)', (one.feed.kgs[0] + one.feed.kgs[1]) / L80 * 80, 79, 2, 'MW');
  ck('P5', 'two carry 80 MW', two.feed.kgs[0] + two.feed.kgs[1] > L80, ((two.feed.kgs[0] + two.feed.kgs[1]) / LB).toFixed(0) + ' lb/hr');
  r = pumpRun({ port_feed: true }).r; near('P6', 'port feed pump, valves open', (r.feed.kgs[0] + r.feed.kgs[1]) / LB / 60 / 7.79, 150, 3, 'gpm (1.2 x 125)');
  /* deaerator: 3,200 gal at full feed is 4.9 min (5.7) */
  e = still({ orders: { main_feed: [true, true], feed_valve: [0.63, 0.63], condensate: [false, false] }, until: function (z) { return z.deaerator.level_in <= 0; } }, { drive: low }, 500);
  e.f0 = still({ orders: { main_feed: [true, true], feed_valve: [0.63, 0.63] } }, { drive: low }, 60).r; e.f0 = e.f0.feed.kgs[0] + e.f0.feed.kgs[1] - e.f0.flows.feed_pump_kgs;   /* the pumps' own steam comes back as water */
  near('P7', 'deaerator from 94 in to suction lost at full feed (5.7), min', e.t / 60 * ((e.f0) / L80), 4.9, 0.5, '');
  r = still({ st: e.st }, { drive: low }, 5).r; ck('P8', 'then the pumps give nothing', r.feed.kgs[0] + r.feed.kgs[1] < 0.3, f(r.feed.kgs[0] + r.feed.kgs[1]) + ' kg/s');
  e = still({ orders: { main_feed: [true, false], feed_valve: [0.5, 0.5], dump: 0.5, circ_pump: true } }, { drive: low, supply: { air: false } }, 20).r;
  ck('P9', 'control air lost: both feed valves and the dump shut, the feed pump races', e.valves.feed[0] === 0 && e.flows.dump_kgs === 0 && e.feed.discharge_mpa > G(800), f(e.feed.discharge_mpa / PSI - 14.7) + ' psig');
  e = still({ orders: { main_feed: [true, false], feed_valve: [0.5, 0], feed_local: [true, false] } }, { drive: low, supply: { air: false } }, 20).r; ck('P10', 'a man at the valve needs no air', e.valves.feed[0] === 0.5 && e.feed.kgs[0] > 5, f(e.feed.kgs[0]) + ' kg/s');
  e = still({ orders: { throttle_ahead: 0.5 } }, { orders: { throttle_ahead: 0 }, supply: { throttle: false } }, 20).r; ck('P11', 'throttle motor without power stands still', e.valves.ahead === 0.5, f(e.valves.ahead));
  e = still({ orders: { throttle_ahead: 0.5 } }, { orders: { throttle_trip: true }, supply: { throttle: false } }, 5).r; ck('P12', 'its trip is a spring and works without', e.valves.ahead === 0, f(e.valves.ahead));
  r = still({ orders: { tg_run: [true, false], tg_kw: [3000, 0] } }, {}, 1).r; near('P13', 'a generator gives no more than 25 % over', r.tg.kW[0], 1875, 1, 'kW');
  r = still({ orders: { tg_run: [true, false], tg_kw: [1500, 0] } }, { drive: { header_mpa: G(60), header_h: W.h_g(G(60)) } }, 1).r; ck('P14', 'and less when steam is low', r.tg.kW[0] < 700, f(r.tg.kW[0]) + ' kW at 60 psig');

  /* ------------------------------------------------------------------------------------------- vacuum */
  head('Vacuum');
  var hot = { orders: { throttle_ahead: 1, circ_pump: true, condensate: [true, true], main_feed: [true, false], feed_valve: [0.5, 0.5] } }, at = { drive: Object.assign({ shaft_w: 100 * RPM }, low) };
  v = [32, 50, 75, 85].map(function (s) { return still(hot, { drive: Object.assign({}, at.drive, { sea_c: C(s) }) }, 200).r.condenser.vacuum_inHg; });
  ck('C1', 'vacuum falls as the sea warms, 32 to 85 F', v[0] > v[1] && v[1] > v[2] && v[2] > v[3], v.map(f).join(' '));
  near('C2', 'spec 5.7: 28.5 to 29 in at sea, 50 to 75 F', Math.min(Math.max((v[1] + v[2]) / 2, 28.5), 29), (v[1] + v[2]) / 2, 0.3, 'in Hg');
  e = still(Object.assign({ until: function (z) { return z.condenser.vacuum_inHg < 20; } }, hot), { drive: at.drive, supply: { circ: false } }, 600); ck('C3', 'no sea water at full steam: vacuum is gone within minutes', e.t > 5 && e.t < 300, f(e.t) + ' s to 20 in');
  function cold(o, T) { return still({ orders: Object.assign({ circ_pump: true }, o) }, { drive: { header_mpa: 0.2, header_h: W.h_g(0.2) } }, T, 0.5).r; }
  v = [cold({ aux_boiler: true }, 1200), cold({ aux_boiler: false }, 1200)]; ck('C4', 'no main steam: the auxiliary boiler holds vacuum, without it air comes in', v[0].condenser.vacuum_inHg > 29 && v[1].condenser.vacuum_inHg < 26, v.map(function (q) { return f(q.condenser.vacuum_inHg); }).join(' and ') + ' in after 20 min');
  e = S.create({ cond_air_kg: 100, cond_c: 25, orders: { circ_pump: true } }); r = still({ st: e }, {}, 1200, 0.5).r; ck('C5', 'raising vacuum: the ejectors pull air out', r.condenser.air_kg < 60 && r.condenser.air_kg > 10, f(r.condenser.air_kg) + ' kg of 100 left after 20 min');
  r = still({ orders: { makeup: 1, condensate: [false, false], circ_pump: true } }, {}, 600, 0.5); near('C6', 'makeup by vacuum drag fills the hotwell', r.r.makeup_tank_kg, 7200 * 3.785412 * 0.997 - 30 * 3.785412 * 10 * 0.997, 40, 'kg left in the tank');

  /* ------------------------------------------------------------------------------------------- method */
  head('Method');
  v = [0.02, 0.1, 0.5].map(function (dt) { return ride({ rpm: 108, kn: 21.8, T: 120, dt: dt, orders: AH, script: function (t) { return t >= 60 ? { throttle_ahead: 0, astern_guard: 1, throttle_astern: 0.4 } : { throttle_ahead: 0.35 }; } }); });
  var spread = 0; [function (q) { return q.s.rpm / 110; }, function (q) { return q.s.knots / 22; }, function (q) { return q.s.distance_m / 1000; }, function (q) { return q.r.condenser.vacuum_inHg / 30; }, function (q) { return q.r.deaerator.temp_c / 130; }, function (q) { return q.r.feed.temp_c / 160; }, function (q) { return q.r.deaerator.level_in / 94; }].forEach(function (g) {
    var z = v.map(g); spread = Math.max(spread, Math.max.apply(null, z) - Math.min.apply(null, z)); });
  near('M1', 'a reversal at 0.02, 0.1 and 0.5 s steps: widest spread of seven readings', 100 * spread, 0, 1, '%');
  var a = ride({ rpm: 60, kn: 13, T: 50, orders: { throttle_ahead: 0.4 } }), b = ride({ st: copy(a.st), sh: copy(a.sh), T: 20, guess: 1e5 }), c2 = ride({ st: a.st, sh: a.sh, T: 20, guess: 1e5 });
  ck('M2', 'state is plain data: saved, restored and run on, the same to the last bit', JSON.stringify([b.st, b.sh]) === JSON.stringify([c2.st, c2.sh]), 'compared'); v = 0; try { S.step(copy(a.st), 0.1, { header_mpa: 3, header_h: 2800, orders: { nonsense: 1 } }); } catch (z) { v = 1; }
  ck('M3', 'an unknown order is refused', v === 1, String(v));

  /* found by a ride of random orders: water in the main steam once made the crossover divide by zero */
  v = [0.9, 1.0, 1.2, 1.5].map(function (k) { var q = still({ orders: { throttle_ahead: 1, circ_pump: true, main_feed: [true, true], feed_valve: [0.5, 0.5], condensate: [true, true] } }, { drive: { header_mpa: 2.5, header_h: k * W.h_f(2.5), shaft_w: 5 } }, 60).r; return isFinite(q.condenser.vacuum_inHg + q.torque.T0_Nm + q.feed.temp_c) && Math.abs(q.closure.kJ) < 0.05; });
  ck('M4', 'a flooded steam main: numbers stay numbers and the books close', v.every(Boolean), v.join(' '));

  /* joined to the boilers: 60 MW, then the throttle is cut to a third. Heat into the boilers imposed by a hot primary at 508 F */
  var B = N.boiler, prim = [0, 1].map(function () { return { flow_kgs: 9.38e6 / 2 * LB, in_c: C(518) }; }), bs = B.create({ power_kW: 30000, primary: prim }), ss = S.create({ sea_c: 12, orders: { throttle_ahead: 0.6, tg_run: [true, true], tg_kw: [1000, 1000], condensate: [true, true], circ_pump: true, main_feed: [true, false], feed_valve: [0.5, 0.5] } });
  var br = B.read(bs), fd = { kgs: [15, 15], h: 650 }, big = 0, E0 = null, gave = 0, hh = W.h_g(br.header_mpa), sw = 100 * RPM;
  for (i = 0; i < 1200; i++) {
    var ph = br.header_mpa, dem = S.demand(ss, ph, hh, { shaft_w: sw, boiler_mpa: br.boilers.map(function (q) { return q.pressure_mpa; }) });
    br = B.step(bs, 0.25, { primary: prim, feed_kgs: fd.kgs, feed_h: fd.h, steam_valve: dem.steam_valve }); gave += br.steam_kgs * 0.25;
    hh = br.steam_kgs > 0 ? (br.boilers[0].steam_kW + br.boilers[1].steam_kW) / br.steam_kgs : W.h_g(br.header_mpa);
    r = S.step(ss, 0.25, { header_mpa: br.header_mpa, header_h: hh, steam_kgs: br.steam_kgs, boiler_mpa: br.boilers.map(function (q) { return q.pressure_mpa; }), shaft_w: sw, ship_ms: 9, sea_c: 12,
      orders: i === 600 ? { throttle_ahead: 0.2 } : { feed_valve: br.boilers.map(function (q, k) { return Math.max(0, Math.min(1, ss.orders.feed_valve[k] + 0.01 * (q.steam_kgs - r_feed(k)) / 15)); }) } });
    fd = r.feed; see(r); if (i > 8) big = Math.max(big, Math.abs(r.owed_kg)); if (i === 599) E0 = br;
  }
  function r_feed(k) { return fd.kgs[k]; }
  near('J1', 'with the boilers: steam given and not yet drawn stays small', big, 0, 5, 'kg'); near('J2', 'what the boilers gave is what the books show', gave - ss.ledger.steam_kg, 0, 1e-6, 'kg');
  ck('J3', 'throttle cut: steam flow falls and pressure rises by itself', br.steam_kgs < 0.8 * E0.steam_kgs && br.header_mpa > E0.header_mpa + 0.3, f(E0.steam_kgs) + ' to ' + f(br.steam_kgs) + ' kg/s, ' + f(E0.header_mpa / PSI) + ' to ' + f(br.header_mpa / PSI) + ' psia');
  near('B1', 'books, every step of every ride above: worst mass', worst.kg, 0, 1e-5, 'kg'); near('B2', 'worst energy', worst.kJ, 0, 0.05, 'kJ'); near('B3', 'worst shaft energy', worst.J, 0, 1, 'J');
  return rec;
}

/* Declared misses: [value, how far it may move]
 *   D1 to D4   the ship as measured was thirstier than her design: 5 % on the main turbine; sea water rose 17 F where the design counts on
 *              half that, so a 75 F sea costs vacuum; and her third heater took part of the feed pumps' exhaust only
 *   H6b        the scoop's flow is fitted to the normal run and grows straight with speed; the maximum run's 16.9 F rise asks for more water
 *   E1         follows from E3: colder feed takes more heat per pound, so 80 MW makes 2.5 % less steam
 *   E3         the spec's 345 F was worked back from 307,400 lb/hr; the engine's two feed pumps' exhaust cannot heat that much feed so far
 *   L2         the load line's 12.5 is an extrapolation from two runs near full power; idle feed pump and evaporator on main steam cost more
 *   V2s        when the operator really opened the astern valve is not in hand ("no attempt at the maximum rate"); here it opens at once
 *   V2b4       the last 4 rpm come as the ship gains speed: her mass on trial is an estimate, and ahead steam in the test follows a load line
 *   V2c        on 4 April, 75 rpm astern after 80 s: not reachable here with way still on the ship; her speed at the start is not in hand */
var DECL = { H6b: [70.33, 0.15], E1: [299822, 1000], D1: [72.12, 0.4], D2: [271270, 1500], D3: [27.71, 0.06], D4: [328.4, 1], E3: [333.5, 1], L2: [14.26, 0.15], V2s: [43.25, 1], V2b4: [108.06, 0.5], V2c: [54.7, 1] };

/* name, file, text, what it becomes */
var FAULTS = [
  ['turbine 5 % better', 'data', 'fit: 0.88,', 'fit: 0.925,'],
  ['nozzles pass 5 % more', 'data', 'nozzle_lbhr_psia: 17.98', 'nozzle_lbhr_psia: 18.9'],
  ['first stage pressure 10 % high', 'data', 'first_stage_psia_per_lbhr: 1.4555e-3', 'first_stage_psia_per_lbhr: 1.6e-3'],
  ['crossover 8 % high', 'data', 'crossover_psia_per_lbhr: 2.66e-4', 'crossover_psia_per_lbhr: 2.88e-4'],
  ['feed pump steam 10 % high', 'data', 'idle_lbhr: 7560', 'idle_lbhr: 9700'],
  ['generators idle on nothing', 'data', 'idle_lbhr: 3275', 'idle_lbhr: 275'],
  ['scoop gives the printed 32,600', 'data', 'scoop_gpm: 16500, scoop_kn', 'scoop_gpm: 32600, scoop_kn'],
  ['scoop gives half', 'data', 'scoop_gpm: 16500, scoop_kn', 'scoop_gpm: 8000, scoop_kn'],
  ['no loss in the exhaust hood', 'data', 'hood_inHg: 0.37', 'hood_inHg: 0'],
  ['first heater a third', 'data', 'UA_btuhrF: 0.40e6', 'UA_btuhrF: 0.14e6'],
  ['deaerator bleed three times', 'data', 'bleed_lbhr_psia: 230', 'bleed_lbhr_psia: 690'],
  ['third heater half', 'data', 'UA_btuhrF: 0.78e6', 'UA_btuhrF: 0.39e6'],
  ['pumps hold 100 psi, not 150', 'data', 'over_psi: 150', 'over_psi: 100'],
  ['port pump a quarter', 'data', 'port_gpm: 125', 'port_gpm: 31'],
  ['pump work twice in the feed', 'steam', 'work = f.kW + f.port_kW', 'work = 9 * (f.kW + f.port_kW)'],
  ['main pumps 300 gpm', 'data', 'main_gpm: 650', 'main_gpm: 300'],
  ['dump a third', 'data', 'DUMP = { lbhr: 190000', 'DUMP = { lbhr: 10000'],
  ['dump opens in 8 s', 'data', 'dump: 16,', 'dump: 8,'],
  ['suction lost at 24 in', 'steam', 'dry = daLevel(st) <= 0', 'dry = daLevel(st) <= 24'],
  ['suction never lost', 'steam', 'dry = daLevel(st) <= 0', 'dry = daLevel(st) <= -1e9'],
  ['guard valve does nothing', 'steam', ' * st.pos.guard, 1 /', ', 1 /'],
  ['ahead and astern together', 'steam', 'if (p.ahead > 0) toB = 0;', ''],
  ['air does not matter to the valves', 'steam', 's.air || o.feed_local[i] ?', 'true ?'],
  ['local valve needs air', 'steam', 's.air || o.feed_local[i] ?', 's.air ?'],
  ['throttle needs no power', 'steam', 'else if (s.throttle) p.ahead', 'else p.ahead'],
  ['trip needs power', 'steam', 'if (o.throttle_trip) p.ahead', 'if (o.throttle_trip && s.throttle) p.ahead'],
  ['generator overload 50 %', 'data', 'overload: 1.25', 'overload: 1.5'],
  ['generator strength does not follow pressure', 'steam', 'Math.min(1.1, Ph / (445 * PSI))', '1.1'],
  ['circulating pump cannot be lost', 'steam', 'st.orders.circ_pump && st.supply.circ', 'st.orders.circ_pump'],
  ['sea temperature ignored', 'steam', 'sea = inp.sea_c === undefined ? 12 : inp.sea_c;', 'sea = 12;'],
  ['ejectors do not pull', 'steam', 'k = ej ? X', 'k = 0 ? X'],
  ['no air leaks in', 'steam', 'var into = leak', 'var into = 0 * leak'],
  ['makeup from nowhere', 'steam', 'st.tank.kg -= mk + h * f.tank', 'st.tank.kg -= h * f.tank'],
  ['separator water lost', 'steam', 'add(a.sep, a.h_s || 0); ', ''],
  ['evaporator heat not booked', 'steam', 'hotel = h * (evIn', 'hotel = h * (0.9 * evIn'],
  ['boiler steam booked as drawn', 'steam', 'L.steam_kg += h * given;', 'L.steam_kg += h * drawn;'],
  ['owed steam added again', 'steam', '- st.owed.kg / 2)', '+ st.owed.kg / 2)'],
  ['steam flow does not follow pressure', 'steam', 'ahead(q, st, ya * Pt,', 'ahead(q, st, ya * 3.3,'],
  ['shaft work forgotten in the steam', 'steam', 'st.shaft_owed_kJ += st.last_shaft_kJ - inp.shaft_kJ;', ''],
  ['turbine 5 % worse', 'data', 'fit: 0.88,', 'fit: 0.83,'],
  ['no deaerator bleed', 'data', 'bleed_lbhr_psia: 230', 'bleed_lbhr_psia: 0'],
  ['condenser half fouled', 'data', 'UA_kW_K: 4900', 'UA_kW_K: 2450'],
  ['circulating pump gives half', 'data', 'pump_gpm: 20000', 'pump_gpm: 10000'],
  ['forty times the air leak', 'data', 'leak_lbhr: 10,', 'leak_lbhr: 400,'],
  ['makeup at half', 'data', 'gal: 7200, gpm: 30', 'gal: 7200, gpm: 15'],
  ['ship half as heavy', 'data', 'tons: 17500,', 'tons: 9000,'],
  ['astern turbine too strong', 'data', 'eff: 0.39', 'eff: 0.5'],
  ['separator may take all the steam', 'steam', 'WETTEST = 0.9', 'WETTEST = 1'],
  ['any order accepted', 'steam', 'if (!(k in known)) throw', 'if (0) throw'],
  ['a pump speed kept outside the state', 'steam', "st.pump[i] = move(st.pump[i],", "SW.z = (SW.z || 0) + 1; st.pump[i] = SW.z * 1e-9 + move(st.pump[i],"],
  ['step counted, not timed', 'steam', 'p.ahead = move(p.ahead, toA, o.throttle_fast ? K.ahead_fast : K.ahead, h)', 'p.ahead = move(p.ahead, toA, o.throttle_fast ? K.ahead_fast : K.ahead, 0.25)'],
  ['torque read off wrong', 'ship', 'QA = (r1 * s22 - r2 * s12) / det', 'QA = 1.06 * (r1 * s22 - r2 * s12) / det'],
  ['hull resistance 12 % high', 'ship', 'return propThrust(n * RPM, V) / (V * V)', 'return 1.12 * propThrust(n * RPM, V) / (V * V)'],
  ['resistance flat with speed', 'ship', '(RK[i - 1] + a * (RK[i] - RK[i - 1]))', 'RK[5]'],
  ['ship at full load', 'data', 'tons: 17500,', 'tons: 21850,'],
  ['no drag from a stopped propeller', 'data', 'lock_drag: 0.95', 'lock_drag: 0'],
  ['astern thrust 0.6', 'data', 'astern_thrust: 1.10', 'astern_thrust: 0.6'],
  ['astern turbine half as strong', 'data', 'eff: 0.39', 'eff: 0.2'],
  ['astern chest passes 20 % less', 'data', 'flow_lbhr_psia: 557', 'flow_lbhr_psia: 446'],
  ['shaft ten times as heavy', 'data', 'inertia_kgm2: 7.5e5', 'inertia_kgm2: 7.5e6'],
  ['take-home motor half', 'data', 'home_kW: 612.6', 'home_kW: 306'],
  ['motor goes in on a turning shaft', 'ship', 'Math.abs(w) < 0.02 * RPM', 'true'],
  ['motor never goes in', 'ship', 'Math.abs(w) < 0.02 * RPM', 'false'],
  ['brake twice', 'data', 'brake_kNm: 72', 'brake_kNm: 144'],
  ['water does not hold the ship', 'ship', 'propThrust(wm, V) - resistance(V), dv', 'propThrust(wm, V) - 0.1 * resistance(V), dv'],
  ['bell forgotten', 'ship', 'if (inp.bell) st.bell', 'if (0) st.bell'],
  ['friction not booked', 'ship', 'L.friction_J += (Tf', 'L.friction_J += (0.9 * Tf'],
  ['a tenth of the bleed vanishes', 'steam', 'add(a.bleed, a.h_x);', 'add(0.9 * a.bleed, a.h_x);']
];

console.log('\nNS Savannah steam plant, feed plant, shaft and ship, spec 5.7, 5.8, 11.4');
var t0 = Date.now(), rec = suite(load(SRC), true), failed = rec.filter(function (r) { return !r.ok; }).length;
var blind = 0, seen = {}; var once = (Date.now() - t0) / 1000;
if (failed) console.log('\n  Faults not run: a red check would count as catching every one of them.');
else {
  console.log('\nFaults, and the checks each turns red');
  var todo = MUT.select(FAULTS);
  todo.forEach(function (m) {
    var src = Object.assign({}, SRC), parts = src[m[1]].split(m[2]), red;
    if (parts.length !== 2) { blind++; console.log('  ERROR  text found ' + (parts.length - 1) + ' times: ' + m[0]); return; }
    src[m[1]] = parts.join(m[3]);
    try { red = suite(load(src), false).filter(function (r) { return !r.ok; }).map(function (r) { return r.id; }); }
    catch (e) { red = []; console.log('  threw: ' + e.message); }
    red.forEach(function (id) { seen[id] = 1; });
    if (!red.length) blind++;
    console.log('  ' + (red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(44) + red.join(' '));
  });
  var never = todo.length === FAULTS.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
  if (never.length) console.log('  NEVER RED: ' + never.join(' '));
  blind += never.length;
  console.log('  ' + todo.length + ' faults, ' + blind + ' blind');
}
console.log('\n' + rec.length + ' checks, ' + failed + ' failed  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s, one pass ' + once.toFixed(1) + ')');
process.exit(failed || blind ? 1 : 0);
