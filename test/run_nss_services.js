/* run_nss_services.js: gate for the NS Savannah's electric plant, cooling water and air (engines/nss/nss_electric.js, nss_services.js),
 * engine step 2.
 *
 * LIMITS come from the ship's papers and the spec, retyped here, never read from the engine's data. Where a paper says "about"
 * or gives no error the limit is an [estimate] and is marked est. Said plainly: the modules had been tried by hand before this
 * file was written, so the limits are the sources', not blind guesses. FIT: the number was used to build the engine, so the
 * check proves only that the build is right. A DECLARED MISS is pinned with its cause and goes red if it moves either way.
 * After the clean run every fault in FAULTS is put into the source in turn. Each must turn a check red, and every check must be
 * turned red by some fault.
 * Sources: EOP 2, 4, 5; ED-52; CA-SSA-85; SA1, SA4, ST, RST, FSR as in nss_data_services.js.
 *
 * Run: node test/run_nss_services.js        (--no-mutations to skip the faults: forced non-zero, never a baseline)
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var DIR = path.join(__dirname, '..', 'engines', 'nss');
var SRC = {};
[['data', 'nss_data_services.js'], ['el', 'nss_electric.js'], ['sv', 'nss_services.js']].forEach(function (f) { SRC[f[0]] = fs.readFileSync(path.join(DIR, f[1]), 'utf8').replace(/\r\n/g, '\n'); });
function load(src) {
  var rt = { RD: {} }, tail = "(typeof globalThis !== 'undefined' ? globalThis : this)";
  ['data', 'el', 'sv'].forEach(function (k) { new Function('ROOT', src[k].split(tail).join('(ROOT)'))(rt); });
  return rt.RD.nss;
}
var F = function (c) { return c * 1.8 + 32; }, C = function (f) { return (f - 32) / 1.8; }, PSIG = function (p) { return p / 6.894757e-3 - 14.696; };
var GPM = 6.30902e-5 * 992, CFM = 0.028316847 / 60 * 1.2, BTUHR = 1.055056 / 3600;
var PUMPS = ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4'], ALLHEAT = { 1: 1, 2: 1, 3: 1, 4: 1, '5A': 1, '5B': 1 };

/* part: 'a' electric plant, 'b' water, air, method, 1 both of these, 2 relays, sensors, orders; none: all. A fault names the part it is run against */
function suite(N, say, part) {
  var S = N.services, rec = [];
  function f(v) { return typeof v !== 'number' ? String(v) : Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(2); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + +want.toFixed(3) + ' +-' + +tol.toPrecision(3) + ' ' + unit + ')'); }
  function within(id, text, v, lo, hi, unit) { ck(id, text, v >= lo && v <= hi, f(v) + ' (' + lo + ' to ' + hi + ' ' + unit + ')'); }
  function miss(id, text, off, limit, declared, tol, unit) { ck(id, 'DECLARED MISS, limit ' + limit + ': ' + text, off > limit && Math.abs(off - declared) <= tol, f(off) + ' (declared ' + declared + ' +-' + tol + ' ' + unit + ')'); }
  function all(id, text, list) { var bad = list.filter(function (x) { return !x[1]; }).map(function (x) { return x[0]; }); ck(id, text, !bad.length, bad.length ? 'NOT: ' + bad.join('; ') : list.length + ' of ' + list.length); }
  function head(t) { if (say) console.log('  -- ' + t); }

  var worst = { kW: 0, water: 0, heat: 0, air: 0, tank: 0, ledger: 0 };
  function books(r) {
    var b = r.books, e = r.electric.books;
    worst.kW = Math.max(worst.kW, b.electric_kW); worst.water = Math.max(worst.water, b.water_kW); worst.heat = Math.max(worst.heat, Math.abs(b.heat_kJ));
    worst.air = Math.max(worst.air, Math.abs(b.air_scf)); worst.tank = Math.max(worst.tank, Math.abs(b.tank_gal)); worst.ledger = Math.max(worst.ledger, Math.abs(e.made_kWh - e.used_kWh));
  }
  function go(st, secs, dr, each, dt) {
    /* the modules run on their own grid of 0.1 s (M1), so with nothing to watch one long step will do */
    var r, n = Math.round(secs / (dt || 0.1)); if (!each) { r = S.step(st, secs, dr || {}); books(r); return r; }
    for (var i = 1; i <= n; i++) { r = S.step(st, dt || 0.1, dr || {}); if (each && each(i * (dt || 0.1), r) === false) break; }
    r = r || S.read(st); books(r); return r;
  }
  function sea(o) { var s = S.create(Object.assign({ heaters: ALLHEAT }, o)); go(s, 5); return s; }
  function kill(s, list, off) { list.forEach(function (x) { S.fault(s, x, !off); }); }
  function orders(s, list) { return list.map(function (o) { return S.order(s, o[0], o[1]); }).join('|'); }
  function run(r, id) { return r.electric.motors[id].running; }
  function total(r) { var e = r.electric; return e.tg[0].kW + e.tg[1].kW + e.dg[0].kW + e.dg[1].kW + e.edg.kW + e.shore.kW; }
  function when(s, secs, dr, test, dt) { var at = NaN; go(s, secs, dr, function (t, r) { if (test(r)) { at = t; return false; } }, dt); return at; }

  function first() {
  if (part !== 'b') {
  /* ------------------------------------------------------------ steady load */
  head('load, 5.9');
  var s = sea(), r = S.read(s);
  near('L1', 'FIT  sea load, all heaters on, as SA1 Table VII counts it', total(r), 2169, 0.02 * 2169, 'kW, est');
  near('L2', 'turbine generators share alike, difference', r.electric.tg[0].kW - r.electric.tg[1].kW, 0, 0.01, 'kW');
  near('L3', 'primary pump current at full speed (5.9)', r.electric.motors['PS-P1'].amps, 321, 1, 'A');
  near('L4', 'FIT  steam to both sets, 15 % of 307,400 lb/hr', r.electric.steam_kgs / 0.45359237 * 3600, 0.15 * 307400, 0.03 * 46110, 'lb/hr, est');
  orders(s, [['PS-P1', 'half']]); near('L5', 'primary pump current at half speed (5.9)', go(s, 1).electric.motors['PS-P1'].amps, 40, 1, 'A');

  /* ------------------------------------------------------------ one generator lost: SA4 pp 70, 71; EOP 2 D; RST p 66 */
  head('one turbine generator lost');
  s = sea(); kill(s, ['tg_1']); r = go(s, 1);
  near('G1', 'FIT  the other carries', r.electric.tg[1].kW, 1833, 0.02 * 1833, 'kW, est');
  all('G2', 'loads that are not vital drop; no pump, cooling or air is touched', [['shed', r.electric.shed], ['450 V', r.electric.volts[0] > 449 && r.electric.volts[1] > 449]].concat(PUMPS.concat(['CW-P1', 'CW-P3', 'NI-P1']).map(function (m) { return [m, run(r, m)]; })));
  var t1 = NaN, t2 = NaN; r = go(s, 90, {}, function (t, x) { var n = x.electric.dg.filter(function (g) { return g.closed; }).length; if (n && !(t1 > 0)) t1 = t + 1; if (n === 2 && !(t2 > 0)) t2 = t + 1; });
  within('G3', 'first diesel on a live bus, ship measured about 1 min', t1, 50, 70, 's, est');
  within('G4', 'second diesel after the first, "almost immediately"', t2 - t1, 0, 15, 's, est');
  near('G5', 'then the three share by rating: the turbine set over a diesel', r.electric.tg[1].kW / r.electric.dg[0].kW, 2, 0.01, '');
  s = sea(); orders(s, [['dg_1', 'manual'], ['dg_2', 'manual']]); kill(s, ['tg_1']); r = go(s, 30);
  all('G6', 'no diesels: one set holds 1,833 kW, inside its two-hour rating', [['closed', r.electric.tg[1].closed], ['450 V', r.electric.volts[0] > 449], ['no diesel', !r.electric.dg[0].running && !r.electric.dg[1].running]]);
  orders(s, [['PS-P1', 'off'], ['PS-P3', 'off']]); r = go(s, 1);
  /* DECLARED MISS G7. SA4 takes 460 kW off for two pumps, 230 each. The spec's 200 [derived] comes from SA1 Table VII less all heaters.
   * The papers disagree with each other; the spec's number stays. Both compressors happen to run unloaded here; loaded, 83. */
  miss('G7', 'two pumps stopped, against SA4 1,373 kW', r.electric.tg[1].kW - 1373, 27, 50.5, 6, 'kW');
  near('G8', 'a rating of 1,500 kW is left', r.electric.capacity_kW, 1500, 1, 'kW');

  /* ------------------------------------------------------------ both lost, diesels answer: SA4 p 70, SA1 p 378, RST pp 66, 67 */
  head('both turbine generators lost, diesels answer');
  s = sea(); var sw0 = JSON.stringify(s.el.sw); kill(s, ['tg_1', 'tg_2']); r = go(s, 0.1);
  all('B1', 'at once: buses dead, no primary pump, no cooling pump, instruments live', [['dead', r.electric.main_dead], ['vital', r.electric.vital.live], ['F bus', r.electric.rods.f_bus]].concat(PUMPS.concat(['CW-P1', 'CW-P3', 'NI-P1']).map(function (m) { return [m, !run(r, m) && r.electric.motors[m].speed === 0]; })));
  var te = NaN, tv = NaN; t1 = NaN; t2 = NaN;
  r = go(s, 40, {}, function (t, x) { var e = x.electric; if (e.volts_emergency > 440 && !(te > 0)) te = t; if (e.volts[0] > 440 && !(t1 > 0)) t1 = t; if (e.dg[0].closed && e.dg[1].closed && !(t2 > 0)) t2 = t; });
  within('B2', 'emergency diesel feeds its board, ship measured about 5 s', te, 4, 6, 's, est');
  within('B3', 'first diesel on the dead bus, ship measured about 10 s', t1, 9, 11, 's, est');
  within('B4', 'both diesels on', t2, 9, 25, 's, est');
  all('B5', 'power back: every switch where it was, cooling and air run by themselves, full speed pumps wait for the operator',
    [['switches', JSON.stringify(s.el.sw) === sw0], ['CW-P1', run(r, 'CW-P1')], ['CW-P3', run(r, 'CW-P3')], ['NI-P1', run(r, 'NI-P1')], ['cooled', r.coolers.letdown.cooled], ['pumps wait', PUMPS.every(function (p) { return !run(r, p) && r.electric.motors[p].dropped; })], ['pumps have power', r.electric.motors['PS-P1'].powered]]);
  all('B6', 'the emergency board goes back to the main board, its diesel runs on unloaded', [['from A', r.electric.emergency_from === 'A'], ['runs', r.electric.edg.running], ['open', !r.electric.edg.closed]]);
  orders(s, [['PS-P1', 'half'], ['PS-P2', 'half'], ['PS-P4', 'half']]); r = go(s, 1);
  all('B7', 'three pumps at half speed on order (EOP 5 B2)', ['PS-P1', 'PS-P2', 'PS-P4'].map(function (p) { return [p, r.electric.motors[p].speed === 0.5]; }).concat([['P3 off', !run(r, 'PS-P3')]]));

  /* ------------------------------------------------------------ dead ship, EOP 2 */
  head('EOP 2: all power to the main bus lost');
  s = sea(); kill(s, ['tg_1', 'tg_2', 'dg_1', 'dg_2']);
  var tp = NaN, tc = NaN, tb = NaN, ta = NaN, ts = NaN, first = null;
  r = go(s, 240, {}, function (t, x) {
    if (!first) first = x; if (!run(x, 'PS-P1') && !(tp > 0)) tp = t; if (!x.coolers['PS-P1'].cooled && !(tc > 0)) tc = t;
    if (PSIG(x.air.control_mpa) < 70 && !(tb > 0)) tb = t; if (x.air.lost && !(ta > 0)) ta = t; if (x.electric.valves.throttle && t > 1 && !(ts > 0)) ts = t;
  });
  ck('D1', 'pumps go first, cooling with them, air minutes later', tp <= 0.11 && tc <= 0.21 && ta > 60, 'pumps ' + f(tp) + ' s, cooling ' + f(tc) + ' s, low air alarm ' + f(tb) + ' s, gauges blind ' + f(ta) + ' s');
  within('D2', 'FIT  air lasts "3 to 4 min" (EOP 5), "a few minutes" (EOP 2)', ta / 60, 3, 4, 'min');
  within('D3', 'throttle motors have power again when the emergency diesel is on (EOP 2 A3)', ts, 4, 6, 's, est');
  all('D4', 'emergency board on its diesel, vital bus never lost, main still dead', [['first tick vital', first.electric.vital.live], ['diesel', r.electric.emergency_from === 'diesel'], ['vital', r.electric.vital.live], ['battery', r.electric.vital.on_battery], ['dead', r.electric.main_dead], ['D1', r.electric.boards.D1.live && r.electric.boards.D1.from === 'E'], ['A1 dead', !r.electric.boards.A1.live]]);
  orders(s, [['PS-P1', 'half'], ['PS-P2', 'half'], ['PS-P3', 'off'], ['PS-P4', 'off'], ['DK-P1', 'on'], ['DK-P2', 'on'], ['DK-P3', 'on']]); r = go(s, 1);
  all('D5', 'what it must carry runs (SA1 p 379)', ['PS-P1', 'PS-P2', 'CC-P1', 'DK-P1', 'DK-P2', 'DK-P3'].map(function (m) { return [m, run(r, m)]; }).concat([['heater 1', r.electric.heaters_kW[1] > 16.6], ['heater 2', r.electric.heaters_kW[2] > 16.6], ['heater 3 off', r.electric.heaters_kW[3] === 0]]));
  within('D6', 'its load, rated 300', r.electric.edg.kW, 100, 300, 'kW');
  kill(s, ['tg_1', 'tg_2', 'dg_1', 'dg_2'], true); var why = orders(s, [['dg_1', 'auto'], ['dg_2', 'auto']]); r = go(s, 45);
  all('D7', 'diesels mended: main bus, cooling and air come back', [['orders', why === '|'], ['main', !r.electric.main_dead], ['cooled', r.coolers['PS-P1'].flow_kgs >= 0 && run(r, 'CW-P3')], ['air', !r.air.lost]]);

  /* both batteries start a tenth full and the time counts ten times: they run down evenly */
  s = sea(); s.el.vital_kWh *= 0.1; s.el.final_kWh *= 0.1; kill(s, ['tg_1', 'tg_2', 'dg_1', 'dg_2', 'edg']); var tf = NaN, tvv = NaN, drop = NaN;
  go(s, 370, {}, function (t, x) { var e = x.electric; if (!e.final.live && !(tf > 0)) tf = t; if (!e.vital.live && !(tvv > 0)) { tvv = t; drop = e.rods.f_bus; return false; } }, 1);
  within('D8', 'FIT  nothing starts: emergency light lasts (SA1: 500 A for 30 min)', 10 * tf / 60, 29, 31, 'min');
  within('D9', 'FIT  instrument battery lasts one hour (ED-52)', 10 * tvv / 60, 59, 61, 'min');
  ck('D10', '...and with it goes the F bus: the rods drop', drop === false, 'F bus ' + drop);

  /* ------------------------------------------------------------ one main section lost */
  head('one main section lost');
  s = sea(); kill(s, ['bus_1']); r = go(s, 0.1);
  all('S1', 'section 1: P1 and P3 stop, P2 and P4 run on, one in each loop; section 2 alive, tie open', [['P1', !run(r, 'PS-P1')], ['P3', !run(r, 'PS-P3')], ['P2', run(r, 'PS-P2')], ['P4', run(r, 'PS-P4')], ['tie', !r.electric.tie], ['V1', r.electric.volts[0] === 0], ['V2', r.electric.volts[1] > 449]]);
  ck('S2', 'cooling stops with it...', !run(r, 'CW-P3') && !r.coolers['PS-P2'].cooled, 'CW-P3 ' + run(r, 'CW-P3'));
  r = go(s, 2);
  all('S3', '...and is back within 2 s: board A1 moved to section 2 by itself (SA1 p 383)', [['A1', r.electric.boards.A1.from === 2], ['CW-P1', run(r, 'CW-P1')], ['CW-P3', run(r, 'CW-P3')], ['NI-P1', run(r, 'NI-P1')], ['cooled', r.coolers['PS-P2'].cooled], ['emergency board on B', r.electric.emergency_from === 'B'], ['rod oil', run(r, 'RH-1')]]);
  var low = 1e9; r = go(s, 120, {}, function (t, x) { low = Math.min(low, PSIG(x.air.control_mpa)); }, 2);
  all('S4', 'two minutes on: air never under 80 psig, diesel 2 on, diesel 1 kept off the dead section', [['air', low > 80], ['dg 2', r.electric.dg[1].closed], ['dg 1', r.electric.dg[0].running && !r.electric.dg[0].closed]]);
  kill(s, ['bus_1'], true); orders(s, [['tie', 'close']]); r = go(s, 8);
  all('S5', 'mended and tied: A1 goes back, P1 waits for its switch', [['A1', r.electric.boards.A1.from === 1], ['V1', r.electric.volts[0] > 449], ['P1', !run(r, 'PS-P1')], ['order', S.order(s, 'PS-P1', 'full') === '' && run(go(s, 0.5), 'PS-P1')]]);

  /* The chain of coupling 12: section 1 lost and the transfer switch of A1 stuck (ED-52 B). The crew puts the spare compressor on
   * hand (CA-SSA-85 A1), but has not moved the cooling pumps. */
  s = sea(); kill(s, ['bus_1', 'board_A1']); orders(s, [['NI-P2', 'on']]); tp = tc = ta = NaN; s.air.uncooled['NI-P2'] = 480;     /* its first 8 min are taken as past */
  r = go(s, 420, {}, function (t, x) { if (!run(x, 'PS-P1') && !(tp > 0)) tp = t; if (!x.coolers.air.cooled && !(tc > 0)) tc = t; if (x.air.lost && !(ta > 0)) ta = t; }, 2.5);
  ck('S6', 'transfer switch stuck: pumps, then cooling, then air', tp <= 2.5 && tc <= 2.5 && ta > tc, 'pumps ' + f(tp) + ', cooling ' + f(tc) + ', air ' + f(ta) + ' s');
  within('S7', 'the spare compressor runs hot for 10 min [est 5.10], then 3 to 4 min of air', ta / 60 + 8, 13, 14.2, 'min');
  s = sea(); kill(s, ['bus_1', 'board_A1']); s.air.uncooled['NI-P2'] = 480; go(s, 60); orders(s, [['CW-P2', 'on'], ['CW-P4', 'on'], ['NI-P2', 'on']]); r = go(s, 180, {}, null, 0.5);
  all('S8', 'ED-52 B2, the other equipment started in time: cooling and air hold', [['cooled', r.coolers.air.cooled && r.coolers['PS-P2'].cooled], ['air', PSIG(r.air.control_mpa) > 80]]);

  s = sea(); orders(s, PUMPS.map(function (p) { return [p, 'half']; })); go(s, 1); kill(s, ['bus_2']); r = go(s, 0.1);
  all('S9', 'at half speed, section 2 lost: P2 and P4 drop out for a moment...', [['P1', run(r, 'PS-P1')], ['P3', run(r, 'PS-P3')], ['P2', !run(r, 'PS-P2')]]);
  r = go(s, 2);
  all('S10', '...and board D2 brings them back from the emergency board; fan A-105-1 waits for a hand (record 27.4)', [['P2', run(r, 'PS-P2')], ['P4', run(r, 'PS-P4')], ['D2', r.electric.boards.D2.from === 1], ['fan off', !run(r, 'A-105-1')], ['by hand only', S.order(s, 'board_F2', 'auto') !== ''], ['moved', S.order(s, 'board_F2', 'alternate') === '' && run(go(s, 0.5), 'A-105-1')]]);
  s = sea(); kill(s, ['tie']); r = go(s, 0.1); ck('S11', 'fault in the tie section takes both (EOP 2 D c), and no diesel may close on it', r.electric.main_dead && !go(s, 30).electric.dg.some(function (g) { return g.closed; }), 'dead ' + r.electric.main_dead);

  /* ------------------------------------------------------------ signals, relays, orders */
  head('signals, relays, orders');
  s = sea(); r = go(s, 1, { scram: true });
  all('R1', 'scram: diesels start, not vital loads drop, turbine sets stay on (SA4 p 69)', [['starting', r.electric.dg[0].starting && r.electric.dg[1].starting], ['shed', r.electric.shed], ['tg', r.electric.tg[0].closed && r.electric.tg[1].closed]]);
  orders(s, [['shed_load', 'restore']]); ck('R2', 'the hotel load can be put back with the scram still in', !go(s, 1, { scram: true }).electric.shed, 'shed ' + s.el.shed);
  s = sea(); r = go(s, 1, { steam_mpa: 0.2 }); go(s, 2, { steam_mpa: 0.2 }); r = go(s, 1, { steam_mpa: 0.2 });
  ck('R3', 'steam gone: both sets trip on reverse power', r.electric.tg.every(function (g) { return g.tripped === 'reverse power'; }), r.electric.tg.map(function (g) { return g.tripped; }).join(', '));
  s = sea(); r = go(s, 0.2, { tg_trip: ['low oil', ''] }); ck('R4', 'a turbine trip opens its breaker', !r.electric.tg[0].closed && r.electric.tg[0].tripped === 'low oil' && r.electric.tg[1].closed, r.electric.tg[0].tripped);
  /* overload: one set, everything on. 2 s over 125 % calls the diesels [est]; the breaker trips when the excess adds up */
  s = sea(); orders(s, [['dg_1', 'manual'], ['dg_2', 'manual'], ['tg_breaker_1', 'open'], ['MCP', 'on'], ['PFP', 'on'], ['SL-P1', 'full'], ['SL-P2', 'full'], ['SL-P3', 'full']]);
  var hp = { steam_mpa: 5 }, x0 = go(s, 0.3, hp).electric, ask = 0; Object.keys(s.el.kW).forEach(function (k) { ask += s.el.kW[k]; });
  all('R5', 'overload: volts fall until the set gives just what is drawn', [['at its most', Math.abs(x0.tg[1].kW - 2250) < 1], ['drawn', Math.abs(ask - 2250) < 1], ['volts', x0.volts[0] < 445 && x0.volts[0] > 380], ['not yet shed', !x0.shed]]);
  var tshed = 0.3 + when(s, 10, hp, function (x) { return x.electric.shed; });
  within('R6', 'overcurrent signal drops loads after 2 s [est]', tshed, 1.9, 2.4, 's');
  s = sea(); orders(s, [['dg_1', 'manual'], ['dg_2', 'manual'], ['tg_breaker_1', 'open'], ['MCP', 'on'], ['PFP', 'on'], ['SL-P1', 'full'], ['SL-P2', 'full'], ['SL-P3', 'full'], ['COND-2', 'on'], ['ACP-2', 'on'], ['LO-2', 'on']]); x0 = go(s, 1, hp).electric; x0 = 2.5 / (1.5 * 450 / x0.volts[0] - 1.25);
  near('R7', 'the breaker trips when current over 125 % adds up to 2.5 s [est]', 1 + when(s, 40, hp, function (x) { if (x.electric.shed) S.order(s, 'shed_load', 'restore'); return x.electric.tg[1].tripped === 'overload'; }), x0, 0.05 * x0, 's');
  s = sea(); orders(s, [['edg', 'stop'], ['edg', 'auto']]); r = go(s, 6, { emergency_cooling: true }); ck('R8', 'the emergency cooling actuator starts the emergency diesel (EOP 4 B6), which waits', r.electric.edg.running && !r.electric.edg.closed, 'running ' + r.electric.edg.running);
  s = sea(); orders(s, [['emergency_board_select', 'B']]); r = go(s, 6); ck('R9', 'emergency board selector', r.electric.emergency_from === 'B', r.electric.emergency_from);
  s = sea(); r = go(s, 1);
  all('R10', 'shore power refused with a generator on; a breaker refused for a set at rest; no 750 hp motor on a stopped diesel', [['shore', S.order(s, 'shore_power', 'on') !== ''], ['take-home', S.order(s, 'take_home', 'diesel1') !== ''], ['set', S.order(s, 'tg_1', 'stop') === '' && go(s, 30) && S.order(s, 'tg_breaker_1', 'close') !== '']]);
  s = S.create({ sources: 'shore', switches: { 'CW-P1': 'on', 'CW-P3': 'on', 'NI-P1': 'on', 'CC-P1': 'on' } }); var quiet = { load: { machinery_1: 0.2, machinery_2: 0.2 } }; r = go(s, 60, quiet);
  all('R11', 'on shore power: both sections live, inside 625 kVA', [['V', r.electric.volts[0] > 449 && r.electric.volts[1] > 449], ['kW', r.electric.shore.kW > 300 && r.electric.shore.kW <= 625], ['tg refused', S.order(s, 'tg_breaker_1', 'close') !== '']]);
  r = go(s, 1, { shore: false, load: quiet.load }); ck('R12', '...the cable goes dead', r.electric.main_dead && !r.electric.shore.closed, 'dead ' + r.electric.main_dead);
  s = sea({ sources: 'dg', switches: { 'CW-P1': 'on', 'CW-P3': 'on', 'NI-P1': 'on' }, heaters: {} }); why = S.order(s, 'take_home', 'diesel1'); r = go(s, 1, { take_home: 1 });
  all('R13', 'take-home motor: 716 kW from diesel 1, which leaves the bus to diesel 2 (interlock)', [['order', why === ''], ['kW', Math.abs(r.electric.take_home_kW - 716) < 1 && Math.abs(r.electric.dg[0].kW - 716) < 1], ['off the bus', !r.electric.dg[0].closed], ['bus', r.electric.volts[0] > 449 && r.electric.dg[1].closed], ['stays off', !go(s, 20, { take_home: 1, scram: true }).electric.dg[0].closed]]);
  s = sea(); kill(s, ['dcac_1']); var v1 = go(s, 1).electric.vital.live; kill(s, ['dcac_2']); r = go(s, 1); ck('R14', 'one direct to alternating set lost, nothing; both, vital bus lost (ED-52 D)', v1 && !r.electric.vital.live && !r.electric.rods.f_bus, v1 + ', ' + r.electric.vital.live);
  s = sea(); kill(s, ['acdc_1']); v1 = go(s, 1).electric.vital.on_battery; kill(s, ['acdc_2']); r = go(s, 1); ck('R15', 'one charging set lost, nothing; both, the battery carries (window 142)', !v1 && r.electric.vital.on_battery && r.electric.vital.live, v1 + ', ' + r.electric.vital.on_battery);
  var b0 = go(s, 120, {}, null, 0.5).electric.vital.battery_share; kill(s, ['acdc_1', 'acdc_2'], true); r = go(s, 120, {}, null, 0.5); ck('R16', '...and is charged again when a set is back', b0 < 0.98 && r.electric.vital.battery_share > b0, f(b0) + ' then ' + f(r.electric.vital.battery_share));
  s = sea({ heaters: { 1: 0.5 } }); near('R17', 'heater bank 1 at half: it varies smoothly (record 32.2)', S.read(s).electric.heaters_kW[1], 8.35, 0.05, 'kW');
  s = sea(); r = go(s, 1, { calls: { 'SL-P3': 'half' } }); ck('R18', 'a pump on auto runs when called, not before', r.electric.motors['SL-P3'].speed === 0.5 && !run(go(s, 1), 'SL-P3'), 'speed ' + r.electric.motors['SL-P3'].speed);
  s = sea(); near('R19', 'a pump in cold water draws more', go(s, 1, { load: { 'PS-P1': 1.3 } }).electric.motors['PS-P1'].kW, 260, 0.1, 'kW');
  s = sea(); orders(s, [['tie', 'open']]); r = go(s, 1); var split = r.electric; kill(s, ['tg_1']); r = go(s, 0.1); var dead1 = r.electric.volts; t1 = when(s, 30, {}, function (x) { return x.electric.volts[0] > 440; });
  ck('R20', 'split by hand: nothing drops; then a set lost darkens its own side only, until its diesel closes (FSR p 102)', !split.shed && split.volts[0] > 449 && dead1[0] === 0 && dead1[1] > 449 && t1 > 9 && t1 < 11, 'back after ' + f(t1) + ' s');

  }
  if (part !== 'a') {
  /* ------------------------------------------------------------ cooling water */
  head('cooling water, 5.10');
  var hot = { small: 16.02e6 * BTUHR * 0.5, letdown: 16.02e6 * BTUHR * 0.5 }; ['PS-P1', 'PS-P2', 'PS-P3', 'PS-P4', 'shield', 'contain_1', 'contain_2', 'seal', 'air', 'rod_oil'].forEach(function (k) { hot[k] = 0; });
  s = sea({ sea_c: C(85), heat_kW: hot }); r = go(s, 300, { sea_c: C(85), heat_kW: hot }, null, 0.5);
  near('W1', 'FIT  design heat, water back to the cooler (FSR p 129)', F(r.cooling.return_c), 143, 1, 'F');
  near('W2', 'FIT  design heat, water to the header', F(r.cooling.supply_c), 95, 1, 'F');
  near('W3', 'design heat, sea water out (its flow was not used in the fit)', 85 + r.cooling.sea_kW / (r.cooling.sea_flow_kgs * 3.99) * 1.8, 106, 1.5, 'F, est');
  s = sea(); r = go(s, 60, {}, null, 0.5); var norm = r;
  near('W4', 'FIT  normal load, about 6 million Btu/hr (RST p 37)', r.cooling.sea_kW / BTUHR / 1e6, 6, 0.5, 'est');
  within('W5', 'supply, "60 to 90 F" (record 30.3), sea at 60', F(r.cooling.supply_c), 60, 90, 'F');
  within('W6', 'header between its alarms', PSIG(r.cooling.header_mpa), 25, 60, 'psig');
  within('W7', 'each primary pump, needs 23, alarm 25', r.coolers['PS-P1'].flow_kgs / GPM, 25, 60, 'gpm');
  orders(s, [['CW-P3', 'off']]); r = go(s, 1); all('W8', 'fresh pump stopped: no flow, header under its low alarm at 25, nothing cooled, no heat taken', [['flow', r.cooling.flow_kgs === 0], ['psig', PSIG(r.cooling.header_mpa) < 25], ['letdown', !r.coolers.letdown.cooled && r.coolers.letdown.heat_kW === 0]]);
  orders(s, [['CW-P4', 'on']]); r = go(s, 1); near('W9', '...the other pump does the same work (CW-47 B)', r.cooling.flow_kgs, norm.cooling.flow_kgs, 0.01, 'kg/s');
  orders(s, [['CW-P1', 'off']]); var h0 = go(s, 60), h1 = go(s, 120, {}, null, 0.5), q = 0; Object.keys(h1.coolers).forEach(function (k) { q += h1.coolers[k].heat_kW; });
  near('W10', 'sea pump lost: the loop warms by heat over 1,500 gal of water [est]', (h1.cooling.supply_c - h0.cooling.supply_c + h1.cooling.return_c - h0.cooling.return_c) / 240, q / (1500 * 60 * GPM * 4.18), 0.03 * q / (1500 * 60 * GPM * 4.18), 'C/s, 3 %');
  ck('W11', '...and the 100 F outlet alarm comes', F(go(s, 120, {}, null, 0.5).cooling.supply_c) > 100, f(F(S.read(s).cooling.supply_c)) + ' F');
  orders(s, [['CW-P2', 'on']]); near('W12', '...the other sea pump brings it back', F(go(s, 500, {}, null, 0.5).cooling.supply_c), F(norm.cooling.supply_c), 2, 'F');
  s = sea(); r = go(s, 1, { isolate: true });
  all('W13', 'containment isolated: no water to pumps, letdown, shield, air coils; seal and compressor coolers keep theirs', PUMPS.concat(['letdown', 'shield', 'contain_1', 'contain_2']).map(function (k) { return [k, r.coolers[k].flow_kgs === 0]; }).concat([['seal', r.coolers.seal.cooled], ['air', r.coolers.air.cooled]]));
  orders(s, [['PS-P2', 'half']]); r = go(s, 89, { isolate: true }, null, 0.5);
  near('W14', 'time without cooling, full speed: 15 min allowed (EOP 5 D)', r.pump_clock['PS-P1'], 0.1, 0.0005, 'of it in 90 s');
  near('W15', '...half speed: 30 min', r.pump_clock['PS-P2'], 0.05, 0.0006, 'of it in 90 s');
  r = go(s, 30); ck('W16', '...the clock goes back when water returns', r.pump_clock['PS-P1'] < 0.08 && r.coolers['PS-P1'].cooled, f(r.pump_clock['PS-P1']));
  s = sea(); r = go(s, 30, { heat_kW: { letdown: 9000 } }); ck('W17', 'a cooler takes no more than boils its water, and says so (45 gpm ceiling)', r.coolers.letdown.heat_kW < 9000 && r.coolers.letdown.heat_kW > 1200 * 45 / 20, f(r.coolers.letdown.heat_kW) + ' kW of 9000');

  head('EOP 5: rupture of the cooling water main');
  s = sea(); orders(s, [['NI-P2', 'on']]); var seen = {}; ta = NaN;
  r = go(s, 480, { cw_leak_kgs: 25 }, function (t, x) {
    if (x.coolers['PS-P1'].flow_kgs / GPM < 25 && !seen.flow) seen.flow = t; if (PSIG(x.cooling.header_mpa) < 25 && !seen.press) { seen.press = t; ['NI-P1', 'NI-P2'].forEach(function (c) { s.air.uncooled[c] = 480; }); /* 8 of the 10 min taken as past */ } if (x.cooling.tank_level_m / 0.0254 < 1 && !seen.tank) seen.tank = t; if (x.air.lost && !(ta > 0)) ta = t;
  }, 2);
  all('O1', 'alarms: low flow to the pumps, low tank, low pressure; suction lost', [['flow', seen.flow < 120], ['tank', seen.tank < 120], ['pressure', seen.press < 120], ['suction', r.cooling.suction_lost]]);
  within('O2', 'both compressors running on hand and left so: 10 min [est], then 3 to 4 min of air', (ta - seen.press) / 60 + 8, 13, 14.2, 'min');
  s = sea(); go(s, 60, { cw_leak_kgs: 25 }); orders(s, [['NI-P1', 'off'], ['NI-P2', 'off']]);
  within('O3', 'FIT  both stopped, ship\'s air not connected: "3 to 4 minutes" (EOP 5 D)', when(s, 400, { cw_leak_kgs: 25 }, function (x) { return x.air.lost; }) / 60, 2.7, 4, 'min');
  s = sea(); go(s, 60, { cw_leak_kgs: 25 }); orders(s, [['NI-8V', 'open'], ['NI-P1', 'off'], ['NI-P2', 'off']]); r = go(s, 220, { cw_leak_kgs: 25 }, null, 0.5);
  all('O4', 'ship\'s service air connected first: gauges and valves live on; its compressors have salt water, not this loop', [['air', !r.air.lost && PSIG(r.air.control_mpa) > 70], ['ship', PSIG(r.air.ship_mpa) > 200], ['cool', !r.air.uncooled_s['SA-P1']]]);
  s = sea(); r = go(s, 420, { cw_leak_kgs: 10 * GPM }, null, 0.5); within('O5', 'a small leak: the float valve holds the tank between its alarms', r.cooling.tank_level_m / 0.0254, 1, 19, 'in');
  orders(s, [['COND-1', 'off']]); r = go(s, 450, { cw_leak_kgs: 10 * GPM }, null, 0.5); ck('O6', '...which needs a condensate or port feed pump (FSR p 131)', r.cooling.tank_level_m === 0 || r.cooling.suction_lost, f(r.cooling.tank_level_m / 0.0254) + ' in');

  /* ------------------------------------------------------------ air */
  head('air: CA-SSA-85, EOP 4');
  s = sea(); var lo = 1e9, hi = 0, st2 = false; go(s, 200, {}, function (t, x) { if (t > 60) { var p = PSIG(x.air.control_mpa); lo = Math.min(lo, p); hi = Math.max(hi, p); st2 = st2 || run(x, 'NI-P2'); } }, 1);
  all('A1', 'one compressor on hand holds 90 to 100 psig, the spare stays still', [['low ' + f(lo), lo > 89 && lo < 91], ['high ' + f(hi), hi > 99 && hi < 101], ['spare', !st2]]);
  s = sea(); kill(s, ['NI-P1']); var p2 = NaN; lo = 1e9; hi = 0; go(s, 200, {}, function (t, x) { var p = PSIG(x.air.control_mpa); if (run(x, 'NI-P2') && !(p2 > 0)) p2 = p; if (p2 > 0) { lo = Math.min(lo, p); hi = Math.max(hi, p); } }, 0.2);
  all('A2', 'the running one fails: the spare starts at 80, stops at 100', [['start ' + f(p2), p2 > 79 && p2 < 81], ['low ' + f(lo), lo > 78], ['stop ' + f(hi), hi > 99 && hi < 101]]);
  s = S.create({ control_air_psig: 60 }); orders(s, [['NI-P2', 'off']]); var ta99 = when(s, 90, {}, function (x) { return PSIG(x.air.control_mpa) >= 99; });
  near('A13', 'one compressor, 80 cfm (SA1 p 425), lifts 12 ft3 from 60 to 99 psig against the use', ta99, 12 * 39 / 14.696 / (80 - 17.5) * 60, 1, 's');
  /* slow loss: a leak bigger than both compressors can feed, but not by much */
  s = sea(); var ev = {}; r = go(s, 150, { air_leak_header_kgs: 220 * CFM }, function (t, x) { var p = PSIG(x.air.control_mpa); if (p < 70 && !ev.alarm) ev.alarm = t; if (run(x, 'NI-P2') && !ev.spare) ev.spare = t; if (x.air.gauges < 1 && !ev.gauges) ev.gauges = t; if (x.air.valves < 0.5 && !ev.valves) ev.valves = t; }, 2);
  all('A3', 'slow leak, 220 cfm at 100 psig: spare starts, alarm at 70, but two compressors keep gauges and valves working', [['spare', ev.spare > 0], ['alarm', ev.alarm > ev.spare], ['gauges', !ev.gauges], ['valves', !ev.valves]]);
  s = sea(); kill(s, ['NI-P2']); ev = {}; r = go(s, 90, { air_leak_header_kgs: 1000 * CFM }, function (t, x) { var p = PSIG(x.air.control_mpa); if (p < 80 && !ev.p80) ev.p80 = t; if (p < 70 && !ev.alarm) ev.alarm = t; if (x.air.gauges < 1 && !ev.gauges) ev.gauges = t; if (x.air.valves < 0.05 && !ev.valves) ev.valves = t; }, 0.5);
  ck('A4', 'bigger leak, one compressor: alarm, then gauges, then valves', ev.alarm > ev.p80 && ev.gauges > ev.alarm && ev.valves > ev.gauges, 'alarm ' + f(ev.alarm) + ', gauges ' + f(ev.gauges) + ', valves ' + f(ev.valves) + ' s');
  s = sea(); r = go(s, 60, { air_leak_header_kgs: 6000 * CFM });             /* about a 2 in line open */
  var V = function (tag, w) { return S.valvePosition(s, tag, w); };
  all('A5', 'line ruptured: in a minute gauges at the bottom, valves where EOP 4 D says', [['gauges', r.air.gauges < 0.1], ['valves', r.air.valves === 0]].concat(['CW-29V', 'CW-39V', 'CW-129V', 'PP-29V', 'PP-34V', 'NI-5V', 'NI-7V', 'FEED_PUMP_SPEED'].map(function (t) { return [t + ' open', V(t, 0) === 1]; })).concat(['SS-8V', 'SS-11V', 'SL-121V', 'SL-8V', 'PR-3V', 'PP-1V'].map(function (t) { return [t + ' shut', V(t, 1) === 0]; })));
  all('A6', '...electric plant untouched; true header pressure never low; pumps lose their cooling (return valves "air to open", FSR p 63)', [['pumps run', PUMPS.every(function (p) { return run(r, p); })], ['vital', r.electric.vital.live], ['header', PSIG(r.cooling.header_mpa) > 25], ['no cooling', PUMPS.every(function (p) { return !r.coolers[p].cooled; })], ['seal cooler', r.coolers.seal.cooled]]);
  orders(s, [['NI-9V', 'close'], ['NI-8V', 'open']]); r = go(s, 60, { air_leak_header_kgs: 3000 * CFM }); ck('A7', '...past the receiver, NI-9V and ship\'s air do not cure it (EOP 4 C3)', r.air.lost, 'gauges ' + f(r.air.gauges));
  s = sea(); go(s, 60, { air_leak_receiver_kgs: 3000 * CFM }); var g0 = S.read(s).air.lost; orders(s, [['NI-9V', 'close'], ['NI-8V', 'open']]); r = go(s, 5, { air_leak_receiver_kgs: 3000 * CFM });
  ck('A8', 'receiver ruptured: NI-9V shut and NI-8V opened bring the air back (EOP 4 C2)', g0 && !r.air.lost && r.coolers['PS-P1'].cooled, 'header ' + f(PSIG(r.air.header_mpa)) + ' psig');
  s = sea({ ship_air_psig: 250 }); orders(s, [['SA-P1', 'off'], ['SA-P2', 'off']]); var n = 0; while (n < 40) { orders(s, [['dg_1', 'stop'], ['dg_1', 'start']]); go(s, 0.2); if (s.el.dg[0].starts !== n + 1) break; n++; }
  within('A9', 'diesel starts from the two bottles, no recharging, "more than twelve" (RST p 84)', n, 12, 30, '');
  kill(s, ['tg_1', 'tg_2']); r = go(s, 15); ck('A10', '...and with the bottles empty no diesel starts', r.electric.main_dead && r.electric.dg[1].why === 'no start air', r.electric.dg[1].why);
  s = sea(); orders(s, [['SW-1', 'off']]); s.air.uncooled['SA-P1'] = 500; r = go(s, 101); ck('A11', 'ship\'s air compressor without salt water fails like the others [est]', !run(r, 'SA-P1') && !!s.el.faults['SA-P1'], 'running ' + run(r, 'SA-P1'));
  s = sea(); orders(s, [['dg_1', 'manual'], ['dg_2', 'manual']]); kill(s, ['tg_1', 'tg_2', 'edg', 'dcac_1', 'dcac_2']); s.el.final_kWh = 0; go(s, 1); orders(s, [['dg_1', 'start']]); r = go(s, 30); ck('A12', 'no vital bus and no emergency battery: diesels do not start (FSR p 102)', r.electric.main_dead && r.electric.dg[0].why === 'no control power', r.electric.dg[0].why);

  /* ------------------------------------------------------------ method */
  head('method');
  function story(dt, save) {
    var s = S.create({ heaters: ALLHEAT }), out = [], d = { cw_leak_kgs: 2, air_leak_header_kgs: 30 * CFM };
    function part(T) { var r; for (var i = 0; i < Math.round(T / dt); i++) S.advance(s, dt, d); r = JSON.parse(JSON.stringify(S.read(s))); out.push(r); if (save) s = JSON.parse(JSON.stringify(s)); }
    part(5); S.fault(s, 'tg_1', true); part(15); S.fault(s, 'tg_2', true); d.scram = true; part(4); S.order(s, 'PS-P1', 'half'); S.fault(s, 'bus_1', true); part(8); S.fault(s, 'dg_2', true); part(20);
    return out;
  }
  function apart(a, b) { var w = 0; (function go(x, y) { if (typeof x === 'number') w = Math.max(w, Math.abs(x - y) / Math.max(1, Math.abs(x))); else if (x && typeof x === 'object') Object.keys(x).forEach(function (k) { go(x[k], y[k]); }); else if (x !== y) w = 1e9; })(a, b); return w; }
  var base = story(0.1), m1 = Math.max(apart(base, story(0.02)), apart(base, story(0.5))), m2 = apart(base, story(0.1, true));
  ck('M1', 'same answer at 0.02, 0.1 and 0.5 s, one casualty after another', m1 < 1e-9, f(m1));
  ck('M2', 'saved and restored five times on the way: the same', m2 < 1e-12, f(m2));
  base.forEach(books);
  }
  }

  /* ------------------------------------------------------------ second part: relays, sensors, orders */
  function second() {
  var s, r, t, q, why, D450 = 0, kW = function (r) { return total(r); }, SHUT = [['dg_1', 'manual'], ['dg_2', 'manual']];
  function dg(r) { return r.electric.dg; }
  function sense(s, list) { return list.map(function (x) { return S.fault(s, 'sense:' + x[0], x[1]); }).join('|'); }
  function called(r) { return r.electric.shed && dg(r).every(function (g) { return g.starting || g.running; }); }
  function quiet(r) { return !r.electric.shed && !dg(r).some(function (g) { return g.starting || g.running; }); }
  function MPA(psig) { return (psig + 14.696) * 6.894757e-3; }

  head('one signal does not hide the next (SA4 pp 69, 70: either breaker, either set, section 1 or 2)');
  [['X1', 'tg_1', 'tg_2'], ['X2', 'tg_2', 'tg_1']].forEach(function (c) {
    s = sea(); kill(s, [c[1]]); go(s, 90); why = S.order(s, 'shed_load', 'restore'); r = go(s, 1); q = r.electric.shed; kill(s, [c[2]]); r = go(s, 0.2); t = r.electric.shed; r = go(s, 120);
    all(c[0], c[1] + ' lost, 90 s, hotel load put back, ' + c[2] + ' lost: loads drop again, both diesels hold the ship', [['order', why === ''], ['back', !q], ['dropped', t], ['diesels', dg(r).every(function (g) { return g.closed && !g.tripped; })], ['450 V', r.electric.volts[0] > 449 && r.electric.volts[1] > 449]]);
  });
  s = sea(); orders(s, SHUT.concat([['tie', 'open']])); var hp = { steam_mpa: 5, load: {} }; go(s, 1, hp); orders(s, [['shed_load', 'shed']]); r = go(s, 1, hp);
  var add = r.electric.tg.map(function (g) { return (1950 - g.kW) / 7.9 + 1; }); orders(s, [['shed_load', 'restore']]);
  hp.load.hotel_1 = add[0]; go(s, 3, hp); q = s.el.shed; orders(s, [['shed_load', 'restore']]); r = go(s, 1, hp); t = !r.electric.shed && !r.electric.tg[0].tripped; hp.load.hotel_2 = add[1]; r = go(s, 3, hp);
  all('X3', 'overcurrent on one set, and while it stands on the other: loads drop twice', [['first', q], ['back', t], ['second', r.electric.shed], ['no trip yet', !r.electric.tg[0].tripped && !r.electric.tg[1].tripped]]);
  s = sea(); kill(s, ['tg_1']); go(s, 1); kill(s, ['tg_1'], true); orders(s, [['tg_1', 'start']]); go(s, 121); why = orders(s, [['tg_breaker_1', 'close'], ['shed_load', 'restore']]); r = go(s, 1); q = r.electric.tg[0].closed && !r.electric.shed; kill(s, ['tg_1']); r = go(s, 0.2);
  all('X4', 'the same set lost twice', [['orders', why === '|'], ['back on', q], ['dropped', r.electric.shed]]);
  s = sea(); go(s, 1, { scram: true }); orders(s, [['shed_load', 'restore']]); go(s, 1, { scram: true }); kill(s, ['tg_1']); r = go(s, 0.2, { scram: true }); ck('X5', 'a set lost while the scram still stands: loads drop', r.electric.shed, 'shed ' + r.electric.shed);
  s = S.create({ scram: true, heaters: ALLHEAT }); r = go(s, 5, { scram: true }); q = quiet(r); go(s, 1); r = go(s, 1, { scram: true });
  all('X6', 'started with a scram standing: no diesel moves; the next scram starts them', [['quiet', q], ['next', called(r)]]);

  head('one diesel alone (SA1 p 378: enough for decay heat and essential services)');
  s = sea(); kill(s, ['tg_1', 'tg_2', 'dg_2']); go(s, 20, { scram: true }); orders(s, [['PS-P1', 'half'], ['PS-P2', 'half']]); var most = 0, low = 1e9; r = go(s, 600, { scram: true }, function (t, x) { most = Math.max(most, x.electric.dg[0].kW); low = Math.min(low, x.electric.volts[0]); }, 5);
  all('Y1', 'every heater on and two pumps at half speed: holds 10 min. Tested to 125 %, 937 kW (RST p 66)', [['closed', dg(r)[0].closed], ['450 V, least ' + f(low), low > 449], ['kW, most ' + f(most), most <= 937.5]]);
  all('Y2', '...what must run does (SA1 p 384)', ['PS-P1', 'PS-P2', 'CW-P1', 'CW-P3', 'NI-P1', 'SL-P1', 'SL-P2', 'RH-1', 'CC-P1'].map(function (m) { return [m, run(r, m)]; }).concat([['heaters', Math.abs(Object.keys(r.electric.heaters_kW).reduce(function (a, k) { return a + r.electric.heaters_kW[k]; }, 0) - 222.8) < 0.1]]));
  q = dg(r)[0].kW; orders(s, [['heater_4', 0], ['heater_5A', 0], ['heater_5B', 0]]); r = go(s, 60, {}, function (t, x) { if (t > 1) most = Math.max(t > 2 ? most : 0, x.electric.dg[0].kW); }, 1);
  ck('Y3', '...with banks 4 and 5 off it is inside its rating', most <= 750 && most > 300, f(most) + ' kW of 750');
  q = r.electric.machinery_out.join() === 'true,true'; low = dg(go(s, 0.1))[0].kW; why = S.order(s, 'machinery_1', 'on'); r = go(s, 0.1);
  all('Y4', 'small auxiliaries waited for a hand; ordered on they come; off they go', [['waited', q], ['order', why === ''], ['119 kW', Math.abs(dg(r)[0].kW - low - 119.2) < 0.5], ['off', S.order(s, 'machinery_1', 'off') === '' && go(s, 0.1).electric.machinery_out[0]]]);

  /* a diesel already on the bus when both sets go: the bus never dies, so nothing drops out by itself */
  function late(full, heat, before) {
    var s = sea({ heaters: heat }), t = NaN, r; PUMPS.forEach(function (p, i) { S.order(s, p, i < full ? 'full' : 'half'); }); kill(s, ['dg_2']); orders(s, [['dg_1', 'start'], ['dg_1', 'close']]);
    var on = dg(go(s, 90))[0].closed; if (before) before(s); kill(s, ['tg_1', 'tg_2']);
    var let_go = NaN; r = go(s, 60, { scram: true }, function (x, y) { if (!(let_go > 0) && y.electric.motors['PS-P1'].dropped) let_go = x; if (!(t > 0) && dg(y)[0].tripped) t = x; });
    r = go(s, 540, { scram: true }); if (!(t > 0) && dg(r)[0].tripped) t = 600;     /* watched for a minute, then one long step */
    return { on: on, let_go: let_go, trip: t, r: r, s: s };
  }
  q = late(4, ALLHEAT); r = q.r;
  all('Y5', 'on the bus as both sets go, four pumps at full speed, every heater on: pumps and small auxiliaries let go in 1 s [est] and it holds 10 min', [['was on', q.on], ['let go at ' + f(q.let_go), q.let_go > 0.9 && q.let_go < 1.35], ['no trip', !(q.trip > 0)], ['450 V', r.electric.volts[0] > 449], ['pumps stopped', PUMPS.every(function (p) { return !run(r, p) && r.electric.motors[p].dropped; })], ['auxiliaries out', r.electric.machinery_out.join() === 'true,true'], ['heaters stay', Math.abs(r.electric.heaters_kW[3] - 33.4) < 0.1], ['cooling runs', run(r, 'CW-P1') && run(r, 'CW-P3')]]);
  orders(q.s, [['PS-P1', 'half']]); r = go(q.s, 1, { scram: true }); t = run(r, 'PS-P1') && !run(r, 'PS-P2'); ck('Y6', '...a pump comes back only by its switch', t, t);
  q = late(1, ALLHEAT); t = late(2, {}); ck('Y7', '...with one pump and the heaters, or two without, the volts stay over 380: nothing lets go, and the crew has this long to cut load', !(q.let_go < q.trip) && !(t.let_go < t.trip) && q.trip > 8 && q.trip < 60 && t.trip > 8 && t.trip < 60, f(q.trip) + ' and ' + f(t.trip) + ' s to its trip');

  head('compressors and pumps without cooling water');
  s = sea(); kill(s, ['bus_1']); r = go(s, 5); q = r.no_cooling; t = [['SW-1 stopped', !run(r, 'SW-1')], ['SW-2 has power', r.electric.boards.S2.live], ['SA flagged', q['SA-P1'] && q['SA-P2']], ['NI not', !q['NI-P1'] && !q['NI-P2']], ['pumps not', PUMPS.every(function (p) { return !q[p]; })]];
  var clone = JSON.stringify(s); s.air.uncooled['SA-P1'] = 540; s.air.uncooled['SA-P2'] = 540; r = go(s, 420);     /* 9 of their 10 min taken as past */
  all('Z1', 'section 1 lost, nothing done: salt water stops [board est], the flag says so, and both ship\'s compressors are lost in time', t.concat([['SA-P1', !!s.el.faults['SA-P1']], ['SA-P2', !!s.el.faults['SA-P2']]]));
  s = JSON.parse(clone); s.air.uncooled['SA-P1'] = 540; s.air.uncooled['SA-P2'] = 540; orders(s, [['SW-2', 'on']]); r = go(s, 1); q = r.no_cooling['SA-P1'] || r.no_cooling['SA-P2']; r = go(s, 420);
  all('Z2', 'SW-2 started: flag out, 7 min on both are sound', [['flag', !q], ['SA-P1', run(r, 'SA-P1')], ['SA-P2', !s.el.faults['SA-P2']], ['air', PSIG(r.air.ship_mpa) > 225]]);
  s = sea(); r = go(s, 1, { isolate: true }); q = r.no_cooling; orders(s, [['CW-P3', 'off']]); r = go(s, 1); all('Z3', 'isolation flags the pumps only; no fresh water flags all but the ship\'s compressors', [['isolated', PUMPS.every(function (p) { return q[p]; }) && !q['NI-P1']], ['none', PUMPS.concat(['NI-P1', 'NI-P2']).every(function (p) { return r.no_cooling[p]; }) && !r.no_cooling['SA-P1']]]);

  head('relays, by their numbers');
  s = sea(); r = go(s, 1, { calls: { 'SL-P3': 'full' } }); near('V1', 'a pump called to full speed reports full speed; it takes 82.9 kW', r.electric.motors['SL-P3'].speed + (Math.abs(r.electric.motors['SL-P3'].kW - 82.9) < 0.1 ? 0 : 9), 1, 1e-9, '');
  [1, 2].forEach(function (n) { s = sea(); orders(s, [['tie', 'open']]); go(s, 1); q = quiet(S.read(s)); orders(s, [['tg_breaker_' + n, 'open']]); r = go(s, 1); ck('V' + (n + 1), 'section ' + n + ' dark, no trip, no scram: its undervoltage alone starts both diesels and drops loads', q && called(r), 'called ' + called(r)); });
  /* one set, with the steam that gives just the wanted volts */
  function brown(v) { s = sea(); orders(s, SHUT); D450 = kW(go(s, 0.1)); orders(s, [['tg_breaker_1', 'open']]); return { steam_mpa: MPA(D450 * v * v / 450 / 450 / 1875 * 444.696 - 14.696) }; }
  t = brown(350); q = go(s, 0.2, t); r = go(s, 0.4, t); all('V4', '350 V: under 380 drops loads in 0.3 s (SA1 p 379; time est)', [['volts ' + f(q.electric.volts[0]), Math.abs(q.electric.volts[0] - 350) < 5], ['not at 0.2 s', !q.electric.shed], ['at 0.6 s', r.electric.shed]]);
  t = brown(395); r = go(s, 1.5, t); all('V5', '395 V: no undervoltage', [['volts ' + f(r.electric.volts[0]), Math.abs(r.electric.volts[0] - 395) < 5], ['not shed', !r.electric.shed]]);
  t = brown(270); r = go(s, 0.3, t); q = run(r, 'PS-P1'); t = brown(310); r = go(s, 0.3, t); ck('V6', 'a starter lets go at 270 V and holds at 310 (65 %, est)', !q && run(r, 'PS-P1'), q + ', ' + run(r, 'PS-P1'));
  function trips(id, text, rate, most, load, volts, m, at) {
    var x = go(s, 0.3, load), v = volts(x), want = 2.5 / (most / rate * 450 / v - 1.25);
    near(id, text + ': gives ' + most + ' kW and no more, and trips when current over 125 % adds up to 2.5 s [est]', Math.abs(m(x).kW - most) < 1 ? 0.3 + when(s, 60, load, function (y) { return !m(y).closed; }) : NaN, want, 0.05 * want + 0.3, 's, at ' + f(v) + ' V');
  }
  var V1 = function (x) { return x.electric.volts[0]; };
  s = S.create({ sources: 'dg', switches: {} }); orders(s, SHUT); kill(s, ['dg_2']); go(s, 0.2); trips('V7', 'diesel', 750, 975, { load: { hotel_1: 100 } }, V1, function (x) { return x.electric.dg[0]; });
  q = S.read(s).electric.dg[0].tripped; why = S.order(s, 'dg_1', 'reset'); r = go(s, 1); t = !r.electric.dg[0].tripped && !r.electric.dg[0].starting; orders(s, [['dg_1', 'auto']]); r = go(s, 12);
  all('V8', '...reset clears the trip and starts nothing; on auto the dead bus calls it back', [['tripped', q === 'overload'], ['order', why === ''], ['cleared', t], ['back', r.electric.dg[0].closed]]);
  s = sea({ heaters: {} }); kill(s, ['tg_1', 'tg_2', 'dg_1', 'dg_2']); go(s, 8); trips('V9', 'emergency diesel', 300, 390, { load: { emergency: 60 } }, function (x) { return x.electric.volts_emergency; }, function (x) { return x.electric.edg; });
  s = S.create({ sources: 'shore', switches: {} }); trips('V10', 'shore connection', 500, 625, { load: { hotel_1: 40 } }, V1, function (x) { return x.electric.shore; });
  s = sea(); r = go(s, 0.2, { steam_mpa: MPA(215) }); q = 1875 * 229.696 / 444.696;
  all('V11', 'half the steam pressure: each set can give 968 kW and no more [derived]', [['can ' + f(r.electric.tg[0].max_kW), Math.abs(r.electric.tg[0].max_kW - q) < 1], ['gives', Math.abs(r.electric.tg[1].kW - q) < 1], ['volts', r.electric.volts[0] < 449]]);
  s = sea(); r = go(s, 1); q = [r.electric.boards.C1.from === 2, r.electric.boards.C2.from === 1]; kill(s, ['bus_2']); r = go(s, 0.1); q.push(!run(r, 'COND-1')); r = go(s, 2); q.push(run(r, 'COND-1') && r.electric.boards.C1.from === 1); s = sea(); orders(s, [['COND-2', 'on']]); go(s, 1); kill(s, ['bus_1']); go(s, 0.1); q.push(!run(S.read(s), 'COND-2')); r = go(s, 2); q.push(run(r, 'COND-2') && r.electric.boards.C2.from === 2);
  all('V12', 'boards C are crossed, and move by themselves (FIG 70)', [['C1 on 2', q[0]], ['C2 on 1', q[1]], ['1 stops', q[2]], ['1 back', q[3]], ['2 stops', q[4]], ['2 back', q[5]]]);
  s = sea(); q = [99, 97, 113, 115].map(function (v) { sense(s, [['transfer_final', v]]); return go(s, 0.1).electric.final.on_battery; }); ck('V13', 'final bus goes to its battery under 98 V and back over 114 (record 43.2): at 99, 97, 113, 115', q.join() === 'false,true,true,false', q.join());
  s = sea(); kill(s, ['bus_2', 'board_D2']); r = go(s, 1); ck('V14', 'heater bank 1 hangs on D2, bank 2 on D1 (record 27.3)', r.electric.heaters_kW[1] === 0 && Math.abs(r.electric.heaters_kW[2] - 16.7) < 0.01, r.electric.heaters_kW[1] + ', ' + r.electric.heaters_kW[2]);

  head('every relay and switch sees its own sensor, which can fail (spec 3.4 item 8)');
  s = sea(); orders(s, [['tie', 'open']]); sense(s, [['under_1', 'dead']]); orders(s, [['tg_breaker_1', 'open']]); q = quiet(go(s, 5)); s = sea(); sense(s, [['under_2', 'low']]); r = go(s, 1); ck('N1', 'undervoltage: dead, a dark section calls no one; low, a sound bus starts the diesels', q && called(r) && r.electric.volts[1] > 449, q + ', ' + called(r));
  s = sea(); sense(s, [['over_tg_1', 'high']]); r = go(s, 2); q = r.electric.tg[0].tripped; s = S.create({ sources: 'dg', switches: {} }); kill(s, ['dg_2']); sense(s, [['over_dg_1', 'dead']]); r = go(s, 60, { load: { hotel_1: 100 } }); t = dg(r)[0].closed;
  s = sea({ heaters: {} }); kill(s, ['tg_1', 'tg_2', 'dg_1', 'dg_2']); sense(s, [['over_edg', 'dead']]); go(s, 8); r = go(s, 60, { load: { emergency: 60 } }); why = r.electric.edg.closed; s = S.create({ sources: 'shore', switches: {} }); sense(s, [['over_shore', 'dead']]); r = go(s, 60, { load: { hotel_1: 40 } });
  all('N2', 'overload: high, a sound set trips; dead, an overloaded machine does not', [['set', q === 'overload'], ['diesel', t], ['emergency', why], ['shore', r.electric.shore.closed]]);
  s = sea(); sense(s, [['reverse_1', 'dead']]); r = go(s, 4, { steam_mpa: 0.2 }); q = r.electric.tg; s = sea(); sense(s, [['reverse_1', 'low']]); r = go(s, 4); ck('N3', 'reverse power: dead, the driven set stays on; low, a sound one trips', q[0].closed && q[1].tripped === 'reverse power' && r.electric.tg[0].tripped === 'reverse power' && r.electric.tg[1].closed, [q[0].closed, q[1].tripped, r.electric.tg[0].tripped].join(', '));
  q = ['high', 'dead', 'stuck'].map(function (how) { s = sea(); sense(s, [['transfer_A1_1', how]]); go(s, 0.1); kill(s, ['bus_1']); r = go(s, 5); return !run(r, 'CW-P3') && r.electric.boards.A1.from === 1 && r.electric.boards.C2.from === 2; });
  t = ['A1', 'A2', 'C1', 'C2', 'RD', 'V3', 'LF', 'LA', 'D1', 'D2'].map(function (b) { s = sea(); sense(s, [['transfer_' + b + '_1', 'low']]); r = go(s, 1).electric.boards; return [b, r[b].alternate === !/^D/.test(b) && Object.keys(r).filter(function (x) { return r[x].alternate; }).length === (/^D/.test(b) ? 0 : 1)]; });
  s = sea(); sense(s, [['transfer_A1_1', 'low'], ['transfer_A1_2', 'high']]); kill(s, ['bus_2']); r = go(s, 1);
  all('N4', 'transfer switches: high, dead or stuck, the board stays on a dead feed; low, it leaves a live one. D has nowhere better to go. Other feed high: it moves onto a dead one', [['high', q[0]], ['dead', q[1]], ['stuck', q[2]], ['onto a dead feed', r.electric.boards.A1.from === 2 && !run(r, 'CW-P3')]].concat(t.map(function (x) { return x[0][0] === 'D' ? [x[0], true] : x; })));
  s = sea(); sense(s, [['transfer_EM_1', 'low']]); r = go(s, 1); q = r.electric.emergency_from; s = sea(); sense(s, [['transfer_EM_1', 'dead']]); kill(s, ['bus_1']); r = go(s, 5); ck('N5', 'emergency board: low, it moves to B; dead, it stays on a dead section', q === 'B' && r.electric.emergency_from === 'A' && r.electric.volts_emergency === 0, q + ', ' + r.electric.emergency_from);
  s = sea(); sense(s, [['edg_1', 'low']]); q = go(s, 6).electric.edg.running; sense(s, [['edg_2', 'low']]); r = go(s, 6); all('N6', 'emergency diesel starts when both its sensors read low, whatever the bus does', [['one', !q], ['both', r.electric.edg.running], ['not on', !r.electric.edg.closed]]);
  s = sea(); sense(s, PUMPS.map(function (p, i) { return ['starter_' + p, i % 2 ? 'dead' : 'low']; }).concat([['starter_machinery_1', 'low'], ['starter_machinery_2', 'dead']])); r = go(s, 0.8); q = PUMPS.every(function (p) { return run(r, p); }); r = go(s, 0.5);
  all('N12', 'starter releases: low for 1 s, a sound bus loses that pump or those auxiliaries and no other; dead, nothing', [['not before', q], ['pumps', PUMPS.map(function (p) { return run(r, p); }).join() === 'false,true,false,true'], ['auxiliaries', r.electric.machinery_out.join() === 'true,false'], ['450 V', r.electric.volts[0] > 449]]);
  s = sea(); orders(s, [['PS-P1', 'half']]); go(s, 1); sense(s, [['starter_PS-P1', 'low']]); r = go(s, 3); q = run(r, 'PS-P1') && !r.electric.motors['PS-P1'].dropped; ck('N13', 'the half speed winding has no such release', q, q);
  q = ['stuck', 'dead'].map(function (how) { s = sea(); sense(s, [['dead_bus_1', how], ['dead_bus_2', how]]); go(s, 1); kill(s, ['tg_1', 'tg_2']); return when(s, 90, { scram: true }, function (x) { return dg(x)[0].closed || dg(x)[1].closed; }); });
  ck('N14', 'closing relay stuck on a live bus: the diesels wait out their 60 s on a dead one; dead: they never close', q[0] > 55 && q[0] < 65 && !(q[1] > 0), q.map(f).join(', ') + ' s');
  s = sea(); sense(s, [['transfer_EM_3', 'dead']]); kill(s, ['bus_1']); r = go(s, 5); ck('N15', 'emergency board: a dead sensor on its diesel\'s feed does not keep it from section 2', r.electric.emergency_from === 'B' && r.electric.volts_emergency > 449, r.electric.emergency_from + ', ' + f(r.electric.volts_emergency) + ' V');
  s = sea(); sense(s, [['dead_bus_1', 'low']]); orders(s, [['dg_1', 'start']]); within('N7', 'closing relay reads a dead bus on a live one: the diesel closes at once, unmatched', when(s, 70, {}, function (x) { return x.electric.dg[0].closed; }), 9.5, 10.5, 's');
  function hold(name, how, secs, o) { s = sea(o); sense(s, [[name, how]]); return go(s, secs); }
  q = [PSIG(hold('switch_NI-P1', 'low', 120).air.control_mpa), PSIG(hold('switch_SA-P1', 'low', 200, { ship_air_psig: 262 }).air.start_mpa), hold('switch_NI-P1', 'high', 60)]; t = PSIG(q[2].air.control_mpa);
  s = sea(); s.air.loaded['NI-P1'] = false; s.books.air_in += (95 - s.air.ctl) * 12 / 14.696; s.air.ctl = 95;     /* the hand's change is booked */
   sense(s, [['switch_NI-P1', 'dead'], ['switch_NI-P2', 'stuck']]); r = go(s, 120);
  all('N8', 'air switches: low, it pumps up to the relief valve (120, 275 est); high, it never loads and the spare takes over; dead and stuck, nobody does', [['control ' + f(q[0]), q[0] > 119 && q[0] < 121], ['ship ' + f(q[1]), q[1] > 270 && q[1] <= 275.01], ['spare ' + f(t), t > 78 && t < 101 && (q[2].air.compressors['NI-P2'] || t > 80) && !q[2].air.compressors['NI-P1']], ['nobody ' + f(PSIG(r.air.control_mpa)), PSIG(r.air.control_mpa) < 75]]);
  var ISO = { isolate: true }; s = sea(); q = PSIG(go(s, 1, ISO).cooling.header_mpa);
  function cw(how, d) { s = sea(); sense(s, [['CW-29V', how]]); return go(s, 1, d); }
  t = [cw('high'), cw('low'), cw('stuck', ISO), cw('dead', ISO)]; sense(s, [['CW-29V', false]]); r = go(s, 1);
  all('N9', 'CW-29V: sound, 50 psig with half the coolers shut; high, it shuts; low, wide open; stuck or dead, it stays put and the header rises', [['sound ' + f(q), Math.abs(q - 50) < 0.1], ['high', t[0].cooling.flow_kgs < 0.5 && t[0].no_cooling['PS-P1']], ['low ' + f(PSIG(t[1].cooling.header_mpa)), PSIG(t[1].cooling.header_mpa) > 50.5], ['stuck ' + f(PSIG(t[2].cooling.header_mpa)), PSIG(t[2].cooling.header_mpa) > 52], ['dead', PSIG(t[3].cooling.header_mpa) > 52], ['mended', Math.abs(PSIG(r.cooling.header_mpa) - 50) < 0.1]]);
  s = sea(); all('N10', 'a sensor that is not there, or a failure that is not one, is refused', [['name', S.fault(s, 'sense:over_dg_3', 'low') !== ''], ['how', S.fault(s, 'sense:over_dg_1', 'broken') !== ''], ['good', S.fault(s, 'sense:over_dg_1', 'low') === ''], ['listed', S.read(s).electric.sensors.join() === 'over_dg_1']]);

  head('every order does something');
  s = sea(); orders(s, [['tg_1', 'stop']]); r = go(s, 61); q = !r.electric.tg[0].closed && !r.electric.tg[0].running && !r.electric.tg[0].tripped; orders(s, [['tg_1', 'start']]); t = NaN; for (var i = 1; i <= 140 && !(t > 0); i++) { go(s, 1); if (S.order(s, 'tg_breaker_1', 'close') === '') t = i; } r = go(s, 1);
  all('Q1', 'turbine set stopped, started, on the bus again in about 2 min [est]', [['stopped', q], ['after ' + t + ' s', t >= 110 && t <= 130], ['on', r.electric.tg[0].closed && r.electric.tg[0].kW > 500]]);
  s = sea(); orders(s, [['tg_breaker_1', 'open']]); r = go(s, 0.2); ck('Q2', 'breaker opened: the other set has it all', !r.electric.tg[0].closed && r.electric.tg[1].kW > 1800, f(r.electric.tg[1].kW) + ' kW');
  s = sea(); orders(s, [['dg_1', 'manual']]); r = go(s, 12, { scram: true }); q = [!dg(r)[0].running, dg(r)[1].running]; orders(s, [['dg_1', 'auto']]); go(s, 1); r = go(s, 12, { scram: true }); q.push(dg(r)[0].running); orders(s, [['dg_1', 'stop']]); r = go(s, 1); q.push(!dg(r)[0].running);
  all('Q3', 'diesel: manual hears no signal, auto does, stop stops it', [['manual', q[0]], ['other', q[1]], ['auto', q[2]], ['stop', q[3]]]);
  s = sea(); why = S.order(s, 'dg_1', 'close'); orders(s, [['dg_1', 'manual'], ['dg_1', 'start']]); r = go(s, 70); q = [why !== '', dg(r)[0].running && !dg(r)[0].closed]; why = S.order(s, 'dg_1', 'close'); r = go(s, 60); q.push(why === '' && dg(r)[0].closed); orders(s, [['dg_1', 'open']]); r = go(s, 5); q.push(!dg(r)[0].closed && dg(r)[0].running);
  all('Q4', 'diesel by hand: start runs it, close puts it on, open takes it off', [['refused at rest', q[0]], ['start', q[1]], ['close', q[2]], ['open', q[3]]]);
  s = sea(); orders(s, [['edg', 'start']]); q = go(s, 6).electric.edg.running; orders(s, [['edg', 'stop']]); r = go(s, 1); t = r.electric.edg.running; kill(s, ['tg_1', 'tg_2', 'dg_1', 'dg_2']); t = t || go(s, 10).electric.edg.running; orders(s, [['edg', 'auto']]); r = go(s, 6); all('Q5', 'emergency diesel: start, stop (and then it stays stopped), auto', [['start', q], ['stop', !t], ['auto', r.electric.edg.closed]]);
  s = sea(); orders(s, [['tie', 'open']]); q = go(s, 1).electric.tie; orders(s, [['tie', 'close']]); ck('Q6', 'tie opened and closed', !q && go(s, 1).electric.tie, q + ', ' + S.read(s).electric.tie);
  s = sea(); orders(s, [['acdc_1', 'off'], ['acdc_2', 'off']]); q = [go(s, 1).electric.vital.on_battery]; orders(s, [['acdc_1', 'on']]); q.push(!go(s, 1).electric.vital.on_battery); orders(s, [['dcac_1', 'off'], ['dcac_2', 'off']]); q.push(!go(s, 1).electric.vital.live); orders(s, [['dcac_2', 'on']]); q.push(go(s, 1).electric.vital.live); ck('Q7', 'instrument sets: both charging sets off, one on; both others off, one on', q.join() === 'true,true,true,true', q.join());
  s = sea(); orders(s, [['board_A1', 'alternate']]); q = [go(s, 10).electric.boards.A1.from]; orders(s, [['board_A1', 'normal']]); q.push(go(s, 1).electric.boards.A1.from); kill(s, ['bus_1']); q.push(go(s, 5).electric.boards.A1.from); orders(s, [['board_A1', 'auto']]); q.push(go(s, 5).electric.boards.A1.from); ck('Q8', 'a transfer switch by hand: alternate, normal, stays there when its feed dies, auto moves it', q.join() === '2,1,1,2', q.join());
  s = sea(); orders(s, [['heater_4', 0.25]]); near('Q9', 'heater bank 4 at a quarter', go(s, 1).electric.heaters_kW[4], 14, 0.01, 'kW');
  s = sea(); q = go(s, 1).cooling.flow_kgs; t = [1, 0.5, 0, 'auto'].map(function (v) { S.order(s, 'CW-29V', v); return go(s, 1).cooling.flow_kgs; }); all('Q10', 'CW-29V by hand: open, half, shut, auto again', [['open', t[0] > q], ['half', t[1] < t[0] && t[1] > 1], ['shut', t[2] < 0.5], ['auto', Math.abs(t[3] - q) < 1e-6], ['bad', S.order(s, 'CW-29V', 2) !== '']]);
  t = ['auto', 'open', 'shut'].map(function (v) { s = sea(); s.books.water_out += (s.cw.tank_in - 9) / 12 * 10 * 7.480519; s.cw.tank_in = 9; S.order(s, 'cw_makeup', v); return go(s, 6).cooling.tank_level_m / 0.0254; }); all('Q11', 'surge tank makeup: auto fills, open fills faster, shut does not (CW-47 E1)', [['auto', t[0] > 9.1], ['open', t[1] > t[0]], ['shut', t[2] === 9], ['bad', S.order(s, 'cw_makeup', 'x') !== '']]);
  var RET = { 'CW-201V': 'letdown', 'CW-203V': 'shield', 'CW-205V': 'contain_1', 'CW-206V': 'contain_2', 'CW-207V': 'PS-P1', 'CW-208V': 'PS-P2', 'CW-209V': 'PS-P3', 'CW-210V': 'PS-P4' };
  all('Q12', 'each return valve shuts off its own cooler and no other (record 30.3, 44.2), and opens again', Object.keys(RET).map(function (v) { var n; s = sea(); S.order(s, v, 'close'); r = go(s, 0.2); n = Object.keys(r.coolers).filter(function (c) { return r.coolers[c].flow_kgs === 0; }).join(); S.order(s, v, 'open'); return [v, n === RET[v] && go(s, 0.2).coolers[RET[v]].cooled]; }).concat([['CW-204V', S.order(s, 'CW-204V', 'close') !== '']]));
  s = S.create({ sources: 'none', switches: {} }); why = S.order(s, 'shore_power', 'on'); q = go(s, 1).electric.volts[1] > 449; orders(s, [['shore_power', 'off']]); r = go(s, 1); ck('Q13', 'shore power on and off', why === '' && q && r.electric.main_dead, q + ', ' + r.electric.main_dead);
  s = S.create({ sources: 'shore', switches: {} }); go(s, 0.2);
  all('Q14', 'every motor runs when switched on and stops when switched off', Object.keys(N.data.services.MOTORS).map(function (m) { var a = S.order(s, m, 'on') === '' || S.order(s, m, 'half') === '', b = run(go(s, 0.1), m); S.order(s, m, 'off'); return [m, a && b && !run(go(s, 0.1), m)]; }));
  s = sea(); orders(s, [['shed_load', 'shed']]); q = go(s, 1).electric.shed; why = S.order(s, 'shed_load', 'restore'); t = go(s, 1).electric.shed; kill(s, ['bus_1']); go(s, 1); r = S.order(s, 'shed_load', 'restore'); all('Q15', 'hotel load shed and restored; refused, with a reason, while a section is dead', [['shed', q], ['back', why === '' && !t], ['refused', r !== ''], ['still off', go(s, 1).electric.shed]]);
  function home(end) { s = S.create({ sources: 'dg', switches: {} }); S.order(s, 'take_home', 'diesel1'); var on = go(s, 1, { take_home: 1 }).electric.take_home_kW > 700; end(); S.order(s, 'dg_1', 'start'); return on && go(s, 20, { take_home: 1 }).electric.take_home_kW === 0; }
  all('Q16', 'take-home motor: off when told, and after its diesel stopped or tripped it waits for a new order', [['stopped', home(function () { S.order(s, 'dg_1', 'stop'); })], ['tripped', home(function () { S.fault(s, 'dg_1', true); go(s, 1); S.fault(s, 'dg_1', false); })], ['off', home(function () { S.order(s, 'take_home', 'off'); })], ['again', S.order(s, 'take_home', 'diesel1') === '' && go(s, 1, { take_home: 1 }).electric.take_home_kW > 700]]);
  }

  if (part !== 2) first();
  if (!part || part === 2) second();
  head('books');
  ck('M3', 'power books, every live bus at every tick of this file, worst', worst.kW < 1e-6, f(worst.kW) + ' kW');
  ck('M4', 'power made less power used, all told', worst.ledger < 1e-6, f(worst.ledger) + ' kWh');
  ck('M5', 'cooling water heat books, worst tick; all told', worst.water < 1e-3 && worst.heat < 1e-1, f(worst.water) + ' kW; ' + f(worst.heat) + ' kJ');
  ck('M6', 'air books', worst.air < 1e-6, f(worst.air) + ' ft3'); ck('M7', 'surge tank books', worst.tank < 1e-6, f(worst.tank) + ' gal');
  return rec;
}

