> **Record, not policy.** Layman pass, 2026-12-13, on lane/turbp 7d85d89c (the #873 governor-valve limit and its walkthrough recoveries), raise power then hold power, with two scripted habits (a 90 plant-min walk-away before raise step 8; warm-ups stopped 2-3 °F short). 2 of 2 legs completed, no strand, no trip. Stuck points in one clause each: S-1 the cooled plant gives no warning and the boron fallback that rescued it sits in a small-print note; S-2 the 5-min rods-still counter restarts on an INSERT tap without saying so; S-3 Continue stays dark without naming the unmet number; S-4 speed buttons overridden by the walkthrough; S-5 the GOVERNOR cue did not appear at LOAD 90 (correct: the valves only bind near 100 MWe); S-6 boron MIXING count rises; S-7 step-text counts off on this persona; S-8 "ΔREF has fallen 2 °F" lacks a start point. **None of S-1..S-8 has yet been through the coordinator re-measurement pass (skill layman-playthrough section 9); nothing here is filed.**

# Layman playthrough: Startup Part 3 (pwr_raise_power) + Hold Full Power (pwr_hold_power)

Build under test: lane/turbp 7d85d89c (page shows "Alpha 1.11.0-rc9 TEST BUILD"), `ui/shell.html?engine=pwr2`.
Player habits applied: (1) 100 plant-minutes left alone at 60x before step 8 of raise power; (2) stopped 2-3 °F short of every "until it reads N °F" warm-up target.
Temperatures are °F as the board shows them (US units only on the board; no SI shown).

## 1. Outcome

| Leg | Result | Steps completed | The one thing that mattered |
|---|---|---|---|
| Startup Part 3: raise power (`pwr_raise_power`) | Finished: 100.6 % power, OUTPUT 100 MW, Tavg 583 °F, rods 616, boron 837 ppm, T+3:09:16 | 9 of 9 | After the 100-minute distraction the plant had cooled 580 → 561 °F. Step 8's 3-step pulls ran the rods into the 619 limit 11 °F short (575 °F). Only the small-print fallback in 8c ("set the boron target 20 ppm lower once, and wait at 10×") recovered it, and that took about 20 plant-minutes. The walkthrough gave no warning at any point during the drift. |
| Hold Full Power (`pwr_hold_power`) | Finished: 100.5 %, OUTPUT 100 MW, Tavg 577 °F, rods 601, boron 807 ppm, T+3:56:24 | 5 of 5 | No stall. The loop "dilute, push in when above 584, pull 3 when below 577" is learnable by step 5. The cost is babysitting: about 4 plant-hours and 14 sets of withdraw taps. |

Wall time: about 65 minutes for both legs.

## 2. Stuck points (ranked)

Nothing stopped me outright. These are ranked by how close they came to stopping a layman, or by how much they made me do something the text did not say.

### S-1: Raise power step 8: a plant left alone arrives too cold for step 8 as written, and the text gives no warning until the rods hit their stop
- Step: Startup Part 3, step 8, item 8c (and the distraction before it).
- Text: "8c· If AVG COOLANT TEMPERATURE reads below 586 °F, withdraw at MED in 3-step pulls a plant-minute apart until it reads 586 °F." Note under it: "If CONTROL ROD POSITION reaches 619, stop pulling, set the boron target 20 ppm lower once, and wait at 10× for 586 °F, up to 40 plant-minutes. Repeat only if it falls short."
- What I did: Step 8 came up at T+0:39:41 with Tavg 576, rods 577 and LOAD still 90. I left it at 60x for 100 plant-minutes. Tavg rose to 580, then fell steadily to 561. ΔREF went from +3.2 to −16.0, PRESSURIZER LEVEL from 62 to 40 %, and boron sat at 855 ppm with "BORON STATUS HOLD". No alarm and no walkthrough line appeared during the drift (shot 21_rp_after_distraction). I then did 8a (LOAD 95) and 8c as written: 14 three-step pulls, 577 → 619, over 15 plant-minutes. Tavg only went 561 → 575, about 1 °F per pull, and the rods reached 619 with the water 11 °F short. I followed the note: boron target 855 → 835, wait at 10x. Tavg stayed flat at 575 for 5 plant-minutes, then climbed to 586 by about T+2:55, roughly 19 plant-minutes after the change. 8c and 8d then ticked.
- Off-script actions: none. The fallback note covered it. But the note is the fifth sentence of a grey italic paragraph that opens with "Heatup Rate High can light here: expected." A player skimming for the action would miss it.
- What would have unstuck me sooner: a line at the top of step 8 saying "If AVG COOLANT TEMPERATURE is far below 586 °F (more than about 10 °F), lower the boron target 20 ppm first, then pull"; better, the walkthrough flagging the drift while it happened.

### S-2: Raise power step 9: the 5-minute "hold still" wait restarts when you tap, and expires silently
- Step: Startup Part 3, step 9, item 9b.
- Text: "9b○ Leave the rods for 5 plant-minutes, then check AVG COOLANT TEMPERATURE reads 577 to 583 °F. Above 583 °F after that: tap INSERT 3 times each plant-minute until it reads 583 °F."
- What I did: I watched "Holding still… N of 300 plant-seconds" count up. At 300 s Tavg read 584. The counter line vanished, 9b stayed open, and the card said nothing. I waited one more plant-minute (still 584), then tapped INSERT 3 times (619 → 616). The counter came back as "Holding still… 55 of 300 plant-seconds — started again when the rods moved". That meant a second 5-minute wait the text never mentions. Tavg 583 at T+3:09:06, ready. Step 9 took 13 plant-minutes instead of 5.
- What would have unstuck me: "Each tap restarts the 5-minute wait" in the 9b text, and a visible "584 °F: above 583, tap INSERT 3" line when the counter ends instead of a blank.

### S-3: When I stopped short of a warm-up target, the card never told me why it was refusing
- Steps: raise power 7c (target 576) and 8c (target 586). In 4h and 6d one pull overshot the target, so the habit never applied.
- Text (7c): "If AVG COOLANT TEMPERATURE reads below 576 °F, withdraw at MED in 5-step pulls a plant-minute apart until it reads 576 °F, 20 to 30 steps in all."
- What I did: I stopped at 574 °F (7c) and at 584 °F (8c, during the boron wait) and pressed Continue. Continue stayed dark. The only change on the card was the hollow "○" next to the item. No message said "576 °F not reached yet". Both times the plant drifted up on its own: 574 → 576 over 2 plant-minutes in 7c, and 584 → 586 within about 4 plant-minutes in 8c. The card lit without any action from me.
- What would have unstuck me: when Continue is pressed while dark, show the unmet number, e.g. "AVG COOLANT TEMPERATURE 574 °F, needs 576 °F".

### S-4: The speed buttons do not do what I press while a walkthrough is running
- Steps: all of them.
- What I did: I clicked 10× in raise power step 4; `#warpInfo` said "The walkthrough set the speed to 10×", and a little later the bar showed "actual 5×". After the distraction I clicked 1×. The bar then showed 1× outlined AND 60× filled, with "actual 60×" (shot 21_rp_after_distraction). The "Walkthrough sets time warp" checkbox explains this, but only if you notice it.
- What would have unstuck me: when the walkthrough overrides a speed I pressed, the status line should say so ("you pressed 1×; the walkthrough holds 60× for this wait: untick 'Walkthrough sets time warp' to drive it yourself").

### S-5: The GOVERNOR cue the text teaches never appeared in this run
- Steps: raise power 8c note; hold step 1a; hold step 2 BACKGROUND.
- Text: "GOVERNOR at 100 % with OUTPUT short of LOAD means the water is too cool to carry the load: this warm-up is what brings OUTPUT up." (raise 8c). "Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall short." (hold step 1 and step 2 BACKGROUND).
- What I saw: after the distraction, Tavg was 561 °F, 13 °F below "about 574", and GOVERNOR read 96 % with OUTPUT 90 MW = LOAD 90 (shot 21). So the cue the text gives for "water too cool" was absent at the coldest moment of the run, because LOAD was 90, not 100. The "574 °F" threshold is only true at 100 MWe, and the text does not say so. During hold, GOVERNOR sat at 94 % at 581 °F. The word "GOVERNOR" on the TURBINE-GENERATOR card is a bare label. Only hovering it gives "Governor Valve — Steam admission valve position, 0–100 %". The walkthrough itself never says GOVERNOR is a steam valve.
- What would have unstuck me: "GOVERNOR is the turbine's steam valve; at 100 MWe it opens fully below about 574 °F (lower at lower loads)".

### S-6: The BORON STATUS numbers move in a way the text does not explain
- Steps: hold 2b, 4b, 5b ("until BORON STATUS reads HOLD").
- What I saw: "DILUTING 18→", "DILUTING 9→", then "MIXING 14→", "MIXING 5→" … "MIXING 1→", then "HOLD". The number went up when DILUTING became MIXING. The hover text says "with the ppm remaining", which does not explain the jump. The step only asks me to wait for HOLD, so this did not block me, but I could not tell how long I had left.
- What would have unstuck me: one clause in hold step 2: "the number counts down twice: DILUTING, then MIXING; wait for HOLD".

### S-7: Several counts and durations in the text did not match what I measured (no block, but they erode trust)
- Raise 4: "About 45 to 65 steps in all". I used 40 (507 → 547).
- Raise 6a: "About 12 to 16 plant-minutes, and 4 to 11 sets of taps". I got 6.5 plant-minutes (896 → 884 ppm) and 3 sets. Tavg kept rising through the inserts (569 → 575) and was above the 569 trigger when 6a ticked.
- Raise 7: "20 to 30 steps in all". I used 15.
- Raise finish card: "BORON CHEM near 855 ppm and CONTROL ROD POSITION about 600 of 627". Actual was 837 ppm and 616. That is my distraction's fault, but the summary states it as fact.
- Hold 5b ticked while CONTROL ROD POSITION read 592, although the 5b text includes "CONTROL ROD POSITION reads 600 or more". The sub-line for the rods stayed open until 601, so Continue was right; the 5b tick itself was misleading.

### S-8: Raise 4d: "fallen 2 °F" has no starting point
- Text: "4d· Leave the rods alone until ΔREF on ROD CONTROL has fallen 2 °F".
- What I saw: ΔREF was +0.7 before LOAD 15, −0.8 one second after, and −10.9 at my first poll. "Fallen 2 °F" from what? It ticked before I could act, so no harm, but I could not have judged it myself.
- What would have unstuck me: "until ΔREF reads 2 °F lower than it did when you set LOAD (it goes negative)".

## 3. Per-step log

### Leg 1: Startup Part 3, `pwr_raise_power` (Main Menu → Walkthroughs → Startup Part 3 → ▶ Start)
Starting condition: T+0, REACTOR POWER 9.6 %, Tavg 551 °F, PRIMARY PRESSURE 2235 psi, CONTROL ROD POSITION 507/627, BORON CHEM 917 ppm, LOAD 10 MW, OUTPUT 10 MW. Clock already running (play button showed ⏸).

| Step | First sentence | What I did | Time to satisfy / Continue | Confusion / notes | Shot |
|---|---|---|---|---|---|
| 1 | "Confirm the plant the startup handed over is ready to climb." | Read 1a-1c; all ticked on load. | 0 s; lit at once | none | 03_rp_start |
| 2 | "Make sure the turbine is on line and taking steam." | Checked LATCH lit, OUTPUT 10 MW. Nothing to press. | 0 s; lit | "LATCH lit" is a green outline only; I had to compare it with TRIP to tell which was lit. | 04_rp_s2 |
| 3 | "Start the boron dilution that carries most of the climb." | ON already lit. Found "0-2500 ppm" on the BORON card; the box under it read "917 ppm". Triple-clicked, typed 855, Enter. | a few s; lit | Text said "the BORON card's 0-2500 ppm box": "0-2500 ppm" is the heading next to the box, not in it. It took one look to find. | 05_rp_s3, 06_rp_s3_boron |
| 4 | "Take the first stage to 30 MWe in two moves, load leading and rods following." | 4a skipped (551 > 545). 4b LOAD box: 15 + Enter. 4c/4d ticked by my first poll (T+3:02: Tavg 541, ΔREF −10.9). 4e: CONTROL WITHDRAW at MED held about 2.9 s per 10 steps (1 s = 3 steps at 5×). Pulls 507 → 517 (T+4:30, Tavg 540), then 517 → 527 a plant-minute later (Tavg 549) → 555 °F, overshooting 553, so the habit never bit. 4f LOAD 30. 4g: Tavg first rose to 563, then fell; one pull 527 → 537 at 550 °F; 4g ticked at T+10:02 (P 31.8). 4h: Tavg 553, pull 537 → 547 → 557 at T+11:47, ready. | about 12 plant-minutes; lit | 4d "fallen 2 °F" (S-8). "Pressurizer Pressure Low" alarmed at 00:08:19 (2061 psi); the text forewarned it. The speeds I pressed were overridden (S-4). 40 steps used vs "45 to 65". After ready, Tavg kept rising 557 → 562 with the rods still. | 07, 08, 09, 10, 11, 12 |
| 5 | "Take the second stage to 50 MWe the same way." | LOAD 50. Tavg 565 for 2 min, fell to 561 at T+14:45 → one 10-step pull 547 → 557. 5b and 5c ticked at T+17:03 (P 50.8, Tavg 563). | 4.5 plant-minutes; lit | none; within "10 to 30 steps" | 13, 14 |
| 6 | "Let the dilution catch up, then take the third stage to 75 MWe." | 6a: waited for boron ≤ 885; at 569 °F or more, tapped INSERT 5 times, 3 sets (557 → 542). Boron 884 at T+24:44 (Tavg 575). 6b LOAD 75. 6c: 5-step pulls ×3 at 570/567/566 °F; ticked at T+30:30 (P 76.9). 6d: pull 557 → 562 → 570. Habit: called it done at 570. Tavg drifted to 573 and the card lit by itself at T+32:37. | about 15 plant-minutes; lit | 6a duration and taps off the text's ranges, and Tavg rose despite the inserts (S-7). | 15, 16, 17 |
| 7 | "Take the fourth stage to 90 MWe with a smaller pull." | LOAD 90. 7b: pulls 562 → 567 (574 °F), 567 → 572; ticked at T+36:24 (P 91.2). 7c: pull 572 → 577 → 574 °F. Habit: stopped at 574 and pressed Continue (dark). 2 plant-minutes later Tavg read 576 and the card lit at T+39:32. | 6.5 plant-minutes; lit after drift | The card did not say why it was refusing (S-3). 15 steps vs "20 to 30". | 18, 19 |
| (distraction) | before step 8 | Step 8 shown, LOAD still 90. Left untouched at 60× from T+0:39:41 to T+2:19:36 (100 plant-minutes). | n/a | Tavg 580 → 561, ΔREF +3.2 → −16.0, PZR level 62 → 40 %, GOVERNOR 96 %, boron HOLD at 855. No alarm and no walkthrough message. | 20, 21 |
| 8 | "Warm the plant at 95 MWe, then take the last stage to full load." | 8a LOAD 95 (T+2:19:57). 8b already ticked (855 ≤ 860). 8c: 14 three-step pulls a plant-minute apart, 577 → 619; Tavg 561 → 575. Rods at 619 → stopped pulling, boron target 855 → 835 as the note says, waited at 10×. Tavg flat 575 for 5 min, then 579 (2:45), 583 (2:48), 584 (2:51). Habit: called it done at 584 and pressed Continue (dark). By T+2:55:11 Tavg 586; 8c and 8d ticked. 8e LOAD 100. 8f and 8g ticked at T+2:56:18 (P 98.6, Tavg 584, rods 619 = "619 or below"). | 36 plant-minutes; lit | See S-1. No "Heatup Rate High" alarm appeared despite the text's warning. | 22, 23, 24, 25, 26, 27 |
| 9 | "Confirm full power, with the temperature settled near 580 °F." | 9a ticked on arrival (P 99.4, OUTPUT 100). 9b: left rods for the 300 s counter; at 300 s Tavg 584. Waited 1 min, then tapped INSERT 3 times (619 → 616); the counter restarted; Tavg 583; ready at T+3:09:06. | 13 plant-minutes; lit | S-2 | 28, 29 |
| end | "✓ Walkthrough complete" | Pressed Continue. | | Summary says boron near 855 and rods about 600; actual 837 and 616 (S-7). Offers "Next: Hold Full Power ▸". | 30 |

### Leg 2: Hold Full Power, `pwr_hold_power` (Main Menu → Walkthroughs → Hold Full Power → ▶ Start)
▶ Start brought up an inline prompt: "This restarts the plant. Your current plant will be lost. [Restart plant] [Cancel]". I pressed Restart plant (31_hold_s1). Starting condition: T+0, P 100.5 %, Tavg 580, rods 599, boron 857 (box 857), OUTPUT 100.

| Step | First sentence | What I did | Time / Continue | Confusion / notes | Shot |
|---|---|---|---|---|---|
| 1 | "Read the plant at full power, then start the first dilution." | 1a and 1b ticked on load. 1c "Lower the boron target by 10 ppm": the box read 857, so I typed 847 + Enter. | under 2 plant-minutes; lit | The text does not give the number, so I had to read the box and subtract. That was easy because the box shows the current target. The GOVERNOR line in 1a did not apply (OUTPUT 100). | 32, 33 |
| 2 | "Push the rods in as the dilution warms the water." | Watched at 60×. Tavg 585 at T+12:38 → held INSERT at MED 599 → 589 (1.7 s). 2a ticked (580 °F). Waited; BORON STATUS "MIXING 6→ … 1→" then HOLD at T+24:57; ready. | 23 plant-minutes; lit | MIXING/DILUTING numbers (S-6). "Dilution takes about 25 plant-minutes" was accurate. | 34, 35 |
| 3 | "Pull the rods back out as the xenon cools the water." | Rods 589 (< 600), so the note's "skip the pulls" branch did not apply. Waited at 60×; Tavg 581 → 576 by T+52:05. Tapped WITHDRAW 3 times at MED (589 → 592) → 577 (+1 °F) → 3a ticked. Repeated at 576 °F at T+59:11 (→ 595), T+1:04:47 (→ 598), T+1:11:53 (→ 601). Ready at T+1:13:11 (rods 601, Tavg 577). | 47 plant-minutes; lit | **The step 3 note: I noticed and understood it.** It sits in small grey italic directly under 3a: "If CONTROL ROD POSITION already reads 600 or more, skip the pulls: the step finishes once the water reads 580 °F or below. The rods stop by themselves above 103 % REACTOR POWER: wait a plant-minute. A missed pull does no harm: the plant takes hours to cool to a trip." It is three unrelated facts in one paragraph. The first applied only if rods were ≥ 600 (mine were 589, so I correctly ignored it). The second (103 % rod stop) never came up because power stayed 100.2-101.1 %. The third was reassuring. A reader could take "the step finishes once the water reads 580 °F or below" as the done-when for everyone. 3b's own text corrects that ("until CONTROL ROD POSITION reads 600 or more and the water is at 580 °F or below"). Each 3-step pull held for 5-7 plant-minutes, matching "about 6". The panel title had scrolled to "…full power" (36_hold_s3). | 36, 37_*, 38 |
| 4 | "Dilute again: rods in, then back out." | Box 847 → typed 827. DILUTING 18 → 9, MIXING 14 → 1, HOLD at T+1:46:31. INSERT 10 twice when above 584 (601 → 591 → 581; Tavg peaked 585). 4b ticked at T+1:47:43. Then Tavg 581 → 576 by T+2:08; 7 sets of WITHDRAW ×3, about every 5-6 plant-minutes, 581 → 602. Ready at T+2:41:25 (577 °F). | 88 plant-minutes; lit | "as before" worked: I knew what to do from steps 2 and 3. Long babysit: 7 sets of taps. | 39, 40, 41 |
| 5 | "One more time, by yourself." | Box 827 → 807. One INSERT 10 at 584 °F (602 → 592). HOLD at about T+3:22. Then 3 sets of WITHDRAW ×3 (592 → 601) as Tavg sat at 576-577. Ready at T+3:56:15 (577 °F, P 100.5, OUTPUT 100). | 75 plant-minutes; lit | 5b ticked while rods were 592 (S-7). Never needed "Below 572 °F … lower the boron target another 10 ppm". | 42, 43, 44 |
| end | "✓ Walkthrough complete" | Continue. | | Summary matched the plant (OUTPUT 100, Tavg near 580, rods near the top). Offers "Next: Shutdown Part 1 ▸". | 45 |

Places I had to do something the text did not say in order to pass:
- Hold ▶ Start: press "Restart plant" on the confirmation (obvious, but unmentioned).
- Hold 1c, 4a, 5a: read the current target in the box and do the subtraction myself (the text gives only "by 10/20 ppm").
- Raise 9b: wait out a second 5-minute counter after the INSERT taps.
- Nothing else. Every other pass came from doing exactly what the text said, or from waiting.

## 4. Words and numbers vs the board

| Walkthrough said | On the board |
|---|---|
| "the BORON card's 0-2500 ppm box" | Heading "0-2500 ppm" on the BORON card; the box beside it shows the current target ("917 ppm"). Findable. |
| "ΔREF on ROD CONTROL" | "ΔREF −8.4 °F" in small text in the ROD CONTROL header, top-right. Findable but tiny. |
| "ΔREF … has fallen 2 °F" | The board shows only the current value; there is no reference point for "fallen" (S-8). |
| "GOVERNOR at 100 %" / "Below about 574 °F the GOVERNOR reaches 100 %" | "GOVERNOR 96 %" at 561 °F with LOAD 90 MW; 94 % at 581 °F with LOAD 100. Never 100 % in this run. The card does not say it is a valve; the hover does ("Governor Valve — Steam admission valve position"). |
| "BORON STATUS reads HOLD" | "BORON STATUS" panel under CHARGING: "DILUTING 18→", "MIXING 14→", "HOLD". The countdown numbers are unexplained in the text. |
| "Heatup Rate High can light here" (raise 5, 6, 8) | Never lit in my run. |
| "Pressurizer Pressure Low can light here" (raise 4, 6) | Lit once, 00:08:19, at 2061 psi. |
| "103 % rod stop" | No 103 % indicator on the board; never reached (max 101.8 %). |
| "OUTPUT" | TURBINE-GENERATOR card "OUTPUT 30 MW". Findable. |
| "CONTROL ROD POSITION" | NUC INSTR card "CONTROL ROD POSITION 507 /627". Findable. |
| "withdraw at MED" | ROD CONTROL: SLOW / MED / FAST, with MED pre-lit. Findable. |
| "One plant-minute is 6 seconds at 10×" | Correct; but the walkthrough often held a different speed than the one I clicked (S-4). |
| "Holding still… N of 300 plant-seconds" (raise 9b) | On the card; disappears silently at 300 s if the temperature is out of band (S-2). |
| Raise finish: "BORON CHEM near 855 ppm and CONTROL ROD POSITION about 600" | 837 ppm, 616/627 (after my distraction). |

## 5. What the text got right
- Every control the text named was on the board with the same words (LOAD, OUTPUT, LATCH, TRIP, WITHDRAW, INSERT, MED, BORON CHEM, BORON STATUS, CONTROL ROD POSITION, AVG COOLANT TEMPERATURE).
- The "Suggested time warp" line on each item made the waits manageable.
- Raise 4 forewarned the Pressurizer Pressure Low alarm that did light.
- Raise 8c's fallback (rods at 619 → boron 20 ppm lower → wait) worked: 575 → 586 °F in about 19 plant-minutes, inside "up to 40".
- Raise 7's "If LOAD changes by itself, the turbine ran back…" contingency was present (not triggered).
- Hold step 2's "about 25 plant-minutes" was accurate (23 measured).
- Hold step 3's "each 3-step pull holds it for about 6 plant-minutes" was accurate (5-7 measured).
- Hold 3a's "watch it rise 1 °F or more" was a checkable cue and it happened (576 → 577).
- Hold steps 4 and 5 ("as before", "by yourself") worked because steps 2 and 3 had taught the loop.
- The hover scanner explains every label I hovered (GOVERNOR value, ΔREF, BORON STATUS).
- The 9b counter told me the restart reason ("— started again when the rods moved") once it reappeared.
- Every step ended with Continue lit and the plant in band; no trip in either leg.
