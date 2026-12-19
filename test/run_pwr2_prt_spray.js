/* run_pwr2_prt_spray.js — PRT SPRAY AND PRT HI TEMP (#953).
 *
 * The defect (#953, found by the #952 critic, MEASURED): LTOP armed from cold shutdown with the
 * heaters left on lifts the PORV every 9-99 s; the relief tank kept all its heat and its rupture
 * disc blew at about 2 h 20 min with no alarm. SOURCED fix — WTSM §3.2.3.3 (ML11223A213):
 *   "If the temperature inside the PRT rises above 114°F during plant operation, the tank is cooled
 *    by spraying in cool primary makeup water and draining the warm mixture to the reactor coolant
 *    drain tank."  "The spray rate inside the PRT is designed to cool the tank from 200°F to 120°F
 *    in approximately one hour following the design discharge of pressurizer steam."
 *
 * What this gate pins:
 *   1. SIZING: the spray rate equals the derivation RETYPED here from the source (200 -> 120 degF in
 *      3600 s, the design-discharge mass, the declared 80 degF makeup water).
 *   2. SPRAY OFF IS THE OLD TANK BIT FOR BIT: a module fixture pinned to the pre-#953 code's own
 *      output (develop c228906a, computed 2026-12-17), and a fresh engine has the selector off.
 *   3. SPRAY ON: 200 -> 120 degF in 60 min +/- 0.5 min; level held; the cover gas falls with T;
 *      the drain carries arrivals up to one spray rate; the energy ledger closes; vital AC gates it.
 *   4. PRT HI TEMP: one row, the prt_temp INSTRUMENT, 200 degF; full stack (shell -> board
 *      instruments -> M4); clear while TRUTH is past the line and the lagged instrument is not (HR1).
 *   5. THE COMMANDS (engine-level since 2026-12-18; the shell's set_prt_spray and the board button are
 *      gone): prt_spray (manual, only with auto OFF) and prt_spray_auto, anything but a boolean REFUSED
 *      by name; a save round-trips both; an old save loads AUTO with its latch.
 *   6. AUTOMATIC SPRAY (2026-12-18, owner: "Could we make it automatic?"), manual mode first: with auto
 *      OFF a 205 degF tank keeps its heat; with auto ON the spray starts at the 200 degF INSTRUMENT
 *      reading, runs through the band and stops at 120 degF; 195 degF never starts it; it reads the
 *      instrument, not truth (HR1). The heaters-on LTOP ride (7 h, too long for a mutation loop) is
 *      measured in Diagnostic/TUNING_LOG.md: auto OFF the disc blows at 143.8 min; auto ON the tank
 *      peaks at 200.1 degF indicated, 23.7 psig, and the spray stops at 120.0 degF at 267.9 min.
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
var TEXT = {};
ORDER.forEach(function (f) { TEXT[f] = fs.readFileSync(path.join(SRC, f + '.js'), 'utf8').replace(/\r\n/g, '\n'); });
[['pwr_control', 'layers/control/pwr_control'], ['pwr_config', 'engines/pwr/pwr_config'],
 ['pwr_instruments', 'engines/pwr/pwr_instruments'], ['pwr2_shell', 'engines/pwr2/pwr2_shell']].forEach(function (p) {
  TEXT[p[0]] = fs.readFileSync(path.join(ROOT, p[1] + '.js'), 'utf8').replace(/\r\n/g, '\n');
});
function base(f) { return f.split('/').pop(); }

function loadAll(over) {
  function one(p, name) {
    delete require.cache[require.resolve(p)];
    if (over && over.file === name) { (0, eval)(over.text); return; }
    require(p);
  }
  PRE.forEach(function (f) { one(path.join(ROOT, f + '.js'), base(f)); });
  ORDER.forEach(function (f) {
    var p = path.join(SRC, f + '.js');
    if (f === 'pwr2_water' || f === 'pwr2_vtable') { require(p); return; }
    one(p, f);
  });
  POST.forEach(function (f) { one(path.join(ROOT, f + '.js'), base(f)); });
  return globalThis.RD.pwr2;
}

var DT = 0.1, PSI = 145.0377, CT0 = 0.101325;
function f2c(f) { return (f - 32) * 5 / 9; }
function c2f(c) { return c * 1.8 + 32; }

/* THE SOURCE, RETYPED — WTSM §3.2.3.3 (200 -> 120 degF, "approximately one hour"), §3.2.3.3
 * "approximately three quarters full" and "initial water temperature of 120°F"; the makeup water
 * temperature is DECLARED (no source in the corpus, find_source 2026-12-17). */
