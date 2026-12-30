/* pwr2_core.js — Layer 2: node/junction conservation primitives for the PWR2 engine. (#479)
 *
 * GENERIC. This layer knows nothing about SLS-100 — no topology, no components, no plant.
 * It takes a set of rigid nodes and the fluxes between them and advances them one timestep,
 * conserving what must be conserved. The SLS-100 wiring is Layer 3.
 *
 * Reads Layer 0 (water properties) and nothing else. Blueprint/PWR2_DESIGN.md §7.
 *
 * ---------------------------------------------------------------------------------------
 * THE STEP, exactly as ruled (D2 §23.2):
 *
 *   1 GATHER     evaluate every flux from the state at time n. Write nothing.
 *   2 SOLVE P    F(P) = SUM V_i*rho(a_i + v_i*(P-P_n), P) + m_extra(P) - M_total = 0
 *                  a_i = h_i^n + dt*[mdot_in*(h_don - h_i^n) + Q_i] / m_i^n
 *                  v_i = V_i / m_i^n          <- THE SPECIFIC VOLUME. Exact, not a partial.
 *                BRACKETED root-find, warm-started at P_n, CAPPED (default 8 iterations)
 *   3 INTEGRATE  advance h_i, M_total to n+1
 *   4 JUNCTIONS  mdot_out,i = mdot_in,i - (V_i*rho_i^{n+1} - m_i^n)/dt   <- exact difference
 *
 * WHY `m` IS NOT A NODE STATE. A rigid node has one thermal degree of freedom. The reduction
 * comes from the ONE-PRESSURE ruling, which imposes N-1 constraints — not from rigid volumes;
 * §0's original argument for this was circular and §18.4 corrects it. Node mass is DERIVED,
 * `rho(h_i,P)*V_i`, every time it is wanted. That is what makes the closure residual a real
 * assertion instead of a tautology (D5 Layer 1).
 *
 * `d(rho)/dh` AND `d(rho)/dP` ARE NEVER COMPUTED. The saturation kink is real physics,
 * entailed by Clausius-Clapeyron and confirmed against steam tables; the defect was never the
 * kink, it was taking its derivative. A bracketed solve on a monotone F does not need one.
 *
 * WHY BRACKETED AND WHY CAPPED. Moving P at fixed a_i moves h along dh = v*dP, which IS the
 * isentrope, so dF/dP > 0 by thermodynamic stability: F is continuous and strictly monotone,
 * so a bracket always exists and the solve converges however violent the derivative jump is.
 * The CAP is what makes it real-time-safe — a bracketed solve on a monotone function is the
 * one iterative scheme whose worst case is bounded, because when the cap binds the BRACKET
 * WIDTH bounds the error. This is nearly-implicit in character, the row every real-time code
 * occupies. "Non-iterative" is dead.
 *
 * ⚠ THE CAP IS BELOW ITS OWN MOTIVATING MEASUREMENT, AND THAT IS UNRESOLVED (D2 §23.2).
 * §17.5 measured this solve in the adversarial water-solid case at 0/504 failures but a MEAN
 * of 10.4 iterations, against a ruled cap of ~8. Not a correctness failure — the bracket
 * bounds the error — but it means the cap binds more often than not in the regime that
 * justified bracketing. This module therefore REPORTS `capBound` and `bracketWidth` on every
 * step so the residual at cap 8 can be measured rather than argued. Do not raise the cap on
 * feel; the design owes two numbers first.
 *
 * ---------------------------------------------------------------------------------------
 * CONSERVATION — AND THE ONE THAT IS EASY TO GET WRONG.
 *
 * Mass is conserved BY CONSTRUCTION: `M_total` is a single integrated scalar moved only by
 * sources and sinks, and the pressure solve forces the node masses to sum to it. So a mass
 * check on a closed system is a SMOKE TEST, not evidence (D5 §6.2 says so).
 *
 * ENERGY IS THE REAL CHECK, and it must be INTERNAL energy, not enthalpy:
 *
 *     U = SUM m_i*h_i - P*V_total
 *
 * On a rigid closed system U is conserved and H IS NOT — compressing the fluid raises every
 * h_i by v_i*dP, adding exactly V_total*dP of enthalpy, which is flow work and not a gain.
 * A conservation gate written on SUM(m*h) would fail a correct solver and pass a wrong one.
 *
 * UNITS ARE SI. P MPa · h kJ/kg · rho kg/m3 · V m3 · m kg · Q kW · mdot kg/s · t s
 */
