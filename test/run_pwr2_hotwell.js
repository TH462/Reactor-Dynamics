/* run_pwr2_hotwell.js — THE HOTWELL: the secondary closed at last (2026-12-16, owner ruling #950,
 * Blueprint/RULINGS.md "A hotwell on the secondary, both PWR plants"; no reject/makeup is a
 * coordinator design choice, makeup put to the owner 2026-12-16).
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
 *   10. HOTWELL LVL LO / HI annunciate through the full stack (shell -> board instruments -> M4),
 *       at the band hotwellBand() owns.
 * THE CLOSURE IS NOT THE ENGINE'S OWN LEDGER (critic M1, 2026-12-16): the vented flow is rebuilt
 * here from the relief layer's result, the governor's demand and the SG's delivery (wrapped
 * calls), so an engine that books a vent path as condensate fails it.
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
var ROOT = path.join(__dirname, '..');
var PRE = ['engines/load_mode', 'engines/pwr/pwr_config', 'layers/control/pwr_control', 'engines/pwr/pwr_instruments'];
var POST = ['layers/control/control_kernel', 'engines/pwr2/pwr2_shell'];
var CTRL = fs.readFileSync(path.join(ROOT, 'layers/control/pwr_control.js'), 'utf8').replace(/\r\n/g, '\n');

var TEXT = {};
ORDER.forEach(function (f) { TEXT[f] = fs.readFileSync(path.join(SRC, f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });

/* loadAll(over) — everything fresh except water + vtable (cached tables); `over` replaces one
 * module's source text (the mutation-replay idiom of run_pwr2_lossofload). */
