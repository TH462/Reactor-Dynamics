/* run_nss_pressurizer.js: gate for the NS Savannah's pressurizer and quench tank (engines/nss/nss_pressurizer.js), engine step 1, part D.
 *
 * The vessel alone, with the surge imposed. Limits are those of NSS_ENGINE_SPEC 5.5 and 11, or are marked [estimate], and were
 * written before the engine was run; the ship's numbers are retyped here, not read from the engine's data.
 * FIT: the number was used to set the engine, so it shows only that the build is right (11.0). "study" lines cannot fail.
 * Corrected after the first run, each a mistake of mine and none to let the engine pass:
 *   W1   level over 104 in -> 99.85 % full by volume. The flag is set at 99.9 %, and that is 103.6 in; 104 could not be met
 *   W2   stiffness over the first 0.2 kg after the flag (it read -103 psi per kg: the last steam was collapsing) -> between lifts
 *   Q3, Q4  the vessel fed 521 F water, so it went solid and blew water: peak 216 psig -> fed steam: 52 psig. Q3 was 141 s, is 142.8
 *   T6n, T6p  one check at 2,267 +-10 (it read 2,250.8) -> T6n over the band, T6p the 2,267 as a declared miss, T6o its cause
 *   B1   round 1: steel within 3 C of saturation, a guess (it read 3.2) -> a hand sum, 25 % either way
 * A DECLARED MISS goes red if its value moves either way. After the clean run every fault in FAULTS is put into the source in turn:
 * each must turn a check red, and every check must be turned red by some fault.
 *
 * Run: node test/run_nss_pressurizer.js        (--no-mutations to skip the faults: forced non-zero, never a baseline)
 */
