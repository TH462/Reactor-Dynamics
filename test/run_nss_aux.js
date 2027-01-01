/* run_nss_aux.js: gate for the NS Savannah's reactor auxiliaries (engines/nss/nss_aux.js), engine step 2.
 *
 * LIMITS were written before the module was run for the first time. They come from the ship's papers and the spec, retyped here, never
 * read from the engine's data. Where a paper says "about" the width is an [estimate], marked est. FIT: the number was used to build
 * the engine, so the check proves only that it is built right. A DECLARED MISS is pinned with its cause and goes red if it moves.
 * After the clean run every fault in FAULTS is put into the source in turn. Each must turn a check red, and every check must be
 * turned red by some fault. A fault replays only the groups named with it.
 *
 * THE PRIMARY HERE IS A STAND-IN, class Prim: one lump of water (1,270 ft3 of loops and vessel) at a pressure and temperature the
 * test sets, or that a heat balance moves on K's 200,000 Btu/F; what does not fit goes into a 54 in pressurizer at the same density.
 * No flashing, no pressure answer, no feedback. Group S runs on the real nss_services.js instead of a lineup given by hand.
 * Sources: EOP 1, 4, 5, 6, 7; POS PP-21, DK-48, SP-28, CRD-86; SOP 1101; FSR, RST, SA1, ST as in nss_data_aux.js.
 *
 * Run: node test/run_nss_aux.js        (--no-mutations to skip the faults: forced non-zero, never a baseline)
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
require(path.join(ENG, 'pwr2', 'pwr2_water.js')); require(path.join(ENG, 'pwr2', 'pwr2_vtable.js'));
['nss_data_services.js', 'nss_electric.js', 'nss_services.js'].forEach(function (f) { require(path.join(ENG, 'nss', f)); });
var W = globalThis.RD.pwr2.water, SV = globalThis.RD.nss.services;
var SRC = {};
[['data', 'nss_data_aux.js'], ['aux', 'nss_aux.js']].forEach(function (f) { SRC[f[0]] = fs.readFileSync(path.join(ENG, 'nss', f[1]), 'utf8').replace(/\r\n/g, '\n'); });
function load(src) {
  var rt = { RD: { pwr2: globalThis.RD.pwr2 } }, tail = "(typeof globalThis !== 'undefined' ? globalThis : this)";
  ['data', 'aux'].forEach(function (k) { new Function('ROOT', src[k].split(tail).join('(ROOT)'))(rt); });
  return rt.RD.nss.aux;
}
var F = function (c) { return c * 1.8 + 32; }, C = function (f) { return (f - 32) / 1.8; }, PSI = 6.894757e-3, PSIG = function (p) { return p / PSI - 14.696; }, MPA = function (g) { return (g + 14.696) * PSI; };
var GPM = 6.30902e-5 * 992, GAL = 3.785412e-3 * 992, IN = 0.0254, FT3 = 0.028316847, BTUHR = 1.055056 / 3600, LB = 0.45359237;
var HOT = W.h_l(C(520.3), MPA(1735)), RUN = { running: true, speed: 1, sw: 'on' }, HALF = { running: true, speed: 0.5, sw: 'half' }, AUTO = { running: false, speed: 0, sw: 'auto' }, OFF = { running: false, speed: 0, sw: 'off' };
function lineup(x) { return Object.assign({ 'SL-P4': RUN, 'SL-P5': AUTO, 'SL-P1': HALF, 'SL-P2': HALF, 'SL-P3': AUTO, 'RH-1': RUN, 'RH-2': AUTO, 'RH-3': OFF, 'A-105-1': RUN, 'DK-P1': AUTO, 'DK-P2': AUTO, 'DK-P3': OFF }, x); }
/* cooling water as the design sheet has it: 95 F (FSR p 129) */
var CW = { letdown_cw: { flow_kgs: 94 * GPM, in_c: 35 }, seal_cw: { flow_kgs: 100 * GPM, in_c: 35 } };

/* the stand-in primary */
var LOOPS = 1270 * FT3, PZR = Math.PI / 4 * Math.pow(54 * IN, 2);
function Prim(tF, psig, level) { this.T = C(tF); this.P = MPA(psig === undefined ? 1735 : psig); this.L0 = level === undefined ? 27 : level; this.M = (LOOPS + 62 * FT3 + (this.L0 - 27) * IN * PZR) * W.rho_l(this.T, this.P); }
Prim.prototype.level = function () { return 27 + (this.M / W.rho_l(this.T, this.P) - LOOPS - 62 * FT3) / PZR / IN; };
Prim.prototype.take = function (r, dt, leak) { this.M += (r.net_kgs - (leak || 0)) * dt; };

