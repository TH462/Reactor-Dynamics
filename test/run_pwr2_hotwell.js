/* run_pwr2_hotwell.js — THE HOTWELL: the secondary closed at last (2026-12-16, owner ruling #950,
 * Blueprint/RULINGS.md "A hotwell on the secondary, both PWR plants").
 *
 * Mass-only, one state (`eng.cd.hotwell_kg`, pwr2_condenser.js header). What this gate pins:
 *   1. SIZING against the source, RETYPED here: Ginna UFSAR ch10 (ML20339A040) Table 10.1-1,
 *      "28,000 gal in each of two condenser hotwells"; §10.4.3 "an equal free volume for surge
 *      protection" (span = 2 x normal, normal 50 %); the band ratios of WTSM 7.2 (ML11223A246)
 *      "normal setpoint ... 24 in ... 28 in. ... reject ... 21 in. ... makeup".
 *   2. EVERY IC opens at normal (50 %).
 *   3. CLOSURE: d(M_sg + M_hotwell) = integral(AFW + tube leak - vented) to roundoff — the
 *      invariant the open secondary violated (condensed steam vanished, feed came from nowhere).
 *   4. A1, feed held through 100 -> 80 MWe: the hotwell falls by exactly what the SG gains.
 *   5. Steam to atmosphere LEAVES the loop (dumps off, turbine trip, code safeties lift).
 *   6. LOW LEVEL costs the feed pumps their suction — delivery falls, no trip, never negative.
 *   7. The instrument and the true_state fields; 8. old-save migration; 9. the gauge pegs at 100.
 * Each mutation below must redden at least one check (the house injection self-test).
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var SRC = path.join(__dirname, '..', 'engines', 'pwr2');
var ORDER = ['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_kinetics',
  'pwr2_fuel', 'pwr2_reactor', 'pwr2_sources', 'pwr2_sg', 'pwr2_turbine', 'pwr2_relief', 'pwr2_condenser',
  'pwr2_cvcs', 'pwr2_eccs', 'pwr2_afw', 'pwr2_damage', 'pwr2_protection', 'pwr2_pressurizer',
  'pwr2_dumpctl', 'pwr2_break', 'pwr2_containment', 'pwr2_rhr', 'pwr2_true_state', 'pwr2_instruments',
  'pwr2_feedwater', 'pwr2_engine'];
['engines/load_mode.js', 'engines/pwr/pwr_config.js', 'layers/control/pwr_control.js',
 'engines/pwr/pwr_instruments.js'].forEach(function (f) { require(path.join(__dirname, '..', f)); });

var TEXT = {};
ORDER.forEach(function (f) { TEXT[f] = fs.readFileSync(path.join(SRC, f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });

/* loadAll(over) — everything fresh except water + vtable (cached tables); `over` replaces one
 * module's source text (the mutation-replay idiom of run_pwr2_lossofload). */
function loadAll(over) {
  ORDER.forEach(function (f) {
    var p = path.join(SRC, f + '.js');
    if (f === 'pwr2_water' || f === 'pwr2_vtable') { require(p); return; }
    delete require.cache[require.resolve(p)];
    if (over && over.file === f) { (0, eval)(over.text); return; }
    require(p);
  });
  return globalThis.RD.pwr2;
}

var DT = 0.02;
/* THE SOURCE, RETYPED INDEPENDENTLY */
var DOC = { gal_each: 28000, hotwells: 2, ginna_mwt: 1775, rho: 992.0, m3_per_gal: 3.785411784e-3,
            wtsm_normal_in: 24, wtsm_reject_in: 28, wtsm_makeup_in: 21 };

