/*
 * test/run_checklist.js — Path 3 auto-checklists (M5 `start_checklist` + M6
 * checklist runtime). A procedure run as a PASSIVE checklist against the live
 * plant: no reset, no gating; steps check themselves off the instruments
 * (acc debounced instrument-first, saw latched, or command family observed),
 * observation steps tick by hand (`checklist_check`), and the whole thing
 * survives save/load. Also pins the free-play invariants: commands are never
 * blocked while a checklist runs, and loading instructed content clears it.
 *   node test/run_checklist.js
 */
'use strict';
var C = '\x1b[36m', G = '\x1b[32m', R = '\x1b[31m', B = '\x1b[1m', D = '\x1b[2m', X = '\x1b[0m';

require('./load_pwr2.js');
require('../layers/instructor_layer.js');
require('../layers/simulation_service.js');
require('../ui/manual_procedures.js');
var RD = globalThis.RD;

var total = 0, passed = 0;
function ck(desc, pass, obs) {
  total++;
  if (pass) { passed++; console.log(G + '  ✓' + X + ' ' + desc + D + '  (' + obs + ')' + X); }
  else console.log(R + '  ✗ ' + desc + X + D + '  (' + obs + ')' + X);
}
function head(t) { console.log('\n' + B + C + t + X); }

/* Two short stand-ins for sections 1-6: the shipped legs are many steps long, and what is under
 * test here is the checklist runtime, not their content (run_checklist_pwr2 owns that). */
RD.MANUAL_PROCEDURES.pwr2.push(
  { id: 'zz_lower', category: 'control', title: 'lower power', from: 'hot_full_power', prereq: ['test'], steps: [
    { text: 'Ask for less load.', cmd: { action: 'set_load_target', mwe: 80 } },
    { text: 'Power follows.', acc: { p: 'power_pct', op: '<', v: 98 } } ] },
  { id: 'zz_observe', category: 'control', title: 'two observations', from: 'hot_full_power', prereq: ['test'], steps: [
    { text: 'Look at pressure.' }, { text: 'Look again.' } ] });
function mkService() {
  var svc = new RD.SimulationService({ seed: 42, plant_id: 'pwr2', initial_state: 'hot_full_power' });
  svc.running = true;                       // tests drive tick() directly
  return svc;
}
function run(svc, n) { var s = null; for (var i = 0; i < n; i++) s = svc.tick(); return s || svc.assembleSnapshot(); }
function ckl(snap) { return snap && snap.instructor ? snap.instructor.checklist : null; }
function ctlGroup(svc) {
  var gs = svc.engine.getControlState().rod_groups;
  for (var i = 0; i < gs.length; i++) if (gs[i].function === 'control' || gs[i].function === 'manual') return gs[i].id;
  return gs[0] && gs[0].id;
}

// ---------------------------------------------------------------- 1. lifecycle
head('1. Lifecycle — start against the LIVE plant, no reset');
var svc = mkService();
var bad = svc.handleCommand({ action: 'start_checklist', procedure_id: 'no_such_proc' });
ck('unknown procedure_id → error', bad && bad.type === 'error', bad && bad.code);

run(svc, 5);                                 // move sim time off zero
var t0 = svc.simTime;
var snap = svc.handleCommand({ action: 'start_checklist', procedure_id: 'zz_lower' });
var c = ckl(snap);
ck('checklist block in snapshot', !!c, c && c.procedure_id);
ck('step_total matches procedure', c && c.step_total === 2, c && c.step_total);
ck('starts at step 0, nothing done', c && c.step_index === 0 && !c.steps_done[0] && !c.steps_done[1], c && c.step_index);
ck('plant NOT reset (sim time kept)', svc.simTime >= t0, svc.simTime.toFixed(2) + ' >= ' + t0.toFixed(2));
var ts0 = svc.engine.getTrueState();
ck('plant still at power', ts0.power_pct > 90, ts0.power_pct.toFixed(1));

// ------------------------------------------------- 2. cmd-family auto-check
head('2. Auto-check — command family observed (step with cmd, no acc)');
snap = run(svc, 3);
c = ckl(snap);
ck('step 1 waits for its command', c.step_index === 0, 'idx ' + c.step_index);
svc.handleCommand({ action: 'set_load_target', mwe: 80 });
snap = run(svc, 2);
c = ckl(snap);
/* EVERY STEP WAITS FOR CONTINUE *(OWNER, 2026-09-08, #660 item 16)*: the command satisfies the
 * step (awaiting_ack) and the player's Continue advances it; the record stays 'auto'. */
ck('step 1 satisfied by the command, waiting for Continue', c.awaiting_ack === true && c.step_index === 0 && !c.steps_done[0], 'ack ' + c.awaiting_ack + ' idx ' + c.step_index);
snap = svc.handleCommand({ action: 'checklist_check', index: 0 });
c = ckl(snap);
ck('Continue checks it off', c.steps_done[0] === true && c.step_index === 1, 'done_by ' + c.done_by[0]);
ck('recorded as instrument-graded, not by hand', c.done_by[0] === 'auto', c.done_by[0]);

// ------------------------------------------------- 3. acc auto-check (debounced)
head('3. Auto-check — acceptance predicate, instrument-first, debounced');
svc.handleCommand({ action: 'rod_nudge', group_id: ctlGroup(svc), steps: -40, speed: 'normal' });
var lim = 0;
do { snap = run(svc, 1); c = ckl(snap); lim++; } while (c && !c.awaiting_ack && lim < 400);
ck('step 2 satisfied when power_pct < 98, waiting for Continue', c && c.awaiting_ack === true && !c.steps_done[1], 'after ' + lim + ' ticks');
snap = svc.handleCommand({ action: 'checklist_check', index: 1 });
c = ckl(snap);
ck('checklist complete on Continue', c && c.complete === true && c.steps_done[1] === true, c && c.complete);
ck('graded off the instrument (HR1)', c && c.done_by[1] === 'auto', c && (c.graded_by || 'auto'));

// while complete, plant commands still descend
var r0 = svc.handleCommand({ action: 'set_heater', power_pct: 50 });
ck('commands never blocked by a checklist', !(r0 && r0.type === 'blocked'), r0 ? (r0.type || 'ok') : 'ok');

var snapStop = svc.handleCommand({ action: 'stop_checklist' });
ck('stop_checklist clears the block', ckl(snapStop) === null, 'null');

// ------------------------------------------------- 4. manual tick + wrong index
head('4. Manual tick — observation steps check by hand, active step only');
snap = svc.handleCommand({ action: 'start_checklist', procedure_id: 'zz_observe' });
c = ckl(snap);
ck('obs step does not auto-check', c.step_index === 0, 'idx ' + c.step_index);
snap = svc.handleCommand({ action: 'checklist_check', index: 1 });     // not the active step
c = ckl(snap);
ck('wrong index refused', c.step_index === 0 && !c.steps_done[0], 'idx ' + c.step_index);
snap = svc.handleCommand({ action: 'checklist_check', index: 0 });
c = ckl(snap);
ck('active obs step ticks by hand', c.steps_done[0] === true && c.step_index === 1, 'done_by ' + c.done_by[0]);
ck('manual tick recorded as manual', c.done_by[0] === 'manual', c.done_by[0]);

// free-play invariant: unrelated commands forward unaltered mid-checklist
var r1 = svc.handleCommand({ action: 'set_heater', power_pct: 0 });
ck('mid-checklist command not blocked', !(r1 && r1.type === 'blocked'), r1 ? (r1.type || 'ok') : 'ok');

// ------------------------------------------------- 5. save / load round-trip
head('5. Save/load — checklist survives a state restore');
var saved = svc.saveState();
var svc2 = mkService();
svc2.loadState(saved);
var snap2 = svc2.tick() || svc2._assembleWithInstructor();
var c2 = ckl(snap2);
ck('checklist restored', !!c2 && c2.procedure_id === 'zz_observe', c2 && c2.procedure_id);
ck('progress restored (step 1 done)', c2 && c2.steps_done[0] === true && c2.step_index === 1, c2 && 'idx ' + c2.step_index);
ck('done_by restored', c2 && c2.done_by[0] === 'manual', c2 && c2.done_by[0]);

// ------------------------------------------------- 6. instructed content clears it
head('6. Instructed content owns the card — starting a follow clears the checklist');
var snap3 = svc2.handleCommand({ action: 'start_follow', procedure_id: 'zz_lower' });
ck('follow loads', !!(snap3 && snap3.instructor && snap3.instructor.follow), snap3 && snap3.instructor && snap3.instructor.follow ? snap3.instructor.follow.procedure_id : 'none');
ck('checklist cleared by follow', ckl(snap3) === null, 'null');

// ------------------------------------------------- 7. preconditions (#395)
head('7. Preconditions — graded live, WARN and never block');
// Mechanism probe with a SYNTHETIC procedure so this section does not depend on
// which real procedures carry `precond`. Two rows: one met at hot_full_power,
// one deliberately unmet but FIXABLE by a single command (eccs_pumps_running coerces to
// 1/0 under the ~ op), which is what lets the live-clear path be observed.
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_precond_probe', category: 'control', title: 'precondition mechanism probe',
  from: 'hot_full_power', prereq: ['test'],
  precond: [
    { p: 'power_pct', op: '>', v: 90, text: 'reactor at power' },
    { p: 'eccs_pumps_running', op: '~', v: 1, tol: 0.5, text: 'safety injection running (test row)' },
  ],
  // TWO steps, and the second exists for the #619 item 3 checks below: the section needs a
  // state where the checklist is UNDERWAY but not complete, and a one-step probe cannot have
  // one. Neither step auto-checks — the section watches the banner, not the steps — so the
  // only thing that advances this is an explicit `checklist_check`.
  /* Each step carries an acceptance that CANNOT be met, so the only thing that advances this
   * probe is an explicit `checklist_check`. Without it these were bare observation steps, which
   * complete on OBSERVE_DWELL_S of SIM time — invisible at 1x across a few ticks, but at 600x a
   * single tick covers 60 s and the step checked itself off. That is the instructor working
   * correctly and the FIXTURE being non-deterministic, and it surfaced only when the warp
   * checks below started running this probe at speed. */
  steps: [{ text: 'observe (advances only by checklist_check; the section watches the banner)',
            acc: { p: 'power_pct', op: '>', v: 9e9 } },
          { text: 'observe again (the underway state for the entry-only checks)',
            acc: { p: 'power_pct', op: '>', v: 9e9 } }],
});
var svc3 = mkService();
run(svc3, 3);
snap = svc3.handleCommand({ action: 'start_checklist', procedure_id: 'zz_precond_probe' });
c = ckl(snap);
// _assembleWithInstructor steps the instructor on the snapshot it returns, so
// the verdicts are graded in the SAME snapshot the start command hands back —
// the operator never sees a bannerless frame first.
ck('verdicts graded in the start snapshot itself', !!(c && c.preconditions), c && (c.preconditions ? 'graded' : String(c.preconditions)));
snap = run(svc3, 2);
c = ckl(snap);
// pcv(): null-safe row accessor so a neutered evaluation (the injection this
// section is verified against) produces clean reds, not a TypeError.
function pcv(cc, i) { return (cc && cc.preconditions && cc.preconditions[i]) || {}; }
ck('verdicts in snapshot after a tick, order-parallel', !!(c && c.preconditions && c.preconditions.length === 2), c && c.preconditions && c.preconditions.length);
ck('met row graded true', pcv(c, 0).met === true, 'power obs ' + pcv(c, 0).obs);
ck('unmet row graded false, observation shipped', pcv(c, 1).met === false && pcv(c, 1).obs !== undefined, 'obs ' + pcv(c, 1).obs);
ck('instructor comment raised while unmet', !!(snap.instructor && snap.instructor.message), snap.instructor && String(snap.instructor.message).slice(0, 40) + '…');
var r2 = svc3.handleCommand({ action: 'set_heater', power_pct: 40 });
ck('commands not blocked while unmet (warn, never block)', !(r2 && r2.type === 'blocked'), r2 ? (r2.type || 'ok') : 'ok');
svc3.handleCommand({ action: 'set_hpi', active: true });
snap = run(svc3, 2);
c = ckl(snap);
ck('fixing the plant clears the row live', pcv(c, 1).met === true, 'obs ' + pcv(c, 1).obs);
ck('all rows met → the comment comes down', !(snap.instructor && snap.instructor.message), snap.instructor && String(snap.instructor.message));
svc3.handleCommand({ action: 'set_hpi', active: false });
snap = run(svc3, 2);
/* ONCE PER RUN, SUPERSEDING "ONCE PER EPISODE" (#732, owner playtest #724 item 15:
 * "Walkthrough leaving mode 3>1 checklist and going into mode 1, power ascension it gave me a
 * flickering warning that prerequisites for this checklist are not met since i think the reactor
 * power was on the line for these prerequisites").
 *
 * ⚠ THIS CHECK ASSERTED THE OPPOSITE and is changed deliberately, not refitted around a
 * regression. It pinned a per-EPISODE latch — re-breaking a precondition raised the comment again
 * — which is exactly the flicker: a predicate sitting ON its threshold makes an episode per
 * crossing, and the `!cklMoving` guard below cannot help because a checklist stays on step 0 for
 * as long as its first step is ungraded. MEASURED BY BACKSHOP, INHERITED: `power_pct` on the
 * `low_power` initial condition runs 9.222-10.061 %, crossing `pwr_raise_power`'s `> 10 %` row
 * twice in ten plant-minutes.
 *
 * The episode granularity was an agent's choice, never a ruling, and BOTH owner inputs on this
 * message push the same way — #619 item 3 was "probably just remove it" (scoped to entry-only
 * rather than deleted) and #724 item 15 is "stop it flickering". Once per run is strictly closer
 * to both than once per episode.
 *
 * The CLEAR is untouched and still asserted above ('all rows met -> the comment comes down'):
 * a latch that never clears is the same defect facing the other way. Proven red by injection on
 * a scratch worktree at the parent commit — this line reads `raised` there — and the count-based
 * proof across six crossings is `run_checklist_pwr2` section 2u. */
ck('re-breaking the condition does NOT re-raise the comment — once per RUN, not once per crossing (#732)',
  !(snap.instructor && snap.instructor.message), snap.instructor ? String(snap.instructor.message).slice(0, 50) : 'silent');

/* ENTRY ONLY, ONCE THE RUN IS MOVING (#619 item 3, owner: "The instructor block gets a 'before
 * you...' in the middle of mode 5>3 checklist. it doesnt make sense.").
 *
 * The latch is per EPISODE, so a checklist that CHANGES the plant walks its own preconditions
 * back out and re-raised the message mid-run — the heatup's entry rows are "plant cold" and
 * "depressurized", which heating up and pressurizing break by design.
 *
 * ⚠ THE CHECK ABOVE COULD NOT SEE THIS, and that is why it is worth writing this way: this
 * probe's steps never auto-check, so `idx` stayed 0 and the entry guard never engaged. It
 * passed before the fix AND after it. The step below advances the checklist by hand first,
 * which is the only state in which the two behaviours differ. Verified by injection: dropping
 * the `!cklMoving` term in instructor_layer.js turns the last check here red and nothing else
 * in this runner moves. */
svc3.handleCommand({ action: 'set_hpi', active: true });
snap = run(svc3, 2);
ck('entry guard fixture: the comment is down again before advancing',
  !(snap.instructor && snap.instructor.message), 'clear');
svc3.handleCommand({ action: 'checklist_check', index: 0 });
snap = run(svc3, 1);
c = ckl(snap);
ck('entry guard fixture: the checklist is UNDERWAY and not complete',
  !!(c && c.step_index > 0 && !c.complete), c && ('step_index ' + c.step_index + ', complete ' + c.complete));
svc3.handleCommand({ action: 'set_hpi', active: false });
snap = run(svc3, 3);
c = ckl(snap);
ck('MID-RUN the broken row is still graded and shown in the panel',
  pcv(c, 1).met === false, 'obs ' + pcv(c, 1).obs);
ck('...but the instructor comment does NOT re-raise once the run is moving (#619 item 3)',
  !(snap.instructor && snap.instructor.message), snap.instructor && String(snap.instructor.message).slice(0, 50));
/* CHECKING A STEP OFF NO LONGER TOUCHES THE CLOCK *(OWNER RULING, 2026-09-17: "Release with the
 * step snap." — given on being shown that the drop costs 48.8 minutes of real time per startup
 * leg and makes 10x and 60x identical)*. #619 item 6 dropped fast-forward on every checklist
 * index move; it was a READING pause, never a safety mechanism, and it clamped the player's
 * selected speed seventeen times a leg. Measured on `16046d86` before removal, `pwr_startup` at
 * a selected 10x: 29,054 broadcasts = 48.4 min of the player's life for 2,909 s of plant time.
 *
 * THESE READ THE OTHER WAY NOW, and that is the injection proof: restoring
 * `if (stepMoved) return 'step';` in `_attentionStop` (with its `_prevCklStep` bookkeeping)
 * turns the three check-off checks below red (accel 1, reason `step`) and leaves the three
 * "still drops" checks after them green — which is why those three are worth having.
 *
 * Asserted on the command's OWN return value, not a later frame: `checklist_check` calls
 * `_assembleWithInstructor` inside `handleCommand`, so that snapshot is the one a drop would
 * have stamped. Reading a later tick would pass on a service that dropped and re-armed. */
svc3.handleCommand({ action: 'stop_checklist' });
run(svc3, 1);
svc3.handleCommand({ action: 'start_checklist', procedure_id: 'zz_precond_probe' });
svc3.handleCommand({ action: 'set_speed', value: 600 });
snap = run(svc3, 2);
ck('warp fixture: the clock is at 600x with a checklist running',
  snap.metadata.time_acceleration === 600, 'accel ' + snap.metadata.time_acceleration);
