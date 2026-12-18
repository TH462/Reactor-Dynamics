> **Record, not policy.** Layman pass, 2026-12-18, one leg (`pwr_lower_power`), lane/ratebox at the #959 walked-load card (uncommitted tree, then de980f0a). Completed 5 of 5, no trip, no stall. Stuck points: S-1 COOLDOWN RATE HI at step 5 entry; S-2 the plant cools if left at 10× after 5c; S-3 the 2-minute wait restarts on INSERT taps; S-4 "ARMED" also appears on the accumulators card; S-5 MWe/min vs the box's MW/min, C-7 / WTSM unexplained.
> **Measured (coordinator, route runner seed 42 / 7):** S-1 NARROWED — not on the card's route (24 taps in step 4, step-5 low -90 / -91 °F/hr), but reproduced by a player who taps one more set of 8 in step 4 (the pass tapped 32): inserting at a 561 °F tile reading gives 32 taps and COOLDOWN RATE HI at seed 42 (-99 °F/hr tile), none at 7. Step 4 at 6 or 7 taps does not help: 6 raises SG PRESS HIGH on chain / climb in step 4 (1069-1070 psia), 7 raises PZR PRESS LOW on the chains and COOLDOWN RATE HI on typical seed 42. The window is narrow both ways; owner decision outstanding. S-2, S-3, S-4, S-5 NOT re-measured (S-3: the row grades the LOAD reference, so an INSERT tap restarting it would be a defect; unverified).

# Layman playthrough: Shutdown Part 1, "Mode 1, At Power — load rampdown to 15 MW"

Build under test: lane/ratebox uncommitted, 2026-12-18 (page shows "Alpha 1.11.3-rc1 TEST BUILD"), `shell.html?engine=pwr2`.

## 1. Outcome

- **Leg:** Shutdown Part 1 (the only list entry whose run title says "load rampdown"; the list card itself says "Lower power in stages from full power to 15 MWe", not "rampdown").
- **Result:** COMPLETE, 5 of 5 steps, no trip, no stall. The final panel read "Plant at 15 MW, REACTOR POWER about 11 to 16 %, AVG COOLANT TEMPERATURE in its band." It offered "Next: Shutdown Part 2 ▸".
- **Plant time:** T+00:00:03 to T+00:47:34. About 12 plant-minutes of that was my own idle time at 10× (see S-2).
- **What mattered most:** the recipe works as written. Each step says "type X in LOAD, then tap INSERT N times each plant-minute while AVG COOLANT TEMPERATURE reads ≥ T", and both parts can be found on the board. The new RATE box sat under LOAD reading "5 MW/min", which is the step-2e check, so I did nothing there. The only real friction was at the step-4/5 boundary: an unexplained alarm dropped the speed to 1×, and in step 5d I had to recover from overcooling with 30 WITHDRAW taps.

## 2. Stuck points (ranked)

**S-1 (medium): an alarm the text never mentions drops the speed to 1× at the start of step 5.**
Step 5a: "Type 15 in LOAD, press Enter. Now twice as often: every half plant-minute while it walks down, AVG COOLANT TEMPERATURE reads 554 °F or more, tap INSERT 4 times."
- What I did: typed 15 + Enter at T+00:23:29 and set 10×. About 30 plant-seconds later the status line read "Dropped to real time — new alarm: Cooldown Rate High (>100 °F/hr)". The alarm count went to 1 and cleared on its own about 1 plant-minute later. The walk ran partly at 1× until "The walkthrough set the speed to 10×" appeared near T+00:26:30. I had made no taps in step 5 yet (Tavg 552–553, under 554), so the alarm came from the step-4 inserts. The step-3 background says COOLDOWN RATE goes "down to about −95 °F/hr". Nothing says it can pass −100 and raise an alarm, or what to do when it does.
- What would have unstuck me: a sentence in step 4 or 5 saying "a Cooldown Rate High alarm may flash as the step-4 inserts finish; it clears by itself, and you take no action".

