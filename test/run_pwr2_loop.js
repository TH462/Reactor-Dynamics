/* run_pwr2_loop.js — Layer 3 gate for the PWR2 engine (#479).
 *
 * Layer 3 wires Layer 1's geometry into Layer 2's core as the actual SLS-100 loop. So this gate
 * asks three things a lower layer could not:
 *
 *   1. IS IT THE REAL PLANT? The loop must be built from `pwr2_geometry`, not from numbers
 *      invented here. A topology layer that quietly carries its own volumes would make Layer 1's
 *      whole provenance discipline pointless.
 *   2. DOES DERIVING THE JUNCTION FLOWS ACTUALLY HELP? Layer 2 left this open with a number:
 *      its conservation budget bottoms out because specified flows do not satisfy node mass
 *      balance. Layer 3 derives them instead (D2 §23.2 step 4). **The gate MEASURES derived
 *      against specified on the same plant with the same driver**, rather than asserting the
 *      design was right. If deriving ever stops helping, this check says so.
 *   3. DOES TRANSPORT GO THE RIGHT WAY ROUND A REAL LOOP? Conservation is integral and cannot
 *      localise anything — Layer 2 learned that the hard way when four blind spots appeared the
 *      moment its tolerances became a budget. Heat in the core must reach the hot leg and must
 *      NOT reach the cold leg.
 *
 * Run: node test/run_pwr2_loop.js
 */
'use strict';
var fs = require('fs'), path = require('path');
var MUT = require('./mut_flags.js');   /* --no-mutations / --mut= / --grp= (#602) */
var E = path.join(__dirname, '..', 'engines', 'pwr2');
var LIB = path.join(E, 'pwr2_loop.js');
var SRC = fs.readFileSync(LIB, 'utf8').replace(/\r\n/g, '\n');
['pwr2_water', 'pwr2_vtable', 'pwr2_geometry', 'pwr2_core'].forEach(function (f) { require(path.join(E, f + '.js')); });
var RD = globalThis.RD.pwr2, C = RD.core, GEO = RD.geometry;
var VT = RD.vtable;                    /* #574 — the wall checks read a TEMPERATURE */

function loadFrom(src) {
  var root = { RD: { pwr2: { water: RD.water, core: RD.core, geometry: RD.geometry } } };
  var body = src.replace("(typeof globalThis !== 'undefined' ? globalThis : this)", '(RD_ROOT)') +
             '\nreturn RD_ROOT.RD.pwr2.loop;';
  return new Function('RD_ROOT', body)(root);
}

/* TEN nodes since #583 — no `pressurizer` key, because there is no pressurizer node. The
 * 1600 kJ/kg this map used to give it was the fixture's way of proving an off-loop node keeps
 * its boot value; `vessel_heads` at 1280 (off the ring's 1240-1300 band) still does that. */
var H0 = { downcomer: 1240, lower_plenum: 1245, core: 1290, upper_plenum: 1300, hot_leg: 1300,
           sg_primary: 1270, crossover: 1245, rcp: 1245, cold_leg: 1240,
           vessel_heads: 1280 };

/* THE VESSEL HEAD'S LONG RIDES run in the clean pass and in the mutations marked 'head', which nothing else here
 * catches. In every replay they took this runner from 84 to 342 s (#858, #859; cut 2026-12-10). */
var RIDES = true;