// A NON-FINAL step, so this covers the ordinary case rather than completion — the removed
// dropout fired on completion too (`idx` runs to steps.length), so both cases had to stop.
snap = svc3.handleCommand({ action: 'checklist_check', index: 0 });
ck('a step checking off does NOT drop the clock (2026-09-17 ruling)',
  snap.metadata.time_acceleration === 600, 'accel ' + snap.metadata.time_acceleration);
ck('...and stamps no speed_snap, so nothing toasts and the speed buttons do not flash',
  !snap.metadata.speed_snap, snap.metadata.speed_snap ? snap.metadata.speed_snap.reason : 'no speed_snap');
// The selected speed must still be carrying two broadcasts later — a drop that landed one
// frame late would read as "no snap" on the command's own return and 1x immediately after.
snap = run(svc3, 2);
ck('the selected speed is still carrying two broadcasts later',
  snap.metadata.time_acceleration === 600 && !snap.metadata.speed_snap,
  'accel ' + snap.metadata.time_acceleration + ', snap ' +
  (snap.metadata.speed_snap ? snap.metadata.speed_snap.reason : 'none'));
/* BOTH SIDES, AGAINST THE SAME SERVICE. A service that never drops at all satisfies the three
 * checks above equally well, so the reasons that MUST survive are asserted here on svc3 itself
 * through the real `_attentionStop`. The snapshots are synthetic: each of the three costs a
 * plant evolution to reach and it is the DECISION that is under test, not the route to it —
 * the same idiom as `run_checklist_pwr2` section 12. Edge state is reset before each so the
 * previous verdict cannot answer for the next one. */
function attnVerdict(sn) {
  svc3._prevTrueState = {}; svc3._prevAlarms = []; svc3._prevScrammed = false;
  svc3._prevSpeedHold = null; svc3._prevFailureIds = {};
  return svc3._attentionStop(sn);
}
var vAlarm = attnVerdict({ alarms: [{ id: 'sg_level_lo', label: 'Steam Generator Level Low',
  priority: 'warning', state: 'active_unacknowledged' }], active_failures: [], true_state: {}, rps_state: {} });
ck('...but a NEW WARNING on a quiet board still drops the clock (#655 untouched)',
  vAlarm === 'alarm', 'verdict ' + vAlarm);
var vScram = attnVerdict({ alarms: [], active_failures: [], true_state: { scrammed: true }, rps_state: {} });
ck('...and a reactor trip still drops it', vScram === 'scram', 'verdict ' + vScram);
var vHold = attnVerdict({ alarms: [], active_failures: [],
  true_state: { speed_hold: 'accumulator arming window' }, rps_state: {} });
ck('...and a plant-declared speed_hold still drops it (#619 item 13)', vHold === 'hold', 'verdict ' + vHold);

snap = svc3.handleCommand({ action: 'stop_checklist' });
snap = run(svc3, 1);
ck('stop takes the standing comment down with the banner', !(snap.instructor && snap.instructor.message), snap.instructor && String(snap.instructor.message));

// ------------------------------------- 9. rewind readiness (#660 items 17-18)
head('9. "Rewind step" — lit only when this step\'s own checkpoint is on the ring');
/* The walkthrough lays a checkpoint at every step boundary and the board's Rewind sends
 * `rewind steps:2 exact`, so the button is a claim about the RING, not about step_index —
 * and the two come apart on a loaded save. Both gaps were measured on pwr2, 2026-09-08:
 *
 *   (A) the one-broadcast gap does NOT exist. `checklist_check` runs _assembleWithInstructor,
 *       which services the instructor's checkpoint request in the SAME call, so the snapshot
 *       the check-off returns already carries the new checkpoint: ring 3 → 4 with no tick, and
 *       a rewind issued immediately after landed at step_index 2 / simTime 2.00 — identical to
 *       the same rewind with a tick in between. Nothing to guard, so this section PINS that.
 *   (B) (until 2026-12-27; since then the load lays one checkpoint of its own, 9b.14) after a save/load the walkthrough survives and the ring does not: step_index 2 restored,
 *       checkpoints.length 0, the rewind refused "no checkpoint to rewind to" with step_index
 *       unmoved — under a button drawn lit on `step_index > 0`.
 *
 * A synthetic procedure, like section 7: four steps whose acceptance can never be met, so the
 * only thing that moves the index is an explicit `checklist_check` and the ring arithmetic is
 * exact rather than at the mercy of a step grading itself off a live plant. */
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_rewind_probe', category: 'control', title: 'rewind-ring mechanism probe',
  from: 'hot_full_power', prereq: ['test'],
  steps: [0, 1, 2, 3].map(function (i) {
    return { text: 'rewind probe step ' + i + ' (advances only by checklist_check)',
             acc: { p: 'power_pct', op: '>', v: 9e9 } };
  }),
});
var svc5 = mkService();
run(svc5, 3);
/* The player was in FREE PLAY before pressing Start, so the ring already holds the sandbox
 * cadence's own checkpoint — measured 1 here. It sits UNDER the walkthrough's checkpoint 0,
 * which is why `rewind_ready` cannot be "the ring has two entries": at step 0 that is true and
 * a rewind would land the player BEFORE the walkthrough began. */
var ringFree = svc5.checkpoints.length;
var s5 = svc5.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
var c5 = ckl(s5);
var ring0 = svc5.checkpoints.length;
ck('start lays the walkthrough\'s checkpoint 0 on top of free play\'s',
   ring0 === ringFree + 1 && ringFree >= 1, 'ring ' + ringFree + ' → ' + ring0);
ck('step 0 is NOT rewind-ready even with an earlier checkpoint on the ring',
   c5.rewind_ready === false && c5.step_index === 0, 'ready ' + c5.rewind_ready + ', idx ' + c5.step_index + ', ring ' + ring0);
// --- step 0 → 1. The check-off's OWN snapshot must already be rewind-ready (measurement A).
s5 = svc5.handleCommand({ action: 'checklist_check', index: 0 });
c5 = ckl(s5);
var tStep1 = svc5.simTime;                    // the start of step 1 — where a later rewind lands
ck('the check-off lays its checkpoint in the SAME broadcast (no one-tick gap)',
   svc5.checkpoints.length === ring0 + 1, 'ring ' + ring0 + ' → ' + svc5.checkpoints.length);
ck('rewind_ready true on the snapshot the check-off returns',
   c5.rewind_ready === true && c5.step_index === 1, 'ready ' + c5.rewind_ready + ', idx ' + c5.step_index);
s5 = run(svc5, 2);
c5 = ckl(s5);
ck('...and still true after the next broadcast, ring unchanged',
   c5.rewind_ready === true && svc5.checkpoints.length === ring0 + 1, 'ready ' + c5.rewind_ready + ', ring ' + svc5.checkpoints.length);
// --- step 1 → 2, then rewind: exactly one step back, to the start of step 1.
s5 = svc5.handleCommand({ action: 'checklist_check', index: 1 });
run(svc5, 3);
ck('at step 2 with a checkpoint per boundary', ckl(s5).step_index === 2 && svc5.checkpoints.length === ring0 + 2,
   'idx ' + ckl(s5).step_index + ', ring ' + svc5.checkpoints.length + ' (expected ' + (ring0 + 2) + ')');
var rw5 = svc5.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true });
var cr5 = ckl(rw5);
ck('rewind steps:2 exact lands exactly ONE step back',
   rw5.type === 'state' && cr5 && cr5.step_index === 1 && cr5.steps_done[1] === false,
   'idx ' + (cr5 && cr5.step_index) + ', step1 done ' + (cr5 && cr5.steps_done[1]));
ck('...and the plant comes back with it, at the start of that step',
   Math.abs(svc5.simTime - tStep1) < 1e-9, svc5.simTime.toFixed(2) + ' vs ' + tStep1.toFixed(2));
/* Derived from the ring, not book-kept: _rewind TRUNCATES to the target, so a remembered
 * "checkpoint laid at step N" would now read stale and a second press would be dark. */
ck('the rewound-to step is itself rewind-ready (a second press works)',
   cr5.rewind_ready === true && svc5.checkpoints.length === ring0 + 1,
   'ready ' + cr5.rewind_ready + ', ring ' + svc5.checkpoints.length + ' (expected ' + (ring0 + 1) + ')');
// --- save/load mid-walkthrough: progress survives, the ring does not (measurement B).
var saved5 = JSON.parse(JSON.stringify(svc5.saveState()));
var svc6 = mkService();
/* THE LOADING SERVICE MUST HAVE A RING OF ITS OWN, or "loadState clears the ring" is pinned on
 * a NON-EVENT: a freshly constructed service starts with checkpoints [] anyway, and the probe
 * below passed unchanged with loadState's `this.checkpoints = []` deleted. Three free-play ticks
 * put a sandbox checkpoint on it first, which is also the player's real path (load from a game
 * already in progress). */
run(svc6, 3);
var ringPre6 = svc6.checkpoints.length;
var ld5 = svc6.loadState(saved5);
var c6 = ckl(ld5) || ckl(svc6.tick());
ck('a loaded save keeps the walkthrough\'s progress', !!c6 && c6.step_index === 1 && c6.procedure_id === 'zz_rewind_probe',
   c6 && ('idx ' + c6.step_index));
ck('...and clears the rewind ring but for the moment it was loaded at', ringPre6 >= 1 && svc6.checkpoints.length === 1 && svc6.checkpoints[0].resumed === true && Math.abs(svc6.checkpoints[0].metadata.sim_time - saved5.metadata.sim_time) < 1e-9, 'ring ' + ringPre6 + ' → ' + svc6.checkpoints.length);
ck('so the button is lit, sends one step and says where it lands', c6.rewind_ready === true && c6.rewind_steps === 1 && c6.rewind_resumed === true && c6.rewind_to_step === 2, JSON.stringify([c6.rewind_ready, c6.rewind_steps, c6.rewind_resumed, c6.rewind_to_step]));
var rw6 = svc6.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true });
ck('a rewind of two, which the ring does not hold, refuses cleanly and moves nothing',
   rw6 && rw6.type === 'error' && svc6.instructor.checklist.idx === 1 && svc6.checkpoints.length === 1,
   (rw6 && rw6.message) + '; idx ' + svc6.instructor.checklist.idx);
svc5.handleCommand({ action: 'stop_checklist' });

/* 9b. THE TRIP BANNER NAMES THE STEP REWIND LANDS ON (layman pass 2026-12-19, S-4: "back to before the trip" landed at
 * the start of step 4 from step 5, 62.9 plant-min earlier). `rewind_to_step` is M5's own answer, read off the ring slot
 * the button restores; here it is checked against what the button (the exact command ui/app.js sends) really does. */
