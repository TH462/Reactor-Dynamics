/*
 * ui/manual_procedures.js — authored operator procedures (→ RD.MANUAL_PROCEDURES),
 * keyed by profile (pwr / rbmk_pre / rbmk_post / bwr). SINGLE INTEGRATED VOICE.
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
 *   trend   OPTIONAL [series ids] — presets the strip chart from this step on (latest step at or before wins).
 *   window  OPTIONAL seconds — pins the strip-chart window from this step on (same carry-forward as `trend`).
 *   Procedure-level `story_year` (e.g. 1979) labels each step's `story.clock` so it does not read as the sim's.
 *   accs[].overtaken  OPTIONAL {p, op, v, label} on a predicate row — the plant condition (armed after
 *           ACC_STABLE_N gradings while the row is blocked) under which the row latches as stood down; the card draws
 *           ↳ and `label`. Distinct from the step-level `overtaken` above. `arises: true`: only a condition that
 *           TURNS true while the step is up counts; one already true when the card opened relieves nothing.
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
 *           the alarm panel keeps its colour and gets a small "predicted by step N" tag
 *           (ui/app.js `cklPredictedAlarms`); nothing about warp, grading or acknowledgement
 *           reads it. Deliberately NOT `expect_alarms`, which disables a fast-forward drop and
 *           so must be measured as caused: this field must instead be WRITTEN in the step's
 *           text (`note`, an `accs[].note`, or `why`) — list an alarm here only when the card
 *           names it as expected. Exact ids only.
 *   past    OPTIONAL {p,op,v} or an array (OR) — "has the plant already done this", used only
 *           by catch-up on checklist load (#607): a player who already performed an early
 *           action is walked past a step whose prose no longer applies, rather than trapped
 *           on it. Read once, at load; the ACTIVE step still grades off `acc`/`saw`/`cmd`.
 *   story   OPTIONAL {clock, saw, knew, did} — the narrative walkthrough's per-step voice
 *           (#670): a story beat rather than an instruction. Published on the checklist
 *           snapshot's `story` block, ACTIVE STEP ONLY, so a gate or headless probe can see
 *           what the card is showing without re-resolving this artifact. `line` (OPTIONAL) is
 *           the ONE short narration line the board CALLOUT shows for the event; saw/knew/did
 *           are the long form, read in the callout's History.
 *   callout PROCEDURE-level, OPTIONAL boolean (2026-10-10, OWNER: "We should build TMI with the
 *           concise callouts like the starting instruction.") — draw the active step as an
 *           anchored card on the board (ui/app.js `cklCalloutOn`); the right column keeps a
 *           step-progress list. `text` is then ONE action line, `why` one short line.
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
 *           ONE DECLARED EXCEPTION to "never on the real acceptance": `pwr_tmi2_incident` step 9, an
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
 *           action"); this opts a step out, for one whose wait comes before its press (`pwr_tmi2_incident` 9)
 *           or whose action is a tap that is one step at any rung on a steady plant (`pwr_startup` 12, #825).
 *   moving_speed OPTIONAL number, `pwr_startup` 8 ONLY — THE RUNG WHILE THE CONTROL BANK IS MOVING
 *           *(OWNER RULING, 2026-09-28, option D: "In step 8 5x while the rods move.")*. Auto plays
 *           this rung while the control rod group reports `moving` NOW, and the step's own rung
 *           (`wait_speed`) the moment it stops — not merely once the rods have moved, which is what
 *           `cmd_seen` already tells auto. Step 8's stop is 205, the last point before criticality;
 *           MED is 0.8 steps a plant-second, so a hold let go half a wall-second late lands 4 steps
 *           past it at 10× and 2 at 5×. Steps 5-7 stay at 10× (his 2026-09-25 ruling). Scoped to
 *           one step on purpose: not a general rule.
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
 *   accs[].still_s OPTIONAL seconds (`pwr_startup` 9b, develop-k) — the row ALSO needs the
 *           control bank unmoved that long (`InstructorLayer.applyStill`). Use it instead of a
 *           hidden ordered `stopped` row in front: that row locks (mutes) the drawn row behind it
 *           and every tap re-locks it; `still_s` delays only the tick.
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
  var SR_OVERTAKEN = {
    p: 'sr_energized', op: '<', v: 1,
    /* 2026-09-27-develop-a: the channel no longer secures itself (OWNER RULING 2026-09-26 "B", the manual
     * P-6 block); it goes off only when the player blocks SR HIGH FLUX, which step 9 asks for after the last
     * point. Reached here only by a block taken early (P-6 is met near control rod 198, during step 8). */
    label: 'too late to plot: SOURCE RANGE is off, its trip was blocked',
    text: 'This point is overtaken: SOURCE RANGE is switched off because SR HIGH FLUX was blocked, so no more 1/M points can be taken. Stop withdrawing and go on.',
    industry: 'SOURCE RANGE DE-ENERGIZED (SR HIGH FLUX BLOCKED) — 1/M APPROACH OVERTAKEN. Remaining plot steps skipped. Hold rods.',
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

  // ---- PWR -----------------------------------------------------------------
  var PWR = [
    // PWR-N01 — commercial pump-heat heatup. Measured full-stack (cold_shutdown
    // IC, default lineup): settles 567.0 °F (297.2 °C) at ~12.3 plant-h (#419 real rates), ρ ≈ −2828
    // pcm, zero rod motion. The old nuclear-from-cold heatup path was removed —
    // not a commercial NOP (heatup is subcritical; approach is hot, N03).
    {
      id: 'pwr_heatup', category: 'startup', manual_ref: 'PWR-N01',
      title: 'Mode 5, Cold Shutdown → Mode 3, Hot Standby — plant heatup (pump heat)',
      purpose: 'Take the plant from Mode 5, Cold Shutdown to Mode 3, Hot Standby on reactor-coolant-pump heat alone: start the RCPs, pressurize to NOP, bottle the steam generator, re-align the SI accumulators, and ride temperature up with the reactor never critical. This is the commercial heatup and what mission "The Big Warm-Up" drives.',
      // #524 (2026-08-31): cold_shutdown is REAL again — the water-property floor moved
      // 0.002 MPa and PWR2 carries a Mode 5 IC (122 degF / 363 psia / 938 ppm; 938.2 MEASURED 2026-11-18, measure_stack --ic=cold_shutdown, was 918). The #532
      // hot_shutdown fence this line wore for a day is retired with the wall that forced it.
      from: 'cold_shutdown',
      prereq: ['Plant in Mode 5, Cold Shutdown: cold (~122 °F / 50 °C), depressurized (~363 psi / 2.5 MPa), subcritical, RHR in service.', 'RCPs available to start (heat source).'],
      // #395 — machine-checkable entry conditions, MEASURED on the cold_shutdown
      // IC (tavg 50.0 °C, 2.50 MPa, power 0): every row reads MET on its own IC.
      precond: [
        { p: 'tavg_c', op: '<', v: 95, text: 'Plant cold — Mode 5 (Tavg ≈ 122 °F / 50 °C)' },
        { p: 'pressure_mpa', op: '<', v: 5, text: 'Depressurized (≈ 363 psi / 2.5 MPa)' },
        { p: 'power_pct', op: '<', v: 1, text: 'Reactor shut down' },
      ],
      cautions: [
        'This heatup runs on REAL rates (#419 wave 1 — the training compression is retired; time acceleration carries the pacing). Measured on THIS engine (2026-08-31, engine-direct): the pumps alone warm the Mode 5 plant at 94.9 °F/hr (52.7 °C/hr) over the first half hour, and at the rated rotor the pump-heat class runs up to 113.7 °F/hr (63.2 °C/hr) — ABOVE the 100 °F/hr administrative limit, so rate compliance is yours: trim the RHR heat exchanger to bleed the excess (the same lever the cooldown throttles). The Pressure SP walks at the sourced 0.23 psi/s heater class.',
        'The heat source is the reactor coolant pumps (pump_heat_frac 0.55 % of rated core heat at full flow) plus the pressurizer heaters. Do NOT pull the CONTROL bank or dilute — Hot Standby means hot AND subcritical, and the control bank stays at its cold-shutdown position the whole way. The SHUTDOWN bank is the exception and has its own step: Mode 5 ships with both banks inserted (measured on this engine: ρ = −5807 pcm on 938 ppm; the bank alone is worth 3676 pcm), and withdrawing the shutdown bank is a prerequisite for the approach to criticality, not part of it.',
        'The steam dump is a COARSE lever at these powers: measured, a 5 % manual dump demand is roughly ten times pump-heat generation and reverses the heatup at −263 °F/hr (−146 °C/hr) anywhere above about 302 °F (150 °C); below ~219.2 °F (104 °C) the same demand only ARRESTS the climb. To slow or hold a heatup, secure the RCP — measured, that takes the rate to 0.004 °F/hr.',
        'Keep the turbine OFF LINE and the dumps SHUT so the SG bottles: heat crossing the tubes then has nowhere to go but into secondary pressure, which rides up with Tavg. A turbine left in FOLLOW opens its governor and takes the whole heat source (~6 % open is enough on pump heat alone). The cold_shutdown IC spawns already off line (#251); the Disconnect Grid step confirms rather than changes.',
        'Step 7 (re-align the SI accumulators) is YOURS, nothing does it for you, and it belongs INSIDE step 6 rather than after it — on the real pressurization clock the compliant 600-to-1000 psi window is ~14 plant-minutes wide (measured: opens ~+9 min, shuts ~+23 min) and closes about an hour and a half before the full pressurization completes. The cold lineup ships them isolated — correct below their 600 psi (4.14 MPa) cover gas — and re-alignment is deliberately procedural *(OWNER RULING, 2026-07-30: "lets leave opening of the accumulators to the procedure instead of auto opening them.")*. Skip it and you reach Mode 1 with no passive injection; the SI ACCUM ALIGNED annunciator (PWR-A32) is silent on this case because shut tanks are what it clears on.',
        'Engage Feed AUTO at the start (step 4) while level is still at its cold 65 %. A standing manual feed demand fills a generator that is not yet boiling. On pump heat the SG barely boils, so AUTO simply holds the captured setpoint — measured, level stays ~65 % across the whole 12 plant-hour ride.'
      ],
      auto_channels: ['feed_sg'],
      steps: [
        obs('Confirm Mode 5, Cold Shutdown: Tavg ≈ 122 °F (50 °C), pressure ≈ 363 psi (2.5 MPa), reactivity well below zero, RHR aligned.', { p: 'tavg_c', op: '<', v: 95 }),
        { text: 'Start the Reactor Coolant Pumps (RCP card → Run). That is your heat source, and the steam generator needs the flow to see it. RHR auto-isolates as pressure rises past its 600 psi (4.14 MPa) AUTOCLOSURE interlock — a different setpoint from the 400 psi (2.76 MPa) block-open permissive that governs putting RHR in service (#288).',
          control: 'RCP ON/OFF', target: 'flow ~100 %',
          cmd: { action: 'set_rcp', running: true }, hold: 30,
          acc: { p: 'pump_flow_pct', op: '>', v: 90 },
          hl: ['Reactor Coolant Pumps (RCP)', 'RCP Run/Stop'] },
        /* ⚠ THE 912s IN THIS STEP ARE CORRECT — DO NOT "FIX" THEM TO 627 (#744). This is the
         * `pwr` pool, which runs against the RETIRED `RD.PWREngine`, and that plant's bank really
         * is 912 fine steps (`engines/pwr/pwr_config.js` rods.max_steps, subdivided x4 in
         * 2026-07-23). 627 is the SHIPPED pwr2 bank and it is already used throughout the `pwr2`
         * pool below. A sweep for the literal finds both and they mean different plants; changing
         * this one reds `run_procedures`, which drives this pool on the engine that owns it. */
        { text: 'Withdraw the SHUTDOWN BANK to fully out. Mode 5 holds both banks on the bottom, and the shutdown bank is worth 3676 pcm of the margin keeping you there — it is not a step toward criticality, it is the prerequisite for one, and every mode above this assumes it done. Drive it in manual bank control; full travel is 912 steps, about 3 plant-minutes at Fast.',
          control: 'Shutdown Bank', target: 'bank fully withdrawn, 912 / 912',
          note: 'Real practice: "The shutdown banks are always in the fully withdrawn position during power operations and are moved into this position at a fixed speed in manual bank control PRIOR TO CRITICALITY" (WTSM 8.1.1, ML11223A252). It is verified on the Mode 5 → 4 leg (App 19-1 A.12) and must be complete within 15 minutes of any control-bank withdrawal (App 19-1 C.7). What you are spending is time, not margin you will miss today: measured, an unattended dilution at the plant make-up rate takes 79 minutes to reach criticality with this bank IN and trips the source range inside the hour with it OUT. So withdraw it deliberately, and do not walk away from a dilution afterwards.',
          cmd: { action: 'rod_nudge', group_id: 'shutdown_rods', steps: 912, speed: 'fast' }, hold: 240,
          hl: ['Shutdown Bank'] },
        { text: 'Confirm the generator is off line: Disconnect Grid. A cold plant has no business following load — on pump heat alone a governor left in FOLLOW cracks open and drains the heatup.',
          control: 'Turbine Load', target: 'generator disconnected, governor shut',
          note: 'The cold_shutdown board SPAWNS off line (#251 — breaker open, rotor at rest, load mode disconnected). This step confirms rather than changes. Leave the turbine off until the end of the startup path.',
          cmd: { action: 'disconnect_grid' }, hold: 10,
          hl: ['Turbine Load'], hl_watch: ['Generator Output'] },
        { text: 'Put steam-generator level control in AUTO now, while level is still at its cold 65 % (STEAM GEN FEED → AUTO on the board). The three-element channel captures the level it finds as its setpoint.',
          control: 'Feed Pumps', target: 'Feed AUTO engaged, SG level ≈ 65 %',
          note: 'On pump heat the SG barely boils, so AUTO simply holds. What it prevents is a standing manual feed demand that keeps filling a generator nobody is boiling.',
          cmd: { action: 'set_auto_channel', channel_id: 'feed_sg', engaged: true }, hold: 5,
          hl: ['Feed Pumps', 'SG Level'] },
        { text: 'Set the Steam Dump Setpoint to the no-load anchor (1020 psi / 7.03 MPa — Ginna\'s sourced 1005 psig no-load point, #419 wave 3) so the secondary bottles with the heatup instead of dumping it. Leave the dump shut.',
          control: 'Dump SP', target: '1020 psi (7.03 MPa)',
          cmd: { action: 'set_steam_dump_setpoint', mpa: 7.03 }, hold: 5,
          hl: ['Dump Setpoint'], hl_watch: ['Steam Dump', 'Steam Dump Status'] },
        { text: 'Raise the Pressurizer Pressure Setpoint to 2235 psi (15.41 MPa). The setpoint walks up at the real full-heater pace — 0.23 psi/s (1.586e-3 MPa/s) — and measured full-stack, normal operating pressure arrives in about 1.8 plant-hours (#419 wave 1: the compressed clock is retired; ride it at time acceleration). The accumulator window in the next step opens and shuts inside this climb. Watch RHR isolate on the way past its 600 psi (4.14 MPa) autoclosure interlock (#288).',
          control: 'Pressure SP', target: '2235 psi (15.41 MPa)',
          cmd: { action: 'set_pressure_setpoint', mpa: 15.41 }, hold: 9000,
          acc: { p: 'pressure_mpa', op: '>', v: 15.0 },
          hl: ['Pressure SP', 'Plant Pressure'] },
        { text: 'Re-align the Safety Injection accumulators (isolated for the cold lineup) AS PRESSURE PASSES 600 psi (4.14 MPa) — do not wait for the previous step to finish. They must be aligned before 1000 psi (6.895 MPa), where LCO 3.5.1 requires them OPERABLE. On the real pressurization clock (#419 wave 1, measured full-stack) the window is ~14 plant-minutes wide: 600 psi at ~+9 min from the Pressure SP command, 1000 psi at ~+23 min, normal operating pressure at ~1.8 plant-hours — it closes about an hour and a half before the pressurization completes. Nothing opens them for you.',
          control: 'Accumulator valve', target: 'accumulators armed',
          note: 'Owner ruling 2026-07-30: re-alignment is procedural, no automatic open. Skip this and Mode 1 has no passive injection; PWR-A32 will not tell you.',
          cmd: { action: 'open_accumulator_valve' }, hold: 5,
          acc: { p: 'accumulator_valve_open', op: '>', v: 0 },
          hl: ['Accumulator valve'] },
        { text: 'Ride the heatup. Tavg climbs at roughly 30 °F/hr (16.7 °C/hr) on pump heat — about twelve plant-hours cold to the no-load anchor. Monitor Tavg and its rate, secondary pressure tracking Psat(Tavg), pressurizer level swelling on thermal expansion, and the reactor staying exactly where you left it. Do not pull rods. Do not dilute. If you need to slow down, secure an RCP.',
          control: '(observe)', target: 'Tavg ≥ 541.4 °F (283 °C), still subcritical',
          note: 'Measured full-stack with no rod motion (#419 wave 1, real rates): Mode 3 entry (~350 °F / 176.7 °C) at ~4.6 plant-h; 546.8 °F (286.0 °C) at ~11.3 plant-h; settles 567.0 °F (297.2 °C) at ~12.3 plant-h, ρ = −2828 pcm on 856.8 ppm. The first hour still reads faster because the heater/pressurization leg adds heat early, not because the pump-heat ramp is quick. Hold 42 000 s: the observe step starts after the ~1.8 plant-h pressurization leg, so ~9.7 h of ride remain to the 545 °F acceptance — the hold covers it with margin (#418 A1 set 42 000 on the derived secondary clock; re-checked at #419).',
          hold: 42000,
          saw: { p: 'tavg_c', op: '>', v: 150 },
          acc: { p: 'tavg_c', op: '>', v: 283 },
          hl: ['Tavg', 'Plant Pressure', 'SG Pressure'] },
        obs('Confirm Mode 3, Hot Standby: hot at the no-load band, pressurized, SUBCRITICAL with the control bank never moved. Ready for the approach to criticality (PWR-N03 / startup walkthrough).',
          { p: 'plant_mode', op: '~', v: 3, tol: 0.1 }),
        obs('Confirm the reactor stayed shut down: power near zero, reactivity deeply negative (measured arrival ρ ≈ −2828 pcm).',
          { p: 'reactivity_pcm', op: '<', v: -300 }),
        obs('Confirm power is still source-range — this heatup never made fission heat.',
          { p: 'power_pct', op: '<', v: 1 }),
      ],
      guard: {
        never_melted: true,
        never: [
          { p: 'fuel_temp_c', op: '>=', v: 1200 },
          // Pump-heat heatup must never take the core critical. A rod pull or a
          // dilution that crossed zero would mean this procedure has become the
          // nuclear variant by accident.
          { p: 'reactivity_pcm', op: '>', v: 0 },
          { p: 'power_pct', op: '>', v: 1 },
        ],
      },
      outcome: 'Plant at Mode 3, Hot Standby: hot, pressurized, subcritical with zero rod motion. NOT yet ready to pull rods: the heatup dilutes nothing, so you are still at cold-shutdown boron (~857 ppm) and criticality sits near 561 steps instead of the 319 the startup assumes. Work the estimated critical condition and dilute to it first — PWR-N02 step 15.',
    },
    {
      id: 'pwr_startup', category: 'startup', manual_ref: 'PWR-T03',
      title: 'Mode 3, Hot Standby → Mode 1, At Power — startup to power',
      purpose: 'Take the reactor from Mode 3, Hot Standby (subcritical, hot) through criticality (Mode 2, Startup), across the 5 % boundary into Mode 1, At Power, and put the turbine on line — the full startup. You will use the 1/M (inverse-count) plot to predict criticality, hand indication from the Source Range to the Intermediate Range, and watch the Startup Rate (SUR) on the way up.',
      from: 'hot_zero_power',
      prereq: ['Plant at Mode 3, Hot Standby: subcritical, hot, at operating temperature/pressure.', 'Reactor Coolant Pumps (RCP) running — forced flow established.', 'Control bank inserted; shutdown bank parked withdrawn; boron high (the plant is held subcritical).'],
      // #395/#396 — machine-checkable entry conditions, MEASURED on hot_zero_power
      // (tavg 297.0 °C, 15.41 MPa, power 0, boron 682.9 ppm). The boron row is THE
      // heatup→startup seam (#396): a pump-heat heatup arrives at ≈ 857 ppm, where
      // criticality sits ≈ 561 steps instead of the 319 this checklist assumes —
      // 173.8 ppm outside the ±70 band, so the banner names it before a rod moves.
      // ±70 ppm ≈ the caution's ±750 pcm ECC acceptance band at ~10.6 pcm/ppm.
      precond: [
        { p: 'tavg_c', op: '~', v: 286, tol: 8, text: 'Hot Standby at the no-load temperature (≈ 546.8 °F / 286 °C)' },
        { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.5, text: 'At normal operating pressure (2235 psi / 15.41 MPa)' },
        { p: 'power_pct', op: '<', v: 1, text: 'Subcritical — the withdrawal starts from a shut-down core' },
        { p: 'boron_ppm', op: '~', v: 705, tol: 70, text: 'Boron at the estimated critical condition (≈ 705 ppm — PWR-N02 step 15; a pump-heat heatup leaves ≈ 857 ppm and criticality moves well outside the band)' },
        { p: 'scrammed', op: '<', v: 1, text: 'Reactor Protection System reset — not tripped (a fresh trip needs PWR-T06, post-trip response, first)' },
      ],
      cautions: ['Withdraw in small bursts, letting the count rate settle between them — target SUR ≤ 1 decade per minute (DPM). The SUR HI alarm comes in at 1 DPM; no startup-rate interlock stops the rods, so nothing but your own restraint holds the rate down (insertion is never blocked). The fine-step drive (912 steps full travel) puts one step at roughly 1 ¢ (6.5 pcm) near the critical band — single-step nudges at Slow for the final approach.', 'Plot ENOUGH 1/M points. The prediction always reads high early and walks down as you add points, so an early estimate is not a target — it is an upper bound. Two points predict ~step 711 against a true ~318; three still say ~484. It takes about six, with the bursts shrinking as you close in, to get within a couple of steps. Never withdraw straight to the predicted position — creep up on it.', 'Work out where criticality should be BEFORE you move a rod — an estimated critical condition, not a guess. The worksheet and the reference curves are in manual 09 §7.5: bank integral worth, differential boron worth at your Tavg, and critical boron by temperature and bank position. THIS CHECKLIST starts Mode 3 at ~705 ppm with the bank in (#419 wave 3: the Ginna anchor re-trimmed the reference boron; criticality stays near 319 steps — about 35 % withdrawn, comfortably inside the insertion limit). That is the answer for ONE boron, not a constant of the plant: a unit that came up on the pump-heat heatup is at ~857 ppm — ~150 ppm and roughly 240 steps out, beyond the acceptance band below. Dilute to the estimated critical boron first — PWR-N02 step 15. The prediction carries a ±750 pcm acceptance band (roughly 159 to 421 steps here); criticality outside it means the estimate was wrong, so stop and re-work it rather than continuing to pull. The 1/M plot is how you close on the prediction, not a substitute for having made one.', 'Secure the Source Range BEFORE its counts reach the amber high-flux caution (the SR high-flux trip at 1e5 cps will scram the ascent). Once the Intermediate Range is on scale, the handoff is safe.', 'Mind the Steam Generator. Below the point of adding heat it barely moves, but from the moment power starts warming the coolant the SG boils down, and on this ascent the turbine is still offline — the steam dump is drawing steam nobody is replacing. Hold level with the three-element Feed AUTO channel (step 3). If you let auxiliary feedwater take it instead, AFW parks the level at about 21 % — inside the amber band, four points above the low-low trip — and holds it there indefinitely.', 'Below the point of adding heat there is no temperature feedback to hold you anywhere — power goes wherever the reactivity you left in takes it, however small. Sustaining even a gentle 1 DPM ramp means carrying ~+200 pcm, and ALL of it has to come back out to level off. Take it out in one decisive drive, not in taps: the plant runs while you tap.'],
      steps: [
        { text: 'Confirm the plant is ready: subcritical — the Source Range count rate is steady, not climbing — hot (Tavg ≈ 546.8 °F / 286 °C, the no-load point), pressurized (≈ 2233 psi / 15.4 MPa), Reactor Coolant Pumps running.',
          control: '(observe)', target: 'subcritical, hot, pumps running', hold: 2,
          acc: { p: 'tavg_c', op: '~', v: 286, tol: 1.5 },
          hl: ['Source Range', 'Tavg', 'Plant Pressure', 'Reactor Coolant Pumps (RCP)'] },
        { text: 'Check the nuclear instruments (NIS): the Source Range (SR) counter reads a few hundred counts per second — the neutron source keeping the core visible — and the Intermediate Range (IR) is on scale (above the P-6 permissive). These are your eyes for the approach.',
          control: '(observe)', target: 'SR counting, IR on scale', hold: 2,
          acc: { p: 'sr_counts_cps', op: '>', v: 100 },
          hl: ['Source Range', 'Intermediate Range'] },
        { text: 'Set up the heat sink before you make any heat: put steam-generator level control in AUTO (STEAM GEN FEED → AUTO on the board). Level is at its nominal 65 % now, and the three-element channel captures that as its setpoint — so engage it HERE, while the number is right.',
          control: 'Feed Pumps', target: 'Feed AUTO engaged, SG level ≈ 65 %',
          note: 'Do this first and you will not think about it again. Skip it and nothing happens until the point of adding heat — then the generator starts boiling down with no regulator, auxiliary feedwater picks it up around 20 %, and the plant sits in the low amber band for the rest of the ascent. AFW is an emergency sink, not a level control system: it holds you off the trip, it does not put the level back. Note that any manual feed-pump command later takes this channel back to MAN.',
          cmd: { action: 'set_auto_channel', channel_id: 'feed_sg', engaged: true }, hold: 5,
          hl: ['Feed Pumps', 'SG Level'] },
        { text: 'Set the 1/M baseline BEFORE moving any rods: open the 1/M PLOT tool (diagram, lower-left) and press "Plot point". This captures the shutdown count rate as the 1.0 reference every later point is measured against.',
          control: '1/M Plot', target: 'baseline captured (point 1)',
          note: '1/M = C₀ / C. As you approach criticality the count rate C climbs, so 1/M falls toward zero — where the trend line crosses zero is the predicted critical rod position. The plot fits the LATEST three points, so the estimate keeps sharpening as you add more.',
          // The 1/M points live in the UI panel, not the snapshot, so there is no
          // instrument to grade — pressing "Plot point" IS the evidence. Not a plant
          // command: the instructor consumes it, the engine never sees it (#202).
          cmd: { action: 'plot_1m_point' },
          hl: ['1/M Plot Tool', 'Source Range'] },
        { text: 'First burst: withdraw the Control Bank at Norm, release to stop, let the count rate settle — then press "Plot point" again. Two points draw a line. Read where it crosses zero: it will predict criticality far PAST where the reactor actually goes critical, and that is normal. Down here the rods are in the flat toe of the worth curve, so the early trend is too shallow. Do not trust this number yet.',
          control: 'Control Bank', target: 'point 2 — first (over-)estimate',
          note: 'On the CONTROL GROUP card: set Rod Speed (S/M/F), then hold WITHDRAW; release to stop motion. Two points predict ~step 711 against a true ~318 — the error is ~390 steps, and always on the far side.',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 138, speed: 'normal' }, hold: 60,
          acc: { p: 'sr_counts_cps', op: '>', v: 550 },
          hl: ['Control Bank', '1/M Plot Tool', 'Source Range'] },
        { text: 'Second burst — smaller, because every point from here is worth more than the last. Withdraw, settle, plot. Three points now, and the prediction has pulled in a long way, but it is still tens of steps beyond the truth. This is the step most people stop at, and it is not close enough to withdraw against.',
          control: 'Control Bank', target: 'point 3 — still ~100 steps late',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 90, speed: 'normal' }, hold: 60,
          acc: { p: 'sr_counts_cps', op: '>', v: 850 },
          hl: ['Control Bank', '1/M Plot Tool', 'Source Range'] },
        { text: 'Third burst: withdraw, settle, plot. Point 4 — the fit is now working on points that sit on the steep part of the curve, and the prediction drops inside about twenty steps of actual. Keep the bursts shrinking as the estimate tightens.',
          control: 'Control Bank', target: 'point 4 — inside ~25 steps',
          note: 'Keep each burst small enough that the Startup Rate stays under 1 DPM. Bigger bursts raise the rate faster than the count rate settles, and no startup-rate interlock will stop you: past 1 DPM, stop withdrawing and insert one step if needed.',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 44, speed: 'normal' }, hold: 60,
          acc: { p: 'sr_counts_cps', op: '>', v: 1400 },
          hl: ['Control Bank', '1/M Plot Tool', 'Source Range', 'Startup Rate'] },
        { text: 'Fourth burst — small now. Withdraw, settle, plot. Point 5 lands the prediction within roughly ten steps, and the count rate is climbing visibly between plots. You are close.',
          control: 'Control Bank', target: 'point 5 — inside ~12 steps',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 22, speed: 'normal' }, hold: 60,
          acc: { p: 'sr_counts_cps', op: '>', v: 2250 },
          hl: ['Control Bank', '1/M Plot Tool', 'Source Range', 'Startup Rate'] },
        { text: 'Last plotted burst — a nudge. Withdraw, settle, plot. Point 6 is your working number: the prediction is now within a handful of steps and still reads slightly HIGH, which is the safe side. Stop here and take the rest by creeping — never withdraw straight to the predicted position.',
          control: 'Control Bank', target: 'point 6 — the working prediction',
          note: 'Six points get you inside ~8 steps of true criticality; three get you 79 steps past it. The extra plots cost a minute each and are the whole reason the method works.',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 12, speed: 'normal' }, hold: 60,
          acc: { p: 'sr_counts_cps', op: '>', v: 3500 },
          hl: ['Control Bank', '1/M Plot Tool', 'Source Range', 'Startup Rate'] },
        { text: 'Perform the SR→IR handoff: with the IR on scale, secure the Source Range detector (SR DET → off). Its high-flux trip (1e5 cps) would scram the ascent; the Intermediate Range carries the indication from here. Do this while SR counts are still below the amber caution.',
          control: 'SR detector', target: 'SR de-energized',
          cmd: { action: 'set_sr_detector', on: false }, hold: 5,
          acc: { p: 'sr_energized', op: '<', v: 1 },
          hl: ['SR detector'], hl_watch: ['Intermediate Range'] },
        { text: 'Creep up on criticality: withdraw at Slow in single steps. The reactor goes critical and power begins to climb — watch the Startup Rate (SUR) and keep it at or below 1 DPM.',
          control: 'Control Bank', target: 'critical, SUR ≤ 1 DPM',
          note: 'One fine step is ~1 ¢ (6.70 pcm) near the band. If SUR climbs past 1 DPM, stop or insert — the reactor is accelerating.',
          // WHERE 26 COMES FROM (#263 item 2). It was originally found by SWEEPING 22 / 26 / 30
          // and keeping the one that landed inside the authored 1–3 % band — refitting content
          // until the gate passes, which is what HR10 warns against. Derived 2026-07-30, and the
          // sweep's answer turns out to be the derived one. Every link measured:
          //
          //   the five plotted bursts sum to 138+90+44+22+12  = 306 steps
          //   critical position at the startup IC (683 ppm)   = 319 steps   [ρ(318) = −3.1,
          //                                                                  ρ(319) = +3.5 pcm]
          //   so reaching critical costs                        13 steps
          //
          //   power at the last plotted point (ρ = −90 pcm)  = 6.25e-4 %
          //   the level-off target, the point of adding heat  ≈ 1 %
          //   decades to cover  log10(1 / 6.25e-4)            = 3.20
          //   the authored hold before the level-off drive    = 600 s = 10 min
          //   ⇒ the ascent must average                         0.32 DPM
          //   ρ that produces 0.32 DPM (measured, held at a fixed position)
          //                                                   ≈ 85 pcm
          //   differential bank worth through the band        = 6.70 pcm/step (1.03 ¢)
          //   ⇒ steps of excess                                 85 / 6.70 ≈ 13
          //
          //   creep = 13 (to critical) + 13 (excess) = 26 steps.
          //
          // PRECISION — stated because that arithmetic reads cleaner than it is. Run as a script
          // rather than by hand, the excess comes out 14.7 steps, so the derivation predicts 27.7
          // against the 26 authored. It is good to about ±2 steps, NOT exact, and the reason is
          // that SUR is not constant at a fixed rod position: the same 13 steps above critical
          // measures 0.339 DPM at 120 s and 0.285 DPM at 240 s, so "the ρ that gives 0.32 DPM" is
          // a band rather than a number. The acceptance below is ±4 steps wide, so 26 sits inside
          // comfortably — but do not read this as a formula that returns 26 exactly.
          //
          // VALIDATED OUT OF SAMPLE — the HR10 "check it against the OLD behaviour too" test, and
          // the reason this is a derivation rather than a restatement of the sweep. The 600 s hold
          // PREDATES this creep and did not move when the plant did: before #260 the 1/M bursts
          // were 120+50+30+15+8 = 223 and the creep was ELEVEN steps, at the same 600 s. Running
          // the identical derivation against that plant — different boron (363 ppm), different
          // critical position (224), different differential worth (9.50 pcm/step) — predicts
          // 10.8 steps against the 11 that was authored. A relationship that lands on the authored
          // value for two different plants, one of which it was never fitted to, is doing real work.
          //
          // So the hold is NOT co-fitted with the creep, which was the obvious way this could have
          // been circular. It is still an AUTHORED number though: the manual's own low-power hold
          // (PWR-N04, `Manuals/04`) specifies no duration at all — its acceptance is "SUR near 0;
          // power stable ≤ 5 %". Nothing sources 600 s. What is derived is the creep GIVEN the
          // hold, and that is the honest claim.
          //
          // Confirmed at the layer this procedure actually runs at (full stack, via
          // test/measure_stack.js, not engine-direct — #266): ρ settles at +78 pcm after the
          // creep, SUR holds 0.27–0.30 DPM through the ascent, and the level-off lands at
          // 1.04 %. Engine-direct gives 80 pcm and 1.004 %; the layer moves nothing here.
          //
          // The sweep's neighbours fail for the reason the derivation predicts, not by accident:
          // 22 steps leaves 53 pcm and levels off at 0.10 % (short of the point of adding heat),
          // 30 leaves 107 pcm and reaches 3.40 % (past the band). The band is ~±4 steps wide.
          // MOVE THIS NUMBER ONLY WITH THE HOLD: 26 is tied to the 600 s hold below it, because
          // what is being fixed is decades-per-minute × minutes.
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 26, speed: 'slow' }, hold: 600,
          saw: { p: 'startup_rate_dpm', op: '>', v: 0 }, acc: { p: 'power_pct', op: '>', v: 0.2 },
          hl: ['Control Bank', 'Startup Rate', 'Intermediate Range'] },
        { text: 'Level off at the point of adding heat — the power where the core first warms the coolant, a few per cent. Do it in ONE decisive inward drive at Norm, released the moment the Startup Rate crosses zero. Do not tap the bank a step at a time: a 1 DPM ramp carries about +200 pcm, and trimming that out one step at a time lets power run away underneath you.',
          control: 'Control Bank', target: 'power steady, 1–3 % (still Mode 2, Startup)',
          note: 'This is the technique the whole evolution turns on. Measured on the recalibrated bank (#260): one continuous drive-in released on the rate null settles ~1.0 %. Removing the same reactivity as single taps settles far higher — the plant runs while you tap — and from a brisker approach it reaches the power-range setpoint and trips.',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: -8, speed: 'normal' }, hold: 150,
          acc: { p: 'power_pct', op: '<', v: 5 },
          hl: ['Control Bank', 'Startup Rate', 'Intermediate Range'] },
        { text: 'Now cross the 5 % boundary deliberately: withdraw a measured amount at Slow to raise power into the low teens, enough to carry the generator. Crossing into Mode 1, At Power is a decision you make — not something the ascent does to you.',
          control: 'Control Bank', target: '≈ 12 %, Mode 1, At Power',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 22, speed: 'slow' }, hold: 300,
          acc: { p: 'power_pct', op: '>', v: 5 },
          hl: ['Control Bank', 'Startup Rate', 'Intermediate Range'] },
        { text: 'You are now above P-10 (10 % power), which is the permissive that lets you block the two startup trips. Block the INTERMEDIATE RANGE HIGH trip first — its setpoint sits at about 20 % power, so it is the one you would hit next. On the TRIP BLOCKS panel, press IR HIGH.',
          control: 'Trip Blocks', target: 'IR HIGH blocked',
          note: 'These are startup protections, not nuisances: below P-10 they are your backstop against a runaway ascent, and the plant will not let you block them down there. Above P-10 the power range is on scale and takes over the job — so you block them deliberately, as a step, rather than discovering them at 20 %. Both blocks reinstate themselves once power has stayed below P-10 long enough to confirm the drop — a couple of seconds, so one noisy reading cannot clear a block you set.',
          /* "THE MOMENT POWER FALLS BACK BELOW P-10" WENT FALSE ON 2026-09-14 (#752, b2ddf12b).
           * The revoke now confirms over `config.trip_block_revoke_confirm_s` — 2.0 s in
           * `layers/control/pwr_control.js` — instead of acting on one sub-permissive instrument
           * sample, so the reinstate trails the true crossing by the dwell plus whatever the
           * ride-down covers in it. The commit's own measurement: at 5 %/min through 8 % the
           * block reinstates at 7.417 % true power against 7.500 % with a 1.0 s dwell. The
           * player-facing consequence is small and it is the SENSE that was wrong — "a moment"
           * told the player a dip clears the block, which is exactly the behaviour #752 removed.
           * `Manuals/03` reads true either way and was deliberately not touched. */
          cmd: { action: 'set_trip_block', trip_id: 'ir_high', blocked: true },
          hold: 5, hl: ['Trip Blocks', 'Intermediate Range'] },
        { text: 'Now block the POWER RANGE LOW SETPOINT trip — the 25 % startup setpoint, the backstop behind the IR trip. Press PR 25 % on the same panel. With both blocked the power-range 120 % trip is what protects you, and the ascent above 20 % is clear.',
          control: 'Trip Blocks', target: 'PR 25 % blocked',
          note: 'The startup net ladders P-10 (10 %) < IR high (20 %) < PR low setpoint (25 %). Miss either block and the net scrams you on the way up — which is the lesson, not a bug.',
          cmd: { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true },
          hold: 5, hl: ['Trip Blocks'] },
        { text: 'Put the turbine on line: Connect Grid. The generator synchronizes and picks up load in FOLLOW mode — the reactor\'s heat now has somewhere to go besides the steam dump.',
          control: 'Turbine — Connect Grid', target: 'generator loaded',
          cmd: { action: 'connect_grid' }, hold: 180,
          acc: { p: 'mwe_output', op: '>', v: 10 },
          hl: ['Turbine Load'], hl_watch: ['Generator Output'] },
        { text: 'Take load control: put the turbine in MANUAL. It picked up load in FOLLOW, which was right for synchronising — the turbine chased the reactor while you got on line. From here you drive generator load yourself, and the setpoint stays where FOLLOW left it, already matched to the power you are making.',
          control: 'Turbine Load', target: 'MANUAL, setpoint matched to output',
          note: 'This is how the board is handed to you in free play, and it is the lineup the rest of the manual assumes. It also puts you in charge of a coupling worth understanding: in MANUAL the turbine sits at whatever load you last asked for, so if you change reactor power and leave the setpoint alone, the two diverge — LOAD IMBAL comes in at 4 MWe and the steam generator starts filling or draining. Matching them is the operator\'s job.',
          cmd: { action: 'set_load_mode', mode: 'manual' }, hold: 30,
          acc: { p: 'mwe_output', op: '>', v: 10 },
          hl: ['Turbine Load'] },
        { text: 'Confirm Mode 1, At Power: critical, at operating temperature, generator on line, power above 5 %. Hold here, or continue the power ascension (raise-power walkthrough).',
          control: '(observe)', target: 'Mode 1, At Power', hold: 2,
          acc: { p: 'plant_mode', op: '~', v: 1, tol: 0.1 },
          hl: ['Tavg', 'Turbine Load', 'SG Level'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor critical and in Mode 1, At Power with the generator on line; ready to continue the power ascension.',
    },
    {
      id: 'pwr_raise_power', category: 'power', manual_ref: 'PWR-N07',
      title: 'Mode 1, At Power — raise power',
      purpose: 'Increase reactor power and electrical output by withdrawing rods a little and letting the turbine take more load. Rods lead, turbine follows — the PWR two-step every crew drills until it is boring.',
      from: '50_percent',
      prereq: ['Reactor critical and stable at partial power.', 'Turbine on line.'],
      // #395 — measured on 50_percent (power 50.1 %, mwe 52.1). The power row is
      // what catches the audit's headline case: this evolution "completed" on a
      // subcritical Mode 3 plant and cooled it 21.8 °F (#344 F5).
      precond: [
        { p: 'power_pct', op: '>', v: 10, text: 'Reactor critical and at power (above the P-10 range)' },
        { p: 'mwe_output', op: '>', v: 5, text: 'Turbine on line, carrying load' },
      ],
      cautions: ['Keep the power ramp modest; let temperatures and xenon follow.'],
      steps: [
        { text: 'Withdraw the Control Rods a few steps to add reactivity (Rod Control card → set Rod Speed, then Withdraw in short bursts).', control: 'Rod Speed',
          target: 'small, steady power rise', cmd: { action: 'rod_nudge', group_id: 'control', steps: 24, speed: 'normal' }, hold: 60,
          acc: { p: 'power_pct', op: '>', v: 50.5 } },
        { text: 'Raise the Turbine Load to match the higher reactor power and send more electricity to the grid.', control: 'Turbine Load',
          target: '≈ 70 MWe', cmd: { action: 'set_steam_demand', mwe: 70 }, hold: 40, acc: { p: 'power_pct', op: '>', v: 52 } },
      ],
      guard: { never_melted: true },
      outcome: 'Power and electrical output settle at a higher point.',
    },
    {
      id: 'pwr_lower_power', category: 'power', manual_ref: 'PWR-N08',
      title: 'Mode 1, At Power — lower power',
      purpose: 'Reduce reactor power and load by inserting rods and reducing turbine demand. Turbine leads down, rods trim — the two-step in reverse.',
      from: 'hot_full_power',
      prereq: ['Reactor at power, turbine on line.'],
      precond: [   // #395 — measured on hot_full_power (power 100 %, mwe 100)
        { p: 'power_pct', op: '>', v: 10, text: 'Reactor critical and at power' },
        { p: 'mwe_output', op: '>', v: 5, text: 'Turbine on line, carrying load' },
      ],
      cautions: ['Watch that the Steam Generator (SG) level does not swell excessively as load drops.'],
      steps: [
        { text: 'Reduce the Turbine Load.', control: 'Turbine Load', target: '≈ 60 MWe', cmd: { action: 'set_steam_demand', mwe: 60 }, hold: 10 },
        { text: 'Insert the Control Rods a few steps to lower reactor power (Rod Control card → Insert in short bursts).', control: 'Rod Speed',
          target: 'power falling', cmd: { action: 'rod_nudge', group_id: 'control', steps: -40, speed: 'normal' }, hold: 90,
          acc: { p: 'power_pct', op: '<', v: 98 } },
      ],
      guard: { never_melted: true },
      outcome: 'Power settles at a lower point; the plant remains stable.',
    },
    {
      id: 'pwr_pressure_control', category: 'control', manual_ref: 'PWR-N10',
      title: 'Mode 1, At Power — pressurizer pressure control',
      purpose: 'Hold primary pressure at ≈ 2235 psi (15.41 MPa) using the Pressurizer (PZR) heaters (raise) and spray (lower). Pressure is the subcooling guarantee — lose it, and the primary flirts with boiling.',
      from: 'hot_full_power',
      prereq: ['Reactor at power, pressurizer at normal level.'],
      cautions: ['Low pressure erodes the subcooling margin toward boiling; high pressure approaches the relief setpoint (2350 psi / 16.20 MPa).'],
      steps: [
        obs('Read the primary pressure — normal is ≈ 2235 psi (15.41 MPa).', null, null, ['Plant Pressure']),
        { text: 'To LOWER pressure, open the Pressurizer spray — it condenses steam in the pressurizer. On the PZR Pressurizer card, raise Pressurizer Spray (PZR) → Set % (or command full open).', control: 'Pressurizer Spray (PZR)',
          target: 'pressure decreasing', cmd: { action: 'set_spray', open: true }, hold: 40, acc: { p: 'pressure_mpa', op: '<', v: 15.41 },
          note: 'Spray draws from the cold leg and needs Reactor Coolant Pump (RCP) flow. Return to Auto once pressure is where you want it.',
          hl: ['Pressurizer Spray (PZR)', 'Plant Pressure'] },
      ],
      guard: { never_melted: true },
      outcome: 'Primary pressure controllable via spray (down) and heaters (up).',
    },
    {
      id: 'pwr_sg_level', category: 'control', manual_ref: 'PWR-N12',
      title: 'Mode 1, At Power — steam generator level control',
      purpose: 'Control Steam Generator (SG) water level with the Feed Pump. The SGs are the heat sink; their level is its fuel gauge. Normally the three-element feedwater controller (STEAM GEN FEED → AUTO on the board) holds level for you; this procedure is the manual skill underneath it.',
      from: 'hot_full_power',
      prereq: ['Reactor at power, main feedwater available.'],
      cautions: ['On a fast power/level change the SG level indication briefly moves the WRONG way (shrink-and-swell) — do not overreact.',
                 'Any manual Feed Pump command takes the three-element controller to MANUAL — level is then yours to mind until you re-engage it.'],
      steps: [
        obs('Read SG level — normal is ≈ 65 %. Check the Feed control readout on the Steam & Flow card: "AUTO — three-element" means the controller is driving; MANUAL means you are.', null, null, ['SG Level', 'Feed Pump']),
        { text: 'Raise the Feed Pump speed to RAISE Steam Generator level. On the Steam & Flow card, use Feed pump → Set % (or the ▲ nudge). The readout flips to MANUAL — the pump now holds whatever speed you command.', control: 'Feed Pump', target: 'level rising',
          cmd: { action: 'set_feed_pump_speed', pct: 100 }, hold: 40, acc: { p: 'sg_level_pct', op: '>', v: 60 },
          note: 'When you are done, re-engage the three-element controller (STEAM GEN FEED → AUTO on the board) so level is minded continuously.',
          hl: ['Feed Pump', 'SG Level'] },
      ],
      guard: { never_melted: true },
      outcome: 'SG level responds to the feed pump as expected; the three-element controller is the normal driver.',
    },
    {
      id: 'pwr_shutdown', category: 'shutdown', manual_ref: 'PWR-N14',
      title: 'Mode 1, At Power → Mode 3, Hot Standby — normal shutdown',
      purpose: 'Shut the reactor down from Mode 1, At Power to Mode 3, Hot Standby: take the turbine off load, then insert the rods. Decay heat continues and must keep being removed.',
      from: 'hot_full_power',
      prereq: ['Reactor at power.'],
      precond: [   // #395 — a shutdown of an already-shut-down core is a no-op that "completes"
        { p: 'power_pct', op: '>', v: 10, text: 'Reactor at power — there is something to shut down' },
      ],
      cautions: ['Decay heat (~7 % of rated, decaying) persists after shutdown — maintain a heat sink.'],
      steps: [
        { text: 'Reduce Turbine Load toward zero.', control: 'Turbine Load', target: '0 MWe', cmd: { action: 'set_steam_demand', mwe: 0 }, hold: 10 },
        { text: 'Insert all rods (SCRAM) to shut the reactor down.', control: 'SCRAM', target: 'power collapsing',
          cmd: { action: 'scram' }, hold: 40, acc: { p: 'power_pct', op: '<', v: 5 } },
        obs('Confirm the chain reaction has stopped and decay heat remains — keep cooling.', { p: 'decay_heat_pct', op: '>', v: 3 }),
      ],
      guard: { never_melted: true },
      outcome: 'Reactor shut down at Mode 3, Hot Standby; decay heat being removed.',
    },
    // PWR-N15 — the controlled cooldown, and the first checklist to use RAMP steps
    // (#310). Every number below is MEASURED full stack from `hot_zero_power` on the
    // default lineup, seed 42, at the same 10x the gate runs: see the milestone table
    // in Manuals/04 PWR-N15 "Expected cooldown performance".
    //
    // WHY THE LEGS ARE RAMPS AND NOT SETPOINT STEPS. It was tried the cheap way first.
    // The steam dump's proportional band is 36 psi (0.25 MPa) against a 40 % capacity,
    // and the primary trails the secondary with a time constant of about 37 s, so a
    // step in the Dump SP bursts at roughly (step size)/tau. Measured: a 10 °C step
    // peaks at -1168 °F/hr (-649 °C/hr) over its first 30 s and is finished in four
    // minutes, after which the plant just sits — the average is on programme and the
    // ride is a sawtooth. Holding -90 °F/hr (-50 °C/hr) with discrete steps needs
    // them no bigger than ~1.4 °F (0.8 °C), i.e. about 250 of them. Four ramps do it.
    {
      id: 'pwr_cooldown', category: 'shutdown', manual_ref: 'PWR-N15',
      // Cannot be replayed below M4 — the board's only boron control is the
      // `boron_conc` channel target, so engine-direct runs it UNBORATED and the core
      // goes critical on the way down. See the `stack_only` note in run_procedures.js.
      stack_only: true,
      title: 'Mode 3, Hot Standby → Mode 5, Cold Shutdown — controlled cooldown',
      purpose: 'Take a hot, subcritical plant all the way to Mode 5, Cold Shutdown: borate for cold shutdown margin, block the protection that would trip you on the way down, walk the secondary down along the saturation curve so the steam generator draws the primary with it, isolate the accumulators before they can dump, then place Residual Heat Removal and secure the reactor coolant pumps so RHR carries the plant cold. This is PWR-N15 and the second half of master path PWR-T21.',
      from: 'hot_zero_power',
      prereq: [
        'Plant at Mode 3, Hot Standby: hot (546.8 °F / 286 °C), at normal operating pressure (2235 psi / 15.41 MPa), subcritical with the control bank in.',
        'Reactor coolant pumps running; steam generator level normal on the three-element feed channel.',
        'Condenser available — the steam dump is the heat sink for the first half of this evolution, and the RHR heat exchanger rejects to the same circulating water.',
      ],
      // #395 — measured on hot_zero_power (tavg 297.0 °C, 15.41 MPa, power 0). The
      // tavg row matters beyond its own IC: the ramp schedule's first leg starts at
      // 297 °C, so a plant arriving colder (the audit's chain hit this at 244 °C)
      // rides the first leg as a step, not a ramp.
      precond: [
        { p: 'tavg_c', op: '~', v: 286, tol: 8, text: 'Hot Standby at the no-load temperature (≈ 546.8 °F / 286 °C — the ramp schedule starts there)' },
        { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.5, text: 'At normal operating pressure (2235 psi / 15.41 MPa)' },
        { p: 'power_pct', op: '<', v: 1, text: 'Subcritical with the control bank in' },
      ],
      cautions: [
        'THE COOLDOWN IS A RAMP, NOT A CHASE. Walk the Dump SP down against a schedule and the dump only ever opens as far as it must to keep up. Chase it — retype the setpoint to track whatever Tavg reads right now — and you have built a positive feedback loop: a 55 psi (0.38 MPa) error is wider than the dump\'s 36 psi (0.25 MPa) proportional band, the dump saturates, and the plant free-falls. Measured with the setpoint driven to its 29 psi (0.2 MPa) stop: -2340 °F/hr (-1300 °C/hr), from 566.6 °F (297 °C) to 251.6 °F (122 °C) in eight plant-minutes.',
        'THREE THINGS WOULD TRIP YOU ON THE WAY DOWN AND ONLY ONE OF THEM IS "SI". The depressurization crosses the 1715 psi (11.824 MPa) SI actuation setpoint and the 1775 psi (12.24 MPa) low-pressure reactor trip. Taking HPI/LPI to OFF stops the PUMPS; it does NOT stop the RPS. Both the low-pressure trip and the reactor-trip-on-SI have to be BLOCKED by hand at the Trip Blocks panel, and neither block is available until pressure is inside the P-11 permissive (below 1972 psi / 13.6 MPa) — which is why step 3 lowers the Pressure SP before steps 4 and 5 block anything. Measured with the blocks missed: the plant scrams at 1800 psi about six plant-minutes into the first leg, the turbine trip drives the dump into its Tavg-error mode, and the cooldown runs away at -550.8 °F/hr (-306 °C/hr).',
        'The accumulators are PRESSURE and a check valve, not a pump — blocking SI does nothing to them. Isolate them at 1000 psi (6.895 MPa), where LCO 3.5.1 stops requiring them OPERABLE and 355 psi (2.45 MPa) above their 600 psi (4.14 MPa) cover gas. Miss it and all four dump into the RCS: empty tanks, boron dragged toward the 2500 ppm RWST charge, and a water-solid arrival at Mode 5.',
        'PLACE RHR WITH THE HEAT EXCHANGER THROTTLED, and set the split BEFORE you open the suction. The split arrives at 100 % from the at-power lineup; measured, opening the hot-leg suction at full split on a 379.4 °F (193 °C) plant takes the rate to -1517.4 °F/hr (-843 °C/hr). At the 7 % of step 12 the placement transient peaks at -171 °F/hr (-95 °C/hr) for about ten seconds and then settles back on programme.',
        'From the moment the pumps are secured the HX split IS the rate control, and it has to keep rising: RHR removes heat in proportion to (Tavg − sink), so a split that gives -90 °F/hr at 379 °F gives a third of that at 210 °F. Step 15 walks it 7 → 25 %. The sink is about 122 °F (50 °C) and moves with the circulating-water inlet temperature, so a warm summer river raises the floor this cooldown can reach.',
        'The programmed -90 °F/hr (-50 °C/hr) is THIS PLANT\'S TRAINING RATE and is UNVERIFIED as a commercial limit — no source for a real-plant cooldown-rate limit has been found for this manual set. Real Tech Spec limits come from the RCS pressure–temperature curves (NUREG-1431 LCO 3.4.3), which this plant does not model.',
      ],
      auto_channels: ['feed_sg', 'cvcs_makeup', 'boron_conc'],
      steps: [
        obs('Confirm Mode 3, Hot Standby: Tavg at the no-load anchor 546.8 °F (286 °C), pressure 2235 psi (15.41 MPa), reactor subcritical with the control bank in, RCPs running.',
          { p: 'tavg_c', op: '~', v: 286, tol: 3 }, null, ['Tavg', 'Plant Pressure', 'Reactor Coolant Pumps (RCP)']),
        { text: 'BORATE FIRST — nothing cools until this is done. Cooling a core makes it MORE reactive (the cold moderator is denser), so the shutdown margin you have at 546.8 °F is not the margin you will have at 199 °F. Set the boron target to 857 ppm on the board (BORON CONTROL): 806 ppm is critical cold with the bank in (09 §7.5) and the rest is margin. The makeup panel meters it as a batch dose at about 3 ppm/min, so 705 → 857 ppm takes roughly 50 plant-minutes.',
          control: 'Boron control', target: '857 ppm',
          note: 'This is the same 857 ppm the cold_shutdown initial condition ships, and it is why a plant that came down this way goes critical near step 561 on the next startup rather than the 319 the startup walkthrough assumes (#303).',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 857 }, hold: 3600,
          acc: { p: 'boron_ppm', op: '>', v: 850 },
          hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
        { text: 'Lower the Pressurizer Pressure Setpoint to 1901 psi (13.11 MPa) — saturation for the temperature you are at plus the 63 °F (35 °C) of subcooling this cooldown holds throughout. It also puts you inside the P-11 permissive (below 1972 psi / 13.6 MPa), which is what makes the next two steps possible.',
          control: 'Pressure SP', target: '1901 psi (13.11 MPa), below P-11',
          cmd: { action: 'set_pressure_setpoint', mpa: 13.11 }, hold: 300,
          acc: { p: 'pressure_mpa', op: '<', v: 13.6 },
          hl: ['Pressure SP', 'Plant Pressure'] },
        { text: 'BLOCK the low-pressure reactor trip (Trip Blocks → PZR PRESS LO LO). It trips at 1775 psi (12.24 MPa) — the panel is captioned for the 1800 psi (12.41 MPa) ALARM, which is a different setpoint on the same channel — and you are about to drive straight through both. You could not have blocked it a step ago: the block is an ENABLE, not a switch, and P-11 is what enables it — which is why the Pressure SP came down first. It stands as long as you stay below P-11, and reinstates itself when pressure climbs back through P-11 on the next heatup, whoever set it.',
          control: 'Trip Blocks', target: 'lo-press trip BLOCKED',
          cmd: { action: 'set_trip_block', trip_id: 'lo_press', blocked: true }, hold: 10,
          hl: ['Trip Blocks'] },
        { text: 'BLOCK the reactor trip on safety injection as well (Trip Blocks). This is a SECOND trip on the same channel, armed at the 1715 psi (11.824 MPa) SI setpoint — a real casualty means the reactor does not stay up, and a planned cooldown is not one. THIS BLOCK IS ALSO WHAT STOPS THE INJECTION ITSELF: there is no ESF arm on this plant, so switching the pumps off in the next step secures them without stopping the actuation from starting them again.',
          control: 'Trip Blocks', target: 'SI reactor trip BLOCKED',
          note: 'Found by building this walkthrough: with only the low-pressure trip blocked the plant still scrams on the way down, because two entries in the trip table watch the same instrument in the same direction. Both blocks are needed and both are the operator\'s.',
          cmd: { action: 'set_trip_block', trip_id: 'si_trip', blocked: true }, hold: 10,
          hl: ['Trip Blocks'] },
        { text: 'Take HPI/LPI to OFF — the P-11 cold lineup. This SECURES THE PUMPS; it is the si_trip block above that stops the actuation, because this plant has no ESF arm to take to MANUAL. Left unblocked, the actuation reads the depressurization as a Loss-Of-Coolant Accident and injects 2500 ppm RWST water. Measured with it left in AUTO: boron ends at 2500 ppm instead of 857 and the cold injection cools the plant about ten times faster than you are asking for.',
          control: 'HPI/LPI', target: 'HPI/LPI in MANUAL, OFF',
          cmd: { action: 'set_hpi', active: false }, hold: 10,
          acc: { p: 'hpi_active', op: '<', v: 0.5 },
          hl: ['HPI/LPI', 'ECCS'] },
        { text: 'LEG 1 — start the cooldown. Walk the Dump SP down from 1020 psi to 814 psi (7.03 → 5.61 MPa) and the Pressure SP from 1901 psi to 1352 psi (13.11 → 9.32 MPa) TOGETHER, over the next 17 plant-minutes, tracking the saturation curve. That is about 12 psi/min on the dump (the walk is shorter than it used to be — the Ginna anchor starts 174 psi lower, #419 wave 3). The pair holds deep subcooling all the way down: the dump sets where the plant is going, the pressurizer keeps the coolant liquid while it gets there.',
          control: 'Dump SP', target: 'Tavg 519.8 °F (271 °C) at -90 °F/hr (-50 °C/hr)',
          note: 'Measured: -85 to -100 °F/hr (-47 to -56 °C/hr) through this leg, arriving 521.4 °F (271.9 °C). Do not retype the setpoint to match present Tavg — that is the chase the first caution describes.',
          cmd: { action: 'set_steam_dump_setpoint', mpa: 5.61 }, hold: 1200,
          ramp: [{ action: 'set_steam_dump_setpoint', arg: 'mpa', points: [7.03, 6.67, 6.32, 5.96, 5.61] },
                 { action: 'set_pressure_setpoint',   arg: 'mpa', points: [13.11, 12.07, 11.10, 10.18, 9.32] }],
          acc: { p: 'tavg_c', op: '~', v: 271, tol: 4 },
          hl: ['Dump Setpoint', 'Pressure SP'], hl_watch: ['Tavg', 'Steam Dump'] },
        { text: 'LEG 2 — continue to the accumulator isolation point. Dump SP 814 → 580 psi (5.61 → 4.00 MPa), Pressure SP 1352 → 1004 psi (9.32 → 6.92 MPa), over 25 plant-minutes. Watch the pressure: this leg ends AT 1000 psi, and the SI ACCUM annunciator comes in there.',
          control: 'Dump SP', target: 'pressure 1000 psi (6.895 MPa), Tavg 482 °F (250 °C)',
          cmd: { action: 'set_steam_dump_setpoint', mpa: 4.00 }, hold: 1512,
          ramp: [{ action: 'set_steam_dump_setpoint', arg: 'mpa', points: [5.61, 5.17, 4.75, 4.37, 4.00] },
                 { action: 'set_pressure_setpoint',   arg: 'mpa', points: [9.32, 8.67, 8.06, 7.47, 6.92] }],
          acc: { p: 'pressure_mpa', op: '<', v: 7.0 },
          hl: ['Dump SP', 'Pressure SP', 'Plant Pressure'] },
        { text: 'ISOLATE THE SI ACCUMULATORS now, at 1000 psi (6.895 MPa) — close the discharge valve. Below their 600 psi (4.14 MPa) cover gas they dump whether you meant it or not, and nothing automatic shuts them. Basis: NUREG-1431 LCO 3.5.1 (OPERABLE only above 1000 psig) and SR 3.4.12.3 (the LTOP lineup verifies each accumulator isolated).',
          control: 'Accumulator valve', target: 'discharge valve SHUT, tanks still 100 % full',
          cmd: { action: 'close_accumulator_valve' }, hold: 20,
          acc: { p: 'accumulator_valve_open', op: '<', v: 0.5 },
          hl: ['Accumulator valve'] },
        { text: 'LEG 3 — Dump SP 580 → 347 psi (4.00 → 2.39 MPa), Pressure SP 1004 → 641 psi (6.92 → 4.42 MPa), over 35 plant-minutes. Same programme, same subcooling. Somewhere in here the plant passes the 600 psi (4.14 MPa) accumulator cover gas with the valve already shut, which is the point of having shut it.',
          control: 'Dump SP', target: 'Tavg 429.8 °F (221 °C)',
          cmd: { action: 'set_steam_dump_setpoint', mpa: 2.39 }, hold: 2088,
          ramp: [{ action: 'set_steam_dump_setpoint', arg: 'mpa', points: [4.00, 3.54, 3.12, 2.73, 2.39] },
                 { action: 'set_pressure_setpoint',   arg: 'mpa', points: [6.92, 6.22, 5.57, 4.97, 4.42] }],
          acc: { p: 'tavg_c', op: '~', v: 221, tol: 4 },
          hl: ['Dump SP', 'Pressure SP', 'Tavg'] },
        { text: 'LEG 4 — the last secondary-led leg. Dump SP 347 → 197 psi (2.39 → 1.36 MPa), Pressure SP 641 → 395 psi (4.42 → 2.72 MPa), over 34 plant-minutes. You are driving to just under the 400 psi (2.76 MPa) RHR block-open permissive, because that is the only thing standing between you and shutdown cooling.',
          control: 'Dump SP', target: 'pressure below 400 psi (2.76 MPa), Tavg 379.4 °F (193 °C)',
          note: 'The dump on its own cannot take you much further: its setpoint clips at 29 psi (0.2 MPa), which is saturation for 251.6 °F (122 °C). Everything below that belongs to RHR.',
          cmd: { action: 'set_steam_dump_setpoint', mpa: 1.36 }, hold: 2016,
          ramp: [{ action: 'set_steam_dump_setpoint', arg: 'mpa', points: [2.39, 2.09, 1.82, 1.57, 1.36] },
                 { action: 'set_pressure_setpoint',   arg: 'mpa', points: [4.42, 3.94, 3.49, 3.09, 2.72] }],
          acc: { p: 'pressure_mpa', op: '<', v: 2.76 },
          hl: ['Dump SP', 'Pressure SP', 'Plant Pressure'] },
        { text: 'THROTTLE THE RHR HEAT EXCHANGER BEFORE YOU ALIGN IT: set the HX flow split to 7 % (RHR card). It is sitting at 100 % from the at-power lineup, and 100 % onto a 379.4 °F (193 °C) plant is a -1517.4 °F/hr (-843 °C/hr) shock.',
          control: 'Residual Heat Removal (RHR)', target: 'HX split 7 %',
          cmd: { action: 'set_rhr_hx', pct: 7 }, hold: 10,
          hl: ['Residual Heat Removal (RHR)'] },
        { text: 'Align RHR — open the hot-leg suction valve (RHR card → ALIGN). The engine refuses this above 425 psig (440 psi / 3.03 MPa) — the sourced WTSM 5.1 block-open permissive, which leg 4 already put you under. Note the two setpoints are not one number: the AUTOCLOSURE that would shut a standing-open valve is 585 psig (600 psi / 4.14 MPa), about 160 psi higher, so the valve does not chatter across a single boundary (#288; the 400/600 pair this step used to quote was the retired engine\'s).',
          control: 'Residual Heat Removal (RHR)', target: 'RHR aligned, ECCS mode RHR',
          cmd: { action: 'set_rhr', active: true }, hold: 20,
          acc: { p: 'rhr_active', op: '>', v: 0 },
          hl: ['Residual Heat Removal (RHR)', 'ECCS'] },
        { text: 'SECURE THE REACTOR COOLANT PUMPS. RHR provides the circulation from here, and with the pumps stopped the steam generator decouples (flow → 0) so it stops feeding heat back into the loop. Losing the pump heat helps too. Note the board reads this as a planned securing, not a casualty — RCP TRIP annunciates as a status, not a critical (#240).',
          control: 'RCP ON/OFF', target: 'pumps stopped, coasting down',
          cmd: { action: 'set_rcp', running: false }, hold: 20,
          acc: { p: 'pump_flow_pct', op: '<', v: 50 },
          hl: ['RCP Run/Stop', 'Reactor Coolant Pumps (RCP)'] },
        { text: 'RHR-LED COOLDOWN TO MODE 5. Walk the HX flow split up from 7 % to 25 % over the next two plant-hours and let the Pressure SP settle from 395 psi to 363 psi (2.72 → 2.50 MPa). The split has to keep rising because RHR removes heat in proportion to how far above its sink you are, and that gap is closing. Mode 4, Hot Shutdown is behind you at 350 °F (176.7 °C) and Mode 5, Cold Shutdown arrives at 199.4 °F (93 °C).',
          control: 'Residual Heat Removal (RHR)', target: 'Tavg below 199.4 °F (93 °C) — Mode 5',
          note: 'Measured: Mode 4 at 3.49 plant-h from the start, Mode 5 at 4.89 plant-h, 177 °F (80.5 °C) at the end of this step. Rate -65 to -118 °F/hr (-36 to -66 °C/hr) across the leg.',
          cmd: { action: 'set_rhr_hx', pct: 25 }, hold: 7200,
          ramp: [{ action: 'set_rhr_hx',            arg: 'pct', points: [7, 11.5, 16, 20.5, 25] },
                 { action: 'set_pressure_setpoint', arg: 'mpa', points: [2.72, 2.50] }],
          acc: { p: 'tavg_c', op: '<', v: 93 },
          hl: ['Residual Heat Removal (RHR)', 'Tavg', 'Plant Pressure'] },
        obs('Confirm Mode 5, Cold Shutdown: coolant below 199.4 °F (93 °C), pressure about 363 psi (2.50 MPa), RHR carrying the decay heat, pumps off.',
          { p: 'plant_mode', op: '~', v: 5, tol: 0.1 }, null, ['Tavg', 'Plant Pressure']),
        obs('Confirm the accumulators are still FULL and still isolated — 100 % inventory, discharge valve shut. They stay that way until PWR-N01 re-aligns them on the next heatup.',
          { p: 'accumulator_volume_pct', op: '>', v: 99 }, null, ['Accumulator valve']),
        obs('Confirm RHR is the heat sink and the suction valve is still open — this is the lineup the plant will sit in until it is either refuelled or brought back up.',
          { p: 'rhr_valve_open', op: '>', v: 0 }, null, ['Residual Heat Removal (RHR)']),
      ],
      guard: {
        never_melted: true,
        never: [
          { p: 'fuel_temp_c', op: '>=', v: 1200 },
          // Never uncover the core, never lose subcooling, never lift a relief — the
          // three things a cooldown must not do. Measured minima on the authored
          // ramps: inventory 100 %, subcooling 60.8 °F (33.8 °C), no lift.
          { p: 'core_inventory_pct', op: '<', v: 95 },
          { p: 'subcooling_c', op: '<', v: 5 },
          { p: 'sg_safety_open', op: '>', v: 0 },
          { p: 'porv_open', op: '>', v: 0 },
          // Never dump the accumulators. This is the #273 defect: the cooldown used to
          // walk past their 600 psi cover gas with the discharge valve open and empty
          // all four, and indicated pzr level could not reach its trip to say so.
          { p: 'accumulator_volume_pct', op: '<', v: 99 },
          // ON PROGRAMME, and LEFT AT -150 rather than tightened *(OWNER RULING,
          // 2026-08-02: "1 keep. 2. Keep. 3. Keep.")*. Tightening to ~-110 (15 % over the
          // worst authored transient) was offered and declined: it buys almost nothing and
          // risks flaking across instrument-noise seeds. Removing it was also offered —
          // measured, a staircase then scores 28/28 and nothing distinguishes it.
          // -150 °C/hr is not the programme (-50) — it is the line that
          // separates "a transient" from "the plant is running away", and it is set
          // where it is because the three ways this evolution is known to run away all
          // sit far beyond it: a missed trip block scrams and the dump goes to
          // Tavg-error mode (-306), a 10 °C setpoint STEP instead of a ramp (-649),
          // RHR aligned at a 100 % HX split (-843), and the setpoint driven to its
          // stop (-1300). The worst transient the authored ramps produce is -95, at
          // RHR placement, for about ten seconds.
          { p: 'tavg_rate_c_per_hr', op: '<', v: -150 },
        ],
      },
      outcome: 'Mode 5, Cold Shutdown, reached on integrated physics (#524, 2026-08-31): coolant below 199.4 degF (93 degC), depressurized to about 363 psi (2.50 MPa), RHR carrying the plant, reactor coolant pumps secured, accumulators full and isolated, boron at the cold shutdown margin. This is the state the `cold_shutdown` initial condition loads (its own shipped trim is 918 ppm). PWR-N01 takes it back up.',
    },
    // PWR-T06 — the post-trip response. Authored 2026-08-03 (#319): the procedure was
    // documented but had NO runnable checklist, while PWR-E03 (turbine trip) explicitly
    // sends the operator to it — *"Above P-9: confirm the automatic reactor trip and go to
    // the post-trip response."* A reactor trip is the most common significant event on a
    // plant and recovering from one was not an authored evolution.
    //
    // IT IS ALSO THE FIRST CONTENT ANYWHERE TO NAME `reset_rps`. That command has been
    // board-reachable since #75 and is required after EVERY scram, and no procedure,
    // mission or checklist mentioned it — the sharpest of the three orphaned operator
    // capabilities #319 found.
    //
    // MEASURED full stack, `hot_full_power`, shipped lineup, scram at t=60 s:
    //   t+1 s   power 33.4 % — reset REFUSED, `RODS_NOT_INSERTED`
    //   t+3 s   power 5.07 % — rods seated, reset ACCEPTED
    //   ~1 min  plant_mode 3; turbine tripped automatically
    //   ~3 min  main feedwater ISOLATED (restorable at SG FEED → RESTORE since #341/#319 item 2,
    //           but only after the RPS reset clears the trip half of the coincidence — see cautions)
    //   ~3 min  AFW auto-started; SG level 65 -> 36.6 % by t+7 min, then holds ~37 %
    //   settles 567.3 °F (297.4 °C) / 2235 psi (15.41 MPa) — hot, subcritical, Mode 3
    //
    // ACCEPTANCES ARE DELIBERATELY LAYER-ROBUST. AFW auto-start and the feedwater
    // isolation are M4 ACTUATIONS, so they do not happen in `run_procedures`, which is
    // engine-direct. Asserting `afw_active` here would pass under the stack and fail
    // engine-direct, and this procedure has no NON_ENGINE_ACTION to justify `stack_only`
    // with. So the AFW/MFW facts are carried as cautions and notes, and every `acc` is a
    // truth both layers produce: power, the scram latch, plant mode, no melt.
    {
      id: 'pwr_post_trip', category: 'emergency', manual_ref: 'PWR-T06',
      title: 'Post-trip response — Mode 1, At Power → Mode 3, Hot Standby',
      purpose: 'The reactor has tripped. Confirm the trip, reset the protection system, verify the plant has a heat sink, and stabilize hot and subcritical in Mode 3, Hot Standby. This is where PWR-E03 and the other at-power emergencies send you once the reactor is down.',
      from: 'hot_full_power',
      prereq: ['At-power operation, or any event that has just tripped the reactor.'],
      cautions: [
        'Reset the RPS only AFTER the rods are seated. The reset is refused with RODS_NOT_INSERTED while they are still travelling — measured, that is the first ~2 seconds, with power still around 33 %.',
        'Resetting the RPS re-closes the trip breakers. It does NOT withdraw the rods: the plant stays subcritical until you deliberately withdraw, and the startup net governs any re-ascent.',
        'MAIN FEEDWATER ISOLATES on the trip. Auxiliary feedwater is the heat sink from here — measured, AFW auto-starts and holds SG level near 37 %, and that is sufficient in Mode 3 indefinitely.',
        'Main feed can be restored at RESTORE on the SG FEED card, but the isolation SEALS IN: it is refused while the signal that closed it is still present. After a trip that means resetting the RPS first (step 2) — the low-Tavg isolation is a coincidence of low Tavg AND the trip latch. Restoring is optional here; a stable Hot Standby does not need main feed.',
        'If you do restore, set SG FEED RATE to match STEAM FLOW first. Main feed returns at whatever the pump was last commanded — measured, restoring into a generator that is already recovering drives level 36.6 % → 77 % in about two minutes and isolates you again at the 90 % high level.',
        'A reactor trip is not a cooldown. The plant stays HOT — measured, it settles at 567.3 °F (297.4 °C) and 2235 psi (15.41 MPa). Cooling down is PWR-N15, a separate evolution.',
      ],
      steps: [
        { text: 'Confirm the reactor is tripped — rods in, power collapsing. If it has not tripped and a trip is warranted, trip it manually: Reactor card → SCRAM.', control: 'SCRAM', target: 'power collapsing',
          cmd: { action: 'scram' }, hold: 30, acc: { p: 'power_pct', op: '<', v: 5 } },
        { text: 'Reset the Reactor Protection System. The SCRAM control now reads PRESS TO RESET — press it once the rods are seated. This clears the trip latch and re-closes the breakers; the rods stay in.', control: 'SCRAM', target: 'trip latch cleared',
          note: 'Refused with RODS_NOT_INSERTED if you try it while the rods are still travelling. Measured: refused at t+1 s, accepted at t+3 s.',
          cmd: { action: 'reset_rps' }, hold: 30, acc: { p: 'scrammed', op: '<', v: 1 } },
        { text: 'Verify the turbine is off the grid. A reactor trip trips the turbine, so the generator should already be disconnected — confirm it rather than assume it.', control: 'Main Breaker', target: 'turbine tripped, breaker open',
          hold: 60, acc: { p: 'turbine_tripped', op: '>', v: 0 } },
        { text: 'Verify the heat sink. Main feedwater has isolated; auxiliary feedwater should have started automatically and be holding steam generator level. Watch SG LEVEL stop falling.', control: 'AFW', target: 'SG level steadies',
          note: 'Measured under the shipped lineup: level falls 65 % → 36.6 % over about seven minutes, then holds near 37 %. Falling level early is expected — level that keeps falling is not.',
          hold: 420, acc: { p: 'melted', op: '<', v: 1 } },
        { text: 'Verify inventory and subcooling. The pressurizer should hold pressure with the heaters, and subcooling margin should stay positive — if it is eroding, you have a leak, not a plain trip.', control: 'Plant Pressure', target: 'subcooling positive',
          hold: 120, acc: { p: 'subcooling_c', op: '>', v: 0 } },
        obs('Declare Mode 3, Hot Standby: subcritical, rods in, RCS still hot and pressurized, heat sink established on AFW.',
          { p: 'plant_mode', op: '~', v: 3, tol: 0.5 },
          'From here the plant is stable indefinitely on decay heat. Going further down is PWR-N15 (cooldown to Mode 5); going back up is PWR-N03 (approach to criticality).',
          ['SCRAM', 'AFW', 'Tavg']),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Mode 3, Hot Standby — subcritical with the trip latch reset, turbine off the grid, decay heat going to the steam generators on auxiliary feedwater, RCS hot at 567.3 °F (297.4 °C) and 2235 psi (15.41 MPa).',
    },
    {
      id: 'pwr_loss_of_feedwater', category: 'emergency', manual_ref: 'PWR-E01',
      title: 'Mode 1 emergency — loss of main feedwater',
      purpose: 'Main feedwater is gone and the Steam Generators (SG) are drying out. Trip the reactor and establish Auxiliary Feedwater (AFW) as the heat sink.',
      from: 'hot_full_power',
      prereq: ['At-power operation.'],
      cautions: ['Without a secondary heat sink, primary temperature and pressure rise quickly.'],
      steps: [
        { text: 'Confirm the loss of feedwater — Steam Generator level is falling. (Failures tab → inject Loss of Main Feedwater, or wait for the transient.)', control: '(observe SG level)', target: 'diagnose',
          cmd: { action: 'inject_failure', failure_id: 'loss_of_feedwater' }, hold: 20, acc: { p: 'sg_level_pct', op: '<', v: 65 } },
        { text: 'Trip the reactor to stop adding heat (this would also occur automatically on low SG level).', control: 'SCRAM',
          target: 'power collapsing', cmd: { action: 'scram' }, hold: 5 },
        { text: 'Take the turbine off load.', control: 'Turbine Load', target: '0 MWe', cmd: { action: 'set_steam_demand', mwe: 0 }, hold: 5 },
        { text: 'Start Auxiliary Feedwater (AFW) to restore the secondary heat sink (Emergency Cooling card → AFW → Start; on low SG level the armed AFW starts itself — starting it by hand also takes its arm to MANUAL).', control: 'AFW', target: 'core cooled',
          cmd: { action: 'set_afw', active: true }, hold: 120, acc: { p: 'power_pct', op: '<', v: 5 } },
        obs('Confirm the core is safe and decay heat is being removed.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor tripped, secondary heat sink restored on AFW, core safe.',
    },
    {
      id: 'pwr_rcp_trip', category: 'emergency', manual_ref: 'PWR-E02',
      title: 'Mode 1 emergency — RCP trip / loss of flow',
      purpose: 'A Reactor Coolant Pump (RCP) has tripped and coolant flow is falling. Confirm the protective trip and stabilize.',
      from: 'hot_full_power',
      prereq: ['At-power operation.'],
      cautions: [
        'Low flow lets heat build locally — the low-flow trip protects the core, and at 90 % of rated flow it acts in about two seconds.',
        'RCS flow is a SINGLE channel. If the pump is gone and the flow indication disagrees, believe the pump: the trip reads that same channel and will not fire.',
      ],
      steps: [
        { text: 'The pump has tripped — coolant flow is coasting down. (Failures tab → inject RCP Trip.) The reactor trips automatically on low RCS flow, below 90 % of rated.', control: '(observe RCS flow)', target: 'reactor trips',
          cmd: { action: 'inject_failure', failure_id: 'rcp_trip' }, hold: 15 },
        { text: 'Trip the reactor if it has not already tripped, and remove turbine load.', control: 'SCRAM', target: 'power collapsing',
          cmd: { action: 'scram' }, hold: 30, acc: { p: 'power_pct', op: '<', v: 8 } },
        // "natural circulation" removed 2026-07-29: natural_circ_flow is 0.0 and this
        // plant does not model it, so the step asked the operator to confirm cooling by
        // a mechanism that does not exist. Decay-heat removal here is through the SGs.
        obs('Confirm shutdown, and decay heat going to the steam generators (AFW as required).', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true },
      outcome: 'Reactor safely shut down after loss of forced flow.',
    },
    {
      id: 'pwr_stuck_porv', category: 'emergency', manual_ref: 'PWR-E07',
      title: 'Mode 1 emergency — stuck-open PORV recover (small-break LOCA)',
      purpose: 'The Power-Operated Relief Valve (PORV) is stuck open — a small-break Loss-Of-Coolant Accident (LOCA) — while its indicator may read closed. Diagnose on the subcooling margin and ISOLATE with the block valve. This is the TMI recovery that was missed in 1979.',
      from: 'hot_full_power',
      prereq: ['At-power operation.'],
      cautions: ['Do NOT trust the PORV position light — it shows the command, not reality.', 'Do NOT throttle High-Pressure Injection (HPI) on a rising Pressurizer level; the level rises even as inventory is lost.'],
      steps: [
        { text: 'The PORV is stuck open and its indicator reads closed. (Failures tab → inject PORV Stuck Open.) Inventory is leaking. Diagnose it on the SUBCOOLING readout (Power & Reactivity card): it drops hard as coolant is lost. Watch what happens next, because it is the trap — emergency injection comes in by itself and the margin comes most of the way BACK, with the leak still running. A margin that recovers is not a leak that stopped.', control: '(observe subcooling)', target: 'recognize the leak',
          // `saw`, not `acc` (#245). The claim this step teaches is that inventory IS
          // being lost — which it is, from injection to about t=8 s. It is not a claim
          // about where inventory sits 30 s later, because by then automatic HPI has
          // come in on low pressure and refilled past nominal (measured under the
          // shipped lineup: 99.65 → 98.01 % by t=6, HPI actuates at 10.5 MPa, then
          // 117.6 % by t=16 with the pressurizer at 88 % and subcooling gone). That is
          // the plant doing the right thing — it is TMI's own trap, the solid
          // pressurizer that invites throttling injection, and this procedure's own
          // caution warns about it. An end-of-step `acc: core_inventory_pct < 100`
          // contradicted it, and only ever passed because the harness was starving the
          // run to ~3 s of sim time. The subcooling `acc` below is the diagnosis signal
          // the step's own text points the player at, and it holds at both ends.
          // BOTH claims are `saw`, and at #348 that stopped being a style choice. The step
          // used to close with `acc: subcooling_c < 20` — an END-of-hold value — and the two
          // layers no longer agree on any end-of-hold value at all. Measured at t+30 s:
          // engine-direct the margin closes at **−5.2 °C** with the plant boiling, and under
          // the stack safety injection catches it and it closes at **+36.6 °C**, recovered.
          // The `acc` passed engine-direct and failed under the stack, which is the #209 class
          // — an acceptance certifying a plant the player never gets.
          //
          // What is true at BOTH layers is the TRANSIENT: the margin dives to 20.9 °C or below
          // (from ~41 °C) and inventory dips under nominal, on every layer, every time. That is
          // also exactly what the step teaches — the leak announces itself and then hides again
          // behind the injection that answered it — so the honest form of the claim and the
          // layer-robust one are the same sentence. `saw` takes a list since this change.
          // hold 240, was 90 (#408), was 30 — the third re-clock of the same watch, same
          // claim each time. #419 wave 2 (K 3144 → 2500): the honest pressure authority
          // dives 41 → ~34 °C by 40 s, PLATEAUS ~37 °C while the post-scram settle fights
          // the leak (1m–2m30), then collapses through 25 °C at ~2m50s and saturates
          // (measured full stack). Also true at real flows and worth knowing:
          // injection no longer refills past nominal — a full-open PORV (1.31e-3 frac/s)
          // outruns full HPI (2.0e-4) on this plant, and inventory keeps falling with
          // injection in, so the deception below rides the void/level term alone.
          cmd: { action: 'inject_failure', failure_id: 'stuck_porv_open' }, hold: 240,
          saw: [{ p: 'core_inventory_pct', op: '<', v: 100 },
                { p: 'subcooling_c', op: '<', v: 25 }] },
        { text: 'Also mask the indicator, as at TMI: Failures tab → inject PORV Indicator Stuck Closed. Trust subcooling, not the PORV light.', control: '(observe PORV light vs subcooling)', target: 'trust subcooling, not the light',
          cmd: { action: 'inject_failure', failure_id: 'porv_indicator_stuck_closed' }, hold: 10 },
        { text: 'ISOLATE the leak: Relief Valves card → PORV Block Valve → Isolate. This stops the loss even though the PORV itself is stuck open.', control: 'PORV Block Valve', target: 'inventory stops falling',
          note: 'Click Isolate under PORV Block Valve. Then restore inventory and pressure with HPI / charging.',
          cmd: { action: 'close_block_valve' }, hold: 60, acc: { p: 'melted', op: '<', v: 1 } },
        obs('Confirm inventory has stabilized and the core stays covered.', { p: 'melted', op: '<', v: 1 }),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Leak isolated with the block valve; core stays covered — the recovery TMI missed.',
    },
    // PWR-E03 — turbine trip. Authored 2026-08-03 (#319 item 1). Pairs with PWR-T06: E03 is the
    // procedure that SENDS you to the post-trip response, and until T06 was built there was
    // nothing at the other end of that pointer.
    //
    // MEASURED full stack, `hot_full_power`, shipped lineup, `trip_turbine` at t = 60 s:
    //   +31 s   reactor ALREADY SCRAMMED (P-9), MWe 0, steam dump SATURATED at 40.00 %
    //           — its entire capacity — SG level swelled 65 → 72.1 %, pzr level 55 → 61.6 %
    //   settles Tavg 567.5 °F (297.5 °C), SG level 36.5 %, pzr 38.6 %, dump modulating 4–9 %
    //
    // The dump pinning at exactly 40.00 % is the #220/40 % ruling made visible: this is the
    // event where the operator SEES the dump reach its stop and stay there. At the old 1.05
    // capacity it never saturated and the interlock could only be asserted, never demonstrated.
    //
    // STEP 2 CARRIES AN EXPLICIT SCRAM AND THE TEXT SAYS WHY. The P-9 reactor-trip-on-turbine-
    // trip is an M4 function, so `run_procedures` (engine-direct) has no RPS and will not trip
    // on its own — the same layer wall PWR-T06 and PWR-E06 hit. Rather than assert a trip the
    // engine-direct plant cannot produce, the step does what PWR-E03 step 2 and the chapter's
    // generic action 1 both say: CONFIRM the automatic trip, and manually scram if power should
    // be down and is not. On the shipped plant the confirm is all the player does.
    {
      id: 'pwr_turbine_trip', category: 'emergency', manual_ref: 'PWR-E03',
      title: 'Mode 1 emergency — turbine trip above P-9',
      purpose: 'The turbine has tripped at power. Above 50 % power that scrams the reactor automatically — your job is to confirm it happened, watch the steam dump take the heat the turbine is no longer taking, and hand over to the post-trip response.',
      from: 'hot_full_power',
      prereq: ['At-power operation above P-9 (≥ 50 % power).'],
      cautions: [
        'DO NOT PLAN TO RIDE OUT A TURBINE TRIP AT POWER. This plant carries Reactor Trip on Turbine Trip (P-9, ≥ 50 %). What it rides out is a LOAD REJECTION — the generator taking less load with the turbine still on line — which is a different event and does not arm P-9.',
        'A planned offline is not a turbine trip. Taking the generator off line with the OFF selector opens the breaker, leaves the stop valves open, latches nothing and never arms P-9. It is reversible; a trip is not.',
        'The steam dump is finite. Measured, it saturates at its full 40 % capacity in this transient and stays there — watch it reach the stop, because that is the plant telling you it has nothing left to give.',
      ],
      steps: [
        { text: 'The turbine trips. (Failures tab → inject Turbine Trip, or it arrives on its own.) Steam demand collapses to nothing and the generator drops off the grid.', control: '(observe MWe and turbine state)', target: 'turbine tripped, 0 MWe',
          cmd: { action: 'trip_turbine' }, hold: 20, acc: { p: 'turbine_tripped', op: '>', v: 0 } },
        { text: 'CONFIRM the reactor tripped. Above P-9 it goes automatically and immediately — you should be verifying a scram that has already happened, not causing one. If power is not collapsing, scram manually now.', control: 'SCRAM', target: 'reactor tripped, power collapsing',
          note: 'On the shipped plant the trip is automatic and arrives with the turbine trip, not after it. The SCRAM command here is the "if it did not" half of the procedure.',
          cmd: { action: 'scram' }, hold: 60, acc: { p: 'power_pct', op: '<', v: 5 },
          saw: { p: 'steam_dump_valve_pct', op: '>', v: 25 } },
        { text: 'Watch the steam dump. With the turbine gone it is the only path for the heat still coming out of the core, and it drives open on Tavg error. Measured, it goes to its stop — 28 % of rated steam flow, all of it (Ginna\'s own capacity, #419) — and holds there through the worst of the transient, with the atmospheric dump valve helping over the peak.', control: 'Steam Dump', target: 'dump at its stop',
          note: 'The saturation is EARLY — measured, the dump is at its 28 % stop about half a minute after the trip and backs off within minutes, so the assertion for it lives on the previous step. What you are watching here is it modulating back down as decay heat falls.',
          hold: 120, acc: { p: 'melted', op: '<', v: 1 } },
        { text: 'Control steam generator level through the swell. Losing steam demand swells the generator before decay heat brings it back down — the level you see first is not the level you will settle at.', control: 'SG Level', target: 'level swells then settles',
          note: 'Measured: SG level swells 65 → 72.1 % in the first half-minute, then falls away to about 36.5 % as the plant settles on decay heat and auxiliary feedwater.',
          hold: 300, acc: { p: 'melted', op: '<', v: 1 } },
        obs('Confirm the plant is stable, hot and subcritical — this is Mode 3, Hot Standby, and from here you are in the post-trip response (PWR-T06).',
          { p: 'plant_mode', op: '~', v: 3, tol: 0.5 },
          'Measured settled condition: Tavg 567.5 °F (297.5 °C), steam dump modulating a few per cent, SG level near 36.5 %. PWR-T06 picks up from exactly here — including the RPS reset, which this procedure does not do.',
          ['SCRAM', 'Steam Dump', 'Tavg']),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Turbine trip absorbed: reactor tripped automatically on P-9, the steam dump carried the transient at its full 40 % capacity, and the plant is stable in Mode 3, Hot Standby ready for the post-trip response.',
    },
    // PWR-E13 — ATWS. Authored 2026-08-03 (#319 item 4). `stack_only`, and this is the first
    // procedure I have authored where the flag is genuinely EARNED rather than unavailable:
    // emergency boration is the whole response and it runs through `set_auto_setpoint` on the
    // `boron_conc` channel, which is an M4-only command. Below M4 there is no boration at all,
    // so replaying this engine-direct would not test a weaker ATWS — it would test one with no
    // response. That is exactly the PWR-N15 case the flag exists for.
    //
    // A CLAIM THIS REPO CARRIED IS WRONG, AND THIS PROCEDURE IS WHERE IT WAS CAUGHT.
    // `CLAUDE.md` says of the pressurizer code safeties that "a real transient cannot reach them
    // at all ... so only an ATWS or a failed instrument gets there", and I repeated the ATWS half
    // in my own voice when ruling Tier C. Measured 2026-08-03, three ways, full stack:
    //   ATWS from a turbine trip                    peak 2321 psi (16.00 MPa), safeties NEVER lift
    //   + total loss of feedwater                   peak 2293 psi (15.81 MPa), never lift
    //   + PORV block valve shut as well             pressure never approaches the pop either
    // The pop is 2484 psi (17.13 MPa). **An ATWS does not get there**, because the negative
    // moderator coefficient collapses power before pressure can run: 100 % -> 43.6 % in five
    // minutes with nobody touching anything. I have not proven NO ATWS could reach the safeties,
    // only that these three do not. The code safeties' reachability is back to being an open
    // question, and `CURRICULUM.md` no longer claims ATWS answers it.
    //
    // WHAT IT ACTUALLY TEACHES IS BETTER THAN WHAT I THOUGHT. This is A1 at its most dramatic —
    // the negative MTC is *the* reason a PWR ATWS is survivable — followed by A8: boron is what
    // finishes it. Measured mitigated, boron target to 1400 ppm at t+2 min:
    //   5 min   43.6 %   (MTC alone, no operator action)
    //   25 min  34.2 %   boron 684 ppm
    //   35 min   9.6 %   boron 714 ppm
    //   45 min   0.04 %  boron 744 ppm — subcritical
    // 126 ppm and about 44 minutes, with pressure never leaving 2235 psi (15.41 MPa).
    {
      id: 'pwr_atws', category: 'emergency', manual_ref: 'PWR-E13', stack_only: true,
      title: 'Mode 1 emergency — failure to scram (ATWS)',
      purpose: 'A trip is demanded and the rods do not go in. The reactor will not be shut down by the control rods, so it has to be shut down chemically — boration is the response, and the negative temperature coefficient of the plant itself buys you the time to do it.',
      from: 'hot_full_power',
      prereq: ['At-power operation.'],
      cautions: [
        'THE PLANT SAVES ITSELF FIRST. Measured, power falls 100 % → 43.6 % in five minutes with nobody doing anything — the negative moderator coefficient. That is the margin you are working inside; it is not a fix.',
        'BORATION IS THE ONLY REAL ACTION. Measured, 126 ppm over about 44 minutes takes it from full power to subcritical. Start it early: the clock is the response.',
        'Keep the heat sink. An ATWS with a dry steam generator is the catastrophic version — feed or AFW is not optional here.',
        'The pressurizer code safeties are NOT the story. Measured three ways, an ATWS peaks at 2321 psi (16.00 MPa) against a 2484 psi (17.13 MPa) pop and never lifts them.',
      ],
      steps: [
        { text: 'A trip is demanded — here by a turbine trip above P-9 — and the rods do not go in. (Failures tab → inject Failure to Scram first, then Turbine Trip.) The board shows the trip and power does not collapse.', control: '(observe rods and power)', target: 'trip demanded, power holding',
          cmd: { action: 'inject_failure', failure_id: 'failure_to_scram' }, hold: 20 },
        { text: 'Trip the turbine to remove load, which is what demands the reactor trip above P-9. Watch the demand arrive and the rods stay out.', control: 'Main Breaker', target: 'reactor trip demanded, rods stay out',
          cmd: { action: 'trip_turbine' }, hold: 60 },
        { text: 'Attempt the manual SCRAM again. It will not work — but confirming that is what tells you this is an ATWS and not a slow trip.', control: 'SCRAM', target: 'scram refused, rods stay out',
          cmd: { action: 'scram' }, hold: 240,
          note: 'Meanwhile the plant is already helping: power falls toward the low 70s on the moderator coefficient alone as Tavg rises — the MTC throttles the unscrammed core toward what the 28 % dump can carry (#419: the equilibrium sat near 43 % on the old 40 % dump; the smaller honest sink parks it higher). Do not mistake that for the trip working.',
          acc: { p: 'power_pct', op: '<', v: 78 } },
        { text: 'EMERGENCY BORATION — Boron control ON, target well above current. This is the actual shutdown mechanism: with the rods unavailable, boron is the only reactivity control you have left.', control: 'Boron control', target: 'boron rising toward shutdown',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 1400 }, hold: 1500,
          note: 'Measured class (#419 anchor): roughly 130 ppm of boration over about three-quarters of an hour takes the core from full power to subcritical. It is slow by design — that is what the temperature coefficient is buying you.',
          acc: { p: 'boron_ppm', op: '>', v: 660 } },
        { text: 'Hold the heat sink while the boron works — auxiliary feedwater on the steam generator, steam dump carrying what the core is still making. An ATWS with a dry generator is the version that damages fuel.', control: 'AFW', target: 'heat sink maintained',
          cmd: { action: 'set_afw', active: true }, hold: 1200,
          acc: { p: 'power_pct', op: '<', v: 5 } },
        // hold added at #419 wave 3: the anchor re-solve moved hot critical boron up
        // ~22 ppm, so the same boration timeline arrives ~7 min later at the < 1 % mark
        // (measured 1.28 % at the old step end, still falling).
        { text: 'Confirm the core is subcritical on boron — power collapsing toward zero with the rods still out. The plant is shut down chemically, not mechanically, and it stays that way until the boron comes back out.',
          control: '(observe)', target: 'power < 1 %, rods still out', hold: 600,
          acc: { p: 'power_pct', op: '<', v: 1 },
          note: 'Measured end-state class: power well under 1 % with boration continuing toward the target, Tavg near the no-load anchor, pressure never leaving 2235 psi (15.41 MPa) — the code safeties are not part of this event.',
          hl: ['Boron control', 'SCRAM', 'AFW'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor shut down CHEMICALLY with the rods unavailable: the moderator coefficient held power down while ~130 ppm of boron over about three-quarters of an hour took the core subcritical, heat sink maintained throughout and the pressurizer safeties never challenged.',
    },
    // PWR-E17 — continuous rod withdrawal. Authored 2026-08-03 (#319 item 5). This one is the
    // direct BEFORE/AFTER for the #311 protection work, and it is worth having the pair:
    //   flag OFF (#311's own measurement): 114.8 % power held for ~17 s with NO TRIP, because
    //     the power-range high trip sits at 120 % and nothing else was watching.
    //   flag ON  (measured 2026-08-03, full stack, severity 0.5 = 3 steps/s):
    //     t+6.1 s  `opdt_approach` annunciates — 1.8 s of warning
    //     t+7.9 s  SCRAM, reason `opdt_margin low`, at 114.6 % power
    //   Same peak. The difference is that the plant STOPS there instead of riding it.
    //
    // THE ROD STOP NEVER ENGAGES, and that is the lesson rather than a defect. OPΔT's stop is
    // an INTERLOCK on `rod_start`/`rod_nudge` — it blocks the OPERATOR. A runaway is not an
    // operator, and `pwr_engine.js` refuses operator rod commands on the control bank outright
    // while the failure is active (`!(g.id === 'control_rods' && s._fail.rod_runaway.active)`).
    // So the control-grade defence is bypassed by construction and only the TRIP saves the core.
    // There is no startup-rate rod block on this plant (#572). At power, OPΔT is the whole defence.
    //
    // Step 2 has the operator try to insert AND EXPECT IT TO FAIL — that is PWR-E17 step 1 as
    // written, and the failed attempt is what teaches that this is not a control problem.
    // Step 3 carries an explicit scram for the usual layer reason: OPΔT is an M4 trip, so
    // `run_procedures` engine-direct has no RPS and would ride the transient.
    {
      id: 'pwr_rod_withdrawal', category: 'emergency', manual_ref: 'PWR-E17',
      title: 'Mode 1 emergency — continuous rod withdrawal',
      purpose: 'The control bank is withdrawing on its own and power is climbing. Try to insert against it, find that you cannot, and trip the reactor — the overpower protection is what actually stops this, not the rod controls.',
      from: 'hot_full_power',
      prereq: ['At-power operation.'],
      cautions: [
        'YOU CANNOT ROD YOUR WAY OUT OF THIS. A runaway ignores operator rod commands on the control bank outright — attempting Lower is a diagnostic, not a fix.',
        'The OPΔT ROD STOP will not save you either. It is an interlock on operator rod motion, and a runaway is not an operator. Only the trip stops it.',
        'Do not wait for the power-range high trip at 120 %. Measured, overpower ΔT trips first at about 114.6 %; without it this casualty rides above 114 % un-tripped.',
      ],
      steps: [
        { text: 'The bank starts withdrawing on its own. (Failures tab → inject Continuous Rod Withdrawal.) Watch STARTUP RATE go positive and power climb off 100 %.', control: '(observe rod position and power)', target: 'power climbing',
          cmd: { action: 'inject_failure', failure_id: 'continuous_rod_withdrawal', severity: 0.5 }, hold: 8,
          saw: { p: 'power_pct', op: '>', v: 104 } },
        { text: 'Try to insert against it — Reactor card → Control Bank → Lower, and hold. It will not work: the bank ignores you while the runaway is active. That failed attempt IS the diagnosis, and it tells you this is a protection problem, not a control problem.', control: 'Control Bank', target: 'insertion refused — rods keep going',
          note: 'The engine refuses operator rod commands on the control bank outright while this failure is active. Expect no response at all, not a slow one.',
          cmd: { action: 'rod_start', group_id: 'control', direction: -1 }, hold: 6,
          saw: { p: 'power_pct', op: '>', v: 108 } },
        { text: 'TRIP THE REACTOR. On the shipped plant overpower ΔT does it for you at about 114.6 % — you should be confirming a trip that has already happened, with the OPΔT approach alarm having come in a second or two before it. If power is still climbing, scram now.', control: 'SCRAM', target: 'power collapsing',
          note: 'Measured: OPDT APPROACH at t+6.1 s, scram at t+7.9 s on `opdt_margin low`. Without that protection the plant holds 114.8 % for ~17 s and never trips, because power-range high sits at 120 %.',
          cmd: { action: 'scram' }, hold: 60, acc: { p: 'power_pct', op: '<', v: 5 } },
        { text: 'Verify the rods went in. A runaway that also sticks on the scram is a different and much worse event — PWR-E18 — so confirm power is genuinely collapsing and not levelling off.', control: 'Control Bank', target: 'rods in, power collapsing',
          hold: 60, acc: { p: 'power_pct', op: '<', v: 1 } },
        obs('Stabilize on the heat sink: turbine off the grid, steam dump carrying decay heat, auxiliary feedwater holding steam generator level. This is Mode 3, Hot Standby — the post-trip response (PWR-T06) takes it from here.',
          { p: 'plant_mode', op: '~', v: 3, tol: 0.5 },
          'The rod withdrawal failure is still injected — clear it before attempting any restart, or the same thing happens on the way back up.',
          ['SCRAM', 'Control Bank', 'AFW']),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Runaway terminated by the reactor trip — overpower ΔT on the shipped plant — with the core undamaged and the plant stable in Mode 3, Hot Standby.',
    },
    // PWR-E06 — SGTR. Authored 2026-08-03 (#319 item 2), AFTER #322 was investigated and ruled.
    //
    // THIS PROCEDURE WAS BLOCKED FOR A DAY BECAUSE TWO OF ITS SIX STEPS TAUGHT THINGS THE PLANT
    // DOES NOT DO, and the fix was to the MANUAL, not the physics *(OWNER RULING, 2026-08-03:
    // "Declare")*. Measured, and now declared at `DESIGN_COMPANION.md` §8.26:
    //   · SG level does NOT rise. The leak is a primary-side mass sink with ΔP modulation;
    //     `leak_to_sg` names the ΔP dependence and routes nothing, and the SG level integrator
    //     is `(feedwater_flow − steam_out)` with no leak term. Measured: level held 67.98 %
    //     CONSTANT for four minutes with feed, AFW and steam flow all zero.
    //   · The MSIV does not change the secondary pressure trend — 134.6 psi open vs 134.0 shut.
    //     SG pressure is capped at Psat(Tavg), so it follows primary TEMPERATURE.
    // So this checklist diagnoses on the PRIMARY side only, which is what the plant actually
    // gives you. The reason it is not worth building the secondary side is scope, not fidelity:
    // one steam generator is modelled, so "which generator is leaking" — the whole point of the
    // level cue on a real plant — cannot be taught here at any fidelity.
    //
    // WHAT DOES WORK IS THE GOOD HALF, and it is the reason the procedure exists. The leak is
    // ΔP-scaled, so depressurizing toward the secondary SELF-LIMITS it. Measured full stack,
    // severity 0.5: dropping the Pressure SP took the primary 2223 → 1433 psi (15.33 → 9.88 MPa)
    // and break flow 0.0129 → 0.0062 — a 52 % cut. That is Tier A A3 (pressure follows
    // temperature; subcooling is the margin) under casualty conditions.
    //
    // Step 2 SCRAMS EXPLICITLY rather than waiting for the automatic trip. E06 step 1 says
    // "SCRAM if not automatic", so that is faithful — and it is also what makes the run
    // layer-robust: the RPS is M4, so `run_procedures` (engine-direct) would never trip on its
    // own. Same lesson as PWR-E23: an acceptance has to be a truth BOTH layers produce.
    {
      id: 'pwr_sgtr', category: 'emergency', manual_ref: 'PWR-E06',
      title: 'Mode 1 emergency — steam generator tube rupture',
      purpose: 'A primary-to-secondary leak through a ruptured tube. It outruns charging, so the plant trips itself. Diagnose it on the PRIMARY side, then depressurize toward secondary pressure — the leak is driven by the pressure difference, so closing that difference is what shuts it down.',
      from: 'hot_full_power',
      prereq: ['At-power operation.'],
      cautions: [
        'THE STEAM GENERATOR WILL NOT CONFIRM THIS FOR YOU. SG level does not rise and the MSIV does not change the secondary pressure trend — a declared departure (DESIGN_COMPANION §8.26), because this trainer models one steam generator and the level cue exists on a real plant to tell you WHICH one is leaking.',
        'Diagnose on the primary: inventory falling with charging saturated, pressurizer level driving through the trip, subcooling eroding.',
        'Depressurize with subcooling in hand. The leak stops when the primary reaches secondary pressure — but a primary taken below saturation is a different emergency.',
        'Unlike a seal leak (PWR-E23), this one IS pressure-modulated. That is the whole strategy: you terminate it from the control room by closing the ΔP.',
      ],
      steps: [
        { text: 'The rupture opens. (Failures tab → inject Steam Generator Tube Rupture.) Primary inventory starts leaving through the tube into the secondary — charging comes up to meet it and cannot.', control: '(observe inventory and charging)', target: 'inventory falling',
          note: 'Measured at this severity (#408 real flows): break flow starts near 145 gpm (3.2e-4 inventory-frac/s), well beyond the 60 gpm (1.33e-4) maximum the charging pump can make up.',
          cmd: { action: 'inject_failure', failure_id: 'sgtr', severity: 0.25 }, hold: 90,
          saw: { p: 'core_inventory_pct', op: '<', v: 100 } },
        { text: 'Trip the reactor. On the real plant the low pressurizer level trip does it for you as make-up loses the race — do not wait for it if pressure and level are already going.', control: 'SCRAM', target: 'power collapsing',
          cmd: { action: 'scram' }, hold: 60, acc: { p: 'power_pct', op: '<', v: 5 } },
        { text: 'Establish the heat sink. Main feed is gone with the trip — start auxiliary feedwater and keep the steam generator wet, or the primary has nowhere to put decay heat while you are working the leak.', control: 'AFW', target: 'AFW delivering',
          cmd: { action: 'set_afw', active: true }, hold: 60, acc: { p: 'afw_active', op: '>', v: 0 } },
        { text: 'Ensure high-pressure injection is in. Charging has already lost this race — HPI is what keeps the core covered while you work the leak, and it is the difference between a stabilized plant and a damaged one.', control: 'HPI/LPI', target: 'HPI injecting',
          note: 'On the shipped plant HPI actuates itself on low pressure. Confirming it is a real step, not a formality — engine-direct, without it, this casualty takes fuel temperature past 2192 °F (1200 °C).',
          cmd: { action: 'set_hpi', active: true }, hold: 60, acc: { p: 'hpi_active', op: '>', v: 0 } },
        { text: 'Confirm the diagnosis on the PRIMARY side — inventory down, pressurizer level low, subcooling shrinking. Do not go looking for it on the steam generator; on this plant the secondary tells you nothing.', control: 'Plant Pressure', target: 'primary-side signature',
          // #408 RE-POINTED (was leak_flow > 0.004): engine-direct the post-scram drain takes
          // the primary THROUGH secondary pressure (P 8.8 vs SG 8.1 with the heater-cut latch
          // holding the pzr restore off), so a break-flow acceptance there is a coin toss
          // around dP = 0 — while under the stack it reads 1.56e-4. The step's own text names
          // the confirmation: the PRIMARY-side signature. Inventory is that signature in both
          // layers (95.7 engine-direct / 96.9 stack, vs 100 healthy).
          hold: 60, acc: { p: 'core_inventory_pct', op: '<', v: 98 } },
        { text: 'Secure high-pressure injection. Check your criteria FIRST — subcooling in hand, heat sink established, the core covered — because this is the step that makes the next one possible: injection is holding the primary up at pressure, and while it runs the Pressure SP does nothing at all and the leak does not move. KEEP WATCHING SUBCOOLING after you secure -- the criteria are a standing condition, not a one-time check (PWR-E06 step 3a/3b). If the margin reaches zero, restore high-pressure injection before you finish the depressurization, and verify it on HPI FLOW rather than the HPI ACTUATED light: that light is the safety-injection signal, so it stays dark when YOU restart the pumps.', control: 'HPI/LPI', target: 'HPI secured',
          note: 'RE-MEASURED at the #408 real flows, and the reason this step exists CHANGED with them. On the compressed plant, injection out-pressurized the setpoint channel and the SP walk-down cut break flow by 0 % until HPI was secured. Real HPI (2.0e-4 frac/s) cannot do that: measured, the walk-down works with injection still in — but the plant then climbs through 101 % inventory at ten minutes and keeps filling toward solid, which challenges the PORV. That overfill is exactly what the SI-termination criteria in every real SGTR procedure exist to prevent, and it is now the measured reason for this step. Check the criteria first: subcooling in hand, heat sink on AFW, core covered.',
          cmd: { action: 'set_hpi', active: false }, hold: 60,
          acc: { p: 'hpi_active', op: '<', v: 1 } },
        { text: 'Now close the pressure difference. Walk the PRESSURE SP down toward secondary pressure — the leak is driven by primary-minus-secondary ΔP, so every psi you come down is break flow you do not lose.', control: 'Pressure SP', target: 'break flow falling',
          note: 'Measured at this severity with injection secured at the previous step (#408 real flows): closing the gap took primary 1774 -> 1452 psi (12.23 -> 10.01 MPa) and cut break flow 1.36e-4 -> 6.2e-5, a 54 % reduction. It holds near 6.1e-5 (27 gpm) with inventory RECOVERING on charging alone - 97 -> 99.6 % over ten minutes - and peak fuel 581 F (305 C) against the 2192 F (1200 C) guard.',
          cmd: { action: 'set_pressure_setpoint', mpa: 10.0 }, hold: 60,
          acc: { p: 'leak_flow', op: '<', v: 1.0e-4 } },   // #408 re-band: discriminates — 1.36e-4 before the walk-down, 6.2e-5 after (was < 0.005, which real flows never exceed)
        obs('Confirm the leak is throttled and the core is still covered. The plant is not fixed — it is stabilized, with the leak held down by the pressure you are holding. A real recovery continues into a cooldown on the intact loop.',
          { p: 'melted', op: '<', v: 1 },
          'The break flow will creep back up as the secondary blows down and the ΔP reopens. That is the physics, not a failure of the action — it is why a real SGTR ends in a cooldown rather than a hold.',
          ['Pressure SP', 'Plant Pressure']),
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor tripped, leak diagnosed on the primary side, and break flow cut by more than half by depressurizing toward the secondary — the ΔP strategy the procedure exists to teach.',
    },
    // PWR-E23 — the everyday leak. Authored 2026-08-03 (#319 item 3). This is the ONLY
    // abnormal procedure on the plant where nothing breaks: charging holds it indefinitely,
    // there is no trip, no ESF and no subcooling loss, and the whole lesson is that you have
    // to READ the board rather than react to it.
    //
    // `rcp_seal_leak` had NO test coverage of any kind before this — not a behaviour probe,
    // not a scenario, nothing. Every claim below was measured for the authoring.
    //
    // MEASURED full stack, `hot_full_power`, shipped lineup, severity 0.4 injected at t=120 s.
    // The manual's numbers are right in every particular, which is worth recording because it
    // is not the usual outcome of checking one:
    //   charging   0 -> 0.0417 and HOLDS, letdown steady at 0.0300
    //   pzr level  parks at 53.79-53.81 % — the manual says "around 52-54 %"
    //   subcooling 73.77 °F (40.99 °C), UNCHANGED from the pre-leak value
    //   inventory  settles 98.82 % — a standing deficit, not a descent
    //   no trip, power stays 100 %
    // ALARMS, measured against `.state` rather than presence (the `getAlarms()` trap):
    //   t+60 s   nothing active at all
    //   t+181 s  `charging_high` active — and it is the ONLY alarm that ever comes in
    //   PZR LVL LO (program - 20) and PZR LVL DEV LO never assert, exactly as the procedure warns
    //
    // Step 1 puts CVCS in AUTO explicitly — real procedure (confirm the lineup before you
    // judge a leak by how hard make-up is working).
    //
    // THE CHARGING CUE IS M4-DEPENDENT AND THE ACCEPTANCES HAD TO GIVE WAY TO THAT. I assumed
    // `set_cvcs_auto` being an ENGINE command would make the charging number layer-robust. It
    // does not: measured on the SAME leak (#408 real currency), charging settles at 9.4e-5
    // under the stack and 2.57e-5 engine-direct — apart because the `cvcs_makeup` M4 channel
    // (and its letdown lineup) is what actually drives make-up on the shipped plant. What IS
    // layer-robust is the OUTCOME: pzr level parks near 54 % and subcooling holds, in BOTH.
    // So the charging acceptance is only `> 1.5e-5` (make-up is running at all) and the tight
    // numbers live in the step notes. The #209 class — a gate certifying a lineup that does
    // not ship — is why this is written down rather than tuned until it passed.
    {
      id: 'pwr_seal_leak', category: 'emergency', manual_ref: 'PWR-E23',
      title: 'Mode 1 abnormal — reactor coolant pump seal leak',
      purpose: 'A small primary leak to containment. Charging makes it up and the plant stays at power — nothing forces your hand. Diagnose it from CHARGING FLOW, size it, and decide what to do on your own terms.',
      from: 'hot_full_power',
      prereq: ['At-power operation, CVCS available.'],
      cautions: [
        'PZR LVL LO does NOT come in. It sits 20 points below the programmed level and a held leak parks within a point or two of program — waiting for a level alarm means waiting all shift.',
        'PZR LVL DEV LO stays clear too. The deviation only opens when make-up STOPS holding, so its silence is information, not the absence of a problem.',
        'This leak is NOT pressure-modulated. Unlike an SGTR, depressurizing does nothing to it — you cannot terminate it from the control room.',
        'Rule out the impostors before believing the leak: isolated or throttled letdown, or a deliberate level-setpoint change, produce the same high-charging picture.',
      ],
      steps: [
        { text: 'Confirm the inventory lineup first: CVCS in AUTO, so charging is free to make up whatever is lost. You are about to judge a leak by how hard make-up is working — that only means anything if make-up is actually in control.', control: 'CVCS Inventory Control', target: 'CVCS in AUTO',
          cmd: { action: 'set_cvcs_auto', active: true }, hold: 30 },
        { text: 'The leak starts. (Failures tab → inject Reactor Coolant Pump Seal Leak.) Nothing dramatic happens — watch CHARGING FLOW rise and settle while LETDOWN stays where it was. That imbalance IS the leak.', control: 'CVCS Inventory Control', target: 'charging rises, letdown steady',
          note: 'Measured (#408 real flows): charging settles near 42 gpm against letdown’s 30 — the 12 gpm difference IS the leak. CHG FLOW HI (36 gpm) comes in a few minutes after the leak starts — it is the only alarm you will get.',
          cmd: { action: 'inject_failure', failure_id: 'rcp_seal_leak', severity: 0.4 }, hold: 300,
          acc: { p: 'charging_flow_actual', op: '>', v: 1.5e-5 } },   // #408 re-band: engine-direct settles 2.57e-5, full stack 9.4e-5 (the documented layer split); was > 0.005, which real charging (max 1.33e-4) never reaches
        { text: 'Now confirm the make-up is winning. Pressurizer level should sit a little BELOW program and hold there — stable, not falling. A level that is still descending means make-up is losing and this is no longer this procedure.', control: 'Pressurizer Heaters (PZR)', target: 'level stable just below program',
          hold: 300, acc: { p: 'pzr_level_pct', op: '~', v: 54, tol: 3 } },
        { text: 'Check subcooling. A leak this size costs you none of it — if subcooling is eroding, you have a bigger leak than a seal and you are heading for the loss-of-coolant response instead.', control: 'Plant Pressure', target: 'subcooling unchanged',
          hold: 120, acc: { p: 'subcooling_c', op: '>', v: 35 } },
        { text: 'Trend the charging demand at steady load. Flat means a stable leak you can plan a shutdown around; rising means it is growing and the decision gets made for you.', control: 'CVCS Inventory Control', target: 'charging flat',
          hold: 420, acc: { p: 'subcooling_c', op: '>', v: 35 } },
        obs('Confirm the plant is still where you left it: at power, no reactor trip, no safety injection, subcooling intact. The leak is identified and sized, and the shutdown decision is yours to make deliberately.',
          { p: 'scrammed', op: '<', v: 1 },
          'This is the acceptance the procedure asks for — a stable, alarm-quiet plant with a known leak, not a recovered casualty.',
          ['CVCS Inventory Control', 'Plant Pressure']),
      ],
      guard: { never_melted: true, never: [{ p: 'subcooling_c', op: '<', v: 5 }] },
      outcome: 'Leak identified from charging flow and trended flat, with the plant still at power — no trip, no ESF, and the decision to shut down made on the operator’s terms rather than forced.',
    },
    {
      id: 'pwr_tmi', category: 'accident', narrative: true, manual_ref: 'PWR-E08',
      title: 'Three Mile Island (1979) — an accident of information',
      purpose: 'The famous accident where an indicator said a valve was shut while it was stuck open — so the crew throttled the very injection that would have saved the core.',
      from: 'hot_full_power',
      steps: [
        obs('SETUP — Hot Full Power. Failures tab → Loss of Main Feedwater. The reactor trips; pressure rises and the Power-Operated Relief Valve (PORV) opens automatically (~2350 psi (16.2 MPa)).'),
        obs('Failures tab → PORV Stuck Open, then PORV Indicator Stuck Closed. The PORV is truly open but its indicator reads CLOSED — coolant leaks invisibly.'),
        obs('As coolant boils off, the Pressurizer (PZR) level RISES even as total inventory FALLS — the TMI trap that invites throttling High-Pressure Injection (HPI).'),
        obs('The truth-teller is SUBCOOLING on the Power & Reactivity card — it erodes toward zero. Trust it over the PORV indicator.'),
        obs('RECOVERY — PORV Block Valve → Isolate stops the leak (see procedure "Stuck-open relief valve"). Keep injection flowing; do not throttle HPI on a rising PZR level alone.'),
        obs('OUTCOME — isolate + inject: core stays covered (engine flagship recovery branch). Throttle injection as in 1979: uncovery and fuel damage (damage branch).'),
      ],
    },
  ];

  /* ---- PWR2 — THE SHIPPED PLANT'S OWN POOL (#244/#526, 2026-08-31) --------------------
   * Authored AGAINST PWR2 and measured on it (HR12: every number below is from a full-stack
   * ride on `RD.SimulationService` selectPlant('pwr2', …), 2026-08-31 — the ride record is
   * the #244 issue comment + TUNING_LOG). NOT a copy of the pwr pool: the two plants differ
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
   * The pwr pool above stays as-is — the retired-engine gates replay it. Chain: each entry
   * names `next`, so the finished-card handoff walks Mode 5 → full power → Mode 5. */
  var PWR2 = [
    {
      id: 'pwr_heatup', category: 'startup', manual_ref: 'PWR-N01', next: 'pwr_startup',
      title: 'Mode 5, Cold Shutdown → Mode 3, Hot Standby — plant heatup (pump heat)',
      purpose: 'Take the plant from Mode 5, Cold Shutdown to Mode 3, Hot Standby using the heat of the reactor coolant pumps alone. The reactor stays shut down the whole way. About 6½ plant-hours.',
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
        { text: 'Start the reactor coolant pumps.',
          why: 'In Cold Shutdown (Mode 5) the water is far below boiling and pressure is low. Residual Heat Removal (RHR) carries the fuel\'s small leftover heat, and both rod banks are fully in. A shut-down reactor makes almost no heat, but the pumps\' work ends up in the water as friction, enough to warm the whole plant. Real crews heat up this way, reactor never critical.',
          control: 'RCP ON/OFF', target: 'RCP FLOW above 90 %',
          predicts_alarms: ['subcooling_low'], aim: 'With the reactor kept shut down, the pumps are what heat the plant.',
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
                   ask: 'Check AVG COOLANT TEMPERATURE reads below 200 °F.',
                   label: 'AVG COOLANT TEMPERATURE below 200 °F' },
                 { p: 'pressure_mpa', op: '<', v: 4.995, hl_watch: ['Primary Pressure'],
                   overtaken: { p: 'pressure_mpa', op: '>=', v: 4.995, label: 'PRIMARY PRESSURE was already above 725 psi' },
                   ask: 'Check PRIMARY PRESSURE reads below 725 psi.',
                   label: 'PRIMARY PRESSURE below 725 psi' },
                 /* 1c IS THE ONE ROW THE STEP'S OWN ACTION MAKES FALSE: pressing ON lights ON and puts
                  * OFF out. On arrival it latches in the first broadcasts, before any press (MEASURED:
                  * see the step file's #823 record), and a latched row is never re-graded. `overtaken`
                  * covers the player who presses ON before it has latched: the row then stands down
                  * as overtaken (the pumps were started, so "they are stopped" no longer applies)
                  * instead of holding the step open for ever against a pump that is running. */
                 { p: 'rcp_running', op: '<', v: 1, hl_watch: ['RCP ON/OFF'],
                   overtaken: { p: 'rcp_running', op: '>=', v: 1, label: 'the pumps were started before OFF was read' },   /* AGENT-DRAFTED (#823) */
                   ask: 'Check OFF is lit on the RCP FLOW card.',
                   label: 'OFF lit on the RCP FLOW card: the pumps are stopped' },
                 { p: 'control_bank_steps', op: '<', v: 1, hl_watch: ['Control Rod Position', 'Shutdown Rod Position'],
                   ask: 'Check CONTROL ROD POSITION and SHUTDOWN ROD POSITION both read 0 of 627.',
                   label: 'CONTROL ROD POSITION 0 of 627' },
                 { cont: true, p: 'shutdown_bank_steps', op: '<', v: 1,
                   overtaken: { p: 'shutdown_bank_steps', op: '>=', v: 1, label: 'the shutdown bank was already out' },
                   label: 'SHUTDOWN ROD POSITION 0 of 627' },
                 { p: 'pump_flow_pct', op: '>', v: 90, hl: ['RCP — On'], hl_watch: ['RCP ON/OFF'],
                   ask: 'Press ON beside the reactor coolant pump, above RCP FLOW, and check RCP FLOW reads above 90 %.',
                   /* LAYMAN PASS 6 (2026-09-26, AGENT-DRAFTED) S-2: MEASURED on the chain with the
                    * cooldown's spray shut late (19 psia at the seam): Tavg 194 -> 203 degF, SUBCOOLING
                    * MARGIN 25.1 degF by old step 8 (step 7 since #823); the reviewer, at 17-18 psi, got
                    * the alarm. From 50 psia the same steps hold 83 degF; from 240 psia (the fixed
                    * cooldown) 198 degF. */
                   note: 'If PRIMARY PRESSURE reads under about 25 psi, the Low Subcooling Margin alarm can come in; step 8\'s heaters clear it.',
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
        { text: 'Withdraw the shutdown bank all the way out.',
        why: 'The shutdown bank never steers the reactor. It stays fully out while the plant runs, so a trip (SCRAM) drops it in and shuts the reactor down hard. The control bank and boron do the steering.',
          /* "about 9 plant-minutes" is MEASURED, not scaled (#668): 627 steps at the sourced
           * fast drive of 72 steps/min is 522.5 s = 8.7 min, verified on the engine at 71.99
           * steps/min. It read "about 10" against the pre-#668 drive's 595.4 s. */
          aim: 'The shutdown bank is the trip reserve: out first, and it stays out.',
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
                   ask: 'Press FAST on the ROD CONTROL card, then click WITHDRAW under SHUTDOWN once and check SHUTDOWN ROD POSITION starts counting up.',
                   /* THE LATCHED-TRIP LINE (2026-09-25, AGENT-DRAFTED, layman pass 5 S-1): a heatup
                    * entered from the cooldown's end found SCRAM still reading PRESS TO RESET, and
                    * WITHDRAW did nothing -- the rod drive refuses every move while the reactor trip
                    * is latched (pwr2_engine.js rodDriveDoor). The cooldown's 16d now resets it; this
                    * line is for a player who arrives any other way. */
                   note: 'If SCRAM reads SCRAMMED / PRESS TO RESET, press it once first. Click WITHDRAW only once; a second click stops the bank.',
                   wait_speed: 1, label: 'SHUTDOWN ROD POSITION counting up' },
                 { p: 'shutdown_bank_steps', op: '>=', v: 615,
                   hl_watch: ['Shutdown Rod Position'],
                   ask: 'Watch SHUTDOWN ROD POSITION count up to near 627 of 627.',
                   wait_speed: 60, label: 'SHUTDOWN ROD POSITION near 627 of 627' }],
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
        { text: 'Confirm the turbine is tripped.',
        why: 'The cold plant starts with the turbine tripped. A turbine taking any steam on pump heat would carry away the heat you are building up.',
          aim: 'A tripped turbine takes no steam, so pump heat stays in the plant.',
          wait_speed: 1, speed_text: true,
          note: 'Only read the TRIP lamp; do not press TRIP.',
          control: 'Turbine Load', target: 'TRIP lit, OUTPUT 0 MWe',
          hold: 10,
          accs: [{ p: 'turbine_tripped', op: '>', v: 0,
                   hl_watch: ['Turbine — Trip'],
                   ask: 'Check TRIP is lit on the TURBINE-GENERATOR card.',
                   label: 'TRIP lit' },
                 /* 4b (2026-09-25, phase 2): the OUTPUT tile draws Math.round(mwe_output) (pwr_board_wiring
                  * `imrppeh5hkb`), so "reads 0 MW" is every value under 0.5. */
                 { p: 'mwe_output', op: '<', v: 0.5,
                   hl_watch: ['Generator Output', 'Turbine Load'],
                   ask: 'Check OUTPUT reads 0 MW. If LOAD reads anything but 0, press UNLOAD.',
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
        { text: 'Put auxiliary feed in AUTO to hold steam generator level.',
        why: 'The steam generator is the boiler. Main feed needs a steam load to run, so the small aux feed pump carries it until about 1 % power. AUTO holds level near 33 %, letting water in only below 38 %.',
          control: 'AFW', target: 'AUX FEED WATER reads HOLDING',
          cmd: { action: 'set_afw', active: true, pump: 'mdafw' }, hold: 5,
          aim: 'Once the steam generator boils, its level falls; aux feed has to be holding it already.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'afw_pump_running', op: '>', v: 0,
                   /* HOLDING, not RUNNING (2026-12-09, MEASURED cold_shutdown + AUTO + 30 s: HOLDING,
                    * throttle 0 %, SG level 64.8 %): the pump runs and the 33 % hold keeps its valve
                    * shut. Graded on the pump (`afw_pump_running`), which both words mean. */
                   ask: 'Press AUTO on the AUX FEED WATER card and check the card reads HOLDING: the pump is running and the level hold keeps its valve shut until level falls.',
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
        { text: 'Confirm the steam dump is closed.',
        why: 'The steam dump sends steam to the condenser. Shut, the steam side bottles up the heat. DUMP SETPOINT already reads 1020 psi but does nothing until AUTO, pressed later once the steam side is hot.',
          aim: 'Steam the dump lets out is pump heat leaving the plant.',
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
                   ask: 'Check the STEAM DUMP card reads CLOSED with CLOSE lit. If AUTO or MAN is lit, press CLOSE.',
                   label: 'STEAM DUMP in MANUAL' },
                 { p: 'steam_dump_valve_pct', op: '<', v: 1,
                   hl_watch: ['Steam Dump Valve', 'Steam Dump Opening'],
                   ask: 'Check the % beside the STEAM DUMP valve on the diagram reads 0 %.',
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
        { text: 'Open the letdown orifices before the pressure climb shuts the residual heat removal (RHR) path.',
        why: 'Charging always pumps water in, so letdown must always let it out. Letdown now goes through RHR, which shuts itself at 600 psi during the climb. With the orifices shut, the plant would fill solid: water all the way up the pressurizer, no steam space left.',
          aim: 'Above 600 psi, the orifices are the only way water leaves the loop.',
          wait_speed: 1, speed_text: true,
          control: 'Letdown Orifices (CVCS)', target: 'A+B 7 % lit; LETDOWN reads above 0 gpm',
          cmd: { action: 'set_letdown_orifices', a: true, b: true }, hold: 10,
          /* ONE CHECK-OFF (#809 item 6, OWNER: "just have the one step for the A+B button (ie, keep
           * 7a and remove 7b). step 7b makes it seem like the user has to pres another button.").
           * The row grades the A+B 7 % LAMP's own test (`letdown_orifices_ab`, instructor layer:
           * not isolated, A open AND B open), so it still means both orifices — the A 3 % button
           * opens A alone and does not tick it. Replaces a head row on A plus a `cont` row on B. */
          accs: [
            { p: 'letdown_orifices_ab', op: '>', v: 0,
              ask: 'Press A+B 7 % on the LETDOWN card and check A+B 7 % is lit.',
              label: 'A+B 7 % lit',
              hl: ['Letdown — A+B 7%'], hl_watch: ['Letdown Orifices (CVCS)', 'Letdown Flow'] },
          ],
          /* The `target` says "LETDOWN reads above 0 gpm" and there was no ring on that number
           * — the vocabulary had no key for it until #744. The orifice card is the press. */
          /* #807 item 3 (OWNER: "the A+B 7% button should have the dashed line around it not the
           * whole card. the glowing line should be around the card"). */
          hl: ['Letdown — A+B 7%'], hl_watch: ['Letdown Orifices (CVCS)', 'Letdown Flow'] },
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
         * There is no standing conduction path out of the vessel in this model, so a still
         * isothermal plant has nothing to bleed. The prose below says what is true instead.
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
        { text: 'Put pressurizer spray in service before the heaters start the climb.',
        why: 'The pressurizer is half water, half steam and sets loop pressure: heaters boil water to raise it, spray condenses steam to lower it. Spray is the only brake on the climb the next step starts.',
          control: 'Pressurizer Spray (PZR)', target: 'AUTO lit under SPRAY',
          cmd: { action: 'set_spray', auto: true }, hold: 10,
          aim: 'A brake goes in service before the climb it has to stop.',
          wait_speed: 1, speed_text: true,
          note: 'Expect no change on the board yet.',
          accs: [{ p: 'spray_auto', op: '>', v: 0,
                   ask: 'Press AUTO under SPRAY on the PRESSURIZER (PZR) card and check AUTO is lit.',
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
        { text: 'Raise PRIMARY PRESSURE to the 665 psi accumulator window on the heaters.',
        why: 'SET PZR PRESSURE already reads 1700 psi, its lowest, so the heaters run full until near it. Pressure stops there because above 1972 psi emergency injection re-arms, and with the steam side cold it would fire on a healthy plant.',
          predicts_alarms: ['rhr_not_aligned', 'pzr_level_dev_high'], aim: 'The accumulator valve opens only between 665 and 1615 psi, so pressure comes up first.',
          control: 'Pressurizer Heaters (PZR)', target: 'AUTO lit under HEATER; PRIMARY PRESSURE climbing to 665 psi',
          cmd: { action: 'set_heater', auto: true }, hold: 3000, wait_hint: false,
          accs: [
            /* 9b's 600x is the rung the 30 s rule gave this step's `hold: 2700` before the split
             * (carried over); 9a is the press, 1x. */
            { p: 'heater_auto', op: '>', v: 0,
              ask: 'Press AUTO under HEATER on the PRESSURIZER (PZR) card and check AUTO is lit.',
              wait_speed: 1, label: 'AUTO lit under HEATER',
              hl: ['Pressurizer Heater — Auto'], hl_watch: ['Pressurizer Heaters (PZR)'] },
            { p: 'pressure_mpa', op: '>', v: 4.585,
              ask: 'Wait while PRIMARY PRESSURE climbs to 665 psi.',
              /* #809 item 7 (OWNER: "the description under this step is a bit too wordy"): the
               * start-pressure and climb-time sentence is cut; the clock drop and the two expected
               * alarms stay. MEASURED (typical / rewind_mid_heaters / pressure_sp_high, seed 42): Shutdown
               * Cooling Not In Service at 599 psi, Pressurizer Level Above Program at 700 psi, cleared by
               * step 12's entry. Each would otherwise read as a fault. */
              note: 'Expected alarms: Shutdown Cooling Not In Service and Pressurizer Level Above Program. At 665 psi the clock drops to 1×.',
              hl: [], hl_watch: ['Primary Pressure'],
              wait_speed: 600, label: 'PRIMARY PRESSURE at 665 psi, the accumulator window' },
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
           * still be a claim about what this step causes. */
          expect_alarms: ['rhr_not_aligned'],
          hl: ['Pressurizer Heater — Auto'], hl_watch: ['Pressurizer Heaters (PZR)', 'Primary Pressure'] },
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
         * And measured across the whole climb, not one accumulator alarm comes in: the only alarm
         * between 665 and 1615 psia is rhr_not_aligned at 591 psia, and the existing accum_aligned
         * row is the opposite polarity (it fires when the valve is OPEN below 1000 psi), so it can
         * never say the window is closing. The board cue is the CLOCK (#619 item 13 / #627): the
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
        { text: 'Open the accumulator valve while PRIMARY PRESSURE is inside its window.',
        why: 'The accumulators are borated-water tanks pushed by nitrogen at 665 psi. They fire if loop pressure falls below that, so they stay isolated while cold. Above 1615 psi the plant removes the valve\'s power.',
          aim: 'Open, the accumulators inject by themselves if loop pressure is lost.',
          wait_speed: 1, speed_text: true,
          note: 'The valve symbol sits just above the ACCUMULATORS tile, left of ECCS INJ FLOW. Above 1615 psi it locks. Missed it: press OFF under HEATER and MANUAL under SPRAY at 100 %, open the valve below 1615 psi, then put both back in AUTO.',
          control: 'Accumulator valve', target: 'ACCUMULATORS tile no longer reads ISOLATED',
          cmd: { action: 'open_accumulator_valve' }, hold: 10,
          accs: [{ p: 'accumulator_valve_open', op: '>', v: 0,
                   ask: 'Open the accumulator valve while PRIMARY PRESSURE reads 665 to 1615 psi, and check the ACCUMULATORS tile no longer reads ISOLATED.',
                   label: 'ACCUMULATORS tile no longer reads ISOLATED' }],
          hl: ['Accumulator valve'], hl_watch: ['Accumulators', 'Primary Pressure'] },
        /* THE TEMPERATURE IS IN THE LINE ITSELF *(OWNER, 2026-09-03, #619 item 15: "step 9 is
         * looking for a temperature that it does not specify")*. It was in `target` and in the
         * acceptance line, both of which render — but the numbered instruction, which is what a
         * player reads first, said only "watch Tavg". A step that waits on a number names it. */
        { text: 'Heat the plant to 542 °F on pump heat alone.',
        why: 'The pumps do the work: AVG COOLANT TEMPERATURE climbs and REACTOR POWER stays at zero. PRESSURIZER LEVEL rises as the water expands, to about 44 % near 280 °F, then level control lets the extra out and it falls back to about 25 % by 435 °F, its program for a plant this cool. STEAM PRESS climbs toward 1020 psi; the next step hands it to the steam dump.',
          predicts_alarms: ['pzr_pressure_lolo', 'pzr_pressure_low', 'turbine_trip'], aim: 'Hot Standby needs near-operating temperature; the pumps get there without the reactor.',
          /* 600x, NOT 3600x (OWNER RULING, 2026-10-14: "Change as you recommend", relations plan: heatup 11 capped at
           * 600x). 3600x was the rung the 30 s rule gave `hold: 40000`; at it the whole ride is about 5 s of wall and the
           * relation row below is over before it can be watched. MEASURED, routes harness at 600x, seed 42: the step is
           * 295.5 plant-min (29.6 s wall) typical, 282.0 (28.2 s) with Continue noticed 120 s late. */
          wait_speed: 600, speed_text: true,
          control: '(observe)', target: 'AVG COOLANT TEMPERATURE 542 °F or higher, REACTOR POWER still 0 %',
          wait_hint: false,   /* was `true`: the substep-format warp line below is the one speed line (workbench-f) */
          hold: 40000,
          saw: { p: 'tavg_c', op: '>', v: 150 },
          /* THE CHART THIS LEG IS LED BY (relations plan): Tavg and its margin, with PRIMARY PRESSURE and STEAM PRESS for
           * the reason the margin turns. 6 h is the 600x rung that holds the whole ride. Held from here to the leg's end. */
          trend: ['tavg', 'subcool', 'pressure', 'steam_p'], window: 21600,
          pair: ['tavg', 'subcool'],
          /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led, one
           * graded relation per leg; inbox/670_redesign/relations_plan.md): heatup closes in on saturation (Tier A,
           * subcooling is the margin). `moves` LATCHES and owes the whole 600 s window, so it cannot tick on entry.
           * Hard Rule 1: both channels grade the board INSTRUMENTS, and that moves the tick. MEASURED, routes harness,
           * per-broadcast trace of this step, 600 s windows, seed 42 typical:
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
                   ask: 'Watch SUBCOOLING MARGIN come off its 149 °F top and start to fall.',   /* review 2026-10-15: the tile pegs at 149 °F (83 degC, its scale top) until 205.5 plant-min in, every heatup route measured */
                   label: 'On the chart, AVG COOLANT TEMPERATURE climbs 5 °F within 10 plant-minutes while SUBCOOLING MARGIN falls 5 °F' },
                 { p: 'tavg_c', op: '>', v: 283,
                   hl_watch: ['Tavg'],
                   ask: 'Wait until AVG COOLANT TEMPERATURE reaches 542 °F. Do not move rods or change BORON.',
                   /* 2026-09-25, AGENT-DRAFTED (layman pass 5): MEASURED on the route gate's chain, seed
                    * 42, both heatups -- `pzr_pressure_lolo` (1800 psia, critical outside Modes 4-5)
                    * and `pzr_pressure_low` raise in this step at 1726 psia as the plant enters Mode 3
                    * with the pressure setpoint at its 1700 psi floor; the step ends at 1715 psia. */
                   note: 'Expected near the end: Pressurizer Pressure Very Low, Pressurizer Pressure Low and Turbine Trip / Low Steam Demand alarms. Very Low stays lit while PRIMARY PRESSURE is under its 1800 psi setpoint, even as pressure rises.',   // layman chain pass 2 S-8 (2026-10-15): read critical at 1711 psi rising; pzr_pressure_lolo setpoint 1800 psi (layers/control/pwr_control.js)
                   label: 'AVG COOLANT TEMPERATURE 542 °F or higher' }],
          /* ⚠ AND THE LONG RIDE DECLARES THE ONE THE RIDE ITSELF CAUSES (same 2026-09-14 ruling).
           * This is the leg's longest hold — 40,000 s — i.e. exactly where the player is at 600x.
           *
           * THE CAUSATION IS MEASURED (2026-09-20, the same sweep as step 9): `low_tavg` [warning]
           * goes clear -> active at t = 20350 s, inside this step's t = 3434 -> 43419 s window, and
           * re-arrives five times over the following 25 s. It is `low_tavg` twice over: the alarm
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
          /* SUBCOOLING MARGIN, NOT PRIMARY PRESSURE OR STEAM PRESS *(OWNER, 2026-11-03, #825: "step 10 has PRIMARY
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
        { text: 'Confirm letdown now leaves only through the orifices.',
        why: 'The RHR suction valve shut itself when PRIMARY PRESSURE passed 600 psi, an interlock. Letdown now leaves only through the orifices, about 11 gpm here. Zero means water in and nothing out.',
          aim: 'Charging keeps pumping in; with no letdown the pressurizer fills solid.',
          wait_speed: 1, speed_text: true,
          accs: [
            { p: 'rhr_active', op: '<', v: 1,
              ask: 'Check ISOLATE is lit on the RHR card.',
              label: 'ISOLATE lit on the RHR card (the suction valve shut itself)' },
            { p: 'letdown_flow_actual', op: '>', v: 0,
              ask: 'Check LETDOWN reads above 0 gpm.',
              label: 'LETDOWN above 0 gpm' },
          ],
          /* A VERIFY STEP HAS NOTHING TO PRESS, SO IT PULSES NOTHING (#744 template pass). Both
           * cards were in `hl`, the "act on this" list, on a step whose whole content is two
           * readings — and whose `note` says to press A+B 7 % only IF letdown reads zero, which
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
        { text: 'Hand STEAM PRESS to the steam dump to hold.',
        why: 'The plant now makes more heat than it needs, and the dump sends the excess to the condenser. Without it the ATMOS DUMP vents steam to the sky. Real plants hold pressure this way whenever the turbine is off.',
          control: 'Steam Dump', target: 'AUTO lit on the STEAM DUMP card, status reading STM PRESS',
          cmd: { action: 'set_steam_dump', mode: 'auto' }, hold: 10,
          aim: 'Something has to hold STEAM PRESS, or the ATMOS DUMP vents steam to the sky.',
          wait_speed: 1, speed_text: true,
          /* 13a (OWNER RULING, 2026-09-25, selected "Both A and B" — option text, not his words): the
           * DUMP SETPOINT box is checked BEFORE AUTO. Measured on one plant (cooldown walkthrough,
           * then this one, seed 42): the cooldown walks the box down to 1.36 MPa (197 psi), and
           * AUTO against it opened the dump to 100 %, STEAM PRESS fell from 1022 psi and safety
           * injection tripped the reactor on low steam pressure during step 14. Same band as
           * `pwr_startup` 3b: 7.0327 +- 0.0034 MPa, every value the whole-psi box draws as 1020. */
          accs: [{ p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034,
                   hl: ['Dump Setpoint'], hl_watch: ['SG Pressure'],   // active only when the box needs setting (#809 quality pass)
                   ask: 'Check DUMP SETPOINT reads 1020 psi. If it does not, set it to 1020 psi.',
                   label: 'DUMP SETPOINT reads 1020 psi' },
                 { p: 'steam_dump_auto', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   ask: 'Press AUTO on the STEAM DUMP card and check AUTO is lit.',
                   label: 'AUTO lit on the STEAM DUMP card' }],
          /* THE BUTTON, NOT TWO NAMES FOR THE CARD (#744 template pass). 'Steam Dump' and
           * 'Dump SP' both resolve to `imrop5ouw7h` — the same two-labels-one-ring defect as the
           * VERIFY step earlier in this leg, here on the step that finally presses AUTO. The
           * status readout goes in the watch list because the step's own `target` names it
           * ("status reading PRESS") and it is the board's evidence the mode took. */
          hl: ['Steam Dump — Auto'],
          hl_watch: ['Steam Dump', 'Steam Dump Status', 'SG Pressure', 'Dump Setpoint'] },
        { text: 'Bring PRIMARY PRESSURE up to normal operating pressure.',
        why: 'Crossing 1972 psi re-arms emergency injection. It is safe now: STEAM PRESS sits near 1020 psi, far above the 328 psi that would trigger it. That is why this waited for the heatup.',
          aim: 'With the steam side hot, passing 1972 psi will not fire emergency injection.',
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
          accs: [{ p: 'pressure_setpoint', op: '~', v: 15.40976, tol: 0.00344,
                   ask: 'Set SET PZR PRESSURE to 2235 psi.',
                   label: 'SET PZR PRESSURE reads 2235 psi', wait_speed: 1,
                   hl: ['Pressure SP'], hl_watch: [] },
                 { p: 'pressure_mpa', op: '>', v: 15.1719,
                   ask: 'Wait for PRIMARY PRESSURE to read above 2200 psi.',
                   label: 'PRIMARY PRESSURE above 2200 psi', wait_speed: 600,
                   hl: [], hl_watch: ['Primary Pressure'] }],
          /* 'Primary Pressure' is an INDICATION and belongs in the steady list (#744 template
           * pass) — the sibling first-stage step in this same leg already has it that way, and
           * the two now agree. Only SET PZR PRESSURE is pressed. */
          hl: ['Pressure SP'], hl_watch: ['Primary Pressure'] },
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
        { text: 'Confirm Hot Standby.',
        why: 'Hot Standby (Mode 3) is hot and at pressure, reactor shut down. STEAM PRESS near 1020 psi with the ATMOS DUMP shut means the steam dump, not the sky, carries the heat.',
          aim: 'This catches a pressure that never came up or steam venting to the sky.',
          /* THE MODE CONFIRMATION WAS A DEAD FIELD (#739, 2026-09-13). This step carried BOTH an
           * `acc` and an `accs`, and `instructor_layer.js` `_gradeStep` is
           * `if (st.accs && st.accs.length) {...} else if (st.acc) {...}` — the `accs` branch wins,
           * so the heatup leg's ONLY Mode 3, Hot Standby confirmation never graded and the step
           * ticked on the atmospheric dump valve and steam pressure alone.
           * FOLDED, not taught to the grader. Swept all five pools when the decision was taken (248 steps, 34 of them `accs`; 36 after this
           * change converted `pwr_cooldown` 7 and 10 from `acc`):
           * this was the ONLY step carrying both, so making `_gradeStep` honour both would change
           * the live grading of exactly one step while widening a schema whose own header says
           * "When `accs` is present it REPLACES `acc` (author one or the other)". The data fix is
           * local and the schema stays one-form; the class of defect is closed instead by
           * `run_checklist_pwr2` §2v, which now reddens on ANY step authoring both. */
          /* THREE BOARD CHECKS REPLACE "Plant in Mode 3, Hot Standby" (2026-09-25, phase 2; the
           * `plant_mode ~ 3` row is retired as `02` step 17 retired `plant_mode ~ 1`). 15a and 15b are
           * the SAME bands `pwr_startup` step 1 grades — 285.83 +- 1.66 degC and 15.41 +- 0.244 MPa,
           * every value the whole-number tiles draw as 544 to 549 °F and 2200 to 2270 psi — because
           * this step's end state is exactly that leg's start state: a player who ticks one ticks
           * the other. A single-value band ("reads 547 °F", 546.5-547.5) would sit 0.2 °F inside
           * its edge (measured 547.2-547.3 °F) and PRIMARY PRESSURE enters this step at 2229 psi
           * and rides 2229-2242 psi, never on 2235. */
          wait_speed: 1, speed_text: true,
          accs: [
            { p: 'tavg_c', op: '~', v: 285.83, tol: 1.66,
              ask: 'Check AVG COOLANT TEMPERATURE reads 544 to 549 °F.',
              label: 'AVG COOLANT TEMPERATURE 544 to 549 °F' },
            /* 15b's inline recovery. Since #809 14a holds the box at 2235 psi, so both measured
             * routes arrive inside the band and 15b is met on entry (2232.4 psi typical, 2228.8 psi
             * pressure_sp_high; re-measured 2026-09-27). The recovery is for a player who retypes
             * the box AFTER 14a ticks — then setting it back to 2235 psi is the real way out. */
            { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.244,
              ask: 'Check PRIMARY PRESSURE reads 2200 to 2270 psi. If it does not, set SET PZR PRESSURE to 2235 psi.',
              label: 'PRIMARY PRESSURE 2200 to 2270 psi' },
            { p: 'adv_valve_pct', op: '<', v: 1,
              ask: 'Check ATMOS DUMP reads 0 %.',
              label: 'ATMOS DUMP 0 %' },
            { p: 'steam_pressure_mpa', op: '~', v: 7.03, tol: 0.15,
              ask: 'Check STEAM PRESS reads near 1020 psi.',
              label: 'STEAM PRESS near 1020 psi' },
          ],
          /* The step line names CONTROL ROD POSITION as the third thing to read — "still 0", the
           * leg's whole claim that the pumps did the heating — and it was the one named tile with
           * no ring on it (#744 template pass). */
          /* #807: CONTROL ROD POSITION moved to step 16 with its row; 15d reads the ATMOS DUMP card. */
          hl_watch: ['Tavg', 'Primary Pressure', 'SG Pressure', 'ADV'] },
        /* HISTORY — SUPERSEDED 2026-09-24 by the board-graded rows below (the step no longer grades
         * `reactivity_pcm`; it grades SOURCE RANGE and STARTUP RATE). Kept for the #718 sweep.
         * #718 — THE DONE-WHEN NAMED A TAB, NOT A TILE. `acc` graded `reactivity_pcm`, and
         * `fmtPredicate` renders its own "When Net reactivity < -300 pcm" line under this step
         * from PRED_DISPLAY — there is no board tile for it (`ui/app.js:3939` labels it plainly,
         * correctly, and off-board) and the step text names two OTHER gauges instead, so a
         * player had no pointer to where the graded number actually lives. Swept the rest of the
         * pwr2 pool's `acc`/`accs`/`precond` params for the same shape (33 unique fields):
         * `plant_mode` already carries its own live-value note (`modeLiveNote`, #653 defect 4)
         * and every other one names a tile on the board. This is the only other case. */
        obs('Confirm the reactor stayed shut down.',
          null,
          /* HISTORY — SUPERSEDED 2026-09-24 (the regrade below): no `pcm` line is drawn on this step now.
           * THE DONE-WHEN LINE ON THIS STEP WAS THE ONLY `pcm` IN EITHER LEG, AND IT WAS NEVER
           * DEFINED (#653 S-9, 2026-09-15 layman playtest). The line itself is rendered by
           * `PRED_DISPLAY` in ui/app.js from `acc.p` — not authorable here — so the NOTE defines
           * the unit and says where the same fact shows on the board. The ACCEPTANCE IS
           * DELIBERATELY UNTOUCHED: the owner has separately asked for this step to grade on
           * SOURCE RANGE and STARTUP RATE instead of a physics quantity, and that is a grading
           * change owing its own measurement, not a wording fix.
           * (2026-09-24, wt-heatup: the done-when is now the row's own `label`, so it IS authorable;
           * the note moved onto the row with the step's action. Grading was regraded the same day, below.) */
          null, null,
          'No gauge reads how shut down a reactor is. The signs are SOURCE RANGE steady at background and STARTUP RATE at zero. With the control bank in and cold boron, the core is far from critical.',
          null, ['Source Range', 'Startup Rate', 'Control Rod Position', 'Boron Status'],
          /* REGRADED ON THE BOARD (OWNER RULING, 2026-09-24, selected "Grade board readings": "Grade
           * SOURCE RANGE and STARTUP RATE after a measurement pass, so the check-off matches what the
           * step tells them to read."). NET REACTIVITY < −300 pcm was true_state and ticked on ANY
           * shut-down plant — including one being diluted toward critical (−3254 pcm at +5 min).
           * Both rows grade the INSTRUMENT the tile draws (`source_range`, `startup_rate`).
           * MEASURED, the live runtime (run_walkthrough_routes machinery), step 16 held open 60 min:
           *   SOURCE RANGE instrument at 168 cps true wanders 147-194 cps (±13 %); STARTUP RATE
           *   −0.013 to +0.012 on a still plant — so `~ 0 ± 0.025` (every value toFixed(2) draws
           *   −0.02..+0.02) never flickers, and the rate row CANNOT see a slow approach: it read
           *   +0.004 to +0.009 through a dilution and a slow rod pull. The SR `steady` row is the
           *   discriminator; its window sets the dwell. Offline sweep of W 300/600/900 × v 1-3 %:
           *   W 300 ticked every approach case (up to 194 of 327 samples); W 600 v 1.2 % none.
           *   With the rows as built: player route seeds 42/7 and a replay-dwell route complete at
           *   10.1 min (the window). Approaching cases, 60 min, never tick: dilution 918 -> 719 ppm
           *   (seeds 42/7/123, SR 168 -> 310 cps, ρ −3400 -> −1840 pcm); rods out 210 + dilution to
           *   600 ppm (ρ −678 pcm at 60 min, SR 837 cps); a SLOW 200-step pull ticks only 5.9 min
           *   after the rods stop. INJECTION: the SR row removed, or the old −300 pcm row, and the
           *   dilution case completes in 0.1 min.
           * `hold` 720 -> 1200 (2026-09-25, workbench-j): the FIXED REPLAY samples the bag ONCE, at
           * `hold`'s end, and the LIVE runtime re-grades every ~5 s — a discrepancy this step's own
           * design note above already flags for the rate row but did not check for this one. MEASURED
           * on the live checklist runtime (`run_walkthrough_routes --job=pwr_heatup:typical`,
           * WR_SEED 1-30): the row never once failed to tick — 24 of 30 seeds tick within 8 s of the
           * 600 s window closing (10.13 plant-min), the rest at 10.48-11.82 min, one outlier (seed 8)
           * at 12.82 min (769 s, 169 s past the window). A PLAYER is never stuck; the tracked flake
           * (BASELINES, 2 of 11 REPLAY seeds failing at exactly `hold`=720 s with 1.51-2.00 % drift)
           * was the fixed replay sampling a single noisy instant, not a plant defect. 1200 s clears
           * the worst seed measured by 431 s (56 %) with the window's own margin unchanged.
           * SUPERSEDED on merge (2026-09-26, exp/807int + workbench 38b8049a): #807 item 5 re-graded the
           * row to a 90 s window at 8 % (below), measured by its own pass; `hold` follows the WINDOW, so
           * the 600 s-window arithmetic above no longer applies and #807's hold 120 stands. */
          { hold: 60, wait_hint: false,   /* the replay must see the 30 s window full: 2x (#809; was 120 for 90 s) */
            aim: 'The startup that follows assumes a core a long way from critical.',
            wait_speed: 10, speed_text: true,
            note: 'Steady means not climbing for about half a plant-minute. If it climbs, stop and find what moved.',
            /* #807 item 5 (OWNER: "make the read source range counts steady checkoff looser so it
             * checks off quickly instead of waiting 10 plant minutes"). 600 s / 1.2 % -> 90 s / 8 %.
             * MEASURED from this step's own arrival (states saved off the typical route, seeds 42/7/123):
             * met at 1.50 / 1.52 / 1.60-1.70 plant-min at 1x / 10x / 60x, and NO un-tick in 30 plant-min
             * held at any of the three speeds. 60 s / 2 % met at 1.0 min but un-ticked 9-17 times in 30 min
             * at 10x (drift noise up to 4.5 % on this 168 cps count) — a Continue that flashes for a player
             * who waits; 60 s / 8 % still un-ticked once at 60x. THE SHORT WINDOW CANNOT SEE A SLOW APPROACH, and no
             * tolerance fixes that: a 918 -> 719 ppm dilution started here moves SOURCE RANGE only
             * 168 -> 174 cps in 4 min, and a 60 s window ticks it at 1.0-2.3 min even at 0.2 %; a
             * one-step-per-6-s pull ticks at 1.0-1.7 min. So the two things that CAN add reactivity
             * to this plant are read directly instead, 16c and 16d, which is what the Background
             * already names ("With the control bank in and boron at the cold concentration"). */
            /* #809 item 9 (OWNER: "takes a while to read source range counts steady. lets widen what it
             * determines is steady so it checks off sooner"). 90 s / 8 % -> 30 s / 12 %. The WINDOW is
             * the minimum dwell (instructor_layer `gradeSteady`: the row cannot hold until the window
             * is covered), so the window is the knob that sets the time; the tolerance is widened so
             * the shorter window's noisier half-means cannot flash the row.
             * MEASURED from this step's arrival on the typical route (seeds 42/7/123, 30 plant-min held,
             * nothing moving): tick at 30.2 / 31 / 36 s at 1x / 10x / 60x (was 90.4 / 94 / 114 s), zero
             * un-ticks at any speed. 30 s / 8 % un-ticked 0-3 times at 60x, so 12 % sits 1.5x above the
             * last tolerance that flashed; 15 s windows un-ticked 3-44 times at 60x below 15 %.
             * WHAT IT GIVES UP (measured, 10x, bank pulled 400 steps at FAST 40 s after entry): the old
             * row went unmet for ~4 min (181-421 s) of the climb, this one for ~1.5 min (331-421 s, SOURCE
             * RANGE 517 -> 883 cps). Neither sees an unattended dilution (-0.05 ppm/s: 168 -> 201 cps in
             * 30 min) or a 200-step pull (168 -> 247 cps) at ANY window swept (15-90 s, 8-20 %). The step
             * still cannot complete on any of them: 16b, 16c and 16d hold it (23 injected runs, none
             * completed while rods were out or boron was moving). */
            accs: [{ p: 'sr_counts_cps', op: 'steady', v: 0.12, window: 30,
                     ask: 'Check SOURCE RANGE counts read steady.',
                     label: 'SOURCE RANGE steady' },
                   { p: 'startup_rate_dpm', op: '~', v: 0, tol: 0.025,   /* −0.025 to +0.025: every value the tile's toFixed(2) draws as −0.02 to +0.02 */
                     ask: 'Check STARTUP RATE reads −0.02 to +0.02.',
                     label: 'STARTUP RATE −0.02 to +0.02' },
                   { p: 'control_bank_steps', op: '~', v: 0, tol: 0.5,   /* moved from 15c (#807); `~` RE-GRADES, a `<` row latches on entry and cannot see a pull made during the step (measured: a 200-step pull completed the step at 5.1 min) */
                     ask: 'Check CONTROL ROD POSITION reads 0.',
                     label: 'CONTROL ROD POSITION 0' },
                   { p: 'boron_status_hold', op: '~', v: 1, tol: 0.5,   /* the tile's own HOLD test (instructor_layer); `~` so a dilution started during the step un-ticks it (a `>` row latched on entry and the step completed at 1.1-1.8 min mid-dilution) */
                     ask: 'Check BORON STATUS reads HOLD.',
                     label: 'BORON STATUS HOLD' }] }),
        /* #685 — THIS STEP GLOWED NOTHING. No `control` and no `hl`, on a "verify the
         * indication" step whose whole content is one gauge: one of four such steps measured in
         * the shipped pool. The two rod/boron labels are in the WATCH list, not the press list —
         * the step asks the player to act on neither, only to know where to look if the number
         * is not zero. 'Reactor Power' was added to the board vocabulary in the same change. */
        obs('Confirm the heatup made no fission power.',
          null, null, null,
          'Zero power is the point of a pump-heat heatup. Power above 0 % means something pulled the control bank or diluted the boron.',
          null, ['Reactor Power', 'Control Bank', 'Boron'],
          { aim: 'Any power means a chain reaction, not the pumps, did the heating.',
            wait_speed: 1, speed_text: true,
            note: 'If not, stop and find what moved: the control bank or BORON.',
            accs: [{ p: 'power_pct', op: '<', v: 1,
                     ask: 'Check REACTOR POWER reads 0.0 %.',
                     label: 'REACTOR POWER below 1 %' }] }),
      ],
      guard: {
        never_melted: true,
        never: [
          { p: 'fuel_temp_c', op: '>=', v: 1200 },
          { p: 'reactivity_pcm', op: '>', v: 0 },
          { p: 'power_pct', op: '>', v: 1 },
        ],
      },
      outcome: 'Plant at Mode 3, Hot Standby: hot, at pressure, reactor shut down, control bank never moved. Boron is still at the cold concentration near 938 ppm; the startup walkthrough begins by diluting it.',
    },
    {
      id: 'pwr_startup', category: 'startup', manual_ref: 'PWR-T03', next: 'pwr_raise_power',
      clear_1m: true,   // a new startup is a new 1/M plot (layman pass 8 S-1, 2026-09-26)
      title: 'Mode 3, Hot Standby → Mode 1, At Power — startup to power',
      purpose: 'Start the reactor from Mode 3, Hot Standby: make it critical, bring power up past 5 % into Mode 1, At Power, and put the turbine on line. About 2 to 2½ plant-hours.',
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
        { text: 'Verify the plant is in Hot Standby (Mode 3).',
        why: 'In Hot Standby (Mode 3) the plant is at operating temperature and pressure with the reactor shut down: pumps running, shutdown rods fully out.',
          predicts_alarms: ['turbine_trip'],
          past: { p: 'power_pct', op: '>', v: 1 },
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'tavg_c', op: '~', v: 285.83, tol: 1.66,
                   ask: 'Check AVG COOLANT TEMPERATURE reads 544 to 549 °F.',
                   label: 'AVG COOLANT TEMPERATURE 544 to 549 °F' },
                 { p: 'pressure_mpa', op: '~', v: 15.41, tol: 0.244,
                   ask: 'Check PRIMARY PRESSURE reads 2200 to 2270 psi.',
                   label: 'PRIMARY PRESSURE 2200 to 2270 psi' },
                 { p: 'pump_flow_pct', op: '>=', v: 89.5,
                   ask: 'Check RCP FLOW reads about 100 %.',   /* OWNER RULING 2026-09-25 "A" (#653 layman pass 5 S-8): the tile prints a percent, not ON */
                   label: 'RCP FLOW 90 % or more: the pumps are running' },
                 { p: 'startup_rate_dpm', op: '~', v: 0, tol: 0.025,   /* −0.025 to +0.025: every value toFixed(2) draws as −0.02 to +0.02 */
                   ask: 'Check STARTUP RATE reads 0.00 DPM.',
                   label: 'STARTUP RATE −0.02 to +0.02' },
                 /* 1e (2026-09-27-develop-a): shutdown banks verified out before the control bank moves —
                  * NRC HRTD Westinghouse Technology Manual §19 App. 19-1 C.7 (ML11223A342), "Verify all
                  * shutdown banks are fully withdrawn within 15 minutes of withdrawing control banks." */
                 { p: 'shutdown_bank_steps', op: '>=', v: 626.5,
                   ask: 'Check SHUTDOWN ROD POSITION reads 627 of 627.',
                   label: 'SHUTDOWN ROD POSITION 627 of 627' }],
          note: 'The Turbine Trip / Low Steam Demand alarm is expected.',   /* OWNER RULING 2026-09-25 "A" (#653 layman pass 5 S-2) */
          hl_watch: ['Startup Rate', 'Tavg', 'Primary Pressure', 'Reactor Coolant Pumps (RCP)', 'Boron Concentration'] },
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
        { text: 'Set boron to the estimated critical concentration, 920 ppm.',
        why: 'Boron absorbs neutrons, so its concentration decides where the rods are when the reactor goes critical. At 920 ppm that is near step 492 of 627, with the last group of rods part-way up and plenty left above the core for a trip. Too little boron and the reactor goes critical with the rods still deep. Boron is slow and sets the starting point; rods are fast and do the fine work. Real crews never add reactivity two ways at once: the rods stay still while boron moves.',
          aim: 'The boron decides how far out the rods are when the reactor goes critical.',
          note: 'From the Mode 5 to Mode 3 walkthrough this is a dilution from 938 ppm, about 35 plant-minutes. Started from the menu it is a boration from 719 ppm, about 70.',   /* MEASURED 2026-12-10, routes harness: chain 34.3-34.6 plant-min (six seeds), menu 70.0-70.2 */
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
          accs: [{ p: 'boron_auto_on', op: '>', v: 0,
                   hl: ['Boron ON'],
                   ask: 'Check ON is lit on the BORON card. If not, press ON.',
                   label: 'ON is lit on the BORON card' },
                 { p: 'boron_target_ppm', op: '~', v: 920, tol: 0.5,   /* 919.5-920.5: the box draws whole ppm */
                   hl: ['Boron Target'],
                   ask: 'Set the boron target to 920 ppm: type it in the BORON card\'s 0-2500 ppm box and press Enter.',
                   label: 'BORON target reads 920 ppm' },
                 { p: 'boron_ppm', op: '~', v: 920, tol: 10.49,   /* 910 to 930 as the whole-ppm tile draws it (owner "B", 2026-09-26: tightened from 679-759 so step 5 starts after the dilution, #653 pass 7 S-2) */
                   hl_watch: ['Boron Concentration'],
                   ask: 'Wait for BORON CHEM to read 910 to 930 ppm.',
                   label: 'BORON CHEM 910 to 930 ppm' },
                 /* AND THE DILUTION HAS FINISHED ARRIVING (#807 review, 2026-09-26). The makeup path
                  * holds the dose for minutes: on the chained plant the tile crosses 729 with ~8-10 ppm
                  * still in the VCT / charging line, which kept falling through the 1/M approach. The
                  * board says so — BORON STATUS reads MIXING until < 1 ppm is left to arrive — and
                  * this is that word's own test (instructor_layer `boron_status_hold`). From the Hot
                  * Standby preset nothing is in transit and it reads HOLD on arrival. */
                 { p: 'boron_status_hold', op: '~', v: 1, tol: 0.5,
                   hl_watch: ['Boron Status'],
                   ask: 'Wait for BORON STATUS to read HOLD.',
                   label: 'BORON STATUS reads HOLD' }],
          hl: ['Boron ON', 'Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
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
        { text: 'Line up the steam generator (SG) before taking the reactor critical.',
        why: 'In AUTO the steam dump holds steam pressure at 1020 psi, where water boils at 547 °F, so the reactor water holds at 547 °F. Auxiliary feed replaces the water boiled off, up to about 1 % power; main feed takes over there.',
          aim: 'Once the reactor makes power, its heat has to leave through the steam generator.',
          control: 'AFW', target: 'AUX FEED WATER reads RUNNING or HOLDING; STEAM DUMP AUTO lit, DUMP SETPOINT 1020 psi',
          hold: 5,
          wait_speed: 1, speed_text: true,
          /* #808: 3a grades AUX FEED, not main feed — Mode 3 runs on the motor-driven aux feed pump,
           * main feed secured (the Hot Standby preset boots so; the heatup's step 4 starts it; step 5 before the #823 fold). */
          accs: [{ p: 'afw_pump_running', op: '>', v: 0,
                   hl: ['AFW — Auto'], hl_watch: ['SG Level'],
                   ask: 'Check the AUX FEED WATER card reads RUNNING (feeding) or HOLDING (pump running, valve shut by the level hold). If not, press AUTO on that card.',
                   label: 'AUX FEED WATER reads RUNNING or HOLDING' },
                 { p: 'steam_dump_auto', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Dump Setpoint', 'SG Pressure'],
                   ask: 'Check STEAM DUMP AUTO is lit and DUMP SETPOINT reads 1020 psi. If AUTO is not lit, press AUTO.',
                   label: 'STEAM DUMP AUTO lit' },
                 { cont: true, p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034,
                   label: 'DUMP SETPOINT reads 1020 psi' }],
          /* THE RING STAYS BECAUSE THE PRESS IS REAL, AND IT HAS TO SAY SO (#653 S-3b). The step is
           * graded on the LAMP, not on a command — a player who arrives with SG FEED already in
           * AUTO does nothing and the step self-ticks — so nothing in the step declares a press,
           * and since the 2026-09-15 ring ruling `ui/app.js` will not pulse a step that does not.
           * This one genuinely asks ("If it does not, press AUTO"), so it declares it. */
          press_expected: true,
          hl: ['AFW — Auto', 'Steam Dump — Auto'], hl_watch: ['SG Level', 'SG Pressure', 'Dump Setpoint'] },
        /* THE INDICATION IS NAMED, AND SO IS ITS NOTATION *(OWNER, 2026-09-03, #619 item 19:
         * "It never says to look at the SOURCE RANGE indication for counts… SOURCE RANGE says
         * 7.0e2 but step says 700. a layman wont know this is equivalent")*. The counts are the
         * whole reactivity indication on this leg and no step said where to read them. The
         * meter is a LOG channel and prints its exponent (ui/app.js logSer), which is
         * prototypical and stays — so the checklist states the equivalence once, here, at the
         * first count target, and the per-step targets carry it in the always-visible line. */
        { text: 'Take the 1/M baseline point before any rod moves.',
        why: '1/M divides the starting SOURCE RANGE count by the current one. As counts climb it falls toward zero, and where the line would cross zero is the critical rod position. The panel fits the last three points.',
          aim: 'Every later 1/M value divides this count by a new one.',
          control: '1/M Plot', target: 'point 1 plotted',
          accs: [{ cmd: 'plot_1m_point',
                   ask: 'Press 1/M PLOT on the ROD CONTROL card, then press Plot point.',
                   note: 'Close the 1/M PLOT window with its ✕ between points: it hides STEAM GENERATOR LEVEL and pause.',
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
        { text: 'Take the second 1/M point, after the first rod pull.',
        why: 'Only SOURCE RANGE counts show how close a shut-down core is to critical; rod position does not. The first two points usually predict critical too high, because rods near the bottom of the core are worth little per step.',
          aim: 'The second point gives the plot its first prediction of critical.',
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
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 383, speed: 'normal' }, hold: 900,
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
           * the rods start moving (`cmd_seen`). MED is 48 steps a plant-minute (ROD_SPEEDS), so at
           * 10× the bank moves 8 steps a wall-second; the narrowest window (step 7, 14 steps) says so. */
          wait_speed: 10, speed_text: '10×, set by itself once the rods start moving.',
          accs_ordered: true,
          wait_hint: false,
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 695, mean_s: 30,
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Source Range', 'Control Rod Position'],
                   ask: 'Press MED, hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e2 or more. If the 30-second average shown below stays under 7.0e2, tap WITHDRAW once and wait half a plant-minute; repeat until it reaches 7.0e2.',
                   note: 'Expect it near CONTROL ROD POSITION 380 to 400, about 8 plant-minutes of rod motion. 7.0e2 is 700 counts a second.',
                   label: 'SOURCE RANGE reads 7.0e2 (700 counts per second) or more' },
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '<', v: 0.035 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         ask: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point.',
                   note: 'About half a plant-minute after the rods stop.',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          /* CONTROL ROD POSITION IS WHAT THE 1/M PANEL'S PREDICTION IS A NUMBER ON (#735, owner
           * playtest #724 item 10: "we should probably highlight CONTROL ROD POSITION in the
           * step the first time we mvoe the rods as well"). This is that first move. */
          hl: ['Rod Speed — Normal', 'Withdraw', 'Plot point'],
          hl_watch: ['Source Range', 'Startup Rate', 'Control Rod Position'] },
        { text: 'Take the third 1/M point.',
        why: 'Closer to critical each rod step is worth more, so the line steepens and the prediction usually moves in. It can move out first if an early point caught the count on a jump. It still reads high.',
          aim: 'Each point closer to critical pulls the prediction toward the real position.',
          /* NO AUTHORED `wait_hint` (#653 S-5, 2026-09-15): `hold` is 300 s, so ui/app.js already
           * prints "About 5 plant-minutes at 1× — set the speed control to 10×." on this card, and
           * the authored string said 10× a SECOND time in the same line. Same defect on step 5.
           * An authored hint earns its place only by carrying a fact the generated line cannot —
           * step 7's rod-speed caution, step 8's "come back to 10× for the next step". */
          control: 'Control Bank', target: 'SOURCE RANGE above 1.4e3 (1,400 counts a second); point 3 plotted',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 53, speed: 'normal' }, hold: 300,
          /* One step per plot point since #796 item 3 — the reasoning is on step 5. */
          /* ONE WARP FOR BOTH SUBSTEPS (#807 item 9, 2026-09-26) — see step 5. */
          wait_speed: 10, speed_text: '10×, set by itself once the rods start moving.',
          accs_ordered: true,
          wait_hint: false,
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 1350, mean_s: 30,   // the 1.4e3 band's lower edge — see step 5's RENDER BAND block
                   hl: ['Withdraw'], hl_watch: ['Source Range', 'Control Rod Position'],
                   ask: 'Hold CONTROL WITHDRAW until SOURCE RANGE reads 1.4e3 or more.',
                   note: 'Expect it near CONTROL ROD POSITION 433 to 455. If the average stays short, tap WITHDRAW once, wait half a plant-minute, and repeat.',
                   label: 'SOURCE RANGE reads 1.4e3 (1,400 counts per second) or more' },
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '<', v: 0.035 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         ask: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point, and read the predicted rod position.',
                   note: 'About half a plant-minute after the rods stop.',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          hl: ['Withdraw', 'Plot point'],
          hl_watch: ['Source Range', 'Startup Rate', 'Control Rod Position'] },
        { text: 'Take the fourth 1/M point, after a shorter pull.',
        why: 'While STARTUP RATE is still falling the counts are still climbing, and a point plotted then puts the predicted crossing too far out. Now that the prediction is useful, the wait matters.',
          aim: 'Near critical each rod step is worth more, so the pulls get smaller.',
          /* ⚠ "THE SETTLE TAKES LONGER AT EVERY RUNG" WAS AN UNMEASURED CLAIM IN PLAYER COPY
           * (#653 S-11, 2026-09-15). MEASURED on the built pool: all four settle rungs on steps
           * 5-8 carry IDENTICAL acceptances — the bank stopped for 60 s, then `startup_rate ~0
           * ±0.02`. The PLANT does take longer nearer criticality (the owner's own observation),
           * and since #761 the live durations ARE measured: the rung is met 64 / 64 / 141 / 341 s
           * after ROD-STOP, so the settle genuinely does stretch — but only from rung 7 on, where
           * the startup rate becomes the long pole. The removed sentence is still not restored
           * here, because it would be false of rungs 5 and 6. */
          /* THIS ONE KEEPS ITS `wait_hint`, AND IT SAYS THE OPPOSITE OF WHAT IT USED TO. `hold` is
           * 420 s here, so the generated line offers 60× — right for the settle, WRONG for the
           * pull this step opens with: the rung is only 14 steps wide (180 to 194 since 2026-09-25, owner "A": it no longer contains step 8's 195 to 205) and MED is
           * 48 steps a MINUTE at 1×, i.e. 48 a SECOND at 60× (#653 S-5; the 48/min figure is the
           * pool's own, authored on step 5). The old string just said "10×" beside the app's
           * "60×" and left the player to pick. Same trap as step 9's note, two steps down. */
          /* ⚰ THE AUTHORED `wait_hint` IS GONE (2026-09-23): his 7a authors 10× for the pull-and-settle
           * substep and its note carries "watch the position, not the clock" — the rung the old
           * string argued for, now set rather than argued. */
          wait_hint: false,
          control: 'Control Bank', target: 'SOURCE RANGE above 3.0e3 (3,000 counts a second); point 4 plotted',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 34, speed: 'normal' }, hold: 420,
          /* ONE WARP FOR BOTH SUBSTEPS (#807 item 9, 2026-09-26) — see step 5. */
          wait_speed: 10, speed_text: '10×, set by itself once the rods start moving.',
          accs_ordered: true,
          /* One step per plot point since #796 item 3 — the reasoning is on step 5. */
          accs: [{ p: 'sr_counts_cps', op: '>=', v: 2950, mean_s: 30,   // the 3.0e3 band's lower edge — see step 5's RENDER BAND block
                   hl: ['Rod Speed — Slow', 'Withdraw'], hl_watch: ['Source Range', 'Control Rod Position'],
                   /* SLOW (#870 layman S-10). The 10x here is an owner ruling, so the drive speed is what moved. MEASURED at MED, one held
                    * button let go 0.5 / 1 / 2 wall-s after the tile reads 3.0e3: released at 479-491 of a critical 492, counts coasting to
                    * 6.5e3-3.1e4 at rest. At SLOW, 6 seeds x 3 reactions: 464-467, plotted at 2.8e3-3.6e3. */
                   ask: 'Press SLOW, then hold CONTROL WITHDRAW until SOURCE RANGE reads 3.0e3 or more.',
                   note: 'Expect it near CONTROL ROD POSITION 463 to 470.',
                   label: 'SOURCE RANGE reads 3.0e3 (3,000 counts per second) or more' },
                 { cmd: 'plot_1m_point', hl: ['Plot point'], hl_when: { p: 'startup_rate_dpm', op: '<', v: 0.035 }, hl_watch: ['Startup Rate', 'Source Range'],
                                         ask: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point, and read the prediction again.',
                   label: 'Point plotted' }],
          overtaken: SR_OVERTAKEN,
          hl: ['Rod Speed — Slow', 'Withdraw', 'Plot point'],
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
        { text: 'Take the final 1/M point, the one the approach to critical is built on.',
        why: 'This is the last plotted point: another pull would land past critical, so single rod steps take over. STARTUP RATE is the speedometer, and any positive reading with the rods still means the chain reaction is growing.',
          aim: 'This point decides where the rods stop, so it gets the longest wait.',
          wait_hint: false,
          /* ONE WARP FOR BOTH SUBSTEPS (2026-09-25): his 8a and 8b share 10×, so it is the step's
           * rung, drawn once, with the Note after it; neither head carries a speed or a note. */
          wait_speed: 10, moving_speed: 5,   // OWNER RULING 2026-09-28 (option D): "In step 8 5x while the rods move."
          speed_text: '5× while the rods move, then 10×, set by itself.',
          note: 'The wait for +0.03 is about 3 to 4 plant-minutes.',   // MEASURED 2026-10-15, SLOW hold at the 5x moving rung, 0.5 s reaction: released 201-203, plotted 189-235 s after release (seeds 1/42/7); reviewer 165-256 s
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
                   ask: 'Press SLOW, then hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e3 or more.',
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
                   note: 'Expect it near CONTROL ROD POSITION 485. Keep the clock at 5× while you hold: faster, and the rods overshoot before the count shows it. If SOURCE RANGE passes 2.0e4, the rods went too far: press MED, insert to 485, then plot once STARTUP RATE climbs back to 0.00 or more.',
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
                                         ask: 'Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point, and note the predicted critical rod position.',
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
        { text: 'Block the source range trip at P-6, the permission to block it.',
        why: 'The source range counts single neutrons and trips the reactor above 1.0e5 counts a second. When INTER RANGE reads 1.0e-10 A the two ranges overlap, and the plant permits the block: P-6 PERMISSIVE. On a real plant P-6 usually comes after criticality; this core’s strong source lights it first, near rod position 465.',
          aim: 'Once critical, the count climbs past the source range trip within minutes.',
          control: 'Trip Blocks', target: 'SR HIGH FLUX reads BLOCKED; SOURCE RANGE off',
          cmd: { action: 'set_trip_block', trip_id: 'sr_high', blocked: true }, hold: 10,
          wait_hint: false, wait_speed: 1,
          accs_ordered: true,
          accs: [{ p: 'ir_amps', op: '>=', v: 9.95e-11,   /* the "1.0e-10" render floor (fmtExp), the P-6 setpoint */
                   hl_watch: ['Intermediate Range', 'Source Range'],
                   ask: 'Check INTER RANGE reads 1.0e-10 A or more while SOURCE RANGE still shows its count.',
                   label: 'INTER RANGE reads 1.0e-10 A or more (P-6)' },
                 { p: 'sr_high_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'],
                   ask: 'Press TRIP BLOCKS on the ROD CONTROL card, then BLOCK on the SR HIGH FLUX row, SR for SOURCE RANGE. Check it reads BLOCKED and SOURCE RANGE reads a dash, then press TRIP BLOCKS to close.',
                   note: 'Skip this and the reactor trips on SR HIGH FLUX about 2 plant-minutes after the rods start moving in the next step.',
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
        { text: 'Take the reactor critical and set STARTUP RATE between +0.3 and +1.0.',
        why: 'Critical means the chain reaction sustains itself; a steady positive STARTUP RATE with the rods still is how a crew declares it. Below about 1 % power nothing takes reactivity back out, so how far past critical the rods stop sets how fast power climbs; crews keep the rate under 1.0, usually near 0.5.',
          aim: 'The prediction is good to about three steps, so the rods stop short of it.',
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
            text: 'This step is overtaken: REACTOR POWER already reads 0.5 %, so the reactor went critical and is carrying power. Leave the rods where they are and go on to the climb.',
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
                   ask: 'Press SLOW, then hold CONTROL WITHDRAW until CONTROL ROD POSITION is 3 steps short of the predicted position. If 10a is already ticked, leave the rods and go to 10b.',
                   /* THE STOP AS A NUMBER (layman chain pass 2, S-3, 2026-10-15): the prediction lives in the 1/M window the
                    * step before says to close, and the player had to subtract 3 from memory. With a prediction printed, the card
                    * draws this instead of `ask`: {stop} = prediction minus 3, {pred} = the prediction (ui/app.js cklAskText). */
                   ask_1m: 'Press SLOW, then hold CONTROL WITHDRAW until CONTROL ROD POSITION reads {stop}, 3 steps short of the 1/M prediction, {pred}. If 10a is already ticked, leave the rods and go to 10b.',
                   /* 1 -> 5 (OWNER, 2026-11-03, #825: "mode 3-1 step 10a should be 5x warp."). The step-level
                    * "speed the wait, not the action" rule still holds 1x until the first rod press lands, so the
                    * hold starts at real time and runs on at 5x: one SLOW step is 1.50 s of wall at 5x (7.49 s at
                    * 1x, tools/glance_rung.js on startup 13's SLOW pull). */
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
                   ask: 'Hold WITHDRAW at SLOW until STARTUP RATE reads +0.5, then let go. A plant-minute later it should read +0.3 to +1.0: if lower, tap WITHDRAW once; if higher, tap INSERT once.',
                   note: 'Expect to hold WITHDRAW about 10 to 15 seconds at 10×.',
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
        { text: 'Level power near 1.0e-8 A and record the critical rod position.',
        why: 'At 1.0e-8 A power is too low to warm the water, so only the rods set reactivity: STARTUP RATE at 0 with the rods still means exactly critical. A core short of critical also settles at 0 here, which is why step 10 went past first.',
          aim: 'Putting back the steps pulled past critical holds power there, exactly critical.',
          control: 'Control Bank', target: 'INTER RANGE near 1.0e-8 A, STARTUP RATE −0.02 to +0.02 with the rods still',
          wait_hint: false,
          /* the replay levels when INTER RANGE gets there, not at step entry (an insert at entry levels
           * near 3e-9 A and 11a never meets). Its bank 219 -> 207. Since 2026-11-06-develop-a the card asks for
           * the 1/M prediction instead (209 on this leg, 2 above where 11b ticks); the replay keeps the count. */
          replay_then: { when: { p: 'ir_amps', op: '>=', v: 9.950000000000001e-9 }, cmd: { action: 'rod_nudge', group_id: 'control', steps: -14, speed: 'normal' } },
          hold: 600,
          overtaken: { p: 'power_pct', op: '>=', v: 0.45,
            text: 'This step is overtaken: REACTOR POWER already reads 0.5 %, far past the 1.0e-8 A level point. Go on to the point of adding heat.',
            industry: 'REACTOR POWER 0.5 % — 1E-8 A HOLD OVERTAKEN. Proceed to POAH.' },
          accs_ordered: true,
          accs: [{ p: 'ir_amps', op: '>=', v: 9.950000000000001e-9,   /* the "1.0e-8" render floor (fmtExp; 9.95e-9 itself draws 9.9e-9) */
                   ask: 'Wait for INTER RANGE to read 1.0e-8 A.',
                   note: 'About 2 plant-minutes after step 10. If it settles lower, tap WITHDRAW until it climbs through.',
                   wait_speed: 1,
                   hl_watch: ['Intermediate Range'],
                   label: 'INTER RANGE reads 1.0e-8 A or more' },
                 { p: 'startup_rate_dpm', op: '~', v: 0, tol: 0.025, still_s: 120,   /* -0.025 to +0.025: every value toFixed(2) draws as -0.02 to +0.02 (as 1d) */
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
                   ask: 'Insert the CONTROL RODS until STARTUP RATE holds between −0.02 and +0.02; this will be near the critical point indicated on the 1/M Startup Plot. Press MED, hold INSERT about 16 steps. Then above +0.02 tap INSERT; below −0.02, WITHDRAW.',
                   ask_1m: 'Insert the CONTROL RODS until STARTUP RATE holds between −0.02 and +0.02; this will be near the critical point indicated on the 1/M Startup Plot. Press MED, hold INSERT to step {pred}. Then above +0.02 tap INSERT; below −0.02, WITHDRAW.',   /* 40 words, the owner-format ask cap (run_checklist_pwr2 askSweep); the read timing is the note's first sentence */
                   show_1m: true,
                   /* #768 (2026-11-18): was "reads a little high: critical is usually two or three steps below its prediction" -- false on the
                    * 1/T Doppler plant. MEASURED, routes harness (step 8 prediction vs the real crossing, true reactivity interpolated): see
                    * run_walkthrough_routes plot_band notes, real crossing / prediction: seed 42 typical 206.33 / 207, overshoot recovery 206.33 / 205;
                    * seed 7 typical 207 / 210, overshoot recovery ~207 / 207-208. Three steps, either side, matches 9a's "good to about three steps". */
                   note: 'Read STARTUP RATE two plant-minutes after the rods stop. The 1/M Startup Plot lands within about three steps of critical, either side. Expect INTER RANGE to level near 1.0e-8 to 2.0e-8 A, higher if the insert starts late or stops short.',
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
                   speed_text: '5×. While you wait for a read you can press 10× yourself; a tap is still one step.',
                   hl: ['Insert', 'Rod Speed — Normal'], hl_watch: ['Startup Rate', 'Control Rod Position'],
                   label: 'STARTUP RATE −0.02 to +0.02, rods still two plant-minutes' },
                 { p: 'control_bank_steps', op: 'stopped', v: 120,
                   ask: 'Write down CONTROL ROD POSITION, the critical rod position, and compare it with the 1/M prediction.',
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
        { text: 'Raise power to the point of adding heat, about 1 %.',
        why: 'Warmer water slows this reactor, so once power warms the water the climb slows itself: STARTUP RATE falls with the rods still. That is the point of adding heat. INTER RANGE shows the climb four decades before REACTOR POWER does.',
          aim: 'From about 1 % the core warms the water, and warmer water holds the climb back.',
          control: 'Control Bank', target: 'REACTOR POWER 1 % or more; STARTUP RATE +0.10 or less',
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
                     label: 'REACTOR POWER already reads 1.0 %, so the climb is under way' },
                   ask: 'Close the 1/M PLOT window with its ✕. Press SLOW. Tap WITHDRAW one step at a time. Read STARTUP RATE about 70 plant-seconds after each tap, and stop when it holds above +0.15.',   /* "holds above +0.15": OWNER, 2026-11-05 in-sim report ("step 12a should say "...and stop when it holds above +0.15.""). The grade stays `>=` 0.145 with the rods still 60 s, the floor of the tile's drawn "+0.15" (#749), so a tile reading exactly +0.15 ticks the row */
                   note: 'Do not tap while you wait for the read: every tap starts the plant-minute over.',
                   wait_speed: 10,
                   hl: ['Rod Speed — Slow', 'Withdraw'], hl_watch: ['Startup Rate', 'Control Rod Position'],
                   label: 'STARTUP RATE +0.15 or more, rods still a plant-minute' },
                 { p: 'power_pct', op: '>=', v: 0.9500000000000001,   /* the "1.0" render floor: 0.95 itself draws "0.9" (binary; run_checklist_pwr2 2ab.4) */
                   ask: 'Leave the rods alone until REACTOR POWER reads 1.0 % or more.',
                   note: 'Expect 20 to 26 plant-minutes, most of it with REACTOR POWER at 0.0 %.',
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
                   ask: 'Wait for STARTUP RATE to fall to +0.10 or less.',
                   hl_watch: ['Startup Rate'],
                   label: 'STARTUP RATE reads +0.10 or less' }],
          hl: ['Rod Speed — Slow', 'Withdraw'],
          hl_watch: ['Startup Rate', 'Intermediate Range', 'Reactor Power', 'Control Rod Position'] },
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
        { text: 'Put main feed in service and secure auxiliary feed.',
        why: 'Real crews pause the climb here, start a main feed pump by hand and secure auxiliary feed once it holds level. Its AUTO aims for 65 %; switched on far below that, it rushes cold water in, cooling the reactor water about 10 °F, and power jumps from 1 % to about 4 %. Manual flow to 60 % leaves AUTO 5 points.',
          aim: 'Auxiliary feed carries the steam generator only to about 1 % power.',
          control: 'Feed Pumps', target: 'SG FEED AUTO lit, STEAM GENERATOR LEVEL near 65 %; AUX FEED WATER reads STANDBY',
          cmd: { action: 'set_feed_pump_speed', pct: 5 }, hold: 1200,
          wait_hint: false, wait_speed: 10, wait_est_s: false,
          accs_ordered: true,
          accs: [{ p: 'sg_level_pct', op: '>=', v: 59.5,
                   ask: 'Type 50 in the gpm box beside RESTORE on the SG FEED card, or 100 if REACTOR POWER already reads 1.5 % or more. Wait for STEAM GENERATOR LEVEL to reach 60 %.',
                   note: 'If REACTOR POWER reads above 5 %, type 100, then tap INSERT 5 times a plant-minute apart until it reads under 5 %, about 30 taps in all. If STEAM GENERATOR LEVEL stops rising for 3 plant-minutes, type 100.',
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
                   ask: 'Press AUTO on the SG FEED card and check AUTO is lit.',
                   note: 'The card then reads HOLDING.',
                   wait_speed: 1,
                   hl: ['SG Feed AUTO'], hl_watch: ['SG Level'],
                   label: 'SG FEED AUTO lit' },
                 { cmd: { action: 'set_afw', active: false }, p: 'afw_pump_running', op: '<', v: 0.5,
                   ask: 'Press STOP on the AUX FEED WATER card and check the card reads STANDBY.',
                   note: 'A STEAM GENERATOR LEVEL of 17 % trips the reactor.',
                   wait_speed: 1,
                   hl: ['AFW — Stop'], hl_watch: ['AFW', 'SG Level'],
                   label: 'AUX FEED WATER reads STANDBY' }],
          press_expected: true,
          hl: ['SG Feed Rate', 'SG Feed AUTO', 'AFW — Stop'],
          hl_watch: ['SG Level', 'Feed Pumps', 'Feed Flow', 'AFW', 'Reactor Power'] },
        { text: 'Raise power past 5 %, into Mode 1, At Power.',
        why: 'The warming water now holds power back, so each rod step buys a new steady level, about half a percent of power, rather than a runaway.',
          aim: 'Mode 1 begins at 5 %, and the steps after this one need power higher still.',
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
                   ask: 'Press SLOW. Tap WITHDRAW twice (2 steps), then wait one plant-minute while STARTUP RATE rises and falls back. Repeat until REACTOR POWER reads above 5 %.',
                   note: 'Expect about 4 pulls over 3 to 5 plant-minutes.',
                   wait_speed: 5, label: 'REACTOR POWER above 5 %' }],
          hl: ['Rod Speed — Slow', 'Withdraw'], hl_watch: ['Startup Rate', 'Intermediate Range', 'Control Rod Position'] },
        /* "MWe", NOT HIS "MW" (2026-09-25): his 14b and 17b write a bare "MW", and N6
         * (`run_style` bare_megawatt) holds the pool to MWe for electrical output. Recorded in the
         * step file's Notes as shortened, not waived; the board's own LOAD/OUTPUT legend is "MW". */
        { text: 'Put the turbine on line and let the reactor follow it up.',
        why: 'LATCH readies the turbine to take steam. As the generator takes load it draws more steam, the water cools, and cooler water raises power: the reactor follows the turbine to about 10 %. That coupling is the central idea of this plant.',
          aim: 'From here the turbine leads and the reactor follows, with no rod motion.',
          control: 'Turbine Load', target: 'OUTPUT near 10 MW',
          cmd: { action: 'set_load_target', mwe: 10 }, hold: 240, wait_hint: false,
          /* ORDERED SINCE 2026-09-23: his 14a is LATCH and 14b is LOAD, and the second cannot be
           * true before the first — no generator makes MWe on an unlatched turbine — so the order
           * costs no route and cannot soft-lock one the unordered step allowed. The replay still
           * issues LOAD at step entry and LATCH on the first tick (the harness issues an ordered
           * cmd entry when its predecessors are met, and it has none). */
          accs_ordered: true,
          accs: [{ cmd: 'latch_turbine', hl: ['Turbine — Latch'],
                                         ask: 'Press LATCH on the TURBINE-GENERATOR card.', wait_speed: 1,
                   label: 'Turbine latched' },
                 /* THE RENDER FLOOR (cycle layman pass, 2026-10-15): the OUTPUT tile is r0, so it draws '8' for [7.5, 8.5) and '> 8'
                  * ticked under a tile reading 8 against an ask of 'above 8'. Graded at the floor of the reading the ask names. */
                 { p: 'mwe_output', op: '>=', v: 7.5, hl: ['Load Setpoint'], hl_watch: ['Generator Output'],
                                                   ask: 'Set LOAD to 10 MW and wait for OUTPUT to read 8 MW or more.', wait_speed: 10,
                   note: 'AVG COOLANT TEMPERATURE sags to about 540 °F: expected. The next walkthrough warms it.',
                   label: 'OUTPUT 8 MW or more' },
                 /* 14c (2026-09-27-develop-a): the dump to average-temperature mode once the turbine carries
                  * the steam. NRC HRTD Westinghouse Technology Manual §19.4 (ML11223A342): "When the steam dump
                  * valves are fully closed, they are placed in the Tavg mode of operation." The board has one
                  * AUTO: pressed with the turbine latched it selects TAVG (pwr2_shell `set_steam_dump` auto).
                  * Without this the chained route reached 100 % in pressure mode while the standalone raise-power
                  * IC boots in TAVG, and a full-power turbine trip in pressure mode vented to atmosphere
                  * (startup_rest/COMPARISON.md B9). Graded on the card's word (instructor `steam_dump_tavg_mode`). */
                 { cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_tavg_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   ask: 'Press AUTO on the STEAM DUMP card again, although it is already lit, and check its status reads TAVG.',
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
        { text: 'Block the first startup trip, IR HIGH FLUX.',
        why: 'Two trips exist only to protect a startup, at 25 % and 35 % power. They would trip the reactor on the way to full power, so they are blocked one at a time, and the plant unblocks them if power falls.',
          aim: 'Left live, this trip shuts the reactor down at 25 % on the way up.',
          control: 'Trip Blocks', target: 'IR HIGH FLUX reads BLOCKED on the TRIP BLOCKS panel',
          cmd: { action: 'set_trip_block', trip_id: 'ir_high', blocked: true }, hold: 10,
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
          accs_ordered: true,
          /* 8.45, NOT 9.45 (#809 pass-13 review item 3, 2026-09-28): the old note's "the block goes out
           * again by itself between 8 and 9½ %" predates the 2.0 s P-10 revoke confirmation (#752,
           * pwr2_protection.js P10.confirm_s). MEASURED, both typical routes: blocked at 8.5 % and held
           * to the end of the leg — numbers in the step file's Notes. 8.45 is the "8.5" render floor. */
          accs: [{ p: 'power_pct', op: '>=', v: 8.45,   /* #870 layman S-9, MEASURED on 6 chain seeds: P-10 is off on 10 of 188 reads at 8.5-8.7 %, so BLOCK can be dark under a ticked row; 8.8 and 9.0 both leave step 18 met before the player arrives, so 16b's note carries it */
                   hl_watch: ['Reactor Power'],
                   ask: 'Wait for REACTOR POWER to read 8.5 % or more.',
                   wait_speed: 1, label: 'REACTOR POWER 8.5 % or more' },
                 { p: 'ir_high_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'], hl_watch: ['Reactor Power'],
                   ask: 'Press TRIP BLOCKS on the ROD CONTROL card and BLOCK on the IR HIGH FLUX row (IR is INTER RANGE). Check the row reads BLOCKED.',
                   note: 'If BLOCK is dark or the block drops out, let power rise and press it again. The red RELEASE? on the SR HIGH FLUX row is expected: leave that row alone.',   // layman chain pass 2 S-7 (2026-10-15): SR HIGH FLUX was blocked earlier in the leg and its setpoint is long crossed, so the row warns a release would trip
                   wait_speed: 1, label: 'IR HIGH FLUX reads BLOCKED on the TRIP BLOCKS panel' }],
          hl: ['Trip Blocks'], hl_watch: ['Reactor Power'] },
        { text: 'Block the second startup trip, PR HIGH (LOW SETPT).',
        why: 'Above 8 % power the 115 % trip catches a runaway, so the 35 % trip is no longer needed. Each block is a separate press: blocking one trip never quietly blocks the other.',
          aim: 'Left live, this trip shuts the reactor down at 35 %.',
          control: 'Trip Blocks', target: 'PR HIGH (LOW SETPT) reads BLOCKED on the TRIP BLOCKS panel',
          cmd: { action: 'set_trip_block', trip_id: 'pr_low_setpoint', blocked: true }, hold: 10,
          accs: [{ p: 'pr_low_setpoint_blocked', op: '>', v: 0,   /* see step 15 — #731 */
                   ask: 'Press TRIP BLOCKS, then BLOCK on the PR HIGH (LOW SETPT) row (PR is POWER RANGE). Check both IR HIGH FLUX and PR HIGH (LOW SETPT) read BLOCKED, then press TRIP BLOCKS to close.',
                   wait_speed: 1, label: 'PR HIGH (LOW SETPT) reads BLOCKED on the TRIP BLOCKS panel' }],
          hl: ['Trip Blocks'] },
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
        { text: 'Verify the plant is in Mode 1, At Power.',
        why: 'The reactor is critical, the generator carries load, and both startup trips are blocked. From here the climb to full power is the turbine leading and the rods following.',
          aim: 'Confirming the end state catches a dropped trip block or a generator without load.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'power_pct', op: '>=', v: 9.05,
                   hl_watch: ['Reactor Power'],
                   ask: 'Check REACTOR POWER reads above 9 %.',
                   label: 'REACTOR POWER above 9 %' },
                 { p: 'mwe_output', op: '~', v: 10, tol: 1.49,   /* 17b, its own substep since the 2026-09-24 reword (was a `cont` row) */
                   hl_watch: ['Generator Output'],
                   ask: 'Check OUTPUT reads near 10 MW.',
                   label: 'OUTPUT near 10 MW' }],
          /* #809 layman pass 13 S-7: was ['Reactor Power', 'Turbine Load', 'SG Level'] — a card ring on
           * the TURBINE-GENERATOR card, a ring on SG LEVEL the step never names, none on OUTPUT. */
          hl_watch: ['Reactor Power', 'Generator Output'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Reactor critical in Mode 1, At Power, OUTPUT 10 MWe, SR HIGH FLUX, IR HIGH FLUX and PR HIGH (LOW SETPT) all blocked. Ready for the power ascension.',
    },
    {
      id: 'pwr_raise_power', category: 'power', manual_ref: 'PWR-N07', next: 'pwr_hold_power', next_alt: 'pwr_lower_power',
      title: 'Mode 1, At Power — power ascension to 100 %',
      purpose: 'Take the plant from low power to full power in stages. The turbine leads, rods follow: raise LOAD, then withdraw rods to bring AVG COOLANT TEMPERATURE back into its band. About 1 plant-hour.',
      from: 'low_power',
      prereq: ['Reactor critical: REACTOR POWER above 9 % (auto-checked).', 'Turbine on line: OUTPUT above 5 MW (auto-checked).', 'IR HIGH FLUX and PR HIGH (LOW SETPT) both read BLOCKED on the TRIP BLOCKS panel, from the startup walkthrough.'],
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
        { p: 'mwe_output', op: '>', v: 5, text: 'Turbine on line: OUTPUT above 5 MW' },
        /* the power presets used to boot the bank on its top stop (627), where every WITHDRAW in
         * this leg was a no-op and step 8's "not pinned" check could only be met by INSERTING
         * (layman playtest 2026-09-07, #653 S3/S4). Since #704 they boot at 606 — still a preset,
         * still 378 steps above the 228 the startup hands over (227 until #750 moved the leg's
         * Mode 1 entry off the P-10 envelope wall), and still caught by this bound,
         * which now has 6 steps of margin instead of 27. A precondition warns; it never blocks. */
        { p: 'control_bank_steps', op: '<', v: 600, text: 'CONTROL ROD POSITION below 600 of 627: this walkthrough follows the startup walkthrough, not a power preset' },
      ],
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
        { text: 'Confirm the plant the startup handed over is ready to climb.',
        why: 'Both startup trips must be blocked. Left live, the climb trips the reactor at 25 %, then 35 %.',
          aim: 'The climb starts from the startup\'s plant: critical, on the grid, startup trips blocked.',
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
                   ask: 'Check REACTOR POWER reads about 10 %. Above 5 % is Mode 1, At Power.',
                   label: 'Plant in Mode 1, At Power' },
                 { p: 'feed_coupled', op: '>', v: 0,
                   hl_watch: ['SG Feed AUTO'],
                   ask: 'Check SG FEED AUTO is lit.',
                   label: 'SG FEED AUTO lit' },
                 { p: 'ir_high_blocked', op: '>', v: 0,
                   hl_watch: ['Trip Blocks'],
                   ask: 'Check IR HIGH FLUX and PR HIGH (LOW SETPT) both read BLOCKED on TRIP BLOCKS.',
                   label: 'IR HIGH FLUX reads BLOCKED' },
                 { cont: true, p: 'pr_low_setpoint_blocked', op: '>', v: 0, label: 'PR HIGH (LOW SETPT) reads BLOCKED' }],
          hl_watch: ['Reactor Power', 'SG Feed AUTO', 'Trip Blocks'] },
        /* THE TURBINE IS THE THING THAT IS MISSING AFTER A TRIP (#664, filed off #663's
         * measurement; OWNER RULING, 2026-09-08, on #663: "C — leave the logic as sourced; fix
         * the checklist gap").
         *
         * `latch_turbine` occurred EXACTLY ONCE in the whole pwr2 pool — the startup leg's 8 %
         * step — and the pwr2 pool has no post-trip leg at all (six legs: heatup, startup,
         * raise power, lower power, shutdown, cooldown; `pwr_post_trip` is the RETIRED plant's
         * pool only). So a player whose turbine trips during the ascension had no procedure
         * anywhere that puts it back, and the plant scrams them at 50 % on P-9, the reactor
         * trip on turbine trip (`Manuals/09` §3.0: "Above P-9 a turbine trip scrams the reactor
         * immediately"). MEASURED, full stack from `low_power`, rods lead / load follows to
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
        { text: 'Make sure the turbine is on line and taking steam.',
        why: 'A tripped turbine takes no steam, so the heat goes to the steam dumps. It also trips the reactor once REACTOR POWER passes 50 %, or 8 % with the condenser gone.',
          /* THE A/B RIDE CAME OUT OF THE PLAYER TEXT (#653, both fresh-context reviews: development
           * evidence in player-facing prose). It is recorded here instead, because it is the reason
           * this step exists and deleting it would leave the claim unmeasured: from 40 %, left
           * tripped the climb scrams at 49.2 %; put back on line the same climb runs to 71 %. */
          control: 'Turbine Load', target: 'OUTPUT 8 MWe or more',
          cmd: { action: 'latch_turbine' }, hold: 240, wait_hint: false,
          aim: 'Raising LOAD does nothing until the turbine takes steam.',
          note: 'LATCH is refused while the trip\'s cause remains; the card names it.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'turbine_tripped', op: '<', v: 1,
                   hl: ['Turbine — Latch'],
                   ask: 'Check the TURBINE-GENERATOR card shows LATCH lit and TRIP not lit. If it reads TRIP, press LATCH.',
                   label: 'Turbine latched, TRIP not lit' },
                 { p: 'mwe_output', op: '>=', v: 7.5,   // the r0 tile's '8' floor, as pwr_startup 15b (2026-10-15)
                   hl: ['Load Setpoint'], hl_watch: ['Generator Output'],
                   ask: 'Check OUTPUT reads 8 MW or more. If it stays at 0 MW, set LOAD to 10 MW.',
                   label: 'OUTPUT 8 MW or more' }],
          hl: ['Turbine — Latch', 'Load Setpoint'], hl_watch: ['Turbine Load', 'Generator Output'] },
        { text: 'Start the boron dilution that carries most of the climb.',
        why: 'Every percent of power costs reactivity as the fuel and water heat up. Rods alone would run out of travel before full power, so real plants dilute boron for the bulk and trim with rods. Dilution slows as it nears the target.',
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
          control: 'Boron control', target: 'BORON target reads 860 ppm, ON lit',
          /* `wait_hint` ("The dilution keeps working between stages. Start it now.") dropped
           * 2026-09-24: 3a's note already says it in his words, and a string hint would print a
           * second speed line under 3a's own "Suggested time warp: 1×". */
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }, hold: 30,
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
          aim: 'Boron carries most of the climb and takes about 45 plant-minutes, so it starts first.',
          note: 'BORON CHEM starts near 920 ppm and moves in the background; do not wait for it.',
          wait_speed: 1, speed_text: true,
          /* PHASE 2 (2026-09-25): 3a grades the ON lamp (`boron_auto_on`, as pwr_startup 2a). The
           * channel is defaultOn, so it is met on entry on every route — a confirm, "press ON only
           * if it is not lit". */
          accs: [{ p: 'boron_auto_on', op: '>', v: 0,
                   hl: ['Boron ON'],
                   ask: 'Check ON is lit on the BORON card. If ON is not lit, press ON.',
                   label: 'ON is lit on the BORON card' },
                 /* cmd + `p` (the #697 shape): graded on the TARGET the press produces, 660 in the box
                  * (the box draws whole ppm, as pwr_startup 2b), so 3a's lamp sibling — met at boot —
                  * is not read as the press's own state by the #697 sweep. */
                 { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 860 }, p: 'boron_target_ppm', op: '~', v: 860, tol: 0.5,
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'],
                   ask: 'Set the boron target to 860 ppm: type it in the BORON card\'s 0-2500 ppm box and press Enter.',
                   label: 'BORON target reads 860 ppm' }],
          hl: ['Boron ON', 'Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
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
        { text: 'Take the first stage to 30 MWe in two moves, load leading and rods following.',
        why: 'Raising LOAD draws steam and cools the water; colder water adds reactivity, so power follows the turbine up while the temperature sags. Pulling rods then warms the water back into its band.\n\nReal plants switch rod control to automatic near 15 %; this simulator keeps rods manual by design.',
          aim: 'The turbine asks for power first; rods then restore the temperature for that load.',
          control: 'Control Bank', target: 'OUTPUT 30 MWe; AVG COOLANT TEMPERATURE in the middle of its band, 557 °F',
          /* the chart for this leg's relation (relations plan, raise power 4): LOAD and power, the water and its program */
          expect_alarms: ['pzr_pressure_low'],   /* #870 review L-10: the step's own sag (cold water shrinks) */
          trend: ['tavg', 'tref', 'mwe', 'power'], window: 900, pair: ['tavg', 'tref'],   /* the pair FIRST (lower power 2 review, 2026-10-15): two lanes fit at the default height, so the old order drew Tavg/TREF as numeric rows */
          cmd: { action: 'set_load_target', mwe: 30 }, hold: 480, wait_hint: false,
          replay_then: { after_acc: 1, cmd: { action: 'rod_nudge', group_id: 'control', steps: 50, speed: 'normal' } },   /* 28 -> 32 (#768, 1/T Doppler 2026-11-18; with stage 7 12 -> 8): MEASURED run_checklist_pwr2 pwr_raise_power, stage ends 558.6 / 565.2 / 574.8 / 577.8 / 582.2 degF (linear term 562.0 / 568.7 / 576.3 / 577.5 / 581.3), no scram on either; 28 ended stage 4 at 555.7 (floor 556.5), 30 alone stage 8 at 583.1 (top 583.0). Before: 20 -> 28 (#825, mid-band): MEASURED replay (inbox/825/replay_probe.js), stage ends 558.7 / 566.1 / 574.0 / 577.5 / 581.3 degF with step 7 at 12; 20 ended stage 4 at 552.7 degF, under the new 556.5 floor */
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
           * before LOAD was touched. `overtaken`: the player who set LOAD ahead of it. */
          accs: [{ p: 'tavg_c', op: '>=', v: 284.722,   /* 544.5 degF, the render floor of 545. Was 550 (#870 layman S-3): each pull warms the water 5 to 8 degF after it, so a reader who waited out the minute pressed LOAD at 557 and the ΔREF row below was relieved */
                   overtaken: { p: 'load_target_mwe', op: '>=', v: 10.5, label: 'LOAD was already raised' },
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 545 °F, withdraw at MED in 5-step pulls a plant-minute apart until it reads 545 °F.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE 545 °F or above' },
                 { cmd: { action: 'set_load_target', mwe: 15 },
                   hl: ['Load Setpoint'],
                   ask: 'Set LOAD to 15 MW.',
                   wait_speed: 1, label: 'LOAD set to 15 MW' },
                 { p: 'mwe_output', op: '>=', v: 14.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   ask: 'Wait for OUTPUT to reach 15 MW.',
                   wait_speed: 10, label: 'OUTPUT 15 MW' },
                 /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led, one
                  * graded relation per leg): the program leads, the plant lags. LOAD raises TREF at once; the water only follows
                  * when rods add heat. Graded on the board's own instrument, `tavg_tref_dev` (Hard Rule 1), ORDERED after OUTPUT 15.
                  * A MOVE, not a level (#870 round 3): startup hands over at 540 or 542 degF, and from 540 the water is still
                  * rising on 4a's pulls when LOAD goes in, so ΔREF peaks at +2.7 degF and never sits 2 under. It FALLS on every start.
                  * The level form passed as earned on seed 42 and was relieved on 1 / 123 / 5. `overtaken` at +4 degF: a 10-step
                  * pull before OUTPUT 15 parks ΔREF near +2 and drifts up to it in a few plant-minutes (8 steps: 3.1, 10: 2.2); honest peaks are +2.7. */
                 { p: 'tavg_tref_dev_c', op: 'moves', dir: 'down', v: 1.111,   /* a full 2 degF: the tile draws whole degrees, and 1.5 could tick on a one-degree change */
                   window: 90, with: { p: 'load_target_mwe', op: '>=', v: 10.5 },
                   hl_watch: ['Tavg'],
                   ask: 'Leave the rods alone until ΔREF on ROD CONTROL has fallen 2 °F: LOAD raised the program, and the water lags it.',
                   note: 'If you pulled rods early, this takes 2 to 5 plant-minutes longer.',
                   wait_speed: 5,
                   overtaken: { p: 'tavg_tref_dev_c', op: '>=', v: 4.444,   /* 2.222 -> 4.444 (#870 layman S-3): LOAD pressed 2 plant-min late peaks at +6.1 degF and still falls 2; MEASURED earned 18 of 18 (chain, 6 seeds, LOAD 0/60/120 s late) */
                    
                     label: 'the rods led the load, so AVG COOLANT TEMPERATURE ran ahead of its program instead of lagging it' },
                   label: 'ΔREF fell 2 °F after LOAD rose' },   /* #825 layman S-9: TREF is no board label; the card draws ΔREF */
                 { p: 'tavg_c', op: '>=', v: 289.167,   /* 552.5 degF: the render floor of 553 */
                   overtaken: { p: 'load_target_mwe', op: '>=', v: 15.5, label: 'LOAD was already set past 15 MW' },
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 553 °F, withdraw at MED in 10-step pulls a plant-minute apart until it reads 553 °F.',
                   note: 'Wait for 553 °F before the next move: colder water shrinks, and PRESSURIZER LEVEL under 17 % shuts off letdown.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE 553 °F or above' },
                 { cmd: { action: 'set_load_target', mwe: 30 }, p: 'load_target_mwe', op: '>=', v: 15.5,
                   hl: ['Load Setpoint'],
                   ask: 'Set LOAD to 30 MW.',
                   wait_speed: 1, label: 'LOAD set to 30 MW' },
                 /* LAYMAN PASS 7 (2026-09-26, AGENT-DRAFTED) S-1/S-3: `b` is the TEMPERATURE row, graded on the plant,
                  * not a press. The press-only "Rods withdrawn" never ticked when the gauge stayed in its band (pass 7
                  * stage 5, 561-563 degF): conditional, as 10-11 are (ruling 2026-09-25 "Make them conditional"). */
                 { p: 'mwe_output', op: '>=', v: 29.5,   /* rc8f (2026-09-27): the tile draws OUTPUT with r0 (whole MW), so 'reach N MW' is met at its render floor N-0.5 -- the old '> N-2' ticked while the tile read N-2 or N-1 (the #749 trap). 7b (90 MW) is the exception, see there */
                   hl_watch: ['Generator Output', 'Tavg'],
                   ask: 'Wait for OUTPUT to reach 30 MW. As it climbs, withdraw 10 steps at MED each plant-minute AVG COOLANT TEMPERATURE reads below 557 °F.',
                   note: 'Pressurizer Pressure Low can light here: expected. One plant-minute is 6 seconds at 10×.',
                   wait_speed: 10, speed_text: '10×, while OUTPUT climbs.', label: 'OUTPUT 30 MW' },
                 /* THE MIDDLE OF THE BAND, NOT ITS FLOOR (OWNER, 2026-11-03, #825: "when raising the temperature when
                  * pulling rods shouldnt the target temp be in the middle of the green zone not the edge of it?"). The
                  * tile's green band is TREF +/- 5.04 degF (3.5 x the rod controller's 0.8 degC deadband,
                  * pwr_board_wiring.js tavgBand), and TREF at 30 MW is 557 degF; the old 552 was the band's FLOOR
                  * (rc8f pass 10 S-2), so a player who pulled to the number left the plant on the edge. Graded at the
                  * whole-degree render floor of the new number, 556.5 degF (#749); the top stays 575.6 degF.
                  * Measured numbers for all four stages: Diagnostic/TUNING_LOG.md 2026-11-03-develop-b. */
                 { p: 'tavg_c', op: '~', v: 296.694, tol: 5.306, latch: true,   /* 556.5-575.6 degF */
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg', 'Reactor Power'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 557 °F, withdraw at MED in 10-step pulls a plant-minute apart until it reads 557 °F. Above 576 °F, insert the same way.',
                   note: 'About 45 to 65 steps in all. Keep it under 590 °F on every stage: the plant trips on temperature before power.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE between 557 and 576 °F (mid-green 557)' },
                 { cont: true, p: 'power_pct', op: '>', v: 28, label: 'REACTOR POWER near 30 %' },
                 { cont: true, p: 'tavg_c', op: '~', v: 294.75, tol: 7.25, label: 'AVG COOLANT TEMPERATURE still between 550 and 576 °F' }],
          /* + `Rod Speed — Normal` (#735, develop's item 5 sweep): the text says "at MED" and this
           * is the leg's FIRST rod move. The player arrives from `pwr_startup`, whose last rod
           * step (13 since the 2026-09-23 reconcile) says "Press SLOW", so the selector IS at SLOW and nothing before this step changes it —
           * steps 1-3 touch boron and the turbine only. The press is genuinely required here, and
           * only here: steps 5, 6 and 8 CONTINUE at the speed this step selects and get no ring. */
          hl: ['Load Setpoint', 'Rod Speed — Normal', 'Withdraw'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power'] },
        { text: 'Take the second stage to 50 MWe the same way.',
        why: 'Cold water shrinks, so each stage draws PRIMARY PRESSURE down until the pulls warm the water again. Xenon starts building now: boron handles it over hours, rods over minutes.',
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high'], control: 'Control Bank', target: 'OUTPUT 50 MWe; AVG COOLANT TEMPERATURE in the middle of its band, 563 °F',
          cmd: { action: 'set_load_target', mwe: 50 }, hold: 480, wait_hint: false,
          /* rc8f layman pass 10 S-1 (2026-09-27): MEASURED raised inside this leg's stages -- the layman's route at the end of step 5 (warpInfo 'Dropped to real time -- new alarm: Control Rods -- Approaching Insertion Limit', bank 238-253, the power-dependent limit catching the boron-held bank), the typical and chained routes in step 6 (rod_limit_approach + rod_limit at 564.3 / 554.4 degF). The note explains it; the clock no longer drops on it. */
          /* + pzr_pressure_low (OWNER, 2026-11-03, #825: "mode 3-1 steps 5, 6 it keeps dropping out of warp from alarms").
           * MEASURED, routes harness, low_power seed 42, the literal ordered player (no pull until 5b is live, i.e. OUTPUT
           * at 50 MW): `pzr_pressure_low` clear -> active at 2148 psia / 547.7 degF inside this step, with
           * rod_limit_approach -- LOAD draws the coolant down, the water shrinks and pressurizer pressure follows
           * (setpoint 14.82 MPa, 2149.5 psia). It is this step's own evolution, the 5b note names it, and it clears
           * when the pull brings the temperature back. */
          /* #870 (2026-12-09): the two rod-limit alarms left this list with the boron plan -- the bank runs 550-600 here, MEASURED on no route; one now is a real deviation */
          expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],   /* heatup_rate_high: #870, MEASURED on the chain at 565 degF as the pulls warm the water back */
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' } },   /* 15 -> 20 (rc8f pass 10): 15 ended the hold at 557.2 degF, under the new 557.5 green floor */
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 50 },
                   hl: ['Load Setpoint'],
                   ask: 'Set LOAD to 50 MW.',
                   wait_speed: 1, label: 'LOAD set to 50 MW' },
                 { p: 'mwe_output', op: '>=', v: 49.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   ask: 'Wait for OUTPUT to reach 50 MW. As it climbs, withdraw 10 steps at MED each plant-minute AVG COOLANT TEMPERATURE reads below 563 °F.',
                   // layman chain pass 2 S-2 (2026-10-15): the next line is dark on this ordered step, so the old note read as "wait for it"; 136 wall-s lost at 1x. Pulls before 5b ticks were the authored intent (38558766's parent: "without waiting for OUTPUT")
                   wait_speed: 10, speed_text: '10×, while OUTPUT climbs.', label: 'OUTPUT 50 MW' },
                 { p: 'tavg_c', op: '~', v: 300.361, tol: 5.639, latch: true,   /* 562.5-582.8 degF: mid-band, TREF 563 at 50 MW (#825, see stage 4) */
                   hl: ['Withdraw'], hl_watch: ['Tavg', 'Reactor Power'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 563 °F, keep withdrawing in 10-step pulls a plant-minute apart until it reads 563 °F. Otherwise leave the rods.',
                   note: 'About 10 to 30 steps in all. Heatup Rate High can light as the water warms back: expected.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE between 563 and 583 °F (mid-green 563)' },
                 { cont: true, p: 'power_pct', op: '>', v: 47, label: 'REACTOR POWER near 50 %' },
                 { cont: true, p: 'tavg_c', op: '~', v: 297, tol: 9, label: 'AVG COOLANT TEMPERATURE still between 550 and 583 °F' }],
          hl: ['Load Setpoint', 'Withdraw'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power'] },
        { text: 'Let the dilution catch up, then take the third stage to 75 MWe.',
        why: 'The rods are near the top of their travel with half the climb still to go. Falling boron adds reactivity; putting rods in against it holds power and temperature still and buys that travel back.',
          predicts_alarms: ['pzr_pressure_low', 'heatup_rate_high'], aim: 'Trading boron for rod travel now keeps the rods off their top stop later.',
          control: 'Control Bank', target: 'OUTPUT 75 MWe; AVG COOLANT TEMPERATURE in the middle of its band, 571 °F',
          cmd: { action: 'set_load_target', mwe: 75 }, hold: 1400, wait_hint: false,
          /* rc8f layman pass 10 S-1 (2026-09-27): MEASURED raised inside this leg's stages -- the layman's route at the end of step 5 (warpInfo 'Dropped to real time -- new alarm: Control Rods -- Approaching Insertion Limit', bank 238-253, the power-dependent limit catching the boron-held bank), the typical and chained routes in step 6 (rod_limit_approach + rod_limit at 564.3 / 554.4 degF). The note explains it; the clock no longer drops on it. */
          /* + pzr_pressure_low (#825, as step 5). MEASURED, routes harness seed 42, `overpull_60` (the 60-step stage-4 pull
           * the card warns against): clear -> active at 2150 psia / 565.5 degF inside this step, with both rod-limit alarms;
           * the same LOAD-driven shrink as step 5, and it clears as the pull restores the temperature. */
          /* #870 (2026-12-09): the two rod-limit alarms left this list with the boron plan -- the bank runs 550-600 here, MEASURED on no route; one now is a real deviation */
          expect_alarms: ['pzr_pressure_low', 'heatup_rate_high'],
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: -15, speed: 'normal' } },   /* #870: the low_power preset is at 507 / 917 ppm now; pulls 50 / 20 / -15 / 20 / 20 end at 602 as the route does, and the 75 MWe hold waits out the 885 ppm row */
          accs_ordered: true,
          accs: [/* #870 the first boron hold (see stage 4's sibling at 90 MWe for the source). MEASURED, menu route,
                  * no hold: bank 602 at 75 MWe with boron 889 ppm, 612 at 90 MWe with 874, pinned on 627 on the chain. */
                 { p: 'boron_ppm', op: '<', v: 885.5,   /* "885" as BORON CHEM draws it, [884.5, 885.5) */
                   hl_watch: ['Boron Concentration', 'Control Rod Position'],
                   ask: 'Wait for BORON CHEM to read 885 ppm or below. Whenever AVG COOLANT TEMPERATURE reads above 569 °F, tap INSERT 5 times.',
                   note: 'About 12 to 16 plant-minutes, and 4 to 11 sets of taps a plant-minute apart.',
                   wait_speed: 10, speed_text: '10×, while the dilution catches up.', label: 'BORON CHEM 885 ppm or below' },
                 { cmd: { action: 'set_load_target', mwe: 75 },
                   hl: ['Load Setpoint'],
                   ask: 'Set LOAD to 75 MW.',
                   wait_speed: 1, label: 'LOAD set to 75 MW' },
                 { p: 'mwe_output', op: '>=', v: 74.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   ask: 'Wait for OUTPUT to reach 75 MW. As it climbs, withdraw 5 steps at MED each plant-minute AVG COOLANT TEMPERATURE reads below 571 °F.',
                   /* #825 layman S-1, MEASURED: the slow-climb chain carries the alarm in from step 5 and it clears 2.5 plant-min in at 566.5 degF;
                    * the layman's lit at 72 MW and cleared on the pulls; the typical route never lights it here (low 2185 psia against 2149.5) */
                   note: 'Pressurizer Pressure Low and Heatup Rate High can light here too: expected. They clear by themselves.',
                   wait_speed: 10, speed_text: '10×, while OUTPUT climbs.', label: 'OUTPUT 75 MW' },
                 { p: 'tavg_c', op: '~', v: 303.333, tol: 4.167, latch: true,   /* 570.5-585.5 degF: mid-band, TREF 571 at 75 MW (#825, see stage 4) */
                   hl: ['Withdraw'], hl_watch: ['Tavg', 'Reactor Power'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 571 °F, withdraw at MED in 5-step pulls a plant-minute apart until it reads 571 °F, 20 to 30 steps in all. Otherwise leave the rods.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE between 571 and 585 °F (mid-green 571)' },
                 { cont: true, p: 'power_pct', op: '>', v: 70, label: 'REACTOR POWER near 75 %' },
                 { cont: true, p: 'tavg_c', op: '~', v: 300, tol: 7.5, label: 'AVG COOLANT TEMPERATURE still between 558 and 585 °F' }],
          hl: ['Load Setpoint', 'Withdraw'], hl_watch: ['Boron Concentration', 'Control Rod Position', 'Turbine Load', 'Tavg', 'Generator Output', 'Reactor Power'] },
        { text: 'Take the fourth stage to 90 MWe with a smaller pull.',
        why: 'Above 103 % power the plant stops the rods; at 115 % it trips the reactor. 100 MWe of LOAD lands REACTOR POWER near 101 %, so small pulls keep you clear.',
          aim: 'Near full power the 103 % rod stop is close, so pulls get smaller.',
          control: 'Control Bank', target: 'OUTPUT 90 MWe; AVG COOLANT TEMPERATURE in the middle of its band, 576 °F',
          cmd: { action: 'set_load_target', mwe: 90 }, hold: 480, wait_hint: false,
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' } },   /* 12 -> 8 (#768, with stage 4 28 -> 32). Before: 20 -> 12 (#825): gives back stage 4's +8 so the replay's full-power end stays where it was -- MEASURED, peak 582.3 degF both ways, min OTdT margin 0.253 vs 0.251 (setpoint minus delta-T fraction), no trip; [38,28,32,20] tripped on OTdT at step 8 */
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 90 },
                   hl: ['Load Setpoint'],
                   ask: 'Set LOAD to 90 MW.',
                   wait_speed: 1, label: 'LOAD set to 90 MW' },
                 { p: 'mwe_output', op: '>=', v: 89.5,   /* WAS > 86, NOT moved to the 89.5 render floor (rc8f, 2026-09-27): MEASURED at 89.5, latched or not, run_walkthrough_routes band_floor lit Continue 3.0 s at 22.7 min then dropped it (the later OUTPUT tick lands inside the AVG COOLANT TEMPERATURE sag). Open -- TUNING_LOG 2026-09-27-develop-b */
                   hl_watch: ['Generator Output', 'Tavg'],
                   ask: 'Wait for OUTPUT to reach 90 MW. As it climbs, withdraw 5 steps at MED each plant-minute AVG COOLANT TEMPERATURE reads below 576 °F.',
                   wait_speed: 10, speed_text: '10×, while OUTPUT climbs.', label: 'OUTPUT 90 MW' },
                 { p: 'tavg_c', op: '~', v: 304.722, tol: 2.778, latch: true,   /* 575.5-585.5 degF: mid-band, TREF 576 at 90 MW (#825, see stage 4) */
                   hl: ['Withdraw', 'Insert'], hl_watch: ['Tavg'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 576 °F, withdraw at MED in 5-step pulls a plant-minute apart until it reads 576 °F, 20 to 30 steps in all. Otherwise leave the rods.',   /* #768: 15-20 -> 10-20. MEASURED stage-7 pull, seed 42: typical / double_boron / rewind_mid_stage3 10 (linear 20), band_floor 15, slow_climb 20, hot_stage4 20 (linear 15-20); stage 4 takes the extra 5 */
                   note: 'If LOAD changes by itself, the turbine ran back on high temperature: hold INSERT until AVG COOLANT TEMPERATURE is back in its band, then set LOAD again.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE between 576 and 585 °F (mid-green 576)' },
                 { cont: true, p: 'tavg_c', op: '~', v: 301.5, tol: 6, label: 'AVG COOLANT TEMPERATURE still between 564 and 585 °F' }],
          /* + `Insert` (#735): this step's note carries a contingency — "If LOAD changes by itself,
           * the plant ran the turbine back because the coolant was too hot. Hold INSERT until AVG
           * COOLANT TEMPERATURE is back in its band" — and `hl` offered no INSERT target. */
          hl: ['Load Setpoint', 'Withdraw', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output'] },
        { text: 'Take the last stage to full load and settle the temperature near 580 °F.',
        why: 'REACTOR POWER runs up to 103 % while the water warms, then settles near 101 %. The rods end almost fully out, near 600 of 627, where a power plant runs: boron carried the climb, and the rods are left a little travel to trim with.',
          aim: '580 °F is this plant\'s full-power program temperature.',
          predicts_alarms: ['pzr_pressure_low'], expect_alarms: ['pzr_pressure_low'],   /* #870, MEASURED on the chain: 2149 psia as LOAD comes on */   /* critic M-1 (e4949322): tavg_full_c 304.5 = 580.1 degF, pwr2_dumpctl.js; no ruling on 578 */
          control: 'Control Bank', target: 'OUTPUT 100 MWe; AVG COOLANT TEMPERATURE near 580 °F',
          cmd: { action: 'set_load_target', mwe: 100 }, hold: 900, wait_hint: false,
          /* 10 -> 5 STEPS SINCE LAYMAN PASS 7 (2026-09-26): the old cmd-kind 8b was satisfied by a bare
           * press the replay issued on its own, and without it the 10-step pull ended the hold at 583.4 degF,
           * over the 573-583 degF band. MEASURED: no pull 578.1 degF here but 574.4 degF at 11-12 (their band
           * floor is 574.5); 5 steps lands between. */
          replay_then: { after_acc: 0, cmd: { action: 'rod_nudge', group_id: 'control', steps: 20, speed: 'normal' } },
          accs_ordered: true,
          accs: [{ cmd: { action: 'set_load_target', mwe: 100 },
                   hl: ['Load Setpoint'],
                   ask: 'Set LOAD to 100 MW.',
                   wait_speed: 1, label: 'LOAD set to 100 MW' },
                 /* LAYMAN PASS 6 (2026-09-26, AGENT-DRAFTED) S-7: 563-592 degF let a player who stops at
                  * the first tick hand step 10 a plant at 567-570 degF, 11 degF under the 578 this step
                  * asks for, and step 10 then graded 574.5-585.3. 573-583 degF (578 +/- 5, the tile's
                  * own half-band at full load) makes "settle on 578" mean 578. */
                 /* v 302.78 -> 303.33 (layman pass 7, 2026-09-26): 302.78 degC is 577.0 degF, so the band was
                  * 572-582 degF, not the 573-583 its label and pass 6 named; a slow pull ticked at 572.4. */
                 { p: 'mwe_output', op: '>=', v: 99.5,
                   hl_watch: ['Generator Output', 'Tavg'],
                   ask: 'Wait for OUTPUT to reach 100 MW. As it climbs, withdraw 5 steps at MED each plant-minute AVG COOLANT TEMPERATURE reads below 573 °F.',
                   wait_speed: 10, speed_text: '10×, while OUTPUT climbs.', label: 'OUTPUT 100 MW' },
                 { p: 'tavg_c', op: '~', v: 303.194, tol: 2.916, latch: true,   /* 572.5 degF, as the cont below */
                   hl: ['Withdraw'], hl_watch: ['Tavg'],
                   ask: 'If AVG COOLANT TEMPERATURE reads below 573 °F, withdraw at MED in 5-step pulls a plant-minute apart until it reads 573 °F or more, 5 to 15 steps. Otherwise leave the rods.',
                   note: 'Stop at 573 °F: the last of the boron warms it further, and step 9 finishes the job. If CONTROL ROD POSITION stops during a pull, the 103 % rod stop cut it: tap WITHDRAW once a plant-minute instead.',
                   wait_speed: 5, label: 'AVG COOLANT TEMPERATURE between 573 and 583 °F (near 580)' },
                 { cont: true, p: 'tavg_c', op: '~', v: 302.361, tol: 3.75, label: 'AVG COOLANT TEMPERATURE still between 570 and 583 °F' },   /* #866 (2026-12-10): 569.5-583 degF, wider than 8c's tick as steps 4-7's hold rows are. The xenon transient's sag after the tick took `load_ahead_3` under 573 on seeds 42 and 123 and put Continue out (lit 3.0 s). WAS 573-583. The same row also let route `rods_before_load` tick 8c on a 573 and lose Continue on the next 572 (2026-12-10). */
                 /* #870: was `< 600`, which the ruled full-power point (606) fails. The ceiling is C-11, the bank D
                  * withdrawal stop, "demanded bank D position > 223 steps" (WTSM 8.1 §8.1.7.3, ML11223A252) = BOU 619. */
                 { p: 'control_bank_steps', op: '<', v: 620,
                   hl_watch: ['Control Rod Position'],
                   ask: 'Check CONTROL ROD POSITION reads 619 or below, so the rods have room to trim.',
                   label: 'CONTROL ROD POSITION 619 or below' }],
          hl: ['Load Setpoint', 'Withdraw'], hl_watch: ['Turbine Load', 'Tavg', 'Generator Output', 'Control Rod Position'] },
        /* THE VERIFY STEP NOW VERIFIES THE TWO THINGS THAT DECIDE THE NEXT SIXTEEN HOURS (#683).
         * It graded on `power_pct > 96` ALONE — one bound, on the one quantity that is fine in
         * the failure. Measured on the continuous Mode 5 -> Mode 1 chain: this step passed at
         * 100.5 % power on a plant that then walked 105 degF (58 degC) down over sixteen hours
         * and tripped, with pressurizer level pinned on its 25 % floor from hour six.
         *
         * THE TWO NEW ROWS ARE THE CAUSE AND THE EFFECT.
         *
         * BORON `< 680`, derived: the setpoint two steps up is 660 ppm, and the measured PIN
         * POINT is 670 ppm — the concentration at which average coolant temperature settles on
         * the 547.0 degF no-load knot and the pressurizer level program clamps at 25 %
         * (measured at full power, boron pinned, 4 plant-hours to settle: 660 ppm -> 555.0 degF
         * / 33.7 % level; 670 ppm -> 547.1 degF / 25.0 %; 700 ppm -> 518.5 degF / 25.1 %). 680
         * is the setpoint plus 20 ppm of settling slack, and this leg reaches it with xenon
         * still at 18.6 %, so the true margin here is far wider than the 10 ppm the equilibrium
         * numbers suggest. It is deliberately NOT tighter: the dilution is still running under
         * this step and a tight bound would grade chemistry rather than the operator.
         *
         * TAVG two-sided on the same band step 8 uses. Step 8's band can be satisfied on the way
         * past; this one is the plant's settled state at the load it will hold. Both are `~`, so
         * both re-grade rather than latch — see the note in instructor_layer's _gradeAccs. */
        { text: 'Confirm full power, with the boron dilution done.',
        why: 'Full power, with almost no xenon yet. The last of the dilution warms the plant and the rods finish the trim. As xenon builds over the next two days the plant needs less boron still, with the rods staying near the top.',
          aim: 'The climb is not finished until the dilution has fully arrived.',
          control: 'Boron control', target: 'BORON CHEM 863 ppm or below',
          note: 'This walkthrough ends here. Xenon, which cools the plant over two plant-days, is the next one: Hold Full Power.',
          /* 2026-12-10 (#866): 9c's own trim, pulled once 9b's BORON row is met, as steps 7 and 8 script theirs. With the sourced
           * xenon build-up this step arrives colder: MEASURED, 573.2 degF at the end with no pull. SLOW, because the
           * 103 % rod stop ends the pull: at MED it is cut after 2 steps (peak 575.9 degF), at SLOW after 4 (577.1). The player's
           * taps a plant-minute apart (9c's note) do the same thing. */
          replay_then: { after_acc: 2, cmd: { action: 'rod_nudge', group_id: 'control', steps: 12, speed: 'slow' } },
          hold: 600,   /* rc8f pass 10: the replay graded 9b at 663.22 ppm when step 5's pull moved 15 -> 20 and stages 6-8 met sooner; the player waits 21-27 plant-min here (below), so the replay waits too */
          wait_speed: 5, speed_text: true,   // 1 -> 5 (#807 item 2, 2026-09-26): 9b waits 21-27 plant-min for BORON on the holdup plant (route seeds 42/7/123)
          accs: [{ p: 'power_pct', op: '>', v: 96,
                   hl_watch: ['Reactor Power', 'Generator Output'],
                   ask: 'Check REACTOR POWER reads 100 to 103 % and OUTPUT 100 MW.',
                   note: 'It settles near 101 % about 8 plant-minutes after the last pull.',   /* #870 L-1, MEASURED: 102.7 at the end of the leg, 101.6 at +4, 101.2 at +8, 101.0 at +16 plant-min */
                   label: 'REACTOR POWER near 100 %' },
                 { cont: true, p: 'mwe_output', op: '>=', v: 99.5, label: 'OUTPUT 100 MW' },
                 /* A WAIT, NOT A CHECK (OWNER, 2026-11-03, #825: "mode 3-1 step 9 it wasnt below 663 ppm from before").
                  * The dilution set in step 3 (target 660) is still arriving when stage 8 ends: MEASURED, routes
                  * harness, this row ticks 13.9 to 25.7 plant-min into step 9 over seven routes (typical 22.4, seed 7 23.8), 44 to 48 plant-min
                  * after the step 3 press. "Check"
                  * told the player the number should already be there; it never is on any measured route. */
                 { p: 'boron_ppm', op: '<', v: 863.5,   /* critic L-9: BORON CHEM draws whole ppm (String(r0(v)), pwr_board_wiring ims2jva1ff5), so "663" is [662.5, 663.5); `< 663` refused half of it */
                   hl_watch: ['Boron Concentration'],
                   ask: 'Wait for BORON CHEM to fall to 863 ppm or below.', note: 'The dilution gets there about 40 to 45 plant-minutes after the target was set.',   /* the timing moved to a note: the ask is capped at 30 words (run_checklist_pwr2_b) */   /* #825 layman S-5, MEASURED 663 ppm at 44.2 / 45.1 / 45.0 plant-min after step 3 (typical / chain / slow chain): 22.4, 23.3, 0.1 min into this step; ends 580.1 / 580.7 / 573.4 degF; critic L-2, all raise mistake routes: 663 ppm 43.8-46.3 plant-min after step 3, 17.3-25.8 into this step (band_floor 21.9, hot_stage4 19.9), ends 579.8-580.5 degF */
                   label: 'BORON CHEM 863 ppm or below' },
                 /* THE TRIM FOR A SLOW CLIMB (critic M-2 on c39b21cc, 2026-11-04). A climb that took about 45 plant-min reaches step 9 with
                  * the dilution already in and AVG COOLANT TEMPERATURE parked at step 8's 573 degF stop, 6.6 degF under the 580 program
                  * (MEASURED, slow chain 573.4). A crew trims Tavg onto its program: this row. A brisk climb meets it without a press, as the
                  * boron still arriving carries the plant past 577 (conditional by design, the way 8c is). Measured numbers: run_walkthrough_routes
                  * route slow_climb (574.3 -> 577.9 degF in 10 steps, leg end 577.9; OTdT margin min 0.318 against 0.22-0.25 on the brisk
                  * routes), and the step-9 policy, which reads its threshold, pull and target off this ask. Graded at 577, so the ask stops
                  * at 577: an ask saying 580 over a row that lights Continue at 577 would be the #749 shape. */
                 { p: 'tavg_c', op: '>=', v: 302.5,   /* 576.5 degF: the FLOOR of what the whole-degree tile draws as 577 (critic L-8, the #749 trap; 302.778 = 577.0 refused half of "577") */
                   hl: ['Withdraw', 'Rod Speed — Normal'], hl_watch: ['Tavg', 'Boron Concentration'],
                   ask: 'If BORON CHEM reads 863 ppm or below and AVG COOLANT TEMPERATURE under 577 °F, withdraw at MED in 5-step pulls a plant-minute apart until it reads 577 °F.',
                   note: 'If CONTROL ROD POSITION stops during a pull, the 103 % rod stop cut it: tap WITHDRAW once a plant-minute instead.',   /* critic L-7: slow_climb's pulls reach 103.5 %, the rod stop refuses a step (bank 9 of 10) */
                   label: 'AVG COOLANT TEMPERATURE 577 °F or above' },
                 { p: 'tavg_c', op: '~', v: 303.2, tol: 8,
                   hl: ['Insert'], hl_watch: ['Tavg'],
                   ask: 'Hold INSERT 3 steps at a time whenever AVG COOLANT TEMPERATURE rises above its band, until it holds between 563 and 592 °F.',
                   label: 'AVG COOLANT TEMPERATURE between 563 and 592 °F' }],
          /* ⚠ NOTHING CHANGED HERE AND THAT IS THE POINT — THE THIRD STEP OF THE 2026-09-15
           * RING RULING IS FIXED IN `ui/app.js`, NOT IN THIS FILE *(OWNER RULING, 2026-09-15:
           * "Move them to the watch ring")*. This step authors no `hl`, so `stepHlLabels` fell
           * back to its `control` — 'Boron control', the BORON card — and pulsed the ACT-ON-THIS
           * ring on a step that carries no `cmd` and whose whole instruction is "Verify". It is
           * the ONE step in the shipped pwr2 pool that reached the fallback without asking for a
           * press (measured 2026-09-20 over both pwr pools: 51 fallback steps, 11 of them
           * press-free, 10 in the retired pool). The fallback now asks `stepAsksForPress` first,
           * so the card is no longer ringed at all and the four readings below keep their steady
           * rings. Do not "restore" a `hl` here to get the card back: `hl` IS the pulse. */
          /* #807 item 2 (2026-09-26): 9c's conditional INSERT is a press the card asks for, so INSERT pulses (press_expected, the contingency-press case); the card itself stays unringed. */
          hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Reactor Power', 'Generator Output', 'Tavg', 'Boron Concentration'] },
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
      outcome: 'Full power with almost no xenon: BORON CHEM near 860 ppm and CONTROL ROD POSITION about 600 of 627, where a plant runs at full power. Over the next two plant-days xenon builds and cools the plant at the same power; Hold Full Power, next, covers what an operator does about it. The round trip back down starts with Shutdown Part 1, the load rampdown.',
    },
    {
      /* HOLD FULL POWER (#932) *(OWNER, 2026-12-10: "Do the hold full power walkthrough.")*. Starts where pwr_raise_power ends.
       * Step file, measurements and the dose rule's derivation: Blueprint/walkthrough_steps/03b_hold_power.md. */
      id: 'pwr_hold_power', category: 'power', manual_ref: 'PWR-N09', next: 'pwr_lower_power',
      title: 'Mode 1, At Power — hold full power',
      purpose: 'Hold 100 MWe for a plant-day while xenon builds up and cools the plant. Small boron dilutions replace what the xenon takes; the rods only trim. About 20 minutes at the speeds the steps give.',
      from: 'full_power_fresh',
      prereq: ['Full load: OUTPUT 100 MW (auto-checked).', 'Just up from the climb: BORON CHEM above 800 ppm (auto-checked).'],
      precond: [
        { p: 'mwe_output', op: '>=', v: 98.5, text: 'Full load: OUTPUT 100 MW' },
        { p: 'boron_ppm', op: '>', v: 800, text: 'BORON CHEM above 800 ppm: this walkthrough follows the climb to full power, not the full-power preset' },
      ],
      steps: [
        { text: 'Read the plant at full power, then start the first dilution.',
        why: 'REACTOR POWER counts fission only. Part of the core\'s heat is decay heat, from what earlier fissions left behind. After a fresh climb that part is still building, so fission runs near 101 % to make up the difference. It drifts down to 100 % over the next plant-day.\n\nThe turbine sets the power. With LOAD steady at 100 MWe, rods and boron change the temperature, not the megawatts.',
          aim: 'Xenon is about to cool the plant, and boron takes half a plant-hour to answer.',
          control: 'Boron control', target: 'BORON target reads 850 ppm',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 850 }, hold: 60, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'power_pct', op: '>', v: 97,
                   hl_watch: ['Reactor Power', 'Generator Output'],
                   ask: 'Check REACTOR POWER reads 100 to 103 % and OUTPUT 100 MW.',
                   label: 'REACTOR POWER near 100 %' },
                 { cont: true, p: 'mwe_output', op: '>=', v: 99.5, label: 'OUTPUT 100 MW' },
                 { p: 'tavg_c', op: '>=', v: 301.389,   /* 574.5 degF, the render floor of 575 */
                   overtaken: { p: 'control_bank_steps', op: '>=', v: 620, label: 'the rods are near the top of their travel, so boron has to do this' },
                   hl: ['Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Tavg'],
                   ask: 'Check AVG COOLANT TEMPERATURE reads 575 °F or more. If it reads less, tap WITHDRAW 2 times each plant-minute until it does.',
                   label: 'AVG COOLANT TEMPERATURE 575 °F or above' },
                 { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 850 }, p: 'boron_target_ppm', op: '~', v: 850, tol: 0.5,
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'],
                   ask: 'Lower the boron target by 10 ppm, to 850: type it in the BORON card\'s box and press Enter.',
                   label: 'BORON target reads 850 ppm' }],
          hl: ['Boron Target'], hl_watch: ['Reactor Power', 'Generator Output', 'Tavg'] },
        { text: 'Let the first dose arrive.',
        why: 'Xenon is a gas the fission makes, and it soaks up neutrons. The turbine still takes 100 MWe, so the water cools until colder water adds back what the xenon took. Taking out 10 ppm of boron does the same job and leaves the water warm.',
          aim: 'A dose travels through tanks and pipes first, so it keeps arriving after BORON STATUS stops counting.',
          control: 'Boron control', target: 'BORON STATUS reads HOLD',
          hold: 2400, wait_hint: false, wait_speed: 60, speed_text: true,
          accs_ordered: true,
          accs: [{ p: 'boron_ppm', op: '<', v: 853.5,
                   hl_watch: ['Boron Concentration', 'Tavg'],
                   ask: 'Wait for BORON CHEM to read 853 ppm or below.',
                   label: 'BORON CHEM 853 ppm or below' },
                 { p: 'boron_status_hold', op: '>', v: 0,
                   hl_watch: ['Boron Status', 'Tavg'],
                   ask: 'Wait for BORON STATUS to read HOLD: the whole dose has arrived.',
                   note: 'About 30 plant-minutes after you set the target. AVG COOLANT TEMPERATURE rises about 7 °F, then the xenon pulls it down again.',
                   label: 'BORON STATUS reads HOLD' }],
          hl_watch: ['Boron Status', 'Boron Concentration', 'Tavg'] },
        { text: 'Keep up with the xenon, down to 800 ppm.',
        why: 'Left alone, this plant cools about 17 °F an hour now and trips in about 4 hours. Each 10 ppm dose buys about 40 plant-minutes. Two doses on top of each other overshoot: unless rods catch it, the water heats until the reactor trips.',
          aim: 'One small dose at a time keeps the temperature in its green band.',
          control: 'Boron control', target: 'BORON CHEM 800 ppm or below',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 800 }, hold: 15000, wait_hint: false,
          ramp: [{ action: 'set_auto_setpoint', arg: 'value', with: { channel_id: 'boron_conc' }, points: [846, 830, 814, 802, 794] }],
          wait_speed: 60, speed_text: true,
          accs: [{ p: 'boron_ppm', op: '<', v: 800.5,
                   hl: ['Boron Target'], hl_watch: ['Tavg', 'Boron Status', 'Boron Concentration'],
                   ask: 'Whenever AVG COOLANT TEMPERATURE reads below 579 °F and BORON STATUS reads HOLD, lower the boron target by 10 ppm. Repeat until BORON CHEM reads 800 ppm or below.',
                   note: 'About 5 doses in 4 plant-hours.',
                   label: 'BORON CHEM 800 ppm or below' },
                 { p: 'tavg_c', op: '~', v: 304.444, tol: 4.722,   /* 571.5-588.5 degF: 572 and 588 as the tile draws them */
                   hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Tavg'],
                   ask: 'Keep AVG COOLANT TEMPERATURE between 572 and 588 °F. If it leaves, tap the rods once a plant-minute: INSERT 5 when hotter, WITHDRAW 2 when colder.',
                   label: 'AVG COOLANT TEMPERATURE between 572 and 588 °F' }],
          hl: ['Boron Target', 'Insert', 'Withdraw'], hl_watch: ['Tavg', 'Boron Status', 'Boron Concentration'] },
        { text: 'Trim the temperature with the rods.',
        why: 'Rods warm the water in about a plant-minute; boron takes half a plant-hour. But only about 20 steps are left above you, and pulling rods alone would use them up in an hour. So boron carries the xenon and the rods make small corrections.',
          aim: 'Rods act at once but run out of travel; boron is slow and has plenty left.',
          control: 'Control Bank', target: 'AVG COOLANT TEMPERATURE up 1 °F',
          cmd: { action: 'rod_nudge', group_id: 'control', steps: 5, speed: 'normal' }, hold: 300, wait_hint: false,
          /* REPLAY ONLY (both lines): the relation row needs 90 plant-s of history before the rods move, so the empty ramp
           * holds the entry nudge back and `replay_then` taps at 120 s instead */
          ramp: [], replay_then: { after_s: 120, cmd: { action: 'rod_nudge', group_id: 'control', steps: 5, speed: 'normal' } },
          trend: ['tavg', 'tref', 'power'], window: 900,
          wait_speed: 10, speed_text: true,
          accs_ordered: true,
          accs: [{ p: 'tavg_c', op: 'moves', dir: 'up', v: 0.39, window: 90, with: { p: 'control_bank_steps', dir: 'up', v: 3 },
                   overtaken: { p: 'control_bank_steps', op: '>=', v: 625, label: 'the rods are already at the top of their travel' },
                   hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg', 'Control Rod Position'],
                   ask: 'Tap WITHDRAW 5 times at MED and watch AVG COOLANT TEMPERATURE rise 1 °F or more.',
                   note: 'The rods will not withdraw while REACTOR POWER is above 103 %. If they stop, wait a plant-minute and tap again.',
                   label: 'AVG COOLANT TEMPERATURE up 1 °F as the rods came out' },
                 { p: 'control_bank_steps', op: '<', v: 620,
                   hl: ['Insert'], press_expected: true, hl_watch: ['Control Rod Position'],
                   ask: 'Check CONTROL ROD POSITION reads 619 or below. If it reads more, tap INSERT until it does.',
                   label: 'CONTROL ROD POSITION 619 or below' }],
          hl: ['Rod Speed — Normal', 'Withdraw'], hl_watch: ['Tavg', 'Control Rod Position', 'Reactor Power'] },
        { text: 'Carry on through the fastest xenon, down to 700 ppm.',
        why: 'Most xenon is not made directly. Fission makes iodine, and the iodine turns into xenon over the following hours, so the xenon keeps building long after power stops changing. It grows fastest about 4 plant-hours in. Past 700 ppm the doses start to spread out.',
          aim: 'The same rule; the xenon is building at its fastest.',
          control: 'Boron control', target: 'BORON CHEM 700 ppm or below',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 700 }, hold: 28800, wait_hint: false,
          ramp: [{ action: 'set_auto_setpoint', arg: 'value', with: { channel_id: 'boron_conc' }, points: [796, 780, 763, 748, 734, 721, 710, 702, 697] }],
          wait_speed: 60, speed_text: true,
          accs: [{ p: 'boron_ppm', op: '<', v: 750.5,
                   hl: ['Boron Target'], hl_watch: ['Tavg', 'Boron Status', 'Boron Concentration'],
                   ask: 'Keep the same rule: below 579 °F with BORON STATUS at HOLD, lower the target 10 ppm. Repeat until BORON CHEM reads 750 ppm or below.',
                   label: 'BORON CHEM 750 ppm or below' },
                 { p: 'boron_ppm', op: '<', v: 700.5,
                   hl: ['Boron Target'], hl_watch: ['Tavg', 'Boron Status', 'Boron Concentration'],
                   ask: 'Keep going until BORON CHEM reads 700 ppm or below.',
                   note: 'About 10 doses in 8 plant-hours, counting both.',
                   label: 'BORON CHEM 700 ppm or below' },
                 { p: 'tavg_c', op: '~', v: 304.444, tol: 4.722,
                   hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Tavg'],
                   ask: 'Keep AVG COOLANT TEMPERATURE between 572 and 588 °F, trimming with the rods as before.',
                   label: 'AVG COOLANT TEMPERATURE between 572 and 588 °F' }],
          hl: ['Boron Target', 'Insert', 'Withdraw'], hl_watch: ['Tavg', 'Boron Status', 'Boron Concentration'] },
        { text: 'Show that the plant holds by itself.',
        why: 'Xenon stops building when it is used up as fast as it is made. After a plant-day it is about nine tenths of the way there. The gap between doses has grown from 40 plant-minutes to more than 3 plant-hours, and two or three more doses over the next day finish the job.',
          aim: 'A plant is steady when it needs almost nothing from you.',
          control: 'Boron control', target: '3 plant-hours without a dose',
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 640 }, hold: 46800, wait_hint: false,
          ramp: [{ action: 'set_auto_setpoint', arg: 'value', with: { channel_id: 'boron_conc' }, points: [696, 682, 671, 662, 654, 648, 643, 640, 638, 636, 636, 636, 636, 636] }],
          wait_speed: 600, speed_text: '600×; drop to 60× if it outruns you.',
          accs: [{ p: 'boron_status_hold', op: 'stopped', v: 10800,
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Tavg'],
                   ask: 'Keep the same rule until BORON STATUS has read HOLD for 3 plant-hours in a row.',
                   note: 'About 6 more doses, 1 to 3 plant-hours apart.',
                   label: 'BORON STATUS at HOLD for 3 plant-hours' },
                 { p: 'tavg_c', op: '~', v: 304.444, tol: 3.611,   /* 573.5-586.5 degF */
                   hl: ['Insert', 'Withdraw', 'Rod Speed — Normal'], press_expected: true, hl_watch: ['Tavg'],
                   ask: 'Check AVG COOLANT TEMPERATURE reads between 574 and 586 °F.',
                   label: 'AVG COOLANT TEMPERATURE between 574 and 586 °F' },
                 { p: 'mwe_output', op: '>=', v: 99.5,
                   hl_watch: ['Generator Output', 'Reactor Power'],
                   ask: 'Check OUTPUT reads 100 MW and REACTOR POWER near 100 %.',
                   label: 'OUTPUT 100 MW' },
                 { cont: true, p: 'power_pct', op: '>', v: 97, label: 'REACTOR POWER near 100 %' }],
          hl: ['Boron Target'], hl_watch: ['Boron Status', 'Tavg', 'Generator Output', 'Reactor Power'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Full power, held for a plant-day: OUTPUT 100 MW, AVG COOLANT TEMPERATURE near 580 °F, the rods close to where they started, and BORON CHEM down from 860 ppm to about 640. Xenon is about nine tenths of the way to its final level, and the doses are hours apart. The trip back down starts with Shutdown Part 1, the load rampdown.',
    },
    {
      id: 'pwr_lower_power', category: 'power', manual_ref: 'PWR-N08', next: 'pwr_shutdown',
      title: 'Mode 1, At Power — load rampdown to 15 MWe',
      purpose: 'Bring the plant down from full power to low power in stages. Turbine leads, rods follow: lower LOAD, let the reactor follow it down, then insert rods so AVG COOLANT TEMPERATURE does not ride above its band. About 20 to 50 plant-minutes.',
      from: 'hot_full_power',
      prereq: ['Reactor at power: REACTOR POWER above 10 % (auto-checked).', 'Turbine on line: OUTPUT above 5 MW (auto-checked).', 'SG FEED in AUTO.'],
      precond: [
        { p: 'power_pct', op: '>', v: 10, text: 'Reactor at power: REACTOR POWER above 10 %' },
        { p: 'mwe_output', op: '>', v: 5, text: 'Turbine on line: OUTPUT above 5 MW' },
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
        { text: 'Start adding boron before any load comes off.',
        why: 'Coming down is the climb in reverse. Each percent of power shed hands reactivity back as the fuel cools and the water thickens. Boron carries most of it out; rods trim the rest.',
          aim: 'Shedding power hands reactivity back, so slow boron has to be working already.',
          control: 'Boron control', target: 'BORON target 719 ppm (preset) or 920 ppm (from the climb), ON lit',
          /* MEASURED (#753, full stack from this leg's own initial condition): 612.3 ppm to 719 is
           * 106.7 ppm at a flat 3.00 ppm/min: 35.3 plant-minutes to 718 ppm and 35.6 to the 719 the
           * step sets, not "about half" of a plant-hour. Same
           * measurement as the cooldown leg's step 1; see the note there for why boration does not
           * taper the way dilution does. Nothing grades on it (the step holds 30 s and carries no
           * acceptance on boron), so the number is the player's planning figure only. */
          /* THE AUTHORED `wait_hint` (the 36-minute planning figure above) CAME OUT in the
           * 2026-09-24 port: it was agent prose, not in the owner's step file, and 1a now prints
           * its own speed line. The GRADING IS UNCHANGED: the step graded on SEEING this command
           * (a bare `cmd`, no acceptance); the cmd-kind entry below is that same observation,
           * family-matched the same way, given the owner's substep text. MEASURED, live runtime,
           * `hot_full_power`, seed 42: not met at step entry, met 2 s after the press. */
          wait_hint: false,
          cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 719 }, hold: 30,
          /* #807 item 2 (2026-09-26, the Mode 3 to Mode 1 template): the note's "Check ON is lit ...
           * first" was an instruction inside a Note; it is its own check-off now, 1a, graded on the
           * ON lamp exactly as `pwr_raise_power` 3a (the channel is defaultOn: met on entry, a
           * confirm with an inline recovery). 1b is the old row, unchanged. */
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'boron_auto_on', op: '>', v: 0,
                   hl: ['Boron ON'],
                   ask: 'Check ON is lit on the BORON card. If not, press ON.',
                   label: 'ON is lit on the BORON card' },
                 /* #870: two routes, two numbers. From `hot_full_power` (612 ppm, equilibrium xenon) the move is to
                  * 719; from the climb (about 861 ppm, almost no xenon) it is back to the startup's 920. One
                  * row grades either (instructor_layer boron_target_descent_err_ppm: the number for the plant BORON CHEM shows). */
                 { cmd: { action: 'set_auto_setpoint', channel_id: 'boron_conc', value: 719 }, p: 'boron_target_descent_err_ppm', op: '<', v: 0.5,
                   hl: ['Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'],
                   ask: 'Set the boron target in the BORON card\'s box and press Enter: 719 ppm after the hold or from the full-power preset, 920 ppm straight from the climb.',
                   label: 'BORON target reads 719 ppm, or 920 ppm from the climb' }],
          note: 'Press ON before setting the target: pressing ON resets the target to the current reading.',
          hl: ['Boron ON', 'Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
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
        { text: 'Take the first load off the turbine and let the reactor follow it down.',
        why: 'Less steam drawn leaves the heat nowhere to go: the water warms, and warmer water walks power down by itself. Insert first and you starve a reactor still asked for full steam, walking the steam generator down.',
          aim: 'The reactor follows the turbine: load comes off first, rods follow.',
          control: 'Turbine Load', target: 'OUTPUT 75 MWe',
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
                   ask: 'Lower LOAD 5 MW at a time, one plant-minute apart (6 seconds at 10×), to 75 MW: 95, 90, 85, 80, 75. After each cut, if AVG COOLANT TEMPERATURE reads above 577 °F, tap INSERT 3 times.',
                   note: 'The inserts hold AVG COOLANT TEMPERATURE under about 590 °F.',
                   wait_speed: 10,
                   label: 'On the chart, REACTOR POWER falls 3 points within 1 plant-minute while AVG COOLANT TEMPERATURE rises' },   /* graded at +0.5 degF; the label states no decimal the tiles cannot draw (whole degF; review 2026-10-15, guide U3) */
                 { cont: true, p: 'mwe_output', op: '~', v: 75, tol: 2,
                   label: 'OUTPUT settled near 75 MW' },
                 /* THE CUTS ARE DONE AND THE RISE HAS HAPPENED (OWNER, 2026-11-03, #825: "I think the issue is that it saw
                  * the temperature was below 577 and check it off before it raised above 577"). A latching `<` trim row
                  * graded the moment OUTPUT reached the target caught Tavg BEFORE the last cut's heat arrived (#736: the
                  * peak lands ~84 s after a cut). `stopped` on the operator's LOAD target (`control_state.load_target_mwe`;
                  * a cut lands whole, so the target moves only when the player cuts) is "no cut for 120 plant-s", exactly.
                  * It re-grades, so a further cut re-opens the wait. NOT `mwe_output steady` (critic round 1, 96fbe70f): a
                  * half-means window reads steady ~20 s after the final cut when the previous level was held 120 s or more,
                  * so a player cutting every 180 s had the trim tick 10-11 s after the cut, at 573.0 degF. */
                 { cont: true, p: 'load_target_mwe', op: 'stopped', v: 120,
                   label: 'No LOAD cut for 2 plant-minutes' },
                 /* LAYMAN PASS 8 (2026-09-26, workbench-d) S-7, kept from the old step 3: graded at the RENDER FLOOR of 577,
                  * 302.49 degC (576.48 degF), so the tile reads 576 or less when the row ticks. */
                 { p: 'tavg_c', op: '<', v: 302.49,
                   hl_watch: ['Tavg'],
                   ask: 'After the last cut, keep tapping INSERT 3 times a plant-minute apart until AVG COOLANT TEMPERATURE reads below 577 °F, the top of its green band.',
                   note: 'About 25 taps in all, the ones after each cut included, cutting a plant-minute apart from 580 °F; slower cuts or a cooler start need fewer, down to about 15. Faster inserts sag PRIMARY PRESSURE toward the 1775 psi low-pressure trip.',   /* #825 layman S-7, MEASURED inserts in step 2: 30 from the hot_full_power preset and the fast chain (580 degF), 15 on the slow-climb chain (573 degF; the layman 12); critic L-2 mistake routes: slow_cut 21, slow_cut_180 18 (insert_x2 / rods_lead_2 are one 80-step insert, no taps) */
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 577 °F' },
                 { p: 'power_pct', op: '<', v: 80,
                   hl_watch: ['Reactor Power', 'Generator Output'],
                   ask: 'Check REACTOR POWER has followed down below 80 % and OUTPUT still reads about 75 MW.',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 80 %' },
                 { cont: true, p: 'mwe_output', op: '~', v: 75, tol: 5,
                   label: 'OUTPUT still near 75 MW' }],
          hl: ['Load Setpoint', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power', 'Generator Output'] },
          /* BELOW THE BAND (#825 critic round 2): the slow cutter (cuts 180 plant-s apart) ends this step's trim at 557.2 /
           * 544.5 / 552.4 degF for steps 3 / 4 / 5 against bands of about 558-568 / 550-560 / 547-557 -- step 4 with NO taps at
           * all: the boration cools a plant left 12 plant-min a stage. The next cut warms it (step 5 peaks 553.1 degF). The
           * typical route ends in band (568.0 / 560.7 / 555.9 degF). Hence the b note: leave the rods, do not insert into a
           * cold plant. */
        { text: 'Take the load down to 50 MWe, then trim AVG COOLANT TEMPERATURE back into its band.',
        why: 'STEAM GENERATOR LEVEL dips and recovers on each drop; that is normal, and SG FEED in AUTO handles it.',
          aim: 'Each drop is the same pair of moves: turbine first, rods second.',
          control: 'Turbine Load', target: 'OUTPUT 50 MWe; AVG COOLANT TEMPERATURE inside its band',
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
          accs: [{ p: 'mwe_output', op: '~', v: 50, tol: 2, ask: 'Lower LOAD 5 MW at a time, one plant-minute apart (6 seconds at 10×), to 50 MW: 70, 65, 60, 55, 50. After each cut, if AVG COOLANT TEMPERATURE reads above 569 °F, tap INSERT 3 times.',
                   note: 'The inserts hold AVG COOLANT TEMPERATURE under about 582 °F.',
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
                 { cont: true, p: 'load_target_mwe', op: 'stopped', v: 120,
                   label: 'No LOAD cut for 2 plant-minutes' },
                 { p: 'tavg_c', op: '<', v: 298.05, ask: 'Keep tapping INSERT 3 times a plant-minute apart until AVG COOLANT TEMPERATURE reads below 569 °F, the top of its green band.',
                   note: 'If AVG COOLANT TEMPERATURE reads below 559 °F, leave the rods: the boron is still cooling the water, and the next cut warms it.',
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 569 °F' },
                 { p: 'power_pct', op: '<', v: 70, ask: 'Check REACTOR POWER has followed the load down below 70 %.',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 70 %' }],
          hl: ['Load Setpoint', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power'] },
        { text: 'Take the load down to 30 MWe, then trim AVG COOLANT TEMPERATURE back into its band.',
        why: 'The band is walking back down toward 547 °F. A plant left hot at low load sends the difference to the condenser through the steam dump.',
          aim: 'Lower power needs smaller rod moves as the band walks down.',
          control: 'Turbine Load', target: 'OUTPUT 30 MWe; AVG COOLANT TEMPERATURE inside its band',
          cmd: { action: 'set_load_target', mwe: 30 }, hold: 600, wait_hint: false,
          /* OWNER RULING 2026-09-26 ("Walk them too"), as step 4: 5 MW a plant-minute, then 30. */
          ramp: [{ action: 'set_load_target', arg: 'mwe', points: [50, 45, 40, 35, 30, 30, 30, 30, 30, 30, 30] }],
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
          accs: [{ p: 'mwe_output', op: '~', v: 30, tol: 2, ask: 'Lower LOAD 5 MW at a time, one plant-minute apart (6 seconds at 10×), to 30 MW: 45, 40, 35, 30. After each cut, if AVG COOLANT TEMPERATURE reads above 562 °F, tap INSERT 3 times.',
                   note: 'The inserts hold AVG COOLANT TEMPERATURE under about 574 °F.',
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
                 { cont: true, p: 'load_target_mwe', op: 'stopped', v: 120,
                   label: 'No LOAD cut for 2 plant-minutes' },
                 { p: 'tavg_c', op: '<', v: 294.16, ask: 'Keep tapping INSERT 3 times a plant-minute apart until AVG COOLANT TEMPERATURE reads below 562 °F, the top of its green band.',
                   note: 'About 20 taps in all, the ones after each cut included. If AVG COOLANT TEMPERATURE reads below 552 °F, leave the rods: the boron is still cooling the water, and the next cut warms it.',
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 562 °F' },
                 { p: 'power_pct', op: '<', v: 45, ask: 'Check REACTOR POWER has followed the load down below 45 %.',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 45 %' }],
          hl: ['Load Setpoint', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power'] },
        { text: 'Take the load down to 15 MWe, then trim AVG COOLANT TEMPERATURE back into its band.',
        why: 'A scram from full power is a thermal shock. At about 12 % the trip is gentle, and the steam generator still has steam to dump afterwards.',
          aim: '15 MWe, about 12 % power, is where the shutdown walkthrough trips the reactor.',
          control: 'Turbine Load', target: 'OUTPUT 15 MWe; REACTOR POWER near 12 %',
          cmd: { action: 'set_load_target', mwe: 15 }, hold: 900, wait_hint: false,
          /* OWNER RULING 2026-09-26 ("Walk them too"), as step 4: 5 MW a plant-minute, then 15. */
          ramp: [{ action: 'set_load_target', arg: 'mwe', points: [30, 25, 20, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15] }],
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
                 { p: 'mwe_output', op: '~', v: 15, tol: 2, ask: 'Lower LOAD 5 MW at a time, one plant-minute apart (6 seconds at 10×), to 15 MW: 25, 20, 15. After each cut, if AVG COOLANT TEMPERATURE reads above 557 °F, tap INSERT 3 times.',
                   note: 'The inserts hold AVG COOLANT TEMPERATURE under about 566 °F.',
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
                 { cont: true, p: 'load_target_mwe', op: 'stopped', v: 120,
                   label: 'No LOAD cut for 2 plant-minutes' },
                 { p: 'tavg_c', op: '<', v: 291.38, ask: 'Keep tapping INSERT 3 times a plant-minute apart until AVG COOLANT TEMPERATURE reads below 557 °F, the top of its green band.',
                   note: 'About 9 to 15 taps in all, the ones after each cut included. If AVG COOLANT TEMPERATURE reads below 547 °F, leave the rods: the boron is still cooling the water.',
                   wait_speed: 10,
                   label: 'AVG COOLANT TEMPERATURE below 557 °F' },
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
                 { p: 'power_pct', op: '<', v: 40, ask: 'Check REACTOR POWER reads below 40 %.',
                   wait_speed: 10,
                   label: 'REACTOR POWER below 40 %' }],
          hl: ['Load Setpoint', 'Insert'], hl_watch: ['Turbine Load', 'Tavg', 'Reactor Power'] },
      ],
      guard: { never_melted: true, never: [{ p: 'fuel_temp_c', op: '>=', v: 1200 }] },
      outcome: 'Plant stable at 15 MWe, REACTOR POWER near 12 %, AVG COOLANT TEMPERATURE in its band. The shutdown walkthrough takes it to Mode 3.',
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
      purpose: 'Shut the reactor down from low power: take the load off the generator, scram the reactor, and check the steam dump is carrying the heat the fuel still makes. Under 10 plant-minutes.',
      from: 'hot_full_power',
      prereq: ['Reactor at low power, 10 to 20 %, with the turbine on line (auto-checked).'],
      /* THE UPPER BOUND WAS MISSING (#696, owner: "shouldn't we walk down the power instead of
       * just putting load to zero? Coolant temp spikes hard when we just put it to zero."). Only
       * `power_pct > 10` was checked, which a 100 % plant satisfies — this leg's own `from` is
       * `hot_full_power`, so the Walkthroughs list lets a player start it standalone at full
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
        { p: 'power_pct', op: '>', v: 10, text: 'Reactor at power: REACTOR POWER above 10 %' },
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
       * its own 1× because 3b-3d differ. 3 steps, 8 substeps, 9 check-offs (2b is ONE substep with
       * a `cont` row: one gauge per row). New grading, all MEASURED in the step file's
       * "Bring-down record": 2a `scrammed`, 3c STEAM PRESS 1015-1025 psi.
       *
       * STEP 1: `acc` -> one head row. `< 5` became `< 4.5` — OUTPUT is drawn `r0()` (whole MWe),
       * so 4.5-4.99 still draws "5"; 4.5 is the floor of the band that draws "4" (#749). MEASURED,
       * live checklist, full stack: chained from `pwr_lower_power` (seeds 42 and 7) OUTPUT falls
       * 14.6 -> 0.65 MWe inside 0.7 s of the LOAD 0 press, so both thresholds tick on the same
       * broadcast; standalone `hot_full_power` 100.1 -> 0.64 MWe in 1.1 s. Never met on entry
       * (14.6 / 15.6 / 100.1 MWe). */
      steps: [
        { text: 'Take the load off the generator before the scram.',
        why: 'OUTPUT drops to 0 MWe at once and the turbine trips; REACTOR POWER stays near 12 % until the scram, so the scram comes from low power with the generator unloaded.',
          aim: 'The scram is meant to come with no electricity on the generator.',
          control: 'Turbine Load', target: 'OUTPUT below 5 MWe',
          cmd: { action: 'set_load_target', mwe: 0 }, hold: 120, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'mwe_output', op: '<', v: 4.5,
                   ask: 'Set LOAD to 0 MW and wait for OUTPUT to fall below 5 MW.',
                   label: 'OUTPUT below 5 MW' }],
          hl: ['Load Setpoint'], hl_watch: ['Turbine Load', 'Generator Output'] },
        /* STEP 2: his Target ("both rod positions 0 of 627; REACTOR POWER falling below 5 %") is now
         * the check-off, three rows. The two ROD POSITION rows are NEW (control_state, exact
         * integers, `<` latches): MEASURED, chained seed 42, both banks 566/627 -> 411/357 0.8 s
         * after the scram and 0/0 by 3.0 s; standalone 606/627 -> 0/0 inside 3.0 s. Neither is met
         * on entry. The power row `< 5` became `< 4.95` (REACTOR POWER draws one decimal, so 4.95-4.99
         * still draws "5.0"); the tile falls 12.9 -> 2.8 % in 0.8 s, same broadcast either way. */
        { text: 'Shut the reactor down.',
        why: 'A planned scram from low power: both rod banks drop into the core and the chain reaction stops in seconds. The trip stops main feed and aux feed starts by itself, so AUX FEED WATER reads RUNNING (or HOLDING while level is still high). The fuel keeps making about 2 % of full power from decay; the next step checks where that heat goes.',
          aim: 'Hot Standby is a shut-down reactor, and a scram gets it there in seconds.',
          control: 'SCRAM', target: 'both rod positions 0 of 627; REACTOR POWER falling below 5 %',
          cmd: { action: 'scram' }, hold: 60, wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'scrammed', op: '>', v: 0,
                   hl: ['SCRAM'],
                   ask: 'Press SCRAM on the ROD CONTROL card: once to arm it (PRESS TO ARM), then again to scram.',
                   label: 'Reactor tripped: SCRAM reads SCRAMMED / PRESS TO RESET' },
                 { p: 'control_bank_steps', op: '<', v: 0.5,
                   hl_watch: ['Control Rod Position', 'Shutdown Rod Position'],
                   ask: 'Check CONTROL ROD POSITION and SHUTDOWN ROD POSITION both read 0 of 627.',
                   label: 'CONTROL ROD POSITION 0 of 627' },
                 { cont: true, p: 'shutdown_bank_steps', op: '<', v: 0.5, label: 'SHUTDOWN ROD POSITION 0 of 627' },
                 { p: 'power_pct', op: '<', v: 4.95,
                   hl_watch: ['Reactor Power'],
                   ask: 'Check REACTOR POWER is falling below 5 %.',
                   label: 'REACTOR POWER below 5 %' }],
          hl: ['SCRAM'], hl_watch: ['Control Rod Position', 'Shutdown Rod Position', 'Reactor Power'] },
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
         * press — so 3a's "status PRESS" was not what the row graded. STEAM PRESS 1019-1022 psi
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
        { text: 'Put the decay heat on the steam dump: Mode 3, Hot Standby.',
        why: 'REACTOR POWER does not show the decay heat, about 2 % of full power. With the turbine tripped, AUTO puts the steam dump in pressure-holding mode and it carries that heat to the condenser. Hot, at pressure, shut down: Mode 3, Hot Standby.',
          /* cycle layman pass S-3 (2026-10-15): 3b's note calls it expected either way, and the typical route raises it
           * in this step (MEASURED seed 42 standalone, 2064 psia / 559.7 degF; not raised on the chain) -- a consequence of the
           * dump taking the decay heat. */
          /* + pzr_pressure_low (#911): a reactor trip's own tiles no longer light the board, so the dip the trip
           * itself causes dropped this 10x step at 34.6 s (MEASURED, routes harness, standalone, seed 42). */
          expect_alarms: ['cooldown_rate_high', 'pzr_pressure_low'],
          predicts_alarms: ['cooldown_rate_high'], aim: 'With the turbine off line, the steam dump is where the decay heat leaves.',
          hold: 120, wait_hint: false,
          wait_speed: 10, speed_text: true,
          accs: [{ cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_press_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'],
                   ask: 'Press AUTO on the STEAM DUMP card until its status reads STM PRESS.',
                   wait_speed: 1, label: 'STEAM DUMP AUTO lit, status STM PRESS' },
                 { p: 'power_pct', op: '<', v: 0.95,
                   hl_watch: ['Reactor Power'],
                   ask: 'Check REACTOR POWER reads below 1 %.',
                   note: 'Cooldown Rate High (>100 °F/hr) may come in about a minute after the trip, or not at all: either is expected.',
                   label: 'REACTOR POWER below 1 %' },
                 { p: 'steam_pressure_mpa', op: '~', v: 7.0327, tol: 0.0378,
                   hl_watch: ['SG Pressure'],
                   ask: 'Check STEAM PRESS is holding at 1015 to 1025 psi.',
                   label: 'STEAM PRESS 1015 to 1025 psi' },
                 { p: 'steam_dump_valve_pct', op: '>', v: 0.5,
                   hl_watch: ['Steam Dump Opening'],
                   ask: 'Check the STEAM DUMP is open, above 0 %.',
                   label: 'STEAM DUMP open, carrying the decay heat' }],
          hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump', 'Steam Dump Status', 'Reactor Power', 'SG Pressure', 'Steam Dump Opening'] },
      ],
      guard: { never_melted: true },
      outcome: 'Reactor shut down at Mode 3, Hot Standby; decay heat going to the steam dump. The cooldown walkthrough takes the plant to Mode 5.',
    },
    {
      /* `next: 'pwr_heatup'` CLOSES THE ROUND TRIP (2026-09-25, layman pass 5 S-2): the finished
       * card said "The heatup walkthrough takes it back up" and offered no Next, the only cycle leg
       * without one. The pool's chain check (run_checklist_pwr2) asserts each leg names its
       * successor and exempts only the LAST, so a last leg that names the first is legal. */
      id: 'pwr_cooldown', category: 'shutdown', manual_ref: 'PWR-N15', stack_only: true, next: 'pwr_heatup',
      title: 'Mode 3, Hot Standby → Mode 5, Cold Shutdown — controlled cooldown',
      purpose: 'Take a hot, shut-down plant from Mode 3, Hot Standby to Mode 5, Cold Shutdown, ending with residual heat removal (RHR) carrying the heat. About 7 plant-hours.',
      from: 'hot_zero_power',
      prereq: [
        'Plant at Mode 3, Hot Standby: AVG COOLANT TEMPERATURE near 547 °F, PRIMARY PRESSURE 2235 psi, reactor shut down (auto-checked).',
        'RCP FLOW on. Feed: SG FEED in AUTO if you came from the shutdown walkthrough; AUX FEED WATER RUNNING or HOLDING if you start here.',
        'STEAM DUMP in AUTO: it is the heat sink until RHR takes over.',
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
        { text: 'Add the boron a cold core needs before any cooling starts.',
        why: 'Cold water adds reactivity, so a core that is safely shut down hot needs more boron to stay that way cold: 938 ppm at 122 °F. The boron goes in before the cold arrives.',
          aim: 'Cold water makes the chain reaction easier, so the boron goes in first.',
          control: 'Boron control', target: 'BORON reads 938 ppm, ON lit',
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
          note: 'Do not start cooling until BORON CHEM reads 880 ppm.',
          accs: [{ p: 'boron_auto_on', op: '>', v: 0,
                   hl: ['Boron ON'],
                   ask: 'Check ON is lit on the BORON card. If ON is not lit, press ON.',
                   label: 'ON is lit on the BORON card' },
                 { p: 'boron_target_ppm', op: '~', v: 1719, tol: 781.5,   /* 937.5-2500.5 ppm: the "938" floor to the box's ceiling (was 919.5, the "920" floor) */
                   hl: ['Boron Target'],
                   ask: 'Set the boron target to 938 ppm: type it in the BORON card\'s 0-2500 ppm box, press Enter, and check BORON STATUS reads BORATING.',
                   label: 'BORON target reads 938 ppm' },
                 { p: 'boron_ppm', op: '>=', v: 879.5,
                   hl_watch: ['Boron Concentration', 'Boron Status'],
                   ask: 'Wait for BORON CHEM to read 880 ppm or more.',
                   label: 'BORON CHEM 880 ppm or more' }],
          hl: ['Boron ON', 'Boron Target'], hl_watch: ['Boron Status', 'Boron Concentration'] },
        { text: 'Bring pressure under the point where the low-pressure protection can be blocked.',
        why: 'On a running plant falling pressure means a leak, so two protections trip on it. They can only be blocked below 1972 psi. This step only unlocks the next one; it is not the depressurization.',
          aim: 'The plant only lets you block its low-pressure protection below 1972 psi.',
          control: 'Pressure SP', target: 'PRIMARY PRESSURE below 1972 psi',
          /* `< 13.6` (1972.5 psi, which PRIMARY PRESSURE prints as "1972") -> `< 13.593` (1971.5 psi,
           * the floor of "1971"), so the row cannot tick on a tile still reading 1972. */
          wait_hint: false,
          cmd: { action: 'set_pressure_setpoint', mpa: 13.1 }, hold: 1500,
          ramp: [{ action: 'set_pressure_setpoint', arg: 'mpa', points: [15.41, 13.1] }],
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'pressure_mpa', op: '<', v: 13.593,
                   ask: 'Lower SET PZR PRESSURE to 1900 psi and wait for PRIMARY PRESSURE to read below 1972 psi.',
                   note: 'Pressure Relief Valve Open and Pressurizer Pressure Low come in: expected.',
                   label: 'PRIMARY PRESSURE below 1972 psi' }],
          hl: ['Pressure SP'], hl_watch: ['Primary Pressure'] },
        { text: 'Block the protection that would read the cooldown as a leak.',
        why: 'To the protection, pressure falling on a hot plant looks exactly like a leak. STOP keeps the injection pump idle; it does not disarm safety injection, which would still start the pump.',
          aim: 'Left on, it would trip the reactor and start the emergency injection pumps.',
          control: 'Trip Blocks', target: 'PZR PRESS LO-LO and SI REACTOR TRIP read BLOCKED on the TRIP BLOCKS panel; ECCS STOP lit',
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
                   ask: 'Press TRIP BLOCKS on the ROD CONTROL card, then press BLOCK on the PZR PRESS LO-LO row. Check the row reads BLOCKED.',
                   label: 'PZR PRESS LO-LO reads BLOCKED' },
                 { cmd: { action: 'set_trip_block', trip_id: 'si_trip', blocked: true },
                   p: 'si_trip_blocked', op: '>', v: 0,
                   hl: ['Trip Blocks'],
                   ask: 'Press BLOCK on the SI REACTOR TRIP row. Check the row reads BLOCKED.',
                   label: 'SI REACTOR TRIP reads BLOCKED' },
                 { cmd: { action: 'set_hpi', active: false },
                   hl: ['ECCS — Stop'],
                   ask: 'Press STOP on the ECCS (emergency core cooling) card, even if it is already lit.',
                   label: 'STOP pressed on the ECCS card' }],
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
        { text: 'Cool the plant on the steam dump to where residual heat removal (RHR) can take over.',
        why: 'Lower steam pressure means a lower boiling point, and the reactor water follows it down. At 120 psi steam boils at about 341 °F, where RHR can take over. STEAM PRESS falls fast at first and slowly near the end. The controller holds about 60 °F per hour, under the 100 °F per hour limit; a real operator paces this by hand, here the controller does it.',
          aim: 'The steam pressure the dump holds sets the temperature the reactor water follows down.',
          control: 'Dump SP', target: 'STEAM DUMP status STM PRESS; DUMP SETPOINT 120 psi; AVG COOLANT TEMPERATURE below 347 °F',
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
          /* THE CHART THIS LEG IS LED BY (relations plan): STEAM PRESS and the water it drags down, with PRIMARY
           * PRESSURE for the pressurizer's half. No SUBCOOLING MARGIN lane (review 2026-10-15): in Learning mode it traced
           * the true ~289 degF beside a tile pegged at 149 degF, and the pair is STEAM PRESS + Tavg. 4 h, NOT SHORTER: the
           * lesson is the whole curve (STEAM PRESS 1020 -> 120 psi over 208 plant-min, fast at the top, slow at the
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
                   ask: 'Check STEAM DUMP AUTO is lit and its status reads STM PRESS. If not, press AUTO until it reads STM PRESS.',
                   wait_speed: 1, label: 'STEAM DUMP AUTO lit, status STM PRESS' },
                 /* 4b: the box renders whole psi, so "120" is [119.5, 120.5) psi = 0.8274 +/- 0.0035 MPa. */
                 { p: 'steam_dump_setpoint', op: '~', v: 0.8274, tol: 0.0035,
                   hl: ['Dump Setpoint'],
                   ask: 'Type 120 into DUMP SETPOINT and press Enter.',
                   note: 'STEAM DUMP status reads RAMPING while it walks STEAM PRESS down to 120 psi by itself.',
                   wait_speed: 1, label: 'DUMP SETPOINT reads 120 psi' },
                 { p: 'tavg_c', op: '<', v: 174.72,
                   hl_watch: ['Tavg', 'SG Pressure'],
                   ask: 'Watch STEAM PRESS and AVG COOLANT TEMPERATURE fall together, on the tiles and the chart, until AVG COOLANT TEMPERATURE reads below 347 °F.',
                   speed_text: '600×, while you watch them fall.',
                   note: 'Low Coolant Temperature and Shutdown Cooling Not In Service come in: expected.',
                   label: 'AVG COOLANT TEMPERATURE below 347 °F' },
                 /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" -- chart-led,
                  * one graded relation per leg; inbox/670_redesign/relations_plan.md): the steam generator is the only heat
                  * sink, and the steam pressure the dump holds sets the water's temperature through saturation. A `cont` of
                  * 4c, appended so no letter or row index moves. `moves` LATCHES and owes the whole 600 s window, so it
                  * cannot tick on entry. Both channels are board INSTRUMENTS (Hard Rule 1).
                  * MEASURED 2026-10-15, routes harness at 600x, instrument trace every broadcast (60 plant-s apart at 600x):
                  *   - Before DUMP SETPOINT is typed STEAM PRESS sits at 1014-1020 psia: nothing moves, nothing can tick.
                  *   - The row ticks 17.6 plant-min into the step (STEAM PRESS 881 psia) on typical seeds 42 and 7, Continue
                  *     120 s late, and the five mistake routes alike: the window fills at ~10.5 min, then the 5-instant debounce
                  *     costs five 60 s broadcasts. A few seconds of wall after 4b.
                  *   - Every 10 plant-min of the step meets it (394 of 394 windows, seed 42): STEAM PRESS falls 76 psi per
                  *     10 min at the top and 15.5 psi at the bottom while AVG COOLANT TEMPERATURE falls 8.8-10 degF each time
                  *     (the saturation curve flattening, ~9.5 -> ~1.7 psi per degF). Seed 7's thinnest window is 14.9 psi, at
                  *     the step's end, long after the latch. No pegged gauge on either channel (STEAM PRESS 0-1740 psia). */
                 { cont: true, p: 'steam_pressure_mpa', op: 'moves', dir: 'down', v: 0.1034, window: 600,
                   with: { p: 'tavg_c', dir: 'down', v: 2.778 },
                   /* PAST TENSE, NO NUMBERS (review 2026-10-15): the row latches, and by the step's end STEAM PRESS sits flat at
                    * 120 psi, so a present-tense label is false after the tick; and 15 psi is ~0.4 px on the chart's pressure
                    * lane over 4 h, so the label claims only what a player can see. The grading keeps its numbers above. */
                   label: 'AVG COOLANT TEMPERATURE fell as STEAM PRESS fell (tiles and chart)' }],
          hl: ['Steam Dump — Auto', 'Dump Setpoint'], hl_watch: ['Steam Dump Status', 'Tavg', 'SG Pressure'] },
        { text: 'Take the pressure setpoint to the bottom of its range.',
        why: 'Below 1700 psi the heaters have nothing to hold. A real cooldown leaves the setpoint there and lowers pressure with the spray.',
          aim: 'The setpoint box stops at 1700 psi; below that, pressure comes down by hand.',
          control: 'Pressure SP', target: 'SET PZR PRESSURE 1700 psi; PRIMARY PRESSURE below 1770 psi',
          cmd: { action: 'set_pressure_setpoint', mpa: 11.83 }, hold: 1500,
          ramp: [{ action: 'set_pressure_setpoint', arg: 'mpa', points: [13.1, 11.83] }],
          /* 12.2 MPa is 1769.5 psi, already under the "1770" band: the edge stands. */
          wait_hint: false,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'pressure_mpa', op: '<', v: 12.2,
                   ask: 'Lower SET PZR PRESSURE to 1700 psi, as low as the box goes, and wait for PRIMARY PRESSURE to read below 1770 psi.',
                   note: 'Pressure Relief Valve Open comes in again for about five plant-seconds: expected.',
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
        { text: 'Hand pressure control from the heaters to the spray.',
        why: 'Spray condenses steam in the pressurizer and pressure falls. Lowering pressure spends SUBCOOLING MARGIN, how far the reactor water is below boiling, and it has to stay positive.',
          aim: 'The spray lowers pressure only once the heaters stop boiling the water back.',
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
                   ask: 'Press OFF under HEATER.',
                   note: 'Heaters first: left in AUTO they boil the water back and pressure climbs instead of falling.',
                   wait_speed: 1, label: 'OFF lit under HEATER' },
                 { p: 'spray_flow_pct', op: '~', v: 50, tol: 5,
                   hl: ['Pressurizer Spray — Manual'], hl_watch: ['Pressurizer Spray (PZR)'],
                   ask: 'Type 50 in the box under SPRAY and press Enter, then press MANUAL under SPRAY. Not more than 50 %.',
                   label: 'PZR SPRAY at 50 %' },
                 { p: 'pressure_mpa', op: '<', v: 11.131,
                   hl_watch: ['Primary Pressure'],
                   ask: 'Wait for PRIMARY PRESSURE to read below 1615 psi.',
                   note: 'At 50 % pressure falls about 3 psi a second.',
                   wait_speed: 5, label: 'PRIMARY PRESSURE below 1615 psi' }],
          hl: ['Pressurizer Heater — Off', 'Pressurizer Spray — Manual'], hl_watch: ['Pressurizer Heaters (PZR)', 'Pressurizer Spray (PZR)', 'Primary Pressure'] },
        /* "green ring" -> "pulsing ring" — the sibling of the heatup step, same #653 S-8 fix. */
        { text: 'Isolate the accumulators while pressure is inside their window.',
        why: 'The heatup\'s window, in reverse. Above 1615 psi the valve has no power; below 665 psi the nitrogen in the tanks pushes their water into the plant.',
          aim: 'Closed inside the window, the tanks stay full for the next heatup.',
          control: 'Accumulator valve', target: 'ACCUMULATORS tile reads ISOLATED and 100 %',
          cmd: { action: 'close_accumulator_valve' }, hold: 30,
          wait_speed: 1, speed_text: true,
          note: 'The valve symbol sits just above the ACCUMULATORS tile, left of ECCS INJ FLOW. At 50 % spray the window is about 8 plant-minutes.',
          accs: [{ p: 'accumulator_valve_open', op: '<', v: 0.5,
                   ask: 'Close the accumulator valve while PRIMARY PRESSURE is 1615 to 665 psi, and check the ACCUMULATORS tile reads ISOLATED.',
                   label: 'ACCUMULATORS tile reads ISOLATED' }],
          hl: ['Accumulator valve'], hl_watch: ['Accumulators', 'Primary Pressure'] },
        { text: 'Bring pressure under the RHR limit on the spray.',
        why: 'ALIGN on the RHR card refuses above 440 psi. Shut the spray now and pressure bounces back over that. SUBCOOLING MARGIN stays well above 100 °F on this spray.',
          aim: 'RHR cannot be aligned above 440 psi; the spray takes pressure that low.',
          control: '(observe)', target: 'PRIMARY PRESSURE below 413 psi; PRESSURIZER LEVEL below 80 %',
          /* `< 2.85` (413.4 psi, printed "413") -> `< 2.844` (412.5 psi, the floor of "412"). */
          hold: 1200, wait_hint: false,
          wait_speed: 60, speed_text: true,
          note: 'If PRESSURIZER LEVEL climbs past 80 %, lower SPRAY.',
          accs: [{ p: 'pressure_mpa', op: '<', v: 2.844,
                   ask: 'Wait for PRIMARY PRESSURE to read below 413 psi.',
                   label: 'PRIMARY PRESSURE below 413 psi' }],
          /* NO PULSE ON A STEP WHOSE OWN TEXT SAYS "DO NOT SWITCH THE SPRAY OFF" (#653 S-3b,
           * 2026-09-15). This carried `hl: ['Pressurizer Spray (PZR)']` — the ACT-ON-THIS cue on
           * the one control the step tells the player to leave alone, on a step with no `cmd`.
           * The spray moves to `hl_watch` (steady) so it is still marked; `control` is
           * '(observe)', so `stepHlLabels`' fallback produces no press target at all. */
          hl_watch: ['Pressurizer Spray (PZR)', 'Primary Pressure', 'Pressurizer Level'] },
        { text: 'Put RHR in service as the cooldown loop.',
        why: 'ALIGN opens RHR\'s suction valve, allowed only below 440 psi. HX SPLIT, the share of the loop through the heat exchanger, is now the cooldown throttle; 7 % is a gentle start.',
          aim: 'From here to cold, RHR carries the heat out of the plant.',
          control: 'Residual Heat Removal (RHR)', target: 'ALIGN lit on the RHR card; HX SPLIT 7 %',
          cmd: { action: 'set_rhr', active: true }, hold: 60,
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
          accs: [{ p: 'rhr_valve_open', op: '>', v: 0,
                   hl: ['RHR — Align'], hl_watch: ['Primary Pressure'],
                   ask: 'Press ALIGN on the RHR card.',
                   label: 'ALIGN lit on the RHR card' },
                 { cmd: { action: 'set_rhr_hx', pct: 7 },
                   p: 'rhr_hx_fraction', op: '~', v: 0.07, tol: 0.02,
                   hl: ['RHR — HX Split'],
                   ask: 'Set HX SPLIT to 7 %.',
                   label: 'HX SPLIT at 7 %' }],
          hl: ['RHR — Align', 'RHR — HX Split'], hl_watch: ['Residual Heat Removal (RHR)', 'Primary Pressure'] },
        /* ⚠ THE SPRAY STAYS ON HERE. THIS STEP USED TO SHUT IT AND THAT WAS THE #729 BLOCKER
         * (owner playtest #724 item 19, 2026-09-12: "the RHR put itself into ISOLOATE and now i
         * cant complete this step ... I cant put RHR into ALIGN. THIS IS A BLOCKER.").
         *
         * The old `why` said *"The spray is driven by the pumps, so it does nothing once they
         * stop; switching it off afterwards just tidies the lineup."* Both halves are false on
         * this plant. `pwr2_pressurizer.js` SPRAY declares `needs_rcp: true` (the physics) and
         * `rcp_gate_enforced: false` (a DECLARED departure) — so the spray keeps working with the
         * pumps secured, and it is the ONLY pressure control the player has left: the heaters are
         * off from step 6, the Pressure SP dial floors at 1700 psi, and the auxiliary-spray tile
         * was removed from the board by owner direction 2026-08-31.
         *
         * WHAT SHUTTING IT DOES, MEASURED full stack on the player's route (seed 42, 600x,
         * `inbox/724/m19*.js`): the pressurizer SHELL is at 601 degF against a 425 degF fluid and
         * gives back 181 kW with the heaters at 0 and the surge at 0. Pressure reverses from
         * -92 psi/min to +33 psi/min and never stops: the 585 psig RHR autoclosure fires at
         * 610 psig / 274.7 degF (the owner's "273F"), the accumulator speed hold then latches at
         * 684 psia, and the 425 psig open permissive will not let the valve back. Leaving the
         * spray at 50 % instead: pressure falls monotonically 308 -> 21 psia, RHR stays ALIGN,
         * no hold, Mode 5 at 115.5 min. The spray comes off two steps later, cold.
         *
         * `Manuals/04` PWR-N15 already recorded the same trap from the other side — *"shutting
         * the spray first bounces pressure back over the 425 psig block-open permissive —
         * measured, the order is the lesson"* — and the manual never told the operator to shut
         * it. Only this step did. */
        { text: 'Take the reactor coolant pumps off now that RHR is circulating.',
        why: 'The spray stays on: the hot pressurizer shell keeps boiling water off and pushing pressure up. With the heaters off and the setpoint stopped at 1700 psi, the spray is all that removes that heat.',
          aim: 'With RHR circulating, the reactor coolant pumps are only adding heat.',
          control: 'RCP ON/OFF', target: 'RCP FLOW falling',
          cmd: { action: 'set_rcp', running: false }, hold: 60,
          wait_speed: 1, speed_text: true,
          /* NO "LEAVE THE SPRAY ON" ROW OR NOTE (OWNER playtest 2026-09-28: "we dont need to keep saying
           * to leave spray on. the player wont turn it off just because we didnt say to leave it on.").
           * The `why` still says why it stays; step 11's 11c is where it comes off. */
          accs: [{ p: 'pump_flow_pct', op: '<', v: 50,
                   hl: ['RCP — Off'],
                   ask: 'Press OFF beside the reactor coolant pump, above RCP FLOW, and check RCP FLOW falls below 50 %.',
                   label: 'Pumps coasting down' }],
          /* THE CARD, NOT ALSO THE PUMP *(OWNER, 2026-09-09 playtest, #684 §D: "When the RCP is
           * highlighted it should highlight the RCP card not the pump. Currently both get
           * highlighted.")* — his SECOND report of it, after #607 item 1. One label lights one
           * element, so "both get highlighted" is a step naming both: 'RCP Run/Stop' is the
           * card (imrsjyqoq6t) and 'Reactor Coolant Pumps (RCP)' is the pump art on the loop
           * (imrobpq4a70), and their rects overlap. Every other pwr2 RCP step already names
           * the card alone; this was the last one that did not. The pump label STAYS in the
           * vocabulary — the wiring reserves it for watch-the-flow steps. */
          hl: ['RCP — Off'], hl_watch: ['RCP ON/OFF'] },
        /* 25 % WAS OVER THE 100 degF/hr LIMIT THIS STEP'S OWN NOTE CITES (#729, 2026-09-12,
         * owner playtest #724 item 19: "average coolant temperature isnt dropping and if it is
         * it iwll take hours at real time" — he had it backwards, and so did this step).
         *
         * The old `why` claimed *"25 % reaches Mode 5 in about two plant-hours at close to 90 degF
         * per hour, just inside the limit."* MEASURED full stack from this step's own entry state
         * (300.0 degF, RCPs off, spray held, seed 42, `inbox/724/m19f.js`):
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
        { text: 'Cool on RHR into Mode 5, inside the 100 °F per hour limit.',
        why: 'At 8 % COOLDOWN RATE climbs to about 85 °F per hour, then eases off, reaching Mode 5 in about two and a half hours. 9 % reads about 95 °F per hour; 12 % reads about 110 °F per hour and sets off Cooldown Rate High. A higher HX SPLIT cools faster and spends SUBCOOLING MARGIN faster.',
          predicts_alarms: ['subcooling_low'], aim: 'HX SPLIT is the cooldown throttle; COOLDOWN RATE shows what it is doing.',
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
          cmd: { action: 'set_rhr_hx', pct: 8 }, hold: 9300,
          /* the note's "if SUBCOOLING MARGIN falls below 20 degF, press OFF under SPRAY now", replayed
           * on the truth channel (11.1 degC); the live route presses it off the tile. */
          /* LAYMAN PASS 6 (2026-09-26, AGENT-DRAFTED) S-5 / S-2: the spray-off is its own substep
           * (11a) at 30 degF (16.7 degC), graded on the spray and paced at 60x. At 600x the old note's
           * 20 degF watch lasted seconds of wall; the reviewer shut it at 19 degF with pressure at
           * 16 psi, and the next heatup's pumps ran on that plant (S-2). MEASURED (chain, spray off
           * at 30 degF): 32 plant-min into the step; step still 141 min; the cooldown ends at 240
           * psia and the second heatup keeps SUBCOOLING MARGIN above 196 degF. Shut at the step's
           * START instead, pressure climbs to 593 psia, past the RHR limit, and step 15 strands. */
          replay_then: { when: { p: 'subcooling_c', op: '<', v: 25 }, cmd: { action: 'set_spray', open: false } },
          /* `< 93` (199.4 °F, printed "199") -> `< 92.5` (198.5 °F, the floor of "198"). */
          /* LAYMAN PASS 8 (2026-09-26) S-11: `speed_text: true` dropped — 11a and 11b each print their own
           * line, and the step-level one printed "600×." a second time under 11b. */
          wait_speed: 600,
          note: 'Keep COOLDOWN RATE under 100 °F per hour (it reads negative); if Cooldown Rate High comes in, lower HX SPLIT.',
          /* 11a split (#807 item 2, 2026-09-26): the raise was one clause of the spray substep and had no
           * check-off. Graded at the floor of the box's whole-% render of 8 (0.075); at entry it reads 7 (step 9). */
          accs_ordered: true,   // #807 review item 4: the spray press (11c) is not live before the margin (11b)
          accs: [{ p: 'rhr_hx_fraction', op: '>=', v: 0.075,
                   hl: ['RHR — HX Split'], hl_watch: ['Residual Heat Removal (RHR)'],
                   ask: 'Raise HX SPLIT to 8 %.',
                   wait_speed: 1, label: 'HX SPLIT raised to 8 %' },
                 /* #807 REVIEW ITEM 4 (2026-09-26): THE WATCH AND THE PRESS ARE TWO ROWS, IN ORDER. One row
                  * graded on the spray alone was MET by a press at step entry, and 'Pressurizer Spray — Off'
                  * pulsed from entry: the early press the record above says takes pressure past the RHR limit.
                  * Now 11b is the wait (graded on the margin, 16.7 degC = 30 degF), 11c the press, and the OFF
                  * button pulses only while 11c is active (11c's own `hl`, #809). A spray already shut does not satisfy
                  * 11b -- the margin climbs instead -- so 11b's note carries the way back.
                  * 11b TICKS AT 32 degF (17.8 degC), NOT 30: MEASURED, a row at the press threshold itself
                  * STRANDED the step -- the player shuts the spray on the first tile reading under 30 degF,
                  * the margin turns back up before five graded readings have agreed, and 11b never latches
                  * (route `spray_off_at_entry`, 465 plant-min). The margin falls ~0.2 degF a plant-minute
                  * here, so 11c is live about 10 plant-minutes before its press is due.
                  * THE BAND, NOT ITS CENTRE (2026-09-28 review; the #749 rule): the tile draws whole °F
                  * off `subcooling_margin` (the channel this row grades, PARAM_INSTRUMENT), so it first reads
                  * "32" at 32.5 °F. `< 17.78` (32.0 °F) left the row dark for the upper half of the
                  * band while the tile already read what the text asks for; `< 18.0555` (32.4999 °F)
                  * ticks on the first "32". */
                 /* 30 -> 45 °F, 32 -> 47 (2026-12-10, PWR2_VALIDATION section 137.5): the vessel head now cools with the
                  * plant, so the spray boils it near 120 psi, just under 40 °F of margin. Shut at 30, the bubble re-collapses: level
                  * 54 -> 18 %, 89 psi, SUBCOOLING LOW. 40 sat on the boiling point itself. `< 26.388` is 47.4984 °F, the first "47". */
                 { p: 'subcooling_c', op: '<', v: 26.388,
                   hl_watch: ['Subcooling Margin', 'Pressurizer Spray (PZR)'],
                   ask: 'Wait for SUBCOOLING MARGIN to fall to 47 °F.',
                   note: 'Shut the spray much earlier than 45 °F and pressure climbs back over the RHR limit. If OFF is already lit under SPRAY, type 50 in its box, press Enter, then press MANUAL.',
                   wait_speed: 60, speed_text: '60×: at 600× the margin can fall 10 °F between two glances.', label: 'SUBCOOLING MARGIN down to 47 °F' },
                 { p: 'spray_flow_pct', op: '<', v: 1,
                   hl: ['Pressurizer Spray — Off'], hl_watch: ['Subcooling Margin'],
                   ask: 'When SUBCOOLING MARGIN reads below 45 °F, press OFF under SPRAY on the PRESSURIZER (PZR) card.',
                   note: 'Near 40 °F the top of the reactor vessel boils: PRESSURIZER LEVEL jumps up, then drops when you press OFF.',
                   wait_speed: 60, label: 'OFF lit under SPRAY' },
                 { p: 'tavg_c', op: '<', v: 92.5,
                   hl_watch: ['Tavg'],
                   ask: 'Wait for AVG COOLANT TEMPERATURE to read below 199 °F.',
                   wait_speed: 600, label: 'AVG COOLANT TEMPERATURE below 199 °F' }],
          hl: ['RHR — HX Split', 'Pressurizer Spray — Off'], hl_watch: ['Residual Heat Removal (RHR)', 'Pressurizer Spray (PZR)', 'Subcooling Margin', 'Tavg'] },
        /* THE SPRAY COMES OFF HERE, NOT AT THE RCP STEP — see the note on that step. The plant
         * is cold by now, so the pressurizer shell has almost nothing left to give: MEASURED,
         * shutting the spray at 274.7 degF put pressure up 33 psi/min and cost the leg its RHR;
         * shutting it at Mode 5 moves pressure +1 psi per 5 plant-minutes. Since 2026-12-10 step 11 shuts it at 45 °F of
         * margin, so pressure is still climbing here: MEASURED 1 psi a plant-minute, seed 42. */
        { text: 'Shut the spray now that the plant is cold.',
        why: 'With the spray shut, pressure climbs about 1 psi a plant-minute. This is the Cold Shutdown preset\'s lineup: heaters off, spray in hand and shut.',
          aim: 'The pressurizer shell has given up most of its stored heat, so the spray has little left to remove.',
          control: 'Pressurizer Spray (PZR)', target: 'OFF lit under SPRAY',
          cmd: { action: 'set_spray', open: false }, hold: 60,
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'spray_flow_pct', op: '<', v: 1,
                   ask: 'Press OFF under SPRAY on the PRESSURIZER (PZR) card, if step 11 has not already.',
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
        { text: 'Confirm the plant is in Mode 5, Cold Shutdown.',
        why: 'Cold shutdown: water below 199 °F, pumps off, RHR carrying the heat, pressure low with the spray shut. The heatup walkthrough takes it back up.',
          wait_speed: 1, speed_text: true,
          note: 'PRIMARY PRESSURE reads about 290 to 370 psi, climbing about 1 psi a plant-minute.',
          accs: [{ p: 'tavg_c', op: '<', v: 92.5,
                   ask: 'Check AVG COOLANT TEMPERATURE reads below 199 °F.',
                   label: 'AVG COOLANT TEMPERATURE below 199 °F' },
                 { p: 'rcp_running', op: '<', v: 1,
                   ask: 'Check OFF is lit on the RCP FLOW card.',
                   label: 'OFF lit on the RCP FLOW card: the pumps are stopped' }],
          hl: null, hl_watch: ['Tavg', 'Primary Pressure'] },
        /* THE TILE THE TEXT NAMES, NOT THE VALVE *(OWNER, 2026-09-09 playtest, #684 §C: "Mode
         * 3>5 step 14 – this step has you look at the accumulators card but it highlights the
         * accumulator isolation valve. It should highlight the card, not the valve.")*.
         * This does NOT contradict the 2026-09-02 ruling three lines above CONTROL_LABEL_MAP's
         * 'Accumulator valve' entry ("Step 8 should highlight the valve for the accumulator, not
         * the accumulator box itself") — that governs the ACTION step, which asks you to shut a
         * valve. This is a CONFIRM step, and what it asks you to read is the tile. Both labels
         * were already in the vocabulary; only this step pointed at the wrong one. */
        /* `> 99` ticked on a tile printing "99"; `>= 99.5` is the floor of "100", what the step asks
         * the player to read. MEASURED 100.00 % at this step on both routes (the leg's own guard is
         * `< 99` never). */
        { text: 'Confirm the accumulators are still full and isolated.',
        why: 'You isolated the tanks so they would not empty into a depressurized plant. They must still be full when the next heatup opens them inside its window.',
          aim: 'The next heatup opens the tanks again; empty, they are a missing safety system.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'accumulator_volume_pct', op: '>=', v: 99.5,
                   ask: 'Check the ACCUMULATORS tile reads 100 % and ISOLATED.',
                   label: 'ACCUMULATORS reads 100 %' }],
          hl: null, hl_watch: ['Accumulators'] },
        /* HIS SECOND CHECK IS GRADED NOW (2026-09-24): "HX SPLIT is above 0 %" had no row. The HX
         * SPLIT box prints whole per cent, so "above 0" is the floor of "1", 0.5 % (fraction 0.005).
         * `rhr_hx_fraction` is a control-state read, the box's own value. MEASURED 0.12 at this
         * step on both routes; a player who shut the split to 0 is exactly who this row is for. */
        { text: 'Confirm RHR is carrying the heat.',
        why: 'If RHR\'s suction valve shut, the decay heat would have nowhere to go.',
          aim: 'RHR is the only thing removing heat now.',
          wait_speed: 1, speed_text: true,
          accs: [{ p: 'rhr_valve_open', op: '>', v: 0,
                   ask: 'Check ALIGN is lit on the RHR card.',
                   label: 'ALIGN lit on the RHR card' },
                 { p: 'rhr_hx_fraction', op: '>=', v: 0.005,
                   ask: 'Check HX SPLIT reads above 0 %.',
                   label: 'HX SPLIT above 0 %' }],
          hl: null, hl_watch: ['Residual Heat Removal (RHR)'] },
        /* STEP 16 IS NEW (2026-09-25, AGENT-DRAFTED) — OWNER RULING, 2026-09-25, selected "Both A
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
        { text: 'Leave the plant lined up for the next heatup.',
        why: 'Left at 120 psi, the dump would pull STEAM PRESS below 1020 psi and cool the plant just as the heatup needs it held. Resetting the scram moves nothing; it gives the rod drive its power back for the heatup.',
          aim: 'A dump left at 120 psi cools the plant again when the next heatup starts.',
          control: 'Shutdown Bank', target: 'SHUTDOWN ROD POSITION 0 of 627; STEAM DUMP CLOSE lit; DUMP SETPOINT 1020 psi; SCRAM reset',
          /* The INSERT is the STEP `cmd`, not a row `cmd`: a row carrying a `cmd` is latched met by
           * the press itself (`_accsCmdWatch`), so 16a ticked with the bank at 577 of 627 on the
           * first route run — the wait it asks for was never graded. */
          cmd: { action: 'rod_nudge', group_id: 'shutdown_rods', steps: -627, speed: 'fast' },
          hold: 660, wait_hint: false,
          wait_speed: 60, speed_text: true,
          note: 'One INSERT click runs the bank in by itself, about 9 plant-minutes.',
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
                   ask: 'If SCRAM reads SCRAMMED / PRESS TO RESET, press it once: no rod moves while the trip is latched.',
                   label: 'SCRAM no longer reads SCRAMMED / PRESS TO RESET' },
                 { p: 'shutdown_bank_steps', op: '<', v: 0.5,
                   hl: ['Rod Speed — Fast', 'Shutdown Bank — Insert'], hl_watch: ['Shutdown Rod Position'],
                   ask: 'If SHUTDOWN ROD POSITION already reads 0 of 627, the bank is in. Otherwise press FAST on the ROD CONTROL card, click INSERT under SHUTDOWN once, and wait for 0 of 627.',
                   label: 'SHUTDOWN ROD POSITION 0 of 627' },
                 /* `steam_dump_off_mode` since 2026-12-09: `steam_dump_auto < 1` is also met on MAN */
                 { cmd: { action: 'set_steam_dump', mode: 'closed' },
                   p: 'steam_dump_off_mode', op: '>', v: 0,
                   hl: ['Steam Dump — Close'], hl_watch: ['Steam Dump Status'],
                   ask: 'Press CLOSE on the STEAM DUMP card.',
                   label: 'STEAM DUMP CLOSE lit' },
                 { cmd: { action: 'set_steam_dump_setpoint', mpa: 7.03 },
                   p: 'steam_dump_setpoint', op: '~', v: 7.0327, tol: 0.0034,
                   hl: ['Dump Setpoint'],
                   ask: 'With CLOSE lit, set DUMP SETPOINT to 1020 psi.',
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
          /* -600, not the retired pool's -150: securing the RCPs at the RHR handoff puts a
           * MEASURED -535 degC/hr transient on the Tavg indication (loop redistribution as
           * forced flow dies — the procedure's own act, ~1 min, while the leg AVERAGE runs
           * -51 degC/hr). The guard still catches the shock-cool class (a slammed-open HX
           * measured in the -800s on the retired plant). */
          { p: 'tavg_rate_c_per_hr', op: '<', v: -600 },
        ],
      },
      outcome: 'Mode 5, Cold Shutdown: water below 199 °F, RHR carrying the plant, reactor coolant pumps off, accumulators full and isolated, boron at the cold concentration, both rod banks in, the steam dump closed at 1020 psi. The heatup walkthrough takes it back up.',
    },
    /* ============================ THE TMI-2 INCIDENT WALKTHROUGH (#670 Phase 2) ============
     * *(OWNER, 2026-09-08: "plan the building of a three mile island incident walkthrough…
     * These walkthroughs will include another element the last walkthroughs don't have, these
     * ones will automatically trigger failures behind the scenes.")*
     *
     * PLAN: Blueprint/TMI_WALKTHROUGH_PLAN.md (rulings R1-R4, 2026-09-08). CLOCKS: every
     * `story.clock` is NUREG/CR-1250 Vol. II Pt 2 (Rogovin) Appendix II.1, extracted with a
     * verbatim quote per row into inbox/tmi_timeline_sourced.md. 04:00:36 and 04:00:37 are the
     * appendix's own wall clocks; every other clock is DERIVED by adding its elapsed time to
     * 04:00:37. Long-form account and the sources: Manuals/08_ACCIDENT_TMI.md.
     *
     * EVERY PLANT NUMBER BELOW WAS RE-MEASURED FULL-STACK ON THE AUTHORED CLOCKS, 2026-09-09
     * (inbox/tmi_phase2/MEASURED.md; the plan's §8b list). Phase 0's ride used the retired
     * validation §86's minutes; these are the crew's. Nothing had to move: all seven crew
     * commands were ACCEPTED at their sourced second, `beyond_model` never latched in 1,558
     * samples, and the plant reaches 260 min alive.
     *
     * FIVE THINGS THE PLAN ASSUMED THAT MEASURED OTHERWISE — each is carried in the step it
     * belongs to and every one is a plant fact, not a wording choice:
     *
     *  1. THE PORV STICK MUST BE ARMED WITHIN ~21 s OF THE FEED LOSS, so it is authored with
     *     the feed loss (step 1 since the #670 redesign) and NOT on the step that narrates the valve. Measured by
     *     arming at nine different seconds and reading the plant at t+300 s: armed at
     *     0/2/5/10/15/20 s the valve is still open (1045 psia, level 100 %, the accident);
     *     armed at 30/45/60 s the valve had already reseated and the plant sits at 1985 psia
     *     with level 41 % — no accident at all. The valve lifts at 5.5 s and reseats near 25 s.
     *     RE-MEASURED 2026-09-11 for the #693 split, which needed the exact cliff rather than a
     *     bracket: 21 s latches, 22 s does not. See step 3's own note for why 21 seconds is not
     *     a budget the narrated chain can spend.
     *  2. THE TAILPIPE NEVER EXCEEDS THE HOT LEG on this plant, so the plan's step-4 acceptance
     *     ("tailpipe > hot-leg temp") is unsatisfiable: 0 of 1,558 samples. It saturates at
     *     482 °F against a hot leg at 550-630 °F. Graded on an absolute instead — 240 °F, the
     *     sourced alarm point (App. II.1 E20, 239.2 °F), crossed at t+22 s against the report's
     *     30 s.
     *  3. LETDOWN IS ALREADY AT ITS HIGH LIMIT. `hot_full_power` boots with BOTH orifices in
     *     service (`control_state.letdown_orifice_a`/`_b` true) and the board's LETDOWN card
     *     offers nothing above A+B 7 %, so `set_letdown_orifices {a,b}` moves the flow 11.7 gpm
     *     -> 11.7 gpm (#679 corrected the figure from 12.7). The crew's second action of 04:05
     *     cannot be performed here; it is
     *     narrated in step 6 rather than faked (guide P1: never ask for a press that is already
     *     made).
     *  4. THIS BOARD HAS ONE REACTOR-COOLANT-PUMP HANDSWITCH (`sys.pumpTripped`, a single
     *     boolean), so the crew's two securings — loop B at 1 h 13 min, loop A at 1 h 41 min —
     *     are one press. Step 9 is that press, at loop B's clock; loop A's clock (old step 16,
     *     a verification) folded into it in the #670 redesign and lives in its History.
     *  5. RCP FLOW IS USELESS AS THE SECURING'S ACCEPTANCE. It reads 16.4 % before the press
     *     and 16.3 % after (the void has already taken it), and only falls under 10 % at
     *     209 min. What changes at the press is the cavitation alarm, which clears on the next
     *     broadcast — so the step is graded on that plus SUBCOOLING MARGIN reaching the bottom
     *     of its scale, which is what makes the wait real. That second entry was PRESSURIZER
     *     LEVEL below 80 % until #788; see step 9's own note for the measurement that moved it
     *     off a channel two of the four named casualties freeze.
     *
     * PREVIEW-ONLY *(plan R4, ruled)*: `site/flags.js` carries
     * `procedure:pwr_tmi2_incident: 'preview'` until a layman and an operator playthrough both
     * complete it (plan §10 phase 3). It is NOT part of the six-leg operating cycle and names
     * no `next`; `run_checklist_pwr2`'s chain check and `verify_ckl_relevance`'s CYCLE both
     * treat the incident category separately. */
    {
      id: 'pwr_tmi2_incident', category: 'incident', manual_ref: 'PWR-E08',
      story_year: 1979,   // labels each step's story clock (V-4, layman pass 3): it is the 1979 time, not the sim's
      title: 'Three Mile Island Unit 2, 28 March 1979 — the first four hours and the pump restart, as the crew lived them',
      purpose: 'Walk the first four hours of the Three Mile Island Unit 2 accident as the crew lived them: what their board showed, what they concluded, and what they then did. The last step jumps to the pump restart sixteen hours in. The failures arrive on their own. About three plant-hours.',
      from: 'hot_full_power',
      callout: true,   // the step is drawn as an anchored callout on the board (OWNER 2026-10-10)
      prereq: [
        'Plant at Mode 1, At Power: REACTOR POWER near 100 % with the turbine on line (auto-checked).',
      ],
      precond: [
        { p: 'power_pct', op: '>', v: 90, text: 'Reactor at power: REACTOR POWER above 90 %' },
      ],
      /* THE #670 REDESIGN (OWNER RULING, 2026-10-14: "Redesign TMI – two as you recommend" — option 1:
       * restructure to ~11 steps, chart preset, live pair on the deciding cards, recap stating the
       * core uncovered). Twenty steps became TWELVE. Old -> new (1-based):
       *   1+2+3 -> 1 · 4 cut (the turbine trip; its history line folds into 1) · 5 -> 2 ·
       *   6+8 -> 3 (7 cut, the trip-timing divergence is one clause in 1's note, its history folds
       *   into 3) · 9 -> 4 · 10 -> 5 · 11 -> 6 · 12+13 -> 7 · 14 -> 8 · 15+16+17 -> 9 · 18 -> 10 ·
       *   19 -> 11 · 20 -> 12.
       * Twelve, not eleven: the last two each ask for a different press (injection, then the pumps),
       * and one step carries one command.
       *
       * THE REPLAY'S CLOCK IS UNCHANGED: every cut step's `hold` was added to the step it folds
       * into (1: 10 + 6; 3: 6 + 22 + 28; 7: 62 + 130; 9: 1680 + 1800 + 420), so each surviving
       * command is issued at the second it always was and the header's measurements still stand.
       * The per-step measurement notes these steps carried before the redesign are in git:
       * `git show 1508b539:ui/manual_procedures.js`, steps 1-20 of this procedure. The ones that
       * still bind a field on a surviving step are kept below, shortened.
       *
       * NEW FIELDS (read only by the walkthrough card, ui/app.js): `trend` / `window` preset the
       * strip chart from the step on (the latest step at or before the current one wins); `pair`
       * draws a live two-channel row (the deception beats use `pair: true`, PRESSURIZER LEVEL | RCS INVENTORY). */
      steps: [
        /* 1 — 04:00:36 / 04:00:37. Old steps 1, 2 and 3. App. II.1 E1 (polisher), E2 (feed pumps), E3
         * (turbine). FOUR INJECTIONS ON ONE PAUSE: the stuck-valve ARM must land within 21 s of the
         * feed loss (header trap 1: 21 s latches, 22 s does not), and the pause fires the injections
         * one tick after entry and stops the clock, so the window cannot be spent reading.
         * `condensate_polisher_trip` is INDICATOR-ONLY (OWNER RULING 2026-10-10: a scripted event,
         * shown on POLISHER STATUS and narrated). `saw`, not `acc`: peak 2356 psia at t+7.4 s. */
        { text: 'No action. CONDENSATE POLISHER FAILED, main feed pumps tripping. Press Continue to start the clock, then watch FEED FLOW fall.',   // layman pass 2026-10-14 S-5: the clock is stopped here by design (pause), and a player who pressed play instead started the accident before reading step 2
          why: 'With feedwater gone, the only way out for the heat is the pressurizer relief valve.',
          note: 'One trip channel is out of service, so this reactor trips later, on overtemperature, not with the turbine.',
          story: { clock: '04:00:37', line: 'Water in the polisher air line shuts its valves, and both main feedwater pumps trip.',
            saw: 'Both main feedwater pumps tripped and the alarms came in a wall.',
            knew: 'A feedwater transient, which they had drilled.',
            did: 'They took the trip and watched pressure climb.' },
          /* `history`: the History panel's entries for this step, in clock order — the folded steps'
           * own sourced entries, verbatim (#670 redesign), so the chronology keeps every beat. */
          history: [
            { clock: '04:00', saw: 'A routine night, eleven hours into a run near full power. Two men were clearing a blocked condensate polisher in the basement.',
              knew: 'Nothing was wrong with the reactor.', did: 'They carried on with the polisher.' },
            { clock: '04:00:36', saw: 'Water got into the instrument air line to the polisher valves and they shut. The condensate pump lost its flow path and tripped.',
              knew: 'A polisher blockage in the basement. Nothing was wrong with the reactor.', did: 'They carried on clearing the resin.' },
            { clock: '04:00:37', saw: 'Both main feedwater pumps tripped and the alarms came in a wall.',
              knew: 'A feedwater transient, which they had drilled.', did: 'They took the trip and watched pressure climb.' },
            { clock: '04:00:37', saw: 'The turbine tripped, "normal following trip of feedwater pumps".',
              knew: 'The expected consequence of losing feed.', did: 'They moved to the post-trip checks.' },
          ],
          inject: [{ failure: 'anticipatory_trip_failure' }, { failure: 'condensate_polisher_trip' },
                   { failure: 'loss_of_feedwater' }, { failure: 'stuck_porv_open' }],
          pause: true,
          hold: 16,
          saw: { p: 'pressure_mpa', op: '>', v: 16.0 },
          trend: ['pressure', 'pzr_level', 'inventory', 'porv'], window: 1800,
          hl_watch: ['Polisher Status', 'Feed Flow', 'Plant Pressure'] },
        /* 2 — 04:00:37. Old step 5. App. II.1 E4: "Block valves EF-V12A and EF-V12B were closed."
         * Timing-insensitive (armed anywhere in 14-200 s, the accident is unchanged). MEASURED level
         * 65 % -> below 55 % within about 35 s of the feed loss. */
        { text: 'Watch STEAM GENERATOR LEVEL fall below 55 %.',
          why: 'The auxiliary feed pumps run, but their block valves are shut: no water arrives.',
          story: { clock: '04:00:37', line: 'Auxiliary feed pumps start; nobody checks the water gets past the valves.',
            saw: 'The auxiliary feed pumps started automatically, and the board said so.',
            knew: 'The heat sink was being restored.',
            did: 'Nobody checked whether the water was getting past the block valves.' },
          inject: [{ failure: 'afw_failure' }],
          pause_on_met: true,   // S-1 (layman pass 4): held lit 60 wall-s at 1x ran 47 plant-s and step 4's event played out under this card
          hold: 30,
          acc: { p: 'sg_level_pct', op: '<', v: 55 },
          hl_watch: ['AFW', 'SG Level'] },
        /* 3 — 04:00:40. Old steps 6 and 8 (7 cut). App. II.1 E6, E12 ("Light 'off' indicates
         * solenoid deenergized. There is no actual position indicator."), E20 (tailpipe alarm,
         * 239.2 °F). The PHYSICAL stick was armed on step 1; what fires here is the LAMP. The
         * tailpipe never exceeds the hot leg on this plant (header trap 2), so the card names the
         * sourced 240 °F alarm point. One label, one element (#684 §D): the valve's halo already
         * encloses the lamp. */
        { text: 'No action. The relief valve lamp (PORV) reads CLOSED; the orange temperature beside it is above 240 °F. Press Continue.',   // layman pass 4 S-5/S-6: PORV expanded on first use; the unlabelled tailpipe readout named by what the player sees
          expect_alarms: ['hpi_active'],   /* #911: injection is the next beat and can land here, on a player still reading the lamp */
          why: 'The lamp shows the solenoid (the electric opener), not the valve. A hot pipe means steam is still passing.',
          note: 'The orange temperature is the pipe out of the valve. The PORV Open lane on the chart already reads OPEN: the chart shows what the valve is really doing.',   // layman TMI pass 5 S-4 (2026-10-15): the lane read OPEN from step 2 beside the CLOSED lamp, unexplained
          story: { clock: '04:00:40', line: 'The relief valve lifts, is told to shut, and sticks open.',
            saw: 'Pressure reached 2255 psi and the valve opened as designed. It was told to shut at 13 seconds, and its light went out.',
            knew: '"Light off indicates solenoid deenergized. There is no actual position indicator."',
            did: 'They read the dark lamp as a shut valve and moved on.' },
          history: [
            { clock: '04:00:40', saw: 'Pressure reached 2255 psi and the valve opened as designed. It was told to shut at 13 seconds, and its light went out.',
              knew: '"Light off indicates solenoid deenergized. There is no actual position indicator."', did: 'They read the dark lamp as a shut valve and moved on.' },
            { clock: '04:00:45', saw: 'Pressure spiked near 2255 psi and the relief valve opened as designed. Eight seconds in, the reactor tripped on high pressure.',
              knew: 'The plant was doing what a plant does after a feedwater trip.', did: 'They read the trip and moved to the post-trip checks.' },
            { clock: '04:01:07', saw: 'The relief valve light went out at 13 seconds, which means the solenoid lost power. Thirty seconds in, the discharge line alarmed at 239 degrees.',
              knew: 'A hot discharge line was expected for a while after any lift.', did: 'They read the hot pipe as leftover heat and moved on.' },
          ],
          inject: [{ failure: 'porv_indicator_stuck_closed' }],
          pause: true,
          hold: 56,
          hl_watch: ['Relief Valve (PORV)'] },
        /* 4 — 04:02:39. Old step 9. App. II.1 E31. MEASURED: hpi_active at t+63 s; the flow
         * instrument reads exactly 0 until pressure falls below the pump's ~1389 psi head. */
        { text: 'Watch START light on the ECCS (emergency core cooling) card: safety injection starts by itself.',
          expect_alarms: ['hpi_active'],   /* #911: safety injection drops the clock on any board; here it is what the step waits for */
          why: 'Pressure fell through the injection setpoint: the plant is losing water through the PORV.',
          note: 'INJ FLOW reads 0 GPM until pressure falls below about 1380 psi: the pump cannot push against more.',
          story: { clock: '04:02:39', line: 'Pressure drops and emergency injection starts on its own.',
            saw: 'Pressure dropped through 1600 psi and the emergency injection started on its own.',
            knew: 'Pressurizer level was climbing fast at the same time, which their training said meant the system was filling.',
            did: 'They watched the level climb and prepared to stop the filling.' },
          pause_on_met: true,   // S-1 (layman pass 4): held lit 15 wall-s at 1x ran 13 plant-s
          hold: 30,
          /* THE TRIP ROW IS LOAD-BEARING (#670 redesign): it is how `InstructorLayer.legScriptsScram` knows
           * this leg expects its reactor trip (it arrives out of the feed loss on overtemperature, about
           * 55 s in, before this step's injection). Old step 7 carried it; without it the leg drew the
           * #709 unexpected-trip notice and `run_checklist_pwr2` 2ai.1 went red. */
          accs: [{ p: 'hpi_active', op: '>', v: 0, label: 'ECCS START lit: safety injection running' },
                 { p: 'scrammed', op: '>', v: 0, label: 'the reactor has tripped' }],
          hl_watch: ['ECCS', 'HPI/LPI'] },
        /* 5 — 04:03:50. Old step 10. App. II.1 E33. Accepted at 193 s; above 1972 psi the plant
         * revokes the block itself (the `overtaken`). Nothing on this panel is "lit": the button
         * goes red and reads RELEASE? (#670 operator pass 2, S-8). The block does not cover
         * containment pressure (#784). */
        { text: 'Block safety injection (SI): press TRIP BLOCKS on ROD CONTROL, then BLOCK on SI REACTOR TRIP.',   // V-5 (layman pass 3): SI spelled out on first use, guide W3
          crew: true,
          control: 'Trip Blocks', target: 'SI REACTOR TRIP blocked — its button now reads RELEASE?',
          note: 'The red RELEASE? on the SR HIGH FLUX row, SR for SOURCE RANGE, is expected: leave that row alone.',   // layman TMI pass 5 (2026-10-15): the panel's SR row reads red beside the row this step blocks
          why: 'Low pressure can no longer start injection by itself.',   // quality pass 2026-10-14: 'High containment pressure still can' went false at a06c449c -- after the STOP reset no automatic signal restarts injection until P-4 clears (Manuals/03 §11)
          story: { clock: '04:03:50', line: 'Before touching a valve, they block automatic injection.',
            saw: 'Pressurizer level climbing hard while pressure fell.',
            knew: 'Level and pressure were saying opposite things, and level was the gauge they trusted.',
            did: 'They took the automatic injection out of service before touching a valve.' },
          hold: 70,
          accs: [{ cmd: { action: 'set_trip_block', trip_id: 'si_trip', blocked: true },
                   p: 'si_trip_blocked', op: '>', v: 0, label: 'Safety injection (SI) actuation blocked' }],
          overtaken: { p: 'pressure_mpa', op: '>', v: 13.596,   /* 1972 psi exactly */
            label: 'too late to block: PRIMARY PRESSURE is back above 1972 psi',
            text: 'This step is overtaken: PRIMARY PRESSURE has come back above 1972 psi, where the plant takes the safety-injection block away by itself. Go on to the next step.',
            industry: 'SI BLOCK REVOKED — P-11 PERMISSIVE CLEARED ABOVE 1972 PSIG. STEP SKIPPED.' },
          hl: ['Trip Blocks'] },
        /* 6 — 04:05:07. Old step 11. THE DECIDING BEAT, so its reason is drawn inline beside the
         * live pair rather than behind "why?" (plan §1 item 3). The stop is accepted at 198 s; the
         * reset window opens at 125.5 s. The letdown half is narrated (header trap 3). */
        { text: 'Press STOP on the ECCS card. For about a minute after injection starts it is refused: press again.',   // V-6/V-7 (layman pass 3): the board's card name only, and the refusal (up to 52 s, measured) in the line players read
          crew: true,
          control: 'ECCS', target: 'the high-pressure pump stopped, with PRESSURIZER LEVEL still climbing',
          why: 'Soon steam in the loop pushes water up into the pressurizer: level climbs while the water in the plant does not.',   // V-2 (layman pass 3): MEASURED, typical route, the tile reads 48 % falling at step open (T+73 s) and turns up at T+119 s; 'soon' keeps it true when read
   // quality pass 2026-10-14: MEASURED, typical route, HPI still running: inventory 98.2 % flat over 99-129 s while level 40 -> 50 %, so the pair beside this line reads 'steady'; 'the plant empties' contradicted it (on the 120 s-late route it does fall)
          pair: true,
          story: { clock: '04:05:07', line: 'Fearing a solid pressurizer, they cut injection and open letdown.',
            saw: 'Pressurizer level climbing toward the top of its scale, 255 inches and rising, with pressure falling at the same time.',
            knew: '"The condition to avoid at all costs is going solid." A pressurizer full of water leaves nowhere to control pressure from.',
            did: 'They throttled the injection valves, stopped a makeup pump and opened letdown to its high limit.' },
          cmd: { action: 'set_hpi', active: false }, hold: 90,
          pause_on_met: true,   // review of layman pass 4: Continue left lit 60 plant-s and step 7 opened met (0.05 vs 1.1 plant-min)
          acc: { p: 'hpi_active', op: '<', v: 1 },
          /* THE PLAYER WHO KEEPS INJECTION ON (#670 Fable pass, 2026-10-14). MEASURED, live runtime, seed
           * 42, STOP never pressed: RCS INVENTORY 98 % at entry, 74 % at 30 plant-min, 25 % minimum; with
           * STOP pressed it is 98.1 % at the press (late route: about 90 %). Before this the card sat
           * unchanged for six plant-hours. 80 % is under every pressing route and reached about 20
           * plant-min in on the refusing one. The plant answers, then the leg follows the crew. */
          overtaken: { p: 'core_inventory_pct', op: '<', v: 80,
            label: 'injection left on: RCS INVENTORY below 80 % anyway', on_card: true,   // the next card names it (#670): the route the rest of the leg reads
            text: 'Overtaken: injection is still on, and RCS INVENTORY fell below 80 % anyway. Here the open relief valve drains faster than injection refills. The next steps follow the crew.' },
          hl: ['ECCS — Stop'], hl_watch: ['HPI/LPI'] },
        /* 7 — 04:06:28. Old steps 12 and 13. App. II.1 E42 (saturation), E43 (level offscale high),
         * E56 (first pump vibration alarm, four minutes later). The pressurizer-level row has NO
         * RELIEF and that is a fact about the board (#788 adjudication, 2026-09-19: the board has no
         * second measurement of the quantity). Subcooling graded at 1 °F, not 0 — a bifurcation,
         * the standing #543 trap. The vessel drawing is full here and correct: it reads core
         * uncovery, which is 0 at this step (#670 Phase 3, layman S-8). */
        { text: 'Watch PRESSURIZER LEVEL peg at the top, SUBCOOLING MARGIN reach zero, and the pump cavitation alarm come in.',   // layman pass 4: the third row was not in the line players read
          why: 'It reads full while the plant empties: level is not inventory. The coolant is boiling, and steam bubbles reach the pumps (cavitation).',
          note: 'The vessel drawing shows the water around the core, not all the water in the plant. The core is still covered. Injection stays off: after a reset it restarts only when you press START.',   // layman pass 2026-10-14 S-4; re-measured after a06c449c (SI held off until P-4 clears): no automatic restart on any route through 7 plant-h (typical, late, never-close-block-valve)
          /* THE KEEP-INJECTION ROUTE (step 6 overtaken). MEASURED 2026-10-14, routes gate keep_injection, seed 42:
           * injection on for the whole leg, core uncovered 0 % throughout (inventory minimum 78.3 %). */
          route_alt: [{ overtaken: [6], wait_est_s: 6, /* MEASURED 2026-10-15, routes gate keep_injection: 0.1 plant-min (already saturated at entry) */ note: 'The vessel drawing shows the water around the core, not all the water in the plant. The core is still covered. Injection is still on.' }],
          pair: true,
          story: { clock: '04:06:28', line: 'The pressurizer level goes off the top of its scale as the coolant reaches saturation.',
            saw: 'The level indicator went off the top of its scale, past 400 inches.',
            knew: 'Their training said the only credible check on how much coolant was in the system was the pressurizer level.',
            did: 'They kept letdown wide open and injection off, working to bring the level back down.' },
          history: [
            { clock: '04:06:28', saw: 'The level indicator went off the top of its scale, past 400 inches.',
              knew: 'Their training said the only credible check on how much coolant was in the system was the pressurizer level.',
              did: 'They kept letdown wide open and injection off, working to bring the level back down.' },
            { clock: '04:06:28', saw: 'The coolant reached saturation — nothing left between it and boiling — and four minutes later, ten minutes in, the first reactor coolant pump high-vibration alarm came in.',
              knew: '"Indication of voids in system. Apparently not recognized."', did: 'They left the pumps running.' },
          ],
          hold: 192,
          pause_on_met: true,   // S-1 (layman pass 4): held lit 15 wall-s at 1x ran 14 plant-s
          wait_est_s: 66,   // MEASURED 2026-10-15, browser typical route: 68 / 72 s (1.1 / 1.2 plant-min) from entry, two runs; routes gate typical 1.1
          accs: [{ p: 'pzr_level_pct', op: '>=', v: 99, label: 'PRESSURIZER LEVEL pegged at the top of its scale' },
                 { p: 'subcooling_c', op: '<=', v: 0.56, label: 'SUBCOOLING MARGIN at or below 1 °F' },
                 { p: 'rcp_cavitating', op: '>', v: 0, label: 'the pump cavitation alarm is standing' }],
          hl_watch: ['Pressurizer Level', 'Subcooling Margin', 'Reactor Coolant Pumps (RCP)'] },
        /* 8 — 04:08:37. Old step 14. App. II.1 E49/E50. Graded on the LEVEL, not the flow (the
         * level hold throttles auxiliary feed). THE HOLD IS THE 65-MINUTE RIDE to step 9's clock. */
        { text: 'Open the AFW (auxiliary feedwater) block valves: click the valve symbol above the AFW card.',
          control: 'AFW', target: 'STEAM GENERATOR LEVEL back above 5 %, climbing off zero',
          why: 'The auxiliary pumps ran eight minutes into shut valves. This restores the heat sink.',
          wait_hint: 'The relief valve is still open the whole way. The plant takes 600× here; if it drops back to 60× on a pressure swing, press 600× again.',
          story: { clock: '04:08:37', line: 'An operator finds the block valves shut, and opens them.',
            saw: 'Low generator level, low steam pressure and high auxiliary feed discharge pressure — three cues to a blocked line.',
            knew: 'The auxiliary pumps were running. Nobody had checked whether the water was getting past the valves.',
            did: 'An operator found the two block valves shut and opened them.' },
          cmd: { action: 'set_afw_block', open: true }, hold: 3900,
          wait_est_s: 450, wait_est_from: 'cmd',   // 400 -> 450 (2026-12-09, #858): MEASURED from the click 6.9 plant-min at 10x, 8.7 at 600x; the head's steam slows the fall of the header. 600 -> 400 (#912): MEASURED from the click 5.8 plant-min at 10x, 7.7 at 600x, once the debounce ran on plant time at speed. Before: MEASURED 2026-10-15, from the click: browser typical route 541 / 540 s (9.0 plant-min, two runs), routes gate typical 11.5 plant-min; 600 sits between
          /* An `accs` row because a row LATCHES and a bare `acc` does not (2026-12-10): the clock can slow just as the level
           * crosses 5 %, and the gauge's noise then lit Continue and put it out again (1 s and 4 s, routes gate). */
          accs: [{ p: 'sg_level_pct', op: '>', v: 5, label: 'STEAM GENERATOR LEVEL back above 5 %' }],
          hl: ['AFW — Block Valve'], hl_watch: ['AFW', 'SG Level'] },
        /* 9 — 05:13:37. Old steps 15, 16 and 17. App. II.1 E99 (loop B), E111 (loop A), E119. ONE
         * HANDSWITCH on this board (header trap 4); RCP FLOW does not move at the press (trap 5).
         * The wait is graded on SUBCOOLING MARGIN, not pressurizer level (#788: two of the four
         * named casualties freeze that channel; `tavg_sensor_failure` false-ticks this row, the
         * recorded trade). The chart widens to 3 h here so the whole accident fits. */
        { text: 'Once SUBCOOLING MARGIN pegs at -50 °F, press OFF on the RCP FLOW card.',
          crew: true,
          control: 'RCP ON/OFF', target: 'after OFF, the pump cavitation alarm clears',
          why: 'They are cavitating. Stopping them also removes the only thing stirring the core.',
          wait_hint: 'SUBCOOLING MARGIN reaches the bottom of its scale about an hour into the accident. That is the reading to wait for before securing the pumps.',   // MEASURED 2026-10-14, live runtime: 61.0 / 63.8 / 67.7 plant-min (typical / slow / warp)
          wait_first: true,   // the wait comes BEFORE the press — see cklActionPending (ui/app.js)
          /* WATCHED AT 60x FOR THE DRAIN. The relation this leg grades, RCS INVENTORY 84 -> 22 % under a full PRESSURIZER LEVEL, takes
           * 46 plant-min: 46 s of wall here, under 5 s at the 600x rung `CklSpeedHint(3900)` gives. On time, the CORE does not
           * uncover on this step since #896 (the pumps hold froth over it): that is step 11. Pressed 100 plant-min late, 10 s of wall
           * at 600x, it does: 0.46 uncovered before OFF (MEASURED 2026-12-09). */
          wait_speed: 60,
          note: 'SUBCOOLING MARGIN sits at 0 °F for about 40 plant-minutes, then drops to -50 °F in about six. Watch RCS INVENTORY on the chart fall past half while PRESSURIZER LEVEL reads 100 %. The vessel drawing empties only above the core: the pumps keep froth moving through it.',   // RE-MEASURED 2026-12-09 (#858/#896), routes gate at 10x, seed 42: uncovered 0.00 until OFF, then 0.02 at 2.4 plant-min and 0.79 at about 14   // layman pass 4 S-2 (MEASURED browser typical: 0/-1 °F T+13.2 to about T+50, then -9 -> -50 °F T+51.2 to T+56.3) and S-3 (the green the player read as water is the downcomer)
          pair: true,
          trend: ['pressure', 'pzr_level', 'inventory', 'uncovered', 'porv'],
          window: 10800,
          story: { clock: '05:13:37', line: 'The pumps shake badly; they stop loop B, then loop A.',
            saw: 'Rising vibration on the loop B pumps, with flow and amperage falling away.',
            knew: '"Further operation could cause severe damage." The pumps had been running without suction head for an hour.',
            did: 'They stopped the loop B pumps, and the loop A pumps 28 minutes later.' },
          history: [
            { clock: '05:13:37', saw: 'Rising vibration on the loop B pumps, with flow and amperage falling away.',
              knew: '"Further operation could cause severe damage." The pumps had been running without suction head for an hour.',
              did: 'They stopped the loop B pumps, and the loop A pumps 28 minutes later.' },
            { clock: '05:41:37', saw: 'All four pumps off, and the loops going quiet.',
              knew: 'They believed the system was full, because the pressurizer had said so for the better part of an hour.',
              did: 'They kept feeding the steam generators and waited for a picture that made sense.' },
            { clock: '06:11:37', saw: 'The loop A hot leg read off the top of its scale, so the average coolant temperature could not be shown correctly.',
              knew: 'Instruments were reading past their limits and the printer was hours behind.',
              did: 'They went on treating pressurizer level as the measure of how much water was in the plant.' },
          ],
          wait_est_s: 2500,   // S-2 (layman pass 4): MEASURED typical route, entry to the peg: routes gate 40.1, browser 43.1 plant-min
          cmd: { action: 'set_rcp', running: false }, hold: 3900,
          /* THE PRESS IS GRADED, NOT ONLY ITS EFFECT (#670 Fable pass, 2026-10-14): the cavitation alarm has a
           * second cause (pump flow decaying on its own), so on a route that never pressed OFF this step
           * ticked and the recap described a press nobody made. The `cmd` row needs the OFF button itself. */
          /* THE RELATIONSHIP THIS LEG TEACHES (OWNER RULING, 2026-10-14: "Change as you recommend" — chart-led, one
           * graded relation per leg; inbox/670_redesign/relations_plan.md): level is not inventory. `moves` LATCHES and
           * owes the whole 600 s window, so it cannot tick on entry. MEASURED, routes harness, seeds 42 and 7 (identical
           * to 0.1): RCS INVENTORY 73.9 % at entry, the row ticks 9.8 plant-min in at 57.2-57.7 % with PRESSURIZER LEVEL
           * 100 % (minimum before the tick 99.6 %), largest 600 s fall 16.6-17.0 points on typical / pumps off at entry /
           * pumps off an hour late / block valve late, 15.2 on the 120 s-late route (entry 56.9 %). The plan's 80 % was set
           * off the level's step-long minimum (86.9 % late), which falls only AFTER the latch; 90 % is the honest
           * "still reads full". Overtaken routes (injection kept on, block valve early) leave in 0.3-0.6 plant-min.
           * Hard Rule 1: RCS INVENTORY is true state with no plant instrument, as step 6's `overtaken`; Learning mode
           * draws it on the chart (Realistic mode is not built).
           * `implied_by` SUBCOOLING MARGIN: A PLAYER WHO REACHES THIS STEP LATE HAS ALREADY WATCHED THE DRAIN ON STEP 8.
           * MEASURED, routes `afw_late` (the AFW valve clicked an hour late, real time, at 1x): step 8 runs 80.5 plant-min,
           * inventory 97 -> 15 % with the level at 99.3 % or more until 33 % inventory -- all before this step; here it
           * rises 14.5 -> 20.9 % and drifts down 2 points per 10 plant-min, the row never latches, and the step stranded
           * 195 plant-min. The authored replay is that route too (step 8 holds 3900 s; entry at 11 % inventory). The peg
           * at -50 °F is the plant's own proof the loop boiled down (inventory 22 % or less at the peg on every route
           * measured); on the routes that reach this step in time the row latches first, 30 plant-min before it. */
          accs: [{ p: 'core_inventory_pct', op: 'moves', dir: 'down', v: 10, window: 600, with: { p: 'pzr_level_pct', op: '>=', v: 90 }, implied_by: 'subcooling_c',
                   label: 'RCS INVENTORY on the chart fell 10 points or more over 10 plant-minutes while PRESSURIZER LEVEL read 90 % or more.' },   // S-4 (layman pass 4): past tense, true after the latch; "over 10 plant-minutes" says why it waits (the window must fill). The with-test is graded at the latch, not throughout. Grading unchanged
                 { p: 'subcooling_c', op: '<=', v: -27.778, label: 'SUBCOOLING MARGIN pegged at -50 °F' },
                 { cmd: { action: 'set_rcp', running: false }, label: 'OFF pressed for the reactor coolant pumps',
                   wait_speed: 1 },   // THE WAIT IS OVER: REAL TIME FOR THE PRESS (layman TMI pass 5, S-1, 2026-10-15). Without a rung of its own this row inherited the step's 60x, so a player who looked away when the margin pegged lost RCS INVENTORY 24 -> 20 % before pressing OFF. A per-row rung is the substep hand-over the startup legs already use.
                 { p: 'rcp_cavitating', op: '<', v: 1, label: 'after OFF: the pump cavitation alarm clears' }],
          /* THE BRANCH WHERE INJECTION WAS KEPT ON (step 6 overtaken). MEASURED, routes gate, seed 42: injection
           * holds the loop at saturation (pressure 337-510 psia), SUBCOOLING MARGIN reads 0 and never pegs, and
           * the step stranded for 195 plant-min. Injection is off on this step on every route that pressed STOP. */
          /* ...AND THE BRANCH WHERE THE BLOCK VALVE WAS CLOSED EARLY (`or`, quality pass 2026-10-14). MEASURED, routes gate
           * block_valve_early, seed 42: closed at step 9 entry (17 plant-min), pressure holds near 1,026 psia, SUBCOOLING
           * MARGIN sits at 0 and never pegs: a 195 plant-min silent strand before this. */
          overtaken: { p: 'hpi_active', op: '>', v: 0, or: [{ p: 'block_valve_open', op: '<', v: 1 }],
            label: 'SUBCOOLING MARGIN cannot reach -50 °F with injection on or the relief line closed', on_card: true,
            text: 'Overtaken: with injection on or the relief line already closed, SUBCOOLING MARGIN never reaches -50 °F here, so the pumps stay on. Go on to the next step.' },
          hl: ['RCP — Off'], hl_watch: ['RCP ON/OFF', 'Subcooling Margin'] },
        /* 10 — 06:18:37. Old step 18. App. II.1 E122/E124 and Vol I p. 31. ONE CLICK, and the symbol
         * is LEFT of the PORV (#670 Phase 3, layman S-1: there is no confirm; a second click reopens
         * it). No point estimate: 3.1 to 175 plant-minutes on measured routes. */
        { text: 'Close the PORV block valve: click the valve left of the PORV, once.',
          control: 'PORV Block Valve', target: 'the PORV tailpipe temperature falling below 400 °F',
          why: 'It isolates the stuck-open relief line: the first move of the morning that stops the leak.',
          note: 'Until it is closed, nothing recovers: the plant keeps draining through the relief line.',   // MEASURED 2026-10-14 (a06c449c, never closed): RCS INVENTORY 22 % -> 8 % over 6 plant-h, no alarm about the core
          wait_est_s: false,
          wait_hint: 'The tailpipe reads below 400 °F within about ten plant-minutes of the click. PRIMARY PRESSURE barely moves: it stays low until injection returns.',   // MEASURED 2026-10-14, routes gate + live runtime, seed 42: row ticks 9.0 / 11.0 plant-min after entry (typical / 120 s late); pressure 737 / 725 psia at the tick
          /* RE-GRADED (#670 Fable pass, 2026-10-14). The old rows were PRIMARY PRESSURE above 750 psi AND the
           * tailpipe below 400 °F. MEASURED on a06c449c, live runtime, seed 42, typical route: the close at
           * 719 psia, then pressure 735 / 741 / 744 psia at 3 / 24 / 70 plant-min after it, never 750 in 6
           * plant-h -- the step stranded. It passed before only because injection used to restart by itself
           * (fixed in a06c449c) or because a route reached the click above 750 psi, which made the row hollow.
           * The tailpipe falls 472 -> 381 °F in the first 3 plant-min. The press is graded too: the valve
           * symbol toggles, so a second click reopens it and the tailpipe row would not notice at once. */
          /* KEEP-INJECTION ROUTE. MEASURED 2026-10-14, seed 42: at entry (45 plant-min) RCS INVENTORY 116 %; the
           * click at 46.3, PRIMARY PRESSURE 377 -> 2004 psia by 54.3. With the valve never closed (WR_OVERRIDE
           * '#10' observe) the core first uncovers at 168 plant-min, 122 min after entry; maximum 74 %. */
          route_alt: [{ overtaken: [6],
            note: 'Injection is keeping up for now. Left open, the relief line outruns it again about ten plant-minutes on.',
            wait_hint: 'The tailpipe reads below 400 °F within about ten plant-minutes of the click. With injection on, PRIMARY PRESSURE climbs to near 2,000 psi in about eight.' },
            /* THE EARLY-CLOSE ROUTE (step 9 overtaken on the closed relief line; keep-injection matches the entry above first).
             * MEASURED 2026-10-14, routes gate block_valve_early, seed 42: closed at 17.2 plant-min, step 10 done 10.0 plant-min
             * after entry, on the position row and the tailpipe. */
            { overtaken: [9],
              note: 'If it is already closed, do not click it again: a second click reopens it.',
              wait_hint: 'The tailpipe reads below 400 °F about ten plant-minutes after the valve closes.' }],
          story: { clock: '06:18:37', line: 'A fresh shift supervisor reads the hot relief line and orders it blocked.',
            saw: 'The relief line discharge running about 30 degrees hotter than the safety valve discharge lines.',
            knew: 'A relieving shift supervisor set the pressurizer level aside and read the temperatures instead. His conclusion was that the relief valve was leaking.',
            did: 'He ordered the block valve shut, and pressure began to rise within minutes.' },
          cmd: { action: 'close_block_valve' }, hold: 3720,
          /* PRESS OR POSITION (quality pass 2026-10-14): the symbol TOGGLES (pwr_board_wiring imrppb3kuav), so a player who
           * closed the valve before this step would REOPEN it with the card's one click and the press-only row never ticked.
           * The position latches the row for them; a reopen after it still leaves the tailpipe row unmet. */
          accs: [{ cmd: { action: 'close_block_valve' }, p: 'block_valve_open', op: '<', v: 1, label: 'PORV block valve closed' },
                 { p: 'porv_tailpipe_temp_c', op: '<', v: 204.44, label: 'PORV tailpipe temperature below 400 °F' }],
          hl: ['PORV Block Valve'], hl_watch: ['Primary Pressure'] },
        /* 11 — 07:20:37. Old step 19. App. II.1 E167; not sustained historically. PRESS START
         * UNCONDITIONALLY (TMI layman pass 2026-10-10, S-1): a `cmd` step is held at 1× until its
         * command is seen, and with WARP on step 10 injection is often not yet running here. */
        { text: 'Press START on the ECCS card to restart injection.',
          control: 'ECCS', target: 'SUBCOOLING MARGIN back above 10 °F',
          why: 'Injection puts the water back. With it off, RCS INVENTORY barely moves.',   // MEASURED 2026-10-14 (a06c449c): 21.6 -> 20.5 % over 80 plant-min with the block valve shut and injection off; nothing restarts it by itself. Early-close route (block_valve_early): 73.5 -> 75.7 % over 10 plant-min. Was 'stays near 20 %', false on that route (quality pass)
          /* THE CORE UNCOVERS HERE, SO IT IS WATCHED AT 60x. MEASURED 2026-12-09, seed 42, 10x: 0.02 uncovered at 60 plant-min, 0.79
           * at 71, under 0.02 from 92. At 600x that is about 3 s of wall. */
          wait_speed: 60,
          note: 'It gets worse first: with the pumps stopped the froth settles, and within about ten plant-minutes up to 80 % of the core stands dry. It is covered again about 40 plant-minutes after START.',
          wait_hint: 'Watch SUBCOOLING MARGIN, not the pressure. It can take up to 100 plant-minutes.',   // layman pass 2026-12-10, S-5: 98 there. 2026-11-12, the core heat-up physics: the time to +10 °F is now route-dependent (MEASURED 38 plant-min on the routes gate's typical route, 96 on a 1x probe pressing 3 s after each cue), so the card states none
          // KEEP-INJECTION ROUTE. MEASURED 2026-10-14, seed 42: injection already on, the step done 2.5 plant-min after the press
          route_alt: [{ overtaken: [6], wait_est_s: 30, wait_est_from: 'cmd',   /* MEASURED 2026-12-09 (#858): 0.3 plant-min from the press, the margin already above 10 °F (was 2.5) */ wait_hint: 'Injection is already on here and SUBCOOLING MARGIN is high, so the step ticks once START is pressed.', note: 'The pumps never stopped here, so the core stayed covered.' },
            // EARLY-CLOSE ROUTE. MEASURED 2026-10-14, block_valve_early, seed 42: step 11 done 45.0 plant-min after entry
            { overtaken: [9], wait_est_s: 2580, wait_est_from: 'cmd',   /* MEASURED 2026-10-15, routes gate block_valve_early: 43.0 plant-min from the press */ wait_hint: 'Watch SUBCOOLING MARGIN, not the pressure. Here it takes about three-quarters of an hour of plant time to reach +10 °F.', note: 'The pumps never stopped here, so the core stayed covered.' }],
          story: { clock: '07:20:37', line: 'They start an injection pump by hand.',
            saw: 'Pressure low enough to justify starting the emergency systems by hand.',
            knew: 'The tank the injection water comes from had alarmed low, so injection felt like something to spend carefully.',
            did: 'They started a makeup pump, and stopped it again 17 minutes later.' },
          /* hold 3600 -> 7200 (#768, 2026-11-19): the REPLAY's dwell, not the player's (the live step waits for its
           * row). MEASURED, the authored replay from step entry to SUBCOOLING MARGIN > 10 °F: 1,577 s on Node 22,
           * 5,738 s on Node 24 (CI) -- the 1/T Doppler plant reaches step 9's end with less water on one runtime, and
           * the refill at ~1,020 psia sits saturated until inventory passes ~98 %. 3600 covered only the fast branch
           * (CI run 44450025204 red: margin 0, then pumps restarted at 79.99 %). The live rung is unchanged:
           * RD.CklSpeedHint picks 600x for any hold up to 18,000 s. Live routes on Node 24: 69/69. */
          cmd: { action: 'set_hpi', active: true }, hold: 7200,
          wait_est_s: false,   // was 6150 (MEASURED 2026-10-15); route-dependent since the core heat-up physics (2026-11-12), see the hint above
          accs: [{ cmd: { action: 'set_hpi', active: true }, label: 'START pressed for high-pressure injection' },   // the press, not only the margin (#670 Fable pass: the margin row had a second cause)
                 { p: 'subcooling_c', op: '>', v: 5.56, label: 'SUBCOOLING MARGIN back above 10 °F' }],
          hl: ['ECCS — Start'], hl_watch: ['HPI/LPI', 'Subcooling Margin'] },
        /* 12 — the epilogue, on the sourced 19:50:37 restart (App. II.1 E347). The recovery is the
         * plant's and takes about half an hour; the 40 seconds is the pumps' (#670 operator pass 2,
         * S-5). The declared gap (plan §2, R2 ruled) is in the `why`. */
        { text: 'Press ON on the RCP FLOW card to restart the reactor coolant pumps.',
          control: 'RCP ON/OFF', target: 'RCP FLOW back above 80 %',
          why: 'Radiation and the hydrogen burn are not modelled; everything before this was.',   // 2026-11-12: core damage IS modelled on this path now (pwr2_fuel uncovered region)
          story: { clock: '19:50:37', line: 'In 1979 this came sixteen hours in; this plant gets here sooner. A pump runs and core cooling returns.',   // layman pass 2026-10-14 S-6: the old line read as the sim's own clock, beside a board reading about T+04:25
            saw: 'Nearly sixteen hours in, a pump started and ran satisfactorily. Core cooling was established.',
            knew: 'Almost nothing about the state of the core. The instrument that would have told them did not exist.',
            did: 'They kept the pump running. "All will grope in bewilderment for another whole day before the truth strikes."' },
          cmd: { action: 'set_rcp', running: true }, hold: 400,
          wait_est_s: 36, wait_est_from: 'cmd',   // MEASURED 2026-10-15, browser typical route: 36 / 25 s (0.6 / 0.4 plant-min) from the press, two runs; routes gate typical 0.4
          accs: [{ cmd: { action: 'set_rcp', running: true }, label: 'ON pressed for the reactor coolant pumps' },   // the press: on a route that never stopped the pumps, RCP FLOW already read 100 % and the step ticked in 0.0 plant-min (#670 Fable pass)
                 { p: 'pump_flow_pct', op: '>', v: 80, label: 'RCP FLOW back above 80 %' }],
          hl: ['RCP — On'], hl_watch: ['RCP ON/OFF', 'Subcooling Margin'] },
      ],
      guard: { never_melted: true },
      /* 1979, THE TOP OF THE CORE: NUREG/CR-1250 Vol. II Pt 2, first uncovered 'between 1 hour 42 minutes and 1 hour 52 minutes', and 'The
       * top of the core remained uncovered until about 3 hours 20 minutes'. The recap states no duration for this plant: more than half
       * dry for 13 plant-min on the typical route, 42 with the block valve half an hour late, undamaged on both. */
      /* RE-MEASURED 2026-12-09 (#858, #859, #896), routes gate at 10x, seed 42: inventory under 50 % at 31.5 min, 22 % at the
       * pump stop with the level at 90 %; uncovered 0 until then, max 0.79, more than half for 13 min (67-79), under 2 % from
       * 92; cladding peak 907 degF, 1,908 with the block valve left open half an hour. Injection kept ON and the block valve
       * never shut: uncovered 0 for 6.8 plant-hours, inventory low of 33.4 % at 4 plant-hours. The pre-#896 numbers below read
       * the void proxy, which called a core wet by pumped froth uncovered. */
      /* RE-MEASURED 2026-10-14 after a06c449c and the Fable re-grade (live runtime, seed 42; typical / every press and
       * Continue 120 s late): inventory at STOP 98.1 / 95.2 %; below 50 % at 32 / 35 min; at the pump press 22.4 / 22.1 %,
       * PRESSURIZER LEVEL 90.3 / 89.6 % (Fable's route, pressed at the first -50 degF reading on 228d1a73: 84.0 %, hence
       * 'above 80 %'); core uncovered max 93.6 / 95.6 %; at least half uncovered 36-82 / 39-93 min (46 / 54 min; the
       * 138 min below was the self-restart era, so the recap says '45 minutes or more'); clad 543-587 degF above 90 %
       * uncovered; inventory above 100 % 91 / 95 min after the START press. Injection kept ON with aux feed restored at 8.5 /
       * ~23 min: max 72.2 / 74.1 % uncovered, minimum inventory 32.6 / 31.2 %. The numbers below are the first pass's.
       * THE RECAP (#670 redesign). MEASURED 2026-10-14 on three routes through the LIVE checklist runtime
       * (seed 42; typical = every press at once, 60x then 600x from step 8; slow = every press and
       * Continue 120 plant-s late, 60x; warp = 600x throughout): peak sample 2302 psia at 18 s; HPI on by
       * 1.6 min; inventory at the STOP press 98.2 / 90.5 / 91.0 %, level pegged 1.7 min after it
       * (typical; already pegged on the others); inventory below 50 % at 32.0 / 37.5 / 37.2 min and
       * 20.6 / 22.2 / 21.2 % at the pump press, level 85.1 / 90.2 / 89.6 %; core uncovered 92.9 /
       * 92.0 / 92.7 % at the press, max 93.1 %; at least half uncovered 36.0-174.0 / 43.1-175.2 /
       * 43.7-176.7 min (138 / 132 / 133 min); clad 587-592 degF at 93 % uncovered; inventory 105.9 /
       * 106.1 / 106.4 % at 250-254 min. 1979: NUREG/CR-1250 Vol. I p. 18, 'serious core damage
       * begins ... until the 12-foot fuel bundles are more than half uncovered.' */
      outcome: 'What happened, link by link, as measured on this plant:\n1. Feed lost: the heat had nowhere to go. Pressure jumped past 2300 psi and the relief valve lifted, as designed.\n2. The valve stuck open. Its lamp read CLOSED, because the lamp shows the solenoid, while the pipe under it ran hot.\n3. Pressure fell and injection started by itself, within two minutes.\n4. Steam in the loop pushed water up into the pressurizer, so the level rose while the plant emptied. Injection was stopped with RCS inventory still above 90 %, and the level pegged at 100 % within two minutes.\n5. With the valve open and injection off, inventory fell below 50 % about half an hour in and to about 22 % by the time the pumps came off, while PRESSURIZER LEVEL still read above 70 %. Until then the pumps kept froth moving through the core. Once they stopped, more than 70 % of it uncovered.\n6. Closing the block valve stopped the leak, and injection put the water back.\nIn 1979 the top of the core stood dry for about an hour and a half, and that wrecked it. Here the core uncovered too, and the cladding heated until the water came back.\nOne difference to keep: on this plant, injection left on with the pumps running keeps the core covered, even with the relief valve open (chapter 08, section 6.0).',
      /* THE KEEP-INJECTION RECAP (step 6 overtaken). MEASURED 2026-10-14, routes gate keep_injection, seed 42: RCS
       * INVENTORY 79.9 % at the overtake (23.4 plant-min), aux feed restored at 24.5, pressure 1029 -> 378 psia and
       * inventory 78.4 -> 116.2 % by 44 plant-min, core uncovered 0 % throughout; block valve at 46.3, solid at 2486-2499
       * psia from 58.8. Block valve never closed instead (WR_OVERRIDE '#10' observe): first uncovery at 168 plant-min,
       * maximum 74 %, minimum inventory 31.2 % (the chapter 08 section 6.0 figures). The STOP recap above, re-measured
       * the same day on typical / pumps_off_late / block_valve_late: inventory below 50 % at 31.5 plant-min on all
       * three; at the pump press 22.5 / 18.0 / 22.5 %, PRESSURIZER LEVEL 90.5 / 74.5 / 90.5 %, uncovered 91.9 / 93.4 /
       * 91.9 %; at least half uncovered 57 / 69 / 78 min; clad peak after 10 plant-min 584 / 610 / 604 degF;
       * inventory above 100 % 91 / 91 / 92 min after START. */
      route_alt: [{ overtaken: [6], outcome: 'What happened, link by link, as measured on this plant:\n1. Feed lost: the heat had nowhere to go. Pressure jumped past 2300 psi and the relief valve lifted, as designed.\n2. The valve stuck open. Its lamp read CLOSED, because the lamp shows the solenoid, while the pipe under it ran hot.\n3. Pressure fell and injection started by itself, within two minutes.\n4. Steam in the loop pushed water up into the pressurizer, so the level pegged at 100 % while the plant emptied. You kept injection on, and RCS INVENTORY still fell below 80 %: the open relief valve drained faster than injection refilled.\n5. Once aux feed was back, the loop cooled and its pressure fell, injection delivered more, and inventory climbed past 100 % with the core still covered.\n6. Closing the block valve stopped the leak. With injection still on, the plant filled solid and pressure climbed to about 2,500 psi.\nIn 1979 the crew cut injection here, the fuel bundles boiled more than half dry, and serious core damage began.\nOne difference to keep: on this plant, injection left on with the pumps running keeps the core covered, even with the relief valve open (chapter 08, section 6.0).' },
        /* THE EARLY-CLOSE RECAP (step 9 overtaken on the closed relief line). MEASURED 2026-10-14, routes gate block_valve_early,
         * seed 42: block valve closed at 17.2 plant-min (RCS INVENTORY about 73 %), minimum inventory 73.2 %, core uncovered 0 %
         * throughout; START at 27.5, inventory above 100 % by about 62 (about 35 plant-min after START). */
        { overtaken: [9], outcome: 'What happened, link by link, as measured on this plant:\n1. Feed lost: the heat had nowhere to go. Pressure jumped past 2300 psi and the relief valve lifted, as designed.\n2. The valve stuck open. Its lamp read CLOSED, because the lamp shows the solenoid, while the pipe under it ran hot.\n3. Pressure fell and injection started by itself, within two minutes.\n4. Steam in the loop pushed water up into the pressurizer, so the level rose while the plant emptied. Injection was stopped with RCS inventory still above 90 %, and the level pegged at 100 % within two minutes.\n5. You closed the block valve early, with RCS INVENTORY still above 70 %. The leak stopped and the core never uncovered.\n6. Injection put the water back: inventory was above 100 % about 35 plant-minutes after START.\nIn 1979 the block valve stayed open for more than two hours, the fuel bundles boiled more than half dry, and serious core damage began.' }],
    },
    /* ============================ TMI-2: THE ROAD TO CORE DAMAGE ============================
     * *(OWNER, 2026-11-12: "design and implement a three mile island incident walkthrough. This
     * is different from the current scenario. This will not use the popup idea ... It should
     * explain events before they happen (generally) and highlight the important sections of the
     * diagram ... a player will walk away understanding the sequence of events that caused the
     * meltdown up to the point of the meltdown. Be concise in your text.")*
     *
     * A SECOND LEG ON THE SAME NIGHT, NOT A REWRITE OF `pwr_tmi2_incident`. That one is the
     * crew's four hours and the recovery, drawn as a board callout; this one is the causal
     * chain in the right column (no `callout`): relief valve open, injection off, pumps off,
     * cladding past 2,200 degF, then (since the 2026-11-13 playtest) the two actions that ended
     * it, the block valve and injection. Thirteen steps, organised around five `ideas`.
     *
     * EVERY CARD IS WHAT / WHY / NEXT: `text` (the action or the thing to watch), `why` (the
     * card's always-drawn Background, one or two sentences; no `aim`, so the reason is said once)
     * and `ahead`.
     * EVERY CARD BUT THE LAST FORECASTS (`ahead`, headed "What happens next"): the clock is
     * stopped whenever Continue lights on a rapid beat (`pause_on_met`), so the player reads
     * what the next Continue lets happen before it happens.
     *
     * HISTORY IS ONLY WHAT `Manuals/08_ACCIDENT_TMI.md` ALREADY SOURCES (NUREG/CR-1250 App. II.1
     * and Vol. I): the source corpus is not in the tree this was authored in, so every
     * historical claim on a card is one that chapter makes, in its words where it hedges. Clocks are that chapter's.
     *
     * THE PLANT SHOWS THE LAST LINK SINCE THE CORE HEAT-UP PHYSICS (2026-11-12, OWNER: "add a
     * proper meltdown ability to the physics"). Before it, the crew's actions left the core 93-96 %
     * uncovered and the cladding at 626 degF for six plant-hours (a tripped pump never stopped and
     * the homogeneous loop kept carrying steam through the generator). Now the pumps coast to
     * rest, the siphon is broken by steam, and the uncovered fuel heats: step 11 is graded on it.
     * TWO DECLARED DEPARTURES: the P-9 defeat (step 1, on its card) and the relief valve stuck
     * 75 % open (step 2's injection; step 8's header has the measurements, the end card says it). */
    {
      id: 'pwr_tmi2_meltdown', category: 'incident', manual_ref: 'PWR-E08',
      story_year: 1979,
      title: 'Three Mile Island Unit 2 — the chain of events to core damage',
      purpose: 'The chain of events that uncovered the core at Three Mile Island Unit 2, link by link, from the feed pump trip to core damage, then the two actions that ended it. Each card says what happens next. The failures arrive by themselves; you take the crew\'s actions. About 110 plant-minutes.',
      from: 'hot_full_power',
      /* OWNER PLAYTEST 2026-11-13 (fields: instructor_layer.js / ui/app.js field-doc blocks). `step_kinds`: every card
       * wears a Watch or Your-action chip. `scope: []`: the board dims except each step's ringed targets; a step's own
       * `scope` names the context left un-dimmed without a ring. */
      step_kinds: true,
      scope: [],
      /* THE FIVE IDEAS (owner, 2026-11-13: "the goal isn't strictly to have a person be able to regurgitate what went wrong
       * in what order but to understand the major points in the major causes of it and how that interacts with the plant";
       * "I agree with adjusting the steps and giving more weight to the important parts"). A step that carries one says
       * `idea: n`; the steps that carry none are set-up and stay light. */
      ideas: ['A relief valve stuck open is a leak',
              'Level is not inventory',
              'Right action, wrong picture',
              'Froth still cools',
              'Dry fuel heats itself'],   // SHORT ON PURPOSE (owner, 2026-11-13, on step 9's card: "really long. I don't know if many people will sit through the whole thing"): a title is a handle, the one sentence under it ties it to the board
      prereq: [
        'Plant at Mode 1, At Power: REACTOR POWER near 100 % with the turbine on line (auto-checked).',
      ],
      precond: [
        { p: 'power_pct', op: '>', v: 90, text: 'Reactor at power: REACTOR POWER above 90 %' },
      ],
      steps: [
        /* 1 — the plant before. The two latent conditions go in here, with the clock RUNNING (no `pause` since 2026-11-13):
         * the shut AFW block valves (App. II.1 E4) and the P-9 defeat (chapter 08 section 1.1). */
        { text: 'Look over the running plant, then press Continue: full power, with the auxiliary feedwater (AFW) block valves shut and tagged.',
          why: 'AFW is the standby feed for the steam generator. Its valves are shut, and a caution tag hangs over their lights.',
          note: 'Set-up: at TMI-2 a turbine trip did not trip the reactor, so this plant\'s is kept from doing so too.',
          ahead: 'Eight seconds after Continue the feed pumps trip. Watch FEED FLOW drop and PRIMARY PRESSURE climb.',
          story: { clock: '04:00' },
          scope: false, tag: true,
          inject: [{ failure: 'afw_failure' }, { failure: 'anticipatory_trip_failure' }],
          hold: 2,   // NO `pause` since the 2026-11-13 playtest: the plant runs under the opening card
          trend: ['pressure', 'pzr_level', 'inventory', 'porv'], window: 1800,
          hl_watch: ['AFW', 'Feed Pumps', 'Feed Flow'] },
        /* 2 — 04:00:37, E1-E3. The stick is armed with the polisher fault, 4 s BEFORE the feed loss (21 s window, `pwr_tmi2_incident` header trap 1). */
        { text: 'Watch FEED FLOW fall and PRIMARY PRESSURE climb until the relief valve (PORV) on the pressurizer opens.',
          why: 'With no feedwater the steam generator boils down, so the heat stays in the reactor coolant and its pressure climbs to the relief valve setting.',
          ahead: 'Pressure falls, the valve is told to close, and it sticks open. The reactor trips.',
          story: { clock: '04:00:37' },
          idea: 1, idea_text: 'No feedwater, so the heat stays in the coolant and PRIMARY PRESSURE climbs to the relief valve.',
          scope: ['feed', 'secondary', 'pressurizer'], tag: true,
          inject_delay_s: 4,   // the polisher fault lands 4 s after Continue and the feed loss (`delay_s: 4`) at 8, which is what step 1's forecast says (owner playtest: 'a few seconds later the issues start')
          /* THE OPENING, ONE EVENT AT A TIME (owner, 2026-11-13: "delay them so that they happen a few seconds after each
           * other instead of all at once"; "dimming the board for a few seconds to show the important parts"). MEASURED
           * 2026-11-13 from the feed loss: turbine trip +0.1 s, relief valve open +5.1, lamp CLOSED for good +10.2, tailpipe
           * hot +12.6, reactor trip +63.4, injection +75.9. The polisher fault now leads the feed loss by 4 s, and each
           * row that ticks holds the clock 4 wall-seconds with the board lit on that row alone (`beat_s`). */
          inject: [{ failure: 'condensate_polisher_trip' }, { failure: 'loss_of_feedwater', delay_s: 4 },
                   { failure: 'stuck_porv_open', severity: 0.75 }],   // THREE-QUARTERS STUCK, see step 8's header
          beat_s: 4,
          hold: 10,
          pause_on_met: true,
          /* ROW ORDER IS TICK ORDER (MEASURED 2026-11-13, browser): the turbine row ticks 1.6 sim-s before the feed row, and a
           * 'now' marker that jumps back up a row reads as out of sequence. */
          accs: [{ p: 'turbine_tripped', op: '>', v: 0, label: 'the turbine has tripped', say: 'The feed pumps trip, and the turbine trips with them.',
                   hl_watch: ['Turbine Load'] },
                 { p: 'fw_flow_normalized', op: '<', v: 0.9, label: 'FEED FLOW falling', say: 'FEED FLOW is falling to zero.',   // 0.9: MEASURED 2026-11-13, the flow passes half 6.7 s after the trip and 5 % at 25 s, both AFTER the relief valve opens (4.7 s)
                   hl_watch: ['Feed Flow', 'Feed Pumps'] },
                 { p: 'porv_open', op: '>', v: 0, label: 'the relief valve (PORV) is open', say: 'Pressure reaches the relief valve setting and the valve opens.',
                   hl_watch: ['Relief Valve (PORV)', 'Plant Pressure'] }],
          hl_watch: ['Polisher Status', 'Feed Flow', 'Feed Pumps', 'Turbine Load', 'Steam Generator', 'Plant Pressure', 'Relief Valve (PORV)'] },
        /* 3 — 04:00:45, E6/E12/E20. NO LAMP FAILURE IS INJECTED: this plant's PORV lamp is the commanded
         * state already (pwr_instruments `porv_indicator`). MEASURED 2026-11-12, live runtime, seed 42:
         * it reads open at 5.2 s and closed from 21 s on with the valve stuck open; trip at 52 s (RE-MEASURED 2026-11-13 at 75 % stuck: 64 s). */
        { text: 'Watch the reactor trip, then compare the PORV lamp with the temperature readout beside it.',
          expect_alarms: ['hpi_active'],   /* #911: injection is the next beat and can land here, on a player still reading the lamp */
          why: 'The lamp shows the signal sent to the valve, not the valve. The readout is the pipe leaving it: hot means steam is still passing.',
          ahead: 'Coolant keeps leaving through the stuck valve. Pressure falls until emergency injection starts by itself.',
          story: { clock: '04:00:45' },
          idea: 1, idea_text: 'The valve lifted and never closed. Its lamp says CLOSED; the hot pipe says otherwise.',
          scope: ['pressurizer'], tag: true,
          hold: 90,   // 60 -> 90 (2026-11-13): at 75 % stuck the trip comes 59 s after entry, not 47 (MEASURED, live runtime, seed 42)
          pause_on_met: true,
          beat_s: 4,
          accs: [{ p: 'porv_tailpipe_temp_c', op: '>', v: 115.56, label: 'the pipe leaving the PORV is above 240 °F',
                   say: 'The lamp reads CLOSED. The pipe leaving the valve is hot: steam is still passing.',
                   hl_watch: ['PORV Status', 'Relief Valve (PORV)'] },
                 { p: 'scrammed', op: '>', v: 0, label: 'the reactor has tripped', say: 'The reactor trips on low pressure.',
                   hl_watch: ['Reactor Power'] }],
          hl_watch: ['PORV Status', 'Relief Valve (PORV)', 'Plant Pressure', 'Reactor Power'] },
        /* 4 — 04:02:39, E31. */
        { text: 'Watch PRIMARY PRESSURE fall until the START light comes on, on the ECCS (emergency core cooling) card.',
          expect_alarms: ['hpi_active'],   /* #911: safety injection drops the clock on any board; here it is what the step waits for */
          why: 'Injection pumps water in to replace what the stuck valve lets out.',
          note: 'INJ FLOW reads 0 GPM until pressure falls below about 1380 psi: the pump cannot push against more.',
          ahead: 'PRESSURIZER LEVEL starts to rise, while the plant is losing water.',
          story: { clock: '04:02:39' },
          idea: 2, idea_text: 'Falling pressure lets hot water boil: watch SUBCOOLING MARGIN head for zero.',
          scope: ['eccs', 'pressurizer'], tag: true,
          hold: 90,   // the replay's STOP on step 5 must land after the reset window opens (125.5 s, `pwr_tmi2_incident` 6)
          pause_on_met: true,
          accs: [{ p: 'hpi_active', op: '>', v: 0, label: 'ECCS START lit: injection running' }],
          hl_watch: ['ECCS', 'HPI/LPI', 'Plant Pressure'] },
        /* 5 — 04:05:07, E33-E35 and Vol. I ("going solid"). The crew's first wrong action. */
        { text: 'Watch PRESSURIZER LEVEL climb, then press STOP on the ECCS card.',
          crew: true,
          control: 'ECCS', target: 'injection stopped with PRESSURIZER LEVEL climbing',
          why: 'They had no gauge for the water in the reactor. This board has one control for injection: STOP.',   // App. II.1 E35/E36 (chapter 08 section 3.2): valves throttled, one of three pumps stopped -- not a full stop
          note: 'The level falls below half first, then climbs. Set the speed to 5× until it passes 65 %.',   // layman pass 2026-12-10, S-6
          ahead: 'The coolant boils. PRESSURIZER LEVEL pegs full while RCS INVENTORY keeps falling.',
          story: { clock: '04:05:07' },
          idea: 3, idea_text: 'A rising level normally means too much water, so the crew cut injection, as trained.',
          scope: ['pressurizer', 'eccs'], tag: true,
          act_pause_s: 20,   // the clock stops if STOP is not pressed 20 s after the level row ticks
          pair: ['pzr_level', 'inventory'],
          cmd: { action: 'set_hpi', active: false }, hold: 120,
          pause_on_met: true,   // MEASURED 2026-11-12, Continue pressed 120 s late: the level pegged under this card and step 6 opened already met
          accs_ordered: true,
          accs: [{ p: 'pzr_level_pct', op: '>', v: 65.5, label: 'PRESSURIZER LEVEL above 65 % and climbing' },   // 65.5: the tile's own rounding, so it reads 66 when this ticks
                 { cmd: { action: 'set_hpi', active: false }, p: 'hpi_active', op: '<', v: 1, ask: 'Press STOP on the ECCS card.', label: 'injection stopped' }],
          hl: ['ECCS — Stop'], hl_watch: ['Pressurizer Level', 'Pressurizer', 'HPI/LPI'] },
        /* 6 — 04:06:28, E42/E43. */
        { text: 'Watch PRESSURIZER LEVEL peg at 100 % and SUBCOOLING MARGIN fall to zero: the coolant is boiling.',
          why: 'Zero SUBCOOLING MARGIN means the coolant is at its boiling point.',
          ahead: 'In 1979, eight minutes in, an operator sees the steam generator boiled dry and finds the AFW block valves shut.',
          story: { clock: '04:06:28' },
          idea: 2, idea_text: 'Steam in the loop pushed the water up here. The gauge reads full while the plant empties.',
          scope: ['pressurizer', 'primary'], tag: true,
          pair: ['pzr_level', 'inventory'],
          hold: 200,
          pause_on_met: true,
          accs: [{ p: 'pzr_level_pct', op: '>=', v: 99, label: 'PRESSURIZER LEVEL pegged at the top of its scale' },
                 { p: 'subcooling_c', op: '<=', v: 0.56, label: 'SUBCOOLING MARGIN at or below 1 °F' }],
          hl_watch: ['Pressurizer Level', 'Pressurizer', 'Subcooling Margin', 'Reactor Vessel'] },
        /* 7 — 04:08:37, E49. */
        { text: 'Open the AFW block valves: click the valve symbol above the AFW card.',
          control: 'AFW', target: 'STEAM GENERATOR LEVEL back above 5 %',
          why: 'Feedwater gives the heat a way out again. It does nothing about the stuck relief valve.',
          ahead: 'One line-up before the drain: the steam dump goes to holding steam pressure.',
          story: { clock: '04:08:37' },
          scope: ['secondary', 'feed'], tag: true,
          act_pause_s: 30,
          cmd: { action: 'set_afw_block', open: true }, hold: 900,   // 700 -> 900 (2026-11-13): STEAM GENERATOR LEVEL passes 5 % 705 s after entry (MEASURED)
          wait_speed: 60,
          accs: [{ cmd: { action: 'set_afw_block', open: true }, p: 'afw_blocked', op: '<', v: 1, label: 'AFW block valves open' },   // press OR position (#697)
                 { p: 'sg_level_pct', op: '>', v: 5, label: 'STEAM GENERATOR LEVEL back above 5 %' }],
          hl: ['AFW — Block Valve'], hl_watch: ['AFW', 'SG Level', 'Steam Generator'] },
        /* 8 — THE STEAM DUMP TO PRESSURE MODE, and why the valve is stuck 75 %. Both MEASURED 2026-11-13,
         * full stack, the crew's actions, on this plant:
         *   THE DUMP. Left in TAVG after the trip it reads the superheated hot leg once the core is dry and
         *   blows the steam generator down, 901 -> 397 psi in five plant-min; the primary follows it under
         *   the accumulators' 665 psi and they re-wet the core. That blowdown, not the leak, was the dip the
         *   old 'close the accumulator valve' step worked around. In PRESS the secondary holds 1,020 psi.
         *   THE STICK. This plant's relief valve is Ginna's size (4.45 kg/s here); TMI-2's, scaled to this
         *   plant, is 1.62 (Dresser letter ML19322C478, 118,909 lb/h -- quoted to us secondhand, not opened).
         *   Stuck fraction against the outcome, dump in PRESS, accumulators IN SERVICE: 36 % holds 1,015-
         *   1,190 psi and stalls at 1,450-1,620 degF, no damage in 3.5 h; 50 % 1,845 degF; 62 % 1,906 degF;
         *   75 % latches damage; 100 % latches it sooner. 75 % is the smallest that reaches the 1979
         *   outcome. The stall below it is the fuel model's, and is owed its own look.
         * RE-MEASURED 2026-12-09 (#858/#859), same route: 36 % peaks 2,004 degF, no damage in 4.5 h; 50 and 62 % now
         * latch, at 129 and 111 plant-min. 75 % stays: it is what the leg is timed on. */
        { text: 'Press AUTO on the STEAM DUMP card: its status changes from TAVG to STM PRESS.',
          why: 'With the turbine tripped, AUTO holds steam pressure. Left following coolant temperature, the dump would later read the overheated coolant and blow the steam generator down.',
          ahead: 'Fifty plant-minutes of drain follow, fast-forwarded. The pumps keep froth moving through the core.',   // MEASURED 2026-11-13: the drain step lasts 49.5 plant-min on the typical route
          story: { clock: '04:08:37' },
          scope: ['secondary'],
          act_pause_s: 30,
          control: 'Steam Dump', target: 'STEAM DUMP status reads STM PRESS',
          cmd: { action: 'set_steam_dump', mode: 'auto' }, hold: 20,
          accs: [{ cmd: { action: 'set_steam_dump', mode: 'auto' }, p: 'steam_dump_press_mode', op: '>', v: 0, label: 'STEAM DUMP status reads STM PRESS' }],
          hl: ['Steam Dump — Auto'], hl_watch: ['Steam Dump Status'] },
        /* 9 — 04:10:37 (E56, first pump vibration alarm) to 05:13:37 (E99: "increasing vibration and
         * decreasing flow and amperage"). The drain, watched at 60x. */
        { text: 'Watch RCS INVENTORY on the chart fall while PRESSURIZER LEVEL reads full, then RCP FLOW fall below 25 %.',
          why: 'By the end the pumps are moving more steam than water.',
          ahead: 'The pumps shake. The crew stops them to save them.',
          story: { clock: '04:10:37' },
          idea: 2, idea_text: 'The gauge stays at 100 % while RCS INVENTORY on the chart falls past half.',
          scope: ['primary', 'pressurizer'],
          pair: ['pzr_level', 'inventory'],
          trend: ['pressure', 'pzr_level', 'inventory', 'uncovered', 'porv'], window: 7200,
          hold: 3600,   // MEASURED 2026-11-13, 75 % stuck: RCP FLOW row met 2967 s after entry on the typical route
          wait_speed: 60,
          /* THE PLAYER WHO DOES WHAT THE CREW DID NOT (critic round 1, 2026-11-12). MEASURED, routes gate,
           * WR_OVERRIDE: block valve closed at step 8 entry -> RCS INVENTORY flattens at 85-88 % and this step
           * stranded 150 plant-min; injection restarted -> inventory bottoms at 32 %, RCP FLOW never under 24.5 %. */
          overtaken: { p: 'block_valve_open', op: '<', v: 1, or: [{ p: 'hpi_flow_normalized', op: '>', v: 0.02 }],   // the FLOW: a manual START delivers 0.13 with `hpi_active` still false (MEASURED 2026-11-12)
            label: 'the leak is isolated or injection is back on', on_card: true,
            text: 'Overtaken: you closed the PORV block valve or restarted injection, and the drain this step watches has stopped. The 1979 crew did neither for more than two hours.' },
          accs: [{ p: 'core_inventory_pct', op: '<', v: 50, label: 'RCS INVENTORY on the chart below 50 %' },
                 { p: 'pump_flow_pct', op: '<', v: 24.5, label: 'RCP FLOW below 25 %' }],   // 24.5: the tile rounds, so it reads 24 when this ticks. MEASURED 2026-11-12: RE-MEASURED 2026-11-13 at 75 % stuck: the tile reads 85 % at entry, 58 % at 25 plant-min and 24 % at 49.5
          hl_watch: ['Pressurizer Level', 'Pressurizer', 'RCP ON/OFF', 'Reactor Vessel'] },
        /* 10 — 05:13:37 and 05:41:37, E99/E111. One handswitch on this board. */
        { text: 'Press OFF on the RCP FLOW card, as the crew did.',
          crew: true,
          control: 'RCP ON/OFF', target: 'the reactor coolant pumps stopped',
          why: 'Stopping the pumps was right for the pumps. It also ended the only flow cooling the core.',
          ahead: 'The pumps coast down. Nothing carries heat off the fuel, and the cladding starts to climb.',
          story: { clock: '05:41:37' },
          idea: 4, idea_text: 'The shaking pumps are moving froth, and froth carries heat off the fuel. Stopped, the fuel stands in steam.',
          scope: ['primary'],
          act_pause_s: 60,
          cmd: { action: 'set_rcp', running: false }, hold: 120,
          accs: [{ cmd: { action: 'set_rcp', running: false }, p: 'rcp_running', op: '<', v: 1, label: 'the reactor coolant pumps are OFF' },   // press OR the handswitch lamp (#697)
                 { p: 'rcp_cavitating', op: '<', v: 1, label: 'the pump cavitation alarm clears' }],
          hl: ['RCP — Off'], hl_watch: ['RCP ON/OFF'] },
        /* 11 — THE LAST LINK, AND THE PLANT NOW SHOWS IT (the core heat-up physics, 2026-11-12). 06:45:37 is
         * E136, "Radiation alarms are now indicative of extensive fuel damage". The card clock is 06:11:37 (E119) since 2026-11-13. 1,200 degF is GEND-061's
         * onset of significant hydrogen generation; 2,200 degF is 10 CFR 50.46's cladding limit and this
         * plant's fuel-damage latch (both in pwr2_damage.js). TIMES ARE THE PLANT'S: MEASURED on the routes
         * below, not real-plant figures. */
        { text: 'Watch Peak Clad Temp on the chart pass 1,200 °F, then 2,200 °F.',
          why: 'Above 1,200 °F the cladding reacts with steam and adds heat of its own. 2,200 °F is the damage limit.',   // critic round 2 M2: MEASURED, the climb is SLOWER above 1,200 °F on this plant (about 100 °F a plant-minute just below it, 1,000 °F in the 20 minutes above), so the card no longer says it speeds up
          note: 'The accumulators add a little water below 665 psi. It does not cover the core.',   // MEASURED 2026-11-13: accumulators 100 -> 83 % by the latch, core 100 % uncovered throughout
          story: { clock: '06:11:37' },   // E119, the hot leg off the top of its scale: the heat-up under way. Was 06:45:37 (E136, the radiation alarms), which read as LATER than step 12's 06:18:37 once the recovery steps were added
          idea: 5, idea_text: 'Shut down, the fuel still makes heat. With no water on it, nothing takes that heat away.',
          scope: ['primary', 'pressurizer'],
          trend: ['clad_temp', 'uncovered', 'inventory', 'pzr_level', 'porv'],
          hold: 2700,   // 1500 -> 2700 (2026-11-13): the latch is 2079 s after entry on the typical route. // the REPLAY's dwell: it grades at the end of the hold, and on its own clocks (pumps off at 70 plant-min) the latch comes 18 min later and the core is part-quenched by 125 min (MEASURED 2026-11-12)
          wait_speed: 60,
          wait_est_s: 1600,   // RE-MEASURED 2026-12-09 (#858/#859): the latch 1600 s after entry, seeds 42, 7 and 123. Before: MEASURED 2026-11-13, live runtime, seed 42, typical route, 75 % stuck, accumulators in service: 1,200 °F 930 s after entry (15.5 plant-min), the damage latch 2079 s (34.7)
          /* THE TWO RECOVERIES, TAKEN HERE (critic round 1): the leak isolated or injection restarted -- the heat-up stops */
          overtaken: { p: 'block_valve_open', op: '<', v: 1, or: [{ p: 'hpi_flow_normalized', op: '>', v: 0.02 }],
            label: 'the leak is isolated or injection is back on', on_card: true,
            text: 'Overtaken: you closed the PORV block valve or restarted injection. That is the recovery the 1979 crew reached too late.' },
          accs: [{ p: 'clad_temp_c', op: '>', v: 648.9, label: 'Peak Clad Temp above 1,200 °F: hydrogen is being made' },
                 { p: 'fuel_damaged', op: '>', v: 0, label: 'Peak Clad Temp above 2,200 °F, or 17 % of the cladding oxidized: the fuel is damaged' }],
          ahead: 'In 1979 a new shift supervisor read the relief line temperatures and had the block valve shut.',
          hl_watch: ['Reactor Vessel', 'Relief Valve (PORV)', 'PORV Block Valve'] },
        /* 12 — THE RECOVERY, 06:18:37 (App. II.1 E122/E124, chapter 08 section 5.0). Added 2026-11-13 on the
         * owner's playtest ("add the recovery actions that the crews took after meltdown"). MEASURED 2026-11-13,
         * full stack, 75 % stuck, valve closed one plant-min after the latch: PRIMARY PRESSURE 507 psi at the
         * close, 814 two plant-min later, 998 at four; the cladding still peaks at 3,074 degF, 27.7 % oxidised.
         * RE-MEASURED 2026-12-09 (#858/#859): the row met 4.4 plant-min after entry, peak 3,072 degF, 24.8 %. */
        { text: 'Close the PORV block valve: click the valve symbol in the relief line.',
          control: 'PORV Block Valve', target: 'the relief line isolated',
          why: 'The block valve sits upstream of the stuck valve. It was available from the first minute.',
          note: 'If it is already closed, do not click it again: a second click reopens it.',
          ahead: 'The leak stops and pressure climbs. The water already lost is still gone.',
          story: { clock: '06:18:37' },
          idea: 5, idea_text: 'This stops the leak. It puts no water back.',
          scope: ['pressurizer', 'primary'],
          act_pause_s: 30,   // the cladding is still climbing: the clock stops rather than let the fuel melt under an unread card
          trend: ['pressure', 'clad_temp', 'uncovered', 'inventory', 'porv'],
          cmd: { action: 'close_block_valve' }, hold: 300,
          accs: [{ cmd: { action: 'close_block_valve' }, p: 'block_valve_open', op: '<', v: 1, label: 'PORV block valve closed' },   // press OR position: the symbol toggles
                 { p: 'pressure_mpa', op: '>', v: 6.205, label: 'PRIMARY PRESSURE back above 900 psi',
                   /* THE PLAYER WHO SHUT THE VALVE DURING THE HEAT-UP (#858/#859). Their pressure sits near 700 psi, just over
                    * the accumulators, while the fuel heats through damage: 28-30 plant-min on this row (seeds 42, 7; 123 never).
                    * NOTHING REACHES THIS NOW (2026-12-10, PWR2_VALIDATION section 137): accumulator water gets to the core, so that
                   * player's fuel survives. Kept as a backstop, and so a save taken here still reads.
                   * Damage ends the wait. `arises`: the ordinary player opens this card already damaged and owes the row. */
                   overtaken: { p: 'fuel_damaged', op: '>', v: 0, arises: true, label: 'the fuel was damaged first: injection is what it needs now' } }],
          hl: ['PORV Block Valve'], hl_watch: ['Plant Pressure', 'Reactor Vessel'] },
        /* 13 — 07:20:37 (E167, "ESF manually initiated. Makeup pump MU-P1C starts."; "Rapid quenching probably
         * caused major fuel damage."). MEASURED 2026-11-13, same ride, START five plant-min after the valve:
         * the core is fully covered 35 plant-min after the press and the cladding is at 548 degF at 41. */
        { text: 'Press START on the ECCS card to restart injection, then watch the core re-cover.',
          control: 'ECCS', target: 'the core covered again',
          why: 'In 1979 injection was restarted 3 hours 20 minutes in.',
          note: 'In 1979 the rapid quench probably caused major fuel damage. This plant does not model that.',   // E167: "Rapid quenching probably caused major fuel damage."
          story: { clock: '07:20:37' },
          idea: 5, idea_text: 'Water back on the fuel is what ends it.',
          scope: ['eccs', 'primary'],
          act_pause_s: 30,
          trend: ['clad_temp', 'uncovered', 'inventory', 'pressure'],
          cmd: { action: 'set_hpi', active: true }, hold: 2700,
          wait_speed: 60,
          wait_est_s: false,   // MEASURED 2026-11-13, two live rides 23 s apart at entry: covered 1221 s and 1956 s after entry. Too route-sensitive to print a number
          accs: [{ cmd: { action: 'set_hpi', active: true }, p: 'hpi_flow_normalized', op: '>', v: 0.02, label: 'injection flowing' },
                 { p: 'clad_temp_c', op: '<', v: 371.1, label: 'Peak Clad Temp back below 700 °F' },
                 { p: 'core_uncovered_frac', op: '<', v: 0.02, label: 'Core Uncovered on the chart below 2 %' }],   // MEASURED 2026-11-13, live runtime, seed 42: 700 degF 867 s after entry, covered 1221 s (20.4 plant-min); peak 3,254 degF. RE-MEASURED 2026-12-09 (#858/#859): covered 10.6 plant-min after entry, peak 3,072
          hl: ['ECCS — Start'], hl_watch: ['HPI/LPI', 'Reactor Vessel'] },
      ],
      guard: { never_melted: true },
      outcome: '1. Feedwater was lost, so the reactor\'s heat stayed in the coolant and pressure rose until the relief valve opened. The valve then stuck open, and its lamp, wired to the signal and not the valve, read CLOSED.\n2. Pressure fell until the hot coolant boiled. The steam pushed water up into the pressurizer, so PRESSURIZER LEVEL read full while RCS INVENTORY fell below half, and still read above 80 % at about a fifth.\n3. The crew had no gauge for the water in the reactor. A full pressurizer told them the plant was full. In 1979 they cut injection back, as trained; here it was stopped outright.\n4. The pumps kept a froth of steam and water moving through the core, and that was cooling it. Shaking, they were stopped. Steam and water separated and the fuel stood dry.\n5. The dry cladding heated, reacted with the steam, and passed 2,200 °F: the core was damaged. Shutting the block valve stopped the leak, and injection put the water back.\nIn 1979 the valve was shut 2 hours 18 minutes in. Injection was restarted an hour after that, stopped again within minutes, and restored for good at 3 hours 56 minutes. A coolant pump was restarted 15 hours 50 minutes in.\nOne thing to know about this model: its relief valve is stuck three-quarters open, because at a smaller leak the cladding stops heating short of damage. Left dry after the damage, it cools on its own. Both understate the real plant.',
      route_alt: [{ overtaken: [9], outcome: 'You broke the chain. Closing the PORV block valve stops the leak, and injection puts the water back: either one, taken in time, keeps the core covered. In 1979 the valve stayed open for 2 hours 18 minutes and injection stayed throttled, and serious core damage followed.' },
        { overtaken: [11], damaged: true, outcome: 'You took the recovery during the heat-up, and the fuel was damaged all the same. Shutting the block valve stops the leak, and injection puts water back. On this plant, injection started before the cladding passes 1,400 °F keeps it under its damage limit; after that it can come too late.' },
        { overtaken: [11], outcome: 'You took the recovery the crew reached too late, and the cladding stayed under its damage limit. At TMI-2 most of the fuel rods had burst by about the time the valve was shut. Here the water you put back, the accumulators and a fed steam generator carried off heat that nothing carried off in 1979.' }],
      /* WHICH OF THE TWO IS DRAWN IS THE PLANT'S ANSWER (`damaged`), because the press does not predict it. MEASURED 2026-12-09,
       * routes gate at 10x, injection restarted at this cladding temperature, block valve shut on step 12:
       *   RE-MEASURED 2026-12-10, after injected water could reach a dry downcomer (PWR2_VALIDATION section 137), seeds 42, 7, 123 each:
       *   800 / 1,100 / 1,400 / 1,700 / 1,800 / 1,900 all saved (peaks 1,165 to 2,071); 2,000 damaged. ONE EDGE. The card quotes 1,400: rods burst at
       *   "1500±100°F" (NUREG/CR-1250 Vol. II Pt 2), which is not modelled (DESIGN_COMPANION 8.40).
       *   Before it the result alternated, lost and saved, from 900 up. */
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
   * authored against PWR2 and measured on it. The pwr pool stays for the retired-engine
   * gates; the two share ids (same procedures, each plant's own numbers). */
  RD.MANUAL_PROCEDURES = { pwr: PWR, pwr2: PWR2, rbmk_pre: RBMK, rbmk_post: RBMK, bwr: BWR };

  /* ---- `from` IS THE SHIPPED PLANT'S IC NAME. The RETIRED engine needs a translation. -------
   * (#532, 2026-08-30.) `proc.from` is not documentation — `run_procedures.js:77` and
   * `procedures_harness.js:105` LOAD it, which a grep of ui/ and layers/ alone does not show. So
   * when PWR-N01's start state was corrected from `cold_shutdown` (which the shipped engine
   * refuses by name — there is no Mode 5, #524) to `hot_shutdown`, those two harnesses went red:
   * they drive `RD.PWREngine`, the RETIRED plant, where `cold_shutdown` is the right name and
   * `hot_shutdown` is a different, HOT state — so the heatup started at power and tripped on
   * overtemperature ΔT at step 9.
   *
   * ⚠ THE FIX IS A NAME TRANSLATION, NOT A CHANGED ASSERTION. Every harness keeps testing exactly
   * what it tested; only the IC label is mapped for the engine that uses the other vocabulary.
   * The alternative — reverting `from` — would have left the checklist a PLAYER RUNS declaring a
   * state their plant refuses, so that a gate aimed at a retired engine could stay green. That is
   * the #579 trap: a check pointed at the wrong plant defending the wrong plant's value.
   *
   * It lives HERE as a SIBLING of RD.MANUAL_PROCEDURES, not a property of it — that object is
   * iterated by profile name and a function on it broke every consumer at once. Beside the
   * procedures because both harnesses need it and there is no shared
   * test module — and a constant written down twice is the PROTECTION_DT trap.
   *
   * #524 (2026-08-31): PWR-N01's `from` is `cold_shutdown` again — BOTH engines now carry
   * that name, so the mapping below currently translates nothing. It stays, because the
   * vocabulary gap it bridges is still real (the retired engine has no `hot_shutdown`), and
   * deleting it re-opens the silent-red path the header describes the day any checklist
   * starts from the Mode 4 preset. */
  RD.RETIRED_ENGINE_IC = function (from) {
    return from === 'hot_shutdown' ? 'cold_shutdown' : from;
  };

})(globalThis.RD || (globalThis.RD = {}));

 