(function (root) {
  'use strict';

  var W = root.RD && root.RD.pwr2 && root.RD.pwr2.water;

  /* THE HOT PATH GOES THROUGH THE TABLE WHEN IT IS LOADED. D1 §26 measured this call at
   * 31,500 ns and the whole stack missing its performance stop condition because of it.
   * Resolved ONCE at load, not per call — a branch inside the one function this exercise was
   * about would be self-defeating. The fallback is not a convenience: it lets Layer 2 be run
   * against the DIRECT correlations when something disagrees, so "table or physics?" stays
   * answerable. */
  var VT = root.RD && root.RD.pwr2 && root.RD.pwr2.vtable;
  var RHO = VT ? VT.rho_from_h : W.rho_from_h;
  var TFH = VT ? VT.T_from_h : W.T_from_h;      /* #574 — the wall talks to a TEMPERATURE */

  /* ================================================================ hAtTarget(T, P, heating)
   * THE ENTHALPY-AT-A-GIVEN-TEMPERATURE INVERSION (#588). kJ/kg of the fluid at `T_c` and `P`.
   * The heat-exchange limiter below cannot bound anything without it: it must know WHERE the
   * approach has to stop, and "the wall's temperature" is not a place in an enthalpy state.
   *
   * ⚠ THE INVERSION IS ONE-TO-MANY AT SATURATION, AND THAT IS THE WHOLE DIFFICULTY. Every
   * enthalpy between `h_f(P)` and `h_g(P)` is at the SAME temperature `T_sat(P)`, so `h(T, P)`
   * has no single value there. A limiter needs the LOOSEST CORRECT BOUND in the direction it is
   * limiting — anything tighter would bind on a physically legitimate update and be a retune —
   * and at saturation the two directions genuinely differ:
   *
   *   COOLING toward T_sat(P): a node above `h_g` may condense ALL THE WAY to `h_f` without its
   *     temperature ever crossing the target. The bound is `h_f(P)` — the LIQUID branch.
   *   HEATING toward T_sat(P): a node below `h_f` may boil all the way to `h_g` the same way.
   *     The bound is `h_g(P)` — the VAPOUR branch.
   *
   * So the branch is picked by the target's side of the saturation line, with the EQUALITY going
   * to whichever branch is further away in the direction of travel. `h_l` returns `h_f` at
   * `T_sat` and `h_v` returns `h_g` there, both by construction (see their notes in
   * pwr2_water.js), so the two cases below are exactly `h_f` and `h_g` at the seam and this is
   * continuous in value on each side. Getting the equality the other way round would bound a
   * condensing node at `h_g` and freeze it there with the wall still colder.
   *
   * ⚠ RANGE IS THE CALLEE'S: `h_l` clips T into [0, 358] degC and P into [0, 18] MPa, and `h_v`
   * clips at TV_EXT_MAX. A target outside the library's range therefore yields the library's edge
   * value rather than an extrapolation, which is the conservative direction for a BOUND.
   *
   * ⚠ IT IS COMPUTED ON THE CORRELATIONS WHILE THE NODE'S OWN TEMPERATURE IS READ THROUGH THE
   * TABLE (`TFH`), so `TFH(hAtTarget(T, P), P)` returns T to the TABLE'S interpolation error and
   * not to the last bit. That is stated rather than hidden, and it is why the limiter is a bound
   * and never an equality on a temperature: it binds only past a factor-of-one overshoot, which
   * no sub-percent property seam can manufacture or hide. `run_pwr2_core` measures the round
   * trip on both branches rather than assuming it. */
  function hAtTarget(T_c, P_mpa, heating) {
    var Ts = W.T_sat(P_mpa);
    if (heating ? (T_c < Ts) : (T_c <= Ts)) return W.h_l(T_c, P_mpa);
    return W.h_v(T_c, P_mpa);
  }

  /* cpLocal(h, P, T_c) — kJ/kg-K, the specific heat the exchange limiter divides a conductance by.
   *
   * SINGLE-PHASE IT IS THE LIBRARY'S OWN, read at the node's TEMPERATURE — which the caller
   * already has, because the step computed it to drive the wall. `T_c` is therefore an ARGUMENT,
   * not an inversion, and when it is omitted the fallback reads `TFH` — the table — like every
   * other temperature in this layer.
   *
   * ⚠ IT USED TO INVERT HERE, THROUGH `W.T_from_h`, AND THAT WAS 62 % OF THE ENGINE'S STEP.
   * The original argument was self-consistency: `hAtTarget` inverts on the correlations, so read
   * `cp` on the correlations too. MEASURED, that cost 271.5 us of a 438.4 us step — `W.T_from_h`
   * is 34.201 us against `VT.T_from_h`'s 0.203 us, 168x, and this function took it 10.9 times a
   * step where the step had needed it once. The engine went 107.8 -> 409.6 us/step, 18.2x the
   * engine it replaces against an 8x gate, for a bound that binds ZERO times on a healthy plant.
   * Memoisation was not available: 11.00 of 11.89 calls per step are distinct (h, P) pairs.
   *
   * ⚠ AND THE SELF-CONSISTENCY ARGUMENT POINTED THE OTHER WAY ALL ALONG. The temperature that
   * belongs in `cp` is the one the DUTY was computed at — `stepWall` differences through `TFH`,
   * so `G0*(T_body - T_fluid)` is a vtable temperature difference and `G0/cp` should be read at
   * the vtable's temperature. The two scales disagree by 1.255e-3 K (2.26e-3 degF) at
   * 1250 kJ/kg / 2235 psia (15.41 MPa); it reaches the plant only through `G`, and `G` changes
   * nothing where the limiter does not bind. MEASURED rather than argued, with the rig #588 used:
   * hot_full_power / hot_zero_power / cold_shutdown, 600 s, every numeric and boolean true_state
   * field at 20 s — 11,430 fields, 0 differing.
   *
   * ⚠⚠ AND "0 DIFFERING" IS THE WEAK FORM OF THAT RESULT — THE STRONG ONE IS WHY, AND IT IS THE
   * REASON THIS SWAP IS SAFE AND THE `hAtTarget` ONE WOULD NOT BE. The same rig with `cp`
   * MULTIPLIED BY TEN also moves 0 of 11,430 fields, while a 1-part-in-10,000 nudge to the wall
   * duty moves 3,439. So on a healthy plant `cp` is not merely close, it is NOT CONSUMED: the
   * limiter binds nowhere, `G` is never read, and no value of this function is observable. Which
   * scale it is read on is therefore a question about the ENDGAME only — `run_pwr2_coredamage_stack`
   * is where it is answered, and it stays 11/11 with the chain's milestones unmoved.
   *
   * ⚠ DO NOT EXTEND THIS REASONING TO `hAtTarget`. `cp` sets only the conductance; `h_t` is the
   * BOUND ITSELF and lands in `ghIn`, so moving `h_t` onto the table would move the limited value
   * wherever the limiter does bind — 485 GJ withheld on the ruled casualty. That is a separate
   * change owing its own adjudication, and it is why `h_l`'s 47.1 us/step is still being paid here.
   *
   * ⚠ TWO-PHASE THERE IS NO SPECIFIC HEAT — `dT/dh` is ZERO across the dome, so the literal
   * answer is infinite and `G0/cp` would be 0, i.e. no bound at all exactly where the nodes are
   * smallest. That is the wrong direction to be wrong in. What the limiter needs here is not the
   * thermodynamic cp but the SMALLEST cp either phase presents at the saturation point, because
   * that makes the conductance the LARGEST and the bound the most willing to bind — conservative
   * toward stability, which is the only thing this limiter is for. Stated rather than hidden: a
   * two-phase node is therefore bounded slightly sooner than a strict temperature argument would,
   * and never later.
   *
   * THE SATURATION LINE IS MEMOISED ON P (2026-09-23). The memo is MODULE-WIDE — it spans steps,
   * systems and direct calls — and it is exact because `h_f`, `h_g` and the two-phase minimum are
   * PURE functions of the pressure alone (pwr2_water holds only constant coefficient tables: no
   * warm start, no cache). If Layer 0 ever gains state, this memo stops being exact. Within one
   * `step` every call passes the same `sys.P`, which is why it pays: eleven identical evaluations
   * a step. A NaN pressure never equals the key and simply recomputes. */
  /* EXCHANGE_PRECHECK.forceFull — a GATE's switch, never a player's (2026-09-23). `true` books
   * every recorded exchange on every node, i.e. the full path the pre-check in `step` skips.
   * `run_pwr2_core` steps one fixture both ways and asserts the states are BIT-IDENTICAL, which
   * is the claim "the skip is exact" asserted directly. Default `false`; the shipped plant never
   * sets it. */
  var EXCHANGE_PRECHECK = { forceFull: false };
  var cpMemoP = NaN, cpMemoHf = 0, cpMemoHg = 0, cpMemo2 = NaN;
  function cpLocal(h, P_mpa, T_c) {
    if (P_mpa !== cpMemoP) {
      cpMemoHf = W.h_f(P_mpa); cpMemoHg = W.h_g(P_mpa); cpMemo2 = NaN; cpMemoP = P_mpa;
    }
    var hf = cpMemoHf, hg = cpMemoHg;
    if (h >= hg) return W.cp_v(T_c === undefined ? TFH(h, P_mpa) : T_c, P_mpa);
    if (h <= hf) return W.cp_l(T_c === undefined ? TFH(h, P_mpa) : T_c);
    if (cpMemo2 !== cpMemo2) {
      var Ts = W.T_sat(P_mpa), a = W.cp_l(Ts), b = W.cp_v(Ts, P_mpa);
      cpMemo2 = a < b ? a : b;
    }
    return cpMemo2;
  }

  /* ================================================================ METAL WALLS (#574)
   * *(OWNER, 2026-08-12: "each node should carry the heat capacity of its own metal wall, not
   * just the fluid it contains"; OWNER RULING, 2026-08-28: "All eleven nodes".)*
   *
   * Layer 1 owns the masses and areas, Layer 3 wires them onto the nodes, and THIS layer
   * integrates them — the same division the rest of the stack uses. A node with no `wall` is
   * untouched, so Layer 2's own fixtures stay rigid-and-dry exactly as they were.
   *
   * THE FILM COEFFICIENT is the one number here that is not geometry, and it follows the idiom
   * `pwr2_fuel.filmCoefficient` already established rather than inventing a second one: a RATED
   * value scaled by flowFrac^0.8 (Dittus-Boelter's Reynolds exponent, whose FORM is sourced —
   * Ginna UFSAR ch15 names the correlation) with a natural-convection FLOOR so it cannot go to
   * zero when the pumps stop. That floor is load-bearing: a stopped loop is exactly when stored
   * wall heat matters, and a wall that decouples then would be worse than no wall at all.
   *
   * ⚠ AND ITS UNCERTAINTY IS MOSTLY NOT LOAD-BEARING, which is why one open number is tolerable
   * here. Measured on the shipped geometry: for the vessel shell the CONDUCTION resistance of
   * the first lump is ~7x the film resistance, so a 30 % error in `h_rated` moves that wall's
   * time constant ~4 %. It matters for the steam-generator tubes, where the two are comparable —
   * and there the SOURCED overall-U band (3,500-6,000 W/m2K, "set by tube wall + both films",
   * D3 §1a-v) is the cross-check that the level is in the right decade. */
  var WALL_FILM = {
    h_rated_W_m2K:    15000,   /* [open] wall-side forced-convection film at rated flow */
    h_stagnant_W_m2K: 500,     /* [open] natural convection to water — the LIQUID floor */
    dittus_exp:       0.8,     /* [sourced-form] Dittus-Boelter's Reynolds exponent */
    /* ⚠ THE PHASE TERM, AND LEAVING IT OUT WAS A MEASURED DEFECT IN THIS FEATURE'S FIRST CUT.
     * `pwr2_fuel.filmCoefficient` takes BOTH halves — flow AND phase — and this took only the
     * flow half while its own comment claimed to be following that idiom. The consequence is
     * not small: on a 20 cm2 break the core goes 100 % void by 300 s and the steam superheats
     * past the metal, so the walls become a heat sink for it — legitimately, but through a
     * LIQUID film. MEASURED: the metal absorbed **1,100 MJ** by 600 s and held peak clad
     * temperature at 1,698 degF against 1,910 dry, i.e. this feature was quietly rewriting
     * every core-damage sequence through a coefficient that does not exist in steam.
     * 0.5 is `pwr2_fuel.OPEN.vapor_ratio`, [derived] from the Dittus-Boelter property group on
     * in-corpus properties (WCAP-16009-NP-A Table 10-3) — the same number, not a second one. */
    vapor_ratio:      0.5,
    /* ⚠ AND THE FLOOR NEEDS ITS OWN PHASE FACTOR, NOT THAT ONE — the second defect found in this
     * feature, by the same red. `vapor_ratio` is a FORCED-convection ratio: the Dittus-Boelter
     * group at the SAME MASS FLUX. The floor is a FREE-convection coefficient, and free
     * convection scales with the fluid's own conductivity (h ~ k·(Gr·Pr)^n / L), where steam's k
     * is about a tenth of water's at these conditions. Applying 0.5 to it left a stagnant, dry,
     * superheated core coupled to 88 tonnes of metal at 250 W/m2K.
     * MEASURED with that error standing: an unmitigated 20 cm2 break with no emergency cooling
     * NEVER REACHED the 10 CFR 50.46 clad limit — 4,000 s, peak 2,172 degF, plateaued. A real
     * one melts. That is the shape of a model being quietly rewritten by a coefficient, and it
     * is why the core-damage gate going red was worth adjudicating rather than re-baselining. */
    vapor_ratio_free: 0.10
  };
  function wallFilm(flowFrac, voidFrac) {
    var f = flowFrac > 0 ? flowFrac : 0;
    var v = voidFrac > 0 ? (voidFrac > 1 ? 1 : voidFrac) : 0;
    var forced = WALL_FILM.h_rated_W_m2K * Math.pow(f, WALL_FILM.dittus_exp) *
                 ((1 - v) + v * WALL_FILM.vapor_ratio);
    var floor  = WALL_FILM.h_stagnant_W_m2K * ((1 - v) + v * WALL_FILM.vapor_ratio_free);
    return forced > floor ? forced : floor;
  }

  /* buildWall(spec, T0) — the lump chain, precomputed once at construction.
   *   spec: { M_kg, cp, k, A_m2, t_m, lumps }   (Layer 3 assembles this from Layer 1)
   * EQUAL-MASS LUMPS in series, innermost first. Lump 0 sees the fluid; the outermost is
   * ADIABATIC — no heat leaves the plant through the vessel wall, which is a declared
   * simplification (real insulation is very good but not perfect) and the conservative one for
   * a cooldown, since it keeps the stored heat inside where the operator has to remove it. */
  function buildWall(spec, T0) {
    var n = spec.lumps > 0 ? spec.lumps : 1;
    var C = spec.M_kg * spec.cp / n;                       /* kJ/K per lump */
    /* conduction between lump centres: k*A / (t/n), W/K -> kW/K */
    var Gc = n > 1 ? spec.k * spec.A_m2 / (spec.t_m / n) / 1000 : 0;
    /* film path: fluid -> lump 0 CENTRE, so it carries half a lump of metal conduction in
     * series with the film. Omitting that half-lump is what makes a thick wall respond like a
     * thin one, and the vessel is where this model's biggest capacity sits. */
    var R_half = n > 0 ? (spec.t_m / n / 2) / (spec.k * spec.A_m2) : 0;   /* K/W */
    var T = [];
    for (var i = 0; i < n; i++) T.push(T0);
    return { n: n, C: C, Gc: Gc, A_m2: spec.A_m2, R_half_KW: R_half * 1000,   /* K/kW */
             M_kg: spec.M_kg, cp: spec.cp, k: spec.k, t_m: spec.t_m, T: T };
  }

  /* stepWall(w, T_fluid, flowFrac, dt) -> kW INTO THE FLUID. Explicit, once per plant step.
   *
   * ⚠ ONCE PER STEP, OUTSIDE THE PRESSURE SOLVE. `F(P)` is called ~10 times per step on the hot
   * path D1 §26 already carries a performance stop condition against, and the wall does not
   * depend on the candidate pressure — putting it inside would be paid ten times for nothing. */
  /* wallG0(w, flowFrac, voidFrac) -> kW/K, fluid <-> lump 0: the film and half a lump of metal in
   * series. FACTORED OUT OF `stepWall` (#588) so the exchange limiter can be handed the SAME
   * conductance the duty was computed from rather than a second copy of the expression — a
   * limiter bounding a term through its own private idea of the conductance is the dark-wire
   * failure in a new place. */
  function wallG0(w, flowFrac, voidFrac) {
    var hA = wallFilm(flowFrac, voidFrac) * w.A_m2 / 1000;   /* kW/K */
    return 1 / (1 / hA + w.R_half_KW);
  }
  function stepWall(w, T_fluid, flowFrac, voidFrac, dt) {
    var i;
    var G0 = wallG0(w, flowFrac, voidFrac);                /* kW/K, fluid <-> lump 0 */
    var Q = G0 * (w.T[0] - T_fluid);                       /* kW, positive = metal heats fluid */
    var dT = new Array(w.n);
    for (i = 0; i < w.n; i++) {
      var net = 0;
      if (i === 0) net -= Q;
      if (i > 0) net += w.Gc * (w.T[i - 1] - w.T[i]);
      if (i < w.n - 1) net += w.Gc * (w.T[i + 1] - w.T[i]);
      dT[i] = net * dt / w.C;
    }
    for (i = 0; i < w.n; i++) w.T[i] += dT[i];
    return Q;
  }

  /* createSystem(spec) — spec.nodes: [{id, V, h}]  (V m3, h kJ/kg initial)
   *                      spec.P: initial pressure MPa
   *                      spec.extraMass: optional f(P) -> kg, a compressible volume outside
   *                        the rigid nodes. Layer 5 plugs the pressurizer in here; at Layer 2
   *                        it is absent and the system is rigid.
   *                      spec.iterCap: default 8 (the ruled value) */
  function createSystem(spec) {
    var nodes = spec.nodes.map(function (n) {
      var node = { id: n.id, V: n.V, h: n.h };
      /* #574 — THE WALL IS CONSTRUCTED AT ITS FLUID'S TEMPERATURE (#502's settled construction).
       * A wall seeded anywhere else makes every initial condition ring for minutes, which is the
       * defect wearing a transient's face. Absent `wall`, the node is rigid and dry as before. */
      if (n.wall) node.wall = buildWall(n.wall, TFH(n.h, spec.P));
      return node;
    });
    var V_total = nodes.reduce(function (a, n) { return a + n.V; }, 0);
    var sys = {
      nodes: nodes,
      V_total: V_total,
      P: spec.P,
      extraMass: spec.extraMass || null,
      iterCap: spec.iterCap === undefined ? 8 : spec.iterCap,
      simTime: 0,
      M_total: 0
    };
    sys.M_total = totalMass(sys, sys.P, nodes.map(function (n) { return n.h; }));
    return sys;
  }

  function totalMass(sys, P, hs) {
    var m = 0;
    for (var i = 0; i < sys.nodes.length; i++) m += sys.nodes[i].V * RHO(hs[i], P);
    if (sys.extraMass) m += sys.extraMass(P);
    return m;
  }

  /* Internal energy. THE conservation quantity for a rigid system — see the header. */
  function internalEnergy(sys) {
    var H = 0;
    for (var i = 0; i < sys.nodes.length; i++) {
      H += sys.nodes[i].V * RHO(sys.nodes[i].h, sys.P) * sys.nodes[i].h;
    }
    /* #574 — THE WALL'S STORED ENERGY IS PART OF THE SYSTEM'S. Without this line the layer's
     * own 3e-4 relative conservation budget silently absorbs every joule the metal takes up or
     * gives back, and a budget that absorbs the thing being added has stopped measuring. */
    for (i = 0; i < sys.nodes.length; i++) {
      var w = sys.nodes[i].wall;
      if (!w) continue;
      for (var j = 0; j < w.n; j++) H += w.C * w.T[j];
    }
    return H - sys.P * 1000 * sys.V_total;      // MPa*m3 -> kJ
  }

  /* ---- A LUMPED NON-CONDENSABLE GAS (hydrogen, 2026-12-11) ---------------------------------------
   * `sys.gas = { n_kmol, order: [node index, ...], cap_frac }`, set by the caller (Layer 5's engine
   * owns the hydrogen inventory; this layer only gives it room). The gas is an IDEAL GAS at the
   * temperature of the node it sits in, and it TAKES VOLUME: node k keeps V0_k - Vgas_k for water.
   * It fills the listed nodes in order (highest first — gas collects at the high points), each up
   * to `cap_frac` of its volume, and the volume is solved INSIDE the pressure root, Vgas = nRT/P, so
   * it is implicit: an explicit (one-step-old) bubble against a water-solid loop is a gain of
   * K*Vgas/(V*P) ~ 7 per step and diverges.
   *
   * WHY ONE PRESSURE STILL HOLDS. Water at the solved P sharing a region with gas of volume nRT/P
   * is Amagat's law, identical to Dalton's (steam at its partial pressure filling the whole region,
   * gas adding nRT/V) for ideal gases; the solved P is the TOTAL pressure every valve, gauge and
   * break sees. What it gives up: the steam beside the gas sits at Tsat(P_total), not
   * Tsat(P_steam), so an interface temperature reads high (DECLARED). Bulk boiling in the core does
   * happen at the total pressure, so the core side is right.
   *
   * Absent or zero gas, nothing here runs and the step is bit-identical to the rigid system. */
  var R_U = 8.31446;                           /* kJ/(kmol K) */
  function gasAlloc(sys, P, T_K) {
    var g = sys.gas, N = sys.nodes.length, Ve = new Array(N), i;
    for (i = 0; i < N; i++) Ve[i] = sys.nodes[i].V0;
    var n = g && g.n_kmol > 0 ? g.n_kmol : 0, cap = g && g.cap_frac ? g.cap_frac : 0.9;
    for (var j = 0; g && j < g.order.length && n > 0; j++) {
      /* per-host cap (`g.caps[j]`) and gas temperature (`g.T_over[k]`, kelvin) when the caller
       * gives them — the Piston Model's passive region sits at the SECONDARY temperature
       * (NUREG/CR-5855 App. B-2.1); absent, the node's own fluid temperature */
      var k = g.order[j], Vmax = (g.caps && g.caps[j] > 0 ? g.caps[j] : cap) * sys.nodes[k].V0;
      var V = n * R_U * T_K[k] / (1000 * P);
      if (V > Vmax) { n -= Vmax * 1000 * P / (R_U * T_K[k]); V = Vmax; } else n = 0;
      Ve[k] = sys.nodes[k].V0 - V;
    }
    Ve.unplaced_kmol = n;                      /* every host full: reported, not placed */
    return Ve;
  }

  /* gasTakesSteam(Vold, Vnew, h, P) -> the node's enthalpy once its gas room has moved from
   * Vold to Vnew, the room coming out of its STEAM first (`sys.gas.vapourFirst`).
   * Homogeneous displacement (the default) takes the room out of the mixture at its average
   * density, so a gas bubble in a node 18 % liquid pushes that liquid into its neighbours —
   * MEASURED 2026-12-12: on the Three Mile Island start it re-covered a damaged core in 10 min with
   * liquid the generator tubes should not have held. Gas collects in steam spaces (NUREG/CR-5855
   * App. B-2.1: the steam compresses the gas into the passive region), so here a two-phase node
   * gives up vapour first and keeps its liquid; only past its last steam does the room come out of
   * the liquid. Mass- and energy-consistent at saturation: what leaves is ρ_g dV at h_g, then ρ_f
   * at h_f. A single-phase node (subcooled or superheated) keeps the homogeneous rule. */
  function gasTakesSteam(Vold, Vnew, h, P) {
    var hf = W.h_f(P), hg = W.h_g(P);
    if (!(h > hf && h < hg) || !(Vnew > 0)) return h;
    var m = Vold * RHO(h, P), x = (h - hf) / (hg - hf);
    var rg = RHO(hg, P), rf = RHO(hf, P), dV = Vold - Vnew;
    var mv = m * x, ml = m - mv, Vv = mv / rg;
    if (dV <= Vv) mv -= rg * dV; else { mv = 0; ml -= rf * (dV - Vv); }
    if (!(ml + mv > 0)) return h;
    return (ml * hf + mv * hg) / (ml + mv);
  }

  /* ---- THE RING'S FLOWS, SOLVED INSIDE THE STEP (#929, 2026-12-21) -------------------------------
   * The plain step holds the ring's flows at the last step's values: it moves each node's ENTHALPY by them,
   * and learns only afterwards, from the masses the pressure solve left, what flows those masses needed. While
   * a node's mass hardly changes the two agree. When a few kilograms of steam are swept by water they do not:
   * the node takes the water's enthalpy, so it "holds" 7,000 kg on 63 kg of inflow, and since nothing else can
   * give up the rest, the one shared pressure falls until steam elsewhere makes room (25.7 -> 3.5 psia). The
   * flow that would have filled it comes a step late, sweeps the node clean, and the next root is 660 psi up.
   *
   * Below half of rated inventory it is every step that needs it (#970): cold injection water condensing the loop's steam
   * makes the plain step's flows alternate, +600 then -400 kg/s for minutes at any step length, where the solve holds a
   * steady 57. So on a step where Layer 3 asks for it (`ring.solve`), where some node would change its mass by more than
   * RING_TRIGGER, or where the plain solve's last bracket still holds more than RING_GAP_KG, each trial pressure walks the ring once and gives every node its
   * enthalpy AND the flow that enthalpy needs, together:
   *     h = (m0 h0 + heat + exchange + SUM q_in h_in - SUM gave h_gave + V dP) / (m0 + SUM q_in - SUM gave)
   *     m = V rho(h, P),    out = in + boundary - (m - m0)
   * The first line is the node's energy balance. What flows on downstream, or out of a break, leaves at the enthalpy the node
   * ENDS the step with, so it is in neither sum; what a neighbour DREW from it left as water it held (`gave`). Arrivals
   * are in the denominator, so h is a weighted mean of what the node held and what reached it: it cannot pass its
   * donors, at any flow. The second line is its mass balance.
   *
   * WHAT MAKES THE ENERGY CLOSE. Each of these was once missing, and each was a tenth of a GJ or more on a large break:
   *   - a link's water leaves one node and reaches the next with one enthalpy, whichever way it runs;
   *   - a heat exchange's duty has one value: what the water does not take goes back to the wall or the steam
   *     generator that had booked it (`exchanged`, and `giveBack` in `step`);
   *   - a plain step moves its flows' mass and leaves their enthalpy to the NEXT step. A ring step pays its own, so the
   *     first ring step settles the last plain one's (`ringOwed`), and the plain step after a ring step carries none
   *     (`sys.ringPaid`, saved with the plant);
   *   - what the vessel head takes or gives back is booked at both ends (`headE`).
   *
   * A NODE THAT WOULD HOLD MORE THAN REACHES IT draws the rest from downstream, out of the water held there, nearest node
   * first (`heldWater`). Two draws can balance it, a few kilograms or a full node; it takes the smaller.
   * Where only the full one is left the total steps by tonnes between two neighbouring pressures, and `ringClose`
   * mixes the two ends by kilograms.
   *
   * The walk starts at the driven link, so the first node of `ids` closes the ring; its mass balance holds
   * exactly when the total does, which is the root the pressure solve looks for. Still one unknown.
   *
   * drivers.ring (Layer 3; absent, none of this exists):
   *   ids       the ring in flow order; drivers.flows lists its links first, in the same order
   *   solve     true: solve the flows on this step whatever the trigger says (#970, below half inventory)
   *   mdot      kg/s leaving ids[0], the one flow imposed
   *   bypass    kg/s of it that skips the first `bypassed` links, carried by the side flows after the links
   *   stir      kg/s exchanged both ways between `head` and `headAt` (#976); absent, none
   *   head/headAt   a dead-end node and the ring node it breathes through
   *   surgeAt   the ring node `extraMass` is attached to
   * PWR2_VALIDATION.md section 142. */
  var RING_TRIGGER = 0.10;     /* [derived] on freezes alone: 3, 10 and 30 % each froze 0 of 240 large breaks. It is a
    * change PER STEP, so step length decides how often it fires; below half inventory nothing rests on it any more (#970) */
  var RING_GAP_KG = 1;         /* [derived] a healthy step's last bracket holds under 0.05 kg */
  var RHO_OVER = 1100;         /* kg/m3, above any density the table holds: bounds the draw */

  /* nodeMass — kg in node k at (h, P) with the gas in its room, and the enthalpy it keeps */
  function nodeMass(R, k, h, P, Ve) {
    var nd = R.sys.nodes[k];
    if (!Ve) { R.h = h; return nd.V * RHO(h, P); }
    if (R.sys.gas && R.sys.gas.vapourFirst && Ve[k] !== nd.V) h = gasTakesSteam(nd.V, Ve[k], h, P);
    R.h = h;
    return Ve[k] * RHO(h, P);
  }

  /* heldWater(R, at, q) — the enthalpy, kJ, in the first q kg found going downstream from ring place `at`: what each
   * node held, nearest first, as far as the node that closes the ring. */
  function heldWater(R, at, q) {
    var NR = R.ids.length, E = 0;
    for (;; at++) {
      var n = R.ids[at % NR], take = at >= NR ? q : Math.min(q, R.m0[n]);
      E += take * R.h0[n]; q -= take;
      if (!(q > 0) || at >= NR) return E;
    }
  }

  /* the saturation line at P, as `exchanged` reads it */
  function satAt(P) {
    var hf = W.h_f(P), hg = W.h_g(P), T = TFH(0.5 * (hf + hg), P);
    return { P: P, hf: hf, hg: hg, T: T, cpf: W.cp_l(T), cpg: W.cp_v(T, P) };
  }

  /* exchanged(R, n, A, B) — the enthalpy of A kJ in B kg of water once its heat exchanges have acted.
   *
   * Each exchange is worked at the temperature the water ENDS with: G0*(T_body - T(h)). So it can pass no body, and
   * between two bodies it settles where their conductances put it, wherever it started. Worked at the temperature it
   * STARTED with, a kilogram of steam between the steam generator and its own tube metal was handed the far body's
   * whole duty and the near one's nothing: it swung from one to the other every step, 5 to 90 MJ each way.
   *     B h = A + SUM dt G0 (T_body - T(h))
   * The left side rises with h and the right never does, so there is one answer and it moves smoothly with A and B.
   * Boiling, T is one number and h follows at once; on either side of the dome it is Newton inside a bracket.
   * R.took says what each exchange gave; `step` hands the rest of its duty back to the body it came from. */
  function exchanged(R, n, A, B) {
    var X = R.exch[n], S = R.sat;
    if (!X) return A / B;
    var h = (A + X.GT - X.G * S.T) / B, T = S.T;
    if (h < S.hf || h > S.hg) {
      var wet = h < S.hf, edge = wet ? S.hf : S.hg, far = h, cp = wet ? S.cpf : S.cpg;
      h = edge;                                     /* the answer lies between the edge and `far`: T only brings it back */
      for (var it = 0; it < 30; it++) {
        T = TFH(h, S.P);
        var f = B * h - A - X.GT + X.G * T, d = f / (B + X.G / cp);
        if (Math.abs(d) < 1e-3) break;
        if (wet ? f > 0 : f < 0) edge = h; else far = h;
        h -= d;
        if (wet ? !(h < edge && h > far) : !(h > edge && h < far)) h = 0.5 * (edge + far);
      }
      T = TFH(h, S.P);
    }
    var sum = B * h - A, short = (sum - X.GT + X.G * T) / X.G;      /* the last thousandth, shared by conductance */
    for (var k = 0; k < X.of.length; k++) { var x = X.of[k]; R.took[x.k] = x.G * (x.T - T + short); }
    return h;
  }

  /* ringWalk(R, P) -> total mass less the target, kg. Leaves the nodes' enthalpies in R.H, what they were before
   * the envelope in R.raw, the mass each was mixed over in R.D, the mass each holds in R.M, and the heat each exchange gave in R.took. */
  function ringWalk(R, P) {
    var ids = R.ids, NR = ids.length, dP = 1000 * (P - R.P0), nodes = R.sys.nodes, m0 = R.m0;
    var Ve = R.T_K ? gasAlloc(R.sys, P, R.T_K) : null;
    var H = new Array(nodes.length), raw = new Array(nodes.length), D = new Array(nodes.length), M = new Array(nodes.length), drew = new Array(NR);
    var total = 0, dHead = 0, headE = 0, extra = 0, J = R.J, k, m;
    R.took = R.noHeat.slice();
    R.sat = satAt(P);
    for (k = 0; k < nodes.length; k++) {
      if (R.onRing[k]) continue;                    /* off the ring: its flows are as given, so the plain step's */
      raw[k] = R.a[k] + nodes[k].V * dP / m0[k]; D[k] = m0[k];
      m = nodeMass(R, k, R.clamp(raw[k]), P, Ve);
      if (k === R.head) {
        /* it fills with water from the ring node below; whatever that estimate of the mass misses moves at its own */
        var in_ = Math.max(0, m - m0[k]);
        if (in_ > 0) {
          raw[k] = (m0[k] * raw[k] + in_ * R.h0[R.headAt]) / (m0[k] + in_); D[k] += in_;
          m = nodeMass(R, k, R.clamp(raw[k]), P, Ve);
        }
        dHead = m - m0[k]; headE = in_ * R.h0[R.headAt] + (dHead - in_) * R.h;
      }
      H[k] = R.h; M[k] = m;
      total += m;
    }
    if (R.sys.extraMass) { extra = R.sys.extraMass(P); total += extra; }
    /* What a link carries leaves one node and reaches the next with the SAME enthalpy. Downstream, that is the
     * donor's new one, already walked. Upstream (a draw), and out of the node that closes the ring, the donor is
     * not walked yet: it gives water it held, and `gave` and `gaveE` take it out of the donor's own balance. */
    var gave = Math.max(0, (R.bypassed ? R.bypass : 0) - J), gaveE = gave > 0 ? heldWater(R, 1, gave) : 0;
    var first = Math.max(0, J);
    for (var c = 1; c <= NR; c++) {
      var at = c % NR, n = ids[at], up = ids[at === 0 ? NR - 1 : at - 1];
      var past = J - (at >= 1 && at <= R.bypassed ? R.bypass : 0);          /* what crosses the link itself */
      var skip = at < R.bypassed ? R.bypass : 0;                             /* what the next link does not carry */
      var A = R.num[n] + nodes[n].V * dP, B = R.den[n];
      if (at === 0) {                               /* it can give no more than it held; the rest leaves at its new h */
        var most = 0.9 * m0[n], g = Math.min(first, most), g2 = Math.min(gave, most - g);
        A -= g * R.h0[n] + (gave > 0 ? gaveE * g2 / gave : 0); B -= g + g2;
      } else { A -= gaveE; B -= gave; }
      if (past > 0) { A += past * (H[up] === undefined ? R.h0[up] : H[up]); B += past; }
      var reach = J + R.bnd[n] + m0[n] - (n === R.surgeAt ? extra - R.extra0 : 0) - (n === R.headAt ? dHead : 0);
      if (n === R.headAt) { A -= headE; B -= dHead; }     /* what the head took, or gave back */
      gave = 0; gaveE = 0; m = Infinity;
      if (B > 1e-6 * m0[n]) { raw[n] = exchanged(R, n, A, B); D[n] = B; m = nodeMass(R, n, R.clamp(raw[n]), P, Ve); }
      if (at !== 0 && m > reach - skip) {
        /* THE SMALLEST DRAW THAT BALANCES. Cold water condenses the steam it meets and makes room for more, so a node
         * of steam can have two answers: a few kilograms, or full. It is steam now, and stays so while it can. The
         * search widens from nothing; halving the whole range at once found the full one wherever it existed, and the
         * total then had a cliff at the pressure where the donor's water starts to boil. */
        var lo = Math.max(0, 1e-6 * m0[n] - B), most_ = lo + RHO_OVER * nodes[n].V + Math.max(0, skip - reach);
        var hi = Math.min(most_, lo + 0.02 * m0[n] + 0.01), wide = true, q = hi, qE = 0, hFew = NaN, hMany = NaN;
        for (var it = 0; it < 40; it++) {
          qE = heldWater(R, at + 1, q);
          raw[n] = exchanged(R, n, A + qE, B + q); D[n] = B + q;
          m = nodeMass(R, n, R.clamp(raw[n]), P, Ve);
          if (m - reach + skip > q) { lo = q; hMany = R.h; } else { hi = q; hFew = R.h; wide = false; }
          if (wide) { if (lo >= most_) break; q = hi = Math.min(most_, 2 * hi + 0.01); }
          else { if (hi - lo < 1e-4) break; q = 0.5 * (lo + hi); }
        }
        /* Boiling or not decides who fills the room hydrogen gives back, water or steam, so a node just at boiling can
         * weigh hundreds of kilograms more on one side of a draw than on the other, and no draw balances it. It holds
         * what reached it, on the line between the two. Left on either side, its neighbours gave water nobody had. */
        if (Math.abs(m - reach + skip - q) > 0.01 && hMany === hMany && hFew === hFew) {
          var room = Ve ? Ve[n] : nodes[n].V, a_ = hMany, b_ = hFew;
          m = reach - skip + q;
          for (it = 0; it < 40; it++) { R.h = 0.5 * (a_ + b_); if (room * RHO(R.h, P) > m) a_ = R.h; else b_ = R.h; }
        }
        gave = q; gaveE = qE;
      }
      drew[at] = gave; H[n] = R.h; M[n] = m; total += m;
      J = reach - m;
    }
    R.H = H; R.raw = raw; R.D = D; R.M = M; R.drew = drew;
    return total - R.target;
  }

  /* ringClose(R, sol) — the mass, closed at the root the solve found. Where a draw reverses, the total steps by
   * hundreds of kilograms between two pressures 0.1 psi apart, and no pressure closes it. The two ends of the last
   * bracket are both solutions of the step at nearly the same pressure, one light and one heavy: the state adopted
   * is a mixture of them, w of the heavy one and 1 - w of the light, with the w that makes the total mass right.
   *
   * A DECLARED APPROXIMATION (DESIGN_COMPANION 8.41, PWR2_VALIDATION 142.5 for how often and how much). Each node takes w of
   * the heavy end's kilograms, with their energy. Where both ends boil, that mixture fills its node and keeps its
   * energy, because water and steam at one pressure hold energy per m3 in a straight line against mass per m3. Where
   * one end is COLDER THAN BOILING it does not: the cold water condenses the other's steam, the node weighs more than
   * its share, and another node weighs less. The total is right; the energy is off by the kilograms that moved
   * between nodes. Holding every node to its share and solving the pressure again froze the plant (critic, #929).
   * Returns the pressure. */
  function ringClose(R, sol) {
    if (Math.abs(ringWalk(R, sol.P)) <= 0.1 || sol.unbracketed || !(sol.hi > sol.lo)) return sol.P;
    var fLo = ringWalk(R, sol.lo), a = { H: R.H, raw: R.raw, D: R.D, took: R.took, M: R.M };
    var fHi = ringWalk(R, sol.hi), b = { H: R.H, raw: R.raw, D: R.D, took: R.took, M: R.M };
    function mix(u, v, w) { return u.map(function (x, i) { return x + w * (v[i] - x); }); }
    function mixKg(u, v, w) {
      return u.map(function (x, i) { var p = (1 - w) * a.M[i], q = w * b.M[i]; return (p * x + q * v[i]) / (p + q); });
    }
    function massAt(w) {
      var P = sol.lo + w * (sol.hi - sol.lo), H = mixKg(a.H, b.H, w);
      var Ve = R.T_K ? gasAlloc(R.sys, P, R.T_K) : null, s = R.sys.extraMass ? R.sys.extraMass(P) : 0;
      for (var i = 0; i < H.length; i++) s += (Ve ? Ve[i] : R.sys.nodes[i].V) * RHO(H[i], P);
      return s - R.target;
    }
    if (!(fLo <= 0 && fHi >= 0)) { ringWalk(R, sol.P); return sol.P; }
    var w0 = 0, w1 = 1, w = 0.5;
    for (var it = 0; it < 24; it++) { if (massAt(w) < 0) w0 = w; else w1 = w; w = 0.5 * (w0 + w1); }
    R.H = mixKg(a.H, b.H, w); R.raw = mixKg(a.raw, b.raw, w); R.D = mix(a.D, b.D, w); R.took = mix(a.took, b.took, w);
    return sol.lo + w * (sol.hi - sol.lo);
  }

  /* step(sys, dt, drivers) — one timestep.
   *   drivers.flows: [{from, to, mdot}]  mdot kg/s, donor-cell upwinding
   *   drivers.heats: {nodeId: kW}
   *   drivers.sources: [{node, mdot, h}]  mass crossing the BOUNDARY (kg/s, kJ/kg)
   *   drivers.ring:  the ring those flows run round, for the steps that must solve them (ringWalk)
   *
   * `step` ADVANCES THE PHYSICS BY EXACTLY dt (D2 §24.2). It never returns early, because
   * `simulation_service.js:370` credits `simTime += steps * PHYSICS_DT` unconditionally — an
   * early return makes the plant's clock run ahead of its physics silently, with nothing to
   * repay it. That is the exact inverse of the analysis-code pattern, where the right response
   * to trouble is to shorten and retry. Here the step is a contract with the clock and it
   * cannot be broken.
   *
   * ⚠ THE CONTRACT IS "EXACTLY dt", NOT "ONE INTERVAL" — this comment used to say `step` "never
   * sub-steps a partial interval", which is narrower than §24.2 actually rules and would read as
   * forbidding what Layer 3 now does. §24.2 verbatim: *"engine.step(dt) MUST advance the physics
   * by exactly dt, HOWEVER IT SUBDIVIDES INTERNALLY. A crossing sub-step must run to the boundary
   * and then continue to the end of the step. It may never return early."* Subdivision is
   * permitted; a short step is not. Since #518 `pwr2_loop.stepLoop` calls THIS function N times
   * with dt/N when the ring's Courant limit binds — each call still advancing exactly its own
   * interval, the sum still exactly dt. What stays forbidden here is rejecting a step and
   * retrying it shorter. */
  function step(sys, dt, drivers) {
    drivers = drivers || {};
    var flows = drivers.flows || [], heats = drivers.heats || {}, sources = drivers.sources || [];
    var N = sys.nodes.length, i;

    /* ---- BEYOND-MODEL HOLD (#487) ----------------------------------------------------------
     * Once the blowdown latch below has fired, the plant is HELD: state frozen, time flowing,
     * flag up. This is a SIMULATOR — it cannot reject the timestep and it must not integrate a
     * state the property library cannot represent. What the real plant is doing here is a slow
     * atmospheric boil-off of the last few percent of inventory on decay heat, and Layer 0 has
     * no physics below 0.1 MPa to compute it with; the honest continuation is a held state, not
     * a fabricated one. Measured before this hold existed: a 5 cm2 break ran clean for 840 s,
     * touched the floor with 2.4 % inventory, and went NaN in the reactor ONE step later. */
    if (sys.beyond_model) {
      sys.simTime += dt;
      return {
        P: sys.P, dP: 0, held: true, beyond_model: true,
        iterations: 0, capBound: false, bracketWidth: 0, unbracketed: false,
        envelopeExceeded: true, enthalpyClamped: 0, enthalpyDiscarded_kJ: 0, residual: 0,
        junction: sys.nodes.map(function (n) { return { id: n.id, dm_dt: 0 }; }),
        transfers: 0
      };
    }

    /* ---- 1. GATHER. Read the state at time n; write nothing. ---- */
    var m_n = new Array(N), a = new Array(N), v = new Array(N), dH = new Array(N);
    /* THE GAS (see gasAlloc): on while there is gas, and for the one step that hands its room back */
    var gasOn = !!(sys.gas && sys.gas.n_kmol > 0) || !!sys._gasVol, T_K = null;
    if (gasOn) {
      T_K = new Array(N);
      for (i = 0; i < N; i++) {
        if (sys.nodes[i].V0 === undefined) sys.nodes[i].V0 = sys.nodes[i].V;
        T_K[i] = TFH(sys.nodes[i].h, sys.P) + 273.15;
        if (sys.gas && sys.gas.T_over && sys.gas.T_over[i] > 0) T_K[i] = sys.gas.T_over[i];
      }
    }
    for (i = 0; i < N; i++) {
      m_n[i] = sys.nodes[i].V * RHO(sys.nodes[i].h, sys.P);
      dH[i] = heats[sys.nodes[i].id] || 0;                       // kW
    }
    var idx = {};
    for (i = 0; i < N; i++) idx[sys.nodes[i].id] = i;

    /* THE LIMITER'S CONDUCTANCE LEDGER — four accumulators, ONE principle (#588).
     *
     * `qIn/qhIn` are the ADVECTIVE inflow terms and `gIn/ghIn` the HEAT-EXCHANGE ones. They are
     * separate arrays only so each half can be read on its own by a gate; the limiter below sums
     * them, because they are the same algebraic object. ⚠ SINCE THE PRE-CHECK (2026-09-23)
     * `gIn/ghIn/exQ` ARE BOOKED ONLY ON NODES THAT COULD BIND — they are 0 on a skipped node,
     * so they are NOT a full exchange ledger; a gate wanting the whole ledger must set
     * `EXCHANGE_PRECHECK.forceFull`. `gUp` is the full per-node upper bound. Both are accumulated from terms that are
     * ALREADY in `dH` — neither adds anything to it, and neither changes one arithmetic operation
     * on the healthy path. See THE MAXIMUM-PRINCIPLE LIMITER below. */
    var qIn = new Array(N), qhIn = new Array(N), gIn = new Array(N), ghIn = new Array(N),
        exQ = new Array(N);
    for (i = 0; i < N; i++) { qIn[i] = 0; qhIn[i] = 0; gIn[i] = 0; ghIn[i] = 0; exQ[i] = 0; }
    /* the RECORDED exchanges and their per-node upper bound — see `addExchange` */
    var xNode = [], xQ = [], xT = [], xG = [], xOf = [], xHt = [], xBack = [], xG0 = [], gUp = new Array(N), xUnsure = new Array(N);
    for (i = 0; i < N; i++) { gUp[i] = 0; xUnsure[i] = 0; }

    /* addExchange(i, Q_kW, T_target_c, G0_kW_per_K) — declare that `Q_kW` of node i's `dH` is a
     * RELAXATION toward a body at `T_target_c` through a conductance of `G0_kW_per_K`, and
     * convert it to the kg/s the advective ledger speaks in.
     *
     * A heat exchange is `Q = G0*(T_target - T_fluid)`, kW. Divide the CONDUCTANCE by a specific
     * heat and what comes back is a MASS FLOW: `G = G0/cp`, kg/s, which is exactly the
     * coefficient that makes the exchange term read `G*(h_target - h)` — the identical form as a
     * junction inflow's `q*(h_don - h)`. One limiter then covers both, and it is not an analogy:
     * the discrete maximum principle is a statement about the coefficient matrix, and these two
     * fill the same off-diagonal.
     *
     * ⚠⚠ THE CONDUCTANCE IS THE HARDWARE'S, NOT `Q/(h_target - h)`, AND THE FIRST VERSION OF
     * THIS USED THE SECANT AND WAS WRONG. The two are algebraically the same, and numerically they
     * are not: as the fluid approaches the body, BOTH Q and (h_target - h) go to zero, so their
     * ratio is a 0/0 whose value is decided by whatever disagreement exists between the
     * temperature scale that produced Q and the one that produced h_target. Those scales are NOT
     * the same here — `stepWall` differences through the VTABLE (`TFH`) and `hAtTarget` inverts
     * through the CORRELATIONS — so at a near-zero temperature difference the seam between them,
     * a few micro-kelvin, becomes the entire denominator.
     *
     * MEASURED with the secant form, on `hot_full_power`, 600 s, a perfectly healthy plant:
     * `sg_primary` at t = 242.4 s sat 0.00006 K from its own wall and the secant returned
     * **G = 1.753e+6 kg/s** on a 5,500 kg node — a Courant number of 6.4 out of nothing at all.
     * The limiter bound, threw away the node's real 1,637 kg/s of advective inflow, and withheld
     * **5,059 kJ**. A limiter that fires hardest when the plant is closest to equilibrium is not a
     * limiter, and it would have been indistinguishable from a retune on a trajectory this issue
     * has already shown is ulp-sensitive. `G0/cp` has no such pole: the temperature difference
     * cancels, so the conductance is the same whether the fluid is 300 K from the body or 6
     * micro-kelvin from it, which is what a conductance means.
     *
     * ⚠ A TERM WHOSE HEAT AND WHOSE TEMPERATURE DIFFERENCE DISAGREE IN SIGN IS NOT A RELAXATION
     * ON THIS NODE, and it is refused rather than fudged — the same carve-out, for the same
     * reason, as the withdrawal terms below. It happens for real: `stepSG` computes its duty from
     * the loop's leg-average Tavg and lands it on `sg_primary`, so a node already on the far side
     * of the secondary can still be handed a removal. There is no target for such a term to relax
     * toward, so it stays in `dH` and rides the UNLIMITED remainder — the honest place for a term
     * this limiter cannot speak about.
     *
     * ⚠ AN UNDECLARED CONDUCTANCE IS NOT A BOUND OF ZERO, IT IS NO BOUND AT ALL. `G0 <= 0`
     * returns without touching the ledger, so the duty rides the unlimited remainder exactly as it
     * did before this existed. A caller that knows the duty but not the conductance must not have
     * one invented for it. */
    /* ⚠ SPLIT IN TWO (2026-09-23): `addExchange` RECORDS, `resolveExchange` BOOKS — and the
     * booking, which needs the bound `h_t`, runs only where the limiter could bind.
     * *(OWNER RULING, 2026-09-23: "Let's do option 2 so it doesn't slow it down during normal
     * operations.")* `hAtTarget` is `h_l`, whose compressed-liquid term calls `P_sat`, an
     * 80-iteration bisection on `T_sat`: MEASURED 2.64 us a call, 11 calls a step, ~29 us of a
     * ~135 us healthy step, for a bound that binds 0 node-steps in 1,800 s of three ICs.
     *
     * WHY THE SKIP IS EXACT, not merely "tests pass". `h_t` reaches the step through three
     * places only — the sign test that decides whether `G` joins `gIn`, and `ghIn`/`exQ` — and
     * `ghIn`/`exQ` are read ONLY inside the bind branch. So the question is whether the bind
     * test `dt*cIn > m` can come out true, and that needs only an UPPER BOUND on `gIn`:
     *   `gUp` sums EVERY recorded `G` of the node, in the SAME order `gIn` would; `gIn` sums the
     *   subset that passes the sign test. IEEE addition and multiplication are monotone
     *   (round-to-nearest never reverses an order), and `s + 0` is `s` exactly, so with every
     *   `G > 0`, by induction `gIn <= gUp`, `qIn + gIn <= qIn + gUp`, `dt*cIn <= dt*cUp`.
     *   Hence `dt*cUp <= m` proves the branch is not taken, `h_t` is never consumed, and the
     *   step is the same arithmetic as the full path to the last bit.
     * Where that argument could fail it is NOT made: a `G` that is not finite and positive
     * marks the node UNSURE, and a NaN anywhere makes `dt*cUp <= m` false — either way the
     * node falls through to `resolveExchange`, i.e. to the code exactly as it was.
     * `G` itself is computed ONCE, here, and reused by the booking, so the bound and the booked
     * value cannot disagree about the conductance. */
    function addExchange(node_i, Q_kW, T_target_c, G0_kW_per_K, T_fluid_c, of) {
      if (!Q_kW || !(G0_kW_per_K > 0)) return;
      /* `T_fluid_c` IS AN OPTIMISATION WITH A PHYSICS ARGUMENT, NOT THE OTHER WAY ROUND — the
       * wall site below has already read this node's temperature to compute the duty, so handing
       * it over reads `cp` at the SAME temperature the duty was differenced at instead of
       * inverting the enthalpy a second time. `cpLocal`'s note has the 271.5 us this cost. */
      var G = G0_kW_per_K / cpLocal(sys.nodes[node_i].h, sys.P, T_fluid_c);   /* kW/K -> kg/s */
      xNode.push(node_i); xQ.push(Q_kW); xT.push(T_target_c); xG.push(G); xOf.push(of); xHt.push(NaN); xBack.push(0); xG0.push(G0_kW_per_K);
      if (G > 0 && G < Infinity) gUp[node_i] += G; else xUnsure[node_i] = 1;
    }
    function resolveExchange(k) {
      var node_i = xNode[k], Q_kW = xQ[k], G = xG[k];
      var h_t = hAtTarget(xT[k], sys.P, Q_kW > 0);
      var dh = h_t - sys.nodes[node_i].h;
      if (!(Q_kW * dh > 0)) return;               /* not a relaxation toward h_t — see above */
      xHt[k] = h_t;
      gIn[node_i] += G;
      ghIn[node_i] += G * h_t;
      /* ⚠ THE DUTY IS BOOKED SEPARATELY FROM THE CONDUCTANCE, and the first version of this did
       * not do that and was wrong by tens of thousands of kJ/kg. The limiter's remainder is
       * `dH minus the declared relaxations`, and for ADVECTION `q*(h_don - h)` reconstructs its
       * own contribution exactly. FOR AN EXCHANGE IT DOES NOT: `G*(h_t - h)` is `G0/cp * (h_t-h)`
       * and the duty is `G0*(T_t - T)`, which agree only while `cp` is the SECANT over the whole
       * span. `cpLocal` is the LOCAL one — deliberately, that is what kills the 0/0 — so over a
       * 300 K span the two differ by ~40 % and the reconstruction left a huge spurious remainder.
       * MEASURED on the gate's own 600 degC fixture: the node landed at 17.9 kJ/kg, clamped on
       * the liquid floor, instead of on the wall's 3,576.2. The DECLARED kW is what `dH` actually
       * carries, so the DECLARED kW is what comes back out. */
      exQ[node_i] += Q_kW;
    }

    /* ---- 1a. THE METAL WALLS (#574), before anything else touches dH. ----
     * Evaluated at time-n temperatures and OUTSIDE the pressure solve — see stepWall's note.
     * `drivers.flowFrac` is Layer 3's loop flow over rated; absent, the wall assumes rated
     * (a Layer 2 fixture stepping a node by hand has no loop to be a fraction of). */
    var flowFrac = drivers.flowFrac === undefined ? 1 : drivers.flowFrac;
    var wallHeat = 0, wallQ = new Array(N);
    for (i = 0; i < N; i++) wallQ[i] = 0;
    for (i = 0; i < N; i++) {
      var wn = sys.nodes[i].wall;
      if (!wn) continue;
      /* THE NODE'S OWN VOID, not the loop's: a dry core and a full cold leg are the same
       * plant, and the wall of each talks to the fluid it is actually in contact with. */
      var voidW = W.quality(sys.nodes[i].h, sys.P);
      /* ⚠ THE WALL TEMPERATURE IS READ BEFORE `stepWall` MOVES IT. `stepWall` computes its duty
       * from `w.T[0]` and THEN cools the lump by that duty, so the body the fluid is relaxing
       * toward this step is the temperature at ENTRY. Reading it afterwards looks identical and
       * is not: on the gate's 600 degC fixture the lump drops 4.7 K inside the call and the node
       * then lands 12.3 kJ/kg SHORT of the wall it was supposed to reach — a limiter bounding a
       * term at a target the term never had. */
      var Tw0 = wn.T[0];
      var Tf0 = TFH(sys.nodes[i].h, sys.P);   /* the node's temperature, read ONCE for the step */
      var Qw = stepWall(wn, Tf0, flowFrac, voidW, dt);
      dH[i] += Qw;
      wallQ[i] = Qw;
      wallHeat += Qw;
      /* SITE 1 of the exchange limiter: the metal is a body at `Tw0` and the fluid relaxes toward
       * it through `wallG0`, the SAME conductance `stepWall` just used. Declared here, where both
       * are in hand — a caller reading `wallHeat_kW` could reconstruct neither. */
      addExchange(i, Qw, Tw0, wallG0(wn, flowFrac, voidW), Tf0, wn);
    }

    /* ⚠ THE ENERGY BUDGET, MEASURED — AND THE DECLARED FIX DOES NOT WORK AS DECLARED.
     *
     * A closed ring conserves INTERNAL energy only to ~3e-4 relative, and the cause is exactly
     * quantified: over 400 steps a 5-node ring drifted 2712.9 kJ against SUM(h_i*dm_i) of
     * 2721.5 — the redistribution term explains 99.7 % of it.
     *
     * (Layer 3 makes that so round the ring since 2026-12-10: its junction walk carries each node's
     * BOUNDARY flow too -- `pwr2_loop.js`, PWR2_VALIDATION section 137. What follows is Layer 2 alone.)
     *
     * WHY. The h-form energy equation is EXACT provided each node's dm/dt equals its net
     * specified flow. It does not: flows are specified, densities then do what they do, and the
     * difference is real mass crossing a junction carrying real enthalpy that nothing accounts
     * for. D2 §18 declares the fix — "one new explicit lag on junction expansion flows" — and
     * prices it as a cost of scheme B.
     *
     * ⛔ IT WAS BUILT AND IT DIVERGES. Routing the previous step's expansion along the flow
     * graph, donor-cell, was tried in BOTH sign conventions: crediting the donor gave -2.97e+12
     * relative energy drift, crediting the receiver -4.42e+2. The correction feeds its own
     * expansion at the next step and the loop runs away. **An explicit lag on this term is not
     * merely lossy, it is unstable**, so the declared mechanism needs more than one lag — it
     * probably needs the junction flows SOLVED to balance node mass rather than specified, which
     * is D2 §23.2 step 4 used as a flow rather than as a diagnostic. That is a Layer 3 decision
     * and it is recorded, not guessed at here.
     *
     * SO CONSERVATION IS CARRIED AS A BUDGET, WHICH IS WHAT D5 §6.2 RULED IT SHOULD BE:
     * "Layer 1 becomes a conservation BUDGET with a stated number... The number is owed; it does
     * not yet exist." **This is that number, measured for the first time: 3e-4 relative internal
     * energy on a mixing ring at dt = 0.02.** It is asserted as a budget by this layer's gate,
     * not waved through, and it is a ceiling to be driven DOWN by Layer 3's flow solve — not a
     * tolerance to be widened when something else fails. */
    /* Donor-cell: a flow carries the enthalpy of the node it LEAVES. Upwinding is what keeps
     * a transported front from being smeared, and it is why the sign of mdot matters. */
    /* qIn/qhIn — the SAME inflow terms, accumulated for the limiter below (declared with the
     * exchange half at the top of the step; one ledger, one principle). */
    /* The step after a ring solve carries none: these are that step's own flows, and it moved their enthalpy itself. */
    var carried = !!(drivers.ring && sys.ringPaid);
    if (!carried) flows.forEach(function (f) {
      var A = idx[f.from], B = idx[f.to], md = f.mdot;
      if (A === undefined || B === undefined || !md) return;
      var don = md > 0 ? A : B, rec = md > 0 ? B : A, q = Math.abs(md);
      dH[rec] += q * sys.nodes[don].h;
      dH[rec] -= q * sys.nodes[rec].h;
      qIn[rec] += q;
      qhIn[rec] += q * sys.nodes[don].h;
    });
    /* Route each node's expansion imbalance out along its own outgoing flows, donor-cell.
     * Split evenly when a node has several — with one loop this is the loop junction, and at
     * Layer 3 the topology makes the split explicit. */
    var dM = 0;
    sources.forEach(function (s) {
      var A = idx[s.node];
      if (A === undefined) return;
      dH[A] += s.mdot * (s.h - sys.nodes[A].h);
      dM += s.mdot;
      /* An INJECTION is a relaxation toward its own enthalpy, exactly like a junction inflow,
       * so it belongs in the limiter's conductance. A WITHDRAWAL (mdot < 0) is not: it carries
       * the node's own h (the break from a settled cold leg excepted, #946), and there is no donor
       * to relax toward. It stays in dH and out of qIn, which leaves it in the unlimited
       * remainder below — the honest place for a term this limiter cannot speak about. */
      if (s.mdot > 0) { qIn[A] += s.mdot; qhIn[A] += s.mdot * s.h; }
    });
    /* ---- SITES 2+ : THE CALLER'S OWN HEAT EXCHANGES (#588) -----------------------------------
     * `drivers.exchanges` = [{ node, kW, T_c, G_kW_per_K }] — kW INTO the fluid (negative
     * removes), the temperature of the body it is exchanging with, and the CONDUCTANCE the duty
     * was computed through. All four are required; an entry without the conductance is not
     * limited, because there is nothing to compute the bound from (see `addExchange`).
     *
     * ⚠⚠ IT DESCRIBES `heats`; IT DOES NOT ADD TO IT. Every kW declared here is ALREADY in the
     * caller's `heats` map and is counted exactly once, in the gather at step 1. A caller that
     * declared an exchange it had not also put in `heats` would silently lose the duty, and one
     * that added it twice would double it — so the contract is written the same way round as
     * `qIn`'s: the limiter is told about terms the arithmetic already has, and its only effect is
     * on WHERE THE APPROACH STOPS.
     *
     * WHY THE CALLER AND NOT THIS LAYER. Layer 2 is generic — it has no steam generator, no
     * residual-heat-removal train, no idea what any entry in `heats` is exchanging with. Only the
     * component that computed `G0*(T_target - T_fluid)` knows `T_target`, and if it does not say
     * so the number arrives here indistinguishable from a fission source. Undeclared duties are
     * NOT limited, which is the same honest default the withdrawal terms above get: this layer
     * limits what it has been told is a relaxation and nothing else. */
    (drivers.exchanges || []).forEach(function (x, ix) {
      var A = idx[x.node];
      if (A === undefined || !x.kW || x.T_c === undefined || x.T_c === null) return;
      addExchange(A, x.kW, x.T_c, x.G_kW_per_K, undefined, ix);
    });
    /* ---- THE COURANT LIMITER ON THE ADVECTIVE UPDATE (#588) ----------------------------------
     *
     * Donor-cell advection with an explicit step is `h' = h + C*(h_don - h)`, C = dt*q/m. For
     * C <= 1 that is a CONVEX COMBINATION of the node and its donor: the discrete maximum
     * principle holds, and the scheme is stable. Past C = 1 the weight on `h` goes NEGATIVE —
     * the update overshoots past the donor, further every step, and it is unconditionally
     * unstable. Nothing about that overshoot is physics; it is the scheme leaving its own
     * validity.
     *
     * ⚠ WHAT THIS IS NOT. It is not a cap chosen for taste, and it is not a tolerance. The
     * exact solution of the linear relaxation this term discretises is
     *
     *     h(t+dt) = hbar + (h - hbar) * exp(-C),        hbar = SUM q_k h_k / SUM q_k
     *
     * which tends to `hbar` as C grows. C = 1 IS that limit: a node swept clean by its own
     * inflow in less than one step holds the donor's enthalpy and nothing else. So the limited
     * value is the correct ASYMPTOTE, not a truncation of it. The exponential form itself is
     * deliberately NOT used: it differs from forward Euler at the C ~ 0.05 a healthy plant runs
     * at, which would move every number in the engine for an accuracy claim this change is not
     * making.
     *
     * ⚠⚠ AND IT IS BIT-IDENTICAL BELOW C = 1, WHICH IS THE POINT. The healthy path is the
     * untouched line above — same operations, same order, same rounding. The branch is taken
     * only when `dt*qIn > m`, and MEASURED on this plant that is 0 steps of a rated ride and
     * 0 steps of every gated trajectory but the blowdown endgame (`test/run_pwr2_core.js`
     * asserts both halves under THE COURANT LIMITER, and its injection self-test proves the
     * branch can fire — including a mutation that makes the limiter bind ALWAYS, which is the
     * only thing that can tell a stability fix from a retune).
     * A limiter that perturbed the healthy plant would be indistinguishable from a retune on a
     * trajectory this issue has already shown is ulp-sensitive.
     *
     * THE CONSTRAINT IS NAMED IN THE CORPUS, THE REMEDY HERE IS NOT — and the difference is
     * stated rather than blurred. WCAP-16009-NP-A (ML050910161), the same document this engine
     * already cites for its vapour property group and its extended vapour branch, says verbatim:
     *
     *   *"In components which can expect high flow velocities, the fully implicit solution method
     *    is used to avoid the restriction set by the low Courant limit. The junctions of the
     *    one-dimensional components are always solved semi-implicitly."*
     *
     * So a Courant restriction on explicitly-solved junction transport is a real, named
     * constraint that a production code engineers around rather than a thing invented here.
     * WCOBRA's answer is to go implicit at the junction; this is NOT that, and does not claim to
     * be. It is [derived]: the bounded explicit form, with the correct asymptote. An implicit
     * junction solve is the larger thing Layer 3's own header already suspects it owes
     * (*"it probably needs the junction flows SOLVED to balance node mass rather than
     * specified"*), and it is not being smuggled in under a stability patch. (Built since, for the steps that
     * need it: ringWalk above, #929.)
     *
     * WHY IT IS NEEDED HERE AND SUB-STEPPING IS NOT ENOUGH (#588, measured 2026-09-21).
     * Layer 3 already sub-divides on this exact number — `pwr2_loop.courantLimit` — and caps at
     * `NSUB_MAX = 16` to bound the per-frame cost. On `hot_full_power` + `large_loca` +
     * `station_blackout` the ring wants **98 sub-steps at 168.4 s and 28 at 247.9 s** and gets
     * 16, so the inner step runs at C > 1 anyway. What that produced, measured at the latching
     * step: derived junction flows of 1.4e+3 kg/s against a 2.6 kg/s loop flow, `dt*dH/m` of
     * **-174,434 kJ/kg on a 1.55 kg hot leg**, five of ten nodes thrown outside the enthalpy
     * envelope and clamped onto the 0 degC liquid floor — where their density jumps ~200x, F(P)
     * stops being monotone, the bracketed solve loses its bracket, and `flooredLow` latches
     * `beyond_model` at **110.5 psia with the core 91 % uncovered, clad 774 degF and CLIMBING,
     * and `fuel_damaged` false**. The plant was stopped by an unstable advection scheme, not by
     * the property envelope: `P_MIN` has been 0.002 MPa (0.29 psia) since #524 and the primary
     * was 380x above it. The limiter costs nothing and the cap then never has to resolve what
     * it cannot afford to. */
    /* ---- THE SAME MAXIMUM PRINCIPLE ON HEAT EXCHANGE (#588, second half) ----------------------
     *
     * A HEAT EXCHANGE IS A RELAXATION, AND A RELAXATION OBEYS THE SAME PRINCIPLE. `Q =
     * G0*(T_target - T_fluid)` is the same object as a donor-cell inflow with `G = G0/cp` in place
     * of `q` — so it has the same stability bound, the same asymptote, and it fails the same way:
     * past `dt*G/m = 1` the weight on `h` goes negative and the fluid is driven PAST the body it
     * is exchanging with, further every step. A fluid crossing the wall it is cooling against is
     * not a fast transient; it is the second law running backwards, and it is what the update does
     * once it leaves its own validity.
     *
     * ⚠ IT IS NOT A DIFFERENT DEFECT FROM THE ADVECTIVE ONE — it is the SAME defect on a different
     * off-diagonal of the same coefficient matrix, which is why the two share one ledger above
     * rather than sitting in two branches.
     *
     * WHAT IT COSTS IF IT IS NOT DONE, MEASURED 2026-09-21 on `hot_full_power` + `large_loca` +
     * `station_blackout` + `afw_failure`, severity 1, seed 0x1234, 1x, full stack, with the
     * advective limiter of a33a9685 already in:
     *
     *     t = 384.52 s   sg_primary   m = 2.945 kg   h = 7,279.6 kJ/kg
     *                    dH = -5.611e+6 kW  ->  dt*dH/m = -12,702 kJ/kg IN ONE 0.0067 s SUB-STEP
     *
     * 5,611 MW into three kilograms. The steam generator's duty is `U*wet*area*(Tavg - T_sec)`,
     * computed off the LEG AVERAGE and landed on an `sg_primary` node holding grams of steam, and
     * nothing between those two facts bounded anything. The node's enthalpy leaves the envelope,
     * `rho_from_h` reads a nearly-empty node as liquid water, and the mass closure loses its root
     * exactly as the advective overshoot made it do — the same endgame, a second cause.
     *
     * ⚠⚠ BIT-IDENTICAL BELOW THE BOUND, WHICH IS AGAIN THE POINT, AND IT IS PROVED RATHER THAN
     * ARGUED. `gIn` enters only through the `dt*cIn > m_n[i]` test and the branch behind it.
     * MEASURED by A/B against the pre-change engine, full stack, `hot_full_power` /
     * `cold_shutdown` / `hot_zero_power`, 600 s each, every numeric and boolean `true_state`
     * field at 20 s intervals: **11,070 fields, 0 differing, 0 bindings.**
     * `run_pwr2_core` asserts both halves — that below the bound the update is the plain explicit
     * one to the last bit, and that past it the node lands ON the target as an EQUALITY — and the
     * injection self-test proves the branch can fire, including the mutation that makes the
     * limiter bind ALWAYS, which is the only thing that can tell a stability fix from a retune.
     *
     * ⚠ WHAT IT IS NOT: a model of the steam generator's primary side. That duty is still computed
     * from Tavg with no void term and no flow term. This bounds the ARITHMETIC; it does not give
     * the exchanger a void fraction. Whether that term is owed is #588's open question, and this
     * limiter exists so it can be MEASURED rather than inferred from a plant that was leaving its
     * own envelope first.
     *
     * ⚠ ENERGY IS NOT CONSERVED ACROSS A BOUND STEP, AND IT IS COUNTED RATHER THAN SWALLOWED. When
     * the limiter binds, the fluid does not accept all the kW the exchanging body gave up — the
     * metal has already cooled by the full `Q` inside `stepWall`. The difference is reported as
     * `limiterWithheld_kJ` on the step result, signed, so a run that leans on this can say by how
     * much. It is the same trade the advective half already makes (a donor that gave more than its
     * receiver took), on the same declared budget, and with the same reading: a step that needs it
     * was not a valid step, and the alternative is not conservation — it is a state the property
     * library cannot represent. */
    var limiterBound = 0, limiterWithheld_kJ = 0, exchangeSkipped = 0;
    for (i = 0; i < N; i++) {
      a[i] = sys.nodes[i].h + dt * dH[i] / m_n[i];
      /* ONE LEDGER: advective inflow AND declared heat exchange. Summing them is not a
       * convenience — the asymptote of a node relaxed by several bodies at once is the
       * CONDUCTANCE-WEIGHTED MEAN of their enthalpies, and limiting the two halves separately
       * would land it on neither. With no exchange declared, `gIn` is 0 at every node and the
       * next three lines are byte-identical to the advection-only form they replace. */
      /* THE PRE-CHECK (2026-09-23) — book this node's recorded exchanges only if the bound
       * could bind; `addExchange` has the proof that skipping is exact. Resolution walks the
       * records in ascending order, which is the order the eager form accumulated them in. */
      var cUp = qIn[i] + gUp[i];
      if (xUnsure[i] || !(dt * cUp <= m_n[i]) || EXCHANGE_PRECHECK.forceFull) {
        for (var k = 0; k < xNode.length; k++) if (xNode[k] === i) resolveExchange(k);
      } else if (gUp[i] > 0) exchangeSkipped++;
      var cIn = qIn[i] + gIn[i], chIn = qhIn[i] + ghIn[i];
      if (cIn > 0 && dt * cIn > m_n[i]) {
        /* the remainder — core power, every UNDECLARED duty, and any withdrawal term — carried
         * at full strength; only the declared relaxations are limited */
        var dHq = dH[i] - (qhIn[i] - qIn[i] * sys.nodes[i].h) - exQ[i];
        var aLim = chIn / cIn + dt * dHq / m_n[i];
        limiterBound++;
        limiterWithheld_kJ += (a[i] - aLim) * m_n[i];
        a[i] = aLim;
        /* what each exchange gave of its duty at that bound; the rest goes back to its body (`giveBack`) */
        for (var kb = 0; kb < xNode.length; kb++)
          if (xNode[kb] === i && xHt[kb] === xHt[kb])
            xBack[kb] = dt * xQ[kb] - m_n[i] * xG[kb] * (xHt[kb] - sys.nodes[i].h) / cIn;
      }
      /* SPECIFIC VOLUME, CARRIED IN kJ/kg PER MPa — not m3/kg. dh = v*dP is a unit trap:
       * m3/kg x MPa = 10^6 J/kg = 10^3 kJ/kg, so the factor of 1000 is REQUIRED. Without it
       * the compression term is 1000x too small, which does not look wrong — it looks like a
       * nearly-incompressible fluid. Caught by this layer's own energy gate: heating a closed
       * system raised U by 7983 kJ against an expected 12000, and the 4011 kJ gap was exactly
       * V*dP, the flow work the term should have carried. */
      v[i] = 1000 * sys.nodes[i].V / m_n[i];
    }

    /* ---- 1b. THE ENTHALPY ENVELOPE. See the long note at step 3. ----
     *
     * ⚠ THE BOUND HAS TO BE INSIDE `F(P)`, NOT APPLIED AFTER THE SOLVE, and the first version of
     * this got it wrong. Clamping the stored `h` after `solveP` returned meant the solve balanced
     * mass against one set of densities and the state then held another: `RHO` saturates at the
     * table's own edge value, which differs from `RHO(h_ceiling)` by up to 0.24 kg/m3 at 15.41 MPa
     * — 0.5 kg on the core node, small, but re-introduced EVERY STEP a node sits out of range. The
     * solve and the integration must evaluate the same function or mass conservation is a fiction.
     *
     * EVALUATED ONCE PER STEP, at the time-n pressure, rather than per `F` call. The bounds move
     * only as fast as pressure does, and `F` is called ~10 times per step on the hot path that
     * D1 §26 already recorded a performance stop condition against. Fixed bounds also make the
     * clamp a pure function of `a` and `P` within the step, which is what keeps `F` monotone. */
    /* THE CEILING IS NOW THE EXTENSION'S (#516 item 9, owner ruling 2026-08-29). It was
     * TV_MAX, the last VALIDATED temperature, and that is the wall the whole core-damage chain
     * died against: every unmitigated break latched `beyond_model` on the ceiling-persistence
     * arm with the core node pinned here, 1,609 degC short of the sourced uranium-dioxide melt
     * point. Layer 0 now carries a sourced ideal-gas branch above TV_MAX (WCAP-16009-NP-A, see
     * pwr2_water's TV_EXT_MAX) and this is the consumer that has to know about it, or the
     * extension would exist and change nothing.
     *
     * THE PERSISTENCE LATCH IS UNTOUCHED and still guards the real failure it was built for:
     * a node pinned at the ceiling for 60 continuous seconds is still held, only the ceiling
     * moved. `rangeOK` still answers FALSE above TV_MAX and `true_state.water_regime` says
     * which side the plant is on, so nothing here presents the extension as validated. */
    var hHi = W.h_v(W.LIMITS.TV_EXT_MAX, sys.P);   /* vapour at the extension ceiling */
    var hLo = W.h_l(0, sys.P);                   /* liquid at 0 degC — the envelope floor */
    function hClamp(h) { return h > hHi ? hHi : (h < hLo ? hLo : h); }
    /* ⚠ A PER-NODE, PHASE-PRESERVING FLOOR WAS BUILT HERE AND REMOVED, 2026-09-21 (#588) —
     * recorded because the next person to read this endgame will reach for it as I did.
     * THE IDEA: a dry node's `v = 1000/rho` is thousands of kJ/kg per MPa, so its linearised
     * projection lands below saturated liquid and the floor reads superheated steam as 0 degC
     * WATER — ~1,000 kg per m3 of invented mass. That is real, and it IS the state the
     * pre-#588 plant latched on: 0.54 kg in the hot leg and crossover became 2,070 kg, F(P)
     * went positive at every pressure in the envelope, and the solve had no root to find.
     *
     * ⚠⚠ IT DOES NOT SURVIVE ITS OWN MEASUREMENT once the Courant limiter above is in.
     * MEASURED on the ruled casualty over 1,200 s: the phase floor binds 57 times and EVERY
     * TIME by less than 11 kJ/kg — h_raw 2801.9 against a floor of 2803.7. It never once
     * catches the thousands-of-kJ/kg case it was built for, and it cannot: a single-phase
     * vapour node cannot reach the liquid floor by compression alone, because dh = v*dP is
     * bounded by (1000/rho)*P ~ R_specific*T ~ 0.46*T kJ/kg while the node's own enthalpy is
     * ~2*T. The thousands-of-kJ/kg projections were the ADVECTIVE overshoot, which the
     * limiter removes at source.
     *
     * Those 57 sub-11 kJ/kg nudges nevertheless flipped the ride from held-at-274.8 s to
     * never-held. That is not a mechanism — it is #588's own bifurcation picking a branch, and
     * an ulp sweep says so: the limiter ALONE takes 6 of 8 branches off the hold, limiter plus
     * floor 5 of 6. Indistinguishable. Its injection mutation was BLIND to every fixture that
     * could be built for it, which is the same fact arriving from the gate's side. Kept out. */

    /* ---- 2. SOLVE P. Bracketed, warm-started, capped. ---- */
    var M_target = sys.M_total + dt * dM;
    function F(P) {
      var s = 0;
      if (gasOn) {
        var Ve = gasAlloc(sys, P, T_K);
        for (var kg = 0; kg < N; kg++) {
          var hk = hClamp(a[kg] + v[kg] * (P - sys.P));
          if (sys.gas && sys.gas.vapourFirst && Ve[kg] !== sys.nodes[kg].V) hk = gasTakesSteam(sys.nodes[kg].V, Ve[kg], hk, P);
          s += Ve[kg] * RHO(hk, P);
        }
      } else
      for (var k = 0; k < N; k++) s += sys.nodes[k].V * RHO(hClamp(a[k] + v[k] * (P - sys.P)), P);
      if (sys.extraMass) s += sys.extraMass(P);
      return s - M_target;
    }
    /* THE RING SOLVE, on every step below half inventory (#970) and on a step where a node would change its mass by more
     * than RING_TRIGGER. On every other step the test is all that runs, and the step is the same arithmetic to the last bit. */
    var R = null, ring = drivers.ring;
    if (ring && ring.solve) ringStart();
    else if (ring) {
      var Vn = gasOn ? gasAlloc(sys, sys.P, T_K) : null;
      for (var n10 = 0; n10 < N && !R; n10++) {
        var want = (Vn ? Vn[n10] : sys.nodes[n10].V) * RHO(hClamp(a[n10]), sys.P);
        if (Math.abs(want - m_n[n10]) > RING_TRIGGER * m_n[n10]) ringStart();
      }
    }
    function ringStart() {              /* the state at time n, as ringWalk reads it */
      R = {};
      R.sys = sys; R.P0 = sys.P; R.T_K = gasOn ? T_K : null; R.m0 = m_n; R.a = a; R.clamp = hClamp; R.target = M_target;
      R.ids = ring.ids.map(function (id) { return idx[id]; });
      R.J = dt * ring.mdot; R.bypass = dt * (ring.bypass || 0); R.bypassed = ring.bypassed || 0;
      R.head = idx[ring.head]; R.headAt = idx[ring.headAt]; R.surgeAt = idx[ring.surgeAt];
      R.onRing = new Array(N); R.num = new Array(N); R.den = new Array(N); R.bnd = new Array(N);
      R.zero = m_n.map(function () { return 0; });
      R.extra0 = sys.M_total;                  /* what the nodes do not hold is the pressurizer's */
      if (!sys.extraMass) R.extra0 = 0; else for (i = 0; i < N; i++) R.extra0 -= m_n[i];
      for (i = 0; i < N; i++) R.onRing[i] = false;
      R.ids.forEach(function (n) { R.onRing[n] = true; });
      R.h0 = sys.nodes.map(function (n) { return n.h; });
      if (!carried) ringOwed();
      /* the declared heat exchanges, node by node */
      R.exch = m_n.map(function () { return null; }); R.noHeat = xNode.map(function () { return 0; });
      var exSum = R.zero.slice();
      for (i = 0; i < xNode.length; i++) {
        var xn = xNode[i];
        xBack[i] = 0;
        if (!(xG[i] > 0 && xG[i] < Infinity)) continue;
        if (xHt[i] !== xHt[i]) resolveExchange(i);
        if (xHt[i] !== xHt[i]) continue;
        var ex = R.exch[xn] || (R.exch[xn] = { G: 0, GT: 0, of: [] }), g0 = dt * xG0[i];
        ex.G += g0; ex.GT += g0 * xT[i]; ex.of.push({ k: i, G: g0, T: xT[i] }); exSum[xn] += xQ[i];
      }
      for (i = 0; i < N; i++) {
        R.num[i] = m_n[i] * R.h0[i] + dt * ((heats[sys.nodes[i].id] || 0) + wallQ[i] - exSum[i]);
        R.den[i] = m_n[i];
        R.bnd[i] = 0;
      }
      sources.forEach(function (s) {
        var A = idx[s.node];
        if (A === undefined) return;
        R.bnd[A] += dt * s.mdot;
        if (s.mdot > 0) { R.num[A] += dt * s.mdot * s.h; R.den[A] += dt * s.mdot; }
        else if (s.mdot < 0) R.num[A] += dt * s.mdot * (s.h - R.h0[A]);   /* #946: a settled pipe's break; 0 for every other caller */
      });
      /* the bypass, through the head: in at the giver's held enthalpy, out at the head's */
      var by = Math.abs(R.bypass), byTo = R.bypass > 0 ? R.headAt : R.ids[0], byFrom = R.bypass > 0 ? R.ids[0] : R.headAt;
      if (by > 0) {
        R.num[byTo] += by * R.h0[R.head]; R.den[byTo] += by;
        a[R.head] += by * (R.h0[byFrom] - R.h0[R.head]) / m_n[R.head];
      }
      /* the stirring: equal kilograms each way, both at the enthalpy held, so only heat moves */
      var stir = dt * (ring.stir || 0), hot = stir * (R.h0[R.headAt] - R.h0[R.head]);
      if (stir > 0) { a[R.head] += hot / m_n[R.head]; R.num[R.headAt] -= hot; }
    }
    /* What the last plain step's flows still owe. That step moved their mass and left the enthalpy to this one, so
     * it is settled first, into the water held. A node takes no more than would bring it to what reached it; the
     * rest went through, and goes on to the next. */
    function ringOwed() {
      var ids = R.ids, NR = ids.length, E = R.zero.slice(), into = R.zero.slice(), done = [], left = 0;
      ids.forEach(function (n, p) {
        var q = dt * flows[p].mdot, don = q > 0 ? n : ids[(p + 1) % NR], rec = q > 0 ? ids[(p + 1) % NR] : n;
        E[rec] += Math.abs(q) * (sys.nodes[don].h - sys.nodes[rec].h); into[rec] += Math.abs(q);
      });
      flows.slice(NR).forEach(function (f) {             /* the head's: its own share is in `a` already */
        var q = dt * Math.abs(f.mdot), don = idx[f.mdot > 0 ? f.from : f.to], rec = idx[f.mdot > 0 ? f.to : f.from];
        if (q > 0 && R.onRing[rec]) { E[rec] += q * (sys.nodes[don].h - sys.nodes[rec].h); into[rec] += q; }
      });
      for (var pass = 0; pass < NR; pass++) for (var c = 1; c <= NR; c++) {
        var at = c % NR, n = ids[at], prev = (at + NR - 1) % NR, next = (at + 1) % NR;
        var fromUp = flows[prev].mdot > 0, fromDn = flows[at].mdot < 0;
        if (done[at] || (fromUp && at !== 1 && !done[prev]) || (fromDn && !done[next])) continue;
        done[at] = true;
        var take = into[n] > m_n[n] ? E[n] * m_n[n] / into[n] : E[n];
        R.h0[n] += take / m_n[n]; left = E[n] - take;
        if (!left) continue;
        if (flows[at].mdot > 0 && !done[next]) E[ids[next]] += left;
        else if (flows[prev].mdot < 0 && !done[prev]) E[ids[prev]] += left;
        else R.lost = (R.lost || 0) + left;
      }
    }
    var sol = R ? null : solveP(F, sys.P, sys.iterCap);
    /* ...or where the plain solve's last bracket still holds more than a kilogram: the total has a cliff inside it
     * (a flip, or hydrogen giving room back to a node just at boiling), and no more halving would close it. */
    if (sol && ring && sol.gap > RING_GAP_KG) ringStart();
    if (R) {
      sol = solveP(function (P) { return ringWalk(R, P); }, sys.P, sys.iterCap);
      sol.P = ringClose(R, sol);
    }

    /* ---- 3. INTEGRATE ----
     *
     * ⚠ THE ENTHALPY STATE GETS THE SAME HARD WALL THE PRESSURE SEARCH ALREADY HAS, and it did
     * not have one until 2026-08-17. `solveP` below carries a long note about why the property
     * envelope has to bound the SEARCH — "a silent absurd answer is the exact failure mode this
     * engine exists to make impossible". The identical argument applies to `h`, and nothing was
     * applying it: `a[i] = h + dt*dH[i]/m_n[i]` divides by a node mass that a boil-off drives
     * toward zero, so a dry node's enthalpy grows without bound.
     *
     * MEASURED, 0.005 m2 (50 cm2) break at full power with no ECCS: the core node reaches
     * quality 1.0 at 0.4 kg of steam, `h` passes 1e+304 by t = 62 s, overflows to Infinity, and
     * NaN then propagates through the ring flows into every node, the kinetics precursors and
     * the fuel temperature. The whole plant is NaN 62 s into a large break.
     *
     * WHAT MADE IT INVISIBLE is that every READER already clamps. `T_from_h`, `rho_from_h` and
     * the vtable all saturate at the envelope, so a node at h = 1e+304 reports TV_MAX and a
     * sane density — the state was absurd for tens of seconds while every gauge read plausibly.
     * That is why no gate caught it and why the clamp costs nothing: a node inside the envelope
     * is never touched, and a node outside it was ALREADY being read as clamped. The only
     * behaviour that changes is that the state stops running to infinity.
     *
     * ENERGY IS DISCARDED WHEN THE CLAMP BINDS, and it is REPORTED rather than absorbed —
     * `enthalpyDiscarded_kJ` is how much physics this step threw away. The physical reading is
     * `solveP`'s, verbatim: not "the solver failed" but "this plant left the range the property
     * library is characterised over", which is a real condition a caller must handle. A caller
     * modelling core damage needs exactly this, because the CLAD is a metal node with its own
     * properties and is not bounded by the water envelope at all. */
    /* ---- THE ROOT-TRACKING LIMIT (#499, second instance) --------------------------------
     * The physical pressure trajectory is CONTINUOUS, so the root the solve adopts must stay
     * near the root it adopted last step. When the near root VANISHES — measured 2026-08-19:
     * a pressurizer drained to 9.2 % level under a 54 kg/s outsurge, whose vapor-dominated
     * projection collapsed the system compliance — the bracket expansion happily lands on a
     * far root and one 0.02 s step "moved" 1724 -> 2611 psia with a +20,085 kg/s surge. That
     * is not a pressure the plant reached; it is a different solution branch, and adopting it
     * teleports the state. The limit is MEASURED, not guessed: the largest legitimate
     * per-step move is 0.67 MPa (a 500 cm2 guillotine-class break's first step; the 40 cm2
     * gate break peaks at 0.104, everything operational is < 0.001), the defect's jump was
     * 6.1 MPa. A solve landing further than P_JUMP_MAX from the previous step's root is the
     * compliance-collapse condition — hold THIS step (nothing adopted), latch beyond_model. */
    var CEIL_HOLD_LATCH_S = 60;   /* s of CONTINUOUS active ceiling discard [derived] — 14x the
     * longest healthy episode (4.26 s, 50 cm2 break flash), 16x under the loss-of-heat-sink
     * hold it exists to latch (#535); rationale at the latch below.
     *
     * RE-MEASURED 2026-08-29 (#586) when TV_MAX moved 800 -> 1000 degC, because a margin sized
     * against the OLD ceiling is a margin against a different plant. It got MORE conservative,
     * not less: the 50 cm2 flash that produced the 4.26 s figure now touches the ceiling **not
     * at all** (0 clamped steps in 400 s), so the benign case this constant was sized against
     * has left the regime entirely. The defect signature sharpened at the same time — the
     * unmitigated 20 cm2 and 5 cm2 rides go from no contact to a CONTINUOUS episode with no
     * benign interruption, hitting the 60 s latch on their first sustained clamp (94.7 MJ and
     * 69.4 MJ discarded). So the constant stands unchanged and is now separating cases that no
     * longer overlap at all. */
    var P_JUMP_MAX = 2.0;   /* MPa per step [derived] — 3x above the worst measured legit move.
     * CAVEAT, measured: a PRESSURIZER-LESS rigid loop under a hand-pinned uniform h moves
     * 2.589 MPa/step at ~3,000 MW-equivalent forcing — a HARNESS idiom, not an engine
     * trajectory (run_pwr2_sources' affinity fixture ramps its pin for exactly this reason).
     * The limit is calibrated to the full plant's reachable dynamics, pressurizer seated. */
    if (Math.abs(sol.P - sys.P) > P_JUMP_MAX) {
      sys.beyond_model = true;
      sys.simTime += dt;
      return {
        P: sys.P, dP: 0, held: true, beyond_model: true,
        iterations: sol.iters, capBound: false, bracketWidth: sol.width, unbracketed: false,
        envelopeExceeded: true, enthalpyClamped: 0, enthalpyDiscarded_kJ: 0, residual: 0,
        rootJump_mpa: sol.P - sys.P,             /* the rejected move, for the post-mortem */
        junction: sys.nodes.map(function (n) { return { id: n.id, dm_dt: 0 }; }),
        transfers: flows.length + sources.length
      };
    }

    var clampedNodes = 0, discardedKJ = 0, wallHi = 0, wallLo = 0, ceilClamped = 0;
    var h_next = new Array(N);            /* #518 — staged; adopted only past the latches */
    for (i = 0; i < N; i++) {
      var h_raw = R ? R.raw[i] : a[i] + v[i] * (sol.P - sys.P);
      var h_new = hClamp(h_raw);                 /* THE SAME function the solve used */
      if (h_new !== h_raw) { clampedNodes++; discardedKJ += (h_raw - h_new) * (R ? R.D[i] : m_n[i]); }
      /* ACTIVE ceiling clamp THIS step (#535) — distinct from the sitting-at-wall census
       * below: a node parked exactly AT hHi with h_raw inside counts for wallHi but not
       * here, and it is the active discard that means physics is being deleted right now */
      if (h_new !== h_raw && h_raw > hHi) ceilClamped++;
      if (h_new === hHi) wallHi++; else if (h_new === hLo) wallLo++;
      h_next[i] = R ? R.H[i] : h_new;                     /* #518 — STAGED, not written yet */
    }
    if (R) {                                   /* the plain step's limiter did not make this step: book this one's */
      limiterBound = 0; limiterWithheld_kJ = 0;
      for (i = 0; i < N; i++) if (R.onRing[i] && R.exch[i]) R.exch[i].of.forEach(function (x) {
        xBack[x.k] = dt * xQ[x.k] - R.took[x.k]; limiterWithheld_kJ += xBack[x.k];
      });
      limiterWithheld_kJ += R.lost || 0;
    }
    /* #535: consecutive seconds of active ceiling discard. Rides `sys` into every save;
     * absent on an old save reads 0, healthy. Reset by ANY step with no active ceiling
     * clamp, so only a SUSTAINED discard can accumulate to the latch below. */
    sys._ceilHold = ceilClamped > 0 ? (sys._ceilHold || 0) + dt : 0;

    /* ---- THE BLOWDOWN TERMINAL LATCHES, EVALUATED BEFORE ANYTHING IS ADOPTED (#487/#499/#518)
     * BOTH halves of the floor latch are required, because each alone fires on a plant that is
     * still fine: `enthalpyClamped` fires transiently in a 50 cm2 break at ~297 s with the plant
     * at ordinary pressure (audit #488 C9: 147 node-steps, 141 kJ, finite throughout), and the
     * solve touches the FLOOR benignly only if it can still close mass there. A solve pinned at
     * P_MIN that cannot shed its mass surplus WHILE nodes sit outside the enthalpy envelope is
     * the state the pressure search cannot make consistent — the issue's measured sequence is
     * clamp at t = 842.78 s, NaN one step later. Latch on the first, never reach the second.
     *
     * The second signature (#499, first instance) is the SAME h-oscillation NEAR the floor, where
     * flooredLow never asserts: nodes pinned on BOTH envelope walls at once (measured: core at
     * +4161 kJ/kg beside upper plenum at -5.4, at 0.115 MPa, ECCS fighting the blowdown). It
     * NEVER occurs on a legitimate ride — the benign 50 cm2 clamping episode has 45,087 clamped
     * steps over 1200 s and zero two-sided ones.
     *
     * ⚠ THEY USED TO LATCH *AFTER* COMMITTING, AND SO THE HELD PLANT WAS THE BLOWN-UP STEP (#518).
     * The state written for the player to stare at for ever was the one the guard had just
     * rejected as uncomputable. MEASURED on a large break with the station blacked out: the last
     * good step reads 17.6 psia and Tavg 393 degF, and the held snapshot reads 14.5 psia and
     * **221 degF — a 172 degF fall in one 0.02 s step**, which is not a temperature the plant ever
     * had. #520 then put a dialog in front of exactly that board, which is what made it worth
     * fixing rather than recording.
     *
     * The root-jump guard above had this right from the start — "hold THIS step (nothing
     * adopted)" — and these two now do the same thing, which is the ONLY behaviour that makes the
     * held state mean what the dialog says it means: the last readings that were valid. The
     * clamp counts are still REPORTED, because what was rejected is the diagnostic.
     *
     * THE THIRD ARM IS THE CEILING'S (#535), and it is a PERSISTENCE latch because the ceiling
     * has a benign mode the floor does not: a 50 cm2 break flashes nodes onto hHi transiently
     * during the blowdown — measured, 453 active-ceiling steps with the LONGEST run 4.26 s,
     * finite and healthy throughout — so latching on first contact would kill a legitimate
     * LOCA. What has no benign mode is a SUSTAINED discard: an unmitigated loss of heat sink
     * pins core/upper-plenum/hot-leg on the ceiling and holds them there for ever (measured:
     * first clamp 88.8 min, then a single 969 s-and-climbing run, 79 % of decay heat deleted,
     * 55.4 GJ over 8 h, peak clad 1,616 degF FALLING against a 2,200 degF damage latch —
     * an immortal plant with every health flag green). CEIL_HOLD_LATCH_S = 60 is 14x the
     * longest measured healthy episode and 16x under the defect's hold; a minute of
     * continuously deleting decay heat is not a state this property library can speak to. */
    if ((sol.flooredLow && clampedNodes > 0) || (wallHi > 0 && wallLo > 0) ||
        sys._ceilHold > CEIL_HOLD_LATCH_S) {
      sys.beyond_model = true;
      sys.simTime += dt;                                  // EXACTLY dt. Always.
      return {
        P: sys.P, dP: 0, held: true, beyond_model: true,
        iterations: sol.iters, capBound: !!sol.capBound, bracketWidth: sol.width,
        unbracketed: !!sol.unbracketed, envelopeExceeded: true,
        enthalpyClamped: clampedNodes,                    /* what was REJECTED, not adopted */
        enthalpyDiscarded_kJ: discardedKJ, residual: 0,
        junction: sys.nodes.map(function (n) { return { id: n.id, dm_dt: 0 }; }),
        transfers: flows.length + sources.length
      };
    }

    /* giveBack — A DUTY HAS ONE VALUE. The wall has cooled by the duty it offered (`stepWall`), the caller's body by
     * the one it declared; what the water did not take of either goes back where it came from, in this step.
     * A wall is this layer's. The caller's is reported per entry of `drivers.exchanges`, kJ, signed like its kW. */
    var refused = null;
    for (i = 0; i < xBack.length; i++) {
      if (!xBack[i]) continue;
      if (typeof xOf[i] === 'object') { xOf[i].T[0] += xBack[i] / xOf[i].C; wallHeat -= xBack[i] / dt; }
      else { refused = refused || {}; refused[xOf[i]] = (refused[xOf[i]] || 0) + xBack[i]; }
    }
    for (i = 0; i < N; i++) sys.nodes[i].h = h_next[i];   /* #518 — adopt, now that it is safe */
    var P_prev = sys.P;
    sys.P = sol.P;
    var gasReport = null;
    if (gasOn) {
      var VeN = gasAlloc(sys, sol.P, T_K), gV = 0, gasV = {};
      for (i = 0; i < N; i++) {
        if (!R && sys.gas && sys.gas.vapourFirst && VeN[i] !== sys.nodes[i].V)   /* R.H has it already */
          sys.nodes[i].h = gasTakesSteam(sys.nodes[i].V, VeN[i], sys.nodes[i].h, sol.P);
        sys.nodes[i].V = VeN[i];
        var gi = sys.nodes[i].V0 - VeN[i];
        if (gi > 0) { gasV[sys.nodes[i].id] = gi; gV += gi; }
      }
      sys._gasVol = gV > 0;
      gasReport = { V_m3: gV, byNode: gasV, unplaced_kmol: VeN.unplaced_kmol };
      sys._gasReport = gasReport;              /* read by Layer 5 (the blanket, the vent share) */
    } else if (sys._gasReport) sys._gasReport = null;
    sys.M_total = M_target;
    if (ring) sys.ringPaid = !!R;
    sys.simTime += dt;                                    // EXACTLY dt. Always.

    /* ---- 4. JUNCTIONS — an exact mass DIFFERENCE, not a modelled flow ---- */
    var junction = new Array(N);
    var nextExp = new Array(N), held = sys.extraMass ? sys.extraMass(sys.P) : 0;
    for (i = 0; i < N; i++) {
      var m_new = sys.nodes[i].V * RHO(sys.nodes[i].h, sys.P);
      var rate = (m_new - m_n[i]) / dt;
      held += m_new;
      junction[i] = { id: sys.nodes[i].id, dm_dt: rate };
      nextExp[i] = rate;                    // carried forward as the explicit lag
    }
    sys.expansion = nextExp;

    return {
      P: sys.P, dP: sys.P - P_prev, held: false, beyond_model: !!sys.beyond_model,
      iterations: sol.iters, capBound: sol.capBound, bracketWidth: sol.width,
      unbracketed: !!sol.unbracketed, envelopeExceeded: !!sol.envelopeExceeded,
      enthalpyClamped: clampedNodes,                       // nodes outside the property envelope
      enthalpyDiscarded_kJ: discardedKJ,                   // energy the clamp threw away, kJ
      /* kg the stored state misses the target by. Read off what was ADOPTED: until #929 it was F(sol.P), after
       * `sys.P` had moved, so F projected from the wrong pressure (-2,570 kg reported, +1,044 true). */
      residual: held - M_target,
      ringSolved: !!R,                                     // #929 — this step solved its own ring flows
      gas: gasReport,                                      // the hydrogen's room, or null
      junction: junction,
      transfers: flows.length + sources.length,            // vacuity guard, D5 §1
      /* #574 — net kW the METAL gave the fluid this step. REPORTED so a consumer can see
       * the wall working rather than infer it from a temperature that moved: a dark wire is
       * what this whole issue was about. */
      wallHeat_kW: wallHeat,
      /* #588 — the maximum-principle limiter's own ledger. `limiterBound` is node-steps where a
       * relaxation was past its own asymptote; `limiterWithheld_kJ` is the signed energy the
       * bound did not let the fluid take. Both are 0 on every healthy step by construction, and
       * a run that reads non-zero here was leaning on the limiter rather than on the physics. */
      limiterBound: limiterBound,
      limiterWithheld_kJ: limiterWithheld_kJ,
      refused_kJ: refused,                                 // null, or {index into drivers.exchanges: kJ to give back}
      /* node-steps that HAD recorded exchanges and took the pre-check's skip (2026-09-23) — read
       * by the exactness gate so it can prove the skip actually happened, or its A/B would
       * compare the full path with itself */
      exchangeSkipped: exchangeSkipped
    };
  }

  /* Bracketed root-find on a monotone F. Warm-started at P0, expanding outward until the
   * sign changes, then bisecting. Bisection rather than false position deliberately: the
   * bracket width is then a HARD error bound at every iteration count, which is the whole
   * property that makes a capped solve acceptable at a fixed frame. */
  function solveP(F, P0, cap) {
    /* THE PROPERTY ENVELOPE IS A HARD WALL ON THE SEARCH, and it must be.
     * Past P_MAX, Layer 0 CLAMPS density — so F(P) goes FLAT, the root disappears, and an
     * unbounded expansion happily runs to absurdity while reporting success. Measured before
     * this guard: 300 MW into a closed loop with no heat sink crossed 18 MPa in about a second
     * and the solve then returned P = 1.15e+15 MPa with `unbracketed: false`. A silent absurd
     * answer is the exact failure mode this engine exists to make impossible, so the search is
     * confined to the envelope and stepping outside it is REPORTED as `envelopeExceeded`.
     * The physical reading is not "the solver failed" — it is "this plant left the range the
     * property library is characterised over", which is a real condition a caller must handle. */
    var LIM = W.LIMITS, P_LO = LIM.P_MIN, P_HI = LIM.P_MAX;
    var flo, fhi, evals = 0;
    function f(P) { evals++; return F(P); }

    /* WARM START TIGHT. The step-to-step pressure move is small, so the first bracket
     * usually already contains the root and every one of the capped bisections is then spent
     * on precision rather than on finding the interval. Starting wide (0.05 MPa) wastes the
     * cap: 8 bisections of 0.05 leaves 2e-4 MPa of bracket, and the closure residual is that
     * width times dM/dP. Starting at 1e-3 leaves 4e-6. Same cap, 50x the precision. */
    var span = 1e-3;
    var lo = P0, hi = P0;
    flo = f(P0);
    if (flo === 0) return { P: P0, lo: P0, hi: P0, iters: 0, evals: evals, capBound: false, width: 0 };
    fhi = flo;

    /* Expand outward until the root is bracketed. F increases with P, so F(P0) > 0 means the
     * root lies below. Expansions are F evaluations too and are REPORTED — a frame-time budget
     * that counts only the bisections is not counting the work. */
    var k;
    for (k = 0; k < 60; k++) {
      if (flo > 0) { lo = Math.max(P_LO, lo - span); flo = f(lo); }
      else if (fhi < 0) { hi = Math.min(P_HI, hi + span); fhi = f(hi); }
      if (flo <= 0 && fhi >= 0) break;
      span *= 2;
      if (lo <= P_LO && flo > 0) break;                    // pinned at the floor
      if (hi >= P_HI && fhi < 0) break;                    // pinned at the ceiling
    }

    if (!(flo <= 0 && fhi >= 0)) {
      /* NO BRACKET ON A FUNCTION THAT IS SUPPOSED TO BE MONOTONE. Either the target mass is
       * outside the representable range, or dF/dP has gone negative — which would break the
       * theorem the whole solver rests on. Report it loudly rather than return a number that
       * looks converged; a silent wrong pressure is the failure mode this design exists to
       * make impossible. */
      return { P: flo > 0 ? lo : hi, iters: k, evals: evals, capBound: true,
               width: hi - lo, unbracketed: true,
               envelopeExceeded: (hi >= P_HI && fhi < 0) || (lo <= P_LO && flo > 0),
               /* The LOW side separately: `envelopeExceeded` fires on the ordinary initial
                * spike to the 18 MPa ceiling (t = 0.86 s in every large break) and is useless
                * as a terminal signal; a solve pinned at the FLOOR with mass it cannot shed
                * is the end-of-blowdown condition #487 latches on. */
               flooredLow: lo <= P_LO && flo > 0 };
    }

    var iters = 0, mid = 0.5 * (lo + hi);
    while (iters < cap) {
      mid = 0.5 * (lo + hi);
      var fm = f(mid);
      if (fm === 0) break;
      if (fm < 0) { lo = mid; flo = fm; } else { hi = mid; fhi = fm; }
      iters++;
      if (hi - lo < 1e-12) break;
    }
    return { P: 0.5 * (lo + hi), lo: lo, hi: hi, gap: fhi - flo, iters: iters, evals: evals,
             capBound: iters >= cap && (hi - lo) >= 1e-12, width: hi - lo };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.core = {
    createSystem: createSystem,
    step: step,
    totalMass: function (sys) {
      return totalMass(sys, sys.P, sys.nodes.map(function (n) { return n.h; }));
    },
    internalEnergy: internalEnergy,
    solveP: solveP,
    /* #574 — exported so the gate can drive one wall in isolation. The lump chain is the
     * part most likely to be built in PARALLEL by mistake, which behaves like one lump and
     * looks perfectly reasonable from outside. */
    buildWall: buildWall, stepWall: stepWall, wallFilm: wallFilm, wallG0: wallG0,
    WALL_FILM: WALL_FILM,
    /* #588 — exported so the gate can measure the inversion itself (both saturation branches,
     * and the round trip through the table) rather than inferring it from a limited step. */
    hAtTarget: hAtTarget, cpLocal: cpLocal,
    EXCHANGE_PRECHECK: EXCHANGE_PRECHECK
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