var DOC = { from_f: 200, to_f: 120, time_s: 3600, water_frac: 0.75, initial_f: 120, spray_water_f: 80,
            design_steam_mpa: 17.24, alarm_f: 200 };
/* THE PRE-#953 TANK'S OWN OUTPUT (develop c228906a, 2026-12-17): createPrt, 300 s of 1 kg/s at
 * h_g(17.24 MPa), then 300 s still. [P_mpa, T_c, m_w, h_w, gauge_mpa]. */
var GOLD = [0.3028124430189477, 98.02873546919386, 3396.081343005865, 410.93075093152385, 0.20148744301894772];

function runSuite(RD2, rec, quiet) {
  var RD = globalThis.RD, C = RD2.containment, W = RD2.water, EN = RD2.engine;
  function ck(name, got, want, tol, unit) {
    var ok = Math.abs(got - want) <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(64) + ' got ' + (+got).toPrecision(7) +
      ' want ' + (+want).toPrecision(7) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }

  head('1. SIZING — the spray rate from the sourced design time');
  var V = C.prtVolume(), T0 = f2c(DOC.initial_f), M0 = DOC.water_frac * V * W.rho_l_sat(T0);
  var hF = W.h_l_sat(f2c(DOC.from_f)), hT = W.h_l_sat(f2c(DOC.to_f)), hW = W.h_l_sat(f2c(DOC.spray_water_f));
  var M = M0 + M0 * (hF - W.h_l_sat(T0)) / (W.h_g(DOC.design_steam_mpa) - hF);
  var want = M / DOC.time_s * Math.log((hF - hW) / (hT - hW));
  ck('spray rate = (M_design / 3600 s) ln((200 - 80) / (120 - 80)) on enthalpy', C.prtSprayKgs(), want, 1e-9, 'kg/s');
  ckT('the rate is about 1 kg/s (16 gpm) for this 147.5 ft3 tank', want > 0.9 && want < 1.2, want.toFixed(3) + ' kg/s');

  head('2. SPRAY OFF — the pre-#953 tank, bit for bit');
  var g = C.createPrt({}), hS = W.h_g(17.24), gr;
  for (var k = 0; k < 3000; k++) gr = C.stepPrt(g, DT, { mdot_kgs: 1.0, h_kJkg: hS, ctmt_mpa: CT0 });
  for (k = 0; k < 3000; k++) gr = C.stepPrt(g, DT, { ctmt_mpa: CT0, spray_on: false });
  var got = [g.P_mpa, g.T_c, g.m_w, g.h_w, gr.gauge_mpa];
  ckT('the fixture reproduces the develop c228906a tank to the last bit (P, T, mass, h, gauge)',
      JSON.stringify(got) === JSON.stringify(GOLD), JSON.stringify(got));
  ckT('a tank never sprayed carries no spray/drain fields (the save object is the old one)',
      g.spray_kg === undefined && g.drain_kg === undefined, Object.keys(g).join(','));
  var e2 = EN.createEngine({ initial_state: 'cold_shutdown' });
  for (k = 0; k < 50; k++) EN.step(e2, DT);
  ckT('a fresh engine boots AUTO, latch OFF, the tank unsprayed (120 degF is inside the band)',
      e2.prtSprayAuto === true && e2.prtSprayDemand === false && e2.ctm.prt.spray_kg === undefined,
      'auto ' + e2.prtSprayAuto + ' demand ' + e2.prtSprayDemand);

  head('3. SPRAY ON — the design case, the level, the drain, the ledger, the AC gate');
  var d = C.createPrt({});
  d.m_w = M; d.h_w = hF; d.T_c = f2c(DOC.from_f);
  var U0 = d.m_w * d.h_w, P0 = C.stepPrt(d, DT, { ctmt_mpa: CT0 }).gauge_mpa, t = 0, dr;
  while (d.T_c > f2c(DOC.to_f) && t < 3 * 3600) { dr = C.stepPrt(d, DT, { ctmt_mpa: CT0, spray_on: true }); t += DT; }
  ck('200 -> 120 degF with the spray on takes the sourced hour', t / 60, 60, 0.5, 'min');
  ck('the drain holds the level (water mass unchanged)', d.m_w, M, 1e-6, 'kg');
  ckT('the cover gas falls with the water temperature', dr.gauge_mpa < P0 - 0.05,
      (P0 * PSI).toFixed(1) + ' -> ' + (dr.gauge_mpa * PSI).toFixed(1) + ' psig');
  ck('energy ledger: U0 + spray in - drain out = m h', U0 + d.spray_kJ - d.drain_kJ, d.m_w * d.h_w, 1e-6 * U0, 'kJ');
  ck('the spray mass booked = rate x time', d.spray_kg, C.prtSprayKgs() * t, 1e-6 * d.spray_kg, 'kg');
  var a = C.createPrt({}), aM = a.m_w;
  for (k = 0; k < 6000; k++) C.stepPrt(a, DT, { mdot_kgs: 0.5, h_kJkg: hS, ctmt_mpa: CT0, spray_on: true });
  ck('arrivals under one spray rate (0.5 kg/s): the drain carries them, the level holds', a.m_w, aM, 1e-6, 'kg');
  var b = C.createPrt({}), bM = b.m_w;
  for (k = 0; k < 600; k++) C.stepPrt(b, DT, { mdot_kgs: 3.0, h_kJkg: hS, ctmt_mpa: CT0, spray_on: true });
  ck('arrivals past the drain (3 kg/s): the tank fills by (3 - spray rate) x 60 s', b.m_w - bM,
      (3.0 - C.prtSprayKgs()) * 60, 1e-6, 'kg');
  var eb = EN.createEngine({ initial_state: 'cold_shutdown' });
  EN.command(eb, 'prt_spray_auto', false); EN.command(eb, 'prt_spray', true); EN.command(eb, 'station_blackout', true);
  for (k = 0; k < 20; k++) EN.step(eb, DT);
  ckT('a blackout stops the spray: selector stands, nothing delivered (vital AC)',
      eb.prtSprayDemand === true && !(eb.ctm.prt.spray_kg > 0), 'spray_kg ' + eb.ctm.prt.spray_kg);
  var shB = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' });
  EN.command(shB.eng, 'prt_spray_auto', false); EN.command(shB.eng, 'prt_spray', true);
  EN.command(shB.eng, 'station_blackout', true); shB.step(DT);
  var csB = shB.getControlState();
  ckT('control_state under a blackout: prt_spray (selector) true, prt_spray_active (delivery) false',
      csB.prt_spray === true && csB.prt_spray_active === false, JSON.stringify({ d: csB.prt_spray, a: csB.prt_spray_active }));
  var hz = C.stepPrt(C.createPrt({}), 0, { ctmt_mpa: CT0, spray_on: true });
  ckT('a held step (dt 0) reports spray_kgs 0, not undefined', hz.spray_kgs === 0, 'spray_kgs ' + hz.spray_kgs);
  var ea = EN.createEngine({ initial_state: 'cold_shutdown' });
  EN.command(ea, 'prt_spray_auto', false); EN.command(ea, 'prt_spray', true);
  for (k = 0; k < 20; k++) EN.step(ea, DT);
  ck('with AC the engine delivers the sized rate (20 steps)', ea.ctm.prt.spray_kg, C.prtSprayKgs() * 20 * DT, 1e-9, 'kg');

  head('4. PRT HI TEMP — the instrument, 200 degF, full stack');
  var AL = RD.PWR_CONFIG.protection.alarms, row = AL.filter(function (x) { return x.id === 'prt_temp_hi'; })[0] || {};
  ckT('one row, reading the prt_temp instrument, direction high', row.instrument === 'prt_temp' && row.direction === 'high',
      JSON.stringify({ i: row.instrument, d: row.direction }));
  ck('setpoint = 200 degF (WTSM design-discharge final temperature)', row.setpoint, f2c(DOC.alarm_f), 0.005, 'degC');
  function annunciate(Tc, steps) {
    var sh = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' });
    EN.command(sh.eng, 'prt_spray_auto', false);   /* the alarm alone: the automatic spray would cool the 205 degF case */
    var L = new RD.ControlLayer(sh, sh.getProtectionConfig());
    for (var j = 0; j < 20; j++) { sh.step(DT); if (j % 5 === 4) L.evaluate(sh.getInstruments(), 5 * DT); }
    var p = sh.eng.ctm.prt; p.h_w = W.h_l_sat(Tc); p.T_c = Tc;
    for (j = 0; j < steps; j++) { sh.step(DT); if (j % 5 === 4) L.evaluate(sh.getInstruments(), 5 * DT); }
    return { st: L.alarmStates.prt_temp_hi, ins: sh.getInstruments().prt_temp, tru: sh.getTrueState().prt_temp_c };
  }
  var hot = annunciate(f2c(205), 1200), warm = annunciate(f2c(195), 1200), lag = annunciate(f2c(205), 10);
  ckT('205 degF, 2 min on: PRT HI TEMP in', hot.st !== 'clear' && hot.st !== undefined, JSON.stringify(hot));
  ckT('195 degF, 2 min on: clear', warm.st === 'clear', JSON.stringify(warm));
  ckT('HR1: 1 s after a jump to 205 degF the TRUTH is past the line and the lagged instrument is not — clear',
      lag.st === 'clear' && lag.tru > row.setpoint && lag.ins < row.setpoint, JSON.stringify(lag));
  ck('the instrument settles on the tank temperature (205 degF case)', hot.ins, f2c(205), 0.3, 'degC');

  head('5. THE COMMANDS — engine-level, validated, saved; no shell action');
  var sh5 = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' });
  function refusedE(e, cmd, v, re) { try { EN.command(e, cmd, v); return false; } catch (x) { return re.test(x.message); } }
  ckT('in AUTO a manual prt_spray is REFUSED by name (the controller owns the latch)',
      refusedE(sh5.eng, 'prt_spray', true, /prt_spray REFUSED — the PRT spray is automatic/) && sh5.eng.prtSprayDemand === false, '');
  ckT('prt_spray_auto "yes" / 1 / undefined are REFUSED by name, auto untouched',
      refusedE(sh5.eng, 'prt_spray_auto', 'yes', /prt_spray_auto REFUSED/) && refusedE(sh5.eng, 'prt_spray_auto', 1, /prt_spray_auto REFUSED/) &&
      refusedE(sh5.eng, 'prt_spray_auto', undefined, /prt_spray_auto REFUSED/) && sh5.eng.prtSprayAuto === true, '');
  var noAct = false; try { sh5.applyCommand({ action: 'set_prt_spray', on: true }); } catch (x) { noAct = /unknown action/.test(x.message); }
  ckT('the shell has no set_prt_spray action any more (the board button is gone)', noAct, '');
  EN.command(sh5.eng, 'prt_spray_auto', false); EN.command(sh5.eng, 'prt_spray', true); sh5.step(DT);
  var cs5 = sh5.getControlState();
  ckT('manual mode: prt_spray true -> control_state prt_spray, prt_spray_active true, prt_spray_auto false',
      cs5.prt_spray === true && cs5.prt_spray_active === true && cs5.prt_spray_auto === false,
      JSON.stringify({ d: cs5.prt_spray, a: cs5.prt_spray_active, m: cs5.prt_spray_auto }));
  ckT('manual prt_spray "yes" / 1 are REFUSED by name, the selector untouched',
      refusedE(sh5.eng, 'prt_spray', 'yes', /prt_spray REFUSED — needs/) && refusedE(sh5.eng, 'prt_spray', 1, /prt_spray REFUSED — needs/) &&
      sh5.eng.prtSprayDemand === true, '');
  var sv = JSON.parse(JSON.stringify(sh5.saveState()));
  var sh6 = new RD2.shell.PWR2Engine({ initial_state: 'hot_full_power' }); sh6.loadState(sv); sh6.step(DT);
  ckT('a save round-trips manual mode with the selector ON (and it keeps spraying)', sh6.getControlState().prt_spray === true &&
      sh6.getControlState().prt_spray_active === true && sh6.getControlState().prt_spray_auto === false, '');
  var old = JSON.parse(JSON.stringify(sv)); delete old.state.scalars.prtSprayAuto;
  var sh8 = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' }); EN.command(sh8.eng, 'prt_spray_auto', false);
  sh8.loadState(old);
  ckT('a pre-auto save (spray ON, no auto field) loads AUTO and keeps the latch',
      sh8.getControlState().prt_spray_auto === true && sh8.eng.prtSprayDemand === true, JSON.stringify(sh8.getControlState().prt_spray_auto));
  sh8.step(DT);
  ckT('... and on its next step the controller drops the latch, the tank being at 120 degF', sh8.eng.prtSprayDemand === false, '');
  delete old.state.scalars.prtSprayDemand;
  var sh7 = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' }); EN.command(sh7.eng, 'prt_spray_auto', false);
  EN.command(sh7.eng, 'prt_spray', true); sh7.loadState(old);
  ckT('a pre-#953 save (neither field) loads the latch OFF at once (before any controller step)', sh7.eng.prtSprayDemand === false, '');
  sh7.step(DT);
  ckT('a pre-#953 save (neither field) loads AUTO, spray OFF', sh7.getControlState().prt_spray === false &&
      sh7.getControlState().prt_spray_active === false && sh7.getControlState().prt_spray_auto === true, '');
  EN.command(sh5.eng, 'prt_spray', false); sh5.step(DT);
  ckT('manual prt_spray false turns it off', sh5.getControlState().prt_spray === false && sh5.getControlState().prt_spray_active === false, '');
  EN.command(sh5.eng, 'prt_spray', true); EN.command(sh5.eng, 'prt_spray_auto', true); EN.command(sh5.eng, 'prt_spray_auto', false);
  ckT('auto -> manual drops the latch (the pre-auto plant, spray off)', sh5.eng.prtSprayDemand === false, '');

  head('6. AUTOMATIC SPRAY — manual mode first, then the band (200 on / 120 off, the INSTRUMENT)');
  /* ride(T0 degF, auto, seconds, fail): a cold-shutdown plant whose tank is set to T0 after 2 s;
   * returns the first ON / OFF times, the instrument at each, and the tank at the end. */
  function ride(T0f, auto, secs, failLow) {
    var sh = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' });
    if (!auto) EN.command(sh.eng, 'prt_spray_auto', false);
    for (var j = 0; j < 20; j++) sh.step(DT);
    var p = sh.eng.ctm.prt; p.h_w = W.h_l_sat(f2c(T0f)); p.T_c = f2c(T0f);
    if (failLow) EN.command(sh.eng, 'instrument_fail', { id: 'prt_temp', mode: 'low' });
    var r = { on: null, off: null, onInd: null, offInd: null, maxAfterOn: -1e9 }, prev = false;
    for (j = 0; j < secs / DT; j++) {
      sh.step(DT);
      var d = sh.eng.prtSprayDemand, ind = c2f(sh.eng.ins.reading.prt_temp);
      if (d && !prev && r.on === null) { r.on = j * DT; r.onInd = ind; }
      if (!d && prev && r.off === null) { r.off = j * DT; r.offInd = ind; }
      if (r.on !== null && r.off === null) r.maxAfterOn = Math.max(r.maxAfterOn, c2f(sh.eng.ctm.prt.T_c));
      prev = d;
      if (r.off !== null && j * DT > r.off + 60) break;   /* a minute past the stop is enough to see it stay off */
    }
    r.endF = c2f(sh.eng.ctm.prt.T_c); r.endDemand = sh.eng.prtSprayDemand; r.sprayKg = sh.eng.ctm.prt.spray_kg || 0;
    return r;
  }
  var man = ride(205, false, 600);
  ckT('MANUAL (auto OFF): a 205 degF tank keeps its heat for 10 min, nothing sprayed',
      man.on === null && man.sprayKg === 0 && Math.abs(man.endF - 205) < 0.5, JSON.stringify(man));
  var au = ride(205, true, 3 * 3600);
  ckT('AUTO: the spray starts within the 10 s instrument lag once the reading reaches 200 degF',
      au.on !== null && au.on < 30 && au.onInd >= 200 && au.onInd < 200.5, JSON.stringify({ on: au.on, ind: au.onInd }));
  ckT('AUTO: it stops when the reading reaches 120 degF and stays off', au.off !== null && au.offInd <= 120 && au.offInd > 119.5 &&
      au.endDemand === false && au.endF > 119 && au.endF < 121, JSON.stringify({ off: au.off, ind: au.offInd, end: au.endF }));
  var m0 = C.createPrt({}).m_w, h80 = W.h_l_sat(f2c(DOC.spray_water_f));
  ck('AUTO: 205 -> 120 degF on the well-mixed exponential of the boot tank (M0 / rate) ln((h205-h80)/(h120-h80))',
     au.off / 60, m0 / C.prtSprayKgs() * Math.log((W.h_l_sat(f2c(205)) - h80) / (W.h_l_sat(f2c(120)) - h80)) / 60, 1.0, 'min');
  var mid = ride(195, true, 600);
  ckT('AUTO: a 195 degF tank (inside the band, latch off) is never sprayed', mid.on === null && mid.sprayKg === 0, JSON.stringify(mid));
  /* SI ISOLATES THE SPRAY (2026-12-18): Ginna UFSAR Table 6.2 penetration 121a, valve 508 "Fails closed"; TECo
   * Davis-Besse 1977-09-24 (ML19322C362): "the quench tank cooling being isolated by the SFAS actuation". */
  var shS = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' });
  for (k = 0; k < 20; k++) shS.step(DT);
  var pS = shS.eng.ctm.prt; pS.h_w = W.h_l_sat(f2c(205)); pS.T_c = f2c(205); shS.eng.pt.si = true;
  for (k = 0; k < 1200; k++) shS.step(DT);
  var csS = shS.getControlState();
  ckT('SI active, tank at 205 degF for 2 min: the latch calls for spray, nothing is delivered, control_state says isolated',
      shS.eng.prtSprayDemand === true && !(pS.spray_kg > 0) && csS.prt_spray_active === false && csS.prt_spray_isolated === true &&
      c2f(pS.T_c) > 204.5, JSON.stringify({ d: shS.eng.prtSprayDemand, kg: pS.spray_kg, iso: csS.prt_spray_isolated, T: c2f(pS.T_c) }));
  var refR = false; try { EN.command(shS.eng, 'prt_spray_reopen', true); } catch (x) { refR = /prt_spray_reopen REFUSED/.test(x.message); }
  ckT('reopen while SI is active is REFUSED by name', refR && shS.eng.prtSprayIsolated === true, '');
  EN.command(shS.eng, 'reset_si', true);
  for (k = 0; k < 200; k++) shS.step(DT);
  ckT('SI reset does NOT reopen it (Ginna UFSAR 6.2.4.4.1): still isolated, nothing delivered after 20 s', shS.eng.pt.si === false &&
      !(pS.spray_kg > 0) && shS.getControlState().prt_spray_isolated === true, 'spray_kg ' + pS.spray_kg);
  var svI = JSON.parse(JSON.stringify(shS.saveState())), shI = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' }); shI.loadState(svI);
  ckT('a save round-trips the isolation latch', shI.eng.prtSprayIsolated === true, '');
  EN.command(shS.eng, 'prt_spray_reopen', true);
  for (k = 0; k < 20; k++) shS.step(DT);
  ckT('the deliberate reopen: the spray resumes (the tank is still above 120 degF)', pS.spray_kg > 0 &&
      shS.getControlState().prt_spray_isolated === false, 'spray_kg ' + pS.spray_kg);
  /* critic H1 (2026-12-18): the latch must set on a COOL tank and with AC lost, not only while the spray is called for */
  function siCool(loseAc) {
    var sh = new RD2.shell.PWR2Engine({ initial_state: 'cold_shutdown' });
    for (var j = 0; j < 20; j++) sh.step(DT);
    sh.eng.pt.si = true; if (loseAc) EN.command(sh.eng, 'station_blackout', true);
    for (j = 0; j < 50; j++) sh.step(DT);
    EN.command(sh.eng, 'reset_si', true); if (loseAc) EN.command(sh.eng, 'station_blackout', false);
    for (j = 0; j < 20; j++) sh.step(DT);
    var p = sh.eng.ctm.prt; p.h_w = W.h_l_sat(f2c(205)); p.T_c = f2c(205);
    for (j = 0; j < 600; j++) sh.step(DT);
    return { kg: p.spray_kg || 0, iso: sh.eng.prtSprayIsolated, d: sh.eng.prtSprayDemand, ac: !sh.eng.elec.blackout };
  }
  var c1 = siCool(false), c2 = siCool(true);
  ckT('SI on a 120 degF tank, reset, then 205 degF for 60 s: the latch holds, nothing sprayed', c1.d === true && c1.iso === true && c1.kg === 0, JSON.stringify(c1));
  ckT('the same with AC lost during the SI (restored after the reset): nothing sprayed', c2.ac === true && c2.d === true && c2.iso === true && c2.kg === 0, JSON.stringify(c2));
  var blind = ride(205, true, 600, true);
  ckT('HR1: with the prt_temp channel failed LOW the controller never sees 205 degF — no spray', blind.on === null && blind.sprayKg === 0,
      JSON.stringify(blind));
}