(function () {
  function trip(svc) { svc.handleCommand({ action: 'scram' }); return run(svc, 5); }
  var svc = mkService(); run(svc, 3);
  var s = svc.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
  var t1 = trip(svc), c = ckl(t1);
  ck('9b.1 trip on step 1: notice up, Rewind not ready, no step named (the unnamed wording is the fallback)',
     c.trip_notice === true && c.rewind_ready === false && c.rewind_to_step === null, 'notice ' + c.trip_notice + ' ready ' + c.rewind_ready + ' to ' + c.rewind_to_step);
  /* every check ticked before the trip (Steam Generator Level 4, newcomer 2026-12-24): the notice says the walkthrough cannot carry on, so Continue is not offered; it was before the trip */
  (function () { var P = RD.InstructorLayer.prototype, g = P._gradeChecklist, n = P._tripNotice, v = mkService(), x, y; run(v, 3); v.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
    P._gradeChecklist = function (s) { g.call(this, s); this.checklist.awaitingAck = true; }; x = ckl(trip(v)); P._tripNotice = function () { return false; }; y = ckl(run(v, 1)).awaiting_ack; P._gradeChecklist = g; P._tripNotice = n; x = x.awaiting_ack;
    ck('9b.0 after a trip that ends the walkthrough Continue is not offered (and is, with the rule taken out)', !x && y === true, x + ' / ' + y); })();
  var m1 = t1.instructor.message || '';
  ck('9b.1b the null case offers no Rewind (its button is disabled): the comment names only the way out',
     /start it again from the beginning/.test(m1) && !/Rewind/.test(m1), m1.slice(-100));
  var svcB = mkService(); run(svcB, 3);
  svcB.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
  svcB.handleCommand({ action: 'checklist_check', index: 0 });
  svcB.handleCommand({ action: 'checklist_check', index: 1 });
  svcB.handleCommand({ action: 'scram' });                 // the instant after a step change, no tick between
  var t3 = run(svcB, 5); c = ckl(t3);
  var onStep = c.step_index + 1, named = c.rewind_to_step;
  var msgLearn = t3.instructor.message || '';
  ck('9b.2 trip on step 3: the notice names step 2 (one back), not the step on screen',
     c.trip_notice === true && named === 2 && onStep === 3, 'on step ' + onStep + ', names ' + named);
  ck('9b.3 the instructor comment says the same step',
     /start of step 2, before the trip/.test(msgLearn), msgLearn.slice(-110));
  svcB.register = 'industry'; svcB.instructor.setRegister('industry');
  var ind = (run(svcB, 2).instructor.message) || '';
  ck('9b.4 industry register names it too', /Rewind to the start of step 2 \(pre-trip checkpoint\), or exit/.test(ind), ind.slice(-90));
  svcB.instructor.setRegister('learning');
  // The button: exactly what ui/app.js [data-wt-rewind] sends.
  var rw = svcB.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true });
  var landed = ckl(rw).step_index + 1;
  ck('9b.5 pressing the button lands on the step the notice named', landed === named && !rw.true_state.scrammed && !ckl(rw).trip_notice, 'named ' + named + ', landed ' + landed);
  // A Rewind already used once: trip again from the landing; it names the step one further back.
  var t4 = trip(svcB); c = ckl(t4);
  var named2 = c.rewind_to_step;
  var rw2 = svcB.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true });
  var landed2 = ckl(rw2).step_index + 1;
  ck('9b.6 after one Rewind, a second trip names the NEW landing step and the button agrees', named2 === 1 && landed2 === named2, 'named ' + named2 + ', landed ' + landed2);
  // The one-broadcast lag: when a step advances on its own and the scram lands on its entry tick, the comment is raised
  // BEFORE M5 has laid that step's checkpoint (no shipped path reproduces it headlessly: Continue lays it at once). So
  // the lag is forced at the seam: the comment stands with no landing step known, then M5 reports one, and the very next
  // read must name it (getMessage re-words a standing trip comment on every read).
  var svcL = mkService(); run(svcL, 3);
  svcL.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
  svcL.handleCommand({ action: 'checklist_check', index: 0 });
  run(svcL, 2); svcL.handleCommand({ action: 'scram' }); run(svcL, 5);
  var instL = svcL.instructor;
  instL.setRewindReady(false, -1);
  var before = instL.getMessage().message || '';
  instL.setRewindReady(true, 0, [0]);
  var after = instL.getMessage().message || '';
  ck('9b.10 a standing trip comment raised before the checkpoint exists is re-worded to name the step once it does',
     /start it again from the beginning/.test(before) && /start of step 1, before the trip/.test(after), before.slice(-60) + ' -> ' + after.slice(-70));
  // Stale ring: a stopped run's checkpoints under a restart must not be named.
  var svcC = mkService(); run(svcC, 3);
  svcC.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
  svcC.handleCommand({ action: 'checklist_check', index: 0 });
  svcC.handleCommand({ action: 'stop_checklist' });
  svcC.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' });
  c = ckl(svcC.handleCommand({ action: 'scram' }) && run(svcC, 5));
  ck('9b.7 a restart at step 1 over the old run\'s ring names nothing', c.rewind_ready === false && c.rewind_to_step === null, 'ready ' + c.rewind_ready + ' to ' + c.rewind_to_step);
  // The banner's words (ui/app.js), evaluated from the shipped source so the string cannot drift from the check.
  var src = require('fs').readFileSync(require('path').join(__dirname, '..', 'ui', 'app.js'), 'utf8');
  var a = src.indexOf('var CKL_TRIP_NOTICE = {'), b = src.indexOf('/* IS ANY OF THE STEP HIDDEN BELOW THE FOLD?');
  var tripText = new Function('bw', src.slice(a, b) + '; return cklTripNoticeText;')(function (t) { return t; });   // bw: the page puts in the names of the board drawn
  var L = tripText('learning', 4), I = tripText('industry', 4);
  ck('9b.8 the banner names the step in both registers and falls back unnamed',
     /go back to the start of step 4, before the trip/.test(L) && /Rewind to the start of step 4 \(pre-trip checkpoint\), or exit/.test(I) &&
     !/Rewind/.test(tripText('learning', null)) && /start it again from the beginning/.test(tripText('learning', null)) && !/Rewind/.test(tripText('industry', null)) && /No pre-trip checkpoint is available/.test(tripText('industry', null)),
     L.slice(60, 160) + ' | ' + I.slice(-60));
  /* 9c. THE BANNER SAYS WHAT TRIPPED THE REACTOR. Every cause the protection system can latch: its reactor trips, the causes it
   * assigns by name (the button, safety injection), and each signal that can start safety injection. Then real trips on the full stack. */
  var PR = RD.pwr2.protection, IL = RD.InstructorLayer, protSrc = require('fs').readFileSync(require('path').join(__dirname, '..', 'engines', 'pwr2', 'pwr2_protection.js'), 'utf8');
  var fns = PR.functions(), causes = fns.filter(function (f) { return f.kind === 'rps'; }).map(function (f) { return { last_trip_reason: f.id }; })
    .concat((protSrc.match(/trip_cause = '[a-z_0-9]+'/g) || []).map(function (x) { return { last_trip_reason: x.split("'")[1] }; }), [{ last_trip_reason: 'manual scram' }],
            fns.filter(function (f) { return f.kind === 'esfas'; }).map(function (f) { return { last_trip_reason: 'safety_injection', si_cause: f.id }; }));
  var spRows = run(mkService(), 2).rps_state.trip_setpoints; causes.forEach(function (r) { r.trip_setpoints = spRows; });
  var generic = IL.tripWhy({ last_trip_reason: 'safety_injection' }).learning;
  var bare = function (why) { return causes.filter(function (r) { var w = why(r); return !w || !w.learning || !w.industry || /[_{\u2014\u2013]|\. /.test(w.learning + w.industry) || (r.si_cause && w.learning === generic) || tripText('learning', 4, w).indexOf('The reactor tripped: ' + w.learning + '. ') !== 0; })
    .map(function (r) { return r.si_cause || r.last_trip_reason; }); };
  var none = bare(IL.tripWhy), red = bare(function (r) { return r.last_trip_reason === 'lo_flow' || r.si_cause === 'si_hi_ctmt_press' ? null : IL.tripWhy(r); });
  ck('9c.1 every cause the plant can trip on has words in both registers', causes.length >= 17 && none.length === 0, none.length ? 'NO WORDS: ' + none.join(', ') : causes.length + ' causes');
  ck('9c.2 ...and the check is red with two of them taken out', red.join() === 'lo_flow,si_hi_ctmt_press', red.join());
  ck('9c.3 a cause without words falls back to the text that names none',
     IL.tripWhy({ last_trip_reason: 'reactor trip' }) === null && IL.tripWhy({ last_trip_reason: null }) === null && IL.tripWhy({ last_trip_reason: 'constructor' }) === null &&
     tripText('learning', 4, null) === L && /^The reactor has tripped\. /.test(L), L.slice(0, 60));
  /* the numbers in the words are the protection table's own `sp`, and follow it */
  var inPct = function (sp) { return Math.round(sp * 100) + ' %'; }, inPsi = function (sp) { return Math.round(sp * 145.0377) + ' psi'; }, NUMBERED = { hi_pzr_press: inPsi, hi_flux_lo: inPct, hi_pzr_level: inPct, sg_lolo_level: inPct, lo_pzr_press: inPsi };
  var numbers = function (rows) { return fns.filter(function (f) { return f.kind === 'rps'; }).filter(function (f) { var w = (IL.tripWhy({ last_trip_reason: f.id, trip_setpoints: rows }) || {}).learning || '', want = NUMBERED[f.id]; return want ? w.indexOf(' ' + want(f.sp)) < 0 : /[0-9]/.test(w); }).map(function (f) { return f.id; }); };
  var moved = spRows.map(function (r) { return Object.assign({}, r, { setpoint: r.setpoint * 0.9 }); });
  ck('9c.3b the numbers in the words are the protection table\'s setpoints; with the setpoints moved the words move, and without them no cause is named',
     numbers(spRows).length === 0 && numbers(moved).join() === 'hi_pzr_press,lo_pzr_press,hi_flux_lo,hi_pzr_level,sg_lolo_level' && IL.tripWhy({ last_trip_reason: 'hi_pzr_level' }) === null, numbers(spRows).join() + ' | ' + numbers(moved).join());
  function onStep2() { var v = mkService(); run(v, 3); v.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' }); v.handleCommand({ action: 'checklist_check', index: 0 }); run(v, 2); return v; }
  function whyAfter(v, cmds) { cmds.forEach(function (q) { v.handleCommand(q); }); var s = null, i; for (i = 0; i < 400; i++) { s = v.tick() || s; if (s && s.rps_state.scrammed) break; } s = run(v, 3); return { id: s.rps_state.last_trip_reason, why: (ckl(s).trip_why || {}).learning || null, notice: ckl(s).trip_notice }; }
  var fl = function (id) { return { action: 'inject_failure', failure_id: id, severity: 1 }; };
  var vT = onStep2(), before = ckl(run(vT, 1)).trip_why, w1 = whyAfter(vT, [fl('turbine_trip')]);
  ck('9c.4 the turbine trips at full power and the pressure trips the reactor: the notice says both', before === null && w1.id === 'hi_pzr_press' && w1.why === 'Primary pressure rose to 2350 psi after the turbine tripped', JSON.stringify(w1));
  /* a save keeps the sentence; the same save without the field (an older one) loads and names the pressure alone */
  var reload = function (sv) { var v = mkService(); v.loadState(JSON.parse(JSON.stringify(sv))); return (ckl(run(v, 3)).trip_why || {}).learning; };
  var svT = JSON.parse(JSON.stringify(vT.saveState())), kept = reload(svT), cut = 0;
  (function strip(o) { if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (k === 'trip_cause' && o.procedure_id) { delete o[k]; cut++; } else strip(o[k]); }); })(svT);
  ck('9c.4b a loaded save keeps the sentence, and a save from before the field loads', kept === w1.why && cut > 0 && reload(svT) === 'Primary pressure rose to 2350 psi', kept + ' | ' + cut);
  var back = vT.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true }), cb = ckl(run(vT, 2)), w2 = whyAfter(vT, [{ action: 'scram' }]);
  ck('9c.5 after a Rewind the old cause is gone, and the next trip names its own', back.type !== 'error' && cb.trip_why === null && !cb.trip_notice && w2.why === 'you pressed SCRAM', JSON.stringify(w2));
  var vF = onStep2(), w3 = whyAfter(vF, [fl('station_blackout')]); vF.handleCommand({ action: 'scram' }); var w4 = ckl(run(vF, 40)).trip_why;
  ck('9c.6 the first cause stands: pumps lost, then SCRAM pressed and more trips come in', w3.id === 'lo_flow' && /Coolant flow/.test(w3.why) && w4 && w4.learning === w3.why, JSON.stringify(w3));
  var vS = onStep2(), w5 = whyAfter(vS, [fl('steam_line_break')]);
  ck('9c.7 a safety injection says which reading started it', w5.id === 'safety_injection' && /^Steam pressure was so low/.test(w5.why), JSON.stringify(w5));
  for (var sT = 0; sT < 900; sT++) vS.tick();
  vS.handleCommand({ action: 'set_hpi', active: false }); var s6 = run(vS, 20);
  ck('9c.8 ECCS STOP 90 s later clears the plant\'s own record, and the notice still says it, also from a save', s6.rps_state.scrammed && s6.rps_state.si_cause === null && ckl(s6).trip_why.learning === w5.why && reload(vS.saveState()) === w5.why, JSON.stringify([s6.rps_state.si_cause, ckl(s6).trip_why]));
  var vR = onStep2(), r1 = whyAfter(vR, [{ action: 'scram' }]); for (sT = 0; sT < 600; sT++) vR.tick(); vR.handleCommand({ action: 'reset_rps' });
  var r2 = run(vR, 10), r3 = whyAfter(vR, [fl('steam_line_break')]);
  ck('9c.9 the trip reset by the player: the cause goes with it, and the next trip names its own', r1.why === 'you pressed SCRAM' && !r2.rps_state.scrammed && ckl(r2).trip_why === null && r3.id === 'safety_injection' && /^Steam pressure/.test(r3.why), JSON.stringify(r3));
  /* ROD MG TRIP drops the rods without a trip signal; the pressure trips the reactor 26 s later. The start is named, also from a save; not with
   * the rods already in or no power lost, and not when another cause trips it. The gauge has crossed the number the sentence gives. */
  var psiAt = function (s) { return s.instruments.primary_pressure * 145.0377; }, MG = { action: 'trip_rod_mg' }, LOW = 'Primary pressure was below its low limit of 1775 psi';
  var vM = onStep2(); vM.handleCommand(MG); var sM = run(vM, 30), quiet = !sM.rps_state.scrammed && !ckl(sM).trip_notice, w7 = whyAfter(vM, []), pM = psiAt(vM.assembleSnapshot());
  ck('9c.10 ROD MG TRIP, then the low pressure trips the reactor: the notice names the start, also from a save', quiet && w7.id === 'lo_pzr_press' && w7.why === 'Primary pressure fell below 1775 psi after ROD MG TRIP dropped the rods' && pM < 1775 && reload(vM.saveState()) === w7.why, JSON.stringify(w7) + ' gauge ' + pM.toFixed(0));
  var vM2 = onStep2(); vM2.handleCommand(MG); run(vM2, 30); var w8 = whyAfter(vM2, [{ action: 'scram' }]);
  /* hot standby, no power to lose: ROD MG TRIP does not bring the pressure down, the relief valve does */
  var vP = new RD.SimulationService({ seed: 42, plant_id: 'pwr2', initial_state: 'hot_zero_power' }); vP.running = true; run(vP, 3); vP.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' }); run(vP, 5); vP.handleCommand(MG); run(vP, 30);
  vP.handleCommand({ action: 'open_porv_manual' }); run(vP, 200); var w9 = whyAfter(vP, []);
  ck('9c.11 ...SCRAM pressed in between names SCRAM, and a low pressure of another kind does not name ROD MG TRIP', w8.why === 'you pressed SCRAM' && w9.id === 'lo_pzr_press' && w9.why === LOW, JSON.stringify([w8, w9]));
  /* a cold plant: the trip's block released at 362 psi trips the reactor at once, and the pressure never fell */
  function heatup() { var v = new RD.SimulationService({ seed: 42, plant_id: 'pwr2', initial_state: 'cold_shutdown' }); v.running = true; run(v, 5); v.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_heatup' }); run(v, 5); return v; }
  var on = function (v, n) { v.handleCommand({ action: 'set_instructor_rules', on: false }); for (var k = 0; ckl(v.assembleSnapshot()).step_index + 1 < n && k < 20; k++) { v.handleCommand({ action: 'checklist_check', index: ckl(v.assembleSnapshot()).step_index }); run(v, 2); } return v; };
  var vC = on(heatup(), 3), top = 0, w10; for (sT = 0; sT < 50; sT++) top = Math.max(top, psiAt(vC.tick()));
  w10 = whyAfter(vC, [{ action: 'set_trip_block', trip_id: 'lo_press', blocked: false }]);
  ck('9c.12 the low-pressure sentence is true where the pressure never fell', top < 500 && w10.notice && w10.why === LOW, 'highest ' + top.toFixed(0) + ' psi ' + JSON.stringify(w10));
  var ot = IL.tripWhy({ last_trip_reason: 'ot_delta_t' }).learning;
  ck('9c.13 overtemperature says what the water was, not that it got hotter', ot === 'the water in the reactor was too hot for its pressure', ot);
  /* 9b.11 "before the trip" is only said of a step that began untripped. Heatup, a player's own route: SCRAM in step 1 (allowed), on to step 2
   * (which asks for the reset), SCRAM again in step 3. Step 2 began tripped, so the notice names step 1, two presses away, and both presses work */
  var vH = heatup(); vH.handleCommand({ action: 'scram' }); run(vH, 100); on(vH, 2); vH.handleCommand({ action: 'reset_rps' }); run(vH, 5); on(vH, 3);
  var untripped = !vH.assembleSnapshot().rps_state.scrammed; vH.handleCommand({ action: 'scram' }); var sH = run(vH, 5), cH = ckl(sH), tr = cH.trip_rewind || {}, mH = sH.instructor.message || '', press = { action: 'rewind', steps: 2, scope: 'full', exact: true };
  var bH = tripText('learning', tr.step, cH.trip_why, tr.presses), iH = tripText('industry', tr.step, cH.trip_why, tr.presses), h1 = vH.handleCommand(press), h2 = vH.handleCommand(press);
  ck('9b.11 a step that began tripped is not offered as "before the trip": two presses to the one before it, and they land there', untripped && cH.trip_notice && cH.rewind_to_step === 2 && tr.step === 1 && tr.presses === 2 &&
     /Press Rewind step twice to go back to the start of step 1, before the trip/.test(bH) && /Rewind 2 checkpoints to the start of step 1 \(pre-trip/.test(iH) && /press Rewind step twice to go back to the start of step 1, before the trip/.test(mH) &&
     ckl(h1).step_index === 1 && h1.rps_state.scrammed && ckl(h2).step_index === 0 && !h2.rps_state.scrammed, JSON.stringify(tr) + ' ' + mH.slice(-130));
  /* 9b.13 a walkthrough ended after a trip and started again on the same plant: the earlier run's checkpoints lie under step 1, where the button is off */
  var vR = on(heatup(), 3); vR.handleCommand({ action: 'scram' }); run(vR, 5); vR.handleCommand({ action: 'stop_checklist' }); vR.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_heatup' }); run(vR, 5);
  on(vR, 2); vR.handleCommand({ action: 'reset_rps' }); run(vR, 5); on(vR, 3); var upR = !vR.assembleSnapshot().rps_state.scrammed; vR.handleCommand({ action: 'scram' }); var sR = run(vR, 5), under = vR.checkpoints.filter(function (c) { var k = c.instructor.checklist; return k && k.idx === 2; }).length;
  ck('9b.13 a second run on the same plant: no Rewind presses are asked for past its step 1', upR && under === 2 && ckl(sR).trip_notice && ckl(sR).trip_rewind === null && vR._checklistRewindRing().join() === '1,0', JSON.stringify([ckl(sR).trip_rewind, vR._checklistRewindRing(), under]));
  var vX = onStep2(); vX.checkpoints.forEach(function (c) { c.control_failure.rps.scrammed = true; }); vX.handleCommand({ action: 'scram' }); var sX = run(vX, 5);
  ck('9b.12 no untripped step on the ring: no Rewind is offered', ckl(sX).trip_notice && ckl(sX).trip_rewind === null && !/Rewind/.test(sX.instructor.message) && /start it again from the beginning/.test(sX.instructor.message), (sX.instructor.message || '').slice(-90));
  /* 9b.14 A GAME LOADED IN STEP 2, A TRIP ON THE NEXT STEP (play-test, 2026-12-27): it cost the whole walkthrough. The way back is to the moment it was loaded, from that step and from the ones after it, from step 1 too; the notice names it; the save is not a byte larger */
  var SP = RD.SimulationService.prototype, resume = function (at, brk) {
    var v0 = mkService(), v = new RD.SimulationService({ seed: 42 }), o = {}, back = function () { return v.handleCommand({ action: 'rewind', steps: ckl(v.assembleSnapshot()).rewind_steps || 2, scope: 'full', exact: true }); }, see = function () { var c = ckl(run(v, 3)); return c; };
    run(v0, 3); v0.handleCommand({ action: 'start_checklist', procedure_id: 'zz_rewind_probe' }); run(v0, 3); if (at > 1) on(v0, at); var sv = v0.saveState(), t0 = v0.simTime, n0 = JSON.stringify(sv).length; v.loadState(JSON.parse(JSON.stringify(sv))); if (brk) v.checkpoints = []; v.running = true; o.grew = JSON.stringify(v.saveState()).length - n0;
    v.handleCommand({ action: 'scram' }); var c = see(), r = back(); o.here = [c.trip_rewind && c.trip_rewind.step, !!r.metadata && Math.abs(v.simTime - t0) < 0.2, !!r.rps_state && !r.rps_state.scrammed].join();
    on(v, at + 1); v.handleCommand({ action: 'scram' }); c = see(); o.tr = c.trip_rewind; o.say = tripText('learning', (c.trip_rewind || {}).step, c.trip_why, (c.trip_rewind || {}).presses, (c.trip_rewind || {}).resumed); o.msg = v.assembleSnapshot().instructor.message || ''; r = back(); o.next = [!!r.metadata && Math.abs(v.simTime - t0) < 0.2, !!r.rps_state && !r.rps_state.scrammed, ckl(v.assembleSnapshot()).step_index + 1].join();
    r = back(); o.again = !!r.metadata && Math.abs(v.simTime - t0) < 0.2; o.starts = v._checklistRewindSteps().join(); return o; }, where = /back to where this saved game was loaded, in step (\d), before the trip/, okR = function (o, n) { return o.here === n + ',true,true' && o.next === 'true,true,' + n && o.again && o.starts === '' && o.grew === q0.grew && !!o.tr && o.tr.presses === 1 && (where.exec(o.say) || [])[1] === '' + n && (where.exec(o.msg) || [])[1] === '' + n; };
  var q0 = resume(2, 1), q2 = resume(2), q1 = resume(1);
  ck('9b.14 a loaded game: Rewind step goes back to the moment it was loaded, on that step and on the next, the notice names it, and a save is as large as without it', okR(q2, 2), JSON.stringify(q2)); ck('9b.14 ...a game loaded in step 1 too', okR(q1, 1), JSON.stringify(q1));
  ck('   red when broken: nothing is laid at the load', !okR(q0, 2) && q0.tr === null && /start it again from the beginning/.test(q0.say), JSON.stringify(q0));
  var uiUses = /cklTripNoticeText\(ui\.register, ck\.trip_rewind \? ck\.trip_rewind\.step : null, ck\.trip_why, ck\.trip_rewind \? ck\.trip_rewind\.presses : 1, !!\(ck\.trip_rewind && ck\.trip_rewind\.resumed\)\)/.test(src);
  ck('9b.9 the banner is drawn from the snapshot\'s trip_rewind and trip_why', uiUses, 'call site ' + uiUses);
  svc.handleCommand({ action: 'stop_checklist' });
})();

// ------------------------- 10. behind-the-scenes failures + narrative (#670 Phase 1)
head('10. Incident walkthroughs — a step fires its own failures, and carries the history');
/* *(OWNER, 2026-09-08: "these ones will automatically trigger failures behind the scenes.")*
 *
 * A synthetic procedure, for the same reason sections 7 and 9 use one: every step's acceptance
 * is unmeetable, so nothing but an explicit `checklist_check` moves the index and the ring
 * arithmetic below is exact rather than at the mercy of a plant grading itself.
 *
 * `porv_indicator_stuck_closed` is the when-gated and cleared id on purpose — it is an INSTRUMENT
 * failure, so the plant stays quiet while the probe drives it, and a mechanism check does not turn
 * into a transient. `stuck_porv_open` is the one that actually does something, which is what makes
 * the rewind check below a claim about the PLANT and not only about a bookkeeping flag. */
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_inject_probe', category: 'control', title: 'behind-the-scenes failure mechanism probe',
  from: 'hot_full_power', prereq: ['test'],
  steps: [
    { text: 'step 0 — the PORV sticks open behind the scenes',
      inject: [{ failure: 'stuck_porv_open', severity: 1.0 }],
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 1 — the indicator fails, but only once safety injection is running',
      inject: [{ failure: 'porv_indicator_stuck_closed', when: { p: 'eccs_pumps_running', op: '>', v: 0.5 } }],
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 2 — both are cleared',
      clear: ['stuck_porv_open', 'porv_indicator_stuck_closed'],
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 3 — a narrative step', crew: true,
      story: { clock: '04:00:37', saw: 'Every alarm on the board.', knew: 'Feedwater had been lost.',
               did: 'They read the turbine trip and looked for the reason.' },
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
  ],
});
var svc7 = mkService();
run(svc7, 3);
function failIds(snap) { return (snap && snap.active_failures || []).map(function (f) { return f.id || f; }); }
function inj(snap) { var cc = ckl(snap); return (cc && cc.injected) || []; }

