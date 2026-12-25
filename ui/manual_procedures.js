/*
 * ui/manual_procedures.js — authored operator procedures (→ RD.MANUAL_PROCEDURES),
 * keyed by profile (pwr2 / rbmk_pre / rbmk_post / bwr). SINGLE INTEGRATED VOICE.
 *
 * These are AUTHORED but ENGINE-VALIDATED, and they are the Instructor's (M6)
 * source of truth: `test/run_procedures.js` drives each procedure through its engine
 * and checks each step's `acc` (acceptance) predicate + the proc-level `guard`. The
 * same predicates are what the Instructor will gate and grade on — one artifact.
 *
 * Procedure: { id, category, title, purpose, from, prereq[], cautions[], steps[], guard, outcome }
 *   category: startup | power | control | shutdown | emergency | accident
 *   narrative:true  → an accident walkthrough; not run by the harness (the engine
 *                     flagship suite owns its physics, CONTEXT §9).
 * Step: { text, control, target, cmd, hold, acc, saw, note, ramp, why, accs, accs_ordered,
 *          wait_hint, wait_speed, wait_first, overtaken, pair, trend, window, hl, hl_watch, press_expected, expect_alarms, past, story, crew,
 *          inject, clear,
 *          pause, pause_on_met, wrong,
 *          wait_est_s, aim, speed_text, ahead }
 *   ahead   OPTIONAL string — THE FORECAST *(OWNER, 2026-11-12: "It should explain events before
 *           they happen (generally)")*: one or two sentences on what the NEXT Continue lets happen,
 *           drawn as the card's "Next" line directly above the Continue row (`.ckl-ahead`,
 *           ui/app.js). Display only. It is a claim about the plant like any other card text, so
 *           it is measured on the route, and where it tells history the board does not show it
 *           says "In 1979". `run_style` scans it like `aim`. First used by `pwr_tmi2_meltdown`.
 *   aim     OPTIONAL string — THE STEP'S ONE-LINE WHY *(OWNER RULING, 2026-09-24: "I like putting
 *           the why where you put it. i choose a.")*: the italic line directly under `text` and
 *           ABOVE the substep rows (`.ckl-aim`, ui/app.js), in the what / why / how format of
 *           `Blueprint/CHECKLIST_WRITING_GUIDE.md` §16. One sentence or two, never an action —
 *           the action is the substeps' `ask`, the long form is `why` (Background). `run_style`
 *           scans it like `text` (vague, modal, percent, bare MW, no SI).
 *   speed_text OPTIONAL string | true — THE STEP'S ONE "Suggested time warp" LINE, for a step
 *           whose substeps share a rung (the format: "once per step, or under a substep only when
 *           the substeps differ"). The rung itself is the step's `wait_speed`, which a head entry
 *           without its own `wait_speed` falls back to; this field only opts in to the drawn line
 *           — a string verbatim, `true` for the snapped rung as "N×.". Drawn once, after the
 *           substep rows and before the step's `note`. Scanned by `checklist_no_si`.
 *   pair    OPTIONAL `true` | [idA, idB] — draws a live two-channel row (and puts both series on the top two
 *           chart lanes) for the step; `true` is the TMI-2 PRESSURIZER LEVEL | RCS INVENTORY row, `[a, b]` names two
 *           strip-chart series ids (ui/app.js cklPairRow).
 *   trend   OPTIONAL [series ids] — presets the strip chart from this step on (latest step at or before wins). A lane traces
 *           the instrument; 'sg_level:both' adds the physics as a dashed line, 'sg_level:phys' draws the physics alone.
 *   window  OPTIONAL seconds — pins the strip-chart window from this step on (same carry-forward as `trend`).
 *   Procedure-level `story_year` (e.g. 1979) labels each step's `story.clock` so it does not read as the sim's.
 *   accs[].overtaken  OPTIONAL {p, op, v, label} on a predicate row — the plant condition (armed after
 *           ACC_STABLE_N gradings while the row is blocked) under which the row latches as stood down; the card draws
 *           ↳ and `label`. Distinct from the step-level `overtaken` above. `arises: true`: only a condition that
 *           TURNS true while the step is up counts; one already true when the card opened relieves nothing.
 *           `or: [{p,op,v}]` any of these also arms it; `and: [{p,op,v}]` (#965 round 2) every one must hold as well.
 *   (THE DEBT #694 LEFT IS PAID (#755): all 24 names on that line are documented below. MEASURED
 *   on the built pool rather than counted by hand — which is how this note came to claim 12 of
 *   19, then 20 — 22 of them are in use; `clear` and `wrong` are implemented and unused. A step
 *   field not on this line does not exist; add yours here, with a paragraph, in the same change.)
 *   text    integrated-voice instruction     control  on-screen control to use
 *   target  the value/limit to drive to      cmd      command issued (rod group 'control'/'shutdown' resolved)
 *   hold    seconds to run after the command  acc      {p,op,v[,tol]} checked at END of the step
 *   saw     {p,op,v} true at least once during the step   note  caution / what to watch
 *   why     OPTIONAL layman's teaching prose (#244 items 2/9) — the card's collapsible
 *           fourth block. `text` stays the concise action; `why` carries the what-and-why
 *           for someone new to the sim. Never load-bearing: harnesses ignore it.
 *   hl      OPTIONAL array of control/indication labels the step glows on hover, when the
 *           step's own `control` isn't the (only) thing to look at. Falls back to `[control]`.
 *           IT MEANS "ACT ON THIS" (#685) — the active step draws it with the PULSING
 *           `.ckl-step-glow`, which is #607 item 3's ruling and stays.
 *   hl_watch OPTIONAL array, same vocabulary as `hl`, meaning "WATCH THIS WHILE YOU DO IT"
 *           *(OWNER, 2026-09-09, #675 section B: "Each step should highlight the important
 *           indications to watch with a non pulsing green glow.")*. Steady, and its SHAPE follows
 *           what the element IS, never the list *(OWNER, 2026-09-27, #809 items 3/4)*: an
 *           indication gets the bright solid `.ckl-watch-glow`, a button/setpoint box the step only
 *           asks you to CHECK gets the dashed `.ckl-check-glow`, a card the dim `.ckl-panel-glow`.
 *           Every lit control (either list) also lights the card that holds it with the dim glow,
 *           derived from the board (`PwrBoardInspect.glowRole`) — never author the card for that.
 *           A label belongs in ONE of the two lists: both would draw two rings on one element,
 *           and `run_manual_controls` reddens on the overlap as well as on a label the board's
 *           vocabulary does not carry.
 *   press_expected OPTIONAL boolean — THIS STEP ASKS FOR A PRESS EVEN THOUGH NOTHING GRADES ONE
 *           *(OWNER RULING, 2026-09-15: "Move them to the watch ring"; #653 S-3b)*. The pulsing ring
 *           means "act on this", so `ui/app.js` only pulses a step that asks for a press: one
 *           with a `cmd`, or a `cmd`-kind check-off row. That rule is right for the VERIFY steps
 *           the ruling is about and wrong for the CONTINGENCY press — "Check SG FEED reads AUTO.
 *           If it does not, press AUTO" — which wants the ring and is graded on the plant.
 *           Nothing outside the step can tell those apart (the `text` is not parseable), so the
 *           step says so, the way `expect_alarms` does. Every step in the shipped pool carrying it
 *           is a conditional press (grep `press_expected` for the current list); `run_manual_controls` reddens on a pwr2 step
 *           that pulses a label without one. DO NOT use it to keep a ring on a pure
 *           verification — that is the defect the ruling exists to remove.
 *   expect_alarms OPTIONAL array of strings — THE ALARMS THIS STEP'S OWN EVOLUTION CAUSES,
 *           which therefore do not interrupt fast-forward *(OWNER RULING, 2026-09-14: "Only
 *           alarms the step is not expecting")*. The service drops the clock to 1x on the first
 *           warning or critical to arrive on a QUIET board (`_attentionStop` via
 *           `_newAlarmOfPriority`, layers/simulation_service.js); an id listed here, or a
 *           case-insensitive substring of the alarm's label, is skipped while THIS step is the
 *           active one. Ids are exact and are what you should write.
 *           ⚠ THE FAILURE MODE IS THE WHOLE FIELD: an alarm declared on a step that does not
 *           cause it is a REAL warning silently disabled, and nothing anywhere says so. So
 *           MEASURE IT — drive the leg, record the clear -> active transitions inside the step's
 *           own window, and declare only what you saw. Recall does not qualify and neither does
 *           another agent's list: the two declarations in this pool were both re-measured on
 *           2026-09-20 and one of the two REASONS that came with them was wrong (see step 11).
 *           Only `critical` and `warning` reach the drop at all (ALARM_DROP_PRIORITIES), so a
 *           `caution` or `status` id buys nothing and is still a claim about causation — do not
 *           list one. Scoped to the ACTIVE step deliberately: a declaration is a statement about
 *           ONE evolution, and letting it outlive the step turns it into a permanent exemption.
 *   predicts_alarms OPTIONAL array of alarm ids — THE ALARMS THIS STEP'S OWN TEXT TELLS THE
 *           PLAYER TO EXPECT (#818). DISPLAY ONLY: while this step is active, a matching tile on
 *           the alarm panel keeps its colour and gets a small "step N" tag
 *           (ui/app.js `cklPredictedAlarms`); nothing about warp, grading or acknowledgement
 *           reads it. Deliberately NOT `expect_alarms`, which disables a fast-forward drop and
 *           so must be measured as caused: this field must instead be WRITTEN in the step's
 *           text (`note`, an `accs[].note`, or `why`) — list an alarm here only when the card
 *           names it as expected. Exact ids only. `run_checklist_pwr2` section 12 gates that every
 *           id is named, with "This is normal", in the step's own notes (#969).
 *   past    OPTIONAL {p,op,v} or an array (OR) — "has the plant already done this", used only
 *           by catch-up on checklist load (#607): a player who already performed an early
 *           action is walked past a step whose prose no longer applies, rather than trapped
 *           on it. Read once, at load; the ACTIVE step still grades off `acc`/`saw`/`cmd`.
 *   story   OPTIONAL {clock, saw, knew, did} — the narrative walkthrough's per-step voice
 *           (#670): a story beat rather than an instruction. Published on the checklist
 *           snapshot's `story` block, ACTIVE STEP ONLY, so a gate or headless probe can see
 *           what the card is showing without re-resolving this artifact. `line` (OPTIONAL) is
 *           the ONE short narration line for the event; no reader draws it since 2026-12-12
 *           (the board card went); saw/knew/did are the long form.
 *   crew   OPTIONAL boolean — this step narrates what the historical crew actually did, not
 *           a recommended action (#670); rendered with its own "as taken, not a recommendation"
 *           tag so a walkthrough can show a wrong decision without teaching it as correct.
 *   inject / clear   OPTIONAL arrays — failures this step fires behind the scenes the tick
 *           after it becomes active (#670 Phase 1): `inject: [{failure, severity, when}]`,
 *           `clear: [{failure, when}]` (or bare id strings). Descend through the SAME
 *           command path a beat's `inject_failures` takes (Hard Rule 7); a refusal is
 *           swallowed with a console warning. See `_checklistFire`
 *           (layers/instructor_layer.js) for the full firing/ordering contract.
 *   pause   OPTIONAL boolean, sibling of `inject`/`clear` (#694) — "for events that the user
 *           does not control... sim pauses" (owner, 2026-09-09). When THIS step's fire lands
 *           (the same tick something in `inject`/`clear` newly fires), the runtime also
 *           requests a service-level pause and marks the step done — the pause itself is the
 *           step's completion condition, in place of `acc`/`saw`/dwell, since sim time is
 *           exactly what a pause stops. Author it on the step that fires the event the player
 *           must SEE happen, not on the narration step before it. One event per step, matching
 *           the owner's own cascade example (polisher / feed pump / turbine as three steps,
 *           not three injects on one). Released by Continue, the checklist's own Rewind, or
 *           Stop — see `ui/app.js` `releaseHold('walkthrough')`.
 *   pause_on_met  OPTIONAL boolean — the same hold as `pause`, taken when the step's Continue
 *           LIGHTS rather than when its event fires: the step grades normally (it must run to
 *           be met), then the clock stops until Continue/Rewind/Stop. For a RAPID watch beat
 *           whose next event would otherwise play out under the old card ("for non rapid
 *           events or events where it waits on user action we wont need to pause the sim",
 *           owner #694 — so rapid ones do). TMI-2 layman pass 4, S-1: steps 2, 4 and 7.
 *   wrong   OPTIONAL {learning, industry} — overrides the generic "wrong action" commentary
 *           (`_wrongActionText`) shown when a follow-mode operator does something the step
 *           didn't ask for. Falls back to a step-generic template when absent.
 *   wait_est_s  OPTIONAL plant-seconds, MEASURED on the typical route — the only thing the
 *           wait line prints as "About N plant-minutes" (the bar counts it down). Without it the
 *           line says the length depends on the plant: `hold` is the replay's dwell and is never
 *           shown as a prediction (TMI-2 layman pass 3, V-1). `wait_est_from: 'cmd'` counts it
 *           from the step's own command instead of from step entry. `false` is the older
 *           spelling of "no estimate", for a step whose duration is
 *           genuinely route-dependent rather than a fixed replay dwell. Deliberately separate
 *           from `wait_hint: false`, which drops the whole hint line (#628, #653 S9).
 *   accs    OPTIONAL array — MULTI-CHECK-OFF (#244 item 8). Entries are either
 *           {p,op,v[,tol],label} (an acceptance like `acc`, graded with the same
 *           debounce) or {cmd,label} (a command the operator must be SEEN to issue —
 *           the 1/M "point plotted" case; family-matched like the step's own `cmd`).
 *           The step completes when ALL entries are met. `label` is the card's line
 *           for that entry. When `accs` is present it REPLACES `acc` (author one or
 *           the other; `acc` remains the common single-check case) — and `run_checklist_pwr2`
 *           §2v reddens if a step authors both, because the `acc` is then never read (#739).
 *   accs[].ask  OPTIONAL per-entry INSTRUCTION (#741, the lettered-substep display). `label` is
 *           the DONE-WHEN — "Load target set to 30 MWe" — which is what the card drew for every
 *           entry; on a step that packs three actions into one line that told the player what
 *           the sim was watching for and never what to DO. `ask` carries the action in the
 *           imperative ("Set LOAD to 30 MWe") and the card then draws BOTH: the ask on the lit
 *           row, the done-when under it. Omit it on an entry that is a consequence rather than
 *           an action — a row reading "3b. Generator at 30 MWe" as if it were an instruction is
 *           the defect in the other direction. NO SI (owner ruling 2026-09-06); `run_style`'s
 *           `checklist_no_si` scans this field.
 *           ⚠ IT IS DISPLAY ONLY — nothing grades on it. Whether the letters are also a SEQUENCE
 *           is `accs_ordered`'s business, below; without that flag they are not, and the array
 *           order is only a drawing order. `pwr_startup` 14 ("press LATCH", then "set LOAD") was the
 *           standing example of an unordered step whose prose implied one; since 2026-09-23 it
 *           carries `accs_ordered`, because the second row cannot be true before the first.
 *   accs[].implied_by  OPTIONAL — the `p` of ANOTHER entry in the same `accs` array whose
 *           own threshold already answers this row. While that entry is met, this one latches
 *           too and is flagged `implied` so the card can say "covered by" instead of pretending
 *           the gauge read the number. *(OWNER RULING, 2026-09-18, option B: keep the INTER
 *           RANGE progress row on `pwr_startup` 9 — step 10 since the 2026-09-23 split — and close
 *           the soft-lock it opened.)*
 *           WHAT IT IS FOR: `accs` is a CONJUNCTION, so a row graded on an instrument the player
 *           can break takes the whole step with it — MEASURED, `set_instrument_failure
 *           {intermediate_range, dead}` publishes 1.0e-11 A against a true 8.3e-3 A and step 9
 *           stayed ungradeable with REACTOR POWER reading 99.6 %.
 *           WHAT IT IS NOT: a fail-open on a broken gauge. Nothing here asks whether the channel
 *           is healthy (nothing in the snapshot could answer — `active_failures` is empty under
 *           an instrument failure); it asks whether a NAMED sibling still asserts the step. So
 *           author it only where the implication is a property of the plant you can quote, and
 *           never on the row that carries the step's real acceptance — a step whose ONLY row is
 *           implied grades nothing at all. Ignored on an `accs_ordered` step, where position is
 *           meaning; `run_checklist_pwr2` §2ad reddens if one is authored there.
 *           ONE DECLARED EXCEPTION to "never on the real acceptance" (the walkthrough that carried it, `pwr_tmi2_incident`, was retired 2026-12-12), step 9 of it, an
 *           OBSERVATIONAL step whose relation row (RCS INVENTORY falling while PRESSURIZER LEVEL
 *           reads full) IS the lesson. A player who opens the AFW valve late watches the whole
 *           drain on step 8, so the row has nothing left to see here — MEASURED, routes `afw_late`:
 *           a 195 plant-min strand without the relief. Its sibling, the -50 °F SUBCOOLING MARGIN
 *           peg, is the plant's own proof the loop boiled down; the card draws the row as covered
 *           (↳), not ✓. The startup INTER RANGE row this field was built for was deleted
 *           2026-09-27, so TMI-2 step 9 is now the only carrier.
 *           TWO CONSTRAINTS ON THE SIBLING, neither of which any gate can enforce and both of
 *           which the one shipped instance satisfies (quality pass, 2026-09-18). (a) NAME A
 *           LATCHING SIBLING, not a `~` band or a `steady`/`stopped` row: those re-grade and can
 *           un-tick, and a latch taken by implication is never given back, so the implied row
 *           would stay ticked after the row that justified it had gone off. (b) DO NOT CHAIN. An
 *           implication resolves against the sibling's state in the same pass, so a row implied
 *           by a row that is ITSELF implied lands one broadcast late; author every `implied_by`
 *           against a row that grades its own predicate.
 *   accs_ordered OPTIONAL boolean, OPT-IN, meaningless without `accs` — THE ENTRIES BECOME
 *           LIVE ONE AT A TIME *(OWNER DIRECTIVE, 2026-09-15: "For the early-plot hole, we could
 *           have instructions for substeps not just one line of instruction then multiple
 *           substeps. We could give a line of instruction per substep. We instruct to pull rods to
 *           a count/however many steps. The next substep says to wait for the startup rate to
 *           stabilize. Once the startup rate hits a predetermined number that step checks off.
 *           Then have another substep to plot the 1/m point.")*. Entry `i` cannot LATCH until
 *           every entry before it is met; a cmd-kind entry is deaf to its command until then, so
 *           pressing Plot point before the counts have settled does nothing at all instead of
 *           banking a stale point (#741's standing hole, measured before the fix: the later entry
 *           latched with the earlier one false). Blocked entries still GRADE — `obs` updates and
 *           a `steady` ring fills from the step's start — only the latch waits. A latch already
 *           taken is NOT given back when a predecessor un-ticks, so a re-grading `steady` row that
 *           goes back off holds the STEP open without erasing work the player really did.
 *           DEFAULT OFF, and that is the whole design: most multi-check-off steps are genuinely
 *           unordered (two valves, either order), and making order the default would soft-lock
 *           every one of them whose author listed the rows by importance. The replay honours it
 *           too — `test/procedures_harness.js` issues an ordered step's cmd entries when their
 *           predecessors come true rather than all at step entry, so the gate drives the route
 *           the player has to take. `run_checklist_pwr2` §2x is the injection pair.
 *   accs[].latch  OPTIONAL boolean — A RE-GRADING ROW (`~`, `steady`, `stopped`) THAT LATCHES ONCE
 *           MET, like a `>` row. For the lettered substep whose tick is a MILESTONE the next substep
 *           is built on, when the next substep's own action would re-grade it: `pwr_startup` 9a
 *           (rods still 60 s) un-ticked on every tap 9b asks for, the active substep fell back to
 *           9a, and auto-speed forced 9a's 1× over the 10× wait 9b asks for — after EVERY tap
 *           (2026-09-23 layman playtest S-1, measured: met 100 -> 000 and the rung 10 -> 1 four
 *           seconds after each tap). LEGAL ONLY ON AN `accs_ordered` STEP, and only where a LATER
 *           row of the same step re-asserts the same hold (same `p` and `op`, `v` at least as
 *           long) without the flag — so the step still cannot COMPLETE unless the hold is true at
 *           the end; the latch only stops the drawn tick and the pacing from going backwards.
 *           `run_checklist_pwr2` §2ak gates both halves.
 *   accs[].mean_s  OPTIONAL seconds, on a latching `>`/`>=`/`<` row — GRADE THE TRAILING MEAN of the
 *           reading over that many plant-seconds, not five raw samples (`InstructorLayer.gradeMean`).
 *           For a noisy tile whose reading IS the target (`pwr_startup` 5a-8a, SOURCE RANGE sigma 4.5 %,
 *           owner selection "Guide, count is the target", 2026-09-26). Live runtime only.
 *   accs[].hl, accs[].hl_watch  OPTIONAL arrays, on a HEAD entry (never a `cont` row) — THE
 *           SUBSTEP'S OWN HIGHLIGHTS *(OWNER, 2026-09-27, #809 item 14: "highlighs should be per
 *           substep, not the whole step.")*. Same vocabulary and meaning as the step's `hl` /
 *           `hl_watch`. While this substep is the active one (ui/app.js `cklActiveAccsHead`) and it
 *           authors EITHER list, the board lights ONLY these two lists (plus the derived cards); a
 *           substep with neither, or no active substep, falls back to the step's lists. A button
 *           belongs to the substep that asks for it. Every label must also be in the step's `hl` or
 *           `hl_watch` (the hover preview and the step-level checks read those), the two lists must be
 *           disjoint and resolve to distinct elements, and a substep `hl` needs a step that asks for a
 *           press — `run_manual_controls` gates all four. Replaces `accs[].hl_active` (#807 review
 *           item 4, retired 2026-09-27), whose one user, `pwr_cooldown` 11c, is now 11c's own `hl`.
 *   accs[].hl_when  OPTIONAL {p,op,v} or an array of them (all must hold, #824), on a HEAD entry with its own `hl` — THE PRESS WAITS FOR ITS CUE
 *           (#809 layman pass 14 S-3, 2026-09-28). The substep's `hl` pulse stays dark until the
 *           predicate reads true (graded like a row: the instrument first), then LATCHES for that
 *           substep; its `hl_watch` is lit throughout. Display only: it grades nothing and gates no
 *           press. `pwr_startup` 5b-8b: "Wait for STARTUP RATE to read +0.03 or less, then press
 *           1/M PLOT" pulsed the opener 1.5 (7b) to 6 (8b) plant-minutes before the rate got there.
 *   accs[].cont  OPTIONAL boolean — ANOTHER CHECK-OFF OF THE PRECEDING (HEAD) ENTRY, not a
 *           substep of its own (the walkthrough-step-format project, `Blueprint/walkthrough_
 *           steps/02_mode3_to_mode1.md`: one lettered substep, more than one `()` row —
 *           e.g. "plot the point, THEN read the panel's printed prediction"). It draws — still
 *           graded, still its own ✓/○ and done-when — but carries NO letter and NO `ask`: it is
 *           found by walking back from it to the nearest entry that is not `cont`, and that HEAD
 *           entry is what owns the letter, the `ask`, and the three fields below. A one-substep
 *           step with two `cont` check-offs is still ONE part for the letter-suppression rule
 *           (`visN > 1`) — three `accs` rows, one letter's worth of substep.
 *   accs[].note  OPTIONAL string — THE SUBSTEP'S OWN NOTE, on its HEAD entry (never on a `cont`
 *           row — the head already carries it). Draws under the `ask`/done-when, same box as the
 *           step-level `note` in spirit but its own class (`.ckl-crit-note` in ui/shell.css) —
 *           the step-level `note` stays whatever it was; a step built entirely from per-substep
 *           notes simply authors none, and the renderer does not draw an empty one.
 *           Undyed on purpose: it takes whatever colour its row already has (live cobalt, met
 *           green, or the muted grey a not-yet-live `accs_ordered` row wears), so a substep the
 *           sequencer has not reached yet still shows its note — #756's "seeing what is coming"
 *           — quietly, with no second waiting-state style to invent. NO SI (owner ruling
 *           2026-09-06); `run_style`'s `checklist_no_si` scans this field.
 *   accs[].wait_speed  OPTIONAL number, on a HEAD entry — THE SUBSTEP'S OWN RUNG, same snap-to-
 *           the-ladder semantics as the step-level `wait_speed` above, but scoped to whichever
 *           substep is ACTIVE: the one holding the first unmet VISIBLE row (on an `accs_ordered`
 *           step that is exactly the blocking row; on an unordered step, the earliest row still
 *           open). While that substep is active its `wait_speed` WINS over the step's own; once
 *           every row is met, or while the plant is between substeps, the step-level `wait_speed`
 *           (or the 30 s/`hold` rule) takes back over. Absent on every entry ⇒ byte-identical to
 *           a pool that has never seen this field. `ui/app.js` `cklAccsHeadRung`/`cklRungFor`.
 *   accs[].speed_text  OPTIONAL string, on a HEAD entry — THE PROSE for the "Suggested time
 *           warp" line when a bare rung does not say enough (the 9b tap-and-wait substep: "10×
 *           while you wait; back to 1× before every tap"). The card draws "Suggested time warp:
 *           <speed_text, or the snapped wait_speed as N×>" under the substep's note; a substep
 *           with neither field draws no line at all. NO SI (owner ruling 2026-09-06); scanned by
 *           `checklist_no_si` the same way `note` is.
 *   accs[].act_first  OPTIONAL true, on a HEAD entry with a `wait_speed` above 1 — THE SUBSTEP
 *           OPENS ON A PRESS of the step's `cmd` family that an EARLIER substep already sent
 *           (startup 9b's first tap, after 9a's hold), so the step-level "speed the wait, not the
 *           action" hold (`cklActionPending`) is already spent. Auto holds 1× until a press of
 *           that family lands while this head is active (instructor `cmd_head`), then applies the
 *           rung. Opt-in, because a later substep that is a pure wait must not be held.
 *   wait_hint OPTIONAL string — rendered as a time-acceleration suggestion on long
 *           steps (#244 M5→3 item 5). Prose only; harnesses ignore it. `false` drops the
 *           generated ⏩ line entirely (#653 S9).
 *   wait_speed OPTIONAL number — THE RUNG THIS STEP IS PLAYED AT (#796), overriding the
 *           30 s rule `RD.CklSpeedHint` derives from `hold`. Since the walkthrough now sets
 *           the speed control itself (ui/app.js `syncCklAutoSpeed`), a step whose safe rung
 *           is NOT the smallest one that clears its dwell in 30 s has to be able to say so —
 *           pwr_startup steps 9 and 10 were the case (10 and 11 since the 2026-09-23 split),
 *           at a measured 10× and 5× against the rule's 60×. It decides the CLOCK only; `wait_hint` still decides the LINE, so a
 *           step may set the rung and keep its own note as the only sentence about it.
 *           Snapped DOWN to a real ladder rung by app.js — the number is a ceiling.
 *           Harnesses ignore it (the replay drives its own dwell).
 *           **DERIVE N, DO NOT PICK IT: `node tools/glance_rung.js <procedure_id> <step>`.**
 *           It reports #753's yardstick — the worst REACTOR POWER change inside one 2.5 s
 *           glance at each rung — over the window auto actually accelerates, plus the wall
 *           clock of any rod pull the step asks for. Picking a rung by eye is the HR12
 *           failure, and #653 S-9 is the record of what it costs.
 *   wait_first OPTIONAL boolean — PACE THE STEP FROM ENTRY. A step with a `cmd` is held at 1x until the
 *           instructor sees that command's family (`cklActionPending`, ui/app.js: "speed the wait, not the
 *           action"); this opts a step out, for one whose wait comes before its press (retired `pwr_tmi2_incident` 9)
 *           or whose action is a tap that is one step at any rung on a steady plant (`pwr_startup` 12, #825).
 *   moving_speed OPTIONAL number, `pwr_startup` 7 and 8 and `pwr_hold_power` 2-5 (#932: the player holds INSERT
 *           for 10 steps on a 60x clock, 48 steps a wall-second without it) — THE RUNG WHILE THE CONTROL BANK IS MOVING
 *           *(OWNER RULING, 2026-09-28, option D: "In step 8 5x while the rods move.")*. Auto plays
 *           this rung while the control rod group reports `moving` NOW, and the step's own rung
 *           (`wait_speed`) the moment it stops — not merely once the rods have moved, which is what
 *           `cmd_seen` already tells auto. Step 8's stop is 205, the last point before criticality;
 *           MED is 0.8 steps a plant-second, so a hold let go half a wall-second late lands 4 steps
 *           past it at 10× and 2 at 5×. Steps 5 and 6 stay at 10× (his 2026-09-25 ruling); step 7 took the 5× rung
 *           when his 2026-12-23 ruling put its rods back at MED. Named steps only: not a general rule.
 *   overtaken OPTIONAL {p,op,v[,tol],text[,industry]} — the plant condition under which
 *           this step NO LONGER APPLIES (#641): graded like `acc` while the step is active,
 *           and when it holds the live checklist checks the step off as 'overtaken', posts
 *           `text` as the instructor's comment and moves on. For a step whose evidence the
 *           plant can make impossible — the 1/M plot once the source range de-energizes.
 *           Replay-side it is ignored: the replay drives the step as authored.
 *   clear_1m (procedure-level) OPTIONAL true — starting this walkthrough CLEARS the 1/M table, the
 *           grader's and (through `one_over_m.gen` in the snapshot) the panel's, because its first
 *           plot is a fresh baseline (`pwr_startup`, layman pass 8 S-1). `run_oneoverm` §2c gates it.
 *   next    (procedure-level) OPTIONAL id of the chain's next checklist — the
 *           completion card offers "Next: <title> ▸ Start" (#244 the round trip).
 *   ramp    [{action, arg, points:[…]}] — a setpoint WALKED along a polyline across
 *           `hold` instead of stepped once: the operator holding the ▼ on a setpoint
 *           box, not typing one number (#310, first used by PWR-N15's cooldown legs).
 *           When present the step's `cmd` is NOT issued — `cmd` stays as the
 *           REPRESENTATIVE action the instructor watches for, and the ramp is what
 *           drives the plant. Replay-side only: the live checklist never issues `cmd`
 *           either (ui/app.js renders text + highlights and grades off `acc`), so a
 *           ramp costs the UI nothing. Both procedure gates implement it.
 *   replay_then OPTIONAL {after_acc, cmd} — REPLAY-ONLY (2026-09-24, `pwr_startup` 9a): a second
 *           command `test/procedures_harness.js` issues ONCE, on the first tick `accs[after_acc]`
 *           has been met inside the hold — the player's next action after a milestone, which a
 *           single step-entry `cmd` cannot express. The live checklist and the instructor never
 *           read it (like `cmd` and `ramp`); the harness adds a "replay_then issued inside the
 *           hold" check so a route that never reaches the milestone reddens.
 *           A cmd-kind `after_acc` row counts as met once the replay has issued it, so
 *           `after_acc: 0` on a step whose `cmd` is the row's own command means "one tick after"
 *           (`pwr_raise_power` 4-8, load first, 2026-09-24).
 *           `when: {p, op, v}` in place of `after_acc` (2026-09-25, `pwr_cooldown` 11): issue it on
 *           the first tick that predicate holds — a card's CONDITIONAL press, replayed.
 *   accs[].below_1m OPTIONAL number N, on a `stopped` row over the control bank (`pwr_startup` 9a,
 *           2026-09-24) — the row ALSO needs the reading at or below the prediction the 1/M panel
 *           PRINTS, minus N (`InstructorLayer.applyBelow1m`, the table is RD.OneOverMCore's). No
 *           prediction printed ⇒ the row grades on its own op and flags `no_1m`, and the card
 *           says so; a reading already past the mark draws a "Past the mark" line (ui/app.js).
 *           No shipped row uses it since 2026-09-26-develop-k (9a moved to `reach_1m`).
 *   accs[].reach_1m OPTIONAL number N (`pwr_startup` 9a, 2026-09-26-develop-k) — the opposite
 *           claim: with a prediction printed the row is met the broadcast the reading is at or
 *           above the prediction minus N, REPLACING its own op (no stillness, no debounce —
 *           `InstructorLayer.applyReach1m`). No prediction ⇒ its own op and `no_1m`, as above.
 *   accs[].ask_1m OPTIONAL string — the `ask` with the printed 1/M prediction written in as a number:
 *           {pred} = the prediction, {stop} = prediction minus `reach_1m` (rounded down). Drawn
 *           only on a `reach_1m` or `show_1m` row while a prediction is printed (ui/app.js
 *           cklAskText); otherwise the plain `ask`, which must stand without the number.
 *   accs[].show_1m OPTIONAL true (`pwr_startup` 11b, 2026-11-06-develop-a) — DISPLAY ONLY: the
 *           runtime publishes the printed prediction as the row's `pred_1m` so `ask_1m` can name it
 *           ({pred} only); the row grades on its own op and never flags `no_1m`.
 *   accs[].release_tol OPTIONAL (`pwr_startup` 11b, #969): on a `~` row, the wider half-band the reading must leave before a
 *           TICKED row un-ticks. It ticks on `tol`. MEASURE it: the level's noise past the edge, and no more.
 *   accs[].still_s OPTIONAL seconds (`pwr_startup` 9b, develop-k) — the row ALSO needs the
 *           control bank unmoved that long (`InstructorLayer.applyStill`). Use it instead of a
 *           hidden ordered `stopped` row in front: that row locks (mutes) the drawn row behind it
 *           and every tap re-locks it; `still_s` delays only the tick.
 *   accs[].strand OPTIONAL {p, op, v, rewind_to, text, industry} (#965) — THE PLANT HAS GONE WHERE THIS ROW CAN NEVER
 *           BE MET. While the row is unmet and the condition holds (ACC_STABLE_N gradings, live), the card draws a
 *           caution banner and the instructor says it; NOTHING latches and the step does not move (the opposite of
 *           `overtaken`). `rewind_to` is the 1-based step to go back to; `{rewind}` in the text is replaced with the
 *           press count read off the rewind ring ("Press Rewind step twice to go back to the start of step 8."), or the
 *           exit line when Rewind cannot reach it. The routes harness counts a strand with this notice lit as named.
 *   accs[].hold_s OPTIONAL seconds (`pwr_raise_power` 4-9, 2026-12-14-develop-l) — the row's OWN
 *           reading must meet it continuously that long (`InstructorLayer.applyHold`): a band
 *           HELD, not touched. A broadcast gap over hold_s / 4 or a Rewind restarts the count, and so
 *           does a spell out of band past HOLD_GRACE_S (2 plant-s); a shorter one is readout noise (2026-12-19).
 *   NOTHING ELSE IS A STEP FIELD. `target` and `control` are the two-column lines above;
 *           `next`, `guard`, `precond`, `outcome`, `outcome_guard`, `prereq`, `cautions`,
 *           `from`, `category`, `manual_ref` and `narrative` are PROCEDURE-level, not per step.
 * guard: { never_melted, never:[{p,op,v}] } checked across the whole run.
 * precond: [{p, op, v, tol, text}] — ENTRY conditions (#395), the machine-checkable
 *   layer under the `prereq` prose: graded live, instrument-first, by the Instructor
 *   while a checklist runs (layers/instructor_layer.js _stepChecklist). Unmet rows
 *   WARN — a banner in the checklist panel plus one instructor comment — and NEVER
 *   block *(OWNER RULING, 2026-08-06: selected "Warn, never block" from three
 *   options put to him — a selection, not verbatim words)*. Distinct from `guard`
 *   (a whole-run invariant) and from `from:` (a harness/reset input, not a check).
 *   `text` is the banner's human line; verdicts ship in the snapshot, prose here.
 * op ∈ >,<,>=,<=,~ (~ within tol of v), and the two BAGGED ops `steady` and `stopped`.
 *   `stopped` — {p, op:'stopped', v:<seconds of no motion>} — "this CONTROL has not moved for
 *   `v` seconds" *(OWNER RULING, 2026-09-17; #761)*. Exact, not inferred: the bag remembers the
 *   last reading and the sim time it changed, and any change at all restarts the clock — there is
 *   deliberately no tolerance, because a tolerance turns a slow ramp into a parked control. LEGAL
 *   ONLY ON A CONTROL-CLASS PARAM (`InstructorLayer.isControlParam`: the rod banks, the flat
 *   `control_state` lineup fields, the operator's trip blocks), because it compares readings for
 *   EQUALITY and only those channels are exact; on a noisy gauge it would read false for ever.
 *   Use `steady` for "this INDICATION has settled". Same `acc`/`accs`-only rule, same re-grading
 *   (a hold claim), and `v` doubles as a minimum dwell from step entry. `run_checklist_pwr2`
 *   §2aa gates both halves. The evaluator is `InstructorLayer.gradeStopped`.
 *   `steady` — {p, op:'steady', v:<fractional drift>, window:<trailing seconds>} — "this
 *   indication has STOPPED MOVING" *(OWNER RULING, 2026-09-15; #755)*. The reading is sampled
 *   into a trailing ring and the mean of the window's older half is compared with the mean of
 *   its newer half; it holds when the relative difference is at or under `v`. The window must be
 *   fully covered before it can hold at all and the ring resets when the step changes, so the
 *   window is also a MINIMUM DWELL — a step carrying one cannot complete inside `window`
 *   seconds. It RE-GRADES rather than latching, like `~`, because "steady" is a hold claim.
 *   `v` is RELATIVE to the window mean (the channel it was built for spans decades); an author
 *   wanting an absolute band wants `~`. LEGAL IN `acc` AND `accs` ONLY — those are the two that
 *   own a per-step state bag; `run_checklist_pwr2` §2w reddens on one authored into `saw`,
 *   `overtaken`, `precond` or a `when` gate rather than letting it read false for ever. The
 *   evaluator is `InstructorLayer.gradeSteady` and BOTH the live runtime and the replay harness
 *   call that one static — see its header for why the halves are averaged.
 */
;(function (RD) {
  'use strict';

  // Reusable observation step (no command). `hl` = control/indication labels the UI
  // glows when the step is hovered in the live checklist (ui/app.js glowLabels).
  // `why` is the expandable details paragraph (#607 item 5); `past` is the catch-up
  // predicate (#607 item 7) — skip this confirm when the plant has already left it.
  /* THE 1/M STEPS ARE OVERTAKEN WHEN THE SOURCE RANGE GOES OFF (#641, owner playtest 2026-09-05).
   * Since OWNER RULING 2026-09-26 "B" the channel goes off ONLY when the player blocks SR HIGH FLUX
   * at P-6 (the block removes the detector high voltage — pwr2_true_state `sr_energized`); the
   * #598-item-7 self-switch-off at 1e5 cps this comment used to describe is gone, and an unblocked
   * SR at 1e5 cps now TRIPS the reactor. The plot tool refuses the press once the channel is off
   * and sends nothing, so a `plot_1m_point` entry can never latch again. One object, shared by
   * all six plot steps, so the wording cannot drift between them. `sr_energized` is a boolean
   * on the wire and `false < 1` is the same test the leg's own confirmation step uses. */
  /* #965 — the boiling-loop thresholds the heatup's `strand` rows and 8e's margin row share. STRAND_SAT_C 0.83 degC
   * (1.5 degF): the SUBCOOLING MARGIN tile reads near 0 on a saturated loop (MEASURED 0.0 on the player's route once
   * boiling began; 0.9 degF at the first boiling sample). STRAND_8E_SUBCOOL_C 11.11 degC (20 degF): a margin a
   * heater-pressurised loop clears at 665 psi by a wide gap (MEASURED, see the 8e row). */
  var STRAND_SAT_C = 0.83;
  var STRAND_8E_SUBCOOL_C = 11.11;
  var SR_OVERTAKEN = {
    p: 'sr_energized', op: '<', v: 1,
    /* 2026-09-27-develop-a: the channel no longer secures itself (OWNER RULING 2026-09-26 "B", the manual
     * P-6 block); it goes off only when the player blocks SR HIGH FLUX, which step 9 asks for after the last
     * point. Reached here only by a block taken early (P-6 is met near control rod 198, during step 8). */
    label: 'too late to plot: SOURCE RANGE is off, its trip was blocked',
    text: 'This point is skipped. SOURCE RANGE is switched off because SR HIGH FLUX was blocked, so no more 1/M points can be plotted. Stop withdrawing the rods and go on.',
    industry: 'SOURCE RANGE DE-ENERGIZED (SR HIGH FLUX BLOCKED) — 1/M APPROACH SKIPPED. Remaining plot steps skipped. Hold rods.',
  };

  function obs(text, acc, note, hl, why, past, hlWatch, extra) {
    var s = { text: text, acc: acc || null, note: note || null, hl: hl || null };
    if (why) s.why = why;
    if (past) s.past = past;
    if (hlWatch) s.hl_watch = hlWatch;   // #685 — "watch this", steady dashed ring
    // any remaining step field, so an `obs` step is not barred from one by arity (#653 S-3b).
    if (extra) for (var k in extra) s[k] = extra[k];
    return s;
  }

  /* ---- PWR2 — THE SHIPPED PLANT'S OWN POOL (#244/#526, 2026-08-31) --------------------
   * Authored AGAINST PWR2 and measured on it (HR12: every number below is from a full-stack
   * ride on `RD.SimulationService` selectPlant('pwr2', …), 2026-08-31 — the ride record is
   * the #244 issue comment + TUNING_LOG). NOT a copy of the retired pwr pool (deleted 2026-12-11): the two plants differed
   * in the load-bearing places —
   *   · the control bank is 0..627 steps (the SOURCED four-bank overlap scale, WTSM 8.1
   *     §8.1.5.4; differential 4.15 min / 6.49 mean / 8.82 peak pcm/step, inside the
 *     sourced 4-12 band), so the whole 1/M ladder re-derives (#602 phase 2);
   *   · the shell REFUSES connect_grid / set_load_mode / set_steam_demand /
   *     set_sr_detector — dispatch is `set_load_target`, reconnection is reset_rps +
   *     latch_turbine + set_load_target, and the SR channel auto-energizes (#529);
   *   · SG level AUTO is `set_feed_coupled` (the internal three-element controller), not a
   *     kernel channel — the kernel carries only boron_conc + afw_level;
   *   · the Pressure SP dial floors at the sourced 1700 psig board span, so the cooldown's
   *     low-pressure leg is heaters-0 + aux spray, not a dialed setpoint;
   *   · the accumulator valve carries a 1600 psig administrative power lock (TS Bases
   *     B 3.5.1), which times BOTH directions' accumulator steps.
   * Chain: each entry
   * names `next`, so the finished-card handoff walks Mode 5 → full power → Mode 5. */
  var PWR2 = [
    {
      id: 'pwr_heatup', category: 'startup', manual_ref: 'PWR-N01', trip_ok: 2, next: 'pwr_startup',
      title: 'Mode 5, Cold Shutdown → Mode 3, Hot Standby — plant heatup (pump heat)',
      purpose: 'Take the plant from Mode 5, Cold Shutdown to Mode 3, Hot Standby using the heat of the reactor coolant pumps alone. The reactor stays shut down the whole way. About 8 plant-hours.',
      from: 'cold_shutdown',
      prereq: ['Plant in Mode 5, Cold Shutdown: AVG COOLANT TEMPERATURE below 200 °F, PRIMARY PRESSURE below 725 psi, reactor shut down, residual heat removal (RHR) running (auto-checked).', 'Reactor coolant pumps stopped and ready to start. They are the heat source.'],
      precond: [
        { p: 'tavg_c', op: '<', v: 95, text: 'Plant cold: AVG COOLANT TEMPERATURE below 200 °F' },
        { p: 'pressure_mpa', op: '<', v: 5, text: 'Depressurized: PRIMARY PRESSURE below 725 psi' },
        { p: 'power_pct', op: '<', v: 1, text: 'Reactor shut down: REACTOR POWER 0 %' },
      ],
      steps: [
        /* ONE STEP, NOT TWO: THE COLD-STATE CHECKS ARE ROWS OF THE PUMP START (#823) *(OWNER RULING,
         * 2026-11-02: "I think folding step 1 into 2 might be the best option so the player can still
         * see the checks of step 1.")*. Until then step 1 was "Confirm the plant is cold and shut
         * down." with these four rows and no action: all four tick within 3 s of the start and the
         * panel read "Step done — press Continue." 48 of 178 public sessions that started this leg
         * (27 %) never got past it (live telemetry 2026-09-16 -> 2026-11-02, TUNING_LOG
         * 2026-11-02-develop-a). The leg is 16 steps from here; EVERY "step N" of this leg in a
         * comment dated before 2026-11-02 is the 17-step numbering (old step N = step N-1 now).
         *
         * ROW ORDER: the four checks first (1a-1d, their old letters kept), the press last (1e). The
         * checks are true on arrival and tick in the first seconds, so the active substep is the press
         * by the time anyone reads the card; read top to bottom it is "pumps OFF, then press ON", never
         * the reverse. Unordered: every row is `<`/`>`, so each LATCHES on its own (_gradeAccs) and the
         * pump heat that follows cannot un-tick 1a. Continue lights only when 1e latches.
         *
         * `past` KEEPS ONLY THE PUMP CLAUSE. The old confirm step's catch-up also skipped on the
         * shutdown bank out or Mode 4 and hotter; on THIS step those would skip the pump start itself,
         * and a heatup with no pumps never heats. Pumps already running = the step's action is done. */
        /* ⚠ "RCP FLOW OFF", NOT the owner's "Reactor Coolant Pump (RCP) FLOW OFF" — THE ONE
         * CLAUSE OF HIS #755 EDIT NOT TAKEN, and it is flagged on the issue rather than silently
         * dropped. His spelled-out form is 23 words against `run_style`'s W2 cap of 20 (scored
         * since #692), and the pool's form is exactly 20. Relaxing W2 to fit one step would
         * quieten a gate to take a wording; the `why` that carried his spelled-out
         * "Residual Heat Removal (RHR)" gloss was cut by the #819 subtext ruling (2026-10-02,
         * Background is no longer drawn). If he wants the full spelling, W2's cap is what moves, by his ruling. */
        /* THE SHORT FORM (`do`, `alarm`, `tick`; see RD.CklShort at the end of this file; owner, 2026-12-24). The rows, their order and every
         * threshold are the old ones. "8d" and the like in the comments below count the rows of `accs`; the card draws no letters. */
        { text: 'Start the reactor coolant pumps.',
          do: [{ t: 'Check AVG COOLANT TEMPERATURE reads below 200 °F.', rows: [0] },
               { t: 'Check PRIMARY PRESSURE reads below 725 psi.', rows: [1] },
               { t: 'Check OFF is lit on the RCP FLOW card.', rows: [2] },
               { t: 'Check CONTROL and SHUTDOWN ROD POSITION both read 0 of 627.', rows: [3, 4] },
               { t: 'Press ON beside the reactor coolant pump (above RCP FLOW).', rows: [5] }],
          why: 'In Cold Shutdown (Mode 5) the water is far below boiling and pressure is low. The fuel still gives off a little heat, and the Residual Heat Removal (RHR) system carries it away. Both rod banks are fully in, so the reactor itself makes almost no heat. The pumps warm the plant instead: their work ends up in the water as friction heat, enough to warm the whole plant. Real crews heat up this way, with the reactor shut down the whole time.',
          control: 'RCP ON/OFF', target: 'RCP FLOW above 90 %',
          predicts_alarms: ['subcooling_low'], aim: 'The reactor stays shut down, so the pumps are what heat the plant.',
          wait_speed: 1, speed_text: true,
          cmd: { action: 'set_rcp', running: true }, hold: 30,
          past: [{ p: 'pump_flow_pct', op: '>', v: 90 }],
          /* FOUR BOARD CHECKS REPLACE "Plant in Mode 5, Cold Shutdown" (2026-09-25, phase 2 of the
           * what / why / how restyle; the `plant_mode ~ 5` row is retired the way `02` step 17
           * retired its `plant_mode ~ 1`). Each row grades the channel its tile DRAWS, at the floor
           * of the tile's render band: AVG COOLANT TEMPERATURE and PRIMARY PRESSURE draw whole
           * degF / psi (`digits: 0`), so "below 200 °F" is every value under 199.5 degF (93.05 degC)
           * and "below 725 psi" every value under 724.5 psi (4.995 MPa). 725 psi is the leg's own
           * `precond` (pressure_mpa < 5), and it admits both arrivals the reword record names: the
           * preset at 363 psi and a plant cooled down by `pwr_cooldown`. RCP FLOW's tile is a
           * number (natural circulation reads about 4 % with the pumps stopped), so "reads OFF" is
           * the card's OFF lamp, whose source is `rcp_running` (pwr_board_wiring `imrsjy59pnu`).
           * The rod tiles draw integer steps. Measured on each route: see the step file's Notes. */
          /* HIGHLIGHTS PER SUBSTEP (#809 item 14): each check rings its own tile while it is the active
           * row; 1e pulses ON. The step's own lists are the superset the hover preview draws. */
          /* OFF-PRESET STARTS (#823 critic round 1): the manual's Walkthrough button starts this leg on the plant as it
           * stands. The old confirm step's `past` skipped it on Mode < 5 or the shutdown bank out; here those clauses
           * would skip the pump start, so 1a, 1b and the shutdown-bank row each stand down on their OWN negation instead
           * (row-level `overtaken`, 5-grading debounce). On the preset and the round trip every row latches as itself at
           * +0.3 plant-s, so the relief never fires there (MEASURED, step file #823 record). Labels AGENT-DRAFTED. */
          accs: [{ p: 'tavg_c', op: '<', v: 93.05, hl_watch: ['Tavg'],
                   overtaken: { p: 'tavg_c', op: '>=', v: 93.05, label: 'the plant was already above 200 °F' },
                   tick: 'AVG COOLANT TEMPERATURE below 200 °F',
                   label: 'AVG COOLANT TEMPERATURE below 200 °F' },
                 { p: 'pressure_mpa', op: '<', v: 4.995, hl_watch: ['Primary Pressure'],
                   overtaken: { p: 'pressure_mpa', op: '>=', v: 4.995, label: 'PRIMARY PRESSURE was already above 725 psi' },
                   tick: 'PRIMARY PRESSURE below 725 psi',
                   label: 'PRIMARY PRESSURE below 725 psi' },
                 /* 1c IS THE ONE ROW THE STEP'S OWN ACTION MAKES FALSE: pressing ON lights ON and puts
                  * OFF out. On arrival it latches in the first broadcasts, before any press (MEASURED:
                  * see the step file's #823 record), and a latched row is never re-graded. `overtaken`
                  * covers the player who presses ON before it has latched: the row then stands down
                  * as overtaken (the pumps were started, so "they are stopped" no longer applies)
                  * instead of holding the step open for ever against a pump that is running. */
                 { p: 'rcp_running', op: '<', v: 1, hl_watch: ['RCP ON/OFF'],
                   overtaken: { p: 'rcp_running', op: '>=', v: 1, label: 'the pumps were started before OFF was read' },   /* AGENT-DRAFTED (#823) */
                   tick: 'OFF lit on the RCP FLOW card',
                   label: 'OFF lit on the RCP FLOW card: the pumps are stopped' },
                 { p: 'control_bank_steps', op: '<', v: 1, hl_watch: ['Control Rod Position', 'Shutdown Rod Position'],
                   tick: 'CONTROL ROD POSITION 0 of 627',
                   label: 'CONTROL ROD POSITION 0 of 627' },
                 { cont: true, p: 'shutdown_bank_steps', op: '<', v: 1,
                   overtaken: { p: 'shutdown_bank_steps', op: '>=', v: 1, label: 'the shutdown bank was already out' },
                   tick: 'SHUTDOWN ROD POSITION 0 of 627', label: 'SHUTDOWN ROD POSITION 0 of 627' },
                 { p: 'pump_flow_pct', op: '>', v: 90, hl: ['RCP — On'], hl_watch: ['RCP ON/OFF'],
                   tick: 'RCP FLOW above 90 %',
                   /* LAYMAN PASS 6 (2026-09-26, AGENT-DRAFTED) S-2: MEASURED on the chain with the
                    * cooldown's spray shut late (19 psia at the seam): Tavg 194 -> 203 degF, SUBCOOLING
                    * MARGIN 25.1 degF by old step 8 (step 7 since #823); the reviewer, at 17-18 psi, got
                    * the alarm. From 50 psia the same steps hold 83 degF; from 240 psia (the fixed
                    * cooldown) 198 degF. */
                   note: 'If PRIMARY PRESSURE reads under about 25 psi, you may see an alarm: Low Subcooling Margin. Water boils more easily at low pressure. This is normal, and the heaters in step 8 clear it.',
                   label: 'RCP FLOW above 90 %' }],
          /* NOT THE PUMP ITSELF — THE CARD AND THE ON BUTTON *(OWNER, 2026-09-14, #755 item 6:
           * "mode 5->3 step 2 shouldn't highlight the pump itself. it should highlight the pump
           * card and the on button")*. `hl_watch` carried 'Reactor Coolant Pumps (RCP)', which
           * resolves to `imrobpq4a70` — the pump ART on the schematic, i.e. exactly the element
           * he does not want ringed. It is dropped rather than replaced: the board's vocabulary
           * has no separate key for the ON button, because ON/OFF and the RCP FLOW readout live
           * in ONE element — 'RCP Run/Stop' and 'RCP ON/OFF' both resolve to `imrsjyqoq6t`, the
           * card — so the `hl` ring already covers the card and its ON button, and a second
           * label on the same id would draw two rings on one element and redden
           * run_manual_controls' overlap check. */
          /* #807 item 3: the ON button pulses and the card around it takes the steady ring, the
           * split the owner asked for on steps 7 and 8. 'RCP — On' is the button's own key.
           * 'Primary Pressure', not 'Plant Pressure' — both resolve to `ims2immsvn6`, but the
           * board engraves PRIMARY PRESSURE (#744 template pass). */
          hl: ['RCP — On'],
          hl_watch: ['RCP ON/OFF', 'Tavg', 'Primary Pressure', 'Residual Heat Removal (RHR)',
                     'Control Rod Position', 'Shutdown Rod Position'] },
        /* ONE CLICK, NOT A HOLD *(OWNER, 2026-09-03, #619 item 9: "you dont need to hold
         * withdraw. its set to go automatically on a click")*. Verified at the control:
         * `toggleLatchRod` (pwr_board_wiring.js:3585) issues `rod_start` and latches, and
         * `clearLatchIfDone` (:3598) issues `rod_stop` when the bank reaches its limit. The
         * text said "hold WITHDRAW", which is the retired board's momentary button. */
        { text: 'Withdraw the shutdown bank all the way out. The boron in the water keeps the reactor shut down.',
          do: [{ t: 'SCRAM reads SCRAMMED. Press it once to reset it.', rows: [0], fix: true, until: { p: 'scrammed', op: '<', v: 1 } },
               { t: 'Press FAST (ROD CONTROL card), then press WITHDRAW under SHUTDOWN once. A second press stops it.', rows: [0] },
               { t: 'Wait for SHUTDOWN ROD POSITION to read 615 or more of 627.', rows: [1] }],
        why: 'The shutdown bank is not used to adjust power. It stays fully out while the plant runs, so a trip (SCRAM, a fast shutdown) can drop it in and stop the reactor. The control bank adjusts power, along with boron, a chemical in the water that absorbs neutrons.',
          /* "about 9 plant-minutes" is MEASURED, not scaled (#668): 627 steps at the sourced
           * fast drive of 72 steps/min is 522.5 s = 8.7 min, verified on the engine at 71.99
           * steps/min. It read "about 10" against the pre-#668 drive's 595.4 s. */
          aim: 'The shutdown bank is a group of rods kept ready to shut the reactor down. It comes out first and stays out.',
          control: 'Shutdown Bank', target: 'SHUTDOWN ROD POSITION 627 of 627',
          cmd: { action: 'rod_nudge', group_id: 'shutdown_rods', steps: 627, speed: 'fast' }, hold: 660, wait_hint: false,
          /* CHECKED OFF ON THE BANK, NOT ON REACTIVITY *(OWNER, 2026-09-02 playtest / #607 item 4:
           * "the step should key on the rod position not reactivity")*. `>= 98 %` rather than
           * 100: a hold that lands one step short of the stop still did the action.
           *
           * ⚠ A DELIBERATE EXCEPTION to the rule the startup leg now follows — do not "fix" it to
           * an instrument cue (#618, owner-ruled 2026-09-03). The startup's 1/CR ladder dropped its
           * rod-position targets because the sourced procedure steers the approach to criticality on
           * the nuclear instruments; a FULL-WITHDRAWAL VERIFICATION is the opposite case and is
           * position-based in the source too. WTSM 19.0 (ML11223A342) Appendix 19-1 step 7:
           * "Verify all shutdown banks are fully withdrawn within 15 minutes of withdrawing control
           * banks." There is no instrument that tells you a bank is all the way out. */
          /* GRADED IN STEPS, NOT PERCENT — THE UNIT THE NAMED TILE PRINTS (#744). The owner's own
           * hand-edit of this step writes the done-when as "SHUTDOWN ROD POSITION = 627 steps";
           * `shutdown_bank_pct` rendered it "SHUTDOWN ROD POSITION ≥ 98 %", against a readout
           * that prints steps over a step denominator and never a percentage. Same param family,
           * same field on the same rod group (`ROD_PARAMS`, layers/instructor_layer.js) — only
           * the unit the player reads changes, so #607 item 4's position-not-reactivity ruling
           * above is untouched.
           *
           * 615 IS THE SAME THRESHOLD, NOT A NEW ONE: `steps` is rounded to an integer by the
           * shell, so `pct >= 98` of a 627-step bank is `steps >= 614.46`, i.e. `>= 615` exactly.
           * ⚠ It is the one place in this step that types a number derived from the bank size; if
           * the bank ever moves off 627, re-derive it here. `run_reactivity` pins `max_steps ===
           * 627` on both engines, so that change cannot land quietly. */
          /* TWO SUBSTEPS (2026-09-24, wt-heatup): the PRESS (3a, 1x) and the RUN (3b, 60x, the
           * rung the 30 s rule gave this step's `hold: 660` before the split). 3a's row is new and
           * MEASURED on the live checklist, full stack: 0 at step entry on both routes, ticks on
           * the first step the bank moves. Unordered on purpose — both rows latch (`>`/`>=`), and
           * 3b cannot be true before 3a, so there is nothing to sequence and nothing to strand. */
          accs: [{ p: 'shutdown_bank_steps', op: '>', v: 0,
                   hl: ['Rod Speed — Fast', 'Shutdown Bank — Withdraw'], hl_watch: ['Shutdown Rod Position'],
                   tick: 'SHUTDOWN ROD POSITION counting up',
                   /* THE LATCHED-TRIP LINE (2026-09-25, AGENT-DRAFTED, layman pass 5 S-1): a heatup
                    * entered from the cooldown's end found SCRAM still reading PRESS TO RESET, and
                    * WITHDRAW did nothing -- the rod drive refuses every move while the reactor trip
                    * is latched (pwr2_engine.js rodDriveDoor). The cooldown's 16d now resets it; this
                    * line is for a player who arrives any other way. */
                   note: 'If SCRAM reads SCRAMMED / PRESS TO RESET, press it once first.',
                   wait_speed: 1, label: 'SHUTDOWN ROD POSITION counting up' },
                 { p: 'shutdown_bank_steps', op: '>=', v: 615,
                   hl_watch: ['Shutdown Rod Position'],
                   tick: 'SHUTDOWN ROD POSITION 615 or more of 627',
                   wait_speed: 60, label: 'SHUTDOWN ROD POSITION 615 or more of 627' }],
          /* THE SPEED BUTTON IS PART OF THE PRESS (#735, owner playtest #724 item 1: "it should
           * glow the FAST button on the rod control panel since it has the user click it").
           * The step names two presses and glowed one. Every step in the pool that tells the
           * player to press SLOW / MED / FAST now names that button; a step that merely CONTINUES
           * at a speed already selected does not, or the ring would point at a button there is
           * nothing to do to — which is #724 item 3's complaint in reverse.
           *
           * AND THE INDICATION IT RUNS AGAINST IS WATCHED *(OWNER, 2026-09-13, #744: "walkthrough
           * Mode 5>3 step 3 should also highlight the SHUTDOWN ROD POSITION indication since thats
           * what we are watching")*. The step's own `note` already says "Watch SHUTDOWN ROD
           * POSITION count up" and nothing on the board was ringed when it did. 'Shutdown Rod
           * Position' is `imrpnzfsfcx`, a different element from both `hl` buttons — required,
           * because `applyCklWatchGlow` skips an element already carrying the pulsing glow. */
          hl: ['Rod Speed — Fast', 'Shutdown Bank — Withdraw'],
          hl_watch: ['Shutdown Rod Position'] },
        /* A VERIFICATION HOLDS FOR THE PLAYER (#660 item 4, owner playtest 2026-09-08: "skipped and
         * didn't have an acknowledge button"). With a `cmd` on it the step ticked itself on the
         * already-tripped turbine and advanced; without one it satisfies and waits, like the
         * other verifications. The cold plant boots tripped, so the replay ticks it on state. */
        /* ⚠ TRIP IS NOW A STEADY RING, NOT A PULSE *(OWNER RULING, 2026-09-15: "Move them to the
         * watch ring")*, on the 2026-09-15 layman playtest (#653 S-3b: the reviewer nearly pressed
         * TRIP). The defect, measured on the built pool: this step carries no `cmd`, and
         * `hl: ['Turbine — Trip']` resolved to the TRIP button's own box drawn with
         * `.ckl-step-glow` / `cklGlow` — the ACT-ON-THIS cue, identical to the one on a step that
         * really does want a press.
         *
         * THE RING STAYS, ONLY THE PULSE GOES, which is what keeps the OWNER'S OWN DRAWING intact
         * *(OWNER, 2026-09-13, #744: "[HIGHLIGHTED: TURBINE-GENERATOR CARD (steady), TRIP
         * (pulsing)]")*, recorded in `Blueprint/WALKTHROUGH_STEPS_OWNER.md` — all three elements
         * are still marked, on one treatment instead of two.
         *
         * THE MOVE NEEDED A CHANGE IN `ui/app.js` FIRST and could not be done from this file
         * alone: `stepHlLabels` fell back to the step's own `control` when `hl` was empty, and
         * this step's `control` is 'Turbine Load' — which is in `hl_watch` AND is itself workable,
         * so dropping `hl` swapped one pulsing control for another and reddened
         * `run_manual_controls`' distinct-element check. That fallback now asks
         * `stepAsksForPress` first; see the note on `stepHlLabels`. */
        { text: 'Confirm the turbine is tripped (shut off from steam).',
          do: [{ t: 'Check TRIP is lit on the TURBINE-GENERATOR card. Do not press it.', rows: [0] },
               { t: 'If LOAD does not read 0, press UNLOAD.', rows: [1] },
               { t: 'Check OUTPUT reads 0 MW.', rows: [1] }],
        why: 'The cold plant starts with the turbine tripped, which means its steam valves are shut. If the turbine took any steam, it would carry away the heat the pumps are adding.',
          aim: 'A tripped turbine takes no steam, so the heat from the pumps stays in the plant.',
          wait_speed: 1, speed_text: true,
          control: 'Turbine Load', target: 'TRIP lit, OUTPUT 0 MWe',
          hold: 10,
          accs: [{ p: 'turbine_tripped', op: '>', v: 0,
                   hl_watch: ['Turbine — Trip'],
                   tick: 'TRIP lit',
                   label: 'TRIP lit' },
                 /* 4b (2026-09-25, phase 2): the OUTPUT tile draws Math.round(mwe_output) (pwr_board_wiring
                  * `imrppeh5hkb`), so "reads 0 MW" is every value under 0.5. */
                 { p: 'mwe_output', op: '<', v: 0.5,
                   hl_watch: ['Generator Output', 'Turbine Load'],
                   tick: 'OUTPUT 0 MW',
                   label: 'OUTPUT reads 0 MW' }],
          /* PULSE THE LAMP, RING THE CARD AND THE NUMBER *(OWNER, 2026-09-13, #744:
           * "[HIGHLIGHTED: TURBINE-GENERATOR CARD (steady), TRIP (pulsing)]")*. This read
           * `['Turbine Load', 'Main Breaker']` and BOTH labels resolve to `imro8k5pzem`, the card
           * — two labels, one ring, and the TRIP lamp the step names first was not marked at all.
           * The card and OUTPUT go to `hl_watch` (steady dashed) because this is a VERIFY step
           * and they are what is read; TRIP joined them in `hl_watch` on the 2026-09-15 ruling
           * above (no press is asked). All three resolve to different elements, so no watch ring
           * is skipped. */
          hl_watch: ['Turbine — Trip', 'Turbine Load', 'Generator Output'] },
        /* CONFIRM, THEN ACT *(OWNER, #724 item 3: "Walkthrough mode 5>3 step 5, the SG FEED AUTO
         * button is already [in AUTO]")*. Same shape as #619 item 16, which reworded the sibling
         * step in `pwr_startup`.
         *
         * THE FILED PREMISE DID NOT REPRODUCE FROM THIS LEG'S OWN INITIAL CONDITION, and that is
         * recorded here rather than acted on. MEASURED (full stack, `cold_shutdown`, driven step
         * by step to this step's entry at t = 549 s): `control_state.feed_coupled` reads FALSE,
         * feed pump speed 0 %, no `feed_sg` kernel channel on this plant at all — so the board's
         * SG FEED corner reads OFF and the AUTO lamp is dark. The instruction is correct on the
         * plant the leg boots.
         *
         * A player can still arrive with it already in AUTO (re-entering the leg, or coming round
         * the chain), and the acceptance already grades the LAMP rather than the press, so the
         * step self-ticks in that case. What was wrong was only the prose: it stated a press as
         * unconditional. Reworded so it is right either way — which costs nothing and removes the
         * one thing the report is unambiguously about. */
        /* ⚠ THE OWNER RE-CUT THIS STEP BY HAND, AND HIS VERSION IS SHORTER THAN #724's (#744,
         * 2026-09-13). He wrote it as a bare DO step — `Set SG FEED to AUTO.` with NO note at all
         * — which is the template this leg is now authored to: a DO step is one imperative naming
         * the card and the control, and a `note` has to earn its place rather than hedge.
         *
         * THIS DELIBERATELY UNDOES THE PROSE HALF OF #724 ITEM 3, so do not restore it as a
         * regression. The measurement that fix rested on is the reason it is safe to: from this
         * leg's own initial condition SG FEED reads OFF and the instruction is simply correct, and
         * for the player who arrives with it already lit the acceptance grades the LAMP, not the
         * press, so the step self-ticks with nothing to do. The hedge was covering a case the
         * grading already covered — which is what made it cuttable without changing behaviour. */
        /* ⚠ AUX FEED, NOT MAIN FEED (#808 item A, 2026-09-27 — OWNER: "Yes" to the proposal "Mode 3
         * runs on auxiliary feed, main feed pumps off; a new startup step at about 2 % starts main
         * feed and secures auxiliary feed"). This step used to press SG FEED AUTO, starting both main
         * feed pumps for a heatup whose steaming they cannot carry steadily. [sourced] Ginna UFSAR
         * §10.5.3.1.2 (GIN-10 p.35): aux feed "is used to maintain steam generator level during
         * startup because a certain loading is required prior to starting a main feedwater pump."
         * AUX FEED WATER AUTO starts the motor-driven pump on the `afw_level` 33 % hold (the board
         * press, coordinator's call 2026-09-27 within the owner's #591 item 2 wording "automatic
         * mode and off" — pwr_board_wiring `imrmssr9ihq`). Graded on the card's RUNNING word
         * (`afw_pump_running`, the instrument the word reads), not on the press. */
        { text: 'Set auxiliary feed to AUTO so it holds the steam generator\'s water level.',
          do: [{ t: 'Press AUTO on the AUX FEED WATER card.', rows: [0] }],
        why: 'The steam generator is the boiler: heat from the reactor water turns its water into steam. The main feed pumps need a steam load to run, so a small auxiliary feed pump supplies the water until about 1 % power. AUTO holds the level near 33 % and lets water in only when the level reads below 38 %. STEAM GENERATOR LEVEL starts near 65 %, so no water goes in yet.',
          control: 'AFW', target: 'AUX FEED WATER reads HOLDING',
          cmd: { action: 'set_afw', auto: true }, hold: 5,
          aim: 'Once the steam generator boils, its level falls. Auxiliary feed has to be ready before then.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'afw_pump_running', op: '>', v: 0,
                   /* HOLDING, not RUNNING (2026-12-09, MEASURED cold_shutdown + AUTO + 30 s: HOLDING,
                    * throttle 0 %, SG level 64.8 %): the pump runs and the 33 % hold keeps its valve
                    * shut. Graded on the pump (`afw_pump_running`), which both words mean. */
                   tick: 'AUX FEED WATER reads HOLDING or RUNNING',
                   note: 'HOLDING means the pump is running and its valve stays shut until the level falls.',
                   label: 'AUX FEED WATER reads HOLDING or RUNNING' }],
          hl: ['AFW — Auto'], hl_watch: ['AFW', 'SG Level'] },
        /* A CONFIRMATION, NOT AN ACTION *(OWNER, 2026-09-02 playtest, #608 item 1: "doesnt make
         * sense, dump setpoint starts in mode 5 at the setpoint the step asks for. the step then
         * says to leave the dump shut. There is no 'dump shut' button so this is confusing. it
         * should say the exact button to press (if any)")*.
         *
         * Both halves were already true at boot, and the step named neither of them by the words
         * that are on the board. Measured on the Mode 5 initial condition: `steam_dump_setpoint`
         * boots at 7.03 MPa — the exact value this step commanded — so the command was a no-op.
         * And the shut affordance does exist: it is the CLOSE button on the STEAM DUMP card
         * (imrppqxggbj), already the lit one, with the status readout beside it saying MANUAL.
         * Three words on the board for one state, and the step used a fourth.
         *
         * THE SETPOINT IS ALSO INERT IN THIS MODE, which is why moving the initial condition to
         * give the step something to do was DECLINED *(owner ruling, 2026-09-02, choosing
         * "Rewrite as a confirmation" over "Change the Mode 5 dump setpoint")*: 7.03 MPa is the
         * plant's sourced Ginna 1005 psig no-load anchor and content does not drive physics (HR9)
         * — and the player would see no effect anyway. The cold plant boots `dump_mode: 'off'`
         * (pwr2_engine.js dcDrivers), and the setpoint is read ONLY in 'pressure' mode
         * (pwr2_dumpctl.js); nothing reachable from a cold start selects that mode, because the
         * shell maps set_steam_dump auto->'tavg' and closed->'off' only. So the box changes
         * nothing here whatever it is set to.
         *
         * Graded on `steam_dump_valve_pct`, the DEMAND the valve is actually carrying — not on
         * the setpoint, which this step no longer touches and which would check off identically
         * on a dumping plant. */
        /* Same shape as the turbine verify above (#653 S-3b), and moved by the same ruling
         * *(OWNER RULING, 2026-09-15: "Move them to the watch ring")*: no `cmd`, and
         * `hl: ['Steam Dump — Close']` pulsed the CLOSE button on a step whose text says there is
         * nothing to press. CLOSE keeps its ring — it is the owner's drawing (the #744 quote
         * below) — as the steady watch treatment. This step authors no `control` at all, so
         * unlike the turbine verify it needed nothing from `stepHlLabels`' fallback. */
        { text: 'Confirm the steam dump is closed, so the heat stays in the plant.',
          do: [{ t: 'Check CLOSE is lit on the STEAM DUMP card. If AUTO or MAN is lit, press CLOSE.', rows: [0] },
               { t: 'Check the % beside the STEAM DUMP valve on the diagram reads 0 %.', rows: [1] }],
        why: 'The steam dump sends steam to the condenser, which turns it back into water. With the dump closed, the heat stays in the plant. DUMP SETPOINT already reads 1020 psi, but it does nothing until you press AUTO later, once the steam side is hot.',
          aim: 'Any steam the dump lets out carries heat away, and this heatup needs that heat.',
          wait_speed: 1, speed_text: true,
          /* 6a (2026-09-25, phase 2) is NOT 6b written twice. The card's MANUAL word and its CLOSE
           * lamp read the operator's SELECTION — CLOSE is `!steam_dump_auto && steam_dump_pct <= 50`
           * (pwr_board_wiring `imrppqxggbj`) — while 6b reads the VALVE. They part on a plant whose
           * dump is in AUTO below its setpoint: valve 0 %, CLOSE dark, status PRESS or TAVG. */
          /* 6a PULSES CLOSE (#809 quality pass): the row is only ever ACTIVE when AUTO is lit, i.e.
           * exactly when its "press CLOSE" is the ask, so CLOSE is a contingency press, not a
           * reading — same shape as `pwr_raise_power` 1a. Met on entry (the usual case) the lists
           * fall through to 6b's. `press_expected` says so to the renderer and the gate. */
          press_expected: true,
          /* `steam_dump_off_mode`, not `steam_dump_auto < 1` (2026-12-09): MAN is also "not auto". */
          accs: [{ p: 'steam_dump_off_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Close'], hl_watch: ['Steam Dump Status'],
                   tick: 'STEAM DUMP card reads CLOSED',
                   label: 'STEAM DUMP in MANUAL' },
                 { p: 'steam_dump_valve_pct', op: '<', v: 1,
                   hl_watch: ['Steam Dump Valve', 'Steam Dump Opening'],
                   tick: 'STEAM DUMP valve 0 %',
                   label: 'STEAM DUMP valve 0 %' }],
          /* THE LAMP PULSES, THE CARD AND THE VALVE ARE WATCHED *(OWNER, 2026-09-13, #744:
           * "[HIGHLIGHTED: STEAM DUMP CARD (steady), CLOSE (pulsing), the physical STEAM DUMP and
           * opening percentage (steady)]")*. This read `['Dump SP', 'Steam Dump']` and BOTH labels
           * resolve to `imrop5ouw7h`, the card — the same two-labels-one-ring defect as the
           * turbine step above, and CLOSE, the lamp the step names, was unmarked.
           *
           * 'Steam Dump Opening' is `imsgunuyvon`, the % tag beside the condenser dump valve on
           * the schematic, which is the board's rendering of `steam_dump_valve` — THE SAME SIGNAL
           * THIS STEP GRADES ON. That is the point of ringing it: the done-when says "STEAM DUMP
           * opening < 1 %" and this is where the player reads that number. (The old labelled
           * STEAM DUMP % tile `imrzmlyafa3` is in the board's DOC_REMOVE and is not on the canvas
           * — see the note in CONTROL_LABEL_MAP.) 'Steam Dump Valve' is the valve symbol itself,
           * the "physical STEAM DUMP" he asked for. Four distinct elements, so nothing is skipped. */
          hl_watch: ['Steam Dump — Close', 'Steam Dump', 'Steam Dump Status', 'Steam Dump Valve',
                     'Steam Dump Opening'] },
        /* THE LETDOWN TRANSFER (#624 items 14/25, 2026-09-04). The LETDOWN selector had never
         * changed anything a player could see, because every initial condition booted with the
         * orifices already in — an orphan control on a board whose plant was pre-lined-up. The
         * cold ICs now boot with them OUT (the source's own shutdown lineup: letdown on the RHR
         * cross-connect HCV-128), so this step is the control's job, and the leg has a real
         * consequence if it is skipped: the RHR suction autocloses at 585 psig on the next
         * step's climb, and from there a plant with the orifices shut has charging and seal
         * injection in and nothing out.
         *
         * THE EFFECT IS ASSERTED, not just the write — see the confirmation step after the
         * ride, which reads the flow AND the RHR lineup together. A `letdown_orifice_a` tick
         * alone would pass on a plant whose cross-connect was still carrying everything. */
        { text: 'Open letdown, the way water leaves the plant, before rising pressure closes the other way out.',
          do: [{ t: 'Press OPEN on the LETDOWN card.', rows: [0] }],
        why: 'The charging pump always adds water, so letdown must always let water out. Right now, letdown water leaves through the RHR system. RHR closes by itself when PRIMARY PRESSURE reaches 600 psi, which happens later in this heatup. With letdown shut, the pressurizer would fill completely with water. It needs some steam at the top to control pressure.',
          aim: 'Above 600 psi, letdown (the LETDOWN card) is the only way for water to leave the reactor coolant loop.',   /* layman #952 S-6 (2026-12-17): "the orifices" is no board label; the card reads LETDOWN */
          wait_speed: 1, speed_text: true,
          control: 'Letdown Orifices (CVCS)', target: 'OPEN lit; LETDOWN reads above 0 gpm',
          cmd: { action: 'set_letdown', open: true }, hold: 10,
          /* ONE CHECK-OFF (#809 item 6, OWNER: "just have the one step for the A+B button (ie, keep
           * 7a and remove 7b). step 7b makes it seem like the user has to pres another button.").
           * The row grades the A+B 7 % LAMP's own test (`letdown_orifices_ab`, instructor layer:
           * not isolated, A open AND B open), so it still means both orifices — the A 3 % button
           * opens A alone and does not tick it. Replaces a head row on A plus a `cont` row on B. */
          accs: [
            { p: 'letdown_open_lit', op: '>', v: 0,
              tick: 'OPEN lit on the LETDOWN card',
              label: 'OPEN lit',
              hl: ['Letdown — OPEN'], hl_watch: ['Letdown Orifices (CVCS)', 'Letdown Flow'] },
          ],
          /* The `target` says "LETDOWN reads above 0 gpm" and there was no ring on that number
           * — the vocabulary had no key for it until #744. The orifice card is the press. */
          /* #807 item 3 (OWNER: "the A+B 7% button should have the dashed line around it not the
           * whole card. the glowing line should be around the card"). */
          hl: ['Letdown — OPEN'], hl_watch: ['Letdown Orifices (CVCS)', 'Letdown Flow'] },
        /* PRESSURE CONTROL IN SERVICE (#624 / #619 item 14, 2026-09-04) *(OWNER, 2026-09-04:
         * "next", to the recommendation "measure the heaters-OFF drift from cold_shutdown and
         * land item 14's remaining halves")*. Mode 5 now boots with the heaters OFF and the
         * spray in hand and shut — the lineup `pwr_cooldown` leaves behind, so the picker's
         * plant and a player's own cooled-down plant finally agree.
         *
         * THE NEXT STEP WAS INERT WITHOUT THIS ONE — history since #755 item 11 split the two
         * cards apart (2026-09-15). It read: "measured, not argued: from the cold boot, dialling
         * the Pressure SP to 1700 psig with the heaters off moves the plant 0.048 psi in 10
         * plant-minutes at 0.0 kW, against +133.4 psi at 157.8 kW once AUTO is pressed." Both
         * numbers stand; the ARRANGEMENT they justified does not. The dial is gone, this step is
         * the SPRAY, and the step it precedes is the HEATER press, which needs nothing from it —
         * so deleting this step no longer reds a neighbour's acceptance. What deleting it costs
         * is the brake: the climb next door would run with the spray still in hand.
         *
         * ⚠ THE STEP IS NOT HERE BECAUSE THE BUBBLE BLEEDS. `pwr2_engine`'s old pzDrivers note
         * claimed a surge-line bleed of ~16 kW / -68 psi/hr and the build plan for this change
         * asked this paragraph to quote that rate. Measured 2026-09-04 it is FALSE on this
         * engine: 60 plant-minutes with the heaters off run 362.59 -> 362.85 psia, +0.3 psi/hr.
         * ⚠ SUPERSEDED 2026-12-14 (#884): true on 2026-09-04, not on this tree. Since the stratified
         * layer mixes (tau_mix_s, 2026-09-25) the heaters-off bubble DECAYS: 362.6 -> 311.0 psia in
         * 24 h, full stack (DESIGN_COMPANION 8.52). The 16 kW / -68 psi/hr figure stays false.
         * ⚠ SUPERSEDED 2026-12-23 (#855): the vessel loses heat to the room now, so the cold start boots with the heaters
         * in MANUAL at 8.9 % and step 8 presses OFF. With them OFF it loses 28 psi in the first hour.
         *
         * THE TWO CARDS ARE NOW TWO STEPS, AND THE DIAL STEP IS RETIRED (#755 item 11)
         * *(OWNER RULING, 2026-09-15: selected "Floor the Mode 5 seed to 1700 psi" from three
         * options — "since i cant set the SET PZR PRESSURE box to below 1700, why dont we not
         * allow this number to go belopw 1700 psi. Then hen we activate the heater during
         * startup it will start raising pressure right away. this will require a rewrite of
         * these steps. we could have step 8 start the spray and step 9 start the heater and
         * increase pressure to 665 psi instead of upping the set pressure.")*.
         * `pwr2_engine` now seats the cold setpoint at `PZ.CONTROL.setpoint_min_mpa`, so the box
         * reads 1700 psi — inside the 1700-2500 span it publishes, which the old 362.6 psia seed
         * was not — and the heaters have somewhere to drive the moment AUTO is pressed. Nothing
         * in this leg types a pressure now until the second stage at 2235 psi.
         *
         * SPRAY FIRST, AND IT IS AN ARMING STEP — GRADED ON THE LAMP, WHICH IS HONEST.
         * MEASURED 2026-09-17, full stack from `cold_shutdown` with steps 1-7 replayed, SPRAY
         * AUTO pressed alone at the top of this step: 363.14 -> 363.19 psia over 10
         * plant-minutes, `spray_valve_pct` 0.00 on every sample — the same two numbers the plant
         * gives with NOTHING pressed. The valve cannot open: the spray ladder starts 25 psi
         * ABOVE setpoint and the cold plant sits ~1337 psi below it. So there is no effect to
         * grade, and the step says so in its own `note` rather than implying one.
         *
         * WHY SPRAY BEFORE HEAT: the spray is the only brake on the climb the next step starts,
         * so it goes in service while nothing is happening. That is also the lineup order
         * `pwr_cooldown` leaves the plant in (#624). */
        { text: 'Turn on pressurizer spray before the heaters start raising pressure.',
          do: [{ t: 'Press AUTO under SPRAY on the PRESSURIZER (PZR) card.', rows: [0] }],
        why: 'The pressurizer is a tank, half water and half steam, that sets the pressure of the reactor water. Its heaters boil water to raise pressure. Its spray condenses steam to lower pressure. The next step raises pressure with the heaters, and spray is the control that lowers it.',
          control: 'Pressurizer Spray (PZR)', target: 'AUTO lit under SPRAY',
          cmd: { action: 'set_spray', auto: true }, hold: 10,
          aim: 'Turn spray on now, so it\'s ready to stop pressure from rising too high when the heaters come on.',
          wait_speed: 1, speed_text: true,
          note: 'Expect no change on the board yet.',
          accs: [{ p: 'spray_auto', op: '>', v: 0,
                   tick: 'AUTO lit under SPRAY',
                   label: 'AUTO lit under SPRAY' }],
          /* No `hl_watch` on Primary Pressure here, deliberately: this step moves it 0.05 psi in
           * 10 plant-minutes, so pointing the player at the gauge would promise a change the
           * plant does not make. The NEXT step watches it, where it climbs 8 psi a minute. */
          /* #807 item 3 (OWNER: "step 8 should have the PZR SPRAY AUTO button lit with the dashed
           * line and the card glowing"). */
          hl: ['Pressurizer Spray — Auto'], hl_watch: ['Pressurizer Spray (PZR)'] },
        /* ⚠ THE FOUR PARAGRAPHS THAT FOLLOW ARE THE RETIRED DIAL STEP'S RECORD, KEPT BECAUSE THE
         * RULINGS IN THEM STILL BIND THE STEP THAT REPLACED IT (#755 item 11, 2026-09-15). The
         * step below is no longer "Raise SET PZR PRESSURE to 1700 psi" — it is the HEATER press,
         * and it inherited BOTH of this step's acceptances unchanged: the action check-off (was
         * the setpoint dialled, now the AUTO lamp) and the 4.585 MPa cover-gas crossing. #608's
         * "not below the cover gas" and #627's "the tick and the clock hold are the same
         * crossing" therefore still hold, on the step that now carries them. Read on.
         *
         * "UP", NOT "DOWN" *(OWNER, 2026-09-02 playtest, #608 item 2: "Step 7 says to dial the
         * pressurizer pressure setpoint DOWN to its 1700 psig floor. the problem is the mode 5
         * pressure set point is 363 so you are actually driving it UP not down")*. Measured: the
         * Mode 5 initial condition seeds `pressure_setpoint` at 2.5 MPa = 363 psi, so the dial
         * goes UP by 1337 psi. The word was inherited from the COOLDOWN, where the plant genuinely
         * comes down onto the same floor — and the floor is why the seed can sit under it at all:
         * 363 psi is a constructor seed (a standing lineup), not a dialled value, so it never met
         * the clamp. Touch the dial once and you are inside the 1700-2500 psig span for good.
         *
         * AND THE ACCEPTANCE MOVED, 4.2 -> 4.7 MPa (609 -> 682 psia). This step used to check off
         * at 609 psia while the accumulator cover gas measures 665 psia, so a player who took the
         * tick as permission to do the next step opened the valve BELOW the cover gas — accepted,
         * no refusal, and measured over the following 5 plant-minutes: accumulator inventory
         * 100 % -> 97.2 % and boron 918 -> 940 ppm. An unplanned boration and an accumulator under
         * its inventory, by following the checklist. The replay never saw it because `hold: 2400`
         * dominates the acceptance. 4.7 MPa clears the measured cover gas by 17 psi.
         *
         * AND THEN THE 17 psi MARGIN BECAME A HOLD NOBODY COULD READ (#627, owner playtest,
         * 2026-09-04: "it holds the warp at 1x until pressure is over 682. it should not gate the
         * warp hold on the pressure, the warp hold should gate on the user setting the pressure.
         * thats the important part to wait for, not the pressure."). The #619 item 13 clock hold
         * rises at the cover gas, 665 psia; this step ticked at 682. For the 17 psi between, the
         * checklist showed THIS step waiting on a pressure while the plant refused fast time and
         * asked for the accumulators — the next step, greyed. Measured as a player at 600x: hold at
         * 667.9 psia, step tick at 691.6, and the hold chattered three times in between
         * (pwr2_engine.js has that half).
         *
         * TWO CHECK-OFFS NOW, and the acceptance moves to the cover gas itself. The first box is
         * the owner's "important part": the setpoint DIALLED, a cmd-kind entry that ticks the
         * moment the command is issued — the action is acknowledged before the ride starts. The
         * second is the pressure at 4.585 MPa — a hair above `RD.pwr2.eccs.ACC.p0_mpa` (4.583 MPa,
         * 664.7 psia, the cover gas the manuals print as 665), so 2e's strict "accepts ABOVE the
         * cover gas" still holds — the same crossing the hold rises on, so the step that is active while the clock is
         * held is the one that says open the valve. #608's rule survives with no margin needed:
         * at the cover gas the tank and the primary are at the same pressure, so opening on the
         * tick moves nothing (the 609 psia case was a 56 psi head into the tank). The replay still
         * dwells `hold: 2400`; `run_checklist_pwr2` 2j asserts the tick lands within 50 broadcasts
         * of the hold rising.
         *
         * THE HOLD AND THE ESTIMATE MOVED, 2400 -> 3000 s / "35" -> "44" plant-minutes (#679,
         * 2026-09-10). The CVCS volume-scale fix cut charging authority 14.6 % (30.1 -> 26.3 gpm),
         * so the same climb to 665 psia now takes longer — measured, full stack: 41.7 plant-minutes
         * still short (4.554 MPa), 45.0 plant-minutes past it (4.669 MPa). The crossing is a plant
         * fact, not a test fixture (Hard Rule 9): the step's authored dwell is what was stale, so
         * the step is what moved, not `run_checklist_pwr2`. */
        /* THE CLIMB STARTS HERE NOW, OFF THE HEATERS ALONE, AND NOTHING IS TYPED (#755 item 11).
         * MEASURED 2026-09-17, full stack from `cold_shutdown` with steps 1-7 replayed and the
         * floored seed: pressing AUTO under HEATER takes the bank to 100 % (157.8 kW) and holds
         * it there, and the plant crosses the 664.7 psia accumulator cover gas at t+37.5
         * plant-minutes (669.3 psia; mean 8.17 psi/plant-minute, read on 60 s broadcasts at
         * 600x, so +-0.5 min).
         *
         * ⚠ AND THE UNFLOORED PLANT IS WHY THIS STEP COULD NOT HAVE BEEN WRITTEN BEFORE. Same
         * press, same route, seed left at 2.5 MPa: 363.14 -> 375.12 psia in 130 plant-minutes
         * (0.092 psi/plant-minute) and the window is NEVER reached, because the heaters idle at
         * 11.3 % (17.8 kW) already on setpoint. A step whose stated effect depends on a
         * constructor seed is one line away from being a no-op that reads as an instruction.
         *
         * `hold: 3000 -> 2700` (50 -> 45 plant-minutes), by the same rule #679 used in the other
         * direction: the crossing is a plant fact and the authored dwell follows it, not the
         * reverse (Hard Rule 9). 2700 s clears the measured 37.5-minute crossing by 7.5 minutes
         * — more margin than the 5 minutes #679 left on its own 45.0-minute crossing — and the
         * generated ⏩ line now says "About 45 plant-minutes" instead of over-promising the wait
         * by a third. It is still a REPLAY DWELL, not a prediction (ui/app.js says so at the
         * wait-line); do not read it as one.
         *
         * TWO CHECK-OFFS, and BOTH are inherited, not new. The lamp ticks the moment AUTO is
         * pressed — the action acknowledged before the ride starts, which is #627's "important
         * part to wait for" now attached to a press instead of a dial. The pressure ticks at
         * 4.585 MPa, a hair above `RD.pwr2.eccs.ACC.p0_mpa` (4.583 MPa, 664.7 psia), so 2e's
         * strict "accepts ABOVE the cover gas" still holds and the step active while the clock
         * is held is still the one that says open the valve. Neither number is re-litigated
         * here — read the #608 and #627 paragraphs above before moving either. */
        /* #854 (2026-12-11, critic round 2; OWNER RULING 2026-12-11 "854 = A."): HEAT FIRST, THEN PRESSURIZE. Below 322 F the
         * PORVs lift at 410 psig (LTOP), and the vessel's pressure-temperature limit is the reason: Ginna's cold analysis
         * allows 608.7 psia at 60 F and 618.7 at 85 F (FTI 86-1234820-03, ML17264B045), so the old 665 psi climb at about
         * 150 F sat over it. A plant brought down by pwr_cooldown arrives with LTOP ARMED (the 322 F crossing): the old
         * order raised the heaters there and vented the bubble to the relief tank until containment pressure tripped SI
         * (MEASURED, chain:pwr_heatup#2, 67.4 plant-min, 415 psia). The heaters are the FOURTH row (#952 added the OFF check), pressed only once the
         * cold-leg heat-up row is met (accs_ordered); no step-level `cmd`, so no replay presses them at entry. */
        { text: 'Let the pumps heat the plant to 330 °F, then raise pressure to 665 psi.',
          do: [{ t: 'Check HX SPLIT (RHR card) reads 0 %.', rows: [0] },
               { t: 'HX SPLIT does not read 0 %. Type 0 in HX SPLIT and press Enter.', rows: [0], fix: true, until: { p: 'rhr_hx_fraction', op: '<', v: 0.005 } },
               { t: 'Press OFF under HEATER (PRESSURIZER card).', rows: [1, 2], fix: true, until: { p: 'heater_off_lit', op: '>', v: 0 } },
               { t: 'Leave HEATER off until AVG COOLANT TEMPERATURE reads 330 °F.', rows: [1, 2] },
               { t: 'Press AUTO under HEATER.', rows: [3, 4, 5], until: { p: 'heater_auto', op: '>', v: 0 } },
               { t: 'Wait for PRIMARY PRESSURE to read 665 psi.', rows: [4, 5] }],
          alarm: 'Expect alarms for low coolant temperature, low and very low pressurizer pressure and turbine trip / low steam demand.',
        why: 'The steel reactor vessel is brittle when cold, so pressure stays low until it is warm. Below 322 °F the relief valve (PORV) opens by itself at 425 psi to protect the vessel. Above that temperature the heaters can raise pressure. SET PZR PRESSURE reads 1700 psi, its lowest setting, so they run at full power until pressure is near it. You pause at 665 psi only to open the accumulator valve in step 9. HEATER stays in AUTO, and pressure keeps rising to about 1700 psi, where it holds until step 13. It holds there because emergency injection turns back on by itself above 1972 psi. Low steam pressure can then start injection with nothing wrong, so you wait until the steam side is hot.',
          predicts_alarms: ['rhr_not_aligned'], aim: 'In step 9 you open the accumulator valve between 665 and 1615 psi, so raise pressure into that range once the plant is warm.',
          control: 'Pressurizer Heaters (PZR)', target: 'HX SPLIT 0 %; OFF lit under HEATER; AVG COOLANT TEMPERATURE 330 °F, then AUTO lit under HEATER; PRIMARY PRESSURE rising to 665 psi',
          hold: 17000, wait_hint: false, accs_ordered: true,   /* 15000 -> 17000 s (2026-12-23, #855): the route reaches 665 psia at 259.6 plant-min. 12600 -> 15000 s (2026-12-21-develop-e, #860): the player route reaches 665 psia 230.5 plant-min into this step (MEASURED, seed 42; heaters_early 217.2, heater_off_8d 233.4 step-end), so 210 min left the replay at 453 psia; 250 min is the route plus ~17 min. Replay-side only (wait_hint false). */
          /* THE WATCHDOG'S PROVING ENTRY (Blueprint/WATCHDOG_SPEC.md §3/§8; #965, bundle mxtp0xvr): arms when 8d's AUTO row first ticks
           * (row 3), retires after step 10, and says so if the heaters leave AUTO. `hl` is the control it pulses. The step number in the
           * message is computed from the step carrying this watch, never written here. Gated: run_checklist §9w, the
           * `heater_auto_watch` route in run_walkthrough_routes. */
          watch: [{ id: 'heatup.heater_auto', from: 3, until: 10, p: 'heater_auto', op: '>', v: 0, grace_s: 20,
                    kind: 'fixable', fix: 'Press AUTO under HEATER', hl: ['Pressurizer Heater — Auto'],
                    say: { learning: 'The heaters are not in AUTO, so PRIMARY PRESSURE does not rise as the plant warms.',
                           industry: 'PZR heaters not in AUTO; RCS pressure will not follow the heatup.' } },
                  /* WATCHDOG_SPEC §8 (corrected 2026-12-20). SUBCOOLED is `fixable`, not `rewind`: AUTO under HEATER recovers a boiling plant, faster
                   * than a Rewind in every case measured (#965 round 2). It arms when step 8 is checked off, so it is the watch still live in
                   * steps 11-14 after `heater_auto` retires; 2.778 C is 5 F (`subcooling_lost` clears above 2.8 C). */
                  { id: 'heatup.subcooled', from: 'step', until: 14, p: 'subcooling_c', op: '>', v: 2.778, grace_s: 30,
                    kind: 'fixable', fix: 'Press AUTO under HEATER', hl: ['Pressurizer Heater — Auto'], expect: ['subcooling_low'],
                    say: { learning: 'SUBCOOLING MARGIN is under 5 °F, so the coolant is close to boiling. The heaters in AUTO raise the pressure again, and the margin grows.',
                           industry: 'Subcooling margin below 5 °F; PZR heaters in AUTO restore pressure.' } },
                  /* The valve is opened early IN step 8 (8e says "Leave the accumulator valve shut until then"), so the watch rides step 8 from row 0
                   * (HX SPLIT, met on entry), not step 9, which cannot complete on drained tanks. One level test: nothing refills the tanks. */
                  { id: 'heatup.accum_floor', from: 0, until: 14, p: 'accumulator_volume_pct', op: '>=', v: 99.5, grace_s: 30,
                    kind: 'rewind', expect: ['accum_aligned', 'pzr_level_high', 'pzr_level_dev_high', 'ltop_porv_lift'],
                    say: { learning: 'PRIMARY PRESSURE fell under 665 psi with the accumulator valve open, so the tanks emptied part of their water into the plant. Nothing on this board refills them.',
                           industry: 'Accumulators partly discharged: RCS pressure fell below cover-gas pressure (665 psi) with the isolation valves open. No fill path modeled; the tanks stay below full.' } }],
          accs: [
            /* HX SPLIT 0 %: the cold IC boots there (pwr2_engine, "a HOLD, not a cooldown"); a plant brought down by
             * pwr_cooldown arrives with it open, and the RHR heat exchanger then out-pulls pump heat: MEASURED, the chained
             * heatup stalled at 314.3 F after 631 plant-min. Met on entry from the cold IC. */
            { cmd: { action: 'set_rhr_hx', pct: 0 }, p: 'rhr_hx_fraction', op: '<', v: 0.005, exact: true,
              tick: 'HX SPLIT 0 %',
              wait_speed: 1, label: 'HX SPLIT at 0 %', hl: ['RHR — HX Split'] },
            /* #952 (2026-12-16, critic round 1 M2: its own graded row): the heaters stay OFF until 8d. With them on during
             * 8c, LTOP (armed below 322 F from any IC since #952) lifts the PORV at about 420 psia, and every lift drops
             * WARP to 60x and logs an alarm; the relief tank keeps the heat and its disc blows (MEASURED, heaters_early
             * route, numbers in run_walkthrough_routes). Before #952 nothing lifted and the accumulator hold froze the
             * clock at 1x. Graded on the board's own OFF lamp (`heater_off_lit`); met on entry from the cold IC. */
            { cmd: { action: 'set_heater', power_pct: 0 }, p: 'heater_off_lit', op: '>', v: 0,
              tick: 'OFF lit under HEATER',
              note: 'If the heaters are on now, the relief valve opens at 425 psi again and again. Each opening slows the clock. It also fills the relief tank, until the tank\'s safety disc can burst.',
              wait_speed: 1, label: 'OFF lit under HEATER', hl: ['Pressurizer Heater — Off'] },
            { p: 'tavg_c', op: '>', v: 165.56,
              tick: 'AVG COOLANT TEMPERATURE 330 °F or more',
              wait_speed: 600, label: 'AVG COOLANT TEMPERATURE at 330 °F',
              hl: [], hl_watch: ['Tavg', 'Primary Pressure'] },
            /* 9b's 600x is the rung the 30 s rule gave this step's `hold: 2700` before the split
             * (carried over); 9a is the press, 1x. */
            { p: 'heater_auto', op: '>', v: 0, cmd: { action: 'set_heater', auto: true },
              tick: 'AUTO lit under HEATER',
              wait_speed: 1, label: 'AUTO lit under HEATER',
              /* CI rc12 (run 50628960128, chain heatup#2): the 350 °F Mode 3 crossing (582 psia) and the RHR suction autoclose
               * (598 psia) are 16 psi apart, so a plant that reaches 598 psia first lights Shutdown Cooling Not In Service while
               * still in Mode 4. Hedged ("can"): named_alarms grades it raised-and-named only, never required lit. */
              note: 'If PRIMARY PRESSURE reaches 598 psi before AVG COOLANT TEMPERATURE passes 350 °F, you may see an alarm: Shutdown Cooling Not In Service. The shutdown cooling (RHR) valves close by themselves. This is normal.',
              hl: ['Pressurizer Heater — Auto'], hl_watch: ['Pressurizer Heaters (PZR)'] },
            { p: 'pressure_mpa', op: '>', v: 4.585,
              tick: 'PRIMARY PRESSURE 665 psi or more',   /* #965 sweep: opened at ~348 psia (route acc_open_early_8) the tanks dumped to 41.7 % */
              /* #809 item 7 (OWNER: "the description under this step is a bit too wordy"): the
               * start-pressure and climb-time sentence is cut; the clock drop and the expected alarms stay.
               * RE-MEASURED 2026-12-17 (layman #952 S-1; every pwr_heatup route, seed 42): since #952 holds the
               * heaters off until 8d, Tavg crosses 350 °F (Mode 3) at 582 psia, BEFORE the RHR autoclosure at
               * 598 psia, so Shutdown Cooling Not In Service (gated to Modes 4/5) never lights on the player's
               * route; the four Mode 3 alarms below come in together at 582 psia / 350.4 °F instead, and
               * Pressurizer Level Above Program arrives in step 10 (833 psia), not here. They stay lit into
               * steps 10-13 (Low Coolant Temperature clears at 533 °F, Very Low at 1803 psia, Low at 2175).
               * Gated: `named_alarms` in run_walkthrough_routes (injection heatup_8e_stale_alarms). */
              /* LAYMAN 2026-12-21 S-3: "Expected alarms when ... passes 350 °F" read as four new faults; they are the cold-plant
               * status lines (COLD_MODES reclassify, pwr_control.js) changing name and priority at Mode 3. The cold names quoted are the
               * reclassify labels before their " — " qualifier. */
              note: 'Expect four alarms at 350 °F: Low Coolant Temperature, Pressurizer Pressure Low, Pressurizer Pressure Very Low, and Turbine Trip / Low Steam Demand. They were already on the board, worded for a cold plant. Their names change because the plant enters Mode 3, Hot Standby, at that temperature. This is normal. At 665 psi the clock drops to 1×.',
              hl: [], hl_watch: ['Primary Pressure'],
              wait_speed: 600, label: 'PRIMARY PRESSURE at 665 psi, where the accumulator valve can open' },
            /* NOT ON A BOILING PLANT (#965, player report mxtp0xvr). With the heaters off PRIMARY PRESSURE follows the
             * water's boiling point once the pumps have heated it there, and on the player's route it reached 665 psi at
             * 21,490 plant-s on that alone (MEASURED, develop a561d8dc): 8e ticked on a saturated loop, the pressurizer
             * solid. A press of OFF after 8d's AUTO is still possible (8d latches), so the margin is graded here, at the
             * row that would otherwise certify it. Threshold: STRAND_8E_SUBCOOL_C below. The `strand` names the way
             * out when the margin is gone (a Rewind to step 7, one press from step 8). */
            { cont: true, p: 'subcooling_c', op: '>', v: STRAND_8E_SUBCOOL_C, tick: 'SUBCOOLING MARGIN above 20 °F', label: 'SUBCOOLING MARGIN above 20 °F',
              strand: { p: 'subcooling_c', op: '<', v: STRAND_SAT_C, rewind_to: 7,
                /* #965 round 2 (critic MEDIUM 1): "cannot be finished from here" was FALSE. MEASURED, routes harness seed 42,
                 * OFF a plant-minute after 8d, the tile under 1.5 degF at 241.5 plant-min into step 8, AUTO pressed then:
                 * at once -> notice out at 243, step done at 274.9, leg complete 401.0 plant-min; 14 min late -> out 11 min
                 * after AUTO (the 17 % cut isolates letdown 1 min before), leg complete 488.3; 1 h late, PRESSURIZER LEVEL
                 * 100 % since 267.7 -> out 80 min after AUTO, letdown isolated at 377.7, leg complete 491.3. A Rewind to
                 * step 7 replays step 8, 176 plant-min on the typical route: slower in every case measured.
                 * RE-MEASURED 2026-12-21-develop-e (#860; WR_HLOG, seed 42, tile = SUBCOOLING MARGIN, 'out' = back above 1.5 degF):
                 * 14 min late -> tile under 1.5 degF 332.8-350.8 leg-min, AUTO at 344.8, out ~7 min after AUTO, leg complete 498.1;
                 * 1 h late, PRESSURIZER LEVEL 100 % at 359.9, AUTO at 390.9 -> out 89 min after AUTO, leg complete 554.8 ("about 90");
                 * AUTO at once (heater_auto_at_boil) never read under 1.5 degF on the minute samples, leg complete 495.1. */
                text: 'SUBCOOLING MARGIN reads near 0 °F, so the coolant is boiling. This happens when HEATER is not left in AUTO. If AUTO is not lit under HEATER, press AUTO. The boiling then stops by itself: within about 10 plant-minutes if you act now, or about 90 if PRESSURIZER LEVEL has reached 100 %. As the steam bubbles collapse, PRESSURIZER LEVEL drops fast and LETDOWN may read ISOLATED. If it does, press OPEN on the LETDOWN card once the level is back above 20 %. Starting over is slower: {rewind}',
                industry: 'RCS AT SATURATION, SUBCOOLING NEAR 0 °F. PZR heaters not in AUTO; RCS pressure tracking saturation. Place PZR heaters in AUTO: subcooling returns in about 10 min, about 90 min with the PZR solid. PZR level drops as voids collapse; if letdown isolates on low level, restore it above 20 %. Re-performing from step 7 is slower: {rewind}' } },
          ],
          /* ⚠ THIS STEP'S OWN ALARM DOES NOT INTERRUPT FAST-FORWARD *(OWNER RULING, 2026-09-14:
           * "Only alarms the step is not expecting")*, and THE CASE THAT PRODUCED THE RULING IS
           * THIS STEP. Putting the heaters in AUTO drives PRIMARY PRESSURE up through the RHR
           * isolation interlock at 400 psi (2.76 MPa), the suction valve shuts, `rhr_active` goes
           * false while the plant is still in Mode 5 — and the board lights "Shutdown Cooling Not
           * In Service", a WARNING, on a plant that is doing exactly what the step asked.
           *
           * MEASURED ON THIS TREE, NOT READ OFF THE LABEL AND NOT INHERITED (2026-09-20, full
           * stack from `cold_shutdown`, seed 42, every step's cmd issued then held for its
           * authored `hold`, recording every alarm that goes clear -> active inside each step):
           *
           *   step 9 window   t = 725 -> 3424 s
           *   rhr_not_aligned  [warning]  t = 1817 s   <- inside this step, and nowhere else on the leg
           *   pzr_level_dev_high [caution] t = 3420.5 s
           *
           * IT IS THE ONLY FAST-FORWARD DROP ON THE WHOLE LEG. Driven again with `attentionStops`
           * LEFT ON and the accel restored after each drop so one cannot hide the next: ONE drop,
           * step 9, t = 1817 s, 10x -> 1x, reason `alarm`. Every other step: zero. And the board
           * is measured QUIET at that instant — no other warning or critical standing — so the
           * drop is this alarm's and this declaration is what removes it.
           *
           * INJECTION: leg driven with the declarations AS AUTHORED -> 0 drops; driven again with
           * every `expect_alarms` STRIPPED -> 1 drop, step 9, t = 1817 s. Seed 7 puts
           * `rhr_not_aligned` at t = 1817 s too and `low_tavg` at 20352.5 s, so neither is a
           * seed artefact.
           *
           * THE CAUTION IS NOT DECLARED. Only `critical` and `warning` are in
           * ALARM_DROP_PRIORITIES, so declaring `pzr_level_dev_high` would buy nothing and would
           * still be a claim about what this step causes.
           *
           * RE-MEASURED 2026-12-17 (layman #952 S-1), AFTER #952 MOVED THE HEATERS TO 8d: the block above
           * is history. On the player's route RHR autocloses at 598 psia AFTER Mode 3 entry (350.4 °F at
           * 582 psia), so `rhr_not_aligned` never lights there; it still lights on the heaters_early and
           * heaters_on_entry routes (595 psia, 337 °F, Mode 4), so it stays declared. The four Mode 3
           * alarms are declared because this step causes them (every route that reaches Mode 3 in step 8
           * raises all four at once). They do NOT drop the clock today: in Modes 4/5 they stand as
           * acknowledged `status` tiles, and `_newAlarmOfPriority` counts only a clear -> active arrival
           * (MEASURED: attention stops on, r = null at 174.73 plant-min, 600x held). Declared anyway so a
           * change to that rule does not turn this step's own Mode 3 entry into an interruption. */
          expect_alarms: ['rhr_not_aligned', 'low_tavg', 'pzr_pressure_low', 'pzr_pressure_lolo', 'turbine_trip'],
          hl: ['RHR — HX Split', 'Pressurizer Heater — Off', 'Pressurizer Heater — Auto'], hl_watch: ['Tavg', 'Pressurizer Heaters (PZR)', 'Primary Pressure'] },
        /* THE WINDOW IS A TRANSIT, AND THE NUMBERS WERE STALE *(OWNER, 2026-09-02 playtest, #608
         * item 3, filed as a BLOCKER: "I couldnt open the valve, something was blocking it and the
         * step wasnt clear as to what i need to do")*.
         *
         * Two sourced numbers bound this window and BOTH STAY *(owner ruling, 2026-09-02, choosing
         * "Keep both numbers; fix content" over raising the lock or lowering the dial floor)*: the
         * 1600 psig power lock is Ginna TS Bases B 3.5.1 quoted verbatim in pwr2_shell.js, and the
         * 1700 psig dial floor is WTSM 10.2's operator span (ML11223A287), which already carries a
         * ruling that it stays. They are consistent in a real plant precisely BECAUSE a real crew
         * arms the accumulators during the climb rather than at the park point.
         *
         * What was wrong is that this step read as something you do once you have arrived. Measured
         * on the authored ride: the window opens at T+34.8 min (665 psia) and shuts at T+97.4 min
         * (1615 psia), and the plant then PARKS at 1713 psia — above the lock, permanently. The
         * step's own prose said "about 33 to about 104 plant-minutes", which is wrong at both ends,
         * and quoted a "600 psi cover gas" that is `p_min_mpa` in pwr2_eccs.js — a constant that is
         * READ NOWHERE. The tank's LIVE pressure comes from `p0_mpa` and measures 665 psia.
         *
         * The step states the measured 665 psia, and SO DOES THE MANUAL SET NOW *(OWNER RULING,
         * 2026-09-03, #609: "Change the manual to 665 psia")*. When this step was written the two
         * disagreed — the manuals documented a "600 psi cover gas" in eleven places across 04, 05
         * and 12, including 12's trust-class table where it was listed as a structural real-plant
         * setpoint — because that figure is `p_min_mpa`, the LCO MINIMUM, a constant read nowhere.
         * The tank runs on `p0_mpa`, the sourced 650 psig normal cover pressure (WTSM T5.2-2),
         * which this set prints absolute as 665 psia. Swept under Rev 17's pending row.
         *
         * The RHR suction valve's autoclosure interlock is ALSO 600 psi and is UNCHANGED — five
         * correct sites for every accumulator one, so do not sweep this number on the string.
         *
         * No alarm says the window is CLOSING: accum_aligned is the opposite polarity (it fires when
         * the valve is OPEN below 1600 psig / 1615 psia), so it lights at this step's open and goes
         * out at the lock in step 10 (lane/accum 2026-12-21; before, with the valve shut, the only
         * alarm between 665 and 1615 psia was rhr_not_aligned at 591 psia). The board cue is the CLOCK (#619 item 13 / #627): the
         * plant drops to real time at the cover gas and refuses to accelerate until the valve is
         * open, and since #627 this step is the ACTIVE one while it does — its predecessor ticks
         * at the same crossing. The clock is still stated in that predecessor's `note`, because a
         * player reads it before the ride, not during it.
         *
         * (That predecessor was the SET PZR PRESSURE dial step until #755 item 11 retired it,
         * 2026-09-15. It is now the HEATER press, and the 4.585 MPa cover-gas acceptance moved
         * onto it unchanged — so #608's and #627's rulings still hold, on the step that carries
         * them now.) */
        /* NOT "the green ring" (#653 S-8, 2026-09-15 layman playtest): there is no green in the
         * highlight vocabulary — `hl` draws a CYAN pulsing halo, rgba(90,240,255,…), since #743.
         * Named by BEHAVIOUR rather than colour so a palette change cannot make it wrong again. */
        { text: 'Open the valve to the accumulators, the emergency water tanks, between 665 and 1615 psi.',
          do: [{ t: 'Press the accumulator valve to open it (just above the ACCUMULATORS tile, left of ECCS INJ FLOW).', rows: [0, 1] }],
          alarm: 'Expect an alarm for accumulators still lined up.',
        why: 'The accumulators are tanks of water and boron, pushed by nitrogen gas at 665 psi. If the pressure in the reactor coolant falls below that, they push their water into the plant. That is why their valve stays shut while the plant is cold and pressure is low. Above 1615 psi an open valve cannot be shut.',
          aim: 'With the valve open, the accumulators add water by themselves if the plant loses pressure.',
          wait_speed: 1, speed_text: true,
          note: 'Above 1615 psi you can still open it, but you cannot close it again.',
          control: 'Accumulator valve', target: 'ACCUMULATORS tile reads ARMED',
          cmd: { action: 'open_accumulator_valve' }, hold: 10,
          accs: [{ p: 'accumulator_valve_open', op: '>', v: 0,
                   tick: 'ACCUMULATORS tile reads ARMED',
                   /* lane/accum 2026-12-21: the setpoint moved 1000 psi -> 1600 psig (1615 psia, Ginna TS Bases B 3.5.1; 1000 was
                    * NUREG-1431's bracketed placeholder). MEASURED (WR_HLOG, typical seed 42): ON in step 9 at the open (first 1-min
                    * row 701.3 psia), OFF in step 10 at 1622 psia (1-min row) / 405.3 degF. The open is always under 1615, so no "If".
                    * Superseded measurement below kept for the record. */
                   /* LAYMAN 2026-12-21 S-1: the open lit Accumulators Still Lined Up (accum_aligned, caution, valve open below 1000 psia)
                    * and no step named it. MEASURED (scratch probe of run_walkthrough_routes, seed 42): typical ON at the open, 686.0 psia /
                    * 363.4 °F, OFF in step 10 at 1002.3 psia / 394.2 °F; every non-boil heat-up route ON 666-686 psia, OFF in step 10 at
                    * 1001.5-1014.3 psia. Not lit when the valve opens above 1000 psi (heater_auto_boil_1h lit at 962.7), hence the "If".
                    * `named_alarms` grades the name on the typical route (a caution counts as lit). */
                   note: 'You may see an alarm when the valve opens: Accumulators Still Lined Up. This is normal. It clears by itself when PRIMARY PRESSURE passes 1615 psi in step 10.',
                   label: 'ACCUMULATORS tile reads ARMED' },
                 /* #965 sweep: the valve opened BELOW the 665 psia cover gas (route acc_open_early_8, opened ~348 psia in step 8,
                  * MEASURED seed 42): the tanks dumped to 41.7 %, the pressurizer went solid, boron 938 -> 1303 ppm, and the
                  * leg completed with nothing said. No valve interlock (none sourced). The volume is graded here because the
                  * plant may not go above 1600 psig on them: Ginna TS Bases B 3.5.1 (ML20339A221), OPERABLE needs "the limits
                  * established in the SRs for contained volume", APPLICABILITY "in MODE 3 with RCS pressure > 1600 psig". 99.5 is
                  * the cooldown 13c floor of "100". The strand names a Rewind to step 8, whose checkpoint has the valve shut on
                  * this route. Typical: 100.00 % at this row. */
                 { cont: true, p: 'accumulator_volume_pct', op: '>=', v: 99.5, tick: 'ACCUMULATORS tile reads 100 %', label: 'ACCUMULATORS reads 100 %',
                   strand: { p: 'accumulator_volume_pct', op: '<', v: 99.5, rewind_to: 8,
                     text: 'ACCUMULATORS reads below 100 %. PRIMARY PRESSURE fell under 665 psi with the valve open, so the tanks emptied part of their water into the plant. Above 1615 psi the tanks must be connected and full (this sim asks for 100 %), and nothing on this board refills them. {rewind} Then leave the valve shut until PRIMARY PRESSURE reads 665 psi.',
                     industry: 'ACCUMULATOR VOLUME BELOW LIMIT: RCS pressure fell below cover gas with the isolation valves open. LCO 3.5.1 requires the accumulators OPERABLE (isolation valve open, contained volume within SR limits) in Mode 3 above 1600 psig; simulator floor 99.5 %, no fill path modeled. {rewind} Open the isolation valves only above cover-gas pressure.' } }],
          hl: ['Accumulator valve'], hl_watch: ['Accumulators', 'Primary Pressure'] },
        /* THE TEMPERATURE IS IN THE LINE ITSELF *(OWNER, 2026-09-03, #619 item 15: "step 9 is
         * looking for a temperature that it does not specify")*. It was in `target` and in the
         * acceptance line, both of which render — but the numbered instruction, which is what a
         * player reads first, said only "watch Tavg". A step that waits on a number names it. */
        /* RE-MEASURED 2026-12-21-develop-e (#860, pump heat follows density; WR_HLOG, seed 42, 600x): PRESSURIZER LEVEL peaks 34.2 % at
         * 384.5 °F in this step, back under 25 % at 424.5 °F (typical); heaters_early 34.3 % at 372.9 °F, 25 % at 413.3 °F; heater_off_8d 34.1 % at
         * 384.4 °F, 25 % at 425.2 °F. The figures below (41 % / 520 °F) were the faster pump heat's. */
        /* LAYMAN 2026-12-21 S-4a: "44 % near 280 °F ... 25 % by 435 °F" was pre-#952. MEASURED (scratch probe, seed 42): PRESSURIZER
         * LEVEL peaks 41.34 % at 418.9 °F inside this step, below 25 % at 522.6 °F (24 % at 529.1); non-boil mistake routes 41.3-42.2 %
         * at 409-420 °F, 25 % at 518-525 °F. Boiling routes (heaters off in step 8) differ and carry their own strand. */
        { text: 'Let the pumps heat the plant to 542 °F.',
          do: [{ t: 'Watch SUBCOOLING MARGIN (how far the water is below boiling) rise to about 140 °F, then fall.', rows: [0] },
               { t: 'Wait for AVG COOLANT TEMPERATURE to read 542 °F.', rows: [1] },
               { t: 'Do not move the rods or change BORON.', rows: [0, 1] }],
          alarm: 'Expect alarms for low coolant temperature, low and very low pressurizer pressure, high pressurizer level and turbine trip / low steam demand.',
        why: 'The pumps do all the heating, so AVG COOLANT TEMPERATURE rises while REACTOR POWER stays at zero. Water expands as it warms, so PRESSURIZER LEVEL rises to about 43 % near 445 °F. Then level control lets the extra water out, and the level is back to about 25 % by 542 °F, the right level for a plant this cool. SG PRESS, the steam generator\'s pressure, rises toward 1020 psi. In step 12 you set the steam dump to hold it there.',
          predicts_alarms: ['pzr_pressure_lolo', 'pzr_pressure_low', 'turbine_trip', 'pzr_level_dev_high'], aim: 'The pumps warm the plant to operating temperature (Hot Standby) without using the reactor.',
          /* 600x, NOT 3600x (OWNER RULING, 2026-10-14: "Change as you recommend", relations plan: heatup 11 capped at
           * 600x). 3600x was the rung the 30 s rule gave `hold: 40000`; at it the whole ride is about 5 s of wall and the
           * relation row below is over before it can be watched. MEASURED, routes harness at 600x, seed 42: the step is
           * 295.5 plant-min (29.6 s wall) typical, 282.0 (28.2 s) with Continue noticed 120 s late. */
          wait_speed: 600, speed_text: true,
          control: '(observe)', target: 'AVG COOLANT TEMPERATURE 542 °F or higher, REACTOR POWER still 0 %',
          wait_hint: false,   /* was `true`: the substep-format warp line below is the one speed line (workbench-f) */
          hold: 40000,
          saw: { p: 'tavg_c', op: '>', v: 150 },
          /* THE CHART THIS LEG IS LED BY (relations plan): Tavg and its margin, with PRIMARY PRESSURE and SG PRESS for
           * the reason the margin turns. 6 h is the 600x rung that holds the whole ride. Held from here to the leg's end. */
          trend: ['tavg', 'subcool', 'pressure', 'steam_p'], window: 21600,
          pair: ['tavg', 'subcool'],
          /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led, one
           * graded relation per leg; inbox/670_redesign/relations_plan.md): heatup closes in on saturation (Tier A,
           * subcooling is the margin). `moves` LATCHES and owes the whole 600 s window, so it cannot tick on entry.
           * Hard Rule 1: both channels grade the board INSTRUMENTS, and that moves the tick. MEASURED, routes harness,
           * per-broadcast trace of this step, 600 s windows, seed 42 typical:
           *   - [2026-12-17: the bullets below predate #952 and are history. Re-measured: the tile arrives at 137 °F
           *     (687 psia), pegs 211-283 plant-min, row ticks after the peg; see 10a's own comment.]
           *   - THE GAUGE IS PEGGED FOR TWO-THIRDS OF THE RIDE. The SUBCOOLING MARGIN instrument tops out at 83 degC
           *     (149.4 degF) and sits there until 205.5 plant-min in (Tavg 465 degF, true margin 147.5 degF). The plan's
           *     81.5 plant-min tick was the TRUE margin (true_state), which no tile draws -- INHERITED and refuted here.
           *   - (Underneath the peg the true margin first RISES 293 -> 299 degF: the heaters carry PRIMARY PRESSURE 701 ->
           *     1727 psia over the first ~75 plant-min. Invisible on the board.)
           *   - Off the peg, every degree of heatup is a degree off the margin: Tavg +10.1 / margin -9.8 degF per 10
           *     plant-min at 220 min, +8.1 / -8.0 at the step's end (545.6 degF). No late entry can strand it.
           *   - The row ticks 216.5 plant-min in (Tavg 477 degF); the 542 degF row 294.5, 78 plant-min (7.8 s wall) later.
           *     Seed 7 217.0. Continue 120 s late 203.0 (step 283.0). double_rcp, pressure_sp_high, rewind_mid_heaters:
           *     identical to typical; dump_auto_early 217.0 (step 295.0). */
          accs: [{ p: 'tavg_c', op: 'moves', dir: 'up', v: 2.778, window: 600, with: { p: 'subcooling_c', dir: 'down', v: 2.778 },
                   hl_watch: ['Subcooling Margin', 'Tavg'],
                   /* LAYMAN 2026-12-20 S-4: the reviewer saw 149 at the LEG's load and no rise. MEASURED (verifier, seed 42): 149.4 degF is
                    * the tile's limit (instrument range -28..83 degC); step 10 opens at 137.4 degF, reaches the top ~24 plant-min in, sits
                    * there ~73 plant-min (the true margin peaks 174 degF), then falls to 72 degF at 542 degF. */
                   /* 2026-12-21 (cautions sweep): Pressurizer Level Above Program (pzr_level_dev_high, caution) lit here unnamed. MEASURED
                    * (run_walkthrough_routes, seed 42): typical ON at +840 s, 833 psia / 379.3 °F, OFF in this step at 1729 psia / 465.8 °F
                    * (+5790 s); seeds 7 and 123 and 12 of the non-boil mistake routes ON 365-380 °F, OFF 465-467 °F; the boiled-plant routes
                    * later (472-521 °F). Lit on the chained heat-up both rounds. `named_alarms` grades it on the typical route.
                    * NOTE REMOVED 2026-12-21-develop-e (#860, pump heat follows density: cold heat-up 84.7 -> 61.0 degF/hr). On the
                    * slower heat-up level control keeps up: MEASURED (run_walkthrough_routes, seed 42) the caution never lights in step
                    * 10 on the typical route or the chained heat-up, PRESSURIZER LEVEL peaks 34.2 % here. It still lights where the loop
                    * boils (heater_off_10_watch, at the break), where "expected, leave it" would be the wrong advice.
                    * BUT IT LIGHTS ON THE CHAINED SECOND HEAT-UP (chain:pwr_heatup#2, from the cooldown's Mode 5 at 197.6 °F): MEASURED
                    * (WR_HLOG, seed 42) ON at 373.6 °F / 896 psia, OFF at 420.9 °F / 1725 psia, level peak 37.6 % at 397.4 °F; unnamed it
                    * redded `named_alarms` on part C. So the note is back HEDGED ("can light", graded only on the second half) and
                    * conditioned on the margin, so a boiling plant is not told to leave it. */
                   note: 'You may see an alarm near 400 °F: Pressurizer Level Above Program. Water expands as it warms, so the level rises. This is normal while SUBCOOLING MARGIN stays high, so leave it alone. Level control lets the extra water out, and the alarm clears by itself near 495 °F.',
                   tick: 'AVG COOLANT TEMPERATURE rising while SUBCOOLING MARGIN falls',   /* RE-MEASURED 2026-12-17 (layman #952 S-2, typical seed 42): since #952 the tile ARRIVES at 137 °F and climbs, pegs at 149.4 °F (83 degC, its scale top) from about 211 to 283 plant-min, then falls (71.8 °F at the step's end). The old "come off its top" skipped the climb the player sees first. */
                   label: 'On the chart, AVG COOLANT TEMPERATURE rises 5 °F within 10 plant-minutes while SUBCOOLING MARGIN falls 5 °F',
                   /* #965: on a plant already boiling the margin reads 0 and can never fall 5 °F (MEASURED, player route
                    * mxtp0xvr: subcooling 0.0 from 15,600 plant-s to the end, 27,093). Informs only; nothing latches. */
                   /* #965 round 2 (critic MEDIUM 1): HEATER put in AUTO an hour after the loop boiled in step 8 (route
                    * heater_auto_boil_1h, MEASURED): step 10 opens at 521.3 degF / 981 psia, margin 20.7 degF and RISING (the heaters
                    * are still climbing), Tavg passes 542 degF 33.5 plant-min in with the margin at 52.8 degF, and settles at 551.6;
                    * the margin never falls, so this row stranded 2000 plant-min with nothing said. The relation is gone, so the row
                    * stands down, but ONLY on a subcooled loop (margin above 20 degF, the 8e threshold): the boiling strand below
                    * stays authoritative. Never armed on the typical route (the row ticks at 216.5 plant-min, Tavg 477 degF). */
                   overtaken: { p: 'tavg_c', op: '>', v: 283, and: [{ p: 'subcooling_c', op: '>', v: STRAND_8E_SUBCOOL_C }],
                     label: 'AVG COOLANT TEMPERATURE reached 542 °F while the heaters, turned on late, were still raising SUBCOOLING MARGIN, so it never fell' },
                   strand: { p: 'subcooling_c', op: '<', v: STRAND_SAT_C, rewind_to: 8,
                     text: 'SUBCOOLING MARGIN reads near 0 °F, so the coolant is boiling. The margin cannot fall any further, and this line can never be checked off. The heaters were off in step 8, so PRIMARY PRESSURE stayed low while the pumps heated the water. {rewind} Then press AUTO under HEATER when step 8 asks for it.',
                     industry: 'RCS AT SATURATION, SUBCOOLING NEAR 0 °F. PZR heaters were not in AUTO during step 8; RCS pressure tracked saturation. Step acceptance cannot be met. {rewind} Place PZR heaters in AUTO at step 8d.' } },
                 { p: 'tavg_c', op: '>', v: 283,
                   hl_watch: ['Tavg'],
                   tick: 'AVG COOLANT TEMPERATURE 542 °F or more',
                   /* 2026-09-25, AGENT-DRAFTED (layman pass 5): MEASURED on the route gate's chain, seed
                    * 42, both heatups -- `pzr_pressure_lolo` (1800 psia, critical outside Modes 4-5)
                    * and `pzr_pressure_low` raise in this step at 1726 psia as the plant enters Mode 3
                    * with the pressure setpoint at its 1700 psi floor; the step ends at 1715 psia.
                    * STALE SINCE #952, RE-MEASURED 2026-12-17 (every pwr_heatup route): Mode 3 now comes in step 8 at
                    * 582 psia, so all three are lit for the whole of this step (Very Low clears at 1803 psia in step 13,
                    * Low at 2175). "near the end" became "since step 8"; `named_alarms` grades the names. */
                   note: 'Expect four alarms, lit since AVG COOLANT TEMPERATURE passed 350 °F and the plant entered Mode 3, Hot Standby: Low Coolant Temperature (it clears near 533 °F), Pressurizer Pressure Very Low, Pressurizer Pressure Low, and Turbine Trip / Low Steam Demand. This is normal. Pressurizer Pressure Very Low stays lit while PRIMARY PRESSURE is under 1800 psi, even while pressure rises.',   // layman chain pass 2 S-8 (2026-10-15): read critical at 1711 psi rising; pzr_pressure_lolo setpoint 1800 psi (layers/control/pwr_control.js)
                   label: 'AVG COOLANT TEMPERATURE 542 °F or higher' }],
          /* ⚠ AND THE LONG RIDE DECLARES THE ONE THE RIDE ITSELF CAUSES (same 2026-09-14 ruling).
           * This is the leg's longest hold — 40,000 s — i.e. exactly where the player is at 600x.
           *
           * THE CAUSATION IS MEASURED (2026-09-20, the same sweep as step 9): `low_tavg` [warning]
           * goes clear -> active at t = 20350 s, inside this step's t = 3434 -> 43419 s window, and
           * re-arrives five times over the following 25 s (measured before the 2026-12-21 1 degF reset
           * differential, #883, which stops the re-arrivals). It is `low_tavg` twice over: the alarm
           * is reclassified to `status` in Modes 4/5 (`pwr_control.js` COLD_MODES) so it is silent
           * while the plant is cold; THIS step carries the plant out of the cold modes with Tavg
           * still under the 278 degC (532.4 degF) setpoint, which un-reclassifies it to a WARNING
           * — and this step's own target, 542 degF (283 degC), is what clears it again. A warning
           * that arrives because the step is working and leaves when the step is done.
           *
           * ⚠ ITS SAVING IS UNPROVEN ON THIS ROUTE, AND THE REASON IS NOT THE ONE THAT WAS FILED.
           * The end-to-end run with `attentionStops` ON drops the clock exactly ONCE on this leg,
           * at step 9 — not here. A parked 2026-09-15 draft attributed that to `rhr_not_aligned`
           * still standing; MEASURED, IT IS NOT — that alarm is gated on `plant_mode in [4,5]` and
           * its condition has gone by the time this fires. What actually holds `_boardQuiet` false
           * at t = 20350 is THREE alarms that re-classified out of `status` when the plant left the
           * cold modes and so never transitioned clear -> active: `pzr_pressure_low` [warning],
           * `pzr_pressure_lolo` [critical] and `turbine_trip` [warning], all unacknowledged. They
           * are correct for a plant at 665 psi mid-heatup; pressure is not raised until step 14.
           *
           * SO WHY DECLARE IT. The ruling asks a step to declare what it CAUSES, and that is what
           * is measured. The route is one route: a player who acknowledges those three — which the
           * board invites — makes it quiet, and then each of the five `low_tavg` arrivals is a drop
           * on a 40,000 s ride. This declaration is the only thing standing between that player
           * and a 1x heatup. */
          /* + THE THREE 11b NAMES (cycle layman pass S-3, 2026-10-15): the card tells the player to expect them, and the
           * typical route raises all three in this step (MEASURED seed 42, at 1726 psia, with low_tavg) -- by
           * re-classification out of status, so today they never drop the clock; declared so an acknowledged-and-
           * cleared one coming back is not read as a casualty either. Expected consequences, no action asked. */
          expect_alarms: ['low_tavg', 'pzr_pressure_lolo', 'pzr_pressure_low', 'turbine_trip'],
          /* ⚰ THE RHR WATCH IS GONE FROM THIS STEP *(OWNER, 2026-09-20, #796 item 1: "step 11 in
           * mode 5-3 walkthrough highlights the RHR card when its just a wait for coolant temp
           * step.")*, and the justification that stood here was about a DIFFERENT LEG'S STEP 11.
           *
           * It read: "The `note` makes COOLDOWN RATE on the RHR card the number to watch and names
           * HX SPLIT as this leg's only rate lever (#744 template pass)." Both halves are true of
           * `pwr_cooldown` step 11, which carries exactly that note and rings the RHR card. THIS
           * step has NO `note` at all, and this leg has no rate lever — the 100 °F/hr limit was
           * ruled OUT of the heatup (see the block below), because a heatup's rate is what pump
           * heat does whether the player likes it or not. A step-number collision between two legs
           * put a correct sentence on the wrong step, and the ring followed the sentence.
           *
           * RHR IS ALSO ALREADY SECURED BY THE TIME THIS STEP RUNS — the 585 psig autoclose fires
           * during the ride, which is what step 12's acceptance then asserts. So the cue pointed at
           * a system the player can neither read anything from nor act on.
           *
           * STEPS 1 AND 12 KEEP THEIRS, and the difference is the point: step 1 verifies the cold
           * lineup with RHR in service, and step 12 is graded on RHR being GONE. A watch ring has
           * to name something the step is actually about. */
          /* ⚠ THE 100 °F/hr HEATUP-RATE LIMIT IS OUT OF THIS LEG ON PURPOSE — DO NOT "RESTORE" IT
           * *(OWNER RULING, 2026-09-14/15, on options put as "put it back in a step / put it in a
           * note / leave it out": selected "Leave it out of the walkthrough")*.
           *
           * It used to live in this leg's `cautions[]`, and #755 item 2 retired that field from
           * the pwr2 pool entirely, so the limit went with it. The next reader will meet a heatup
           * walkthrough with no rate limit in it, check the cooldown leg, find one there, and
           * file a missing-content defect. It is not missing; it was ruled out. THE COOLDOWN LEG
           * KEEPS ITS 100 °F/hr — see `pwr_cooldown`'s HX SPLIT step — and that asymmetry is the
           * ruling, not an oversight: the cooldown's rate is something the player SETS with a
           * lever he is told to move, and this heatup's rate is what pump heat does whether he
           * likes it or not. `Manuals/` is unchanged and still carries the limit; a walkthrough
           * is not the manual. Same record in `Blueprint/WALKTHROUGH_STEPS_OWNER.md`. */
          /* SUBCOOLING MARGIN, NOT PRIMARY PRESSURE OR SG PRESS *(OWNER, 2026-11-03, #825: "step 10 has PRIMARY
           * PRESSURE highlighted when it should have SUBCOOLING MARGIN highlighted. primary pressure is never mentioned
           * in the step.")*. The step authors no `hl`, and neither substep authored its own lists, so the board fell back
           * to this step-level `hl_watch`, which named PRIMARY PRESSURE and SG PRESSURE (the chart's reason-why series)
           * and not the tile 10a asks the player to watch. 10a now lights SUBCOOLING MARGIN and AVG COOLANT TEMPERATURE,
           * 10b AVG COOLANT TEMPERATURE alone. */
          hl_watch: ['Tavg', 'Subcooling Margin'] },
        /* THE EFFECT ACCEPTANCE FOR THE LETDOWN STEP (#624 item 25). The orifice step's own tick
         * reads the SELECTOR; this reads the PLANT, after the transfer has actually happened —
         * RHR gone (the 585 psig autoclose fired during the ride) and letdown still flowing,
         * which at this point can only be the orifices. Two entries, because either one alone
         * passes on the wrong plant: flow > 0 is satisfied by a cross-connect still in service,
         * and RHR out is satisfied by a plant with no letdown path at all. */
        { text: 'Confirm water still leaves through letdown now that RHR has closed.',
          do: [{ t: 'Check ISOLATE is lit on the RHR card.', rows: [0] },
               { t: 'Check LETDOWN reads above 0 gpm (VOL CONTROL TANK box).', rows: [1] },
               { t: 'OPEN is not lit on the LETDOWN card. Press OPEN.', rows: [1], fix: true, until: { p: 'letdown_open_lit', op: '>', v: 0.5 } }],   /* layman #952 S-6 (2026-12-17): was "only through the orifices", a word no board label carries */
        why: 'The RHR inlet valve closed by itself when PRIMARY PRESSURE passed 600 psi, as it is designed to. Letdown (the LETDOWN card) is now the only way out, about 11 gpm here. A reading of zero would mean water is going in and none is coming out.',
          aim: 'The charging pump keeps adding water. Without letdown, the pressurizer would fill completely with water.',
          wait_speed: 1, speed_text: true,
          accs: [
            { p: 'rhr_active', op: '<', v: 1,
              tick: 'ISOLATE lit on the RHR card',
              label: 'ISOLATE lit on the RHR card (its inlet valve closed by itself)' },
            { p: 'letdown_flow_actual', op: '>', v: 0,
              tick: 'LETDOWN above 0 gpm',   /* #965 round 2: the 17 % cut fires when a boiled loop's bubbles collapse (MEASURED heater_auto_boil_14m: isolated in step 8, PRESSURIZER LEVEL 100 % through step 11, the row unmet 30 plant-min) */
              label: 'LETDOWN above 0 gpm' },
          ],
          /* A VERIFY STEP HAS NOTHING TO PRESS, SO IT PULSES NOTHING (#744 template pass). Both
           * cards were in `hl`, the "act on this" list, on a step whose whole content is two
           * readings — and whose `note` says to press OPEN only IF letdown reads zero, which
           * is a conditional the pulsing ring cannot express. Steady on both. */
          hl_watch: ['Letdown Orifices (CVCS)', 'Residual Heat Removal (RHR)', 'Letdown Flow'] },
        /* THE HEAT SINK (#629, 2026-09-05). Filed by the owner as "the plant rides onto the
         * atmospheric dump valve and pressure stalls". The stall did not reproduce on this route
         * — pressure kept climbing at 26 psi/min straight through 1920 psia to the acceptance —
         * but the RIDE-ONTO-THE-ADV half is real and measured, and it was UNAVOIDABLE from the
         * board: `cold_shutdown` boots `dump_mode: 'off'` and the shell mapped AUTO to Tavg mode
         * unconditionally, so pressing AUTO changed nothing (measured: byte-identical trace, that
         * valve at 7.6 %, dumps 0.0 %) and the DUMP SETPOINT box was an orphan on every plant a
         * player heats up. The shell now selects steam-pressure mode when the turbine is tripped,
         * which is WTSM 11.2's own mode assignment.
         *
         * ⚠ #629's EXPLANATION FOR THE NO-OP IS REFUTED, re-measured 2026-09-08 (#646). It was
         * "the Tavg turbine-trip controller only opens above 557 °F (291.67 °C), ABOVE the
         * 1040 psig atmospheric dump valve". #508/#645 moved the anchor to 547 °F (286.11 °C),
         * 4.2 °F (2.3 °C) BELOW that valve's 551.2 °F (288.4 °C) saturation, and the ordering
         * inverted. The same heatup ride, three lineups, cold to Mode 3 + 2 plant-hours of park:
         *     pressure mode   547.2 °F / 1005 psig · valve SHUT  ·      0 lbm vented
         *     tavg mode       547.4 °F / 1006 psig · valve SHUT  ·      0 lbm vented
         *     never selected  551.6 °F / 1042 psig · valve 8.1 % · 11,005 lbm vented
         * So the press is NOT a no-op any more — it is worth 4.4 °F (2.4 °C), 37 psi and those
         * 11,005 lbm — but the mode it selects is no longer what buys that; PRESSING IT AT ALL is.
         * The step stays exactly where it is and for the SOURCED reason: pressure mode is the only
         * mode that reads the DUMP SETPOINT box, which is what the cooldown leg later walks down.
         *
         * WHY IT SITS HERE and not before the ride: in pressure mode the controller does nothing
         * until the secondary reaches the 7.03 MPa setpoint, which it does at the END of the ride,
         * so an earlier press has no observable effect for plant-hours. It also costs overshoot —
         * measured on pwr2_dumpctl directly over a 2.0 -> 7.6 MPa header ramp, selecting the mode
         * at 275 psig winds the PI integrator to its -30 clip and the dumps then do not crack
         * until 7.155 MPa (1023 psig), against 7.031 MPa (1005 psig) when the mode is selected at
         * the anchor. 18 psi of overshoot, still 17 psi under the atmospheric dump valve, so this
         * placement is a preference for an immediately observable press, not a safety necessity.
         *
         * THE RIDE'S OWN `hold: 40000` STILL TRANSITS THE VALVE in the replay (11.1 plant-hours
         * carries Tavg to 288.69 °C — re-measured 2026-09-08, unchanged), but its ACCEPTANCE
         * releases at 283 °C / 541.4 °F — 9.8 °F (5.4 °C) BELOW the 551.2 °F (288.4 °C)
         * saturation of the valve's 1040 psig setpoint. A player who follows the checklist gets
         * here first. That is #608's lesson read backwards: there a realistic hold MASKED an
         * unsafe acceptance; here an over-long one makes the replay the harder ride.
         *
         * Graded on the SELECTION (`steam_dump_auto`, control_state), because the dumps carry
         * 0.4-2.9 % once they are holding the anchor and the valve position cannot tell an
         * in-service controller from a shut one. The EFFECT is asserted in the Mode 3
         * confirmation below, which reads the atmospheric dump valve and the header pressure. */
        { text: 'Set the steam dump to hold steam pressure (SG PRESS) at 1020 psi.',
          do: [{ t: 'Check DUMP SETPOINT reads 1020 psi.', rows: [0] },
               { t: 'DUMP SETPOINT does not read 1020 psi. Type 1020 in it and press Enter.', rows: [0], fix: true, until: { p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034 } },
               { t: 'Press AUTO on the STEAM DUMP card.', rows: [1] }],
        why: 'The plant now makes more heat than it needs, and the steam dump sends the extra to the condenser. Without it, the ATMOS DUMP valve would release steam outdoors. Real plants hold pressure this way whenever the turbine is off.',
          control: 'Steam Dump', target: 'AUTO lit on the STEAM DUMP card, status reading STM PRESS',
          cmd: { action: 'set_steam_dump', mode: 'auto' }, hold: 10,
          aim: 'Without the steam dump, SG PRESS would rise until the ATMOS DUMP valve releases steam outdoors.',
          wait_speed: 1, speed_text: true,
          /* 13a (OWNER RULING, 2026-09-25, selected "Both A and B" — option text, not his words): the
           * DUMP SETPOINT box is checked BEFORE AUTO. Measured on one plant (cooldown walkthrough,
           * then this one, seed 42): the cooldown walks the box down to 1.36 MPa (197 psi), and
           * AUTO against it opened the dump to 100 %, SG PRESS fell from 1022 psi and safety
           * injection tripped the reactor on low steam pressure during step 14. Same band as
           * `pwr_startup` 3b: 7.0327 +- 0.0034 MPa, every value the whole-psi box draws as 1020. */
          accs: [{ p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034,
                   hl: ['Dump Setpoint'], hl_watch: ['SG Pressure'],   // active only when the box needs setting (#809 quality pass)
                   tick: 'DUMP SETPOINT 1020 psi',
                   label: 'DUMP SETPOINT reads 1020 psi' },
                 { p: 'steam_dump_auto', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   tick: 'AUTO lit on the STEAM DUMP card',
                   label: 'AUTO lit on the STEAM DUMP card' }],
          /* THE BUTTON, NOT TWO NAMES FOR THE CARD (#744 template pass). 'Steam Dump' and
           * 'Dump SP' both resolve to `imrop5ouw7h` — the same two-labels-one-ring defect as the
           * VERIFY step earlier in this leg, here on the step that finally presses AUTO. The
           * status readout goes in the watch list because the step's own `target` names it
           * ("status reading PRESS") and it is the board's evidence the mode took. */
          hl: ['Steam Dump — Auto'],
          hl_watch: ['Steam Dump', 'Steam Dump Status', 'SG Pressure', 'Dump Setpoint'] },
        { text: 'Raise PRIMARY PRESSURE to normal operating pressure.',
          do: [{ t: 'Check AUTO is lit on the ECCS (emergency core cooling) card. If not, press AUTO.', rows: [0] },
               { t: 'Type 2235 in SET PZR PRESSURE and press Enter.', rows: [1, 3], until: { p: 'pressure_setpoint', op: '~', v: 15.40976, tol: 0.00344 } },
               { t: 'Check AUTO is lit under HEATER. If not, press AUTO.', rows: [2, 3], until: { p: 'heater_auto', op: '>', v: 0 } },
               { t: 'Wait for PRIMARY PRESSURE to read above 2200 psi.', rows: [3] },
               { t: 'If TRIP BLOCKS flashes on the way, leave it alone.', rows: [3] }],
        why: 'Above 1972 psi, emergency injection turns back on by itself, and it starts if SG PRESS falls to 328 psi. SG PRESS now reads near 1020 psi, far above that, so it is safe to raise pressure. This is why you waited until the plant was hot.',
          aim: 'The steam side is hot now, so emergency injection will not start when pressure passes 1972 psi.',
          /* no step-level `speed_text` since #809 item 8 split this into 14a (1x) and 14b (600x): each
           * substep prints its own rung, and the step line repeated 14b's "600x" (layman 2026-09-28) */
          wait_speed: 600,
          control: 'Pressure SP', target: 'SET PZR PRESSURE 2235 psi; PRIMARY PRESSURE above 2200 psi',
          /* THE AUTHORED HINT CONTRADICTED THE GENERATED SPAN, AND THE OWNER CAUGHT IT (#755
           * item 1, 2026-09-14, against this step: "WHICH IS IT, 1.5 PLANT HOURS OR 20
           * PLANT-MINUTES?"). The ⏩ line printed both — "About 1.5 plant-hours at 1×" off
           * `hold: 5400`, then this string's "About 20 plant-minutes on full heaters". The
           * authored half is the one that goes: `hold` is the dwell the replay proves the step
           * needs, so an authored number beside it is the same fact written twice. */
          cmd: { action: 'set_pressure_setpoint', mpa: 15.41 }, hold: 5400, wait_hint: false,
          /* TWO SUBSTEPS, SET THEN WAIT (#809 item 8, OWNER: "step 14 should be two steps. one
           * gated on setting the pressure to 2235 and the other waiting for pressure to read above
           * 2200. yes, change the pressure gate to 2200."). The runtime change this used to say it
           * needed is made: `pressure_setpoint` is now a CTL_PARAMS channel (instructor layer).
           * 14a: every value the whole-psi box draws as 2235 (2234.5-2235.5 psi, the same band shape
           * as 13a's DUMP SETPOINT). `~` re-grades, so a typo (the route gate's `pressure_sp_high`,
           * 2306 psi) holds 14a open on the card instead of surfacing at 15b.
           * 14b: every value the whole-psi tile draws above 2200 (2200.5 psi and up). MEASURED
           * (run_walkthrough_routes machinery, typical and pressure_sp_high, seeds 42/7): the climb
           * runs ~25 psi per plant-minute and crosses 2200 psi 21-22 plant-min after the box is
           * set, on the steep part of the curve; it slows only above ~2220 psi and enters step 15 at
           * 2232.4 psi (typical) / 2228.8 psi (pressure_sp_high), re-measured 2026-09-27 (#809
           * quality pass, WR_TRACE) — the 2293 psi was the typo route before 14a caught the typo. So 2200 is not on the asymptote and cannot dither. 600x is the rung the
           * 30 s rule gave `hold: 5400` (carried over). */
          accs_ordered: true,
          /* THE ECCS SWITCH BACK TO AUTO BEFORE P-11 (critic round 2, 2026-12-14). Cooldown 3c puts it in MAN, and
           * MEASURED by the critic at hot_full_power a LOCA after that STOP latched SI with 0.000 injection at 283 s
           * (AUTO first: 0.269). A fresh Mode 5 boot is already AUTO, so the row ticks on entry there; on the round
           * trip it is the press that gives the plant its automatic injection back. Graded on the light. */
          accs: [{ cmd: { action: 'set_hpi', auto: true },
                   p: 'eccs_auto_on', op: '>', v: 0, wait_speed: 1,
                   tick: 'AUTO lit on the ECCS card',   /* layman #952 S-5 (2026-12-17): MEASURED met on entry (tick 0.0 min) from the fresh Mode 5 boot; "Press" read as an order to a player whose light was already on */
                   label: 'AUTO lit on the ECCS card', hl: ['ECCS — Auto'], hl_watch: ['HPI/LPI'] },
                 { p: 'pressure_setpoint', op: '~', v: 15.40976, tol: 0.00344,
                   tick: 'SET PZR PRESSURE 2235 psi',
                   label: 'SET PZR PRESSURE reads 2235 psi', wait_speed: 1,
                   hl: ['Pressure SP'], hl_watch: [] },
                 /* #965 sweep: HEATER pressed OFF at step 10's entry and never AUTO again -- 10a and 10 tick (the margin falls
                  * with the pressure), then the pressure row below waited on a solid, boiling pressurizer (1021 psia, margin
                  * -0.1 to -0.7 degF) and stranded silently 270 plant-min. The heaters raise the pressure this step asks for, so
                  * the lineup is graded on the lamp (state, the #653 S-5 rule). Met on entry on the typical route (AUTO since 8d). */
                 { cmd: { action: 'set_heater', auto: true },
                   p: 'heater_auto', op: '>', v: 0, wait_speed: 1,
                   tick: 'AUTO lit under HEATER',
                   label: 'AUTO lit under HEATER', hl: ['Pressurizer Heater — Auto'], hl_watch: [] },
                 { p: 'pressure_mpa', op: '>', v: 15.1719,
                   tick: 'PRIMARY PRESSURE above 2200 psi',
                   /* layman #952 S-4 (2026-12-17): TRIP BLOCKS turned amber here with no word on the card. MEASURED, every
                    * pwr_heatup route reaching step 13 (typical seed 42): `lo_press` and `si_trip` blocked from the Mode 5
                    * boot until P-11 releases both at 1985 psia (13.69 MPa) in this row, which is the plant-taken release
                    * that flashes the button (noteTripBlockEvents). */
                   /* LAYMAN 2026-12-20 S-6: the reviewer never saw the flash in a 3 s climb at 600x. MEASURED (verifier): the cue LATCHES
                    * (tbUnacked; CSS bdMsgFlash, 1 s, infinite) until the panel is opened; blocks released at 1984.5 psia true, 12
                    * plant-min into step 13. So the note says it keeps flashing, and where the button is. */
                   note: 'Just above 1972 psi, TRIP BLOCKS on the ROD CONTROL card turns amber and flashes until you press it to open the panel. You do not have to act. The plant has turned the low-pressure trip and emergency injection back on by itself.',
                   label: 'PRIMARY PRESSURE above 2200 psi', wait_speed: 600,
                   hl: [], hl_watch: ['Primary Pressure'] }],
          /* 'Primary Pressure' is an INDICATION and belongs in the steady list (#744 template
           * pass) — the sibling first-stage step in this same leg already has it that way, and
           * the two now agree. Only SET PZR PRESSURE is pressed. */
          hl: ['ECCS — Auto', 'Pressure SP', 'Pressurizer Heater — Auto'], hl_watch: ['Primary Pressure', 'HPI/LPI'] },
        /* THE EFFECT ACCEPTANCE FOR THE STEAM DUMP STEP (#629), same shape as the letdown
         * transfer's. The dump step's own tick reads the SELECTION; these read the PLANT at the
         * end of the leg — the atmospheric dump valve SHUT and the header sitting on the anchor,
         * which together say the condenser is carrying the heat. Either alone passes on the wrong
         * plant: a shut valve is satisfied by a plant that has not got hot yet, and 7.03 MPa is
         * approached from below by any plant on its way up.
         *
         * ⚠ THE INJECTION THAT PROVED THEM LIVE HAS GONE HOLLOW, AND THE NEW ONE IS BELOW (#646,
         * 2026-09-08). The recorded one was "revert the shell's mode selection to the
         * unconditional 'tavg'": that used to read the valve at 8.60 % and the header at
         * 7.29 MPa (1042 psig) and redden EXACTLY these two. RE-RUN on this tree it reddens
         * NEITHER — 32/32 green — because after the #508/#645 re-anchor Tavg mode holds the plant
         * itself (valve 0.00 %, header 7.04 MPa). These two checks can no longer see WHICH mode
         * AUTO selected; they never could see it directly, they saw its consequence, and the
         * consequence is gone. That claim is gated where it belongs — `run_pwr2_shell` group M
         * asserts the published mode on BOTH branches and reds 161/162 under that same revert.
         *
         * INJECTION, CURRENT (HR10), measured 2026-09-08: DELETE this step's own `cmd` (the AUTO
         * press never issued, everything else untouched) and the valve reads 8.43 % with the
         * header at 7.29 MPa — EXACTLY these two go red, the other 30 stay green. That is the
         * defect this leg owns: whether the press reaches the plant and the plant answers over a
         * full heatup. The mode it selects is the shell's to prove. */
        /* ONE CONFIRM STEP, NOT THREE (2026-12-14, inventory row #149, coordinator ruling: "fold, don't delete",
         * the #823 precedent). Until then this leg closed on three steps that asked for nothing:
         * "Confirm Hot Standby." (14a-14d), "Confirm the reactor stayed shut down." (15a-15d) and "Confirm
         * the heatup made no fission power." (16a). Every row survives below, in the old order, with its
         * own measurement note; the leg is 14 steps from here, so a "step 15" or "step 16" of this leg in
         * a comment dated before 2026-12-14 is a row of step 14 now. The rows' bands and windows are
         * unchanged; the step history (#739 the dead `acc`, #807 the CONTROL ROD POSITION move, #809
         * the 30 s window, #685 the watch list) is in git at the parent of this change. `hold` 60 is the
         * old step 15's, the one row that needs a window filled (SOURCE RANGE steady, 30 s, x2). */
        { text: 'Confirm the plant is in Mode 3, Hot Standby.',
          do: [{ t: 'Check AVG COOLANT TEMPERATURE reads 544 to 549 °F.', rows: [0] },
               { t: 'Check PRIMARY PRESSURE reads 2200 to 2270 psi.', rows: [1] },
               { t: 'SET PZR PRESSURE does not read 2235 psi. Type 2235 in it and press Enter.', rows: [1], fix: true, until: { p: 'pressure_setpoint', op: '~', v: 15.40976, tol: 0.00344 } },
               { t: 'Check ATMOS DUMP reads 0 % and SG PRESS near 1020 psi.', rows: [2, 3] },
               { t: 'Check SOURCE RANGE is steady and STARTUP RATE reads −0.02 to +0.02.', rows: [4, 5] },
               { t: 'Check CONTROL ROD POSITION reads 0 and BORON STATUS reads HOLD.', rows: [6, 7] },
               { t: 'Check REACTOR POWER reads 0.0 %.', rows: [8] },
               { t: 'Check ACCUMULATORS reads ARMED and 100 %.', rows: [9, 10] }],
        why: 'In Hot Standby (Mode 3) the plant is hot and at pressure with the reactor shut down. SG PRESS near 1020 psi with the ATMOS DUMP shut means the steam dump is carrying the heat, and no steam is going outdoors. No gauge shows how far a reactor is from starting up. The signs of a shut-down reactor are a steady SOURCE RANGE count, STARTUP RATE at zero, the control bank in, and boron on HOLD. REACTOR POWER above 0 % would mean the reactor did some of the heating.',
          aim: 'This check catches pressure that never came up, steam escaping outdoors, or a reactor that is starting up. The startup walkthrough needs a reactor that is fully shut down.',
          hold: 60, wait_hint: false,   /* the replay must see the 30 s SOURCE RANGE window full: 2x (#809) */
          wait_speed: 10, speed_text: true,
          note: 'Steady means the count does not rise for about half a plant-minute. If SOURCE RANGE rises or REACTOR POWER is above 0 %, stop and find what moved: the control bank or BORON.',
          accs: [
            /* 14a/14b are the SAME bands `pwr_startup` step 1 grades — 285.83 +- 1.66 degC and 15.41 +- 0.244 MPa,
             * every value the whole-number tiles draw as 544 to 549 °F and 2200 to 2270 psi — because this
             * step's end state is that leg's start state. */
            { p: 'tavg_c', op: '~', v: 285.83, tol: 1.66,
              tick: 'AVG COOLANT TEMPERATURE 544 to 549 °F',
              label: 'AVG COOLANT TEMPERATURE 544 to 549 °F' },
            /* 14b's inline recovery. Since #809 step 13 holds the box at 2235 psi, so both measured routes
             * arrive inside the band (2232.4 psi typical, 2228.8 psi pressure_sp_high; 2026-09-27). The
             * recovery is for a player who retypes the box after step 13 ticks. */
            { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.244,
              tick: 'PRIMARY PRESSURE 2200 to 2270 psi',
              label: 'PRIMARY PRESSURE 2200 to 2270 psi' },
            { p: 'adv_valve_pct', op: '<', v: 1,
              tick: 'ATMOS DUMP 0 %',
              label: 'ATMOS DUMP 0 %' },
            { p: 'steam_pressure_mpa', op: '~', v: 7.03, tol: 0.15,
              tick: 'SG PRESS near 1020 psi',
              label: 'SG PRESS near 1020 psi' },
            /* 14e-14h, the old step 15 (OWNER RULING 2026-09-24, "Grade board readings"; #807 item 5 and #809
             * item 9 set the window). MEASURED from arrival on the typical route (seeds 42/7/123, 30 plant-min
             * held): the SOURCE RANGE row ticks at 30.2 / 31 / 36 s at 1x / 10x / 60x, zero un-ticks. The
             * short window cannot see a slow approach (an unattended dilution or a 200-step pull), so the
             * rod and boron rows read the two things that can add reactivity directly; 23 injected runs,
             * none completed while rods were out or boron was moving. `~` rows RE-GRADE: a `<` row
             * latches on entry and cannot see a pull made during the step. */
            { p: 'sr_counts_cps', op: 'steady', v: 0.12, window: 30,
              tick: 'SOURCE RANGE steady',
              label: 'SOURCE RANGE steady' },
            { p: 'startup_rate_dpm', op: '~', v: 0, tol: 0.025,   /* −0.025 to +0.025: every value the tile's toFixed(2) draws as −0.02 to +0.02 */
              tick: 'STARTUP RATE −0.02 to +0.02 DPM',
              label: 'STARTUP RATE −0.02 to +0.02 DPM' },
            { p: 'control_bank_steps', op: '~', v: 0, tol: 0.5,
              tick: 'CONTROL ROD POSITION 0',
              label: 'CONTROL ROD POSITION 0' },
            { p: 'boron_status_hold', op: '~', v: 1, tol: 0.5,   /* the tile's own HOLD test (instructor_layer) */
              tick: 'BORON STATUS reads HOLD',
              label: 'BORON STATUS HOLD' },
            /* 14i, the old step 16 (#685 gave it its watch ring). */
            { p: 'power_pct', op: '<', v: 1,
              tick: 'REACTOR POWER below 1 %',
              label: 'REACTOR POWER below 1 %' },
            /* Opus critic round 1 on the strand sweep: isolated tanks certified Hot Standby -- the volume row below
             * reads 100 % on a shut valve. Ginna TS Bases B 3.5.1 (ML20339A221): OPERABLE in Mode 3 above 1600 psig
             * includes the isolation valve open (LCO 3.5.1 / SR 3.5.1.1). Above 1615 psia the valve has no power, so
             * the way back is step 9's checkpoint (valve shut, pressure at the window). Typical route: open since 9. */
            { p: 'accumulator_valve_open', op: '>', v: 0,
              tick: 'ACCUMULATORS tile reads ARMED',
              label: 'ACCUMULATORS tile reads ARMED',
              strand: { p: 'accumulator_valve_open', op: '<', v: 0.5, rewind_to: 9,
                text: 'ACCUMULATORS reads ISOLATED. The valve was shut after step 9 opened it. In Hot Standby the tanks must be connected, and above 1615 psi the valve has no power to reopen. {rewind} Then open the valve again in step 9.',
                industry: 'ACCUMULATORS ISOLATED: LCO 3.5.1 requires the isolation valves open in Mode 3 above 1600 psig; valve power locked out above 1600 psig. {rewind} Re-open the isolation valves inside the window.' } },
            /* #965 sweep: tanks emptied AFTER step 9 armed them (route heater_off_at_10: HEATER OFF at step 10's entry,
             * pressure 685 -> 475 psia, ACCUMULATORS 80.07 %, MEASURED seed 42) reached Hot Standby unremarked. Same
             * basis and floor as 9b (Ginna TS Bases B 3.5.1: required in Mode 3 above 1600 psig); Rewind to step 9, whose
             * checkpoint has full tanks on every route that armed them inside the window. Typical: 100.00 %. */
            { p: 'accumulator_volume_pct', op: '>=', v: 99.5,
              
              tick: 'ACCUMULATORS tile reads 100 %', label: 'ACCUMULATORS reads 100 %',
              strand: { p: 'accumulator_volume_pct', op: '<', v: 99.5, rewind_to: 9,
                text: 'ACCUMULATORS reads below 100 %. PRIMARY PRESSURE fell back under 665 psi after the valve was opened, so the tanks emptied part of their water into the plant. Nothing on this board refills them. {rewind} Then keep HEATER in AUTO, so pressure only rises.',
                industry: 'ACCUMULATOR VOLUME BELOW LIMIT: RCS pressure fell below cover gas after alignment. LCO 3.5.1 requires contained volume within SR limits in Mode 3 above 1600 psig; simulator floor 99.5 %, no fill path modeled. {rewind} Maintain PZR heaters in AUTO.' } },
          ],
          hl: null,
          hl_watch: ['Tavg', 'Primary Pressure', 'SG Pressure', 'ADV', 'Source Range', 'Startup Rate', 'Control Rod Position', 'Boron Status', 'Reactor Power'] },
      ],
      guard: {
        never_melted: true,
        never: [
          { p: 'fuel_temp_c', op: '>=', v: 1200 },
          { p: 'reactivity_pcm', op: '>', v: 0 },
          { p: 'power_pct', op: '>', v: 1 },
        ],
      },
      outcome: 'The plant is in Mode 3, Hot Standby: hot, at pressure, with the reactor shut down. The control bank never moved. Boron is still near 938 ppm, the amount a cold plant needs. Startup Part 2 begins by lowering it.',
    },
    {
      id: 'pwr_startup', category: 'startup', manual_ref: 'PWR-T03', next: 'pwr_raise_power',
      clear_1m: true,   // a new startup is a new 1/M plot (layman pass 8 S-1, 2026-09-26)
      title: 'Mode 3, Hot Standby → Mode 1, At Power — startup to power',
      purpose: 'Start the reactor from Mode 3, Hot Standby. Make it critical, which means the chain reaction keeps itself going. Raise power past 5 % into Mode 1, At Power, then start making electricity with the turbine. About 2 to 2½ plant-hours.',
      from: 'hot_zero_power',
      prereq: ['Plant at Mode 3, Hot Standby: AVG COOLANT TEMPERATURE near 547 °F, PRIMARY PRESSURE 2235 psi, reactor shut down (auto-checked).', 'RCP FLOW on.', 'CONTROL ROD POSITION 0 of 627; SHUTDOWN ROD POSITION 627 of 627.'],
      /* MEASURED on hot_zero_power (2026-08-31, full stack): tavg 286.2 °C, 15.41 MPa,
       * boron 719 ppm, ρ −1,137 pcm, SR 502 cps. The boron row is the heatup→startup seam:
       * a pump-heat heatup arrives at ≈ 938 ppm. #870 (2026-12-09): step 2 sets 920 from either side. The notes
       * below that argue from 719 / 208 / 213 / 222 describe the plan before it; the bank positions they
       * quote are HISTORY, the mechanisms they measured are not. */
      precond: [
        { p: 'tavg_c', op: '~', v: 286, tol: 8, text: 'Hot: AVG COOLANT TEMPERATURE 532 to 561 °F' },
        { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.5, text: 'At pressure: PRIMARY PRESSURE near 2235 psi' },
        { p: 'power_pct', op: '<', v: 1, text: 'Reactor shut down: REACTOR POWER 0 %' },
      ],
      steps: [
        /* ⚠ THE OWNER'S LINE IS 23 WORDS AND W2 CAPS IT AT 20 — SHORTENED, NOT WAIVED
         * (2026-09-18 reconcile of this leg to `Blueprint/walkthrough_steps/02_mode3_to_mode1.md`).
         * His edit spells the pump out — "RCP FLOW" -> "Reactor Coolant Pump (RCP) FLOW" — which
         * takes a line that was EXACTLY at the cap to 23 words, and `run_style`'s
         * `checklist_text_words` is a SCORED check that fails on any step over 20. The three words
         * cut are the filler "the plant is"; his addition is what stays, because it is the content
         * half of the edit. Same remedy and same precedent as Mode 5 -> 3 steps 4 and 6, recorded
         * in `Blueprint/WALKTHROUGH_STEPS_OWNER.md`: "Shortened, not waived."
         * DO NOT "restore" the longer line from his file without moving a clause to `note`. */
        /* ⚠ STEP NUMBERS IN THE COMMENTS OF THIS LEG (2026-09-23 reconcile to the owner's new-format
         * `Blueprint/walkthrough_steps/02_mode3_to_mode1.md`). The count is still 17, but the middle
         * moved: OLD step 9 (the creep onto criticality) is now TWO steps — 9, the approach (the
         * creep `cmd`, rods-stopped + STARTUP RATE rows) and 10, the climb from critical (the INTER
         * RANGE / REACTOR POWER rows, `implied_by` intact); OLD step 10 (power 0.5 %) is now 11; OLD
         * step 11 (the SOURCE RANGE hand-off confirm) is FOLDED into 11's note. Steps 1-8 and 12-17
         * keep their numbers. Comments dated BEFORE 2026-09-23 below use the OLD numbering and are
         * left as the record they are; read "step 9" in them as 9+10 and "step 10" as 11.
         *
         * THE FORMAT: each step's `text` is the owner's goal line, each lettered substep is one HEAD
         * `accs` entry (`ask` = its action, `note`, `wait_speed`/`speed_text` = its "Suggested time
         * warp"), each further `()` line is a `cont` row. `why` is his Background. Steps whose
         * substeps carry their own speed line set `wait_hint: false`, or the generated ⏩ line
         * would print the same rung a second time on the card. */
        /* STEP 1 GRADES HIS TWO BANDS, NOT THE OLD 532-561 °F (2026-09-23). The shipped acceptance
         * was `tavg_c ~ 286 ± 8` (532 to 561 °F) and no pressure row; his check-offs are
         * 544-549 °F and 2200-2270 psi. Both tiles print whole numbers, so each end is its render
         * band's EDGE (#749): 543.5 °F renders "544" and 549.48 °F still renders "549"; 2199.6 psi
         * renders "2200", 2270.4 psi "2270". MEASURED, full stack, `hot_zero_power`, seed 42,
         * 300 s at 10x: instrumented AVG COOLANT TEMPERATURE 546.3-548.2 °F, PRIMARY PRESSURE
         * 2235-2242 psi, both rows met on 296 of 300 broadcasts (the other four are the five-sample
         * debounce). Margin to the band: 1.3 °F on the hot side. */
        /* ---- THE WHAT / WHY / HOW BRING-DOWN (2026-09-25, develop) ----
         * Every step below carries the owner's reworded file: `text` = line one (WHAT), `aim` = the
         * italic WHY, one lettered substep = one HEAD `accs` entry (`ask` = its line verbatim),
         * `why` = Background (paragraphs joined by a blank line; the card keeps the break). A warp
         * the substeps share is authored ONCE on the step (`wait_speed` + `speed_text`), a warp
         * that differs stays on its substep. Deviations from his text are listed in the step
         * file's Notes, "Bring-down record — 2026-09-25 (i)". */
        /* STEP 1 IS FOUR CHECK-OFFS (1a-1d). 1c "RCP FLOW reads ON": the RCP FLOW tile prints a
         * PERCENT (`rcs_flow`, the low-flow trip's own channel), not the word ON — graded on that
         * tile at 89.5 % or more (the "90" render floor, the low-flow trip setpoint); MEASURED
         * 100.2 % on the preset, 100.5 % on the chained arrival. 1d "STARTUP RATE reads 0.00 DPM"
         * is graded on the band the heatup's last step already uses, ±0.025 (the tile draws
         * −0.02 to +0.02), NOT on the "0.00" render band (±0.005). MEASURED, full stack, after the
         * chained arrival: the channel flickers −0.014 to +0.015 on a still plant and sits inside
         * ±0.005 on only 476 of 600 samples, so the strict band un-ticks and re-ticks for as long
         * as the step is up. `latch: true` was tried and REJECTED: the replay grades a step with
         * no `hold` on ONE snapshot (it read +0.02), and a 10 s hold to give it ticks moved the
         * replay's 1/M prediction 213 -> 212 and reddened four downstream step-9/10/12 checks. */
        { text: 'Confirm the plant is in Mode 3, Hot Standby.',
          do: [{ t: 'Check AVG COOLANT TEMPERATURE reads 544 to 549 °F.', rows: [0] },
               { t: 'Check PRIMARY PRESSURE reads 2200 to 2270 psi.', rows: [1] },
               { t: 'Check RCP FLOW reads about 100 % and STARTUP RATE reads 0.00.', rows: [2, 3] },
               { t: 'Check SHUTDOWN ROD POSITION reads 627 of 627 and AUTO is lit on the ECCS card.', rows: [4, 5] }],
          alarm: 'Expect an alarm for turbine trip / low steam demand.',
        why: 'In Hot Standby (Mode 3) the plant is at operating temperature and pressure with the reactor shut down. The pumps are running and the shutdown rods are fully out.',
          predicts_alarms: ['turbine_trip'],
          past: { p: 'power_pct', op: '>', v: 1 },
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'tavg_c', op: '~', v: 285.83, tol: 1.66,
                   tick: 'AVG COOLANT TEMPERATURE 544 to 549 °F',
                   label: 'AVG COOLANT TEMPERATURE 544 to 549 °F' },
                 { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.244,
                   tick: 'PRIMARY PRESSURE 2200 to 2270 psi',
                   label: 'PRIMARY PRESSURE 2200 to 2270 psi' },
                 { p: 'pump_flow_pct', op: '>=', v: 89.5,
                   tick: 'RCP FLOW 90 % or more',   /* OWNER RULING 2026-09-25 "A" (#653 layman pass 5 S-8): the tile prints a percent, not ON */
                   label: 'RCP FLOW 90 % or more: the pumps are running' },
                 { p: 'startup_rate_dpm', op: '~', v: 0, tol: 0.025,   /* −0.025 to +0.025: every value toFixed(2) draws as −0.02 to +0.02 */
                   tick: 'STARTUP RATE −0.02 to +0.02',
                   label: 'STARTUP RATE −0.02 to +0.02' },
                 /* 1e (2026-09-27-develop-a): shutdown banks verified out before the control bank moves —
                  * NRC HRTD Westinghouse Technology Manual §19 App. 19-1 C.7 (ML11223A342), "Verify all
                  * shutdown banks are fully withdrawn within 15 minutes of withdrawing control banks." */
                 { p: 'shutdown_bank_steps', op: '>=', v: 626.5,
                   tick: 'SHUTDOWN ROD POSITION 627 of 627',
                   label: 'SHUTDOWN ROD POSITION 627 of 627' },
                 /* 1f (critic round 2, 2026-12-14): automatic injection armed before the reactor goes critical */
                 { p: 'eccs_auto_on', op: '>', v: 0,
                   tick: 'AUTO lit on the ECCS card',
                   label: 'AUTO lit on the ECCS card' }],
          note: 'The turbine is not running and the TURBINE-GENERATOR card shows no OUTPUT, so the Turbine Trip / Low Steam Demand alarm is lit. This is normal.',   /* OWNER RULING 2026-09-25 "A" (#653 layman pass 5 S-2) */
          hl_watch: ['Startup Rate', 'Tavg', 'Primary Pressure', 'Reactor Coolant Pumps (RCP)', 'Boron Concentration', 'HPI/LPI'] },
        /* THE NUMBER CAME OUT *(OWNER RULING, 2026-09-14/15: selected "Drop the number entirely")*.
         * This `why` said "boron is already near 719 ppm", which is true of ONE of the two routes
         * in and wrong about the other. MEASURED on this tree: the Hot Standby preset boots at
         * 718.9 ppm; the chained route — the Mode 5 to Mode 3 leg run first — arrives at
         * 917.8 ppm. A stated value is therefore wrong half the time, and a player who trusts it
         * never looks at the tile. The step now sends him to BORON CHEM, which is right on both
         * routes and is the habit the rest of the leg needs anyway. Step 2's own `why` keeps BOTH
         * numbers because it is comparing them (918 vs 719 against the bank position each
         * implies) — that is a contrast, not a claim about where this plant is.
         *
         * ⚠ THE BORON SENTENCES THIS PARAGRAPH DESCRIBES ARE NO LONGER ON STEP 1 (2026-09-18
         * reconcile to `Blueprint/walkthrough_steps/02_mode3_to_mode1.md`). His step 1 keeps the
         * alarm instruction and stops there, and its Background ends at the counts — the "BORON
         * CHEM is the live loop concentration…" tail and the "the next step trims whatever boron
         * the route in left behind" clause are BOTH gone, deleted because his file does not carry
         * them. The ruling that produced them is NOT reversed: no step names a starting boron
         * value, and step 2's own note still sends the player to BORON CHEM. Only step 1 lost it. */
        /* DO NOT RE-PRESS ON *(layman playtest 2026-09-07, #653 S1, measured on the full stack from
         * cold_shutdown)*: the channel boots engaged, and `set_auto_channel engaged:true` on an
         * engaged channel RE-CAPTURES the target to the analyzer (918), cancels the running dose,
         * and leaves the dilution running with the channel reading idle — 918 -> 565 ppm in four
         * plant-hours, never stopping. Setting the target alone delivers the dose and stops (at
         * 788, not 719 — the totalizer's own defect, filed separately). The four boron steps in the
         * chain now say to press ON only if it is not lit. */
        /* "UPDATES ONLY AFTER A SAMPLE" WENT STALE THE DAY #698 REMOVED THE SAMPLE BUTTON
         * (owner playtest 2026-09-12, #714: "mode 3> mode 1 step 2 walkthrough is broken.
         * its looking for a chemistry sample but that feature has been removed there is no
         * sample button any more."). `acc` here grades true `boron_ppm`, never a sample, so the
         * step was never mechanically blocked — the REPLAY (section 1) drove it to completion
         * every time. What was broken was this prose: it told the player to expect a delay and
         * a control that no longer exist. BORON CHEM is a live channel now (#698); say so. */
        /* ⚠ THIS `why` CARRIED THE LEG'S OLD CRITICAL POSITION AFTER #748 MOVED IT, AND BOTH ITS
         * CLAUSES WERE WRONG (#749, 2026-09-14). It said "230 of 627" while steps 9 and 10, edited
         * the same day, say the core goes critical around 205-215 — a contradiction inside one leg,
         * which is the class #748 was hired to remove. And its 918 ppm clause said the control bank
         * "cannot make the reactor critical at all", which is not what the plant does.
         *
         * ADJUDICATED BY MEASUREMENT (full stack, pwr2, `hot_zero_power`, boron and T-avg logged at
         * every sample so nothing else was moving). QUASI-STATIC sweep — one step at a time, 60 s
         * settle each, rods commanded on `control_rods` and the position read back off BOTH
         * `true_state.rod_steps` and `control_state.rod_groups[0].steps`, shutdown bank pinned at
         * 627, boron flat at 718.88 ppm, average coolant temperature 547.2-547.3 °F
         * (286.24-286.27 °C) throughout:
         *
         *     bank 205   ρ -16.59      bank 208   ρ  +5.80  <- FIRST whole step with ρ >= 0
         *     bank 206   ρ  -9.13      bank 209   ρ +13.31
         *     bank 207   ρ  -1.81      bank 210   ρ +21.50      (zero crossing at 207.2)
         *
         * THE METER DEFINITION LANDS ON THE SAME STEP. Rods stopped and held 900 s: at 203
         * (ρ −32) power plateaus at 6.6e-6 % and STARTUP RATE reaches 0.000; at 207 (ρ −1.9) the
         * rate DECAYS 0.112 → 0.020 and is still falling; at 208 it settles POSITIVE (0.033-0.043)
         * with power climbing 6.5e-6 → 3.8e-5 %. So "ρ crosses zero" and "self-sustaining on the
         * meters" give the same answer here — 208 — and 207 is the ambiguous step, not 226.
         * Corroborated on the AUTHORED route (every step's cmd issued and held as written, four
         * seeds 42/1/7/123): ρ crosses zero at bank 208, t = 672-673 s, inside step 9's burst.
         *
         * AND 918 ppm DOES GO CRITICAL: measured at 917.6 ppm (ρ = −3398.6 pcm with the bank in),
         * 50-step bursts to 450 then 2-step, the bank crosses zero at 490 of 627 (ρ −2.9 at 488,
         * +9.1 at 490). Boron differential worth over the pair: 11.38 pcm/ppm.
         *
         * WHERE 230 CAME FROM — A GATE STANDING AT THE WRONG TEMPERATURE, and my first answer to
         * this was wrong. I filed "one replay artifact, repeated"; the quality pass refuted it and
         * the refutation reproduces. `test/run_reactivity.js`'s startup block evaluated this plant
         * at `K2.HZP` — the BEAVRS / Watts Bar hot-zero-power physics-test anchor, 557.0 °F
         * (291.67 °C) / 15.5 MPa, which the kinetics model is CALIBRATED against and which no
         * initial condition occupies. The plant's no-load point is 547.0 °F (286.11 °C) /
         * 15.41 MPa and dρ/dT is −11.6 pcm/°F, so everything that block published was 10 °F hot:
         *
         *                     at K2.HZP (what shipped)      at the plant
         *   ρ @ 0, 719 ppm         −1257.2  ("−1257")          −1136.2
         *   critical, 719 ppm          223  ("223 steps")          207
         *   critical, 857 ppm          400  ("400 steps")          392
         *   ±750 pcm band          111/311  ("111–310")         88/297
         *   differential              8.06  ("8.1 / 1.24 ¢")    7.764  (1.19 ¢)
         *
         * ONLY 226-238 was the replay (step 10's 15 slow steps from 211, off the anchor's 223),
         * recorded at cd1cc20c (#602 phase 2) where `git log -S` also puts this step's 230. The
         * gate now reads its temperature from the §7.5 table it has just verified against the
         * plant. Re-run on scratch worktrees of cd1cc20c (2026-09-01) and 2b4ef9ed (2026-09-03,
         * the commit that wrote 223), the full-stack sweep gives 208 on both — so no plant change
         * is involved — and the retired engine is not the source either (320 of 912 at 705 ppm).
         *
         * ⚠ THE FIX EXPOSED A LADDER DEFECT THAT IS STILL OPEN: burst 5 (step 9) lands at bank 211,
         * ρ = +33 pcm, so the last 1/M point is plotted on a SUPERCRITICAL core, and the creep
         * leaves 148 pcm of excess. `run_reactivity` carries three reds for it (28/3 in BASELINES).
         * Not re-sized here — step 10 steers on the plot by ruling (#660), so it is a decision. */
        /* 2a / 2b / 2c ARE ORDERED (2026-09-25): ON, then the target, then the wash. The order is
         * the safe one — pressing ON on an engaged channel re-captures the target to the analyzer
         * and cancels a running dose (control_kernel `_toggleChannel`, #653 S1), so ON AFTER the
         * target would undo 2b; ordered, 2b's row un-ticks and the card says what comes next. 2a
         * grades the ON lamp and 2b the target box, both off the `boron_conc` channel the board
         * draws them from (`boron_auto_on`, `boron_target_ppm`, instructor_layer
         * AUTO_CHAN_PARAMS). 2b's band is the box's whole-ppm render band of 719. On the preset
         * all three are met on arrival (channel engaged, target 719.2, boron 718.9 ppm MEASURED)
         * and the step ticks at once. */
        /* #870 (OWNER RULING 2026-12-09, "Fix the startup boron plan"): 920 ppm, was 719. MEASURED: 719 took the reactor
         * critical at bank 207 (banks A-C still in, D on the bottom); 920 takes it critical at 492-494, bank D at 96-98 of
         * 231 on its own scale. NUREG-1431 B 3.1.6 SR 3.1.6.1 (ML12100A228): "ensure that the reactor does not achieve
         * criticality with the control banks below their insertion limits." Ginna JPM RA-1 (ML102320408): "Actual Critical
         * Rod Position for the conditions is Bank D 71 steps." TWO ROUTES: the menu preset boots at 719 ppm and BORATES, the
         * heatup hands over 938 ppm and DILUTES. */
        { text: 'Set boron to 920 ppm. It decides how far out the rods are when the reactor goes critical.',
          do: [{ t: 'Type 920 in the BORON box (marked 0-2500 ppm) and press Enter.', rows: [0], until: { p: 'boron_target_ppm', op: '~', v: 920, tol: 0.5 } },
               { t: 'Wait for BORON CHEM to read 910 to 930 ppm and BORON STATUS to read HOLD.', rows: [1, 2] }],
        why: 'Boron absorbs neutrons, so its concentration decides where the rods are when the reactor goes critical. At 920 ppm that is near step 492 of 627. The last group of rods is then part of the way up, with plenty of rod still above the core to shut the reactor down. With too little boron, the reactor goes critical while the rods are still deep in the core. Boron works slowly and sets the starting point. Rods work fast and do the fine adjusting. Real crews never use both at once to strengthen the reaction, so the rods stay still while boron changes.',
          aim: 'Boron decides how far out the rods are when the reactor goes critical, the point where the chain reaction keeps itself going.',
          note: 'If you came from the Mode 5 to Mode 3 walkthrough, this lowers boron from 938 ppm and takes about 35 plant-minutes. If you started from the menu, it raises boron from 719 ppm and takes about 70.',   /* MEASURED 2026-12-10, routes harness: chain 34.3-34.6 plant-min (six seeds), menu 70.0-70.2 */
          control: 'Boron control', target: 'BORON box 920; BORON STATUS reading MIXING, then HOLD; BORON CHEM 910 to 930 ppm',
          /* 90, not 65 (#749). MEASURED end to end on the full stack: 917.6 → 718.7 ppm takes
           * 88.4 plant-minutes (850 at +28.4, 800 at +50.0, 760 at +68.4, 740 at +78.4, 725 at
           * +85.0). Dilution is not linear and is not the boration rate read backwards — 857 → 719
           * averages 2.2 ppm/min against 3.0 borating the same span. The plant lands at
           * ρ = −1138.8 pcm, i.e. the same hold it boots at, so the number is the CLOCK and not a
           * different plant. */
          /* THE 600× IS NOW THE SUBSTEP'S RUNG, NOT A PROSE HINT (2026-09-23). From the Hot Standby
           * preset the row is met on arrival, so no substep is active and the rung never applies;
           * from the chained 918 ppm plant it is the 90-minute wash his line names. One number is
           * right on both routes, which is why `wait_speed` can be 600 with his two-route sentence
           * as the `speed_text`. */
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 920 }, hold: 4800,   /* #870: 60 -> 4800, the preset now BORATES 719 -> 920 here (70 plant-min MEASURED) */
          wait_speed: 600, speed_text: true,
          accs_ordered: true,
          /* row 3 (OWNER 2026-12-14, "type the amount, and it starts"): the ON row went with the ON
           * button — Enter in the target box starts the dose. */
          accs: [{ p: 'boron_target_ppm', op: '~', v: 920, tol: 0.5,   /* 919.5-920.5: the box draws whole ppm */
                   hl: ['Boron Target'],
                   tick: 'BORON target reads 920 ppm',
                   label: 'BORON target reads 920 ppm' },
                 { p: 'boron_ppm', op: '~', v: 920, tol: 10.49,   /* 910 to 930 as the whole-ppm tile draws it (owner "B", 2026-09-26: tightened from 679-759 so step 5 starts after the dilution, #653 pass 7 S-2) */
                   hl_watch: ['Boron Concentration'],
                   tick: 'BORON CHEM 910 to 930 ppm',
                   label: 'BORON CHEM 910 to 930 ppm' },
                 /* AND THE DILUTION HAS FINISHED ARRIVING (#807 review, 2026-09-26). The makeup path
                  * holds the dose for minutes: on the chained plant the tile crosses 729 with ~8-10 ppm
                  * still in the VCT / charging line, which kept falling through the 1/M approach. The
                  * board says so — BORON STATUS reads MIXING until < 1 ppm is left to arrive — and
                  * this is that word's own test (instructor_layer `boron_status_hold`). From the Hot
                  * Standby preset nothing is in transit and it reads HOLD on arrival. */
                 { p: 'boron_status_hold', op: '~', v: 1, tol: 0.5,
                   hl_watch: ['Boron Status'],
                   tick: 'BORON STATUS reads HOLD',
                   label: 'BORON STATUS reads HOLD' }],
          hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
        /* CONFIRM, NOT ACT *(OWNER, 2026-09-03, #619 item 16: "mode 3 CL has me put SG feed in
         * AUTO but its already in AUTO when I get there")*. Both routes into this leg arrive
         * with feed already in AUTO — the Hot Standby preset boots it there, and a player who
         * came up the heatup did it themselves at PWR-N01 step 5. So the instruction was one the
         * plant had already carried out, which teaches the player that checklist steps are
         * decoration.
         *
         * The step STAYS, as a verification: SG feed in AUTO is a genuine prerequisite for
         * adding heat and a checklist that silently assumes it is worse than one that checks it.
         * `cmd` is kept so the replay still exercises the command path, and the text now says
         * what to do in the one case where it is NOT already set. */
        /* GRADED ON THE STATE, NOT THE PRESS (layman playtest 2026-09-07, #653 S5): a step with a
         * `cmd` and no predicate completes on the live checklist only when the command is SEEN
         * (instructor_layer `met = st.cmd ? c.cmdSeen`), so this check could not tick unless the
         * player pressed the button the text told them not to press. The `cmd` is gone and the
         * acceptance is the lamp; the replay's plant boots with feed in AUTO and ticks on it. */
        /* 3b IS NEW (2026-09-24 reword) AND IS GRADED ON THE LINEUP, NOT THE PRESS, like 3a: a
         * player who arrives with the dump in AUTO does nothing and it self-ticks. Head = the AUTO
         * lamp (`steam_dump_auto`), `cont` = DUMP SETPOINT in the whole-psi render band of "1020"
         * (1019.5-1020.5 psi = 7.0327 ± 0.0034 MPa). MEASURED, both routes in, the setpoint is
         * the controller's constant 7.03 MPa = 1019.6 psi (draws "1020"): the Hot Standby preset
         * (coordinator, measure_stack 10 min: AUTO, pressure mode, dump 0-1.95 % open), and the
         * CHAINED arrival — `run_walkthrough_routes` pwr_heatup typical and pressure_sp_high
         * routes, seed 42, at the leg's end (23,582 s): AUTO, pressure mode, 1019.6 psi flat for
         * the next 600 s, dump 0.8-1.3 % open, Tavg 547.3 °F, feed AUTO. The cont row carries
         * no margin to speak of (0.12 psi to the band floor) because the plant never moves the
         * number; a player who retypes the box to anything that draws other than 1020 un-ticks it,
         * which is the claim. */
        { text: 'Get the steam generator (SG) ready before the reactor goes critical.',
          do: [{ t: 'Check AUTO is lit on the AUX FEED WATER card. If not, press it.', rows: [0] },
               { t: 'Check the same card reads RUNNING or HOLDING.', rows: [0] },
               { t: 'Check AUTO is lit on the STEAM DUMP card. If not, press it.', rows: [1] },
               { t: 'Check DUMP SETPOINT reads 1020 psi.', rows: [1, 2] }],
        why: 'In AUTO the steam dump holds steam pressure at 1020 psi. Water boils at 547 °F at that pressure, so the reactor water stays at 547 °F too. Auxiliary feed replaces the water that boils away, up to about 1 % power. Above that, main feed takes over.',
          aim: 'Once the reactor makes power, its heat has to leave through the steam generator.',
          control: 'AFW', target: 'AUX FEED WATER AUTO lit; STEAM DUMP AUTO lit, DUMP SETPOINT 1020 psi',
          hold: 5,
          wait_speed: 1, speed_text: true,
          /* #808: 3a grades AUX FEED, not main feed — Mode 3 runs on the motor-driven aux feed pump,
           * main feed secured (the Hot Standby preset boots so; the heatup's step 4 starts it; step 5 before the #823 fold). */
          /* graded on the AUTO light since 2026-12-23: with main feed in service AUTO leaves the pump in standby, and a row that
           * wanted it running could then never tick */
          accs: [{ p: 'afw_auto_on', op: '>', v: 0,
                   hl: ['AFW — Auto'], hl_watch: ['AFW', 'SG Level'],
                   tick: 'AUX FEED WATER AUTO lit',
                   note: 'RUNNING means the card is feeding. HOLDING means the pump runs with its valve shut, because the level is high enough.',
                   label: 'AUX FEED WATER AUTO lit' },
                 { p: 'steam_dump_auto', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Dump Setpoint', 'SG Pressure'],
                   tick: 'STEAM DUMP AUTO lit',
                   label: 'STEAM DUMP AUTO lit' },
                 { cont: true, p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034,
                   tick: 'DUMP SETPOINT reads 1020 psi', label: 'DUMP SETPOINT reads 1020 psi' }],
          /* THE RING STAYS BECAUSE THE PRESS IS REAL, AND IT HAS TO SAY SO (#653 S-3b). The step is
           * graded on the LAMP, not on a command — a player who arrives with SG FEED already in
           * AUTO does nothing and the step self-ticks — so nothing in the step declares a press,
           * and since the 2026-09-15 ring ruling `ui/app.js` will not pulse a step that does not.
           * This one genuinely asks ("If it does not, press AUTO"), so it declares it. */
          press_expected: true,
          hl: ['AFW — Auto', 'Steam Dump — Auto'], hl_watch: ['AFW', 'SG Level', 'SG Pressure', 'Dump Setpoint'] },
        /* THE INDICATION IS NAMED, AND SO IS ITS NOTATION *(OWNER, 2026-09-03, #619 item 19:
         * "It never says to look at the SOURCE RANGE indication for counts… SOURCE RANGE says
         * 7.0e2 but step says 700. a layman wont know this is equivalent")*. The counts are the
         * whole reactivity indication on this leg and no step said where to read them. The
         * meter is a LOG channel and prints its exponent (ui/app.js logSer), which is
         * prototypical and stays — so the checklist states the equivalence once, here, at the
         * first count target, and the per-step targets carry it in the always-visible line. */
        { text: 'Plot the first 1/M point. The plot predicts the rod position where the reactor goes critical.',
          do: [{ t: 'Press 1/M PLOT on the ROD CONTROL card.', rows: [0] },
               { t: 'Press Plot point, then close the window with its ✕.', rows: [0] }],
        why: '1/M is the starting SOURCE RANGE count divided by the current one. SOURCE RANGE counts neutrons each second. As the count rises, 1/M falls toward zero. The rod position where the line would reach zero is where the reactor goes critical. The panel draws its line through the last three points.',
          aim: 'The 1/M plot predicts where the reactor goes critical. Every later point divides this first count by a new one.',
          control: '1/M Plot', target: 'point 1 plotted',
          accs: [{ cmd: 'plot_1m_point',
                   tick: 'First point plotted',
                   note: 'The 1/M PLOT window covers STEAM GENERATOR LEVEL and other readings while it is open.',
                   wait_speed: 1, label: 'Baseline point plotted' }],
          overtaken: SR_OVERTAKEN,
          /* GLOW THE BUTTON, NOT THE BOX THAT OPENS IT (#735, owner playtest #724 items 4 and 5:
           * "the plot point in the 1/5 plot window should be glowing since the step asks the
           * user to press it"; "the 1/m plot button that opens the plot should not be glowing,
           * the plot point button on the plot window should be glowing"). Both labels used to
           * resolve to `bdOneOverM`, the board button that OPENS the plot — so every plot step
           * glowed the opener. `Plot point` now resolves to the panel's own button
           * (`[data-oom="plot"]`, ui/highlight_bus.js SHELL_TARGETS). THIS step is the one that
           * legitimately names both, because it is the one that opens the panel. */
          hl: ['1/M Plot Tool', 'Plot point'], hl_watch: ['Source Range'] },
        /* BURST SIZE, NOT BANK POSITION *(OWNER RULING, 2026-09-03, #619 item 20: "The mode 3>1
         * CLs should tell the user about how many steps to pull the rods for startup instead of
         * a 'long burst'. i have no idea how long a 'long burst' is." — scoped in the same
         * session to the burst MAGNITUDE only)*. A burst size is not the absolute bank position
         * #618 removed hours earlier: the step still steers on the count rate and the acceptance
         * is unchanged. The numbers are the replay's own `cmd.steps` — 94 / 63 / 31 / 14 / 9,
         * rounded — so they cannot drift from what the harness drives. */
        /* STEPS 5-8's `ask`/`note` REWORDED, RUNGS 7a/8b CHANGED *(OWNER RULING, 2026-09-24, layman
         * pass 3, #653: selected "Rod window leads" and "7a 5×, 8b 10×")*. Each pull substep's `ask`
         * now leads with the CONTROL ROD POSITION window (the actual stop rule) and states the
         * SOURCE RANGE count as a "should read about …" confirmation; grading (`p`/`op`/`v`) is
         * UNCHANGED. "Wait for STARTUP RATE +0.03 or less, then plot" now says the rate-wait once,
         * in each step's plot substep, replacing the old "Let STARTUP RATE fall to …" clause on the
         * pull substep. 7a drops 10×→5× (a 25-step window was ~3 s of wall time at 10×, S-2); 8b
         * rises 1×→10× because it is now a real multi-minute rate-wait, not an instant press. Full
         * record and measurements: `Blueprint/walkthrough_steps/02_mode3_to_mode1.md` Notes,
         * "Reconcile record — 2026-09-24 (f)". */
        /* ⚰ SUPERSEDED 2026-09-26 (807f): the COUNT LEADS again *(OWNER, workbench session, relayed and
         * confirmed in the develop session: selected "Guide, count is the target")*. Each `a` is "Hold
         * CONTROL WITHDRAW until SOURCE RANGE reads X"; the rod window is a note on where that lands at
         * 719 ppm, RE-MEASURED on the count-led route (four seeds + chain): 77-79 / 153-154 / 191-192 /
         * 205, and each window TOP is where the player switches to single taps. The count rows carry
         * `mean_s: 30` (the tile's sigma is 4.5 %; five raw readings latched 5a at bank 67-71 with the
         * count settled at 672-688). Record: the step file's Notes, "(807f)". */
        { text: 'Plot the second 1/M point after the first rod withdrawal.',
          do: [{ t: 'Press FAST, then hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e2 or more.', rows: [0] },
               { t: 'If the 30-second average (under Checks) stays under 7.0e2, tap WITHDRAW every half plant-minute.', rows: [0] },
               { t: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point.', rows: [1] }],
        why: 'Only the SOURCE RANGE count shows how close a shut-down reactor is to critical. Rod position does not. The first two points usually predict a rod position that is too high, because each rod step has little effect near the bottom of the core.',
          aim: 'The second point gives the plot its first prediction of where the reactor goes critical.',
          /* ⚠ "PLOT POINT DOES NOTHING UNTIL THE COUNTS ARE STEADY" WAS FALSE AND SHIPPED ON THIS
           * CARD (#759, verified 2026-09-15). MEASURED: pressing Plot point with rung 5c unmet
           * ADDS REAL POINTS — 1 -> 2 -> 3 SVG circles, the panel refitting each time — the rung
           * never ticks, and nothing on the card says a word. The junk points land at rod
           * position 0 inside the panel's trailing-three fit, and only `Clear` removes them.
           * `accs_ordered` gates the CHECK-OFF, not the button. *(OWNER RULING, 2026-09-15:
           * selected "Fix the text AND say why (Recommended)")* — this is the text half; the
           * card's one-line reason on an out-of-turn press is ui/app.js. */
          /* the step-level `note` moved into 5a's own `note` (2026-09-23 reconcile) — his 5a note is the one sentence below; the rod-speed and early-plot sentences it used to carry are NOT in his file and went with it (recorded in the step file's Notes). */
          control: 'Control Bank', target: 'SOURCE RANGE above 7.0e2 (700 counts a second); point 2 plotted',
          /* #870: the replay pulls below are the 920 ppm approach as the routes measured it: 383 / 53 / 34 / 14 (484), critical 491.8 */
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 383, speed: 'fast' }, hold: 900,
          /* THE COUNT IS WRITTEN THE WAY THE METER WRITES IT *(OWNER, #724 item 6: "Whenever the
           * SOURCE RANGE is referenced it should be in the format of 7.0e2 not 700cps. this is
           * not consistant. it can still have '7.0e2 (700 counts per second)', this is
           * acceptable.")*. The step's `target` line already said 7.0e2; the CHECK-OFF line said
           * "700 cps", so the one number the player is hunting for appeared in two notations on
           * one card. `PRED_DISPLAY.sr_counts_cps` renders the done-when in the same form
           * (ui/app.js, the `sci` flag), which is the third place it was written differently. */
          /* THREE SUBSTEPS, IN ORDER (#756) *(OWNER DIRECTIVE, 2026-09-15: "For the early-plot
           * hole, we could have instructions for substeps not just one line of instruction then
           * multiple substeps. We could give a line of instruction per substep. We instruct to
           * pull rods to a count/however many steps. The next substep says to wait for the
           * startup rate to stabilize. Once the startup rate hits a predetermined number that
           * step checks off. Then have another substep to plot the 1/m point.")*. `accs_ordered`
           * makes the plot row unreachable until the settle row is met, so an early press cannot
           * CHECK THE ROW OFF — #755's standing hole.
           *
           * ⚠ IT DOES NOT MAKE THE BUTTON DEAF, AND THIS COMMENT SAID IT DID (#759, measured
           * 2026-09-15). `accs_ordered` gates the CHECK-OFF only: pressing Plot point with the
           * settle row unmet adds a real point to the plot (1 -> 2 -> 3 circles, the panel
           * refitting each time), at rod position 0, inside the trailing-three fit, removable
           * only with `Clear`. The claim was copied into the step's own note and shipped to the
           * player as fact; see the note above.
           *
           * ⚠ THE PLOT IS GATED ON ROD-STOP, THEN ON STARTUP RATE *(OWNER RULING, 2026-09-17: selected
           * "Gate on rods stopped + startup rate" from three options put to him — gate on rod-stop
           * plus startup rate, remove the steady row and keep startup rate alone, or keep the steady
           * row. A SELECTION, not verbatim words.)* Four rows: the owner's counts floor (the cue to
           * STOP pulling), then the rods have stopped, then STARTUP RATE back to zero, then plot.
           * The counts-steady row that used to sit third is GONE — see below for what it was doing.
           *
           * WHY THE STEADINESS ROW WENT. It was a PROXY for "the operator has stopped pulling", and
           * a slow dribble defeats a proxy. MEASURED (#761, hot_zero_power, one bank step withdrawn
           * every 20 s, the rung's own bank target): the counts-steady row latches with the bank
           * STILL MOVING at rung 5, and the startup-rate row does the same at rungs 5 AND 6 — rung 6
           * is inside the panel's trailing-three fit window. The arithmetic makes it inevitable:
           * 0.02 decades a minute is 9.6 % of drift over a 120 s window, so any climb between 3 %
           * and 9.6 % per two minutes reads settled to the rate row on any route. It also bought
           * 0.6 of a bank step (4.5 pcm at 7.58 pcm/step) for 445 s of waiting, against a ladder
           * whose own spread is 2 bank steps (`Diagnostic/ACCURACY_VS_WAIT_2026-09-17.md`).
           *
           * WHY 60 SECONDS OF NO ROD MOTION, AND NOT A ROUND NUMBER. MEASURED, rungs 5 and 6, taps
           * at 2 / 5 / 10 / 20 / 30 / 45 / 60 / 75 s: `stopped` latches while the bank is still
           * moving IF AND ONLY IF the tap cadence is at or above its `v`. So `v` is exactly "the
           * slowest tap cadence this rung refuses" and has no other free parameter. The dribble
           * family that defeated both shipped rows tops out at 20 s a tap; 60 s is three times
           * that, and it refuses a 45 s dribble (measured) as well.
           *
           * AND IT COSTS ALMOST NOTHING ON THE AUTHORED ROUTE, which is the other half of the
           * choice. MEASURED, the authored 94/63/31/14 bursts, seconds FROM ROD-STOP — the last
           * broadcast on which the bank moved, which is the reference point for every figure here:
           *
           *   rung   startup rate in band   rod-stop row met   whole rung met   cost of the row
           *     5            17 s                 64 s              64 s            +47 s
           *     6            62 s                 64 s              64 s             +2 s
           *     7           141 s                 64 s             141 s              0
           *     8           341 s                 64 s             341 s              0
           *
           * 49 s over the four rungs, 6 % of the 813 s the rate row alone would need. From rung 7
           * on, the startup rate is the long pole and the rod-stop row is free.
           *
           * ⚠ THE STARTUP-RATE BAND IS 0.02 DPM AND IT COMES FROM THE CHANNEL'S OWN SCATTER, not
           * from what a startup rate "ought" to read: the instrument's detrended standard deviation
           * over a settled 300 s tail is 0.0040-0.0043 DPM, so 0.02 is 5 sigma (3 sigma is 0.012).
           * 0.08 and 0.10 are DISQUALIFIED outright — on the first two rungs the rate never exceeds
           * 0.131 / 0.283 DPM, so those bands are satisfied 5 s after the burst, before the rods
           * have even stopped. Peak rate by rung: 0.131 / 0.283 / 0.458 / 0.552 DPM.
           * ⚠ `steady` ON THE RATE WOULD BE MEANINGLESS: `v` is RELATIVE to the window mean and this
           * channel settles to zero, so the metric reads 14 %, 410 %, 3,390 % on a plant that is not
           * moving. A two-sided `~` band is the right form for a hold claim on it.
           * ⚠ THE `hold` VALUES (300 / 300 / 420 / 600) ARE UNCHANGED and were re-measured against
           * the new rows: the rung is satisfied 181 / 143 / 197 / 350 s after the burst command, so
           * every hold clears its own step's acceptance by 1.66x to 2.13x and none reddens the
           * replay. Lowering them was measured and DECLINED here — see step 8. */
          /* ⚠ THE COUNT TARGET IS THE BOTTOM OF ITS OWN RENDER BAND, NOT THE MIDDLE OF IT
           * (#749 item 1, measured 2026-09-18). THIS RULE GOVERNS ALL FOUR RUNGS.
           *
           * The NIS card prints the source range through `fmtExp` (pwr_board_wiring):
           * `mantissa.toFixed(1) + 'e' + exponent`. So the string `1.4e3` is drawn for
           * ANYTHING in [1350, 1450) — the target the step tells the player to watch for is
           * the CENTRE of a 100-count band, and the tile reads it for fifty counts before the
           * old `> 1400` row could tick. Measured, the player's route (release WITHDRAW the
           * instant the tile first prints the target, `hot_zero_power`, seed 42): the release
           * lands at truth 1254 / instrument 1366, the old row closes 173.2 s later, and over
           * those 300 s the tile printed 1.4e3 or higher on 2,046 of 3,000 broadcasts.
           *
           * So every count threshold here is `>=` the band's LOWER EDGE, T − 0.05·10^E:
           *     7.0e2 -> 695      1.4e3 -> 1350      3.0e3 -> 2950      7.0e3 -> 6950
           * The edge value itself renders as the target string (`fmtExp(695)` is `7.0e2`,
           * `fmtExp(695 − ε)` is `6.9e2`), which is why the op is `>=` and not `>`.
           * `test/run_checklist_pwr2.js` §2ab re-derives all four out of `fmtExp` and reddens
           * if one drifts back to the centre.
           *
           * THE PLAYER STILL ONLY EVER SEES THE SHORTHAND *(OWNER, #724 item 6: "Whenever the
           * SOURCE RANGE is referenced it should be in the format of 7.0e2 not 700cps")* — the
           * edge number is never printed. It does not need to be: at the tick the tile IS
           * reading 7.0e2, which is what the label now says.
           *
           * THE OTHER HALF OF THE FIX IS THE CHANNEL, and it is in instructor_layer.js:
           * `sr_counts_cps` now maps to the `source_range` instrument, so the row grades the
           * same number the tile formats. Moving the edge without that leaves the two on
           * different channels and half the defect standing. */
          /* ⚰ ONE STEP PER PLOT POINT, WHICH IS WHERE THIS WAS BEFORE #756 *(OWNER, 2026-09-20,
           * #796 item 3: "Walkthrough mode 3-1 step 5 is broken. each of these checkoff should
           * have a white step text above it. go back to one step per plot point like we had
           * before. Same with step 6. remove the requirements for startup rate to fall back to
           * zero.")*. This SUPERSEDES #756, which was his own 2026-09-15 directive for a line of
           * instruction per substep.
           *
           * WHAT HE IS LOOKING AT, IN CSS TERMS: a step's instruction is `.ckl-txt`, white
           * (var(--text)); a lettered check-off row is `.ckl-crit`, cobalt (#7fa8dd). Four rows
           * meant four cobalt imperatives and no white instruction of their own, so the rung read
           * as four steps that were not steps. Collapsing to one step per point puts the whole
           * sequence back in the white line above the check-offs.
           *
           * THE ROD-STOP AND SETTLE ROWS GO; THE SETTLE ITSELF DOES NOT. It moves from a graded
           * row into the instruction and the note — which is exactly where it was before #756 —
           * so the requirement is lifted (his words) while the guidance stays. That distinction is
           * load-bearing, because the premise underneath it measures FALSE:
           *
           * ⚠ MEASURED 2026-09-20 (#796, seed 42, full stack, the same run sampled twice: at the
           * tick each rung's counts arrive, and again at the end of its hold). Plotting all four
           * rungs WITHOUT the settle predicts critical at step 213; WITH it, step 208. This plant
           * actually goes critical at step 207. So the settle is worth 5.1 steps of prediction,
           * and every bit of the error is on the DANGER side — a prediction that reads HIGH tells
           * the operator they have further to go than they have. His recollection that it "doesn't
           * have much affect on the final outcome" does not reproduce. The number is why the text
           * still says to wait for it, and why the `note` now carries the cost in rod steps.
           *
           * `accs_ordered` STAYS. With two rows it still does the one thing #756 bought that
           * nothing else does: a cmd-kind entry is deaf until the row above is met, so Plot point
           * cannot bank a stale point while the counts are still climbing. */
          /* ONE WARP FOR BOTH SUBSTEPS, 10× *(OWNER, #807 item 9, 1.8.0-rc6 playtest: "the walkthrough
           * mode 3-1 steps to pull rods for the 1/m plot shouldnt jump out of time warp after hitting
           * the CPS target because we still have to wait for the STARTUP RATE to drop. steps 5, 6 7
           * should be at 10x.")*. Supersedes the 2026-09-24 "7a 5×" selection and the per-substep
           * 5×/1× rungs: the plot substep's 1× was the jump out of warp. Auto still holds 1× until
           * the rods start moving (`cmd_seen`).
           * FAST HERE, MED ON 6 AND 7 *(OWNER RULING, 2026-12-23, #972: "Startup part 2, step 5, the rod should be in fast for
           * this step. It takes too long in medium and players get bored.  Step 7 should be at medium.")*. FAST is 72 steps
           * a plant-minute, 12 a wall-second at 10×; MED is 48, 8 a wall-second (ROD_SPEEDS). MEASURED, 6 seeds + the chained
           * plant, one held button: step 5 was held 49 s at MED and is 33 s at FAST. The tile reads 7.0e2 at 387-388; let go
           * 0.5 / 1 / 2 / 3 wall-s later the bank rests at 393-394 / 399-400 / 411-412 / 423-424, and the count settles at 790 to
           * 1,190, under step 6's 1,350 every time. */
          wait_speed: 10, speed_text: '10× once the rods start moving.',
          accs_ordered: true,
          wait_hint: false,
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 695, mean_s: 30,
                   hl: ['Rod Speed — Fast', 'Withdraw'], hl_watch: ['Source Range', 'Control Rod Position'],
                   tick: 'SOURCE RANGE 7.0e2 (700 counts a second) or more',
                   note: 'Keep the button held down. The CONTROL rods stop when you let go, unlike the SHUTDOWN rods. Expect the count near CONTROL ROD POSITION 380 to 410, after about 5 plant-minutes of rod motion, or about 35 seconds at 10×. 7.0e2 is 700 counts a second.',
                   label: 'SOURCE RANGE reads 7.0e2 (700 counts per second) or more' },
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '<', v: 0.035 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         tick: 'Second point plotted',
                   note: 'This takes about half a plant-minute after the rods stop.',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          /* CONTROL ROD POSITION IS WHAT THE 1/M PANEL'S PREDICTION IS A NUMBER ON (#735, owner
           * playtest #724 item 10: "we should probably highlight CONTROL ROD POSITION in the
           * step the first time we mvoe the rods as well"). This is that first move. */
          hl: ['Rod Speed — Fast', 'Withdraw', 'Plot point'],
          hl_watch: ['Source Range', 'Startup Rate', 'Control Rod Position'] },
        { text: 'Plot the third 1/M point.',
          do: [{ t: 'Press MED, then hold CONTROL WITHDRAW until SOURCE RANGE reads 1.4e3 or more.', rows: [0] },
               { t: 'If the 30-second average (under Checks) stays under 1.4e3, tap WITHDRAW every half plant-minute.', rows: [0] },
               { t: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point.', rows: [1] },
               { t: 'Read the predicted rod position in the 1/M PLOT window.', rows: [1] }],
        why: 'Close to critical each rod step has a bigger effect, so the line gets steeper and the predicted rod position usually moves lower. It can move higher first if an early point was plotted while the count was jumping. The prediction is now usually within about 8 steps of the real position.',
          aim: 'Each point closer to critical brings the prediction nearer the real position.',
          /* NO AUTHORED `wait_hint` (#653 S-5, 2026-09-15): `hold` is 300 s, so ui/app.js already
           * prints "About 5 plant-minutes at 1× — set the speed control to 10×." on this card, and
           * the authored string said 10× a SECOND time in the same line. Same defect on step 5.
           * An authored hint earns its place only by carrying a fact the generated line cannot —
           * step 7's rod-speed caution, step 8's "come back to 10× for the next step". */
          control: 'Control Bank', target: 'SOURCE RANGE above 1.4e3 (1,400 counts a second); point 3 plotted',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 53, speed: 'normal' }, hold: 300,
          /* One step per plot point since #796 item 3 — the reasoning is on step 5. */
          /* ONE WARP FOR BOTH SUBSTEPS (#807 item 9, 2026-09-26) — see step 5. */
          wait_speed: 10, speed_text: '10× once the rods start moving.',
          accs_ordered: true,
          wait_hint: false,
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 1350, mean_s: 30,   // the 1.4e3 band's lower edge — see step 5's RENDER BAND block
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Source Range', 'Control Rod Position'],
                   /* THE SPEED IS NAMED (2026-12-23): step 5 leaves the selector on FAST. MED by measurement, 6 seeds + the chained plant:
                    * FAST here saves 1 s of 16 and a button let go 3 wall-s late rests at 472-473, past where step 7 stops;
                    * at MED the same player rests at 459. */
                   tick: 'SOURCE RANGE 1.4e3 (1,400 counts a second) or more',
                   note: 'Expect it near CONTROL ROD POSITION 435 to 455. 1.4e3 is 1,400 counts a second.',
                   label: 'SOURCE RANGE reads 1.4e3 (1,400 counts per second) or more' },
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '<', v: 0.035 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         tick: 'Third point plotted',
                   note: 'This takes about half a plant-minute after the rods stop.',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          hl: ['Rod Speed — Normal', 'Withdraw', 'Plot point'],
          hl_watch: ['Source Range', 'Startup Rate', 'Control Rod Position'] },
        { text: 'Plot the fourth 1/M point after a shorter rod withdrawal.',
          do: [{ t: 'Press MED, then hold CONTROL WITHDRAW until CONTROL ROD POSITION reads 465.', rows: [0], until: { p: 'control_bank_steps', op: '>=', v: 464.5 } },
               { t: 'Wait for SOURCE RANGE to read 3.0e3 or more.', rows: [0] },
               { t: 'If it stays lower for two plant-minutes, tap WITHDRAW once and wait again.', rows: [0] },
               { t: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point.', rows: [1] }],
        why: 'While STARTUP RATE is still falling, the count is still rising. A point plotted then puts the predicted rod position too high. The prediction is now close enough to use, so this wait matters.',
          aim: 'Near critical each rod step has a bigger effect, so each withdrawal gets shorter.',
          /* ⚠ "THE SETTLE TAKES LONGER AT EVERY RUNG" WAS AN UNMEASURED CLAIM IN PLAYER COPY
           * (#653 S-11, 2026-09-15). MEASURED on the built pool: all four settle rungs on steps
           * 5-8 carry IDENTICAL acceptances — the bank stopped for 60 s, then `startup_rate ~0
           * ±0.02`. The PLANT does take longer nearer criticality (the owner's own observation),
           * and since #761 the live durations ARE measured: the rung is met 64 / 64 / 141 / 341 s
           * after ROD-STOP, so the settle genuinely does stretch — but only from rung 7 on, where
           * the startup rate becomes the long pole. The removed sentence is still not restored
           * here, because it would be false of rungs 5 and 6. */
          wait_hint: false,
          control: 'Control Bank', target: 'SOURCE RANGE above 3.0e3 (3,000 counts a second); point 4 plotted',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 34, speed: 'normal' }, hold: 420,
          /* 10× FOR THE STEP (#807 item 9), 5× WHILE THE RODS MOVE: what lets the rods run at MED here (his 2026-12-23 ruling, on
           * step 5) without step 8's position being overrun. Numbers on the row below. */
          wait_speed: 10, moving_speed: 5, speed_text: '5× while the rods move, then 10×.',
          accs_ordered: true,
          /* One step per plot point since #796 item 3 — the reasoning is on step 5. */
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 2950, mean_s: 30,   // the 3.0e3 band's lower edge — see step 5's RENDER BAND block
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Control Rod Position', 'Source Range'],
                   /* MED, AND A ROD POSITION TO STOP ON (OWNER RULING 2026-12-23, "Step 7 should be at medium."; supersedes SLOW, #870
                    * layman S-10). At MED the count lags the rods: held to the count, the tile first reads 3.0e3 at 471-475, some ten
                    * steps past the bank that settles there. MEASURED, 6 seeds + the chained plant (critical 492), let go 0.5 / 1 / 2 / 3
                    * wall-s late, where the bank rests and what the count settles at:
                    *   held to the count, 10×   479-480 / 483-484 / 488-489 (19,000-23,000) / trips on SR HIGH FLUX, 7 of 7
                    *   held to the count, 5×    477-478 / 478-479 / 480-481 / 480-482 (7,000-7,600: step 8 ticks on entry)
                    *   held to 465, 5× (this)   467 / 469 / 473 / 477 (5,400-5,700)
                    * 465 settles above 3.0e3 by itself. The COUNT stays the graded target; the position is only the cue to let go. */
                   tick: 'SOURCE RANGE 3.0e3 (3,000 counts a second) or more',
                   note: 'At MED the rods move faster than the count can follow, so stop on the rod position. The count keeps rising for one to two plant-minutes after that.',
                   label: 'SOURCE RANGE reads 3.0e3 (3,000 counts per second) or more' },
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '<', v: 0.035 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         tick: 'Fourth point plotted',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          hl: ['Rod Speed — Normal', 'Withdraw', 'Plot point'],
          hl_watch: ['Source Range', 'Startup Rate', 'Control Rod Position'] },
        /* THE LADDER ENDS HERE NOW — THE 2.0e4 BURST IS GONE *(OWNER RULING, 2026-09-14, #750:
         * "I think there's one too many 1/m plot steps. If we remove one it doesn't change the
         * indicated criticality rod step and it will let us slowly approach criticality for a
         * lower point which will help reduce overshoot.")*.
         *
         * The removed step was a sixth point taken at bank 211, where ρ = +33 pcm — criticality
         * is at 207-208, so the last point of the ladder was plotted on a core that was ALREADY
         * CRITICAL, which is the one thing a 1/CR approach exists to avoid (#749 measured it and
         * filed it as three tracked reds in `run_reactivity`). This step is now the last point,
         * and it is taken at bank 202, ρ −37.6 — SUBCRITICAL by five bank steps.
         *
         * MEASURED, full stack, `hot_zero_power`, the authored bursts each plotted after their
         * own hold, panel fit copied from ui/panels/one_over_m.js, four seeds:
         *
         *   seed    last point (bank / cps)   trailing-3 prediction   true critical
         *     7        202 /  8,660             210.6                 208
         *     1        202 /  9,640             212.1                 208
         *    42        202 /  9,355             210.3                 208
         *   123        202 /  9,633             211.1                 208
         *
         * against 211 / 31,838-34,722 cps and a prediction of 212.6-213.4 with the sixth point.
         * So the owner's condition holds to within the noise the fit already carries: the panel
         * reads "step 211" instead of "step 213", 2 steps LOWER and 2 steps CLOSER to the true
         * 208 — the conservative direction. The prediction's error falls from +5.1 steps to
         * +3.0, which is why the leg's third caution now says three rather than five.
         *
         * THE BAND IS NARROWED, which #749 declined to do when a sixth point followed this one.
         * It was 195-210, and 208-210 of that is at or above critical; with this step now the
         * LAST plotted point, a player who drives to the top of the old band plots exactly the
         * supercritical point the ruling removes. 205 is the highest bank in the band that is
         * still subcritical (ρ −12.5 static, −15 measured), so the band ends there. The cue is
         * unchanged and is still the count rate: 7,000 a second lands the authored burst at 202. */
        { text: 'Plot the last 1/M point. Step 10 uses its prediction.',
          do: [{ t: 'Press SLOW, because MED trips the reactor here. Then hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e3.', line: 'Press SLOW, then hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e3.', rows: [0] },
               { t: 'Wait for STARTUP RATE to read 0.00 to +0.03, then press 1/M PLOT, then Plot point.', rows: [1] },
               { t: 'Read the predicted rod position in the 1/M PLOT window.', rows: [1] }],
          more_if: [{ p: 'sr_counts_cps', op: '>=', v: 19500, say: 'If SOURCE RANGE passes 2.0e4, the rods went too far: press MED, insert to 485, then plot once STARTUP RATE rises back to 0.00 or more.' }],
        why: 'This is the last point because another long withdrawal would go past critical. After this, the rods move in small steps. STARTUP RATE shows how fast the chain reaction is growing. Any reading that stays above zero with the rods still means it is growing.',
          aim: 'This point decides where you stop the rods, so it gets the longest wait.',
          wait_hint: false,
          /* ONE WARP FOR BOTH SUBSTEPS (2026-09-25): his 8a and 8b share 10×, so it is the step's
           * rung, drawn once, with the Note after it; neither head carries a speed or a note. */
          wait_speed: 10, moving_speed: 5,   // OWNER RULING 2026-09-28 (option D): "In step 8 5x while the rods move."
          speed_text: '5× while the rods move, then 10×.',
          note: 'The wait for +0.03 takes about 3 to 4 plant-minutes.',   // MEASURED 2026-10-15, SLOW hold at the 5x moving rung, 0.5 s reaction: released 201-203, plotted 189-235 s after release (seeds 1/42/7); reviewer 165-256 s
          control: 'Control Bank', target: 'SOURCE RANGE above 7.0e3 (7,000 counts a second); point 5 plotted; STARTUP RATE under 1.0',
          /* THE SETTLE IS 600 s, NOT 150 *(OWNER RULING, 2026-09-14/15, on options put as
           * "rewrite step 8's settle / rewrite step 9 / both": selected "Rewrite both")*.
           *
           * WHY. The final 1/M prediction's error is a SETTLING artifact, not a fit defect: the
           * source range has not finished rising when a 150 s hold expires, so C is low, 1/M =
           * C0/C reads high, the trailing-3 line is too shallow and its zero crossing lands too
           * far out. MEASURED on this tree, full stack, tick()-driven, the authored 94/63/31/14
           * ladder with the panel's own fit (ui/panels/one_over_m.js, FIT_WINDOW 3), four seeds
           * — and the TRUE critical bank re-measured at 208 of 627 the parked way (rho −1.44 at
           * 207, +6.19 at 208; 7.6 pcm/step):
           *
           *   step-8 hold    counts at the last plot     final prediction     error vs 208
           *       150 s          8,649 – 9,688            210.6 – 211.7       +2.6 to +3.7
           *       300 s         11,133 – 12,170           208.9 – 210.6       +0.9 to +2.6
           *      600 s (this)   13,242 – 15,306           208.0 – 209.0       +0.0 to +1.0
           *      1200 s         13,864 – 14,848           207.7 – 209.2       −0.3 to +1.2
           *
           * 600 s is where the curve flattens: it buys 2.6 steps of accuracy over 150 s, and the
           * next 600 s buys nothing (and starts letting the prediction read BELOW critical, which
           * is the danger side — the whole point of the trailing-3 fit is that it never does).
           * So this hold is the knee, not a round number.
           *
           * THE LIVE PLAYER IS HELD BY THE ROD-STOP ROW, NOT BY THE PROSE AND NOT BY THE COUNTS
           * *(OWNER RULING, 2026-09-17: selected "Gate on rods stopped + startup rate" from three
           * options put to him — gate on rod-stop plus startup rate, remove the steady row and keep
           * startup rate alone, or keep the steady row. A SELECTION, not verbatim words.)*
           *
           * The hold above governs the REPLAY. A live player's Continue used to light on
           * `sr_counts_cps > 7000` alone, which this route crosses 47 s after the rods stop with the
           * count still climbing hard. #755 closed that with a counts-STEADY row; #761 measured that
           * row and found it is a proxy a 20 s dribble defeats (see step 5's block), so the gate is
           * now the fact itself — the bank has not moved for 60 s — and then the startup rate.
           * The owner's 7,000 target is untouched and stands as the floor (his own authored number
           * in `Blueprint/WALKTHROUGH_STEPS_OWNER.md` step 8); the rod-stop row is added under it.
           *
           * ⚠ THE FLOOR'S LITERAL IS 6950 SINCE #749 AND THAT IS NOT A RETUNE OF HIS NUMBER. The
           * board prints 7.0e3 for anything in [6950, 7050) (`fmtExp`), so 6950 is the reading
           * "7.0e3" and 7000 was the middle of it — see the RENDER BAND block on step 5. His
           * target is what the player reads and it is unchanged in every visible string.
           *
           * ⚠ EVERY DURATION BELOW IS SECONDS FROM ROD-STOP — the last broadcast on which the
           * control bank moved — and the column SAYS SO (#761, 2026-09-17). It did not, and a
           * reader cannot tell a rod-stop figure from a burst-command figure by looking: this
           * rung's burst is 17 s of bank motion plus command latency. State the reference point on
           * any duration you add here.
           *
           *   accept condition                      settle from ROD-STOP   counts   1/M prediction
           *   counts > 7,000 alone (2 rulings ago)          47 s            7,025    213.7
           *   counts steady 3 % / 120 s (#755)             496 s           13,248    208.5
           *   rods stopped 60 s + rate ±0.02 (THIS)       333 s           ~12,900    ~208.4
           *   the ruled `hold: 600` above                  578 s           13,618    208.2
           *
           * The rod-stop row costs NOTHING here — the bank is still 60 s after rod-stop and the
           * startup rate does not fall into its band until 341 s, so the rate row is the gate on
           * this rung and the plot waits on the plant, not on a window. The player now plots 163 s
           * earlier than under the steadiness row, which `Diagnostic/ACCURACY_VS_WAIT_2026-09-17.md`
           * measured to be worth 0.6 of a bank step against a 2-step seed spread.
           *
           * ⚠ TRUE CRITICALITY IS 207.07 / 207.33 / 207.73 on seeds 42 / 7 / 1 (#761 re-measured it
           * from "208 of 627"), so the predictions above run ~1 step HIGH — the DANGER side (#748; corrected #824: a high
           * prediction puts step 10's "3 short" stop nearer critical), held inside the 3 steps that stop leaves. The reference is maintained in
           * `Diagnostic/ACCURACY_VS_WAIT_2026-09-17.md`, not here.
           *
           * WHY `hold: 600` DOES NOT COME DOWN WITH THE ACCEPTANCE, although #761 §12.7 suggests a
           * column that would. Three reasons, and the first is the one that binds: 600 s is a RULED
           * ACCURACY number — the knee of the counts-versus-prediction curve in the table above this
           * one — not a dwell grown to cover the steadiness window, so lowering it re-decides a
           * ruling on accuracy grounds. Second, the replay still satisfies every row with room: the
           * whole rung is met 350 s after the burst command, 1.71x inside the hold. Third, `hold`
           * drives the GENERATED speed hint (>= 180 s offers a faster rung) and steps 6-8 carry
           * authored copy naming those speeds, so a hold change drags player text and the
           * `verify_e2e_ui` / `verify_flags_ui` / `run_oneoverm` / `run_reactivity` gates with it.
           * MEASURED if it is ever taken: holds of 240 / 200 / 260 / 600 satisfy every rung with
           * >= 1.27x margin and move the final prediction 208.24 -> 208.35, still above critical.
           *
           * ⚠ WHAT IT STILL DOES NOT FIX: a player may press Plot point before the rung's rows are
           * met. The press is not gated — `accs_ordered` (#756) stops the entry LATCHING out of
           * turn, and the unticked "Rods stopped" row is the cue not to plot yet, but an out-of-turn
           * press still puts a real point on the plot and only Clear takes it off (#759). */
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 14, speed: 'normal' }, hold: 600,
          accs_ordered: true,
          /* One step per plot point since #796 item 3 — the reasoning is on step 5. */
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 6950, mean_s: 30,   // the 7.0e3 band's lower edge — see step 5's RENDER BAND block
                   hl: ['Rod Speed — Slow', 'Withdraw'], hl_watch: ['Source Range', 'Control Rod Position'],
                   tick: 'SOURCE RANGE 7.0e3 (7,000 counts a second) or more',
                   /* THE RECOVERY *(OWNER RULING, 2026-11-02, #824: "Yes to adding the recover step to step 8.")* — the last
                    * sentence, AGENT-DRAFTED. A let-go 7 or more steps past the 7.0e3 bank leaves STARTUP RATE level at +0.06 to
                    * +0.15 and trips SR HIGH FLUX 10.5 / 4.6 / 0.35 plant-min after the release (7 / 10 / 20 past); 6 past trips
                    * on seed 7. THE BAND IT MUST LAND IN is step 10's: 10a stops at the prediction minus 3, so a HIGH prediction
                    * is the danger side (#748) and the stop must sit at or below the first critical bank (prediction <= critical
                    * + 3); a LOW one is the slow side, outside the step's own "never below" record (`run_walkthrough_routes`
                    * plot_band). Inserting back to 8a's own position (202) and plotting AT ONCE reads low, 205 against 207: the
                    * count is still falling. Waiting for STARTUP RATE to climb back to 0.00 plots it on its way back UP, as 8a's
                    * own point is. MEASURED (routes harness, seeds 42 / 7, 5 / 6 / 7 / 10 past, recovery 30 / 60 / 120 plant-s
                    * after the tile first draws 2.0e4, a player who reads the text AND one who plots on 8b's pulse, each to step 10): 48
                    * of 48 no trip, prediction 207 against a true critical 207 (seed 42) and 209 against 208 (seed 7), all
                    * in the band (the gate rides 10 past / 60 s on seed 42 to the end of the leg, both readers); step 8 takes 7.9-17.0 plant-min (typical 4.1-5.5). The typical route reads 209 / 211 against
                    * 207 / 208 (seed 7 at +3, the band's top; seeds 123 and 1 read 209 / 207).
                    * 20 past is NOT covered: the count is past 2.0e4 at the release and SR HIGH FLUX trips 21 plant-s later.
                    * Rejected, measured on the pulse reader: 185 / under 5.0e3 / "do 8a again" (seed 7 210-212, one at +4, out);
                    * 192 / under 5.5e3 and 6.0e3 (strands and -1). The cue never fires on the typical route (SOURCE RANGE peaks
                    * 13,949 / 13,221). `run_walkthrough_routes` overshoot_8_recover reads this sentence off the card. */
                   note: 'Check that SLOW is lit first: at MED the reactor trips here. Expect 7.0e3 near CONTROL ROD POSITION 485. Keep the clock at 5× while you hold the button. At a faster speed the rods go too far before the count shows it. If SOURCE RANGE passes 2.0e4, the rods went too far: press MED, insert to 485, then plot once STARTUP RATE rises back to 0.00 or more.',
                   label: 'SOURCE RANGE reads 7.0e3 (7,000 counts per second) or more' },
                 /* THE PULSE STAYS DARK THROUGH THE RECOVERY (#824 critic round 1). A rate-only cue (`< 0.035`) latched the
                  * moment 8a's recovery INSERT drove STARTUP RATE to -0.5..-0.7, and Plot point pulsed through the insert,
                  * the settle and the re-approach. MEASURED (critic, then routes harness), a player plotting on that pulse under the
                  * first recovery draft: at 185 with the rods stopped, 198 / 200 against 207 / 208; during the insert, 212
                  * against 207 (10a then stops at 209, past critical). Now (ui/app.js cklHlWhenMet):
                  * no cue while any rod moves, and a move takes the latch back (the tile swings through +0.017 mid-insert);
                  * and the band is 0 to +0.035, a count RISING to its point, never a falling one (the settle after the
                  * insert reads negative). An AND with SOURCE RANGE >= 6,950 was tried and dropped: a board-follower whose
                  * re-release settled under 6,950 never saw the pulse (MEASURED, 192 / 5.5e3 and 6.0e3 variants: 2 and
                  * 13 strands of 24). On the typical route the pulse lights where it did (the rate falls to 0.035). */
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '~', v: 0.0175, tol: 0.0175 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         tick: 'Last point plotted',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          hl: ['Rod Speed — Slow', 'Withdraw', 'Plot point'],
          hl_watch: ['Source Range', 'Startup Rate', 'Control Rod Position'] },
        /* STEP 9 — BLOCK THE SOURCE RANGE TRIP AT P-6 *(OWNER RULING, 2026-09-26, he replied "B" to "B: A,
         * plus a manual source-range block at P-6")*. Sourced: NRC HRTD Westinghouse Technology Manual §9.1
         * (ML11223A263) p.9.1-6, "When the intermediate range indication is on scale, P-6 ... is energized
         * and the source range reactor trip may be manually blocked by the operator. Once the channels are
         * blocked, the high voltage is removed from the source range detectors"; §19 App. 19-1 step 12,
         * "Block the source range high flux trip at P-6 (10-10 amps on the intermediate range)."
         *
         * ⚠ DECLARED ORDERING DIFFERENCE: every source orders criticality, then P-6, then the block. On
         * this plant P-6 is met SUBCRITICAL (MEASURED: INTER RANGE 1.0e-10 A at control rod ~197.6,
         * ~3,100 counts a second; critical ~207 at ~22,600), and step 8 ended at bank ~205 (~202 since the 2026-10-15 SLOW hold) with the count
         * near 21,000 and INTER RANGE 6.5e-10 A. Unblocked, a just-critical core reaches the 1.0e5 trip
         * in minutes (MEASURED, the pre-change typical route: SR trip at bank 208, 0.044 DPM, 19.5
         * plant-minutes into the approach). So the block comes here, after the last 1/M point (the plot
         * needs the count) and before the final pulls. */
        { text: 'Block the source range trip once the plant gives permission (P-6).',
          do: [{ t: 'Check INTER RANGE reads 1.0e-10 A or more while SOURCE RANGE still shows its count.', rows: [0] },
               { t: 'Press TRIP BLOCKS (ROD CONTROL card), then BLOCK on the SR HIGH FLUX row.', rows: [1] },
               { t: 'Check SOURCE RANGE reads a dash, then press TRIP BLOCKS to close the panel.', rows: [1] }],
        why: 'SOURCE RANGE counts single neutrons and trips the reactor above 1.0e5 counts a second. When INTER RANGE reads 1.0e-10 A, both gauges can see the reactor, so the plant lets you block that trip. The panel shows this as P-6 PERMISSIVE. On a real plant P-6 usually comes after the reactor is critical. This core has a strong neutron source, so it comes earlier, near rod position 465.',
          aim: 'A trip is an automatic shutdown. Once the reactor is critical, the count passes this trip\'s limit within minutes.',
          control: 'Trip Blocks', target: 'SR HIGH FLUX reads BLOCKED; SOURCE RANGE off',
          cmd: { action: 'set_trip_block', trip_id: 'sr_high', blocked: true }, hold: 10,
          wait_hint: false, wait_speed: 1,
          accs_ordered: true,
          accs: [{ p: 'ir_amps', op: '>=', v: 9.95e-11,   /* the "1.0e-10" render floor (fmtExp), the P-6 setpoint */
                   hl_watch: ['Intermediate Range', 'Source Range'],
                   tick: 'INTER RANGE 1.0e-10 A or more (P-6)',
                   label: 'INTER RANGE reads 1.0e-10 A or more (P-6)' },
                 { p: 'sr_high_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'],
                   tick: 'SR HIGH FLUX reads BLOCKED',
                   note: 'If you skip this, the reactor trips on SR HIGH FLUX about 2 plant-minutes after the rods start moving in the next step. SR is SOURCE RANGE.',
                   label: 'SR HIGH FLUX reads BLOCKED on the TRIP BLOCKS panel' }],
          hl: ['Trip Blocks'], hl_watch: ['Intermediate Range', 'Source Range'] },
        /* SPELL IT OUT *(OWNER, 2026-09-03, #619 item 21: "uses acronym (SUR) without spelling
         * it out, ie. STARTUP RATE (SUR)")*. The pool now expands it at its first appearance in
         * a visible line (the 7,000-count step) and says "startup rate" in full everywhere else;
         * `cautions` already carried the expansion but a caution is not where a player meets a
         * term for the first time. */
        /* NO SPEED HINT FROM HERE TO THE POINT OF ADDING HEAT (layman playtest 2026-09-07, #653
         * S9): the auto hint offered 60x for this step's then-400 s dwell, and at 60x REACTOR
         * POWER went 0.0 -> 3.4 % between two glances 2.5 s apart and 12.2 % before 1x could be
         * re-selected. `wait_hint: false` suppresses the generated line (ui/app.js). The dwell is
         * 1800 s since #750 and the argument only gets stronger with it. */
        /* USE THE PLOT *(OWNER, 2026-09-08, #660 item 8: "Step 10 should tell user to set rod
         * position to the critical position shown in the 1/m plot. Currently, there is nothing to
         * tell the user how to actually use the 1/m plot except plotting points.")*. This
         * supersedes the 2026-09-03 ruling that the approach carries no rod-position target: the
         * target is now the plot's, which is the plot's whole point.
         *
         * ⚠ THE DIRECTION OF THE PLOT'S ERROR WAS WRITTEN HERE BACKWARDS, AND THE STEP BEFORE IT
         * SAID THE OPPOSITE (#748, layman playthrough). This comment used to read "prediction runs
         * 264 -> 241 -> 217 -> 211 -> 213 over points 2..6 against a true critical of 223 — high
         * early, about ten steps LOW at the end", and this step's note said the reactor is "not
         * yet critical at that position" while the step before it said criticality "arrives a
         * little before the predicted position". Two player-facing fields, opposite directions.
         * The prediction reads HIGH, and criticality arrives BEFORE it. That is the danger side,
         * it is what the leg's third caution names, and it is why both fields say "stop short of
         * the prediction and tap". Do not "tidy" the text back to "to the predicted position".
         *
         * RE-MEASURED AFTER #750 REMOVED THE SIXTH POINT (full stack, PWR2, `hot_zero_power`, the
         * checklist's own 94/63/31/14-step bursts each plotted after its authored hold, panel fit
         * copied from ui/panels/one_over_m.js). FOUR SEEDS, and the answer does not move:
         *
         *   seed   last point   counts     trailing-3 prediction   TRUE critical (rho >= 0)
         *      7      202       8,660 cps         210.6            208 of 627
         *      1      202       9,640             212.1            208
         *     42      202       9,355             210.3            208
         *    123      202       9,633             211.1            208
         *
         * So the final prediction reads about THREE STEPS HIGH (it was five with the sixth point,
         * 212.6-213.4), and the plot is read at 211 rather than 213.
         *
         * ⚠ SUPERSEDED BY THE 600 s SETTLE (2026-09-15, the ruling recorded on step 8 above). The
         * three-step error was the 150 s hold's, and the step text no longer claims a SIZE at all
         * — it claims a DIRECTION. Re-measured on this tree with step 8 holding 600 s, same
         * ladder, same panel fit, four seeds: the final prediction is 208.0 to 209.0 against a
         * true critical of 208, i.e. 0 to 1 step high. The "stop three steps short of the
         * prediction and tap up" instruction therefore lands the player at about bank 205 —
         * three steps BELOW critical — instead of on it, which is what the line always meant.
         * Do NOT re-tidy the text back to a number: the error is a function of how long the
         * player waited, and only its sign is fixed (27 samples across two passes, never below).
         *
         * THE `cmd` NOW LANDS WHERE THE TEXT SENDS THE PLAYER, which it did not before. The old
         * form drove 15 SLOW steps from 211 to 226 — thirteen steps past a prediction of 213, a
         * gap this comment carried as ⚠ OPEN. From 202 the creep is ELEVEN steps to 213: the
         * player holds to just short of the prediction (211) and taps up, and 213 is two taps
         * past it, which is what "then tap single steps" is. The size is not a preference, it is
         * the derivation `run_reactivity.js` re-runs against the live pool on every gate —
         *     creep = (critical position − the plotted bursts) + the excess you want behind it
         * — and 11 is what leaves a SMALL excess: rho(213) − rho(207) = +46 pcm, against +148 for
         * the old 226 and a bound of 60 in the runner. Four creeps were measured full stack
         * before this one was chosen (seed 42, time from the creep press to REACTOR POWER 0.1 %):
         *
         *   creep   lands   excess pcm   to 0.1 % power
         *      9     211        31         2243 s        at the prediction, but a 37-minute wait
         *     10     212        38         1766 s
         *     11     213        46         1444 s        <- authored
         *     12     214        54         1214 s        90 % of the runner's own bound
         *   (15)    (226)     (148)        ( 305 s)      the pre-#750 route, three reds
         *
         * A smaller excess is a slower climb — that is the whole of the owner's "reduce
         * overshoot", and it is paid for in dwell. 11 keeps a quarter of the bound in hand rather
         * than sitting on the envelope wall, and costs four minutes against 12. THE HOLD FOLLOWS
         * THE EXCESS: the replay asserts `acc` at the END of `hold`, so 400 s would now assert on
         * a plant reading 1e-4 %. Measured across seeds 1/7/42/123 the crossing is at 1444, 1506,
         * 1650 and 1506 s; 1800 leaves 9 % over the worst. Move the creep and this hold moves. */
        { text: 'Make the reactor critical: the chain reaction keeps itself going. Hold STARTUP RATE at +0.3 to +1.0.',
          do: [{ t: 'No 1/M prediction: hold WITHDRAW at SLOW until STARTUP RATE reads +0.3.', t_1m: 'Press SLOW, then hold CONTROL WITHDRAW to step {stop}, 3 steps short of the predicted {pred}.', rows: [0] },
               { t: 'Hold WITHDRAW at SLOW until STARTUP RATE reads +0.5, then let go.', rows: [1], until: { p: 'startup_rate_dpm', op: '>=', v: 0.495, latch: true } },
               { t: 'A plant-minute later, if STARTUP RATE reads below +0.3, tap WITHDRAW once.', rows: [1] },
               /* MEASURED 2026-12-24, one minute after the taps, from +1.20: 1 tap +1.34 (still rising), 4 taps +1.14, 6 taps +1.02, 8 taps +0.90 */
               { t: 'If STARTUP RATE reads above +1.0, tap INSERT 8 times. Then wait a plant-minute.', n: -8, wait_s: 60, rows: [0, 1], when: { p: 'startup_rate_dpm', op: '>', v: 1.005 }, line: 'STARTUP RATE is above +1.0. Tap INSERT 8 times, then wait a plant-minute.' }],
          rules: 'Only if needed',
        why: 'Critical means the chain reaction keeps itself going. A crew declares it when STARTUP RATE stays steady above zero with the rods still. Below about 1 % power nothing slows the reaction by itself, so how far past critical you stop the rods decides how fast power rises. Crews keep the rate under 1.0, usually near 0.5.',
          aim: 'The prediction is accurate to about three steps, so stop the rods that far short of it.',
          /* ⚠ THE NOTE WAS 2,103 CHARACTERS AND THE PLAYER LOST THE ACTION IN IT (#653 S-12,
           * 2026-09-15 layman playtest). MEASURED on the built pool before this edit: note 2103
           * chars, `why` 502, `text` 107 — eleven numeric thresholds and three conditional
           * remedies at the same visual weight as the five actions. The reviewer read it twice,
           * retained the lesson ("watch INTER RANGE, not REACTOR POWER") and lost the instruction
           * ("stop 3 steps short"), which is the wrong half to lose.
           *
           * SPLIT BY KIND, NOT BY LENGTH: the note now carries only what the player DOES and the
           * readings that tell them to do something else; everything that explains the plant moved
           * into `why`, which the card draws as the BACKGROUND block — AS FAR AS THE STYLE GATE
           * ALLOWS. Nothing was deleted; every number in the old note is still on this step, and one
           * was ADDED (the low-side remedy).
           *
           * ⚠ THE LENGTH BARELY MOVED, AND THE REASON IS A GATE, NOT A CHOICE: 2,103 -> 2,023 chars.
           * `run_style`s W-detail check caps a step's details paragraph at THREE SENTENCES, so `why`
           * (502 -> 595) can hold only the core teaching; the rest had to stay in the note. What DID
           * change is the ORDER, which is what the reviewer actually lost: the five actions and the
           * four rate/PERIOD remedies come first, and the instrument teaching now sits behind
           * "Behind the readings:" at the end. A real shrink needs either the W-detail cap relaxed
           * (a style ruling) or the actions turned into `accs_ordered` rungs (a grading change).
           *
           * THE ADDED REMEDY IS THE LOW SIDE (#653 S-10). The note gave three remedies for a rate
           * too HIGH and none for too LOW: the reviewer settled at +0.01 DPM with PERIOD reading
           * 2,391 s and stalled, having to infer "tap more". On-plan figures inherited from the
           * pre-existing measurement on this step (~0.15 DPM settled, five steps above critical;
           * PERIOD 150 to 200 s; under 60 s means too far out); the stall figures are the
           * playtest's own. `target` widens 150 s -> 150 to 200 s to match.
           *
           * THE ACCEPTANCE IS UNTOUCHED — this is a copy change. `accs_ordered` was available and
           * deliberately not used: turning the single `acc` into a rung sequence is a GRADING
           * change and owes its own measurement.
           *
           * ⚠ AND IT IS NOW SETTLED THAT IT STAYS THAT WAY *(OWNER RULING, 2026-09-20: "A", on
           * drawn options — leave step 9 unordered and close the rungs item as superseded)*. The
           * 2026-09-15 ruling "Turn the actions into ordered rungs" was aimed at THIS step while
           * its acceptance was still a single `acc`; #749/option B then gave it a purpose-built
           * two-row `accs` with `implied_by: 'power_pct'` on 2026-09-18, three days later.
           *
           * THE TWO MECHANISMS ARE MUTUALLY EXCLUSIVE BY DESIGN AND THE EXCLUSION IS GATED:
           * `implied_by` is "Ignored on an `accs_ordered` step, where position is meaning", and
           * `run_checklist_pwr2` §2ad reddens if one is authored there — 2ad.3/4/5 are wired to
           * this step's exact two-row shape. So ordering costs the INTER RANGE soft-lock fix: a
           * dead INTER RANGE channel is reachable from the Failures tab and strands the step for
           * ever, and ordering makes it WORSE, because that rung would then block every rung
           * behind it. Trading a measured soft-lock fix for a display improvement is the wrong
           * way round. The parked draft also carried a last rung of `power_pct > 0.1`, the exact
           * threshold #749 moved to 0.05 because `digits: 1` renders 0.05 as "0.1".
           *
           * If the five actions are ever to be broken up, the cheap half needs no grading change
           * (split the note into per-row `ask` text); making BOTH work needs `implied_by` taught
           * to survive ordering, which is a design change to a freshly-ruled guard and owes its
           * own issue and its own measurement. Steps 5-8 keep their rungs and are unaffected.
           *
           * ⚠ "NOTHING WAS DELETED" AND "Behind the readings:" ARE BOTH STALE AS OF 2026-09-18.
           * The reconcile to `Blueprint/walkthrough_steps/02_mode3_to_mode1.md` took his note,
           * which ENDS at "press it before the rods will move again" — the whole instrument-teaching
           * tail is gone, 2,023 -> 1,222 chars, and there is no "Behind the readings:" block left to
           * find. Read the paragraphs above as the record of a previous edit, not as a description
           * of what ships. What the tail carried is not lost from the LEG: step 10's note still says
           * the plant behaves the same at any speed and that SOURCE RANGE hands over above 1.0e5,
           * step 11 still teaches the hand-over, and step 8's Background still defines the rate. */
          control: 'Control Bank', target: 'STARTUP RATE +0.3 to +1.0 with the rods still',
          /* THE DWELL GETS A SPEED, AND IT IS MEASURED *(OWNER, 2026-09-14: "We could mention that
           * dwell in the walkthrough and have the user put it at 5 or 10x speed. We should test this
           * region.")*. This step carried `wait_hint: false` and a note saying "stay at 1×", both from
           * the #653 S9 layman pass of 2026-09-07 — which measured the PRE-#750 leg, where the creep
           * left +148 pcm behind it and power ran to 12.2 %. #750 cut the creep to +46 pcm and the
           * climb now arrests on its own, so that finding does not reproduce and the hint is safe.
           *
           * MEASURED (#753): the same saved state at the creep press, driven through steps 8-11 at
           * 1× / 5× / 10× / 30× / 60×. The plant is INDISTINGUISHABLE at every speed — reactivity
           * crosses zero at t=703 s and bank 207 in all five, power reaches 0.1 % at 2109-2110 s,
           * peak power over the four steps is 4.0112-4.0113 %, and NOT ONE speed drop fires with the
           * attention-stop and speed-hold defaults ON: no new alarm, no warp refusal. What the speed
           * really costs is the player's eye. Worst REACTOR POWER change inside one 2.5 s glance:
           *   1× 0.020 %   5× 0.094 %   10× 0.186 %   60× 1.083 %
           * 10× is the recommendation; 60× is where a glance stops being a glance.
           *
           * IT IS IN THE `note`, NOT IN A `wait_hint`, AND THAT IS FORCED. `ui/app.js` prints its own
           * ⏩ line for any step with `hold >= 180` unless `wait_hint` is FALSE, and it picks the rung
           * itself: `RD.CklSpeedHint(1800)` against the ruled 30 s wall target returns 60×. So
           * authoring the string here would have printed "set the speed control to 60×" immediately
           * followed by my "use 10×" — the app contradicting the step in one line. `wait_hint: false`
           * suppresses the generated line entirely and there is no third state; an authorable CAP on
           * the rung is an app.js change and is filed rather than smuggled in here.
           *
           * THE THIRD STATE NOW EXISTS, AND IT HAD TO (#796, 2026-09-20). `wait_speed` is that cap.
           * Once the walkthrough started PRESSING the speed control for the player, `wait_hint:
           * false` alone meant "this step is played at 1x" — forcing real time on the step whose
           * own note says to put the clock on 10x, the rung #753 measured. `wait_speed` decides
           * the CLOCK, `wait_hint` still decides the LINE, so the app sets 10x and stays silent:
           * the note above teaches the speed in the step's own words and a second sentence from
           * the app is exactly the contradiction the paragraph above is about. */
          wait_hint: false,
          /* ---- THE BAND, THE PERIOD AND THE HANDOFF — ALL MEASURED ON THE AUTHORED ROUTE ----
           * *(OWNER RULING, 2026-09-14/15: "Rewrite both"; his diagnosis: "the rate the power
           * climbs seems to be is nothing until it suddenly shoots up in power if the user has
           * pulled the rods out too far. It could be we need to explain how to use the
           * intermediate range better.")*
           *
           * Full stack, `hot_zero_power`, seed 42, tick()-driven at 10x, the whole ladder driven
           * as authored (94/63/31/14 at MED with the new 600 s last settle) and then the creep at
           * SLOW. Both cases land with the rods STILL and nothing else touched. True critical is
           * bank 208 of 627, re-measured parked (rho −1.44 at 207, +6.19 at 208, 7.6 pcm/step).
           *
           *   t after the rods stop        +11 creep -> bank 213 (+5)      +19 creep -> 221 (+13)
           *     12 s   SUR / PERIOD             0.255 / 104 s                 0.568 /  46 s
           *    180 s                            0.182 / 142 s                 0.525 /  49 s
           *    600 s                            0.168 / 157 s                 0.256 / 102 s
           *   1200 s                            0.163 / 159 s                (levelled, 6.99 %)
           *   REACTOR POWER first reads 0.1 %   1396 s (23.3 min)             400 s (6.7 min)
           *   power it levels at                ~4 % (INHERITED, #753)        7.0 % (measured)
           *   INTER RANGE over the 0.0 % window 9.7e-10 -> 2.5e-6 A           3.3e-9 -> 5.7e-4 A
           *
           * WHAT THE STEP TEXT NOW SAYS, AND WHY EACH NUMBER IS THE ONE ABOVE: "around 0.15
           * settled" (0.163 at 10-20 plant-minutes) · "around 0.5 means about eight steps further
           * out" (0.525 at +13, which is eight steps past the authored +5) · "power arrives about
           * three times sooner" (1396 / 400 = 3.5) · "about 150 seconds on plan, under 60 says
           * you are out too far" (158 s vs 49 s) · "0.0 % for about twenty-five plant-minutes
           * while INTER RANGE climbs three decades" (23.3 minutes; 9.7e-10 to 2.5e-6 is 3.4).
           *
           * ⚠ TWO FIGURES FROM `Diagnostic/APPROACH_CONTROLLABILITY_2026-09-14.md` §6 ARE NOT IN
           * THE TEXT BECAUSE THEY DID NOT REPRODUCE, and both would have taught the wrong thing:
           *
           *   - "the first reading after a TAP is about SEVEN TIMES the settled value". Measured
           *     here on an actual single-step tap — plant still 1200 s at bank 212, then one tap
           *     to 213 — STARTUP RATE goes 0.137 before to a peak drawn reading of 0.187 and back
           *     to 0.16: **1.3x, not 7x**. The report's 1.15 DPM at 12 s was the tail of a
           *     CONTINUOUS withdrawal from bank 0, not a tap. After the authored 11-step creep it
           *     is 0.255 against 0.163 settled, 1.6x. So the honest sentence is "it runs high
           *     while a rod is moving and goes on falling for several minutes", which is what the
           *     note says; a "seven times" claim beside a tile reading 0.19 would read as broken.
           *   - "power will arrive SIX times sooner" at +13 steps. Measured 3.5x (1396 s vs
           *     400 s), and the report's own §4a/§4b tables say 1809 / 609 = 3.0x — its §6.1
           *     proposal disagreed with its own measurement. The text says "about three times".
           *
           * AND WHAT IS DELIBERATELY ABSENT: any suggestion that something stops you. There is NO
           * startup-rate rod withdrawal block on this plant (`pwr2_shell.js` hands the kernel
           * `interlocks: []`; measured with a positive control in APPROACH_CONTROLLABILITY §5a),
           * one was measured and recommended against, and the owner has not ruled for one. The
           * note's "over 1.0 with the rods already still, tap INSERT once and wait" is an
           * operator action, not a protection. */
          /* +8/+3 -> +10/+1 (2026-09-26-develop-k): the replay's plots now print 215, not 213, and 9a is
           * `reach_1m` — MEASURED, the +8 stop at 210 (5 short) never ticked 9a (replay red). 212 is 3
           * short of 215 (and past the mark of any prediction up to 215); the +1 lands on 213 as before. */
          /* 2026-09-27-develop-a: +1 -> +7. The replay's 212 is the mark; +7 lands 219, 12 past critical
           * (207), where 10b's hold to +0.5 releases on the card's own route (MEASURED, seeds 42 / 7). */
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 12, speed: 'slow' }, hold: 300,
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: 10, speed: 'slow' } },
          /* ---- STEP 9 GRADES THE APPROACH, WHICH NOTHING DID BEFORE (2026-09-23 split) ----
           * His 9a is "Rods stopped 3 steps short of the 1/M prediction" and his 9b "STARTUP RATE
           * positive and steady with the rods stopped". Old step 9 graded neither — its rows were
           * the climb's (INTER RANGE / REACTOR POWER), which moved to step 10 below.
           *
           * (2026-09-26-develop-k: `below_1m` + the stop became `reach_1m: 3.9` — see the 9a row. The
          * table below is the OLD rule: 2 short and AT the prediction now tick too, on arrival.)
          * 9a's "3 SHORT" HALF IS GRADED (2026-09-24; owner option selected that day: "Build a way
           * for the sim to read the 1/M prediction so '3 short' can be checked (new work); keep the
           * cap."). `below_1m: 3` adds to the 60 s `stopped` row: CONTROL ROD POSITION at or below
           * the prediction the 1/M panel PRINTS, minus 3 — the instrument, not true critical (Hard
           * Rule 1). The panel sends each sample it plots down with `plot_1m_point`, the instructor
           * keeps the same table through RD.OneOverMCore (layers/instructor_layer.js), and the fit
           * and the rounding are that one module's. Further short still ticks (the prediction
           * reads high); AT the prediction, or 1-2 short, does not. NO PREDICTION (never plotted,
           * one point, Clear, a rewind past the last point) grades the stop alone and the card
           * says so — a row waiting on a number the panel is not printing would strand the player.
           *
           * MEASURED, live runtime, `hot_zero_power`, plots at banks 0/84/156/185/197 with 120 s
           * settles, then a SLOW pull from 197 (run_checklist_pwr2 §2am):
           *   seed 42: prediction 211.  stop 211 or 209: 9a never.  208: 9a +63 s, step done
           *            +387 s.  205: 9a +63 s.  Clear, stop 211: 9a +63 s, "no prediction" line.
           *   seed 7:  prediction 210.  stop 210 or 208: never.  207: 9a +63 s, taps to 210,
           *            step done +1296 s.  Clear: as seed 42.
           * The AUTHORED replay plots mid-burst (0/79/155/188/202) and predicts 213 on both seeds,
           * so its old single +11 pull stopped AT the prediction and 9a refused it. The route is
           * now +8 (bank 210, 3 short), then `replay_then` +3 once 9a latches — the downstream
           * leg still starts from 213, the bank its holds were measured on. A stop at 210 alone
           * was measured and REJECTED: power arrives too late for step 10's 1320 s hold (REACTOR
           * POWER 0.003 % seed 42, 0.001 % seed 7 at its end).
           *
           * ⚠ SUPERSEDED 2026-09-26-develop-k: the hidden row below is gone — its 300 s is 9b's own
          * `still_s`, and 9a ticks on ARRIVAL at prediction minus 3 (`reach_1m`), not after a stop.
          * The paragraphs down to THE FLOOR are the record of the old shape.
          *
          * 9b IS TWO GRADED ROWS AND ONE DRAWN LINE. His "wait about five plant-minutes, then
           * read" is a DWELL, and a rate band on its own cannot carry one: straight after a tap the
           * rate overshoots and falls for minutes, so a band alone ticks on the transient. So a
           * HIDDEN `stopped` row (300 s, his five minutes) sits between 9a and the drawn rate row;
           * `accs_ordered` means the rate row cannot latch until the rods have been still five
           * minutes, and a tap un-ticks both, which is his "repeat" loop. Hidden, not `cont`, so
           * his one `()` line stays one line; it is still graded, and the drawn rate row cannot
           * show ✓ while it is unmet (an ordered, re-grading row is held off by any unmet row
           * before it). The ACTIVE substep during the wait is therefore 9b — 10×, his rung.
           *
           * ⚠ 9a LATCHES (`latch: true`, 2026-09-23 layman playtest S-1). This paragraph used to end
           * "a tap hands the clock back to 9a's 1×, which is his 'back to 1× before every tap'" —
           * and that was AFTER the tap, not before it. MEASURED, live runtime, seed 42, stop at 207
           * then one tap per five minutes: every tap took the verdicts from 100 to 000 within 4 s,
           * the active substep fell to 9a (rung 1×), and 60 plant-s later 9a re-ticked and auto
           * forced 10× again — so the tap had already landed at whatever speed the player chose,
           * and the 1× that followed only cancelled the wait. The HOLD 9a re-graded is still graded
           * by the hidden 300 s row, which does not latch, so completion is unchanged.
           *
           * THE FLOOR IS 0.055, NOT 0.05 (S-2, same pass): the tile draws STARTUP RATE with
           * `toFixed(2)`, so 0.05 sat mid-way through the "+0.05" band — a reviewer read "+0.05" and
           * the row failed. 0.045 (the band's lower edge) completes the ρ +0.3 bank in the table below (INHERITED; a re-run at ρ −0.2 did not); 0.055 (its
           * upper edge) was re-measured on banks 205-207, seeds 42 and 7, 3600 s: never. It loses
           * seed 7's bank 208 (ρ +2.3 pcm, 0.056 at the dwell's end and 0.009 an hour later) — a
           * core that close to critical is one more tap in his loop, not a lost player.
           *
           * THE RATE BAND IS 0.05 TO 1.00 DPM, AND 0.05 IS A MEASURED LINE, not a round number. His
           * note calls 0.01 "stopped short" and 0.15 "as written"; the floor has to sit between.
           * MEASURED, full stack, `hot_zero_power`, the leg driven as authored to step 9's entry
           * (bank 202), then the bank stopped at a fixed position and the candidate grading run
           * every broadcast for 1800 s (ρ = true reactivity at the tick, recorded, not graded):
           *
           *   route                 stopped 300 + 0.05-1.00   stopped 300 + 0.045-1.00   stopped 240 + 0.045
           *   bank 202 (no pull)          never                      never                   never
           *   bank 206                    never                      never                   never
           *   bank 207  seed 42           never                   +352 s  ρ +0.3             +281 s  ρ  0.0
           *   bank 207  seed 7            never                      never                +281 s  ρ −5.1  ✗
           *   bank 208  seed 42        +349 s  ρ +7.9             +349 s                   +289 s
           *   bank 208  seed 7         +353 s  ρ +2.8             +349 s                   +289 s
           *   authored creep to 213    +383 s  ρ +46 (both seeds, STARTUP RATE 0.157-0.183)
           *
           * So a 240 s dwell ticks a SUBCRITICAL core (the ✗), and 300 s with a 0.05 floor never
           * does on either seed. A `steady` row on the rate was measured too and added nothing:
           * with the 300 s dwell in front of it the verdicts were identical or later, and without
           * the dwell it latched on subcritical banks 205-207 (a decaying rate is steady enough).
           * The top of the band is "over 1.0" in his note — 1.005 is the edge the tile draws as
           * "1.00" — so a rate the note says to INSERT on is never a check-off.
           *
           * 9b READS A SETTLED RATE (2026-09-24, coordinator's call on a grading defect the route gate
           * found). The 300 s dwell was a CLOCK, not a settle: MEASURED, run_walkthrough_routes typical
           * route, seed 42, stop at bank 208 (prediction 211 minus 3): the band row met on ONE read of
           * 0.069 DPM 5 plant-min after the pull while the rate was still falling — 0.048 at 10 min,
           * 0.024 at 40 — and step 10's climb to 0.05 % then took 127.3 plant-min against the card's
           * "45 to 60". So a hidden `steady` row on the rate sits between the dwell and the band:
           * half-window means within 5 % over a trailing 240 s. `v` is RELATIVE, which step 5's note
           * calls meaningless on a channel that settles to ZERO — this one never grades near zero
           * while it matters: the band after it needs 0.055 or more, so the window mean is >= ~0.05.
           * MEASURED, the live runtime, one fixed bank from the typical route's step-9 entry, seed 42
           * (first meet of stopped 300 + steady + band, after the last rod motion; settled = +30 min):
           *   bank 208  old rule +6.3 min at 0.066, settles 0.022      NEW never (it must be tapped on)
           *   bank 209  old +6.5 min at 0.086, settles 0.051           NEW +13.2 min at 0.062; climb 56.6 min
           *   bank 210  old +6.5 min at 0.106, settles 0.077           NEW +12.6 min at 0.089; climb 34.3 min
           *   bank 211  old +6.7 min at 0.125, settles 0.104           NEW +10.4 min at 0.115; climb 24.6 min
           *   bank 213  old +7.0 min at 0.184                          NEW +8.8 min at 0.179; climb 14.2 min
           * (W 120 s did not refuse bank 208 at v 0.08-0.10; W 180-300 s all refuse it — 240 s is the
           * middle.) A falling rate at 0.06 drifts ~12 % per window; settled noise at 0.06 is ~4 %.
           * Typical route, now: reads 208/0.069 (wait), 208/0.048 (tap), 209/0.059 (tap), 210/0.084 —
           * step 9 21.6 min, 10 31.1, 11 14.4 (seed 42); seed 7 26.7 / 45.5 / 20.6 (final read 0.063).
           * A settled read under the floor is the note's own "0.02 to 0.05: one more step out".
           * Sub-critical banks cannot complete: the row is one more conjunct in front of the 0.055 band.
           *
           * THE HOLD IS 720 s (480 before the settle row; the replay's rate was still drifting 5.6 %
           * at 480 s) AND STEP 10's IS 1320 s — the old 1800 split, not lengthened. The
           * authored route met every row at +383 s (1.25x inside 480) as one +11 pull; split +8 then
           * +3 (2026-09-24, above) the last rod motion is at +142 s, so the 300 s dwell ends +442 s,
           * 1.09x inside 480 (MEASURED, replay, seeds 42 and 7: 338 s still at the hold's end).
           * REACTOR POWER 0.1 % came
           * at 1444-1650 s from the creep press across seeds 1/7/42/123 (INHERITED, the table
           * above), i.e. 964-1170 s into step 10, 1.13x inside 1320.
           *
           * ⚠ `overtaken` CLOSES A SOFT LOCK THE DWELL OPENS (quality pass, 2026-09-23, MEASURED,
           * full stack, the leg driven as authored to step 9's entry at bank 202, then one
           * continuous SLOW pull to a fixed bank and the note's policy after every five-minute
           * dwell: over 1.0 INSERT one, under 0.05 WITHDRAW one). A pull far enough out that power
           * reaches the heating range before the 300 s dwell ends leaves the rate FEEDBACK-limited
           * near zero, and every tap the note asks for is cancelled by the temperature coefficient
           * inside the next dwell — so the band row never meets again:
           *
           *   pull to   seed 42                               seed 7
           *   213       done +405 s (0.178 DPM)               done +404 s (0.162)
           *   225       done +495 s (0.691, power 0.72 %)     done +495 s (0.693, 0.37 %)
           *   230       done +532 s (0.095, power 8.7 %)      done +532 s (0.129, 7.9 %)
           *   235       NEVER in 3600 s — 10 taps, 0.023 DPM after the first dwell, bank 245,
           *             REACTOR POWER 18.7 % (both seeds)
           *   240, 250  the INTER RANGE rod stop (20 %) refuses the next tap; same dead step
           *
           * So the step is left to the plant once REACTOR POWER reads 0.5 % — step 11's own floor,
           * the band edge `toFixed(1)` draws as "0.5". Below it no lock exists: under the heating
           * range a positive reactivity keeps the rate up and one more tap lifts it (MEASURED: taps
           * one at a time from 205 complete at +2010 s seed 42, +2349 s seed 7; 0.000 % power
           * throughout). The authored route reads 0.000 % when step 9 completes, so the skip never
           * fires on it. It also relieves the dead-STARTUP RATE strand of the pinned HR1 set once
           * power arrives. `run_checklist_pwr2` §2aj drives the 235 pull and the authored creep. */
          overtaken: { p: 'power_pct', op: '>=', v: 0.45,
            text: 'This step is skipped. REACTOR POWER is already at 0.5 % or more, so the reactor is critical and is making power. Step 12 says what to do with the rods.',
            industry: 'REACTOR POWER 0.5 % — CRITICALITY APPROACH OVERTAKEN. Rods stopped; STARTUP RATE under 1 DPM.' },
          accs_ordered: true,
          accs: [{ p: 'control_bank_steps', op: 'stopped', v: 60, latch: true,   /* S-1, 2026-09-23; the op is the NO-PREDICTION fallback only since develop-k */
                   /* 9a TICKS ON ARRIVAL (2026-09-26-develop-k; OWNER, release blocker: "9a doesnt reliably
                    * check off when i put the rods to 3 steps away from the prediction, sometimes i have to
                    * time warp and wait several plant minutes ... i think it should check right away when i
                    * hit 3.9 steps away from the critical prediction"). `reach_1m: 3.9` replaces the old
                    * `below_1m: 3` + 60 s `stopped` pair: with a prediction printed, the row is met the
                    * broadcast CONTROL ROD POSITION reads prediction minus 3 or more — moving or not, and
                    * past the prediction too (9b's reading and "over 1.0, INSERT" correct an overshoot; a
                    * row that refused it would strand him). MEASURED, run_walkthrough_routes typical route,
                    * seeds 42 / 7 / 123, before: 9a ticked 59.5 / 64.1 / 64.1 plant-s (595-641 broadcasts at
                    * 1×) after the bank reached the mark. After: see TUNING_LOG 2026-09-26-develop-k. No
                    * prediction (never plotted, Clear, a rewind past the last point) keeps the 60 s stop and
                    * the card's "no prediction" line. */
                   reach_1m: 3.9,
                   tick: 'CONTROL ROD POSITION 3 steps short of the prediction',
                   /* THE STOP AS A NUMBER (layman chain pass 2, S-3, 2026-10-15): the prediction lives in the 1/M window the
                    * step before says to close, and the player had to subtract 3 from memory. With a prediction printed, the card
                    * draws this instead of `ask`: {stop} = prediction minus 3, {pred} = the prediction (ui/app.js cklAskText). */
                   
                   wait_speed: 5,
                   label: 'CONTROL ROD POSITION 3 steps short of the 1/M prediction' },
                 /* 9b: ONE TARGET RATE, READ FIVE MINUTES AFTER A TAP *(OWNER, #807 item 10, 1.8.0-rc6
                  * playtest: "step 9a checked off but 9b remained dark and never lit up or checked off. It
                  * did appear once for a short time then went dark again. 9b also has way too many lines
                  * of instruction. ... should we pick a target startup rate to target so the player knows
                  * when to pull the rods a step instead of sitting forever if they didnt pull enough?")*.
                  *
                  * ROOT CAUSE, MEASURED (2026-09-26, full stack, seeds 42 and 7). Near critical this core's
                  * STARTUP RATE keeps FALLING for 20 to 30 plant-minutes after the rods stop (the
                  * source-driven approach to the stable period): bank 209 reads 0.080 at 5 min, 0.060 at
                  * 10, 0.049 at 20, 0.045 at 30. The old hidden `steady` row (5 % relative over 240 s)
                  * met WHILE the rate was still falling (record (g): 209 first met at +13.2 min, 0.062),
                  * and the drawn band's floor, 0.055, sits between that reading and where the rate goes
                  * next — so the check-off lit, then the rate slid under the floor (or the relative
                  * `steady` let go on the next noisy half-window) and it went dark. At 208 the rate
                  * settles near 0.02-0.03, and the relative test on so small a number flickered met /
                  * unmet 20 times in 25 plant-min (seed 42) while the band stayed unmet.
                  *
                  * THE FIX IS A TARGET THE CHECK-OFF CAN LATCH ON. Single-pull asymptotes, measured:
                  * 209 0.045, 210 0.07, 211 0.10, 212 0.13, 213 0.165, 214 0.19 (about +0.03 a step);
                  * five-minute reads 0.080 / 0.103 / 0.122 / 0.149 / 0.176 / 0.207. A floor of 0.145 (the
                  * lower edge of the tile's "0.15", toFixed(2)) is first met at 212-213, whose SETTLED rate
                  * is 0.13-0.165 — so a `>=` row (latches) cannot tick on a rate that later sags into a
                  * slow climb, and nothing re-grades to flash. The steady row goes: at this floor a
                  * five-minute read is at most ~15 % above where the rate settles.
                  *
                  * THE FIVE PLANT-MINUTES ARE THE ROW'S OWN `still_s`, NOT A HIDDEN ROW IN FRONT OF IT
                  * (2026-09-26-develop-k; OWNER, release blocker: "9b just doesnt unlock ... it should unlock
                  * right away", then "the step doesnt unlock until 5 minuts pass and then lockes again when
                  * i hit withdaraw ... its not intuitive"). A hidden ordered `stopped` 300 s row sat between
                  * 9a and this one: the card mutes every row behind the first unmet row (ui/app.js
                  * `ordWait`), so 9b drew dark until the rods had been still five minutes and went dark
                  * again on every tap. MEASURED before, typical route: 9b locked 2066-2682 plant-s of the
                  * step (seeds 123 / 42), 244 s after 9a on seed 42. `still_s: 300` keeps the same claim —
                  * the rate is read five plant-minutes after the last rod motion, so a tap's spike cannot
                  * tick it (run_checklist_pwr2 §2ak.5) — inside this row's grading, where it delays the
                  * TICK and never the unlock. It is also 9a's latch's re-assertion (§2ak.1). */
                 /* 10b: A STEADY RATE IN +0.3 TO +1.0 *(OWNER RULING, 2026-09-26, "B"; A = "9b becomes 'tap until
                  * STARTUP RATE is steady between +0.3 and +1.0' (sourced: 0.5 typical, 1.0 limit)")*. Sources:
                  * Turkey Point 2020 special inspection (ML20344A126) p.11, "withdrawing rods in steps and
                  * establishing a lower SUR of 0.5 dpm"; H.B. Robinson GP-003 step 8 (ML120480088), "The MAXIMUM
                  * Startup Rate allowable is 1.0 dpm." (EVIDENCE.md rows 13-14.)
                  *
                  * ⚠ "HOLD, THEN TAP", NOT "TAP" ALONE — MEASURED, and the reason is the 1.0e-8 A level point.
                  * One-step taps a plant-minute apart from the 3-short mark (bank 205) first read +0.3 at bank
                  * 217 after 13.6 plant-minutes, with INTER RANGE already 1.2e-7 A — a decade past the level
                  * point step 11 asks for. Holding WITHDRAW at SLOW until the tile reads +0.5 releases at bank
                  * 219 in 1.9 plant-minutes with INTER RANGE 2.3e-9 A; a minute later it reads 0.43 (in band)
                  * at 7.3e-9 A. Released at +0.4 the settled rate is 0.29 (one tap short); at +0.6, 0.53 but
                  * INTER RANGE is past 1.0e-8 before the minute is up. The taps stay as the trim.
                  * `~` 0.65 ± 0.355 = 0.295 to 1.005, the tile's "+0.30" to "+1.00"; `still_s: 60` reads it a
                  * plant-minute after the last rod motion, so the moving-rod reading (runs high) cannot tick it. */
                 { p: 'startup_rate_dpm', op: '~', v: 0.65, tol: 0.355, still_s: 60,
                   tick: 'STARTUP RATE +0.3 to +1.0, rods still a plant-minute',
                   note: 'Expect to hold WITHDRAW for about 10 to 15 seconds at 10×.',
                   /* 10× (#818, the owner's R2 ruling 2026-10-01: rod buttons stay momentary). At 1× this hold
                    * was 85 to 95 wall-seconds of continuous mouse-down on the typical routes (138 from an
                    * undershoot). MEASURED, scratch copy of run_walkthrough_routes with the hold driven as a real
                    * rod_start / rod_stop and the release a reaction time after the tile first reads +0.5,
                    * seed 42 — typical / typical_pass3 / undershoot_10 / fast_tap / past_pred_10:
                    *   1x,  0.5 s: 94.6 / 84.2 / 138 wall-s; stops 218 / 217 / 217; first read 0.377 / 0.357 / 0.368
                    *   5x,  0.5 s: 19.6 / 17.3 / 28.1;        stops 218 / 217 / 218; reads 0.391 / 0.372 / 0.376
                    *   10x, 0.5 s: 10.1 / 9.0 / 14.4;         stops 218 / 218 / 218; reads 0.405 / 0.387 / 0.397
                    *   10x, 1.0 s: 10.6 / 9.5 / 14.9;         stops 219 / 219 / 219; reads 0.437 / 0.422 / 0.424
                    * Every route's first read is in the +0.3 to +1.0 band at every speed, step 10 completes in 2.8
                    * to 4.2 plant-minutes and step 11 follows; a 1 s reaction at 10× costs one step. 10×, not 5×:
                    * the same stop, half the hold. */
                   wait_speed: 10,
                   label: 'STARTUP RATE +0.3 to +1.0, rods still a plant-minute' }],
          hl: ['Withdraw', 'Rod Speed — Slow'],
          hl_watch: ['Startup Rate', 'Source Range', 'Control Rod Position'] },   // PERIOD dropped: haloed, never named (#809 layman pass 13)
        /* ⚰ OLD STEPS 10 ("Let power rise from critical with the rods still", INTER RANGE 1.0e-7 A then
         * REACTOR POWER 0.1 %) AND 11 ("Let power climb to 0.5 %") ARE GONE (2026-09-27-develop-a, OWNER
         * RULING 2026-09-26 "B"). They rode a reactor left supercritical from the approach all the way to
         * 1 %; the ruled sequence LEVELS it at 1.0e-8 A (step 11 below) and then starts the climb to the
         * point of adding heat from a critical core (step 12). Their `implied_by` INTER RANGE row and its
         * measurements are the record in git (`git show f5e08376:ui/manual_procedures.js`). */
        /* STEP 11 — LEVEL AT 1.0e-8 A AND RECORD THE CRITICAL DATA *(OWNER RULING, 2026-09-26, "B": "A,
         * plus a manual source-range block at P-6"; A = "a new step levels power at 1×10⁻⁸ A in the
         * intermediate range and records the critical rod position and boron")*. Sourced: NRC HRTD
         * Westinghouse Technology Manual §19 (ML11223A342) p.19-8, "Power is stabilized at 10-8 amps to
         * record actual critical conditions. The data recorded consists of the control rod positions,
         * boron concentration, and RCS loop average temperatures."
         *
         * MEASURED (inbox/rc8w/m.js, full stack, `hot_zero_power`, seeds 42 and 7, identical to the
         * step): 10b's hold to +0.5 releases at bank 219 (critical is 207); INTER RANGE reaches 1.0e-8 A
         * 100 s after the release. 12 steps in at MED lands bank 207, rate -0.31 on the release, +0.003
         * at the first two-minute read, -0.004 at the second: level, INTER RANGE 9.6e-9 to 1.03e-8 A,
         * 4.3 plant-minutes. The rate alone is NOT a usable insert cue: holding INSERT until the tile
         * first reads negative lets go 7 steps in (bank 212, rho +36 pcm), and one-step taps on
         * two-minute reads then end at 208 (rho +6, true rate ~0.04) after 12.9 plant-minutes with
         * INTER RANGE drifted to 6.6e-8 A. So the ask names the count (about 12, the steps 10b's +0.5
         * puts past critical) and the reads trim it.
         *
         * #809 item 10 (2026-09-27, OWNER playtest of 1.8.0-rc9: "is this pull out until starup rate is
         * .5 then go in 12 steps how real plants operate? ... we end up at about 0 pcm. whats the point?
         * step 11c, why wright down boron level when we just set it ... why not just move rods to hit 0
         * dpm?"). THE SEQUENCE STAYS — it is the sourced one: WTSM 19 p.19-8 (ML11223A342), "the
         * control rods are positioned to increase nuclear power to 10-8 amps ... Power is stabilized at
         * 10-8 amps to record actual critical conditions"; Turkey Point 3-GOP-301 step 5.21 (ML20344A126
         * p.12), "establish a steady state SUR of 1.0 dpm or less while raising power to and stabilizing
         * at 10-8 amps on IRNI". Ending at ~0 pcm IS the point: level = exactly critical. What changed
         * is the TEXT, which now leads with the goal (STARTUP RATE held at 0, rods still) and gives the
         * 12 as what it is (the steps 10b left past critical), not as the instruction.
         * MEASURED (run_walkthrough_routes typical, seed 42, WR_TRACE): step 10 entry bank 205, rho
         * −15 pcm, INTER RANGE 7.1e-10 A; 10b lets go at 218, rho +85 pcm, 0.39 DPM; INTER RANGE
         * reaches 9.2e-9 A; 12 in lands 206, rho −7.5 pcm, −0.02 DPM, done at 6.8e-9 A. Base route
         * (typical_pass3): 218 / +84 pcm -> 206 / −7.9 pcm. So the pull buys a decade of power
         * (7e-10 -> 1e-8 A), and the insert gives back the reactivity, not the power.
         * WHY NOT "JUST HIT 0 DPM" FROM BELOW: MEASURED, rods held at 205 (rho −15 pcm, subcritical)
         * for 30 plant-min: STARTUP RATE 0.034 -> 0.00 (±0.007) by 20 min, INTER RANGE levels at
         * 1.2e-9 A. Near source level a subcritical core also reads 0; only a steady POSITIVE rate with
         * the rods still proves critical (WTSM 19 p.19-8; Robinson GP-003 step 8, ML120480088). At
         * 1.0e-8 A, eight times that source-held level, 0 DPM does mean critical — which is why 11b is
         * graded on it. The rate alone is still a poor INSERT cue while the rods move (see above).
         * THE BORON ROW IS GONE: BORON CHEM has held 719 ppm since step 2 (measured 718.8 ppm at 11's
         * end on both routes), so writing it down has no board consequence (DESIGN_CRITERIA Q3).
         * DECLARED DEPARTURE: real crews also take a boron sample as critical data (WTSM 19 p.19-8,
         * McGuire §4.2.14 ML20077E732, North Anna §5.49 ML042330022); `why` says so. Owner's 2026-09-26
         * "B" named "records the critical rod position and boron" — flagged back to him in #809.
         * 11c is a READING CHECK: "record" has no board action, so it grades the rods still (the same
         * 120 s as 11b) and asks for the comparison with the 1/M prediction. */
        { text: 'Hold power near 1.0e-8 A. Find the critical rod position.',
          do: [{ t: 'Wait for INTER RANGE to read 1.0e-8 A. If it settles lower, tap WITHDRAW.', rows: [0] },
               { t: 'Press MED, then hold INSERT about 16 steps.', t_1m: 'Press MED, then hold INSERT to step {pred}, the 1/M prediction.', rows: [1], until: { p: 'control_bank_steps', op: '<=', pred_1m: true, down: 16, latch: true } },
               { t: 'Compare CONTROL ROD POSITION with the 1/M prediction.', rows: [2] },
               { t: 'If STARTUP RATE reads above +0.02, tap INSERT once.', n: -1, wait_s: 120, rows: [1], when: { p: 'startup_rate_dpm', op: '>', v: 0.025 }, still_s: 120, line: 'STARTUP RATE is above +0.02. Tap INSERT once, then wait 2 plant-minutes.' },
               { t: 'If STARTUP RATE reads below −0.02, tap WITHDRAW once.', n: 1, wait_s: 120, rows: [1], when: { p: 'startup_rate_dpm', op: '<', v: -0.025 }, still_s: 120, line: 'STARTUP RATE is below −0.02. Tap WITHDRAW once, then wait 2 plant-minutes.' }],
          rules: 'When the rods have been still 2 plant-minutes, read STARTUP RATE',
        why: 'At 1.0e-8 A power is too low to warm the water, so only the rods change the reaction. STARTUP RATE at 0 with the rods still means the reactor is exactly critical. A reactor just short of critical also settles at 0 here, which is why step 10 went past critical first.',
          aim: 'Insert the rods back to the critical position, and power stays level.',
          control: 'Control Bank', target: 'INTER RANGE near 1.0e-8 A, STARTUP RATE −0.02 to +0.02 with the rods still',
          wait_hint: false,
          /* the replay levels when INTER RANGE gets there, not at step entry (an insert at entry levels
           * near 3e-9 A and 11a never meets). Its bank 219 -> 207. Since 2026-11-06-develop-a the card asks for
           * the 1/M prediction instead (209 on this leg, 2 above where 11b ticks); the replay keeps the count. */
          replay_then: { when: { p: 'ir_amps', op: '>=', v: 9.950000000000001e-9 }, cmd: { action: 'rod_nudge', group_id: 'control', steps: -14, speed: 'normal' } },
          hold: 600,
          overtaken: { p: 'power_pct', op: '>=', v: 0.45,
            text: 'This step is skipped. REACTOR POWER is already at 0.5 % or more, far past the 1.0e-8 A level this step holds. Step 12 says what to do with the rods.',
            industry: 'REACTOR POWER 0.5 % — 1E-8 A HOLD OVERTAKEN. Proceed to POAH.' },
          accs_ordered: true,
          accs: [{ p: 'ir_amps', op: '>=', v: 9.950000000000001e-9,   /* the "1.0e-8" render floor (fmtExp; 9.95e-9 itself draws 9.9e-9) */
                   tick: 'INTER RANGE 1.0e-8 A or more',
                   note: 'This takes about 2 plant-minutes after step 10. If INTER RANGE settles lower, tap WITHDRAW until it rises past 1.0e-8 A.',
                   wait_speed: 1,
                   hl_watch: ['Intermediate Range'],
                   label: 'INTER RANGE reads 1.0e-8 A or more' },
                 { p: 'startup_rate_dpm', op: '~', v: 0, tol: 0.025, release_tol: 0.045, still_s: 120,   /* -0.025 to +0.025: every value toFixed(2) draws as -0.02 to +0.02 (as 1d) */
                   /* `release_tol` (#969): with the rods still, the reading scatters 0.004 DPM (one sigma) about a level the row accepts anywhere up to
                    * 0.025, so a level near the edge flickered: MEASURED seed 7, held 40 plant-min after the tick, mean +0.0205, samples to +0.033, un-ticked
                    * with no rod motion; a first-time player saw 28 s of it. 0.045 = the edge plus 4.8 sigma, and every value the tile draws as -0.04 to
                    * +0.04. One WITHDRAW step is worth +0.018 DPM, and any rod move un-ticks the row through `still_s`. */
                   /* TO THE 1/M CRITICAL POINT, NOT "ABOUT 12 STEPS" *(OWNER, 2026-11-05, in-sim reports: "step 11b should
                    * suggest to lower steps to the critical point indicated on the 1/m startup plot instead of suggesting
                    * about 12 steps. this is much more accurate." and "step 11b should say "Insert the CONTROL RODS until
                    * STARTUP RATE holds between -0.02 and +0.02; this will be near the critical point indicated on the 1/m
                    * Startup Plot.")*. The first sentence is his; "1/M Startup Plot" is the window's own title
                    * (ui/panels/one_over_m.js). With a prediction printed the card draws `ask_1m` (`show_1m`: display
                    * only, the grade is unchanged). MEASURED 2026-11-06-develop-a (run_walkthrough_routes, every pwr_startup
                    * route that reaches 11b with a prediction, on the old 12-step count, seed 42 unless named): prediction minus
                    * the bank 11b ticks on = +2 typical / base / 12 of 18 mistake routes (209 vs 207), +3 typical_seed7 (211 vs
                    * 208) / flicker_release_5 / rewind_mid_10, +5 plot_early (212 vs 207), -1 both overshoot_8_recover routes
                    * (207 vs 208): "near" holds on every route, and the
                    * plot reads high, so the trims are still needed. No prediction (Clear, clear_1m_10): the count stays as
                    * the fallback, since the plot has no point to indicate. */
                   tick: 'STARTUP RATE −0.02 to +0.02, rods still two plant-minutes',
                   
                   show_1m: true,
                   /* #768 (2026-11-18): was "reads a little high: critical is usually two or three steps below its prediction" -- false on the
                    * 1/T Doppler plant. MEASURED, routes harness (step 8 prediction vs the real crossing, true reactivity interpolated): see
                    * run_walkthrough_routes plot_band notes, real crossing / prediction: seed 42 typical 206.33 / 207, overshoot recovery 206.33 / 205;
                    * seed 7 typical 207 / 210, overshoot recovery ~207 / 207-208. Three steps, either side, matches 9a's "good to about three steps". */
                   note: 'Read STARTUP RATE two plant-minutes after the rods stop. The 1/M Startup Plot is accurate to about three steps, too high or too low. Expect INTER RANGE to settle near 1.0e-8 to 2.0e-8 A, or higher if you start inserting late or stop early. A tap still moves the rods one step at 10×.',
                   /* 2026-11-06-develop-a, MEASURED (run_walkthrough_routes, the card's insert to the printed prediction, then the
                    * two-minute reads and taps): ends 2 below the number on typical / base / 13 mistake routes (209 -> 207,
                    * 2 INSERT taps), 3 below on typical_seed7 (211 -> 208, 3 taps) / flicker_release_5, 5 on plot_early, 0 on
                    * both overshoot_8_recover routes (207); level_past_11 goes 3 past and ends there (206, no tap).
                    * INTER RANGE at the tick, on time: typical 1.4e-8, base 1.2e-8, seed 7 1.9e-8,
                    * flicker_release_5 1.8e-8; mistakes: level_short_11 2.8e-8, rewind_mid_10 3.8e-8, clear_1m_10 5.0e-8,
                    * plot_early 5.4e-8. Step 11 takes 6.9 plant-min typical (2.7 on the old 12-step count), 9.0 seed 7, 13.4
                    * plot_early. On time, the typical routes level 7.7e-9 (overshoot_8_recover) to 1.9e-8; late or short, 2.8e-8
                    * to 5.4e-8: hence "near 1.0e-8 to 2.0e-8 A, higher if ... late or stops short" (critic round 1, L-1/L-3).
                    * WAS (#825 layman S-8, the 12-step count): typical 8.7e-9; 60 s late 12 back 1.4e-8, 10 back 2.0e-8. */
                   /* 1 -> 5 (OWNER, 2026-11-03, #825: "mode 3-1 step 11b should be 5x warp."). MED is 0.8 steps a
                    * plant-second, so the 12-step insert is 15 plant-s: 3 s of wall at 5x, 15 s at 1x (the insert to the 1/M
                    * number is 9 to 10 steps on the typical routes since 2026-11-06-develop-a). */
                   wait_speed: 5,
                   speed_text: '5×. Press 10× while you wait.',
                   hl: ['Insert', 'Rod Speed — Normal'], hl_watch: ['Startup Rate', 'Control Rod Position'],
                   label: 'STARTUP RATE −0.02 to +0.02, rods still two plant-minutes' },
                 { p: 'control_bank_steps', op: 'stopped', v: 120,
                   tick: 'CONTROL ROD POSITION steady at the critical position',
                   hl_watch: ['Control Rod Position'],
                   label: 'Critical rod position recorded' }],
          press_expected: true,   /* 11b's INSERT is graded on the rate it leaves, not on the press */
          hl: ['Insert', 'Rod Speed — Normal'],
          hl_watch: ['Intermediate Range', 'Startup Rate', 'Control Rod Position'] },
        /* STEP 12 — FROM THE LEVEL-OFF TO THE POINT OF ADDING HEAT (2026-09-27-develop-a). Old step 12's
         * two rows (power 1 %, then the rate +0.10 or less, #807 item 11) stay as 12b and 12c; 12a is new
         * because the plant now arrives CRITICAL AND LEVEL, not climbing.
         *
         * ⚠ A DECLARED DEPARTURE (DESIGN_COMPANION §8 sense), carried from old step 12: NRC HRTD
         * Westinghouse Technology manual ch. 19, ML11223A342 p. 19-8: "the control rods are positioned to
         * increase power to the point of adding heat, approximately one percent power as indicated on the
         * power range instruments, and then to stabilize power at about two percent" — the 2 % hold is for
         * starting a main feed pump, which this walkthrough does not do, so the climb to 5 % starts from
         * the point of adding heat.
         *
         * 12a's +0.15: North Anna 1-OP-1.5 (ML042330022) NOTE before §5.57, "Startup rate should be low
         * during approach to POAH ... ideally 0.1 to 0.2 dpm" (one plant, inbox/sources/startup/EVIDENCE.md
         * row 15). MEASURED (inbox/rc8w/m.js, seeds 42 and 7): +6 steps from the level-off (bank 207 ->
         * 213) settles 0.155-0.173 DPM; REACTOR POWER 1 % and the rate under 0.10 at 25.1-25.3
         * plant-minutes; power then levels by itself at 2.85 % (bank 213, rods still), below step 14's 5 %.
         * 12b's "20 to 26" (2026-09-27-develop-h): 12a tick to 12b tick, 20.3 min typical route and base
         * route (seed 42, bank 213, 7 taps), 26 min on the layman's 6-tap route (bank 212).
         * 12c is `<` 0.105: the tile's "+0.10" render floor. */
        { text: 'Raise power to about 1 %, where the water starts to warm.',
          do: [/* FEED FIRST, THEN THE RODS, as in step 13. MEASURED 2026-12-24, 15 SLOW steps too many in step 10, 20 s a line: with the INSERT order alone the steam generator ran down to 17 % and the reactor tripped */
               { t: 'REACTOR POWER is above 5 %. Type 100 in the SG FEED box (beside RESTORE) and press Enter.', fix: true, rows: [0, 1, 2, 3], until: { p: 'feed_asked_pct', op: '~', v: 10, tol: 0.5, latch: true }, when: { p: 'power_pct', op: '>', v: 5.05 } },
               { t: 'Press SLOW, then tap WITHDRAW once a plant-minute until STARTUP RATE holds +0.15.', n: 1, wait_s: 60, rows: [0] },
               { t: 'Read STARTUP RATE just before each tap.', rows: [0] },
               { t: 'Close the 1/M PLOT window with its ✕.', rows: [0] },
               { t: 'Leave the rods alone until REACTOR POWER reads 1.0 % or more.', rows: [1] },
               /* a player who arrives with the rate far too high. MEASURED 2026-12-24: from +1.0 in step 10 with nothing done, steps 10 to 12 passed by themselves and power went to 12 % */
               { t: 'STARTUP RATE is above +0.4. Tap INSERT 8 times, then wait half a plant-minute.', fix: true, n: -8, wait_s: 30, rows: [0, 1], when: { p: 'startup_rate_dpm', op: '>', v: 0.405 } },
               { t: 'REACTOR POWER is above 5 %. Tap INSERT 5 times, then wait a plant-minute.', fix: true, n: -5, wait_s: 60, rows: [0, 1, 2, 3], when: { p: 'power_pct', op: '>', v: 5.05 } },
               { t: 'Wait for STARTUP RATE to fall to +0.10 or less. Go on within 5 plant-minutes.', rows: [2] }],
        why: 'Warmer water slows this reactor. Once power is high enough to warm the water, STARTUP RATE falls even with the rods still. Operators call this the point of adding heat. INTER RANGE shows power rising long before REACTOR POWER does, because it can read power ten thousand times lower.',
          aim: 'From about 1 % the reactor warms the water, and warmer water slows the rise in power.',
          control: 'Control Bank', target: 'REACTOR POWER 1 to 5 %; STARTUP RATE +0.10 or less',
          wait_hint: false, wait_speed: 10, wait_est_s: false,
          /* PACED FROM ENTRY (OWNER, 2026-11-03, #825: "step 12a didnt automatically set warp to 10x."). Under the
           * step-level "speed the wait, not the action" rule 12a sat at 1x until a rod press landed ON THIS STEP;
           * MEASURED in the browser (dev shell, step 12 entered through 11's Continue): 1x on entry, 10x 2.5 s after
           * a tap. A tap made before Continue, or a player reading 12a's "read STARTUP RATE about 70 plant-seconds
           * after each tap" and waiting first, left the whole substep at real time. Nothing here needs real time:
           * step 11 hands over a plant held exactly critical (STARTUP RATE -0.02 to +0.02, rods still two
           * plant-minutes) and a tap is one step at any rung, so the wait owns the clock from entry. */
          wait_first: true,
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 7, speed: 'slow' }, hold: 1800,
          accs_ordered: true,
          accs: [{ p: 'startup_rate_dpm', op: '>=', v: 0.145, still_s: 60,
                   /* THE CARD FOLLOWS THE PLANT (#824, a routine call stated to the owner 2026-11-02). A player who stops 12a
                    * short (+0.12 on bank 211) never ticks it: REACTOR POWER reaches 1.0 % at 37 plant-min with STARTUP
                    * RATE under +0.10 since 32, so the board reads 12b and 12c met with Continue dark, and the reactor trips
                    * on SG LO-LO at 62 (seed 7: 67) because step 13's feed transfer never comes. So 12a stands down once
                    * REACTOR POWER draws 1.0 % — 12b's own render floor (`digits: 1`, 0.95 draws "0.9"). The typical route
                    * ticks 12a on its own read 20 plant-min before that (`run_walkthrough_routes` own_row 12/1). */
                   overtaken: { p: 'power_pct', op: '>=', v: 0.9500000000000001,
                     label: 'REACTOR POWER is already at 1.0 % or more, so power is already rising' },
                   tick: 'STARTUP RATE +0.15 or more, rods still a plant-minute',   /* "holds above +0.15": OWNER, 2026-11-05 in-sim report ("step 12a should say "...and stop when it holds above +0.15.""). The grade stays `>=` 0.145 with the rods still 60 s, the floor of the tile's drawn "+0.15" (#749), so a tile reading exactly +0.15 ticks the row */
                   note: 'Expect about 7 taps, over 8 to 10 plant-minutes. Do not tap while you wait. Each tap starts the plant-minute again.',
                   wait_speed: 10,
                   hl: ['Rod Speed — Slow', 'Withdraw'], hl_watch: ['Startup Rate', 'Control Rod Position'],
                   label: 'STARTUP RATE +0.15 or more, rods still a plant-minute' },
                 { p: 'power_pct', op: '>=', v: 0.9500000000000001,   /* the "1.0" render floor: 0.95 itself draws "0.9" (binary; run_checklist_pwr2 2ab.4) */
                   tick: 'REACTOR POWER 1.0 % or more',
                   note: 'Expect this to take 20 to 26 plant-minutes. REACTOR POWER reads 0.0 % for most of that time.',
                   /* 60x *(OWNER, #809 item 11, 2026-09-27: "walkthrough mode 3-1 step 12b should be at 60x
                    * warp.")*. MEASURED (tools/glance_rung.js pwr_startup 12, seed 42, the whole step): worst
                    * REACTOR POWER change inside one 2.5 s glance — 10x 0.106 % true / 0.172 % indicated, 60x
                    * 0.614 % true / 0.656 % indicated. The rods are still for all of 12b, and PLAY rungs run the
                    * same 0.02 s physics, so the plant does the same thing at 60x: it levels by itself near
                    * 2.85 % on bank 213 (12's own measurement); nothing trips. What 60x costs is the eye:
                    * 12b -> 12c can pass inside a few glances. */
                   wait_speed: 60,
                   hl_watch: ['Intermediate Range', 'Reactor Power'],
                   label: 'REACTOR POWER reads 1.0 % or more' },
                 { p: 'startup_rate_dpm', op: '<', v: 0.105,
                   tick: 'STARTUP RATE +0.10 or less',
                   hl_watch: ['Startup Rate'],
                   // held on this step alone, seeds 42/7/123: SG level warning at 6.5 to 7.6 plant-minutes, low-low trip at 15.5 to 17.5
                   note: 'Press Continue within 5 plant-minutes. Power is still rising, and auxiliary feed cannot hold STEAM GENERATOR LEVEL for long.',
                   label: 'STARTUP RATE reads +0.10 or less' },
                 { p: 'power_pct', op: '<', v: 5.05, keep: true, wait_speed: 10,   /* Continue came at 7.5 % after an overshoot, and step 13 tripped the reactor (review, 2026-12-24) */
                   hl: ['SG Feed Rate', 'Insert'], hl_watch: ['Reactor Power', 'SG Level'],
                   tick: 'REACTOR POWER 5 % or less', label: 'REACTOR POWER 5 % or less' }],
          hl: ['Rod Speed — Slow', 'Withdraw'],
          hl_watch: ['Startup Rate', 'Intermediate Range', 'Reactor Power', 'Control Rod Position', 'SG Feed Rate', 'Insert', 'SG Level'] },
        /* ⚠ STILL THIRTEEN, AND #750 TRIED EIGHT FIRST — THE STEP AFTER NEXT IS WHAT DECIDES IT.
         * The 13 was measured from bank 214, where the -14 INSERT used to leave the plant; the leg
         * now arrives at bank 215 already making 4.0 %, and +8 SLOW from there lands bank 223 at
         * 8.06 % — this step's own authored target, in half the rod motion. It was authored that
         * way, and `run_checklist_pwr2` reddened THREE #731 checks a leg-and-a-half later:
         *
         *   +8  -> bank 223: TRIP BLOCKS step entered at 8.375 % power, block REFUSED, leg stalls
         *   +10 -> bank 225: entered at 9.096 %, completes
         *   +12 -> bank 227: entered at 10.060 %, completes   (the pre-#750 leg: 10.066 %)
         *   +13 -> bank 228: entered at 10.522 %, completes   <- authored
         *
         * ⚠ THE PERMISSIVE IS 8 %, NOT 10 %, AND NOTHING EVER REFUSES THE PRESS (#753, corrected
         * 2026-09-14 — this comment shipped 2026-09-13 with both halves wrong). It named
         * `PWR_TRIP_BLOCK_PERMISSIVE` in layers/control/pwr_control.js, `power_range` high at 10.0:
         * that constant is the RETIRED engine's kernel-trip datum and this plant never reads it —
         * `getProtectionConfig` hands the kernel an EMPTY trips list, so `set_trip_block` forwards
         * to the engine's own door. THE ENGINE'S P-10 IS 8 % (`P10.frac`, Ginna TS Bases B 3.3.1,
         * ML20339A221) and that door accepts the press at ANY power — measured, accepted at
         * 3.578 %, lamp lit — and then REVOKES the request on the next protection step while the
         * channel reads under 8 %. So "the plant refuses the press" was never the mechanism.
         *
         * WHAT DOES REFUSE IT IS THE BUTTON, and only below the permissive: the TRIP BLOCKS row
         * renders `disabled: can_block === false` (pwr_board_wiring), and `can_block` is
         * `!blocked && p10_met`. So below 8 % INDICATED the press cannot be made at all; from 8 %
         * up it can, and the plant then takes it away again. Two refusals at two layers, and the
         * step text has to name the one the player meets.
         *
         * WHY 8 % IS STILL NOT ENOUGH, MEASURED (#753, `low_power` plus a load sweep; the number is
         * the survival time of ONE press): the permissive reads the INSTRUMENTED power-range
         * channel (HR1), and that channel carries sigma = 0.3 % of noise with a 0.05 s correlation
         * time, sampled every 0.02 s protection step, with no 2-of-4 coincidence behind it:
         *
         *   true power   the block survives
         *      8.19 %         1 s
         *      8.72 %         4 s
         *      9.10 %       105 s
         *      9.36 %       > 900 s   (and every load above)
         *
         * The effective threshold is therefore a NOISE STATISTIC and not a setpoint — it is
         * wherever the chance of one sub-8 % sample crosses the observer's patience, which is what
         * the separately-filed "the block holds from 9.172 %" measured. Either way the leg's own
         * arrival at 10.5 % is clear of it, and 13 keeps that margin.
         *
         * SO THIS STEP IS SIZED BY THE PERMISSIVE, NOT BY ITS OWN TARGET. 12 reproduces the
         * pre-#750 arrival almost exactly and re-creates the same envelope wall; 13 puts half a
         * point of margin over P-10 and lands the bank at 228, which is where the pre-#750 leg's
         * own climb step already put it. Do not shorten this without re-running the #731 trio. */
        /* THE FEED TRANSFER AT THE POINT OF ADDING HEAT (#808 item A, 2026-09-27 — OWNER: "Yes" to
         * "a new startup-walkthrough step at about 2 % starts main feed and secures auxiliary feed";
         * the MAN-then-AUTO order and the ~1 % placement are the coordinator's call the same day).
         *   [sourced] WTSM 19 p.19-8: the motor-driven AFW pump "can supply only about two percent of
         *   rated feed flow"; p.19-9: "The power level is maintained at two percent while a main
         *   feedwater pump is started and aligned". Ginna UFSAR §10.5.3.1.2 (GIN-10 p.35): "After
         *   reactor power is at about 2% to 4% and a main feedwater pump has been started, the
         *   system is shut down".
         * WHY HERE, AT ~1 %, NOT 2 %: MEASURED (inbox/measure808, full stack), the motor-driven pump
         * alone holds SG level at 0.9 % (throttle 27-30 %, level 33.5-33.8 %); a climb past ~3.8 %
         * on it ran level to 20 % and tripped the reactor on SG lo-lo at ~4.9 %, twice. This step
         * sits between the point of adding heat (~1 %) and the climb to 5 %, so no step asks for
         * power the aux pump cannot carry before main feed is in.
         * WHY MAN FIRST: SG FEED AUTO pressed straight onto the aux-feed level (33.7 %) drove feed to
         * 53 % of rated against a 31-point error — Tavg 547.7 -> 538.0 degF in one plant-minute,
         * power 0.9 -> 3.9 % with the rods still, level over-shooting to 72 %. MAN at 50 gpm (5 %)
         * filled 33 -> 60 % in 7.2 plant-minutes with Tavg never below 547.5 degF and power <= 0.9 %;
         * AUTO at 60 % then held 60.3-66.4 % with no transient (30 gpm: 15.1 min, same shape).
         * The 60 % floor is the tile's own render band floor (digits 0: "60" draws from 59.5).
         * ABOVE 2 %: a player who overshot arrives here past aux feed's reach (route overshoot_235: 7 %,
         * SG lo-lo trip at this step after 27 plant-min on 50 gpm). MEASURED at 6.5 %: level already 22.9 %,
         * 100 gpm filled to 60 % in 16.4 plant-min, Tavg never below 551.2 degF, AUTO then held 59.8-66.4 %.
         * THE CUTOFF IS 1.5 %, NOT 2 % (2026-09-27-develop-h, full stack, seed 42, typical route to 13's
         * entry, then extra single SLOW taps a plant-minute apart until the tile reads the arrival power,
         * then the gpm typed; time from the typing to the 60 % row):
         *   arrive  bank   50 gpm                               100 gpm
         *   1.0 %   213    9.4 min, power -> 2.70 %             3.1 min, 1.86 %
         *   1.5 %   215    25.5 min, 4.07 %                     3.5 min, 2.99 %
         *   2 %     216    stalls at 44-48 %, 54+ min           4.0 min, 3.78 %
         *   3 %     217    stalls at 36.6 %                     5.0 min, 4.69 %
         *   4 %     219    stalls at 33 %                       6.9 min, 5.99 %
         *   5 %     220    falls, SG lo-lo trip ~40 min         9.3 min, 6.62 %
         * Tavg never below 547.4 degF in any of them. The drift at 1.0 % (the layman's 1.0 -> 2.3 %) is
         * the plant settling on bank 213 (12's own note: levels at 2.85 %) and 50 gpm carries it; re-typing
         * 100 when power passes 2 % only shortens 9.4 to 5.8 min. The "level stops rising 3 plant-min ->
         * 100" way out, from 50 typed at 2/3/4/5 %: 60 % reached 3.2/4.8/7.2/10.0 min after the re-type,
         * no trip. The branch is in the ASK because it is a choice made at the moment of typing.
         * #809 item 12 (2026-09-27, OWNER: "step 13 highlights both the SG FEED AUTO and AUX FEED STOP
         * buttons but gives me a warning when i try to hit AUX FEED STOP ... 13a is too long ... I also
         * never had to type anything into the SG FEED manual box"). THE WARNING is the ordered-row
         * out-of-turn note (#759), "Not yet — 13a comes first: <13a's ask>": the step-level `hl` pulsed
         * all three controls from entry, so a press of AUTO or STOP before level reached 60 % was
         * accepted by the plant and refused by the card. AUTO pressed first is also why no typing was
         * needed: MEASURED (route feed_auto_early, seed 42) 13a-c all tick 0.92 plant-min in, level
         * 35.2 -> 61.3 %, Tavg 547.9 -> 539.6 degF, STARTUP RATE 0.63 DPM, rho +115 pcm with the rods
         * still — the transient the Background warns of. THE ORDER MATTERS AT ONE POINT ONLY: STOP with
         * no main feed (typical route, STOP pressed at entry, nothing typed) ran level 35.2 -> 17.9 % in
         * 8 plant-min and tripped the reactor on SG lo-lo; STOP at entry THEN 50 gpm completed exactly
         * like the card's order (level 59.9 % at 10.0 min, power 2.74 %), because above the 33 % hold
         * aux feed adds nothing. Card's order, typical / base route: 9.6 / 9.8 plant-min, power ends
         * 2.71 / 2.74 %, Tavg never under 547.8 degF. So the order stays, each control now lights only
         * in its own substep (`accs[].hl`), and "leave the rods alone" is gone (no rod action here). */
        { text: 'Start main feed, then put auxiliary feed on standby.',
          do: [{ t: 'Type 50 in the SG FEED box (beside RESTORE) and press Enter.', rows: [0], until: { p: 'feed_asked_pct', op: '>=', v: 5, latch: true } },
               { t: 'When REACTOR POWER reads 1.5 % or more, type 100 in SG FEED and press Enter.', rows: [0] },
               { t: 'Wait for STEAM GENERATOR LEVEL to read 60 %.', rows: [0] },
               { t: 'If the level stops rising for 3 plant-minutes, type 100 in SG FEED and press Enter.', rows: [0] },
               { t: 'Press AUTO on the SG FEED card.', rows: [1] },
               { t: 'Press STOP on the AUX FEED WATER card.', rows: [2] },
               { t: 'Press AUTO on the AUX FEED WATER card, for standby.', rows: [3] }],
          more_if: [{ p: 'power_pct', op: '>=', v: 5.05, say: 'If REACTOR POWER reads above 5 %, type 100. Then tap INSERT 5 times in one go, wait a plant-minute, and repeat until it reads under 5 %.' }],
        why: 'Real crews stop raising power here, start a main feed pump by hand, and stop auxiliary feed once the main pump holds the level. AUTO on main feed aims for 65 %. If you switch it on far below that, it pumps in cold water fast. The reactor water cools about 10 °F, and power jumps from 1 % to about 4 %. If you fill to 60 % by hand first, AUTO has only 5 points left to add.',
          aim: 'Auxiliary feed can supply the steam generator only up to about 1 % power.',
          control: 'Feed Pumps', target: 'SG FEED AUTO lit, STEAM GENERATOR LEVEL near 65 %; AUX FEED WATER AUTO lit and reads STANDBY',
          cmd: { action: 'set_feed_pump_speed', pct: 5 }, hold: 1200,
          wait_hint: false, wait_speed: 10, wait_est_s: false,
          accs_ordered: true,
          accs: [{ p: 'sg_level_pct', op: '>=', v: 59.5,
                   tick: 'STEAM GENERATOR LEVEL 60 % or more',
                   note: 'If REACTOR POWER reads above 5 %, type 100. Then tap INSERT 5 times in one go, wait a plant-minute, and repeat until it reads under 5 %. This takes about 30 taps. If STEAM GENERATOR LEVEL stops rising for 3 plant-minutes, type 100.',
                   /* #768 (coordinator ruling 2026-11-18): THE OVERPULLED ARRIVAL. A player who let go of 10's pull at ~1.5 DPM arrives
                    * here at 8.5-10 % and climbing; aux feed + 100 gpm cannot carry 11 % (1/T Doppler plant: level held 33 %, a SILENT
                    * strand 60 plant-min; linear term: 13.4 %, SG lo-lo trip at 36.7). INSERT FIRST, THEN FEED was measured and REFUTED:
                    * with nothing typed the level fell ~7 points a plant-minute and SG LO-LO tripped at 1.75 plant-min (overpull_10, 3-tap
                    * pulls). Feed first, then 5-tap pulls, MEASURED routes harness seed 42 (arrival power -> taps -> under 5 % at): overpull_10
                    * 8.66 % -> 20 -> 3.27 plant-min, step 7.2; overpull_notrim 8.96 -> 20 -> 3.52, 7.4; overshoot_235 10.07 -> 25 -> 4.24, 8.0;
                    * linear term overpull_10 10.17 -> 25 -> 4.14, 7.7. All complete; Tavg never below 548.3 degF. Typical (2.0 %) never
                    * reads above 5 %: unchanged, 8.6 plant-min. run_walkthrough_routes reads this sentence off the card. */
                   wait_speed: 10,
                   hl: ['SG Feed Rate'], hl_watch: ['SG Level', 'Feed Flow', 'Reactor Power'],   // FEED FLOW, not the card (#809 quality pass)
                   label: 'STEAM GENERATOR LEVEL 60 % or more, main feed in MAN' },
                 { cmd: { action: 'set_feed_coupled', active: true }, p: 'feed_coupled', op: '>', v: 0,
                   tick: 'SG FEED AUTO lit',
                   note: 'The card then reads HOLDING.',
                   wait_speed: 1,
                   hl: ['SG Feed AUTO'], hl_watch: ['SG Level'],
                   label: 'SG FEED AUTO lit' },
                 /* STOP, THEN AUTO (2026-12-23): each press changes what the card shows. Pressing the lit AUTO also stops the pump, but
                  * asked for a press of a button already lit. AUTO has to be the last one: STOP turns the automatic start off, and at
                  * power it has to stay on. [sourced] Ginna UFSAR 10.5.3.1.2: "the system is shut down and set up for automatic start
                  * operations." A player who presses only AUTO meets both rows. */
                 { cmd: { action: 'set_afw', active: false }, p: 'afw_pump_running', op: '<', v: 0.5,
                   tick: 'AUX FEED WATER pump stopped',
                   wait_speed: 1,
                   hl: ['AFW — Stop'], hl_watch: ['AFW', 'SG Level'],
                   label: 'The auxiliary feed pump is off' },
                 { cmd: { action: 'set_afw', auto: true }, p: 'afw_auto_on', op: '>', v: 0,
                   tick: 'AUX FEED WATER AUTO lit',
                   note: 'On STANDBY the pump stays off. It starts by itself if main feed is lost.',
                   wait_speed: 1,
                   hl: ['AFW — Auto'], hl_watch: ['AFW', 'SG Level'],
                   label: 'AUX FEED WATER AUTO lit' }],
          press_expected: true,
          hl: ['SG Feed Rate', 'SG Feed AUTO', 'AFW — Stop', 'AFW — Auto'],
          hl_watch: ['SG Level', 'Feed Pumps', 'Feed Flow', 'AFW', 'Reactor Power'] },
        { text: 'Raise power past 5 %, into Mode 1, At Power.',
          do: [{ t: 'Press SLOW, then tap WITHDRAW twice (2 steps).', n: 2, rows: [0] },
               { t: 'Wait one plant-minute while STARTUP RATE rises and falls back.', wait_s: 60, rows: [0] },
               { t: 'Repeat until REACTOR POWER reads above 5 %.', rows: [0] }],
        why: 'Warmer water now limits power. Each rod step raises power about half a percent, and then it settles at the new level.',
          aim: 'Mode 1 begins at 5 %, and the steps after this one need more power than that.',
          control: 'Control Bank', target: 'REACTOR POWER above 5 %',
          /* 5×, AND IT IS THE ROD PULL THAT DECIDES IT *(OWNER, 2026-09-20, #796 item 5:
           * "walkthrough mode 3-1 step 13 should also suggest a warp seting. probably 5x.")*. The
           * 30 s rule would return 60× for a 400 s dwell, which is why this step could not simply
           * have its `wait_hint: false` removed the way step 12 did — it needs the cap.
           *
           * MEASURED 2026-09-20 (#796, seed 42, full stack, 0.1 s samples). TWO numbers decide it,
           * and the second is the one that matters, because this is an ACTION step: the player is
           * holding WITHDRAW and has to let go.
           *
           *   worst REACTOR POWER change in one 2.5 s glance, over the window auto actually
           *   accelerates (see below) — 1× 0.083 %, 5× 0.379 %, 10× 0.677 % (true values)
           *
           *   the pull itself — 13 steps at SLOW is 97.3 plant-seconds, so ONE ROD STEP costs the
           *   player 7.49 s of wall clock at 1×, 1.50 s at 5×, 0.75 s at 10×, 0.12 s at 60×
           *
           * 1.50 s is a reaction window; 0.75 s is not, and 0.12 s is a step landing before the
           * eye has moved. That is the same failure #653 S-9 filed one region up ("at 60x the
           * reactor went 0 -> 12 % between two glances"), and it is why the owner's own 5× is
           * adopted rather than the rule's 60× — measured, not deferred to.
           *
           * THE ACCELERATED WINDOW IS 42 PLANT-SECONDS, NOT 400. `power_pct > 5` is met at
           * t = 4667.3 s against a step opening at 4625.6 — 0.7 plant-minutes in — and
           * `cklStepSpeed` drops the clock to 1× the instant an acceptance is met (#796). So the
           * rung governs the pull and nothing else; the run to 10.5 % that fills the rest of the
           * authored dwell is already at real time.
           *
           * `wait_est_s: false` FOR THAT SAME REASON: `hold` is 400 s and the acceptance lands in
           * 42, so printing "about 7 plant-minutes" would overstate the wait by a factor of ten.
           * The rung is right with no honest number beside it, which is exactly what the field is
           * for (#628). */
          wait_speed: 5, wait_est_s: false, wait_hint: false,
          /* THE REPLAY KEEPS ITS ONE 13-STEP PULL (#807 item 11, 2026-09-26): the card now asks for
           * 2-step pulls with a rate wait between them, which the replay's single `cmd` cannot say.
           * The pull is the SAME rods in one go, and the #731 trio above is sized on its arrival, so
           * it stays; the card's own route is `run_walkthrough_routes`' `pulses` policy (bank 213 ->
           * 223 in 5 pulls, 4.7-4.8 plant-min, peak STARTUP RATE 0.24-0.25 DPM, four seeds + chain). */
          /* +13 -> +15 (2026-09-27-develop-a): the replay now arrives at bank 213 (the +6 of step 12 from the
           * 207 level-off), not 215; +15 keeps the 228 the #731 trio below was sized on. */
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 8, speed: 'slow' }, hold: 400,
          /* 5.05, NOT 5 (2026-09-23): "above 5 %" on a one-decimal tile is first TRUE of the board at
           * "5.1", from 5.05 — the render-band floor. MEASURED, authored route, seed 42: `> 5` at
           * +45 s, `>= 5.05` at +47 s; the step ends at 10.57 %. Two plant-seconds. */
          accs: [{ p: 'power_pct', op: '>=', v: 5.05,
                   tick: 'REACTOR POWER above 5 %',
                   note: 'Expect about 4 withdrawals over 3 to 5 plant-minutes.',
                   wait_speed: 5, label: 'REACTOR POWER above 5 %' }],
          hl: ['Rod Speed — Slow', 'Withdraw'], hl_watch: ['Startup Rate', 'Intermediate Range', 'Control Rod Position'] },
        /* "MWe", NOT HIS "MW" (2026-09-25): his 14b and 17b write a bare "MW", and N6
         * (`run_style` bare_megawatt) holds the pool to MWe for electrical output. Recorded in the
         * step file's Notes as shortened, not waived; the board's own LOAD/OUTPUT legend is "MW". */
        { text: 'Start the turbine and let reactor power rise to match it.',
          do: [{ t: 'Press LATCH on the TURBINE-GENERATOR card.', rows: [0] },
               { t: 'Type 10 in LOAD and press Enter.', rows: [1], until: { p: 'load_cmd_mwe', op: '~', v: 10, tol: 0.5 } },
               { t: 'Wait for OUTPUT to read 8 to 12 MW.', rows: [1] },
               { t: 'When AUTO on the STEAM DUMP card turns yellow, press it.', rows: [2] }],
        why: 'LATCH gets the turbine ready to take steam. As the generator\'s load rises, it draws more steam and the reactor water cools. Cooler water strengthens the reaction, so reactor power rises with the turbine, to about 10 %. This link between turbine and reactor is the most important idea in how the plant works.',
          aim: 'From here, raising the turbine\'s load raises reactor power, with no rod motion.',
          control: 'Turbine Load', target: 'OUTPUT near 10 MW',
          cmd: { action: 'set_load_target', mwe: 10 }, hold: 240, wait_hint: false,
          /* ORDERED SINCE 2026-09-23: his 14a is LATCH and 14b is LOAD, and the second cannot be
           * true before the first — no generator makes MWe on an unlatched turbine — so the order
           * costs no route and cannot soft-lock one the unordered step allowed. The replay still
           * issues LOAD at step entry and LATCH on the first tick (the harness issues an ordered
           * cmd entry when its predecessors are met, and it has none). */
          accs_ordered: true,
          accs: [{ cmd: 'latch_turbine', hl: ['Turbine — Latch'],
                                         tick: 'Turbine latched', wait_speed: 1,
                   label: 'Turbine latched' },
                 /* THE RENDER FLOOR (cycle layman pass, 2026-10-15): the OUTPUT tile is r0, so it draws '8' for [7.5, 8.5) and '> 8'
                  * ticked under a tile reading 8 against an ask of 'above 8'. Graded at the floor of the reading the ask names. */
                 { p: 'mwe_output', op: '~', v: 10, tol: 2.49, hl: ['Load Setpoint'], hl_watch: ['Generator Output'],
                                                   tick: 'OUTPUT near 10 MW (8 to 12)', wait_speed: 10,
                   note: 'AVG COOLANT TEMPERATURE falls to about 540 °F. This is normal. The next walkthrough warms it.',
                   label: 'OUTPUT near 10 MW, 8 to 12' },
                 /* 14c (2026-09-27-develop-a): the dump to average-temperature mode once the turbine carries
                  * the steam. NRC HRTD Westinghouse Technology Manual §19.4 (ML11223A342): "When the steam dump
                  * valves are fully closed, they are placed in the Tavg mode of operation." The board has one
                  * AUTO: pressed with the turbine latched it selects TAVG (pwr2_shell `set_steam_dump` auto).
                  * Without this the chained route reached 100 % in pressure mode while the standalone raise-power
                  * IC boots in TAVG, and a full-power turbine trip in pressure mode vented to atmosphere
                  * (startup_rest/COMPARISON.md B9). Graded on the card's word (instructor `steam_dump_tavg_mode`). */
                 { cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_tavg_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   tick: 'STEAM DUMP reads TAVG',
                   wait_speed: 1,
                   label: 'STEAM DUMP status reads TAVG' }],
          hl: ['Turbine — Latch', 'Load Setpoint', 'Steam Dump — Auto'], hl_watch: ['Turbine Load', 'Generator Output', 'Steam Dump Status'] },
        /* "ABOVE 9 ½ %", NOT "ABOVE 10 %" (2026-09-23, an agent change for owner review, made under
         * the ruling on step 17 above). At LOAD 10 MWe the player's own route (bank 213, +13) settles
         * at 9.69-9.84 % and never reads "10" again after the load overshoot, so "the moment REACTOR
         * POWER is above 10 %" was a cue that can pass and not come back. MEASURED, live runtime, a
         * player who presses once the tile reads 9.5: one press takes on all five routes (tile
         * 9.47-9.51 % at the press), both blocks still set 600-2400 s after LOAD, step 17 met 4 s
         * after it opens. The block also held pressed 20 plant-minutes late at 9.73 %. The note's own
         * "between there and about 9 ½ % it … goes out again" already named this threshold. */
        /* ONE STEP, TWO BLOCK ROWS (2026-12-14, inventory row #30, coordinator ruling). Steps 16 "Block the first
         * startup trip" and 17 "Block the second startup trip" were two blocks taken back to back on the same panel
         * with nothing visible between them. They are rows 16b and 16c of one step now; the five TRIP BLOCKS popover
         * rows are unchanged (ruled 2026-08-03), so each block is still its own press. The leg is 17 steps from
         * here: the old step 18 is step 17. BOTH BLOCK ROWS ARE PURE `p` ROWS, exactly the old steps' grading
         * (#731: on the lineup, never on the press). A `cmd` on them would let `_accsCmdWatch` tick a row on the
         * press itself, before the block is seen to hold through P-10's 2 s revoke (reviewer, 2026-12-14). The
         * replay still presses both: the step `cmd` (IR) and `replay_then` (PR, once 16b latches). */
        { text: 'Block the two startup trips, which would shut the reactor down at 25 % and 35 %.',
          do: [{ t: 'Wait for REACTOR POWER to read 8.5 % or more.', rows: [0] },
               { t: 'Press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row.', rows: [1] },
               { t: 'Leave the SR HIGH FLUX row alone.', rows: [1] },
               { t: 'Press BLOCK on the PR HIGH (LOW SETPT) row.', rows: [2] },
               { t: 'If a block does not stay on, let power rise and press it again.', rows: [1, 2] },
               { t: 'Check both rows read BLOCKED, then press TRIP BLOCKS to close.', rows: [2] }],
          wait_first: true,   // 16a waits for power before the first BLOCK press
        why: 'Two trips protect the reactor only during a startup, at 25 % and 35 % power. They would shut it down on the way to full power, so you block each one with its own press. The plant turns them back on if power falls. Above 8 % power the 115 % trip protects against power rising out of control, so neither is needed. Blocking one never blocks the other.',
          aim: 'If they stay active, these trips shut the reactor down at 25 % and 35 % on the way up.',
          control: 'Trip Blocks', target: 'IR HIGH FLUX and PR HIGH (LOW SETPT) read BLOCKED on the TRIP BLOCKS panel',
          cmd: { action: 'set_trip_block', trip_id: 'ir_high', blocked: true }, hold: 20,
          replay_then: { after_acc: 1, cmd: { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true } },
          /* GRADED ON THE LINEUP, NOT ON THE PRESS (#731, owner playtest #724 item 13). These two
           * steps carried a bare `cmd`, so the live checklist graded them on SEEING the command
           * descend while the step was active. Two ways that goes wrong, both measured on the
           * shipped plant: a player who blocks BOTH rows while step 16 is up leaves step 17
           * standing for ever (402 s of plant time, block already true), and an UNBLOCK ticked
           * the step off with the trip live at 9.9 % power. A block is a standing lineup the
           * board draws; grade it as one. `cmd` stays — it is the replay's action and the
           * follow-mode family. */
          /* 16a/16b (#809 layman pass 13 S-6, 2026-09-28): TRIP BLOCKS pulsed from entry, and the
           * step opens at 7.50 to 7.70 % (typical routes, seeds 42 / 7 / pass-3 base), under the 8 %
           * below which BLOCK refuses. The wait is now its own row with REACTOR POWER watched, so the
           * pulse arrives with 16b. 9.45 is the lower edge of the tile's "9.5" (digits: 1). A `>=`
           * row latches once met, so the ±0.3 % wander cannot send the pulse back to 16a. */
          /* 8.45, NOT 9.45 (#809 pass-13 review item 3, 2026-09-28): the old note's "the block goes out
           * again by itself between 8 and 9½ %" predates the 2.0 s P-10 revoke confirmation (#752,
           * pwr2_protection.js P10.confirm_s). MEASURED, both typical routes: blocked at 8.5 % and held
           * to the end of the leg — numbers in the step file's Notes. 8.45 is the "8.5" render floor. */
          accs_ordered: true,
          accs: [{ p: 'power_pct', op: '>=', v: 8.45,   /* #870 layman S-9, MEASURED on 6 chain seeds: P-10 is off on 10 of 188 reads at 8.5-8.7 %, so BLOCK can be dark under a ticked row; 8.8 and 9.0 both leave step 17 met before the player arrives, so 16b's note carries it */
                   hl_watch: ['Reactor Power'],
                   tick: 'REACTOR POWER 8.5 % or more',
                   note: 'This takes about 2 plant-minutes. Power rises by itself as the turbine draws more steam.',
                   wait_speed: 5,   /* 1 -> 5 (layman 2026-12-22): 95 s of real time with nothing to do. MEASURED 1.7 plant-min (routes, typical); the clock is back at 1x for the BLOCK press (16b). */
                   label: 'REACTOR POWER 8.5 % or more' },
                 { p: 'ir_high_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'], hl_watch: ['Reactor Power'],
                   tick: 'IR HIGH FLUX reads BLOCKED',
                   note: 'If BLOCK is dark or the block does not stay on, let power rise and press it again. The red RELEASE? on the SR HIGH FLUX row is normal. IR is INTER RANGE.',   // layman chain pass 2 S-7 (2026-10-15): SR HIGH FLUX was blocked earlier in the leg and its setpoint is long crossed, so the row warns a release would trip
                   wait_speed: 1, label: 'IR HIGH FLUX reads BLOCKED on the TRIP BLOCKS panel' },
                 { p: 'pr_low_setpoint_blocked', op: '>', v: 0,   /* #731, as 16b */
                   hl: ['Trip Blocks'],
                   tick: 'PR HIGH (LOW SETPT) reads BLOCKED',
                   note: 'PR is POWER RANGE.',
                   wait_speed: 1, label: 'PR HIGH (LOW SETPT) reads BLOCKED on the TRIP BLOCKS panel' }],
          hl: ['Trip Blocks'], hl_watch: ['Reactor Power'] },
        /* 9 %, NOT 10 % *(OWNER RULING, 2026-09-23: selected "Keep 10 MWe, grade 9 %" — option text:
         * "Text says power ends 'near 10 %'; step 17 is checked at 9 %. The first trip block needs
         * power above 10 %, so step 15 gets tight.")*. At LOAD 10 MWe power settles 9.67-10.66 %
         * (MEASURED, 1200-2400 s after LOAD, eight live-runtime routes, stops 209-225), and the
         * 10.05 floor below was met only on the load pick-up overshoot — a player 20 plant-minutes
         * late never finished (the layman S-4). 9.05 is the tile's "9.1" floor; met 4-10 s after the
         * step opens on every route. §2al drives it. The paragraph below is the 10 % record. */
        /* HIS TWO ROWS REPLACE `plant_mode ~ 1` (2026-09-23). Mode 1 is REACTOR POWER above 5 %, so
         * the power row implies it. Render-band floors again: "above 10 %" is first true of a
         * one-decimal tile at "10.1" (10.05); OUTPUT is drawn in whole MWe, so "near 10" is a
         * reading of 9 to 11, i.e. 8.51 to 11.49. MEASURED, authored route, seed 42, the 600 s
         * after step 16: instrumented REACTOR POWER 10.48-11.43 %, OUTPUT 8.65-10.92 MWe (still
         * climbing to its 10 MWe setpoint as the step opens), both rows met 5 s in. OUTPUT's low
         * edge sits 0.14 MWe under the lowest reading — on a player who arrives faster the row
         * waits for the turbine's own ramp, which is the plant finishing what step 14 asked. */
        { text: 'Confirm the plant is in Mode 1, At Power.',
          do: [{ t: 'Check REACTOR POWER reads above 9 %.', rows: [0] },
               { t: 'Check OUTPUT reads near 10 MW.', rows: [1] },
               { t: 'LOAD does not read 10. Type 10 in LOAD and press Enter.', rows: [0, 1, 2], fix: true, until: { p: 'load_cmd_mwe', op: '~', v: 10, tol: 0.5 } }],
        why: 'The reactor is critical, the generator is making electricity, and both startup trips are blocked. From here to full power, you raise the turbine\'s load and then move the rods to match.',
          aim: 'This check catches a trip block that did not stay on, or a generator that is not making electricity.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'power_pct', op: '>=', v: 9.05,
                   hl_watch: ['Reactor Power'],
                   tick: 'REACTOR POWER above 9 %',
                   label: 'REACTOR POWER above 9 %' },
                 { p: 'mwe_output', op: '~', v: 10, tol: 1.49,   /* 17b, its own substep since the 2026-09-24 reword (was a `cont` row) */
                   hl_watch: ['Generator Output'],
                   tick: 'OUTPUT near 10 MW',
                   label: 'OUTPUT near 10 MW' },
                 { p: 'load_cmd_mwe', op: '~', v: 10, tol: 0.5, hl_watch: ['Load Setpoint'], label: 'LOAD at 10 MW', tick: 'LOAD reads 10 MW' }],
          /* #809 layman pass 13 S-7: was ['Reactor Power', 'Turbine Load', 'SG Level'] — a card ring on
           * the TURBINE-GENERATOR card, a ring on SG LEVEL the step never names, none on OUTPUT. */
          hl_watch: ['Reactor Power', 'Generator Output', 'Load Setpoint'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'The reactor is critical in Mode 1, At Power, and OUTPUT reads 10 MWe. SR HIGH FLUX, IR HIGH FLUX and PR HIGH (LOW SETPT) are all blocked. The plant is ready for Startup Part 3.',
    },
    {
      id: 'pwr_raise_power', category: 'power', manual_ref: 'PWR-N07', next: 'pwr_hold_power', next_alt: 'pwr_lower_power',
      title: 'Mode 1, At Power — power ascension to 100 %',
      purpose: 'Take the plant from low power to full power in stages. In each stage you raise the turbine\'s LOAD first. Then you tap the rods to bring ΔREF, the reading beside the rod drives, back between −1.5 and +5.0 °F. About 50 plant-minutes.',
      from: 'low_power',
      prereq: ['Reactor critical: REACTOR POWER above 9 % (auto-checked).', 'Turbine running: OUTPUT above 5 MW (auto-checked).', 'IR HIGH FLUX and PR HIGH (LOW SETPT) both read BLOCKED on the TRIP BLOCKS panel, from Startup Part 2.'],
      precond: [
        /* 10 -> 9 % (#732, 2026-09-12, owner playtest #724 item 15: "it gave me a flickering
         * warning that prerequisites for this checklist are not met since i think the reactor
         * power was on the line for these prerequisites. we should probably lower this
         * prerequisite to 9%").
         *
         * THE THRESHOLD SAT INSIDE THE PLANT'S OWN RIPPLE, not near it. MEASURED on `low_power`
         * — this leg's declared `from`, which is where `pwr_startup` hands the player over —
         * seed 42, 10x, 600 broadcasts (`inbox/724/m15.js`): `power_pct` runs **9.222 % to
         * 10.061 %, a 0.840 % span, mean 9.58 %**, and **crosses the 10 % line twice in 10
         * plant-minutes**. So the precondition was unmet more often than met, and it flipped.
         * 9 % sits below the whole measured band with 0.22 points of margin. `mwe_output`
         * (10.00 flat) and `control_bank_steps` (227) do not ripple and are unchanged.
         *
         * ⚠ THIS IS THE THRESHOLD HALF ONLY. The chatter itself is a missing latch in
         * `layers/instructor_layer.js` `_stepChecklist`: the precondition COMMENT is raised
         * under `anyUnmet && !precondMsg && !cklMoving`, but cleared under `!anyUnmet &&
         * precondMsg` with no `cklMoving` guard — so any predicate that oscillates re-raises it
         * once per crossing. That file is not this lane's to edit; raised with the coordinator. */
        { p: 'power_pct', op: '>', v: 9, text: 'Reactor at power: REACTOR POWER above 9 %' },
        { p: 'mwe_output', op: '>', v: 5, text: 'Turbine running: OUTPUT above 5 MW' },
        /* the power presets used to boot the bank on its top stop (627), where every WITHDRAW in
         * this leg was a no-op and step 8's "not pinned" check could only be met by INSERTING
         * (layman playtest 2026-09-07, #653 S3/S4). Since #704 they boot at 606 — still a preset,
         * still 378 steps above the 228 the startup hands over (227 until #750 moved the leg's
         * Mode 1 entry off the P-10 envelope wall), and still caught by this bound,
         * which now has 6 steps of margin instead of 27. A precondition warns; it never blocks. */
        { p: 'control_bank_steps', op: '<', v: 600, text: 'CONTROL ROD POSITION below 600 of 627: this walkthrough follows Startup Part 2, not a power preset' },
      ],
      /* THE 2026-12-23 SPLIT (owner feedback: "Startup Part 3 step 4 is very long.  consider breaking it up. -Tim"): step 4's first six rows stay
       * step 4 (15 MWe), the rest are step 5 (30 MWe), later steps move up one. The loader reads this to land a nine-step save (`splitSaved`).
       * Dated comments in this leg from before the split use the old numbers. */
      split: { steps: 9, at: 3, rows: 6 },
      steps: [
        /* 2026-09-24 — THE OWNER'S STEP FORMAT (`Blueprint/walkthrough_steps/03_raise_power.md`,
         * OWNER DIRECTIVE 2026-09-24: "Adopt the format for the other walkthroughs."). Same shape as
         * `pwr_startup`: each `text` is a GOAL line (agent-drafted, listed for his review in the
         * step file's Notes), each lettered substep is one HEAD `accs` entry (`ask` = his action,
         * `note`, `wait_speed`), each further check-off a `cont` row, `why` his Background. Step
         * COUNT and NUMBERS were unchanged (12; 9 since the xenon steps left, 2026-09-26), so every `pwr_raise_power:<n>` key in the tests
         * still names the same step. The stage steps 4-8: a = LOAD (the load, generator and power
         * rows), b = the rod pull that brings the temperature back (the temperature row) — load
         * first since 2026-09-24 (b), see the block above step 4. No predicate changed; steps 1
         * and 12 moved from `obs` `acc` to a one-row `accs`. */
        { text: 'Check the plant is ready. From here the turbine sets the power and the rods set the water temperature.',
          do: [{ t: 'Check REACTOR POWER reads about 10 %.', rows: [0] },
               { t: 'Check AUTO is lit on the SG FEED card.', rows: [1] },
               { t: 'Press TRIP BLOCKS. Check the IR HIGH FLUX and PR HIGH (LOW SETPT) rows read BLOCKED.', rows: [2, 3] },
               { t: 'Press TRIP BLOCKS again to close the panel.', rows: [3] }],
        why: 'Both startup trips must be blocked. A trip is an automatic shutdown. If these two are active, the reactor trips at 25 %, or at 35 %.',
          aim: 'The plant is as the startup left it: reactor running, turbine making electricity, startup trips blocked.',
          /* THE OPENING CONFIRM NO LONGER GRADES ON THE TURBINE (#664, 2026-09-08). It used to
           * accept on `mwe_output > 5`, which is a dead end for the one player this leg most
           * needs to help: a turbine trip anywhere in the ascension leaves OUTPUT at 0.0 MWe and
           * an observation step cannot be acted on, so the checklist parked here for ever with
           * nothing to press. The turbine is now the NEXT step's subject, where it is an action.
           *
           * MODE 1, not `power_pct > 10`, and the difference is a MEASUREMENT: this step carries
           * no hold, so the replay grades it on the boot sample, and `low_power` boots at
           * 9.58 % — it settles through 10 % about 25 s later. A 10 % acceptance here reds the
           * gate on a plant that is doing nothing wrong. Mode 1, At Power is what "the plant the
           * startup hands over" actually means, it is true from the first broadcast, and the
           * 10 % row is already the leg's own precondition banner. */
          past: { p: 'power_pct', op: '>', v: 40 },
          wait_speed: 1, speed_text: true,
          /* PHASE 2 (2026-09-25): 1b and 1c were read-only in the old single `ask`; each is now its
           * own graded check-off, on the lamp the board draws (`feed_coupled`, as pwr_startup 3a;
           * the two block flags, as pwr_startup 16/17). All three are true on the plant the
           * startup hands over, so this confirm step ticks on entry — as it did before. */
          accs: [{ p: 'plant_mode', op: '~', v: 1, tol: 0.1,
                   hl_watch: ['Reactor Power'],
                   tick: 'Mode 1, At Power: REACTOR POWER above 5 %',
                   label: 'Plant in Mode 1, At Power' },
                 { p: 'feed_coupled', op: '>', v: 0,
                   hl_watch: ['SG Feed AUTO'],
                   tick: 'SG FEED AUTO lit',
                   label: 'SG FEED AUTO lit' },
                 { p: 'ir_high_blocked', op: '>', v: 0,
                   hl_watch: ['Trip Blocks'],
                   tick: 'IR HIGH FLUX reads BLOCKED',
                   label: 'IR HIGH FLUX reads BLOCKED' },
                 { cont: true, p: 'pr_low_setpoint_blocked', op: '>', v: 0, tick: 'PR HIGH (LOW SETPT) reads BLOCKED', label: 'PR HIGH (LOW SETPT) reads BLOCKED' }],
          hl_watch: ['Reactor Power', 'SG Feed AUTO', 'Trip Blocks'] },
        /* THE TURBINE IS THE THING THAT IS MISSING AFTER A TRIP (#664, filed off #663's
         * measurement; OWNER RULING, 2026-09-08, on #663: "C — leave the logic as sourced; fix
         * the checklist gap").
         *
         * `latch_turbine` occurred EXACTLY ONCE in the whole pwr2 pool — the startup leg's 8 %
         * step — and the pwr2 pool has no post-trip leg at all (six legs: heatup, startup,
         * raise power, lower power, shutdown, cooldown; `pwr_post_trip` is the RETIRED plant's
         * pool only). So a player whose turbine trips during the ascension had no procedure
         * anywhere that puts it back, and the plant then scrammed them at 50 % on P-9 (that trip
         * went with #933; the step still owns getting the MEGAWATTS back). MEASURED, full stack from `low_power`, rods lead / load follows to
         * 40.16 % and then the turbine tripped:
         *   left tripped  — power settles 24.2 % on the dumps, the player keeps pulling, and
         *                   the reactor trips `turbine_trip` at a peak of 49.19 % (t=2662 s)
         *   LATCH + LOAD  — the same climb runs through 50 % to 70.9 %, no trip
         *   LATCH ALONE   — identical: 40.14 % and 40.0 MWe are back 240 s after the press, and
         *                   the climb reaches 70.9 %. The trip takes the DELIVERED power away
         *                   and leaves the operator's latched demand where he put it (the house
         *                   idiom), so the step's whole action is the press. LOAD is in the text
         *                   for the player who arrives with it already at zero — a shutdown leg
         *                   UNLOADs before it scrams.
         *
         * WHY HERE AND NOT IN A POST-TRIP LEG. There is no pwr2 post-trip leg to put it in, and
         * building one is a larger job than this defect (it owes a manual chapter). This IS the
         * leg the recovering player opens — its own prerequisite already names "Turbine on line",
         * as a banner that blocks nothing — and it is where the source puts the act: WTSM 19.0
         * Plant Operations (ML11223A342) Appendix 19-1 step 21, "Accelerate the main turbine to
         * 1800 rpm, and then synchronize the generator and connect it to the grid", immediately
         * before step 22's "Increase generator load at the desired rate" and long before the
         * 50 % calorimetric at step 28/29. The corpus carries no post-trip recovery procedure at
         * all (`find_source 'post-?trip recovery|recovery from a reactor trip|restart after a
         * trip'` → 0 hits across 39 documents in 3 lanes), so the placement rests on the startup
         * sequence, which §19.5 says a shutdown reverses.
         *
         * BOTH ACCEPTANCES ARE THE EFFECT, not the write, and neither is a cmd-kind entry on
         * purpose: a cmd-kind entry latches only on the command (`_accsCmdWatch`), so on a plant
         * whose turbine is already on line — every ordinary run of this leg — the player would
         * have no reason to press LATCH and the step would soft-lock. Graded on the plant, it
         * checks itself off instantly when there is nothing to do and waits for the two presses
         * when there is. */
        { text: 'Make sure the turbine is running and taking steam.',
          do: [{ t: 'Check LATCH is lit (TURBINE-GENERATOR card).', rows: [0] },
               { t: 'The card reads TRIP. Press LATCH.', rows: [0], fix: true, when: [{ p: 'turbine_tripped', op: '>', v: 0 }, { p: 'scrammed', op: '<', v: 1 }] },
               { t: 'Check OUTPUT reads 8 MW or more.', rows: [1] },
               { t: 'LOAD does not read 10. Type 10 in LOAD and press Enter.', rows: [1], fix: true, until: { p: 'load_cmd_mwe', op: '~', v: 10, tol: 0.5 } }],
        why: 'A tripped turbine takes no steam, so the heat goes to the steam dumps instead.',
          /* THE A/B RIDE CAME OUT OF THE PLAYER TEXT (#653, both fresh-context reviews: development
           * evidence in player-facing prose). It is recorded here instead, because it is the reason
           * this step exists and deleting it would leave the claim unmeasured: from 40 %, left
           * tripped the climb scrams at 49.2 %; put back on line the same climb runs to 71 %. */
          control: 'Turbine Load', target: 'OUTPUT 8 MWe or more',
          cmd: { action: 'latch_turbine' }, hold: 240, wait_hint: false,
          aim: 'Raising LOAD does nothing until the turbine takes steam.',
          note: 'LATCH does not work while the cause of the trip remains. The card names the cause.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'turbine_tripped', op: '<', v: 1,
                   hl: ['Turbine — Latch'],
                   tick: 'LATCH lit, TRIP not lit',
                   label: 'Turbine latched, TRIP not lit' },
                 { p: 'mwe_output', op: '>=', v: 7.5,   // the r0 tile's '8' floor, as pwr_startup 15b (2026-10-15)
                   hl: ['Load Setpoint'], hl_watch: ['Generator Output'],
                   tick: 'OUTPUT 8 MW or more',
                   label: 'OUTPUT 8 MW or more' }],
          hl: ['Turbine — Latch', 'Load Setpoint'], hl_watch: ['Turbine Load', 'Generator Output'] },
        { text: 'Start lowering the boron. It does most of the work of raising power; the rods do the rest.',
          do: [{ t: 'Type 855 in the BORON box (marked 0-2500 ppm) and press Enter.', rows: [0] }],
        why: 'As the fuel and water heat up, they weaken the reaction, and something has to make up for it. The rods alone would run out of travel before full power. Real plants lower the boron to do most of the work and use the rods for small adjustments. The dilution slows down as it nears the target.',
          /* ⚠ "ABOUT 3 ppm A MINUTE" WAS A CONSTANT WHERE THE PLANT HAS A CURVE (#752 fix 2).
           * MEASURED on this leg's own `low_power` IC, seed 42, full stack: the plant boots at
           * 683.8 ppm — not the 719 the old comment assumed — and this command's 23.8 ppm move
           * lands inside 602 s, i.e. TEN plant-minutes, at an average 2.37 ppm/min (the first
           * 10 ppm go in 247 s, 2.43 ppm/min). The rate is proportional to how far the number
           * you typed is from the number on the card, so it FALLS as the move closes: the
           * 10 ppm trim at the end of this leg takes about the same ten minutes for a third of
           * the distance (measured, 660 -> 650: 250 s to move 5 ppm, ~600 s to settle). Both
           * halves of the old sentence were wrong in the same direction — the rate was quoted
           * 25 % high AND the move does not need "the whole climb", it is done before the
           * second stage.
           * SINCE 2026-09-25 `low_power` IS XENON-FREE and boots at 718.5 ppm, the startup's own
           * handover (owner ruling "Rebuild the preset"): the move is 59 ppm, 663 ppm at 24.1
           * plant-min and 660.5 at 25.2 after the press (MEASURED, seed 42, 10x).
           * ⚠ 2026-11-03 (#825): ON THE ROUTES HARNESS'S PLAYER, 663 ppm LANDS 44 TO 48 PLANT-MIN AFTER THE PRESS
           * (step 9's 9c row), not 24 -- the 24.1 above was the replay's pace and is not the player's. */
          control: 'Boron control', target: 'BORON target reads 855 ppm',
          /* `wait_hint` ("The dilution keeps working between stages. Start it now.") dropped
           * 2026-09-24: 3a's note already says it in his words, and a string hint would print a
           * second speed line under 3a's own "Suggested time warp: 1×". */
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 855 }, hold: 30,
          /* THE STEP NOTHING CHECKED (#683). This carried `acc: ""` — no acceptance of any
           * kind — so a player who never touched the BORON card advanced straight past it, and
           * boron is the ONLY thing that decides where this leg ends up. Measured on the
           * continuous Mode 5 -> Mode 1 chain with this one step skipped: boron stays at the
           * cold plant's 917.8 ppm, the reactor never goes critical at all, and loading the
           * turbine on a subcritical core scrams it.
           *
           * A cmd-kind entry, not a `boron_ppm` predicate, and the difference is the whole
           * point: the dilution takes time (MEASURED #752: 683.8 -> 660 ppm in 602 s — the old
           * figure here, "~20 plant-minutes from 719 to 660", had both ends wrong: `low_power`
           * boots at 683.8 ppm, and the move is done in ten minutes, not twenty) and it runs
           * under the stages that follow. Grading the number here would stall the
           * climb waiting for chemistry the leg is designed to do in the background. What has to
           * be true NOW is that the operator set the setpoint; that the plant actually got there
           * is checked at the end of the climb, on the verify step. */
          aim: 'The dilution takes about 45 plant-minutes, so it starts first.',
          note: 'BORON CHEM starts near 920 ppm and falls while you do the next steps, so there is nothing to wait for here.',
          wait_speed: 1, speed_text: true,
          /* PHASE 2 (2026-09-25): 3a grades the ON lamp (`boron_auto_on`, as pwr_startup 2a). The
           * channel is defaultOn, so it is met on entry on every route — a confirm, "press ON only
           * if it is not lit". */
          /* row 3 (2026-12-14): the ON row went with the ON button. */
          accs: [/* cmd + `p` (the #697 shape): graded on the TARGET the press produces, 660 in the box
                  * (the box draws whole ppm, as pwr_startup 2b), so 3a's lamp sibling — met at boot —
                  * is not read as the press's own state by the #697 sweep. */
                 { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 855 }, p: 'boron_target_ppm', op: '~', v: 855, tol: 0.5, exact: true,
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'],
                   tick: 'BORON number reads 855 ppm',
                   label: 'BORON target reads 855 ppm' }],
          hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
        /* THE "DRAW A SAMPLE" STEP WAS DELETED HERE, 2026-09-11 *(OWNER RULING, 2026-09-10,
         * option B, #698)*. It read "Press SAMPLE on the BORON card…" and was graded
         * `accs: [{ cmd: 'take_boron_sample' }]`.
         *
         * The 2026-09-03 decline it was written under is REVERSED, and by a weighting change
         * rather than by new evidence: Ginna UFSAR §7.7 (ML20339A027) — "There is no provision
         * for a direct continuous visual display of primary coolant boron concentration" — is
         * untouched and still says what it said. The CHEM tile is now a live reading anyway, as
         * a DECLARED DEPARTURE recorded in Manuals/12 §12.22.
         *
         * IT IS DELETED, NOT REWORDED, AND THAT IS THE #641 RULE: a command-kind check-off is
         * only satisfiable while the plant still lets the player produce the command. The SAMPLE
         * button is gone from the board (DOC_REMOVE), so this step would have waited for a press
         * that can no longer be made — a soft lock in the middle of the power ascent, which is
         * exactly the shape #641 cost six steps of the 1/M leg.
         *
         * `test/manual_ui_map.js` is POSITIONAL: the rows below this step moved up one and were
         * MOVED rather than re-derived, per the warning that map carries. */
        /* "TRIM TAVG TO PROGRAM" IS JARGON *(OWNER, 2026-09-03, #619 item 26: "what does 'then
         * trim Tavg to program'. most people will not know what this means… It could say to look
         * at the vital gauge and move rods to move it in the green or something")*. The
         * instruction is now stated as the gauge and the direction, once, on the first trim leg;
         * the later legs then say "trim" against a term the player has met. The Tavg tile's
         * normal band already FOLLOWS the program (`trefProgram`, pwr_board_wiring.js:1965), so
         * "back inside the band" and "on program" are the same act — which is what makes the
         * plain-language version honest rather than a simplification. */
        /* THE STAGE STEPS 4-8 — LOAD FIRST SINCE 2026-09-24 (b) *(OWNER RULING 2026-09-24, option
         * selection, "Load first": rewrite steps 4-8 to set LOAD, then withdraw rods to bring AVG
         * COOLANT TEMPERATURE back to program)*. SOURCE: NRC Westinghouse Technology Systems Manual
         * Section 19.0 Plant Operations, ADAMS ML11223A342, Appendix 19-1 "Plant Startup from Cold
         * Shutdown", step 22: "Increase generator load at the desired rate while maintaining Tavg
         * with manual rod control." `a` = "Set LOAD to N MWe." owns the load, generator and power
         * rows; `b` = "Hold WITHDRAW at MED about K steps to bring AVG COOLANT TEMPERATURE back into
         * its band." owns the temperature row. Row ORDER and every predicate are unchanged (accs[3]
         * is still the temperature row). The step `cmd` is now the LOAD; the pull is `replay_then`
         * on accs[0], one tick after it (procedures_harness now reads a cmd row as met once issued).
         *
         * MEASURED 2026-09-24 (b), full stack, `low_power`, live checklist, tile channels, seeds 42 / 7
         * (`inbox/rp_load/measure.js`). PLAYER = LOAD, then WITHDRAW at MED while the tile reads
         * more than 0.5 degF under its band centre: pulls 22/21, 20/17, 35/38, 26/28, 18/21 steps,
         * peak 558.0 / 563.5 / 572.0 / 576.0 / 579.6 degF (worst seed), every row met 126-290 s after
         * entry. REPLAY (this file's K = 20/20/35/25/20): peak 558.9 / 568.1 / 581.7 / 580.8 / 582.6
         * degF, bank ends 347. So "about K steps" is the player's count rounded, and no route comes
         * within 7 degF of the 590 degF caution (it stays at 590, see the step file's Notes).
         *
         * "REACTOR FOLLOWING" STANDS UNDER `a` WITH NO PULL AT ALL: LOAD alone takes REACTOR POWER
         * to 32.1 % (stage 4) and 51.5 % (stage 5) through the temperature feedback, with the
         * temperature falling 549.7 -> 544.2 and 549.4 -> 541.8 degF. That fall is what `b` grades:
         * a player who never pulls completes stage 4 by 0.1 degF over its 549.5 degF floor and is
         * held at stage 5 with every row but the temperature ticked.
         *
         * `accs_ordered` ON ALL FIVE, so `b` CANNOT TICK AT STEP ENTRY. Unordered, the temperature
         * row was met at entry on stages 5-8 (entry 556.7-577.3 degF, both routes, each inside its
         * band; the LOAD dip never reaches the floor when the player pulls), and stage 4 enters at
         * 549.4-549.7 against its 549.5 floor, so there it ticked on noise and un-ticked when LOAD
         * bit (`run_walkthrough_routes` flagged the un-tick on every route). Ordered, it latches
         * only after LOAD, OUTPUT and REACTOR POWER: met at entry on no stage, and every row is met
         * at the same second as unordered (MEASURED, both seeds). Bands unchanged. */
        { text: 'Raise the load to 15 MW. ΔREF shows how far the water is above (+) or below (−) target.',
          do: [{ t: 'The TURBINE-GENERATOR card reads TRIP. Press LATCH.', rows: [2, 3, 4, 5], fix: true, when: [{ p: 'turbine_tripped', op: '>', v: 0 }, { p: 'scrammed', op: '<', v: 1 }] },
               { t: 'RATE reads above 5. Type 5 in RATE and press Enter.', rows: [0, 1, 2, 3], fix: true, until: { p: 'load_rate_mwe_min', op: '<', v: 5.01 } },
               { t: 'ΔREF is above +1.5. Tap INSERT once for each degree above 0, at most 8.', deg: 0, wait_s: 60, rows: [1], fix: true, when: { p: 'tavg_tref_dev_c', op: '>', v: 0.861 }, line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'LOAD reads above 15. Type 10 in LOAD and press Enter.', rows: [0, 1], fix: true, when: { p: 'load_cmd_mwe', op: '>', v: 15.5 } },
               { t: 'ΔREF is below −1.5. Wait for it to rise: the falling boron warms the water.', rows: [1], fix: true, when: { p: 'tavg_tref_dev_c', op: '<', v: -0.861 } },
               { t: 'Type 15 in LOAD and press Enter.', rows: [2, 3, 4, 5], until: { p: 'load_cmd_mwe', op: '~', v: 15, tol: 0.5 } },
               { t: 'Do not move the rods until ΔREF stops falling.', rows: [3, 4, 5], until: { turn: true, latch: true } },
               { t: 'If ΔREF is below −1.5 and no longer falling, tap WITHDRAW (CONTROL column).', deg: 0, turn: true, rows: [5], when: { p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, line: 'Tap WITHDRAW once for each degree ΔREF is below 0, at most 8. Wait a plant-minute.' },
               { t: 'If ΔREF is above +5.0, tap INSERT.', deg: 0, rows: [5], when: [{ p: 'tavg_tref_dev_c', op: '>', v: 2.805 }, { p: 'turbine_tripped', op: '<', v: 1 }], line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'Tap once for each degree from 0 (−3.2: 3 taps), at most 8. If neither is true, leave the rods alone.', wait_s: 60, rows: [5], pace: true },
               { t: 'LETDOWN reads ISOLATED with PRESSURIZER LEVEL above 20 %. Press OPEN on its card.', line: 'LETDOWN reads ISOLATED, PRESSURIZER LEVEL above 20 %. Press OPEN.', rows: [3, 4, 5], fix: true, when: [{ p: 'letdown_open_lit', op: '<', v: 0.5 }, { p: 'pzr_level_pct', op: '>', v: 20.5 }] }],
          rules: 'Once ΔREF stops falling:',
          alarm: 'An alarm for low pressurizer pressure is normal here.',
          more_if: [{ p: 'ir_high_blocked', op: '<', v: 0.5, say: 'If IR HIGH FLUX is not blocked, block it again once REACTOR POWER reads 9 % or more: press TRIP BLOCKS, then BLOCK on its row.' },
                    { p: 'pr_low_setpoint_blocked', op: '<', v: 0.5, say: 'If PR HIGH (LOW SETPT) is not blocked, block it again once REACTOR POWER reads 9 % or more: press TRIP BLOCKS, then BLOCK on its row.' }],
          /* 4b waits on the dilution BEFORE any LOAD press: held at 1x without this (layman 2026-12-22: 85 s of real time at 1x under
           * "Suggested time warp: 5x"). 4a has its own 1x rung, so the step still opens at real time. */
          wait_first: true,
        why: 'Raising LOAD draws more steam, which cools the reactor water. Cooler water strengthens the reaction, so power rises with the turbine. Withdrawing rods then warms the water back up, and so does the falling boron from step 3.\n\nReal plants switch rod control to automatic near 15 %. This simulator keeps the rods manual on purpose.',
          aim: 'The turbine sets the power. The rods then set the water temperature.',
          control: 'Control Bank', target: 'OUTPUT 15 MWe; ΔREF between −1.5 and +5.0 °F',
          /* the chart for this leg's relation (relations plan, raise power 4): LOAD and power, the water and its program */
          predicts_alarms: ['pzr_pressure_low'], expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],  /* #870 review L-10: the step's own sag (cold water shrinks). heatup_rate_high: MEASURED 2026-12-19, chain seed 17 of 0-29, 100.4 degF/hr at 569.7 degF, cleared in 25 s (TUNING_LOG develop-e) */
          trend: ['tavg', 'tref', 'mwe', 'power'], window: 900, pair: ['tavg', 'tref'],   /* the pair FIRST (lower power 2 review, 2026-10-15): two lanes fit at the default height, so the old order drew Tavg/TREF as numeric rows */
          cmd: { action: 'set_load_target', mwe: 15 }, hold: 1500, wait_hint: false,
          /* replay_then (the fixed stage pull) retired 2026-12-14-develop-l: the replay reads this card's ΔREF rule (procedures_harness cardTrim) */
          /* LAYMAN PASS 9 (2026-09-26, #653 S-2): THE OUTPUT ROW NOW COMES BEFORE THE CONDITIONAL, on all
           * five stages. The paragraph above ("met at entry on no stage") went stale when pass 7 moved the
           * temperature row to `b`, straight after LOAD: MEASURED, `low_power`, seed 42, no pull — the
           * latching temperature row ticked 25 s after LOAD at 549.6 degF (floor 549.5), stayed ticked
           * while the tile fell to 536.6 degF, and Continue stayed dark 1100 s with every drawn line but
           * the `cont` one green. Ordered after OUTPUT > 28 MW (reached at ~225 s, tile 537 degF), the
           * same run shows the conditional UNMET through the sag, so the line that says "withdraw" is the
           * live one when it applies. The latch stays (the `cont` row re-asserts the band). */
          accs_ordered: true,
          /* #870 review H-1 (2026-12-09): 30 MWe IN TWO MOVES. One 10 -> 30 move, no rods, sags the water to 510 degF and takes
           * PZR LEVEL through its 17 % cut; letdown isolates and stays shut, and the leg tripped on high level at step 6
           * for a first pull 120 s late. 10 -> 15 MWe cannot: hands off for 30 plant-min, level bottoms 20.8 % (menu) and 19.2 %
           * (chain, which starts at 542 degF). The second move then starts from a warmer, fuller plant. */
          /* #870 review M-4: ON PROGRAM FIRST. The chain arrives at 542 degF against a 550 program, so the ΔREF row below was true
           * before LOAD was touched. `overtaken`: the player who set LOAD ahead of it.
           * NOT HELD (2026-12-19, lane/holdgrace; #960's hold_s 120 of e99d3575 retired). Held, the card's INSERT taps chase
           * the cold chained plant's overshoot before LOAD moves: power 6.3-7.8 % (under P-10, 8 %), the IR HIGH FLUX block
           * revoked, the LOAD raise trips at 25 % on 6 of 10 seeds. Unheld: 10/10 complete, power low 9.4-9.5 %, the price is
           * ΔREF up to +13.4 degF after LOAD and HEATUP RATE HI on 6/10 (an alarm, not a trip). TUNING_LOG 2026-12-19-develop-b.
           * NO WITHDRAW BEFORE LOAD (#962, 2026-12-19-develop-c). The cold chained plant is already warming on step 3's dilution
           * (MEASURED, rods untouched at bank 509: ΔREF -7.9 -> -1.4 degF in 5.0 plant-min, power 9.4 -> 11.0 %). The old rule's
           * 14 steps of WITHDRAW on top of it left the water climbing 2-3 degF a plant-minute when LOAD went in, so 4e's lag never
           * showed (relieved on 6/10 seeds) and the 4g/4h warm-up raised HEATUP RATE HI on 6/10. Below the band the card now
           * waits for the dilution; INSERT stays for a plant that arrives warm. MEASURED, heatup -> startup -> raise, seeds
           * 42/7/123/1/2/3/4/5/6/8: 4b ticks 4.8-5.4 plant-min in, power never below 9.4 % (P-10 is 8 %), 4e earned on 10/10
           * (ΔREF fell to -4.8..-5.9 degF), no HEATUP RATE HI (rate peak 69-96 degF/hr against 100), no trip. */
          accs: [{ p: 'load_rate_mwe_min', op: '<', v: 5.01, latch: false,
                 /* THE RATE USED (#959, OWNER RULING 2026-12-18). From low power this is where it matters: MEASURED (coordinator's raise
                  * investigation, seed 4660, rods manual) from 10 MWe a +25 MWe STEP empties the pressurizer and trips on low pressure at
                  * 103.5 s; +40 at 5 %/min trips at 1451 s, at 1 %/min does not. FIRST in the ordered list since #969: it protects both load moves below. */
                   hl: ['Load Rate'],
                   tick: 'RATE 5 MW/min or less', keep: true,
                   note: 'At low power, a faster rate can empty the pressurizer.',
                   wait_speed: 1, label: 'RATE 5 MW/min or less' },
                 { p: 'tavg_tref_dev_c', op: '~', v: 0, tol: 0.861, latch: true,   /* 2026-12-14-develop-l, OWNER RULING row 5 ("5. Yes"): the band on the ROD CONTROL card's ΔREF readout (Tavg minus its program, `instruments.tavg_tref_dev`), tol = every reading the tile draws as -1.5..+1.5 degF (one decimal, the #749 render floor) */
                   overtaken: { p: 'load_target_mwe', op: '>=', v: 10.5, label: 'LOAD was already raised' },
                   /* #962 critic round 1: INSERT only, and only above +1.0 degF (0.556 degC) -- a pulsing WITHDRAW beside "leave the rods" invited the pull the fix removed */
                   hl: ['Insert'], hl_when: { p: 'tavg_tref_dev_c', op: '>', v: 0.556 }, hl_watch: ['ΔREF', 'Boron Concentration'],
                   tick: 'ΔREF within ±1.5 °F',
                   note: 'ΔREF is how far AVG COOLANT TEMPERATURE is from its target. If it is below −1.5 before you raise the load, wait: the falling boron warms the water in about 5 plant-minutes.',   /* #965 sweep: "Automatic rod control keeps the same band" cut -- this plant has none (Manuals 03 §14.3; the ROD AUTO button was removed 2026-09-01, #598) */
                   wait_speed: 10, label: 'ΔREF within ±1.5 °F' },   /* 5 -> 10 (2026-12-23): a wait, 66 -> 33 s of real time after the startup walkthrough */
                 { cmd: { action: 'set_load_target', mwe: 15 },
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 15 MW',
                   wait_speed: 1, label: 'LOAD set to 15 MW' },
                 { p: 'mwe_output', op: '>=', v: 14.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 15 MW',
                   /* MEASURED 2026-12-23, the reading player after the startup: lit here at 543 to 544 degF on 5 of 5 seeds; from the menu, never */
                   note: 'You may see an alarm here: Pressurizer Pressure Low. The water shrinks as it cools, so pressure falls. This is normal.',
                   wait_speed: 10, label: 'OUTPUT 15 MW' },
                 /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led, one
                  * graded relation per leg): the program leads, the plant lags. LOAD raises TREF at once; the water only follows
                  * when rods add heat. Graded on the board's own instrument, `tavg_tref_dev` (Hard Rule 1), ORDERED after OUTPUT 15.
                  * A MOVE, not a level (#870 round 3): startup hands over at 540 or 542 degF, and from 540 the water is still
                  * rising on 4b's pulls when LOAD goes in, so ΔREF peaks at +2.7 degF and never sits 2 under. It FALLS on every start.
                  * The level form passed as earned on seed 42 and was relieved on 1 / 123 / 5. `overtaken` at +4 degF: a 10-step
                  * pull before OUTPUT 15 parks ΔREF near +2 and drifts up to it in a few plant-minutes (8 steps: 3.1, 10: 2.2); honest peaks are +2.7. */
                 { p: 'tavg_tref_dev_c', op: 'moves', dir: 'down', v: 1.111,   /* a full 2 degF: the tile draws whole degrees, and 1.5 could tick on a one-degree change */
                   window: 90, with: { p: 'load_target_mwe', op: '>=', v: 10.5 },
                   hl_watch: ['Tavg'],
                   tick: 'ΔREF fell 2 °F after LOAD rose',
                   note: 'The target temperature rises with the load, and the water takes time to catch up.',
                   wait_speed: 5,
                   overtaken: { p: 'tavg_tref_dev_c', op: '>=', v: 4.444,   /* 2.222 -> 4.444 (#870 layman S-3): LOAD pressed 2 plant-min late peaks at +6.1 degF and still falls 2; MEASURED earned 18 of 18 (chain, 6 seeds, LOAD 0/60/120 s late) */
                    
                     label: 'the rods moved before the load, so AVG COOLANT TEMPERATURE was above its target instead of below it' },
                   label: 'ΔREF fell 2 °F after LOAD rose' },   /* #825 layman S-9: TREF is no board label; the card draws ΔREF */
                 /* THE CLIMB BAND (2026-12-23-develop-r). Every reading the tile draws as -1.5..+5.0 degF, for 30 plant-s. WAS +/-1.5 degF for 120 s:
                  * the dilution started in step 3 warms the water about 3 degF a plant-minute, so the player spent 80 to 106 INSERT taps fighting
                  * it and step 4 took 286 to 446 s of real time at the card's speeds (MEASURED). The heat is what the next LOAD increase needs:
                  * once the water is back, the turbine takes it. Still graded on ΔREF, never a rod count (OWNER RULING row 5, "5. Yes").
                  * "The increase in power defect associated with a power escalation, is thus overcome with boron dilution" (WTSM 19, ML11223A342).
                  * +5 is the edge of the temperature tile's green band.
                  * Step 9 still holds +/-1.5 degF for 5 plant-minutes, once the boron has stopped. */
                 { p: 'tavg_tref_dev_c', op: '~', v: 0.972, tol: 1.833, hold_s: 30, latch: true,
                   overtaken: { p: 'load_target_mwe', op: '>=', v: 15.5, label: 'LOAD was already set past 15 MW' },
                   hl: ['Withdraw', 'Insert'], hl_watch: ['ΔREF'],
                   tick: 'ΔREF −1.5 to +5.0 °F for half a plant-minute',
                   note: 'This usually takes 2 to 4 plant-minutes. Go on even if ΔREF is still rising, because the next LOAD increase uses that heat. If you stop here, press ⏸ (Pause), or keep tapping INSERT whenever ΔREF reads above +5.0 °F.',   /* develop-l late_pull: the 17 % cut stays shut until OPEN is pressed (WTSM 4.1.3.1; pwr2_engine 'letdown'); left shut, the reheat fills the pressurizer, hi_pzr_level trip at step 7-8 on 3 of 5 seeds */
                   wait_speed: 5, label: 'ΔREF between −1.5 and +5.0 °F for half a plant-minute' }],
          /* + `Rod Speed — Normal` (#735): this is the leg's FIRST rod move and the player arrives from `pwr_startup`, whose last rod step can leave
           * the selector on another speed. Steps 5, 6, 7, 8 and 10 continue at the speed this step selects. */
          hl: ['Load Setpoint', 'Rod Speed — Normal', 'Withdraw', 'Insert', 'Load Rate'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'ΔREF', 'Boron Concentration'] },   /* + Boron Concentration (#962 critic round 1): 4b's "while BORON CHEM falls" */
        /* THE SECOND MOVE, its own step since 2026-12-23 (see `split`). Same rows, order and grades as old 4g to 4i. */
        { text: 'Raise the load to 30 MW. ΔREF falls to −11 to −22 °F and is back within 9 plant-minutes.',
          do: [{ t: 'The TURBINE-GENERATOR card reads TRIP. Press LATCH.', rows: [1, 2, 3, 4], fix: true, when: [{ p: 'turbine_tripped', op: '>', v: 0 }, { p: 'scrammed', op: '<', v: 1 }] },
               { t: 'Type 30 in LOAD and press Enter.', rows: [0, 1, 2, 3, 4], until: { p: 'load_cmd_mwe', op: '~', v: 30, tol: 0.5 } },
               { t: 'If ΔREF is below −1.5 and no longer falling, tap WITHDRAW.', deg: 0, turn: true, rows: [1, 2, 3, 4], when: [{ p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'load_cmd_mwe', op: '~', v: 30, tol: 0.5 }], line: 'Tap WITHDRAW once for each degree ΔREF is below 0, at most 8. Wait a plant-minute.' },
               { t: 'If ΔREF is above +5.0 with OUTPUT steady, tap INSERT.', deg: 0, rows: [1, 2, 3, 4], when: [{ p: 'tavg_tref_dev_c', op: '>', v: 2.805 }, { p: 'load_walk_mwe', op: '<', v: 0.5 }, { p: 'turbine_tripped', op: '<', v: 1 }], line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'Tap once for each degree from 0, at most 8. If neither is true, leave the rods alone.', wait_s: 60, rows: [1, 2, 3, 4], pace: true },
               { t: 'LETDOWN reads ISOLATED with PRESSURIZER LEVEL above 20 %. Press OPEN on its card.', line: 'LETDOWN reads ISOLATED, PRESSURIZER LEVEL above 20 %. Press OPEN.', rows: [1, 2, 3, 4], fix: true, when: [{ p: 'letdown_open_lit', op: '<', v: 0.5 }, { p: 'pzr_level_pct', op: '>', v: 20.5 }] }],
          rules: 'Once LOAD reads 30:',   /* not before: the load increase is what cools warm water. MEASURED 2026-12-24 with INSERT lit before LOAD 75: 47 steps in, ΔREF −40 °F, 242 taps */
          alarm: 'Alarms for low pressurizer pressure, high heatup rate or high steam generator pressure are normal here.',
        why: 'Cooler water shrinks, so PRIMARY PRESSURE and PRESSURIZER LEVEL fall until the water warms again. One move from 10 to 30 MWe with the rods left alone would take the level under 17 %, where letdown shuts off.',
          aim: 'Two smaller load increases cool the water less than one large one.',
          control: 'Control Bank', target: 'OUTPUT 30 MWe; ΔREF between −1.5 and +5.0 °F',
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high', 'sg_press_high'], expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],   /* why these: step 4's comment */
          trend: ['tavg', 'tref', 'mwe', 'power'], window: 900, pair: ['tavg', 'tref'],
          cmd: { action: 'set_load_target', mwe: 30 }, hold: 1400, wait_hint: false,
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 30 }, p: 'load_target_mwe', op: '>=', v: 15.5,
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 30 MW',
                   wait_speed: 1, label: 'LOAD set to 30 MW' },
                 /* LAYMAN PASS 7 (2026-09-26, AGENT-DRAFTED) S-1/S-3: `b` is the TEMPERATURE row, graded on the plant,
                  * not a press. The press-only "Rods withdrawn" never ticked when the gauge stayed in its band (pass 7
                  * stage 5, 561-563 degF): conditional, as 10-11 are (ruling 2026-09-25 "Make them conditional"). */
                 { p: 'mwe_output', op: '>=', v: 29.5,   /* rc8f (2026-09-27): the tile draws OUTPUT with r0 (whole MW), so 'reach N MW' is met at its render floor N-0.5 -- the old '> N-2' ticked while the tile read N-2 or N-1 (the #749 trap). 7b (90 MW) is the exception, see there */
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 30 MW',
                   note: 'You may see an alarm here: Pressurizer Pressure Low. This is normal. One plant-minute is 6 seconds at 10×.',
                   wait_speed: 10, label: 'OUTPUT 30 MW' },
                 /* THE MIDDLE OF THE BAND, NOT ITS FLOOR (OWNER, 2026-11-03, #825: "when raising the temperature when
                  * pulling rods shouldnt the target temp be in the middle of the green zone not the edge of it?"). The
                  * tile's green band is TREF +/- 5.04 degF (3.5 x the rod controller's 0.8 degC deadband,
                  * pwr_board_wiring.js tavgBand), and TREF at 30 MW is 557 degF; the old 552 was the band's FLOOR
                  * (rc8f pass 10 S-2), so a player who pulled to the number left the plant on the edge. Graded at the
                  * whole-degree render floor of the new number, 556.5 degF (#749); the top stays 575.6 degF.
                  * Measured numbers for all four stages: Diagnostic/TUNING_LOG.md 2026-11-03-develop-b. */
                 { p: 'tavg_tref_dev_c', op: '~', v: 0.972, tol: 1.833, hold_s: 30, latch: true,   /* the climb band, see 4f */
                   hl: ['Withdraw', 'Insert'], hl_watch: ['ΔREF', 'Reactor Power'],
                   tick: 'ΔREF −1.5 to +5.0 °F for half a plant-minute',
                   note: 'If you stop here, press ⏸ (Pause), or keep tapping INSERT whenever ΔREF reads above +5.0 °F. In every stage, keep AVG COOLANT TEMPERATURE under 590 °F, because high temperature trips the reactor. You may see two alarms: Heatup Rate High, and Steam Generator Pressure High until the ATMOS DUMP opens near 1055 psi. This is normal, and they clear by themselves.',   /* critic L1: the cut can land while 4h is live */
                   wait_speed: 5, label: 'ΔREF between −1.5 and +5.0 °F for half a plant-minute' },
                 { cont: true, p: 'power_pct', op: '>', v: 28, tick: 'REACTOR POWER near 30 %', label: 'REACTOR POWER near 30 %' },
                 { cont: true, p: 'tavg_c', op: '~', v: 294.75, tol: 7.25, latch: true,   /* latched 2026-12-23: a player who pauses on the lit card warms past 576 °F, and Continue went dark */
                   tick: 'AVG COOLANT TEMPERATURE between 550 and 576 °F', label: 'AVG COOLANT TEMPERATURE still between 550 and 576 °F' }],
          hl: ['Load Setpoint', 'Withdraw', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power', 'ΔREF'] },
        { text: 'Raise the load to 50 MW. ΔREF falls again, to between −11 and −26 °F, then comes back.',
          do: [{ t: 'The TURBINE-GENERATOR card reads TRIP. Press LATCH.', rows: [1, 2, 3, 4], fix: true, when: [{ p: 'turbine_tripped', op: '>', v: 0 }, { p: 'scrammed', op: '<', v: 1 }] },
               { t: 'Type 50 in LOAD and press Enter.', rows: [0, 1, 2, 3, 4], until: { p: 'load_cmd_mwe', op: '~', v: 50, tol: 0.5 } },
               { t: 'If ΔREF is below −1.5 and no longer falling, tap WITHDRAW.', deg: 0, turn: true, rows: [1, 2, 3, 4], when: [{ p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'load_cmd_mwe', op: '~', v: 50, tol: 0.5 }], line: 'Tap WITHDRAW once for each degree ΔREF is below 0, at most 8. Wait a plant-minute.' },
               { t: 'If ΔREF is above +5.0 with OUTPUT steady, tap INSERT.', deg: 0, rows: [1, 2, 3, 4], when: [{ p: 'tavg_tref_dev_c', op: '>', v: 2.805 }, { p: 'load_walk_mwe', op: '<', v: 0.5 }, { p: 'turbine_tripped', op: '<', v: 1 }], line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'Tap once for each degree from 0, at most 8. If neither is true, leave the rods alone.', wait_s: 60, rows: [1, 2, 3, 4], pace: true },
               { t: 'LETDOWN reads ISOLATED with PRESSURIZER LEVEL above 20 %. Press OPEN on its card.', line: 'LETDOWN reads ISOLATED, PRESSURIZER LEVEL above 20 %. Press OPEN.', rows: [1, 2, 3, 4], fix: true, when: [{ p: 'letdown_open_lit', op: '<', v: 0.5 }, { p: 'pzr_level_pct', op: '>', v: 20.5 }] }],
          rules: 'Once LOAD reads 50:',
          alarm: 'Alarms for low pressurizer pressure, high heatup rate or high steam generator pressure are normal here.',
        why: 'Cold water shrinks, so PRIMARY PRESSURE falls in each stage until the rods warm the water again. Xenon starts building up now. It is a gas the reaction makes, and it absorbs neutrons. Boron makes up for it over hours, and rods over minutes.',
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high', 'sg_press_high'], control: 'Control Bank', target: 'OUTPUT 50 MWe; ΔREF between −1.5 and +5.0 °F',
          cmd: { action: 'set_load_target', mwe: 50 }, hold: 900, wait_hint: false,
          /* rc8f layman pass 10 S-1 (2026-09-27): MEASURED raised inside this leg's stages -- the layman's route at the end of step 5 (warpInfo 'Dropped to real time -- new alarm: Control Rods -- Approaching Insertion Limit', bank 238-253, the power-dependent limit catching the boron-held bank), the typical and chained routes in step 6 (rod_limit_approach + rod_limit at 564.3 / 554.4 degF). The note explains it; the clock no longer drops on it. */
          /* + pzr_pressure_low (OWNER, 2026-11-03, #825: "mode 3-1 steps 5, 6 it keeps dropping out of warp from alarms").
           * MEASURED, routes harness, low_power seed 42, the literal ordered player (no pull until 5b is live, i.e. OUTPUT
           * at 50 MW): `pzr_pressure_low` clear -> active at 2148 psia / 547.7 degF inside this step, with
           * rod_limit_approach -- LOAD draws the coolant down, the water shrinks and pressurizer pressure follows
           * (setpoint 14.82 MPa, 2149.5 psia). It is this step's own evolution, the 5b note names it, and it clears
           * when the pull brings the temperature back. */
          /* #870 (2026-12-09): the two rod-limit alarms left this list with the boron plan -- the bank runs 550-600 here, MEASURED on no route; one now is a real deviation */
          expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],   /* heatup_rate_high: #870, MEASURED on the chain at 565 degF as the pulls warm the water back */
          /* replay_then (the fixed stage pull) retired 2026-12-14-develop-l: the replay reads this card's ΔREF rule (procedures_harness cardTrim) */
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 50 },
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 50 MW',
                   wait_speed: 1, label: 'LOAD set to 50 MW' },
                 { p: 'mwe_output', op: '>=', v: 49.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 50 MW',
                   note: 'ΔREF falls because the target temperature rises with the turbine\'s load. With the clock running and no one at the rods, the reactor can trip.',   /* MEASURED 2026-12-23: left alone after LOAD 50, the plant trips 30 plant-minutes later on pressurizer level high with 30 steps in, 84 on steam generator level low with the rods where step 5 left them (seeds 42 7 123) */
                   // layman chain pass 2 S-2 (2026-10-15): the next line is dark on this ordered step, so the old note read as "wait for it"; 136 wall-s lost at 1x. Pulls before 5b ticks were the authored intent (38558766's parent: "without waiting for OUTPUT")
                   wait_speed: 10, label: 'OUTPUT 50 MW' },
                 { p: 'tavg_tref_dev_c', op: '~', v: 0.972, tol: 1.833, hold_s: 30, latch: true,   /* the climb band, see 4f */
                   hl: ['Withdraw', 'Insert'], hl_watch: ['ΔREF', 'Reactor Power'],
                   tick: 'ΔREF −1.5 to +5.0 °F for half a plant-minute',
                   /* 2026-12-21 (cautions sweep): Pressurizer Level Below Program (pzr_level_dev_low, caution) lit unnamed while this row was
                    * live. MEASURED (seed 42): typical ON at +381 s, 2230 psia / 565.8 °F / 53.5 % power, OFF 2 s later; 15 mistake routes
                    * the same or ON +428-436 s for 2 s; late_pull_7 4 s, cold_late_5 161 s; NOT lit on the main chain (hence "can"). The 2 s is the global alarm_min_on_s
                    * holding a noise touch (deviation -7.4 to -9.5 vs the -10 setpoint), so the note gives no duration. */
                   note: 'If letdown stays shut, the warming water fills the pressurizer and trips the reactor. If you stay, tap INSERT whenever ΔREF reads above +5.0 °F. You may see three alarms: Pressurizer Pressure Low as the turbine draws more steam and cools the water, Heatup Rate High as the water warms back up, and Steam Generator Pressure High if the water is still warm from the last LOAD increase. This is normal, and each one clears by itself.',
                   wait_speed: 5, label: 'ΔREF between −1.5 and +5.0 °F for half a plant-minute' },
                 { cont: true, p: 'power_pct', op: '>', v: 47, tick: 'REACTOR POWER near 50 %', label: 'REACTOR POWER near 50 %' },
                 { cont: true, p: 'tavg_c', op: '~', v: 297, tol: 9, latch: true, tick: 'AVG COOLANT TEMPERATURE between 550 and 583 °F', label: 'AVG COOLANT TEMPERATURE still between 550 and 583 °F' }],
          hl: ['Load Setpoint', 'Withdraw', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power', 'ΔREF'] },
        { text: 'Lower the boron first, then raise the load to 75 MW.',
          do: [{ t: 'The TURBINE-GENERATOR card reads TRIP. Press LATCH.', rows: [2, 3, 4, 5], fix: true, when: [{ p: 'turbine_tripped', op: '>', v: 0 }, { p: 'scrammed', op: '<', v: 1 }] },
               { t: 'Wait for BORON CHEM to read 885 ppm or below, or ΔREF above +5.0 °F.', rows: [0] },
               { t: 'Type 75 in LOAD and press Enter.', rows: [1, 2, 3, 4, 5], until: { p: 'load_cmd_mwe', op: '~', v: 75, tol: 0.5 } },
               { t: 'If ΔREF is below −1.5 and no longer falling, tap WITHDRAW.', deg: 0, turn: true, rows: [2, 3, 4, 5], when: [{ p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'load_cmd_mwe', op: '~', v: 75, tol: 0.5 }], line: 'Tap WITHDRAW once for each degree ΔREF is below 0, at most 8. Wait a plant-minute.' },
               { t: 'If ΔREF is above +5.0 with OUTPUT steady, tap INSERT.', deg: 0, rows: [2, 3, 4, 5], when: [{ p: 'tavg_tref_dev_c', op: '>', v: 2.805 }, { p: 'load_walk_mwe', op: '<', v: 0.5 }, { p: 'turbine_tripped', op: '<', v: 1 }], line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'Tap once for each degree from 0, at most 8. If neither is true, leave the rods alone.', wait_s: 60, rows: [2, 3, 4, 5], pace: true },
               { t: 'LETDOWN reads ISOLATED with PRESSURIZER LEVEL above 20 %. Press OPEN on its card.', line: 'LETDOWN reads ISOLATED, PRESSURIZER LEVEL above 20 %. Press OPEN.', rows: [0, 2, 3, 4, 5], fix: true, when: [{ p: 'letdown_open_lit', op: '<', v: 0.5 }, { p: 'pzr_level_pct', op: '>', v: 20.5 }] }],
          rules: 'Once LOAD reads 75:',
          alarm: 'Alarms for low pressurizer pressure, high heatup rate, coolant temperature below program or pressurizer level below program are normal here.',
        why: 'The rods can go no higher than 627 steps, and the rest of the power increase uses about 50 more. Falling boron strengthens the reaction, so the rods can stay lower and keep travel to use later.',
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high', 'tavg_dev_low', 'pzr_level_dev_low'], aim: 'Lower boron now means the rods do not run out of travel later.',
          control: 'Control Bank', target: 'OUTPUT 75 MWe; ΔREF between −1.5 and +5.0 °F',
          cmd: { action: 'set_load_target', mwe: 75 }, hold: 1400, wait_hint: false,
          wait_first: true,   // 6a is up to about 15 plant-minutes of dilution BEFORE the LOAD press (#944 MEASURED 1.2-15.2): held at 1x without this
          /* rc8f layman pass 10 S-1 (2026-09-27): MEASURED raised inside this leg's stages -- the layman's route at the end of step 5 (warpInfo 'Dropped to real time -- new alarm: Control Rods -- Approaching Insertion Limit', bank 238-253, the power-dependent limit catching the boron-held bank), the typical and chained routes in step 6 (rod_limit_approach + rod_limit at 564.3 / 554.4 degF). The note explains it; the clock no longer drops on it. */
          /* + pzr_pressure_low (#825, as step 5). MEASURED, routes harness seed 42, `overpull_60` (the 60-step stage-4 pull
           * the card warns against): clear -> active at 2150 psia / 565.5 degF inside this step, with both rod-limit alarms;
           * the same LOAD-driven shrink as step 5, and it clears as the pull restores the temperature. */
          /* #870 (2026-12-09): the two rod-limit alarms left this list with the boron plan -- the bank runs 550-600 here, MEASURED on no route; one now is a real deviation */
          expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],
          /* replay_then (the fixed stage pull) retired 2026-12-14-develop-l: the replay reads this card's ΔREF rule (procedures_harness cardTrim) */
          accs_ordered: true,
          accs: [/* #870 the first boron hold (see stage 4's sibling at 90 MWe for the source). MEASURED, menu route,
                  * no hold: bank 602 at 75 MWe with boron 889 ppm, 612 at 90 MWe with 874, pinned on 627 on the chain. */
                 { p: 'boron_ppm', op: '<', v: 885.5,
                   /* 2026-12-23 (critic round 1): 5c can tick while the water still warms. A player who reads for 8 s then sat here at 10× to ΔREF +20 to
                    * +23 °F, dump 53 to 100 % open (MEASURED, 10 of 15 rides). The heat is what LOAD 75 needs, so ΔREF above +5.0 (the tile's 5.1) lets
                    * them go on: peak +11 to +12 °F, dump shut. */
                   overtaken: { p: 'tavg_tref_dev_c', op: '>=', v: 2.806, label: 'ΔREF is above +5.0 °F, so the water is warm enough for the next LOAD increase' },   /* "885" as BORON CHEM draws it, [884.5, 885.5) */
                   hl_watch: ['Boron Concentration', 'ΔREF'],
                   tick: 'BORON CHEM 885 ppm or below',   /* develop-l: 'Up to about 15 plant-minutes' cut (reviewer M2): on the ΔREF card 6a is met on entry on every route (MEASURED, replay 0 s; raise_no_6a_insert retired) */   /* #944: MEASURED 6a ticks 1.2-15.2 plant-min (typical 11.7) and 0-12 sets (typical 8), routes following the INSERT rule; the old '12 to 16' and '4 to 11' held on no route that did */
                   note: 'The falling boron warms the water, and the next LOAD increase uses that heat. If letdown stays shut, the warming water fills the pressurizer and trips the reactor.',
                   wait_speed: 10, label: 'BORON CHEM 885 ppm or below' },
                 { cmd: { action: 'set_load_target', mwe: 75 },
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 75 MW',
                   wait_speed: 1, label: 'LOAD set to 75 MW' },
                 { p: 'mwe_output', op: '>=', v: 74.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 75 MW',
                   /* #825 layman S-1, MEASURED: the slow-climb chain carries the alarm in from step 5 and it clears 2.5 plant-min in at 566.5 degF;
                    * the layman's lit at 72 MW and cleared on the pulls; the typical route never lights it here (low 2185 psia against 2149.5) */
                   note: 'You may see four alarms here: Pressurizer Pressure Low as the turbine draws more steam and cools the water, Coolant Temperature Below Program when ΔREF falls to −20 °F, then Heatup Rate High and Pressurizer Level Below Program as the water warms back up. This is normal, and they clear by themselves.',
                   wait_speed: 10, label: 'OUTPUT 75 MW' },
                 { p: 'tavg_tref_dev_c', op: '~', v: 0.972, tol: 1.833, hold_s: 30, latch: true,   /* the climb band, see 4f */
                   hl: ['Withdraw', 'Insert'], hl_watch: ['ΔREF', 'Reactor Power'],
                   tick: 'ΔREF −1.5 to +5.0 °F for half a plant-minute',
                   note: 'If you stop here, press ⏸ (Pause). If you leave the clock running, tap INSERT whenever ΔREF reads above +5.0 °F.',
                   wait_speed: 5, label: 'ΔREF between −1.5 and +5.0 °F for half a plant-minute' },
                 { cont: true, p: 'power_pct', op: '>', v: 70, tick: 'REACTOR POWER near 75 %', label: 'REACTOR POWER near 75 %' },
                 { cont: true, p: 'tavg_c', op: '~', v: 300, tol: 7.5, latch: true,   /* latched 2026-12-23 (critic round 2), as steps 4 and 5: Continue went dark after 146 to 168 s of reading, 4 of 4 seeds after the startup */
                   tick: 'AVG COOLANT TEMPERATURE between 559 and 585 °F', label: 'AVG COOLANT TEMPERATURE still between 558 and 585 °F' }],
          hl: ['Load Setpoint', 'Withdraw', 'Insert'], hl_watch: ['ΔREF', 'Boron Concentration', 'Control Rod Position', 'Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power'] },
        { text: 'Raise the load to 90 MW. ΔREF falls to about −20 °F, then comes back.',
          do: [{ t: 'The TURBINE-GENERATOR card reads TRIP. Press LATCH.', rows: [1, 2, 3], fix: true, when: [{ p: 'turbine_tripped', op: '>', v: 0 }, { p: 'scrammed', op: '<', v: 1 }] },
               { t: 'LOAD reads below 90 and the water is too hot. Hold INSERT until ΔREF reads below +5.0 °F.', rows: [1, 2, 3], fix: true, when: [{ p: 'load_cmd_mwe', op: '<', v: 89.5 }, { p: 'tavg_tref_dev_c', op: '>', v: 2.805 }] },   /* the turbine runback, or a wrong number typed; the next action then asks for LOAD 90 */
               { t: 'Type 90 in LOAD and press Enter.', rows: [0, 1, 2, 3], until: { p: 'load_cmd_mwe', op: '~', v: 90, tol: 0.5 } },
               { t: 'If ΔREF is below −1.5 and no longer falling, tap WITHDRAW.', deg: 0, turn: true, rows: [1, 2, 3], when: [{ p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'load_cmd_mwe', op: '~', v: 90, tol: 0.5 }], line: 'Tap WITHDRAW once for each degree ΔREF is below 0, at most 8. Wait a plant-minute.' },
               { t: 'If ΔREF is above +5.0 with OUTPUT steady, tap INSERT.', deg: 0, rows: [1, 2, 3], when: [{ p: 'tavg_tref_dev_c', op: '>', v: 2.805 }, { p: 'load_walk_mwe', op: '<', v: 0.5 }, { p: 'turbine_tripped', op: '<', v: 1 }], line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'Tap once for each degree from 0, at most 8. If neither is true, leave the rods alone.', wait_s: 60, rows: [1, 2, 3], pace: true }],
          rules: 'Once LOAD reads 90:',
          alarm: 'Alarms for low pressurizer pressure or high heatup rate are normal here.',
        why: 'Above 103 % power the plant stops the rods from withdrawing. At 115 % it trips the reactor. A LOAD of 100 MWe puts REACTOR POWER near 101 %, so you do the withdrawing before that.',
          aim: 'The rods stop withdrawing at 103 % REACTOR POWER, so do most of the withdrawing here, below that.',
          control: 'Control Bank', target: 'OUTPUT 90 MWe; ΔREF between −1.5 and +5.0 °F',
          /* layman 2026-12-22: it dropped the clock unannounced. MEASURED, a literal reader tapping every 60 / 65 / 75 / 90 s: lit in this step
           * on 3 / 4 / 6 / 6 of 6 runs; `tavg_dev_low` in step 6 on 0 / 0 / 6 / 6. */
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high'], expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],
          cmd: { action: 'set_load_target', mwe: 90 }, hold: 600, wait_hint: false,
          /* replay_then (the fixed stage pull) retired 2026-12-14-develop-l: the replay reads this card's ΔREF rule (procedures_harness cardTrim) */
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 90 },
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 90 MW',
                   wait_speed: 1, label: 'LOAD set to 90 MW' },
                 { p: 'mwe_output', op: '>=', v: 89.5,   /* WAS > 86, NOT moved to the 89.5 render floor (rc8f, 2026-09-27): MEASURED at 89.5, latched or not, run_walkthrough_routes band_floor lit Continue 3.0 s at 22.7 min then dropped it (the later OUTPUT tick lands inside the AVG COOLANT TEMPERATURE sag). Open -- TUNING_LOG 2026-09-27-develop-b */
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 90 MW',
                   note: 'You may see two alarms here: Pressurizer Pressure Low as the water cools and shrinks, and Heatup Rate High as it warms back up. This is normal, and they clear by themselves.',
                   wait_speed: 10, label: 'OUTPUT 90 MW' },
                 { p: 'tavg_tref_dev_c', op: '~', v: 0.972, tol: 1.833, hold_s: 30, latch: true,   /* the climb band, see 4f */
                   hl: ['Withdraw', 'Insert'], hl_watch: ['ΔREF', 'Reactor Power'],
                   tick: 'ΔREF −1.5 to +5.0 °F for half a plant-minute',
                   note: 'If LOAD changes by itself, the plant lowered it because the water was too hot.',
                   wait_speed: 5, label: 'ΔREF between −1.5 and +5.0 °F for half a plant-minute' },
                 { cont: true, p: 'tavg_c', op: '~', v: 301.5, tol: 6, latch: true,   /* latched 2026-12-23: from the menu, seed 42, Continue went dark after 881 s. The water stays under 587 °F here, so 7c needs no stop line */
                   tick: 'AVG COOLANT TEMPERATURE between 564 and 585 °F', label: 'AVG COOLANT TEMPERATURE still between 564 and 585 °F' }],
          /* + `Insert` (#735): this step's note carries a contingency — "If LOAD changes by itself,
           * the plant ran the turbine back because the coolant was too hot. Hold INSERT until AVG
           * COOLANT TEMPERATURE is back in its band" — and `hl` offered no INSERT target. */
          hl: ['Load Setpoint', 'Withdraw', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power', 'ΔREF'] },
        /* #931 (OWNER RULING, 2026-12-10, "Yes" to "warm the plant before the last load increase and finish mid-band, leaving the 103% limit
         * alone"). The old card pulled at 100 MWe, where fission reads about 101.5 % and a pull's prompt jump touches the 103 % stop: MEASURED,
         * 3, 5 and 10 step pulls all moved 2-3 steps. At 95 MWe every 5-step pull completes (peak 100.2 %), and the last 5 MWe takes about
         * 5 degF back: 586 in, 581 to 583 out ten plant-minutes later. Numbers and the 90 MWe alternative: TUNING_LOG, #931. */
        { text: 'Raise the load to 100 MW. First warm the water to ΔREF +7.0 °F: the last 5 MW cools it.',
          do: [{ t: 'The water is above 588 °F, too hot. Tap INSERT 3 times.', n: -3, wait_s: 60, rows: [1, 2, 3, 4, 5], fix: true, when: { p: 'tavg_c', op: '>', v: 309.167 }, line: 'The water is above 588 °F, too hot. Tap INSERT 3 times, then wait a plant-minute.' },
               { t: 'Type 95 in LOAD and press Enter.', rows: [0, 1, 2], until: { p: 'load_cmd_mwe', op: '~', v: 95, tol: 0.5 } },
               { t: 'Wait for BORON CHEM to read 860 ppm or below, or ΔREF +7.0 °F or more.', rows: [1] },
               { t: 'Tap WITHDRAW once for each degree ΔREF is below +7.0, at most 8. Repeat until ΔREF reads +7.0 °F.', deg: 7, wait_s: 60, rows: [2], line: 'Tap WITHDRAW once for each degree ΔREF is below +7.0, at most 8. Wait a plant-minute.' },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 20 and press Enter.', rows: [2], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 20 and press Enter.' },
               { t: 'The rods are at 619, near the top. Lower the BORON number by 20 ppm, once.', rows: [2], fix: true, when: { p: 'control_bank_steps', op: '>=', v: 618.5 }, line: 'Rods at 619: lower BORON by 20 ppm once, then wait up to 40 plant-minutes.' },
               { t: 'Then wait up to 40 plant-minutes for ΔREF to rise.', rows: [2], fix: true, when: { p: 'control_bank_steps', op: '>=', v: 618.5 } },
               { t: 'Then type 100 in LOAD and press Enter.', rows: [3, 4, 5], until: { p: 'load_cmd_mwe', op: '~', v: 100, tol: 0.5 } },
               { t: 'Wait for OUTPUT to read 100 MW.', rows: [5] },
               { t: 'The rods are above 619. At 100 MW, tap INSERT until CONTROL ROD POSITION is 619.', rows: [6], fix: true, when: { p: 'control_bank_steps', op: '>=', v: 619.5 } }],
          alarm: 'An alarm for low pressurizer pressure is normal here.',
        why: 'At full load the rods stop withdrawing at 103 % power, so you withdraw them at 95 MWe instead. The last 5 MWe cools the water about 5 °F, to near 580 °F, the target temperature at full power.',
          aim: 'If the water is warm enough first, you do not need to withdraw rods at full load.',
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high'], expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],   /* heatup_rate_high: MEASURED at 590 degF on the 95 MWe pulls. pzr_pressure_low: MEASURED 2026-12-23 here on 7 of 14 rides of the reading player after the startup (lowest 2090 psia) */
          control: 'Control Bank', target: 'OUTPUT 100 MWe; AVG COOLANT TEMPERATURE near 580 °F',
          cmd: { action: 'set_load_target', mwe: 100 }, hold: 1200, wait_hint: false,
          /* replay_then (the fixed stage pull) retired 2026-12-14-develop-l: the replay reads this card's ΔREF rule (procedures_harness cardTrim) */
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 95 },
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 95 MW',
                   wait_speed: 1, label: 'LOAD set to 95 MW' },
                 /* the dilution has to be in before the warm-up is judged: what is left of it lands on the plant afterwards */
                 { p: 'boron_ppm', op: '<', v: 860.5, overtaken: { p: 'tavg_tref_dev_c', op: '>=', v: 3.861, label: 'ΔREF already reads +7.0 °F, so the water is warm enough for the last LOAD increase' },   /* "860" as BORON CHEM draws it */
                   hl_watch: ['Boron Concentration'],
                   tick: 'BORON CHEM 860 ppm or below',
                   wait_speed: 10, label: 'BORON CHEM 860 ppm or below' },
                 { p: 'tavg_tref_dev_c', op: '>=', v: 3.861,   /* +7.0 degF on ΔREF at LOAD 95 MW, its render floor; the warm point was AVG COOLANT TEMPERATURE 586 degF = ΔREF +7.06 degF against TREF 578.4 degF at 95 MW (pwr2_dumpctl.tref) */
                   /* the player who took LOAD straight to 100: pulls at full load are what this row exists to avoid, so step 9 recovers it */
                   overtaken: { p: 'load_target_mwe', op: '>=', v: 97.5, label: 'LOAD was already raised to 100 MW; step 10 checks the temperature' },
                   hl: ['Withdraw'], hl_watch: ['ΔREF', 'Control Rod Position'],
                   /* #963 S-5: the note's "Keep ... under 590 °F" is step 4i's ruled caution (2026-09-24, "Relax the caution"), repeated where the
                    * climb runs closest: MEASURED step-8 peak 585.5-585.8 degF on the typical route (seeds 42/7/123/1/2) and the cold and
                    * literal routes. 590 is no setpoint: the nearest protection is overtemperature delta-T (pwr2_protection.js OTDT, Ginna
                    * UFSAR Table 15.0-7: sp = 1.30 - 0.0185/degF above T' 580.1 degF), whose rod stop and turbine runback sit 3 % under
                    * the trip. MEASURED 2026-12-19 (full stack, hot_full_power, boron dilution at 2235 psi): HI TAVG lights first at
                    * 593.2 degF; rod stop + runback at 594.4-594.9 degF (100 %), 597.3 (95 %); OTDT trip at 600.1-601.2 degF on the
                    * runback's falling power. Margins over 590: +3.2 alarm, +4.4 rod stop, +10.1 trip (TUNING_LOG 2026-12-19-develop-e). */
                   tick: 'ΔREF +7.0 °F or more',
                   note: 'Keep AVG COOLANT TEMPERATURE under 590 °F. If the rods reach 619, lower the boron instead of tapping WITHDRAW, and wait at 10×. Lower the target another 20 ppm only if ΔREF is still short after the wait. You may see two alarms: Pressurizer Pressure Low because the LOAD increase cooled the water, and Heatup Rate High as your WITHDRAW taps warm it. This is normal. GOVERNOR shows how far the turbine\'s steam valves are open. If it reads 100 % and OUTPUT is short of LOAD, the water is too cool to carry the load, and this warm-up brings OUTPUT up.',
                   wait_speed: 5, label: 'ΔREF +7.0 °F or more' },
                 /* #873: after the warm-up, not before it. A plant xenon has cooled cannot reach 95 MW until it is warmed: the
                  * GOVERNOR goes to 100 % and OUTPUT stops short (dawdle_8 MEASURED 50.9 MWe at 473.6 degF, stranded on this row
                  * when it came first, because the pulls belong to the row above) */
                 { p: 'mwe_output', op: '>=', v: 94.5,
                   /* the player who took LOAD to 100 skipped the warm-up (its row overtaken): a cool plant stops short here too */
                   overtaken: { p: 'governor_valve_pct', op: '>=', v: 99, live: true, label: 'GOVERNOR is at 100 % and OUTPUT is short of the load: the water is too cool. Step 10 warms it.' },
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 95 MW',
                   wait_speed: 10, label: 'OUTPUT 95 MW' },
                 { cmd: { action: 'set_load_target', mwe: 100 }, p: 'load_target_mwe', op: '>=', v: 97.5,
                   hl: ['Load Setpoint'],
                   tick: 'LOAD set to 100 MW',
                   wait_speed: 1, label: 'LOAD set to 100 MW' },
                 { p: 'mwe_output', op: '>=', v: 99.5,
                   /* #873: a cool plant at LOAD 100 stops short with the valves wide open (cool_landing MEASURED 96.5 MWe at
                    * 568.1 degF). Graded on the GOVERNOR instrument (0.3 noise, clipped at 100): pinned it reads 99.53-100
                    * (MEASURED, 10 samples), so 99. `live`: the relief holds only while the governor still reads it -- an
                    * earlier pinned spell in the step must not skip the row on a plant since warmed (review H3, past_619).
                    * A plant making its load ticks this row as itself first. Step 9's note is the way back. */
                   overtaken: { p: 'governor_valve_pct', op: '>=', v: 99, live: true, label: 'GOVERNOR is at 100 % and OUTPUT is short of 100 MW: the water is too cool. Step 10 warms it.' },
                   hl_watch: ['Generator Output', 'Tavg'],
                   tick: 'OUTPUT 100 MW',
                   wait_speed: 10, label: 'OUTPUT 100 MW' },
                 /* #870: was `< 600`, which the ruled full-power point (606) fails. The ceiling is C-11, the bank D
                  * withdrawal stop, "demanded bank D position > 223 steps" (WTSM 8.1 §8.1.7.3, ML11223A252) = BOU 619. */
                 { p: 'control_bank_steps', op: '<', v: 620,
                   hl_watch: ['Control Rod Position'],
                   tick: 'CONTROL ROD POSITION 619 or below', keep: true,
                   label: 'CONTROL ROD POSITION 619 or below' }],
          hl: ['Load Setpoint', 'Rod Speed — Normal', 'Withdraw'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Boron Concentration', 'Control Rod Position', 'ΔREF'] },
        /* #931: was 'Confirm full power, with the boron dilution done.', with a pull to 577 degF at 100 MWe that the 103 % rod stop cut
         * (9c). The boron wait moved to step 8. The leg now ends on the settled temperature. */
        { text: 'Stay at full power for 5 plant-minutes. Keep ΔREF near zero.',
          do: [{ t: 'Check REACTOR POWER reads near 100 % and OUTPUT 100 MW.', rows: [0, 1] },
               { t: 'If ΔREF is below −1.5, tap WITHDRAW.', deg: 0, rows: [0, 1, 2], when: [{ p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'power_pct', op: '<=', v: 100.55 }], line: 'Tap WITHDRAW once for each degree ΔREF is below 0, at most 8. Wait a plant-minute.' },
               { t: 'If ΔREF is below −1.5 and REACTOR POWER above 100.5 %, tap WITHDRAW once only.', n: 1, wait_s: 60, rows: [0, 1, 2], pace: false, when: [{ p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'power_pct', op: '>', v: 100.55 }], line: 'ΔREF is low, but power is above 100.5 %. Tap WITHDRAW once, then wait a plant-minute.' },
               { t: 'If ΔREF is above +1.5, tap INSERT.', deg: 0, rows: [0, 1, 2], when: { p: 'tavg_tref_dev_c', op: '>', v: 0.861 }, line: 'Tap INSERT once for each degree ΔREF is above 0, at most 8. Wait a plant-minute.' },
               { t: 'Tap once for each degree from 0, at most 8. If none is true, leave the rods alone.', wait_s: 60, rows: [0, 1, 2], pace: true },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 20 and press Enter.', rows: [0, 1, 2], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 20 and press Enter.' },
               { t: 'LOAD reads below 100. Type 100 in LOAD and press Enter.', rows: [0, 1, 2], fix: true, when: [{ p: 'load_cmd_mwe', op: '>=', v: 97.5 }, { p: 'load_cmd_mwe', op: '<', v: 99.5 }] },
               { t: 'The rods are at 619 and ΔREF is below −1.5 °F. Type 95 in LOAD and press Enter.', rows: [0, 1, 2], fix: true, when: [{ p: 'control_bank_steps', op: '>=', v: 618.5 }, { p: 'tavg_tref_dev_c', op: '<', v: -0.861 }, { p: 'load_cmd_mwe', op: '>=', v: 97.5 }] },
               { t: 'The rods are at 619, near the top. Lower the BORON number by 20 ppm, once.', rows: [0, 1, 2], fix: true, line: 'Rods at 619: lower BORON by 20 ppm once, then wait up to 40 plant-minutes.', when: [{ p: 'control_bank_steps', op: '>=', v: 618.5 }, { p: 'load_cmd_mwe', op: '<', v: 97.5 }, { p: 'tavg_tref_dev_c', op: '<', v: 3.861 }] },
               { t: 'Then wait up to 40 plant-minutes for ΔREF to rise.', rows: [0, 1, 2], fix: true, when: [{ p: 'control_bank_steps', op: '>=', v: 618.5 }, { p: 'load_cmd_mwe', op: '<', v: 97.5 }, { p: 'tavg_tref_dev_c', op: '<', v: 3.861 }] },
               { t: 'LOAD reads 95. Tap WITHDRAW once for each degree ΔREF is below +7.0, at most 8.', line: 'Tap WITHDRAW once for each degree ΔREF is below +7.0, at most 8. Wait a plant-minute.', rows: [0, 1, 2], fix: true, when: [{ p: 'control_bank_steps', op: '<', v: 618.5 }, { p: 'load_cmd_mwe', op: '<', v: 97.5 }, { p: 'tavg_tref_dev_c', op: '<', v: 3.861 }] },
               { t: 'ΔREF has reached +7.0 °F. Type 100 in LOAD and press Enter.', rows: [0, 1, 2], fix: true, when: [{ p: 'load_cmd_mwe', op: '<', v: 97.5 }, { p: 'tavg_tref_dev_c', op: '>=', v: 3.861 }] }],   /* the BORON line MEASURED 2026-12-24, route past_619: without it the rods sit at 627 and ΔREF falls to −51 °F */
          rules: 'Meanwhile:',
        why: 'REACTOR POWER reads near 101 % because it counts only fission, the splitting of atoms. What is left after fission also gives off heat, called decay heat. That has not built up yet, so fission makes up the difference.',
          aim: 'You are finished when ΔREF stays in its range at full load.',
          control: 'Control Bank', target: 'OUTPUT 100 MWe; ΔREF within ±1.5 °F, held 5 plant-minutes',
          /* 2026-12-23 (lane/raise4): the last 5 MWe cools the water 585 -> 580 °F and pressure dips to 2149-2193 psia against the alarm's 2149.5; undeclared,
           * the alarm dropped the clock to 1x and the step took 274 to 284 s of real time instead of 65. MEASURED lit on 3 of 14 chained and 1 of 8 menu rides of
           * the reading player. Plant response, not the pressurizer rework: the plant before it dips to 2171-2202 on the same rides (TUNING_LOG 2026-12-23-develop-s). */
          predicts_alarms: ['pzr_pressure_low'], expect_alarms: ['pzr_pressure_low'],
          note: 'This walkthrough ends here. The plant will cool as xenon builds up, and diluting the boron makes up for it.',
          hold: 720,
          wait_speed: 5, speed_text: true,
          accs_ordered: true,   /* 9b waits for 100 MW again after its own drop to 95, where the reading passes its edge and un-ticked */
          accs: [{ p: 'power_pct', op: '>', v: 96,
                   hl_watch: ['Reactor Power', 'Generator Output'],
                   tick: 'REACTOR POWER near 100 %',   /* #944 layman: was '100 to 103 %'. MEASURED at the tick on the 19 completing routes 96.1-100.0 % (typical 98.9), at the leg's end 98.1-101.5 %; the grade (> 96) is unchanged */
                   label: 'REACTOR POWER near 100 %' },
                 { cont: true, p: 'mwe_output', op: '~', v: 100, tol: 1, tick: 'OUTPUT near 100 MW', label: 'OUTPUT 100 MW' },   /* `~`, so it re-grades: a `>=` latched on entry and the drop to 95 finished the leg there (critic M-1). 1: the tile's 99 to 101, past the reading's noise (99.3 to 100.5 MW at the ticks of the routes) */
                 { p: 'tavg_tref_dev_c', op: '~', v: 0, tol: 0.861, hold_s: 300, latch: true,   /* 2026-12-14-develop-l, OWNER RULING row 5 ("5. Yes"): the band on the ROD CONTROL card's ΔREF readout (Tavg minus its program, `instruments.tavg_tref_dev`), tol = every reading the tile draws as -1.5..+1.5 degF (one decimal, the #749 render floor) */
                   hl: ['Insert', 'Withdraw'], hl_watch: ['ΔREF'],
                   /* #963 critic round 1 M-1, the #931 rod stop: at full load REACTOR POWER reads 101.4-101.6 % (fission only, no decay
                    * heat yet) and a 2-tap set met the 103 % power-range rod stop (pwr2_protection.js pr_frac 1.03; Ginna UFSAR ch7
                    * ML20339A027 "one-out-of-four high nuclear flux of 103%") on 2/15 seeds -- asked 2, got 1. One tap a set above 101 %.
                    * 100.5 since 2026-12-23: the tile wanders about its value, and one read at or under 101.0 over a true 101.5 still cost a tap (chained,
                    * seed 42). MEASURED chained at 100.5, seeds 42, 4, 2, 7: none cut, the step takes 5.3 to 7.3 plant-min as before. */
                   tick: 'ΔREF within ±1.5 °F for 5 plant-minutes',
                   note: 'The rods stop withdrawing at 103 % REACTOR POWER. If a tap does nothing, wait a plant-minute and tap again. You may see an alarm: Pressurizer Pressure Low, because the last LOAD increase cooled the water. This is normal.',
                   label: 'ΔREF held within ±1.5 °F for 5 plant-minutes' }],
          hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Reactor Power', 'Generator Output', 'Tavg', 'ΔREF'] },
        /* STEPS 10-12 REMOVED 2026-09-26 (workbench-e) *(OWNER DIRECTIVE, 2026-09-26: "I don't think
         * dealing with xenon should be a part of these walkthroughs. That's for a different
         * walkthrough."; then OWNER RULING, same day, selected option "C" — option text, not verbatim:
         * replace steps 10-12 with one closing no-action note, keep the explanation-only xenon
         * mentions)*. Supersedes the 2026-09-25 "Make them conditional" ruling on 10-11. The rod
         * give-back, the first boron dose and the full-power hold went; step 9's Note carries the
         * closing sentence. Step 12's rows were already graded earlier: OUTPUT 100 MW (9a), the bank
         * off its top stop (8d), the temperature (8b 573-583 °F, 9c 563-592 °F). The removed text is
         * in git history and in `Blueprint/walkthrough_steps/03_raise_power.md`'s records. */
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'The plant is at full power with almost no xenon. If you followed the suggested speeds, BORON CHEM reads near 855 ppm and CONTROL ROD POSITION about 600 of 627, where a plant runs at full power. A long pause on the way leaves the boron lower. Over the next two plant-days xenon builds up and cools the plant at the same power, and diluting the boron keeps it warm. To come back down, start with Shutdown Part 1, the load rampdown.',
    },
    {
      /* HOLD FULL POWER (#932) *(OWNER, 2026-12-10: "Do the hold full power walkthrough.")*. Starts where pwr_raise_power ends.
       * Step file, measurements and the dose rule's derivation: Blueprint/walkthrough_steps/03b_hold_power.md. */
      id: 'pwr_hold_power', category: 'power', manual_ref: 'PWR-N09', next: 'pwr_lower_power',
      title: 'Mode 1, At Power — hold full power',
      purpose: 'Hold 100 MWe while xenon, a gas the reaction makes, builds up and cools the plant. You dilute the boron three times. Each time you insert the rods as the water warms, then withdraw them as xenon cools it. About 8 minutes at the speeds the steps give.',
      from: 'full_power_fresh',
      unlisted_if_gated: true,   /* not even in the Manual's procedure list while its flag is off (owner, 2026-12-10) */
      prereq: ['Full load: OUTPUT 100 MW (auto-checked).', 'Just reached full power: BORON CHEM above 800 ppm (auto-checked).'],
      precond: [
        { p: 'mwe_output', op: '>=', v: 98.5, text: 'Full load: OUTPUT 100 MW' },
        { p: 'boron_ppm', op: '>', v: 800, text: 'BORON CHEM above 800 ppm: this walkthrough follows Startup Part 3, not the full-power preset' },
      ],
      /* THREE DILUTIONS, THE RODS BY HAND *(OWNER, 2026-12-10: "12 dilutions is still a huge number of steps. Is there any way to
       * just do it in a few dilutions and just follow it with the rods?")*. MEASURED numbers: Blueprint/walkthrough_steps/03b_hold_power.md.
       * Replay: a `rod_nudge` ramp re-sends every 10th tick, so its points are a PULL RATE, not a position. */
      steps: [
        { text: 'Xenon, a gas that absorbs neutrons, is building up. Lower the boron to stay ahead of it.',
          do: [{ t: 'Check REACTOR POWER reads near 100 % and OUTPUT 100 MW.', rows: [0, 1] },
               { t: 'Check AVG COOLANT TEMPERATURE reads 575 to 584 °F.', rows: [2] },
               { t: 'If the water is above 584 °F, tap INSERT 3 times.', n: -3, rows: [0, 1, 2], when: { p: 'tavg_c', op: '>', v: 306.945 }, line: 'The water is above 584 °F. Tap INSERT 3 times, then wait a plant-minute.' },
               { t: 'If the water is below 575 °F, tap WITHDRAW 2 times.', n: 2, rows: [0, 1, 2], when: { p: 'tavg_c', op: '<', v: 301.389 }, line: 'The water is below 575 °F. Tap WITHDRAW 2 times, then wait a plant-minute.' },
               { t: 'Then wait a plant-minute.', wait_s: 60, rows: [0, 1, 2], pace: true },
               { t: 'Lower the BORON number by 10 ppm. If it reads 855, type 845 and press Enter.', rows: [3] },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 10 and press Enter.', rows: [3], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 10 and press Enter.' }],
          rules: 'Only if needed',
        why: 'REACTOR POWER counts only fission. Part of the core\'s heat is decay heat, which comes from what earlier fissions left behind. Just after you reach full power, that part is still building up, so fission runs near 101 % to make up the difference. It falls to 100 % over the next plant-day.\n\nThe turbine sets the power. With LOAD steady at 100 MWe, rods and boron change the temperature, not the megawatts, as long as the water stays warm enough. Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall.',
          aim: 'Xenon, a gas the reaction makes, is about to cool the plant. Boron takes half a plant-hour to have an effect, so start now.',
          control: 'Boron control', target: 'BORON target lowered 10 ppm',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 845 }, hold: 60, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'power_pct', op: '>', v: 97,
                   hl_watch: ['Reactor Power', 'Generator Output'],
                   tick: 'REACTOR POWER near 100 %',
                   note: 'GOVERNOR shows how far the turbine\'s steam valves are open.',   /* #944: was '100 to 103 %'. MEASURED at the tick 100.9-101.1 % on the card's routes, 97.1 on cold_start; the grade (> 97) is unchanged */
                   label: 'REACTOR POWER near 100 %' },
                 /* #873: overtaken on a pinned governor (cold_start MEASURED 95.9 MWe at 567.2 degF, bank 627: no rod left to pull). No `live`: step 1 does not order its rows, so a row is never blocked and the relief latches the tick it arms -- there is no armed-and-waiting state for `live` to clear (instructor_layer _gradeAccs) */
                 { cont: true, p: 'mwe_output', op: '>=', v: 99.5, tick: 'OUTPUT 100 MW', label: 'OUTPUT 100 MW',
                   overtaken: { p: 'governor_valve_pct', op: '>=', v: 99, label: 'GOVERNOR is at 100 % and OUTPUT is short of 100 MW: the water is too cool. The dilution brings it back.' } },
                 { p: 'tavg_c', op: '~', v: 304.167, tol: 2.778,   /* 574.5-584.5 degF: 575 to 584 as the tile draws them */
                   overtaken: { p: 'control_bank_steps', op: '>=', v: 620, label: 'the rods are near the top of their travel, so boron has to do this' },
                   hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Tavg'],
                   tick: 'AVG COOLANT TEMPERATURE 575 to 584 °F',
                   label: 'AVG COOLANT TEMPERATURE 575 to 584 °F' },
                 { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 845 }, drop: { p: 'boron_target_ppm', by: 5 },   /* graded on the press, not the number: a late climb (#931) arrives with the target already lower */
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'],
                   tick: 'BORON number lowered 10 ppm',
                   label: 'BORON target lowered 10 ppm' }],
          hl: ['Boron Target', 'Insert', 'Withdraw', 'Rod Speed — Normal'], hl_watch: ['Reactor Power', 'Generator Output', 'Tavg', 'Boron Status', 'Boron Concentration'] },
        { text: 'Insert the rods as AVG COOLANT TEMPERATURE rises.',
          do: [{ t: 'Wait for BORON STATUS to read HOLD.', rows: [0, 1, 2] },
               { t: 'If the water is above 584 °F, press MED, then hold INSERT for 10 steps.', n: -10, rows: [0, 1, 2], when: { p: 'tavg_c', op: '>', v: 306.945 }, line: 'The water is above 584 °F. Press MED, hold INSERT for 10 steps, wait 5 plant-minutes.' },
               { t: 'Then wait 5 plant-minutes.', wait_s: 300, rows: [0, 1, 2], pace: true },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 10 and press Enter.', rows: [0, 1, 2], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 10 and press Enter.' }],
          rules: 'While you wait',
        why: 'Xenon absorbs neutrons. The turbine keeps taking 100 MWe, so as xenon builds up, the water cools. Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to drop. You could withdraw rods to warm the water, but they have only about 25 steps left.\n\nLess boron also warms the water. So dilute more than you need now, and insert the rods to cancel the extra. Every step you insert now is a step you can withdraw later.',
          aim: 'The dilution takes about 25 plant-minutes to have its full effect.',
          control: 'Control Bank', target: 'BORON STATUS reads HOLD, AVG COOLANT TEMPERATURE 588 °F or below',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: -10, speed: 'normal' }, hold: 2400, wait_hint: false,
          ramp: [{ action: 'rod_nudge', arg: 'steps', with: { group_id: 'control', speed: 'normal' }, points: [0, -0.1, -0.1, 0] }],
          wait_first: true, wait_speed: 60, moving_speed: 5, speed_text: '60×, or 5× while the rods move.',
          accs_ordered: true,
          accs: [{ p: 'control_bank_steps', op: 'moves', dir: 'down', v: 8, window: 600, with: { p: 'tavg_c', op: '>', v: 200 },   /* the press: `with` is idle, the op requires one */
                   overtaken: { p: 'boron_status_hold', op: '>', v: 0, label: 'the dilution finished and the water stayed cool enough without the rods' },
                   hl: ['Rod Speed — Normal', 'Insert'], hl_watch: ['Tavg', 'Control Rod Position'],
                   tick: 'CONTROL ROD POSITION 8 or more steps lower',
                   label: 'CONTROL ROD POSITION 8 or more steps lower' },
                 { p: 'boron_status_hold', op: '>', v: 0,
                   hl: ['Rod Speed — Normal', 'Insert'], press_expected: true, hl_watch: ['Boron Status', 'Tavg', 'Control Rod Position'],
                   tick: 'BORON STATUS reads HOLD',
                   note: 'HOLD means the dilution is finished.',
                   label: 'BORON STATUS reads HOLD' },
                 { cont: true, p: 'tavg_c', op: '<', v: 309.167,   /* 588.5 degF. Hot side only: a cold plant is warmed by step 4's dilution, so it never strands here */
                   tick: 'AVG COOLANT TEMPERATURE 588 °F or below', label: 'AVG COOLANT TEMPERATURE 588 °F or below' }],
          hl: ['Insert', 'Rod Speed — Normal'], hl_watch: ['Tavg', 'Control Rod Position', 'Boron Status'] },
        { text: 'Withdraw the rods as xenon cools the water and AVG COOLANT TEMPERATURE falls.',
          do: [{ t: 'Withdraw by the rule below until CONTROL ROD POSITION reads 600 or more.', line: 'Wait for the water to cool below 577 °F, then withdraw the rods in stages to 600 or more.', rows: [0, 1] },
               { t: 'If the water is below 577 °F, tap WITHDRAW 3 times.', n: 3, rows: [0, 1], when: [{ p: 'tavg_c', op: '<', v: 302.5 }, { p: 'control_bank_steps', op: '<', v: 616.5 }], line: 'The water is below 577 °F. Tap WITHDRAW 3 times, then wait 5 plant-minutes.' },
               { t: 'Then wait 5 plant-minutes.', wait_s: 300, rows: [0, 1], pace: true },
               { t: 'Wait for the water to read 580 °F or below.', rows: [2] },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 10 and press Enter.', rows: [0, 1, 2], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 10 and press Enter.' }],
          rules: 'While you wait',
        why: 'The dilution let you insert the rods. Now you withdraw them to make up for the xenon. If you do nothing, the water cools about 17 °F an hour, and each 3-step withdrawal makes up for about 6 plant-minutes of that. When the rods are back near the top, it is time to dilute again.',
          aim: 'Rods change the temperature in about a plant-minute, but they can only move so far.',
          control: 'Control Bank', target: 'CONTROL ROD POSITION 600 or more',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 3, speed: 'normal' }, hold: 4200, wait_hint: false,
          ramp: [{ action: 'rod_nudge', arg: 'steps', with: { group_id: 'control', speed: 'normal' }, points: [0, 0, 0.5, 0.02, 0.04, 0.04, 0.04, 0.04, 0.04, 0.04] }],
          trend: ['tavg', 'tref', 'power'], window: 1800,
          wait_first: true, wait_speed: 60, moving_speed: 5, speed_text: '60×, or 5× while the rods move.',
          accs_ordered: true,
          accs: [{ p: 'tavg_c', op: 'moves', dir: 'up', v: 0.39, window: 90, with: { p: 'control_bank_steps', dir: 'up', v: 2 },
                   overtaken: { p: 'control_bank_steps', op: '>=', v: 600, label: 'the rods are already near the top of their travel' },
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg', 'Control Rod Position'],
                   tick: 'AVG COOLANT TEMPERATURE rose 1 °F after WITHDRAW',
                   note: 'The rods stop by themselves above 103 % REACTOR POWER. If that happens, wait a plant-minute. A missed withdrawal does no harm, because the plant takes hours to cool enough to trip.',
                   label: 'AVG COOLANT TEMPERATURE up 1 °F as the rods came out' },
                 { p: 'control_bank_steps', op: '>=', v: 600,
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg', 'Control Rod Position'],
                   tick: 'CONTROL ROD POSITION 600 or more',
                   label: 'CONTROL ROD POSITION 600 or more' },
                 { cont: true, p: 'tavg_c', op: '<', v: 304.722,   /* 580.5 degF: room above for the next dilution. One-sided: a cold plant needs that dilution */
                   tick: 'AVG COOLANT TEMPERATURE 580 °F or below', label: 'AVG COOLANT TEMPERATURE 580 °F or below' }],
          hl: ['Withdraw', 'Rod Speed — Normal'], hl_watch: ['Tavg', 'Control Rod Position', 'Reactor Power'] },
        { text: 'Lower the boron again. Control the temperature with the rods.',
          do: [{ t: 'Lower the BORON number by 20 ppm. If it reads 845, type 825 and press Enter.', rows: [0] },
               { t: 'Wait for BORON STATUS to read HOLD.', rows: [1] },
               { t: 'Withdraw by the rule below until CONTROL ROD POSITION reads 600 or more.', line: 'Wait for the water to cool below 577 °F, then withdraw the rods in stages to 600 or more.', rows: [2] },
               { t: 'Wait for the water to read 580 °F or below.', rows: [3] },
               { t: 'If the water is above 584 °F, press MED, then hold INSERT for 10 steps.', n: -10, rows: [1, 2], when: { p: 'tavg_c', op: '>', v: 306.945 }, line: 'The water is above 584 °F. Press MED, hold INSERT for 10 steps, wait 5 plant-minutes.' },
               { t: 'If the water is below 577 °F, tap WITHDRAW 3 times.', n: 3, rows: [1, 2], when: [{ p: 'tavg_c', op: '<', v: 302.5 }, { p: 'control_bank_steps', op: '<', v: 616.5 }], line: 'The water is below 577 °F. Tap WITHDRAW 3 times, then wait 5 plant-minutes.' },
               { t: 'Then wait 5 plant-minutes.', wait_s: 300, rows: [1, 2], pace: true },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 20 and press Enter.', rows: [0, 1, 2, 3], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 20 and press Enter.' }],
          rules: 'While you wait',
        why: 'Most xenon is not made directly. Fission makes iodine, and the iodine turns into xenon over the following hours. So the xenon keeps building long after power stops changing.',
          aim: 'Each dilution lets you insert the rods, so you can withdraw them later to hold the temperature.',
          control: 'Boron control', target: 'CONTROL ROD POSITION 600 or more',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 825 }, hold: 6000, wait_hint: false,
          ramp: [{ action: 'rod_nudge', arg: 'steps', with: { group_id: 'control', speed: 'normal' }, points: [0, -0.12, -0.12, 0, 0.05, 0.1, 0.1, 0.1, 0.1] }],
          wait_speed: 60, moving_speed: 5, speed_text: '60×, or 5× while the rods move.',
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 825 }, drop: { p: 'boron_target_ppm', by: 10 },
                   hl: ['Boron Target'], hl_watch: ['Boron Status'],
                   tick: 'BORON number lowered 20 ppm',
                   label: 'BORON target lowered 20 ppm' },
                 { p: 'boron_status_hold', op: '>', v: 0,
                   hl: ['Rod Speed — Normal', 'Insert'], press_expected: true, hl_watch: ['Tavg', 'Boron Status', 'Control Rod Position'],
                   tick: 'BORON STATUS reads HOLD',
                   label: 'BORON STATUS reads HOLD' },
                 { p: 'control_bank_steps', op: '>=', v: 600,
                   hl: ['Rod Speed — Normal', 'Withdraw'], press_expected: true, hl_watch: ['Tavg', 'Control Rod Position'],
                   tick: 'CONTROL ROD POSITION 600 or more',
                   label: 'CONTROL ROD POSITION 600 or more' },
                 { cont: true, p: 'tavg_c', op: '<', v: 304.722, tick: 'AVG COOLANT TEMPERATURE 580 °F or below', label: 'AVG COOLANT TEMPERATURE 580 °F or below' }],
          hl: ['Boron Target', 'Insert', 'Withdraw', 'Rod Speed — Normal'], hl_watch: ['Tavg', 'Control Rod Position', 'Boron Status'] },
        { text: 'Do it once more, by yourself.',
          do: [{ t: 'Lower the BORON number by 20 ppm. If it reads 825, type 805 and press Enter.', rows: [0] },
               { t: 'Wait for BORON STATUS to read HOLD and CONTROL ROD POSITION 600 or more.', rows: [1, 2] },
               { t: 'Wait for AVG COOLANT TEMPERATURE to read 572 to 584 °F.', rows: [3] },
               { t: 'Check OUTPUT reads 100 MW and REACTOR POWER near 100 %.', rows: [4, 5] },
               { t: 'If the water is above 584 °F, press MED, then hold INSERT for 10 steps.', n: -10, rows: [1, 2, 3, 4, 5], when: { p: 'tavg_c', op: '>', v: 306.945 }, line: 'The water is above 584 °F. Press MED, hold INSERT for 10 steps, wait 5 plant-minutes.' },
               { t: 'If the water is below 577 °F, tap WITHDRAW 3 times.', n: 3, rows: [1, 2, 3, 4, 5], when: [{ p: 'tavg_c', op: '<', v: 302.5 }, { p: 'control_bank_steps', op: '<', v: 616.5 }], line: 'The water is below 577 °F. Tap WITHDRAW 3 times, then wait 5 plant-minutes.' },
               { t: 'Then wait 5 plant-minutes.', wait_s: 300, rows: [1, 2, 3, 4, 5], pace: true },
               { t: 'The water is below 572 °F and the rods are near the top. Lower the BORON number by 10 ppm.', line: 'Water below 572 °F, rods near the top. Lower the BORON number by 10 ppm.', rows: [1, 2, 3, 4, 5], fix: true, when: [{ p: 'tavg_c', op: '<', v: 299.722 }, { p: 'control_bank_steps', op: '>=', v: 610 }, { p: 'boron_status_hold', op: '>', v: 0 }] },
               { t: 'The BORON number is over 50 ppm from BORON CHEM. Type BORON CHEM minus 20 and press Enter.', rows: [0, 1, 2, 3, 4, 5], fix: true, when: { p: 'boron_gap_ppm', op: '>', v: 50.5 }, line: 'BORON is over 50 ppm off. Type BORON CHEM minus 20 and press Enter.' }],
          rules: 'While you wait',
        why: 'Xenon stops building up when it is used up as fast as it is made. One plant-day after you reach full power, it is nine tenths of the way there. Until then the job stays the same: boron for changes over hours, rods for changes over minutes.',
          aim: 'You dilute, insert the rods and withdraw them, and the plant is back where it started.',
          control: 'Boron control', target: 'CONTROL ROD POSITION 600 or more',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 805 }, hold: 5200, wait_hint: false,
          ramp: [{ action: 'rod_nudge', arg: 'steps', with: { group_id: 'control', speed: 'normal' }, points: [0, -0.12, -0.12, 0, 0.05, 0.1, 0.1, 0.1, 0.1] }],
          wait_speed: 60, moving_speed: 5, speed_text: '60×, or 5× while the rods move.',
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 805 }, drop: { p: 'boron_target_ppm', by: 10 },
                   hl: ['Boron Target'], hl_watch: ['Boron Status'],
                   tick: 'BORON number lowered 20 ppm',
                   label: 'BORON target lowered 20 ppm' },
                 { p: 'boron_status_hold', op: '>', v: 0,
                   hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Tavg', 'Boron Status', 'Control Rod Position'],
                   tick: 'BORON STATUS reads HOLD',
                   label: 'BORON STATUS reads HOLD' },
                 /* #944 S-7: its own row, as step 4's is. As one ask with the HOLD row's tick, 5b ticked on HOLD 40.6 plant-min before
                  * the rods reached 601 on the typical route (MEASURED 2026-12-13), with the text still asking for 600 */
                 { p: 'control_bank_steps', op: '>=', v: 600,
                   hl: ['Rod Speed — Normal', 'Withdraw'], press_expected: true, hl_watch: ['Tavg', 'Control Rod Position'],
                   tick: 'CONTROL ROD POSITION 600 or more',
                   label: 'CONTROL ROD POSITION 600 or more' },
                 { cont: true, p: 'tavg_c', op: '~', v: 303.333, tol: 3.611, tick: 'AVG COOLANT TEMPERATURE 572 to 584 °F', label: 'AVG COOLANT TEMPERATURE 572 to 584 °F' },
                 { p: 'mwe_output', op: '>=', v: 99.5,
                   hl_watch: ['Generator Output', 'Reactor Power'],
                   tick: 'OUTPUT 100 MW',
                   label: 'OUTPUT 100 MW' },
                 { cont: true, p: 'power_pct', op: '>', v: 97, tick: 'REACTOR POWER near 100 %', label: 'REACTOR POWER near 100 %' }],
          hl: ['Boron Target', 'Insert', 'Withdraw', 'Rod Speed — Normal'], hl_watch: ['Tavg', 'Control Rod Position', 'Boron Status', 'Generator Output', 'Reactor Power'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'You held full power. OUTPUT reads 100 MW, AVG COOLANT TEMPERATURE is near 580 °F, and the rods are back near the top of their travel after three dilutions. Xenon keeps building up. It is nine tenths of the way to its final level one plant-day after you reach full power, and the same method keeps working: dilute, insert the rods, then withdraw them. To come back down, start with Shutdown Part 1, the load rampdown.',
    },
    {
      /* PRESSURE CONTROL BY HAND, THEN IN AUTO (#878, PWR-N10). Standalone: no `next`. Preview. Step file and every measured number:
       * Blueprint/walkthrough_steps/03c_pressure_control.md. MANUAL pressed from OFF gives 50 % on both columns (pwr_board_wiring).
       * THE SPRAY STOP: 2200 psi reads 28 plant-s after the press, PZR PRESS LOW lights at 71 plant-s (seeds 42 / 7 / 123). */
      id: 'pwr_pressure_control', category: 'power', manual_ref: 'PWR-N10', next: 'pwr_sg_level', next_fresh: true,   /* a warm-up; the next one loads its own starting condition */
      title: 'Mode 1, At Power — pressurizer pressure control',
      purpose: 'Change primary pressure by hand: lower it with spray and raise it with the heaters. Then switch both to AUTO and watch AUTO do the same job. About 6 minutes at the speeds the steps give.',
      from: 'hot_full_power',
      unlisted_if_gated: true,
      prereq: ['PRIMARY PRESSURE near 2235 psi (auto-checked).', 'Coolant pumps running: they drive the spray (auto-checked).'],
      precond: [
        { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.2, text: 'PRIMARY PRESSURE near 2235 psi' },
        { p: 'pump_flow_pct', op: '>', v: 90, text: 'Coolant pumps running: RCP FLOW 100 %' },
      ],
      steps: [
        { text: 'Switch both pressure controls off and see that pressure holds.',
          do: [{ t: 'Press OFF under HEATER on the PRESSURIZER (PZR) card.', rows: [0] },
               { t: 'Press OFF under SPRAY on the same card.', rows: [1] },
               { t: 'Watch PRIMARY PRESSURE for a plant-minute: it holds near 2235 psi.', rows: [2] }],
        why: 'The pressurizer is a tank with water below and steam on top, and that steam sets the pressure for the whole coolant loop. Boil some water and pressure rises. Condense some steam and it falls. If neither happens, the pressure slowly falls, because the tank loses a little heat to the room.',
          aim: 'Turn AUTO off first, so every change after this is one you made.',
          control: 'Pressurizer Heaters (PZR)', target: 'OFF lit under HEATER and SPRAY, PRIMARY PRESSURE near 2235 psi',
          cmd: { action: 'set_heater', power_pct: 0 }, hold: 120, wait_hint: false,
          wait_speed: 1,
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_heater', power_pct: 0 }, p: 'heater_off_lit', op: '>', v: 0,
                   hl: ['Pressurizer Heater — Off'], hl_watch: ['Pressurizer Heaters (PZR)'],
                   tick: 'OFF lit under HEATER',
                   label: 'OFF lit under HEATER' },
                 { cmd: { action: 'set_spray', pct: 0 }, p: 'spray_auto', op: '<', v: 1,
                   hl: ['Pressurizer Spray — Off'], hl_watch: ['Pressurizer Spray (PZR)'],
                   tick: 'OFF lit under SPRAY',
                   label: 'OFF lit under SPRAY' },
                 { p: 'pressure_mpa', op: 'steady', v: 0.005, window: 60,   /* 0.5 % = 11 psi; MEASURED drift with both off 2234-2237 psi */
                   hl: [], hl_watch: ['Primary Pressure', 'Subcooling Margin'], wait_speed: 10,
                   tick: 'PRIMARY PRESSURE steady for a plant-minute',
                   label: 'PRIMARY PRESSURE steady for a plant-minute' }],
          hl: ['Pressurizer Heater — Off', 'Pressurizer Spray — Off'], hl_watch: ['Pressurizer Heaters (PZR)', 'Pressurizer Spray (PZR)', 'Primary Pressure', 'Subcooling Margin'] },
        { text: 'Lower the pressure to 2200 psi with spray.',
          /* the first action keeps its mark until 2b ticks: OFF pressed too early puts the mark (and the phone's one line) back on MANUAL */
          do: [{ t: 'Press MANUAL under SPRAY. The box reads 50 %.', rows: [0, 1], until: { p: 'spray_demand_pct', op: '>', v: 0 } },
               { t: 'When PRIMARY PRESSURE reads 2200 psi or lower, press OFF under SPRAY at once. Below 2150 psi an alarm lights.', line: 'When PRIMARY PRESSURE reads 2200 psi or lower, press OFF under SPRAY.', rows: [1, 2] },
               { t: 'If it then stays above 2205 psi, press MANUAL again.', rows: [1] },
               { t: 'Check SUBCOOLING MARGIN fell with it: from 43 °F to 41 °F or lower.', rows: [3] }],
        why: 'Spray is cooler water from the coolant loop, sprayed into the steam. The steam condenses and pressure drops. Water boils at a lower temperature when its pressure is lower, so SUBCOOLING MARGIN, the gap between the coolant and boiling, shrinks too. The purpose of pressure control is to keep that gap.',
          aim: 'Spray works fast. This takes about half a plant-minute.',
          control: 'Pressurizer Spray (PZR)', target: 'PRIMARY PRESSURE about 2200 psi, then OFF lit under SPRAY',
          trend: ['pressure', 'subcool'], window: 900,
          cmd: { action: 'set_spray', pct: 50 }, hold: 120, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_spray', pct: 50 }, p: 'spray_flow_pct', op: '>', v: 5,
                   hl: ['Pressurizer Spray — Manual'], hl_watch: ['Pressurizer Spray (PZR)', 'Primary Pressure'],
                   tick: 'MANUAL lit under SPRAY',
                   label: 'MANUAL lit under SPRAY' },
                 { p: 'pressure_mpa', op: '<', v: 15.206,   /* 2205.5 psi: 2205 as the tile draws it, 5 psi of margin (2026-12-23). At 2200.5 the row
                   needed five readings in a row under the number the player presses OFF at. The pressurizer's hot steel boils a little water once the spray stops, so pressure
                   turns back up at once: seed 42 came to rest at 2202 to 2207 psi and stranded. How far it comes back depends on heat this plant does not model yet (#855). */
                   hl: ['Pressurizer Spray — Off'], hl_watch: ['Primary Pressure', 'Subcooling Margin'],
                   note: 'If an alarm lights near 2150 psi, Pressurizer Pressure Low, pressure has gone too low. Press OFF at once. The next step brings pressure back.',
                   tick: 'PRIMARY PRESSURE 2205 psi or lower',
                   label: 'PRIMARY PRESSURE about 2200 psi' },
                 { cont: true, cmd: { action: 'set_spray', pct: 0 }, p: 'spray_flow_pct', op: '<', v: 1, tick: 'OFF lit under SPRAY', label: 'OFF lit under SPRAY' },
                 { p: 'subcooling_c', op: '<', v: 23.056,   /* 41.5 degF: 41 as the tile draws it. MEASURED 40.4-40.7 at 2197-2201 psi, 42.9-43.0 at 2235 */
                   hl: [], hl_watch: ['Subcooling Margin'],
                   tick: 'SUBCOOLING MARGIN 41 °F or lower',
                   label: 'SUBCOOLING MARGIN 41 °F or lower' }],
          hl: ['Pressurizer Spray — Manual', 'Pressurizer Spray — Off'], hl_watch: ['Pressurizer Spray (PZR)', 'Primary Pressure', 'Subcooling Margin'] },
        { text: 'Raise the pressure again with the heaters. They are much slower than the spray.',
          do: [{ t: 'Pressure is too low. Type 100 under HEATER, press Enter, then MANUAL.', rows: [0, 1], fix: true, until: { p: 'heater_power_pct', op: '~', v: 100, tol: 0.5 }, when: { p: 'pressure_mpa', op: '<', v: 14.755 } },
               { t: 'Press MANUAL under HEATER. The box reads 50 %.', rows: [0, 1], until: { p: 'heater_off_lit', op: '<', v: 1 } },
               { t: 'Wait for PRIMARY PRESSURE to read 2235 psi. This takes 5 to 6 plant-minutes.', line: 'Wait for PRIMARY PRESSURE to read 2235 psi.', rows: [1, 2] },
               { t: 'If pressure is not rising, press MANUAL under HEATER again.', rows: [1] }],
        why: 'The heaters have to boil water to make steam, and that is slow. At 50 % the spray lowered pressure about 70 psi a plant-minute. At 50 % the heaters raise it only about 10. So pressure drops quickly and comes back slowly.',
          aim: 'You press the same button under HEATER, and pressure moves the other way.',
          control: 'Pressurizer Heaters (PZR)', target: 'PRIMARY PRESSURE 2235 psi or higher',
          trend: ['pressure', 'subcool'], window: 900,
          cmd: { action: 'set_heater', power_pct: 50 }, hold: 420, wait_hint: false,
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_heater', power_pct: 50 }, p: 'heater_off_lit', op: '<', v: 1,
                   hl: ['Pressurizer Heater — Manual'], hl_watch: ['Pressurizer Heaters (PZR)'], wait_speed: 1,
                   tick: 'MANUAL lit under HEATER',
                   label: 'MANUAL lit under HEATER' },
                 { p: 'pressure_mpa', op: '>', v: 15.406,   /* 2234.5 psi: 2235 as the tile draws it */
                   hl: [], hl_watch: ['Primary Pressure', 'Subcooling Margin'], wait_speed: 10,
                   note: 'The heaters stay on until you change them. Go on to the next step when Continue lights.',
                   tick: 'PRIMARY PRESSURE 2235 psi or higher',
                   label: 'PRIMARY PRESSURE 2235 psi or higher' },
                 { cont: true, p: 'subcooling_c', op: '>', v: 23.056, tick: 'SUBCOOLING MARGIN 42 °F or higher', label: 'SUBCOOLING MARGIN back to 42 °F or higher' }],
          hl: ['Pressurizer Heater — Manual'], hl_watch: ['Pressurizer Heaters (PZR)', 'Primary Pressure', 'Subcooling Margin'] },
        { text: 'Switch both controls to AUTO.',
          do: [{ t: 'Press AUTO under HEATER.', rows: [0] },
               { t: 'Press AUTO under SPRAY.', rows: [1] }],
        why: 'AUTO compares pressure with the number in the SET PZR PRESSURE box, called the setpoint. Near that number or below it, the heaters run. Well above it, the spray opens. In between, both stay off, so they never work against each other.',
          aim: 'AUTO uses the same heaters and spray you just used.',
          control: 'Pressurizer Heaters (PZR)', target: 'AUTO lit under HEATER and SPRAY',
          cmd: { action: 'set_heater', auto: true }, hold: 30, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_heater', auto: true }, p: 'heater_auto', op: '>', v: 0,
                   hl: ['Pressurizer Heater — Auto'], hl_watch: ['Pressurizer Heaters (PZR)'],
                   tick: 'AUTO lit under HEATER',
                   label: 'AUTO lit under HEATER' },
                 { cmd: { action: 'set_spray', auto: true }, p: 'spray_auto', op: '>', v: 0,
                   hl: ['Pressurizer Spray — Auto'], hl_watch: ['Pressurizer Spray (PZR)'],
                   tick: 'AUTO lit under SPRAY',
                   label: 'AUTO lit under SPRAY' }],
          hl: ['Pressurizer Heater — Auto', 'Pressurizer Spray — Auto'], hl_watch: ['Pressurizer Heaters (PZR)', 'Pressurizer Spray (PZR)'] },
        { text: 'Lower the setpoint, the pressure AUTO aims for, and watch AUTO open the spray.',
          do: [{ t: 'Type 2180 in SET PZR PRESSURE and press Enter.', rows: [0], until: { p: 'pressure_setpoint', op: '~', v: 15.03, tol: 0.03 } },
               { t: 'Wait for PRIMARY PRESSURE to read 2215 psi or lower. The spray opens by itself.', rows: [1] },
               { t: 'AUTO is not lit under SPRAY. Press it.', rows: [1], fix: true, until: { p: 'spray_auto', op: '>', v: 0 } }],
        why: 'The spray shuts again before pressure reaches the setpoint. On this plant, pressure settles 20 to 25 psi above it, near 2205 psi. The tank slowly loses heat to the room, so the pressure then drifts down to 2180 psi over about half an hour, as the heaters come on to hold it there.',
          aim: 'You choose the pressure. AUTO chooses between the heaters and the spray.',
          control: 'Pressure SP', target: 'SET PZR PRESSURE 2180 psi, PRIMARY PRESSURE 2215 psi or lower',
          trend: ['pressure', 'spray_flow'], window: 900,
          cmd: { action: 'set_pressure_setpoint', mpa: 15.03 }, hold: 180, wait_hint: false,
          accs_ordered: true,
          accs: [{ p: 'pressure_setpoint', op: '~', v: 15.03, tol: 0.03,   /* 2180 psi, +/- 4: 2200 typed here leaves the row open (route typed_2200_5) */
                   hl: ['Pressure SP'], hl_watch: ['Pressurizer Spray (PZR)'], wait_speed: 1,
                   tick: 'SET PZR PRESSURE reads 2180 psi',
                   label: 'SET PZR PRESSURE reads 2180 psi' },
                 { p: 'pressure_mpa', op: '<', v: 15.275,   /* 2215.5 psi. MEASURED: parks at 2201-2206, so never grade the setpoint itself */
                   hl: [], hl_watch: ['Pressurizer Spray (PZR)', 'Primary Pressure'], wait_speed: 1,
                   tick: 'PRIMARY PRESSURE 2215 psi or lower',
                   label: 'PRIMARY PRESSURE 2215 psi or lower' }],
          hl: ['Pressure SP'], hl_watch: ['Pressurizer Spray (PZR)', 'Primary Pressure'] },
        { text: 'Put the setpoint back and watch AUTO use the heaters.',
          do: [{ t: 'Type 2235 in SET PZR PRESSURE and press Enter.', rows: [0], until: { p: 'pressure_setpoint', op: '~', v: 15.41, tol: 0.03 } },
               { t: 'Wait for PRIMARY PRESSURE to read 2225 psi or higher (about 6 plant-minutes).', rows: [1] },
               { t: 'AUTO is not lit under HEATER. Press it.', rows: [1], fix: true, until: { p: 'heater_auto', op: '>', v: 0 } }],
        why: 'AUTO turns the heaters up, then eases them back as pressure nears the setpoint. Pressure rises slowly, as it did when you worked the heaters by hand, because AUTO has the same heaters.',
          aim: 'Leave the plant the way you found it.',
          control: 'Pressure SP', target: 'SET PZR PRESSURE 2235 psi, PRIMARY PRESSURE 2225 psi or higher',
          trend: ['pressure', 'subcool'], window: 900,
          cmd: { action: 'set_pressure_setpoint', mpa: 15.41 }, hold: 600, wait_hint: false,
          accs_ordered: true,
          accs: [{ p: 'pressure_setpoint', op: '~', v: 15.41, tol: 0.03,
                   hl: ['Pressure SP'], hl_watch: ['Pressurizer Heaters (PZR)'], wait_speed: 1,
                   tick: 'SET PZR PRESSURE reads 2235 psi',
                   label: 'SET PZR PRESSURE reads 2235 psi' },
                 { p: 'pressure_mpa', op: '>', v: 15.338,   /* 2224.5 psi, was 2229.5: AUTO settles at 2234 now that the vessel loses heat (#855). MEASURED 2224.5 at 5.0 / 4.9 plant-min, 2229.5 at 11.6 / 10.9, seeds 42 / 1 */
                   hl: [], hl_watch: ['Pressurizer Heaters (PZR)', 'Primary Pressure'], wait_speed: 10,
                   tick: 'PRIMARY PRESSURE 2225 psi or higher',
                   label: 'PRIMARY PRESSURE 2225 psi or higher' }],
          hl: ['Pressure SP'], hl_watch: ['Pressurizer Heaters (PZR)', 'Primary Pressure'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Pressure back near 2235 psi with HEATER and SPRAY in AUTO. Spray lowers pressure fast, the heaters raise it slowly, and SUBCOOLING MARGIN follows pressure both ways.',
    },
    {
      /* STEAM GENERATOR LEVEL BY HAND, THEN IN AUTO (#878, PWR-N12). Standalone: no `next`. Preview. Step file and every measured
       * number: Blueprint/walkthrough_steps/03d_sg_level.md. THE ORDER IS LOAD-BEARING: load up first by hand, load down last in
       * AUTO. A cut first with feed in hand lights SG LEVEL HIGH at +75 s and SG PRESS HIGH at +150 s (seeds 42 / 7 / 123). */
      id: 'pwr_sg_level', category: 'power', manual_ref: 'PWR-N12', next: 'pwr_heatup', next_fresh: true,
      title: 'Mode 1, At Power — steam generator level control',
      purpose: 'Hold the steam generator\'s water level by hand with the feed pumps. Then change the load, see the level gauge move the wrong way first, and let AUTO do the job. About 9 minutes at the speeds the steps give.',
      from: '50_percent',
      unlisted_if_gated: true,
      prereq: ['Near half load: OUTPUT 45 to 55 MW (auto-checked).', 'STEAM GENERATOR LEVEL near 65 % (auto-checked).'],
      precond: [
        { p: 'mwe_output', op: '~', v: 50, tol: 5, text: 'Near half load: OUTPUT 45 to 55 MW' },
        { p: 'sg_level_pct', op: '~', v: 65, tol: 6, text: 'STEAM GENERATOR LEVEL near 65 %' },
      ],
      steps: [
        { text: 'Control the feed pumps by hand and match feed to steam.',
          do: [{ t: 'Press MAN on the SG FEED card.', rows: [0] },
               { t: 'Type 500 in the SG FEED box and press Enter.', rows: [1], until: { p: 'feed_asked_pct', op: '~', v: 50, tol: 0.5 } },
               { t: 'Wait for FEED FLOW to settle near 500 gpm, the same as STEAM FLOW.', rows: [1] }],
        why: 'The steam generator is a boiler. Water goes in as feed and leaves as steam, and the level shows how much is left inside. When FEED FLOW equals STEAM FLOW, the level holds still, whatever that level is.',
          aim: 'First hold the level still by hand. Then you can change it.',
          control: 'Feed Pumps', target: 'MAN lit on the SG FEED card, FEED FLOW 500 gpm',
          cmd: { action: 'set_feed_pump_speed', pct: 50 }, hold: 60, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs_ordered: true,
          accs: [{ p: 'feed_coupled', op: '<', v: 1,
                   hl: ['SG Feed MAN'], hl_watch: ['Feed Pumps'],
                   tick: 'MAN lit on the SG FEED card',
                   label: 'MAN lit on the SG FEED card' },
                 /* 500 gpm +/- 15, held 10 s: MAN pressed 20 s in sweeps the flow through the band on its way to 480 (MEASURED, 8 of 8 seeds) */
                 { p: 'fw_flow_normalized', op: '~', v: 0.5, tol: 0.015, hold_s: 10,
                   hl: ['SG Feed Rate'], hl_watch: ['Feed Flow', 'Steam Flow'],
                   note: 'The box starts at whatever the pumps were doing when you pressed MAN, so it may not read 500.',
                   tick: 'FEED FLOW near 500 gpm',
                   label: 'FEED FLOW near 500 gpm' }],
          hl: ['SG Feed MAN', 'SG Feed Rate'], hl_watch: ['Feed Pumps', 'Feed Flow', 'Steam Flow'] },
        { text: 'Feed less and let the level fall.',
          do: [{ t: 'Type 450 in the SG FEED box and press Enter.', rows: [0, 1], until: { p: 'feed_asked_pct', op: '~', v: 45, tol: 0.5 } },
               { t: 'Wait for STEAM GENERATOR LEVEL to read 60 % or lower (about 2 plant-minutes).', rows: [1] }],
        why: 'You are 50 gpm short, so the level falls about 4 points a plant-minute. A low level trips the reactor (an automatic shutdown) at 17 %, because the steam generator is what carries the core heat away.',
          aim: 'A small difference between the flows adds up.',
          control: 'Feed Pumps', target: 'STEAM GENERATOR LEVEL 60 % or lower',
          trend: ['sg_level', 'fw_flow', 'steam_flow'], window: 900,
          cmd: { action: 'set_feed_pump_speed', pct: 45 }, hold: 240, wait_hint: false,
          accs_ordered: true,
          accs: [{ p: 'fw_flow_normalized', op: '<', v: 0.465,
                   hl: ['SG Feed Rate'], hl_watch: ['Feed Flow', 'Steam Flow'], wait_speed: 1,
                   tick: 'FEED FLOW below 465 gpm',
                   label: 'FEED FLOW near 450 gpm' },
                 { p: 'sg_level_pct', op: '<', v: 60.5,
                   hl: [], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'], wait_speed: 5,
                   tick: 'STEAM GENERATOR LEVEL 60 % or lower',
                   label: 'STEAM GENERATOR LEVEL 60 % or lower' }],
          hl: ['SG Feed Rate'], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'] },
        { text: 'Feed more to raise the level, then stop it at 65 %.',
          do: [{ t: 'Type 550 in the SG FEED box and press Enter.', rows: [0, 1], until: { p: 'feed_asked_pct', op: '~', v: 55, tol: 0.5 } },
               { t: 'Wait for STEAM GENERATOR LEVEL to read 65 % (about 2 plant-minutes). It dips a point or two first.', line: 'Wait for STEAM GENERATOR LEVEL to read 65 %. It dips a little first.', rows: [1] },
               { t: 'Type 500 in the SG FEED box and press Enter. The level then stops rising.', rows: [2] }],
        why: 'Extra feed raises the level. Setting the feed back to 500 is what stops the rise. Match the flows first, then check whether the level is where you want it.',
          aim: 'More feed raises the level. Matched feed holds it still.',
          control: 'Feed Pumps', target: 'STEAM GENERATOR LEVEL 65 % or higher, FEED FLOW 500 gpm',
          trend: ['sg_level', 'fw_flow', 'steam_flow'], window: 900,
          cmd: { action: 'set_feed_pump_speed', pct: 55 }, hold: 300, wait_hint: false,
          replay_then: { after_acc: 1, cmd: { action: 'set_feed_pump_speed', pct: 50 } },
          accs_ordered: true,
          accs: [{ p: 'fw_flow_normalized', op: '>', v: 0.535,
                   hl: ['SG Feed Rate'], hl_watch: ['Feed Flow', 'Steam Flow'], wait_speed: 1,
                   tick: 'FEED FLOW above 535 gpm',
                   label: 'FEED FLOW near 550 gpm' },
                 { p: 'sg_level_pct', op: '>', v: 64.5,
                   hl: [], hl_watch: ['SG Level', 'Feed Flow'], wait_speed: 5,
                   tick: 'STEAM GENERATOR LEVEL 65 % or higher',
                   label: 'STEAM GENERATOR LEVEL 65 % or higher' },
                 { p: 'fw_flow_normalized', op: '~', v: 0.5, tol: 0.015,
                   hl: ['SG Feed Rate'], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'], wait_speed: 1,
                   note: 'A level near 70 % is fine. If the level reaches 75 %, an alarm lights: Steam Generator Level High. Type 450 until the level is back near 65 %, then 500.',
                   tick: 'FEED FLOW near 500 gpm',
                   label: 'FEED FLOW near 500 gpm' }],
          hl: ['SG Feed Rate'], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'] },
        { text: 'Raise the load and watch the level rise first, then fall.',
          do: [{ t: 'Type 30 in RATE (TURBINE-GENERATOR card) and press Enter.', rows: [0], until: { p: 'load_rate_mwe_min', op: '~', v: 30, tol: 0.5 } },
               { t: 'Type 60 in LOAD and press Enter.', rows: [1, 2], until: { p: 'load_cmd_mwe', op: '~', v: 60, tol: 0.5 } },
               { t: 'Leave SG FEED alone. STEAM GENERATOR LEVEL first rises a point or two.', rows: [1] },
               { t: 'Wait for STEAM GENERATOR LEVEL to read 60 % or lower, then go on at once.', rows: [2] }],
        why: 'The turbine draws more steam, which lowers the pressure in the steam generator. More steam bubbles form in the boiling water and take up room, so the level rises even though there is less water inside. Operators call this swell. Within a plant-minute the missing water shows and the level drops fast. If you cut the feed while the level rises, the drop is worse.',
          aim: 'At first the level rises because steam bubbles swell the water.',
          control: 'Turbine Load', target: 'OUTPUT 60 MWe, STEAM GENERATOR LEVEL 60 % or lower',
          trend: ['sg_level:both', 'fw_flow', 'steam_flow'], window: 600,
          cmd: { action: 'set_load_rate', mwe_per_min: 30 }, hold: 150, wait_hint: false,
          replay_then: { after_acc: 0, cmd: { action: 'set_load_target', mwe: 60 } },
          wait_speed: 1, speed_text: true,
          accs_ordered: true,
          accs: [{ p: 'load_rate_mwe_min', op: '~', v: 30, tol: 0.5,
                   hl: ['Load Rate'], hl_watch: ['Turbine Load'],
                   tick: 'RATE 30 MW/min',
                   label: 'RATE reads 30 MW/min' },
                 /* no upper bound on purpose: a band left the player who typed 65 on this step with the feed at 500, and the reactor tripped at 262 s
                  * (MEASURED). Step 5's feed row stands down for any load but 60 */
                 { p: 'mwe_output', op: '>', v: 58.5,
                   hl: ['Load Setpoint'], hl_watch: ['Turbine Load', 'SG Level', 'Steam Flow'],
                   note: 'The dashed line on the chart is the amount of water.',
                   tick: 'OUTPUT near 60 MW',
                   label: 'OUTPUT 60 MW' },
                 { p: 'sg_level_pct', op: '<', v: 60.5,
                   /* AUTO pressed early, or the feed raised to match by hand, holds the level above 60 for good (MEASURED 61.4 to 64.8 %) */
                   overtaken: { p: 'feed_coupled', op: '>', v: 0, or: [{ p: 'fw_flow_normalized', op: '>', v: 0.585 }], live: true, label: 'the feed was already raised, so the level will not fall that far' },
                   hl: [], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'],
                   note: 'With STEAM FLOW at 600 gpm and FEED FLOW left at 500, the level drops about 9 points a plant-minute. Left alone, the reactor trips about 6 plant-minutes after the load change.',
                   tick: 'STEAM GENERATOR LEVEL 60 % or lower',
                   label: 'STEAM GENERATOR LEVEL 60 % or lower' }],
          hl: ['Load Rate', 'Load Setpoint'], hl_watch: ['Turbine Load', 'SG Level', 'Feed Flow', 'Steam Flow'] },
        { text: 'Switch the feed pumps back to AUTO.',
          do: [{ t: 'Press AUTO on the SG FEED card.', rows: [0] },
               { t: 'Wait for STEAM GENERATOR LEVEL to settle near 65 % (about 3 plant-minutes). It may reach 69 % first.', rows: [1, 2, 3] },
               { t: 'AUTO is not lit on the SG FEED card. Press AUTO.', rows: [1, 2, 3], fix: true, when: { p: 'feed_coupled', op: '<', v: 0.5 } }],
        why: 'AUTO watches three things: level, steam flow and feed flow. It matches feed to steam at once, then adds a little more to bring the level back. It depends mostly on the two flows, so the swell does not make it cut the feed.',
          aim: 'AUTO does the same job you did, but sooner.',
          control: 'Feed Pumps', target: 'AUTO lit on the SG FEED card, STEAM GENERATOR LEVEL 63 % or higher',
          trend: ['sg_level:both', 'fw_flow', 'steam_flow'], window: 900,
          cmd: { action: 'set_feed_coupled', active: true }, hold: 360, wait_hint: false,
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_feed_coupled', active: true }, p: 'feed_coupled', op: '>', v: 0,
                   hl: ['SG Feed AUTO'], hl_watch: ['Feed Pumps'], wait_speed: 1,
                   note: 'The level keeps falling until you press AUTO. FEED FLOW jumps above 600 gpm at first, then falls back as the level recovers.',
                   tick: 'AUTO lit on the SG FEED card',
                   label: 'AUTO lit on the SG FEED card' },
                 /* > 62.5 first, so the speed line and the ask stand while the level is still climbing */
                 { p: 'sg_level_pct', op: '>', v: 62.5,
                   hl: [], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'], wait_speed: 5,
                   tick: 'STEAM GENERATOR LEVEL 63 % or higher',
                   label: 'STEAM GENERATOR LEVEL 63 % or higher' },
                 /* feed stands at 500 until AUTO is pressed, so nothing before the press can count toward this hold */
                 /* bands: AUTO pressed 150 s late undershoots to 580 gpm and overshoots to 68.8 % (10 seeds) */
                 /* feed follows the load, 10 gpm a MW: LOAD moved off 60 here, the row can never tick (critic round 2, 9 of 9 rides). MEASURED: 58 and 62 tick, 57 does not.
                  * `latch`: LOAD lowered while Continue is lit must not put it out; the level row below stays a hold */
                 { cont: true, p: 'fw_flow_normalized', op: '~', v: 0.6, tol: 0.03, hold_s: 60, latch: true,
                   overtaken: { p: 'load_target_mwe', op: '<', v: 58, or: [{ p: 'load_target_mwe', op: '>', v: 62 }], live: true, label: 'LOAD is not at 60 MW, so the feed settles at another flow' },
                   tick: 'FEED FLOW near 600 gpm for a plant-minute',
                   label: 'FEED FLOW holding near 600 gpm' },
                 /* the same relief here: with the 60 s hold stood down, Continue lights while the level is still on its way to 69 to 71 % (MEASURED) */
                 { cont: true, p: 'sg_level_pct', op: '~', v: 65, tol: 4.5,
                   overtaken: { p: 'load_target_mwe', op: '<', v: 58, or: [{ p: 'load_target_mwe', op: '>', v: 62 }], live: true, label: 'LOAD is not at 60 MW, so the level is still settling' },
                   tick: 'STEAM GENERATOR LEVEL near 65 %',
                   label: 'STEAM GENERATOR LEVEL near 65 %' }],
          hl: ['SG Feed AUTO'], hl_watch: ['Feed Pumps', 'SG Level', 'Feed Flow', 'Steam Flow'] },
        { text: 'Lower the load and let AUTO control the feed.',
          do: [{ t: 'Type 50 in LOAD and press Enter.', rows: [0], until: { p: 'load_cmd_mwe', op: '~', v: 50, tol: 0.5 } },
               { t: 'Wait for STEAM GENERATOR LEVEL near 65 % and FEED FLOW near 500 gpm (about 4 plant-minutes).', rows: [1, 2] },
               { t: 'AUTO is not lit on the SG FEED card. Press AUTO.', rows: [1, 2], fix: true, when: { p: 'feed_coupled', op: '<', v: 0.5 } },
               { t: 'Type 5 in RATE and press Enter, as it was at the start.', rows: [3], until: { p: 'load_rate_mwe_min', op: '~', v: 5, tol: 0.5 } }],
        why: 'This is the same effect in reverse. The turbine draws less steam, so pressure in the steam generator rises. The bubbles collapse and the level falls, even though the water is still there. Operators call this shrink. AUTO lowers the feed to match, and the level comes back.',
          aim: 'This is the same kind of load change, but this time AUTO controls the feed.',
          control: 'Turbine Load', target: 'OUTPUT 50 MWe, FEED FLOW near 500 gpm, STEAM GENERATOR LEVEL near 65 %',
          trend: ['sg_level:both', 'fw_flow', 'steam_flow'], window: 900,
          cmd: { action: 'set_load_target', mwe: 50 }, hold: 360, wait_hint: false,
          replay_then: { after_acc: 1, cmd: { action: 'set_load_rate', mwe_per_min: 5 } },
          accs_ordered: true,
          accs: [/* a band, for the row after it: at 45 or 47 MW the feed never settles near 500. Held 10 s: a load on its way to 45 crosses the band in 7 */
                 { p: 'mwe_output', op: '~', v: 50, tol: 1.5, hold_s: 10,
                   hl: ['Load Setpoint'], hl_watch: ['Turbine Load', 'SG Level', 'Feed Flow'], wait_speed: 1,
                   note: 'The dashed line on the chart is the amount of water. It rises while the level reading falls.',
                   tick: 'OUTPUT near 50 MW',
                   label: 'OUTPUT 50 MW' },
                 /* FEED FLOW, not the level: feed stands at 600 until the load comes down, so the flat minutes before a late LOAD press cannot
                  * count. A steady level row did count them, and read settled in mid-shrink. On the way down feed crosses 520 to 480 in under
                  * 45 s, half the hold. */
                 { p: 'fw_flow_normalized', op: '~', v: 0.5, tol: 0.02, hold_s: 90,
                   hl: [], hl_watch: ['SG Level', 'Feed Flow', 'Steam Flow'], wait_speed: 5,
                   note: 'This step waits until FEED FLOW has stayed near 500 gpm for one and a half plant-minutes. The level falls about 3 points first, then rises.',
                   tick: 'FEED FLOW near 500 gpm',
                   label: 'FEED FLOW holding near 500 gpm' },
                 { cont: true, p: 'sg_level_pct', op: '~', v: 65, tol: 3.5, tick: 'STEAM GENERATOR LEVEL near 65 %', label: 'STEAM GENERATOR LEVEL near 65 %' },
                 { p: 'load_rate_mwe_min', op: '~', v: 5, tol: 0.5,
                   hl: ['Load Rate'], hl_watch: ['Turbine Load'], wait_speed: 1,
                   tick: 'RATE 5 MW/min',
                   label: 'RATE reads 5 MW/min' }],
          hl: ['Load Setpoint', 'Load Rate'], hl_watch: ['Turbine Load', 'SG Level', 'Feed Flow', 'Steam Flow'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'The plant is at half load again, with SG FEED in AUTO and STEAM GENERATOR LEVEL near 65 %. The level holds when feed equals steam. After a load change the level moves the other way first.',
    },
    {
      id: 'pwr_lower_power', category: 'power', manual_ref: 'PWR-N08', next: 'pwr_shutdown',
      title: 'Mode 1, At Power — lower the load to 15 MW',
      purpose: 'Bring the plant down from full power to low power in stages. In each stage you lower the turbine\'s LOAD first and let the reactor follow it down. Then you insert rods so AVG COOLANT TEMPERATURE does not stay above its band, the range where its number reads green. About 20 to 50 plant-minutes.',
      from: 'hot_full_power',
      prereq: ['Reactor at power: REACTOR POWER above 10 % (auto-checked).', 'Turbine running: OUTPUT above 5 MW (auto-checked).', 'SG FEED in AUTO.'],
      precond: [
        { p: 'power_pct', op: '>', v: 10, text: 'Reactor at power: REACTOR POWER above 10 %' },
        { p: 'mwe_output', op: '>', v: 5, text: 'Turbine running: OUTPUT above 5 MW' },
      ],
      /* ⚠ THE OWNER'S STEP FORMAT (2026-09-24, "Adopt the format for the other walkthroughs.";
       * the reference is `pwr_startup` and `Blueprint/walkthrough_steps/02_mode3_to_mode1.md`).
       * This block is word for word `Blueprint/walkthrough_steps/04_lower_power.md`: each step's
       * `text` is the goal line, each lettered substep is one HEAD `accs` entry (`ask` = its
       * action, `note`, `wait_speed` = its "Suggested time warp"), each further `()` line is a
       * `cont` row, and `why` is the Background. Every step sets `wait_hint: false` because its
       * substeps print their own speed line. The count stays 6; no grading value moved — the
       * rows are the old ones, regrouped. Speed provenance and every measurement behind this
       * port are in that file's Notes (reconcile record 2026-09-24, wt-lower).
       * WHAT / WHY / HOW BRING-DOWN (2026-09-25, `exp/p2-lower`): `aim` = the italic WHY; every
       * check-off row is now its own lettered substep (15 heads, no `cont` left), so each former
       * `cont` power / OUTPUT row carries its own `ask`, and the Tavg rows moved from 4b/5b/6b to
       * 4c/5c/6c. Step 3's shared 5× sits ONCE on the step (`wait_speed` + `speed_text`, its
       * Note the step `note`); in step 2 and in 4-6 a/b share 10×, drawn under b (a falls back
       * to the step's rung), and c is 5×. No predicate or threshold moved. */
      steps: [
        /* THE SHORT FORM (`do`, `alarm`, `tick`, `more_if`; see RD.CklShort at the end of this file). OWNER, 2026-12-24: "I like the shorter
         * version of the walkthrough steps you showed me. We should do as you suggest for both desktop and phone versions". The rows, their order
         * and every threshold are the old ones; the rows carry no `ask`, because the numbered actions are the only place an action is written. */
        { text: 'Start adding boron before you lower the load.',
          do: [{ t: 'Type 680 in the BORON box, or BORON CHEM plus 30 if that is more, and press Enter.', t_num: 'Type {num} in the BORON box and press Enter.', num: { p: 'boron_ppm', from: 650, plus: 30, else: 680 }, rows: [0] }],   /* the larger of the two IS the label's rule: 680 below 650 ppm, the reading plus 30 at 650 or more */
        why: 'Lowering power is the reverse of raising it. As the fuel and the water cool, the reaction gets stronger, so something has to hold it back. Boron does part of that, and the rods do the rest.',
          aim: 'Lowering power strengthens the reaction. Boron holds it back but takes time to act, so it starts first.',
          control: 'Boron control', target: 'BORON target 680 ppm, or BORON CHEM plus 30 ppm at 650 or more',
          /* MEASURED (#753, full stack from this leg's own initial condition): boration runs at a flat
           * 3.00 ppm/min, so 612 ppm to 680 is about 23 plant-minutes, not "about half" of a plant-hour. Same
           * measurement as the cooldown leg's step 1; see the note there for why boration does not
           * taper the way dilution does. Nothing grades on it (the step holds 30 s and carries no
           * acceptance on boron), so the number is the player's planning figure only. */
          /* THE AUTHORED `wait_hint` (a planning figure) CAME OUT in the
           * 2026-09-24 port: it was agent prose, not in the owner's step file, and 1a now prints
           * its own speed line. The GRADING IS UNCHANGED: the step graded on SEEING this command
           * (a bare `cmd`, no acceptance); the cmd-kind entry below is that same observation,
           * family-matched the same way, given the owner's substep text. MEASURED, live runtime,
           * `hot_full_power`, seed 42: not met at step entry, met 2 s after the press. */
          wait_hint: false,
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 680 }, hold: 30,
          /* #807 item 2 (2026-09-26, the Mode 3 to Mode 1 template): the note's "Check ON is lit ...
           * first" was an instruction inside a Note; it is its own check-off now, 1a, graded on the
           * ON lamp exactly as `pwr_raise_power` 3a (the channel is defaultOn: met on entry, a
           * confirm with an inline recovery). 1b is the old row, unchanged. */
          wait_speed: 1, speed_text: true,
          /* row 3 (2026-12-14): the ON row went with the ON button. */
          accs: [/* #870: two routes, two numbers; one row grades either (instructor_layer boron_target_descent_err_ppm).
                  * 680 from `hot_full_power` (OWNER, 2026-12-11, #879: "yes"; was 719, where a player cutting 180 plant-s
                  * apart ended at 539 degF). From the climb or the hold the startup's 920 was worse: that player tripped on
                  * PZR level (after the climb) or ended at 472 degF (after the hold). +30 ppm over BORON CHEM ends
                  * 555-556 degF, cutting 60 / 180 / 300 plant-s apart, on every way in (2026-12-11, seeds 42 / 7). */
                 { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 680 }, p: 'boron_target_descent_err_ppm', op: '<', v: 0.5, exact: true,
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'],
                   tick: 'BORON number set',
                   label: 'BORON target reads 680 ppm, or BORON CHEM plus 30 ppm at 650 or more' }],
          hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
        /* ================= TWO STEPS, BECAUSE THE ORDER IS THE LESSON (#736) ==================
         * *(OWNER, #724 item 18: "this step has yuou put rods in after lowering turbine output to
         * 75%. the problem is that it doesnt mater what order you do things it will end up
         * checking off in the wrong order so it looks like im good but the temperature gets to
         * dangerous levels when lowering tubine output since it checks off the temperature and
         * reactor following down steps befgore you even lower turbine load. this should probably
         * be two steps, 1. lower tubeine load, 2. insert rods to follow. could we add timing
         * controls to the checkoffs so that it wont check off temperature until turbine load is
         * down?")*
         *
         * THE SPLIT IS THE TIMING CONTROL. Grading is sequential per step, so putting the load
         * drop and the rod trim in two steps makes the trim ungradable until the drop is checked
         * off — no new mechanism needed, and it is what the owner asked for in the same sentence.
         *
         * AND THE ENTRIES ARE TWO-SIDED WHERE THE PLANT'S ENTRY STATE SATISFIES A FLOOR.
         * `_gradeAccs` LATCHES every entry except a `~` band, and this leg starts at 100 MWe, so
         * #715's `mwe_output > 70` floor was MET on the first tick of the step and latched there.
         * MEASURED (full stack, this leg's own `from`, 60x, `inbox/724/item18d.js`): a player who
         * does the step's SECOND half and not its first — borate, insert 40 steps, never touch
         * LOAD — drives the plant to a STEAM GENERATOR LOW-LOW LEVEL scram at t = 2256 s, and
         * 21 s later this step CHECKED ITSELF OFF on 1.37 % power and 0.00 MWe. #715's floor
         * catches a plant that was already dead when the leg started; it cannot catch one that
         * dies during the step. A `~` band re-grades for ever and cannot.
         *
         * THE TEMPERATURE EXCURSION THE REPORT NAMES IS REAL BUT SMALL, and that is recorded
         * rather than acted on. MEASURED (`inbox/724/item18_split.js`): dropping LOAD 100 -> 75
         * MWe with no rod motion peaks AVG COOLANT TEMPERATURE at 584.0 degF at t = 84 s, a rise
         * of 3.7 degF, and at 300 s it sits 9.4 degF ABOVE the tile's green band (581.2 degF
         * against a 571.8 degF programme). It reaches no protection setpoint and does not scram.
         * Out of band, not dangerous — the dangerous part was the check-off. */
        { text: 'Lower the load to 75 MW. The reactor follows the turbine.',
          do: [{ t: 'RATE reads above 5. Type 5 in RATE and press Enter.', rows: [0, 1, 6], fix: true, until: { p: 'load_rate_mwe_min', op: '<', v: 5.01 } },
               { t: 'Type 75 in LOAD and press Enter.', rows: [0, 1], until: { p: 'load_cmd_mwe', op: '~', v: 75, tol: 0.5 } },
               { t: 'Follow the rule below until OUTPUT is steady near 75 MW and the water is below 577 °F.', line: 'Wait until OUTPUT is steady near 75 MW and the water is below 577 °F.', rows: [0, 1, 2, 3, 4, 5] },
               { t: 'If AVG COOLANT TEMPERATURE reads 577 °F or more, tap INSERT 3 times (CONTROL column).', n: -3, rows: [0, 1, 2, 3], when: [{ p: 'tavg_c', op: '>=', v: 302.5 }, { p: 'load_cmd_mwe', op: '~', v: 75, tol: 0.5 }], line: 'The water is 577 °F or more. Tap INSERT 3 times, then wait a plant-minute.' },
               { t: 'Wait a plant-minute, then read it again.', wait_s: 60, rows: [0, 1, 2, 3], pace: true }],
          rules: 'From now on:',
          alarm: 'Alarms for high pressurizer level, low pressurizer pressure or high coolant temperature are normal here.',
          more_if: [{ p: 'steam_dump_c7', op: '>', v: 0.5, say: 'If the STEAM DUMP card reads ARMED, More says why.' }],
        why: 'When the turbine draws less steam, less heat leaves the reactor water. The water warms, and warmer water lowers reactor power by itself. If you insert rods first, the reactor makes less heat than the turbine is still taking, and the plant cools too far.',
          aim: 'The reactor follows the turbine, so lower the load first and insert the rods second.',
          control: 'Turbine Load', target: 'OUTPUT 75 MW',
          /* the chart for this leg's relation (relations plan, lower power 2): LOAD, power, the water, and the dump that
           * takes over the load once the water runs hot. 15 min holds the whole stair at the 5x rung. */
          trend: ['power', 'tavg', 'mwe', 'dump_valve'], window: 900, pair: ['power', 'tavg'],   /* the pair FIRST: at the default chart height only two lanes fit, later series demote to numeric rows (review 2026-10-15) */
          cmd: { action: 'set_load_target', mwe: 75 }, hold: 600, wait_hint: false,   /* 300 -> 600: the old step 3's 300 s trim rides here (#825) */
          /* LAYMAN PASS 7 (2026-09-26, AGENT-DRAFTED) S-5: a LOAD cut lands at once on PWR2 (raises
           * only are rate-limited, pwr2_shell), so "about five plant-minutes" was the card's claim,
           * not the plant's. MEASURED on the chain: 100 -> 75 MW at once peaked the tile at 595.3 degF
           * with six alarms in steps 2-3; 5 MW a plant-minute with 3-step inserts above 577 degF
           * peaked 581.8 degF, none (preset 583.9 degF, none). The replay walks the ramp.
           * RE-MEASURED 2026-09-27-develop-a (second pass), dump in TAVG since startup 14c: the one cut now
           * peaks 584.8 degF with NO alarm (C-7 arms the loss-of-load dump on a >10 % step; the 5 MW walk
           * does not arm it), so the notes' "taken in one cut ... alarms" sentences on 2b/4b/5b were cut.
           * The walk WITHOUT its 3-step inserts peaks 589.3 degF: the inserts are what hold "under 587". */
          ramp: [{ action: 'set_load_target', arg: 'mwe', points: [100, 95, 90, 85, 80, 75, 75, 75, 75, 75, 75] }],   /* padded to 60 s a point over the 600 s hold (#825), as steps 3-5 */
          /* ONE STEP AGAIN, 10x (OWNER, 2026-11-03, #825: "mode 3-1 step 2b checked off before i finished lowering the
           * load. is step 3 redundant because it says to insert rods in step 2 or is step 2b redundant? steps 2, , 5, 6
           * should be 10x warp."). STEP 3 WAS THE REDUNDANT ONE: since layman pass 7 put "after each cut, insert 3 steps"
           * on 2b, steps 2 and 3 were one rod action split across two cards, and steps 4-6 already carry the same pair
           * (load with inserts, then keep inserting into the band) as one step. Its rows are 2b/2c here; the step count
           * is 5. The ORDER #736 split the step for (OWNER, #724 item 18: "could we add timing controls to the checkoffs
           * so that it wont check off temperature until turbine load is down?") is now `accs_ordered`: 2b and 2c cannot
           * latch before OUTPUT has settled at 75 MW. 2b's old row (REACTOR POWER below 95 %) is gone -- MEASURED, it
           * ticked 0.77 plant-min in, after the FIRST of five cuts (routes harness, seed 42), which is the report.
           * 10x WITH TAPS, NOT HOLDS: at 10x one plant-minute is 6 s of wall, and a held 3-step MED insert is 0.4 s
           * (MED 0.8 steps a plant-second) -- the old step 3's own measurement put the band at 43 MED steps, 5.4 s of wall
           * at 10x. A tap is one step at any rung, so the card counts taps. Numbers: TUNING_LOG 2026-11-03-develop-b. */
          wait_speed: 10,
          replay_then: { after_acc: 1, cmd: { action: 'rod_nudge', group_id: 'control', steps: -40, speed: 'normal' } },   /* the old step 3's replay insert, once OUTPUT has settled */
          accs_ordered: true,
          accs: [/* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led, one
                  * graded relation per leg; inbox/670_redesign/relations_plan.md): power follows load (Tier A, A1). The turbine
                  * leads: less steam drawn, the water warms, and the moderator coefficient walks REACTOR POWER down. Graded on the
                  * board INSTRUMENTS (Hard Rule 1: `power_range`, `tavg`). The HEAD of 2a since #825 (was a `cont` of 2b): `moves` owes its whole
                  * 60 s window, so it cannot tick on entry, and the dump is SHUT through that first minute on every route below.
                  * MEASURED 2026-10-15, routes harness, live runtime, per-grading trace, seeds 42 / 7 (gain over the window at the
                  * tick; the step's own end in brackets):
                  *   typical (5 MW a plant-minute, 3-step inserts above 577 degF) and double_load75: ticks 64 plant-s in
                  *     (~13 s wall at 5x), power -5.5 / -5.4 points, Tavg +2.2 / +1.8 degF [step 252 s, the OUTPUT row is last]
                  *   chain (part C): power -5.0 / -5.3 points, Tavg +1.8 / +1.8 degF, same first-window tick
                  *   one cut 100 -> 75 MW, seed 42 with / without inserts: ticks 64 s, -7.5 / -6.8 points, +3.5 / +3.7 degF
                  *     (seed 7 -7.4 / -6.7, +3.1 / +3.4) [68 s: the row is the last to tick, ~50 plant-s after the other two]
                  *   10 MW stairs: -10.4 points, +5.1 degF; 5 MW every 3 plant-minutes: as typical (one cut is enough)
                  *   LOAD cut 600 plant-s late (boron alone takes Tavg to 564.6 degF first): ticks 640 / 643 s, 30 s after the
                  *     cut, at -3.2 / -3.1 points, +0.55 / +1.0 degF, still growing [846 s] -- the thin one, a ramp, not a stall
                  *   inserts every minute regardless of the tile (3 steps, or 5 steps every 30 s): -5.5 to -6.1 points,
                  *     +0.66 to +2.2 degF
                  * THE ROW-LEVEL `overtaken`: a player who drives rods ahead of the load (10 steps every 30 s, or 5 every 20 s)
                  * takes power down with the water COOLING (best 60 s Tavg gain +0.2 degF on the first; +1.2 degF on the
                  * second, met on single gradings only, never the three in a row that latch), so the relation never holds; without it the step stranded and those routes drove on to a safety injection on low
                  * steam pressure. Overtaken at power under 85 %: armed at 2.2 / 2.3 plant-min there (84.0-84.8 %), and never
                  * before the tick on any route above (lowest power at the tick 89.3 %, one cut). Also recorded, not acted on:
                  * the steam dump (TAVG mode since Mode 3 to Mode 1 14c) OPENS at the 80 MW cut on the typical
                  * route (39 % at 200 s, 40 % at 75 MW, shut again by ~500 s) and power comes back UP 83.8 -> 88.6 % while Tavg
                  * falls -- the dump, not the reactor, takes that load, which is why the relation is graded on the first
                  * minute after a cut and not on where power settles. CURRICULUM.md's A1 row ("dump shut throughout", 100 ->
                  * 80 MW) was measured on the free-play lineup, not this one.
                  * REVIEW MARGINS (2026-10-15, reviewer scripts, 17 late-cut runs): the +0.5 degF floor sits between the rods-lead
                  * routes' best Tavg gain, +0.485 degF, and the real routes' minimum at latch, +0.574 degF; the 85 % overtaken sits
                  * under power at latch 87.5-89.5 % (late single 25 MW cut) and 94.2 % (typical). Thresholds kept (coordinator's call). */
                 { p: 'power_pct', op: 'moves', dir: 'down', v: 3, window: 60, with: { p: 'tavg_c', dir: 'up', v: 0.278 },
                   overtaken: { p: 'power_pct', op: '<', v: 85,
                     label: 'the rods took REACTOR POWER down ahead of the load, so AVG COOLANT TEMPERATURE fell instead of rising' },
                   tick: 'REACTOR POWER falling while the water warms',
                   note: 'At the turbine card\'s RATE of 5 MW/min, OUTPUT comes down in 5 plant-minutes (30 seconds at 10×) and the steam dump stays shut. A faster RATE makes the steam dump ready to open (its card reads ARMED), and step 5 resets it. INSERT is in the CONTROL column. The inserts keep AVG COOLANT TEMPERATURE under about 593 °F. You may see three alarms as OUTPUT nears 75 MW: Pressurizer Level Above Program, Pressurizer Level High and Coolant Temperature Above Program. The water is hot, so it takes up more room. This is normal, and they clear once the inserts cool the water.',   /* #881 measured 5 MW a plant-minute arming C-7 when each cut landed whole; since #959 the LOAD box walks at RATE (default 5 %/min) and the C-7 signal stays under its 5 %/min arm */
                   wait_speed: 10,
                   label: 'On the chart, REACTOR POWER falls 3 points within 1 plant-minute while AVG COOLANT TEMPERATURE rises' },   /* graded at +0.5 degF; the label states no decimal the tiles cannot draw (whole degF; review 2026-10-15, guide U3) */
                 { cont: true, p: 'mwe_output', op: '~', v: 75, tol: 2, tick: 'OUTPUT near 75 MW',
                   label: 'OUTPUT settled near 75 MW',
                   /* #965 sweep: LOAD typed 15 instead of 75 (route load15_at_2): OUTPUT walks past 75 and the step waits until
                    * the player retypes it, with nothing said. The fix is one entry, so the notice names it, not a Rewind. */
                   strand: { p: 'load_target_mwe', op: '<', v: 73, rewind_to: 2,
                     text: 'LOAD reads below 75 MW, so OUTPUT falls past 75 and this step cannot finish. Type 75 in LOAD and press Enter. Starting the step over also works: {rewind}',
                     industry: 'TURBINE LOAD TARGET BELOW 75 MWe. Reset the load target to 75 MWe, or: {rewind}' } },
                 /* THE CUTS ARE DONE AND THE RISE HAS HAPPENED (OWNER, 2026-11-03, #825: "I think the issue is that it saw
                  * the temperature was below 577 and check it off before it raised above 577"). A latching `<` trim row
                  * graded the moment OUTPUT reached the target caught Tavg BEFORE the last cut's heat arrived (#736: the
                  * peak lands ~84 s after a cut). `stopped` on the operator's LOAD target (`control_state.load_target_mwe`;
                  * a cut lands whole, so the target moves only when the player cuts) is "no cut for 120 plant-s", exactly.
                  * It re-grades, so a further cut re-opens the wait. NOT `mwe_output steady` (critic round 1, 96fbe70f): a
                  * half-means window reads steady ~20 s after the final cut when the previous level was held 120 s or more,
                  * so a player cutting every 180 s had the trim tick 10-11 s after the cut, at 573.0 degF. */
                 { p: 'load_target_mwe', op: 'stopped', v: 120,
                   hl: ['Insert'], hl_watch: ['Tavg'],
                   tick: 'LOAD left alone for 2 plant-minutes',
                   wait_speed: 10,
                   label: 'LOAD held for 2 plant-minutes' },
                 /* LAYMAN PASS 8 (2026-09-26, workbench-d) S-7, kept from the old step 3: graded at the RENDER FLOOR of 577,
                  * 302.49 degC (576.48 degF), so the tile reads 576 or less when the row ticks. */
                 { p: 'tavg_c', op: '<', v: 302.49,
                   hl_watch: ['Tavg'],
                   tick: 'AVG COOLANT TEMPERATURE below 577 °F',
                   note: 'This takes about 20 to 30 taps in all, counting the ones made while OUTPUT was falling. If you insert faster, PRIMARY PRESSURE falls toward 1775 psi, where low pressure trips the reactor. You may see an alarm: Pressurizer Pressure Low. The water shrinks as it cools, so pressure falls. This is normal.',   /* #959 walked card, MEASURED step-2 inserts, seed 42: typical, chain and climb 27, hold 21; stair players slow_cut / slow_cut_180 15 (they type in 5 MW stages); insert_x2 / rods_lead_2 are big single inserts. (#825's stair counts 30 / 15 / 21 / 18 superseded.) */
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 577 °F' },
                 { p: 'power_pct', op: '<', v: 80,
                   hl_watch: ['Reactor Power', 'Generator Output'],
                   tick: 'REACTOR POWER below 80 %',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 80 %' },
                 { cont: true, p: 'mwe_output', op: '~', v: 75, tol: 5, keep: true, tick: 'OUTPUT still near 75 MW',
                   label: 'OUTPUT still near 75 MW' },
                 /* THE RATE USED (#959, OWNER RULING 2026-12-18: "Walkthroughs grade the rate you use"). LAST in the ordered list (after every
                  * pinned row, so no index moves), so it cannot tick on entry; it re-grades, so a RATE left above 5 MWe/min holds the step until it comes back down. */
                 { p: 'load_rate_mwe_min', op: '<', v: 5.01, latch: false,
                   hl: ['Load Rate'],
                   keep: true, tick: 'RATE 5 MW/min or less',
                   note: 'Press Continue when the last check ticks: the boron keeps cooling the water. If the load falls faster than 5 MW/min, the plant takes it for a lost load and makes the steam dump ready to open (Industry: C-7, the loss-of-load arming signal). The dump then opens and holds REACTOR POWER up while the coolant runs hot.',
                   label: 'RATE 5 MW/min or less' }],
          /* WATCHDOG_SPEC §8: LOAD >= 73 (the 2b strand's own threshold; 2b's OUTPUT row is 75 +/- 2, so 74 would flag a step that completes). */
          watch: [{ id: 'lower.load_target', from: 0, until: 2, p: 'load_target_mwe', op: '>=', v: 73, grace_s: 30,
                    kind: 'fixable', fix: 'Type 75 in LOAD and press Enter', hl: ['Load Setpoint'],
                    say: { learning: 'LOAD reads below 75 MW, so OUTPUT keeps falling past the 75 MW where step 2 stops, and step 2 cannot finish.',
                           industry: 'Turbine load target below 75 MWe; the step 2 hold point cannot be met.' } }],
          hl: ['Load Setpoint', 'Insert', 'Load Rate'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power', 'Generator Output'] },
          /* BELOW THE BAND (#825 critic round 2): the slow cutter (cuts 180 plant-s apart) ends this step's trim at 557.2 /
           * 544.5 / 552.4 degF for steps 3 / 4 / 5 against bands of about 558-568 / 550-560 / 547-557 -- step 4 with NO taps at
           * all: the boration cools a plant left 12 plant-min a stage. The next cut warms it (step 5 peaks 553.1 degF). The
           * typical route ends in band (568.0 / 560.7 / 555.9 degF). Hence the b note: leave the rods, do not insert into a
           * cold plant. */
        { text: 'Lower the load to 50 MW. Insert rods to cool the water.',
          do: [{ t: 'Type 50 in LOAD and press Enter.', rows: [0], until: { p: 'load_cmd_mwe', op: '~', v: 50, tol: 0.5 } },
               { t: 'Follow the rule below until OUTPUT is steady near 50 MW and the water is below 569 °F.', line: 'Wait until OUTPUT is steady near 50 MW and the water is below 569 °F.', rows: [0, 1, 2, 3] },
               { t: 'If AVG COOLANT TEMPERATURE reads 569 °F or more, tap INSERT 5 times.', n: -5, rows: [0, 1, 2], when: [{ p: 'tavg_c', op: '>=', v: 298.06 }, { p: 'load_cmd_mwe', op: '~', v: 50, tol: 0.5 }], line: 'The water is 569 °F or more. Tap INSERT 5 times, then wait a plant-minute.' },
               { t: 'Wait a plant-minute, then read it again.', wait_s: 60, rows: [0, 1, 2], pace: true }],
          rules: 'From now on:',
          alarm: 'An alarm for low pressurizer pressure is normal here.',
          more_if: [{ p: 'steam_dump_c7', op: '>', v: 0.5, say: 'If the STEAM DUMP card reads ARMED, step 5 resets it.' }],
        why: 'STEAM GENERATOR LEVEL falls and recovers each time the load drops. That is normal, and SG FEED in AUTO handles it. COOLDOWN RATE (in the RHR column) reads below zero for most of steps 3 to 5, down to about −95 °F/hr, because the inserts are cooling the water on purpose, from 580 °F toward about 550 °F. The end of step 5 brings it back near zero.',
          aim: 'Each stage is the same two moves: turbine first, rods second.',
          control: 'Turbine Load', target: 'OUTPUT 50 MW; AVG COOLANT TEMPERATURE below 569 °F',
          cmd: { action: 'set_load_target', mwe: 50 }, hold: 720, wait_hint: false,
          /* OWNER RULING 2026-09-26 (selected "Walk them too": "5 MW per plant-minute with inserts,
           * the same pace as step 2. That is the sourced 5 %-a-minute design ramp, and it gives the
           * whole leg one pace."). The replay walks the card's pace: 5 MW a plant-minute (points 60 s
           * apart over the 720 s hold), then holds 50. Measurements: 04_lower_power.md Notes. */
          ramp: [{ action: 'set_load_target', arg: 'mwe', points: [75, 70, 65, 60, 55, 50, 50, 50, 50, 50, 50, 50, 50] }],
          /* REPLAY-ONLY (#807 item 2, 2026-09-26): on the boron makeup-path holdup plant the boration lags and the replay's load stair alone ends this step hot (step 4 569.0 degF vs < 568.5, step 5 563.0 vs < 561.5, run_checklist_pwr2, seed 42). The card's own route inserts after each cut (21-27 steps, route runner, seeds 42/7/123 and the chain); the replay stands in with one 10-step insert once OUTPUT reaches the last tread. */
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: -10, speed: 'normal' } },
          /* PAIRED (#715), AND THE PAIR IS TWO-SIDED (#736). MEASURED: mwe_output settles to
           * 50.00 by the end of this step's hold, reads 75.00 at its entry and 0 on a scram — so
           * the band is false at entry AND false on the failure, where the old `> 45` floor was
           * true at entry and latched there for the rest of the step.
           *
           * THE ROD TRIM IS GRADED HERE NOW (#739). This step and the two below it instruct a
           * rod insertion and graded only the LOAD half, so the step ticked whether or not the
           * player touched a rod — the defect #739 filed. The entry is step 3's own shape: the
           * band's TOP EDGE at THIS step's load, `trefProgram(load) + 3.5 x the 0.8 degC rod
           * lockup band` (pwr_board_wiring `tavgBand`), which at load 0.50 is 298.08 degC —
           * authored 298.1, 569 degF.
           * IT DISCRIMINATES, MEASURED on the replay three ways (seed 42, from hot_full_power):
           *   authored route (step 3's trim made, boration running)  295.76 degC  564.4 degF  PASS
           *   step 3's trim removed, boration still running          299.53 degC  571.2 degF  FAIL
           *   neither trim nor boration                              310.01 degC  590.0 degF  FAIL
           * so a player who skips the trim reds this step and steps 5 and 6 with it. One-sided
           * for step 3's reason: the boration keeps walking Tavg down and a two-sided band would
           * fall out from under a player reading at 1x. */
          /* 2026-09-24 port: the rows are regrouped under the owner's two substeps (4a load, 4b
           * rods), not re-valued. STILL UNORDERED, MEASURED: a player who inserts 20 steps FIRST
           * and then sets LOAD does not get a hollow tick here — the tile read 573.6 °F after the
           * 20 steps, 5.0 °F above this row, and the row ticked only at +542 s once the boration
           * had brought it in (seed 42). So `accs_ordered` buys nothing on this leg today. Rod
           * count range, MEASURED: 0 (the replay's full-length wait — the boration does it) to 60-64
           * (a player who inserts as soon as 4a ticks, seeds 42/7/99); the note keeps his 20 as its low end.
           * SUPERSEDED 2026-09-26 (walked card): 21-27 steps, 04_lower_power.md Notes. */
          wait_speed: 10, accs_ordered: true,   /* 5 -> 10x and ORDERED (OWNER, 2026-11-03, #825, see step 2): the insert rule rides on a with the cuts; b keeps inserting into the band once OUTPUT has settled; c checks REACTOR POWER followed, and cannot tick before the cuts AND the trim are done (owner, 2026-11-03, #825: 'it checked it off before I finished lowering load to the point temp raised above 577'). Taps, not held MED pulls, at 10x. */
          /* OUTPUT +/-2 (was +/-5), as step 2: at +/-5 the 55 MW stair tread (54.8 on the gauge) met
           * the row and the next reading (55.07) un-ticked it, MEASURED on the walked route. */
          /* THE WALKED LOAD (#959, 2026-12-18): LOAD is typed once and walks at RATE, so C-7 never arms at 5 MW/min and the steam dump no
           * longer carries the heat a 5 MW cut handed it; the rods do. Steps 4 and 5 then type RATE 2 (round 2, coordinator lifted "no RATE
           * change"). MEASURED, route runner seed 42 [7], step 4 at RATE 5 / 8 taps: chains 565.5-566.9 degF, steam 1018-1037 psia; the margin
           * was narrow both ways (6 taps: SG PRESS HIGH 1069-1070 psia on chain and climb; 7 taps: PZR PRESS LOW on the chains; 32 taps at a
           * 561 degF reading: COOLDOWN RATE HI -99 degF/hr on typical 42). At RATE 2 / 5 taps: chains 565.3-566.1 degF, steam 989-993 psia;
           * typical -86 [-91] degF/hr; 6 taps -87 / 1016; inserting from 561 degF -91, from 559 degF -97 [-96], no alarm. RATE 3 / 5 taps:
           * steam 1003-1027 psia in step 4 but SG PRESS HIGH on all four chains in step 5 (1065-1068 psia). */
          accs: [{ p: 'mwe_output', op: '~', v: 50, tol: 2, tick: 'OUTPUT near 50 MW',
                   /* NEAR-MISS SWEEP (2026-12-21, WR_NEAR): the step 2 inserts still cool the water as this step opens; the pressurizer outsurges
                    * and PRIMARY PRESSURE dips through the 2150 psi Pressurizer Pressure Low setpoint (true 2115 psia, chain seed 7). On the three
                    * chains the alarm lights in step 2 or in step 3, by a few psi either way: MEASURED first lit in step 3 on chain seeds 2, 11, 13,
                    * 123 and climb seeds 7, 1, 13; on chain 42 / 7 / 4242 lit in step 2, closest unlit approach in step 3 1.4 / 1.2 / 1.9 psi
                    * (sigma 2.9 psi). Standalone it stays 36.6-38.1 psi clear (seeds 42, 7, 4242), hence "can". Plant-true: "If the RCS temperature
                    * decreases, the contraction of the coolant produces an outsurge from the pressurizer. This is accommodated by an expansion of
                    * the steam bubble and a corresponding decrease in steam density and pressure" (WTSM 3.2, ML11223A213). INJECTION lower_3_ppl_unnamed. */
                   note: 'OUTPUT comes down in 5 plant-minutes. The inserts keep AVG COOLANT TEMPERATURE under about 582 °F. You may see an alarm: Pressurizer Pressure Low. The water shrinks as it cools, so pressure falls. This is normal, and it clears by itself as PRIMARY PRESSURE recovers.',
                   wait_speed: 10,
                   label: 'OUTPUT settled near 50 MW' },
                 /* THE CUTS ARE DONE AND THE RISE HAS HAPPENED (OWNER, 2026-11-03, #825: "I think the issue is that it saw
                  * the temperature was below 577 and check it off before it raised above 577"). A latching `<` trim row
                  * graded the moment OUTPUT reached the target caught Tavg BEFORE the last cut's heat arrived (#736: the
                  * peak lands ~84 s after a cut). `stopped` on the operator's LOAD target (`control_state.load_target_mwe`;
                  * a cut lands whole, so the target moves only when the player cuts) is "no cut for 120 plant-s", exactly.
                  * It re-grades, so a further cut re-opens the wait. NOT `mwe_output steady` (critic round 1, 96fbe70f): a
                  * half-means window reads steady ~20 s after the final cut when the previous level was held 120 s or more,
                  * so a player cutting every 180 s had the trim tick 10-11 s after the cut, at 573.0 degF. */
                 { p: 'load_target_mwe', op: 'stopped', v: 120,
                   hl: ['Insert'], hl_watch: ['Tavg'],
                   tick: 'LOAD left alone for 2 plant-minutes',
                   wait_speed: 10,
                   label: 'LOAD held for 2 plant-minutes' },
                 { p: 'tavg_c', op: '<', v: 298.05, tick: 'AVG COOLANT TEMPERATURE below 569 °F',
                   note: 'If AVG COOLANT TEMPERATURE reads below 559 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.',
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 569 °F' },
                 { p: 'power_pct', op: '<', v: 70, tick: 'REACTOR POWER below 70 %',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 70 %' }],
          hl: ['Load Setpoint', 'Insert', 'Load Rate'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power'] },
        { text: 'Lower the load to 30 MW at 2 MW/min. At low load the reactor is slower to follow.',
          do: [{ t: 'Type 2 in RATE and press Enter.', rows: [0, 4], until: { p: 'load_rate_mwe_min', op: '<', v: 2.01 } },
               { t: 'Type 30 in LOAD and press Enter.', rows: [0], until: { p: 'load_cmd_mwe', op: '~', v: 30, tol: 0.5 } },
               { t: 'Follow the rule below until OUTPUT is steady near 30 MW and the water is below 562 °F.', line: 'Wait until OUTPUT is steady near 30 MW and the water is below 562 °F.', rows: [0, 1, 2, 3] },
               { t: 'If AVG COOLANT TEMPERATURE reads 562 °F or more, tap INSERT 5 times.', n: -5, rows: [0, 1, 2], when: [{ p: 'tavg_c', op: '>=', v: 294.17 }, { p: 'load_cmd_mwe', op: '~', v: 30, tol: 0.5 }], line: 'The water is 562 °F or more. Tap INSERT 5 times, then wait a plant-minute.' },
               { t: 'Wait a plant-minute, then read it again.', wait_s: 60, rows: [0, 1, 2], pace: true }],
          rules: 'From now on:',
          alarm: 'An alarm for low pressurizer pressure is normal here.',
          more_if: [{ p: 'steam_dump_c7', op: '>', v: 0.5, say: 'If the STEAM DUMP card reads ARMED, step 5 resets it.' },
                    { p: 'steam_pressure_mpa', op: '>', v: 7.136, say: 'If SG PRESS reads high, More says why.' }],
        why: 'The band is where AVG COOLANT TEMPERATURE belongs at the present load. It is about 5 °F either side of a target that falls from 580 °F at full load toward 547 °F at no load. Inside the band the tile\'s number reads green. If the plant stays hot at low load, the extra heat goes to the condenser through the steam dump. PRESSURIZER LEVEL falls too, from about 60 % at full load to about 30 % by the end of step 5, because the water shrinks as it cools and the target level falls with it.',
          aim: 'The band where AVG COOLANT TEMPERATURE reads green gets lower as the load falls, so the rods keep going in.',
          control: 'Turbine Load', target: 'OUTPUT 30 MW; AVG COOLANT TEMPERATURE below 562 °F',
          cmd: { action: 'set_load_target', mwe: 30, mwe_per_min: 2 }, hold: 900, wait_hint: false,
          /* OWNER RULING 2026-09-26 ("Walk them too"), as step 4: 5 MW a plant-minute, then 30. */
          ramp: [{ action: 'set_load_target', arg: 'mwe', with: { mwe_per_min: 2 }, points: [50, 45, 40, 35, 30, 30, 30, 30, 30, 30, 30] }],
          /* REPLAY-ONLY (#807 item 2, 2026-09-26): on the boron makeup-path holdup plant the boration lags and the replay's load stair alone ends this step hot (step 4 569.0 degF vs < 568.5, step 5 563.0 vs < 561.5, run_checklist_pwr2, seed 42). The card's own route inserts after each cut (21-27 steps, route runner, seeds 42/7/123 and the chain); the replay stands in with one 10-step insert once OUTPUT reaches the last tread. */
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: -10, speed: 'normal' } },
          /* PAIRED (#715), TWO-SIDED (#736). MEASURED: 30.00 at the end of this hold, 50.00 at
           * its entry, 0 on a scram.
           * ROD TRIM GRADED (#739) — see the step above for the derivation and the three-way
           * discrimination run. Band top at load 0.30 is 294.38 degC; authored 294.4, 562 degF.
           * MEASURED at the end of this hold: authored route 290.44 degC (554.8 degF) PASS,
           * step 3's trim removed 295.36 degC (563.6 degF) FAIL. */
          /* 2026-09-24 port — regrouped, not re-valued (see step 4). Rod count range, MEASURED:
           * 0 (the replay's full wait) to 45-46 (a player who inserts as soon as 5a ticks, seeds 42/7/99).
           * SUPERSEDED 2026-09-26 (walked card): 15-21 steps, 04_lower_power.md Notes. */
          wait_speed: 10, accs_ordered: true,   /* 5 -> 10x and ORDERED (OWNER, 2026-11-03, #825, see step 2): the insert rule rides on a with the cuts; b keeps inserting into the band once OUTPUT has settled; c checks REACTOR POWER followed, and cannot tick before the cuts AND the trim are done (owner, 2026-11-03, #825: 'it checked it off before I finished lowering load to the point temp raised above 577'). Taps, not held MED pulls, at 10x. */
          accs: [{ p: 'mwe_output', op: '~', v: 30, tol: 2, tick: 'OUTPUT near 30 MW',
                   note: 'At 2 MW/min, OUTPUT comes down in 10 plant-minutes. At low load the reactor is slower to follow the turbine. At 5 MW/min the coolant gets hot enough to light the steam generator pressure alarm (SG PRESS HI). The inserts keep AVG COOLANT TEMPERATURE under about 570 °F. You may see an alarm: Pressurizer Pressure Low. This is normal.',
                   wait_speed: 10,
                   label: 'OUTPUT settled near 30 MW' },
                 /* THE CUTS ARE DONE AND THE RISE HAS HAPPENED (OWNER, 2026-11-03, #825: "I think the issue is that it saw
                  * the temperature was below 577 and check it off before it raised above 577"). A latching `<` trim row
                  * graded the moment OUTPUT reached the target caught Tavg BEFORE the last cut's heat arrived (#736: the
                  * peak lands ~84 s after a cut). `stopped` on the operator's LOAD target (`control_state.load_target_mwe`;
                  * a cut lands whole, so the target moves only when the player cuts) is "no cut for 120 plant-s", exactly.
                  * It re-grades, so a further cut re-opens the wait. NOT `mwe_output steady` (critic round 1, 96fbe70f): a
                  * half-means window reads steady ~20 s after the final cut when the previous level was held 120 s or more,
                  * so a player cutting every 180 s had the trim tick 10-11 s after the cut, at 573.0 degF. */
                 { p: 'load_target_mwe', op: 'stopped', v: 120,
                   hl: ['Insert'], hl_watch: ['Tavg'],
                   tick: 'LOAD left alone for 2 plant-minutes',
                   wait_speed: 10,
                   label: 'LOAD held for 2 plant-minutes' },
                 { p: 'tavg_c', op: '<', v: 294.16, tick: 'AVG COOLANT TEMPERATURE below 562 °F',
                   note: 'If AVG COOLANT TEMPERATURE reads below 552 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.',
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 562 °F' },
                 { p: 'power_pct', op: '<', v: 45, tick: 'REACTOR POWER below 45 %',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 45 %' },
                 /* #959 (2026-12-18): RATE 2 for the last two drops, graded last (no pinned index moves); re-grades, so a RATE left faster holds the step */
                 { p: 'load_rate_mwe_min', op: '<', v: 2.01, latch: false,
                   hl: ['Load Rate'],
                   keep: true, tick: 'RATE 2 MW/min or less',
                   label: 'RATE 2 MW/min or less' }],
          hl: ['Load Setpoint', 'Insert', 'Load Rate'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power'] },
        { text: 'Lower the load to 15 MW. Steady the temperature.',
          do: [{ t: 'Type 15 in LOAD and press Enter. Leave RATE at 2.', rows: [0, 7], until: { p: 'load_cmd_mwe', op: '~', v: 15, tol: 0.5 } },
               { t: 'Follow the rules below until OUTPUT is steady near 15 MW and the water is below 557 °F.', line: 'Wait until OUTPUT is steady near 15 MW and the water is below 557 °F.', rows: [0, 1, 2] },
               { t: 'If AVG COOLANT TEMPERATURE reads 555 °F or more, tap INSERT 4 times.', n: -4, rows: [0, 1, 2], when: [{ p: 'tavg_c', op: '>=', v: 290.28 }, { p: 'load_cmd_mwe', op: '~', v: 15, tol: 0.5 }], line: 'The water is 555 °F or more. Tap INSERT 4 times, then wait a plant-minute.' },
               { t: 'If COOLDOWN RATE (RHR column) reads below −30 °F/hr, tap WITHDRAW 5 times.', n: 5, rows: [3, 5], when: { p: 'tavg_rate_ind_c_per_hr', op: '<', v: -16.94 }, line: 'COOLDOWN RATE is below −30 °F/hr. Tap WITHDRAW 5 times, then wait a plant-minute.' },
               { t: 'If the water is below 547 °F, tap WITHDRAW 5 times.', n: 5, rows: [4], when: { p: 'tavg_c', op: '<', v: 285.83 }, line: 'The water is below 547 °F. Tap WITHDRAW 5 times, then wait a plant-minute.' },
               { t: 'Wait a plant-minute, then read it again.', wait_s: 60, rows: [0, 1, 2, 3, 4, 5], pace: true },
               /* a player who left the clock running after step 4: xenon grows for hours after a load cut, the rods run out at 627 and the water falls to 496 °F (MEASURED 2026-12-24) */
               { t: 'The water is above 561 °F. Tap INSERT 4 times.', n: -4, wait_s: 60, rows: [3, 4, 5], fix: true, when: { p: 'tavg_c', op: '>', v: 294.167 }, line: 'The water is above 561 °F. Tap INSERT 4 times, then wait a plant-minute.' },
               { t: 'The rods are at 619, near the top. Lower the BORON number by 50 ppm, once.', rows: [3, 4, 5], fix: true, line: 'Rods at 619: lower BORON by 50 ppm once, then wait up to 40 plant-minutes.',
                 when: [{ p: 'control_bank_steps', op: '>=', v: 618.5 }, { p: 'tavg_c', op: '<', v: 285.83 }] },
               { t: 'Then wait up to 40 plant-minutes for the water to warm.', rows: [3, 4, 5], fix: true, when: [{ p: 'control_bank_steps', op: '>=', v: 618.5 }, { p: 'tavg_c', op: '<', v: 285.83 }] },
               { t: 'The STEAM DUMP card reads ARMED. When AUTO turns yellow, press it.', rows: [6], fix: true, until: { p: 'steam_dump_c7', op: '<', v: 0.5 } }],
          rules: 'From now on:',
          more_if: [{ p: 'steam_dump_c7', op: '>', v: 0.5, say: 'If the STEAM DUMP card reads ARMED, More says why.' },
                    { p: 'steam_pressure_mpa', op: '>', v: 7.136, say: 'If SG PRESS reads high, More says why.' }],
        why: 'A scram, a fast shutdown, from full power changes the metal\'s temperature suddenly and stresses it. At about 11 to 16 % power the change is gentle, and the steam generator still has steam to send to the condenser afterwards.',
          aim: '15 MW, about 11 to 16 % power, is where Shutdown Part 2 trips the reactor.',
          control: 'Turbine Load', target: 'OUTPUT 15 MW; REACTOR POWER about 11 to 16 %',
          cmd: { action: 'set_load_target', mwe: 15, mwe_per_min: 2 }, hold: 900, wait_hint: false,
          /* OWNER RULING 2026-09-26 ("Walk them too"), as step 4: 5 MW a plant-minute, then 15. */
          ramp: [{ action: 'set_load_target', arg: 'mwe', with: { mwe_per_min: 2 }, points: [30, 25, 20, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15] }],
          wait_speed: 10, accs_ordered: true,   /* 5 -> 10x and ORDERED (OWNER, 2026-11-03, #825, see step 2): the insert rule rides on a with the cuts; b keeps inserting into the band once OUTPUT has settled; c checks REACTOR POWER followed, and cannot tick before the cuts AND the trim are done (owner, 2026-11-03, #825: 'it checked it off before I finished lowering load to the point temp raised above 577'). Taps, not held MED pulls, at 10x. */
          /* BAND RE-DERIVED (#508, 2026-09-06). It read v: 30 and the 547 degF re-anchor puts the
           * plant at 33.94 %. NOT a regression -- the old number was calibrated on the plant #508
           * fixed. MEASURED at the end of this step, one fixture, three trees:
           *                        557/flat    557/#633    547/#633 (shipping)
           *   condenser dumps       41.55 %     33.15 %      62.66 %
           *   ATMOSPHERIC DUMP      64.00 %     35.30 %       0.00 %   <- the defect itself
           *   Tavg                 569.84 degF 569.35 degF  563.85 degF
           *   steam pressure       1055 psig   1048 psig     974 psig
           *   reactor power         27.38 %     27.75 %      33.94 %
           * At 15 MWe the AS-BUILT plant sat with its ATMOSPHERIC DUMP VALVE 64 % OPEN, venting to
           * the sky, and this acceptance PASSED on it. Re-anchored, that valve is SHUT and the
           * condenser carries the heat; the plant runs 6.0 degF cooler, so moderator feedback holds
           * power 6.2 points higher. The rest of the ladder is `load_pct + 15`, and that 15 is
           * really the dump's capacity headroom (28 % of rated) -- so 40 sits inside the derived
           * form (load + 28 = 43) and clears all THREE measured behaviours by at least 6 points,
           * while a plant that failed to ramp down still reds near 100 %.
           *   SEPARATE, OWNER-VISIBLE, NOT FIXED HERE: Tavg ends this step 11.9 degF ABOVE the new
           *   program (it was 9.4 degF above the old one), so 'about 6 steps' of rod trim does not
           *   put Tavg on program and the dumps hold 62.66 % indefinitely. The trim sizing predates
           *   #508 and was ALREADY short; the re-anchor widened the gap by 2.5 degF. Re-deriving
           *   the trims is content work, not a threshold edit.
           *   ⚠ THAT PARAGRAPH IS STALE AND THE PLANT HAS MOVED UNDER IT (#739, 2026-09-13).
           *   RE-MEASURED at the end of this step on develop @ 415471b9, same fixture, seed 42:
           *     steam flow 0.1495 -> programme 288.80 degC (551.8 degF), band 546.8..556.9 degF
           *     Tavg 285.06 degC (545.1 degF)  =  6.7 degF BELOW programme, not 11.9 degF above
           *     STEAM DUMP 0.00 %, ATMOS DUMP 0.00 %   (not "the dumps hold 62.66 %")
           *     REACTOR POWER 12.95 %                  (not 33.94 %)
           *   The `power_pct < 40` band below is unaffected and still clears by 27 points. Left
           *   as a correction rather than a deletion because the #508 table is the record of the
           *   re-anchor; what is retired is its forward-looking "NOT FIXED HERE" claim. */
          /* PAIRED, SAME FIX (#715). MEASURED: mwe_output settles to 15.00 by the end of this
           * step's hold; 0 on a scrammed plant. This is also the leg's LAST step, so it is the
           * one a scram would have left checked off with the completion banner still claiming
           * "15 MWe" — see `outcome_guard` below, the second, independent half of the fix. */
          /* 2026-09-24 port — regrouped, not re-valued (see step 4). ⚠ THE `power_pct < 40` ROW IS
           * MET ON ARRIVAL ON EVERY ROUTE MEASURED (inside the five-sample debounce): 26.5 % on the
           * replay, 24.0 to 26.4 % on five player routes. It is his label and his number, so it stays; the
           * step is not hollow, because the OUTPUT band still needs the LOAD press. On the
           * replay the Tavg row (6b) is met at entry too (290.44 °C, 554.8 °F): after the full
           * waits the boration has already done the trim. Rod count range, MEASURED: 0 (the
           * replay) to 36-38 (a player who inserts as soon as 6a ticks, seeds 42/7/99). */
          accs: [/* TWO-SIDED (#736): 15.00 at the end of this hold, 30.00 at its entry, 0 on a
                  * scram — and this is the leg's LAST step, the one whose latched floor let the
                  * completion banner fire on a dead plant. */
                 /* #942 (2026-12-18): 10 taps after the cuts and 5 after them -> 3 and 3. MEASURED, route runner, typical seeds 42 / 7 / 123:
                  * COOLDOWN RATE bottomed at -94.6 / -107.8 / -106.4 degF/hr on the old counts (COOLDOWN RATE HI, -100, at 7 and 123), -77.2 /
                  * -81.4 / -77.4 on 3 and 3; 5 and 3 gave -87.1 / -88.7 / -86.5. Every route still completes, the step's peak is 557-563 degF
                  * (note: under about 566) and 12 to 30 taps in all (note). The route gate now forbids the alarm in this step. */
                 /* #959 (2026-12-18), the walked load: near no load the core lags the walk most. At RATE 5 a plant-minute rule (3 taps from 557
                  * degF) let the four chains raise SG PRESS HIGH at 561.6-563.9 degF; round 1 answered with 4 taps each half plant-minute and
                  * left 7 psi. Round 2, RATE 2 (the walk takes 8 plant-minutes, so one plant-minute rule keeps up): 4 taps a plant-minute from
                  * 555 degF. MEASURED seed 42: chain 559.0 degF / 1009 psia, climb 559.3 / 1007, hold 559.7 / 1005, hold_late 560.5 / 1014
                  * (alarm 1063 psia); typical seeds 42 / 7 / 123 -42 / -44 / -43 degF/hr (was -90 / -91 / -90). The card's taps at RATE 5 raise SG
                  * PRESS HIGH on the climb chain in step 4, 572.4 degF (injection lower_rate5_45). */
                 /* HELD 30 s (2026-12-18, lane/turbinelag): since the steam-path lag (owner rulings "1" / "Let's make it a 5 second
                  * lag") OUTPUT crosses this band's 17 MW edge 3 s later and, at RATE 2 (0.033 MW a plant-second), the wattmeter's
                  * 0.2 MW noise straddles the edge for ~20 s against a 2 plant-s band release: typical_seed7 ticked and un-ticked
                  * (routes_e). The label says "settled"; a band entered on a slow walk must stay, not touch -- the develop-l
                  * hold_s form the ΔREF rows use. 30 s past the edge is 1 MW inside it, five noise sigmas. */
                 { p: 'mwe_output', op: '~', v: 15, tol: 2, hold_s: 30, tick: 'OUTPUT near 15 MW',
                   note: 'OUTPUT comes down in 8 plant-minutes. The inserts keep AVG COOLANT TEMPERATURE under about 562 °F. If it gets hotter than that, the steam generator pressure alarm lights (SG PRESS HI).',
                   wait_speed: 10,
                   label: 'OUTPUT settled near 15 MW' },
                 /* THE CUTS ARE DONE AND THE RISE HAS HAPPENED (OWNER, 2026-11-03, #825: "I think the issue is that it saw
                  * the temperature was below 577 and check it off before it raised above 577"). A latching `<` trim row
                  * graded the moment OUTPUT reached the target caught Tavg BEFORE the last cut's heat arrived (#736: the
                  * peak lands ~84 s after a cut). `stopped` on the operator's LOAD target (`control_state.load_target_mwe`;
                  * a cut lands whole, so the target moves only when the player cuts) is "no cut for 120 plant-s", exactly.
                  * It re-grades, so a further cut re-opens the wait. NOT `mwe_output steady` (critic round 1, 96fbe70f): a
                  * half-means window reads steady ~20 s after the final cut when the previous level was held 120 s or more,
                  * so a player cutting every 180 s had the trim tick 10-11 s after the cut, at 573.0 degF. */
                 { p: 'load_target_mwe', op: 'stopped', v: 120,
                   hl: ['Insert'], hl_watch: ['Tavg'],
                   tick: 'LOAD left alone for 2 plant-minutes',
                   wait_speed: 10,
                   label: 'LOAD held for 2 plant-minutes' },
                 { p: 'tavg_c', op: '<', v: 291.38, tick: 'AVG COOLANT TEMPERATURE below 557 °F',   /* #959: stays the programme band top at 15 MWe (run_checklist_pwr2_b #739); the taps start at 555 */
                   note: 'This takes about 5 to 40 taps in all, counting the ones made while OUTPUT was falling.',
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 557 °F' },
                 /* #879: the leg's last word on temperature had no floor, and a replay that ended at 506 degF scored 29/29.
                  * The band's bottom at 15 MW, graded where the tile reads 547. */
                 /* THE LAST CHECK: AT OR ABOVE THE FLOOR AND NOT COOLING (2026-12-11, layman pass, review round 3). At 10 taps a minute
                  * the core ended at 9 to 10 % under 15 MW of load and Tavg kept falling after the card: COOLDOWN RATE HI, PZR PRESS LOW.
                  * A Tavg `steady` row (1.5 degF a minute) still ticked on a plant cooling at -91 to -96 degF/hr against the -100 alarm,
                  * so the row grades the COOLDOWN RATE readout itself (the channel the alarm acts on, `tavg_rate_ind_c_per_hr`).
                  * Both are BANDS, which re-grade: a `>=` floor latched on a falling plant (insert_x2, rods_lead_2 crossed back 0.5 to
                  * 0.7 degF). The floor's top, 562 degF (step 4's band top), is one this step never reaches after 5c. */
                 /* The head is the rate so the ask's tick stands on it; both conditions draw as their own rows below. NO `mean_s` (confirming
                  * layman pass, 2026-12-11): a 60 s mean was tried for the readout's jumps (-71 -> -20 -> -44 degF/hr) and ticked EARLIER --
                  * the ring fills while the row waits its turn, so the mean carried the calmer readings from before the last taps
                  * (after the climb, seeds 7 / 123: done at 4.4 plant-min, then PZR PRESS LOW and COOLDOWN RATE HI after the card). */
                 { p: 'tavg_rate_ind_c_per_hr', op: '~', v: 0, tol: 16.39,
                   hl: ['Withdraw'], hl_watch: ['Tavg', 'Residual Heat Removal (RHR)'],
                   tick: 'COOLDOWN RATE between −30 and +30 °F/hr',
                   note: 'If COOLDOWN RATE reads below −30 °F/hr here, the last inserts left REACTOR POWER below what 15 MW of load needs. The water keeps cooling until you withdraw the rods a little.',   /* #942 item 3: MEASURED on the old 10/5 taps (route runner, typical seeds 42/7 and 7 mistake routes) REACTOR POWER bottomed at 9.4 to 11.4 % in step 5 and settled 12.8 to 13.6 % at 15 MW; on 3 and 3 (2026-12-18) the typical player still withdraws 10 times here, which is what the note rests on */
                   wait_speed: 10,
                   label: 'COOLDOWN RATE between −30 and +30 °F/hr' },
                 { cont: true, p: 'tavg_c', op: '~', v: 290.0, tol: 4.16,
                   tick: 'AVG COOLANT TEMPERATURE 547 to 561 °F', label: 'AVG COOLANT TEMPERATURE 547 °F or more' },
                 { cont: true, p: 'tavg_rate_ind_c_per_hr', op: '~', v: 0, tol: 16.39,   /* +/-29.5 degF/hr: the whole-degree readout's -29 to +29 */
                   tick: 'COOLDOWN RATE between −30 and +30 °F/hr', label: 'COOLDOWN RATE between −30 and +30 °F/hr' },
                 /* ROD TRIM GRADED (#739) — see step 4 for the derivation and the three-way
                  * discrimination run. Band top at the measured 0.1495 steam flow is 291.60 degC;
                  * authored 291.6, 557 degF. MEASURED at the end of this hold: authored route
                  * 285.06 degC (545.1 degF) PASS by 11.8 degF, step 3's trim removed 292.22 degC
                  * (558.0 degF) FAIL by 1.1 degF. ⚠ THAT 1.1 degF IS THE THINNEST OF THE THREE —
                  * this step is 900 s downstream of the trim and the boration has had the longest
                  * to close the gap on its own, so it is the weakest of the three as a detector.
                  * ONE-SIDED IS NOT COSMETIC HERE: the authored route ends 545.1 degF, which is 6.7 degF
                  * below the PROGRAMME (551.8) and 1.7 degF below the BAND's floor (546.8) — the smaller
                  * of the two is the one that matters, and a two-sided band would still red the
                  * shipping leg. Said as "below the band" in an earlier draft, which overstated the
                  * margin fourfold (#741 quality pass). */
                 /* the `power_pct < 40` row is gone (2026-12-11): it was met on arrival on every route and read against a card that says about 11 to 16 %. */
                 /* THE LOSS-OF-LOAD RESET (#881). Every 5 MW cut of this leg arms C-7 (the rate unit reads a 5 MW staircase
                  * as a load rejection), and since #881 the arm LATCHES until AUTO is pressed, as the source has it: "remains
                  * armed until the loss-of-load signal is manually reset by a control room operator" (WTSM 11.2, ML11223A294).
                  * Left standing at power, a later Tavg rise over 5 degF opens the dumps (MEASURED, 75 MWe, 60-step withdrawal:
                  * dump 39 %, power 74 -> 83 %). The reset sits HERE, after the last cut and trim, because each earlier cut
                  * re-arms it. Graded on the published `control_state.steam_dump_c7`; a plant whose cuts never armed it
                  * meets the row on arrival — since #959 that is the procedure route: at RATE 5 MWe/min the walk stays under C-7. */
                 { cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_c7', op: '<', v: 0.5,   /* the board's AUTO press */
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   keep: true, tick: 'Steam dump card not ARMED',
                   note: 'If the load is cut faster than 5 MW/min, the steam dump becomes ready to open (ARMED) and stays that way until AUTO resets it. When AUTO turns green and the status reads TAVG, it is back to normal. If you leave it ARMED and the coolant gets hot later, the dump opens and REACTOR POWER rises. Industry: this resets C-7, the loss-of-load arming signal, at the steam dump mode selector.',
                   wait_speed: 10,
                   label: 'Steam dump status TAVG, not ARMED' },
                 { p: 'load_rate_mwe_min', op: '<', v: 2.01, latch: false,
                   hl: ['Load Rate'],
                   keep: true, tick: 'RATE 2 MW/min or less',
                   note: 'RATE stays at 2 until you change it. At 2, OUTPUT changes 2.5 times slower than at the usual 5.',
                   label: 'RATE 2 MW/min or less' },
                ],
          hl: ['Load Setpoint', 'Insert', 'Withdraw', 'Steam Dump — Auto', 'Load Rate'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power', 'Residual Heat Removal (RHR)', 'Steam Dump Status'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'The plant is at 15 MW, REACTOR POWER is about 11 to 16 %, and AVG COOLANT TEMPERATURE is in its band. Go straight on to Shutdown Part 2. If you wait here, the plant slowly cools below its band.',
      /* THE BANNER'S OWN CHECK (#715, second cause). `outcome` above is an authored plant-state
       * claim ("15 MWe") that nothing verified before this — instructor_layer.js's
       * `_gradeOutcomeGuard` re-grades this array against the LIVE plant for as long as the
       * completion card is shown, and the client swaps in a neutral note when it fails. Kept to
       * the two instruments the claim actually names, not a blanket trip guard: a plant that
       * completes this leg with the turbine off line or making zero MWe does not match "15 MWe"
       * regardless of why. */
      outcome_guard: [{ p: 'turbine_tripped', op: '<', v: 1 }, { p: 'mwe_output', op: '>', v: 10 }],
    },
    {
      id: 'pwr_shutdown', category: 'shutdown', manual_ref: 'PWR-N14', next: 'pwr_cooldown',
      title: 'Mode 1, At Power → Mode 3, Hot Standby — normal shutdown',
      purpose: 'Shut the reactor down from low power. You scram the reactor, which drops all the rods in and stops the turbine too. Then you set LOAD to 0 and check the steam dump is carrying away the heat the fuel still makes. Under 10 plant-minutes.',
      /* FROM `low_power` since 2026-12-10 (was hot_full_power): since #933 step 1's LOAD 0 at 100 % trips the
       * reactor on high pressure at 8 to 9 s, before the step that scrams it. low_power boots at 9.55-9.6 % and
       * 10 MWe, nearest the plant pwr_lower_power hands over; the lower bound below moved 10 -> 9 to admit it.
       * #880 (2026-12-18): the steps below were reordered (scram first, LOAD 0 second); "step 1's LOAD 0" here and
       * in the #696 note below means the pre-#880 card. */
      from: 'low_power',
      prereq: ['Reactor at low power, 9 to 20 %, with the turbine running (auto-checked).'],
      /* THE UPPER BOUND WAS MISSING (#696, owner: "shouldn't we walk down the power instead of
       * just putting load to zero? Coolant temp spikes hard when we just put it to zero."). Only
       * `power_pct > 10` was checked, which a 100 % plant satisfies — this leg's own `from` was
       * `hot_full_power` then, so the Walkthroughs list lets a player start it standalone at full
       * power. Measured (service, hot_full_power -> load 0 -> scram, full stack, `PWR2_MEASURE`
       * seed 42): standalone, AVG COOLANT TEMPERATURE runs 580.3 -> 601.3 °F (304.6 -> 316.3 °C),
       * +21.0 °F (+11.7 °C) in 29 s, 2,603 °F/hr — 54.3 °F (30.1 °C) above the 547.0 °F no-load
       * program. Chained after `pwr_lower_power` (this leg's INTENDED entry, ~15 % per that leg's
       * own last step), the same drive peaks 560.1 -> 560.3 °F, a 0.2 °F (0.1 °C) blip — the
       * #508 rod-trim residue riding along, not a new spike. Scramming FIRST at either power
       * produces ZERO rise (Route E/D), so the order in this leg's own steps (load to 0, then
       * scram) is not the cause: the cause is holding the reactor at full nuclear power against
       * near-zero steam demand for up to 120 s while step 1's `hold` waits on a second manual
       * action. SOURCED (Ginna UFSAR ch10, ML20339A040 p.160; ch15 §15.2.2.1, ML20339A101;
       * Tech Spec Bases Rev 101, ML20339A221): above 50 % rated thermal power a complete loss of
       * load causes an automatic reactor trip; below 50 % "presents no hazard".
       *
       * 30 %, NOT 20 %. The issue's own recommendation was 20 %, sized against
       * `pwr_lower_power`'s text ("about 15 %"). Measured directly (chained: `pwr_lower_power`
       * run to completion into `pwr_shutdown`'s own entry, full stack): the plant this leg
       * actually hands off from settles at 22-23 % power, not 15 % — the already-documented
       * #508 rod-trim residue (that leg's own comment: "the trim sizing predates #508 and was
       * ALREADY short"). A 20 % ceiling would WARN on the leg's own INTENDED, currently-shipped
       * entry, which is worse than the silent gap it replaces — a banner on the correct route
       * teaches a player to ignore every banner. 30 % clears the measured ~23 % handoff with
       * margin and still sits comfortably under the sourced 50 % hazard line.
       * Full measurement: github.com/TH462/Reactor-Dynamics/issues/696#issuecomment-5626847249.
       *
       * `precond` WARNS, never blocks *(OWNER RULING, 2026-08-06: selected "Warn, never block"
       * from three options)* — the banner is the pool's own idiom for "why this leg will not go
       * well", captured once at open, same as every other precondition row in this file. It does
       * not stop a player who ignores it, but it does stop the SILENT case the owner hit: no
       * warning at all above 10 %. */
      precond: [
        { p: 'power_pct', op: '>', v: 9, text: 'Reactor at power: REACTOR POWER above 9 %' },
        { p: 'power_pct', op: '<=', v: 30, text: 'Reactor at LOW power, not full power: REACTOR POWER at or below 30 % — run "Shutdown Part 1" (it brings power down to about 15 %) first if you are at full power' },
      ],
      /* THE FORMAT (2026-09-24 port to `Blueprint/walkthrough_steps/05_shutdown.md`, the owner's
       * "Adopt the format for the other walkthroughs."): each step's `text` is the GOAL line
       * (agent-drafted, listed for his review in that file's Notes), each lettered substep is one
       * HEAD `accs` entry (`ask` = his action line, `note`, `wait_speed`), further `()` lines are
       * `cont` rows, `why` is his Background. Every step sets `wait_hint: false` because its
       * substeps carry their own speed line. The two copies are word-for-word identical.
       *
       * THE WHAT / WHY / HOW BRING-DOWN (2026-09-25, `exp/p2-shutdown`; the step file's reword
       * record): `aim` = his italic why line, one lettered substep = one HEAD entry, a warp the
       * substeps share is authored ONCE on the step (`wait_speed` + `speed_text: true`), 3a keeps
       * its own 1× because 3b-3d differ. 3 steps, 9 substeps, 10 check-offs since #880 (1b is ONE substep with
       * a `cont` row: one gauge per row). New grading, all MEASURED in the step file's
       * "Bring-down record": the SCRAM row `scrammed` (2a then, 1a since #880), 3c SG PRESS 1015-1025 psi.
       *
       * #880 SWAPPED STEPS 1 AND 2 (scram first, then LOAD 0): the record is on step 1 below. The old step 1's
       * OUTPUT row (`< 4.5`, the "4" band floor) moved onto the scram step. */
      steps: [
        /* SCRAM FIRST, THEN LOAD 0 (#880, audit #835 F-835-03, 2026-12-18). The card used to set LOAD 0 first and scram
         * on the next step, telling the player "the turbine trips". From this leg's own `low_power` IC (9.6 %, 10 MWe) it
         * does not: 10 -> 0 MWe is a 10 % cut and C-7 arms only above 10 % (pwr2_dumpctl, WTSM 11.2), so the steam dump
         * stayed shut in Tavg mode with the turbine latched at 0 MWe and the reactor still at 9.6 %. MEASURED, full stack,
         * seed 42, no scram: SG PRESS 986 -> 1090 psig, an SG safety valve open from 47 s after LOAD 0 and still open at
         * 200 s; a scram at 30 / 40 s lifted nothing (peak 1065 / 1077 psig), at 60 s the safety had already lifted.
         * A player who reads step 2 before pressing SCRAM sits in that window (routes harness, a 60 s read: lift at
         * 1.3 plant-min). The plant is right (HR9: C-7 and the dump are sourced and not retuned for content); the card
         * asked the player to unload a turbine onto a dump that was not armed. The board has no turbine trip (#933)
         * and AUTO selects Tavg mode while the turbine is latched, so the sourced order (WTSM 11.2: below ~15 % the
         * dumps sit in steam pressure mode and take the steam as the turbine unloads) is not reachable from it.
         * Scramming first is PWR-N14's own order (Manuals/04: "SCRAM forces turbine Disconnected"): the reactor
         * trip trips the turbine, C-8 arms the dump's turbine-trip controller, SG PRESS peaks 1010 psig (MEASURED,
         * seed 42) and nothing lifts however long the player reads. LOAD 0 stays as step 2 so the turbine has no load
         * waiting when the startup latches it again. `no_lift` (run_walkthrough_routes) grades every route.
         *
         * THE SCRAM ROWS (moved from step 2): ROD POSITION rows exact integers, `<` latches; REACTOR POWER `< 4.95`
         * (the one-decimal tile's "5.0" band floor). OUTPUT `< 4.5`: drawn `r0()`, so 4.5 is the floor of the band that
         * draws "4" (#749); never met on entry (10 MWe standalone, ~15 chained). */
        { text: 'Shut the reactor down.',
          do: [{ t: 'Press SCRAM twice within 3 seconds on the ROD CONTROL card.', rows: [0] },
               { t: 'Check CONTROL and SHUTDOWN ROD POSITION both read 0 of 627.', rows: [1, 2] },
               { t: 'Wait for REACTOR POWER to read below 5 % and OUTPUT below 5 MW.', rows: [3, 4] }],
          alarm: 'Expect alarms for reactor trip and turbine trip / low steam demand.',
        why: 'This is a planned scram from low power. Both rod banks drop into the core and the chain reaction stops in seconds. The reactor trip also trips the turbine, so OUTPUT falls to 0 MWe without touching LOAD, and the steam dump takes the steam the turbine was using. The trip stops main feed and auxiliary feed starts by itself, so AUX FEED WATER reads RUNNING (or HOLDING while the level is still high). SG FEED reads ISOLATED and its amber RESTORE button lights. Leave it alone, because auxiliary feed now supplies the steam generator. The fuel keeps making about 2 % of full power as decay heat, and step 3 checks where that heat goes.',
          aim: 'In Hot Standby the reactor is shut down, and a scram does that in seconds.',
          control: 'SCRAM', target: 'both rod positions 0 of 627; REACTOR POWER falling below 5 %; OUTPUT below 5 MWe',
          predicts_alarms: ['reactor_trip', 'turbine_trip'],
          cmd: { action: 'scram' }, hold: 60, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'scrammed', op: '>', v: 0,
                   hl: ['SCRAM'],
                   tick: 'SCRAM reads SCRAMMED',
                   /* 2026-12-21-develop-g (`named_wc`): MEASURED both light at the press (+30 s, typical seed 42; chains 42/7/4242).
                    * The reactor trip trips the turbine: Ginna UFSAR ch10 (ML20339A040), turbine solenoid trip "1. Reactor trip (from trip breakers)". */
                   note: 'Expect two alarms at the scram: Reactor Trip and Turbine Trip / Low Steam Demand. You shut both down on purpose. This is normal.',
                   label: 'Reactor tripped: SCRAM reads SCRAMMED / PRESS TO RESET' },
                 { p: 'control_bank_steps', op: '<', v: 0.5,
                   hl_watch: ['Control Rod Position', 'Shutdown Rod Position'],
                   tick: 'CONTROL ROD POSITION 0 of 627',
                   label: 'CONTROL ROD POSITION 0 of 627' },
                 { cont: true, tick: 'SHUTDOWN ROD POSITION 0 of 627', p: 'shutdown_bank_steps', op: '<', v: 0.5, label: 'SHUTDOWN ROD POSITION 0 of 627' },
                 { p: 'power_pct', op: '<', v: 4.95,
                   hl_watch: ['Reactor Power'],
                   tick: 'REACTOR POWER below 5 %',
                   label: 'REACTOR POWER below 5 %' },
                 { p: 'mwe_output', op: '<', v: 4.5,
                   hl_watch: ['Generator Output'],
                   tick: 'OUTPUT below 5 MW',
                   label: 'OUTPUT below 5 MW' }],
          hl: ['SCRAM'], hl_watch: ['Control Rod Position', 'Shutdown Rod Position', 'Reactor Power', 'Generator Output'] },
        /* STEP 2 (#880): LOAD 0 after the trip. Graded on the LOAD box (`load_target_mwe`, the machine's reference, #825),
         * not on OUTPUT, which the trip already took to 0: an OUTPUT row would tick on entry. `< 0.5` is the floor of the
         * "0" the box draws. With the turbine tripped the press moves no steam (load_frac is 0 while tripped, pwr2_shell). */
        { text: 'Set LOAD to 0, so the turbine takes no load the moment it next starts.',
          do: [{ t: 'Type 0 in LOAD and press Enter.', rows: [0], until: { p: 'load_cmd_mwe', op: '<', v: 0.5 } }],
        why: 'The trip stopped the generator, but LOAD still holds the 10 to 15 MWe it had. At 0 MWe, the turbine does not pick up load at once when Startup Part 2 latches it again. That walkthrough raises LOAD itself.',
          aim: 'The trip leaves the old load setting behind, so clear it.',
          control: 'Turbine Load', target: 'LOAD reads 0 MWe',
          cmd: { action: 'set_load_target', mwe: 0 }, hold: 30, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'load_target_mwe', op: '<', v: 0.5,
                   tick: 'LOAD reads 0 MW',
                   label: 'LOAD reads 0 MW' }],
          hl: ['Load Setpoint'], hl_watch: ['Turbine Load'] },
        /* THE DUMP'S MODE IS THE SHUTDOWN LEG'S TO SET (layman playtest pass 2, #653 S-11; the seam
         * pass 1 found as S2). After the scram the dump is still in 'tavg' mode from power; AUTO
         * with the turbine tripped selects pressure mode. The tile reads FISSION power (0.2 %
         * after a scram), so the text no longer claims "near 2 %"; decay heat has no readout on
         * this board and the old `decay_heat_pct` acceptance drew a done-when nobody could find.
         *
         * GRADED ON THE STATE, NOT THE PRESS (#697). This used to be a pure cmd-kind entry with
         * no predicate and no `overtaken` — measured (service, hot_full_power -> load 0 -> scram,
         * chained from `pwr_lower_power` too, AUTO never pressed): `steam_dump_valve_pct` is
         * ALREADY above 0.5 % from t=0 (the tavg-mode dump answers the load/scram transient on
         * its own, 39 % open chained, 100 % standalone, decaying to ~7-9 % by the time power
         * clears 1 %) and `power_pct` clears 1 % within seconds of the scram. Both siblings were
         * already true; only the redundant press blocked the tick — the #697 family, same shape
         * as #641 sign-flipped. `p` and `cmd` now live on ONE entry: `_gradeAccs` grades the `p`
         * half independent of any command (proven by injection — a synthetic accs entry with
         * `p` already true and `cmd` never issued latches on its own), so a plant already there
         * ticks the box; `_accsCmdWatch` still latches the SAME entry instantly on the press for
         * a plant that is not (an entry with a `p` AND a `cmd` is not the two-entry
         * hidden-cmd-plus-predicate shape `pwr_heatup` step 7 (8 before #823) uses — that shape still requires
         * the actual press, proven by injection with the SAME two functions, so it does not fix
         * a pre-satisfied step; the merge does). `steam_dump_auto` never reads 0 on this leg (it
         * is `dumpMode() !== 'off'`, true since the IC's own lineup), so this half of the step
         * always latches at once — that is correct, not a hole: the two REAL gates are the
         * predicate siblings below, which still require the plant to actually get there. */
        /* STEP 3 (2026-09-24 port): his step line is 3a, his old Note ("Then check…") is 3b's action;
         * his three check-off lines split 1 + 2 across them. `accs[0]` is still the merged
         * cmd+predicate entry above (#697's gate reverts exactly that index). The power row `< 1`
         * became `< 0.95` (the one-decimal tile's "0.9" floor). ⚠ MEASURED, chained route (seeds 42
         * and 7, scram 5 s and 40 s into step 2): all three rows are met 0.3 s after entry and the
         * step completes with STEAM DUMP status still TAVG — it reads PRESS only after the AUTO
         * press — so 3a's "status PRESS" was not what the row graded. SG PRESS 1019-1022 psi
         * with PRESS selected, 1026-1029 psi left in TAVG (600 s after).
         *
         * GRADED ON THE MODE since 2026-09-24 (OWNER RULING, selected "Grade the mode": "Give the
         * grader a numeric 'dump in pressure mode' value so PRESS is actually required. This is a
         * small shared change and reverses #697's 'press optional' for these rows."). accs[0]'s `p`
         * is `steam_dump_press_mode` (derived in instructor_layer.js from
         * `control_state.steam_dump_mode`, 1 only when the card reads PRESS). MEASURED live
         * checklist, standalone and chained from `pwr_lower_power`: TAVG at step entry, row unmet
         * for 120 s with AUTO never pressed, met and Continue lit on the first broadcast after the
         * press (the turbine is tripped, so AUTO selects pressure mode). */
        { text: 'The fuel still makes heat. Send it to the steam dump. That is Mode 3, Hot Standby.',
          do: [{ t: 'Press AUTO on the STEAM DUMP card, even if it is already green.', rows: [0] },
               { t: 'Wait for REACTOR POWER to read below 1 %.', rows: [1] },
               { t: 'Check SG PRESS holds at 1015 to 1025 psi for 10 plant-seconds.', rows: [2] },
               { t: 'Check the % beside the STEAM DUMP valve on the diagram reads above 0 %.', rows: [3] }],
        why: 'REACTOR POWER does not show the decay heat, about 2 % of full power. With the turbine tripped, AUTO makes the steam dump hold steam pressure, and the dump carries that heat to the condenser. The plant is hot, at pressure and shut down, which is Mode 3, Hot Standby.',
          /* cycle layman pass S-3 (2026-10-15): 3b's note calls it expected either way, and the typical route raises it
           * in this step (MEASURED seed 42 standalone, 2064 psia / 559.7 degF; not raised on the chain) -- a consequence of the
           * dump taking the decay heat. */
          /* + pzr_pressure_low (#911): a reactor trip's own tiles no longer light the board, so the dip the trip
           * itself causes dropped this 10x step at 34.6 s (MEASURED, routes harness, standalone, seed 42). */
          expect_alarms: ['cooldown_rate_high', 'pzr_pressure_low'],
          predicts_alarms: ['cooldown_rate_high'], aim: 'With the turbine stopped, the decay heat leaves through the steam dump.',
          hold: 120, wait_hint: false,
          wait_speed: 10, speed_text: true,
          accs: [{ cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_press_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   tick: 'STEAM DUMP status STM PRESS',
                   wait_speed: 1, label: 'STEAM DUMP AUTO lit, status STM PRESS' },
                 { p: 'power_pct', op: '<', v: 0.95,
                   hl_watch: ['Reactor Power'],
                   tick: 'REACTOR POWER below 1 %',
                   note: 'You may see an alarm about a minute after the trip: Cooldown Rate High (>100 °F/hr). The water cools quickly after a trip. This is normal. Some shutdowns do not raise it.',
                   label: 'REACTOR POWER below 1 %' },
                 { p: 'steam_pressure_mpa', op: '~', v: 7.0327, tol: 0.0378, hold_s: 10,   /* 2026-12-22: a passing dip un-ticked it 3.4 s after it met (chain, seed 42) */
                   hl_watch: ['SG Pressure'],
                   tick: 'SG PRESS 1015 to 1025 psi',
                   label: 'SG PRESS 1015 to 1025 psi' },
                 { p: 'steam_dump_valve_pct', op: '>', v: 0.5,
                   hl_watch: ['Steam Dump Opening'],
                   tick: 'DUMP valve above 0 %',
                   label: 'STEAM DUMP open, carrying the decay heat' }],
          hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump', 'Steam Dump Status', 'Reactor Power', 'SG Pressure', 'Steam Dump Opening'] },
      ],
      /* #880 (audit #835 F-835-03): the replay asserts no SG safety valve and no PORV lift across the whole leg -- the
       * gate scored 14/14 while a safety valve was open. Injection: the old order (LOAD 0, the scram after step 1's
       * 120 s hold) lifts the SG safety (run_procedures_stack / run_checklist_pwr2 replay; MEASURED in the commit). */
      guard: { never_melted: true, never: [{ p: 'sg_safety_open', op: '>', v: 0 }, { p: 'porv_open', op: '>', v: 0 }] },
      outcome: 'The reactor is shut down in Mode 3, Hot Standby, and the decay heat is going to the steam dump. Shutdown Part 3 takes the plant to Mode 5.',
    },
    {
      /* `next: 'pwr_heatup'` CLOSES THE ROUND TRIP (2026-09-25, layman pass 5 S-2): the finished
       * card said "The heatup walkthrough takes it back up" and offered no Next, the only cycle leg
       * without one. The pool's chain check (run_checklist_pwr2) asserts each leg names its
       * successor and exempts only the LAST, so a last leg that names the first is legal. */
      id: 'pwr_cooldown', category: 'shutdown', manual_ref: 'PWR-N15', trip_ok: true, stack_only: true, next: 'pwr_heatup',
      title: 'Mode 3, Hot Standby → Mode 5, Cold Shutdown — controlled cooldown',
      purpose: 'Take a hot, shut-down plant from Mode 3, Hot Standby to Mode 5, Cold Shutdown. At the end, residual heat removal (RHR) carries the heat away. About 7 plant-hours.',
      from: 'hot_zero_power',
      prereq: [
        'Plant at Mode 3, Hot Standby: AVG COOLANT TEMPERATURE near 547 °F, PRIMARY PRESSURE 2235 psi, reactor shut down (auto-checked).',
        'RCP FLOW on. Feed: SG FEED in AUTO if you came from Shutdown Part 2; AUX FEED WATER RUNNING or HOLDING if you start here.',
        'STEAM DUMP in AUTO: it removes the heat until RHR takes over.',
      ],
      precond: [
        { p: 'tavg_c', op: '~', v: 286, tol: 8, text: 'Hot: AVG COOLANT TEMPERATURE 532 to 561 °F' },
        { p: 'power_pct', op: '<', v: 1, text: 'Reactor shut down: REACTOR POWER 0 %' },
      ],
      auto_channels: ['boron_conc'],
      steps: [
        /* THE OWNER'S PER-SUBSTEP FORMAT (2026-09-24, `Blueprint/walkthrough_steps/06_cooldown.md`,
         * OWNER DIRECTIVE 2026-09-24: "Adopt the format for the other walkthroughs."). Same shape as
         * `pwr_startup`: each step's `text` is its goal line, each lettered substep is one HEAD
         * `accs` entry (`ask` = the action, `note`, `wait_speed`/`speed_text` = its "Suggested time
         * warp"), each further check-off is a `cont` row, `why` is the Background. Every step with
         * a `hold` of 180 s or more carries `wait_hint: false` — the substep prints its own speed
         * line, and the app's generated one would print a second. Step numbers are UNCHANGED (15), so every comment
         * below that cites a step number still means the same step. Measurements, rungs and the
         * render-band floors: the step file's Notes, reconcile record 2026-09-24 (wt-cooldown).
         * WHAT / WHY / HOW SINCE 2026-09-25 (phase 2, exp/p2-cooldown; `pwr_startup` is the model):
         * `aim` = the italic why line, ONE head entry per lettered substep (26), a warp the
         * substeps share authored once on the step (`wait_speed` + `speed_text: true`), a Note
         * that follows it = the step `note`. Steps 4 and 6 keep per-substep rungs (1× then 60×,
         * 1× then 5×). Record: the step file's Notes, "Bring-down record — 2026-09-25". */
        { text: 'Add the boron a cold reactor needs before any cooling starts.',
          do: [{ t: 'Type 938 in the BORON box (marked 0-2500 ppm) and press Enter.', rows: [0, 1], until: { p: 'boron_target_ppm', op: '~', v: 938, tol: 0.5 } },
               { t: 'Wait for BORON CHEM to read 880 ppm or more before you start to cool.', rows: [1] }],
          alarm: 'An alarm for high condenser hotwell level is normal here.',
        why: 'Cold water strengthens the chain reaction. A reactor that is safely shut down while hot needs more boron to stay shut down when cold: 938 ppm at 122 °F. The boron goes in before the water cools.',
          aim: 'Cold water makes the chain reaction easier, so the boron goes in first.',
          control: 'Boron control', target: 'BORON reads 938 ppm',
          /* 3 ppm A MINUTE IS THE PLANT'S OWN NUMBER, AND IT IS FLAT (#753, re-measured 2026-09-14
           * after the figure was filed as refuted). BORATION AND DILUTION ARE NOT THE SAME SHAPE:
           * dilution is a first-order approach and slows as it closes, which is the finding that
           * was carried across to here by mistake. Boration is a DELIVERY — the `boron_conc`
           * channel's 0.05 ppm/s, essentially on this plant's charging ceiling (pwr_control.js) —
           * and it does not taper. Measured full stack from this leg's own initial condition,
           * 718.9 ppm to 920: 3.00 ppm/min in EVERY 60 s window, start to finish; 27.1 min to 800,
           * 53.7 min to the 880 ppm this step checks off at, 60.4 to 900, 66.7 to 919. The hint said
           * "about 60 minutes" for a wait that is 54 to the tick and 67 to the target, so it now
           * gives both. */
          /* 2026-09-24: `> 880` -> `>= 879.5`, the render-band FLOOR of the "880" BORON CHEM prints
           * (`r0`, whole ppm) — the old edge ticked with the tile already reading 880 and a label
           * would have said "above 880". The old wait_hint's "Start it and carry on; the next steps
           * run while it works" was dropped: the card holds on this step until the row ticks. */
          /* ---- THE WHAT / WHY / HOW BRING-DOWN (2026-09-25, exp/p2-cooldown) ----
           * 1a / 1b ARE NEW CHECK-OFFS (letters as swapped below). 1b grades the TARGET BOX
           * (`boron_target_ppm`, the `boron_conc` channel's setpoint the board draws), 1a the ON
           * lamp (`boron_auto_on`).
           * "BORON STATUS reads BORATING" has no gradeable param (finding (c), 06_cooldown.md).
           * 1b IS A BAND, 919.5 to 2500.5 ppm (the box's whole-ppm floor of "920" up to its
           * 2500 ppm ceiling), NOT a latching `>=`: pressing ON — lit or not — re-captures the
           * target to the analyzer (control_kernel `_toggleChannel`). MEASURED on the preset:
           * target 920 then ON pressed while lit -> 718.7; ON pressed while unlit -> 719.0.
           * A player who presses ON after typing 920 loses the target; a latched `>=` row would
           * stay ticked over a 719 ppm box and 1c would never come (a silent strand). The band
           * un-ticks and asks again.
           * ON FIRST SINCE 2026-09-25 (workbench-f, the step-file recommendation "swap 1a and 1b";
           * `pwr_startup` 2 already orders it so): the old order put the target first, so the ON
           * check's own contingency ("If ON is not lit, press ON") was the press that wiped it
           * (MEASURED by the bring-down, inherited here: 920 -> 718.2 ppm). 1a is now the ON
           * check and 1b the target; the band grading stays on the target row. */
          wait_hint: false,
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 938 }, hold: 3900,   /* 920 -> 938 (2026-11-18): the cold_shutdown IC boots at 938.2 ppm (MEASURED, measure_stack), so the cycle closes on it. 880 still ticks 1c at 3.00 ppm/min (unchanged); the target is reached ~6 min later than 920 */
          wait_speed: 600, speed_text: true,
          /* THE SHUTDOWN'S SCRAM TRANSIENT CAN LAND HERE (#825 critic round 1, 2026-11-03). MEASURED, routes harness chain,
           * seed 42: the trip from ~12 % power drives COOLDOWN RATE to about 100 degF/hr (the alarm) as the steam dump takes
           * the stored heat. Before #825 it rose in pwr_shutdown step 3 (tile -101.5 degF/hr), which declares it; with the
           * lower-power merge the trip lands 0.4 degF cooler (554.8 vs 555.2 degF at the trip, 12.07 vs 11.77 % power),
           * shutdown 3 peaks only -93.4, and the alarm rises in THIS step at -99.1 (boration only, no cooling asked yet).
           * The plant sits ~1 degF/hr from the alarm after every low-power trip, so which step it lands in is the route's,
           * not this card's; declared so it does not drop the 600x boration wait. */
          expect_alarms: ['cooldown_rate_high'],
          /* 2026-12-22 (chained layman S-7): on the plant that ran at full power the dump is still carrying decay heat, and the hotwell
           * level alarm lights 30 plant-min into this wait (MEASURED, chain:down, 548.1 degF); this leg's own start never lights it. */
          note: 'BORON STATUS reads BORATING while the boron goes in. STEAM GENERATOR LEVEL may fall to about 37 %, where AUX FEED WATER holds it. If the reactor was running earlier today, you may see an alarm: Condenser Hotwell Level High. The steam dump is still carrying heat away, and its steam turns back to water in the condenser. This is normal.',
          /* row 3 (2026-12-14): the ON row went with the ON button. */
          accs: [{ p: 'boron_target_ppm', op: '~', v: 1719, tol: 781.5,   /* 937.5-2500.5 ppm: the "938" floor to the box's ceiling (was 919.5, the "920" floor) */
                   hl: ['Boron Target'],
                   tick: 'BORON number 938 ppm',
                   label: 'BORON target reads 938 ppm' },
                 { p: 'boron_ppm', op: '>=', v: 879.5,
                   hl_watch: ['Boron Concentration', 'Boron Status'],
                   tick: 'BORON CHEM 880 ppm or more',
                   label: 'BORON CHEM 880 ppm or more' }],
          hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
        { text: 'Lower the pressure so the low-pressure protection can be blocked.',
          do: [{ t: 'Type 1900 in SET PZR PRESSURE and press Enter.', rows: [0], until: { p: 'pressure_setpoint', op: '~', v: 13.1, tol: 0.02 } },
               { t: 'Wait for PRIMARY PRESSURE to read below 1972 psi.', rows: [0] }],
          alarm: 'Expect alarms for pressure relief valve open and low pressurizer pressure.',
        why: 'On a running plant, falling pressure means a leak, so two protections act on it, at 1775 psi and 1715 psi (the figures on the TRIP BLOCKS rows). You can block them only below 1972 psi. This step only makes the next one possible. The main pressure drop comes later.',
          /* LAYMAN 2026-12-20 b S-4: the TRIP BLOCKS rows print 1775 and 1715 psi beside this card's 1972 and the reader could not
           * tell trip from permission. pwr2_protection.js: lo_pzr_press_psia 1775 (the PZR PRESS LO-LO trip), ESFAS
           * si_lo_pzr_press_psia 1715 (SI REACTOR TRIP), P-11 13.6 MPa = 1972.5 psi (the block permissive). */
          aim: 'The plant only lets you block its low-pressure protection below 1972 psi.',
          control: 'Pressure SP', target: 'PRIMARY PRESSURE below 1972 psi',
          /* `< 13.6` (1972.5 psi, which PRIMARY PRESSURE prints as "1972") -> `< 13.593` (1971.5 psi,
           * the floor of "1971"), so the row cannot tick on a tile still reading 1972. */
          wait_hint: false,
          cmd: { action: 'set_pressure_setpoint', mpa: 13.1 }, hold: 1500,
          ramp: [{ action: 'set_pressure_setpoint', arg: 'mpa', points: [15.41, 13.1] }],
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'pressure_mpa', op: '<', v: 13.593,
                   tick: 'PRIMARY PRESSURE below 1972 psi',
                   /* LAYMAN 2026-12-20 S-5: at 1x the reviewer read the list when Continue lit (30 s) and the relief alarm had
                    * already cleared. MEASURED (verifier, seed 42): the valve open 25.6 plant-s, the alarm clears 26.5 s after
                    * it came in, the row met 2.2 s later. So the note says it clears; Pressurizer Pressure Low stands. */
                   note: 'Expect two alarms. Pressure Relief Valve Open lights as you lower the setpoint, because the valve opens when pressure is 100 psi above the setpoint. It clears about 25 plant-seconds later, once pressure has fallen. Pressurizer Pressure Low lights below 2150 psi and stays on, because you are lowering the pressure on purpose. This is normal.',
                   label: 'PRIMARY PRESSURE below 1972 psi' }],
          hl: ['Pressure SP'], hl_watch: ['Primary Pressure'] },
        { text: 'Block the protection that would mistake the cooldown for a leak.',
          do: [{ t: 'Press TRIP BLOCKS (ROD CONTROL card), then BLOCK on the PZR PRESS LO-LO row.', rows: [0] },
               { t: 'Press BLOCK on the SI REACTOR TRIP row.', rows: [1] },
               { t: 'Press STOP on the ECCS card. Its AUTO light goes out.', rows: [2] }],
        why: 'To the protection, pressure falling on a hot plant looks exactly like a leak. Blocking SI REACTOR TRIP keeps the injection signal off, and blocking PZR PRESS LO-LO keeps the reactor from tripping. STOP takes the injection pumps out of AUTO, as a second safeguard.',
          aim: 'Left on, it would send another reactor trip and start the emergency injection pumps.',
          control: 'Trip Blocks', target: 'PZR PRESS LO-LO and SI REACTOR TRIP read BLOCKED on the TRIP BLOCKS panel; ECCS AUTO dark',
          cmd: { action: 'set_trip_block', trip_id: 'lo_press', blocked: true }, hold: 30,
          /* GRADED ON THE LINEUP, NOT ON THE PRESS (#731, 2026-09-13). These two were `cmd`-kind
           * entries, so they asked "did a set_trip_block go past while this step was active".
           * Develop measured the dangerous half of that on `pwr_startup` and fixed the sense;
           * the other half stood here — a block placed EARLIER (the player opened TRIP BLOCKS
           * on the way down, or a previous leg left it set) never satisfies the step, so the
           * walkthrough stalls on a plant that is already correctly lined up.
           *
           * `lo_press_blocked` / `si_trip_blocked` read `rps_state.trip_blocks` live every tick
           * (`instructor_layer` RPS_BLOCK_PARAMS), which is what a permissive-gated block needs:
           * it AUTO-REINSTATES below P-10, and a latched command-sighting cannot see that.
           *
           * ⚠ THE `cmd` HALVES STAY. A first cut dropped them for pure `p` entries and broke the
           * leg: the REPLAY issues `accs[].cmd`, so with them gone the SI block was never placed,
           * safety injection actuated on the way down, the injection pumps then REFUSED the RHR
           * align at step 10 (the #458 lineup rule) and the plant scrammed on overtemperature at
           * step 12 — 10 failed checks from one deletion. An entry may carry BOTH, which is what
           * step 4 next door already does: `_gradeAccs` grades the `p` half whatever else is on
           * the entry, and `_accsCmdWatch` latches the `cmd` half. Both #731 halves are then
           * covered — a block placed EARLIER satisfies through state, and an UNBLOCK cannot
           * satisfy through the command because develop fixed `_cmdEvidence` to match the sense. */
          /* …AND THE THIRD ACTION THE TEXT ASKS FOR IS GRADED NOW (#739, 2026-09-13). "Then press
           * STOP on ECCS" had NO entry at all — the step's own `target` names it ("ECCS STOP lit")
           * and the step ticked on the two trip blocks alone.
           *
           * IT IS A PURE `cmd` ENTRY, AND THAT IS THE HONEST FORM, NOT A SHORTCUT. MEASURED at
           * this leg's own `hot_zero_power` boot, before and after `set_hpi {active:false}` (30
           * ticks each side): `eccs_mode` "standby" -> "standby", `hpi_active` false -> false,
           * `si_actuated` false -> false, command accepted {ok:true}. There is no SI to reset and
           * no pump running to stop, so securing an idle pump moves NOTHING a predicate could
           * read — a `p: 'hpi_active', op: '<', v: 1` sibling would be true at boot and would be
           * the pinned NON-EVENT this repo's own trap list names. The evidence is the press, so
           * the entry says so.
           * ⚠ §2n DOES NOT CLASSIFY IT AS ONE, and that is the sweep's shape rather than a
           * disagreement: it computes "has a state sibling" over the WHOLE step, and this
           * entry's two neighbours (the trip blocks) carry `p` — siblings that belong to
           * different actions and say nothing about whether the ECCS press is observable. So it
           * lands in CANDIDATES and passes there. Adding the step to `NO_STATE_EXPECTED` was
           * tried first and reddens the check; that runner's comment carries the detail.
           * ⚠ AND THE LAMP IS NO BETTER — the `target` above says "ECCS STOP lit", which sounds
           * gradeable and is not. It is `!esfAuto(s,'hpi') && !hpi_active` (pwr_board_wiring
           * :603), and this plant publishes NO `hpi` ESF arm at all (measured through the leg:
           * `automation.esf` is `{"afw":"auto"}` and nothing else), so the lamp is LIT AT BOOT,
           * lit at this step, and lit after the press — three samples, no change. Grading it
           * would be the pinned non-event one level further out.
           * SOFT-LOCK WINDOW, MEASURED rather than argued (guide R7 asks for it): `eccsStop`
           * refuses only when safety injection is LATCHED and either the 45-60 s reset relay is
           * still running or P-4 is not made. Driven to this step through the leg's own route
           * (borate, setpoint to 1900 psi, 2000 ticks) the plant sits at 1923 psi with
           * `si_actuated` false and the command returns {ok:true} — and it is re-issuable after a
           * Rewind from the same state, which is the other half of R7. No `overtaken` is
           * authorable: `overtaken` fires for the whole STEP, and the only candidate predicate
           * (`hpi_active < 1`) is true at boot, so it would skip the two trip blocks as well.
           * ORDER MATTERS: third in the array, so the replay issues it AFTER both blocks, which
           * is the order the text reads and the order the plant wants. */
          /* 3b is its own substep since the 2026-09-25 bring-down (was a `cont` of 3a); the row
           * order and every `cmd` are unchanged, so the replay's issue order is too. */
          wait_speed: 1, speed_text: true,
          accs: [{ cmd: { action: 'set_trip_block', trip_id: 'lo_press', blocked: true },
                   p: 'lo_press_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'],
                   tick: 'PZR PRESS LO-LO reads BLOCKED',
                   label: 'PZR PRESS LO-LO reads BLOCKED' },
                 { cmd: { action: 'set_trip_block', trip_id: 'si_trip', blocked: true },
                   p: 'si_trip_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'],
                   tick: 'SI REACTOR TRIP reads BLOCKED',
                   label: 'SI REACTOR TRIP reads BLOCKED' },
                 { cmd: { action: 'set_hpi', active: false },
                   p: 'eccs_auto_off', op: '>', v: 0,
                   hl: ['ECCS — Stop'],
                   tick: 'AUTO dark on the ECCS card',
                   label: 'AUTO dark on the ECCS card' }],
          /* 3c RESTORED AND REAL (2026-12-14, the ECCS AUTO/MAN switch; CURRICULUM, ruled 2026-08-03, teaches "ESF
           * arms / HPI-LPI to OFF"). Until this change the STOP press moved nothing (#739: AUTO did nothing on this plant,
           * so there was no switch to take out of it) and it was retired for one commit. STOP now puts the pump switch
           * in MAN, so a safety injection signal will not start the pumps: graded on the AUTO light (`eccs_auto_off`),
           * not on the press. `cmd` beside `p` so the replay and the route still press it. */
          hl: ['Trip Blocks', 'ECCS — Stop'], hl_watch: ['HPI/LPI'] },
        /* THE DUMP MUST BE IN PRESSURE MODE, AND THE CHAIN DOES NOT LEAVE IT THERE (layman playtest
         * 2026-09-07, #653 S2). `set_steam_dump auto` maps to 'pressure' only when the turbine is
         * tripped (pwr2_shell.js); a plant that arrives here from the shutdown leg was put in AUTO
         * at power, so its mode is still 'tavg' after the scram, and every DUMP SETPOINT stage is
         * inert. Measured (service, hot_full_power -> load 0 -> scram): mode 'tavg'; press AUTO
         * again -> 'pressure', and 640 psi then cools Tavg 287.7 -> 257.0 degC in 30 plant-minutes.
         * The leg's own hot_zero_power IC boots in 'pressure', which is why the replay never saw
         * it. The temperature acceptance moves into `accs` beside it (an `acc` is ignored when
         * `accs` exists — instructor_layer grades one or the other).
         *
         * GRADED ON THE STATE, NOT THE PRESS (#697 — the reported instance: "steam dump AUTO was
         * already green but it still required a press to check off step"). This leg's own
         * `hot_zero_power` IC boots with the dump ALREADY `auto`/`pressure` (measured, nothing
         * commanded), and the CHAIN makes it worse: `pwr_shutdown`'s last step (also fixed by
         * #697) presses this same AUTO command, so a player walking the authored round trip
         * arrives here with it already done twice over. The old accs[0] was a pure cmd-kind entry
         * with no predicate and no `overtaken` — it could never latch except on a fresh press, so
         * the tick was ceremonial at best and, per the owner's report, a nagging one. `p` and
         * `cmd` now live on ONE entry, same fix and same proof-by-injection as `pwr_shutdown`
         * step 3: `_gradeAccs` grades the `p` half regardless of any command, so a plant already
         * there ticks the box; `_accsCmdWatch` still latches the SAME entry on the press for a
         * plant that is not. `steam_dump_auto` reads 1 the instant the leg boots (it is
         * `dumpMode() !== 'off'`, true from the IC's own lineup) — that half is DECORATIVE by
         * design, not a hole: the real gate stays the sibling `tavg_c < 175` predicate below,
         * which still cannot be faked — TAVG mode carries the setpoint nowhere (this step's own
         * `note`), so a player who never actually switches the dump to pressure mode never sees
         * tavg fall and the step correctly does not complete.
         *
         * GRADED ON THE MODE since 2026-09-24 (OWNER RULING, selected "Grade the mode" — the ruling
         * is quoted on `pwr_shutdown` step 3). `p` is `steam_dump_press_mode`, no longer the lamp,
         * so "status PRESS" is what the row now reads. It is STILL met on arrival on every route
         * measured — standalone (`hot_zero_power` boots in pressure mode) and chained (the shutdown
         * leg's step 3 now requires PRESS) — and that is the plant's true state, not a hollow tick:
         * the step's Continue waits on 4b. Injection: the dump put in TAVG before this step and
         * AUTO never pressed leaves the row unmet (see 06_cooldown.md Notes). */
        { text: 'Cool the plant with the steam dump until residual heat removal (RHR) can start.',
          do: [{ t: 'If the STEAM DUMP card does not read STM PRESS, press its AUTO.', rows: [0] },
               { t: 'Type 120 in DUMP SETPOINT and press Enter.', rows: [1], until: { p: 'steam_dump_setpoint', op: '~', v: 0.8274, tol: 0.0035 } },
               { t: 'Wait for AVG COOLANT TEMPERATURE to read below 347 °F.', rows: [2, 3] }],
          alarm: 'Expect alarms for low coolant temperature, high condenser hotwell level and shutdown cooling not in service.',
        why: 'Water boils at a lower temperature when its pressure is lower, and the reactor water cools along with the steam. At 120 psi steam boils at about 341 °F, where RHR can take over. SG PRESS falls fast at first and slowly near the end. The controller holds about 60 °F per hour, under the 100 °F per hour limit. A real operator controls this rate by hand.',
          aim: 'The steam dump sets the steam pressure, and the steam pressure sets the temperature of the reactor water.',
          control: 'Dump SP', target: 'STEAM DUMP status STM PRESS; DUMP SETPOINT 120 psi; AVG COOLANT TEMPERATURE below 347 °F',
          predicts_alarms: ['low_tavg', 'rhr_not_aligned', 'hotwell_lvl_hi'],   /* the three 4c's note names (layman 2026-12-20 S-3) */
          wait_hint: false,
          /* ONE ENTRY SINCE 2026-09-28 (OWNER RULING, quoted on pwr2_dumpctl.js RAMP: the automatic ramp).
           * The typed DUMP SETPOINT is a TARGET; the controller walks its working setpoint down at a fixed
           * cooldown rate, so the replay types it once, exactly as the player does. 120 psi = 0.8274 MPa. */
          cmd: { action: 'set_steam_dump_setpoint', mpa: 0.8274 }, hold: 14400,
          saw: { p: 'tavg_c', op: '<', v: 250 },
          /* 600x, NOT 60x (OWNER RULING, 2026-10-14: "Change as you recommend", relations plan: cooldown 4 from 60x
           * to 600x). Head entries 4a/4b keep their own 1x; this rung is 4c's wait. MEASURED, routes harness, seeds 42
           * and 7 and Continue 120 s late: the step is 208.1 plant-min. In the browser (review 2026-10-15) the badge read
           * "actual 430x" and the step took 28.9 s of wall: about half a minute at 600x; slower machines take longer. */
          wait_speed: 600,
          /* THE CHART THIS LEG IS LED BY (relations plan): SG PRESS and the water it drags down, with PRIMARY
           * PRESSURE for the pressurizer's half. No SUBCOOLING MARGIN lane (review 2026-10-15): in Learning mode it traced
           * the true ~289 degF beside a tile pegged at 149 degF, and the pair is SG PRESS + Tavg. 4 h, NOT SHORTER: the
           * lesson is the whole curve (SG PRESS 1020 -> 120 psi over 208 plant-min, fast at the top, slow at the
           * bottom), and the lanes auto-range -- the reviewer's 50-min screenshot shows Steam P on a 580-1160 psi span with
           * the fall filling the lane. A 1 h window would scroll the top of the curve off before the step is half done. */
          trend: ['steam_p', 'tavg', 'pressure'], window: 14400,
          pair: ['steam_p', 'tavg'],
          /* 4c: `< 175` (347.0 °F, printed "347") -> `< 174.72` (346.5 °F, the floor of "346"). */
          /* 4a IS A CHECK SINCE THE 2026-09-25 bring-down ("Check ... If it does not, press AUTO").
           * The `cmd` stays so the replay still exercises the press. MEASURED, `hot_zero_power`,
           * seed 42: AUTO pressed once and then twice more on a dump already in PRESS -> mode
           * stays 'pressure', DUMP SETPOINT stays 7.03 MPa (1020 psi) over 100 plant-s. The press
           * cannot take the dump OFF PRESS while the turbine is tripped (pwr2_shell
           * `set_steam_dump`: auto -> 'pressure' when `tb.tripped`), which it is on every route
           * into this leg. */
          accs: [{ cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_press_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   tick: 'STEAM DUMP status STM PRESS',
                   wait_speed: 1, label: 'STEAM DUMP AUTO lit, status STM PRESS' },
                 /* 4b: the box renders whole psi, so "120" is [119.5, 120.5) psi = 0.8274 +/- 0.0035 MPa. */
                 { p: 'steam_dump_setpoint', op: '~', v: 0.8274, tol: 0.0035,
                   hl: ['Dump Setpoint'],
                   tick: 'DUMP SETPOINT 120 psi',
                   /* LAYMAN 2026-12-20 b S-6: RAMPING still lit at SG PRESS 125-127 psi through step 6. MEASURED (routes harness,
                    * typical seed 42, control_state.steam_dump_ramping with the valve tag at 1 % or more): RAMPING from 60.3 plant-min
                    * (step 4) to 265.1 (step 8 entry); step 4 ends at 262.9 on every route measured (its Tavg row). */
                   note: 'The STEAM DUMP status reads RAMPING while it lowers SG PRESS to 120 psi by itself. It can keep reading RAMPING for about 2 plant-minutes after the AVG COOLANT TEMPERATURE line is ticked.',
                   wait_speed: 1, label: 'DUMP SETPOINT reads 120 psi' },
                 { p: 'tavg_c', op: '<', v: 174.72,
                   hl_watch: ['Tavg', 'SG Pressure'],
                   tick: 'AVG COOLANT TEMPERATURE below 347 °F',
                   /* LAYMAN 2026-12-20 S-6: 3.3 plant-hours passed in 24 s of wall and the "watch" read as unwatchable. MEASURED
                    * (verifier, seed 42): the step is 203.6 plant-min = 20.4 s of wall at 600x; the 4 h chart window holds it all.
                    * S-3: Condenser Hotwell Level High came in unexplained. MEASURED: hotwell 52.4 -> 58.40 % at 71.6 plant-min into
                    * the step (Tavg 476 degF), peak 60.18 %, 58.334 % at the leg's end against the 58.33 % setpoint, never clears;
                    * the dump's steam condenses into the hotwell while aux feed draws the storage tank 75.6 -> 61.8 %, then the
                    * reject returns the excess. `predicts_alarms` tags the tile for this step (display only); NOT `expect_alarms`,
                    * which a caution cannot use (only warning/critical reach the fast-forward drop, see the field's note). */
                   speed_text: '600×. This takes about 20 seconds.',
                   note: 'Expect three alarms as the plant cools. Low Coolant Temperature lights near 532 °F, because you are cooling the water on purpose. Condenser Hotwell Level High lights because the dumped steam turns back to water in the condenser; the extra flows back to the storage tank. Shutdown Cooling Not In Service lights near 350 °F, because RHR is not connected until step 9. This is normal.',
                   label: 'AVG COOLANT TEMPERATURE below 347 °F' },
                 /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led,
                  * one graded relation per leg; inbox/670_redesign/relations_plan.md): the steam generator is the only heat
                  * sink, and the steam pressure the dump holds sets the water's temperature through saturation. A `cont` of
                  * 4c, appended so no letter or row index moves. `moves` LATCHES and owes the whole 600 s window, so it
                  * cannot tick on entry. Both channels are board INSTRUMENTS (Hard Rule 1).
                  * MEASURED 2026-10-15, routes harness at 600x, instrument trace every broadcast (60 plant-s apart at 600x):
                  *   - Before DUMP SETPOINT is typed SG PRESS sits at 1014-1020 psia: nothing moves, nothing can tick.
                  *   - The row ticks 17.6 plant-min into the step (SG PRESS 881 psia) on typical seeds 42 and 7, Continue
                  *     120 s late, and the five mistake routes alike: the window fills at ~10.5 min, then the 5-instant debounce
                  *     costs five 60 s broadcasts. A few seconds of wall after 4b.
                  *   - Every 10 plant-min of the step meets it (394 of 394 windows, seed 42): SG PRESS falls 76 psi per
                  *     10 min at the top and 15.5 psi at the bottom while AVG COOLANT TEMPERATURE falls 8.8-10 degF each time
                  *     (the saturation curve flattening, ~9.5 -> ~1.7 psi per degF). Seed 7's thinnest window is 14.9 psi, at
                  *     the step's end, long after the latch. No pegged gauge on either channel (SG PRESS 0-1740 psia). */
                 { cont: true, tick: 'AVG COOLANT TEMPERATURE falling with SG PRESS', p: 'steam_pressure_mpa', op: 'moves', dir: 'down', v: 0.1034, window: 600,
                   with: { p: 'tavg_c', dir: 'down', v: 2.778 },
                   /* PAST TENSE, NO NUMBERS (review 2026-10-15): the row latches, and by the step's end SG PRESS sits flat at
                    * 120 psi, so a present-tense label is false after the tick; and 15 psi is ~0.4 px on the chart's pressure
                    * lane over 4 h, so the label claims only what a player can see. The grading keeps its numbers above. */
                   label: 'AVG COOLANT TEMPERATURE fell as SG PRESS fell (tiles and chart)' }],
          hl: ['Steam Dump — Auto', 'Dump Setpoint'], hl_watch: ['Steam Dump Status', 'Tavg', 'SG Pressure'] },
        { text: 'Lower the pressure setpoint as far as it goes.',
          do: [{ t: 'Type 1700 in SET PZR PRESSURE and press Enter.', rows: [0], until: { p: 'pressure_setpoint', op: '~', v: 11.72, tol: 0.03 } },
               { t: 'Wait for PRIMARY PRESSURE to read below 1770 psi.', rows: [0] }],
          alarm: 'Expect an alarm for pressure relief valve open.',
        why: 'Below 1700 psi the heaters have no target to hold. A real cooldown leaves the setpoint there and lowers the pressure with the spray.',
          aim: 'The setpoint box stops at 1700 psi. Below that, you lower the pressure by hand.',
          control: 'Pressure SP', target: 'SET PZR PRESSURE 1700 psi; PRIMARY PRESSURE below 1770 psi',
          cmd: { action: 'set_pressure_setpoint', mpa: 11.83 }, hold: 1500,
          ramp: [{ action: 'set_pressure_setpoint', arg: 'mpa', points: [13.1, 11.83] }],
          /* 12.2 MPa is 1769.5 psi, already under the "1770" band: the edge stands. */
          wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'pressure_mpa', op: '<', v: 12.2,
                   tick: 'PRIMARY PRESSURE below 1770 psi',
                   /* LAYMAN 2026-12-20 S-5: "five" was short. MEASURED (verifier, seed 42): the valve open 9.2 plant-s, the alarm 10.2 s. */
                   note: 'Expect an alarm for about ten plant-seconds: Pressure Relief Valve Open. The valve opens when pressure is 100 psi above the setpoint, and you just lowered the setpoint by 200 psi. This is normal.',
                   label: 'PRIMARY PRESSURE below 1770 psi' }],
          hl: ['Pressure SP'], hl_watch: ['Primary Pressure'] },
        /* 50 %, NOT 100 % (layman playtest pass 2, #653 S-3/S-8). The player's pressurizer went
         * SOLID on 100 % spray (level 48 -> 100 % in three plant-minutes, spray then shut itself
         * off, pressure bounced back UP through the accumulator window and latched the clock hold)
         * and pressure had run through the whole 1615 -> 665 window before the isolate step was
         * reached. Measured through the gate's own harness (procedures_harness, seed 42), the end of
         * the wait step: 100 % -> 154 psi with level 69 %, the window ~4.5 min; 50 % -> 233 psi with
         * level 66 %, the window over 5 min; 20 % -> 465 psi, too slow for the RHR step. The old
         * 100 % replay passed at 228 psi / 65 % from a 27 % start — the player started at 48 %
         * after the fast dump walk, and went solid. Accepted at 1615 psi, where the accumulator
         * valve regains power — the next step's own window. */
        /* ONE STEP AGAIN — THE PRESSURE-CONTROL HANDOVER *(OWNER RULING, 2026-09-13: "1:A, 2:A,
         * 3:a now. I will playtest after you make these changes.")*, option A being this run only.
         * Heaters off and spray to 50 % are one mechanical handover and the owner's principle for
         * merging is "fewer beats for mechanical work".
         *
         * ⚠ THIS IS THE PAIR #653 PASS 3 S-5 DELIBERATELY SPLIT, AND THE MERGE DOES NOT PUT THE
         * DEFECT BACK. Read the old note before touching this again: "The heater-off was a
         * CMD-KIND ENTRY on the spray step, and the evidence matcher latches only while the step
         * is ACTIVE — the player pressed OFF while the setpoint step was still ticking, the board
         * showed OFF lit and HTR PWR 0 %, and '○ Heaters OFF' stayed open until AUTO-then-OFF
         * re-issued the command inside the step." The failure was the CMD-KIND grading, not the
         * pairing: a press that happened before the step went active could never be seen.
         * So the heater half is graded on STATE here (`heater_auto`, the lamp), which is true
         * whenever the plant is in it and cannot care when the button was pushed — the same
         * "grade the lineup, not the press" rule #731 settled for trip blocks. Merging it back as
         * a cmd entry would revert #653 S-5; that is the one thing this step must never become.
         *
         * COMMAND ORDER SURVIVES THE MERGE. `st.cmd` (heaters off) is issued at step entry and
         * the spray is `replay_then` on the heater row (since 2026-09-25), so heaters-off lands
         * first and the spray second, which is the order the text states and the plant needs.
         * ⚠ NOT a #729 coupling — an earlier draft of this comment said so and sent the reader to
         * the wrong measurement. #729's order lesson is several steps later and is about shutting
         * the SPRAY before the RHR align. Heaters-before-spray predates it and was authored in the
         * split's own `why`.
         * ⚠ AND THE ORDER IS NO LONGER ENFORCED BY THE CARD. Split, the spray instruction was not
         * drawn until the heaters were off; merged, both rows are live at once and the lettered
         * rows deliberately imply no sequence. MEASURED cost of getting it wrong (spray to 50 %
         * with the heaters left in AUTO): the manual demand is zeroed, pressure reverses and
         * climbs from 962 to 1666 psia over ~60 plant-minutes while the selector still reads
         * MANUAL. The step does NOT complete — the heater row stays unmet, so it is recoverable
         * and not a soft lock — but nothing on the card explained why, which is what the first
         * sentence of the `note` is now for. */
        { text: 'Turn off the heaters and lower the pressure with the spray.',
          do: [{ t: 'Press OFF under HEATER.', rows: [0] },
               { t: 'Type 50 in the SPRAY box and press Enter, then press MANUAL (under SPRAY).', rows: [1], until: { p: 'spray_demand_pct', op: '~', v: 50, tol: 5 } },
               { t: 'Do not set SPRAY above 50 %.', rows: [1] },
               { t: 'Wait for PRIMARY PRESSURE to read below 1615 psi.', rows: [2] }],
          alarm: 'Expect an alarm for accumulators still lined up.',
        why: 'Spray condenses steam in the pressurizer, so pressure falls. Lower pressure also shrinks SUBCOOLING MARGIN, how far the reactor water is below boiling. That margin has to stay above zero.',
          aim: 'The spray lowers pressure only once the heaters stop making new steam.',
          control: 'Pressurizer Heaters (PZR)', target: 'OFF lit under HEATER; SPRAY MANUAL at 50 %; PRIMARY PRESSURE below 1615 psi',
          cmd: { action: 'set_heater', power_pct: 0 }, hold: 240,
          /* THE 50 % IS GRADED NOW (#739, 2026-09-13). The step warned in its own `note` that a
           * player at 100 % fills the pressurizer solid, and then ticked on PRIMARY PRESSURE
           * alone — which 100 % satisfies FASTER. `spray_flow_pct` is the DELIVERED flow (true
           * state), and it tracks the demand exactly: MEASURED 50.000 at the end of this step and
           * at the end of every step through step 12, down to 11.0 psi (0.076 MPa), so the band is not a
           * high-pressure-only artefact. tol 5 is 45..55 %, which the note's own failure mode
           * (100 %) misses by nine tolerances; `~` two-sided also catches a player who set it too
           * LOW and is watching a cooldown that will not finish.
           * The pressure `acc` had to become an `accs` ENTRY, not sit beside one — `accs`
           * REPLACES `acc` in `_gradeAccs`, which is exactly the dead field #739 filed against
           * `pwr_heatup` step 14 (15 before #823). Both halves are entries; neither is silent. */
          /* THREE ROWS, IN THE ORDER THE PLAYER ACTS (#741 lettered substeps). The heater lamp is
           * first because the heaters go off first; the spray carries the step's SECOND command
           * and its own state; the pressure row is the consequence and carries no `ask`, because
           * a row reading "6c. Press PRIMARY PRESSURE below 1615 psi" would be an instruction the
           * player cannot follow. */
          /* 6b's pressure row: `< 11.14` (1615.7 psi, printed "1616") -> `< 11.131` (1614.4 psi,
           * under the "1614" floor of 1614.5). It is a `cont` of 6b: the consequence of the spray. */
          /* 2026-09-25 bring-down: the pressure row is its own substep, 6c ("Wait for PRIMARY
           * PRESSURE to read below 1615 psi"), and carries the 5× and the spray note — the file
           * puts both after 6c. 6b draws no speed line of its own; while it is the active substep
           * the step's 1× applies. */
          /* THE SPRAY PRESS IS `replay_then`, NOT A ROW `cmd` (2026-09-25 bring-down). A `cmd`-kind
           * `~` row is set met BY THE PRESS in handleCommand, before the flow agrees, and then the
           * gauge grading takes it back off while the flow ramps (the instructor's own note names
           * this row). MEASURED on the route gate's typical player: "untick step 6 row 2 (PZR SPRAY
           * at 50 %) after 0.7 s met" — a tick that flashes off for the ~3.4 plant-s the delivered
           * flow takes to reach 45 % (pzr_spray_flow sampled every 0.1 s at 1x: 44.87 % at +2.3 s,
           * 45.36 % at +2.4 s after the press). Graded on the flow alone it ticks once, when the
           * gauge is in band. The replay issues the press once the heater row is met — heaters
           * first, one tick apart, the order the text states. */
          replay_then: { after_acc: 0, cmd: { action: 'set_spray', open: true, pct: 50 } },
          /* ORDERED (2026-09-25 bring-down). MEASURED on the route gate's typical player, step 6
           * entry at 1746 psia against the 1700 psi setpoint: the spray is still in AUTO and
           * already DELIVERING — 55.1 % falling to 39.1 % over the first 1.2 plant-s — so the
           * unordered "PZR SPRAY at 50 %" row ticked on the AUTO spray passing through its 45-55 %
           * band with nothing pressed, then let go 0.7 s later. Ordered, it cannot latch until the
           * heater row has (the order the text states, and the one the plant needs: sprayed with
           * the heaters in AUTO, pressure climbs back). */
          accs_ordered: true,
          wait_hint: false,
          wait_speed: 1,
          accs: [{ p: 'heater_auto', op: '<', v: 1,
                   hl: ['Pressurizer Heater — Off'],
                   tick: 'HEATER OFF',
                   note: 'Turn off the heaters first. In AUTO they keep making steam, and pressure rises instead of falling.',
                   wait_speed: 1, label: 'OFF lit under HEATER' },
                 { p: 'spray_demand_pct', op: '~', v: 50, tol: 5,   /* what the player set, as in steps 11 and 12. MEASURED 2026-12-24: 14 plant-minutes before Continue the pressurizer is full, the FLOW reads 0, and Continue went dark for good */
                   hl: ['Pressurizer Spray — Manual'], hl_watch: ['Pressurizer Spray (PZR)'],
                   tick: 'SPRAY box at 50 %',
                   label: 'SPRAY box at 50 %' },
                 { p: 'pressure_mpa', op: '<', v: 11.131,
                   hl_watch: ['Primary Pressure'],
                   tick: 'PRIMARY PRESSURE below 1615 psi',
                   /* LAYMAN 2026-12-20 b S-1: the Background says lowering pressure "spends SUBCOOLING MARGIN" over a tile pegged at
                    * its 83 degC (149.4 degF) instrument top from step 4 on. MEASURED (routes harness, VLOG every 30 plant-s): the tile
                    * pegs at 124.8 plant-min (step 4, 1923 psia) and comes off it at 612 psia in step 8 on typical seeds 42 and 7,
                    * spray_off_late and spray_off_at_rhr, 599 psia in step 7 on acc_close_late_600, 581 psia (60 s samples) on
                    * spray_off_late lingering. "about 600 psi" covers 581-613. */
                   /* THE 5x RUNG STAYS, THE NOTE NAMES THE HOLD (layman 2026-12-21 S-1). The engine's accumulator hold (`_accHoldDown`,
                    * pwr2_engine.js) refuses any rung above 1x once pressure is 10 psi into the 1615-665 psi window with SI blocked and
                    * the valve open. MEASURED (routes harness, holds on): 5x granted at 1739 psi, clock to 1x at 1605 psi, 6c ticks at
                    * 1595-1601 psia. Dropping the rung was tried: it moved the typical route's step-11 COOLDOWN RATE tile peak from -93.37
                    * to -95.01 degF/hr (seed 42, noise phase only), past the owner-ruled 95 margin (`rate_max_F_hr`); seed 1 already reads
                    * -95.29 on develop bd92193d with the rung. Kept pending that call. */
                   /* lane/accum 2026-12-21: accum_aligned at 1600 psig (1615 psia, Ginna TS Bases B 3.5.1). MEASURED (routes, typical seed 42):
                    * lit in 6c at +40 s, 1613 psia / 342.9 degF, valve open; out ~9 plant-s later when step 7 closes the valve. The
                    * 1615 -> 665 psia band takes 8.0 plant-min (WR_HLOG 1-min rows), the figure Manuals 06 PWR-A32 and 12 quote. */
                   note: 'At 50 % spray, pressure falls about 3 psi a second, so this takes under a minute. The clock drops to 1× just below 1615 psi and stays there until step 7. Expect an alarm there: Accumulators Still Lined Up. This is normal, and it goes out when you close the accumulator valve in step 7. SUBCOOLING MARGIN stays at 149 °F, the top of its scale, until PRIMARY PRESSURE falls to about 600 psi. From there you can watch it fall.',
                   wait_speed: 5, label: 'PRIMARY PRESSURE below 1615 psi' }],
          /* WATCHDOG_SPEC §8: from 6b (SPRAY at 50 %) until step 10. No RHR exemption: the strand is spray shut at step 9 with RHR aligned (401 psia). */
          watch: [{ id: 'cooldown.spray_until_rhr', from: 1, until: 10, p: 'spray_demand_pct', op: '>', v: 1, grace_s: 30,
                    kind: 'fixable', fix: 'Type 50 in the box under SPRAY, press Enter, then press MANUAL under SPRAY', hl: ['Pressurizer Spray — Manual'],
                    say: { learning: 'The spray is off, so PRIMARY PRESSURE stops falling. Left off, it stays above 440 psi, and you cannot press ALIGN on the RHR card in step 9.',
                           industry: 'PZR spray secured early; RCS pressure no longer falling. RHR suction (step 9) cannot be opened above 440 psi.' } }],
          hl: ['Pressurizer Heater — Off', 'Pressurizer Spray — Manual'], hl_watch: ['Pressurizer Heaters (PZR)', 'Pressurizer Spray (PZR)', 'Primary Pressure'] },
        /* "green ring" -> "pulsing ring" — the sibling of the heatup step, same #653 S-8 fix. */
        { text: 'Close the accumulator valve. Below 665 psi the tanks would empty into the plant.',
          do: [{ t: 'Press the accumulator valve to close it before 665 psi (just above the ACCUMULATORS tile).', rows: [0] }],
        why: 'The accumulators are tanks of water and boron, pushed by nitrogen gas. Above 1615 psi their valve has no power. Below 665 psi the nitrogen pushes the water into the plant.',
          aim: 'If you close the valve in that range, the tanks stay full for the next heatup.',
          control: 'Accumulator valve', target: 'ACCUMULATORS tile reads ISOLATED and 100 %',
          cmd: { action: 'close_accumulator_valve' }, hold: 30,
          wait_speed: 1, speed_text: true,
          /* #965 sweep: the falling-pressure speed hold (pwr2_engine, "THE FALLING HALF") keeps the clock at 1x from the
           * window's top until the valve shuts; the note says so. */
          note: 'The valve symbol is just above the ACCUMULATORS tile, left of ECCS INJ FLOW. At 50 % spray you have about 8 plant-minutes. The clock stays at 1× until the valve is shut.',
          accs: [{ p: 'accumulator_valve_open', op: '<', v: 0.5,
                   tick: 'ACCUMULATORS reads ISOLATED',
                   label: 'ACCUMULATORS tile reads ISOLATED',
                   /* #965 sweep: still open below the cover gas, the tanks discharge (MEASURED, seed 42: shut 480 plant-s late
                    * 95.96 %, 600 s late 82.9 %) and no board control refills them, so 13c can never be met. Said here, where
                    * it happens, instead of ~6 plant-hours later at 13c. */
                   strand: { p: 'accumulator_volume_pct', op: '<', v: 99.5, rewind_to: 7,
                     text: 'ACCUMULATORS reads below 100 %: PRIMARY PRESSURE fell under 665 psi with the valve open, so the tanks are emptying into the plant, and nothing on this board refills them. Close the valve now to keep what is left. Step 13 checks they are full: {rewind}',
                     industry: 'ACCUMULATORS DISCHARGING: RCS pressure below cover gas with the isolation valves open; no fill path modeled. Close the isolation valves. Step 13 verifies accumulator volume: {rewind}' } }],
          /* WATCHDOG_SPEC §8: arms when step 7 is checked off; a late close has already emptied the tanks by then (133 plant-min of silence before 13c). */
          watch: [{ id: 'cooldown.accum_inventory', from: 'step', until: 13, p: 'accumulator_volume_pct', op: '>=', v: 99.5, grace_s: 30,
                    kind: 'rewind', expect: ['pzr_level_dev_high'],
                    say: { learning: 'PRIMARY PRESSURE fell under 665 psi before the accumulator valve was closed, so the tanks emptied part of their water into the plant. Nothing on this board refills them.',
                           industry: 'Accumulators partly discharged: RCS pressure fell below cover-gas pressure (665 psi) before the isolation valves were shut. No fill path modeled; the tanks stay below full.' } }],
          hl: ['Accumulator valve'], hl_watch: ['Accumulators', 'Primary Pressure'] },
        { text: 'Keep the spray on until pressure is under the RHR limit.',
          do: [{ t: 'Wait for PRIMARY PRESSURE to read below 413 psi. Leave the spray on.', rows: [0] },
               { t: 'If PRESSURIZER LEVEL rises past 80 %, lower the SPRAY number and press Enter.', rows: [0] }],
        why: 'ALIGN on the RHR card does not work above 440 psi, so leave the spray running. If you shut it now, pressure stops falling, or rises again, and stays above that limit. SUBCOOLING MARGIN stays above 100 °F in this step.',
          aim: 'You cannot connect RHR above 440 psi. The spray brings the pressure down that low.',
          control: '(observe)', target: 'PRIMARY PRESSURE below 413 psi; PRESSURIZER LEVEL below 80 %',
          /* `< 2.85` (413.4 psi, printed "413") -> `< 2.844` (412.5 psi, the floor of "412"). */
          hold: 1200, wait_hint: false,
          wait_speed: 60, speed_text: true,
          accs: [{ p: 'pressure_mpa', op: '<', v: 2.844,
                   tick: 'PRIMARY PRESSURE below 413 psi',
                   label: 'PRIMARY PRESSURE below 413 psi' }],
          /* NO PULSE ON A STEP WHOSE OWN TEXT SAYS "DO NOT SWITCH THE SPRAY OFF" (#653 S-3b,
           * 2026-09-15). This carried `hl: ['Pressurizer Spray (PZR)']` — the ACT-ON-THIS cue on
           * the one control the step tells the player to leave alone, on a step with no `cmd`.
           * The spray moves to `hl_watch` (steady) so it is still marked; `control` is
           * '(observe)', so `stepHlLabels`' fallback produces no press target at all. */
          hl_watch: ['Pressurizer Spray (PZR)', 'Primary Pressure', 'Pressurizer Level'] },
        { text: 'Connect RHR to the reactor water so it can cool the plant.',
          do: [{ t: 'Type 7 in HX SPLIT (RHR card) and press Enter.', rows: [0], until: { p: 'rhr_hx_fraction', op: '~', v: 0.07, tol: 0.02 } },
               { t: 'Press ALIGN on the RHR card.', rows: [1] }],
        why: 'ALIGN opens RHR\'s inlet valve, which the plant allows only below 440 psi. HX SPLIT is the share of the flow that goes through the heat exchanger, so it now sets how fast the plant cools. It may read 100 %, so you turn it down before you connect RHR. 7 % is a gentle start.',
          aim: 'From here until the plant is cold, RHR carries the heat out.',
          control: 'Residual Heat Removal (RHR)', target: 'ALIGN lit on the RHR card; HX SPLIT 7 %',
          cmd: { action: 'set_rhr_hx', pct: 7 }, hold: 60,
          /* THE SPLIT FIRST, THEN ALIGN (2026-12-23, manual review): MEASURED seed 7, ALIGN pressed with the split still at 100 % took the coolant
           * from 341 to 314 degF in about 2 minutes and to 280 in 5, and letdown shut on low level. */
          /* HX SPLIT IS GRADED NOW (#739, 2026-09-13), AND #739's OWN REASON FOR IT WAS WRONG.
           * The issue argued the check is not vacuous because `pwr2_engine.js:707` initialises
           * `hx_fraction = 0`. That line is inside `if (ic.cold)` and this leg starts from
           * `hot_zero_power`, which is NOT cold: MEASURED at this leg's boot,
           * `control_state.rhr_hx_fraction = 1`. So the player is THROTTLING 100 % -> 7 %, not
           * opening 0 % -> 7 %. The conclusion survives — it is a real action with a real effect
           * on the cooldown rate, and it was ungraded — but for the opposite reason, and the
           * before-value is the one a fresh reader needs.
           * ONE ENTRY CARRYING BOTH HALVES, step 3's shape: `cmd` so the replay performs the
           * action the player is told to perform (nothing else in this leg sets the split before
           * step 12's ramp, so a bare predicate would simply red), and `p` so a plant already
           * throttled there ticks the box. `rhr_hx_fraction` is a FRACTION on the wire and 7 %
           * on the card; tol 0.02 is +/- 2 points. */
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'rhr_hx_fraction', op: '~', v: 0.07, tol: 0.02,
                   hl: ['RHR — HX Split'],
                   tick: 'HX SPLIT at 7 %',
                   label: 'HX SPLIT at 7 %' },
                 { cmd: { action: 'set_rhr', active: true },
                   p: 'rhr_valve_open', op: '>', v: 0,
                   hl: ['RHR — Align'], hl_watch: ['Primary Pressure'],
                   tick: 'ALIGN lit on the RHR card',
                   label: 'ALIGN lit on the RHR card' }],
          hl: ['RHR — HX Split', 'RHR — Align'], hl_watch: ['Residual Heat Removal (RHR)', 'Primary Pressure'] },
        /* ⚠ THE SPRAY STAYS ON HERE (#729, owner playtest #724 item 19). Shut at this step, with the pressurizer's metal still hot, pressure climbs
         * back: MEASURED 2026-12-23 (#973), shut as step 11 opens, 394 -> 415 psia, where the cold overpressure relief lifts. With the pump
         * stopped the spray water comes from the charging pumps (#973; WTSM 4.1, ML11223A214), so pressure falls slower, not faster.
         * WHY NOT SPRAY LOWER FIRST, WITH THE PUMP RUNNING: the pumps need "at least 320 psig" (335 psia) under them (WTSM 19,
         * ML11223A342, p. 19-3), so the last of it is the job of the charging water. */
        { text: 'Stop the reactor coolant pumps and auxiliary feed now that RHR is cooling the plant.',
          do: [{ t: 'Press OFF beside the reactor coolant pump (above RCP FLOW).', rows: [0] },
               { t: 'Press STOP on the AUX FEED WATER card.', rows: [1] },
               { t: 'Leave the spray on.', rows: [0, 1] }],
        why: 'The spray stays on. The metal of the pressurizer is still hot, so it keeps boiling water and pushing pressure up. With the heaters off and the setpoint at its lowest, 1700 psi, only the spray removes that heat. With the pumps stopped, the spray water comes from the charging pumps. That is less water, so pressure falls more slowly.',
          aim: 'RHR now moves the water and removes the heat, so the pumps only add heat and the steam generator does not need more water.',
          control: 'RCP ON/OFF', target: 'RCP FLOW falling; STOP lit on the AUX FEED WATER card',
          cmd: { action: 'set_rcp', running: false }, hold: 60,
          wait_speed: 1, speed_text: true,
          /* NO "LEAVE THE SPRAY ON" ROW OR NOTE (OWNER playtest 2026-09-28: "we dont need to keep saying
           * to leave spray on. the player wont turn it off just because we didnt say to leave it on.").
           * The `why` still says why it stays; step 11's 11c is where it comes off. */
          accs: [{ p: 'pump_flow_pct', op: '<', v: 50,
                   hl: ['RCP — Off'],
                   tick: 'RCP FLOW below 50 %',
                   label: 'The pumps are slowing down' },
                 /* AUX FEED OUT OF AUTO, HERE (2026-12-23): Mode 4, RHR in service, and the coolant pumps' heat gone. [sourced]
                  * Ginna TS Bases B 3.3.2 (ML20339A221): "In MODE 4, AFW actuation is not required to be OPERABLE because either
                  * AFW or residual heat removal (RHR) will" carry the heat. Graded on the STOP light. */
                 { cmd: { action: 'set_afw', active: false },
                   p: 'afw_auto_off', op: '>', v: 0,
                   hl: ['AFW — Stop'], hl_watch: ['AFW', 'SG Level'],
                   tick: 'AUX FEED WATER STOP lit',
                   label: 'STOP lit on the AUX FEED WATER card' }],
          /* THE CARD, NOT ALSO THE PUMP *(OWNER, 2026-09-09 playtest, #684 §D: "When the RCP is
           * highlighted it should highlight the RCP card not the pump. Currently both get
           * highlighted.")* — his SECOND report of it, after #607 item 1. One label lights one
           * element, so "both get highlighted" is a step naming both: 'RCP Run/Stop' is the
           * card (imrsjyqoq6t) and 'Reactor Coolant Pumps (RCP)' is the pump art on the loop
           * (imrobpq4a70), and their rects overlap. Every other pwr2 RCP step already names
           * the card alone; this was the last one that did not. The pump label STAYS in the
           * vocabulary — the wiring reserves it for watch-the-flow steps. */
          hl: ['RCP — Off', 'AFW — Stop'], hl_watch: ['RCP ON/OFF', 'AFW', 'SG Level'] },
        /* 25 % WAS OVER THE 100 degF/hr LIMIT THIS STEP'S OWN NOTE CITES (#729, 2026-09-12,
         * owner playtest #724 item 19: "average coolant temperature isnt dropping and if it is
         * it iwll take hours at real time" — he had it backwards, and so did this step).
         *
         * The old `why` claimed *"25 % reaches Mode 5 in about two plant-hours at close to 90 degF
         * per hour, just inside the limit."* MEASURED full stack from this step's own entry state
         * (300.0 degF, RCPs off, spray held, seed 42, `inbox/724/m19f.js`), on the exchanger BEFORE #864
         * (multiply a split by 1.36 for the same duty today):
         *
         *   HX SPLIT 25 %  worst -193 degF/hr, average -154 degF/hr, Mode 5 in 0.66 plant-h
         *   HX SPLIT 15 %  worst -120 degF/hr
         *   HX SPLIT 12 %  worst  -95 degF/hr, average  -74 degF/hr, Mode 5 in 1.36 plant-h
         *
         * So the authored 25 % ran at 1.9x the limit and finished in a third of the time the text
         * promised. 12 % is the split that actually honours the sourced 100 degF/hr ceiling
         * (WTSM App 19-1, ML11223A342; NUREG-1431 LCO 3.4.3; ruled 2026-08-09 on #398), and at 12 %
         * "about two plant-hours" becomes very nearly true instead of being off by 3x.
         * `Manuals/04` PWR-N15 step 6 said "walk it 7 -> 25 %" and moves with this. */
        /* REWORDED 2026-09-24 (OWNER RULING, selected "Reword only": "Change the text to describe the
         * rate the plant actually gives."). The #729 figures above were taken from 300 degF; the
         * leg enters this step near 341.6 degF. MEASURED on the COOLDOWN RATE tile
         * (`bdRhrCooldownRate` = round(instruments.tavg_rate x 9/5), whole degF/hr, a 600 s lag):
         * player who types 12 once (route harness, seed 42) -> -92 at +10 min, -104 at +20, peak
         * -106 at +27, over 100 for 12.7 plant-min, -86 at +60, 199 degF at +100 min; the true
         * 5-minute rate peaks -158 degF/hr at +4 min. Authored replay (ramps 7 -> 12) -> tile peak
         * -85 at +42 min, never over 100, 199 degF at +120 min. Split and physics unchanged. */
        { text: 'Cool to Mode 5 with RHR, under 100 °F/hr.',
          do: [{ t: 'Type 11 in HX SPLIT and press Enter.', rows: [0, 1], until: { p: 'rhr_hx_fraction', op: '~', v: 0.11, tol: 0.005, latch: true } },
               { t: 'HX SPLIT reads above 30 %. Type 11 in it and press Enter.', rows: [0, 1, 2, 3], fix: true, when: [{ p: 'rhr_hx_fraction', op: '>', v: 0.305 }, { p: 'tavg_rate_ind_c_per_hr', op: '<', v: -50.28 }] },
               { t: 'OFF is lit under SPRAY. Type 50 in the SPRAY box, press Enter, then press MANUAL.', rows: [1], fix: true, until: { p: 'spray_demand_pct', op: '>', v: 1 } },
               { t: 'Leave the spray on until PRIMARY PRESSURE reads below 330 psi.', rows: [1] },
               { t: 'When PRIMARY PRESSURE reads 330 to 315 psi, press OFF under SPRAY.', rows: [2] },
               { t: 'Wait for AVG COOLANT TEMPERATURE to read below 199 °F.', rows: [3] },
               { t: 'If COOLDOWN RATE reads above −50 °F/hr, or above 0, raise the HX SPLIT number by 3.', n: 3, hx: true, rows: [1, 3], when: { p: 'tavg_rate_ind_c_per_hr', op: '>', v: -27.5 }, after_s: 600, line: 'COOLDOWN RATE is above −50 °F/hr. Raise HX SPLIT by 3, then wait 10 plant-minutes.' },
               { t: 'If COOLDOWN RATE reads below −90 °F/hr, lower the HX SPLIT number by 3.', n: -3, hx: true, rows: [1, 3], when: { p: 'tavg_rate_ind_c_per_hr', op: '<', v: -50.28 }, after_s: 600, line: 'COOLDOWN RATE is below −90 °F/hr. Lower HX SPLIT by 3, then wait 10 plant-minutes.' },
               { t: 'Then wait 10 plant-minutes.', wait_s: 600, rows: [1, 3], pace: true }],
          rules: 'After the first 10 plant-minutes',
        why: 'A reactor that has shut down still makes heat, called decay heat. RHR has to remove that heat before it can cool the plant, so the HX SPLIT you need depends on how long ago the reactor was running. If it ran at full power 4 plant-hours ago, you need about 20 to 45 %. If it has been shut down for a long time, about 11 % is enough. As the water cools, the same HX SPLIT removes less heat, so you raise it as you go. The limit is 100 °F in any one hour. The tile averages over a shorter time and reads higher, so the Cooldown Rate High alarm is an early warning. It does not mean you passed the limit.',
          aim: 'HX SPLIT controls how fast the plant cools, and COOLDOWN RATE shows the result.',
          control: 'Residual Heat Removal (RHR)', target: 'AVG COOLANT TEMPERATURE below 199 °F',
          wait_hint: false,
          /* HOLD 9000 -> 7200 s (#729), and 5400 was tried first — see the end of this note. 9000 s was authored for the 25 % split, which reaches
           * Mode 5 in 0.66 plant-h; at 12 % it is 1.36 plant-h (4890 s), so 5400 s keeps the
           * replay's ~8 min of slack. It also has to come down because the SPRAY IS STILL
           * RUNNING through this step: measured, subcooling margin at Mode 5 is 17.4 degF and
           * decays 0.2 degF/min while the spray is open, so a 2.5-hour hold walks it into the
           * leg's own `subcooling_c < 5` guard 68 min after the plant is already cold — which is
           * the replay sitting on a step the player leaves in seconds, not a plant defect. The
           * step's `note` now tells the player the same thing.
           *
           * 5400 s WAS TOO SHORT AND THE GATE SAID SO (97.87 degC against a 93 degC bound). The
           * replay does not step to 12 %, it RAMPS 7 -> 12 over the whole hold, so its average
           * split is ~9.5 % and the leg runs ~1.7 plant-h where a player who types 12 once takes
           * 1.36. 7200 s carries the ramp with ~17 min of slack, and leaves subcooling margin
           * near 14 degF when the next step shuts the spray. */
          /* RE-PACED 2026-09-25 (OWNER RULINGS, selected "Re-pace to stay under", then "Middle
           * ground"): 12 -> 9 %. The player who types 12 once raised Cooldown Rate High (tile -110
           * degF/hr); at 9 % the tile peaks -83 to -90, Mode 5 in 131-142 plant-min. The replay types 9 once like the
           * player (no 7 -> 8 ramp): a 9600 s ramp overstayed Mode 5 with the spray still open and
           * walked subcooling margin into the leg's own `subcooling_c < 5` guard (measured).
           * RE-PACED 9 -> 8 % 2026-10-02 (#818 package G; the owner's ruled 95 degF/hr margin, not moved).
           * Package D's feedwater isolation on trip + low Tavg leaves the chained cooldown on aux feed
           * with the SG at ~38 % narrow range (0.75 of its mass) instead of ~65 % (1.0): less stored
           * secondary heat for natural circulation to hand back, so step 11 cools faster -- chain tile
           * peak -86.4 -> -95.1 degF/hr, true rate -138 -> -157, seed 42. The standalone leg was already
           * at -93.5 before D. MEASURED at 8 %: tile peak -85.1 (standalone) / -85.7 (chain), Mode 5 in
           * 140 / 147 plant-min, the leg ends at 184 / 278 psia. */
          /* RE-PACED 8 -> 11 % 2026-12-21 (#864): the RHR exchanger was re-sized to its sourced design point
           * (UA 204.08 -> 150.4 kW/K, both trains), so a given split removes 0.737x the heat it did. 8 x 204.08 /
           * 150.4 = 10.9: 11 % is the old 8 %'s duty. The split moved, not the pacing (the owner's 95 degF/hr margin).
           * MEASURED, run_walkthrough_routes --job=pwr_cooldown:typical, seed 42 (12 and 16 % via WR_OVERRIDE):
           *   11 %  tile peak -93.6 degF/hr, true -126.2, worst hour 85.8 degF, step 129.6 plant-min, no alarm
           *   12 %  tile peak -98.9, worst hour 91.1 degF, 118.9 plant-min, Cooldown Rate High raised (314.7 degF)
           *   16 %  tile peak -122.8, worst hour 112.0 degF, 88.8 plant-min, Cooldown Rate High raised
           * The why's 9 / 12 % became 12 / 16 % on the same measurements. */
          cmd: { action: 'set_rhr_hx', pct: 11 }, hold: 9300,
          /* THE SPRAY COMES OFF ON PRESSURE, NOT ON SUBCOOLING MARGIN (#973, 2026-12-23). The 47 °F mark was reachable only because the spray kept
           * full cold-leg flow with the pump stopped. On charging water the plant cools as fast as the pressure falls, so the margin stays near
           * 90 °F for two plant-hours and met 47 °F at Tavg 175 °F, 26 psia; the steam bubble then died in step 14 (PRESSURIZER LEVEL
           * 25 -> 17 %, heaters cut off). MEASURED typical, seed 42. A crew goes by pressure: with a bubble and the pumps stopped, spray from the charging
           * header (WTSM 4.1, ML11223A214), under 450 psig for the RHR piping, and "at least 320 psig" (335 psia) before a coolant pump
           * runs again (WTSM 19, ML11223A342, p. 19-3; "a plant shutdown is accomplished by essentially reversing the steps", 19.5).
           * 330 psi lands there once the vessel's warm metal has pushed back. MEASURED spray-off setting -> pressure at the end of the leg, this leg's own
           * start / after lower power and shutdown: 350 -> 381 / 348, 330 -> 374 / 337, 300 -> 350 / 302, 250 -> 294 / 250, 200 -> 243 psia. */
          replay_then: { when: { p: 'pressure_mpa', op: '<', v: 2.2718 }, cmd: { action: 'set_spray', open: false } },
          /* `< 93` (199.4 °F, printed "199") -> `< 92.5` (198.5 °F, the floor of "198"). */
          /* STEERED BY THE READOUT, NOT A FIXED SPLIT (2026-12-22, chained layman S-1). MEASURED full stack, seed 42: arriving from
           * pwr_shutdown the core still makes 2.9 MW (4.2 plant-h after the trip) and 11 % removes 2.3 MW at 340 degF, so step 11
           * STRANDED (339.9 degF, 528 psia after 466 plant-min); from this leg's own hot_zero_power start decay heat is 0.03 MW and
           * the same 11 % peaks at -94 degF/hr. The exchanger is not short: 150.4 kW/K (both trains, WTSM 5.1 ML11223A219) removes
           * 20.9 MW fully open here, and the source raises the flow as the water cools: "As the reactor coolant temperature
           * decreases, the reactor coolant flow through the RHR heat exchangers is gradually increased". 11d-11g are new: the
           * steering, and one more spell of spray at 300 degF, because the longer, hotter wait lets the pressurizer's metal carry
           * pressure to the cold overpressure relief (415-419 psia, 8 to 15 lifts MEASURED without it). */
          /* LAYMAN PASS 8 (2026-09-26) S-11: `speed_text: true` dropped — 11a and 11b each print their own
           * line, and the step-level one printed "600×." a second time under 11b. */
          wait_speed: 60,
          note: 'COOLDOWN RATE reads negative while the plant cools. If the Cooldown Rate High alarm lights, lower HX SPLIT by 3.',
          /* 11a split (#807 item 2, 2026-09-26): the raise was one clause of the spray substep and had no
           * check-off. Graded at the floor of the box's whole-% render of 8 (0.075); at entry it reads 7 (step 9). */
          accs_ordered: true,   // #807 review item 4: the spray press (11c) is not live before the margin (11b)
          /* #864: 8 -> 11 %, graded at the floor of "11" (0.105). */
          /* an upper limit too (2026-12-24, HX SPLIT 110). MEASURED, mean rate over the first plant-minute here: 11 % 139 °F/hr, 14 % 169, 20 % 230, 30 % 331, 100 % 1033. Later the water is colder and 3 % more at a time is right, hence the wider let-go (50 %; MEASURED, most needed on the way down from full power: over 30 %) */
          accs: [{ p: 'rhr_hx_fraction', op: '~', v: 0.11, tol: 0.005, release_tol: 0.39,
                   hl: ['RHR — HX Split'], hl_watch: ['Residual Heat Removal (RHR)'],
                   tick: 'HX SPLIT 11 %',
                   wait_speed: 1, label: 'HX SPLIT raised to 11 %' },
                 /* THE WATCH AND THE PRESS ARE TWO ROWS, IN ORDER (#807 review item 4): one row graded on the spray alone was met by a press at step
                  * entry, the early press that takes pressure back up. `< 2.2718` is 329.5 psi, the first "329" on the tile.
                  * THE STEERING STARTS HERE, NOT AT 11d (#973). After a run at full power the core makes 2.9 MW and 11 % removes 2.3, so until the split is
                  * raised the rest boils off the steam generator, and STOP was pressed on its feed in step 10. MEASURED (lower power -> shutdown ->
                  * cooldown, seed 42): steering from 11d, first raise at 37 plant-min, SG LEVEL 36 -> 31 % and Steam Generator Level Low; from here,
                  * first raise at 10, no alarm, and the step takes 166 plant-min, not 191 (175 before #973). This leg's own start, seeds 42 / 7 / 1:
                  * 330 psi at 9.5 plant-min, the step 120 / 132 / 120, tile peak -90 / -91 / -90 °F/hr. */
                 { p: 'pressure_mpa', op: '<', v: 2.2718,
                   hl: ['RHR — HX Split'], hl_watch: ['Primary Pressure', 'Pressurizer Spray (PZR)', 'Residual Heat Removal (RHR)'],
                   tick: 'PRIMARY PRESSURE below 330 psi',
                   note: 'A plant that cools slower than −50 °F/hr reads a number nearer to 0, for example −20. At 60×, 10 plant-minutes take 10 seconds. PZR SPRAY can read NO CHARGING for the first few plant-minutes, until PRESSURIZER LEVEL falls to 25 % and the charging pump starts to deliver water.',
                   /* #965 sweep: the spray shut early (step 9) and the line above missed: pressure rides the relief valve while the plant cools. A
                    * notice, not a relief of the row. Never armed on the typical route: 11b ticks while Tavg is far above 199 degF. */
                   strand: { p: 'tavg_c', op: '<', v: 92.5, rewind_to: 9,
                     text: 'AVG COOLANT TEMPERATURE is below 199 °F but PRIMARY PRESSURE has not come down to 330 psi, because the spray was shut early. Type 50 in the box under SPRAY, press Enter, then press MANUAL. Starting over from step 9, with the spray left on until step 11 asks, is slower: {rewind}',
                     industry: 'RCS COLD, PRESSURE ABOVE 330 PSI: PZR spray secured early. Spray at 50 % MANUAL to below 330 psi, then secure spray. Alternative: {rewind}' },
                   wait_speed: 60, label: 'PRIMARY PRESSURE below 330 psi' },
                 /* THE SWITCH, NOT THE FLOW (#973 critic round 1): with the pump stopped and charging at 0 the flow reads 0 at 50 % MANUAL, and this row
                  * ticked with OFF never pressed; the leg then ended at 41 psi. Same for step 12 and for step 6's watch. */
                 { p: 'spray_demand_pct', op: '<', v: 1,
                   hl: ['Pressurizer Spray — Off'], hl_watch: ['Primary Pressure'],
                   tick: 'SPRAY OFF',
                   note: 'PRIMARY PRESSURE then rises to about 380 psi, because the metal of the pressurizer is still hot. That is normal, and it stays under the 440 psi RHR limit.',
                   wait_speed: 10, label: 'OFF lit under SPRAY' },
                 /* ONE RAISE IS 3, and there is ONE spell of spray (2026-12-23; a second one left with the pressurizer's heat loss, #855). */
                 { p: 'tavg_c', op: '<', v: 92.5,
                   hl: ['RHR — HX Split'], hl_watch: ['Residual Heat Removal (RHR)', 'Tavg'],
                   tick: 'AVG COOLANT TEMPERATURE below 199 °F',
                   note: 'The reading takes about 10 plant-minutes to show the effect of a change. SUBCOOLING MARGIN rises back to the top of its scale, 149 °F, as the water cools.',
                   wait_speed: 60, label: 'AVG COOLANT TEMPERATURE below 199 °F' }],
          hl: ['RHR — HX Split', 'Pressurizer Spray — Off'], hl_watch: ['Residual Heat Removal (RHR)', 'Pressurizer Spray (PZR)', 'Primary Pressure', 'Tavg'] },
        /* Step 11 shut the spray at 330 psi (#973); this is the check that it is. */
        { text: 'Check the spray is shut now that the plant is cold.',
          do: [{ t: 'If OFF is not lit under SPRAY, press it.', rows: [0] }],
        why: 'The heaters are off and the spray is shut, so PRIMARY PRESSURE changes slowly, by less than 1 psi a plant-minute.',
          aim: 'The metal of the pressurizer has given up most of its stored heat, so the spray has little left to remove.',
          control: 'Pressurizer Spray (PZR)', target: 'OFF lit under SPRAY',
          cmd: { action: 'set_spray', open: false }, hold: 60,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'spray_demand_pct', op: '<', v: 1,
                   tick: 'SPRAY OFF',
                   label: 'OFF lit under SPRAY' }],
          hl: ['Pressurizer Spray — Off'], hl_watch: ['Pressurizer Spray (PZR)'] },
        /* 13a / 13b SINCE THE 2026-09-25 bring-down: the old single `plant_mode ~ 5` row splits
         * into the two readings the card names. 13a = AVG COOLANT TEMPERATURE at step 11's floor
         * (`< 92.5 °C`, 198.5 °F, under the "199" band). 13b "RCP FLOW reads OFF" is graded on the
         * RCP FLOW tile (`rcs_flow`, the same channel `pwr_startup` 1c grades "RCP FLOW reads ON"
         * on) under 9.5 % — the floor of "10" on a whole-percent tile. The tile prints a NUMBER,
         * never the word OFF: with the pumps secured it settles near 2 % on natural circulation
         * (MEASURED 2.08 % 60 plant-s after `set_rcp off` on `hot_zero_power`) against ~100 %
         * running. The OFF LAMP (the breaker, `instruments.rcp_running`) is not a gradeable param.
         * SUPERSEDED 2026-09-25 (workbench-f): 13b now reads "Check OFF is lit on the RCP FLOW
         * card." and grades that lamp, `rcp_running < 1` through the instructor's STATUS_PARAMS —
         * the wording and grading of `pwr_heatup` 1c, extending *(OWNER RULING, 2026-09-25,
         * selected "Reword")* on that step to this one for consistency (coordinator's call).
         * Both rows are true on arrival — step 10 stopped the pumps and step 11 took the plant
         * under 199 °F — which is what a confirm step is; the route gate treats a step with no
         * operator command as entry-met. */
        /* THE NOTE'S "about 150 psi" (layman pass 2026-09-28 S-6; was "about 250", measured before the
         * 3f559f9d dump ramp): MEASURED run_walkthrough_routes pwr_cooldown typical, seed 42, 154 psia at
         * step 13, 163 at the leg's end, spray off at a 73 psia low; the reviewer read 153 and 162.
         * It follows when 11b's spray comes off — re-measure if that step changes.
         * RE-MEASURED 2026-10-02 (#818 package H, after package G took HX SPLIT 9 -> 8 %): run_walkthrough_routes
         * pwr_cooldown typical, seed 42, 176 psia at step 13; the --all chain 277 psia; the layman read 267
         * (its own HX SPLIT 8 -> 6 deviation aside). "about 150" was under both, so the note gives the span.
         * RE-MEASURED 2026-12-10 (spray off at 45 °F of margin), leg end about 9 plant-min later: typical 328 to 365 psia, a
         * slow reader 297, the chain 370 to 376; seeds 42, 7, 123 and 1. */
        /* ONE CONFIRM STEP, NOT THREE (2026-12-14, inventory row #149, coordinator ruling: "fold, don't delete",
         * the #823 precedent). Steps 13 "Confirm the plant is in Mode 5", 14 "Confirm the accumulators are
         * still full and isolated" and 15 "Confirm RHR is carrying the heat" asked for nothing; their five
         * rows are 13a-13e here, unchanged. The leg is 14 steps from here: the old step 16 is step 14.
         * ACCUMULATORS: the tile the text names, not the valve (owner, 2026-09-09, #684 §C); `>= 99.5` is
         * the floor of "100", MEASURED 100.00 % at this point on both routes. HX SPLIT: "above 0" is the
         * floor of the whole-per-cent box's "1", 0.5 % (fraction 0.005); MEASURED 0.12 on both routes. */
        { text: 'Confirm the plant is in Mode 5, Cold Shutdown.',
          do: [{ t: 'Check AVG COOLANT TEMPERATURE reads below 199 °F.', rows: [0] },
               { t: 'Check OFF is lit beside the reactor coolant pump (above RCP FLOW).', rows: [1] },
               { t: 'Check the ACCUMULATORS tile reads 100 % and ISOLATED.', rows: [2] },
               { t: 'Check ALIGN is lit and HX SPLIT reads above 0 % (RHR card).', rows: [3, 4] }],
        why: 'In Cold Shutdown the water is below 199 °F, the pumps are off, RHR carries the heat, and pressure is low with the spray shut. The accumulators you shut off must still be full for the next heatup. If RHR\'s inlet valve closed, the decay heat would have nowhere to go. The heatup walkthrough warms the plant up again.',
          aim: 'RHR is the only thing removing heat now, and the next heatup needs full accumulators.',
          wait_speed: 1, speed_text: true,
          /* LAYMAN 2026-12-20 S-2: SHUTDOWN ROD POSITION read 627 of 627 at Mode 5 and the reviewer thought a step was missed.
           * Mode 5 is temperature (Ginna TS Bases, ML20339A221 l.14058: "MODE 5 (≤ 200ºF)") with the shutdown margin held by
           * boron; withdrawn shutdown banks are allowed in Modes 3-5 (NUREG-1431 Bases, ML12100A228 l.7378: "only the shutdown
           * banks may be withdrawn in MODE 3, 4, or 5"). Step 14 inserts the bank. */
          /* LAYMAN 2026-12-20 b S-2: the reviewer read 410-413 psi here after a 600x press on finished step 11. RE-MEASURED (routes
           * harness, tile pressure): arriving, typical seeds 42 and 7 352-357 psia, the spray shut at 40 degF (the card's floor) 331,
           * spray_off_at_rhr 369; lingering after step 11 (verifier, typical seed 42): 10 plant-min at 1x 366 (374 max), 78 plant-min
           * 406, 300 plant-min 411.5, peak 414.7 psia near 9 plant-h then falling (366 at 28.8 h); never 440. Off the card, the spray
           * shut at 30 degF (spray_off_late) arrives at 237 and peaks at 312.5 over 10 plant-h. The 440 psi figure is ALIGN's
           * interlock only; the open valve auto-closes at 600 psia, never approached.
           * RE-MEASURED 2026-12-23 (#973, spray off at 330 psi): arriving 376 / 373 / 377 psia on this leg's own start, seeds 42 / 7 / 1, and 352
           * after the shutdown walkthrough, seed 42. The figures above are older. */
          note: 'PRIMARY PRESSURE usually reads 330 to 380 psi, lower if you took your time in step 11. It changes by less than 1 psi a plant-minute. RHR stays on, because the 440 psi limit applies only to pressing ALIGN. SHUTDOWN ROD POSITION reads 0 if you came here from Shutdown Part 2 and 627 if you started from this one. Either is fine, because Mode 5 depends on coolant temperature and boron, not rod position.',
          accs: [{ p: 'tavg_c', op: '<', v: 92.5,
                   tick: 'AVG COOLANT TEMPERATURE below 199 °F',
                   label: 'AVG COOLANT TEMPERATURE below 199 °F' },
                 { p: 'rcp_running', op: '<', v: 1,
                   tick: 'Reactor coolant pump OFF',
                   label: 'OFF lit beside the reactor coolant pump: the pumps are stopped' },
                 { p: 'accumulator_volume_pct', op: '>=', v: 99.5,
                   tick: 'ACCUMULATORS 100 %',
                   label: 'ACCUMULATORS reads 100 %',
                   /* #965 sweep: tanks partly discharged in step 7 (valve shut late). Mode 5 itself is reached; the volume
                    * limit binds only above 1600 psig in Mode 3 (Ginna TS Bases B 3.5.1, ML20339A221, APPLICABILITY: "In MODES
                    * 1 and 2, and in MODE 3 with RCS pressure > 1600 psig"), so on a real plant this is a refill before the next
                    * heatup, not a stop. This board has no fill path, and the heatup's step 9 now holds at the same 99.5 %, so the
                    * only way to hand it full tanks is a Rewind to step 7. A notice, not a relief: a relief would certify the
                    * outcome's "accumulators full" on tanks that are not. */
                   strand: { p: 'accumulator_volume_pct', op: '<', v: 99.5, rewind_to: 7,
                     text: 'ACCUMULATORS reads below 100 %: the valve was still open when PRIMARY PRESSURE fell under 665 psi in step 7, and the tanks emptied part of their water into the plant. The plant is in Mode 5, but the next heatup needs them filled before PRIMARY PRESSURE passes 1615 psi (this sim asks for 100 %), and nothing on this board refills them. {rewind} Then close the accumulator valve while PRIMARY PRESSURE still reads above 665 psi.',
                     industry: 'ACCUMULATOR VOLUME BELOW LIMIT: isolation valves shut after RCS pressure fell below cover gas at step 7. Mode 5 achieved; LCO 3.5.1 requires contained volume within SR limits before RCS pressure exceeds 1600 psig in Mode 3 (simulator floor 99.5 %, no fill path modeled). {rewind} Isolate above cover-gas pressure.' } },
                 { p: 'rhr_valve_open', op: '>', v: 0,
                   tick: 'ALIGN lit on the RHR card',
                   label: 'ALIGN lit on the RHR card' },
                 { p: 'rhr_hx_fraction', op: '>=', v: 0.005,
                   tick: 'HX SPLIT above 0 %',
                   label: 'HX SPLIT above 0 %' }],
          hl: null, hl_watch: ['Tavg', 'Primary Pressure', 'Accumulators', 'Residual Heat Removal (RHR)'] },
        /* STEP 16 (STEP 14 SINCE THE 2026-12-14 FOLD) IS NEW (2026-09-25, AGENT-DRAFTED) — OWNER RULING, 2026-09-25, selected "Both A
         * and B" (option text, not verbatim; relayed by the coordinator). Option B: the cooldown
         * ENDS by inserting the shutdown bank, closing the steam dump and resetting DUMP SETPOINT
         * to 1020 psi, so the round trip hands the heatup a clean Mode 5. The defect, measured by
         * the heatup lane on one continuous plant (seed 42): the cooldown left DUMP SETPOINT near
         * 197 psi (1.36 MPa) with the dump in AUTO, the heatup's step-13 (step 12 since #823) AUTO press opened it 100 %
         * against that setpoint and the reactor tripped on safety injection (low steam pressure)
         * at its step 14. Measurements for each row: the step file's Notes, bring-down record.
         * 16a grades the bank (steps, the unit the tile prints; 0 of 627 exactly, `< 0.5`). 16b
         * grades the SELECTION (`steam_dump_auto`, false in CLOSED — the valve position cannot
         * tell CLOSED from an AUTO dump sitting shut). 16c grades DUMP SETPOINT in the whole-psi
         * render band of "1020", 1019.5-1020.5 psi = 7.0327 ± 0.0034 MPa, `pwr_startup` 3b's band;
         * a `~` row, so a player who retypes it un-ticks it. */
        { text: 'Get the plant ready for the next heatup.',
          do: [{ t: 'If SCRAM reads SCRAMMED / PRESS TO RESET, press it once.', rows: [0] },
               { t: 'If SHUTDOWN ROD POSITION is not 0, press FAST, then INSERT under SHUTDOWN once.', rows: [1], until: { p: 'shutdown_bank_steps', op: '<', v: 626.5 } },
               { t: 'Wait for SHUTDOWN ROD POSITION to read 0 of 627. If it stops early, press INSERT again.', rows: [1] },
               { t: 'Press CLOSE on the STEAM DUMP card.', rows: [2] },
               { t: 'Type 1020 in DUMP SETPOINT and press Enter.', rows: [3], until: { p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034 } }],
        /* LAYMAN 2026-12-20 b S-5: the old why ("would pull SG PRESS below 1020 psi ... needs it held") sat over a board reading
         * SG PRESS 4 psi, DUMP SETPOINT 1020, CLOSED. Read in the code: mode 'off' (CLOSE) gives no demand whatever the setpoint
         * (pwr2_dumpctl.js), and the heatup re-arms the dump only at its step 12, AUTO at Hot Standby (setpoint checked first).
         * MEASURED (measure_stack, hot_zero_power, CLOSE, 120 psi typed, AUTO at 60 s): the working setpoint lands on the header
         * and walks down — Tavg 547.0 -> 509.0 degF in 40 plant-min (57 degF/hr), SG PRESS 1020 -> 735 psi. */
        why: 'With CLOSE lit the dump stays shut whatever DUMP SETPOINT reads, until Startup Part 1 presses AUTO at Hot Standby. If the setpoint were still 120 psi, AUTO would then cool the plant at about 60 °F per hour, just when the heatup needs to keep the heat in. Resetting the scram moves no rods. It gives the rod drive its power back for the heatup.',
          aim: 'If DUMP SETPOINT stays at 120 psi, the dump cools the plant again during the next heatup.',
          control: 'Shutdown Bank', target: 'SHUTDOWN ROD POSITION 0 of 627; STEAM DUMP CLOSE lit; DUMP SETPOINT 1020 psi; SCRAM reset',
          /* The INSERT is the STEP `cmd`, not a row `cmd`: a row carrying a `cmd` is latched met by
           * the press itself (`_accsCmdWatch`), so 16a ticked with the bank at 577 of 627 on the
           * first route run — the wait it asks for was never graded. */
          cmd: { action: 'rod_nudge', group_id: 'shutdown_rods', steps: -627, speed: 'fast' },
          hold: 660, wait_hint: false,
          wait_speed: 60, speed_text: true,
          note: 'One press of INSERT moves the bank all the way in by itself. It takes about 9 plant-minutes.',
          accs: [
                 /* 16a since layman pass 6 (2026-09-26, AGENT-DRAFTED, S-8): the reset comes FIRST, because the
           * INSERT below is refused while the trip is latched (ROD DRIVE BLOCKED, pwr2_engine.js).
           * Was 16d (2026-09-25, AGENT-DRAFTED, layman pass 5 S-1). The round trip stranded at
                  * the NEXT heatup's step 3 (step 2 since #823): the shutdown's scram was still latched, the rod drive
                  * refused WITHDRAW, and only a hover line said so. Graded on `scrammed` (the SCRAM
                  * button's own state) so a standalone cooldown, which starts unscrammed, meets it
                  * on arrival. The `cmd` is what the route gate presses (round_trip_no_reset proves
                  * the seam reddens without it). MEASURED: the reset is accepted on a cold plant
                  * with the pumps OFF (363 psi, rods in; inbox/v6/probe_reset.js) and on this route
                  * at the cooldown's end (run_walkthrough_routes chain, pwr_heatup#2). */
                 { cmd: { action: 'reset_rps' },
                   p: 'scrammed', op: '<', v: 1,
                   hl: ['SCRAM'],
                   tick: 'SCRAM reset',
                   note: 'No rod moves until the scram is reset.',
                   label: 'SCRAM no longer reads SCRAMMED / PRESS TO RESET' },
                 { p: 'shutdown_bank_steps', op: '<', v: 0.5,
                   hl: ['Rod Speed — Fast', 'Shutdown Bank — Insert'], hl_watch: ['Shutdown Rod Position'],
                   tick: 'SHUTDOWN ROD POSITION 0 of 627',
                   label: 'SHUTDOWN ROD POSITION 0 of 627' },
                 /* `steam_dump_off_mode` since 2026-12-09: `steam_dump_auto < 1` is also met on MAN */
                 { cmd: { action: 'set_steam_dump', mode: 'closed' },
                   p: 'steam_dump_off_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Close'], hl_watch: ['Steam Dump Status'],
                   tick: 'STEAM DUMP CLOSE lit',
                   label: 'STEAM DUMP CLOSE lit' },
                 { cmd: { action: 'set_steam_dump_setpoint', mpa: 7.03 },
                   p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034,
                   hl: ['Dump Setpoint'],
                   tick: 'DUMP SETPOINT 1020 psi',
                   label: 'DUMP SETPOINT reads 1020 psi' }],
          hl: ['Rod Speed — Fast', 'Shutdown Bank — Insert', 'Steam Dump — Close', 'Dump Setpoint', 'SCRAM'],
          hl_watch: ['Shutdown Rod Position', 'Steam Dump', 'Steam Dump Status'] },
      ],
      guard: {
        never_melted: true,
        never: [
          { p: 'reactivity_pcm', op: '>', v: 0 },
          { p: 'subcooling_c', op: '<', v: 5 },
          { p: 'accumulator_volume_pct', op: '<', v: 99 },
          /* THE LIMIT STEP 11 PROMISES, ON THE SOURCE'S BASIS (#882, audit #835 F-835-05): Tavg never falls more than
           * 55.6 degC (100 degF) inside any trailing hour. WTSM 19 App. 19-1 (ML11223A342): "Do not exceed a heatup rate
           * of 100°F/hr in the pressurizer or 100°F/hr in the RCS."; NUREG-1431 Rev 4 Bases SR 3.4.3.1 (ML12100A228):
           * "temperature rate of change limits are specified in hourly increments". It replaces `tavg_rate_c_per_hr <
           * -600` (-1080 degF/hr, 10.8x the limit), which was set past the -535 degC/hr one-minute transient of securing
           * the RCPs at the RHR handoff: the hour absorbs that minute, so the instantaneous reading is the wrong basis.
           * MEASURED on this replay and on every route: see run_walkthrough_routes `rate_hour` and TUNING_LOG 2026-12-14. */
          { p: 'tavg_c', fall_in_s: 3600, op: '>', v: 55.6 },
        ],
      },
      outcome: 'The plant is in Mode 5, Cold Shutdown. The water is below 199 °F, RHR carries the heat away, and the reactor coolant pumps are off. The accumulators are full and shut off, boron is at the amount a cold plant needs, both rod banks are in, and the steam dump is closed at 1020 psi. The heatup walkthrough warms the plant up again.',
    },
  ];

  // ---- RBMK (validated on BOTH versions) ----------------------------------
  var RBMK = [
    {
      id: 'rbmk_startup', category: 'startup',
      title: 'Reactor startup — approach to criticality',
      purpose: 'Bring the RBMK up from Hot Standby (subcritical) by withdrawing rods slowly — carefully, because at low power the reactor is touchy and the Operating Reactivity Margin (ORM) must stay healthy.',
      from: 'hot_startup',
      prereq: ['Hot Standby: subcritical, channel flow established.', 'ORM well above the minimum.'],
      cautions: ['Go carefully — the RBMK can accelerate on you at low power (positive void feedback).', 'Keep the Startup Rate (SUR) low and the ORM above the minimum (15 pre-1986 / 43 post-1986) throughout.'],
      steps: [
        obs('Confirm Hot Standby: reactivity below zero, channel flow up, ORM healthy.', { p: 'reactivity_pcm', op: '<', v: 0 }),
        { text: 'Primary view: hold Control Bank → Withdraw in bursts toward criticality (Rod Speed Norm to get moving, Slow near the crossing); watch the Startup Rate (SUR) and the Operating Reactivity Margin (ORM).',
          control: 'Control Bank', target: 'SUR low, ORM above minimum',
          note: 'Norm speed until the SUR stirs, then Slow — creeping the whole way multiplies the climb time several-fold.',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 30, speed: 'slow' }, hold: 340,
          saw: { p: 'startup_rate_dpm', op: '>', v: 0 }, acc: { p: 'power_pct', op: '>', v: 1 } },
        obs('Confirm a steady, controlled climb.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor critical and climbing under control.',
    },
    {
      id: 'rbmk_raise_power', category: 'power',
      title: 'Raise power (reduce coolant flow)',
      purpose: 'In an RBMK, REDUCING coolant flow lets more steam form, which RAISES power — the opposite of a Boiling Water Reactor. Do it gently.',
      from: '50_percent',
      prereq: ['Reactor critical and stable at partial power.'],
      cautions: ['Small changes only — rising void adds reactivity (positive void coefficient); watch for oscillation.'],
      steps: [
        { text: 'Reduce the Main Circulation Pump (MCP) flow setpoint a little. On the Primary view, lower MCP / Channel Flow → Set %. More steam bubbles → more power.', control: 'MCP / Channel Flow',
          target: 'small power rise', cmd: { action: 'set_channel_flow', pct: 60 }, hold: 80, acc: { p: 'power_pct', op: '>', v: 51 } },
      ],
      guard: { never_melted: true },
      outcome: 'Power rises and settles at a new balance.',
    },
    {
      id: 'rbmk_shutdown', category: 'shutdown',
      title: 'Normal shutdown (AZ-5)',
      purpose: 'Shut down with the AZ-5 emergency-protection button. From full power (rods already out of the danger region) this is unconditionally safe.',
      from: 'full_power',
      prereq: ['At-power operation.'],
      cautions: ['A full-power scram is safe; a low-power / low-ORM scram is the Chernobyl trap — see the accident walkthrough.'],
      steps: [
        { text: 'Press AZ-5 (arm within 3 s, then confirm) to insert all rods.', control: 'AZ-5', target: 'power collapsing', cmd: { action: 'manual_scram' }, hold: 40, acc: { p: 'power_pct', op: '<', v: 8 } },
        obs('Confirm power has fallen; decay heat remains — maintain flow.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true },
      outcome: 'Reactor safely shut down.',
    },
    {
      id: 'rbmk_mcp_trip', category: 'emergency',
      title: 'Loss of coolant flow (pump trip)',
      purpose: 'Main Circulation Pumps (MCP) have tripped and flow is coasting down. In an RBMK, less flow means MORE steam and MORE power — shut down promptly.',
      from: 'full_power',
      prereq: ['At-power operation.'],
      cautions: ['Do not wait — rising void raises power (positive coefficient).'],
      steps: [
        { text: 'Pumps trip — channel flow is coasting down and power is rising. (Failures tab → inject MCP Trip.)', control: '(observe flow / power)', target: 'diagnose',
          cmd: { action: 'inject_failure', failure_id: 'mcp_trip' }, hold: 6 },
        { text: 'Initiate AZ-5 promptly to shut the reactor down. (The protection may beat you to it — if the board already shows SCRAMMED, confirm rods in and continue.)', control: 'AZ-5', target: 'power collapsing',
          cmd: { action: 'manual_scram' }, hold: 40, acc: { p: 'power_pct', op: '<', v: 12 } },
        obs('Confirm shutdown and cooling on decay heat.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true },
      outcome: 'Reactor safely shut down after loss of flow.',
    },
    {
      id: 'rbmk_chernobyl', category: 'accident', narrative: true,
      title: 'Chernobyl (1986) — an accident of design',
      purpose: 'Same actions, opposite outcomes: on the pre-1986 design the emergency-shutdown button briefly ADDS reactivity and the reactor destroys itself; on the post-1986 design the same action shuts it down safely.',
      from: 'low_power_xenon',
      steps: [
        obs('SETUP — Engine: RBMK (pre-1986). Initial state: Low Power + Xenon (accident). Primary view → EPS → Bypassed (or Failures tab → EPS Bypass Active). ORM is far below minimum.'),
        obs('With EPS bypassed and rods almost fully withdrawn, press AZ-5 (arm, then confirm). On the PRE-1986 design the graphite tips briefly ADD reactivity (positive scram effect).'),
        obs('That kick, amplified by positive void feedback at low power, drives a power excursion — the core is destroyed (steam explosion in the flagship suite).'),
        obs('COMPARE — switch Engine to RBMK (post-1986), same initial state and EPS bypass, press AZ-5 again: no positive kick; the reactor shuts down safely.'),
        obs('Note: peak magnitude is understated vs history (lumped kinetics); mechanism and divergent outcomes are faithful.'),
      ],
    },
  ];

  // ---- BWR ------------------------------------------------------------------
  var BWR = [
    {
      id: 'bwr_startup', category: 'startup',
      title: 'Reactor startup — approach to criticality',
      purpose: 'Bring the BWR up from Hot Standby (subcritical) by withdrawing rods to criticality; power ascension is then largely a recirculation-flow maneuver.',
      from: 'hot_startup',
      prereq: ['Hot Standby: subcritical, recirculation running.'],
      cautions: ['Watch the Startup Rate (SUR); once critical, use recirc flow to bring power up.'],
      steps: [
        obs('Confirm Hot Standby: reactivity below zero, recirculation established.', { p: 'reactivity_pcm', op: '<', v: 0 }),
        { text: 'Primary view: hold Control Bank → Withdraw to reach criticality and start the climb; the negative void feedback keeps it stable.',
          control: 'Control Bank', target: 'positive SUR, controlled climb',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 34, speed: 'normal' }, hold: 160,
          saw: { p: 'startup_rate_dpm', op: '>', v: 0 }, acc: { p: 'power_pct', op: '>', v: 1 } },
        obs('Confirm a controlled climb; raise recirculation flow to continue toward target power.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor critical and climbing; ready to raise power on recirc flow.',
    },
    {
      id: 'bwr_raise_power', category: 'power',
      title: 'Raise power (increase recirculation flow)',
      purpose: 'The BWR way: MORE recirculation flow sweeps out steam bubbles, which RAISES power — the main power control, stable and self-limiting.',
      from: '50_percent',
      prereq: ['Reactor critical and stable at partial power.'],
      cautions: ['Recirc flow is the primary control; rods are for coarse/shutdown moves.', 'The flow throttle is powerful and this trainer has NO high-flux trip to save you: past ~32 on the dial you are above rated power, sustained. Small steps; let the foam settle between moves.'],
      steps: [
        { text: 'Increase the Recirculation (recirc) drive setpoint a modest step. Primary view → Recirc Drive → Set % — ask 28 (≈ 80% power). Fewer voids → positive reactivity → power rises and self-limits.',
          control: 'Recirc Drive', target: 'power ≈ 80%, below 90%',
          cmd: { action: 'set_recirc_flow', pct: 28 }, hold: 90, acc: { p: 'power_pct', op: '>', v: 55 } },
      ],
      guard: { never_melted: true, never: [{ p: 'power_pct', op: '>=', v: 95 }] },
      outcome: 'Power rises and settles at a higher balance — inside the band the exam will later demand.',
    },
    {
      id: 'bwr_shutdown', category: 'shutdown',
      title: 'Normal shutdown',
      purpose: 'Shut down with a fast rod insertion; decay heat continues and must keep being removed.',
      from: 'full_power',
      prereq: ['At-power operation.'],
      cautions: ['Decay heat persists — maintain core cooling / injection after shutdown.'],
      steps: [
        { text: 'SCRAM to insert all rods (fast hydraulic drive, ~3 s).', control: 'SCRAM', target: 'power collapsing',
          cmd: { action: 'scram' }, hold: 40, acc: { p: 'power_pct', op: '<', v: 5 } },
        obs('Confirm shutdown; keep removing decay heat.', { p: 'decay_heat_pct', op: '>', v: 3 }),
      ],
      guard: { never_melted: true },
      outcome: 'Reactor shut down; decay heat being removed.',
    },
    {
      id: 'bwr_sbo_rcic', category: 'emergency',
      title: 'Station blackout — hold with RCIC',
      purpose: 'All alternating-current (AC) power is lost. The steam-driven Reactor Core Isolation Cooling (RCIC) pump needs no AC — start it to keep the core covered while power is restored.',
      from: 'full_power',
      prereq: ['At-power operation.'],
      cautions: ['RCIC runs on battery control power + reactor steam; it buys hours, not days — plan to depressurize-and-inject before the batteries die.'],
      steps: [
        { text: 'All AC power is lost. (Failures tab → inject Station Blackout, or load initial state Post-Scram Station Blackout.) Recirculation and main feedwater are gone.', control: '(observe)', target: 'diagnose SBO',
          cmd: { action: 'inject_failure', failure_id: 'station_blackout' }, hold: 10 },
        { text: 'Scram the reactor if not already shut down.', control: 'SCRAM', target: 'power collapsing', cmd: { action: 'scram' }, hold: 5 },
        { text: 'Start Reactor Core Isolation Cooling (RCIC) — Secondary view → RCIC → On. It runs on reactor steam and battery power, no AC needed.',
          control: 'RCIC', target: 'vessel level held', cmd: { action: 'set_rcic', active: true }, hold: 300, acc: { p: 'vessel_level_pct', op: '>', v: 40 } },
        obs('Confirm the core stays covered — RCIC provides the grace window until battery depletion.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true },
      outcome: 'Core held covered on steam-driven RCIC through the grace window.',
    },
    {
      id: 'bwr_fukushima', category: 'accident', narrative: true,
      title: 'Fukushima Daiichi (2011) — an accident of sustained support',
      purpose: 'The reactors scrammed safely, but the tsunami knocked out AC power for days. Steam-driven cooling bought hours — then the batteries died. Depressurize-and-inject vs not is the difference between a covered core and a meltdown.',
      from: 'post_scram_sbo',
      steps: [
        obs('SETUP — Initial state: Post-Scram Station Blackout (Fukushima), or inject Station Blackout at power then SCRAM. RCIC auto-starts and holds vessel level.'),
        obs('Fukushima Unit 1 path — Secondary view → Isolation Condenser (IC) → On: passive heat sink with no AC (DC valves). Holds core covered on decay heat until batteries deplete.'),
        obs('RCIC / IC buy hours — use Settings → time speed (e.g. 600×) to advance. When batteries deplete, steam-driven injection stops.'),
        obs('Without further action, decay heat boils the pool away and the core uncovers (flagship hold branch).'),
        obs('INTERVENTION — before uncovery: Secondary view → ADS → Trigger to depressurize, then LPCI → Start and/or Core Spray (LPCS) → Start. Core stays covered (intervention branch).'),
        obs('Note: simulation ends at fuel damage; containment/hydrogen events are described, not modeled.'),
      ],
    },
  ];

  /* pwr2 — the shipped plant's own pool (#526): the Mode 5 → full power → Mode 5 chain,
   * authored against PWR2 and measured on it. */
  RD.MANUAL_PROCEDURES = { pwr2: PWR2, rbmk_pre: RBMK, rbmk_post: RBMK, bwr: BWR };

  /* WHICH CHECKS MUST BE TRUE NOW (2026-12-24, play-test of rc36). A check on something the player sets, or on a level that has to stand, goes off again when it is no longer true, and
   * Continue with it. A check on something that happened stays. Every one-sided reading of the nine walkthroughs is in this table, so that a new one is a decision:
   *   true          what the player sets, or an exact reading: judged as it reads
   *   a number      a gauge with noise: ticked at the row's own number, let go at this one, at least five sigma away
   *   a sentence    it stays, and why
   * Key: step, then the reading, with the sign of the comparison where a step has two. Bands ("~") hold by themselves; `moves` and presses without a reading stay. */
  var START = 'a start condition; the step itself changes it', PEAK = 'the step goes on to undo it', EVENT = 'it happened; the later checks hold what matters';
  RD.CKL_NOW = {
    pwr_heatup: { 1: { tavg_c: START, pressure_mpa: START, rcp_running: START, control_bank_steps: START, shutdown_bank_steps: START, pump_flow_pct: 85 }, 2: { 'shutdown_bank_steps>': EVENT, 'shutdown_bank_steps>=': true },
      3: { turbine_tripped: true, mwe_output: 1 }, 4: { afw_pump_running: true }, 5: { steam_dump_off_mode: true, steam_dump_valve_pct: 2 }, 6: { letdown_open_lit: true }, 7: { spray_auto: true },
      8: { rhr_hx_fraction: true, heater_off_lit: PEAK, tavg_c: EVENT, heater_auto: true, pressure_mpa: 4.516, subcooling_c: 10 }, 9: { accumulator_valve_open: true, accumulator_volume_pct: true }, 10: { tavg_c: 281.6 },
      11: { rhr_active: true, letdown_flow_actual: true }, 12: { steam_dump_auto: true }, 13: { eccs_auto_on: true, heater_auto: true, pressure_mpa: 15.1 }, 14: { adv_valve_pct: 2, power_pct: 2, accumulator_valve_open: true, accumulator_volume_pct: true } },
    pwr_startup: { 1: { pump_flow_pct: 85, shutdown_bank_steps: true, eccs_auto_on: true }, 3: { afw_auto_on: true, steam_dump_auto: true }, 5: { sr_counts_cps: EVENT }, 6: { sr_counts_cps: EVENT }, 7: { sr_counts_cps: EVENT }, 8: { sr_counts_cps: EVENT },
      9: { ir_amps: EVENT, sr_high_blocked: true }, 11: { ir_amps: PEAK }, 12: { 'startup_rate_dpm>=': PEAK, power_pct: 0.5, 'power_pct<': 5.5, 'startup_rate_dpm<': EVENT }, 13: { sg_level_pct: EVENT, feed_coupled: true, afw_pump_running: PEAK, afw_auto_on: true },
      14: { power_pct: 4 }, 15: { steam_dump_tavg_mode: true }, 16: { power_pct: EVENT, ir_high_blocked: true, pr_low_setpoint_blocked: true }, 17: { power_pct: 8 } },
    pwr_raise_power: { 1: { feed_coupled: true, ir_high_blocked: true, pr_low_setpoint_blocked: true }, 2: { turbine_tripped: true, mwe_output: 6.5 }, 4: { load_rate_mwe_min: true, mwe_output: 13.5 }, 5: { load_target_mwe: true, mwe_output: 28.5, power_pct: 26 },
      6: { mwe_output: 48.5, power_pct: 45 }, 7: { boron_ppm: EVENT, mwe_output: 73.5, power_pct: 68 }, 8: { mwe_output: 88.5 }, 9: { boron_ppm: EVENT, tavg_tref_dev_c: EVENT, 'mwe_output>=': 'the load goes on to 100 MW, whose own check holds', load_target_mwe: true, control_bank_steps: true }, 10: { power_pct: 94 } },
    pwr_hold_power: { 1: { power_pct: 95, mwe_output: 98.5, boron_target_ppm: true }, 2: { boron_status_hold: true, tavg_c: 310.1 }, 3: { control_bank_steps: true, tavg_c: 305.7 }, 4: { boron_target_ppm: true, boron_status_hold: true, control_bank_steps: true, tavg_c: 305.7 },
      5: { boron_target_ppm: true, boron_status_hold: true, control_bank_steps: true, mwe_output: 98.5, power_pct: 95 } },
    pwr_lower_power: { 1: { boron_target_descent_err_ppm: true }, 2: { tavg_c: 303.4, power_pct: 82, load_rate_mwe_min: true }, 3: { tavg_c: 299, power_pct: 72 }, 4: { tavg_c: 295.1, power_pct: 47, load_rate_mwe_min: true }, 5: { tavg_c: 292.3, steam_dump_c7: true, load_rate_mwe_min: true } },
    pwr_shutdown: { 1: { scrammed: true, control_bank_steps: true, shutdown_bank_steps: true, power_pct: 6, mwe_output: 5.5 }, 2: { load_target_mwe: true }, 3: { steam_dump_press_mode: true, power_pct: 2, steam_dump_valve_pct: 'the valve moves by itself; the pressure check holds' } },
    pwr_cooldown: { 1: { boron_ppm: 877.5 }, 2: { pressure_mpa: 13.64 }, 3: { lo_press_blocked: true, si_trip_blocked: true, eccs_auto_off: true }, 4: { steam_dump_press_mode: true, tavg_c: 175.8 }, 5: { pressure_mpa: 12.25 }, 6: { heater_auto: true, pressure_mpa: 11.18 },
      7: { accumulator_valve_open: true }, 8: { pressure_mpa: 2.88 }, 9: { rhr_valve_open: true }, 10: { pump_flow_pct: 60, afw_auto_off: true }, 11: { pressure_mpa: 'the spray has done its work; the pressure may rise a little when it goes off', spray_demand_pct: true, tavg_c: 93.6 },
      12: { spray_demand_pct: true }, 13: { tavg_c: 93.6, rcp_running: true, accumulator_volume_pct: true, rhr_valve_open: true, rhr_hx_fraction: true }, 14: { scrammed: true, shutdown_bank_steps: true, steam_dump_off_mode: true } },
    pwr_pressure_control: { 1: { heater_off_lit: true, spray_auto: true }, 2: { 'spray_flow_pct>': PEAK, pressure_mpa: PEAK, 'spray_flow_pct<': true, subcooling_c: EVENT }, 3: { heater_off_lit: true, pressure_mpa: EVENT, subcooling_c: EVENT }, 4: { heater_auto: true, spray_auto: true }, 5: { pressure_mpa: EVENT }, 6: { pressure_mpa: EVENT } },
    pwr_sg_level: { 1: { feed_coupled: true }, 2: { fw_flow_normalized: 0.48, sg_level_pct: EVENT }, 3: { 'fw_flow_normalized>': PEAK, sg_level_pct: EVENT }, 4: { mwe_output: 57.5, sg_level_pct: EVENT }, 5: { feed_coupled: true, sg_level_pct: EVENT } },
  };
  /* the row's own word: its entry, or undefined when it needs none */
  RD.CKL_NOW.of = function (id, i, e) { var t = (RD.CKL_NOW[id] || {})[i + 1] || {}, p = e.drop ? e.drop.p : e.p; if (!p || !(e.drop || /^[<>]=?$/.test(e.op))) return null; return t[p + e.op] !== undefined ? t[p + e.op] : t[p]; };
  PWR2.forEach(function (p) { if (RD.CKL_NOW[p.id]) p.steps.forEach(function (s, i) { (s.accs || []).forEach(function (e) { var w = RD.CKL_NOW.of(p.id, i, e); if (w === true || typeof w === 'number') { e.now = true; if (w !== true) e.release = w; } }); }); });

  /* THE SHORT FORM OF A STEP (OWNER, 2026-12-24). A step is short when it carries `do`:
   *   text         the goal, one line
   *   do           [{ t, rows }] the numbered actions, one each; `rows`: the check-off rows it is for (rows may share actions, an action is
   *                live while the first unmet row is one of its own, so two can be live at once)
   *                `until` { p, op, v }: the board already shows it done. Display only, it grades nothing
   *                `fix: true` (with `until`): drawn only while the board does not show it done and Continue is dark, so it is not in the word count
   *                `when` { p, op, v } or a list of them, all true: A RULE, not a thing to do in order. It is drawn apart from the numbers under the words of `rules`,
   *                lit while the readings the player sees say so (steadied, so a noisy gauge does not make it flicker: `when_on`, layers/instructor_layer.js)
   *                `line`: a rule on the closed phone line, where it stands alone: the reading, the press, how many, how long to wait
   *                `after_s`: a rule says nothing before that many plant-seconds of the step; `rules` must say so
   *                `still_s`: ...nor before the rods have been still that long
   *                `until.latch: true`: once reached while the action's own row is open, done for the rest of the step (STARTUP RATE falls back when the rods stop)
   *                `pace: true`: one line under the rules, for all of them (how many taps, how long to wait), lit with them; a rule with `pace: false` has its own
   *                `wait_s`: the plant-seconds to wait after a set. It is on the pace, or on the action itself; while they run, its words are the count (`do_wait`, layers/instructor_layer.js) and no order is lit
   *                `n` or `deg`: how much one set of this order is, so that the wait can tell when it is in: `n` taps (− for INSERT), or one tap for each degree ΔREF is from `deg`, at most 8. `hx`: `n` is HX SPLIT, not rods
   *                `t_num` with `num` { p, from, plus, else }: said instead of `t` once the layer has the number: the reading when the step opened plus `plus`, or `else` while it is below `from`
   *                `when` on a `fix`: drawn only while those readings are true
   *                `t_1m`: said instead of `t` while the 1/M plot shows a prediction for one of the action's rows ({pred}; {stop} is `reach_1m` short of it)
   *   accs[].wait_speed / .speed_text, `wait_speed` / `speed_text`: the "Suggested time warp:" words beside "Checks", for the row the player is on (its own first, then the step's)
   *                `turn: true`: a rule on ΔREF that says nothing while ΔREF still falls (the layer's `_turned`); `until: { turn: true, latch: true }`: done when it has turned
   *   accs[].drop  { p, by }: the row is met when p stands `by` below what it read when the step opened; the press alone is not enough
   *   rules        the words over the rules ("While the power rises"); 'While you wait' when it is left out
   *   alarm        optional: the alarms that are normal in this step
   *   accs[].keep  a limit that is true from the start and only has to stay true: its tick shows only while the board does not meet it
   *   accs[].tick  the check-off row in a few words (a reading, never an action). A short step's rows carry no `ask`.
   *   more_if      [{ p, op, v, say }] a line by the More button once the board has read that, to the end of the step (so write it as "If ..."); not drawn while the Instructor's rules are on
   * Behind More: `aim`, the rows' `note`s, `note` and `why`. An action, a number or a limit the player must keep to
   * is never only there (test/run_ckl_short.js). Everything here is pure: the card (ui/app.js), the phone view and the tests call the same code. */
  function esc(x) { return String(x == null ? '' : x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  var S = RD.CklShort = {
    is: function (st) { return !!(st && st.do && st.do.length); },
    /* the first row not met yet, -1 when all are */
    nextRow: function (st, avs) {
      for (var i = 0; i < (st.accs || []).length; i++) if (!((avs && avs[i]) || {}).met) return i;
      return -1;
    },
    /* the numbers (from 0) of the actions the player is on for a row */
    /* a number the marked row still waits for: not typed yet, or typed wrong. The automatic time warp waits for it (cklActionPending, ui/app.js) */
    typing: function (st, ck) { var r = S.is(st) && ck ? S.nextRow(st, ck.accs) : -1;
      return r >= 0 && st.do.some(function (d, i) { return d.rows.indexOf(r) >= 0 && /\btype (\d|BORON|\{)/i.test(d.t) && (d.when ? !!(d.fix && ck.when_on && ck.when_on[i] && !(d.until && ck.do_met && ck.do_met[i])) : !!(d.until && ck.do_met && !ck.do_met[i])); }); },
    live: function (st, row) { return st.do.map(function (d, i) { return d.rows.indexOf(row) >= 0 ? i : -1; }).filter(function (i) { return i >= 0; }); },
    isRule: function (d) { return !!((d.when && !d.fix) || d.pace); },
    /* ...less the ones already done (`do_met`, the layer's reading of each action's `until`): what the card marks and the one line names. A rule whose readings
     * are true (`when_on`) comes before the numbered actions, with the pace that goes with it; a rule that does not apply now is never named. */
    /* `wait` (the layer's `do_wait`): the player has done what the order asked, so nothing is ordered until the count is over; the entry that counts is the one marked, after a needed `fix`. */
    now: function (st, row, doMet, on, wait) {
      if (S.waits(st, row, wait)) { var f = S.live(st, row).filter(function (i) { return i !== wait.i && st.do[i].fix && S.off(st, i, doMet, on); }); return [f.length ? f[0] : wait.k]; }
      var l = S.live(st, row), num = l.filter(function (i) { return !S.isRule(st.do[i]); }), left = num.filter(function (i) { return st.do[i].fix ? S.off(st, i, doMet, on) : !(doMet && doMet[i]); }), first = left.filter(function (i) { return st.do[i].until || st.do[i].fix; });
      /* ...nor a rule before a once-only action of the row is done (startup 11: the rate dips while the rods go in, and "tap INSERT once" would end the insertion early) */
      var r = first.length && (st.do[first[0]].fix || first.some(function (i) { return (st.do[i].until || {}).latch; })) ? [] : l.filter(function (i) { return st.do[i].when && !st.do[i].fix && on && on[i]; }).slice(0, 1);
      if (r.length) return st.do[r[0]].pace === false ? r : r.concat(l.filter(function (i) { return st.do[i].pace; }));
      return first.length ? [first[0]] : left.length ? left : S.ruleHead(st) ? [] : num.filter(function (i) { return !st.do[i].fix; });   // an entry the board can show done comes before what is repeated after it
    },
    waits: function (st, row, w) { return !!(w && row >= 0 && st.do[w.k] && st.do[w.k].rows.indexOf(row) >= 0); },
    waitText: function (need, el) { return 'Wait ' + (need === 60 ? 'a plant-minute' : need / 60 + ' plant-minutes') + ': ' + el + ' of ' + need + ' plant-seconds.'; },
    /* the set of taps the player is on (`tap`, the layer's `do_tap`), '' when the order lit now has none, or gives its reason first and no tap has come yet */
    tapNow: function (st, now, tap) { return tap && now.indexOf(tap.i) >= 0 && (st.do[tap.i].deg != null || tap.done > 0) ? S.tapText(tap) : ''; },
    tapText: function (tap) { var b = 'Tap ' + (tap.dir > 0 ? 'WITHDRAW' : 'INSERT'); return tap.n === 1 ? b + ' once.' : b + ' ' + tap.n + ' times: ' + tap.done + ' of ' + tap.n + '.'; },
    /* is a `fix` action needed right now: its `until` is not reached, and its `when` is true */
    off: function (st, i, doMet, on) { var d = st.do[i]; return !!(d.fix && (!d.until || (doMet && !doMet[i])) && (!d.when || (on && on[i]))); },
    /* the words of action i now: `t_1m` while a row of its own has a 1/M prediction (`pred_1m`, the layer's), else `t` */
    say: function (st, i, avs, num) {
      var d = st.do[i]; if (d.t_num && num && typeof num[i] === 'number') return d.t_num.split('{num}').join(String(num[i]));   // the sum is the card's to do (`num`, the layer's `do_num`)
      var k = !d.t_1m ? [] : d.rows.filter(function (r) { var e = st.accs[r] || {}; return (e.reach_1m != null || e.show_1m) && avs && avs[r] && typeof avs[r].pred_1m === 'number'; });
      if (!k.length) return d.t;
      var pr = avs[k[0]].pred_1m, m = st.accs[k[0]].reach_1m;
      return d.t_1m.split('{pred}').join(String(pr)).split('{stop}').join(String(pr - Math.floor(m || 0)));
    },
    /* what the player reads to do for a row: the live actions, in order; a `fix` only for the kept limit it is there for */
    ask: function (st, row) { return S.live(st, row).filter(function (i) { return !st.do[i].fix || st.do[i].when || st.accs[row].keep; }).map(function (i) { return st.do[i].t; }).join(' '); },
    /* the words over the rules, '' when the step has none */
    ruleHead: function (st) { return st.do.some(S.isRule) ? st.rules || 'While you wait' : ''; },
    /* the words counted against the limit: goal, actions, rules, alarm line; `all`: the `fix` actions and the rules' phone lines too */
    face: function (st, all) { return [st.text, S.ruleHead(st)].concat(st.do.filter(function (d) { return all || !d.fix; }).map(function (d) { return d.t; }), st.alarm || [], S.warps(st).sort(function (a, b) { return S.words(b) - S.words(a); })[0] || [], all ? st.do.map(function (d) { return d.line || ''; }) : []).filter(Boolean).join(' '); },
    /* THE SUGGESTED TIME WARP for a row: what the row's own speed line says, else its speed, else the step's. '' at 1×: the card then says it only while
     * the clock runs faster (cklShortHead, ui/app.js). A `cont` row has its first row's speed, as the clock does. */
    ONE: 'Suggested time warp: 1×.',
    warp: function (st, row) {
      var A = st.accs || [], sp = function (x) { return typeof x.speed_text === 'string' ? x.speed_text : +x.wait_speed > 0 ? x.wait_speed + '×.' : ''; }, t;
      if (!(row >= 0)) row = 0;
      while (row > 0 && A[row] && A[row].cont) row--;
      t = (A[row] && sp(A[row])) || sp(st);
      return t && !/^1×\.?$/.test(t) ? 'Suggested time warp: ' + t : '';
    },
    warps: function (st) { var o = []; (st.accs || []).forEach(function (e, i) { var w = S.warp(st, i); if (w && o.indexOf(w) < 0) o.push(w); }); return o; },
    /* drawn text only: a number stays on the line of its unit ("60 %", "577 °F", "3 times"), and "plant-minute" and "1.0e-8" do not part at the hyphen */
    nb: function (t) { return String(t == null ? '' : t).replace(/\bplant-(?=(?:minute|second|hour)s?\b)/g, 'plant\u2011').replace(/(\de)-(?=\d)/g, '$1\u2011').replace(/(\d) (?=(?:°F|°C|%|MWe|MWt|MW|psi|psia|psig|MPa|ppm|gpm|DPM|A|steps?|times|points?|plant[-\u2011](?:minute|second|hour)s?|seconds?|minutes?|hours?)(?![A-Za-z]))/g, '$1\u00a0'); },
    words: function (t) { return t.split(/\s+/).filter(function (w) { return /[A-Za-z0-9]/.test(w); }).length; },
    /* THE TICKS TO DRAW, at most four: [{ row, met, wait }]. What is left comes first, then the latest rows met. A `keep` row is drawn only while
     * the board (`now`, the layer's reading of every row) does not meet it. The row that holds Continue back is always among them. */
    ticks: function (st, avs, now, max) {
      var a = st.accs, by = {}, out = [], next = S.nextRow(st, avs), met = function (i) { return !!((avs && avs[i]) || {}).met; };
      a.forEach(function (e, i) {
        if (e.hidden) return;
        var t = e.tick || e.label, wait = !!st.accs_ordered && next >= 0 && i > next && !met(i), g = by[t];
        if (e.keep && (met(i) || (i !== next && ((now && now[i]) || a.some(function (o, j) { return j < i && !o.keep && o.p === e.p && !met(j); }))))) return;   // ...or while an open row above already asks for that reading
        if (!g) out.push(by[t] = { row: i, met: met(i), wait: wait, holds: i === next });
        else if (!met(i) && !wait) { g.row = i; g.met = g.wait = false; g.holds = g.holds || i === next; }   // two rows that read the same are one line
      });
      var rank = function (x) { return x.holds ? 0 : !x.met && a[x.row].keep ? 1 : !x.met ? 2 : 3; };
      return out.map(function (x, k) { return { x: x, k: k }; }).sort(function (p, q) { return rank(p.x) - rank(q.x) || (p.x.met ? q.k - p.k : p.k - q.k); })
        .slice(0, max || 4).sort(function (p, q) { return p.k - q.k; }).map(function (o) { return o.x; });
    },
    /* ONE LINE FOR A SMALL SCREEN, any step, short or not: "Step 2 of 5" and under it the action to do now, two lines at most. `ck` the snapshot's
     * instructor.checklist; `open`: the full step is showing. When only a kept limit holds Continue, the line says that limit. A button: its press opens the
     * full step (put the class `ckl-phone` on the element round #cklRun). An action must fit the two lines at 360 px: run_ckl_short reckons it,
     * verify_ckl_short_ui measures it. The words in brackets, which say where a control is, are left to the open step. */
    lineText: function (t) { return t.replace(/ \([^)]*\)/g, ''); },
    lineAct: function (st, row, ck) {
      /* a limit the board keeps, before its check has ticked (the first seconds of a step), is nothing to ask for: the line goes on to the next row */
      if (row >= 0 && st.accs[row].keep && ck.row_now && ck.row_now[row]) for (var j = row + 1; j < st.accs.length; j++) if (!((ck.accs && ck.accs[j]) || {}).met && !st.accs[j].keep) { row = j; break; }
      var i = S.now(st, row, ck.do_met, ck.when_on, ck.do_wait)[0], keep = row >= 0 && st.accs[row].keep;
      if (S.waits(st, row, ck.do_wait) && i === ck.do_wait.k) return S.waitText(ck.do_wait.need, ck.do_wait.el);
      var tp = S.tapNow(st, S.now(st, row, ck.do_met, ck.when_on, ck.do_wait), ck.do_tap); if (tp) return tp;
      if (i >= 0 && st.do[i].line && !(keep && !st.do[i].fix && !S.isRule(st.do[i]))) return st.do[i].line;
      if (!(i >= 0) && row >= 0 && !keep) return 'Wait for this check: ' + st.accs[row].tick + '.';   // only rules are left for this row, and none applies now
      if (keep && !(i >= 0 && S.off(st, i, ck.do_met, ck.when_on))) return 'Still needed: ' + st.accs[row].tick + '.';   // no action of its own to put the limit right
      return (i >= 0 && S.say(st, i, ck.accs, ck.do_num)) || st.text;
    },
    line: function (pr, ck, open) {
      var n = ck.step_index, st = pr.steps[n]; if (!st) return '';
      var row = S.nextRow(st, ck.accs), done = !!ck.awaiting_ack, t;
      if (done) t = 'Step done. Press Continue.';
      else if (ck.trip_notice) t = 'The reactor has tripped. Open this step to see the way back.';
      else if (S.is(st)) t = S.lineAct(st, row, ck);
      else t = (row >= 0 && st.accs[row] && st.accs[row].ask) || st.text;
      return '<button type="button" class="ckl-line' + (done ? ' ckl-line-done' : '') + '" data-ckl-line="1" aria-expanded="' + (open ? 'true' : 'false') + '"><b>Step ' + (n + 1) + ' of ' + pr.steps.length + '</b><span class="ckl-line-act">' + esc(S.lineText(t)) + '</span><span class="ckl-line-goal">' + esc(st.text) + '</span><i aria-hidden="true"></i></button>';
    }
  };

})(globalThis.RD || (globalThis.RD = {}));