var MUTATIONS = [
  ['the design time leaves the source (1 h -> 2 h)', 'pwr2_containment', 'design_time_s: 3600,', 'design_time_s: 7200,'],
  ['the spray water temperature moves (80 -> 100 degF)', 'pwr2_containment', 'spray_water_f: 80,', 'spray_water_f: 100,'],
  ['the sizing forgets the design-discharge steam', 'pwr2_containment', '    var M = M0 + mSteam;', '    var M = M0;'],
  ['spray runs when OFF', 'pwr2_containment', 'if (drivers.spray_on === true) {', 'if (true) {'],
  ['the drain stops (the spray fills the tank)', 'pwr2_containment', '      p.m_w += sprayM - drainM;', '      p.m_w += sprayM;'],
  ['the drain ignores the arrivals', 'pwr2_containment', 'var drainM = sprayM + Math.min(dm, sprayM);', 'var drainM = sprayM;'],
  ['the drain has no capacity limit', 'pwr2_containment', 'var drainM = sprayM + Math.min(dm, sprayM);', 'var drainM = sprayM + dm;'],
  ['the drain is booked at the spray enthalpy', 'pwr2_containment', 'p.drain_kJ = (p.drain_kJ || 0) + drainM * p.h_w;', 'p.drain_kJ = (p.drain_kJ || 0) + drainM * hS;'],
  ['the engine ignores vital AC', 'pwr2_engine', 'spray_on: eng.prtSprayDemand === true && acAvail && !eng.prtSprayIsolated });', 'spray_on: eng.prtSprayDemand === true && !eng.prtSprayIsolated });'],
  /* RETIRED 2026-12-18: 'the engine boots with the spray ON' — benign since the spray is automatic: the tank boots at
   * 120 degF, the OFF point, so the controller drops the latch on step 1 before any water is delivered. */
  ['the engine accepts any value', 'pwr2_engine', "if (value !== true && value !== false) {", 'if (false) {'],
  ['the engine boots in MANUAL', 'pwr2_engine', '    eng.prtSprayAuto = true;\n', '    eng.prtSprayAuto = false;\n'],
  ['the auto ON point moves (200 -> 250 degF)', 'pwr2_containment', 'auto_on_f: 200,', 'auto_on_f: 250,'],
  ['the auto OFF point moves (120 -> 160 degF)', 'pwr2_containment', 'auto_off_f: 120,', 'auto_off_f: 160,'],
  ['SI does not isolate the spray', 'pwr2_engine', '    if (eng.pt.si === true) eng.prtSprayIsolated = true;\n', ''],
  ['the SI reset reopens it (no latch)', 'pwr2_engine', '    if (eng.pt.si === true) eng.prtSprayIsolated = true;\n', '    eng.prtSprayIsolated = eng.pt.si === true;\n'],
  ['the latch is back behind the && (critic H1)', 'pwr2_engine', '    if (eng.pt.si === true) eng.prtSprayIsolated = true;\n', '    if (eng.pt.si === true && eng.prtSprayDemand === true && acAvail) eng.prtSprayIsolated = true;\n'],
  ['reopen accepted during SI', 'pwr2_engine', "if (eng.pt.si === true) throw new Error('pwr2_engine: prt_spray_reopen REFUSED", "if (false) throw new Error('pwr2_engine: prt_spray_reopen REFUSED"],
  ['control_state never reports the isolation', 'pwr2_shell', "prt_spray_isolated: e.prtSprayIsolated === true,", 'prt_spray_isolated: false,'],
  ['the save drops the isolation latch', 'pwr2_shell', '        prtSprayIsolated: e.prtSprayIsolated === true,\n', ''],
  ['the controller reads truth (HR1)', 'pwr2_engine', 'var prtInd = eng.ins.reading.prt_temp !== undefined ? eng.ins.reading.prt_temp : eng.ctm.prt.T_c;', 'var prtInd = eng.ctm.prt.T_c;'],
  ['no hysteresis (off below 200)', 'pwr2_engine', 'else if (prtInd <= CT.f2c(CT.PRT_SPRAY.auto_off_f)) eng.prtSprayDemand = false;', 'else eng.prtSprayDemand = false;'],
  ['the controller runs in MANUAL too', 'pwr2_engine', '    if (eng.prtSprayAuto !== false) {\n      var prtInd', '    if (true) {\n      var prtInd'],
  ['a manual write is accepted in AUTO', 'pwr2_engine', "if (eng.prtSprayAuto !== false) {\n          throw new Error('pwr2_engine: prt_spray REFUSED — the PRT", "if (false) {\n          throw new Error('pwr2_engine: prt_spray REFUSED — the PRT"],
  ['auto -> manual keeps the latch', 'pwr2_engine', 'if (value === false && eng.prtSprayAuto !== false) eng.prtSprayDemand = false;', ''],
  ['control_state reports auto always ON', 'pwr2_shell', 'prt_spray_auto: e.prtSprayAuto !== false,', 'prt_spray_auto: true,'],
  ['the save drops the auto mode', 'pwr2_shell', '        prtSprayAuto: e.prtSprayAuto !== false,\n', ''],
  ['an old save keeps the mode it was loaded over', 'pwr2_shell', 'if (st.scalars.prtSprayAuto === undefined) e.prtSprayAuto = true;', ''],
  ['control_state reports delivery as the demand (critic round 1, L3)', 'pwr2_shell', 'prt_spray_active: !!(e._lastCtr && e._lastCtr.prt && e._lastCtr.prt.spray_kgs > 0),', 'prt_spray_active: e.prtSprayDemand === true,'],
  ['the held step omits spray_kgs', 'pwr2_containment', "level_frac: p.m_w / W.rho_l_sat(p.T_c) / p.V_m3, spray_kgs: 0 };", "level_frac: p.m_w / W.rho_l_sat(p.T_c) / p.V_m3 };"],
  ['the save drops the selector', 'pwr2_shell', '        prtSprayDemand: e.prtSprayDemand === true,\n', ''],
  ['an old save keeps whatever the plant had', 'pwr2_shell', 'if (st.scalars.prtSprayDemand === undefined) e.prtSprayDemand = false;', ''],
  ['PRT HI TEMP setpoint moves to the 114 degF spray trigger', 'pwr_control', "direction: 'high',     setpoint: 93.33, priority: 'caution', panel: 'A'", "direction: 'high',     setpoint: 45.56, priority: 'caution', panel: 'A'"],
  ['PRT HI TEMP reads the wrong channel', 'pwr_control', "{ id: 'prt_temp_hi',    instrument: 'prt_temp',", "{ id: 'prt_temp_hi',    instrument: 'containment_temp',"],
  ['the board instrument has no lag (reads truth)', 'pwr_config', "prt_temp:                { lag: 10.0,", "prt_temp:                { lag: 0,"],
  ['the board instrument reads the wrong field', 'pwr_instruments', "prt_temp: 'prt_temp_c',", "prt_temp: 'containment_temp_c',"]
];

var rec = [];
console.log('\nPWR2 — PRT SPRAY AND PRT HI TEMP (#953)');
runSuite(loadAll(null), rec, false);
var fail = rec.filter(function (r) { return !r.ok; }).length, pass = rec.length - fail;
if (fail > 0) {
  console.log('  run_pwr2_prt_spray: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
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
loadAll(null);
console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (sel.length - blind) + '/' + sel.length + ' mutations caught' +
  (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_prt_spray: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0) ? 1 : 0);