function loadAll(over) {
  PRE.forEach(function (f) {
    var p = path.join(ROOT, f + '.js');
    delete require.cache[require.resolve(p)];
    if (over && over.file === 'pwr_control' && f === 'layers/control/pwr_control') { (0, eval)(over.text); return; }
    require(p);
  });
  ORDER.forEach(function (f) {
    var p = path.join(SRC, f + '.js');
    if (f === 'pwr2_water' || f === 'pwr2_vtable') { require(p); return; }
    delete require.cache[require.resolve(p)];
    if (over && over.file === f) { (0, eval)(over.text); return; }
    require(p);
  });
  POST.forEach(function (f) { var p = path.join(ROOT, f + '.js'); delete require.cache[require.resolve(p)]; require(p); });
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
  /* THE INDEPENDENT LEDGER (critic M1). Wrap the four calls the engine makes and rebuild, per step:
   *   vented = delivered x (safety + ADV + break) / demand,  break = demand - turbine - relief total
   * from the relief layer's own result, the governor's admission x MSIV, and stepSG's drivers and
   * result — never the engine's `_lastHw`. */
  var cap = {};
  var RLm = RD.relief, SGm = RD.sg, TBm = RD.turbine, AWm = RD.afw;
  var oRel = RLm.stepRelief, oSG = SGm.stepSG, oGov = TBm.governorAdmission, oAfw = AWm.stepAFW;
  RLm.stepRelief = function () { return (cap.rr = oRel.apply(this, arguments)); };
  TBm.governorAdmission = function () { return (cap.gov = oGov.apply(this, arguments)); };
  AWm.stepAFW = function () { cap.aw = oAfw.apply(this, arguments); cap.awRaw = cap.aw.total_kgs; return cap.aw; };
  SGm.stepSG = function (sg, T, dt, drv) { cap.drv = drv; return (cap.sr = oSG.apply(this, arguments)); };
  function ride(e, secs, each) {
    var x = { M0sg: e.sg.mass, M0hw: e.cd.hotwell_kg, M0cst: CD.cstKg(e.cd), ext: 0, mk: 0, rj: 0, vent: 0, adv: 0, cond: 0, feed: 0, starved: 0,
              minHw: Infinity, ts: null };
    for (var i = 0; i < Math.round(secs / DT); i++) {
      if (each) each(e, i * DT);
      x.ts = EN.step(e, DT);
      var out = cap.drv.steam, turb = cap.gov.steam_kgs * e.msiv.pos, rr = cap.rr;
      var brk = Math.max(0, out - turb - rr.total_kgs), del = cap.sr.steam_delivered_kgs;
      var vent = out > 0 ? del * (rr.safety_kgs + rr.adv_kgs + brk) / out : del;
      /* AFW is EXTERNAL while makeup is off; on, only what the CST could not supply (service water) is */
      var afwExt = (cap.drv.afw_kgs || 0) - (CD.makeupOn(e.cd) ? (e._lastHw.afw_cst_kgs || 0) : 0);
      x.ext += DT * (afwExt + (cap.drv.tube_leak_kgs || 0) - vent);
      x.mk += DT * (e._lastHw.makeup_kgs || 0); x.rj += DT * (e._lastHw.reject_kgs || 0);
      x.vent += DT * vent;
      x.adv += DT * rr.adv_kgs;
      x.feed += DT * (cap.drv.feed || 0);
      x.cond += DT * (out > 0 ? del * (turb + rr.dump_kgs) / out : 0);
      if (cap.sr.steam_starved) x.starved++;
      x.minHw = Math.min(x.minHw, e.cd.hotwell_kg);
    }
    x.dSG = e.sg.mass - x.M0sg; x.dHW = e.cd.hotwell_kg - x.M0hw; x.dCST = CD.cstKg(e.cd) - x.M0cst;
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
  var e3 = EN.createEngine({ initial_state: 'hot_zero_power', hotwell_makeup: false }), x3 = ride(e3, 120);
  ck('d(M_sg + M_hw) - integral(AFW + leak - vented)', x3.dSG + x3.dHW + x3.dCST - x3.ext, 0, 1e-6, 'kg');
  ckT('the dump condensate fills the hotwell (> 30 kg in 120 s)', x3.dHW > 30, x3.dHW.toFixed(2) + ' kg');

  head('4. A1 — main feed HELD through 100 -> 80 MWe: the hotwell pays what the SG gains');
  var e4 = EN.createEngine({ hotwell_makeup: false });
  EN.command(e4, 'feed_manual_frac', e4.fw.feed_frac); EN.command(e4, 'load_mwe', 80);
  var x4 = ride(e4, 150);
  ckT('no external term in the window (no AFW, nothing vented)', Math.abs(x4.ext) < 1e-9, 'ext ' + x4.ext);
  ck('dM_hotwell + dM_sg', x4.dHW + x4.dSG, 0, 1e-6, 'kg');
  ckT('the SG gained > 1000 kg (the mismatch is real)', x4.dSG > 1000, x4.dSG.toFixed(1) + ' kg');

  head('5. STEAM TO ATMOSPHERE LEAVES — dumps off, turbine trip, code safeties lift');
  var e5 = EN.createEngine({ hotwell_makeup: false });
  EN.command(e5, 'dump_mode', 'off'); EN.command(e5, 'turbine_trip', true);
  var x5 = ride(e5, 90);
  ckT('steam vented (> 500 kg)', x5.vent > 500, x5.vent.toFixed(0) + ' kg');
  ck('d(M_sg + M_hw) - integral(AFW + leak - vented)', x5.dSG + x5.dHW + x5.dCST - x5.ext, 0, 1e-6, 'kg');
  ckT('the hotwell fell (feed drew with no condensate returning)', x5.dHW < -500, x5.dHW.toFixed(0) + ' kg');

  head('5b. TURBINE ON LINE, ADV OPENED BY HAND — vented is the ADV\'s flow, the rest returns');
  var e5b = EN.createEngine({ hotwell_makeup: false });
  EN.command(e5b, 'adv_demand', 1);
  var x5b = ride(e5b, 60);
  ckT('the turbine stays on line', !e5b.tb.tripped);
  ck('vented / ADV flow (both integrated, independent of the engine ledger)', x5b.vent / x5b.adv, 1, 0.02);
  ckT('the ADV passed real steam (> 200 kg)', x5b.adv > 200, x5b.adv.toFixed(0) + ' kg');
  ck('closure with the ADV open', x5b.dSG + x5b.dHW + x5b.dCST - x5b.ext, 0, 1e-6, 'kg');

  head('5c. A STEAM LINE BREAK LEAVES THE LOOP');
  var e5c = EN.createEngine({ hotwell_makeup: false });
  EN.command(e5c, 'steam_break', { area_m2: 0.005, inside: false });
  var x5c = ride(e5c, 30);
  ckT('break steam vented (> 300 kg)', x5c.vent > 300, x5c.vent.toFixed(0) + ' kg');
  ck('closure through the break', x5c.dSG + x5c.dHW + x5c.dCST - x5c.ext, 0, 1e-6, 'kg');

  head('5d. A STARVING GENERATOR — condensate is what was DELIVERED, not what was asked for');
  /* a generator handed 3 kg at full load: the first step cannot export the turbine's 164 kg/s.
   * MEASURED while building this: from any larger stub the steam pressure collapses with the
   * inventory and the DEMAND falls to what the shell can make, so starvation is a one-to-few-step
   * event in this plant — enough, because the mutation it exists for (condensate booked at demand)
   * overstates by (demand - delivered) x dt on exactly those steps. */
  var e5d = EN.createEngine({ hotwell_makeup: false });
  e5d.sg.mass = 3;
  var x5d = ride(e5d, 5);
  ckT('the generator starved (delivery < demand on at least one step)', x5d.starved >= 1, x5d.starved + ' step(s)');
  ck('closure while starving', x5d.dSG + x5d.dHW + x5d.dCST - x5d.ext, 0, 1e-6, 'kg');
  ck('hotwell gain = delivered condensate - feed (both rebuilt here)', x5d.dHW, x5d.cond - x5d.feed, 1e-6, 'kg');

  head('6. LOW LEVEL — the feed pumps lose suction; no trip; never negative');
  /* nothing returning (turbine tripped, dumps off), so the draw cannot refill itself — with the
   * turbine on line the condensate re-fills a low hotwell past the knee within seconds */
  var e6 = EN.createEngine({ hotwell_makeup: false });
  EN.command(e6, 'dump_mode', 'off'); EN.command(e6, 'turbine_trip', true);
  e6.cd.hotwell_kg = 0.02 * CD.hotwellNormalKg();
  var x6 = ride(e6, 40);
  ckT('delivered main feed collapsed (< 10 % of rated)', e6._lastHw.feed_kgs < 0.10 * e6.rated_steam,
      (e6._lastHw.feed_kgs / e6.rated_steam * 100).toFixed(2) + ' % of rated');
  ckT('the hotwell never went negative', x6.minHw >= 0, x6.minHw.toFixed(3) + ' kg');
  ck('closure holds through the starvation', x6.dSG + x6.dHW + x6.dCST - x6.ext, 0, 1e-6, 'kg');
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

  head('9. ABOVE SPAN — the gauge pegs, the mass is kept (no reject: coordinator design choice; makeup put to the owner 2026-12-16)');
  var e9 = EN.createEngine({ initial_state: 'hot_shutdown', hotwell_makeup: false });
  e9.cd.hotwell_kg = 1.2 * CD.hotwellSpanKg();
  var ts9 = EN.step(e9, DT);
  ck('level pegged at 100 %', ts9.hotwell_level_pct, 100, 1e-9, '%');
  ck('mass kept above span', ts9.hotwell_mass_kg, 1.2 * CD.hotwellSpanKg(), 1e-6, 'kg');

  head('10. HOTWELL LVL LO / HI — full stack: shell, board instruments, the M4 alarm table');
  var AL = globalThis.RD.PWR_CONFIG.protection.alarms;
  var lo = AL.filter(function (a) { return a.id === 'hotwell_lvl_lo'; })[0] || {};
  var hi = AL.filter(function (a) { return a.id === 'hotwell_lvl_hi'; })[0] || {};
  ck('HOTWELL LVL LO setpoint = hotwellBand().low_pct', lo.setpoint, band.low_pct, 0.005, '%');
  ck('HOTWELL LVL HI setpoint = hotwellBand().high_pct', hi.setpoint, band.high_pct, 0.005, '%');
  ckT('both rows read the hotwell_level instrument, low and high', lo.instrument === 'hotwell_level' &&
      lo.direction === 'low' && hi.instrument === 'hotwell_level' && hi.direction === 'high');
  function annunciate(frac) {
    var sh = new RD.shell.PWR2Engine({ initial_state: 'hot_shutdown' });
    var L = new globalThis.RD.ControlLayer(sh, sh.getProtectionConfig());
    sh.eng.cd.hotwell_kg = frac * CD.hotwellSpanKg();
    for (var k = 0; k < 250; k++) { sh.step(DT); if (k % 5 === 4) L.evaluate(sh.getInstruments(), 5 * DT); }
    return { lo: L.alarmStates.hotwell_lvl_lo, hi: L.alarmStates.hotwell_lvl_hi, ins: sh.getInstruments().hotwell_level };
  }
  var aN = annunciate(0.50), aL = annunciate(0.40), aH = annunciate(0.62);
  ckT('normal (50 %): both clear', aN.lo === 'clear' && aN.hi === 'clear', JSON.stringify(aN));
  ckT('40 %: HOTWELL LVL LO in, HI clear', aL.lo !== 'clear' && aL.hi === 'clear', JSON.stringify(aL));
  ckT('62 %: HOTWELL LVL HI in, LO clear', aH.hi !== 'clear' && aH.lo === 'clear', JSON.stringify(aH));
  ck('the board instrument reads the level (40 % case)', aL.ins, 40, 0.5, '%');

  head('11. MAKEUP AND REJECT AGAINST A FINITE CST — coordinator recommendation pending owner ruling 2026-12-16');
  var wantCst = 30000 * 2 * DOC.m3_per_gal * 998.0 * 300 / DOC.ginna_mwt;
  ck('CST capacity = 2 x 30,000 gal (Ginna ch10 §10.4.10) x 300/1775', CD.cstCapacityKg(), wantCst, 1, 'kg');
  ck('CST LO = the TS minimum, 24,350 of 60,000 gal', CD.cstLowPct(), 100 * 24350 / 60000, 1e-9, '%');
  var cdx = CD.createCondenser({});
  ckT('makeup is ON by default; every IC opens with the CST at 80 %', CD.makeupOn(cdx) && Math.abs(CD.cstLevelPct(cdx.cst_kg) - 80) < 1e-9);
  /* the valve law, unit: WTSM 7.2 travel as ratios; full-open 10 % of rated */
  var R = 164.25, c1 = CD.createCondenser({ hotwell_kg: 0.30 * CD.hotwellSpanKg() });
  var h1 = CD.stepHotwell(c1, 1, { rated_kgs: R });
  ck('makeup at 30 % = 0.10 x rated x (43.75-30)/(43.75-16.67)', h1.makeup_kgs, 0.10 * R * (50 * 21 / 24 - 30) / (50 * 21 / 24 - 50 * 8 / 24), 1e-9, 'kg/s');
  var c2 = CD.createCondenser({ hotwell_kg: 0.70 * CD.hotwellSpanKg() });
  var h2 = CD.stepHotwell(c2, 1, { rated_kgs: R });
  ck('reject at 70 % = 0.10 x rated x (70-58.33)/(83.33-58.33)', h2.reject_kgs, 0.10 * R * (70 - 50 * 28 / 24) / (50 * 40 / 24 - 50 * 28 / 24), 1e-9, 'kg/s');
  ck('makeup leaves the CST, reject enters it (one second each)', (c1.cst_kg - 0.8 * wantCst) + (0.8 * wantCst - c2.cst_kg), -h1.makeup_kgs - h2.reject_kgs, 1e-6, 'kg');
  var c3 = CD.createCondenser({ hotwell_kg: 0.50 * CD.hotwellSpanKg() }), h3 = CD.stepHotwell(c3, 1, { rated_kgs: R });
  ckT('inside the band both valves are shut', h3.makeup_kgs === 0 && h3.reject_kgs === 0);
  /* the CST CAPS (critic round 3, M1): makeup cannot take water the tank has not got, reject cannot
   * put water where the tank has no room — both conserve mass, neither pins a clamp */
  var cA = CD.createCondenser({ hotwell_kg: 0.10 * CD.hotwellSpanKg() }); cA.cst_kg = 10;
  var mA0 = cA.hotwell_kg + cA.cst_kg, hA = CD.stepHotwell(cA, 1, { rated_kgs: R });
  ck('A: near-empty tank, low hotwell — closure hotwell + CST', cA.hotwell_kg + cA.cst_kg - mA0, 0, 1e-6, 'kg');
  ckT('A: the tank never goes below empty, makeup = what it held', cA.cst_kg >= 0 && Math.abs(hA.makeup_kgs - 10) < 1e-9,
      'cst ' + cA.cst_kg + ' kg, makeup ' + hA.makeup_kgs + ' kg/s');
  var cB = CD.createCondenser({ hotwell_kg: 0.75 * CD.hotwellSpanKg() }); cB.cst_kg = CD.cstCapacityKg() - 10;
  var mB0 = cB.hotwell_kg + cB.cst_kg; CD.stepHotwell(cB, 1, { rated_kgs: R });
  ckT('B: near-full tank, high hotwell — the tank never passes capacity', cB.cst_kg <= CD.cstCapacityKg() + 1e-9,
      (cB.cst_kg - CD.cstCapacityKg()).toFixed(3) + ' kg over');
  ck('B: closure hotwell + CST', cB.hotwell_kg + cB.cst_kg - mB0, 0, 1e-6, 'kg');

  /* closure, hotwell + CST + SG, at hot zero power: AFW now comes OUT OF THE CST */
  var e11 = EN.createEngine({ initial_state: 'hot_zero_power' }), x11 = ride(e11, 120);
  ck('d(M_sg + M_hw + M_cst) - integral(leak - vented)  (AFW internal)', x11.dSG + x11.dHW + x11.dCST - x11.ext, 0, 1e-6, 'kg');
  ckT('the CST paid for the aux feed (fell > 30 kg in 120 s)', x11.dCST < -30, x11.dCST.toFixed(2) + ' kg');
  /* a low hotwell is made up from the CST — the starvation case of section 6, makeup ON */
  var e12 = EN.createEngine({});
  EN.command(e12, 'dump_mode', 'off'); EN.command(e12, 'turbine_trip', true);
  e12.cd.hotwell_kg = 0.02 * CD.hotwellNormalKg();
  var x12 = ride(e12, 40);
  ckT('makeup flowed into a low hotwell (> 300 kg in 40 s)', x12.mk > 300, x12.mk.toFixed(0) + ' kg');
  ck('closure with makeup flowing', x12.dSG + x12.dHW + x12.dCST - x12.ext, 0, 1e-6, 'kg');
  /* a full hotwell rejects to the CST */
  var e13 = EN.createEngine({ initial_state: 'hot_shutdown' });
  e13.cd.hotwell_kg = 0.75 * CD.hotwellSpanKg();
  var x13 = ride(e13, 20);
  ckT('reject flowed out of a high hotwell (> 100 kg in 20 s)', x13.rj > 100 && x13.dCST > 100, x13.rj.toFixed(0) + ' kg');
  ck('closure with reject flowing', x13.dSG + x13.dHW + x13.dCST - x13.ext, 0, 1e-6, 'kg');
  /* an EMPTY CST: aux feed carries on from service water ("Unlimited service water", Ginna ch10
   * Table 10.1-1) and the CST stays at zero — never negative, never pretending to supply */
  var e14 = EN.createEngine({ initial_state: 'hot_zero_power' });
  e14.cd.cst_kg = 5;
  var x14 = ride(e14, 60);
  ckT('the CST ran dry and stays at zero', CD.cstKg(e14.cd) === 0, CD.cstKg(e14.cd) + ' kg');
  ckT('aux feed still reaches the generator (service water)', cap.drv.afw_kgs > 0, 'afw ' + cap.drv.afw_kgs + ' kg/s');
  ck('closure across the switchover to service water', x14.dSG + x14.dHW + x14.dCST - x14.ext, 0, 1e-6, 'kg');
  /* the switch: off holds the CST and gives AFW its unlimited source back */
  var e15 = EN.createEngine({ initial_state: 'hot_zero_power' });
  EN.command(e15, 'hotwell_makeup', false);
  var x15 = ride(e15, 60);
  ckT('makeup OFF: the CST does not move and AFW still feeds', x15.dCST === 0 && cap.drv.afw_kgs > 0,
      'dCST ' + x15.dCST + ', afw ' + cap.drv.afw_kgs);
  ck('true_state.cst_mass_kg = the inventory', x11.ts.cst_mass_kg, e11.cd.cst_kg, 1e-9, 'kg');
  ck('instruments.cst_level tracks it', e11.ins.reading.cst_level, x11.ts.cst_level_pct, 1.5, '%');
  var cl = AL.filter(function (a) { return a.id === 'cst_lvl_lo'; })[0] || {};
  ck('CST LVL LO setpoint = cstLowPct()', cl.setpoint, CD.cstLowPct(), 0.005, '%');
  function annCst(frac) {
    var sh = new RD.shell.PWR2Engine({ initial_state: 'hot_shutdown' });
    var L = new globalThis.RD.ControlLayer(sh, sh.getProtectionConfig());
    sh.eng.cd.cst_kg = frac * CD.cstCapacityKg();
    for (var k = 0; k < 250; k++) { sh.step(DT); if (k % 5 === 4) L.evaluate(sh.getInstruments(), 5 * DT); }
    return L.alarmStates.cst_lvl_lo;
  }
  var cN = annCst(0.80), cL = annCst(0.30);
  ckT('CST LVL LO: clear at 80 %, in at 30 % (full stack)', cN === 'clear' && cL !== 'clear', cN + ' / ' + cL);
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
  ['the dumps\' condensate is dropped', 'pwr2_engine', 'var toCond = steam + rr.dump_kgs + reliefMakeup;', 'var toCond = steam + reliefMakeup;'],
  ['vented steam counted as condensate', 'pwr2_engine', 'var condKgs = out > 0 ? sr.steam_delivered_kgs * (toCond / out) : 0;',
   'var condKgs = sr.steam_delivered_kgs;'],
  ['the feed cap at the inventory is removed', 'pwr2_engine', 'if (dt > 0 && feedKgs * dt > eng.cd.hotwell_kg) {', 'if (false) {'],
  ['the feedwater module ignores the suction', 'pwr2_feedwater', "var deliverable = (typeof sf === 'number' && sf < 1)", 'var deliverable = false'],
  ['suction cuts the demand too', 'pwr2_feedwater', "if (dt > 0) fw.feed_frac += (deliverable - fw.feed_frac) * (dt / FW.pump_tau_s);",
   "demand = deliverable; if (dt > 0) fw.feed_frac += (deliverable - fw.feed_frac) * (dt / FW.pump_tau_s);"],
  ['true_state drops the inventory', 'pwr2_true_state', "put('hotwell_mass_kg',             cd.hotwell_kg);", ''],
  ['the instrument reads the wrong source', 'pwr2_instruments', "src: 'hotwell_level_pct',", "src: 'sg_level_pct',"],
  /* the critic's four (M1, 2026-12-16) — blind to the engine-ledger closure, each must redden now */
  /* anchors moved 2026-12-16 (#950 closed secondary: the shipped plant's arm of the reliefCond ternary);
   * re-pointed 2026-12-16 again (vent plus instant makeup: reliefCond became reliefMakeup) */
  ['ADV counted as condensate', 'pwr2_engine', 'var reliefMakeup = eng.simplified === true ? rr.safety_kgs + rr.adv_kgs : 0;', 'var reliefMakeup = eng.simplified === true ? rr.safety_kgs + rr.adv_kgs : rr.adv_kgs;'],
  ['safeties counted as condensate', 'pwr2_engine', 'var reliefMakeup = eng.simplified === true ? rr.safety_kgs + rr.adv_kgs : 0;', 'var reliefMakeup = eng.simplified === true ? rr.safety_kgs + rr.adv_kgs : rr.safety_kgs;'],
  ['SLB counted as condensate', 'pwr2_engine', 'var toCond = steam + rr.dump_kgs + reliefMakeup;', 'var toCond = steam + rr.dump_kgs + slbDemand + reliefMakeup;'],
  ['condensate at demand, not delivered', 'pwr2_engine', 'var condKgs = out > 0 ? sr.steam_delivered_kgs * (toCond / out) : 0;', 'var condKgs = toCond;'],
  /* H2 — the annunciators */
  ['HOTWELL LVL LO setpoint drifts off the band', 'pwr_control', "instrument: 'hotwell_level',    direction: 'low',      setpoint: 43.75,", "instrument: 'hotwell_level',    direction: 'low',      setpoint: 30.0,"],
  ['HOTWELL LVL HI reads the wrong channel', 'pwr_control', "{ id: 'hotwell_lvl_hi', instrument: 'hotwell_level',", "{ id: 'hotwell_lvl_hi', instrument: 'sg_level',"]
];
TEXT.pwr_control = CTRL;
MUTATIONS.push(
  ['makeup never opens (the switch reads on, nothing flows)', 'pwr2_condenser', 'mk = Math.min(cap * valveFrac(lvl0, COND.makeup_start_pct, COND.makeup_full_pct), cstAfter / dt);', 'mk = 0;'],
  ['reject never opens', 'pwr2_condenser', 'rj = Math.min(cap * valveFrac(lvl0, COND.reject_start_pct, COND.reject_full_pct),', 'rj = 0 * Math.min(cap,'],
  ['makeup is free (not taken out of the CST)', 'pwr2_condenser', 'cst = cst + dt * (rj - mk - afw);', 'cst = cst + dt * (rj - afw);'],
  ['AFW is free again (not taken out of the CST)', 'pwr2_condenser', 'cst = cst + dt * (rj - mk - afw);', 'cst = cst + dt * (rj - mk);'],
  ['makeup ignores the CST left (cap removed)', 'pwr2_condenser', 'COND.makeup_full_pct), cstAfter / dt);', 'COND.makeup_full_pct), Infinity);'],
  ['reject ignores the CST room (cap removed)', 'pwr2_condenser', '(cstCapacityKg() - (cstAfter - mk * dt)) / dt, m / dt);', 'Infinity, m / dt);'],
  ['AFW keeps drawing the CST past empty', 'pwr2_engine', 'afwCst = Math.min(awr.total_kgs, CD.cstKg(eng.cd) / dt);', 'afwCst = awr.total_kgs;'],
  ['the switch is ignored (makeup always on)', 'pwr2_condenser', 'function makeupOn(cd) { return cd.makeup_enabled !== false; }', 'function makeupOn(cd) { return true; }'],
  ['the CST is sized off one tank', 'pwr2_condenser', '    csts:          2,', '    csts:          1,'],
  ['CST LVL LO setpoint drifts off the TS minimum', 'pwr_control', "instrument: 'cst_level',        direction: 'low',      setpoint: 40.58,", "instrument: 'cst_level',        direction: 'low',      setpoint: 20.0,"]
);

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
