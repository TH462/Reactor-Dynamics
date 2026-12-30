/*
 * instructor_layer.js — M6, the real Instructor (scenario + walkthrough engine).
 *
 * Replaces the M6·PH placeholder in the same slot with the same interface, so
 * nothing above (M5) or below (M4) changes (M6 §18). Two content containers run
 * on one engine object:
 *
 *   SCENARIOS  (RD.SCENARIOS[id])           — authored beats: triggers, two-register
 *              commentary, failure injection, auto-commands, gating, branching
 *              (M6 §4–§6). Started via M5's `start_scenario`.
 *   PROCEDURES (RD.MANUAL_PROCEDURES[key])  — Path 2 walkthroughs: the SAME validated
 *              procedure artifact the manual and harness use (CONTEXT §12); the
 *              Instructor runs its steps with auto-advance and strict gating.
 *              Started via M5's `start_follow`. Procedures are NOT converted to
 *              beats — no second copy of the content.
 *
 * FREE-PLAY INVARIANT (M6 §18, enforced by test/run_m6ph.js): with nothing loaded
 * this layer is byte-identical to the placeholder — commands forward unaltered,
 * step() does nothing, getMessage() is the empty block.
 *
 * HR1: triggers and operator grading read snapshot.instruments; `true_state`
 * triggers are the author's deliberate invisible hook. Grading falls back to
 * true_state only for parameters with no instrument twin (Gameplay §6 exception).
 * HR5: gating happens here, in the command path; blocked commands never descend.
 * HR7: the Instructor injects failures by COMMAND through the layer below.
 *
 * Beat triggers must never read snapshot.instructor — during step() it still
 * holds the previous cycle's message (M5 folds the new one in afterwards).
 *
 * Attaches RD.InstructorLayer.
 */
;(function (RD) {
  'use strict';

  // ---------------------------------------------------------------- grading map
  // Procedure predicate param (a true_state field, CONTEXT §6.3) → the instrument
  // the operator actually reads (ids from each engine's instrument model). Grading
  // is instrument-first (HR1); params absent here have no instrument twin and fall
  // back to true_state — the documented exception (Gameplay §6). Data, not logic
  // (HR3); candidate for extraction to the engine configs if it grows.
  var PARAM_INSTRUMENT = {
    pwr: {
      power_pct: 'power_range', pressure_mpa: 'primary_pressure', sg_level_pct: 'sg_level',
      pzr_level_pct: 'pzr_level', tavg_c: 'tavg', thot_c: 'thot', tcold_c: 'tcold',
      steam_pressure_mpa: 'steam_pressure', boron_ppm: 'boron_analyzer',
    },
    /* THE SHIPPED PLANT (#526/#244, 2026-08-31). Authored against pwr2_instruments.js's
     * own channel ids — NOT copied from pwr (its `boron_analyzer` is `boron` here).
     * Every id verified present in a live pwr2 broadcast by test/run_checklist_pwr2.js,
     * which reddens if one goes missing.
     *
     * ⚠ THIS COMMENT USED TO SAY "PWR2 has no SR/IR channels, so sr_counts_cps grades
     * true_state, the documented exception" AND THAT WAS STALE (#749 item 1, measured
     * 2026-09-18). PWR2 has no SR/IR channel of its OWN — pwr2_instruments.js serves the
     * internal reactor protection system and defines neither — but the SHELL carries a
     * reused `RD.PWRInstruments` (pwr2_shell.js: "reuse pwr_instruments.js unchanged"),
     * and that layer is where `source_range` lives. MEASURED on a live pwr2 broadcast,
     * `hot_zero_power`, seed 42, 2.0 s in: `instruments.source_range` = 499.0 against
     * `true_state.sr_counts_cps` = 502.0, one of 88 channels present. The board has drawn
     * that reading the whole time (`IN(s).source_range`, pwr_board_wiring), so the tile and
     * the acceptance were on different channels — measured divergence over the authored
     * 1/M ladder, instrument/truth 0.83 to 1.18. The map entry below closes it. Same class
     * as `subcooling_margin` and `pzr_spray_flow` above, which were already mapped that way. */
    pwr2: {
      power_pct: 'power_range', pressure_mpa: 'primary_pressure', sg_level_pct: 'sg_level',
      pzr_level_pct: 'pzr_level', tavg_c: 'tavg', thot_c: 'thot', tcold_c: 'tcold',
      steam_pressure_mpa: 'steam_pressure', boron_ppm: 'boron_analyzer',
      startup_rate_dpm: 'startup_rate', pump_flow_pct: 'rcs_flow',
      coolant_flow_pct: 'rcs_flow',   // the same meter, as the board draws it (AS_DRAWN)
      /* TAVG MINUS ITS PROGRAM (relations plan 2026-10-14, item a) — the board's own deviation
       * instrument, so a threshold on it grades Tavg against Tref off what the operator reads
       * (Hard Rule 1), not off true_state. */
      tavg_tref_dev_c: 'tavg_tref_dev',
      /* THE COOLDOWN RATE READOUT on the RHR card (2026-12-11, the rampdown's last check): `instruments.tavg_rate`, degC/hr, the
       * channel `cooldown_rate_high` acts on. A param of its own, not `tavg_rate_c_per_hr`, which other legs grade on the engine's
       * 60 s truth and which this map entry would have moved to the slower readout. */
      tavg_rate_ind_c_per_hr: 'tavg_rate',
      mwe_output: 'mwe_output', fw_flow_normalized: 'fw_flow', governor_valve_pct: 'governor_valve',   /* #873: the GOVERNOR tile's channel */
      /* PRESSURIZER SPRAY FLOW (#729, added 2026-09-13). `pwr_cooldown` grades the spray on
       * DELIVERED flow, not on the AUTO lamp — the leg puts the spray in MANUAL at 50 %, so no
       * lamp is lit and `spray_auto` has nothing to say. It was grading `true_state`; the board
       * shows the operator `pzr_spray_flow` (pwr_instruments, 1.0 s lag, noise 0), so HR1 says
       * grade what they can see. The divergence is one second, which is why nothing caught it. */
      spray_flow_pct: 'pzr_spray_flow',
      /* the atmospheric dump valve (#629) — the heatup's Mode 3 confirmation asserts it is
       * SHUT, which is a claim about the heat sink the plant is riding on. Graded on the
       * board's own channel, per HR1: the player sees `adv_valve`, not `adv_valve_pct`. */
      adv_valve_pct: 'adv_valve',
      /* SUBCOOLING MARGIN (#670 Phase 1) — the tile the TMI-2 walkthrough is graded against,
       * and the one number that says whether the coolant is water or is about to be steam.
       * `subcooling_margin` is a DERIVED channel of the reused pwr instrument layer
       * (`pwr_instruments.js`: Tsat(primary_pressure) − tavg, both of them instrument
       * readings), which is exactly why grading on it is HR1-honest: the operator's margin is
       * built out of the two gauges they can see, and it diverges from `true_state.subcooling_c`
       * — which is Tsat(TRUE P) − TRUE T-hot — under precisely the conditions an incident
       * walkthrough is about. */
      subcooling_c: 'subcooling_margin',
      /* THE PORV TAILPIPE (#670 Phase 2) — the one honest tell in the TMI-2 sequence, and the
       * reading the incident walkthrough's step 4 is graded on. Instrument-first per HR1 and
       * that is the whole point of the step: the operator's tailpipe reading is a lagged,
       * noisy pipe-clamp thermocouple (`pwr2_instruments.js`, tau 5 s), and it is the ONLY
       * channel that disagrees with the PORV lamp — which the same walkthrough has failed
       * stuck-closed. Grading on `true_state.porv_open` instead would tick the step off a
       * truth the player cannot see. */
      porv_tailpipe_temp_c: 'porv_tailpipe_temp',
      /* THE SOURCE RANGE COUNT RATE (#749 item 1) — the channel the 1/M ladder's four count
       * rungs are graded on, and the one the NIS card prints. It graded `true_state` until
       * 2026-09-18 while the tile drew the instrument, so the board could read the step's own
       * target while the step refused: MEASURED on the player's route (release WITHDRAW the
       * instant the tile first prints the target), rung 6 at `hot_zero_power` seed 42 — released
       * at truth 1254 counts a second against an instrument reading 1366, and the old
       * `true_state > 1400` row did not close for another 173.2 s while the tile printed 1.4e3
       * or higher on 2,046 of the next 3,000 broadcasts. Graded here it closes in 46.4 s.
       * Instrument-first is HR1, and this is NOT the #670 "regrade on the drawn value" case:
       * `source_range` carries no DISPLAY_DAMP entry, so the transmitter reading and the drawn
       * reading are the same number — the board only formats it (`fmtExp`). */
      sr_counts_cps: 'source_range',
      /* THE INTERMEDIATE RANGE (#749 item 2) — the one tile that MOVES through the criticality
       * step's 21.8-minute wait, and the channel that step's own note tells the player to watch
       * ("From your last tap onward, watch INTER RANGE and STARTUP RATE rather than REACTOR
       * POWER"). Same shell instrument layer and same argument as `source_range` above:
       * `intermediate_range` carries no DISPLAY_DAMP entry, so the transmitter reading and the
       * drawn reading are the same number and the board only formats it (`fmtExp`). */
      ir_amps: 'intermediate_range',
    },
    rbmk: {
      power_pct: 'power_range', steam_pressure_mpa: 'steam_pressure', drum_level_pct: 'drum_level',
      channel_flow_pct: 'channel_flow', void_fraction_avg: 'void_fraction', fuel_temp_c: 'fuel_temp',
    },
    bwr: {
      power_pct: 'power_range', vessel_pressure_mpa: 'vessel_pressure', vessel_level_pct: 'vessel_level',
    },
  };

  // Follow-mode strict gating: the safety set is always allowed, and a step's
  // command is expanded to its family so every UI path to the same intent counts
  // (the hold-button rod controls issue rod_start/rod_stop around rod_nudge).
  var ALWAYS_ALLOWED = ['scram', 'manual_scram', 'acknowledge_alarm', 'acknowledge_all_alarms'];
  var ROD_FAMILY = ['rod_nudge', 'rod_start', 'rod_stop', 'rod_stop_all'];

  // Auto-advance debounce: the acceptance predicate must hold for this many
  // consecutive broadcast evaluations before the step completes, so a parameter
  // sweeping through its target band doesn't advance the procedure in passing.
  var ACC_STABLE_N = 5;
  var WATCH_GRACE_S = 30, WATCH_FIXED_SHOW_S = 20;   // WATCHDOG_SPEC §3/§4 — the default debounce, and how long the recovery line stays
  var STRAND_CLEAR_S = 30;   // #965 — a lit strand notice clears only after its condition has read false this long
  var BAND_RELEASE_S = 2;             // a met `~` row's longest noise tolerance, plant-s (see _gradeAccs)
  // Seconds of SIM time an observation step stands before it checks itself off. Long
  // enough to read a line and look at the board, short enough not to feel stuck.
  var OBSERVE_DWELL_S = 12;

  /* STEADINESS — `op: 'steady'` *(OWNER RULING, 2026-09-15: selected "add a steadiness
   * predicate" from three options put to him — raise the last 1/M step's count target to
   * 12,000, add a "counts steady" predicate, or leave it as prose — taking the one that needed
   * new plumbing over the one-number change. A SELECTION, not verbatim words; the rationale
   * relayed with it is that a steady count rate is what an operator actually looks for and an
   * absolute threshold is only a stand-in for it.)*
   *
   * `{ p, op:'steady', v: <fractional drift>, window: <trailing seconds> }` — "this indication
   * has stopped moving". The reading is sampled into a trailing ring; the mean of the window's
   * OLDER half is compared with the mean of its NEWER half, and the predicate holds when the
   * relative difference is at or under `v`. The window must be FULLY COVERED before it can hold
   * at all, and the ring is reset when the step changes, so the window doubles as the minimum
   * dwell: a step carrying one cannot complete inside `window` seconds of becoming active.
   *
   * WHY TWO HALF-MEANS AND NOT "unchanged since the last sample". Two reasons, both measured:
   *   · A per-sample difference is a function of the SAMPLE SPACING, which is the player's speed
   *     control — 0.1 s of plant per broadcast at 1x, 6 s at 60x. A trailing window in SIM time
   *     is the same claim at every acceleration. Measured on `pwr_startup` step 8 at its
   *     authored 3 % / 120 s: the accept lands 506 s after the rods stop with 1 s samples and
   *     within about a minute of that with 0.1 s and 10 s samples — the 1/M prediction across
   *     that whole spread is 208.8 to 208.6, against a true critical of 208.
   *   · Averaging each half divides any channel noise by root-n, which is what keeps one noise
   *     sample from deciding a latch — the #752 trap. The channel step 8 actually grades,
   *     `sr_counts_cps`, is the documented no-instrument-twin case and its measured detrended
   *     scatter is 0.0019 % of reading (max residual 0.0062 %) — its 3 % tolerance clears that
   *     by a factor of 480 — but the predicate is general and instrument channels are not.
   *
   * `v` IS RELATIVE, to the window mean, because the channel this was built for spans decades.
   * An author wanting an absolute band on a linear channel wants `~`, not this. A window mean of
   * (near) zero has no meaningful relative drift, so the comparison falls back to the absolute
   * difference there rather than dividing by nothing.
   *
   * IT RE-GRADES, it does not latch — same rule and same reason as `op: '~'` in `_gradeAccs`
   * below: "steady" is a HOLD claim, and a plant that starts climbing again has left it.
   *
   * SUPPORTED IN `acc` AND `accs` ONLY (both runtimes), because those are the two that own a
   * per-step state bag. `run_checklist_pwr2` §2w reddens on a `steady` authored anywhere else —
   * `saw`, `overtaken`, `precond`, a `when` gate — rather than letting it read false for ever. */
  var STEADY_WINDOW_S = 120;        // default trailing window when a step authors none
  /* ONCE MET, A `steady` ROW LETS GO ONLY AT 1.25 x ITS `v` (2026-09-24, run_walkthrough_routes).
   * The drift is a slow statistic of a noisy gauge, so it crosses `v` with the noise riding on
   * it: MEASURED on `pwr_startup` 12 (v 0.03, 300 s), the drift fell through 0.0306 -> 0.0293
   * with +/-0.0005 of jitter, the row met, went back off, met again, and Continue lit for 1-2 s
   * and went dark twice (routes `window_overshoot` at 135.4 plant-min, `plot_early` at 67.3).
   * After the first meet the largest drift seen was 0.0303 — 1.01 x `v`. 1.25 x is 8x that
   * margin, and a plant that starts climbing again is far past it (0.2 %/s over a 120 s window
   * is ~0.12, 4 x `v`). The TICK threshold is untouched, so the row still cannot tick on entry. */
  var STEADY_RELEASE_K = 1.25;

  /* HAS THE CONTROL STOPPED MOVING — `op: 'stopped'` *(OWNER RULING, 2026-09-17: selected
   * "Gate on rods stopped + startup rate" from three options put to him — gate on rod-stop plus
   * startup rate, remove the steady row and keep startup rate alone, or keep the steady row. A
   * SELECTION, not verbatim words.)*
   *
   * `{ p, op:'stopped', v: <seconds of no motion> }` — "this control has not moved for `v`
   * seconds". Exact, not inferred: the bag remembers the last reading and the sim time it
   * changed, and the predicate holds once `v` seconds of plant have passed with the reading
   * unchanged. Any change at all restarts the clock; there is deliberately no tolerance, because
   * a tolerance turns a slow ramp into a "stopped" control (each sample inside the band, the
   * clock never restarting) — the degenerate-latch shape.
   *
   * WHY IT EXISTS, AND WHY IT IS NOT `steady`. `steady` is a claim about an INDICATION settling
   * and is therefore a proxy for the operator's action; `stopped` is the action itself.
   * MEASURED on the four inverse-count-rate (1/M) settle rungs of `pwr_startup`, `hot_zero_power`,
   * one step withdrawn every 20 s (a "dribble" — a real way to work a rung, not an exploit):
   * the startup-rate row (`startup_rate_dpm ~0 ±0.02`) is satisfied with the bank STILL MOVING at
   * rung 5 and rung 6, and `sr_counts_cps steady 3 %/120 s` latches with the bank still moving at
   * rung 5. Both are proxies and one dribble defeats both. `stopped` cannot be satisfied while the
   * control is moving, because that is the thing it reads.
   *
   * `v` IS DERIVED FROM THE DRIBBLE CADENCE, not picked round. Measured, rungs 5 and 6, taps at
   * 2 / 5 / 10 / 20 / 30 / 45 / 60 / 75 s: the predicate latches while the bank is still moving
   * IF AND ONLY IF the tap cadence is at or above `v`. So `v` is exactly "the slowest tap
   * cadence this rung refuses", and it has no other free parameter.
   *
   * LEGAL ONLY ON A CONTROL-CLASS PARAM (`InstructorLayer.isControlParam`) — the rod banks, the
   * flat `control_state` lineup fields, the operator's trip blocks. Those are read off the
   * operator's own control state, exactly and without noise, so "unchanged" is a fact. On a
   * noisy instrument channel exact equality would essentially never hold and the predicate would
   * read FALSE FOR EVER, which is the hollow-check shape; an author who wants "this INDICATION
   * has settled" on such a channel wants `steady`. `run_checklist_pwr2` §2aa reddens on both
   * halves of that rule.
   *
   * IT RE-GRADES, it does not latch — same rule and same reason as `~` and `steady`: "the rods
   * have stopped" is a HOLD claim, and a player who pulls again has left it.
   *
   * SUPPORTED IN `acc` AND `accs` ONLY, for the same reason as `steady`: those are the two that
   * own a per-step state bag. The bag is cleared when the step changes, so `v` doubles as a
   * minimum dwell — a step carrying one cannot complete inside `v` seconds of becoming active. */
  var STOPPED_DEFAULT_S = 60;       // default quiet time when a step authors none

  /* The two ops that need per-step state, and the ONE dispatcher both runtimes and the replay
   * harness route through. Adding a third bagged op means adding it here and nowhere else. */
  var BAG_OPS = { steady: 1, stopped: 1, moves: 1 };
  InstructorLayer.isBagOp = function (op) { return !!BAG_OPS[op]; };
  InstructorLayer.ACC_STABLE_N = ACC_STABLE_N;
  /* SAVE FORMAT, `accs_relief` (2026-10-15): per entry 0 = latched on its own grading (or unmet), 1 = by
   * `implied_by`, 2 = by its row-level `overtaken`, 3 = ARMED but still blocked (not met); optional, absent on older
   * saves (restores 0), 4 = an `arises` relief's condition read FALSE on this step,
   * 5 = met on its own grading and still under the band's own release rule (`bandHeld`, #969): without it the first grading after a load un-ticked
   * the row, and startup 11b then owed its 2 plant-minutes again (MEASURED at +0.035 DPM: never re-ticked). An overtaken row restores ARMED, so a re-grade after the load keeps it standing down;
   * code 3 keeps a save/rewind inside the fallen-back-below-the-arm stretch from stranding the row. */
  function accsRelief(st) {
    return st ? st.map(function (a) { return a.overtaken ? 2 : a.implied ? 1 : a.otArmed ? 3 : a.otClear ? 4 : a.met && a.bandHeld ? 5 : 0; }) : null;
  }
  function reliefState(m, rel, i) {
    var r = (rel && rel[i]) | 0;
    return { streak: 0, met: !!m, obs: null, graded_by: null, implied: !!m && r === 1,
             overtaken: !!m && r === 2, otArmed: r === 3 || (!!m && r === 2), otClear: r === 4, otStreak: 0, bandHeld: !!m && r === 5 };
  }   /* the row-level `overtaken` debounce, read by test/procedures_harness.js */
  /* A SAVE MADE BEFORE A STEP WAS SPLIT (2026-12-23, raise power 4 into 4 and 5). `proc.split` = { steps: the old step count, at: the split step's
   * index, rows: how many of its rows stayed in the first half }. Later steps move up one. On the split step the saved ticks decide: first half
   * complete lands on the second half with its own ticks, anything else on the first half. New saves carry `steps`; an older checklist save is told by
   * its `done` list, an older follow save has neither and predates the split. Returns the saved record, or a migrated copy. */
  /* `proc.remap` = { old step count: [the new index of each old step] } (2026-12-24, raise power 10 -> 5): the saved step opens afresh, its rows graded again. */
  function splitSaved(cs, proc) {
    var sp = proc && proc.split, rm = cs && proc && proc.remap && proc.remap[cs.steps || (Array.isArray(cs.done) && cs.done.length)];
    if (rm) {
      var q = Object.assign({}, cs), to = rm[Math.min(cs.idx, rm.length - 1)];
      q.idx = to; q.steps = proc.steps.length; q.cmdSeen = false; q.sawSeen = false; q.acc_streak = 0;
      if (Array.isArray(cs.done)) q.done = proc.steps.map(function (_, i) { return i < to; });
      if (Array.isArray(cs.done_by)) q.done_by = proc.steps.map(function (_, i) { return i < to ? cs.done_by[rm.lastIndexOf(i)] || 'auto' : null; });
      ['accs_met', 'accs_relief', 'accs_open'].forEach(function (k) { q[k] = null; });
      return q;
    }
    if (!cs || !sp) return cs;
    if ((cs.steps || (Array.isArray(cs.done) && cs.done.length) || sp.steps) !== sp.steps) return cs;
    var o = Object.assign({}, cs), m = cs.accs_met;
    ['done', 'done_by'].forEach(function (k) { if (Array.isArray(cs[k])) { o[k] = cs[k].slice(); o[k].splice(sp.at + 1, 0, cs[k][sp.at]); } });
    o.steps = proc.steps.length;
    if (cs.idx > sp.at) o.idx = cs.idx + 1;
    else if (cs.idx === sp.at) {
      var first = !!m && m.slice(0, sp.rows).every(Boolean), lo = first ? sp.rows : 0, hi = first ? undefined : sp.rows;
      o.accs_met = m ? m.slice(lo, hi) : null;
      o.accs_relief = cs.accs_relief ? cs.accs_relief.slice(lo, hi) : null;
      o.accs_open = cs.accs_open ? cs.accs_open.slice(lo, hi) : null;
      o.cmdSeen = false; o.sawSeen = false; o.acc_streak = 0;   // the step's own command and streak belonged to the undivided step
      if (first) { o.idx = sp.at + 1; if (Array.isArray(o.done)) { o.done[sp.at] = true; o.done_by[sp.at] = 'auto'; } }
    }
    return o;
  }
  InstructorLayer.splitSaved = splitSaved;
  /* A SAVE MADE IN A STEP WHOSE CHECKS HAVE CHANGED SINCE: `accs_from` = { old number of checks: [for each check now, its old place, or null] } on the step. Without an entry a save with another number of checks starts the step's checks
   * afresh (2026-12-26). A save with the SAME number of checks keeps every tick at its place, whatever the check there is now: Hold Full Power 1 is the one released step where that moves them, and its three moved checks are judged as they read now (`now`) */
  function rowsSaved(cs, st) {
    var m = cs && cs.accs_met, n = st && st.accs && st.accs.length; if (!m || !n || m.length === n || cs.complete) return cs;
    var o = Object.assign({}, cs), map = st.accs_from && st.accs_from[m.length];
    ['accs_met', 'accs_relief', 'accs_open'].forEach(function (k) { o[k] = map && cs[k] ? map.map(function (q) { return q == null || cs[k][q] == null ? (k === 'accs_open' ? null : k === 'accs_met' ? false : 0) : cs[k][q]; }) : null; });
    return o;
  }
  InstructorLayer.rowsSaved = rowsSaved;
  /* A CONTROL LEFT ALONE FOR PLANT-HOURS (`stopped`, A Day on the Grid 5 and 8, #529): the count is saved. It was not, and a save made in the middle of the night began the 3½ plant-hours again when it was loaded. One entry a check, [value, since when, last look]; absent in an older save, and the count then begins afresh, as before */
  function accsStill(c) {
    var st = c.proc && c.proc.steps[c.idx], a = c.accsState; if (!a || !st || !st.accs) return null;
    var o = a.map(function (x, i) { var b = x.bag, e = st.accs[i]; return e && e.op === 'stopped' && b && b.last != null && b.since != null ? [b.last, b.since, b.t] : null; });
    return o.some(Boolean) ? o : null;
  }
  function stillBag(list, st, i) { var b = list && st && st.accs && list.length === st.accs.length && st.accs[i].op === 'stopped' ? list[i] : null; return b ? { s: [], last: b[0], since: b[1], t: b[2] } : null; }
  InstructorLayer.accsRelief = accsRelief; InstructorLayer.reliefState = reliefState;
  InstructorLayer.gradeBagged = function (bag, snapshot, pred) {
    if (pred && pred.op === 'stopped') return InstructorLayer.gradeStopped(bag, snapshot, pred);
    if (pred && pred.op === 'moves') return InstructorLayer.gradeMoves(bag, snapshot, pred);
    return InstructorLayer.gradeSteady(bag, snapshot, pred);
  };

  // #715 — a completion banner's `outcome` text is an AUTHORED plant-state claim
  // (e.g. "stable near 15 %, 15 MWe"); nothing checked it before showing it, so a
  // leg whose own step acceptances can be satisfied for free (a scram, say) drew
  // the claim over a dead board. Shown instead of the authored text whenever a
  // leg's `outcome_guard` fails to verify — see `_gradeOutcomeGuard`.
  var OUTCOME_UNVERIFIED_TEXT = "Steps checked off, but the board does not match this leg's " +
    'expected finish. Read the board, not this banner.';

  /* ================================================================ the 1/M table (RD.OneOverMCore)
   * ONE implementation of the inverse-count-rate plot's arithmetic, read by TWO callers: the
   * panel that draws it (ui/panels/one_over_m.js) and the grader that checks `pwr_startup` 9a
   * "Rods stopped 3 steps short of the 1/M prediction" against it (`below_1m` on an accs row,
   * `applyBelow1m` below). The owner's option, selected 2026-09-24: "Build a way for the sim to
   * read the 1/M prediction so '3 short' can be checked (new work); keep the cap."
   *
   * WHY ONE COPY. The row grades the number the panel PRINTS (Hard Rule 1: the prediction is the
   * instrument here, not true critical). A second fit, or a second rounding, is free to disagree
   * with the panel by a step — and one step is a third of the margin being graded.
   *
   * WHY IT LIVES IN THIS FILE and not a file of its own: every runner that grades a checklist
   * already loads this one, and ui/shell.html loads it before the panel. A new file would be one
   * more line in 30 loader lists, each free to be missed.
   *
   * THE TABLE IS SESSION SCRATCH, NOT PLANT STATE, and is deliberately NOT in save files — the
   * panel's own design (its header). The grader's copy therefore follows the panel's three
   * clearing rules exactly, so the two cannot drift: plant change, a NEW HISTORY (a save-file
   * load, a reset, a new initial condition — `newHistory` below), the clock going back on a
   * Rewind (`rewindTo` below), and the Clear button (`plot_1m_clear`).
   *
   * The fit window (3, the trailing points) is an OWNER RULING recorded beside FIT_WINDOW in
   * ui/panels/one_over_m.js, with the measurement that settled it. Do not re-open it here. */
  var OneOverMCore = (function () {
    var FIT_WINDOW = 3;
    function controlGroup(s) {
      var gs = (s && s.control_state && s.control_state.rod_groups) || [];
      for (var i = 0; i < gs.length; i++) if (gs[i].function === 'control') return gs[i];
      return null;
    }
    function supported(s) {
      var ins = (s && s.instruments) || {};
      return ins.source_range !== undefined && !!controlGroup(s);
    }
    /* The bank's full travel, read LIVE off the snapshot (#746). typeof FIRST: isFinite(null) is
     * true (#555). The literal fallbacks fire only with no snapshot and no plant module. */
    function fullScale(s) {
      var g = s ? controlGroup(s) : null, n = g && g.max_steps;
      if (typeof n === 'number' && isFinite(n) && n > 0) return n;
      var k = RD && RD.pwr2 && RD.pwr2.kinetics && RD.pwr2.kinetics.RODS;
      if (k && typeof k.max_steps === 'number' && k.max_steps > 0) return k.max_steps;
      var c = RD && RD.PWR_CONFIG && RD.PWR_CONFIG.rods;
      if (c && typeof c.max_steps === 'number' && c.max_steps > 0) return c.max_steps;
      return 627;
    }
    /* What a Plot-point press would capture off this snapshot, or why it is refused. The panel's
     * refusals, in the panel's order: {ok:false, why:'unsupported'|'sr_off'|'no_reading'|
     * 'pegged'|'no_group'} or {ok:true, x (fraction withdrawn), counts}. */
    function sample(s) {
      if (!s) return { ok: false, why: 'no_snapshot' };
      if (!supported(s)) return { ok: false, why: 'unsupported' };
      var ins = s.instruments || {};
      if (!ins.sr_energized) return { ok: false, why: 'sr_off' };
      var counts = ins.source_range;
      if (typeof counts !== 'number' || !isFinite(counts) || counts < 1) return { ok: false, why: 'no_reading' };
      if (counts > 9e5) return { ok: false, why: 'pegged' };
      var g = controlGroup(s);
      if (!g) return { ok: false, why: 'no_group' };
      return { ok: true, x: (g.position_pct || 0) / 100, counts: counts };
    }
    /* `gen` counts the clears a WALKTHROUGH made (a procedure authoring `clear_1m`, layman pass 8
     * S-1): the panel cannot see `loadChecklist`, so it watches this number in the snapshot and
     * clears its own copy when it moves. The panel's own Clear does not bump it (it cleared itself). */
    function newTable() { return { points: [], c0: null, t: null, plant: null, gen: 0 }; }
    function clear(tbl) { tbl.points = []; tbl.c0 = null; tbl.t = null; }
    /* First point is the baseline C0 (1/M = 1.0); later ones are C0/C, kept sorted by rod
     * position. `t` is the sim time of the capture, which the rewind rule compares against. */
    function add(tbl, x, counts, t) {
      var p;
      if (!tbl.points.length) { tbl.c0 = counts; p = { x: x, counts: counts, y: 1.0, t: t, base: true }; tbl.points.push(p); }
      else {
        p = { x: x, counts: counts, y: tbl.c0 / counts, t: t };
        tbl.points.push(p);
        tbl.points.sort(function (a, b) { return a.x - b.x; });
      }
      tbl.t = (tbl.t == null || !(t <= tbl.t)) ? t : tbl.t;   // the LATEST capture
      return p;
    }
    /* THE CLOCK WENT BACK TO `now` (Rewind, a restored save, a reset). Owner playtest 2026-09-28,
     * preview, the startup walkthrough: "1/m plot points are lost when rewinding steps". This
     * used to CLEAR the table whenever the clock went behind the LAST capture, so rewinding one
     * step past a plot press threw away the baseline and every earlier point — and the next press
     * took a fresh baseline at a withdrawn rod position, a different and wrong curve. The plant up
     * to `now` is exactly the plant those earlier points were read from, so they still stand; only
     * captures stamped AFTER `now` describe a history that no longer happened. Drop those; clear
     * the whole table (C0 with it) only when the BASELINE is among them. A capture AT `now` stays:
     * a walkthrough step's checkpoint is laid at the same sim time as the plot press that ticks
     * the step, so rewinding to the next step keeps that step's point.
     * Returns null (nothing to do), 'cleared', or the number of points dropped. */
    function rewindTo(tbl, now) {
      if (tbl.t == null || !(now < tbl.t - 1e-6)) return null;
      var kept = tbl.points.filter(function (p) { return !(p.t > now + 1e-6); });
      if (!kept.some(function (p) { return p.base; })) { clear(tbl); return 'cleared'; }
      var dropped = tbl.points.length - kept.length;
      tbl.points = kept;
      tbl.t = kept.reduce(function (m, p) { return Math.max(m, p.t); }, -Infinity);
      return dropped;
    }
    /* A DIFFERENT HISTORY, not the same one rewound (2026-09-28 review): a save FILE loaded, a
     * reset, a new initial condition — `metadata.timeline_epoch` moves on those and never on
     * Rewind. `rewindTo` alone cannot see it: a file saved LATER than every capture reads as
     * "the clock went forward" and kept a plot of a plant that is gone. Records the epoch; true
     * when it moved since the last look (never on the first look, which has nothing to clear). */
    function newHistory(tbl, meta) {
      var ep = meta ? meta.timeline_epoch : undefined;
      if (ep === undefined) return false;
      var moved = tbl.epoch !== undefined && tbl.epoch !== null && ep !== tbl.epoch;
      tbl.epoch = ep;
      return moved;
    }
    /* Least squares over the TRAILING window -> { a, b, x0 } for y = a + b·x. */
    function fit(points) {
      if (!points || points.length < 2) return null;
      /* Plot point pressed again at one rod position is one place on the line, not two: three presses at one position left the fit no line at all, and step 10 no prediction (2026-12-24) */
      points = points.filter(function (p, i) { return !points.slice(i + 1).some(function (q) { return Math.abs(q.x - p.x) < 1e-9; }); }); if (points.length < 2) return null;
      var pts = points.slice(Math.max(0, points.length - FIT_WINDOW));
      var n = pts.length, sx = 0, sy = 0, sxx = 0, sxy = 0;
      pts.forEach(function (p) { sx += p.x; sy += p.y; sxx += p.x * p.x; sxy += p.x * p.y; });
      var mx = sx / n, my = sy / n;
      var den = sxx - n * mx * mx;
      if (Math.abs(den) < 1e-9) return null;
      var b = (sxy - n * mx * my) / den;
      return { a: my - b * mx, b: b, x0: pts[0].x };
    }
    /* The zero crossing the panel prints, as a fraction withdrawn, or null ("insufficient
     * trend"): a falling line, crossing at or past the furthest-out point, inside 1.2. */
    function predict(points) {
      var f = fit(points);
      if (!f || !(f.b < -1e-6)) return null;
      var xc = -f.a / f.b;
      return (xc > points[points.length - 1].x - 1e-9 && xc <= 1.2) ? xc : null;
    }
    /* The printed step number: `Math.round(pred * fullScale)`, the panel's readout exactly. */
    function predictSteps(points, maxSteps) {
      var p = predict(points);
      return p == null ? null : Math.round(p * maxSteps);
    }
    return { FIT_WINDOW: FIT_WINDOW, controlGroup: controlGroup, supported: supported,
             fullScale: fullScale, sample: sample, newTable: newTable, clear: clear, add: add, rewindTo: rewindTo,
             newHistory: newHistory,
             fit: fit, predict: predict, predictSteps: predictSteps };
  })();
  RD.OneOverMCore = OneOverMCore;

  // ================================================================ constructor
  // Signature and connect() must match the placeholder — M5 constructs with null
  // and re-points `below` on every plant rebuild.
  function InstructorLayer(controlFailureLayer) {
    this.below = controlFailureLayer || null;
    this.register = 'learning';
    this._clear();
    /* The 1/M table the player plotted (RD.OneOverMCore). Outside `_clear` ON PURPOSE: a
     * loadState (Rewind, a file load) must not wipe it any more than it wipes the panel's — the
     * clock rule and the new-history rule (`_oneOverMTick`) do, exactly when the panel's do. */
    this.oneOverM = OneOverMCore.newTable();
  }

  InstructorLayer.prototype._clear = function () {
    this.mode = null;                 // null (free-play) | 'scenario' | 'follow'
    this.scenario = null;
    this.currentBeatId = null;
    this.branchWatch = null;          // decision beat whose branches are being watched
    this.firedBeats = new Set();
    this.scenarioStartTime = null;
    this.lastBeatFireTime = null;
    this.activeGates = [];
    this.pendingMessage = null;       // { learning, industry } of the last fired beat
    this._watchDrop = null;           // WATCHDOG_SPEC §5 — a new break asking the service to drop the clock (consumeWatchDrop)
    this.follow = null;               // Path 2 state machine (see loadProcedure)
    this.uiPolicy = null;
    this.highlight = null;
    this.levelComplete = null;
    this._actionsSinceBeat = [];      // forwarded operator commands since last beat fire
    this._beatBaseline = {};          // rod_travel: each group's steps when the beat fired (#811)
    this._trend = null;               // { rev, series } — the chart traces a beat asked for (#811)
    this._scope = null;               // { rev, names } — the board scope (dimming) a beat asked for (#811)
    this._watchFired = [];            // scenario-level `watch` entries already taken (#811)
    this._readHoldS = 0;              // WALL seconds of reading still owed to the last lines (`pace: 'reading'`, #811)
    this._readLastSim = null;         // sim time the hold was last counted down at
    this._lastActionTime = null;      // sim time of the last forwarded operator command (quiet inaction, #811)
    this._rodHold = null;             // group_id of an operator rod HOLD in progress (rod_start, no rod_stop yet)
    this._lastSimTime = 0;
    this._continueRequested = false;  // instructor_continue → `manual` trigger
    // Chat-mode state (scenarios with `chat: true` — dialogue log + interactions).
    this._chatTotal = 0;              // lines EVER logged (monotonic; the log is capped, this is not)
    this.chatLog = [];                // [{speaker, learning, industry, t}] capped at CHAT_LOG_CAP
    this._chatRev = 0;                // bumped on every append — the UI's cheap re-render key
    this._interact = {};              // interaction_id → { clicks, granted }
    this._checkpointRequested = false;
    this._rewindRequested = null;     // { steps, scope } — beat-driven world rewind
    this._speedRequested = null;      // beat-driven time acceleration (number)
    this._pauseRequested = false;     // a checklist step's fired event wants the clock stopped (#694)
    // Checklist mode (Path 3): a procedure run as a PASSIVE checklist against the
    // live plant — no reset, no gating; steps auto-check off the instruments.
    this.checklist = null;
    // Can the walkthrough's "Rewind step" actually land? DERIVED, not owned: M5 writes
    // it before every snapshot assemble because only M5 can see the rewind ring (#660
    // items 17-18). Never trust a stale value — it is rewritten every broadcast.
    this._rewindReady = false;
    this._rewindToIdx = -1;
    // The free-play debrief (#818): derived from the snapshots it watches, never saved.
    this._coach = null;               // the event being explained, or null
    this._coachPrev = null;           // what the board read on the previous broadcast
    this._coachSeq = this._coachSeq || 0;
  };

  // Re-point at the (possibly rebuilt) layer below. Deliberately does NOT clear
  // scenario progress: M5's loadState connects first and restores state after.
  InstructorLayer.prototype.connect = function (controlFailureLayer) {
    this.below = controlFailureLayer;
  };

  // ================================================================ lifecycle
  // Load a scenario (M6 §11). Issues NO commands — beats fire in step().
  InstructorLayer.prototype.load = function (scenario) {
    if (!scenario) return;
    this._clear();
    this.mode = 'scenario';
    this.scenario = scenario;
    var beats = scenario.beats || [];
    this.currentBeatId = beats.length ? beats[0].id : null;
    this.uiPolicy = scenario.ui_policy || null;
    this._checkpointRequested = true;   // checkpoint 0: the pristine start state
  };

  // Load a manual procedure for a Path 2 walkthrough (Gameplay §4.1). `meta`
  // carries { procedure_id, profile_key } so save/restore can re-resolve it.
  InstructorLayer.prototype.loadProcedure = function (proc, meta) {
    if (!proc) return;
    this._clear();
    this.mode = 'follow';
    this.follow = {
      proc: proc,
      procedure_id: (meta && meta.procedure_id) || proc.id,
      profile_key: (meta && meta.profile_key) || null,
      idx: 0,
      cmdSeen: false, sawSeen: false, accStreak: 0, accMetNow: false,
      accVoided: null, sawVoided: null,
      gradedBy: null, done: false,
    };
    this._checkpointRequested = true;
  };

  // Load a manual procedure as an AUTO-CHECKLIST (Path 3). Unlike follow mode it
  // does NOT reset the plant and does NOT gate commands: the operator plays on,
  // and each step checks itself off when its evidence appears — `acc` graded
  // instrument-first (same debounce as follow), `saw` latched, or the step's
  // command family observed descending. Steps with nothing gradable (pure
  // observations) wait for a manual tick (M5 `checklist_check`), which is also
  // the operator's override for any stuck step. Orthogonal to mode on purpose —
  // it lives in free play; loading a scenario/walkthrough clears it (_clear).
  InstructorLayer.prototype.loadChecklist = function (proc, meta) {
    if (!proc || !proc.steps || !proc.steps.length) return;
    this._strandLit = null; this._strandCarry = null;   // #965 round 2 — a new walkthrough owes no Rewind
    this._checkpointRequested = true;   // checkpoint 0 for the walkthrough's step rewind (#660 item 17)
    /* A NEW STARTUP STARTS A NEW 1/M PLOT (layman pass 8 S-1, 2026-09-26). The table only cleared on
     * plant change, clock back or Clear, so a SECOND `pwr_startup` in one session inherited the first
     * one's baseline and points: predictions 208 -> 203 -> 205 -> 226 against the day's own counts,
     * and 9a's "3 short" graded off them. A procedure whose step 4 is a baseline authors `clear_1m`. */
    if (proc.clear_1m && this.oneOverM) { OneOverMCore.clear(this.oneOverM); this.oneOverM.gen = (this.oneOverM.gen || 0) + 1; }
    this.checklist = {
      proc: proc,
      procedure_id: (meta && meta.procedure_id) || proc.id,
      profile_key: (meta && meta.profile_key) || null,
      idx: 0,
      done: proc.steps.map(function () { return false; }),
      doneBy: proc.steps.map(function () { return null; }),   // 'auto' | 'manual' | 'observed' | 'overtaken' (#641); 'caught_up' only in a save from before 2026-12-26
      cmdSeen: false, sawSeen: false, accStreak: 0, accMetNow: false,
      accVoided: null, sawVoided: null,
      gradedBy: null, complete: false,
      // Precondition verdicts (#395) — evaluated on the first step() tick, never
      // here: load has no snapshot. null = no `precond` authored or not yet graded.
      precond: null,
      precondMsg: false,   // an unmet-precondition instructor comment is standing
      precondSaid: false,  // #732 — it has been said ONCE for this run and will not be said again
                           //   (restored by loadState too: a REWIND is not a new run)
      catchUp: true,       // the first _stepChecklist tick asks once whether the plant is already past step 1 (`past`)
      openPast: false,     // ...and it is: step 1's unmet checks stand down, see _gradeAccs. Saved, because checkpoint 0 is laid after that tick
      /* THE REACTOR-TRIP NOTICE (#709) — see `_stepChecklist`. `scramExempt` is a property of
       * the CONTENT and so is recomputed from the proc here and on restore, never serialized;
       * `scramArmed` is per-RUN and does ride the save (a rewind is not a new run, same rule as
       * `precondSaid`). `scramSeen` is recomputed every tick and latches nothing. */
      cwResetC: meta && meta.cw_reset_c != null ? meta.cw_reset_c : null,   // #968 — the service moved the cooling water at the start; said until the player's first check-off
      cwFollows: !(meta && meta.cw_reset_mwe < CW_OUTPUT_MIN_MWE),   // false: there was no OUTPUT to follow the water
      scramExempt: InstructorLayer.legScriptsScram(proc),
      scramArmed: false,   // this run has seen the plant NOT tripped at least once
      scramSeen: false,    // the notice is standing RIGHT NOW (published as `trip_notice`)
      scramMsg: false,     // the standing instructor comment is OURS to take down
      tripCause: null,     // { id, si, turb, mg }: what tripped the reactor, held while it is tripped, saved as `trip_cause`
      strandRow: -1,       // #965 — the active step's row whose `strand` condition stands (-1 none), published as `strand_notice`
      strandMsg: false,    // #965 — the standing instructor comment is the strand notice's, OURS to take down
      rules: null,         // the Instructor's rules (`_rulesTick`): { state, refused, dropped, msg, fixed }, plain JSON, saved in `checklist.rules`
      watch: {},           // WATCHDOG_SPEC §7 — per-watch state { armed, since, broken, rec, fixed_at, seq }, saved in `checklist.watch`
      // Behind-the-scenes failures fired on the CURRENT step (#670): `fired` is the once-per-
      // entry keys, `injected` the failure ids the snapshot publishes. Both reset per step.
      fired: [], injected: [],
      paused: false,   // #694 — this step's own fire has requested (and landed) a sim pause
    };
  };

  /* #968: gauge noise on the 50 degF OUTPUT below. MEASURED at 77 degF, LOAD 100, 300 s: 98.9 to 101.2, under 99.5 on 5 % of
   * the ticks, so without it the card line flickers. */
  var CW_NOISE_MWE = 1;
  var CW_WORK_LOSS_PER_C = 0.003137;   // the engine's COND.work_loss_per_c, (949 - 885) / 949 / 21.5 (run_pwr2_vacuum_output compares them)
  InstructorLayer.CW_WORK_LOSS_PER_C = CW_WORK_LOSS_PER_C;
  var CW_OUTPUT_MIN_MWE = 5;    // below this the water moves OUTPUT by under half a megawatt: nothing to explain

  function cwF(c) { return Math.round(c * 9 / 5 + 32) + ' °F'; }
  InstructorLayer.cwResetText = function (c, follows) {
    if (c == null) return null;
    return { learning: 'Cooling water on the Turbine tab was set back to ' + cwF(c) + ' for this walkthrough.' + (follows ? ' Output takes about a minute to follow.' : ''),
             industry: 'Cooling water was reset to ' + cwF(c) + ' for this walkthrough.' + (follows ? ' Output follows in about a minute.' : '') };
  };

  /* WHAT OUTPUT WOULD READ ON 50 degF WATER (#968): the gauge over the condenser's work factor. While the water moves the
   * factor leads OUTPUT by the turbine's steam-path lag: MEASURED 0.63 MWe low at worst, 8 s after 85 -> 50 degF at
   * LOAD 100, and exact at the start. An air leak or lost circulating water is in the factor too and is not the
   * water's temperature: null with either one in, and nothing is said about the water. */
  function designOutput(snap) {
    var r = readParam(snap, 'mwe_output').value, cs = snap && snap.control_state, f = cs ? cs.work_frac : null;
    var other = ((snap && snap.active_failures) || []).some(function (a) {
      return a.id === 'condenser_air_leak' || a.id === 'loss_of_condenser_vacuum'; });
    return typeof f === 'number' && f > 0 && !other ? r / f : null;
  }

  /* THE PLAYER MOVED THE WATER DURING THE RUN (#968): the same card line, only while the water is what holds OUTPUT off
   * the step's row: the gauge fails the row and the same gauge on 50 degF water would meet it. LOAD at the wrong number
   * fails both, so nothing is said. Recomputed, never latched or saved. */
  InstructorLayer.prototype._cwOffText = function (c) {
    var snap = this._lastSnapshot, cs = snap && snap.control_state, st = c.proc.steps[c.idx];
    if (!cs || !st || typeof cs.cw_inlet_temp_c !== 'number' || typeof cs.cw_inlet_design_c !== 'number') return null;
    /* the water's own share, from its temperature alone (#969): the condenser's factor also holds an air leak's loss, for up to
     * 48 plant-minutes after the leak is cleared, and that loss is not the water's */
    var share = 1 - CW_WORK_LOSS_PER_C * (cs.cw_inlet_temp_c - cs.cw_inlet_design_c);
    var now = cwF(cs.cw_inlet_temp_c), want = cwF(cs.cw_inlet_design_c), warm = cs.cw_inlet_temp_c > cs.cw_inlet_design_c;
    if (now === want) return null;
    var rows = st.accs ? st.accs.filter(function (a, i) { return c.accsState && c.accsState[i] && !c.accsState[i].met; })
                       : (st.acc && !c.accMetNow ? [st.acc] : []);
    var self = this, held = rows.some(function (a) {
      if (a.p !== 'mwe_output' || !(a.op === '~' || a.op === '>=' || a.op === '>')) return false;
      var v = readParam(snap, a.p).value, d = v / share;
      if (!(v >= CW_OUTPUT_MIN_MWE) || self._predMet(v, a) || (warm ? v > a.v : v < a.v)) return false;
      return a.op === '~' ? Math.abs(d - a.v) <= (a.tol != null ? a.tol : 1) + CW_NOISE_MWE : d >= a.v - CW_NOISE_MWE;
    });
    if (!held) return null;
    var s = 'Cooling water on the Turbine tab is ' + now + ', so Output reads ' + (warm ? 'low' : 'high') + '. Set it to ' + want + '.';
    return { learning: s, industry: s };
  };

  InstructorLayer.prototype.stopChecklist = function () {
    // Take our own precondition comment down with the checklist (it names a
    // banner that no longer exists); anyone else's message is left alone.
    // #709 — the trip notice goes the same way: it names a panel that no longer exists.
    if (this.checklist && (this.checklist.precondMsg || this.checklist.scramMsg)) this.pendingMessage = null;
    this._clearScriptedFailures();
    this.checklist = null;
  };

  /* A `scripted_only` failure (pwr_control.js — the TMI-2 polisher, owner ruling 2026-10-10) has
   * no Failures-tab row, so nothing in free play could clear it: it goes when the walkthrough
   * does. Plant failures the walkthrough injected stay — the plant is the plant. */
  InstructorLayer.prototype._clearScriptedFailures = function () {
    var L = this.below;
    if (!L || !L.getActiveFailures || !L.config || !L.config.failures) return;
    L.getActiveFailures().forEach(function (f) {
      var d = L.config.failures[f.id];
      if (d && d.scripted_only) L.handleCommand({ action: 'clear_failure', failure_id: f.id });
    });
  };

  /* THE RESTORE BOUNDARY (quality pass on 89597600, 2026-10-10). A save, autosave or rewind
   * checkpoint taken while a walkthrough held a `scripted_only` failure carries it in the control
   * layer's own block, and that block restores whether or not a walkthrough comes back with it: an
   * instructor block with no checklist (a `scope:'world'` rewind after Stop, a save whose
   * procedure no longer resolves) handed free play a FAILED lamp with no row to clear it.
   * Called by SimulationService._restore after the instructor is settled. Same ownership rule as
   * Stop: no walkthrough running, no scripted failure. */
  InstructorLayer.prototype.releaseOrphanScriptedFailures = function () {
    if (!this.checklist) this._clearScriptedFailures();
  };

  // Manual tick — only the ACTIVE step can be checked (a checklist is sequential).
  // Allowed even on auto-gradable steps: the operator's judgment outranks a
  // debounce that hasn't landed yet.
  InstructorLayer.prototype.checklistCheck = function (index) {
    var c = this.checklist;
    if (!c || c.complete) return;
    if (index != null && index !== c.idx) return;
    if (this._rulePaused()) return;   // the Instructor has paused this step; "Dismiss" or the fix lets it go on
    /* Continue on a step the instruments already satisfied is a confirmation, not a hand
     * tick: the record keeps 'auto' (HR1 — graded off the instrument). 'manual' is only a
     * step ticked before its acceptance was met (harnesses; the board's Continue is dark). */
    this._checklistCheckOff(c.awaitingAck ? 'auto' : 'manual');
  };

  // Back to free-play. M5 calls this on stop_scenario/stop_follow and on every
  // plain plant reset so stale progress can't outlive its plant.
  /* The panel's two per-broadcast clearing rules (`OneOverM.tick`), mirrored so the grader's
   * table is the panel's table: a different plant, or the clock back past the last capture. */
  InstructorLayer.prototype._oneOverMTick = function (snapshot) {
    var tb = this.oneOverM, m = snapshot && snapshot.metadata;
    if (!tb || !m) return;
    if (m.plant_id !== tb.plant) { tb.plant = m.plant_id; tb.epoch = m.timeline_epoch; OneOverMCore.clear(tb); return; }
    if (OneOverMCore.newHistory(tb, m)) { OneOverMCore.clear(tb); return; }
    OneOverMCore.rewindTo(tb, m.sim_time);
  };
  /* The prediction the panel prints right now, in steps, or null when it prints none. */
  InstructorLayer.prototype._oneOverMPredSteps = function (snapshot) {
    var tb = this.oneOverM;
    if (!tb || !tb.points.length) return null;
    return OneOverMCore.predictSteps(tb.points, OneOverMCore.fullScale(snapshot || this._lastSnapshot));
  };
  /* `below_1m: N` on a `stopped` accs row (`pwr_startup` 9a): the row additionally needs the
   * graded reading (the control bank's step counter) at or below the printed prediction minus
   * N. Further short is fine — the prediction reads HIGH, so short is the safe side; past it is
   * not a check-off. NO PREDICTION (fewer than two points, a flat or rising line, the table
   * cleared by a rewind) grades the row on its own op alone and flags `no_1m`, so the card can
   * say so: the player cannot be held to a number the panel is not printing, and a row that
   * waited for one would strand a player who never plotted. ONE implementation for the live
   * runtimes and the replay harness; mutates and returns `g`. */
  InstructorLayer.applyBelow1m = function (g, predSteps, en) {
    if (!g || !en || en.below_1m == null) return g;
    g.pred_1m = (typeof predSteps === 'number' && isFinite(predSteps)) ? predSteps : null;
    g.no_1m = g.pred_1m == null;
    if (!g.no_1m && !(typeof g.value === 'number' && g.value <= g.pred_1m - en.below_1m)) g.met = false;
    return g;
  };
  /* `reach_1m: N` (2026-09-26-develop-k, `pwr_startup` 9a; OWNER, release blocker that day: "i think
   * it should check right away when i hit 3.9 steps away from the critical prediction"). The
   * OPPOSITE claim to `below_1m`: "CONTROL ROD POSITION has come within N steps of the printed
   * prediction" — a you-got-here milestone, so WITH a prediction it REPLACES the row's own op (the
   * rods need not be still; the row ticks on the broadcast the counter gets there, moving or not)
   * and holds at or past the prediction too (a pull past the mark is 9b's reading to correct, not a
   * strand). NO PREDICTION keeps the row's own op (`stopped` 60 s on 9a) and flags `no_1m`, the
   * same no-soft-lock fallback and the same card line as `below_1m`. The value is the rounded step
   * counter and the prediction is `Math.round`ed, so N = 3.9 ticks at prediction minus 3. */
  InstructorLayer.applyReach1m = function (g, predSteps, en) {
    if (!g || !en || en.reach_1m == null) return g;
    g.pred_1m = (typeof predSteps === 'number' && isFinite(predSteps)) ? predSteps : null;
    g.no_1m = g.pred_1m == null;
    if (!g.no_1m) g.met = typeof g.value === 'number' && g.value >= g.pred_1m - en.reach_1m;
    return g;
  };
  /* `still_s: S` on any accs row (2026-09-26-develop-k, `pwr_startup` 9b): the row additionally
   * needs the CONTROL BANK unmoved for S plant-seconds (`gradeStopped` on `control_bank_steps`,
   * motion flag included). It folds into the row's OWN grading what a hidden ordered `stopped` row
   * used to carry in front of it — that row locked the drawn row behind it (muted, dark) until the
   * rods had been still S seconds, and every tap re-locked it (owner, same day: "the step doesnt
   * unlock until 5 minuts pass and then lockes again when i hit withdaraw"). Folded in, the rods-still
   * wait only DELAYS THE TICK; the row is live the moment its predecessor latches. ONE
   * implementation for the live runtimes and the replay harness; `bag` is the caller's, per step. */
  InstructorLayer.applyStill = function (g, bag, snapshot, en) {
    if (!g || !en || !(en.still_s > 0)) return g;
    var sg = InstructorLayer.gradeStopped(bag, snapshot, { p: 'control_bank_steps', op: 'stopped', v: en.still_s });
    g.still = sg.still;
    if (!sg.met) g.met = false;
    return g;
  };

  /* `hold_s: S` on any accs row (2026-12-14-develop-l, `pwr_raise_power` 4-9, owner realism ruling row 5:
   * "the walkthrough gives you a target number to hold, and you move the rods to hold it"): the row's OWN
   * reading must have met the row CONTINUOUSLY for S plant-seconds before it can tick. A reading that
   * crosses into the band and straight out again never ticks, which is the rate guard: one lucky
   * broadcast cannot pass. A broadcast gap longer than S / 4 (a WARP jump) restarts the count, so a span
   * the grader never saw cannot certify the hold; so does the clock going back (a Rewind). ONE
   * implementation for the live runtimes and the replay harness; `bag` is the caller's, per step.
   * READOUT NOISE IS NOT LEAVING THE BAND (2026-12-19-develop-b): once the count runs, an out-of-band
   * spell of HOLD_GRACE_S plant-seconds or less (first out-of-band reading to the latest) is forgiven and
   * the count keeps running, because the plant under the noise never left; it restarts only when the
   * reading has stayed out past the grace. In readings: 5 forgiven and the 6th restarts at 5x (0.5 plant-s
   * apart), at one a plant-second 3 forgiven, the 4th restarts; at 60x (6 plant-s apart)
   * 1 forgiven, the 2nd restarts. A real departure lasts tens of plant-seconds (Tavg's lag), so 2 s never
   * forgives one. Before this ONE reading restarted it: ΔREF's readout
   * noise is white, sigma 0.298 degF per 0.5 plant-s sample at 5x, so a plant sitting at +1.0 degF (where
   * the card says to start tapping) against the 1.55 degF edge restarted a 120 s hold on every try (0 of
   * 56 windows served, reviewer MEASURED). Entry is unchanged: the count starts on an in-band reading, and
   * the FIRST tick needs an in-band reading too; a served hold rides out a forgiven spell without
   * un-ticking (a non-latching row would otherwise flicker on each noisy sample). */
  var HOLD_GRACE_S = 2;
  InstructorLayer.HOLD_GRACE_S = HOLD_GRACE_S;
  InstructorLayer.applyHold = function (g, bag, snapshot, en) {
    if (!g || !en || !(en.hold_s > 0)) return g;
    var t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
    if (t == null || !isFinite(t)) { g.met = false; return g; }
    var gapMax = Math.max(1, en.hold_s / 4), inb = !!g.met;
    if (bag.last == null || t < bag.last || t - bag.last > gapMax) {          /* first look, a Rewind or a WARP gap */
      bag.since = inb ? t : null; bag.out = null; bag.ok = false;
    } else if (inb) {
      if (bag.since == null) bag.since = t;
      bag.out = null;
    } else if (bag.since != null) {
      if (bag.out == null) bag.out = t;
      if (t - bag.out > HOLD_GRACE_S) { bag.since = null; bag.out = null; bag.ok = false; }   /* stayed out: it left the band */
    }
    bag.last = t;
    g.held = bag.since == null ? 0 : t - bag.since;
    g.counting = bag.since != null;
    g.met = g.counting && g.held >= en.hold_s && (inb || !!bag.ok);
    bag.ok = g.met;
    return g;
  };

  /* HOW FAR A TIMED ROW HAS GOT (#818, persona review: "must stay, not just touch" with nothing on the
   * card to say the sim was counting). Four row kinds need plant time, not just a reading, before they
   * can tick: `stopped` and `still_s` (the rods unmoved for N s), `steady` (a full trailing window
   * whose drift is in band) and `mean_s` (a full trailing window whose MEAN meets the row). This reads
   * the progress off the SAME bag the grader just updated — never a second sampler (#605) — and
   * reports `{ k, el, need, restarts }` in plant-seconds, plus `mean` once a `mean_s` window is full.
   * `restarts` counts the times `el` fell back (the rods moved, or the clock went back), so the card
   * can say the count started again instead of silently jumping down. Display only: no grading
   * decision reads it. */
  InstructorLayer.holdProgress = function (ax, en, g, snapshot) {
    var t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
    var p = null, s;
    if ((en.op === 'stopped' || en.still_s > 0) && g && typeof g.still === 'number') {
      p = { k: 'still', el: g.still, need: en.op === 'stopped' ? ((en.v > 0) ? en.v : STOPPED_DEFAULT_S) : en.still_s };
    } else if (en.op === 'steady' && ax.bag && (s = ax.bag.s) && s.length && t != null) {
      var W = (en.window > 0) ? en.window : STEADY_WINDOW_S;
      p = { k: 'steady', el: Math.min(W, t - s[0].t), need: W };
    } else if (en.op === 'moves' && ax.bag && (s = ax.bag.s) && s.length && t != null) {
      p = { k: 'moves', el: Math.min(en.window, t - s[0].t), need: en.window };
    } else if (en.hold_s > 0 && g && typeof g.held === 'number') {
      p = { k: 'hold', el: g.held, need: en.hold_s, counting: g.counting !== false };
    } else if (en.mean_s > 0 && ax.bag && (s = ax.bag.s) && s.length && t != null) {
      p = { k: 'mean', el: Math.min(en.mean_s, t - s[0].t), need: en.mean_s };
      if (p.el >= en.mean_s && g && typeof g.value === 'number') p.mean = g.value;
    }
    if (!p) return null;
    var prev = ax.prog;
    p.restarts = (prev && prev.restarts) || 0;
    if (prev && prev.k === p.k && p.el < prev.el - 0.5) p.restarts++;
    return p;
  };

  InstructorLayer.prototype.unload = function () {
    var reg = this.register;
    if (this.checklist) this._clearScriptedFailures();
    this._clear();
    this.register = reg;
  };

  // ================================================================ step (M6 §11)
  // Called by M5 each broadcast with the freshly assembled snapshot. Returns
  // undefined (the placeholder contract). Beats/steps fire here, never in load().
  // `graded`: gradeWalkthrough() already ran the checklist half at this very instant (#912).
  InstructorLayer.prototype.step = function (snapshot, simTime, graded) {
    this._lastSimTime = simTime;
    this._lastSnapshot = snapshot;    // #715 — outcome_guard re-grades off this, not a latch
    if (!graded) this._oneOverMTick(snapshot);
    if (this.mode === 'scenario') this._stepScenario(snapshot, simTime);
    else if (this.mode === 'follow') this._stepFollow(snapshot, simTime);
    if (this.checklist && !graded) this._stepChecklist(snapshot);
    this._moreTick();
    this._didTick();
    this._winTick();
    this._waitTick(snapshot);
    this._coachStep(snapshot, simTime);
    if (!this._heldPass) this._continueRequested = false;    // a Continue click satisfies at most one pass
    this._heldPass = false;                                   // ...that ran the flow (reading hold, #811)
  };

  InstructorLayer.prototype._stepScenario = function (snapshot, simTime) {
    if (this.scenarioStartTime === null) this.scenarioStartTime = simTime;

    /* SCENARIO-LEVEL WATCHES (#811, OWNER RULING 2026-09-28: "part of the instruction in the
     * background might include triggers for undoing like if the player does something incorrectly
     * or something unexpected happens"). `scenario.watch: [{ id, trigger, goto, until }]` is armed
     * from the first pass until the beat named `until` fires; the first to trigger jumps to its
     * `goto` exactly as a branch does, once. This is how content reacts to the unexpected (an early
     * trip) without every beat carrying the same branch. */
    /* NEVER ONCE THE FLOW HAS ENDED (QA3 2026-09-28): a watch with no `until`, or one whose `until`
     * the route skipped, would otherwise re-open a finished scenario under its finish card. */
    var ws = (this.scenario && this.scenario.watch && !this.levelComplete && this.currentBeatId != null)
      ? this.scenario.watch : [];
    for (var wi = 0; wi < ws.length; wi++) {
      var w = ws[wi];
      if (this._watchFired.indexOf(w.id) !== -1) continue;
      if (w.until && this.firedBeats.has(w.until)) continue;
      if (this.firedBeats.has(w.goto)) continue;      // a fired beat never fires again: the jump would stall the flow
      if (this._evalTrigger(w.trigger, snapshot, simTime)) {
        this._watchFired.push(w.id);
        this._readHoldS = 0;          // the unexpected is news: its beat is not held behind reading time
        this._fireBranch(w, simTime);
        break;
      }
    }

    /* READING TIME (#811, OWNER 2026-09-28: "the cadence is a little fast. It's hard to keep up
     * with reading it and looking at the board."). A scenario with `pace: 'reading'` owes each
     * line it says READING_S(line) of WALL time — the UI reveals the lines on the same clock
     * (chatDwellS) — and no branch or beat fires until the last beat's lines have all had theirs.
     * Wall, not sim: at 5x a sim-time delay runs away from the reader five times over. Wall is
     * sim / time_acceleration, so it stops with the clock and it is the same in the browser and
     * the Node harnesses. The scenario `watch` above is NOT held, and a watch that fires cancels the
     * hold: an unexpected trip is news, and the UI still reveals the owed lines on its own clock. */
    if (this.scenario && this.scenario.pace === 'reading') {
      var acc = (snapshot && snapshot.metadata && snapshot.metadata.time_acceleration) || 1;
      if (this._readLastSim != null && simTime > this._readLastSim && acc > 0)
        this._readHoldS = Math.max(0, this._readHoldS - (simTime - this._readLastSim) / acc);
      this._readLastSim = simTime;
      // A Continue click during the hold is KEPT for the pass that runs the flow, not dropped.
      if (this._readHoldS > 0) { this._heldPass = true; this._updateGates(snapshot, simTime); return; }
    }

    // Watching a decision beat's branches: first branch trigger to fire wins (§6).
    // A fired branch jumps to its goto beat, which is then evaluated in the SAME
    // pass below — the decision flows straight into its consequence beat.
    // `inaction` branches are deferred to a second pass regardless of authored
    // order: an inaction trigger is only elapsed time, so it must never beat a
    // sibling operator_action that matched in the same pass ("no relevant
    // action within the window" — the relevant actions are the siblings).
    if (this.branchWatch) {
      var brs = this.branchWatch.branches || [];
      var fired = false;
      for (var i = 0; i < brs.length; i++) {
        if (brs[i].trigger && brs[i].trigger.type === 'inaction') continue;
        if (this._evalTrigger(brs[i].trigger, snapshot, simTime)) {
          this._fireBranch(brs[i], simTime);
          fired = true;
          break;
        }
      }
      if (!fired && this.branchWatch) {
        for (var j = 0; j < brs.length; j++) {
          if (!(brs[j].trigger && brs[j].trigger.type === 'inaction')) continue;
          if (this._evalTrigger(brs[j].trigger, snapshot, simTime)) {
            this._fireBranch(brs[j], simTime);
            break;
          }
        }
      }
    }
    if (!this.branchWatch) {
      // Linear flow. `advance: "auto"` lets the next beat fire in the same pass;
      // the loop is bounded by the fired-beats guard plus a hard cap.
      for (var hop = 0; hop < 8; hop++) {
        var beat = this._currentBeat();
        if (!beat || this.firedBeats.has(beat.id)) break;
        if (!this._evalTrigger(beat.trigger, snapshot, simTime)) break;
        this._fireBeat(beat, simTime);
        if (beat.branches || beat.advance !== 'auto') break;
      }
    }
    this._updateGates(snapshot, simTime);
  };

  InstructorLayer.prototype._currentBeat = function () {
    if (!this.scenario || this.currentBeatId == null) return null;
    var beats = this.scenario.beats || [];
    for (var i = 0; i < beats.length; i++) if (beats[i].id === this.currentBeatId) return beats[i];
    return null;
  };

  InstructorLayer.prototype._fireBeat = function (beat, simTime) {
    if (beat.commentary) this.pendingMessage = beat.commentary;
    // Chat-mode dialogue: a beat may carry a multi-line, multi-speaker exchange.
    // Lines land in the persistent chat log (the UI renders a scrolling
    // transcript); commentary remains the single-slot fallback for non-chat
    // scenarios and for gate feedback.
    if (beat.dialogue && beat.dialogue.length) this._appendChat(beat.dialogue, simTime, beat.story_min != null ? beat.story_min : null, !!beat.time_skip);
    if (beat.dialogue && this.scenario && this.scenario.pace === 'reading') {
      for (var rl = 0; rl < beat.dialogue.length; rl++) if (beat.dialogue[rl]) this._readHoldS += InstructorLayer.readingSeconds(beat.dialogue[rl]);
    }

    // Scenario actions descend as commands through M4, which places failures
    // correctly (HR7) and applies command interception.
    var i, f;
    var inj = beat.inject_failures || [];
    for (i = 0; i < inj.length; i++) {
      f = inj[i];
      this.below.handleCommand(typeof f === 'string'
        ? { action: 'inject_failure', failure_id: f }
        : (f.params ? { action: 'inject_failure', failure_id: f.failure_id, severity: f.severity, params: f.params }
           : { action: 'inject_failure', failure_id: f.failure_id, severity: f.severity }));
    }
    var clr = beat.clear_failures || [];
    for (i = 0; i < clr.length; i++) this.below.handleCommand({ action: 'clear_failure', failure_id: clr[i] });
    var cmds = beat.commands || [];
    for (i = 0; i < cmds.length; i++) this.below.handleCommand(cmds[i]);

    if (beat.gate && ((beat.gate.block_actions && beat.gate.block_actions.length) ||
                      (beat.gate.allow_actions && beat.gate.allow_actions.length))) {
      this.activeGates.push({
        block_actions: (beat.gate.block_actions || []).slice(),
        allow_actions: (beat.gate.allow_actions || []).slice(),
        until: beat.gate.until || null,
        message: beat.gate.message || null,
      });
    }

    if (beat.highlight) this.highlight = beat.highlight;
    if (beat.level_complete) {
      this.levelComplete = {
        title: beat.level_complete.title || (this.scenario && this.scenario.title) || '',
        outcome: beat.level_complete['outcome_' + this.register]
          || beat.level_complete.outcome || '',
        outcome_learning: beat.level_complete.outcome_learning || beat.level_complete.outcome || '',
        outcome_industry: beat.level_complete.outcome_industry || beat.level_complete.outcome || '',
        actions: beat.level_complete.actions || ['continue', 'retry'],
      };
    }

    this.firedBeats.add(beat.id);
    /* A BEAT CAN SET THE TREND CHART (#811, owner 2026-09-28): `trend: [series ids]` puts those
     * traces on the chart when the beat fires. `rev` counts the requests so the UI applies each
     * once; the UI keeps the player's own selection and restores it when the content ends. The
     * beat's text must say what it put there — the chart changing unannounced is the defect. */
    if (beat.trend && beat.trend.length) {
      this._trend = { rev: (this._trend ? this._trend.rev : 0) + 1, series: beat.trend.slice() };
    }
    /* A BEAT CAN SCOPE THE BOARD (#811, OWNER RULING 2026-09-28: "we use dimming to isolate the
     * part of the board we are focusing on"): `scope: ['primary', 'rods', 'Tavg']` names board
     * REGIONS (or single focus names) and the UI dims everything else. STICKY like `highlight`: it
     * stands until a later beat carries `scope`; `scope: null` is the whole board. Nothing else
     * changes it — not an alarm, not a trip (OWNER RULING 2026-09-28: "we should give the
     * instructor exclusive control"); a beat that should react to one says so, usually via a
     * scenario-level `watch`. The brief OUTLINE is a chat line's `point`, not a beat's. */
    if (Object.prototype.hasOwnProperty.call(beat, 'scope')) {
      var sc = beat.scope, rev = this._scopeRev = (this._scopeRev || 0) + 1;
      this._scope = (sc == null || (Array.isArray(sc) && !sc.length)) ? null
        : { rev: rev, names: [].concat(sc) };
    }
    this.lastBeatFireTime = simTime;
    this._actionsSinceBeat = [];
    this._beatBaseline = {};
    /* rod_travel's baseline is the bank AT THE FIRE, not at the first pass that evaluates it: under
     * `pace: 'reading'` that pass is the whole reading hold later (15.8 s on o4_rods), and a player
     * who acted on the ask's first line lost that travel — measured (#811 QA, 2026-10-09): 16 steps
     * held in at +2..+15 s, power 89.3 %, never graded; +46 s "I'll drive the rods in 40 steps",
     * 56 in, 79.9 %. The snapshot is this pass's (step() sets it), i.e. before the beat's commands. */
    var bss = this._lastSnapshot && this._lastSnapshot.control_state && this._lastSnapshot.control_state.rod_groups;
    for (var bi = 0; bss && bi < bss.length; bi++) {
      if (bss[bi] && bss[bi].id != null && typeof bss[bi].steps === 'number') this._beatBaseline[bss[bi].id] = bss[bi].steps;
    }

    // A rewind beat asks M5 to roll the WORLD back while the Instructor keeps its
    // progress (the "watch that again" device). It does not also checkpoint —
    // that would put the rewind target one slot off for the author.
    if (beat.rewind) this._rewindRequested = { steps: beat.rewind.steps || 1, scope: 'world' };
    else this._checkpointRequested = true;

    // Beat-driven time acceleration: fast-forward a slow phase, and — the key
    // device — DROP OUT of fast-forward when a set point fires (author the next
    // beat's trigger on the condition and give it `speed: 1`). Applied by M5
    // after any rewind, so it wins over the checkpoint's stored speed.
    if (beat.speed != null) this._speedRequested = beat.speed;

    if (beat.branches) { this.branchWatch = beat; return; }
    this._advanceFrom(beat);
  };

  /* A line's reading time in WALL seconds (#811 pacing): 0.3 s a word plus 2.5 s to look at the
   * board — a 20-word line gets 8.5 s. Learning register, like the UI's reveal. Shared with the UI
   * (app.js chatDwellS) so the reveal and the flow keep the same clock. */
  InstructorLayer.readingSeconds = function (line) {
    var w = String((line && (line.learning || line.industry)) || '').trim().split(/\s+/).length;
    return w * 0.3 + 2.5;
  };

  InstructorLayer.prototype._advanceFrom = function (beat) {
    // `advance: "end"` terminates the scenario flow at this beat — needed by
    // branch endpoints, since beats are one flat ordered list and a finished
    // branch must not fall through into the other branch's beats.
    if (beat.advance === 'end') { this.currentBeatId = null; return; }
    var beats = this.scenario.beats || [];
    for (var i = 0; i < beats.length; i++) {
      if (beats[i].id === beat.id) {
        this.currentBeatId = (i + 1 < beats.length) ? beats[i + 1].id : null;
        return;
      }
    }
    this.currentBeatId = null;
  };

  /* An operator rod HOLD in progress (#811): a rod_start forwarded with no rod_stop yet. Self-heals
   * when the bank is no longer moving (driven to its end, blocked, a start with no release) so a
   * lost release can never park a `quiet` inaction exit for ever. */
  InstructorLayer.prototype._holdActive = function (snapshot) {
    if (!this._rodHold) return false;
    var rgs = snapshot && snapshot.control_state && snapshot.control_state.rod_groups;
    for (var i = 0; rgs && i < rgs.length; i++) {
      if (rgs[i].id === this._rodHold && rgs[i].moving === false && !rgs[i].held) { this._rodHold = null; return false; }
    }
    return true;
  };

  InstructorLayer.prototype._fireBranch = function (branch, simTime) {
    this.branchWatch = null;
    this.currentBeatId = branch.goto;
    this.lastBeatFireTime = simTime;      // delay triggers on the target measure from the decision
    this._actionsSinceBeat = [];
    this._beatBaseline = {};
  };

  // ------------------------------------------------------------ chat (TMI-2 M5)
  // Dialogue lines and player interactions for chat-mode scenarios. All content
  // is scenario DATA (speakers, two-register text, interaction tables) — this
  // engine only appends, counts, and surfaces (M6 §16 authoring boundary).
  var CHAT_LOG_CAP = 300;

  // storyMin — optional in-fiction timeline anchor (minutes since the story's
  // opening). The sim compresses the real accident's hours into minutes; the
  // authored story clock keeps the HISTORICAL durations visible (the "it took
  // 80 minutes" numbers are part of the lesson — Spec §2.2 guardrail).
  // timeSkip — set only by beats that deliberately compress a stretch (the
  // authored `time_skip: true`): the UI draws its elapsed-time divider ONLY on
  // these, so an ordinary continuous conversation never shows a time jump.
  InstructorLayer.prototype._appendChat = function (lines, simTime, storyMin, timeSkip) {
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (!l) continue;
      var entry = {
        speaker: l.speaker || 'sup',
        learning: l.learning || l.industry || '',
        industry: l.industry || l.learning || '',
        t: simTime != null ? simTime : this._lastSimTime,
        story: (i === 0 && storyMin != null) ? storyMin : null,
        skip: (i === 0 && timeSkip) ? true : null,
      };
      // A line may POINT at board components (#811): the UI outlines them briefly when the line
      // appears, and again when the player clicks it. Presentation only; absent on most lines.
      if (l.point) entry.point = [].concat(l.point);
      this.chatLog.push(entry);
      this._chatTotal++;
    }
    while (this.chatLog.length > CHAT_LOG_CAP) this.chatLog.shift();
    this._chatRev++;
  };

  // instructor_interact — a click on a scenario object (e.g. the TMI-2
  // maintenance tag). The player never types: the interaction table supplies
  // the outgoing request bubble and the scripted response(s). First activation
  // may carry commands/clear_failures (a granted request acts on the plant);
  // repeats cycle authored variants. Recorded for operator_action triggers.
  InstructorLayer.prototype._handleInteract = function (command) {
    if (this.mode !== 'scenario' || !this.scenario) return null;
    var table = this.scenario.interactions || {};
    var def = table[command.interaction_id];
    if (!def) return null;
    var st = this._interact[command.interaction_id] ||
      (this._interact[command.interaction_id] = { clicks: 0, granted: false });
    st.clicks++;
    var t = this._lastSimTime;
    var i;
    if (st.clicks === 1) {
      if (def.request) this._appendChat([{ speaker: 'player', learning: def.request.learning, industry: def.request.industry }], t);
      if (def.responses) this._appendChat(def.responses, t);
      var clr = def.clear_failures || [];
      for (i = 0; i < clr.length; i++) this.below.handleCommand({ action: 'clear_failure', failure_id: clr[i] });
      var cmds = def.commands || [];
      for (i = 0; i < cmds.length; i++) this.below.handleCommand(cmds[i]);
      if (clr.length || cmds.length || def.grants) st.granted = true;
    } else if (def.repeat && def.repeat.length) {
      var rq = def.request_repeat || def.request;
      if (rq) this._appendChat([{ speaker: 'player', learning: rq.learning, industry: rq.industry }], t);
      this._appendChat([def.repeat[(st.clicks - 2) % def.repeat.length]], t);
    }
    // Visible to operator_action triggers: { command:'instructor_interact',
    // params:{ interaction_id: ... } } matches this record.
    this._actionsSinceBeat.push({ action: 'instructor_interact', interaction_id: command.interaction_id });
    return null;
  };

  // ---------------------------------------------------------------- gates (§11)
  InstructorLayer.prototype._updateGates = function (snapshot, simTime) {
    for (var i = this.activeGates.length - 1; i >= 0; i--) {
      var g = this.activeGates[i];
      if (g.until && this._evalTrigger(g.until, snapshot, simTime)) this.activeGates.splice(i, 1);
    }
  };

  // ============================================================= trigger eval (§5)
  InstructorLayer.prototype._evalTrigger = function (trigger, snapshot, simTime) {
    if (!trigger) return false;
    var v, i;
    switch (trigger.type) {
      case 'time':      // seconds since scenario start
        return this.scenarioStartTime !== null && (simTime - this.scenarioStartTime) >= trigger.value;
      case 'delay': {   // seconds since the previous beat fired (or scenario start)
        var base = this.lastBeatFireTime !== null ? this.lastBeatFireTime : this.scenarioStartTime;
        return base !== null && (simTime - base) >= trigger.value;
      }
      case 'instrument':      // HR1: the reading the operator sees
        v = snapshot.instruments ? snapshot.instruments[trigger.instrument] : undefined;
        return this._compare(v, trigger.direction, trigger.value);
      case 'true_state':      // deliberate author hook for truth the operator can't see
        v = snapshot.true_state ? snapshot.true_state[trigger.field] : undefined;
        return this._compare(v, trigger.direction, trigger.value);
      /* A CONTROL'S OWN STATE — the lit AUTO/MANUAL light, a selector position (#811). Board-
       * visible, so not an HR1 leak: the operator reads it off the button they pressed. Added for
       * the opener's "put spray back in AUTO", which a player may have done BEFORE being asked —
       * an operator_action trigger only sees commands after the beat fired, and strands them. */
      case 'control_state':
        v = snapshot.control_state ? snapshot.control_state[trigger.field] : undefined;
        return this._compare(v, trigger.direction, trigger.value);
      /* A ROD GROUP'S TRAVEL SINCE THE BEAT FIRED (#811 follow-up): `direction` 'out' | 'in',
       * `steps` how far. RELATIVE, because "the player drove the rods the wrong way" is a fact
       * about where the bank was AT THE ASK, and that position depends on the route taken to it.
       * The baseline is the first reading after the beat fired (one broadcast late at most), and
       * rides in saveState so a restore mid-ask does not re-zero it. Board-visible (the bank's
       * step counter), so not an HR1 leak. */
      case 'rod_travel': {
        var rgs = snapshot.control_state && snapshot.control_state.rod_groups, grp = null;
        for (i = 0; rgs && i < rgs.length; i++) if (rgs[i].id === trigger.group_id) grp = rgs[i];
        if (!grp || typeof grp.steps !== 'number') return false;
        if (this._beatBaseline[trigger.group_id] == null) this._beatBaseline[trigger.group_id] = grp.steps;
        var moved = grp.steps - this._beatBaseline[trigger.group_id];
        return (trigger.direction === 'in' ? -moved : moved) >= trigger.steps;
      }
      case 'operator_action': // a matching command descended since the last beat fired
        for (i = 0; i < this._actionsSinceBeat.length; i++) {
          if (this._commandMatches(this._actionsSinceBeat[i], trigger)) return true;
        }
        return false;
      case 'inaction': {      // window elapsed with no sibling action having fired first
        var arm = this.lastBeatFireTime !== null ? this.lastBeatFireTime : this.scenarioStartTime;
        /* QUIET (#811 layman pass, 2026-09-28): `quiet: true` means "the player has not touched a
         * control for `window` seconds" — the clock restarts on every forwarded operator command
         * and does not run at all while a rod HOLD is in progress. Measured before it existed: a
         * player who began holding INSERT at 85-115 s into the rods ask got "I'll drive the rods
         * in 40 steps for you" and the clock to 5x at exactly +120.0 s, under their finger. */
        /* NO_HOLD (#811, OWNER RULING 2026-10-09 "do 1,2" — help after ~30 s regardless of
         * fiddling): `no_hold: true` keeps the hold guard WITHOUT the restart-on-every-command, so
         * the window is plain time since the ask but still never ends under a held rod button. */
        if ((trigger.quiet || trigger.no_hold) && this._holdActive(snapshot)) return false;
        if (trigger.quiet) {
          if (this._lastActionTime !== null && (arm === null || this._lastActionTime > arm)) arm = this._lastActionTime;
        }
        return arm !== null && (simTime - arm) >= trigger.window;
      }
      case 'no_hold':         // no operator rod HOLD in progress (#811): grade a hold on its RELEASE
        return !this._holdActive(snapshot);
      case 'alarm':
        if (!snapshot.alarms) return false;
        for (i = 0; i < snapshot.alarms.length; i++) {
          var a = snapshot.alarms[i];
          if (a.id !== trigger.alarm_id) continue;
          return trigger.state ? a.state === trigger.state : a.state !== 'clear';
        }
        return false;
      case 'scram':
        return !!((snapshot.rps_state && snapshot.rps_state.scrammed) ||
                  (snapshot.true_state && snapshot.true_state.scrammed));
      case 'manual':          // the user clicked Continue (consumed per pass); `button` names which (#811)
        return trigger.button ? this._continueRequested === trigger.button : this._continueRequested === true;
      case 'all':
        for (i = 0; i < trigger.triggers.length; i++) {
          if (!this._evalTrigger(trigger.triggers[i], snapshot, simTime)) return false;
        }
        return true;
      case 'any':
        for (i = 0; i < trigger.triggers.length; i++) {
          if (this._evalTrigger(trigger.triggers[i], snapshot, simTime)) return true;
        }
        return false;
      default:
        return false;
    }
  };

  // Direction vocabulary (§5): below/above for numerics, is_true/is_false/is_open
  // for booleans and position/status readings.
  InstructorLayer.prototype._compare = function (v, direction, value) {
    if (v === undefined || v === null) return false;
    switch (direction) {
      case 'below':    return v < value;
      case 'above':    return v > value;
      case 'is_true':  return v === true || v === 1;
      case 'is_false': return v === false || v === 0;
      case 'is_open':  return v === true || v === 'open' || v === 1;
      default:         return false;
    }
  };

  InstructorLayer.prototype._commandMatches = function (cmd, trigger) {
    if (cmd.action !== trigger.command) return false;
    var p = trigger.params;
    if (p) for (var k in p) if (Object.prototype.hasOwnProperty.call(p, k) && cmd[k] !== p[k]) return false;
    return true;
  };

  // ============================================================ follow mode (Path 2)
  // Runs the CURRENT manual procedure step against the live snapshot: latches
  // `saw` (must be true at least once during the step), grades `acc` instrument-
  // first, and auto-advances when the step's obligations are met. Observation
  // steps (no cmd, no acc, no saw) wait for a manual Next — same as the manual.
  InstructorLayer.prototype._stepFollow = function (snapshot, simTime) {
    if (this.scenarioStartTime === null) this.scenarioStartTime = simTime;
    var f = this.follow;
    if (!f || f.done) return;
    var st = f.proc.steps[f.idx];
    if (!st) { this._completeFollow(); return; }

    if (st.saw && !f.sawSeen && this._grade(snapshot, st.saw).met) f.sawSeen = true;

    var fHasAccs = !!(st.accs && st.accs.length);
    if (fHasAccs) {                            // multi-check-off (#244 item 8)
      f.gradedBy = null;
      f.accMetNow = this._gradeAccs(f, st, snapshot);
    } else if (st.acc) {
      var g = this._gradeOne(f, snapshot, st.acc, 'acc');
      f.gradedBy = g.graded_by;
      f.accStreak = g.met ? f.accStreak + 1 : 0;
      f.accMetNow = f.accStreak >= ACC_STABLE_N;
    } else {
      f.gradedBy = null;
      f.accMetNow = false;
    }

    var hasObligation = !!(st.cmd || st.acc || fHasAccs || st.saw);
    if (!hasObligation) return;   // observation step — manual Next only
    if (st.cmd && !f.cmdSeen) return;
    if (st.saw && !f.sawSeen) return;
    if ((st.acc || fHasAccs) && !f.accMetNow) return;
    this._advanceFollow(+1, true);
  };

  InstructorLayer.prototype._advanceFollow = function (dir, autoAdvanced) {
    var f = this.follow;
    if (!f) return;
    var next = f.idx + dir;
    if (next < 0) next = 0;
    if (next >= f.proc.steps.length) { this._completeFollow(); return; }
    f.idx = next;
    f.cmdSeen = false; f.sawSeen = false; f.accStreak = 0; f.accMetNow = false; f.gradedBy = null;
    f.accsState = null;           // per-entry multi-check-off latches (#244 item 8)
    f.outOfTurn = null;           // #759 — as above, per step
    f.predBags = null;          // #755/#761 — a bagged predicate's window is per step, like the latches
    this.pendingMessage = null;   // a new step retires the previous step's feedback
    if (autoAdvanced) this._checkpointRequested = true;   // rewind lands on step boundaries
  };

  InstructorLayer.prototype._completeFollow = function () {
    var f = this.follow;
    f.done = true;
    f.idx = f.proc.steps.length - 1;
    // #715 — an authored `outcome` string is an unmeasured claim in player-facing
    // copy until something checks it. `outcome_guard` (optional, per-leg) is that
    // check; unverified, the banner says so instead of repeating the claim.
    var text = this._gradeOutcomeGuard(f.proc) ? (f.proc.outcome || 'Procedure complete.')
                                                : OUTCOME_UNVERIFIED_TEXT;
    this.levelComplete = {
      title: f.proc.title,
      outcome: text,
      outcome_learning: text,
      outcome_industry: text,
      actions: ['continue', 'retry'],
    };
  };

  // ============================================================ checklist (Path 3)
  // Passive sequential grading of the active (first unchecked) step. A step
  // auto-checks on: acc met (debounced, plus saw latched if authored) — the
  // outcome is the verification, the keystroke path doesn't matter; or, with no
  // acc, its saw latching; or, with neither, its command family being observed.
  // Pure observation steps only check by hand (checklistCheck).
  /* ==================================================================================
   * DOES THIS LEG SCRIPT A REACTOR TRIP OF ITS OWN? (#709)
   *
   * A trip can land on ANY leg, so the notice below is deliberately not special-cased to the
   * ascension — but on a leg where the trip IS the authored point, a banner reading "this
   * walkthrough cannot continue" printed on the step that just told the player to scram is
   * worse than silence. So the exemption is DERIVED FROM THE AUTHORED CONTENT rather than kept
   * as a list of leg ids here, which is the shape that certifies a map instead of a plant: a
   * leg is exempt when one of its steps sends a scram command, or grades the `scrammed` param.
   *
   * MEASURED on the shipped pwr2 pool (2026-09-19), and the two mechanisms are different, which
   * is why both clauses are needed:
   *   · `pwr_shutdown` step 2 — `cmd {action:'scram'}`, the planned trip.
   *   · (retired 2026-12-12) `pwr_tmi2_incident` step 7 — `acc {p:'scrammed', op:'>', v:0}`. It sent NO scram
   *     command; the trip arrives out of the loss-of-feedwater transient its earlier steps
   *     inject, and the step's acceptance is what says the leg expects it.
   * The other five legs (`pwr_heatup`, `pwr_startup`, `pwr_raise_power`, `pwr_lower_power`,
   * `pwr_cooldown`) carry neither and are covered by the notice. `run_checklist_pwr2` §2ai
   * re-discovers this set by DRIVING each leg rather than by reading this scan.
   *
   * Static and pool-agnostic on purpose — the retired `pwr` pool and the other plants' pools go
   * through the same runtime and get the same treatment with no per-pool list to maintain. */
  var SCRAM_CMD_RE = /scram/i;
  function stepCmdAction(c) { return !c ? null : (typeof c === 'string' ? c : c.action) || null; }
  /* A PREDICATE THAT ASSERTS THE TRIP, not one that merely names `scrammed` (layman pass 5,
   * 2026-09-25). Cooldown 16d grades `scrammed < 1` -- "the SCRAM button is reset" -- and the old
   * name-only test read that as the leg scripting its own scram: the cooldown lost its trip notice
   * (a real trip in it would have drawn no banner) and the route gate stopped seeing a trip on it
   * (`pwr_cooldown:pressure_sp_ramped` stranded instead of ending on its named trip). */
  function assertsTrip(pr) { return !!pr && pr.p === 'scrammed' && pr.op !== '<' && pr.op !== '<='; }
  InstructorLayer.legScriptsScram = function (proc) {
    var steps = (proc && proc.steps) || [];
    for (var i = 0; i < steps.length; i++) {
      var st = steps[i] || {};
      if (SCRAM_CMD_RE.test(stepCmdAction(st.cmd) || '')) return true;
      if (assertsTrip(st.acc)) return true;
      if (assertsTrip(st.saw)) return true;
      if (assertsTrip(st.overtaken)) return true;
      var accs = st.accs || [];
      for (var j = 0; j < accs.length; j++) {
        var en = accs[j] || {};
        if (SCRAM_CMD_RE.test(stepCmdAction(en.cmd) || '')) return true;
        if (assertsTrip(en)) return true;
      }
    }
    return false;
  };

  /* THE WORDS THE NOTICE SPEAKS, in both registers (#709). Kept beside the mechanism rather
   * than in the pool: it is not authored content, it belongs to no leg, and every leg that is
   * not exempt gets the same sentence. The panel banner in `ui/app.js` is the shorter twin —
   * this is the instructor's comment, which is the teaching channel and says WHY. No units, so
   * the no-SI-in-walkthroughs ruling (2026-09-06) has nothing to bite on. */
  var SCRAM_NOTICE_LEAD = {
    learning: 'The reactor has tripped, and this walkthrough was written for a reactor that keeps running. It cannot carry on from here: the step you are on is waiting for a reading the plant will not give again. Nothing is broken and nothing is blocked — ',
    industry: 'REACTOR TRIP — this procedure is not valid post-trip. The active step\'s acceptance cannot be satisfied in the present plant condition. ',
  };
  /* THE TWO NOTICES NAME THE STEP REWIND LANDS ON (layman pass 2026-12-19, S-4: "back to before the trip" landed
   * at the start of step 4, 62.9 plant-min earlier, and surprised the player). `toStep` is the snapshot's
   * `rewind_to_step`, read off the checkpoint the button restores. Absent (step 1, a loaded save's empty ring)
   * the button is disabled, so the notice offers only the way out. */
  /* `presses`: how many presses of Rewind step reach it, 1 when absent. More than one when the nearest checkpoints were laid with the
   * reactor already tripped (Heatup: SCRAM in step 1, reset in step 2, SCRAM in step 3; step 2 began tripped): "before the trip" is only
   * said of a point that was (`tripRewind`). */
  /* `resumed`: that point is where a saved game was loaded, inside the step (SimulationService._checklistRewindSlot) */
  function scramNoticeMsg(toStep, presses, resumed) {
    var n = presses > 1 ? presses : 1;
    var L = SCRAM_NOTICE_LEAD;
    return toStep > 0
      ? { learning: L.learning + 'press Rewind step ' + (n > 1 ? strandTimes(n) + ' ' : '') + 'to go back to ' + (resumed ? 'where this saved game was loaded, in step ' : 'the start of step ') + toStep + ', before the trip, or ← All walkthroughs to leave this one.',
          industry: L.industry + 'Rewind ' + (n > 1 ? n + ' checkpoints ' : '') + 'to ' + (resumed ? 'the save load point in step ' : 'the start of step ') + toStep + ' (pre-trip checkpoint), or exit the procedure.' }
      : { learning: L.learning + 'press ← All walkthroughs to leave this one and start it again from the beginning.',
          industry: L.industry + 'No pre-trip checkpoint is available; exit the procedure.' };
  }
  InstructorLayer.scramNoticeMsg = scramNoticeMsg;
  /* Where Rewind step reaches a reactor that is not tripped: { step (1-based), presses }, or null */
  InstructorLayer.prototype._tripRewind = function () {
    var ring = this._rewindRing || [], hot = this._rewindTripped || [];
    for (var k = 0; k < ring.length; k++) if (!hot[k]) return { step: ring[k] + 1, presses: k + 1, resumed: !!(this._rewindResumed || [])[k] };
    return null;
  };
  InstructorLayer.prototype._tripNoticeMsg = function () { var to = this._tripRewind(); return to ? scramNoticeMsg(to.step, to.presses, to.resumed) : scramNoticeMsg(0); };
  /* WHAT TRIPPED THE REACTOR, for the card's trip notice: [learning, industry], keyed by the protection system's own first
   * cause (`rps_state.last_trip_reason`; for a safety injection, `rps_state.si_cause`). Branch lane/coach has a second list of these
   * learning words, CAUSE in its instructor_rules.js (not in this tree): when it merges, make the two one. `{sp}` is the trip's own
   * setpoint, read from the protection table in the snapshot (`rps_state.trip_setpoints`). An id with no words here, or a
   * number the snapshot does not carry, gives null, and the notice then names no cause.
   * run_checklist 9c walks the protection table and fails on a cause without words. */
  var TRIP_WHY = {
    'manual scram': ['you pressed SCRAM', 'manual trip'],
    manual: ['you pressed SCRAM', 'manual trip'],
    hi_pzr_press: ['Primary pressure rose to {sp} psi', 'high pressurizer pressure'],
    /* "was", not "fell": the trip also comes at once when its block is released on a cold plant (MEASURED, Heatup: 362 psi, never higher) */
    lo_pzr_press: ['Primary pressure was below its low limit of {sp} psi', 'low pressurizer pressure'],
    sr_high_flux: ['Source range rose too high while the SR HIGH FLUX trip was not blocked', 'source range high flux'],
    ir_high_flux: ['Intermediate range rose too high while the IR HIGH FLUX trip was not blocked', 'intermediate range high flux'],
    hi_flux_lo: ['Reactor power rose past {sp} % while the PR HIGH (LOW SETPT) trip was not blocked', 'power range high flux, low setpoint'],
    hi_flux_hi: ['Reactor power rose too high', 'power range high flux, high setpoint'],
    lo_flow: ['Coolant flow fell too low, so too little water was cooling the reactor', 'low reactor coolant loop flow'],
    hi_pzr_level: ['Pressurizer level rose to {sp} %', 'high pressurizer level'],
    sg_lolo_level: ['the steam generator level fell to {sp} %', 'steam generator low-low level'],
    ot_delta_t: ['the water in the reactor was too hot for its pressure', 'overtemperature delta-T'],
    op_delta_t: ['the reactor made more heat than it is allowed to', 'overpower delta-T'],
    safety_injection: ['the emergency pumps (ECCS) started, and that always trips the reactor', 'safety injection'],
    si_lo_pzr_press: ['Primary pressure was so low that the emergency pumps (ECCS) started', 'safety injection on low pressurizer pressure'],
    si_lo_steam_press: ['Steam pressure was so low that the emergency pumps (ECCS) started', 'safety injection on low steam pressure'],
    si_hi_ctmt_press: ['the pressure in the containment rose so high that the emergency pumps (ECCS) started', 'safety injection on high containment pressure'],
    turbine_trip: ['the turbine tripped, and that always trips the reactor', 'turbine trip'],   // saves made before #933 only
    /* a turbine trip does not trip the reactor here (#933); the steam has nowhere to go and the pressure does it. MEASURED at
     * full power: turbine, vacuum or feed lost, reactor trip on hi_pzr_press 7 to 8 s later; overfed steam generator, 10 s */
    turbine_first: ['Primary pressure rose to {sp} psi after the turbine tripped', 'turbine trip, then high pressurizer pressure'],
    /* ROD MG TRIP drops the rods and is no reactor trip signal; the pressure follows the lost power. MEASURED: low-pressure trip 26 s
     * later at full power, 33 s at half power, 205 s at Raise Power's start; the gauge read 1734 to 1753 psi, limit 1775 */
    rod_mg_first: ['Primary pressure fell below {sp} psi after ROD MG TRIP dropped the rods', 'rod drive MG sets tripped, then low pressurizer pressure']
  };
  InstructorLayer.tripWhy = function (rps, turbineFirst, rodMgFirst) {
    var id = rps && rps.last_trip_reason, own = Object.prototype.hasOwnProperty;
    if (id === 'safety_injection' && own.call(TRIP_WHY, rps.si_cause)) id = rps.si_cause;
    var row = ((rps && rps.trip_setpoints) || []).filter(function (r) { return r.id === id; })[0];
    if (id === 'hi_pzr_press' && turbineFirst) id = 'turbine_first';
    if (id === 'lo_pzr_press' && rodMgFirst) id = 'rod_mg_first';
    if (!own.call(TRIP_WHY, id)) return null;
    var say = TRIP_WHY[id][0];
    if (say.indexOf('{sp}') >= 0) {
      if (!row || typeof row.setpoint !== 'number') return null;
      say = say.replace('{sp}', Math.round(row.instrument === 'primary_pressure' ? row.setpoint * 145.0377 : row.setpoint));   // MPa to psi; the others are published in percent
    }
    return { learning: say, industry: TRIP_WHY[id][1] };
  };
  InstructorLayer.isScramNotice = function (t) { return String(t).indexOf(SCRAM_NOTICE_LEAD.learning) === 0 || String(t).indexOf(SCRAM_NOTICE_LEAD.industry) === 0; };

  /* WHICH ALARMS ARE THE EXPECTED ONES (2026-12-26). A step's `alarms` names an alarm; a trip or a fault can raise the same one. So the RAISE is judged, once, when it comes:
   * expected if it stood when the walkthrough started, or came in a step that lists it as coming (no `held`, no `if_on`). It stays that raise until it clears; no later step
   * and no Continue makes a raise expected that was not. `by_scram` and `while` can end it early, for good. `alarmSt` is saved, so Rewind and a load keep it.
   * `off`: the reactor tripped, or safety injection came, and the step does not list it. From then on no alarm is expected: what follows is the accident, not the walkthrough.
   * Rewind goes back to a state without it, and a new start makes a new `alarmSt`. */
  InstructorLayer.prototype._trackAlarms = function (s) {
    var c = this.checklist, T = (s.metadata && s.metadata.sim_time) || 0, M = c.alarmSt || (c.alarmSt = { t0: T, on: {} }), A = M.on, first = T - M.t0 <= 5, on = {},   // 5 s: a plant just set up raises what stands on it within a second or two
         st = c.proc.steps[c.idx], L = {};
    ((st && st.alarms) || []).forEach(function (e) { L[e.id] = e; });
    (s.alarms || []).forEach(function (a) { if (a.state && a.state !== 'clear' && a.priority !== 'status') on[a.id] = 1; });
    /* THE GAUGE'S NOISE IS NOT A NEW RAISE (2026-12-28). Pressure climbing past 1800 psi crosses it back and forth: the alarm went out for 0.5 to 2.5 s, came back for 2 to 6, and read not expected
     * (MEASURED, Heatup step 13 after a cooldown, 4 of 6 chained rides, 2 of them without #976). So a raise that comes back within 8 s of going out keeps its word,
     * and only as long as noise lasts: still on 8 s after it came back (`back`), it is a new raise. Without that a tube rupture at the moment the alarm cleared read Expected down to 1030 psi. */
    var G = M.gone || (M.gone = {}); Object.keys(G).forEach(function (id) { if (!(T - G[id] >= 0 && T - G[id] <= 8)) delete G[id]; });
    Object.keys(A).forEach(function (id) { if (!on[id]) { if (A[id].ok) G[id] = T; else delete G[id]; delete A[id]; } });
    var rp = s.rps_state || {}, scram = !!rp.scrammed && /^manual/.test(rp.last_trip_reason || '');
    var was = M.was, si = !!(s.control_state && s.control_state.si_actuated), own = scram && !!L.reactor_trip && !L.reactor_trip.held && !L.reactor_trip.if_on; M.was = { trip: !!rp.scrammed, si: si };
    if (was && !first && ((rp.scrammed && !was.trip && !own) || (si && !was.si))) M.off = true;
    Object.keys(on).forEach(function (id) {
      var e = L[id], own1 = first || !!(e && !e.held && !e.if_on), a = A[id] || (A[id] = own1 || !(id in G) ? { ok: own1 } : { ok: true, back: T });
      if (M.off || (a.back != null && T - a.back > 8)) a.ok = false; if (!a.ok) return;
      if (id === 'reactor_trip' && !scram) a.ok = false;   // whatever the step: a trip the player did not press is never expected
      if (!e) return;
      if (e.by_scram && !scram) a.ok = false;
      if (e.while) { var v = readParam(s, e.while.p).value, o = e.while.of ? readParam(s, e.while.of).value : 0; if (isFinite(v) && isFinite(o) && !(e.while.op === '<' ? v - o < e.while.v : v - o > e.while.v)) a.ok = false; }
    });
  };
  /* for the board: the ids of this step's list that are on, by verdict */
  InstructorLayer.prototype._alarmIds = function (ok) {
    var c = this.checklist, st = !c.complete && c.proc.steps[c.idx], A = (c.alarmSt || {}).on || {};
    return ((st && st.alarms) || []).filter(function (e) { return A[e.id] && !!A[e.id].ok === ok; }).map(function (e) { return e.id; });
  };
  InstructorLayer.prototype._stepChecklist = function (snapshot) {
    if (snapshot && !this.checklist.complete) this._trackAlarms(snapshot);
    this._gradeChecklist(snapshot);
    if (this._rulePaused()) this.checklist.awaitingAck = false;   // the Instructor has paused the step: Continue stays dark
    if (this._sdOn(snapshot)) this.checklist.awaitingAck = false;   // the shutdown rods are not all the way out, and the card says so
    if (this._tripNotice()) this.checklist.awaitingAck = false;   // one truth: the notice says the walkthrough cannot carry on, so Continue does not invite on (Steam Generator Level 4: every check ticked before the trip)
  };
  /* THE SHUTDOWN RODS ARE GOING IN OR ARE NOT ALL THE WAY OUT, and a line of this step says so (`sd`, RD.CKL_SD). Until they are back out Continue is dark and the last check does not count: the card needs an open check to stand on.
   * The check itself keeps its tick (`accsState`), so nothing has to be done twice */
  InstructorLayer.prototype._sdOn = function (snapshot) {
    var c = this.checklist, st = c && !c.complete && c.proc && c.proc.steps[c.idx], sn = snapshot || this._lastSnapshot, self = this;
    return !!(st && st.do && sn && !this._tripNotice() && st.do.some(function (d) { return d.sd && d.when.every(function (q) { return self._grade(sn, q).met; }); }));
  };
  /* ...AND NO READING OF THE PLANT TICKS A CHECK WHILE THEY MOVE, NOR IN THE 2 PLANT-MINUTES AFTER. MEASURED (critic, 2026-12-28), Startup Part 2 step 12: rods on their way out push Startup rate to +0.31, which ticked "+0.15 or more"; the true rate was
   * +0.02 to +0.03, the card said to leave the rods alone, and power had not come after 600 plant-minutes. On arrival +0.31, two minutes later +0.05. What the player sets (Load, boron, AUTO, a block) ticks as ever */
  var SD_SETTLE_S = 120, SD_READS = /^(startup_rate_dpm|power_pct|ir_amps|sr_counts_cps|tavg_.*|sg_level_pct|pzr_level_.*|pressure_mpa|steam_pressure_mpa|mwe_output|subcooling_c)$/;
  InstructorLayer.prototype._sdHold = function (snapshot) {
    var c = this.checklist, t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : 0;
    if (this._sdOn(snapshot)) c.sdT = t;
    return typeof c.sdT === 'number' && t >= c.sdT && t - c.sdT < SD_SETTLE_S;
  };
  InstructorLayer.prototype._accsShown = function () {
    var a = this.checklist.accsState; if (!a || !a.length || !this._sdOn() || a.some(function (x) { return !x.met; })) return a;
    return a.map(function (x, i) { return i === a.length - 1 ? Object.assign({}, x, { met: false }) : x; });
  };
  /* `trip_ok` on a walkthrough: it does not need a reactor that can run, so a trip ends nothing. true: anywhere (Cooldown, MEASURED 2026-12-24: SCRAM in step 1, all 14 steps finished);
   * a number: up to that step (Heatup 2, before the shutdown rods are out; its step 2 asks for the reset itself) */
  function tripOk(c) { var k = c.proc && c.proc.trip_ok; return k === true || c.idx < +k; }
  InstructorLayer.prototype._tripNotice = function () { var c = this.checklist; return !!(c && c.scramSeen) && !tripOk(c) && !(this._legRules(c) && c.rules && c.rules.msg && c.rules.msg.owns_trip); };
  InstructorLayer.prototype._gradeChecklist = function (snapshot) {
    var simTime = (snapshot && snapshot.metadata && snapshot.metadata.sim_time) || 0;
    var c = this.checklist;
    // #715 — re-graded every tick the banner is shown, not once at the step-off:
    // the board can be read at any time while the walkthrough sits complete, and
    // the claim it draws should track the live plant, same as `precond` below.
    /* WAS THE FUEL DAMAGED ON THIS RUN -- what a `route_alt` recap's `damaged` reads. Followed until the leg is
     * complete, then frozen: a plant damaged afterwards does not rewrite the recap of a run that saved it. */
    if (!c.complete || c.damaged == null) c.damaged = !!(snapshot && snapshot.true_state && snapshot.true_state.fuel_damaged);
    if (c.complete) {
      c.outcomeVerified = this._gradeOutcomeGuard(c.proc);
      /* THE TRIP NOTICE DIES WITH THE RUN (#709), and THIS is the site that matters — the one
       * below, in the `!st` branch, is the door almost nobody comes through. `_checklistCheckOff`
       * sets `complete` itself when the last step ticks, so a finished walkthrough returns HERE
       * every tick and never reaches the step body at all. Measured by §2ai.7 on the first draft,
       * which had only the other copy: the banner flag stayed lit on the completion card, which
       * is #749 item 2 exactly — a message raised on a step outliving it, on the very card that
       * caught it last time. A finished walkthrough has nothing left that "cannot continue". */
      if (c.scramMsg) { this.pendingMessage = null; c.scramMsg = false; }
      c.scramSeen = false;
      if (c.strandMsg) { this.pendingMessage = null; c.strandMsg = false; }   /* #965, same rule as the trip notice */
      c.strandRow = -1;
      c.rules = null;
      this._watchTick(c, snapshot, simTime);   // retires every watch (the run is complete)
      return;
    }
    this._rulesTick(c, snapshot, simTime);   // before the watchdog, which stays silent where a rule speaks
    this._watchTick(c, snapshot, simTime);   // WATCHDOG_SPEC — graded every tick like a `steady` row, never grades a step

    // Preconditions (#395) — grade each authored {p, op, v, tol} against the LIVE
    // plant every tick, instrument-first like `acc`, so the banner clears itself
    // the moment the operator fixes the condition (dilutes to the ECC, restores
    // the lineup). Verdicts only; the row text stays in the procedure artifact,
    // same rule as step text. Nothing here blocks a command or a check-off —
    // *(OWNER RULING, 2026-08-06: selected "Warn, never block" from three options
    // put to him — a selection, not verbatim words)*.
    if (c.proc.precond && c.proc.precond.length) {
      var pv = [], anyUnmet = false;
      for (var pi = 0; pi < c.proc.precond.length; pi++) {
        var pe = c.proc.precond[pi], pg = this._grade(snapshot, pe);
        /* #968: the start put the water back to 50 degF and OUTPUT still reads the old water (94 MWe from 85 degF). An OUTPUT
         * row is met if the gauge meets it OR the gauge on 50 degF water would; the banner captures this first read and
         * keeps it. Either one, so an unmet row's `obs` is always the board's own number and always fails the row. */
        var pm = pg.met || (pe.p === 'mwe_output' && this._predMet(designOutput(snapshot), pe));
        pv.push({ met: pm, obs: pg.value, graded_by: pg.graded_by });
        if (!pm) anyUnmet = true;
      }
      c.precond = pv;
      /* ENTRY ONLY *(OWNER, 2026-09-03, #619 item 3: "The instructor block gets a 'before
       * you...' in the middle of mode 5>3 checklist. it doesnt make sense. probably just
       * remove it.")*.
       *
       * The latch is per EPISODE, not per run: it clears the moment every row recovers, so the
       * next row to go unmet raises the message again — and a checklist that is CHANGING the
       * plant walks its own preconditions in and out. The heatup's entry rows are "plant cold"
       * and "depressurized", so heating up and pressurizing re-breaks them by design, and the
       * player got told they were not ready for a checklist they were half way through.
       *
       * A precondition answers a question about ENTRY — "was it sensible to open this" — so the
       * answer cannot change while you run it. Same reasoning the in-panel banner already
       * follows (ui/app.js, #614), and the fix is the same shape: nothing may raise it once the
       * run has started moving.
       *
       * SCOPED RATHER THAN DELETED, which is a departure from the owner's "probably just remove
       * it": at entry it is the one thing that explains why a checklist's steps are not going to
       * verify. Flagged on #622 for review — deleting the block is a two-line follow-up if he
       * would rather have it gone.
       *
       * NOT the `underway` test #614 tried and rejected for the BANNER. That failed because a
       * checklist whose first step is already satisfied advances within a broadcast or two, so
       * the banner vanished before it could be read. This is the message channel, and it fires
       * on the SAME tick the condition is first seen — before any advance — so the entry window
       * is real rather than a race. */
      /* ONCE PER RUN, NOT ONCE PER CROSSING (#732, owner playtest #724 item 15: "it gave me a
       * flickering warning that prerequisites for this checklist are not met").
       *
       * The raise was guarded by `!cklMoving`; the CLEAR below was not, so `precondMsg` fell
       * back to false the moment every row recovered and the next crossing raised the comment
       * again. A precondition predicate sitting ON its threshold therefore chatters: the
       * checklist is still on step 0 (`cklMoving` false) for as long as its first step is
       * ungraded, so the guard above does nothing while the flicker is happening.
       *
       * MEASURED BY BACKSHOP, INHERITED HERE (#732, #724 item 15): `power_pct` on the
       * `low_power` initial condition runs 9.222-10.061 %, a span of 0.840 points, and crosses
       * `pwr_raise_power`'s authored `> 10 %` row twice in 10 plant-minutes. Their half of the
       * fix moves that threshold; this half is the mechanism, so the next oscillating predicate
       * cannot do it again.
       *
       * `precondSaid` is never cleared for the life of the run. THE CLEAR STILL CLEARS — a
       * genuinely recovered precondition still takes the standing comment down on the tick it
       * recovers, which is what `precondMsg` is for; a latch that never clears is the same
       * defect facing the other way. */
      var cklMoving = c.idx > 0;
      /* SETTLED AT THE FIRST EVALUATION (TMI-2 layman pass 2026-10-14, S-5). A run whose plant met
       * every row when it opened has answered the entry question, and the panel's banner is
       * captured at that same moment (ui/app.js, #614) — so a row breaking LATER, still on step 1,
       * raised "the walkthrough panel lists each one" over a panel listing none. MEASURED on
       * pwr_tmi2_incident: REACTOR POWER above 90 % holds at open, then the leg's own step-1
       * injections trip the reactor while step 1 is still active, and the comment fired on the
       * script's own casualty. #732's flicker probe and the heal case both open UNMET, so both
       * still raise once. */
      if (c.precondEntryMet === undefined) c.precondEntryMet = !anyUnmet;
      if (anyUnmet && !c.precondMsg && !c.precondSaid && !cklMoving && !c.precondEntryMet) {
        // One register-aware comment per unmet episode — the checklist banner
        // carries the row-by-row detail, this just points the operator at it.
        c.precondMsg = true;
        c.precondSaid = true;
        this.pendingMessage = {
          learning: 'This walkthrough may not work from here, because the plant does not match all of its starting conditions. The walkthrough panel lists each condition that is not met, with what the plant reads. No control is blocked, but some steps may not check off until the plant matches.',
          industry: 'WALKTHROUGH PRECONDITIONS NOT MET — see the walkthrough panel for the failed items.',
        };
      } else if (!anyUnmet && c.precondMsg) {
        // All rows recovered — clear OUR message (set under precondMsg only).
        c.precondMsg = false;
        this.pendingMessage = null;
      }
    }

    /* A WALKTHROUGH OPENS AT STEP 1, ALWAYS (owner, 2026-12-26: "It jumps straight to step 2 and so I don't know what step 1
     * is."). It used to walk past every step the plant had already done (#607 item 7). Now step 1 stands there with its checks
     * marked and Continue lit, and so does each later step the plant has done: the ordinary grading does that by itself. What it
     * cannot do is a check the plant can no longer meet ("the pumps are off", on a plant whose pumps run): a step says with `past`
     * that it lies behind the plant, and then its open checks stand down as overtaken instead of holding the player there. */
    if (c.catchUp) {
      c.catchUp = false;
      c.openPast = c.idx === 0 && this._stepPast(snapshot, c.proc.steps[0]);
    }

    var st = c.proc.steps[c.idx];
    if (!st) {
      c.complete = true;
      /* The same three lines as the `c.complete` early return above, for the same reason and
       * for the other way into this state — an index already past the end when the tick
       * arrives (a restored save, a proc whose steps shrank under it). Kept as a second copy
       * rather than shared, because the alternative is to let the notice stand for one
       * broadcast on the completion card while `complete` takes effect. */
      if (c.scramMsg) { this.pendingMessage = null; c.scramMsg = false; }
      c.scramSeen = false;
      if (c.strandMsg) { this.pendingMessage = null; c.strandMsg = false; }   /* #965, same rule as the trip notice */
      c.strandRow = -1;
      return;
    }
    var stepEntryTick = (c.stepAt == null);
    if (stepEntryTick) c.stepAt = simTime;
    /* TWO OPT-IN STEP CLOCKS (owner playtest of `pwr_tmi2_meltdown`, 2026-11-13). Both count SIM
     * seconds, so a paused or held clock does not spend them, and a step that authors neither
     * field takes none of these branches.
     *
     *   inject_delay_s: N   the step's `inject` / `clear` fire N sim-seconds after the step was
     *                       ENTERED instead of on the first tick after entry (item 5: "a few
     *                       seconds later the issues start"). A `when` predicate is evaluated only
     *                       once the delay has run. `pause` still freezes on the tick the event
     *                       lands, i.e. after the delay. Default 0 = today's behaviour.
     *   act_pause_s: N      on a step that asks for a press: if the press has not landed N
     *                       sim-seconds after it became the CURRENT ASK, the clock is held (the
     *                       same `paused` / 'walkthrough' hold `pause_on_met` takes) until it does
     *                       (item 10: "pause the sim just before it becomes an issue and wait for
     *                       the player"). Authored on the step (covers the step's `cmd`, and is the
     *                       default for every `accs` row that carries a `cmd`) or on one `accs`
     *                       cmd row (overrides the step's). See `_actAsk` for "current ask".
     *   inject / clear entry `delay_s: N`
     *                       that ONE entry fires N sim-seconds after the step's injection time (step
     *                       entry, plus `inject_delay_s`), so one step can trip the polisher at +0 and
     *                       lose feedwater at +4. Rides the same `enterT` and the same fired-set: a
     *                       restore neither re-fires an entry that has fired nor forgets one still due.
     *                       `pause` waits for the LAST delayed entry before it freezes the clock.
     *
     * `enterT` IS NOT `stepAt`. `stepAt` is deliberately not saved (a load re-stamps it, which is
     * what makes the first tick after a Rewind an entry tick again); `enterT` IS saved, so a delay
     * half-run at a save resumes where it was, and the step's own start checkpoint carries the
     * entry time it was laid at, so a Rewind onto it owes the whole delay again. */
    if (c.enterT == null) c.enterT = simTime;

    /* ================================================================================
     * THE REACTOR TRIPPED AND THE WALKTHROUGH SAID NOTHING (#709, layman playthrough
     * 2026-09-07 finding S-15: "The checklist does not react to a reactor trip.")
     *
     * A walkthrough is a sequential list with one active step. Trip the reactor part-way
     * through a leg and the plant is in a state the leg never scripted: the same step stays
     * active, its done-when waits on a number the plant will not reach again, and the panel
     * says nothing at all. The player's only cue is that nothing happens.
     *
     * THIS TELLS THEM. IT DOES NOT RESCUE THEM. The step does not move, nothing is checked
     * off, no row is graded differently, and no acceptance is relieved — compare the #788
     * casualty relief a few hundred lines down, which DOES stand rows down. This writes one
     * instructor comment and one banner flag and changes the grading not at all. Per-step
     * re-entry and a post-trip emergency leg were the other two options and are NOT built.
     *
     * ⚠ HARD RULE 1. `scrammed` is `true_state` (and `rps_state`, the protection system's own
     * latch). Reading it to decide whether to INFORM THE PLAYER is not the same act as grading
     * an acceptance on it, and nothing here grades: the verdict goes to `pendingMessage` and to
     * `trip_notice`, both of which are prose on a card. HR1 governs what the plant's
     * INSTRUMENTS may be used to decide; the instructor is allowed to know what actually
     * happened, exactly as `_evalTrigger`'s `scram` case already does — and the spelling here
     * is that same expression, deliberately, so there is one definition of "tripped".
     *
     * ARMED BY A HEALTHY PLANT, NOT BY A BASELINE AT START. Measured across all seven pwr2
     * legs at their own initial conditions (2026-09-19): none boots tripped. But a player can
     * open a walkthrough on a plant that is ALREADY tripped, and "the reactor has tripped" is
     * an event, not a condition — so the notice is armed only once this run has seen the plant
     * untripped, and a run that begins tripped stays quiet until the trip is reset and a NEW
     * one arrives. `scramArmed` is the only latch here.
     *
     * NOTHING ELSE LATCHES, so it clears by construction. `scramSeen` is recomputed from the
     * live plant every tick: PRESS TO RESET drops `rps_state.scrammed` and the banner and the
     * comment go with it on the next broadcast, and a Rewind restores a pre-trip plant and
     * does the same. There is no "clear the notice" path to get wrong because there is no
     * stored notice. (Its CAUSE is held while the trip stands: `tripCause`, below.)
     *
     * THE COMMENT DEFERS TO A STANDING COMMENT, WITH ONE EXCEPTION, AND THE EXCEPTION WAS
     * MEASURED RATHER THAN REASONED. The overtaken skip's note belongs to the step the player
     * has just been moved to and must not be stamped over. The PRECONDITION comment is the
     * opposite case: it answers "was it sensible to OPEN this walkthrough", which is an entry
     * question and by then history, and it is raised once per run and never again. A plain
     * `!this.pendingMessage` guard therefore lost the trip notice on TWO of the five covered
     * legs — `pwr_raise_power` and `pwr_lower_power`, whose preconditions are unmet at their
     * own initial conditions, so the entry comment was still standing when the reactor tripped
     * (measured 2026-09-19). So the trip notice takes the channel from that one comment, and
     * clears its ownership flag with it, or a later precondition recovery would null OURS.
     * The BANNER is unconditional either way and is the primary cue. */
    var tripped = !!((snapshot.rps_state && snapshot.rps_state.scrammed) ||
                     (snapshot.true_state && snapshot.true_state.scrammed));
    if (!tripped) c.scramArmed = true;
    /* the turbine tripping under a running reactor, for the cause in the notice. Not saved: a game saved between the
     * two trips and loaded names the pressure alone, which is still true */
    if (!tripped) {
      var turbOff = !!(snapshot.true_state && snapshot.true_state.turbine_tripped);
      if (turbOff && c.turbOff === false) c.turbOffT = simTime; else if (!turbOff) c.turbOffT = null;
      c.turbOff = turbOff;
      c.turbFirst = c.turbOffT != null && simTime - c.turbOffT < 60;
      /* the same for ROD MG TRIP: rods that were out, on a reactor making power, with the pressure above the limit that then trips it */
      var insM = snapshot.instruments || {}, mgOff = !!insM.rod_mg_tripped, rowM = ((snapshot.rps_state && snapshot.rps_state.trip_setpoints) || []).filter(function (r) { return r.id === 'lo_pzr_press'; })[0];
      if (mgOff && c.mgOff === false && c.mgRodsOut && rowM && insM.primary_pressure > rowM.setpoint) c.mgOffT = simTime; else if (!mgOff) c.mgOffT = null;
      c.mgOff = mgOff;
      if (!mgOff) c.mgRodsOut = insM.power_range > 1 && ((snapshot.control_state && snapshot.control_state.rod_groups) || []).some(function (g) { return g.steps > 0; });
      c.mgFirst = c.mgOffT != null && simTime - c.mgOffT < 300;
    }
    /* THE CAUSE IS HELD FROM THE FIRST TRIPPED TICK UNTIL THE REACTOR IS UNTRIPPED: ECCS STOP clears `si_cause` while the trip
     * stands, and the notice then lost "SG PRESS was so low". The ids are held and saved (`trip_cause`), never the words. */
    var rs = snapshot.rps_state;
    if (!tripped) c.tripCause = null;
    else if (!c.tripCause && rs && rs.last_trip_reason) c.tripCause = { id: rs.last_trip_reason, si: rs.si_cause || null, turb: !!c.turbFirst, mg: !!c.mgFirst };
    c.tripWhy = c.tripCause ? InstructorLayer.tripWhy({ last_trip_reason: c.tripCause.id, si_cause: c.tripCause.si, trip_setpoints: rs && rs.trip_setpoints }, c.tripCause.turb, c.tripCause.mg) : null;
    c.scramSeen = tripped && !!c.scramArmed && !c.scramExempt;
    if (c.scramSeen && !tripOk(c) && !c.scramMsg && (!this.pendingMessage || c.precondMsg)) {
      c.scramMsg = true;
      c.precondMsg = false;
      this.pendingMessage = this._tripNoticeMsg();
    } else if ((!c.scramSeen || tripOk(c)) && c.scramMsg) {
      /* `scramMsg` is the flag saying the standing comment is OURS to clear — the same
       * ownership idiom `precondMsg` uses, and for the same reason: an unconditional clear
       * here would null out somebody else's comment. */
      c.scramMsg = false;
      this.pendingMessage = null;
    }   // when this step came up — the dwell's clock

    /* FAILURES THE STEP FIRES BEHIND THE SCENES (#670 Phase 1, incident walkthroughs). See
     * `_checklistFire`. NOT on the entry tick, and that is not a detail — see the ordering
     * note there: firing here would put the failure INSIDE the step's own start checkpoint,
     * and Rewind would then hand the player back a plant that is already broken. */
    /* THE PAUSE (#694). "For events that the user does not control... user hits continue
     * [...] sim pauses" (owner, 2026-09-09). Requested the SAME tick something in `inject`/
     * `clear` NEWLY fires — `_firedN0` catches the case where the step's fire is still
     * waiting on a `when` predicate, so a step with `pause` does not freeze the plant before
     * its event has actually happened. The pause REPLACES ordinary grading for this step
     * (early return, below `c.awaitingAck = true`): a dwell or `acc` predicate needs sim time
     * to advance, and stopping the clock is exactly what a pause does, so requiring one would
     * soft-lock the checklist. One event per step is the authored shape (the owner's own
     * cascade: polisher / feed pump / turbine as three steps, not three injects on one) —
     * `_serviceInstructorRequests` (simulation_service.js) is what actually stops the clock;
     * `ui/app.js` releases the hold on Continue, the checklist's own Rewind, or Stop. */
    var _injDly = +st.inject_delay_s > 0 ? +st.inject_delay_s : 0;
    c.injectIn = (_injDly && (st.inject || st.clear)) ? Math.max(0, _injDly - (simTime - c.enterT)) : 0;
    if (!stepEntryTick && (st.inject || st.clear) && !(c.injectIn > 1e-9)) {
      var _firedN0 = c.fired.length;
      var _owed = this._checklistFire(snapshot, st, (simTime - c.enterT) - _injDly);
      if (st.pause && c.fired.length > _firedN0 && !_owed) {
        this._pauseRequested = true;
        c.awaitingAck = true;
        c.paused = true;
        return;
      }
    }

    /* A STEP THE PLANT HAS MOVED PAST CHECKS ITSELF OFF AS OVERTAKEN (#641, owner playtest
     * 2026-09-05: "mode 3>1 checklist step 9 the user can get stuck if they accidently go too
     * high and the source range shuts off. the user can not plot on the 1/m plot making it so
     * they cant complete that step.").
     *
     * A `plot_1m_point` cmd-entry is evidence the player can only produce while the source
     * range is energized — the tool refuses the press otherwise and sends nothing — and this
     * plant secures the channel on flux alone at 1e5 cps, twenty seconds past the last plot
     * step's 20,000 cps target on a hot burst (measured). Sequential grading then waits for a
     * command that can never come: a soft lock with no skip, because the manual tick was
     * removed by directive (2026-08-11). So a step may author `overtaken: {p, op, v, text}` —
     * the plant condition under which the step no longer applies. Graded like `acc` (same
     * debounce, instrument-first), and when it holds the step is checked off `'overtaken'`,
     * the text goes out as the instructor's comment, and the checklist moves on. It is the
     * plant checking the step off on a condition the plant publishes — not a skip button.
     *
     * Evaluated BEFORE the acceptance so a step whose count box has already latched still
     * leaves; and never on a step already met, since `met` below returns first only when
     * both are true on the same tick, which is the tie the acceptance should win. */
    if (st.overtaken && st.overtaken.p) {
      /* `or: [{p, op, v}, …]` — a second CAUSE of the same overtake (TMI step 9: SUBCOOLING MARGIN
       * cannot peg with injection on OR with the relief line already closed; quality pass 2026-10-14) */
      var self0 = this, otMet = this._grade(snapshot, st.overtaken).met ||
        (st.overtaken.or || []).some(function (q) { return self0._grade(snapshot, q).met; });
      c.overtakenStreak = otMet ? (c.overtakenStreak || 0) + 1 : 0;
      if (c.overtakenStreak >= ACC_STABLE_N && !this._rulePaused()) {
        var otText = st.overtaken.text || 'The plant has moved past this step.';
        /* ⚠ CHECK OFF FIRST, THEN SPEAK (#749 item 4, 2026-09-18). `_checklistCheckOff` now
         * retires the outgoing step's comment, so setting `pendingMessage` BEFORE this call —
         * which is what this site used to do — hands it a message and then deletes it on the
         * same tick. The message belongs to the step being ENTERED (it explains why the player
         * is suddenly there), so it is raised after the move, and it is retired when THAT step
         * is checked off. Any future caller that wants to speak through a check-off owes the
         * same order; `run_checklist_pwr2` §2ac reddens if this pair is swapped back. */
        this._checklistCheckOff('overtaken');
        this.pendingMessage = { learning: otText, industry: st.overtaken.industry || otText };
        return;
      }
    }

    if (st.saw && !c.sawSeen && this._grade(snapshot, st.saw).met) c.sawSeen = true;
    /* THE VOID REACHES `saw`, AND IT IS DECIDED HERE RATHER THAN LEFT TO FALL OUT
     * (#773/#788). `implied_by` cannot reach a `saw` — it lives inside `accs` — so a
     * `saw` on a channel the player has broken is the ONE construct in the pool with no
     * relief of any kind: three exist, and `pwr_heatup` step 11's is on the same channel
     * as its own acceptance, so the step would be relieved on one half and locked on the
     * other. It is computed BESIDE the latch and never INTO it: writing `c.sawSeen = true`
     * would make the void permanent and survive `clear_failure`, which is exactly the bug
     * this whole mechanism is written to avoid. */
    c.sawVoided = st.saw ? this._predVoided(snapshot, st.saw) : null;

    if (st.accs && st.accs.length) {          // multi-check-off (#244 item 8)
      c.gradedBy = null;
      c.accVoided = null;                     // per-row, in `accsState[].voided`
      c.accMetNow = this._gradeAccs(c, st, snapshot);
    } else if (st.acc) {
      var g = this._gradeOne(c, snapshot, st.acc, 'acc');
      c.gradedBy = g.graded_by;
      c.accStreak = g.met ? c.accStreak + 1 : 0;
      /* THE SOLE-ROW CASE, WHICH THE RULING ACCEPTED WITH A CONDITION. Standing down the
       * ONLY acceptance of a step means the step completes with nothing asserting it —
       * the shape #773 rejected — and it is allowed here only because the player caused
       * it AND THE CARD SAYS SO. A silent advance is the failure mode; the string is
       * rendered from `acc_voided` in ui/app.js. No `ACC_STABLE_N` debounce: an injection
       * is a discrete declared event, not a reading that can flicker across a threshold. */
      c.accVoided = this._predVoided(snapshot, st.acc);
      c.accMetNow = c.accStreak >= ACC_STABLE_N || !!c.accVoided;
    } else {
      c.gradedBy = null;
      c.accMetNow = false;
      c.accVoided = null;
    }
    this._strandTick(c, st);                  // #965 — a row the plant can no longer meet says so; on any step, the Rewind carry

    /* A step with NOTHING GRADABLE is an OBSERVATION, and it completes on time spent.
     *
     * *(OWNER DIRECTIVE, 2026-08-11: "Checklists are supposed to be automatically checked
     * off by the sim when complete. Remove the user clickable step complete button.")* —
     * with that button gone, `: false` here would be a soft lock. Measured across the PWR
     * set: 2 steps of 106 declare no `acc`, `saw` or `cmd`, and both are the opening "Read
     * the primary pressure…" / "Read SG level…" of their procedure. There is no instrument
     * evidence that someone has READ something; the honest completion criterion is that
     * they were given time to.
     *
     * Generalised rather than authored onto those two steps on purpose: a new observation
     * step should not be able to soft-lock a checklist just by omitting a predicate.
     * `checklist_check` survives as a command — save/restore and the tests still use it —
     * it simply has no button any more. */
    var hasAccs = !!(st.accs && st.accs.length);
    var sawOk = !st.saw || c.sawSeen || !!c.sawVoided;            // #773/#788, see above
    var met = (hasAccs || st.acc) ? (c.accMetNow && sawOk)
            : st.saw ? sawOk
            : st.cmd ? c.cmdSeen
            : (simTime - (c.stepAt == null ? simTime : c.stepAt)) >= OBSERVE_DWELL_S;
    /* A STEP THE PLAYER NEVER TOUCHES WAITS FOR AN ACKNOWLEDGEMENT *(OWNER, 2026-09-03, #619
     * item 4: "When steps are auto completed with no user action, add an acknowledge button to
     * the step., this button should flash green so the user knows thats the control that needs
     * to be pressed to progres."; scoped by ruling 2026-09-03 to observation/ride steps only)*.
     *
     * These are the steps that satisfy themselves out of the plant — the opening confirms, and
     * the long rides like "ride the heatup to Hot Standby". They used to tick and move on while
     * the player was still reading, so a checklist could run several steps ahead of them.
     *
     * THE TEST IS "DOES THE STEP AUTHOR AN OPERATOR ACTION", not how it grades. `cmd` is the
     * replay's command and every step the player actually operates carries one (the live
     * checklist never issues it — the player presses the control and the acc grades what
     * happened), and a `cmd`-kind accs entry is the same thing for multi-action steps. A step
     * with neither is one nobody had to do anything for, which is exactly the owner's wording.
     *
     * NARROWED, NOT REVERSED. *(OWNER DIRECTIVE, 2026-08-11: "Checklists are supposed to be
     * automatically checked off by the sim when complete. Remove the user clickable step
     * complete button.")* still holds everywhere it was aimed: every step you operate still
     * ticks itself off the instruments and grows no button.
     *
     * The gate is on the ADVANCE, not on the grading — `acc_met` and the per-entry verdicts
     * keep updating underneath, so the card shows the step satisfied while it waits. `awaiting_ack`
     * is what the UI draws the flashing button from; `checklistCheck` (the button, and the
     * replay harness) clears it through the ordinary manual path. */
    /* EVERY STEP WAITS FOR CONTINUE *(OWNER, 2026-09-08, #660 items 16-18: "Only show one step at
     * a time … Add a continue button that only lights up when the conditions of the step are
     * met.")*. The grading is unchanged — `met` is what lights the button — but no step advances
     * itself any more; the press (`checklist_check`) does. Before this, action steps ticked and
     * moved on the instant their predicate held and only observation steps held for the
     * acknowledgement (#619 item 4). The overtaken path (#641) still advances by itself: it is
     * the plant moving past a step, not the player finishing one. */
    c.awaitingAck = !!met;
    this._actPauseTick(c, st, simTime);
    /* `pause_on_met` (TMI-2 layman pass 4, S-1): the RAPID watch beats hold the clock the tick
     * their Continue lights, so the next beat's event cannot play out under this card (measured:
     * TMI step 2 held lit 60 wall-s at 1x ran 47 plant-s, and step 4 opened already met). The same
     * hold `pause` takes (#694), released the same ways; unlike `pause` the step grades normally,
     * because it has to RUN to light Continue. Once per step (`c.paused` is cleared with it). */
    if (met && st.pause_on_met && !c.paused) {
      this._pauseRequested = true;
      c.paused = true;
    }
  };

  /* `act_pause_s` — THE PRESS THE STEP IS WAITING FOR RIGHT NOW, or null.
   *
   * With `accs`: on an `accs_ordered` step the ask is the FIRST UNMET VISIBLE ROW, and only if
   * that row carries a `cmd` — so a press row behind an unmet reading is not yet asked for and
   * its clock has not started ("after the rows before it are met"). On an unordered step it is
   * the first unmet row that carries a `cmd`. Without cmd rows it is the step's own `cmd`, until
   * `cmdSeen`. `n` is the row's `act_pause_s`, else the step's; no positive `n` means no ask. */
  InstructorLayer.prototype._actAsk = function (c, st) {
    if (!st) return null;
    var stepN = +st.act_pause_s > 0 ? +st.act_pause_s : 0;
    var rows = st.accs || [], state = c.accsState || [], anyCmdRow = false;
    for (var i = 0; i < rows.length; i++) {
      var en = rows[i];
      if (!en || en.hidden) continue;
      if (en.cmd) anyCmdRow = true;
      if ((state[i] || {}).met) continue;
      if (!en.cmd) { if (st.accs_ordered) return null; continue; }
      var n = +en.act_pause_s > 0 ? +en.act_pause_s : stepN;
      return n > 0 ? { key: 'r' + i, n: n, row: i } : null;
    }
    if (anyCmdRow || !st.cmd || !stepN || c.cmdSeen) return null;
    return { key: 'cmd', n: stepN, row: -1 };
  };
  /* Run on every tick AND after every command (`handleCommand`), because the release must not
   * need the clock: the hold has stopped it. Takes the hold when the ask has stood `n` sim-seconds;
   * lets go the moment the ask is answered or changes. Never touches a hold it did not take
   * (`actHold` is its ownership flag — `pause` and `pause_on_met` share `c.paused`). */
  InstructorLayer.prototype._actPauseTick = function (c, st, simTime) {
    var ask = (c.complete || !st) ? null : this._actAsk(c, st);
    if (!ask) {
      if (c.actHold) { c.actHold = false; c.paused = false; }
      c.actAsk = null;
      return;
    }
    if (!c.actAsk || c.actAsk.key !== ask.key) {
      if (c.actHold) { c.actHold = false; c.paused = false; }
      c.actAsk = { key: ask.key, t0: simTime, row: ask.row };
    }
    if (simTime == null) return;                       // a command, not a tick: release only
    if (c.actAsk.t0 == null) c.actAsk.t0 = simTime;    // an ask that began on a command starts its clock here
    if (c.actHold || c.paused) return;
    if (simTime - c.actAsk.t0 >= ask.n - 1e-9) {
      this._pauseRequested = true;
      c.paused = true;
      c.actHold = true;
    }
  };

  /* ONE GRADING OF THE RUNNING WALKTHROUGH BETWEEN BROADCASTS (#912) — `step()`'s checklist half,
   * called by the service inside its step loop. True when the service has to act at this instant:
   * the step changed or lit, an event fired, or a pause or checkpoint is asked for. */
  InstructorLayer.prototype.gradeWalkthrough = function (snapshot, simTime) {
    var c = this.checklist;
    if (!c || c.complete) return false;
    var idx = c.idx, lit = c.awaitingAck, n = c.fired.length;
    this._lastSimTime = simTime;
    this._lastSnapshot = snapshot;
    this._oneOverMTick(snapshot);
    this._stepChecklist(snapshot);
    return c.idx !== idx || !!c.awaitingAck !== !!lit || c.fired.length !== n ||
           !!this._pauseRequested || !!this._checkpointRequested || !!this._watchDrop;   // a new watch break ends the broadcast so the clock drops at once
  };

  /* A STEP MAY FIRE FAILURES BEHIND THE SCENES (#670 Phase 1, incident walkthroughs).
   *
   * *(OWNER, 2026-09-08: "These walkthroughs will include another element the last walkthroughs
   * don't have, these ones will automatically trigger failures behind the scenes.")* — the plant
   * breaks on the step that needs it, with the player never opening the Failures tab.
   *
   *   inject: [{ failure: 'stuck_porv_open', severity: 1.0 }, { failure: 'afw_failure',
   *              when: { p: 'turbine_tripped', op: '>', v: 0 } }]
   *   clear:  ['porv_indicator_stuck_closed', { failure: 'x', when: {...} }]
   *
   * Both descend through `this.below.handleCommand` — the SAME path the beat engine's
   * `beat.inject_failures` takes (`_fireBeat` above) — so the control layer places the failure
   * (Hard Rule 7) and command interception applies. Nothing here reaches into an engine.
   *
   * WITHOUT `when` it fires on the step's first tick AFTER the entry tick; WITH `when` on the
   * first tick that predicate holds, graded by `_grade` — instrument-first, the same evaluator
   * the acceptance uses, so a walkthrough's trigger reads the board the player reads. NO
   * DEBOUNCE, unlike `acc`: an acceptance that flickers advances a checklist wrongly and can be
   * re-earned, where a failure that fires one tick early is simply the failure firing.
   *
   * ⚠ THE ORDERING, which is the whole reason this is not on the entry tick. `_checklistCheckOff`
   * requests the step-boundary checkpoint and M5 services that request in
   * `_serviceInstructorRequests` — AFTER `instructor.step()` in the same `_assembleWithInstructor`
   * call (measured at #660: the ring goes 3 → 4 with no tick in between). So an injection fired on
   * the entry tick lands INSIDE the checkpoint that Rewind restores, and "Rewind step" would
   * hand the player back a plant that is already broken with the fired-set saying it had already
   * happened. One broadcast later (0.1 s of plant time) the checkpoint is on the ring holding the
   * clean plant, and a rewind genuinely un-does the failure. MEASURED BY INJECTION: firing on the
   * entry tick reddens three checks of `run_checklist` section 10, one of them the plant reading
   * ("the plant comes back WITHOUT the injected failure" → active [stuck_porv_open]).
   *
   * FIRES ONCE PER STEP ENTRY. `fired` is keyed by kind+index+id — not by id alone, so the same
   * failure may be cleared and re-injected by two entries of one step — and it is reset in
   * `_checklistCheckOff` BEFORE the checkpoint request, so a restored checkpoint carries an empty
   * set and re-entry after a Rewind fires again against the plant it was restored beside.
   *
   * A REFUSAL IS SWALLOWED WITH A WARNING, unlike the beat engine, which is scenario content run
   * by a gate. This runs under a player in free play, and the pwr2 shell refuses by THROWING
   * (#505): an unknown or beyond-model failure id would otherwise take `tick()` down mid-session.
   * The id is authored content and `run_style`/the replay are where a bad one should be caught. */
  InstructorLayer.prototype._checklistFire = function (snapshot, st, since) {
    var c = this.checklist, self = this, owed = 0;   // owed: entries still waiting on their own `delay_s`
    if (!c.fired) c.fired = [];
    if (!c.injected) c.injected = [];
    if (!this.below) return;
    function fire(list, kind) {
      for (var i = 0; i < (list || []).length; i++) {
        var e = list[i];
        var spec = (typeof e === 'string') ? { failure: e } : e;
        if (!spec || !spec.failure) continue;
        var key = kind + i + ':' + spec.failure;
        if (c.fired.indexOf(key) >= 0) continue;
        if (+spec.delay_s > 0 && !(since >= +spec.delay_s - 1e-9)) { owed++; continue; }
        if (spec.when && spec.when.p && !self._grade(snapshot, spec.when).met) continue;
        c.fired.push(key);
        var cmd;
        if (kind === 'i') {
          cmd = { action: 'inject_failure', failure_id: spec.failure };
          if (spec.severity != null) cmd.severity = spec.severity;
          if (spec.params) cmd.params = spec.params;   /* a params_meta row's settings (cold_water_injection) */
        } else {
          cmd = { action: 'clear_failure', failure_id: spec.failure };
        }
        try {
          self.below.handleCommand(cmd);
          if (kind === 'i' && c.injected.indexOf(spec.failure) < 0) c.injected.push(spec.failure);
        } catch (err) {
          if (typeof console !== 'undefined') {
            console.warn('InstructorLayer: checklist ' + (kind === 'i' ? 'inject' : 'clear') +
              ' "' + spec.failure + '" refused — ' + (err && err.message || err));
          }
        }
      }
    }
    fire(st.inject, 'i');
    fire(st.clear, 'c');
    return owed;
  };

  /* Is the plant already past this step? `past` is one predicate or an array (OR). Reads paramValue (true_state /
   * control_state), not the instrument-first `_grade`: a lagged channel would leave the player on a start-pumps step whose
   * flow is already 110 % true. The step's own checks still grade instruments. */
  InstructorLayer.prototype._stepPast = function (snapshot, st) {
    var self = this, past = !st || !st.past ? [] : Array.isArray(st.past) ? st.past : [st.past];
    return past.some(function (q) { return self._predMet(InstructorLayer.paramValue(snapshot, q.p), q); });
  };

  InstructorLayer.prototype._checklistCheckOff = function (by) {
    var c = this.checklist;
    /* THE OUTGOING STEP'S COMMENT GOES WITH THE STEP (#749 item 4, measured 2026-09-18).
     *
     * `_advanceFollow` has cleared `pendingMessage` on every step change since it was written —
     * "a new step retires the previous step's feedback" — and this, the Path 3 advance the
     * Continue button AND the overtaken skip both run through, reset eleven per-step fields and
     * never touched it. MEASURED on the live runtime (`start_checklist pwr_startup`, a real
     * overshoot to `sr_energized < 1` at bank 242, then Continue to the end): step 6's overtaken
     * text — "This point is overtaken: SOURCE RANGE switched itself off… Stop withdrawing and go
     * to the criticality step." — stood at steps 9, 10, 11, 12, 13, 14, 15, 16, 17 AND on the
     * COMPLETE snapshot. TEN of the ten later states, the last of them telling a finished player
     * to stop withdrawing. `ui/app.js` paints it into `#instrCurrent`, so it is on the card for
     * all of them. NOT specific to the overtaken note: any message raised on a walkthrough step
     * outlived every later step.
     *
     * ⚠ THE ORDERING IS THE TRAP AND IT IS WHY THIS LINE IS NOT ENOUGH ON ITS OWN. The overtaken
     * path SET the message and then called this — so an unconditional clear here deletes the very
     * message that call was made to deliver. The form chosen is the one with the smallest surface
     * and no new serialized state: this clears unconditionally, and the ONE caller that speaks
     * through a check-off now raises its message AFTER the call. The alternative — stamping each
     * message with the step index it belongs to — buys the same behaviour for a new field in
     * `serialize`/`restore` and a second rule to keep in step; declined. The other caller
     * (`checklistCheck`, the Continue button) raises no message at all.
     *
     * `precondMsg` COMES DOWN WITH IT, and that is deliberate rather than incidental: it is the
     * flag saying "the standing comment is OURS to clear", so leaving it true over a cleared
     * message would let a later recovery null out somebody else's comment instead — the same
     * defect facing the other way. The precondition ROWS are unaffected; the walkthrough panel
     * still lists every failed one, which is where that detail has always lived.
     *
     * (Until 2026-12-26 a catch-up at the start checked steps off by itself and was kept out of this, so that it could not eat
     * the precondition comment. A walkthrough now opens at step 1 and every check-off is the player's or an `overtaken`.) */
    this.pendingMessage = null;
    c.precondMsg = false;
    c.cwResetC = null;   // #968
    /* #709 — and this is the half that is easy to forget. The trip notice is a fact about
     * the PLANT, not about the outgoing step, so clearing the comment without clearing its
     * ownership flag would retire it for good the first time any step ticked while the
     * reactor was tripped. Cleared, it is re-raised on the next tick for as long as the trip
     * stands — and on the LAST step the `!st` branch above takes it down instead, so it
     * never reaches the completion card. */
    c.scramMsg = false;
    c.openPast = false;
    c.done[c.idx] = true;
    c.doneBy[c.idx] = by;
    c.idx++;
    c.cmdSeen = false; c.sawSeen = false; c.accStreak = 0; c.accMetNow = false; c.gradedBy = null;
    c.cmdSeenHead = -1;
    c.accVoided = null; c.sawVoided = null;
    c.accsState = null;                 // per-entry multi-check-off latches (#244 item 8)
    if (c.strandMsg) { this.pendingMessage = null; c.strandMsg = false; }   // #965 — the strand notice belongs to the step it stood on
    c.strandRow = -1; this._strandLit = null; this._strandCarry = null;   // a step ticked forward: the Rewind advice is spent
    c.outOfTurn = null;                 // #759 — the out-of-turn note belongs to the step it was pressed on
    c.predBags = null;                // #755/#761 — the new step owes its steadiness / quiet window afresh
    c.awaitingAck = false;              // #619 item 4 — cleared with the step it belonged to
    c.stepAt = null;                    // re-stamped on the next tick — see the dwell above
    c.overtakenStreak = 0;              // #641 — the next step's own predicate starts from zero
    c.paused = false;                   // #694 — the new step has not fired its own pause yet
    c.enterT = null; c.injectIn = 0;    // `inject_delay_s` — the new step's delay starts at ITS entry
    c.actAsk = null; c.actHold = false; // `act_pause_s` — the ask and its hold belong to the step left
    /* #670 — the fired-set is PER STEP ENTRY, and it is cleared HERE, before the checkpoint
     * request below, so the checkpoint M5 lays at the start of the step just entered carries an
     * empty set. A Rewind back onto it therefore re-enters a step that has not fired yet, beside
     * a plant that has not been broken yet. See `_checklistFire`. */
    c.fired = []; c.injected = [];
    if (c.idx >= c.proc.steps.length) c.complete = true;
    /* A CHECKPOINT ON EVERY STEP BOUNDARY (#660 item 17: "Rewind takes the walkthrough and plant
     * back one step. So it will need to save each step."). M5 consumes this on its next tick and
     * lays the checkpoint at the START of the step just entered; the walkthrough state rides in
     * it, so a rewind restores plant and progress together. */
    this._checkpointRequested = true;
  };

  // Grade one {p, op, v [,tol]} predicate. Instrument-first (HR1): if the param
  // has an instrument twin and the reading exists, grade what the operator sees;
  // otherwise the documented true_state fallback.
  /* ROD POSITION IS A PREDICATE PARAM, AND IT IS NOT IN `true_state` (#605, owner playtest
   * 2026-09-02, M5->3 item 1: "Step 3 should be based on rod position not reactivity").
   *
   * `_grade` reads FLAT fields — an instrument twin, else `true_state[p]` — and bank position is
   * neither. It lives in `control_state.rod_groups[]`, one entry per bank, carrying `steps` /
   * `max_steps` / `position_pct`: the same numbers the board's rod readouts print, which is what
   * makes grading off them instrument-honest rather than a peek at truth. So resolve those few
   * names here instead of minting `true_state` fields for them — a new contract field would want
   * its §6.3 line and would exist for the checklists alone, and `run_contract` would then police
   * a field no engine has any other reason to publish.
   *
   * A group the running plant does not carry resolves to undefined, which `_predMet` fails
   * closed on — the same verdict a missing true_state field gets, so a step written against a
   * two-bank plant simply never checks off on a one-bank one rather than checking off wrongly. */
  var ROD_PARAMS = {
    control_bank_pct:  { group: 'control_rods',  field: 'position_pct' },
    control_bank_steps: { group: 'control_rods', field: 'steps' },
    shutdown_bank_pct: { group: 'shutdown_rods', field: 'position_pct' },
    shutdown_bank_steps: { group: 'shutdown_rods', field: 'steps' }
  };
  /* Flat control_state fields a checklist acc may name (#607). Same reason as ROD_PARAMS:
   * they are what the board shows, they are not in true_state, and minting contract
   * fields for the checklists alone is the wrong shape. */
  /* `letdown_open` is the OPERATOR'S LETDOWN SELECTION (OPEN/SHUT, row 4) and lives only in control_state
   * (#624 item 25): the heatup's letdown step is graded on the selector the player pressed,
   * which no true_state field carries — the plant publishes the resulting FLOW
   * (`letdown_flow_actual`), and a flow reads the same on a cold plant letting down through the
   * RHR cross-connect with the orifices shut. */
  /* `heater_auto`/`spray_auto` are the two AUTO LAMPS on the pressurizer cards (#624 item 14):
   * the heatup's "place pressure control in service" step is graded on which mode the operator
   * selected, and mode is control_state — true_state carries the heater's kW and the spray's
   * delivered flow, both of which read the same in AUTO and in a MANUAL demand that happens to
   * match. Grading on kW would tick the step for a player who never touched the card. */
  /* THE OPERATOR'S TRIP BLOCKS (#731, owner playtest #724 item 13). A manual trip block is a
   * LINEUP the player sets and the board draws as a lit row on the TRIP BLOCKS panel; it lives
   * in `rps_state.trip_blocks`, not in true_state and not on any instrument, so a step that
   * wanted "is this trip blocked?" had nothing to grade on and was authored on the COMMAND
   * instead. That is the defect: a command-graded step cannot see a block a previous step
   * already placed, and — until `_cmdEvidence` below learned the sense — an UNBLOCK satisfied
   * it. Measured on the shipped plant (pwr_startup, hot_zero_power, full stack): entering step
   * 17 with pr_low_setpoint already blocked left the step unmet for 402 s of plant time, and
   * issuing the unblock lit its Continue button 6 s later with the trip live at 9.9 % power.
   *
   * A block is not the negation of a trip: it is permissive-gated and AUTO-REINSTATES below
   * P-10, so this must be read live every tick rather than latched once — which is exactly what
   * grading on state (and not on a command that happened once) gives. Boolean on the wire;
   * normalised to 1/0 here so the ordinary `{op:'>', v:0}` predicate vocabulary applies. */
  /* The engine publishes fields of its own called `ir_high_blocked` and `lo_press_blocked`
   * (pwr2_protection.js) and these param names shadow them in `paramValue`. Traced at the
   * quality pass: both come from the SAME source — `pwr2_shell.js` builds `trip_blocks` out of
   * the very flags those fields report — so there is no second copy of the truth here. */
  var RPS_BLOCK_PARAMS = {
    sr_high_blocked:         'sr_high',     /* the P-6 row (OWNER RULING 2026-09-26, "B") */
    ir_high_blocked:         'ir_high',
    pr_low_setpoint_blocked: 'pr_low_setpoint',
    lo_press_blocked:        'lo_press',
    si_trip_blocked:         'si_trip'
  };
  function rpsBlockParam(snapshot, p) {
    var id = RPS_BLOCK_PARAMS[p];
    if (!id) return undefined;
    var tb = snapshot && snapshot.rps_state && snapshot.rps_state.trip_blocks;
    if (!tb) return undefined;
    return tb[id] ? 1 : 0;
  }
  var CTL_PARAMS = { feed_coupled: 1, load_cmd_mwe: 1,   /* what the player typed in LOAD, before RATE walks it (a short step's `until`) */ feed_asked_pct: 1,   /* the same for the SG FEED box */ steam_dump_setpoint: 1,
                     letdown_open: 1,
                     heater_auto: 1, spray_auto: 1, heater_power_pct: 1, spray_demand_pct: 1,   /* what the player set, not what flows (#973) */
                     /* the operator's SELECTION, not the valve (#629) — a dump controller in
                      * service at its setpoint carries 0 % on a plant already on programme,
                      * so the valve position cannot tell AUTO from CLOSED */
                     steam_dump_auto: 1,
                     /* the loss-of-load arm (C-7), latched until AUTO resets it (#881) — pwr_lower_power step 5's reset row */
                     steam_dump_c7: 1,
                     steam_dump_c9: 1,   /* the condenser can take steam (C-9): the Procedures tab's conditions */
                     /* HX SPLIT (#739) — the cooldown throttle. `getControlState()` is the only
                      * place it is published (`pwr2_shell.js` :1843, from `e.rh.hx_fraction`);
                      * `true_state` does not carry it, so without this line `paramValue` returns
                      * undefined and `pwr_cooldown` step 10's acceptance could never grade. It is
                      * a FRACTION here (0.07) and per cent on the card. */
                     rhr_hx_fraction: 1,
                     /* SET PZR PRESSURE, the typed box (#809 item 8, `pwr_heatup` 14a) — the
                      * operator's setpoint, published as `control_state.pressure_setpoint` (MPa,
                      * pwr2_shell.js) and read by the box itself (pwr_board_wiring `imrsg8b7b9o`).
                      * Same shape as `steam_dump_setpoint` above. */
                     pressure_setpoint: 1,
                     /* THE LOAD TARGET (#825 critic round 1): `control_state.load_target_mwe`, the machine's reference. A cut
                      * walks at the RATE box's rate since #959 (pwr2_shell `stepLoadDial`, both directions), so `stopped` on it
                      * reads "the walk has ended N s ago" -- `pwr_lower_power` 2-5 hold their temperature trim behind it. */
                     load_target_mwe: 1,
                     /* THE LOAD RATE (#959, OWNER RULING 2026-12-18: "Walkthroughs grade the rate you use"): `control_state.load_rate_mwe_min`,
                      * the turbine card's RATE box; the load steps grade it at the number they name. */
                     load_rate_mwe_min: 1 };
  /* STEAM DUMP IN PRESSURE MODE — the card's status word PRESS, as a number the grader can read
   * *(OWNER RULING, 2026-09-24, selected "Grade the mode": "Give the grader a numeric 'dump in
   * pressure mode' value so PRESS is actually required. This is a small shared change and
   * reverses #697's 'press optional' for these rows.")*. `control_state.steam_dump_mode` is TEXT
   * ('pressure' | 'tavg' | 'off') and `_predMet` compares numbers, so the "status PRESS" rows
   * graded the AUTO lamp instead — `steam_dump_auto` is `mode !== 'off'` and reads 1 in TAVG too.
   * Derived HERE, not minted as a true_state field: the mode is the operator's selection, which
   * lives in control_state beside the lamp (same reason as CTL_PARAMS above), and a contract field
   * would exist for the checklists alone. The board's status word (`imrppq5r7kw`, pwr_board_wiring.js)
   * reads STM PRESS or RAMPING in this mode, or NO VACUUM / NO CIRC WTR when C-9 holds the dump shut
   * (2026-12-14): the row grades the MODE, which is right; the word can then differ. A plant that publishes no mode (the retired engine) resolves undefined,
   * which `_predMet` fails closed on. */
  var DERIVED_CTL_PARAMS = {
    steam_dump_press_mode: function (cs) {
      var m = cs ? cs.steam_dump_mode : undefined;
      return typeof m === 'string' ? (m === 'pressure' ? 1 : 0) : undefined;
    },
    /* ...AND IN AVERAGE-TEMPERATURE MODE, the word TAVG (2026-09-27-develop-a, `pwr_startup` 14c): the
     * chained route used to reach 100 % still in pressure mode while the standalone raise-power IC
     * boots in TAVG. Same tile test (`m === 'tavg'` -> "TAVG"). */
    steam_dump_tavg_mode: function (cs) {
      var m = cs ? cs.steam_dump_mode : undefined;
      return typeof m === 'string' ? (m === 'tavg' ? 1 : 0) : undefined;
    },
    /* ...AND CLOSED, the CLOSE lamp (2026-12-09, critic round 1 on the MAN station). The "dump
     * shut" rows graded `steam_dump_auto < 1`, which MAN now also satisfies (`steam_dump_auto` is
     * false in manual), so a player on MAN ticked "CLOSE lit" with CLOSE dark and then typed
     * 1020 into a box that had become a 0-100 % position. Same test as the CLOSE lamp
     * (pwr_board_wiring `imrppqxggbj`: `m === 'off'`). */
    /* THE ECCS PUMP SWITCH OUT OF AUTO (2026-12-14, cooldown 3c): the AUTO light dark. PWR2 publishes
     * `eccs_auto`; absent = an engine without the switch, which fails closed (undefined). */
    eccs_auto_off: function (cs) {
      var a = cs ? cs.eccs_auto : undefined;
      return typeof a === 'boolean' ? (a ? 0 : 1) : undefined;
    },
    /* ...and back IN (critic round 2, 2026-12-14): heatup re-arms it before P-11, startup 1 checks it lit */
    eccs_auto_on: function (cs) {
      var a = cs ? cs.eccs_auto : undefined;
      return typeof a === 'boolean' ? (a ? 1 : 0) : undefined;
    },
    /* THE AUX FEED SELECTOR (2026-12-23), the AUTO and STOP lights of its card. Absent = an engine without it, fails closed. */
    afw_auto_on: function (cs) {
      var a = cs ? cs.afw_auto : undefined;
      return typeof a === 'boolean' ? (a ? 1 : 0) : undefined;
    },
    afw_auto_off: function (cs) {
      var a = cs ? cs.afw_auto : undefined;
      return typeof a === 'boolean' ? (a ? 0 : 1) : undefined;
    },
    steam_dump_off_mode: function (cs) {
      var m = cs ? cs.steam_dump_mode : undefined;
      return typeof m === 'string' ? (m === 'off' ? 1 : 0) : undefined;
    },
    /* BORON STATUS READS HOLD (#807 item 5, `pwr_heatup` 16d) — the card's status word is
     * `boron_adjust > 0 ? BORATING : < 0 ? DILUTING : HOLD` (pwr_board_wiring `ims3wy5oym4`), so
     * this is exactly the tile's own test, 1 when it reads HOLD. It exists because a SOURCE RANGE
     * steadiness row short enough to tick in a plant-minute cannot see a dilution: MEASURED from
     * the heatup's own step-16 arrival (seeds 42/7/123), a 918 -> 719 ppm dilution climbs the
     * count 168 -> 174 cps in 4 min and a 60 s steady window ticks it inside 1.0-2.3 min, while
     * `boron_adjust` reads -0.05 from the first broadcast. */
    /* ...AND NOTHING STILL ARRIVING (#807 review, 2026-09-26): after the blender stops, a long
     * dilution's last ~19 ppm is still in the VCT / charging line and keeps reaching the loop for
     * ~30 plant-minutes, which a HOLD read off the command alone called finished. The board word
     * now reads MIXING until |control_state.boron_in_transit_ppm| < 1 ppm — the SAME threshold as
     * pwr_board_wiring `boronMixing`, change both. A plant that publishes no transit reads 0. */
    /* A+B 7 % LIT ON THE LETDOWN CARD (#809 item 6, `pwr_heatup` 7a — OWNER: "just have the one
     * step for the A+B button"). The tile's own test (pwr_board_wiring `imrmtimyxef`: not
     * isolated, orifice A AND orifice B), so ONE row means both orifices are open. A row on
     * `letdown_orifice_a` alone would tick on the A 3 % button, which opens A only. */
    /* row 4 (2026-12-14): the A+B lamp became OPEN — same test, one selection */
    /* SLOW LIT BESIDE THE RODS (2026-12-25): the board's selector, as the control rods' own group publishes it */
    /* THE SHUTDOWN RODS (2026-12-28, RD.CKL_SD): 0 all the way out and still, 1 going in, 2 short of the top and still, 3 going out */
    shutdown_rods_state: function (cs) {
      var g = ((cs && cs.rod_groups) || []).filter(function (x) { return x && x.id === 'shutdown_rods'; })[0]; if (!g || typeof g.position_pct !== 'number') return undefined;
      return g.moving && g.direction ? (g.direction < 0 ? 1 : 3) : g.position_pct < 100 - 1e-6 ? 2 : 0;
    },
    rod_speed_slow: function (cs) {
      var g = ((cs && cs.rod_groups) || []).filter(function (x) { return x && x.function === 'control'; })[0];
      return g && typeof g.speed === 'string' ? (g.speed === 'slow' ? 1 : 0) : undefined;
    },
    letdown_open_lit: function (cs) {
      if (!cs || typeof cs.letdown_open !== 'boolean') return undefined;
      return (cs.letdown_isolated !== true && cs.letdown_open) ? 1 : 0;
    },
    /* #952 (2026-12-16): the PRESSURIZER card's OFF lamp under HEATER, the board's own test
     * (pwr_board_wiring imro96h8lip: not AUTO and nothing asked for) -- pwr_heatup 8b */
    heater_off_lit: function (cs) {
      if (!cs || typeof cs.heater_auto !== 'boolean') return undefined;
      return (!cs.heater_auto && ((cs.heater_ask_pct !== undefined ? cs.heater_ask_pct : cs.heater_power_pct) || 0) === 0) ? 1 : 0;
    },
    boron_status_hold: function (cs) {
      var r = cs ? cs.boron_adjust : undefined;
      if (typeof r !== 'number') return undefined;
      var t = typeof cs.boron_in_transit_ppm === 'number' ? cs.boron_in_transit_ppm : 0;
      return (r === 0 && Math.abs(t) < 1) ? 1 : 0;
    }
  };
  /* A STATUS WORD THE BOARD LIGHTS A LAMP FROM (2026-09-25, `pwr_heatup` 1c "Check OFF is lit on the
   * RCP FLOW card"). The card lights OFF from `!IN(s).rcp_running` (pwr_board_wiring `imrsjy59pnu`):
   * a STATUS passthrough in `snapshot.instruments` (pwr2_shell `_instrExtras`, the breaker), not a
   * transmitter channel — it has no lag, no noise and no failure mode, so it is NOT in
   * PARAM_INSTRUMENT (whose channels `run_checklist_pwr2` 2ae fails one by one; mapping it there
   * threw "no channel rcp_running"). true_state carries no such field. The RCP FLOW number beside
   * the lamp reads natural circulation, 3.9 % with the pumps stopped, so it cannot say OFF.
   * Boolean on the wire, normalised to 1/0. */
  var STATUS_PARAMS = { rcp_running: 1, afw_pump_running: 1, mfw_isolated: 1 };   /* afw: the AUX FEED card's RUNNING word (#808); mfw_isolated: RESTORE under Main feed is amber */
  function statusParam(snapshot, p) {
    var v = snapshot && snapshot.instruments ? snapshot.instruments[p] : undefined;
    if (typeof v === 'boolean') return v ? 1 : 0;
    return v == null ? undefined : v;
  }
  function derivedCtlParam(snapshot, p) {
    return DERIVED_CTL_PARAMS[p](snapshot && snapshot.control_state);
  }
  /* THE BORON CARD'S ON LAMP AND TARGET BOX, READ-ONLY (2026-09-25, `pwr_startup` 2a/2b: "Turn
   * the boron dilution system ON", "Set the boron target to 719 ppm"). Both live on the control
   * layer's `boron_conc` automation channel — the board draws ON from `engaged` and the box from
   * `setpoint` (pwr_board_wiring `imrqp6com2b` / `imrpq29jo7t`) — and neither is in true_state or
   * control_state, so without these the two substeps had nothing to grade. Same numbers the board
   * reads, so the row and the lamp cannot disagree. No channel (a plant without one) resolves
   * undefined, which `_predMet` fails closed on. */
  function boronChan(snapshot) {
    var ch = snapshot && snapshot.automation && snapshot.automation.channels;
    if (!ch) return null;
    for (var i = 0; i < ch.length; i++) if (ch[i] && ch[i].id === 'boron_conc') return ch[i];
    return null;
  }
  var AUTO_CHAN_PARAMS = {
    boron_auto_on: function (s) { var c = boronChan(s); return c ? (c.engaged ? 1 : 0) : undefined; },
    boron_target_ppm: function (s) {
      var c = boronChan(s);
      return c && c.setpoint != null && isFinite(c.setpoint) ? +c.setpoint : undefined;
    },
    /* #870: how far the target box is from the number `pwr_lower_power` 1b asks for, ppm. The card names two and the route
     * decides: BORON CHEM reads 612 on the full-power preset (wants 680, #879) and about 861 from the climb or 755 and up from the hold (wants
     * 30 ppm above BORON CHEM, give or take 10: the reading climbs while the player types). They meet at 650, so the target is always a boration. One row, so a wrong number on either route reads nonzero (review L-3). */
    /* how far the typed boron number is from BORON CHEM, ppm, either way: a dose is 10 or 20 ppm, so a large gap is a number typed wrong (raise power 9 and 10, hold power) */
    boron_gap_ppm: function (s) {
      var c = boronChan(s), b = s.instruments && s.instruments.boron_analyzer;
      return c && c.setpoint != null && isFinite(c.setpoint) && b != null && isFinite(b) ? Math.abs(+c.setpoint - b) : undefined;
    },
    /* how much of the typed LOAD is still to come, MWe: 0 once RATE has walked it there, whatever number was typed ("Once OUTPUT stops changing", raise power 5 to 8) */
    load_walk_mwe: function (s) {
      var c = s.control_state || {}; return typeof c.load_cmd_mwe === 'number' && typeof c.load_target_mwe === 'number' ? Math.abs(c.load_cmd_mwe - c.load_target_mwe) : undefined;
    },
    boron_target_descent_err_ppm: function (s) {
      var c = boronChan(s);
      var b = s.instruments && s.instruments.boron_analyzer;   // the channel's own `pv` is withheld (pvDisplay: false)
      if (!c || c.setpoint == null || !isFinite(c.setpoint) || b == null || !isFinite(b)) return undefined;
      return b < 650 ? Math.abs(+c.setpoint - 680) : Math.max(0, Math.abs(+c.setpoint - b - 30) - 10);
    }
  };
  function rodParam(snapshot, p) {
    var spec = ROD_PARAMS[p];
    if (!spec) return undefined;
    var groups = snapshot.control_state && snapshot.control_state.rod_groups;
    if (!groups || !groups.length) return undefined;
    for (var i = 0; i < groups.length; i++) {
      if (groups[i] && groups[i].id === spec.group) {
        var v = groups[i][spec.field];
        return (v == null || isNaN(v)) ? undefined : v;
      }
    }
    return undefined;
  }
  /* Is the bank a rod param names physically travelling right now (`moving`, published by the
   * control layer beside `steps`)? Only `gradeStopped` asks — see the note there. */
  function rodMoving(snapshot, p) {
    var spec = ROD_PARAMS[p];
    var groups = spec && snapshot && snapshot.control_state && snapshot.control_state.rod_groups;
    if (!groups) return false;
    for (var i = 0; i < groups.length; i++) {
      if (groups[i] && groups[i].id === spec.group) return groups[i].moving === true;
    }
    return false;
  }

  /* THE ONE RESOLVER (#605). `test/procedures_harness.js` asserts the same `acc` predicates
   * this layer grades, and it used to read `snapshot.true_state[p]` directly — a second sampler
   * of the same truth, and one that cannot see a param resolved anywhere else. It calls this
   * now, so a param added here reaches the gate and the live runtime together. */
  InstructorLayer.paramValue = function (snapshot, p) {
    if (ROD_PARAMS[p]) return rodParam(snapshot, p);
    if (RPS_BLOCK_PARAMS[p]) return rpsBlockParam(snapshot, p);
    if (DERIVED_CTL_PARAMS[p]) return derivedCtlParam(snapshot, p);
    if (AUTO_CHAN_PARAMS[p]) return AUTO_CHAN_PARAMS[p](snapshot);
    if (CTL_PARAMS[p]) {
      var cv = snapshot && snapshot.control_state ? snapshot.control_state[p] : undefined;
      if (cv == null || (typeof cv === 'number' && isNaN(cv))) return undefined;
      return (typeof cv === 'boolean') ? (cv ? 1 : 0) : cv;
    }
    if (STATUS_PARAMS[p]) return statusParam(snapshot, p);
    return snapshot && snapshot.true_state ? snapshot.true_state[p] : undefined;
  };

  /* THE READ, split out from `_grade` (#755) so the steadiness evaluator below samples the
   * SAME channel the acceptance grades — instrument-first, per Hard Rule 1 — rather than
   * becoming a second sampler of the same truth (the #605/#432 shape). Byte-for-byte the
   * branches `_grade` used to carry; nothing about resolution changed. */
  /* COOLANT FLOW IN PERCENT OF WHAT THE PUMP MOVES (2026-12-30, playthrough S-6), as the board draws it in gpm: the meter reads mass flow by the root of the density, so it settles at 115 % in cold water and 100 % in hot, and
   * a check of 90 on the meter ticked beside 78 % drawn. The same two gauges and the same formula as ui/board_systems.js LOOP.gauge; test/verify_due_reading_ui.js FLOW holds the two together. */
  var AS_DRAWN = { coolant_flow_pct: function (i) {
    var E = RD.pwr2 || {}, S = E.sources, c = i.tcold; if (!S || !E.water || typeof c !== 'number' || !isFinite(c)) return 1;
    return Math.sqrt(S.rhoRated() / E.water.rho_l(Math.max(5, Math.min(340, c)), S.DESIGN.P_mpa)); } };
  function readParam(snapshot, p) {
    if (RPS_BLOCK_PARAMS[p]) return { value: rpsBlockParam(snapshot, p), graded_by: 'rps_state' };
    if (ROD_PARAMS[p]) return { value: rodParam(snapshot, p), graded_by: 'control_state' };
    if (DERIVED_CTL_PARAMS[p]) return { value: derivedCtlParam(snapshot, p), graded_by: 'control_state' };
    if (STATUS_PARAMS[p]) return { value: statusParam(snapshot, p), graded_by: 'status' };
    if (AUTO_CHAN_PARAMS[p]) return { value: AUTO_CHAN_PARAMS[p](snapshot), graded_by: 'control_state' };
    if (CTL_PARAMS[p]) {
      var cv = snapshot && snapshot.control_state ? snapshot.control_state[p] : undefined;
      if (typeof cv === 'boolean') cv = cv ? 1 : 0;
      return { value: cv, graded_by: 'control_state' };
    }
    var plant = (snapshot.metadata && snapshot.metadata.plant_id) || null;
    var map = plant ? PARAM_INSTRUMENT[plant] : null;
    var iid = map ? map[p] : null;
    var v, by;
    /* RULED (#670) — OWNER RULING, 2026-09-09: "A." This read, which is what `_gradeAccs` grades
     * a walkthrough step's `acc` on, is the UNDAMPED transmitter, and it stays that way. The
     * board draws every dimensioned tile through its own filter (`DISPLAY_DAMP` in
     * pwr_board_wiring.js — #234 indicator damping, sg_level at a time constant of 1.5 s), so on
     * a fast transient an acceptance can tick with the tile a point the wrong side of the step's
     * limit: measured, `below 55 %` at 56 % drawn, a 1 percentage point gap. Do NOT regrade on
     * the drawn value — it is a pool-wide retune of the 58 acceptances that grade on a damped
     * channel, and it trades Hard Rule 1, instruments versus truth, for cosmetic agreement.
     * github.com/TH462/Reactor-Dynamics/issues/670#issuecomment-5604928260 */
    if (iid && snapshot.instruments && snapshot.instruments[iid] != null) {
      v = snapshot.instruments[iid]; by = 'instrument'; if (AS_DRAWN[p]) v *= AS_DRAWN[p](snapshot.instruments);
    } else {
      v = snapshot.true_state ? snapshot.true_state[p] : undefined; by = 'true_state';
    }
    return { value: v, graded_by: by };
  }

  /* `mean_s` — A LATCHING ROW GRADED ON THE TRAILING MEAN, NOT ON FIVE NOISY SAMPLES (2026-09-26,
   * `pwr_startup` 5a-8a, the owner's "Guide, count is the target" selection). MEASURED (full stack,
   * `hot_zero_power`, seeds 42/7, 900 s at 10x, one grading a plant-second): the SOURCE RANGE tile
   * carries sigma 31-33 cps at 7.0e2 (4.5 %) and 400 cps at 6.6e3, so the ACC_STABLE_N debounce —
   * five consecutive readings at or over the row — latches with the SETTLED count well under it:
   * bank 67 (mean 672 cps) latched after 354 s, bank 71 (688) after 183-593 s, where the count
   * really reaches 695 at bank 73. A 30 s mean has sigma under 1 %, so the row ticks within about a
   * bank of where the count truly is. The row still LATCHES (it is not a hold), the op is unchanged,
   * and the ring restarts when the clock goes back, as `gradeSteady`'s does. Live runtime only:
   * the replay harness grades the raw reading. That USUALLY ticks sooner (five noisy readings in a
   * row cross the line below the true count) but not always: with the mean just over the line, five
   * consecutive raw readings can take longer than the mean does. The replay does not rely on it.
   *
   * ONE SAMPLE PER PLANT INSTANT (2026-09-26, #807 review item 6): `instructor.step` also runs on the
   * broadcast a COMMAND produces, and while paused that repeats the same sim time, so an unweighted
   * ring counted a paused instant once per press. A sample at the sim time of the last one REPLACES
   * it (the newest reading of that instant wins); `run_checklist_pwr2` 2am gates it. */
  InstructorLayer.gradeMean = function (bag, snapshot, pred, predMet) {
    var r = readParam(snapshot, pred.p);
    var t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
    var out = { met: false, value: r.value, graded_by: r.graded_by };
    if (!bag.s) bag.s = [];
    var s = bag.s;
    if (t == null || !isFinite(t) || typeof r.value !== 'number' || !isFinite(r.value)) return out;
    if (s.length && t < s[s.length - 1].t) s.length = 0;
    if (s.length && t === s[s.length - 1].t) s[s.length - 1].v = r.value;
    else s.push({ t: t, v: r.value });
    while (s.length > 1 && t - s[1].t >= pred.mean_s) s.shift();
    if (t - s[0].t < pred.mean_s) return out;               // the window is not full yet
    var sum = 0; for (var i = 0; i < s.length; i++) sum += s[i].v;
    out.value = sum / s.length;
    out.met = predMet(out.value, pred);
    return out;
  };

  /* A `more_if` LINE STAYS once the board has read what it waits for, to the end of the step: SOURCE RANGE swings by several hundred counts, so near its
   * number the line of startup 8 went on and off about 30 times in 13 seconds. Kept in `checklist.moreOn` { idx, on }: a new step starts it empty, a save
   * carries it, and a Rewind restores the checkpoint's own. Written on the tick, never when a snapshot is only read.
   * `once`: not again when the step before has just shown the same words (null in `on`). */
  InstructorLayer.prototype._moreTick = function () {
    var c = this.checklist, now = this._shortReads('more_if', null); if (!c || !now) return;
    var M = c.moreOn, S = c.proc.steps, said = M && M.idx === c.idx - 1 ? (S[M.idx].more_if || []).filter(function (o, k) { return M.on[k]; }).map(function (o) { return o.say; }) : [];
    var was = M && M.idx === c.idx ? M.on : S[c.idx].more_if.map(function (o) { return o.once && said.indexOf(o.say) >= 0 ? null : false; });
    c.moreOn = { idx: c.idx, on: now.map(function (m, i) { return was[i] === null ? null : m || !!was[i]; }) };
  };
  /* AN ACTION THAT IS DONE ONCE AND FOR ALL (`until.latch`, 2026-12-24): startup 10 "Hold WITHDRAW until STARTUP RATE reads +0.5, then let go" -- the rate falls back to
   * about +0.45 once the rods stop (MEASURED), and read bare the closed phone line asked for the hold again. It counts only while the action's own row is the one
   * the player is on. Kept in `checklist.didOn` { idx, on } as `moreOn` is: a new step starts it empty, a save carries it, a Rewind restores it. */
  InstructorLayer.prototype._didTick = function () {
    var c = this.checklist; if (c && c.didOn && c.didOn.idx !== c.idx) c.didOn = null;   // the last step's: read as this one's it took the count from Startup 14, whose actions have no `until` (MEASURED, newcomer 1.12.0-rc4)
    var st = c && !c.complete && c.proc.steps[c.idx]; if (!st || !st.do || !st.do.some(function (d) { return d.until; })) return;
    var now = this._shortReads('do', 'until'); if (!now) return;
    var old = c.didOn && c.didOn.idx === c.idx ? c.didOn : {}, was = old.on || [], from = old.from || [], a = c.accsState || [], row = 0; while (row < (st.accs || []).length && a[row] && a[row].met) row++;
    /* `down`: so many steps below where the rods stood when the row opened, or the 1/M prediction once the plot has one (`pred_1m`) */
    var bank = readParam(this._lastSnapshot, 'control_bank_steps').value, pred = this._oneOverMPredSteps(this._lastSnapshot);
    /* `ever`: the board has shown this action done at some time in this step. The card draws no done mark without it (a wrong number typed in LOAD, 2026-12-24) */
    /* ...or a Load that holds its Output check too: 11 for 10. Then nothing is left to type */
    var self = this, near = function (d) { var L = !d.until || d.until.p !== 'load_cmd_mwe' ? [] : d.rows.map(function (r) { return st.accs[r]; }).filter(function (e) { return e.p === 'mwe_output' && e.op === '~'; });
      return L.length > 0 && L.every(function (e) { return self._grade(self._lastSnapshot, { p: 'load_cmd_mwe', op: '~', v: e.v, tol: e.tol }).met; }); };
    var ever = old.ever || []; c.didOn = { idx: c.idx, ever: now.map(function (m, i) { return m || !!ever[i] || near(st.do[i]); }), from: st.do.map(function (d, i) { return from[i] != null ? from[i] : d.until && d.until.down && d.rows.indexOf(row) >= 0 ? bank : null; }), on: null };
    c.didOn.on = st.do.map(function (d, i) { var u = d.until, f = c.didOn.from[i];
      return !!(u && u.latch && (was[i] || (d.rows.indexOf(row) >= 0 && (u.turn ? now[i] && d.rows[d.rows.length - 1] === row : u.down ? bank <= (u.pred_1m && typeof pred === 'number' ? pred : f - u.down) + 0.5 : now[i])))); });
  };
  /* THE WAIT AFTER THE TAPS (2026-12-24). An order such as "tap WITHDRAW 3 times, then wait a plant-minute" stayed lit through the minute, so a player who does what is lit
   * tapped again: in Raise Power 124 taps and rods at 615, against 93 taps of a player who waits. Once the player has acted on a lit order (`n` or `deg`: how much one set is), the order goes
   * out and the action or pace with `wait_s` counts the plant-seconds from the last tap; then the rules are judged afresh. THE SET IS NOT CUT SHORT: the count comes up when the whole set is in, or
   * when no tap came for WAIT_IDLE_S real seconds; a tap before the set is whole brings the order back. A tap during the count starts it again. A move the other way, or with no order lit, starts nothing.
   * Kept in `checklist.waitOn` as `didOn` is: a new step starts it empty, a save carries it, a Rewind restores it. Display only, it grades nothing.
   *   { idx, t, v: the rods and HX SPLIT a tick ago, i: the order, from, ask, dir, m: the last move, on: the count is up } */
  var WAIT_IDLE_S = 3, SET_MOST = 8;
  InstructorLayer.prototype._waitTick = function (snapshot) {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx]; if (!c) return;
    if (!st || !st.do || !snapshot || !st.do.some(function (d) { return d.wait_s; })) { c.waitOn = null; return; }
    var t = snapshot.metadata ? snapshot.metadata.sim_time : 0, W = c.waitOn, now = [readParam(snapshot, 'control_bank_steps').value, readParam(snapshot, 'rhr_hx_fraction').value * 100];
    if (!W || W.idx !== c.idx || t < W.t) { c.waitOn = { idx: c.idx, t: t, v: now, i: null }; return; }
    var was = W.v, d = W.i != null ? st.do[W.i] : null, ch; W.v = now; W.t = t;

    /* a move against the running order can be the answer to another one that is lit (Raise Power 9: INSERT for water that is too hot, while the WITHDRAW wait runs): that one is counted from here on */
    var back = !!d && (now[d.hx ? 1 : 0] - was[d.hx ? 1 : 0]) * W.dir < -0.01, had = W.i;
    if (!d || back) { d = null;
      var on = (this._whenSt && this._whenSt.on) || [], a = c.accsState || [], row = 0; while (row < (st.accs || []).length && a[row] && a[row].met) row++;
      for (var i = 0; i < st.do.length && !d; i++) { var q = st.do[i]; if (i === had || (q.n == null && q.deg == null) || q.rows.indexOf(row) < 0 || (q.when ? !on[i] : c.didOn && c.didOn.on && c.didOn.on[i])) continue;
        var D = q.deg == null ? null : readParam(snapshot, 'tavg_tref_dev_c').value * 1.8, ask = q.deg == null ? q.n : Math.round(q.deg - D); if (!ask) ask = q.deg === 0 && D > 0 ? -1 : 1;
        ch = q.hx ? 1 : 0; if ((now[ch] - was[ch]) * ask > 0.01) { d = q; W.i = i; W.from = was[ch]; W.dir = ask > 0 ? 1 : -1; W.ask = q.hx ? 0 : Math.min(q.deg == null ? 99 : SET_MOST, Math.abs(ask)); W.m = t; W.on = false; W.all = false;
          if (W.tap && W.tap.i !== i) W.tap = null; if (W.tap) { W.ask = W.tap.n; if (W.tap.done >= W.tap.n) W.on = W.all = true; } } }
      if (!d && back) d = st.do[had];
      if (!d) return;
    }
    ch = d.hx ? 1 : 0; if (Math.abs(now[ch] - was[ch]) > 0.01) { W.m = t; if (!W.all) W.on = false; }   // `all`: every tap is in, the rods are on their way: nothing is asked for
    var accel = (snapshot.metadata && snapshot.metadata.time_acceleration) || 1;
    if (W.tap && !d.hx) W.tap.done = Math.max(W.tap.done, Math.min(W.tap.n, Math.floor((now[0] - W.from) * W.dir + 0.01)));   // a held button counts by the steps it moved
    if ((now[ch] - W.from) * W.dir >= W.ask - 0.5 || t - W.m >= WAIT_IDLE_S * accel) W.on = true;
    /* ...and the water: while ΔREF is still on its way to the band and gets there within a plant-minute at its present pace, nothing more is asked for (MEASURED, Raise Power 4: a second set was
     * ordered at -2.7 °F, and ΔREF stood at 0.0 twenty plant-seconds later without it). Three waits at most */
    var need = InstructorLayer.waitOf(st, W.i).wait_s, w0 = this._whenSt, m0 = w0 && w0.mean && w0.mean.tavg_tref_dev_c, off0 = d.deg == null || typeof m0 !== 'number' ? 0 : (d.deg - m0 * 1.8) * W.dir - 1.5, pace0 = ((w0 && w0.pace) || 0) * 1.8 * W.dir;
    if (t - W.m >= need && t - W.m < 3 * need && W.on && off0 > 0 && pace0 * 60 >= off0) return;
    if (t - W.m >= need) { W.i = null; W.on = W.all = false; W.tap = null; var w = this._whenSt; if (w) { w.on = []; w.since = []; w.set = []; } }   // judged afresh: no margin left over from before the taps; how long the rods have been still (`still_s`) goes on
  };
  /* THE SET, COUNTED BY ITS TAPS (2026-12-24, play-test of rc36: 6 of 12 sets were asked for twice). The lit order says its number and counts the presses ("Tap WITHDRAW 4 times: 3 of 4."), and goes
   * out with the last one. Before, the count came from the rods' travel, seconds behind the finger. `waitOn.tap` { i, n, dir, done }: the order lit now; `n` follows ΔREF until the first tap, then stands. */
  InstructorLayer.prototype._tapOrder = function (snapshot, st) {
    var c = this.checklist, W = c.waitOn, a = c.accsState || [], row = 0, on = (this._whenSt && this._whenSt.on) || [], did = (c.didOn && c.didOn.on) || [], T = W.tap, best = -1;
    while (row < (st.accs || []).length && a[row] && a[row].met) row++;
    if (row >= (st.accs || []).length) { W.tap = null; return; }
    st.do.forEach(function (q, i) { if ((q.n == null && q.deg == null) || q.hx || q.rows.indexOf(row) < 0 || (q.when ? !on[i] : did[i])) return; if (best < 0 || (q.fix && !st.do[best].fix)) best = i; });
    if (best < 0) { W.tap = null; return; }
    if (T && T.i === best && T.done > 0) return;
    var d = st.do[best], w = this._whenSt, m = w && w.mean && w.mean.tavg_tref_dev_c, D = d.deg == null ? 0 : (typeof m === 'number' ? m : readParam(snapshot, 'tavg_tref_dev_c').value) * 1.8;
    var x = d.deg == null ? d.n : d.deg - D, n = d.deg == null ? Math.abs(x) : Math.max(1, Math.min(SET_MOST, Math.round(Math.abs(x))));
    if (T && T.i === best && T.dir === (x < 0 ? -1 : 1) && T.n - Math.min(SET_MOST, Math.abs(x)) < 0.8 && Math.min(SET_MOST, Math.abs(x)) - T.n < (w && Math.abs(w.pace || 0) * 1.8 > 0.03 ? 1.8 : 0.8)) return;   // steady on a noisy gauge; while ΔREF moves the number goes up two at a time, not one every few seconds
    W.tap = { i: best, n: n, dir: x < 0 ? -1 : 1, done: 0 };
  };
  /* a tap on the CONTROL rods, when the command comes down (also while paused) */
  InstructorLayer.prototype._tapSeen = function (command) {
    var c = this.checklist, W = c && !c.complete && c.waitOn, T = W && W.idx === c.idx && W.tap, k = +command.steps || 0;
    if (!T || !k || /shutdown/.test(command.group_id || '') || (k > 0 ? 1 : -1) !== T.dir || T.done >= T.n) return;
    T.done = Math.min(T.n, T.done + Math.abs(k));
    if (W.i == null) { W.i = T.i; W.from = W.v[0]; W.dir = T.dir; W.ask = T.n; W.on = W.all = false; }
    W.m = W.t; if (W.i === T.i && T.done >= T.n) W.on = W.all = true;
  };
  InstructorLayer.prototype._doTap = function () { var c = this.checklist, W = c && !c.complete && c.waitOn; if (W && W.idx === c.idx && W.i == null) this._tapOrder(this._lastSnapshot, c.proc.steps[c.idx]); var T = W && W.idx === c.idx && !W.on && W.tap; return T ? { i: T.i, n: T.n, dir: T.dir, done: T.done } : null; };
  /* the entry that counts for order i: itself, else the pace, else an action with `wait_s` that shares a row */
  InstructorLayer.waitOf = function (st, i) { var d = st.do[i], o = d.wait_s ? [d] : st.do.filter(function (q) { return q.wait_s && q.n == null && q.deg == null && q.rows.some(function (r) { return d.rows.indexOf(r) >= 0; }); }); return o[0] || { wait_s: 60 }; };
  InstructorLayer.prototype._doWait = function () {
    var c = this.checklist, W = c && !c.complete && c.waitOn; if (!W || W.idx !== c.idx || W.i == null || !W.on) return null;
    var st = c.proc.steps[c.idx], e = InstructorLayer.waitOf(st, W.i), step = e.wait_s / 12;   // twelve numbers a wait: the card is drawn again only when one changes
    return { i: W.i, k: st.do.indexOf(e), el: Math.min(e.wait_s, Math.floor((W.t - W.m) / step) * step), need: e.wait_s, more: W.t - W.m >= e.wait_s };   // `more`: the count is over and ΔREF is still on its way back by itself (`_waitTick`)
  };
  /* A NUMBER THE CARD WORKS OUT (`num`, RD.CklShort): once a step, so that it does not change while the player types it. In fives: Lower Power 1's check takes 10 ppm either way. The CHECK reads against this same number
   * (`_grade`): against BORON CHEM, which the player's own boron moves, a right 890 lost its tick after 5 plant-minutes and the card asked for 890 with 890 in the box (review of 1.12.0-rc1, 2026-12-24).
   * Worked out again only while the box does not have it and the reading has moved by `again` or more: then the old sum is no longer the rule. Saved (`do_num`); an older save with the tick on takes the number in the box */
  InstructorLayer.prototype._doNum = function () {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], sn = this._lastSnapshot; if (!st || !st.do || !sn || !st.do.some(function (d) { return d.num; })) { this._numSt = null; return null; }
    var key = c.procedure_id + '#' + c.idx, w = this._numSt, rd = function (p) { var v = readParam(sn, p).value; return typeof v === 'number' && isFinite(v) ? v : null; };
    if (!w || w.key !== key || w.c !== c) { w = this._numSt = { key: key, c: c, v: st.do.map(function () { return null; }), at: [] }; }
    if (w.stale === sn) return w.v;   // just loaded: the last snapshot is still the plant from before the load
    st.do.forEach(function (d, i) { if (!d.num) return;
      /* a dose off the box itself ("10 ppm lower"): its own check knows what the box read when the step opened (`drop`), and the card counts from that same reading. Two readings a moment apart asked for a number the check did not take (2026-12-26) */
      var dk = d.num.p !== d.num.box ? -1 : d.rows.filter(function (q) { return (st.accs[q] || {}).drop; })[0], ds = dk >= 0 && (c.accsState || [])[dk];
      if (ds && !ds.met && ds.open != null) { w.v[i] = Math.round(ds.open + d.num.plus); w.at[i] = ds.open; w.adopt = false; return; }
      var r = rd(d.num.p), box = rd(d.num.box), own = box != null && w.v[i] != null && InstructorLayer.numErr(d.num, w.v[i], box) < 0.5;
      if (w.adopt && !(dk >= 0 && !(ds && ds.met))) { if (box != null && r != null) { w.v[i] = box; w.at[i] = r; w.adopt = false; } }
      else if (r != null && (w.v[i] == null || (!own && Math.abs(r - w.at[i]) >= d.num.again))) { w.v[i] = r < d.num.from ? d.num.else : (d.num.step || 5) * Math.round((r + d.num.plus) / (d.num.step || 5)); w.at[i] = r; w.adopt = false; } });
    return w.v;
  };
  /* how far the box is from the card's number: `else` is exact, the sum takes `tol` either way */
  InstructorLayer.numErr = function (num, v, box) { return v === num.else ? Math.abs(box - v) : Math.max(0, Math.abs(box - v) - num.tol); };
  InstructorLayer.prototype._doMet = function () {
    var c = this.checklist, st = c && c.proc && c.proc.steps[c.idx], now = this._shortReads('do', 'until'), k = c && c.didOn && c.didOn.idx === c.idx ? c.didOn.on : [];
    return now && now.map(function (m, i) { return st.do[i].until && st.do[i].until.latch ? !!k[i] : m; });
  };
  InstructorLayer.prototype._doEver = function () { var c = this.checklist; return c && !c.complete && c.didOn && c.didOn.idx === c.idx && c.didOn.ever ? c.didOn.ever.slice() : null; };
  /* A PRESS THAT ONLY OPENS OR CLOSES A LIST OR A WINDOW (`look`, RD.CklShort): the page says which are open (`set_windows`), the step remembers the ones opened. Kept in `checklist.lookOn` { idx, on } as `moreOn` is: a new step starts it empty, a
   * save carries it, a Rewind restores it. It grades nothing. */
  InstructorLayer.prototype.setWindows = function (open) { var was = this._wins || []; this._wins = (open || []).slice(); this._winTick(); return was.join() !== this._wins.join(); };
  InstructorLayer.prototype._winTick = function () {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], W = this._wins || []; if (!st || !st.do || !st.do.some(function (d) { return d.look; })) return;
    var was = c.lookOn && c.lookOn.idx === c.idx ? c.lookOn.on : [];
    c.lookOn = { idx: c.idx, on: st.do.map(function (d, i) { return !!(d.look && d.look.open && (was[i] || W.indexOf(d.look.win) >= 0)); }) };
  };
  InstructorLayer.prototype._doLook = function () {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], W = this._wins || []; if (!st || !st.do || !st.do.some(function (d) { return d.look; })) return null;
    var on = c.lookOn && c.lookOn.idx === c.idx ? c.lookOn.on : [];
    return st.do.map(function (d, i) { return !d.look || (d.look.open ? !!on[i] : W.indexOf(d.look.win) < 0 && st.do.every(function (q, k) { return k >= i || !q.look || !q.look.open || q.look.win !== d.look.win || !!on[k]; })); });
  };
  InstructorLayer.prototype._moreShown = function () { var c = this.checklist; return c && !c.complete && c.moreOn && c.moreOn.idx === c.idx ? c.moreOn.on.slice() : null; };
  /* THE SAME READINGS, STEADIED, for the count of a wait (S.count): one that was in range is out only past its row's `release`, or past WHEN_BAND where the row has none, as a ticked row lets go. MEASURED, Lower Power 5 (2026-12-27):
   * Coolant temp waits at its 557 °F, and read bare the count came and went 11 times. Display only, never saved: a new step, a Rewind or a loaded game starts from the plain reading. */
  InstructorLayer.prototype._rowsIn = function () {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], snapshot = this._lastSnapshot, now = this._shortReads('accs', null), self = this;
    if (!now) { this._inSt = null; return null; }
    var t = snapshot.metadata ? snapshot.metadata.sim_time : 0, w = this._inSt, key = c.procedure_id + '#' + c.idx;
    if (!w || w.key !== key || w.c !== c || t < w.t) w = this._inSt = { key: key, c: c, on: [] };
    w.t = t;
    return st.accs.map(function (e, r) {
      var b = WHEN_BAND[e.p] || 0, far = !now[r] && w.on[r] && (/^[<>]=?$/.test(e.op) ? { v: typeof e.release === 'number' ? e.release : e.v + (/</.test(e.op) ? b : -b) } : e.op === '~' ? { tol: Math.max(e.release_tol || 0, (e.tol != null ? e.tol : 1) + b) } : null);
      return (w.on[r] = now[r] || !!(far && self._grade(snapshot, Object.assign({}, e, far)).met));
    });
  };
  InstructorLayer.prototype._shortReads = function (list, key) {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], self = this, snapshot = this._lastSnapshot;
    if (!st || !st.do || !st[list] || !snapshot) return null;
    return st[list].map(function (d) { var p = key ? d[key] : d; return !!(p && (p.turn ? !(self._whenSt && self._whenSt.low && !self._whenSt.low.up) : self._grade(snapshot, p).met)); });
  };
  /* WHICH RULES OF A SHORT STEP APPLY NOW (an action's `when`, RD.CklShort; 2026-12-24): one true or false an action. Display only, it grades nothing. It reads
   * what the player reads (`readParam`: the gauges and the controls, Hard Rule 1).
   * STEADIED. The gauges carry noise (MEASURED, sigma: ΔREF and AVG COOLANT TEMPERATURE 0.31 °F, REACTOR POWER 0.2 %, PRESSURIZER LEVEL 0.3 %). Read bare, the
   * conditions of Raise Power changed up to 69 times in a plant-minute and those of Hold Power up to 10. A rule comes on when its readings have been true for WHEN_HOLD_S
   * plant-seconds, and goes when one has been back by its margin (WHEN_BAND, 0.5 °F) for as long: at most 3 on the same rides, 5 where the rods reach the top. ΔREF is read as a mean over about 10 plant-seconds (WHEN_MEAN)
   * with a margin of 0.2 °F: with 0.5 °F the rule "below −1.5" stood lit at −0.9 (newcomer, 2026-12-24). What the player sets (LOAD, the
   * boron, the rods) has no margin and no wait: the rule comes and goes at the press. Nothing is saved: a new step, a Rewind or a loaded game starts from the plain reading. */
  var WHEN_BAND = { tavg_tref_dev_c: 0.1, tavg_c: 0.28, power_pct: 0.4, pzr_level_pct: 0.6, mwe_output: 0.5, boron_gap_ppm: 4, tavg_rate_ind_c_per_hr: 3, startup_rate_dpm: 0.02, pressure_mpa: 0.03 }, WHEN_HOLD_S = 3, WHEN_MEAN = { tavg_tref_dev_c: 10 };
  InstructorLayer.WHEN_HOLD_S = WHEN_HOLD_S;
  /* FAST ONLY WITH SLOW RODS (2026-12-25; owner: "a higher time warp but a slow speed rod insertion is still quick but overshoots less"). MEASURED: a held button at MED and 60x tripped the reactor in
   * 4 of 4 rides of Raise Power, at SLOW and 60x in none. A step whose actions ask for SLOW (`slow: true`, RD.CklShort) runs at SLOW_MOST or less while another speed is lit: the service takes the clock
   * down when the other speed is pressed, and again if the rods are moved with it at a higher clock (the watchdog's door, `_watchDrop`). It works with Auto warp off too. With SLOW lit the clock never changes under a held button. */
  InstructorLayer.prototype._slowRods = function (on) {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], sn = this._lastSnapshot, K = RD.CklShort;
    if (!st || !sn || !K || !K.slowAsked(st) || c.awaitingAck) { this._slowSt = null; return; }
    var off = K.capped(st, { do_met: this._doMet(), when_on: on }), w = this._slowSt, g = ((sn.control_state || {}).rod_groups || []).filter(function (x) { return x && x.function === 'control'; })[0];
    if (off && !(w && w.c === c && w.idx === c.idx && w.off && !(g && (g.moving || g.held))) && sn.metadata && sn.metadata.time_acceleration > K.SLOW_MOST && !this._watchDrop) this._watchDrop = { id: 'slow', slow: true, to: K.SLOW_MOST, detail: 'SLOW is not lit' };
    this._slowSt = { c: c, idx: c.idx, off: off };
  };
  /* THE CLOCK WAITS FOR THE HAND (2026-12-26, newcomer: "from in range to -13.3 between two looks"). The moment a rule asks for the rods and no button is held, the clock comes down to SLOW_MOST, once, and the card suggests that speed
   * until the button is up and the reading is where the rule says to stop. It never changes under a held button. MEASURED, Raise Power, 60x against this: a player who looks every 2 s had 11 holds and ΔREF -15 to +11, now 6 and -10 to +5;
   * every 5 s -24, now -11; about 80 s more for the whole part. Making the rule fall due 1.5 °F earlier in place of it doubled the holds and gained nothing; bringing the clock down 1 °F before the limit cost 25 s more and gained nothing */
  InstructorLayer.prototype._lookNow = function (on) {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], sn = this._lastSnapshot, K = RD.CklShort;
    /* a trip block is off and power comes up: 1×, once each time it is lost */
    var blk = !!(st && K && K.blkAsked(st, { when_on: on, awaiting_ack: !!c.awaitingAck })), B = this._blkSt;
    if (blk && !(B && B.c === c && B.idx === c.idx) && sn && sn.metadata && sn.metadata.time_acceleration > 1) this._watchDrop = { id: 'block', slow: true, look: true, press: true, to: 1, detail: st.do[K.blk(st, on)].line };
    this._blkSt = blk ? { c: c, idx: c.idx } : null; if (blk) return;
    if (!st || !sn || !K || !K.is(st) || !(K.slowAsked(st) || st.stand || K.sd(st, on) >= 0) || (c.awaitingAck && !(st.stand && st.stand.lead))) { this._lookSt = null; return; }
    var q = this._lookSt, g = ((sn.control_state || {}).rod_groups || []).filter(function (x) { return x && x.function === 'control'; })[0];
    if (!q || q.c !== c || q.idx !== c.idx) q = this._lookSt = { c: c, idx: c.idx, on: false };
    if (g && (g.moving || g.held)) return;
    var ask = K.handNow(st, { accs: this._accsShown(), do_met: this._doMet(), when_on: on, do_wait: this._doWait(), awaiting_ack: !!c.awaitingAck });
    if (ask && !q.on && sn.metadata && sn.metadata.time_acceleration > K.SLOW_MOST && !this._watchDrop) this._watchDrop = { id: 'look', slow: true, look: true, press: !/old (?:INSERT|WITHDRAW)|[Tt]ap (?:INSERT|WITHDRAW)/.test(ask) && K.owed(st, K.nextRow(st, this._accsShown()), { do_met: this._doMet(), when_on: on }) !== undefined, order: !!st.stand && (!!c.awaitingAck || K.due(st, { accs: c.accsState, do_met: this._doMet(), when_on: on, do_wait: this._doWait() }).length > 0), to: K.SLOW_MOST, detail: ask };
    q.on = !!ask;
  };
  /* `was`: a rule has been due in this step (the "back in range" line) */
  InstructorLayer.prototype._shortWhen = function () {
    var on = this._shortWhenRead(), c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], w = this._whenSt;
    this._slowRods(on); this._lookNow(on);
    if (on && w && st && RD.CklShort && RD.CklShort.band(st) && RD.CklShort.ruleOn(st, { accs: c.accsState, when_on: on, awaiting_ack: !!c.awaitingAck })) w.was = true;
    return on;
  };
  InstructorLayer.prototype._standSay = function () { return (this._whenSt && this._whenSt.stand) || null; };
  InstructorLayer.prototype._bandOut = function () { return !!(this._whenSt && this._whenSt.out); };
  InstructorLayer.prototype._whenWas = function () { return !!(this._whenSt && this._whenSt.was); };
  /* the number of parameter p was set as the step asks, once in this step */
  InstructorLayer.prototype._typedOnce = function (st, p) { var o = this.checklist.didOn, i = this.checklist.idx; return !!(o && o.idx === i && o.ever) && st.do.some(function (x, k) { return x.until && x.until.p === p && o.ever[k]; }); };
  /* Load reads less than the step asks for, and it is the number the player typed last (`loadSaid`, saved as `load_said`; an older save has none, and the plant is taken to have done it, as before) */
  InstructorLayer.prototype._loadLowered = function (st, sn) {
    var said = this.checklist.loadSaid, v = readParam(sn, 'load_cmd_mwe').value, a = st.do.filter(function (d) { return d.until && !d.fix && d.until.p === 'load_cmd_mwe'; })[0];
    return !!(a && typeof said === 'number' && typeof v === 'number' && v < a.until.v - 0.5 && Math.abs(v - said) < 0.5);
  };
  InstructorLayer.prototype._shortWhenRead = function () {
    var c = this.checklist, st = c && !c.complete && c.proc.steps[c.idx], snapshot = this._lastSnapshot, self = this;
    if (!st || !st.do || !snapshot || !(st.stand || st.do.some(function (d) { return d.when; }))) { this._whenSt = null; return null; }
    var t = snapshot.metadata ? snapshot.metadata.sim_time : 0, w = this._whenSt, key = c.procedure_id + '#' + c.idx;
    if (!w || w.key !== key || w.c !== c || t < w.t) w = this._whenSt = { key: key, c: c, on: [], since: [], set: [], mean: {} };
    Object.keys(WHEN_MEAN).forEach(function (p) { var r = readParam(snapshot, p).value; w.mean[p] = typeof w.mean[p] !== 'number' || typeof r !== 'number' ? r : r + (w.mean[p] - r) * Math.exp(-(t - w.t) / WHEN_MEAN[p]); });
    /* how fast ΔREF moves, °C a plant-second, over the last 20 */
    var H = w.hist || (w.hist = []); H.push([t, w.mean.tavg_tref_dev_c]); while (H.length > 2 && t - H[1][0] >= 20) H.shift(); w.pace = t - H[0][0] >= 10 ? (H[H.length - 1][1] - H[0][1]) / (t - H[0][0]) : 0;
    w.t = t; var bank = readParam(snapshot, 'control_bank_steps').value; if (w.bankT == null || bank !== w.bank) { w.bank = bank; w.bankT = t; }
    this._standNow(st, snapshot, w, t);
    return st.do.map(function (d, i) {
      if (!d.when) return false;
      /* the player put Load lower, the plant did not (play test of 1.12.0-rc7: Load back from 100 to 90, and the card said "The plant lowered Load"): neither that line nor INSERT, the number is asked for again */
      if (d.after_done === 'load_cmd_mwe' && self._loadLowered(st, snapshot)) { w.on[i] = false; w.since[i] = null; return false; }
      if (d.after_done && !self._typedOnce(st, d.after_done)) { w.on[i] = false; w.since[i] = null; return false; }   // `after_done`: the number was there once in this step, so something took it away
      if (d.still_s && t - w.bankT < d.still_s) { w.on[i] = false; w.since[i] = null; return false; }   // `still_s`: the rate swings with every tap, so the rule waits until the rods have been still (startup 11)
      if (d.after_s && (c.enterT == null || t - c.enterT < d.after_s)) { w.on[i] = false; w.since[i] = null; return false; }   // `after_s`: a gauge that lags says nothing about this step before then (COOLDOWN RATE, 10 plant-minutes)
      /* A HELD ROD RULE GOES OUT WITH THE TILE (2026-12-26). At 1x the mean is 10 to 15 real seconds behind it: MEASURED in the browser, "hold WITHDRAW until it reads above +3.0" stood lit over a tile that read +3.1, and a player who does the lit line pressed 16 times for nothing */
      var hq = d.hold && w.on[i] ? [].concat(d.when).filter(function (q) { return q.off != null; })[0] : null, hv = hq && readParam(snapshot, hq.p).value;
      if (hq && typeof hv === 'number' && (/</.test(hq.op) ? hv >= hq.off : hv <= hq.off)) { w.on[i] = false; w.since[i] = null; if (hq.p in w.mean) w.mean[hq.p] = hv; if (w.out) { w.out = w.outOn = false; w.outT = null; } return false; }
      var was = !!w.on[i], set = true, all = true;   // `set`: what the player sets; `all`: with the gauges
      [].concat(d.when).forEach(function (q) {
        var v = q.p in w.mean ? w.mean[q.p] : readParam(snapshot, q.p).value, b = WHEN_BAND[q.p];
        if (was && q.off != null) q = Object.assign({}, q, { v: q.off });   // `off`: the reading the rule tells the player to stop at. It stays lit until then
        else if (was && b) q = Object.assign({}, q, q.op === '~' ? { tol: (q.tol != null ? q.tol : 1) + b } : { v: q.v + (/</.test(q.op) ? b : -b) });
        if (self._predMet(v, q)) return; all = false; if (!b) set = false;
      });
      if (d.turn && !self._turned(w, d, t)) all = false;
      var pressed = set !== w.set[i]; w.set[i] = set;   // also true on the first look
      if (pressed) { w.on[i] = all; w.since[i] = null; }
      else if (all === was) w.since[i] = null;
      else if (w.since[i] == null) w.since[i] = t;
      else if (t - w.since[i] >= WHEN_HOLD_S) { w.on[i] = all; w.since[i] = null; }
      return w.on[i];
    });
  };
  /* THE STANDING ORDER'S OWN READING (`stand`, RD.CklShort; owner, 2026-12-26), judged by itself, apart from its lines (critic, 2026-12-25: a `fix` that comes first puts the lines out, and the card said "in range" at -9 °F). `out`: past a limit, with the
   * mean, margin and time of the rules. `soon`: inside, and at the pace of the last plant-minute past it in two, or past `near` where the order has one (Startup rate jumps with every step of the rods). Nothing is `soon` until the rods have been still
   * a plant-minute: a held button moves the reading as the player wants it. `from`, `after_s`: not begun. `hi_from`, `hi_done`, `hi_to`: from which reading, once which number was typed, up to which check the upper limit counts */
  /* SOON_KEEP: the word "Rising toward +7.0" goes out when the forecast has been clear for that long (play-test, 2026-12-27: it changed with "In range" on the noise of the gauge). MEASURED, seeds 42 7 1 2 3, Startup Part 3 and Hold Power: 176 changes between the two words, 78 of them within a plant-minute (one second at 60×); now 118 and 28 */
  var SOON_AHEAD = 120, SOON_OVER = 60, SOON_KEEP = 120;
  InstructorLayer.SOON_KEEP = SOON_KEEP;
  InstructorLayer.prototype._standNow = function (st, sn, w, t) {
    w.out = null; w.stand = null; var o = st.stand, c = this.checklist; if (!o) return; var self = this, q = o.out, met = function (p) { return !p || self._grade(sn, p).met; };
    if (!met(o.from) || (o.after_s && (c.enterT == null || t - c.enterT < o.after_s))) { w.outOn = null; w.trend = null; w.stand = { s: 'idle' }; return; }
    var v = q.p in w.mean ? w.mean[q.p] : readParam(sn, q.p).value, m = WHEN_BAND[q.p] || 0, row = RD.CklShort.nextRow(st, c.accsState), top = met(o.hi_from) && (!o.hi_done || this._typedOnce(st, o.hi_done)) && !(o.hi_to != null && row > o.hi_to); if (typeof v !== 'number') return;
    var past = function (x, k) { return q.lo != null && x < q.lo + k ? 'lo' : top && q.hi != null && x > q.hi - k ? 'hi' : ''; }, now = past(v, w.outOn ? m : 0);
    if (top !== w.top) { w.top = top; w.outOn = null; now = past(v, 0); }   // the upper limit counts from now on, or no more: judged afresh
    if (w.outOn == null || !!now === w.outOn) { w.outOn = !!now; w.outT = null; } else if (w.outT == null) w.outT = t; else if (t - w.outT >= WHEN_HOLD_S) { w.outOn = !!now; w.outT = null; }
    w.out = w.outOn; var T = w.trend && w.trend.bankT === w.bankT ? w.trend : (w.trend = { bankT: w.bankT, h: [], side: '', since: null });
    T.h.push([t, v]); while (T.h.length > 2 && t - T.h[1][0] >= SOON_OVER) T.h.shift();
    var n = T.h.length >> 1, mid = function (a) { var x = 0, y = 0; a.forEach(function (e) { x += e[0]; y += e[1]; }); return [x / a.length, y / a.length]; }, side = '';
    if (!w.out && o.near) side = o.near.hi != null && v > o.near.hi - (T.side ? 2 * m : 0) ? 'hi' : '';
    else if (!w.out && t - T.h[0][0] >= SOON_OVER / 2) { var a = mid(T.h.slice(0, n)), b = mid(T.h.slice(n)); side = past(v + (b[1] - a[1]) / Math.max(1, b[0] - a[0]) * SOON_AHEAD * (T.side ? 1.3 : 1), 0);
      if (side && q.lo != null && q.hi != null && (v > (q.lo + q.hi) / 2) !== (side === 'hi')) side = ''; }   // still in the far half: the last of a pull on the rods, not a way out
    /* a reading a quarter of the range or more away from the limit is no flicker: the word goes at once */
    var lim = T.side === 'lo' ? q.lo : q.hi, far = q.lo != null && q.hi != null && Math.abs(v - lim) > (q.hi - q.lo) / 4;
    if (side === T.side) T.since = null; else if (T.since == null) T.since = t; else if (t - T.since >= (side || far ? WHEN_HOLD_S : InstructorLayer.SOON_KEEP)) { T.side = side; T.since = null; }
    /* THE WORD SAYS WHERE THE READING IS, also while the upper limit has no line of its own yet (`hi_from`, `hi_done`, `hi_to`: the Load comes first). Gauntlet, 1.12.0-rc7: "In range" in green at ΔREF +12.0 beside "between 0.0 and +7.0" */
    var high = !top && q.hi != null && v > q.hi - (w.hiOn ? m : 0); if (high === !!w.hiOn) w.hiT = null; else if (w.hiT == null) w.hiT = t; else if (t - w.hiT >= WHEN_HOLD_S) { w.hiOn = high; w.hiT = null; } if (top) w.hiOn = false;
    w.stand = !w.out && w.hiOn ? { s: 'out', side: 'hi' } : w.out ? { s: 'out', side: now || (w.stand0 || 'lo') } : T.side ? { s: 'soon', side: T.side } : { s: 'in' }; if (now) w.stand0 = now;
    /* A STEP THAT OPENS AT THE LIMIT (newcomer, 2026-12-28, A Day on the Grid 7: "In range" in green over ΔREF -5.1). One noisy reading is all the step has, and no trend yet: for the first half minute, within three margins of a limit, the word says where the reading stands */
    if (w.stand.s === 'in' && c.enterT != null && t - c.enterT < SOON_OVER / 2) {
      /* `close`: at the first look at once, later after WHEN_HOLD_S. It stays until the half minute is over or the reading is six margins away: raw Coolant temp has no mean, and the word changed 44 times in 30 s at the edge (critic, 2026-12-28, Lower Power 5) */
      var by = past(v, 3 * m);
      if (w.close === undefined) w.close = by;
      else if (w.close) { if (w.close === 'lo' ? v >= q.lo + 6 * m : v <= q.hi - 6 * m) w.close = ''; }
      else if (!by) w.closeT = null; else if (w.closeT == null) w.closeT = t; else if (t - w.closeT >= WHEN_HOLD_S) { w.close = by; w.closeT = null; }
      if (w.close) w.stand = { s: 'soon', side: w.close, close: true };
    }
  };
  /* `turn: true` ON A ROD RULE (2026-12-24, play-test of rc36): after a load increase ΔREF falls for minutes and comes back by itself, so "below -1.5, tap WITHDRAW" says nothing while it
   * falls. MEASURED, Raise Power 4 with no taps: -7 °F at 90 s, -14.8 at 199 s, back in the band by 420 s; obeying the rule on the way down cost 16 to 21 taps. ΔREF has turned when its mean stands
   * TURN_F above its lowest, or has made no new low for TURN_S plant-seconds. Counted afresh each time ΔREF goes below the rule's number. */
  var TURN_C = 0.28, TURN_S = 60;
  InstructorLayer.prototype._turned = function (w, d, t) {
    var q = [].concat(d.when).filter(function (x) { return x.p in WHEN_MEAN; })[0], v = q && w.mean[q.p], W = this.checklist.waitOn, L = w.low;
    if (!L && W && W.idx === this.checklist.idx && W.low && t >= W.low.t && t - W.low.t < TURN_S) L = w.low = Object.assign({}, W.low);   // a loaded game goes on where it was
    /* a new LOAD starts ΔREF falling afresh: a low from before it says nothing (MEASURED, 150 s cold before LOAD was typed: WITHDRAW lit at −5.3 °F with ΔREF still falling to −9.1) */
    var ld = readParam(this._lastSnapshot, 'load_cmd_mwe').value; if (L && L.ld != null && L.ld !== ld) L = w.low = null;
    if (typeof v !== 'number') return true;
    if (v > q.v + WHEN_BAND[q.p]) { w.low = null; if (W) W.low = null; return true; }
    if (!L) { if (v < q.v) w.low = { v: v, t: t, up: false, ld: ld }; if (W) W.low = w.low; return false; }
    if (v < L.v - 0.06) { L.v = v; L.t = t; }
    if (v >= L.v + TURN_C || t - L.t >= TURN_S) L.up = true;
    if (L.up) L.t = t; if (W) W.low = L;
    return L.up;
  };
  InstructorLayer.prototype._grade = function (snapshot, pred) {
    var r = readParam(snapshot, pred.p), nv = pred.num && this._doNum && this._doNum();
    if (nv) { var c = this.checklist, k = c.proc.steps[c.idx].do.map(function (d) { return !!d.num; }).indexOf(true), box = k >= 0 && nv[k] != null ? readParam(snapshot, c.proc.steps[c.idx].do[k].num.box).value : null; if (typeof box === 'number') r.value = InstructorLayer.numErr(c.proc.steps[c.idx].do[k].num, nv[k], box); }   // the card's own number, not the moving reading
    // `value` rides along for consumers that display the reading (#395's
    // precondition banner); met/graded_by callers are unaffected.
    return { met: this._predMet(r.value, pred), graded_by: r.graded_by, value: r.value };
  };

  /* ==================================================================================
   * A CASUALTY THE PLAYER INJECTED ON PURPOSE STANDS ITS OWN ROWS DOWN
   * *(OWNER RULING, 2026-09-19: "A", on #788/#773)*.
   *
   * THE RULE: a walkthrough step may stand an acceptance row down because the player
   * DELIBERATELY INJECTED A NAMED CASUALTY on the channel that row grades.
   *
   * WHY THIS IS NOT THE FAIL-OPEN #773 REJECTED, and the distinction is the whole
   * design. A fail-open says *"you are done because your meter died"* and fires on ANY
   * cause — a lag, a range floor, a channel that never published, a failure the player
   * did not choose. This fires ONLY on the player's own declared action: *"you broke this
   * on purpose, so this observation is void."* It reads `snapshot.active_failures`, which
   * is the INJECTION RECORD — a list of ids the operator (or an authored `inject`) sent
   * down — and never `true_state`. HARD RULE 1 IS UNTOUCHED: nothing here consults plant
   * truth to decide whether a row stands, and a gauge that is merely lying, lagging or
   * railed is still graded exactly as before.
   *
   * THE SCOPE IS THE NAMED PATH, AND THAT IS THE RULING'S OWN BOUNDARY. `inject_failure
   * {failure_id}` publishes `active_failures = [{id, severity}]`; the raw advanced-panel
   * `set_instrument_failure {instrument_id, mode}` publishes NOTHING (measured, #788
   * §2ag.7 — the engine knows, the snapshot does not). So a channel broken from the
   * advanced panel is NOT relieved here, deliberately: extending the publication also
   * decides what M5's new-failure attention stop does when a player breaks a gauge, which
   * is a separate decision and was left out of scope.
   *
   * THE DERIVED-CHANNEL HALF IS THE HARD ONE, and a name match closes none of it. The
   * TMI-2 leg's four SUBCOOLING MARGIN rows grade `subcooling_margin`, which is built
   * inside the instrument layer out of indicated pressure, T-avg and core-exit temperature
   * — so `tavg_sensor_failure` kills them though their channel is not `tavg`, and one of
   * them (step 19) was an unrecorded soft lock. The relation is therefore taken from
   * `RD.PWRInstruments.DERIVED_FROM`, which is declared in the file that COMPUTES those
   * channels and re-discovered by perturbation in `run_checklist_pwr2.js` §2ah.1 — not a
   * list kept here, which is the shape that certifies a map instead of a plant.
   *
   * IT IS RE-EVALUATED EVERY TICK AND NEVER LATCHED. `clear_failure` empties
   * `active_failures`, the row comes straight back, and the step owes its own criterion
   * again. Latching it would be the `implied_by` latch bug in a new place.
   *
   * WHAT IT DOES NOT TOUCH: `precond` (a leg's ENTRY gate — standing it down would let a
   * player start a leg the plant is not lined up for), `overtaken` (a plant condition, not
   * an acceptance) and the outcome guard. */
  InstructorLayer.prototype._casualtyChannels = function (snapshot) {
    var af = (snapshot && snapshot.active_failures) || [];
    var plant = (snapshot && snapshot.metadata && snapshot.metadata.plant_id) || '';
    var sig = plant + '::' + af.map(function (f) { return f && f.id; }).join('|');
    if (this._voidSig === sig && this._voidMap) return this._voidMap;
    /* THE CATALOG IS THE CONTROL LAYER'S OWN (`config.failures`), not a copy: it is what
     * says which ids are `type:'instrument'` and which channel each one holds. Reached
     * through `this.below`, the layer this one is constructed over — the same downward
     * reference `_checklistFire` already uses to place a failure. */
    var cat = (this.below && this.below.config && this.below.config.failures) || {};
    var direct = {}, any = false;
    for (var i = 0; i < af.length; i++) {
      var def = af[i] && cat[af[i].id];
      if (!def || def.type !== 'instrument' || !def.instrument_id) continue;
      direct[def.instrument_id] = def.display || af[i].id;
      any = true;
    }
    var out = {}, k;
    for (k in direct) out[k] = direct[k];
    if (any) {
      var dmap = (RD.PWRInstruments && RD.PWRInstruments.DERIVED_FROM) || {};
      /* ONE FORWARD PASS IS ENOUGH and the gate says so: no channel in DERIVED_FROM is
       * itself an input to another (§2ah.1 asserts the relation is one level deep), so a
       * chain cannot hide behind a single sweep the way `implied_by`'s can. */
      for (var chan in dmap) {
        if (out[chan]) continue;
        var ins = dmap[chan];
        for (var j = 0; j < ins.length; j++) {
          if (direct[ins[j]]) { out[chan] = direct[ins[j]]; break; }
        }
      }
    }
    this._voidSig = sig; this._voidMap = out;
    return out;
  };

  /* null, or the DISPLAY NAME of the casualty the player injected that took this row's
   * gauge out — the string the card shows them, so the void is never silent. */
  InstructorLayer.prototype._predVoided = function (snapshot, pred) {
    if (!pred || !pred.p || !snapshot) return null;
    var af = snapshot.active_failures;
    if (!af || !af.length) return null;            // the healthy plant: never, for any row
    var map = this._casualtyChannels(snapshot);
    var plant = (snapshot.metadata && snapshot.metadata.plant_id) || null;
    var pm = plant ? PARAM_INSTRUMENT[plant] : null;
    var iid = pm ? pm[pred.p] : null;
    if (!iid || !map[iid]) return null;
    /* AND THE ROW MUST ACTUALLY BE GRADED OFF THAT GAUGE. A param that falls through to
     * `true_state` — because the channel is absent from this plant's broadcast — is not
     * affected by any instrument casualty, so voiding it would be the fail-open shape on
     * a row the failure never touched. Asked of `readParam`, the one resolver, rather
     * than re-derived here. */
    if (readParam(snapshot, pred.p).graded_by !== 'instrument') return null;
    return map[iid];
  };

  /* THE STEADINESS EVALUATOR (#755) — ONE implementation, two callers. The live runtimes reach
   * it through `_gradeOne` / `_gradeAccs` below with a per-step bag; `test/procedures_harness.js`
   * (the replay) calls this static directly with a bag of its own, for the same reason `pv()`
   * there calls `paramValue` — a second sampler of the same claim is worse than none (#605).
   *
   * `bag` is opaque per-predicate state, reset by the caller when the step changes. Call it once
   * per broadcast with the live snapshot: it samples, prunes and returns the verdict together.
   * `{met, drift, value, graded_by, covered, n}` — `drift` is null until the window is covered. */
  InstructorLayer.gradeSteady = function (bag, snapshot, pred) {
    var r = readParam(snapshot, pred.p);
    var t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
    var W = (pred.window > 0) ? pred.window : STEADY_WINDOW_S;
    var out = { met: false, drift: null, value: r.value, graded_by: r.graded_by, covered: false, n: 0 };
    if (!bag.s) bag.s = [];
    var s = bag.s;
    if (t == null || !isFinite(t) || typeof r.value !== 'number' || !isFinite(r.value)) return out;
    /* THE CLOCK WENT BACKWARDS — a Rewind, a restored save, a re-selected plant. The ring
     * describes a plant that no longer exists, so it starts again; the step then owes its
     * window afresh, which is the conservative direction. */
    if (s.length && t < s[s.length - 1].t) { s.length = 0; bag.held = false; }
    var gap = Math.max(0.05, W / 120);          // ~120 samples per window at 1x; cheap at 60x
    if (!s.length || t - s[s.length - 1].t >= gap) s.push({ t: t, v: r.value });
    // keep exactly one sample at or before the window's trailing edge, so `covered` is honest
    while (s.length > 1 && t - s[1].t > W) s.shift();
    out.n = s.length;
    out.covered = s.length > 1 && (t - s[0].t) >= W;
    if (!out.covered) { bag.held = false; return out; }
    var tm = t - W / 2, a = 0, na = 0, b = 0, nb = 0;
    for (var i = 0; i < s.length; i++) {
      if (t - s[i].t > W) continue;             // the one sample outside the window
      if (s[i].t < tm) { a += s[i].v; na++; } else { b += s[i].v; nb++; }
    }
    var lo, hi;
    if (na >= 2 && nb >= 2) { lo = a / na; hi = b / nb; }
    else {
      /* A WINDOW TOO THIN TO HALVE — the WARP tier, where one broadcast can be minutes of plant.
       * Fall back to the ends of the COVERED SPAN, which is at least `window` long, so the change
       * it measures is an over-read of the change across the window: conservative, never a false
       * accept, and it cannot soft-lock a step the way "never met" would. */
      lo = s[0].v; hi = s[s.length - 1].v;
    }
    var mid = Math.abs((lo + hi) / 2);
    out.drift = mid > 1e-9 ? Math.abs(hi - lo) / mid : Math.abs(hi - lo);
    out.met = out.drift <= (bag.held ? pred.v * STEADY_RELEASE_K : pred.v);   // hysteresis, above
    bag.held = out.met;
    return out;
  };

  /* THE "IT HAS STOPPED MOVING" EVALUATOR (#761) — ONE implementation, the same two callers as
   * `gradeSteady`, for the same reason (#605: a second sampler of the same claim is worse than
   * none). `bag` is opaque per-predicate state, cleared by the caller when the step changes.
   * `{met, still, value, graded_by}` — `still` is the seconds the reading has been unchanged. */
  InstructorLayer.gradeStopped = function (bag, snapshot, pred) {
    var r = readParam(snapshot, pred.p);
    var t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
    var need = (pred.v > 0) ? pred.v : STOPPED_DEFAULT_S;
    var out = { met: false, still: null, value: r.value, graded_by: r.graded_by };
    /* NOTHING TO READ is never "stopped". A channel that does not publish would otherwise sit
     * unchanged at `undefined` for ever and read as a control at rest — a check that can only
     * pass. The bag is cleared too, so the quiet clock restarts when the channel comes back. */
    if (t == null || !isFinite(t) || typeof r.value !== 'number' || !isFinite(r.value)) {
      bag.last = null; bag.since = null; return out;
    }
    /* THE CLOCK WENT BACKWARDS — a Rewind, a restored save, a re-selected plant. Same rule as
     * `gradeSteady`: the bag describes a plant that no longer exists, so the quiet time starts
     * again and the step owes `v` afresh, which is the conservative direction. */
    if (bag.t != null && t < bag.t) { bag.last = null; bag.since = null; }
    bag.t = t;
    /* A ROD BANK IN MOTION IS NOT STOPPED, WHATEVER ITS STEP COUNTER SAYS (layman pass 2, 2026-09-24,
     * #653). `steps` is the ROUNDED position: one SLOW step is ~8 plant-s of travel and the counter
     * flips only at the half-step, so for ~4 s after a tap the bank is moving and `steps` has not
     * changed. Measured on `pwr_startup` step 9 at 1x, bank 207 still for 300 s, one tap: the
     * 300 s `stopped` row stayed met, the pull's rate spike met the rate row, and the step sat
     * awaiting Continue 0.6 s after the tap, rod still moving, for 32 ticks. The group's own
     * `moving` flag is the motion; restart the quiet clock on it. */
    /* `at` (2026-12-28, #529): a control left alone at ANOTHER value is not the step done. "Load left at 50 MW" ticked after 32 plant-minutes at 70. Within 0.5; the time starts again when it comes there */
    if (typeof pred.at === 'number' && !(Math.abs(r.value - pred.at) <= 0.5)) { bag.last = null; bag.since = null; out.still = 0; return out; }
    if (bag.last == null || r.value !== bag.last || rodMoving(snapshot, pred.p)) { bag.last = r.value; bag.since = t; }
    out.still = t - bag.since;
    out.met = out.still >= need;
    return out;
  };

  /* A RELATIONSHIP, GRADED — `op: 'moves'` (OWNER RULING, 2026-10-14: walkthroughs grade one plant
   * RELATIONSHIP each; plan inbox/670_redesign/relations_plan.md).
   *
   * `{ p, op:'moves', dir:'up'|'down', v, window (plant seconds), with:{p, dir, v} | {p, op, v} }` —
   * over the trailing `window` plant-seconds `p` moved at least `v` in `dir`, AND the `with`
   * channel moved its way by `with.v` (`with.dir`), or its CURRENT reading meets `with.op`/`with.v`
   * (`> < >= <=`). `v` is an absolute change in the channel's own unit (instrument unit where
   * PARAM_INSTRUMENT maps it, so the number is what the board draws).
   *
   * THE WINDOW MUST FILL (like `steady`): the ring is cleared when the step changes (caller) and
   * when the clock goes back, and nothing can be met until a sample at or before the trailing
   * edge exists, so it cannot tick on entry. The change is current reading minus the value AT
   * the trailing edge (linear interpolation between the two bracketing samples, so a WARP
   * broadcast that spans minutes is not over-read).
   *
   * IT LATCHES, unlike `steady`/`stopped`: "p moved with q" is a "you saw it happen" claim, true
   * afterwards. THE SUBTLETY: `_gradeAccs` treats every BAG_OPS member as a re-grading hold unless
   * it opts out, and `_gradeOne` (the single-`acc` path) never latches. So the latch lives HERE, in
   * the bag: once met on ACC_STABLE_N distinct plant instants (one noisy sample cannot latch it),
   * `met` stays true until the bag is cleared; `_gradeAccs` also exempts `moves` from `holds`.
   * Distinct instants: a paused broadcast repeats the same sim time and counts once. */
  /* The instrument channel `readParam` grades `p` on for this snapshot, or null when it grades true state / the
   * control state. The walkthrough card's pair row (ui/app.js cklPairSeries) reads a graded `moves` channel on this
   * same side, so the two numbers on the card are the ones the row ticks on (heatup step 11 review, 2026-10-15). */
  InstructorLayer.gradedInstrument = function (snapshot, p) {
    var r = readParam(snapshot, p);
    if (!r || r.graded_by !== 'instrument') return null;
    var plant = (snapshot.metadata && snapshot.metadata.plant_id) || null, map = plant ? PARAM_INSTRUMENT[plant] : null;
    return map && map[p] ? map[p] : null;
  };
  InstructorLayer.movesLegal = function (pred) {
    if (!pred || pred.op !== 'moves') return 'not a moves predicate';
    if (!pred.p) return 'no p';
    if (pred.dir !== 'up' && pred.dir !== 'down') return 'dir must be up or down';
    if (!(pred.v > 0)) return 'v must be > 0';
    if (!(pred.window > 0)) return 'window (plant s) is required';
    var w = pred.with;
    if (!w || !w.p) return 'with.p is required';
    if (w.dir !== undefined) {
      if (w.dir !== 'up' && w.dir !== 'down') return 'with.dir must be up or down';
      if (!(w.v > 0)) return 'with.v must be > 0';
    } else {
      if (['>', '<', '>=', '<='].indexOf(w.op) < 0) return 'with needs dir, or op in > < >= <=';
      if (typeof w.v !== 'number' || !isFinite(w.v)) return 'with.v must be a number';
    }
    return null;
  };
  InstructorLayer.gradeMoves = function (bag, snapshot, pred) {
    var r = readParam(snapshot, pred.p);
    var w = pred.with, rw = w ? readParam(snapshot, w.p) : null;
    var t = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
    var W = pred.window;
    var out = { met: false, value: r.value, graded_by: r.graded_by, covered: false, n: 0,
                delta: null, with_delta: null, with_value: rw ? rw.value : null };
    if (!bag.s) bag.s = [];
    var s = bag.s;
    if (!(W > 0) || (pred.dir !== 'up' && pred.dir !== 'down')) return out;
    if (t == null || !isFinite(t) || typeof r.value !== 'number' || !isFinite(r.value)) return out;
    if (rw && (typeof rw.value !== 'number' || !isFinite(rw.value))) return out;
    if (s.length && t < s[s.length - 1].t) { s.length = 0; bag.latched = false; bag.run = 0; bag.runT = null; }
    if (bag.latched) { out.met = true; out.latched = true; return out; }
    var gap = Math.max(0.05, W / 120);
    if (!s.length || t - s[s.length - 1].t >= gap) s.push({ t: t, v: r.value, w: rw ? rw.value : 0 });
    while (s.length > 1 && t - s[1].t > W) s.shift();
    out.n = s.length;
    out.covered = s.length > 1 && (t - s[0].t) >= W;
    if (!out.covered) { bag.run = 0; return out; }
    /* the value AT the trailing edge: interpolate between the last sample at/before it and the next */
    var te = t - W, i0 = 0;
    for (var i = 0; i < s.length; i++) if (s[i].t <= te) i0 = i;
    var a = s[i0], b = s[Math.min(i0 + 1, s.length - 1)];
    var f = (b.t > a.t) ? Math.min(1, Math.max(0, (te - a.t) / (b.t - a.t))) : 0;
    var v0 = a.v + (b.v - a.v) * f, w0 = a.w + (b.w - a.w) * f;
    var sgn = pred.dir === 'up' ? 1 : -1;
    out.delta = sgn * (r.value - v0);
    var main = out.delta >= pred.v;
    var other = true;
    if (w) {
      if (w.dir !== undefined) {
        out.with_delta = (w.dir === 'up' ? 1 : -1) * (rw.value - w0);
        other = out.with_delta >= w.v;
      } else {
        switch (w.op) {
          case '>': other = rw.value > w.v; break;
          case '<': other = rw.value < w.v; break;
          case '>=': other = rw.value >= w.v; break;
          case '<=': other = rw.value <= w.v; break;
          default: other = false;
        }
      }
    }
    var ok = main && other;
    if (ok) {
      if (bag.runT !== t) { bag.run = (bag.run || 0) + 1; bag.runT = t; }
    } else { bag.run = 0; bag.runT = null; }
    if ((bag.run || 0) >= ACC_STABLE_N) bag.latched = true;
    out.met = !!bag.latched;
    out.latched = !!bag.latched;
    return out;
  };

  /* Is this param read off the OPERATOR'S OWN CONTROL STATE (exact, quantized, no instrument in
   * the path) rather than off a gauge? Derived from the same three maps `readParam` dispatches
   * on — never a hand-kept second list, which is the shape that certifies a map instead of a
   * plant. `op: 'stopped'` is legal only on these; `run_checklist_pwr2` §2aa is the gate. */
  InstructorLayer.isControlParam = function (p) {
    return !!(ROD_PARAMS[p] || CTL_PARAMS[p] || RPS_BLOCK_PARAMS[p]);
  };

  /* Grade ONE predicate for a runtime holder (checklist / follow), routing a BAGGED op
   * (`steady`, `stopped`) to the holder's own per-step bag. Every other op is stateless and
   * goes straight to `_grade`. */
  InstructorLayer.prototype._gradeOne = function (holder, snapshot, pred, key) {
    if (!pred || !BAG_OPS[pred.op]) return this._grade(snapshot, pred);
    if (!holder.predBags) holder.predBags = {};
    if (!holder.predBags[key]) holder.predBags[key] = { s: [] };
    return InstructorLayer.gradeBagged(holder.predBags[key], snapshot, pred);
  };

  // #715 — re-grades a leg's optional `outcome_guard` (same {p,op,v[,tol]} shape as
  // `precond`/`accs`) against the LIVE snapshot. No guard authored → unaffected (true).
  // Instrument-first via `_grade`, same as every other predicate in this file (HR1).
  InstructorLayer.prototype._gradeOutcomeGuard = function (proc) {
    var g = proc && proc.outcome_guard;
    if (!g || !g.length) return true;
    var snap = this._lastSnapshot;
    if (!snap) return true;   // nothing graded yet — do not manufacture a false negative
    for (var i = 0; i < g.length; i++) {
      if (!this._grade(snap, g[i]).met) return false;
    }
    return true;
  };

  // Same op vocabulary as the manual/harness: > < >= <= ~ (within tol).
  InstructorLayer.prototype._predMet = function (v, c) {
    if (v === undefined || v === null) return false;
    switch (c.op) {
      case '>':  return v > c.v;
      case '<':  return v < c.v;
      case '>=': return v >= c.v;
      case '<=': return v <= c.v;
      case '~':  return Math.abs(v - c.v) <= (c.tol != null ? c.tol : 1);
      default:   return false;
    }
  };

  // ============================================================ command path (HR5)
  // Operator commands descend through here. Free-play: forward the SAME object,
  // unaltered, and return what the layer below returns (placeholder contract).
  InstructorLayer.prototype.handleCommand = function (command) {
    // Instructor-internal commands — consumed here, never forwarded below (they
    // are not plant commands and would only be an M4 error).
    if (command && command.action === 'instructor_continue') {
      /* A NAMED chat button (#811, OWNER RULING 2026-10-09 "do 1,2": "Show me", "Carry on") sends
       * `button: '<id>'` and satisfies only a `manual` trigger naming that id; a plain Continue /
       * Ready (no id) satisfies only an unnamed one. So a stray second Ready click can never be
       * taken as "Show me", and a Show me never advances a beat waiting on Ready. */
      this._continueRequested = (typeof command.button === 'string' && command.button) ? command.button : true;
      return null;
    }
    if (command && command.action === 'instructor_leave') {   // the "Dismiss" button on the Instructor's message
      this._ruleLeave(command.id);
      return null;
    }
    if (command && command.action === 'instructor_interact') {
      return this._handleInteract(command);
    }
    if (command && command.action === 'follow_nav' && this.mode === 'follow') {
      return this._handleFollowNav(command);
    }

    // Checklist cmd-watch (Path 3, passive): if the active step's evidence is a
    // command with nothing gradable behind it, seeing the family descend is the
    // check. Recording only — the command is never blocked or altered.
    if (this.checklist && !this.checklist.complete && command && command.action) {
      var cst = this.checklist.proc.steps[this.checklist.idx];
      if (cst && this._cmdEvidence(cst.cmd, command)) {
        this.checklist.cmdSeen = true;
        /* WHICH SUBSTEP WAS ACTIVE WHEN IT LANDED (2026-09-25, layman pass 5 S-1, #653). An
         * `act_first` head is a press that a LATER substep asks for after an earlier one already
         * sent the same family (startup 9b's first tap, after 9a's hold) — step-level `cmdSeen`
         * is already true there. ui/app.js holds 1× on such a head until this names it. Taken
         * BEFORE `_accsCmdWatch` so a press that ticks a cmd row is credited to that row's head. */
        this.checklist.cmdSeenHead = this._accsActiveHead(this.checklist, cst);
      }
      if (command.action === 'rod_nudge') this._tapSeen(command);
      if (command.action === 'set_load_target') this.checklist.loadSaid = typeof command.mwe === 'number' ? command.mwe : null;
      if (cst) this._accsCmdWatch(this.checklist, cst, command);   // multi-check-off cmd entries
      /* `act_pause_s`: the press that answers the ask RELEASES ITS HOLD HERE, not on the next tick —
       * the hold has stopped the clock, so there is no next tick until something lets go. */
      if (cst && this.checklist.actHold) this._actPauseTick(this.checklist, cst, null);
    }

    // 1/M plot point — an operator ACTION with no plant effect. Pressing "Plot
    // point" records a source-range sample in the 1/M tool, whose points live in
    // the UI (ui/panels/one_over_m.js), not in the snapshot, so there is nothing
    // for `acc` to grade: seeing the action IS the evidence (#202 item 1). The
    // checklist cmd-watch above has already recorded it; do the same for follow
    // mode, then consume — M4 would reject it as an unknown plant command.
    // Never gated: taking a reading is an observation, always allowed.
    if (command && command.action === 'plot_1m_point') {
      /* RECORD THE SAMPLE THE PLAYER SAW (2026-09-24, 9a's "3 short"). The panel sends the
       * point it captured — x, counts and its snapshot's time — so this table is the panel's,
       * reading for reading. A command with no sample (the replay harness, which has no panel)
       * is sampled here off the last snapshot through the panel's own refusals; a refused
       * sample records nothing, as the panel would. The check-off latches either way (#641). */
      var tb = this.oneOverM, ls = this._lastSnapshot;
      if (tb) {
        var cx = command.x, cc = command.counts;
        if (typeof cx === 'number' && isFinite(cx) && typeof cc === 'number' && isFinite(cc) && cc >= 1) {
          OneOverMCore.add(tb, cx, cc, (typeof command.t === 'number' && isFinite(command.t)) ? command.t
                                       : (ls && ls.metadata ? ls.metadata.sim_time : null));
        } else {
          var smp = OneOverMCore.sample(ls);
          if (smp.ok) OneOverMCore.add(tb, smp.x, smp.counts, ls.metadata.sim_time);
        }
      }
      if (this.mode === 'follow' && this.follow && !this.follow.done) {
        var fst1m = this.follow.proc.steps[this.follow.idx];
        if (fst1m && fst1m.cmd && fst1m.cmd.action === 'plot_1m_point') this.follow.cmdSeen = true;
        if (fst1m) this._accsCmdWatch(this.follow, fst1m, command);  // "point plotted" check-off
      }
      return null;
    }
    // The panel's Clear button — the grader's table clears with it. Consumed, never forwarded.
    if (command && command.action === 'plot_1m_clear') {
      if (this.oneOverM) OneOverMCore.clear(this.oneOverM);
      [this.checklist, this.follow].forEach(function (h) { ((h && h.accsState) || []).forEach(function (a) { if (a) a.early = null; }); });   /* a point kept for its turn is gone with the plot */
      return null;
    }

    // Scenario gates (beats restrict actions until their `until` trigger fires).
    if (this.mode === 'scenario' && command) {
      for (var i = 0; i < this.activeGates.length; i++) {
        var g = this.activeGates[i];
        var blocked = (g.block_actions.length && g.block_actions.indexOf(command.action) !== -1) ||
                      (g.allow_actions.length && g.allow_actions.indexOf(command.action) === -1);
        if (blocked) return this._blocked(g.message);
      }
      var ret = this.below.handleCommand(command);
      this._actionsSinceBeat.push(command);   // operator_action / inaction triggers watch these
      this._lastActionTime = this._lastSimTime;
      if (command.action === 'rod_start') this._rodHold = command.group_id || 'control_rods';
      else if (command.action === 'rod_stop_all' || command.action === 'scram' ||
               (command.action === 'rod_stop' && (!this._rodHold || (command.group_id || 'control_rods') === this._rodHold))) this._rodHold = null;
      return ret;
    }

    // Follow-mode strict gating: current step's command family + the safety set.
    if (this.mode === 'follow' && command && this.follow && !this.follow.done) {
      var st = this.follow.proc.steps[this.follow.idx];
      if (!this._followAllows(st, command)) return this._blocked(this._wrongActionText(st));
      var r = this.below.handleCommand(command);
      this.pendingMessage = null;   // compliance clears stale wrong-action feedback
      if (st && this._cmdEvidence(st.cmd, command)) this.follow.cmdSeen = true;
      if (st) this._accsCmdWatch(this.follow, st, command);        // multi-check-off cmd entries
      return r;
    }

    return this.below.handleCommand(command);
  };

  InstructorLayer.prototype._handleFollowNav = function (command) {
    var f = this.follow;
    switch (command.dir) {
      case 'next':    this._advanceFollow(+1, false); break;
      case 'prev':    if (f.done) { f.done = false; this.levelComplete = null; } this._advanceFollow(-1, false); break;
      case 'restart': f.idx = 0; f.done = false; this.levelComplete = null;
                      f.cmdSeen = false; f.sawSeen = false; f.accStreak = 0; f.accMetNow = false;
                      f.accsState = null; f.predBags = null; break;
      default: break;
    }
    return null;
  };

  InstructorLayer.prototype._sameFamily = function (a, b) {
    if (a === b) return true;
    return ROD_FAMILY.indexOf(a) !== -1 && ROD_FAMILY.indexOf(b) !== -1;
  };

  /* ---------------------------------------------------------------- multi-check-off
   * (#244 item 8, owner: "Each step can have more then one checkoff to complete.")
   * A step may author `accs: [...]` instead of `acc`: each entry is either an
   * acceptance predicate {p,op,v[,tol],label} (graded with the same ACC_STABLE_N
   * debounce as `acc`) or a command observation {cmd,label} (family-matched like the
   * step's own `cmd` — the 1/M "point plotted" case). Entries LATCH individually —
   * a met check-off stays met, the way a ticked box behaves — and the step completes
   * when every entry is latched. Shared by BOTH runtimes (Path 3 checklist and
   * Path 2 follow), because the Walkthroughs tab and the 📋 checklist run the same
   * artifact. `holder` is the runtime's own state object (this.checklist / this.follow).
   *
   * ⚠ EXCEPT A TWO-SIDED BAND, WHICH MUST HOLD RATHER THAN MERELY HAVE BEEN TOUCHED (#683).
   * `op: '~'` is a *hold it here* claim; `>` and `<` are *you got past this* claims. A latched
   * band is satisfied by a plant that passed THROUGH it and left, which is how the only
   * two-sided temperature gate in the power ascension came to certify a plant that then walked
   * 105 degF (58 degC) down at 96.5 % power: measured 581.8 degF at stage 5 and 579.5 degF at
   * stage 8, inside the 563.4-592.2 degF band long enough to latch, then gone. `~` entries are
   * therefore RE-GRADED every tick and un-tick when the plant leaves the band.
   *
   * THE BLAST RADIUS IS MEASURED, NOT ASSUMED, which is why this is the default rather than an
   * authored opt-in flag: of 203 predicate acceptances across the whole pool, 20 are two-sided
   * and exactly TWO of those sit in this latching `accs[]` path — `pwr_raise_power` step 8
   * (this defect) and `pwr_heatup` step 13's (14 before #823) steam-pressure band, which the dumps HOLD on
   * setpoint rather than pass through. Every `>`/`<` bound and every cmd-kind entry latches
   * exactly as before, so a ticked box still behaves like a ticked box everywhere it did. */
  InstructorLayer.prototype._ensureAccsState = function (holder, st) {
    if (!holder.accsState || holder.accsState.length !== st.accs.length) {
      holder.accsState = st.accs.map(function () {
        // `implied` — latched by a sibling's threshold rather than this row's own (see
        // `implied_by` in _gradeAccs). Initialised here so the shape is stable across
        // serialize/restore and the card can read it on the first broadcast.
        // `voided` — the player's own named casualty took this row's gauge out (#773/#788).
        // NOT a latch: re-derived every tick, so `clear_failure` gives the row back.
        return { streak: 0, met: false, obs: null, graded_by: null, bag: null, implied: false, overtaken: false, otStreak: 0,
                 voided: null };
      });
    }
    return holder.accsState;
  };
  InstructorLayer.prototype._gradeAccs = function (holder, st, snapshot) {
    var state = this._ensureAccsState(holder, st);
    var all = true, sdHold = holder === this.checklist && this._sdHold(snapshot);
    var ordered = !!st.accs_ordered, blocked = false;
    for (var i = 0; i < st.accs.length; i++) {
      var en = st.accs[i], ax = state[i];
      /* a two-sided band re-grades for ever; every other kind latches (see the note above).
       * `steady` and `stopped` join it (#755, #761) and for the same reason: "it has stopped
       * moving" is a HOLD claim, and a plant — or a player — that starts moving again has left
       * it. */
      /* ...UNLESS THE ROW AUTHORS `latch: true` (2026-09-23 layman playtest S-1): then it is a
       * "you got here" claim like `>`, and the HOLD it would have re-asserted must live in a
       * later row of the same ordered step (`run_checklist_pwr2` §2ak gates that pairing). */
      var now = !!(en && en.now);   /* TRUE NOW, NOT ONCE (2026-12-24, play-test of rc36: boron back at 875 ppm under a tick that said 880): what the player sets, or a level that has to stand. RD.CKL_NOW, ui/manual_procedures.js */
      var holds = !!(en && !en.latch && (now || en.op === '~' || (BAG_OPS[en.op] && en.op !== 'moves')));   /* `moves` LATCHES (gradeMoves) */
      /* THE PLAYER'S OWN CASUALTY (#773/#788) — recomputed here every tick for EVERY row,
       * met or not, so that clearing the failure takes the relief away again. It is kept
       * OUT of `ax.met` on purpose: `met` is a latch, and a latched void would survive the
       * clear. The row still grades underneath, so the card keeps showing its reading. */
      ax.voided = this._predVoided(snapshot, en);
      var wasMet = ax.met;
      if ((!ax.met || holds) && !ax.overtaken && en && en.p) {   /* an overtaken row is never re-graded back off */
        var g;
        if (BAG_OPS[en.op]) {
          if (!ax.bag) ax.bag = { s: [] };
          g = InstructorLayer.gradeBagged(ax.bag, snapshot, en);
        } else if (en.mean_s > 0) {
          if (!ax.bag) ax.bag = { s: [] };
          var selfM = this;
          g = InstructorLayer.gradeMean(ax.bag, snapshot, en, function (v, pr) { return selfM._predMet(v, pr); });
        } else {
          /* A TICKED BAND LETS GO AT ITS OWN WIDER EDGE (`release_tol`, #969, `pwr_startup` 11b): it ticks on `tol` and, once met, un-ticks only
           * outside `release_tol`. Per row, not general: a wider release on every `~` row would certify a plant that is leaving (#683). The
           * row's other conjuncts still bite, so a rod move un-ticks a `still_s` row whatever the reading. Mirrored in test/procedures_harness.js. */
          g = this._grade(snapshot, ax.met && en.release_tol > en.tol ? { p: en.p, op: en.op, v: en.v, tol: en.release_tol } : now && ax.met && en.release != null ? { p: en.p, op: en.op, v: en.release } : en);
        }
        if (en.below_1m != null) {         /* 9a's "3 short of the 1/M prediction" */
          InstructorLayer.applyBelow1m(g, this._oneOverMPredSteps(snapshot), en);
          ax.no_1m = g.no_1m; ax.pred_1m = g.pred_1m;
        }
        if (en.reach_1m != null) {         /* 9a's "within 3.9 steps of the 1/M prediction" (develop-k) */
          InstructorLayer.applyReach1m(g, this._oneOverMPredSteps(snapshot), en);
          ax.no_1m = g.no_1m; ax.pred_1m = g.pred_1m;
        }
        /* `show_1m` (2026-11-06-develop-a, `pwr_startup` 11b; OWNER, 2026-11-05: "should suggest to lower steps to
         * the critical point indicated on the 1/m startup plot"): the card's ask names the prediction the panel
         * PRINTS as a number ({pred} in `ask_1m`). DISPLAY ONLY: the row grades on its own op, and `no_1m` stays
         * unset, so the "ticks once the rods have been still" fallback line (a 1/M-GRADED row's) never draws. */
        if (en.show_1m && en.reach_1m == null && en.below_1m == null) {
          var ps1m = this._oneOverMPredSteps(snapshot);
          ax.pred_1m = (typeof ps1m === 'number' && isFinite(ps1m)) ? ps1m : null;
        }
        if (en.still_s > 0) {              /* 9b's rods-still wait, folded into the row (develop-k) */
          /* a row restored HELD (`accs_relief` 5) had served its wait: the clock starts already served, and the first rod move restarts it */
          if (!ax.stillBag) { ax.stillBag = { s: [] }; if (ax.met && ax.bandHeld) { InstructorLayer.applyStill({}, ax.stillBag, snapshot, en); if (ax.stillBag.since != null) ax.stillBag.since -= en.still_s; } }
          InstructorLayer.applyStill(g, ax.stillBag, snapshot, en);
        }
        if (en.hold_s > 0) {               /* the band held for hold_s (develop-l) */
          if (!ax.holdBag) ax.holdBag = {};
          InstructorLayer.applyHold(g, ax.holdBag, snapshot, en);
        }
        if (sdHold && !wasMet && SD_READS.test(en.p)) g.met = false;
        ax.obs = g.value; ax.graded_by = g.graded_by;
        ax.prog = InstructorLayer.holdProgress(ax, en, g, snapshot);   /* #818: the card's "holding… N of M s" */
        /* WITH A PREDICTION, A `reach_1m` ROW IS NOT A STILLNESS WAIT (layman chain pass 2, S-3, 2026-10-15): it ticks on
         * the broadcast the counter reaches prediction minus 3, so the fallback `stopped` op's "Holding still... 1 of 60"
         * was drawn on entry, before any rod moved, for a count that grades nothing. Only the no-prediction fallback
         * (which really does tick on 60 s of stillness) keeps the line. */
        if (en.reach_1m != null && !g.no_1m) ax.prog = null;
        ax.streak = g.met ? ax.streak + 1 : 0;
        /* A `reach_1m` verdict reads the operator's own step counter against a printed number — exact,
         * no instrument noise to debounce — so it ticks on the FIRST broadcast it holds, which is the
         * owner's "right away" (develop-k). The fallback (no prediction) keeps the debounce. */
        if (en.reach_1m != null && !g.no_1m && g.met) ax.streak = Math.max(ax.streak, ACC_STABLE_N);
        /* ORDERED STEPS (#756): a blocked entry still GRADES — `obs` keeps updating and a
         * `steady` ring keeps filling from the moment the step became active — it just may not
         * LATCH. Grading it is not cosmetic: measured on the 1/M ladder, the settle window has
         * to run from the step's start or the settle row would owe a fresh 120 s after the count
         * row ticks, and the crossing is at the same wall-clock instant either way. */
        /* A MET `~` BAND LETS GO ON A SUSTAINED EXCURSION, NOT ON ONE NOISY SAMPLE (2026-09-24,
         * run_walkthrough_routes). The band grades the INSTRUMENT (Hard Rule 1), and at its edge
         * the gauge's noise straddles the limit: MEASURED on `pwr_raise_power` 6, true Tavg
         * 584.7 degF against a 585.5 degF edge, the channel read 307.508 / 307.396 / 307.525 degC
         * (585.51 / 585.31 / 585.55 degF) on successive broadcasts and the row went tick-untick-tick.
         * It un-ticks after ACC_STABLE_N consecutive out-of-band gradings — the tick side's own
         * debounce, mirrored — or once it has been out for BAND_RELEASE_S plant-seconds, whichever
         * is first, so at WARP (a broadcast can be minutes) a real departure is not certified for
         * five broadcasts. `steady`/`stopped` are not debounced here: `steady` has its own
         * hysteresis (gradeSteady) and `stopped` reads an exact control. */
        var t_ = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : null;
        if (g.met) { ax.miss = 0; ax.missT = null; }
        else if (ax.met && ax.bandHeld && holds && (now || en.op === '~')) {
          ax.miss = (ax.miss || 0) + 1;
          if (ax.missT == null) ax.missT = t_;
        }
        /* ...and only a band that its OWN grading ticked: a `cmd`-kind `~` row is set met by the
         * press in handleCommand before the gauge agrees (cooldown 6, SPRAY at 50 %, flow still
         * ramping), and the debounce would draw that press as a 0.4 s tick. */
        if (ax.streak >= ACC_STABLE_N && !blocked) { ax.met = true; ax.bandHeld = true; }
        else if (now && g.met && ax.met) { ax.bandHeld = true; }   // a press just credited, or a tick from an older save: the board agrees, so it stands
        else if (holds && !((now || en.op === '~') && ax.met && ax.bandHeld && ax.miss < ACC_STABLE_N &&
                            !(t_ != null && ax.missT != null && t_ - ax.missT >= BAND_RELEASE_S))) {
          ax.met = false; ax.bandHeld = false;  // left the band — the check-off comes back off
        }
      }
      /* A PRESS THAT CAME BEFORE ITS TURN (2026-12-24, play-test of rc36). A row that only a press can meet is deaf while a row above it is open, and with the clock paused right after Continue
       * the first rows have not been read yet. MEASURED, Raise Power 4: 15 typed while paused, LOAD read 15, the action was marked done, the check stayed open and nothing was marked. The board
       * is the evidence: once the row's turn has come, it is met when every action that begins at this row reads done (`until`), for as many readings as any other row. */
      if (en && en.cmd && !en.p && !en.drop && !ax.met && !blocked && st.do) {
        var own = st.do.map(function (d, k) { return d.rows[0] === i && !d.fix && !d.when && !d.pace ? k : -1; }).filter(function (k) { return k >= 0; }), dm = own.length ? this._doMet() : null;
        ax.streak = dm && own.every(function (k) { return st.do[k].until && dm[k]; }) ? ax.streak + 1 : 0;
        if (ax.streak >= ACC_STABLE_N) ax.met = true;
      }
      /* "LOWERED BY" (`drop: { p, by }`): the number must stand that far below what it read when the step opened. A press of the box alone ticked Hold Power 1 when the boron was RAISED */
      if (en && en.drop && (!ax.met || now)) {
        var dv = readParam(snapshot, en.drop.p).value; if (typeof dv === 'number') { if (ax.open == null) ax.open = dv + (ax.met ? en.drop.by : 0);   // saved (`accs_open`); ticked with no start value (an older save): the reading at the load counts as lowered, so the tick stands until the number is raised
          ax.streak = (en.drop.by < 0 ? dv >= ax.open - en.drop.by - 0.5 : dv <= ax.open - en.drop.by + 0.5) ? ax.streak + 1 : 0;   // `by` below 0: raised by that much (Lower Power, 2026-12-28)
          if (ax.streak >= ACC_STABLE_N && !blocked) ax.met = true; else if (now && !ax.streak) ax.met = false; }
      }
      /* A ROW-LEVEL `overtaken` (#670 relations plan, raise power 4, 2026-10-15) — `{p, op, v, or?,
       * label}` on an `accs` entry: the plant condition under which THIS ROW no longer applies while
       * the step's other rows still do (the step-level `overtaken` would skip the whole stage).
       * MEASURED, routes harness, `pwr_raise_power` 4, seeds 42/7: a player who pulls rods ahead of
       * LOAD (overpull_60, hot_stage4) holds AVG COOLANT TEMPERATURE 8.0-12.7 degF ABOVE its program
       * for the whole stage, so the "4 degF below program" relation never shows and the ordered step
       * strands on it. Same debounce as the row's own latch: ACC_STABLE_N consecutive gradings ARM
       * it (counted while blocked; once armed it stays armed for the step, because "the rods led the
       * load at some point in this stage" is what masks the relation -- MEASURED hot_stage4: +8.15
       * degF at 60 s falling to +2.95 degF by the 239 s the row unblocks, so a re-checked condition
       * would race the noise), and it latches only when unblocked, so position keeps its meaning.
       * The row's own grading runs first, so a row whose own predicate is met latches as itself. It
       * LATCHES and is flagged `overtaken` so the card never draws a plain tick for it. Saved via
       * `accs_relief` (2 latched, 3 armed-and-blocked). Mirrored in test/procedures_harness.js. */
      /* A row that must stay true (`now`) counts a `live` relief while it is still ticked, so the tick passes to the relief the moment the reading lets go: xenon sinks OUTPUT with the
       * GOVERNOR at 100 %, and Continue must not go dark under a player who is reading (MEASURED 2026-12-24, route pause_5: dark after 44 plant-minutes, four times). */
      if (en && en.overtaken && en.overtaken.p && !ax.overtaken && (!ax.met || (now && en.overtaken.live))) {
        var selfO = this, otRow = (this._grade(snapshot, en.overtaken).met ||
          (en.overtaken.or || []).some(function (q) { return selfO._grade(snapshot, q).met; }) ||
          /* `kept` (2026-12-24): conditions that count only for a row that was ticked, so they carry a tick on and never give a first one (MEASURED reader_slow: Raise Power 4 passed at 95 MW without its last rods) */
          (wasMet && (en.overtaken.kept || []).some(function (q) { return selfO._grade(snapshot, q).met; }))) &&
          /* `and` (#965 round 2) -- every one of these must hold as well: heatup 10a stands down for a plant already past
           * 542 degF only while SUBCOOLING MARGIN is healthy, so a boiling loop keeps its strand notice instead */
          (en.overtaken.and || []).every(function (q) { return selfO._grade(snapshot, q).met; });
        /* `arises: true` -- the condition has to TURN true while this step is up; one that was already
         * true when the card opened relieves nothing. TMI-2 meltdown step 12: the ordinary player arrives
         * with the fuel already damaged and still owes the pressure row. Until a grading reads false the
         * condition does not count; "read false" is saved (`accs_relief` 4). */
        if (en.overtaken.arises) { if (!otRow) ax.otClear = true; else if (!ax.otClear) otRow = false; }
        ax.otStreak = otRow ? (ax.otStreak || 0) + 1 : 0;
        if (ax.otStreak >= ACC_STABLE_N) ax.otArmed = true;
        /* `live: true` (#873) -- the relief holds only while its condition still reads true: a GOVERNOR at 100 % earlier in a
         * step must not skip a row on a plant that has since warmed (MEASURED past_619: armed cool, latched at 585.8 degF). */
        if (en.overtaken.live && !otRow) ax.otArmed = false;
        if (ax.otArmed && !blocked && !ax.met) { ax.met = true; ax.overtaken = true; }
      }
      /* THE PLANT WAS PAST STEP 1 WHEN THE WALKTHROUGH OPENED (`openPast`): a check it does not meet stands down, after as many readings as
       * a check needs to be marked, so the ones it does meet are marked as themselves */
      if (en && holder.openPast && !holder.idx && !ax.met) { ax.pastN = (ax.pastN || 0) + 1; if (ax.pastN > ACC_STABLE_N) { ax.met = true; ax.overtaken = true; } }
      /* A ROW-LEVEL `strand` (#965) — `{p, op, v, rewind_to, text, industry}`: the plant condition under which THIS ROW
       * CAN NO LONGER BE MET from where the plant stands. It latches NOTHING and relieves nothing — the opposite of
       * `overtaken` — it only arms the notice (`_strandTick`). Graded every tick on an unmet row, blocked or not (a
       * row behind an unmet predecessor is just as unreachable), ACC_STABLE_N gradings to arm and live: it clears the
       * tick its condition reads false, so a Rewind to a subcooled plant takes it down by construction. */
      /* ...and once lit it stands until the condition has read false for STRAND_CLEAR_S plant-seconds: a margin sitting on
       * its threshold flickers (MEASURED, player route: 24 on/off flips of the 8e notice in 22 plant-s at 14,928 s with a
       * plain live clear), and a banner that blinks reads as a fault. Time running backwards (a Rewind) clears it at once. */
      if (en && en.strand && en.strand.p && !ax.met) {
        var tS = snapshot && snapshot.metadata ? snapshot.metadata.sim_time : 0;
        if (this._grade(snapshot, en.strand).met) {
          ax.strandStreak = (ax.strandStreak || 0) + 1; ax.strandOffT = null;
          if (ax.strandStreak >= ACC_STABLE_N) ax.strandOn = true;
        } else {
          ax.strandStreak = 0;
          if (ax.strandOn) {
            if (ax.strandOffT == null || tS < ax.strandOffT) ax.strandOffT = tS;
            if (tS - ax.strandOffT >= STRAND_CLEAR_S) { ax.strandOn = false; ax.strandOffT = null; }
          }
        }
      } else if (ax.strandOn) { ax.strandOn = false; ax.strandStreak = 0; ax.strandOffT = null; }
      if (ax.early && !ax.met) {   /* a plot point pressed just before its turn, see _accsCmdWatch: rods moved, or the clock went back, and it is forgotten */
        if (readParam(snapshot, 'control_bank_steps').value !== ax.early.bank || snapshot.metadata.sim_time < ax.early.t) ax.early = null;
        else if (!blocked) { ax.met = true; ax.early = null; }
      }
      // a voided row neither holds the step nor blocks its successors — it is an
      // observation the player deliberately made impossible, not an unmet one.
      if (!ax.met && !ax.voided) { all = false; if (ordered) blocked = true; }   // cmd entries latch in handleCommand
      /* A LATCHED ENTRY IS NEVER UN-LATCHED BY A PREDECESSOR GOING BACK OFF, and that is
       * deliberate: "the counts passed 7.0e2" and "you plotted a point" stay true when a later
       * `steady` row un-ticks because the player pulled more rod. The block only gates NEW
       * latches, so the step still cannot COMPLETE until every row is met at once. */
    }
    /* ---------------------------------------------------------------- `implied_by` (#749
     * follow-up, OWNER RULING 2026-09-18, option B: "the INTER RANGE row stays — close the
     * soft-lock it opened").
     *
     * A ROW MAY NAME A SIBLING WHOSE OWN THRESHOLD ALREADY ANSWERS IT, and then the sibling
     * being met is enough. `implied_by` holds the `p` of another entry in the SAME `accs`
     * array; when that entry is met and this one is not, this one latches and is flagged
     * `implied` so the card can say so.
     *
     * WHY IT EXISTS. `pwr_startup` step 9 (step 10 since the 2026-09-23 split) grades criticality on two instrument rows — INTER
     * RANGE at or above 1.0e-7 A, and REACTOR POWER above 0.05 %. `accs` is a CONJUNCTION, so
     * a channel the player can break takes the step with it: MEASURED on this tree,
     * `hot_full_power`, seed 7, through this function — `set_instrument_failure
     * {intermediate_range, dead}`, which the Failures tab offers, publishes the channel's range
     * floor 1.0e-11 A against a true 8.3e-3 A, and the INTER RANGE row read `met:false` for
     * ever while REACTOR POWER read 99.6 % and met. The step authors no `overtaken`, so
     * Continue stayed dark: a stranded leg, the #667 class.
     *
     * WHY IT IS AN IMPLICATION AND NOT A FAIL-OPEN ON A BROKEN GAUGE, which was the obvious
     * candidate and is the WRONG SHAPE. (1) Nothing the instructor layer can see declares the
     * failure — MEASURED, `snapshot.active_failures` is `[]` with the channel dead; the engine
     * knows (`PWR2Engine.getActiveFailures` returns `instrument:intermediate_range`) and
     * nothing publishes it. (2) Even with that bit published, standing a row down BECAUSE its
     * gauge broke says nothing about whether anything still asserts the step — on a
     * single-row step it would tick the step off a broken instrument, which is "you are done
     * because your meter died". The honest condition is REDUNDANCY, and that is what this
     * names: the row stands down only when a NAMED sibling, itself graded on an instrument,
     * has already answered the same question. On the startup row both sides were instruments;
     * the shipped carrier (TMI-2 step 9) is not: its relation row reads `core_inventory_pct`,
     * true state the Learning-mode RCS INVENTORY tile draws (Hard Rule 1, instruments vs
     * truth: Realistic mode is not built). The relief works for any cause, a stuck channel or
     * a lost failure list included, because it is a plant-and-board condition, not a failure flag.
     *
     * IT IS SAFE ONLY WHERE THE IMPLICATION IS REAL, AND THAT IS THE AUTHOR'S CLAIM TO MAKE.
     * For step 9 it is arithmetic, not a fit: `pwr2_true_state` computes `ir_amps = 8.333e-3 ×
     * power_frac`, so the power row's own 0.05 % threshold puts INTER RANGE at 4.17e-6 A —
     * 41.7x the row's 1.0e-7 A. `run_checklist_pwr2` §2ad re-derives that ratio out of the
     * engine rather than trusting this paragraph.
     *
     * NOT ON AN `accs_ordered` STEP. There a row's POSITION is its meaning, and letting a
     * later row's latch stand an earlier one down would open the sequencer from the far end.
     * §2ad reddens if one is ever authored.
     *
     * WHAT THIS PASS DOES NOT DO, and why it is the AUTHOR's constraint rather than a check
     * (quality pass, 2026-09-18; neither is reachable from the one shipped instance — TMI-2 step 9
     * since the startup INTER RANGE row was deleted 2026-09-27; its sibling, the SUBCOOLING MARGIN
     * peg, latches). It does
     * not give the latch back: once implied-met the row is skipped by both loops for ever, so a
     * `~` band or a `steady`/`stopped` sibling that later un-ticks leaves the implied row
     * standing -- name a LATCHING sibling. And it resolves in ONE forward pass, so a row implied
     * by a row that is itself implied lands a broadcast late -- do not chain. Both are written
     * into the `implied_by` paragraph in ui/manual_procedures.js, where authors read. */
    for (var mi = 0; mi < st.accs.length; mi++) {
      var me = st.accs[mi], mx = state[mi];
      if (ordered || !me || !me.implied_by || mx.met) continue;
      for (var ni = 0; ni < st.accs.length; ni++) {
        if (ni === mi || !st.accs[ni] || st.accs[ni].p !== me.implied_by) continue;
        if (state[ni].met) { mx.met = true; mx.implied = true; }
      }
    }
    /* recomputed over the SAME bits the loop above set, so an implication cannot be masked by
     * an `all` taken before it resolved — and identical to the loop's own accumulation when no
     * entry carries `implied_by`, which is every step in the pool but one. */
    all = true;
    for (var qi = 0; qi < state.length; qi++) if (!state[qi].met && !state[qi].voided) { all = false; break; }
    return all;
  };
  // The command half of the watch: latch any unmet cmd-kind entry the command satisfies.
  // On an `accs_ordered` step a cmd entry is DEAF until its predecessors are met — that is the
  // half of the sequencer the player actually feels (#756: pressing Plot point early does nothing
  // instead of latching a stale point), because the press, not the predicate, is what they do.
  /* The active substep HEAD — the same rule as ui/app.js `cklActiveAccsHead`: the first
   * non-hidden unmet row, walked back over `cont` rows to the head they continue. -1 when the
   * step has no `accs` or every drawn row is met. Two copies, so keep them in step. */

  /* ==================================================================================
   * THE WALKTHROUGH WATCHDOG (Blueprint/WATCHDOG_SPEC.md, APPROVED by the owner 2026-12-20: "Looks good.")
   *
   * A step may carry `watch: [{ id, p, op, v, from?, until?, grace_s?, kind, fix?, hl?, say, expect? }]`: a condition an
   * earlier step set up that must stay TRUE. Graded here every tick, instrument-first through `_grade` (Hard Rule 1: the
   * channel the board draws, never true state), from the first tick after it ARMS. It GRADES NOTHING: no row, no Continue,
   * no step index reads any of this. It publishes `checklist.watch_notice` (one message at a time), asks the service to
   * drop the clock once per break (`consumeWatchDrop`; the service owns the speed, Hard Rule 5), and keeps its state in
   * `checklist.watch`, which rides every save and checkpoint so a rewind or load forgets a break that came later.
   *
   *   ARMS   `from: 'step'` (default): the carrying step has been checked off by the player's own evidence ('auto',
   *          'manual' or 'observed'; NOT 'caught_up' or 'overtaken', which say the plant was already past the step, so
   *          nothing was set up). `from: <row index>`: that row of the carrying step has ticked. `from: 'open'`: the carrying step has begun. Once armed, stays armed.
   *   RETIRES `until: N`: the walkthrough is past step N (idx + 1 > N). Default: the end of the walkthrough.
   *   BREAKS the condition has read FALSE for `grace_s` PLANT-seconds running (default 30). A reading that is not a
   *          number counts as holding: no channel, no break. Time running backwards forgets the count.
   *   RECOVERS `fixable`: reads true again for `grace_s`; then the message is one "Fixed" line for 20 plant-s.
   *          `rewind`: the same hold clears it silently (the player does not need telling to go back).
   *   TRIP   while the reactor is tripped nothing is graded and the notice is withheld: the trip notice owns the panel.
   * ================================================================================== */
  InstructorLayer.watchList = function (proc) {
    var out = [];
    ((proc && proc.steps) || []).forEach(function (st, i) {
      if (st && st.watch && st.watch.length) st.watch.forEach(function (w) { if (w && w.id && w.p) out.push({ w: w, idx: i }); });
    });
    return out;
  };
  function watchFirstSentence(t) {
    var m = /^[\s\S]*?[.!?](?=\s|$)/.exec(String(t || ''));
    return m ? m[0] : String(t || '');
  }
  InstructorLayer.prototype._watchTick = function (c, snapshot, simTime) {
    var list = InstructorLayer.watchList(c.proc);
    if (!list.length) return;
    var W = c.watch || (c.watch = {});
    var tripped = !!((snapshot.rps_state && snapshot.rps_state.scrammed) || (snapshot.true_state && snapshot.true_state.scrammed));
    for (var i = 0; i < list.length; i++) {
      var w = list[i].w, idx = list[i].idx;
      var s = W[w.id] || (W[w.id] = { armed: false, since: null, broken: false, rec: null, fixed_at: null, seq: 0 });
      if (c.complete || (w.until != null && c.idx + 1 > +w.until)) {   // retired: nothing stands, nothing is owed
        s.since = null; s.broken = false; s.rec = null; s.fixed_at = null;
        continue;
      }
      if (!s.armed) {
        var by = c.doneBy[idx], row = (typeof w.from === 'number') ? c.accsState && c.accsState[w.from] : null;
        if (c.done[idx] && by !== 'caught_up' && by !== 'overtaken') s.armed = true;
        else if (c.done[idx]) {   // critic LOW-2: the plant was already past the step; arm only if the condition reads true NOW (no false break)
          var g0 = this._grade(snapshot, w);
          if (g0.value != null && g0.met) s.armed = true;
        }
        else if (w.from === 'open' && c.idx === idx) s.armed = true;   // the step itself gives the order: a wrong number in its first action (#529)
        else if (row && c.idx === idx && row.met && !row.overtaken && !row.implied) s.armed = true;
        if (!s.armed) continue;
      }
      if (this._ruleCovers(c, w)) { s.since = null; s.broken = false; s.rec = null; s.fixed_at = null; continue; }   // one mistake, one voice
      if (w.not_done && c.awaitingAck) { s.since = null; s.broken = false; s.rec = null; s.fixed_at = null; continue; }   // Continue is lit: the next step asks for what this one warns of (#529)
      if (tripped) { s.since = null; s.rec = null; continue; }
      if (s.since != null && simTime < s.since) s.since = null;   // the clock went backwards (a Rewind): forget the count
      if (s.rec != null && simTime < s.rec) s.rec = null;
      if (s.fixed_at != null && simTime < s.fixed_at) s.fixed_at = null;
      var grace = w.grace_s != null ? +w.grace_s : WATCH_GRACE_S;
      var g = this._grade(snapshot, w);
      var known = g.value != null && !(typeof g.value === 'number' && !isFinite(g.value));
      if (!known || g.met) {
        s.since = null;
        if (s.broken) {
          if (s.rec == null) s.rec = simTime;
          if (simTime - s.rec >= grace) { s.broken = false; s.rec = null; s.fixed_at = (w.kind === 'fixable') ? simTime : null; }
        }
      } else {
        s.rec = null; s.fixed_at = null;
        if (s.since == null) s.since = simTime;
        if (!s.broken && simTime - s.since >= grace) {
          s.broken = true; s.seq = (s.seq || 0) + 1;
          var say = w.say || {};
          this._watchDrop = { id: w.id, detail: watchFirstSentence(w.lead || (this.register === 'industry' ? (say.industry || say.learning) : (say.learning || say.industry))) };
        }
      }
      if (s.fixed_at != null && simTime - s.fixed_at >= WATCH_FIXED_SHOW_S) s.fixed_at = null;
    }
  };
  /* THE INSTRUCTOR'S RULES (layers/instructor_rules.js, scenarios/pwr_instructor_rules.js). OFF until the page sends
   * `{action:'set_instructor_rules', on:true}` (the preview flag `instructor_rules`), so no Node harness hears them.
   *
   * THE CADENCE IS ONE PLANT-SECOND AT EVERY SPEED. `_stepChecklist` runs once per broadcast up to 10x (0.05 to 1 plant-s) and
   * once per plant-second inside the step loop above that (#912, gradeWalkthrough), and this skips a call that comes sooner.
   *
   * One message at a time, in the watchdog's own slot (`watch_notice`): the light on the control, the clock hold and the
   * card's redraw come with it, and the two can never speak together. The reactor trip notice wins over both. */
  var RULE_EVERY_S = 1;
  InstructorLayer.prototype.rulesOn = false;
  InstructorLayer.prototype.setRules = function (on) {
    this.rulesOn = !!on;
    if (!this.rulesOn && this.checklist) this.checklist.rules = null;
  };
  InstructorLayer.prototype._legRules = function (c) {
    if (!this.rulesOn || !c || !RD.InstructorRules || !RD.INSTRUCTOR_RULES) return null;
    if (this._legRulesFor !== c.procedure_id) {
      this._legRulesFor = c.procedure_id;
      this._legRulesList = RD.INSTRUCTOR_RULES.filter(function (r) { return r.leg === c.procedure_id; });
    }
    return this._legRulesList.length ? this._legRulesList : null;
  };
  InstructorLayer.prototype._rulesTick = function (c, snapshot, simTime) {
    var rules = this._legRules(c);
    if (!rules) return;
    var R = c.rules || (c.rules = { state: null, refused: {}, dropped: {}, msg: null, fixed: null });
    if (R.state && simTime >= R.state.t && simTime - R.state.t < RULE_EVERY_S - 1e-6) return;
    var out = RD.InstructorRules.step(rules, R.state, snapshot, { leg: c.procedure_id, step: c.idx + 1, t: simTime, refused: R.refused, wait: !!this._doWait(),
      rows: (c.accsState || []).map(function (a) { return !!(a && a.met); }) });
    var was = R.msg, m = out.message, q = was && out.state.rules[was.id];
    R.state = out.state;
    if (m) {
      var back = (m.press || []).filter(function (p) { return p.action === 'rewind_to_step'; })[0];
      var ru = rules.filter(function (r) { return r.id === m.id; })[0] || {};
      R.msg = { id: m.id, after_trip: !!ru.after_trip, owns_trip: !!ru.owns_trip && !m.doubt, since: m.since, idx: c.idx, pause: m.pause, doubt: m.doubt, say: m.say, why: m.why, next: m.next, hl: m.hl, back: back ? +back.step : null };
      R.fixed = null;
      /* the clock comes down once per message, as for a watchdog break: a speed the player picks afterwards stands */
      if (m.pause && R.dropped[m.id] !== m.since) { R.dropped[m.id] = m.since; this._watchDrop = { id: m.id, rule: true, detail: m.say[this.register] || m.say.learning }; }
    } else {
      R.msg = null;
      /* "back in order" only when the condition itself cleared: not after a trip, a Dismiss, or a step the rule does not listen in */
      if (was && q && !q.on && !q.quiet && !q.hush && was.idx === c.idx) R.fixed = { id: was.id, t: simTime, after_trip: was.after_trip };
      if (R.fixed && (simTime < R.fixed.t || simTime - R.fixed.t >= WATCH_FIXED_SHOW_S)) R.fixed = null;
    }
  };
  InstructorLayer.prototype._rulePaused = function () {
    var c = this.checklist;
    return !!(this.rulesOn && c && !c.complete && c.rules && c.rules.msg && c.rules.msg.pause && (!c.scramSeen || c.rules.msg.after_trip));
  };
  InstructorLayer.prototype._ruleLeave = function (id) {
    var c = this.checklist, rules = this._legRules(c), R = c && c.rules;
    if (!rules || !R || !R.msg || (id && R.msg.id !== id)) return;
    R.state = RD.InstructorRules.leave(rules, R.state, R.msg.id, { step: c.idx + 1, t: this._lastSimTime || 0 });
    R.msg = null; R.fixed = null;
  };
  /* M5 -> M6: a command was refused, at this plant time. A rule may ask for it (`refused`). */
  InstructorLayer.prototype.noteRefusal = function (action, simTime) {
    var c = this.checklist;
    if (this._legRules(c) && !c.complete) (c.rules || (c.rules = { state: null, refused: {}, dropped: {}, msg: null, fixed: null })).refused[action] = simTime;
  };
  /* Does a rule speak for this watchdog check now? While it stands, is about to, or was told "Dismiss".
   * A `fixable` check also in the rule's own steps: the rule sees the same plant and may be silent on purpose. (MEASURED 2026-12-23: after cooldown.spray_too_long was obeyed the
   * check cooldown.spray_until_rhr asked for the spray again.) Not a `rewind` check: what was lost earlier, for instance in a save made with the rules off, no rule sees, and
   * until 2026-12-23 nobody then said that the tanks were at 69 %. */
  function ruleBusy(st, r) { var q = st && st.rules[r.id]; return !!(q && (q.on || q.quiet || q.since != null)); }
  InstructorLayer.prototype._ruleCovers = function (c, w) {
    var rules = this._legRules(c), st = c.rules && c.rules.state;
    return !!rules && rules.some(function (r) {
      if (!r.watch || r.watch.indexOf(w.id) < 0) return false;
      return ruleBusy(st, r) || (w.kind !== 'rewind' && c.idx + 1 >= r.steps[0] && c.idx + 1 <= r.steps[1]);
    });
  };
  /* the same for a row's strand notice: any rule of this walkthrough that speaks, is about to, or was left */
  InstructorLayer.prototype._rulesBusy = function (c) {
    var rules = this._legRules(c), st = c.rules && c.rules.state;
    return !!rules && rules.some(function (r) { return ruleBusy(st, r); });
  };
  InstructorLayer.prototype._ruleNotice = function (c) {
    var R = this._legRules(c) && c.rules, m = R && R.msg, k = c.idx + 1;
    if (!m && !(R && R.fixed)) return null;
    var n = { id: m ? m.id : R.fixed.id, rule: true, state: m ? 'broken' : 'fixed', kind: 'rule', step: m && m.back, more: 0, pause: !!(m && m.pause),
              hl: m ? m.hl.slice() : [], resume_step: k, rewind_ok: !!(m && m.back && (this._rewindSteps || []).indexOf(m.back - 1) >= 0) };
    n.text = {};
    ['learning', 'industry'].forEach(function (reg) {
      var p = {};
      if (!m) {
        p.lead = 'Back in order. Carry on with step ' + k + '.';
        p.lead_fast = 'Back in order. Carry on with step ' + k + '; the clock is back at this step\'s speed.';
      } else {
        p.lead = m.say[reg] || m.say.learning; p.body = m.why[reg] || m.why.learning; p.action = 'Do this: ' + m.next;
        if (m.back && n.rewind_ok) p.button = '\u23ea Back to step ' + m.back;
        else if (m.back) p.restart = 'That step is no longer saved. Press \u2190 All walkthroughs and start this one again.';
      }
      p.text = [p.lead, p.body, p.action, p.button, p.restart].filter(Boolean).join(' ').replace(/\n/g, ' ');
      n.text[reg] = p;
    });
    n.key = n.text.learning.text;
    return n;
  };
  /* THE RULES ARE ASKED ON THIS BROADCAST'S OWN READING, BEFORE THE DROP IS TAKEN (2026-12-30). They were asked only while the block for the page was built, which is after it: a reading that left its range in the last plant-second of a
   * broadcast went out as `look` with the clock still at 60x, the page's Auto warp lowered it, and the service then had nothing left to lower, so no reason was told and the player's own speed did not come back. MEASURED, A Day on the
   * Grid 6 with the processor 14 times slower. A broadcast is one plant-second on a slow computer, six on a fast one at 60x: there only the last of the six was missed. A drop already asked for keeps its reason. */
  InstructorLayer.prototype.consumeWatchDrop = function (told) {   // told: this broadcast already names an alarm, a failure or a refused speed; the rules wait for the next one
    if (!this._watchDrop && !told) this._shortWhen();
    var r = this._watchDrop; this._watchDrop = null; return r;
  };
  /* The words, both registers, as parts the panel can bold and button (spec §4). The step number is COMPUTED from the step
   * that carries the watch (`step`, 1-based), never written into `say`. */
  InstructorLayer.watchParts = function (w, st) {
    var say = w.say || {}, n = st.step, fx = w.fix || '';
    var L = { lead: '', body: '', action: '', hint: '', button: '', tail: '', restart: '' };
    var I = { lead: '', body: '', action: '', hint: '', button: '', tail: '', restart: '' };
    if (st.state === 'fixed') {
      /* the clause is TRUE only when the step's speed is re-applied above the current one: the caller (the UI, which owns the clock) says so */
      var k = st.resume_step;
      L.lead = 'Fixed. Carry on with step ' + k + (st.speed_up ? '; the clock is back at this step\'s speed.' : '.');
      I.lead = 'Restored. Continue with step ' + k + (st.speed_up ? '; step speed resumed.' : '.');
      L.lead_fast = 'Fixed. Carry on with step ' + k + '; the clock is back at this step\'s speed.';
      I.lead_fast = 'Restored. Continue with step ' + k + '; step speed resumed.';
    } else if (w.kind === 'fixable') {
      L.lead = 'Something from step ' + n + ' has come undone.'; L.body = say.learning || '';
      L.action = 'Fix: ' + fx + '.'; L.hint = '(The control is pulsing.)';
      I.lead = 'Step ' + n + ' condition lost.'; I.body = say.industry || say.learning || '';
      I.action = 'Action: ' + fx + '.'; I.hint = '(Control highlighted.)';
    } else {
      L.lead = 'Something from step ' + n + ' has come undone and cannot be fixed from here.'; L.body = say.learning || '';
      I.lead = 'Step ' + n + ' condition cannot be restored from here.'; I.body = say.industry || say.learning || '';
      if (st.rewind_ok) {
        L.button = '\u23ea Back to step ' + n; L.tail = 'goes to the start of that step, before it happened.';
        I.button = '\u23ea Back to step ' + n; I.tail = 'returns to the start of that step.';
      } else {
        L.restart = 'Restart this walkthrough to try again: press \u2190 All walkthroughs.';
        I.restart = 'No checkpoint at step ' + n + '; exit the procedure and restart it (\u2190 All walkthroughs).';
      }
    }
    /* `expect` (spec §3): the alarm ids this break will light, named by the board's own label in each register (critic LOW-4) */
    if (st.state !== 'fixed' && w.expect && w.expect.length) {
      var tbl = (RD.PWR_PROTECTION && RD.PWR_PROTECTION.alarms) || [];
      var nm = function (reg) { return w.expect.map(function (id) {
        var a = null; for (var k = 0; k < tbl.length; k++) if (tbl[k].id === id) { a = tbl[k]; break; }
        return a ? (reg === 'industry' ? (a.label_industry || a.label_learning) : (a.label_learning || a.label_industry)) || id : id; }).join(', '); };
      var many = w.expect.length > 1;
      L.expect = (many ? 'Alarms this sets off: ' : 'Alarm this sets off: ') + nm('learning') + '.';
      I.expect = (many ? 'Expected alarms: ' : 'Expected alarm: ') + nm('industry') + '.';
    }
    if (w.lead && st.state !== 'fixed') { L.lead = I.lead = w.lead; }   /* the reading itself went out, nothing "came undone" (#529) */
    var more = st.more > 0 ? '+' + st.more + ' more' : '';
    function plain(p) { return [p.lead, p.body, p.action, p.hint, p.button, p.tail, p.restart, p.expect, more].filter(Boolean).join(' '); }
    L.more = more; I.more = more; L.text = plain(L); I.text = plain(I);
    return { learning: L, industry: I };
  };
  /* ONE MESSAGE AT A TIME (spec §4): a `rewind` break outranks a `fixable` one, the earliest step outranks later ones, the
   * rest wait ("+N more"). With nothing broken, a recovered `fixable` shows its one "Fixed" line until it times out.
   * Withheld entirely while the trip notice owns the panel. */
  InstructorLayer.prototype._watchNotice = function () {
    var c = this.checklist;
    if (!c || c.complete) return null;
    /* after a trip only a rule written for it (`after_trip`) speaks; the watchdog leaves the panel to the trip notice */
    var R = c.rules, on = R && (R.msg || R.fixed), rn = !c.scramSeen || (on && on.after_trip) ? this._ruleNotice(c) : null;
    if (rn) return rn;
    if (c.scramSeen || !c.watch) return null;
    var list = InstructorLayer.watchList(c.proc), broken = [], fixed = null;
    for (var i = 0; i < list.length; i++) {
      var s = c.watch[list[i].w.id];
      if (!s) continue;
      if (s.broken) broken.push(list[i]);
      else if (s.fixed_at != null && !fixed) fixed = list[i];
    }
    broken.sort(function (a, b) { return ((a.w.kind === 'rewind' ? 0 : 1) - (b.w.kind === 'rewind' ? 0 : 1)) || (a.idx - b.idx); });
    var pick = broken[0] || fixed;
    if (!pick) return null;
    var w = pick.w, steps = this._rewindSteps || [];
    var st = { state: broken[0] ? 'broken' : 'fixed', step: pick.idx + 1, more: Math.max(0, broken.length - 1),
               resume_step: c.idx + 1, rewind_ok: steps.indexOf(pick.idx) >= 0 };
    return { id: w.id, state: st.state, kind: w.kind, step: st.step, more: st.more, fix: w.fix || null,
             hl: (w.kind === 'fixable' && st.state === 'broken') ? (w.hl || []).slice() : [],
             rewind_ok: st.rewind_ok, resume_step: st.resume_step, expect: (w.expect || []).slice(),
             text: InstructorLayer.watchParts(w, st) };
  };

  /* THE STRAND NOTICE (#965, player report mxtp0xvr): the walkthrough says so when the plant has gone where a row can
   * never be met — the heatup's step 10a asks SUBCOOLING MARGIN to fall while AVG COOLANT TEMPERATURE climbs, and on a
   * plant that is already boiling (heaters left off through step 8) it reads 0 and can never fall. The player sat
   * on that row with nothing said. Same shape as the trip notice (#709): it INFORMS ONLY — no row latches, the step
   * does not move — and it names the way out, a Rewind to the step the authored `rewind_to` names. The press count is
   * read off the rewind ring itself (`setRewindReady`'s third argument): each press restores the checkpoint under the
   * one before, so step N is (its position in the ring) + 1 presses away, or unreachable. */
  function strandTimes(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : n + ' times'; }
  function strandNoticeMsg(spec, presses) {
    var to = spec.rewind_to;
    var rl = presses > 0 ? 'Press Rewind step ' + strandTimes(presses) + ' to go back to the start of step ' + to + '.'
                         : 'Rewind cannot reach step ' + to + ' from here: press ← All walkthroughs and start this walkthrough again.';
    var ri = presses > 0 ? 'Rewind ' + presses + ' checkpoint' + (presses > 1 ? 's' : '') + ' to the start of step ' + to + '.'
                         : 'No checkpoint at step ' + to + '; exit and restart the procedure.';
    return { learning: String(spec.text || '').replace('{rewind}', rl),
             industry: String(spec.industry || spec.text || '').replace('{rewind}', ri) };
  }
  InstructorLayer.strandNoticeMsg = strandNoticeMsg;
  InstructorLayer.prototype._strandPresses = function (spec) {
    var ring = this._rewindRing || [], want = (spec && spec.rewind_to) - 1;
    for (var k = 0; k < ring.length; k++) if (ring[k] === want && !(this._rewindResumed || [])[k]) return k + 1;
    return 0;
  };
  InstructorLayer.prototype._strandTick = function (c, st) {
    var row = -1, state = c.accsState || [];
    for (var i = 0; st.accs && i < st.accs.length; i++) {
      if (st.accs[i] && st.accs[i].strand && state[i] && state[i].strandOn && !state[i].met) { row = i; break; }
    }
    if (this._rulesBusy(c)) { row = -1; this._strandCarry = null; }   // one mistake, one voice
    /* ONE TRIP, ONE MESSAGE: a trip sets Load to 0 and shuts the governor, and a row that cannot be met because of that is the trip's own consequence. It waits until the trip is dealt with (Rewind, reset). One that stood before the trip stays */
    if (row >= 0 && c.strandRow !== row && this._tripNotice()) row = -1;
    c.strandRow = row;
    if (row >= 0) {
      this._strandLit = st.accs[row].strand; this._strandCarry = null;
      /* defers to a standing comment except the entry-only precondition one, as the trip notice does */
      if (!c.strandMsg && (!this.pendingMessage || c.precondMsg)) {
        c.strandMsg = true; c.precondMsg = false;
        this.pendingMessage = strandNoticeMsg(st.accs[row].strand, this._strandPresses(st.accs[row].strand));
      }
      return;
    }
    this._strandLit = null;
    /* THE CARRY (#965 round 2): after a Rewind that has not yet reached the strand's step, say how many presses are left.
     * Gone once the ring reaches that step, can no longer reach it, or the player moves on (check-off clears it). */
    var cy = this._strandCarry, left = cy ? this._strandPresses(cy) : 0;
    if (cy && (c.idx + 1 <= cy.rewind_to || left === 0)) { this._strandCarry = cy = null; }
    if (cy) {
      var key = cy.rewind_to + ':' + left;
      if ((!c.strandMsg || c.strandKey !== key) && (!this.pendingMessage || c.precondMsg || c.strandMsg)) {
        c.strandMsg = true; c.precondMsg = false; c.strandKey = key;
        this.pendingMessage = strandCarryMsg(cy, left);
      }
    } else if (c.strandMsg) { c.strandMsg = false; c.strandKey = null; this.pendingMessage = null; }
  };
  function strandCarryMsg(spec, left) {
    var more = left === 1 ? 'once more' : strandTimes(left) + ' more';
    return { learning: 'Press Rewind step ' + more + ' to go back to the start of step ' + spec.rewind_to + '.',
             industry: 'Rewind ' + left + ' more checkpoint' + (left > 1 ? 's' : '') + ' to the start of step ' + spec.rewind_to + '.' };
  }
  InstructorLayer.strandCarryMsg = strandCarryMsg;

  InstructorLayer.prototype._accsActiveHead = function (holder, st) {
    if (!st || !st.accs || !st.accs.length) return -1;
    var state = holder.accsState || [];
    var fu = -1;
    for (var i = 0; i < st.accs.length; i++) {
      if (st.accs[i].hidden) continue;
      if (!(state[i] || {}).met) { fu = i; break; }
    }
    if (fu < 0) return -1;
    while (fu > 0 && st.accs[fu].cont) fu--;
    return fu;
  };

  InstructorLayer.prototype._accsCmdWatch = function (holder, st, command) {
    if (!st || !st.accs || !st.accs.length) return;
    var state = this._ensureAccsState(holder, st);
    var ordered = !!st.accs_ordered, blocked = false, blockedBy = -1;
    for (var i = 0; i < st.accs.length; i++) {
      var en = st.accs[i];
      var matches = en && en.cmd && !state[i].met &&
        this._cmdEvidence(typeof en.cmd === 'string' ? { action: en.cmd } : en.cmd, command);
      /* `exact`: a row whose number is one the card names whole (boron 855). The press alone is not the evidence, the row's own reading is, a tick later: another
       * number would tick it, and boron typed 920 for 680 ended Lower Power in a trip 64 plant-minutes on (MEASURED 2026-12-24). The right number ticks as before. */
      if (!blocked && matches && !(en.exact && en.p) && !en.drop) state[i].met = true;
      /* AN OUT-OF-TURN PRESS MUST SAY SO (#759, OWNER RULING 2026-09-15: "Fix the text AND say
       * why"). Measured on the shipped pool before this: with rung 5a unmet (source range at
       * 501 counts per second against a 700 target) pressing Plot point added real points —
       * 1 -> 2 -> 3 circles on the plot, the panel recomputing each press — while the rung
       * never ticked and NOTHING was said on the card or in the panel. The sim accepted the
       * player and the walkthrough contradicted them with no way to tell which was in charge.
       *
       * Recorded here and not in `_gradeAccs` because the PRESS is the event: the predicate
       * half never sees a button. It names the ROW THAT IS BLOCKING, not the row that was
       * pressed, so the card's sentence is derived from the predecessor's own `ask` and no
       * step's wording is duplicated into the runtime. Cleared at the step boundary, and
       * suppressed in the snapshot once the blocker latches (see `out_of_turn` there). */
      if (blocked && matches) holder.outOfTurn = { idx: i, by: blockedBy };
      /* A PLOT POINT TAKEN WHEN THE CARD'S OWN WORDS WERE TRUE IS KEPT (gauntlet on 1.12.0-rc1, 2026-12-25: STARTUP RATE read +0.03, the player plotted, the 30-second
       * average of the row above ticked a moment later, and the press was gone with Continue dark). `hl_when` is that condition ("+0.03 or less"). `_gradeAccs` ticks the
       * row when its turn comes, if the rods have not moved since. A press while the count still climbs stays unheard (#756). */
      if (blocked && matches && command.action === 'plot_1m_point' && en.hl_when && this._lastSnapshot && this._grade(this._lastSnapshot, en.hl_when).met)
        state[i].early = { bank: readParam(this._lastSnapshot, 'control_bank_steps').value, t: this._lastSnapshot.metadata.sim_time };
      if (ordered && !state[i].met && !blocked) { blocked = true; blockedBy = i; }
    }
  };

  /* ON/OFF ACTUATIONS whose whole payload is the sense — see `_cmdEvidence` below. Each drives a
   * START/STOP or ON/OFF pair on one card, so a family match alone lets either button stand as
   * evidence for a step that asked for the other. `active !== false` is the shells' own
   * convention throughout (an absent flag means ON). */
  /* set_hpi / set_lpi / set_afw moved to CMD_SENSE below (#965): ECCS has a third button (AUTO) and AFW names a pump. */
  var SENSE_ACTIONS = { set_rcp: 1, set_rhr: 1,
                        set_feed_coupled: 1, set_charging_pump: 1 };
  /* A PRESS IS EVIDENCE ONLY FOR THE SETTING IT CHOSE (#965, player report mxtp0xvr, 2026-12-19). The list above
   * covered the actions whose WHOLE payload is an on/off sense and left out the ones that also carry a magnitude,
   * on the #741 reasoning that the step's predicate row would discriminate. It does not: a press LATCHES a cmd row
   * in `_accsCmdWatch` before any predicate is read. MEASURED on the player's route (develop a561d8dc): heatup 8d
   * asks AUTO under HEATER (`set_heater {auto:true}`), the player pressed OFF (`set_heater {power_pct:0}`) at
   * 9502 plant-s, 8d ticked with the AUTO lamp dark, the heaters stayed off, the coolant reached its boiling point
   * at 430.6 degF, and step 10 could never be finished.
   *
   * So each action the pool's `cmd` entries use that drives MORE THAN ONE SETTING maps a command to its SENSE — the
   * button the player chose — and a press is evidence only when its sense equals the step's. A MAGNITUDE never
   * takes part (#697: evidence must never be narrower than the step): MANUAL at 30 % and at 50 % are one sense, and
   * 0 % IS the OFF/SHUT sense because that is what the board's OFF button sends (pwr_board_wiring set_heater
   * {power_pct:0}, set_spray {pct:0}). An id the step names (the AFW pump, the automation channel) is a sense: a
   * press that leaves it out, or names another, is not the step's press. Each reading mirrors its shell handler in
   * engines/pwr2/pwr2_shell.js, so a payload means here what it does to the plant. `run_checklist` §SENSE fails on
   * a pool cmd action that is in neither this table, SENSE_ACTIONS, the two keyed cases nor CMD_NO_SENSE. */
  function cmdPct(c) { return c.power_pct !== undefined ? c.power_pct : c.pct !== undefined ? c.pct : c.value; }
  var CMD_SENSE = {
    /* pwr2_shell eccsStop: AUTO is its own button and wins; otherwise START/STOP on `active` (or `running`) */
    set_hpi: function (c) { return c.auto === true ? 'auto' : ((c.active !== undefined ? c.active : c.running) !== false ? 'on' : 'off'); },
    /* set_afw: AUTO is its own button and wins; otherwise START/STOP, and WHICH pump (absent = both, the shell's own reading) */
    set_afw: function (c) { return c.auto === true ? 'auto' : ((c.active !== undefined ? c.active : c.running) !== false ? 'on' : 'off') + '|' + (c.pump || 'both'); },
    /* set_heater: AUTO, OFF (0 %, the OFF button) or MANUAL at any other demand */
    set_heater: function (c) { if (c.auto) return 'auto'; var p = cmdPct(c); return p === undefined ? 'none' : (+p === 0 ? 'off' : 'manual'); },
    /* set_spray: AUTO, SHUT (0 % or open:false) or OPEN in manual at any demand (open:true reads 100 %) */
    set_spray: function (c) {
      if (c.auto) return 'auto';
      var p = c.power_pct !== undefined ? c.power_pct : c.pct;
      if (p === undefined && c.open !== undefined) p = c.open ? 100 : 0;
      if (p === undefined) p = c.value;
      return p === undefined ? 'none' : (+p === 0 ? 'shut' : 'open');
    },
    rod_speed: function (c) { return String(c.speed); },                                     /* SLOW and FAST are two buttons: FAST is no evidence for SLOW (2026-12-26) */
    set_lpi: function (c) { return CMD_SENSE.set_hpi(c); },                                 /* the alias, same switch (pwr2_shell) */
    set_letdown: function (c) { return c.open === true ? 'open' : 'shut'; },                  /* shell: open iff open === true */
    set_afw_block: function (c) { return c.open === false ? 'shut' : 'open'; },               /* shell: blocked iff open === false */
    /* set_steam_dump: the MODE button (MANUAL also when only a pct is sent, as the shell reads it) */
    set_steam_dump: function (c) { return (c.mode === 'manual' || (c.mode === undefined && c.pct !== undefined)) ? 'manual' : String(c.mode); },
    set_auto_setpoint: function (c) { return String(c.channel_id); }                         /* the channel is the sense; the value a magnitude */
  };
  /* The pool's cmd actions with NO sense to discriminate: no payload, a magnitude only, or (rods) a family the rows
   * grade on position. Listed so the §SENSE check can tell "decided" from "never looked at". */
  var CMD_NO_SENSE = { open_accumulator_valve: 1, close_accumulator_valve: 1, close_block_valve: 1, open_block_valve: 1,
    latch_turbine: 1, plot_1m_point: 1, reset_rps: 1, scram: 1, manual_scram: 1, rod_nudge: 1,
    set_load_target: 1, set_load_rate: 1, set_pressure_setpoint: 1, set_steam_dump_setpoint: 1, set_rhr_hx: 1, set_feed_pump_speed: 1,
    set_channel_flow: 1, set_recirc_flow: 1, set_rcic: 1 };
  InstructorLayer.cmdSenseClass = function (action) {
    if (action === 'inject_failure' || action === 'set_trip_block') return 'keyed';
    if (CMD_SENSE[action]) return 'sense';
    if (SENSE_ACTIONS[action]) return 'onoff';
    if (CMD_NO_SENSE[action]) return 'none';
    return null;
  };
  // Does `command` count as having performed the step whose authored command is
  // `stepCmd`? Family match, plus a discriminator for the actions where the family
  // alone is too coarse: several DIFFERENT steps can share one action and would
  // otherwise check each other off. `inject_failure` is keyed by failure_id;
  // `set_trip_block` by trip_id, so blocking the power-range trip does not also
  // tick the intermediate-range step (the startup net needs BOTH — #202 item 6).
  InstructorLayer.prototype._cmdEvidence = function (stepCmd, command) {
    if (!stepCmd || !command || !command.action) return false;
    if (!this._sameFamily(stepCmd.action, command.action)) return false;
    if (stepCmd.action === 'inject_failure') return stepCmd.failure_id === command.failure_id;
    /* THE SENSE, NOT JUST THE ROW (#731, owner playtest #724 item 13: "When i unblocked the
     * trip the step thought i had blocked it and checked off the step. this would have left me
     * in a condition where the trip would have fired and ended my playthrough."). `trip_id`
     * alone made `set_trip_block {blocked:false}` evidence for a step that asks for a BLOCK —
     * the one direction that is unsafe. `blocked !== false` is the shell's own convention
     * (pwr2_shell.js set_trip_block): an absent flag means block. */
    if (stepCmd.action === 'set_trip_block') {
      return stepCmd.trip_id === command.trip_id &&
             (stepCmd.blocked !== false) === (command.blocked !== false);
    }
    /* …AND THE SAME RULE FOR EVERY ON/OFF ACTUATION (#741 quality pass, 2026-09-13). #731 fixed
     * the sense for trip blocks and left the identical hole one card over: these actions each
     * drive a pair of buttons that sit side by side, and a family match alone made the WRONG
     * button evidence for the step.
     *
     * FOUND BY REPRODUCTION, not by reading: #739 gave `pwr_cooldown` step 3 a pure `cmd` entry
     * for `set_hpi {active:false}` ("press STOP on ECCS"), and pressing START — `set_hpi
     * {active:true}`, the button immediately above it on the same card (pwr_board_wiring :602 /
     * :603) — ticked the entry green. Worse than #731's case, because that entry deliberately
     * carries NO predicate sibling (there is nothing observable behind securing an idle pump),
     * so nothing could contradict the false tick: the player got a green step AND high-pressure
     * injection running into a cooldown.
     *
     * `set_rhr` is in the list for the same reason and `set_spray` is not: spray carries a `pct`
     * as well as an open/shut sense, and `set_spray {open:true, pct:50}` vs `{open:false}` is
     * already discriminated by the predicate entries the spray steps carry. Keep this list to
     * actions whose ONLY payload is the sense — adding one whose payload matters would make the
     * check narrower than the step and reintroduce the soft-lock #697 is about. */
    if (SENSE_ACTIONS[stepCmd.action]) {
      /* `set_rcp` and `set_charging_pump` carry the sense as `running`, not `active` (pwr2_shell.js
       * set_rcp: `c.running === false` secures). Reading `active` alone made OFF and ON both "on",
       * so either button ticked a row that asked for the other (#670 Fable pass, 2026-10-14). */
      var on = function (c) { return c.running !== undefined ? c.running !== false : c.active !== false; };
      return on(stepCmd) === on(command);
    }
    if (CMD_SENSE[stepCmd.action]) return CMD_SENSE[stepCmd.action](stepCmd) === CMD_SENSE[stepCmd.action](command);   /* #965 */
    return true;
  };

  InstructorLayer.prototype._followAllows = function (st, command) {
    if (ALWAYS_ALLOWED.indexOf(command.action) !== -1) return true;
    if (!st || !st.cmd) return false;                       // observation step: look, don't touch
    if (!this._sameFamily(st.cmd.action, command.action)) return false;
    if (st.cmd.action === 'inject_failure') return st.cmd.failure_id === command.failure_id;
    return true;
  };

  // Wrong-action commentary: a generic two-register template built from the step
  // (a per-step authored `wrong: {learning, industry}` overrides it when present).
  InstructorLayer.prototype._wrongActionText = function (st) {
    if (st && st.wrong) return st.wrong;
    if (!st) return {
      learning: 'Hold on — just observe for this step. Watch the indications described, then press Next.',
      industry: 'Observation step. No manipulations. Advance when the indication is verified.',
    };
    var control = st.control || 'the indicated control';
    var firstSentence = (st.text || '').split(/(?<=[.!?])\s/)[0] || '';
    return {
      learning: 'Not yet — this step asks you to use "' + control + '". ' + firstSentence,
      industry: 'Off-procedure. Current step: ' + control + (st.target ? ' — ' + st.target : '') + '.',
    };
  };

  // Blocked-command result: distinguishable from M4's success (null) and error
  // shapes so the UI can show why nothing happened. The commentary also lands in
  // the instructor card via pendingMessage on the next broadcast.
  InstructorLayer.prototype._blocked = function (msg) {
    if (msg) this.pendingMessage = msg;
    var text = msg ? (msg[this.register] || msg.learning) : 'The Instructor has restricted this action for now.';
    // Chat-mode scenarios voice the gate denial in the transcript (in-character
    // supervisor line), deduped so repeated blocked clicks don't spam the log.
    if (msg && this.mode === 'scenario' && this.scenario && this.scenario.chat) {
      var last = this.chatLog[this.chatLog.length - 1];
      if (!last || last.learning !== (msg.learning || msg.industry)) {
        this._appendChat([{ speaker: msg.speaker || 'sup', learning: msg.learning, industry: msg.industry }], this._lastSimTime);
      }
    }
    return { type: 'blocked', code: 'GATED_BY_INSTRUCTOR', message: text };
  };

  // ================================================================ free-play debrief (#818)
  /* WHAT JUST HAPPENED, IN FREE PLAY. Before this, a trip or an injected failure in free play
   * left the Instructor tab showing its welcome text — measured on fe99ea88, a 100 % Large LOCA
   * from full power: the tab was unchanged at 0:26, 1:17 and 7:09 while the board filled with
   * eighteen alarms.
   *
   * The shape is the reviewers' agreed one (#818): no live verdict, a short debrief of 2-4
   * lines — what the alarms and indications say happened, what the automatic systems did, the
   * parameters worth watching with their present values, and whether the readings have
   * settled. The instructor gives context and never directs (#212): every sentence below is an
   * observation of the board, never an instruction the player could fail to follow.
   *
   * HARD RULE 1: everything here is read from `instruments`, `alarms`, the protection system's
   * own latch and trip record (`rps_state`) and the list of failures the player injected
   * (`active_failures`) — never from `true_state`. A failed instrument fools this debrief
   * exactly as it fools the player, which is the honest behaviour for a voice that reads the
   * board. (run_coach gates the absence of `true_state` in this section.)
   *
   * The event starts on the protection system's trip latch rising or a new injected failure,
   * whichever comes first; later trips and failures fold into it until the readings settle.
   * A rewind (the clock going backwards) or a new history (timeline_epoch) drops it. */
  var COACH = {
    sample_s: 5,      // plant seconds between history samples
    keep_s: 1200,     // history kept (three samples at 3600x span 720 s — see coachSteadyFor)
    trend_s: 120,     // the change over the last two plant-minutes (coachRate)
    /* THE TREND WORDS (owner, 2026-12-27: "the line at the bottom kept jumping between different text as the pressurizer and SG levels jumped back and
     * fourth between steady and falling making it unreadable"). MEASURED before, seal leak at full power: a word was one noisy reading against another two
     * minutes old, with one limit for going in and out, and the last line changed its wording 103 times a minute at 1x, 31 at 10x, 22 at 60x. See coachWords. */
    look_s: 240,      // plant seconds a word looks back: a line fitted through every sample of them
    least_s: 60,      // plant seconds it needs before it says that a slow reading moves
    leave: 0.5,       // it goes in at `still` and out at this share of it
    fast_s: 30,       // a reading that has moved 1.5 x `band` in this time is said at once, with no hold
    hold_s: 8,        // seconds of the PLAYER'S time a word stays, unless the reading moves fast
    turn_s: 2,        // the same before a reading that turns back by a band turns its word
    hold_max_s: 900,  // plant seconds that end the hold too: 8 s are 80 plant-minutes at 600x
    turn_max_s: 60,   // the same for a turn
    settle_s: 300,    // readings that have not moved for this long count as steady
    /* the most a reading may wander inside settle_s and still count as not moving */
    /* MEASURED 2026-10-01, full stack from hot full power: after a manual trip the pressure
     * controller cycles about 15-30 psi per 5 min for the better part of an hour and
     * pressurizer level converges at 1-3 % per 5 min, so these bands call a post-trip plant
     * steady after about 50 plant-minutes, a tube rupture once its steam generator stops
     * filling (~40 min), and a large break once the pressure stops falling (~25-30 min). */
    band: { p: 30 / 145.038, pz: 2, sg: 1.5, cet: 2 / 1.8, scm: 2 / 1.8 },
    /* the per-minute rate under which a reading's trend word is "steady" */
    still: { p: 10 / 145.038, pz: 0.5, sg: 0.5, cet: 1 / 1.8, scm: 1 / 1.8 },
  };
  var COACH_PSI = 145.038;
  function cRound(v, d) { var m = Math.pow(10, d || 0); var r = Math.round(v * m) / m; return (r === 0 ? 0 : r).toFixed(d || 0); }
  function cTemp(c) { return cRound(c * 1.8 + 32) + ' °F (' + cRound(c) + ' °C)'; }
  function cDelta(c) { return cRound(c * 1.8) + ' °F (' + cRound(c) + ' °C)'; }
  /* "psi", the board's and the manual's convention (absolute, unmarked) — not "psia" (#818 review) */
  function cPress(mpa) { return cRound(mpa * COACH_PSI) + ' psi (' + cRound(mpa, 2) + ' MPa)'; }
  function cPct(v) { return cRound(v) + ' %'; }
  function cRel(s) { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function cAbs(t) {
    t = Math.max(0, Math.floor(t));
    var h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
    return 'T+' + (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  /* The five readings the debrief names. */
  var COACH_WATCH = [
    { k: 'cet', id: 'core_exit_temp', L: 'Core exit temperature', I: 'Core exit temp', val: cTemp },
    { k: 'scm', id: 'subcooling_margin', L: 'Subcooling margin', I: 'Subcooling margin', val: cDelta },
    { k: 'p', id: 'primary_pressure', L: 'Reactor coolant pressure', I: 'Pressurizer pressure', val: cPress },
    { k: 'pz', id: 'pzr_level', L: 'Pressurizer level', I: 'Pressurizer level', val: cPct },
    { k: 'sg', id: 'sg_level', L: 'Steam generator level', I: 'SG narrow-range level', val: cPct },
  ];
  /* What the automatic systems did — each an indication that was OFF just before the event. */
  var COACH_ACTIONS = [
    { k: 'trip', L: 'reactor trip', I: 'reactor trip', on: function (I, rp) { return !!(rp && rp.scrammed); } },
    { k: 'turbine', L: 'turbine trip', I: 'turbine trip', on: function (I) { return I.turbine_tripped === true; } },
    { k: 'dumps', L: 'steam dumps opened', I: 'steam dumps open', on: function (I) { return I.steam_dump_valve > 5; } },
    { k: 'porv', L: 'pressurizer relief valve opened', I: 'PORV open', on: function (I) { return I.porv_indicator === 'open'; } },
    { k: 'si', L: 'safety injection (emergency core cooling) started', I: 'safety injection', on: function (I) { return I.hpi_active === true; } },
    { k: 'afw', L: 'auxiliary feedwater pumps started', I: 'AFW pumps start', on: function (I) { return I.afw_pump_running === true; } },
    { k: 'fwiso', L: 'main feedwater isolated', I: 'feedwater isolation', on: function (I) { return I.mfw_isolated === true; } },
    { k: 'msiv', L: 'main steam isolated', I: 'MSIV closure', on: function (I) { return I.msiv_open === false; } },
    { k: 'acc', L: 'accumulators injecting', I: 'accumulator injection', on: function (I) { return I.accumulators_discharging === true; } },
    { k: 'spray', L: 'containment spray started', I: 'containment spray', on: function (I) { return I.ctmt_spray_active === true; } },
    { k: 'sgsafety', L: 'steam generator safety valves lifted', I: 'SG safeties lifted', on: function (I) { return I.sg_safety_open === true; } },
  ];
  /* The protection system's own trip record (`rps_state.last_trip_reason`, the PWR2
   * protection table's id) in each register. */
  var COACH_TRIP_CAUSE = {
    ot_delta_t: ['the overtemperature trip (the core\'s temperature rise was too high for the present pressure)', 'overtemperature delta-T'],
    op_delta_t: ['the overpower trip (the core\'s temperature rise showed too much power)', 'overpower delta-T'],
    hi_pzr_press: ['high pressurizer pressure', 'high pressurizer pressure'],
    lo_pzr_press: ['low pressurizer pressure', 'low pressurizer pressure'],
    sr_high_flux: ['a high source-range neutron level', 'source range high flux'],
    ir_high_flux: ['a high intermediate-range neutron level', 'intermediate range high flux'],
    hi_flux_lo: ['high neutron power (low setting)', 'power range high flux, low setpoint'],
    hi_flux_hi: ['high neutron power', 'power range high flux, high setpoint'],
    lo_flow: ['low reactor coolant flow', 'low loop flow'],
    hi_pzr_level: ['high pressurizer level', 'high pressurizer level'],
    sg_lolo_level: ['very low steam generator level', 'steam generator low-low level'],
    turbine_trip: ['the turbine trip', 'turbine trip'],   // saves made before #933 only
    safety_injection: ['the safety injection signal', 'safety injection'],
    manual: ['the manual trip button', 'manual trip'],
    'manual scram': ['the manual trip button', 'manual trip'],
  };
  function coachRead(snap, t) {
    var af = snap.active_failures || [], fails = {};
    af.forEach(function (f) { if (f && f.id) fails[f.id] = f; });
    var al = {};
    (snap.alarms || []).forEach(function (a) { if (a && a.state && a.state !== 'clear') al[a.id] = a; });
    var rp = snap.rps_state || {};
    /* COPIES, not references: an engine may hand back the same instruments object every
     * broadcast and update it in place, which would make "just before the event" read the
     * present (measured: every automatic action but the trip went unreported). */
    var I = {}, src = snap.instruments || {}, cs = snap.control_state || {};
    for (var k in src) I[k] = src[k];
    return { t: t, epoch: snap.metadata ? snap.metadata.timeline_epoch : null, I: I,
             rp: { scrammed: !!rp.scrammed, last_trip_reason: rp.last_trip_reason || null }, scrammed: !!rp.scrammed,
             C: { afw_auto: cs.afw_auto, si_running: cs.eccs_pumps_running === true, block_open: cs.porv_block_open !== false, simple: cs.simplified === true, feed_auto: cs.feed_coupled === true, feed_pct: cs.feed_demand_pct, si_blocked: !!(rp.trip_blocks && rp.trip_blocks.si_trip) }, fails: fails, failIds: af.map(function (f) { return f.id; }), alarms: al };
  }
  function coachSample(I) {
    return { p: I.primary_pressure, pz: I.pzr_level, sg: I.sg_level, cet: I.core_exit_temp, scm: I.subcooling_margin };
  }
  /* change per plant-minute over the last trend_s, from the history plus the present reading */
  function coachBack(c, t, span) {
    var back = null;
    for (var i = c.hist.length - 1; i >= 0; i--) { if (c.hist[i].t <= t - span + 1e-6) { back = c.hist[i]; break; } }
    if (!back && c.hist.length) back = c.hist[0];
    return back && t - back.t > 1 ? back : null;
  }
  function coachRate(c, k, now, t, span) {
    var back = coachBack(c, t, span || COACH.trend_s);
    if (!back) return 0;
    var v0 = back.v[k], v1 = now[k];
    if (!isFinite(v0) || !isFinite(v1)) return 0;
    return (v1 - v0) / ((t - back.t) / 60);
  }
  /* the slope of k, per plant-minute, of a line fitted through the samples from `from` on; at least three of them, however far apart the broadcasts are (3600x: 360 s), or with `only` none before `from`; null where there are not */
  function coachFit(c, k, from, t, only) {
    var H = c.hist, i = H.length, n = 0, a = 0, b = 0, d = 0, e = 0, x, v;
    while (i-- && (H[i].t >= from || !only && n < 3)) { v = H[i].v[k]; if (!isFinite(v)) continue; x = (H[i].t - t) / 60; n++; a += x; b += v; d += x * x; e += x * v; }
    x = n * d - a * a; return n < 3 || !(x > 1e-9) ? null : (n * e - a * b) / x;
  }
  /* ONE WORD FOR EACH READING, held in c.words: { w: -1 | 0 | 1, at: the player's second it was set, atT: the plant second, from: the plant second the fit may start at, x and xt: the
   * furthest the reading has gone the way the word says, and when, turn: when it last turned back }. The list and the last line both read it.
   * The player's time is plant time over the speed asked for: the layer has no clock of its own, and a replay gives the same words. */
  function coachWords(c, now, t, speed) {
    c.wall = (c.wall || 0) + Math.max(0, t - (c.wordT == null ? t : c.wordT)) / Math.max(1, speed || 1); c.wordT = t;
    var W = c.words || (c.words = {}), H = c.hist;
    Object.keys(COACH.still).forEach(function (k) {
      var q = W[k] || (W[k] = { w: 0, at: -Infinity, atT: -Infinity, from: c.t0, x: now[k], xt: t, turn: -Infinity }), still = COACH.still[k], v = now[k], to = q.w, ref = null, i;
      if (!isFinite(v)) return;
      function set(w) { q.w = w; q.at = c.wall; q.atT = t; q.x = v; q.xt = t; }
      function held(s, max) { return c.wall - q.at >= s || t - q.atT >= max; }
      /* A TURN: back by a full band from the furthest it went. The word turns with it, and everything before the turn is forgotten: both ways in below would still see the old course. */
      if (q.w && (v - q.x) * q.w > 0) { q.x = v; q.xt = t; }
      if (q.w && (q.x - v) * q.w >= COACH.band[k]) { if (held(COACH.turn_s, COACH.turn_max_s)) { q.turn = q.from = q.xt; set(-q.w); } return; }
      for (i = H.length - 1; i >= 0 && H[i].t >= q.turn; i--) { ref = H[i]; if (ref.t <= t - COACH.fast_s) break; }
      var d = ref ? v - ref.v[k] : 0;
      if (Math.abs(d) >= 1.5 * COACH.band[k] && Math.abs(d) / Math.max(1, (t - ref.t) / 60) >= still) { if (Math.abs(d) >= 2 * COACH.band[k]) c.jumpT = t; q.from = ref.t < t - 2 * COACH.fast_s ? ref.t : t; if (d * q.w <= 0) set(d > 0 ? 1 : -1); return; }   // a trip, a fast fall: at once
      if (t - q.from < COACH.least_s) return;
      var r = coachFit(c, k, Math.max(q.from, t - COACH.look_s), t, true); if (r === null) return;
      /* a line through one minute of readings is less sure than one through two: MEASURED, steam generator level called falling at 60 s by its own noise */
      if (Math.abs(r) >= still * Math.max(1, 2 - (t - q.from - COACH.least_s) / 60)) to = r > 0 ? 1 : -1; else if (r * q.w < still * COACH.leave) to = 0;
      if (to !== q.w && held(COACH.hold_s, COACH.hold_max_s)) set(to);
    });
    if (Object.keys(W).some(function (k) { return W[k].w; })) c.moved = true;
  }
  function coachSteadyFor(c, t, loose) {
    if (t - c.t0 < COACH.settle_s) return false;
    /* THE WINDOW HOLDS THREE SAMPLES SPANNING settle_s WHATEVER THE BROADCAST SPACING (#818
     * review). It used to be "the samples inside the last settle_s, at least 3" — at 3600x a
     * broadcast is 360 plant-seconds, so the window never held more than one and "steady" was
     * never said. Two samples bracketing settle_s were tried and REJECTED, measured: a manual trip
     * from full power read steady at 21.0 plant-minutes at 3600x against 45.1 at 60x, because two
     * end points cannot see the pressure controller cycling between them. So the window reaches
     * back as far as it must to hold three samples (720 s at 3600x) and span settle_s (one
     * sample at or before its start — at dense spacing that is the only addition). */
    var win = [], i;
    for (i = c.hist.length - 1; i >= 0; i--) {
      win.unshift(c.hist[i]);
      if (win.length >= 3 && win[win.length - 1].t - c.hist[i].t >= COACH.settle_s - 1e-6) break;   // the last sample, not t: broadcasts are not 5.00 s apart, and the next line came out false every other sample
    }
    if (win.length < 3 || win[win.length - 1].t - win[0].t < COACH.settle_s - 1e-6) return false;
    return Object.keys(COACH.band).every(function (k) {
      var mn = Infinity, mx = -Infinity;
      win.forEach(function (s) { var v = s.v[k]; if (isFinite(v)) { if (v < mn) mn = v; if (v > mx) mx = v; } });
      return !(mx - mn > COACH.band[k] * (loose || 1));
    });
  }

  /* THE ONE FREE-PLAY PREDICATE (#818 review). No scenario or guided procedure, and no walkthrough
   * still RUNNING — a finished walkthrough leaves its card up but the plant is the player's again.
   * The debrief below, the service's Retry checkpoint and the UI's Inject Failure tab all ask this
   * one question (the snapshot carries it as `instructor.free_play`); three hand-written copies
   * disagreed on a completed walkthrough — the tab came back, the debrief and Retry did not. */
  InstructorLayer.prototype.isFreePlay = function () {
    return !this.mode && !(this.checklist && !this.checklist.complete);
  };

  InstructorLayer.prototype._coachStep = function (snap, t) {
    /* free play only: a scenario, a guided procedure or a running walkthrough owns the tab */
    if (!this.isFreePlay()) { this._coach = null; this._coachPrev = null; return; }
    var I = snap && snap.instruments;
    if (!I || I.core_exit_temp === undefined || I.subcooling_margin === undefined) {
      this._coach = null; this._coachPrev = null; return;
    }
    var prev = this._coachPrev;
    var epoch = snap.metadata ? snap.metadata.timeline_epoch : null;
    if (prev && (t < prev.t - 1e-6 || epoch !== prev.epoch)) { this._coach = null; prev = null; }
    var cur = coachRead(snap, t);
    if (!prev) { this._coachPrev = cur; return; }   // a baseline: anything already standing is not news
    var newTrip = cur.scrammed && !prev.scrammed;
    var newFails = cur.failIds.filter(function (id) { return !prev.fails[id]; });
    var c = this._coach;
    if (newTrip || newFails.length) {
      if (!c || c.settledAt != null) {
        /* an injection happened at the instant of the previous broadcast; a trip somewhere in
         * the interval since, so it is stamped when it is first seen */
        c = this._coach = { seq: ++this._coachSeq, t0: newFails.length ? prev.t : t, before_t: prev.t, pre: prev,
                            trip_t: null, trip_cause: null, fails: [], actions: {}, alarms: [],
                            seen: {}, hist: [{ t: prev.t, v: coachSample(prev.I) }], lastSample: prev.t, settledAt: null };   // the reading before the event: at 600x the first broadcast after it is a minute on, and shows the whole fall
        Object.keys(prev.alarms).forEach(function (id) { c.seen[id] = true; });
      }
      newFails.forEach(function (id) { c.fails.push({ id: id, t: prev.t }); });   // injected between the two broadcasts
    }
    if (c) {
      if (cur.scrammed && c.trip_t == null && (newTrip || c.pre.scrammed === false)) {
        c.trip_t = t; c.trip_cause = cur.rp.last_trip_reason || null;
      }
      COACH_ACTIONS.forEach(function (a) {
        if (c.actions[a.k] == null && a.on(cur.I, cur.rp) && !a.on(c.pre.I, c.pre.rp)) c.actions[a.k] = t;
      });
      Object.keys(cur.alarms).forEach(function (id) {
        if (c.seen[id]) return;
        c.seen[id] = true;
        var a = cur.alarms[id];
        c.alarms.push({ label: a.tile_label || id, prio: a.priority, t: t });
      });
      if (t - c.lastSample >= COACH.sample_s - 1e-6) {
        c.hist.push({ t: t, v: coachSample(cur.I) });
        c.lastSample = t;
        while (c.hist.length && c.hist[0].t < t - COACH.keep_s) c.hist.shift();
      }
      var nowS = coachSample(cur.I);
      /* hysteresis: once steady, it takes twice the movement to call it changing again, so a
       * controller cycling at the edge of a band does not flip the line back and forth */
      var loose = c.settledAt != null ? 2 : 1;
      coachWords(c, nowS, t, snap.metadata && snap.metadata.time_acceleration);
      /* a jump is not steady, though the next sample, up to 5 s on, has not seen it yet (gauntlet, 1.12.0-rc7: the turbine trip pressed, "The readings have held steady for 5 plant-minutes"). Two bands, what `loose` allows a steady plant */
      var steady = c.jumpT !== t && coachSteadyFor(c, t, loose) && Object.keys(COACH.still).every(function (k) {
        var r = coachFit(c, k, t - COACH.trend_s, t); return !(Math.abs(r) >= COACH.still[k] * loose);
      });
      if (steady && c.settledAt == null) c.settledAt = t;
      else if (!steady) c.settledAt = null;
      if (steady) Object.keys(c.words).forEach(function (k) { var q = c.words[k]; if (q.w) { q.w = 0; q.at = c.wall; } });   // the last line then says that all of them hold
      coachPick(c, cur, t);
    }
    this._coachPrev = cur;
  };

  InstructorLayer.prototype._coachCatalog = function () {
    var cat = {};
    try {
      var list = (this.below && this.below.getFailureCatalog) ? this.below.getFailureCatalog() : [];
      list.forEach(function (f) { cat[f.id] = f; });
    } catch (e) { /* no catalog: the failure is named by its id */ }
    return cat;
  };

  /* WHAT TO DO NOW, after a trip (play-test 2026-12-26: "the reactor is safe, now do X" was missing). One state at a time, the first in COACH_ORDER that the BOARD's own readings show (HR1); null where none is certain
   * (a cold plant, no trip, the seconds in which the rods fall). MEASURED for every failure of the menu, seeds 42 and 7 (critic, 2026-12-26). What each line had wrong before:
   *   rods      the trip record is only a latch: with the rods stuck it said "shut down" at 64 % power. ROD MG TRIP brings power to 1 % in 45 s
   *   blackout  comes before injection: Safety injection START moves no water without power
   *   feed      asks for a LOW level: the pumps rest at 40 to 80 %, and with the steam dump shut the line came and went every second
   *   relief    a relief valve that reads open well below its opening pressure is stuck; the block valve ends it (manual 6.3.6)
   *   siDone    after a steam line break injection fills the pressurizer to 100 %: "leave it on" was wrong there. Subcooling, level AND a pressure that no longer falls, ten minutes in: at 8 s of that break the first two still read well
   *   low       very low pressure ALONE is a cooldown with its blocks in (1740 psi (12.0 MPa), subcooling 70 °F (39 °C), level steady), so a low level has to stand with it */
  /*   feedOver  the Simplified PWR (critic, 2026-12-26): its feed is set by hand and no trip stops it. "Nothing to do" stood while 100 % feed took Coolant temp to 537 °F (281 °C) and the level to 86 % in 90 s. DEMAND at 0, or AUTO,
   *             ends it (550 °F (288 °C) and rising within a minute). That plant has no auxiliary feed and no Safety injection, so none of the lines that name them are for it */
  var COACH_ORDER = ['rods', 'blackout', 'feedOver', 'feed', 'relief', 'siDone', 'si', 'low', 'alarms', 'failure', 'rest', null];
  /* a reading that trips a flag at one value and lets it go at another */
  function coachFlag(c, k, on, off) { var F = c.flags || (c.flags = {}); F[k] = F[k] ? !off : !!on; return F[k]; }
  function coachSees(c, cur, t) {
    var I = cur.I, A = cur.alarms, C = cur.C, since = t - c.trip_t, out = I.rods_fully_in === false, lvl = I.pzr_level, scm = I.subcooling_margin;
    if (I.fw_flow > 0.02 || I.afw_flow > 0.02) c.fed = t;
    if (I.afw_flow > 0.02) c.auxFed = t;
    var shut = I.afw_block_open === false, off = I.afw_pump_running !== true && C.afw_auto !== true;
    /* since the water last ran, since the trip, or since the player opened the way for it (it takes seconds to run again) */
    if (c.feedOut && !(shut || off)) c.fed = t; c.feedOut = shut || off;
    var noFeed = t - Math.max(c.fed == null ? -Infinity : c.fed, c.trip_t) > 45, sg = I.sg_level;
    var dry = coachFlag(c, 'dry', noFeed && sg < 30, !noFeed || sg > 35), idle = coachFlag(c, 'idle', noFeed && (shut || off) && sg < 45, !noFeed || !(shut || off) || sg > 55);
    var si = I.hpi_active === true || C.si_running, fall = -coachRate(c, 'p', coachSample(I), t, 120);   // MPa per plant-minute
    if (!si) c.siSince = null; else if (c.siSince == null) c.siSince = t;
    var back = coachFlag(c, 'back', si && t - c.siSince > 600 && scm > 30 && lvl > 22 && fall < 0.07, !si || scm < 25 || lvl < 15);   // 54 °F, 45 °F; 10 psi
    var stuck = coachFlag(c, 'stuck', !!A.porv_open && I.porv_indicator === 'open' && C.block_open && I.primary_pressure < 14.8 && since > 10, I.porv_indicator !== 'open' || !C.block_open);
    var low = coachFlag(c, 'low', scm < 11.1 || (lvl < 12 && I.primary_pressure < 13.1) || (lvl < 20 && I.primary_pressure < 12.41), scm > 15 && (lvl > 23 || I.primary_pressure > 13.8));
    var red = Object.keys(A).some(function (id) { return A[id].priority === 'critical' && id !== 'reactor_trip' && !(id === 'pzr_pressure_lolo' && C.si_blocked); });
    c.seesWhy = { shut: shut, off: off, dry: dry, low: low, auxFed: c.auxFed != null && t - c.auxFed < 900 };
    if (out) return since < 5 ? null : 'rods';
    if (A.sbo) return 'blackout';
    if (C.simple) {
      if (coachFlag(c, 'over', !C.feed_auto && C.feed_pct > 10 && since > 15 && sg > 45, C.feed_auto || !(C.feed_pct > 10) || sg < 35)) return 'feedOver';
      return !(I.tavg > 177) ? null : dry ? 'feed' : red ? 'alarms' : 'rest';
    }
    if (dry || idle) return I.tavg > 177 ? 'feed' : null;
    if (stuck) return 'relief';
    if (si) return back ? 'siDone' : 'si';
    if (low) return 'low';
    if (!(I.tavg > 177)) return null;
    return red ? 'alarms' : cur.failIds.length ? 'failure' : 'rest';
  }
  /* A line that has just gone does not come back within 30 plant-seconds, and a less urgent one waits until it has been true for 10: no reading at the edge of its limit makes the report flicker. */
  function coachPick(c, cur, t) {
    if (c.trip_t == null || !cur.scrammed) { c.nextId = null; return; }
    var id = coachSees(c, cur, t), was = c.nextId === undefined ? null : c.nextId, G = c.nextGone || (c.nextGone = {});
    if (id === was) { c.nextWait = null; c.nextWhy = c.seesWhy; return; }   // a line on its way out keeps its words
    if (was !== null) {
      if (G[id] != null && t - G[id] < 30) return;
      if (COACH_ORDER.indexOf(id) > COACH_ORDER.indexOf(was)) {
        if (!c.nextWait || c.nextWait.id !== id) c.nextWait = { id: id, t: t };
        if (t - c.nextWait.t < 10) return;
      }
    }
    G[was] = t; c.nextWait = null; c.nextId = id; c.nextWhy = c.seesWhy;
  }
  /* `brief`: the phone's one line; it always holds the one action, where there is one. */
  function coachNext(c, cur, R) {
    var w = c.nextWhy || {}, I = cur.I, si = I.hpi_active === true || cur.C.si_running, say = function (brief, l, i) { return { id: c.nextId, brief: brief, text: R ? i : l }; };
    switch (c.nextId) {
      case 'rods': return say('Rods still out. Press ROD MG TRIP twice.',
        'The rods did not go in. ' + (I.power_range > 5 ? 'The reactor is still running. ' : '') + 'On the Emergency tab, press ROD MG TRIP twice.',
        'Rods not fully inserted. ' + (I.power_range > 5 ? 'The reactor is still at power. ' : '') + 'Trip the rod drive MG set.');
      case 'blackout':
        var runs = I.fw_flow > 0.02 ? '' : ', and no water reaches the steam generator';   // main feed runs down for some seconds
        if (w.dry || w.off || w.shut) return w.shut ? say('No electric power. Open the auxiliary feed valve.', 'The plant has no electric power' + runs + '. Under Auxiliary feed, press OPEN beside Valve.', 'Station blackout. The AFW block valve is closed. Open it.')
          : say('No electric power. Press AUTO, Auxiliary feed.', 'The plant has no electric power' + runs + '. Under Auxiliary feed, press AUTO. That pump runs on steam.', 'Station blackout. AFW is secured. Place AFW in AUTO to start the turbine-driven pump.');
        return say('No electric power. Watch Steam generator level.',
          'The plant has no electric power. ' + (w.auxFed ? 'The steam-driven auxiliary feed pump still runs. ' : '') + 'Watch Steam generator level.' + (w.low || I.hpi_active === true ? ' Safety injection cannot pump water without power.' : ''),
          'Station blackout. ' + (w.auxFed ? 'The turbine-driven AFW pump is in service. ' : '') + 'Monitor SG level.' + (w.low || I.hpi_active === true ? ' The SI pumps have no power.' : ''));
      case 'feedOver': return say('Too much feed. Move DEMAND to 0, Feedwater.', 'The feedwater still runs as you set it, and it cools the reactor too much. Under Feedwater, move DEMAND to 0.', 'Main feedwater is still in manual at ' + Math.round(cur.C.feed_pct) + ' % and is overcooling the RCS. Reduce feedwater demand to 0.');
      case 'feed':
        if (cur.C.simple) return say('No feedwater. Press AUTO, Feedwater.', 'No water reaches the steam generator. Under Feedwater, press AUTO.', 'No feedwater flow to the SG. Place feedwater in AUTO.');
        var none = w.dry ? 'No water reaches the steam generator. ' : '', noneI = w.dry ? 'No feedwater flow to the SG. ' : '';
        return w.shut ? say('Open the auxiliary feed valve.', none + 'The auxiliary feed valve is closed. Under Auxiliary feed, press OPEN beside Valve.', noneI + 'The AFW block valve is closed. Open it.')
          : w.off ? say('Auxiliary feed is off. Press AUTO.', none + 'Auxiliary feed is off. Under Auxiliary feed, press AUTO.', noneI + 'AFW is secured. Place it in AUTO.')
          : say('No feedwater. Check Auxiliary feed.', none + 'Check Auxiliary feed.', noneI + 'Check the AFW lineup.');
      case 'relief': return say('Relief valve open. Press CLOSE, Block valve.', 'A relief valve is still open, and the reactor loses water. On the Emergency tab, press CLOSE beside Block valve.' + (si ? ' Leave Safety injection on.' : ''), 'PORV open below its setpoint. Shut the block valve.' + (si ? ' Leave SI in service.' : ''));
      case 'siDone': return say('Safety injection may stop. Press STOP.', 'Subcooling and Pressurizer level are back. You can press STOP under Safety injection now.', 'Subcooling margin and pressurizer level are restored. SI may be secured.');
      case 'si': return say('Safety injection is on. Leave it on.', 'Safety injection is on. Leave it on until Subcooling and Pressurizer level are back to normal.', 'SI is in service. Do not secure it until subcooling margin and pressurizer level are restored.');
      case 'low': return say('Press START under Safety injection.', 'Water or pressure in the reactor is low. If Safety injection is not on, press START under Safety injection.', 'RCS inventory or pressure is low. If SI has not actuated, start it manually.');
      case 'alarms': return say('The reactor is shut down. Press Alarms.', 'The reactor is shut down, but a red alarm is on. Press Alarms to see which one.', 'Reactor is tripped. A critical alarm is standing. Review the alarm list.');
      case 'failure': return say('The reactor is shut down. Press Alarms.', 'The reactor is shut down and still has cooling water. A failure is still present. Press Alarms to see what is on.', 'Reactor is tripped with a heat sink. A failure is still present. Review the alarm list.');
      case 'rest':
        /* the alarm that made the player think it was their doing: in from about 30 s after a trip at power, out by itself before five minutes. Not where it stood before the trip: then it is the player's own cooldown */
        var cool = cur.alarms.cooldown_rate_high && !c.pre.alarms.cooldown_rate_high && c.pre.I.power_range > 5;
        return say('You do not have to do anything now.', 'You do not have to do anything now. The plant cools the reactor by itself.' + (cool ? ' Coolant temp drops fast for about half a minute, then holds. The Cooldown Rate High alarm goes out by itself.' : ''),
          'No operator action is required. Decay heat removal is automatic.' + (cool ? ' The initial cooldown and the RCS COOLDOWN RATE HI alarm are expected.' : ''));
    }
    return null;
  }

  InstructorLayer.prototype._coachBlock = function () {
    var c = this._coach, cur = this._coachPrev;
    if (!c || !cur) return null;
    var R = this.register === 'industry' ? 1 : 0, I = cur.I, t = cur.t;
    var cat = this._coachCatalog();
    function name(id) { return (cat[id] && cat[id].display) || String(id).replace(/_/g, ' '); }
    var PRIO = { critical: 0, warning: 1, caution: 2 };

    /* 1. WHAT THE BOARD SAYS HAPPENED */
    var s1 = [];
    if (c.fails.length) {
      s1.push('You injected ' + c.fails.map(function (f) { return name(f.id); }).join(' and ') + ' at ' + cAbs(c.fails[0].t) + '.');
    }
    if (c.trip_t != null) {
      var cause = COACH_TRIP_CAUSE[c.trip_cause];
      var cw = cause ? cause[R] : (c.trip_cause ? String(c.trip_cause).replace(/_/g, ' ') : null);
      var lag = c.fails.length ? c.trip_t - c.fails[0].t : null;
      s1.push('The reactor tripped ' + (lag == null ? 'at ' + cAbs(c.trip_t) : lag < 3 ? 'almost at once' : cRel(lag) + ' later') +
              (cw ? ', on ' + cw : '') + '.');
    }
    /* A FAILURE THAT WAITS FOR A TRIGGER (#818 review, HARD RULE 1). Whether it has ACTED is the
     * plant's truth (getFailureArming reads e.g. the PORV's stuck latch), and a debrief that said
     * "armed, has not acted" — and fell silent once it had — told the player a stuck-open valve
     * behind a position light failed CLOSED. What is known by construction is only that the
     * player injected it and what sets it off; whether it has gone off is left to the
     * indications (the notes below read the PORV light, the pressure, the levels). So this reads
     * the CATALOG, never `active_failures[].armed`. */
    c.fails.forEach(function (f) {
      var def = cat[f.id];
      if (!cur.fails[f.id] || !def || !def.armed_text) return;
      var m = /^Armed — (.*?)\.?$/.exec(def.armed_text);
      if (m) s1.push(name(f.id) + ' was set to wait: it ' + m[1] + '. Whether that has happened shows only on the board.');
    });
    var firsts = c.alarms.filter(function (a) { return a.prio !== 'status'; }).slice()
      .sort(function (a, b) { return (a.t - b.t) || ((PRIO[a.prio] || 3) - (PRIO[b.prio] || 3)); }).slice(0, 3);
    s1.push(firsts.length ? 'First alarms: ' + firsts.map(function (a) { return a.label; }).join(', ') + '.'
                          : 'No alarms have come in.');
    var notes = [], pre = c.pre.I, sinceTrip = c.trip_t != null ? t - c.trip_t : null;
    if (sinceTrip != null && sinceTrip > 10 && I.power_range > 5) notes.push('Reactor power still reads ' + cPct(I.power_range) + ' after the trip.');
    if (I.subcooling_margin <= 0) notes.push('Subcooling margin is gone: the reactor coolant has reached boiling.');
    var dCp = (I.containment_pressure - pre.containment_pressure) * COACH_PSI, dSump = I.containment_sump_level - pre.containment_sump_level;
    var cParts = [];
    if (dCp > 0.5) cParts.push('pressure is up ' + cRound(dCp, 1) + ' psi (' + cRound(dCp / COACH_PSI * 1000) + ' kPa)');
    if (dSump > 2) cParts.push('sump level reads ' + cPct(I.containment_sump_level));
    if (cParts.length) notes.push('Containment ' + cParts.join(' and its ') + '.');
    /* a slow rise on BOTH the last one and two minutes, and not in the first 90 s after a trip,
     * where the level shrinks and swells back on its own (measured on a manual trip) */
    var nowI = coachSample(I);
    /* these two and "steady is not normal" below go out later than they come in: MEASURED on a tube leak, 39 changes of this line in 3 minutes at 10x */
    var dry = t - c.t0 > 60 && (sinceTrip == null || sinceTrip > 90) && I.fw_flow < 0.01 && I.afw_flow < 0.01;
    if (coachFlag(c, 'sgUp', dry && coachRate(c, 'sg', nowI, t, 60) > 0.3 && coachRate(c, 'sg', nowI, t, 120) > 0.3, !dry || coachFit(c, 'sg', t - COACH.trend_s, t) < 0.1)) {
      notes.push('Steam generator level is rising with no feedwater going in.');
    }
    if (I.porv_indicator === 'open') notes.push('The pressurizer relief valve indicates open.');
    if (coachFlag(c, 'pz0', I.pzr_level < 1, I.pzr_level > 3) && pre.pzr_level >= 5) notes.push('Pressurizer level is at the bottom of its scale.');
    if (pre.fw_flow >= 0.5 && I.fw_flow < 0.1) notes.push('Main feedwater flow has fallen from ' + cPct(pre.fw_flow * 100) + ' to ' + cPct(I.fw_flow * 100) + '.');
    s1 = s1.concat(notes.slice(0, 2));

    /* 2. WHAT THE AUTOMATIC SYSTEMS DID */
    var acts = COACH_ACTIONS.filter(function (a) { return c.actions[a.k] != null; })
      .sort(function (a, b) { return c.actions[a.k] - c.actions[b.k]; });
    var s2 = acts.length
      ? 'Automatic actions since ' + cAbs(c.t0) + ': ' + acts.slice(0, 7).map(function (a) {
          return a.L && R === 0 ? a.L + ' (+' + cRel(c.actions[a.k] - c.t0) + ')' : a.I + ' (+' + cRel(c.actions[a.k] - c.t0) + ')';
        }).join(', ') + (acts.length > 7 ? ', and ' + (acts.length - 7) + ' more' : '') + '.'
      : 'No automatic system has acted.';

    /* 3. WHAT TO WATCH, WITH THE PRESENT READINGS */
    var now = coachSample(I), items = [];
    COACH_WATCH.forEach(function (w) {
      var v = I[w.id];
      if (typeof v !== 'number' || !isFinite(v)) return;
      var q = c.words && c.words[w.k], trend = !q || !q.w ? 'steady' : (q.w > 0 ? 'rising' : 'falling');
      items.push({ k: w.k, label: R ? w.I : w.L, value: w.val(v), trend: trend });
    });
    /* mid-sentence: lower-case the first letter only, so a label's abbreviation ("SG") survives */
    function mid(l) { return /^[A-Z]{2}/.test(l) ? l : l.charAt(0).toLowerCase() + l.slice(1); }
    var s3 = 'Worth watching: ' + items.map(function (it) { return mid(it.label) + ' ' + it.value + ', ' + it.trend; }).join('; ') + '.';

    /* 4. SETTLED, OR STILL CHANGING */
    var s4, settled = c.settledAt != null;
    if (settled) {
      var mins = (t - c.settledAt + COACH.settle_s) / 60, stood = [5, 10, 15, 30, 60, 120, 240, 480].filter(function (m) { return m <= mins + 1e-6; }).pop() || 5;
      s4 = 'The readings have held steady for ' + stood + ' plant-minutes' + (stood > 5 ? ' or more' : '') + '.';
      var still = [];
      if (coachFlag(c, 'nScm', I.subcooling_margin < 5 / 1.8, I.subcooling_margin > 8 / 1.8)) still.push('subcooling margin is under 5 °F (3 °C)');
      if (coachFlag(c, 'nPz', I.pzr_level < 5, I.pzr_level > 7)) still.push('pressurizer level is under 5 %');
      if (coachFlag(c, 'nSg', I.sg_level < 10, I.sg_level > 12)) still.push('steam generator level is under 10 %');
      if (still.length) s4 += ' Steady is not the same as normal: ' + still.join(', and ') + '.';
    } else {
      /* the words of the list above, in its order, and no figures: they stand in the list, and a figure here made the sentence another one ten times a second */
      var going = function (w) { return items.filter(function (it) { return it.trend === w; }).map(function (it) { return mid(it.label); }).join(', ').replace(/, ([^,]*)$/, ' and $1'); };
      var fall = going('falling'), rise = going('rising');
      s4 = fall || rise
        ? 'Still changing. ' + (fall ? 'Falling: ' + fall + '.' : '') + (fall && rise ? ' ' : '') + (rise ? 'Rising: ' + rise + '.' : '')
        : (c.moved ? 'The readings have slowed. They' : 'No reading has moved much yet. The readings') + ' count as steady once nothing has moved for ' + Math.round(COACH.settle_s / 60) + ' plant-minutes.';
    }

    return {
      seq: c.seq,
      since: c.t0,
      before_t: c.before_t,
      next: coachNext(c, cur, R),
      title: c.fails.length ? name(c.fails[0].id) : 'Reactor trip',
      settled: settled,
      lines: [
        { kind: 'happened', text: s1.join(' ') },
        { kind: 'auto', text: s2 },
        { kind: 'watch', text: s3, items: items.map(function (it) { return { label: it.label, value: it.value, trend: it.trend }; }) },
        { kind: 'status', text: s4 },
      ],
    };
  };

  // ================================================================ output (§7)
  InstructorLayer.prototype.getMessage = function () {
    /* The standing trip comment is re-worded on each read from the ring (M5 writes `_rewindToIdx` just before the
     * block): a trip on the first tick after a step change, or a Rewind used since, moves the landing step. */
    if (this.checklist && this.checklist.scramMsg && this.pendingMessage) {
      this.pendingMessage = this._tripNoticeMsg();
    }
    return this.pendingMessage
      ? { message: this.pendingMessage[this.register] || null, message_register: this.register }
      : { message: null, message_register: this.register };
  };

  // The extended instructor block (Gameplay §5). Fixed shape: every key present,
  // null when inactive — free-play carries the same nulls the placeholder implied.
  InstructorLayer.prototype.getSnapshotBlock = function () {
    var base = this.getMessage();
    var f = this.follow;
    var st = (f && !f.done) ? f.proc.steps[f.idx] : null;
    // The ACTIVE checklist step, for the narrative block below (#670).
    var cklStep = (this.checklist && !this.checklist.complete)
      ? this.checklist.proc.steps[this.checklist.idx] : null;
    var cklStory = (cklStep && cklStep.story) ? cklStep.story : null;
    return {
      message: base.message,
      message_register: base.message_register,
      scenario_id: this.scenario ? this.scenario.id : null,
      current_beat_id: this.currentBeatId,
      // The beat whose BRANCHES are being watched (it has fired; the player is on its ask), or
      // null. The chat renders that beat's `ask_buttons` only then (#811 "Show me", 2026-10-09).
      branch_beat_id: this.branchWatch ? this.branchWatch.id : null,
      trend: this._trend ? { rev: this._trend.rev, series: this._trend.series.slice() } : null,
      scope: this.mode === 'scenario' && this._scope ? { rev: this._scope.rev, names: this._scope.names.slice() } : null,
      // Is a beat currently GATING progress? (#439, spec §4.) The UI tiers its
      // interrupt on this: a routine message cues the collapsed card's badge, a step
      // that blocks the player has to reach them even with another panel open, or the
      // instruction is lost silently and the mission looks broken rather than gated.
      // A boolean, not the gate list: which actions are blocked is the layer's business
      // and is already enforced here — the UI only needs to know that it matters.
      gated: this.activeGates.length > 0,
      /* The 1/M table the grader holds (RD.OneOverMCore): how many points, and the prediction
       * the panel prints off them, in steps (null = none printed). Read by the replay harness,
       * which grades `below_1m` off the same number the live row does. */
      one_over_m: this.oneOverM ? { points: this.oneOverM.points.length, gen: this.oneOverM.gen || 0,
                                    pred_steps: this._oneOverMPredSteps(this._lastSnapshot) } : null,
      /* THE FREE-PLAY DEBRIEF (#818) — null unless free play has an event to explain. */
      coach: this._coachBlock(),
      free_play: this.isFreePlay(),
      ui_policy: this.uiPolicy,
      highlight: this.mode === 'follow'
        ? (st && st.control ? { view: null, control_label: st.control, instrument_id: null } : null)
        : this.highlight,
      follow: f ? {
        procedure_id: f.procedure_id,
        step_index: f.idx,
        step_total: f.proc.steps.length,
        acc_met: f.accMetNow,
        graded_by: f.gradedBy,
        done: f.done,
        // Multi-check-off verdicts for the ACTIVE step ({met, obs, graded_by, implied}
        // per entry, order-parallel to the step's `accs`), or null on single-acc steps.
        // `implied` — this row latched on a sibling's threshold, not its own (`implied_by`).
        accs: f.accsState ? f.accsState.map(function (a) {
          return { met: a.met, obs: a.obs, graded_by: a.graded_by, implied: !!a.implied, overtaken: !!a.overtaken,
                   voided: a.voided || null, no_1m: !!a.no_1m,
                   pred_1m: (a.pred_1m == null ? null : a.pred_1m), prog: a.prog || null };
        }) : null,
      } : null,
      level_complete: this.levelComplete ? {
        title: this.levelComplete.title,
        outcome: this.levelComplete['outcome_' + this.register] || this.levelComplete.outcome,
        actions: this.levelComplete.actions,
      } : null,
      // Chat transcript (chat-mode scenarios only; null otherwise — fixed shape).
      // The log is passed by reference for per-broadcast economy; consumers
      // treat it as read-only. `rev` is the cheap change key.
      chat: (this.mode === 'scenario' && this.scenario && this.scenario.chat) ? {
        log: this.chatLog,
        total: this._chatTotal,   // lines ever logged; log[0] is line number total - log.length
        rev: this._chatRev,
        interactions: this._interact,
      } : null,
      // Auto-checklist (Path 3). Step text is NOT duplicated here — the UI reads
      // it from the same RD.MANUAL_PROCEDURES artifact, like follow mode.
      checklist: this.checklist ? {
        procedure_id: this.checklist.procedure_id,
        profile_key: this.checklist.profile_key,
        step_index: this.checklist.idx,
        step_total: this.checklist.proc.steps.length,
        steps_done: this.checklist.done.slice(),
        done_by: this.checklist.doneBy.slice(),
        acc_met: this.checklist.accMetNow && !this._rulePaused() && !this._sdOn(),   // the card, the clock and Continue all read a paused step as not done
        /* THE STEP'S OWN `cmd` FAMILY HAS DESCENDED since the step was entered (2026-09-24
         * layman pass 4, S-1). ui/app.js holds the walkthrough's auto speed at 1× until this is
         * true on a step whose `cmd` is the action, so the fast-forward buys the WAIT and never
         * the player's reading of the step (owner #796: speed the wait, not the action). */
        cmd_seen: !!this.checklist.cmdSeen,
        // The `accs` head active when that command last landed, or -1 (see handleCommand).
        cmd_head: (this.checklist.cmdSeenHead == null ? -1 : this.checklist.cmdSeenHead),
        /* THE SOLE ROW THE PLAYER'S OWN CASUALTY STOOD DOWN (#773/#788) — the display
         * name of the failure they injected, or null. `acc_met` is TRUE alongside it, so
         * without this the step would tick with nothing asserting it and nothing said;
         * ui/app.js renders the sentence off this field. `saw_voided` is the same fact
         * for the step's `saw` latch, which no other relief in this file can reach. */
        acc_voided: this.checklist.accVoided || null,
        saw_voided: this.checklist.sawVoided || null,
        /* THE REACTOR HAS TRIPPED AND THIS LEG DID NOT SCRIPT IT (#709). Recomputed every
         * tick, never latched, false on an exempt leg and false once the run is complete —
         * see `_stepChecklist`. `ui/app.js` draws the panel banner off this and joins it to
         * the card's render key; the instructor's comment is the other half. It changes NO
         * grading: `acc_met`, the per-row verdicts and the step index are untouched. */
        trip_notice: this._tripNotice(), trip_ok: tripOk(this.checklist),
        trip_rewind: this._tripNotice() ? this._tripRewind() : null,   // { step, presses }: the nearest start of a step that was not tripped
        trip_why: this._tripNotice() ? this.checklist.tripWhy || null : null,   // { learning, industry }: what tripped it
        /* #968 — the cooling-water line in both registers, or null: the player's own change if the step waits on it, else
         * the start that put the water back */
        cw_reset_notice: this.checklist.complete ? null
          : this._cwOffText(this.checklist) || InstructorLayer.cwResetText(this.checklist.cwResetC, this.checklist.cwFollows),
        /* #965 — the row the plant can no longer meet, and how many Rewind presses reach the step its `strand` names
         * (0 = unreachable). Verdicts only; the sentence stays in the pool (`strandNoticeMsg` builds it). */
        strand_notice: (function (self, c) {
          var stS = c.proc && c.proc.steps[c.idx], en = stS && stS.accs && c.strandRow >= 0 ? stS.accs[c.strandRow] : null;
          return en && en.strand ? { row: c.strandRow, to_step: en.strand.rewind_to, presses: self._strandPresses(en.strand) } : null;
        })(this, this.checklist),
        /* WATCHDOG_SPEC §4 — the ONE message the watchdog has up (broken or just fixed), or null. Verdicts plus the words in
         * both registers (`text`), built by `InstructorLayer.watchParts`; `hl` is the fix control's board label to pulse. */
        watch_notice: this._watchNotice(),
        alarms_ok: this._alarmIds(true), alarms_not: this._alarmIds(false),   // the step's listed alarms that are on: the expected raise, and another one
        graded_by: this.checklist.gradedBy,
        complete: this.checklist.complete,
        // #715 — whether the completion banner's `outcome` text is safe to show: re-graded
        // every tick off the leg's optional `outcome_guard` (see `_gradeOutcomeGuard`). null
        // while the checklist is still running (the question does not apply yet); true when
        // no guard is authored, so every leg but the one this fixed is unaffected.
        damaged: !!this.checklist.damaged,
        outcome_verified: this.checklist.complete ? (this.checklist.outcomeVerified !== false) : null,
        /* a SHORT step (`do`, RD.CklShort): which numbered actions the board shows done, and which `more_if` lines apply. Display only. */
        do_met: this._doMet(), do_ever: this._doEver(), when_on: this._shortWhen(), when_was: this._whenWas(), band_out: this._bandOut(), stand: this._standSay(), look: !!(this._lookSt && this._lookSt.on), do_wait: this._doWait(), do_tap: this._doTap(), do_num: this._doNum(), do_look: this._doLook(), windows: (this._wins || []).slice(), more_on: this._moreShown(), row_now: this._shortReads('accs', null), row_in: this._rowsIn(),
        // #619 item 4 — the step is satisfied and is holding for the player to acknowledge.
        awaiting_ack: !!this.checklist.awaitingAck,
        // #694 — this step's own `pause` fired and the service has been asked to stop the
        // clock (or already has). Sticky per-step, like `awaitingAck`: ui/app.js watches for
        // this to rise and calls pauseSim('walkthrough'), since a service-level pause is a
        // plant fact, not a broadcast the UI can wait on (the clock stopping IS what ends
        // the broadcasts). Cleared with the step it belonged to in `_checklistCheckOff`.
        paused: !!this.checklist.paused,
        /* `act_pause_s` — the hold above is THIS kind: the clock is stopped for a press the player
         * has not made. `act_hold_row` is the `accs` row asked for (-1 = the step's own `cmd`), so
         * the card can name it. `inject_in_s` is what is left of an `inject_delay_s` (0 = none). */
        act_hold: !!this.checklist.actHold,
        act_hold_row: (this.checklist.actHold && this.checklist.actAsk) ? this.checklist.actAsk.row : -1,
        inject_in_s: +(this.checklist.injectIn || 0),
        /* CAN "REWIND STEP" LAND? (#660 items 17-18). The button used to be drawn on
         * `step_index > 0` alone, which is a claim about the WALKTHROUGH when the thing it
         * depends on is the rewind RING — and the two come apart on a loaded save, which
         * clears the ring while the walkthrough's progress survives (measured 2026-09-08:
         * step_index 2 restored, checkpoints.length 0, the rewind refused with "no checkpoint
         * to rewind to" while the button sat lit). M5 fills this in from the ring itself. */
        rewind_ready: !!this._rewindReady,
        rewind_steps: this._rewindBack || 0, rewind_resumed: !!(this._rewindReady && (this._rewindResumed || [])[0]),   // what the button sends, and whether it lands where a saved game was loaded
        /* THE STEP NUMBER "REWIND STEP" LANDS ON (1-based, as the card prints "Step N of M"), or null — what the trip
         * banner names. M5 derives it from the very checkpoint the button restores (layman pass 2026-12-19, S-4). */
        rewind_to_step: (this._rewindReady && this._rewindToIdx >= 0) ? this._rewindToIdx + 1 : null,
        // Multi-check-off verdicts for the ACTIVE step (#244 item 8) — {met, obs,
        // graded_by, implied} order-parallel to the step's `accs`; null on single-acc
        // steps. `implied` — latched on a sibling's threshold (`implied_by`), not its own.
        // `voided` — the player's own named casualty took this row's gauge out (#773/#788).
        accs: this.checklist.accsState ? this._accsShown().map(function (a) {
          return { met: a.met, obs: a.obs, graded_by: a.graded_by, implied: !!a.implied, overtaken: !!a.overtaken,
                   voided: a.voided || null, no_1m: !!a.no_1m,
                   pred_1m: (a.pred_1m == null ? null : a.pred_1m), prog: a.prog || null };
        }) : null,
        /* THE LAST OUT-OF-TURN PRESS ON THIS STEP (#759) — `{ acc_index, blocked_by }`, both
         * indices into the step's own `accs`. `acc_index` is the row the press WOULD have
         * latched; `blocked_by` is the row that has to be met first, and is what the card
         * builds its sentence from. Null when nothing has been pressed out of turn.
         *
         * SUPPRESSED THE MOMENT THE BLOCKER LATCHES, here rather than by a second clear in the
         * runtime: the reason the note gives ("the counts are still rising") stops being true
         * at the same instant that row ticks, and re-deriving it from the live verdicts is the
         * only way the card cannot disagree with the grading — the same rule the ordered-row
         * muting already follows in ui/app.js. */
        out_of_turn: (function (c) {
          var o = c.outOfTurn, st8 = c.accsState;
          if (!o || !st8 || !st8[o.by] || st8[o.by].met) return null;
          return { acc_index: o.idx, blocked_by: o.by };
        })(this.checklist),
        // Precondition verdicts (#395): {met, obs, graded_by} order-parallel to
        // the procedure's `precond` array; null until first graded or when the
        // procedure authors none. Row text is NOT duplicated (same rule as steps).
        preconditions: this.checklist.precond
          ? this.checklist.precond.map(function (p) { return { met: p.met, obs: p.obs, graded_by: p.graded_by }; })
          : null,
        // Failure ids this step has fired behind the scenes (#670) — reset on every step
        // boundary, so it answers "what did THIS step break", not "what is broken".
        // `active_failures` remains the plant's own answer to the second question.
        injected: (this.checklist.injected || []).slice(),
        /* THE NARRATIVE BLOCK (#670) — the one place step CONTENT is duplicated into the
         * snapshot, and it is a deliberate exception to the rule two comments up. The renderer
         * reads `story` off the pool exactly as it reads `text`/`why`; this copy exists so a
         * gate, a headless probe or any non-pool consumer can see what the card is showing
         * without re-resolving the procedure artifact. ACTIVE STEP ONLY. */
        story: cklStory ? { clock: cklStory.clock || null, saw: cklStory.saw || null,
                            knew: cklStory.knew || null, did: cklStory.did || null } : null,
        crew: !!(cklStep && cklStep.crew),
      } : null,
    };
  };

  InstructorLayer.prototype.setRegister = function (value) { this.register = value; };
  // M5 → M6, written just before each snapshot assemble (#660 items 17-18). The rewind ring
  // is M5's; whether the walkthrough may offer "back one step" is a fact about that ring.
  InstructorLayer.prototype.setRewindReady = function (v, toIdx, ring, steps, tripped, resumed, back) {
    this._rewindResumed = (v && resumed) ? resumed : [];   // parallel to `ring`: laid when a saved game was loaded, not at the start of the step
    this._rewindBack = v ? back || 2 : 0;   // `steps` of the rewind command the button sends
    this._rewindTripped = (v && tripped) ? tripped : [];   // parallel to `ring`: that checkpoint's reactor was already tripped
    this._rewindSteps = steps || [];   // WATCHDOG_SPEC §6 — every step index (0-based) the ring holds a start checkpoint for, ready or not
    this._rewindReady = !!v;
    this._rewindRing = (v && ring) ? ring : [];   // #965 — the step index each successive Rewind press lands on
    this._rewindToIdx = (v && toIdx >= 0) ? toIdx : -1;   // the step Rewind lands on (0-based); M5 reads it off the ring slot the button restores
  };

  // ---------------------------------------------------- M5 consume-flags (no upward calls)
  // M5 polls these right after step(): layering stays snapshots-up/commands-down.
  InstructorLayer.prototype.consumeCheckpointRequest = function () {
    var r = this._checkpointRequested; this._checkpointRequested = false; return r;
  };
  InstructorLayer.prototype.consumeRewindRequest = function () {
    var r = this._rewindRequested; this._rewindRequested = null; return r;
  };
  InstructorLayer.prototype.consumeSpeedRequest = function () {
    var r = this._speedRequested; this._speedRequested = null; return r;
  };
  // #694 — a checklist step's fired event wants the clock stopped. One-shot like the
  // three above; the SERVICE decides how (simulation_service.js `_serviceInstructorRequests`
  // calls `this.stop()` directly — never through `_setSpeed`, which clamps 0 to 1).
  InstructorLayer.prototype.consumePauseRequest = function () {
    var r = this._pauseRequested; this._pauseRequested = false; return r;
  };
  // After a world-scope rewind sim time has moved backwards under a live scenario;
  // clamp the time anchors so time/delay triggers don't wait for time to re-elapse
  // past a future timestamp.
  InstructorLayer.prototype.rebaseTime = function (newSimTime) {
    if (this.scenarioStartTime !== null && this.scenarioStartTime > newSimTime) this.scenarioStartTime = newSimTime;
    if (this.lastBeatFireTime !== null && this.lastBeatFireTime > newSimTime) this.lastBeatFireTime = newSimTime;
  };

  // ============================================================ save/restore (§17)
  // Scenario progress only — the heavy state is the engine's (M5 §8). Content is
  // stored by id and re-resolved from the registries on restore.
  InstructorLayer.prototype.saveState = function () {
    return {
      register: this.register,
      mode: this.mode,
      scenario_id: this.scenario ? this.scenario.id : null,
      current_beat_id: this.currentBeatId,
      branch_watch_id: this.branchWatch ? this.branchWatch.id : null,
      fired_beats: Array.from(this.firedBeats),
      scenario_start_time: this.scenarioStartTime,
      last_beat_fire_time: this.lastBeatFireTime,
      active_gates: JSON.parse(JSON.stringify(this.activeGates)),
      pending_message: this.pendingMessage ? JSON.parse(JSON.stringify(this.pendingMessage)) : null,
      chat_log: this.chatLog.length ? JSON.parse(JSON.stringify(this.chatLog)) : null,
      chat_rev: this._chatRev,
      chat_total: this._chatTotal,
      beat_baseline: JSON.parse(JSON.stringify(this._beatBaseline || {})),
      trend: this._trend ? JSON.parse(JSON.stringify(this._trend)) : null,
      scope: this._scope ? JSON.parse(JSON.stringify(this._scope)) : null,
      watch_fired: this._watchFired.slice(),
      read_hold_s: this._readHoldS,
      last_action_time: this._lastActionTime,
      rod_hold: this._rodHold,
      interact: JSON.parse(JSON.stringify(this._interact)),
      ui_policy: this.uiPolicy ? JSON.parse(JSON.stringify(this.uiPolicy)) : null,
      highlight: this.highlight ? JSON.parse(JSON.stringify(this.highlight)) : null,
      level_complete: this.levelComplete ? JSON.parse(JSON.stringify(this.levelComplete)) : null,
      // The operator-action memory is PROGRESS, not scratch (#142). An
      // `operator_action` beat fires because a matching command descended since
      // the last beat fired, and this list is the only record that it did — so
      // dropping it on save meant a player who performed the action and then
      // saved (or hit an auto-checkpoint, or rewound) came back with the beat
      // still armed and no way to satisfy it but to do the action AGAIN. On a
      // one-shot action there is no again, and the scenario softlocks.
      actions_since_beat: JSON.parse(JSON.stringify(this._actionsSinceBeat)),
      follow: this.follow ? {
        procedure_id: this.follow.procedure_id,
        profile_key: this.follow.profile_key,
        idx: this.follow.idx, steps: this.follow.proc.steps.length,
        cmdSeen: this.follow.cmdSeen, sawSeen: this.follow.sawSeen,
        // acc_streak is the count of consecutive evaluations the step's `acc`
        // predicate has held; the step advances at ACC_STABLE_N. Restoring it as
        // 0 silently rewound a partly-earned step.
        acc_streak: this.follow.accStreak,
        done: this.follow.done,
        // per-entry multi-check-off latches (#244 item 8): met flags only — obs/
        // graded_by are derived and regrade on the first tick after restore. A
        // cmd-kind latch (a plotted point) cannot re-earn itself after a load.
        accs_met: this.follow.accsState
          ? this.follow.accsState.map(function (a) { return !!a.met; }) : null,
        accs_relief: accsRelief(this.follow.accsState),
      } : null,
      checklist: this.checklist ? {
        procedure_id: this.checklist.procedure_id,
        profile_key: this.checklist.profile_key,
        idx: this.checklist.idx, steps: this.checklist.proc.steps.length,   // the shape `idx` counts in (`splitSaved`)
        done: this.checklist.done.slice(),
        done_by: this.checklist.doneBy.slice(),
        cmdSeen: this.checklist.cmdSeen, sawSeen: this.checklist.sawSeen,
        acc_streak: this.checklist.accStreak,
        complete: this.checklist.complete,
        accs_met: this.checklist.accsState
          ? this.checklist.accsState.map(function (a) { return !!a.met; }) : null,
        accs_relief: accsRelief(this.checklist.accsState),
        accs_still: accsStill(this.checklist),   // how long a `stopped` check has run (#529)
        accs_open: this.checklist.accsState ? this.checklist.accsState.map(function (a) { return a.open == null ? null : a.open; }) : null,   // `drop`: what the number read when the step opened; absent in an older save: the reading at the load
        do_num: this._numSt && this._numSt.c === this.checklist && this._doNum() ? { v: this._numSt.v.slice(), at: this._numSt.at.slice() } : null,   // the number a short step's card worked out; absent in an older save: worked out again, or the number in the box when its check is ticked
        did_on: this.checklist.didOn && this.checklist.didOn.idx === this.checklist.idx ? JSON.parse(JSON.stringify(this.checklist.didOn)) : null,   // a short step's actions done once (`until.latch`); absent in an older save: none
        sd_t: typeof this.checklist.sdT === 'number' ? this.checklist.sdT : null,   // when the shutdown rods were last not all the way out; absent in an older save: no wait
        load_said: typeof this.checklist.loadSaid === 'number' ? this.checklist.loadSaid : null,   // the Load the player typed last; absent in an older save: not known
        wait_on: this.checklist.waitOn && this.checklist.waitOn.idx === this.checklist.idx ? JSON.parse(JSON.stringify(this.checklist.waitOn)) : null,   // the wait after the taps; absent in an older save: none
        alarm_st: this.checklist.alarmSt ? JSON.parse(JSON.stringify(this.checklist.alarmSt)) : null,   // which alarms that are on were expected when they came; absent in an older save: none that an earlier step left on
        look_on: this.checklist.lookOn && this.checklist.lookOn.idx === this.checklist.idx ? JSON.parse(JSON.stringify(this.checklist.lookOn)) : null,   // the lists the player opened (`look`); absent in an older save: none
        more_on: this._moreShown(),   // a short step's `more_if` lines already shown; absent in an older save: none
        /* #670 — the per-step-entry fired-set RIDES IN THE CHECKPOINT. A `scope:'full'` rewind
         * is a loadState of a saved checkpoint, so this is what makes "Rewind un-does the
         * injection and the step fires it again" true rather than an assumption. */
        fired: (this.checklist.fired || []).slice(),
        injected: (this.checklist.injected || []).slice(),
        /* `inject_delay_s` / `act_pause_s` — the two step clocks ride with the fired-set. The HOLD
         * itself is not saved (no hold is: `paused` is re-derived), only when the ask began, so a
         * load whose ask is already overdue takes the hold again on its first tick. */
        enter_t: (this.checklist.enterT == null ? null : this.checklist.enterT),
        act_ask: this.checklist.actAsk ? { key: this.checklist.actAsk.key, t0: this.checklist.actAsk.t0, row: this.checklist.actAsk.row } : null,
        /* #732 — the once-per-run precondition latch rides with them, for the same reason. The
         * REWIND button is a loadState of a checkpoint, so without this every rewind re-armed the
         * comment and the flicker came back one press at a time. Absent in an old save reads as
         * false, which is exactly the pre-#732 behaviour. */
        precond_said: !!this.checklist.precondSaid,
        /* #709 — the trip notice is armed by having seen the plant untripped during THIS run,
         * and a rewind is not a new run, so the arming rides the checkpoint for the same
         * reason `precond_said` does. Absent in an old save reads as false, which simply
         * re-arms on the first untripped broadcast — the conservative direction. */
        scram_armed: !!this.checklist.scramArmed,
        open_past: this.checklist.openPast || undefined,   // absent in an older save: that run was past its opening
        trip_cause: this.checklist.tripCause ? JSON.parse(JSON.stringify(this.checklist.tripCause)) : null,   // absent in an older save: taken from the protection system on the first tick
        cw_follows: this.checklist.cwFollows,
        cw_reset_c: this.checklist.cwResetC,   // #968; absent in an older save reads null: nothing was moved
        /* WATCHDOG_SPEC §7 — each watch's state rides the checkpoint, so a Rewind or load forgets a break that came after the
         * restored moment. Absent in an older save: every watch unarmed, re-armed from the steps already done on the next tick. */
        watch: JSON.parse(JSON.stringify(this.checklist.watch || {})),
        /* the Instructor's rules ride the checkpoint too: a Rewind to before the mistake forgets it */
        rules: this.checklist.rules ? JSON.parse(JSON.stringify(this.checklist.rules)) : null,
      } : null,
    };
  };

  InstructorLayer.prototype.loadState = function (state) {
    /* #965 round 2 (critic LOW 2): a strand notice lit when the player presses Rewind survives the restore as a one-line
     * "once more" until the ring reaches its step (`_strandTick`); the checkpoint it lands on carries no message of its own. */
    if (this._strandLit) this._strandCarry = this._strandLit;
    this._strandLit = null;
    this._clear();
    this.register = (state && state.register != null) ? state.register : 'learning';
    if (!state) return;
    // Checklist restore is independent of mode — it normally lives in free play
    // (mode null). Content is re-resolved by id, like follow.
    if (state.checklist) {
      var cs = state.checklist;
      var cpool = (RD.MANUAL_PROCEDURES && cs.profile_key) ? RD.MANUAL_PROCEDURES[cs.profile_key] : null;
      var cproc = null;
      if (cpool) for (var ci = 0; ci < cpool.length; ci++) if (cpool[ci].id === cs.procedure_id) cproc = cpool[ci];
      if (cproc) {
        cs = splitSaved(cs, cproc); cs = rowsSaved(cs, cproc.steps[cs.idx]);
        // acc_streak absent = a save written before #142; 0 is exactly what that
        // save used to restore as, so old saves keep their old behaviour.
        var cStreak = cs.acc_streak || 0;
        this.checklist = {
          proc: cproc, procedure_id: cs.procedure_id, profile_key: cs.profile_key,
          idx: cs.idx, done: (cs.done || []).slice(), doneBy: (cs.done_by || []).slice(),
          cmdSeen: !!cs.cmdSeen, sawSeen: !!cs.sawSeen,
          accStreak: cStreak, accMetNow: cStreak >= ACC_STABLE_N,
          gradedBy: null, complete: !!cs.complete,
          /* restore the per-entry latches; streaks/obs regrade live (#244 item 8). HOW a row
           * latched rides beside them in `accs_relief` (2026-10-15): before it, a row latched by
           * `implied_by` or by its row-level `overtaken` restored as a plain latch and the card drew
           * a plain tick for it (measured in Node after a save/load and a ring rewind: met:true,
           * overtaken:false). A save without the field (older) restores both as false — the old
           * behaviour, a missing note, never a wrong latch. */
          accsState: cs.accs_met ? cs.accs_met.map(function (m, i) {
            var a = reliefState(m, cs.accs_relief, i); if (cs.accs_open && cs.accs_open[i] != null) a.open = cs.accs_open[i]; a.bag = stillBag(cs.accs_still, cproc.steps[cs.idx], i); return a;
          }) : null,
          // Precondition VERDICTS are DERIVED state — never saved; the first step() tick
          // after a restore regrades them against the live plant.
          //
          // THE LATCH IS NOT DERIVED AND IS RESTORED (#732, quality pass 2026-09-12). The
          // comment above used to argue that re-raising is right because "a fresh session
          // deserves the warning again" — true of a file load, and WRONG of the path this
          // actually is most of the time: the walkthrough's own Rewind button goes through
          // loadState (simulation_service.js `_restoreCheckpoint`), so an undefined flag meant
          // every rewind re-armed the comment and handed the player the flicker back one press
          // at a time. A save written before this field restores false, i.e. unchanged.
          precond: null, precondMsg: false, precondSaid: !!cs.precond_said,
          // #670 — restored, not re-derived: a save written before this field is an empty set,
          // which is exactly what it used to behave as.
          fired: (cs.fired || []).slice(), injected: (cs.injected || []).slice(),
          didOn: cs.did_on ? JSON.parse(JSON.stringify(cs.did_on)) : null,
          sdT: typeof cs.sd_t === 'number' ? cs.sd_t : null,
          loadSaid: typeof cs.load_said === 'number' ? cs.load_said : null,
          waitOn: cs.wait_on ? JSON.parse(JSON.stringify(cs.wait_on)) : null,
          alarmSt: cs.alarm_st ? JSON.parse(JSON.stringify(cs.alarm_st)) : { t0: -1e9, on: {} },
          lookOn: cs.look_on ? JSON.parse(JSON.stringify(cs.look_on)) : null,
          moreOn: cs.more_on ? { idx: cs.idx, on: cs.more_on.slice() } : null,
          // absent on an older save: null, i.e. the delay and the ask start again from the load
          enterT: (cs.enter_t == null ? null : cs.enter_t), injectIn: 0,
          actAsk: cs.act_ask ? { key: cs.act_ask.key, t0: cs.act_ask.t0, row: cs.act_ask.row } : null, actHold: false,
          /* #709 — `scramExempt` is a property of the CONTENT, so it is recomputed from the
           * re-resolved proc rather than restored from the save: an edit to a leg must take
           * effect on an old save, and a stale exemption riding a checkpoint is exactly the
           * "certify the map, not the plant" shape. The arming IS per-run and is restored;
           * `scramSeen`/`scramMsg` are recomputed on the first tick after the load. */
          scramExempt: InstructorLayer.legScriptsScram(cproc),
          cwResetC: cs.cw_reset_c != null ? cs.cw_reset_c : null,
          cwFollows: cs.cw_follows !== false,
          openPast: !!cs.open_past, scramArmed: !!cs.scram_armed, scramSeen: false, scramMsg: false,
          tripCause: cs.trip_cause ? JSON.parse(JSON.stringify(cs.trip_cause)) : null,
          watch: cs.watch ? JSON.parse(JSON.stringify(cs.watch)) : {},
          rules: cs.rules ? JSON.parse(JSON.stringify(cs.rules)) : null,   // absent in an older save: nothing has been said
        };
        var dn = cs.do_num; this._numSt = { key: cs.procedure_id + '#' + cs.idx, c: this.checklist, v: dn ? dn.v.slice() : [], at: dn ? dn.at.slice() : [], stale: this._lastSnapshot || null, adopt: !dn && !!(cs.accs_met || []).some(Boolean) };
      } else if (typeof console !== 'undefined') {
        console.warn('InstructorLayer.loadState: checklist procedure "' + cs.procedure_id + '" not found — dropped.');
      }
    }
    if (!state.mode) return;

    if (state.mode === 'scenario') {
      var sc = (RD.SCENARIOS && RD.SCENARIOS[state.scenario_id]) || null;
      if (!sc) {
        if (typeof console !== 'undefined') console.warn('InstructorLayer.loadState: scenario "' + state.scenario_id + '" not in RD.SCENARIOS — degrading to free-play.');
        return;
      }
      this.mode = 'scenario';
      this.scenario = sc;
      this.currentBeatId = state.current_beat_id;
      this.firedBeats = new Set(state.fired_beats || []);
      this.branchWatch = null;
      if (state.branch_watch_id != null) {
        var beats = sc.beats || [];
        for (var i = 0; i < beats.length; i++) if (beats[i].id === state.branch_watch_id) this.branchWatch = beats[i];
      }
      this.scenarioStartTime = state.scenario_start_time;
      this.lastBeatFireTime = state.last_beat_fire_time;
      this.activeGates = state.active_gates || [];
      this.pendingMessage = state.pending_message || null;
      this.chatLog = state.chat_log || [];
      this._chatRev = state.chat_rev || 0;
      // Old saves carry no total: the log they hold is every line they ever had (cap not yet hit).
      this._chatTotal = (state.chat_total != null) ? state.chat_total : this.chatLog.length;
      this._beatBaseline = state.beat_baseline || {};
      this._trend = state.trend || null;
      this._scope = state.scope || null;
      this._scopeRev = this._scope ? this._scope.rev : 0;
      this._watchFired = (state.watch_fired || []).slice();
      this._readHoldS = state.read_hold_s || 0;   // absent on older saves: nothing owed
      this._readLastSim = null;
      this._lastActionTime = state.last_action_time != null ? state.last_action_time : null;   // absent on older saves
      this._rodHold = state.rod_hold || null;
      this._interact = state.interact || {};
      this.uiPolicy = state.ui_policy || null;
      this.highlight = state.highlight || null;
      this.levelComplete = state.level_complete || null;
      // Absent on pre-#142 saves; [] is what those restored as, so they are
      // unchanged — they simply keep the old forgetfulness.
      this._actionsSinceBeat = (state.actions_since_beat || []).slice();
    } else if (state.mode === 'follow') {
      var fs = state.follow;
      var pool = (RD.MANUAL_PROCEDURES && fs && fs.profile_key) ? RD.MANUAL_PROCEDURES[fs.profile_key] : null;
      var proc = null;
      if (pool) for (var j = 0; j < pool.length; j++) if (pool[j].id === fs.procedure_id) proc = pool[j];
      if (!proc) {
        if (typeof console !== 'undefined') console.warn('InstructorLayer.loadState: procedure "' + (fs && fs.procedure_id) + '" not found — degrading to free-play.');
        return;
      }
      this.mode = 'follow';
      fs = splitSaved(fs, proc);
      var fStreak = fs.acc_streak || 0;   // absent on pre-#142 saves — see checklist above
      this.follow = {
        proc: proc, procedure_id: fs.procedure_id, profile_key: fs.profile_key,
        idx: fs.idx, cmdSeen: fs.cmdSeen, sawSeen: fs.sawSeen,
        accStreak: fStreak, accMetNow: fStreak >= ACC_STABLE_N,
        gradedBy: null, done: fs.done,
        // restore the per-entry latches; streaks/obs regrade live (#244 item 8); `accs_relief`
        // as in the checklist half above.
        accsState: fs.accs_met ? fs.accs_met.map(function (m, i) {
          return reliefState(m, fs.accs_relief, i);
        }) : null,
      };
      this.scenarioStartTime = state.scenario_start_time;
      this.lastBeatFireTime = state.last_beat_fire_time;
      this.pendingMessage = state.pending_message || null;
      this.levelComplete = state.level_complete || null;
    }
  };

  /* ---------------------------------------------- procedure relevance ordering (#443)
   * "SORT, DO NOT FILTER." A Mode 5 heatup is not wanted while at power in Mode 1 — but
   * hiding it breaks the mental model (a player who saw a checklist yesterday and cannot
   * find it today assumes a bug), and someone at power may legitimately want to read ahead
   * about an evolution they will do later. So inapplicable procedures are DEMOTED and
   * LABELLED WITH THEIR GATING CONDITION, which turns the demotion into instruction: a
   * beginner learns which mode gates which evolution just by scanning the list.
   *
   * IT LIVES HERE, NOT IN THE UI, because the preconditions it reads are already graded
   * here — instrument-first via PARAM_INSTRUMENT, per HR1 — and a second evaluator in
   * ui/app.js would be the two-samplers-of-one-truth shape that #432 was. It is a method
   * on the layer for the same reason: `_grade` is.
   *
   * "WARN, NEVER BLOCK" (OWNER RULING, 2026-08-06) is untouched. This orders a list; it
   * refuses nothing. Every procedure remains startable at any time, exactly as before.
   *
   * The priority order is the spec's, and the reason it is that order: an in-progress
   * checklist is what you are DOING, an abnormal plant is what the plant is ASKING FOR
   * (after a scram, post-trip actions outrank normal operations the way emergency
   * procedures supersede normal ones in a real control room), and only then does what is
   * merely possible come into it.
   */
  var COND_WORDS = { tavg_c: 'RCS temperature', pressure_mpa: 'RCS pressure',
                     power_pct: 'reactor power', boron_ppm: 'boron', mwe_output: 'generator output',
                     control_bank_steps: 'control rods' };
  /* A field with no entry above prints a plain-ish name, never the raw channel id ("control_bank_steps"
   * reached the public Checklists picker that way). */
  function condWord(p) { return COND_WORDS[p] || String(p).replace(/_/g, ' '); }
  /* The gate string's VALUE, in the player's units — US-first per the house convention
   * (#244 item 7's sibling: 'near 286' told the owner nothing; 'near 547 °F' does). */
  function condValue(p, v) {
    if (p === 'tavg_c') return Math.round(v * 9 / 5 + 32) + ' °F';
    if (p === 'pressure_mpa') return Math.round(v * 145.038) + ' psi';
    if (p === 'power_pct') return v + ' %';
    if (p === 'boron_ppm') return v + ' ppm';
    if (p === 'mwe_output') return v + ' MWe';
    if (p === 'control_bank_steps') return v + ' steps';
    return String(v);
  }
  InstructorLayer.prototype.rankProcedures = function (snapshot, procs, activeId) {
    var self = this;
    var ts = (snapshot && snapshot.true_state) || {};
    var scrammed = !!(snapshot && snapshot.rps_state && snapshot.rps_state.scrammed);
    // "Abnormal" is the plant asking for something, not a severity score: a trip, a
    // blackout, or a live core-damage condition. Alarms alone are NOT abnormal enough —
    // a single caution on a healthy board would promote every emergency procedure.
    var abnormal = scrammed || !!ts.station_blackout || !!ts.core_damage || !!ts.hpi_active;
    /* WHICH abnormal procedure, not just "an abnormal one". Measured before this existed:
     * a plain reactor trip ranked ATWS, a seal leak and a rod withdrawal equal-first with
     * the post-trip actions — every emergency procedure at once, which is a list that has
     * stopped discriminating. The spec is specific: "after a scram, post-trip actions go
     * to the top".
     *
     * The map is deliberately SMALL and covers only conditions the plant reports
     * unambiguously in `true_state`. Guessing which procedure answers a condition from its
     * title would be a heuristic pretending to be knowledge; an authored `responds_to` on
     * each procedure is the real fix and is content work. What is here is the subset that
     * is certain, and anything unlisted keeps the ordinary abnormal rank. */
    var CALLED_FOR = {};
    if (scrammed) CALLED_FOR.pwr_post_trip = true;
    if (ts.station_blackout) CALLED_FOR.pwr_sbo = true;
    if (ts.hpi_active) CALLED_FOR.pwr_loca = true;
    return (procs || []).map(function (p) {
      var unmet = [];
      (p.precond || []).forEach(function (c) {
        var g = self._grade(snapshot, c);
        if (!g.met) unmet.push(c);
      });
      var emergency = p.category === 'emergency' || p.category === 'accident';
      var score = 0;
      if (activeId && p.id === activeId) score = 1000;                 // in progress pins to top
      else if (CALLED_FOR[p.id]) score = 700;                          // this condition, by name
      else if (abnormal && emergency) score = 500;                     // the plant is abnormal
      else if (!abnormal && emergency) score = 100;                    // available, not called for
      else if (!unmet.length) score = 300;                             // ready to run now
      else score = 50;                                                 // read-ahead
      return {
        id: p.id, category: p.category, title: p.title,
        score: score, ready: !unmet.length, emergency: emergency,
        // The gating condition, in the words a player can act on. This is the whole value
        // of demoting rather than hiding — it says WHY, and what would change it.
        gate: unmet.length ? unmet.map(function (c) {
          var w = condWord(c.p);
          var op = c.op === '<' ? 'below' : c.op === '>' ? 'above' : c.op === '~' ? 'near' :
                   c.op === '<=' ? 'at or below' : c.op === '>=' ? 'at or above' : c.op;
          return 'Requires ' + w + ' ' + op + ' ' + condValue(c.p, c.v);
        }).join(' · ') : null
      };
    }).sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return (a.title || '').localeCompare(b.title || '');   // stable, and alphabetical within a tier
    });
  };

  RD.InstructorLayer = InstructorLayer;

})(globalThis.RD || (globalThis.RD = {}));
