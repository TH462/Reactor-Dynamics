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
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_whole', 'whole'], SRC = {};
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
  function drop(st) { H.order(st, 'core', 'rods', { drop: true }); }
  function sv(st, id, pos) { return H.order(st, 'services', id, pos); }
  /* own sums over a ride, from read() alone */
  function sums() { var o = { aux: 0, feed: 0, steam: 0, letdown: 0, first: null }; o.each = function (r, dt) { o.aux += r.aux.net_kgs * dt; o.feed += (r.steam.feed.kgs[0] + r.steam.feed.kgs[1]) * dt; o.steam += r.core.steam_kgs * dt; }; return o; }
  function books(id, what, st, r) {
    var c = H.closure(st), kg = Math.max.apply(null, ['core_kg', 'boilers_kg', 'steam_kg', 'aux_kg', 'steam_given_kg', 'blow_given_kg', 'feed_given_kg'].map(function (k) { return Math.abs(c[k]); }));
    var kJ = Math.max.apply(null, ['steam_kJ', 'aux_kJ', 'feed_given_kJ', 'shaft_given_kJ'].map(function (k) { return Math.abs(c[k]); }));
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
    st = fresh('in_port'); r0 = H.read(st); H.order(st, 'ship', 'brake', 0); H.order(st, 'steam', 'main_feed', [true, false]); H.order(st, 'steam', 'throttle_ahead', 0.12); H.order(st, 'steam', 'feed_valve', [0.14, 0.14]);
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
      var st = fresh('in_port'), r; H.order(st, 'ship', 'brake', 0); H.order(st, 'steam', 'main_feed', [true, false]); H.order(st, 'steam', 'throttle_ahead', 0.1); H.order(st, 'steam', 'feed_valve', [0.14, 0.14]);
      ride(st, 60, dt); N.services.fault(st.services, 'tg_1', true); r = ride(st, 60, dt); return [F(r.core.T_avg_c), PSIG(r.core.P_mpa), r.core.level_in, PSIG(r.core.header_mpa), r.core.thermal_mw, r.ship.rpm, r.steam.deaerator.level_in, r.aux.surge_tank.level_m / IN];
    }), lim = [0.3, 5, 0.3, 5, 0.4, 0.5, 0.5, 0.2];
    x = lim.map(function (l, k) { var v = story.map(function (s) { return s[k]; }); return Math.max.apply(null, v) - Math.min.apply(null, v); });
    ck('G1', 'the same ride at 0.02, 0.1 and 0.5 s: F, psi, in, psi, MW, rpm, in, in apart [estimate]', x.every(function (v, k) { return v < lim[k]; }), x.map(f).join(', '));
    st = fresh('in_port'); r0 = H.read(st); [0.02, 0.5, 0.1, 0.3].forEach(function (dt) { for (var i = 0; i < 40; i++) r = H.step(st, i % 3 ? dt : 0.5 - dt / 2); }); books('G2', 'steps of changing length', st, r);
    st = fresh('in_port'); ride(st, 20, 0.1); x = H.save(st); y = H.restore(x); r = ride(st, 30, 0.1); z = ride(y, 30, 0.1); ck('G3', 'saved, restored and run on: the same to the last digit', JSON.stringify(r) === JSON.stringify(z) && H.save(st) === H.save(y), 'text compared');
    st = fresh('in_port'); x = H.save(st);
    ck('G4', 'what one part decides for another cannot be ordered, nor what does not exist', H.order(st, 'core', 'pumps', []) !== '' && H.order(st, 'steam', 'tg_kw', [0, 0]) !== '' && H.order(st, 'core', 'nonsense', 1) !== '' && H.order(st, 'steam', 'toString', 1) !== '' && H.order(st, 'galley', 'x', 1) !== '' && H.order(st, 'ship', 'rudder', 1) !== '' && H.save(st) === x, 'yes');
  }
  return rec;
}