function runSuite(RD, rec, quiet) {
  var EN = RD.engine, CD = RD.condenser;
  function ck(name, got, want, tol, unit) {
    var ok = isFinite(got) && Math.abs(got - want) <= tol;
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(64) + 'got ' + (+got).toPrecision(8) +
      ' want ' + (+want).toPrecision(8) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }
  /* ride: steps the engine, integrating the secondary's EXTERNAL terms off the engine's ledger */
  function ride(e, secs, each) {
    var x = { M0sg: e.sg.mass, M0hw: e.cd.hotwell_kg, ext: 0, vent: 0, minHw: Infinity, ts: null };
    for (var i = 0; i < Math.round(secs / DT); i++) {
      if (each) each(e, i * DT);
      x.ts = EN.step(e, DT);
      var L = e._lastHw;
      x.ext += DT * (L.afw_kgs + L.tube_leak_kgs - L.vented_kgs);
      x.vent += DT * L.vented_kgs;
      x.minHw = Math.min(x.minHw, e.cd.hotwell_kg);
    }
    x.dSG = e.sg.mass - x.M0sg; x.dHW = e.cd.hotwell_kg - x.M0hw;
    return x;
  }

  head('1. SIZING — Ginna UFSAR ch10 Table 10.1-1 and §10.4.3, power-scaled 300/1775');
  var wantNormal = DOC.gal_each * DOC.hotwells * DOC.m3_per_gal * DOC.rho * 300 / DOC.ginna_mwt;
  ck('normal inventory = 2 x 28,000 gal x 300/1775', CD.hotwellNormalKg(), wantNormal, 1, 'kg');
  ck('span = normal + an equal surge volume', CD.hotwellSpanKg(), 2 * wantNormal, 1, 'kg');
  var band = CD.hotwellBand();
  ck('band: normal level', band.normal_pct, 50, 1e-9, '%');
  ck('band: low = normal x 21/24 (WTSM 7.2 makeup point)', band.low_pct, 50 * DOC.wtsm_makeup_in / DOC.wtsm_normal_in, 1e-9, '%');
  ck('band: high = normal x 28/24 (WTSM 7.2 reject point)', band.high_pct, 50 * DOC.wtsm_reject_in / DOC.wtsm_normal_in, 1e-9, '%');
  ck('suction knee = 10 % of normal = 5 % of span', band.suction_knee_pct, 5, 1e-9, '%');
  ck('suction law: half the knee -> half the delivery', CD.hotwellSuctionFrac(0.05 * wantNormal), 0.5, 1e-3);

  head('2. EVERY IC OPENS AT NORMAL');
  var bad = [];
  Object.keys(EN.ICS).forEach(function (ic) {
    var e = EN.createEngine({ initial_state: ic }), ts = EN.step(e, DT);
    if (!(Math.abs(ts.hotwell_level_pct - 50) < 0.05)) bad.push(ic + '=' + ts.hotwell_level_pct);
  });
  ckT('all ' + Object.keys(EN.ICS).length + ' ICs at 50.00 % after one step', bad.length === 0, bad.join(' '));

  head('3. CLOSURE — hot zero power: AFW in (external), dumps carry decay heat to the hotwell');
  var e3 = EN.createEngine({ initial_state: 'hot_zero_power' }), x3 = ride(e3, 120);
  ck('d(M_sg + M_hw) - integral(AFW + leak - vented)', x3.dSG + x3.dHW - x3.ext, 0, 1e-6, 'kg');
  ckT('the dump condensate fills the hotwell (> 30 kg in 120 s)', x3.dHW > 30, x3.dHW.toFixed(2) + ' kg');

  head('4. A1 — main feed HELD through 100 -> 80 MWe: the hotwell pays what the SG gains');
  var e4 = EN.createEngine({});
  EN.command(e4, 'feed_manual_frac', e4.fw.feed_frac); EN.command(e4, 'load_mwe', 80);
  var x4 = ride(e4, 150);
  ckT('no external term in the window (no AFW, nothing vented)', Math.abs(x4.ext) < 1e-9, 'ext ' + x4.ext);
  ck('dM_hotwell + dM_sg', x4.dHW + x4.dSG, 0, 1e-6, 'kg');
  ckT('the SG gained > 1000 kg (the mismatch is real)', x4.dSG > 1000, x4.dSG.toFixed(1) + ' kg');

  head('5. STEAM TO ATMOSPHERE LEAVES — dumps off, turbine trip, code safeties lift');
  var e5 = EN.createEngine({});
  EN.command(e5, 'dump_mode', 'off'); EN.command(e5, 'turbine_trip', true);
  var x5 = ride(e5, 90);
  ckT('steam vented (> 500 kg)', x5.vent > 500, x5.vent.toFixed(0) + ' kg');
  ck('d(M_sg + M_hw) - integral(AFW + leak - vented)', x5.dSG + x5.dHW - x5.ext, 0, 1e-6, 'kg');
  ckT('the hotwell fell (feed drew with no condensate returning)', x5.dHW < -500, x5.dHW.toFixed(0) + ' kg');

  head('6. LOW LEVEL — the feed pumps lose suction; no trip; never negative');
  /* nothing returning (turbine tripped, dumps off), so the draw cannot refill itself — with the
   * turbine on line the condensate re-fills a low hotwell past the knee within seconds */
  var e6 = EN.createEngine({});
  EN.command(e6, 'dump_mode', 'off'); EN.command(e6, 'turbine_trip', true);
  e6.cd.hotwell_kg = 0.02 * CD.hotwellNormalKg();
  var x6 = ride(e6, 40);
  ckT('delivered main feed collapsed (< 10 % of rated)', e6._lastHw.feed_kgs < 0.10 * e6.rated_steam,
      (e6._lastHw.feed_kgs / e6.rated_steam * 100).toFixed(2) + ' % of rated');
  ckT('the hotwell never went negative', x6.minHw >= 0, x6.minHw.toFixed(3) + ' kg');
  ck('closure holds through the starvation', x6.dSG + x6.dHW - x6.ext, 0, 1e-6, 'kg');
  ckT('suction loss is NOT a lost train (main_feed_lost false, pumps selected)',
      e6._mainFeedLost === false && e6.fw.pumpA && e6.fw.pumpB);
  var fwT = RD.feedwater, fw = fwT.createFeedwater({});
  fw.auto = false; fw.manual_frac = 1.0;
  var rr6;
  for (var k = 0; k < 3000; k++) rr6 = fwT.stepFeedwater(fw, DT, { suction_frac: 0.25 });
  ck('feedwater module: suction 0.25 caps delivery at 0.25 x capacity', rr6.feed_frac, 0.25 * rr6.capacity_frac, 1e-3);
  ck('feedwater module: demand is NOT cut (the setpoint reads back)', rr6.demand_frac, 1.0, 1e-9);

  head('7. THE INSTRUMENT AND TRUE STATE');
  var e7 = EN.createEngine({ initial_state: 'hot_zero_power' }), x7 = ride(e7, 30);
  ck('true_state.hotwell_mass_kg = the inventory', x7.ts.hotwell_mass_kg, e7.cd.hotwell_kg, 1e-9, 'kg');
  ck('true_state.hotwell_level_pct = mass / span', x7.ts.hotwell_level_pct, 100 * e7.cd.hotwell_kg / CD.hotwellSpanKg(), 1e-9, '%');
  ck('instruments.hotwell_level tracks it (noise sigma 0.3 %)', e7.ins.reading.hotwell_level, x7.ts.hotwell_level_pct, 1.5, '%');

  head('8. OLD SAVE — a condenser with no hotwell field lands at normal');
  var e8 = EN.createEngine({ initial_state: 'hot_shutdown' });
  delete e8.cd.hotwell_kg;
  var ts8 = EN.step(e8, DT);
  ck('migrated level', ts8.hotwell_level_pct, 50, 1e-6, '%');

  head('9. ABOVE SPAN — the gauge pegs, the mass is kept (no reject, by ruling)');
  var e9 = EN.createEngine({ initial_state: 'hot_shutdown' });
  e9.cd.hotwell_kg = 1.2 * CD.hotwellSpanKg();
  var ts9 = EN.step(e9, DT);
  ck('level pegged at 100 %', ts9.hotwell_level_pct, 100, 1e-9, '%');
  ck('mass kept above span', ts9.hotwell_mass_kg, 1.2 * CD.hotwellSpanKg(), 1e-6, 'kg');
}

