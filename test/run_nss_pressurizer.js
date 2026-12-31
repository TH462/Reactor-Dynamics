/* run_nss_pressurizer.js: gate for the NS Savannah's pressurizer and quench tank (engines/nss/nss_pressurizer.js), engine step 1, part D.
 *
 * The vessel alone, with the surge imposed. Limits are those of NSS_ENGINE_SPEC 5.5 and 11, or are marked [estimate], and were
 * written before the engine was run; the ship's numbers are retyped here, not read from the engine's data.
 * FIT: the number was used to set the engine, so it shows only that the build is right (11.0). "study" lines cannot fail.
 * A DECLARED MISS goes red if its value moves either way. After the clean run every fault in FAULTS is put into the source in turn:
 * each must turn a check red, and every check must be turned red by some fault.
 *
 * Run: node test/run_nss_pressurizer.js        (--no-mutations to skip the faults: forced non-zero, never a baseline)
 */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
require(path.join(ENG, 'pwr2', 'pwr2_water.js')); require(path.join(ENG, 'pwr2', 'pwr2_vtable.js'));
var W = globalThis.RD.pwr2.water;
function text(f) { return fs.readFileSync(path.join(ENG, 'nss', f), 'utf8').replace(/\r\n/g, '\n'); }
var SRC = { data: text('nss_data_pressurizer.js'), engine: text('nss_pressurizer.js') };
function load(data, engine) {
  var rt = { RD: { pwr2: globalThis.RD.pwr2 } }, tail = "(typeof globalThis !== 'undefined' ? globalThis : this)";
  [data, engine].forEach(function (s) { new Function('ROOT', s.split(tail).join('(ROOT)'))(rt); });
  return rt.RD.nss.pressurizer;
}
var PSI = 6.894757e-3, FT3 = 0.028316847, LBHR = 0.45359237 / 3600, GPM = 6.30901964e-5;
function g2(p) { return (p + 14.696) * PSI; }          /* psig to MPa */
function C(f) { return (f - 32) / 1.8; }
function psia(m) { return m / PSI; }
function psig(m) { return m / PSI - 14.696; }