/* COUNT WHAT DESCENDS, not what the plant ends up with. "Fires once" is a claim about the
 * commands the instructor issues, and an idempotent failure table would hide a re-injection
 * completely — the plant looks identical either way. */
/* ⚠ AND RE-ARM IT AFTER A REWIND. `scope:'full'` REBUILDS THE PLANT and M5 re-points
 * `instructor.below` at the new ControlFailureLayer, so a wrapper installed once is silently
 * gone the moment the thing it exists to measure happens — measured here: the re-entry check
 * read "0 new inject_failure" beside a plant that plainly had the failure back. A counter that
 * cannot count during the event it is watching is the #286 shape, one layer down. */
var injCount = 0, wrappedBelow = null;
function armInjectCounter() {
  var b = svc7.instructor.below;
  if (!b || b === wrappedBelow) return;
  wrappedBelow = b;
  var real = b.handleCommand.bind(b);
  b.handleCommand = function (cmd) {
    if (cmd && cmd.action === 'inject_failure') injCount++;
    return real(cmd);
  };
}
armInjectCounter();

var s7 = svc7.handleCommand({ action: 'start_checklist', procedure_id: 'zz_inject_probe' });
/* THE ENTRY TICK IS DELIBERATELY NOT THE FIRING TICK — see `_checklistFire`. The step's start
 * checkpoint is laid in this very assemble, AFTER the instructor steps, so firing on entry would
 * bake the failure into the checkpoint Rewind restores. This check pins that ordering. */
ck('nothing fires on the step\'s ENTRY tick (the checkpoint is laid in this same broadcast)',
   failIds(s7).indexOf('stuck_porv_open') === -1 && inj(s7).length === 0,
   'active [' + failIds(s7).join(',') + '], injected [' + inj(s7).join(',') + ']');
s7 = run(svc7, 3);
ck('(a) the step\'s `inject` fires behind the scenes — the failure is active on the plant',
   failIds(s7).indexOf('stuck_porv_open') >= 0, 'active_failures [' + failIds(s7).join(',') + ']');
ck('(a) ...and the checklist snapshot reports what THIS step injected',
   inj(s7).length === 1 && inj(s7)[0] === 'stuck_porv_open', 'injected [' + inj(s7).join(',') + ']');
// (c) once per step entry, not once per tick.
var countAfterFirst = injCount;
s7 = run(svc7, 50);
ck('(c) it fires ONCE — 50 further broadcasts issue no second inject_failure',
   injCount === countAfterFirst && countAfterFirst === 1, injCount + ' inject_failure commands in all');

/* (g) A SAVE TAKEN MID-STEP CARRIES THE FIRED-SET. This is the check that makes the two
 * `getState`/`loadState` lines load-bearing rather than decorative — and it exists because the
 * REWIND probe below could not see them: a rewind in this probe lands on the checklist's own
 * step-boundary checkpoints, and those are laid immediately AFTER `_checklistCheckOff` clears
 * the set, so they are empty either way. Measured: deleting `fired`/`injected` from `getState`
 * reddened nothing at all until this check existed.
 *
 * The consequence it pins is a player's, not a harness's: load a saved game in the middle of an
 * incident walkthrough and the step must not break the plant a second time. With an idempotent
 * failure table the PLANT looks identical, which is exactly why the command count is what is
 * asserted here — the #542 shape, where the reading that could tell the two apart was the one
 * nobody took. */
var saved7 = JSON.parse(JSON.stringify(svc7.saveState()));
(function () {
  var svc8 = mkService();
  run(svc8, 3);
  var ld = svc8.loadState(saved7);
  var b8 = svc8.instructor.below, n8 = 0;
  var real8 = b8.handleCommand.bind(b8);
  b8.handleCommand = function (cmd) { if (cmd && cmd.action === 'inject_failure') n8++; return real8(cmd); };
  var s8 = run(svc8, 6);
  var c8 = ckl(s8);
  ck('(g) a save restored mid-step does NOT fire the step\'s injection a second time',
     n8 === 0, n8 + ' inject_failure commands after the restore');
  ck('(g) ...and the restored card still reports what the step injected',
     !!c8 && (c8.injected || []).indexOf('stuck_porv_open') >= 0 && c8.step_index === 0,
     c8 ? 'injected [' + (c8.injected || []).join(',') + '] at idx ' + c8.step_index : 'no checklist');
  ck('(g) ...on a plant that still carries it (the failure survived the save, so a re-fire would be a duplicate)',
     failIds(s8).indexOf('stuck_porv_open') >= 0, 'active [' + failIds(s8).join(',') + ']');
  b8.handleCommand = real8;
})();

// (b) a `when`-gated entry waits for its predicate, not for the step.
svc7.handleCommand({ action: 'checklist_check', index: 0 });
s7 = run(svc7, 6);
ck('(b) a `when`-gated inject does NOT fire on step entry',
   failIds(s7).indexOf('porv_indicator_stuck_closed') === -1 && inj(s7).length === 0,
   'active [' + failIds(s7).join(',') + ']');
svc7.handleCommand({ action: 'set_hpi', active: true });
s7 = run(svc7, 3);
ck('(b) ...and fires on the first tick the predicate holds',
   failIds(s7).indexOf('porv_indicator_stuck_closed') >= 0 && inj(s7).indexOf('porv_indicator_stuck_closed') >= 0,
   'active [' + failIds(s7).join(',') + '], injected [' + inj(s7).join(',') + ']');

/* (d) REWIND. The whole reason the fired-set rides in the checkpoint: the plant comes back to the
 * start of the step, so the step has to be able to break it again. A fired-set kept outside the
 * checkpoint would leave the player looking at a walkthrough that says the PORV stuck open beside
 * a PORV that is shut. `steps: 2, exact` is what the board's Rewind button sends. */
var rw7 = svc7.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true });
var cr7 = ckl(rw7);
ck('(d) Rewind lands back at the start of step 0',
   rw7.type === 'state' && cr7 && cr7.step_index === 0, 'idx ' + (cr7 && cr7.step_index));
ck('(d) ...the plant comes back WITHOUT the injected failure, and the fired-set with it',
   failIds(rw7).indexOf('stuck_porv_open') === -1 && (cr7.injected || []).length === 0,
   'active [' + failIds(rw7).join(',') + '], injected [' + (cr7.injected || []).join(',') + ']');
armInjectCounter();     // the rewind rebuilt the plant — see the note on the counter
var beforeRe = injCount;
s7 = run(svc7, 3);
ck('(d) ...and re-entering the step fires it again',
   failIds(s7).indexOf('stuck_porv_open') >= 0 && injCount === beforeRe + 1,
   'active [' + failIds(s7).join(',') + '], ' + (injCount - beforeRe) + ' new inject_failure');

// (e) `clear` takes it back off. Walk to step 2 — the rewind put us back at step 0.
svc7.handleCommand({ action: 'checklist_check', index: 0 });
run(svc7, 2);
svc7.handleCommand({ action: 'checklist_check', index: 1 });
s7 = run(svc7, 4);
ck('(e) a step\'s `clear` removes the failures it names',
   failIds(s7).indexOf('stuck_porv_open') === -1 && failIds(s7).indexOf('porv_indicator_stuck_closed') === -1,
   'active [' + failIds(s7).join(',') + ']');
ck('(e) ...and a cleared id is NOT reported as injected by this step',
   inj(s7).length === 0, 'injected [' + inj(s7).join(',') + ']');

// (f) the narrative block reaches the snapshot.
svc7.handleCommand({ action: 'checklist_check', index: 2 });
s7 = run(svc7, 2);
var c7 = ckl(s7);
ck('(f) a `story` step ships clock/saw/knew/did in the checklist snapshot',
   !!(c7 && c7.story) && c7.story.clock === '04:00:37' &&
   /alarm/i.test(c7.story.saw || '') && !!c7.story.knew && !!c7.story.did,
   c7 && c7.story ? JSON.stringify(c7.story).slice(0, 80) : String(c7 && c7.story));
ck('(f) ...and `crew: true`, the tag that says the step is history rather than advice',
   c7 && c7.crew === true, c7 && String(c7.crew));
/* THE NARRATIVE FIELDS BELONG TO THE INCIDENT CATEGORY AND TO NOTHING ELSE (#670 Phase 2).
 *
 * At Phase 1 this asserted that NO shipped leg authored `inject`/`clear`/`story`/`crew` — the
 * runtime landed with no content, and the check made "nothing changes for the existing
 * walkthroughs" measurable instead of inherited. Phase 2 authored the first one, so the claim
 * moves rather than being deleted: the six operating-cycle legs still carry none of it, and
 * every step that fires a failure or draws a narrative block is in a leg whose category is
 * `incident`. That keeps the original guarantee — a cycle leg cannot quietly grow a behind-the-
 * scenes failure — and adds the one Phase 2 owes, which is that the new fields did not leak.
 *
 * `crew` is checked harder than the rest: it is only ever correct on a step that ASKS the player
 * to do something (guide §7 — a tag on a verification would teach the opposite of what the step
 * wants), so it must sit beside a `cmd` or a cmd-kind `accs` entry. Read off the built pool,
 * both plants. */
(function () {
  var leaked = [], crewNoAction = [], incidentSteps = 0, incidentLegs = 0;
  ['pwr2'].forEach(function (k) {
    (RD.MANUAL_PROCEDURES[k] || []).forEach(function (p) {
      if (/^zz_|^__/.test(p.id)) return;
      var isIncident = p.category === 'incident';
      if (isIncident) incidentLegs++;
      (p.steps || []).forEach(function (st, i) {
        var uses = !!(st.inject || st.clear || st.story || st.crew || st.pause);
        if (!uses) return;
        if (!isIncident) { leaked.push(k + ':' + p.id + ' step ' + (i + 1)); return; }
        incidentSteps++;
        if (st.crew && !st.cmd && !(st.accs || []).some(function (e) { return e && e.cmd; })) {
          crewNoAction.push(k + ':' + p.id + ' step ' + (i + 1));
        }
      });
    });
  });
  ck('inject/clear/story/crew/pause appear ONLY in an `incident` leg — the six cycle legs are untouched',
     leaked.length === 0,
     leaked.length ? 'LEAKED into: ' + leaked.join(', ')
                   : incidentLegs + ' incident leg(s), ' + incidentSteps + ' steps carrying the fields');
  ck('...and every `crew` tag sits on a step that asks the player to act (guide §7)',
     crewNoAction.length === 0,
     crewNoAction.length ? 'tagged with no action: ' + crewNoAction.join(', ') : 'all crew steps carry a command');
})();
svc7.handleCommand({ action: 'stop_checklist' });

head('11. The walkthrough pause (#694) — the SERVICE stops itself, not just the UI');
/* *(OWNER, 2026-09-09: "have a step that explains what will happen. Then when the user presses
 * continue they can see it happening ... sim pauses.")*
 *
 * WHY THIS RUNS HERE AND NOT ONLY IN A BROWSER. The issue's own investigation flagged the risk:
 * `SimulationService.advanceCycles` forces `running = true` around every tick, so a harness
 * that drives the service through it can never see a service-level pause — the request is
 * visible, the clock stopping is not. This file does not use `advanceCycles`: `mkService()`
 * sets `svc.running = true` ONCE and `run()` calls `tick()` directly in a loop (line 30), so if
 * `_serviceInstructorRequests` (simulation_service.js) actually flips `running` to false, the
 * VERY NEXT `tick()` call trips its own `if (!this.running...) return null;` guard — no UI, no
 * `app.js`, no `render()` compensating anything. That is a genuine, non-redundant proof of the
 * SERVICE half; `verify_e2e_ui.js`'s `testWalkthroughEventPause` is what proves the half this
 * file cannot see at all — that the BROWSER's own setTimeout loop stops rescheduling and the
 * board actually paints frozen. Neither alone is the whole claim (CLAUDE.md's own trap list on
 * a check that samples only where it is already right). */
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_pause_probe', category: 'incident', title: 'walkthrough pause mechanism probe',
  from: 'hot_full_power', prereq: ['test'],
  steps: [
    { text: 'step 0 — an event the player does not control, about to happen',
      inject: [{ failure: 'porv_indicator_stuck_closed' }], pause: true,
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 1 — the plant after the event', acc: { p: 'power_pct', op: '>', v: 9e9 } },
  ],
});
var svc11 = mkService();
run(svc11, 3);
ck('control: the plant ticks normally before the checklist starts',
   svc11.running && svc11.simTime > 0, 'running ' + svc11.running + ', sim_time ' + svc11.simTime.toFixed(2));

var s11 = svc11.handleCommand({ action: 'start_checklist', procedure_id: 'zz_pause_probe' });
ck('nothing fires (or pauses) on the step\'s own ENTRY tick — same ordering as section 10',
   failIds(s11).indexOf('porv_indicator_stuck_closed') === -1 && svc11.running,
   'active [' + failIds(s11).join(',') + '], running ' + svc11.running);
s11 = run(svc11, 1);   // the tick AFTER entry — where `_checklistFire` (and now the pause) lands

/* TWO DIFFERENT CLAIMS, read off TWO DIFFERENT snapshots on purpose. `assembleSnapshot()`
 * fresh(below) reads the control layer LIVE, unaffected by instructor timing — it proves the
 * command genuinely landed, full stop. `s11` is what THIS tick actually BROADCAST, and
 * `assembleSnapshot()` at the top of `_assembleWithInstructor` runs BEFORE `step()` — so
 * without the pause's forced reassembly (`_serviceInstructorRequests` returning true), a fired
 * event lags the broadcast that caused it by one tick (measured while proving this red: with
 * the pause branch neutered, the fresh read still saw the failure but `s11` did not). Testing
 * both is testing the "same broadcast" guarantee itself, not just the fire. */
ck('the step\'s `inject` genuinely lands on the plant (a live, non-lagged read)',
   failIds(svc11.assembleSnapshot()).indexOf('porv_indicator_stuck_closed') >= 0,
   'active_failures [' + failIds(svc11.assembleSnapshot()).join(',') + ']');
ck('...and THIS BROADCAST already shows it — the pause forces the reassembly that makes that true',
   failIds(s11).indexOf('porv_indicator_stuck_closed') >= 0,
   'active_failures [' + failIds(s11).join(',') + ']');
ck('THE SERVICE STOPPED ITSELF: svc.running is false with no UI, no render(), no app.js loaded',
   svc11.running === false, 'svc11.running = ' + svc11.running);
ck('...and the checklist snapshot agrees (`checklist.paused`), same broadcast as the injected event',
   !!(ckl(s11) && ckl(s11).paused), 'checklist.paused = ' + (ckl(s11) && ckl(s11).paused));
ck('...and the step is `awaiting_ack` — the pause IS this step\'s completion, not a dwell',
   !!(ckl(s11) && ckl(s11).awaiting_ack), 'awaiting_ack = ' + (ckl(s11) && ckl(s11).awaiting_ack));

var simTimeAtPause = svc11.simTime;
var directTick = svc11.tick();   // NOT run()'s noop fallback — the raw call, proving the guard
ck('`tick()` itself refuses while paused — returns null, not a frozen-but-ticking snapshot',
   directTick === null, 'svc.tick() returned ' + (directTick === null ? 'null' : typeof directTick));
run(svc11, 20);
ck('20 more attempted broadcasts move sim_time by exactly zero',
   svc11.simTime === simTimeAtPause, simTimeAtPause.toFixed(3) + ' -> ' + svc11.simTime.toFixed(3));

/* CONTINUE DOES NOT ITSELF RESUME THE CLOCK — THAT IS THE UI'S JOB, ON PURPOSE. `checklistCheck`
 * (instructor_layer.js) advances the instructor directly; it never touches `running`, and
 * neither does `_serviceInstructorRequests`. `ui/app.js`'s Continue handler calls
 * `releaseHold('walkthrough')` (-> `service.start()`) ALONGSIDE the command — a UI concern, the
 * same way the play button and every other named pause reason already work (`pauseWhy`). A
 * bare `checklist_check` here, with no UI in the picture, is the architectural fact: it moves
 * the walkthrough, and leaves the plant exactly as stopped as it found it. */
var s11b = svc11.handleCommand({ action: 'checklist_check', index: svc11.instructor.checklist.idx });
ck('a bare `checklist_check` (no UI) advances the step off the paused one',
   ckl(s11b).step_index === 1, 'step_index ' + ckl(s11b).step_index);
ck('...but does NOT resume the clock by itself — resuming is `ui/app.js`\'s releaseHold(\'walkthrough\')',
   svc11.running === false, 'svc11.running = ' + svc11.running);
svc11.start();
ck('...and an explicit start() (what releaseHold calls) resumes it normally',
   svc11.running === true, 'svc11.running = ' + svc11.running);
svc11.handleCommand({ action: 'stop_checklist' });

