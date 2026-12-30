/*
 * simulation_service.js — M5, the Simulation Service & Runtime.
 *
 * The conductor: it drives the engine + Control & Failure Layer each cycle,
 * assembles and broadcasts the snapshot, owns the lifecycle (play/pause/reset/
 * speed), selects the plant, and serializes/restores the whole simulation. It
 * computes no physics, evaluates no protection, scripts no content — it
 * orchestrates (CONTEXT §4–5, M5).
 *
 * Stack it builds and drives from above:
 *   SimulationService → Instructor slot (M6·PH / M6) → Control & Failure (M4) → Engine (M1–M3)
 * Plant commands descend through that whole path (HR5); snapshots ascend.
 *
 * No scenario tests of its own (M7 validates the assembled stack). Attaches
 * RD.SimulationService.
 *
 * --- Deviation note (acceleration & stability) --------------------------------
 * CONTEXT §4 / M5 §3 hand the engine `dt_effective = 0.02·time_acceleration`.
 * M1's explicit-Euler kinetics is only proven stable at 0.02 s and DIVERGES at
 * large dt (verified: dt=1.2 s / 60× blows up). So this service always steps the
 * engine at the fixed 0.02 s dt and realizes acceleration as MORE physics steps
 * per broadcast — every step stays stable and deterministic, and at 1× the
 * behavior is identical to the literal spec (25 steps × 0.02 s per 500 ms). HR6
 * still holds: all time constants are sim-time, so lag/decay/battery timelines
 * are acceleration-correct (more sim time elapses per broadcast at higher accel).
 */