function runSuite(L, rec, quiet) {
  function ck(name, got, want, tol, unit) {
    var d = Math.abs(got - want), ok = d <= tol && isFinite(got);
    rec.push({ name: name, ok: ok });
    if (!quiet) console.log((ok ? '  PASS  ' : '  FAIL  ') + name.padEnd(48) +
      'got ' + got.toExponential(3) + ' (tol ' + tol + ') ' + (unit || ''));
  }
  function ckT(name, cond, note) {
    rec.push({ name: name, ok: !!cond });
    if (!quiet) console.log((cond ? '  PASS  ' : '  FAIL  ') + name + (note ? '  -- ' + note : ''));
  }
  function mk(o) {
    o = o || {};
    return L.createLoop({ h: o.h || H0, P: o.P || 15.41, mdot: o.mdot || 1630,
                          includeOffLoop: o.includeOffLoop });
  }
  function node(sys, id) {
    for (var i = 0; i < sys.nodes.length; i++) if (sys.nodes[i].id === id) return sys.nodes[i];
    return null;
  }

  /* ---- 1. IT IS THE REAL PLANT ------------------------------------------------------- */
  if (!quiet) console.log('\nBUILT FROM LAYER 1  [not from numbers invented here]');
  var sys = mk();
  ckT('the ring is the documented loop order', L.RING.join('>') ===
      'downcomer>lower_plenum>core>upper_plenum>hot_leg>sg_primary>crossover>rcp>cold_leg',
      L.RING.length + ' nodes');
  var mismatched = [];
  sys.nodes.forEach(function (n) {
    var g = null;
    GEO.NODES.forEach(function (x) { if (x.id === n.id) g = x; });
    if (!g || Math.abs(g.V - n.V) > 1e-12) mismatched.push(n.id);
  });
  ckT('EVERY node volume comes from Layer 1 geometry', mismatched.length === 0,
      mismatched.length ? mismatched.join(', ') : sys.nodes.length + ' nodes matched exactly');
  var ringV = 0, totV = 0;
  sys.nodes.forEach(function (n) { totV += n.V; if (L.RING.indexOf(n.id) !== -1) ringV += n.V; });
  /* ONE off-loop node since #583, not two. The pressurizer left because it was never a volume
   * this layer owned — Layer 5's vessel plugs into the extraMass seat and the ring node of the
   * same name was a 3.5453 m3 double count. `vessel_heads` is the whole off-loop set now, and
   * the check still has to see that it is CARRIED (in sys.nodes, in the mass ledger) and NOT
   * transported (no junction names it) — which the flow-list scan below is what proves. */
  ckT('off-loop volumes are CARRIED, and are not on the ring',
      totV > ringV && L.OFF_LOOP.length === 1 && L.OFF_LOOP[0] === 'vessel_heads' &&
      L.OFF_LOOP.indexOf('pressurizer') === -1,
      'ring ' + (ringV * 35.3147).toFixed(1) + ' ft3 of ' + (totV * 35.3147).toFixed(1) +
      ' ft3 total; off-loop = ' + L.OFF_LOOP.join(', '));

  /* ---- THE VESSEL HEAD'S BYPASS AND ITS BREATHING (#858, #859) ------------------------------ */
  if (!quiet) console.log('\nTHE VESSEL HEAD  [swept by the pump, breathing always]');
  function headRide(mdot, forced, secs, duty, hmap) {
    var s4 = L.createLoop({ h: hmap || H0, P: 15.41, mdot: mdot, dryWalls: true });
    var U0 = C.internalEnergy(s4), M0 = C.totalMass(s4), hd0 = node(s4, 'vessel_heads').h;
    for (var i4 = 0; i4 < secs / 0.02; i4++) {
      L.stepLoop(s4, 0.02, { heats: duty ? { sg_primary: -duty } : {}, forced: forced });
    }
    return { s: s4, hd0: hd0, hd: node(s4, 'vessel_heads').h, dc: node(s4, 'downcomer').h, up: node(s4, 'upper_plenum').h,
             resid: (C.internalEnergy(s4) - U0) + duty * secs, dM: C.totalMass(s4) - M0 };
  }
  if (RIDES) {                                       /* four rides of 400-500 s: most of this file's cost */
  var swept = headRide(1630, 1, 400, 0);
  ckT('a pump sweeps the head to the loop (at 400 s, over four turnovers)',
      Math.abs(swept.hd0 - swept.dc) > 10 && Math.abs(swept.hd - swept.dc) < 2,
      'head ' + swept.hd0.toFixed(0) + ' -> ' + swept.hd.toFixed(1) + ', downcomer ' + swept.dc.toFixed(1) + ' kJ/kg');
  /* THE GUIDE TUBES (#976). Full power, the plant's own flow and heat, the head opened at the COLD leg's temperature: hot water has
   * to come up for it to settle where Ginna's thermocouples read: 590.5 F over cold legs at 548.6 and a core exit at 598.2,
   * 84.5 % of the way (ML20090F934 Tables IV to VI; 83.8 to 85.2 by one cold leg or the other). Two step lengths, one answer. */
  function nodeF(s5, id) { return VT.T_from_h(node(s5, id).h, s5.P) * 1.8 + 32; }
  function headF(s5) { return VT.T_from_h(node(s5, 'vessel_heads').h, s5.P) * 1.8 + 32; }
  function atPower(dt) {
    var hc = 1275, hh = 1457, m5 = {};   /* the ring 8 kJ/kg over, which is what it gives the cold head */
    L.RING.forEach(function (id) { m5[id] = hc + 8; }); m5.core = m5.upper_plenum = m5.hot_leg = hh + 8; m5.vessel_heads = hc;
    var s5 = L.createLoop({ h: m5, P: 15.41, mdot: 1636, dryWalls: true, extraMass: function (P) { return 4000 + 60 * (P - 15.41); } });
    var out = { f0: headF(s5) };
    for (var i5 = 0; i5 < 1000 / dt; i5++) { L.stepLoop(s5, dt, { heats: { core: 298000, sg_primary: -298000 }, forced: 1 }); if (i5 === Math.round(60 / dt)) out.f60 = headF(s5); }
    out.f = headF(s5); out.share = (out.f - nodeF(s5, 'downcomer')) / (nodeF(s5, 'upper_plenum') - nodeF(s5, 'downcomer')); out.mix = L.headMix(node(s5, 'downcomer').h, node(s5, 'upper_plenum').h); out.h = node(s5, 'vessel_heads').h;
    return out;
  }
  var ap = atPower(0.02), apW = atPower(0.5);
  ckT('at full power the head settles where Ginna\'s stood, 83.8 to 85.2 % of the way from cold leg to core exit (#976, ML20090F934)',
      ap.f0 < 552 && ap.share > 0.838 && ap.share < 0.852, ap.f0.toFixed(1) + ' -> ' + ap.f.toFixed(1) + ' F, ' + (100 * ap.share).toFixed(1) + ' %');
  ckT('...which is where `headMix` seeds it', Math.abs(ap.h - ap.mix) < 2, ap.h.toFixed(1) + ' against ' + ap.mix.toFixed(1) + ' kJ/kg');
  ckT('...and the 0.5 s warp step gives the same water, on the way and at the end', Math.abs(ap.f60 - apW.f60) < 0.5 && Math.abs(ap.f - apW.f) < 0.2,
      'at 60 s ' + ap.f60.toFixed(2) + ' and ' + apW.f60.toFixed(2) + ' F, at 1000 s ' + ap.f.toFixed(2) + ' and ' + apW.f.toFixed(2));
  /* PUMPS OFF, against the plant that measured it: Ginna, 25 January 1982 (ML20090F934 Tables IV, V), 559.0 F to 540.8 in 53.6 min
   * over a core exit near 480 F. 18 F there, with steam forming; between 8 and 20 here. */
  var hGi = {}; L.RING.forEach(function (id) { hGi[id] = RD.water.h_l(248.9, 15.41); }); hGi.vessel_heads = RD.water.h_l(292.8, 15.41);
  var gi = L.createLoop({ h: hGi, P: 15.41, mdot: 80, dryWalls: true, extraMass: function (P) { return 4000 + 600 * (P - 15.41); } }), gi0 = headF(gi);
  for (var ig = 0; ig < 6432; ig++) L.stepLoop(gi, 0.5, { forced: 0 });
  ckT('with the pumps off it cools slowly, as Ginna measured: 8 to 20 F in 54 minutes over water 80 F colder', gi0 - headF(gi) > 8 && gi0 - headF(gi) < 20,
      gi0.toFixed(1) + ' -> ' + headF(gi).toFixed(1) + ' F');
  }
  /* 0.13 % of 1630 is 2.119 kg/s: exactly, at the two ends and in between */
  var b4 = mk(), bAt = function (f) { return L.headBypass(b4, f); };
  ckT('the bypass is HEAD_BYPASS_FRAC of the loop flow times the forced share, and nothing with no pump',
      Math.abs(bAt(1) - 2.119) < 0.01 && Math.abs(bAt(0.5) - 1.0595) < 0.01 && bAt(0) === 0,
      [1, 0.5, 0].map(function (f) { return bAt(f).toFixed(2); }).join(' / ') + ' kg/s at 1, 0.5 and 0');
  /* 0.65 % of 1630 is 10.595 kg/s up, and the same down: both ways are in the flows Layer 2 is given, and no ring link is short by them */
  var stAt = function (f) { return L.headStir(b4, f); }, seen = null, wasS = C.step;
  C.step = function (y, dt, d) { seen = d; return wasS(y, dt, d); };
  try { L.stepLoop(mk(), 0.02, { forced: 1 }); } finally { C.step = wasS; }
  var upF = seen.flows.filter(function (f) { return f.from === 'upper_plenum' && f.to === 'vessel_heads'; }),
      dnF = seen.flows.filter(function (f) { return f.from === 'vessel_heads' && f.to === 'upper_plenum'; });
  ckT('the guide tubes carry 0.65 % of the flow UP into the head and the same DOWN; with the pump off, the slow turnover only (#976)',
      Math.abs(stAt(1) - 10.595) < 0.01 && Math.abs(stAt(0.5) - 5.2975) < 0.01 && Math.abs(stAt(0) - 0.09) < 1e-6 &&
      upF.length === 2 && dnF.length === 1 && Math.abs(upF[1].mdot - 10.595) < 0.01 && dnF[0].mdot === upF[1].mdot && seen.ring.stir === dnF[0].mdot,
      [1, 0.5, 0].map(function (f) { return stAt(f).toFixed(2); }).join(' / ') + ' kg/s at 1, 0.5 and 0');
  var upV = mk({ P: 5 }); node(upV, 'upper_plenum').h = RD.water.h_g(5);
  ckT('...and a plenum full of steam stirs nothing', L.headStir(upV, 1) < 0.01, L.headStir(upV, 1).toFixed(3) + ' kg/s at void 1');
  /* the step that solves the ring's flows has to carry it too: the crossover opens as steam, so the ring solve runs, with the plenum all water */
  function stirred(on) {
    var hS = {}; for (var kS in H0) hS[kS] = H0[kS]; hS.crossover = 2700; hS.vessel_heads = 600; hS.core = hS.upper_plenum = hS.hot_leg = 1250;
    var y = L.createLoop({ h: hS, P: 7, mdot: 1630, dryWalls: true }), U = C.internalEnergy(y), rS;
    C.step = function (a, dt, d) { if (!on) { d.ring.stir = 0; d.flows.forEach(function (f, i) { if (i > 10) f.mdot = 0; }); } return wasS(a, dt, d); };
    try { rS = L.stepLoop(y, 0.02, { forced: 1 }); } finally { C.step = wasS; }
    var kJ = function (id) { var n = node(y, id); return n.V * (RD.water.rho_from_h(hS[id], 7) * n.h - 1000 * y.P); };   /* less the squeeze, V dP */
    return { solved: rS.ringSolves, h: kJ('vessel_heads'), up: kJ('upper_plenum'), dU: C.internalEnergy(y) - U };
  }
  var stOn = stirred(true), stOff = stirred(false);
  /* twice 10.595 kg/s x 0.02 s x 650 kJ/kg: the first solved step also settles what the last plain one owes (#929) */
  var gotH = stOn.h - stOff.h, gotU = stOn.up - stOff.up;
  ckT('...and the step that solves the ring gives the head the same heat, out of the plenum', stOn.solved > 0 && stOff.solved > 0 &&
      Math.abs(gotH / 275.5 - 1) < 0.05 && Math.abs(gotU / -275.5 - 1) < 0.15,
      'head ' + gotH.toFixed(1) + ' kJ, plenum ' + gotU.toFixed(1) + ', of 275.5; whole plant ' + stOn.dU.toFixed(0) + ' against ' + stOff.dU.toFixed(0));
  if (RIDES) {
  var still = headRide(100, 0, 400, 0);
  ckT('...so on natural circulation the head is NOT swept', Math.abs(still.hd - still.hd0) < 2 &&
      Math.abs(still.hd - still.dc) > 10, 'head ' + still.hd0.toFixed(0) + ' -> ' + still.hd.toFixed(1));
  }
  var dcV = mk({ P: 5 }); node(dcV, 'downcomer').h = RD.water.h_g(5);
  ckT('...and a downcomer full of steam pushes nothing through the holes', L.headBypass(dcV, 1) < 0.01,
      L.headBypass(dcV, 1).toFixed(3) + ' kg/s at void 1');
  /* THE LEDGERS, over a ride that makes the head breathe: 15 MW removed, pressure falling, the
   * head flashing against a cold ring with no pump (the case #859 destroyed 2 % of the heat in). */
  if (RIDES) [[0, 'no pump'], [1, 'pump on']].forEach(function (c4) {
    var rd = headRide(c4[0] ? 1630 : 100, c4[0], 500, 15000);
    ckT('MASS AND ENERGY CLOSE while the head breathes, ' + c4[1] + ' (#859)',
        Math.abs(rd.resid) < 15000 * 500 * 1e-3 && Math.abs(rd.dM) < 1 && rd.s.P < 10 && !rd.s.beyond_model,
        'energy off by ' + (rd.resid / 1000).toFixed(2) + ' MJ of 7500, mass by ' + rd.dM.toFixed(3) +
        ' kg, pressure 15.41 -> ' + rd.s.P.toFixed(2) + ' MPa');
  });

  /* ---- THE METAL WALLS ARE WIRED ON (#574) --------------------------------------------------
   * This is the layer where the dark wire was. Layer 1 has shipped `wallLumps` on every
   * nodes since it was written and NOTHING read it, so the table looked like a working feature.
   * These checks are about the WIRING — Layer 2 owns the physics and has its own. */
  if (!quiet) console.log('\nMETAL WALLS WIRED  [Layer 1 had them, nothing read them]');
  var noW = sys.nodes.filter(function (n) { return !n.wall; }).map(function (n) { return n.id; });
  var wrongM = sys.nodes.filter(function (n) {
    return n.wall && Math.abs(n.wall.M_kg - GEO.WALLS[n.id].M_kg) > 1e-9;
  }).map(function (n) { return n.id; });
  ckT('EVERY node carries Layer 1\'s own metal mass — the whole point of the ruling',
      noW.length === 0 && wrongM.length === 0,
      noW.length ? 'no wall: ' + noW.join(', ')
                 : (wrongM.length ? 'wrong mass: ' + wrongM.join(', ')
                                  : sys.nodes.length + ' nodes wired'));
  ckT('...and the lump COUNT is Layer 1\'s too — `wallLumps` finally has a consumer',
      sys.nodes.every(function (n) {
        var g = null; GEO.NODES.forEach(function (x) { if (x.id === n.id) g = x; });
        return n.wall && n.wall.n === g.wallLumps;
      }), 'downcomer ' + node(sys, 'downcomer').wall.n + ' lumps, sg_primary ' +
          node(sys, 'sg_primary').wall.n);
  /* THE ESCAPE HATCH IS REAL — Layer 2's own fixtures and any A/B against the pre-#574 plant
   * need a dry loop, and a flag that silently did nothing would be worse than none. */
  ckT('`dryWalls` builds the pre-#574 plant, with no wall anywhere',
      L.createLoop({ h: H0, P: 15.41, dryWalls: true })
       .nodes.every(function (n) { return n.wall === undefined; }), '');
  /* A MISSING GEOMETRY WALL IS REFUSED, NOT DEFAULTED. A node quietly getting 1 kg of metal is
   * the same dark wire in a new place, and it is the failure this whole issue is about. */
  (function () {
    var keep = GEO.WALLS.rcp;
    delete GEO.WALLS.rcp;
    var threw = false;
    try { L.createLoop({ h: H0, P: 15.41 }); } catch (e) { threw = /no metal wall for node rcp/.test(e.message); }
    GEO.WALLS.rcp = keep;
    ckT('a node with no geometry wall is REFUSED at construction, not given a default',
        threw, 'a silent default here is exactly the dark wire #574 exists to close');
  })();
  /* THE FILM SEES THE LOOP FLOW, and floors when the pumps stop — the regime stored wall heat
   * matters in. Asserted as the EFFECT (heat delivered), not as the coefficient. */
  (function () {
    function heatAt(mdot) {
      var s2 = L.createLoop({ h: H0, P: 15.41, mdot: mdot });
      node(s2, 'hot_leg').wall.T[0] += 40;              /* a hot wall, one node */
      return L.stepLoop(s2, 0.02, {}).wallHeat_kW;
    }
    var fast = heatAt(1630), slow = heatAt(30);
    ckT('the wall film follows the loop flow — a stopped pump delivers LESS, but never nothing',
        fast > slow && slow > 0,
        fast.toFixed(1) + ' kW at rated against ' + slow.toFixed(1) +
        ' kW at 2 % flow: the natural-convection floor is what keeps the metal coupled');
  })();
  /* ---- THE EFFECT, WHICH IS THE ONLY THING THAT MATTERS -------------------------------------
   * *(OWNER, 2026-08-12: "...RPV wall stored heat during a cooldown.")* Assert the CONSEQUENCE,
   * not the constant: at a FIXED duty out of the ring, a cooldown takes measurably longer with
   * the metal in it, because the metal's stored heat has to come out too.
   *
   * ⚠ THE FIXTURE MUST BE DUTY-LIMITED, AND THE FIRST ONE WAS NOT. An engine-level cooldown
   * driven by walking the steam-dump SETPOINT down measured a ratio of 1.000x — because the
   * pace was set by the setpoint ramp, not by the thermal mass, and the dumps simply passed more
   * steam. A probe whose pace is set by the operator cannot see thermal mass at all. Fixed duty
   * is what makes this a measurement.
   *
   * MEASURED, 20 degC fall: at 3 MW **1.391x** (407 -> 567 s), at 10 MW **1.270x** — the slower
   * the cooldown the more of the thick vessel wall has time to participate, approaching the
   * 1.46 capacity ratio. Both directions of that trend are physics, and a single-point band
   * would not have shown it. */
  (function () {
    function cool(dry, Q, dropC, cap) {
      var s2 = L.createLoop({ h: H0, P: 15.41, dryWalls: dry });
      var T0 = VT.T_from_h(s2.nodes[0].h, s2.P), t = 0;
      for (var i = 0; i < cap / 0.02; i++) {
        L.stepLoop(s2, 0.02, { heats: { sg_primary: -Q } });
        t += 0.02;
        if (VT.T_from_h(s2.nodes[0].h, s2.P) < T0 - dropC) return t;
      }
      return -1;
    }
    var drop = quiet ? 8 : 20, cap = quiet ? 200 : 400;
    var dry = cool(true, 10000, drop, cap), wet = cool(false, 10000, drop, cap);
    ckT('a fixed-duty cooldown takes LONGER with the metal in it — the stored heat comes out too',
        dry > 0 && wet > 0 && wet / dry > 1.15,
        'dry ' + dry.toFixed(1) + ' s against ' + wet.toFixed(1) + ' s with walls, ' +
        (wet / dry).toFixed(3) + 'x for a ' + drop + ' degC fall at 10 MW — at 3 MW it is 1.391x, ' +
        'because a slower cooldown reaches more of the vessel wall');
  })();

  /* ---- 2. THE MEASUREMENT LAYER 2 LEFT OPEN ------------------------------------------ */
  if (!quiet) console.log('\nDERIVED vs SPECIFIED JUNCTION FLOWS  [the open question, measured]');
  function drift(derived) {
    var s = mk(), U0 = C.internalEnergy(s), M0 = C.totalMass(s), worst = 0;
    for (var k = 0; k < 400; k++) {
      if (derived) { worst = Math.max(worst, Math.abs(L.stepLoop(s, 0.02, {}).ringClosure)); }
      else {
        var f = [];
        for (var i = 0; i < L.RING.length; i++) {
          f.push({ from: L.RING[i], to: L.RING[(i + 1) % L.RING.length], mdot: 1630 });
        }
        C.step(s, 0.02, { flows: f });
      }
    }
    return { U: (C.internalEnergy(s) - U0) / Math.abs(U0),
             M: (C.totalMass(s) - M0) / M0, close: worst };
  }
  var spec = drift(false), der = drift(true);
  ckT('DERIVING the junction flows beats specifying them',
      Math.abs(der.U) < Math.abs(spec.U),
      'energy drift ' + spec.U.toExponential(2) + ' specified -> ' + der.U.toExponential(2) +
      ' derived  (' + (Math.abs(spec.U) / Math.abs(der.U)).toFixed(1) + 'x better)');
  ckT('and it is STABLE, unlike the correction-on-top that diverged at Layer 2',
      isFinite(der.U) && Math.abs(der.U) < 1e-3,
      'Layer 2 measured -2.97e+12 and -4.42e+2 for the two correction sign conventions');
  ck('derived-flow energy drift is inside the budget', der.U, 0, 1e-4, '(rel)');
  ck('derived-flow mass drift', der.M, 0, 1e-6, '(rel)');
  /* Both halves matter: the gap must be SMALL, and it must be LIVE. A closure diagnostic
   * hard-wired to zero would pass the smallness test forever -- the self-test proved it. */
  ckT('the ring closes on itself', der.close / 1630 < 1e-3,
      der.close.toExponential(2) + ' kg/s gap on a 1630 kg/s loop (' +
      (100 * der.close / 1630).toFixed(3) + ' %)');
  var sysRC = mk({ h: 1250 }), sawClosure = 0;
  for (var krc = 0; krc < 40; krc++) {
    sawClosure = Math.max(sawClosure,
      Math.abs(L.stepLoop(sysRC, 0.02, { heats: { core: 200000, sg_primary: -200000 } }).ringClosure));
  }
  ckT('...and ring closure is a LIVE diagnostic, not a hard-wired zero', sawClosure > 1e-6,
      'peak ' + sawClosure.toExponential(2) + ' kg/s during a 200 MW transient');

  /* ---- 2c. THE RING'S FLOWS, SOLVED INSIDE THE STEP THAT NEEDS THEM (#929; it replaced #928's flow ceiling and fill
   * rate). Steam-water at 58 psia (0.40 MPa) on a real ring: 176 lb/s (80 kg/s) of 87 degF water into the cold leg, 132 lb/s (60)
   * out of it, 20 MW in the core, 30 s. With the flows a step old the ring makes 99 MJ out of nothing on this ride. What Layer 2 must keep is counted
   * here from the state before and after each core step: every kilogram, and the energy that crossed the boundary. */
  function ringRide(o) {
    var s = L.createLoop({ h: 1200, P: 0.4, mdot: o.mdot || 100, dryWalls: true }), was = C.step, hot = L.RING.indexOf('hot_leg');
    var g = { net: 0, put: 0, miss: 0, ring: 0, told: null, subs: 0 };
    if (o.surge) { s.extraMass = function (P) { return o.surge * P; }; s.M_total += o.surge * s.P; }
    C.step = function (y, dt, d) {
      var U = C.internalEnergy(y), h = y.nodes[hot].h, x = y.extraMass ? y.extraMass(y.P) : 0, r = was(y, dt, d), q = 0, id;
      (d.sources || []).forEach(function (z) { q += z.mdot * z.h * dt; });
      for (id in d.heats) q += d.heats[id] * dt;
      g.net += (C.internalEnergy(y) - U - q + ((y.extraMass ? y.extraMass(y.P) : 0) - x) * h) / 1000; g.put += Math.abs(q) / 1000;
      g.miss = Math.max(g.miss, Math.abs(C.totalMass(y) - y.M_total)); if (r.ringSolved) g.ring++;
      g.told = d;
      return r;
    };
    try {
      for (var i = 0; i < 1500 && !s.beyond_model; i++) {
        g.subs += L.stepLoop(s, 0.02, { forced: o.forced, heats: { core: 20000 }, sources: [{ node: 'cold_leg', mdot: 80, h: 130 },
          { node: 'cold_leg', mdot: -60, h: node(s, 'cold_leg').h }] }).ringSolves;
      }
    } finally { C.step = was; }
    g.held = !!s.beyond_model;
    return g;
  }
  var rr = ringRide({}), rp = ringRide({ mdot: 400, forced: 1, surge: 3000 });
  ckT('cold water into a ring of steam and water: every kilogram is placed on every step (#929)',
      !rr.held && rr.ring > 1000 && rr.miss < 0.2, 'worst ' + rr.miss.toFixed(3) + ' kg over ' + rr.ring + ' solved steps');
  ckT('...and the energy is what crossed the boundary, to 1 %', Math.abs(rr.net) < 0.01 * rr.put,
      rr.net.toFixed(2) + ' MJ made of ' + rr.put.toFixed(0) + ' put in');
  ckT('...and with the pumps on and a pressurizer that breathes, to 1 %', !rp.held && rp.miss < 0.2 && Math.abs(rp.net) < 0.01 * rp.put,
      rp.net.toFixed(2) + ' MJ of ' + rp.put.toFixed(0) + ', worst miss ' + rp.miss.toFixed(3) + ' kg');
  ckT('...and the step reports how many of its sub-steps solved the ring', rr.subs === rr.ring, rr.subs + ' of ' + rr.ring);
  /* the ring Layer 2 walks is the ring of the flows it is given: the same links, short by the same head share */
  var rt = rp.told, rq = rt.ring;
  ckT('...and what it is told of the head\'s share is what the links are short by', rq.bypass > 0.1 && L.RING.every(function (id, i) {
        return rt.flows[i].from === rq.ids[i]; }) && Math.abs(rt.flows[0].mdot + rq.bypass - rq.mdot) < 1e-9 && rq.bypassed === rt.flows.slice(9).reduce(function (n, f) {
        return f.from === 'upper_plenum' ? rq.ids.indexOf('upper_plenum') : n; }, 0), rq.bypass.toFixed(2) + ' kg/s past ' + rq.bypassed + ' links');
  /* #970: which steps solve. A quiet ring (no node near a 10 % change) at 0.40 of rated: every one. At 0.80: none. */
  var quiet = [0.40, 0.80].map(function (f) {
    var q = L.createLoop({ h: 1200, P: 7, mdot: 100, dryWalls: true }), n = 0; q.M_rated = q.M_total / f;
    for (var i = 0; i < 50; i++) n += L.stepLoop(q, 0.02, {}).ringSolves;
    return n + ' of 50'; }).join(', ');
  ckT('below half inventory every step solves the ring, above it a quiet one does not (#970)', quiet === '50 of 50, 0 of 50', quiet);
  /* it comes on below 0.50 and stays on to 0.55, so a plant sitting at the threshold cannot chatter */
  var capS = mk(), capM = capS.M_total, capSeq = [0.60, 0.51, 0.49, 0.51, 0.54, 0.56, 0.51].map(function (f) {
    capS.M_rated = capM / f; L.stepLoop(capS, 0.02, {}); return capS.halfEmpty ? 'on' : 'off'; }).join(' ');
  ckT('the half-empty flag comes on below 0.50 of rated inventory and off above 0.55, not at one number (#928)', capSeq === 'off off on on on off off', capSeq);

  /* ---- 2b. THE BOUNDARY IS IN THE BALANCE (2026-12-10). Every node's mass balance must close on the junction flows the
   * walk leaves behind: out = in + what crosses the boundary into it - dm/dt. The walk omitted the boundary term, so injection
   * landed with the wrong sign on cold leg -> downcomer. Asserted per NODE, not on the total, because the ring's total gap
   * was reported all along and nobody could see which junction it was sitting on. */
  function worstNode(o) {
    var y = L.createLoop({ h: H0, P: 15.41, mdot: 1630, extraMass: o.pz ? function (P) { return 4000 + 60 * (P - 15); } : undefined });
    var src = [{ node: 'cold_leg', mdot: 12, h: 120 }, { node: 'crossover', mdot: -3, h: 1245 }], w = 0, who = '';
    for (var q = 0; q < 50; q++) {
      var rr = L.stepLoop(y, 0.02, { heats: { core: 90000, sg_primary: -60000 }, sources: src }), dm = {}, s1 = {};
      rr.junction.forEach(function (j) { dm[j.id] = j.dm_dt; });
      src.forEach(function (x) { s1[x.node] = x.mdot; });
      L.RING.forEach(function (id, i) {
        if (o.pz && id === 'hot_leg') return;                         /* the surge line: the one flow not listed above */
        var inn = y.junctionFlow[L.RING[(i + 8) % 9]], e = inn + (s1[id] || 0) - dm[id] - y.junctionFlow[id];
        if (id === 'upper_plenum') e -= dm.vessel_heads || 0;
        if (Math.abs(e) > w) { w = Math.abs(e); who = id; }
      });
    }
    return { w: w, who: who };
  }
  var wn = worstNode({}), wp = worstNode({ pz: true });
  ck('every node balances with injection and letdown in the loop', wn.w, 0, 0.5, 'kg/s, worst at ' + wn.who);   /* no pressurizer here to take it: the solve's own 2 g residual over 0.02 s is 0.1 kg/s */
  ck('...and with a pressurizer taking its share at the hot leg', wp.w, 0, 1e-6, 'kg/s, worst at ' + wp.who);
  /* the consequence, on the state that exposed it: a stalled loop of steam, water going in at the cold leg */
  var dryH = {}; Object.keys(H0).forEach(function (k) { dryH[k] = 2860; });
  var stl = L.createLoop({ h: dryH, P: 5, mdot: 0.5 }), lo = 1e9;
  for (var qs = 0; qs < 1500; qs++) {
    L.stepLoop(stl, 0.02, { heats: { core: 4000 }, sources: [{ node: 'cold_leg', mdot: 3.4, h: 120 }] });
    lo = Math.min(lo, stl.junctionFlow.cold_leg);
  }
  var dcV = RD.water.voidFraction(node(stl, 'downcomer').h, stl.P);
  ckT('water injected into a stalled, steam-filled loop reaches the DOWNCOMER, not the generator', dcV < 0.999 && lo > -0.5,
      'downcomer void ' + dcV.toFixed(4) + ', lowest cold-leg-to-downcomer flow ' + lo.toFixed(2) + ' kg/s, ' + stl.P.toFixed(2) + ' MPa');

  /* ---- 3. TRANSPORT GOES THE RIGHT WAY ROUND THE REAL LOOP --------------------------- */
  if (!quiet) console.log('\nDIRECTIONAL THROUGH THE REAL TOPOLOGY  [conservation cannot localise]');
  /* Core heat BALANCED by the steam generator, which is what a plant does. Driving 300 MW into
   * a closed loop with no sink was the first draft of this check, and it is not a plant -- it
   * crosses the property envelope in about a second. That mistake was worth making: it exposed
   * a solver that expanded to 1e+15 MPa while reporting success, now guarded. */
  var sysD = mk({ h: 1250 });
  for (var kd = 0; kd < 60; kd++) {
    L.stepLoop(sysD, 0.02, { heats: { core: 300000, sg_primary: -300000 } });
  }
  var hot = node(sysD, 'hot_leg').h, cold = node(sysD, 'cold_leg').h, up = node(sysD, 'upper_plenum').h;
  ckT('core heat reaches the HOT leg', hot > 1250.5, 'hot leg ' + hot.toFixed(1) + ' kJ/kg');
  ckT('...through the upper plenum, which is between them', up > 1250.5 && up >= hot - 1e-6,
      'upper plenum ' + up.toFixed(1) + ' >= hot leg ' + hot.toFixed(1));
  ckT('and does NOT reach the COLD leg (it is downstream of the SG)', cold < hot,
      'cold leg ' + cold.toFixed(1) + ' vs hot leg ' + hot.toFixed(1));
  ckT('the core-to-cold-leg rise is a real plant-scale dT', hot - cold > 5,
      (hot - cold).toFixed(1) + ' kJ/kg across the loop after 1.2 s');

  /* ---- 3b. THE ENVELOPE IS REPORTED, NOT SILENTLY EXCEEDED --------------------------- */
  if (!quiet) console.log('\nENVELOPE  [leaving the characterised range is a REPORTED condition]');
  var sysX = mk({ h: 1250 }), flagged = -1, Pmax = 0;
  for (var kx = 0; kx < 60; kx++) {
    var rx = L.stepLoop(sysX, 0.02, { heats: { core: 300000 } });   // no sink: unphysical on purpose
    if (rx.envelopeExceeded && flagged < 0) flagged = kx;
    Pmax = Math.max(Pmax, sysX.P);
  }
  ckT('running past the property envelope is FLAGGED', flagged >= 0,
      'envelopeExceeded first set at step ' + flagged);
  ckT('...and pressure is CLAMPED to the envelope, not run away', Pmax <= 18.0 + 1e-9,
      'max P ' + Pmax.toFixed(3) + ' MPa (before the guard this reached 2.8e+16)');
  /* ⚠ THIS NEGATIVE CONTROL WAS PINNING A NEAR-MISS, and #574 is what exposed it.
   *
   * It drove 300 MWt through a RIGID loop — no pressurizer, no free surface — and asserted the
   * envelope flag never set. It passed, by **0.024 MPa** of an 18.0 MPa envelope: the fixture
   * ran to 17.976 and stopped just short. "Balanced" was never true of it either; the heats sum
   * to zero but a rigid ring redistributing enthalpy between a hot node and a cold one moves
   * pressure, and this one moved it +2.57 MPa.
   *
   * A negative control standing 0.024 MPa from the thing it denies is not a control — it is the
   * standing "a check can pin a BIFURCATION, not a claim" trap, and ANY change that pressurises
   * this fixture slightly more reddens it while telling you nothing. #574's metal walls do
   * exactly that, and correctly: the steam-generator tube metal resists the SG's cooling and
   * feeds it back, so the ring's average temperature is higher at every instant.
   *   MEASURED, 200 steps at 300 MWt:  dry 17.976 MPa (flag clear, 0.024 to spare) ·
   *   with walls 18.000 (flagged, clamped).
   *
   * REPAIRED, not refitted: the same claim, at a duty this rigid fixture can actually hold, and
   * asserting the MARGIN so a near-miss cannot come back silently. It passes on BOTH plants —
   * dry 16.046 MPa, walls 16.785 — which is what makes it a better check rather than a
   * re-fitted one (HR10). The 300 MWt runaway is still covered: the two checks above assert
   * that going past the envelope IS flagged and IS clamped. */
  var sysOk = mk({ h: 1250 }), everFlagged = false, PmaxOk = 0;
  for (var ko = 0; ko < 200; ko++) {
    if (L.stepLoop(sysOk, 0.02, { heats: { core: 150000, sg_primary: -150000 } }).envelopeExceeded) {
      everFlagged = true;
    }
    PmaxOk = Math.max(PmaxOk, sysOk.P);
  }
  ckT('a driven loop at a duty it can hold stays OFF the envelope flag, with margin',
      !everFlagged && (18.0 - PmaxOk) > 0.5,
      'peak ' + PmaxOk.toFixed(3) + ' MPa, ' + (18.0 - PmaxOk).toFixed(3) +
      ' MPa of margin (the 300 MWt form this replaces passed by 0.024)');
  /* Heat removed at the SG must show up downstream of it, not upstream. */
  var sysS = mk({ h: 1250 });
  for (var ks = 0; ks < 60; ks++) L.stepLoop(sysS, 0.02, { heats: { core: 300000, sg_primary: -300000 } });
  ckT('SG heat removal cools DOWNSTREAM of the SG, not upstream',
      node(sysS, 'crossover').h < node(sysS, 'hot_leg').h,
      'crossover ' + node(sysS, 'crossover').h.toFixed(1) + ' < hot leg ' +
      node(sysS, 'hot_leg').h.toFixed(1));
  /* PRESSURE MOVES A LOT HERE, AND THAT IS CORRECT. Net heat is zero, so internal energy is
   * conserved — but the enthalpy DISTRIBUTION changes, density is non-linear in h, and a rigid
   * all-liquid loop must move pressure to keep the mass ledger closed. Measured 1.06 MPa for
   * this redistribution. The first draft asserted "holds roughly steady, < 0.5 MPa" and was
   * simply wrong about the plant.
   * THE REASON IT IS WRONG IS THE POINT: there is no pressurizer in this loop. A bubble is
   * exactly what makes a real RCS soft, and Layer 5 adds it. Asserting the STIFFNESS, and that
   * a compressible volume relieves it, is the honest version of this check — and it is the
   * measured argument for why the pressurizer is not optional. */
  ckT('a rigid loop with NO pressurizer is STIFF (this is why plants have one)',
      Math.abs(sysS.P - 15.41) > 0.3 && sysS.P < 18.0,
      sysS.P.toFixed(3) + ' MPa after 1.2 s of balanced core/SG duty, zero net heat');
  var stiff = Math.abs(sysS.P - 15.41);
  var sysB = L.createLoop({ h: 1250, P: 15.41, mdot: 1630 });
  sysB.extraMass = function (P) { return 2000 + 300 * (P - 15.41); };   // a bubble, Layer 5's seat
  sysB.M_total = C.totalMass(sysB);
  for (var kb = 0; kb < 60; kb++) {
    L.stepLoop(sysB, 0.02, { heats: { core: 300000, sg_primary: -300000 } });
  }
  ckT('...and a compressible volume RELIEVES that stiffness',
      Math.abs(sysB.P - 15.41) < stiff * 0.5,
      'with a bubble: ' + Math.abs(sysB.P - 15.41).toFixed(3) + ' MPa vs ' + stiff.toFixed(3) +
      ' rigid (' + (stiff / Math.max(1e-9, Math.abs(sysB.P - 15.41))).toFixed(1) + 'x softer)');

  /* ---- 4. THE DRIVING FLOW IS THE ONLY INDEPENDENT ONE -------------------------------- */
  if (!quiet) console.log('\nTHE DRIVING FLOW  [one momentum state; the rest is bookkeeping]');
  var sysF = mk();
  var r1 = L.stepLoop(sysF, 0.02, {});
  /* Assert the flow the head junction ACTUALLY CARRIED this step, not the derived value stored
   * after it -- the derivation restarts from mdot_loop, so reading it back cannot tell whether
   * the driver was re-imposed. Caught by this file's own self-test as a blind spot. */
  ckT('the head junction carries the driving flow EXACTLY, this step',
      Math.abs(r1.headFlowUsed - 1630) < 1e-9,
      r1.headFlowUsed.toFixed(6) + ' kg/s used at the head');
  var r2 = L.stepLoop(sysF, 0.02, { mdot: 900 });
  ckT('changing the loop flow changes the junctions', Math.abs(r2.mdot_loop - 900) < 1e-9);
  /* THE CHECK THAT ACTUALLY TESTS RE-IMPOSITION. On step 1 the head is still the seeded value,
   * so asserting there cannot tell whether the driver is being re-imposed -- the self-test
   * proved that. After the derivation has moved the head AND the driver has changed, only a
   * live re-imposition puts 900 on the head junction. */
  ckT('a CHANGED driver reaches the head junction immediately',
      Math.abs(r2.headFlowUsed - 900) < 1e-9,
      r2.headFlowUsed.toFixed(6) + ' kg/s carried at the head on the step the driver changed');
  var spread = 0;
  L.RING.forEach(function (id) { spread = Math.max(spread, Math.abs(r2.junctionFlow[id] - 900)); });
  ckT('junction flows track the driver, differing only by node mass change',
      spread < 50, 'max deviation ' + spread.toFixed(2) + ' kg/s from the 900 kg/s driver');

  /* ---- 5. TRANSIT IS REPORTED, NEVER ASSERTED ---------------------------------------- */
  if (!quiet) console.log('\nTRANSIT  [REPORTED -- the 10-12 s band is RETRACTED, D1 §3]');
  var sysT = mk(), tt = L.transitTime(sysT);
  /* Transit must be over the RING only. Including the stagnant off-loop volumes inflates it,
   * and "finite and positive" cannot tell the difference -- another blind spot the self-test
   * found. Recompute both here and require the ring answer. */
  var Vring = 0, Vall = 0;
  sysT.nodes.forEach(function (n) { Vall += n.V; if (L.RING.indexOf(n.id) !== -1) Vring += n.V; });
  var rho = RD.water.rho_from_h(sysT.nodes[0].h, sysT.P);
  ck('transit uses the RING volume, not the whole plant', tt, Vring / (1630 / rho), 1e-9, 's');
  /* ⚠ MARGIN NOTE (#583): this ratio was 1.290 while the phantom pressurizer node was in the
   * ledger and is 1.097 now that `vessel_heads` is the only off-loop volume. The check still
   * bites, but on 4.7 points instead of 24 — if a future change ever makes the off-loop set
   * small enough to pass this vacuously, the transit check above stops being able to fail. */
  ckT('...and the two genuinely differ, so that check can fail', Vall > Vring * 1.05,
      'ring ' + Vring.toFixed(2) + ' m3 vs plant ' + Vall.toFixed(2) + ' m3');
  ckT('loop transit is REPORTED, never banded', isFinite(tt) && tt > 0,
      tt.toFixed(2) + ' s -- NO BAND ASSERTED; geometry is declared provisional (D1 §24)');

  /* ---- 6. WHAT THE FIRST EIGHT MUTATIONS COULD NOT SEE --------------------------------
   * This section exists because the question "is 8 mutations enough?" was ASKED and then
   * MEASURED rather than assumed. Eight adversarial mutations were written against this gate;
   * four of them survived. All four are closed here, and each keeps the mutation that found it.
   *
   * The finding worth carrying: EVERY BLIND SPOT WAS AN INITIAL CONDITION OR AN ALIAS -- never
   * the physics. The curated eight all attacked the STEP (ring order, derivation, closure,
   * transit), because that is what the layer is interesting for. Nothing attacked what the plant
   * is HANDED before the first step, so nothing defended it. A mutation set written from "what
   * is this layer about?" inherits that question's blind spot. */
  if (!quiet) console.log('\nCONSTRUCTION  [the four blind spots the adversarial pass found]');

  /* (a) THE ALIAS. `sys.ring = RING` instead of `RING.slice()` hands every plant a reference to
   * the module constant, so one plant mutating its ring silently re-plumbs every plant made
   * after it -- including in the same process, which is exactly how these gates run. */
  var sysA = mk(), sysB = mk();
  sysA.ring.push('BOGUS');
  ckT('each plant owns its ring -- mutating one does not re-plumb the next',
      sysB.ring.indexOf('BOGUS') === -1 && L.RING.indexOf('BOGUS') === -1,
      'pushed a node onto plant A; plant B has ' + sysB.ring.length + ' and the module has ' +
      L.RING.length);

  /* (b,c) THE SHIPPED DEFAULTS. A caller that omits mdot/h gets these, and nothing pinned them.
   * 1630 kg/s is the rated loop flow and 1250 kJ/kg is the operating enthalpy -- both are the
   * numbers a probe silently inherits when it does not say otherwise, which is most probes. */
  var sysD = L.createLoop({});
  ck('default loop flow is the rated 1630 kg/s', sysD.mdot_loop, 1630, 1e-9, 'kg/s');
  ck('default node enthalpy is 1250 kJ/kg', sysD.nodes[0].h, 1250, 1e-9, 'kJ/kg');

  /* (d) THE SEED, and it is the subtle one. Junction flows are seeded at the loop flow and
   * DERIVED from the first step onward -- so a seed of zero HEALS ITSELF within one step and is
   * invisible to every settled-state check in this file. What it corrupts is the FIRST step,
   * where eight of nine junctions would carry nothing while the head carried full flow. The
   * check therefore reads the ring BEFORE stepping, which is the only place the seed exists.
   *
   * Same family as the de-energization traps in CLAUDE.md: a wrong initial condition that the
   * next update repairs is not benign, it is unobservable. */
  var sysS = mk(), seeded = 0;
  L.RING.forEach(function (id) { if (sysS.junctionFlow[id] === sysS.mdot_loop) seeded++; });
  ck('every junction is seeded at the loop flow BEFORE the first step',
     seeded, L.RING.length, 0, 'junctions');

  /* (e) THE PRESSURIZER'S SEAT MUST BE REACHABLE FROM HERE. Layer 2 owns the `extraMass` hook a
   * compressible volume plugs into, and D1 §25.3 said "the interface is ready and the physics can
   * be consumed" -- but `createLoop` did not forward `opts.extraMass`, so the seat existed and
   * NOTHING ABOVE LAYER 2 COULD SIT IN IT. Every plant built at Layer 3 or above was rigid, and
   * the doc asserted otherwise for a fortnight.
   *
   * Found by a CVCS probe that could not add 111 kg without pegging at the property table's
   * 18 MPa ceiling. Checked here, at the layer that drops it, and by its EFFECT rather than by
   * the option's presence -- an option that arrives and is never read is the same defect wearing
   * a passing check. */
  var bubble = function (P) { return 400 + 8.0 * (P - 15.41); };
  var sysPz = L.createLoop({ h: 1250, P: 15.41, extraMass: bubble });
  ckT('a compressible volume passed to createLoop REACHES Layer 2',
      typeof sysPz.extraMass === 'function' && Math.abs(sysPz.extraMass(16.41) - 408) < 1e-9,
      'extraMass(16.41 MPa) = ' + (sysPz.extraMass ? sysPz.extraMass(16.41).toFixed(1) : 'ABSENT') +
      ' kg -- the seat #472 plugs into');
  var rigid = L.createLoop({ h: 1250, P: 15.41 });
  var pSoft = null, pHard = null;
  for (var pz = 0; pz < 100; pz++) {
    pSoft = L.stepLoop(sysPz, 0.02, { heats: { core: 5000 } }).P || sysPz.P;
    pHard = L.stepLoop(rigid, 0.02, { heats: { core: 5000 } }).P || rigid.P;
  }
  /* (f) THE COURANT LIMIT IS REPORTED. Donor-cell transport is stable only while a step moves
   * less than a node's contents, and the binding node is the smallest on the ring. Nothing in
   * this engine documented that, because every probe used dt = 0.02 s and never went near it.
   *
   * VIOLATING IT DOES NOT LOOK LIKE AN ERROR -- measured at dt = 4 s the cold leg's enthalpy
   * oscillated 749 -> 806 -> -30 -> 8,999 -> -41,000,000 while duty and pressure read entirely
   * sane values, and an RHR cooldown probe reported reaching its 16-hour target in 36 seconds.
   * Smooth, plausible and wrong. Checked ACROSS the boundary, because "a limit exists" is
   * satisfied by one that is always true. */
  var sysCo = mk();
  var lim = L.courantLimit(sysCo);
  ckT('the Courant limit is a real, plant-sized number', lim > 0.05 && lim < 5,
      lim.toFixed(3) + ' s -- the smallest ring node divided by the loop flow');
  ckT('a step INSIDE the limit reports courantOK', L.stepLoop(mk(), lim * 0.5, {}).courantOK === true,
      'dt = ' + (lim * 0.5).toFixed(3) + ' s');
  ckT('...and a step OUTSIDE it reports NOT ok  [the boundary, not a band]',
      L.stepLoop(mk(), lim * 2, {}).courantOK === false,
      'dt = ' + (lim * 2).toFixed(3) + ' s -- the layer still STEPS; it just stops doing so silently');
  /* THE OFF-LOOP FILTER IS CORRECT AND CURRENTLY INERT, and that was measured rather than
   * assumed. Deleting `if (RING.indexOf(...) === -1) continue;` changes nothing today, because
   * the one off-loop node -- vessel heads at 1.78 m3 -- is LARGER than the cold leg at 0.99 m3,
   * so the minimum does not move. (It read "both off-loop nodes ... and the pressurizer 3.55 m3"
   * until #583 deleted that node; the conclusion is unchanged, the count is not.) The margin is
   * now 1.8x rather than 3.6x, so this is closer to becoming live than it was. It carries no
   * mutation for the same
   * reason NH and the boron floor carry none (D1 §31.1d): a mutation that cannot fail is noise in
   * a self-test that exists to prove things can. The filter STAYS because it is correct -- an
   * off-loop node is not on the transport path and its residence time is meaningless there -- not
   * because anything exercises it. */
  ckT('the binding node is a RING node, and the off-loop filter is retained though inert',
      (function () {
        var mm = Infinity, id = null;
        sysCo.nodes.forEach(function (n) {
          if (L.RING.indexOf(n.id) === -1) return;
          var m = n.V * RD.water.rho_from_h(n.h, sysCo.P);
          if (m < mm) { mm = m; id = n.id; }
        });
        return id !== null && L.OFF_LOOP.indexOf(id) === -1;
      })(), 'binds on a ring node; the off-loop volume is larger, so excluding it is inert ' +
      'TODAY and would not be if it ever shrank');

  ckT('the limit tightens when the loop runs faster', (function () {
        var slow = L.createLoop({ h: H0, P: 15.41, mdot: 400 });
        return L.courantLimit(slow) > lim * 2;
      })(), 'a quarter of the flow buys about four times the step -- so it is the FLOW that binds, ' +
      'not a constant somebody wrote down');

  /* ---- #518: THE CANARY MEASURES THE FLOW THAT ACTUALLY TRANSPORTS -----------------------------
   * For nine days this divided by `sys.mdot_loop` -- the HEAD flow, one number for the whole ring
   * -- while donor-cell moves `sys.junctionFlow[id]`, DERIVED per node. Identical on a healthy
   * plant, nothing alike late in a blowdown: measured on the severity-1 LOCA, derived flows reach
   * 990 -> 13,697 -> 124,675 kg/s against a head flow of 76-87, the true per-junction Courant
   * number reaches 2,745, and `courantOK` reported ZERO violations on every step of that ride.
   *
   * ⚠ THE OLD CHECKS ABOVE COULD NOT HAVE CAUGHT IT, and that is the point of this pair. Every
   * one of them runs on a plant whose junction flows equal the head flow, where the two forms are
   * the SAME NUMBER -- the defect lived exactly where nothing stood. So this constructs the
   * divergence directly: one node carrying far more than the head flow. */
  ckT('the limit binds on the DERIVED junction flow, not on the head flow (#518)',
      (function () {
        var s = mk(), before = L.courantLimit(s);
        /* one junction running 100x the head flow -- the late-blowdown signature, hand-built */
        s.junctionFlow[L.RING[4]] = s.mdot_loop * 100;
        var after = L.courantLimit(s);
        return after < before / 50 && after > 0;
      })(),
      'a junction at 100x the head flow tightens the limit ~100x; on the head-flow form it moved ' +
      'NOTHING, which is how a 2,745 Courant ride reported 0 violations');
  ckT('...so courantOK can now actually FIRE on that state — the canary was dead, not quiet',
      (function () {
        var s = mk();
        s.junctionFlow[L.RING[4]] = s.mdot_loop * 100;
        /* a dt comfortably inside the HEAD-flow limit but far outside the real one */
        return L.stepLoop(s, 0.02, {}).courantOK === false;
      })(),
      'dt = 0.02 s is 18x inside the head-flow limit and outside the junction one');

  /* ---- #518: THE SUB-STEP ----------------------------------------------------------------------
   * D2 §17.5 ADOPTED sub-stepping and it was never built. It is built in Layer 3, so Layer 2's
   * own "exactly dt" contract stays exact on every call. THREE claims, and the third is the one
   * that matters: the interval must still sum to exactly dt (D2 §24.2), because the service
   * credits the clock unconditionally and a deficit is silent forever. */
  ckT('N is 1 in the healthy regime — the sub-step costs nothing where nothing is wrong (#518)',
      L.stepLoop(mk(), 0.02, {}).subSteps === 1 &&
      L.stepLoop(mk(), lim * 0.5, {}).subSteps === 1,
      'at the house dt and at half the limit; a term that engaged everywhere would be a tax');
  ckT('...and it ENGAGES past the limit, scaling with how far past',
      (function () {
        var a = L.stepLoop(mk(), lim * 2, {}).subSteps;
        var b = L.stepLoop(mk(), lim * 8, {}).subSteps;
        return a >= 2 && b > a;
      })(),
      'N ' + L.stepLoop(mk(), lim * 2, {}).subSteps + ' at 2x the limit, ' +
      L.stepLoop(mk(), lim * 8, {}).subSteps + ' at 8x');
  ckT('...and however it subdivides, the clock advances EXACTLY dt (D2 §24.2)',
      (function () {
        var worst = 0;
        [[0.02, 500], [1.0, 50], [5.0, 20]].forEach(function (c) {
          var s = L.createLoop({ h: H0, P: 15.41, mdot: 1630 }), t0 = s.simTime;
          for (var i = 0; i < c[1]; i++) L.stepLoop(s, c[0], {});
          var e = Math.abs((s.simTime - t0) - c[1] * c[0]);
          if (e > worst) worst = e;
        });
        return worst < 1e-9;
      })(),
      'worst drift over 500 steps at dt = 0.02, 50 at 1.0 and 20 at 5.0 s is floating-point ' +
      'accumulation, not a systematic deficit — the failure D1 §8 calls silent');
  /* THE SEMANTIC THE FIX MUST NOT BREAK. If courantOK went true because the layer sub-stepped,
   * the canary would be asleep again — which is the whole defect #518 is about. It reports the
   * OUTER dt the caller asked for, always. */
  /* ⚠ THE INVARIANT THAT MAKES THE SUB-STEP MEAN ANYTHING, and the first version of this section
   * did not have it: the frozen-flow mutation was BLIND to every check above. Sub-stepping a
   * FROZEN flow set N times is not sub-stepping — it advances the same wrong transport N times in
   * smaller pieces and arrives at the same wrong answer. The flows must be re-walked off each
   * sub-step's own dm/dt, and the claim that says so is an EQUIVALENCE: one call that subdivides
   * into N must land where N calls of dt/N land. Driven with a heat imbalance so the junction
   * flows actually MOVE between sub-steps — on a flat plant they do not, and the check would be
   * vacuous exactly the way the ones above turned out to be. */
  ckT('one call sub-stepping N times lands where N calls of dt/N land (#518)',
      (function () {
        var D = { heats: { core: 250000, sg_primary: -250000 } };
        var big = L.createLoop({ h: H0, P: 15.41, mdot: 1630 });
        var rB = L.stepLoop(big, 1.0, D);
        if (!(rB.subSteps > 1)) return false;              /* precondition: it MUST subdivide */
        var many = L.createLoop({ h: H0, P: 15.41, mdot: 1630 });
        for (var i = 0; i < rB.subSteps; i++) L.stepLoop(many, 1.0 / rB.subSteps, D);
        var worst = 0;
        L.RING.forEach(function (id) {
          var a = big.junctionFlow[id], b = many.junctionFlow[id];
          var d = Math.abs(a - b) / Math.max(1, Math.abs(b));
          if (d > worst) worst = d;
        });
        var dP = Math.abs(big.P - many.P);
        return worst < 1e-6 && dP < 1e-6;
      })(),
      'N = ' + L.stepLoop(L.createLoop({ h: H0, P: 15.41, mdot: 1630 }), 1.0,
        { heats: { core: 250000, sg_primary: -250000 } }).subSteps +
      '; junction flows and pressure agree to 1e-6 — a frozen flow set diverges here');

  /* ---- #518: TIMESTEP CONVERGENCE — the claim that the freeze was NUMERICAL ------------------
   * This is the assertion the whole fix rests on. If the house dt and a quarter of it disagree,
   * the answer at the house dt is not a plant trajectory, it is a discretisation artefact — and
   * that is exactly what the pre-#518 blowdown was: dt = 0.02 froze at 160.8 s while dt = 0.01,
   * 0.005 and 0.0025 all ran on and agreed to 0.2 % (207.8 / 207.6 / 207.4 psia). Asserted here
   * on the LOOP, at Layer 3, where the transport lives, rather than through the whole engine:
   * driven hard enough that the house dt would violate the limit without the sub-step.
   *
   * ⚠ WHAT THIS DOES NOT CLAIM: accuracy. D2 §26.3 declares the low-pressure regime structurally
   * coarse — "Sub-stepping and the bracketed closure keep it stable and conservative; they do not
   * make it accurate" — and this check is agreement between two discretisations of the SAME
   * model, which is stability, not truth. */
  ckT('the house dt agrees with dt/4 where the limit binds — the answer is CONVERGED (#518)',
      (function () {
        var D = { heats: { core: 400000, sg_primary: -400000 } };
        var coarse = L.createLoop({ h: H0, P: 15.41, mdot: 1630 });
        var fine   = L.createLoop({ h: H0, P: 15.41, mdot: 1630 });
        var engaged = false;
        for (var i = 0; i < 40; i++) {
          if (L.stepLoop(coarse, 0.5, D).subSteps > 1) engaged = true;
          for (var j = 0; j < 4; j++) L.stepLoop(fine, 0.125, D);
        }
        if (!engaged) return false;                 /* precondition: the sub-step must have run */
        var dP = Math.abs(coarse.P - fine.P) / Math.abs(fine.P);
        var dh = 0;
        coarse.nodes.forEach(function (n, k) {
          var e = Math.abs(n.h - fine.nodes[k].h) / Math.max(1, Math.abs(fine.nodes[k].h));
          if (e > dh) dh = e;
        });
        return dP < 5e-3 && dh < 5e-3;
      })(),
      'dt = 0.5 s sub-stepped against 4x dt = 0.125 s over 20 s of forced transient — pressure ' +
      'and every node enthalpy agree to 0.5 %; without the sub-step the coarse run diverges');

  ckT('courantOK still reports the OUTER dt — sub-stepping does not silence the canary (#518)',
      (function () {
        var r = L.stepLoop(mk(), lim * 4, {});
        return r.subSteps >= 4 && r.courantOK === false;
      })(),
      'N >= 4 and courantOK STILL false — the caller is told what it asked for was too coarse');

  ckT('...and it actually SOFTENS the loop, so the hook is not cosmetic',
      (sysPz.P - 15.41) < 0.9 * (rigid.P - 15.41) && (rigid.P - 15.41) > 0,
      'dP ' + (sysPz.P - 15.41).toFixed(4) + ' MPa with the bubble against ' +
      (rigid.P - 15.41).toFixed(4) + ' rigid, over 2 s of heating');
}