// ------------------------- 12. the two step clocks: `inject_delay_s` and `act_pause_s` (2026-11-13)
head('12. Step clocks — a delayed injection, and a hold for a press the player has not made');
/* *(OWNER playtest of pwr_tmi2_meltdown, 2026-11-13, item 5: "start with the sim running so when the
 * player hits continue on the fist step, a few seconds later the issues start."; item 10: "if they
 * are taking too long and it will negativly impact the walkthrough, pause the sim just before it
 * becomes an issue and wait for the player to perform the action.")*
 *
 * Same synthetic-procedure shape as sections 10 and 11, and the same reason this is a SERVICE
 * proof: `run()` calls tick() directly, so a stopped service shows as sim_time not moving.
 * INJECTIONS (2026-11-13, each applied to instructor_layer.js, this file run, then reverted; reds listed):
 *   - the `!(c.injectIn > 1e-9)` gate removed from `_stepChecklist`          -> 12a (both), 12b', 12c, 12d
 *   - `enter_t` written as null in getState                                  -> 12c
 *   - `c.enterT = null` dropped from `_checklistCheckOff`                    -> 12b'
 *   - the `simTime - c.actAsk.t0 >= ask.n` hold made `if (false)`            -> 12e (both), 12f, 12g
 *   - the release in `handleCommand` removed                                 -> 12f, 12g
 *   - `_actAsk`'s `if (st.accs_ordered) return null;` dropped                -> 12g' (then the section stops on the early hold) */
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_clock_probe', category: 'incident', title: 'step clock mechanism probe',
  from: 'hot_full_power', prereq: ['test'],
  steps: [
    { text: 'step 0 — the event arrives five plant-seconds after entry',
      inject: [{ failure: 'porv_indicator_stuck_closed' }], inject_delay_s: 5,
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 1 — a second delayed event, to prove the delay is per step',
      clear: ['porv_indicator_stuck_closed'], inject_delay_s: 3,
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 2 — a press the clock will wait for', cmd: { action: 'set_hpi', active: true }, act_pause_s: 3,
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
    { text: 'step 3 — an ordered step: the press is not asked for until the reading before it is met',
      cmd: { action: 'set_afw_block', open: true }, accs_ordered: true,
      accs: [{ p: 'eccs_pumps_running', op: '<', v: 0.5, label: 'injection is off' },
             { cmd: { action: 'set_afw_block', open: true }, act_pause_s: 2, label: 'the press' },
             { p: 'power_pct', op: '>', v: 9e9, label: 'never' }] },
    { text: 'step 4 — two events from one step, four plant-seconds apart, and the pause waits for the second',
      inject: [{ failure: 'porv_indicator_stuck_closed' }, { failure: 'stuck_porv_open', severity: 1.0, delay_s: 4 }],
      inject_delay_s: 1, pause: true,
      acc: { p: 'power_pct', op: '>', v: 9e9 } },
  ],
});
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_hold_probe', category: 'incident', title: 'a step that never ticks', from: 'hot_full_power', prereq: ['test'],
  steps: [{ text: 'never', acc: { p: 'power_pct', op: '>', v: 9e9 } }],
});
RD.MANUAL_PROCEDURES.pwr2.push({
  id: 'zz_debounce_probe', category: 'incident', title: 'acceptance debounce probe', from: 'hot_full_power', prereq: ['test'],
  steps: [{ text: 'met', acc: { p: 'power_pct', op: '>', v: 1 } }, { text: 'never', acc: { p: 'power_pct', op: '>', v: 9e9 } }],
});
(function () {
  var svc = mkService();
  run(svc, 3);
  var s = svc.handleCommand({ action: 'start_checklist', procedure_id: 'zz_clock_probe' });
  var t0 = svc.simTime, F = 'porv_indicator_stuck_closed';
  s = run(svc, 30);
  var el30 = svc.simTime - t0;
  ck('12a. `inject_delay_s: 5` — nothing has fired ' + el30.toFixed(1) + ' plant-s into the step',
     el30 > 1 && el30 < 5 && failIds(s).indexOf(F) === -1 && ckl(s).inject_in_s > 0 && ckl(s).inject_in_s < 5,
     'active [' + failIds(s).join(',') + '], inject_in_s ' + ckl(s).inject_in_s.toFixed(2));
  /* (c) a save taken mid-delay resumes the delay where it was, on a fresh service */
  var saved = JSON.parse(JSON.stringify(svc.saveState()));
  var firedAt = null;
  for (var i = 0; i < 60 && firedAt == null; i++) { s = run(svc, 1); if (failIds(svc.assembleSnapshot()).indexOf(F) >= 0) firedAt = svc.simTime - t0; }
  ck('12a. ...and it fires between 5.0 and 5.3 plant-s after entry',
     firedAt != null && firedAt >= 5 - 1e-6 && firedAt <= 5.3, 'fired at ' + (firedAt == null ? 'never' : firedAt.toFixed(2) + ' s'));
  (function () {
    var svc2 = mkService();
    run(svc2, 3);
    svc2.loadState(saved);
    var tl = svc2.simTime, at = null;
    for (var j = 0; j < 60 && at == null; j++) { run(svc2, 1); if (failIds(svc2.assembleSnapshot()).indexOf(F) >= 0) at = svc2.simTime - tl; }
    ck('12c. a save taken ' + el30.toFixed(1) + ' s into the delay owes only the rest of it after a load',
       at != null && Math.abs((at + el30) - 5) <= 0.35, 'fired ' + (at == null ? 'never' : at.toFixed(2)) + ' s after the load; ' + el30.toFixed(1) + ' s were already spent');
  })();
  /* (b) the delay is per step: step 1's own 3 s, not what is left of step 0's */
  svc.handleCommand({ action: 'checklist_check', index: 0 });
  var t1 = svc.simTime;
  s = run(svc, 20);
  var still = failIds(svc.assembleSnapshot()).indexOf(F) >= 0, clearedAt = null;
  for (var k = 0; k < 40 && clearedAt == null; k++) { run(svc, 1); if (failIds(svc.assembleSnapshot()).indexOf(F) === -1) clearedAt = svc.simTime - t1; }
  ck('12b\'. the next step\'s `clear` waits its OWN 3 s (still active at 2 s, gone by 3.3 s)',
     still && clearedAt != null && clearedAt >= 3 - 1e-6 && clearedAt <= 3.3, 'active at 2 s: ' + still + '; cleared at ' + (clearedAt == null ? 'never' : clearedAt.toFixed(2) + ' s'));
  /* (d) Rewind onto step 0 re-arms the whole delay */
  var rw = svc.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true });
  var tr = svc.simTime;
  s = run(svc, 30);
  var quiet = failIds(svc.assembleSnapshot()).indexOf(F) === -1 && ckl(s).step_index === 0, again = null;
  for (var m = 0; m < 60 && again == null; m++) { run(svc, 1); if (failIds(svc.assembleSnapshot()).indexOf(F) >= 0) again = svc.simTime - tr; }
  ck('12d. Rewind into the delayed step re-arms it: quiet for 3 s, then it fires 5.0 to 5.3 s after the rewind',
     rw.type === 'state' && quiet && again != null && again >= 5 - 1e-6 && again <= 5.3,
     'idx ' + ckl(s).step_index + ', quiet at 3 s: ' + quiet + ', fired at ' + (again == null ? 'never' : again.toFixed(2) + ' s'));

  /* ---- act_pause_s ---- */
  /* the LAST BROADCAST THE SERVICE MADE: once it stops itself tick() returns null, and run()'s noop fallback is not a snapshot */
  function runLast(n) { var last = null; for (var q = 0; q < n; q++) { var x = svc.tick(); if (x) last = x; } return last; }
  svc.handleCommand({ action: 'checklist_check', index: 0 });
  run(svc, 2);
  svc.handleCommand({ action: 'checklist_check', index: 1 });
  var t2 = svc.simTime;
  s = run(svc, 20);
  var early = svc.running && !ckl(s).paused && !ckl(s).act_hold;
  s = runLast(30);
  var heldAt = svc.simTime - t2;
  ck('12e. `act_pause_s: 3` — the clock runs 2 s into the ask, then the service stops itself at 3.0 to 3.3 s',
     early && svc.running === false && ckl(s).paused && ckl(s).act_hold && ckl(s).act_hold_row === -1 && heldAt >= 3 - 1e-6 && heldAt <= 3.3,
     'running at 2 s: ' + early + '; now running ' + svc.running + ', act_hold ' + ckl(s).act_hold + ', held at ' + heldAt.toFixed(2) + ' s');
  var frozen = svc.simTime;
  run(svc, 20);
  /* a plant command returns nothing; ui/app.js cmd() draws `assembleSnapshot()` after one made on a stopped service, so that is what is read here */
  svc.handleCommand({ action: 'set_afw_block', open: true });               // not this step's press
  var wrong = svc.assembleSnapshot();
  ck('12e. ...20 further broadcasts move sim_time by zero, and a press of something ELSE does not release it',
     svc.simTime === frozen && ckl(wrong).act_hold && ckl(wrong).paused, 'sim_time ' + frozen.toFixed(2) + ' -> ' + svc.simTime.toFixed(2) + ', act_hold ' + ckl(wrong).act_hold);
  svc.handleCommand({ action: 'set_hpi', active: true });                   // the press, made with the clock held
  var pressed = svc.assembleSnapshot();
  ck('12f. the step\'s press is DELIVERED AND GRADED with the clock held, and its own broadcast lets go of the hold',
     ckl(pressed).cmd_seen === true && ckl(pressed).act_hold === false && ckl(pressed).paused === false &&
     pressed.control_state && svc.running === false,
     'cmd_seen ' + ckl(pressed).cmd_seen + ', act_hold ' + ckl(pressed).act_hold + ', paused ' + ckl(pressed).paused +
     ' (the service stays stopped until the UI\'s releaseHold calls start(), as for every walkthrough hold)');
  svc.start(); svc.running = true;
  s = run(svc, 40);
  ck('12f. ...and it is not taken again once the press has landed (4 s on, still running)',
     svc.running && !ckl(s).act_hold && svc.simTime > frozen + 3, 'running ' + svc.running + ', +' + (svc.simTime - frozen).toFixed(1) + ' s');

  /* ordered rows: the press is not the ask until the reading before it is met (injection is ON from step 2) */
  svc.handleCommand({ action: 'checklist_check', index: 2 });
  s = runLast(50) || s;
  ck('12g\'. an `accs_ordered` press row behind an unmet row is NOT yet asked for: 5 s in, no hold',
     svc.running && !ckl(s).act_hold && ckl(s).step_index === 3 && !ckl(s).accs[0].met, 'running ' + svc.running + ', act_hold ' + ckl(s).act_hold + ', row 0 met ' + ckl(s).accs[0].met);
  svc.handleCommand({ action: 'set_hpi', active: false });                  // row 0's reading comes true; row 1 becomes the ask
  var t3 = null;
  for (var w = 0; w < 50 && t3 == null; w++) { s = run(svc, 1); if (ckl(s).accs[0].met) t3 = svc.simTime; }
  s = run(svc, 15);
  var early3 = svc.running && !ckl(s).act_hold;
  s = runLast(20) || s;
  var held3 = svc.simTime - t3;
  ck('12g. ...its clock starts when the row before it is met: running at 1.5 s, held at 2.0 to 2.3 s, on row 1',
     t3 != null && early3 && svc.running === false && ckl(s).act_hold && ckl(s).act_hold_row === 1 && held3 >= 2 - 1e-6 && held3 <= 2.3,
     'running at 1.5 s: ' + early3 + '; held at ' + held3.toFixed(2) + ' s on row ' + ckl(s).act_hold_row);
  svc.handleCommand({ action: 'set_afw_block', open: false }); svc.handleCommand({ action: 'set_afw_block', open: true });
  var p3 = svc.assembleSnapshot();
  ck('12g. ...and that row\'s press releases it',
     ckl(p3).act_hold === false && ckl(p3).paused === false && ckl(p3).accs && ckl(p3).accs[1] && ckl(p3).accs[1].met === true,
     'act_hold ' + ckl(p3).act_hold + ', row 1 met ' + (ckl(p3).accs && ckl(p3).accs[1] && ckl(p3).accs[1].met));
  /* ---- a per-entry `delay_s` (OWNER, 2026-11-13: "delay them so that they happen a few seconds after each
   * other instead of all at once"). INJECTIONS (2026-11-13, reds listed): the `delay_s` test in `_checklistFire`
   * removed -> 12h, 12h', 12i; `&& !_owed` dropped from the pause -> 12h, 12h'; `enter_t` saved as null -> 12c, 12i. */
  svc.start(); svc.running = true;
  svc.handleCommand({ action: 'clear_failure', failure_id: 'porv_indicator_stuck_closed' });
  svc.handleCommand({ action: 'checklist_check', index: 3 });
  var t4 = svc.simTime, A = 'porv_indicator_stuck_closed', Bf = 'stuck_porv_open';
  runLast(30);
  var f3 = failIds(svc.assembleSnapshot()), el4 = svc.simTime - t4;
  ck('12h. entry `delay_s: 4` — 3 s in, the first entry has fired, the second has not, and `pause` has not stopped the clock',
     el4 > 2.5 && el4 < 3.5 && f3.indexOf(A) >= 0 && f3.indexOf(Bf) === -1 && svc.running === true,
     el4.toFixed(1) + ' s in: active [' + f3.join(',') + '], running ' + svc.running);
  var saved4 = JSON.parse(JSON.stringify(svc.saveState()));
  var at4 = null;
  for (var z = 0; z < 60 && at4 == null; z++) { svc.tick(); if (failIds(svc.assembleSnapshot()).indexOf(Bf) >= 0) at4 = svc.simTime - t4; }
  ck('12h\'. ...the second fires 5.0 to 5.3 s after entry (1 s `inject_delay_s` + its own 4 s), and THAT is the tick the pause takes',
     at4 != null && at4 >= 5 - 1e-6 && at4 <= 5.3 && svc.running === false,
     'second fired at ' + (at4 == null ? 'never' : at4.toFixed(2) + ' s') + ', running ' + svc.running);
  (function () {
    var svc2 = mkService();
    run(svc2, 3);
    svc2.loadState(saved4);
    var b2 = svc2.instructor.below, real2 = b2.handleCommand.bind(b2), sent = [];
    b2.handleCommand = function (cmd) { if (cmd && cmd.action === 'inject_failure') sent.push(cmd.failure_id); return real2(cmd); };
    var tl = svc2.simTime, at = null;
    for (var y = 0; y < 60 && at == null; y++) { svc2.tick(); if (failIds(svc2.assembleSnapshot()).indexOf(Bf) >= 0) at = svc2.simTime - tl; }
    ck('12i. a save taken between the two: the load does NOT re-fire the first entry, and the second still fires, the rest of its delay later',
       sent.length === 1 && sent[0] === Bf && at != null && Math.abs((at + el4) - 5) <= 0.35,
       'inject_failure sent after the load [' + sent.join(',') + ']; second ' + (at == null ? 'never' : at.toFixed(2) + ' s after the load, ' + el4.toFixed(1) + ' s already spent'));
    b2.handleCommand = real2;
  })();
  svc.handleCommand({ action: 'stop_checklist' });

  /* ---- THE TWO CLOCKS ARE PLANT TIME AT EVERY SPEED (#912). One broadcast is 6 plant-s at 60x and
   * 360 at 3600x on WARP; before, a 5 s delay fired at 6 and 360 s and a 3 s ask held at 6 and 360.
   * 1x to 10x are asserted by value too: their broadcasts must not move. */
  function clocksAt(speed) {
    var q = mkService(), fired = null, guard = 0;
    q.configurePacing({ warp: true });
    q.handleCommand({ action: 'set_attention_stops', value: false });
    run(q, 3);
    q.handleCommand({ action: 'set_speed', value: speed });
    q.handleCommand({ action: 'start_checklist', procedure_id: 'zz_clock_probe' });
    var a0 = q.simTime, b3 = q.instructor.below, real3 = b3.handleCommand.bind(b3);
    b3.handleCommand = function (cmd) { if (cmd && cmd.action === 'inject_failure' && fired === null) fired = q.simTime - a0; return real3(cmd); };
    while (fired === null && guard++ < 200) q.tick();
    b3.handleCommand = real3;
    q.handleCommand({ action: 'checklist_check', index: 0 });
    q.handleCommand({ action: 'checklist_check', index: 1 });
    q.handleCommand({ action: 'set_speed', value: speed });
    var a1 = q.simTime; guard = 0;
    while (q.running && guard++ < 200) q.tick();
    return { fired: fired, held: q.simTime - a1, stopped: !q.running };
  }
  [1, 5, 10, 60, 600, 3600].forEach(function (sp) {
    var r = clocksAt(sp);
    ck('12j. at ' + sp + 'x the 5 s delay fires at 5 s and the 3 s ask stops the clock at 3 s (#912)',
       r.fired !== null && Math.abs(r.fired - 5) <= 0.51 && r.stopped && Math.abs(r.held - 3) <= 0.51,
       'fired ' + (r.fired === null ? 'never' : r.fired.toFixed(2)) + ' s, held at ' + r.held.toFixed(2) + ' s, stopped ' + r.stopped);
  });

  /* ---- AND SO IS THE ACCEPTANCE DEBOUNCE (#912 review). Five broadcasts are 5 plant-s at 10x and
   * 1800 at 3600x: a row met at 3600x lit Continue 28 plant-minutes late. The row is met from entry. */
  [60, 600, 3600].forEach(function (sp) {
    var q = mkService(), t0, guard = 0, lit = null;
    q.configurePacing({ warp: true });
    q.handleCommand({ action: 'set_attention_stops', value: false });
    run(q, 3);
    q.handleCommand({ action: 'start_checklist', procedure_id: 'zz_debounce_probe' });
    q.handleCommand({ action: 'set_speed', value: sp });
    t0 = q.simTime;
    while (lit === null && guard++ < 50) { var sn = q.tick(), k = ckl(sn); if (!k || k.awaiting_ack || k.step_index > 0 || k.complete) lit = q.simTime - t0; }
    ck('12k. at ' + sp + 'x a row met from entry lights Continue inside 6 plant-s (#912)', lit !== null && lit > 3 && lit <= 6,
       'lit at ' + (lit === null ? 'never' : lit.toFixed(2)) + ' s, 10x takes 5');
  });

  /* ---- NO INSTANT IS GRADED TWICE (#912 review). The browser's wall budget can end a broadcast on
   * the very step the loop just graded; the broadcast then graded it again, so the five-count
   * debounce counted one reading twice. The clock is faked: 1 ms a read, so every broadcast is cut
   * on budget, and the budget is swept so some cuts land on a grading. */
  (function () {
    var all = 0, dup = 0, cut = 0;
    for (var budget = 1; budget <= 12; budget++) {
      var q = mkService(), ms = 0, at = [];
      q._perfNow = function () { return ms++; };
      q.configurePacing({ stepBudgetMs: budget });
      q.handleCommand({ action: 'set_attention_stops', value: false });
      run(q, 3);
      q.handleCommand({ action: 'start_checklist', procedure_id: 'zz_hold_probe' });
      q.handleCommand({ action: 'set_speed', value: 60 });
      var real = q.instructor._stepChecklist;
      q.instructor._stepChecklist = function (s) { at.push(s.metadata.sim_time); return real.call(this, s); };
      q._budgetArmed = true;
      for (var n = 0; n < 10; n++) { q.tick(); if (q._perfSteps < q._perfStepsRequested) cut++; }
      all += at.length;
      dup += at.filter(function (x, i) { return i && Math.abs(x - at[i - 1]) < 1e-6; }).length;
    }
    ck('12l. a broadcast the wall budget cuts on a grading is graded once, not twice (#912)',
       dup === 0 && cut > 0 && all > 60, dup + ' of ' + all + ' gradings at an instant already graded; ' + cut + ' broadcasts cut short');
  })();
})();