function suite(Z, say) {
  var rec = [], ALL = [1, 1, 1, 1, 1];
  function ck(id, what, ok, val) { rec.push({ id: id, ok: !!ok }); if (say) console.log((ok ? '  pass  ' : '  FAIL  ') + id.padEnd(5) + what + ': ' + val); }
  function near(id, what, v, want, tol, unit) { ck(id, what, Math.abs(v - want) <= tol, n(v) + ' (' + want + ' +-' + tol + ' ' + unit + ')'); }
  function miss(id, what, v, was, tol, unit, limit, cause) {
    ck(id, what, Math.abs(v - was) <= tol, 'DECLARED MISS ' + n(v) + ' ' + unit + ', limit ' + limit + ' (held at ' + was + ' +-' + tol + '). ' + cause);
  }
  function note(id, what) { if (say) console.log('  study ' + id.padEnd(5) + what); }
  function n(v) { return Math.abs(v) >= 1000 ? v.toFixed(1) : Math.abs(v) < 1e-3 && v !== 0 ? v.toExponential(2) : v.toFixed(3); }

  /* ---- the vessel */
  near('G1', 'inside length', Z.GEOM.length_m / 0.0254, 134, 1, 'in');
  near('G2', 'steel', Z.GEOM.steel_kg / 0.45359237, 23000, 500, 'lb');                       /* as the spec rounds it */
  near('G3', 'level against volume at 27 in', (Z.volumeAtLevel(27.5) - Z.volumeAtLevel(26.5)) / FT3, 1.33, 0.01, 'ft3/in');
  near('G4', '62 ft3 of water stands at', Z.levelIn(62 * FT3), 27, 0.01, 'in');
  near('G5', '21 ft3 more stands at the high alarm', Z.levelIn(83 * FT3), 43, 0.5, 'in');
  near('G6', '34 ft3, which just covers the heaters, stands at the cutout', Z.levelIn(34 * FT3), 6, 0.5, 'in');
  [[68, 32], [500, 18], [600, 4]].forEach(function (r) {                                    /* record 37.2: read within about 2 in */
    var P = Math.max(W.P_sat(C(r[0])), g2(0)), lo = 0, hi = 75, i;
    for (i = 0; i < 40; i++) { var m = (lo + hi) / 2; if (Z.gaugeIn(m, C(r[0]), P) > 0) hi = m; else lo = m; }
    near('L' + r[0], 'gauge leaves 0 at ' + r[0] + ' F with a true level of', hi, r[1], 2, 'in');
  });
  near('L617', 'gauge at 617 F, true 27 in', Z.gaugeIn(27, C(617), W.P_sat(C(617))), 27, 0.05, 'in');

  /* ---- heaters */
  near('H1', 'five banks together', Z.BANK_KW.reduce(function (a, b) { return a + b; }, 0), 222, 1e-6, 'kW');
  (function () {
    function kW(h) { return Z.step(Z.create(), 0.1, { surge_kgs: 0, heaters: h }).heater_kW; }
    near('H2', 'bank 1 at half', kW([0.5]), 222 * 12 / 160 / 2, 1e-6, 'kW');
    ck('H3', 'banks 2 to 5 are on or off', kW([0, 0.4, 0.4, 0.4, 0.4]) === 0 && Math.abs(kW([0, 0, 0, 0, 0.6]) - 99.9) < 1e-6, n(kW([0, 0.4, 0.4, 0.4, 0.4])) + ' and ' + n(kW([0, 0, 0, 0, 0.6])) + ' kW (0 and 99.9)');
    function cut(l) { return Z.step(Z.create({ level_in: l, P_mpa: g2(1735) }), 0.1, { surge_kgs: 0 }).heater_cutout; }
    ck('H4', 'cutout flag below 6 in', cut(5.5) && !cut(6.5), 'at 5.5 in ' + cut(5.5) + ', at 6.5 in ' + cut(6.5));
  })();

  /* ---- T7 [fit]. Gauge read to 1 % of its wide scale, 1,400 to 2,400 psi */
  function idle(dt) { var s = Z.create({ P_mpa: g2(1720) }), r; for (var i = 0; i < 14400 / dt; i++) r = Z.step(s, dt, { surge_kgs: 0 }); return r; }
  var h496 = W.h_l(C(496), g2(1735)), h521 = W.h_l(C(521), 1750 * PSI);
  function spray(dt, frac) {                                     /* the rigid loop gives the spray and takes it back by the surge line */
    var s = Z.create({ P_mpa: g2(1700) }), r, sp = 0;
    for (var i = 0; i < 300 / dt; i++) { r = Z.step(s, dt, { surge_kgs: -sp, heaters: ALL, spray: 1, flow_frac: frac, h_cold: h496 }); sp = r.spray_kgs; }
    return r;
  }
  var a = idle(0.5), b = spray(0.1, 1), rho = W.rho_l(C(496), g2(1535));
  near('T7a', '[fit] heaters off, 1720 psig, after 4 h', psig(a.P), 1555, 10, 'psig');
  near('T7b', 'heat loss', a.loss_kW, 8, 1, 'kW');
  near('T7c', '[fit] full spray, all heaters on, 1700 psig, after 5 min', psig(b.P), 1535, 10, 'psig');
  ck('T7d', 'spray that does it', b.spray_kgs / rho / GPM >= 27 && b.spray_kgs / rho / GPM <= 35, n(b.spray_kgs / rho / GPM) + ' (27 to 35 gpm)');

  /* ---- the design surge: 21 ft3 of 521 F water at 1750 psia. "Over a minute or two": 90 s, and 60 and 120 */
  var kg = 21 * FT3 * W.rho_l(C(521), 1750 * PSI);
  function surge(o, T, dt) {
    var s = Z.create(Object.assign({ P_mpa: 1750 * PSI, h_hot: h521 }, o)), r, pk = 0;
    for (var i = 0; i < Math.round(T / dt); i++) { r = Z.step(s, dt, { surge_kgs: kg / T, h_hot: h521 }); pk = Math.max(pk, r.P); }
    return { peak: psia(pk), end: psia(r.P), level: r.level_in, lifts: r.safety_lifts, room: s.m_stm / W.rho_from_h(s.h_stm, s.P_ref) / FT3 };
  }
  var pk = {}; [60, 90, 120].forEach(function (T) {
    var r = pk[T] = surge({}, T, 0.1);
    ck('T6_' + T, 'design surge in ' + T + ' s, peak, no valve lifts', r.peak >= 1790 && r.peak <= 1945 && !r.lifts, n(r.peak) + ' psia, ' + r.lifts + ' lifts (1,790 to 1,945)');
  });
  var NONE = { wall: false, surface_s: Infinity, layer_s: Infinity, safety_shut: true }, MIXED = { wall: false, surface_s: 0, layer_s: 0, safety_shut: true };
  var no = surge(NONE, 90, 0.1), mx = surge(MIXED, 90, 0.1);
  ck('T6n', 'bound: nothing condenses, over the band', no.end > 1945, n(no.end) + ' psia (over 1,945)');
  near('T6m', 'bound: fully mixed, CHECK 1,609, under the band', mx.end, 1609, 10, 'psia');
  /* the paper's sum, steam alone along dh = v dP, but to the room the steam really has */
  var h = W.h_g(1750 * PSI), p = 1750 * PSI, m92 = 92 * W.rho_from_h(h, p);
  while (p < 17.9 && m92 / W.rho_from_h(h, p) > no.room) { h += 1 / W.rho_from_h(h, p); p += 0.001; }
  near('T6o', 'and that is steam squeezed to the ' + no.room.toFixed(1) + ' ft3 left to it', no.end, Math.round(psia(p)), 3, 'psia');
  miss('T6p', 'the same against CHECK', no.end, 2250.8, 2, 'psia', '2,267 +-10',
       'CHECK lets the steam lose all 21 ft3; the water below shrinks by 0.5 ft3 as pressure rises (T6o)');
  if (say) {
    note('T6', 'wall alone condensing, 90 s: ' + n(surge({ surface_s: Infinity, layer_s: Infinity, safety_shut: true }, 90, 0.1).peak) + ' psia; no wall: ' + n(surge({ wall: false }, 90, 0.1).peak));
    var q3 = surge({}, 3, 0.02); note('T6', 'all 21 ft3 in 3 s, as 26.3 can be read: ' + n(q3.peak) + ' psia, ' + q3.lifts + ' lifts');
    note('T6', 'with the bottom water mixing in 300 s and never: ' + n(surge({ layer_s: 300 }, 90, 0.1).peak) + ', ' + n(surge({ layer_s: Infinity }, 90, 0.1).peak));
  }

  /* ---- spray follows vessel flow */
  (function () {
    function one(d) { return Z.step(Z.create(), 0.1, Object.assign({ surge_kgs: 0, spray: 1, h_cold: h496 }, d)); }
    var full = one({ flow_frac: 1 }).spray_kgs, half = one({ flow_frac: 0.5 }).spray_kgs, off = one({ flow_frac: 0 }).spray_kgs;
    ck('S1', 'spray goes as vessel flow; no pumps, no spray', Math.abs(half / full - 0.5) < 1e-6 && off === 0, n(half / full) + ' of full at half flow, ' + off + ' at none');
    var x = one({ flow_frac: 0, spray_aux_kgs: 1, spray_aux_h: 200 });
    ck('S2', 'emergency cooling can spray with the pumps off', x.spray_cond_kgs > 0 && x.external_kg > 0.0999, n(x.spray_cond_kgs) + ' kg/s of steam condensed by 1 kg/s');
  })();

  /* ---- a rough ride: everything at once, books kept outside. Limits [estimate]: 1e-9 of the mass moved, 0.1 % of the heat */
  function ride(dt, T) {
    var s = Z.create(), E0 = Z.energy(s), m0 = s.m_pzr, q0 = s.quench.m, u0 = s.quench.U, M = 0, E = 0, gross = 0, moved = 0, qm = 0, qh = 0, r, bad = 0, lo = 1e9, hi = 0;
    for (var i = 0; i < T / dt; i++) {
      var t = i * dt, d = { surge_kgs: 6 * Math.sin(t / 90) + 2 * Math.sin(t / 7), h_hot: h521 + 60 * Math.sin(t / 200), h_cold: h496, flow_frac: 1,
        heaters: Math.sin(t / 60) > 0 ? ALL : [0], spray: Math.sin(t / 45) > 0.5 ? 1 : 0, relief: t % 400 > 380 ? 1 : 0 };
      r = Z.step(s, dt, d);
      var mm = (r.surge_kgs + r.spray_kgs - r.relief_kgs) * dt, e = (r.surge_kW + r.spray_kgs * h496 - r.relief_kgs * r.relief_h + r.heater_kW - r.loss_kW) * dt;
      M += mm; E += e; moved += Math.abs(mm); gross += Math.abs(e); qm += (r.relief_kgs - r.to_containment.kgs) * dt; qh += r.relief_kgs * r.relief_h * dt;
      if (!isFinite(r.P + r.level_in + r.surge_kgs) || r.beyond_model) bad++;
      lo = Math.min(lo, r.P); hi = Math.max(hi, r.P);
    }
    return { mass: (s.m_pzr - m0 - M) / moved, heat: (Z.energy(s) - E0 - E) / gross, tank: (s.quench.m - q0 - qm) / Math.max(qm, 1), tankH: (s.quench.U - u0 - qh) / Math.max(qh, 1),
             vented: r.to_containment.kgs, bad: bad, lo: psia(lo), hi: psia(hi), s: s, out: r };
  }
  [0.02, 0.5].forEach(function (dt) {
    var r = ride(dt, 700);
    ck('C1_' + dt, 'mass closes, dt ' + dt, Math.abs(r.mass) < 1e-9 && Math.abs(r.tank) < 1e-9 && !r.bad, n(r.mass) + ' vessel, ' + n(r.tank) + ' tank (1e-9); ' + n(r.lo) + ' to ' + n(r.hi) + ' psia');
    ck('C2_' + dt, 'heat closes, dt ' + dt, Math.abs(r.heat) < 1e-3 && Math.abs(r.tankH) < 1e-3, n(r.heat) + ' vessel, ' + n(r.tankH) + ' tank (1e-3)');
  });

  /* ---- solid, empty, and back */
  (function () {
    var s = Z.create(), r, t = 0, dt = 0.1, bad = 0, P0, m0, open = 0, shut = 1e9, was = false, lifts = 0, water = 0, peak = 0;
    function go(d) { r = Z.step(s, dt, Object.assign({ h_hot: h521 }, d)); t += dt; if (!isFinite(r.P + r.level_in) || r.beyond_model) bad++; }
    m0 = s.m_pzr; P0 = r = null;
    var s0 = Z.step(Z.create(), dt, { surge_kgs: 10, h_hot: h521 }), soft = (s0.P - g2(1735)) / 1;      /* MPa for 1 kg, with steam */
    /* fill, with PR-3V open so the steam can go */
    while (t < 4000 && !(r && r.water_solid)) go({ surge_kgs: 8, relief: r && r.P > g2(1900) ? 1 : 0 });
    var solidAt = t, lvl = r.level_in, frac = r.level_frac, since = 0, Pa = 0, hard = 0;
    for (var i = 0; i < 3000; i++) {                               /* a solid vessel pushed on by 1 kg/s: the spring valve answers */
      go({ surge_kgs: 1 }); peak = Math.max(peak, r.P);
      if (r.safety_open && !was) { open = Math.max(open, r.P); lifts++; } if (!r.safety_open && was) shut = Math.min(shut, r.P);
      if (r.safety_open && r.water_solid) water = Math.max(water, r.safety_kgs); was = r.safety_open;
      if (was) since = 0; else { if (!since) Pa = r.P; else hard = (r.P - Pa) / (since * dt); since++; }      /* MPa a kg while shut */
    }
    ck('W1', 'fills solid', r && solidAt < 4000 && frac > 0.9985, 'solid after ' + n(solidAt) + ' s at ' + n(lvl) + ' in, ' + n(100 * frac) + ' % full (99.9 is the flag\'s own line)');
    ck('W2', 'solid is stiff', hard > 20 * soft, n(hard / PSI) + ' psi per kg against ' + n(soft / PSI) + ' with steam (20 times [estimate])');
    ck('W3', 'solid: the safety cycles on water, nothing runs away', lifts > 1 && water > 0 && psig(peak) < 2100 && !bad, lifts + ' lifts, up to ' + n(water / LBHR) + ' lb/hr, peak ' + n(psig(peak)) + ' psig, ' + bad + ' bad steps');
    bad = 0;
    for (i = 0; i < 12000 && !r.emptied; i++) go({ surge_kgs: -8 });
    var e1 = r.emptied, L = r.level_in; for (i = 0; i < 300; i++) go({ surge_kgs: -0.3, heaters: ALL });
    ck('W4', 'empties; bare heaters heat nothing', e1 && L < -25 && r.heater_kW === 0 && r.heater_energized_kW > 221 && !bad, n(L) + ' in, ' + n(psia(r.P)) + ' psia, heaters ' + r.heater_kW + ' of ' + n(r.heater_energized_kW) + ' kW');
    for (i = 0; i < 6000 && r.level_in < 27; i++) go({ surge_kgs: 8 });
    ck('W5', 'fills again', !r.emptied && r.level_in >= 27 && !r.water_solid && !bad, n(r.level_in) + ' in, ' + n(psia(r.P)) + ' psia, ' + bad + ' bad steps');
  })();

  /* ---- valves */
  (function () {
    var s = Z.create(), r, was = false, open = null, shut = null, dt = 0.02, flow = 0;
    for (var i = 0; i < 40000 && shut === null; i++) {
      r = Z.step(s, dt, { surge_kgs: was ? 0 : 10, h_hot: h521 });
      if (r.safety_open && !was) { open = r.P; flow = r.safety_kgs; } if (!r.safety_open && was) shut = r.P; was = r.safety_open;
    }
    near('V1', 'safety opens', open === null ? 0 : psig(open), 2000, 2, 'psig'); near('V2', 'and passes', flow / LBHR, 18000, 360, 'lb/hr of steam');
    near('V3', 'reseats', shut === null ? 0 : psig(shut), 1890, 2, 'psig');
    function p(d) { return Z.step(Z.create({ P_mpa: g2(2000), safety_shut: true }), 0.02, Object.assign({ surge_kgs: 0 }, d)).pilot_kgs / LBHR; }
    ck('V4', 'PR-3V follows its position, and its block valve', Math.abs(p({ relief: 1 }) - 18000) < 360 && Math.abs(p({ relief: 0.5 }) / p({ relief: 1 }) - 0.5) < 0.01 && p({}) === 0 && p({ relief: 1, relief_block: 0 }) === 0,
       n(p({ relief: 1 })) + ' open, ' + n(p({ relief: 0.5 })) + ' half, ' + p({}) + ' with no order, ' + p({ relief: 1, relief_block: 0 }) + ' blocked (18,000 +-360)');
  })();

  /* ---- quench tank */
  (function () {
    /* hold the vessel at the safety's pressure, feed it steam, and let PR-3V pass its 18,000 lb/hr */
    var s = Z.create({ P_mpa: g2(2000), safety_shut: true }), r, dt = 0.1, lift = 0, pk = 0, m = 0, t0 = s.quench.level_in, first = s.quench.P;
    for (var i = 0; i < 6000; i++) {
      r = Z.step(s, dt, { P: g2(2000), h_hot: W.h_g(g2(2000)), relief: 1 }); pk = Math.max(pk, r.quench.P); m += r.to_containment.kgs * dt;
      if (!lift && r.to_containment.kgs + r.to_containment.air_kgs > 0) lift = i * dt;
      if (i * dt < 100 && i * dt > 99.85 && i * dt < 99.95 && say) note('Q', 'after 100 s: ' + n(psig(r.quench.P)) + ' psig, ' + n(r.quench.T_c * 1.8 + 32) + ' F');
    }
    near('Q1', 'at rest', psig(first), 0, 0.1, 'psig'); near('Q2', 'at rest, level', t0, 30.5, 0.1, 'in');
    miss('Q3', 'full discharge before its relief lifts', lift, QUENCH_LIFT, 5, 's', '300 at least (26.4)',
         '5 min is 1,500 lb of steam, and 60 ft3 of 100 F water boils at 50 psig after 900; squeezed air lifts the relief at 714');
    ck('Q4', 'relief holds it: peak', psig(pk) > 50 && psig(pk) < 56, n(psig(pk)) + ' psig (50 to 56), ' + n(m / 0.45359237) + ' lb of steam to containment in 10 min');
  })();

  /* ---- step size, 2 psi [estimate] */
  (function () {
    var p1 = surge({}, 90, 0.02).peak, p2 = surge({}, 90, 0.5).peak, s1 = psia(spray(0.02, 1).P), s2 = psia(spray(0.5, 1).P);
    ck('D1', 'design surge, dt 0.02, 0.1, 0.5', Math.abs(p1 - p2) < 2 && Math.abs(p1 - pk[90].peak) < 2, [p1, pk[90].peak, p2].map(n).join(', ') + ' psia (2)');
    ck('D2', 'spray test, dt 0.02, 0.1, 0.5', Math.abs(s1 - s2) < 2 && Math.abs(s1 - psia(b.P)) < 2, [s1, psia(b.P), s2].map(n).join(', ') + ' psia (2)');
  })();

  /* ---- the join to a pressure solve */
  (function () {
    var A = Z.create(), B = Z.create(), f = Z.seat(B), worst = 0, off = 0, i, mono = true, last = 0;
    for (i = 0; i < 600; i++) {
      var d = { h_hot: h521, h_cold: h496, flow_frac: 1, spray: i > 300 ? 1 : 0, heaters: ALL }, r = Z.step(A, 0.1, Object.assign({ surge_kgs: 3 * Math.sin(i / 40) }, d));
      off = Math.max(off, Math.abs(f(r.P) - f.held() - r.surge_kgs * 0.1)); var q = Z.step(B, 0.1, Object.assign({ P: r.P }, d));
      worst = Math.max(worst, Math.abs(q.surge_kgs - r.surge_kgs), Math.abs(q.surge_misfit_kW) / 1000);
      if (i === 300) B = Object.assign(B, JSON.parse(JSON.stringify(B)));                      /* a save and a load change nothing */
    }
    ck('J1', 'given the pressure, the vessel finds the same surge', worst < 1e-5 && off < 1e-6, n(worst) + ' kg/s, seat less held() ' + n(off) + ' kg');
    for (var p = 0.2; p < 17.5; p += 0.1) { var m = f(p); if (!(m > last)) mono = false; last = m; }
    ck('J2', 'kg held rises with pressure all the way, 0.2 to 17.5 MPa', mono, mono);
  })();
  return rec;
}
var QUENCH_LIFT = 142.8;