'use strict';
var fs = require('fs'), path = require('path'), MUT = require('./mut_flags.js');
var ENG = path.join(__dirname, '..', 'engines');
require(path.join(ENG, 'pwr2', 'pwr2_water.js')); require(path.join(ENG, 'pwr2', 'pwr2_vtable.js')); require(path.join(ENG, 'nss', 'nss_core.js'));
var W = globalThis.RD.pwr2.water, CORE = globalThis.RD.nss.core;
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
    /* after an 8 in insurge of 521 F water, in a minute */
    var s = Z.create(), r, i, m8 = 8 * 1.3254 * FT3 * W.rho_l(C(521), 1750 * PSI);
    for (i = 0; i < 600; i++) r = Z.step(s, 0.1, { surge_kgs: m8 / 60, h_hot: W.h_l(C(521), 1750 * PSI) });
    var P0 = r.P, q = JSON.parse(JSON.stringify(s)), off = JSON.parse(JSON.stringify(s)); q.wall = null; off.wall = null;
    var zb = Z.levelIn(q.m_sub / W.rho_from_h(q.h_sub, P0)) + 28.78, part = (zb - 10) / (28.78 + 5.87 - 10);     /* rods from 10 in to where 34 ft3 stands */
    q.layer_s = off.layer_s = q.surface_s = off.surface_s = 1e30;
    Z.step(q, 0.1, { P: P0, heaters: ALL }); Z.step(off, 0.1, { P: P0 });
    near('H5', 'share of the heat taken by the cold bottom water, by rod length', (q.h_sub - off.h_sub) * q.m_sub / 22.2, +part.toFixed(3), 0.01, 'of 222 kW');
    for (i = 0; i < 1800; i++) r = Z.step(s, 0.1, { surge_kgs: 0, heaters: ALL });
    ck('H6', 'all banks for 3 min after it raise the pressure', r.P > P0, n(psia(r.P - P0)) + ' psi');
    /* rods half bare: the share is of the length under water, not of the whole rod */
    s = Z.create({ level_in: -15 });
    for (i = 0; i < 600; i++) r = Z.step(s, 0.1, { surge_kgs: m8 * 10 / 8 / 60, h_hot: W.h_l(C(521), 1750 * PSI) });
    q = JSON.parse(JSON.stringify(s)); off = JSON.parse(JSON.stringify(s)); q.wall = off.wall = null; q.layer_s = off.layer_s = q.surface_s = off.surface_s = 1e30;
    zb = Z.levelIn(q.m_sub / W.rho_from_h(q.h_sub, r.P)) + 28.78; var zt = r.level_in + 28.78;
    var o7 = Z.step(q, 0.1, { P: r.P, heaters: ALL }); Z.step(off, 0.1, { P: r.P });
    ck('H7', 'level ' + n(r.level_in) + ' in, rods part bare: share and heat by the wet length',
       zt < 34 && zb > 11 && zb < zt - 2 && Math.abs((q.h_sub - off.h_sub) * q.m_sub / (o7.heater_kW * 0.1) - (zb - 10) / (zt - 10)) < 0.01 && Math.abs(o7.heater_kW / 222 - (zt - 10) / 24.65) < 0.01,
       n((q.h_sub - off.h_sub) * q.m_sub / (o7.heater_kW * 0.1)) + ' (' + n((zb - 10) / (zt - 10)) + ' +-0.01), ' + n(o7.heater_kW) + ' kW (' + n(222 * (zt - 10) / 24.65) + ')');
    function cut(l) { return Z.step(Z.create({ level_in: l, P_mpa: g2(1735) }), 0.1, { surge_kgs: 0 }).heater_cutout; }
    ck('H4', 'cutout flag below 6 in', cut(5.5) && !cut(6.5), 'at 5.5 in ' + cut(5.5) + ', at 6.5 in ' + cut(6.5));
  })();

  /* ---- T7 [fit]. Gauge read to 1 % of its wide scale, 1,400 to 2,400 psi */
  function idle(dt) { var s = Z.create({ P_mpa: g2(1720) }), r; for (var i = 0; i < 14400 / dt; i++) r = Z.step(s, dt, { surge_kgs: 0 }); return r; }
  var h496 = W.h_l(C(496), g2(1735)), h521 = W.h_l(C(521), 1750 * PSI);
  var LOOP_KG = 28300;                                          /* water of the primary outside the pressurizer, from the whole ship */
  function spray(dt, frac) {                                     /* the loop gives the spray and takes it back by the surge line; its own water swells as pressure falls */
    var s = Z.create({ P_mpa: g2(1700) }), r, sp = 0, P0 = g2(1700), P1 = P0, V = LOOP_KG / W.rho_l(C(508), P0), h508 = W.h_l(C(508), P0);
    for (var i = 0; i < 300 / dt; i++) { r = Z.step(s, dt, { surge_kgs: -sp + V * (W.rho_from_h(h508, P0) - W.rho_from_h(h508, P1)) / dt, h_hot: W.h_l(C(521), P0), heaters: ALL, spray: 1, flow_frac: frac, h_cold: h496 }); sp = r.spray_kgs; P0 = P1; P1 = r.P; }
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
  var film = surge({ surface_s: Infinity, layer_s: Infinity, safety_shut: true }, 90, 0.1).end;
  ck('T6w', 'the wall alone condenses steam', no.end - film > 30, n(film) + ' psia, ' + n(no.end - film) + ' under the bound (30 [estimate])');
  if (say) {
    note('T6', 'no wall, 90 s: ' + n(surge({ wall: false }, 90, 0.1).peak));
    var q3 = surge({}, 3, 0.02); note('T6', 'all 21 ft3 in 3 s, as 26.3 can be read: ' + n(q3.peak) + ' psia, ' + q3.lifts + ' lifts');
    note('T6', 'with the bottom water mixing in 300 s and never: ' + n(surge({ layer_s: 300 }, 90, 0.1).peak) + ', ' + n(surge({ layer_s: Infinity }, 90, 0.1).peak));
  }

  /* ---- spray follows vessel flow */
  (function () {
    function one(d) { return Z.step(Z.create(), 0.1, Object.assign({ surge_kgs: 0, spray: 1, h_cold: h496 }, d)); }
    var full = one({ flow_frac: 1 }).spray_kgs, half = one({ flow_frac: 0.5 }).spray_kgs, off = one({ flow_frac: 0 }).spray_kgs;
    ck('S1', 'spray goes as vessel flow; no pumps, no spray', Math.abs(half / full - 0.5) < 1e-6 && off === 0, n(half / full) + ' of full at half flow, ' + off + ' at none');
    /* external_kg against what the vessel gained beyond its surge */
    var bad = [], d3 = { spray: { spray: 1, flow_frac: 1 }, aux: { spray_aux_kgs: 1.3, spray_aux_h: 200 }, relief: { relief: 1 }, all: { spray: 1, flow_frac: 1, spray_aux_kgs: 1.3, spray_aux_h: 200, relief: 1 } };
    [0.1, 0.5].forEach(function (dt) { Object.keys(d3).forEach(function (k) {
      var s = Z.create(), m = s.m_pzr, r = Z.step(s, dt, Object.assign({ surge_kgs: 0.5, h_cold: h496 }, d3[k])), got = s.m_pzr - m - 0.5 * dt;
      var sum = r.spray_kg + r.spray_aux_kg - r.relief_kgs * dt;
      if (Math.abs(got - r.external_kg) > 1e-9 || Math.abs(got - sum) > 1e-9 || !(k === 'relief' ? got < -0.1 : got > 0.1 || k === 'all')) bad.push(k + ' ' + n(got) + ' against ' + n(r.external_kg));
    }); });
    ck('S3', 'external_kg is what crossed besides the surge: spray, aux, relief, all', !bad.length, bad.join('; ') || 'four cases at dt 0.1 and 0.5, within 1e-9 kg');
    ck('S4', 'nodes it asks for', Z.SPRAY_NODE === 'stbd_cold_reactor' && Z.SURGE_NODE === 'stbd_hot_reactor' && Z.AUX_NODE === 'port_hot_reactor', [Z.SPRAY_NODE, Z.SURGE_NODE, Z.AUX_NODE].join(', ') + ' (record 21.2)');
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
    ck('W3', 'solid: the safety cycles on water, nothing runs away', lifts > 1 && r.safety_lifts === lifts && water > 0 && psig(peak) < 2100 && !bad, r.safety_lifts + ' lifts counted, ' + lifts + ' seen, up to ' + n(water / LBHR) + ' lb/hr, peak ' + n(psig(peak)) + ' psig (2,100 [estimate]), ' + bad + ' bad steps');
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
    near('V1', 'safety opens', open === null ? 0 : psig(open), 2000, 2, 'psig, [estimate]'); near('V2', 'and passes', flow / LBHR, 18000, 360, 'lb/hr of steam, [estimate]');
    near('V3', 'reseats', shut === null ? 0 : psig(shut), 1890, 2, 'psig, [estimate]');
    function p(d) { return Z.step(Z.create({ P_mpa: g2(2000), safety_shut: true }), 0.02, Object.assign({ surge_kgs: 0 }, d)).pilot_kgs / LBHR; }
    ck('V4', 'PR-3V follows its position, and its block valve', Math.abs(p({ relief: 1 }) - 18000) < 360 && Math.abs(p({ relief: 0.5 }) / p({ relief: 1 }) - 0.5) < 0.01 && p({}) === 0 && p({ relief: 1, relief_block: 0 }) === 0,
       n(p({ relief: 1 })) + ' open, ' + n(p({ relief: 0.5 })) + ' half, ' + p({}) + ' with no order, ' + p({ relief: 1, relief_block: 0 }) + ' blocked (18,000 +-360)');
  })();

  /* ---- the valves on a solid vessel, by hand: the area from Napier's steam rule with its high pressure factor (lb/s = K P A / 70, psia
   * and in2), and the water as a jet that falls to its own flash pressure, G = sqrt(2 rho (P - Psat)). 5 % [estimate] */
  (function () {
    var p0 = 2014.696, K = (0.1906 * p0 - 1000) / (0.2292 * p0 - 1061), A = 18000 / 3600 * 70 / (K * p0) * 0.0254 * 0.0254, Tw = C(500), hw = W.h_l(Tw, g2(2000));
    function jet(P) { return A * Math.sqrt(2 * W.rho_l(Tw, P) * (P - W.P_sat(Tw)) * 1e6); }
    function pFor(F) { return W.P_sat(Tw) + F * F / (A * A * 2 * W.rho_l(Tw, g2(2000)) * 1e6); }
    /* full of 500 F water, with the crumbs that a hot insurge keeps leaving at the top: 0.3 kg of steam, 5 g of pool */
    function full(P, o) {
      var s = Z.create(Object.assign({ P_mpa: P, level_in: 200, h_hot: hw }, o)); s.h_sub = hw; s.m_sub = 0.997 * Z.GEOM.V_m3 * W.rho_l(Tw, P);
      s.m_sat = 0.005; s.m_stm = 0.3; s.h_stm = W.h_g(P); Z.step(s, 1e-6, { P: P, h_hot: hw }); return s;
    }
    [['W7', 'safety', 14, {}, {}], ['W8', 'PR-3V', 11, { safety_shut: true }, { relief: 1 }]].forEach(function (v) {
      var P = g2(2050), out = [0.02, 0.1, 0.5].map(function (dt) {
        var s = full(P, v[3]), kg = 0, r; for (var i = 0; i < Math.round(1 / dt); i++) { r = Z.step(s, dt, Object.assign({ P: P, h_hot: hw }, v[4])); kg += r.relief_kgs * dt; } return kg;
      });
      /* the crumbs pass at the steam rate, or near it, and the water has the rest of the second */
      var t = 0.3 / (18000 * LBHR), hand = 0.3 + (1 - t) * jet(P);
      ck(v[0], v[1] + ' on a solid vessel: kg in 1 s, dt 0.02, 0.1, 0.5', out.every(function (k) { return Math.abs(k / hand - 1) < 0.05 && Math.abs(k / out[0] - 1) < 0.02; }), out.map(n).join(', ') + ' (' + n(hand) + ' by hand +-5 %, alike in 2 %)');
      /* steam and water leave in the same step: each must be priced at its own heat, in the vessel's books and in the tank's */
      var sE = full(P, v[3]), E = Z.energy(sE), U = sE.quench.U, e = 0, u = 0, rE;
      for (var j = 0; j < 2; j++) { rE = Z.step(sE, 0.5, Object.assign({ P: P, h_hot: hw }, v[4])); u += rE.relief_kgs * rE.relief_h * 0.5; e += (rE.surge_kW - rE.loss_kW) * 0.5; }
      ck(v[0] + 'e', v[1] + ', steam then water in one step: heat closes', u > 1000 && Math.abs(Z.energy(sE) - E - e + u) < 1e-3 * u && Math.abs(sE.quench.U - U - u) < 1e-3 * u,
         'off by ' + n((Z.energy(sE) - E - e + u) / u) + ' vessel, ' + n((sE.quench.U - U - u) / u) + ' tank (1e-3 of ' + n(u) + ' kJ)');
      var end = [0.02, 0.1, 0.5].map(function (dt) {
        var s = full(g2(2010), v[3]), r; for (var i = 0; i < Math.round(25 / dt); i++) r = Z.step(s, dt, Object.assign({ surge_kgs: v[2], h_hot: hw }, v[4])); return psia(r.P);
      }), want = psia(pFor(v[2]));
      ck(v[0] + 'p', v[1] + ' holds ' + v[2] + ' kg/s of insurge at', end.every(function (p) { return Math.abs(p / want - 1) < 0.05 && Math.abs(p - end[0]) < 5; }), end.map(n).join(', ') + ' psia (' + n(want) + ' by hand +-5 %, alike in 5 psi)');
    });
    /* the ride that found it: 4 kg/s of 640 F water until the hot pool is spent. It climbed to the end of the water table, 2,610.7 */
    [['W9', 'safety', {}], ['W9r', 'PR-3V', { safety_shut: true }]].forEach(function (v) {
      var s = Z.create(Object.assign({ level_in: 85 }, v[2])), h = W.h_l(C(640), g2(1900)), pk = 0, qk = 0, low = 1e9, r, i;
      for (i = 0; i < 2400; i++) { r = Z.step(s, 0.5, { surge_kgs: 4, h_hot: h, relief: v[1] === 'PR-3V' && s.P_ref > g2(1900) ? 1 : 0 }); pk = Math.max(pk, r.P); qk = Math.max(qk, r.quench.P); if (r.relief_kgs > 0) low = Math.min(low, r.relief_kgs); }
      ck(v[0], v[1] + ', 4 kg/s of 640 F water for 20 min', psia(pk) < 2100 && low > 18000 * LBHR && s.m_sat < 1 && s.m_sub > 2500, 'peak ' + n(psia(pk)) + ' psia (2,100 [estimate]), least flow ' + n(low) + ' kg/s (2.268, its rating of steam), ' + n(s.m_sub) + ' kg below');
      ck(v[0] + 'q', 'and the quench tank, full of hot water by then, stays near its setting', psig(qk) > 50 && psig(qk) < 60 && r.quench.level_in > 60, 'peak ' + n(psig(qk)) + ' psig (50 to 60 [estimate]), ' + n(r.quench.level_in) + ' in');
    });
    /* the quench tank's own relief, tank full to the top: what comes in goes out, near the setting, and no more is held than fits */
    [0.02, 0.1, 0.5].forEach(function (dt) {
      var P = g2(2000), s = Z.create({ P_mpa: P, level_in: 200, safety_shut: true, h_hot: hw }), q = s.quench, r, i, pk = 0, m = 0, into = 0, hIn = 0, hOut = 0;
      q.T = C(100); q.air = 0.01; q.m = 0.998 * 135 * FT3 * W.rho_l_sat(q.T); q.U = q.m * W.h_l_sat(q.T); var m0 = q.m, u0 = q.U, fit = 0;
      for (i = 0; i < Math.round(15 / dt); i++) {
        r = Z.step(s, dt, { P: P, h_hot: hw, relief: 1 }); into += r.relief_kgs * dt; m += r.to_containment.kgs * dt; hIn += r.relief_kgs * r.relief_h * dt; hOut += r.to_containment.kgs * W.h_l_sat(q.T) * dt;
        pk = Math.max(pk, r.quench.P); fit = Math.max(fit, q.m / (135 * FT3 * W.rho_l_sat(q.T)));
      }
      ck('Q6_' + dt, 'full tank, water discharge, dt ' + dt, psig(pk) < 60 && psig(pk) > 49.9 && fit < 1.0001 && Math.abs(m0 + into - m - q.m) < 1e-6 * into && m > 0.9 * into && Math.abs(q.U - u0 - hIn + hOut) < 0.01 * hIn,
         'peak ' + n(psig(pk)) + ' psig (50 to 60 [estimate]), ' + n(fit) + ' of what fits (1), ' + n(into) + ' kg in, ' + n(m) + ' out as water, heat off by ' + n((q.U - u0 - hIn + hOut) / hIn) + ' (0.01)');
    });
    /* both valves blowing 600 F water at 2,050 psig, twice what the tank's relief is rated for: the pressure finds the flow */
    var part = [], q7 = [0.1, 0.5].map(function (dt) {
      var P = g2(2050), h = W.h_l(C(600), P), s = Z.create({ P_mpa: P, level_in: 200, wall: false, h_hot: h }), pk = 0; s.h_sat = h;
      for (var i = 0; i < Math.round(300 / dt); i++) { var r = Z.step(s, dt, { P: P, h_hot: h, relief: 1 }); pk = Math.max(pk, r.quench.P); part.push(r.pilot_kgs / r.relief_kgs, 1 - r.safety_kgs / r.relief_kgs); } return psig(pk);
    });
    ck('Q7', 'both valves on hot water for 5 min: the tank peaks at, dt 0.1, 0.5', q7[0] > 60 && q7[0] < 150 && Math.abs(q7[0] - q7[1]) < 1, q7.map(n).join(', ') + ' psig (60 to 150 [estimate], alike in 1)');
    var lo7 = Math.min.apply(null, part), hi7 = Math.max.apply(null, part);
    ck('Q7s', 'PR-3V and the safety, rated alike, share it', lo7 > 0.499 && hi7 < 0.501, 'PR-3V has ' + n(lo7) + ' to ' + n(hi7) + ' of the flow (0.5 +-0.001)');
    /* cooler water, 300 F, into a full tank near 300 F: more is pushed out than the relief passes at its setting. Its area by Napier, 69.7 psia */
    var Aq = 10 * 70 / 69.696 * 0.0254 * 0.0254, q8 = [0.05, 0.5].map(function (dt) {
      var P = g2(2050), h = W.h_l(C(300), P), s = Z.create({ P_mpa: P, level_in: 200, wall: false, h_hot: h }), q = s.quench, worst = 0, k = 0; s.h_sat = h;
      q.T = 145; q.air = 0; q.m = 0.998 * 135 * FT3 * W.rho_l_sat(q.T); q.U = q.m * W.h_l_sat(q.T);
      for (var i = 0; i < Math.round(40 / dt); i++) {
        var r = Z.step(s, dt, { P: P, h_hot: h, relief: 1 }), v = r.to_containment, p = psig(r.quench.P);
        if (v.kgs > 0 && Math.abs(v.h / W.h_l_sat(q.T) - 1) < 0.02) { k++; worst = Math.max(worst, v.kgs / (Aq * Math.min(1, Math.max(1e-9, (p - 50) / 5)) * Z.criticalFlux(v.h, r.quench.P))); }
      }
      return k > 20 ? worst : NaN;
    });
    ck('Q8', 'full tank, both valves on 300 F water: what is pushed out over what the relief passes at the pressure shown, dt 0.05, 0.5', q8.every(function (x) { return x > 0.9 && x < 1.05; }), q8.map(n).join(', ') + ' (0.9 to 1.05 [estimate])');
  })();

  /* ---- quench tank */
  (function () {
    /* hold the vessel at the safety's pressure, feed it steam, and let PR-3V pass its 18,000 lb/hr */
    var s = Z.create({ P_mpa: g2(2000), safety_shut: true }), r, dt = 0.1, lift = 0, pk = 0, m = 0, Hin = 0, Hout = 0, U0 = s.quench.U, hv = 0, t0 = s.quench.level_in, first = s.quench.P;
    for (var i = 0; i < 6000; i++) {
      r = Z.step(s, dt, { P: g2(2000), h_hot: W.h_g(g2(2000)), relief: 1 }); pk = Math.max(pk, r.quench.P); m += r.to_containment.kgs * dt;
      Hin += r.relief_kgs * r.relief_h * dt; Hout += (r.to_containment.kgs * r.to_containment.h + r.to_containment.air_kgs * (1.005 * r.quench.T_c + 78.4)) * dt; hv = r.to_containment.h;
      if (!lift && r.to_containment.kgs + r.to_containment.air_kgs > 0) lift = i * dt;
      if (i * dt < 100 && i * dt > 99.85 && i * dt < 99.95 && say) note('Q', 'after 100 s: ' + n(psig(r.quench.P)) + ' psig, ' + n(r.quench.T_c * 1.8 + 32) + ' F');
    }
    near('Q1', 'at rest', psig(first), 0, 0.1, 'psig'); near('Q2', 'at rest, level', t0, 30.5, 0.1, 'in');
    miss('Q3', 'full discharge before its relief lifts', lift, QUENCH_LIFT, 5, 's', '300 at least (26.4)',
         '5 min is 1,500 lb of steam, and 60 ft3 of 100 F water boils at 50 psig after 900; squeezed air lifts the relief at 714. No allowed change of inputs reaches 300: 227 s at most');
    ck('Q4', 'relief holds it: peak', psig(pk) > 50 && psig(pk) < 56, n(psig(pk)) + ' psig (50 to 56 [estimate]), ' + n(m / 0.45359237) + ' lb of steam to containment in 10 min');
    ck('Q5', 'the vent carries steam\'s own heat, and the tank\'s heat closes over it', Math.abs(hv / W.h_g(r.quench.P) - 1) < 0.01 && Math.abs(s.quench.U - U0 - Hin + Hout) < 1e-3 * Hin, n(hv) + ' kJ/kg (' + n(W.h_g(r.quench.P)) + ' +-1 %), off by ' + n((s.quench.U - U0 - Hin + Hout) / Hin) + ' (1e-3)');
  })();

  /* ---- step size, 2 psi [estimate] */
  (function () {
    var p1 = surge({}, 90, 0.02).peak, p2 = surge({}, 90, 0.5).peak, s1 = psia(spray(0.02, 1).P), s2 = psia(spray(0.5, 1).P);
    ck('D1', 'design surge, dt 0.02, 0.1, 0.5', Math.abs(p1 - p2) < 2 && Math.abs(p1 - pk[90].peak) < 2, [p1, pk[90].peak, p2].map(n).join(', ') + ' psia (2)');
    ck('D2', 'spray test, dt 0.02, 0.1, 0.5', Math.abs(s1 - s2) < 2 && Math.abs(s1 - psia(b.P)) < 2, [s1, psia(b.P), s2].map(n).join(', ') + ' psia (2)');
  })();

  /* ---- steel */
  (function () {
    /* by hand: a deep wall under a surface cooling at an even rate gives q = 2 k rate sqrt(t / (pi alpha)); its first 1.5 mm and
     * Jens and Lottes at the face are then what keeps the steel over saturation */
    var s = Z.create(), r, boil = 0, i, P0 = g2(1735);
    for (i = 0; i < 200; i++) { r = Z.step(s, 0.1, { P: P0 - i * 0.01, h_hot: h521 }); boil = Math.max(boil, r.wall_boil_kgs); }
    var over = s.wall[1][0] - W.T_sat(r.P), qw = 2 * 43.5 * (W.T_sat(P0) - W.T_sat(r.P)) / 20 * Math.sqrt(20 / (Math.PI * 43.5 / (7849 * 569.4)));
    var hand = qw * 0.0015 / 43.5 + 25 * Math.pow(qw / 1e6, 0.25) * Math.exp(-r.P / 6.2);
    ck('B1', 'as pressure falls the steel boils the water beside it', boil > 0 && Math.abs(over / hand - 1) < 0.25, n(boil) + ' kg/s, first 3 mm of steel ' + n(over) + ' C over saturation (' + n(hand) + ' by hand, +-25 % [estimate])');
    /* up the shell: the outer layer of the slice over a hot one, against k dT t / (rho cp dz^2) */
    var a = Z.create(), b = Z.create(), dz = 134.2 / 10 * 0.0254; a.wall[4] = a.wall[4].map(function (t) { return t + 50; });
    for (i = 0; i < 100; i++) { Z.step(a, 0.1, { surge_kgs: 0 }); Z.step(b, 0.1, { surge_kgs: 0 }); }
    var up = a.wall[5][4] - b.wall[5][4], want = 43.5 * 50 * 10 / (7849 * 569.4 * dz * dz);
    near('B2', 'heat goes up the shell, C in 10 s', up, +want.toFixed(4), 0.1 * want, 'C, 10 % [estimate]');
    function loss(d) { return Z.step(Z.create(), 0.1, Object.assign({ surge_kgs: 0 }, d)).loss_kW; }
    var Ts = W.T_sat(P0);
    near('B3', 'loss follows the air: 200 F against 120 F', loss({ T_air_c: C(200) }) / loss({}), +((Ts - C(200)) / (Ts - C(120))).toFixed(4), 0.005, '');
  })();

  /* ---- a solid vessel turns over only with the hotter water below */
  (function () {
    function left(h) {
      var s = Z.create({ P_mpa: 400 * PSI, level_in: 200, wall: false, h_hot: h }), r, i, m;
      for (i = 0; i < 100; i++) r = Z.step(s, 0.1, { surge_kgs: 1, h_hot: h });
      m = s.m_sub; for (i = 0; i < 1200; i++) r = Z.step(s, 0.5, { surge_kgs: 0, h_hot: h });
      return r.water_solid ? s.m_sub / m : NaN;
    }
    var hot = left(1100), cold = left(700);
    ck('W6', 'solid: hot bottom water turns over, cold lies still, 600 s', Math.abs(hot - Math.exp(-1)) < 0.02 && Math.abs(cold - 1) < 0.02, n(hot) + ' and ' + n(cold) + ' of it left (0.368, 1, +-0.02)');
  })();

  /* ---- surge line */
  (function () {
    var one = 2 * FT3 * W.rho_l(C(508), g2(1735)), s = Z.create(), r, i;
    for (i = 0; i < 100; i++) r = Z.step(s, 0.1, { surge_kgs: one / 10, h_hot: h521 });
    var part = (r.T_surge_c - C(508)) / (C(521) - C(508)); for (i = 0; i < 900; i++) r = Z.step(s, 0.1, { surge_kgs: one / 10, h_hot: h521 });
    ck('U1', 'its gauge follows the hot leg as it is swept', Math.abs(part - 0.632) < 0.03 && Math.abs(r.T_surge_c - C(521)) < 0.3, n(part) + ' of the way after one filling (0.632), ' + n(r.T_surge_c * 1.8 + 32) + ' F after ten (521)');
    s = Z.create({ wall: false }); var E = Z.energy(s), h = s.h_line; r = Z.step(s, 0.5, { surge_kgs: -3 * one / 0.5 });
    var owed = -3 * one * h - (Z.energy(s) - E), Tb = r.T_surge_c;
    ck('U2', 'three fillings out in a step: the heat the loop did not book is reported, the line is left at the pool\'s', owed > 1000 && Math.abs(r.surge_misfit_kJ / owed - 1) < 0.02 && Math.abs(Tb - r.T_pool_c) < 2, n(r.surge_misfit_kJ) + ' kJ (' + n(owed) + ' +-2 %), line ' + n(Tb) + ' C, pool ' + n(r.T_pool_c));
    s = Z.create({ wall: false }); E = Z.energy(s); r = Z.step(s, 0.5, { surge_kgs: 6, h_hot: h521, surge_kJ: 3 * h521 + 100 });
    ck('U3', 'given surge_kJ, the vessel takes exactly what the loop booked', Math.abs(r.surge_kW * 0.5 - 3 * h521 - 100) < 1e-6 && Math.abs(Z.energy(s) - E - 3 * h521 - 100) < 1, n(Z.energy(s) - E) + ' kJ (' + n(3 * h521 + 100) + ' +-1)');
    function room(d) { var s = Z.create(); Z.step(s, 0.1, Object.assign({ P: g2(1735) }, d)); return Z.step(s, 0.1, { P: g2(1760) }).surge_kgs * 0.1; }
    ck('U4', 'a hot leg nearly dry gives no more than it has', room({}) > 5 && Math.abs(room({ surge_avail_kg: 1 }) - 1) < 1e-9, n(room({})) + ' kg freely, ' + n(room({ surge_avail_kg: 1 })) + ' of 1 kg');
  })();

  /* ---- the join to a pressure solve */
  /* the assembler's recipe on one node of primary water in the ship's own core, dt changing with the spray valve */
  (function () {
    var s = Z.create(), sys = CORE.createSystem({ P: g2(1735), nodes: [{ id: 'loop', V: 30, h: h496 }], extraMass: Z.seat(s) });
    var M0 = sys.M_total, owed = 0, gone = 0, sprayed = 0, worst = 0, split = 0, r, i, t = 0;
    while (t < 60) {
      var on = t % 10 < 5, dt = on ? 0.02 : 0.5;
      CORE.step(sys, dt, { flows: [], heats: {}, sources: owed ? [{ node: 'loop', mdot: -owed / dt, h: sys.nodes[0].h }] : [] });
      r = Z.step(s, dt, { P: sys.P, h_hot: sys.nodes[0].h, h_cold: sys.nodes[0].h, flow_frac: 1, spray: on ? 1 : 0, heaters: ALL, relief: t > 40 && t < 41 ? 1 : 0 });
      sys.M_total += r.external_kg; owed = r.spray_kg; sprayed += r.spray_kg; gone += r.relief_kgs * dt; t += dt;
      worst = Math.max(worst, Math.abs(sys.M_total - owed + gone - M0));
      split = Math.max(split, Math.abs(sys.nodes[0].V * W.rho_from_h(sys.nodes[0].h, sys.P) + s.m_pzr - sys.M_total));
    }
    ck('J3', 'the recipe keeps the plant\'s water, dt 0.02 spraying and 0.5 not', worst < 1e-6 && split < 0.5 && sprayed > 30 && gone > 1, n(worst) + ' kg (1e-6) with ' + n(sprayed) + ' sprayed and ' + n(gone) + ' relieved; loop and vessel against the core ' + n(split) + ' kg (0.5 [estimate])');
  })();
  (function () {
    var A = Z.create(), B = Z.create(), f = Z.seat(B), worst = 0, off = 0, i, mono = true, last = 0;
    for (i = 0; i < 600; i++) {
      var d = { h_hot: h521, h_cold: h496, flow_frac: 1, spray: i > 300 ? 1 : 0, heaters: ALL }, r = Z.step(A, 0.1, Object.assign({ surge_kgs: 3 * Math.sin(i / 40) }, d));
      off = Math.max(off, Math.abs(f(r.P) - f.held() - r.surge_kgs * 0.1)); var q = Z.step(B, 0.1, Object.assign({ P: r.P }, d));
      worst = Math.max(worst, Math.abs(q.surge_kgs - r.surge_kgs), Math.abs(q.surge_misfit_kJ) / 100);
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
  ['heat loss doubled', 'data', "N(8.15, 'kW'", "N(16.3, 'kW'"],
  ['spray 20 gpm', 'data', "N(31, 'gpm'", "N(20, 'gpm'"],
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
  ['relief not taken from the vessel', 'engine', "pz['m_' + k] = all ? 0 : m - kg;", ""],
  ['a valve draws one region a step', 'engine', "left = all ? left - m / g : 0;", "left = 0;"],
  ['water under steam gets a whole step', 'engine', "left = all ? left - m / g : 0;", "left = all ? left : 0;"],
  ['PR-3V does not draw', 'engine', "A_n = A_s + pos * areas().relief", "A_n = A_s"],
  ['water at the steam rate', 'engine', "criticalFlux(pz['h_' + k], P) * A_n", "criticalFlux(hg, P) * A_n"],
  ['outflow priced at the top region', 'engine', "if (gone > 0) hR = H_gone / (gone * dt);", ""],
  ['all flow credited to the safety', 'engine', "safe = gone * A_s / A_n;", "safe = A_s > 0 ? gone : 0;"],
  ['full tank vents water at steam\'s heat', 'engine', "var hW = wet ? W.h_l_sat(q.T) : W.h_g(ps)", "var hW = W.h_g(ps)"],
  ['full tank pushed at its opening pressure', 'engine', "q.P = pushedTo(W.h_l_sat(q.T), q.P, w / d);", "q.P = Math.max(q.P, QT.open);"],
  ['full tank keeps what comes in', 'engine', "push = over > w;", "push = false;"],
  ['tank relief blind to pressure and water', 'engine', "* areas().quench * criticalFlux(h, P) : 0;", "* areas().quench * criticalFlux(W.h_g(QT.full), QT.full) : 0;"],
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
  ['all heat to the bottom layer', 'engine', "if (!(pz.m_sat > NUM.liq_floor_kg)) low = pz.m_sub > 0 ? 1 : 0;", "low = pz.m_sub > 0 ? 1 : 0;"],
  ['no heat to the bottom layer', 'engine', "if (!(pz.m_sat > NUM.liq_floor_kg)) low = pz.m_sub > 0 ? 1 : 0;", "low = 0;"],
  ['relief added to external_kg', 'engine', "(loopSpray + aux - gone) * dt", "(loopSpray + aux + gone) * dt"],
  ['spray left out of external_kg', 'engine', "(loopSpray + aux - gone) * dt", "(aux - gone) * dt"],
  ['aux left out of external_kg', 'engine', "(loopSpray + aux - gone) * dt", "(loopSpray - gone) * dt"],
  ['spray owed as a rate', 'engine', "spray_kg: loopSpray * dt,", "spray_kg: loopSpray * 0.1,"],
  ['aux owed as a rate', 'engine', "spray_aux_kg: aux * dt,", "spray_aux_kg: aux * 0.1,"],
  ['heat split over the whole rod', 'engine', "(Math.min(zTop, Z_ROD[1]) - Z_ROD[0])", "(Z_ROD[1] - Z_ROD[0])"],
  ['spray reported 10 % high', 'engine', "spray_kgs: loopSpray,", "spray_kgs: 1.1 * loopSpray,"],
  ['spray from the port leg', 'data', "'stbd_cold_reactor'", "'port_cold_reactor'"],
  ['surge from the port leg', 'data', "'stbd_hot_reactor'", "'port_hot_reactor'"],
  ['misfit always 0', 'engine', "surge_misfit_kJ: booked - H_line", "surge_misfit_kJ: 0"],
  ['line keeps its heat when emptied', 'engine', "H_line = f2 < -dm ? -f2 * pz.h_line + (dm + f2) * (H_surge / dm) : booked;", "H_line = H_surge;"],
  ['line never mixes', 'engine', "pz.h_line += (H_line - H_surge) / pz.m_line;", ""],
  ['surge_kJ ignored', 'engine', "isFinite(drv.surge_kJ) ? +drv.surge_kJ : ", ""],
  ['surge gauge reads the pool', 'engine', "T_surge_c: TFH(pz.h_line, P)", "T_surge_c: W.T_sat(P)"],
  ['surge_avail_kg ignored', 'engine', "drv.surge_avail_kg === undefined ? null : drv.surge_avail_kg", "null"],
  ['vent carries no heat', 'engine', "if (out.kgs > 0) out.h = H_out / (out.kgs * dt);", ""],
  ['air temperature ignored', 'engine', "drv.T_air_c === undefined ? T_AIR : drv.T_air_c", "T_AIR"],
  ['steel does not boil water', 'engine', "if (Tw > Ts) h = Math.max", "if (false) h = Math.max"],
  ['nothing goes up the shell', 'engine', "var axial = ", "var axial = 0 * "],
  ['nothing condenses on steel', 'engine', "cond_c: 1.13", "cond_c: 0"],
  ['solid never turns over', 'engine', "return pz.water_solid && pz.m_sat > 0 && pz.h_sub >= pz.h_sat;", "return false;"],
  ['lifts counted twice', 'engine', "pz.safety_lifts++", "pz.safety_lifts += 2"],
  ['relief draws water under steam', 'engine', "['stm', 'sat', 'sub'].forEach", "['sat', 'sub', 'stm'].forEach"],
  ['steel heat capacity 0.2', 'data', "N(0.136,", "N(0.2,"],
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
