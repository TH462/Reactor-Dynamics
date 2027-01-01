/* run_nss_whole.js: gate for the NS Savannah in one piece (engines/nss/nss_whole.js), engine step 2: core plant, steam plant, ship,
 * electric plant, cooling water, air and reactor auxiliaries joined. What each part does by itself is tested by its own runner; here:
 * that what one gives the other gets, and that an upset in one goes through the others the way the couplings say (NSS_COUPLINGS.md).
 *
 * LIMITS: [spec n], [EOP n] or [estimate]. The estimates marked "seen" were set after a first look at the trial run, so they guard
 * against change and prove no more. Sums are kept here from what read() tells, against the parts' own books.
 * After the clean run every fault in FAULTS is put in turn into the source; each must turn a check red and every check must be
 * turned red by some fault. A fault replays only the groups named with it.
 * Groups and faults are separate processes, two at a time (NSS_JOBS to change).
 * Run: node test/run_nss_whole.js   (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
if (process.argv.indexOf('--route=__ci_shards_none__') >= 0) { console.log('0 runs, ' + (+process.env.RD_FORK_JOBS || 2) + ' at a time'); process.exit(1); }   /* asked by run_ci_shards.js */
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_protection', 'protection', 'data_containment', 'containment', 'data_radiation', 'radiation', 'data_instruments', 'instruments', 'data_whole', 'whole'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', 'nss_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var TAIL = "(typeof globalThis !== 'undefined' ? globalThis : this)", W = globalThis.RD.pwr2.water, PSI = 6.894757e-3, GPM = 6.30902e-5 * 992, IN = 0.0254;
function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) { var s = SRC[f]; if (f === file) s = s.split(from).join(to); new Function('ROOT', s.split(TAIL).join('(ROOT)'))(root); });
  return root.RD.nss;
}
var F = function (c) { return c * 1.8 + 32; }, PSIG = function (p) { return p / PSI - 14.696; };