/* [what is broken, file, text found once, its replacement] */
var FAULTS = [
  ['vessel 160 ft3', 'data', "volume:    N(154,", "volume:    N(160,"],
  ['vessel 60 in across', 'data', "N(54, 'in'", "N(60, 'in'"],
  ['wall half as thick', 'data', "N(3.625,", "N(1.8,"],
  ['normal water 70 ft3', 'data', "N(62, 'ft3'", "N(70, 'ft3'"],
  ['level zero 1 in off', 'engine', "D.VESSEL.level_normal.value * C.inch;\n  function levelIn", "28 * C.inch;\n  function levelIn"],
  ['gauge law without its density', 'engine', "(W.rho_l(T, P) - W.rho_v_sat(Math.min(P, W.P_sat(T)))) / SPAN", "1"],
  ['gauge true at 500 F', 'data', "N(617, 'F'", "N(500, 'F'"],
  ['heaters 200 kW', 'data', "N(222, 'kW'", "N(200, 'kW'"],
  ['bank 1 on or off', 'engine', "(i === 0 ? p : p >= 0.5 ? 1 : 0)", "(p >= 0.5 ? 1 : 0)"],
  ['all banks smooth', 'engine', "(i === 0 ? p : p >= 0.5 ? 1 : 0)", "p"],
  ['cutout at 9 in', 'data', "cutout:    N(6,", "cutout:    N(9,"],
  ['heat loss doubled', 'data', "N(7.8, 'kW'", "N(15.6, 'kW'"],
  ['spray 20 gpm', 'data', "N(29, 'gpm'", "N(20, 'gpm'"],
  ['spray does not condense', 'engine', "Math.min(or0(ms * (hf - s[1])) / Math.max(pz.h_stm - hf, 1), pz.m_stm)", "0"],
  ['spray blind to flow', 'engine', "or0(drv.flow_frac) * D.SPRAY", "D.SPRAY"],
  ['no aux spray', 'engine', "aux = or0(drv.spray_aux_kgs)", "aux = 0"],
  ['surface never condenses', 'data', "surface_s: N(20,", "surface_s: N(1e9,"],
  ['surge water mixes at once', 'data', "layer_s:   N(600,", "layer_s:   N(0.01,"],
  ['surface option ignored', 'engine', "o.surface_s === undefined ? D.MIXING.surface_s.value : o.surface_s", "D.MIXING.surface_s.value"],
  ['steam not squeezed', 'engine', "if (pz.m_stm > 0) pz.h_stm += pz.v_stm * dP;", ""],
  ['steam loses no heat to water', 'engine', "pz.h_sat += e / pz.m_sat; }", "}"],
  ['steel gives, water does not take', 'engine', "pz.h_sat += qSat * dt / pz.m_sat;", ""],
  ['spray mass left out', 'engine', "addPool(pz, ms + c, (ms * s[1] + c * pz.h_stm) / (ms + c));", "addPool(pz, c, hf);"],
  ['relief not taken from the vessel', 'engine', "pz['m_' + key] -= (safe + pilot) * dt;", ""],
  ['tank loses a tenth', 'engine', "q.m += mdot * d; q.U", "q.m += 0.9 * mdot * d; q.U"],
  ['tank heat at half', 'engine', "q.U += mdot * h * d;", "q.U += 0.5 * mdot * h * d;"],
  ['never solid', 'engine', "pz.water_solid = !(pz.m_stm > 0 &&", "pz.water_solid = false && !(pz.m_stm > 0 &&"],
  ['water does not stiffen', 'engine', "if (pz.m_sat > 0) pz.h_sat += pz.v_sat * dP;", "if (pz.m_sat > 0) pz.h_sat += 60 * dP;"],
  ['safety never opens', 'engine', "pz.safety_open = true; pz.safety_lifts++;", ""],
  ['bare heaters heat', 'engine', "Q = kW * wetted", "Q = kW"],
  ['never empty', 'engine', "pz.emptied = pz.m_sub + pz.m_sat <= NUM.liq_floor_kg;", "pz.emptied = false;"],
  ['empty for good', 'engine', "pz.emptied = pz.m_sub + pz.m_sat <= NUM.liq_floor_kg;", "pz.emptied = pz.emptied || pz.m_sub + pz.m_sat <= NUM.liq_floor_kg;"],
  ['safety at 1900', 'data', "opens:     N(2000,", "opens:     N(1900,"],
  ['safety 12,000 lb/hr', 'data', "capacity:  N(18000, 'lb/hr', S", "capacity:  N(12000, 'lb/hr', S"],
  ['safety reseats at 1950', 'data', "N(1890,", "N(1950,"],
  ['block valve ignored', 'engine', "(drv.relief_block === undefined ? 1 : clip(+drv.relief_block, 0, 1))", "1"],
  ['tank warm at rest', 'engine', "q.air = (QT.P0 - ps)", "q.air = (1.5 * QT.P0 - ps)"],
  ['tank level 25 in', 'data', "N(30.5, 'in'", "N(25, 'in'"],
  ['tank half full', 'data', "N(60, 'ft3'", "N(30, 'ft3'"],
  ['tank relief at 100 psig', 'data', "N(50, 'psig'", "N(100, 'psig'"],
  ['surface rate linear and too quick', 'engine', "1 - Math.exp(-dt / tau)", "Math.min(1, 20 * dt)"],
  ['spray in kg a step', 'engine', "var ms = s[0] * dt,", "var ms = s[0] * 0.1,"],
  ['steel film explicit in dt', 'engine', "m = s.C[j] / dt", "m = s.C[j] / 0.1"],
  ['held() is stale', 'engine', "return pz.m_pzr; };", "return pz.m_liq; };"],
  ['seat uses the wrong room', 'engine', "if (slack >= 0) return sum + Math.min(slack * pz.rho_in", "if (slack >= 0) return sum - Math.min(slack * pz.rho_in"]
];