var MUTATIONS = [
  ['the inventory reads half the sourced gallons', 'pwr2_condenser', 'ginna_hotwell_gal: 28000,', 'ginna_hotwell_gal: 14000,'],
  ['the band low point loses its WTSM ratio', 'pwr2_condenser', 'hotwell_band_low_pct:  50.0 * 21 / 24,', 'hotwell_band_low_pct:  40.0,'],
  ['the hotwell ignores condensate (the old vanishing steam)', 'pwr2_condenser', 'm += dt * (inK - outK);', 'm += dt * (-outK);'],
  ['the hotwell ignores the feed draw (the old unlimited source)', 'pwr2_condenser', 'm += dt * (inK - outK);', 'm += dt * inK;'],
  ['ICs open empty', 'pwr2_condenser', "hotwell_kg: opts.hotwell_kg === undefined ? hotwellNormalKg() : opts.hotwell_kg", 'hotwell_kg: 0'],
  ['an old save migrates to an empty hotwell', 'pwr2_condenser', 'isFinite(cd.hotwell_kg))) cd.hotwell_kg = hotwellNormalKg();', 'isFinite(cd.hotwell_kg))) cd.hotwell_kg = 0;'],
  ['the level is not pegged at the span', 'pwr2_condenser', 'function hotwellLevelPct(kg) { return Math.max(0, Math.min(100, 100 * kg / hotwellSpanKg())); }',
   'function hotwellLevelPct(kg) { return Math.max(0, 100 * kg / hotwellSpanKg()); }'],
  ['the dumps\' condensate is dropped', 'pwr2_engine', '((steam + rr.dump_kgs) / out)', '(steam / out)'],
  ['vented steam counted as condensate', 'pwr2_engine', 'var condKgs = out > 0 ? sr.steam_delivered_kgs * ((steam + rr.dump_kgs) / out) : 0;',
   'var condKgs = sr.steam_delivered_kgs;'],
  ['the feed cap at the inventory is removed', 'pwr2_engine', 'if (dt > 0 && feedKgs * dt > eng.cd.hotwell_kg) {', 'if (false) {'],
  ['the feedwater module ignores the suction', 'pwr2_feedwater', "var deliverable = (typeof sf === 'number' && sf < 1)", 'var deliverable = false'],
  ['suction cuts the demand too', 'pwr2_feedwater', "if (dt > 0) fw.feed_frac += (deliverable - fw.feed_frac) * (dt / FW.pump_tau_s);",
   "demand = deliverable; if (dt > 0) fw.feed_frac += (deliverable - fw.feed_frac) * (dt / FW.pump_tau_s);"],
  ['true_state drops the inventory', 'pwr2_true_state', "put('hotwell_mass_kg',             cd.hotwell_kg);", ''],
  ['the instrument reads the wrong source', 'pwr2_instruments', "src: 'hotwell_level_pct',", "src: 'sg_level_pct',"]
];

var rec = [];
runSuite(loadAll(null), rec, false);
var fail = rec.filter(function (r) { return !r.ok; }).length, pass = rec.length - fail;
if (fail > 0) {
  console.log('  run_pwr2_hotwell: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- a failing check fails in every mutant too.');
  process.exit(1);
}
console.log('\n' + '='.repeat(70));
console.log('  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
console.log('='.repeat(70));
var blind = 0, sel = MUT.select(MUTATIONS);
sel.forEach(function (m) {
  var t = TEXT[m[1]];
  if (t.indexOf(m[2]) === -1) { console.log('  ERROR   anchor not found: ' + m[0]); blind++; return; }
  var r2 = [];
  try { runSuite(loadAll({ file: m[1], text: t.split(m[2]).join(m[3]) }), r2, true); }
  catch (e) { r2.push({ name: 'threw', ok: false }); }
  var f2 = r2.filter(function (r) { return !r.ok; }).length;
  if (f2 === 0) { blind++; console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0].padEnd(64) + f2 + ' red');
});
loadAll(null);   /* leave the clean stack loaded */
console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (sel.length - blind) + '/' + sel.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_hotwell: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0) ? 1 : 0);