/* what goes wrong, which file, the text, what it becomes */
var FAULTS = [
  ['starters never let go in a sag', 'data', 'starter_V: 380,', 'starter_V: 0,', 2],
  ['starters let go under 400 V', 'data', 'starter_V: 380,', 'starter_V: 400,', 2],
  ['starters let go after 5 s', 'data', 'starter_s: 1, ', 'starter_s: 5, ', 2],
  ['starters let go after 0.3 s', 'data', 'starter_s: 1, ', 'starter_s: 0.3, ', 2],
  ['a pump that let go comes back with the volts', 'el', 'v)) { st.dropped[id] = true; st.in[id] = false; }', 'v)) { st.in[id] = false; }', 2],
  ['small auxiliaries hold on in a sag', 'el', '(sagged(b, !st.out[b], can[r] ? lastV[r] : 0) || ', '(', 2],
  ['half speed starters let go too', 'el', 'sagged(id, full && st.in[id], v)', 'sagged(id, st.in[id], v)', 2],
  ['starter release reads the bus, not its sensor', 'el', "sense(st, 'starter_' + id, v) < R.starter_V", 'v < R.starter_V', 2],
  ['one release for all pumps', 'el', "sense(st, 'starter_' + id, v)", "sense(st, 'starter_PS-P1', v)", 2],
  ['fourth pump draws 100 kW more', 'data', "'PS-P4': { full: 'S2', half: 'D2', kW: 200", "'PS-P4': { full: 'S2', half: 'D2', kW: 300", 'a'],
  ['pump current without power factor', 'data', 'power_factor: 0.80', 'power_factor: 1.00', 'a'],
  ['half speed pump draws 50 kW', 'data', "'PS-P1': { full: 'S1', half: 'D1', kW: 200, kW_half: 25", "'PS-P1': { full: 'S1', half: 'D1', kW: 200, kW_half: 50", 'a'],
  ['one set takes a third', 'el', 's[0].kW = s[1] * lam;', 's[0].kW = s[1] * lam * (s[0] === st.tg[0] ? 0.9 : 1);', 'a'],
  ['steam per kWh 10 % high', 'data', 'steam_lb_kWh: 20.5', 'steam_lb_kWh: 22.6', 'a'],
  ['spec 500 kW dropped, not 336', 'data', "nonvital_1: { board: 'S1', kW: 168, shed: true }, nonvital_2: { board: 'S2', kW: 168, shed: true }", "nonvital_1: { board: 'S1', kW: 250, shed: true }, nonvital_2: { board: 'S2', kW: 250, shed: true }", 'a'],
  ['nothing sheds', 'el', 'st.shed = true; st.dg.forEach(function (d)', 'st.dg.forEach(function (d)', 'a'],
  ['diesels on a live bus in 10 s', 'data', 'live_bus_s: 60', 'live_bus_s: 10', 'a'],
  ['second diesel waits a minute', 'data', 'second_s: 5', 'second_s: 60', 'a'],
  ['diesel takes 15 s', 'data', 'dead_bus_s: 10', 'dead_bus_s: 15', 'a'],
  ['emergency diesel takes 10 s', 'data', 'ready_s: 5', 'ready_s: 10', 'a'],
  ['machines share equally', 'el', 'rate = open.reduce(function (a, s) { return a + s[1]; }, 0)', 'rate = open.reduce(function (a, s) { s[1] = 1; return a + 1; }, 0)', 'a'],
  ['turbine set may not carry 125 %', 'data', 'overload: 1.25', 'overload: 1.0', 'a'],
  ['breaker trips at the rating', 'data', 'trip_share: 1.25', 'trip_share: 1.0', 'a'],
  ['capacity counts the diesels at rest', 'el', "(g.closed ? G.dg.kW : 0)", "G.dg.kW", 'a'],
  ['a dead bus still runs pumps', 'el', "var run = st.in[id] && r >= 0 && v > 0;", "var run = r >= 0;", 'a'],
  ['losing power turns the switch off', 'el', 'v < V.contactor_out)) st.dropped[id] = true; st.in[id] = false; }', "v < V.contactor_out)) st.dropped[id] = true; st.in[id] = false; st.sw[id] = 'off'; }", 'a'],
  ['full speed pumps start again by themselves', 'data', "var NO_RESTART = { 'PS-P1': true, 'PS-P2': true, 'PS-P3': true, 'PS-P4': true }", 'var NO_RESTART = {}', 'a'],
  ['nothing starts again', 'el', "full = pos === 'full' && D.NO_RESTART[id];", 'full = true;', 'a'],
  ['emergency board stays on its diesel', 'el', 'e.back_s = best >= 0 && best !== e.at && ok[e.at] ? e.back_s + H : 0;', 'e.back_s = 0;', 'a'],
  ['an order does not clear a dropped pump', 'el', "st.sw[id] = pos; delete st.dropped[id]; return '';", "st.sw[id] = pos; return '';", 'a'],
  ['half speed windings on the main board', 'data', "'PS-P2': { full: 'S2', half: 'D2'", "'PS-P2': { full: 'S2', half: 'S2'", 'a'],
  ['air used twice as fast', 'data', 'ctl_use_cfm: 17.5', 'ctl_use_cfm: 35', 'a'],
  ['air used at half', 'data', 'ctl_use_cfm: 17.5', 'ctl_use_cfm: 9', 'a'],
  ['boards D fed by the main sections only', 'data', "D1: { feed: [1, 'E'], auto: true }, D2: { feed: [2, 'E'], auto: true }", 'D1: { feed: [1, 2], auto: true }, D2: { feed: [2, 1], auto: true }', 'a'],
  ['emergency lights not on the diesel', 'el', "put('final_bus', 'EM', FN.load_kW);", "P.final_bus = FN.load_kW;", 'a'],
  ['emergency diesel carries twice the light', 'data', "emergency: { board: 'EM', kW: 7 }", "emergency: { board: 'EM', kW: 140 }", 'a'],
  ['emergency battery for an hour', 'data', 'battery_kWh: 30', 'battery_kWh: 60', 'a'],
  ['instrument battery for 30 min', 'data', 'battery_s: 3600', 'battery_s: 1800', 'a'],
  ['F bus not on the vital bus', 'el', "f_bus: st.vital_live !== false && !st.faults.f_bus", 'f_bus: !st.faults.f_bus', 'a'],
  ['instruments on the main bus', 'el', 'st.vital_live = st.vital_dc_V > 0 &&', 'st.vital_live = setIn.length > 0 && st.vital_dc_V > 0 &&', 'a'],
  ['tie stays shut on a bus fault', 'el', 'st.tie.closed = false; if (st.tg[k].closed)', 'if (st.tg[k].closed)', 'a'],
  ['transfer switches do nothing', 'el', "if (!s.auto || st.faults[MOVEN[n]]) return;", 'return;', 'a'],
  ['transfer takes a minute', 'data', 'transfer_s: 0.3', 'transfer_s: 60', 'a'],
  ['transfer switch cannot stick', 'el', "if (!s.auto || st.faults[MOVEN[n]]) return;", 'if (!s.auto) return;', 'a'],
  ['transfer switches never go back', 'el', 'if (s.back_s > R.return_s - EPS || (ok', 'if ((ok', 'a'],
  ['fan board moves by itself', 'data', 'F2: { feed: [2, 1], auto: false }', 'F2: { feed: [2, 1], auto: true }', 'a'],
  ['diesel closes on a fault', 'el', 'g.run_s < G.dg.dead_bus_s - EPS || faulted(st, k)) continue;', 'g.run_s < G.dg.dead_bus_s - EPS) continue;', 'a'],
  ['tie fault takes one side', 'el', "st.faults[BUSN[k]] || st.faults.tie", "st.faults[BUSN[k]] || (k === 0 && st.faults.tie)", 'a'],
  ['scram does not start the diesels', 'data', 'scram: true, undervoltage: true', 'scram: false, undervoltage: true', 'a'],
  ['signals act for as long as they are in', 'el', 'if (on && !st.was[key]) raise(kind);', 'if (on) raise(kind);', 'a'],
  ['no reverse power relay', 'el', 'if (g.rev_s > R.reverse_s - EPS)', 'if (false)', 'a'],
  ['turbine trips not heard', 'el', "(dr.tg_trip && dr.tg_trip[k]) || ''", "''", 'a'],
  ['voltage never falls', 'el', 'volts[r] = V.bus * Math.sqrt(f);', 'volts[r] = V.bus;', 'a'],
  ['relays read power, not current', 'el', 'return v > 1 ? share * V.bus / v : 0;', 'return share;', 'a'],
  ['overcurrent signal after 10 s', 'data', 'over_s: 2, ', 'over_s: 10,', 'a'],
  ['actuator does not start the emergency diesel', 'el', '|| dr.emergency_cooling)) g.on', ')) g.on', 'a'],
  ['board selector does nothing', 'el', "st.em.prefer = pos === 'A' ? 0 : 1; return '';", "return '';", 'a'],
  ['shore power beside a generator', 'el', "if (machinesOn(st)) return 'a generator is on the bus';", '', 'a'],
  ['breaker closes on a set at rest', 'el', "if (g.speed < 0.98) return 'not up to speed';", '', 'a'],
  ['shore feeds section 1 only', 'el', 'own[0] = own[1] = own[0] || own[1];', 'own[1] = own[0] = own[0] && own[1];', 'a'],
  ['dead shore cable stays in', 'el', 'if (dr.shore === false) st.shore.closed = false;', '', 'a'],
  ['take-home diesel stays on the bus', 'el', 'if (k) { st.dg[k - 1].closed = false; st.dg[k - 1].want = false; }', '', 'a'],
  ['one instrument set is not enough', 'el', "(acOut[0] || acOut[1]);", '(acOut[0] && acOut[1]);', 'a'],
  ['one charging set is not enough', 'el', 'var dcAlive = setIn', 'if (setIn.length < 2) setIn = []; var dcAlive = setIn', 'a'],
  ['battery never charged', 'data', 'charge_kW: 10,', 'charge_kW: 0,', 'a'],
  ['heater banks on or off only', 'el', 'D.HEATERS[b].kW * st.heaters[b]', 'D.HEATERS[b].kW * Math.ceil(st.heaters[b])', 'a'],
  ['auto means on', 'el', 'p = calls && calls[id];', 'p = true;', 'a'],
  ['pump load share ignored', 'el', 'SPEEDS[id][pos] * (load[id] === undefined ? 1 : load[id])', 'SPEEDS[id][pos]', 'a'],
  ['splitting by hand drops loads', 'el', "st.tie.closed = false; return '';", "st.tie.closed = false; st.shed = true; return '';", 'a'],
  ['cooler a third smaller', 'sv', '/ ((a - b) / Math.log(a / b));', '/ ((a - b) / Math.log(a / b)) * 0.67;', 'b'],
  ['sea pump 1,300 gpm', 'data', 'sea_gpm: 1491', 'sea_gpm: 1300', 'b'],
  ['letdown gives half its heat', 'data', 'gpm: 94, kW: 1200', 'gpm: 94, kW: 600', 'b'],
  ['sea at 95 F', 'data', 'sea_c: 15.6', 'sea_c: 35', 'b'],
  ['header held at 20 psig', 'data', 'set_psig: 50', 'set_psig: 20', 'b'],
  ['pumps get 20 gpm', 'data', "'PS-P1': { gpm: 30, kW: 30", "'PS-P1': { gpm: 20, kW: 30", 'b'],
  ['water flows without a pump', 'sv', 'if (n && !w.starved && all > 0)', 'n = Math.max(n, 1); if (n && !w.starved && all > 0)', 1],
  ['CW-P4 is not there', 'sv', "(E.motor(el, 'CW-P4').running ? 1 : 0);", '0;', 1],
  ['CW-P2 is not there', 'sv', "(E.motor(el, 'CW-P2').running ? 1 : 0), leak", '0, leak', 'b'],
  ['loop holds 3,000 gal', 'data', 'water_gal: 1500', 'water_gal: 3000', 'b'],
  ['no sea pump needed', 'sv', 'if (!(gpm > 0 && sea > 0)) return 0;', 'if (!(gpm > 0)) return 0; sea = sea || W.sea_gpm;', 'b'],
  ['isolation shuts nothing', 'sv', 'dr.isolate || w.shut[v] ? 0 : air', 'w.shut[v] ? 0 : air', 'b'],
  ['pump clock 30 min at full', 'data', 'full_s: 900', 'full_s: 1800', 'b'],
  ['pump clock 15 min at half', 'data', 'half_s: 1800', 'half_s: 900', 'b'],
  ['pump clock never goes back', 'sv', 'Math.max(0, c - h / P.full_s)', 'c', 'b'],
  ['a cooler takes any heat', 'sv', 'Math.min(heatOf(id, dr.heat_kW, st), Math.max(0, g * KGS * W.cp * (W.boil_c - w.cold_c)))', 'heatOf(id, dr.heat_kW, st)', 'b'],
  ['empty tank, pumps run on', 'sv', 'if (w.tank_in <= 0) w.starved = true;', 'if (false) w.starved = true;', 'b'],
  ['compressors need no cooling', 'data', 'uncooled_s: 600', 'uncooled_s: 6e9', 'a'],
  ['compressors fail in 5 min', 'data', 'uncooled_s: 600', 'uncooled_s: 300', 'a'],
  ['NI-8V does nothing', 'sv', "st.air.ni8 = pos === 'open'; return '';", "return '';", 'b'],
  ["ship's compressors on the cooling loop", 'sv', "saltWater(st), h", "cooled(st, 'air'), h", 'b'],
  ['makeup needs no pump', 'sv', "var mk = !fed || w.makeup", 'var mk = w.makeup', 'b'],
  ['no float valve', 'data', 'makeup_gpm: 20', 'makeup_gpm: 0', 'b'],
  ['hand compressor loads at 85', 'data', 'ctl_hand: [90, 100]', 'ctl_hand: [85, 100]', 'b'],
  ['spare starts at 92', 'data', 'ctl_auto: [80, 100]', 'ctl_auto: [92, 100]', 'b'],
  ['spare starts at 60', 'data', 'ctl_auto: [80, 100]', 'ctl_auto: [60, 100]', 'b'],
  ['compressors 40 cfm', 'data', 'ctl_cfm: 80', 'ctl_cfm: 40', 'b'],
  ['valves shut at 60 psig', 'data', 'valve_free_psig: 20, valve_gone_psig: 10', 'valve_free_psig: 39, valve_gone_psig: 30', 'b'],
  ['every valve fails shut', 'sv', 'return D.AIR_VALVES.open.indexOf(tag) >= 0 ?', 'return false ?', 'b'],
  ['pump return valves stay open without air', 'sv', 'w.shut[v] ? 0 : air;', 'w.shut[v] ? 0 : 1;', 'b'],
  ['gauges read on without air', 'sv', 'function gaugeAir(st) { return', 'function gaugeAir(st) { return 1 ||', 'a'],
  ['NI-9V cures a header leak', 'sv', "+ hdr * sup / ref : 0;", ': 0;', 'b'],
  ['NI-9V does nothing', 'sv', "st.air.ni9 = pos === 'open'; return '';", "return '';", 'b'],
  ['a start takes twice the air', 'data', 'start_to_psig: 150', 'start_to_psig: 50', 'b'],
  ['diesels need no air', 'sv', 'e.start_air = a.start >= D.GENERATORS.dg.least_start_psig;', '', 'b'],
  ['diesels need no control power', 'el', "!ctl ? 'no control power' : ''", "''", 'b'],
  ['air loss trips the primary pumps', 'sv', '    airTick(st, dr, H);', "    if (st.air.gauges_gone || (st.air.header < 5 && st.t > 1)) D.MOTORS && ['PS-P1', 'PS-P2'].forEach(function (p) { st.el.sw[p] = 'off'; });\n    airTick(st, dr, H);", 'b'],
  ['steps of the caller, not the grid', 'sv', 'while (st.due > H - 1e-7) { tick(st, dr); st.due -= H; }', 'H = dt; tick(st, dr); st.due = 0;', 'b'],
  ['time kept outside the state', 'sv', 'dr = dr || {}; st.due += dt;', 'dr = dr || {}; st.due += dt; Object.defineProperty(st.air, "loaded", { enumerable: false, writable: true, value: st.air.loaded || {} });', 'b'],
  ['a load not in the books', 'el', "P[l[0]] = l[2] * f; took += P[l[0]];", "P[l[0]] = l[2] * f; took += l[0] === 'hotel_1' ? 0 : P[l[0]];", 'a'],
  ['heat lost on the way', 'sv', 'x = w.hot_c + qin * h / HALF,', 'x = w.hot_c + 0.99 * qin * h / HALF,', 'b'],
  ['air made from nothing', 'sv', 'a.ctl = Math.max(0, (p0 + k * (made', 'a.ctl = Math.max(0, (p0 * 1.00001 + k * (made', 'b'],
  ['air lost from the ship\'s bottles', 'sv', 'a.ship -= (use + tie) * m * ATM / A.ship_ft3;', 'a.ship -= (1.1 * use + tie) * m * ATM / A.ship_ft3;', 'b'],
  ['tank water from nothing', 'sv', 't0 + (mk - lk) * h / 60 * inch);', 't0 + (1.1 * mk - lk) * h / 60 * inch);', 'b']
  ,
  /* second part: run against the second part of the checks */
  ['a standing trip hides the next', 'el', "g.rev_s = 0; raise('tg_trip'); }", "g.rev_s = 0; } signal('trip', 'tg_trip', !!(st.tg[0].tripped || st.tg[1].tripped));", 2],
  ['a set\'s second trip is no news', 'el', "g.rev_s = 0; raise('tg_trip'); }", "g.rev_s = 0; if (!g.had) raise('tg_trip'); g.had = true; }", 2],
  ['one overcurrent hides the other', 'el', "signal(OTG[k], 'tg_overcurrent',", "signal('oc', 'tg_overcurrent', (k ? st.tg[0].over_s > R.over_s - EPS : false) ||", 2],
  ['a scram standing at the start is new', 'el', 'was: { scram: !!o.scram }', 'was: {}', 2],
  ['a standing scram hides a trip', 'el', "function raise(kind) {", "function raise(kind) { if (st.was.scram && dr.scram) return;", 2],
  ['small auxiliaries come back by themselves', 'data', "machinery_1: { board: 'S1', kW: 119.2, restart: false }, machinery_2: { board: 'S2', kW: 119.2, restart: false }", "machinery_1: { board: 'S1', kW: 119.2 }, machinery_2: { board: 'S2', kW: 119.2 }", 2],
  ['order for the auxiliaries ignored', 'el', "delete st.out[id]; return '';", "return '';", 2],
  ['lighting 100 kW more', 'data', "light_fwd: { board: 'LF', kW: 69.5 }", "light_fwd: { board: 'LF', kW: 209.5 }", 2],
  ['heaters gone from board A1', 'data', "4: { board: 'A1', kW: 56 }", "4: { board: 'A1', kW: 0 }", 2],
  ['salt water pumps on boards A', 'data', "'SW-1': { board: 'S1', hp: 25 }, 'SW-2': { board: 'S2', hp: 25 }", "'SW-1': { board: 'A1', hp: 25 }, 'SW-2': { board: 'A2', hp: 25 }", 2],
  ['salt water needs SW-1', 'sv', "|| E.motor(st.el, 'SW-2').running; }", '; }', 2],
  ['no flag for the pumps', 'sv', "dry[id] = !cooled(st, id);", 'dry[id] = false;', 2],
  ['speed guessed from the switch', 'el', "st.pos[id] === 'half' ? 0.5", "(st.pos[id] === 'half' || st.sw[id] === 'auto') ? 0.5", 2],
  ['undervoltage is no signal', 'data', 'undervoltage: true }', 'undervoltage: false }', 2],
  ['section 2 undervoltage unheard', 'el', "if (st.under_s[k] > R.under_s - EPS) raise", "if (!k && st.under_s[k] > R.under_s - EPS) raise", 2],
  ['section 1 undervoltage unheard', 'el', "if (st.under_s[k] > R.under_s - EPS) raise", "if (k && st.under_s[k] > R.under_s - EPS) raise", 2],
  ['undervoltage relay at 200 V', 'data', 'under_V: 380', 'under_V: 200', 2],
  ['undervoltage relay at 420 V', 'data', 'under_V: 380', 'under_V: 420', 2],
  ['starters hold to 50 V', 'data', 'contactor_out: 292', 'contactor_out: 50', 2],
  ['starters let go at 330 V', 'data', 'contactor_out: 292', 'contactor_out: 330', 2],
  ['diesel never trips on overload', 'el', "if (g.over > R.trip_sum) { g.tripped = 'overload'; g.over = 0; }\n      if (g.tripped || (g.on", "if (g.tripped || (g.on", 2],
  ['emergency diesel never trips', 'el', "if (g.over > R.trip_sum) { g.tripped = 'overload'; g.over = 0; }\n    if (g.tripped || st.faults.edg)", "if (g.tripped || st.faults.edg)", 2],
  ['shore breaker never trips', 'el', 'if (g.over > R.trip_sum) g.closed = false;', '', 2],
  ['diesel gives 300 %', 'data', 'dg: { kW: 750, most: 1.30', 'dg: { kW: 750, most: 3.00', 2],
  ['emergency diesel gives 300 %', 'data', 'edg: { kW: 300, most: 1.30', 'edg: { kW: 300, most: 3.00', 2],
  ['reset does nothing', 'el', "else if (pos === 'reset') { g.tripped = ''; g.over = 0; }", "else if (pos === 'reset') { }", 2],
  ['steam pressure does not limit a set', 'el', 'Math.min(G.tg.most, G.tg.overload * (Pg + C.atm_psi) / (G.tg.full_psig + C.atm_psi))', 'G.tg.most', 2],
  ['run-up in 1 s', 'data', 'runup_s: 120', 'runup_s: 1', 2],
  ['C1 and C2 not crossed', 'data', "C1: { feed: [2, 1], auto: true }, C2: { feed: [1, 2], auto: true }", "C1: { feed: [1, 2], auto: true }, C2: { feed: [2, 1], auto: true }", 2],
  ['C1 and C2 do not transfer', 'data', "C1: { feed: [2, 1], auto: true }, C2: { feed: [1, 2], auto: true }", "C1: { feed: [2, 1], auto: false }, C2: { feed: [1, 2], auto: false }", 2],
  ['final bus leaves at 90 V', 'data', 'final_down_V: 98', 'final_down_V: 90', 2],
  ['final bus comes back at 100 V', 'data', 'final_up_V: 114', 'final_up_V: 100', 2],
  ['heater banks 1 and 2 swapped', 'data', "1: { board: 'D2', kW: 16.7 }, 2: { board: 'D1', kW: 16.7 }", "1: { board: 'D1', kW: 16.7 }, 2: { board: 'D2', kW: 16.7 }", 2],
  ['undervoltage relays see the truth', 'el', "sense(st, UNDER[k], st.V[k])", 'st.V[k]', 2],
  ['set overload relays see the truth', 'el', "sense(st, OTG[k], amps(g.kW / G.tg.kW, st.V[k])) || 0", 'amps(g.kW / G.tg.kW, st.V[k])', 2],
  ['diesel overload relays see the truth', 'el', "sense(st, ODG[n], amps(x.kW / G.dg.kW, st.take_home === n + 1 ? V.bus : st.V[n])) || 0", "amps(x.kW / G.dg.kW, st.take_home === n + 1 ? V.bus : st.V[n])", 2],
  ['emergency diesel relay sees the truth', 'el', "sense(st, 'over_edg', amps(g.kW / G.edg.kW, st.V_em)) || 0", 'amps(g.kW / G.edg.kW, st.V_em)', 2],
  ['shore relay sees the truth', 'el', "sense(st, 'over_shore', amps(g.kW / G.shore.kW, st.V[0])) || 0", 'amps(g.kW / G.shore.kW, st.V[0])', 2],
  ['reverse power relays see the truth', 'el', "sense(st, REV[n], (x.max_kW <= 0 ? -G.tg.motoring_kW : x.kW) / G.tg.kW) < 0", 'x.max_kW <= 0', 2],
  ['transfer switches see the truth', 'el', 'sense(st, MOVES[n][0], volts(f[0]))', 'volts(f[0])', 2],
  ['other feed seen in truth', 'el', 'sense(st, MOVES[n][1], volts(f[1]))', 'volts(f[1])', 2],
  ['a dead transfer sensor reads no volts', 'el', 'if (v0 === undefined || v1 === undefined) return;', '', 2],
  ['emergency board sees the truth', 'el', 'return sense(st, EMS[n], v); })', 'return v; })', 2],
  ['emergency diesel start sees the truth', 'el', "sense(st, EDGV[0], st.V[0]) < R.under_V && sense(st, EDGV[1], st.V[1]) < R.under_V", 'st.V[0] < R.under_V && st.V[1] < R.under_V', 2],
  ['one low sensor starts the emergency diesel', 'el', "sense(st, EDGV[0], st.V[0]) < R.under_V && sense", 'sense(st, EDGV[0], st.V[0]) < R.under_V || sense', 2],
  ['a stuck closing relay is first read when wanted', 'el', 'var dead = sense(st, DEADV[k], st.V[k]);', 'var dead = g.want && g.run_s > G.dg.dead_bus_s - 0.2 ? sense(st, DEADV[k], st.V[k]) : 450;', 2],
  ['a dead closing relay closes', 'el', "if (dead === undefined) continue; ", '', 2],
  ['any dead sensor blinds the emergency board', 'el', 'see[e.at] === undefined) return;', 'see.indexOf(undefined) >= 0) return;', 2],
  ['closing relay sees the truth', 'el', 'var dead = sense(st, DEADV[k], st.V[k]);', 'var dead = st.V[k];', 2],
  ['air switches see the truth', 'sv', "p = E.sense(st.el, 'switch_' + id, p);", '', 2],
  ['no relief on control air', 'data', 'ctl_relief_psig: 120', 'ctl_relief_psig: 1200', 2],
  ["no relief on ship's air", 'data', 'ship_relief_psig: 275', 'ship_relief_psig: 1200', 2],
  ['CW-29V sees the truth', 'sv', "kv = !el.sensors['CW-29V'] ?", 'kv = true ?', 2],
  ['any sensor name taken', 'el', "if (!s) return 'unknown sensor';", "s = s || [0, 1];", 2],
  ['order tg stop ignored', 'el', "else { g.on = false; g.closed = false; }\n        return '';\n      case 'tg_breaker_1'", "\n        return '';\n      case 'tg_breaker_1'", 2],
  ['order tg breaker open ignored', 'el', "if (pos !== 'close') { g.closed = false; return ''; }", "if (pos !== 'close') return '';", 2],
  ['order dg manual ignored', 'el', "else if (pos === 'manual') { g.mode = 'manual'; g.call = false; }", "else if (pos === 'manual') { }", 2],
  ['order dg close ignored', 'el', "return 'on the take-home motor'; g.want = true; }", "return 'on the take-home motor'; }", 2],
  ['order dg open ignored', 'el', "else if (pos === 'open') { g.want = g.closed = false; }", "else if (pos === 'open') { }", 2],
  ['order edg stop ignored', 'el', "else if (pos === 'stop') { g.mode = 'manual'; g.on = g.closed = false; g.run_s = 0; }", "else if (pos === 'stop') { }", 2],
  ['order tie ignored', 'el', "if (pos === 'open') { st.tie.closed = false; return ''; }", "if (pos === 'open') return '';", 2],
  ['order acdc ignored', 'el', "st.acdc[k] = pos === 'on'; return '';", "return '';", 2],
  ['order board ignored', 'el', "g.auto = false; g.at = pos === 'alternate' ? 1 : 0; return '';", "return '';", 2],
  ['order heater ignored', 'el', "st.heaters[id.slice(7)] = Math.max(0, Math.min(1, +pos || 0)); return '';", "return '';", 2],
  ['order CW-29V ignored', 'sv', "st.cw.valve = pos === 'auto' ? pos : +pos; return '';", "return '';", 2],
  ['order cw_makeup ignored', 'sv', "st.cw.makeup = pos; return '';", "return '';", 2],
  ['orders for return valves ignored', 'sv', "st.cw.shut[id] = pos === 'close'; return '';", "return '';", 2],
  ['CW-208V and 209V swapped', 'data', "inside: 'CW-208V' }", "inside: 'CW-209V' }", 2],
  ['order shore power off ignored', 'el', "if (pos !== 'on') { st.shore.closed = false; return ''; }", "if (pos !== 'on') return '';", 2],
  ['a motor switch does nothing', 'el', "if (pos === 'full' && !speeds(id).full) return 'position';", "if (id === 'DK-P3') return '';", 2],
  ['order shed ignored', 'el', "if (pos === 'shed') { st.shed = true; return ''; }", "if (pos === 'shed') return '';", 2],
  ['restore taken with a section dead', 'el', "if (st.under_s[0] > 0 || st.under_s[1] > 0 || st.V[0] < R.under_V || st.V[1] < R.under_V) return", 'if (false) return', 2],
  ['take-home motor starts with its diesel', 'el', "if (st.take_home === k + 1) st.take_home = 0; }\n        else if (pos === 'reset')", "}\n        else if (pos === 'reset')", 2],
  ['order dcac ignored', 'el', "st.dcac[k] = pos === 'on'; return '';", "return '';", 2]
];