function suite(A, say, groups) {
  var rec = [];
  function f(v) { return typeof v !== 'number' ? String(v) : Math.abs(v) >= 100 ? v.toFixed(1) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(1) : v.toFixed(3); }
  function ck(id, text, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + text + ': ' + val); }
  function near(id, text, v, want, tol, unit) { ck(id, text, Math.abs(v - want) <= tol, f(v) + ' (' + +want.toFixed(3) + ' +-' + tol + ' ' + unit + ')'); }
  function within(id, text, v, lo, hi, unit) { ck(id, text, v >= lo && v <= hi, f(v) + ' (' + lo + ' to ' + hi + ' ' + unit + ')'); }
  function miss(id, text, v, limit, declared, tol, unit) { ck(id, 'DECLARED MISS, limit ' + limit + ': ' + text, Math.abs(v - declared) <= tol, f(v) + ' (declared ' + declared + ' +-' + tol + ' ' + unit + ')'); }
  function note(t) { if (say) console.log('  report     ' + t); }
  function on(g) { return !groups || groups.indexOf(g) >= 0; }
  function drv(x) { return Object.assign({ P_mpa: MPA(1735), hot_h: HOT, motors: lineup() }, CW, x); }
  function ride(st, d, secs, dt, each) { var r, i, n = Math.round(secs / dt); for (i = 0; i < n; i++) { r = A.step(st, dt, d); if (each && each(r, (i + 1) * dt) === false) break; } return r; }
  /* SL-9V stands on auto in the ship (POS PP-21); its controller comes in step 3, so here the test trims it every 10 s */
  function trim(s, d, t) { if (Math.round(t * 2) % 20 === 0) A.setFor(s, d, { seal_dp_psi: 60 }); }
  function mk(d, o) { return A.create(Object.assign({ P_mpa: d.P_mpa, hot_h: d.hot_h, drivers: d }, o)); }
  var d, s, r, i, x, y, p;

  if (on('A')) {
    if (say) console.log('\nA  letdown and purification');
    d = drv(); s = mk(d); r = ride(s, d, 120, 0.5);
    near('A1', 'letdown set to 20 gpm by hand (FIT)', r.letdown.flow_kgs / GPM, 20, 0.2, 'gpm');
    near('A2', 'after the coolers, CW-39V set by hand (FIT)', F(r.letdown.temp_c), 110, 1, 'F');
    near('A3', 'pressure ahead of the beds, "about 50 psig" FSR p 111 (FIT, est)', PSIG(r.letdown.pressure_mpa), 50, 5, 'psig');
    /* CAUSE: arithmetic. 20 gpm of cold water, 2,760 Btu/s from 520 to 110 F, is 1.26 MW; from the 508 F of a plant without load 1.22, the spec's number */
    miss('A4', 'heat taken from the primary at 20 gpm, spec 5.10', r.letdown.cooler_kW / 1000, '1.2 +-0.05 MW', 1.262, 0.005, 'MW');
    ck('A5', 'what leaves the cooler goes to the cooling water', Math.abs(r.heat_kW.letdown - r.letdown.cooler_kW) < 5, f(r.heat_kW.letdown) + ' and ' + f(r.letdown.cooler_kW) + ' kW');
    /* 45 gpm ceiling: two valves, two beds, two filters, cooling wide open */
    var two = { 'PP-11V': 1, 'PP-30V': 1 }, boils = 0;
    for (x = 34; x <= 60 && !boils; x += 1) { s = mk(d, { want: two, letdown_gpm: x }); s.pos['CW-39V'] = s.want['CW-39V'] = 1; r = ride(s, d, 60, 0.5); if (r.letdown.boiling) boils = x; if (x === 44) y = r; }
    near('A6', 'cooling water boils above, 520 F, RST p 30 (FIT, est)', boils, 45, 2, 'gpm');
    within('A7', 'at 44 gpm the cooler still gives under 130 F, POS PP-21 (FIT)', F(y ? y.letdown.temp_c : 200), 95, 131, 'F');
    d = drv({ P_mpa: MPA(1000), hot_h: W.h_l(C(350), MPA(1000)) }); s = mk(d, { want: two, letdown_gpm: 60 }); s.pos['CW-39V'] = s.want['CW-39V'] = 1; r = ride(s, d, 60, 0.5);
    ck('A8', '60 gpm at 350 F goes without boiling, RST p 30', Math.abs(r.letdown.flow_kgs / GPM - 60) < 1 && !r.letdown.boiling, f(r.letdown.flow_kgs / GPM) + ' gpm, boiling ' + r.letdown.boiling);
    d = drv({ P_mpa: MPA(125), hot_h: W.h_l(C(150), MPA(125)) }); s = mk(d, { want: two, letdown_gpm: 0 }); A.order(s, 'PP-6V', 'open'); r = ride(s, d, 60, 0.5); x = r.letdown.flow_kgs / GPM;
    A.order(s, 'PP-6V', 'close'); A.order(s, 'PP-7V', 'open'); r = ride(s, d, 60, 0.5); y = r.letdown.flow_kgs / GPM;
    ck('A9', 'at 125 psig PP-6V can pass 60 gpm (SOP 1101 II), PP-7V alone cannot (FSR p 111)', x >= 60 && y > 1 && y < 30, f(x) + ' and ' + f(y) + ' gpm');
    /* cooling water lost with letdown on: EOP 5 has this alarm among the later ones */
    d = drv(); s = mk(d); ride(s, d, 60, 0.5); d.letdown_cw = { flow_kgs: 0, in_c: 35 }; x = 0; ride(s, d, 1200, 0.5, function (r, t) { if (F(r.letdown.temp_c) > 130) { x = t; return false; } });
    within('A10', 'cooling water lost: letdown over 130 F after, "later" in EOP 5 (est)', x, 10, 900, 's');
    d = drv(); s = mk(d); A.order(s, 'PP-12V', 'close'); r = ride(s, d, 60, 0.5);
    within('A11', 'no bed in line: PR-4V lifts at 150 psig into the condensing tank', PSIG(r.letdown.pressure_mpa), 150, 165, 'psig'); x = r.letdown.to_quench_kgs / GPM;
    ck('A12', 'and takes the letdown', x > 15, f(x) + ' gpm');
    d = drv(); s = mk(d, { letdown_gpm: 30 }); r = ride(s, d, 30, 0.5); x = r.letdown.filter_dp_mpa / PSI; A.fault(s, 'filter_plugged', 2.5); r = ride(s, d, 30, 0.5); y = r.letdown.filter_dp_mpa / PSI;
    ck('A13', 'one filter at 30 gpm under 25 psi (POS PP-21), plugged over it (window 28)', x < 25 && y > 25, f(x) + ', ' + f(y) + ' psi');
    /* the makeup pump, letdown off */
    d = drv(); s = mk(d, { want: two, letdown_gpm: 0 }); A.order(s, 'PP-43V', 'close'); A.order(s, 'makeup_pump', 'start'); x = s.waste['PD-T2'].M; y = 0; r = ride(s, d, 60, 0.5, function (r) { y += r.makeup.waste_pump_kgs * 0.5; });
    near('A14', 'makeup pump PD-P2 with no letdown, RST p 30 (FIT, est; line-up not said)', r.makeup.waste_pump_kgs / GPM, 41, 4, 'gpm');
    ck('A15', 'and tank PD-T2 loses what the line gains', Math.abs(x - s.waste['PD-T2'].M - y) < 1e-6 && y > 100, f((x - s.waste['PD-T2'].M) / GAL) + ' gal');
    s = mk(d, { letdown_gpm: 0 }); A.order(s, 'makeup_pump', 'start'); r = ride(s, d, 60, 0.5); note('with one bed and one filter in line it gives ' + f(r.makeup.waste_pump_kgs / GPM) + ' gpm at ' + f(PSIG(r.letdown.pressure_mpa)) + ' psig');
  }

  if (on('B')) {
    if (say) console.log('\nB  buffer seals');
    d = drv(); s = mk(d); r = ride(s, d, 600, 0.5); var calm = r;
    near('B1', 'seal pressure over the primary, SL-9V set by hand (FIT)', r.seals.dp_mpa / PSI, 60, 1, 'psi');
    ck('B2', 'seal water in and back, "about 10 gpm" each, FSR p 115 (FIT, est 1)', Math.abs(r.seals.in_kgs / GPM - 10) <= 1 && Math.abs(r.seals.back_kgs / GPM - 10) <= 1, f(r.seals.in_kgs / GPM) + ' and ' + f(r.seals.back_kgs / GPM));
    near('B3', 'makeup that balances 20 gpm of letdown, FSR p 115 (est)', r.makeup.main_kgs / GPM, 10, 1, 'gpm');
    ck('B4', 'nothing gained or lost by the primary then', Math.abs(r.net_kgs / GPM) < 0.05, f(r.net_kgs / GPM) + ' gpm');
    ck('B5', 'seal water under 120 F and surge tank under 140 F, POS PP-21', F(r.seals.after_cooler_c) < 120 && F(r.surge_tank.temp_c) < 140, f(F(r.seals.after_cooler_c)) + ', ' + f(F(r.surge_tank.temp_c)) + ' F');
    near('B6', 'surge tank holds its level in balance', (r.surge_tank.level_m / IN), 47, 0.5, 'in');
    within('B7', 'charge pump load, share of nameplate', r.load['SL-P1'], 0.6, 1.0, '');
    /* seal water lost */
    var stopped = drv({ motors: lineup({ 'SL-P1': OFF, 'SL-P2': OFF, 'SL-P3': OFF }) }); x = 0; y = 0;
    r = ride(s, stopped, 60, 0.1, function (r, t) { if (!x && r.valves['SL-8V'] === 0) x = t; y += r.seals.from_vessel_kgs * 0.1; });
    within('B8', 'charge pumps stopped: SL-8V shuts by itself within', x, 0.1, 15, 's (est)');
    ck('B9', 'so the primary does not leak out', r.seals.from_vessel_kgs === 0 && y < 10, f(y) + ' kg lost while it shut');
    ck('B10', 'the operator\'s order for SL-8V still says open', s.want['SL-8V'] === 1 && r.seals.return_tripped, s.want['SL-8V']);
    r = ride(s, stopped, 540, 0.5); r = ride(s, d, 20, 0.5);
    near('B11', 'seal water back after 10 min: rods wait 15 min plus the time off, POS PP-21', r.seals.rod_wait_s / 60, 25, 0.6, 'min');
    A.order(s, 'SL-8V', 'open'); r = ride(s, d, 30, 0.5); ck('B12', 'SL-8V opens again by hand', r.valves['SL-8V'] === 1 && r.seals.back_kgs / GPM > 9, f(r.seals.back_kgs / GPM) + ' gpm');
    s = mk(d); ride(s, d, 5, 0.5); A.fault(s, 'SL-8V', true); r = ride(s, stopped, 60, 0.5); x = r.seals.from_vessel_kgs / GPM; stopped.rods_out = 0; r = ride(s, stopped, 5, 0.5);
    ck('B13', 'SL-8V stuck open: the primary comes out past the seals, and stops with all rods in (record 26.5)', x > 5 && r.seals.from_vessel_kgs === 0, f(x) + ' gpm, then ' + f(r.seals.from_vessel_kgs));
    s = mk(d); A.fault(s, 'drive_break', 100); r = ride(s, drv({ motors: stopped.motors }), 5, 0.5);
    within('B14', 'line broken at the drives, "something less than 10 gpm per seal", EOP 6 D (FIT)', r.seals.from_vessel_kgs / GPM / 21, 5, 10, 'gpm');
    s = mk(d); A.fault(s, 'seals_worn', true); A.setFor(s, d, { seal_dp_psi: 60, makeup_gpm: 4 }); r = ride(s, d, 60, 0.5); A.setFor(s, d, {});
    within('B15', 'worn seals at 60 psi let in at most 16 gpm, SA1 p 241', r.seals.in_kgs / GPM * Math.pow(60 / (r.seals.dp_mpa / PSI), 0.8), 14, 16, 'gpm');
    /* a way out is shut: volume pumps */
    s = mk(d); ride(s, d, 5, 0.5); A.order(s, 'SL-9V', 'close'); A.order(s, 'SL-121V', 'close'); A.order(s, 'SL-8V', 'close'); x = ride(s, d, 20, 0.5).calls['SL-P3']; r = ride(s, drv({ motors: lineup({ 'SL-P3': HALF }) }), 60, 0.5);
    within('B16', 'no way out but the reactor: three pumps lift the reliefs, set 2,250 psig, FSR p 114', PSIG(r.seals.header_mpa), 2250, 2300, 'psig');
    ck('B17', 'more seal water goes into the reactor, the rest round', r.seals.in_kgs / GPM > 20 && Math.abs(r.seals.in_kgs + r.seals.relief_kgs - 105 * GPM) < 0.05, f(r.seals.in_kgs / GPM) + ' in, ' + f(r.seals.relief_kgs / GPM) + ' round');
    ck('B18', 'the shut spill valve called the spare charge pump, RST p 33', x === true && !calm.calls['SL-P3'], x);
    /* boosters */
    s = mk(d); ride(s, d, 5, 0.5); x = drv({ motors: lineup({ 'SL-P4': OFF }) }); r = ride(s, x, 5, 0.5);
    ck('B19', 'booster lost: the spare is called at 50 psig (RST p 32), and two charge pumps run on without (RST p 33)', r.calls['SL-P5'] === true && !calm.calls['SL-P5'] && Math.abs(r.seals.dp_mpa / PSI - 60) < 3, f(PSIG(r.seals.booster_mpa)) + ' psig, dp ' + f(r.seals.dp_mpa / PSI));
    s = mk(d); ride(s, d, 5, 0.5); s.tank.gas *= 14.7 / 44.7; r = ride(s, x, 5, 0.5); y = s.now.charge / GPM; r = ride(s, drv({ motors: lineup({ 'SL-P4': OFF, 'SL-P2': OFF }) }), 5, 0.5);
    ck('B20', 'no tank pressure, no booster: one pump at half speed is all that runs well, RST p 33 (FIT)', Math.abs(s.now.charge / GPM - 35) < 1 && y < 40, f(s.now.charge / GPM) + ' of 35, ' + f(y) + ' of 70 gpm');
    s = mk(d); A.order(s, 'SL-113V', 'open'); [2, 3, 4].forEach(function (k) { A.order(s, 'flush_' + k, 1); }); ride(s, d, 30, 0.5); A.setFor(s, d, { seal_dp_psi: 60 }); r = ride(s, d, 60, 0.5);
    ck('B21', 'pump flush 0.5 to 2 gpm each, POS PP-21: one on the port loop, two on the starboard (FIT)', Math.abs(r.makeup.flush_kgs[0] / GPM - 2) < 0.3 && Math.abs(r.makeup.flush_kgs[1] / GPM - 4) < 0.6, f(r.makeup.flush_kgs[0] / GPM) + ', ' + f(r.makeup.flush_kgs[1] / GPM));
    /* port loop shut and higher than the header: SL-121V stops, SL-6V still works (spec 4.6) */
    s = mk(d); A.order(s, 'SL-6V', 0.2); r = ride(s, drv({ P_port_mpa: MPA(1900) }), 60, 0.5);
    ck('B22', 'port loop above the header: no makeup by SL-121V, still by SL-6V', r.makeup.main_kgs === 0 && r.makeup.alt_kgs > 0.3 && r.flows.some(function (x) { return x.node === 'stbd_cold_reactor'; }), f(r.makeup.alt_kgs / GPM) + ' gpm');
    ck('B23', 'SL-121V goes into the port loop, letdown out of the port hot leg (record 43.1, 21.2)', calm.flows.some(function (x) { return x.node === 'port_outlet_head' && x.what === 'makeup' && x.h > 100; }) && calm.flows.some(function (x) { return x.node === 'port_hot_reactor' && x.mdot < 0; }), calm.flows.map(function (x) { return x.node; }).join(' '));
  }

  if (on('C')) {
    if (say) console.log('\nC  the level between them (coupling 10), isolation, air');
    /* EOP 7: a false isolation. Average temperature held, as power does. The man shuts makeup at once */
    d = drv(); s = mk(d); p = new Prim(508); ride(s, d, 30, 0.5); A.fault(s, 'false_isolation', true); A.order(s, 'SL-121V', 'close'); x = 0;
    r = ride(s, d, 1500, 0.5, function (r, t) { p.take(r, 0.5); trim(s, d, t); if (p.level() - 27 >= 15) { x = t / 60; return false; } });
    /* CAUSE: the two papers do not fit each other. The 10 gpm the safety report lets into the vessel lifts a 54 in pressurizer 1.36 in a
     * minute, 15 in in 11; the procedure's "probably about 15 minutes" would be 7.7 gpm. The primary is held at 508 F here */
    miss('C1', 'false isolation: level up 15 in, "about 15 minutes", EOP 7 (est 3)', x, '15 +-3 min', 11.0, 0.2, 'min');
    ck('C2', 'letdown and seal return are shut, cooling water told', r.letdown.flow_kgs === 0 && r.valves['SL-8V'] === 0 && r.isolate === true && r.valves['PP-7V'] < 0.01, 'valves ' + r.valves['PP-1V'] + ' ' + r.valves['PP-57V'] + ' ' + r.valves['SL-8V']);
    x = A.order(s, 'isolation_reset'); A.order(s, 'isolation_bypass', 'on'); r = ride(s, d, 60, 0.5); y = r.letdown.flow_kgs / GPM;
    ck('C3', 'reset refused while the signal is in, bypass opens the valves again (spec 5.11)', x !== '' && y > 15, "'" + x + "', " + f(y) + ' gpm');
    A.fault(s, 'false_isolation', false); A.order(s, 'isolation_bypass', 'off'); r = ride(s, d, 60, 0.5); x = r.letdown.flow_kgs; y = A.order(s, 'isolation_reset'); r = ride(s, d, 60, 0.5);
    ck('C4', 'signal gone: shut until the reset, then open', x === 0 && y === '' && r.letdown.flow_kgs / GPM > 15, f(x) + ' then ' + f(r.letdown.flow_kgs / GPM) + ' gpm');
    s = mk(d); r = ride(s, Object.assign({}, d, { isolate: true }), 30, 0.5); r = ride(s, d, 30, 0.5); ck('C5', 'a true signal does the same and latches', r.isolation.shut && r.letdown.flow_kgs === 0, r.isolation.shut);
    /* letdown stopped by hand; hand arithmetic: 10.5 gpm of cold water at 508 F density over 15.9 ft2 is 1.36 in a minute */
    s = mk(d); p = new Prim(508); ride(s, d, 10, 0.5); A.order(s, 'PP-7V', 'close'); A.order(s, 'SL-121V', 'close'); ride(s, d, 60, 0.5, function (r, t) { trim(s, d, t); }); x = p.level(); ride(s, d, 300, 0.5, function (r, t) { p.take(r, 0.5); trim(s, d, t); });
    near('C6', 'letdown and makeup shut: level climbs on seal water alone', (p.level() - x) / 5, 1.36, 0.14, 'in/min');
    /* EOP 4 */
    d = drv(); s = mk(d); p = new Prim(508); ride(s, d, 30, 0.5); d.air_supply = 0; x = {}; y = 0;
    r = ride(s, d, 60, 0.5, function (r, t) { if (!y && r.calls['SL-P3']) { y = t; d.motors = lineup({ 'SL-P3': HALF }); } p.take(r, 0.5); });
    ck('C7', 'control air lost: letdown, makeup, spill and seal return shut within a minute, EOP 4 D', ['PP-1V', 'PP-7V', 'SL-121V', 'SL-9V', 'SL-8V'].every(function (t) { return r.valves[t] === 0; }), JSON.stringify([r.valves['PP-7V'], r.valves['SL-9V']]));
    ck('C8', 'bed and filter bypasses and CW-39V go open', r.valves['PP-29V'] === 1 && r.valves['PP-34V'] === 1 && r.valves['CW-39V'] === 1, r.valves['PP-29V'] + ' ' + r.valves['PP-34V']);
    within('C9', 'the spare charge pump is called, under a minute', y, 0.5, 60, 's');
    ck('C10', 'seal water goes only into the reactor and its level rises; a relief lifts', r.net_kgs === r.seals.in_kgs && p.level() > 28 && r.seals.relief_kgs > 0, f(p.level() - 27) + ' in, relief ' + f(r.seals.relief_kgs / GPM) + ' gpm');
    ck('C11', 'the switches stand where they were', s.want['PP-7V'] > 0 && s.want['SL-9V'] > 0 && s.want['SL-8V'] === 1, f(s.want['PP-7V'])); note('level climbs ' + f(r.net_kgs / W.rho_l(C(508), MPA(1735)) / PZR / IN * 60) + ' in/min then');
    /* EOP 1: 20 gpm leak, the man holds level with makeup. 7.83 gal an inch; fresh water 4 gpm once the level switch opens at 40 */
    d = drv(); s = mk(d); p = new Prim(508); ride(s, d, 30, 0.5); y = level() ; var leak = 20 * GPM, t40 = 0, t5 = 0, least = 99;
    function level() { return A.read(s).surge_tank.level_m / IN; }
    r = ride(s, d, 3000, 0.5, function (r, t) { p.take(r, 0.5, leak); if (Math.round(t * 2) % 40 === 0) A.setFor(s, d, { seal_dp_psi: 60, makeup_gpm: clip(29.5 + 4 * (27 - p.level()), 0, 48) }); var l = r.surge_tank.level_m / IN; least = Math.min(least, p.level()); if (!t40 && l <= 40) t40 = t / 60; if (l <= 5) { t5 = t / 60; return false; } });
    near('C12', '20 gpm leak, pressurizer level held: surge tank at its 40 in alarm after (by its size)', t40, (y - 40) * 7.83 / 20, 0.3, 'min');
    near('C13', 'and at 5 in after (4 gpm of fresh water coming)', t5 - t40, 35 * 7.83 / 16, 0.9, 'min');
    within('C14', 'the surge tank told first: pressurizer level lost', 27 - least, 0, 3, 'in (est)');
    r = ride(s, d, 5, 0.5); ck('C15', 'the booster pumps cut off at 5 in, charge pumps run on', r.surge_tank.boosters_cut && r.cut['SL-P4'] && r.load['SL-P4'] === 0 && s.now.charge > 0, f(PSIG(r.seals.booster_mpa)) + ' psig');
  }

  if (on('H')) {
    if (say) console.log('\nH  heating up');
    /* 140 F an hour, four times the ship, to save time: what is pushed out does not depend on it */
    d = drv({ P_mpa: MPA(125), hot_h: W.h_l(C(150), MPA(125)), motors: lineup() }); s = mk(d, { letdown_gpm: 30, makeup_gpm: 0, want: { 'PP-11V': 1, 'PP-30V': 1 }, tanks: { 'PD-T2': 200, 'PD-T3': 200 } }); A.order(s, 'PD-32V', 'auto'); p = new Prim(150, 125, 46); x = s.waste['PD-T2'].M + s.waste['PD-T3'].M; var hi = 0, lo = 99, dt = 0.5;
    for (i = 0; i < 358 / 140 * 7200; i++) {
      if (i % 60 === 0) {
        p.T = C(150 + i * dt * 140 / 3600); p.P = d.P_mpa = Math.max(MPA(125), Math.min(MPA(1735), W.P_sat(p.T) + 1.5)); d.hot_h = W.h_l(p.T, p.P); d.P_port_mpa = d.P_stbd_mpa = d.P_mpa;
        A.setFor(s, d, { letdown_gpm: clip(22 + 3 * (p.level() - (46 - 19 * i * dt / 9206)), 2, 60), seal_dp_psi: 60 }, true);
      }
      r = A.step(s, dt, d); p.take(r, dt); hi = Math.max(hi, r.surge_tank.level_m / IN); lo = Math.min(lo, r.surge_tank.level_m / IN);
    }
    /* CAUSE: the spec's number is short. Its own 1,270 ft3 of loops and vessel give 1,885 gal; the 62 ft3 of the pressurizer and
     * the 19 in it comes down from the cold start add 280. With T2 at 1,800 and T3 at 200 there is room for 2,000 only: here both start at 200 */
    miss('C16', 'heating 150 to 508 F drains, "about 1,800 gal" spec 5.10 (est 10 %)', (s.waste['PD-T2'].M + s.waste['PD-T3'].M - x) / GAL, '1800 +-180 gal', 2152, 15, 'gal');
    ck('C17', 'the drain on auto keeps the surge tank between its alarms, 40 and 55 in', hi <= 55.5 && lo >= 40, f(lo) + ' to ' + f(hi) + ' in');
    ck('C18', 'one tank full, the rest in the other', Math.abs(s.waste['PD-T2'].M / GAL - 2000) < 1 && s.waste['PD-T3'].M / GAL > 210, f(s.waste['PD-T2'].M / GAL) + ', ' + f(s.waste['PD-T3'].M / GAL) + ' gal'); note('pressurizer ends at ' + f(p.level()) + ' in');
    ck('C19', 'books after that ride, share of what passed', Math.abs(r.books.kg) < 0.01 && Math.abs(r.books.kJ) < 5, f(r.books.kg) + ' kg, ' + f(r.books.kJ) + ' kJ');
  }

  if (on('D')) {
    if (say) console.log('\nD  emergency cooling');
    var DKM = lineup({ 'DK-P1': RUN, 'DK-P2': RUN }), cold = { sea_c: C(85) };
    function dk(tF, x) { var P = MPA(1735); return drv(Object.assign({ hot_h: W.h_l(C(tF), P), motors: DKM }, cold, x)); }
    d = drv(cold); s = mk(d); r = A.step(s, 0.5, d); x = r.calls['DK-P2']; A.order(s, 'emergency_cooling', 'start'); r = A.step(s, 0.5, d); y = r.calls['DK-P2'] && r.calls['DK-P1'];
    d = dk(500); r = ride(s, d, 60, 0.5);
    ck('D1', 'the button calls both pumps and opens the valves', x === false && y === true && r.valves['DK-21V'] === 1 && r.valves['DK-4V'] === 1, y);
    near('D2', 'heat at 500 F, SA1 p 242 (FIT)', r.emergency_cooling.cooler_kW / BTUHR / 1e6, 4, 0.04, 'MBtu/hr');
    near('D3', 'water cooled per pass; record 19.3 has 43 F at 200 gpm, so 36 at 240', F(C(500)) - F(r.emergency_cooling.out_c), 36, 4, 'F');
    x = r.emergency_cooling.cooler_kW; d = dk(300); r = ride(s, d, 5, 0.5); near('D4', 'at 300 F it takes less, as the difference to the sea', r.emergency_cooling.cooler_kW / x, 215 / 415, 0.05, '');
    /* T8, on K's 200,000 Btu/F, no decay heat, from 500 F */
    p = 500; y = 0; for (i = 0; i < 7200; i++) { if (i % 20 === 0) d = dk(p); r = A.step(s, 0.5, d); x = 0; r.flows.forEach(function (w) { if (w.what.slice(0, 2) === 'dk') x += w.mdot * (w.h === undefined ? d.hot_h : w.h); }); p += x / BTUHR / 2e5 * 0.5 / 3600; }
    within('D5', 'T8: emergency cooling alone, first hour from 500 F, no faster than 20 F', 500 - p, 15, 20, 'F');
    d = dk(508, { sea_c: 15.6 }); r = ride(s, d, 5, 0.5); note('at 508 F with the sea at 60 F, wide open, it would take ' + f(r.emergency_cooling.cooler_kW / BTUHR / 2e5) + ' F an hour: DK-20V is there to hold it');
    A.order(s, 'DK-20V', 0.5); r = ride(s, dk(500), 30, 0.5); within('D6', 'DK-20V half shut cuts the heat (share)', r.emergency_cooling.cooler_kW / BTUHR / 4e6, 0.4, 0.8, '');
    A.order(s, 'DK-20V', 'open'); r = ride(s, dk(500, { motors: lineup({ 'DK-P2': RUN }) }), 30, 0.5); x = r.emergency_cooling; r = ride(s, dk(500, { motors: lineup({ 'DK-P1': RUN }) }), 5, 0.5);
    ck('D7', 'no sea pump: water turns, no heat goes; no canned pump: nothing turns', x.cooler_kW === 0 && x.flow_kgs > 5 && r.emergency_cooling.flow_kgs === 0, f(x.flow_kgs) + ' kg/s, ' + f(r.emergency_cooling.flow_kgs));
    d = dk(400, { motors: lineup({ 'DK-P3': RUN }) }); A.order(s, 'emergency_cooling', 'stop'); A.order(s, 'DK-17V', 'open'); y = 0; ride(s, d, 3600, 0.5, function (r) { y += r.emergency_cooling.makeup_kgs * 0.5; });
    near('D8', 'makeup pump DK-P3 in an hour, ST p 274 (FIT)', y / W.rho_l(C(270), 0.5) / 3.785412e-3, 31, 0.5, 'gal'); ck('D9', 'taken from the deaerator', Math.abs(r.from_deaerator_kgs) >= 0 && A.read(s).from_deaerator_kgs > 0.02, f(A.read(s).from_deaerator_kgs) + ' kg/s');
    s = mk(d); d = dk(500, { start_dk: true }); A.order(s, 'DK-25V', 'open'); r = ride(s, d, 60, 0.5); x = 0; r.flows.forEach(function (w) { x += /^dk_/.test(w.what) ? w.mdot : 0; });
    ck('D10', 'the signal starts it too; DK-25 takes a share to the spray, no water lost', r.emergency_cooling.on && r.spray_aux.kgs > 0.3 && Math.abs(x) < 1e-9, f(r.spray_aux.kgs) + ' kg/s'); A.order(s, 'emergency_cooling', 'stop'); r = ride(s, d, 60, 0.5);
    ck('D11', 'a man can stop it though the signal stays', !r.emergency_cooling.on && r.emergency_cooling.flow_kgs === 0, r.emergency_cooling.on);
    ck('D12', 'sea water also cools the containment coil, 100 gpm, SA1 p 242 (FIT)', Math.abs(x) < 1 && s && r.emergency_cooling.containment_coil_kgs === 0 && coil(), 'yes');
    function coil() { var t = mk(d), q = ride(t, d, 60, 0.5); return Math.abs(q.emergency_cooling.containment_coil_kgs / (6.30902e-5 * 1025) - 100) < 1; }
  }

  if (on('E')) {
    if (say) console.log('\nE  soluble poison');
    d = drv({ motors: lineup({ 'DK-P3': RUN, 'DK-P2': RUN, 'DK-P1': RUN }) }); s = mk(d, { letdown_gpm: 0 }); A.order(s, 'poison_add', 175); ride(s, d, 1800, 0.5); A.order(s, 'SP-3V', 'open'); A.order(s, 'DK-17V', 'open'); y = 0;
    r = ride(s, d, 8 * 3600, 0.5, function (r, t) { if (r.poison.holddown_pct >= 6) { y = 0.5 + t / 3600; return false; } });
    near('E1', '175 lb of acid holds down 6 % after, "approximately 5 hr" SA1 p 243 (est)', y, 5, 1, 'h');
    ck('E2', 'the acid is all accounted for', Math.abs(r.poison.dissolved_kg + r.poison.solid_kg + r.poison.primary_g_kg * 29.3 - 175 * LB) < 0.01, f(r.poison.dissolved_kg + r.poison.primary_g_kg * 29.3) + ' kg');
    ck('E3', 'no more than the tank is meant for, 400 lb, FSR p 110', A.order(s, 'poison_add', 400) !== '', 'refused'); s.poison.H = s.poison.M * W.h_l(C(140), 0.2); r = ride(s, d, 5, 0.5); ck('E4', 'under 150 F it does not go in (EFP SP-28)', r.emergency_cooling.makeup_kgs === 0, r.emergency_cooling.makeup_kgs);
    s = mk(d); s.primary_acid = 50; r = ride(s, d, 600, 0.5); ck('E5', 'a bed in service takes acid out again', r.poison.primary_g_kg * 29.3 < 49 && r.poison.primary_g_kg * 29.3 > 40, f(r.poison.primary_g_kg * 29.3) + ' of 50 kg');
  }

  if (on('O')) {
    if (say) console.log('\nO  rod oil');
    d = drv(); s = mk(d); r = ride(s, d, 60, 0.1); near('O1', 'one pump holds, POS CRD-86 (FIT)', PSIG(r.rod_oil.pressure_mpa), 3075, 5, 'psig'); ck('O2', 'no spare called, all 21 ready', !r.calls['RH-2'] && r.rod_oil.ready === 21, r.rod_oil.ready);
    d.motors = lineup({ 'RH-1': OFF }); x = 0; y = 0; ride(s, d, 300, 0.1, function (r, t) { var p = PSIG(r.rod_oil.pressure_mpa); if (!y && r.calls['RH-2']) y = p; if (p <= 2700) { x = t; return false; } });
    near('O3', 'pump lost: the spare is called at, EFP CRD-86', y, 2900, 15, 'psig'); within('O4', 'nobody answers: 2,700 psig, the scram, after (est)', x, 10, 120, 's');
    r = ride(s, d, 600, 0.5); ck('O5', 'ten minutes later every rod still holds its scram', r.rod_oil.ready === 21 && PSIG(r.rod_oil.pressure_mpa) < 2100, r.rod_oil.ready + ' at ' + f(PSIG(r.rod_oil.pressure_mpa)) + ' psig');
    d.scram = true; r = ride(s, d, 5, 0.5); ck('O6', 'the scram uses it, once', r.rod_oil.ready === 0, r.rod_oil.ready); d.scram = false; d.motors = lineup(); y = 0; ride(s, d, 900, 0.5, function (r, t) { if (r.rod_oil.ready === 21) { y = t; return false; } });
    within('O7', 'pump back: all refilled, about as the carriages run down, 4 min (est)', y, 30, 300, 's');
    s = mk(d); d.scram = ['A1']; r = ride(s, d, 1, 0.5); x = r.rod_oil.rods.A1.can_scram === false && r.rod_oil.ready === 20; d.scram = null; A.fault(s, 'gas_B2', 0.4); r = ride(s, d, 5, 0.5);
    ck('O8', 'one rod alone: by its scram, by its gas', x && r.rod_oil.rods.B2.can_scram === false && PSIG(r.rod_oil.rods.B2.gas_mpa) < 2900, f(PSIG(r.rod_oil.rods.B2.gas_mpa)) + ' psig');
    s = mk(d); A.fault(s, 'oil_leak', 5); y = 0; r = ride(s, d, 3600, 0.5, function (r, t) { if (r.rod_oil.tripped) { y = t; return false; } }); r = ride(s, d, 120, 0.5); ck('O9', 'oil leak: pumps trip on low level, then pressure goes (EFP CRD-86 F)', y > 0 && PSIG(r.rod_oil.pressure_mpa) < 2700 && r.cut['RH-1'], f(y / 60) + ' min, ' + f(PSIG(r.rod_oil.pressure_mpa)) + ' psig');
    s = mk(d); d.motors = lineup({ 'A-105-1': OFF }); y = 0; ride(s, d, 6000, 0.5, function (r, t) { if (r.rod_oil.tripped) { y = t; return false; } }); near('O10', 'fan A-105-1 off: the oil motors trip after "about an hour", record 27.4 (FIT, est)', y / 60, 60, 5, 'min');
  }

  if (on('G')) {
    if (say) console.log('\nG  method');
    /* one story three times: leak in the seal header, letdown changed, emergency cooling, isolation */
    var story = [0.02, 0.1, 0.5].map(function (dt) {
      var d = drv({ motors: lineup({ 'DK-P1': RUN, 'DK-P2': RUN }) }), s = mk(d), kg = 0, kJ = 0, worst = 0, worstKg = 0, e0 = null, r;
      function go(sec) { r = ride(s, d, sec, dt, function (r) { r.flows.forEach(function (x) { kg += x.mdot * dt; kJ += x.mdot * dt * (x.h === undefined ? d.hot_h : x.h); }); worst = Math.max(worst, Math.abs(r.books.kJ)); worstKg = Math.max(worstKg, Math.abs(r.books.kg)); }); }
      go(20); A.fault(s, 'header_break', 15); go(100); A.order(s, 'PP-7V', 'close'); go(60); A.order(s, 'PP-7V', 0.5); A.order(s, 'emergency_cooling', 'start'); go(120); A.order(s, 'makeup_pump', 'start'); go(60); A.fault(s, 'false_isolation', true); go(60);
      return { kg: kg, kJ: kJ, level: r.surge_tank.level_m / IN, T: r.surge_tank.temp_c, dp: r.seals.dp_mpa / PSI, worst: worst, worstKg: worstKg, wait: r.seals.rod_wait_s, waste: r.waste['PD-T2'].m3, cool: r.emergency_cooling.cooler_kW };
    });
    ck('G1', 'the same at 0.02, 0.1 and 0.5 s: kg to the primary, tank level, temperature, seal pressure', story.every(function (x) { var a = story[0]; return Math.abs(x.kg - a.kg) < 3 && Math.abs(x.level - a.level) < 0.05 && Math.abs(x.T - a.T) < 0.05 && Math.abs(x.dp - a.dp) < 0.5 && Math.abs(x.kJ / a.kJ - 1) < 0.002; }), story.map(function (x) { return f(x.kg) + ' kg ' + f(x.level) + ' in ' + f(x.T) + ' C ' + f(x.dp) + ' psi'; }).join(' | '));
    ck('G2', 'water and energy books close at every step', story.every(function (x) { return x.worst < 0.05 && x.worstKg < 1e-3; }), story.map(function (x) { return f(x.worst) + ' kJ ' + f(x.worstKg) + ' kg'; }).join(' | '));
    d = drv(); s = mk(d); A.fault(s, 'header_break', 8); ride(s, d, 60, 0.1); var t = JSON.parse(JSON.stringify(s)); r = ride(s, d, 60, 0.1); var u = ride(t, d, 60, 0.1); ck('G3', 'saved, restored and run on: the same to the last digit', JSON.stringify(r) === JSON.stringify(u) && JSON.stringify(s) === JSON.stringify(t), 'text compared');
    s = mk(d); x = JSON.stringify(s.want); r = ride(s, drv({ motors: lineup({ 'SL-P4': OFF, 'SL-P1': OFF, 'SL-P2': OFF }), air_supply: 0 }), 60, 0.5); ck('G4', 'no power, no air: no flow, and no switch moved', JSON.stringify(s.want) === x && Math.abs(r.net_kgs) < 1e-9 && r.letdown.flow_kgs === 0, f(r.net_kgs));
    ck('G5', 'orders it cannot take are refused', A.order(s, 'PP-7V', 'auto') !== '' && A.order(s, 'PP-7V', 2) !== '' && A.order(s, 'XX-1V', 'open') !== '' && A.order(s, 'PD-32V', 'auto') === '' && A.order(s, 'drain_to', 'PD-T9') !== '', 'yes');
    s = mk(d); r = ride(s, d, 5, 0.5); A.fault(s, 'see:seal_dp', 0); r = ride(s, d, 20, 0.5); x = r.valves['SL-8V']; A.fault(s, 'see:seal_dp', false); s = mk(d); A.fault(s, 'see:cutoff', 0); r = ride(s, d, 5, 0.5);
    ck('G6', 'what acts by itself acts on what its switch sees, right or wrong (HR1)', x === 0 && r.surge_tank.boosters_cut, x);
    s = mk(d); A.order(s, 'hydrogen', 'open'); r = ride(s, d, 300, 0.5); x = PSIG(r.surge_tank.pressure_mpa); A.order(s, 'hydrogen', 'close'); A.order(s, 'WL-34V', 'open'); r = ride(s, d, 600, 0.5); ck('G7', 'hydrogen raises the tank pressure, the vent lowers it', x > 34 && x < 40 && PSIG(r.surge_tank.pressure_mpa) < 20, f(x) + ', ' + f(PSIG(r.surge_tank.pressure_mpa)) + ' psig');
    s = mk(d, { level_in: 60 }); A.fault(s, 'tank_break', 20); ride(s, d, 60, 0.5); x = level2(s); s = mk(d, { level_in: 41 }); A.order(s, 'backflush', 'open'); A.order(s, 'fresh_extra', 'open'); r = ride(s, d, 60, 0.5); ck('G8', 'break out of the tank; backflush 30 gpm (EOP 1) brings it back (FIT)', x < 58.5 && x > 56 && Math.abs(level2(s) - 41 - 30 / 7.83) < 0.4, f(x) + ', ' + f(level2(s)) + ' in');
  }
  if (on('K')) {
    if (say) console.log('\nK  what it tells the others, against its own tanks');
    /* Every tank and the shell are summed here from the state; what went out is summed from what read() tells the loop, the cooling
     * water and the condensing tank. Motor work is the only thing taken from inside; the poison tank stands at its temperature */
    var held = function (s) { var t = [s.tank, s.waste['PD-T2'], s.waste['PD-T3'], s.poison]; return { kg: t.reduce(function (a, x) { return a + x.M; }, 0), kJ: t.reduce(function (a, x) { return a + x.H; }, 0) + 280 / 12 * 4.18 * s.shell_c.reduce(function (a, x) { return a + x; }, 0) }; };
    var tell = function (d, o, act, secs) {
      var s = mk(d, o), b, kg = 0, kJ = 0, net = 0, all = 0, seen = {}, r; if (act) act(s); b = held(s);
      r = ride(s, d, secs, 0.5, function (r) {
        var into = 0; r.flows.forEach(function (x) { seen[x.what] = x.node; into += x.mdot; kg -= x.mdot * 0.5; kJ -= x.mdot * 0.5 * (x.h === undefined ? d.hot_h : x.h); });
        net = Math.max(net, Math.abs(into - r.net_kgs)); all += r.net_kgs * 0.5;
        kJ -= r.spray_aux.kgs * 0.5 * (r.spray_aux.h - d.hot_h);      /* the pressurizer takes this water from the leg itself */
        var fresh = r.from_deaerator_kgs, out = r.letdown.to_quench_kgs + r.surge_tank.steam_kgs + r.surge_tank.lost_kgs;
        kg += 0.5 * (fresh + r.makeup.backflush_kgs - out);
        kJ += 0.5 * (fresh * W.h_l(C(270), 6) + r.makeup.backflush_kgs * W.h_l(C(100), 0.5) - r.letdown.to_quench_kgs * r.letdown.to_quench_h - r.heat_kW.letdown - r.heat_kW.seal - r.emergency_cooling.cooler_kW + s.now.kWc + s.now.kWb + (r.emergency_cooling.flow_kgs > 0 ? 11 : 0));
      });
      var a = held(s); return { kg: a.kg - b.kg - kg, kJ: a.kJ - b.kJ - kJ, net: net, seen: seen, r: r, s: s, all: all };
    };
    d = drv({ motors: lineup({ 'DK-P1': RUN, 'DK-P2': RUN, 'DK-P3': RUN }) });
    x = tell(d, {}, function (s) { ['SL-113V', 'DK-17V', 'DK-25V'].forEach(function (t) { A.order(s, t, 'open'); }); A.order(s, 'SL-6V', 0.1); [1, 2, 3, 4].forEach(function (k) { A.order(s, 'flush_' + k, k < 3 ? 1 : 0.5); }); A.order(s, 'emergency_cooling', 'start'); A.order(s, 'makeup_pump', 'start'); }, 300);
    ck('K1', 'water told to the others is water the tanks lost', Math.abs(x.kg) < 0.01, f(x.kg) + ' kg of ' + f(x.all));
    ck('K2', 'and so is the heat', Math.abs(x.kJ) < 1, f(x.kJ) + ' kJ');
    ck('K3', 'the net told is the sum of the flows told', x.net < 1e-9, x.net);
    var want = { letdown: 'port_hot_reactor', seal_in: 'dead', makeup: 'port_outlet_head', alt: 'stbd_cold_reactor', flush_port: 'port_pump_leg', flush_stbd: 'stbd_pump_leg', dk_suction: 'port_hot_reactor', dk_return: 'stbd_cold_reactor', dk_makeup: 'stbd_cold_reactor' };
    ck('K4', 'every flow at its own place (record 21, 43; spec 5.10)', Object.keys(want).every(function (k) { return x.seen[k] === want[k]; }) && Object.keys(x.seen).length === 9, Object.keys(x.seen).length + ' flows');
    near('K5', 'canned pump gives the water it returns, kW (FSR; est)', x.r.flows.reduce(function (a, w) { return a + (/^dk_(suction|return)/.test(w.what) ? w.mdot * (w.h === undefined ? d.hot_h : w.h) : 0); }, 0) + x.r.spray_aux.kgs * (x.r.spray_aux.h - d.hot_h) + x.r.emergency_cooling.cooler_kW, 11, 0.5, 'kW');
    /* a rod up, seal water gone, SL-8V stuck: water leaves the vessel and must be told */
    x = tell(drv({ motors: lineup({ 'SL-P1': OFF, 'SL-P2': OFF, 'SL-P3': OFF }) }), {}, function (s) { A.fault(s, 'SL-8V', true); }, 60);
    ck('K6', 'seals leaking out of the vessel: told, netted, booked', x.seen.from_vessel === 'dead' && Math.abs(x.kg) < 0.01 && x.net < 1e-9, f(x.kg) + ' kg, net ' + x.net);
    r = tell(drv(), {}, null, 60).r; near('K7', 'charge pump load by hand: 35 gpm at half speed through 1,718 psi is 41 hp, 0.41 of its 100', r.load['SL-P1'] * 0.5, 0.41, 0.05, '');
    near('K8', 'seal water after the pumps, F over the tank: 1,765 psi at 0.85 and 45 at 0.5, over what each pound takes up', F(r.seals.supply_c) - F(r.surge_tank.temp_c), 1.5, 1.2, 'F');
    s = mk(drv({ motors: lineup({ 'SL-P4': OFF }) })); s.tank.gas *= 0; r = ride(s, drv({ motors: lineup({ 'SL-P4': OFF }) }), 2, 0.5);
    ck('K9', 'pumps turning with nothing to pump: a load all the same, no blank', r.load['SL-P1'] === 0.2 && s.now.charge === 0, r.load['SL-P1']);

    /* isolation, valve by valve: FSR p 113, spec 5.11 */
    s = mk(d); s.want['PP-6V'] = s.pos['PP-6V'] = 0.2; r = ride(s, drv({ isolate: true }), 90, 0.5); x = r.valves;
    ck('K10', 'isolation shuts each of its valves', ['PP-1V', 'PP-57V', 'PP-6V', 'PP-7V', 'SL-8V'].every(function (t) { return x[t] === 0; }), 'all');
    s = mk(d, { want: { 'PP-7V': 1 }, letdown_gpm: 45 }); s.want['PP-7V'] = s.pos['PP-7V'] = 1; r = ride(s, drv({ isolate: true }), 20, 0.5); within('K11', 'PP-7V goes slowly then, share after 20 s of its 60', r.valves['PP-7V'], 0.6, 0.72, '');
    /* no power */
    s = mk(d); x = Object.assign({}, d, { services: undefined }); s.want['DK-21V'] = 1; y = SV.create({}); SV.advance(y, 5, {}); y = SV.read(y); y = JSON.parse(JSON.stringify(y)); y.electric.valves.emergency_cooling = false; y.electric.boards.D1.live = false; Object.keys(y.electric.boards).forEach(function (b) { y.electric.boards[b].live = false; });
    A.order(s, 'makeup_pump', 'start'); r = ride(s, Object.assign({}, d, { services: y }), 60, 0.5); ck('K12', 'without power an emergency cooling valve stays, the makeup pump and the poison heater stop', r.valves['DK-21V'] === 0 && r.makeup.waste_pump_kgs === 0 && chill() > 0.1, f(chill()) + ' F lost by the tank in 2 h');
    function chill() { var t = mk(d), T0 = A.read(ride2(t, 1)).poison.tank_c, n = ride(t, Object.assign({}, d, { services: y }), 7200, 0.5); return 1.8 * (T0 - n.poison.tank_c); }
    function ride2(t, sec) { ride(t, d, sec, 0.5); return t; }
    /* tanks chosen by hand */
    s = mk(d, { level_in: 58 }); A.order(s, 'PD-32V', 'auto'); A.order(s, 'drain_to', 'PD-T3'); A.order(s, 'makeup_from', 'PD-T3'); x = s.waste['PD-T3'].M; y = s.waste['PD-T2'].M; r = ride(s, d, 60, 0.5); i = s.waste['PD-T3'].M - x; A.order(s, 'PD-32V', 'close'); s.stuck['see:level'] = 47; A.order(s, 'makeup_pump', 'start'); x = s.waste['PD-T3'].M; r = ride(s, d, 60, 0.5);
    ck('K13', 'drain and makeup use the tank chosen', i > 20 && s.waste['PD-T3'].M < x - 20 && s.waste['PD-T2'].M === y, f(i) + ' kg in, ' + f(x - s.waste['PD-T3'].M) + ' out');
    d = drv({ motors: lineup({ 'DK-P3': RUN }) }); s = mk(d); r = ride(s, d, 30, 0.5); ck('K14', 'DK-17V shut: DK-P3 gives nothing', r.emergency_cooling.makeup_kgs === 0, r.emergency_cooling.makeup_kgs);
    /* resets and calls */
    d = drv(); s = mk(d); s.oil.tripped = true; r = ride(s, d, 5, 0.5); x = r.cut['RH-1']; A.order(s, 'oil_reset'); r = ride(s, d, 5, 0.5); s.calls['SL-P5'] = s.calls['SL-P3'] = true; A.order(s, 'standby_reset', 'SL-P5'); y = !s.calls['SL-P5'] && s.calls['SL-P3']; ride(s, drv({ motors: lineup({ 'SL-P3': OFF }) }), 1, 0.5);
    ck('K15', 'oil trip and calls: reset by hand, and a call ends when its switch leaves auto', x === true && !r.cut['RH-1'] && y && !s.calls['SL-P3'], 'yes');
    r = ride(s, d, 30, 0.5); x = r.load['RH-1']; A.fault(s, 'oil_leak', 2); r = ride(s, d, 30, 0.5); ck('K16', 'an oil pump that gives more draws more', r.load['RH-1'] > x + 0.05, f(x) + ', ' + f(r.load['RH-1']));
    s = mk(d); s.seal_off_s = 20000; ride(s, drv({ motors: lineup({ 'SL-P1': OFF, 'SL-P2': OFF, 'SL-P3': OFF }) }), 5, 0.5); x = s.seal_wait_s; ride(s, d, 100, 0.5); ck('K17', 'rods wait 4 h at most (POS PP-21), and it runs down by the clock', x === 14400 && Math.abs(14400 - s.seal_wait_s - 100) < 3, f(x) + ', ' + f(s.seal_wait_s));
    /* the surge tank with no cooling water: a boiling pot */
    d = drv({ letdown_cw: { flow_kgs: 0, in_c: 35 }, seal_cw: { flow_kgs: 0, in_c: 35 } }); s = mk(d); b0 = held(s); x = 0; y = 0; var b0, top = 0, blank = false;
    r = ride(s, d, 5400, 0.5, function (r, t) { top = Math.max(top, PSIG(r.surge_tank.pressure_mpa)); if (!x && s.now.charge === 0) x = t; y += r.surge_tank.steam_kgs * 0.5; blank = blank || !(r.load['SL-P1'] >= 0.2); });
    ck('K18', 'no cooling water at all: the tank boils, the pumps lose their water, SL-10V holds 100 psig', x > 60 && y > 10 && top > 90 && top < 108 && !blank, 'pumps dry after ' + f(x / 60) + ' min, ' + f(y) + ' kg of steam, ' + f(top) + ' psig');
    ck('K19', 'the tank\'s pressure is never under that of its steam', r.surge_tank.pressure_mpa >= W.P_sat(r.surge_tank.temp_c) - 1e-9 && r.surge_tank.boiling, f(PSIG(W.P_sat(r.surge_tank.temp_c))) + ' psig');
    ck('K20', 'books through all that', Math.abs(r.books.kg) < 1e-3 && Math.abs(r.books.kJ) < 1, f(r.books.kg) + ' kg, ' + f(r.books.kJ) + ' kJ');
    /* overfilled */
    d = drv(); s = mk(d, { level_in: 70 }); s.stuck['see:level'] = 47; A.order(s, 'PD-32V', 'close'); A.order(s, 'backflush', 'open'); r = ride(s, d, 900, 0.5); ck('K21', 'an overfull tank spills, and the books know', Math.abs(r.books.kg) < 1e-3 && r.surge_tank.lost_kgs > 1, f(r.books.kg) + ' kg, ' + f(r.surge_tank.lost_kgs) + ' kg/s');
    /* low reliefs, FSR p 112: 60 psig on each bed and filter */
    d = drv(); s = mk(d, { letdown_gpm: 30 }); A.fault(s, 'filter_plugged', 50); r = ride(s, d, 60, 0.5); x = r.letdown; ck('K22', 'filter plugged: its relief opens at 60 psig and the water still gets to the tank', x.low_relief_kgs / GPM > 15 && (x.filter_dp_mpa / PSI + PSIG(r.surge_tank.pressure_mpa)) > 60 && x.to_quench_kgs === 0 && x.filter_dp_mpa / PSI + PSIG(r.surge_tank.pressure_mpa) < 65, f(x.low_relief_kgs / GPM) + ' gpm at ' + f(x.filter_dp_mpa / PSI + PSIG(r.surge_tank.pressure_mpa)) + ' psig');
    s = mk(d, { letdown_gpm: 60, want: { 'PP-11V': 1, 'PP-30V': 1 } }); r = ride(s, d, 60, 0.5); ck('K23', 'and stays shut at the 60 gpm the ship allowed (RST p 30)', r.letdown.low_relief_kgs === 0 && Math.abs(r.letdown.flow_kgs / GPM - 60) < 1, f(r.letdown.flow_kgs / GPM) + ' gpm');
    /* header at rest, orders */
    d = drv({ motors: lineup({ 'SL-P1': OFF, 'SL-P2': OFF, 'SL-P3': OFF, 'SL-P4': OFF, 'SL-P5': OFF }) }); s = mk(drv()); ride(s, drv(), 5, 0.5); ['SL-8V', 'SL-9V', 'SL-60V'].forEach(function (t) { A.order(s, t, 'close'); }); r = ride(s, d, 60, 0.5); ck('K24', 'all pumps off, every way back shut: the header is down at the tank\'s pressure', Math.abs(r.seals.header_mpa - r.surge_tank.pressure_mpa) / PSI < 2, f(PSIG(r.seals.header_mpa)) + ' psig');
    s = mk(d); x = JSON.stringify(s); ck('K25', 'an order without a position is refused and moves nothing', [null, '', undefined, 'shut', true].every(function (p) { return ['SL-121V', 'flush_1', 'makeup_pump', 'emergency_cooling', 'backflush', 'hydrogen', 'fresh_extra', 'isolation_bypass'].every(function (k) { return A.order(s, k, p) !== ''; }); }) && A.order(s, 'toString', 1) !== '' && JSON.stringify(s) === x, 'yes');
  }
  function level2(s) { return A.read(s).surge_tank.level_m / IN; }

  if (on('S')) {
    if (say) console.log('\nS  on the real electric plant, cooling water and air');
    var plant = function () {
      var sv = SV.create({}); ['DK-P1', 'DK-P2'].forEach(function (id) { SV.order(sv, id, 'auto'); }); SV.advance(sv, 5, {}); var q = SV.read(sv), a = A.create({ services: q, drivers: {} }), h = {}, last = null;
      return { sv: sv, a: a, go: function (sec, x, each) { for (var i = 0; i < sec * 10; i++) { q = SV.step(sv, 0.1, Object.assign({ heat_kW: h, calls: last ? last.calls : {}, load: last ? last.load : {}, isolate: last ? last.isolate : false }, x)); last = A.step(a, 0.1, { services: q, sea_c: 15.6 }); h = last.heat_kW; if (each && each(last, i / 10, q) === false) break; } return { r: last, q: q }; } };
    }, w = plant(), z = w.go(60), dz;
    ck('S1', 'a minute at sea: seals at 60 psi, 20 gpm, 1.2 MW into the cooling water', Math.abs(z.r.seals.dp_mpa / PSI - 60) < 3 && Math.abs(z.r.letdown.flow_kgs / GPM - 20) < 0.5 && Math.abs(z.q.coolers.letdown.heat_kW - z.r.heat_kW.letdown) < 20 && z.r.heat_kW.letdown > 1100, f(z.r.seals.dp_mpa / PSI) + ' psi, ' + f(z.q.coolers.letdown.heat_kW) + ' kW');
    SV.order(w.sv, 'SL-P4', 'off'); z = w.go(10); ck('S2', 'booster switched off: the other starts and stays', z.q.electric.motors['SL-P5'].running && z.r.seals.booster_mpa > MPA(60), f(PSIG(z.r.seals.booster_mpa)) + ' psig');
    A.order(w.a, 'emergency_cooling', 'start'); z = w.go(30); ck('S3', 'emergency cooling runs on its real motors', z.q.electric.motors['DK-P2'].running && z.r.emergency_cooling.cooler_kW > 900, f(z.r.emergency_cooling.cooler_kW) + ' kW');
    w = plant(); w.go(5); SV.order(w.sv, 'NI-9V', 'close'); dz = 0; z = w.go(60, {}, function (r, t) { if (!dz && r.valves['SL-9V'] === 0 && r.valves['PP-7V'] === 0) dz = t; }); ck('S4', 'air header cut: the spare charge pump starts by itself, all under a minute (EOP 4)', dz > 0 && dz < 60 && z.q.electric.motors['SL-P3'].running && z.r.seals.in_kgs > 0.8, f(dz) + ' s, seals ' + f(z.r.seals.in_kgs / GPM) + ' gpm');
    w = plant(); w.go(5); x = JSON.stringify(w.a.want); ['tg_1', 'tg_2', 'dg_1', 'dg_2'].forEach(function (id) { SV.fault(w.sv, id, true); }); SV.order(w.sv, 'dg_1', 'manual'); SV.order(w.sv, 'dg_2', 'manual'); z = w.go(20, { steam_mpa: 0.1 });
    ck('S5', 'all main power lost: seal water and rod oil go, no order changes', !z.q.electric.motors['SL-P1'].running && z.r.seals.dp_mpa < 0 && JSON.stringify(w.a.want) === x && z.r.rod_oil.pumps === 0, f(z.r.seals.dp_mpa / PSI) + ' psi, oil ' + f(PSIG(z.r.rod_oil.pressure_mpa)) + ' psig');
  }
  return rec;
}
function clip(x, a, b) { return x < a ? a : x > b ? b : x; }

