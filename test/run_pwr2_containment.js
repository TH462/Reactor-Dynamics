/* run_pwr2_containment.js — Layer 5 gate: containment. (#479)
 *
 * THE INITIAL CONDITION IS THE LOAD-BEARING CHECK, which is not obvious.
 *
 * Containment starts at a SOURCED state — 125 °F and 0 psig (Ginna ch6 §6.2.2.1.2.2, normal operation; was ch15's 1.0 psig) — and reproducing it
 * requires the air-mass derivation, the vapour partial pressure and the flash solve to ALL be
 * right at once. Two separate defects in this file were caught by exactly that check and by
 * nothing else:
 *   the flash residual was seeded with ENTHALPY where it works in internal energy, a 6 % error
 *   that reported 392 °F for a containment the source says starts at 125;
 *   and the bisection was unbounded, so on a state with almost no water in it the solver ran to
 *   its own upper limit and reported 698 °F.
 * Both produced a perfectly stable, plausible-looking transient afterwards. **The transient is
 * where the physics shows; the initial condition is where the arithmetic shows.**
 *
 * ⚠ AND THE FLASH IS WHAT MAKES IT A CONTAINMENT RATHER THAN A HEATER. A version without it never
 * condensed anything — the sump stayed at 0 kg for the whole event — so all the latent heat went
 * into sensible temperature and it read 530 °F. So the gate checks that a SUMP FORMS, which is the
 * one observable that separates the two.
 *
 * Run: node test/run_pwr2_containment.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var E = path.join(__dirname, '..', 'engines', 'pwr2');
var LIB = path.join(E, 'pwr2_containment.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core', 'pwr2_loop', 'pwr2_sources',
 'pwr2_cvcs', 'pwr2_break'].forEach(function (f) { require(path.join(E, f + '.js')); });
var RD = globalThis.RD.pwr2, W = RD.water, S = RD.sources, B = RD.break_;

function loadFrom(src) {
  var root = { RD: { pwr2: { water: RD.water, vtable: RD.vtable, cvcs: RD.cvcs } } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.containment;';
  return new Function('RD_ROOT', body)(root);
}

/* THE SOURCE, RETYPED — Ginna UFSAR ch15 (ML20339A101): "Containment net free volume, ft3 1E6";
 * and ch6 (ML20339A065) §6.2.2.1.2.2: "Normal operation atmosphere conditions are 125 °F ... and pressure
 * of 14.7 psia" — the plant as operated (owner ruling 2026-12-15; the ch15 analysis value, "125ºF and
 * 1.0 psig", is the conservative bound this plant departs from). */
var DOC = { free_volume_ft3: 1.0e6, init_f: 125.0, init_psig: 0.0 };