console.log('\nNS Savannah electric plant, cooling water and air, spec 5.9, 5.10, couplings 11 and 12\n');
var t0 = Date.now(), rec = suite(load(SRC), true), failed = rec.filter(function (r) { return !r.ok; }).length;
var blind = 0, seen = {};
if (failed) console.log('\n  Faults not run: a red check would count as catching every one of them.');
else {
  console.log('\nFaults, and the checks each turns red');
  var todo = MUT.select(FAULTS);
  todo.forEach(function (m) {
    var src = Object.assign({}, SRC), parts = src[m[1]].split(m[2]), red;
    if (parts.length !== 2) { blind++; console.log('  ERROR  text found ' + (parts.length - 1) + ' times: ' + m[0]); return; }
    src[m[1]] = parts.join(m[3]);
    try { red = suite(load(src), false, m[4]).filter(function (r) { return !r.ok; }).map(function (r) { return r.id; }); }
    catch (e) { red = []; console.log('  threw: ' + e.message); }
    red.forEach(function (id) { seen[id] = 1; });
    if (!red.length) blind++;
    console.log('  ' + (red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(46) + red.join(' '));
  });
  var never = todo.length === FAULTS.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
  if (never.length) console.log('  NEVER RED: ' + never.join(' '));
  blind += never.length;
  console.log('  ' + todo.length + ' faults, ' + blind + ' blind');
}
console.log('\n' + rec.length + ' checks, ' + failed + ' failed  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exit(failed || blind ? 1 : 0);