/* what, file, text, new text, groups to replay */
var FAULTS = [
  ['heats not handed to the cooling water', 'whole', 'heat_kW: a0.heat_kW, ', '', ['E']],
  ['calls of the auxiliaries not heard', 'whole', 'calls: a0.calls, ', '', ['E', 'S']],
  ['isolation not told to the cooling water', 'whole', 'isolate: a0.isolate, ', '', ['E']],
  ['generators always see full steam', 'whole', 'steam_mpa: Ph, heat_kW', 'steam_mpa: 4.6, heat_kW', ['E', 'S']],
  ['primary pumps run without power', 'whole', "return !m.running ? 'off'", "return !m.running ? 'half'", ['E']],
  ['pumps at full when at half', 'whole', 'm.speed < 0.75', 'm.speed < 0.25', ['A']],
  ['heaters by the order, not the power', 'whole', 'return el.heaters_kW[x]; })) / RATED[k]', 'return 1; })) || 1', ['A', 'E']],
  ['port feed pump runs without power', 'whole', 'port_feed: m.PFP.running,', 'port_feed: true,', ['E', 'A']],
  ['generator load not told to the steam plant', 'whole', 'return g.kW; }), tg_run', 'return 0; }), tg_run', ['A']],
  ['generators draw steam when stopped', 'whole', 'return g.running; }), tap_kgs', 'return true; }), tap_kgs', ['E']],
  ['air loss not told to the steam plant', 'whole', 'air: air, dump: air', 'air: true, dump: true', ['E']],
  ['gates move without power', 'whole', 'el.valves.gate ? st.gates : shut()', 'st.gates', ['E']],
  ['gate orders lost', 'whole', 'gates: el.valves.gate ? st.gates : shut()', 'gates: shut()', ['S']],
  ['boilers do not see the steam valves', 'whole', 'steam_valve: ask.steam_valve,', 'steam_valve: 0.02,', ['A', 'S']],
  ['feed given twice', 'whole', 'feed_kgs: way.feed_kg.map(function (x) { return x / dt; })', 'feed_kgs: way.feed_kg.map(function (x) { return 2 * x / dt; })', ['S', 'G']],
  ['feed 5 kJ/kg off', 'whole', 'way.feed_h = w.feed.h;', 'way.feed_h = w.feed.h + 5;', ['S', 'G']],
  ['feed handed over as a rate', 'whole', 'way.feed_kg = w.feed.kgs.map(function (x) { return x * dt; })', 'way.feed_kg = w.feed.kgs.map(function (x) { return x * 0.5; })', ['S', 'G']],
  ['auxiliary water lost on the way', 'whole', 'mdot: f.kg / dt, h: f.h }; })', 'mdot: 0.9 * f.kg / dt, h: f.h }; })', ['A', 'E']],
  ['emergency spray lost', 'whole', 'way.spray_kg = a.spray_aux.kgs * dt', 'way.spray_kg = 0', ['S']],
  ['price of leaving water not followed', 'whole', '/ 2 - f.paid)', '/ 2 - f.paid + 5)', ['S']],
  ['steam booked 1 % short', 'whole', 'steam_kgs: kg / dt, boiler_mpa: R', 'steam_kgs: 0.99 * kg / dt, boiler_mpa: R', ['A', 'E', 'S', 'G']],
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

/* ---------------------------------------------------------------- a child does one job and prints it as JSON */
var GROUPS = ['A', 'E', 'S', 'G'], job = (process.argv.filter(function (a) { return a.indexOf('--job=') === 0; })[0] || '').slice(6);
if (job) {
  var m = job[0] === 'f' ? FAULTS[+job.slice(1)] : null, lines = [], tell = console.log, out;
  console.log = function (x) { lines.push(x); };
  try { out = { rec: suite(m ? load(m[1], m[2], m[3]) : load(), !m, m ? m[4] : [job.slice(1)]) }; } catch (e) { out = { rec: [], threw: e.message }; }
  console.log = tell; out.lines = lines; process.stdout.write(JSON.stringify(out));
} else parent();

/* groups and faults run as separate processes, two at a time (NSS_JOBS to change) */
function parent() {
  var t0 = Date.now(), CHOSEN = MUT.select(FAULTS), res = {}, live = 0, todo = GROUPS.map(function (g) { return 'g' + g; }).concat(CHOSEN.map(function (m) { return 'f' + FAULTS.indexOf(m); }));
  function pump() {
    while (live < (+process.env.NSS_JOBS || 2) && todo.length) (function (id) {
      live++;
      require('child_process').execFile(process.execPath, [__filename, '--job=' + id], { maxBuffer: 1 << 24, timeout: 120000 }, function (err, so) {
        try { res[id] = JSON.parse(so); } catch (e) { res[id] = { rec: [], lines: [], threw: 'child gave no result' }; }
        live--; if (todo.length || live) pump(); else report();
      });
    })(todo.shift());
  }
  function report() {
    var rec = [], failed = 0, blind = 0, seen = {};
    console.log('\nNS Savannah in one piece, engine step 2');
    GROUPS.forEach(function (g) { var x = res['g' + g]; x.lines.forEach(function (l) { console.log(l); }); if (x.threw) { failed++; console.log('  FAIL  group ' + g + ' threw: ' + x.threw); } rec = rec.concat(x.rec); });
    failed += rec.filter(function (r) { return !r.ok; }).length;
    if (CHOSEN.length) console.log('\nFaults, and the checks each turns red');
    CHOSEN.forEach(function (m) {
      var n = SRC[m[1]].split(m[2]).length - 1, x = res['f' + FAULTS.indexOf(m)], red = x.rec.filter(function (r) { return !r.ok; }).map(function (r) { return r.id; });
      red.forEach(function (id) { seen[id] = 1; });
      if (n !== 1 || !red.length) blind++;
      console.log('  ' + (n !== 1 ? 'ERROR, text found ' + n + ' times: ' : red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(46) + red.join(' ') + (x.threw ? ' threw: ' + x.threw : ''));
    });
    var never = CHOSEN.length === FAULTS.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
    if (never.length) console.log('  NEVER RED: ' + never.join(' '));
    blind += never.length;
    console.log('\nrun_nss_whole: ' + CHOSEN.length + ' faults, ' + blind + ' blind  (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
    console.log(rec.length + ' checks, ' + failed + ' failed');
    process.exit(failed || blind ? 1 : 0);
  }
  pump();
}