function runSuite(C, rec, quiet) {
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(56) +
      'got ' + got.toFixed(4) + ' want ' + want.toFixed(4) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function head(s) { if (!quiet) console.log('\n' + s); }
  function blowInto(secs, area) {
    var sys = S.createPlant({ h: W.h_l(304.5, 15.41), P: 15.41 });
    var br = B.createBreak({ area_m2: area === undefined ? 0.001 : area, open: true });
    var ct = C.createContainment({}), r = null, cr = null;
    for (var i = 0; i < Math.round(secs / 0.02); i++) {
      r = B.stepBreak(br, sys, 0.02, { backpressure_mpa: cr ? cr.containment_pressure_mpa : undefined });
      /* #585 — the plant's acceptance books: ledger and containment intake both ride the core's
       * verdict, so a held step can neither book nor deliver. (Order swap is inert: containment
       * feeds back only through NEXT step's backpressure.) */
      var p = S.stepPlant(sys, 0.02, { sources: [r.source] });
      if (p.held !== true) {
        B.book(br, r);
        cr = C.stepContainment(ct, 0.02, { mdot_kgs: r.mdot_kgs, h_kJkg: r.source.h });
      }
    }
    return { cr: cr, br: br, sys: sys, ct: ct };
  }

  /* ---- CONSTRUCTION ----------------------------------------------------------------------- */
  head('CONSTRUCTION  [a caller argument that never arrives is invisible to a physics check]');
  ck('caller free volume reaches the plant',
     C.createContainment({ free_volume_m3: 1234 }).V_m3, 1234, 1e-12, 'm3');
  ck('caller temperature reaches the plant',
     C.createContainment({ temp_c: 40 }).T_c, 40, 1e-12, 'degC');
  ckT('caller pressure reaches the plant', (function () {
        var a = C.createContainment({}), b = C.createContainment({ pressure_mpa: 0.3 });
        return b.m_air > a.m_air * 1.5;
      })(), 'a higher initial pressure means MORE air in the same volume');

  /* ---- SOURCED, AND THE INITIAL CONDITION IS THE CHECK ------------------------------------ */
  head('THE INITIAL CONDITION  [it takes the air mass, the vapour pressure AND the flash solve]');
  ck('the anchor free volume matches the source', C.CTMT.ginna_free_volume_ft3,
     DOC.free_volume_ft3, 1e-9, 'ft3');
  ck('the sourced pre-accident temperature', C.CTMT.initial_temp_f, DOC.init_f, 1e-12, 'degF');
  ck('the sourced pre-accident pressure', C.CTMT.initial_psig, DOC.init_psig, 1e-12, 'psig');
  var ct0 = C.createContainment({});
  var r0 = C.stepContainment(ct0, 0.02, {});
  ck('a fresh containment REPRODUCES the sourced temperature',
     r0.containment_temp_c * 9 / 5 + 32, DOC.init_f, 0.1, 'degF');
  ck('...and the sourced pressure', r0.pressure_psig, DOC.init_psig, 0.02, 'psig');
  ckT('...and the solver is NOT sitting on its bound to do it', r0.solver_clamped === false,
      'a version seeded with enthalpy instead of internal energy clamped here and read 392 degF');
  ckT('free volume is on the VOLUME basis, with CVCS', (function () {
        return Math.abs(C.volumeScale() - RD.cvcs.volumeScale()) < 1e-12;
      })(), 'containment holds the primary INVENTORY when it flashes, so it scales like CVCS and ' +
            'not like ECCS/RHR/condenser — D1 and run_pwr2_bases carry the reasoning');
  ck('the volume power-... sorry, VOLUME-scales to this plant', C.freeVolumeM3() * 35.3147,
     DOC.free_volume_ft3 * RD.cvcs.volumeScale(), 5, 'ft3');

  /* ---- THE FLASH ---------------------------------------------------------------------------- */
  head('THE FLASH  [a sump forming is what separates a containment from a heater]');
  var b60 = blowInto(60);
  ckT('A SUMP FORMS', b60.cr.m_sump_kg > 100,
      b60.cr.m_sump_kg.toFixed(0) + ' kg condensed — a version without the flash held ZERO and ' +
      'put all the latent heat into temperature, reading 530 degF');
  ckT('...and the atmosphere stays SATURATED once it has', b60.cr.saturated === true, '');
  ckT('temperature stays in a physical range', b60.cr.containment_temp_c * 9 / 5 + 32 > 150 &&
      b60.cr.containment_temp_c * 9 / 5 + 32 < 300,
      (b60.cr.containment_temp_c * 9 / 5 + 32).toFixed(1) + ' degF at 60 s');
  ckT('...and the solver never reaches its bound during the event',
      b60.cr.solver_clamped === false, '');
  /* ⚠ #544: THE LEDGER IS AIR-INCLUSIVE, checked as a CLOSURE — a full revert to the
   * water-only build is self-consistent (its own seed matches its own residual), so the IC
   * checks alone cannot see it. Recomputing the atmosphere's total internal energy at the
   * REPORTED state and requiring it to equal the ledger fails the water-only build by the
   * whole air term, ~1.4 GJ here. */
  /* ⚠ THE 200 degC BOUND IS STILL LOAD-BEARING WITH THE AIR CARRIED (#544). The air term
   * fixed the near-empty IC that used to expose an unbounded search, sending that mutation
   * blind — but at post-blowdown water masses the residual still FALLS past the h_g peak
   * (measured at 6,000 kg: U(190 degC) = 17.0 GJ > U(370) = 13.8 GJ), so an unbounded
   * bisection reads residual(370) < 0 and parks on its own top. This state pins the branch. */
  ckT('a hot unsaturated atmosphere solves on the PHYSICAL branch, not the far wall', (function () {
        var hot = C.createContainment({});
        var TK = 190 + 273.15, Ps = W.P_sat(190);
        hot.m_water = 6000;
        hot.U_total_kJ = 6000 * (W.h_g(Ps) - 0.4615 * TK) + hot.m_air * 0.718 * TK;
        var out = C.stepContainment(hot, 0.02, {});
        return Math.abs(out.containment_temp_c - 190) < 0.5 && out.solver_clamped === false;
      })(), 'an unbounded search latches the falling branch and reports 370 degC for a 190 degC state');
  ckT('the energy ledger closes AIR-INCLUSIVE at the reported state', (function () {
        var TK = b60.cr.containment_temp_c + 273.15;
        var Ps = W.P_sat(b60.cr.containment_temp_c);
        var U = b60.cr.m_vapour_kg * (W.h_g(Ps) - 0.4615 * TK) +
                b60.cr.m_sump_kg * W.h_f(Ps) +
                b60.cr.m_air * 0.718 * TK;
        return b60.ct.U_total_kJ !== undefined &&
               Math.abs(U - b60.ct.U_total_kJ) < 0.01 * Math.abs(b60.ct.U_total_kJ);
      })(), 'water-only ledger misses the air\'s ~1.4 GJ (and the field itself)');
  /* ⚠ AND THE CLAMP FLAG NEEDS A CASE THAT ACTUALLY CLAMPS. Both checks above assert it is FALSE,
   * so a version hardcoding `false` satisfies them and the flag stops meaning anything -- the
   * injection self-test found exactly that. Driving a deliberately undersized containment past the
   * bound is the only way to see the flag work, and a flag nobody has seen raised is not a flag. */
  ckT('an OVER-DRIVEN containment reports the solver clamp rather than hiding it', (function () {
        var tiny = C.createContainment({ free_volume_m3: 20 });
        var out = null;
        for (var i = 0; i < 200; i++) {
          out = C.stepContainment(tiny, 0.02, { mdot_kgs: 50, h_kJkg: 2700 });
        }
        return out.solver_clamped === true;
      })(), 'a 20 m3 containment taking a full break says so, instead of quietly reporting 200 degC ' +
            'as though it were a solution');

  /* ---- THE COUPLING ------------------------------------------------------------------------ */
  head('THE COUPLING  [pressure and temperature RISE, driven by the break]');
  var b5 = blowInto(5), b30 = blowInto(30);
  ckT('pressure rises monotonically with the mass delivered',
      b5.cr.containment_pressure_mpa < b30.cr.containment_pressure_mpa &&
      b30.cr.containment_pressure_mpa < b60.cr.containment_pressure_mpa,
      b5.cr.pressure_psig.toFixed(2) + ' -> ' + b30.cr.pressure_psig.toFixed(2) + ' -> ' +
      b60.cr.pressure_psig.toFixed(2) + ' psig');
  ckT('temperature rises with it', b5.cr.containment_temp_c < b60.cr.containment_temp_c, '');
  /* ⚠ COMPARED ON GAUGE PRESSURE, NOT ABSOLUTE. The first version used containment_pressure_mpa,
   * which carries the ~0.101 MPa atmospheric offset, and that offset DILUTES every ratio: doubling
   * the break gives 10.40 -> 17.60 psig, a 1.69x RISE, but only 1.287x in absolute terms -- which
   * failed a 1.3x bar for a response that is plainly strong. The meaningful quantity is the rise
   * above ambient, and comparing absolutes was the same unit mismatch that has caught me before. */
  var big = blowInto(30, 0.002);
  ckT('a BIGGER break pressurises it faster', big.cr.pressure_psig > b30.cr.pressure_psig * 1.5,
      b30.cr.pressure_psig.toFixed(2) + ' -> ' + big.cr.pressure_psig.toFixed(2) +
      ' psig at double the area');
  ck('every kg the break discharged arrived', b60.cr.mass_in_kg, b60.br.discharged_kg, 1e-6, 'kg');
  ckT('the water inventory is vapour PLUS sump, with nothing lost between them',
      Math.abs(b60.cr.m_water - (b60.cr.m_vapour_kg + b60.cr.m_sump_kg)) < 1e-6, '');
  /* The bar only says the steam is a real share, so the sum is a test. #946, 2026-12-23: 0.3 of the air's, was 0.5: the choked break
   * puts out less in 60 s, steam at 0.48 of the air (1.09 before). */
  ckT('pressure is air PLUS steam (Dalton), not one of them',
      Math.abs(b60.cr.containment_pressure_mpa - (b60.cr.P_air_mpa + b60.cr.P_steam_mpa)) < 1e-12 &&
      b60.cr.P_steam_mpa > b60.cr.P_air_mpa * 0.3,
      'air ' + b60.cr.P_air_mpa.toFixed(4) + ' + steam ' + b60.cr.P_steam_mpa.toFixed(4) + ' MPa');
  ckT('the air mass is CONSERVED — containment does not leak in this model',
      Math.abs(b60.cr.m_air - r0.m_air) < 1e-9, 'declared: no leakage path is modelled');

  /* ---- NORMAL-OPERATION FAN COOLERS (#894) ---------------------------------------------------
   * The bifurcation, not an absence: ONE small steady leak, ridden 4 h twice — with the normal fans
   * it must level off under the 3.5 psig safety-injection backup, without them it must cross it.
   * 0.152 kg/s is the full-stack 5 % seal-leak flow (#894, INHERITED from the audit); the water is
   * cold-leg liquid at 2235 psig. An intact containment with the fans running must not move. */
  head('NORMAL FAN COOLERS  [UFSAR ch6 6.2.2.1.2.1: "all four CRFC units during MODES 1 and 2"; TS Bases B 3.6.6 floor "at least two"]');
  function leakRide(drv, secs) {
    var ct = C.createContainment({}), cr = null, h = W.h_l(290, 15.51), at3 = null;
    for (var i = 0; i < secs; i++) {
      var d = { mdot_kgs: 0.152, h_kJkg: h };
      Object.keys(drv).forEach(function (k) { d[k] = drv[k]; });
      cr = C.stepContainment(ct, 1.0, d);
      if (i === secs - 3600) at3 = cr.containment_pressure_mpa;
    }
    return { cr: cr, at3: at3 };
  }
  var SI_MPA = (3.5 + 14.696) / 145.0377;
  /* #799 (2026-12-15): with the structural heat sinks the no-fan leg crosses at 6.9 h (MEASURED, 24,938 s;
   * 2.76 psig at 4 h), not inside 4 h — the walls take 0.13 MW of the leak's heat. Ridden 8 h. HR10: the
   * claim (fans level a leak that would otherwise reach SI) is kept; only the horizon moved. */
  var lkF = leakRide({ fan_normal: true }, 4 * 3600), lkN = leakRide({}, 14 * 3600);
  ckT('normal fans: a small leak LEVELS OFF under the 3.5 psig SI backup',
      lkF.cr.containment_pressure_mpa < SI_MPA &&
      Math.abs(lkF.cr.containment_pressure_mpa - lkF.at3) * 145.0377 < 0.02,
      (lkF.cr.containment_pressure_mpa * 145.0377).toFixed(3) + ' psia at 4 h, moved ' +
      ((lkF.cr.containment_pressure_mpa - lkF.at3) * 145.0377).toFixed(4) + ' psi in the last hour');
  ckT('...and the SAME leak with no fans crosses it inside 14 h (the other branch; the walls slow it, #799; from 0 psig, 2026-12-15: 18.202 psia at 12 h against 18.196)',
      lkN.cr.containment_pressure_mpa > SI_MPA,
      (lkN.cr.containment_pressure_mpa * 145.0377).toFixed(3) + ' psia at 14 h');
  ckT('normal operation runs the sourced FOUR units (UFSAR 6.2.2.1.2.1); the realign, alone or with them, also runs four — it never drops a running fan',
      C.CS.crfc_units_normal === 4 && lkF.cr.fan_units === 4 && lkN.cr.fan_units === 0 &&
      C.stepContainment(C.createContainment({}), 0.02, { fan_normal: true, fan_active: true }).fan_units === C.CS.crfc_units_normal &&
      C.stepContainment(C.createContainment({}), 0.02, { fan_active: true }).fan_units === C.CS.crfc_units_normal && C.CS.crfc_units === 2,
      'normal ' + C.CS.crfc_units_normal + ', realign alone ' + C.stepContainment(C.createContainment({}), 0.02, { fan_active: true }).fan_units);
  var intact = C.createContainment({}), qr = null;
  for (var q = 0; q < 3600; q++) qr = C.stepContainment(intact, 1.0, { fan_normal: true });
  ckT('an intact containment with the fans running stays at its sourced 125 degF and 0 psig',
      Math.abs(qr.containment_temp_c - 51.6667) < 1e-3 && qr.fan_kW === 0,
      (qr.containment_temp_c * 1.8 + 32).toFixed(3) + ' degF, ' + qr.fan_kW + ' kW');

  /* ---- REFUSAL ------------------------------------------------------------------------------ */
  head('REFUSAL  [the energy a discharge carries is the whole of what pressurises containment]');
  ckT('mass arriving without an enthalpy throws', (function () {
        try { C.stepContainment(C.createContainment({}), 0.02, { mdot_kgs: 10 }); return false; }
        catch (e) { return /h_kJkg/.test(e.message); }
      })(), '');
  ckT('...but a quiet containment with no flow does not', (function () {
        try { C.stepContainment(C.createContainment({}), 0.02, {}); return true; }
        catch (e) { return false; }
      })(), '');

  /* ---- THE PRESSURIZER RELIEF TANK (owner request 2026-12-12) --------------------------------
   * Sources RETYPED from WTSM §3.2 (ML11223A213), not read back from the module: three-quarters
   * full, 120 degF initial, Table 3.2-4 normal backpressure 3 psig, Table 3.2-6 disc 100 psig. */
  head('RELIEF TANK  [quench, cover-gas compression, a one-way disc that stays blown]');
  var PSI = 145.0377, Pdis = (2235 + 14.7) / PSI, hS = W.h_g(Pdis), CT0 = 14.696 / PSI;   /* containment at its 0 psig initial condition (owner 2026-12-15) */
  var tk = C.createContainment({}).prt, q0 = C.stepPrt(tk, 0.02, { ctmt_mpa: CT0 });
  ck('a normal tank reads the WTSM 3 psig (gauge on containment)', q0.gauge_mpa * PSI, 3.0, 1e-6, 'psig');
  ck('...at the WTSM 120 degF', q0.temp_c * 1.8 + 32, 120.0, 1e-3, 'degF');
  ck('...three-quarters full of water', q0.level_frac, 0.75, 1e-9, '');
  for (var qi = 0; qi < 3600; qi++) q0 = C.stepPrt(tk, 1.0, { ctmt_mpa: CT0 });
  ckT('a quiet tank holds for an hour (nothing arrives, nothing changes)',
      Math.abs(q0.gauge_mpa * PSI - 3.0) < 1e-6 && !q0.ruptured && q0.vent_kgs === 0,
      (q0.gauge_mpa * PSI).toFixed(6) + ' psig');
  function fill(kgs, secs) {
    var t = C.createPrt({}), r = null, mono = true, prev = -1;
    for (var k = 0; k < secs * 10; k++) {
      r = C.stepPrt(t, 0.1, { mdot_kgs: kgs, h_kJkg: hS, ctmt_mpa: CT0 });
      if (r.gauge_mpa < prev) mono = false; prev = r.gauge_mpa;
    }
    return { t: t, r: r, mono: mono };
  }
  var f1 = fill(1.0, 60), f2 = fill(2.0, 60);
  ckT('PORV steam RAISES the tank pressure, monotonically, with nothing vented before the disc',
      f1.mono && f1.r.gauge_mpa * PSI > 6 && f1.t.vent_kg === 0 && !f1.r.ruptured,
      '60 kg of 2235 psig steam: ' + (f1.r.gauge_mpa * PSI).toFixed(2) + ' psig, ' + (f1.r.temp_c * 1.8 + 32).toFixed(1) + ' degF');
  ckT('...and twice the flow raises it further',
      f2.r.gauge_mpa > f1.r.gauge_mpa + 0.5 / PSI,
      (f2.r.gauge_mpa * PSI).toFixed(2) + ' vs ' + (f1.r.gauge_mpa * PSI).toFixed(2) + ' psig');
  ck('every kg that arrives is in the water (the quench is the whole sink before the disc)',
     f1.t.m_w - C.createPrt({}).m_w, 60.0, 1e-6, 'kg');
  /* THE DESIGN DISCHARGE, a cross-check and NOT a fit: WTSM sizes the tank on "a discharge of
   * pressurizer steam equal to 110 percent of the volume above the zero power pressurizer water
   * level set point (25%)" and says the cover gas limits it "to 50 psig", the water "increasing
   * to a final temperature of 200°F". This model, which was not tuned to it, lands 40.7 psig. */
  var dd = C.createPrt({}), ddKg = 1.1 * 0.75 * dd.V_m3 * W.rho_v_sat(Pdis), ddr = null;
  for (var dk = 0; dk * 0.1 < ddKg; dk++) ddr = C.stepPrt(dd, 0.1, { mdot_kgs: 1.0, h_kJkg: hS, ctmt_mpa: CT0 });
  ckT('the WTSM design discharge stays BELOW the disc and within 20 psi of the WTSM 50 psig',
      !ddr.ruptured && Math.abs(ddr.gauge_mpa * PSI - 50) < 20,
      ddKg.toFixed(0) + ' kg: ' + (ddr.gauge_mpa * PSI).toFixed(1) + ' psig, ' + (ddr.temp_c * 1.8 + 32).toFixed(0) + ' degF (WTSM: 50 psig, 200 degF)');
  var bt = C.createPrt({}), br2 = null, prevG = 0, atBurst = null, afterBurst = null;
  for (var bk = 0; bk < 20000 && !atBurst; bk++) {
    br2 = C.stepPrt(bt, 0.1, { mdot_kgs: 2.0, h_kJkg: hS, ctmt_mpa: CT0 });
    if (br2.burst) atBurst = { prev: prevG, k: bk };
    prevG = br2.gauge_mpa;
  }
  ckT('the disc blows AT the WTSM 100 psig (the step before it read under, nothing vented before)',
      atBurst && atBurst.prev * PSI < 100 && atBurst.prev * PSI > 95 && bt.ruptured === true,
      atBurst ? 'previous step ' + (atBurst.prev * PSI).toFixed(2) + ' psig, burst after ' + (atBurst.k / 10).toFixed(1) + ' s at 2 kg/s' : 'never burst');
  /* 300 s, not 10 (critic M1): a tank that bursts hot flashes its superheat out at up to the disc
   * rating, which holds tens of psi for the first tens of seconds; the old 10 s "near 0" was the
   * one-step dump of the first draft. */
  for (var ak = 0; ak < 3000; ak++) afterBurst = C.stepPrt(bt, 0.1, { mdot_kgs: 2.0, h_kJkg: hS, ctmt_mpa: CT0 });
  ckT('...after which the tank is open: within 5 min it reads under 5 psig and VENTS what arrives',
      afterBurst && afterBurst.gauge_mpa * PSI < 5 && bt.vent_kg > 0,
      afterBurst ? (afterBurst.gauge_mpa * PSI).toFixed(2) + ' psig, ' + bt.vent_kg.toFixed(0) + ' kg vented' : '');
  ck('...and the ledger closes: in = still in the water + vented', bt.mass_in_kg,
     bt.m_w - C.createPrt({}).m_w + bt.vent_kg, 1e-6 * bt.mass_in_kg, 'kg');
  var held = JSON.parse(JSON.stringify(bt)), hr = null;
  for (var hk = 0; hk < 36000; hk++) hr = C.stepPrt(held, 0.1, { ctmt_mpa: CT0 });
  ckT('the latch is PERSISTENT: through a save/load round trip and an hour with no flow it stays blown',
      held.ruptured === true && hr.ruptured === true && hr.gauge_mpa * PSI < 1,
      'ruptured ' + hr.ruptured + ', ' + (hr.gauge_mpa * PSI).toFixed(3) + ' psig');
  var old = C.createContainment({}); delete old.prt; C.migrateState(old);
  ckT('an OLD save (no tank) migrates to a NORMAL tank: 3 psig, 120 degF, disc intact',
      old.prt && !old.prt.ruptured && Math.abs((C.stepPrt(old.prt, 0.02, { ctmt_mpa: CT0 }).gauge_mpa) * PSI - 3) < 1e-6,
      old.prt ? 'migrated' : 'no prt');
  /* THE VENT AFTER THE DISC (critic rounds 1-2): solved with the step's own flow, the rating read as
   * a flow AT 100 psi rather than a limit. Fixture A: 25 kg/s of steam, more than the 18.2 kg/s rating
   * (PORV 8.90 + both safeties 14.33 is 23.2 kg/s, an ATWS with all relief open). The tank must ride
   * ABOVE 100 psig and its water must stay at or below saturation at that pressure — a cap held it at
   * 100.00 psig while the water climbed to the 350 degC clamp (critic round 2, MEASURED). */
  var big = C.createPrt({}), bigB = null, bigR = null;
  for (var bg = 0; bg < 20000; bg++) {
    bigR = C.stepPrt(big, 0.1, { mdot_kgs: 25.0, h_kJkg: hS, ctmt_mpa: CT0 });
    if (bigR.burst) bigB = bg;
    if (bigB !== null && bg - bigB > 1200) break;
  }
  var bigHf = W.h_f(big.P_mpa);
  ckT('25 kg/s through an 18.2 kg/s disc: the tank rides ABOVE 100 psig and its water stays at saturation, not past it',
      bigB !== null && bigR.gauge_mpa * PSI > 100 && big.h_w <= bigHf + 0.5 && big.T_c < 349,
      (bigR.gauge_mpa * PSI).toFixed(1) + ' psig, water ' + (big.T_c * 1.8 + 32).toFixed(1) + ' degF (h ' + big.h_w.toFixed(1) +
      ' vs h_f ' + bigHf.toFixed(1) + ' kJ/kg), vent ' + bigR.vent_kgs.toFixed(2) + ' kg/s');
  /* Fixture B: steady 5 kg/s of steam into a near-full tank, through the burst and 1,500 s on. */
  var st5 = C.createPrt({}); st5.m_w = 0.92 * st5.V_m3 * W.rho_l_sat(st5.T_c);
  var bS = null, vS = [], gS = [];
  for (var sk = 0; sk < 40000; sk++) {
    var sr5 = C.stepPrt(st5, 0.1, { mdot_kgs: 5.0, h_kJkg: hS, ctmt_mpa: CT0 });
    if (sr5.burst) bS = sk;
    if (bS !== null) { vS.push(sr5.vent_kgs); gS.push(sr5.gauge_mpa * PSI); if (sk - bS > 15000) break; }
  }
  var chat = 0;
  for (var ci = 2; ci < vS.length; ci++) {
    var d1 = vS[ci] - vS[ci - 1], d0 = vS[ci - 1] - vS[ci - 2];
    if (Math.abs(d1) > 0.5 && Math.abs(d0) > 0.5 && d1 * d0 < 0) chat++;
  }
  var tail = vS.slice(3000), gt = gS.slice(3000), tailDev = 0;
  tail.forEach(function (v) { tailDev = Math.max(tailDev, Math.abs(v - 5.0)); });
  var gSpan = Math.max.apply(null, gt) - Math.min.apply(null, gt);
  ckT('under steady inflow the vent SETTLES to the inflow and holds: no step-to-step reversal over 0.5 kg/s, within 0.005 kg/s and 0.05 psi after 300 s',
      bS !== null && chat === 0 && tailDev < 0.005 && gSpan < 0.05,
      'reversals ' + chat + ', max |vent - 5| ' + tailDev.toExponential(2) + ' kg/s, gauge span ' + gSpan.toFixed(4) + ' psi at ' +
      (gt.length ? gt[gt.length - 1].toFixed(2) : '?') + ' psig');
  var hd = C.createPrt({}); hd.ruptured = true; hd.h_w = W.h_f(CT0 + 50 / PSI);
  var hd0 = JSON.stringify(hd), hdr = C.stepPrt(hd, 0, { mdot_kgs: 3, h_kJkg: hS, ctmt_mpa: CT0 });
  ckT('a HELD step (dt 0) moves nothing: no arrival, no vent, the state byte-identical (critic L1)',
      JSON.stringify(hd) === hd0 && hdr.vent_kgs === 0, 'vent ' + hdr.vent_kgs);
  ckT('mass arriving at the tank without an enthalpy throws', (function () {
        try { C.stepPrt(C.createPrt({}), 0.02, { mdot_kgs: 1 }); return false; }
        catch (e) { return /h_kJkg/.test(e.message); }
      })(), '');
}