**S-2 (medium): step 5d's recovery is slow if you are slow, and nothing warns you before 5d.**
Step 5d: "Check AVG COOLANT TEMPERATURE reads 547 °F or more and COOLDOWN RATE (under the ECCS card) reads between −30 and +30 °F/hr. If either misses, tap WITHDRAW 5 times (CONTROL column) a plant-minute apart until both hold."
- What I did: 5b and 5c were checked by T+00:28:30 (Tavg 551). Then I left the sim at 10× for about 12 plant-minutes (my own latency, roughly 70 s of wall time). By T+00:40:53, Tavg was 541 and COOLDOWN RATE was −42 °F/hr. I tapped WITHDRAW 5 times per plant-minute, 6 rounds, 30 taps in all (rods 510→540). Tavg climbed about 1 °F per minute and 5d passed at T+00:47:34 (Tavg 547, rate +4). The final panel says "held here, the plant slowly cools below its band", but that warning only appears AFTER the walkthrough is done. During 5c/5d the speed stays at 10× with nothing telling me to hurry or slow down.
- What would have unstuck me: put the "held here, the plant cools" warning in 5c itself, or drop to 1× when 5c checks off, the way the end of each step does.

**S-3 (low): the "hold 2 plant-minutes" clock restarts when you tap INSERT, though the same sub-step tells you to tap.**
Step 4b: "Once OUTPUT reaches 30 MW, leave LOAD alone for 2 plant-minutes. Each plant-minute AVG COOLANT TEMPERATURE reads 562 °F or more, tap INSERT 8 times."
- What I did: OUTPUT reached 30 at T+00:21:02. Tavg was 562, so I tapped INSERT 8 times. 4b did not check until T+00:23:12, about 2 min 10 s later. In step 5 the panel showed "Holding still... 5 of 120 plant-seconds — started again when the control moved". So the hold timer resets on any control, not only on LOAD. The text says only "leave LOAD alone".
- What would have unstuck me: say "leave the controls alone", or note that "the 2 minutes count from your last tap".

**S-4 (low): "status ARMED" for the steam dump. The only "ARMED" on the board belongs to another card.**
Step 2 note: "a faster RATE arms it (status ARMED)". Step 5e: "If the steam dump status reads ARMED, wait for AUTO to turn amber…"
- What I did: the STEAM DUMP card's top-right word read "TAVG" throughout, so 5e passed on its own. When I looked for "ARMED", the only place on the board was "ACCUMULATORS … 665 psi ARMED". A layman could think the dump is armed and go pressing AUTO.
- What would have unstuck me: "the word at the top right of the STEAM DUMP card reads ARMED instead of TAVG".

**S-5 (cosmetic): units and codes.** The text says "RATE of 5 MWe/min" but the box reads "5 MW/min". "C-7" and "WTSM 11.2" appear unexplained. They sit in the Industry line, so I skipped them harmlessly.

## 3. Per-step log

