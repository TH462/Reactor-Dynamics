# Walkthrough Watchdog — specification

**Status:** APPROVED by the owner 2026-12-20 ("Looks good."). Build in progress on lane/watch.
**Owner direction, 2026-12-19:** "For now let's add a watchdog (let's call it that) to the existing walkthrough. Write up the spec." The later logic-tree instructor is a separate build, and Fable builds its logic ("I think when we build it we should have fable build the complex logic for this system"). The tree shares the watchdog's **catalogue** (§8), the one definition of "something set up earlier has come undone", so the two never disagree about what broke. It need not share the watchdog's runtime.
**Origin:** #965. A player report (bundle `mxtp0xvr`) pressed OFF where heat-up step 8d asked for AUTO. The plant boiled at 600×, nothing stopped the clock, and step 10a could never be met. A sweep of all six walkthroughs found three more permanent or near-permanent strands (#965 comment, 2026-12-19).

---

## 1. What it is

The watchdog is a set of **invisible checks attached to walkthrough steps**. Each check states a condition that an earlier step set up and that must stay true. While a walkthrough runs, the watchdog checks every condition from the steps already completed. When one breaks, it does three things:

1. **Stops the clock** (drops WARP to 1×), once per break.
2. **Says what is wrong, which step set it up, and how to fix it**, in the instructor comment panel, in both registers.
3. **Offers the way back.** The way back is either the control to press now, or one button that rewinds to the start of the step that set the condition up.

**With the preview flag `instructor_rules` on (2026-12-23), the Instructor's rules use this message slot.** A rule names the checks it takes over (`watch` in `scenarios/pwr_instructor_rules.js`); a repairable check stays silent in the rule's steps, a `rewind` check only while the rule speaks, is about to, or was left (a loss from before the rules listened is one no rule sees). After a trip a rule marked `after_trip` still speaks here. A rule, unlike the watchdog, may pause the step.

It **never grades**. It does not tick, untick or block any row or Continue. Grading stays where it is (`acc`, `accs`, `overtaken`, holds). The watchdog only explains, and offers the rewind.

## 2. What it is not

- **Not the logic-tree instructor.** It has no conversation and no branching dialogue, and no per-player personality. It has one message per check, written ahead of time. The tree comes later, Fable builds it, and it shares this catalogue rather than keeping a second copy of the checks.
- **Not AI.** Everything is deterministic and works offline from `file://`, and every message is gated.
- **Not a new protection system.** It reads the same instrumented values the board shows (Hard Rule 1, instruments vs truth), and it never acts on the plant.
- **Not a replacement for the row fixes in #965.** A strand found today still gets its own grading fix: a press counted by setting, a fallback, a speed hold. The watchdog makes the next undiscovered one survivable, and the fixed ones understandable.

## 3. The data: a `watch` entry on a step

A step may carry `watch: [ ... ]`. Each entry:

