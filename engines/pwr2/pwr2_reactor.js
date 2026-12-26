/* pwr2_reactor.js — Layer 5: THE REACTOR. Kinetics and fuel, COUPLED. (#479)
 *
 * This is the file that closes the reactivity loop. Until it existed, `pwr2_kinetics.js` and
 * `pwr2_fuel.js` were each correct and each inert: kinetics threw unless somebody handed it a fuel
 * temperature, fuel threw unless somebody handed it a power, and Layer 4 took `drivers.corePower`
 * as a number a caller invented. Nothing connected them, so temperature could not move power and
 * the A/B harness could only ever compare steady states.
 *
 * ---------------------------------------------------------------------------------------
 * THE COUPLING, AND WHY THE ORDER IS THE WAY IT IS
 *
 *     1. kinetics reads LAST step's fuel temperature   -> power
 *     2. fuel reads THIS step's power                  -> temperature, and the heat to coolant
 *     3. Layer 4 receives that heat as a `heats` map
 *
 * Step 1 uses a one-step-old fuel temperature. That is a deliberate explicit coupling and not an
 * oversight: making it implicit would need an iteration inside every step, and the error it saves
 * is bounded by dt/tau_fuel = 0.02/3.26 = 0.6 %, against a Doppler term that is itself built on an
 * UNSOURCED coefficient. Solving a 0.6 % lag exactly while alpha_D is a placeholder would be
 * precision in the wrong place. It is recorded here so the next person does not have to rediscover
 * that it was a choice.
 *
 * ⚠ THE HEAT REACHING THE COOLANT COMES FROM `pwr2_fuel` ALONE — never from `corePower` as well.
 * Fuel's `heats` map already carries BOTH halves: what came through the gap and the ~2.6 % deposited
 * directly in the moderator. Adding `drivers.corePower` on top would double-count the entire core
 * power, and it would do so INVISIBLY at steady state, because a plant fed twice its heat simply
 * settles hotter and still balances. `stepPlant` merges `heats` and `corePower` additively
 * (pwr2_sources.js), so this is a live trap, not a hypothetical one.
 *
 * ---------------------------------------------------------------------------------------
 * FUEL IS INITIALISED ON ITS STEADY SOLVE, not at an arbitrary temperature. A reactor created at
 * rated power with cold fuel spends the first ~15 s dumping the difference into the coolant, which
 * looks exactly like a physics defect and is purely an initial-condition error.
 *
 * ---------------------------------------------------------------------------------------
 * REACTOR PERIOD AND STARTUP RATE — [derived], not sourced, because there is nothing plant-
 * specific to source. *"Supercriticality is indicated by a constant positive startup rate and
 * steadily increasing source range count rate"* (ML11223A342) is the operational fact this
 * unlocks; the formula itself is a textbook definition, the same status as the matrix-exponential
 * integrator PWR2_PHYSICS.md §15 already carries:
 *
 *     n(t) = n0 * e^(t/T)   =>   T = dt / ln(n_new / n_old)         reactor period, seconds
 *     SUR = (60 / ln 10) / T                                        decades per minute
 *
 * `60 / ln(10)` is COMPUTED from `Math.LN10`, never written as the literal 26.06 some training
 * texts quote — a computed constant cannot silently drift from its own definition.
 *
 * FISSION power (`kr.power`), not `Q_total_frac`, is the signal — reactor period describes
 * NEUTRON POPULATION growth, and decay heat's slow tail would give the wrong number entirely
 * (core_heat_pct barely moves in the first second of a startup that power_pct has already left
 * subcritical). What this does NOT attempt: `sr_counts_cps` and `ir_amps` need a count-rate /
 * current CALIBRATION this corpus does not give (an evidence pass found the sourced NIS TRIP
 * setpoints — Ginna's P-6 permissive, 1.0e-10 A, `pwr2_protection`'s P6.amps; corrected from
 * 5e-11 A at #642, and the "generic 1e5 cps source-range TRIP" this line used to name alongside
 * it is not one either: 1e5 cps is where THIS plant DE-ENERGIZES the channel, and it has no
 * source-range reactor trip at all — but no full-scale figure to turn a neutron population into
 * an instrument reading). Building period/SUR
 * needs no such calibration; building count-rate or current from the same population would, and
 * stays declared-missing rather than invented.
 *
 * UNITS ARE SI internally. Powers in kW, temperatures degC, reactivity dk/k.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  var W  = RD && RD.water;
  var K  = RD && RD.kinetics;
  var F  = RD && RD.fuel;
  /* #514: per-step temperature through the table (pwr2_core's idiom). */
  var VT = RD && RD.vtable;
  var TFH = VT ? VT.T_from_h : (W && W.T_from_h);

  var RATED_THERMAL_KW = 300000;   /* 300 MWt — this plant's rating */
  var MDOT_RATED = 1630;           /* kg/s — pwr2_sources' PUMP.mdot_rated, the flow reference */

  function coreTemp(sys) {
    for (var i = 0; i < sys.nodes.length; i++) {
      if (sys.nodes[i].id === 'core') return TFH(sys.nodes[i].h, sys.P);
    }
    return NaN;
  }

  /* coreRegime(sys) — what the rods are actually sitting in, for pwr2_fuel's film coefficient.
   *
   * `pwr2_fuel.js` REFUSES to run without these, the same way it refuses to invent a power or a
   * coolant temperature, and this file's whole job is to supply what the layers below will not
   * assume. Both come straight off the plant:
   *
   *   voidFrac  the core node's HOMOGENEOUS VOID FRACTION, W.voidFraction(h, P) — the volume
   *             fraction the vapour occupies, which is what a film coefficient's phase term is
   *             written against. This shipped as static QUALITY under a claim that HEM makes
   *             them "the same number by construction"; they differ 5-16x over this plant's
   *             pressure range (1.53 % quality = 8.4 % void at 15.41 MPa, 24.0 % at 7 MPa) and
   *             the no-slip assumption only makes alpha computable from x, never equal to it
   *             (#490, audit #488 D10.2). The uncovered fraction is NOT this number: pwr2_fuel's
   *             `uncoveredFrac` separates it on loop flow, and that is what is published (#896).
   *   flowFrac  loop mass flow against rated. It is the term that matters: measured through a
   *             small-break blowdown, `mdot_loop` falls 1630 -> 14 kg/s, and that is what ends
   *             forced convection, not the phase change on its own (D4 §36). */
  function coreRegime(sys) {
    var v = 0, sh = 0, x = 0;
    for (var i = 0; i < sys.nodes.length; i++) {
      if (sys.nodes[i].id === 'core') {
        v  = W.voidFraction(sys.nodes[i].h, sys.P);
        x  = W.quality(sys.nodes[i].h, sys.P);    /* #947: the vapour share of a driven core's flow */
        /* #517: HOW DRY, not just dry. `voidFraction` clips at 1, so above h_g it is a
         * constant and the fuel's phase term was frozen from the moment the core went
         * fully void — measured 1,220 s of a 5 cm2 unmitigated ride, over which the core
         * ran 0 -> 131 degC of superheat with nothing downstream able to see it. Computed
         * ONLY above h_g (`superheat_c` returns 0 at or below it), so every two-phase and
         * subcooled step pays a single compare. */
        sh = W.superheat_c(sys.nodes[i].h, sys.P);
        break;
      }
    }
    if (!isFinite(v) || v < 0) v = 0;
    if (!isFinite(sh) || sh < 0) sh = 0;
    var f = sys.mdot_loop === undefined ? 1 : sys.mdot_loop / MDOT_RATED;
    if (!isFinite(f) || f < 0) f = 0;
    if (!isFinite(x) || x < 0) x = 0;
    return { voidFrac: v, flowFrac: f, superheat_c: sh, P_MPa: sys.P, quality: x };
  }

  /* createReactor(opts)
   *   opts.P            initial fission power FRACTION of rated (default 1.0)
   *   opts.coolTemp_c   coolant temperature to settle the fuel against (default the mod reference)
   *   opts.rated_thermal_kW
   * Any other option is passed through to createKinetics, so rho_excess, the references and the
   * rod lineup stay callable from one place. */
  function createReactor(opts) {
    opts = opts || {};
    var rated = opts.rated_thermal_kW === undefined ? RATED_THERMAL_KW : opts.rated_thermal_kW;
    var kin   = K.createKinetics(opts);
    var geom  = F.deriveGeometry(opts);
    var cool  = opts.coolTemp_c === undefined ? kin.T_mod_ref_c : opts.coolTemp_c;
    /* Settle the fuel against the power it is actually starting at, INCLUDING the decay fraction —
     * kinetics reports Q_total = P*(1-f0) + sum(H_i), which equals P at any steady state. */
    /* THE CLAD IS SETTLED TOO, for the same reason and it is a stronger one: its heat capacity
     * is ~1/50th of the fuel's, so a clad starting at the wrong temperature does not merely
     * settle, it dumps or absorbs its error in a fraction of a second and shows up as a spike in
     * the heat reaching the coolant on step one. */
    /* a caller's own decay inventory (a shutdown core, #863) is heat the fission power does not show */
    var q0 = opts.H === undefined ? kin.P
           : kin.P * (1 - K.f0()) + kin.H[0] + kin.H[1] + kin.H[2] + kin.H[3];
    var fuel  = F.createFuel({ rated_thermal_kW: rated,
                               T_fuel_c: F.steadyFuelTemp(geom, rated * q0, cool),
                               T_clad_c: F.steadyCladTemp(geom, rated * q0, cool) });
    /* Seeded at the initial fission fraction, so the FIRST step's period compares against the
     * condition the plant actually started at rather than against undefined. A reactor created
     * already at steady state therefore reports Infinity/0 on step one, correctly. */
    return { kin: kin, fuel: fuel, rated_thermal_kW: rated, prevPower: kin.P };
  }

  /* stepReactor(rx, sys, dt, drivers) -> the reactor's contribution to Layer 4.
   *
   *   drivers.rodGroups  [{ steps, max_steps, worth }]
   *   drivers.boron_ppm  lumped (owner ruling 2026-08-16)
   *   drivers.modTemp_c  optional override; kinetics derives a leg average when absent
   *
   * Note there is NO fuelTemp_c and NO Q_core_kW in that list. Those are the two arguments the
   * layers below refuse to invent, and supplying them is exactly this file's job. */
  function stepReactor(rx, sys, dt, drivers) {
    drivers = drivers || {};
    var cool = coreTemp(sys);

    var kr = K.stepKinetics(rx.kin, sys, dt, {
      fuelTemp_c: rx.fuel.T_fuel_c,          /* last step's — see the header on the explicit lag */
      boron_ppm:  drivers.boron_ppm,
      rodGroups:  drivers.rodGroups,
      modTemp_c:  drivers.modTemp_c
    });

    var reg = coreRegime(sys);
    /* THE UNCOVERED FRACTION (2026-11-12) -- pwr2_fuel owns the law; this file supplies what it
     * is evaluated on. The flow it separates on is LAGGED (`froth_flow.tau_s`), carried on the
     * fuel so a save carries it; seeded at the flow the plant is at, so a plant at power starts
     * at 1 and nothing is uncovered. */
    var fuelS = rx.fuel, tauS = F.OPEN.froth_flow.tau_s;
    /* #956: the CIRCULATING share of the flow (pwr2_sources `circShare`, last step's — the house
     * lag); the vessel manometer's share fills the core from below and acts through its void.
     * Absent (a Layer 4 fixture with no plant momentum, the first step of an old save): 1. */
    var fSep = reg.flowFrac * (sys.circShare >= 0 && sys.circShare < 1 ? sys.circShare : 1);
    if (fuelS.f_sep === undefined || !(tauS > 0)) fuelS.f_sep = fSep;
    else fuelS.f_sep += (fSep - fuelS.f_sep) * (dt < tauS ? dt / tauS : 1);
    var uncNow = F.uncoveredFrac(fuelS.f_sep, reg.voidFrac, reg.P_MPa);
    /* THE LEVEL THE RODS SEE IS SETTLED, NOT INSTANTANEOUS (`level_tau_s`). The core node's void
     * flutters from step to step, and every flutter moves a sliver of fuel across the split and
     * back: cold length into the hot region, hot length into the cold. On a LUMPED hot region
     * that is a heat pump -- MEASURED 2026-11-12 (block valve closed at 80 plant-min, core 75-80 %
     * uncovered, boil-off steam under 1 kg/s): the uncovered rods rose 250 degF in a hundred
     * minutes where the heat balance alone gives that in five. A real level has inertia; the
     * split follows the settled level. Exactly 0 while nothing has been uncovered. */
    var tauL = F.OPEN.level_tau_s.value;
    if (fuelS.u_lvl === undefined || !(tauL > 0)) fuelS.u_lvl = uncNow;
    else fuelS.u_lvl += (uncNow - fuelS.u_lvl) * (dt < tauL ? dt / tauL : 1);
    if (fuelS.u_lvl < 1e-9 && uncNow === 0) fuelS.u_lvl = 0;
    var unc = fuelS.u_lvl;
    /* the boil-off steam past the uncovered length, over rated loop flow: the covered length's
     * heat over the latent heat. Computed only when something is uncovered. */
    var steamFrac;
    if (unc > 0) {
      var hfg = W.h_g(sys.P) - W.h_f(sys.P);
      steamFrac = hfg > 0 ? (kr.Q_total_frac * rx.rated_thermal_kW * (1 - unc) / hfg) / MDOT_RATED : 0;
      /* #947: A DRIVEN LOOP PUSHES ITS OWN VAPOUR PAST THE DRIED LENGTH. With the phases separated
       * the only steam above the level is the boil-off; with the pumps sweeping the core the
       * vapour share of the CIRCULATING flow (flowing quality x `fSep`, the #956 share -- the
       * manometer's share fills the core from below and adds no vapour past the rods beyond the
       * boil-off) passes the dry rods too. Weighted by the same lagged separation the level uses,
       * so a stalled core is unchanged. The WEIGHT is lagged and the MASS is not, on purpose: the
       * lag is how long a froth takes to settle once the sweep stops (`froth_flow.tau_s`); the
       * vapour that cools a rod is what flows past it this step, so a coasting pump's flow is not
       * credited for tau_s after it has gone (the dry branch of stepFuel bounds by the
       * instantaneous flowFrac too).
       * THIS MOVES OUTCOMES, not only the flag (critic round 1 H1, MEASURED 2026-12-21, seeds
       * 42/7/4242 identical to the minute): pumps never stopped, TMI start (HPI off 4 min, AFW
       * 12.5 min), damage at 4:00 before and none by 4 h after (cladding 836 degF); the Davis-Besse
       * never-closed route, none either way, 890 vs 488-489 degF at 6 h; loss of all feed + AFW, no
       * heat sink, damage 3:45 before and 3:41 after -- the term moves heat into the coolant, not
       * out of the plant. Magnitude: the vapour film here is the same Dittus-Boelter scaling the
       * covered length uses and runs about 30 % ABOVE a pure-steam Dittus-Boelter hand calculation
       * at the scaled mass flux (760 vs 580 W/m2K at 2.4 % flow -- DIRECTION: over-cools); the
       * droplets a real post-dryout flow carries are not credited (DIRECTION: under-cools). The
       * steam-capacity cap (C_s in stepFuel's dry branch) binds on these routes, so the film's
       * excess is largely immaterial. MEASURED 2026-12-21 (seed 42, TMI start, pumps never stopped)
       * with the dry-length film x0.77: cladding at 4 h 836.2 -> 837.6 degF with AFW opened at
       * 12.5 min, 1765.7 -> 1768.5 degF with AFW never opened; uncovery 157 / 72 min unchanged.
       * [sourced, pumped MIXTURE only] NUREG/CR-1250 Vol. II Pt 2, p. 506: "a mixture of steam and
       * liquid water was pumped through the core, and that flow effectively cooled it" -- that is
       * BEFORE dryout; p. 551's restart account is qualified ("limited success apparently because
       * of low water inventories"). Cooling PAST dryout is this model's forced-convection physics
       * (Dittus-Boelter on steam under the steam-capacity cap), not a sourced result. */
      var sepS = F.separation(fuelS.f_sep);
      if (sepS < 1) {
        var vapF = reg.quality * fSep;
        steamFrac = sepS * steamFrac + (1 - sepS) * (vapF > steamFrac ? vapF : steamFrac);
      }
    }
    var fr = F.stepFuel(rx.fuel, dt, {
      Q_core_kW:  kr.Q_total_frac * rx.rated_thermal_kW,
      coolTemp_c: cool,
      voidFrac:   reg.voidFrac,
      flowFrac:   reg.flowFrac,
      uncovered:  unc,
      steamFrac:  steamFrac,
      superheat_c: reg.superheat_c,          /* #517 — the fuel REFUSES these at void 1 */
      P_MPa:      reg.P_MPa,
      /* Oxidation heat, when a damage model is supplying it. `pwr2_damage.js` IS built and the
       * loop IS closed on the shipped plant: `pwr2_engine.js` steps damage right after this
       * reactor call and hands the heat it reports back in here on the NEXT step (the one-step
       * lag is the house convention) -- engine :1574-1576 -> here -> `pwr2_fuel.js` :562, :578,
       * :592, where it is deposited in the CLAD. Still UNDEFINED rather than 0 by default,
       * because a library-level caller that runs no damage model must stay distinguishable from
       * a built model reporting no reaction. (This comment read "Absent today: pwr2_damage.js is
       * not built" until #802 -- an inherited claim that had aged past its own module.) */
      Q_ox_kW:    drivers.Q_ox_kW
    });

    /* ---- REACTOR PERIOD AND STARTUP RATE -- see the header derivation. ---- */
    var ratio = rx.prevPower > 0 ? kr.power / rx.prevPower : 1;
    var period_s = (ratio > 0 && ratio !== 1) ? dt / Math.log(ratio) : Infinity;
    var sur_dpm = isFinite(period_s) ? (60 / Math.LN10) / period_s : 0;
    rx.prevPower = kr.power;

    return {
      /* THE SPLIT, CARRIED THROUGH. `power_pct` is FISSION; `core_heat_pct` is TOTAL. Equal at
       * every steady state, apart the moment the rods drop — CLAUDE.md and CONTEXT.md §6.3 both
       * carry this trap, and it is the reason both are reported rather than one. */
      power_pct:      kr.power * 100,
      core_heat_pct:  kr.Q_total_frac * 100,
      decay_pct:      kr.decay_frac * 100,
      rho_pcm:        kr.rho_pcm,
      rho_terms_pcm:  kr.rho_terms_pcm,   /* #950 — the breakdown that sums to rho_pcm */
      xenon_pct_eq:   kr.xenon_pct_eq,
      T_fuel_c:       fr.T_fuel_peak_c,      /* the peak: the uncovered region's while any fuel is uncovered */
      core_uncovered: fr.uncovered,
      T_fuel_rise_c:  fr.T_fuel_rise_c,
      /* THE CLADDING'S OWN TEMPERATURE, which is what `pwr2_damage.js` reacts on and what the
       * contract's `clad_temp_c` means. It comes from HERE and not from the damage model, because
       * the clad is a thermal node in the plant's energy balance; a damage model reporting its own
       * clad temperature would be reporting one the balance never saw. */
      T_clad_c:       fr.T_clad_c,
      T_clad_f:       fr.T_clad_f,
      h_film_W_per_m2K: fr.h_film_W_per_m2K,
      T_centerline_c: fr.T_centerline_c,
      T_mod_c:        kr.T_mod_c,
      coolTemp_c:     cool,
      core_superheat_c: reg.superheat_c,     /* #517 — 0 unless the core node is above h_g */
      tau_fuel_s:     fr.tau_s,
      /* THE ONLY heat path. Do not add corePower alongside this — see the header. */
      heats:          fr.heats,
      Q_core_kW:      kr.Q_total_frac * rx.rated_thermal_kW,
      period_s:       period_s,
      startup_rate_dpm: sur_dpm
    };
  }

  root.RD = root.RD || {};
  root.RD.pwr2 = root.RD.pwr2 || {};
  root.RD.pwr2.reactor = {
    RATED_THERMAL_KW: RATED_THERMAL_KW,
    createReactor: createReactor, stepReactor: stepReactor, coreTemp: coreTemp,
    coreRegime: coreRegime, MDOT_RATED: MDOT_RATED
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
