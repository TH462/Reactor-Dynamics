/* pwr2_break.js — Layer 5: PRIMARY BREAK DISCHARGE. (#479)
 *
 * The keystone D4 §31.4 identified: one system standing in front of roughly sixteen contract
 * fields. Containment has nothing to accumulate without it, the damage block has no uncovery
 * without it, the accumulators have nothing to answer, and `pwr2_eccs.js` — already built — exists
 * to respond to an event this plant could not have.
 *
 * ---------------------------------------------------------------------------------------
 * SOURCED, and unusually the source is a REGULATION rather than a plant document.
 * 10 CFR 50 Appendix K, I.C.1.b, verbatim:
 *
 *   *"For all times after the discharging fluid has been calculated to be two-phase in
 *   composition, the discharge rate shall be calculated by use of the **Moody model** (F.J. Moody,
 *   'Maximum Flow Rate of a Single Component, Two-Phase Mixture,' Journal of Heat Transfer, Trans
 *   ASME, 87, No. 1, February 1965)… The calculation shall be conducted with at least three values
 *   of a **discharge coefficient applied to the postulated break area, these values spanning the
 *   range from 0.6 to 1.0.**"*
 *
 * Two things come straight out of that and are adopted:
 *   A BREAK IS AN AREA WITH A DISCHARGE COEFFICIENT, not a flow. That is the same framing
 *   `pwr2_cvcs.js` already uses for letdown, citing the same clause.
 *   THE COEFFICIENT RANGE IS 0.6 TO 1.0. A second corpus document gives *"Primary NPP-discharge
 *   coefficients 0.75/1.0"*, which sits inside it.
 *
 * ---------------------------------------------------------------------------------------
 * THE BREAK CHOKES (#946, 2026-12-23). A primary pipe break passes the CRITICAL flux:
 *
 *     mdot = Cd * A * G_c(h0, P0, P_back),      G_c = max over the throat pressure of G(P_t)
 *
 * chokedFlux() walks the isentrope from the pipe's state (h0, P0) down in pressure, dh = v dP, so no
 * entropy is needed and every property is Layer 0's own, and keeps the largest flux it meets:
 *   the HOMOGENEOUS EQUILIBRIUM MODEL (HEM), what ships:  G = rho * sqrt(2 (h0 - h))
 *   the MOODY slip flow model (`slip` true), for the comparison and for the gate:
 *       G = sqrt(2 (h0 - h) / (x S^2 + 1 - x)) / ((1 - x) v_f + x v_g / S),   S = (v_g / v_f)^(1/3)
 * [sourced] Kim and Mudawar, Int. J. Heat Mass Transfer 87 (2015) 497-511: HEM §3 ("equal phase
 * velocities ... Sr = 1", eqs. 39-41); Moody §2.2, eqs. 29-36 (isentropic, energy equation 32, the
 * slip ratio of eq. 36). The slip ratio again in NRC HRTD module 13 (ML12142A162), p. 15:
 * "For condition imposed by Moody, the slip ratio is evaluated as S = S(p) = (rho_f/rho_g)^1/3".
 * CHECKED AGAINST THE MODULE'S MOODY READINGS at 1000 psia (6.895 MPa): saturated steam 2000
 * lbm/s-ft2 (9,765 kg/m2s, p. 17), saturated water 7500 (36,600, p. 29); run_pwr2_break holds both.
 *
 * WHICH MODEL, AND THE COEFFICIENT. Appendix K names Moody with 0.6 to 1.0 on the area; it is a
 * licensing rule, and Moody at 1.0 over-reads two-phase discharge. Validated best-estimate use is
 * Moody at 0.75 (Tesinsky, APROS against the Marviken tests, 2020 [abstract only]: 0.75 "suggested
 * for best estimate calculations" matches two-phase flow, 1.0 matches subcooled water). HEM at 1.0
 * is one model for both: MEASURED here equal to Moody at 1.0 in subcooled water and in steam, and
 * 1/1.47 = 0.68 of it for saturated water at 1000 psia, falling to 0.43 at 1 MPa. The rides that
 * compare the two are in Diagnostic/TUNING_LOG.md, 2026-12-23-develop-u.
 *
 * SUBCOOLED WATER chokes where it reaches its own saturation pressure, at sqrt(2 rho (P0 - P_sat)),
 * and the two-phase walk continues from that same point, so subcooled, saturated, two-phase and
 * steam inlets meet without a step. (The earlier flashing cap had no two-phase branch: it went to
 * zero at saturation and the blowdown parked at 8.85 MPa. This is not that form.) With the receiver
 * above the throat pressure the walk stops at the receiver, and the flux falls to zero with dP.
 * DECLARED: no non-equilibrium flashing delay, which passes more through a short nozzle.
 *
 * ONE BREAK KEEPS THE ORIFICE LAW sqrt(2 rho dP) UNCHANGED (`ORIFICE_NODES`): the ruptured steam
 * generator tube, whose flow a long tube's friction sets and no source here sizes. DECLARED: it
 * overstates the tube where it would choke: MEASURED full stack, full rupture, seed 42, against the critical
 * flow at the same conditions, 1.20 times at most (37 s in), over 1.1 for 34 s in all, about 1.02 after the
 * first five minutes; 2.7 % more mass over the hour.
 * The reactor coolant pump seal leak chokes like the pipe; its area is fitted to its flow at full
 * power through this law (pwr2_shell SEAL_FULL_M2).
 *
 * WHAT THE HOLE DRAWS (#946). The cold leg is one mixed node. With the loop flowing the hole takes
 * the mixture. With it stalled the water lies in the bottom of the pipe, so the hole takes water while
 * the level stands above it, steam once the level is below: a hole at mid-height, `PORT`.
 * `drivers.separation` (0 flowing ... 1 stalled, pwr2_fuel.separation on the lagged circulating flow,
 * the core's own rule) blends the two. DECLARED: no source places the hole or sizes the band.
 *
 * UNITS: SI. Area m2, pressure MPa, mass flow kg/s, enthalpy kJ/kg.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W  = RD && RD.water;
  /* #514: per-step properties through the table (pwr2_core's idiom). */
  var VT = RD && RD.vtable;
  var RHO = VT ? VT.rho_from_h : (W && W.rho_from_h);
  var TFH = VT ? VT.T_from_h : (W && W.T_from_h);
  var PSAT = VT ? VT.P_sat_T : (W && W.P_sat);
  var SATP = VT ? VT.satPair : function (P) { return { hf: W.h_f(P), hg: W.h_g(P) }; };

  var BREAK = {
    /* [sourced] 10 CFR 50 App. K I.C.1.b — the coefficient range the analysis must span. */
    cd_min: 0.6, cd_max: 1.0,
    /* [sourced] "Primary NPP-discharge coefficients 0.75/1.0" — the working value sits inside
     * the App. K range, and 1.0 is the range's own upper bound. */
    cd_default: 1.0,
    /* false: homogeneous equilibrium; true: Moody slip. See the header. */
    slip: false,
    /* [sourced] containment's initial condition, what a break discharges INTO until containment has
     * stepped once: 0 psig, 14.7 psia, normal operation (Ginna UFSAR ch6 ML20339A065 §6.2.2.1.2.2;
     * owner ruling 2026-12-15 — was the ch15 analysis value, 1.0 psig). Matches CTMT.initial_psig. */
    backpressure_mpa: 14.696 / 145.0377,
    src: '10 CFR 50 App. K I.C.1.b; back-pressure from Ginna UFSAR ch6 (ML20339A065) §6.2.2.1.2.2'
  };

  /* The node whose break keeps the unchoked orifice law -- see the header. */
  var ORIFICE_NODES = { sg_primary: true };
  /* [declared] the hole's height as a share of the pipe, and the level band over which it goes
   * from all water to all steam (the hole's own height against the pipe's, and the waves). */
  var PORT = { kind: '[declared]', node: 'cold_leg', height: 0.5, band: 0.2 };

  /* chokedFlux(h0, P0, Pb, slip) -> kg/m2s. h0 kJ/kg and P0 MPa upstream, Pb MPa downstream. */
  var CHOKE_N = 60, CHOKE_SPAN = 0.1;
  function chokedFlux(h0, P0, Pb, slip) {
    if (!(P0 > Pb)) return 0;
    var h = h0, P = P0, best = 0, s = SATP(P0);
    if (h0 < s.hf) {
      /* liquid down to its own saturation pressure (or the receiver), incompressible */
      var Ps = Math.min(P0, PSAT(TFH(h0, P0))), rho0 = RHO(h0, P0);
      if (Ps <= Pb) return Math.sqrt(2 * rho0 * (P0 - Pb) * 1e6);
      best = Math.sqrt(2 * rho0 * (P0 - Ps) * 1e6);
      h = h0 - (P0 - Ps) * 1e3 / rho0; P = Ps;
    }
    var end = Math.max(Pb, CHOKE_SPAN * P), r = Math.pow(end / P, 1 / CHOKE_N), v = 1 / RHO(h, P);
    for (var i = 1; i <= CHOKE_N; i++) {
      var Pn = P * r, hn = h - v * (P - Pn) * 1e3, vn = 1 / RHO(hn, Pn);
      hn = h - 0.5 * (v + vn) * (P - Pn) * 1e3; vn = 1 / RHO(hn, Pn);
      h = hn; P = Pn; v = vn;
      var ke2 = 2e3 * Math.max(0, h0 - h), G;
      if (slip) {
        var q = SATP(P), x = (h - q.hf) / (q.hg - q.hf);
        if (x > 0 && x < 1) {
          var vf = 1 / RHO(q.hf, P), vg = 1 / RHO(q.hg, P), S = Math.cbrt(vg / vf);
          G = Math.sqrt(ke2 / (x * S * S + 1 - x)) / ((1 - x) * vf + x * vg / S);
        } else G = Math.sqrt(ke2) / v;
      } else G = Math.sqrt(ke2) / v;
      if (G > best) best = G; else if (G < 0.95 * best) break;        /* past the maximum */
    }
    return best;
  }

  /* portEnthalpy(node, P, sep) -> kJ/kg, what the hole draws. The node's own h unless the leg is
   * two-phase AND at least partly settled. */
  function portEnthalpy(node, P, sep) {
    if (!(sep > 0) || node.id !== PORT.node) return node.h;
    var s = SATP(P);
    if (!(node.h > s.hf) || !(node.h < s.hg)) return node.h;
    var level = 1 - W.voidFraction(node.h, P);
    var w = (PORT.height - level) / PORT.band + 0.5;                  /* 0 all water ... 1 all steam */
    w = w < 0 ? 0 : (w > 1 ? 1 : w);
    return node.h + (sep > 1 ? 1 : sep) * (s.hf + w * (s.hg - s.hf) - node.h);
  }

  /* Cold-leg pipe area, for expressing a break as a FRACTION of the pipe it is in — which is how
   * the accident family is actually named (a "double-ended cold leg" is 2x the pipe area). Derived
   * from Layer 1 rather than typed. */
  function pipeAreaM2() {
    var g = RD.geometry;
    if (g && g.PIPE && g.PIPE.cold_leg_area_m2) return g.PIPE.cold_leg_area_m2;
    /* Fallback: the loop geometry does not publish a flow area, so express it from the sourced
     * cold-leg volume and length if those exist, and otherwise DECLARE the absence rather than
     * invent a diameter. */
    return null;
  }

  function createBreak(opts) {
    opts = opts || {};
    return {
      area_m2: opts.area_m2 === undefined ? 0 : opts.area_m2,
      cd:      opts.cd === undefined ? BREAK.cd_default : opts.cd,
      node:    opts.node === undefined ? 'cold_leg' : opts.node,
      open:    opts.open === undefined ? false : !!opts.open,
      discharged_kg: opts.discharged_kg === undefined ? 0 : opts.discharged_kg
    };
  }

  /* stepBreak(br, sys, dt, drivers) -> the discharge, as a Layer 3 `sources` entry.
   *
   *   drivers.backpressure_mpa  what the break discharges INTO. Defaults to the sourced
   *                             containment pre-accident condition; a containment model would
   *                             supply its own rising pressure here, which is the coupling this
   *                             file is the prerequisite for.
   */
  function stepBreak(br, sys, dt, drivers) {
    drivers = drivers || {};
    if (!sys || !sys.nodes) {
      throw new Error('pwr2_break: a plant is REQUIRED — a break is an area in a specific node, ' +
                      'and this layer will not invent the node it is in.');
    }
    var back = drivers.backpressure_mpa === undefined ? BREAK.backpressure_mpa
                                                      : drivers.backpressure_mpa;
    var node = null;
    for (var i = 0; i < sys.nodes.length; i++) if (sys.nodes[i].id === br.node) node = sys.nodes[i];
    if (!node) {
      throw new Error('pwr2_break: no node "' + br.node + '" in this plant — a break must be ' +
                      'somewhere, and a silently-missing node would discharge nothing for ever.');
    }

    var dP = sys.P - back;
    var open = br.open && br.area_m2 > 0 && dP > 0;
    /* #585 — A HELD PLANT DISCHARGES NOTHING. Once the core latches `beyond_model` its mass is
     * frozen, so a break that kept flowing would create mass out of nothing (measured before this
     * guard: 69.4 kg over 222 held steps, at the rate of the break, into containment). */
    if (sys.beyond_model === true) open = false;
    var mdot = 0, rho = 0, G = 0, hOut = node.h;
    if (open) {
      if (ORIFICE_NODES[br.node]) {
        rho = RHO(node.h, sys.P);
        if (!(rho > 0)) rho = 0;
        G = Math.sqrt(2 * rho * dP * 1e6);        /* MPa -> Pa; kg/m2s */
      } else {
        hOut = portEnthalpy(node, sys.P, drivers.separation);
        rho = RHO(hOut, sys.P);
        G = chokedFlux(hOut, sys.P, back, BREAK.slip);
      }
      mdot = br.cd * br.area_m2 * G;
    }
    var P_flash = PSAT(TFH(node.h, sys.P));

    return {
      mdot_kgs: mdot,
      /* #585 — THE STEP'S PROPOSED DISCHARGE, NOT YET BOOKED. `stepBreak` offers; the plant's
       * acceptance books. The caller commits with `book(br, r)` only after the core step comes
       * back un-held, so a step the core refuses puts nothing on the ledger. */
      step_kg: mdot * dt,
      /* THE SHAPE LAYER 3 WANTS. Negative mdot REMOVES mass at the enthalpy the hole draws: the
       * node's, except from a settled two-phase cold leg (portEnthalpy). */
      source: { node: br.node, mdot: -mdot, h: hOut },
      open: open,
      dP_mpa: dP,
      /* the pressure at which the pipe's water flashes: a subcooled break chokes there */
      P_flash_mpa: P_flash,
      flux_kg_m2s: G,
      rho_mix: rho,
      quality: W.quality(hOut, sys.P),
      /* #585 — reported so a caller can SEE why a live break reads zero flow. The ledger itself
       * lives on `br` and moves only through book(). */
      held: sys.beyond_model === true,
      /* REPORTED so a caller can see the discharge is a fraction of a pipe, not a bare area. */
      area_m2: br.area_m2,
      cd: br.cd
    };
  }

  /* book(br, r) — commit one step's discharge to the ledger, AFTER the core accepted the step.
   *
   * #585: the ledger used to be booked inside stepBreak, BEFORE the core could refuse the step —
   * so on the step the hold latches, the break booked mass the primary never lost, and containment
   * received it: mass out of nothing. Rolling the ledger back afterwards was tried twice and both
   * repairs were wrong (see the issue). So the booking is deferred instead: `discharged_kg` means
   * "mass the plant actually lost", by construction. Callers gate it on the core's own verdict:
   *
   *     var r = BK.stepBreak(br, sys, dt, drv);
   *     var p = S.stepPlant(sys, dt, { sources: [r.source] });
   *     BK.book(br, r, p.dt_accepted / dt);       // and containment intake books the same time
   *
   * `frac` (default 1) is the accepted fraction of the step — `p.dt_accepted / dt`. It exists
   * because the Courant sub-stepping can integrate PART of the step before the latch refuses
   * the rest (measured: one of two substeps, 0.966 kg), and the fraction is the PLANT'S report
   * of what it took, not caller arithmetic about what a defect did. */
  function book(br, r, frac) {
    br.discharged_kg += r.step_kg * (frac === undefined ? 1 : frac);
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.break_ = {
    BREAK: BREAK, PORT: PORT, chokedFlux: chokedFlux, portEnthalpy: portEnthalpy, pipeAreaM2: pipeAreaM2,
    createBreak: createBreak, stepBreak: stepBreak, book: book
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
