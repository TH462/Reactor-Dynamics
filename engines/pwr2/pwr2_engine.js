/* pwr2_engine.js — THE FACADE: one object that assembles the PWR2 plant, steps every system in
 * the canonical order, routes commands, and reports through the true_state shim.
 *
 * WHY IT EXISTS (2026-08-19, owner ruling "A" on the preview-page route): every gate in
 * test/run_pwr2_* wires the plant BY HAND, each repeating the same assembly and step order —
 * which worked while the systems were being built one at a time, and stops scaling the moment
 * anything above the gates (a page, the eventual M5 integration) needs a plant. This file is
 * that wiring written ONCE, and the gates' hand wiring remains as the independent cross-check
 * that the facade does what they do.
 *
 * WHAT IT IS NOT: an M5-compatible engine. No snapshots, no instrument layer (every value
 * reported is TRUTH — HR1's instrumented reading does not exist here yet and every consumer
 * must say so), no rewind, no attention-stops. Those are the shell-integration milestone's,
 * deliberately not smuggled in.
 *
 * THE STEP ORDER is the gates' own, one-step-lag conventions included:
 *   condenser → dump control → relief (ADV/dump/safeties) → SG → turbine → CVCS → ECCS → AFW
 *   → break → reactor (+damage feedback) → damage → plant (Layer 4) → pressurizer → protection
 *   → containment → true_state.
 * Everything a system reports this step is wired to its consumers NEXT step (relief sinks,
 * charging demand, oxidation heat) — the same explicit lag every gate carries.
 *
 * THE FACADE IS THE CALLER the layer headers keep naming: pwr2_protection "reports
 * reactor_trip; the caller inserts the rods" — this file inserts them (a 2 s drop, [derived]
 * from the trip-to-full-insertion class figure); the ESFAS SI latch starts the ECCS lineup and
 * sheds the pressurizer heaters; relief discharge leaves through the hot-leg sink and arrives
 * in containment carrying its own enthalpy.
 *
 * COMMANDS go through command(eng, name, value) — one door, HR5's spirit at this scale. Rods
 * move at a slewed 1 step/s toward their target ([derived]: Ginna-class rod speed is tens of
 * steps per minute; instant motion would be a lever no real plant has), except a scram.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  if (!RD || !RD.water || !RD.sources || !RD.reactor || !RD.sg || !RD.turbine || !RD.relief ||
      !RD.condenser || !RD.cvcs || !RD.eccs || !RD.afw || !RD.damage || !RD.protection ||
      !RD.pressurizer || !RD.dumpctl || !RD.break_ || !RD.containment || !RD.trueState ||
      !RD.instruments || !RD.feedwater) {
    throw new Error('pwr2_engine: load the full pwr2 stack first (gate order, see any run_pwr2_*)');
  }
  var W = RD.water, S = RD.sources, R = RD.reactor, G = RD.sg, TB = RD.turbine, RL = RD.relief,
      CD = RD.condenser, CV = RD.cvcs, EC = RD.eccs, AW = RD.afw, DG = RD.damage,
      PT = RD.protection, PZ = RD.pressurizer, DC = RD.dumpctl, BK = RD.break_,
      CT = RD.containment, TS = RD.trueState, IN = RD.instruments, RH = RD.rhr,
      FWM = RD.feedwater, LP = RD.loop;

  /* the design point is ONE object, owned by pwr2_sources (its DESIGN — #509 item 3): the
   * pump's rated-density reference and these normalizations must be the same numbers, and
   * a second typed copy is the PROTECTION_DT trap class */
  var TREF = S.DESIGN.tavg_c, P0 = S.DESIGN.P_mpa, RATED_KW = 300000, MWE_RATED = 100;
  /* THE SIMPLIFIED PWR'S CONDENSER (#950, critic M2 2026-12-16) — UNVERIFIED, it follows from the
   * owner's 100 % dump ruling ("Make the dump go to 100%"), not from a source. Sized by the
   * condenser's design duty (the cycle's rejection, RATED_KW x (1 - eta) = 200 MW) against what
   * a 100 % dump brings: rated steam's whole enthalpy above shell condensate, ~428 MW — a ratio of
   * ~2.1, multiplying both the circulating water flow and the conductance (pwr2_condenser
   * drivers.capacity_scale). The sourced condenser could not take its own dumps: a full rejection
   * drove backpressure to C-9 removal (7.6 inHg abs) and the dumps limit-cycled 0 <-> 213 kg/s.
   * MEASURED 2026-12-16, 1200 s full rejection from hot full power, rods held: scale 1 -> 205 C-9
   * transitions, 18 safety lifts, backpressure 7.61 inHg abs; 1.5 -> 0, 0, 4.57; 2.14 -> 0, 0,
   * 2.42 (the ~2.1 design point); 3 -> 0, 0, 1.50. SHIPPED AT 1.5 (coordinator proposal 2026-12-16,
   * with the vent-plus-makeup relief: the relief steam no longer loads the condenser, so the
   * margin above the dump alone is not needed; 4.57 inHg abs is still under C-9's 7.6). At normal
   * power (300 s settled, hot full power) the simplified condenser at 1.5 reads 1.34 vs 2.40 inHg
   * abs backpressure, 16.3 vs 24.5 degF CW rise and 88.2 vs 107.3 degF shell temperature against
   * the full PWR's (MEASURED 2026-12-16; at 2.14 it read 0.93, 11.4, 76.8) — UNVERIFIED, a
   * consequence of the sizing, not a sourced condenser. */
  var SIMPLE_COND_SCALE = 1.5;
  /* #514: per-step temperature through the table (pwr2_core's idiom) */
  var VT = RD.vtable;
  var TFH = VT ? VT.T_from_h : W.T_from_h;
  function tLeg(sys, id) {
    for (var i = 0; i < sys.nodes.length; i++) {
      if (sys.nodes[i].id === id) return TFH(sys.nodes[i].h, sys.P);
    }
    return NaN;
  }
  var DT0_C = S.DESIGN.dt_c;     /* full-power loop delta-T, [derived] — the plant's OWN
                                  * settled split at rated, which is the sourced definition
                                  * of the delta-T pair's normalizer ("ΔT0 = indicated ΔT at
                                  * rated thermal power", WTSM 12.2 / NUREG-1431). Re-derived
                                  * at #650 from 31.1, which was sourced to nothing and left
                                  * the healthy plant 5.0 % inside both bands — the whole
                                  * argument is on DESIGN in pwr2_sources.js. */
  /* Manual rod motion by the operator's S/M/F selection (#506.4).
   *
   * THE SOURCED QUANTITY IS steps/min, and it is a BAND, not three points — WTSM 8.1
   * (ML11223A252) §8.1.4: *"the reactor control unit produces an output demanding a minimum
   * speed of eight steps per minute"*, then *"a proportional speed region… 32 steps/min/°F"*,
   * then *"With an error of 5°F or greater, the rod speed programmer of the reactor control
   * unit generates a maximum rod speed of 72 steps/min. The maximum rod speed is based upon a
   * maximum response to a large error signal and upon the physical limitations of the rod
   * drive mechanism, with the latter being the limiting factor."* §8.1.8 adds the shutdown-bank
   * pulser potentiometer *"normally set at 72 steps per minute"*.
   *
   * SLOW AND FAST ARE THOSE TWO SOURCED NUMBERS, AS OF #668 *(OWNER RULING, 2026-09-08:
   * "A — adopt the sourced 8 and 72; keep 48 as normal, marked [UNVERIFIED]")*. They are
   * written here in the SOURCED UNIT — steps per minute over 60 — so the literal in the code
   * IS the figure in the document, and `run_pwr2_engine_b` group K asserts that pair against
   * the bare numbers 8 and 72. NORMAL IS [UNVERIFIED]: 48 is pwr1's inherited middle setting
   * and `find_source` finds 8 and 72 in WTSM 8.1 and NO 48 anywhere in the three lanes'
   * corpus. It is kept because it is the value this plant has behaved as a scaled copy of
   * since it was built, so adopting it changes only the scale factor and leaves exactly one
   * number owing a source. (The real programmer is CONTINUOUS between the two limits — 8, then
   * 32 steps/min/°F, then 72 — and this plant's three-position selector is a simplification of
   * the operator's IN-HOLD-OUT switch, not of the program.)
   *
   * WHAT THIS REPLACES (#668, and it is the #534 pattern): { slow: 0.117, normal: 0.702,
   * fast: 1.053 } steps/s = **7.02 / 42.12 / 63.18 steps/min** — pwr1's same 8 / 48 / 72 on its
   * 228-step drive, re-expressed as a FRACTION OF TRAVEL per second onto what was then a
   * 200-step bank, which multiplies the whole set by 200/228 = 0.8775 and lands every one of
   * them 12.25 % under its own original. So the plant's own fast drive sat 12.25 % below the
   * sourced mechanical maximum and its slow drive below the sourced minimum, and `Manuals/07`
   * had to explain to a player why the top of the withdrawal slider was 63 immediately after
   * quoting the real accident's 72. The #602 bank hoist correctly preserved the STEPS/S (so
   * steps/min held); what rotted was the old note's "%/s". The single pre-#506 ROD_SLEW_SPS =
   * 1.0 was ~pwr1's FAST, always.
   *
   * ⚠ EVERY AUTHORED ROD EVOLUTION IS TIMED AGAINST THIS OBJECT. Move one of these and the
   * checklist pool's holds, `Manuals/04`'s and `Manuals/07`'s figures and the shutdown-bank
   * "about N plant-minutes" prose are all stale — re-time them from MEASURED rides, never by
   * ratio (HR9). The #668 rides are in `Diagnostic/TUNING_LOG.md` 2026-09-08-workbench-m. */
  var ROD_SPEEDS = { slow: 8 / 60, normal: 48 / 60, fast: 72 / 60 };   /* steps/s */
  /* THE CONTINUOUS-WITHDRAWAL CASUALTY'S RATE (#662) — a rod-control-unit failure runs the
   * drive at a speed THE DRIVE CAN RUN AT, never at a rate of the casualty's own.
   *
   * SOURCED, and the source states the rate twice: NRC HRTD "Westinghouse Technology Advanced
   * Transients" (ML11216A094) Transient 5.22, *Fast Rod Withdrawal, 45% Load* —
   * *"Initiating Event: Rod control system controller failure withdraws bank D rods at 72
   * steps/min"* — and Transient 5.23, *Fast Rod Withdrawal From Source Range*, initiating event
   * word-for-word the same. That is this casualty, at the mechanism's MAXIMUM speed, and it is
   * a speed off the rod speed program above, not a separate quantity.
   *
   * ⚠ The ACCIDENT ANALYSIS's rate is a different thing and must NOT be used here. Ginna UFSAR
   * ch15 (ML20339A101) §15.4.1.3.3(D) assumes *"The maximum positive reactivity insertion rate
   * is (75 pcm/sec) which is greater than that for the simultaneous withdrawal of the
   * combination of the two control banks having the greatest combined worth at maximum speed"*
   * — the source says in its own sentence that its number EXCEEDS what the mechanism can
   * deliver, because it is a bounding conservatism. §15.4.2.3 spans 1–100 pcm/sec for the same
   * reason. A licensing bound is not a drive speed.
   *
   * SO: severity runs the drive linearly across the plant's OWN band, slow → fast, read off
   * ROD_SPEEDS and never retyped. The band is continuous because the real speed programmer is
   * (8 → 32/°F → 72 steps/min): a failed controller can sit anywhere on that program, so a
   * three-position quantisation would be the OPERATOR's selector, which is not what fails here.
   * Severity 1.0 is the sourced accident's "maximum speed"; severity 0 is the drive's own
   * minimum and is still a runaway (it is not a clear — an injected casualty that reports
   * nothing is the silent-swallow defect, not a feature).
   *
   * WHAT THIS REPLACES (#507 wave 6, measured on #661): `severity x (24/912) x max_steps` —
   * the retired engine's 24 fine-steps/s ceiling read as a fraction of travel and re-expressed
   * on this bank. At severity 0.5 that is 8.25 steps/s = **495 steps/min**, 6.9x the sourced
   * 72 and 7.8x this plant's own fast drive; at 1.0 it is 990 steps/min. It made the row a step
   * reactivity insertion (power 3.1e-2 % -> 211 % in 0.6 s, tripping on P-9 turbine trip because
   * the flux channels' 0.5 s analysis delays had not elapsed), not a withdrawal accident. */
  function runawayRodSpeed(severity) {
    var sev = (severity === undefined || severity === null || !isFinite(+severity))
      ? 0.5 : Math.max(0, Math.min(1, +severity));
    return ROD_SPEEDS.slow + sev * (ROD_SPEEDS.fast - ROD_SPEEDS.slow);
  }
  /* THE BANK SCALE, read LIVE from the one place it is defined (#602 phase 1). A function, not
   * a captured local: `RODS` is the object a retune edits, and a consumer that snapshotted the
   * value at module load would keep answering with the old scale. */
  function BANK() { return RD.kinetics.RODS.max_steps; }
  /* THE ARCADE DRIVE (#950, simplified profile ONLY). Speed up the OPERATOR, never the PLANT:
   * these change how fast the player's hands reach the rods and the boron, and nothing else —
   * reactor kinetics, feedback coefficients, heat capacities and flows are untouched.
   *   - SHUTDOWN BANK FULL TRAVEL IN ~3 s: the OWNER'S REQUEST (RULINGS.md, 2026-12-16: "The
   *     shutdown rods could move quickly and go full in or out in a few seconds"). Still slower
   *     than the trip's SD_SCRAM_S (2.0 s), which this does not touch.
   *   - CONTROL BANK x3 THE SELECTED SPEED, and BORON x10 (pwr2_cvcs `boron_speed`): COORDINATOR
   *     PROPOSALS on those words, not owner rulings. Not prototypical — no real drive runs there
   *     (WTSM 8.1: 72 steps/min maximum); declared, flag-gated (`eng.simplified`).
   * The shipped plant reads ROD_SPEEDS exactly as before. */
  var SIMPLE_SD_TRAVEL_S = 3.0;
  var SIMPLE_CTRL_ROD_MULT = 3;
  var SIMPLE_BORON_SPEED = 10;
  function ctrlRodSpeed(eng) {
    return eng.simplified === true ? ROD_SPEEDS[eng.rodSpeedSel] * SIMPLE_CTRL_ROD_MULT : ROD_SPEEDS[eng.rodSpeedSel];
  }
  function sdRodSpeed(eng) {
    return eng.simplified === true ? BANK() / SIMPLE_SD_TRAVEL_S : ROD_SPEEDS[eng.rodSpeedSel];
  }
  /* THE SHUTDOWN-ROD PULL WARNING (#950 arcade, simplified profile ONLY). History: critic round 1 found a
   * 3 s pull with the control bank out reaches prompt critical (1.03 / 1.12 beta after 60 / 180 s in,
   * critic MEASURED), and a 200 ppm dilution with the banks in then a pull reaches 1.35 beta, 406 %
   * (MEASURED). Two refusing doors were built as a coordinator default; the OWNER RULED 2026-12-16 ("Go
   * with your proposals", RULINGS.md) that they become WARNINGS: nothing is refused, the board warns.
   * The prediction below decides when the "boron too low" warning shows: the core is predicted less than
   * SIMPLE_SD_MARGIN_PCM subcritical with the shutdown bank fully out.
   * THE PREDICTION IS AT THE NO-LOAD STATE, FROM THE PLANT'S STATE (critic round 2): the kinetics
   * module's own terms evaluated with the shutdown bank out, the control bank where it is, today's
   * boron, xenon and pressure, and the moderator AND fuel at the no-load Tavg 547 °F (286.11 °C) or
   * the current Tavg if colder — the zero-power state a tripped plant cools to. The first build added
   * the bank's worth to the LAST STEP'S total, which after a trip still carried the hot fuel's Doppler
   * and the hot moderator: cooling won back ~500 pcm and a 250 ppm dilution went critical on the
   * shutdown rods (critic MEASURED, −1 pcm, 39 % power). It also read 0 after a load or Try again
   * (an unsaved field), cancelling a pull in progress. Nothing here is cached: a restore predicts
   * exactly what the original run predicted. Not covered: xenon decaying AFTER the bank is out.
   * Simulator-only rule, declared. */
  var SIMPLE_SD_MARGIN_PCM = 500;
  var SIMPLE_POWER_SCREEN_PCT = 5000;   /* the model-held power screen on the simplified plant */
  function sdNoLoadRhoPcm(eng) {
    var K = RD.kinetics, kin = eng.rx && eng.rx.kin;
    if (!kin) return -Infinity;
    var T = Math.min(G.primaryTavg(eng.sys), DC.DUMP.tavg_noload_c);
    var groups = [{ steps: eng.rodSteps, max_steps: BANK(), worth: eng.rodBank[0].worth },
                  { steps: BANK(), max_steps: BANK(), worth: eng.rodBank[1].worth }];
    return K.reactivity(kin, T, T, eng.cv.boron_ppm, groups, eng.sys.P) * 1e5;
  }
  function sdPullWouldCrit(eng) {
    return sdNoLoadRhoPcm(eng) > -SIMPLE_SD_MARGIN_PCM;
  }
  /* THE WARNING, NOT A LOCK (OWNER RULING 2026-12-16, "Go with your proposals" — RULINGS.md, items 2
   * and 3): nothing is refused. The board shows this while the shutdown bank is short of full out and
   * a pull would be unsafe; Reset withdraws the bank anyway. The prediction above keeps it honest. */
  function sdPullWarning(eng) {
    if (eng.simplified !== true || !(eng.sdSteps < BANK())) return null;
    if (eng.rodSteps > 0) return 'Control rods not fully in: pulling the shutdown rods can make power jump in a fraction of a second';
    if (sdPullWouldCrit(eng)) return 'Boron too low: pulling the shutdown rods can make power jump in a fraction of a second';
    return null;
  }
  /* THE ROD INSERTION LIMIT (#507 §B, wave 8) — [adopted tune] pwr1's power-dependent curve
   * on this bank: NO limit below 5 % power (a startup drives the bank deep; boron and the
   * shutdown bank hold the margin), then the %-withdrawn floor ramps linearly 5 → 70 % at
   * 100 %. Control bank ONLY (the shutdown bank's evolutions are deliberate). On this plant
   * it is DISPLAY AND ANNUNCIATOR only — no automatic rod channel exists to stop — and the
   * consumers are the shared ROD LIMIT LO / LO-LO rows [sourced WTSM 8.4 ML11223A256:
   * "Rod Limit Low setpoint = RIL + 10 steps", "Rod Limit Low-Low setpoint = RIL"; the
   * shell overrides the shared row's 40-fine-step setpoint to 10 of THIS bank's steps —
   * the same physical number in this bank's own currency]. */
  var RIL = { min_power_pct: 5.0, lo_pct: 5.0, hi_pct: 70.0 };
  function insertionLimitSteps(P_pct) {
    if (!(P_pct > RIL.min_power_pct)) return null;
    var f = Math.min((P_pct - RIL.min_power_pct) / (100 - RIL.min_power_pct), 1);
    return Math.round((RIL.lo_pct + (RIL.hi_pct - RIL.lo_pct) * f) / 100 * BANK());
  }
  var SCRAM_S = 2.5;             /* control bank full insertion on a trip — [tune], adopted
                                  * with SD_SCRAM_S from pwr1's 2.5/2.0 pair (#506.3): the
                                  * shutdown bank inserts slightly FASTER, both are ramps */
  var SD_SCRAM_S = 2.0;          /* shutdown bank insertion on a trip, [tune] */

  /* THE DESIGN-POINT ENTHALPY MAP (#502). A scalar h booted every node isothermal at TREF —
   * zero loop delta-T at 100 % power — and the plant spent its first minute developing its
   * own split: measured, power rang 100 -> 76.6 % at t = 2.9 s with a 64 psi pressure sag
   * and a 7-point level dip on every free-play start. Seeding the split kills the ring:
   * same 120 s ride, power min 98.2 %, pressure min 2214 psia.
   *
   * DONOR-CELL: a node's h is its OUTLET state (measured at a 600 s settle), so `core` is a
   * HOT node and `sg_primary` a COLD one — not midpoints. Off-loop nodes are stagnant and
   * keep whatever they boot with; TREF is what the settled plant carries there.
   *
   * Derived from the config constants (TREF, DT0_C, P0), not from the measured settle — the
   * constants stay the authority (Hard Rule 9). The residual drift used to be ~1.3 degC and
   * the settle used to read 287.45/318.98 degC; #647 found that gap was the FUEL SEED reading
   * the leg average where the ride reads the `core` node, and fixing it leaves +0.07 degC (see
   * the createReactor call below). What is left is the RCP heat: the IC seeds fission at the
   * IC's own power fraction, while the settled core runs ~0.44 % below it because pump heat
   * makes up the balance to the turbine's 300 MWt draw. Bounded by the run_pwr2_engine
   * no-command ride check.
   *
   * The kinetics REFERENCES stay at TREF: re-pointing createReactor's coolTemp_c and the
   * criticalBoron trim at the hot-leg temperature was measured (2026-08-21) to detonate —
   * power 928 % in one step, beyond-model latch — because TREF is the self-consistent
   * reference the reactivity chain is normalized against, not a wiring afterthought. #647
   * moves ONLY the fuel seed, and the trim still reads the leg average; measured stable. */
  function designHmap(tavg_c, dt_c, P_mpa) {
    /* Generalized for the ICs (#507 §F, wave 7): the same donor-cell map about ANY settled
     * operating point — Tavg from the Tref program, the loop split scaling with power.
     * Wave 10 adds the pressure (the shutdown IC is depressurized). No-arg call = the
     * hot-full-power design point, byte-identical to the #502 original. */
    var Tm = tavg_c === undefined ? TREF : tavg_c;
    var dT = dt_c === undefined ? DT0_C : dt_c;
    var Pm = P_mpa === undefined ? P0 : P_mpa;
    var hH = W.h_l(Tm + dT / 2, Pm), hC = W.h_l(Tm - dT / 2, Pm);
    /* TEN nodes since #583 — there is no `pressurizer` key because there is no pressurizer
     * NODE; the vessel is Layer 5's and seeds itself in createPressurizer. */
    return { downcomer: hC, lower_plenum: hC, core: hH, upper_plenum: hH, hot_leg: hH,
             sg_primary: hC, crossover: hC, rcp: hC, cold_leg: hC,
             vessel_heads: RD.loop.headMix(hC, hH) };   /* seeded where the bypass and the guide tubes hold it (#858, #976) */
  }

  /* THE INITIAL CONDITIONS (#507 §F, wave 7). Each is a SETTLED construction — the #502
   * lesson generalized: every state variable placed at ITS OWN equilibrium for the point,
   * so free play opens without a ring.
   *   - Tavg comes from the plant's own Tref program at the IC's dispatch (at power), or
   *     from the SG side at no load — Tsat of the sourced 1005 psig no-load pressure
   *     (Ginna's own 547 degF / 1005 psig pair, which since #508/#645 is ALSO the Tavg
   *     program's `tavg_noload_c` anchor — the two AGREE now, and this note said otherwise
   *     until #646. The anchor USED to be the WTSM 4-loop 557 degF, whose saturation pressure
   *     of 1106 psia sits ABOVE this plant's 1085 psig MSSV pop — MEASURED, and the reason the
   *     no-load plant was anchored to its own steam side in the first place. The HZP dumps
   *     still boot in PRESSURE mode at 1005 psig: the sourced no-load lineup, and the thing
   *     that holds the plant there).
   *   - Kinetics/xenon/decay-heat seed at the IC's own power equilibrium (createKinetics'
   *     convention); boron is trimmed AT the IC's own moderator temperature.
   *   - hot_zero_power is SUBCRITICAL by the adopted 1000 pcm margin (+100 ppm at the
   *     10 pcm/ppm worth), control bank IN, shutdown bank OUT (WTSM 8.1.1: withdrawn
   *     prior to criticality) — pulling the control bank toward criticality IS the
   *     startup. Fission power seeds at THE SOURCE EQUILIBRIUM for the margin the trim
   *     actually landed — S·Lambda/(-rho), 1.93e-9 at hot zero power (#536); it used to
   *     seed the retired engine's 1e-6 literal, back when this plant had no source. Its decay
   *     heat and xenon are those of a core shut down ninety days ago (SHUTDOWN_H, #863; it was a
   *     clean core with none until 2026-12-26).
   * cold_shutdown is NOT here YET: the RCP restart it was blocked on exists since wave 9
   * (rcp_start below) — what remains is the cold state's OWN settled construction (a
   * depressurized RHR-held plant, the #468 bank/trim order on a real shutdown bank), the
   * next wave's work, recorded in #507. */
  /* ONE OPERATING HISTORY FOR THE THREE SHUTDOWN PRESETS (#863) *(OWNER, 2026-12-26: "863: yes, cold starts should probably
   * have some decay heat.")*: full power until xenon and decay heat were at equilibrium, then shut down
   * NINETY DAYS ago, a plant at the end of a long outage. Before this they carried 0.01 W. kinetics.shutdownInventories gives
   * iodine, xenon and the decay groups from the one time, so they cannot disagree: 0.077 % of rated, 230 kW, no xenon.
   * What decides the time is the heatup: [sourced] WTSM 19 (ML11223A342 p.19-4) "the reactor coolant begins to heat up at a
   * rate of approximately 50°F per hour" on pump heat. MEASURED, the manual's section 5.2 ride, full stack, seed 42, by the
   * decay heat at the start: 742 kW (about five days) 90 degF in the worst hour and PRESSURIZER LEVEL to 86 %; 452 kW
   * 79 degF, 68 %; 215 kW 70 degF, 52 %; none 62 degF, 43 %. Any time past five days leaves the startup's boron and rods
   * alone (xenon under 0.4 ppm). The same time on all three, so a colder preset never carries more heat than a warmer one. */
  var SHUTDOWN_H = 90 * 24;
  var ICS = {
    /* ---- THE AT-POWER BANK POSITION IS SOURCED, AND IT IS NOT THE TOP STOP (#704) ----------
     * Both at-power ICs used to fall through to `BANK()` below and boot at 627 of 627 — the
     * bank's own upper stop — because `criticalBoron` trims boron AT the bank position, so any
     * position is self-consistent and nothing forced the question. The consequence was NOT
     * cosmetic: manual rod control is the only rod control this plant has, and MEASURED full
     * stack (SimulationService + ControlLayer, 0.02 s step, 100 MWe held, 3 plant-hours),
     * commanding the bank out from the design point moved settled Tavg by **-0.01 degF**. The
     * operator had no upward authority at all. From 606 the same command moves it **+4.67 degF
     * (+2.59 degC)**; downward authority is unchanged (-9.67 degF for 40 steps in, against
     * -9.54 before). #704, and the ruling behind it is dated 2026-09-10.
     *
     * WHERE 606 COMES FROM — three sourced numbers and this plant's own step scale:
     *   - **NUREG-1431 Rev 4 STS Bases B 3.2.3A (ML12100A228)**: *"The control banks must be
     *     positioned within the core in accordance with their insertion limits and Control Bank
     *     D should be inserted near its normal position (i.e., 210 steps withdrawn) for steady
     *     state operation at high power levels."*
     *   - **WTSM 8.1 §8.1.5.4 (ML11223A252)**: the top of the core is **231 steps**, and the
     *     Bank Overlap Unit counts the four-bank withdrawal program. §128.4 of PWR2_VALIDATION
     *     walks that program out: full control-bank withdrawal = **627 BOU counts**, which IS
     *     this plant's `max_steps`. So at power, with banks A/B/C fully withdrawn and D at 210
     *     of its 231, the BOU reads **627 - (231 - 210) = 606**.
     *   - **C-11, the control bank D withdrawal interlock (WTSM 8.1 §8.1.7.3, ML11223A252;
     *     WTSM 12.2 §12.2.4.1, ML11223A301)**: *"demanded bank D position > 223 steps"*, i.e.
     *     BOU **619** — the CEILING, not the operating point. 606 sits 13 counts under it, and
     *     the operator has those 13 plus the 8 to the physical stop.
     * It is also **167 steps clear of this plant's own rod insertion limit** at 100 % power
     * (`insertionLimitSteps(100)` = 439), so the plant no longer boots against a stop and does
     * not boot against its own annunciated floor either.
     *
     * WHY 50_percent CARRIES THE SAME NUMBER rather than a deeper one: **WTSM §19.4 Plant
     * Operations (ML11223A342)** — *"The control rods are nearly fully withdrawn during all
     * phases of power operations (except for short-term transients). The increase in power
     * defect associated with a power escalation, is thus overcome with boron dilution."* Boron
     * carries the power defect, not the bank, and the trim below does exactly that. Leaving
     * `50_percent` on the fallback would also have given the free-play menu a plant whose rods
     * are FURTHER OUT at half power than at full — visible, and backwards.
     *
     * THE DESIGN POINT DOES NOT MOVE. Measured, 3 plant-hours from each: Tavg 580.30 degF,
     * pressurizer level 61.48 %, 99.58 % power, 100.00 MWe — identical to 0.01 degF at every
     * bank position swept from 439 to 627, because `criticalBoron` re-trims. ONLY BORON MOVES:
     * **621.0 -> 612.3 ppm** at full power and **776.5 -> 768.4 ppm** at half. The cost is
     * SHUTDOWN MARGIN, and it is stated rather than buried: the worth insertable on a scram
     * falls **7744 -> 7656 pcm** (control bank 4068 -> 3980 from 606, shutdown bank 3676
     * unchanged) — 88 pcm, 1.1 %, which is the rod worth the plant is now holding in reserve
     * for the operator instead of parking on a stop. */
    hot_full_power: { pf: 1.0, load_mwe: 100, ctrl_steps: 606 },
    '50_percent':   { pf: 0.5, load_mwe: 50,  ctrl_steps: 606 },
    /* TMI-2 AT 97 % (#934): the free-play accident start's plant, hot_full_power at 97 MWe. The
     * failures and the timed trip are not here: scenarios/start_tmi2.js, run by the service. */
    three_mile_island: { pf: 0.97, load_mwe: 97, ctrl_steps: 606 },
    /* DAVIS-BESSE AT 9.5 % (24 September 1977): the free-play start's plant. low_power's dispatch and bank (10 MWe
     * costs 9.604 % thermal; 1977's 263 MWt is 9.5 %, ML19322C511 p. 3), with xenon at its equilibrium instead of
     * xenon_free, so the plant holds still while the player waits. The turbine trip and the dumps that carry the
     * steam are the start's `setup`; the failures and the timed feed loss are scenarios/start_davis_besse.js. */
    davis_besse: { pf: 0.09604, load_mwe: 10, ctrl_steps: 507 },
    /* SMALL-BREAK LOCA (owner, 2026-12-14: "Build 1-4 for now."): the guided free-play start's plant,
     * hot_full_power unchanged. Its own id only so the start can carry its break and its list; the
     * break and the timed injection are scenarios/start_sbloca.js. */
    small_break_loca: { pf: 1.0, load_mwe: 100, ctrl_steps: 606 },
    /* STEAM LINE BREAKS (owner, 2026-12-14: "When done with the steam leaks, create scenerios for both leak
     * locations"): the two guided free-play starts' plants, hot_full_power unchanged. Their own ids only so each
     * start carries its break and its list: scenarios/start_slb_outside.js and start_slb_inside.js. */
    steam_break_outside: { pf: 1.0, load_mwe: 100, ctrl_steps: 606 },
    steam_break_inside:  { pf: 1.0, load_mwe: 100, ctrl_steps: 606 },
    /* THE BEGINNING OF ASCENSION *(OWNER, 2026-09-04, #619 item 28 / #624: "50% power was an
     * arbitrary choice. Why don't we start at the beginning of ascension instead.")*.
     *
     * `pwr_raise_power` used to declare `from: '50_percent'`, and every at-power IC boots the
     * control bank FULLY OUT (see `ctrlSteps` below). So the leg began on the top stop and all
     * five of its "Withdraw N steps" instructions were NO-OPS — measured by injection, because
     * a source read cannot see it: wiring the withdrawals in as real rod_nudge commands left the
     * replay BYTE-IDENTICAL at power_pct 100.55, since rod_nudge adds to rod_target and the
     * target clamps at BANK(). No acceptance read the bank, so the replay certified an ascension
     * whose rods cannot move — while a player, arriving through the startup chain with the bank
     * at 227, was operating a different plant.
     *
     * These numbers are what `pwr_startup` actually hands over, measured through the same
     * harness: power 10.54 %, 10.0 MWe, control bank 227 of 627, boron 718.8 ppm, turbine
     * latched and on the grid. That start leaves 400 steps of travel for the leg to use.
     *
     * NOT IN THE FREE-PLAY PICKER, deliberately, like hot_shutdown (ui/app.js): it is the seam
     * between two checklists, not a state a player picks. Nothing enumerates ICS except the
     * unknown-name error message below, so adding an entry costs no gate.
     *
     * ⚠ `pf` IS DERIVED FROM `load_mwe`, NOT TYPED BESIDE IT (#650). The two are not
     * independent: `load_mwe` is the turbine's draw and the plant honours it EXACTLY
     * (measured: mwe_output 9.99999995 against a load_target 10, imbalance 4.7e-8 MWe),
     * while `pf` only SEEDS the fission, the decay/xenon equilibrium and the leg split
     * (`dT0 = DT0_C * ic.pf`). The declared 0.105 was the thermal fraction `pwr_startup`
     * handed over on a 2026-09-04 tree; on this one, 10.0 MWe costs **9.604 %** thermal, so
     * the seed was 9.3 % high and the IC — whose whole contract is to open SETTLED — rang
     * 10.50 -> 9.60 % over its first 600 s. Measured at #650, on the same harness as every
     * other figure here. `load_mwe` is the authority because the turbine enforces it; `pf`
     * follows the plant's own heat rate at that draw and is re-measured when it moves.
     *
     * ⚠ XENON-FREE *(OWNER RULING, 2026-09-24, option selection "Rebuild the preset"; option text,
     * not verbatim: "Make the low-power starting condition match what the startup walkthrough
     * actually hands over (no xenon)")*. The createKinetics default seeds iodine and xenon at the
     * IC's OWN power equilibrium, i.e. a plant that has run at 10 % for days; the startup hands over
     * a core that went critical minutes ago (MEASURED then: xenon 0.008 % of the full-power
     * equilibrium, iodine 0.9 % of its 10 % equilibrium). So `xenon_free` seeds I = X = 0.
     *
     * ⚠ THE BANK AT 507 *(OWNER RULING, 2026-12-09, #870, selected "Re-derive low-power IC
     * (Recommended)"; option text: "Move the low_power starting condition to what the new startup
     * actually hands over (bank ~507, its boron re-trims itself)")*. Was 222, the 719 ppm startup's.
     * MEASURED on the 920 ppm startup (run_walkthrough_routes, seed 42): handed over at bank 507 /
     * 920 ppm / 539.9 degF from the menu, 508 / 920 / 542.3 on the chain, both still warming at
     * 9.2 %. This state's criticalBoron trim lands at **916.9 ppm** at the programme Tavg (550.4
     * degF) and opens settled: 9.55-9.60 % power over 90 min hands-off, Tavg 550.4 -> 549.0 as
     * xenon starts. From it the raise leg ends at bank 602, from the chain at 603 (design 606).
     * Decay heat is still seeded at the 10 % equilibrium (0.60 %); the handover carried 0.29 % when
     * last measured (2026-09-24) -- left. */
    low_power:      { pf: 0.09604, load_mwe: 10, ctrl_steps: 507, xenon_free: true },
    /* #932 THE HELD-POWER START: the plant `pwr_raise_power` hands `pwr_hold_power`, for a menu start. Full load, bank near
     * the top, almost no xenon, and a decay heat that has not built up yet, so REACTOR POWER (fission) reads about 101 %.
     * `kin_seed` is read off the raise leg's own end state, (seed 42, #931, full stack, 2026-12-10). */
    full_power_fresh: { pf: 1, load_mwe: 100, ctrl_steps: 599, kin_seed: { I: 124.2, X: 9.73, H: [0.02718, 0.01726, 0.00175, 0.00092, 0.00002, 0] } },
    /* afw_lineup + sg_mass_frac (#808): Mode 3 runs on the motor-driven aux feed pump, main feed
     * secured (the block after the turbine latch in createEngine). The SG boots at the aux feed
     * hold's own level, not main feed's 65 % program: mass fraction 0.7321 reads 36.5 % narrow
     * range, where the `afw_level` channel (33 +/- 5 %, WTSM 19 step 15) settles on the decay heat and
     * the pumps' (#863; 0.7338 and 36.7 % with no decay heat) —
     * MEASURED, the 65 % boot boiled off to 36.5-37.0 % and held there (0.45 %/plant-minute on
     * the way down, 65 plant-minutes) — settled construction, not a first hour of drift. */
    hot_zero_power: { pf: 0,   load_mwe: 0, subcritical: true, shutdown_h: SHUTDOWN_H, afw_lineup: true,
                      sg_mass_frac: 0.7321 },
    /* THE SHUTDOWN IC (#507 wave 10) is MODE 4, HOT SHUTDOWN — 250 degF / 350 psig,
     * RHR-held, RCPs secured, both banks in, the P-11 blocks taken (the cooldown's own
     * lineup). It is deliberately NOT Mode 5: Layer 0's property floor is 0.1 MPa, whose
     * saturation temperature is 211 degF, so a secondary at or below Mode 5's 200 degF
     * boundary is UNREPRESENTABLE — an SG pinned at the floor would pour false heat into
     * a colder primary for ever (measured reasoning in PWR2_VALIDATION §74). Mode 5 waits
     * on a Layer-0 extension below the floor — a review call, recorded in #507.
     * The #468 order is STRUCTURAL here: boron trims with the shutdown bank OUT, the bank
     * inserts AFTER, so its 3676 pcm is margin in RODS, not boron.
     * Heaters in hand at the idle that holds pressure, spray in hand and shut, like Mode 5: see
     * the pzDrivers note (#624, #865). */
    /* rhr_hx (#863): the RHR exchanger split that carries this preset's decay heat, so the plant holds where it is placed.
     * MEASURED, full stack, 6 plant-hours untouched: here 0.017 gives 250.0 -> 249.2 -> 248.3 degF (0.016: 250.9);
     * cold_shutdown 0.10 gives 122.0 -> 122.5 -> 122.5 degF (0.095: 123.7). Pressure within 13 psi, level 25.0 %. */
    /* pzr_level 0.25 (#510 H-2, owner-ruled 2026-08-23): the LEVEL PROGRAM's own value at
     * 250 degF (levelProgram clamps to 25 % there) — settled construction, every state at
     * its own equilibrium. The old 0.30 booted the controller 5 points above program, so
     * the untouched ride opened with a standing drain demand. */
    hot_shutdown:   { pf: 0, load_mwe: 0, subcritical: true, shutdown_h: SHUTDOWN_H, cold: true,
                      tavg_c: 121.1, P_mpa: 2.51, pzr_level: 0.25, rhr_hx: 0.017 },
    /* MODE 5, COLD SHUTDOWN (#524, 2026-08-31) — representable since Layer 0's floor moved
     * 0.1 -> 0.002 MPa: the SG secondary lands at P_sat(50 degC) ~ 0.0124 MPa (1.8 psia), a
     * state the old floor pinned at 211 degF. 122 degF / 363 psia is the retired preset's
     * own point and what the manuals' cooldown procedures already print; construction is the
     * wave-10 Mode 4 lineup one step colder — RHR aligned HX-shut (the hold), RCPs SECURED,
     * heaters in hand at the idle and the spray in hand and shut (#624, #865; the lineup Mode 4
     * shares, see the pzDrivers note), dumps OFF, P-11 blocks taken, accumulators
     * isolated, and the #468 order pays the shutdown bank's worth in RODS, not boron. */
    cold_shutdown:  { pf: 0, load_mwe: 0, subcritical: true, shutdown_h: SHUTDOWN_H, cold: true,
                      tavg_c: 50.0, P_mpa: 2.5, pzr_level: 0.25, rhr_hx: 0.10 }
  };

  /* ratedInventory() -> kg, the primary coolant mass at the hot-full-power design point: THE
   * denominator of `core_inventory_pct` and of the containment sump's scale (#862). It was
   * `sys.M_total` at construction, i.e. whichever initial condition the session booted, so the
   * six starts hold 35,457-45,878 lbm (16,083-20,810 kg) and every one read 100.0 %. MEASURED
   * on a Mode 5 boot taken to Hot Standby on program level: 78.8 %, under the 90 % alarm, with
   * nothing missing. Like `rated_steam` this is frozen at the RATED point for every preset, so
   * one plant state reads one number; a cold plant holds more water and says so (127 %).
   * Built from the same constructors the hot_full_power IC uses and cached, not typed. */
  var _ratedM = null;
  function ratedInventory() {
    if (_ratedM === null) {
      var t = DC.tref(1);
      _ratedM = S.createPlant({ h: designHmap(t, DT0_C, P0), P: P0, dryWalls: true,
        extraMass: PZ.extraMassFn(PZ.createPressurizer({ P: P0, level_frac: PZ.levelProgram(t) })) }).M_total;
    }
    return _ratedM;
  }

  function createEngine(opts) {
    opts = opts || {};
    var icName = opts.initial_state === undefined || opts.initial_state === null
                 ? 'hot_full_power' : opts.initial_state;
    var ic = ICS[icName];
    if (!ic) {
      throw new Error('pwr2_engine: unknown initial_state "' + icName + '" — this engine has ' +
                      Object.keys(ICS).join(' / '));
    }
    /* the IC's operating point: Tavg from the Tref program at power, from the sourced
     * no-load steam pressure at hot zero, from its own declared point when cold (the ICS
     * header); pressure is the design point except for the depressurized shutdown state */
    var tavg0 = ic.cold ? ic.tavg_c
              : ic.pf > 0 ? DC.tref(ic.load_mwe / MWE_RATED) : W.T_sat(G.SG.P_noload);
    var icP = ic.cold ? ic.P_mpa : P0;
    var dT0 = DT0_C * ic.pf;
    /* THE COLD LINEUP'S PRESSURE HOLD (#510 H-2). The heater ladder boots lined up AT the
     * shutdown pressure — constructor state, the operator's standing lineup, NOT a dialed
     * command (the pzr_setpoint_mpa command still clamps to the sourced 1700-2500 psig board
     * span, WTSM 10.2 — that span is the at-power PCS dial, and this seed does not touch it).
     * Below P-11 the real plant holds pressure by PROCEDURE — the operator jogging heaters —
     * and a preset is that procedure already performed (the #460 rods-in-MANUAL argument).
     * THE SETPOINT SEED IS NOT THE SAME THING AS THE HEATERS BEING IN AUTO, and since #624 BOTH
     * cold lineups boot them in MANUAL — the seed is what the ladder comes back to when the heatup
     * step presses AUTO. See the pzDrivers note.
     *
     * AND THE SEED IS NOW FLOORED AT THE BOARD SPAN'S OWN BOTTOM (#755 item 11)
     * *(OWNER RULING, 2026-09-15: selected "Floor the Mode 5 seed to 1700 psi" from three
     * options, on his report "since i cant set the SET PZR PRESSURE box to below 1700, why
     * dont we not allow this number to go belopw 1700 psi. Then hen we activate the heater
     * during startup it will start raising pressure right away.")*. The paragraph above is
     * exactly the argument that let a CONSTRUCTOR seed sit under the span its own board box
     * refuses: the box drew 362.6 psia while publishing a 1700-2500 psia span (measured on the
     * cold boot), and `pwr_cooldown`'s ramp down to 2.50 MPa CLAMPS at 11.72, so the one plant
     * state disagreed with itself by ~1337 psi depending how the player reached it. The floor
     * is READ from `PZ.CONTROL.setpoint_min_mpa`, never retyped, so this seat and the clamp at
     * stepPressurizer cannot drift apart.
     *
     * IT MOVES NOTHING UNTIL THE PLAYER ACTS — the property the ruling rests on, MEASURED, not
     * argued (2026-09-17, full stack from `cold_shutdown` with heatup steps 1-7 replayed, at
     * the start of step 8; the heaters booted at 0 then): both cold lineups boot in MANUAL
     * (see the pzDrivers line below), so the seat has no actuator. Nothing pressed, 10
     * plant-minutes: 363.14 -> 363.19 psia, heater 0.0 %, spray 0.00 % — the same two numbers
     * the unfloored seed gives. SPRAY AUTO alone, 10 plant-minutes: 363.14 -> 363.19 psia,
     * `spray_valve_pct` 0.00 throughout, because the spray ladder opens 25 psi ABOVE setpoint
     * and the cold plant sits ~1337 psi below it.
     *
     * WHAT IT DOES CHANGE is the one press the ruling is about. HEATER AUTO, floored: the bank
     * goes to 100 % (157.8 kW) and stays there, and the plant crosses the 664.7 psia accumulator
     * cover gas at t+37.5 plant-minutes (669.3 psia, mean 8.17 psi/plant-minute; the crossing is
     * read on 60 s broadcasts at 600x, so +-0.5 min). UNFLOORED, the identical press moves
     * 363.14 -> 375.12 psia in 130 plant-minutes (0.092 psi/plant-minute) and NEVER reaches the
     * window, because the heaters idle at 11.3 % (17.8 kW) already on setpoint.
     *
     * THE SWEEP FOR OTHER CONSUMERS (owed by the parked work, done 2026-09-17). `pz.setpoint_mpa`
     * is read in exactly three places: the heater/spray error at `pwr2_pressurizer.js` ~931, the
     * clamp above it, and `pwr2_shell.js`'s `control_state.pressure_setpoint` publish. NO
     * protection, alarm, instrument or scenario reads it. Board-side, the publish feeds the SET
     * PZR PRESSURE box (now inside its own published span, which was the report) and the PRIMARY
     * PRESSURE tile's NORMAL band, which on the cold board moves 338-413 -> 1675-1725 psia: the
     * cold plant now reads BELOW its normal band instead of inside it, which is the true reading
     * and is the same thing the heaters going to 100 % says. A pre-change SAVE still restores its
     * own 2.5 MPa setpoint — `pz` is snapshotted whole and the setpoint is the player's value,
     * so that is restore working, not a migration gap. */
    var pz = PZ.createPressurizer({ P: icP,
      setpoint_mpa: ic.cold ? Math.max(ic.P_mpa, PZ.CONTROL.setpoint_min_mpa) : undefined,
      level_frac: ic.cold ? ic.pzr_level : PZ.levelProgram(tavg0) });
    var hmap = designHmap(tavg0, dT0, icP);
    /* the shutdown IC boots with its RCPs SECURED and the loop still (natural circulation
     * on an isothermal loop is zero; the heatup's first act is the wave-9 rcp_start) */
    /* `opts.dryWalls` builds the PRE-#574 plant — no metal anywhere — and exists so the metal
     * walls can be A/B'd against their own absence on the real engine. It is a TEST SEAM and is
     * declared as one: nothing in the shipped stack passes it, and zeroing the masses instead is
     * not a substitute (measured 2026-08-28: M -> 1e-9 divides the lump temperature by ~nothing,
     * the wall goes non-finite, and the "dry" plant then sits at a frozen Tavg through a scram —
     * an A/B that looked like a result and was an arithmetic failure). */
    var sys = S.createPlant(ic.cold
      ? { h: hmap, P: icP, extraMass: PZ.extraMassFn(pz), omega: 0, pumpTripped: true, mdot: 0,
          dryWalls: opts.dryWalls }
      : { h: hmap, P: icP, extraMass: PZ.extraMassFn(pz), dryWalls: opts.dryWalls });
    sys.M_rated = ratedInventory();      /* #928: what the loop calls half empty against */
    /* completeness is structural: a node the map misses falls back to Layer 3's 1250 kJ/kg
     * silently — refuse to build a plant with a mis-seeded node instead */
    sys.nodes.forEach(function (n) {
      if (hmap[n.id] === undefined) throw new Error('pwr2_engine: designHmap has no entry for node "' + n.id + '"');
    });
    /* fission seeds at the IC's power (kinetics/xenon/decay at that power's own equilibrium
     * — the createKinetics convention). A SUBCRITICAL IC gets a PROVISIONAL seed here and is
     * re-seeded at its own source equilibrium below, once the boron trim and the rod lineup are
     * settled and the reactivity is known — see the block after `if (ic.cold)`. The kinetics
     * REFERENCES stay at their defaults — see the detonation note above. */
    var powf = ic.pf > 0 ? ic.pf : 1e-6;
    /* ⚠ THE FUEL IS SETTLED AGAINST THE `core` NODE, WHICH IS WHAT `stepFuel` WILL DRIVE IT
     * WITH (#647, 2026-09-06). This passed `tavg0` — the LEG AVERAGE — while every step of
     * the ride settles the fuel against `coreTemp(sys)`, the donor-cell OUTLET node, which is
     * `tavg0 + dT0/2` by designHmap's own construction. So the at-power ICs did not open at
     * their own equilibrium at all: the fuel booted 18.1 degC cold at hot full power, the
     * criticalBoron trim below inherited that error through `rx.fuel.T_fuel_c`, and the plant
     * then bought the missing Doppler back by cooling the moderator until it was critical
     * again. That drift IS the 2.4 degF gap #647 was opened on — the plant settling 1.3 degC
     * below its own design point and never reaching the pressurizer level program's 61.5 %
     * knot. It is a CONSTRUCTION defect, not a plant characteristic: the ICS header's rule is
     * that every state variable is placed at ITS OWN equilibrium, and this one was placed at a
     * different node's.
     *
     * MEASURED, 3000 s from each at-power IC (before -> after, settled Tavg, degF):
     *     hot_full_power  577.675 -> 580.228   (program knot 580.10)
     *     50_percent      561.633 -> 563.707   (program knot 563.55)
     *     low_power       550.551 -> 550.878   (program knot 550.31)
     * and at hot full power the whole design point arrives with it: SG 807.88 -> 825.90 psia
     * against a design 825, pressurizer level 58.85 -> 61.55 % against a program 61.50. THREE
     * independent design constants landing inside 0.15 % is the evidence this is the defect
     * and not a tuning — none of them was touched.
     *
     * NOT THE DETONATION THE designHmap NOTE WARNS ABOUT. That was re-pointing createReactor's
     * coolTemp_c AND the criticalBoron trim at the hot-leg temperature (2026-08-21, 928 % in one
     * step). Only the FUEL seed moves here; the trim below still reads `tavg0`, because the
     * moderator temperature the reactivity chain is normalized against IS the leg average —
     * `stepKinetics` derives exactly that when no override is passed. Measured stable: power
     * settles 99.559 %, no latch.
     *
     * Read off the BUILT plant rather than recomputed, so designHmap's node map and this seed
     * cannot drift apart. The no-load and cold ICs have dT0 = 0 and are byte-identical. */
    var rx = R.createReactor({ P: powf, coolTemp_c: tLeg(sys, 'core'),
                               I: ic.xenon_free ? 0 : undefined, X: ic.xenon_free ? 0 : undefined });
    if (ic.kin_seed) { rx.kin.I = ic.kin_seed.I; rx.kin.X = ic.kin_seed.X; rx.kin.H = ic.kin_seed.H.slice(); }
    /* TWO BANKS (#506.3, 2026-08-22): control + shutdown, worths from the kinetics module's
     * own gated pair (WTSM 2.2 Table 2.2-1: 4068 / 3676 pcm — the citation, ML11216A051, is
     * NOT in the corpus; the figures are cited-but-uncorroborated, recorded in
     * PWR2_VALIDATION). The old single-bank literal (worth 0.08 = 8000 pcm) was unsourced
     * and bypassed that pair. Both banks FULLY WITHDRAWN at the hot-full-power IC —
     * sourced practice (WTSM 8.1.1: shutdown banks withdrawn prior to criticality; Ginna
     * B 3.1.1: SDM held by the withdrawn bank, in corpus). The 200-step count is [derived],
     * unverified — no corpus document publishes a step total (Ginna TS defers to the COLR).
     * Withdrawn banks contribute exactly 0 pcm, so passing them to criticalBoron below is
     * numerically identical to the old `null` — measured, not assumed (#502's lesson). */
    /* HZP: control bank IN, the startup is pulling it; shutdown bank OUT (WTSM 8.1.1).
     *
     * `ic.ctrl_steps` places the bank EXPLICITLY, and it is new (#624). Without it an at-power
     * IC could only ever be built on its top stop, which is both what hid the ascension defect
     * (see the low_power note in ICS) and not what a real plant looks like — Ginna UFSAR
     * §15.4.5.1.1 (ML20339A101): "the reactor is operated with the RCCAs inserted only far
     * enough to permit load follow." Boron is trimmed AT this bank position by the criticalBoron
     * call below, so the pair stays self-consistent if either number moves. */
    var ctrlSteps = ic.subcritical ? 0
                  : (ic.ctrl_steps != null ? Math.min(ic.ctrl_steps, BANK()) : BANK());
    var rodBank = [
      { steps: ctrlSteps, max_steps: BANK(), worth: RD.kinetics.RODS.worth_control },
      { steps: BANK(), max_steps: BANK(), worth: RD.kinetics.RODS.worth_shutdown }
    ];
    /* boron trimmed AT the IC's own moderator temperature and rod lineup; the subcritical
     * margin is +100 ppm ON TOP of critical-with-rods-in, so criticality arrives partway up
     * the bank — a real startup. THE DECLARATION, CORRECTED (#510 M-14): the +100 ppm was
     * converted from "1,000 pcm" at the module's NOMINAL 10 pcm/ppm; the local worth is 11.4
     * hot and 13 cold (#868, was 21.3), so the margin it buys is ~1,140 pcm hot and ~1,300
     * cold. The ppm figure is what the construction holds. */
    var boron0 = RD.kinetics.criticalBoron(rx.kin, tavg0, icP, rodBank,
      rx.kin.X / rx.kin.X_eq_full, rx.fuel.T_fuel_c);
    if (ic.subcritical) boron0 += 0.01 / RD.kinetics.BORON.worth_per_ppm;
    /* THE #468 ORDER, structural: the trim above ran with the shutdown bank OUT, so its
     * worth lands as MARGIN IN RODS on top of the boron — inserting it BEFORE the trim
     * would make the solver pay the bank's 3676 pcm in boron and hand back a cold plant
     * with LESS boron than a hot one (#468's measured 671-vs-857 ppm inversion). */
    if (ic.cold) rodBank[1].steps = 0;
    /* ---- THE SUBCRITICAL SEED IS THE SOURCE EQUILIBRIUM, NOT A LITERAL (#536) --------------
     * `powf` above is 1e-6 — the RETIRED engine's source level, carried over with a comment
     * that said point kinetics had no source term. It has one now, and a subcritical core does
     * not sit wherever it was placed: it settles at P = S·Lambda/(-rho) (WTSM 2.1 §2.1.10,
     * N = S/(1-Keff)). Seeding the literal would open free play with a five-minute ring down
     * three decades — the exact symptom #536 is about, just transient — so the state is BUILT
     * at its equilibrium instead, which is the ICS header's own settled-construction rule (#502).
     *
     * IT HAS TO RUN HERE and not beside `powf`, because the equilibrium depends on the plant's
     * OWN reactivity, and that is not known until the boron trim (which reads `rx.kin`) and the
     * #468 bank order above have both settled. Measured at the two subcritical initial
     * conditions: hot zero power -1137.2 pcm -> 1.93e-9 (502 cps), Mode 4 hot shutdown
     * -4896 pcm -> 4.49e-10 (116 cps; 2026-12-10, #868). The rebuild also re-seeds the precursors, xenon and the
     * decay-heat ladder at that power, which is why it is a construction rather than an
     * assignment — a hand-set kin.P with the OLD precursor inventory jumps on the first step. */
    if (ic.subcritical) {
      var past = RD.kinetics.shutdownInventories(ic.shutdown_h * 3600);
      rx.kin.X = past.X;               /* the margin the source level is solved at includes it */
      var hCore0;
      for (var hn = 0; hn < sys.nodes.length; hn++) {
        if (sys.nodes[hn].id === 'core') { hCore0 = sys.nodes[hn].h; break; }
      }
      var rho0 = RD.kinetics.reactivity(rx.kin, tavg0, rx.fuel.T_fuel_c, boron0, rodBank,
                                        icP, hCore0);
      var pEq = RD.kinetics.sourceLevel(rho0);
      /* NaN means the trim landed at or above critical, which a subcritical IC by definition is
       * not — refuse rather than ship a plant seeded from a non-number (the designHmap rule two
       * blocks up: a mis-seeded state is worse than a build that stops). */
      if (!(pEq > 0)) {
        throw new Error('pwr2_engine: subcritical IC "' + icName + '" trimmed to rho = ' +
                        (rho0 * 1e5).toFixed(1) + ' pcm, which has no source equilibrium');
      }
      rx = R.createReactor({ P: pEq, coolTemp_c: tavg0, I: past.I, X: past.X, H: past.H });
    }
    /* the secondary lands where the primary's duty puts it: Tsec = Tavg − pf·(the design
     * split), P = Psat(Tsec). The full-power path keeps the module's own default literal
     * (byte-identical construction, the save-replay bar). */
    var sgDesign = G.createSG({});            /* the DESIGN point: 825 psia, Ginna outlet class */
    var sg = ic.pf === 1 ? sgDesign
           : G.createSG({ P: W.P_sat(tavg0 - ic.pf * (TREF - W.T_sat(sgDesign.P))),
                          mass: ic.sg_mass_frac === undefined ? undefined
                              : ic.sg_mass_frac * G.SG.mass_nominal });
    /* rated_steam is the RATED scale — every secondary normalization's denominator (main feed
     * is feed_frac × it, the dumps are 0.28 × it, the code safeties 0.84 × it, and the AFW
     * fraction divides by it). It is FROZEN ON BOTH AXES steamDemand reads: the RATED dispatch
     * (MWE_RATED, which is why `tb` is built with it below and only takes the IC's own dispatch
     * afterwards) AND the DESIGN steam pressure. Neither the IC's own load nor the IC's own SG
     * pressure may move this number — PWR2_VALIDATION.md:3808, "feed and turbine at the IC's own
     * dispatch with rated_steam still frozen at the RATED scale".
     *
     * #539: it was frozen on NEITHER axis. This line used the IC's own `sg.P`, so 50 % Power and
     * Hot Standby drifted +0.57 % / +0.88 %; and a second recompute in the cold branch below ran
     * AFTER the dispatch had been zeroed, so Mode 4 booted at 0.0000 kg/s — an inert feed train
     * behind a feed gauge reading back exactly what was dialled, and code safeties that indicated
     * OPEN while passing nothing. That recompute is now GONE rather than reordered: a reorder
     * leaves the same coupling for the next editor. (At Mode 4's own 0.2059 MPa this line alone
     * would have read 171.9449 kg/s, so the design pressure is load-bearing, not tidiness.) */
    var tb = TB.createTurbine({ load_target_mwe: MWE_RATED });
    var eng = {
      sys: sys, pz: pz, rx: rx, sg: sg, tb: tb,
      rl: RL.createRelief({}),
      /* the SG shrink/swell filter (#872, pwr2_instruments stepSwell) — primed on the first step */
      swell: {},
      cd: CD.createCondenser({ makeup_enabled: opts.hotwell_makeup }),   /* makeup/reject: coordinator recommendation pending owner ruling 2026-12-16 */
      /* at the IC's OWN dispatch (#885): the C-7 load references otherwise start at 100 %, so
       * every part-power start booted as a load rejection and held the dumps armed 3-4 min */
      dc: DC.createDumpCtl({ load_frac: ic.load_mwe / MWE_RATED }),
      /* THE COLD LINEUP BOOTS WITH THE ORIFICES OUT (#624 item 25, 2026-09-04). Mode 4 and
       * Mode 5 are the same RHR-held plant one step apart, and the source puts low-pressure
       * letdown on the RHR cross-connect in that regime, not on the orifices:
       *   [sourced] WTSM ch.19 (ML11223A342): "Coolant removal is accomplished by letdown,
       *   primarily from the residual heat removal system (RHR) … Letdown is via the
       *   RHR-to-CVCS cross-connect valve HCV-128."
       *   [sourced] NUREG-1431 Rev 4 Bases (ML12100A228): "During LTOP MODES, the RHR System
       *   is operated for decay heat removal and low pressure letdown control."
       * Every initial condition used to boot `letdownOpen = 1`, which is why the LETDOWN
       * selector had never changed anything a player could see — an orphan control on a board
       * whose plant was already lined up. The heatup checklist now has a step for it. */
      cv: CV.createCVCS({ boron_ppm: boron0, letdownOpen: ic.cold ? 0 : 1 }),
      ec: EC.createECCS({}),
      aw: AW.createAFW({}),
      fw: FWM.createFeedwater(ic.pf > 0 ? {} : { at_power: false }),
      dm: DG.createDamage({}),
      /* a plant AT POWER has BOTH startup-net blocks requested (#460, #601); below P-10 the
       * requests would be revoked anyway, and HZP boots without them — blocking is the
       * operator's startup action (ir_high_block then low_flux_block, the board's two block
       * buttons). The two travel together HERE and only here: an IC states a lineup, and an
       * at-power plant that had ascended through P-10 took both. During play they are
       * separate levers. The shutdown IC boots with the P-11 pair TAKEN — the cooldown's own
       * lineup ("Block SI is three actions", and the third was the pressure setpoint coming
       * down, already done).
       *
       * ⚠ THE DISCRIMINATOR IS `load_mwe`, NOT `pf`, AND THAT COST A CHECKLIST LEG (#650). It
       * read `ic.pf >= 0.1`, which is a THRESHOLD ON A SEED. When `low_power.pf` was re-derived
       * from its own dispatch — 0.105 to 0.09604, a 0.9-point correction to how much fission the
       * state is BUILT with — it crossed that literal, `low_power` booted with neither startup
       * block taken, and `pwr_raise_power` scrammed at step 4 on ir_high_flux: 14 red checks in
       * `run_checklist_pwr2` from a change that moved no protection and no setpoint.
       * "Has this plant ascended through P-10 and taken the operator's blocks?" is answered by
       * whether it is ON THE GRID, which is exactly the reasoning `if (!(ic.load_mwe > 0))` below
       * already uses for the turbine latch — *"Keyed on `load_mwe`, not on `subcritical` or `pf`:
       * the new `low_power` IC is subcritical by neither measure but IS on the grid at 10 MWe"*.
       * That comment was 180 lines away and this line did not learn from it.
       * IDENTICAL ON ALL SIX ICs UNDER BOTH SETS OF `pf` VALUES (checked, HR10): the only one it
       * moves is `low_power`, and only back to what it always meant. A seed can be re-derived;
       * the dispatch is what the turbine enforces. */
      /* ...and the SOURCE-RANGE block (2026-09-26): an at-power plant took it at P-6 on the
       * way up, three decades below P-10, so the same on-the-grid test states it */
      pt: PT.createProtection({ blockLowFlux: ic.load_mwe > 0, blockIrHigh: ic.load_mwe > 0,
                                blockSR: ic.load_mwe > 0,
                                blockLoPress: !!ic.cold, blockSI: !!ic.cold }),
      brk: null,
      ctm: CT.createContainment({}),
      rated_steam: TB.steamDemand(tb, sgDesign.P, G.SG.h_feed),
      M_nominal: ratedInventory(),
      simTime: 0,
      /* command state */
      rodTarget: ctrlSteps, rodSteps: ctrlSteps,
      sdTarget: ic.cold ? 0 : BANK(), sdSteps: ic.cold ? 0 : BANK(), rodBank: rodBank,
      _rcpSecured: !!ic.cold,     /* the cooldown SECURED the pumps — the handswitch's word */
      rodSpeedSel: 'normal',
      /* failure levers (#507 wave 6) */
      scramBlocked: false,        /* ATWS — the RPS latches, the rods do not drop */
      rodMgTripped: false,        /* the rod drive MG sets' supply is tripped (#903) — no drive power */
      runaway: null,              /* {rate steps/s} — continuous outward rod drive */
      cwPumps: true,
      airLeak: 0,                 /* condenser air in-leakage severity 0..1 (#530) — pwr2_condenser */
      /* THE ELECTRICAL STATE (#507 wave 4). Two booleans, not a bus model: `offsite` is the
       * grid, `blackout` is "the diesels did not answer" (10 CFR 50.2's SBO, the old engine's
       * reading). Derived each step: acAvail (vital buses, = !blackout — the diesels carry
       * them through a plain LOOP) and offsiteOk (nonvital buses, = offsite && !blackout).
       * No diesel start delay or failure probability is modeled — transfer is instantaneous,
       * DECLARED. Which load hangs on which bus is each module's own wire, sourced at the
       * wire (WTSM 3.2/5.7, NUREG-0737 II.E.3.1). */
      elec: { offsite: true, blackout: false },
      /* BOTH COLD INITIAL CONDITIONS BOOT WITH THE HEATERS IN HAND AT THE IDLE THAT HOLDS THE PLANT,
       * AND THE SPRAY IN HAND, SHUT (#865, 2026-12-23; heaters OFF from #624 / #619 item 14 until
       * the vessel lost heat, #855). MEASURED full stack, 24 h, at `PZ.idleHeaterFrac` (8.9 % of
       * the bank, 14.0 kW): cold_shutdown 362.6 -> 313.3 psia, hot_shutdown 364.0 -> 350.2. Heaters OFF: cold_shutdown -28 psi
       * in 1 h, -55 in 2. MANUAL, not AUTO: AUTO climbs to the floored 1700 psig seat above, and
       * before that seat was floored it walked both states up +12 psi/hr. Both cold states follow,
       * at-power does not (coordinator's call, 2026-09-04, on the measured Mode 4 numbers).
       *   What still moves it is the surge line: level control's small trims push cold loop water
       * in, it mixes into the saturated water, and the next outsurge carries the heat away (#884;
       * WTSM 10.3, ML11223A290: "over time the cooler water that has entered the pressurizer would
       * cause a pressure reduction"). Pinned by run_pwr2_endurance "mode5-bubble-*"; DESIGN_COMPANION
       * 8.52.
       *
       * THE SPRAY HALF IS WHERE THE COOLDOWN LEAVES THE PLANT; the heaters it leaves OFF. `pwr_cooldown` (ui/manual_procedures.js,
       * pwr2 pool) ends Mode 5 with `set_heater mode:'manual' pct:0` and `set_spray open:false`,
       * so that plant's pressure falls about 28 psi in its first hour, until its operator warms it.
       *   [sourced] WTSM ch.19 (ML11223A342): "All groups of pressurizer heaters are energized
       *   to raise the pressurizer water temperature to saturation" — an operator ACT during
       *   the heatup, with the RCPs started only after the bubble is drawn at 320 psig. The
       *   heatup checklist now has that step (`pwr_heatup`, "Place pressurizer pressure control
       *   in service").
       * AND THE SPRAY IS SHUT, NOT IN AUTO: the coolant pumps are stopped at Mode 5, and AUTO moves only the cold-leg spray valves,
       * which have no head behind them then (#973, pwr2_pressurizer SPRAY). */
      pzDrivers: ic.cold ? { heaters_manual: PZ.idleHeaterFrac(icP), spray_manual: 0 } : {},
      /* HZP: the dumps boot in STEAM PRESSURE mode at the sourced 1005 psig no-load — the
       * prototypical no-load lineup, and what physically holds the plant there (in tavg
       * mode the pump-heated plant would ride the 1085 psig MSSVs instead — the ICS
       * header's measured note). At power: the operator's default (tavg, C-7 armed).
       * SHUTDOWN: the dumps are OFF — RHR is the heat sink at 350 psig, and the condenser
       * set is not the shutdown lineup. */
      dcDrivers: ic.pf > 0 ? {}
               : ic.cold ? { mode: 'off' }
               : { mode: 'pressure', pressure_setpoint_mpa: G.SG.P_noload },
      advDemand: 0, advBlock: true,
      /* THE MSIV (#511) — a real valve, sourced placement (Ginna TS Bases B 3.7.2): the MSIV
       * sits DOWNSTREAM of the MSSVs and the TDAFW steam supply, so closing it isolates the
       * turbine and the condenser dumps while the code safeties, the ADV and the
       * turbine-driven aux feed pump keep their steam. ~5 s stroke [derived, valve class];
       * `open` is the demanded position (the board lamp), `pos` the travel the flow sees. */
      msiv: { open: true, pos: 1 },
      /* THE STEAM LINE BREAK (owner ruling 2026-12-14: "We should add a steam line break
       * failure."). null = no break; else { area_m2, inside } — `inside` is location (i), in
       * containment upstream of the MSIV (not isolable, discharges into containment); false is
       * location (ii), downstream of the MSIV outside containment (the MSIV stops it).
       * `_slbKgs` is the flow the generator actually delivered to the break last step. */
      slb: null, _slbKgs: 0,
      /* one-step-lag carriers. _ctP starts UNDEFINED on purpose: pwr2_break falls to its
       * sourced 0 psig initial default until containment has stepped once (#543; owner 2026-12-15, was 1.0). */
      _Qox: 0, _pzRelief: 0, _pzReliefH: 0, _pzSurgeHeat: 0, _pzSprayHeat: 0, _pzAuxKgs: 0, _eccsKgs: 0, cwi: null, _cwiKgs: 0, _sgtrKgs: 0, _sgtrH: 0,
      _letdownKgs: 0,
      _ctP: undefined,
      _pzr: null, _dcr: null, _lastTrip: false,
      _scramT: null, _manualTrip: false, _rodStopSig: false, _runbackSig: false,
      _rbT: 0, _rbActive: false, _rbOn: false,   /* _rbOn: a runback cycle is running (#907) */
      ins: IN.createInstruments(opts.instruments),
      rh: RD.rhr.createRHR({})
    };
    /* the turbine takes the IC's own dispatch — and NOTE that `eng.tb` IS `tb`, the same
     * object the rated scale was read off above. That aliasing is what made #539: the cold
     * branch used to re-read `tb` AFTER this line zeroed it. rated_steam is now computed once,
     * in the literal above, and nothing below may touch it. */
    eng.tb.load_target_mwe = ic.load_mwe;
    /* AND THE SHAFT AT THE IC'S OWN SPEED (#598 item 1). A plant carrying load boots
     * SYNCHRONIZED — settled construction, the same rule as the heat map and the feed train:
     * a machine already making 100 MWe must not spend its first spin-up tau finding rated.
     * A plant carrying NO load boots STOPPED, which is the whole point of the fix: Mode 3,
     * Mode 4 and Mode 5 used to draw scrolling blades and print 1800 rpm on a cold reactor. */
    eng.tb.rpm = ic.load_mwe > 0 ? TB.TURB.rpm_rated : 0;
    /* SHUTDOWN extras: RHR ALIGNED — the Mode 4 heat sink, openable because 350 psig sits
     * under the 425 psig permissive. (The rated_steam recompute that lived here is GONE — see
     * the rated-scale note above; it was the #539 defect, not a shutdown extra.) */
    if (ic.cold) {
      /* RHR ALIGNED (suction open — 350 psig sits under the 425 psig permissive) with the HX THROTTLED to the preset's own
       * decay heat: a HOLD, not a cooldown (#863; it was shut while these presets made no heat). Measured with hx 0.5 on the
       * heat-free plant: 26 degC in 300 s (−560 degF/hr class). Opening it further IS the operator's cooldown lever. */
      eng.rh.valve_open = true;
      eng.rh.hx_fraction = ic.rhr_hx;
      /* AND IT IS RUNNING FROM t=0, not from the first step (#605). `rh.running` is recomputed by
       * stepRHR, but the loss-of-main-feed arming reads it ONE STEP OLD — so leaving it false here
       * armed the casualty chain on step 1 of a settled, RHR-held plant and latched AFAS before
       * stepRHR could say otherwise. Measured: AFAS `loss_of_main_feed` within 10 steps of boot on
       * cold_shutdown. This IS the settled state's own value: valve open, buses alive. */
      eng.rh.running = true;
      /* ACCUMULATOR ISOLATED (#511) [sourced — Ginna TS Bases B 3.5.1: "In MODE 3, with RCS
       * pressure <= 1600 psig, and in MODES 4, 5, and 6, the accumulator motor operated
       * isolation valves are closed ... This allows RCS cooldown and depressurization
       * without discharging the accumulators"] — the 364 psia shutdown boot sits far below
       * the 650 psig cover pressure, and an open valve would dump the tank at t=0. */
      eng.ec.acc.valve_open = false;
      /* THE MACHINE IS TRIPPED AND THE MAIN FEED PUMPS ARE SECURED *(OWNER, 2026-09-02 playtest,
       * M5->3 item 2: "In mode 5 it should start w/ turbine tripped, SG feed off"; the lineup
       * detail RULED the same day: "Feed pumps secured")*.
       *
       * Both were the RETIRED-BY-REFERENCE shape (#534's standing trap): `createTurbine` defaults
       * `tripped: false` and `createFeedwater({at_power:false})` defaults `auto: true` with both
       * pumps running, because those defaults were written for the one initial condition this
       * engine used to have — Hot Full Power. #598 item 1 fixed the visible half of the turbine
       * one (the shaft no longer prints 1800 rpm on a cold reactor) and left the LATCH, so a
       * Mode 5 plant sat with a latched machine that a load demand would have admitted steam to.
       * The feed half was worse: the three-element controller booted ENGAGED, which made the
       * heatup checklist's "put steam-generator level control in AUTO now" a step that changed
       * nothing.
       *
       * `valve` / `valveI` / `feed_frac` are already 0 at `at_power: false`, so this adds the
       * SELECTOR and the PUMPS, not the flow. The operator's route back is the FEED PUMPS card:
       * AUTO or a non-zero MAN demand starts them (pwr2_shell's feedSelect/startFeedPumps).
       *
       * MODE 4 GETS IT TOO, because this branch is `ic.cold` and Hot Shutdown is the same
       * lineup one step warmer — RHR is the heat sink there as well, main feed is secured, and
       * aux feed (eng.afw, untouched here) is the feed path. Booting Mode 4 with a latched
       * turbine and two running feed pumps would leave exactly the defect this fixes. */
      eng.fw.auto = false;
      eng.fw.manual_frac = 0;
      eng.fw.pumpA = false;
      eng.fw.pumpB = false;
      /* ...AND AUX FEED OUT OF AUTO (owner, 2026-12-23). [sourced] Ginna TS Bases B 3.3.2 (ML20339A221): "In MODE 4, AFW
       * actuation is not required to be OPERABLE because either AFW or residual heat removal (RHR) will" carry the heat.
       * The heatup puts it in AUTO (step 4). */
      eng.aw.auto = false;
    }
    /* THE TURBINE IS TRIPPED IN EVERY MODE THAT CARRIES NO LOAD *(OWNER, 2026-09-03, #619
     * item 11: "Mode 3 start: Turbine should start tripped, right?")* — so Mode 3, Hot Standby
     * joins Mode 4 and Mode 5, and it is a WIDER guard than the cold lineup above because a hot
     * subcritical plant is not a cold one in any other respect (its feed IS lined up, its dumps
     * hold the no-load anchor).
     *
     * TWO ROUTES TO MODE 3 GAVE TWO DIFFERENT PLANTS, which is the actual defect. `tb.tripped`
     * was set inside the `ic.cold` branch, so arriving by the heatup checklist — whose own
     * caution says "the turbine stays tripped for the whole heatup" — left it tripped, while
     * BOOTING Hot Standby left it latched.
     *
     * AND IT MADE AN AUTHORED STEP A NO-OP: `pwr_startup` step 15 presses LATCH on the
     * TURBINE-GENERATOR card, which does nothing to an already-latched machine. Same shape as
     * the ascension's rod withdrawals against a bank on its top stop (#624) — an instruction
     * the player is told to perform that the plant had already performed for them.
     *
     * Keyed on `load_mwe`, not on `subcritical` or `pf`: the new `low_power` IC is subcritical
     * by neither measure but IS on the grid at 10 MWe, and a tripped turbine there would be a
     * plant that cannot exist. */
    if (!(ic.load_mwe > 0)) eng.tb.tripped = true;
    eng.tb.refReset = eng.tb.tripped === true;   /* a start with the turbine stopped has no trip edge behind it */
    /* MODE 3 RUNS ON AUXILIARY FEED, MAIN FEED PUMPS SECURED *(OWNER, 2026-09-27, #808 item A:
     * "Yes", on the proposal "Mode 3 runs on auxiliary feed, main feed pumps off; a new startup
     * step at about 2 % starts main feed and secures auxiliary feed")*. It extends the 2026-09-02
     * Mode 5 ruling ("Feed pumps secured", the cold branch above) up to Hot Standby.
     *   [sourced] Ginna UFSAR §10.5.3.1.2 (GIN-10 p.35): "The system is used to maintain steam
     *   generator level during startup because a certain loading is required prior to starting
     *   a main feedwater pump." / "After reactor power is at about 2% to 4% and a main
     *   feedwater pump has been started, the system is shut down and set up for automatic
     *   start operations."
     *   [sourced] WTSM 19 p.19-8: the motor-driven AFW pump "can supply only about two percent
     *   of rated feed flow"; p.19-9: "The power level is maintained at two percent while a main
     *   feedwater pump is started and aligned".
     * The MOTOR-DRIVEN pump only (the startup's pump; the turbine-driven one is the casualty
     * backup), on the `afw_level` channel's sourced 33 % narrow-range hold, which is defaultOn.
     * The AFW start off the feed pumps cannot fire here: it is a Mode 1 function (the
     * `main_feed_lost` driver in stepInner). */
    if (ic.afw_lineup) {
      eng.fw.auto = false;
      eng.fw.manual_frac = 0;
      eng.fw.pumpA = false;
      eng.fw.pumpB = false;
      eng.aw.mdafwRunning = true;
      /* THE THROTTLE AT ITS SETTLED POSITION, not the constructor's wide-open 1.0: the `afw_level`
       * channel lives in the kernel, so an ENGINE-DIRECT harness has no level hold at all, and a
       * wide-open pump overcooled the booted plant 32 degF/hr (MEASURED, run_pwr2_endurance's
       * settled check). 0.30 is where the channel settles on this preset's decay heat (#863; MEASURED full stack 0.25-0.34 of the
       * travel, afw_flow_normalized 0.082-0.112 of the 0.333 one pump delivers; it was 0.26 with no decay heat). */
      eng.aw.throttle = 0.30;
    }
    /* the feed train at the IC's own operating point (the module's constructor knows only
     * at-power/no-load; a mid-load IC sets the delivered point so the boot does not spend
     * its first pump-tau finding it — the same settled-construction rule as the hmap) */
    if (ic.pf > 0 && ic.pf !== 1) {
      eng.fw.feed_frac = ic.pf;
      eng.fw.valve = ic.pf / (2 * FWM.FW.pump_frac_each);
    }
    /* THE SIMPLIFIED PWR PROFILE (#950) — `opts.simplified === true`. Saved with the engine
     * (pwr2_shell scalars); an old save has none and loads as the shipped plant. The automatic
     * actuation is cut in stepInner (suppressAutoActuation); the accumulators, a passive ESF
     * that no switch reaches at power (the 1600 psig lock), are isolated here at boot — the
     * owner's "no safety injections or anything" (RULINGS, 2026-12-16). */
    eng.simplified = opts.simplified === true;
    if (eng.simplified && eng.ec.acc) eng.ec.acc.valve_open = false;
    /* THE CLOSED SECONDARY (#950) — coordinator proposal 2026-12-16 on the owner's "simpler is
     * better" (RULINGS.md, 2026-12-16: "Not venting would remove two parts, the vent and the
     * makeup water. I think simpler is better. Thoughts?"). NOT an owner ruling. On the
     * simplified plant there is no hotwell makeup or reject: the CST stays inert. Its relief
     * paths vent with instant makeup (2026-12-16, stepInner reliefMakeup — that replaced the
     * relief-to-condenser rule this note first described). The
     * shipped plant keeps the atmospheric vent and CST makeup, bit for bit. */
    if (eng.simplified) eng.cd.makeup_enabled = false;
    /* THE SIMPLIFIED PLANT'S DUMPS HOLD STEAM PRESSURE, NOT Tavg (owner 2026-12-17: "tavg drops when I lower load. It
     * should rise when load is lowered. The full plant the tavg rises when cutting load"). Its dumps pass 100 % of rated
     * steam (owner 2026-12-16); in Tavg mode the loss-of-load controller then steers Tavg onto the LOAD PROGRAM, which
     * falls with load, and with the rods held the colder coolant raises power. MEASURED, rods held, 15 plant-min,
     * 100 -> 50 MWe: Tavg mode 580.3 -> 576.1 degF at 109.8 % power; steam pressure mode 580.3 -> 590.4 degF at 73.2 %
     * (80 MWe: +7.8 degF, 79.3 %; 0 MWe: +10.4 degF, 72.3 %, safeties open 6 s). Steam pressure mode is a real dump mode
     * (WTSM 11.2.2.1) and the one this plant's controls imply: nothing automatic chases a temperature program, so the
     * dumps act only as the steam header's relief below the safeties. At-power ICs only (the others already choose).
     * The setpoint is the shipped no-load one (7.03 MPa, 1005 psig); the low-power IC's header is 982 psig, dumps shut.
     * WITH ANTI-WINDUP (pwr2_dumpctl `pressure_int_floor_zero`): without it the integral, wound to its clamp at power,
     * kept the dumps shut until ~36 psi over the setpoint and a full rejection held one SG safety open 50.5 s at this
     * setpoint (37.0 s at 7.00 MPa, 7.7 s at 6.97 -- a cliff). With it, MEASURED 6.94-7.03 MPa: one lift, 4.9-5.9 s,
     * peak 1089-1096 psig (Opus critic round 1 found the cliff). */
    if (eng.simplified && eng.dcDrivers && eng.dcDrivers.mode === undefined) eng.dcDrivers.mode = 'pressure';
    if (eng.simplified && eng.dcDrivers) eng.dcDrivers.pressure_int_floor_zero = true;
    /* #950 PRIMARY AUTO-FILL (coordinator proposal 2026-12-16 on the owner's words, RULINGS.md:
     * "Can we make it a toggle option so I can try both and then decide?" / "Don't we want an auto
     * fill for the primary loop that has an on off toggle?"). ONE switch, simplified plant only.
     * ON (the default): the AUTOMATIC pressurizer level control runs charging (_plcsAuto) and the
     * PORV/safety discharge is made up at once at the charging connection, PRT bypassed. OFF: the
     * level controller is held off, charging is held at the flow that balances letdown at the moment
     * of switching (balancedChargingDemand), and the relief fills the PRT and leaves the RCS, as on
     * the full PWR. The full PWR is always false (and refuses the command). */
    eng.primary_auto_fill = eng.simplified ? opts.primary_auto_fill !== false : false;
    /* #953 PRT SPRAY (WTSM §3.2.3.3 spray-and-drain; pwr2_containment PRT_SPRAY), AUTOMATIC since
     * 2026-12-18 (owner: "Could we make it automatic?"; the board button is gone). prtSprayAuto ON
     * at boot: the controller (stepPrtSprayAuto) owns prtSprayDemand, its latch — ON when the
     * prt_temp INSTRUMENT reaches PRT_SPRAY.auto_on_f, OFF at auto_off_f. prtSprayAuto OFF (engine
     * command, scripts and tests only — no board control) is the pre-auto plant: prtSprayDemand
     * becomes a manual selector, off unless commanded. The latch starts OFF (the tank boots at 120 degF). */
    eng.prtSprayAuto = true;
    eng.prtSprayDemand = false;
    /* the makeup line's containment isolation latch (2026-12-18): set by SI, NOT cleared by the SI reset */
    eng.prtSprayIsolated = false;
    return eng;
  }

  /* A REFUSAL CARRIES THE PLAYER'S WORDS (#568 item 4). `message` stays the engine's own text, for a
   * harness; `refusal` is what the player reads, one short text per register, naming what blocks the
   * command and what to do. The service hands it back as a `blocked` reply. Pressures are the board's
   * own psi, so the figure is the one on the tile; ui/app.js converts it when the player reads SI. */
  function blocked(message, learning, industry) {
    var e = new Error(message);
    e.refusal = { learning: learning, industry: industry };
    return e;
  }
  function boardPsi(mpa) { return Math.round(mpa * 145.038) + ' psi'; }

  /* THE ROD DRIVE'S DOOR (#545) — a bank command REFUSES BY NAME while the reactor trip is
   * latched, because the trip breakers have taken the CRDMs' power away [sourced, Ginna TS
   * Bases B 3.3.1 ML20339A221 — the quote is on the level hold in stepInner]. The step block
   * would hold the rods anyway; this is the other half, and it is the half that matters:
   * an ACCEPTED command the next step overwrites is worse than a missing one (#551/#559,
   * §100), and the operator gets a reason on the screen instead of a dead button (#558).
   *
   * IT REFUSES MOTION, NOT THE PRESS. The board sends `rod_stop` on EVERY button release and
   * the shell's mapper implements that as "target := current position" — a flat refusal would
   * make letting go of the button an error. So the test is whether the command asks the bank
   * to MOVE, which `rod_stop` and `rod_stop_all` never do. */
  /* ROD STOP NAMES (#572) — one per contributor to `ptr.rod_stop_causes`, so the refusal below
   * says WHICH stop is standing. A lumped "a rod stop is active" would make the intermediate-
   * range one — the only stop a player meets during a startup — indistinguishable from the
   * delta-T pair they meet at power. */
  var ROD_STOP_WHY = {
    /* #601: this named the WRONG BLOCK. It said "block the low-setting flux trips" because the
     * stop rode `blockLowFlux` — the power-range lever — which is the mis-wiring #601 corrects.
     * WTSM 12.2's P-10 list pairs this stop with the INTERMEDIATE RANGE trip's block, item 1. */
    ir_high_flux: 'the INTERMEDIATE RANGE high flux rod stop is standing (above 20 % current ' +
      'equivalent power) [sourced, WTSM 8.1 §8.1.7.3 ML11223A252]. Block the INTERMEDIATE ' +
      'RANGE high flux trip above P-10 to clear it — one operator action takes the trip and ' +
      'the stop together, and it is the power-ascension step',
    pr_high_flux: 'the POWER RANGE high flux rod stop is standing (above 103 % power) ' +
      '[sourced, WTSM 8.1 §8.1.7.3 ML11223A252]. Reduce power',
    delta_t: 'an OVERTEMPERATURE / OVERPOWER delta-T rod stop is standing (within 3 % of the ' +
      'trip setpoint) [sourced, Ginna UFSAR ch7 §7.2.3.2.1]. The turbine is running back; let ' +
      'delta-T recover'
  };

  var RUNAWAY_SAY = ['Press SCRAM, or clear the failure. The rod buttons do not work: a failure is withdrawing the rods.',
                     'ROD COMMAND BLOCKED: continuous withdrawal failure active. Trip the reactor or clear the failure.'];
  /* the same three, for the player: [what to do, why (Learning), Industry] */
  var ROD_STOP_SAY = {
    ir_high_flux: ['Open TRIP BLOCKS (Reactor tab) and block IR HIGH FLUX.', 'The rods cannot be withdrawn: the intermediate range reads above its limit, and that block also removes this rod stop.',
                   'IR high flux rod stop. Block IR HIGH FLUX above P-10.'],
    pr_high_flux: ['Lower reactor power below 103 % first.', 'The rods cannot be withdrawn above that.', 'PR high flux rod stop, 103 %. Reduce power.'],
    delta_t: ['Wait: the turbine is lowering its load by itself.', 'The rods cannot be withdrawn: the core is close to a trip on temperature rise or power.',
              'OT/OP delta-T rod stop, within 3 % of the trip setpoint. Turbine runback in progress.']
  };

  function rodDriveDoor(eng, value, steps, held) {
    var target = Math.max(0, Math.min(BANK(), value));
    var moving = Math.abs(target - steps) > 1e-9;
    /* THE MG SETS TRIPPED (#903): the supply upstream of the trip breakers is gone, so there
     * is no drive power whatever the breakers did. Checked first — it is the more upstream cut. */
    if (eng.rodMgTripped) {
      if (!moving) return;
      throw blocked('ROD DRIVE BLOCKED: the rod drive MG sets are tripped — the motor-generator ' +
        'sets that power the control rod drive mechanisms have no supply, so the rods cannot be ' +
        'driven either way. Restore the MG sets (RESTORE beside Rod drive power on the Reactor tab) once both banks ' +
        'are on the bottom.',
        'Wait until both rod banks are at the bottom, then press RESTORE beside Rod drive power. The rods cannot be moved while that power is off.',
        'ROD DRIVE BLOCKED: MG sets tripped. Restore ROD MG with both banks on the bottom.');
    }
    /* UNDER AN ATWS THE BREAKERS ARE SHUT, so the drive has power (see rodDrivePowered in the
     * step). The latch below speaks for open breakers only. */
    if (eng.pt.reactor_trip && !eng.scramBlocked) {
      if (!moving) return;
      throw blocked('ROD DRIVE BLOCKED: the reactor trip is LATCHED — the reactor trip ' +
        'breakers are open and power to the control rod drive mechanisms is interrupted ' +
        '[sourced, Ginna TS Bases B 3.3.1 ML20339A221]. Reset the RPS (press SCRAM while it reads PRESS TO RESET) to restore rod drive ' +
        'power; the rods stay where they are until you deliberately withdraw them.',
        'Press SCRAM once it reads PRESS TO RESET. The rods cannot move: after a reactor trip their drive has no power until the trip is reset.',
        'ROD DRIVE BLOCKED: reactor trip latched, trip breakers open. Reset the RPS.');
    }
    /* THE ROD STOPS REFUSE OUTWARD MOTION ONLY, which is the source's own scope: *"These
     * interlocks or rod stops only prevent outward rod motion. The rods can always be inserted
     * into the core using either manual or automatic rod control."* (WTSM 8.1 §8.1.7.3). So the
     * test is direction, not motion — unlike the trip above, where the drive has no power at
     * all and INSERT is refused too.
     *
     * WHY IT REFUSES AT ALL, rather than being clamped in the step block as it was: the
     * integrator has zeroed outward `move` on `_rodStopSig` since the delta-T pair was built,
     * silently. That is an ACCEPTED command the next step discards — the #551/#559 law, and
     * exactly the dead-button class #545 fixed one system over. Shipping a NEW block with the
     * same silence would have recreated it on arrival. The clamp stays as the belt: a stop that
     * arrives mid-travel, with the demand already standing, is not a command and cannot be
     * refused at a door. */
    if (!(target > steps + 1e-9)) return;
    /* NO ROD STOP ACTS ON THE SIMPLIFIED PLANT (OWNER RULING 2026-12-16, item 1): the stops still
     * compute and their alarms still light; the rods keep moving. */
    if (eng.simplified === true) return;
    var causes = eng.rpsReport && eng.rpsReport.rod_stop_causes;
    if (!causes) return;
    var stop = causes.ir_high_flux ? 'ir_high_flux' : causes.pr_high_flux ? 'pr_high_flux' : causes.delta_t ? 'delta_t' : null;
    var why = stop && ROD_STOP_WHY[stop];
    if (!why || held) return;   /* a HELD button is taken: the step block keeps the bank still while the stop stands ('rod_hold' below) */
    throw blocked('ROD WITHDRAWAL BLOCKED: ' + why + '. Inward motion is still available.',
      ROD_STOP_SAY[stop][0] + ' ' + ROD_STOP_SAY[stop][1] + ' You can still insert the rods.',
      'ROD WITHDRAWAL BLOCKED: ' + ROD_STOP_SAY[stop][2]);
  }

  /* ---- THE ONE DOOR ------------------------------------------------------------------------ */
  /* #950 PRIMARY AUTO-FILL OFF: the charging demand (fraction of the pump's rating) at which charging
   * plus seal injection equals letdown NOW — the same orifice/RHR law pwr2_cvcs steps, read off this
   * plant's state. Held fixed afterwards: letdown follows pressure, so the inventory drifts. */
  function balancedChargingDemand(eng) {
    var C = CV.CVCS, cv = eng.cv, P = eng.sys.P;
    var iso = cv.letdownIsolated === true, dP = P - C.letdown_backpressure_mpa;
    var orifice = (iso || cv.letdownOpen <= 0 || dP <= 0) ? 0 : cv.letdownOpen * cv.K * Math.sqrt(dP);
    var rhrPath = (!iso && eng.rh && eng.rh.running === true) ? CV.normalLetdownKgs() : 0;
    var letdown = Math.max(orifice, rhrPath);
    var seal = eng._chargingPumpOn === false ? 0 : CV.gpmToKgs(CV.sealInjectionGpm(), 1000);
    var max = CV.gpmToKgs(C.charging_max_gpm(), 1000);
    return Math.max(0, Math.min(1, (letdown - seal) / max));
  }
  function command(eng, name, value) {
    /* the P-10 pair's door (#848): engaging needs the INDICATED power range at or above P-10 */
    function refuseBelowP10(what) {
      var pr = eng.ins.reading.power_range;
      if (!(pr >= PT.P10.frac * 100)) {
        var p10 = (PT.P10.frac * 100).toFixed(0);
        throw blocked('BLOCKED below P-10 (' + p10 +
          '% reactor power): the ' + what + ' can only be taken above it.',
          'Raise reactor power above ' + p10 + ' % first. Below that, this startup trip has to stay active.',
          'TRIP BLOCK REFUSED: below P-10 (' + p10 + ' %).');
      }
    }
    switch (name) {
      case 'load_mwe':       eng.tb.load_target_mwe = Math.max(0, Math.min(MWE_RATED, +value)); break;
      case 'turbine_trip':   eng.tb.tripped = !!value; break;
      case 'rod_target':
        /* a drive failure owns the bank; a silent acceptance would read like a plant that
         * obeyed (#505's surfaced-refusal rule) */
        if (eng.runaway) {
          throw blocked('pwr2_engine: rod command REFUSED — continuous withdrawal failure ' +
            'active; clear the failure first', RUNAWAY_SAY[0], RUNAWAY_SAY[1]);
        }
        rodDriveDoor(eng, +value, eng.rodSteps);
        eng.rodHeld = false;
        eng.rodTarget = Math.max(0, Math.min(BANK(), +value)); break;
      /* A BUTTON HELD DOWN (2026-12-25; owner: "at 5x for some reason i couldnt hold the control rod button i could only tap for one step at a time").
       * The 103 % stop is a bistable on a noisy reading. MEASURED, the owner's recording and full stack: at 102 to 102.5 % one sample over 103 % cancelled
       * the demand (#907) and WITHDRAW stayed dead for the rest of the hold, 34 plant-seconds, while the power sank to 101.8 %. The stops "prevent outward
       * rod motion during predefined conditions" (WTSM 8.1, ML11223A252): the condition gone, the hand still on the switch, the rods move again. #907 stands
       * for a demand nobody holds: `rod_target` cancels at the stop, and every release (rod_stop) or tap ends the hold. */
      case 'rod_hold':
        if (eng.runaway) {
          throw blocked('pwr2_engine: rod command REFUSED — continuous withdrawal failure ' +
            'active; clear the failure first', RUNAWAY_SAY[0], RUNAWAY_SAY[1]);
        }
        rodDriveDoor(eng, +value, eng.rodSteps, true);
        eng.rodTarget = Math.max(0, Math.min(BANK(), +value)); eng.rodHeld = true; break;
      /* THE BUTTON LET GO: never refused, whatever the plant is doing. A release refused during a continuous withdrawal left `rodHeld` true (critic, 2026-12-25).
       * The demand is the position, except while the rods fall: there it stays the bottom. */
      case 'rod_release':
        eng.rodHeld = false;
        if (eng._scramT == null) eng.rodTarget = eng.rodSteps;
        break;
      case 'sd_target':
        rodDriveDoor(eng, +value, eng.sdSteps);
        eng.sdTarget = Math.max(0, Math.min(BANK(), +value)); break;
      case 'rod_speed':      eng.rodSpeedSel = (value in ROD_SPEEDS) ? value : 'normal'; break;
      /* THE P-11 PAIR (#507 wave 10) — the cooldown's "block SI" actions. ENGAGING is
       * refused above P-11 (the #295 F1 lesson: a block acceptable at power is a defeatable
       * trip); the permissive reads the INDICATED pressure like the RPS does. Disengaging
       * is always allowed, and climbing above P-11 revokes both requests automatically
       * (pwr2_protection owns that law). */
      case 'lo_press_trip_block':
        if (value) {
          var pInd1 = eng.ins.reading.primary_pressure !== undefined
                      ? eng.ins.reading.primary_pressure : eng.sys.P;
          if (pInd1 >= PT.P11.mpa) {
            throw blocked('pwr2_engine: low-pressure trip block REFUSED — above P-11 ' +
              '(the block is a shutdown lineup, not an at-power bypass)',
              'Lower primary pressure below ' + boardPsi(PT.P11.mpa) + ' first. The low-pressure trip can be blocked only below that: ' +
              'the block is for a shutdown, not for running at power.',
              'LO PRESS TRIP BLOCK REFUSED: above P-11 (' + boardPsi(PT.P11.mpa) + ').');
          }
          if (eng.ins.reading.power_range >= PT.P7.frac * 100) {   /* #842: P-7, as pwr2_protection */
            var p7 = (PT.P7.frac * 100).toFixed(0);
            throw blocked('BLOCKED above ' + p7 +
              '% reactor power: the low-pressure reactor trip has to stay live.',
              'Lower reactor power below ' + p7 + ' % first. The low-pressure trip cannot be blocked above that.',
              'LO PRESS TRIP BLOCK REFUSED: above P-7 (' + p7 + ' %).');
          }
        }
        eng.pt.blockLoPress = !!value; break;
      case 'si_block':
        if (value) {
          var pInd2 = eng.ins.reading.primary_pressure !== undefined
                      ? eng.ins.reading.primary_pressure : eng.sys.P;
          if (pInd2 >= PT.P11.mpa) {
            throw blocked('pwr2_engine: SI block REFUSED — above P-11 (the block is a ' +
              'shutdown lineup, not an at-power bypass)',
              'Lower primary pressure below ' + boardPsi(PT.P11.mpa) + ' first. Safety injection can be blocked only below that: ' +
              'the block is for a shutdown, not for running at power.',
              'SI BLOCK REFUSED: above P-11 (' + boardPsi(PT.P11.mpa) + ').');
          }
        }
        eng.pt.blockSI = !!value; break;
      case 'low_flux_block':
        /* THE OPERATOR'S REQUEST to block the 35 % low-flux trip (#507 wave 7 — the HZP
         * startup's own action). A REQUEST, not a state: P-10 gates whether it takes
         * effect and auto-revokes it below 8 % (pwr2_protection owns that law).
         * ENGAGING IS REFUSED BELOW P-10 (#848), the si_block / sr_block precedent: accepted
         * below the permissive it stood up to P10.confirm_s (2.0 s on a fresh plant) before the
         * revoke caught it. Read off the INDICATED power range, as the RPS reads it (HR1). */
        if (value) refuseBelowP10('low-flux trip block');
        eng.pt.blockLowFlux = !!value; break;
      case 'ir_high_block':
        /* THE OTHER P-10 REQUEST (#601) — the 25 % intermediate-range high flux trip AND the
         * C-1 rod stop, which WTSM 12.2's P-10 list pairs on this one lever. Same law as
         * above (request, P-10-gated, auto-revoked below 8 %); a SEPARATE lever because the
         * source lists two operator actions and the ladder is taken in order — the IR trip at
         * 25 % arrives before the power-range low setting at 35 %. Engaging refused below
         * P-10 (#848), as above. */
        if (value) refuseBelowP10('intermediate-range trip block');
        eng.pt.blockIrHigh = !!value; break;
      case 'sr_block':
        /* THE P-6 REQUEST (OWNER RULING 2026-09-26, "B") — the source-range high flux trip AND
         * the detector high voltage, one lever (pwr2_protection P6 for the law and the declared
         * one-lever simplification). Blocking is REFUSED below P-6 on the IR INSTRUMENT (HR1),
         * the si_block precedent; clearing is always honoured — it re-energizes the detector,
         * and above 1e5 cps that trips the reactor, which is the real plant's consequence. */
        if (value) {
          var irInd = eng.ins.reading.intermediate_range;
          if (!(irInd >= PT.P6.amps)) {
            throw blocked('pwr2_engine: source-range block REFUSED — below P-6 (intermediate ' +
              'range under 1e-10 A); the source range is the only instrument on scale',
              'Raise power until the intermediate range reads 1.0e-10 A or more. Below that the source range is the only instrument that ' +
              'can see the reactor\'s power, so its trip has to stay active.',
              'SR TRIP BLOCK REFUSED: below P-6 (1.0e-10 A).');
          }
        }
        eng.pt.blockSR = !!value; break;
      case 'scram':
        /* The pushbutton is an RPS INPUT, not a rod command — the trip latches in
         * pwr2_protection ('manual') and the trip edge below inserts the rods, so a manual
         * scram and an automatic one are the SAME mechanism. Routing it around the RPS was
         * measured (2026-08-19): scrammed stayed false, the turbine kept pulling 100 MWe from
         * a 2 % core, and the -240 F/min cooldown drained the pressurizer into a solver
         * discontinuity at 1724 psia (#499 thread). */
        eng._manualTrip = true; break;
      case 'makeup':         eng.cv.makeupSource = value; break;   /* 'borate'|'dilute'|'match' */
      case 'boron_rate':     eng.cv.boron_rate_cmd = +value || 0; break;  /* ppm/s, signed — the
                                                                           * blender clamp is the
                                                                           * physical ceiling */
      case 'boron_sample':   CV.requestBoronSample(eng.cv); break;
      /* THE RHR SUCTION VALVE (#507 wave 2). Open honored only under the sourced 425 psig
       * permissive (the shell refuses ABOVE it with a reason — this guard is the harness's
       * defense in depth, pwr1's own silent-refusal convention); close always honored. The
       * 585 psig autoclose lives in stepInner — it is the valve hardware acting, not a
       * command. */
      case 'rhr_align':
        if (!value) eng.rh.valve_open = false;
        /* the permissive reads the INSTRUMENT (#510 M-2, the P-11 idiom — HR1): the
         * interlock is a pressure-channel function in the real plant, so a lying channel
         * misdrives it; absent means truth, the house fallback */
        else if ((eng.ins.reading.primary_pressure !== undefined
                  ? eng.ins.reading.primary_pressure : eng.sys.P) * 145.038 - 14.7
                 < RD.rhr.RHR.permissive_open_psig) eng.rh.valve_open = true;
        break;
      case 'rhr_hx':         eng.rh.hx_fraction = Math.max(0, Math.min(1, +value)); break;
      /* THE OPERATOR'S RE-LINE IS WHAT CLEARS THE PROTECTIVE ISOLATE (#624 item 14) — and it is
       * REFUSED while the 17 % cut still stands, which is the interlock's own shape (WTSM
       * §4.1.3.1: the isolation valves close on low level; the level has to come back before
       * they will stay open). Above 20 % the latch has cleared and the re-line takes. */
      case 'letdown':
        eng.cv.letdownOpen = Math.max(0, Math.min(1, +value));
        if (eng.pz.lowLevelCut !== true) eng.cv.letdownIsolated = false;
        break;
      case 'pzr_setpoint_mpa':   eng.pzDrivers.setpoint_mpa = +value; break;
      case 'pzr_heaters_manual':
        eng.pzDrivers.heaters_manual = value === null ? undefined : +value;
        /* touching the heater control IS the operator's post-shed re-load (NUREG-0737's
         * manual re-loading, the old engine's set_heater convention — #507 wave 4). OFF does not
         * close the breakers: with heaters stuck on it would put their heat back (#576). [sourced]
         * the reload is OFF and then back: Robinson AOP-019 step 21 (ML120480088), "Place the control
         * switch for PZR HTR BACK-UP GROUP A to OFF AND return to the AUTO position." With healthy
         * heaters the two are the same heat, so the clear on OFF stands there. */
        if (value === null || +value !== 0 || !(eng.pzDrivers.heaters_stuck_on > 0)) eng.pz.shedLatch = false;
        break;
      case 'pzr_spray_manual':   eng.pzDrivers.spray_manual = value === null ? undefined : +value; break;
      case 'porv_stick':     /* ARMS the latch. A NUMBER is the stuck fraction of the disc's travel
                              * (#408, ruled 2026-08-06; wired 2026-11-13): 0..1, 0 = not armed.
                              * `true` stays a full stick. */
                             eng.pzDrivers.porv_stick = typeof value === 'number'
                               ? (value > 0 ? Math.min(1, value) : false) : !!value;
                             break;
      case 'porv_manual':    eng.pzDrivers.porv_manual = !!value; break;  /* the operator's lift */
      case 'block_valve':    eng.pzDrivers.block_valve = !!value; break;
      case 'dump_mode':      eng.dcDrivers.mode = value; break;    /* 'tavg'|'pressure'|'off'|'manual' */
      case 'dump_c7_reset':  eng.dc.c7Reset = true; break;         /* the selector's RESET position (#881) */
      case 'dump_pressure_setpoint_mpa': eng.dcDrivers.pressure_setpoint_mpa = +value; break;
      case 'dump_manual_frac': eng.dcDrivers.manual_frac = Math.max(0, Math.min(1, +value || 0)); break;
      case 'adv_demand':     eng.advDemand = Math.max(0, Math.min(1, +value)); break;
      case 'adv_block':      eng.advBlock = !!value; break;
      case 'hhsi':           eng.ec.hhsiRunning = !!value; break;
      case 'lhsi':           eng.ec.lhsiRunning = !!value; break;
      case 'eccs_auto':      eng.ec.auto = !!value; break;   /* the pump switch AUTO/MAN (2026-12-14) */
      /* Manual initiation is PER PUMP [sourced] — Ginna TS Bases B 3.3.2 (a): "one switch for
       * each pump". 'afw' is the motor-driven switch (kept under its old name — the shell's
       * set_afw/set_afw_flow route here); 'afw_tdafw' is the turbine-driven pump's own. */
      case 'afw':            eng.aw.mdafwRunning = !!value; break;
      case 'afw_tdafw':      eng.aw.tdafwRunning = !!value; break;
      /* the selector: out of AUTO no signal starts a pump; back in AUTO a signal that still stands does */
      case 'afw_auto':       eng.aw.auto = !!value; if (value) eng.pt.afas_rearm_block = false; break;
      /* THE FLOW CONTROL VALVES (#562) — 0..1, ONE valve downstream of both pumps. It is
       * the operator's continuous post-trip task on a real plant (WAT 05 Transients: "it is
       * necessary to throttle AFW flow to control RCS temperature at this point"), and until
       * this door existed the plant had no lever at all: `set_afw_flow` read only
       * `c.normalized`, so the board's own `{pct: 0}` evaluated `undefined !== undefined ?
       * ... : 1 > 0` = TRUE and RE-ASSERTED the pump. Throttling is DELIVERY, never demand —
       * a shut valve leaves the run lamps lit, the #200 split. */
      case 'afw_throttle':   eng.aw.throttle = Math.max(0, Math.min(1, +value)); break;
      /* THE FEED TRAIN (2026-08-21) */
      case 'feed_auto':      eng.fw.auto = !!value; break;
      /* the overfeed SEAT (#510 M-12) — the regulating valve failed open; see pwr2_feedwater */
      case 'feed_overfeed':  eng.fw.overfeed = !!value; break;
      case 'feed_manual_frac':
        /* taking manual control IS leaving auto — the old engine's set_feed_pump_speed
         * convention (it clears feed_auto_coupled); 0..1.2 of rated, the two-pump ceiling */
        eng.fw.auto = false;
        eng.fw.manual_frac = Math.max(0, Math.min(1.2, +value));
        break;
      case 'feed_pump_a':    eng.fw.pumpA = !!value; break;
      case 'feed_pump_b':    eng.fw.pumpB = !!value; break;
      /* PUMP AVAILABILITY, the casualty seat (#605) — 0..1 each, and NOT the operator's selector
       * above (#200: take the delivered capability away, leave the switch where the operator put
       * it). loss_of_feedwater drives these; `main_feed_lost` and its sourced turbine-trip/MDAFW
       * chain read them, so an operator securing the pumps in Mode 4/5 is a lineup and both pumps
       * failing is a casualty. Old saves carry no field and land at the constructor's 1. */
      case 'feed_pump_a_avail': eng.fw.pumpAAvail = Math.max(0, Math.min(1, +value)); break;
      case 'feed_pump_b_avail': eng.fw.pumpBAvail = Math.max(0, Math.min(1, +value)); break;
      case 'isolate_feedwater':
        /* operator isolation AND the operator's reset; the SI-driven latch re-asserts on
         * the next step if the sourced 32 s condition still stands */
        eng.fw.isolated = !!value;
        break;
      case 'prt_spray':
        /* #953 PRT SPRAY: the MANUAL selector, true/false only (#505 surfaced refusal), and only with
         * the automatic spray OFF — in auto the controller owns the latch and a manual write would be
         * overwritten on the next step (the #200 heal), so it is REFUSED by name instead. */
        if (value !== true && value !== false) {
          throw new Error('pwr2_engine: prt_spray REFUSED — needs true (spray and drain) or false (off), got ' + value);
        }
        if (eng.prtSprayAuto !== false) {
          throw new Error('pwr2_engine: prt_spray REFUSED — the PRT spray is automatic; send prt_spray_auto false first');
        }
        eng.prtSprayDemand = value;
        break;
      case 'prt_spray_reopen':
        /* 2026-12-18: the DELIBERATE OPERATOR ACTION that reopens the isolated makeup line (Ginna UFSAR §6.2.4.4.1,
         * NUREG-0737 II.E.4.2(4)). Engine-level only — no board control (the spray was made automatic so the player
         * has no relief-tank control); refused while SI is still active, since the signal would close it again. */
        if (eng.pt.si === true) throw new Error('pwr2_engine: prt_spray_reopen REFUSED — safety injection is still active; reset SI first');
        eng.prtSprayIsolated = false;
        break;
      case 'prt_spray_auto':
        /* 2026-12-18 AUTOMATIC PRT SPRAY: on/off, true/false only. Turning it OFF drops the latch (the
         * pre-auto plant, spray off); turning it ON hands the latch to the controller as it stands. */
        if (value !== true && value !== false) {
          throw new Error('pwr2_engine: prt_spray_auto REFUSED — needs true (automatic) or false (manual), got ' + value);
        }
        if (value === false && eng.prtSprayAuto !== false) eng.prtSprayDemand = false;
        eng.prtSprayAuto = value;
        break;
      case 'primary_auto_fill':
        /* #950 PRIMARY AUTO-FILL (coordinator proposal 2026-12-16 on the owner's words): the full PWR
         * has no such switch, and says so by name (#505/#545 surfaced refusal) */
        if (eng.simplified !== true) {
          throw new Error('pwr2_engine: primary auto-fill REFUSED — only the Simplified PWR has it; ' +
            'the full PWR runs charging from its own panel and relieves to the PRT');
        }
        eng.primary_auto_fill = !!value;
        if (value) { eng._plcsAuto = true; }
        else { eng._plcsAuto = false; eng.cv.chargingDemand = balancedChargingDemand(eng); }
        break;
      /* hotwell makeup/reject against the CST — coordinator recommendation pending owner ruling 2026-12-16 */
      case 'hotwell_makeup':
        /* #950 closed secondary (coordinator proposal 2026-12-16): the simplified plant has no
         * makeup, and says so by name rather than ignoring the press (#505/#545 surfaced refusal) */
        if (eng.simplified === true) {
          throw new Error('pwr2_engine: hotwell makeup REFUSED — the Simplified PWR has a closed ' +
            'secondary with no makeup or reject (coordinator proposal 2026-12-16)');
        }
        eng.cd.makeup_enabled = !!value; break;
      case 'cw_pumps':       eng.cwPumps = !!value; break;
      /* CONDENSER AIR LEAK (#530): severity 0..1, the instructor's casualty — 0 seals it and
       * the ejectors draw the blanket down (pwr2_condenser COND.air_*, fitted, §8.50) */
      case 'condenser_air_leak':
        eng.airLeak = isFinite(+value) ? Math.max(0, Math.min(1, +value)) : 0; break;
      /* CIRCULATING-WATER INLET TEMPERATURE, degC (#591 item 1). NOT a plant control — it is
       * the heat sink the site is given, and the door exists so the coupling the condenser
       * module was built around is reachable rather than asserted. `pwr2_condenser` owns the
       * range; a null/non-finite value is ignored rather than clamped, so a malformed command
       * cannot silently move the sink. */
      case 'cw_inlet_temp':
        var cwc = CD.clampCwInlet(value);
        if (cwc !== null) eng.cd.cw_inlet_c = cwc;
        break;
      case 'pump_trip':      eng.sys.pumpTripped = true; break;
      /* THE RCP START (#507 wave 9) — the one-way trip is RETIRED: the rotor the coastdown
       * decelerates can be motored back up (pwr2_sources' start branch). Gated on the
       * NONVITAL bus [sourced, WTSM 3.2 ML11223A213: the RCP motors "cannot be supplied
       * from the emergency diesel generators"] and REFUSED out loud without it. Nothing
       * auto-restarts — a cleared LOOP hands back a stopped pump and THIS is the operator's
       * restart. Real start permissives (seal injection, oil lift, anti-reverse) are
       * declared unmodeled in pwr2_sources. */
      case 'rcp_start':
        if (!(eng.elec.offsite && !eng.elec.blackout)) {
          throw blocked('pwr2_engine: RCP start REFUSED — no offsite power on the ' +
            'nonvital bus (WTSM 3.2: the RCP motors cannot be supplied from the ' +
            'emergency diesel generators)',
            powerFailure(eng) + ' first. The reactor coolant pump cannot start without power from the grid: the diesel generators do not supply it.',
            'RCP START BLOCKED: no offsite power on the nonvital bus.');
        }
        eng.sys.pumpTripped = false;
        break;
      /* THE GRID (#507 wave 4). Losing offsite power kills the NONVITAL buses; the RCPs are
       * on them [sourced, WTSM 3.2 ML11223A213: the RCP motors "cannot be supplied from the
       * emergency diesel generators"] so the trip is immediate. Restoring the grid
       * re-energizes the buses and NEVER restarts a pump or touches a selector (the #200
       * demand-heals-itself guard) — since wave 9 the operator restarts with rcp_start. */
      case 'offsite_power':
        eng.elec.offsite = !!value;
        if (!value) eng.sys.pumpTripped = true;
        break;
      /* STATION BLACKOUT [sourced, WTSM 5.7.5 ML11223A229: "A station blackout fails all ac
       * power except the vital Class IE ac busses from the dc invertors. All decay heat
       * removal systems, except the turbine-driven AFW pump, also fail."]. A blackout IS a
       * LOOP the diesels did not answer, so true forces offsite false. CLEARING RESTORES
       * ONLY WHAT THE BLACKOUT TOOK (#510 M-13): the old unconditional offsite=true made a
       * LOOP injected BEFORE the blackout vanish from the engine while the kernel's failure
       * ledger still carried it — the Failures tab drew an active LOOP on a restored grid,
       * and the diesels-answer-grid-still-down state was unexpressible. Selectors and
       * latched demands stay put either way. Old saves carry no _offsiteWasLost and land
       * undefined — falsy, the restore-both shape those saves were made under. */
      case 'station_blackout':
        if (value) {
          eng.elec._offsiteWasLost = !eng.elec.offsite;
          eng.elec.blackout = true;
          eng.elec.offsite = false;
          eng.sys.pumpTripped = true;
        } else {
          eng.elec.blackout = false;
          eng.elec.offsite = !eng.elec._offsiteWasLost;
          eng.elec._offsiteWasLost = false;
        }
        break;
      case 'break_open':
        /* value: {area_m2, node} — one break at a time, the gates' own shape */
        eng.brk = BK.createBreak({ area_m2: value.area_m2, cd: 1.0,
                                   node: value.node || 'cold_leg', open: true });
        break;
      case 'break_close':    if (eng.brk) eng.brk.open = false; break;
      case 'instrument_fail':
        /* value: {id, mode, value?} — mode: stuck | low | high | noisy | drift | dead; value freezes a
         * STUCK channel at it (#507 wave 3). Throws on a misspelling, because a failure
         * that silently does nothing reads like a plant surviving it. */
        IN.fail(eng.ins, value.id, value.mode, value.value); break;
      case 'instrument_restore':
        /* value: a channel id, or null/true for ALL */
        IN.restore(eng.ins, typeof value === 'string' ? value : null); break;
      /* ---- the wave-6 failure levers (#507): each a persistent physical state, never a
       * rewritten demand (#200) ---- */
      case 'steam_break':
        /* value: { area_m2, inside } opens (or resizes) the steam line break; false/null closes
         * it. The location and size are the instructor's; nothing in the plant closes it. */
        /* location (i) blows the generator dry (OWNER RULING 2026-12-14: "B" — no one-generator
         * stop; the 2026-12-14 option A half-mass stop was removed) */
        eng.slb = (value && +value.area_m2 > 0)
          ? { area_m2: +value.area_m2, inside: value.inside === true } : null;
        if (!eng.slb) eng._slbKgs = 0;
        break;
      case 'msiv':
        /* #511 — demanded position; the step strokes eng.msiv.pos toward it (~5 s class).
         * WHO may close it and when is the caller's law (HR5) — this is the valve. */
        /* WHO SHUT IT (MSLI board cause): an open clears the record; a close of an OPEN valve is the
         * operator's own, and a close pressed on a valve already shut keeps the cause it has. The
         * automatic close writes its signal below, beside the demand it overrides. */
        if (value) eng.msiv.cause = null; else if (eng.msiv.open) eng.msiv.cause = 'operator';
        eng.msiv.open = !!value; break;
      case 'accumulator_valve':
        /* #511 — the motor-operated isolation valve. The sourced >1600 psig administrative
         * power-lock is the SHELL's refusal (it reads the INDICATED pressure); this door is
         * the motor. */
        eng.ec.acc.valve_open = !!value; break;
      case 'afw_block':
        /* the TMI-2 tagged-shut discharge valves — dead-heads BOTH AFW trains */
        eng.aw.blocked = !!value; break;
      case 'scram_block':
        /* ATWS: the trip LATCHES (annunciators, turbine trip, the record) — only the rod
         * drop is failed, which is what a failure-to-scram IS */
        /* CLEARED UNDER A STANDING TRIP, THE RODS FALL (#903). The breakers are already open, so
         * nothing but the injected failure was holding them up. The drop below starts on the
         * trip's rising EDGE, which came and went while the failure stood: without this the rods
         * stayed out, a second SCRAM had no edge to make, and the reset refused. Gravity, not the
         * drive, so the both-directions ruling (#545) is untouched. */
        if (eng.scramBlocked && !value && eng.pt.reactor_trip) {
          eng.rodTarget = 0; eng.sdTarget = 0; eng._scramT = 0; eng.runaway = null;
        }
        eng.scramBlocked = !!value; break;
      case 'rod_mg_trip':
        /* THE ROD DRIVE MG SETS LOSE THEIR SUPPLY (#903; OWNER RULING 2026-12-14, "2. A")
         * [sourced] — Ginna UFSAR ch15 §15.8.3.2 (ML20339A101), D: "Tripping rod drive
         * motor-generator sets or completing manual insertion of the RCCAs into the core within
         * 10 minutes"; "Ginna EOPs instruct the operator to immediately trip the buses feeding
         * the rod drive motor-generator sets after failure of the control rods to insert". WTSM
         * 8.1 §8.1.6 (ML11223A252): the MG sets supply the power cabinets "through two,
         * redundant, series-connected reactor trip breakers" — so this cut is UPSTREAM of the
         * breakers and works when they failed shut. With the coils de-energized the rods fall
         * by gravity: the scram ramp, and a drive fault (runaway) has no power either — the
         * same "gravity beats a drive" release the trip edge makes. The RPS is untouched: this
         * is not a reactor trip signal. The reset is the shell's (reset_rod_mg), DECLARED. */
        if (value && !eng.rodMgTripped) {
          eng.rodTarget = 0; eng.sdTarget = 0; eng._scramT = 0; eng.runaway = null;
        }
        eng.rodMgTripped = !!value; break;
      case 'turbine_trip_failed':
        /* THE INJECTED TURBINE TRIP, as a SEAT (#551). The menu row has set `turbine_trip`
         * since it was built, but a bare state cannot be reported or cleared — the Failures
         * tab and clear_failure both read a detector, and a trip the plant reaches by itself
         * is indistinguishable from an injected one. A seat says WHO tripped it. It also holds
         * the latch: the operator cannot latch away the instructor's casualty. */
        eng.tbTripFailed = !!value;
        if (value) eng.tb.tripped = true;
        break;
      case 'pzr_heaters_failed':
        eng.pzDrivers.heaters_failed = value ? true : undefined; break;
      case 'pzr_heaters_stuck_on':   /* the share stuck on, 0..1; 0 clears (#576) */
        eng.pzDrivers.heaters_stuck_on = +value > 0 ? Math.min(1, +value) : undefined; break;
      case 'spray_stick':
        eng.pzDrivers.spray_stick = !!value; break;
      case 'rod_runaway':
        /* value: steps/s outward, 0/false clears. THE SCALE IS THE DRIVE'S OWN (#662): the
         * caller passes `runawayRodSpeed(severity)`, a point on ROD_SPEEDS' slow→fast band —
         * see that function for the two sources and for the fraction-of-travel rate it
         * replaced. This door stays a bare steps/s so a probe can plant any rate it likes. */
        eng.runaway = value && +value > 0 ? { rate: +value } : null; break;
      case 'reset_protection':
        /* NARROWED at #512 (owner design — per-system latches unlatch at their own panels):
         * the RPS RESET button clears the REACTOR TRIP only (breakers/rods, behind the
         * kernel's rods-in permissive). SI / AFAS / FWI have their own doors below, driven
         * by the panels' securing clicks through the shell. */
        eng.pt.reactor_trip = false; eng.pt.trip_cause = null;
        eng._manualTrip = false;   /* releasing the pushbutton is part of the reset */
        /* RE-ARM THE TRIP EDGE (#507 wave 6, found by the ATWS probe): _lastTrip lags one
         * step, so a reset followed IMMEDIATELY by a new trip (or the pushbutton) landed
         * with the stale true and the edge never fired — latch on, annunciators on, rods
         * standing. Clearing the latch is re-arming its edge detector. */
        eng._lastTrip = false;
        break;
      /* THE PER-SYSTEM RESETS (#512). Each clears one function's latch and sets its
       * RE-ARM BLOCK [sourced — after an SI reset "all automatic SI actuation signals are
       * blocked"; the SI block clears in pwr2_protection when P-4 clears, the others when their live signal drops]. WHEN a
       * reset is permitted (the 45-60 s time-delay relay + P-4) is the SHELL's, read off
       * pt.*_t (HR5 shape: the doors stay dumb). */
      case 'reset_si':
        eng.pt.si = false; eng.pt.si_cause = null; eng.pt.si_rearm_block = true; break;
      case 'reset_afas':
        eng.pt.afas_mdafw = false; eng.pt.afas_mdafw_cause = null;
        eng.pt.afas_tdafw = false; eng.pt.afas_tdafw_cause = null;
        eng.pt.afas_rearm_block = true; break;
      case 'reset_fwi':
        /* the FWI valve state stays isolated through the reset — clearing a latch is not
         * re-opening a valve; isolate_feedwater false is the operator's restore */
        eng.pt.fwi = false; eng.pt.fwi_cause = null; eng.pt.fwi_rearm_block = true;
        eng.pt.fwi_after_reset = true; eng.pt.fwi_again = false; break;   /* 2026-12-28: a shut-off before the level has come down is a SECOND one (pwr2_protection) */
      default:
        throw new Error('pwr2_engine: unknown command "' + name + '" — one door, spelled right');
    }
  }

  /* Is main feed in service: a pump that can run on a live bus, the valves not isolated, and a demand (AUTO, or a flow set by
   * hand). The aux feed AUTO button asks: with main feed in service it only arms (owner, 2026-12-23). */
  function mainFeedInService(eng) {
    var f = eng.fw, bus = eng.elec.offsite && !eng.elec.blackout;
    return bus && !f.isolated && (f.auto || f.manual_frac > 0) && !!((f.pumpA && f.pumpAAvail > 0) || (f.pumpB && f.pumpBAvail > 0));
  }

  /* ---- THE STEP ------------------------------------------------------------------------------ */
  /* step(eng, dt) — the outer door WRAPS the physics in the beyond-model catch: any layer's
   * "state has been lost" throw (the pwr2_damage sentinel, the property-envelope errors)
   * LATCHES beyond_model and HOLDS the last published state instead of propagating. Under
   * the shell a propagated throw crashes the whole app mid-tick; the held-plant contract
   * (#487/#499) is the simulator-grade behavior, and the guards inside pwr2_core remain the
   * first line — this catch is the floor under them, added when the A/B pass found a
   * sequence-dependent escape the single-ride repros could not reproduce. Errors that do NOT
   * carry the beyond-model signature re-throw: a programming error must stay loud. */
  /* #517: the held snapshot must SAY it is held. `_lastTs` is by construction the last state that
   * PASSED the screen — i.e. a HEALTHY one — so replaying it verbatim republishes `model_held:
   * false` for ever, and the two _dead guard families stay exactly as invisible as they were
   * before the field existed. Stamped here rather than in buildTrueState because on this path
   * buildTrueState is never called again. */
  function stampHeld(eng) {
    if (!eng._lastTs) return;
    eng._lastTs.sim_time_s = eng.simTime;
    eng._lastTs.model_held = true;
    eng._lastTs.model_held_why = eng._deadWhy ||
      'the plant left the range the property library is characterised over';
  }

  function step(eng, dt) {
    /* #585 — THE HOLD IS THE WHOLE PLANT (owner-ruled 2026-08-29). `beyond_model` used to stop
     * only the primary's mass/energy solve while all 19 subsystems kept stepping around it — so
     * the break went on booking discharge into containment at ~49 kg/s and every accumulator
     * (AFW delivered_kg, CVCS, damage) kept its own clock against a frozen plant. Held means one
     * thing: the same short-circuit the runaway screen (_dead) already takes. */
    if (eng._dead || (eng.sys && eng.sys.beyond_model === true)) {
      eng.simTime += dt;
      if (eng._lastTs) { stampHeld(eng); return eng._lastTs; }
    }
    try {
      var out = stepInner(eng, dt);
      /* THE THIRD GUARD FAMILY — kinetics/thermal runaway. The inner guards (root-jump,
       * both-walls, floor) watch the THERMODYNAMIC state; measured 2026-08-20g, a trajectory
       * can run the KINETICS to 7.5e51 % power while every node enthalpy sits inside the
       * envelope, so no inner guard fires. This screen is that family's latch, not merely a
       * sanity floor — and it also keeps the held snapshot SANE (a state can be numerically
       * wild while technically finite; measured power 2.6e54 passing isFinite). */
      /* THE SIMPLIFIED PWR'S POWER SCREEN is 10x higher (#950 arcade, critic round 3): a board-only
       * route (dilute 400-500 ppm, trip, Reset pulls the shutdown bank in 3 s) peaks at 455-484 %
       * on a sub-second excursion that the kinetics carry cleanly (MEASURED to the end, TUNING_LOG
       * 2026-12-16-develop-i). Fuel and pressure screens unchanged; full PWR stays at 500. */
      if (out.power_pct < (eng.simplified === true ? SIMPLE_POWER_SCREEN_PCT : 500) && out.fuel_temp_c < 5000 && out.pressure_mpa < 25 &&
          out.pressure_mpa >= 0) {
        eng._lastTs = out;
      } else {
        eng._dead = true;
        eng._deadWhy = 'screen: power ' + out.power_pct + ', fuel ' + out.fuel_temp_c +
                       ', P ' + out.pressure_mpa;
        if (eng.sys) eng.sys.beyond_model = true;
        if (eng._lastTs) { stampHeld(eng); return eng._lastTs; }
      }
      return out;
    } catch (e) {
      if (/NON-FINITE|beyond|characterised|envelope/i.test(String(e && e.message))) {
        eng._dead = true;
        eng._deadWhy = 'throw: ' + String(e.message).slice(0, 90);
        if (eng.sys) eng.sys.beyond_model = true;
        eng.simTime += dt;
        if (eng._lastTs) { stampHeld(eng); return eng._lastTs; }
      }
      throw e;
    }
  }

  /* ---- PRIMARY HYDROGEN (owner, 2026-12-11: "Why not add hydrogen or a simplified fudge?") ------
   *
   * SOURCE. The zirconium-steam reaction pwr2_damage.js already integrates; its cumulative
   * `h2_kg` is Zr + 2 H2O -> ZrO2 + 2 H2, 2 mol H2 per mol Zr (GEND-061 §4.3: "1 mol of zirconium
   * reacting with 2 mol of water liberates 2 mol of hydrogen"). Every kilogram it makes now
   * enters the PRIMARY as gas; before this, true_state put it straight into the containment
   * atmosphere the instant it was made and the primary never held any.
   *
   * WHERE IT COLLECTS — a lumped gas volume, DECLARED. GEND-061 §4.3.2: "The large regions of the
   * RCS that held hydrogen during the accident are the reactor dome, pressurizer, hot legs, and
   * the upper sections of OTSG-A and OTSG-B." Layer 2 (`pwr2_core` gasAlloc) gives it room in the
   * loop nodes, highest first — the generator tubes (z 8.0 m), the vessel head, the upper plenum,
   * the hot leg, then the rest — each up to 90 % of its volume. NOT the pressurizer (its volume is
   * Layer 5's own; DECLARED omission). The gas is ideal, at its node's temperature, and its volume
   * is solved inside the pressure root, so the plant pressure IS the total pressure, steam plus
   * hydrogen (Amagat = Dalton for ideal gases; GEND-061 reads the hydrogen the same way: "any
   * difference between the system total pressure and the steam pressure can be attributed to the
   * presence of a noncondensable gas").
   *
   * THE BLANKET — the Piston Model's area law (see H2_HOSTS below): with the pump stopped, tube gas
   * past the outlet plenum shortens the condensing length in proportion. The sourced U-tube
   * behaviour (NUREG/CR-5855 §3.3.2, App. D-2.4; FLECHT SEASET NUREG/CR-4167 p. 3-265) is that
   * pressure rises only until the active length carries decay heat; reflux is tolerant of gas.
   * TMI-2's 603 -> 2,119 psig climb (GEND-061 Table 4-1) is a once-through generator effect,
   * "opposite to the effect observed for the U-tube steam generators" (NUREG/CR-5855 p. 20), and
   * GEND-061's "possibly less than 1 kg" blocks an OTSG; GEND-061 offers the blocking only as "One
   * explanation for this behavior". So on this U-tube plant neither the climb nor a superheated hot
   * leg is a target. MEASURED 2026-12-12, Three Mile Island start, 1979 actions: 19.9 kg made; the
   * blanket settles at 0.85 and pressure near 1,027 psia (7.08 MPa) after the block valve shuts.
   * DECLARED AND OPEN: the core still re-covers within ~10 min of the damage latch with gas present
   * (uncovered 0.66 -> 0.01; without hydrogen it stays ~0.6 until injection restarts), and the
   * vapour-first displacement (pwr2_core gasTakesSteam) did not remove it — the generator node
   * now keeps its liquid (void 0.52 against 0.73) — so the cause is not liquid pushed out of the
   * tubes; it is unmeasured.
   *
   * THE VENT. It leaves with the steam-space flow: the pressurizer relief and the break take
   * n * (vapour volume out) / (gas + vapour volume in the primary) per second — the gas's share of
   * the steam space, well mixed for this purpose (DECLARED: the same gas is stratified for the
   * blanket). WATER CARRIES GAS OUT OF ITS OWN LEG ONLY (#929): a break takes the gas standing in the node it is in, in
   * proportion to the water it takes from that node, and the larger of the two shares applies. Without that, cold injection
   * kept the leg below boiling, no steam left, and the gas held the room the vessel had to refill (PWR2_VALIDATION 142.9).
   * WCAP-16009-NP-A (ML050910161) 9-8, of accumulator nitrogen: it "passes through the downcomer of the vessel and exhausts
   * to the containment at the broken cold leg". A water-solid relief discharge carries none. A ruptured TUBE takes none
   * either, in water or in steam (DECLARED: the generator has no gas ledger): the gas stays in the primary.
   * What leaves goes to the containment ledger
   * (`dm.h2_ctmt_kmol`), which `ctmt_h2_pct` reads. Gas made (`dm.h2_gas_kg`, cladding at or above
   * GEND-061's 1,200 °F onset) = primary + containment, exactly.
   *
   * STATE rides `eng.dm` (saved with it). An old save has none of it: the primary reads 0, and
   * hydrogen made before the save is not counted again. */
  /* THE PISTON MODEL (NUREG/CR-5855 App. B-2.1, Eqs. B-1 to B-4; validated there against
   * Semiscale S-NC-6, Table B-2). Steam compresses the gas into a "passive" region of the
   * generator that condenses nothing, at the SECONDARY temperature: "In the noncondensing region
   * of the steam generator, steam and noncondensable gas are mixed together and have the same
   * temperature as the secondary side of the steam generator." Its volume (Eq. B-3) is
   *   Vnc = V_outlet-tubesheet + V_outlet-plenum + V_loop-seal-gas + V_tubes (1 - Lc/L_tubes)
   * so the gas fills the outlet tubesheet, the outlet plenum and the gas space above the cold-leg
   * loop seal BEFORE it shortens the condensing length Lc. Here:
   *   - the loop-seal gas space is the `crossover` node, first host, capped at HALF its volume —
   *     the downflow leg above the seal (DECLARED: no source sizes it for this plant);
   *   - the outlet plenum + tubesheet are not nodes; their volume, H2_PASSIVE_FRAC of the tube
   *     bore, is housed in `sg_primary` and blankets nothing. 0.2035 = (0.5420 + 3.2600) /
   *     (2 x 9.3434) m3, H. B. Robinson's per-loop deck (NUREG/CR-5855 Fig. B-5: Outlet Tube
   *     Sheet, SG Outlet Plenum, Hot + Cold Straight Section) — a Westinghouse 3-loop, applied
   *     by ratio [derived];
   *   - the tube gas past that cuts the condensing area in proportion: Lc/L = 1 - V_tube-gas /
   *     V_tubes, the Eq. B-3 term (h2Blanket).
   * Both passive-region temperatures and the order hold only with the pump stopped (forced flow
   * sweeps the gas round the loop; DECLARED). */
  var H2_HOSTS = ['crossover', 'sg_primary', 'vessel_heads', 'upper_plenum', 'hot_leg', 'core',
                  'cold_leg', 'downcomer', 'rcp', 'lower_plenum'];
  var H2_CAP_FRAC = 0.9;
  var H2_CAPS = { crossover: 0.5 };
  var H2_PASSIVE_FRAC = (0.5420 + 3.2600) / (2 * 9.3434);
  /* THE DISSOLVED FLOOR. Below 1 mol (2 g) the hydrogen is counted but given no room and no vent:
   * it is in solution. Rogovin (NUREG/CR-1250 Vol. II Pt 2): "Pressurized water reactors are
   * operated with dissolved hydrogen to promote recombination." The floor's SIZE is a numerical
   * choice, not a solubility (no capacity figure in the corpus): it keeps the healthy plant, whose
   * cladding makes ~1 mg of hydrogen an hour at 572 degF (300 degC), bit-identical to the plant
   * before this block. A damaging core passes it in seconds. */
  var H2_DISSOLVED_KMOL = 0.001;
  function h2Room(eng) {
    var sys = eng.sys, n = eng.dm.h2_rcs_kmol || 0;
    if (!(n > H2_DISSOLVED_KMOL)) { if (sys.gas) sys.gas = null; return; }
    var order = [], caps = [], T_over = null;
    var Tsec = sys.pumpTripped && eng.sg && eng.sg.P > 0 ? W.T_sat(eng.sg.P) + 273.15 : 0;
    H2_HOSTS.forEach(function (id) {
      for (var i = 0; i < sys.nodes.length; i++) if (sys.nodes[i].id === id) {
        order.push(i); caps.push(H2_CAPS[id] || H2_CAP_FRAC);
        if (Tsec > 0 && (id === 'sg_primary' || id === 'crossover')) { T_over = T_over || {}; T_over[i] = Tsec; }
        break;
      }
    });
    sys.gas = { n_kmol: n, order: order, cap_frac: H2_CAP_FRAC, caps: caps, T_over: T_over,
                vapourFirst: true };   /* gas takes steam room first (pwr2_core gasTakesSteam) */
  }
  function h2Blanket(eng) {
    var g = eng.sys._gasReport;
    if (!g || !eng.sys.pumpTripped || !g.byNode.sg_primary) return 0;
    for (var i = 0; i < eng.sys.nodes.length; i++) {
      var nd = eng.sys.nodes[i];
      /* against the gas's own room there (H2_CAP_FRAC of the node): the cap is a solver guard that
       * keeps water in the node, not physics — gas spilling past the generator means its tubes are
       * full, and a full bundle condenses nothing */
      if (nd.id === 'sg_primary') {
        var V0 = nd.V0 || nd.V, Vp = H2_PASSIVE_FRAC * V0;   /* outlet plenum + tubesheet: no area */
        return Math.max(0, Math.min(1, (g.byNode.sg_primary - Vp) / (H2_CAP_FRAC * V0 - Vp)));
      }
    }
    return 0;
  }
  function h2Account(eng, dr, dtAcc, mPz, mBr, br) {
    var dm = eng.dm, sys = eng.sys, P = sys.P;
    if (dm.h2_gen_kg === undefined) dm.h2_gen_kg = dr.h2_kg;       /* old save: count from here */
    var dGen = dr.h2_kg - dm.h2_gen_kg;
    dm.h2_gen_kg = dr.h2_kg;
    /* ONLY THE ACCIDENT'S HYDROGEN IS GAS. GEND-061 §4.3: "very little hydrogen is generated until
     * zirconium temperatures exceed 1,200 °F (650 °C)" (pwr2_damage TMI.onset_f). Below it the
     * Baker-Just law still integrates — MEASURED 0.43 mol (0.86 g) an hour at full power — and that
     * is the normal-operation corrosion hydrogen, which stays with the clad and the coolant's own
     * dissolved inventory. Counting it as gas would put a bubble in every healthy plant after a few
     * hours at power. `h2_gas_kg` is the ledger the closure check reads: gas made = primary +
     * containment. */
    var cladF = DG.LIM.pct_limit_f - dr.pct_margin_f;
    if (dGen > 0 && cladF >= DG.TMI.onset_f) {
      dm.h2_rcs_kmol = (dm.h2_rcs_kmol || 0) + dGen / DG.M_H2;
      dm.h2_gas_kg = (dm.h2_gas_kg || 0) + dGen;
    }
    var n = dm.h2_rcs_kmol || 0;
    if (!(n > H2_DISSOLVED_KMOL) || !(dtAcc > 0)) return;
    var g = sys._gasReport, Vg = g ? g.V_m3 : 0, Vvap = 0, i;
    for (i = 0; i < sys.nodes.length; i++) {
      Vvap += sys.nodes[i].V * W.voidFraction(sys.nodes[i].h, P);
    }
    Vvap += Math.max(0, eng.pz.V - (eng.pz.V_liq || 0));
    function qv(m, h) { return m > 0 && h !== undefined ? m / W.rho_from_h(h, P) * W.voidFraction(h, P) : 0; }
    var Qv = qv(mPz, eng._pzReliefH) + qv(mBr, mBr > 0 ? br.source.h : undefined);
    var out = Qv > 0 && Vg + Vvap > 0 ? Math.min(n, n * Qv * dtAcc / (Vg + Vvap)) : 0;
    /* the break's own leg: gas there x water out / water there */
    if (g && mBr > 0 && g.byNode[br.source.node] > 0) {
      var leg = sys.nodes.filter(function (q) { return q.id === br.source.node; })[0];
      var nLeg = g.byNode[leg.id] * 1000 * P / (8.31446 * (W.T_from_h(leg.h, P) + 273.15));   /* kmol, PV/RT */
      out = Math.max(out, Math.min(n, nLeg * Math.min(1, mBr * dtAcc / (leg.V * W.rho_from_h(leg.h, P)))));
    }
    /* THE OVERFLOW. Gas the loop has no room for (every node at H2_CAP_FRAC — `unplaced_kmol`) is
     * gas expanding out of an open primary, and it leaves through the open path this step. MEASURED
     * without this line: a 10 cm2 break with high-pressure injection failed filled every node by
     * 33 min at ~150 psia (11 kg, 18.1 m3), the remainder had no volume to hold pressure, and the plant
     * left the property range at 34 min (`model_held`). With no open path the remainder stays in the
     * inventory, reported, and unplaced (DECLARED; no ride measured reaches it). */
    if (g && g.unplaced_kmol > 0 && (mPz > 0 || mBr > 0)) out = Math.min(n, out + g.unplaced_kmol);
    if (!(out > 0)) return;
    dm.h2_rcs_kmol = n - out;
    dm.h2_ctmt_kmol = (dm.h2_ctmt_kmol || 0) + out;
  }

  /* THE STEAM LINE BREAK FLOW (owner ruling 2026-12-14). An AREA, discharged as steam from the
   * generator's own pressure into what is behind the break: containment (location i, the live
   * containment pressure, one step old — the primary break's #543 convention) or the atmosphere
   * (location ii, downstream of the MSIV, so the flow rides the valve's travel).
   *
   * THE SHAPE IS SOURCED: Ginna UFSAR ch15 §15.1.5.1 (ML20339A101) — "The steam release results
   * in an initial increase in steam flow, which decreases during the accident as the steam
   * pressure falls"; §15.1.5.4.1 I — "A steam line rupture break area of 1.4 ft2 ... The rupture
   * size is limited to the 1.4 ft2 throat area of the steam generators. The steam flows out of
   * the breaks assume no friction losses" (so Cd = 1.0). Ginna ch6 names the class: "superheated
   * break flow" by a critical-flow calculation.
   *
   * THE LAW IS DERIVED, AND ITS ONE CONSTANT IS NOT SOURCED: ideal-gas isentropic nozzle flow,
   * choked below the critical pressure ratio, with rho from Layer 0's saturated vapour density
   * and k = 1.135 — the textbook isentropic exponent for dry saturated steam, RECALLED, UNVERIFIED
   * (`node tools/find_source.js "1\.135|isentropic exponent"` finds nothing). Dry steam only: no
   * liquid carryover, no two-phase (Moody) discharge — a real large break entrains water, which
   * this model leaves in the generator. */
  var SLB_K = 1.135;
  var SLB_PCRIT = Math.pow(2 / (SLB_K + 1), SLB_K / (SLB_K - 1));
  function steamBreakKgs(eng, at) {
    var b = at || eng.slb;            /* `at`: a break that is not open, for breakFlowNow below */
    if (!b || !(b.area_m2 > 0)) return 0;
    var P1 = eng.sg.P;
    var P2 = b.inside ? (eng._ctP > 0 ? eng._ctP : 0.101325) : 0.101325;   /* 0 psig initial (owner 2026-12-15; was 0.1082) */
    if (!(P1 > P2)) return 0;
    var pr = Math.max(P2 / P1, SLB_PCRIT);
    var rho = W.rho_v_sat(P1);
    var G2 = 2 * SLB_K / (SLB_K - 1) * P1 * 1e6 * rho *
             (Math.pow(pr, 2 / SLB_K) - Math.pow(pr, (SLB_K + 1) / SLB_K));
    var mdot = b.area_m2 * Math.sqrt(Math.max(0, G2));
    return b.inside ? mdot : mdot * eng.msiv.pos;
  }

  /* What a primary break sees outside its hole: a ruptured tube the steam generator, any other break the containment. */
  function breakDrivers(eng, toSG, P_sec) {
    return toSG ? { backpressure_mpa: P_sec }
                : { backpressure_mpa: eng._ctP,
                    /* #946: how far the phases have settled in the pipe, on the
                     * core's own lagged circulating flow (one step old) */
                    separation: eng.rx.fuel.f_sep === undefined ? 0
                                : RD.fuel.separation(eng.rx.fuel.f_sep) };
  }

  /* breakFlowNow(eng, spec) -> { kgs, fluid }: what a hole would pass at the conditions the plant has NOW, whether or not it
   * is open (the size field on the Inject Failure tab, owner 2026-12-26). It asks the laws the step itself uses and writes nothing.
   *   { area_m2, node }  a primary break      { area_m2, inside }  a steam line break      { porv }  the stuck fraction */
  function breakFlowNow(eng, spec) {
    if (spec.porv !== undefined) return PZ.stuckPorvFlow(eng.pz, eng.sys.P, spec.porv);
    if (spec.node === undefined) return { kgs: steamBreakKgs(eng, spec), fluid: 'steam' };
    var r = BK.stepBreak(BK.createBreak({ area_m2: spec.area_m2, node: spec.node, open: true }), eng.sys, 0,
                         breakDrivers(eng, spec.node === 'sg_primary', eng.sg.P));
    return { kgs: r.mdot_kgs, fluid: r.quality > 0.5 ? 'steam' : 'water' };
  }

  function stepInner(eng, dt) {
    var sys = eng.sys;

    /* THE TWO BUSES (#507 wave 4), derived before any consumer — each motor load below asks
     * its own bus by name, the old engine's ac_available idiom. The board and instruments
     * ride the battery inverters and are never gated (WTSM 5.7.5), and the TDAFW pump is
     * steam-driven — the sourced SBO survivor, DO NOT gate it. */
    var acAvail = !eng.elec.blackout;                       /* vital (diesel-backed) buses */
    var offsiteOk = eng.elec.offsite && !eng.elec.blackout; /* nonvital buses */

    /* THE REACTOR TRIP BREAKERS TAKE THE DRIVE'S POWER AWAY (#545) [sourced] — Ginna TS
     * Bases B 3.3.1 (ML20339A221), Reactor Trip Switchgear: "The RTBs are in the electrical
     * power supply line from the control rod drive motor generator set power supply to the
     * control rod drive mechanisms (CRDMs). Opening of the RTBs interrupts power to the
     * CRDMs, which allows the shutdown rods and control rods to fall into the core by
     * gravity and shutdown the reactor."
     *
     * So a LATCHED reactor trip means no rod drive power AT ALL — neither bank, neither
     * direction — until the RPS reset re-closes the breakers. LEVEL-HELD while the latch
     * stands, which is the caller's-half law the turbine trip, the SI pumps, the AFW starts
     * and the feedwater isolation below already follow; the rods were the one consumer wired
     * to the latch's rising EDGE alone. MEASURED before this line existed: scram from
     * hot_full_power, then hold WITHDRAW on both banks, and the plant went 0/0 -> 200/200 and
     * 2.71 % -> 61.18 % true power with `scrammed` reading true on the true state, the
     * instrument AND the kernel at once, while hi_flux_lo sat asserted at 0.6170 against its
     * 0.350 setpoint, tripping, held 751.6 s, and could do nothing — the latch it would set
     * was already set. One step old, the house lag convention.
     *
     * BOTH DIRECTIONS while the breakers are open *(OWNER RULING, 2026-08-28: selected "Refuse
     * both directions" over allowing inward motion — a menu selection, cited in that form)*.
     *
     * AN ATWS IS BREAKERS THAT DID NOT OPEN, SO THE DRIVE STAYS POWERED (#903, 2026-12-14)
     * [sourced]. Ginna UFSAR ch15 §15.8.3.1 (ML20339A101): "The functional failure can occur if
     * RTS signals and actuation logic fail in both trains, the shunt and undervoltage coils fail
     * to open the trip breakers, or multiple rod cluster control assemblies (RCCAs) fail to
     * insert after the trip breakers open. The functional failure is dominated by common mode
     * failures of the trip breakers." §15.8.3.2, the operator actions assumed: "B. Manual rod
     * insertion initiated within the first 60 seconds of the event. The operator starts to
     * drive in at least one bank of rod cluster control assemblies (RCCAs)." and "D. Tripping
     * rod drive motor-generator sets or completing manual insertion of the RCCAs into the core
     * within 10 minutes". NRC HRTD WAT 5.77 (ML11216A094), Loss-of-Feedwater ATWS: "Reactor
     * trip breakers are failed in the closed position" and the rod control system inserts "at
     * the maximum rate (72 steps/min)". This plant models the dominant case: the injected
     * failure holds the breakers shut, the drive keeps its power, and the rods move at the
     * selected manual speed (WTSM 8.1: 48 steps/min normal, 72 maximum). The 2026-08-28
     * menu selection above was put on the premise that an ATWS leaves the breakers open; the
     * source says the opposite. ITS ATWS HALF IS SUPERSEDED *(OWNER RULING, 2026-12-14: "1. A"
     * — allow rod motion during a failure to scram as Ginna UFSAR §15.8.3 says)*; its
     * normal-trip half stands. Withdrawal is not refused either — no source puts a trip-signal
     * block on the drive; the rod stops still apply.
     *
     * THE MG SETS' SUPPLY is the one cut upstream of both (rod_mg_trip, OWNER RULING 2026-12-14
     * "2. A"): tripped, the drive has no power whatever the breakers or the casualty say. */
    var rodDrivePowered = !eng.rodMgTripped && (!eng.pt.reactor_trip || eng.scramBlocked);

    /* rods: slew toward target; a scram overrides the slew. TWO BANKS since #506.3 —
     * both insert on a trip, shutdown slightly faster (the pwr1 2.5/2.0 pair). */
    if (eng._scramT !== null) {
      eng._scramT += dt;
      /* MONOTONE-DOWN: min() with the current position, so a second trip edge restarting
       * the ramp can never move the rods OUT (200*(1-t/2) evaluated fresh from t=0 would
       * teleport a partially-withdrawn bank back toward 200). */
      eng.rodSteps = Math.max(0, Math.min(eng.rodSteps, BANK() * (1 - eng._scramT / SCRAM_S)));
      eng.sdSteps = Math.max(0, Math.min(eng.sdSteps, BANK() * (1 - eng._scramT / SD_SCRAM_S)));
      /* BOTH banks seated, not the control bank alone (#902): from Hot Standby the control bank is
       * already at 0, so the drop ended after one step with the shutdown bank at 621 of 627 and
       * -24 pcm delivered; the latched trip then refused the drive and the reset alike. */
      if (eng.rodSteps === 0 && eng.sdSteps === 0 && eng.rodTarget === 0) eng._scramT = null;
    } else if (!rodDrivePowered) {
      /* NO DRIVE POWER — the breakers are open (a trip without a failure to scram), or the rod
       * drive MG sets are tripped (#903) — neither bank moves under drive. Ahead of the runaway
       * branch on purpose: a continuous-withdrawal DRIVE fault is downstream of the same power
       * supply, so it stops too. The scram edge and the MG trip door both clear `eng.runaway`
       * ("gravity beats a drive"); this branch catches a fault that arrives afterwards. Under a
       * failure to scram with the MG sets running the drive IS powered and never comes here. The demands are NOT rewritten here — the demand-heals-itself trap
       * (#200/#329/#332): take the delivered motion away, leave the operator's latched
       * target where the operator put it. The RPS reset snaps them to position, which is the
       * only place a demand may legitimately be cleared (pwr2_shell's reset_rps). */
    } else if (eng.runaway) {
      eng.rodHeld = false;   /* the drive has the bank: no hand on the switch counts any more */
      /* CONTINUOUS ROD WITHDRAWAL (#507 wave 6): the drive faults OUTWARD at the failure's
       * rate — target ignored, and the rod stop too (the stop inhibits the demand path; a
       * drive fault is downstream of it, DECLARED). A working scram still wins: the branch
       * above runs first, and gravity beats a drive. NOTE the shipped hot-full-power IC
       * parks the bank at 200/200 (boron-trimmed), so at that IC the failure has no travel
       * to take — it bites on any plant whose rods are inserted (load-follow, recovery). */
      eng.rodSteps = Math.min(BANK(), eng.rodSteps + eng.runaway.rate * dt);
      eng.rodTarget = eng.rodSteps;   /* the latched demand follows the fault, so clearing
                                       * the failure HOLDS position rather than snapping back */
    } else if (eng.rodSteps !== eng.rodTarget) {
      var dS = ctrlRodSpeed(eng) * dt;   /* x3 on the simplified profile only (ARCADE DRIVE) */
      var move = Math.max(-dS, Math.min(dS, eng.rodTarget - eng.rodSteps));
      /* THE ROD STOP [sourced, ch7 §7.2.3.2.1]: within 3 % of a delta-T trip setpoint,
       * outward motion is refused — inward is always allowed (it HELPS). One step old.
       * THE STOP CANCELS THE WITHDRAWAL DEMAND, it does not only pause it (#907): with the
       * latched target left standing, the bank withdrew ITSELF again in every gap the signal
       * dropped out — at the 103 % flux stop the stop pulls power under its own line, so one
       * press rode the bank to full out through 67 assertions. More outward motion is a new
       * operator press, which rodDriveDoor refuses while the stop stands, or a button still held
       * (`rodHeld`, 2026-12-25): there the demand waits and the bank moves again when the stop clears. */
      if (eng._rodStopSig && move > 0 && eng.simplified !== true) { move = 0; if (!eng.rodHeld) eng.rodTarget = eng.rodSteps; }   /* none on the simplified plant (owner, 2026-12-16) */
      eng.rodSteps += move;
    }
    /* the shutdown bank's manual drive — a real evolution (post-scram re-withdrawal is
     * operator work, nothing auto-re-withdraws; the #468 lesson). The rod stop guards the
     * CONTROL bank's approach to the delta-T trip; the shutdown bank's outward motion is a
     * deliberate shutdown-margin evolution and is not guarded here. */
    if (eng._scramT === null && rodDrivePowered && eng.sdSteps !== eng.sdTarget) {
      var dSd = sdRodSpeed(eng) * dt;    /* ~3 s full travel on the simplified profile only */
      eng.sdSteps += Math.max(-dSd, Math.min(dSd, eng.sdTarget - eng.sdSteps));
    }
    eng.rodBank[0].steps = eng.rodSteps;
    eng.rodBank[1].steps = eng.sdSteps;

    var tavg = G.primaryTavg(sys);
    /* tavg_rate_c_per_hr (stage B1): filtered derivative, tau 60 s [open] — a heatup/cooldown
     * rate gauge, not physics */
    if (eng._tavgPrev === undefined) { eng._tavgPrev = tavg; eng._tavgRate = 0; }
    var rawRate = (tavg - eng._tavgPrev) / dt * 3600;
    eng._tavgPrev = tavg;
    eng._tavgRate += (dt / 60) * (rawRate - eng._tavgRate);
    /* THE TURBINE RUNBACK [sourced, INHERITED — Ginna ch7 §7.2.2.4.1 and WTSM 11.3 are not in
     * this machine's corpus]: "200%/min for 1.5 sec every 30 sec" while the delta-T approach signal stands (one step old), "until [delta]T < [delta]T
     * (rod stop)". 200 %/min of rated = 3.333 MWe/s on this plant; one 1.5 s nibble is 5 MWe.
     * A tripped turbine has nothing to run back.
     * THE CYCLE KEEPS ITS OWN CLOCK (#907). The timer used to reset whenever the signal dropped,
     * so a signal flickering at its line started a fresh window on every re-assertion: 28
     * bursts of 0.1-0.5 s in 19 min, some 0.2 s apart (MEASURED, full stack). WAT_05
     * (ML11216A094) point 6 describes the real shape: "each runback is accomplished by the
     * reduction of the load demand by ~ 5% in a 2.3-sec interval; runbacks continue every
     * 30 sec as long as the runback condition persists." (WAT 05, in the corpus, describes a
     * GE EHC plant: ~5 % in 2.3 s. The 1.5 s here is Ginna's, the anchor plant.) So a runback is a whole ~5 %
     * quantum: the signal STARTS a cycle, the 1.5 s nibble runs to completion, and the next
     * nibble comes 30 s after the last one began, only if the signal stands at that moment.
     * A re-assertion inside the 30 s does nothing. [derived] that a started nibble completes
     * after the signal clears — read from "each runback is ... ~5%", not stated outright. */
    if (eng.tb.tripped) { eng._rbOn = false; eng._rbT = 0; eng._rbActive = false; }
    else {
      if (!eng._rbOn && eng._runbackSig) { eng._rbOn = true; eng._rbT = 0; }
      if (eng._rbOn) {
        eng._rbActive = eng._rbT < 1.5 - 1e-9;
        if (eng._rbActive) eng.tb.load_target_mwe = Math.max(0,
          eng.tb.load_target_mwe - (2.0 * MWE_RATED / 60) * dt);
        eng._rbT += dt;
        if (eng._rbT >= 30.0 - 1e-9) {
          if (eng._runbackSig) eng._rbT = 0; else { eng._rbOn = false; eng._rbT = 0; }
        }
      } else eng._rbActive = false;
    }

    /* THE MSIV STROKE (#511): ~5 s travel [derived, valve class] toward the demanded
     * position. Closing it at load TRIPS the turbine [sourced — Ginna TS Bases B 3.7.2:
     * "Closing the MSIVs isolates each SG from the other, and isolates the turbine, steam
     * dump system, and other auxiliary steam supplies"; §6.3's own close_msiv note: "trips
     * a loaded turbine; SG bottles to its code safeties"]. Level while shut, the same law
     * as the reactor-trip wire below — a shut steam line cannot carry a re-latched turbine. */
    var msivTgt = eng.msiv.open ? 1 : 0;
    if (eng.msiv.pos !== msivTgt) {
      var dMsiv = dt / 5.0;
      eng.msiv.pos += Math.max(-dMsiv, Math.min(dMsiv, msivTgt - eng.msiv.pos));
    }
    if (eng.msiv.pos < 0.9) eng.tb.tripped = true;

    /* turbine steam is gated by the MSIV; the MSSVs and the ADV are UPSTREAM of it and keep
     * flowing (stepRelief's msiv_frac gates only the dumps), as is the TDAFW steam supply
     * (pwr2_afw's turbine pump is deliberately ungated — WTSM 5.7.5 + B 3.7.2) */
    /* THE GOVERNOR VALVES LIMIT IT (#873): the load controller asks for steamDemand, the valves
     * pass at most their wide-open capacity at the TRUE steam pressure (a valve sees the
     * steam, not the gauge). Short of steam pressure the valves sit wide open and output falls
     * short of demand — pwr2_turbine TURB.vwo_margin for the law and its sources. */
    var gov = TB.governorAdmission(eng.tb, eng.sg.P, G.SG.h_feed, eng.rated_steam);
    var steam = gov.steam_kgs * eng.msiv.pos;

    /* THE CONDENSER'S FACTOR ON THE WORK (#968), one step old, the house convention: the turbine
     * below makes eta x workFrac of the steam's heat and the condenser takes the rest, so work a
     * warm condenser costs is rejected as heat, not lost. A save from before #968 reads 1. */
    var workFrac = typeof eng.cd.work_frac === 'number' && isFinite(eng.cd.work_frac) ? eng.cd.work_frac : 1;
    var cr = CD.stepCondenser(eng.cd, dt, {
      duty_kW: steam * (W.h_g(eng.sg.P) - G.SG.h_feed) * (1 - TB.etaCycle() * workFrac),
      /* THE DUMPS' HEAT (#874 b): the dump flow the relief layer passed LAST step (it steps
       * after this, on this step's P_cond — one step old, the house convention), at the
       * steam's own enthalpy (a throttle is isenthalpic). Without it the dumps were heat-free:
       * 29.57 inHg with the dumps 100 % open in Mode 3, and C-9 could never be lost to them. */
      /* #950 VENT PLUS INSTANT MAKEUP (coordinator proposal 2026-12-16 on the owner's words — see
       * reliefMakeup below): the safeties' and the ADV's steam is NOT condenser load on either
       * plant. On the simplified plant its enthalpy leaves with the vented steam, which is what
       * caps the pressure; only its mass comes back, cold, to the hotwell. (Retired: the closed
       * secondary's relief-to-condenser rule, last_relief_cond_kgs.) */
      dump_kgs: (eng.cd.last_dump_kgs || 0),
      dump_h_kJkg: W.h_g(eng.sg.P),
      /* CW pumps are NONVITAL loads (#507 wave 4) — the selector stays where the operator
       * put it; the bus takes the power (the #200 split, delivered vs demanded) */
      cw_pumps_running: eng.cwPumps && offsiteOk,
      /* #950: the simplified plant's condenser is sized for its 100 % dump — UNVERIFIED, it follows
       * from the owner's 100 % dump ruling (see SIMPLE_COND_SCALE). Absent, the sourced condenser. */
      capacity_scale: eng.simplified === true ? SIMPLE_COND_SCALE : undefined,
      air_leak: eng.airLeak || 0   /* #530; a pre-#530 save carries no field */
    });
    eng._cdAvail = cr.available;
    eng._lastCr = cr;   /* the condenser result, for a gate asserting the dump heat's EFFECT (the _lastSr shelf, #874) */
    /* TURBINE TRIP ON CONDENSER LOSS (#510 M-6) [sourced, Ginna UFSAR ch.10 §10.1.3.1 —
     * the turbine trips on "Loss of both circulating water pumps" and "Low condenser
     * vacuum"]. Level, not edge, the same shape as the sourced main-feed trip below.
     * The reactor does not follow (#933). Availability IS
     * the vacuum at this fidelity: pwr2_condenser computes it from the saturation state,
     * and before this wire a plant at zero vacuum made 100.0000 MWe while the board lit
     * COND VAC TRIP. */
    /* #874: the wire used to be '!cr.available' — the C-9 state — so the turbine tripped at the
     * 7.6 in Hg C-9 removal point, a dump interlock, not a turbine trip. Now the two SOURCED
     * trips, each on its own condition (pwr2_condenser reports both): the solenoid on loss of
     * ALL circulating water, and the mechanical diaphragm at 20 in Hg of TRUE vacuum. On a
     * slow loss the order is therefore COND VAC LO, C-9 lost (dumps blocked), then the trip. */
    if ((cr.cw_lost || cr.low_vacuum_trip) && !eng.tb.tripped) eng.tb.tripped = true;
    /* HR1: the dump AND the ADV's automatic demand read this gauge; the safeties are springs on true. */
    var pSteamInd = eng.ins.reading.steam_pressure !== undefined ? eng.ins.reading.steam_pressure : eng.sg.P;
    var dcr = DC.stepDumpCtl(eng.dc, dt, Object.assign({
      /* HR1 (2026-08-20): the dump controller's Tavg and steam pressure are INSTRUMENT
       * channels (one step old); the state signals stay direct. */
      tavg_c: eng.ins.reading.tavg !== undefined ? eng.ins.reading.tavg : tavg,
      loop_tavg_c: [eng.ins.reading.thot, eng.ins.reading.tcold, eng.ins.reading.tavg].sort(function (a, b) { return a - b; })[1],
      /* ^ P-12 (#893): the middle of three gauges, so no one failed gauge can block the dump or unblock it */
      load_frac: eng.tb.tripped ? 0 : eng.tb.load_target_mwe / MWE_RATED,
      turbine_tripped: eng.tb.tripped,
      condenser_available: cr.available,
      steam_pressure_mpa: pSteamInd
    }, eng.dcDrivers));
    var rr = RL.stepRelief(eng.rl, eng.sg.P, dt, {
      rated_steam_kgs: eng.rated_steam,
      dump_demand: dcr.dump_demand,
      condenser_available: cr.available,
      adv_demand: eng.advDemand,
      adv_press_mpa: pSteamInd,
      adv_block: eng.advBlock,
      /* THE DUMPS' DOWNSTREAM PRESSURE (#633). Every relief capacity is quoted at a stated
       * upstream pressure and pwr2_relief now normalises to it, which makes the pressure the
       * path discharges INTO a real driver. The dumps discharge to the condenser and
       * pwr2_condenser has already published its saturation pressure this step; the ADV and
       * the MSSVs vent to atmosphere and take the layer's own default. Absent, the dumps
       * would discharge to atmosphere — the layer's declared default, which understates them
       * at low steam pressure and can never overstate them. */
      P_cond_mpa: cr.P_cond_mpa,
      /* the dumps are DOWNSTREAM of the MSIV (#511 — B 3.7.2); safeties/ADV are upstream */
      msiv_frac: eng.msiv.pos,
      /* #950: the simplified profile's dumps pass 100 % of rated steam flow (owner 2026-12-16) */
      dump_capacity_frac: eng.simplified === true ? 1.0 : undefined
    });
    eng.cd.last_dump_kgs = rr.dump_kgs;   /* the condenser reads it next step (#874 b) — rides the save in cd */
    /* #950 VENT PLUS INSTANT MAKEUP, SECONDARY (coordinator proposal 2026-12-16 on the owner's
     * words, RULINGS.md — NOT an owner ruling: "Or we could cap the pressure without losing
     * inventory?  This would be like having a fast makeup source while relieving pressure."; "We
     * could think of the simplified plant as the 'arcade' version."). On the simplified plant the
     * code safeties and the ADV VENT exactly as on the shipped plant — the steam leaves the SG
     * with its enthalpy, which is what caps the pressure — and the SAME mass comes back in the
     * same step as condensate-temperature water into the hotwell (the hotwell carries no
     * temperature: feed leaves it at the fixed G.SG.h_feed, so "condensate temperature" is that
     * plant-wide convention). Unconditional — it does not need the condenser, so a lost condenser
     * no longer drains the loop either. DECLARED: an arcade simplification, no real plant has it.
     * Shipped plant: 0, its relief leaves the loop. Replaces the closed secondary's
     * relief-to-condenser-while-available rule (reliefCond / cd.last_relief_cond_kgs, retired
     * 2026-12-16; an earlier simplified save may still carry that cd field, read by nothing). */
    var reliefMakeup = eng.simplified === true ? rr.safety_kgs + rr.adv_kgs : 0;
    /* THE STEAM LINE BREAK (2026-12-14) — demand this step, from last step's SG pressure, the
     * same one-step convention the relief paths use. Location (ii) sits downstream of the MSIV,
     * so its flow rides the valve's travel exactly like the turbine's and the dumps'. */
    var slbDemand = steamBreakKgs(eng);
    var out = steam + rr.total_kgs + slbDemand;
    /* THE FEED TRAIN (2026-08-21) — feed ≡ steam is RETIRED. Main feed is the module's
     * delivered fraction of rated; the three-element controller reads the INDICATED
     * channels (HR1, the §55 split — one step old, the house convention), and the SG's
     * mass ledger is finally driven by a real imbalance. The A/B row this wins back is
     * R6 (PWR2_VALIDATION.md §60). */
    var rdF = eng.ins.reading;
    var fwr = FWM.stepFeedwater(eng.fw, dt, {
      sg_level_pct: rdF.sg_level,
      /* element 2 reads TOTAL steam leaving the SG (sg_steam_flow ← steam_out_total:
       * turbine + dumps + relief), NOT the turbine channel — post-trip the dumps carry
       * the steam and `steam_flow` reads ~0, so the three-element controller saw zero
       * demand and delivered nothing for ~3 min while level walked down (#509 item 5;
       * the exact defect pwr1's feed channel fixed for itself — see the SOURCE comment
       * in pwr_instruments.js and pwr_control's feed_sg input) */
      /* THE CHANNEL EXISTS SINCE #540 (2026-08-27) and this line finally takes its first
       * branch. For six days it did not: `pwr2_instruments.js` had no `sg_steam_flow`, so
       * the ternary took the `steam_flow` fallback on every step — the turbine-only channel
       * the comment above says not to read — and #509 item 5 was recorded fixed while the
       * pre-fix symptom stood. The FALLBACKS STAY: a Layer-5 fixture with no instrument
       * layer is a harness, not a plant, and `out / eng.rated_steam` is the same quantity
       * unlagged. Do not "simplify" them away; do not let this become an undefined read
       * again — run_pwr2_instruments now asserts the channel by id. */
      steam_flow_frac: rdF.sg_steam_flow !== undefined ? rdF.sg_steam_flow
                       : (rdF.steam_flow !== undefined ? rdF.steam_flow : out / eng.rated_steam),
      fw_flow_frac: rdF.fw_flow !== undefined ? rdF.fw_flow : eng.fw.feed_frac,
      si_active: eng.pt.si,
      /* main feed pumps are NONVITAL loads (#507 wave 4) — capacity dies with the grid,
       * the pump selectors stay where the operator left them */
      power_ok: offsiteOk,
      /* THE HOTWELL (#950): the feed pumps' suction, off the inventory one step old */
      suction_frac: CD.hotwellSuctionFrac(CD.hotwellKg(eng.cd))
    });
    /* ... and never more than is there: delivery capped at the inventory this step (binds only
     * at an empty hotwell, where the pump lag would otherwise overdraw the last kilograms). */
    var feedKgs = fwr.feed_frac * eng.rated_steam;
    if (dt > 0 && feedKgs * dt > eng.cd.hotwell_kg) {
      feedKgs = eng.cd.hotwell_kg / dt;
      eng.fw.feed_frac = fwr.feed_frac = feedKgs / eng.rated_steam;
    }
    /* [sourced ch10]: "If both main feedwater pumps fail, the turbine will be tripped" —
     * level, not edge, same as the reactor-trip→turbine wiring. The source's own ">50% of full
     * power" reactor trip is removed (owner, #933): the reactor runs on to a limit of its own.
     *
     * THE LOSS ONLY MATTERS WHERE MAIN FEED IS THE HEAT SINK (#605) [DECLARED SIMPLIFICATION,
     * UNVERIFIED — no source in any lane's corpus gives the mode conditions on this plant's
     * loss-of-main-feed chain: `node tools/find_source.js "loss of main feed.*MODE|MDAFW.*MODE 4"`
     * returns 0 hits across 39 documents in 3 lanes, 2026-09-02]. `main_feed_lost` itself
     * reads CAPACITY, selector included, and that is right: securing both pumps at power loses
     * the heat sink exactly as surely as a pump failure, and no real breaker-position signal can
     * tell intent apart. But the sourced sentence is written about a plant AT POWER, where the
     * steam generator IS the heat sink. In Mode 4 and Mode 5 the RCS is on RHR, main feed is
     * secured as the NORMAL lineup and the generator is not boiling — firing a casualty response
     * there starts aux feed into a generator nobody is using. MEASURED before this arming existed
     * (#605): the cold initial conditions actuated AFAS at t=0 and pulled the settled Mode 4
     * plant down 21 degF/hr. The first attempt made `main_feed_lost` availability-only instead,
     * and `run_pwr2_engine` caught what that cost — securing both pumps at 100 % power stopped
     * tripping the turbine. This is the same distinction made in the right place (HR5: the module
     * reports, the caller decides).
     *
     * `rh.running` is `valve_open && powered` — RHR actually in service, not merely alignable, so
     * a blackout that kills the RHR pumps re-arms the chain. It is read ONE STEP OLD here, the
     * same convention as the CVCS letdown gate below; `createRHR` seeds it so the first step of a
     * cold plant does not read `undefined` as "not on RHR".
     *
     * WHAT IS NOT GATED: lo-lo SG level, safety injection and loss of offsite power all stay
     * armed in every mode. This conditions ONE input — the one whose premise is "the secondary
     * is carrying the heat". */
    var mfLost = fwr.main_feed_lost === true && !eng.rh.running;
    if (mfLost) eng.tb.tripped = true;
    eng._mainFeedLost = mfLost;                        /* the latch permissive reads it (#551) */
    /* THE DEMAND, kept apart from the DELIVERY (#516 item 1, 2026-08-29). `feed_frac` is what
     * the pumps are actually putting into the SG, behind `pump_tau_s`; `demand_frac` is what
     * the valve is calling for. Five board tiles legitimately read the delivered figure, but
     * the SG FEED SETPOINT BOX was reading it too — so each up-arrow click re-anchored the
     * operator's demand onto a value still lagging the previous click. Measured: eight clicks
     * asking +1 gpm each moved the box +0.5 gpm total. A setpoint reads back the SETPOINT. */
    eng._fwDemandFrac = fwr.demand_frac;
    /* the injected trip level-holds like every other seat — an instructor's casualty does not
     * heal because the operator pressed LATCH (#551) */
    if (eng.tbTripFailed) eng.tb.tripped = true;
    /* AFW steps BEFORE the SG so its delivery lands in this step's balance — it is the SG's
     * second, COLD feed stream (stepAFW reads only its own state, so the hoist is free).
     * AFW is additive on top of main feed — the "merge, do not displace" rule the module's
     * own header requires of its caller. */
    /* the MDAFW pump is a VITAL load — it lives through a plain LOOP (diesels) and dies in
     * a blackout; the TDAFW pump is steam-driven and NEVER gated on power (WTSM 5.7.5) — it
     * is gated on the STEAM instead (#877): the generator's true pressure, one step old like
     * the rest of this hoist. A steam-line break hands the turbine the intact line instead
     * (pwr2_afw.js header: one lumped generator stands for two). */
    var awr = AW.stepAFW(eng.aw, dt, { mdafw_power_ok: acAvail, sg_pressure_mpa: eng.sg.P,
                                       steam_line_break: !!eng.slb });
    /* AFW DRAWS ON THE CST FIRST when makeup is on (Ginna ch10 §10.4.10: the CSTs "provide water to
     * the suction of the preferred auxiliary feedwater pumps") — coordinator recommendation pending
     * owner ruling 2026-12-16. What the CST cannot supply comes from service water, which Ginna
     * lists as "Unlimited service water" among the AFW sources (Table 10.1-1). ⚠ DECLARED: the
     * switchover is instant and automatic. The sources split: NUREG-1431 B 3.7.5 (ML12100A228,
     * line 15042) — "A low level in the CST will automatically realign the pump suctions to the
     * Essential Service Water (ESW) System"; Ginna's TS Bases (ML20339A221, Rev 101 line 10912) —
     * operators decide "when to manually replenish the CST or align the safety related source of
     * water (service water)". This plant takes the automatic form (MEASURED why it matters: on
     * run_start_tmi2's 10-hour late recovery the CST empties at 346 min, and an AFW that lost
     * suction there stalled the cooldown at 376 degF Tcold). Off, AFW keeps its unlimited source. */
    var afwCst = 0;
    /* #950 closed secondary (coordinator proposal 2026-12-16): no makeup on the simplified plant;
     * an earlier simplified save may carry it on */
    if (eng.simplified === true) eng.cd.makeup_enabled = false;
    if (CD.makeupOn(eng.cd) && awr.total_kgs > 0 && dt > 0) afwCst = Math.min(awr.total_kgs, CD.cstKg(eng.cd) / dt);
    /* ---- WHAT THE PRIMARY SIDE OF THE BUNDLE IS DOING (#588) --------------------------------
     * The steam generator's tube-side film scales with flow AND phase, exactly as
     * `pwr2_fuel.filmCoefficient` and `pwr2_core`'s `WALL_FILM` do — Ginna UFSAR ch15
     * (ML20339A101) §15.3.2.1 names it in this component: *"the reduced RCS flow results in a
     * decreased tube-side film coefficient"*. Only this layer can supply either half: Layer 5's
     * generator has no loop and no node.
     *
     * THE FLOW FRACTION comes from Layer 3's own helper, never from a retyped `|mdot|/1630` —
     * the rated flow has ONE owner and a second copy here is the PROTECTION_DT trap.
     *
     * THE VOID FRACTION IS THE `sg_primary` NODE'S OWN, and it is `voidFraction`, NOT `quality`:
     * a film coefficient blends on the fraction of the tube wall the vapour is against, which is
     * a VOLUME fraction. Measured at the #588 endgame those differ by 0.645 against 0.998 —
     * `pwr2_fuel.filmCoefficient` shipped taking quality and #490 recorded it as a defect. */
    var sgpN = null;
    for (var iSG = 0; iSG < sys.nodes.length; iSG++) {
      if (sys.nodes[iSG].id === 'sg_primary') { sgpN = sys.nodes[iSG]; break; }
    }
    var sr = G.stepSG(eng.sg, tavg, dt, { feed: feedKgs, steam: out,
                                          flowFrac: LP.flowFrac(sys),
                                          voidFrac: sgpN ? W.voidFraction(sgpN.h, sys.P) : 0,
                                          afw_kgs: awr.total_kgs, afw_h: awr.h_kJkg,
                                          /* the SGTR stream, one step old (#507 wave 5):
                                           * stepBreak runs AFTER stepSG, so the discharge
                                           * lands next cycle — a 0.02 s transport lag, the
                                           * house instrument-lag convention, ~1 kg standing
                                           * inventory at full-rupture flow. DECLARED. */
                                          tube_leak_kgs: eng._sgtrKgs || 0,
                                          tube_leak_h: eng._sgtrH || 0,
                                          /* the hydrogen blanket (see H2 below), one step old */
                                          blanket_frac: h2Blanket(eng) });
    /* A starving SG delivers less than the demand (#510 H-1): the turbine gets its prorated
     * share of what the vessel actually exported. The relief/dump share is NOT re-prorated
     * (their modules already stepped on demand this cycle) — a starving SG rides a tripped
     * turbine within seconds, so the one-step overstatement is report-side only, DECLARED.
     * The condenser duty at the stepCondenser call keeps the demand figure for the same
     * reason. */
    eng._lastSr = sr;   /* the generator's result, for a gate asserting the blanket's EFFECT (the _lastCtr shelf) */
    var steamShare = out > 0 ? sr.steam_delivered_kgs * (steam / out) : 0;
    /* THE HOTWELL'S LEDGER (#950). What the generator delivered splits by demand share: the
     * turbine's and the dumps' end in the condenser; the code safeties', the ADV's and the
     * break's leave the loop. (With nothing demanded, a solid generator's overflow has no
     * named path and is counted vented — the same mass the steam ledger already loses.)
     * THE SIMPLIFIED PLANT (#950, coordinator proposal 2026-12-16 on the owner's words — not an
     * owner ruling): the safeties' and the ADV's share returns to the hotwell as instant makeup
     * (reliefMakeup above), and makeup/reject is off — the loop's mass never changes. The steam
     * line break still leaves: it is a failure, and the simplified plant has none. */
    var toCond = steam + rr.dump_kgs + reliefMakeup;
    var condKgs = out > 0 ? sr.steam_delivered_kgs * (toCond / out) : 0;
    var hwr = CD.stepHotwell(eng.cd, dt, { condensate_kgs: condKgs, feed_kgs: feedKgs,
                                           rated_kgs: eng.rated_steam, afw_kgs: afwCst });
    cr.hotwell_kg = hwr.hotwell_kg;
    cr.hotwell_level_pct = hwr.level_pct;
    cr.hotwell_suction_frac = hwr.suction_frac;
    cr.cst_kg = hwr.cst_kg;
    cr.cst_level_pct = hwr.cst_level_pct;
    eng._lastHw = { condensate_kgs: condKgs, feed_kgs: feedKgs,
                    vented_kgs: sr.steam_delivered_kgs - condKgs,
                    afw_kgs: awr.total_kgs || 0, tube_leak_kgs: eng._sgtrKgs || 0,
                    makeup_kgs: hwr.makeup_kgs, reject_kgs: hwr.reject_kgs, afw_cst_kgs: hwr.afw_cst_kgs };
    /* the break's share of what the generator actually exported — what reaches containment
     * (location i) and what the steam-flow venturi sees */
    eng._slbKgs = out > 0 ? sr.steam_delivered_kgs * (slbDemand / out) : 0;
    var tr = TB.stepTurbine(eng.tb, dt, { steam_kgs: steamShare, P_mpa: sr.P_sec,
                                          h_feed: G.SG.h_feed, work_frac: workFrac,
                                          h_steam: sr.carryover_frac > 0 ? sr.steam_out_h : undefined,   /* wet steam (W1) */
                                          valve_frac: gov.valve_frac, valve_limited: gov.limited });

    /* charging and the SI pumps are VITAL loads — diesel-carried through a LOOP, dead in a
     * blackout (WTSM 5.7.5's "all decay heat removal systems ... also fail"); the avail
     * fractions inside each module stay FAILURE seats, a different question than power */
    /* rhr_letdown_ok (#510 H-2): the RHR-to-CVCS cross-connect — low-pressure letdown is
     * available while the RHR pumps take suction (valve open AND powered since #510 H-5 —
     * rh.running, one step old: stepRHR and its autoclose run below), the house lag
     * convention. si_kgs/si_ppm (#510 M-1): safety injection is RWST water and the RWST is
     * BORATED — the flow is last step's (the ECCS steps after the CVCS), the house lag
     * convention again. */
    var cvr = CV.stepCVCS(eng.cv, sys, dt, { ac_available: acAvail, pump_running: eng._chargingPumpOn !== false, rhr_letdown_ok: eng.rh.running === true, si_kgs: eng._eccsKgs, si_ppm: EC.ECCS.rwst_boron_ppm,
      /* ARCADE DRIVE (#950): the simplified profile's makeup boron moves x10; absent, the sourced path stands */
      boron_speed: eng.simplified === true ? SIMPLE_BORON_SPEED : undefined });
    var ecr = EC.stepECCS(eng.ec, sys, dt, { ac_available: acAvail });
    eng._eccsKgs = ecr.total_kgs || 0;
    /* COLD WATER INJECTION (owner request, 2026-12-09; shell inject_failure `cold_water_injection`).
     * An instructor-set stream at the charging connection, ON TOP of normal charging: letdown is
     * untouched, so it is pure inventory addition and the pressurizer level controller is the
     * plant's own answer to it. It rides the charging pumps, so it stops with them: pumps
     * stopped or charging isolated (the board's own levers — "isolating this source can
     * terminate inadvertent dilution", Ginna UFSAR §15.4.4.1), no AC (a vital load, the rule
     * above), and no flow into a held plant (#585 — mass into a frozen fluid state would be
     * destroyed). Boron joins the one ledger now; the reactor reads it next
     * step, the house one-step lag. The source joins the plant's list below. */
    var cwS = CV.coldWaterStream(eng.cwi, sys.P);
    if (!acAvail || sys.beyond_model === true) cwS.kgs = 0;
    if (eng._chargingPumpOn === false || eng.cv.isolated) cwS.kgs = 0;
    CV.mixBoronStream(eng.cv, sys.M_total, cwS.kgs, cwS.ppm, dt);
    eng._cwiKgs = cwS.kgs;
    if (eng.cwi) eng.cwi.injected_kg = (eng.cwi.injected_kg || 0) + cwS.kgs * dt;
    /* THE STEPPED LETDOWN FLOW, for the board (#624 item 14). `letdownOpen x normal` is NOT
     * this number on either side of the split: on a cold plant the cross-connect carries the
     * full magnitude through a SHUT orifice lineup, and under the 17 % isolate the lineup still
     * reads open while nothing flows. The shell's `letdown_flow_normalized` reads this. */
    eng._letdownKgs = cvr.letdown_kgs;

    /* THE SGTR IS A BREAK WHOSE DESTINATION IS THE SG (#507 wave 5) — inferred from the
     * node: a break AT sg_primary is a ruptured tube, and a tube discharges into the
     * SECONDARY, not containment (Ginna UFSAR ch15 §15.6.3 — the containment-bypass fact
     * is the accident's diagnosis lesson). Its backpressure is the SG's own steam pressure
     * (same step — stepSG ran above), so the sourced EOP falls out of the ΔP: "reduce
     * reactor coolant system pressure to equilibrate with the ruptured steam generator
     * secondary side pressure to minimize the coolant discharge" (§15.6.3). Every other
     * break discharges against LIVE containment pressure (#543) — LAST step's, since
     * containment steps below this (one-step lag, the house convention; the retired engine's
     * pwr_primary.js carried the same coupling the same way). Undefined on the first step
     * (and on an old save) falls to the sourced 0 psig initial default in pwr2_break (1.0 psig before 2026-12-15).
     * Without this a large break kept discharging against a frozen 1.0 psig after containment
     * passed RCS pressure: measured, 12,857 kg moved UP a 19.6 psi adverse gradient and total
     * discharge ran 15 % high at 1800 s. */
    var toSG = !!(eng.brk && eng.brk.node === 'sg_primary');
    var br = eng.brk ? BK.stepBreak(eng.brk, sys, dt, breakDrivers(eng, toSG, sr.P_sec)) : null;
    eng._sgtrKgs = toSG && br ? br.mdot_kgs : 0;
    eng._sgtrH = toSG && br && br.mdot_kgs > 0 ? br.source.h : 0;
    /* THE BACKPRESSURE THE BREAK ACTUALLY USED, recovered from its own reported dP (#574). It
     * is a DIAGNOSTIC, on the same `eng._*` shelf as the carriers above, and it exists because
     * the wiring one line up was UNOBSERVABLE from outside: the mutation that freezes the
     * backpressure at its default was caught for weeks only incidentally, by trajectory checks
     * that happened to diverge, and went BLIND the moment #574's metal walls moved the ride.
     * A wire nobody can see reads as a working feature — which is the whole subject of #574. */
    eng._brkBackP = br ? sys.P - br.dP_mpa : undefined;
    /* AND THE RCS PRESSURE THE BREAK SAW, at the same instant, for the same reason (#588).
     * `_brkBackP` made the backpressure observable; the OTHER half of that comparison was
     * still only readable from `true_state`, which publishes the END-OF-STEP pressure. Those
     * are not the same number, and on a near-empty RCS they are not close: measured on the
     * 20 cm2 cold-leg ride at t = 514.18 s, the break computed its flow at 220.87 psia
     * (1.5228 MPa) and the step ENDED at 45.53 psia (0.3139 MPa) -- a 175 psi intra-step
     * excursion, larger than the 150 psi gradient the flow was driven by. A gate comparing
     * the end-of-step pressure against a mid-step flow therefore reads `adverse` on a step
     * that discharged downhill by 150 psi. This is the honest instant for that comparison.
     * A DIAGNOSTIC on the same `eng._*` shelf; nothing in the plant reads it. */
    eng._brkP = br ? sys.P : undefined;

    var rrx = R.stepReactor(eng.rx, sys, dt,
      { boron_ppm: cvr.boron_ppm, rodGroups: eng.rodBank, Q_ox_kW: eng._Qox });
    var dr = DG.stepDamage(eng.dm, dt, { cladTemp_c: rrx.T_clad_c, fuelTemp_c: rrx.T_fuel_c,
      uncovered: rrx.core_uncovered, debris_kJ: eng.rx.fuel.debris_kJ });
    eng._Qox = dr.Q_ox_kW;

    /* THE RHR, BEFORE THE PLANT STEP AND WIRED IN (#507 wave 2). It used to run after
     * stepPlant with its `heats` map consumed only by true_state — an aligned system would
     * have removed exactly zero heat, the Q4 orphan the #458 ruling names. The 585 psig
     * autoclose is enforced here (valve hardware, not a command); duty is 0 at power by the
     * permissive holding the valve shut, so this reorder is a no-op on an at-power plant —
     * asserted by gate, not assumed. Decay heat is passed REPORT-ONLY (the module's own
     * double-count guard). */
    /* the autoclosure interlock reads the INSTRUMENT too (#510 M-2 — it is a pressure-channel
     * function, same as the open permissive; absent means truth) */
    if (eng.rh.valve_open &&
        (eng.ins.reading.primary_pressure !== undefined
         ? eng.ins.reading.primary_pressure : sys.P) * 145.038 - 14.7
        >= RD.rhr.RHR.permissive_close_psig) eng.rh.valve_open = false;
    var rhrR = RH.stepRHR(eng.rh, sys, dt,
      { decayHeat_kW: rrx.decay_pct !== undefined ? rrx.decay_pct / 100 * RATED_KW : undefined,
        /* the RHR pumps are VITAL loads (#510 H-5) — diesel-carried through a LOOP, dead in
         * a blackout, same wire as charging/SI */
        ac_available: acAvail });
    /* RHR forced circulation (#510 H-2, see the constant's note): the pumps circulate the
     * coolant whenever they take suction — a floor on loop flow, so a Mode 4 plant with the
     * RCPs secured still mixes its legs instead of chilling a stagnant node on the CVCS
     * return. Inactive whenever the RCPs (or natural circulation) already flow more, and
     * NOT while SI runs — shutdown cooling and low-head injection are the SAME pumps (the
     * #458 ruling), so with SI actuated they are injecting, not circulating the loop — and
     * NOT unpowered (#510 H-5: rh.running carries the vital-bus gate). */
    var loopHeld = eng.rh.running && !eng.pt.si && sys.mdot_loop < RD.rhr.RHR.circulation_kgs;
    if (loopHeld) {
      sys.mdot_loop = RD.rhr.RHR.circulation_kgs;
    }

    var srcs = (cvr.sources || []).slice();
    /* THE SPRAY'S SHARE OF THE CHARGING WATER (#973), counted once. The pressurizer took
     * `_pzAuxKgs` of it into its own regions last step (the relief lag, mirrored): it leaves the
     * cold-leg stream here, and joins the plant's total mass at the hot leg's own enthalpy, which
     * moves mass and no heat, because the vessel already holds the heat. */
    if (eng._pzAuxKgs > 0 && srcs.length) {
      srcs[0] = { node: srcs[0].node, mdot: srcs[0].mdot - eng._pzAuxKgs, h: srcs[0].h };
      srcs.push({ node: 'hot_leg', mdot: eng._pzAuxKgs, h: PZ.nodeH(sys, 'hot_leg'), tag: 'aux_spray' });
    }
    if (ecr.sources) srcs = srcs.concat(ecr.sources);
    if (cwS.kgs > 0) srcs.push({ node: 'cold_leg', mdot: cwS.kgs, h: cwS.h, tag: 'cold_water_injection' });
    if (br) srcs.push(br.source);
    if (eng._pzRelief > 0) {
      /* THE LOOP-SIDE SINK IS AT THE HOT LEG'S OWN ENTHALPY, NOT THE DISCHARGE'S (#563 item
       * 5). The pressurizer has ALREADY debited the discharged mass at its own enthalpy from
       * its regions, and the vessel refills from the loop — so the loop loses mass at the hot
       * leg's h (a source at the node's own h moves dM and zero dH, which is exactly "the
       * vessel refills from the loop") while `_pzReliefH` rides the CONTAINMENT inflow below,
       * the single correct debit. Booking this sink at `_pzReliefH` removed the discharge
       * enthalpy TWICE: measured, a stuck-open PORV at hot standby destroyed 2,782.6 MJ that
       * no mass carried out (control residual 0.3 MJ) and cooled 11.0 degF / 72 psi more in
       * 10 min than conservation allows. */
      for (var iHL = 0; iHL < sys.nodes.length; iHL++) {
        if (sys.nodes[iHL].id === 'hot_leg') {
          srcs.push({ node: 'hot_leg', mdot: -eng._pzRelief, h: sys.nodes[iHL].h });
          break;
        }
      }
      /* #950 PRIMARY RELIEF MAKEUP — rides the PRIMARY AUTO-FILL switch on the simplified plant
       * (coordinator proposal 2026-12-16 on the owner's words, RULINGS.md). ON (default): the
       * PORV and code-safety discharge leaves with its enthalpy (the pressurizer's own debit, above)
       * and the SAME mass returns in the same step at the existing charging connection (the cold
       * leg) at the charging stream's own enthalpy (pwr2_cvcs's h_in); the PRT is bypassed (mPz
       * below). It does not ride the charging pumps: an arcade source, DECLARED, no real plant has
       * it. Boron: the loop's own concentration, so the one ledger needs no entry. OFF: no source,
       * the relief fills the PRT and leaves the RCS exactly as on the full PWR. */
      if (eng.simplified === true && eng.primary_auto_fill !== false) {
        var chgIn = (cvr.sources || [])[0];
        srcs.push({ node: 'cold_leg', mdot: eng._pzRelief, h: chgIn ? chgIn.h : W.h_l(60, sys.P), tag: 'relief_makeup' });
      }
    }
    var heats = rrx.heats;
    if (rhrR.duty_kW > 0) {
      heats = Object.assign({}, rrx.heats);
      Object.keys(rhrR.heats).forEach(function (n) { heats[n] = (heats[n] || 0) + rhrR.heats[n]; });
    }
    /* the pressurizer's outsurge enthalpy difference lands on the hot leg (one step old, the
     * house lag convention) — energy conservation across the surge line (#510 batch 1) */
    /* SIGNED: water that leaves the vessel colder than the hot leg cools it. Passing only the warm
     * half made energy: MEASURED 51 to 135 MJ on loss-of-coolant rides as the vessel emptied. */
    if (eng._pzSurgeHeat) {
      if (heats === rrx.heats) heats = Object.assign({}, rrx.heats);
      heats.hot_leg = (heats.hot_leg || 0) + eng._pzSurgeHeat;
    }
    /* the spray's condensing duty, same line, same lag (#857): the spray water carried it out
     * through the surge line. Until this the vessel paid it and nothing received it. */
    if (eng._pzSprayHeat > 0) {
      if (heats === rrx.heats) heats = Object.assign({}, rrx.heats);
      heats.hot_leg = (heats.hot_leg || 0) + eng._pzSprayHeat;
    }
    /* ---- THE DECLARED HEAT EXCHANGES (#588) ---------------------------------------------------
     * Layer 2 bounds a relaxation at the temperature it relaxes TOWARD, and only the component
     * that computed the duty knows what that temperature is. Two duties in this engine are
     * relaxations and both are declared:
     *
     *   the STEAM GENERATOR   `U*wet*area*(Tavg - T_sec)`, toward the secondary's saturation
     *                         temperature — passed as `sgTarget_c` beside the duty it belongs to.
     *   RESIDUAL HEAT REMOVAL `UA*(T_hot - ccw)`, toward the component cooling water. Its `heats`
     *                         map is already spread across the ring by volume fraction, so each
     *                         share is declared at ITS OWN node — one exchange per node, not one
     *                         for the train, because the limiter is a PER-NODE bound and a lumped
     *                         declaration would bound nothing.
     *
     * NOT DECLARED, deliberately: core power (generation, no body to relax toward), pump work
     * (the same), the pressurizer surge enthalpy (a transport term, already bounded by the
     * advective half at its own node) and the break/ECCS/CVCS streams (mass sources — the
     * advective half already carries them through `qIn`). */
    var exch = [];
    if (rhrR.duty_kW > 0 && rhrR.G_kW_per_K > 0 && rhrR.T_sink_c !== undefined) {
      /* the duty is spread by volume fraction, so the CONDUCTANCE is spread by the same
       * fraction — recovered from the shares themselves (`heats[n] / -duty`) rather than by
       * re-deriving the split, so the two cannot come apart if `shareOut` ever changes. */
      Object.keys(rhrR.heats).forEach(function (n) {
        var f = -rhrR.heats[n] / rhrR.duty_kW;
        exch.push({ node: n, kW: rhrR.heats[n], T_c: rhrR.T_sink_c,
                    G_kW_per_K: rhrR.G_kW_per_K * f });
      });
    }
    h2Room(eng);
    var pr = S.stepPlant(sys, dt, { heats: heats, sgDuty: sr.duty_kW, sources: srcs,
                                    sgTarget_c: sr.T_sec, sgG_kW_per_K: sr.UA_kW_per_K,
                                    exchanges: exch,
                                    /* only while the hold above makes the flow: a loop that carries more circulates by itself */
                                    cooldownHeats: loopHeld && rhrR.duty_kW > 0 ? rhrR.heats : undefined });
    /* #625 — the loop's Courant report (courantLimit_s / subSteps / held) had no reader above
     * Layer 3; the shell publishes it through getStepReport() so the service's WARP tier can
     * refuse a step the ring would have to lean on its sub-step ceiling to survive. */
    eng._lastPlant = pr;
    if (pr.sgRefused_kJ) G.unbook(eng.sg, pr.sgRefused_kJ);     /* heat the loop did not give up is not in the generator */

    /* #585 — the break's ledger books only what the plant ACCEPTED. A mid-step latch integrates
     * part of the step before refusing the rest (Courant sub-stepping), and `dt_accepted` is the
     * plant's own report of that time; the ledger and containment's intake below both book
     * exactly it — 0 on a refused step, dt on a healthy one, the adopted fraction at the latch. */
    var dtAcc = pr.dt_accepted === undefined ? (pr.held === true ? 0 : dt) : pr.dt_accepted;
    if (br && dtAcc > 0) BK.book(eng.brk, br, dtAcc / dt);

    var pzr = PZ.stepPressurizer(eng.pz, sys, dt, Object.assign({
      /* HR1 (2026-08-20): the heater/spray/PORV ladder, the level PI and the 17 % low-level
       * cut read the INSTRUMENTS (one step old); the code safeties inside the module read
       * true P regardless — the module's own split note has the why. The level PROGRAM's
       * Tavg is the instrument channel too, same reason. */
      tavg_c: eng.ins.reading.tavg !== undefined ? eng.ins.reading.tavg : tavg,
      indicated_pressure_mpa: eng.ins.reading.primary_pressure,
      indicated_level_pct: eng.ins.reading.pzr_level,
      /* LTOP's arming channel (#854): the cold-leg RTD, the lowest-reading leg NUREG-1431
       * B 3.4.12 auctioneers to; undefined on the pre-reading first step (falls to tavg_c) */
      indicated_tcold_c: eng.ins.reading.tcold,
      indicated_thot_c: eng.ins.reading.thot,     /* LTOP's 2-of-2 arming partner */
      si_active: eng.pt.si,
      /* the heater banks are VITAL loads with their own NUREG-0737 shed — the module has
       * consumed ac_available since it was built; the facade finally supplies it (#507
       * wave 4: it was documented, read, and never passed — a wire that was dark).
       * offsite_ok arms the module's shed LATCH on a plain LOOP. */
      ac_available: acAvail,
      offsite_ok: offsiteOk,
      /* the charging stream, which feeds the spray when the coolant pump cannot (#973) */
      charging_kgs: sys.beyond_model === true ? 0 : cvr.charging_kgs,
      charging_h: cvr.sources[0].h,
      vessel_air_c: eng.ctm ? eng.ctm.T_c : undefined      /* what the insulation loses heat to (#855) */
    }, eng.pzDrivers));
    eng._pzRelief = pzr.relief_kgs;
    eng._pzReliefH = pzr.relief_h;
    eng._pzSurgeHeat = pzr.surge_heat_kW || 0;
    eng._pzSprayHeat = pzr.spray_heat_to_loop_kW || 0;
    eng._pzAuxKgs = pzr.aux_spray_kgs || 0;
    /* the level controller drives charging unless the operator took it */
    /* #950: the simplified plant's PRIMARY AUTO-FILL OFF holds the level controller off whatever
     * else asks for AUTO (always true on the full PWR) */
    if ((eng.cv.chargingDemand === null || eng._plcsAuto !== false) && !(eng.simplified === true && eng.primary_auto_fill === false)) {
      eng.cv.chargingDemand = pzr.charging_demand;
    }
    /* THE 17 % CUT ISOLATES; IT DOES NOT RE-LINE THE PLANT (#624 item 14, owner-ruled
     * 2026-09-04). This line used to read `eng.cv.letdownOpen = 0` — the protective action
     * written into the operator's own selection, which then never healed and destroyed what the
     * player had picked. SET ONLY, never cleared here: restoration is an operator act, and the
     * `letdown` command below is where it happens.
     *   [sourced] WTSM §4.1.3.1 (ML11223A214): "The letdown orifice isolation valves
     *   automatically close on low pressurizer level." — nothing in the chapter re-opens them.
     *   `Manuals/06_ALARM_RESPONSE.md` PWR-A13a already documents exactly this: "there is no
     *   automatic restoration — letdown stays shut until you re-open an orifice by hand."
     * The retired kernel's row (layers/control/pwr_control.js) was designed the same way. */
    if (pzr.letdown_isolated) eng.cv.letdownIsolated = true;
    /* THE SIMPLIFIED PLANT RE-LINES LETDOWN ITSELF (2026-12-17, independent review W2). Its board has no letdown control,
     * so the operator act above has no button: once isolated, the pressurizer filled solid with no way back (MEASURED,
     * hot_full_power, scram, feed left at 100 %: isolated at 205 s / 17.2 %, 100 % level by 1.5 h, PORV cycling). Here the
     * re-line is taken as soon as the low-level cut has cleared (above 20 %), exactly when the `letdown` command would be
     * accepted. DECLARED DEPARTURE (DESIGN_CRITERIA Q4, orphan state): a real plant waits for the operator. */
    if (eng.simplified === true && eng.cv.letdownIsolated && eng.pz.lowLevelCut !== true) eng.cv.letdownIsolated = false;

    /* HR1: THE RPS READS THE INSTRUMENTS, NOT THE PLANT. Every analog driver below comes
     * from ins.reading — one step old (the instruments step at the END of each step, on that
     * step's true_state), which is the house lag convention. The one exception is the very
     * FIRST step, before any reading exists: truth fills in for 0.02 s so stepProtection's
     * REQUIRED-driver validation does not throw on a plant that has not energized its
     * channels yet. turbine_tripped / manual_trip / steam_dumps_available stay direct — they
     * are state signals (breaker positions, pushbuttons), not analog channels. */
    var rd = eng.ins.reading;
    var ptr = PT.stepProtection(eng.pt, dt, {
      pressure_mpa: rd.primary_pressure !== undefined ? rd.primary_pressure : sys.P,
      power_frac: (rd.power_range !== undefined ? rd.power_range : rrx.power_pct) / 100,
      flow_frac: (rd.loop_flow !== undefined ? rd.loop_flow : 100 * sys.mdot_loop / 1630) / 100,
      steam_pressure_mpa: rd.steam_pressure !== undefined ? rd.steam_pressure : sr.P_sec,
      /* THE VENTURI, NOT THE TURBINE (2026-12-14, hhsf critic MEDIUM-1). The high-high row reads
       * TOTAL steam leaving the generator — turbine + dumps + ADV + safeties + a steam line break
       * (`sg_steam_flow`, src steam_out_total). Ginna UFSAR ch10 §10.3: the steam "exits the steam
       * generator through an integral flow restrictor ... after which it passes through a flow
       * venturi to measure steam flow. It then enters the main steam line where it passes by the
       * main steam safety valves (MSSV) and an atmospheric relief valve (ARV), then through an
       * isolation valve (MSIV)". The turbine channel reads ~0 after a trip, so a break could
       * never reach the row. Fallbacks kept for a harness with no instrument layer. */
      steam_flow_frac: rd.sg_steam_flow !== undefined ? rd.sg_steam_flow
                     : (rd.steam_flow !== undefined ? rd.steam_flow : out / eng.rated_steam),
      /* no truth-fill here on purpose: sg_level_frac is an OPTIONAL driver (the hi_pzr_level
       * precedent), so on the pre-reading first step the lo-lo row reports available:false
       * for 0.02 s instead of borrowing truth */
      sg_level_frac: rd.sg_level !== undefined ? rd.sg_level / 100 : undefined,
      pzr_level_frac: (rd.pzr_level !== undefined ? rd.pzr_level : 100 * pzr.level_frac) / 100,
      manual_trip: eng._manualTrip,
      /* CONTAINMENT PRESSURE (#784) — HR1, off the instrument like every other analog driver
       * above, with truth filling in only on the pre-reading first step. The channel is
       * `containment_pressure` (tau 1.0 s, range [0, 2] MPa), which already holds both sourced
       * setpoints strictly inside. Absolute MPa: the two rows convert their own psig once. */
      containment_pressure_mpa: rd.containment_pressure !== undefined
        ? rd.containment_pressure : eng._ctP,
      /* [sourced ch10] the loss-of-both-feed-pumps MDAFW start's input — a STATE signal
       * (breaker positions), the turbine_tripped convention, not an analog channel */
      /* THE AFW START OFF IT IS A MODE 1 FUNCTION (#808, 2026-09-27). The turbine-trip half
       * above stays armed off RHR; the MDAFW start is armed only AT POWER — the plant_mode
       * ladder's own Mode 1 line (power range above 5 %), read off the instrument (HR1).
       *   [sourced] Ginna TS Bases B 3.3.2, Function 6.f "Auxiliary Feedwater-Trip Of Both
       *   Main Feedwater Pumps" (ML20339A221): "This Function must be OPERABLE in MODE 1 ...
       *   In MODES 2, 3, 4, 5, and 6 the MFW pumps may not be in operation, and thus pump
       *   trip is not indicative of a condition requiring automatic AFW initiation."
       * MEASURED (#808): Hot Standby with both main feed pumps secured and the MDAFW started —
       * the startup lineup, GIN-10 §10.5.3.1.2 — latched AFAS `loss_of_main_feed` inside its
       * first 10 plant-minutes without this gate, and stays clear with it.
       * DECLARED: the source gives the applicability, not the hardware that takes the
       * function out below Mode 1; the power line is that applicability, stated as a gate.
       * A loss of main feed AT power still starts the MDAFW the same step (the reading is
       * one step old, and still reads rated). */
      afw_auto: eng.aw.auto,
      main_feed_lost: mfLost && (rd.power_range !== undefined ? rd.power_range : rrx.power_pct) > 5,
      /* [sourced ch10] the loss-of-offsite-power AFW start's input — the same state-signal
       * class (#507 wave 4; the deferred start pwr2_protection.js recorded is now built) */
      loss_of_offsite: !offsiteOk,
      /* the delta-T pair's inputs: loop delta-T normalized to full-power delta-T, and Tavg.
       * DT0_C is [derived]: the plant's own settled full-power split, 32.71 degC (58.88
       * degF) — the sourced definition of ΔT0 is the INDICATED split at rated, so this
       * fraction must read 1.000 on a healthy rated plant and `run_pwr2_protection` asserts
       * it (#650). Protection converts to the source's units itself. */
      delta_t_frac: rd.thot !== undefined ? (rd.thot - rd.tcold) / DT0_C
                    : (tLeg(sys, 'hot_leg') - tLeg(sys, 'cold_leg')) / DT0_C,
      /* THE TWO LOW NUCLEAR RANGES (2026-09-26) — the SR trip and P-6. OPTIONAL drivers with no
       * truth fill (the sg_level_frac precedent): on the pre-reading first step the SR row is
       * unavailable and P-6 unmet for 0.02 s rather than borrowing truth */
      sr_cps: rd.source_range,
      ir_amps: rd.intermediate_range,
      tavg_c: rd.tavg !== undefined ? rd.tavg : tavg   /* stepInner's own — #514, was a
                                                        * third primaryTavg leg-inverse pair */
    });
    /* THE SIMPLIFIED PWR PROFILE (#950, OWNER 2026-12-16: "No automatic trip, but it should still
     * have alarms"; "entirely manual no safety injections"). Protection above has COMPUTED every
     * function, timer and `tripping` flag — the report's `functions` are left untouched, which is
     * what the board's would-trip signal reads — and this line takes away only the AUTOMATIC
     * actuation, here at the caller's half where every latch is consumed. The manual pushbutton
     * trip survives (and still trips the turbine below). Absent flag: this line is a no-op and the
     * shipped plant is bit-identical. */
    if (eng.simplified === true) suppressAutoActuation(eng.pt, ptr);
    eng.rpsReport = ptr;      /* the full function report, for consumers (the page, the gate) */
    eng._rodStopSig = ptr.rod_stop; eng._runbackSig = ptr.runback;
    /* THE CALLER'S HALF of HR5: the RPS reports, the plant acts. scramBlocked (#507 wave 6)
     * is the ATWS: the latch above STANDS — annunciators, the turbine trip and the record
     * all fire — and only the rod drop is failed, because that is what a failure-to-scram
     * IS. A runaway is also released here: gravity beats a drive. */
    if (ptr.reactor_trip && !eng._lastTrip && !eng.scramBlocked) {
      eng.rodTarget = 0; eng._scramT = 0; eng.runaway = null;
    }
    if (eng._scramT != null) eng.rodHeld = false;   /* falling: every way down (trip, failure cleared, MG sets) starts the ramp */
    /* the shutdown bank drops on the same edge (kept as its OWN line — the line above is a
     * run_pwr2_engine mutation anchor; its text moved WITH the wave-6 gate in one commit) */
    if (ptr.reactor_trip && !eng._lastTrip && !eng.scramBlocked) eng.sdTarget = 0;
    eng._lastTrip = ptr.reactor_trip;
    /* The turbine trips WITH the reactor [sourced] — Ginna UFSAR ch15 (ML20339A101): "The
     * turbine automatically trips following a reactor trip. Zero delay is assumed". Level,
     * not edge: while the trip is latched the operator cannot re-latch the turbine. */
    if (ptr.reactor_trip) eng.tb.tripped = true;
    /* THE HIGH-HIGH LEVEL TURBINE TRIP IS NOT WIRED HERE — it rides the FWI line below, and
     * it did so BEFORE #562. A duplicate consumer stood on this line for one commit
     * (`if (ptr.turbine_trip_hi_level) eng.tb.tripped = true;`) because #562 read
     * pwr2_protection's header — which says the function is "P-14 class: feedwater regulator
     * closure + turbine trip" — and concluded the trip half had no consumer WITHOUT grepping
     * this file for one. It had one: `if (ptr.fwi) { eng.fw.isolated = true; eng.tb.tripped =
     * true; }`, carrying the WTSM 3.2 citation in its own comment. Inherited claims are the
     * risky ones, and a module header is an inherited claim. */
    /* An SI signal starts the pumps only with their switch in AUTO (owner, 2026-12-14). In MAN (the operator's
     * last press was START or STOP) the latch still trips the reactor, isolates feed and starts aux feed. */
    if (ptr.si && eng.ec.auto !== false) { eng.ec.hhsiRunning = true; eng.ec.lhsiRunning = true; }
    /* The AFW starts, same caller's-half law: level-held while the latch stands, so the
     * operator cannot secure an actuated pump until reset_protection clears the latch —
     * after which the per-pump switches work again (the demand itself is never rewritten,
     * which is the demand-heals-itself trap's guard). */
    if (ptr.afas_mdafw) eng.aw.mdafwRunning = true;
    if (ptr.afas_tdafw) eng.aw.tdafwRunning = true;
    /* Hi-hi level feedwater isolation, same caller's-half law [sourced — protection's SGLL
     * block]: close the regulating valve AND trip the turbine ("to protect the turbine
     * against excessive moisture carryover", WTSM 3.2). Level-held while latched. */
    if (ptr.fwi) { eng.fw.isolated = true; eng.tb.tripped = true; }
    /* THE TRIP SETS THE LOAD REFERENCE TO ZERO, once per trip (2026-12-26) [sourced] — Westinghouse's digital
     * electro-hydraulic turbine control, US patent 3,934,128: "If unlatched has just occurred, then the DEH turbine
     * reference given by REFDMD, the demand given by ODMD, and the speed integral controller given by RESSPD are
     * immediately reset to zero." An EDGE, as there. Scope of the source: a vendor's patent ("TURBINE LATCH LOGIC"),
     * its worked example a fossil unit, and it says the design "can also be applied" to nuclear units; no nuclear plant's own
     * document found. DECLARED, not sourced: a number typed while the turbine is tripped stands (there, latching sets the
     * reference to the existing speed; this board has no speed reference). Below every line that trips the turbine. The shell's dial follows (syncLoadDial). Before this the old load came back whole at LATCH:
     * 120 s after a full power scram the turbine tripped again on high-high steam generator level 5 s later (MEASURED).
     * `refReset` rides `tb` into every save; an older save has none, so one made while tripped gets its reset on the first step. */
    if (eng.tb.tripped && eng.tb.refReset !== true) eng.tb.load_target_mwe = 0;
    eng.tb.refReset = eng.tb.tripped === true;
    /* P-4 + low Tavg feedwater isolation (#818, OWNER RULING 2026-10-01 "R1:a") [sourced —
     * protection's P4FWI block]: close the feed regulating valves while the signal stands. No
     * turbine trip of its own (the reactor trip already holds it, P-4 item 1), no feed-pump
     * trip and no AFW start (WTSM 12.3.6.2 / 12.3.7.1 — AFW follows on low-low level). LIVE,
     * not latched: when it clears the valves stay shut until the operator restores feed. */
    if (ptr.fwi_lo_tavg) eng.fw.isolated = true;

    /* ---- THE CONTAINMENT ENGINEERED SAFETY FEATURES (#784) ----------------------------------
     * The caller's half again: `pwr2_protection.js` decided WHETHER on sourced setpoints and
     * `pwr2_containment.js` owns HOW MUCH; this block owns the three things in between — the
     * steam-line isolation, the sourced system RESPONSE TIMES, and the AC gate.
     *
     * ⚠ EACH HALF IS SEPARATELY SUFFICIENT TO FAIL, which is why the demand and the delivery are
     * two fields and not one (#295/#545). Break the actuation and the demand never rises; break
     * the delivery and the demand stands with nothing coming out of the nozzles. A single
     * boolean would make either injection look like the other's success.
     *
     * ⚠ AND THE DE-ENERGIZATION IS IN THE DELIVERY, NEVER IN THE DEMAND (#200/#329/#332). A
     * blackout takes away the pumped water and the fan motors; it does not reach back and
     * un-actuate the signal, so `ctmt_spray_demand` stands through a blackout and delivery
     * resumes the moment a bus comes back — the `afw_pump_running` / `afw_flow_normalized`
     * split, which is this house's idiom for exactly this. */
    /* steam-line isolation, sealed in — a valve that shut on the containment signal stays shut */
    /* ...and on high-high steam flow coincident with SI (Ginna B 3.3.2 Fn 4e, 2026-12-14) */
    /* THE CAUSE IS RECORDED ON THE VALVE, not read off the signal: `msli_steam_flow` is LIVE and
     * drops the moment the shut valve stops the flow (MEASURED 2026-12-16: hot zero power, 100 %
     * downstream break, MSIV shut at 3.3 s), so a board that read the signal would name the cause
     * for a breath and then show a valve shut for no reason. FIRST OUT, as the reactor trip's
     * cause is (critic round 1, 2026-12-16): written on the CLOSING edge, or on a shut valve with no
     * cause, and never over one already standing — a valve the operator shut stays the operator's
     * when an isolation signal arrives later, until it is reopened. Steam flow wins a same-step tie
     * (the line break is the event, Ginna B 3.3.2 Fn 4e). Saved with eng.msiv; an old save has
     * none and the board shows no cause rather than a wrong one. */
    if ((ptr.msli_ctmt || ptr.msli_steam_flow) && (eng.msiv.open || !eng.msiv.cause))
      eng.msiv.cause = ptr.msli_steam_flow ? 'msli_steam_flow' : 'msli_ctmt';
    if (ptr.msli_ctmt || ptr.msli_steam_flow) eng.msiv.open = false;
    /* the CRFC safety realign is ON ANY SAFETY INJECTION, not on containment pressure
     * [sourced — Ginna TS Bases B 3.6.6 (ML20339A221): "In post accident operation following a
     * SI actuation signal, the CRFC System fans are designed to start automatically if not
     * already running"]. ONE-SHOT with no automatic securing: realigned fans stay realigned
     * until an operator restores normal mode, which this auto-only build does not surface. The
     * retired engine's row keys on the same signal for the same reason. */
    if (ptr.si) eng.ctmtFanDemand = true;
    eng.ctmtSprayDemand = !!ptr.ctmt_spray_demand;
    /* THE SOURCED RESPONSE TIMES, counted on the DEMAND and reset with it [sourced — B 3.6.6:
     * spray "total response time is 28.5 seconds for one pump to the upper spray header";
     * "The CRFC System total response time of 44 seconds, includes signal delay, DG startup
     * (for loss of offsite power), and service water pump and CRFC unit startup times"]. They
     * are SYSTEM times — valve travel, pump start, line fill — which is why they live here and
     * not in the protection row's channel delay, where they would have delayed the steam-line
     * isolation that shares the bistable. */
    eng._spray_t = eng.ctmtSprayDemand ? (eng._spray_t || 0) + dt : 0;
    eng._fan_t   = eng.ctmtFanDemand   ? (eng._fan_t   || 0) + dt : 0;
    var sprayActive = eng.ctmtSprayDemand && eng._spray_t >= CT.CS.spray_response_s && acAvail;
    var fanActive   = eng.ctmtFanDemand   && eng._fan_t   >= CT.CS.crfc_response_s  && acAvail;
    eng._sprayActive = sprayActive; eng._fanActive = fanActive;

    /* containment receives the break AND what the pressurizer relief tank VENTS (owner request
     * 2026-12-12: the tank is modelled — pwr2_containment.js PRT block). The PORV and code-safety
     * discharge goes INTO the tank, which condenses it under water and passes nothing to the
     * building until its rupture disc blows; after that the tank vents what arrives. An SGTR is
     * EXCLUDED — the tube discharges into the SG, a closed receiver, and containment seeing
     * nothing is the accident's containment-bypass signature (#507 wave 5).
     * EACH STREAM CARRIES ITS OWN ENTHALPY (#566): the relief is pressurizer steam or hot
     * saturated liquid, the break is its node's water, and picking one carrier for the pair
     * under-booked containment energy 8.3 % on a compound casualty. The mdot-weighted mean
     * is EXACT here, not an approximation — the containment ledger accumulates dm and dm*h
     * linearly, so one blended call equals two single-stream calls to the last bit. */
    /* #585: containment receives the streams over the time the primary actually LOST them —
     * `dtAcc`, the plant's own report. Mass the plant did not lose cannot arrive anywhere, so a
     * refused step delivers nothing and a mid-latch step delivers its accepted fraction. */
    var mBr = br && !toSG && br.mdot_kgs > 0 ? br.mdot_kgs : 0;
    /* #950 PRIMARY AUTO-FILL (coordinator proposal on the owner's words): with it ON the tank
     * sees no flow (the vented mass came back as makeup, above); OFF, and on the full PWR always,
     * the relief reaches the PRT. */
    var mPz = eng._pzRelief > 0 && !(eng.simplified === true && eng.primary_auto_fill !== false) ? eng._pzRelief : 0;
    if (!eng.ctm.prt) eng.ctm.prt = CT.createPrt({});
    /* AUTOMATIC PRT SPRAY (2026-12-18): the latch moves on the prt_temp INSTRUMENT (HR1; last step's
     * reading — instruments step after the plant), truth only before the channel's first sample. */
    if (eng.prtSprayAuto !== false) {
      var prtInd = eng.ins.reading.prt_temp !== undefined ? eng.ins.reading.prt_temp : eng.ctm.prt.T_c;
      if (prtInd >= CT.f2c(CT.PRT_SPRAY.auto_on_f)) eng.prtSprayDemand = true;
      else if (prtInd <= CT.f2c(CT.PRT_SPRAY.auto_off_f)) eng.prtSprayDemand = false;
    }
    /* PRT MAKEUP LINE CONTAINMENT ISOLATION (2026-12-18), its own statement so it latches whatever the spray
     * demand or AC (critic H1: behind `&&` it never set on a cool tank). SOURCED: Ginna UFSAR Ch 6 (ML20339A065)
     * §6.2.4.3: "A containment isolation signal is generated by any automatic safety injection signal ... A manual
     * safety injection signal will not, by itself, generate a containment isolation signal." Table 6.2 lists the
     * line (121a, "Makeup water to pressurizer relief tank"; Table 6.2-33 "Nonessential"); valve 508's "Fails closed"
     * is only its loss-of-air position. TECo, Davis-Besse 1977-09-24 (ML19322C362): "the quench tank cooling being
     * isolated by the SFAS actuation, the quench tank pressure increased and the rupture disc ruptured." LATCHED:
     * Ginna UFSAR §6.2.4.4.1 "resetting the isolation signal will not result in the automatic reopening of
     * containment isolation valves but reopening will require deliberate operator action" (also NUREG-0737
     * II.E.4.2(4), ML051400209). Only prt_spray_reopen (engine-level) clears it; DECLARED: no board reopen
     * control, so after an SI the player's tank is not sprayed again that run (understates a real crew).
     * eng.pt.si is set only by the AUTOMATIC ESFAS (pwr2_protection); IF A MANUAL SI IS EVER ADDED it must NOT
     * set this latch by itself (the Ginna sentence above). */
    if (eng.pt.si === true) eng.prtSprayIsolated = true;
    /* over the time the plant ACCEPTED (#585): a held step moves the tank not at all, so the vent it
     * would have made is never stepped rather than stepped and dropped (critic L1) */
    var prtR = CT.stepPrt(eng.ctm.prt, dtAcc,
      { mdot_kgs: dtAcc > 0 ? mPz : 0, h_kJkg: eng._pzReliefH, ctmt_mpa: eng._ctP,
        /* #953: DELIVERY — the latch (auto) or selector (manual) AND the vital buses (the makeup pump is a motor load)
         * AND the makeup line not isolated (the containment isolation latch, set above) */
        spray_on: eng.prtSprayDemand === true && acAvail && !eng.prtSprayIsolated });
    var mVent = prtR.vent_kgs > 0 ? prtR.vent_kgs : 0;
    /* THE STEAM LINE BREAK INSIDE CONTAINMENT (location i) discharges saturated steam into the
     * building at the generator's own enthalpy (a throttle is isenthalpic). Location (ii) is
     * outside containment and books nothing here. Mass the generator lost over `dt` arrives
     * over the containment interval, so a partial step does not drop it; a fully REFUSED step
     * (dtAcc 0) books none of it — DECLARED, the same rule the primary streams follow. */
    var mSlb = eng.slb && eng.slb.inside && eng._slbKgs > 0
      ? eng._slbKgs * (dtAcc > 0 ? dt / dtAcc : 1) : 0;
    var hSlb = mSlb > 0 ? W.h_g(sr.P_sec) : 0;
    var ctIn = mBr + mVent + mSlb;
    /* #784: the active systems ride the SAME call, so they are stepped over the same interval
     * the discharge is. DECLARED: on a REFUSED or PARTIAL step that interval is `dtAcc`, the
     * time the PRIMARY lost inventory over, and spray and the fan coolers are credited for that
     * interval rather than the full `dt` — they actually ran for `dt`. The two differ only on a
     * step the solver did not fully accept, where the whole plant's clock is short by the same
     * amount; splitting them into a second `stepContainment` call over `dt` would make the
     * atmosphere and the discharge disagree about what time it is, which is worse. */
    var ctDrv = ctIn > 0 && dtAcc > 0
      ? { mdot_kgs: ctIn,
          h_kJkg: (mBr * (mBr > 0 ? br.source.h : 0) + mVent * prtR.vent_h + mSlb * hSlb) / ctIn }
      : { mdot_kgs: 0 };
    ctDrv.spray_active = sprayActive;
    ctDrv.fan_active = fanActive;
    /* #894: the fan coolers run in NORMAL operation too [sourced — UFSAR ch6 §6.2.2.1.2.1 "all four
     * CRFC units during MODES 1 and 2", owner 2026-12-12; TS Bases B 3.6.6 floor "at least two"]. AC loads like the
     * realign, so a blackout stops them; `ctmt_fan_active` stays the REALIGN's flag (A39 and the
     * board's "SI MODE" tile read it), so a normal-running fan lights nothing. */
    ctDrv.fan_normal = acAvail;
    var ctr = CT.stepContainment(eng.ctm, dtAcc > 0 ? dtAcc : dt, ctDrv);
    /* the two-field split the contract asks for: DEMANDED, and DELIVERING */
    ctr.spray_demand = eng.ctmtSprayDemand === true;
    ctr.spray_active = sprayActive === true;
    ctr.fan_safety   = eng.ctmtFanDemand === true;
    ctr.fan_active   = fanActive === true;
    ctr.prt = prtR;   /* the relief tank's step (vent, burst edge); its published face rides ctr.prt_* */
    eng._ctP = ctr.containment_pressure_mpa;   /* next step's break backpressure (#543) */
    /* #784: the containment result itself, for a gate that must assert the EFFECT — the
     * kg/s and kW the active systems actually moved — rather than that a flag was set. */
    eng._lastCtr = ctr;
    h2Account(eng, dr, dtAcc, mPz, mBr, br);

    eng.simTime += dt;
    eng._pzr = pzr; eng._dcr = dcr;

    /* rhrR computed BEFORE stepPlant (#507 wave 2) so its heat actually leaves the loop */
    var ts = TS.buildTrueState({
      sys: sys, reactor: rrx, sg: sr, turbine: tr, relief: rr, cvcs: cvr,
      rhr: rhrR, break_: br || {}, containment: ctr, condenser: cr,
      eccs: ecr, afw: awr, damage: dr, protection: ptr, pressurizer: pzr,
      feedwater: fwr, feed_h: G.SG.h_feed,
      h2: { rcs_kmol: eng.dm.h2_rcs_kmol || 0, ctmt_kmol: eng.dm.h2_ctmt_kmol || 0 },
      boron_ppm: cvr.boron_ppm, rated_steam_kgs: eng.rated_steam,
      steam_break_kgs: eng._slbKgs || 0,   /* the venturi sees the break (steam_out_total) */
      mdot_rated: 1630, natcirc_frac: 0.15, M_nominal: eng.M_nominal,
      tavg: tavg,     /* #514: stepInner's own — buildTrueState no longer re-inverts the legs */
      /* stage B1 ctx: contract-completion inputs */
      load_target_mwe: eng.tb.load_target_mwe,
      turbine_tripped: eng.tb.tripped,
      condenser_available: eng._cdAvail === true,
      pump_running: !eng.sys.pumpTripped,
      tavg_rate_c_per_hr: eng._tavgRate,
      /* the electrical truth — LIVE fields since #507 wave 4 (the registered static retired) */
      ac_available: acAvail,
      station_blackout: eng.elec.blackout,
      /* the MSIV truth — LIVE since #511 (the 'steam lines' static retired); the DEMANDED
       * position, which is what the board lamp shows (the flow rides eng.msiv.pos) */
      msiv_open: eng.msiv.open === true,
      /* #517 — the held-plant condition, published so the board can say the model has stopped.
       * BOTH guard families: the inner thermodynamic latch (pwr2_core) and the facade's own
       * screen, because from the player's seat they are the same event — the plant froze. */
      beyond_model: sys.beyond_model === true || eng._dead === true,
      held_why: eng._deadWhy || (sys.beyond_model === true
        ? 'the plant left the range the property library is characterised over' : null)
    });
    /* the rod insertion limit, recomputed every step off the plant's own power (#507 §B) —
     * null below its 5 % applicability floor, consumed by the shell's control-state and
     * instrument surfaces (the ROD LIMIT LO/LO-LO annunciators), never by an actuator.
     * NULL ON A SCRAM TOO (#510 LOW): the limit governs WITHDRAWN operation — during every
     * trip's decay seconds the rods drive to 0 while power is still above the 5 % floor,
     * and both annunciators fired on every scram as if a tripped reactor were violating
     * its insertion limit. */
    var ril = ts.scrammed === true ? null : insertionLimitSteps(ts.power_pct);
    eng._rilSteps = ril;
    eng._rodAtLimit = ril !== null && eng.rodSteps <= ril;
    eng._rodLimitMargin = ril === null ? BANK() : Math.max(0, Math.round(eng.rodSteps - ril));
    /* THE ACCUMULATOR WINDOW, AND A HOLD ON THE CLOCK WHILE IT IS OPEN *(OWNER, 2026-09-03,
     * #619 item 13: "There is a point the user will get stuck between step 7 and 8 if they do
     * not open the accumulator valve in the window. if they miss the window they have to
     * restart, theers no way to go back. We need to find a way that the player cant get trapped
     * here. maybe have it kick out of warp at 665psi and refuse to go into warp again until the
     * accumulator valve is opened.")*.
     *
     * The window is real and it is the one irreversible trap in the heatup: it opens at the
     * 665 psia cover gas and shuts at the 1600 psig administrative lock, nothing annunciates
     * either edge, and the Pressure SP dial's own floor (1700 psig) sits ABOVE the lock — so a
     * player who rides past it at 600x cannot dial their way back and must restart the leg.
     *
     * `speed_hold` IS A GENERIC SEAM, not an accumulator special case: it is a reason string
     * the PLANT sets when it wants the clock held at 1x, and the service honours it without
     * knowing what it means (see _attentionStop). That keeps the pwr2 constants — cover gas and
     * lock — in the module that owns them instead of leaking into a plant-agnostic service, and
     * it is the shape #409's state-aware warp governor will want.
     *
     * RISING ONLY. A cooldown walks back down through the same band with the valve deliberately
     * shut (the cooldown checklist opens the accumulators at 1500 psi and isolates them later),
     * and holding the clock there would fight a correct procedure. (#965: the FALLING half below holds the
     * clock only with the valve still OPEN in that band — the missed isolation, not the correct procedure.)
     *
     * LATCHED ON ENTRY, NOT RE-DECIDED EVERY STEP *(owner playtest, 2026-09-04: "it holds the
     * warp at 1x until pressure is over 682")*. The first cut re-evaluated "rising" on every
     * physics step, and at 1x the pressure increment between two 0.02 s steps sits inside the
     * solver's own jitter. Measured on the heatup ride, driven as a player at 600x: the hold
     * rose at 667.9 psia, CLEARED on the next step at 668.0, re-rose at 675.6 and again at
     * 691.6 — three toasts, three refusals, and one 600x request accepted in each gap. Read from
     * the checklist, whose Pressure SP step then ticked at 682 psia, that is "a hold until 682".
     * So "rising" now decides only whether the band is being ENTERED from below: once latched
     * the hold stands until the valve opens or the pressure leaves the band. The latch is per
     * engine instance and is not saved — the same lifetime `_prevAccP` already had.
     *
     * ⚠ "A COOLDOWN, ENTERING FROM ABOVE, NEVER LATCHES" WAS WRITTEN HERE AND IS FALSE (#729,
     * 2026-09-12, owner playtest #724 item 19). "Entering from above" is not a property of the
     * leg, it is a property of the last two physics steps. Measured on `pwr_cooldown` driven as
     * a player at 600x: after step 11 shuts the pressurizer spray the plant REPRESSURIZES on its
     * pressurizer shell's stored heat, climbs back through the cover gas at 86.0 min / 684 psia
     * with the accumulators deliberately isolated, and the hold latches — at 1x, in a band whose
     * only documented escape is to OPEN the accumulators, which at 684 psia would dump the tanks
     * into the plant. That is the exact trap this hold exists to prevent, built by the hold.
     *
     * THE DISCRIMINATOR IS WHETHER THE TANKS HAVE BEEN ARMED **ON THIS ASCENT**. The window is a
     * trap only for a player who has not yet opened the valve on the way up — the heatup, which
     * boots `cold_shutdown` (and `hot_shutdown`; both are `ic.cold`) with
     * `ec.acc.valve_open = false` and must open it before the 1600 psig lock. The four at-power
     * initial conditions boot with the valve OPEN (`pwr2_eccs` default), so on a cooldown the
     * tanks were armed at t=0 and shutting them is the procedure, not a missed step.
     *
     * ⚠ "EVER OPENED THIS RUN" WAS TOO COARSE AND THE QUALITY PASS CAUGHT IT. Measured: on
     * `cold_shutdown` at 363 psia, `open_accumulator_valve` then `close_accumulator_valve` — two
     * presses the board permits — set the bit permanently, and the heatup then ran the rest of
     * the session with the trap silently disarmed. So the bit is RE-DERIVED: shut, and below the
     * cover gas, means the tanks are not armed and the next climb through the window is a fresh
     * trap. `accWinLo` is the same constant the window itself uses.
     *
     * THIS DELIBERATELY LETS THE HOLD FIRE AGAIN ON A PLANT THAT REPRESSURIZES THROUGH THE
     * WINDOW WITH THE TANKS SHUT — the #729 symptom. That is now acceptable and was not before,
     * because #729's real defect was that the window had NO ESCAPE: heaters off, Pressure SP
     * floored, spray shut by the checklist itself. The cooldown keeps its spray now, so a player
     * who ends up here can bring pressure down and clear the hold. A trap with an exit is a
     * lesson; the one without an exit was the blocker. `run_checklist_pwr2` 2i/2j pin the heatup
     * half. */
    var accWinLo = EC.ACC.p0_mpa;                                  // EC = RD.eccs, this file's alias
    var accWinHi = (EC.ACC.admin_lock_psig + 14.7) / 145.0377;
    var accP = ts.pressure_mpa;
    var accShut = ts.accumulator_valve_open !== true;
    if (!accShut) eng._accEverOpened = true;
    else if (accP < accWinLo) eng._accEverOpened = false;   /* shut and cold — not armed for the next climb */
    var accInWin = accP >= accWinLo && accP <= accWinHi;
    var accRising = eng._prevAccP != null && accP > eng._prevAccP;
    var accWasShut = eng._prevAccShut === true;
    eng._prevAccP = accP; eng._prevAccShut = accShut;
    if (!accShut || !accInWin || eng._accEverOpened === true) eng._accHold = false;
    else if (accRising) eng._accHold = true;
    /* THE FALLING HALF (#965 strand sweep, 2026-12-19). The cooldown walks DOWN through the same window with the
     * valve OPEN (the at-power lineup) and its step 7 isolates the tanks inside it; at 50 % spray the window is about
     * 8 plant-minutes, 8 wall-seconds at 60x. MEASURED (routes harness, seed 42): shut 480 plant-s late the tanks
     * discharged to 95.96 %, 600 s late to 82.9 %, and nothing on the board refills them -- the cooldown's 13c
     * (ACCUMULATORS 100 %) could never be met, ~6 plant-hours later. The same trap as the rising half, mirrored.
     * THREE DISCRIMINATORS, all plant state:
     *   - SI BLOCKED (`pt.blockSI`): the operator is depressurizing on purpose (the cooldown blocks SI at its step 3,
     *     below P-11). A LOCA with SI armed falls through the window with the valve open and the tanks are SUPPOSED to
     *     inject; holding the clock there would be wrong.
     *   - SUSTAINED FALL: 0.07 MPa (about 10 psi) below the highest pressure seen since this window episode began with
     *     the valve open -- a one-step comparison chatters at 1x (the rising half's 2026-09-04 lesson).
     *   - NOT ARMED IN THIS WINDOW: a valve the player opened INSIDE the window (the heatup's step 9, or its "missed it"
     *     recovery that opens it while pressure falls) is the arming, not a missed isolation. Seen as shut-then-open
     *     while in the window; cleared when the SI BLOCK LIFTS (P-11, ~1970 psig), NOT at the window top. ⚠ Opus
     *     critic round 1 (MEASURED, cold_shutdown armed at 750 psia): cleared at 1615 psia, a heatup that climbed past
     *     the top and dipped back (HEATER OFF + SPRAY 100 % -> held at 1582 psia; the relief valve by hand -> 1093 psia)
     *     was told to isolate tanks that heat-up step 9 had just armed, with SI still blocked from the cold boot.
     *     The block is what marks the deliberate depressurization, so the arming lives exactly as long as it does.
     * Not latched: re-decided every step on the running maximum, so it stands until the valve shuts, pressure leaves
     * the window or pressure climbs back within 10 psi of that maximum. Not in the save: a load into a FRESH engine
     * starts with no arming and no maximum; a restore onto the running engine (Rewind, load in the same session)
     * keeps both as they stood before it (loadState replaces the subsystem objects, not these fields): the arming
     * then clears on the first step whose restored block is off, the maximum only when pressure leaves the window or
     * the valve shuts. */
    if (!(eng.pt && eng.pt.blockSI === true)) eng._accArmedInWin = false;
    if (!accShut && accWasShut && accInWin) eng._accArmedInWin = true;
    if (accShut || !accInWin) eng._accFallMax = null;
    else eng._accFallMax = eng._accFallMax == null ? accP : Math.max(eng._accFallMax, accP);
    eng._accHoldDown = !accShut && accInWin && eng._accArmedInWin !== true && !!(eng.pt && eng.pt.blockSI === true) &&
      eng._accFallMax != null && accP < eng._accFallMax - 0.07;
    /* THE SIMPLIFIED PWR (#950) ISOLATES THE ACCUMULATORS BY DESIGN — there is nothing to arm, so a
     * hold telling the player to arm them would be an instruction the board cannot carry out. */
    if (eng.simplified === true) { eng._accHold = false; eng._accHoldDown = false; }
    ts.speed_hold = eng._accHold
      ? 'accumulator window open — arm the accumulators before accelerating again'
      : eng._accHoldDown
        ? 'accumulator window: pressure falling with the accumulators open (they discharge below 665 psi) — on a planned cooldown, isolate them before accelerating again'
        : null;

    /* WHAT THE ELBOW TAP MEASURES *(OWNER RULING, 2026-09-04: selected "The engine publishes
     * what the tap measures, and the channel reads that", from three options on #624 —
     * #619 item 1, "RCP flowing over 100% seems odd.")*.
     *
     * [sourced] WTSM §3.2 (ML11223A213, p.3.2-5): RCS flow is an ELBOW TAP, a differential-
     * pressure device on the intermediate-leg elbow. "The correlation between changes in flow
     * and elbow tap indication ... dP/dP0 = (W/W0)^2", and "The full-flow reference point P0 is
     * established during initial plant startup" — so the reference is a dP frozen at hot
     * full-flow conditions, NOT a live mass-flow ratio. The chapter is explicit about what the
     * device is for: "to provide information as to whether or not a REDUCTION in flow has
     * occurred". It is a loss-of-flow detector and is not accurate above 100 %.
     *
     * THE ALGEBRA. An elbow tap sees dP = k·rho·V^2, and W = rho·A·V, so dP ∝ W^2/rho. An
     * uncompensated meter reports sqrt(dP/dP0), which is (W/W0)·sqrt(rho0/rho). This pump holds
     * roughly constant VOLUMETRIC flow (it makes head, not pressure — see pwr2_sources), so the
     * true mass ratio is itself rho/rho0 and the indication collapses to sqrt(rho/rho0).
     *
     * MEASURED, cold shutdown with the pumps running: true mass flow 132.3 % of rated, which is
     * CORRECT — 50 °C water is 1.31x the density of the design cold-leg reference. The board was
     * publishing that truth straight through a lag-and-noise channel whose authored range is
     * [0, 120], so it read a PEGGED 120.00 %: neither the truth nor an indication. The tap reads
     * ~115 %, inside the range — which is evidence that range was drawn for a plant whose
     * indication behaved this way.
     *
     * TRUE STATE, not an instrument value: the dP physically exists in the plant, and this is
     * the flow it corresponds to. The instrument layer then does what it always does on top —
     * lag, noise, failure (pwr_instruments' `rcs_flow`, which reads this field when a plant
     * publishes one and falls back to raw mass flow for the retired engine, which does not).
     *
     * THE FLOW IS THE ONE THAT PASSES THE TAPS, `mdot_tap`, not the ring's `mdot_loop` (2026-12-27):
     * the cooldown system's water goes round them. See pwr2_sources stepTapFlow. */
    ts.rcs_flow_dp_pct = (ts.pump_flow_pct == null) ? null
      : 100 * sys.mdot_tap / 1630 / Math.sqrt(S.densityRatio(sys));
    /* The same flow as a MASS flow, on pump_flow_pct's scale: the truth beside the meter (strip chart, true-state panel)
     * and the drawing of the coolant pipes on the generator side. */
    ts.rcs_tap_flow_pct = (ts.pump_flow_pct == null) ? null : 100 * sys.mdot_tap / 1630;

    /* facade extras a page needs and the contract does not carry */
    ts.sim_time_s = eng.simTime;
    ts.rod_steps = eng.rodSteps;
    ts.dump_controller = dcr.controller;
    ts.rod_stop = !!eng._rodStopSig;
    ts.runback_active = !!eng._rbActive;
    ts.runback_signal = !!eng._runbackSig;
    ts.dump_armed = dcr.armed;
    ts.dump_c7 = dcr.c7;
    ts.dump_c9 = dcr.c9;   /* C-9 condenser available — the board's manual-dump status says when it blocks (2026-12-09) */
    /* WHICH C-9 term blocks (#874 critic H1): since #874 the shell holds its vacuum when the
     * circulating water is lost, so "NO VACUUM" read false beside a 29.7 inHg gauge. The pump
     * term (WTSM 11.2) wins the name when both stand — it is the one the operator restores. */
    ts.dump_c9_cause = dcr.c9 !== false ? null
      : ((eng._lastCr && eng._lastCr.cw_lost) ? 'circ_water' : 'vacuum');
    ts.tref_c = dcr.tref_c;
    ts.adv_flow_kgs = rr.adv_kgs;
    ts.sg_safety_kgs = rr.safety_kgs;
    ts.pzr_surge_kgs = pzr.surge_kgs;
    /* THE ENERGIZED BANK, NOT THE DELIVERED HEAT (#573). A heater kW indication is ELECTRICAL:
     * an uncovered bank is still drawing full current, it is simply not heating water. Two
     * reasons this is the right field, not a nicety:
     *   1. The shell derives `heater_power_pct` from here and the board's MANUAL button
     *      re-sends that readback as the new demand — publishing the DERATED number would walk
     *      the operator's demand down on every press over a partly-uncovered bank, which is
     *      #538 arriving by a new road.
     *   2. It is the HE-3 lesson: the gauge reads full, the level channel reads 55 %, and
     *      pressure falls anyway. A "heaters 40 % submerged" readout would hand the player the
     *      answer the failed-transmitter case exists to make them find.
     * `pzr.heater_kW` (delivered) is what the vessel's energy balance and run_pwr2_engine's
     * closed energy audit use — they read the module result directly, not this field. */
    ts.pzr_heater_kw = pzr.heater_energized_kW;
    ts.pzr_heater_ask_kw = pzr.heater_ask_kW;   /* equal to it unless heaters are stuck on (#576) */
    ts.oxidation_frac = dr.oxidation_frac;
    /* how far each kind of core damage has gone, for the vessel drawing (pwr2_damage `record`) */
    ts.clad_melted = dr.clad_melted;
    for (var dk in dr.shares) ts[dk] = dr.shares[dk];
    /* the instruments read THIS step's truth; every consumer sees them NEXT step.
     * The sg_level SHIFT is the downcomer shrink/swell (#872) — a band-pass on the steam
     * leaving the generator, pwr2_instruments `stepSwell` (sources and the UNVERIFIED fit
     * there). An INSTRUMENT effect: true_state stays the mass ledger (HR1; D3 §3's lumped-SG
     * ruling stands). Computed ONCE, here; the shell hands the same number to the board's
     * instrument layer, so the two gauges cannot disagree about it. */
    if (!eng.swell) eng.swell = {};
    eng._sgShift = IN.stepSwell(eng.swell, ts.steam_out_total, dt);
    IN.stepInstruments(eng.ins, dt, ts, { shift: { sg_level: eng._sgShift } });
    return ts;
  }

  /* turbineTripCauses(eng) -> [{ id, why }] — WHICH standing conditions are holding the turbine
   * latch open right now, in the operator's words. Empty means the machine can be latched.
   *
   * WHY THIS EXISTS (#551/#559). Nothing in the shipped command surface un-latched the turbine —
   * 896 command/payload combinations were fired at a tripped plant and none cleared `tb.tripped`,
   * so ONE SCRAM ENDED ELECTRICAL GENERATION FOR THE SESSION. But a bare un-latch verb would have
   * been WORSE THAN NOTHING, and the measurement says so: the facade lever restores 60.0 MWe
   * within the step on a clean manual trip, and after a scram it is silently overwritten on the
   * very next step, because `main_feed_lost` and `fwi` are both standing. An accepted-then-
   * overwritten command is the #509 §79 defect one layer deeper — the operator presses, the plant
   * agrees, and nothing happens.
   *
   * So the six sites that LEVEL-HOLD `eng.tb.tripped = true` are enumerated HERE, once, and the
   * shell's `latch_turbine` refuses against them by name. The level-holds themselves are correct
   * and are NOT weakened — a latch that could defeat a standing trip is #545's defect, which is
   * still open on the reactor side and must not be imported here. What changes is that the reason
   * is addressable instead of invisible.
   *
   * KEEP THIS IN STEP WITH THE SITES. Each entry names the line that holds it; adding a
   * seventh level-hold without an entry here re-creates the silent-overwrite defect, and
   * `run_pwr2_engine` counts the sites against this list so that cannot happen quietly. */
  /* suppressAutoActuation(pr, ptr) — the Simplified PWR's one cut (#950). Clears every
   * AUTOMATIC latch in the protection state AND in this step's report, so nothing downstream —
   * the actuation lines in stepInner, the reset timers the shell reads, the board's latched
   * annunciators — sees an actuation that did not happen. Each latch re-forms next step if its
   * function is still tripping and is cleared again: the latch never stands, the computation
   * never stops. A MANUAL trip (`trip_cause === 'manual'`) is kept: the operator's pushbutton. */
  function suppressAutoActuation(pr, ptr) {
    if (pr.reactor_trip && pr.trip_cause !== 'manual') { pr.reactor_trip = false; pr.trip_cause = null; }
    ptr.reactor_trip = pr.reactor_trip; ptr.trip_cause = pr.trip_cause;
    pr.si = false; pr.si_cause = null; pr.si_t = 0;
    pr.afas_mdafw = false; pr.afas_mdafw_cause = null;
    pr.afas_tdafw = false; pr.afas_tdafw_cause = null; pr.afas_t = 0;
    pr.fwi = false; pr.fwi_cause = null; pr.fwi_t = 0;
    pr.fwi_lo_tavg = false;
    pr.cse = false; pr.cse_cause = null; pr.cse_t = 0;
    ptr.si = false; ptr.si_cause = null;
    ptr.afas_mdafw = false; ptr.afas_tdafw = false; ptr.afas_mdafw_cause = null; ptr.afas_tdafw_cause = null;
    ptr.fwi = false; ptr.fwi_cause = null; ptr.fwi_lo_tavg = false; ptr.turbine_trip_hi_level = false;
    ptr.cse = false; ptr.cse_cause = null; ptr.msli_ctmt = false; ptr.msli_steam_flow = false;
    ptr.ctmt_spray_demand = false;
    ptr.runback = false;      /* the automatic turbine runback (OTΔT/OPΔT approach) */
  }

  /* the failure that took the grid, by its name in the failure list; the board has no key for offsite power */
  function powerFailure(eng) { return 'Clear the ' + (eng.elec.blackout ? 'Station Blackout' : 'Loss of Offsite Power') + ' failure'; }
  /* WHAT BRINGS THE CONDENSER BACK, by what took it: [act, say]. MEASURED 2026-12-26, full power, latch pressed 120 s after the
   * turbine trip: circulating water or grid power back = 1 s, air leak (full size) cleared = 66 s. Without cooling water the
   * vacuum gauge still reads 27.6 inHg, so "lost its vacuum" is said of the air leak only. */
  function condenserSay(eng) {
    var none = "so the turbine's steam has nowhere to go.";
    if (!eng.elec.offsite || eng.elec.blackout) return [powerFailure(eng) + '.', 'Without grid power the condenser has no cooling water, ' + none];
    if (eng.cwPumps === false) return ['Clear the Loss of Circulating Water failure.', 'The condenser has no cooling water, ' + none];
    return [eng.airLeak > 0 ? 'Clear the Condenser Air Leak failure.' : 'Wait for the condenser vacuum to recover.', 'The condenser has lost its vacuum, ' + none];
  }
  function turbineTripCauses(eng) {
    var out = [], cs = condenserSay(eng), grid = eng.elec.offsite && !eng.elec.blackout;
    var ptr = eng.rpsReport || {};
    /* the player's words (#568 item 4): `act` is what to do, `say` is what is wrong */
    if (eng.msiv && eng.msiv.pos < 0.9)
      out.push({ id: 'msiv', act: 'Open the main steam valve.', say: 'The turbine gets no steam while that valve is shut.', why: 'the main steam isolation valve is not open (' +
        (eng.msiv.pos * 100).toFixed(0) + ' %) — the turbine has no steam supply' });
    if (eng._cdAvail === false)
      out.push({ id: 'condenser', act: cs[0], say: cs[1], why: 'the condenser is unavailable — there is nowhere for the ' +
        'exhaust to go' });
    if (eng._mainFeedLost === true)
      out.push({ id: 'main_feed', act: !grid ? cs[0] : eng.fw.pumpAAvail === 0 && eng.fw.pumpBAvail === 0 ? 'Clear the Loss of Main Feedwater failure.' : 'Set Main feed to AUTO.',
        say: 'The turbine trips when both main feed pumps are off.', why: 'both main feedwater pumps are lost [sourced, Ginna UFSAR ' +
        'ch10: "if both main feedwater pumps fail, the turbine will be tripped"]' });
    if (ptr.reactor_trip === true)
      out.push({ id: 'reactor_trip', act: 'Press SCRAM to reset the trip.', say: 'A reactor trip also trips the turbine.', why: 'the reactor trip is LATCHED — reset the protection ' +
        'system first' });
    if (ptr.fwi === true)
      out.push({ id: 'hi_hi_level', act: 'Press RESTORE under Main feed once the level falls.', say: 'Main feed was shut off because the steam generator level went too high.', why: 'the high-high steam generator level isolation is ' +
        'LATCHED — the steam lines may be carrying water [WTSM 3.2]' });
    if (eng.tbTripFailed === true)
      out.push({ id: 'injected', act: 'Clear the turbine trip failure.', say: 'The turbine trip failure is still active.', why: 'the turbine trip is an injected casualty and has not ' +
        'been cleared' });
    /* standing alone it says what comes next; with other causes the message is long enough (critic, 2026-12-26) */
    if (out.length === 1 && out[0].id === 'reactor_trip') out[0].say += ' Bring the reactor back to power before loading the turbine: its steam cools the plant.';
    return out;
  }

  root.RD.pwr2.engine = {
    createEngine: createEngine,
    command: command,
    blocked: blocked, boardPsi: boardPsi,
    mainFeedInService: mainFeedInService,
    step: step, breakFlowNow: breakFlowNow,
    turbineTripCauses: turbineTripCauses,
    designHmap: designHmap,   /* exported so the equivalence fixture boots the SAME plant */
    ICS: ICS,                 /* the initial-condition registry — the shell/UI menu reads it */
    RIL: RIL, insertionLimitSteps: insertionLimitSteps,
    /* EXPORTED because two other files must not retype them (#662): the shell derives the
     * continuous-withdrawal casualty's rate AND its slider label from this table, and the gate
     * asserts membership of the band rather than a literal. Same argument as P-6/P-9 at #642 —
     * a constant only a gate reads is still worth exporting, because the alternative is a
     * consumer nothing can contradict. */
    ROD_SPEEDS: ROD_SPEEDS, runawayRodSpeed: runawayRodSpeed,
    ARCADE: { sd_travel_s: SIMPLE_SD_TRAVEL_S, ctrl_rod_mult: SIMPLE_CTRL_ROD_MULT, boron_speed: SIMPLE_BORON_SPEED,
              sd_margin_pcm: SIMPLE_SD_MARGIN_PCM, sdNoLoadRhoPcm: sdNoLoadRhoPcm, sdPullWarning: sdPullWarning },
    MWE_RATED: MWE_RATED
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
