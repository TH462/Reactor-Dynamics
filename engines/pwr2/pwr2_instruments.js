/* pwr2_instruments.js — THE INSTRUMENT LAYER: what the plant SAYS, between what it IS and
 * everyone who reads it (Hard Rule 1). Built 2026-08-20 under the owner's ruling "Do option 1"
 * on #479's drained owed list.
 *
 * WHAT IT MODELS, per channel: a first-order sensing lag (a second cascaded lag where the
 * source gives one), band-limited AR(1) noise, and operator-injectable failures. Consumers —
 * the RPS drivers in pwr2_engine, the preview page's readouts — read `ins.reading[id]`;
 * NOTHING in here writes physics, and true_state stays truth (the contract is unchanged).
 *
 * SOURCED where the corpus gives a number, and the two that are sourced matter most:
 *   - RTD lag 2.0 s and the HOT-LEG measurement filter 3.5 s — Ginna UFSAR ch15
 *     (ML20339A101) Table 15.0-6 footnote b, verbatim: "a time constant (first order lag) of
 *     2.0 seconds for the RTDs and a filter (lag) of 3.5 (or 6.0) seconds on the hot-leg
 *     temperature measurement". The 3.5/6.0 pair's LOWER member is taken (the higher is the
 *     more conservative analysis case; a simulator wants the nominal instrument, and the
 *     choice is declared here rather than silent).
 *   - Every other tau and every sigma is [open] — plausible transmitter-class values, waiting
 *     on sources; each is a named constant, none is load-bearing for a safety claim.
 *
 * THE ANALYSIS' OWN DELAY BECOMES EMERGENT: the OT delta-T channel's effective delay is now
 * RTD lag + hot-leg filter + the RPS's sourced 2.0 s hold — the same pieces footnote b sums
 * to its 7.0 s figure. The lead/lag COMPENSATION that undoes sensing lag in a real setpoint
 * chain stays out (its constants are COLR-resident, pwr2_protection.js declares it), which
 * matches footnote b's own conservative modelling: the analysis does not credit it either.
 *
 * PER-CHANNEL INDEPENDENT PRNG STREAMS — a deliberate design departure from pwr_instruments.js,
 * whose single cross-step stream makes channel ORDER load-bearing: every appended channel there
 * must ship noise:0 or shift every stream after it (the appended-instrument-PRNG trap, worked
 * repeatedly). Here each channel's stream is seeded from a hash of its OWN id: adding, removing
 * or reordering channels cannot move any other channel's noise, and the gate proves it by
 * injection. Determinism per channel is exact, so gates and A/B rides are reproducible.
 *
 * FAILURE MODES (operator/instructor-injectable through the facade's one door):
 *   'stuck'  — the reading freezes where it is (the TMI class: a healthy-looking liar)
 *   'low'    — rails to the channel's range floor
 *   'high'   — rails to the channel's range ceiling
 *   'noisy'  — sigma multiplied by the given value, or NOISY_MULT (a failing transmitter, still roughly right)
 * A failed channel keeps its lag state current so a 'restore' heals to a sane value, not to
 * a stale buffer.
 *
 * NOT HERE, deliberately: save/restore (PWR2 has no snapshot layer yet — Option B's), alarm
 * logic (a consumer's job), and the control systems' switchover — in this stage the RPS and
 * the page read instruments; the CONTROL loops (dump controller, pressurizer level/pressure
 * control) still read truth, because each switchover changes a control loop's stability under
 * lag and noise and owes its own measured pass. Declared in PWR2_VALIDATION.md §54.
 */
