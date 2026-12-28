/*
 * test/procedures_harness.js — the full-stack procedure REPLAY machinery, shared
 * by test/run_procedures_stack.js (per-procedure, fresh IC each — the original
 * home of every line here, extracted 2026-08-06 for #395) and
 * test/run_procedures_chain.js (one CONTINUOUS plant across procedures — the
 * assertion a per-procedure IC reload is blind to by construction).
 *
 * The extraction is BEHAVIOUR-PRESERVING on purpose: run_procedures_stack's
 * score is the refactor-neutrality assertion (29/29 262/262 before and after).
 * The one new seam is `opts.svc` — hand runProcedure an existing service and it
 * replays the procedure on the plant AS IT SITS instead of constructing a fresh
 * service and reloading `proc.from`. Everything downstream (acc/saw/guard, the
 * stack-only assertions, refusal capture) is identical in both modes, which is
 * what makes a chain-vs-reload divergence attributable to the SEAM and nothing
 * else.
 *
 * Attaches RD.ProceduresHarness.
 */
;(function (RD) {
  'use strict';

  var PLANTS = {
    /* The runner that passes 'pwr2' must have loaded the pwr2 module set. */
    pwr2: { plant: 'pwr2', version: null },
    rbmk_pre: { plant: 'rbmk', version: 'pre_chernobyl' },
    rbmk_post: { plant: 'rbmk', version: 'post_chernobyl' },
    bwr: { plant: 'bwr', version: null },
  };

  // Categories where a scram / standing critical alarm is the intended outcome,
  // not a failure of the procedure.
  /* `incident` joins them at #670 Phase 2. An incident walkthrough reconstructs an accident:
   * the reactor trips on the second step, and REACTOR TRIP plus a shelf of critical alarms
   * stand for the whole four hours by construction. Without this the two non-casualty
   * assertions below ("no unexpected scram", "no critical alarm standing at end") would red on
   * the leg doing exactly what it is authored to do — and the guard checks, which are the ones
   * that matter here, run either way. */
  var CASUALTY_CATEGORIES = { emergency: true, accident: true, incident: true };

  // Commands that deliberately trip the reactor. A shutdown procedure scrams ON
  // PURPOSE, so a scram at or after one of these is expected and REACTOR TRIP
  // standing afterwards is the correct end state — not a defect.
  var SCRAM_ACTIONS = { scram: true, manual_scram: true, az5: true };
  // Alarms that are the direct, correct consequence of an intended scram.
  var POST_SCRAM_ALARMS = { reactor_trip: true };

  // Time acceleration for the holds. The automation channels step at physics rate
  // inside tick() regardless, but the RPS/alarm `evaluate` runs once per broadcast,
  // so acceleration coarsens protection latency (the known #153 effect). 10x gives a
  // 1 s protection granularity — close enough to real-time that a trip this gate
  // reports is a trip a player would see.
  var ACCEL = 10;
  var SEC_PER_TICK = 1.0;   // ACCEL(10) x broadcastMs(100ms) = 1 s of sim per tick

  // RAMP steps (#310): re-issued every RAMP_EVERY sim-seconds. The full design
  // rationale (why ramps and not setpoint steps, the owner's keep ruling, the
  // measured -649 °C/hr step burst) lives in run_procedures_stack.js's header.
  var RAMP_EVERY = 10;
  // Piecewise-linear along `points` at fraction f of the step (equal time slices).
  function rampValue(points, f) {
    if (points.length === 1) return points[0];
    var x = Math.max(0, Math.min(1, f)) * (points.length - 1);
    var i = Math.min(points.length - 2, Math.floor(x));
    return points[i] + (points[i + 1] - points[i]) * (x - i);
  }

  function cmp(a, op, b, tol) {
    switch (op) { case '>': return a > b; case '<': return a < b; case '>=': return a >= b; case '<=': return a <= b;
      case '~': return Math.abs(a - b) <= (tol || 0); } return false;
  }
  /* PREDICATES RESOLVE THROUGH THE INSTRUCTOR LAYER, NOT OFF `true_state` (#605). Some params a
   * step may check are not flat true_state fields — rod bank position is in `control_state`, and
   * a checklist that says "withdraw the bank to 627 / 627" should be graded on the bank. Reading
   * true_state here would make this harness a SECOND sampler that cannot see them, which is the
   * shape #432 was: the live runtime would check the step off and the gate would call it a fail.
   * `paramValue` takes the whole snapshot; every call site below passes one. */
  /* ...AND A CHANNEL THAT EXISTS ONLY AS AN INSTRUMENT reads the way the live `_grade` reads it (2026-10-15):
   * `tavg_tref_dev_c` (raise power 4's relation row) has no true_state field, so `paramValue` returned
   * undefined and the replay failed a row the live runtime ticks (measured: replay red, live routes 7/7
   * complete). Only the undefined case falls through, so every other replay reading is unchanged. */
  var IL_READ = null;
  function pv(snap, p) {
    var v = RD.InstructorLayer.paramValue(snap, p);
    if (v === undefined) {   /* only an INSTRUMENT read: a control or status param that is null mid-run stays undefined (reviewer, 2026-10-15) */
      IL_READ = IL_READ || Object.create(RD.InstructorLayer.prototype);
      var g = IL_READ._grade(snap, { p: p, op: '>', v: 0 });
      if (g.graded_by === 'instrument') v = g.value;
    }
    return v;
  }
  function pred(snap, c) { return cmp(pv(snap, c.p), c.op, c.v, c.tol); }

  function groupId(svc, which) {
    var gs = svc.engine.getControlState().rod_groups;
    for (var i = 0; i < gs.length; i++) { var fn = gs[i].function;
      if (which === 'control' && (fn === 'control' || fn === 'manual')) return gs[i].id;
      if (which === 'shutdown' && fn === 'shutdown') return gs[i].id; }
    return gs[0] && gs[0].id;
  }

  // A command result the stack refused. `handleCommand` returns a snapshot or null on
  // success; an unknown action comes back {type:'error'} and an interlock refusal
  // {type:'blocked'} (control_kernel.js) — the instructor's follow-mode gate uses the
  // same blocked shape.
  function refusal(r) {
    if (!r || typeof r !== 'object') return null;
    if (r.type === 'error' || r.type === 'blocked') return (r.code || r.type) + (r.message ? ': ' + r.message : '');
    return null;
  }

  function standingCritical(snap, scramWasCommanded) {
    return (snap.alarms || []).filter(function (a) {
      if (a.priority !== 'critical') return false;
      if (!a.state || a.state.indexOf('active') !== 0) return false;
      if (scramWasCommanded && POST_SCRAM_ALARMS[a.id]) return false;
      return true;
    }).map(function (a) { return a.id; });
  }

  // Replay one procedure through the full stack and return its check list.
  //   opts.seed  — instrument-noise seed for a freshly constructed service (default 42)
  //   opts.bare  — noDefaults (campaign) lineup for a freshly constructed service
  //   opts.svc   — CHAIN MODE: replay on this existing service, on the plant as it
  //                sits — no construction, no selectPlant, no IC reload. The caller
  //                owns the service's lineup, accel and attention-stop settings.
  function runProcedure(profKey, proc, opts) {
    opts = opts || {};
    var svc = opts.svc;
    if (!svc) {
      var P = PLANTS[profKey];
      svc = new RD.SimulationService({ seed: opts.seed != null ? opts.seed : 42 });
      svc.selectPlant(P.plant, proc.from, P.version, opts.bare ? { noDefaults: true } : undefined);
      svc.running = true;                       // gates drive tick() directly
      svc.timeAcceleration = ACCEL;
      // …and it has to STAY at ACCEL. `_attentionStop` drops fast-forward to 1× on the
      // first alarm/scram/failure on a quiet board and nothing puts it back, so this
      // harness used to declare 10× and then run most procedures at 1× from a few
      // seconds in — every step downstream judged on a TENTH of the sim time its author
      // declared. That is what misfiled `bwr_startup` step 2 as a BWR plant defect
      // (#245; see the removed xfail in run_procedures_stack.js). The dropout is a
      // comfort feature for a HUMAN at the board — a headless gate has no one to
      // protect — and `attentionStops` is the supported way to say so (it is the
      // Settings → Fast-forward dropout toggle). `run_autoctl` expresses the same rule
      // differently, by re-asserting the speed each cycle; both say "a headless probe
      // gets its full sim-time budget". The mechanism itself is covered by run_m5
      // (scram/failure/alarm reasons, the on/off setting, and its survival across a
      // state restore), so turning it off here costs no coverage.
      svc.attentionStops = false;
      /* …and the same for a PLANT-DECLARED speed hold (#619 item 13). Separate flag, same
       * reasoning as the paragraph above: the accumulator window holds the clock at 1x until
       * the tanks are armed, which is right for a human who would otherwise ride past an
       * unrecoverable window at 600x, and wrong for a headless replay that issues the arming
       * command on the NEXT authored step. Measured before this existed: the heatup replay
       * dropped to 1x at step 7 and spent 45,716 ticks at a tenth of its declared rate, never
       * reaching Mode 3. The mechanism is covered directly by run_checklist_pwr2 2i, which
       * drives the window and asserts the drop, the refusal and the release — so turning it
       * off here costs no coverage. */
      svc.speedHolds = false;
    }

    var checks = [];
    var casualty = !!CASUALTY_CATEGORIES[proc.category];
    var gNever = (proc.guard && proc.guard.never || []).map(function (c) { return { c: c, hit: false }; });
    var meltHit = false, scramStep = null, scramReason = null, scramCmdStep = null;
    var refusals = [];

    function observe(snap) {
      var ts = snap.true_state;
      if (ts.melted) meltHit = true;
      gNever.forEach(function (g) {
        /* A WINDOWED GUARD (#882): `fall_in_s` / `rise_in_s` grade the largest fall / rise of `p` inside ANY trailing
         * window of that many plant-seconds, not the reading. "100 °F/hr in the RCS" (WTSM 19 App. 19-1, ML11223A342)
         * is a limit "specified in hourly increments" (NUREG-1431 Rev 4 Bases SR 3.4.3.1, ML12100A228), so a 60 s
         * transient that the hour absorbs is not a violation, and a slow hour past it is. */
        var w = g.c.fall_in_s || g.c.rise_in_s;
        if (!w) { if (pred(snap, g.c)) g.hit = true; return; }
        var x = pv(snap, g.c.p), tn = snap.metadata && snap.metadata.sim_time;
        if (x == null || !isFinite(x) || tn == null) return;
        g.q = g.q || [];
        while (g.q.length && g.q[g.q.length - 1][0] > tn) g.q.pop();
        while (g.q.length && g.q[0][0] < tn - w) g.q.shift();
        var hi = x, lo = x;
        g.q.forEach(function (e) { if (e[1] > hi) hi = e[1]; if (e[1] < lo) lo = e[1]; });
        g.q.push([tn, x]);
        var d = g.c.fall_in_s ? hi - x : x - lo;
        if (g.worst == null || d > g.worst) g.worst = d;
        if (cmp(d, g.c.op, g.c.v, g.c.tol) && !(opts && opts.mut_window_no_hit)) g.hit = true;   /* the knob: run_checklist_pwr2's #882 self-test */
      });
      if (scramStep === null && snap.rps_state && snap.rps_state.scrammed) {
        scramStep = curStep; scramReason = snap.rps_state.last_trip_reason || '(no reason given)';
      }
    }

    // Ticks that advanced less sim time than SEC_PER_TICK claims. Asserted below, so
    // #245 cannot come back quietly: the whole defect was that the harness went on
    // reporting "10× accel" in its header while the runs underneath it did not.
    var slowTicks = 0, firstSlow = null;

    var curStep = 0, lastSnap = null;
    (proc.steps || []).forEach(function (st, idx) {
      curStep = idx + 1;
      function issue(cmd) {
        /* The pwr2 shell REFUSES BY THROWING (#505 made refusals visible; the retired
         * engine returns {type:'error'} instead). Both are the same fact to a replay —
         * the command did not land — so both record as a refusal string. */
        var why;
        try { why = refusal(svc.handleCommand(cmd)); }
        catch (e) { why = String(e && e.message || e).slice(0, 140); }
        if (why) refusals.push('step ' + curStep + ' ' + cmd.action + ' → ' + why);
      }
      // A ramp step's `cmd` is the REPRESENTATIVE action (what the instructor watches
      // for); the ramp entries are what actually drives the plant, so issuing both
      // would put the leg's end value on the board at t=0 — the step the ramp exists
      // to avoid.
      /* A STAGE TAKEN IN TWO LOAD MOVES (2026-12-14-develop-l, as the routes harness's player reads it, #870 review): when the
       * step's first cmd row is the SAME action as the step's own `cmd` with a different value (raise power 4: LOAD 15 then 30;
       * 8: LOAD 95 then 100), the player presses the rows in order, so the step's own (final) command is not issued at entry. */
      var r0 = (st.accs || []).filter(function (e) { return e && e.cmd; })[0];
      var staged = !!(st.accs_ordered && r0 && st.cmd && typeof r0.cmd === 'object' && r0.cmd.action === st.cmd.action &&
                      /* the same command on a LATER row waits its turn too (2026-12-23 split: raise power 4's LOAD 15 is row 3, 7's LOAD 75 row 2) */
                      (JSON.stringify(r0.cmd) !== JSON.stringify(st.cmd) || st.accs.indexOf(r0) > 0));
      if (st.cmd && !st.ramp && !staged) {
        var cmd = {};
        for (var k in st.cmd) cmd[k] = st.cmd[k];
        if (cmd.group_id === 'control' || cmd.group_id === 'shutdown') cmd.group_id = groupId(svc, cmd.group_id);
        if (SCRAM_ACTIONS[cmd.action] && scramCmdStep === null) scramCmdStep = curStep;
        issue(cmd);
      }
      // cmd-kind multi-check-off entries (#244 item 8) are operator actions of this step
      // — the replay performs them the way the player would (the 1/M "Plot point" case).
      //
      // ⚠ AN `accs_ordered` STEP HOLDS THEM BACK (#756). The live runtime makes a cmd entry DEAF
      // until its predecessors are met, so issuing them all at step entry would drive a route the
      // player cannot take — and the replay would certify a plot taken before the counts settle,
      // which is the very defect the flag exists to stop. They are issued inside the tick loop
      // below, each on the first tick its predecessors come true.
      if (st.accs && st.accs.length && !st.accs_ordered) {
        st.accs.forEach(function (en) {
          if (en && en.cmd) issue(typeof en.cmd === 'string' ? { action: en.cmd }
                                                            : JSON.parse(JSON.stringify(en.cmd)));
        });
      }
      /* BEHIND-THE-SCENES FAILURES (#670 Phase 1). An incident walkthrough's step may author
       * `inject` / `clear`; the live runtime fires them out of the instructor
       * (`_checklistFire`), and the replay must issue them too or the leg is driven against a
       * plant the player never gets — the same reason `cmd` and the cmd-kind `accs` entries are
       * issued here. Issued AFTER the step's command, which is the live order: the instructor
       * fires one broadcast into the step, by which time the player has usually acted.
       *
       * ⚠ KNOWN DIVERGENCE, and it is the harness's existing one rather than a new one: `when`
       * is graded here through `pred` → `paramValue` (true_state / control_state), where the
       * live runtime grades it INSTRUMENT-FIRST through `_grade`. A trigger authored on a lagged
       * or failed channel therefore fires a beat earlier here than on the board. Same split this
       * harness already carries for `acc`/`saw`; if a walkthrough ever turns on the difference,
       * the fix is to grade through `_grade` in both places, not to widen a tolerance. */
      var pendingFail = [];
      function failCmd(spec, kind) {
        if (kind !== 'i') return { action: 'clear_failure', failure_id: spec.failure };
        var fc = { action: 'inject_failure', failure_id: spec.failure };
        if (spec.severity != null) fc.severity = spec.severity;
        return fc;
      }
      function queueFailures(list, kind) {
        (list || []).forEach(function (e) {
          var spec = (typeof e === 'string') ? { failure: e } : e;
          if (!spec || !spec.failure) return;
          if (spec.when && spec.when.p) pendingFail.push({ spec: spec, kind: kind });
          else issue(failCmd(spec, kind));
        });
      }
      queueFailures(st.inject, 'i');
      queueFailures(st.clear, 'c');

      // `saw` may be ONE predicate or a LIST of them (#348) — see the note in
      // run_procedures.js. Kept identical here on purpose: this runner exists to assert the
      // SAME predicates through the stack, so a schema the two disagree on is worse than none.
      var sawList = st.saw ? (Array.isArray(st.saw) ? st.saw : [st.saw]) : [];
      /* BAGGED PREDICATES (`op: 'steady'` #755, `op: 'stopped'` #761) — each is a claim about a
       * TRAILING WINDOW of plant, so neither can be read off the step's last snapshot the way
       * every other predicate here can. Both are sampled EVERY tick through
       * `InstructorLayer.gradeBagged`, the same static the live runtimes call with a bag of
       * their own, and the verdict standing at the end of the step is what the check asserts.
       * Bags are per step: the window starts when the step does, exactly as it does live, which
       * is what makes the authored `hold` and the player's wait the same test. */
      var predBags = {};
      function bagOf(pred, key) {
        if (!predBags[key]) predBags[key] = { bag: { s: [] }, pred: pred, last: null };
        return predBags[key];
      }
      function baggedKeys() {
        var ks = [];
        if (st.acc && RD.InstructorLayer.isBagOp(st.acc.op)) ks.push({ p: st.acc, k: 'acc' });
        (st.accs || []).forEach(function (en, k) {
          if (en && RD.InstructorLayer.isBagOp(en.op)) ks.push({ p: en, k: 'accs' + k });
          /* `still_s` (pwr_startup 9b, 2026-09-26-develop-k): the rods-still conjunct is a trailing
           * window too, sampled every tick through the same `gradeStopped` the live row calls */
          if (en && en.still_s > 0) ks.push({ p: { p: 'control_bank_steps', op: 'stopped', v: en.still_s }, k: 'still' + k });
        });
        return ks;
      }
      /* `hold_s` (2026-12-14-develop-l, raise power 4-9): the band held that long, through the SAME applyHold the live
       * row calls, sampled every tick. `ever` records a hold served at any point (a `latch: true` row keeps it). */
      var holdTr = (st.accs || []).map(function (en) { return en && en.hold_s > 0 ? { bag: {}, met: false, ever: false } : null; });
      function holdTick(s) {
        (st.accs || []).forEach(function (en, j) { var h = holdTr[j]; if (!h) return;
          /* ...and on an ordered step only while every earlier row stands met, as live grades a blocked row (reviewer H1, develop-l:
           * raise 4's twin hold rows served 4h's hold before LOAD 30 was pressed) */
          var unblockedH = !ordMet || ordMet.slice(0, j).every(Boolean);
          var g = RD.InstructorLayer.applyHold({ met: pred(s, en) && unblockedH }, h.bag, s, en); h.met = !!g.met; if (h.met) h.ever = true; });
      }
      var baggedList = baggedKeys();
      /* the ordered-entry tracker (#756): `ordMet[i]` is this entry's standing verdict, and a
       * cmd entry's verdict is "the replay has issued it". Predicate entries are read live here
       * rather than only at the step's end, because the ISSUE ORDER is what this models. */
      var ordMet = (st.accs_ordered && st.accs) ? st.accs.map(function () { return false; }) : null;
      var ordStreak = (st.accs || []).map(function () { return 0; }), ordTickT = (st.accs || []).map(function () { return null; });
      var ordUnissued = [];
      /* ROW-LEVEL `overtaken` (2026-10-15), the live `_gradeAccs` rule in full: the condition (or any
       * `or`) graded every tick while the row is unmet; ACC_STABLE_N consecutive ticks ARM it for the
       * step (counted while blocked); latched once armed and every earlier row of an ordered step is
       * met; never re-graded off. */
      var OT_N = RD.InstructorLayer.ACC_STABLE_N || 5;
      var otStreak = (st.accs || []).map(function () { return 0; }), otLatched = (st.accs || []).map(function () { return false; });
      var otArmed = (st.accs || []).map(function () { return false; });
      var otClear = (st.accs || []).map(function () { return false; });   /* `arises` */
      function otTick(s) {
        (st.accs || []).forEach(function (en, j) {
          if (!en || !en.overtaken || !en.overtaken.p || otLatched[j] || (ordMet && ordMet[j])) return;
          var hit = (pred(s, en.overtaken) || (en.overtaken.or || []).some(function (q) { return pred(s, q); })) &&
                    (en.overtaken.and || []).every(function (q) { return pred(s, q); });   /* `and` (#965 round 2), as in _gradeAccs */
          if (en.overtaken.arises) { if (!hit) otClear[j] = true; else if (!otClear[j]) hit = false; }
          otStreak[j] = hit ? otStreak[j] + 1 : 0;
          var unblocked = !ordMet || ordMet.slice(0, j).every(Boolean);
          if (otStreak[j] >= OT_N) otArmed[j] = true;
          if (en.overtaken.live && !hit) otArmed[j] = false;   /* `live` (#873), as in _gradeAccs */
          if (otArmed[j] && unblocked) { otLatched[j] = true; if (ordMet) ordMet[j] = true; }
        });
      }
      function ordAdvance(s) {
        for (var i = 0; i < st.accs.length; i++) {
          var en = st.accs[i];
          if (i > 0 && !ordMet[i - 1]) break;          // blocked — nothing past here is live
          if (ordMet[i]) continue;
          if (en && en.cmd) {
            issue(typeof en.cmd === 'string' ? { action: en.cmd } : JSON.parse(JSON.stringify(en.cmd)));
            ordMet[i] = true;
          } else if (en && RD.InstructorLayer.isBagOp(en.op)) {
            var h = predBags['accs' + i];
            ordMet[i] = !!(h && h.last && h.last.met);
          } else if (en && en.p) {
            var hs = predBags['still' + i];
            var okNow = pred(s, en) && (!(en.still_s > 0) || !!(hs && hs.last && hs.last.met)) && (!(en.hold_s > 0) || !!(holdTr[i] && holdTr[i].met));
            /* A ROW ADVANCES THE ORDER ONLY ONCE LIVE WOULD TICK IT (reviewer M3, 2026-12-14-develop-l): live `_gradeAccs` needs
             * ACC_STABLE_N consecutive unblocked broadcasts; one tick here advanced raise 8 off a single +7.06 degF touch. Counted
             * once per tick (`ordTickT`), since ordAdvance runs twice a tick. */
            var nowT = s.metadata ? s.metadata.sim_time : 0;
            if (ordTickT[i] !== nowT) { ordTickT[i] = nowT; ordStreak[i] = okNow ? ordStreak[i] + 1 : 0; }
            ordMet[i] = okNow && ordStreak[i] >= (RD.InstructorLayer.ACC_STABLE_N || 5);
          } else ordMet[i] = true;
          if (!ordMet[i]) break;
        }
      }
      /* THE LIVE LATCH, TRACKED (2026-11-18). Live `_gradeAccs` latches a plain `<`/`>`/`<=`/`>=`
       * row once it has held ACC_STABLE_N consecutive broadcasts, and never un-ticks it. Recorded
       * here for every such row: the plant time it latched (null if never) and the extreme value
       * seen, so a row that was met mid-hold and lost by the end says so in its observation. */
      var LAT_N = RD.InstructorLayer.ACC_STABLE_N || 5;
      var latStreak = (st.accs || []).map(function () { return 0; });
      var latAt = (st.accs || []).map(function () { return null; });
      var latExt = (st.accs || []).map(function () { return null; });
      function latchable(en) {
        return !!(en && en.p && /^(<|>|<=|>=)$/.test(en.op) && !(en.mean_s > 0) && !(en.still_s > 0) &&
                  en.below_1m == null && en.reach_1m == null);
      }
      function latTick(s) {
        (st.accs || []).forEach(function (en, j) {
          if (!latchable(en)) return;
          var v = pv(s, en.p);
          if (typeof v === 'number' && isFinite(v)) {
            var lo = en.op.charAt(0) === '<';
            if (latExt[j] === null || (lo ? v < latExt[j] : v > latExt[j])) latExt[j] = v;
          }
          latStreak[j] = pred(s, en) ? latStreak[j] + 1 : 0;
          /* ...and, as live (`_gradeAccs`: `ax.streak >= ACC_STABLE_N && !blocked`), a row of an
           * ORDERED step may not latch while an earlier row is unmet (critic M-1, 2026-11-18:
           * without this a blocked row that held 5 ticks and fell back passed here while live
           * left the player stuck — the #756 ordering gate gone hollow). The streak still counts. */
          var unblockedL = !ordMet || ordMet.slice(0, j).every(Boolean);
          if (latAt[j] === null && latStreak[j] >= LAT_N && unblockedL) latAt[j] = s.metadata ? s.metadata.sim_time : 0;
        });
      }
      /* THE ΔREF CARD, READ AS THE PLAYER READS IT (2026-12-14-develop-l, owner realism row 5: "the walkthrough gives you a
       * target number to hold, and you move the rods to hold it"). REPLAY-ONLY, no field: while the live row of an ordered step
       * prints the ΔREF rule ("below −A tap WITHDRAW, above +A tap INSERT: once per degree from 0, at most N, then wait a plant-minute", or
       * "tap WITHDRAW until ΔREF reads +W °F"), the replay taps the rods by that rule on the ROD CONTROL tile's own reading
       * (`instruments.tavg_tref_dev`, degF to one decimal, `bdTrefDev`) -- the routes harness's typical player, so the replay
       * is a player the card describes and not a fixed recipe the card no longer prints. Also read off the card: "At CONTROL
       * ROD POSITION N or more, lower the boron target B ppm instead" (now "The rods are at N, near the top. Lower the BORON target by B ppm, once"; waiting the "up to M plant-minutes" its note gives
       * before another dose) and "above N, tap INSERT until it does". */
      var trim = { lastT: -1e9, lowT: null };
      /* A RULE THAT ENDS AT A READING (`hold`, 2026-12-25): the button goes down at SLOW when the tile is out of the range the rule prints, or when a numbered action asks for it, and up at the number after "until it reads"
       * (inside the range since 2026-12-26). REPLAY-ONLY */
      function cardHold(s) {
        var gid = groupId(svc, 'control'), g = ((s.control_state || {}).rod_groups || []).filter(function (x) { return x.id === gid; })[0], val = function (d) { var q = (s.instruments || {})[/ΔREF/.test(d.t) ? 'tavg_tref_dev' : 'tavg']; q = q && typeof q === 'object' ? q.value : q; return /ΔREF/.test(d.t) ? Math.round(q * 18) / 10 : Math.round(q * 1.8 + 32); };
        var num = function (d) { var e = /old (WITHDRAW|INSERT) until (?:it|Coolant temp) reads (?:above |below )?([+−]?\d+(?:\.\d)?)/.exec(d.t), m = /(?:below|above) ([+−]?\d+(?:\.\d)?)/.exec(d.t.slice(0, e.index)), n = function (x) { return +x.replace('−', '-'); }; return { lo: e[1] === 'WITHDRAW', to: n(e[2]), v: d.when ? n(m[1]) : null }; };
        if (trim.held) { var h = num(trim.held), y = val(trim.held); if ((h.lo ? y >= h.to : y <= h.to) || g.steps >= 626) { issue({ action: 'rod_stop', group_id: gid }); trim.held = null; } return; }
        var j = ordMet ? ordMet.indexOf(false) : 0; if (j < 0) j = st.accs.length - 1;   /* every row met: the range is kept until Continue */
        st.do.forEach(function (d) { if (trim.held || !d.hold || d.over || d.rows.indexOf(j) < 0) return;   /* `over`: drawn in place of the next line only after the plant lowered Load */  var h = num(d), y = val(d); if (h.lo ? (h.v == null ? y < h.to : y < h.v) && g.steps < 616 : y > h.v) { trim.held = d; issue({ action: 'rod_start', group_id: gid, direction: h.lo ? 1 : -1, speed: 'slow' }); } });
      }
      function cardTrim(s) {
        if ((st.do || []).some(function (d) { return d.hold; })) return cardHold(s);
        var j = -1;
        for (var q = 0; q < st.accs.length; q++) { if (!ordMet[q] && !(st.accs[q] && st.accs[q].cont)) { j = q; break; } if (!ordMet[q]) return; }
        /* every row met: the player keeps holding the step's last band until Continue, rather than leaving the rods for the rest of
         * the replay's dwell (reviewer L2, develop-l: step 4 drifted to ΔREF +6.2 degF after its rows were met) */
        if (j < 0) for (var q2 = st.accs.length - 1; q2 >= 0; q2--) { var e2 = st.accs[q2];
          if (e2 && e2.p === 'tavg_tref_dev_c' && e2.op === '~' && /[Tt]ap (?:WITHDRAW|INSERT)/.test(require('./ckl_short_view.js').ask(st, e2))) { j = q2; break; } }
        if (j < 0) return;
        var en = st.accs[j], ask = require('./ckl_short_view.js').ask(st, en), now = s.metadata ? s.metadata.sim_time : 0;
        var gid = groupId(svc, 'control'), g = ((s.control_state || {}).rod_groups || []).filter(function (x) { return x.id === gid; })[0];
        if (!g || g.moving) return;
        function tap(n) { issue({ action: 'rod_nudge', group_id: gid, steps: n, speed: 'normal' }); trim.lastT = now; }
        if (en.p === 'control_bank_steps' && /above \d+(?:, tap INSERT until it (?:does|reads)|\. At \d+ MW, tap INSERT until)/.test(ask)) { if (g.steps >= en.v) tap(-1); return; }
        if (!/ΔREF/.test(ask) || !/[Tt]ap (?:WITHDRAW|INSERT)/.test(ask) || /Leave the rods/.test(ask)) return;   /* case-sensitive ON PURPOSE (#962): raise 4d's "Leave the rods alone" is a hands-off row; 4a's lowercase "leave the rods while BORON CHEM falls" still carries an INSERT rule the player works */
        if (now - trim.lastT < 60) return;
        var x = (s.instruments || {}).tavg_tref_dev; x = x && typeof x === 'object' ? x.value : x;
        if (typeof x !== 'number' || !isFinite(x)) return;
        var D = Math.round(x * 18) / 10;
        var up = /until ΔREF reads \+(\d+(?:\.\d+)?) °F/.exec(ask), bl = /below ([+−-])(\d+(?:\.\d+)?)/.exec(ask), ab = /above \+(\d+(?:\.\d+)?)/.exec(ask), lo, hi;
        if (up) { lo = +up[1]; hi = 1e9; } else { if (!bl && !ab) return; lo = bl ? (bl[1] === '+' ? 1 : -1) * bl[2] : -1e9; hi = ab ? +ab[1] : 1e9; }
        var cap = /(?:up to (\d+) in one go|at most (\d+))/.exec(ask), n = Math.min(cap ? +(cap[1] || cap[2]) : 99, Math.max(1, Math.round(Math.abs(D - (up ? lo : 0)))));   /* #963: the card caps a set */
        var once = /REACTOR POWER above (\d+(?:\.\d+)?) %, tap WITHDRAW once only/.exec(ask), pr = (s.instruments || {}).power_range; pr = pr && typeof pr === 'object' ? pr.value : pr;
        if (once && D < lo && typeof pr === 'number' && Math.round(pr * 10) / 10 > +once[1]) n = 1;   /* #963 round 2: raise 9c, one tap a set above 101 % (the 103 % rod stop) */
        /* a set of a fixed size (raise power 3-5, 2026-12-24): "hold WITHDRAW for 10 steps", "tap INSERT 5 times" beside it */
        var fw = /hold WITHDRAW for (\d+) steps/.exec(ask), fi = fw && /tap INSERT (\d+) times/.exec(ask);
        if (fw && D < lo) n = +fw[1]; else if (fi && D > hi) n = +fi[1];
        if (D < lo) {
          /* a short step's dose is a `fix` action, drawn once the rods read 619: not in `ask` */
          var fx = (st.do || []).filter(function (d) { return d.fix && d.rows.indexOf(j) >= 0; }).map(function (d) { return d.t; }).join(' ');
          var lm = /The rods are at (\d+), near the top\. Lower the BORON target by (\d+) ppm, once/.exec(ask + ' ' + fx),
              lw = /up to (\d+) plant-minutes/.exec((en && en.note) || '');
          if (lm) {
            if (trim.lowT !== null && now - trim.lowT < 60 * (lw ? +lw[1] : 40)) return;
            if (g.steps >= +lm[1]) {
              issue({ action: 'set_auto_setpoint', channel_id: 'boron_conc', value: Math.round(pv(s, 'boron_target_ppm')) - +lm[2] });
              trim.lowT = now; trim.lastT = now; return;
            }
          }
          tap(n);
        } else if (D > hi) tap(-n);
      }
      var thenIssued = false, nextN = 0;
      var sawHits = [], ticks = Math.round((st.hold || 0) / SEC_PER_TICK);
      for (var i = 0; i < ticks; i++) {
        if (st.ramp && (i % RAMP_EVERY === 0)) {
          var f = i / Math.max(1, ticks - 1);
          st.ramp.forEach(function (r) { var c = Object.assign({ action: r.action }, r.with); c[r.arg] = rampValue(r.points, f); issue(c); });
        }
        var s = svc.tick();
        if (!s) continue;
        lastSnap = s;
        holdTick(s);
        baggedList.forEach(function (e) {
          var h = bagOf(e.p, e.k); h.last = RD.InstructorLayer.gradeBagged(h.bag, s, e.p);
          /* `below_1m` (pwr_startup 9a, 2026-09-24): the SAME applyBelow1m the live row calls, off
           * the prediction the instructor publishes from the points this replay plotted. */
          if (e.p.below_1m != null) {
            var oom = s.instructor && s.instructor.one_over_m;
            RD.InstructorLayer.applyBelow1m(h.last, oom ? oom.pred_steps : null, e.p);
          }
          if (e.p.reach_1m != null) {      /* 9a since develop-k: the SAME applyReach1m */
            var oomR = s.instructor && s.instructor.one_over_m;
            RD.InstructorLayer.applyReach1m(h.last, oomR ? oomR.pred_steps : null, e.p);
          }
          /* a `latch` row is a "you got here" claim live, so the replay asserts that it WAS met
           * inside the hold, not that it still is at the end (the live row never un-ticks). */
          if (h.last.met) h.ever = true;
        });
        if (ordMet) ordAdvance(s);
        otTick(s); if (ordMet) ordAdvance(s);   /* a row overtaken this tick unblocks its successors on the same tick, as live */
        latTick(s);
        if (ordMet && !process.env.PH_NO_TRIM) cardTrim(s);   /* PH_NO_TRIM=1: the injection (the replay ignores the card's ΔREF rule) -> raise power 4-9's ΔREF rows red */
        /* PH_TRACE_ORD=1: a measurement knob, never a gate -- when each ordered row first stands met, in plant-s into the step */
        if (ordMet && process.env.PH_TRACE_ORD) ordMet.forEach(function (m, q) { if (m && !(trim.seen = trim.seen || {})[q]) { trim.seen[q] = true;
          console.log('  [ord] ' + proc.id + ' step ' + curStep + ' row ' + q + ' met at ' + i + ' s, ΔREF ' + (pv(s, 'tavg_tref_dev_c') * 1.8).toFixed(1) + ' degF, bank ' + pv(s, 'control_bank_steps')); } });
        /* `replay_then` (2026-09-24, pwr_startup 9a): a REPLAY-ONLY second command, issued once
         * on the first tick the named accs row has been met — the player's next action after a
         * milestone, which a single step-entry `cmd` cannot express. The live runtime never reads it. */
        /* A NON-BAGGED row (2026-09-24, `pwr_raise_power` 4-8, load first): a cmd-kind row counts
         * as met once the replay has issued it — at step entry on an unordered step, by `ordMet`
         * on an ordered one — and a plain predicate row is read off this tick. Before this only a
         * bagged row could name the milestone, and any other `after_acc` never fired. */
        if (st.replay_then && !thenIssued) {
          var thI = st.replay_then.after_acc, thEn = (st.accs || [])[thI];
          var th = predBags['accs' + thI];
          if (!th && thEn) th = { ever: thEn.cmd ? (ordMet ? !!ordMet[thI] : true) : !!(thEn.p && pred(s, thEn)) };
          /* `when` (2026-09-25, `pwr_cooldown` 11): a predicate of its own in place of `after_acc`
           * -- the card's conditional press ("if SUBCOOLING MARGIN falls below 20 degF, SPRAY OFF") */
          if (st.replay_then.when) th = { ever: !!pred(s, st.replay_then.when) };
          if (th && th.ever) {
            var tc = JSON.parse(JSON.stringify(st.replay_then.cmd));
            if (tc.group_id === 'control' || tc.group_id === 'shutdown') tc.group_id = groupId(svc, tc.group_id);
            issue(tc); thenIssued = true;
          }
        } else if (st.replay_then && st.replay_then.next && nextN < st.replay_then.next.length && pred(s, st.replay_then.next[nextN].when)) {
          issue(JSON.parse(JSON.stringify(st.replay_then.next[nextN].cmd))); nextN++;   /* `next` (2026-12-22, cooldown 11e / 11f): further conditional presses, in order */
        }
        if (s.metadata && s.metadata.time_acceleration < ACCEL) {
          if (!slowTicks) firstSlow = 'step ' + curStep + ' @ t=' + s.metadata.sim_time.toFixed(1) +
            ' → ' + s.metadata.time_acceleration + '×' +
            (s.metadata.speed_snap ? ' (' + s.metadata.speed_snap.reason + ')' : '');
          slowTicks++;
        }
        observe(s);
        // a `when`-gated inject/clear fires on the first tick its predicate holds (#670)
        for (var pf = pendingFail.length - 1; pf >= 0; pf--) {
          if (pred(s, pendingFail[pf].spec.when)) {
            issue(failCmd(pendingFail[pf].spec, pendingFail[pf].kind));
            pendingFail.splice(pf, 1);
          }
        }
        sawList.forEach(function (sw, k) { if (pred(s, sw)) sawHits[k] = true; });
      }
      // Land the ramp exactly on its last point: `f` never quite reaches 1 when
      // `ticks` is not a multiple of RAMP_EVERY, and a leg that stops a few tenths of
      // a psi short would leave the next leg's `from` wrong.
      if (st.ramp) st.ramp.forEach(function (r) { var c = Object.assign({ action: r.action }, r.with); c[r.arg] = r.points[r.points.length - 1]; issue(c); });
      if (!lastSnap) lastSnap = svc._assembleWithInstructor();
      /* A STEP WITH NO `hold` AND A BAND ROW IS GRADED AS LIVE GRADES IT (2026-12-10, #868/#866): the row
       * held ACC_STABLE_N broadcasts in a row, not the one frame the replay happened to arrive on. The case:
       * `pwr_startup` 1d on the preset's frame 0, STARTUP RATE +0.025 against a +/-0.025 band, then -0.012
       * one tick later and inside 0.005 from tick 2 (measured, seeds 42/1/2). The player is never asked to
       * act on frame 0. Runs only when a band row misses on arrival, so every other step keeps its clock;
       * at most twice the streak, and a band the plant really sits outside still fails. */
      var bandRows = (st.hold ? [] : (st.accs || [])).filter(function (en) { return en && en.p && en.op === '~' && !en.latch; });
      if (bandRows.some(function (en) { return !pred(lastSnap, en); })) {
        for (var bt = 0, bs = 0; bt < 2 * LAT_N && bs < LAT_N; bt++) {
          var bSnap = svc.tick(); if (!bSnap) continue;
          lastSnap = bSnap; observe(bSnap);
          bs = bandRows.every(function (en) { return pred(bSnap, en); }) ? bs + 1 : 0;
        }
      }
      sawList.forEach(function (sw, k) {
        checks.push({ d: 'step ' + curStep + ' saw ' + sw.p + ' ' + sw.op + ' ' + sw.v, pass: !!sawHits[k], obs: !!sawHits[k] });
      });
      function accVerdict(c, key) {
        if (!RD.InstructorLayer.isBagOp(c.op)) {
          if (c.hold_s > 0) {              /* develop-l: the band held hold_s; a latching row keeps a hold once served */
            var hj = key.indexOf('accs') === 0 ? holdTr[+key.slice(4)] : null;
            return { pass: !!(hj && (c.latch ? hj.ever : hj.met)), obs: pv(lastSnap, c.p) + ', held ' + (hj && hj.ever ? 'yes' : 'no') };
          }
          if (c.still_s > 0) {             /* develop-k: the row's own rods-still conjunct */
            var hS = predBags[key.replace('accs', 'still')], lS = hS && hS.last;
            /* `release_tol` (#969): a band this row has ticked lets go at its wider edge, as in `_gradeAccs` */
            var rj = key.indexOf('accs') === 0 && ordMet && ordMet[+key.slice(4)] && c.release_tol > c.tol;
            return { pass: pred(lastSnap, rj ? { p: c.p, op: c.op, v: c.v, tol: c.release_tol } : c) && !!(lS && lS.met), obs: pv(lastSnap, c.p) + ', rods still ' + (lS && lS.still != null ? lS.still.toFixed(0) : '?') + ' s' };
          }
          /* A PLAIN THRESHOLD ROW PASSES IF IT LATCHED, AS LIVE (2026-11-18). Before this the replay read
           * it off the step's LAST snapshot, so a row the player sees tick mid-wait and keep could fail
           * here if the plant moved back across the line before the hold ran out. MEASURED, the case
           * that found it — retired `pwr_tmi2_incident` step 9, SUBCOOLING MARGIN <= -50 degF: latched at
           * t = 4,367 s, extreme -290 degF (-161 degC) in TRUE STATE, then the accumulators injected
           * and true state read -21.5 degF (-11.9 degC) at the end of the 3,900 s hold. Red on Node 22,
           * green on Node 24 (CI). HALF THE CAUSE IS THE CHANNEL (critic L-1): `pv` reads true state
           * first, while live grades the INSTRUMENT (`subcooling_margin`, range floor -28 degC), which
           * latched at the same 4,367 s and was still past the line for the hold's last 353
           * broadcasts — the board never crossed back. The verdict is the same either way; the
           * truth-vs-instrument read is the harness's standing choice and is not changed here. The
           * end-of-hold value is still printed, so a row that latched and was lost says so. */
          var lj = key.indexOf('accs') === 0 ? +key.slice(4) : -1;
          if (lj >= 0 && latchable(c)) {
            var endOk = pred(lastSnap, c);
            return { pass: endOk || latAt[lj] !== null,
                     obs: pv(lastSnap, c.p) + (endOk ? '' : ' at the end; live latch ' +
                          (latAt[lj] === null ? 'never' : 'at t=' + latAt[lj].toFixed(0) + ' s') +
                          ', extreme ' + (latExt[lj] === null ? '?' : Number(latExt[lj]).toFixed(2))) };
          }
          return { pass: pred(lastSnap, c), obs: pv(lastSnap, c.p) };
        }
        var h = predBags[key];
        var last = h && h.last;
        if (!last) return { pass: false, obs: 'never sampled (hold is 0)' };
        var reading = (last.value == null ? '?' : Number(last.value).toFixed(0));
        if (c.op === 'stopped') {
          return { pass: c.latch ? !!h.ever : !!last.met,
                   obs: (last.still == null ? 'nothing to read' : last.still.toFixed(0) + ' s unchanged') +
                        ' @ ' + reading + (c.latch ? (h.ever ? ', latched' : ', never met') : '') +
                        ((c.below_1m != null || c.reach_1m != null) ? (last.no_1m ? ', no 1/M prediction' : ', 1/M prediction ' + last.pred_1m) : '') };
        }
        if (c.op === 'moves') {
          /* LATCHES inside gradeMoves (the bag holds it), so the standing verdict is the answer */
          return { pass: !!last.met,
                   obs: (last.delta == null ? 'window not covered' : (last.delta >= 0 ? '+' : '') + last.delta.toFixed(2) + ' ' + c.dir) +
                        (last.with_delta != null ? ', with ' + last.with_delta.toFixed(2) : '') +
                        ' @ ' + reading + (last.latched ? ', latched' : ', never met') };
        }
        return { pass: !!last.met,
                 obs: (last.drift == null ? 'window not covered' : (last.drift * 100).toFixed(2) + '% drift')
                      + ' @ ' + reading };
      }
      if (st.acc) {
        var av = accVerdict(st.acc, 'acc');
        checks.push({ d: 'step ' + curStep + ' ' + st.acc.p + ' ' + st.acc.op + ' ' + st.acc.v, pass: av.pass, obs: av.obs });
      }
      /* MULTI-CHECK-OFF steps (#244 item 8): predicate entries are asserted at the step's
       * end exactly like `acc`; cmd-kind entries were issued above as operator actions of
       * this step, so their evidence is the acceptance-free issue itself (the live runtime
       * latches them off the command watch — that half is run_checklist's subject). */
      if (st.accs && st.accs.length) {
        /* `implied_by` (#749 field; second live carrier TMI-2 step 9, 2026-10-14, after the startup INTER RANGE row deleted 2026-09-27): the live `_gradeAccs`
         * latches a row whose NAMED sibling is met, so the replay grades it the same way — a failed row
         * passes when its sibling's own verdict passes, and says so. Ignored on an ordered step, as live. */
        var implPass = {};
        if (!st.accs_ordered) st.accs.forEach(function (o, j) {
          if (o && o.p && !o.implied_by && st.accs.some(function (x) { return x && x.implied_by === o.p; }) && accVerdict(o, 'accs' + j).pass) implPass[o.p] = true;
        });
        st.accs.forEach(function (en, k) {
          if (!en || !en.p) return;
          var ev = accVerdict(en, 'accs' + k);
          if (!ev.pass && en.implied_by && implPass[en.implied_by]) ev = { pass: true, obs: ev.obs + ' (implied by ' + en.implied_by + ')' };
          if (otLatched[k]) ev = {   /* said even where `ordMet` already passed the row (a `moves` row reads `latched` then) */
             pass: true, obs: ev.obs + ' (overtaken: ' + (en.overtaken.label || en.overtaken.p) + ')' };
          /* A LATCHING ROW ON AN ORDERED STEP IS A MILESTONE, AS THE LIVE RUNTIME GRADES IT (2026-09-26,
           * #807 review item 4): a `>`/`<` row latches once met (instructor `_gradeAccs`), and the
           * ordered tracker above already holds that verdict in `ordMet`. `pwr_cooldown` 11b ("watch
           * SUBCOOLING MARGIN fall to 32 degF") is met mid-hold and is 106 degC by the step's end,
           * because the spray it gates is then shut. `~` bands and bag ops still grade at the end. */
          /* ...and a `latch: true` band row the same way (2026-12-14-develop-l, raise power 4a: the live row never un-ticks) */
          if (!ev.pass && ordMet && ordMet[k] && !RD.InstructorLayer.isBagOp(en.op) && (/^(<|>|<=|>=)$/.test(en.op) || (en.op === '~' && en.latch)))
            ev = { pass: true, obs: ev.obs + ' (latched in order)' };
          checks.push({
            d: 'step ' + curStep + ' accs[' + k + '] ' + en.p + ' ' + en.op + ' ' + en.v,
            pass: ev.pass, obs: ev.obs });
        });
        /* THE OTHER HALF OF THE SEQUENCER (#756). A gate that only asserts "the plot cannot be
         * taken early" is satisfied by a sequencer that never opens at all, so an ordered step
         * also asserts that every cmd entry DID get issued inside the authored hold — i.e. the
         * route the player is forced onto is one the plant actually completes. This is what
         * reddens if a settle predicate is tightened past what its hold delivers. */
        if (st.replay_then) checks.push({ d: 'step ' + curStep + ' replay_then issued inside the hold',
          pass: thenIssued && nextN === (st.replay_then.next || []).length, obs: thenIssued ? 'issued, ' + nextN + ' of ' + (st.replay_then.next || []).length + ' next' : (st.replay_then.when ? JSON.stringify(st.replay_then.when) : 'accs[' + st.replay_then.after_acc + ']') + ' never met' });
        if (st.accs_ordered) {
          for (var oi = 0; oi < st.accs.length; oi++) {
            if (!st.accs[oi] || !st.accs[oi].cmd) continue;
            ordUnissued.push({ i: oi, done: !!ordMet[oi] });
          }
          var bad = ordUnissued.filter(function (e) { return !e.done; });
          if (ordUnissued.length) checks.push({ d: 'step ' + curStep + ' ordered accs: every cmd entry reached inside the hold',
            pass: bad.length === 0,
            obs: bad.length ? 'never issued: [' + bad.map(function (e) { return e.i; }).join(',') + '] of ' +
                              st.accs.length + ' (met ' + ordMet.map(function (m) { return m ? 1 : 0; }).join('') + ')'
                            : 'met ' + ordMet.map(function (m) { return m ? 1 : 0; }).join('') + ' within ' + (st.hold || 0) + ' s' });
        }
      }
    });
    if (!lastSnap) lastSnap = svc._assembleWithInstructor();

    // ---- the stack-only assertions ----
    checks.push({ d: 'stack: every step command accepted', pass: refusals.length === 0,
      obs: refusals.length ? refusals.join('; ') : 'all accepted' });

    // The run got the sim time its steps were written against (#245).
    checks.push({ d: 'stack: ran at the declared ' + ACCEL + '× throughout', pass: slowTicks === 0,
      obs: slowTicks ? slowTicks + ' slow ticks, first at ' + firstSlow : ACCEL + '× for every tick' });

    if (!casualty) {
      // "Unexpected" means the plant tripped without the procedure asking it to, or
      // tripped BEFORE the step that asks. A shutdown that scrams at its scram step
      // is doing its job.
      var expectedScram = scramCmdStep !== null && scramStep !== null && scramStep >= scramCmdStep;
      checks.push({ d: 'stack: no unexpected scram', pass: scramStep === null || expectedScram,
        obs: scramStep === null ? 'never scrammed'
          : expectedScram ? 'scrammed at step ' + scramStep + ' as commanded'
          : 'scrammed at step ' + scramStep + ' — ' + scramReason });
      var crit = standingCritical(lastSnap, scramCmdStep !== null);
      checks.push({ d: 'stack: no critical alarm standing at end', pass: crit.length === 0,
        obs: crit.length ? crit.join(', ') : (scramCmdStep !== null ? 'none beyond the commanded trip' : 'none') });
    }

    // A procedure that declares an automation lineup must actually be left in it.
    if (proc.auto_channels && proc.auto_channels.length) {
      var chans = (lastSnap.automation && lastSnap.automation.channels) || [];
      var missing = proc.auto_channels.filter(function (id) {
        for (var i = 0; i < chans.length; i++) if (chans[i].id === id) return !chans[i].engaged;
        return true;   // declared a channel this plant does not have
      });
      checks.push({ d: 'stack: declared auto_channels engaged', pass: missing.length === 0,
        obs: missing.length ? 'not engaged: ' + missing.join(', ') : proc.auto_channels.join(', ') });
    }

    if (proc.guard && proc.guard.never_melted) checks.push({ d: 'guard: never melted', pass: !meltHit, obs: meltHit });
    gNever.forEach(function (g) {
      var win = g.c.fall_in_s ? ' falls in any ' + g.c.fall_in_s + ' s' : g.c.rise_in_s ? ' rises in any ' + g.c.rise_in_s + ' s' : '';
      checks.push({ d: 'guard: never ' + g.c.p + win + ' ' + g.c.op + ' ' + g.c.v, pass: !g.hit,
                    obs: win ? (g.hit ? 'HIT' : 'held') + ', worst ' + (g.worst == null ? 'none' : g.worst.toFixed(2)) : g.hit });
    });

    return { pass: checks.every(function (c) { return c.pass; }), checks: checks, svc: svc, lastSnap: lastSnap };
  }

  RD.ProceduresHarness = {
    PLANTS: PLANTS,
    CASUALTY_CATEGORIES: CASUALTY_CATEGORIES,
    SCRAM_ACTIONS: SCRAM_ACTIONS,
    POST_SCRAM_ALARMS: POST_SCRAM_ALARMS,
    ACCEL: ACCEL,
    SEC_PER_TICK: SEC_PER_TICK,
    RAMP_EVERY: RAMP_EVERY,
    rampValue: rampValue,
    cmp: cmp,
    pred: pred,
    groupId: groupId,
    refusal: refusal,
    standingCritical: standingCritical,
    runProcedure: runProcedure,
  };
})(globalThis.RD || (globalThis.RD = {}));