| field | required | meaning |
|---|---|---|
| `id` | yes | stable id, e.g. `heatup.heater_auto`; used by saves, tests and later by the tree |
| `p`, `op`, `v` | yes | the condition that must stay TRUE, in the existing predicate grammar (the same `p`/`op`/`v` the rows use, including the `heater_auto`-style lamp channels) |
| `from` | no | when the watch starts: `'step'` (default) = when this step completes, a row index = when that row first ticks, or `'open'` = when this step begins (#529) |
| `until` | no | step number after which the watch retires; default = end of the walkthrough |
| `grace_s` | no | plant-seconds the condition may read false before it counts as broken (default 30; a debounce against noise and normal swings) |
| `kind` | yes | `'fixable'`: a control fixes it now. `'rewind'`: only going back fixes it. |
| `lead` | no | the first sentence, in place of "Something from step N has come undone", where a reading went out and no setting was lost (#529) |
| `fix` | for `fixable` | the action in the board's words, carrying its own verb, e.g. `Press AUTO under HEATER` or `Type 75 in LOAD and press Enter`. `hl` (the step's pulse label for that control) pulses it. |
| `say` | yes | `{learning, industry}`: what is wrong and why it matters, at most 2 sentences each, no units beyond US board units |
| `expect` | no | alarm ids this break will light, measured on the gating route at or after the break (never an alarm the event does not light); the message names them so the player knows the alarm is explained |

**Example (heat-up step 8, after 8d):**

```js
watch: [{ id: 'heatup.heater_auto', from: 3, until: 10, p: 'heater_auto', op: '>', v: 0, grace_s: 20,
          kind: 'fixable', fix: 'Press AUTO under HEATER',
          say: { learning: 'The heaters are not in AUTO, so nothing keeps PRIMARY PRESSURE in step with the heat-up.',
                 industry: 'PZR heaters not in AUTO; RCS pressure will not follow the heatup.' } },
        { id: 'heatup.subcooled', from: 'step', until: 14, p: 'subcooling_c', op: '>', v: 2.778, grace_s: 30,
          kind: 'fixable', fix: 'Press AUTO under HEATER', expect: ['subcooling_low'],   // 2.778 C is 5 F; was 'rewind' until 2026-12-20, see §8
          say: { learning: 'SUBCOOLING MARGIN is under 5 °F: the coolant is close to boiling. The heaters in AUTO bring pressure back up and widen the margin.',
                 industry: 'Subcooling margin below 5 °F; PZR heaters in AUTO restore pressure.' } }]
```

## 4. What the player sees

The message is drawn in the **instructor comment panel**, the existing channel the trip notice uses (`SCRAM_NOTICE_MSG`, `getMessage`). It is **not a modal**: design question 4 vetoes a popup that interrupts or covers the board. Format, Learning register:

> **Something from step 8 has come undone.** The heaters are not in AUTO, so nothing keeps PRIMARY PRESSURE in step with the heat-up. **Fix:** Press AUTO under HEATER. *(The control is pulsing.)*

> **Something from step 7 has come undone and cannot be fixed from here.** The accumulator tanks have drained into the coolant, and nothing refills them. **⏪ Back to step 7** goes to the start of that step, before it happened.

- **The step number is the one that set up the condition** (the step carrying the `watch`). It is computed, never written into the text.
- **⏪ Back to step N** is a new button in the message. It rewinds to the checkpoint laid at the start of step N, using the same checkpoint ring and the same `rewind … exact` path as ⏪ Rewind step (§6).
- **It stays on screen** until the condition is fixed or the player rewinds past the setting-up step, so the player takes the advice when they choose (owner, 2026-12-19). It stops the clock once (§5), and it does not block anything.
- **Recovery is shown too.** When a `fixable` condition reads true again for `grace_s`, the message changes to one line, "Fixed. Carry on with step K." (Industry: "Restored. Continue with step K."), and clears after 20 plant-seconds. When the walkthrough is about to raise the clock back to the step's speed, the line adds "; the clock is back at this step's speed" (Industry: "; step speed resumed"), and says nothing of speed when no raise happens (voice pass, 2026-12-20).
- **Expected alarms** are listed after the body: Learning "Alarms this sets off: …" (singular "Alarm this sets off:" for one), Industry "Expected alarms: …" ("Expected alarm:" for one).
- **One message at a time.** A `rewind` watch outranks a `fixable` one, and the earliest step outranks later ones. A second break waits; the panel shows "+1 more" when one is queued.
- **The trip notice wins.** After a reactor trip the trip notice owns the panel, as today, and the watchdog stays silent until the plant is back.

## 5. The clock

On a new break the watchdog drops WARP (and any speed above 1×) to 1×, once per break, through the existing `speed_snap` path, with reason `'watchdog'`. `#warpInfo` prints the watch's first sentence. It does not refuse a re-press: the player may deliberately run on. It drops the clock again only when a *different* watch breaks, or the same one breaks again after recovering.

This is separate from #965's change to the rule for critical alarms (any new critical alarm stops WARP on any board). The two overlap on purpose: the alarm rule is plant-wide, and the watchdog covers the slow, quiet breaks that light no alarm, such as the accumulator tanks draining and pressure flat with the heaters off.

## 6. ⏪ Back to step N: the rewind target

- The checkpoint ring already records the step of each checkpoint (`_checklistRewindTarget`, #S-4 banner work). The new service function `checklistRewindTo(stepIdx)` finds the **newest checkpoint whose step == N and whose procedure matches**, and restores it exactly. It is a new command, `{action:'rewind_to_step', step:N}`, routed down through the service (Hard Rule 5, commands flow down).
- **If that checkpoint has aged out of the ring (cap 32)**, the button is not drawn, and the text says "Restart this walkthrough to try again" with ← All walkthroughs. That case should be rare: the heat-up has 17 steps.
- ⏪ Rewind step is unchanged (owner ruling, 2026-09-08).

## 7. Saves, rewind and load

- `checklist.watch` keeps each watch's state (armed, broken since, recovered) in the snapshot. Old saves migrate with every watch unarmed, and the watch re-arms from the steps already done at the next tick (`run_m5`).
- A rewind or load re-derives the watch state from the restored checkpoint; a break that came after the restored point is forgotten.
- The pause menu shows nothing new.

## 8. The first catalogue (measured strands and near-strands)

| id | leg / set by | condition | kind | evidence |
|---|---|---|---|---|
| `heatup.heater_auto` | heat-up 8d | heater AUTO lit | fixable | #965, bundle `mxtp0xvr` |
| `heatup.subcooled` | heat-up 8 | subcooling > 5 °F | fixable (AUTO under HEATER) | #965 round 2: AUTO recovers a boiling plant, faster than Rewind in every case measured |
| `heatup.accum_floor` | heat-up 8, row 0 | accumulator level ≥ 99.5 % | rewind | #965 sweep 2 (tanks to 41.7 %); the valve is opened early in step 8, and step 9 never completes on drained tanks |
| `cooldown.accum_inventory` | cooldown 7 | accumulator level ≥ 99.5 % | rewind | #965 sweep 1 (strand at 13c); 133 plant-min silent until the step 13 notice today |
| `cooldown.spray_until_rhr` | cooldown 6, row 6b, until step 10 | spray flow > 1 % | fixable | #965 sweep 3; the "unless RHR is aligned" exemption excluded the strand (RHR aligned at 401 psi in step 9); the 47 °F half stays with step 11b's notice |
| `lower.load_target` | lower power 2 | LOAD ≥ 73 | fixable | #965 sweep 5; matches step 2's notice (`< 73`) |
| `grid_day.hot_5`, `grid_day.cold_5` | a day on the grid 2, row 0, until step 5 | ΔREF under +10 °F, over −10 °F | fixable (INSERT, WITHDRAW) | #529: rods left alone in step 2, message 7 plant-minutes after the load, trip 69 later; in step 4, trip 102 later; in step 5, 25 °F too cool and no trip |
| `grid_day.hot_8`, `grid_day.cold_8` | a day on the grid 6, row 0, until step 8 | the same | fixable | #529: rods left alone in step 7, message 72 plant-minutes before the trip; in step 6, 100 MW only after 168 plant-minutes |
| `grid_day.boron_up` | a day on the grid 4 | Boron target under 618 ppm | fixable (type 533) | #529: 693 typed in place of 533, never put right: 70 °F too cool after 6 plant-hours, rods near the top |
| `grid_day.boron_down` | a day on the grid 7 | Boron target over 528 ppm | fixable (type 573) | #529: 493 typed in place of 573 |

**Corrected 2026-12-20 from the Opus text pass (`inbox/watch_catalogue_draft.md`, measured on seed 42):** a watch condition is ONE `p/op/v` test, so compound conditions were rewritten as one; `any.subcooled_at_power` was dropped (no measured strand, and its 20 °F duplicates the Low Subcooling Margin alarm).

**As built 2026-12-20 (lane/watch 8c2bd5da):** all six entries wired with grace 30 s, each with a mistake route and the no-watch guard on the typical route and seeds 7 and 123. Two measured limits: (a) the spray watch catches a shut in steps 6–8, not the shut at step 9: steps 9–10 last about 24 plant-s on the harness route against the 30 s grace, so step 11b's notice still owns that strand; (b) `heatup.subcooled` is only reached alone after a heater slip in step 10 (OFF at 404 °F), once `heater_auto` has retired at step 11; it is the one watch live in steps 11–14. Kept: it names the boil when it happens.

Each new entry needs a measured strand or near-strand: a route in `run_walkthrough_routes` that breaks it. That is how this table grows. No speculative watches.

## 9. Tests (gates)

- **`run_checklist` (new section 9w)**, the mechanics:
  - a break drops the clock once;
  - the message names the setting-up step, and the step number is computed;
  - `fixable` recovery clears the message;
  - `rewind_to_step` lands on step N's start;
  - an aged-out checkpoint hides the button;
  - a save migrates.
  - Each check gets an injection proof.
- **`run_walkthrough_routes`**: one mistake route per catalogue entry. The slip must raise its watch within `grace_s` plus one broadcast. Then:
  - for `fixable`, the route presses the fix and completes;
  - for `rewind`, it presses ⏪ Back to step N and completes.
  - The typical route raises **no** watch on any seed (the false-positive guard, same as the 0-strand guard today).
- **`run_manual_controls`**: every `fix` names a real board control.
- **`run_style`**: every `say` passes the step-text bans.
- **Layman pass, last** (skill `walkthrough-change`): it confirms; it does not discover.

## 10. Design questions (`DESIGN_CRITERIA.md`)

1. **Tested numbers:** every catalogue entry cites its measured strand (§8), and every message is driven by a route (§9).
2. **Prototypical?** Westinghouse-style procedures carry continuously applicable steps, sometimes on a separate "foldout" page, that the crew re-checks while working later steps. **UNVERIFIED**: recalled, not sourced. `find_source.js 'foldout|continuous action'` found no procedure source in the corpus (2026-12-19; workbench and backshop corpora not scanned). If it is unsourced, the watchdog stands on design question 3 alone, declared in `DESIGN_COMPANION.md` §8.
3. **Educational value:** each message names a coupling at the moment it bites: heaters ↔ pressure ↔ subcooling, spray ↔ pressure, accumulator cover gas ↔ RCS pressure. The player can reach every fix on the board, and something visible changes when they apply it.
4. **Player complication:** no modal, one message at a time, no new grading authority (the rows still grade), the board's words only. The single new control is ⏪ Back to step N, shown only when needed.

## 11. Build order and estimate

1. The engine and service:
   - the `watch` evaluator in `layers/instructor_layer.js`, re-graded each tick like the `steady` rows;
   - `rewind_to_step` in `layers/simulation_service.js`;
   - the `speed_snap` reason;
   - saves.
   This is the mechanical part. Sonnet builds it, with an Opus critic because it is board-facing.
2. The panel: the message format, the ⏪ Back to step N button, the "+1 more" and recovered states (`ui/app.js`).
3. The catalogue in §8. The text needs an Opus draft and a Fable taste pass on the voice.
4. Routes and gates (§9), then one layman pass.

Each catalogue entry is small once steps 1–2 exist; the cost is the measurement behind it.

## 12. Owner answers (2026-12-19)

1. **Should `rewind` watches refuse WARP until the player rewinds?** "No but it could continue to show on the screen so the player can take its advise when they want." One clock drop; the message stays until fixed or rewound (§4).
2. **Should a `fixable` break also pulse ⏪ Rewind step?** "No." Only the fix control pulses: the board control named in `fix`, e.g. AUTO under HEATER, highlighted the way a step highlights its own control.
3. **Free play?** "No, just the walkthroughs."