(function (root) {
  'use strict';

  var RD = root.RD && root.RD.pwr2;
  if (!RD || !RD.water) throw new Error('pwr2_instruments: load the pwr2 stack first');

  function clip(x, lo, hi) { return x < lo ? lo : (x > hi ? hi : x); }

  /* mulberry32 — one PRNG per channel, seeded from the channel id's own hash (fnv1a), so no
   * channel's stream depends on any other channel's existence. */
  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return h >>> 0;
  }
  /* STATE-CARRYING mulberry32 (reworked for stage B2, 2026-08-20): the PRNG state is a plain
   * uint32 ON THE CHANNEL, advanced functionally — a closure-held state cannot ride a
   * saveState()/loadState() round trip, and re-seeding on load would silently rewind every
   * channel's noise phase. Same generator, same streams, bit-identical to the closure form. */
  function rngNext(state) {
    var a = (state + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return { state: a, value: ((t ^ (t >>> 14)) >>> 0) / 4294967296 };
  }

  /* 'noisy' failure: the DEFAULT sigma multiplier [open]. The board layer's own default (#899):
   * it was 12 here and 5 there, so the panel's "5" box described neither. */
  var NOISY_MULT = 5;
  /* 'drift' failure: the default rate, a fraction of the channel's span per minute (#901). The
   * board's pwr_config DEFAULT_DRIFT_SPAN_PER_MIN carries the reason; run_pwr2_shell asserts
   * the two layers agree. */
  var DRIFT_SPAN_PER_MIN = 0.01;
  /* AR(1) CORRELATION TIME, PER CHANNEL — [derived], and it used to be a global 8 s (#590).
   *
   * THE ORIGINAL RATIONALE WAS A DISPLAY ONE, and its own comment said so: *"band-limited, the
   * lesson pwr_instruments learned the hard way: white noise re-drawn every step reads twitchy,
   * not alive."* True, and it is still honoured below. What was never asked is what an 8 s
   * correlation does to a CONTROLLER reading the same channel — and 8 s is exactly the feed
   * pump's time constant, i.e. dead centre of the feed loop's control band.
   *
   * MEASURED (#590): the feed controller integrates it. At steady full power with nothing
   * touched, SG level wandered 1.975 % peak-to-peak and reactor power 0.567 %, against 0.001 %
   * with the noise off — identical to the plant in MANUAL. There was no limit cycle to tune
   * out; the controller was chasing its own instruments, and no gain in the module could tell
   * the difference between that and a real disturbance.
   *
   * THE DERIVATION: sensor noise cannot be SLOWER than the sensor's own damping. A transmitter
   * that takes tau_s to follow the process cannot pass a fluctuation that lasts 8x longer than
   * that — a wander on that timescale is not noise, it is DRIFT, and a controller is supposed to
   * chase drift. So the correlation is tied to each channel's own tau_s, at half of it, which is
   * the only per-channel timescale this model has. The global 8 s was 8x the flow and level
   * channels' 1.0 s lag and 40x the power range's 0.2 s.
   *
   * THE DISPLAY RATIONALE SURVIVES: at DT 0.02 s a 0.5 s correlation is 25 steps, nothing like
   * the per-step redraw the original comment was avoiding, and the board damps these channels
   * again for the eye (`sg_level` 1.5, `fw_flow` 2). Measured, the INDICATED level still swings
   * 2.29 % against 2.87 % before — the gauge stays alive because SIGMA IS UNTOUCHED. */
  /* THE FRACTION IS BOUNDED AT BOTH ENDS AND CHOSEN BETWEEN THEM, which is what an honest
   * [tune] looks like. ABOVE: physics — the correlation must not exceed the sensing lag, or the
   * "noise" is slower than the transmitter can follow and is drift by another name, so
   * frac <= 1.0. BELOW: the display rationale this constant was born with — at DT 0.02 s a 0.25 s
   * correlation is 12.5 steps, nothing like the per-step redraw that reads twitchy; below about
   * 0.1 it starts to. Inside that range the value is set on the ruled control criterion, and
   * this comment says so rather than presenting it as derived.
   *
   * MEASURED across the range (steady full power, 25-35 min window, detrended peak-to-peak):
   *   frac   SG level   reactor power   INDICATED level (the gauge)
   *   1.00     0.717 %      0.260 %          2.348 %
   *   0.50     0.509 %      0.194 %          2.285 %
   *   0.25     0.361 %      0.141 %          2.142 %      <- adopted
   *   0.15     0.280 %      0.112 %          1.964 %      <- the gauge starts to go quiet
   * against 1.975 % / 0.567 % / 2.873 % on the shipped global 8 s. The GAUGE KEEPS 75 % of its
   * liveliness because sigma is untouched; what changed is only how long a wander lasts. */
  var NOISE_TAU_FRAC = 0.25;
  function noiseTau(c) { return Math.max(0.05, (c.tau_s || 1.0) * NOISE_TAU_FRAC); }

  /* THE CHANNEL TABLE. src = the true_state field feeding it (the published contract — this
   * module consumes true_state exactly like an external reader, which is what makes it
   * testable standalone). tau_s = first-order sensing lag; tau2_s = a cascaded second lag
   * where the source names one. range = rail values for the 'low'/'high' failures and the
   * clip on every reading. sigma = stationary noise, in the channel's own unit. */
  var CHANNELS = [
    /* nuclear */
    { id: 'power_range',      src: 'power_pct',                tau_s: 0.2,  sigma: 0.3,  range: [0, 130] },      /* [open] ion chambers are fast */
    { id: 'startup_rate',     src: 'startup_rate_dpm',         tau_s: 2.0,  sigma: 0.05, range: [-4, 7] },       /* [open] rate meter smoothing */
    /* temperatures — the SOURCED pair */
    { id: 'tavg',             src: 'tavg_c',                   tau_s: 2.0,  sigma: 0.15, range: [0, 400] },      /* [sourced] RTD 2.0 s, 15.0-6 fn b */
    { id: 'thot',             src: 'thot_c',                   tau_s: 2.0,  tau2_s: 3.5, sigma: 0.2, range: [0, 400] },  /* [sourced] RTD + hot-leg filter */
    { id: 'tcold',            src: 'tcold_c',                  tau_s: 2.0,  sigma: 0.15, range: [0, 400] },      /* [sourced] RTD 2.0 s */
    /* primary */
    { id: 'primary_pressure', src: 'pressure_mpa',             tau_s: 0.5,  sigma: 0.02, range: [0, 20] },       /* [open] transmitter-class */
    { id: 'pzr_level',        src: 'pzr_level_pct',            tau_s: 1.0,  sigma: 0.3,  range: [0, 100] },      /* [open] dP cell */
    { id: 'loop_flow',        src: 'rcs_flow_dp_pct',          tau_s: 1.0,  sigma: 0.5,  range: [0, 120] },      /* [open] elbow-tap dP. Reads the TAP's flow,
                                                                  not mass flow (#849): the board's rcs_flow reads it (owner ruling 2026-09-04, #619),
                                                                  and WTSM 3.2 (ML11223A213): "This flow signal is used for indication and protection." */
    { id: 'boron',            src: 'boron_ppm',                tau_s: 60.0, sigma: 2.0,  range: [0, 3000] },     /* [open] a SAMPLE analyzer — minutes, not seconds */
    { id: 'porv_tailpipe_temp', src: 'porv_tailpipe_temp_c',   tau_s: 5.0,  sigma: 0.5,  range: [0, 400] },      /* [open] pipe-clamp TC */
    /* secondary + BOP */
    { id: 'steam_pressure',   src: 'steam_pressure_mpa',       tau_s: 0.5,  sigma: 0.01, range: [0, 12] },       /* [open] */
    { id: 'steam_flow',       src: 'steam_flow_normalized',    tau_s: 1.0,  sigma: 0.01, range: [0, 2.5] },      /* [open] venturi dP */
    { id: 'sg_level',         src: 'sg_level_pct',             tau_s: 1.0,  sigma: 0.3,  range: [0, 100] },      /* [open] dP cell, pzr_level's class.
                                                                  NARROW range on purpose: the lo-lo function's sourced LSSS is "a percent of narrow
                                                                  range instrument span" (Ginna TS Bases B 3.3.2, ML20339A221). The downcomer
                                                                  shrink/swell SHIFT arrives via extras — see stepInstruments. */
    { id: 'sg_steam_flow',    src: 'steam_out_total',          tau_s: 1.0,  sigma: 0.01, range: [0, 2.5] },      /* [open] venturi dP, steam_flow's class.
                                                                  THE ELEMENT-2 CHANNEL (#540). `steam_flow` is the TURBINE's draw; this is TOTAL
                                                                  steam leaving the generator (turbine + dumps + ADV + code safeties). The
                                                                  three-element controller's flow error is steam OUT minus feed IN (WTSM 11.1),
                                                                  and post-trip the dumps carry the steam while `steam_flow` reads ~0 — so a
                                                                  controller on the turbine channel sees no demand and feeds nothing.
                                                                  IT DID NOT EXIST UNTIL #540, and pwr2_engine.js read it anyway: the wire was
                                                                  `rdF.sg_steam_flow !== undefined ? ... : rdF.steam_flow`, so it took the
                                                                  fallback on EVERY step and #509 item 5 was never actually fixed. Measured on
                                                                  a turbine trip with P-9 defeated, dumps carrying 0.701 of rated: 3,452 kg
                                                                  (7,611 lbm) and 28.5 narrow-range points lost at the dip. Appending is safe
                                                                  here — each channel's PRNG is seeded from a hash of its OWN id (see the
                                                                  header), which is the whole reason this module departed from pwr_instruments. */
    { id: 'fw_flow',          src: 'fw_flow_normalized',       tau_s: 1.0,  sigma: 0.01, range: [0, 2.5] },      /* [open] venturi dP, steam_flow's class —
                                                                  the three-element controller's element 3 (WTSM 11.1: flow error = steam − feed) */
    { id: 'hotwell_level',    src: 'hotwell_level_pct',        tau_s: 1.0,  sigma: 0.3,  range: [0, 100] },      /* [open] dP cell, sg_level's class (#950).
                                                                  Ginna ch10 §10.4.3: "Hotwell level is displayed in the main control room". Wired
                                                                  to no board tile yet. Inserted mid-table safely — each channel seeds its own PRNG. */
    { id: 'cst_level',        src: 'cst_level_pct',            tau_s: 1.0,  sigma: 0.3,  range: [0, 100] },      /* [open] tank level transmitter (coordinator recommendation
                                                                  pending owner ruling 2026-12-16). Ginna ch10: "Redundant level indications and low level alarms in the control room". */
    { id: 'mwe_output',       src: 'mwe_output',               tau_s: 0.5,  sigma: 0.2,  range: [0, 120] },      /* [open] wattmeter */
    /* containment */
    { id: 'containment_pressure', src: 'containment_pressure_mpa', tau_s: 1.0, sigma: 0.001, range: [0, 2] },    /* [open] */
    /* the pressurizer relief tank, GAUGE on containment (owner request 2026-12-12); range UNVERIFIED
     * -15..150 psig, the board layer's own (pwr_config). Appended — each channel seeds its own PRNG. */
    { id: 'prt_pressure',     src: 'prt_pressure_mpa',         tau_s: 1.0,  sigma: 0.001, range: [-0.1034, 1.0342] }, /* [open] */
    /* THE TWO LOW NUCLEAR RANGES (2026-09-26), added because the RPS now reads them: the
     * source-range high flux trip and the P-6 permissive (pwr2_protection). HR1 — protection
     * reads a channel, not the plant. Ids, lags and ranges are the board layer's own
     * (pwr_config's nis block), so an injected failure lands on both layers together, the #507
     * convention. sigma 0 on purpose: both are LOG-domain signals, a linear sigma is meaningless
     * across twelve decades, and counting noise stays the board layer's; a noiseless IR is also
     * why P-6 needs no confirmation timer. Appended — each channel seeds its own PRNG (header),
     * and a save without them restores the rest and primes these on the first step. */
    { id: 'source_range',     src: 'sr_counts_cps',            tau_s: 0.5,  sigma: 0,    sigma_failed: 0.02, log: true, range: [1, 1e6] },          /* [adopted] pwr_config nis; sigma_failed in decades, what 'noisy' scales */
    { id: 'intermediate_range', src: 'ir_amps',                tau_s: 0.5,  sigma: 0,    sigma_failed: 0.02, log: true, range: [1e-11, 2.5e-3] },   /* [adopted] pwr_config nis; top 2e-3 -> 2.5e-3 A (#844) so the 25 % IR trip (2.083e-3 A) is on scale */
    /* THE RELIEF TANK'S WATER TEMPERATURE (#953) — what PRT HI TEMP reads (HR1). Ginna TS Bases
     * (ML20339A221): safety flow "is indicated by ... increase in the pressurizer relief tank
     * temperature or level". [open]: a thermocouple well, 10 s lag, range 32-482 degF (0-250 degC).
     * sigma 0; appended LAST — each channel seeds its own PRNG. */
    { id: 'prt_temp',         src: 'prt_temp_c',               tau_s: 10.0, sigma: 0,    range: [0, 250] }          /* [open] */
  ];

  function createInstruments(opts) {
    opts = opts || {};
    var hasSeed = opts.seed !== undefined && opts.seed !== null;
    var ins = {
      noiseScale: (opts.noise_scale !== undefined) ? +opts.noise_scale : 1,
      channels: {}, reading: {}, failure: {}
    };
    CHANNELS.forEach(function (c) {
      ins.channels[c.id] = {
        spec: c,
        lag1: null, lag2: null,            /* primed from the first true reading */
        noise: 0,
        /* the channel's OWN stream — see header. With a seed (#851: the service seed, passed by
         * the shell) the stream is fnv1a('<seed>:<id>'): still independent of every other
         * channel, still a pure function of (seed, id), so save/load (rngState rides the save)
         * and rewind stay bit-exact. No seed: the legacy id-only stream. */
        rngState: (hasSeed ? fnv1a(String(opts.seed >>> 0) + ':' + c.id) : fnv1a(c.id)) | 0
      };
      ins.failure[c.id] = null;
    });
    return ins;
  }

  /* fail(ins, id, mode, value) / restore(ins, id) — mode: 'stuck' | 'low' | 'high' |
   * 'noisy' | 'drift' | 'dead'. Unknown channel or mode THROWS — a misspelled failure that
   * silently does nothing would read exactly like a plant surviving it. `value` (#507
   * wave 3): a STUCK channel freezes at it instead of the current reading — the CA-4 class
   * (a level sensor failed at 20 %, not wherever it happened to be) needs the value to be
   * the teaching point. For 'drift' (#507 wave 6), `value` is the RATE in the channel's own
   * units/s — decades/s on a log channel — defaulting to DRIFT_SPAN_PER_MIN of the span; the offset
   * accumulates in sim time (HR6) and rides the save as plain state. 'dead' rails the
   * channel at range[0], the current engine's bottoms-out semantic. For 'noisy', `value` is
   * the sigma multiplier. A failed channel rails at ITS OWN range, never the gauge's narrower
   * one: steam flow's gauge tops out at 1.2 and its safety-injection setpoint is 1.55, so a
   * display range here would disable protection (HR1). */
  function fail(ins, id, mode, value) {
    if (!ins.channels[id]) throw new Error('pwr2_instruments: no channel "' + id + '"');
    if (['stuck', 'low', 'high', 'noisy', 'drift', 'dead'].indexOf(mode) < 0) {
      throw new Error('pwr2_instruments: no failure mode "' + mode + '"');
    }
    var c = ins.channels[id].spec, given = value !== undefined && value !== null && isFinite(+value);
    var lo = c.range[0], hi = c.range[1], f = { mode: mode };
    if (mode === 'drift') {
      f.offset = 0;
      f.rate = given ? +value : DRIFT_SPAN_PER_MIN * (c.log ? Math.log10(hi / lo) : hi - lo) / 60;
    } else if (mode === 'noisy') {
      f.mult = given ? +value : NOISY_MULT;
    } else {
      f.held = (mode === 'stuck' && value !== undefined && value !== null) ? value : ins.reading[id];
    }
    ins.failure[id] = f;
  }
  function restore(ins, id) {
    if (id === undefined || id === null) {
      Object.keys(ins.failure).forEach(function (k) { ins.failure[k] = null; });
      return;
    }
    if (!ins.channels[id]) throw new Error('pwr2_instruments: no channel "' + id + '"');
    ins.failure[id] = null;
  }

  /* ================================================================ SHRINK AND SWELL (#872)
   * The NARROW-RANGE level is a downcomer dP cell, and the downcomer reads more than inventory.
   * WAT 05 §5.2.3 (ML11216A094), verbatim: *"with an increase in steam flow, indicated level
   * inherently rises. This is called swell. With a drop in steam flow, indicated level inherently
   * drops. This is called shrink. ... The change in indicated level is not due to a change in
   * steam generator inventory."* WTSM 3.2 §3.2.3.4 (ML11223A213) gives the mechanism and its
   * TIME SHAPE: a steam-flow drop raises steam pressure, *"the steam bubbles in the tube bundle
   * region ... collapse"*, the bundle can no longer *"hold up the level in the downcomer"*; then
   * *"the continued heat input from the primary ... raise[s] the temperature in the generator to
   * a new saturation condition and boiling increases ... level starts to return to setpoint"*;
   * and *"the more rapid the change in steam flow, the more pronounced will be the effect"*.
   *
   * THE FORM — a band-pass on the steam leaving the generator (`steam_out_total`: turbine +
   * dumps + ADV + safeties, fraction of rated):
   *     shift = gain * (f_dev - f_rec),  f_dev = lag(f, tau_dev),  f_rec = lag(f, tau_rec)
   *   f_dev is the bundle's void responding to the new flow (bubbles collapse or form over
   *   seconds); f_rec is the generator settling at its new saturation, which hands the downcomer
   *   back. ZERO AT ANY STEADY FLOW, so the sourced mass->level map (pwr2_sg LEVEL_MAP) and every
   *   steady initial condition are untouched, and the effect is rate-dependent by construction —
   *   a step shows it, a slow ramp barely does, which is WTSM 3.2's last sentence. Steam flow is
   *   the driver both sources name; the pressure that WTSM 3.2 routes it through moves WITH the
   *   flow here and is not a second input. Reactor power is not an input at all (it was, #872).
   *
   * WIDE RANGE IS NOT SHIFTED. WAT 05 §5.4.11: *"Wide range steam generator level ... is
   * generally not affected by shrink or swell."*
   *
   * ⚠ THE THREE NUMBERS ARE UNVERIFIED — no document in the corpus states a magnitude or a time
   * constant in text. FITTED to WAT 05's own plots (PLOT READS, +/-3 % NR, +/-3 s), declared:
   *   gain 60 % NR per unit of rated steam flow — Transient 5.04 (p. 5-47, 100->15 % rapid load
   *     decrease): steam flow drops ~0.47 of rated and level goes 44 % -> ~23 % (-21 points), no
   *     trip; Transient 5.12 (p. 5-59, 100->50 %): a ~0.4 flow dip, ~-16 points. Both say ~45 %
   *     NR of PEAK shrink per unit of rapid flow drop; the band-pass reaches 0.73 of its gain at
   *     the trough, so 60. Measured here: 100->15 MWe cut -18 points, 100->50 MWe cut -7.
   *   tau_dev 5 s, tau_rec 60 s — put the step-response trough at 13.6 s, against the ~14 s
   *     trough of the Transient 5.12 plot. tau_rec is the least constrained: every trace there
   *     recovers under the feed controller.
   * ⚠ DECLARED DEPARTURE — THE FULL-POWER TRIP DOES NOT GO OFF-SCALE LOW HERE. WAT 05 Transient
   *   5.11 item 9: "Steam generator level shrinks to below the bottom of the narrow-range
   *   indicating range". The source plant programs 44 % NR and its steam flow goes to zero at
   *   the trip; this plant programs 65 % NR (owner ruling #355) and its dumps take 0.3 of rated
   *   flow within 1 s, so at the plot-fitted gain the gauge bottoms at 38.2 % NR (MEASURED,
   *   hot_full_power, turbine + reactor trip, seed 4242). Fitting the trip instead (gain 125)
   *   over-shrinks every load cut 2-4x against the same plots (#872). So no low-low AFW start
   *   comes from the trip shrink, and pwr2_protection's #818 stand-in start stays.
   * NOT MODELLED (declared, understates reality): the cold-feed shrink WTSM 3.2 describes at low
   * power (*"a rapid increase in feed water flow will put more relatively cold water in the steam
   * generator than the primary can heat up ... measured level drops"*), and the static void
   * hold-up WTSM 3.2 / Ginna UFSAR §15.6 describe (more mass at no load) — tried and measured
   * 4x the plots' magnitude as fitted, record in inbox/option1_static_void.patch on lane/swell. */
  var SWELL = {
    gain_pct: 60,      /* % NR per unit of rated steam flow  [UNVERIFIED — plot-read fit, above] */
    tau_dev_s: 5.0,    /* s  the bundle void's response      [UNVERIFIED — plot-read fit] */
    tau_rec_s: 60.0    /* s  return to the new saturation    [UNVERIFIED — plot-read fit] */
  };
  /* stepSwell(st, f, dt) -> the narrow-range shift, % NR. `st` carries {f_dev, f_rec}; absent
   * (a fresh plant, or a save from before #872) they are PRIMED to the present flow, so a load
   * lands on a quiet gauge rather than a phantom step from zero. */
  function stepSwell(st, f, dt) {
    if (typeof f !== 'number' || !isFinite(f)) return 0;
    if (typeof st.f_dev !== 'number' || !isFinite(st.f_dev)) st.f_dev = f;
    if (typeof st.f_rec !== 'number' || !isFinite(st.f_rec)) st.f_rec = f;
    if (dt > 0) {
      st.f_dev += (dt / (SWELL.tau_dev_s + dt)) * (f - st.f_dev);
      st.f_rec += (dt / (SWELL.tau_rec_s + dt)) * (f - st.f_rec);
    }
    return SWELL.gain_pct * (st.f_dev - st.f_rec);
  }

  /* stepInstruments(ins, dt, ts, extras) — ts is a true_state-shaped object. Reads only.
   *
   * extras.shift (optional): { channelId: value } added to the TRUE value before the lag —
   * a MEASUREMENT-side displacement that is not instrument error and not in true_state.
   * Its one user: sg_level's downcomer shrink/swell — `stepSwell` above (#872; it was 0.8 x
   * smoothed reactor-power rate until then, which no source names). D3 §3 keeps the SG one
   * lumped node, so the mass ledger cannot carry it, and the A/B pre-registration (A9)
   * requires it as an instrument-side effect. Shift BEFORE the lag. */
  function stepInstruments(ins, dt, ts, extras) {
    var shift = extras && extras.shift;
    CHANNELS.forEach(function (c) {
      var ch = ins.channels[c.id];
      var truth = ts[c.src];
      if (shift && typeof shift[c.id] === 'number' && isFinite(shift[c.id]) &&
          typeof truth === 'number') {
        truth = truth + shift[c.id];
      }
      if (typeof truth !== 'number' || !isFinite(truth)) {
        /* a missing true field is a WIRING defect, not a plant condition — hold the last
         * reading rather than emit NaN into every consumer, and leave the lag state alone */
        /* null as well as undefined (#555): a save's JSON round trip writes a non-finite
         * reading out as null, and a null read as a number is 0 — a plausible, wrong value
         * that no isFinite() guard in the tree rejects. Treat it as "no reading yet". */
        if (ins.reading[c.id] === undefined || ins.reading[c.id] === null) ins.reading[c.id] = NaN;
        return;
      }
      /* lag chain — primed to truth on the first step so a fresh plant does not spend its
       * first tau climbing from zero */
      if (ch.lag1 === null) { ch.lag1 = truth; ch.lag2 = truth; }
      var a1 = dt / Math.max(c.tau_s, dt);
      ch.lag1 += a1 * (truth - ch.lag1);
      var sensed = ch.lag1;
      if (c.tau2_s) {
        var a2 = dt / Math.max(c.tau2_s, dt);
        ch.lag2 += a2 * (ch.lag1 - ch.lag2);
        sensed = ch.lag2;
      }
      /* AR(1) noise: exact discrete update, stationary sigma = spec sigma x noiseScale */
      var f = ins.failure[c.id];
      var sig = (f && f.mode === 'noisy')
        ? (c.sigma || c.sigma_failed || 0) * ins.noiseScale * (f.mult !== undefined ? f.mult : NOISY_MULT)
        : c.sigma * ins.noiseScale;
      if (sig > 0) {
        var rho = Math.exp(-dt / noiseTau(c));
        var r1 = rngNext(ch.rngState); var r2 = rngNext(r1.state);
        ch.rngState = r2.state;
        var u1 = Math.max(r1.value, 1e-12), u2 = r2.value;
        var gauss = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
        ch.noise = rho * ch.noise + Math.sqrt(1 - rho * rho) * sig * gauss;
      } else {
        ch.noise = 0;
      }
      var value = c.log ? sensed * Math.pow(10, ch.noise) : sensed + ch.noise;
      /* failures override the healthy path — but the LAG STATE above stayed current, so a
       * restore heals to now, not to the moment of failure */
      if (f) {
        if (f.mode === 'stuck') value = f.held;
        else if (f.mode === 'low') value = c.range[0];
        else if (f.mode === 'high') value = c.range[1];
        else if (f.mode === 'drift') { f.offset += f.rate * dt; value = c.log ? sensed * Math.pow(10, f.offset) : sensed + f.offset; }
        else if (f.mode === 'dead') value = c.range[0];
        /* 'noisy' already applied through sig */
      }
      ins.reading[c.id] = clip(value, c.range[0], c.range[1]);
    });
    return ins.reading;
  }

  root.RD.pwr2.instruments = {
    CHANNELS: CHANNELS,
    NOISY_MULT: NOISY_MULT,
    DRIFT_SPAN_PER_MIN: DRIFT_SPAN_PER_MIN,
    /* the per-channel correlation time, exported so a gate can assert it against each
     * channel's own tau_s rather than retyping the rule (#590) */
    noiseTau: noiseTau,
    createInstruments: createInstruments,
    stepInstruments: stepInstruments,
    SWELL: SWELL,
    stepSwell: stepSwell,
    fail: fail,
    restore: restore
  };
})(globalThis);
