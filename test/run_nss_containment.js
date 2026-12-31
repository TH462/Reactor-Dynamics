/* run_nss_containment.js: gate for the NS Savannah's containment (engines/nss/nss_containment.js), engine step 2.
 * U: the module alone: rest as the ship measured it, and the ship's own rupture study replayed with its own water, heat and steel:
 *    SA4 (Hypothetical Accidents 1960) PDF pp 81, 82 and 114, read on the pictures. FIT: three numbers of the data file were moved to
 *    the marked rows; the others are tests. J: in the joined ship. Processes: nss_jobs.js.
 * Run: node test/run_nss_containment.js   (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_protection', 'protection', 'data_containment', 'containment', 'data_radiation', 'radiation', 'data_instruments', 'instruments', 'data_whole', 'whole'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', 'nss_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var TAIL = "(typeof globalThis !== 'undefined' ? globalThis : this)", W = globalThis.RD.pwr2.water, PSI = 6.894757e-3, BTU = 1.055056, LB = 0.45359237, IN = 0.0254;
function load(file, from, to) {
  var root = { RD: { pwr2: globalThis.RD.pwr2 } };
  FILES.forEach(function (f) { var s = SRC[f]; if (f === file) s = s.split(from).join(to); new Function('ROOT', s.split(TAIL).join('(ROOT)'))(root); });
  return root.RD.nss;
}
var F = function (c) { return c * 1.8 + 32; }, PSIG = function (p) { return p / PSI - 14.696; };

function suite(N, say, groups) {
  var K = N.containment, H = N.whole, rec = [], made = {};
  function f(v) { return Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(2); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + want + ' +-' + tol + ' ' + unit + ')'); }
  /* a declared miss: pinned where it is, so that it cannot move unseen */
  function miss(id, text, v, at, band, want, unit) { ck(id, 'MISS ' + text, Math.abs(v - at) <= band, f(v) + ' ' + unit + ', the ship ' + want + '; pinned at ' + at + ' +-' + band); }
  function on(g) { return !groups || groups.indexOf(g) >= 0; }
  var coils = [{ cooled: true, in_c: 35 }, { cooled: true, in_c: 35 }], c, r, r0, st, x, y, i, t;
  function go(c, d, secs, dt) { var r; for (var i = 0; i < Math.round(secs / dt); i++) r = K.step(c, dt, d); return r; }

  if (on('U')) {
    if (say) console.log('\nU  the module alone');
    c = K.create(); r = go(c, { coils: coils, fans: [true, false], primary_c: 264.4 }, 3600, 0.5);
    ck('U1', 'at rest: 140 F above, 115 F below, 0.8 psig, 58 % humid, 8 % oxygen [FSR 9.2.7.2; SA1 p 133; record 30.2]', Math.abs(F(r.upper_c) - 140) < 1 && Math.abs(F(r.lower_c) - 115) < 1 && Math.abs(PSIG(r.pressure_mpa) - 0.8) < 0.1 && Math.abs(r.humidity_pct - 58) < 2 && Math.abs(r.oxygen_pct - 8) < 0.1, f(F(r.upper_c)) + ', ' + f(F(r.lower_c)) + ' F, ' + f(PSIG(r.pressure_mpa)) + ' psig, ' + f(r.humidity_pct) + ' %');
    near('U2', 'the coils carry the design load, 477,000 Btu/hr', (r.coils_kW[0] + r.coils_kW[1]) / BTU * 3600, 477000, 5000, 'Btu/hr');
    x = K.restAt({ primary_c: 264.4, coils: coils, fans: [true] }); y = K.restAt({ primary_c: 264.4, coils: [coils[0], { cooled: false, in_c: 35 }], fans: [true] }); near('U3', 'the resting temperature is found at once', x, 128, 0.2, 'F'); ck('U4', 'one coil alone holds the design load within 10 F [FSR: "would remove the total heat load"]', y > x && y - x < 10, f(y) + ' F');
    c = K.create(); r = go(c, { coils: coils, fans: [], primary_c: 264.4 }, 3600, 0.5); y = go(K.create(), { coils: [], fans: [true], primary_c: 264.4 }, 3600, 0.5); ck('U5', 'no fan, or no cooling water: warmer, and pressure follows', F(r.temp_c) > 131 && F(r.upper_c) > 150 && F(y.temp_c) > 135 && y.pressure_mpa > 1.01 * K.create().P, f(F(r.temp_c)) + ' and ' + f(F(y.temp_c)) + ' F average');
    c = K.create(); go(c, { coils: [], fans: [true], primary_c: 264.4 }, 3600, 0.5); x = go(c, { coils: [], fans: [true], primary_c: 264.4, dk_coil: true, sea_c: 24 }, 1800, 0.5); near('U6', 'the emergency coil, 400,000 Btu/hr, sea at 75 F', x.dk_coil_kW * (128 - 75) / (F(x.temp_c) - 75) / BTU * 3600, 400000, 8000, 'Btu/hr at 128 F');

    /* the ship's study: 65,945 lb and 33.436 million Btu (enthalpy: less PV 0.44) of primary, 8,000 lb and 3.56 of one boiler, 0.426 stored in the
     * fuel, 5 s of 64.7 MW, then decay heat; 32,300 ft3, 130 F, no coils. Released over 25 s, where its curve peaks */
    if (N.data.containment.free_ft3 === 31200) {
      var M = load2(N), at = {}, peak = [0, 0], b0; c = M.create({ temp_f: 130 }); b0 = c.slab.map(function (s) { return s.reduce(function (a, v) { return a + v; }, 0) / s.length; }); t = 0;
      while (t < 3601) {
        var dt = t < 120 ? 0.1 : 0.5, s = []; if (t < 25 - 1e-6) s.push({ kg: 73945 * LB * dt / 25, kJ: 36.97e6 * BTU * dt / 25 });
        s.push({ kg: 0, kJ: dt * (t < 5 ? 65400 * BTU : 64700 * 0.0622 * (Math.pow(t + 0.1, -0.2) - Math.pow(t + 3e6, -0.2))) }); r = M.step(c, dt, { sources: s, primary_c: c.T }); t += dt;
        x = PSIG(r.pressure_mpa); if (x > peak[0]) peak = [x, t]; [10, 30, 100, 300, 1000, 3600].forEach(function (q) { if (Math.abs(t - q) < dt / 2) at[q] = [x, F(r.temp_c)]; });
        if (Math.abs(t - 30) < dt / 2) at.soak = [590000, 79700].map(function (w, k) { return w * 0.12 * 1.8 * (c.slab[k].reduce(function (a, v) { return a + v; }, 0) / c.slab[k].length - b0[k]); });
      }
      near('U7', 'peak pressure of the largest rupture', peak[0], 173, 10, 'psig'); near('U8', 'highest temperature', at[30][1], 365, 6, 'F');
      near('U9', 'FIT  heat into the shell by the end of the blowdown', at.soak[0] / 1e6, 2.15, 0.15, 'million Btu'); near('U10', 'FIT  heat into the inside steel', at.soak[1] / 1e6, 1.148, 0.1, 'million Btu');
      miss('U11', 'at 10 s', at[10][0], 100, 4, 132, 'psig'); near('U12', 'at 100 s', at[100][0], 152, 20, 'psig'); miss('U13', 'at 300 s', at[300][0], 96.5, 4, 128, 'psig'); near('U14', 'at 1,000 s', at[1000][0], 84, 20, 'psig'); near('U15', 'FIT  at an hour', at[3600][0], 52, 6, 'psig'); near('U16', 'water on the bottom [SA4 p 78]', r.water_level_m / IN, 30, 5, 'in');
      x = M.closure(c); ck('U17', 'its books close', Math.abs(x.kg) < 1e-6 && Math.abs(x.kJ) < 1e-3, f(x.kg) + ' kg, ' + f(x.kJ) + ' kJ');
    }
    /* isolation, its sensor, purge */
    c = K.create({ psig: 4 }); r = K.step(c, 0.5, {}); x = K.create({ psig: 5.3 }); y = K.step(x, 0.5, {}); K.fault(c, 'see:pressure', 9); ck('U18', 'isolation at 5 psig, by what its own switch reads', !r.isolate && y.isolate && K.step(c, 0.5, {}).isolate && (K.fault(c, 'see:pressure', false), !K.step(c, 0.5, {}).isolate), 'yes');
    c = K.create({ o2: 0.21 }); K.order(c, 'purge', 'nitrogen'); r = go(c, { coils: coils, fans: [true] }, 7200, 0.5); x = r.oxygen_pct; K.order(c, 'purge', 'air'); r = go(c, { coils: coils, fans: [true] }, 14400, 0.5); y = K.closure(c); ck('U19', 'nitrogen brings oxygen under 10 % in 2 h, air brings it back over 19 % in 4; books close', x < 10 && x > 1 && r.oxygen_pct > 19 && Math.abs(y.kg) < 1e-6 && Math.abs(y.kJ) < 1e-3, f(x) + ', ' + f(r.oxygen_pct) + ' %');
    near('U21', 'air at 70 F and no pressure: SA4 p 123 has 2,420 lb in 32,300 ft3, so', K.create({ temp_f: 70, psig: 0 }).gas / LB, Math.round(2420 * 31200 / 32300), 60, 'lb');
    c = K.create(); r = K.step(c, 0.5, { coils: [{ cooled: false, in_c: 35 }, { cooled: true, in_c: 35 }], fans: [true], primary_c: 264.4 }); ck('U22', 'a coil without water takes nothing', r.coils_kW[0] === 0 && r.coils_kW[1] > 50, f(r.coils_kW[0]) + ', ' + f(r.coils_kW[1]) + ' kW');
    ck('U20', 'unknown orders and faults are refused', K.order(c, 'purge', 'steam') !== '' && K.order(c, 'door', 'open') !== '' && K.fault(c, 'see:pressure', 'x') !== '' && K.fault(c, 'x', 1) !== '', 'yes');
  }

  function fresh(name) { if (!made[name]) made[name] = H.create({ lineup: name }); return H.clone(made[name]); }
  function ride(st, secs, dt, each) { var r = H.read(st), n = Math.round(secs / dt); for (var i = 0; i < n; i++) { r = H.step(st, dt); if (r.held || (each && each(r, (i + 1) * dt) === false)) break; } return r; }
  function hole(d, outside) { return [{ node: 'port_cold_reactor', area_m2: Math.PI * d * d / 4, outside: outside }]; }
  if (on('J')) {
    if (say) console.log('\nJ  in the joined ship');
    st = fresh('in_port'); r0 = H.read(st); r = ride(st, 600, 0.5); ck('J1', 'in port it stands: within 1 F and 0.05 psi in 10 min, coils on the cooling water\'s books', Math.abs(r.containment.temp_c - r0.containment.temp_c) * 1.8 < 1 && Math.abs(r.containment.pressure_mpa - r0.containment.pressure_mpa) / PSI < 0.05 && Math.abs(r.services.coolers.contain_1.heat_kW - r.containment.coils_kW[0]) < 2 && r.containment.coils_kW[0] > 50, f(F(r.containment.temp_c)) + ' F, ' + f(r.containment.coils_kW[0]) + ' kW a coil');
    /* a small leak: what left is what arrived */
    st = fresh('in_port'); H.order(st, 'core', 'breaks', hole(0.012)); H.order(st, 'core', 'spray', 0.2); H.order(st, 'core', 'relief', 0.1); var L0 = Object.assign({}, st.core.ledger), G0 = Object.assign({}, st.contain.in), when = 0; r = ride(st, 600, 0.1, function (r, t) { when = t; return !r.aux.isolate; });
    ck('J2', 'a half inch hole: isolation comes by itself', r.aux.isolate && when > 5 && when < 300, f(when) + ' s'); ride(st, 5, 0.1); r = H.read(st);
    ck('J3', 'and shuts letdown, seal return, cooling of pumps and coils, relief, its block, spray and blowdown; not steam, not feed [EOP 7]', r.aux.letdown.flow_kgs === 0 && !r.services.coolers['PS-P1'].cooled && !r.services.coolers.contain_1.cooled && ['relief', 'relief_block', 'spray', 'blowdown'].every(function (k) { return st.core.orders[k] === 0; }) && r.steam.flows.tg1_kgs > 0.1 && r.steam.feed.kgs[0] > 0.1 && st.core.orders.stop_open[0] === 1, 'yes');
    x = st.core.ledger; y = st.contain.in; ck('J4', 'water that left by the hole and the quench tank is what arrived, kg and kJ', Math.abs(x.break_kg - L0.break_kg + x.vent_kg - L0.vent_kg - (y.water - G0.water)) < 1e-6 && x.break_kg - L0.break_kg > 20 && r.containment.pool_kg + r.containment.steam_kg > 20, f(x.break_kg - L0.break_kg) + ' kg');
    x = H.closure(st); ck('J5', 'books of containment', Math.abs(x.contain_kg) < 1e-6 && Math.abs(x.contain_kJ) < 0.01 && Math.abs(x.core_kg) < 1e-3, f(x.contain_kg) + ' kg');
    ck('J6', 'the break blows against containment\'s pressure', Math.abs(st.core.orders.breaks[0].P_mpa - st.contain.P) < 0.003 && st.contain.P > 0.13, f(PSIG(st.core.orders.breaks[0].P_mpa)) + ' psig');
    st = fresh('in_port'); H.order(st, 'core', 'breaks', hole(0.012, true)); r = ride(st, 60, 0.1); ck('J7', 'the same hole outside: containment sees nothing; a mix of both is refused', !r.aux.isolate && r.containment.pool_kg === 0 && st.core.ledger.break_kg > 100 && H.order(st, 'core', 'breaks', hole(0.01).concat(hole(0.01, true))) !== '', f(st.core.ledger.break_kg) + ' kg');
    /* false signal, and the way out */
    st = fresh('in_port'); H.order(st, 'core', 'relief_block', 1); H.fault(st, 'containment', 'see:pressure', 8); r = ride(st, 10, 0.1); x = r.aux.isolate && st.core.orders.relief_block === 0; y = H.order(st, 'aux', 'isolation_reset'); H.fault(st, 'containment', 'see:pressure', false); ride(st, 1, 0.1); H.order(st, 'aux', 'isolation_reset'); r = ride(st, 20, 0.1);
    ck('J8', 'a false signal isolates; reset is refused while it stands, then valves go back where they were ordered [EOP 7]', x && y !== '' && !r.aux.isolate && st.core.orders.relief_block === 1 && r.services.coolers['PS-P1'].cooled, y);
    st = fresh('in_port'); ride(st, 5, 0.1); H.order(st, 'services', 'CC-P1', 'off'); r = ride(st, 900, 0.5); ck('J9', 'containment fan off: upper part over 140 F, its warning, within 15 min', F(r.containment.upper_c) > 140, f(F(r.containment.upper_c)) + ' F');
    st = fresh('in_port'); H.order(st, 'core', 'breaks', hole(0.32)); y = 0; r = ride(st, 60, 0.1, function (r) { y = Math.max(y, PSIG(r.containment.pressure_mpa)); }); ck('J10', 'the largest pipe, primary only: peak under the study\'s 173 psig, which has a boiler in it, and over 145', !r.held && y < 173 && y > 145, f(y) + ' psig');
    st = fresh('cold'); r = H.read(st); ck('J11', 'cold she has air inside, in port nitrogen', Math.abs(r.containment.oxygen_pct - 21) < 0.1 && Math.abs(H.read(fresh('in_port')).containment.oxygen_pct - 8) < 0.1, f(r.containment.oxygen_pct) + ' %');
    st = fresh('in_port'); H.order(st, 'aux', 'emergency_cooling', 'start'); r = ride(st, 60, 0.1); ck('J12', 'emergency cooling also cools the air [record 21.6]', r.containment.dk_coil_kW > 50, f(r.containment.dk_coil_kW) + ' kW');
    st = fresh('in_port'); H.order(st, 'core', 'relief_block', 1); H.order(st, 'core', 'relief', 1); L0 = Object.assign({}, st.core.ledger); G0 = Object.assign({}, st.contain.in); r = ride(st, 420, 0.1); x = st.core.ledger; y = st.contain.in;
    ck('J13', 'relief valve left open 7 min: the quench tank vents water and air into containment, all of it booked', x.vent_kg - L0.vent_kg > 10 && x.vent_air_kg - L0.vent_air_kg > 1 && Math.abs(x.vent_kg - L0.vent_kg - y.water + G0.water) < 1e-6 && Math.abs(x.vent_air_kg - L0.vent_air_kg - y.gas + G0.gas) < 1e-6, f(x.vent_kg - L0.vent_kg) + ' kg');
    st = fresh('in_port'); r0 = H.read(st); H.fault(st, 'containment', 'see:pressure', 8); t = 0; ride(st, 900, 0.5, function (r, s) { t = s / 60; return r.core.level_in < r0.core.level_in + 15; }); r = H.read(st);
    miss('J14', 'false isolation: seal water has nowhere to go but in; level 15 in up after', t, 3.8, 0.6, '"will probably take about 15 minutes" (EOP 7), which asks 5 gpm of seals that take in 10', 'min');
    ck('J15', 'and pressure rises slowly, with no scram [RST p 121]', r.core.P_mpa > r0.core.P_mpa + 0.1 && r.core.P_mpa < r0.core.P_mpa + 0.7 && !r.protection.scram, f(PSIG(r0.core.P_mpa)) + ' to ' + f(PSIG(r.core.P_mpa)) + ' psig');
  }
  /* the study's own volume, and no heat from pipes */
  function load2(N) { var root = { RD: { pwr2: globalThis.RD.pwr2, nss: { data: { containment: Object.assign({}, N.data.containment, { free_ft3: 32300, load_kW: 1e-6 }) } } } }; new Function('ROOT', suite.src.split(TAIL).join('(ROOT)'))(root); return root.RD.nss.containment; }
  return rec;
}
suite.src = SRC.containment;
var plain = load; load = function (file, from, to) { suite.src = file === 'containment' ? SRC.containment.split(from).join(to) : SRC.containment; return plain(file, from, to); };
var FAULTS = [
  ['volume a tenth less', 'data_containment', 'free_ft3: 31200', 'free_ft3: 28000', ['U']],
  ['design load doubled', 'data_containment', 'load_kW: 140', 'load_kW: 280', ['U', 'J']],
  ['coils see warmer water', 'data_containment', 'water_f: 95', 'water_f: 60', ['U']],
  ['one coil does half', 'data_containment', 'one_coil: 0.9', 'one_coil: 0.5', ['U']],
  ['no spread of temperature', 'data_containment', 'upper_f: 12, lower_f: -13', 'upper_f: 0, lower_f: 0', ['U', 'J']],
  ['a fan makes no difference', 'data_containment', 'fan_none: 0.15', 'fan_none: 1', ['U']],
  ['emergency coil a third', 'data_containment', 'dk_coil_kW: 117', 'dk_coil_kW: 39', ['U', 'J']],
  ['walls take nothing', 'containment', 'st.U -= e; return e / h;', 'x.fill(C(130)); return 0;', ['U']],
  ['jet does not stir', 'data_containment', 'stir_per_kgs: 0.8e-3', 'stir_per_kgs: 0', ['U']],
  ['film a third', 'containment', 'return h * BTU', 'return h / 3 * BTU', ['U']],
  ['film three times', 'containment', 'return h * BTU', 'return 3 * h * BTU', ['U']],
  ['no shielding behind the shell', 'data_containment', 'touch_btuhrft2F: 20', 'touch_btuhrft2F: 0', ['U']],
  ['inside steel twice the surface', 'data_containment', 'inside: { ft2: 3300', 'inside: { ft2: 9000', ['U']],
  ['shell half as heavy', 'data_containment', 'lb: 590000', 'lb: 200000', ['U']],
  ['wall heat lost from the books', 'containment', 'st.U -= e; return', 'st.U -= 0.99 * e; return', ['U', 'J']],
  ['water level half', 'containment', 'if (L * (r * r', 'if (2 * L * (r * r', ['U']],
  ['steam starts dry', 'data_containment', 'start_rh: 0.58', 'start_rh: 0.2', ['U']],
  ['isolation at 10 psig', 'data_containment', 'isolate_psig: 5', 'isolate_psig: 10', ['U', 'J']],
  ['isolation never clears', 'data_containment', 'clear_psig: 4.5', 'clear_psig: -9', ['U', 'J']],
  ['isolation goes by truth', 'containment', "st.stuck['see:pressure'] === undefined ? psig(st.P) : st.stuck['see:pressure']", 'psig(st.P)', ['U', 'J']],
  ['purge brings no nitrogen', 'containment', "st.purge === 'air' ? 0.21 * m : 0", '0.21 * m', ['U']],
  ['purge brings no air', 'containment', "st.purge === 'air' ? 0.21 * m : 0", '0', ['U']],
  ['any purge order taken', 'containment', "if (['off', 'air', 'nitrogen'].indexOf(x) < 0) return 'position'; ", '', ['U']],
  ['resting temperature not used', 'whole', 'Object.assign({}, L.contain, { temp_f', 'Object.assign({}, L.contain, { temp: 0, nothing', ['J']],
  ['cold starts inert', 'data_whole', 'contain: { o2: 0.21 }', 'contain: {}', ['J']],
  ['break lost on the way', 'whole', 'kg: out ? 0 : l.break_kg', 'kg: out ? 0 : 0.9 * l.break_kg', ['J']],
  ['quench tank vent lost', 'whole', '{ kg: l.vent_kg - ln.vent_kg', '{ kg: 0', ['J']],
  ['quench tank air lost', 'whole', 'air_kg: l.vent_air_kg - ln.vent_air_kg', 'air_kg: 0', ['J']],
  ['a hole outside fills containment', 'whole', 'out = st.breaks.length && st.breaks[0].outside', 'out = false', ['J']],
  ['break against the open air', 'whole', 'b.outside ? b.P_mpa || 0.101325 : st.contain.P', '0.101325', ['J']],
  ['isolation not passed on', 'whole', 'sg.isolate = c.isolate;', '', ['J']],
  ['isolation forgets the relief block', 'whole', "SHUT = ['relief', 'relief_block',", "SHUT = ['relief',", ['J']],
  ['isolation shuts them for good', 'whole', 'o[k] = a0.isolate ? 0 : st.valves[k];', 'if (a0.isolate) st.valves[k] = 0; o[k] = st.valves[k];', ['J']],
  ['isolation shuts the boiler stops', 'whole', "    o.breaks = st.breaks.map(", "    if (a0.isolate) o.stop_open = [0, 0];\n    o.breaks = st.breaks.map(", ['J']],
  ['coil heat not told to the cooling water', 'whole', 'contain_1: st.contain.coils_kW[0]', 'contain_1: 0', ['J']],
  ['coils run without water', 'containment', 'return !!c.cooled;', 'return true;', ['U']],
  ['fan not seen', 'whole', "fans: [m['CC-P1'].running, m['CC-P2'].running], dk_coil", 'fans: [true], dk_coil', ['J']],
  ['emergency coil not wired', 'whole', 'dk_coil: a.emergency_cooling.containment_coil_kgs > 0', 'dk_coil: false', ['J']],
  ['books of the core forget a break', 'plant', 'l.other_kg += inKg - R.break_kg;', 'l.other_kg += inKg - 0.99 * R.break_kg;', ['J']]
];
require('./nss_jobs.js')({ file: __filename, name: 'run_nss_containment', title: 'NS Savannah containment, engine step 2', groups: ['U', 'J'], faults: FAULTS, chosen: MUT.select, src: SRC, load: function (a, b, c) { return load(a, b, c); }, suite: suite });
