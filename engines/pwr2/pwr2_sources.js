/* pwr2_sources.js — Layer 4: located sources/sinks and the integrated loop momentum. (#479)
 *
 * Reads Layers 0-3. Blueprint/PWR2_DESIGN.md §7: "core power, SG duty, pump work as a LOCATED
 * source". Layer 3 took the loop flow as GIVEN; this layer integrates it.
 *
 * ---------------------------------------------------------------------------------------
 * WHY MOMENTUM IS INTEGRATED AT ALL — the ruling, and its honest price.
 *
 * NOT ONE educational simulator in the sourced survey solves transient loop momentum; IAEA
 * TCS-22 explicitly decouples it and everyone else uses W = K*sqrt(dP). D2 §23.3 keeps it as a
 * DECLARED departure, and the recorded reason is a means-of-derivation argument, not a
 * curriculum one: it makes **RCP coastdown derived from sourced pump inertia** rather than a
 * fitted exponential, and natural circulation emergent rather than a fitted scale. D1 §22.1
 * records the cost plainly — "none of the nine Tier A couplings strictly requires it".
 *
 * THE PAYOFF IS TESTABLE AND THIS LAYER'S GATE TESTS IT. A rotating pump coasting against
 * hydraulic torque does NOT decay exponentially:
 *
 *     I*dw/dt = -T_hyd,  and for a centrifugal pump T ~ w^2
 *     =>  w(t) = w0 / (1 + w0*t/tau)      HYPERBOLIC, not exponential
 *
 * The two shapes differ most in the tail, which is exactly when a reactor cares — flow at 4-5
 * time constants decides whether the core sees departure from nucleate boiling. A fitted
 * exponential cannot be made to match both the half-time and the tail; this one does not have
 * to be fitted at all.
 *
 * ---------------------------------------------------------------------------------------
 * THE MOMENTUM EQUATION, and what is and is not in it:
 *
 *     (SUM L_i/A_i) * dmdot/dt = dP_pump - dP_friction + dP_buoyancy
 *
 * ⚠ SUM(L/A) IS 94.7 % SOURCED AND THE REST IS DECLARED. Five ring nodes have sourced or
 * rule-derived flow lengths (hot leg, crossover, cold leg, core, SG tubes) giving 232.9 1/m.
 * Four do not — downcomer, both plena, the pump casing — and Layer 1 measures their omission
 * at ~5.3 %. They are LEFT OUT rather than invented, because a fabricated length is
 * indistinguishable from a sourced one six months later. Geometry evidence list, D3 §7.
 *
 * ⚠ FRICTION USES THE ONE [recalled] FAMILY IN THIS ENGINE — the form-loss coefficients, ruled
 * to stand unsourced (OWNER RULING 2026-08-14) after a dedicated evidence pass found nothing.
 * A 30 % error in them moves the derived pump head ~18 %. They are load-bearing HERE in a way
 * they were not in Layer 1, because friction sets the steady-state flow: the flow this layer
 * settles at is only as good as those numbers. Stated, not buried.
 *
 * UNITS ARE SI. P MPa · h kJ/kg · mdot kg/s · w rad/s · I kg*m2 · Q kW
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var LOOP = RD && RD.loop, GEO = RD && RD.geometry, W = RD && RD.water;
  /* Same resolution as Layer 2, and it mattered more than it looks: buoyancy() called the DIRECT
   * path twice per step, measured at 63,000 ns against a 9,000 ns Layer 3 step. Layer 4 was SEVEN
   * TIMES the layer beneath it because two calls in one helper were missed when the table landed.
   * A hot path is only as fast as the slowest call still in it. */
  var VT = RD && RD.vtable;
  var RHO = VT ? VT.rho_from_h : (W && W.rho_from_h);

  /* ---- SOURCED PUMP DATA, D3 §1a-v (matched 4-loop Westinghouse RCP) ----
   * 100,400 gpm · 289 ft developed head · 1185 rpm · 7000 hp · casing water 80 ft3.
   * Inertia for the fleet 45,000-123,000 lbm*ft2, with GINNA at 80,000 lbm*ft2 — which is the
   * number that makes coastdown derivable instead of fitted (D2 §0.2). */
  var REF = {
    inertia_kgm2: 80000 * 0.0421401,      // [sourced] Ginna 80,000 lbm*ft2 = 3371 kg*m2
    rpm: 1185,                            // [sourced]
    scale: 300 / 852.75                   // [derived] SLS-100 / reference thermal power
  };
  /* Pump rotational inertia scales with the machine, not with power directly; the same power
   * ratio Layer 1 uses for the casing water is applied, and it is DECLARED as scaling rather
   * than sourcing — the reference pump is a 4-loop machine and SLS-100's is not built. */
  var PUMP = {
    inertia: REF.inertia_kgm2 * REF.scale,        // kg*m2, [derived] by power scaling
    w_rated: REF.rpm * 2 * Math.PI / 60,          // rad/s, [sourced] 1185 rpm
    mdot_rated: 1630,                             // kg/s, [derived] from the energy balance
    dP_rated: 0.58                                // MPa, [derived] loop dP at rated (D3 §1a-ii: 275 ft)
  };
  /* [open] the induction motor's accelerating torque as a multiple of the rated hydraulic
   * torque (#507 wave 9) — the 1.5-2.5x class; no motor curve is in the corpus. With the
   * sourced inertia this gives a measured spin-up in the real RCP start class (seconds,
   * reported by the gate rather than asserted here). */
  var MOTOR_START_TORQUE = 1.5;
  /* [open] the induction motor's BREAKDOWN torque, same class family (#510 H-7) — the peak
   * of the torque curve near synchronous speed, 2.0-2.5x rated for the machine class; taken
   * at the bottom of the band. The start class alone stalled the rotor at 93 % in COLD
   * water: hydraulic torque runs as r^2 x densityRatio (1.306 at the Mode 4 point), so the
   * 1.5x flat curve found its equilibrium sub-rated and the "holds rated thereafter" the
   * comment declared was never reachable. The torque RISES toward breakdown as the rotor
   * approaches synchronous speed — the induction curve's own shape — so a cold start now
   * pulls in and the clamp holds rated, at bounded (not infinite) torque.
   * #860 (2026-12-21): the 93 % stall was the hard-coded 700 kg/m3 squaring density in the
   * torque. On the node density the cold hydraulic torque is ~1.27x rated (121 degC) and the
   * flat 1.5x curve alone reaches rated in 15.9 s (MEASURED; 14.3 s with this rise). The rise
   * is kept as the curve's shape; it is no longer what prevents a stall. */
  var MOTOR_BREAKDOWN_TORQUE = 2.0;

  /* ---- ROTOR MECHANICAL LOSSES (owner, 2026-11-12: "add a proper meltdown ability to the physics") ----
   * The coastdown below was HYDRAULIC ONLY: I*dw/dt = -T_hyd, and T_hyd goes as w^2 * density. Two
   * consequences, one a property of the form and one MEASURED:
   *   - in water w(t) = w0/(1 + t/tau): the rotor NEVER reaches rest;
   *   - in steam the hydraulic load all but vanishes. MEASURED 2026-11-12, full stack, the TMI-2
   *     sequence with the pumps secured at 50 plant-min into a fully voided loop: w 124 -> 107
   *     rad/s over the next FORTY minutes, the "stopped" pump still moving 33-60 kg/s of steam
   *     round the loop, the steam generator cooling it, and the cladding at 605 degF for six
   *     hours. A tripped pump that never stops is why core damage was unreachable on that path.
   * A real machine has bearing, seal and windage losses that do not scale with the fluid. They
   * are carried as ONE constant torque, a fraction of the rated hydraulic torque.
   * [open] 0.02 -- no document in the corpus gives an RCP friction torque or a time-to-rest; this
   * is a small-machine-loss class figure, not a sourced one. WHAT IT MOVES, MEASURED (critic
   * round 2, full stack from hot full power, friction 0 against 0.02; this comment first said
   * "2 % at t=0 and less after", which had the direction backwards -- the loss is constant while
   * the hydraulic torque falls with speed squared, so the gap GROWS): loop flow -0.11 % at 1 s,
   * -0.68 % at 5 s, -1.7 % at 10 s, -3.7 % at 20 s, -6.5 % at 30 s, -18 % at 60 s, -30 % at 90 s.
   * So the window a low-flow trip sees moves under 1 %, and the 20-90 s hand-over to natural
   * circulation moves 4-30 %: that part of the coastdown is no longer "derived from sourced
   * inertia" alone. The END changes in kind -- rest in a finite time (MEASURED 132 s in water,
   * 656 s in steam) instead of never. */
  var ROTOR_FRICTION = { kind: '[open]', frac_of_rated_torque: 0.02 };

  /* ---- THE SIPHON BREAKS WHEN THE TOP OF THE LOOP IS STEAM (same ruling) ----
   * `buoyancy()` is the thermal-centre head of a LIQUID-CONTINUOUS loop: a cold dense column
   * falling on one side lifts a hot light one on the other. The homogeneous model applies the
   * same formula to a loop full of steam, where it drives a single-phase GAS circulation through
   * the steam generator that carries the decay heat away. The source is explicit that the real
   * plant does not do that -- NUREG/CR-1250 Vol. II Pt 2 section II.A, verbatim (quoted in
   * Manuals/08 section 4.0): *"As soon as all the pumps were stopped, circulation of coolant
   * decreased drastically, because natural circulation was blocked by steam."*
   * So the buoyancy head is multiplied by a factor that is EXACTLY 1 while the loop's high point
   * (the steam generator primary node, z = 8.0 m) is liquid or bubbly and falls to 0 as it
   * voids. Exactly neutral in every single-phase state, by construction.
   * [open] the two void fractions. No corpus document gives the inventory at which two-phase
   * natural circulation gives way; the homogeneous model also spreads void evenly round the
   * loop, where a real loop collects steam at the top first, so the band is a property of THIS
   * model and not a real-plant figure. Swept and published in Blueprint/PWR2_VALIDATION.md section 135.4.
   * IT IS SELF-CORRECTING WHERE THERE IS WATER TO CORRECT IT: with the flow stopped the steam
   * generator goes on condensing, its node's void falls, and the head comes back. A loop with
   * no water left in it has nothing to condense into a column, and stays blocked. */
  var SIPHON = { kind: '[open]', void_lo: 0.35, void_hi: 0.65, rho_gate: 560 };
  /* ...AND WHAT IS LEFT WHEN IT BREAKS IS THE VESSEL'S OWN MANOMETER. The downcomer and the core
   * are two legs of one U inside the vessel: water standing in the downcomer pushes into a core
   * that holds less, whatever the top of the loop is doing. The single thermal-centre term above
   * cannot carry that once it is switched off, and MEASURED without it (2026-11-12, injection
   * restarted at 75 plant-min into a dry core): the cold leg and downcomer filled to void 0.00,
   * the loop flow stayed at 0.1 kg/s, and the core re-dried and climbed to 2,960 degF beside a
   * full downcomer. So the broken share of the head is replaced by
   *     (1 - siphon) * (1 - void_downcomer) * (rho_downcomer - rho_core) * g * H_core
   * -- weighted by the downcomer's LIQUID fraction so that two columns of steam drive nothing
   * (a steam-on-steam density difference circulating through the generator is exactly the
   * artifact the siphon factor removes), and inward only (the loop flow has no reverse).
   * H_core [derived]: the active fuel height pwr2_fuel derives from the sourced lattice, 12.02 ft.
   * Mirrored here because this layer loads before the fuel; `run_pwr2_sources` ties the two. */
  var VESSEL = { kind: '[derived]', H_core_m: 3.664 };
  function siphonFactor(sys, sgNode, rho_sg) {
    if (!(rho_sg < SIPHON.rho_gate) || !W || !W.voidFraction) return 1;   /* liquid: one compare, no property call */
    var a = W.voidFraction(sgNode.h, sys.P);
    var fw = fluidShare(sgNode);                                          /* #956: gas is not liquid */
    if (fw < 1) a = 1 - (1 - a) * fw;
    if (!(a > SIPHON.void_lo)) return 1;
    if (a >= SIPHON.void_hi) return 0;
    var x = (a - SIPHON.void_lo) / (SIPHON.void_hi - SIPHON.void_lo);
    return 1 - x * x * (3 - 2 * x);                                       /* smoothstep, C1 at both ends */
  }

  /* Loop inertia SUM(L/A), from Layer 1's sourced flow lengths only. */
  function loopInertia() {
    var sum = 0;
    Object.keys(GEO.LOOP).forEach(function (id) {
      var L = GEO.LOOP[id].L, V = null;
      GEO.NODES.forEach(function (n) { if (n.id === id) V = n.V; });
      if (V) sum += L / (V / L);        // L / A, with A = V/L
    });
    return sum;
  }

  function createPlant(opts) {
    opts = opts || {};
    var sys = LOOP.createLoop(opts);
    sys.LA = loopInertia();                                   // 1/m
    sys.omega = opts.omega === undefined ? PUMP.w_rated : opts.omega;
    sys.pumpTripped = !!opts.pumpTripped;
    sys.mdot_loop = opts.mdot === undefined ? PUMP.mdot_rated : opts.mdot;
    sys.mdot_tap = sys.mdot_loop;                             // see stepTapFlow
    sys.h_tap_credit = 0;
    /* Friction coefficient CALIBRATED ONCE at the rated point so that the sourced pump head and
     * the derived rated flow are consistent: dP_fric(mdot_rated) == dP_rated. This is not a
     * fitted constant in the [tune] sense — it is the algebraic consequence of two numbers that
     * are themselves derived, and it moves whenever either of them does. */
    sys.Kf = PUMP.dP_rated / (PUMP.mdot_rated * PUMP.mdot_rated);
    return sys;
  }

  /* THE DESIGN POINT, one copy (#509 item 3). tavg/P are the plant's design condition
   * (580 degF / 2235 psia); dt_c is the full-power loop split, [derived] — pwr2_engine's
   * TREF/DT0_C/P0 consume THIS object, so the pair cannot drift into two copies (the
   * PROTECTION_DT trap class).
   *
   * ⚠ dt_c IS THE PLANT'S OWN SETTLED SPLIT AND IT IS RE-DERIVED WHENEVER THE PLANT MOVES.
   * It used to read 31.1 degC, annotated "the full-power loop split (606 - 550 degF =
   * 56 degF)" — a claim with three things wrong with it, all measured at #650:
   *
   *   1. 606/550 degF IS SOURCED TO NOTHING. `node tools/find_source.js '606'` returns six
   *      hits across all three lanes and not one is a temperature (two RHR throttle valves,
   *      decay-heat coefficient digits, an elevation). Ginna, this plant's anchor, is not it
   *      either: UFSAR ch15 Table 15.0-1 (ML20339A101) puts its rated legs at 601.0/528.3
   *      degF low-Tavg and 611.8/540.2 degF high-Tavg — a rated split of 72.7 / 71.6 degF,
   *      not 56. (Both columns reproduce their own stated vessel average to 0.05 degF, which
   *      is how the OCR'd table's label offset was resolved.)
   *   2. IT DID NOT EVEN REPRODUCE ITS OWN CONSTANT. tavg_c +- 31.1/2 is 608.1/552.1 degF.
   *      The endpoints in the comment described neither the constant nor the plant.
   *   3. IT CONTRADICTED THE FLOW IT SHARES A DESIGN POINT WITH. `PUMP.mdot_rated` = 1630
   *      kg/s is [derived] from the energy balance at "300 MWt, 321/288 degC" (D1 §1) — a
   *      33 degC / 59.4 degF split. Carrying 300 MWt at 1630 kg/s through tavg_c/P_mpa needs
   *      dh = 184.05 kJ/kg, i.e. dt = 32.993 degC (59.39 degF). At 31.1 the construction
   *      carried only 282.5 MWt: the design point was 5.75 % short of its own nameplate.
   *
   * Provenance of the 31.1: typed 2026-08-19 (15dfb48d) as a one-off measurement of the
   * plant as it then stood, and made a CONSTRUCTION input two days later by #502's
   * `designHmap`. That closed a loop on a stale number, and #573/#574/#583/#586/#647 have
   * moved the plant underneath it since. Measured on this tree, it left the settled plant at
   * (Thot-Tcold)/dt_c = **1.0500** — every OTdT and OPdT comparison normalises against
   * dt_c, so the plant stood 5.0 % inside both trip bands with nothing wrong with it.
   *
   * WHY THE SETTLED SPLIT AND NOT THE 32.993 DESIGN INTENT. Both consumers want the settled
   * value and the source agrees:
   *   - the trips: WTSM 12.2 (ML11223A301) and NUREG-1431 Rev 4 (ML12100A222) both define
   *     the normalizer as "ΔT0 = indicated ΔT at rated thermal power" — what the plant
   *     READS at rated, not what its design point computes. That is why K1 is a "manually
   *     adjusted preset bias" on the real machine.
   *   - `designHmap`: its whole job since #502 is to open the IC ALREADY SETTLED.
   * The 0.86 % between 32.993 and this value is two real terms, both measured: the core
   * carries 99.56 % of 300 MWt because the RCPs make up the rest (1.38 MWt at the rcp node),
   * and the settled flow runs 1637.7 kg/s against `mdot_rated` 1630 (+0.48 %).
   *
   * IT IS A FIXED POINT, converged by measurement (dt_c feeds `designHmap` AND `rhoRated`,
   * so a candidate has to be booted and ridden): 32.7100 in gives 32.7101 settled, frac
   * 1.00000. **If you move the plant's heat balance, flow or Layer 0 properties, this
   * number is stale — re-derive it.** `run_pwr2_protection`'s RATED-POINT IDENTITY check is
   * what tells you: it asserts the settled hot-full-power plant reads delta_t_frac within
   * 0.5 % of 1.000, which is the check whose absence let a 5 % offset ship. */
  var DESIGN = { tavg_c: 304.5, dt_c: 32.71, P_mpa: 15.41 };

  /* Pump head, affinity-scaled from the rated point. H ~ w^2 at fixed flow coefficient. */
  /* THE RATED PUMP-SUCTION DENSITY, resolved once from the design condition rather than
   * typed. It is the denominator of the density ratio below, so it must be the density of
   * the fluid the pump actually works on at the design point — and `loopDensity` reads the
   * RCP NODE, which sits in the COLD leg. Pinning this at the loop-AVERAGE design state
   * (304.5 degC) put a standing ~1.05 factor into the equilibrium (rho(Tcold)/rho(Tavg)),
   * so rated speed at the design point delivered 105 % of mdot_rated BY CONSTRUCTION and
   * the board read RCP FLOW 105 on a healthy plant (#509 item 3, measured 1714.2 kg/s /
   * 105.16 %). The reference is the design COLD-LEG state, tavg - dt/2 = 288.95 degC
   * (552 degF): at the design point the ratio is ~1 and the equilibrium is mdot_rated.
   * Genuinely cold water still reads above 100 — denser suction moves more mass, honestly. */
  var _rhoRated = null;
  function rhoRated() {
    if (_rhoRated === null) {
      _rhoRated = RHO(W.h_l(DESIGN.tavg_c - DESIGN.dt_c / 2, DESIGN.P_mpa), DESIGN.P_mpa);
    }
    return _rhoRated;
  }

  /* densityRatio(sys) — the fluid the PUMP is actually working on, against the design fluid.
   *
   * ⚠ THIS TERM WAS MISSING AND THE PUMP KEPT RATED FLOW THROUGH STEAM. `pumpHead` returned
   * `dP_rated * r*r` — a pressure rise that depends only on shaft speed. A centrifugal pump does
   * not develop pressure, it develops HEAD: dP = rho*g*H, so the pressure rise scales with the
   * density of what is in the impeller. Friction runs the other way — for a given MASS flow,
   * dP_f goes as 1/rho, because the same kg/s of a lighter fluid moves far faster.
   *
   * MEASURED before this term existed, 0.0005 m2 (5 cm2) break at full power, no ECCS:
   * `mdot_loop` sat at **1630 kg/s for the whole 840 s blowdown** — unchanged to four figures
   * with the core at quality 1.0, superheated to 470 degC (878 degF), and 2.4 % of the plant's
   * inventory left. The plant was circulating rated mass flow of STEAM. Consequences: forced
   * convection never ends, so clad heat-up is 1 degC and core damage is unreachable; and natural
   * circulation, a Tier A behaviour, can never be observed because forced flow never stops.
   *
   * Same class as the two defects fixed alongside it (D4 §35): a term that silently assumes
   * single-phase liquid and has no way to notice the fluid changed.
   *
   * NO NEW CONSTANT, AND EXACTLY NEUTRAL AT RATED. Both factors are 1 when the loop is at its
   * design density, so `dP_rated`, `Kf` and their balance are untouched by construction — the
   * same "pin at rated" discipline the owner ruled for the film coefficient (2026-08-17). The
   * equilibrium that falls out is the textbook pump-affinity result: setting dPp = dPf gives
   * **mdot proportional to rho**, i.e. a centrifugal pump at fixed speed moves a roughly constant
   * VOLUME. At 0.2 kg/m3 that is 1630 * 0.2/716 = 0.46 kg/s rather than 1630.
   *
   * THE RCP NODE'S OWN DENSITY, not a loop average: the impeller works on its suction, and a loop
   * whose core has voided while the cold leg is still solid should keep pumping — which it does,
   * correctly, under this form. */
  function loopDensity(sys) {
    for (var i = 0; i < sys.nodes.length; i++) {
      if (sys.nodes[i].id === 'rcp') return RHO(sys.nodes[i].h, sys.P);
    }
    return rhoRated();                       /* no rcp node: a Layer 2 fixture, stay neutral */
  }
  function densityRatio(sys) {
    var d = loopDensity(sys) / rhoRated();
    return d > 0 ? d : 1e-9;                 /* never zero: it divides the friction term */
  }

  function pumpHead(sys) {
    if (sys.omega <= 0) return 0;
    var r = sys.omega / PUMP.w_rated;
    return PUMP.dP_rated * r * r * densityRatio(sys);
  }

  /* pumpPower_kW(sys) — the pump's hydraulic power, dP x VOLUMETRIC flow, and the ONE place it is
   * computed (#860; audit #833 F-B3). The volumetric flow is the mass flow over the density of the
   * fluid in the impeller — the same RCP-node density `densityRatio` reads — not over a constant.
   * ⚠ IT DIVIDED BY A HARD-CODED 700 kg/m3, in five places here and one in pwr2_rhr, beside the
   * live density ratio in `pumpHead`. With dP going as rho and mass flow as rho (constant volume at
   * fixed speed), power went as rho^2 instead of rho: MEASURED engine-direct, cold_shutdown after an
   * RCP start (125 degF, 988 kg/m3) 2,351 kW as coded against 1,666 kW with the node density, +41 %;
   * hot full power (749 kg/m3) 1,357 against 1,268, +7 %.
   * SOURCED, the density dependence: USNRC HRTD WTSM Table 3.2-9 (ML11223A213, "Reactor Coolant
   * Pump Motor Design Parameters"): "Power (cold RCS) 5,997 kW / Power (hot RCS) 4,540 kW" — 1.321,
   * against a cold/hot density ratio of ~1.33: power proportional to rho, the affinity law. The
   * rho^2 form gave 1.75. Magnitude, scaled to this 300 MWt plant: WTSM 4,540 kW per pump x
   * 300/852.75 = 1,597 kW; Ginna UFSAR 15.3.2.4.1 (ML20339A101) "Nominal reactor coolant pump
   * heating (3 MWt/pump)" at 1817 MWt, two pumps = 991 kW. The hydraulic 1,268 kW sits inside. */
  function pumpFluidRho(sys) { return rhoRated() * densityRatio(sys); }
  function pumpPower_kW(sys) {
    return pumpHead(sys) * 1e6 * (sys.mdot_loop / pumpFluidRho(sys)) / 1000;
  }

  /* Buoyancy: thermal centres set the natural-circulation driving head. Computed from Layer 1's
   * elevations and the CURRENT densities, so natural circulation is EMERGENT rather than a
   * fitted scale factor — which is the other half of what the momentum ruling bought. */
  /* Elevations resolved once — the inner scan made this O(N^2) for two lookups. */
  var Z = null;
  function elevations() {
    if (Z) return Z;
    Z = {}; GEO.NODES.forEach(function (x) { Z[x.id] = x.z; }); return Z;
  }
  /* fluidShare(node) -> the share of a node's volume its coolant holds (#956). pwr2_core gives a
   * non-condensable gas room inside the node (`V` = `V0` - gas volume) and keeps the coolant's own
   * enthalpy for what is left — and with `vapourFirst` that coolant is LIQUID-RICHER than before,
   * because the gas took its steam. A column's weight and a high point's void are properties of
   * the WHOLE volume: hydrogen at loop pressure weighs ~3 kg/m3 against steam's ~36, so it is
   * counted as empty (DECLARED: its mass is dropped from the column). Exactly 1 with no gas
   * (V0 undefined or V === V0), so every gas-free state is bit-identical.
   * MEASURED 2026-12-18 (Three Mile Island start, STOP at 13 min, seed 42): 6.3 m3 of hydrogen in
   * the 7.34 m3 generator node left 1.04 m3 of coolant at void 0.50; read alone, the siphon factor
   * called the top of the loop bubbly (0.4-0.7) and drove 90-139 kg/s round a loop whose
   * generator tubes were 93 % gas and steam. GEND-061 §4.3.2 names the upper OTSG among "the
   * large regions of the RCS that held hydrogen during the accident"; Rogovin (NUREG/CR-1250
   * Vol. II Pt 2, p. 27): "Natural circulation was blocked by steam". */
  function fluidShare(n) {
    return n.V0 > 0 && n.V < n.V0 ? n.V / n.V0 : 1;
  }
  function buoyancy(sys) {
    var g = 9.80665, dP = 0, z = elevations();
    var zc = null, zh = null, rc = null, rh = null, sgN = null, dcN = null;
    for (var i = 0; i < sys.nodes.length; i++) {
      var n = sys.nodes[i];
      if (n.id === 'core') { zc = z.core; rc = RHO(n.h, sys.P) * fluidShare(n); }
      else if (n.id === 'sg_primary') { zh = z.sg_primary; rh = RHO(n.h, sys.P) * fluidShare(n); sgN = n; }
      else if (n.id === 'downcomer') dcN = n;
    }
    if (zc === null || zh === null) return 0;
    /* SIGN: the DESCENDING leg is the dense one. Fluid heated in the core rises to the SG,
     * is cooled, and falls back — so the driving head is (rho_cold - rho_hot)*g*dz with the
     * SG (the sink, and the high point) supplying the cold column. Written the other way round
     * first, and natural circulation settled at exactly 0.0 kg/s in every case: the buoyancy
     * term was fighting the flow instead of driving it. A sign error here does not blow up,
     * it quietly produces a plant with no natural circulation at all. */
    dP = (rh - rc) * g * (zh - zc);                 // Pa
    sys.siphon = siphonFactor(sys, sgN, rh);        // 1 liquid-continuous ... 0 steam at the loop's high point
    dP *= sys.siphon;
    var dPman = 0;
    if (sys.siphon < 1 && dcN) {                    // the vessel manometer carries the broken share
      var rd = RHO(dcN.h, sys.P) * fluidShare(dcN);
      if (rd > rc) {
        var wetDc = (1 - W.voidFraction(dcN.h, sys.P)) * fluidShare(dcN);
        if (wetDc > 0) dPman = (1 - sys.siphon) * wetDc * (rd - rc) * g * VESSEL.H_core_m;
      }
    }
    sys._headSplit = { loop_MPa: dP / 1e6, manometer_MPa: dPman / 1e6 };   /* read by stepPlant (#956) */
    return (dP + dPman) / 1e6;                      // MPa
  }

  /* ---- COLD LEG WATER DRAINS INTO THE DOWNCOMER (#946, 2026-12-23) ----
   * The ring carries one flow: with the loop stalled nothing took the water lying in the cold leg
   * down to a downcomer full of steam, though it stands above it. Injected water waited at the break
   * and left through it. The steam rises and the water falls, volume for volume; that exchange moves
   * no net mass, so it enters as equal and opposite HEATS on the two nodes, and the mass follows
   * through the ring's own junctions (including #929's implicit ring solve, which reads heats).
   *
   *     Q = A * alpha * (rho_g rho_f / rho_m) * V_gj * (h_g - h_l),   V_gj = 1.41 [g sigma (rho_f - rho_g) / rho_f^2]^(1/4)
   *
   * [sourced] V_gj: Saha and Zuber (1974), and Sun et al. (1981) "for saturated region", both in Cai,
   * Mudawar et al., Int. J. Heat Mass Transfer 171 (2021) 121060, Table 3. The taper above void 0.65,
   * (1 - alpha)/0.335, is GE-Ramp (1970), same table. sigma: IAPWS R1-76(2014), 235.8 mN/m
   * tau^1.256 (1 - 0.625 tau). rho_g rho_f/rho_m turns the drift into the enthalpy moved by an
   * equal-volume exchange (a two-phase node's dh = h_fg rho_g rho_f/rho_m^2 dalpha).
   * DECLARED: a relation fitted in upright tubes, used on the downcomer annulus (its volume over its
   * height); the steam share is read in the downcomer and the taper's water share in the cold leg,
   * which supplies it; rho_m is the denser of the two, so neither node gives up more than an equal
   * volume; the nozzle's own countercurrent limit is not modelled. The distribution parameter is 1:
   * the net flow is the ring's. Zero, to the bit, while the downcomer holds no steam. */
  var DRAIN = { kind: '[sourced]', v_coef: 1.41, taper_void: 0.65, taper_span: 0.335,
                A_m2: null };                       /* resolved once from Layer 1, below */
  function surfaceTension(T_c) {                    /* N/m, IAPWS R1-76(2014) */
    var tau = 1 - (T_c + 273.15) / 647.096;
    return tau > 0 ? 0.2358 * Math.pow(tau, 1.256) * (1 - 0.625 * tau) : 0;
  }
  function drainArea() {
    if (DRAIN.A_m2 === null) {
      var V = 0;
      GEO.NODES.forEach(function (n) { if (n.id === 'downcomer') V = n.V; });
      DRAIN.A_m2 = V / (GEO.LOOP.core.L + 0.34);    /* the annulus height Layer 1 cuts the barrel to */
    }
    return DRAIN.A_m2;
  }
  /* drainDuty(sys) -> kW carried UP, from the downcomer to the cold leg. */
  function drainDuty(sys) {
    var dc = null, cl = null, P = sys.P;
    for (var i = 0; i < sys.nodes.length; i++) {
      if (sys.nodes[i].id === 'downcomer') dc = sys.nodes[i];
      else if (sys.nodes[i].id === 'cold_leg') cl = sys.nodes[i];
    }
    if (!dc || !cl) return 0;
    var hf = W.h_f(P);
    if (!(dc.h > hf)) return 0;
    var hg = W.h_g(P), wet = 1 - W.voidFraction(cl.h, P);
    if (!(wet > 0)) return 0;
    var T = W.T_sat(P), rf = W.rho_l_sat(T), rg = W.rho_v_sat(P);
    var v = DRAIN.v_coef * Math.pow(9.80665 * surfaceTension(T) * (rf - rg) / (rf * rf), 0.25);
    var jg = v * W.voidFraction(dc.h, P) * Math.min(1, wet / DRAIN.taper_span);
    var rm = Math.max(RHO(dc.h, P), RHO(cl.h, P));
    return jg * drainArea() * rg * rf / rm * (Math.max(hg, dc.h) - Math.min(hf, cl.h));
  }

  /* ---- THE WATER THAT PASSES THE FLOW METER ----
   * The meter's taps stand on the "intermediate leg piping elbow" (WTSM 3.2, ML11223A213), between
   * steam generator and pump. The cooldown (residual heat removal) system takes its water from the
   * hot leg and returns it to the cold leg, so that water does not pass them. The one-flow ring
   * cannot show this: pwr2_engine holds all of `mdot_loop` at the cooldown pump's flow. So the flow
   * past the taps is a second momentum state, `mdot_tap`: the SAME equation as `mdot_loop`, from the
   * same heads, without that hold. Only the meter reads it; it feeds nothing back.
   * [sourced] a Westinghouse report for Ginna (ML17262A378, 1.3.2.3) supports that the generator
   * side is not stirred without a reactor coolant pump. [inference] "no flow there": the report does not
   * say so of the meter. What is left here is the loop's own natural circulation.
   *
   * THE CREDIT. pwr2_rhr lays its cooling over ALL nodes by volume (declared there), also on those
   * between core and generator. That makes the generator look colder than the core and drives a flow
   * no real plant has: MEASURED 2026-12-27, the meter settled at 0.5 % of rated in cold shutdown and at
   * 0.7 % at 250 degF (121 degC); with the credit, 0.0 to 0.1 %. `h_tap_credit`
   * (kJ/kg) is that cooling carried along with the water, and is given back to the generator's water
   * before its weight is taken. Cooling by the generator itself is not touched: a loop that really
   * circulates still reads. The caller passes the cooling only while its hold makes the flow.
   * MEASURED, cooldown running without cooling, natural circulation at 0.52 % decay heat: 2.2 % of
   * rated, against 2.5 % with the cooldown system stopped. The gap is the hold's mixing.
   * EXACTLY `mdot_loop`, to the bit, in a plant whose cooldown system has not run. */
  var TAP_PATH = { upper_plenum: 1, hot_leg: 1, sg_primary: 1 };      /* core outlet to generator */
  function stepTapFlow(sys, dt, dPp, dPb, heats) {
    var Q = 0, M = 0, sgN = null, head = dPb, z = elevations();
    if (heats || sys.h_tap_credit > 0) {
      sys.nodes.forEach(function (n) {
        if (!TAP_PATH[n.id]) return;
        M += RHO(n.h, sys.P) * n.V;
        if (heats && heats[n.id] < 0) Q -= heats[n.id];
        if (n.id === 'sg_primary') sgN = n;
      });
      var x = (sys.h_tap_credit + dt * Q / M) / (1 + dt * sys.mdot_loop / M);
      sys.h_tap_credit = x > 1e-6 ? x : 0;
      head += sys.siphon * (RHO(sgN.h + sys.h_tap_credit, sys.P) - RHO(sgN.h, sys.P)) *
              fluidShare(sgN) * 9.80665 * (z.sg_primary - z.core) / 1e6;
    }
    var net = dPp - sys.Kf * sys.mdot_tap * Math.abs(sys.mdot_tap) / densityRatio(sys) + head;
    sys.mdot_tap = sys.mdot_tap + dt * net * 1e6 / sys.LA;
    if (sys.mdot_tap < 0) sys.mdot_tap = 0;
  }

  /* stepPlant(sys, dt, drivers)
   *   drivers.cooldownHeats  the cooldown system's share of `heats`, by node (stepTapFlow). OPTIONAL.
   *   drivers.corePower kW into the core node
   *   drivers.sgDuty    kW removed at the SG primary (positive = removed)
   *   drivers.sgTarget_c  degC the SG duty relaxes TOWARD (stepSG's `T_sec`). OPTIONAL. (#588)
   *   drivers.sgG_kW_per_K  the conductance it drove through (stepSG's `UA_kW_per_K`). OPTIONAL.
   *                     BOTH are needed to bound the duty; absent, it is forwarded unlimited.
   *   drivers.exchanges [{node, kW, T_c}] further declared relaxations, forwarded unchanged (#588)
   *   drivers.pumpTrip  true to trip the pump this step
   *
   * PUMP WORK IS A LOCATED SOURCE. It is deposited at the RCP node, not smeared as a fraction
   * of core heat — D3 §2 calls that out specifically, and it matters because the pump is the
   * only heat source in the loop when the reactor is shut down. */
  function stepPlant(sys, dt, drivers) {
    drivers = drivers || {};
    if (drivers.pumpTrip) sys.pumpTripped = true;

    /* BEYOND-MODEL HOLD (#487): the fluid state is frozen by pwr2_core's latch, so the rotor
     * and the momentum integration must freeze with it — a momentum state evolving against a
     * held density field would be motion the plant is not having. Time still flows; the held
     * step() reports itself. */
    if (sys.beyond_model) {
      var rHeld = LOOP.stepLoop(sys, dt, { heats: {}, sources: [], mdot: sys.mdot_loop });
      rHeld.omega = sys.omega;
      rHeld.rpm = sys.omega * 60 / (2 * Math.PI);
      rHeld.pumpHead = 0;
      rHeld.frictionDrop = 0;
      rHeld.buoyancy = 0;
      rHeld.pumpWork_kW = 0;
      return rHeld;
    }

    /* ---- rotor: coastdown derived from inertia, not fitted ---- */
    if (sys.pumpTripped && sys.omega > 0) {
      var hyd = pumpPower_kW(sys) * 1000 / Math.max(sys.omega, 1e-6);                     // N*m
      var fric = ROTOR_FRICTION.frac_of_rated_torque *
                 PUMP.dP_rated * 1e6 * (PUMP.mdot_rated / rhoRated()) / PUMP.w_rated;     // N*m, constant
      sys.omega = Math.max(0, sys.omega - dt * (hyd + fric) / PUMP.inertia);
    }
    /* ---- rotor: START (#507 wave 9) — the motor accelerates the SAME rotor the coastdown
     * decelerates, against the same hydraulic load, with the same sourced inertia. The
     * accelerating torque is MOTOR_START_TORQUE x the rated hydraulic torque — [open] 1.5,
     * the induction-motor accelerating-torque class — RISING to the breakdown class near
     * synchronous speed (#510 H-7: the flat 1.5x curve stalled a COLD start at 93 %, where
     * r^2 x densityRatio met it; the rise is the induction curve's own shape and is what
     * makes "the motor HOLDS rated thereafter" true — the clamp then holds it at bounded
     * torque). No sourced motor curve exists in the corpus; both multiples are [open].
     * WHO may start it, and on which bus, is the caller's law (HR5) — this layer only spins
     * what it is told is untripped. Start permissives a real plant carries (seal injection,
     * oil lift, anti-reverse-rotation) are declared unmodeled. */
    else if (!sys.pumpTripped && sys.omega < PUMP.w_rated) {
      var Trated = PUMP.dP_rated * 1e6 * (PUMP.mdot_rated / rhoRated()) / PUMP.w_rated; // N*m, at the design fluid
      var ThydS = sys.omega > 1e-6
                  ? pumpPower_kW(sys) * 1000 / sys.omega : 0;
      var rSpd = sys.omega / PUMP.w_rated;
      var Tmot = MOTOR_START_TORQUE + (rSpd > 0.9
                   ? (rSpd - 0.9) / 0.1 * (MOTOR_BREAKDOWN_TORQUE - MOTOR_START_TORQUE) : 0);
      sys.omega = Math.min(PUMP.w_rated,
                           sys.omega + dt * (Tmot * Trated - ThydS) / PUMP.inertia);
    }

    /* ---- loop momentum ---- */
    var dPp = pumpHead(sys);
    /* FRICTION IS THE OTHER HALF OF THE DENSITY COUPLING — see `densityRatio`. For a given MASS
     * flow, dP_f goes as 1/rho: the same kg/s of steam moves ~3500x faster than water and pays
     * for it quadratically. Dividing here rather than re-deriving Kf keeps Kf exactly the rated
     * calibration it has always been. */
    var dPf = sys.Kf * sys.mdot_loop * Math.abs(sys.mdot_loop) / densityRatio(sys);
    var dPb = buoyancy(sys);
    var net = dPp - dPf + dPb;                                     // MPa
    /* ---- WHICH SHARE OF THE FLOW CIRCULATES (#956) ----
     * The vessel manometer above is the downcomer pushing water into a core that holds less: it
     * fills the core FROM BELOW. The pump head and the siphon-weighted thermal-centre head drive
     * the coolant ROUND THE LOOP, past the generator, and only that circulation sweeps a froth
     * through the core. In the one-flow ring both move the same `mdot_loop`, so the flow is
     * apportioned by the head that drives it: `circShare` = (pump + loop buoyancy) / (those +
     * manometer), each taken only where it drives forward. EXACTLY 1 whenever the manometer is
     * idle — the siphon intact, or the downcomer no denser than the core — so every liquid-continuous
     * state is bit-identical. With the pumps running on a two-phase loop the manometer can be live
     * but the pump head dwarfs it: MEASURED 0.99970 at 72.5 min on the Three Mile Island start (critic,
     * #956 round 1), inert because that flow sits far above the 3 % froth threshold. pwr2_reactor separates the phases on
     * `flowFrac * circShare` (pwr2_fuel `froth_flow`), and the core's own void (the swell proxy)
     * then decides how much of it stands in steam. DECLARED: a head-share split of one flow is a
     * lumped stand-in for the two paths a real vessel has; no source sizes it. MEASURED
     * 2026-12-18, Three Mile Island start, list route, seed 4660: after the 148 min oxidation
     * burst the manometer drove 55-88 kg/s (3.4-5.4 % of rated) round the ring with the siphon
     * at 0.00-0.08, which `froth_flow` read as the pumps' froth and re-covered a core whose node
     * stood at void 0.65-0.72 — the self-re-cover of #956. */
    var hs = sys._headSplit, circ = (dPp > 0 ? dPp : 0) + (hs && hs.loop_MPa > 0 ? hs.loop_MPa : 0);
    var man = hs && hs.manometer_MPa > 0 ? hs.manometer_MPa : 0;
    sys.circShare = man > 0 ? circ / (circ + man) : 1;
    stepTapFlow(sys, dt, dPp, dPb, drivers.cooldownHeats);         // before mdot_loop moves: same inputs
    /* (L/A) dmdot/dt = dP  ->  dmdot = dt * dP * 1e6 / (L/A) */
    sys.mdot_loop = sys.mdot_loop + dt * net * 1e6 / sys.LA;
    if (sys.mdot_loop < 0) sys.mdot_loop = 0;                      // no reverse flow at this layer

    /* ---- pump work as a LOCATED heat source at the RCP node ---- */
    var pumpKW = pumpPower_kW(sys);                                // kW, hydraulic (#860: dP x volume flow)
    /* CALLER HEATS ARE MERGED, and they were silently DISCARDED until 2026-08-15.
     * Layer 3 documents `drivers.heats` as its interface. Layer 4 built its own map from
     * corePower/sgDuty and never forwarded the caller's -- so a system supplying a distributed
     * duty (RHR spreads its removal across the loop) had it thrown away, and the plant WARMED
     * while the readout said 13,600 kW was being removed.
     *
     * FOURTH caller-option-silently-dropped defect in this engine, after `createLoop(opts)`,
     * `extraMass`, and Layer 5's construction knobs -- and the third found by BUILDING a system
     * that needed the option rather than by auditing the layer that drops it (D1 §32.4).
     * Merged rather than replaced, so corePower/sgDuty and a heats map can coexist: a plant on
     * RHR still has pump heat and may still have a steam generator. */
    var heats = {};
    if (drivers.heats) {
      Object.keys(drivers.heats).forEach(function (id) { heats[id] = drivers.heats[id]; });
    }
    if (drivers.corePower) heats.core = (heats.core || 0) + drivers.corePower;
    /* SIGNED, not Math.abs (#510 batch 1, measured). sgDuty is positive-removes by contract,
     * and a NEGATIVE duty is real physics — a secondary hotter than the primary transfers
     * heat INTO the loop (Mode 4's whole regime, and any cold-primary state). The old
     * Math.abs turned reverse transfer into primary REMOVAL, so both vessels cooled and
     * 2|Q| was destroyed: the untouched shutdown preset lost ~113 kW to it, most of the
     * −6.7 degF/hr Tavg drift that H-2's inventory fix alone could not close. */
    if (drivers.sgDuty) heats.sg_primary = (heats.sg_primary || 0) - drivers.sgDuty;
    heats.rcp = (heats.rcp || 0) + pumpKW;
    var drainKW = drainDuty(sys);                                  /* #946 */
    if (drainKW > 0) {
      heats.downcomer = (heats.downcomer || 0) - drainKW;
      heats.cold_leg = (heats.cold_leg || 0) + drainKW;
    }

    /* ---- THE DECLARED HEAT EXCHANGES (#588) ---------------------------------------------------
     * Layer 2's maximum-principle limiter bounds a relaxation at the temperature it is relaxing
     * TOWARD, and it can only do that for duties whose target temperature it has been told. This
     * is where the steam generator's is said out loud.
     *
     * `drivers.sgTarget_c` is the secondary saturation temperature `stepSG` already returns as
     * `T_sec` — the body `U*wet*area*(Tavg - T_sec)` exchanges with — and `drivers.sgG_kW_per_K`
     * is that `U*wet*area`. WITHOUT BOTH the duty is forwarded exactly as before and is NOT
     * limited: an omitted target must never be guessed, because a guessed one would bound the
     * plant at a temperature no component chose. Every Layer 2/3 fixture in `test/` passes
     * `sgDuty` with neither and is therefore untouched.
     *
     * ⚠ THE DUTY IS COMPUTED FROM Tavg AND BOOKED AT `sg_primary`, WHICH IS A LUMPING, and the
     * limiter is only as good as that lumping is: `addExchange` refuses the term outright when the
     * node is already on the far side of `T_sec`, so what is bounded is never the lumping's own
     * small inconsistency at hot standby — only a genuinely stiff removal.
     *
     * ⚠ THE kW IS THE SAME NUMBER ALREADY IN `heats`, SIGNED THE SAME WAY (into the fluid). It is
     * DESCRIBED here, never added — see Layer 2's `drivers.exchanges` note. Writing it as
     * `-drivers.sgDuty` rather than re-deriving it keeps the two literally one expression apart,
     * so a sign change on the line above cannot leave the limiter bounding the wrong direction.
     *
     * Pump work and core power are NOT exchanges and are deliberately absent: they are GENERATION
     * — there is no body they relax toward, and declaring one would invent a ceiling. */
    var exch = (drivers.exchanges || []).slice();
    if (drivers.sgDuty && drivers.sgTarget_c !== undefined && drivers.sgTarget_c !== null) {
      var sgAt = exch.length;
      exch.push({ node: 'sg_primary', kW: -drivers.sgDuty, T_c: drivers.sgTarget_c,
                  G_kW_per_K: drivers.sgG_kW_per_K });
    }

    var r = LOOP.stepLoop(sys, dt, { heats: heats, sources: drivers.sources, mdot: sys.mdot_loop,
                                     forced: sys.omega / PUMP.w_rated,   /* #858 — the head bypass */
                                     exchanges: exch });
    /* kJ the steam generator booked and the water did not give up (signed like the duty), for the caller to take back */
    r.sgRefused_kJ = sgAt !== undefined && r.refused_kJ ? -(r.refused_kJ[sgAt] || 0) : 0;
    r.omega = sys.omega;
    r.rpm = sys.omega * 60 / (2 * Math.PI);
    r.pumpHead = dPp;
    r.frictionDrop = dPf;
    r.buoyancy = dPb;
    r.pumpWork_kW = pumpKW;
    r.drain_kW = drainKW;
    return r;
  }

  /* mergeSources(a, b, c, ...) -> one `sources` array, concatenated.
   *
   * `pwr2_core.js`'s `step()` sums `mdot` per node with a plain `forEach`, so two entries at the
   * same node already accumulate correctly — CVCS proves it today, returning charging and letdown
   * as two separate `cold_leg` entries. What does NOT exist anywhere is the concatenation itself:
   * a caller combining break + ECCS + CVCS has to write `[a].concat(b, c)` by hand, and every
   * call site that needs it would otherwise re-invent it. One function, so it is written once. */
  function mergeSources() {
    var out = [];
    for (var i = 0; i < arguments.length; i++) {
      if (arguments[i]) out = out.concat(arguments[i]);
    }
    return out;
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.sources = {
    PUMP: PUMP, REF: REF, DESIGN: DESIGN,
    ROTOR_FRICTION: ROTOR_FRICTION, SIPHON: SIPHON, VESSEL: VESSEL, DRAIN: DRAIN, drainDuty: drainDuty,
    createPlant: createPlant, stepPlant: stepPlant,
    loopInertia: loopInertia, pumpHead: pumpHead, buoyancy: buoyancy,
    densityRatio: densityRatio, rhoRated: rhoRated, pumpPower_kW: pumpPower_kW,
    MOTOR: { start_torque: MOTOR_START_TORQUE, breakdown_torque: MOTOR_BREAKDOWN_TORQUE },   /* read-only, for the design-point check */
    mergeSources: mergeSources
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