| Step | First sentence | What I did | Sim time to satisfy | Continue lit? | Alarms / confusion | Shots |
|---|---|---|---|---|---|---|
| 1 | "Start adding boron before any load comes off." | BORON CHEM read 613 (<650), so I clicked the BORON card's box (highlighted, read "613 ppm"), typed 680, pressed Enter. 1× (already running). | T+00:00:03 → 00:00:16 (instant on Enter) | Yes, "Step done — press Continue." | none | a3_start, a4_boron |
| 2 | "Take the first load off the turbine and let the reactor follow it down." | Typed 75 in LOAD + Enter, 10×. Tapped INSERT (CONTROL column) 3 times at each plant-minute mark while Tavg ≥ 577: 7 rounds, 21 taps (rods 606→585, inside the "20 to 30 taps" band). Tavg peaked at 584 (limit "under about 593"). OUTPUT reached 75 at about 00:06:09, a 5.5-plant-minute walk, matching "5 plant-minutes". Primary pressure low 2197. RATE box under LOAD read "5 MW/min", so 2e passed untouched. | 00:00:30 → 00:09:27 | Yes; the sim set the speed back to 1× | none. "status ARMED": see S-4 | a6_load75, a8_reached75, a8_after2b, a9_2c_done, a10_step2_done |
| 3 | "Take the load down to 50 MW, then trim AVG COOLANT TEMPERATURE after it." | LOAD 50 + Enter, 10×. INSERT ×5 per minute while Tavg ≥ 569: 7 rounds, 35 taps (585→550). Tavg max 575 (limit about 582). Power 72→46 %. Walk took 5 min, as stated. | 00:09:47 → 00:16:48 | Yes | none | a10_step3, s3_reached, s3_done |
| 4 | "Take the load down to 30 MW, then trim AVG COOLANT TEMPERATURE after it." | LOAD 30 + Enter, 10×. INSERT ×8 per minute while Tavg ≥ 562: 4 rounds, 32 taps (550→518). Tavg max 565 (limit about 570). Power fell to 25 %. 4b took about 2 min 10 s after the load arrived (S-3). | 00:17:02 → 00:23:12 | Yes | none during the step | a11_step4, s4_reached, s4_done, w4_done |
| 5 | "Take the load down to 15 MW, then trim AVG COOLANT TEMPERATURE after it." | LOAD 15 + Enter, 10×. Checked every half plant-minute: Tavg ≥ 554 at 00:25:59 and 00:26:30, so 2 × 4 = 8 INSERT taps (518→510), below the "15 to 30 taps" estimate. 5b/5c needed no taps (Tavg 554 then 551, under 557). Idle about 12 plant-minutes (S-2). 5d: WITHDRAW ×5 per minute, 6 rounds = 30 taps (510→540) until Tavg 547 and COOLDOWN RATE +4. 5e: steam dump already read TAVG. | 00:23:29 → 00:47:34 | Yes, then "✓ Walkthrough complete" | **"Cooldown Rate High (>100 °F/hr)"** at about 00:23:59, dropped to real time, self-cleared (S-1) | a12_step5, s5_reached15, s5_bc, a13_5d, s5d_done, a14_step5_done, a14_final |

Places where I did something the text did NOT say, to make a step pass:
- None was strictly needed. I chose 10× at each step start because each step says "Suggested time warp: 10×." The walkthrough's own "Walkthrough sets time warp" checkbox also set it at times.
- Step 4b: I waited past the stated 2 minutes because of the hidden timer reset (S-3).

## 4. Words and numbers I could not find on the board

| Words in text | What I found | Effect |
|---|---|---|
| "status ARMED" (steam dump) | Steam dump status read "TAVG". The only "ARMED" was on ACCUMULATORS. | Could mislead (S-4) |
| "5 MWe/min" | Box reads "5 MW/min" | Cosmetic |
| "C-7", "WTSM 11.2" | Not on the board | Ignored (Industry text) |
| "SG PRESS HI" | Never appeared; not visible before it alarms | None; never tripped |
| "Cooldown Rate High (>100 °F/hr)" alarm | Appeared on screen, but no text mentions it | S-1 |
| "COOLDOWN RATE (under the ECCS card)" | Found as "COOLDOWN RATE" at the bottom of the ECCS/CHARGING area | Found on the first look |

## 5. What the text got right

- Every control was named by its on-board label (LOAD, INSERT "in the CONTROL column", BORON card box, BORON CHEM), and I found each on the first try.
- The "type X, tap INSERT N times per plant-minute while Tavg ≥ T" recipe was fully mechanical and never needed judgement.
- The walk times (5, 5, 4, 3 plant-minutes) and the "30 seconds at 10×" conversion matched what I measured.
- The tap-count estimate for step 2 (20 to 30) matched: 21 taps.
- The temperature ceilings it quoted (593, 582, 570, 562 °F) were never exceeded (peaks 584, 575, 565, 556).
- The new RATE box sat right under LOAD, read 5 MW/min, and 2e checked itself with no action from me.
- The 5d recovery instruction ("tap WITHDRAW 5 times … until both hold") worked even from a 6 °F overcool.
- Stopping at 1× after each step meant I never overshot between steps.