/* A STEP'S `pair: [a, b]` IS ON THE CHART IT DRAWS (lower power 2 review, 2026-10-15). The trend a step draws is the
 * LAST `trend` at or before it (ui/app.js applyCklChart); drawChart spares the active pair from numeric-row demotion and
 * stacks it on top (browser-gated in verify_quickwins_ui QW16, at 1600x1000 where two lanes fit), but it can only
 * do that for a series the trend pinned. A pair series missing from the trend draws no trace at all. Anti-vacuity: the
 * shipped pool carries at least three array pairs. INJECTION (2026-10-15): 'tavg' dropped from lower power 2's trend
 * -> red. */
head('pair series are on the walkthrough chart they draw');
(function () {
  var seen = 0, bad = [];
  Object.keys(RD.MANUAL_PROCEDURES).forEach(function (k) {
    (RD.MANUAL_PROCEDURES[k] || []).forEach(function (p) {
      var tr = null;
      (p.steps || []).forEach(function (st, i) {
        if (st.trend) tr = st.trend;
        if (!Array.isArray(st.pair)) return;
        seen++;
        if (!(tr && tr.indexOf(st.pair[0]) >= 0 && tr.indexOf(st.pair[1]) >= 0))
          bad.push(p.id + ' step ' + (i + 1) + ' pair ' + st.pair.join('/') + ' vs trend ' + (tr ? tr.join(',') : 'none'));
      });
    });
  });
  ck('every `pair: [a, b]` step has a and b in the trend it draws', seen >= 3 && bad.length === 0,
     seen + ' pair step(s); ' + (bad.length ? 'NOT ON THE CHART: ' + bad.join('; ') : 'all on the chart'));
})();

/* #962 critic round 1: A ROW THAT SAYS "leave the rods" DOES NOT PULSE WITHDRAW (CHECKLIST_WRITING_GUIDE T5: `hl` lists only
 * what the player presses). Raise 4a's fix reads "Below the band, leave the rods while BORON CHEM falls"; its old hl
 * ['Withdraw', 'Insert'] kept WITHDRAW pulsing beside it (ui/app.js cklSubstepHl), inviting the pull on a dilution that was
 * already warming the chain (4d relieved 6/10, HEATUP RATE HI 6/10). Scope: rows whose ask says "leave the rods" and never
 * asks for WITHDRAW. INJECT=ckl_leave_rods_withdraw puts Withdraw on every row (-> red). */
(function () {
  if (process.env.INJECT === 'ckl_leave_rods_withdraw') RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) {
    p.steps.forEach(function (st) { (st.accs || []).forEach(function (e) { e.hl = ['Withdraw'].concat(e.hl || []); }); }); });
  var seen = 0, bad = [];
  Object.keys(RD.MANUAL_PROCEDURES).forEach(function (k) {
    (RD.MANUAL_PROCEDURES[k] || []).forEach(function (p) {
      (p.steps || []).forEach(function (st, i) {
        (st.accs || []).forEach(function (e, q) {
          var eAsk = require('./ckl_short_view.js').ask({ accs: st.accs, do: (st.do || []).filter(function (d) { return !d.sd; }) }, e);   /* the shutdown rods' own lines stand on every row */
          if (!e || !/leave the rods/i.test(eAsk) || /WITHDRAW/.test(eAsk)) return;
          seen++;
          if ((e.hl || []).indexOf('Withdraw') >= 0) bad.push(p.id + ' ' + (i + 1) + String.fromCharCode(97 + q));
        });
      });
    });
  });
  ck('a row that says "leave the rods" (and never asks for WITHDRAW) does not pulse Withdraw', seen >= 1 && bad.length === 0,
     seen + ' row(s); ' + (bad.length ? 'PULSES WITHDRAW: ' + bad.join(', ') : 'none pulse it'));
})();

/* ---------------------------------------------------------------- #878 critic round 1
 * A ROW'S `speed_text` IS PRINTED AS WRITTEN: `true` means "print the rung" on a STEP only; on a row it drew
 * "Suggested time warp: true". A row that wants the rung leaves the field out. INJECT=row_speed_true plants one. */
(function () {
  var bad = [], seen = 0;
  if (process.env.INJECT === 'row_speed_true') RD.MANUAL_PROCEDURES.pwr2.push({ id: 'zz_speed', steps: [{ text: 'x', accs: [{ wait_speed: 5, speed_text: true }] }] });
  RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { (p.steps || []).forEach(function (st, i) { (st.accs || []).forEach(function (e, j) {
    if (e.wait_speed != null) seen++;
    if (e.speed_text !== undefined && (typeof e.speed_text !== 'string' || !e.speed_text)) bad.push(p.id + ' ' + (i + 1) + ' row ' + (j + 1) + ': ' + e.speed_text);
  }); }); });
  if (process.env.INJECT === 'row_speed_true') RD.MANUAL_PROCEDURES.pwr2.pop();
  ck('a row speed_text is words, never a flag printed raw', seen > 20 && !bad.length, seen + ' rows with a speed; ' + (bad.length ? bad.join(', ') : 'all words or absent'));
})();

/* ---------------------------------------------------------------- #965
 * A PRESS IS EVIDENCE ONLY FOR THE SETTING IT CHOSE, and A ROW THE PLANT CAN NO LONGER MEET SAYS SO (player report
 * mxtp0xvr, 2026-12-19: heatup 8d "AUTO lit under HEATER" ticked on an OFF press, the heaters stayed off, the loop
 * boiled, and 10a could never be met with nothing said). Injections: INJECT=ckl_sense_unclassified adds a pool cmd
 * action nobody classified (-> the classification check reds); the sense, 8d and strand checks were proven by running
 * this file against develop's instructor_layer.js (see TUNING_LOG 2026-12-19-develop-h). */
head('#965 — a press is evidence only for the sense it chose; the strand notice');
(function () {
  var IL = RD.InstructorLayer, bare = Object.create(IL.prototype);
  /* (1) every cmd action the PWR pool uses has been DECIDED: sensed, on/off, keyed, or declared sense-free */
  if (process.env.INJECT === 'ckl_sense_unclassified') RD.MANUAL_PROCEDURES.pwr2.push({ id: 'zz_unclassified', steps: [{ text: 'x', cmd: { action: 'zz_new_switch', on: true } }] });
  var acts = {}, unk = [];
  RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { (p.steps || []).forEach(function (st) {
    [st.cmd].concat((st.accs || []).map(function (e) { return e && e.cmd; })).forEach(function (c) {
      if (!c) return; var a = typeof c === 'string' ? c : c.action; acts[a] = 1; });
  }); });
  Object.keys(acts).forEach(function (a) { if (!(IL.cmdSenseClass && IL.cmdSenseClass(a))) unk.push(a); });
  ck('every cmd action in the PWR pool is classified for its sense (sense / on-off / keyed / none)', unk.length === 0 && Object.keys(acts).length > 20,
     Object.keys(acts).length + ' actions; ' + (unk.length ? 'UNCLASSIFIED: ' + unk.join(', ') : 'all classified'));
  if (process.env.INJECT === 'ckl_sense_unclassified') RD.MANUAL_PROCEDURES.pwr2.pop();
  /* (2) the sense discriminates and the magnitude does not, on every multi-setting action the pool's cmds use */
  var PAIRS = [
    ['heater AUTO step, OFF press', { action: 'set_heater', auto: true }, { action: 'set_heater', power_pct: 0 }, false],
    ['heater AUTO step, MANUAL press', { action: 'set_heater', auto: true }, { action: 'set_heater', power_pct: 50 }, false],
    ['heater OFF step, MANUAL 30 % press', { action: 'set_heater', power_pct: 0 }, { action: 'set_heater', power_pct: 30 }, false],
    ['heater OFF step, typed 0 % press (magnitude 0 is OFF)', { action: 'set_heater', power_pct: 0 }, { action: 'set_heater', pct: 0 }, true],
    ['spray AUTO step, SHUT press', { action: 'set_spray', auto: true }, { action: 'set_spray', pct: 0 }, false],
    ['spray SHUT step (open:false), board SHUT press (pct 0)', { action: 'set_spray', open: false }, { action: 'set_spray', pct: 0 }, true],
    ['spray SHUT step, MANUAL 40 % press', { action: 'set_spray', open: false }, { action: 'set_spray', pct: 40 }, false],
    ['ECCS AUTO step, START press', { action: 'set_hpi', auto: true }, { action: 'set_hpi', active: true }, false],
    ['ECCS STOP step, AUTO press', { action: 'set_hpi', active: false }, { action: 'set_hpi', auto: true }, false],
    ['ECCS START step, START press', { action: 'set_hpi', active: true }, { action: 'set_hpi', active: true }, true],
    ['AFW motor-pump START step, turbine-pump START press', { action: 'set_afw', active: true, pump: 'mdafw' }, { action: 'set_afw', active: true, pump: 'tdafw' }, false],
    ['AFW STOP step, AUTO press', { action: 'set_afw', active: false }, { action: 'set_afw', auto: true }, false],
    ['AFW AUTO step, STOP press', { action: 'set_afw', auto: true }, { action: 'set_afw', active: false }, false],
    ['AFW STOP step, STOP press', { action: 'set_afw', active: false }, { action: 'set_afw', active: false }, true],
    ['steam dump AUTO step, CLOSE press', { action: 'set_steam_dump', mode: 'auto' }, { action: 'set_steam_dump', mode: 'closed' }, false],
    ['steam dump CLOSE step, MANUAL press', { action: 'set_steam_dump', mode: 'closed' }, { action: 'set_steam_dump', mode: 'manual', pct: 0 }, false],
    ['letdown OPEN step, SHUT press', { action: 'set_letdown', open: true }, { action: 'set_letdown', open: false }, false],
    ['AFW block OPEN step, SHUT press', { action: 'set_afw_block', open: true }, { action: 'set_afw_block', open: false }, false],
    ['boron setpoint step, another channel', { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 855 }, { action: 'set_auto_setpoint', channel_id: 'afw_level', value: 855 }, false],
    ['boron setpoint step, another value (a magnitude)', { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 855 }, { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 850 }, true],
    ['load target step, another value (a magnitude)', { action: 'set_load_target', mwe: 30 }, { action: 'set_load_target', mwe: 50 }, true]];
  PAIRS.forEach(function (q) {
    var got = bare._cmdEvidence(q[1], q[2]);
    ck('sense: ' + q[0] + ' — ' + (q[3] ? 'IS' : 'is NOT') + ' evidence', got === q[3], JSON.stringify(q[1]) + ' vs ' + JSON.stringify(q[2]) + ' -> ' + got);
  });
  /* (3) LIVE, the reported row: heatup 8d on a hot plant (8c met on arrival). OFF leaves it unmet; AUTO ticks it. */
  var sv = new RD.SimulationService({ seed: 42, plant_id: 'pwr2', initial_state: 'hot_zero_power' }); sv.running = true;
  sv.tick(); sv.handleCommand({ action: 'start_checklist', procedure_id: 'pwr_heatup' });
  for (var k = 0; k < 7; k++) { sv.handleCommand({ action: 'checklist_check', index: k }); sv.tick(); }
  sv.handleCommand({ action: 'set_rhr_hx', pct: 0 }); sv.handleCommand({ action: 'set_heater', power_pct: 0 });
  var sn = run(sv, 20), c8 = ckl(sn);
  var pre = c8 && c8.step_index === 7 && c8.accs[0].met && c8.accs[1].met && c8.accs[2].met && !c8.accs[3].met;
  sv.handleCommand({ action: 'set_heater', power_pct: 0 }); sn = run(sv, 3); c8 = ckl(sn);
  var offMet = !!(c8 && c8.accs[3].met), lampOff = !(sn.control_state && sn.control_state.heater_auto);
  ck('heatup 8d: an OFF press with 8d live leaves "AUTO lit under Heaters" unmet', pre && !offMet && lampOff,
     'on arrival 8a-8c met: ' + pre + '; after OFF 8d met ' + offMet + ', AUTO lamp ' + (lampOff ? 'dark' : 'lit'));
  sv.handleCommand({ action: 'set_heater', auto: true }); sn = run(sv, 3); c8 = ckl(sn);
  ck('heatup 8d: the AUTO press ticks it', !!(c8 && c8.accs[3].met), '8d met ' + !!(c8 && c8.accs[3].met));
  /* (4) the authored strands: 10a and 8e's margin row name a boiling loop and a Rewind target before them */
  var hu = RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === 'pwr_heatup'; })[0];
  var st10 = hu.steps[9].accs[0].strand, st8 = hu.steps[7].accs[5] && hu.steps[7].accs[5].strand, all = [];
  RD.MANUAL_PROCEDURES.pwr2.forEach(function (p) { (p.steps || []).forEach(function (st, i) { (st.accs || []).forEach(function (e) {
    if (e && e.strand) all.push({ ok: e.strand.rewind_to >= 1 && e.strand.rewind_to <= i + 1 && /\{rewind\}/.test(e.strand.text || '') && /\{rewind\}/.test(e.strand.industry || ''), at: p.id + '#' + (i + 1) }); }); }); });
  ck('heatup 10a and 8e carry a boiling-loop strand (Subcooling under 1.5 °F) naming steps 8 and 7; every strand names a step at or before its own and a {rewind} slot',
     !!st10 && st10.p === 'subcooling_c' && st10.op === '<' && st10.v <= 0.84 && st10.rewind_to === 8 && !!st8 && st8.p === 'subcooling_c' && st8.rewind_to === 7 &&
     all.length >= 2 && all.every(function (x) { return x.ok; }), all.map(function (x) { return x.at + (x.ok ? '' : ' BAD'); }).join(', '));
  ck('heatup 8e: Primary pressure at 665 psi does not complete the step without Subcooling above 20 °F (a graded cont row)',
     !!hu.steps[7].accs[5] && hu.steps[7].accs[5].cont && hu.steps[7].accs[5].p === 'subcooling_c' && hu.steps[7].accs[5].op === '>' && Math.abs(hu.steps[7].accs[5].v - 11.11) < 0.01,
     JSON.stringify(hu.steps[7].accs[5] && { p: hu.steps[7].accs[5].p, op: hu.steps[7].accs[5].op, v: hu.steps[7].accs[5].v }));
  /* (5) LIVE, the notice: a synthetic row that can never be met, its strand on the heater lamp so the test can light it */
  RD.MANUAL_PROCEDURES.pwr2.push({ id: 'zz_strand', category: 'control', title: 'strand', from: 'hot_full_power', prereq: ['test'], steps: [
    { text: 'Look.' },
    { text: 'Wait.', accs: [{ p: 'power_pct', op: '>', v: 1000, label: 'never',
      strand: { p: 'heater_auto', op: '<', v: 1, rewind_to: 1, text: 'Stuck here. {rewind}', industry: 'STUCK. {rewind}' } }] }] });
  var sv2 = mkService(); sv2.tick();
  sv2.handleCommand({ action: 'set_heater', auto: true }); run(sv2, 3);
  sv2.handleCommand({ action: 'start_checklist', procedure_id: 'zz_strand' }); run(sv2, 3);
  sv2.handleCommand({ action: 'checklist_check', index: 0 }); var s5 = run(sv2, 10), c5 = ckl(s5);
  var quiet = c5 && c5.step_index === 1 && c5.strand_notice === null;
  sv2.handleCommand({ action: 'set_heater', power_pct: 0 }); s5 = run(sv2, 10); c5 = ckl(s5);
  var nt = c5 && c5.strand_notice, msg = s5.instructor && s5.instructor.message, ml = msg && (msg.learning || msg.text || JSON.stringify(msg));
  ck('strand: the condition lights the notice — row still unmet, step unmoved, Rewind press count read off the ring, the instructor says it',
     quiet && !!nt && nt.row === 0 && nt.presses === 1 && nt.to_step === 1 && !c5.accs[0].met && c5.step_index === 1 && /Stuck here\. Press Rewind step once to go back to the start of step 1\./.test(JSON.stringify(msg) || ''),
     'quiet before ' + quiet + '; notice ' + JSON.stringify(nt) + '; message ' + String(ml).slice(0, 90));
  sv2.handleCommand({ action: 'set_heater', auto: true });
  var t0 = s5.metadata.sim_time; s5 = run(sv2, 50); var held = !!ckl(s5).strand_notice, tH = s5.metadata.sim_time - t0;
  var guard = 0; while (ckl(s5).strand_notice && guard++ < 2000) s5 = svc2tick(sv2);
  var tC = s5.metadata.sim_time - t0;
  ck('strand: once lit it holds through a brief recovery and clears 30 plant-s after the condition goes false (no blinking banner)',
     held && !ckl(s5).strand_notice && tC >= 29.9 && tC < 40, 'still lit ' + tH.toFixed(1) + ' s after recovery: ' + held + '; cleared at ' + tC.toFixed(1) + ' s');
  sv2.handleCommand({ action: 'set_heater', power_pct: 0 }); s5 = run(sv2, 10);
  var litAgain = !!ckl(s5).strand_notice;
  sv2.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true }); s5 = run(sv2, 2); c5 = ckl(s5);
  ck('strand: the named Rewind lands on the named step and takes the notice down', litAgain && c5.step_index === 0 && !c5.strand_notice,
     'lit before ' + litAgain + '; after Rewind step ' + (c5.step_index + 1) + ', notice ' + JSON.stringify(c5.strand_notice));
  RD.MANUAL_PROCEDURES.pwr2.pop();
  /* (6) #965 round 2 (critic LOW 2): a notice naming TWO presses survives the first. The restore lands on a checkpoint that
   * carries no message; the instructor says how many presses are left until the ring reaches the named step, then goes quiet.
   * INJECTION ckl_strand_nocarry: the carry is dropped at loadState -> the "once more" check reds. */
  RD.MANUAL_PROCEDURES.pwr2.push({ id: 'zz_strand2', category: 'control', title: 'strand2', from: 'hot_full_power', prereq: ['test'], steps: [
    { text: 'Look.' }, { text: 'Look again.' },
    { text: 'Wait.', accs: [{ p: 'power_pct', op: '>', v: 1000, label: 'never',
      strand: { p: 'heater_auto', op: '<', v: 1, rewind_to: 1, text: 'Stuck here. {rewind}', industry: 'STUCK. {rewind}' } }] }] });
  var sv3 = mkService(); sv3.tick(); sv3.handleCommand({ action: 'set_heater', auto: true }); run(sv3, 3);
  sv3.handleCommand({ action: 'start_checklist', procedure_id: 'zz_strand2' }); run(sv3, 3);
  sv3.handleCommand({ action: 'checklist_check', index: 0 }); run(sv3, 3);
  sv3.handleCommand({ action: 'checklist_check', index: 1 }); run(sv3, 3);
  sv3.handleCommand({ action: 'set_heater', power_pct: 0 }); var s6 = run(sv3, 10), c6 = ckl(s6);
  var twice = c6 && c6.step_index === 2 && c6.strand_notice && c6.strand_notice.presses === 2 && /Rewind step twice to go back to the start of step 1/.test(JSON.stringify(s6.instructor.message || ''));
  if (process.env.INJECT === 'ckl_strand_nocarry') sv3.instructor._strandLit = null;
  sv3.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true }); s6 = run(sv3, 3); c6 = ckl(s6);
  var m1 = JSON.stringify(s6.instructor.message || null);
  var once = c6 && c6.step_index === 1 && /Press Rewind step once more to go back to the start of step 1\./.test(m1);
  sv3.handleCommand({ action: 'rewind', steps: 2, scope: 'full', exact: true }); s6 = run(sv3, 3); c6 = ckl(s6);
  var m2 = JSON.stringify(s6.instructor.message || null), quiet0 = c6 && c6.step_index === 0 && !/Rewind step/.test(m2);
  ck('strand: a notice naming two presses survives the first ("once more" on the step between) and goes quiet on the named step',
     !!twice && !!once && !!quiet0, 'twice at step 3 ' + !!twice + '; after press 1 step ' + (c6 ? '' : '?') + ' message ' + m1.slice(0, 90) + '; after press 2 quiet ' + !!quiet0);
  RD.MANUAL_PROCEDURES.pwr2.pop();
  /* (7) #965 round 2: a row-level `overtaken` with `and` arms only when every clause holds (heatup 10a stands down for a plant
   * past 542 degF only on a subcooled loop). INJECTION ckl_overtaken_noand: the `and` clauses ignored -> the first row
   * overtakes on its main condition alone and the check reds. */
  RD.MANUAL_PROCEDURES.pwr2.push({ id: 'zz_ot_and', category: 'control', title: 'ot', from: 'hot_full_power', prereq: ['test'], steps: [
    { text: 'Look.' },
    { text: 'Wait.', ordered: false, accs: [
      { p: 'power_pct', op: '>', v: 1000, label: 'never A', overtaken: { p: 'heater_auto', op: '>', v: 0, and: [{ p: 'power_pct', op: '>', v: 1000 }], label: 'x' } },
      { p: 'power_pct', op: '>', v: 1000, label: 'never B', overtaken: { p: 'heater_auto', op: '>', v: 0, and: [{ p: 'power_pct', op: '>', v: -1 }], label: 'y' } }] }] });
  if (process.env.INJECT === 'ckl_overtaken_noand') RD.MANUAL_PROCEDURES.pwr2[RD.MANUAL_PROCEDURES.pwr2.length - 1].steps[1].accs[0].overtaken.and = [];
  var sv4 = mkService(); sv4.tick(); sv4.handleCommand({ action: 'set_heater', auto: true }); run(sv4, 3);
  sv4.handleCommand({ action: 'start_checklist', procedure_id: 'zz_ot_and' }); run(sv4, 3);
  sv4.handleCommand({ action: 'checklist_check', index: 0 }); var s7 = run(sv4, 10), c7 = ckl(s7);
  ck('overtaken `and`: a row whose `and` clause fails is NOT stood down; one whose clauses all hold is',
     c7 && c7.step_index === 1 && !c7.accs[0].met && c7.accs[1].met && !!c7.accs[1].overtaken,
     c7 ? 'row A met ' + c7.accs[0].met + ', row B met ' + c7.accs[1].met + ' overtaken ' + !!c7.accs[1].overtaken : 'no checklist');
  RD.MANUAL_PROCEDURES.pwr2.pop();
  /* (8) the authored 10a relief: tavg past 542 degF AND margin above the 8e 20 degF threshold */
  var ot10 = hu.steps[9].accs[0].overtaken;
  ck('heatup 10a stands down for a plant already past 542 °F only with Subcooling above 20 °F (the boiling strand stays authoritative)',
     !!ot10 && ot10.p === 'tavg_c' && ot10.op === '>' && Math.abs(ot10.v - 283) < 0.01 && (ot10.and || []).length === 1 && ot10.and[0].p === 'subcooling_c' && ot10.and[0].op === '>' && Math.abs(ot10.and[0].v - 11.11) < 0.01,
     JSON.stringify(ot10 && { p: ot10.p, v: ot10.v, and: ot10.and }));
  function svc2tick(sv) { return sv.tick() || sv.assembleSnapshot(); }
})();

