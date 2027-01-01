/* run_nss_instruments.js: gate for gauges and alarm windows of the NS Savannah (engines/nss/nss_instruments.js), engine step 2.
 * U: gauges and windows, shown a doctored copy of the ship in port. J: in the joined ship. The set points below are copied from record 23.2
 * a second time, by hand, so that a slip in the data file shows. Processes: nss_jobs.js.
 * Run: node test/run_nss_instruments.js   (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_protection', 'protection', 'data_containment', 'containment', 'data_radiation', 'radiation', 'data_instruments', 'instruments', 'data_whole', 'whole'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', 'nss_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var TAIL = "(typeof globalThis !== 'undefined' ? globalThis : this)",  PSI = 6.894757e-3;
function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) { var s = SRC[f]; if (f === file) s = s.split(from).join(to); new Function('ROOT', s.split(TAIL).join('(ROOT)'))(root); });
  return root.RD.nss;
}



/* window, channel to push, unlit value, lit value: a hair either side of the ship's number */
var SETS = [[1, 'cw_p4_gpm', 25.1, 24.9], [2, 'cw_p3_gpm', 25.1, 24.9], [3, 'cw_p2_gpm', 25.1, 24.9], [4, 'cw_p1_gpm', 25.1, 24.9], [5, 'cw_tank_in', 18.9, 19.1], [6, 'cw_tank_in', 1.1, 0.9], [7, 'cw_switch_psig', 59.9, 60.1], [8, 'cw_psig', 25.1, 24.9], [9, 'cw_out_f', 99.9, 100.1],
  [10, 'seal_tank_switch_f', 129.9, 130.1], [11, 'seal_tank_switch_in', 54.9, 55.1], [12, 'seal_tank_in', 40.1, 39.9], [13, 'seal_tank_switch_psig', 49.9, 50.1], [14, 'booster_psig', 50.1, 49.9], [15, 'cw_in_f', 199.9, 200.1], [19, 'letdown_high_gpm', 24.9, 25.1], [20, 'letdown_gpm', 10.1, 9.9],
  [22, 'containment_switch_psig', 2.9, 3.1], [23, 'letdown_switch_f', 129.9, 130.1], [24, 'letdown_switch_psig', 89.9, 90.1], [28, 'filter_switch_psi', 24.9, 25.1], [29, 'quench_switch_in', 34.9, 35.1], [30, 'quench_switch_in', 24.1, 23.9], [31, 'quench_switch_psig', 44.9, 45.1], [33, 'cold_stbd_f', 450.1, 449.9], [34, 'cold_port_f', 450.1, 449.9],
  [37, 'seal_dp_psi', 20.1, 19.9], [39, 'seal_in_switch_gpm', 19.9, 20.1], [40, 'seal_back_switch_gpm', 14.9, 15.1], [45, 'drum_recorder_stbd_in', 13.9, 14.1], [46, 'drum_level_stbd_in', -11.4, -11.6], [47, 'drum_switch_stbd_psig', 749, 751], [48, 'steam_stbd_klb', 141.9, 142.1], [49, 'tavg_plant_f', 519.9, 520.1],
  [50, 'outlet_port_f', 526.9, 527.1], [50, 'outlet_stbd_f', 526.9, 527.1], [51, 'pzr_f', 649.9, 650.1], [52, 'flow_stbd_pct', 42.1, 41.9], [53, 'pzr_level_recorder_in', 42.9, 43.1], [54, 'pzr_level_in', 12.1, 11.9], [55, 'pzr_recorder_psig', 1899, 1901], [56, 'pzr_wide_psig', 1586, 1584], [60, 'flow_port_pct', 42.1, 41.9],
  [61, 'outlet_switch_psig', 1914, 1916], [62, 'outlet_switch_psig', 1586, 1584], [63, 'drum_switch_port_psig', 749, 751], [64, 'steam_port_klb', 141.9, 142.1], [65, 'drum_recorder_port_in', 13.9, 14.1], [66, 'drum_level_port_in', -11.4, -11.6], [72, 'accumulator_psig', 2901, 2899], [74, 'oil_tank_in', 10.1, 9.9], [77, 'oil_switch_psig', 2701, 2699], [78, 'oil_switch_psig', 2901, 2899],
  [81, 'steam_total_klb', 274.9, 275.1], [82, 'steam_total_klb', 15.1, 14.9], [84, 'da_level_in', 80.1, 79.9], [84, 'da_level_in', 107.9, 108.1], [89, 'turbine_exhaust_psig', 4.9, 5.1], [90, 'main_steam_switch_psig', 294.5, 293.5], [91, 'tg1_exhaust_psig', 4.9, 5.1], [92, 'tg2_exhaust_psig', 4.9, 5.1], [125, 'waste_2_switch_in', 86.9, 87.1], [127, 'waste_3_switch_in', 86.9, 87.1],
  [129, 'control_air_switch_psig', 70.1, 69.9], [130, 'start_air_psig', 150.5, 149.5], [137, 'tg1_vacuum_inhg', 25.1, 24.9], [138, 'containment_water_in', 101.9, 102.1], [139, 'tg2_vacuum_inhg', 25.1, 24.9], [146, 'containment_water_in', 3.4, 3.6]];

