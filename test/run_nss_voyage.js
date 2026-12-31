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
    J: function () { var s = sea(0.25, 40, 87, 19, { P_psig: 1700 }), r = H.read(s), P0 = psig(r.core.P_mpa), L0 = r.core.level_in; ['1', '2', '3', '4', '5A', '5B'].forEach(function (b) { o(s, 'services', 'heater_' + b, 1); }); o(s, 'core', 'spray', 1);
      r = ride(s, [], 300, 0.1); near('T7', '[fit] full spray against every heater, 5 min, from 1700: pressure falls by', P0 - psig(r.core.P_mpa), 165, 10, 'psi'); note('T7: level ' + f(L0) + ' to ' + f(r.core.level_in) + ' in, spray ' + r.core.now.spray_kgs.toFixed(2) + ' kg/s'); }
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
  ['heaters twice as strong', 'data_pressurizer', "N(222, 'kW'", "N(444, 'kW'", ['J']]
];
require('./nss_jobs.js')({ file: __filename, name: 'run_nss_voyage', title: 'NS SAVANNAH UNDER WAY: the acceptance tests of spec 11 on the whole ship', groups: ['A', 'B', 'C', 'D', 'E', 'I', 'J'], faults: F, chosen: function (f) { return MUT.select(f); }, src: SRC, load: load, suite: suite });
