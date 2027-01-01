/* run_nss_voyage.js: the acceptance tests of the spec, section 11, that need the whole ship under way: T6 to T10, T13, T14. Limits were written
 * before the runs. MISS: a declared miss, pinned at its value with its cause; red if the value moves either way or starts to pass.
 * Feed is held by a hand at the gauge glass (below), as the ship's automatic feed control is not built.
 * Run: node test/run_nss_voyage.js   (--no-mutations to skip the faults: forced non-zero, never a baseline) */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js'), ENG = path.join(__dirname, '..', 'engines');
['water', 'vtable', 'break'].forEach(function (f) { require(path.join(ENG, 'pwr2', 'pwr2_' + f + '.js')); });
var FILES = ['data_loop', 'core', 'loop', 'data_reactor', 'reactor', 'data_boiler', 'boiler', 'data_pressurizer', 'pressurizer', 'plant', 'data_services', 'electric', 'services', 'data_steam', 'steam', 'ship', 'data_aux', 'aux', 'data_protection', 'protection', 'data_containment', 'containment', 'data_radiation', 'radiation', 'data_instruments', 'instruments', 'data_whole', 'whole'], SRC = {};
FILES.forEach(function (f) { SRC[f] = fs.readFileSync(path.join(ENG, 'nss', 'nss_' + f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
var TAIL = "(typeof globalThis !== 'undefined' ? globalThis : this)";
function load(file, from, to) { var root = { RD: { pwr2: globalThis.RD.pwr2 } }; FILES.forEach(function (f) { var s = SRC[f]; if (f === file) s = s.split(from).join(to); new Function('ROOT', s.split(TAIL).join('(ROOT)'))(root); }); return root.RD.nss; }

function suite(N, say, groups) {
  var H = N.whole, rec = [], PUMPS = ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'];
  function F(c) { return 1.8 * c + 32; } function psig(p) { return p * 145.0377 - 14.7; } function f(v) { return typeof v === 'number' ? v.toFixed(1) : String(v); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + want + ' +-' + tol + ' ' + unit + ')'); }
  function miss(id, text, v, want, tol, pinned, pin, unit) { ck(id, 'MISS  ' + text, Math.abs(v - want) > tol && Math.abs(v - pinned) <= pin, f(v) + ' (' + want + ' +-' + tol + ' ' + unit + '; pinned at ' + pinned + ' +-' + pin + ')'); }
  function note(t) { if (say) console.log('  report     ' + t); }
  function o(s, part, id, v) { var w = H.order(s, part, id, v); if (w) throw new Error('refused: ' + part + ' ' + id + ' ' + v + ': ' + w); }
  function all(s, ids, v) { ids.forEach(function (i) { o(s, 'services', i, v); }); }
  /* at sea: four pumps at full, one main feed pump, throttle and speed as they settle together */
  function sea(thr, mw, rpm, kn, more) {
    var b = JSON.parse(JSON.stringify(N.data.whole.LINEUPS.in_port)), x = more || {}; Object.assign(b, { boiler_lb: undefined, mode: 'run', power_mw: mw, rpm: rpm, knots: kn }, x);
    PUMPS.forEach(function (p) { b.switches[p] = 'full'; }); b.steam = Object.assign({ feed_valve: [0.4, 0.4], main_feed: [true, false], evaporator: 1, throttle_ahead: thr }, x.steam); return H.create({ lineup: b });
  }
  /* a hand on each feed valve: feed as much as leaves, a little more when the water is low */
  function ride(s, events, seconds, dt, look, feed) {
    var r = H.read(s), w0 = r.core.boilers.map(function (b) { return b.water_kg; }), v = s.steam.orders.feed_valve.slice(), n = Math.round(seconds / dt), k = 0, i;
    for (i = 0; i < n; i++) {
      while (k < events.length && i * dt >= events[k][0] - 1e-9) events[k++][1]();
      if (feed) { v = v.map(function (x, j) { var want = r.core.steam_kgs / 2 + 0.02 * (w0[j] - r.core.boilers[j].water_kg); return Math.max(0, Math.min(1, x + dt / 150 * (want - r.steam.feed.kgs[j]))); }); o(s, 'steam', 'feed_valve', v); }
      r = H.step(s, dt); if (r.held) throw new Error('held: ' + r.held_why); if (look) look((i + 1) * dt, r);
    } return r;
  }
  var N_W = globalThis.RD.pwr2.water;
  function lifted(r) { return r.core.boilers.some(function (b) { return [].concat(b.safety_open).some(Boolean); }); }
  /* main steam gone in so many seconds: the studies' own ramp, faster than the ship's valve */
  function cut(s, sec) { N.data.steam.STROKE.ahead_fast = sec; o(s, 'steam', 'throttle_ahead', 0); o(s, 'steam', 'throttle_fast', true); }
  function drop(s, sec, t) { var q = { drum: 0, P: 0, T: 0, lift: 0 }; cut(s, sec); q.r = ride(s, [], t, 0.1, function (t, r) { q.drum = Math.max(q.drum, psig(r.core.boilers[0].pressure_mpa)); q.P = Math.max(q.P, psig(r.core.P_mpa)); q.T = Math.max(q.T, F(r.core.T_avg_c)); if (!q.lift && lifted(r)) q.lift = t; }, true); return q; }
  var G = {
    A: function () { var q = drop(sea(1, 80, 112, 22.5, { steam: { nozzles: 36 } }), 3, 160);
      ck('T6', '[study] 80 MW, steam 100 to about 16 % in 3 s: no boiler safety valve lifts (795 psig)', !q.lift && q.drum < 795, 'drum peaks at ' + f(q.drum)); near('T6b', '[study] average temperature peaks as worked out by hand', q.T, 531, 3, 'F');
      note('T6: primary peaks at ' + f(q.P) + ' psig; reactor: ' + (q.r.protection.first || 'no scram')); },
    B: function () { var q = drop(sea(1, 70, 109, 22), 1, 300);
      /* the study's 20 MW is 10 of load and 10 through the relief valves. Ours stop 12 psi short: the boiler's steel, which the study does not name, takes the difference */
      miss('T9', '[study] turbine trip from 69 MW, rods still: drum pressure reaches the safety valves, 795 psig', q.drum, 800, 5, 783, 4, 'psig'); miss('T9b', '[study] power levels out', q.r.core.thermal_mw, 20, 3, 13.4, 1.2, 'MW'); },
    C: function () { var s = sea(1, 70, 109, 22, { level_in: 40 }), T0 = F(H.read(s).core.T_avg_c), pk = 0, at = 0;
      /* the ship's own log, RST p 192. Emergency cooling starts by itself when no pump is at full speed in RUN. To 36 min 30 s, when rods were pulled again */
      var r = ride(s, [[0, function () { o(s, 'protection', 'scram'); }], [7, function () { all(s, ['PS-P1', 'PS-P3'], 'half'); all(s, ['PS-P2', 'PS-P4'], 'off'); }], [15, function () { o(s, 'aux', 'PP-7V', 0); }], [20, function () { o(s, 'core', 'stop_open', [0, 0]); }], [210, function () { o(s, 'services', 'PS-P1', 'full'); }], [240, function () { o(s, 'aux', 'PP-7V', 0.44); }], [420, function () { o(s, 'services', 'PS-P3', 'full'); }]], 2190, 0.25, function (t, r) { if (t > 60 && psig(r.core.P_mpa) > pk) { pk = psig(r.core.P_mpa); at = t; } }, true);
      near('T10', '[test] scram from 70 MW, to the first rod out: average falls', T0 - F(r.core.T_avg_c), 24, 3, 'F'); ck('T10b', 'emergency cooling came on by itself', r.aux.emergency_cooling.on, r.aux.emergency_cooling.on); note('T10: pressurizer peaks at ' + f(pk) + ' psig at ' + f(at) + ' s; the ship 1900 at 210 s (step 3 of the spec)'); },
    D: function () { var s = sea(0, 6.9, 0, 0, { mode: 'start', steam: { evaporator: 0, main_feed: [false, false] } }), r, T0, P0;
      /* one generator at about 1,000 kW, as in the trial: the other is stopped, and ten minutes to settle */
      o(s, 'services', 'tg_2', 'stop'); r = ride(s, [], 600, 0.25, null, true); T0 = F(r.core.T_avg_c); P0 = r.core.thermal_mw;
      /* RST p 113: diesels loaded, turbine generator secured, both boilers shut in, pumps slowed; rods out again after about 40 min */
      r = ride(s, [[0, function () { o(s, 'protection', 'scram'); }], [60, function () { all(s, ['PS-P1', 'PS-P3'], 'half'); all(s, ['PS-P2', 'PS-P4'], 'off'); }], [90, function () { all(s, ['tg_1', 'tg_2'], 'stop'); o(s, 'core', 'stop_open', [0, 0]); }]], 2400, 0.25, null, true);
      /* when the pumps and the generator were changed over is not in the record; the times here are an estimate */
      miss('T13', '[test] scram at 10 % power, to the first rod out: primary falls', T0 - F(r.core.T_avg_c), 15, 3, 18.4, 0.9, 'F'); note('T13: started at ' + f(P0) + ' MW'); },
    E: function () { var s = H.create({ lineup: 'hot_shutdown' }), T = [], r; o(s, 'core', 'stop_open', [0, 0]); o(s, 'aux', 'PP-7V', 0); all(s, ['SL-P1', 'SL-P2', 'SL-P3', 'SL-P4', 'SL-P5'], 'off'); o(s, 'aux', 'emergency_cooling', 'start');
      r = ride(s, [], 3600, 0.5, function (t, r) { if (t === 1200 || t === 3600) T.push(F(r.core.T_avg_c)); });
      /* the cooler takes its rated 4 million Btu/hr. The rate follows from the heat capacity: K divides by 200,000 Btu/F, her drawings give 139,000 (spec 4.5, open) */
      miss('T8', '[test] emergency cooling alone, 2 pumps at half: F per hour, no more than 20', (T[0] - T[1]) * 1.5, 10, 10, 26.6, 2, 'F/hr'); near('T8b', 'the cooler takes its rated heat', r.aux.emergency_cooling.cooler_kW * 3.41214 / 1000, 4, 0.3, 'million Btu/hr'); },
    I: function () { var b = JSON.parse(JSON.stringify(N.data.whole.LINEUPS.hot_shutdown)), s, pk = 0, T = 0, at = 0, rel = 0; b.history = { power_mw: 80, hours: 5000, down_h: 0.0003 };       /* endless running at 80 MW, scram a second ago, boilers at 508 F: Figures 1 and 2 of the study */
      s = H.create({ lineup: b }); o(s, 'core', 'stop_open', [0, 0]); o(s, 'aux', 'PP-7V', 0); all(s, PUMPS, 'off'); ['tg_1', 'tg_2', 'dg_1', 'dg_2'].forEach(function (g) { o(s, 'services', g, 'stop'); });
      var r = ride(s, [], 2700, 0.25, function (t, r) { pk = Math.max(pk, psig(r.core.P_mpa)); if (r.core.now.relief_kgs > 0) rel = rel || t; if (t > 600 && F(r.core.T_avg_c) > T) { T = F(r.core.T_avg_c); at = t / 60; } });
      ck('T14', 'all power lost: the emergency diesel and emergency cooling come on by themselves', r.services.electric.edg.closed && r.aux.emergency_cooling.on, [r.services.electric.edg.closed, r.aux.emergency_cooling.on]);
      /* the study squeezes the pressurizer's steam with no loss: 2,040 psia. Here steam condenses on the wall and the surge water over the half hour. The spec's limit, a lift at 30 min, belongs to that assumption */
      miss('T14b', '[study] primary pressure peaks', pk, 2025, 25, 1750, 15, 'psig'); near('T14c', '[study] hottest average: the study has its boilers, and so the water round them, at 519', T, 519, 5, 'F'); note('T14: hottest at ' + f(at) + ' min, study 48; relief ' + (rel ? 'at ' + f(rel / 60) + ' min' : 'never')); },
    J: function () { var s = sea(0.422, 40, 87, 19, { P_psig: 1700 }), r = H.read(s), P0 = psig(r.core.P_mpa), L0 = r.core.level_in; ['1', '2', '3', '4', '5A', '5B'].forEach(function (b) { o(s, 'services', 'heater_' + b, 1); }); o(s, 'core', 'spray', 1);
      r = ride(s, [], 300, 0.1); near('T7', '[fit] full spray against every heater, 5 min, from 1700: pressure falls by', P0 - psig(r.core.P_mpa), 165, 10, 'psi'); note('T7: level ' + f(L0) + ' to ' + f(r.core.level_in) + ' in, spray ' + r.core.now.spray_kgs.toFixed(2) + ' kg/s'); },
    /* steam lines broken at sea, 69 MW, the ship's own alarms and scram (EOP 3, record 17.7). The hands stay off, as in the first half minute */
    K: function () { var s = sea(1, 70, 109, 22), r = ride(s, [], 60, 0.1, null, true), q, V, z, y;
      function broken(id, v, t, ev) { var x = H.restore(H.save(s)), q = { lit: {}, pk: 0, in2: 0, scram: 0, why: '', cont: 0, at8: null, kg: 0, kJ: 0 }, T0 = r.core.loop.pass2.T_in, B0 = r.core.loop.T.port_tube_8, c0 = Object.assign({}, x.contain.in), w = H.fault(x, 'steam_line', id, v); if (w) throw new Error(w);
        q.r = ride(x, (ev || []).map(function (e) { return [e[0], function () { e[1](x); }]; }), t, 0.1, function (t, y) { var g = y.instruments.gauges, b = y.core.now.boilers[0]; q.kg += b.torn_kgs * 0.1; q.kJ += b.torn_kW * 0.1; q.pk = Math.max(q.pk, y.core.fission_mw); q.cont = Math.max(q.cont, g.containment_high_psig); y.instruments.lit.forEach(function (n) { q.lit[n] = q.lit[n] || t; });
          if (!q.in2 && 1.8 * (T0 - y.core.loop.pass2.T_in) >= 2) q.in2 = t; if (!q.scram && y.protection.scram) { q.scram = t; q.why = y.protection.first; } if (!q.at8 && t > 7.95) q.at8 = { mw: y.core.fission_mw, rpm: y.ship.rpm }; if (!q.fall && t > 14.95) q.fall = 1.8 * (B0 - y.core.loop.T.port_tube_8); });
        q.inKg = x.contain.in.water - c0.water; q.inKJ = x.contain.in.kJ - c0.kJ; q.c = H.closure(x); return q; }
      function shut(x) { o(x, 'core', 'stop_open', [0, 0]); }
      q = V = broken('port', { in2: 50.3, inside: true }, 60);
      ck('K1', '[test] the tell-tale of EOP 3: the shaft slows while the power rises, and she scrams at 120 % (96 MW)', q.at8.mw > r.core.fission_mw + 5 && q.at8.rpm < r.ship.rpm - 2 && q.why === 'power_run' && q.pk > 96, f(r.core.fission_mw) + ' to ' + f(q.at8.mw) + ' MW, ' + f(r.ship.rpm) + ' to ' + f(q.at8.rpm) + ' rpm at 8 s; ' + q.why + ' at ' + f(q.scram) + ' s');
      ck('K2', '[test] port line broken inside, before the meter: containment alarms, high steam flow does not', q.lit[22] && !q.lit[64] && !q.lit[81] && q.cont > 20 && q.r.instruments.gauges.steam_port_klb < 1, 'containment ' + f(q.cont) + ' psig');
      ck('K3', '[test] ...the other boiler keeps its steam: the stop-check valve lets none back', q.r.core.boilers[1].pressure_mpa > 2 * q.r.core.boilers[0].pressure_mpa, q.r.core.boilers.map(function (b) { return f(psig(b.pressure_mpa)); }).join(' and ') + ' psig at 60 s');
      ck('K7', '...what the boiler lost is what containment got, but for its own small sources', Math.abs(q.inKg / q.kg - 1) < 0.01 && Math.abs(q.inKJ / q.kJ - 1) < 0.01 && q.kg > 1000, f(q.kg) + ' and ' + f(q.inKg) + ' kg, ' + f(q.kJ / 1000) + ' and ' + f(q.inKJ / 1000) + ' MJ');
      z = q.r.core.boilers[0].pressure_mpa; y = q.r.containment.pressure_mpa / z; y = 0.667 * 50.3 * 0.0254 * 0.0254 * Math.sqrt(z * 1e6 * N_W.rho_v_sat(z) * (1 - Math.pow(Math.max(0, (y - 0.55) / 0.45), 2)));
      ck('K8', '...the pressure in containment holds the flow back, as the formula has it', Math.abs(q.r.core.now.boilers[0].torn_kgs / y - 1) < 0.05, f(q.r.core.now.boilers[0].torn_kgs) + ' and ' + f(y) + ' kg/s at 60 s, ' + f(psig(q.r.containment.pressure_mpa)) + ' psig outside');
      miss('K9', '[test] EOP 3: water leaving the boiler falls "as much as 15F in fifteen seconds if the rupture were very large"', q.fall, 15, 3, 51.8, 2, 'F');
      near('R5', '[test] 2 F colder at the core inlet, 26 in2 of the shared line', (y = broken('header', { in2: 26 }, 30)).in2, 7.5, 0.5, 's'); miss('R5b', '[test] ...full port break', q.in2, 7.5, 0.5, 6, 0.3, 's');
      ck('K5', '[test] the shared line: both drums fall together, high total steam flow', Math.abs(y.r.core.boilers[0].pressure_mpa - y.r.core.boilers[1].pressure_mpa) < 0.05 && psig(y.r.core.boilers[0].pressure_mpa) < 420 && y.lit[81], y.r.core.boilers.map(function (b) { return f(psig(b.pressure_mpa)); }).join(' and ') + ' psig at 30 s; scram ' + f(y.scram) + ' s; water leaving the boiler ' + f(y.fall) + ' F colder at 15 s');
      q = broken('port', { in2: 50.3, metered: true }, 60, [[30, shut]]); z = broken('port', { in2: 50.3 }, 60, [[30, shut]]);
      ck('K4', '[test] the same past the meter: high steam flow, no containment alarm', q.lit[64] && q.lit[81] && !q.lit[22] && q.cont < 2, 'containment ' + f(q.cont) + ' psig');
      ck('K10', '[test] EOP 3: the shut stop saves the steam if the break is past it; "if one drum still falls, the break is there"', q.r.core.now.boilers[0].torn_kgs === 0 && z.r.core.now.boilers[0].torn_kgs > 5 && q.r.core.boilers[0].pressure_mpa > 1.5 * z.r.core.boilers[0].pressure_mpa, f(psig(q.r.core.boilers[0].pressure_mpa)) + ' and ' + f(psig(z.r.core.boilers[0].pressure_mpa)) + ' psig 30 s after the stops');
      z = [V, q, y].map(function (x) { return Math.max(Math.abs(x.c.boilers_kg), Math.abs(x.c.steam_given_kg), Math.abs(x.c.contain_kg)); }); ck('K6', 'the books of boilers, steam plant and containment close, kg', Math.max.apply(null, z) < 0.01, z.map(function (x) { return x.toExponential(1); }).join(', '));
      note('K: energy books of the primary ' + f(V.c.core_kJ) + ', ' + f(q.c.core_kJ) + ', ' + f(y.c.core_kJ) + ' kJ'); },
    /* a boiler's feed line torn at sea, 69 MW, no hand on anything (EOP 3, record 17.7) */
    M: function () { var s = sea(1, 70, 109, 22), r = ride(s, [], 60, 0.1, null, true), g0 = r.instruments.gauges, q, z, y, x; g0 = { feed: g0.feed_port_klb, steam: g0.steam_port_klb, da: r.steam.deaerator.level_in, was: r.instruments.lit.slice() };
      function torn(in2, inside, t) { var x = H.restore(H.save(s)), q = { lit: {}, scram: 0 }, w = H.fault(x, 'feed_line', 'port', { in2: in2, inside: inside }); if (w) throw new Error(w);
        q.r = ride(x, [], t, 0.1, function (t, y) { y.instruments.lit.forEach(function (n) { if (g0.was.indexOf(n) < 0) q.lit[n] = q.lit[n] || t; }); if (Math.abs(t - 10) < 0.01) q.at = { feed: y.instruments.gauges.feed_port_klb, steam: y.instruments.gauges.steam_port_klb, lvl: y.core.boilers[0].level_in }; }); q.c = H.closure(x); return q; }
      q = torn(11.5, true, 60); z = torn(11.5, false, 60); y = torn(1, true, 45);
      ck('M1', '[test] EOP 3: high feed flow, steam flow steady, the drum level falls', q.at.feed > g0.feed + 15 && Math.abs(q.at.steam / g0.steam - 1) < 0.05 && q.at.lvl < -5, 'feed ' + f(g0.feed) + ' to ' + f(q.at.feed) + ', steam ' + f(g0.steam) + ' to ' + f(q.at.steam) + ' thousand lb/hr, level ' + f(q.at.lvl) + ' in at 10 s');
      ck('M2', '[test] inside: the containment alarm at once, then low drum level to port alone', q.lit[22] < 3 && q.lit[66] > 5 && q.lit[66] < 25 && !q.lit[46], 'windows 22 at ' + f(q.lit[22]) + ' s, 66 at ' + f(q.lit[66]) + ' s');
      ck('M3', '[test] outside: the same at the boiler, containment never stirs', !z.lit[22] && Math.abs(z.lit[66] - q.lit[66]) < 1 && Math.abs(z.at.feed - q.at.feed) < 3, 'window 66 at ' + f(z.lit[66]) + ' s');
      ck('M4', '[test] the deaerator pays for the water', q.r.steam.deaerator.level_in < g0.da - 2, f(g0.da) + ' to ' + f(q.r.steam.deaerator.level_in) + ' in');
      ck('M5', 'a hole of 1 in2: the feed meter does not tell, the level does, and slower', Math.abs(y.r.instruments.gauges.feed_port_klb - g0.feed) < 3 && y.at.lvl > q.at.lvl + 5 && y.lit[66] > q.lit[66] + 15, 'feed ' + f(y.r.instruments.gauges.feed_port_klb) + ', window 66 at ' + f(y.lit[66]) + ' s');
      ck('M7', 'steam asked for the feed pumps goes by the hole as well: none owed, kg', Math.abs(q.r.steam.owed_kg) < 0.05, f(q.r.steam.owed_kg));
      x = [q, z, y].map(function (v) { return Math.max.apply(null, ['boilers_kg', 'feed_given_kg', 'steam_kg', 'contain_kg'].map(function (k) { return Math.abs(v.c[k]); })); }); ck('M6', 'the books of boilers, feed, steam plant and containment close, kg', Math.max.apply(null, x) < 0.01, x.map(function (v) { return v.toExponential(1); }).join(', ')); },
    /* BAW-1260 6.3, the 10 in line both boilers share broken at 69 MW, no scram, rods still (PDF pp 72-74): core and boilers alone. A third of the
     * opening against time (Figures 44, 45), read off the curves +-7 MW and +-5 F; then highest power and lowest temperature by size (Figures 48, 49) */
    L: function () { var P = N.plant, q = [1 / 3, 0.5, 1].map(function (part, j) { var s = P.create({ power_mw: 69, pumps: ['full', 'full', 'full', 'full'], tavg_f: 508, demand: 'valve' }), i, out = { top: 0, low: 999, first: 0 }, x; function steam() { var n = s.now; return (n.header_torn_kgs) * (N_W.h_g(P.read(s).header_mpa) - s.orders.feed_h) / 1000; }
        for (i = 1; i <= 5000; i++) { P.step(s, 0.02, i === 1 ? { header_break: part * 78.5 * 0.0254 * 0.0254 } : {}); if (s.held) throw new Error('held: ' + s.held_why); if (i === 1) out.first = steam(); if (i % 25) continue; x = P.read(s); out[i / 50] = { mw: x.fission_mw, T: F(x.T_avg_c), S: F(N_W.T_sat(x.boilers[0].pressure_mpa)), all: (s.now.boilers[0].steam_kgs + s.now.boilers[1].steam_kgs) * (N_W.h_g(x.header_mpa) - s.orders.feed_h) / 1000 }; out.top = Math.max(out.top, x.fission_mw); out.low = Math.min(out.low, F(x.T_avg_c)); } out.c = P.closure(s); return out; }), a = q[0];
      near('L1', '[study] a third: power still level at 8 s', a[8].mw, 69, 7, 'MW'); near('L2', '[study] ...at 20 s', a[20].mw, 90, 7, 'MW'); near('L3', '[study] ...at 30 s', a[30].mw, 104, 7, 'MW'); near('L4', '[study] ...at 40 s', a[40].mw, 112, 7, 'MW'); near('L5', '[study] ...at 64 s', a[64].mw, 119, 7, 'MW'); near('L6', '[study] ...average temperature at 20 s', a[20].T, 500, 5, 'F');
      miss('L7', '[study] ...lowest average', a.low, 495, 5, 486.6, 1.5, 'F'); near('L8', '[study] half: highest power', q[1].top, 135, 7, 'MW');
      /* the study's full break starts at 380 MW of steam, ours near 300: the lines from the boilers hold it back [estimate: 15 psi at rated flow] */
      miss('L9', '[study] full: highest power', q[2].top, 165, 10, 145.3, 3, 'MW'); near('L10', '[study] ...lowest average', q[2].low, 480, 5, 'F');
      /* the break itself: at a third it passes too much, at full too little, so the lines alone do not explain it. The study's boilers also start 11 F colder */
      miss('L12', '[study] a third: steam through the break at first (380 / 3)', a.first, 127, 8, 152, 4, 'MW'); miss('L13', '[study] full: the same', q[2].first, 380, 20, 288, 8, 'MW'); miss('L14', '[study] a third: all steam at 64 s', a[64].all, 119, 7, 134, 3, 'MW');
      miss('L15', '[study] ...steam temperature at 20 s', a[20].S, 421, 5, 434.3, 1.5, 'F'); miss('L16', '[study] ...at 64 s', a[64].S, 408, 5, 425.8, 1.5, 'F');
      ck('L11', 'boiler water booked, kg', q.every(function (x) { return Math.abs(x.c.boiler_kg) < 0.01; }), q.map(function (x) { return x.c.boiler_kg.toExponential(1); }).join(', ')); note('L: steam through the break at first ' + q.map(function (x) { return f(x.first); }).join(', ') + ' MW; energy books ' + q.map(function (x) { return f(x.c.energy_kJ); }).join(', ') + ' kJ'); }
  };
  groups.forEach(function (g) { G[g](); }); return rec;
}
var F = [
  ['boiler safety valves open 30 psi early', 'data_boiler', 'open_psig: [795, 805]', 'open_psig: [765, 775]', ['A', 'B']],
  ['no steel in the boilers', 'data_boiler', 'btuF: 3500', 'btuF: 35', ['A', 'B', 'C']],
  ['Doppler too strong', 'data_reactor', "doppler_factor:   N(1.41", "doppler_factor:   N(3.4", ['A', 'B']],
  ['no steel in the vessel wall', 'data_loop', "vessel_wall: { C: 28000 * 0.549", "vessel_wall: { C: 280 * 0.549", ['C', 'D', 'E']],
  ['decay heat doubled', 'data_reactor', "fraction:         N([0.0268319, 0.0193747, 0.00772324, 0.00597980", "fraction:         N([0.0268319, 0.0393747, 0.02772324, 0.02597980", ['C', 'I']],
  ['the signal starts no emergency cooling', 'aux', "if (q.start && !st.dk.was) order(st, 'emergency_cooling', 'start');", '', ['C', 'I']],
  ['emergency cooler at half duty', 'data_aux', 'rated_btuhr: 4e6', 'rated_btuhr: 2e6', ['C', 'E']],
  ['Doppler weak', 'data_reactor', "doppler_factor:   N(1.41", "doppler_factor:   N(0.2", ['A']],
  ['spray at 20 gpm', 'data_pressurizer', "N(31, 'gpm'", "N(20, 'gpm'", ['J']],
  ['heaters twice as strong', 'data_pressurizer', "N(222, 'kW'", "N(444, 'kW'", ['J']],
  ['a broken line passes half', 'data_boiler', 'break_flow: 0.667', 'break_flow: 0.333', ['K', 'L']],
  ['feed meter reads the drum side', 'instruments', 'r.feed_line ? r.feed_line[i].metered_kgs : u[i].feed_kgs', 'u[i].feed_kgs', ['M']],
  ['feed spill inside goes to the sea', 'whole', 'st.feed_torn[k].inside ? spilt[j]', 'false ? spilt[j]', ['M']],
  ['feed spill outside goes to containment', 'whole', 'st.feed_torn[k].inside ? spilt[j]', 'true ? spilt[j]', ['M']],
  ['feed valves see the drum, not the hole', 'whole', 'holes[k] ? holes[k].P : b.pressure_mpa', 'b.pressure_mpa', ['M']],
  ['every feed hole is a full one', 'whole', 'area = t.in2 * IN2', 'area = F.in2 * IN2', ['M']],
  ['the demand sees the drum, not the hole', 'whole', 'if (z) drums[k] = z.P;', '', ['M']],
  ['spilt feed not counted at sea', 'whole', 'st.feed_spilt_kg += f;', '', ['M']],
  ['the break inside goes to the sea', 'whole', 'x = st.torn[k].inside ? dt : 0;', 'x = 0;', ['K']],
  ['containment gets half the steam', 'whole', 'return { kg: b.torn_kgs * x, kJ: b.torn_kW * x }', 'return { kg: b.torn_kgs * x / 2, kJ: b.torn_kW * x }', ['K']],
  ['containment gets half the heat', 'whole', 'return { kg: b.torn_kgs * x, kJ: b.torn_kW * x }', 'return { kg: b.torn_kgs * x, kJ: b.torn_kW * x / 2 }', ['K']],
  ['the break does not feel containment', 'whole', 'return tn[k].inside ? st.contain.P : 0.101325;', 'return 0.101325;', ['K']],
  ['a break past the meter is before the stop', 'whole', 'return tn[k].metered; }); o.header_break', 'return false; }); o.header_break', ['K']],
  ['the meter does not see the break', 'instruments', "r.torn && r.torn[n].metered ? u[i].torn_kgs : 0", '0', ['K']],
  ['the meter sees every break', 'instruments', "r.torn && r.torn[n].metered ? u[i].torn_kgs : 0", 'u[i].torn_kgs', ['K']],
  ['steam runs back into the broken boiler', 'whole', 'o.line_break = LOOPS.map(function (k) { return tn[k].in2 * IN2; });', 'o.line_break = LOOPS.map(function (k) { return (tn.port.in2 || tn.stbd.in2) * IN2; });', ['K']],
  ['the shared line\'s break is not booked', 'whole', 'st.torn_kg += gone;', '', ['K']],
  ['a break takes no heat with it', 'boiler', 'r.U -= h * r.torn * r.out.h;', '', ['K', 'L']],
  ['the shared line cannot break', 'whole', 'o.header_break = tn.header.in2 * IN2;', 'o.header_break = 0;', ['K']],
  ['a broken line passes three times as much', 'data_boiler', 'break_flow: 0.667', 'break_flow: 2', ['L']],
  ['Doppler three times as strong, line broken', 'data_reactor', "doppler_factor:   N(1.41", "doppler_factor:   N(4.2", ['L']],
  ['boiler steam booked 1 % short', 'plant', 'l.steam_kg += b.steam_kgs * dt;', 'l.steam_kg += 0.99 * b.steam_kgs * dt;', ['L']],
  ['moderator four times as strong', 'reactor', 'return -(isoArea(T) - ISO_508) - DOP_SUM', 'return -4 * (isoArea(T) - ISO_508) - DOP_SUM', ['L']]
];
require('./nss_jobs.js')({ file: __filename, name: 'run_nss_voyage', title: 'NS SAVANNAH UNDER WAY: the acceptance tests of spec 11 on the whole ship', groups: ['A', 'B', 'C', 'D', 'E', 'I', 'J', 'K', 'L', 'M'], faults: F, chosen: function (f) { return MUT.select(f); }, src: SRC, load: load, suite: suite });