console.log('\nPWR2 Layer 5 -- CONTAINMENT');
var C = loadFrom(SRC), rec = [];
runSuite(C, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

var MUTATIONS = [
  ['the flash solve is seeded with ENTHALPY instead of internal energy (the 392 degF defect)',
   '                  (W.h_g(Pv0) - 0.4615 * (T + 273.15)) +', '                  (W.h_g(Pv0)) +'],
  ['the bisection is unbounded again, so it latches onto the non-monotone branch',
   '      var lo = 20, hi = 200;', '      var lo = 20, hi = 370;'],
  ['NOTHING EVER CONDENSES — the sump is removed and it becomes a heater',
   '      m_sump = ct.m_water - m_vapour;', '      m_sump = 0;'],
  ['the vapour is not capped at saturation, so the atmosphere holds unlimited steam',
   '      m_vapour = Math.min(ct.m_water, mvmax);', '      m_vapour = ct.m_water;'],
  ['incoming enthalpy stops reaching the energy balance',
   '      ct.U_total_kJ += dm * drivers.h_kJkg;', ''],
  ['incoming mass stops reaching the water inventory', '      ct.m_water += dm;', ''],
  ['pressure drops the steam term', '      containment_pressure_mpa: P_a + P_v,',
   '      containment_pressure_mpa: P_a,'],
  ['pressure drops the air term', '      containment_pressure_mpa: P_a + P_v,',
   '      containment_pressure_mpa: P_v,'],
  ['the air mass is not derived from the sourced initial condition',
   '    var m_air = Pa0 * 1000 * V / (R_AIR * (T + 273.15));', '    var m_air = 4697;'],
  ['the air heat capacity leaves the RESIDUAL (#544 — the solved T is handed to the air free)',
   '              + ct.m_air * CV_AIR * TK;', '              ;'],
  ['the air heat capacity leaves the SEED (#544 — the ledger starts water-only)',
   '                  m_air * CV_AIR * (T + 273.15),', '                  0,'],
  ['the vapour partial pressure is ignored when deriving the air mass',
   '    var Pa0 = Math.max(0, P - Pv0);', '    var Pa0 = P;'],
  ['the sourced free volume moves', 'ginna_free_volume_ft3: 1.0e6,', 'ginna_free_volume_ft3: 2.0e6,'],
  ['the sourced initial temperature moves', 'initial_temp_f:        125.0,',
   'initial_temp_f:        90.0,'],
  ['the sourced initial pressure moves', 'initial_psig:          0.0,', 'initial_psig:          5.0,'],
  ['containment moves onto the POWER basis, breaking the declared reasoning',
   '    return RD.cvcs ? RD.cvcs.volumeScale() : 1;', '    return 300 / 1520;'],
  ['the solver clamp stops being reported', '      solver_clamped: ct.T_c >= 199.999,',
   '      solver_clamped: false,'],
  /* #894 NORMAL FANS */
  ['the normal-operation fans are dropped (no units when not realigned)',
   '(drivers.fan_active || drivers.fan_normal) ? CS.crfc_units_normal : 0;', 'drivers.fan_active ? CS.crfc_units : 0;'],
  ['the normal-operation unit count leaves the source (four back to two)', 'crfc_units_normal:   4,', 'crfc_units_normal:   2,'],
  ['the realign drops running fans to its credited two',
   '(drivers.fan_active || drivers.fan_normal) ? CS.crfc_units_normal : 0;', 'drivers.fan_active ? CS.crfc_units : (drivers.fan_normal ? CS.crfc_units_normal : 0);'],
  ['the normal fans stop self-limiting (sink at service water)',
   '    var dT = T_c - f2c(CS.fan_sink_temp_f);', '    var dT = T_c - f2c(30.0);'],
  /* CONSTRUCTION */
  ['caller free volume ignored at construction',
   'var V = opts.free_volume_m3 === undefined ? freeVolumeM3() : opts.free_volume_m3;',
   'var V = freeVolumeM3();'],
  ['caller temperature ignored at construction',
   'var T = opts.temp_c === undefined ? f2c(CTMT.initial_temp_f) : opts.temp_c;',
   'var T = f2c(CTMT.initial_temp_f);'],
  /* THE RELIEF TANK (owner request 2026-12-12) */
  ['PRT: the disc setpoint leaves the source (100 -> 150 psig)', 'disc_psig: 100,', 'disc_psig: 150,'],
  ['PRT: the disc never latches', '{ p.ruptured = true; burst = true; p.m_n2 = 0; }', '{ burst = true; }'],
  ['PRT: the disc re-seats when the pressure falls (latch not persistent)',
   '    if (!p.ruptured) {\n      p.P_mpa = prtGasPressure(p, p.T_c);', '    if (true) { p.ruptured = false;\n      p.P_mpa = prtGasPressure(p, p.T_c);'],
  ['PRT: the arriving mass never reaches the water', '      p.m_w += dm;\n      p.mass_in_kg', '      p.mass_in_kg'],
  ['PRT: the arriving enthalpy is ignored (no heating, no vapour pressure rise)',
   '      p.h_w = (p.m_w * p.h_w + dm * drivers.h_kJkg) / (p.m_w + dm);', ''],
  ['PRT: the normal pressure leaves the source (3 -> 10 psig)', 'normal_psig: 3,', 'normal_psig: 10,'],
  ['PRT: the water fraction leaves the source', 'water_frac: 0.75,', 'water_frac: 0.5,'],
  ['PRT: an old save is left with no tank', '    if (ct && !ct.prt) ct.prt = createPrt({});', ''],
  ['PRT: the vent stops reaching the ledger', '        p.m_w -= tb; ventM += tb;', '        p.m_w -= tb;'],
  ['PRT: the disc rating becomes a hard cap again (critic round 2, N1: 100 psig pinned, water to the clamp)', '      var lim = Infinity;', '      var lim = cap;'],
  ['PRT: spill counts 1:1 toward the disc dp (the spill/flash limit cycle)', '(avail(m).boil + over / LIQ) / dt', '(avail(m).boil + over) / dt'],
  ['PRT: a held step (dt 0) still steps the tank', '    if (!(dt > 0)) {\n      return {', '    if (false) {\n      return {'],
  ['caller pressure ignored at construction',
   'var P = opts.pressure_mpa === undefined ? psigToMpa(CTMT.initial_psig) : opts.pressure_mpa;',
   'var P = psigToMpa(CTMT.initial_psig);']
];

if (fail > 0) {
  console.log('  ' + require('path').basename(__filename, '.js') + ': ' + pass +
              ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
  console.log('  MUTATION SELF-TEST SKIPPED -- ' + fail + ' check(s) failed in the CLEAN run.');
  console.log('  A failing check fails in every mutant too, so every mutation would report as');
  console.log('  caught and the coverage number would be a lie. Fix the check first.');
  process.exit(1);
}

console.log('\n' + '='.repeat(70));
console.log('  INJECTION SELF-TEST -- every mutation MUST redden at least one check');
console.log('='.repeat(70));
var blind = 0;
MUT.select(MUTATIONS).forEach(function (m) {
  if (SRC.indexOf(m[1]) === -1) { console.log('  ERROR   anchor not found: ' + m[0]); blind++; return; }
  var r2 = [];
  try { runSuite(loadFrom(SRC.split(m[1]).join(m[2])), r2, true); }
  catch (e) { r2.push({ name: 'threw', ok: false }); }
  var f2 = r2.filter(function (r) { return !r.ok; }).length;
  if (f2 === 0) { blind++; console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0].padEnd(74) + f2 + ' red');
});

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUTATIONS.length - blind) + '/' + MUTATIONS.length +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
console.log('  run_pwr2_containment: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0) ? 1 : 0);