console.log('\nPWR2 Layer 3 -- the SLS-100 loop');
var L = loadFrom(SRC), rec = [];
runSuite(L, rec, false);
var pass = rec.filter(function (r) { return r.ok; }).length, fail = rec.length - pass;

var MUTATIONS = [
  ['ring order reversed (flow runs backwards)',
   "var RING = ['downcomer', 'lower_plenum', 'core', 'upper_plenum', 'hot_leg',\n              'sg_primary', 'crossover', 'rcp', 'cold_leg'];",
   "var RING = ['downcomer', 'cold_leg', 'rcp', 'crossover', 'sg_primary',\n              'hot_leg', 'upper_plenum', 'core', 'lower_plenum'];"],
  ['the core dropped out of the ring',
   "'downcomer', 'lower_plenum', 'core', 'upper_plenum'", "'downcomer', 'lower_plenum', 'upper_plenum'"],
  ['node volumes invented instead of read from Layer 1',
   /* RE-ANCHORED at #574: the node literal became a var so the metal wall could be attached to
    * it. Same mutation — Layer 3 inventing volumes instead of reading Layer 1. */
   'var node = { id: id, V: g.V,', 'var node = { id: id, V: 2.0,'],
  ['junction flows no longer derived (revert to specified)',
   'carry = carry + (bnd[id] || 0) - (dmdt[id] || 0);', 'carry = carry - 0;'],
  ['#859 re-armed: the head trades mass with the ring and no energy crosses',
   "mdot: (sys.headFlow || 0) - by });", "mdot: -by });", 'head'],
  ['...or the ring is never told what the head took',
   "if (id === 'upper_plenum') carry -= dmdt.vessel_heads || 0;", ''],
  ['#858 re-armed: no bypass', 'by = headBypass(sys, drivers.forced);', 'by = 0;', 'head'],
  ['#976 re-armed: no hot water up the guide tubes', 'stir = headStir(sys, drivers.forced);', 'stir = 0;', 'head'],
  ['the guide tubes only run up (what goes in never comes down)', "{ from: 'vessel_heads', to: 'upper_plenum', mdot: stir }", "{ from: 'vessel_heads', to: 'upper_plenum', mdot: 0 }"],
  ['the guide tubes only run down (no hot water enters)', "{ from: 'upper_plenum', to: 'vessel_heads', mdot: stir }", "{ from: 'upper_plenum', to: 'vessel_heads', mdot: 0 }"],
  ['the hot share is the one that fitted 575 to 580 F, 44 % of the way', 'HEAD_STIR_FRAC = 0.0065', 'HEAD_STIR_FRAC = 0.00104', 'head'],
  ['the cold bypass is the 1 % of a plant whose head stands at the cold leg', 'HEAD_BYPASS_FRAC = 0.0013', 'HEAD_BYPASS_FRAC = 0.01', 'head'],
  ['the hot share is a fifth too big', 'HEAD_STIR_FRAC = 0.0065', 'HEAD_STIR_FRAC = 0.0078', 'head'],
  ['the pumps-off head mixes as if a pump ran it', 'HEAD_STILL_KGS = 0.09', 'HEAD_STILL_KGS = 0.9', 'head'],
  ['the pumps-off head does not cool at all', 'HEAD_STILL_KGS = 0.09', 'HEAD_STILL_KGS = 0'],
  ['a plenum of steam stirs the head', ' *\n           (1 - RD.water.voidFraction(sys.nodes[3].h, sys.P))', ''],
  ['the ring solve is not told of the stirring', 'bypassed: 3, stir: stir,', 'bypassed: 3,'],
  ['the bypass runs on any flow, pump or not',
   'return forced === undefined ? 1 : (forced > 0 ? (forced < 1 ? forced : 1) : 0);', 'return 1;'],
  ['the bypass blows steam through a voided downcomer',
   ' * (1 - RD.water.voidFraction(dc.h, sys.P))', ''],
  ['the bypass is not taken off the three vessel junctions (it is made of nothing)',
   'for (i = 0; i < 3; i++) flows[i].mdot -= by;', '', 'head'],
  ['the driving flow stops being re-imposed at the head',
   'sys.junctionFlow[RING[0]] = sys.mdot_loop;', ''],
  ['#929 re-armed: Layer 2 is never handed the ring', 'ring: { ids: RING', 'ring: false && { ids: RING'],
  ['the ring is handed over with no driving flow', 'ring: { ids: RING, mdot: sys.mdot_loop', 'ring: { ids: RING, mdot: 0'],
  ['the ring solve does not know the vessel head breathes', "head: 'vessel_heads', headAt: 'upper_plenum',", ''],
  ['the ring solve puts the pressurizer on the cold leg', "surgeAt: 'hot_leg' }", "surgeAt: 'cold_leg' }"],
  ['the ring solve is not told of the bypass', 'bypass: by, bypassed: 3', 'bypass: 0, bypassed: 3'],
  ['the bypass is taken off five links', 'bypassed: 3,', 'bypassed: 5,'],
  ['the step does not say it solved the ring', 'if (r.ringSolved) ringSolves++;', ''],
  ['#970 re-armed: half empty, the ring is still solved only where a mass jumps', 'solve: !!sys.halfEmpty,', 'solve: false,'],
  ['the ring is solved on every step of a full plant too', 'solve: !!sys.halfEmpty,', 'solve: true,'],
  ['the half-empty flag never comes on', 'if (inv < HALF_ON) sys.halfEmpty = true; else', ''],
  ['the half-empty flag chatters at one threshold', 'HALF_OFF = 0.55', 'HALF_OFF = 0.50'],
  ['ring closure silently zeroed', 'r.ringClosure = carry + (bnd[RING[0]] || 0) - (dmdt[RING[0]] || 0) - sys.mdot_loop;', 'r.ringClosure = 0;'],
  ['off-loop volumes dropped from the ledger',
   'if (opts.includeOffLoop !== false) ids = ids.concat(OFF_LOOP);', ''],
  ['transit time computed on the whole plant, not the ring',
   'if (RING.indexOf(n.id) !== -1) V += n.V;', 'V += n.V;'],
  /* The four the adversarial pass found. Each is kept so the check that closed it cannot rot. */
  ['sys.ring ALIASES the module constant instead of copying it',
   'sys.ring = RING.slice();', 'sys.ring = RING;'],
  /* RE-ANCHORED at #574: the bare 1630 became MDOT_RATED when the wall film needed a second
   * reader of it. The mutation moves the CONSTANT now, which is strictly stronger — it moves the
   * default AND the film's flow fraction together, which is what "one copy" is supposed to mean. */
  ['the shipped default loop flow is changed',
   '  var MDOT_RATED = 1630;', '  var MDOT_RATED = 1000;'],
  ['the shipped default node enthalpy is changed',
   'h: h === undefined ? 1250 : h }', 'h: h === undefined ? 1400 : h }'],
  /* ---- THE METAL WALL WIRING (#574) ---- */
  ['Layer 3 stops wiring the walls on (Layer 1\'s masses go back to being dead data)',
   '      if (!opts.dryWalls) {', '      if (false) {'],
  ['a node silently gets a DEFAULT wall instead of a refusal when geometry has none',
   "        if (!gw) throw new Error(\x27Layer 3: no metal wall for node \x27 + id + \x27 — #574 puts one \x27 +\n" +
   "                                 \x27on every node; a missing entry is a defect, not a default\x27);",
   '        if (!gw) gw = { M_kg: 1, A_m2: 1, t_m: 0.01, mat: \'cs\' };'],
  /* RE-POINTED (#588, 2026-09-22): the expression became `flowFrac(sys)` when Layer 5's steam
   * generator acquired a SECOND reader for it and the helper was factored out. The old anchor
   * named the inline form and went BLIND on the refactor -- the runner said so, which is the
   * only reason it was caught. Read the self-test line, not just the checks tally. */
  ['the wall film stops seeing the loop flow (it is pinned at rated for ever)',
   '        flowFrac: flowFrac(sys),',
   '        flowFrac: 1,'],
  /* And the HELPER itself, which the engine's steam generator now also reads: a flow fraction
   * that ignores its argument pins every film in the plant at rated. */
  ['the flow-fraction helper ignores the plant and returns rated (#588 -- it feeds BOTH the ' +
   'wall film here and the tube-side film of the steam generator at Layer 5)',
   'return Math.abs(sys.mdot_loop) / MDOT_RATED;', 'return 1;'],
  ['junction flows seeded at ZERO (heals in one step, corrupts the first)',
   'RING.forEach(function (id) { sys.junctionFlow[id] = sys.mdot_loop; });',
   'RING.forEach(function (id) { sys.junctionFlow[id] = 0; });']
,
  /* ⚠ ANCHOR RE-CUT (#518). This was verbatim `return flow > 1e-9 ? mMin / flow : Infinity;` —
   * the exact line the fix rewrote — so it reported ANCHOR NOT FOUND and blinded the gate the
   * moment the change landed. Loudly, which is the good case. */
  ['the Courant limit reported as a constant instead of from the plant',
   '      var t = q > 1e-9 ? m / q : Infinity;', '      var t = 999;'],
  /* ---- #518, the per-junction canary and the sub-step ---- */
  ['the canary goes back to the HEAD flow (the dead-canary defect, restored)',
   'var q = Math.abs(sys.junctionFlow && sys.junctionFlow[id] !== undefined\n                       ? sys.junctionFlow[id] : sys.mdot_loop);',
   'var q = Math.abs(sys.mdot_loop);'],
  ['the sub-step is disabled — N pinned at 1 whatever the Courant number says',
   '      nSub = Math.ceil(dt / lim0);', '      nSub = 1;'],
  ['the sub-intervals do not sum to dt (the silent clock deficit D2 §24.2 names)',
   'var h = (s === nSub - 1) ? (dt - spent) : hSub;', 'var h = hSub * 0.9;'],
  ['courantOK reads the SUB-step, putting the canary back to sleep',
   'r.courantOK = dt <= r.courantLimit_s;',
   'r.courantOK = (dt / nSub) <= r.courantLimit_s;'],
  ['the junction flows are NOT re-derived between sub-steps (sub-stepping a frozen flow set)',
   'for (var k = 1; k < RING.length; k++) {', 'for (var k = 1; k < RING.length && s === 0; k++) {'],
  ['courantOK always true (the instability goes back to being silent)',
   'r.courantOK = dt <= r.courantLimit_s;', 'r.courantOK = true;'],
  ['the boundary term dropped from the junction walk (injection carried backward -- the 2026-12-10 defect)',
    'carry = carry + (bnd[id] || 0) - (dmdt[id] || 0);', 'carry = carry - (dmdt[id] || 0);'],
  ['the walk starts at the downcomer INLET again (its own mass change lost from its inflow)',
    'for (var k = 1; k < RING.length; k++)', 'for (var k = 0; k < RING.length; k++)'],
  ['the pressurizer surge left out of the walk',
    'bnd.hot_leg = (bnd.hot_leg || 0) - unaccounted;', ''],
  ['extraMass NOT forwarded to Layer 2 (the pressurizer seat is unreachable)',
   'extraMass: opts.extraMass });', '});']];