;(function (RD) {
  'use strict';

  var PHYSICS_DT = 0.02;            // 50 Hz physics (fixed; see deviation note)
  // Broadcast cadence. CONTEXT §4's stated cadence is 2 Hz / 5 Hz; we render
  // faster (10 Hz normal, 20 Hz transient) for a smoother live UI — cheap, since
  // the per-step work is tiny. The data is identical; only the frame rate changes.
  // The transient thresholds (§7) are rates per SIM second (see _isRapidChange), so the
  // *rate* that flips into transient mode is the same at every cadence and acceleration.
  var NORMAL_MS = 100;             // 10 Hz broadcast
  var TRANSIENT_MS = 50;           // 20 Hz during an active transient (§7)
  var DEFAULT_SEED = 0x1A2B3C4D;

  // Longest SIM time protection may go un-evaluated (#153). Trips, actuations,
  // interlocks and alarms used to be evaluated exactly ONCE per broadcast, so the
  // interval between two protection evaluations was `timeAcceleration × broadcastMs`
  // — a plant property set by a UI speed button. Measured full stack (PWR
  // `50_percent`, `continuous_rod_withdrawal` sev 1.0, seed 42): indicated flux sits
  // above its 120 % setpoint for only 8.74 sim s, so at 1×/10×/60× the plant tripped
  // on `power_range high` at 9.1 s; at 256× and 600× that trip was MISSED and the
  // plant tripped 16.5 s / 50.9 s late on `primary_pressure high` — a slower
  // parameter that merely happened to still be over when the evaluation landed; and
  // at 700× and above, including the 3600× the speed selector ships, NOTHING fired:
  // one evaluation every 360 sim s, the whole 135.9 % excursion inside a single
  // broadcast, `scrammed` still false on the far side of it.
  //
  // 0.1 s is chosen so 1× is BYTE-IDENTICAL to the old path: a 1× broadcast is
  // 0.1 sim s = 5 steps, the accumulator reaches the cap exactly on the final step,
  // and the `i < steps - 1` guard below hands that evaluation to the existing
  // post-loop call. Above 1× it is the point of the fix.
  //
  // The attention-stop dropout is NOT a substitute and never could be: it is computed
  // in `_assembleWithInstructor`, from the snapshot assembled AFTER the cycle has
  // already run, so it drops the clock one full broadcast late — at 3600× that is six
  // plant-minutes after the excursion it was meant to catch.
  //
  // Cost is not the objection it was recorded as. Measured: `layer.evaluate` 7.85 µs
  // against `engine.step` 18.80 µs, so a 3600× cycle (18 000 steps, 338 ms of step)
  // pays +1.4 ms, **+0.4 %**. Evaluating every step would be +42 % and buys nothing —
  // instrument lag is coarser than 0.1 s.
  var PROTECTION_DT = 0.1;
  var GRADE_S = 1;                 // plant-s between walkthrough gradings inside a longer broadcast (#912)

  // ------------------------------------------------- TWO PACING TIERS (#625, 2026-09-04)
  // PLAY (1x..60x) steps the plant at PHYSICS_DT and is bit-identical at every speed
  // (run_service_invariance). WARP (600x and up) steps the SAME physics at WARP_DT — a
  // DECLARED fidelity departure *(OWNER RULING, 2026-09-04: "Yes")*, bounded by
  // test/run_warp_tier.js. MEASURED before the ruling (2 sim h, full stack, three regimes —
  // steady full power, post-scram decay heat + xenon, hot zero power): every step from 0.05 s
  // to 0.5 s lands inside the instrument noise band of the 0.02 s reference (worst 5.0 psi /
  // 0.034 MPa, 0.07 degF, 0.31 % level, 0.0003 % xenon) and the deviation does NOT grow with
  // the step — it is limit-cycle phase, not integration error. At 1.0 s the quiet plant trips
  // itself at 18 min (150 psi, 25 degF, 33 % level); at 2.0 s the model holds. 0.5 s therefore
  // carries ~2x margin to the cliff and buys ~2,700x here (an hour of plant in 1.3 s) against
  // ~145x at PHYSICS_DT. Why the same physics survives it: kinetics is an exact matrix
  // exponential, fuel/clad and the instrument lags are analytic or backward-Euler, xenon's
  // fastest constant is 4e-5 /s, the loop sub-steps to its Courant limit (2 needed at 0.5 s at
  // rated flow, 16 max) and the pressure solve is bracketed. Harness: inbox/625/dt_scan.js.
  //
  // WARP is for the long, quiet evolutions — xenon, decay heat, boron, a heatup — and is
  // REFUSED or DROPPED the moment the plant is in a transient (`_warpWatch`, checked INSIDE the
  // step loop on the protection cadence: a 3600x broadcast is six plant-minutes, so a
  // transient that begins inside one must drop the tier within a step of sim, not at the next
  // broadcast). A drop lands at WARP_DROP_SPEED *(OWNER RULING, 2026-09-04: "60x")*; the
  // existing attention stops (scram / failure / first alarm) still take the clock to 1x on top.
  // Authored beat speeds NEVER warp — a scenario's `speed:` is a scripted skip through a
  // transient and stays on the bit-identical tier (the #409 exemption). Both tiers and the
  // per-broadcast step budget are OPT-IN via configurePacing(), so every headless runner keeps
  // the exact plant it had; the control room opts in (ui/app.js).
  var WARP_DT = 0.5;              // [measured] see above; the cliff is between 0.5 and 1.0 s
  var WARP_MIN_SPEED = 600;       // the ladder's two top rungs are the WARP tier
  var WARP_DROP_SPEED = 60;       // OWNER RULING 2026-09-04: a rate-based drop lands here
  var WARP_QUIET_S = 30;          // sim-s of quiet after any event before WARP re-arms
  /* WHICH ALARMS DROP THE CLOCK (#655, 2026-09-08). A new, unacknowledged alarm of these
   * priorities, arriving on a QUIET board (none of these priorities already standing), drops
   * WARP to 60x and fast-forward to 1x. A `caution`
   * (the accumulators lined up below 1600 psig, which the heatup checklist tells the player to
   * do) or a `status` tile (an "expected, plant is cold" reclassification, which arrives
   * acknowledged) never does: measured on the third layman playthrough, those were the drops
   * that read as the clock "reverting on its own". The priority is the alarm's OWN, after the
   * mode reclassification the kernel applies, so the same alarm can be a drop in Mode 1 and
   * a non-event in Mode 5 without a list here to maintain. */
  var ALARM_DROP_PRIORITIES = { critical: true, warning: true };
  /* A REACTOR TRIP'S OWN TWO TILES DO NOT MAKE THE BOARD LIT (#911). The trip has a drop of its
   * own, the scram edge; its tiles then stand until the breakers are reset, so counting them
   * spent the alarm drop for the rest of the session: the #655 defect (status tiles standing all
   * heatup) in its post-trip form. MEASURED, hot_full_power, scram at 10 s, relief valve opened
   * at 300 s with ONLY these two warnings-or-above standing: safety injection at +42 s and core
   * inventory below 50 % at +4029 s, all at 3600x, zero drops. Any other standing warning or
   * critical still lights the board, so a casualty's cascade still rides; a turbine trip ALONE
   * (the reactor still up) is one of those. */
  var TRIP_OWN_TILES = { reactor_trip: true, turbine_trip: true };
  /* SAFETY INJECTION DROPS THE CLOCK ON ANY BOARD (#911), like the scram: a discrete protection
   * actuation, not a consequence the player is already working. MEASURED: scram, relief valve
   * opened 50 s later while PRESSURIZER PRESSURE LOW (22-276 s) and COOLDOWN RATE HIGH (25-204 s)
   * light the board, 3600x: no drop in 4140 plant-s, injection included. Read off the annunciator
   * (Hard Rule 1); a step's `alarms` with `keeps_speed` and an authored speed silence it as any alarm. */
  var ANY_BOARD_ALARMS = { hpi_active: true };
  /* ...AND SO DOES ANY NEW CRITICAL ALARM (#965, player report mxtp0xvr). The quiet-board rule let a lit board swallow
   * every later arrival, and a shut-down plant keeps its board lit for whole legs: from 350 degF the heatup's Mode 3
   * reclassification stands low_tavg, pzr_pressure_low and turbine_trip as warnings, so COOLANT BOILING (critical,
   * 15,022 plant-s) rode 600x for 1.7 plant-hours, through a solid pressurizer, with nothing dropping the clock
   * (MEASURED, develop a561d8dc). The coordinator's sweep (seed 42) found the board lit for startup 1-15, cooldown 1-9
   * and heatup 9-14, and ten critical alarms that could never drop WARP there. A critical is the plant's own "act
   * now", read as the kernel reports it after the mode reclassification, so a tile Mode 4-5 calls status is not one.
   * A WARNING arriving on a lit board still rides (#655's reason stands for those). A step that causes a critical on
   * purpose lists it in `alarms` with `keeps_speed` and is not interrupted (`_stepExpectsAlarm`). */
  var ANY_BOARD_PRIORITIES = { critical: true };
  /* ...BUT NOT THE SAME ONE COMING BACK (2026-12-27). A critical alarm that arrives again within CRITICAL_AGAIN_S plant-seconds of its last arrival has had its stop and leaves the clock alone,
   * fast-forward and WARP alike. MEASURED, small break at 10x, seed 42: Pressurizer Level Very Low and Subcooling Lost came back 12 times between 100 and 111 min, each time a stop. The alarm itself, its sound and its
   * flashing do not change. A first arrival, another critical alarm, a warning and a scram stop the clock as before. An arrival the step expects (`_stepExpectsAlarm`) stopped nothing and is not remembered. */
  var CRITICAL_AGAIN_S = 300;
  /* ...BUT ONE THAT COMES BACK AND STAYS IS NOT A WAVER (2026-12-28, review of 1.12.1-rc1). MEASURED, main and auxiliary feed lost at full power, 60x: Steam Generator Level Critical Low came back
   * within the 5 minutes, rode, and the generator boiled dry with the clock still at 60x. So a return that has stayed lit for CRITICAL_STAYS_S plant-seconds stops the clock once, as a first arrival
   * does. The surges the 5-minute rule is for last 25 to 30 s. Out for one evaluation starts the time again; acknowledged by the player, or declared by the step, it needs no stop. */
  var CRITICAL_STAYS_S = 60;
  /* ANY_BOARD_ALARMS above is subsumed while hpi_active is critical (pwr_control.js); kept so a reclassification of that
   * tile cannot silently take safety injection's drop away. */
  // Rate thresholds, per SIM second. These are `_isRapidChange`'s own numbers restated as
  // rates: 1.0 % per 0.5 s and 0.14 MPa (20 psi) per 0.5 s.
  var RAPID_POWER_PCT_PER_S = 2.0;
  var RAPID_P_MPA_PER_S = 0.28;
  /* THE FUEL GUARD (#958). WARP watched power and pressure only, so it rode through core uncovery and
   * the fuel-damage latch (owner playtest mxsyilq2). It now drops, and refuses, while any of the fuel
   * length is uncovered (`core_uncovered_frac`, 0.000 in every quiet leg measured) or the cladding is
   * heating faster than CLAD_HEAT_C_PER_S (the backstop for #947, where the fraction reads 0 with the
   * core voided and a pump running). Numbers and margins: Diagnostic/TUNING_LOG.md, 2026-12-19-develop-d. */
  var CORE_UNCOVERED_FRAC = 0.001;
  var CLAD_HEAT_C_PER_S = 0.15;
  /* ...read over CLAD_WINDOW_S plant-seconds, not one step: a rod pull heats the cladding at up to 0.30 degC/s for
   * 5-10 s (measured on the walkthrough chain, 0.07 degC/s over 60 s), the TMI-2 uncovery at 0.27-0.38 for minutes. */
  var CLAD_WINDOW_S = 60;
  /* THE CLOCK DROPS TO 1x JUST BEFORE THE CORE IS HURT (owner, 2026-12-29: "The fast forward should go to 1x right before it starts
   * animating the melt"). The core goes from whole to split in about two plant-minutes, 2 s of the player's time at 60x. Twice at most:
   * before the damage limit (cladding temperature or oxide, whichever comes first) and before the fuel melts. DAMAGE_LEAD_S plant-seconds
   * ahead at the present rate. NEAR: once said, it is not said again until the core has drawn back this far from the limit. The limits are pwr2_damage's own. */
  var DAMAGE_LEAD_S = 10, DAMAGE_NEAR = { clad_temp_c: 50, oxidation_frac: 0.01, fuel_temp_c: 50 };
  function damageLimits(ts) {
    var D = RD.pwr2 && RD.pwr2.damage;
    if (!D || !ts || ts.oxidation_frac == null) return [];
    return [ts.fuel_damaged ? null : ['core_damage', 'clad_temp_c', (D.LIM.pct_limit_f - 32) / 1.8], ts.fuel_damaged ? null : ['core_damage', 'oxidation_frac', D.LIM.oxidation_frac],
      ts.melted ? null : ['fuel_melt', 'fuel_temp_c', D.TMI.uo2_melt_k - 273.15]].filter(Boolean);
  }
  // Rate of rise over the last CLAD_WINDOW_S of `hist` ([sim s, degC] pairs, pushed here). A window not yet full (both
  // restart on a load, rewind, reset or tier entry) is graded as if it were full: its rise over CLAD_WINDOW_S, so it
  // refuses only a rise already past the whole minute's budget (9 degC) — a fast heat-up is caught in seconds, not after
  // 60 plant-s (critic LOW, #958: +258 degC rode in that minute on a 4.3 degC/s fixture), and a rod pull (3 degC) is not.
  function cladWindowRate(hist, t, c) {
    hist.push([t, c]);
    while (hist.length > 1 && t - hist[1][0] >= CLAD_WINDOW_S) hist.shift();
    return (c - hist[0][1]) / Math.max(t - hist[0][0], CLAD_WINDOW_S);
  }
  // The loop's Courant report decides whether WARP_DT is even integrable: it sub-steps to
  // NSUB_MAX = 16 (pwr2_loop.js), so a limit below WARP_DT / 8 means the tier would be leaning
  // on more than half that ceiling — a blowdown, a stalled loop. Rated flow reads ~0.37 s.
  var WARP_COURANT_MAX_SUB = 8;
  // Budget check granularity inside the step loop (a clock read every step would cost more
  // than the steps it guards at 1x). 25 steps is 0.5 s of PLAY sim, so a budget cut always
  // lands on the half-second grid — which is what lets run_warp_tier compare a budgeted run
  // against an unbudgeted one at matched instants.
  var BUDGET_CHECK_EVERY = 25;

  // ---------------------------------------------------- FINE CHART SAMPLING (2026-08-05)
  // The strip chart used to see exactly ONE sample per broadcast, so its resolution in SIM
  // time was `timeAcceleration × broadcastMs` — 0.1 s at 1×, but 6 s at 60× and 360 s at
  // 3600×. Measured against the chart's own geometry (344 buckets across the window), that
  // is 4.36 samples per plot pixel at 1× and **0.15 at 60×**: one vertex every seven pixels,
  // with the polyline interpolating straight through everything between. A relief-valve lift
  // lasting three seconds fell entirely between two samples and left no mark at all.
  //
  // The fix is to sample where the fine time actually exists. This loop already steps at
  // PHYSICS_DT and already evaluates protection on a SIM-time cadence for exactly the same
  // reason (#153 — the reactor gets the same protection at 3600× as at 1×); the chart now
  // rides that seam. The UI registers a sampler, the service calls it on a fixed sim-time
  // interval, and the samples are handed over with the broadcast.
  //
  // WALL-CLOCK GATING WAS CONSIDERED AND IS WORSE, which is worth recording because it is
  // the intuitive answer: sampling every N ms of wall time gives FEWER samples per sim
  // second as acceleration rises — half the resolution at 10× and a quarter at 60× against
  // this scheme. The ceiling was never the gate, it was the broadcast.
  var CHART_FINE_SEC = 0.2;        // sim-time interval between fine samples — matches the UI's grid
  var CHART_FINE_MAX = 60;         // …but never more than this many per broadcast (see below)
  // MIN/MAX BANDING. Point sampling aliases: a fine sample every 6 s of sim (3600×) still
  // steps straight over a three-second relief lift. So each emitted bucket carries the
  // EXTREMES over its interval, not just one instant — the chart draws the band and the
  // transient is visible however fast the plant is being run.
  //
  // Bounded by a TOTAL per broadcast rather than a count per bucket, because the per-bucket
  // form multiplies: 8 sub-samples × 60 buckets is 480 sampler calls per broadcast, and the
  // sampler walks every series in the profile. A flat ceiling keeps the cost the same at
  // 3600× as at 60× and simply gives coarser extremes where there is more sim time to cover.
  var CHART_SUB_MAX = 240;         // sampler calls per broadcast, total, across all buckets

  // The SIDES a sampler reading may carry: [value key, lo key, hi key]. Adding one is a row
  // in this table and nothing else.
  //
  // It is a table because the paragraph below used to claim the fold was "GENERIC over the
  // reading's shape" while the function named `v` and `tv` in its body — so the first code
  // that needed a third side (#432, the bug-report recorder, which cannot ride `tv` because
  // two chart series scale by 100 for display) would have had to add a fourth special case
  // to a function advertising that it had none. The claim is now true.
  var SIDES = [['v', 'lo', 'hi'], ['tv', 'tlo', 'thi'], ['dv', 'dlo', 'dhi']];

  // Fold one sampler reading into a bucket accumulator. Generic over the reading's shape —
  // it walks the side-dicts the sampler returned and tracks the last value plus the extremes
  // per key, so the service never learns what a "series" is and a new plotted quantity needs
  // no change here. A side the sampler omits costs nothing. Keys that are null (a series with
  // no reading on that side) stay out of the extremes entirely rather than poisoning them.
  function foldExtremes(acc, one) {
    if (!one) return acc;
    var i, s;
    if (!acc) {
      acc = { t: 0 };
      for (i = 0; i < SIDES.length; i++) {
        s = SIDES[i];
        acc[s[0]] = like(one[s[0]]); acc[s[1]] = like(one[s[0]]); acc[s[2]] = like(one[s[0]]);
      }
    }
    for (i = 0; i < SIDES.length; i++) {
      s = SIDES[i];
      foldSide(one[s[0]], acc[s[0]], acc[s[1]], acc[s[2]]);
    }
    return acc;
  }
  // An empty accumulator of the same SHAPE as the reading — a NaN-filled typed array of the
  // same width for a packed side, a plain dict for a keyed one. The genericity above is what
  // is being preserved: the service still never learns what a series is, it only matches the
  // container the sampler handed it. (The UI packs its rows into Float64Arrays; see chartBuf
  // in ui/app.js for why.)
  function like(src) {
    if (!src) return {};
    if (ArrayBuffer.isView(src)) { var a = new Float64Array(src.length); a.fill(NaN); return a; }
    return {};
  }
  function foldSide(src, last, lo, hi) {
    if (!src) return;
    if (ArrayBuffer.isView(src)) {
      for (var i = 0; i < src.length; i++) {
        var y = src[i];
        if (!isFinite(y)) continue;              // NaN = this series has no reading on this side
        last[i] = y;
        // Written as NEGATED comparisons on purpose: `lo[i]` starts as NaN and every
        // comparison against NaN is false, so `y < lo[i]` would never seed the first value.
        if (!(y >= lo[i])) lo[i] = y;
        if (!(y <= hi[i])) hi[i] = y;
      }
      return;
    }
    for (var k in src) {
      if (!Object.prototype.hasOwnProperty.call(src, k)) continue;
      var x = src[k];
      if (x == null || !isFinite(x)) continue;
      last[k] = x;
      if (lo[k] === undefined || x < lo[k]) lo[k] = x;
      if (hi[k] === undefined || x > hi[k]) hi[k] = x;
    }
  }

  // Plant id → engine constructor. RBMK/BWR register when M2/M3 land.
  function engineCtor(plantId) {
    // No 'pwr': that engine was deleted 2026-12-11, so its old saves get the unknown-plant error.
    if (plantId === 'pwr2') return RD.pwr2 && RD.pwr2.shell && RD.pwr2.shell.PWR2Engine;
    /* the Simplified PWR arcade plant (P4, arcade spec): its own engine, loaded only by pages that carry it, and
     * built only while flag pwr_arcade is on (RD.pwr_arcade.available) */
    if (plantId === 'pwr_arcade') return RD.pwr_arcade && RD.pwr_arcade.available && RD.pwr_arcade.available() ? RD.pwr_arcade.ArcadeEngine : null;   /* flag pwr_arcade */
    if (plantId === 'rbmk') return RD.RBMKEngine;
    if (plantId === 'bwr') return RD.BWREngine;
    return null;
  }

  // The plant's primary pressure field, for transient detection (§7).
  function primaryPressure(trueState) {
    if (trueState.pressure_mpa != null) return trueState.pressure_mpa;          // PWR
    if (trueState.steam_pressure_mpa != null) return trueState.steam_pressure_mpa; // RBMK
    if (trueState.vessel_pressure_mpa != null) return trueState.vessel_pressure_mpa; // BWR
    return 0;
  }

  // ----- Default pass-through occupant of the Instructor slot ------------------
  // A dependency-free fallback mirroring M6·PH (RD.InstructorLayer), used only if
  // instructor_layer.js is not loaded — so M5 runs and tests standalone without
  // caring which implementation occupies the slot. When M6·PH/M6 is present it is
  // preferred (see the constructor). Same interface either way.
  function DefaultInstructor(below) { this.below = below || null; this.register = 'learning'; }
  DefaultInstructor.prototype.connect = function (layer) { this.below = layer; };
  DefaultInstructor.prototype.handleCommand = function (cmd) { return this.below.handleCommand(cmd); };
  DefaultInstructor.prototype.step = function () { /* no beats */ };
  DefaultInstructor.prototype.getMessage = function () { return { message: null, message_register: this.register }; };
  DefaultInstructor.prototype.setRegister = function (v) { this.register = v; };
  DefaultInstructor.prototype.load = function () { /* no-op */ };
  DefaultInstructor.prototype.saveState = function () { return { register: this.register }; };
  DefaultInstructor.prototype.loadState = function (s) { this.register = (s && s.register != null) ? s.register : 'learning'; };

  // ============================================================ the service
  function SimulationService(opts) {
    opts = opts || {};
    this.seed = opts.seed != null ? opts.seed : DEFAULT_SEED;
    // Prefer an injected instructor; else the real M6·PH (RD.InstructorLayer) if
    // loaded; else the dependency-free fallback. M5 does not care which (§5).
    this.instructor = opts.instructor
      || (RD.InstructorLayer ? new RD.InstructorLayer(null) : new DefaultInstructor(null));
    this.subscribers = [];
    this._fineSampler = null;   // set by setFineSampler(); see the CHART note above
    this._fineBuf = [];

    this.engine = null;
    this.layer = null;                 // M4
    this.activePlantId = null;
    this.activeDesignVersion = null;
    this.activeRegister = 'learning';

    this.simTime = 0;
    this._sinceEval = 0;  // the protection accumulator rides the timeline (#588)
    this._fineBuf = [];   // timeline moved — stale sub-samples must not splice in
    /* A NEW HISTORY, as opposed to the same history rewound (2026-09-28 review of the 1/M rewind
     * rule). Bumped by selectPlant (a reset, a new initial condition) and by a save-FILE load —
     * never by Rewind. Published as metadata.timeline_epoch so session scratch that outlives a
     * rewind (the 1/M plot) can still tell "the clock went back" from "a different plant". */
    this.timelineEpoch = 0;
    this.timeAcceleration = 1.0;
    // True while the CURRENT acceleration was requested by a scenario beat (an
    // authored fast-forward), false once the user touches the speed control. A
    // beat-authored FF must ride THROUGH the alarm cascade of a scripted transient
    // (TMI-2's subcooling/level alarms) instead of snapping back on every new
    // annunciator — see _assembleWithInstructor's attention-stop below.
    this._authoredSpeed = false;
    // Attention stops on/off (Settings → Fast-forward). A player who wants the clock
    // to keep running through a casualty turns this off; scram, failures and alarms
    // then annunciate as normal but never touch the acceleration.
    this.attentionStops = opts.attention_stops !== false;
    /* A SEPARATE FLAG FROM `attentionStops`, and the separation is the point (#619 item 13).
     * A plant-declared speed hold and an attention stop are different things with different
     * owners: the toggle above is the player's Settings control, while this one says "I am a
     * headless probe, do not slow me down". Both would have been served by the one boolean and
     * that is precisely the shared-boolean trap — `procedures_harness` sets attentionStops false
     * to claim its full sim-time budget, and reading that as "this player does not want the
     * accumulator trap guarded" would restore the trap for anyone who turned dropouts off.
     * No command sets this; it is not reachable from the board, so a player can never disarm
     * the hold that stops them getting stuck. */
    this.speedHolds = opts.speed_holds !== false;
    this.running = false;
    this.broadcastMs = NORMAL_MS;
    this._prevTrueState = null;
    this._prevAlarms = null;
    this._prevScrammed = false;        // attention-stop edge detection (auto-decelerate)
    /* no _prevCklStep since 2026-09-17: the step-advance dropout is gone (_attentionStop) */
    this._prevSpeedHold = null;        // plant-declared speed hold, #619 item 13
    this._prevFailureIds = null;
    this._timer = null;
    // Rewind ring (Gameplay §7.2): in-memory checkpoints pushed when the
    // Instructor requests one (scenario load, beat fire, follow-step advance).
    // Each entry is a full saveState() — engine + instruments (lag/PRNG) + M4 +
    // instructor progress — so a rewind is a bit-exact, deterministic restore.
    this.checkpoints = [];
    this._rewindCursor = null;         // last rewound-to index; walks consecutive beat rewinds back
    this._lastSandboxCpMs = null;      // wall clock of the last free-play checkpoint (#137)
    // Pacing (#625, #631). All OFF by default — see configurePacing().
    this.pacing = { stepBudgetMs: 0, warpStepBudgetMs: 0, warp: false, warpDt: WARP_DT };
    this._tier = 'play';
    this._dt = PHYSICS_DT;
    this._warpLockedUntil = 0;         // sim time before which WARP is refused
    this._warpLockWhy = null;
    this._warpPrev = null;             // the in-loop watch's last reading
    this._warpDrop = null;             // reason the loop dropped the tier THIS tick
    this._speedNote = null;            // a refusal to report on the next broadcast
    this._lastRapid = false;
    this._lastCladRate = 0;            // cladding rise per sim second over the last broadcast (#958)
    this._lastSpanS = 0;               // sim seconds the last tick actually stepped
    this._budgetArmed = false;         // true only on the timer path (never for advanceCycles)
    this._achieved = null;             // EMA of achieved acceleration, timer path only
    this._lastTickWallMs = null;

    if (opts.plant_id) {
      this.selectPlant(opts.plant_id, opts.initial_state || 'hot_full_power', opts.design_version || null,
                       opts.simplified === true ? { simplified: true } : undefined);
    }
  }

  // ------------------------------------------------- plant selection / reset (§6)
  // opts.noDefaults: skip the plant's normal automation lineup (engageDefaults) —
  // instructed content (start_scenario / start_follow) starts from a clean board
  // and applies its own authored auto_channels preset instead.
  SimulationService.prototype.selectPlant = function (plantId, initialState, designVersion, opts) {
    var Ctor = engineCtor(plantId);
    if (!Ctor) return { type: 'error', code: 'COMMAND_ERROR', message: 'unknown plant_id', received: plantId };

    // 0. A plant reset ends any running scenario/walkthrough — stale Instructor
    //    progress must not outlive its plant. (start_scenario loads AFTER this.)
    if (this.instructor.unload) this.instructor.unload();
    // 1. Construct the engine and extract its protection config.
    var ctorOpts = { initial_state: initialState, design_version: designVersion || null, seed: this.seed };
    // The Simplified PWR profile (#950): an engine create option, passed through only when true,
    // so every other plant's constructor sees exactly the options it always did. THE PROFILE IS
    // THE SERVICE'S, NOT THE CALL'S: every rebuild (reset, start_scenario,
    // start_follow) keeps the current profile unless the caller sets `simplified` explicitly
    // (coordinator decision, 2026-12-16: scenarios and follows keep it).
    // ...but only for the SAME plant: a switch to another plant_id never carries the profile over
    // (critic L5, #950 Phase 1b) — the profile is a PWR2 option and means nothing to another engine.
    var simp = (opts && typeof opts.simplified === 'boolean') ? opts.simplified
             : (this._simplified === true && plantId === this.activePlantId);
    if (simp) ctorOpts.simplified = true;
    this.engine = new Ctor(ctorOpts);
    this._simplified = simp;
    var config = this.engine.getProtectionConfig();
    // 2. (Re)build the Control Layer for this plant (the kernel holds no plant state).
    this.layer = new RD.ControlLayer(this.engine, config);
    // 3. Wire the Instructor slot to the new layer.
    if (this.instructor.connect) this.instructor.connect(this.layer);
    // 4. Initial state already loaded by the engine constructor; reset run state.
    this.activePlantId = plantId;
    // The IC the plant was BUILT from (#563 item 3). _restore used to hard-code
    // hot_full_power, so a rewind or a file load re-scaled a plant started anywhere else.
    this.activeInitialState = initialState || 'hot_full_power';
    this.activeDesignVersion = designVersion || null;
    this.startScript = null;           // any reset cancels the old start's script (#934)
    this.simTime = 0;
    this._sinceEval = 0;  // the protection accumulator rides the timeline (#588)
    this._fineBuf = [];   // timeline moved — stale sub-samples must not splice in
    this.timelineEpoch = (this.timelineEpoch || 0) + 1;   // a new history (constructor note)
    this.playerClock = null;
    var pm = this.procMarks = this.procMarks || null;   // the player's own marks in the Procedures tab, written by the page; they grade and command nothing, and no Rewind changes them. Another plant: they stay, marked `old`, and the page offers to clear them
    if (pm) Object.keys(pm).forEach(function (k) { if (pm[k] && typeof pm[k] === 'object') pm[k].old = 1; });
    this.alarmTimes = {};
    this._critAt = {};   // when each critical alarm last arrived (CRITICAL_AGAIN_S)
    this._rowStopped = null;   // the alarms the due row of a scenario's list has had its stop for (`_rowStops`)
    this._critBack = {};   // the returns that rode and are still judged: since when each is lit, null while it is out (CRITICAL_STAYS_S)
    this._prevTrueState = null;
    this._prevAlarms = null;
    this._prevScrammed = false;
    this._prevWouldTrip = false;
    this._prevSpeedHold = null;
    this._handBackAuthoredSpeed();     // a beat's fast-forward does not outlive its scenario (#913)
    this._prevFailureIds = null;
    this.broadcastMs = NORMAL_MS;
    this.checkpoints = [];             // a fresh plant invalidates the rewind ring
    this._rewindCursor = null;
    this._lastSandboxCpMs = null;
    /* TRY AGAIN (#950 arcade, simplified profile): a fresh plant has no ZERO mark, and its boot
     * point is taken at the FIRST tick — after the board's own lineup, which runs as commands
     * once this call returns. Only the simplified profile arms it; every other plant never pays. */
    this._retryMark = null; this._retryBoot = null; this._retryBootPending = simp === true || plantId === 'pwr_arcade';   /* and the arcade plant (P4) */
    this._resetPacing();
    // Restore the selected register into the rebuilt layer/instructor.
    this.layer.handleCommand({ action: 'set_register', value: this.activeRegister });
    if (this.instructor.setRegister) this.instructor.setRegister(this.activeRegister);
    // The plant's normal automation lineup (e.g. the RBMK AR in AUTO at power).
    if (!(opts && opts.noDefaults) && this.layer.engageDefaults) this.layer.engageDefaults();
    // Engine-side free-play preset lineup (control_state with no automation channel to
    // carry it, e.g. the PWR letdown orifice alignment). Free play only — instructed
    // content (noDefaults) applies its own setup_commands instead.
    if (!(opts && opts.noDefaults) && this.engine.getStartupLineup) {
      var lineup = this.engine.getStartupLineup() || [];
      for (var li = 0; li < lineup.length; li++) this.handleCommand(lineup[li]);
    }
    /* A FRESH PLANT (#811 follow-up): a free-play load nobody has touched yet (the quick tour asks). Cleared by the first plant
     * command (the default branch of handleCommand) and by a restore or rewind; set only here, AFTER the lineup above, whose own
     * commands would otherwise clear it. Instructed content (noDefaults) is never fresh. */
    this.plantFresh = !(opts && opts.noDefaults);
    if (!(opts && opts.noDefaults)) this._beginStartScript();

    // Assemble + broadcast the initial snapshot so the UI renders the start state.
    var snap = this._assembleWithInstructor();
    this._broadcast(snap);
    return snap;
  };

  /* A SCRIPTED FREE-PLAY START (#934): `RD.FREE_PLAY_STARTS[initial_state]` (scenarios/start_*.js)
   * gives a starting condition a lineup (`setup`) and timed plant commands (`events`, `at` in plant
   * seconds after the player's `begin_start_script`). Nothing fires until that command.
   * `startScript` is { id, armed_at (sim time of the press, or null), fired (events gone) }. It
   * rides the save, so a rewind or a load puts back the countdown, the press and what has fired. */
  function copyScript(ss) { return ss ? { id: ss.id, armed_at: ss.armed_at, fired: ss.fired, done: (ss.done || []).slice(), tag_off: !!ss.tag_off } : null; }
  /* A SAVE STORES CHECKED ROWS BY NUMBER, so it records the list's revision (`list.rev`, 1 when absent) and a load from an
   * older revision renumbers through `list.renumber[savedRev]` (old index -> new index). Text review 2026-12-15: Three Mile
   * Island's rows 4-6 and 9-10 changed places; test/run_start_tmi2.js loads a rev-1 save. */
  SimulationService.prototype._startScriptSave = function () {
    var b = copyScript(this.startScript), def = b && this._startDef(b.id, this.activePlantId);
    if (b) b.list_rev = (def && def.list && def.list.rev) || 1;
    return b;
  };
  function renumberDone(done, def, savedRev) {
    var L = def && def.list, cur = (L && L.rev) || 1, map = L && L.renumber && L.renumber[savedRev || 1];
    if ((savedRev || 1) === cur || !map) return done;
    return done.map(function (i) { return map[i] === undefined ? i : map[i]; }).filter(function (i) { return i !== null; });   // null: the row is gone
  }
  SimulationService.prototype._startDef = function (id, plantId) {
    var all = RD.FREE_PLAY_STARTS, d = all && Object.prototype.hasOwnProperty.call(all, id) ? all[id] : null;
    return d && d.plant_id === plantId ? d : null;
  };
  SimulationService.prototype._beginStartScript = function () {
    var def = this._startDef(this.activeInitialState, this.activePlantId);
    if (!def) return;
    this.startScript = { id: this.activeInitialState, armed_at: null, fired: 0, done: [] };
    this._setSpeed(1, false);   // a start opens at real time: the clock kept the last plant's 10x (played 2026-12-27)
    /* the window a start's `lineup` commands need (pwr2_shell applyCommand); closed whatever a setup row throws */
    var eng = this.engine;
    if (eng) eng._startSetupOpen = true;
    try { for (var i = 0; i < (def.setup || []).length; i++) this.layer.handleCommand(def.setup[i]); }
    finally { if (eng) eng._startSetupOpen = false; }
  };
  // Fire every event due at sim time `t`, in order. True = something fired (the broadcast ends there).
  SimulationService.prototype._stepStartScript = function (t) {
    var ss = this.startScript, def = this._startDef(ss.id, this.activePlantId), fired = false;
    var evs = (def && def.events) || [];
    while (ss.fired < evs.length && t >= ss.armed_at + evs[ss.fired].at - 1e-9) {
      var cmds = evs[ss.fired++].commands;          // counted before it runs: a throw never repeats it
      for (var i = 0; i < cmds.length; i++) this.layer.handleCommand(cmds[i]);
      fired = true;
    }
    return fired;
  };
  /* ONE CONDITION OF A ROW'S `done` (or of the verdict below): equal to `v`, or at or past `min` / `max`, on the true state or,
   * with `ch: 'instr'`, on the instrument channel the tile draws. `any: [...]` (layman pass 2026-12-15, Three Mile Island's heater
   * band): met when one of them is. "OFF above 1,050 psi" is (heaters off) OR (the tile at or under 1,050); the row ticked on
   * MANUAL at 1,103 psi before. `ch: 'ctl'` reads the engine's control state (getControlState), the selector the player
   * set rather than what the plant did with it: Three Mile Island's heater row grades `heater_auto` there (2026-12-16), where a
   * pressure proxy for "not AUTO" un-checked the row with the heaters correctly OFF while the restarted ECCS pushed pressure past
   * it. `ctl` is an object or a function returning one (read only when a condition asks for it). RD.startVerdict passes no `ctl`, so a
   * verdict case cannot use `ch: 'ctl'` (it would never be met). `clock: s` (2026-12-23): at or past `s` plant seconds since the
   * accident began (`since`, the clock the panel shows); for a `cue` whose reading was there hours before the step's time. */
  function startCondMet(c, ts, ins, ctl, since) {
    if (c.any) return c.any.some(function (k) { return startCondMet(k, ts, ins, ctl, since); });
    if (c.clock != null) return since != null && since >= c.clock - 1e-6;
    var src = c.ch === 'instr' ? ins : c.ch === 'ctl' ? (typeof ctl === 'function' ? ctl() : ctl) : ts;
    var x = (src || {})[c.p];
    return c.min != null ? x >= c.min : c.max != null ? x <= c.max : x === c.v;
  }
  RD.startCondMet = startCondMet;   // ui/app.js: a cued row's card lights only once its reading is there (`cue`)
  /* THE VERDICT *(layman pass 2026-12-15, Three Mile Island: "The ending gives no verdict")*: `list.verdict` is
   * `{ after: <row id>, cases: [{ if: <condition>, text }, ..., { text }] }`. Once the row with that `done.id` is checked, the
   * first case whose `if` holds (or that has none) replaces the list's `end` line; null before, but for a case marked `now`, which
   * needs no row (Three Mile Island's melted core). Read by ui/app.js. */
  RD.startVerdict = function (list, ts, ins, done) {
    var v = list && list.verdict, rows = [], at = -1;
    if (!v || !v.cases) return null;
    list.parts.forEach(function (p) { rows = rows.concat(p.rows); });
    rows.forEach(function (r, i) { if (r[3] && r[3].done && r[3].done.id === v.after) at = i; });
    var over = at >= 0 && (done || []).indexOf(at) >= 0;
    for (var i = 0; i < v.cases.length; i++) {
      var c = v.cases[i];
      if (!over && !c.now) continue;
      if (!c.if || [].concat(c.if).every(function (k) { return startCondMet(k, ts, ins); })) return c.text;
    }
    return null;
  };
  /* THE CURRENT ROW, by its number in the list, -1 for none (before the start button, and once every row is checked). The list and the phone's step line (startPhoneLine, both ui/app.js) ask here, and the tests' players */
  RD.startCurRow = function (s, flat) {
    var sst = s.metadata.start_script, done = sst.done || [];
    /* AN EVENT THE PLAYER HAS GONE PAST IS NOT WAITED FOR (#972, 2026-12-23): on the saved-core route "The fuel is damaged" never
     * checks, stood as the current row, and no later step lit its card. An unchecked event with a checked step of the player's below it
     * is skipped; the player's own unchecked step is skipped only where its `only` condition says it does not apply (Three Mile Island's
     * steps after the damage, on a core the player saved). */
    var pastE = function (k) { var o = flat[k][3]; if (o && o.only && ![].concat(o.only).every(function (c) { return startCondMet(c, s.true_state, s.instruments); })) return true;
      return !(flat[k][3] && flat[k][3].act) && flat.some(function (r, j) { return j > k && r[3] && r[3].act && done.indexOf(j) >= 0; }); };
    if (sst.armed_at != null) for (var k = 0; k < flat.length; k++) if (done.indexOf(k) < 0 && !pastE(k)) return k;
    return -1;
  };
  /* CHECK OFF THE LIST'S ROWS. `done` holds the checked rows' numbers, counted down the whole list.
   * Display only: nothing grades or acts on it. Rewind and a save carry it, so a row un-checks with
   * the plant that checked it. */
  SimulationService.prototype._checkStartRows = function (ts, ins, at) {
    var ss = this.startScript, def = ss && this._startDef(ss.id, this.activePlantId);
    if (!def || !ss.fired || !def.list) return;
    var done = ss.done || (ss.done = []), ids = {}, rows = [], now = at != null ? at : this.simTime, held = this._startHeld || (this._startHeld = {});
    var peak = this._startPeak || (this._startPeak = {});
    /* THE TIMED MAPS FOLLOW THE CLOCK (critic 2026-12-18 R2-M1): a rewind or a restore keeps the start's id and armed_at, so
     * keying on those alone let a pre-rewind peak or hold survive, and a "peaked" row ticked at once while the
     * plant was still rising. Plant time going backwards starts both again (the restore path also clears them). */
    var back = this._startLastNow != null && now < this._startLastNow - 1e-6 && RD.__startKeepTimed !== true;   // the hook: test-only, an injection that skips the reset (run_start_slb INJECT=rw_keep)
    this._startLastNow = now;
    if (back || this._startHeldKey !== ss.id + '|' + ss.armed_at) { held = this._startHeld = {}; peak = this._startPeak = {}; this._startHeldKey = ss.id + '|' + ss.armed_at; }
    def.list.parts.forEach(function (part) { rows = rows.concat(part.rows); });
    var eng = this.engine, ctlC = null, ctl = function () { return ctlC || (ctlC = (eng && eng.getControlState && eng.getControlState()) || {}); };
    /* A LIVE ROW THE LIST HAS UNDONE STAYS CHECKED *(OWNER, 2026-12-15, Davis-Besse playthrough: "After the last step
     * and the pzr filled again, the "when level falls below..." step became white again.")*: a later row on the SAME
     * plant value, checked after this one, is the list itself asking for the opposite (START, then STOP), so this
     * row stops following the plant. A live row nothing later reverses (a block valve, AFW left running) still
     * follows it both ways. `done` is kept in check-off order, so this needs no new saved state. Un-checks are decided
     * after the pass: the reversing row checks in the same pass, later in the list (the STOP that stops the START). */
    var drop = [];
    function reversed(i, p) {
      for (var j = i + 1; j < rows.length; j++) {
        var dj = rows[j][3] && rows[j][3].done;
        if (dj && dj.p === p && done.indexOf(j) > done.indexOf(i)) return true;
      }
      return false;
    }
    rows.forEach(function (row, i) {
      var d = row[3] && row[3].done, at = done.indexOf(i);
      if (!d) return;
      /* `ch: 'instr'` grades the instrument channel the tile draws (`instruments[c.p]`), not the true state */
      var met = function (c) { return startCondMet(c, ts, ins, ctl, now - ss.armed_at - def.events[0].at); };
      /* `and`: more conditions, same shape (one or an array), that must all hold too */
      var ok = (!d.after || [].concat(d.after).some(function (k) { return ids[k]; })) && met(d) && (!d.and || [].concat(d.and).every(met));
      /* `hold`: seconds the whole condition must stay true before the row checks (a noisy channel's first dip is not
       * "settles"). Not saved: after a load or rewind the hold starts again. */
      if (d.hold && at < 0) {
        if (!ok) delete held[i];
        else { if (held[i] == null) held[i] = now; ok = now - held[i] >= d.hold - 1e-6; }
      }
      /* `peak: delta` (critic 2026-12-18, #960): the condition held and the row's own value has since fallen `delta` (its units)
       * below the highest it read while held -- "peaked", not "reached N", so a retune that moves the peak a tenth of a psi
       * cannot strand it. Not saved: after a load or rewind the running maximum starts again from the loaded value.
       * DELTA MUST EXCEED THE CHANNEL'S NOISE, or a noise dip on the way up reads as the peak: grade it on the true state
       * (the default), not `ch: 'instr'` -- a noisy instrument channel is refused with a warning and graded as true state. */
      if (d.peak && at < 0) {
        if (d.ch === 'instr' && !d._peakWarned) { d._peakWarned = true; if (typeof console !== 'undefined') console.warn('start row ' + (d.id || i) + ': `peak` on an instrument channel is refused (noise); graded on the true state'); }
        var pvl = (ts || {})[d.p];
        if (!ok) delete peak[i];
        else { peak[i] = peak[i] == null ? pvl : Math.max(peak[i], pvl); ok = pvl <= peak[i] - d.peak; }
      }
      if (ok && at < 0) done.push(i);
      /* `keep` (one or an array, all of them): a checked `live` row does not un-check while this holds: the plant, not the player, took the condition away (Three Mile Island's
       * HEATER AUTO: a PRESSURIZER LEVEL under 17 % cuts the heaters for under a minute and gives them back, still in AUTO). */
      else if (!ok && at >= 0 && d.live && !(d.keep && [].concat(d.keep).every(met))) drop.push(i);
      if (d.id && (ok || at >= 0)) ids[d.id] = true;
    });
    drop.forEach(function (i) { if (!reversed(i, rows[i][3].done.p)) done.splice(done.indexOf(i), 1); });
  };
  /* WHEN A ROW IS OVERDUE *(OWNER, 2026-12-15: "for all scenarios, when the time is up for a step, turn that step
   * yellow.")*: plant seconds from the accident's first event (the clock the panel shows), or null for none. ONLY A
   * STEP THE PLAYER TAKES (`act`) falls due (critic round 1): a row that reports what the plant did is late only
   * because of something earlier (an MSIV shut at 5 s puts the inside break's CTMT rows 0.5-2.5 min past due), so
   * amber there would blame the wrong row. The printed time (`row[0]`: "8 min", "1 h 50 min", "2½ min") is the
   * typical time, gated against the list's own route by each start's runner; the step falls due a minute or 10 %
   * after it, whichever is longer, so a player on pace never sees it late. `row[3].due`: a number overrides (any
   * row); `false` gives none (a step cued on the plant, "when level falls below 95 %", not on the clock). */
  /* THE TIME COLUMN'S SIX FORMS (text review 2026-12-15, inbox/fable_text_review.md (a)): `5 min` a moment, `from 5 min`
   * a state that starts, `by 5 min` a trend that ends, `1–5 min` a spread, `~1 h 50 min` a step cued on a reading,
   * `if` a step most players never reach. RD.startRowTime returns { kind: 'at'|'from'|'by'|'range'|'cue'|'if', t, lo }
   * in plant seconds (`t` the time the row is read against, a range's upper end; `lo` a range's lower end), or null.
   * A step falls due only on the clock: a cued (`~`) or `if` step never does. test/run_start_row_time.js gates it. */
  function startDur(str, unit) {
    var ms = /^(\d+) min ([1-5]?\d) s$/.exec(String(str).trim()); if (ms) return +ms[1] * 60 + +ms[2];   // "1 min 20 s"
    var m = /^(?:(\d+) h)?\s*(?:(\d+)(½)?\s*(min|s)?)?$/.exec(String(str).trim());
    if (!m || !(m[1] || m[2])) return null;
    var u = m[4] || (m[1] ? 'min' : unit);
    if (m[2] && !u) return null;
    return (m[1] ? +m[1] * 3600 : 0) + (m[2] ? (+m[2] + (m[3] ? 0.5 : 0)) * (u === 's' ? 1 : 60) : 0);
  }
  RD.startRowTime = function (text) {
    var s = String(text == null ? '' : text).trim(), m, k = 'at', hi, lo, u;
    if (!s) return null;
    if (/^(if|any time)\b/i.test(s)) return { kind: 'if', t: null };
    if ((m = /^(~|from |by )\s*(.*)$/.exec(s))) { k = m[1] === '~' ? 'cue' : m[1].trim(); s = m[2]; }
    if (k === 'at' && (m = /^(.+?)\s*[–-]\s*(.+)$/.exec(s))) {
      hi = startDur(m[2]); u = /(min|s)\s*$/.exec(m[2]);
      lo = hi == null ? null : startDur(m[1], u ? u[1] : null);
      return hi == null || lo == null || lo > hi ? null : { kind: 'range', t: hi, lo: lo };
    }
    hi = startDur(s);
    return hi == null ? null : { kind: k, t: hi };
  };
  RD.startRowDue = function (row) {
    var o = row && row[3];
    if (o && o.due === false) return null;
    if (o && typeof o.due === 'number') return o.due;
    if (!o || !o.act) return null;
    var w = RD.startRowTime(row[0]);
    if (!w || w.kind === 'cue' || w.kind === 'if') return null;
    return Math.round(w.t + Math.max(60, 0.1 * w.t));
  };
  // What the snapshot says about it: null, or the script with the plant seconds left to its first event.
  SimulationService.prototype._startScriptBlock = function () {
    var ss = this.startScript;
    if (!ss) return null;
    var def = this._startDef(ss.id, this.activePlantId), b = copyScript(ss);
    b.starts_at = ss.armed_at == null ? null : ss.armed_at + def.events[0].at;
    return b;
  };

  // ----------------------------------------------------------- the step loop (§3)
  // One broadcast cycle: inner physics steps (fixed dt), evaluate, assemble, emit.
  SimulationService.prototype.tick = function () {
    if (!this.running || !this.engine) return null;
    if (this._retryBootPending) { this._retryBootPending = false; this._retryBoot = this.saveState(); }   // TRY AGAIN's boot point (#950)
    // PHYSICS COST, measured here because only this function knows where the step loop
    // begins and ends. Recorded on the SERVICE INSTANCE, deliberately not on the snapshot:
    // the snapshot is a contract (CONTEXT.md §6.3, gated by run_contract) and a profiling
    // number has no business in it. The UI reads `_perfStepMs` if it cares; nothing breaks
    // if it does not. Two clock reads per broadcast — see ui/perf.js on why this has to be
    // cheap enough not to appear in its own measurement.
    var _perfT0 = this._perfNow();
    var dt = this._stepDt();           // the TIER's step (#625), finer on WARP while inventory is being lost
    var steps = this._stepsPerBroadcast(dt);
    /* A RUNNING WALKTHROUGH IS GRADED ONCE PER PLANT-SECOND (#912). The instructor is stepped once
     * per broadcast, 6 plant-s at 60x and 360 at 3600x, so its five-in-a-row acceptance debounce
     * and its step clocks (`inject_delay_s`, `act_pause_s`) ran on broadcasts, not plant time:
     * Continue lit 28 plant-minutes late. GRADE_S is 10x's own broadcast, so 1x to 10x never enter
     * this path. The broadcast ends where the grading needs the service, which is why the plant
     * is the same plant: only the broadcast instant moves. */
    var gradeEvery = steps * dt > GRADE_S + 1e-9 && this.instructor.gradeWalkthrough ? GRADE_S : 0;
    var sinceGrade = 0, gradedStep = -1;
    /* A GUIDED START'S ROWS ARE CHECKED ONCE PER PLANT-SECOND TOO (critic round 3, 2026-12-15). They were checked once
     * per broadcast (in _plantSnapshot), 60 plant-s at 600x and 360 at 3600x: the outside break's first row (break flow
     * high for ~25 s) was stepped over, and the trip row after it never ticked. Same GRADE_S as the walkthrough; 1x to
     * 10x never enter this path, and the broadcast's own check below still runs on the final readings. */
    var ssRows = this.startScript, rowEvery = steps * dt > GRADE_S + 1e-9 && ssRows && ssRows.fired ? GRADE_S : 0, sinceRows = 0;
    /* THE STEP BUDGET (#625). `steps` is a REQUEST; the loop below stops when the wall budget
     * is spent and credits only what it stepped. Armed on the timer path only, so
     * advanceCycles() and every headless runner still get the full count. The plant is the
     * same plant either way — same dt, same order — only the broadcast instants move, and
     * the protection, automation and sampling cadences are all in sim time already.
     *
     * PER TIER SINCE #631 — see `_budgetForTier`. Read ONCE, before the loop: a tier that drops
     * mid-broadcast (`_dropWarp`) breaks out of the loop on the same step, so re-reading it
     * inside would only ever change the budget of a loop that is already ending. */
    var budgetMs = (this._budgetArmed && _perfT0 != null) ? this._budgetForTier() : 0;
    var stepped = 0;
    this._warpDrop = null;
    /* THE PROTECTION CADENCE CARRIES ACROSS BROADCASTS (#588). This was `var sinceEval = 0;`
     * — a per-tick LOCAL — so the accrued sim time since the last evaluation was thrown away
     * at every broadcast boundary and the post-loop call below (then unconditional) put a
     * FLOOR of one evaluation per broadcast under the rate. Above 1x that floor is far below
     * the cadence and invisible; at 1x, where the broadcast halves to 50 ms in a transient, it
     * IS the cadence. Measured before the fix: 10.85 evaluations per sim-second at 1x against
     * 10.00 at 10x / 30x / 60x, and a large break with the station blacked out read 267.31 psi
     * at 200 s at 1x against 269.87 at 10x — 0.96 %, which is the whole ballgame at the
     * blowdown cliff #588 records. Gated by `test/run_service_invariance.js`. */
    var sinceEval = this._sinceEval || 0;
    // Fine chart sampling. The interval is the LARGER of the fixed sim-time grid and what
    // fits in the per-broadcast cap, so resolution is constant in sim time at ordinary
    // speeds and degrades gracefully instead of exploding at extreme ones: at 60× the
    // broadcast carries 6 s of sim and yields 30 samples at 0.2 s; at 3600× it carries 360 s
    // and yields 60 at 6 s — still ~1 per plot pixel on the widest window, where the OLD
    // path gave one sample per 360 s. Cost is bounded by CHART_FINE_MAX at any acceleration.
    var fineEvery = 0, subEvery = 0;
    if (this._fineSampler) {
      var simPerBroadcast = steps * dt;
      fineEvery = Math.max(CHART_FINE_SEC, simPerBroadcast / CHART_FINE_MAX);
      subEvery = Math.max(dt, simPerBroadcast / CHART_SUB_MAX);
      if (subEvery > fineEvery) subEvery = fineEvery;   // at least one sample per bucket
    }
    var sinceFine = 0, sinceSub = 0, acc = null;
    for (var i = 0; i < steps; i++) {
      // Automation channels run in-stack at physics rate (fixed sim-time
      // cadence inside), reading the previous step's instruments — so
      // controllers behave identically at any time acceleration.
      if (this.layer.stepAutomation) this.layer.stepAutomation(dt);
      this.engine.step(dt);
      stepped = i + 1;
      // A scripted start's timed event (#934), on plant time at any speed. Ends the broadcast.
      if (this.startScript && this.startScript.armed_at != null && this._stepStartScript(this.simTime + stepped * dt)) break;
      // Protection is on a SIM-time cadence, not a per-broadcast one (#153): the
      // reactor gets the same protection at 3600× as at 1×. The last step is left
      // to the post-loop call below so the evaluation the snapshot is assembled
      // from is always the one taken on the final readings — that also makes 1×
      // (5 steps, cap reached exactly at i = 4) identical to the old single call.
      // `getInstruments()` is a pure read of `instruments.reading`; the noise PRNG
      // advances inside `engine.step`, so evaluating more often perturbs no stream.
      sinceEval += dt;
      // Fine chart sample. Taken INSIDE the step loop, after the step, so it sees the plant
      // at that sim instant rather than only at broadcast boundaries. The sampler is the
      // UI's, and it returns whatever small object it needs — the service never learns what
      // a "series" is. Skipped on the last step: the post-loop broadcast carries that
      // instant anyway, and sampling it twice would double-weight it in the chart's buckets.
      sinceFine += dt;
      sinceSub += dt;
      if (subEvery && sinceSub >= subEvery - 1e-9) {
        acc = foldExtremes(acc, this._fineSampler(
          this.engine.getInstruments(), this.engine.getTrueState(),
          this.engine.getControlState ? this.engine.getControlState() : null,
          this.layer.getSetpoints ? this.layer.getSetpoints() : null));
        sinceSub = 0;
      }
      if (fineEvery && acc && sinceFine >= fineEvery - 1e-9 && i < steps - 1) {
        acc.t = this.simTime + (i + 1) * dt;
        this._fineBuf.push(acc);
        acc = null;
        sinceFine = 0;
      }
      if (sinceEval >= PROTECTION_DT - 1e-9 && i < steps - 1) {
        // `sinceEval` is the SIM time this evaluation covers, and it is passed so the alarm
        // minimum on-time accrues in plant seconds rather than in evaluations. That is what
        // makes the hold identical at 1x and at 3600x — the same property #153 established
        // for the protection cadence itself, and for the same reason.
        this.layer.evaluate(this.engine.getInstruments(), sinceEval);
        var covered = sinceEval;
        sinceEval = 0;
        /* THE WARP WATCH (#625) rides the protection cadence: on WARP every step is one
         * evaluation, so a transient is caught within WARP_DT of sim. The loop STOPS here —
         * the rest of this broadcast would have been stepped at a dt the plant has just
         * shown it cannot take. `stepped` already holds the count credited below. */
        this._watchAt = this.simTime + stepped * dt;
        this._critLook(null, this._watchAt);
        if (this._tier === 'warp') {
          var why = this._warpWatch(covered);
          if (why) { this._dropWarp(why); break; }
          if (this._stepDt() < dt) break;      // a leak just opened: the rest at the finer step (next tick)
        }
        if (this._damageNear(this._watchAt)) break;
      }
      sinceRows += dt;
      if (rowEvery && sinceRows >= rowEvery - 1e-9 && i < steps - 1) {
        sinceRows = 0;
        this._checkStartRows(this.engine.getTrueState(), this.engine.getInstruments(), this.simTime + stepped * dt);
      }
      sinceGrade += dt;
      if (gradeEvery && sinceGrade >= gradeEvery - 1e-9 && i < steps - 1) {
        sinceGrade = 0; gradedStep = stepped;
        if (this._gradeWalkthrough(this.simTime + stepped * dt)) break;
      }
      if (budgetMs && (i % BUDGET_CHECK_EVERY) === BUDGET_CHECK_EVERY - 1 && i < steps - 1 &&
          this._perfNow() - _perfT0 > budgetMs) break;
    }
    /* The final evaluation covers whatever sim time has accrued since the last one — NOT
     * PROTECTION_DT, which would over-count at 1x where the loop above never fires.
     *
     * ⚠ AND IT IS CONDITIONAL SINCE #588. Unconditional, it fired once per broadcast whatever
     * had accrued, which is what put a floor under the evaluation rate. Conditional, 1x at the
     * ordinary 100 ms cadence is UNCHANGED — five steps accrue exactly PROTECTION_DT and this
     * call is still the one the snapshot is assembled from — while 1x under the 50 ms transient
     * cadence now carries its 0.04-0.06 s forward instead of evaluating on it. The epsilon is
     * the same idiom the fine sampler above uses: 0.02 does not sum exactly in binary, and a
     * 1e-17 shortfall must not silently double the protection interval. */
    if (sinceEval >= PROTECTION_DT - 1e-9) {
      this.layer.evaluate(this.engine.getInstruments(), sinceEval);   // trips/actuations/alarms on the new readings (HR1)
      var coveredLast = sinceEval;
      sinceEval = 0;
      this._critLook(null, this.simTime + stepped * dt);
      if (this._tier === 'warp' && !this._warpDrop) {
        this._watchAt = this.simTime + stepped * dt;
        var whyLast = this._warpWatch(coveredLast);
        if (whyLast) this._dropWarp(whyLast);
      }
    }
    this._sinceEval = sinceEval;
    /* CREDIT WHAT WAS STEPPED, never the request (#625). `steps * PHYSICS_DT` unconditional
     * is how a clock runs ahead of its physics silently (pwr2_kinetics.js:38). */
    this.simTime += stepped * dt;
    this._watchAt = null;   // plant time inside the loop, for the alarm memory only: at 3600x a broadcast is six plant-minutes
    this._lastSpanS = stepped * dt;

    // Stop the clock BEFORE broadcasting: subscribers run synchronously inside _broadcast,
    // so timing past this point would fold the UI's render into the physics figure and
    // make every transient look compute-bound. Separating the two stages is the whole
    // reason the measurement exists.
    if (_perfT0 != null) this._perfStepMs = this._perfNow() - _perfT0;
    this._perfSteps = stepped;
    this._perfStepsRequested = steps;
    // Achieved acceleration (#581, folded into #625): sim stepped per wall second between
    // consecutive TIMER ticks, smoothed. Meaningless off the timer path, so null there.
    if (this._budgetArmed) {
      var wallNow = this._now();
      if (this._lastTickWallMs != null && wallNow > this._lastTickWallMs) {
        var inst = (stepped * dt) / ((wallNow - this._lastTickWallMs) / 1000);
        this._achieved = this._achieved == null ? inst : this._achieved + 0.3 * (inst - this._achieved);
      }
      this._lastTickWallMs = wallNow;
    }

    var snap = this._assembleWithInstructor(gradedStep === stepped);
    this._broadcast(snap);
    this._updateCadence(snap);
    this._maybeSandboxCheckpoint();
    return snap;
  };

  // Sandbox rewind (free play): with no scenario/walkthrough loaded the ring
  // fills on a fixed cadence instead of beat boundaries, so the player can
  // always jump back. Never runs while the Instructor owns the ring — an
  // authored rewind's step arithmetic depends on exact ring contents.
  //
  // The cadence is REAL time, not sim time (#137, OWNER 2026-07-31: "The rewind
  // cadence should be 20 seconds real time not sim time."). A sim-time cadence
  // made the ring span REWIND_CAP × spacing of *sim* seconds at every
  // acceleration, so the faster you ran the less of your own life you could go
  // back through — measured, the whole 32-slot ring covered 465.9 s of real time
  // at 1× but only 3.1 s at 600×, which is precisely the case (a long
  // fast-forward) where the player needs to reach back. On a wall clock the ring
  // always spans about REWIND_CAP × 20 s ≈ 10.7 minutes of the player's life,
  // and each slot covers more sim the faster you run.
  //
  // Measured off tick(), not off a timer, so a throttled or backgrounded tab
  // simply lays the checkpoint on its first tick after the interval rather than
  // losing it. `_now` is a seam so tests can drive the clock (a headless runner
  // burns no wall time, so a real Date.now() cadence would never fire).
  var SANDBOX_CP_SPACING_MS = 20000;
  SimulationService.prototype._now = function () { return Date.now(); };
  SimulationService.prototype._maybeSandboxCheckpoint = function () {
    if (this.instructor && this.instructor.mode) return;
    /* a running walkthrough lays its own checkpoint on every step boundary (#660 item 17), and a
     * 20 s sandbox mark in between would make "back one step" land mid-step */
    if (this.instructor && this.instructor.checklist) return;
    var now = this._now();
    if (this._lastSandboxCpMs != null && now - this._lastSandboxCpMs < SANDBOX_CP_SPACING_MS) return;
    this._lastSandboxCpMs = now;
    this._pushCheckpoint();
  };

  // Grade a running walkthrough at sim time `t`, inside the step loop. True = end the broadcast.
  SimulationService.prototype._gradeWalkthrough = function (t) {
    var c = this.instructor.checklist;
    if (!c || c.complete) return false;
    var was = this.simTime;
    this.simTime = t;                  // the snapshot is stamped with the instant it is taken
    try { return this.instructor.gradeWalkthrough(this._plantSnapshot(), t); }
    finally { this.simTime = was; }
  };
  SimulationService.prototype._stepsPerBroadcast = function (dt) {
    // Acceleration = more fixed-dt steps per broadcast (see deviation note). The dt is the
    // TIER's (#625): PHYSICS_DT on PLAY, WARP_DT on WARP.
    return Math.max(1, Math.round(this.timeAcceleration * (this.broadcastMs / 1000) / (dt || this._dt)));
  };
  /* THE STEP THIS TICK TAKES. The tier's, except that on WARP the engine may ask for a finer one
   * (#911): 0.5 s was ruled for quiet regimes and is past the cliff on a leaking plant. */
  SimulationService.prototype._stepDt = function () {
    if (this._tier !== 'warp' || !this.engine.warpStepLimit) return this._dt;
    return Math.min(this._dt, this.engine.warpStepLimit() || this._dt);
  };

  // ------------------------------------------------------------ pacing (#625)
  // Opt-in from the control room. `stepBudgetMs` bounds the wall time one broadcast may spend
  // stepping physics (the loop stops early and credits only what it stepped — the plant is
  // unchanged, only the broadcast instants move); `warpStepBudgetMs` is the same bound for the
  // WARP tier (#631) and falls back to `stepBudgetMs` when unset, so nothing changes for a
  // caller that never opts in; `warp` enables the WARP tier; `warpDt` is a TEST SEAM for
  // run_warp_tier's "the cliff is real" check and nothing else should set it.
  SimulationService.prototype.configurePacing = function (opts) {
    opts = opts || {};
    if (opts.stepBudgetMs != null) this.pacing.stepBudgetMs = Math.max(0, +opts.stepBudgetMs || 0);
    if (opts.warpStepBudgetMs != null) this.pacing.warpStepBudgetMs = Math.max(0, +opts.warpStepBudgetMs || 0);
    if (opts.warp != null) this.pacing.warp = !!opts.warp;
    if (opts.warpDt != null && opts.warpDt > 0) this.pacing.warpDt = +opts.warpDt;
    this._applyTier();
    return this.pacing;
  };
  /* WHICH BUDGET THIS TIER SPENDS (#631). PLAY holds back 60 of the 100 ms broadcast for input
   * and paint, which is what a 1x..60x plant needs — a transient is exactly when the player is
   * clicking. WARP is the opposite case by construction: it exists only on a quiet plant and
   * DROPS to 60x on any transient (`_warpWatch`), so that headroom sits idle while the physics
   * is the only thing with work to do. Holding it back capped WARP at what 40 ms buys (#631;
   * the owner's machine read 800x against a requested 3600x).
   *
   * MEASURED IN THE BROWSER, 70 against 40, 20 s wall at a requested 3600x (Playwright
   * Chromium, headless, shipped shell): hot full power 671x -> 931x, cold shutdown 765x ->
   * 1,082x, i.e. +39 %. NOT the +75 % the budget ratio implies, and the difference is NOT in
   * this function: `_reschedule` arms its setTimeout AFTER the tick returns, so the period is
   * broadcastMs PLUS the tick's own cost — 225 steps per 145 ms before, 375 per 175 ms after.
   * Every ms of budget therefore buys a step and lengthens the period it is spent in. 70 keeps
   * 30 ms for a DOM pass that measures 8 ms on a board with nothing to animate.
   *
   * Unset (0) means "no separate WARP budget" and falls back to the PLAY one — a caller that
   * never opts in gets exactly the service it had. */
  SimulationService.prototype._budgetForTier = function () {
    if (this._tier === 'warp' && this.pacing.warpStepBudgetMs > 0) return this.pacing.warpStepBudgetMs;
    return this.pacing.stepBudgetMs;
  };
  SimulationService.prototype._resetPacing = function () {
    this._tier = 'play'; this._dt = PHYSICS_DT;
    this._warpLockedUntil = 0; this._warpLockWhy = null;
    this._warpPrev = null; this._warpDrop = null; this._speedNote = null;
    this._dmgWatch = null; this._dmgStop = null;
    this._lastRapid = false; this._lastCladRate = 0; this._cladHist = []; this._cladT = 0; this._lastSpanS = 0;
    this._achieved = null; this._lastTickWallMs = null;
    this._applyTier();
  };
  // High-resolution wall clock seam (tests fake it to drive the budget deterministically).
  // null, not 0, when there is no clock: a reading of 0 is a legitimate first sample.
  SimulationService.prototype._perfNow = function () {
    return (typeof performance !== 'undefined' && performance.now) ? performance.now() : null;
  };
  // Every speed change comes through here — the player's button, a beat's `speed:`, a restore.
  // `authored` speeds never warp. A WARP request the plant cannot take is landed at
  // WARP_DROP_SPEED and reported on the next broadcast as a speed_snap the UI toasts.
  SimulationService.prototype._setSpeed = function (value, authored) {
    var v = +value;
    if (!(v > 0)) v = 1;
    this._authoredSpeed = authored ? (v > 1) : false;
    if (!authored && this.pacing.warp && v >= WARP_MIN_SPEED) {
      var why = this._warpBlocked();
      if (why) {
        v = Math.min(v, WARP_DROP_SPEED);
        this._speedNote = { reason: 'warp_locked', detail: why };
      }
    }
    this.timeAcceleration = v;
    this._applyTier();
    return null;
  };
  /* A SCENARIO'S SPEED ENDS WITH THE SCENARIO (#913). A beat-authored speed above 1x carries `_authoredSpeed`, which
   * disarms the alarm attention stop. Reset and stop_scenario / stop_follow left both in place, so free play inherited
   * the 60x and a new alarm no longer dropped the clock (audit #839 F5: 39 s to the trip against 6 s). Hand the clock
   * back to 1x with the stop armed. A speed the PLAYER pressed is his and stays (#691 keeps the rung across a pause). */
  SimulationService.prototype._handBackAuthoredSpeed = function () {
    if (!this._authoredSpeed) return;
    this.timeAcceleration = 1.0;
    this._authoredSpeed = false;
    this._applyTier();
  };
  // Derive the tier from the state — the ONE place `_dt` is written.
  SimulationService.prototype._applyTier = function () {
    var warp = this.pacing.warp && !this._authoredSpeed && this.timeAcceleration >= WARP_MIN_SPEED;
    var tier = warp ? 'warp' : 'play';
    if (tier !== this._tier) {
      this._tier = tier;
      this._warpPrev = null;           // the in-loop watch re-arms from the first WARP evaluation
      this._warpCladHist = []; this._warpCladT = 0;
    }
    this._dt = warp ? this.pacing.warpDt : PHYSICS_DT;
  };
  // Why WARP cannot be entered right now, or null. Reads what the last broadcast established:
  // the quiet timer any event starts, the rate of change it measured, the loop's Courant
  // report and the model's own hold.
  SimulationService.prototype._warpBlocked = function () {
    if (!this.engine) return 'no plant';
    /* NO QUIET TIMER *(OWNER, 2026-09-08, #660: "Warp lock should not have a time out, it should
     * either be locked or not.")*. The 30-plant-second `_warpLockedUntil` that every event used to
     * start is gone: a drop still happens on the event, and afterwards WARP is refused only while
     * a LIVE condition stands — the rate detector, a model hold, the loop's Courant limit. At 1x
     * the timer had been 30 wall-seconds of a button that did nothing (#655). */
    if (this._lastRapid) return 'plant in transient';
    var ts = this.engine.getTrueState ? this.engine.getTrueState() : null;
    if (ts && (ts.beyond_model === true || ts.model_held === true)) return 'model held';
    if (ts && ts.core_uncovered_frac > CORE_UNCOVERED_FRAC) return 'core uncovered';
    if (this._lastCladRate > CLAD_HEAT_C_PER_S) return 'cladding heating';
    var rep = this.engine.getStepReport ? this.engine.getStepReport() : null;
    if (rep && rep.courant_limit_s > 0 && this.pacing.warpDt / rep.courant_limit_s > WARP_COURANT_MAX_SUB) return 'loop transient';
    return null;
  };
  // Kept as the one place an event's reason is recorded (the info line prints it); it no longer
  // starts a timer (#660 — "either locked or not").
  SimulationService.prototype._lockWarp = function (why) {
    this._warpLockWhy = why;
  };
  // THE IN-LOOP WATCH. Called right after every protection evaluation while on WARP, with the
  // sim seconds that evaluation covered. Returns a reason to drop the tier, or null. Reads the
  // control layer (trip latch, failures, alarms — HR1: these are the plant's own instrumented
  // conclusions) and the true rate of change of the two quantities `_isRapidChange` watches.
  SimulationService.prototype._warpWatch = function (spanS) {
    var ts = this.engine.getTrueState();
    var rps = this.layer.getRpsState ? this.layer.getRpsState() : null;
    var scrammed = !!(rps && rps.scrammed) || !!(ts && ts.scrammed);
    var fails = this._failureIdSet(this.layer.getActiveFailures ? this.layer.getActiveFailures() : []);
    var alarms = this.layer.getAlarms ? this.layer.getAlarms() : [];
    var prev = this._warpPrev;
    var P = primaryPressure(ts), power = ts ? ts.power_pct : NaN;
    var clad = ts ? ts.clad_temp_c : NaN;
    this._warpCladT = (this._warpCladT || 0) + (spanS > 0 ? spanS : 0);
    var cladRate = cladWindowRate(this._warpCladHist || (this._warpCladHist = []), this._warpCladT, clad);
    this._warpPrev = { scrammed: scrammed, fails: fails, alarms: alarms, P: P, power: power };
    if (ts && (ts.beyond_model === true || ts.model_held === true)) return 'model held';
    if (ts && ts.core_uncovered_frac > CORE_UNCOVERED_FRAC) return 'core uncovered (' + (ts.core_uncovered_frac * 100).toFixed(1) + ' % of the fuel)';
    if (cladRate > CLAD_HEAT_C_PER_S) {
      // a window still filling grades its rise over the full minute (cladWindowRate), so a rate would understate it: say the rise and the time
      var h0 = this._warpCladHist[0], age = this._warpCladT - h0[0];
      if (age < CLAD_WINDOW_S) return 'cladding heating, up ' + ((clad - h0[1]) * 1.8).toFixed(0) + ' \u00b0F in ' + Math.max(age, 0.1).toFixed(age < 10 ? 1 : 0) + ' s';
      return 'cladding heating ' + (cladRate * 108).toFixed(0) + ' \u00b0F/min over the last minute';
    }
    var rep = this.engine.getStepReport ? this.engine.getStepReport() : null;
    if (rep && rep.courant_limit_s > 0 && this._dt / rep.courant_limit_s > WARP_COURANT_MAX_SUB) return 'loop transient';
    /* FIRST EVALUATION ON THE TIER: the baseline is the last BROADCAST, not this reading (#911).
     * Taking it here swallowed whatever the first half-second brought: a relief valve opened and
     * then 3600x pressed put `porv_open` (0.1 s) into the baseline, the board then read lit, and
     * the drop came from the broadcast-end stop, six plant-minutes late. No rate on this one:
     * the two readings are not `spanS` apart. */
    if (!prev) {
      if (!this._prevAlarms) return null;          // nothing broadcast yet on this plant
      prev = { scrammed: this._prevScrammed, fails: this._prevFailureIds, alarms: this._prevAlarms };
      spanS = 0;
    }
    if (scrammed && !prev.scrammed) return 'reactor trip';
    if (this._anyNewFailureIn(fails, prev.fails)) return 'equipment failure';
    // An alarm drops WARP on the same terms it drops fast-forward (`_attentionStop`): a NEW,
    // unacknowledged arrival of critical or warning PRIORITY on a QUIET board (#655). Quiet
    // means no warning or critical standing, a reactor trip's own two tiles excepted (#911): a
    // heatup's expected-cold status tiles do not light it, and a board already carrying a
    // casualty's warnings stays lit, so the consequences that follow do not drop the tier one
    // by one. Safety injection drops it on either board (ANY_BOARD_ALARMS).
    var na = this._droppingAlarm(alarms, prev.alarms);
    if (na) { this._warpAlarmId = na.id; return 'new alarm: ' + alarmBoardName(na); }
    /* SAY WHICH WINDOW THE RATE IS OVER (#670 operator pass 2, S-6). `spanS` is PLANT seconds,
     * not warped ones — but on WARP one evaluation is one WARP_DT step, so this is an
     * instantaneous half-second rate, and the threshold is 0.28 MPa/s, which is why every
     * refusal reads just above 41 psi/s. The board's pressure tile is damped at tau 2.5 s and
     * the player reads it over minutes: an operator told "pressure moving 81 psi/s" while
     * watching the gauge crawl 0.13 psi/s over two and a half plant-minutes read the line as an
     * instrument fault rather than an explanation. The figure is honest; the window was not
     * stated. Naming it costs four words and is the difference between a reason and a riddle. */
    if (spanS > 0) {
      if (Math.abs(power - prev.power) / spanS > RAPID_POWER_PCT_PER_S) return 'power moving ' + (Math.abs(power - prev.power) / spanS).toFixed(1) + ' %/s right now';
      if (Math.abs(P - prev.P) / spanS > RAPID_P_MPA_PER_S) return 'pressure moving ' + (Math.abs(P - prev.P) / spanS * 145.038).toFixed(0) + ' psi/s right now (the gauge is damped and shows the trend)';
    }
    return null;
  };
  /* Called after every protection evaluation of an accelerated clock, at plant time `t`. True = the clock has just been taken to 1x
   * (DAMAGE_LEAD_S, above). It locks nothing: the next press of a speed stands. */
  SimulationService.prototype._damageNear = function (t) {
    if (!(this.timeAcceleration > 1) || !this.attentionStops) return false;
    var ts = this.engine.getTrueState(), w = this._dmgWatch;
    if (!w || t < w.t) w = this._dmgWatch = { t: t, v: {}, rate: {}, said: {} };
    var span = t - w.t, fresh = span >= 1 - 1e-9 || span === 0, hit = null, near = {};
    damageLimits(ts).forEach(function (L) {
      var x = ts[L[1]], left = L[2] - x;
      if (fresh) { if (span > 0 && w.v[L[1]] != null) w.rate[L[1]] = (x - w.v[L[1]]) / span; w.v[L[1]] = x; }
      if (left < DAMAGE_NEAR[L[1]]) near[L[0]] = true;
      if (!w.said[L[0]] && w.rate[L[1]] > 0 && left <= w.rate[L[1]] * DAMAGE_LEAD_S) hit = hit || L[0];
    });
    if (fresh) w.t = t;
    Object.keys(w.said).forEach(function (k) { if (!near[k]) delete w.said[k]; });
    if (!hit) return false;
    w.said[hit] = true; this._dmgStop = hit;
    this.timeAcceleration = 1.0; this._authoredSpeed = false;
    this._applyTier();
    return true;
  };
  // Leave WARP from inside the step loop: back to PHYSICS_DT, the clock to WARP_DROP_SPEED,
  // the quiet timer started, the reason kept for this broadcast's speed_snap.
  SimulationService.prototype._dropWarp = function (why) {
    this._warpDrop = why;
    this._lockWarp(why);
    this.timeAcceleration = Math.min(this.timeAcceleration, WARP_DROP_SPEED);
    this._applyTier();
  };
  // What the snapshot reports about pacing (display-only; never in the save).
  SimulationService.prototype._pacingBlock = function () {
    var why = this.pacing.warp ? this._warpBlocked() : 'warp not enabled';
    return {
      tier: this._tier,
      physics_dt: this.engine ? this._stepDt() : this._dt,
      achieved: this._achieved == null ? null : Math.round(this._achieved),
      warp_available: !why,
      warp_lock: why,
      /* no quiet timer since #660 — the field stays 0 so a reader that learned it (#655) is unchanged */
      warp_lock_remaining_s: 0,
      /* The EFFECTIVE budget — what THIS tier is spending, not what was configured (#631).
       * A reader (ui/perf.js's verdict, a bug report) is asking "how much of the broadcast is
       * the physics allowed", and on WARP that is the WARP number. The configured WARP value
       * rides alongside so the pair is legible when the tier is PLAY. */
      step_budget_ms: this._budgetForTier(),
      warp_step_budget_ms: this.pacing.warpStepBudgetMs,
      steps_requested: this._perfStepsRequested || 0,
      steps_done: this._perfSteps || 0,
    };
  };
  SimulationService.prototype._anyNewFailureIn = function (now, prev) {
    if (!prev) return false;
    for (var id in now) if (!prev[id]) return true;
    return false;
  };

  // Assemble the snapshot, then let the Instructor evaluate it and fold its
  // message in (its commands, if any, take effect next cycle) — §3.
  // `graded`: the step loop already graded the walkthrough at this very instant (#912), whether
  // the grading or the wall budget ended the loop there; grading it again would count one reading
  // twice in the acceptance debounce.
  SimulationService.prototype._assembleWithInstructor = function (graded) {
    var snap = this.assembleSnapshot();
    if (this.instructor.step) this.instructor.step(snap, this.simTime, graded);
    // Service the Instructor's consume-flags (no upward callbacks — M5 polls).
    // A beat-driven world rewind rebuilds the plant, so reassemble afterwards.
    if (this._serviceInstructorRequests()) snap = this.assembleSnapshot();
    // Attention stop: a real plant event the operator must address snaps
    // fast-forward back to real time. Applied AFTER the Instructor's speed request
    // so a genuine trip/failure wins over a beat that asked for FF — and stamped
    // BEFORE time_acceleration below so THIS snapshot (the one carrying the SCRAM)
    // already reads 1×, with no one-broadcast lag.
    this._attnAlarmId = null;
    var stop = this._attentionStop(snap);
    // A newly-firing alarm normally snaps FF back so the operator can react — but a
    // scenario that AUTHORED this fast-forward (beat.speed) is deliberately running
    // through a scripted transient whose whole point is a cascade of alarms; letting
    // each one drop the clock made authored skips stutter to a halt (issue #105).
    // A genuine scram or new failure still hard-stops even under an authored FF.
    if (stop === 'alarm' && this._authoredSpeed) stop = null;
    // Any attention-stop event also starts WARP's quiet timer (#625), whether or not the
    // clock was accelerated at the time.
    var stopDetail = stop === 'scram' ? 'reactor trip' : stop === 'failure' ? 'equipment failure'
                   : stop === 'alarm' ? 'new alarm: ' + (this._attnAlarmLabel || '')
                   : stop === 'trip_limit' ? 'trip limit crossed' : null;
    if (stop) this._lockWarp(stopDetail || stop);
    if (stop && this.timeAcceleration > 1) {
      this.timeAcceleration = 1.0;
      this._authoredSpeed = false;
      this._applyTier();
      // the reason travels with the snap (#655): the UI prints it under the speed buttons
      // and keeps it there, where a toast alone was missed three times in one playthrough
      snap.metadata.speed_snap = stopDetail ? { reason: stop, detail: stopDetail } : { reason: stop };
      if (stop === 'alarm' && this._attnAlarmId) snap.metadata.speed_snap.alarm = this._attnAlarmId;   // the page takes its line away once this alarm is out
    } else if (this._dmgStop) {
      snap.metadata.speed_snap = { reason: this._dmgStop };   // the clock was taken to 1x inside the step loop (_damageNear)
    } else if (this._warpDrop) {
      // The in-loop watch dropped WARP this tick (#625): 60x, with the plant's reason.
      snap.metadata.speed_snap = { reason: 'transient', detail: this._warpDrop };
      if (this._warpAlarmId && /^new alarm: /.test(this._warpDrop)) snap.metadata.speed_snap.alarm = this._warpAlarmId;
    } else if (this._speedNote) {
      snap.metadata.speed_snap = this._speedNote;   // a WARP request that was refused
    }
    /* THE WATCHDOG (Blueprint/WATCHDOG_SPEC.md §5, owner 2026-12-20). A walkthrough watch that has just broken drops the
     * clock to 1x ONCE per break, through the same speed_snap path, reason 'watchdog' (detail: the watch's first sentence).
     * It never refuses a later press: nothing is locked, `_lockWarp` is not called. A reactor trip, failure or alarm stop
     * above keeps its own reason. The instructor only asked (consume-flag, no upward call; HR5). */
    var wd = this.instructor.consumeWatchDrop ? this.instructor.consumeWatchDrop(!!snap.metadata.speed_snap) : null;
    if (wd) {
      /* only a drop that happened is told (critic LOW-1): at 1x nothing dropped, and the UI would toast "Dropped to real time" */
      if (this.timeAcceleration > (wd.to || 1)) {   // `to`: a walkthrough step that asks for SLOW rods has another speed lit (InstructorLayer._slowRods)
        this.timeAcceleration = wd.to || 1.0; this._authoredSpeed = false; this._applyTier();
        if (!stop) snap.metadata.speed_snap = wd.slow ? { reason: wd.look ? (wd.press ? 'press' : wd.order ? 'order' : 'look') : 'slow_rods', detail: wd.detail, to: wd.to } : { reason: 'watchdog', detail: wd.detail, watch: wd.id, rule: !!wd.rule };
      }
    }
    this._warpDrop = null; this._dmgStop = null;
    this._speedNote = null;
    // A beat's speed request takes effect from THIS broadcast — keep it honest.
    snap.metadata.time_acceleration = this.timeAcceleration;
    snap.metadata.pacing = this._pacingBlock();
    snap.instructor = this._instructorBlock();
    return snap;
  };

  /* IS THE CURRENT WALKTHROUGH STEP'S OWN START CHECKPOINT STILL ON THE RING? (#660 items 17-18)
   *
   * DERIVED FROM THE RING, NEVER BOOK-KEPT. The obvious implementation — remember the step index
   * at the moment we lay a checklist checkpoint — goes stale the instant `_rewind` truncates the
   * ring, so a second press would read "not ready" on a ring that is perfectly intact. Every
   * checkpoint IS a saveState(), and a saveState carries `instructor.checklist.idx`, so the
   * newest checkpoint can simply be asked which step it was laid at.
   *
   * TWO conditions, and they fail in different places:
   *   - the newest checkpoint was laid at the START of the step now showing (procedure and index
   *     both) — false for ever after a file load, which clears the ring and keeps the progress.
   *     NOT true of the broadcast right after a Continue: `checklist_check` runs
   *     _assembleWithInstructor, which services the checkpoint request in that same call, so
   *     the check-off's own snapshot already has it (measured 2026-09-08, ring 3 → 4 with no
   *     tick). No measured path produces a lag here; the index comparison is the guard that
   *     would catch one if a future path ever laid the checkpoint a broadcast late;
   *   - there is at least one EARLIER checkpoint to land on, and the walkthrough is past step 0,
   *     so "back one step" has a step to go back to. The second half is not redundant: stopping a
   *     walkthrough leaves its checkpoints on the ring, so a restart at step 0 finds ring >= 2
   *     with the OLD run's checkpoints underneath it. */
  SimulationService.prototype._checklistRewindReady = function () {
    var ck = this.instructor && this.instructor.checklist;
    var top = this.checkpoints[this.checkpoints.length - 1];
    if (!ck || !top || (!top.resumed && !(ck.idx > 0 && this.checkpoints.length > 1))) return false;
    var cs = top && top.instructor && top.instructor.checklist;
    return !!cs && cs.procedure_id === ck.procedure_id && cs.idx === ck.idx;
  };
  /* A LOADED GAME HAS A WAY BACK TO THE MOMENT IT WAS LOADED (play-test, 2026-12-27: a trip on the step after a resume cost the whole walkthrough). `_restore` lays one checkpoint there, marked
   * `resumed`. While the player is still on that step it is the newest one and the button restores it, not the one below it; from the next step on it is simply the one below. It lies inside a step, so it
   * is never offered as "the start of step N" (`_checklistRewindSteps`, the strand notice). It is on the ring only, never in a save. */
  SimulationService.prototype._checklistRewindSlot = function () {
    var n = this.checkpoints.length; return n && this.checkpoints[n - 1].resumed ? n - 1 : n - 2;
  };
  /* THE STEP "REWIND STEP" LANDS ON (0-based), or -1 when it cannot be named (layman pass 2026-12-19, S-4: the trip
   * banner said "back to before the trip" and the button landed 62.9 plant-min earlier, at the start of step 4).
   * The button restores `_checklistRewindSlot()` (ui/app.js: `rewind_steps`, exact), so this reads that checkpoint's own
   * saved step index — the same ring slot, never a second derivation. -1 unless the button itself is ready AND that
   * checkpoint belongs to this procedure (an earlier run's leftovers underneath do not get named). */
  SimulationService.prototype._checklistRewindTarget = function () {
    if (!this._checklistRewindReady()) return -1;
    var ck = this.instructor.checklist;
    var land = this.checkpoints[this._checklistRewindSlot()];
    var cs = land && land.instructor && land.instructor.checklist;
    return (cs && cs.procedure_id === ck.procedure_id && cs.idx >= 0) ? cs.idx : -1;
  };

  /* THE STEP EACH SUCCESSIVE "REWIND STEP" PRESS LANDS ON (0-based), first press first (#965: the strand notice says
   * how many presses reach the step it names). Press k restores the one k - 1 under `_checklistRewindSlot()` — the button restores
   * that slot and truncates the ring to it, so the next press restores the one under it. Stops at the first
   * checkpoint that is not this procedure's, and at step 1. [] unless the button is ready. */
  SimulationService.prototype._checklistRewindRing = function () {
    if (!this._checklistRewindReady()) return [];
    var pid = this.instructor.checklist.procedure_id, out = [];
    for (var j = this._checklistRewindSlot(); j >= 0; j--) {
      var cs = this.checkpoints[j] && this.checkpoints[j].instructor && this.checkpoints[j].instructor.checklist;
      if (!cs || cs.procedure_id !== pid || !(cs.idx >= 0)) break;
      out.push(cs.idx);
      if (cs.idx === 0) break;   // the button is off on step 1: an earlier run's checkpoints lie under it and no press reaches them
    }
    return out;
  };

  /* Whether the reactor was already tripped at each of those checkpoints, same order: the trip notice offers "before the trip" and
   * a checkpoint laid on a tripped plant is not that. */
  SimulationService.prototype._checklistRewindTripped = function () {
    var n = this._checklistRewindSlot();
    return this._checklistRewindRing().map(function (_, k) {
      var cp = this.checkpoints[n - k], cf = cp.control_failure, e = cp.engine && cp.engine.state;
      return !!((cf && cf.rps && cf.rps.scrammed) || (e && e.pt && e.pt.reactor_trip));
    }, this);
  };

  SimulationService.prototype._checklistRewindResumed = function () {
    var n = this._checklistRewindSlot(); return this._checklistRewindRing().map(function (_, k) { return !!this.checkpoints[n - k].resumed; }, this);
  };

  /* EVERY STEP (0-based) THE RING HOLDS A START-OF-STEP CHECKPOINT FOR, this procedure only (WATCHDOG_SPEC §6): what decides
   * whether "Back to step N" can be drawn. Not `_checklistRewindReady`'s business: the button for step N is offered when step N's
   * own checkpoint is still on the ring, whatever the other button says. A checkpoint from a later moment than now (an old
   * run's leftover under a restart) is not a place to go back to. */
  SimulationService.prototype._checklistRewindSteps = function () {
    var ck = this.instructor && this.instructor.checklist, out = [];
    if (!ck) return out;
    for (var j = 0; j < this.checkpoints.length; j++) {
      var cp = this.checkpoints[j], cs = cp && cp.instructor && cp.instructor.checklist;
      if (cs && !cp.resumed && cs.procedure_id === ck.procedure_id && cs.idx >= 0 && !(cp.metadata && cp.metadata.sim_time > this.simTime + 1e-9) && out.indexOf(cs.idx) < 0) out.push(cs.idx);
    }
    return out;
  };
  /* `{action:'rewind_to_step', step:N}` (WATCHDOG_SPEC §6): N is the number the card prints (1-based). Restores the NEWEST
   * checkpoint of this procedure laid at the start of step N, exactly (`_rewind(..., exact)`, the path Rewind step takes).
   * Null when it has aged off the ring. */
  SimulationService.prototype.checklistRewindTo = function (stepNum) {
    var ck = this.instructor && this.instructor.checklist;
    if (!ck || !(+stepNum >= 1)) return null;
    var want = Math.floor(+stepNum) - 1;
    for (var j = this.checkpoints.length - 1; j >= 0; j--) {
      var cp = this.checkpoints[j], cs = cp && cp.instructor && cp.instructor.checklist;
      if (cs && !cp.resumed && cs.procedure_id === ck.procedure_id && cs.idx === want && !(cp.metadata && cp.metadata.sim_time > this.simTime + 1e-9)) {
        this.plantFresh = false;
        return this._rewind(this.checkpoints.length - j, 'full', true);
      }
    }
    return null;
  };

  SimulationService.prototype._serviceInstructorRequests = function () {
    var i = this.instructor;
    if (i.consumeCheckpointRequest && i.consumeCheckpointRequest()) this._pushCheckpoint();
    var rewound = false;
    var rw = i.consumeRewindRequest ? i.consumeRewindRequest() : null;
    // silent: this runs INSIDE _assembleWithInstructor (instructor.step already
    // fired this tick and set the rewind), and the outer path reassembles + tick()
    // rebroadcasts. A broadcasting/instructor-stepping _restore here would step the
    // Instructor twice and emit two snapshots per tick (the double-step could
    // prematurely advance the post-rewind beat against the rolled-back state).
    if (rw) rewound = !!this._rewind(rw.steps || 1, rw.scope || 'world', false, true);
    // Speed applies AFTER a rewind so a beat's speed wins over the checkpoint's
    // stored acceleration (fast-forward in, snap back to real time at set points).
    var sp = i.consumeSpeedRequest ? i.consumeSpeedRequest() : null;
    if (sp != null) this._setSpeed(sp, true);   // authored: never the WARP tier (#625)
    /* THE WALKTHROUGH PAUSE (#694). A checklist step's fired event asked to freeze the
     * plant — "user hits continue, [event] happens, sim pauses" (owner, 2026-09-09).
     * `stop()` directly, NEVER `_setSpeed(0, ...)`: `_setSpeed` clamps `!(v > 0)` to 1 (a
     * speed channel cannot express a pause), and this is a different axis anyway — a rate
     * of 0 is not the same fact as the clock being stopped for a reason the player did not
     * choose. `stop()` also clears `_timer`, so the browser's self-rescheduling loop
     * (`_reschedule`) simply does not arm a next tick; `tick()`'s own `!this.running` guard
     * covers the (unused today) case of something calling it directly. Returning true here
     * forces the reassemble below, so THIS broadcast carries both the just-landed event
     * (`checklist.injected`) and the frozen clock (`metadata.running`) together — without it
     * the freeze would lag the event it explains by one broadcast, since `assembleSnapshot()`
     * at the top of `_assembleWithInstructor` ran before `instructor.step()` fired it. */
    var paused = false;
    if (i.consumePauseRequest && i.consumePauseRequest() && this.running) { this.stop(); paused = true; }
    return rewound || paused;
  };

  // Authored automation preset (scenario.auto_channels / procedure.auto_channels):
  // engage the listed channels after the content's plant reset.
  SimulationService.prototype._applyAutoPreset = function (ids) {
    if (!ids || !ids.length || !this.layer) return;
    for (var i = 0; i < ids.length; i++) {
      this.layer.handleCommand({ action: 'set_auto_channel', channel_id: ids[i], engaged: true });
    }
  };

  var REWIND_CAP = 32;
  SimulationService.prototype._pushCheckpoint = function () {
    if (!this.engine) return;
    var cp = this.saveState();
    // Which side of the checkpoint a command fell on, when both carry the same sim time: a hand
    // SCRAM lays one in the instant before it acts. Counts up for the session, never back.
    cp.cp_seq = this.cpSeq = (this.cpSeq || 0) + 1;
    this.checkpoints.push(cp);
    if (this.checkpoints.length > REWIND_CAP) this.checkpoints.shift();
    this._rewindCursor = null;         // new progress resets the repeated-press walk-back
  };

  // Rewind `steps` checkpoints back. scope 'full' restores everything including
  // Instructor progress (RETRY a decision — its beats re-arm); scope 'world'
  // restores the plant but the teacher remembers (narrated "watch that again").
  // The target checkpoint stays on the ring so it can be rewound to again.
  // `exact` (rewind-pick): the caller names a specific checkpoint — skip both
  // press-semantics guards below and restore precisely what was asked for.
  SimulationService.prototype._rewind = function (steps, scope, exact, silent) {
    var idx = this.checkpoints.length - steps;
    if (!exact) {
      // If the newest checkpoint IS the current moment (a beat just fired here,
      // or we already rewound to it in this same broadcast), rewinding must
      // reach strictly earlier state.
      if (idx === this.checkpoints.length - 1 && idx >= 0 &&
          Math.abs(this.checkpoints[idx].metadata.sim_time - this.simTime) < 1e-9) idx--;
      // Consecutive rewinds with no new progress between them (no checkpoint
      // pushed) walk back one boundary each. Without this, the broadcasts that
      // tick in between defeat the exact-time guard above and every one restores
      // the same newest checkpoint — the state could never be escaped.
      //
      // This is now a BEAT-path guard only. Every player-facing rewind is a pick
      // (`exact`) since #137, so no repeated single press reaches here; what does
      // is two `rewind:` beats firing with no beat between them, because a rewind
      // beat deliberately does not also checkpoint (instructor_layer :295-299).
      if (this._rewindCursor != null && idx >= this._rewindCursor) idx = this._rewindCursor - 1;
    }
    var target = idx >= 0 ? this.checkpoints[idx] : null;
    if (!target) return null;
    this.checkpoints.length = idx + 1;
    this._rewindCursor = idx;
    // The rewound-to moment is the new present: restart the free-play cadence from
    // here, so the next sandbox checkpoint lands a full interval later instead of
    // immediately on top of the target.
    this._lastSandboxCpMs = this._now();
    var rr = this._restore(target, scope === 'world', silent);
    /* A REWIND ABANDONS THE FUTURE, TRY AGAIN'S MARK WITH IT (arcade critic round 2, 2026-12-17). A mark laid after the
     * restored moment belongs to a timeline that no longer happened: TRY AGAIN jumped FORWARD into it (MEASURED: mark at
     * 120 s, rewind to 30 s, feed cut, TRY AGAIN -> 120 s and 80 MWe, with the feed-loss branch's 90 s checkpoint left
     * in the ring under it). Drop it; TRY AGAIN falls back to the boot point until a new mark is laid. The ring is
     * already cut at the target above. */
    if (rr && this._retryMark && this._retryMark.metadata && this._retryMark.metadata.sim_time > target.metadata.sim_time + 1e-9) this._retryMark = null;
    return rr;
  };

  // The snapshot's instructor block: the extended shape (M6 getSnapshotBlock —
  // ui_policy/highlight/follow/level_complete) when the occupant provides it,
  // else the classic message-only block (placeholder / DefaultInstructor / mocks).
  SimulationService.prototype._instructorBlock = function () {
    /* The walkthrough's Rewind button is a claim about THIS ring, which is M5's (#660 items
     * 17-18). Answered HERE rather than at the one call site that matters, because
     * assembleSnapshot() builds an instructor block of its own and is called standalone —
     * a value written once per tick would ride out of those calls stale. */
    if (this.instructor.setRewindReady) this.instructor.setRewindReady(this._checklistRewindReady(), this._checklistRewindTarget(), this._checklistRewindRing(), this._checklistRewindSteps(), this._checklistRewindTripped(), this._checklistRewindResumed(), this.checkpoints.length - this._checklistRewindSlot());
    return this.instructor.getSnapshotBlock
      ? this.instructor.getSnapshotBlock()
      : this.instructor.getMessage();
  };

  // ------------------------------------------------------------- snapshot (§4)
  SimulationService.prototype.assembleSnapshot = function () {
    var snap = this._plantSnapshot();
    snap.instructor = this._instructorBlock();
    return snap;
  };
  // The snapshot without its instructor block: what the in-loop walkthrough grading reads.
  SimulationService.prototype._plantSnapshot = function () {
    var trueState = this.engine.getTrueState();
    this._checkStartRows(trueState, this.engine.getInstruments());   // before the block below copies what is checked
    return {
      type: 'state',
      schema_version: '1.0',
      metadata: {
        sim_time: this.simTime,
        running: this.running,
        time_acceleration: this.timeAcceleration,
        attention_stops: this.attentionStops,    // Settings → does an event drop fast-forward?
        wall_time: new Date().toISOString(),     // display-only; never in physics (§9)
        plant_id: this.activePlantId,
        design_version: this.activeDesignVersion,
        timeline_epoch: this.timelineEpoch,      // bumps on reset / IC / file load, never on Rewind
        start_script: this._startScriptBlock(),   // #934: a scripted free-play start
      },
      true_state: trueState,
      instruments: this.engine.getInstruments(),
      control_state: this.engine.getControlState(),
      rps_state: this.layer.getRpsState(),
      alarms: this.layer.getAlarms(),
      active_failures: this.layer.getActiveFailures(),
      automation: this.layer.getAutomationState ? this.layer.getAutomationState() : { channels: [] },
      // Live interlock state (#306) — display-only, so a board can report a STANDING block
      // instead of only the refusal you get by running into one. Not serialized: the kernel
      // owns `interlockActive` and re-latches it from instruments on restore.
      interlocks: this.layer.getInterlockState ? this.layer.getInterlockState() : [],
    };
  };

  // ---------------------------------------------------- transient cadence (§7)
  SimulationService.prototype._updateCadence = function (snap) {
    var transient = this._isActiveTransient(snap);
    this.broadcastMs = transient ? TRANSIENT_MS : NORMAL_MS;
    this._prevTrueState = snap.true_state;
    this._noteCriticals(snap.alarms, this._prevAlarms); this._noteRowStops(snap.alarms, this._prevAlarms);
    this._prevAlarms = snap.alarms;
    this._prevScrammed = this._snapScrammed(snap);
    this._prevFailureIds = this._failureIdSet(snap.active_failures);
    if (this.running && this._timer != null) this._reschedule();
  };

  SimulationService.prototype._isActiveTransient = function (snap) {
    if (this._isRapidChange(snap)) return true;
    return this._anyAlarmNewlyFiring(snap.alarms, this._prevAlarms);
  };

  // Rapid power/pressure excursion vs. the previous broadcast, as a rate PER SIM SECOND
  // (§7). Shared by the transient-cadence flip and WARP's entry check.
  //
  // It used to scale the thresholds by the WALL broadcast interval (`broadcastMs / 500`),
  // which is the same thing only at 1x. At 600x one broadcast covers 60 plant-seconds and
  // ordinary drift crossed a threshold meant for half a second — MEASURED 2026-09-04: a QUIET
  // full-power plant at 600x sat permanently on the 50 ms transient cadence, twenty paints a
  // second scheduled exactly when the step budget was scarcest (#625). Dividing by the sim
  // span the tick actually stepped is identical at 1x (0.1 s span, 0.2 % and 0.028 MPa per
  // broadcast, as before) and honest above it.
  SimulationService.prototype._isRapidChange = function (snap) {
    var prev = this._prevTrueState;
    if (!prev) { this._lastRapid = false; this._lastCladRate = 0; this._cladHist = []; this._cladT = 0; return false; }
    var span = this._lastSpanS > 0 ? this._lastSpanS : this.timeAcceleration * this.broadcastMs / 1000;
    var rapid = Math.abs(snap.true_state.power_pct - prev.power_pct) / span > RAPID_POWER_PCT_PER_S ||
                Math.abs(primaryPressure(snap.true_state) - primaryPressure(prev)) / span > RAPID_P_MPA_PER_S;
    this._lastRapid = rapid;
    // the cladding's own rise over the same span, for `_warpBlocked` (#958); not part of `rapid` (cadence)
    this._cladT = (this._cladT || 0) + span;
    this._lastCladRate = cladWindowRate(this._cladHist || (this._cladHist = []), this._cladT, snap.true_state.clad_temp_c);
    return rapid;
  };

  // Attention stop: return a reason string for the FIRST event on this
  // broadcast that the operator must address, else null. Edge-triggered against
  // the previous broadcast so a latched condition fires once, not every cycle.
  // Null while there is no previous broadcast (fresh plant / just-loaded save) so
  // a reset never reads as an event. See _assembleWithInstructor for the snap-back.
  //
  // NOTE: deliberately does NOT include _isRapidChange. A rapid excursion that
  // genuinely needs attention already trips an alarm (caught above); a COMMANDED
  // ramp — an operator or auto-channel power maneuver — is expected change, and
  // snapping to 1× on it would make fast-forwarding through any startup/load ramp
  // impossible. _isRapidChange stays as the transient-broadcast-cadence signal only.
  /* Attention stop — the events that drop fast-forward back to real time.
     A scram and a newly-arrived failure are discrete, once-only events and always
     stop the clock.

     An ALARM only stops it on an otherwise QUIET BOARD. This is what an annunciator
     is actually for: it draws the eye to a new condition on a normal board. Once the
     board is lit and the operator is inside a casualty working procedures, the alarms
     that follow are the consequences they are already handling — and stopping for each
     one made fast-forward unusable exactly when it is most wanted (a large-break LOCA
     dropped the clock 5 times in its first 3 minutes, a loss of feedwater 6 times).
     Under this rule the same LOCA stops once, on the scram.

     Standing alarms therefore suppress alarm-stops for as long as they stand — during
     a cooldown, or a Mode 5 heatup with low-pressure alarms latched in, which is
     precisely when a long fast-forward is the point. A scram or a new failure still
     gets through regardless. */
  SimulationService.prototype._attentionStop = function (snap) {
    /* NO STEP-ADVANCE DROP *(OWNER RULING, 2026-09-17: "Release with the step snap." — given on
     * being shown that the drop costs 48.8 minutes of real time per startup leg and makes 10x
     * and 60x identical)*. #619 item 6 / #622 used to return 'step' here on every checklist
     * index move, so the selected speed was clamped to 1x seventeen times a leg and the player
     * had to re-press to get it back. It was a READING pause, never a safety mechanism, which
     * is why it could go: the fast-forward drops that protect the player are the scram, the new
     * failure, the new alarm on a quiet board and — the only one that is a genuine plant refusal
     * — `true_state.speed_hold`, all of them below and none of them touched.
     *
     * MEASURED on `16046d86`, seed 42, `pwr_startup`, the player selecting a speed once. At 10x:
     * 29,054 broadcasts = 48.4 min of the player's life BEFORE, 3,005 = 5.0 min AFTER. At 60x:
     * 48.4 min BEFORE (the plant sat at 1x either way, so a higher rung bought nothing), 562
     * broadcasts = 0.9 min AFTER. Nine of seventeen steps carry the whole difference; the eight
     * short ones are floored by their acceptance debounce in BROADCASTS, not plant time, and
     * measure an identical 0.2-0.6 s of real time before and after at both speeds. The 54.4 min
     * figure in `Diagnostic/ACCURACY_VS_WAIT_2026-09-17.md` §9 is the same measurement on
     * `ed98c7bc`, before #761 shortened the 1/M settle rungs.
     *
     * Same rule as the step index: the hold's edge state advances above every early return, or
     * a scram (or dropouts switched off) leaves it stale and the next hold either never toasts
     * or toasts long after the fact. */
    var holdNow = (snap && snap.true_state && snap.true_state.speed_hold) || null;
    var holdRose = !!holdNow && !this._prevSpeedHold;
    this._prevSpeedHold = holdNow;
    /* THE WOULD-TRIP EDGE (#950 Phase 1b). On the Simplified PWR nothing trips automatically; the
     * Reactor Trip button flashes instead (OWNER 2026-12-16: "when we would be hitting an automatic
     * trip it should start flashing the scram button"). The clock comes back to real time the
     * moment the list first fills, as a trip would have — so the flash is not missed at 600x.
     * Edge state advances above every early return (same rule as the hold). On the shipped plant
     * the list fills on the step the trip latches, and the 'scram' stop below reports it first. */
    var wt = (snap && snap.rps_state && snap.rps_state.would_trip) || [];
    var wtRose = wt.length > 0 && !this._prevWouldTrip;
    this._prevWouldTrip = wt.length > 0;

    /* main feed shut off a second time after a RESTORE: its alarm is still lit from the first, so no alarm edge comes (2026-12-28) */
    var fa = !!(snap && snap.control_state && snap.control_state.mfw_shut_again), faRose = fa && this._prevFeedAgain === false;
    this._prevFeedAgain = fa;

    /* THE PLANT-DECLARED HOLD IGNORES THE DROPOUT TOGGLE, and this is above that return on
     * purpose (#619 item 13). It is not an attention stop — those are the plant INTERRUPTING
     * you, and a player may reasonably switch them off. This is the plant REFUSING to be
     * accelerated past a point it cannot let you skip, and its whole reason for existing is
     * that the window is unrecoverable: turn dropouts off and the trap comes back.
     *
     * The half that refuses `set_speed` never consulted the toggle either, so putting the drop
     * below it left the two halves disagreeing — the clock stayed at 600x while the button that
     * would have set it there was blocked. `run_checklist_pwr2` caught exactly that (its mkSvc
     * runs with attentionStops false), which a scratch probe with the default on could not. */
    if (holdRose && this.speedHolds) return 'hold';

    if (!this._prevTrueState) return null;
    if (!this.attentionStops) return null;          // operator turned dropouts off (Settings)
    if (this._snapScrammed(snap) && !this._prevScrammed) return 'scram';
    if (wtRose && this._simplified === true && !this._snapScrammed(snap)) return 'trip_limit';   // not once tripped (critic L4)
    if (this._anyNewFailure(snap.active_failures)) return 'failure';
    if (faRose) return 'feed_again';
    // …and the arrival has to be one that ASKS for something. A status-class tile
    // arrives already acknowledged (#240 follow-up ruling) because it reports a
    // lineup, not a casualty — yanking the clock out of fast-forward and toasting
    // "new alarm" for one would contradict the tile it just drew. The transient
    // cadence flip above is deliberately left alone: a shorter broadcast interval
    // costs the operator nothing.
    /* …and, since #655, one whose PRIORITY asks for it: critical or warning. A caution or a
     * status tile arriving on a quiet board used to yank the clock to 1x for a lineup the
     * checklist had just told the player to make. The quiet-board rule above it stays. */
    /* …and, since the 2026-09-14 ruling, one the ACTIVE WALKTHROUGH STEP DID NOT DECLARE. The
     * filter lives inside `_newAlarmOfPriority` so the WARP drop inherits it unchanged — see
     * `_stepExpectsAlarm` below for the ruling, the measurement and why it is a declaration. */
    var newAlarm = this._droppingAlarm(snap.alarms, this._prevAlarms);
    if (newAlarm) { this._attnAlarmLabel = alarmBoardName(newAlarm); this._attnAlarmId = newAlarm.id; return 'alarm'; }
    /* The checklist step index is deliberately NOT consulted here — see the ruling at the top
     * of this function. The reasons above are the plant interrupting you; a step advancing is
     * not, and the walkthrough's own pacing cue (the `.ckl-wait` line and the speed rung it
     * names) is what tells the player when to change speed now. */
    /* A PLANT-DECLARED HOLD (#619 item 13). `true_state.speed_hold` is a reason string the
     * ENGINE sets when the plant is somewhere the clock must not run away from — today the
     * accumulator arming window on the heatup, which is the one irreversible trap in the chain.
     * The service honours it without knowing what it means; the constants that decide it stay
     * in the module that owns them. `set_speed` refuses to leave 1x while it stands, so this
     * both drops the clock AND keeps it down, which is what "cannot get trapped" needs.
     *
     * Edge-detected on the reason so it toasts once per episode rather than every broadcast. */
    return null;
  };

  // No alarm annunciating (acknowledged or not) as of the previous broadcast.
  // …where "annunciating" means a WARNING or CRITICAL (#655). A status tile ("expected, plant
  // is cold") or a caution standing does not make the board lit: on a heatup those stand for
  // twelve plant-hours, and counting them meant no new alarm could ever drop the clock there.
  SimulationService.prototype._boardQuiet = function (alarms) {
    if (!alarms) return true;
    var tripped = alarms.some(function (a) { return a.id === 'reactor_trip' && a.state !== 'clear'; });
    for (var i = 0; i < alarms.length; i++) {
      if (tripped && TRIP_OWN_TILES[alarms[i].id]) continue;      // #911: the scram edge already dropped for these
      if (alarms[i].state !== 'clear' && ALARM_DROP_PRIORITIES[alarms[i].priority]) return false;
    }
    return true;
  };

  // Scrammed if the protection latched (rps) OR the engine is actually shut down.
  //
  // The second read is NOT what this comment used to claim. It said "a manual scram
  // never sets rps" — that stopped being true when `control_kernel.js:204-207` began
  // latching `rps.scrammed` + reason 'manual scram' on an operator scram, and the
  // stale comment survived the change (#158). Corrected rather than collapsed: the
  // two reads still differ under an ATWS, where the kernel asserts `rps.scrammed`
  // while the engine stays unscrammed, and the `||` keeps this true for both that
  // case and any path that shuts the engine down without the kernel seeing it.
  SimulationService.prototype._snapScrammed = function (snap) {
    return !!((snap.rps_state && snap.rps_state.scrammed) ||
              (snap.true_state && snap.true_state.scrammed));
  };

  SimulationService.prototype._failureIdSet = function (failures) {
    var set = {};
    if (failures) for (var i = 0; i < failures.length; i++) set[failures[i].id] = true;
    return set;
  };

  SimulationService.prototype._anyNewFailure = function (failures) {
    if (!failures || !this._prevFailureIds) return false;
    for (var i = 0; i < failures.length; i++) {
      if (!this._prevFailureIds[failures[i].id]) return true;
    }
    return false;
  };

  // `requireUnacked`: count only arrivals that reach the board UNACKNOWLEDGED.
  // Nothing but the control layer can produce a clear→acknowledged transition in
  // one broadcast (an operator ack takes a cycle of its own), so that is exactly
  // the set of alarms the plant answered on the operator's behalf.
  // The first alarm that was clear last broadcast and is now annunciating UNACKNOWLEDGED with a
  // priority in ALARM_DROP_PRIORITIES (#655) — or null. The priority read is the alarm's own
  // as the kernel reports it, after any mode reclassification.
  SimulationService.prototype._newAlarmOfPriority = function (now, prev, anyBoardOnly) {
    if (!prev || !now) return null;
    var prevState = {};
    for (var i = 0; i < prev.length; i++) prevState[prev[i].id] = prev[i].state;
    for (var j = 0; j < now.length; j++) {
      var a = now[j];
      var wasClear = !prevState[a.id] || prevState[a.id] === 'clear';
      if (!wasClear || a.state !== 'active_unacknowledged') continue;
      if (!ALARM_DROP_PRIORITIES[a.priority]) continue;
      var row = this._rowStops(a.id);
      if (anyBoardOnly && !ANY_BOARD_ALARMS[a.id] && !ANY_BOARD_PRIORITIES[a.priority] && row !== 'first') continue;
      if (row === 'again') continue;                // this row has had its one stop for it
      if (this._stepExpectsAlarm(a)) continue;      // the active walkthrough step declared it
      if (this._critAgain(a) && row !== 'first') continue;   // it stopped the clock a moment ago, for another row or none
      return a;
    }
    return null;
  };
  SimulationService.prototype._critAgain = function (a) {
    if (a.priority !== 'critical') return false;
    var noted = this._critNoted || (this._critNoted = {}), loop = this._watchAt != null;
    if (!loop && noted[a.id] != null) return noted[a.id];   // the watch in the loop has judged this very arrival; the end of a 3600x broadcast is up to six plant-minutes later
    var at = loop ? this._watchAt : this.simTime, back = at - (this._critAt || {})[a.id] <= CRITICAL_AGAIN_S;
    if (loop) { noted[a.id] = back; (this._critAt || (this._critAt = {}))[a.id] = at; }   // its true time, and also when it drops the clock: lit at the last broadcast, out and in again, `_noteCriticals` does not see it arrive
    if (back) (this._critBack || (this._critBack = {}))[a.id] = at;
    return back;
  };
  /* Every evaluation, at any speed: a broadcast is 6 plant-seconds at 60x and up to 360 at 3600x, and an alarm out and in again inside one would read as lit throughout. Costs nothing while no return is judged. */
  SimulationService.prototype._critLook = function (now, at) {
    var B = this._critBack, id, on = null; for (id in B) { on = {}; break; } if (!on) return;
    (now || (this.layer.getAlarms ? this.layer.getAlarms() : [])).forEach(function (a) { if (a.priority === 'critical' && a.state !== 'clear') on[a.id] = true; });
    for (id in B) if (!on[id]) B[id] = null; else if (B[id] == null) B[id] = at;
  };
  // The return that has stayed (CRITICAL_STAYS_S), or null. It is forgotten in `_noteCriticals`, not here: at 3600x the watch in the loop and then the broadcast both read it, as they do a first arrival.
  SimulationService.prototype._critStayed = function (now) {
    var B = this._critBack || {}, at = this._watchAt != null ? this._watchAt : this.simTime;
    this._critLook(now, at);
    for (var i = 0; i < now.length; i++) { var a = now[i], t = B[a.id]; if (t != null && at - t >= CRITICAL_STAYS_S - 1e-9 && a.state === 'active_unacknowledged' && !this._stepExpectsAlarm(a) && this._rowStops(a.id) !== 'again') return a; }
    return null;
  };
  /* THE ROW OF A SCENARIO'S LIST THAT IS DUE MAY NAME ALARMS (2026-12-30, playthrough S-2; scenarios/start_tmi2.js `stops`). Such an alarm stops the clock when it first comes in, also on a board that is lit, and not again while
   * that row stays due. MEASURED before, Three Mile Island at 60x with the relief path open: Subcooling Lost came and went and took the clock 10 times (seed 42) and 9 times (seed 7) between 7 h 48 and 8 h 16, and the hydrogen
   * alarm the row waits for did not stop it at all: a warning on a lit board. The alarm still lights, sounds and is listed each time, and every other alarm stops the clock as before.
   * 'first': the due row names it and it has not come in yet; 'again': it has; null: not named. */
  SimulationService.prototype._rowStops = function (id) {
    var ss = this.startScript, def = ss && ss.armed_at != null && this._startDef(ss.id, this.activePlantId); if (!def || !def.list || !this.engine) return null;
    var flat = []; def.list.parts.forEach(function (p) { flat = flat.concat(p.rows); });
    if (!flat.some(function (r) { return r[3] && r[3].stops && r[3].stops.indexOf(id) >= 0; })) return null;
    var i = RD.startCurRow({ metadata: { start_script: ss }, true_state: this.engine.getTrueState(), instruments: this.engine.getInstruments() }, flat), o = i >= 0 && flat[i][3];
    if (!o || !o.stops || o.stops.indexOf(id) < 0) return null;
    var R = this._rowStopped; return R && R.key === ss.id + '|' + ss.armed_at + '|' + i && R.on[id] ? 'again' : 'first';
  };
  // Once a broadcast, after the readers: what came in for the row that is due.
  SimulationService.prototype._noteRowStops = function (now, prev) {
    var ss = this.startScript, was = {}, self = this; if (!ss || ss.armed_at == null || !now || !prev) return; prev.forEach(function (a) { was[a.id] = a.state; });
    now.forEach(function (a) { if (a.state !== 'active_unacknowledged' || (was[a.id] && was[a.id] !== 'clear') || self._rowStops(a.id) !== 'first') return;
      var def = self._startDef(ss.id, self.activePlantId), flat = []; def.list.parts.forEach(function (p) { flat = flat.concat(p.rows); });
      var key = ss.id + '|' + ss.armed_at + '|' + RD.startCurRow({ metadata: { start_script: ss }, true_state: self.engine.getTrueState(), instruments: self.engine.getInstruments() }, flat);
      if (!self._rowStopped || self._rowStopped.key !== key) self._rowStopped = { key: key, on: {} }; self._rowStopped.on[a.id] = true; });
  };
  /* Written once a broadcast, after both readers (`_attentionStop`, and `_warpBlocked` inside the step loop) have judged the arrival. */
  SimulationService.prototype._noteCriticals = function (now, prev) {
    var noted = this._critNoted || {}, was = {}, self = this; this._critNoted = null;
    if (!prev || !now) return;
    var B = this._critBack || {}, st = {}; now.forEach(function (a) { st[a.id] = a.state; });
    Object.keys(B).forEach(function (id) { if (B[id] == null || st[id] !== 'active_unacknowledged' || self.simTime - B[id] >= CRITICAL_STAYS_S - 1e-9) delete B[id]; });   // out, seen by the player, or its one stop was given
    prev.forEach(function (a) { was[a.id] = a.state; });
    now.forEach(function (a) { if (a.priority === 'critical' && a.state === 'active_unacknowledged' && (!was[a.id] || was[a.id] === 'clear') && !noted[a.id] && !self._stepExpectsAlarm(a)) (self._critAt || (self._critAt = {}))[a.id] = self.simTime; });
  };
  // The arrival that drops the clock: any on a quiet board, the ANY_BOARD_ALARMS on a lit one; else a critical return that stayed.
  SimulationService.prototype._droppingAlarm = function (now, prev) {
    return this._newAlarmOfPriority(now, prev, !this._boardQuiet(prev)) || (now && prev ? this._critStayed(now) : null);
  };

  /* AN ALARM THE ACTIVE WALKTHROUGH STEP DECLARED IS NOT AN INTERRUPTION *(OWNER RULING,
   * 2026-09-14: "Only alarms the step is not expecting")*. A step declares the alarms its own
   * evolution causes in `alarms`; the ones marked `keeps_speed` do not break fast-forward, anything else does,
   * also an alarm the list names without that mark.
   *
   * WHY IT HAD TO BE A DECLARATION AND NOT A HEURISTIC. The board's own quiet rule is `#655`'s
   * (`_boardQuiet`): the FIRST warning or critical on a quiet board drops the clock, and every
   * one after it is free while that one stands. Acknowledgement is not in the test — measured
   * 2026-09-15, 3600× held through FOUR unacknowledged alarms on a later step — so "any unacked
   * alarm drops warp" was never the rule, and no reading of the board can tell a cooldown's own
   * low-pressure warning from a casualty. Only the step knows which one it is about to cause.
   *
   * MEASURED, the case that produced the ruling: on the heatup leg 600× held about 5 s then fell
   * to 1×, on "Shutdown Cooling Not In Service" (PWR-A33) — a tile
   * the step itself brings on. Pressure then crawled 596 to 600 psia (4.11 to 4.14 MPa) over
   * 200 s of real time, about four minutes lost, and the player escaped it by guessing at Ack
   * All.
   *
   * MATCHED ON THE ID, which the pool's gate holds to the alarm registry (run_checklist_pwr2_b section 12).
   * It is scoped to the ACTIVE step only: a declaration is a statement
   * about one evolution, and letting it outlive the step turns it into a permanent exemption.
   *
   * IT IS DELIBERATELY INSIDE `_newAlarmOfPriority`, so BOTH callers inherit it — the fast-forward
   * drop (`_attentionStop`) and the WARP tier drop (`_warpBlocked`), which #655 already wrote to
   * the same terms. Splitting them would leave WARP dropping on a step's own alarm while
   * fast-forward held, which is the disagreement the `speed_hold` half already cost us once. */
  /* THE NAME THE ALARM CARD SHOWS (layman pass 4, 2026-09-24). The control layer's alarm objects
   * carry `tile_label` (the register's label, control_kernel.js) and NO `label`, so `a.label ||
   * a.id` printed the internal id on every real alarm: the player read "new alarm: high_tavg"
   * beside a card that says "High Coolant Temperature". `label` stays as the fallback for the
   * synthetic alarms the gates inject. */
  function alarmBoardName(a) { return a.tile_label || a.label || a.id; }
  SimulationService.prototype._stepExpectsAlarm = function (a) {
    var ckl = this.instructor && this.instructor.checklist;
    if (!a || !ckl || ckl.complete || !ckl.proc || !ckl.proc.steps) return false;
    var st = ckl.proc.steps[ckl.idx];
    return ((st && st.alarms) || []).some(function (e) { return !!e.keeps_speed && e.id === a.id; });
  };

  SimulationService.prototype._anyAlarmNewlyFiring = function (now, prev, requireUnacked) {
    if (!prev) return false;
    var prevState = {};
    for (var i = 0; i < prev.length; i++) prevState[prev[i].id] = prev[i].state;
    for (var j = 0; j < now.length; j++) {
      var a = now[j];
      var wasClear = !prevState[a.id] || prevState[a.id] === 'clear';
      if (!wasClear || a.state === 'clear') continue;
      if (requireUnacked && a.state !== 'active_unacknowledged') continue;
      return true;
    }
    return false;
  };

  // Is this a free-play load no command has touched yet? (#811 follow-up — see selectPlant.)
  SimulationService.prototype.isFreshPlant = function () { return !!this.plantFresh; };

  // ---------------------------------------------------------- command routing (§5)
  SimulationService.prototype.handleCommand = function (command) {
    if (!command || !command.action) return { type: 'error', code: 'COMMAND_ERROR', message: 'no action', received: command };
    switch (command.action) {
      case 'play':  this.start(); return null;
      case 'pause': this.stop(); return null;
      case 'reset': return this.selectPlant(command.plant_id, command.initial_state, command.design_version || null,
                                            typeof command.simplified === 'boolean' ? { simplified: command.simplified } : undefined);
      /* REFUSED WHILE THE PLANT HOLDS THE CLOCK (#619 item 13). Dropping out of warp is not
       * enough on its own — the player's next act is to press the speed button again, and at
       * 600x the accumulator window shuts in a few seconds of wall clock. So the hold also
       * REFUSES the acceleration, and says why.
       *
       * A refusal rather than a silent clamp: a button that visibly does nothing is the defect
       * the scanner's interlock channel exists for. Anything at or below 1x still goes through,
       * so the player can always pause or run in real time. The hold is checked BEFORE the
       * #625 tier logic: a held plant refuses every rung above 1x, WARP or PLAY alike. */
      case 'set_speed':
        if (this.speedHolds && this._prevSpeedHold && command.value > 1) {
          return { type: 'blocked', code: 'SPEED_HELD',
                   message: 'Time acceleration is held at real time: ' + this._prevSpeedHold + '.' };
        }
        return this._setSpeed(command.value, false);   // #625: tiers + refusal
      case 'set_attention_stops': this.attentionStops = !!command.value; return null;
      case 'set_instructor_rules':   // the preview flag `instructor_rules`, sent by the page
        if (this.instructor.setRules) this.instructor.setRules(command.on);
        return null;
      case 'set_windows':   // which lists and windows of the page are open, sent by the page (a walkthrough's `look` worksteps): not a plant command
        if (this.instructor.setWindows && this.instructor.setWindows(command.open)) this._broadcast(this._assembleWithInstructor());
        return null;
      case 'save_state': return this.saveState();
      /* TRY AGAIN (#950 arcade — coordinator proposal 2026-12-16 on the owner's "make it easier for
       * player to operate and see effects"). The board's ZERO lays the mark; Try again restores it, or
       * the boot point when there is none. M5's own restore core (_restore, the rewind's), a full
       * saveState, so the return is bit-exact. The mark survives its own use: press again, go back
       * again. Not a plant command, so neither clears plantFresh until the restore itself. */
      case 'set_retry_mark':
        if (!this.engine) return { type: 'error', code: 'COMMAND_ERROR', message: 'no active plant', received: command };
        this._retryMark = this.saveState();
        return { type: 'ok', sim_time: this.simTime };
      case 'try_again': {
        var tgt = this._retryMark || this._retryBoot;
        if (!tgt) return { type: 'error', code: 'COMMAND_ERROR', message: 'nothing to go back to yet', received: command };
        this.plantFresh = false;
        var tT = tgt.metadata.sim_time;   // the ring's later points are a future that no longer happened
        this.checkpoints = this.checkpoints.filter(function (c) { return c.metadata.sim_time <= tT; });
        this._rewindCursor = null;
        this._lastSandboxCpMs = this._now();
        return this._restore(tgt, false, false, false);
      }
      case 'load_state': return this.loadState(command.state);
      case 'set_register':
        // Dispatched to both consuming layers; also recorded for the UI (§5).
        this.activeRegister = command.value;
        if (this.instructor.setRegister) this.instructor.setRegister(command.value);
        if (this.layer) this.layer.handleCommand(command);
        return null;
      /* THE PLAYER STARTS A SCRIPTED START (#934, OWNER 2026-12-10: "put a button ... that says
       * start the accident. Five seconds after pressing the button it starts it."). A checkpoint
       * first, so Rewind reaches the instant before the press; then real time, so a fast clock
       * does not run through the opening seconds. A paused clock stays paused. */
      case 'begin_start_script': {
        if (!this.startScript || this.startScript.armed_at != null) {
          return { type: 'blocked', code: 'NOT_AVAILABLE', message: 'Nothing is waiting to be started.' };
        }
        this._pushCheckpoint();
        this.startScript.armed_at = this.simTime;
        this._setSpeed(1, false);
        var sssnap = this._assembleWithInstructor();
        this._broadcast(sssnap);
        return sssnap;
      }
      // The start's panel tag (`tag` in scenarios/start_*.js) taken down: display only, the plant is untouched.
      case 'remove_start_tag': {
        if (!this.startScript) return { type: 'blocked', code: 'NOT_AVAILABLE', message: 'No tag is hung.' };
        this.startScript.tag_off = true;
        var tgsnap = this._assembleWithInstructor();
        this._broadcast(tgsnap);
        return tgsnap;
      }
      // ---- scenario lifecycle (M6 §2): reset to the scenario's plant/state,
      // then hand the scenario to the Instructor. Beats fire on later ticks.
      case 'start_scenario': {
        var sc = RD.SCENARIOS ? RD.SCENARIOS[command.scenario_id] : null;
        if (!sc) return { type: 'error', code: 'COMMAND_ERROR', message: 'unknown scenario_id', received: command };
        // Clean automation board (noDefaults), then the authored preset:
        // a mission hands the player one or two controls, the rest go on auto.
        var reset = this.selectPlant(sc.plant_id, sc.initial_state, sc.design_version || null, { noDefaults: true });
        if (reset && reset.type === 'error') return reset;
        if (this.instructor.load) this.instructor.load(sc);
        if (sc.setup_commands) {
          for (var si = 0; si < sc.setup_commands.length; si++) this.handleCommand(sc.setup_commands[si]);
        }
        this._applyAutoPreset(sc.auto_channels);
        var snap = this._assembleWithInstructor();
        this._broadcast(snap);
        return snap;
      }
      // ---- Path 2 walkthroughs: the Instructor runs a manual procedure from
      // RD.MANUAL_PROCEDURES (the single validated artifact — CONTEXT §12).
      // M5 resolves the profile key because only it knows the active plant, and
      // resets the plant to the procedure's authored `from` state — every
      // walkthrough starts where its steps (and the validation harness) assume.
      case 'start_follow': {
        if (!this.engine) return { type: 'error', code: 'COMMAND_ERROR', message: 'no active plant', received: command };
        var key = this.activePlantId === 'rbmk'
          ? (this.activeDesignVersion === 'post_chernobyl' ? 'rbmk_post' : 'rbmk_pre')
          : this.activePlantId;
        var pool = (RD.MANUAL_PROCEDURES || {})[key] || [];
        var proc = null;
        for (var pi = 0; pi < pool.length; pi++) if (pool[pi].id === command.procedure_id) { proc = pool[pi]; break; }
        if (!proc || !this.instructor.loadProcedure) {
          return { type: 'error', code: 'COMMAND_ERROR', message: 'unknown procedure_id', received: command };
        }
        if (proc.from) {
          var reset2 = this.selectPlant(this.activePlantId, proc.from, this.activeDesignVersion, { noDefaults: true });
          if (reset2 && reset2.type === 'error') return reset2;
        } else if (this.layer.setAutoChannel) {
          this.layer.setAutoChannel('all', false);   // clean board even without a plant reset
        }
        this.instructor.loadProcedure(proc, { procedure_id: proc.id, profile_key: key });
        /* ON PWR2 A WALKTHROUGH STARTS WITH THE PLANT'S OWN AUTOMATION (#905), as `start_checklist` on a fresh plant does. The
         * clean board left the aux feed valve lamp-lit in AUTO and standing at 100 %, held by nothing. */
        if (key === 'pwr2' && this.layer.engageDefaults) this.layer.engageDefaults();
        this._applyAutoPreset(proc.auto_channels);
        var fsnap = this._assembleWithInstructor();
        this._broadcast(fsnap);
        return fsnap;
      }
      // ---- Path 3 auto-checklists: the SAME procedure artifact run as a passive
      // checklist against the LIVE plant — no reset, no auto preset, no gating.
      // The Instructor grades steps off the instruments; the UI renders bubbles.
      case 'start_checklist': {
        if (!this.engine) return { type: 'error', code: 'COMMAND_ERROR', message: 'no active plant', received: command };
        var ckey = this.activePlantId === 'rbmk'
          ? (this.activeDesignVersion === 'post_chernobyl' ? 'rbmk_post' : 'rbmk_pre')
          : this.activePlantId;
        var cpool = (RD.MANUAL_PROCEDURES || {})[ckey] || [];
        var cproc = null;
        for (var cpi = 0; cpi < cpool.length; cpi++) if (cpool[cpi].id === command.procedure_id) { cproc = cpool[cpi]; break; }
        if (!cproc || !this.instructor.loadChecklist) {
          return { type: 'error', code: 'COMMAND_ERROR', message: 'unknown procedure_id', received: command };
        }
        this.startScript = null;         // a walkthrough on this plant is not the scripted start (#934)
        var cwMwe = this.engine.getInstruments().mwe_output;
        var cwBack = this._cwInletToDesign();
        this.instructor.loadChecklist(cproc, { procedure_id: cproc.id, profile_key: ckey, cw_reset_c: cwBack,
                                               cw_reset_mwe: cwMwe });
        var cksnap = this._assembleWithInstructor();
        this._broadcast(cksnap);
        return cksnap;
      }
      case 'stop_checklist': {
        if (this.instructor.stopChecklist) this.instructor.stopChecklist();
        var cssnap = this._assembleWithInstructor();
        this._broadcast(cssnap);
        return cssnap;
      }
      case 'checklist_check': {
        if (this.instructor.checklistCheck) this.instructor.checklistCheck(command.index);
        var ccsnap = this._assembleWithInstructor();
        this._broadcast(ccsnap);
        return ccsnap;
      }
      case 'stop_scenario':
      case 'stop_follow': {
        if (this.instructor.unload) this.instructor.unload();
        this.checkpoints = [];
        this._rewindCursor = null;
        this._lastSandboxCpMs = null;   // free play resumes — lay slot 0 on the next tick
        this._handBackAuthoredSpeed();  // #913
        var snap2 = this._assembleWithInstructor();
        this._broadcast(snap2);
        return snap2;
      }
      // Rewind (Gameplay §7.2): pop back to an in-memory checkpoint. Distinct
      // from file save/load — this is the constructive-failure loop.
      case 'rewind': {
        /* A ring SHORTER than `steps` already refuses cleanly and changes nothing — measured
         * 2026-09-08 on both shapes that produce it (#660 items 17-18): a walkthrough one
         * checkpoint in, and a walkthrough restored from a file (ring 0, step_index 2). Both
         * returned this error with step_index and the ring untouched, so the guard belongs on
         * the BUTTON (instructor.checklist.rewind_ready), not here. */
        this.plantFresh = false;
        var rsnap = this._rewind(command.steps || 1, command.scope || 'full', !!command.exact);
        if (!rsnap) return { type: 'error', code: 'COMMAND_ERROR', message: 'no checkpoint to rewind to', received: command };
        return rsnap;
      }
      case 'rewind_to_step': {
        var rts = this.checklistRewindTo(command.step);
        if (!rts) return { type: 'error', code: 'COMMAND_ERROR', message: 'no checkpoint at the start of that step', received: command };
        return rts;
      }
      default:
        // Plant / operator commands descend the stack from the Instructor slot (HR5).
        if (!this.engine) return { type: 'error', code: 'COMMAND_ERROR', message: 'no active plant', received: command };
        this.plantFresh = false;          // the player has touched this plant (see selectPlant)
        /* THE RETRY POINT (#818). In free play, lay a checkpoint at the instant before a failure
         * is injected or the reactor is tripped by hand, so the debrief's Retry lands exactly
         * there rather than up to 20 s of wall time (and, at speed, many plant-minutes) earlier.
         * Gated on the instructor's one free-play predicate: never while a scenario, guided
         * procedure or RUNNING walkthrough owns the ring (a finished walkthrough is free play). */
        /* A re-inject is a severity-slider drag on a failure already in: not a new event, and
         * one checkpoint per drag step would flush the ring. */
        if ((command.action === 'inject_failure' || command.action === 'scram') &&
            this.instructor && this.instructor.isFreePlay && this.instructor.isFreePlay()) {
          var already = command.action === 'inject_failure' && this.layer && this.layer.getActiveFailures &&
            this.layer.getActiveFailures().some(function (f) { return f.id === command.failure_id; });
          if (!already) this._pushCheckpoint();
        }
        /* the Instructor's rules may ask whether a press was refused (`refused`): the answer is this very reply, or the engine's throw */
        var ret = null, no = true;
        /* A PLANT INTERLOCK ANSWERS, IT DOES NOT THROW (#568 item 4): an engine refusal that carries the player's words
         * comes back in the kernel's own blocked shape, in the register in force. Any other throw goes on up. */
        var reg = this.activeRegister === 'industry' ? 'industry' : 'learning';
        var say = function (q) { return { type: 'blocked', code: 'INTERLOCK', message: q[reg], received: command }; };
        try {
          try { ret = this.instructor.handleCommand(command); }
          catch (eR) { if (!eR || !eR.refusal) throw eR; ret = say(eR.refusal); }
          if (ret && ret.refusal) ret = say(ret.refusal);
          no = !!ret && /^(refused|blocked|error)$/.test(ret.type);
        }
        finally { if (no && this.instructor.noteRefusal) this.instructor.noteRefusal(command.action, this.simTime); }
        return ret;
    }
  };

  // ------------------------------------------------------------- lifecycle (§6)
  SimulationService.prototype.start = function () {
    if (this.running) return;
    this.running = true;
    this._reschedule();
  };
  SimulationService.prototype.stop = function () {
    this.running = false;
    if (this._timer != null) { clearTimeout(this._timer); this._timer = null; }
  };
  // Self-rescheduling timer so a cadence change takes effect on the next tick.
  // (Browser/Node both have setTimeout; tests drive tick() directly instead.)
  /* 60x IS 60x *(OWNER, 2026-12-11: "make 60x really 60x")*. On PLAY the wait is broadcastMs LESS the time since the last
   * tick began: it was broadcastMs on top of the tick's own cost, which made 60x about 50x. Never under broadcastMs less
   * the step budget, so a slow machine still gets time to draw. Not on WARP, whose 70 ms budget would starve the page. */
  SimulationService.prototype._reschedule = function () {
    if (!this.running) return;
    if (this._timer != null) clearTimeout(this._timer);
    var self = this, delay = this.broadcastMs, now = this._perfNow();
    if (now != null && this._fireMs != null && this._tier !== 'warp') {
      delay = Math.max(8, delay - Math.min(now - this._fireMs, this.pacing.stepBudgetMs || 0));
    }
    this._timer = setTimeout(function () {
      self._fireMs = self._perfNow();
      // The step budget and the achieved-rate figure exist for THIS path only (#625).
      self._budgetArmed = true;
      try { self.tick(); } finally { self._budgetArmed = false; }
      self._reschedule();
    }, delay);
  };

  // ----------------------------------------------------------- broadcast (§10)
  /* A WALKTHROUGH STARTS ON THE DESIGN COOLING WATER (#968). It keeps the player's plant, and OUTPUT
   * now depends on the circulating-water inlet while many rows accept on OUTPUT alone (>= 99.5 MWe).
   * MEASURED at 77 and 85 degF before this: raise power, hold power, lower power and SG level could
   * not be finished, and nothing said why. The ordinary operator command, down the stack (HR5).
   * Returns the design inlet, degC, when it moved it (the instructor says so), else null. A plant
   * that publishes no design inlet is left alone. */
  SimulationService.prototype._cwInletToDesign = function () {
    var cs = this.engine.getControlState ? this.engine.getControlState() : null;
    var d = cs ? cs.cw_inlet_design_c : null;
    if (typeof d !== 'number' || typeof cs.cw_inlet_temp_c !== 'number' || Math.abs(cs.cw_inlet_temp_c - d) < 0.01) return null;
    var r = this.instructor.handleCommand({ action: 'set_condenser_cw_temp', c: d });
    return r && (r.type === 'error' || r.type === 'blocked') ? null : d;
  };

  // Register the fine sampler. `fn(instruments, true_state, control_state)` is called on a
  // fixed SIM-time interval inside tick() and should return a small plain object carrying
  // one or more of the SIDES above — the service folds the extremes and hands the buckets
  // over with the next broadcast. Pass null to stop sampling; with no sampler registered the
  // loop does no extra work at all, which is what keeps every headless runner and every test
  // harness on the old cost.
  //
  // There is ONE sampler and it has two consumers with different needs — the strip chart
  // (`v`/`tv`, packed over its series) and the bug-report recorder (`dv`, packed over
  // RD.DiagRecorder.FIELDS in raw true-state units). They ride one call rather than two
  // because the cost here is the CALL, not the packing: it runs up to CHART_SUB_MAX times
  // per broadcast.
  SimulationService.prototype.setFineSampler = function (fn) {
    this._fineSampler = (typeof fn === 'function') ? fn : null;
    if (!this._fineSampler) this._fineBuf = [];
  };

  // Take the fine samples accrued since the last call, and clear. Deliberately NOT part of
  // the snapshot: snapshots are checkpointed into the rewind ring and saved, and an array of
  // sub-samples riding along would bloat both for a purely visual concern. The UI pulls this
  // in its broadcast handler; anything that does not pull simply never accumulates, because
  // nothing registers a sampler.
  SimulationService.prototype.takeFine = function () {
    if (!this._fineBuf.length) return null;
    var out = this._fineBuf;
    this._fineBuf = [];
    return out;
  };

  SimulationService.prototype.subscribe = function (cb) {
    this.subscribers.push(cb);
    var self = this;
    return function () { var i = self.subscribers.indexOf(cb); if (i !== -1) self.subscribers.splice(i, 1); };
  };
  SimulationService.prototype._broadcast = function (snap) {
    for (var i = 0; i < this.subscribers.length; i++) this.subscribers[i](snap);
  };

  // ------------------------------------------------------------- save/restore (§8)
  SimulationService.prototype.saveState = function () {
    return {
      schema_version: '1.0',
      metadata: {
        sim_time: this.simTime, time_acceleration: this.timeAcceleration,
        plant_id: this.activePlantId, design_version: this.activeDesignVersion,
        initial_state: this.activeInitialState || 'hot_full_power',   // #563 item 3
        register: this.activeRegister,
        start_script: this._startScriptSave(),   // #934; absent in an old save
        player_clock: this.playerClock ? JSON.parse(JSON.stringify(this.playerClock)) : undefined,   // the speed the player chose in this walkthrough step, written by the page; absent in an old save
        proc_marks: Object.keys(this.procMarks || {}).length ? JSON.parse(JSON.stringify(this.procMarks)) : undefined,   // the marks of the Procedures tab; absent in an old save
        alarm_times: Object.keys(this.alarmTimes || {}).length ? JSON.parse(JSON.stringify(this.alarmTimes)) : undefined,   // when each alarm that is on lit, written by the page; absent in an old save: its alarms show the moment of the load
        crit_at: Object.keys(this._critAt || {}).length ? JSON.parse(JSON.stringify(this._critAt)) : undefined,   // when each critical alarm last arrived (CRITICAL_AGAIN_S); absent in an old save
        crit_back: Object.keys(this._critBack || {}).length ? JSON.parse(JSON.stringify(this._critBack)) : undefined,   // the returns still judged (CRITICAL_STAYS_S); absent in an old save
      },
      engine: this.engine.saveState(),                 // physics + instrument lag + PRNG (the bulk)
      control_failure: this.layer.saveState(),         // active failures, alarm states, rps
      instructor: this.instructor.saveState(),         // beat/scenario progress (trivial for the default)
    };
  };

  SimulationService.prototype.loadState = function (state) {
    if (!state || !state.metadata) return { type: 'error', code: 'COMMAND_ERROR', message: 'bad save state', received: state };
    if (!engineCtor(state.metadata.plant_id)) return { type: 'error', code: 'COMMAND_ERROR', message: 'unknown plant_id in save', received: state.metadata.plant_id };
    return this._restore(state, false, false, true);
  };

  // Shared restore core (file load + rewind). skipInstructor = the 'world'
  // rewind scope: the plant rolls back, the Instructor keeps its progress —
  // its time anchors are rebased so delay/time triggers don't chase a future
  // timestamp.
  // `newHistory` (a file load, never a rewind) starts the timeline over: see the install below.
  SimulationService.prototype._restore = function (state, skipInstructor, silent, newHistory) {
    var m = state.metadata;
    var Ctor = engineCtor(m.plant_id);
    // Reconstruct the right engine + config for this plant, then restore each layer.
    //
    // CONSTRUCT INTO LOCALS, INSTALL LAST (#554). engine.loadState throws on a schema
    // refusal or a missing sub-object, and assigning this.engine/this.layer FIRST left the
    // service holding a brand-new hot-full-power plant with a clean ControlLayer — every
    // injected failure, alarm and RPS latch wiped, the clock still running — while the UI
    // reported the file REJECTED. Measured: a scrammed 0.2 % plant at 1130 psia (7.79 MPa)
    // became a clean 100 % plant at 2234 psia (15.40 MPa) on a "Not a valid save file".
    // Nothing is installed until every load below has returned.
    //
    // m.initial_state (#563 item 3): a save taken on any preset other than Hot Full Power
    // used to be rebuilt at hot_full_power regardless. An old save has no initial_state and
    // falls back to hot_full_power, which is the pre-fix behaviour exactly.
    var eng = new Ctor({ initial_state: m.initial_state || 'hot_full_power', design_version: m.design_version || null, seed: this.seed });
    var lay = new RD.ControlLayer(eng, eng.getProtectionConfig());
    eng.loadState(state.engine);
    lay.loadState(state.control_failure);

    this.engine = eng;
    this.layer = lay;
    // the profile rides the ENGINE save (scalars.simplified, #950), so a load or a rewind takes the
    // service's profile from the plant it installed — a page reload keeps it, an old save clears it
    this._simplified = !!(eng.eng && eng.eng.simplified === true);
    if (this.instructor.connect) this.instructor.connect(this.layer);

    if (!skipInstructor) {
      // The Instructor is a PERSISTENT object, not reconstructed — a throw inside its own
      // load would leave it half-written on an otherwise good restore. Roll it back.
      var instrBefore = this.instructor.saveState ? this.instructor.saveState() : null;
      try {
        this.instructor.loadState(state.instructor);
      } catch (err) {
        if (instrBefore !== null && this.instructor.loadState) this.instructor.loadState(instrBefore);
        throw err;
      }
      this.activeRegister = m.register || 'learning';
    }
    /* The old history goes WITH the old plant, not before it (#914): cleared ahead of the loads
     * above, a file they refused kept the plant and still cost the player every Rewind point. */
    if (newHistory) {
      this.plantFresh = false;         // a restored plant is somebody's session (#811 follow-up)
      this.checkpoints = [];           // a user file-load invalidates the rewind ring
      this._rewindCursor = null;
      /* ...and Try again's points: the loaded plant is the new boot (#950 arcade) */
      this._retryMark = null; this._retryBoot = null; this._retryBootPending = this._simplified === true || m.plant_id === 'pwr_arcade';
      this._lastSandboxCpMs = null;
      this.timelineEpoch = (this.timelineEpoch || 0) + 1;   // a new history, not a rewind
      this.playerClock = m.player_clock || null;
      this.procMarks = m.proc_marks && typeof m.proc_marks === 'object' && !Array.isArray(m.proc_marks) ? JSON.parse(JSON.stringify(m.proc_marks)) : null;
    }

    /* a walkthrough-only failure restores only with its walkthrough (instructor_layer.js
     * releaseOrphanScriptedFailures) — after the instructor block, so a restored checklist keeps it */
    var ss = m.start_script;
    if (RD.__startKeepTimed !== true) { this._startHeld = this._startPeak = null; this._startLastNow = null; this._startHeldKey = null; }   // R2-M1: a restore starts the timed row maps again
    this.startScript = ss && this._startDef(ss.id, m.plant_id) ?
      { id: ss.id, armed_at: ss.armed_at > 0 || ss.armed_at === 0 ? ss.armed_at : null, fired: ss.fired || 0,
        done: renumberDone(Array.isArray(ss.done) ? ss.done.slice() : [], this._startDef(ss.id, m.plant_id), ss.list_rev), tag_off: !!ss.tag_off } : null;
    /* ...and with a scripted start (#934), whose own failures are part of the starting condition */
    if (!this.startScript && this.instructor.releaseOrphanScriptedFailures) this.instructor.releaseOrphanScriptedFailures();

    this.activePlantId = m.plant_id;
    this.activeInitialState = m.initial_state || 'hot_full_power';   // #563 item 3
    this.activeDesignVersion = m.design_version || null;
    this.simTime = m.sim_time;
    this.alarmTimes = m.alarm_times ? JSON.parse(JSON.stringify(m.alarm_times)) : {};   // a load and a rewind alike
    this._rowStopped = null;   // not saved: after a load or a Rewind an alarm the row waits for stops the clock again, whenever it comes
    this._critAt = m.crit_at ? JSON.parse(JSON.stringify(m.crit_at)) : {};   // the saved moment's own memory; an old save has none, so its first return stops the clock
    this._critBack = m.crit_back ? JSON.parse(JSON.stringify(m.crit_back)) : {};   // a return that stays through a save, a load or a rewind keeps its time
    this._sinceEval = 0;  // the protection accumulator rides the timeline (#588)
    this._fineBuf = [];   // timeline moved — stale sub-samples must not splice in
    // A save with no usable speed loads at real time (#914): undefined made the step count NaN
    // and the clock stood still with `running` true. The same clamp `_setSpeed` applies.
    this.timeAcceleration = (m.time_acceleration > 0 && isFinite(m.time_acceleration)) ? +m.time_acceleration : 1;
    this._authoredSpeed = false;
    this._prevTrueState = null;
    this._prevAlarms = null;
    this._prevScrammed = false;
    this._prevWouldTrip = false;
    this._prevFailureIds = null;
    this.broadcastMs = NORMAL_MS;
    this._resetPacing();   // the tier follows the restored speed; the quiet timer restarts (#625)
    if (skipInstructor && this.instructor.rebaseTime) this.instructor.rebaseTime(this.simTime);
    var rc = newHistory && this.instructor.checklist;
    if (rc && !rc.complete) { this._pushCheckpoint(); this.checkpoints[this.checkpoints.length - 1].resumed = true; }   // see _checklistRewindSlot

    // silent (in-tick instructor rewind): do NOT step the Instructor or broadcast
    // again — the caller (_assembleWithInstructor) reassembles and tick() broadcasts
    // once. Assemble without stepping so the return value is a valid rolled-back snap.
    if (silent) return this.assembleSnapshot();

    var snap = this._assembleWithInstructor();
    this._broadcast(snap);
    return snap;
  };

  // Convenience for tests / headless drivers: advance N broadcast cycles
  // synchronously (no timers), honoring play/pause via `running`.
  //
  // *** n IS CYCLES, NOT SECONDS. *** One cycle is `_stepsPerBroadcast()` physics
  // steps = timeAcceleration × (broadcastMs / 1000) of SIM TIME — 0.1 s at the 10 Hz
  // default, and only 0.05 s once `_updateCadence` decides it is in a transient
  // (NORMAL_MS 100 → TRANSIENT_MS 50). So the sim time a cycle buys you is NOT
  // constant within a single run, and `advanceCycles(400)` is 40 s at 1×, not 400 s.
  //
  // If you want a duration, DRIVE OFF `simTime` — `var t = svc.simTime + secs; while
  // (svc.simTime < t) svc.advanceCycles(1);` — do not divide seconds by an assumed
  // cycle length. Two gates were wrong about this: #194 read a settled equilibrium off
  // an 83 s control loop after 40 s and filed a plant defect that did not exist (a
  // non-defect that reached an owner ruling before anyone checked PHYSICS_DT), and
  // #261/run_autoctl's `run(simSeconds)` looped cycles on a "~1 s per cycle at 10×"
  // assumption and delivered 91.7 % of its requested sim time, every shortfall landing
  // inside the transients it was there to measure. See also #245, the same "gate
  // running below its declared sim rate" failure reached through timeAcceleration.
  SimulationService.prototype.advanceCycles = function (n) {
    var last = null;
    var wasRunning = this.running;
    this.running = true;
    for (var i = 0; i < n; i++) last = this.tick();
    this.running = wasRunning;
    return last;
  };

  RD.SimulationService = SimulationService;
  RD.DefaultInstructor = DefaultInstructor;

})(globalThis.RD || (globalThis.RD = {}));
