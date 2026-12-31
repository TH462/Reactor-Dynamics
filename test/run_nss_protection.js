/* run_nss_protection.js: gate for the NS Savannah's scrams, cutouts and interlocks (engines/nss/nss_protection.js), engine step 2.
 * U: the module alone, shown a plant made up here; every trip of the spec's table by its own signal, at its set point from both sides.
 * J: in the joined ship: what the signals do. Set points are typed here again from NSS_ENGINE_SPEC 6, not read from the data file.
 * Every fault in FAULTS must turn a check red and every check must be turned red by some fault. Processes: nss_jobs.js.
 * Run: node test/run_nss_protection.js   (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_protection', 'protection', 'data_containment', 'containment', 'data_radiation', 'radiation', 'data_instruments', 'instruments', 'data_whole', 'whole'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', 'nss_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var TAIL = "(typeof globalThis !== 'undefined' ? globalThis : this)", PSI = 6.894757e-3;
function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) { var s = SRC[f]; if (f === file) s = s.split(from).join(to); new Function('ROOT', s.split(TAIL).join('(ROOT)'))(root); });
  return root.RD.nss;
}
var F = function (c) { return c * 1.8 + 32; }, PSIG = function (p) { return p / PSI - 14.696; };

function suite(N, say, groups) {
  var Q = N.protection, H = N.whole, rec = [], made = {};
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function on(g) { return !groups || groups.indexOf(g) >= 0; }
  /* a plant at rest at 40 MW, every pump at full */
  function calm(x) { return Object.assign({ power: 0.5, P_psig: 1735, hot_f: [515, 515], loop_f: [500, 500], core_f: 508, flow_gpm: [11000, 11000], oil_psig: 3075, level_in: 27, air: 1, drum_psig: 550, cond_psig: -14, pumps: ['full', 'full', 'full', 'full'],
    gates: [{ hot: 1, cold: 1 }, { hot: 1, cold: 1 }], rods_drive: true, rods_safety: true, rods_bottomed: false, dropped: undefined, fast_insert: false }, x); }
  function run(p, v, secs) { var o; for (var i = 0; i < Math.round(secs / 0.1); i++) o = Q.step(p, 0.1, typeof v === 'function' ? v(i * 0.1) : v); return o; }
  function at(x, mode, logic, set) { var p = Q.create({ mode: mode || 'run', logic: logic }); run(p, calm(set), 5); var o = run(p, calm(Object.assign({}, set, x)), 30); return o.scram ? o.first : ''; }
  var p, o, st, r, r0, x, y, i;

  if (on('U')) {
    if (say) console.log('\nU  the module alone');
    ck('U1', 'nothing is in at 40 MW in RUN, nor at 12 MW in START on half speed', at({}) === '' && at({}, 'start', 'coincidence', { power: 0.15, pumps: ['half', 'half', 'half', 'half'], flow_gpm: [5500, 5500] }) === '', 'quiet');
    /* id, signal just inside, signal just outside, first cause, mode */
    [['U2', 'high power in RUN, 96 MW', { power: 95 / 80 }, { power: 97 / 80 }, 'power_run'],
      ['U3', 'high power in START, 16 MW', { power: 15.8 / 80 }, { power: 16.2 / 80 }, 'power_start', 'start', { power: 0.15 }],
      ['U4', 'low pressure, 1,505 psig', { P_psig: 1507 }, { P_psig: 1503 }, 'pressure_low'], ['U5', 'high pressure, 2,000 psig', { P_psig: 1998 }, { P_psig: 2002 }, 'pressure_high'],
      ['U6', 'outlet temperature, 535 F, one loop hot is two channels', { hot_f: [534.5, 515] }, { hot_f: [535.5, 515] }, 'outlet_temp'],
      ['U7', 'low flow, 3,000 gpm on both loops', { flow_gpm: [2900, 11000] }, { flow_gpm: [2900, 2900] }, 'flow_low'], ['U8', 'and not at 3,100', { flow_gpm: [3100, 3100] }, { flow_gpm: [2950, 2950] }, 'flow_low'],
      ['U9', 'rod oil, 2,700 psig', { oil_psig: 2710 }, { oil_psig: 2690 }, 'oil_low'],
      ['U10', 'RUN needs a pump at full speed', { pumps: ['half', 'off', 'full', 'off'] }, { pumps: ['half', 'half', 'half', 'half'] }, 'pump_monitor'],
      ['U11', 'START needs a pump running', { pumps: ['off', 'half', 'off', 'off'] }, { pumps: ['off', 'off', 'off', 'off'] }, 'pump_monitor', 'start', { power: 0.1 }],
      ['U12', 'power for the rod drive', {}, { rods_drive: false }, 'rod_power'], ['U13', 'power for the scram valves', {}, { rods_safety: false }, 'rod_power'],
      ['U14', 'one rod driven in by its own valve scrams the rest; a fast insertion does not', { fast_insert: true }, { dropped: ['C2'] }, 'rod_scrammed']
    ].forEach(function (c) { x = at(c[2], c[5], 0, c[6]); y = at(c[3], c[5], 0, c[6]); ck(c[0], c[1], x === '' && y === c[4], (x || 'quiet') + ', then ' + (y || 'quiet')); });
    /* startup rate, decades a minute, from 1e-5 of full power (channels 5 to 7) and from 1e-8 (3 and 4) */
    function climb(from, dpm, secs, fail) { var p = Q.create({ mode: 'start' }), hold = { pumps: ['half', 'half', 'half', 'half'], flow_gpm: [5500, 5500] }; if (fail) fail(p); run(p, calm(Object.assign({ power: from }, hold)), 2); var o = run(p, function (t) { return calm(Object.assign({ power: from * Math.pow(10, dpm * t / 60) }, hold)); }, secs); return o.first; }
    ck('U15', 'startup rate 2.8 decades a minute, channels 5 to 7', climb(2e-4, 2.7, 10) === '' && climb(2e-4, 2.9, 10) === 'rate', climb(2e-4, 2.7, 10) + ' / ' + climb(2e-4, 2.9, 10));
    ck('U16', 'and from the source, channels 3 and 4, 1 of 2', climb(1e-8, 2.7, 10) === '' && climb(1e-8, 2.9, 10, function (p) { Q.order(p, 'service', { channel: 'CH3', on: false }); }) === 'rate_source', climb(1e-8, 2.9, 10));
    ck('U17', 'off above 5 MW', climb(0.066, 2.9, 5) === '' && climb(0.02, 2.9, 5) === 'rate', climb(0.066, 2.9, 5) || 'quiet');
    /* votes */
    function votes(fail, x, mode, logic) { var p = Q.create({ mode: mode || 'run', logic: logic }); run(p, calm(), 2); fail(p); var o = run(p, calm(x), 30); return o.first; }
    ck('U18', 'one power channel failed high: no scram. With one out of service: scram', votes(function (p) { Q.fault(p, 'CH8', 'high'); }) === '' && votes(function (p) { Q.fault(p, 'CH8', 'high'); Q.order(p, 'service', { channel: 'CH9', on: false }); }) === 'power_run', 'votes');
    ck('U19', 'the failed channel itself taken out: quiet, and the other two still guard, one is enough', votes(function (p) { Q.fault(p, 'CH8', 'high'); Q.order(p, 'service', { channel: 'CH8', on: false }); }) === '' && votes(function (p) { Q.order(p, 'service', { channel: 'CH8', on: false }); Q.fault(p, 'CH9', 'low'); }, { power: 1.3 }) === 'power_run', 'votes');
    ck('U20', 'one outlet temperature failed high: scram in SINGLE, not in COINCIDENCE [spec 9]', votes(function (p) { Q.fault(p, 'outlet_1', 'high'); }) === '' && votes(function (p) { Q.fault(p, 'outlet_1', 'high'); }, {}, 'run', 'single') === 'outlet_temp', 'votes');
    /* lags: 2 s for temperature; the flow lag before the square root */
    p = Q.create({ mode: 'run' }); run(p, calm({ hot_f: [500, 500] }), 5); o = run(p, calm({ hot_f: [600, 600] }), 2); ck('U21', 'outlet temperature lags by 2 s: 63 % after 2 s', Math.abs(o.reads.outlet_1 - 563.2) < 0.5, o.reads.outlet_1.toFixed(1) + ' F');
    p = Q.create({ mode: 'run' }); run(p, calm({ flow_gpm: [10000, 10000] }), 5); o = run(p, calm({ flow_gpm: [0, 0] }), 1.6); ck('U22', 'flow lags by 1.6 s before the root: 61 % after 1.6 s', Math.abs(o.reads.flow_port - 6065) < 30, o.reads.flow_port.toFixed(0) + ' gpm');
    /* the latch */
    p = Q.create({ mode: 'run' }); run(p, calm(), 1); run(p, calm({ P_psig: 1500 }), 1); x = Q.order(p, 'scram_reset'); o = run(p, calm({ P_psig: 1580 }), 1); y = Q.order(p, 'scram_reset'); r = run(p, calm({ P_psig: 1590 }), 1);
    ck('U23', 'low pressure stays in until 1,585; the scram stays in after that, until reset', x !== '' && y !== '' && o.standing.join() === 'pressure_low' && r.scram && r.standing.length === 0, x);
    x = Q.order(p, 'throttle_reset'); y = Q.order(p, 'scram_reset'); o = run(p, calm(), 1); r = Q.order(p, 'throttle_reset'); ck('U24', 'then the scram, and after it the throttle, can be reset, in that order', x !== '' && y === '' && !o.scram && o.throttle_shut && r === '' && !run(p, calm(), 1).throttle_shut, x);
    p = Q.create({ mode: 'run' }); run(p, calm(), 1); o = run(p, calm({ fast_insert: true }), 1); ck('U25', 'a fast insertion shuts the throttle and is no scram', o.throttle_shut && !o.scram, 'yes');
    p = Q.create({ mode: 'run' }); run(p, calm(), 1); Q.order(p, 'scram'); o = run(p, calm(), 0.1); ck('U26', 'the red button', o.first === 'manual' && run(p, calm(), 1).standing.length === 0, o.first);
    /* rods */
    function up(x, prep) { var p = Q.create({ mode: 'start' }); if (prep) prep(p); return run(p, calm(Object.assign({ power: 1e-9, pumps: ['half', 'half', 'half', 'half'], flow_gpm: [5500, 5500] }, x)), 1).no_withdrawal; }
    ck('U27', 'no withdrawal under 1.5 counts a second, with a scram in, or under 600 psig', up({}) === '' && up({ power: 1.4e-12 }) === 'counts' && up({ power: 1.6e-12 }) === '' && up({ P_psig: 1400 }) === 'scram' && up({ power: 1.6e-12 }, function (p) { ['CH1', 'CH2'].forEach(function (c) { Q.order(p, 'service', { channel: c, on: false }); }); }) === 'counts', up({ power: 1.4e-12 }));
    p = Q.create({ mode: 'start' }); run(p, calm({ power: 0.1 }), 1); Q.fault(p, 'pressure', 'low'); run(p, calm({ power: 0.1 }), 1); Q.fault(p, 'pressure', 1700); run(p, calm({ power: 0.1 }), 1); Q.order(p, 'scram_reset'); ck('U28', 'a failed pressure channel trips on its own reading, and mending it lets the reset through', p.scram === null && run(p, calm({ power: 0.1 }), 1).reads.pressure === 1700, 'yes');
    /* pumps */
    var idle = { pumps: ['off', 'off', 'half', 'half'], gates: [{ hot: 1, cold: 0 }, { hot: 1, cold: 1 }], rods_bottomed: true, loop_f: [440, 440], core_f: 440 };
    function ask(x, to, i) { return Q.pumpRefused(Q.create(), i || 0, to || 'half', calm(Object.assign({}, idle, x))); }
    ck('U29', 'first pump of a loop: rods bottomed, cold valve shut, loop within 75 F of the core, hot valve 80 % open', ask({}) === '' && ask({ rods_bottomed: false }) === 'rods' && ask({ gates: [{ hot: 1, cold: 0.5 }, { hot: 1, cold: 1 }] }) === 'cold_valve_open' && ask({ loop_f: [360, 440] }) === 'loop_temperature' && ask({ loop_f: [370, 440] }) === '' && ask({ gates: [{ hot: 0.79, cold: 0 }, { hot: 1, cold: 1 }] }) === 'hot_valve', ask({ rods_bottomed: false }));
    ck('U30', 'temperature waived over 450 F; all waived with the partner running, or from full to half; the hot valve never', ask({ core_f: 455, loop_f: [300, 440] }) === '' && ask({ pumps: ['off', 'half', 'half', 'half'], rods_bottomed: false, gates: [{ hot: 1, cold: 1 }, { hot: 1, cold: 1 }] }) === '' && ask({ pumps: ['full', 'off', 'half', 'half'], rods_bottomed: false }) === '' && ask({ pumps: ['off', 'half', 'half', 'half'], gates: [{ hot: 0.5, cold: 1 }, { hot: 1, cold: 1 }] }) === 'hot_valve', 'yes');
    x = [{ hot: 1, cold: 1 }, { hot: 1, cold: 1 }]; ck('U31', 'to full speed: from half or with the partner running, both valves open', ask({ gates: x }, 'full') === 'not_at_half' && ask({ gates: x, pumps: ['half', 'off', 'half', 'half'] }, 'full') === '' && ask({ gates: x, pumps: ['off', 'half', 'half', 'half'] }, 'full') === '' && ask({ pumps: ['half', 'off', 'half', 'half'] }, 'full') === 'valves_not_open', ask({ gates: x }, 'full'));
    p = Q.create({ mode: 'run' }); y = null; run(p, function (t) { if (p.out.pumps_off[0] && !y) y = [t, p.out.pumps_off[0], p.out.pumps_off[2]]; return calm({ gates: [{ hot: 1, cold: 0.4 }, { hot: 1, cold: 1 }] }); }, 170); ck('U32', 'cold valve not half open within 165 s: both pumps of that loop let go, not the others', y && Math.abs(y[0] - 165) < 0.5 && y[1] === 'cold_valve_late' && !y[2], y && y[0].toFixed(1) + ' s');
    p = Q.create({ mode: 'run' }); run(p, calm(), 1); o = run(p, calm({ gates: [{ hot: 1, cold: 1 }, { hot: 1, cold: 0.99 }] }), 0.1); ck('U33', 'a gate valve starts to close: that loop\'s pumps let go; opening, they run on', !o.pumps_off[0] && o.pumps_off[2] === 'valve_closing' && o.pumps_off[3] === 'valve_closing' && !run(p, calm(), 0.1).pumps_off[2], o.pumps_off[2]);
    /* cutouts */
    p = Q.create({ mode: 'run' }); x = [27, 5.9, 6.5, 7.1].map(function (l) { return run(p, calm({ level_in: l }), 0.2).heaters_cut; }).join(); ck('U34', 'heaters off below 6 in, back at 7; and off when their air is gone', x === 'false,true,true,false' && run(p, calm({ air: 0 }), 0.2).heaters_cut && !run(p, calm({ air: 0 }), 5).scram, x);
    ck('U35', 'dump shut under 410 psig in a drum or over 5 psig in the condenser', !run(p, calm({ drum_psig: 412 }), 0.2).dump_shut && run(p, calm({ drum_psig: 408 }), 0.2).dump_shut && !run(p, calm({ cond_psig: 4 }), 0.2).dump_shut && run(p, calm({ cond_psig: 6 }), 0.2).dump_shut, 'yes');
    ck('U36', 'orders and faults that do not exist are refused', [Q.order(p, 'mode', 'sail'), Q.order(p, 'logic', 1), Q.order(p, 'constructor', 1), Q.order(p, 'service', { channel: 'toString', on: false }), Q.fault(p, 'CH11', 'high'), Q.fault(p, 'CH8', 'wild')].every(Boolean), 'yes');
  }

  function fresh(name) { if (!made[name]) made[name] = H.create({ lineup: name }); return H.clone(made[name]); }
  function ride(st, secs, dt, each) { var r = H.read(st), n = Math.round(secs / dt); for (var i = 0; i < n; i++) { r = H.step(st, dt); if (r.held || (each && each(r, (i + 1) * dt) === false)) break; } return r; }
  function rods(st) { var q = st.core.reactor.rods; return Object.keys(q).map(function (k) { return q[k].height_in; }); }
  if (on('J')) {
    if (say) console.log('\nJ  in the joined ship');
    st = fresh('cold'); r = ride(st, 5, 0.1); ck('J1', 'cold: the low pressure trip is in, from the start, and holds the rods [spec 8]', r.protection.scram && r.protection.first === 'pressure_low' && r.protection.no_withdrawal === 'scram' && H.order(st, 'protection', 'scram_reset') !== '', r.protection.standing.join());
    st = fresh('hot_shutdown'); ['CH1', 'CH2', 'CH3', 'CH4'].forEach(function (c) { H.order(st, 'protection', 'service', { channel: c, on: false }); }); H.order(st, 'core', 'rods', { group: { A: 1 } }); r = ride(st, 5, 0.1);
    ck('J19', 'with no counter in service no rod can be drawn', Math.max.apply(null, rods(st)) === 0 && r.protection.no_withdrawal === 'counts' && !r.protection.scram, r.protection.no_withdrawal);
    st = fresh('hot_shutdown'); H.order(st, 'protection', 'scram'); ride(st, 2, 0.1); H.order(st, 'core', 'rods', { group: { A: 1 } }); ride(st, 5, 0.1); x = Math.max.apply(null, rods(st)); y = H.order(st, 'protection', 'scram_reset'); ride(st, 5, 0.1);
    ck('J2', 'a rod ordered out with a scram in stays in, and comes once it is reset', x === 0 && y === '' && Math.max.apply(null, rods(st)) > 0.5, Math.max.apply(null, rods(st)).toFixed(1) + ' in');
    st = fresh('in_port'); r0 = H.read(st); ride(st, 60, 0.1); ck('J3', 'in port: nothing in', !st.prot.scram && !st.prot.throttle, 'quiet'); x = Math.max.apply(null, rods(st)); H.order(st, 'core', 'rods', { group: { C: 1 } }); y = st.core.reactor.rods.C1.height_in; ride(st, 3, 0.1); ck('J4', 'and rods can be drawn', st.core.reactor.rods.C1.height_in > y + 0.4, y.toFixed(1) + ' to ' + st.core.reactor.rods.C1.height_in.toFixed(1) + ' in');
    x = 0; r = ride(st, 15, 0.1, function (r, t) { x = t + 3; return !r.protection.scram; }); ck('J18', 'drawn on, power passes 16 MW and START scrams her', r.protection.first === 'power_start' && r.core.fission_mw > 14, x.toFixed(1) + ' s, ' + r.core.fission_mw.toFixed(1) + ' MW');
    st = fresh('in_port'); ride(st, 1, 0.1); st.steam.pos.ahead = st.steam.orders.throttle_ahead = 0.6; H.order(st, 'protection', 'scram');      /* wide open: by hand it takes 27 s to shut, tripped 3 */ r = ride(st, 5, 0.1);
    x = Math.max.apply(null, rods(st)) < 0.01 && rods(st).length === 21 && r.core.fission_mw < 1 && r.steam.valves.ahead < 0.01; r = ride(st, 8, 0.1);
    ck('J5', 'the red button: all 21 rods in within 5 s, power gone, throttle shut; the diesels run at 13 s', x && r.services.electric.dg.some(function (g) { return g.running; }), r.core.fission_mw.toFixed(2) + ' MW');
    ride(st, 90, 0.1); H.order(st, 'steam', 'throttle_ahead', 0.1); r = ride(st, 20, 0.1); x = r.steam.valves.ahead; y = H.order(st, 'protection', 'scram_reset') + H.order(st, 'protection', 'throttle_reset'); r = ride(st, 5, 0.1); ck('J6', 'the throttle does not open until both are reset, and then not by itself', x < 0.01 && y === '' && r.steam.valves.ahead < 0.01, 'yes'); H.order(st, 'steam', 'throttle_ahead', 0.1); r = ride(st, 20, 0.1); ck('J7', 'but when ordered', r.steam.valves.ahead > 0.05, r.steam.valves.ahead.toFixed(2));
    st = fresh('in_port'); H.order(st, 'protection', 'mode', 'run'); r = ride(st, 5, 0.1); ck('J8', 'to RUN with every pump at half: scram [spec 6, 11.5], and emergency cooling starts', r.protection.first === 'pump_monitor' && r.aux.emergency_cooling.on, r.protection.first);
    /* oil: rods whose own store is empty stay where they are */
    st = fresh('in_port'); N.aux.fault(st.aux, 'gas_A1', 1); ride(st, 1, 0.1); y = st.core.reactor.rods.A1.height_in; H.order(st, 'protection', 'scram'); ride(st, 5, 0.1); ck('J9', 'a rod with no gas in its accumulator stays out, the rest go in', y > 1 && st.core.reactor.rods.A1.height_in > 1 && st.core.reactor.rods.A2.height_in < 0.01, st.core.reactor.rods.A1.height_in.toFixed(1) + ' in');
    st = fresh('in_port'); ['RH-1', 'RH-2', 'RH-3'].forEach(function (q) { H.order(st, 'services', q, 'off'); }); x = 0; r = ride(st, 300, 0.1, function (r, t) { x = t; return !r.protection.scram; }); ck('J10', 'rod oil pumps off: pressure falls and she scrams by herself, all rods in', r.protection.first === 'oil_low' && (ride(st, 5, 0.1), Math.max.apply(null, rods(st)) < 0.01), x.toFixed(0) + ' s');
    /* air lost: gauges lie, no scram from it; the heaters go off */
    st = fresh('in_port'); H.order(st, 'services', 'NI-9V', 'close'); r = ride(st, 60, 0.1); ck('J11', 'control air lost: no scram by a false reading, heaters cut out [EOP 4, spec 9]', !r.protection.scram && r.services.air.gauges < 0.05 && r.protection.heaters_cut && r.core.now.heater_kW === 0, r.core.now.heater_kW.toFixed(1) + ' kW');
    st = fresh('in_port'); r0 = H.read(st); ck('J12', 'pump refused at the switch, with the reason; the switch has not moved', H.order(st, 'services', 'PS-P1', 'off') === '' && H.order(st, 'services', 'PS-P2', 'off') === '' && (ride(st, 30, 0.1), H.order(st, 'services', 'PS-P1', 'half')) === 'rods' && st.services.el.sw['PS-P1'] === 'off', 'rods');
    st = fresh('in_port'); H.order(st, 'core', 'gates', { stbd: { hot: 'shut' } }); r = ride(st, 3, 0.1); ck('J13', 'a gate valve told to shut stops its loop\'s pumps, the other loop runs on', st.core.orders.pumps.join() === 'half,half,off,off' && r.pump_trip[2] === 'valve_closing' && !r.protection.scram, st.core.orders.pumps.join());
    st = fresh('in_port'); H.order(st, 'core', 'rods', { group: { C: -1 }, drop: ['B1'] }); ride(st, 5, 0.1); ck('J14', 'one rod driven in by its valve scrams the rest', st.prot.scram && st.prot.scram.first === 'rod_scrammed' && Math.max.apply(null, rods(st)) < 0.01, 'yes');
    st = fresh('in_port'); H.fault(st, 'services', 'f_bus', true); r = ride(st, 5, 0.1); ck('J15', 'the "F" bus lost: the rods go in', r.protection.first === 'rod_power' && Math.max.apply(null, rods(st)) < 0.01, r.protection.first);
    st = fresh('in_port'); H.order(st, 'steam', 'dump', 0.3); y = 0; r = ride(st, 300, 0.25, function (r) { y = Math.max(y, r.steam.valves.dump); return !r.protection.dump_shut; }); x = PSIG(r.core.boilers[0].pressure_mpa); ride(st, 20, 0.25); r = H.read(st); ck('J16', 'the dump shuts by itself under 410 psig', y > 0.25 && Math.abs(x - 410) < 5 && r.steam.valves.dump < 0.01, x.toFixed(0) + ' psig');
    st = fresh('in_port'); ride(st, 5, 0.1); x = H.save(st); y = H.restore(x); H.order(st, 'protection', 'scram'); H.order(y, 'protection', 'scram'); ck('J17', 'saved and restored: the same to the last digit', JSON.stringify(ride(st, 5, 0.1)) === JSON.stringify(ride(y, 5, 0.1)), 'text compared');
  }
  return rec;
}
/* what, source, text, new text, groups */
var FAULTS = [
  ["16 MW set 10", "data_protection", "set: 16 / FULL_MW", "set: 10 / FULL_MW", ["U", "J"]],
  ["96 MW set 100", "data_protection", "set: 96 / FULL_MW", "set: 100 / FULL_MW", ["U"]],
  ["16 MW set 20", "data_protection", "set: 16 / FULL_MW", "set: 20 / FULL_MW", ["U"]],
  ["START trip stands in RUN", "data_protection", "id: 'power_start', mode: 'start'", "id: 'power_start', mode: 'run'", ["U"]],
  ["rate trip at 3.5", "data_protection", "votes: 2, nuclear: true, dir: 1, set: 2.8", "votes: 2, nuclear: true, dir: 1, set: 3.5", ["U"]],
  ["source rate trip needs both", "data_protection", "channels: ['CH3', 'CH4'], rate: true, votes: 1", "channels: ['CH3', 'CH4'], rate: true, votes: 2", ["U"]],
  ["rate trip never off", "data_protection", ", off_above: 5 / FULL_MW", "", ["U"]],
  ["low pressure at 1,485", "data_protection", "set: 1505, back: 80", "set: 1485, back: 100", ["U"]],
  ["low pressure clears at 1,510", "data_protection", "set: 1505, back: 80", "set: 1505, back: 5", ["U", "J"]],
  ["high pressure at 2,050", "data_protection", "set: 2000", "set: 2050", ["U"]],
  ["outlet at 540", "data_protection", "set: 535", "set: 540", ["U"]],
  ["one flow channel is enough", "data_protection", "'flow_stbd'], votes: 2", "'flow_stbd'], votes: 1", ["U"]],
  ["low flow at 3,200", "data_protection", "set: 3000", "set: 3200", ["U"]],
  ["low flow at 2,000", "data_protection", "set: 3000", "set: 2000", ["U"]],
  ["oil at 2,600", "data_protection", "set: 2700", "set: 2600", ["U", "J"]],
  ["pump monitor forgets the mode", "protection", "none || (st.mode === 'run' && !full)", "none", ["U", "J"]],
  ["pump monitor blind", "protection", "lost = none || ", "lost = ", ["U"]],
  ["drive power not watched", "protection", "!v.rods_drive || !v.rods_safety", "!v.rods_safety", ["U"]],
  ["safety power not watched", "protection", "!v.rods_drive || !v.rods_safety", "!v.rods_drive", ["U", "J"]],
  ["single rod scram not seen", "protection", "if (v.dropped)", "if (false)", ["U", "J"]],
  ["fast insertion scrams", "protection", "if (st.manual) why.push('manual');", "if (st.manual || v.fast_insert) why.push('manual');", ["U"]],
  ["fast insertion leaves the throttle", "protection", "st.scram || (v.fast_insert && !st.was_fast)", "st.scram", ["U"]],
  ["red button dead", "protection", "id === 'scram') { st.manual = true;", "id === 'scram') { st.manual = false;", ["U", "J"]],
  ["red button sticks", "protection", "    st.manual = false;\n", "", ["U"]],
  ["no tightening of the vote", "protection", "T.nuclear && gone ? 1 : need", "need", ["U"]],
  ["channel out of service still votes", "protection", "if (st.out_of_service[c]) { gone++; delete st.in[k]; return; }", "if (st.out_of_service[c]) gone++;", ["U"]],
  ["SINGLE does nothing", "protection", "st.logic === 'single' && ", "false && ", ["U"]],
  ["one hot channel always scrams", "data_protection", "'outlet_4'], votes: 2", "'outlet_4'], votes: 1", ["U"]],
  ["temperature lags 5 s", "data_protection", "outlet_1: { sees: 'hot_1_f', lag_s: 2", "outlet_1: { sees: 'hot_1_f', lag_s: 5", ["U"]],
  ["flow lagged after the root", "protection", "return v.flow_gpm[0] * Math.abs(v.flow_gpm[0]); case", "return v.flow_gpm[0] * 5000; case", ["U"]],
  ["scram does not latch", "protection", "if (why.length && !st.scram)", "if (!why.length) st.scram = null; if (why.length && !st.scram)", ["U", "J"]],
  ["reset with a trip in", "protection", "if (st.manual || (st.why && st.why.length))", "if (st.manual)", ["U", "J"]],
  ["throttle reset before the scram", "protection", "if (st.scram) return 'scram not reset'; ", "", ["U"]],
  ["counts not needed", "data_protection", "counts: 1.5", "counts: 0", ["U"]],
  ["dead counters count", "protection", "!st.out_of_service[c] && st.reads[c] >=", "st.reads[c] >=", ["U"]],
  ["rods free with a scram in", "protection", "st.scram ? 'scram' : !D.ROD", "!D.ROD", ["U", "J"]],
  ["rods never free", "data_protection", "lift_psig: 600", "lift_psig: 1800", ["U", "J"]],
  ["faults do not stay on the channel", "protection", "if (st.stuck[c] !== undefined) y = st.stuck[c];", "", ["U"]],
  ["hot valve at half", "data_protection", "hot_open: 0.8", "hot_open: 0.4", ["U"]],
  ["rods need not be in", "protection", "if (!v.rods_bottomed) return 'rods';", "", ["U", "J"]],
  ["cold valve may be open", "protection", "if (g.cold > PU.cold_shut) return 'cold_valve_open';", "", ["U"]],
  ["loop within 90 F", "data_protection", "within_f: 75", "within_f: 90", ["U"]],
  ["cold loop never waived", "data_protection", "waived_f: 450", "waived_f: 550", ["U"]],
  ["partner waives nothing", "protection", "if (mate || now !== 'off') return '';", "", ["U"]],
  ["straight to full speed", "protection", "if (now === 'off' && !mate) return 'not_at_half'; ", "", ["U"]],
  ["full speed with a valve shut", "protection", "return g.hot < PU.full_open || g.cold < PU.full_open ? 'valves_not_open' : '';", "return '';", ["U"]],
  ["late valve after 300 s", "data_protection", "cold_s: 165", "cold_s: 300", ["U"]],
  ["late valve stops every pump", "protection", "if (on && code) off[2 * k]", "if (code === 'cold_valve_late') off[2] = code; if (on && code) off[2 * k]", ["U"]],
  ["closing valve not seen", "protection", "code = 'valve_closing'", "code = ''", ["U", "J"]],
  ["heaters cut at 3 in", "data_protection", "heaters_in: 6", "heaters_in: 3", ["U"]],
  ["level channel needs no air", "data_protection", "sees: 'level_in', air: true", "sees: 'level_in'", ["U", "J"]],
  ["dump shuts at 350", "data_protection", "dump_drum_psig: 410", "dump_drum_psig: 350", ["U", "J"]],
  ["dump ignores the condenser", "protection", " || st.reads.condenser > D.CUTOUT.dump_cond_psig", "", ["U"]],
  ["any name is an order", "protection", "    return 'no such order';", "    return '';", ["U"]],
  ["scram moves no rod", "whole", "if (st.sent) o.drop", "if (false) o.drop", ["J"]],
  ["rods go in without oil", "whole", "return can[id].can_scram; });", "return true; });", ["J"]],
  ["scram leaves the throttle", "whole", "throttle_trip: g.throttle_shut,", "throttle_trip: false,", ["J"]],
  ["throttle jumps open at the reset", "whole", "if (g.throttle_shut) {", "if (false) {", ["J"]],
  ["throttle never comes back", "protection", "st.throttle = false; return", "return", ["U", "J"]],
  ["withdrawal not blocked in the ship", "whole", "if (g.no_withdrawal)", "if (false)", ["J"]],
  ["emergency cooling not called", "whole", "sg.start_dk = g.start_dk;", "", ["J"]],
  ["electric plant not told of a scram", "whole", "scram: !!sg.scram, emergency", "scram: false, emergency", ["J"]],
  ["pumps not let go", "whole", "SV.order(st.services, PUMPS[i], 'off'); st.pump_trip", "st.pump_trip", ["J"]],
  ["heater cutout not wired", "whole", "load['heater_' + b] = 0;", "", ["J"]],
  ["heater cutout not in the electric plant", "electric", " * (load[HN[n]] === undefined ? 1 : load[HN[n]])", "", ["J"]],
  ["dump cutout not wired", "whole", "if (g.dump_shut) st.hand.steam.dump = 0;", "", ["J"]],
  ["refusal ignored at the switch", "whole", "return no || SV.order", "return SV.order", ["J"]],
  ["pressure read 300 psi low once she runs", "whole", "P_psig: R.P_mpa / C.psi - C.atm_psi, hot_f", "P_psig: R.P_mpa / C.psi - C.atm_psi - (st.base ? 300 : 0), hot_f", ["J"]],
  ["protection sees START power in tens", "whole", "/ N.data.protection.FULL_MW, P_psig", "/ 8, P_psig", ["J"]],
  ["hand order lost", "whole", "{ st.rods = st.hand.core.rods; delete", "{ delete", ["J"]],
  ["cold starts with the trip cleared", "whole", "    st.settled_mw = kW / 1000;", "    st.prot.scram = null; st.prot.why = []; if (!L.scram) st.prot.in = {}; else st.prot.in = {}, st.prot.stuck.pressure = 1735;\n    st.settled_mw = kW / 1000;", ["J"]],
  ["something kept outside the state", "whole", "st.t += dt;", "st.t += dt; N.seen = (N.seen || 0) + 1; st.header_h += N.seen * 1e-7;", ["J"]]
];
require('./nss_jobs.js')({ file: __filename, name: 'run_nss_protection', title: 'NS Savannah scrams and interlocks, engine step 2', groups: ['U', 'J'], faults: FAULTS, chosen: MUT.select, src: SRC, load: load, suite: suite });