/* what, file, text, new text, groups to replay */
var FAULTS = [
  ['letdown set to 21', 'data', 'normal_gpm: 20,', 'normal_gpm: 21,', 'A'],
  ['cooling valve set at half its place', 'aux', "put('CW-39V', hi)", "put('CW-39V', hi / 2)", 'A'],
  ['purification pipe 16 psi', 'data', 'pipe_psi: 4,', 'pipe_psi: 16,', 'A'],
  ['a tenth of the letdown heat not handed over', 'aux', 'Math.expm1(g) - st.shell_c[i]) * gone; st.shell_c[i] += step1;', 'Math.expm1(g) - st.shell_c[i]) * gone; st.shell_c[i] += step1; Qw -= 0.1 * Ql / NC;', 'AG'],
  ['shell water boils at 170 C', 'data', 'boil_c: 144,', 'boil_c: 170,', 'A'],
  ['letdown cooler smaller', 'data', 'out_f: 130,', 'out_f: 150,', 'A'],
  ['letdown valves 30 gpm', 'data', 'valve_gpm: 45,', 'valve_gpm: 30,', 'A'],
  ['PP-6V too small', 'data', 'bypass_gpm: 200,', 'bypass_gpm: 120,', 'A'],
  ['no water in the cooler shell', 'data', 'shell_kg: 280,', 'shell_kg: 28,', 'A'],
  ['PR-4V set at 250', 'data', 'relief_psig: 150,', 'relief_psig: 250,', 'A'],
  ['PR-4V water not reported', 'aux', "to_quench_kgs: r('quench')", 'to_quench_kgs: 0', 'A'],
  ['filter twice as tight', 'data', 'filter_psi: 8,', 'filter_psi: 16,', 'A'],
  ['makeup pump 55 gpm', 'data', 'pump_gpm: 41,', 'pump_gpm: 55,', 'A'],
  ['makeup pump does not empty its tank', 'aux', 'wt.M -= pu.pump * h; ', '', 'AG'],
  ['seal pressure set 10 % off', 'aux', 'Math.max(0, sup.charge - used)', 'Math.max(0, sup.charge - 1.1 * used)', 'B'],
  ['inner seals pass 0.7 gpm', 'data', 'in_gpm: 0.5,', 'in_gpm: 0.7,', 'BC'],
  ['makeup left out of the net', 'aux', "net_kgs: r('seal_in') + r('makeup')", "net_kgs: r('seal_in')", 'B'],
  ['seal cooler does nothing', 'data', 'cooler_ua_kW_K: 15,', 'cooler_ua_kW_K: 0.1,', 'B'],
  ['return water lost on the way', 'aux', 'dM += back;', 'dM += 0.98 * back;', 'BG'],
  ['charge pumps draw double', 'data', 'charge_eff: 0.85,', 'charge_eff: 0.5,', 'B'],
  ['SL-8V does not shut by itself', 'data', 'return_trip_psi: 5,', 'return_trip_psi: -3000,', 'B'],
  ['SL-8V takes a minute', 'data', "'SL-8V': { s: 5,", "'SL-8V': { s: 60,", 'B'],
  ['SL-8V trip moves the switch', 'aux', '< SL.return_trip_psi) st.sl8 = true;', "< SL.return_trip_psi) { st.sl8 = true; st.want['SL-8V'] = 0; }", 'B'],
  ['rods wait 10 min', 'data', 'wait_s: 900,', 'wait_s: 600,', 'B'],
  ['SL-8V cannot be opened again', 'aux', "if (id === 'SL-8V' && x > 0) st.sl8 = false;", '', 'B'],
  ['a rod fully in does not seal', 'aux', 'out = q.out / SL.rods, brk', 'out = 1, brk', 'B'],
  ['seal flow straight with pressure', 'data', 'power: 0.8,', 'power: 1.0,', 'B'],
  ['seal flow barely grows with pressure', 'data', 'power: 0.8,', 'power: 0.2,', 'BC'],
  ['worn seals twice', 'data', 'worn: 1.5,', 'worn: 2,', 'B'],
  ['charge relief at 2,400', 'data', 'relief_psig: 2250,', 'relief_psig: 2400,', 'B'],
  ['charge relief never lifts', 'data', 'relief_psig: 2250,', 'relief_psig: 3500,', 'BC'],
  ['shut SL-9V calls nobody', 'data', 'standby_spill: 0.05,', 'standby_spill: -1,', 'BC'],
  ['spare booster called at 10 psig', 'data', 'standby_psig: 50, ', 'standby_psig: 10, ', 'B'],
  ['charge pumps need no suction', 'data', 'bare_gpm: [35, 140]', 'bare_gpm: [70, 140]', 'B'],
  ['pump flush doubled', 'data', 'flush_gpm: 2,', 'flush_gpm: 4,', 'B'],
  ['SL-6V feeds the port loop', 'aux', "alt: root2(K.make * p['SL-6V'], P - q.P)", "alt: root2(K.make * p['SL-6V'], P - q.Pp)", 'B'],
  ['makeup joins the wrong boiler', 'data', "makeup: 'port_outlet_head',", "makeup: 'stbd_outlet_head',", 'B'],
  ['isolation leaves SL-8V open', 'data', "'SL-8V': { s: 5, air: 'shut', iso: 1 }", "'SL-8V': { s: 5, air: 'shut' }", 'C'],
  ['reset taken with the signal in', 'aux', "if (st.now && st.now.signal) return 'signal'; ", '', 'C'],
  ['isolation does not latch', 'aux', 'if (n.signal && !st.iso.bypass) st.iso.shut = true;', 'st.iso.shut = n.signal && !st.iso.bypass;', 'C'],
  ['air valves need no air', 'aux', 'if (v.air) w = ', 'if (v.air && q.air > 2) w = ', 'C'],
  ['bed bypass shuts without air', 'data', "'PP-29V': { s: 5, air: 'open' }", "'PP-29V': { s: 5, air: 'shut' }", 'C'],
  ['SL-9V slow', 'data', "'SL-9V': { s: 10,", "'SL-9V': { s: 200,", 'CS'],
  ['losing air moves the switches', 'aux', 'if (v.air) w = ', 'if (v.air && q.air < 0.5) st.want[t] = 0; if (v.air) w = ', 'CG'],
  ['surge tank wider', 'data', 'ft3: 87, id_ft: 4,', 'ft3: 120, id_ft: 4.8,', 'C'],
  ['fresh water 8 gpm', 'data', 'fresh_gpm: 4,', 'fresh_gpm: 8,', 'C'],
  ['makeup valve too small', 'data', 'makeup_gpm: 50,', 'makeup_gpm: 22,', 'C'],
  ['boosters never cut off', 'data', 'cutoff_in: 5,', 'cutoff_in: -50,', 'C'],
  ['drain opens at 60 in', 'data', 'drain_in: [55, 47],', 'drain_in: [60, 47],', 'H'],
  ['a full tank does not pass on', 'aux', 'if (to.M >= room2) to = other;', '', 'H'],
  ['drain heat 1 % short', 'aux', 'to.H += dr * h * hT;', 'to.H += 0.99 * dr * h * hT;', 'H'],
  ['DK-21V stays shut', 'data', "'DK-20V', 'DK-21V', 'DK-32V'];", "'DK-20V', 'DK-32V'];", 'D'],
  ['emergency cooler 10 % better', 'data', 'rated_btuhr: 4e6,', 'rated_btuhr: 4.4e6,', 'D'],
  ['canned pump 200 gpm', 'data', 'pump_gpm: 240,', 'pump_gpm: 200,', 'D'],
  ['emergency cooler blind to temperature', 'aux', 'DKUA, T, q.sea_c)', 'DKUA, 260, q.sea_c)', 'D'],
  ['DK-20V does nothing', 'aux', "DK.cooler_gpm * p['DK-20V']", 'DK.cooler_gpm', 'D'],
  ['no sea pump needed', 'aux', "q.motor('DK-P1').running && ", '', 'D'],
  ['DK-P3 60 gal an hour', 'data', 'makeup_gph: 31,', 'makeup_gph: 60,', 'D'],
  ['its water from nowhere', 'aux', ' + (n.dk3_fresh ? n.dk3 : 0)', '', 'D'],
  ['spray share counted twice', 'aux', "add('dk_return', m - spray, ho)", "add('dk_return', m, ho)", 'D'],
  ['signal overrules the man', 'aux', 'if (q.start && !st.dk.was) ', 'if (q.start) ', 'D'],
  ['coil half', 'data', 'coil_gpm: 100,', 'coil_gpm: 50,', 'D'],
  ['acid half as strong', 'data', 'g_per_kg_pct: 0.3,', 'g_per_kg_pct: 0.6,', 'E'],
  ['acid not taken from its tank', 'aux', 's.acid -= w * h * c; ', '', 'E'],
  ['any amount of acid', 'data', 'most_lb: 400,', 'most_lb: 4000,', 'E'],
  ['cold acid still goes in', 'data', 'least_f: 150,', 'least_f: 100,', 'E'],
  ['beds let acid by', 'aux', 'if (pu.k.beds && ', 'if (!pu.k.beds && ', 'E'],
  ['oil held at 3,000', 'data', 'set_psig: 3075,', 'set_psig: 3000,', 'O'],
  ['spare oil pump called at 3,100', 'data', 'standby_psig: 2900,', 'standby_psig: 3100,', 'O'],
  ['one gallon of accumulators', 'data', 'header_gal: 10,', 'header_gal: 1,', 'O'],
  ['rod accumulators leak off', 'data', 'hold_s: 43200,', 'hold_s: 1000,', 'O'],
  ['a scram uses no oil', 'aux', 'o.share[r] - 1)', 'o.share[r] - 0)', 'O'],
  ['rods refill slowly', 'data', 'refill_gpm: 0.6,', 'refill_gpm: 0.05,', 'O'],
  ['gas loss of a rod unseen', 'aux', "o.gas[r] = 1 - f['gas_' + r];", 'o.gas[r] = 1;', 'O'],
  ['no low level trip', 'data', 'trip_in: 5,', 'trip_in: -1,', 'O'],
  ['oil motors hot in half an hour', 'data', 'fan_s: 3600', 'fan_s: 1800', 'O'],
  ['valves move by the step, not by time', 'aux', '-h / s, h / s)', '-0.1 / s, 0.1 / s)', 'G'],
  ['seal cooler heat not booked', 'aux', 'hBack -= Qs / back; B.kJ -= Qs * h;', 'hBack -= Qs / back;', 'G'],
  ['something kept outside the state', 'aux', 'st.now = n; st.t += h;', 'st.now = n; st.t += h; root.hid = (root.hid || 0) + 1; st.tank.gas *= 1 + 1e-9 * root.hid;', 'G'],
  ['losing seal water moves a switch', 'aux', 'if (!sealOn) { ', "if (!sealOn) { st.want['SL-9V'] = 0; ", 'GS'],
  ['a letdown valve takes any number', 'aux', "if (!(x >= 0 && x <= 1)) return 'position';", '', 'G'],
  ['booster cutoff sees the truth only', 'aux', "look(st, 'cutoff', lv)", 'lv', 'G'],
  ['hydrogen ten times', 'data', 'h2_psi_s: 0.02,', 'h2_psi_s: 0.2,', 'G'],
  ['backflush 15 gpm', 'data', 'flush_gpm: 30,', 'flush_gpm: 15,', 'G'],
  ['letdown heat not given to the cooling water', 'aux', "letdown: Math.max(0, kw('Q_letdown'))", 'letdown: 0', 'S'],
  ['no spare booster', 'aux', 'call(a); call(b);', '', 'BS'],
  ['canned pump not called', 'aux', "'DK-P2': st.dk.on }", "'DK-P2': false }", 'DS'],
  ['seal water told 30 C hot', 'aux', 'n.seal_c = T_h(hh, Math.max(hd.P, 1));', 'n.seal_c = T_h(hh, Math.max(hd.P, 1)) + 30;', 'K'],
  ['seal water priced at the tank\'s pressure', 'aux', 'n.seal_c = T_h(hh, Math.max(hd.P, 1));', 'n.seal_c = T_h(hh, 0.3);', 'K'],
  ['pump work not in the water', 'aux', 'hh = ws > 0 ? hT + (kWc + kWb) / ws : hT, back', 'hh = hT, back', 'K'],
  ['charge pump load a third', 'aux', '/ 0.9 / full, 0.2, 1.25)', '/ 0.9 / full / 3, 0.2, 1.25)', 'K'],
  ['load left blank without water', 'aux', 'n.charge > 0 ? clip(', 'true ? clip(', 'K'],
  ['spray heat half', 'aux', 'h: R.dk_spray ? R.dk_spray.h : 0', 'h: R.dk_spray ? R.dk_spray.h / 2 : 0', 'K'],
  ['spray not taken off the suction', 'aux', 'r(\'dk_suction\') - r(\'dk_spray\')', 'r(\'dk_suction\')', 'K'],
  ['makeup told 10 % low', 'aux', 'flows.push({ node: node, mdot: r(k), h: R[k].h, what: k })', 'flows.push({ node: node, mdot: r(k) * (k === \'makeup\' ? 0.9 : 1), h: R[k].h, what: k })', 'K'],
  ['seal water told 50 kJ/kg hot', 'aux', 'flows.push({ node: node, mdot: r(k), h: R[k].h, what: k })', 'flows.push({ node: node, mdot: r(k), h: R[k].h + (k === \'seal_in\' ? 50 : 0), what: k })', 'K'],
  ['leak at the seals not told', 'aux', 'from(N.seals, r(\'from_vessel\'), \'from_vessel\'); ', '', 'K'],
  ['leak at the seals not netted', 'aux', ' - r(\'from_vessel\'),      /*', ',      /*', 'K'],
  ['pump flush not netted', 'aux', ' + r(\'flush_port\') + r(\'flush_stbd\') + r(\'dk_makeup\')', ' + r(\'dk_makeup\')', 'K'],
  ['pump flush to the wrong loops', 'data', 'flush: [\'port_pump_leg\', \'stbd_pump_leg\']', 'flush: [\'stbd_pump_leg\', \'port_pump_leg\']', 'K'],
  ['emergency cooling draws from starboard', 'data', 'dk_suction: \'port_hot_reactor\'', 'dk_suction: \'stbd_hot_reactor\'', 'K'],
  ['emergency cooling returns to port', 'data', 'dk_return: \'stbd_cold_reactor\'', 'dk_return: \'port_cold_reactor\'', 'K'],
  ['seal water into the wrong place', 'data', 'seals: \'dead\'', 'seals: \'upper_plenum\'', 'K'],
  ['SL-6V into port', 'data', 'makeup_alt: \'stbd_cold_reactor\'', 'makeup_alt: \'port_cold_reactor\'', 'K'],
  ['PP-57V open on isolation', 'data', '\'PP-57V\': { s: 5, air: \'shut\', iso: 1 }', '\'PP-57V\': { s: 5, air: \'shut\' }', 'K'],
  ['PP-1V open on isolation', 'data', '\'PP-1V\': { s: 5, air: \'shut\', iso: 1 }', '\'PP-1V\': { s: 5, air: \'shut\' }', 'K'],
  ['PP-6V open on isolation', 'data', '\'PP-6V\': { s: 10, air: \'shut\', iso: 1 }', '\'PP-6V\': { s: 10, air: \'shut\' }', 'K'],
  ['PP-7V isolates fast', 'data', '\'PP-7V\': { s: 10, air: \'shut\', iso: 1, iso_s: 60 }', '\'PP-7V\': { s: 10, air: \'shut\', iso: 1 }', 'K'],
  ['emergency cooling valves need no power', 'aux', 'if (v.el && !q.el) return;', '', 'K'],
  ['makeup pump needs no power', 'aux', 'st.pump === \'on\' && q.waste', 'st.pump === \'on\'', 'K'],
  ['poison heater needs no power', 'aux', 'q.heater ? s.M * 4.2', 'true ? s.M * 4.2', 'K'],
  ['SL-10V gone', 'aux', 'if (Ps > Pr) boilTo(Pr, 1);', '', 'K'],
  ['the water\'s steam gives no pressure', 'aux', 'return gasP(st, vol) + W.P_sat(tankT(st));', 'return gasP(st, vol);', 'K'],
  ['boiling water still runs to the pumps', 'aux', 'suck = clip(gasP(st) / (TK.suction_psi * C.psi), 0, 1)', 'suck = 1', 'K'],
  ['boiled water not booked', 'aux', 'came(-x / h, W.h_g(P));', '', 'K'],
  ['spilled water not booked', 'aux', 'B.kg -= over; B.kJ -= over * hT;', '', 'K'],
  ['letdown told 2 % low', 'aux', "from(N.letdown, r('letdown'), 'letdown')", "from(N.letdown, 0.98 * r('letdown'), 'letdown')", 'K'],
  ['drain goes to T2 whatever is chosen', 'aux', 'var to = st.waste[st.drain_to]', 'var to = st.waste[\'PD-T2\']', 'K'],
  ['makeup comes from T2 whatever is chosen', 'aux', 'var wt = st.waste[st.from]', 'var wt = st.waste[\'PD-T2\']', 'K'],
  ['DK-17V not needed', 'aux', '&& p[\'DK-17V\'] > 0.5, w', '&& true, w', 'K'],
  ['canned pump gives no heat', 'data', 'pump_kW: 11,', 'pump_kW: 0,', 'K'],
  ['oil reset does nothing', 'aux', 'o.tripped = false; }', '}', 'K'],
  ['standby reset does nothing', 'aux', 'standby_reset: function (st, id) { delete st.calls[id]; }', 'standby_reset: function (st, id) { }', 'K'],
  ['a call outlives its switch', 'aux', 'if (sw !== undefined && sw !== \'auto\') delete st.calls[id]', 'if (false) delete st.calls[id]', 'K'],
  ['oil pump load constant', 'aux', '0.3 + 0.7 * (n.oil_pumps', '0.3 + 0 * (n.oil_pumps', 'K'],
  ['rod wait runs double', 'aux', 'st.seal_wait_s = Math.max(0, st.seal_wait_s - h)', 'st.seal_wait_s = Math.max(0, st.seal_wait_s - 2 * h)', 'K'],
  ['rod wait without end', 'data', 'wait_most_s: 14400', 'wait_most_s: 1e9', 'K'],
  ['seal heat not told', 'aux', 'seal: kw(\'Q_seal\') }', 'seal: 0 }', 'K'],
  ['low reliefs never lift', 'data', 'low_relief_psig: 60,', 'low_relief_psig: 600,', 'K'],
  ['low reliefs lift at 40', 'data', 'low_relief_psig: 60,', 'low_relief_psig: 40,', 'K'],
  ['header keeps its last pressure', 'aux', 'if (!(sup.charge > 0) && !(sum(r) > 0)) {', 'if (false) {', 'K'],
  ['no position means shut', 'aux', '(typeof p === \'string\' && p.trim()) ? +p : NaN;', 'true ? +p : NaN;', 'K'],
  ['any word stops the makeup pump', 'aux', 'makeup_pump: function (st, p) { if (word(p, \'start\', \'stop\')) return \'position\'; ', 'makeup_pump: function (st, p) { ', 'K']
];

console.log('\nNS Savannah reactor auxiliaries, spec 5.10, 5.11, 5.3, T8; EOP 1, 4, 5, 6, 7');
var t0 = Date.now(), rec = suite(load(SRC), true), failed = rec.filter(function (r) { return !r.ok; }).length, blind = 0, seen = {};
if (failed) console.log('\n  Faults not run: a red check would count as catching every one of them.');
else {
  console.log('\nFaults, and the checks each turns red');
  var todo = MUT.select(FAULTS);
  todo.forEach(function (m) {
    var src = { data: SRC.data, aux: SRC.aux }, parts = src[m[1]].split(m[2]), red;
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
