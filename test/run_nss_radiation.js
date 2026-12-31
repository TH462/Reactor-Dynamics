/* run_nss_radiation.js: gate for activity and the 13 radiation channels of the NS Savannah (engines/nss/nss_radiation.js), engine step 2.
 * U: the module alone. J: in the joined ship. Sources in nss_data_radiation.js. Processes: nss_jobs.js.
 * Run: node test/run_nss_radiation.js   (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_protection', 'protection', 'data_containment', 'containment', 'data_radiation', 'radiation', 'data_instruments', 'instruments', 'data_whole', 'whole'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', 'nss_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var TAIL = "(typeof globalThis !== 'undefined' ? globalThis : this)",  GPM = 3.785411784 / 60;
function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) { var s = SRC[f]; if (f === file) s = s.split(from).join(to); new Function('ROOT', s.split(TAIL).join('(ROOT)'))(root); });
  return root.RD.nss;
}


function suite(N, say, groups) {
  var X = N.radiation, H = N.whole, rec = [], made = {}, s, r, x, y, t, i, st;
  function f(v) { return typeof v !== 'number' ? String(v) : +v.toPrecision(3); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function on(g) { return !groups || groups.indexOf(g) >= 0; }
  function go(s, d, secs, dt) { var r, q = Object.assign({ power_mw: 80, primary_kg: 28000, letdown_kgs: 20 * GPM, steam_kgs: 32, air_m3: 883 }, d); for (var i = 0; i < Math.round(secs / dt); i++) r = X.step(s, dt, q); return r; }
  function full(sample) { var s = X.create({ power_mw: 80, primary_kg: 28000 }); if (sample) X.order(s, 'sample', sample); return s; }
  function v(r, k) { return r.channels[k].value; }
  function alarms(r) { return Object.keys(r.channels).filter(function (k) { return r.channels[k].alarm; }).join(); }

  if (on('U')) {
    if (say) console.log('\nU  the module alone');
    s = X.create({ power_mw: 0, primary_kg: 28000 }); r = go(s, {}, 86400, 5); x = r.water_uci_cc.rust; ck('U1', 'a day at 80 MW from clean: 5.0E-2 microcurie/cc in the water [FSR p 73]', Math.abs(x - 0.05) < 0.0015, f(x));
    r = go(full(), {}, 3600, 0.5); ck('U2', 'started at that power it is there at once and stays; no channel in alarm', Math.abs(r.water_uci_cc.rust - 0.05) < 1e-4 && Math.abs(r.water_uci_cc.fission - 0.003) < 1e-5 && alarms(r) === '', f(r.water_uci_cc.rust));
    s = full(); go(s, { power_mw: 0, letdown_kgs: 0 }, 2.58 * 3600, 1); r = X.read(s); ck('U3', 'shut down, letdown shut: half gone in 2.58 h, manganese 56; gas nearly all there', Math.abs(r.water_uci_cc.rust - 0.025) < 5e-4 && r.water_uci_cc.fission > 0.0028, f(r.water_uci_cc.rust));
    y = go(full(), { power_mw: 0 }, 2.58 * 3600, 1); ck('U4', 'with 20 gpm of letdown sooner; the resin takes no gas', y.water_uci_cc.rust < 0.021 && Math.abs(y.water_uci_cc.fission - r.water_uci_cc.fission) < 1e-6, f(y.water_uci_cc.rust));
    s = X.create({ history: { power_mw: 80, hours: 100, down_h: 10 }, primary_kg: 28000 }); y = go(full(), { power_mw: 0 }, 36000, 5); r = X.read(s); ck('U5', 'a history gives what running it gives', Math.abs(r.water_uci_cc.rust / y.water_uci_cc.rust - 1) < 0.01, f(r.water_uci_cc.rust) + ' and ' + f(y.water_uci_cc.rust));
    r = go(full('containment'), { to_air_kg: GPM * 0.5 }, 600, 0.5); y = go(full(), { to_air_kg: GPM * 0.5 }, 600, 0.5); ck('U6', 'a leak of 1 gpm into containment: channel 10 alarms, but only while it samples there [record 30.1]', alarms(r) === 'R10' && alarms(y) === '' && v(r, 'R11') > v(y, 'R11') + 5, alarms(r) + ' / ' + (alarms(y) || 'none'));
    r = go(full(), { tube_kg: GPM * 5 }, 900, 0.5); y = go(full(), { tube_kg: GPM * 0.05 }, 900, 0.5); ck('U7', 'boiler tube leak of 10 gpm: channel 7 alone; 0.1 gpm does not [EOP 1]', alarms(r) === 'R7' && alarms(y) === '', f(v(r, 'R7')) + ' microcurie/cc');
    r = go(full(), { cooling_kg: GPM * 0.5 }, 3 * 3600, 1); ck('U8', 'a leak into cooling water: channel 5 alone', v(r, 'R5') > 10000 && ['R7', 'R10', 'R1'].every(function (k) { return v(r, k) < 1.02 * v(X.read(full()), k); }), f(v(r, 'R5')) + ' cpm');
    s = full(); go(s, { to_air_kg: 28000 }, 0.5, 0.5); r = go(s, { power_mw: 0 }, 120, 0.5); x = v(r, 'R4'); y = r.containment_uci; r = go(s, { power_mw: 0, purge_cfm: 500 }, 900, 0.5); ck('U9', 'purging after a rupture: filter and stack alarm, containment gets less', /R4/.test(alarms(r)) && /R8/.test(alarms(r)) && v(r, 'R4') > 50 * x && r.containment_uci < 0.8 * y, alarms(r));
    ck('U10', 'books of activity close', Math.abs(X.closure(s).uci) < 1e-3, f(X.closure(s).uci));
    s = full('containment'); X.fault(s, 'fuel_leak', 100); r = go(s, {}, 86400, 5); y = r.water_uci_cc.fission; r = go(s, { to_air_kg: GPM * 0.5 }, 3600, 0.5); ck('U11', 'leaking fuel: gas in the water climbs, rust does not; then a leak shows on channel 11 as well', y > 0.03 && Math.abs(r.water_uci_cc.rust - 0.05) < 0.002 && v(r, 'R11') > 1000, f(y) + ', ' + f(v(r, 'R11')) + ' cpm');
    s = full(); r = go(s, { power_mw: 80 }, 60, 0.5); y = go(s, { power_mw: 0 }, 60, 0.5); ck('U12', 'channel 6 counts neutrons, 1 what comes through at power: both fall at once after shutdown [RST p 181]', v(r, 'R6') > 10000 && v(y, 'R6') < 100 && v(r, 'R1') > 50 && v(y, 'R1') < 10, f(v(r, 'R1')) + ' to ' + f(v(y, 'R1')) + ' mR/hr');
    s = full(); x = X.fault(s, 'see:R9', 5000); r = X.read(s); y = X.fault(s, 'see:R9', false); ck('U13', 'a stuck channel reads what it is stuck at, and lets go', x === '' && r.channels.R9.alarm && v(r, 'R9') === 5000 && y === '' && !X.read(s).channels.R9.alarm, 'yes');
    ck('U14', 'thirteen channels; unknown orders and faults refused', Object.keys(r.channels).length === 13 && X.order(s, 'sample', 'deck') !== '' && X.order(s, 'x', 1) !== '' && X.fault(s, 'see:R14', 1) !== '' && X.fault(s, 'fuel_leak', 0) !== '' && X.fault(s, 'x', 1) !== '', 'yes');
    X.fault(s, 'see:R1', 1e9); ck('U15', 'no channel reads past its scale', v(X.read(s), 'R1') === 1e5, '1e5');
  }

  function fresh(name) { if (!made[name]) made[name] = H.create({ lineup: name }); return H.clone(made[name]); }
  function ride(st, secs, dt, each) { var r = H.read(st), n = Math.round(secs / dt); for (var i = 0; i < n; i++) { r = H.step(st, dt); if (r.held || (each && each(r, (i + 1) * dt) === false)) break; } return r; }
  function hole(d, outside) { return [{ node: 'port_cold_reactor', area_m2: Math.PI * d * d / 4, outside: outside }]; }
  if (on('J')) {
    if (say) console.log('\nJ  in the joined ship');
    st = fresh('in_port'); r = H.read(st); x = r.radiation.water_uci_cc.rust; r = ride(st, 300, 0.5); ck('J1', 'in port activity goes with her power, stands still and nothing alarms', Math.abs(x - 0.05 * st.settled_mw / 80) < 1e-5 && Math.abs(r.radiation.water_uci_cc.rust / x - 1) < 0.02 && alarms(r.radiation) === '', f(x) + ' microcurie/cc');
    st = fresh('in_port'); H.order(st, 'radiation', 'sample', 'containment'); H.order(st, 'core', 'breaks', hole(0.004)); t = 0; r = ride(st, 300, 0.5, function (r, s) { t = s; return !r.radiation.channels.R10.alarm; }); ck('J2', 'a 5 gpm leak: channel 10 alarms within 2 min, before isolation', r.radiation.channels.R10.alarm && t < 120 && !r.aux.isolate, f(t) + ' s');
    r = ride(st, 300, 0.5); ck('J3', 'books of activity', Math.abs(H.closure(st).rad_uci) < 1e-3, f(H.closure(st).rad_uci));
    st = fresh('in_port'); H.order(st, 'radiation', 'sample', 'containment'); H.order(st, 'core', 'breaks', hole(0.012, true)); r = ride(st, 60, 0.1); ck('J4', 'a leak outside does not reach containment, but takes its share out of the water', alarms(r.radiation) === '' && r.radiation.containment_uci < 1e-6 && Math.abs(H.closure(st).rad_uci) < 1e-3 && r.radiation.water_uci_cc.fission < 0.985 * H.read(fresh('in_port')).radiation.water_uci_cc.fission, f(r.radiation.containment_uci) + ' microcurie');
    st = fresh('in_port'); H.order(st, 'core', 'relief_block', 1); H.order(st, 'core', 'relief', 1); r = ride(st, 420, 0.1); x = r.radiation.containment_uci; H.order(st, 'containment', 'purge', 'air'); r = ride(st, 300, 0.5); ck('J5', 'what the quench tank vents carries activity, and purge takes it to the stack', x > 1 && r.radiation.channels.R4.value > 0.0501 && r.containment.purge === 'air', f(x) + ' microcurie, filter ' + r.radiation.channels.R4.value.toFixed(4) + ' mR/hr');
    st = fresh('in_port'); x = H.fault(st, 'radiation', 'see:R5', 1e6); r = ride(st, 1, 0.5); ck('J6', 'its faults and orders pass through the ship; hot shutdown and cold are nearly clean', x === '' && r.radiation.channels.R5.alarm && H.read(fresh('hot_shutdown')).radiation.water_uci_cc.rust < 1e-4 && H.read(fresh('hot_shutdown')).radiation.water_uci_cc.fission > 1e-5, 'yes');
  }
  return rec;
}
var FAULTS = [
  ['ten times the activity', 'data_radiation', 'conc: 5.0e-2', 'conc: 5.0e-1', ['U', 'J']],
  ['rust lives ten times as long', 'data_radiation', 'half_h: 2.58', 'half_h: 25.8', ['U']],
  ['resin takes nothing', 'data_radiation', 'resin: 0.99', 'resin: 0', ['U']],
  ['resin takes gas', 'data_radiation', 'half_h: 126, resin: 0', 'half_h: 126, resin: 0.99', ['U']],
  ['letdown forgotten', 'radiation', '(d.letdown_kgs || 0) * dt * D[k].resin', '0', ['U']],
  ['no decay', 'radiation', 'var keep = Math.exp(-rate(k) * dt)', 'var keep = 1', ['U']],
  ['made whatever the power', 'radiation', 'made(k, s.kg0) * d.power_mw / D.full_mw', 'made(k, s.kg0)', ['U', 'J']],
  ['history ignores the time since', 'radiation', ' * Math.exp(-go * y.down_h * 3600)', '', ['U', 'J']],
  ['history ignored', 'radiation', 'if (y) a =', 'if (false) a =', ['U']],
  ['channel 10 samples everywhere', 'radiation', 'R10: in_ ? air.rust : 0', 'R10: air.rust', ['U']],
  ['channel 11 blind', 'radiation', 'R11: in_ ? air.fission : 0', 'R11: 0', ['U']],
  ['leak never reaches the air', 'radiation', 'x = take(d.to_air_kg || 0);', 'x = 0;', ['U', 'J']],
  ['tube leak not seen in steam', 'radiation', 'x = take(d.tube_kg || 0);', 'x = 0;', ['U']],
  ['glands a hundred times diluted', 'data_radiation', 'gland_dilution: 0.5', 'gland_dilution: 0.005', ['U']],
  ['cooling water leak lost', 'radiation', 's.cooling[k] += take(d.cooling_kg || 0);', 'take(d.cooling_kg || 0);', ['U']],
  ['purge takes nothing', 'radiation', '-(d.purge_cfm || 0) * CFM', '-0 * CFM', ['U', 'J']],
  ['filters hold nothing', 'radiation', 's.filter += x - y;', 's.gone += x - y;', ['U', 'J']],
  ['stack not watched', 'radiation', 'R8: st.rust', 'R8: 0', ['U']],
  ['books forget the settling', 'radiation', 's.air[k] -= x; s.gone += x; }', 's.air[k] -= x; }', ['U', 'J']],
  ['fuel leak makes rust', 'radiation', "(k === 'fission' ? s.fuel_leak : 1)", 's.fuel_leak', ['U']],
  ['fuel leak does nothing', 'radiation', "(k === 'fission' ? s.fuel_leak : 1)", '1', ['U']],
  ['channel 6 does not follow power', 'radiation', 'c.power * d.power_mw / D.full_mw', 'c.power', ['U']],
  ['stuck channel reads truth', 'radiation', 's.stuck[c.id] === undefined ? s.last[c.id] : s.stuck[c.id]', 's.last[c.id]', ['U', 'J']],
  ['readings not held to the scale', 'radiation', 'Math.max(c.lo, Math.min(c.hi, v))', 'v', ['U']],
  ['any sample point taken', 'radiation', "if (D.points.indexOf(v) < 0) return 'position'; ", '', ['U']],
  ['started clean', 'whole', 'power_mw: on ? kW / 1000 : 0, history: on ? null', 'power_mw: 0, history: on ? null', ['J']],
  ['history not handed over', 'whole', 'history: on ? null : L.history, primary_kg', 'primary_kg', ['J']],
  ['leak not told to radiation', 'whole', 'to_air_kg: (out ? 0 : l.break_kg - ln.break_kg)', 'to_air_kg: 0', ['J']],
  ['quench tank vent not told', 'whole', ' + l.vent_kg - ln.vent_kg + sp.primary', ' + sp.primary', ['J']],
  ['a leak outside counted inside', 'whole', 'to_air_kg: (out ? 0 : l.break_kg', 'to_air_kg: (false ? 0 : l.break_kg', ['J']],
  ['a leak outside takes nothing along', 'whole', 'out_kg: out ? l.break_kg - ln.break_kg : 0', 'out_kg: 0', ['J']],
  ['purge not told to radiation', 'whole', "purge_cfm: c.purge === 'off' ? 0 :", 'purge_cfm: true ? 0 :', ['J']],
  ['orders do not reach it', 'whole', 'return RA.order(st.rad, id, v);', "return '';", ['J']],
  ['faults do not reach it', 'whole', 'return RA.fault(st.rad, id, v);', "return '';", ['J']]
];
require('./nss_jobs.js')({ file: __filename, name: 'run_nss_radiation', title: 'NS Savannah radiation, engine step 2', groups: ['U', 'J'], faults: FAULTS, chosen: MUT.select, src: SRC, load: load, suite: suite });
