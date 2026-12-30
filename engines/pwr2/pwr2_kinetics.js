/* pwr2_kinetics.js — Layer 5: POINT KINETICS, DECAY HEAT AND XENON. (#479)
 *
 * Reads Layers 0-4. Produces the core power Layer 4 has been taking as a driver since it was built.
 *
 * ---------------------------------------------------------------------------------------
 * WHAT THIS MAKES EXPRESSIBLE, AND WHY IT IS THE LARGEST GAP CLOSED SO FAR.
 *
 * `stepPlant` has always taken `drivers.corePower` as a number somebody hands it. So the plant had
 * NO REACTIVITY FEEDBACK: rods did nothing, boron was tracked and inert, temperature could not move
 * power — and the A/B harness could only ever compare STEADY STATES. Five of the nine Tier A
 * couplings depend on this file existing (A1, A2, A6, A7, A8).
 *
 * ---------------------------------------------------------------------------------------
 * ⚠ THE INTEGRATION IS ANALYTIC, NOT EXPLICIT, AND NOT SUB-STEPPED. This is RULED —
 * `PWR2_PHYSICS.md` §15, which supersedes its own §4:
 *
 *   "Explicit Euler at dt = 0.02 with no sub-steps returns n = 0.000e+0 — it diverges to zero. It
 *    needs 250 sub-steps per 0.02 s step to be stable. ... With rho frozen over the step, point
 *    kinetics is a LINEAR system with constant coefficients. It has a closed-form solution — a 7x7
 *    matrix exponential ... analytic gives n = 0.865167, stable, in one step, with no sub-steps at
 *    all."
 *
 * REPRODUCED INDEPENDENTLY BEFORE THIS FILE WAS WRITTEN, which is the only reason to trust it:
 *
 *     prompt eigenvalue, rho = 0        -325 /s      (§15: -323)
 *     prompt eigenvalue, scrammed      -2825 /s      (§15: -2,820), dt/tau = 57  (§15: 56)
 *     EXPLICIT Euler, one 0.02 s step   n = 0.000e+0   <- diverges, exactly as §15 states
 *     ANALYTIC,        one 0.02 s step  n = 1.000000 at rho = 0 — critical STAYS critical
 *     ANALYTIC at rho = -101 pcm        n = 0.864935 with the SHIPPED beta = 0.006502
 *
 * ⚠ §15's quoted 0.865167 was computed at beta = 0.00645 and this header claimed to reproduce
 * it "to 6 decimals" — as built the fourth decimal differs (audit #488 C7.2), because the
 * validation table was not re-measured after the group data moved. The integrator itself is
 * exact for the stated model (audit C7.1: independent RK4, rel err <= 9e-15 per step, 8.3e-12
 * over a 500-step scram); it is the CLAIM that was stale. Re-measure this line whenever
 * DELAYED moves.
 *
 * **DO NOT SUB-STEP.** `PWR2_TURNOVER.md` records that a sub-step returning early makes the service
 * clock run ahead of the physics silently — `simulation_service.js` credits `simTime += steps *
 * PHYSICS_DT` unconditionally.
 *
 * AND THE OLD ENGINE'S `Lambda = 0.01 s` IS NOT A CONSTANT, IT IS A CRUTCH. It is marked "fixed",
 * which reads as sourced; it is 500-1000x the physical value, and the old explicit-Euler integrator
 * is stable ONLY because of it. Consequence of using the real Lambda here: a prompt insertion rises
 * on a millisecond timescale where the old engine takes ~1.5 s. That is the physics, not a defect.
 *
 * ---------------------------------------------------------------------------------------
 * THE MODERATOR FEEDBACK READS REAL DENSITY FROM LAYER 0 — the one substantive improvement.
 * `PWR2_PLANT.md`: "the current engine's `_modDensity` is its own cubic density fit; PWR2's
 * moderator coefficient reads real density from L0, so the moderator feedback and the coolant it
 * feeds back from are the same water."
 *
 * ⚠ TWO DEFECTS LIVED IN THAT SENTENCE UNTIL 2026-08-26 (#515 Build 3, D5 §87), both invisible
 * from a source read and both found by measuring a TMI ride to its death:
 *   1. The temperature term reconstructed BOTH densities through rho_from_h(h_l(T, P), P). Below
 *      P_sat(304.5 degC) = 9.145 MPa the REFERENCE h_l(304.5, P) sits above h_f(P) and the
 *      round trip returns a two-phase MIXTURE density (610 kg/m3 at 8.8 MPa, 155 at 5, 7.6 at
 *      0.5) — so saturated legs at 700 ppm read +1,058 / +6,688 / +9,761 pcm where liquid water
 *      gives +70 / +901 / +2,489. Fifteen beta of invented positive reactivity on every
 *      depressurized plant before any injection boron: the 40 cm2 ride's "kinetics runaway"
 *      (measured: mod +6,400..6,800 pcm at 700 ppm, 700-920 psia, dead at 79.9 s). Fixed:
 *      liqRho() — Layer 0's compressed-liquid form on the tabulated saturation line.
 *   2. The boron factor (1 - B/986) is a fit through 810-975 ppm, and it was extrapolated without
 *      bound: at 2,271 ppm (safety injection at 2,500 ppm landing in a collapsing inventory) it
 *      is -1.30 and BOTH density terms invert — a scrammed, poisoned, 99.5 %-void core went
 *      prompt-supercritical (dry core at 0.5 MPa: +44,143 pcm at 2,271 ppm, +52,010 at 2,500).
 *      Fixed: the factor is FLOORED at the licensing envelope's +5 pcm/degF, and the void term's
 *      boron-positive part is CAPPED at the boron worth the balance actually holds.
 * A related artefact: modCoeff cached its coefficient at the FIRST caller's pressure (13.4x apart
 * between 0.5 and 15.5 MPa) — calibrate() now evaluates once at the anchor's own state.
 *
 * ---------------------------------------------------------------------------------------
 * THERE IS A NEUTRON SOURCE, AND THE OLD ENGINE'S CONSTANT COULD NOT BE COPIED (#536).
 * Without one a subcritical core is a pure decaying exponential: measured on the shipped shell
 * at hot zero power, untouched for 300 s, power fell 3.6031e-5 % -> 6.3798e-8 % while the board
 * read a steady -0.341 dpm startup rate and a -76 s period on a plant nobody was touching, and
 * an hour after a scram it read -0.322 dpm / -81 s for ever. WTSM 2.1 §2.1.10 (ML11223A207:1464)
 * is explicit that this is wrong: "the neutron population of a subcritical reactor does not
 * decrease to 0; it reaches an equilibrium value which depends on the source neutron strength
 * and the value of Keff" — N = S/(1 - Keff).
 *
 * ⚠ THE OLD ENGINE'S `source: 1.0e-6` IS IN THE WRONG UNITS FOR THIS PLANT, and copying it is
 * the move that looks safe. The subcritical equilibrium is P_eq = S·Lambda/(-rho), so the
 * constant is TIED TO LAMBDA — and that engine's Lambda is the 0.01 s crutch this file exists to
 * be rid of, 500x the physical value. Reproducing its 1e-4 % level at the real Lambda needs
 * S = 5.7e-4 /s, an installed source of 2.6e11 n/s (about 500x any real one), and it would ramp
 * an EXACTLY CRITICAL reactor at 0.05 %/s out of the source alone — against the same source's
 * "the source neutrons become inconsequential" at criticality. It is DERIVED here instead, from
 * this plant's own rated neutron population; see `OPEN.source`.
 *
 * THE INTEGRATION IS THEREFORE AUGMENTED, 8x8 RATHER THAN 7x7. A constant source makes the
 * system AFFINE, not linear, so the closed form needs the particular integral as well as the
 * propagator. State [P, C1..C6, 1] with A[0][7] = S and a ZERO bottom row: one matrix exponential
 * of the block-triangular matrix returns both halves. Measured cost, 8x8 against 7x7: 1.28x on
 * advance(), which is 8.7 % of a plant step — 75 -> ~77 us, against `run_pwr2_perf`'s 8x bound at
 * a measured 4.0x. At S = 0 the augmented form returns the 7x7 answer bit for bit (0.865166918 at
 * -101 pcm), which is how the gate keeps the pure-integrator claim testable.
 *
 * ---------------------------------------------------------------------------------------
 * ⚠ WHAT IS NOT FINISHED, DECLARED LOUDLY RATHER THAN HIDDEN:
 *
 *   DOPPLER READS A CALLER-SUPPLIED FUEL TEMPERATURE. `pwr2_fuel.js` does not exist yet — its
 *   `M_fuel` needs a pellet diameter and clad thickness that are in NEITHER the corpus NOR the
 *   design set, and that is an owner decision rather than something to guess. Until it lands,
 *   `drivers.fuelTemp_c` is required and this file will NOT invent one.
 *
 *   SOME CONSTANTS ARE OPEN — see `OPEN` below. They carry the old engine's `[tune]` values as
 *   PLACEHOLDERS, in a structurally separate object so they cannot be mistaken for sourced ones.
 *
 *   BORON IS LUMPED, by owner ruling 2026-08-16. `PWR2_INTERFACE.md` calls for a transported scalar
 *   per node; that is Layer 2/3 work. A8 is therefore not demonstrable yet and is recorded as owed.
 *
 * UNITS ARE SI. T degC · P MPa · rho_reactivity dk/k (x1e5 = pcm) · power FRACTION of rated.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W = RD && RD.water;
  var VT = RD && RD.vtable;
  /* Resolved ONCE at load, never per call — `pwr2_sources.js` records what two missed direct calls
   * cost: Layer 4 ran seven times the cost of Layer 3. */
  var RHO_W = VT ? VT.rho_from_h : (W && W.rho_from_h);
  /* the tabulated saturation line (0.15 us) in place of Layer 0's 80-iteration bisection
   * (3 us) — liqRho runs twice a step in the moderator term */
  var PSAT = VT && VT.P_sat_T ? VT.P_sat_T : (W && W.P_sat);
  var TFH = VT ? VT.T_from_h : (W && W.T_from_h);   /* #514: same idiom for temperature */

  /* ================================================================ SOURCED CONSTANTS */

  /* SIX DELAYED GROUPS — the standard U-235 thermal-fission set. [sourced]
   * beta is stored pre-summed AND checked against sum(beta_i) by the gate, because a redundant
   * total that silently disagrees with its own parts is a defect waiting to happen. */
  /* SIX DELAYED GROUPS — [sourced]. The evidence pass audit #488 C7.3 owed, run 2026-08-19:
   * DOE-HDBK-1019/1-93 (Reactor Theory, Neutron Characteristics) Table 3, "Delayed Neutron
   * Precursor Groups for Thermal Fission in Uranium-235" — fetched into the corpus
   * (`inbox/sources/DOE-HDBK-1019_reactor_theory.pdf/.txt`). The table gives HALF-LIVES
   * (55.7, 22.7, 6.2, 2.3, 0.61, 0.23 s); ln2/T-half reproduces every lambda below to its
   * last digit, the fractions match within the table's 2-3 digit rounding, and the total is
   * the handbook's own U-235 beta = 0.0065 (ours 0.006502). Aggregate cross-checks from WTSM
   * 2.1 Reactor Physics (ML11223A207, also fetched this pass): "for a reactor with only
   * U-235, beta is about .007", and "delayed neutrons do not appear until about 13 seconds"
   * — this set's mean delay, sum(beta_i/lambda_i)/beta, computes to 13.04 s.
   * History: shipped "[sourced] typical PWR value" ("typical" is not a source — #488 C7.3),
   * retagged [recalled] at the audit, sourced now. Ginna ch15's 0.49 %/0.43 % remain what
   * they are: BOUNDING licensing values, not group data. */
  var DELAYED = {
    kind:     '[sourced] DOE-HDBK-1019/1-93 Table 3; WTSM 2.1 (ML11223A207) aggregates',
    beta_i:   [0.000215, 0.001424, 0.001274, 0.002568, 0.000748, 0.000273],
    lambda_i: [0.0124,   0.0305,   0.111,    0.301,    1.14,     3.01],
    beta:     0.006502,
    /* PROMPT NEUTRON GENERATION TIME — the REAL one, [recalled] like the groups above, and the
     * whole reason this file integrates analytically. `PWR2_PHYSICS.md` §15 measures with
     * 2.0e-5 s. */
    Lambda:   2.0e-5
  };

  /* SIX DECAY-HEAT GROUPS — [sourced]. The slowest of the four below was split in three on 2026-12-26 (#863), its total kept, so
   * the equilibrium fraction and every steady state stand. With four, the model was 74 % under the source ten days after a trip
   * and made nothing at 30 days. The three are a minimax fit: the old model to 28 h (within 1.4 %), then the same two sources
   * to 90 days: ANS 5.1-1971, WCAP-16009 (ML050910161) Table 8-3, "0.1 seconds to 2 x 10^8 seconds", without its 20 %, for
   * fuel that ran 1.18e8 s (the irradiation time of the PWR assembly in ML021720702), plus U-239 and Np-239.
   * PERCENT OF RATED, and against that source (against endless irradiation up to 28 h, as before):
   *   1 h 1.443 (-1 %) | 10 h 0.808 (+1) | 28 h 0.632 (+5) | 72 h 0.429 (+10) | 100 h 0.356 (+5) | 240 h 0.223 (-2) |
   *   30 d 0.149 (+1) | 60 d 0.100 (+2) | 90 d 0.077 (-4).   DO NOT QUOTE PAST 90 DAYS.
   * The history of the first three and of the slow group's total: this block is already provenance-complete: a documented
   * least-squares fit to ANSI/ANS 5.1-1971 fission products (NRC ML050910161 Table 8-3) plus an
   * actinide power law (ML021720702), divided by the 1.2 Appendix-K licensing margin. Fit window
   * 1 s - 1e5 s, 4.86 % max relative error.
   * Sum = 0.06248 = f0, the equilibrium decay fraction — and f0 is what makes the power split
   * below identically consistent at steady state. Ported unchanged. */
  var DECAY = {
    H0:     [0.0268319,  0.0193747,   0.00772324,   0.00597980,  0.00179550, 0.00077507],
    lambda: [0.0303948,  0.00130630,  0.0000794659, 0.000004476, 3.2932e-7,  2.7328e-8]
  };
  var NH = DECAY.H0.length;
  function decaySum(H) { var s = 0; for (var j = 0; j < NH; j++) s += H[j]; return s; }
  function f0() { return decaySum(DECAY.H0); }

  /* IODINE / XENON — the decay constants are physical and [sourced]; the yields are standard
   * fission-product data. lambda_I = ln2/6.57 h, lambda_X = ln2/9.21 h. */
  var XENON = {
    gamma_I:  0.061,
    gamma_X:  0.003,
    lambda_I: 2.87e-5,     // s^-1  [sourced] I-135 half-life 6.57 h
    lambda_X: 2.09e-5,     // s^-1  [sourced] Xe-135 half-life 9.21 h
    /* BURNOUT AT RATED FLUX, SOLVED from a sourced pair (#866, 2026-12-10). NRC HRTD ML11216A094
     * lists, for a Westinghouse plant, "5. Xenon Reactivity (BOL)  Equilibrium at 100% power:
     * -2741 pcm  Peak following reactor trip: -5200 pcm" — the peak is 1.897x equilibrium. With
     * the yields and decay constants above fixed, that ratio has ONE unknown, and this is its
     * root: 189.5 % at 8.5 h after a trip, back through equilibrium at 26.6 h. It was the first
     * engine's 2.0e-5 placeholder: 113.6 % at 4.8 h.
     * Cross-check, not used: over DOE-HDBK-1019/2-93's "2.6 x 10^6 barns" it is a flux of
     * 3.0e13 n/cm2-s, under that book's "limited to flux levels of about 5 x 10^13". */
    sigma_phi: 7.9e-5      // s^-1
  };

  /* MODERATOR — [sourced]. A least-squares fit to THREE MEASURED BEAVRS / Watts Bar Unit 1 hot
   * zero-power isothermal temperature coefficients (OSTI 1991715 Table IV): ARO 975 ppm at
   * -1.75 pcm/degF, D-in 902 ppm at -4.65, C-in 810 ppm at -8.01.
   *
   * NOTE ON PROVENANCE: the old engine's config marks this block `[tune]`. That marker is STALE —
   * it labels a paragraph that two later rulings overturned, and the two constants below are the
   * fit, not a tuning. Relabelled `[sourced]` here on that basis. */
  var MOD = {
    boron_zero_ppm:   986.0,     // ppm at which moderator feedback is driven to zero
    anchor_pcm_per_F: -31.43,    // at the anchor temperature, zero boron
    anchor_temp_F:    500.0,
    /* THE CALIBRATION STATE (2026-08-26): the anchor is transposed into dk/k per kg/m3 ONCE, at
     * the anchor temperature and the BEAVRS/Watts Bar HZP pressure (= HZP.P_mpa below; a gate
     * ties them). It used to be whatever pressure the first caller happened to pass. */
    cal_T_c:  260.0,             // = anchor_temp_F
    cal_P_mpa: 15.5,
    /* THE ENVELOPE — [sourced]. Ginna UFSAR ch15 (ML20339A101): "a maximum moderator temperature
     * coefficient (MTC) of +5 pcm/F was [assumed]" (:69); "MTC, pcm/F 5.0 (< 70% RTP)" (:884);
     * "A positive moderator temperature coefficient of +5.0 pcm/degF at zero power is used"
     * (:5183). The boron factor (1 - B/boron_zero_ppm) is a straight-line FIT through three
     * measured points at 810-975 ppm; past 986 it goes negative without bound and by 2,271 ppm
     * (RWST water in a drained loop) both density terms had inverted. It is now FLOORED where the
     * local MTC would exceed +5 pcm/degF at envelope_T_c — WTSM 2.1 §2.1.6.2 (ML11223A207:903):
     * "At boric acid concentrations greater than approximately 1400 ppm, the MTC is positive" —
     * a bounded sign change, which is what the source describes and the line did not have.
     * THE NEGATIVE SIDE IS RECORDED, NOT APPLIED: :5621 "A maximum negative moderator coefficient
     * of -35 pcm/degF is assumed". The fit's own zero-boron intercept is -37.3 pcm/degF at 557
     * degF; the local MTC exceeds 35 only below ~175 ppm at 300 degC rising to ~460 ppm at 330
     * degC — a dilution-accident regime no initial condition occupies (HZP 719, HFP ~700, Mode 4
     * 999 ppm). Flooring it would halve the sourced anchor at 0 ppm. [open], with the numbers. */
    mtc_max_pcm_per_F: 5.0,
    envelope_T_c: 330.0,         // the hot end of the acceptance sweep (T_sat(15.5) = 344.8)
    /* ---- WHERE THE FIT STOPS (#868, 2026-12-10) --------------------------------------------
     * The three BEAVRS points sit at ONE temperature (557 degF / 291.67 degC) and end at 975 ppm.
     * Both ends were extrapolated, and both ends were wrong:
     *
     * COLD. The fit's boron half is K/986 = 0.0376 pcm per ppm per kg/m3; the water is ~300 kg/m3
     *   denser cold, so it added 11.3 pcm/ppm to the direct 10 and the plant carried 21.3 pcm/ppm
     *   at 122 degF. Boron dissolved in the water can gain no more than the water does (x 1.39,
     *   13.9 pcm/ppm), and the anchor plant publishes LESS: Ginna UFSAR 15.4.4.4.8.1 (ML20339A101)
     *   "Boron worth at cold shutdown is 90 ppm/(% delta k)/k" = 11.1 pcm/ppm. The three BEAVRS
     *   points were taken at three ROD positions as well (all out, D in, C in), so part of what the
     *   fit calls boron is rods — harmless at the fit's own state, not 300 kg/m3 away from it.
     *   So the boron half grows with density in full down to `cold_T_c`, this plant's no-load Tavg
     *   and the coldest state it goes critical in (worth 11.4), and colder than that it saturates
     *   over `cold_span_kgm3`, topping out near 13: between Ginna's 11.1 and the 13.9 ceiling.
     *   The span is the coefficient's, not the worth's: 40 gives -8.3 pcm/degF at 500 degF and
     *   500 ppm and -13.7 at 0 ppm, where WTSM 2.1 §2.1.6.2 (ML11223A207) reads off its Fig 2.1-8
     *   "an initial temperature of 500 F, a 1 F increase adds -8 pcm" and "using the 0 ppm curve ...
     *   -17 pcm"; the extrapolated fit had -15 at 500 ppm.
     *   ⚠ THE PRICE, at high boron: at 920 ppm the coefficient now STRENGTHENS as the plant cools
     *   below no-load, -2.5 / -3.8 / -3.9 pcm/degF at 547 / 500 / 480 degF (was -2.5 / -2.1 / -2.0),
     *   because g(B) slides from 0.067 toward g(838) = 0.150. The figure's curves weaken cold. Disclosed, not re-fitted (PWR2_VALIDATION §138).
     *   A shorter span reads nearer Ginna and flattens that coefficient. No full-power or
     *   hot-standby state moves.
     * Well below that the moderator coefficient no longer depends on boron, so it takes the value
     *   at `cold_boron_ppm`: 838 ppm, where the cold plant is critical on its shutdown bank.
     *   Chosen so the cold shutdown and Mode 4 boron do not move; [derived], a declared choice.
     * HIGH BORON. The floor above was a hard corner at B_cap, so the density half of the worth
     *   vanished in one step at 1,061 ppm: 21.3 -> 10.0 pcm/ppm cold, 11.4 -> 10.0 hot, inside a
     *   normal boration. Past the last measured point the line now bends into the floor. */
    cold_T_c:       286.11,      // 547 degF, Ginna's no-load Tavg
    cold_span_kgm3: 40.0,        // kg/m3
    cold_boron_ppm: 838.0,
    fit_top_ppm:    975.0        // the highest-boron BEAVRS point
  };

  /* BORON — [sourced]. 10 pcm/ppm, verbatim and independently in TWO NRC primaries, one of them
   * this plant's anchor:
   *
   *   Ginna TS Bases (ML20339A221):        "If a boron worth of 10 pcm/ppm is assumed, this
   *   NUREG-1431 Rev 4 Vol 2 (ML12100A228)  combination of parameters will increase the SDM by
   *                                         1% k/k."
   *
   * HONEST CAVEAT: both say "is ASSUMED". It is a bounding figure used in a shutdown-margin
   * calculation, not a measured differential worth for a specific core — Ginna's own bases note
   * that the fuel vendor "does not utilize the measured differential boron worth for design
   * validation". So it is sourced as a DESIGN-BASIS number and should not be quoted as a
   * measurement. It is the right magnitude and it is citable, which is more than recall gives.
   *
   * ⚠ THIS TERM WAS MISSING, AND THE FILE'S OWN COMMENT SAID SO. `moderatorReactivity` carries the
   * note "BORON APPEARS TWICE and porting one half is wrong: the direct worth term, and the
   * density coupling inside the moderator term" — and only the density coupling was implemented.
   * MEASURED before the fix: at the reference temperature, where the plant actually operates,
   * boron changed reactivity by 0.00 pcm at 0, 500, 975 AND 2000 ppm. Boron was inert. Away from
   * the reference the apparent worth was -0.98 pcm/ppm, a tenth of the real figure, and it was an
   * artifact of the moderator coefficient's boron dependence rather than boron worth at all.
   *
   * The kinetics gate scored 50/50 with 25/25 mutations against that. IT COULD NOT HAVE CAUGHT IT:
   * mutation testing perturbs code that EXISTS, and this was a missing term. HR10, exactly. */
  var BORON = {
    worth_per_ppm: 1.0e-4,       /* 10 pcm/ppm */
    src: 'ML20339A221 (Ginna TS Bases) and ML12100A228 (NUREG-1431 Rev 4 Vol 2 Bases), both ' +
         '"If a boron worth of 10 pcm/ppm is assumed" — a design-basis figure, not a measurement'
  };

  /* THE HZP CRITICAL-BORON ANCHOR — the one real startup measurement this engine is pinned to.
   * BEAVRS / Watts Bar Unit 1 Cycle 1 HZP physics tests (OSTI 1991715): ARO critical boron
   * 975 ppm at BOL with zero xenon, measured at the WBN HZP temperature of 557 degF = 291.67 degC.
   *
   * ⚠ THE QUOTE TEMPERATURE IS WATTS BAR'S, NOT THIS PLANT'S. They are different numbers and
   * conflating them is a real trap the first engine fell into and had to correct: it evaluated the
   * solve at its own then-anchor and only split the two when the Ginna re-anchor forced it. The
   * 975 ppm belongs to 291.67 degC; this plant's own no-load anchor is a separate quantity and the
   * initial conditions trim against that instead. */
  var HZP = { boron_ppm: 975.0, temp_c: 291.67, P_mpa: 15.5,
              src: 'BEAVRS / Watts Bar U1 Cycle 1 HZP physics tests, OSTI 1991715' };

  /* THE FEEDBACK REFERENCES. Both feedbacks are zero at these by construction, so they are
   * perturbative about the rated condition rather than absolute.
   *
   * ⚠ THE FUEL REFERENCE IS DERIVED, AND IT MOVED — TWICE. It was 693 degC, inherited from the
   * first engine, whose fuel rise came out of two `[tune]` constants. pwr2_fuel.js derives the
   * rise from sourced rod geometry and a real resistance stack: 581.8 degC at an early h_gap,
   * 684.2 degC at the solved h_gap of 3000 that ships (this comment quoted 581.8 for a day
   * after the solve moved — audit #488 A1.5). Doppler is perturbative about this number, so a
   * stale reference injects alpha_D * (T_fuel - T_ref) AT FULL POWER out of nothing at all.
   *
   * This is `pwr2_fuel.steadyFuelTemp(geom, rated_kW, T_mod_ref)`. It is written here as a literal
   * rather than imported so that Layer 5 files stay independent of each other — but it is a DERIVED
   * value with a computation behind it, and the fuel gate pins the two together so they cannot
   * drift apart silently. RE-DERIVE IT if the resistance stack or the pellet split moves. */
  var DEFAULT_T_FUEL_REF = 684.2;   /* [derived] pwr2_fuel.steadyFuelTemp at 300 MWt, 304.5 degC */
  var DEFAULT_T_MOD_REF  = 304.5;   /* rated Tavg */

  /* ROD WORTH — [sourced] WTSM 2.2 (ML11216A051) Table 2.2-1. Already sourced in the old engine's
   * comment and mis-marked `[tune]`; relabelled on the strength of that citation. */
  var RODS = {
    worth_control:  0.04068,
    worth_shutdown: 0.03676,
    /* THE BANK SCALE — how many steps of travel the two banks have (#602 phase 1).
     *
     * ⚠ IT LIVES HERE BECAUSE IT IS ONE OBJECT WITH THE WORTHS. Total worth, travel and curve
     * shape are not three independent numbers: the DIFFERENTIAL worth an operator feels is
     * worth x curve / steps, and moving any one of them without re-solving the other two is
     * how this plant came to carry 36.6 pcm/step against a sourced 4-12 band. Same discipline
     * as the pressurizer's level triple — touch one, re-solve the set.
     *
     * ⚠ AND IT WAS 22 BARE LITERALS BEFORE THIS. `200` appeared ten times in pwr2_engine.js
     * (the rod-insertion-limit percent-to-steps map, the initial conditions, BOTH target
     * clamps, the scram insertion profile for each bank, the runaway cap, the rod-limit margin
     * default) and twelve times in pwr2_shell.js, several of them indistinguishable at a glance
     * from an unrelated 200. Measured: a harness that patched three of them and missed the
     * target clamp held the bank at 200 of a demanded 627 and reported "never critical" for
     * three plants in a row — a number that reads as a plant parameter but is really a
     * coincidence twenty-two files-worth of code agree on. Read it through a function, never
     * copy it: a consumer that captures it at load cannot follow a change. */
    max_steps:      627,
    /* ---- THE S-CURVE FLATTENING IS BANK OVERLAP (#602 phase 2) [derived, from sourced] ----
     *
     * ⚠ THIS WAS TAGGED "NOT sourced and NOT physics — a feel adjustment the owner made for
     * low-power startup", at 0.8. It is neither a feel knob nor unsourced: it is the shape a
     * FOUR-BANK OVERLAP PROGRAM has, and the sources fix its value.
     *
     * A real Westinghouse plant does not withdraw one bank. WTSM 8.1 §8.1.5.4 (ML11223A252):
     * bank A to 131 steps, B released, both in unison to *"231 steps on control bank A or 231
     * counts on the BOU"*, B on to *"131 steps on bank B or 262 counts on the BOU"*, and so on.
     * Built that curve — four banks of `worth_control / 4`, 231 steps each, each on the PHYSICAL
     * cosine-flux S-curve (K = 1), stepped through that program — and differentiated it:
     *
     *     min 0.00   mean 6.49   PEAK 8.81 pcm/step   peak/mean = 1.36
     *
     * OVERLAP FLATTENS THE SUM, because one bank sits at its differential peak while its
     * neighbour is at its toe. A lone bank gives peak/mean = 2.00; the overlapped set gives 1.36.
     * For `scruve` below, peak/mean is exactly 1 + K. So the overlapped set NAMES this constant.
     *
     * At 0.36 over `max_steps` the whole profile is 4.15 - 8.83 pcm/step, inside the sourced
     * 4-12 band (NRC HRTD WAT 05 ML11216A094), and it reproduces the true overlapped curve to
     * within 0.02 pcm/step.
     *
     * DECLARED SIMPLIFICATION: the real overlapped curve is SCALLOPED — it dips at each bank
     * handover — and one `scruve` is smooth. The envelope matches; the ripple does not. */
    curve_flatten:  0.36
  };

  /* ================================================================ ⚠ OPEN CONSTANTS
   * STRUCTURALLY SEPARATE so they cannot be mistaken for the sourced set above. Each carries the
   * old engine's `[tune]` value as a PLACEHOLDER ONLY. `[tune]` does not exist in PWR2 — these are
   * the residue of the port and the evidence pass owed on them is a tracked work item.
   *
   * The gate asserts this object is non-empty and that every entry is flagged, so the gap cannot be
   * quietly forgotten: when the pass lands, entries move UP into the sourced blocks and the count
   * falls. A green gate with items still here means "known incomplete", not "fine". */
  var OPEN = {
    alpha_D: {
      value: -2.5e-5,          // K^-1 -- the CHORD between the two Doppler anchors, NOT the coefficient
      why: 'DOPPLER, as a CHORD: (defect HZP -> HFP) / (T_ref - T_hzp). The term itself is now ' +
           'LOGARITHMIC in absolute fuel temperature (DOPPLER below, #768 owner ruling 2026-11-18 ' +
           '"Do 1."): a fit chosen because it reproduces the anchor plant\'s SOURCED Doppler-only ' +
           'power coefficient shape (Ginna UFSAR Table 15.0-5, ADAMS ML20339A101 / Table 4.2-4, ML20339A022; -12.0 + 0.045Q ' +
           'pcm/% at BOC). The 1/T law itself is not LWR-sourced (GEAP-3646, fast oxide: ' +
           '"approximately a 1/T variation"), so the entry stays OPEN.'
      /* WHY THE FORM CHANGED (#768, MEASURED 2026-11-18). Each IC's settled fuel temperature (full
       * stack, 10 min) turned into a Doppler-only power coefficient, every form forced through the
       * same two anchors, pcm per % power:
       *                    Ginna BOC (sourced)   linear (was)   1/sqrt(T)   1/T (now)
       *     0 -> 9.6 %          -11.8               -9.2          -10.5       -11.9
       *     9.6 -> 49.6 %       -10.7               -9.8          -10.4       -11.0
       *     49.6 -> 99.6 %       -8.6              -11.2          -10.5        -9.7
       * The linear form STRENGTHENED with power where the plant's own source weakens, because this
       * fuel model's rise per % power grows with power (3.7 -> 4.5 degC/%) and a constant
       * coefficient passed it straight through. Ginna's Doppler TEMPERATURE coefficient range,
       * "-0.91 -2.90" pcm/F (Table 15.0-5, BOC/EOC), holds the new one at operating temperature:
       * -1.83 pcm/F at HZP, -1.08 at the full-power reference. Cold, it is -3.2 pcm/F (50 degC
       * fuel) — outside a table quoted for operating states, and DECLARED as the law's
       * extrapolation. Ginna's BOC numbers are bounding "minimum feedback" values; the SHAPE is the
       * claim adopted, and the EOC row (-24.0 + 0.100Q) weakens with power the same way. */
    },
    xenon_worth: {
      value: 0.025,            // dk/k at full-power equilibrium
      why: 'Equilibrium xenon worth. ML11216A094 lists -2741 pcm (BOL); 2500 kept, moving it moves full-power boron.'
    },
    /* THE NEUTRON SOURCE (#536). Units: FRACTION OF RATED POWER PER SECOND — the same
     * normalisation P carries — so it scales with Lambda and is NOT portable between engines.
     *
     * THE DERIVATION, and only its last input is unsourced:
     *
     *   N_rated = nu * (P_rated / E_f) * Lambda            the rated neutron population
     *           = 2.43 * (300e6 W / 3.204e-11 J) * 2.0e-5 s
     *           = 2.43 * 9.3633e18 fissions/s * 2.0e-5 s   = 4.5506e14 neutrons
     *   S_norm  = S_installed / N_rated = 5.0e8 / 4.5506e14 = 1.0988e-6 /s
     *
     * nu = 2.43 and "roughly 200 MeV per fission" are BOTH WTSM 2.1 (ML11223A207 Table 2.1-2 at
     * :1653; :227 verbatim — "thus, the net energy available is 197 MeV, or roughly 200 MeV per
     * fission"). P_rated is this plant's own 300 MWt (pwr2_reactor's RATED_KW) — written here as
     * a literal so Layer 5 files stay independent of each other, exactly as DEFAULT_T_FUEL_REF
     * is, and the GATE ties the two modules together so they cannot drift apart silently.
     *
     * WHY 5.0e8 n/s AND NOT 1e8 OR 2e9 — a prototypicality test, not a preference. It is the
     * strength that leaves the SOURCED P-6 permissive (1.0e-10 A, Ginna TS Bases;
     * `pwr2_protection`'s P6.amps — CORRECTED from 5e-11 at #642, where the marker turned out to
     * be on the wrong sentence of the right document) UNMET at hot standby — the plant reads
     * 1.61e-11 A there — and brings it in at -171 pcm, bank 184/627, partway up the control bank,
     * which is where a real startup meets it. At 2e9 n/s the plant sits over P-6 before the
     * operator has touched a rod; at 1e8 the shutdown indication is a fifth of a count per second.
     * ⚠ RE-MEASURED WHEN P-6 MOVED, because this is the argument the strength rests on: the
     * margin under P-6 at hot standby went from 3.1x to 6.2x, so the correction widens the test
     * and 5.0e8 n/s remains the answer. (At the old value: -355 pcm, bank 157/627.)
     *
     * WHAT IT OWES: an installed-source strength in n/s from a document. DOE-HDBK-1019/1-93
     * NP-02 gives Cf-252 at 2e12 n/s per GRAM and describes the Sb-Be startup sources, but no
     * corpus document gives an ASSEMBLY total or a core loading, so the total is not derivable
     * today (searched: neutron source / source range / cps / subcritical multiplication).
     * ⚠ AND ONE CONSTANT CANNOT CARRY BOTH REGIMES: NP-02's photoneutron source in a core that
     * HAS operated is orders larger than the installed one, which is why a tripped plant counts
     * higher than a fresh one. This is the fresh-core installed value. [declared] */
    source: {
      value: 1.0988e-6,          // fraction of rated per second
      installed_n_per_s: 5.0e8,  // the unsourced input — everything else above is cited
      N_rated: 4.5506e14,        // neutrons at rated power, from the derivation above
      why: 'NEUTRON SOURCE. The DERIVATION is sourced (WTSM 2.1: nu = 2.43, ~200 MeV/fission; ' +
           'N_rated = nu * P_rated/E_f * Lambda) and only the installed source STRENGTH is not — ' +
           'no corpus document gives an assembly total or a core loading. Owes that figure.'
    }
  };

  /* THE DOPPLER TERM (#768). rho_D(T) = A * ln(T_K / T_ref_K): a coefficient dRho/dT = A / T_K that
   * weakens with absolute fuel temperature. A is DERIVED so the term passes through BOTH anchors the
   * linear form did — hot zero power (fuel = moderator, HZP.temp_c) and the full-power reference —
   * so the HZP -> HFP defect, rho_excess's HZP solve and pwr2_fuel's h_gap solve against the sourced
   * 1000 pcm defect are all unchanged BY CONSTRUCTION. Only the curvature between and beyond them
   * moved. The reference only adds a constant (ln T - ln T_ref), so the 17 degC by which the plant's
   * full-power fuel sits above DEFAULT_T_FUEL_REF is still absorbed by the IC boron trim. */
  var DOPPLER = (function () {
    var K0 = 273.15, Th = HZP.temp_c, Tr = DEFAULT_T_FUEL_REF;
    var A = OPEN.alpha_D.value * (Tr - Th) / Math.log((Tr + K0) / (Th + K0));
    return { A: A, T_hzp_c: Th, T_ref_c: Tr, K0: K0 };
  })();
  function dopplerReactivity(T_fuel_c, T_ref_c) {
    return DOPPLER.A * Math.log((T_fuel_c + DOPPLER.K0) / (T_ref_c + DOPPLER.K0));
  }

  /* ================================================================ THE ANALYTIC ADVANCE */

  /* Power + six precursors + THE AUGMENTED CONSTANT. The eighth state is the literal 1 that
   * carries the neutron source through the matrix exponential — see `advance`. Its row is all
   * zeros, so it propagates as itself and the block-triangular exponential returns the affine
   * solution in one call. It was 7 until #536. */
  var N = 8;

  /* SCRATCH BUFFERS, ALLOCATED ONCE. The first version allocated a fresh Float64Array inside
   * matmul, which runs ~25 times per exponential and twice per plant step: measured 31.7 us per
   * advance() call, which made a 300 s scram probe take 525 s of wall clock. Preallocating is not a
   * micro-optimisation here — it is the difference between an engine that can run a transient and
   * one that cannot. Single-threaded and non-reentrant by construction, like every other layer. */
  var _M1 = new Float64Array(N * N), _M2 = new Float64Array(N * N),
      _E  = new Float64Array(N * N), _T = new Float64Array(N * N),
      _A  = new Float64Array(N * N), _v = new Float64Array(N), _o = new Float64Array(N);

  function matmulInto(A, B, C) {
    var i, k;
    for (i = 0; i < N * N; i++) C[i] = 0;
    for (i = 0; i < N; i++) {
      for (k = 0; k < N; k++) {
        var a = A[i * N + k];
        if (a === 0) continue;
        var ci = i * N, bk = k * N;                      /* the row written out for N = 8 */
        C[ci] += a * B[bk]; C[ci + 1] += a * B[bk + 1]; C[ci + 2] += a * B[bk + 2]; C[ci + 3] += a * B[bk + 3];
        C[ci + 4] += a * B[bk + 4]; C[ci + 5] += a * B[bk + 5]; C[ci + 6] += a * B[bk + 6]; C[ci + 7] += a * B[bk + 7];
      }
    }
    return C;
  }

  /* Matrix exponential by SCALING AND SQUARING with a Taylor core, writing into `out`.
   * §15 notes scaling-and-squaring is "ample" here — 7x7, and the norm is bounded by the prompt
   * eigenvalue. After scaling to a norm <= 0.5 the Taylor series converges to double precision in
   * far fewer than 18 terms; 12 is measured to be exact to 1e-16 at this norm and is what runs. */
  function expmInto(A, out) {
    var nrm = 0, i, j, q;
    for (i = 0; i < N; i++) {
      var r = 0;
      for (j = 0; j < N; j++) r += Math.abs(A[i * N + j]);
      if (r > nrm) nrm = r;
    }
    /* ⚠ A NON-FINITE NORM MUST NOT HANG THE PROCESS, AND THE FIRST VERSION DID.
     * `Math.log2(Infinity / 0.5)` is Infinity, so `sPow` became Infinity and the squaring loop
     * below never terminated. Measured: the gate locked with no output and no error.
     *
     * This is reachable physics, not a pathological input. A prompt-supercritical excursion — a
     * rod ejection, a dilution accident — drives power toward Infinity in a few steps at the real
     * Lambda, reactivity follows it, and the matrix inherits it. **A HANG IS WORSE THAN A WRONG
     * ANSWER**: a wrong answer reaches a check, a hang reaches nobody. So a non-finite input
     * returns NaN, which propagates visibly, and a merely enormous one is clamped to a squaring
     * count that terminates. */
    if (!isFinite(nrm)) {
      for (q = 0; q < N * N; q++) out[q] = NaN;
      return out;
    }
    var sPow = nrm > 0.5 ? Math.ceil(Math.log2(nrm / 0.5)) : 0;
    if (!(sPow >= 0)) sPow = 0;
    if (sPow > 64) sPow = 64;    /* 2^64 scaling is far past any physical reactivity */
    var sc = Math.pow(2, -sPow);
    for (q = 0; q < N * N; q++) _M1[q] = A[q] * sc;
    for (q = 0; q < N * N; q++) { out[q] = 0; _T[q] = 0; }
    for (var d = 0; d < N; d++) { out[d * N + d] = 1; _T[d * N + d] = 1; }
    /* THE TAYLOR CORE, WITH THE MATRIX'S KNOWN ZEROS LEFT OUT. `advance` builds an ARROW: row 0 is full, rows 1..6
     * hold column 0 and the diagonal, row 7 is empty. The general product added a * 0 for the rest, which changes no
     * bit while everything is finite. Any other shape, and a norm past 2^64, takes the general product. */
    var arrow = nrm < 1e19, t0, tk;
    for (i = 1; i < N && arrow; i++) for (j = 1; j < N; j++) if (_M1[i * N + j] !== 0 && (i !== j || i === N - 1)) { arrow = false; break; }
    if (_M1[(N - 1) * N] !== 0) arrow = false;
    for (var k = 1; k <= 12; k++) {
      if (arrow) {
        for (i = 0; i < N - 1; i++) {                    /* the last row of every power is zero */
          var o = i * N, c0;
          t0 = _T[o]; c0 = 0 + t0 * _M1[0];
          for (j = 1; j < N - 1; j++) {
            tk = _T[o + j];
            c0 += tk * _M1[j * N];
            _M2[o + j] = 0 + t0 * _M1[j] + tk * _M1[j * N + j];
          }
          _M2[o] = c0; _M2[o + N - 1] = 0 + t0 * _M1[N - 1];
        }
        for (j = 0; j < N; j++) _M2[(N - 1) * N + j] = 0;
      } else matmulInto(_T, _M1, _M2);
      for (q = 0; q < N * N; q++) { tk = _M2[q] / k; _T[q] = tk; out[q] += tk; }
    }
    for (var p = 0; p < sPow; p++) { matmulInto(out, out, _M2); out.set(_M2); }
    return out;
  }

  /* Kept as the allocating form for callers and gates that want a plain matrix. */
  function expm(A) {
    var out = new Float64Array(N * N);
    var copy = new Float64Array(N * N);
    for (var q = 0; q < N * N; q++) copy[q] = A[q];
    expmInto(copy, out);
    var r = new Float64Array(N * N);
    for (var z = 0; z < N * N; z++) r[z] = out[z];
    return r;
  }

  /* Advance (P, C[6]) exactly over dt with rho held constant, WITH the neutron source.
   *
   * `S` DEFAULTS TO THE PLANT'S OWN CONSTANT, so production behaviour is right without a caller
   * remembering it; a caller that wants the bare homogeneous propagator — the gate's
   * pure-integrator contrast — passes 0 EXPLICITLY. That split is deliberate. The INTEGRATOR
   * claim ("analytic holds a critical reactor critical, exactly") is a statement about the
   * solver and has to stay testable at 1e-9 after the source landed; the PLANT's answer is that
   * an exactly critical reactor with a source CREEPS, at a rate the source sets. Both are true
   * and they are different claims, so the gate asserts both rather than widening a band.
   *
   * THE AUGMENTATION. dx/dt = A·x + b is affine, so x(dt) = e^{A·dt}·x0 + ∫e^{A·s}ds·b. Writing
   * the state as [P, C1..C6, 1] and putting b in the last column makes ONE exponential return
   * both halves, and the zero bottom row means the eighth component comes back exactly 1 — which
   * the gate asserts, because a drifting augmented variable would scale the source silently. */
  function advance(P, C, rho, dt, S) {
    var i, q;
    if (S === undefined) S = OPEN.source.value;
    for (q = 0; q < N * N; q++) _A[q] = 0;
    _A[0] = (rho - DELAYED.beta) / DELAYED.Lambda;
    for (i = 0; i < 6; i++) {
      _A[0 * N + (1 + i)] = DELAYED.lambda_i[i];
      _A[(1 + i) * N + 0] = DELAYED.beta_i[i] / DELAYED.Lambda;
      _A[(1 + i) * N + (1 + i)] = -DELAYED.lambda_i[i];
    }
    _A[0 * N + (N - 1)] = S;      /* the source, into the power equation and nothing else */
    for (q = 0; q < N * N; q++) _A[q] *= dt;
    expmInto(_A, _E);
    _v[0] = P;
    for (i = 0; i < 6; i++) _v[1 + i] = C[i];
    _v[N - 1] = 1;                /* the augmented constant */
    for (var r = 0; r < N; r++) {
      var acc = 0;
      for (var c = 0; c < N; c++) acc += _E[r * N + c] * _v[c];
      _o[r] = acc;
    }
    return { P: Math.max(0, _o[0]), C: [_o[1], _o[2], _o[3], _o[4], _o[5], _o[6]],
             /* REPORTED so the augmentation can be checked rather than trusted. */
             one: _o[N - 1] };
  }

  /* sourceLevel(rho) — the equilibrium a source-held subcritical core settles at: N = S/(1-Keff)
   * (WTSM 2.1 §2.1.10) in this file's normalisation, P_eq = S·Lambda/(-rho).
   *
   * EXPORTED because the engine's subcritical initial conditions must be BUILT at it rather than
   * left to ring down to it over five minutes — the settled-construction rule (#502), and the
   * ICS header's own stated convention. NaN at or above critical, where there is no equilibrium:
   * the caller has asked a question with no answer and must not get a plausible number back. */
  function sourceLevel(rho, S) {
    if (S === undefined) S = OPEN.source.value;
    if (!(rho < 0)) return NaN;
    return S * DELAYED.Lambda / (-rho);
  }

  /* ================================================================ REACTIVITY */

  /* liqRho(T_c, P_mpa) — the density of LIQUID water at (T, P): Layer 0's own compressed-liquid
   * form (rho_l_sat with the bulk-modulus correction, the unbranched W.rho_l convention) on the
   * tabulated saturation line. THE WHOLE POINT is the word LIQUID: the moderator's temperature
   * term compares the water the core has against liquid at the reference temperature, and
   * reconstructing either through an enthalpy round trip handed it a two-phase mixture below
   * 9.145 MPa (the header's defect 1). A leg average above T_sat extrapolates the liquid branch
   * — bounded, and negative in direction while the factor is positive; declared. */
  function liqRho(T_c, P_mpa) {
    var T = T_c < W.LIMITS.T_MIN ? W.LIMITS.T_MIN : (T_c > W.LIMITS.T_MAX ? W.LIMITS.T_MAX : T_c);
    return W.rho_l_sat(T) * (1 + (P_mpa - PSAT(T)) / W.bulk_modulus(T));
  }

  /* Moderator coefficient, calibrated ONCE against the sourced anchor at the anchor's OWN state
   * (MOD.cal_T_c, MOD.cal_P_mpa) — the old engine differentiated its own cubic fit; this
   * differentiates Layer 0 — and the envelope floor on the boron factor, in the same pass. */
  var _cal = null;
  function calibrate() {
    if (_cal !== null) return _cal;
    var Ta = MOD.cal_T_c, P = MOD.cal_P_mpa, e = 0.5;
    var dRhodT = (liqRho(Ta + e, P) - liqRho(Ta - e, P)) / (2 * e);            /* kg/m3 per degC */
    var K = (MOD.anchor_pcm_per_F * 9 / 5 * 1e-5) / dRhodT;                     /* dk/k per kg/m3 */
    var dRhoEnv = (liqRho(MOD.envelope_T_c + e, P) - liqRho(MOD.envelope_T_c - e, P)) / (2 * e);
    /* K * g * dRho/dT (per degC) must stay <= +mtc_max (per degF -> x 9/5 per degC) at the hot
     * end of the envelope; dRho/dT < 0, so the bound is a FLOOR on g */
    var g_min = -(MOD.mtc_max_pcm_per_F * 9 / 5 * 1e-5) / (K * Math.abs(dRhoEnv));
    _cal = { K: K, g_min: g_min, B_cap: MOD.boron_zero_ppm * (1 - g_min) };
    return _cal;
  }
  function modCoeff() { return calibrate().K; }              /* the argument it once took is ignored */
  function calibration() { return calibrate(); }
  /* The fit, 1 - B/986, up to its last measured point; past it an exponential into the envelope
   * floor g_min (about -0.076). Slope-continuous at the join, so the boron worth has no step (#868). */
  function boronFactor(B_ppm) {
    var g = 1 - B_ppm / MOD.boron_zero_ppm;
    if (B_ppm <= MOD.fit_top_ppm) return g;
    var gm = calibrate().g_min, span = (1 - MOD.fit_top_ppm / MOD.boron_zero_ppm) - gm;
    return gm + span * Math.exp((MOD.fit_top_ppm - B_ppm) / (MOD.boron_zero_ppm * span));
  }

  /* BORON APPEARS TWICE and porting one half is wrong: the direct worth term, and the density
   * coupling inside the moderator term. Their sum is the differential worth an operator sees, and
   * it is larger cold than at power (13 pcm/ppm against 10, #868). The reference is LIQUID at T_ref at the CURRENT pressure. */
  function moderatorReactivity(T_c, T_ref_c, B_ppm, P_mpa) {
    var D = liqRho(T_c, P_mpa), D_ref = liqRho(T_ref_c, P_mpa);
    if (T_c >= MOD.cold_T_c) return modCoeff() * boronFactor(B_ppm) * (D - D_ref);
    /* colder than no-load the boron half saturates, so the worth tops out near 13 pcm/ppm (#868) */
    var D_cold = liqRho(MOD.cold_T_c, P_mpa), L = MOD.cold_span_kgm3, g_cold = boronFactor(MOD.cold_boron_ppm);
    return modCoeff() * (boronFactor(B_ppm) * (D_cold - D_ref) + g_cold * (D - D_cold) +
                         (boronFactor(B_ppm) - g_cold) * L * (1 - Math.exp((D_cold - D) / L)));
  }

  /* voidReactivity(h_core, P_mpa, B_ppm) — THE OTHER HALF OF THE DENSITY COUPLING, and it was
   * missing in exactly the way the direct boron term was.
   *
   * ⚠ THE FILE'S OWN HEADER OVERSTATED WHAT WAS BUILT. Line 42 claims *"PWR2's moderator
   * coefficient reads real density from L0, so the moderator feedback and the coolant it acts on
   * cannot disagree"*. That is true only while the coolant is SUBCOOLED LIQUID. `moderatorReactivity`
   * above takes a TEMPERATURE and reconstructs a density with `W.h_l(T, P)` — the liquid branch —
   * so it reports the density of liquid water at that temperature whether or not any liquid water
   * is there. A boiling core is invisible to it. There is no void coefficient.
   *
   * MEASURED, 0.005 m2 (50 cm2) break at full power, no ECCS: as the plant depressurises the
   * coolant follows saturation DOWN, so at t = 60 s the core node is at 241 degC and 92.5 % steam
   * while the moderator term sees "liquid water at 241 degC" — DENSER than the 304.5 degC
   * reference — and reports **+3433 pcm**. That is five times prompt critical. Power went from
   * 0.8 % to 4.7e+12 in ONE step and the fuel temperature followed it. **PWR2 had a positive
   * reactivity excursion on every large break**, which is the exact inverse of the defining safety
   * characteristic of an undermoderated PWR: voiding a PWR core shuts it down.
   *
   * THE FIX USES NO NEW CONSTANT. `modCoeff` already converts a density difference into
   * reactivity and is calibrated against the sourced BEAVRS/Watts Bar isothermal coefficients.
   * What was missing is not a coefficient but the DENSITY DEFICIT — the gap between the density
   * the moderator term ASSUMES and the density that is actually in the core:
   *
   *     rho_void = modCoeff * (1 - B/B0) * ( rho(h_core, P) - rho_l_sat(P) ),   0 if subcooled
   *
   * ⚠ IT IS IDENTICALLY ZERO ON A SUBCOOLED CORE, which is what makes it safe to add to a
   * calibrated reactivity balance. `rho_excess`, the critical-boron solve and every existing
   * single-phase gate are untouched BY CONSTRUCTION, not by re-tuning — the same discipline the
   * film coefficient was ruled to follow (owner ruling 2026-08-17, "pin at rated").
   *
   * ⚠ THE REFERENCE IS SATURATED LIQUID AT THE NODE'S PRESSURE, and the first version got this
   * wrong in a way that only showed up at the bottom of a blowdown. It differenced against
   * `rho(h_l(T(h_core), P), P)` — "liquid at the node's own temperature" — which is exact while
   * the node is subcooled and MEANINGLESS once it is not: `T_from_h` clamps a dry node to 800
   * degC, `h_l` then clamps that back to its own 358 degC liquid limit, and at 0.1 MPa the
   * resulting enthalpy is itself two-phase. MEASURED at the state that exposed it — 0.1 MPa,
   * quality 1.0, 0.2022 kg/m3 — the term reported **-7.6 pcm** where the physical deficit is
   * ~958 kg/m3, i.e. about -10,300 pcm. A void coefficient that switches itself off in a fully
   * voided core is worse than none, because it is invisible.
   *
   * Against saturated liquid the deficit is exactly `alpha * (rho_g - rho_f)` for a two-phase
   * node — the textbook definition of what voiding removes — it stays correct for a superheated
   * one, and the subcooled case is an EXACT branch returning zero rather than zero-to-roundoff.
   *
   * ⚠ AND IT IS A LARGE EXTRAPOLATION, DECLARED. The coefficient is fitted over a few degrees of
   * hot zero-power isothermal data, i.e. tens of kg/m3, and this applies it across a deficit of up
   * to ~958 kg/m3. The MAGNITUDE past a few hundred kg/m3 is therefore indicative, not predictive.
   * What survives the extrapolation is the SIGN and the ORDER: a fully voided core reads about
   * -11,500 pcm, so the reactor is held deeply subcritical by any plausible nonlinearity. The
   * alternative is not a better number, it is +3433 pcm and a prompt excursion.
   *
   * CORE NODE, not the leg average, deliberately: the coolant that moderates neutrons is the
   * coolant in the core, and a voided hot leg does not remove moderator from the fuel. The
   * TEMPERATURE term above keeps its leg average untouched.
   *
   * ⚠ "HELD DEEPLY SUBCRITICAL BY ANY PLAUSIBLE NONLINEARITY" WAS ONLY TRUE FOR THE BORON THE
   * TERM HAPPENED TO SEE (2026-08-26, #515 Build 3). The linear factor lumps TWO mechanisms:
   *   (i)  loss of MODERATION with density — always negative for an undermoderated lattice, at
   *        any boron: WTSM 2.1 §2.1.6.3 (ML11223A207:936) "The formation of voids in the core has
   *        the same effect as the temperature increase of the moderator";
   *   (ii) loss of BORON WORTH as the borated water leaves — positive, and BOUNDED by the worth
   *        that is present: (:938) "If the moderator is borated, the decrease in moderator
   *        density also reduces the boron concentration."
   * Written as one factor, (ii) scaled with the density deficit WITHOUT LIMIT and by 2,271 ppm
   * (RWST water, 2,500 ppm, landing in a drained loop) it overwhelmed (i): a dry core read
   * +44,143 pcm and a scrammed, poisoned plant went prompt-supercritical. The form now:
   *     rho_void = -K*deficit + min( w_B*B , (1 - g(B))*K*deficit )
   * — the moderation loss at the fit's own coupling, plus the boron-removed part at the fit's
   * coupling up to the boron worth actually held. THE IDENTITY THE GATE ASSERTS:
   *     rho_void + rho_bor <= -K*deficit   for every h, P, B
   * — boron can never make a voided core less subcritical than the unborated voided core. Inside
   * 810-975 ppm and at every deficit the cap does not bind, this is the previous expression
   * rearranged (the small-void coefficient at 700 ppm is unchanged: -71 pcm per % void). Above
   * ~1,061 ppm a small bounded POSITIVE void effect survives (WTSM :939-941, "void formation
   * could have a positive or negative effect on reactivity depending on ... boron concentration"),
   * peaking near +1,800 pcm at 2,500 ppm and half quality — covered ten times over by the direct
   * boron term, and [open] beyond small void (the envelope applied outside its stated condition). */
  function voidReactivity(h_core, P_mpa, B_ppm) {
    if (h_core === undefined || h_core === null || !isFinite(h_core)) return 0;
    if (h_core <= W.h_f(P_mpa)) return 0;        /* subcooled: no void, EXACTLY zero */
    var D_real = RHO_W(h_core, P_mpa);
    var D_liq  = W.rho_l_sat(W.T_sat(P_mpa));    /* what a liquid-full core would have */
    var deficit = D_liq - D_real;
    var K = modCoeff();
    var lost = (1 - boronFactor(B_ppm)) * K * deficit;     /* boron leaving with the water */
    var cap  = BORON.worth_per_ppm * B_ppm;                /* ...but no more than is there */
    return -K * deficit + (lost < cap ? lost : cap);
  }

  /* Integral rod worth: the classic sinusoid-corrected ramp. scruve(0)=0 and scruve(1)=1 for ANY K,
   * so the flattening changes only the mid-core differential peak, never total worth.
   * EXPORTED DELIBERATELY: the control layer schedules its rod-channel loop gain on the differential
   * worth, so dropping these breaks the gain schedule. The dependency runs control -> engine. */
  function scruve(pos, K) {
    if (K == null) K = 1;
    return pos - K * Math.sin(2 * Math.PI * pos) / (2 * Math.PI);
  }
  function scruveSlope(pos, K) {
    if (K == null) K = 1;
    return 1 - K * Math.cos(2 * Math.PI * pos);
  }
  function rodReactivity(groups) {
    var rho = 0;
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i], withdrawn = g.steps / g.max_steps;
      rho += -g.worth * scruve(1.0 - withdrawn, RODS.curve_flatten);
    }
    return rho;
  }

  /* ================================================================ STATE */

  function xenonEq(P) {
    var I_eq = XENON.gamma_I * P / XENON.lambda_I;
    return (XENON.lambda_I * I_eq + XENON.gamma_X * P) /
           (XENON.lambda_X + XENON.sigma_phi * P);
  }

  /* shutdownInventories(t_s) -> { I, X, H }: what a core that ran at full power until equilibrium holds t_s seconds after
   * the rods went in. The closed form of stepKinetics' own iodine, xenon and decay-heat equations at zero power, so the
   * decay heat and the xenon of a shutdown starting condition always belong to one operating history (#863). */
  function shutdownInventories(t_s) {
    var eI = Math.exp(-XENON.lambda_I * t_s), eX = Math.exp(-XENON.lambda_X * t_s);
    var I0 = XENON.gamma_I / XENON.lambda_I;
    return {
      I: I0 * eI,
      X: xenonEq(1.0) * eX + I0 * XENON.lambda_I / (XENON.lambda_I - XENON.lambda_X) * (eX - eI),
      H: DECAY.H0.map(function (h0, j) { return h0 * Math.exp(-DECAY.lambda[j] * t_s); })
    };
  }

  /* A save made before #866 carries X on the old burnout's scale. Keep its PERCENT of equilibrium, so
   * the reactivity it loads with is the one it saved; the rates are the new ones. */
  function migrateState(kin) {
    /* a save made before 2026-12-26 has four decay groups (#863): its slow one is shared out as the three stand at equilibrium,
     * so it loads with exactly the decay heat it saved */
    if (kin && kin.H && kin.H.length === 4) {
      var h4 = kin.H[3], tot = DECAY.H0[3] + DECAY.H0[4] + DECAY.H0[5];
      kin.H = kin.H.slice(0, 3).concat([h4 * DECAY.H0[3] / tot, h4 * DECAY.H0[4] / tot, h4 * DECAY.H0[5] / tot]);
    }
    var eq = xenonEq(1.0);
    if (!kin || !(kin.X_eq_full > 0) || Math.abs(kin.X_eq_full / eq - 1) < 1e-9) return;
    kin.X *= eq / kin.X_eq_full;
    kin.X_eq_full = eq;
  }

  function createKinetics(opts) {
    opts = opts || {};
    var P0 = opts.P === undefined ? 1.0 : opts.P;
    /* PRECURSORS START AT EQUILIBRIUM WITH P0, INCLUDING THE 1/Lambda SCALING. Get that convention
     * wrong and every initial condition jumps on the first step — the production term below is
     * beta_i/Lambda, so the equilibrium state must carry the matching 1/Lambda. */
    var C = [];
    for (var i = 0; i < 6; i++) {
      C.push((DELAYED.beta_i[i] / DELAYED.lambda_i[i]) * P0 / DELAYED.Lambda);
    }
    var H = [];
    for (var j = 0; j < NH; j++) H.push(DECAY.H0[j] * P0);
    return {
      P: P0,
      C: opts.C === undefined ? C : opts.C,
      H: opts.H === undefined ? H : opts.H,
      I: opts.I === undefined ? XENON.gamma_I * P0 / XENON.lambda_I : opts.I,
      X: opts.X === undefined ? xenonEq(P0) : opts.X,
      X_eq_full: xenonEq(1.0),          /* the FULL-POWER normaliser, fixed */
      /* Feedback references. Both feedbacks are zero at these by construction, so they are
       * perturbative about the reference condition rather than absolute. */
      T_fuel_ref_c: opts.T_fuel_ref_c === undefined ? DEFAULT_T_FUEL_REF : opts.T_fuel_ref_c,
      T_mod_ref_c:  opts.T_mod_ref_c  === undefined ? DEFAULT_T_MOD_REF  : opts.T_mod_ref_c,
      /* DEFAULTS TO THE SOLVE, not to zero. A zero default is a plant with ~9 750 pcm of
       * unopposed boron holddown that cannot be made critical at any boron concentration, which
       * is a silent way to ship a core that will not start up. */
      rho_excess:   opts.rho_excess === undefined
                      ? solveRhoExcess({ T_fuel_ref_c: opts.T_fuel_ref_c,
                                         T_mod_ref_c:  opts.T_mod_ref_c })
                      : opts.rho_excess,
      rho_last:     0,
      rho_valid:    false
    };
  }

  /* stepKinetics(kin, sys, dt, drivers) -> { power, Q_total_frac, rho, ... }
   *   drivers.fuelTemp_c  REQUIRED until pwr2_fuel.js exists. This file will NOT invent one.
   *   drivers.boron_ppm   lumped, from CVCS (owner ruling 2026-08-16)
   *   drivers.rodGroups   [{ steps, max_steps, worth }]
   *
   * rho is evaluated at the step MIDPOINT per §15's error analysis, which measured frozen-start-of-
   * step rho at 2.2e-1 relative error for a 0.1 dk/s ramp; a real scram is 0.016-0.024 dk/s. */
  function reactivity(kin, T_mod_c, T_fuel_c, B_ppm, rodGroups, P_mpa, h_core) {
    return sumTerms(reactivityTerms(kin, T_mod_c, T_fuel_c, B_ppm, rodGroups, P_mpa, h_core));
  }
  /* THE SUM, IN THE ORIGINAL ORDER OF ADDITION — floating-point addition is not associative, and
   * this order is the one every calibration and fixture was measured on (bit-identity, #950). */
  function sumTerms(t) {
    return t.excess + t.rods + t.doppler + t.moderator + t.void + t.boron + t.xenon;
  }
  /* reactivityTerms — the same terms `reactivity()` sums, each in dk/k, published so the board can
   * show the breakdown (#950). Pure: reads kin, writes nothing. */
  function reactivityTerms(kin, T_mod_c, T_fuel_c, B_ppm, rodGroups, P_mpa, h_core) {
    var rho_rods = rodGroups ? rodReactivity(rodGroups) : 0;
    var rho_dop  = dopplerReactivity(T_fuel_c, kin.T_fuel_ref_c);
    var rho_mod  = moderatorReactivity(T_mod_c, kin.T_mod_ref_c, B_ppm, P_mpa);
    /* THE VOID HALF of the density coupling. Omitted when the caller has no core enthalpy to
     * offer — `critical()` and `boronWorth()` are single-phase by definition — and zero to
     * roundoff whenever the core is subcooled, so it can never move a calibration. */
    var rho_void = voidReactivity(h_core, P_mpa, B_ppm);
    /* THE DIRECT BORON TERM — the half that was missing. Boron is a poison, so it is strictly
     * negative and it acts AT ANY TEMPERATURE, including the reference where the density coupling
     * above contributes exactly nothing. */
    var rho_bor  = -BORON.worth_per_ppm * B_ppm;
    var rho_xe   = -OPEN.xenon_worth.value * (kin.X / kin.X_eq_full);
    return { excess: kin.rho_excess, rods: rho_rods, doppler: rho_dop, moderator: rho_mod,
             void: rho_void, boron: rho_bor, xenon: rho_xe };
  }

  /* solveRhoExcess(opts) — rho_excess is a SOLVE, not a number, and this is the algebra.
   *
   * It has no direct observable, so it is whatever makes the plant critical at the one startup
   * condition we hold a real measurement for: all rods out, no xenon, 975 ppm, 291.67 degC. Set
   * rho = 0 there and everything else is known:
   *
   *   0 = rho_excess + 0(ARO) + alpha_D*(T - T_fuel_ref) + rho_mod(T, B) - worth*B + 0(no xenon)
   *
   * At zero power the fuel sits at the moderator temperature — there is no heat to drive a rise —
   * so the SAME T goes into both feedbacks.
   *
   * ⚠ RE-SOLVE IT whenever the Doppler coefficient, the moderator block, the boron worth or either
   * reference temperature moves. All four have moved in this port: the moderator coefficient now
   * reads real Layer 0 density, the boron term did not previously exist, and the fuel reference
   * came down from 693 to the value pwr2_fuel derives. A stale rho_excess is invisible — it just
   * puts the plant critical at the wrong boron. */
  function solveRhoExcess(opts) {
    opts = opts || {};
    var T      = opts.temp_c   === undefined ? HZP.temp_c   : opts.temp_c;
    var B      = opts.boron_ppm === undefined ? HZP.boron_ppm : opts.boron_ppm;
    var P      = opts.P_mpa    === undefined ? HZP.P_mpa    : opts.P_mpa;
    var TfRef  = opts.T_fuel_ref_c === undefined ? DEFAULT_T_FUEL_REF : opts.T_fuel_ref_c;
    var TmRef  = opts.T_mod_ref_c  === undefined ? DEFAULT_T_MOD_REF  : opts.T_mod_ref_c;
    var rho_dop = dopplerReactivity(T, TfRef);
    var rho_mod = moderatorReactivity(T, TmRef, B, P);
    var rho_bor = -BORON.worth_per_ppm * B;
    return -(rho_dop + rho_mod + rho_bor);
  }

  /* criticalBoron(kin, T_c, P_mpa) — the inverse, and the check that the solve actually landed.
   * Reactivity is LINEAR in boron (a direct term plus a density coupling that scales as 1 - B/B0),
   * so this is a quadratic-free closed solve rather than an iteration: evaluate rho at two boron
   * concentrations and interpolate to zero. */
  /* ⚠ XENON IS AN EXPLICIT ARGUMENT, NOT INHERITED FROM `kin`. The first version called
   * `reactivity()`, which reads the kinetics object's live xenon inventory — and a kinetics object
   * built at rated power carries equilibrium xenon worth ~2 500 pcm. The anchor it is being
   * compared against is BOL ZERO XENON, so the check returned 747 ppm against a 975 ppm target and
   * looked like a failed solve. It was a failed COMPARISON: the two sides were at different xenon.
   * Defaulting to the object's own state would make that mistake the easy one to repeat. */
  /* ⚠ THE FUEL TEMPERATURE IS A SEPARATE ARGUMENT, AND OMITTING IT MEANS ZERO POWER.
   *
   * The first version had no such argument and evaluated Doppler at `T_c` — the moderator
   * temperature — for both feedbacks. That is correct ONLY at zero power, where there is no heat
   * to drive a fuel-to-coolant rise, and it is the condition the 975 ppm anchor is measured at.
   * Used at RATED power it is wrong by alpha_D * (T_fuel_hfp - 304.5) — 693 pcm as measured
   * below on the then-current stack (T_fuel 581.8; the shipped h_gap solve puts it at 684.2,
   * making the error ~949 pcm today) — because the fuel is hundreds of degC above the coolant
   * and the function assumed it was not.
   *
   * MEASURED, using it to trim boron at rated: the plant started 693 pcm subcritical, power fell
   * to 43 %, and it then bought the reactivity back by COOLING 16 degC — settling at a Tavg of
   * 551 degF where the design point is 580. Every absolute temperature downstream of that was
   * wrong, and nothing was red: the plant was self-consistent, critical, and stable at the wrong
   * place. A zero-power function used at power fails QUIETLY, which is why the argument is now
   * explicit and this comment is this long. */
  /* 2026-08-26 (#515 Build 3): reactivity in boron is not a straight line — the factor bends into
   * the envelope floor past 975 ppm — so a two-point chord is not exact. A bracketed bisection
   * replaces it: rho(B) is strictly decreasing (dRho/dB <= -5.5 pcm/ppm over
   * 100-345 degC), so the root is unique; NaN if the plant cannot go critical at any boron.
   * Called at initial-condition construction only. */
  function criticalBoron(kin, T_c, P_mpa, rodGroups, xeFrac, T_fuel_c) {
    if (xeFrac === undefined) xeFrac = 0;
    if (T_fuel_c === undefined) T_fuel_c = T_c;      /* zero power: fuel sits at the moderator */
    var base = kin.rho_excess
             + (rodGroups ? rodReactivity(rodGroups) : 0)
             + dopplerReactivity(T_fuel_c, kin.T_fuel_ref_c)
             - OPEN.xenon_worth.value * xeFrac;
    function rhoAt(B) {
      return base + moderatorReactivity(T_c, kin.T_mod_ref_c, B, P_mpa) - BORON.worth_per_ppm * B;
    }
    var lo = 0, hi = 5000, rlo = rhoAt(lo), rhi = rhoAt(hi);
    if (!(rlo >= 0) || !(rhi <= 0)) return NaN;
    for (var i = 0; i < 64; i++) {
      var mid = 0.5 * (lo + hi), rm = rhoAt(mid);
      if (rm > 0) lo = mid; else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  function stepKinetics(kin, sys, dt, drivers) {
    drivers = drivers || {};
    if (drivers.fuelTemp_c === undefined) {
      throw new Error('pwr2_kinetics: drivers.fuelTemp_c is REQUIRED — pwr2_fuel.js is not built ' +
                      'and this layer will not invent a fuel temperature for Doppler to read.');
    }
    var P_mpa = sys.P;
    var T_mod = drivers.modTemp_c;
    if (T_mod === undefined) {
      /* mass-weighted primary average over the LEGS, the same pair pwr2_sg.primaryTavg uses */
      var hot = null, cold = null;
      for (var i = 0; i < sys.nodes.length; i++) {
        if (sys.nodes[i].id === 'hot_leg') hot = sys.nodes[i];
        else if (sys.nodes[i].id === 'cold_leg') cold = sys.nodes[i];
      }
      T_mod = 0.5 * (TFH(hot.h, P_mpa) + TFH(cold.h, P_mpa));
    }
    var B = drivers.boron_ppm === undefined ? 0 : drivers.boron_ppm;

    /* THE CORE NODE'S ACTUAL ENTHALPY, for the void half of the density coupling. Read from the
     * plant rather than reconstructed from a temperature — that reconstruction is precisely the
     * blind spot `voidReactivity` exists to close. A system with no `core` node (Layer 2 fixtures
     * name their nodes freely) leaves it undefined and the void term is simply absent. */
    var h_core;
    for (var ci = 0; ci < sys.nodes.length; ci++) {
      if (sys.nodes[ci].id === 'core') { h_core = sys.nodes[ci].h; break; }
    }

    /* ---- MIDPOINT rho, AND THE FIRST ATTEMPT AT IT WAS A NO-OP THAT COST HALF THE RUNTIME.
     *
     * It took a trial half-step and re-evaluated reactivity from the result. But WITH EVERY DRIVER
     * FROZEN, rho CANNOT MOVE WITHIN A STEP: fuel and moderator temperature, boron and rod position
     * are all supplied by the caller and constant across the call, and xenon is updated after the
     * advance. The trial step's own line gave it away —
     *
     *     X: half.P >= 0 ? kin.X : kin.X          both branches identical
     *
     * so rhoMid was identically rho0, the extra matrix exponential was discarded, and the midpoint
     * §15 asked for was never implemented. MEASURED: 72.8 us per step, 63 of it in two advance()
     * calls where one was doing nothing.
     *
     * WHAT §15 ACTUALLY WANTS is protection against a RAMPING rho — it measures frozen-start-of-step
     * rho at 2.2e-1 relative error for a 0.1 dk/s ramp, against a real scram at 0.016-0.024 dk/s.
     * A ramp is a property of the SEQUENCE of steps, not of anything inside one, so the midpoint is
     * estimated by extrapolating the rate the caller is actually driving:
     *
     *     rho_mid = rho_now + 0.5 * (rho_now - rho_prev)
     *
     * That costs nothing, captures the ramp §15 was worried about, and degrades to rho_now on the
     * first step and whenever rho is steady — which is exactly right, because then there is no ramp
     * to correct for. */
    var terms = reactivityTerms(kin, T_mod, drivers.fuelTemp_c, B, drivers.rodGroups, P_mpa, h_core);
    var rhoNow = sumTerms(terms);
    var rhoMid = kin.rho_valid ? rhoNow + 0.5 * (rhoNow - kin.rho_last) : rhoNow;
    /* THE BREAKDOWN AT THE SAME MIDPOINT (#950): each term extrapolated exactly as the total is, so
     * the terms sum to `rho_pcm` (linear, to roundoff). `rho_terms_last` rides the kinetics state,
     * so a save carries it; a save from before it has none, and for that ONE step the terms are
     * the raw values (their sum then misses `rho_pcm` by the one-step ramp correction). */
    var tl = kin.rho_valid ? kin.rho_terms_last : null, termsPcm = {};
    Object.keys(terms).forEach(function (k) {
      var v = terms[k];
      termsPcm[k] = (tl && typeof tl[k] === 'number' ? v + 0.5 * (v - tl[k]) : v) * 1e5;
    });
    termsPcm.total = rhoMid * 1e5;
    kin.rho_terms_last = terms;
    kin.rho_valid = true;

    var adv = advance(kin.P, kin.C, rhoMid, dt);
    kin.P = adv.P;
    kin.C = adv.C;
    kin.rho_last = rhoNow;   /* the RAW value, so the next step's ramp estimate is honest */

    /* XENON — explicit is fine: the fastest rate here is ~1e-4 /s against dt = 0.02. */
    var dI = XENON.gamma_I * kin.P - XENON.lambda_I * kin.I;
    var dX = XENON.lambda_I * kin.I + XENON.gamma_X * kin.P
           - XENON.lambda_X * kin.X - XENON.sigma_phi * kin.P * kin.X;
    kin.I += dI * dt;
    kin.X += dX * dt;

    /* DECAY HEAT — six groups relaxing toward H_i0 * P. */
    for (var j = 0; j < NH; j++) {
      kin.H[j] += (DECAY.H0[j] * DECAY.lambda[j] * kin.P - DECAY.lambda[j] * kin.H[j]) * dt;
    }
    var Hsum = decaySum(kin.H);

    /* THE SPLIT, AND IT MUST STAY HONEST. Total core heat is fission scaled by (1 - f0) plus the
     * tracked decay inventory. At ANY steady state P*(1-f0) + f0*P = P exactly, so no calibration
     * moves; after a scram it reduces to the decay tail with no discontinuity.
     *
     * `power` is FISSION ALONE. `Q_total_frac` is TOTAL. They are equal at every steady state and
     * diverge the moment the rods drop — CLAUDE.md and CONTEXT.md §6.3 both carry this trap,
     * because reading fission power as core heat is wrong from the instant of a scram. */
    var Q_total = kin.P * (1 - f0()) + Hsum;

    return {
      power: kin.P,
      Q_total_frac: Q_total,
      decay_frac: Hsum,
      rho: rhoMid,
      rho_pcm: rhoMid * 1e5,
      rho_terms_pcm: termsPcm,    /* #950 — { excess, rods, doppler, moderator, void, boron, xenon, total } */
      xenon_pct_eq: (kin.X / kin.X_eq_full) * 100,
      T_mod_c: T_mod,
      /* REPORTED so a caller can see the split without recomputing it. */
      fission_frac: kin.P
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.kinetics = {
    decaySum: decaySum, DELAYED: DELAYED, DECAY: DECAY, XENON: XENON, MOD: MOD, RODS: RODS, OPEN: OPEN,
    DOPPLER: DOPPLER, dopplerReactivity: dopplerReactivity,
    BORON: BORON, HZP: HZP,
    solveRhoExcess: solveRhoExcess, criticalBoron: criticalBoron,
    createKinetics: createKinetics, stepKinetics: stepKinetics,
    advance: advance, expm: expm, reactivity: reactivity, reactivityTerms: reactivityTerms,
    sourceLevel: sourceLevel,
    modCoeff: modCoeff, moderatorReactivity: moderatorReactivity,
    voidReactivity: voidReactivity, boronFactor: boronFactor, liqRho: liqRho,
    calibration: calibration,
    rodReactivity: rodReactivity, scruve: scruve, scruveSlope: scruveSlope,
    xenonEq: xenonEq, shutdownInventories: shutdownInventories, migrateState: migrateState, f0: f0
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