console.log('\nNS Savannah pressurizer and quench tank, spec 5.5, 11.3 T6 and T7\n');
var t0 = Date.now(), rec = suite(load(SRC.data, SRC.engine), true), failed = rec.filter(function (r) { return !r.ok; }).length, blind = 0, seen = {};
(function () {
  var Z = load(SRC.data, SRC.engine), s = Z.create(), i, t;
  for (i = 0; i < 20000; i++) Z.step(s, 0.02, { surge_kgs: Math.sin(i / 50), heaters: [0.5] });
  t = process.hrtime.bigint(); for (i = 0; i < 40000; i++) Z.step(s, 0.02, { surge_kgs: Math.sin(i / 50), heaters: [0.5] });
  console.log('  study cost ' + (Number(process.hrtime.bigint() - t) / 4e7).toFixed(1) + ' microseconds a step, its own pressure search included');
})();
if (failed) console.log('\n  Faults not run: a red check would count as catching every one of them.');
else {
  console.log('\nFaults, and the checks each turns red');
  var todo = MUT.select(FAULTS);
  todo.forEach(function (m) {
    var src = { data: SRC.data, engine: SRC.engine }, parts = src[m[1]].split(m[2]), red;
    if (parts.length !== 2) { blind++; console.log('  ERROR  text found ' + (parts.length - 1) + ' times: ' + m[0]); return; }
    src[m[1]] = parts.join(m[3]);
    try { red = suite(load(src.data, src.engine), false).filter(function (r) { return !r.ok; }).map(function (r) { return r.id; }); }
    catch (e) { red = []; console.log('  threw: ' + e.message); }
    red.forEach(function (id) { seen[id] = 1; });
    if (!red.length) blind++;
    console.log('  ' + (red.length ? 'caught ' : 'BLIND  ') + m[0].padEnd(36) + red.join(' '));
  });
  var never = todo.length === FAULTS.length ? rec.filter(function (r) { return !seen[r.id]; }).map(function (r) { return r.id; }) : [];
  if (never.length) console.log('  NEVER RED: ' + never.join(' '));
  blind += never.length;
  console.log('  ' + todo.length + ' faults, ' + blind + ' blind');
}
console.log('\n' + rec.length + ' checks, ' + failed + ' failed  (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
process.exit(failed || blind ? 1 : 0);