function suite(N, say, groups) {
  var H = N.whole, rec = [], made = {};
  function f(v) { return typeof v !== 'number' ? String(v) : Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(2); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function within(id, text, v, lo, hi, unit) { ck(id, text, v >= lo && v <= hi, f(v) + ' (' + lo + ' to ' + hi + ' ' + unit + ')'); }
  function on(g) { return !groups || groups.indexOf(g) >= 0; }
  function fresh(name) { if (!made[name]) made[name] = H.create({ lineup: name }); return H.clone(made[name]); }
  function ride(st, secs, dt, each) { var r = H.read(st), n = Math.round(secs / dt); for (var i = 0; i < n; i++) { r = H.step(st, dt); if (r.held) break; if (each && each(r, (i + 1) * dt) === false) break; } return r; }
  /* pumps to full, then RUN: in START she scrams at 16 MW */
  function sail(st) { ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'].forEach(function (p) { sv(st, p, 'full'); }); ride(st, 1, 0.1); return H.order(st, 'protection', 'mode', 'run'); }
  function drop(st) { H.order(st, 'core', 'rods', { drop: true }); }
  function sv(st, id, pos) { return H.order(st, 'services', id, pos); }
  /* own sums over a ride, from read() alone */
  function sums() { var o = { aux: 0, feed: 0, steam: 0, letdown: 0, first: null }; o.each = function (r, dt) { o.aux += r.aux.net_kgs * dt; o.feed += (r.steam.feed.kgs[0] + r.steam.feed.kgs[1]) * dt; o.steam += r.core.steam_kgs * dt; }; return o; }
  function books(id, what, st, r) {
    var c = H.closure(st), kg = Math.max.apply(null, ['core_kg', 'boilers_kg', 'steam_kg', 'aux_kg', 'contain_kg', 'steam_given_kg', 'blow_given_kg', 'feed_given_kg'].map(function (k) { return Math.abs(c[k]); }));
    var kJ = Math.max.apply(null, ['steam_kJ', 'aux_kJ', 'contain_kJ', 'feed_given_kJ', 'shaft_given_kJ'].map(function (k) { return Math.abs(c[k]); }));
    ck(id, what + ': books of every part and of what is handed over', !r.held && kg < 1e-3 && kJ < 1 && Math.abs(c.core_kJ) < 1000 && Math.abs(c.ship_J) < 10, r.held ? 'STOPPED: ' + r.held_why : f(kg) + ' kg, ' + f(kJ) + ' kJ, core ' + f(c.core_kJ) + ' kJ of 53 million');
  }
  var st, r, r0, x, y, z, i;

  if (on('A')) {
    if (say) console.log('\nA  the starting points');
    st = fresh('in_port'); r0 = H.read(st); r = ride(st, 600, 0.5);
    within('A1', 'in port: reactor power, MW; the spec has 12.5 with a steam feed pump in it [seen]', st.settled_mw, 9, 12.5, 'MW');
    ck('A2', 'left alone 10 min: average within 0.5 F, pressure 15 psi, level 1.5 in, header 10 psi [estimate]', !r.held && Math.abs(r.core.T_avg_c - r0.core.T_avg_c) * 1.8 < 0.5 && Math.abs(r.core.P_mpa - r0.core.P_mpa) / PSI < 15 && Math.abs(r.core.level_in - r0.core.level_in) < 1.5 && Math.abs(r.core.header_mpa - r0.core.header_mpa) / PSI < 10,
      f((r.core.T_avg_c - r0.core.T_avg_c) * 1.8) + ' F, ' + f((r.core.P_mpa - r0.core.P_mpa) / PSI) + ' psi, ' + f(r.core.level_in - r0.core.level_in) + ' in, ' + f((r.core.header_mpa - r0.core.header_mpa) / PSI) + ' psi');
    ck('A3', 'and the steam side: boiler water within 2 %, deaerator 5 in, vacuum 0.1 in Hg, seal tank 3 in [estimate]', r.core.boilers.every(function (b, k) { return Math.abs(b.water_kg / r0.core.boilers[k].water_kg - 1) < 0.02; }) && Math.abs(r.steam.deaerator.level_in - r0.steam.deaerator.level_in) < 5 && Math.abs(r.steam.condenser.vacuum_inHg - r0.steam.condenser.vacuum_inHg) < 0.1 && Math.abs(r.aux.surge_tank.level_m - r0.aux.surge_tank.level_m) / IN < 3,
      f(r.core.boilers[0].water_kg / r0.core.boilers[0].water_kg) + ', ' + f(r.steam.deaerator.level_in - r0.steam.deaerator.level_in) + ' in, ' + f(r.steam.condenser.vacuum_inHg) + ' in Hg, ' + f((r.aux.surge_tank.level_m - r0.aux.surge_tank.level_m) / IN) + ' in');
    ck('A4', 'both turbine generators carry the ship, 1,300 kW in port [spec 5.7; est 200]', Math.abs(r.steam.tg.kW[0] + r.steam.tg.kW[1] - 1300) < 200 && r.services.electric.dg.every(function (g) { return !g.running; }), f(r.steam.tg.kW[0] + r.steam.tg.kW[1]) + ' kW');
    books('A5', 'in port', st, r);
    st = fresh('hot_shutdown'); r0 = H.read(st); r = ride(st, 600, 0.5);
    ck('A6', 'hot shutdown: 508 F, 1,735 psig, rods in, on the diesels [spec 8]', Math.abs(F(r0.core.T_avg_c) - 508) < 1 && Math.abs(PSIG(r0.core.P_mpa) - 1735) < 10 && r.core.thermal_mw < 0.2 && r.services.electric.dg.every(function (g) { return g.closed; }) && r.services.electric.volts[0] > 440, f(F(r0.core.T_avg_c)) + ' F, ' + f(PSIG(r0.core.P_mpa)) + ' psig, ' + f(r.core.thermal_mw) + ' MW');
    /* by hand: out go letdown 1,251 kW, steam 352, losses 8; in come pumps 75, feed 74, decay heat 43, heaters 8: 1,411 kW, 4.8 million Btu/hr net.
     * 63,200 lb of primary and 17,000 of boiler water hold 96,000 Btu/F, steel 41,000 of which the 28,000 of the thick vessel lag behind */
    within('A7', 'it cools by its letdown, steam and losses, by hand 35 to 44 F an hour', (r0.core.T_avg_c - r.core.T_avg_c) * 1.8 * 6, 33, 47, 'F/hr'); books('A8', 'hot shutdown', st, r);
    st = fresh('cold'); r0 = H.read(st); r = ride(st, 600, 0.5);
    ck('A9', 'cold: 150 F, 125 psig, 46 in, two pumps a loop at half, no feed [spec 8]', Math.abs(F(r0.core.T_avg_c) - 150) < 1 && Math.abs(PSIG(r0.core.P_mpa) - 125) < 5 && Math.abs(r0.core.level_in - 46) < 1 && st.core.orders.pumps.join() === 'half,half,half,half' && r.steam.feed.kgs[0] === 0, f(F(r0.core.T_avg_c)) + ' F, ' + f(PSIG(r0.core.P_mpa)) + ' psig, ' + f(r0.core.level_in) + ' in');
    ck('A10', 'and stands: within 3 F and 5 psi in 10 min [estimate]', !r.held && Math.abs(r.core.T_avg_c - r0.core.T_avg_c) * 1.8 < 3 && Math.abs(r.core.P_mpa - r0.core.P_mpa) / PSI < 5, f((r.core.T_avg_c - r0.core.T_avg_c) * 1.8) + ' F'); books('A11', 'cold', st, r);
    x = ['in_port', 'hot_shutdown', 'cold'].map(function (n) { return H.read(fresh(n)).core.boilers.map(function (b) { return b.gauge_in; }); }); ck('A12', 'boiler level starts on the ship\'s program, -9.5 in, clear of the -11.5 in alarm [record 15.1]', x.every(function (p) { return p.every(function (v) { return Math.abs(v + 9.5) < 0.5; }); }), x.map(function (p) { return f(p[0]); }).join(', ') + ' in');
    st = fresh('at_sea'); r0 = H.read(st);
    ck('A13', 'at sea: 110 rpm and 22 knots [NS_SAVANNAH 11] near 70 MW, in RUN, pumps at full, both main feed pumps, bridge order full ahead', Math.abs(r0.ship.rpm - 110) < 2 && Math.abs(r0.ship.knots - 22) < 0.5 && Math.abs(r0.core.thermal_mw - 70) < 3 && Math.abs(F(r0.core.T_avg_c) - 508) < 1 && st.prot.mode === 'run' && st.core.orders.pumps.join() === 'full,full,full,full' && st.steam.orders.main_feed.join() === 'true,true' && r0.ship.bell.order === 'full' && r0.ship.bell.direction === 'ahead', f(r0.ship.rpm) + ' rpm, ' + f(r0.ship.knots) + ' knots, ' + f(r0.core.thermal_mw) + ' MW, ' + r0.ship.bell.order);
    r = ride(st, 600, 0.5); ck('A14', 'and she runs on with nobody at the board: 1 MW, 1 F, 0.5 rpm, half an inch of boiler water, no window lit in 10 min [estimate]', !r.held && Math.abs(r.core.thermal_mw - r0.core.thermal_mw) < 1 && Math.abs(r.core.T_avg_c - r0.core.T_avg_c) * 1.8 < 1 && Math.abs(r.ship.rpm - r0.ship.rpm) < 0.5 && r.core.boilers.every(function (b, k) { return Math.abs(b.gauge_in - r0.core.boilers[k].gauge_in) < 0.5; }) && r.instruments.lit.length === 0, f(r.core.thermal_mw) + ' MW, ' + f(r.ship.rpm) + ' rpm, ' + f(r.core.boilers[0].gauge_in - r0.core.boilers[0].gauge_in) + ' in, windows ' + r.instruments.lit.join()); books('A15', 'at sea', st, r);
  }

  if (on('E')) {
    if (say) console.log('\nE  power, water and air (couplings 11, 12)');
    st = fresh('in_port'); r0 = H.read(st); H.fault(st, 'services', 'tg_1', true); r = ride(st, 300, 0.1);
    ck('E1', 'one generator lost: the plant runs on, diesels help, the pumps never stop [coupling 12]', !r.held && r.core.flow_frac > 0.9 * r0.core.flow_frac && r.services.electric.volts.every(function (v) { return v > 440; }) && r.services.electric.dg.some(function (g) { return g.closed; }) && r.aux.seals.dp_mpa / PSI > 40, f(r.core.flow_frac / r0.core.flow_frac) + ' of its flow, seals ' + f(r.aux.seals.dp_mpa / PSI) + ' psi');
    ck('E2', 'its steam is no longer drawn', r.steam.flows.tg1_kgs === 0 && r.core.steam_kgs < 0.8 * r0.core.steam_kgs, f(r0.core.steam_kgs) + ' to ' + f(r.core.steam_kgs) + ' kg/s'); books('E3', 'one generator lost', st, r);
    /* everything: both generators, both diesels in manual, the emergency diesel too */
    st = fresh('in_port'); ['tg_1', 'tg_2', 'edg'].forEach(function (g) { N.services.fault(st.services, g, true); }); ['dg_1', 'dg_2'].forEach(function (g) { sv(st, g, 'manual'); }); H.order(st, 'core', 'heaters', 1); drop(st);
    x = JSON.stringify(st.services.el.sw); y = 0; z = sums(); var m0 = st.core.ledger.other_kg; r = ride(st, 300, 0.1, function (r) { z.each(r, 0.1); y = Math.max(y, r.steam.feed.kgs[0]); });
    ck('E4', 'no power at all: primary pumps, seal water, feed and heaters stop; no switch has moved', st.core.orders.pumps.join() === 'off,off,off,off' && r.aux.seals.in_kgs === 0 && r.steam.feed.kgs[0] === 0 && st.core.orders.heaters.every(function (h) { return h === 0; }) && JSON.stringify(st.services.el.sw) === x, st.core.orders.pumps.join() + ', feed ' + f(r.steam.feed.kgs[0]));
    ck('E5', 'the core goes on being cooled by its own draught [coupling 8]', r.core.flow_frac > 0.001 && F(r.core.T_out_c) < 560, f(100 * r.core.flow_frac) + ' % flow, ' + f(F(r.core.T_out_c)) + ' F out');
    H.order(st, 'core', 'gates', { port: { hot: 'shut', cold: 'shut' } }); r = ride(st, 60, 0.5); ck('E6', 'a gate valve does not move without power', r.core.loop.loops[0].gate_hot === 1 && r.core.loop.loops[0].gate_cold === 1, f(r.core.loop.loops[0].gate_hot)); books('E7', 'no power', st, r);
    /* air */
    st = fresh('in_port'); r0 = H.read(st); sv(st, 'NI-9V', 'close'); z = sums(); m0 = st.core.ledger.other_kg; r = ride(st, 300, 0.1, function (r) { z.each(r, 0.1); });
    ck('E8', 'control air lost: letdown shut, feed valves shut, the spare charge pump starts by itself, level rises [EOP 4, coupling 11]', r.aux.letdown.flow_kgs === 0 && r.steam.feed.kgs[0] < 0.01 && r.services.electric.motors['SL-P3'].running && r.core.level_in > r0.core.level_in + 5 && r.services.air.lost, 'level up ' + f(r.core.level_in - r0.core.level_in) + ' in');
    ck('E9', 'the water that raised it is what the seals let in, kg apart', Math.abs(z.aux - st.way.flows.reduce(function (a, w) { return a + w.kg; }, 0) - (st.core.ledger.other_kg - m0) + r0.aux.net_kgs * 0.5) < 0.05, f(z.aux) + ' and ' + f(st.core.ledger.other_kg - m0)); books('E10', 'air lost', st, r);
    /* cooling water */
    st = fresh('in_port'); x = H.read(st).services.coolers.letdown.heat_kW; r = ride(st, 60, 0.1); ck('E11', 'the cooling water carries what letdown and seals give, kW', Math.abs(r.services.coolers.letdown.heat_kW - r.aux.heat_kW.letdown) < 10 && r.aux.heat_kW.letdown > 1000 && Math.abs(r.services.coolers.seal.heat_kW - r.aux.heat_kW.seal) < 5, f(r.services.coolers.letdown.heat_kW) + ', ' + f(r.services.coolers.seal.heat_kW));
    sv(st, 'CW-P3', 'off'); r = ride(st, 300, 0.1); ck('E12', 'fresh cooling water pump off: letdown comes through hot [EOP 5]', F(r.aux.letdown.temp_c) > 130, f(F(r.aux.letdown.temp_c)) + ' F');
    A = N.aux; st = fresh('in_port'); A.fault(st.aux, 'false_isolation', true); r = ride(st, 60, 0.1); ck('E13', 'containment isolated: the cooling water system is told', r.aux.isolate && r.aux.letdown.flow_kgs === 0 && !r.services.coolers.letdown.cooled, f(r.services.coolers.letdown.flow_kgs) + ' kg/s');
    /* the port pump alone, with air and power: steam on the turbine generators is lost next */
    st = fresh('in_port'); r0 = H.read(st); sv(st, 'PFP', 'off'); r = ride(st, 20, 0.1); ck('E14', 'port feed pump switched off: no feed, air and power still there', r0.steam.feed.kgs[0] > 1 && r.steam.feed.kgs[0] < 0.01 && !r.services.air.lost && r.services.electric.volts[0] > 440, f(r0.steam.feed.kgs[0]) + ' to ' + f(r.steam.feed.kgs[0]) + ' kg/s');
    H.order(st, 'core', 'stop_open', [0, 0]); r = ride(st, 180, 0.1); ck('E15', 'both boiler stops shut: the generators lose their steam and the diesels take over', r.services.electric.tg.every(function (g) { return g.kW === 0; }) && r.services.electric.dg.some(function (g) { return g.closed && g.kW > 50; }), 'header ' + f(PSIG(r.core.header_mpa)) + ' psig'); books('E16', 'no steam', st, r);
    st = fresh('in_port'); r0 = H.read(st); x = H.fault(st, 'leak', 'cw_kgs', 5); r = ride(st, 60, 0.1); ck('E17', 'a leak of cooling water reaches that system; an unknown leak is refused', x === '' && H.fault(st, 'leak', 'soup', 1) !== '' && r.services.cooling.tank_level_m < r0.services.cooling.tank_level_m - 0.01, f(r0.services.cooling.tank_level_m / IN) + ' to ' + f(r.services.cooling.tank_level_m / IN) + ' in');
  }
  var A;

  if (on('S')) {
    if (say) console.log('\nS  steam, ship and reactor (couplings 1, 5, 9)');
    st = fresh('in_port'); r0 = H.read(st); sail(st); H.order(st, 'ship', 'brake', 0); H.order(st, 'steam', 'main_feed', [true, false]); H.order(st, 'steam', 'throttle_ahead', 0.12); H.order(st, 'steam', 'feed_valve', [0.14, 0.14]);
    x = 0; z = sums(); m0 = st.steam.ledger.steam_kg; r = ride(st, 300, 0.1, function (r) { z.each(r, 0.1); });
    ck('S1', 'throttle opened, no rod moved: steam, then power follow, temperature falls [couplings 1, 9]', r.core.thermal_mw > r0.core.thermal_mw + 5 && r.core.T_avg_c < r0.core.T_avg_c - 1 && r.core.header_mpa < r0.core.header_mpa, f(r0.core.thermal_mw) + ' to ' + f(r.core.thermal_mw) + ' MW, ' + f(F(r0.core.T_avg_c)) + ' to ' + f(F(r.core.T_avg_c)) + ' F');
    ck('S2', 'the shaft turns and she gathers way', r.ship.rpm > 20 && r.ship.knots > 2, f(r.ship.rpm) + ' rpm, ' + f(r.ship.knots) + ' knots');
    ck('S3', 'steam told by the boilers is what the steam plant booked, kg apart', Math.abs(z.steam - (st.steam.ledger.steam_kg - m0)) < 0.01, f(z.steam) + ' kg'); books('S4', 'getting under way', st, r);
    /* water of the whole ship, summed from the parts: only seal and tank losses, sea makeup and the open tanks may move it */
    H.order(st, 'steam', 'throttle_ahead', 0); r = ride(st, 60, 0.1); ck('S5', 'throttle shut again: pressure rises, power comes back', r.core.header_mpa / PSI > 600 && r.steam.flows.main_turbine_kgs < 0.01, f(r.core.header_mpa / PSI) + ' psia');
    st = fresh('in_port'); r0 = H.read(st); H.order(st, 'core', 'relief', 0); drop(st); r = ride(st, 120, 0.1); ck('S6', 'scram with the generators left on: they cool her down [coupling 1]', r.core.fission_mw < 0.5 && r.core.T_avg_c < r0.core.T_avg_c - 3, f(F(r.core.T_avg_c)) + ' F after 2 min'); books('S7', 'scram', st, r);
    st = fresh('in_port'); ['PS-P1', 'PS-P2'].forEach(function (p) { sv(st, p, 'off'); }); H.order(st, 'core', 'gates', { port: { hot: 'shut', cold: 'shut' } }); r = ride(st, 300, 0.5); ck('S8', 'one loop shut: its own pressure, and makeup still goes into it [coupling 7]', r.core.loop.loops[0].split && Math.abs(r.core.loop.loops[0].P - r.core.P_mpa) / PSI > 5 && r.aux.makeup.main_kgs >= 0 && r.core.loop.loops[1].flow > 100, f((r.core.loop.loops[0].P - r.core.P_mpa) / PSI) + ' psi apart'); books('S9', 'one loop shut', st, r);
    st = fresh('in_port'); A = N.aux; ['DK-P1', 'DK-P2'].forEach(function (p) { sv(st, p, 'auto'); }); H.order(st, 'aux', 'DK-25V', 'open'); H.order(st, 'aux', 'emergency_cooling', 'start'); r = ride(st, 60, 0.1);
    ck('S10', 'emergency cooling: called, powered, and its spray reaches the pressurizer', r.services.electric.motors['DK-P2'].running && r.aux.emergency_cooling.cooler_kW > 500 && r.core.now.spray_kgs === 0 && st.core.owed.aux_kg > 0.01, f(r.aux.emergency_cooling.cooler_kW) + ' kW, ' + f(st.core.owed.aux_kg / 0.1) + ' kg/s'); books('S11', 'emergency cooling', st, r);
    /* own sum of what the auxiliaries were billed, while the leg cools */
    st = fresh('in_port'); drop(st); z = 0; y = 0; m0 = st.core.ledger.other_kJ; for (i = 0; i < 600; i++) { st.way.flows.forEach(function (w) { z += w.kg * (w.h === undefined ? w.paid : w.h); y += Math.abs(w.kg); }); r = H.step(st, 0.1); }
    ck('S12', 'what water leaving and entering the primary carried, billed against the loop\'s own count [20 kJ]', y > 50 && Math.abs(z - (st.core.ledger.other_kJ - m0)) < 20, f(z) + ' and ' + f(st.core.ledger.other_kJ - m0) + ' kJ');
    st = fresh('in_port'); H.order(st, 'core', 'blowdown', 0.5); r = ride(st, 60, 0.1); y = r.core.now.boilers[0].blowdown_kgs + r.core.now.boilers[1].blowdown_kgs; ck('S13', 'blowdown opened: it reaches the steam plant', y > 0.05 && Math.abs(st.steam.ledger.blow_kg - st.core.ledger.drain_kg) < 1e-6, f(y) + ' kg/s, ' + f(st.steam.ledger.blow_kg - st.core.ledger.drain_kg) + ' kg apart'); books('S14', 'blowdown', st, r);
  }

  if (on('G')) {
    if (say) console.log('\nG  method');
    var story = [0.02, 0.1, 0.5].map(function (dt) {
      var st = fresh('in_port'), r; sail(st); H.order(st, 'ship', 'brake', 0); H.order(st, 'steam', 'main_feed', [true, false]); H.order(st, 'steam', 'throttle_ahead', 0.1); H.order(st, 'steam', 'feed_valve', [0.14, 0.14]);
      ride(st, 60, dt); N.services.fault(st.services, 'tg_1', true); r = ride(st, 60, dt); return [F(r.core.T_avg_c), PSIG(r.core.P_mpa), r.core.level_in, PSIG(r.core.header_mpa), r.core.thermal_mw, r.ship.rpm, r.steam.deaerator.level_in, r.aux.surge_tank.level_m / IN];
    }), lim = [0.3, 5, 0.3, 5, 0.4, 0.5, 0.5, 0.2];
    x = lim.map(function (l, k) { var v = story.map(function (s) { return s[k]; }); return Math.max.apply(null, v) - Math.min.apply(null, v); });
    ck('G1', 'the same ride at 0.02, 0.1 and 0.5 s: F, psi, in, psi, MW, rpm, in, in apart [estimate]', x.every(function (v, k) { return v < lim[k]; }), x.map(f).join(', '));
    st = fresh('in_port'); r0 = H.read(st); [0.02, 0.5, 0.1, 0.3].forEach(function (dt) { for (var i = 0; i < 40; i++) r = H.step(st, i % 3 ? dt : 0.5 - dt / 2); }); books('G2', 'steps of changing length', st, r);
    st = fresh('in_port'); ride(st, 20, 0.1); x = H.save(st); y = H.restore(x); r = ride(st, 30, 0.1); z = ride(y, 30, 0.1); ck('G3', 'saved, restored and run on: the same to the last digit', JSON.stringify(r) === JSON.stringify(z) && H.save(st) === H.save(y), 'text compared');
    st = fresh('in_port'); x = H.save(st);
    ck('G4', 'what one part decides for another cannot be ordered, nor what does not exist', H.order(st, 'core', 'pumps', []) !== '' && H.order(st, 'steam', 'tg_kw', [0, 0]) !== '' && H.order(st, 'core', 'nonsense', 1) !== '' && H.order(st, 'steam', 'toString', 1) !== '' && H.order(st, 'galley', 'x', 1) !== '' && H.order(st, 'ship', 'rudder', 1) !== '' && H.save(st) === x, 'yes');
  }

  /* what the review of 2026-12-31 found: things that vanished, or ran on nothing, between the parts */
  /* a boiler's feed line torn (EOP 3; SA1 p 102, Figure 23). Seen first, then written, but for the signs, which are the procedure's */
  if (on('F')) {
    var KLB = 3600 / 453.59237, V = N.data.whole.FEED_LINE;
    st = fresh('in_port'); x = H.save(st); y = [{ in2: 12 }, { in2: -1 }, { in2: NaN }, { in2: '5' }, null].map(function (v) { return H.fault(st, 'feed_line', 'port', v); }).concat(H.fault(st, 'feed_line', 'header', { in2: 1 }), H.fault(st, 'feed_line', 'port', { in2: 1, inside: 'no' }), H.order(st, 'core', 'feed_back_kgs', [9, 0]));
    ck('F1', 'no hole wider than the pipe (4 in, 11.5 in2), of no size, or in no place; none by an order', y.every(function (w) { return w !== ''; }) && H.save(st) === x && H.fault(st, 'feed_line', 'stbd', { in2: 11.5 }) === '', y.join('|'));
    var runs = [0.1, 0.5].map(function (dt) { var s = fresh('in_port'), b0 = H.read(s), o = { out: 0, met: 0, at: {} }, i0 = null; ride(s, 5, dt); i0 = H.read(s).instruments.channels || {}; o.c0 = s.contain.in.water; H.fault(s, 'feed_line', 'port', { in2: 11.5, inside: true }); o.m0 = H.read(s).core.boilers.map(function (b) { return b.water_kg + b.steam_kg; }); o.st = 0; o.ground = H.read(s).core.now.boilers[0].steam_kgs;
      o.r = ride(s, 30, dt, function (r, t) { var u = r.core.now.boilers[0]; if (!o.first) o.first = r.feed_line[0].spilt_kgs; o.out += r.feed_line[0].spilt_kgs * dt; o.met += r.feed_line[0].metered_kgs * dt; o.st += (u.steam_kgs + u.blowdown_kgs + u.safety_kgs) * dt; if (Math.abs(t - 10) < 1e-6) o.at = { met: r.feed_line[0].metered_kgs, steam: u.steam_kgs, lvl: r.core.boilers[0].level_in }; }); o.m = o.r.core.boilers.map(function (b) { return b.water_kg + b.steam_kg; }); o.s = s; o.cl = H.closure(s); return o; }), q = runs[0];
    ck('F2', 'torn inside: the port drum empties backward through it, starboard keeps its water, kg in 30 s', q.m0[0] - q.m[0] > 1300 && q.m0[0] - q.m[0] < 1900 && Math.abs(q.m0[1] - q.m[1]) < 100, f(q.m0[0] - q.m[0]) + ' and ' + f(q.m0[1] - q.m[1]));
    ck('F3', '...nothing lost on the way: out of the hole = pumped + drum\'s loss - steam, kg', Math.abs(q.out - (q.met + q.m0[0] - q.m[0] - q.st)) < 0.02 * q.out, f(q.out) + ' out');
    ck('F4', '...it all goes into containment, and the books close', q.r.containment.pressure_mpa / PSI - 14.696 > 18 && q.r.containment.pressure_mpa / PSI - 14.696 < 28 && ['boilers_kg', 'feed_given_kg', 'feed_given_kJ', 'steam_kg', 'steam_kJ', 'contain_kg', 'contain_kJ'].every(function (k) { return Math.abs(q.cl[k]) < 0.01; }) && Math.abs(q.cl.core_kJ) < 500, f(q.cl.core_kJ) + ' kJ, ' + f(q.r.containment.pressure_mpa / PSI - 14.696) + ' psig');
    st = fresh('in_port'); r = H.read(st); x = [r.core.boilers[0].level_in]; r = ride(st, 1, 0.1); x.push(r.core.now.boilers[0].steam_kgs); H.fault(st, 'feed_line', 'port', { in2: 0.3, inside: true }); r = ride(st, 60, 0.1); y = r.core.now.boilers[0].steam_kgs; z = r.feed_line[0].metered_kgs;
    ck('F5', '[EOP 3 C.1.b] a small hole: steam flow little changed, feed still as much as steam, and the level falls; a full one: the feed meter goes up', Math.abs(y / x[1] - 1) < 0.15 && z >= y && r.core.boilers[0].level_in < x[0] - 2.5 && q.at.met > 1.35 * z, f(z) + ' fed, ' + f(y) + ' steam (was ' + f(x[1]) + '), level ' + f(x[0]) + ' to ' + f(r.core.boilers[0].level_in) + ' in; full: ' + f(q.at.met) + ' kg/s');
    ck('F6', 'the hole passes boiling water at its critical flow, kg/s per m2 [estimate, seen]', q.first / (V.in2 * IN * IN) > 14000 && q.first / (V.in2 * IN * IN) < 19000, f(q.first / (V.in2 * IN * IN)));
    ck('F7', 'steps of 0.1 and 0.5 s agree on the water left', Math.abs(runs[1].m[0] / q.m[0] - 1) < 0.01, f(q.m[0]) + ' and ' + f(runs[1].m[0]));
    st = H.clone(q.s); r = ride(st, 90, 0.25); y = r.core.now.boilers[0]; ck('F8', 'then the drum\'s pipe comes dry: steam follows, slower than water did', y.back_kgs > 3 && y.back_kgs < 20 && y.back_kW / y.back_kgs > 2500, f(y.back_kgs) + ' kg/s at ' + f(y.back_kW / y.back_kgs) + ' kJ/kg');
    z = [true, false].map(function (inside) { var s = fresh('in_port'); H.fault(s, 'feed_line', 'port', { in2: 11.5, inside: inside }); ride(s, 10, 0.1); s.feed_stop = [false, true]; if (inside) H.order(s, 'steam', 'feed_valve', [0, s.steam.orders.feed_valve[1]]); var c = s.contain.in.water; r = ride(s, 20, 0.1); return { back: r.core.now.boilers[0].back_kgs, met: r.feed_line[0].metered_kgs, kg: r.core.boilers[0].water_kg, c: s.contain.in.water - c }; });
    ck('F9', '[EOP 3 C.3] stop shut: a hole behind it goes on emptying the drum, one before it no longer, and there the pumps go on', z[0].back > 20 && z[0].met < 0.01 && z[1].back === 0 && z[1].met > 3 && z[1].kg > z[0].kg + 500 && Math.abs(z[1].c) < 1, JSON.stringify(z));
    st = fresh('in_port'); H.fault(st, 'feed_line', 'port', { in2: 0.02 }); r = ride(st, 20, 0.1); ck('F10', 'a small hole takes part of the feed, and the rest still reaches the drum', r.core.now.boilers[0].back_kgs === 0 && r.core.now.boilers[0].feed_kgs > 0.3 && r.feed_line[0].spilt_kgs > 0.3, f(r.feed_line[0].spilt_kgs) + ' lost, ' + f(r.core.now.boilers[0].feed_kgs) + ' fed');
    st = fresh('in_port'); H.fault(st, 'feed_line', 'port', { in2: 5, inside: true }); ride(st, 5, 0.1); y = H.restore(H.save(st)); ride(st, 5, 0.1); ride(y, 5, 0.1); x = H.save(st) === H.save(y); H.fault(st, 'feed_line', 'port', { in2: 0 }); r = ride(st, 1, 0.1);
    z = JSON.parse(H.save(fresh('in_port'))); ['feed_torn', 'feed_stop', 'feed_line', 'feed_spilt_kg', 'feed_spilt_kJ'].forEach(function (k) { delete z[k]; }); try { z = H.restore(JSON.stringify(z)); ride(z, 1, 0.1); z = H.fault(z, 'feed_line', 'port', { in2: 1 }) === '' && !ride(z, 1, 0.1).held; } catch (e) { z = e.message; }
    ck('F11', 'saved with the hole open: the same ride; mended: nothing more is lost; a save from before runs on and can break', x && r.core.now.boilers[0].back_kgs === 0 && r.feed_line[0].spilt_kgs === 0 && z === true, [x, r.feed_line[0].spilt_kgs, z].join('|'));
    y = [[true, 0], [false, 0], [true, 1], [false, 1]].map(function (v) { var s = fresh('cold'), b, low = 0; ride(s, 1, 0.1); s.feed_stop = [!v[1], true]; b = H.read(s).core.boilers[0]; b = b.water_kg + b.steam_kg; H.fault(s, 'feed_line', 'port', { in2: 5, inside: v[0] }); var q = ride(s, 30, 0.1, function (r) { low = Math.min(low, r.feed_line[0].spilt_kgs); }), e = q.core.boilers[0]; return [e.water_kg + e.steam_kg - b, low, s.steam.drum[0] - (v[0] ? s.contain.P : 0.101325)]; });
    ck('F12', 'cold, the drum under the pressure outside, no pump: the hole gives the boiler nothing, and stands at the pressure of its own room', y.every(function (v) { return v[0] < 0.5 && v[1] > -1e-9 && Math.abs(v[2]) < 1e-3; }), JSON.stringify(y));
    st = fresh('in_port'); ride(st, 1, 0.1); y = st.contain.in.water; z = st.contain.in.kJ; H.fault(st, 'feed_line', 'stbd', { in2: 2, inside: true }); x = [0, 0, 0]; r = ride(st, 60, 0.1, function (r) { var u = r.core.now.boilers[1], m = r.feed_line[1].metered_kgs; x[0] += r.feed_line[1].spilt_kgs * 0.1; x[1] += (m * r.steam.feed.h + u.back_kW) * 0.1; x[2] += r.feed_line[0].spilt_kgs; }); y = st.contain.in.water - y; z = st.contain.in.kJ - z;
    ck('F13', 'to starboard: that drum empties, port keeps its water, and containment gets what was spilt, kg and kJ', x[0] > 500 && x[2] === 0 && Math.abs(y / x[0] - 1) < 0.01 && Math.abs(z / x[1] - 1) < 0.015 && r.core.boilers[1].level_in < r.core.boilers[0].level_in - 3, f(x[0]) + ' and ' + f(y) + ' kg, ' + f(x[1] / 1000) + ' and ' + f(z / 1000) + ' MJ');
    st = fresh('in_port'); ride(st, 1, 0.1); st.feed_stop = [false, true]; H.fault(st, 'feed_line', 'port', { in2: 0.3 }); r = ride(st, 20, 0.1); y = 0.3 * IN * IN * globalThis.RD.pwr2.break_.chokedFlux(r.steam.feed.h, st.steam.drum[0], 0.101325, false);
    ck('F14', 'the stop shut before the line tore: the pumps still feed the hole, at the critical flow for its size and the pressure their valve sees', r.feed_line[0].metered_kgs > 3 && Math.abs(r.feed_line[0].metered_kgs / y - 1) < 0.03, f(r.feed_line[0].metered_kgs) + ' and ' + f(y) + ' kg/s');
  }
  if (on('N')) {
    if (say) console.log('\nN  nothing for nothing');
    var bus = function (r) { return r.services.electric.tg.reduce(function (a, g) { return a + g.kW; }, 0); }, made2 = function (r) { return r.steam.tg.kW[0] + r.steam.tg.kW[1]; };
    st = fresh('in_port'); sv(st, 'ACP-1', 'off'); x = -15; r = ride(st, 300, 0.25, function (q) { x = Math.max(x, PSIG(q.steam.aux_condensers[0].pressure_mpa)); });
    ck('N1', 'no sea water to the generators\' condensers: both trip on back pressure, the diesels carry her [SA1 p 378; set point estimate]', r.services.electric.tg.every(function (g) { return g.tripped === 'back pressure' && g.kW === 0; }) && r.services.electric.volts.every(function (v) { return v > 440; }) && x < 0, r.services.electric.tg[0].tripped + ', most ' + f(x) + ' psig');
    st = fresh('in_port'); sv(st, 'tg_1', 'stop'); ['exhaust_tg_1', 'exhaust_tg_2'].forEach(function (n) { H.fault(st, 'services', 'sense:' + n, 'low'); }); sv(st, 'ACP-1', 'off'); x = y = 0;
    r = ride(st, 600, 0.25, function (q) { x += bus(q) * 0.25; y += made2(q) * 0.25; }); z = H.closure(st).tg_given_kJ;
    ck('N2', 'one set on a trip that does not see it: at its limit, and the bus gets what the steam makes and no more, kJ', bus(r) > 100 && Math.abs(bus(r) / r.steam.tg.can_kW[1] - 1) < 0.01 && bus(r) < 1300 && Math.abs(x - y) < 0.0002 * y && Math.abs(z) < 0.0002 * y, f(x) + ' and ' + f(y) + '; now ' + f(bus(r)) + ' kW of ' + f(r.steam.tg.can_kW[1]));
    /* steam running out under the generators: the bus follows it down, without flicker and without a kJ that steam did not make */
    st = fresh('in_port'); drop(st); ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'].forEach(function (p) { sv(st, p, 'off'); }); x = 0; y = null; z = 0; var low = 1e9, kwLow = 1e9;
    /* the drums are led down by hand, 160 psig to 60 in 100 s: she takes 20 min over it */
    r = ride(st, 100, 0.25, function (q, t) { var b = bus(q) > 1; st.core.boiler.boilers.forEach(function (o) { o.U_kJ += o.M_kg * (W.h_f((174.7 - t) * PSI) - W.h_f(o.P)); }); if (t < 5) return; if (y !== null && b !== y) x++; y = b; z = Math.max(z, Math.abs(H.closure(st).tg_given_kJ)); low = Math.min(low, PSIG(q.core.header_mpa)); kwLow = Math.min(kwLow, bus(q)); });
    ck('N13', 'header falling from 160 to 60 psig: the bus gets no more than steam made, within 20 kJ, and does not flicker', low < 70 && kwLow < 150 && z < 20 && x < 3, f(low) + ' psig, ' + f(kwLow) + ' kW at least, ' + f(z) + ' kJ at most, on or off ' + x + ' times');
    /* one boiler solid with water beside one that steams */
    st = fresh('in_port'); drop(st); var fb = st.core.boiler.boilers[0], hw = W.h_f(fb.P); y = W.rho_l_sat(W.T_sat(fb.P)) * N.data.boiler.VOLUME.full_ft3 * 0.0283168 * 0.995 - fb.M_kg; fb.U_kJ += y * (hw - fb.P * 1000 / W.rho_l_sat(W.T_sat(fb.P))); fb.M_kg += y; H.order(st, 'steam', 'feed_valve', [0.5, 0]);
    x = y = 0; z = null; var volts = 1e9, wmax = 0; r = ride(st, 120, 0.25, function (q, t) { var h = PSIG(q.core.header_mpa); if (z !== null && t > 2) x = Math.max(x, Math.abs(h - z)); z = h; wmax = Math.max(wmax, q.core.steam_kgs); volts = Math.min(volts, q.services.electric.volts[0]); });
    ck('N14', 'one boiler flooded: water reaches the main over seconds, the users do not ask for tons a second, the bus holds', r.core.boilers[0].gauge_in > 15 && wmax < 60 && volts > 440 && Math.abs(H.closure(st).steam_given_kJ) < 1, 'most ' + f(wmax) + ' kg/s, ' + f(x) + ' psi in a step, ' + f(volts) + ' V');
    st = fresh('in_port'); y = H.read(st).core.header_mpa; x = [W.h_g(y), 0.1 * W.h_g(y) + 0.9 * W.h_f(y)].map(function (h) { return N.steam.demand(st.steam, y, h, { shaft_w: 0, boiler_mpa: [y, y] }); });
    ck('N17', 'nine parts of water in ten: the opening asked for is less by the root of its weight, which the boilers add', Math.abs(x[1].steam_valve / x[1].steam_kgs / (x[0].steam_valve / x[0].steam_kgs) / Math.sqrt(W.rho_v_sat(y) * (0.9 / W.rho_l_sat(W.T_sat(y)) + 0.1 / W.rho_v_sat(y))) - 1) < 0.02, x.map(function (q) { return f(q.steam_kgs) + ' kg/s at ' + f(q.steam_valve); }).join(', '));
    /* boric acid in the primary holds the reactor down: 6 % from 1.8 g per kg */
    st = fresh('in_port'); r = ride(st, 5, 0.1); y = r.core.now.fission_mw; st.aux.primary_acid = 1.8e-3 * r.core.loop.water_kg; r = ride(st, 60, 0.1);
    ck('N15', 'boric acid in the primary shuts the reactor down with no rod moved [record: 0.3 g/kg holds 1 %]', Math.abs(r.aux.poison.holddown_pct - 6) < 0.3 && r.core.now.fission_mw < 0.02 * y && r.core.now.rho_cents.external < -700, f(r.aux.poison.holddown_pct) + ' %, ' + f(y) + ' to ' + f(r.core.now.fission_mw) + ' MW, ' + f(r.core.now.rho_cents.external) + ' cents');
    st = fresh('in_port'); x = H.save(st); y = [{ in2: 60 }, { in2: -1 }, { in2: NaN }, { in2: null }, { in2: true }, { in2: '5' }, { in2: 5, inside: true, metered: true }, null].map(function (v) { return H.fault(st, 'steam_line', 'port', v); }).concat(H.fault(st, 'steam_line', 'header', { in2: 79 }), H.fault(st, 'steam_line', 'toString', { in2: 1 }), ['line_break', 'line_back_mpa', 'line_after', 'header_break'].map(function (k) { return H.order(st, 'core', k, 1); }));
    ck('N18', 'steam line: no break wider than its pipe (50.3 in2, header 78.5), of no size, or in no place; none by an order', y.every(function (w) { return w !== ''; }) && H.save(st) === x && H.fault(st, 'steam_line', 'header', { in2: 78.5 }) === '', y.filter(function (w) { return !w; }).length + ' let through');
    st = fresh('in_port'); H.fault(st, 'steam_line', 'port', { in2: 10, inside: true }); H.fault(st, 'steam_line', 'header', { in2: 5 }); ride(st, 5, 0.1); y = H.restore(H.save(st)); ride(st, 10, 0.1); r = ride(y, 10, 0.1); x = H.save(st) === H.save(y);
    H.fault(st, 'steam_line', 'port', { in2: 0 }); H.fault(st, 'steam_line', 'header', { in2: 0 }); z = ride(st, 1, 0.1); ck('N19', 'saved with two breaks standing: the same ride, to the last digit; mended, nothing more is lost', x && r.core.now.boilers[0].torn_kgs > 5 && r.core.now.header_torn_kgs > 5 && z.core.now.boilers[0].torn_kgs === 0 && z.core.now.header_torn_kgs === 0, f(r.core.now.boilers[0].torn_kgs) + ' and ' + f(r.core.now.header_torn_kgs) + ' kg/s');
    x = JSON.parse(H.save(fresh('in_port'))); delete x.torn; delete x.torn_kg; try { y = H.restore(JSON.stringify(x)); r = ride(y, 1, 0.1); y = H.fault(y, 'steam_line', 'port', { in2: 1 }) === '' && !r.held && isFinite(H.closure(y).steam_given_kg); } catch (e) { y = false; } ck('N20', 'a save from before steam lines could break runs on, and hers can break', y, String(y));
    /* primary pipe: sizes and places; the largest against the accident study of 1960 (SA4 Table VII, p 56 and PDF p 72: one cold pipe of 125 in2, which no valve shuts off) */
    st = fresh('in_port'); x = H.save(st); y = [{ in2: 130 }, { in2: -1 }, { in2: NaN }, { in2: '5' }, { in2: 1, inside: false }, null].map(function (v) { return H.fault(st, 'primary_line', 'port', v); }).concat(H.fault(st, 'primary_line', 'header', { in2: 1 }), H.fault(st, 'primary_line', 'toString', { in2: 1 }));
    ck('N30', 'primary pipe: no break wider than the pipe (123.9 in2), of no size, in no place, or outside the containment', y.every(function (w) { return w !== ''; }) && H.save(st) === x, y.filter(function (w) { return !w; }).length + ' let through');
    r = H.read(st); x = r.core.loop.vessel; y = []; H.fault(st, 'primary_line', 'port', { in2: 123.9 }); z = 0; var t = 0; ride(st, 40, 0.02, function (q) { t += 0.02; if (!z && q.protection.scram) z = t; if (y.length < 1 && t >= 1) y.push(q.core.loop.P / PSI); if (y.length === 1 && t >= 30) y.push(q.core.loop.P / PSI, q.containment.pressure_mpa / PSI, q.core.loop.vessel.level_in, q.core.loop.vessel.water); });
    ck('N31', 'the largest break: near 700 psia, where the water boils, and a scram in a second; at 30 s within 10 psi of the containment, the water below the core', x.water === 1 && Math.abs(x.level_in - 310) < 0.01 && y[0] > 650 && y[0] < 850 && z > 0 && z <= 1.5 && Math.abs(y[1] - y[2]) < 10 && y[3] < 104.5, y.map(f).join(', ') + '; scram ' + f(z) + ' s');
    st = fresh('in_port'); H.fault(st, 'primary_line', 'port', { in2: 0.049 }); r = ride(st, 120, 0.1); x = [!!r.protection.scram, r.core.loop.vessel.water, r.core.now.break_kgs, r.core.now.level_in]; H.fault(st, 'primary_line', 'stbd', { in2: 0.049 }); r = ride(st, 1, 0.1); x.push(r.core.now.break_kgs); H.fault(st, 'primary_line', 'port', { in2: 0 }); H.fault(st, 'primary_line', 'stbd', { in2: 0 }); r = ride(st, 1, 0.1); x.push(r.core.now.break_kgs, st.breaks.length);
    ck('N32', 'a 1/4 in hole: two minutes without a scram, the reactor full and the pressurizer falling; a hole in the other loop adds to it; mended, nothing runs out', !x[0] && x[1] === 1 && x[2] > 2 && x[2] < 5 && x[3] < 15 && Math.abs(x[4] / x[2] - 2) < 0.2 && x[5] === 0 && x[6] === 0, x.map(f).join(', '));
    /* where the hole is: on the reactor's side of the gate valves, in the loop asked for; an outside hole of the order is left alone */
    st = fresh('in_port'); H.fault(st, 'primary_line', 'port', { in2: 1 }); H.fault(st, 'primary_line', 'stbd', { in2: 2 }); x = st.breaks.map(function (q) { return q.node + ' ' + q.in2; }).join(); ride(st, 3, 0.1); y = H.restore(H.save(st)); ride(st, 5, 0.1); ride(y, 5, 0.1); y = H.save(y) === H.save(st);
    z = fresh('in_port'); H.order(z, 'core', 'breaks', [{ node: 'port_hot_reactor', area_m2: 1e-4, outside: true }]); z = [H.fault(z, 'primary_line', 'stbd', { in2: 1 }) !== '', H.fault(z, 'primary_line', 'stbd', { in2: 0 }), z.breaks.length]; ck('N34', 'a hole in each cold leg, at the reactor; saved and restored the same ride; a hole set outside stays, and none inside joins it', x === 'port_cold_reactor 1,stbd_cold_reactor 2' && y && z.join() === 'true,,1', x + '; ' + y + '; ' + z);
    st = fresh('in_port'); ['PS-P1', 'PS-P2'].forEach(function (p) { sv(st, p, 'off'); }); H.order(st, 'core', 'gates', { port: { hot: 'shut', cold: 'shut' } }); r = ride(st, 300, 0.5); x = [r.core.loop.loops[0].gate_cold, r.core.loop.P / PSI]; H.fault(st, 'primary_line', 'port', { in2: 3 }); r = ride(st, 20, 0.1); x.push(r.core.loop.P / PSI, r.core.now.break_kgs);
    ck('N35', 'with that loop\'s gate valves shut the hole still drains the reactor: psia before and 20 s after, kg/s', x[0] < 0.01 && x[1] - x[2] > 500 && x[3] > 20, x.map(f).join(', '));
    /* a made state: the water's share and where it stands, by the room of the three parts */
    st = fresh('in_port'); (function () { var L = N.loop, W2 = globalThis.RD.pwr2.water, sy = st.core.loop.sys, P0 = 5, hf = W2.h_f(P0), hg = W2.h_g(P0); y = [0, 0.3, 0.8, 0.95, 0.65].map(function (v) { sy.P = P0; sy.nodes.forEach(function (q) { var lo = hf, hi = hg, m, k; for (k = 0; k < 60; k++) { m = (lo + hi) / 2; if (W2.voidFraction(m, P0) < v) lo = m; else hi = m; } q.h = m; }); var q = L.read(st.core.loop).vessel; return [q.water, q.level_in]; }); sy.nodes.forEach(function (q) { q.h = q.id === 'dead' ? hg + 1 : hf - 50; }); y.splice(4, 0, [L.read(st.core.loop).vessel.water]); })();
    ck('N33', 'where the vessel\'s water would stand: full 310 in, 70 % well over the core, 35 % beside it, 20 % and 5 % under it, in proportion to the bottom\'s 254 ft3; the dead water over the core counts', Math.abs(y[0][1] - 310) < 0.1 && Math.abs(y[1][0] - 0.7) < 1e-6 && Math.abs(y[1][1] - (171 + 139 * (0.7 * 960.1 - 382.7) / 577.4)) < 0.5 && Math.abs(y[5][1] - (104.5 + 66.5 * (0.35 * 960.1 - 253.8) / 128.9)) < 0.5 && Math.abs(y[2][1] - (6 + 98.5 * 192.0 / 253.8)) < 1 && Math.abs(y[3][1] - (6 + 98.5 * 48.0 / 253.8)) < 1 && Math.abs(y[4][0] - (1 - 196.7 / 960.1)) < 0.002, y.filter(function (q) { return q.length > 1; }).map(function (q) { return f(q[1]); }).join(', ') + ' in');
    /* a save from before these books and the seizing pumps */
    st = fresh('in_port'); x = JSON.parse(H.save(st)); delete x.services.seized; ['bus_kJ', 'quench_sent_kg', 'main_kJ', 'main_out_kJ'].forEach(function (k) { delete x[k]; }); delete x.way.quench_kg; delete x.way.quench_h; delete x.core.ledger.quench_in_kg; ['tg_given_kJ', 'quench_given_kg', 'steam_given_kJ'].forEach(function (k) { delete x.base[k]; });
    st = H.restore(JSON.stringify(x)); try { y = sv(st, 'CW-P3', 'on'); } catch (e) { y = e.message; } r = ride(st, 30, 0.1); z = H.closure(st);
    ck('N16', 'a save from before these fields runs on, its books from there', y === '' && !r.held && Object.keys(z).every(function (k) { return isFinite(z[k]); }) && Math.abs(z.tg_given_kJ) < 1 && Math.abs(z.quench_given_kg) < 1e-6, f(z.tg_given_kJ) + ' kJ');
    st = fresh('in_port'); H.fault(st, 'aux', 'bed_plugged', 400); H.order(st, 'aux', 'PP-7V', 'open'); y = st.core.pz.quench.m; x = 0; r = ride(st, 300, 0.25, function (q) { x += q.aux.letdown.to_quench_kgs * 0.25; });
    ck('N3', 'letdown\'s relief fills the quench tank, kg', x > 100 && Math.abs(st.core.pz.quench.m - y + st.core.ledger.vent_kg - x) < 3 && Math.abs(H.closure(st).quench_given_kg) < 1e-6, f(x) + ' sent, ' + f(st.core.pz.quench.m - y) + ' there');
    st = fresh('in_port'); H.fault(st, 'aux', 'drive_break', 30); y = st.contain.in.water; x = 0; r = ride(st, 300, 0.25, function (q) { x += q.aux.spill.inside_kgs * 0.25; }); z = r.containment.water_level_m;
    var rx = r.radiation, air = Object.keys(st.rad.air).reduce(function (a, k) { return a + st.rad.air[k]; }, 0);
    ck('N4', 'a seal line broken at the rod drives runs into containment, with what the vessel gives, kg', x > 100 && Math.abs(st.contain.in.water - y - x) < 1e-6 && r.aux.spill.primary_kgs > 0 && r.aux.spill.outside_kgs < 1e-6 && z > 0 && air > 0, f(x) + ' kg, ' + f(air) + ' microcurie in its air');
    st = fresh('in_port'); H.fault(st, 'aux', 'header_break', 30); y = st.contain.in.water; r = ride(st, 60, 0.25);
    ck('N5', '...the header\'s break runs into the machinery space, and says so', r.aux.spill.outside_kgs > 0.5 && r.aux.spill.inside_kgs === 0 && Math.abs(st.contain.in.water - y) < 1e-6, f(r.aux.spill.outside_kgs) + ' kg/s');
    st = fresh('in_port'); ride(st, 1, 0.1); H.order(st, 'core', 'relief', 1); H.order(st, 'core', 'spray', 1); H.order(st, 'core', 'blowdown', 1); r = ride(st, 5, 0.1); x = [r.core.now.relief_kgs, r.core.now.spray_kgs, r.core.now.boilers[0].blowdown_kgs]; st.services.air.header = st.services.air.ctl = st.services.air.ship = st.services.air.start = 0; ['NI-P1', 'NI-P2', 'SA-P1', 'SA-P2'].forEach(function (id) { sv(st, id, 'off'); });
    r = ride(st, 5, 0.1); y = [r.core.now.relief_kgs, r.core.now.spray_kgs, r.core.now.boilers[0].blowdown_kgs]; ck('N6', 'without control air relief, spray and blowdown shut [EOP 4, spec 12]', st.core.orders.relief === 0 && st.core.orders.spray === 0 && st.core.orders.blowdown === 0 && x[2] > 0 && y[2] === 0 && st.core.orders.relief_block > 0, x.map(f) + ' to ' + y.map(f));
    st = fresh('in_port'); z = H.clone(st); H.order(st, 'aux', 'backflush', 'open'); r = ride(st, 300, 0.25); ride(z, 300, 0.25); x = r.aux.makeup.backflush_kgs; y = z.steam.da.kg - st.steam.da.kg;
    var c1 = H.closure(st); sv(st, 'COND-1', 'off'); sv(st, 'COND-2', 'off'); r = ride(st, 5, 0.1); ck('N7', 'filter backflush comes out of the condensate, kg, and stops with its pumps', x > 1.5 && Math.abs(y / (300 * x) - 1) < 0.1 && Math.abs(c1.steam_kg) < 1e-3 && r.aux.makeup.backflush_kgs === 0, f(y) + ' of ' + f(300 * x));
    st = fresh('hot_shutdown'); r = ride(st, 5, 0.1); x = r.steam.flows.aux_boiler_kgs; sv(st, 'dg_1', 'stop'); sv(st, 'dg_2', 'stop'); r = ride(st, 30, 0.1); ck('N8', 'the auxiliary boiler makes no steam without power [estimate]', x > 0 && r.services.electric.volts[0] === 0 && r.steam.flows.aux_boiler_kgs === 0, f(x) + ' to ' + f(r.steam.flows.aux_boiler_kgs) + ' kg/s');
    st = fresh('in_port'); sv(st, 'CW-P3', 'off'); sv(st, 'CW-P4', 'off'); ride(st, 30, 0.1); st.services.pump_clock['PS-P1'] = 0.99; r = ride(st, 30, 0.1); x = [r.services.electric.motors['PS-P1'].running, r.services.electric.motors['PS-P2'].running, sv(st, 'PS-P1', 'off'), sv(st, 'PS-P1', 'half')]; H.fault(st, 'services', 'PS-P1', false); x.push(sv(st, 'PS-P1', 'half'));
    ck('N9', 'a primary pump past its time without cooling water seizes: it stops and will not start until mended [spec 4.4]', !x[0] && x[1] && x[2] === '' && x[3] === 'seized' && x[4] === '', x.join('|'));
    st = fresh('in_port'); ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'].forEach(function (p) { sv(st, p, 'off'); }); x = 0; ride(st, 8, 0.1, function (q) { x = Math.max(x, Math.abs(q.instruments.gauges.flow_port_pct - q.core.gauges.flow_pct[0])); }); ck('N10', 'the flow dial lags once, as protection\'s channel does: % apart in a coastdown', x < 1, f(x));
    st = fresh('in_port'); H.order(st, 'containment', 'purge', 'air'); ride(st, 5, 0.1); x = st.contain.purge; H.fault(st, 'containment', 'see:pressure', 8); ride(st, 5, 0.1); ck('N11', 'containment isolated: the purge is shut, not only refused', x === 'air' && st.contain.purge === 'off', x + ' to ' + st.contain.purge);
    x = H.save(st); y = [H.fault(st, 'aux', 'nonsense', 1), H.fault(st, 'aux', 'header_break', NaN), H.fault(st, 'aux', 'gas_Z9', 1), H.fault(st, 'services', 'nonsense', true), H.fault(st, 'aux', 'oil_leak', -1)]; ck('N12', 'a fault that does not exist, or has no size, is refused', y.every(Boolean) && H.save(st) === x, y.join('|'));
  }
  return rec;
}

/* what, file, text, new text, groups to replay */
var FAULTS = [
  ['boilers filled by one weight, not by level', 'whole', 'L.boiler_lb === undefined ? undefined : L.boiler_lb * 0.45359237', 'undefined', ['A']],
  ['a primary break of any size', 'whole', 'v.in2 <= D.PRIMARY_IN2', 'true', ['N']], ['a primary break ten times too small', 'whole', 'area_m2: v.in2 * 6.4516e-4', 'area_m2: v.in2 * 6.4516e-5', ['N']], ['a second primary break mends the first', 'whole', "return b.node !== id + '_cold_reactor';", 'return false;', ['N']], ['the hole in the hot leg', 'whole', "st.breaks.push({ node: id + '_cold_reactor'", "st.breaks.push({ node: id + '_hot_reactor'", ['N']], ['the hole beyond the gate valve', 'whole', "st.breaks.push({ node: id + '_cold_reactor'", "st.breaks.push({ node: id + '_pump_leg'", ['N']], ['every hole in the port pipe', 'whole', "st.breaks.push({ node: id + '_cold_reactor'", "st.breaks.push({ node: 'port_cold_reactor'", ['N']], ['a hole inside joins one outside', 'whole', "if (v.in2 > 0 && st.breaks.some(", 'if (false && st.breaks.some(', ['N']],
  ['no level beside the core', 'loop', 'level_in: a[k] + (a[k + 1] - a[k]) * left / LV.room[k]', 'level_in: k === 1 ? a[2] : a[k] + (a[k + 1] - a[k]) * left / LV.room[k]', ['N']], ['a primary break will not mend', 'whole', 'if (v.in2 > 0) st.breaks.push(', 'if (true) st.breaks.push(', ['N']],
  ['dead water left out of the vessel', 'loop', "'rod_channels', 'dead']", "'rod_channels']", ['N']], ['steam counted as water', 'loop', 'NODES[i].V * (1 - x)', 'NODES[i].V', ['N']], ['the core stands on the floor', 'data_loop', 'in: [6, 104.5, 171, 310]', 'in: [6, 20, 171, 310]', ['N']], ['the vessel a plain cylinder', 'loop', 'k < 2 && left > LV.room[k]', 'false', ['N']],
  ['what the bus owes steam is forgotten', 'whole', 'q / n / Math.max(dt, D.TG_LIMIT.owed_s)', '0', ['N']], ['water in the main weighed twice', 'steam', 'o *= Math.sqrt(rg', 'o *= 1 || Math.sqrt(rg', ['N']],
  ['the main holds nothing', 'data_whole', 'MAIN_KG: 25', 'MAIN_KG: 0', ['N']], ['boric acid does nothing', 'whole', 'external_cents: -a0.poison.holddown_pct', 'external_cents: 0 * a0.poison.holddown_pct', ['N']], ['an old save has no seized pumps', 'whole', 'if (!st.services.seized) st.services.seized = {};', '', ['N']], ['an old save has no books', 'whole', 'st.base[k] = n[k]; }', '0; }', ['N']], ['steam out of the main unbooked', 'whole', 'st.main_out_kJ += kg * st.header_h;', '', ['N']],
  ['no back pressure trip', 'electric', "why = 'back pressure';", '', ['N']], ['the bus takes more than steam gives', 'electric', 'if (dr.tg_can_kW)', 'if (false)', ['N']], ['letdown relief vanishes', 'whole', 'quench_in_kgs: way.quench_kg / dt', 'quench_in_kgs: 0', ['N']],
  ['seal line break vanishes', 'whole', 'sources: [{ kg: sp.inside_kgs * dt', 'sources: [{ kg: 0', ['N']], ['vessel\'s share of it forgotten', 'aux', "if (brk) add('spill_in', fv, q.h);", '', ['N']], ['header break into containment', 'aux', 'var ins = brk ? hd.lost * f.drive_break / (f.drive_break + (f.header_break || 0)) : 0', 'var ins = hd.lost', ['N']],
  ['relief without air', 'whole', "(!air && k !== 'relief_block')", 'false', ['N']], ['backflush for nothing', 'whole', 'condensate_out_kgs: a0.makeup.backflush_kgs', 'condensate_out_kgs: 0', ['N']], ['backflush without a pump', 'aux', 'st.backflush && q.condensate', 'st.backflush', ['N']],
  ['auxiliary boiler without power', 'steam', 'o.aux_boiler && st.supply.aux_boiler ? 1 : 0', 'o.aux_boiler ? 1 : 0', ['N']], ['pumps never seize', 'services', 'st.seized[id] = true; st.el.faults[id] = true;', '', ['N']], ['flow dial lags twice', 'instruments', '= c.flow_pct[i];', '= c.gauges.flow_pct[i];', ['N']],
  ['purge stays open', 'containment', "if (st.signal) st.purge = 'off';", '', ['N']], ['any fault taken', 'aux', "if (!known(id)) return 'no such fault';", '', ['N']], ['any electric fault taken', 'services', "if (!E.known(id)) return 'no such fault';", '', ['N']],
  ['heats not handed to the cooling water', 'whole', ' }, a0.heat_kW), calls', ' }), calls', ['E']],
  ['calls of the auxiliaries not heard', 'whole', 'calls: a0.calls, ', '', ['E', 'S']],
  ['isolation not told to the cooling water', 'whole', 'isolate: a0.isolate, ', '', ['E']],
  ['generators always see full steam', 'whole', 'take_home: st.services.el.take_home', 'steam_mpa: 4.6, tg_can_kW: undefined, take_home: st.services.el.take_home', ['E', 'S']],
  ['primary pumps run without power', 'whole', "return !m.running ? 'off'", "return !m.running ? 'half'", ['E']],
  ['pumps at full when at half', 'whole', 'm.speed < 0.75', 'm.speed < 0.25', ['A']],
  ['heaters by the order, not the power', 'whole', 'return el.heaters_kW[x]; })) / RATED[k]', 'return 1; })) || 1', ['A', 'E']],
  ['port feed pump runs without power', 'whole', 'port_feed: m.PFP.running,', 'port_feed: true,', ['E', 'A']],
  ['generator load not told to the steam plant', 'whole', 'return g.kW > 0 ? g.kW + due[k] : g.kW; }), tg_run', 'return 0; }), tg_run', ['A']],
  ['generators draw steam when stopped', 'whole', 'return g.running; }), tap_kgs', 'return true; }), tap_kgs', ['E']],
  ['air loss not told to the steam plant', 'whole', 'air: air, dump: air', 'air: true, dump: true', ['E']],
  ['gates move without power', 'whole', 'el.valves.gate ? st.gates : shut()', 'st.gates', ['E']],
  ['gate orders lost', 'whole', 'gates: el.valves.gate ? st.gates : shut()', 'gates: shut()', ['S']],
  ['boilers do not see the steam valves', 'whole', 'steam_valve: ask.steam_valve,', 'steam_valve: 0.02,', ['A', 'S']],
  ['feed given twice', 'whole', 'holes[k].into : x / dt; })', 'holes[k].into : 2 * x / dt; })', ['S', 'G']],
  ['feed 5 kJ/kg off', 'whole', 'way.feed_h = w.feed.h;', 'way.feed_h = w.feed.h + 5;', ['S', 'G']],
  ['feed handed over as a rate', 'whole', 'way.feed_kg = w.feed.kgs.map(function (x) { return x * dt; })', 'way.feed_kg = w.feed.kgs.map(function (x) { return x * 0.5; })', ['S', 'G']],
  ['auxiliary water lost on the way', 'whole', 'mdot: f.kg / dt, h: f.h }; })', 'mdot: 0.9 * f.kg / dt, h: f.h }; })', ['A', 'E']],
  ['emergency spray lost', 'whole', 'way.spray_kg = a.spray_aux.kgs * dt', 'way.spray_kg = 0', ['S']],
  ['price of leaving water not followed', 'whole', '/ 2 - f.paid)', '/ 2 - f.paid + 5)', ['S']],
  ['any size of hole taken', 'whole', '!(v.in2 >= 0 && v.in2 <= D.FEED_LINE.in2)', 'false', ['F']],
  ['nothing runs back out of the drum', 'whole', 'P < Pd ? kOut * Math.sqrt(Pd - P)', 'P < Pd ? 0', ['F']],
  ['hole passes too much', 'whole', 'area * flux(', '1.3 * area * flux(', ['F']],
  ['spilt feed not counted', 'whole', 'st.feed_spilt_kg += f;', '', ['F']],
  ['spill never reaches containment', 'whole', 'st.feed_torn[k].inside ? spilt[j]', 'false ? spilt[j]', ['F']],
  ['every spill is in containment', 'whole', 'st.feed_torn[k].inside ? spilt[j]', 'true ? spilt[j]', ['F']],
  ['drum loses twice', 'boiler', '- r.blow - r.back);', '- r.blow - 2 * r.back);', ['F']],
  ['always water at the hole', 'whole', 'hb = hf + (1 - wet) *', 'hb = hf + 0 *', ['F']],
  ['pumps blind to the hole', 'whole', 'holes[k] ? holes[k].P : b.pressure_mpa', 'b.pressure_mpa', ['F']],
  ['stop holds no hole', 'whole', "open = t.inside || !st.feed_stop || st.feed_stop[k]", 'open = true', ['F']],
  ['stop holds every hole', 'whole', "open = t.inside || !st.feed_stop", 'open = !st.feed_stop', ['F']],
  ['the drum drinks from an empty line', 'whole', '-Math.min(w, kIn * Math.sqrt(P - Pd))', '-kIn * Math.sqrt(P - Pd)', ['F']],
  ['an empty line locks the pumps out', 'whole', 'if (out(P, w) >= w + back(P, w)) hi', 'if (out(P, w) > w + back(P, w)) hi', ['F']],
  ['hole passes 12 % more', 'whole', 'area = t.in2 * IN2', 'area = 1.12 * t.in2 * IN2', ['F']],
  ['starboard uses the port hole', 'whole', 'var t = st.feed_torn[LOOPS[k]], F', 'var t = st.feed_torn.port, F', ['F']],
  ['starboard spill never reaches containment', 'whole', 'st.feed_torn[k].inside ? spilt[j]', "k === 'port' && st.feed_torn[k].inside ? spilt[j]", ['F']],
  ['the hole does not feel containment', 'whole', 'st.feed_torn[l].inside ? st.contain.P : 0.101325', '0.101325', ['F']],
  ['heat of what runs back lost', 'boiler', '- r.back * r.h_back);', ');', ['F']],
  ['any word for inside', 'whole', " || !(v.inside === undefined || typeof v.inside === 'boolean')", '', ['F']],
  ['a small hole takes all the feed', 'whole', 'holes[k] ? holes[k].into :', 'holes[k] ? 0 :', ['F']],
  ['what runs back depends on the step', 'whole', 'feed_back_kgs: holes.map(function (z) { return z ? z.back : 0; })', 'feed_back_kgs: holes.map(function (z) { return z ? z.back * (1 + dt) : 0; })', ['F']],
  ['a mended feed line still spills', 'whole', 'st.feed_torn[id] = { in2: v.in2,', 'st.feed_torn[id] = { in2: v.in2 || st.feed_torn[id].in2,', ['F']],
  ['old saves have no feed line', 'whole', 'if (!st.feed_torn) {', 'if (false) {', ['F']],
  ['any size of break taken', 'whole', '!(v.in2 >= 0 && v.in2 <= D.LINE_IN2[id])', 'false', ['N']],
  ['a mended line still blows', 'whole', "st.torn[id] = { in2: v.in2,", "st.torn[id] = { in2: v.in2 || st.torn[id].in2,", ['N']],
  ['old saves have no lines', 'whole', 'if (!st.torn) { st.torn = mended(); st.torn_kg = 0; }', '', ['N']],
  ['steam booked 1 % short', 'whole', 'steam_kgs: (kg - gone) / dt, boiler_mpa: R', 'steam_kgs: 0.99 * (kg - gone) / dt, boiler_mpa: R', ['A', 'E', 'S', 'G']],
  ['blowdown booked twice', 'whole', 'blowdown_kgs: bk, blowdown_h: bh', 'blowdown_kgs: 2 * bk, blowdown_h: bh', ['S']],
  ['torque does not reach the shaft', 'whole', 'T0_Nm: w.torque.T0_Nm', 'T0_Nm: 0', ['S']],
  ['shaft work not told back', 'whole', 'st.shaft_kJ = y.turbine_kJ', 'st.shaft_kJ = 0.9 * y.turbine_kJ', ['S', 'G']],
  ['auxiliaries see one pressure in both loops', 'whole', 'P_port_mpa: R.loop.loops[0].P', 'P_port_mpa: R.loop.loops[0].P + 3', ['A', 'S']],
  ['auxiliaries do not see the power', 'whole', 'P_stbd_mpa: R.loop.loops[1].P, hot_h: x.h, services: s,', 'P_stbd_mpa: R.loop.loops[1].P, hot_h: x.h,', ['E']],
  ['starting point 5 F high', 'whole', '(P.read(st.core).T_avg_c - tC(T))', '(P.read(st.core).T_avg_c - tC(T + 5))', ['A']],
  ['starting point not settled', 'data_whole', 'settle_s: 2400', 'settle_s: 60', ['A']],
  ['nothing holds the feed while settling', 'data_whole', 'feed: 0.02,', 'feed: 0,', ['A']],
  ['reactor critical in hot shutdown', 'whole', 'on = L.power_mw > 0;', 'on = true;', ['A']],
  ['cold starts at 1,735 psig', 'data_whole', 'P_psig: 125, ', '', ['A']],
  ['heaters left on after settling', 'whole', '    st.settled_mw = kW / 1000;', "    Object.keys(N.data.services.HEATERS).forEach(function (b) { SV.order(sv, 'heater_' + b, 1); });\n    st.settled_mw = kW / 1000;", ['A']],
  ['at sea with the bridge at stop', 'whole', 'knots: L.knots, bell: L.bell })', 'knots: L.knots })', ['A']], ['at sea on half pumps', 'data_whole', "'PS-P4': 'full' };", "'PS-P4': 'half' };", ['A']], ['at sea with the throttle half open', 'data_whole', 'evaporator: 1, throttle_ahead: 1 }', 'evaporator: 1, throttle_ahead: 0.15 }', ['A']],
  ['cold starts at 27 in', 'data_whole', 'level_in: 46, ', '', ['A']],
  ['hot shutdown on no source', 'data_whole', "tavg_f: 508, sources: 'dg'", "tavg_f: 508, sources: 'none'", ['A']],
  ['diesels off in hot shutdown and cold', 'data_whole', "aux_boiler: true }, aux: {} }", "aux_boiler: false, dump: 0.05 }, aux: {} }", ['A']],
  ['generator load kept as an order', 'whole', "'port_feed', 'tg_kw', 'tg_run', 'tap_kgs'", "'port_feed', 'tg_run', 'tap_kgs'", ['G']],
  ['any name taken as an order', 'whole', 'if (!S.ORDERS.hasOwnProperty(id))', 'if (!(id in S.ORDERS))', ['G']],
  ['something kept outside the state', 'whole', 'st.t += dt;', 'st.t += dt; N.seen = (N.seen || 0) + 1; st.header_h += N.seen * 1e-7;', ['G']],
  ['steps of the reader matter', 'whole', 'st.lastOut = -sum(', 'if (dt < 0.05) way.feed_h += 50; st.lastOut = -sum(', ['G']],
  ['a blackout shuts the gates', 'whole', 'st.gates : shut()', "st.gates : { port: { hot: 'shut', cold: 'shut' }, stbd: { hot: 'shut', cold: 'shut' } }", ['E']],
  ['one generator lost stops the pumps', 'whole', "return !m.running ? 'off'", "return !m.running || !el.tg[0].running ? 'off'", ['E']],
  ['auxiliaries see the services as at the start', 'whole', 'services: s, primary_kg', 'services: st.first || (st.first = s), primary_kg', ['E']],
  ['cooling water leak not told', 'whole', 'cw_leak_kgs: st.leaks.cw_kgs, ', '', ['E']],
  ['switches thrown by a blackout', 'whole', 'var way = st.way, sg', "if (st.services.el.sw && st.saw.services.electric.volts[0] < 100) st.services.el.sw['PS-P1'] = 'off'; var way = st.way, sg", ['E']],
  ['scram lost', 'whole', 'st.hand.core = {};', 'if (o.rods && o.rods.drop) o.rods = {}; st.hand.core = {};', ['S']]
];

require('./nss_jobs.js')({ file: __filename, name: 'run_nss_whole', title: 'NS Savannah in one piece, engine step 2', groups: ['A', 'E', 'S', 'G', 'N', 'F'], faults: FAULTS, chosen: MUT.select, src: SRC, load: load, suite: suite });