/* ---- THE NULL MUTATION (#657) -------------------------------------------------------------
 * This runner has no `grp()` scoping — every replay runs the WHOLE suite quiet — so there is
 * exactly one group: the one short (quiet) ride every real mutation is also replayed on. One
 * no-op edit proves that ride is not, on its own, red. MUT_TOTAL freezes the real count first;
 * a null is a self-test OF the instrument, not a unit of coverage. */
var MUT_TOTAL = MUTATIONS.length;
var NULLS = MUT.nullSelfTest({ groups: ['ALL'], anchor: "'use strict';" });
MUTATIONS = MUTATIONS.concat(NULLS.entries);

/* ---- THE CLEAN-RUN GUARD --------------------------------------------------------------
 * A MUTATION SELF-TEST IS ONLY MEANINGFUL IF THE UNMUTATED SUITE IS GREEN. If any check fails in
 * the clean run it fails in every mutant too, so `f2 > 0` holds unconditionally and EVERY mutation
 * is reported as caught. Coverage then reads 25/25 while the suite is measuring nothing.
 *
 * MEASURED in run_pwr2_kinetics.js, 2026-08-16: a fixture producing NaN made one check fail in the
 * clean run. The self-test reported 23/25. Fixing that ONE check dropped it to 21/25 -- the two
 * extra "caught" mutations had never been caught by anything, and both were genuinely blind.
 *
 * So the tally is REFUSED, not annotated, when the clean run is red. */