/* windows of step 2 in NSS_PANEL_SPEC 6.2 and 6.2a */
var STEP2 = '1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,19,20,21,22,23,24,28,29,30,31,32,33,34,35,37,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,68,69,70,72,74,75,77,78,79,80,81,82,84,85,86,87,88,89,90,91,92,93,94,95,96,103,104,105,106,107,119,124,125,126,127,129,130,137,138,139,140,141,142,143,144,146,151,154';

function suite(N, say, groups) {
  var I = N.instruments, D = N.data.instruments, H = N.whole, rec = [], made = {}, s, r, x, y, t, st, r0;
  function f(v) { return typeof v !== 'number' ? String(v) : +v.toPrecision(4); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function on(g) { return !groups || groups.indexOf(g) >= 0; }
  function fresh(name) { if (!made[name]) made[name] = H.create({ lineup: name }); return H.clone(made[name]); }
  function ride(st, secs, dt, each) { var r = H.read(st), n = Math.round(secs / dt); for (var i = 0; i < n; i++) { r = H.step(st, dt); if (r.held || (each && each(r, (i + 1) * dt) === false)) break; } return r; }
  function lit(r) { return r.instruments.lit.join(); }
  function hole(d) { return [{ node: 'port_cold_reactor', area_m2: Math.PI * d * d / 4 }]; }

  if (on('U')) {
    if (say) console.log('\nU  gauges and windows');
    var base = H.read(fresh('in_port')), more = function (o) { return Object.assign({ quench: { level_in: 30.5, P: 0.101325, T: 38 }, rods: { A1: { height_in: 25 } }, pumps: ['half', 'half', 'half', 'half'], surge_c: 266, fast_insert: false }, o); };
    var copy = function () { return JSON.parse(JSON.stringify(base)); }, run = function (s, r, m, secs) { var o; for (var i = 0; i < Math.max(1, Math.round((secs || 0) / 0.1)); i++) o = I.step(s, 0.1, r, more(m)); return o; };
    x = I.truth(base, more()); y = Object.keys(D.CHANNELS).filter(function (c) { return !isFinite(x[D.CHANNELS[c].sees || c]); }); ck('U1', 'every channel has something to see', !y.length, y.join() || Object.keys(D.CHANNELS).length + ' channels');
    y = D.WINDOWS.map(function (w) { return w.n; }).concat(Object.keys(D.STATUS).map(Number)); x = y.concat(D.DARK).sort(function (a, b) { return a - b; }); ck('U2', 'each window has one place, and all 106 of step 2 in the panel spec are there', x.join() === STEP2, x.length + ', ' + y.length + ' working');
    x = D.WINDOWS.filter(function (w) { return D.CHANNELS[w.ch].air && w.dir < 0; }).map(function (w) { return w.n; }).sort(function (a, b) { return a - b; }).join(); ck('U3', 'the low alarms that hang on air are the thirteen of EOP 4, no other [record 20.4]', x === '8,12,14,20,37,46,52,54,56,60,66,82,84', x);
    y = SETS.filter(function (q) { var s = I.create(), a, b; run(s, copy()); I.fault(s, q[1], q[2]); a = run(s, copy()).alarms[q[0]]; I.fault(s, q[1], q[3]); b = run(s, copy()).alarms[q[0]]; return a || !b; }); ck('U4', 'each window lights at the ship\'s number [record 23.2]', !y.length && SETS.length === 69, y.map(function (q) { return q[0]; }).join() || SETS.length + ' set points');
    s = I.create(); r = copy(); ['1', '2', '3', '4'].forEach(function (i) { r.services.electric.motors['PS-P' + i].amps = i === '3' ? 249 : 251; }); x = run(s, r, { pumps: ['full', 'full', 'full', 'full'] }, 1); y = run(I.create(), copy()); ck('U5', 'pump current: 41 is pump 3, lit under 250 A at full speed, dark at half [panel spec 6.3]', x.alarms[41] && !x.alarms[42] && !x.alarms[43] && !x.alarms[44] && !y.alarms[41], 'yes');
    s = I.create(); r = copy(); run(s, r); r.core.loop.loops.forEach(function (l) { l.T_hot += 10; l.T_cold += 10; }); r.core.now.boilers.forEach(function (b) { b.steam_kgs += 5; }); r.core.flow_pct = [0, 0]; x = { t: base.instruments.gauges.tavg_plant_f, w: 4.0083 };
    y = run(s, r, null, 3); ck('U6', 'steam flow lags 3 s', Math.abs((y.gauges.steam_total_klb / 7.93664 - base.core.steam_kgs) / 10 - 0.632) < 0.01, f((y.gauges.steam_total_klb / 7.93664 - base.core.steam_kgs) / 10)); ck('U7', 'flow lags 1.6 s before the root: a stopped flow reads 0.39 after 3 s', Math.abs(y.gauges.flow_port_pct / base.core.gauges.flow_pct[0] - Math.exp(-3 / 3.2)) < 0.01, f(y.gauges.flow_port_pct / base.core.gauges.flow_pct[0]));
    y = run(s, r, null, 17); ck('U8', 'temperature lags 20 s [1260]', Math.abs((y.gauges.tavg_plant_f - x.t) / 18 - 0.632) < 0.01, f((y.gauges.tavg_plant_f - x.t) / 18));
    s = I.create(); r = copy(); r.core.P_mpa = 20; x = run(s, r); r.core.P_mpa = 1; y = run(s, r); ck('U9', 'no gauge past its stops', x.gauges.pzr_wide_psig === 2400 && x.gauges.pzr_narrow_psig === 1850 && y.gauges.pzr_wide_psig === 1400 && y.gauges.pzr_narrow_psig === 1650, '2400, 1400');
    s = I.create(); I.fault(s, 'control_air_switch_psig', 69.5); run(s, copy()); I.fault(s, 'control_air_switch_psig', 71); x = run(s, copy()).alarms[129]; I.fault(s, 'control_air_switch_psig', 72.5); y = run(s, copy()).alarms[129]; ck('U10', 'a window clears only some way back', x && !y, 'yes');
    x = [[4, 0], [3, 0], [2, 0], [1, 1], [0, 0]]; y = [['full', 'full', 'full', 'full'], ['full', 'full', 'full', 'off'], ['full', 'off', 'full', 'off'], ['full', 'off', 'half', 'half'], ['half', 'half', 'half', 'half'], ['half', 'off', 'half', 'half'], ['full', 'full', 'off', 'off'], ['half', 'half', 'off', 'off']].every(I.mixListed) &&
      ![['full', 'off', 'off', 'off'], ['full', 'half', 'half', 'off'], ['full', 'full', 'half', 'half'], ['half', 'off', 'half', 'off'], ['off', 'off', 'off', 'off'], ['half', 'off', 'off', 'off']].some(I.mixListed); ck('U11', 'pump combinations of record 18.3 and no other', y, 'yes');
    s = I.create(); run(s, copy()); I.fault(s, 'drum_level_port_in', 'stuck'); r = copy(); r.core.boilers[0].gauge_in = 3; x = run(s, r).gauges.drum_level_port_in; I.fault(s, 'drum_level_port_in', 'high'); y = run(s, r).gauges.drum_level_port_in; I.fault(s, 'drum_level_port_in', 'low'); t = run(s, r).gauges.drum_level_port_in; I.fault(s, 'drum_level_port_in', { add: 2 }); st = run(s, r).gauges.drum_level_port_in;
    I.fault(s, 'drum_level_port_in', { drift: 6 }); r0 = run(s, r, null, 30).gauges.drum_level_port_in; I.fault(s, 'drum_level_port_in', false); ck('U12', 'faults: stuck, high, low, off by 2, drifting 6 in a minute, mended', Math.abs(x + 9.5) < 0.1 && y === 15 && t === -15 && Math.abs(st - 5) < 1e-6 && Math.abs(r0 - 6) < 0.05 && Math.abs(run(s, r).gauges.drum_level_port_in - 3) < 1e-6, [x, y, t, st, r0].map(f).join(', '));
    ck('U13', 'unknown channels and faults refused', I.fault(s, 'x', 1) !== '' && I.fault(s, 'pzr_f', 'odd') !== '' && I.fault(s, 'pzr_f', {}) !== '', 'yes');
    /* gauges of condensate, feed, sea and shore; the pump's two points retyped from SA5 Part 1 p 221 */
    x = function (m) { var r = copy(); r.sea_c = 20; r.steam.condenser.hotwell_kg = 1150; r.steam.condenser.pressure_mpa = 0.00689476; r.steam.turbine.crossover_mpa = 45.9 * 6.894757e-3; m(r); return run(I.create(), r).gauges; };
    y = [x(function () {}), x(function (r) { r.steam.condenser.hotwell_kg = 1150 * 400 / 285; }), x(function (r) { r.steam.condenser.hotwell_kg = 2200; }), x(function (r) { r.services.electric.motors['COND-1'].running = r.services.electric.motors['COND-2'].running = false; }), x(function (r) { r.services.electric.motors.PFP.running = false; }), x(function (r) { r.steam.condenser.hotwell_kg = 0; r.services.electric.motors['COND-1'].running = false; r.services.electric.motors['COND-2'].running = true; })];
    ck('U14', 'condensate pump pressure on her two points, 88 psi at 285 gpm and 106 at 400, over the vacuum; no more flow than 400; either pump will do; 69.4 psi at no flow, by squares; nothing with both stopped', Math.abs(y[0].condensate_psig - (88 - 13.696)) < 0.1 && Math.abs(y[1].condensate_psig - (106 - 13.696)) < 0.1 && Math.abs(y[2].condensate_psig - y[1].condensate_psig) < 0.01 && y[3].condensate_psig === 0 && Math.abs(y[5].condensate_psig - (69.44 - 13.696)) < 0.1, y.map(function (g) { return f(g.condensate_psig); }).join(', ') + ' psig');
    ck('U15', 'hotwell level half up its scale at normal level, 28 in at 400 gpm; sea water in F; high pressure exhaust in psig, 45.9 psia on the power runs', Math.abs(y[0].hotwell_in - 20) < 0.01 && Math.abs(y[1].hotwell_in - 28.07) < 0.01 && Math.abs(y[0].sea_f - 68) < 0.01 && Math.abs(y[0].hp_exhaust_psig - 31.2) < 0.05, [y[0].hotwell_in, y[1].hotwell_in, y[0].sea_f, y[0].hp_exhaust_psig].map(f).join(', '));
    ck('U16', 'port feed pump pressure: that of the feed line while it runs, nothing when it stands', Math.abs(y[0].port_feed_psig - (base.steam.feed.discharge_mpa / 6.894757e-3 - 14.696)) < 0.5 && y[0].port_feed_psig > 700 && y[4].port_feed_psig === 0, f(y[0].port_feed_psig) + ', ' + f(y[4].port_feed_psig));
    y = [x(function (r) { r.aux.makeup.waste_pump_kgs = 41 * 3.785411784 / 60 * 0.9922; r.aux.letdown.filter_kgs = 33 * 3.785411784 / 60 * 0.9922; r.aux.letdown.temp_c = 40; }), x(function (r) { r.services.electric.shore.closed = true; r.services.electric.shore.kW = 300; r.services.electric.volts = [430, 300]; }), x(function (r) { r.services.electric.shore.kW = 300; })];
    ck('U17', 'makeup pump 41 gpm, filters 33; shore current 504 A for 300 kW at 430 V and 0.8, none with the breaker open', Math.abs(y[0].makeup_pump_gpm - 41) < 0.2 && Math.abs(y[0].filter_gpm - 33) < 0.1 && Math.abs(y[1].shore_a - 503.5) < 0.5 && y[2].shore_a === 0, [y[0].makeup_pump_gpm, y[0].filter_gpm, y[1].shore_a, y[2].shore_a].map(f).join(', '));
    y = { hotwell_in: [40, 1], condensate_psig: [200, 1], port_feed_psig: [1500, 1], hp_exhaust_psig: [100, 1], sea_f: [160, 1, 20], makeup_pump_gpm: [50, 1], filter_gpm: [60, 1], shore_a: [1000, 0] }; x = Object.keys(y).filter(function (c) { var d = D.CHANNELS[c]; return d.low !== 0 || d.high !== y[c][0] || !!d.air !== !!y[c][1] || d.lag_s !== y[c][2]; });
    ck('U18', 'their scales as printed on the console [record 34.1, 44.2, 45], which hang on control air, and the lag of the sea water thermometer', !x.length, x.join() || 'eight');
    st = fresh('in_port'); H.order(st, 'aux', 'makeup_pump', 'start'); r = ride(st, 60, 0.25); x = r.instruments.gauges; t = r.aux.letdown.flow_kgs + r.aux.makeup.waste_pump_kgs + r.aux.makeup.fresh_kgs - r.aux.letdown.to_quench_kgs - r.aux.letdown.low_relief_kgs; ck('U19', 'on the ship, with the makeup pump on: the filters pass its water too, and the gauge says so', x.makeup_pump_gpm > 5 && x.filter_gpm > x.letdown_gpm + 5 && Math.abs(r.aux.letdown.filter_kgs - t) < 0.01, [x.letdown_gpm, x.makeup_pump_gpm, x.filter_gpm].map(f).join(', ') + ' gpm');
    x = JSON.parse(H.save(fresh('in_port'))); ['sea_f', 'hotwell_in', 'shore_a'].forEach(function (c) { delete x.ins.gauge[c]; delete x.saw.instruments.gauges[c]; }); y = H.read(H.restore(JSON.stringify(x))).instruments.gauges; ck('U20', 'a save from before these gauges shows numbers at once', isFinite(y.sea_f) && isFinite(y.hotwell_in) && isFinite(y.shore_a), [y.sea_f, y.hotwell_in, y.shore_a].join());
  }

  if (on('J')) {
    if (say) console.log('\nJ  in the joined ship');
    x = ['in_port', 'hot_shutdown', 'cold'].map(function (n) { return lit(H.read(fresh(n))); }); ck('J1', 'windows at rest: none in port; low steam flow and dumped loads in hot shutdown; cold what cold and scrammed means', x[0] === '' && x[1] === '82,143' && x[2] === '33,34,56,62,68,82,84,90,143', x.join(' | '));
    st = fresh('in_port'); r = ride(st, 300, 0.5); ck('J2', 'in port 5 min: still none', lit(r) === '', lit(r) || 'none');
    /* EOP 4 */
    st = fresh('in_port'); H.fault(st, 'leak', 'air_receiver_kgs', 2); r = ride(st, 60, 0.1); y = r.instruments.lit; x = r.instruments.gauges;
    ck('J3', 'control air lost: all thirteen false alarms of EOP 4 and the true one, 129', [8, 12, 14, 20, 37, 46, 52, 54, 56, 60, 66, 82, 84, 129].every(function (n) { return y.indexOf(n) >= 0; }), y.join());
    t = y.filter(function (n) { return [8, 12, 14, 20, 37, 46, 52, 54, 56, 60, 66, 82, 84, 129].indexOf(n) < 0; }).join(); ck('J4', 'besides them only what is true: pumps without cooling water (its valves shut), its pressure up, seal water all going in', t === '1,2,3,4,7,39' && !r.services.coolers['PS-P1'].cooled && r.aux.seals.back_kgs < 0.01, t);
    ck('J5', 'gauges near the bottom stop, recorders and temperatures true [record 40]', x.pzr_level_in < 5 && x.pzr_wide_psig < 1500 && x.drum_level_port_in < -14 && Math.abs(x.pzr_level_recorder_in - r.core.now.level_gauge_in) < 0.01 && Math.abs(x.drum_recorder_port_in - r.core.boilers[0].gauge_in) < 0.01 && Math.abs(x.pzr_recorder_psig - (r.core.P_mpa / PSI - 14.696)) < 0.1 && x.tavg_plant_f > 500, f(x.pzr_level_in) + ' shown, ' + f(x.pzr_level_recorder_in) + ' true in');
    r = ride(st, 240, 0.2); ck('J6', 'and no scram by itself; true level rises to its own alarm, 53, on the electric switch', !r.protection.scram && r.instruments.alarms[53] && r.instruments.alarms[54], f(r.instruments.gauges.pzr_level_recorder_in) + ' in');
    st = fresh('in_port'); H.order(st, 'protection', 'scram'); r = ride(st, 5, 0.1); ck('J7', 'scram lights 68, and rod dials go to 0', r.instruments.alarms[68] && Object.keys(r.instruments.rods_in).length === 21 && Object.keys(r.instruments.rods_in).every(function (n) { return r.instruments.rods_in[n] < 1; }) && Object.keys(H.read(fresh('in_port')).instruments.rods_in).some(function (n) { return H.read(fresh('in_port')).instruments.rods_in[n] > 10; }), lit(r));
    st = fresh('in_port'); H.order(st, 'core', 'breaks', hole(0.008)); x = {}; r = ride(st, 600, 0.1, function (r, t) { [22, 146, 75].forEach(function (n) { if (r.instruments.alarms[n] && x[n] === undefined) x[n] = t; }); if (r.aux.isolate && x.iso === undefined) x.iso = t; return x.iso === undefined || x[146] === undefined; }); ck('J8', 'a leak: containment pressure alarm at 3 psig comes before isolation at 5, water on the floor too', x[22] > 0 && x[22] < x.iso && x[146] > 0, '22 at ' + f(x[22]) + ' s, isolation ' + f(x.iso) + ' s, 146 at ' + f(x[146]) + ' s');
    st = fresh('in_port'); H.order(st, 'radiation', 'sample', 'containment'); H.order(st, 'core', 'breaks', hole(0.004)); r = ride(st, 60, 0.2); ck('J9', 'and 75 for radiation', r.instruments.alarms[75], lit(r));
    st = fresh('in_port'); H.fault(st, 'instrument', 'pzr_level_in', 'low'); r = ride(st, 60, 0.5); y = ride(fresh('in_port'), 60, 0.5); ck('J10', 'a gauge that lies moves nothing in the plant', r.instruments.alarms[54] && r.core.P_mpa === y.core.P_mpa && r.core.level_in === y.core.level_in && !r.protection.heaters_cut, 'yes');
    st = fresh('in_port'); H.order(st, 'services', 'PS-P1', 'off'); H.order(st, 'services', 'PS-P3', 'off'); r = ride(st, 60, 0.2); ck('J11', 'one pump a loop at half: 59, and both flow alarms [panel spec 6.3]', r.instruments.alarms[59] && r.instruments.alarms[52] && r.instruments.alarms[60], lit(r));
    r = JSON.parse(JSON.stringify(H.read(fresh('in_port')))); r.services.electric.vital.live = false; r.services.electric.rods.f_bus = false; x = I.step(I.create(), 0.1, r, { quench: { level_in: 30, P: 0.1, T: 38 }, rods: { A1: { height_in: 20 } }, pumps: ['half', 'half', 'half', 'half'], surge_c: 266 }); ck('J12', 'without the vital bus gauges drop and windows are dark', x.lit.length === 0 && x.gauges.bus1_v === 0 && x.gauges.shaft_rpm === -120 && x.rods_in.A1 === 0, 'yes');
    r.services.electric.vital.live = true; r.services.electric.shed = true; r.services.electric.rods.drive = false; r.services.electric.vital.on_battery = true; r.services.electric.motors['RS-P1'].running = false; r.aux.surge_tank.boosters_cut = true; x = I.step(I.create(), 0.1, r, { quench: { level_in: 30, P: 0.1, T: 38 }, rods: {}, pumps: ['half', 'half', 'half', 'half'], surge_c: 266, fast_insert: true }); ck('J13', 'state windows: 32, 70, 80, 142, 143, 144, 154', x.lit.join() === '32,70,80,142,143,144,154', x.lit.join());
    st = fresh('in_port'); r0 = H.read(st); H.order(st, 'protection', 'scram'); r = ride(st, 30, 0.1); x = r.instruments.gauges.outlet_port_f; y = r.core.loop.loops[0].T_hot * 1.8 + 32; ck('J15', 'after a scram the dial follows, behind the truth', x < r0.instruments.gauges.outlet_port_f - 0.5 && x > y + 0.3, f(x) + ' shown, ' + f(y) + ' true F');
    st = fresh('in_port'); x = H.restore(H.save(st)); y = [ride(st, 5, 0.1), ride(x, 5, 0.1)]; ck('J14', 'saved and restored reads the same', JSON.stringify(y[0].instruments) === JSON.stringify(y[1].instruments) && y[0].instruments.gauges.tavg_plant_f > 500, 'yes');
  }
  return rec;
}
var FAULTS = [
  ['condensate pump keeps its head', 'instruments', '(Q * Q - C.gpm[0] * C.gpm[0])', '0', ['U']],
  ['condensate pressure without the vacuum', 'instruments', 'psig(w.condenser.pressure_mpa) + C.psi[0]', 'C.psi[0]', ['U']],
  ['condensate flow past its rating', 'instruments', 'Q = Math.min(C.gpm[1], ', 'Q = Math.max(0, ', ['U']],
  ['stopped condensate pumps hold pressure', 'instruments', ": 0;\n    t.port_feed_psig", ": 100;\n    t.port_feed_psig", ['U']],
  ['hotwell level in kilograms', 'instruments', 'C.normal_in * w.condenser.hotwell_kg / C.hot_kg;', 'w.condenser.hotwell_kg / 50;', ['U']],
  ['port feed pump pressure while it stands', 'instruments', 'e.motors.PFP.running ? psig', 'true ? psig', ['U']],
  ['exhaust read before the turbine', 'instruments', 'psig(w.turbine.crossover_mpa)', 'psig(w.turbine.throttle_mpa)', ['U']],
  ['sea water in C', 'instruments', 't.sea_f = f(r.sea_c)', 't.sea_f = r.sea_c', ['U']],
  ['makeup gauge on the wrong line', 'instruments', 'gpm(a.makeup.waste_pump_kgs)', 'gpm(a.makeup.main_kgs)', ['U']],
  ['filter gauge reads the letdown', 'instruments', 't.filter_gpm = gpm(a.letdown.filter_kgs,', 't.filter_gpm = gpm(a.letdown.flow_kgs,', ['U']],
  ['filters without what the reliefs let out', 'aux', '(n.on || 0) - (n.low || 0)', '(n.letdown || 1)', ['U']],
  ['heads of the sheet crossed', 'data_instruments', 'psi: [88, 106]', 'psi: [106, 88]', ['U']],
  ['only condensate pump 1 counts', 'instruments', "['COND-1', 'COND-2'].some", "['COND-1'].some", ['U']],
  ['line loss by the flow, not its square', 'instruments', 'kq * (Q * Q - C.gpm[0] * C.gpm[0])', '(C.psi[1] - C.psi[0]) * (Q - C.gpm[0]) / (C.gpm[1] - C.gpm[0])', ['U']],
  ['shore current at 450 V', 'instruments', 'Math.sqrt(3) * e.volts[0]', 'Math.sqrt(3) * 450', ['U']],
  ['shore current off bus 2', 'instruments', 'Math.sqrt(3) * e.volts[0]', 'Math.sqrt(3) * e.volts[1]', ['U']],
  ['hotwell gauge not on air', 'data_instruments', 'hotwell_in: { low: 0, high: 40, air: true }', 'hotwell_in: { low: 0, high: 40 }', ['U']],
  ['old saves have no such gauge', 'whole', 'if (g[c] === undefined) g[c] =', 'if (false) g[c] =', ['U']],
  ['shore current with the breaker open', 'instruments', 'e.shore.closed && e.volts[0] > 1', 'e.volts[0] > 1', ['U']],
  ['gauges ignore air', 'instruments', 'd.air ? d.low + (z - d.low) * air : z', 'z', ['J']],
  ['recorder on air', 'data_instruments', "pzr_level_recorder_in: { sees: 'pzr_level_in', low: 0, high: 75 }", "pzr_level_recorder_in: { sees: 'pzr_level_in', low: 0, high: 75, air: true }", ['J']],
  ['another low alarm on air', 'data_instruments', "{ n: 62, ch: 'outlet_switch_psig', dir: -1, set: 1585, back: 5 }", "{ n: 62, ch: 'outlet_psig', dir: -1, set: 1585, back: 5 }", ['U', 'J']],
  ['no alarm sees air', 'instruments', 'from = st.gauge', 'from = st.wire', ['J']],
  ['temperature lags 5 s', 'data_instruments', 'var T = 20, S = 3;', 'var T = 5, S = 3;', ['U']],
  ['steam flow does not lag', 'data_instruments', 'var T = 20, S = 3;', 'var T = 20, S = 0;', ['U']],
  ['flow lags after the root', 'instruments', 'z = d.square ? v * Math.abs(v) : v,', 'z = v,', ['U', 'J']],
  ['scale has no ends', 'instruments', 'st.wire[c] = z = clip(z, d.low, d.high);', 'st.wire[c] = z;', ['U']],
  ['no way back', 'instruments', 'edge = w.set - w.dir * (was ? w.back : 0)', 'edge = w.set', ['U']],
  ['high side of 84 lost', 'instruments', 'w.high !== undefined && v > w.high', 'false && v > w.high', ['U']],
  ['50 sees one loop', 'instruments', 'if (w.or) v =', 'if (false) v =', ['U']],
  ['pump current alarm at half speed too', 'instruments', "if (w.only && x.pumps[w.only - 1] !== 'full') n = false;", '', ['U', 'J']],
  ['windows of pumps 1 and 3 swapped', 'data_instruments', "{ n: 41, ch: 'amps_p3'", "{ n: 41, ch: 'amps_p1'", ['U']],
  ['port and starboard drums swapped', 'data_instruments', "{ n: 46, ch: 'drum_level_stbd_in'", "{ n: 46, ch: 'drum_level_port_in'", ['U']],
  ['one set point off', 'data_instruments', "ch: 'pzr_wide_psig', dir: -1, set: 1585", "ch: 'pzr_wide_psig', dir: -1, set: 1558", ['U']],
  ['a window forgotten', 'data_instruments', "{ n: 28, ch: 'filter_switch_psi', dir: 1, set: 25, back: 1 },", '', ['U']],
  ['a channel sees nothing', 'data_instruments', "da_psig: { low", "da_psig: { sees: 'da_pressure', low", ['U']],
  ['any pump mix is fine', 'instruments', 'pump_mix: !mixListed(m)', 'pump_mix: false', ['J']],
  ['two halves in different loops pass', 'instruments', "(half === 2 && same('half'));", 'half === 2;', ['U', 'J']],
  ['stuck reads on', 'instruments', "st.faults[c] = { at: st.wire[c] };", "delete st.faults[c];", ['U']],
  ['no drift', 'instruments', 'h.add += (h.drift || 0) * dt / 60;', '', ['U']],
  ['odd faults taken', 'instruments', "else return 'how';", "else st.faults[c] = { at: 0 };", ['U']],
  ['windows light without power', 'instruments', 'st.live && st.on[n]', 'st.on[n]', ['J']],
  ['gauges stand without power', 'instruments', '!live ? d.low : ', '', ['J']],
  ['scram window dead', 'instruments', 'scram: r.protection.scram', 'scram: false', ['J']],
  ['radiation window dead', 'instruments', 'return r.radiation.channels[c].alarm; })', 'return false; })', ['J']],
  ['battery window dead', 'instruments', 'on_battery: e.vital.on_battery || e.final.on_battery', 'on_battery: false', ['J']],
  ['rod dials stand still', 'instruments', 'live ? x.rods[n].height_in : 0', '20', ['J']],
  ['containment alarm at 6 psig', 'data_instruments', "ch: 'containment_switch_psig', dir: 1, set: 3", "ch: 'containment_switch_psig', dir: 1, set: 6", ['U', 'J']],
  ['level gauge shows the true level', 'instruments', 't.pzr_level_in = c.now.level_gauge_in', 't.pzr_level_in = c.now.level_in', ['J']],
  ['faults do not reach it', 'whole', 'return IN.fault(st.ins, id, v);', "return '';", ['J']],
  ['protection reads the gauge', 'whole', 'level_in: R.now.level_gauge_in, air', 'level_in: st.saw.instruments ? st.saw.instruments.gauges.pzr_level_in : 27, air', ['J']],
  ['time stands still for the gauges', 'whole', 'IN.step(st.ins, dt, r, {', 'IN.step(st.ins, 0, r, {', ['J']],
  ['isolation before its alarm', 'data_containment', 'isolate_psig: 5, clear_psig: 4.5', 'isolate_psig: 2, clear_psig: 1.5', ['J']],
  ['starting points low on boiler water', 'data_whole', 'boiler_lb: 8900', 'boiler_lb: 8450', ['J']],
  ['history left out of the save', 'instruments', 'st.lag[c] = st.lag[c] === undefined ? z : z +', 'st.lag[c] = st.lag[c] === undefined ? z : (st.k = (st.k || 0) + 1, Math.random() * 1e-9) + z +', ['J']]
];
require('./nss_jobs.js')({ file: __filename, name: 'run_nss_instruments', title: 'NS Savannah gauges and alarms, engine step 2', groups: ['U', 'J'], faults: FAULTS, chosen: MUT.select, src: SRC, load: load, suite: suite });