// ---------------------------------------------------------------- 9w. the walkthrough watchdog
head('9w. The walkthrough watchdog (Blueprint/WATCHDOG_SPEC.md) — each mechanic, each with an injection proof');
(function () {
  /* INJECT=<id> breaks ONE mechanic so its check must red (the injection proof the spec asks for, §9). Each id names the check that goes red:
   *   ckl_watch_nobreak   `_watchTick` never runs            -> 'a break raises the notice ...' and 'the drop' checks
   *   ckl_watch_dropeach  the break flag is forgotten each tick, so every tick re-breaks -> 'drops the clock ONCE per break'
   *   ckl_watch_hardstep  `watchParts` always says step 2    -> 'the step number is computed ...'
   *   ckl_watch_clause    `watchParts` always claims a speed-up   -> 'voice: the "Fixed" line ...' and 'a fixable recovery'
   *   ckl_watch_stepref   the spray watch names step 12 for 9 -> 'every "step N" written in a watch's say ...'
   *   ckl_watch_norecover a recovered watch never clears     -> 'a fixable recovery'
   *   ckl_watch_grading   the watch grades the step (a broken watch un-ticks the step)    -> 'grades nothing'
   *   ckl_rewind_off1     `checklistRewindTo` lands one step late                         -> 'rewind_to_step lands on step N'
   *   ckl_watch_aged      the ring-steps list claims every step is on the ring           -> 'an aged-out checkpoint hides the button'
   *   ckl_watch_nosave    `saveState` drops `watch`                                       -> 'a save carries ...'
   *   ckl_watch_nomigrate an old save arms nothing even for done steps                    -> 'an old save migrates ...' */
  var INJ = process.env.INJECT || '';
  var IL = RD.InstructorLayer, P = IL.prototype, SS = RD.SimulationService.prototype;
  var orig = { tick: P._watchTick, parts: IL.watchParts, rt: SS.checklistRewindTo, steps: SS._checklistRewindSteps, save: P.saveState };
  if (INJ === 'ckl_watch_nobreak') P._watchTick = function () {};
  if (INJ === 'ckl_watch_dropeach') P._watchTick = function (c, sn, t) { Object.keys(c.watch || {}).forEach(function (k) { c.watch[k].broken = false; }); return orig.tick.call(this, c, sn, t); };
  if (INJ === 'ckl_watch_hardstep') IL.watchParts = function (w, st) { return orig.parts(w, Object.assign({}, st, { step: 2 })); };
  if (INJ === 'ckl_watch_clause') IL.watchParts = function (w, st) { return orig.parts(w, Object.assign({}, st, { speed_up: true })); };
  if (INJ === 'ckl_watch_stepref') RD.MANUAL_PROCEDURES.pwr2.forEach(function (pr) { pr.steps.forEach(function (st) { (st.watch || []).forEach(function (w) { if (w.id === 'cooldown.spray_until_rhr') w.say.learning = w.say.learning.replace('step 9', 'step 12'); }); }); });
  if (INJ === 'ckl_watch_norecover') P._watchTick = function (c, sn, t) { var r = orig.tick.call(this, c, sn, t); Object.keys(c.watch || {}).forEach(function (k) { if (c.watch[k].armed && c.watch[k].seq) { c.watch[k].broken = true; c.watch[k].fixed_at = null; } }); return r; };
  if (INJ === 'ckl_watch_grading') P._watchTick = function (c, sn, t) { var r = orig.tick.call(this, c, sn, t); if (Object.keys(c.watch || {}).some(function (k) { return c.watch[k].broken; })) { c.done[c.idx - 1] = false; c.idx = Math.max(0, c.idx - 1); } return r; };
  if (INJ === 'ckl_rewind_off1') SS.checklistRewindTo = function (n) { return orig.rt.call(this, n + 1); };
  if (INJ === 'ckl_watch_aged') SS._checklistRewindSteps = function () { return [0, 1, 2, 3, 4, 5]; };
  if (INJ === 'ckl_watch_snap1x') { var cwd = null, oc = P.consumeWatchDrop, ot = SS.tick;   // the old stamp: a watchdog speed_snap even at 1x
    P.consumeWatchDrop = function () { var r = oc.call(this); if (r) cwd = r; return r; };
    SS.tick = function () { var sn = ot.call(this); if (sn && cwd) { if (!sn.metadata.speed_snap) sn.metadata.speed_snap = { reason: 'watchdog', detail: cwd.detail, watch: cwd.id }; cwd = null; } return sn; };
    orig.consume = oc; orig.sstick = ot; }
  if (INJ === 'ckl_watch_nocaught') { var ot2 = P._watchTick; P._watchTick = function (c, sn, t) { var r = ot2.call(this, c, sn, t);
    IL.watchList(c.proc).forEach(function (e) { var s = c.watch[e.w.id]; if (s && (c.doneBy[e.idx] === 'caught_up' || c.doneBy[e.idx] === 'overtaken')) { s.armed = false; s.broken = false; s.since = null; } }); return r; }; }
  if (INJ === 'ckl_watch_noexpect') IL.watchParts = function (w, st) { return orig.parts(Object.assign({}, w, { expect: [] }), st); };
  if (INJ === 'ckl_watch_nosave') P.saveState = function () { var o = orig.save.call(this); if (o.checklist) delete o.checklist.watch; return o; };
  var HEAT = 'Pressurizer Heater \u2014 Auto';
  function W(id, kind, extra) {
    return Object.assign({ id: id, p: kind === 'rewind' ? 'heater_off_lit' : 'heater_auto', op: kind === 'rewind' ? '<' : '>', v: kind === 'rewind' ? 1 : 0, grace_s: 5, kind: kind,
      say: { learning: 'The heaters are off. Pressure cannot follow the heatup.', industry: 'PZR heaters not in AUTO.' } },
      kind === 'fixable' ? { fix: 'Press AUTO under Heaters', hl: [HEAT] } : {}, extra || {});
  }
  var up = { text: 'Raise.', acc: { p: 'power_pct', op: '>', v: 50 } };
  function proc(id, watches) {   // step i of `watches` (a map index -> watch list) carries them; every step is satisfied by the live plant
    var steps = [{ text: 'Look.' }, Object.assign({}, up), Object.assign({}, up), Object.assign({}, up), { text: 'Wait.', acc: { p: 'power_pct', op: '>', v: 9e9 } }];
    Object.keys(watches).forEach(function (i) { steps[+i].watch = watches[i]; });
    RD.MANUAL_PROCEDURES.pwr2.push({ id: id, category: 'control', title: id, from: 'hot_full_power', prereq: ['test'], steps: steps });
  }
  function boot(id) {   // a hot-full-power plant with heaters in AUTO, the walkthrough started, steps 0..n-1 checked off
    var sv = mkService(); sv.tick(); sv.handleCommand({ action: 'set_heater', auto: true }); run(sv, 3);
    sv.handleCommand({ action: 'start_checklist', procedure_id: id }); run(sv, 3);
    return sv;
  }
  function through(sv, n) { for (var i = 0; i < n; i++) { sv.handleCommand({ action: 'checklist_check', index: i }); run(sv, 3); } }
  function note(sv) { var c = ckl(sv.assembleSnapshot()); return c && c.watch_notice; }
  function runUntilNotice(sv, max) { var snaps = []; for (var i = 0; i < max; i++) { var sn = sv.tick(); if (sn && sn.metadata.speed_snap) snaps.push(sn.metadata.speed_snap); if (note(sv)) break; } return snaps; }
  function nDrops(sv, ticks) { var n = 0; for (var i = 0; i < ticks; i++) { var sn = sv.tick(); if (sn && sn.metadata.speed_snap && sn.metadata.speed_snap.reason === 'watchdog') n++; } return n; }

  /* ---- (1) a break drops the clock once, names the step, pulses the fix; a fixable recovery clears ---- */
  proc('zz_wd_a', { 1: [W('zz.heat', 'fixable')] });
  var A = boot('zz_wd_a'); through(A, 2);     // step 2 (index 1) checked off: the watch arms
  var cA = ckl(A.assembleSnapshot());
  ck('armed by the carrying step\'s check-off, and silent while the condition holds',
     A.instructor.checklist.watch['zz.heat'] && A.instructor.checklist.watch['zz.heat'].armed === true && cA.watch_notice === null && cA.step_index === 2,
     JSON.stringify(A.instructor.checklist.watch));
  A.handleCommand({ action: 'set_speed', value: 10 }); run(A, 2);
  var tOff = A.simTime; A.handleCommand({ action: 'set_heater', power_pct: 0 });
  var snapsA = runUntilNotice(A, 400), nA = note(A), dtA = A.simTime - tOff;
  var wsn = snapsA.filter(function (x) { return x.reason === 'watchdog'; });
  ck('a break raises the notice after grace_s PLANT-seconds (5), within one broadcast of it, fixable, naming the control',
     !!nA && nA.state === 'broken' && nA.kind === 'fixable' && dtA >= 5 - 1e-6 && dtA <= 5 + 1.01 && nA.fix === 'Press AUTO under Heaters',
     nA ? 'up ' + dtA.toFixed(2) + ' plant-s after OFF; ' + nA.state + '/' + nA.kind : 'no notice after ' + dtA.toFixed(1) + ' plant-s');
  ck('the break drops the clock to 1x through speed_snap, reason \'watchdog\', detail = the first sentence',
     wsn.length === 1 && A.timeAcceleration === 1 && wsn[0].detail === 'The heaters are off.',
     wsn.length + ' snap(s), clock ' + A.timeAcceleration + 'x, detail ' + JSON.stringify(wsn[0] && wsn[0].detail));
  ck('the message names the step that carries the watch (2), both registers, the fix control pulses (hl)',
     nA && /^Something from step 2 has come undone\./.test(nA.text.learning.text) && /Fix: Press AUTO under Heaters\./.test(nA.text.learning.text) && /\(The control is pulsing\.\)/.test(nA.text.learning.text) &&
     /^Step 2 condition lost\./.test(nA.text.industry.text) && nA.hl.length === 1 && nA.hl[0] === HEAT,
     nA && nA.text.learning.text.slice(0, 120));
  A.handleCommand({ action: 'set_speed', value: 10 });
  ck('it never refuses a re-press: the player may run on', A.timeAcceleration === 10, A.timeAcceleration + 'x');
  var more = nDrops(A, 300);
  ck('it drops the clock ONCE per break (no second drop while the same watch stays broken)', more === 0, more + ' further drop(s) in 300 broadcasts');
  A.handleCommand({ action: 'set_heater', auto: true });
  var tFix = A.simTime, gotFixed = false, fixedAt = null;
  for (var i = 0; i < 400 && !gotFixed; i++) { A.tick(); var nn = note(A); if (nn && nn.state === 'fixed') { gotFixed = true; fixedAt = A.simTime - tFix; var nFix = nn; } }
  ck('a fixable recovery: AUTO again for grace_s turns the message into "Fixed. Carry on with step K." (K = the step now showing, 3; no speed clause: the layer cannot raise the clock)',
     gotFixed && fixedAt >= 5 - 1e-6 && /^Fixed\. Carry on with step 3\.$/.test(nFix.text.learning.text) && /^Restored\. Continue with step 3\.$/.test(nFix.text.industry.text) && nFix.hl.length === 0,
     gotFixed ? 'fixed ' + fixedAt.toFixed(1) + ' plant-s after AUTO: ' + nFix.text.learning.text : 'never fixed; notice ' + JSON.stringify(note(A) && note(A).state));
  var tF0 = A.simTime; while (note(A) && A.simTime - tF0 < 60) A.tick();
  ck('the "Fixed" line clears after 20 plant-s', note(A) === null && A.simTime - tF0 >= 20 - 1e-6 && A.simTime - tF0 <= 21.5, 'cleared after ' + (A.simTime - tF0).toFixed(1) + ' plant-s');
  A.handleCommand({ action: 'set_speed', value: 10 }); A.handleCommand({ action: 'set_heater', power_pct: 0 });
  var again = nDrops(A, 300);
  ck('the same watch breaking AGAIN after it recovered drops the clock again (a second break)', again === 1 && !!note(A), again + ' drop(s), notice ' + !!note(A));
  var cA2 = ckl(A.assembleSnapshot());
  ck('it grades nothing: step index, done flags and Continue are the grading\'s alone (a broken watch un-ticks nothing)',
     cA2.step_index === 2 && cA2.steps_done[0] && cA2.steps_done[1], 'idx ' + cA2.step_index + ' done ' + JSON.stringify(cA2.steps_done));

  /* ---- (2) the step number is COMPUTED from the carrying step ---- */
  proc('zz_wd_b', { 3: [W('zz.heat_b', 'fixable')] });
  var Bv = boot('zz_wd_b'); through(Bv, 4); Bv.handleCommand({ action: 'set_heater', power_pct: 0 }); runUntilNotice(Bv, 300);
  var nB = note(Bv);
  ck('the step number is computed from the step carrying the watch (index 3 says step 4; the text never carries a number)',
     nB && nB.step === 4 && /^Something from step 4 /.test(nB.text.learning.text) && !/\d/.test(P.constructor.watchList(RD.MANUAL_PROCEDURES.pwr2.filter(function (x) { return x.id === 'zz_wd_b'; })[0])[0].w.say.learning),
     nB && nB.text.learning.text.slice(0, 40));

  /* ---- (3) two watches: rewind outranks fixable, "+1 more", a different watch drops again; rewind_to_step ---- */
  proc('zz_wd_c', { 1: [W('zz.c_fix', 'fixable')], 2: [W('zz.c_rw', 'rewind', { grace_s: 8 })] });
  var Cv = boot('zz_wd_c'); through(Cv, 3);
  function cpIdx(x) { return x.instructor && x.instructor.checklist ? x.instructor.checklist.idx : null; }
  var ringBefore = Cv.checkpoints.map(cpIdx);
  var cpStep3 = Cv.checkpoints.filter(function (x) { return cpIdx(x) === 2; }).pop();
  Cv.handleCommand({ action: 'set_speed', value: 10 }); Cv.handleCommand({ action: 'set_heater', power_pct: 0 });
  var dropsC = 0, seenFix = false, firstNote = null;
  for (var j = 0; j < 500; j++) {
    var sc = Cv.tick(); if (sc && sc.metadata.speed_snap && sc.metadata.speed_snap.reason === 'watchdog') { dropsC++; Cv.handleCommand({ action: 'set_speed', value: 10 }); }
    var nc = note(Cv); if (nc && !firstNote) firstNote = nc;
    if (nc && nc.id === 'zz.c_rw') break;
  }
  var nC = note(Cv);
  ck('a DIFFERENT watch breaking drops the clock again (two watches, two drops)', dropsC === 2, dropsC + ' drops');
  ck('one message at a time: the rewind watch outranks the fixable one, earlier-step order aside; "+1 more" is queued behind it',
     nC && nC.id === 'zz.c_rw' && nC.kind === 'rewind' && nC.more === 1 && /\(\+1 more\)|\+1 more/.test(nC.text.learning.text) && nC.hl.length === 0,
     nC && nC.id + ' more ' + nC.more + ' hl ' + nC.hl.length);
  ck('a rewind notice offers "\u23ea Back to step N" (N = the carrying step, 3) when that start is on the ring, and never pulses a control',
     nC && nC.rewind_ok === true && nC.text.learning.button === '\u23ea Back to step 3' && /goes to the start of that step/.test(nC.text.learning.tail) && nC.text.learning.restart === '',
     nC && JSON.stringify([nC.rewind_ok, nC.text.learning.button]));
  var tBefore = Cv.simTime;
  var rr = Cv.handleCommand({ action: 'rewind_to_step', step: 3 });
  var cC = ckl(Cv.assembleSnapshot());
  ck('rewind_to_step lands on step N\'s start: step 3 up, the plant is the one checkpointed at that step\'s start, the later break forgotten',
     rr && rr.type !== 'error' && cC.step_index === 2 && Math.abs(Cv.simTime - cpStep3.metadata.sim_time) < 1e-6 && Cv.simTime < tBefore && cC.watch_notice === null &&
     Cv.instructor.checklist.watch['zz.c_rw'].armed === false && Cv.instructor.checklist.watch['zz.c_rw'].broken === false,
     'step ' + (cC.step_index + 1) + ', t ' + Cv.simTime.toFixed(1) + ' vs checkpoint ' + cpStep3.metadata.sim_time.toFixed(1) + ' (was ' + tBefore.toFixed(1) + '), ring was ' + JSON.stringify(ringBefore));
  var bad9 = Cv.handleCommand({ action: 'rewind_to_step', step: 99 });
  ck('rewind_to_step for a step with no checkpoint is refused and changes nothing', bad9 && bad9.type === 'error' && ckl(Cv.assembleSnapshot()).step_index === 2, bad9 && bad9.type);

  /* ---- (4) an aged-out checkpoint hides the button ---- */
  proc('zz_wd_d', { 1: [W('zz.d_rw', 'rewind')] });
  var Dv = boot('zz_wd_d'); through(Dv, 2);
  for (var q = 0; q < 40; q++) Dv._pushCheckpoint();           // the ring is 32: step 2's start has aged off
  Dv.handleCommand({ action: 'set_heater', power_pct: 0 }); runUntilNotice(Dv, 400);
  var nD = note(Dv), sD = Dv._checklistRewindSteps();
  ck('an aged-out checkpoint hides the button and says "Restart this walkthrough to try again"; the command is refused',
     nD && nD.kind === 'rewind' && nD.rewind_ok === false && nD.text.learning.button === '' && /^Restart this walkthrough to try again/.test(nD.text.learning.restart) &&
     Dv.handleCommand({ action: 'rewind_to_step', step: 2 }).type === 'error' && sD.indexOf(1) < 0,
     nD && 'rewind_ok ' + nD.rewind_ok + ', ring holds steps ' + JSON.stringify(sD) + '; ' + nD.text.learning.restart.slice(0, 60));

  /* ---- (5) saves ---- */
  var Ev = boot('zz_wd_a'); through(Ev, 2); Ev.handleCommand({ action: 'set_heater', power_pct: 0 }); runUntilNotice(Ev, 400);
  var saveE = JSON.parse(JSON.stringify(Ev.saveState()));
  var hasWatch = !!(saveE.instructor.checklist.watch && saveE.instructor.checklist.watch['zz.heat'] && saveE.instructor.checklist.watch['zz.heat'].broken === true && saveE.instructor.checklist.watch['zz.heat'].armed === true);
  var Fv = mkService(); Fv.loadState(saveE); Fv.handleCommand({ action: 'set_heater', power_pct: 0 }); Fv.tick();
  ck('a save carries `checklist.watch` (armed, broken) and a load brings the message back at once',
     hasWatch && !!note(Fv) && note(Fv).state === 'broken' && note(Fv).step === 2, 'saved ' + JSON.stringify(saveE.instructor.checklist.watch));
  var old = JSON.parse(JSON.stringify(saveE)); delete old.instructor.checklist.watch;
  if (INJ === 'ckl_watch_nomigrate') P._watchTick = function (c, sn, t) { var r = orig.tick.call(this, c, sn, t); Object.keys(c.watch || {}).forEach(function (k) { c.watch[k].armed = false; c.watch[k].broken = false; c.watch[k].since = null; }); return r; };
  var Gv = mkService(); Gv.loadState(old);
  var unarmedAtLoad = old.instructor.checklist.watch === undefined;   // the old save format carries nothing; the restore's own tick may already have re-armed it
  Gv.handleCommand({ action: 'set_heater', power_pct: 0 }); for (var g = 0; g < 100; g++) Gv.tick();
  var wG = Gv.instructor.checklist.watch['zz.heat'];
  ck('an old save (no `watch` field) loads, then re-arms from the steps already done and raises the break on the live plant',
     unarmedAtLoad && !!wG && wG.armed === true && !!note(Gv) && note(Gv).state === 'broken', 'old save has no watch field ' + unarmedAtLoad + ', then armed ' + (wG && wG.armed) + ', notice ' + !!note(Gv));
  if (INJ === 'ckl_watch_nomigrate') P._watchTick = orig.tick;
  var Hv = boot('zz_wd_a'); through(Hv, 1);   // step 2 not yet done: unarmed, so the heaters going off now says nothing
  Hv.handleCommand({ action: 'set_heater', power_pct: 0 }); for (var h = 0; h < 120; h++) Hv.tick();
  ck('a watch is silent until the carrying step is checked off (no false positive before it arms)', note(Hv) === null && Hv.instructor.checklist.watch['zz.heat'].armed === false, 'armed ' + Hv.instructor.checklist.watch['zz.heat'].armed);
  // the trip notice wins: nothing is withheld by the watch while tripped
  var Tv = boot('zz_wd_a'); through(Tv, 2); Tv.handleCommand({ action: 'set_heater', power_pct: 0 }); runUntilNotice(Tv, 400);
  Tv.handleCommand({ action: 'scram' }); for (var tq = 0; tq < 20; tq++) Tv.tick();
  var cT = ckl(Tv.assembleSnapshot());
  ck('after a reactor trip the trip notice owns the panel and the watchdog is silent', cT.trip_notice === true && cT.watch_notice === null, 'trip ' + cT.trip_notice + ', watch ' + JSON.stringify(cT.watch_notice && cT.watch_notice.id));
  /* ---- (6) critic LOWs (2026-12-20): the 1x snap, a caught-up step arms, `expect` is drawn ---- */
  proc('zz_wd_e', { 1: [W('zz.e', 'fixable')] });
  /* steps 1-3 checked off `caught_up`: only a save from before 2026-12-26 carries that, so the run is put there by hand */
  function caught(svc) { var c = svc.instructor.checklist; for (var i = 0; i < 3; i++) { c.done[i] = true; c.doneBy[i] = 'caught_up'; } c.idx = 3; c.accsState = null; c.stepAt = null; }
  var Sv = boot('zz_wd_a'); through(Sv, 2); Sv.handleCommand({ action: 'set_speed', value: 1 }); run(Sv, 2);
  Sv.handleCommand({ action: 'set_heater', power_pct: 0 }); var snaps1 = runUntilNotice(Sv, 400);
  ck('LOW-1: a watchdog break at 1x stamps NO speed_snap (nothing dropped, so no "Dropped to real time" toast)',
     !!note(Sv) && snaps1.filter(function (x) { return x.reason === 'watchdog'; }).length === 0, snaps1.length + ' snap(s) at 1x, notice ' + !!note(Sv));
  var Ev2 = boot('zz_wd_e'); caught(Ev2); run(Ev2, 10);   // none of them by the player
  var cE = Ev2.instructor.checklist, byE = cE.doneBy[1], wE = cE.watch['zz.e'];
  var armedCU = !!wE && wE.armed === true;
  Ev2.handleCommand({ action: 'set_heater', power_pct: 0 }); runUntilNotice(Ev2, 400);
  ck('LOW-2: a step checked off caught_up/overtaken arms its watch when the condition reads true then, and the later slip is raised',
     (byE === 'caught_up' || byE === 'overtaken') && armedCU && !!note(Ev2) && note(Ev2).state === 'broken', 'step 2 done by ' + byE + ', armed ' + armedCU + ', notice ' + !!note(Ev2));
  var Ov = mkService(); Ov.tick(); Ov.handleCommand({ action: 'set_heater', power_pct: 0 }); run(Ov, 3);   // heaters already OFF when the walkthrough starts
  Ov.handleCommand({ action: 'start_checklist', procedure_id: 'zz_wd_e' }); caught(Ov); for (var o = 0; o < 150; o++) Ov.tick();
  ck('LOW-2: but a caught-up step whose condition reads FALSE then does not arm (no false break at the start)',
     note(Ov) === null && Ov.instructor.checklist.watch['zz.e'].armed === false, 'armed ' + Ov.instructor.checklist.watch['zz.e'].armed + ', notice ' + !!note(Ov));
  var xp = IL.watchParts({ id: 'zz.x', kind: 'rewind', say: { learning: 'L.', industry: 'I.' }, expect: ['subcooling_low', 'subcooling_lost'] }, { state: 'broken', step: 8, more: 0, rewind_ok: false });
  ck('LOW-4: `expect` is drawn as one short sentence of board labels, Learning and Industry',
     /Alarms this sets off: Low Subcooling Margin, Subcooling Lost \u2014 Coolant Boiling\.$/.test(xp.learning.text) && /Expected alarms: LO SUBCOOL, SUBCOOL LOST\.$/.test(xp.industry.text),
     xp.learning.text.slice(-80) + ' | ' + xp.industry.text.slice(-50));
  /* VOICE PASS 2026-12-20 (Fable): singular on one entry in both registers; the Rewind lead; the "Fixed" line's speed clause is the caller's (`speed_up`) */
  var x1 = IL.watchParts({ id: 'zz.x1', kind: 'rewind', say: { learning: 'L.', industry: 'I.' }, expect: ['subcooling_low'] }, { state: 'broken', step: 8, more: 0, rewind_ok: false });
  var fxs = IL.watchParts({ id: 'zz.f', kind: 'fixable', say: {} }, { state: 'fixed', resume_step: 4 });
  var fxf = IL.watchParts({ id: 'zz.f', kind: 'fixable', say: {} }, { state: 'fixed', resume_step: 4, speed_up: true });
  ck('voice: one alarm reads "Alarm this sets off: X." / "Expected alarm: X."; the Rewind lead says it "has come undone and cannot be fixed from here."',
     /Alarm this sets off: Low Subcooling Margin\.$/.test(x1.learning.text) && /Expected alarm: LO SUBCOOL\.$/.test(x1.industry.text) &&
     x1.learning.lead === 'Something from step 8 has come undone and cannot be fixed from here.',
     x1.learning.lead + ' | ' + x1.learning.expect + ' | ' + x1.industry.expect);
  ck('voice: the "Fixed" line has no em dash; the speed clause appears only when the caller says the step speed is re-applied',
     fxs.learning.lead === 'Fixed. Carry on with step 4.' && fxs.industry.lead === 'Restored. Continue with step 4.' &&
     fxf.learning.lead === "Fixed. Carry on with step 4; the clock is back at this step's speed." && fxf.industry.lead === 'Restored. Continue with step 4; step speed resumed.' &&
     fxs.learning.lead_fast === fxf.learning.lead,
     fxs.learning.lead + ' | ' + fxf.learning.lead + ' | ' + fxf.industry.lead);
  /* STEP NUMBERS WRITTEN IN `say` (voice pass, flagged): a number is right when it is the carrying step, or the step it names holds the same number the
   * sentence quotes (e.g. "the 47 °F that step 11 waits for": step 11's own accs say 47), or the background of the step before it does (`learn` is one story, 2026-12-26: Cooldown 8 tells the 440 psi that ALIGN in step 9 needs). A renumbering reds this instead of going stale. */
  (function () {
    var bad = [], seen = 0;
    RD.MANUAL_PROCEDURES.pwr2.forEach(function (pr) { (pr.steps || []).forEach(function (st, i) { (st.watch || []).forEach(function (w) {
      ['learning', 'industry'].forEach(function (reg) {
        String((w.say || {})[reg] || '').split(/(?<=[.!?:;])\s+/).forEach(function (sent) {
          var re = /[Ss]tep (\d+)/g, m;
          while ((m = re.exec(sent))) {
            seen++; var n = +m[1];
            if (n === i + 1) continue;
            var tgt = pr.steps[n - 1], nums = (sent.match(/\b\d{2,}\b/g) || []);
            if (!tgt || !nums.length || !nums.every(function (q) { return JSON.stringify(tgt).indexOf(q) >= 0 || String((pr.steps[n - 2] || {}).learn || '').indexOf(q) >= 0; })) bad.push(w.id + '/' + reg + ': step ' + n);
          }
        });
      });
    }); }); });
    ck('every "step N" written in a watch\'s say is the carrying step, or a step that holds the number the sentence quotes (' + seen + ' references)',
       seen >= 4 && bad.length === 0, bad.length ? bad.join('; ') : seen + ' references resolved');
  })();
  if (orig.consume) { P.consumeWatchDrop = orig.consume; SS.tick = orig.sstick; }
  ['zz_wd_a', 'zz_wd_b', 'zz_wd_c', 'zz_wd_d', 'zz_wd_e'].forEach(function () { RD.MANUAL_PROCEDURES.pwr2.pop(); });
  P._watchTick = orig.tick; IL.watchParts = orig.parts; SS.checklistRewindTo = orig.rt; SS._checklistRewindSteps = orig.steps; P.saveState = orig.save;
})();

// ---------------------------------------------------------------- summary
console.log('\n' + B + '──────────' + X);
var ok = passed === total;
console.log(B + 'Checklists: ' + (ok ? G : R) + passed + '/' + total + X);
process.exit(ok ? 0 : 1);