if (fail > 0) {
  /* PRINT THE SCORE FIRST. run_all parses this line to report drift; exiting without it
   * makes a legitimately-failing gate read as `score ?`, which is LESS informative than
   * before the guard existed. The guard refuses the MUTATION TALLY, not the tally line. */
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
  if (NULLS.is(m[0])) {
    if (SRC.indexOf(m[1]) === -1) { NULLS.score(m[0], { anchorMiss: true }); return; }
    RIDES = false;
    var mutatedN = SRC.split(m[1]).join(m[2]);
    var recN = [], crashedN = false;
    try { runSuite(loadFrom(mutatedN), recN, true); } catch (e) { crashedN = true; }
    NULLS.score(m[0], { base: SRC, mutated: mutatedN, rec: recN, crashed: crashedN });
    return;
  }
  if (SRC.indexOf(m[1]) === -1) { console.log('  ERROR   anchor not found: ' + m[0]); blind++; return; }
  var r2 = [];
  RIDES = m[3] === 'head';
  try { runSuite(loadFrom(SRC.split(m[1]).join(m[2])), r2, true); }
  catch (e) { r2.push({ name: 'threw', ok: false }); }
  var f2 = r2.filter(function (r) { return !r.ok; }).length;
  if (f2 === 0) { blind++; console.log('  BLIND TO  ' + m[0] + '   <-- THIS GATE CANNOT SEE IT'); }
  else console.log('  caught    ' + m[0].padEnd(56) + f2 + ' red');
});

console.log('\n' + '='.repeat(70));
console.log('  injection self-test: ' + (MUT_TOTAL - blind) + '/' + MUT_TOTAL +
  ' mutations caught' + (blind ? '  ** ' + blind + ' BLIND SPOTS -- GATE FAILS **' : ', no blind spots'));
var nullFail = NULLS.report();
console.log('  run_pwr2_loop: ' + pass + ' passed, ' + fail + ' failed  (' + rec.length + ' checks)');
console.log('='.repeat(70) + '\n');
process.exit((fail > 0 || blind > 0 || nullFail > 0) ? 1 : 0);
