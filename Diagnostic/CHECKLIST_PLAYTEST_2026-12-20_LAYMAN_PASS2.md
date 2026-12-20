> **Record, not policy.** Layman pass 2 of 2026-12-20, Shutdown Part 3 (pwr_cooldown) alone, on develop aea58c8f (Alpha 1.11.3-rc13), headless browser. 1 of 1 leg completed first time, 14 of 14 steps, never stuck. Stuck points, after the verification pass: S-1 SUBCOOLING MARGIN pegged at 149 °F (82.8 °C) while step 6 says pressure spends it (confirmed); S-2 step 13's "290 to 370 psi" (narrowed: true on arrival for the card's own route, low for a player who lingers; never near 440 psi (3.03 MPa)); S-3 a player's 600× press on a finished step, line blank (confirmed); S-4 three pressures for one block (confirmed); S-5 step 14's background over a board reading 4 psi (28 kPa) (confirmed); S-6 small mismatches (14a's SCRAM words: refuted as a defect, the row is met on arrival and conditional; RAMPING past step 4: refuted as a defect, the walk runs to 265.1 plant-min; the chart lag: not measured). **Corrections to the body:** the T+00:00 → step-1 clock jump the reviewer could not explain is the S-3 mechanism (the script's own 600× press), not a runtime fault; the "unmentioned alarms" are status reclassifications (Mode 4/5, arrive acknowledged), but the "plant depressurized" label was wrong at Mode 4 entry, 1916 psia (13.21 MPa) — now "expected below Hot Standby"; the Main Menu's "Free Play" Continue line is by design (a finished walkthrough leaves free play). Fixes: lane/cool2, session log 2026-12-20-develop-c in `Diagnostic/TUNING_LOG.md`.

# Layman playthrough: pwr_cooldown (Shutdown Part 3)

Build: develop aea58c8f (Alpha 1.11.3-rc13). Started from Main Menu → Walkthroughs → ▶ Start. Screenshots: `shots/c2_step1.png` … `shots/c33_menu.png`.

## 1. Outcome

- **Leg:** Shutdown Part 3, Mode 3, Hot Standby → Mode 5, Cold Shutdown, controlled cooldown.
- **Result:** COMPLETE, 14 of 14 steps. The card read "✓ Walkthrough complete" and offered "Next: Startup Part 1 ▸".
- **Wall time:** about 12 minutes of play. Plant clock T+00:00 → T+08:48. About 78 plant-minutes of that came from a speed press of my own after step 11 (see S-3).
- **The one thing that mattered:** I never got stuck. Every control the text named was on the board under its exact words. The hard spot, the spray cut-off in step 11c, worked because the walkthrough dropped the speed to 10× by itself at 47 °F (26.1 °C) of margin. I pressed OFF at 44 °F (24.4 °C).
- **Main Menu Continue line afterwards:** `▶ Continue — Free Play, Mode 5, Cold Shutdown, saved just now`. It says "Free Play" even though what I had just finished was a walkthrough.

## 2. Stuck points, ranked

None of these stopped me. They are ranked by how badly they would mislead a layman.

**S-1. SUBCOOLING MARGIN sits flat at 149 °F (82.8 °C) while the text says pressure is "spending" it (steps 5–8, 11d–14).**
- Step 6 BACKGROUND, quoted: "Lowering pressure spends SUBCOOLING MARGIN, how far the reactor water is below boiling, and it has to stay positive."
- What I did: I watched the tile while pressure fell from 1765 to about 700 psi (12.17 to about 4.83 MPa). It read 149, 149, 149… with the bar pegged. It only began to move below about 600 psi (4.14 MPa) (140 at 568 psi (3.92 MPa), 120 at 473 psi (3.26 MPa)). After the spray was shut in step 11 it went back to 149 and stayed there to the end, with pressure at 410 psi (2.83 MPa) and the water at 155 °F (68.3 °C).
- To a layman, 149 looks like a broken gauge or a ceiling, and the lesson "pressure spends margin" cannot be seen until step 8.
- What would have unstuck me: one line saying the tile tops out at 149 °F (82.8 °C) (if that is what happens), or a tile that keeps counting.
**Measured:** routes harness (`run_walkthrough_routes` child, VLOG every 30 plant-s), seed 42: the tile pegs at its 149.4 °F (83 °C) instrument top at 124.8 plant-min (step 4, 1923 psia (13.26 MPa)) and comes off it at 612 psia (4.22 MPa) in step 8 (true margin 147.6 °F (82.0 °C)); typical seed 7, spray_off_late and spray_off_at_rhr the same 612 psia (4.22 MPa), acc_close_late_600 599 psia (4.13 MPa) in step 7, a 10 h linger route 581 psia (4.01 MPa) (60 s samples). It pegs again during 11d: 341.4 plant-min (253 psia (1.74 MPa)) typical, 347.0 with the spray shut at 40 °F, 370.0 spray_off_late.
**Verdict:** confirmed. 6c's note now says the tile stays at 149 °F (82.8 °C), the top of its scale, until PRIMARY PRESSURE falls to about 600 psi (4.14 MPa); 11d's note says it climbs back to 149 °F (82.8 °C) as the water cools.

**S-2. Step 13's pressure range did not match what I saw.**
- Step 13 text, quoted: "PRIMARY PRESSURE reads about 290 to 370 psi, climbing about 1 psi a plant-minute."
- What I saw: 410 psi (2.83 MPa) at T+08:39, and 412–413 psi (2.84–2.85 MPa) by T+08:48.
- Step 8 says RHR cannot be aligned above 440 psi (3.03 MPa). A layman who reads the two together would worry that pressure is creeping toward a limit.
- This is partly my fault: my 600× press after step 11 (S-3) added about 78 plant-minutes before I reached step 13. Even so, at T+07:21, the moment step 11 completed, pressure was already 359 psi (2.48 MPa).
- What would have unstuck me: a range that covers a player who lingers, or a sentence saying what happens if pressure reaches 440 psi with RHR already aligned.
**Measured:** tile pressure at step 13 on arrival: typical seeds 42 and 7 352–357 psia (2.43–2.46 MPa), the spray shut at 40 °F (22.2 °C) (the card's floor) 331 (2.28 MPa), spray_off_at_rhr 369 (2.54 MPa). Lingering after step 11 (typical): 10 plant-min at 1× 366 (2.52 MPa) (374 (2.58 MPa) max), 78 plant-min at 600× 406 (2.80 MPa), 300 plant-min 411.5 (2.84 MPa), peak 414.7 psia (2.86 MPa) near 9 plant-h then falling (366 (2.52 MPa) at 28.8 h); never 440 psi (3.03 MPa). 440 psi is ALIGN's interlock only; the open valve auto-closes at 600 psia (4.14 MPa). Off the card, the spray shut at 30 °F (16.7 °C) arrives at 237 (1.63 MPa) and peaks at 312.5 (2.15 MPa) over 10 plant-h.
**Verdict:** narrowed — the old range held on arrival for the card's own route; the reviewer's 410 psi (2.83 MPa) was the 78-minute linger. Step 13's note now reads "about 330 to 415 psi: it climbs about 1 psi a plant-minute, tops out no higher than about 415 psi, then drifts back down. RHR stays in service; the 440 psi limit applies only to aligning it."

**S-3. My own deviation: one press of 600× after step 11 had already finished.**
- Steps 11c and 11d, quoted: "Suggested time warp: 10×, for the cut-off." and "Suggested time warp: 600×."
- What I did: after pressing SPRAY OFF, the walkthrough set 600× itself. #warpInfo read: "The walkthrough set the speed to 600×." Step 11 then finished and the walkthrough set the speed back to 1×. #warpInfo read: "Step done — the walkthrough set the speed back to 1×."
- My script had not yet seen the 600× and pressed it again, about 1.5 s later. The plant then ran at 600× while the Continue button sat lit, from T+07:21 to T+08:39.
- Nothing on the card warned that I was warping a finished step. Nothing broke: AVG COOLANT TEMPERATURE went from 198 to 159 °F (92.2 to 70.6 °C), and pressure from 359 to 410 psi (2.48 to 2.83 MPa).
- What would have unstuck me: nothing in the text. This one is on me. But a real player who presses 600× the instant they read "600×" will race the auto-reset the same way.
**Measured:** `ui/app.js` read: `cklStepSpeed` returns 1 on every met step and the hand-back note retires when the clock leaves 1×, so a player's press after the hand-back left `#warpInfo` blank. The same mechanism explains the T+00:00 → step 1 clock jump (the script's scripted 600× press).
**Verdict:** confirmed. `#warpInfo` now reads "Step done — the clock is still running at N×. Press Continue." on a met step running above 1× that the walkthrough did not set; `verify_flags_ui` check added, injection-proven.

**S-4. The trip-block rows show different pressures from the step text (step 3).**
- Step 2, quoted: "The plant only lets you block its low-pressure protection below 1972 psi."
- The TRIP BLOCKS panel rows read "PZR PRESS LO-LO / REACTOR TRIP · 1775 psi (P-11 PERMISSIVE)" and "SI REACTOR TRIP / REACTOR TRIP · 1715 psi (P-11 PERMISSIVE)".
- A layman sees three pressures (1972, 1775, 1715) for "blocking" and cannot tell which is the trip and which is the permission. The BLOCK buttons worked at 1939 psi (13.37 MPa), so it did not stop me.
- What would have unstuck me: "1972 psi" (13.60 MPa) printed on the row as the "can block below" figure, or the step saying that 1775 and 1715 (12.24 and 11.82 MPa) are the trip points.
**Measured:** `engines/pwr2/pwr2_protection.js`: low-pressure trip 1775 psia (12.24 MPa), SI actuation 1715 psia (11.82 MPa), P-11 block permissive 1972.5 psi (13.6 MPa).
**Verdict:** confirmed. Step 2's background now names both trip points and says they are the figures on the TRIP BLOCKS rows; 1972 psi (13.60 MPa) stays as the block permissive.

**S-5. Step 14's background contradicts the board.**
- Step 14 BACKGROUND, quoted: "Left at 120 psi, the dump would pull SG PRESS below 1020 psi and cool the plant just as the heatup needs it held."
- On the board, SG PRESS already read 4 psi (28 kPa), with DUMP SETPOINT at 1020 (7.03 MPa) and the status CLOSED. A layman reads "held at 1020" and sees 4.
- What would have unstuck me: "the dump opens again only when SG PRESS climbs past 1020 psi during the heatup."
**Measured:** `pwr2_dumpctl.js`: CLOSE ('off') gives no demand whatever the setpoint; the heatup re-arms the dump only at its step 12 (AUTO at Hot Standby, setpoint checked first). `measure_stack`, hot_zero_power, CLOSE, 120 psi (827 kPa) typed, AUTO at 60 s: the walk starts from the header, Tavg 547.0 → 509.0 °F (286.1 → 265.0 °C) in 40 plant-min (57 °F/hr, 31.7 °C/hr), SG PRESS 1020 → 735 psi (7.03 → 5.07 MPa).
**Verdict:** confirmed. Step 14's background now says the dump stays shut with CLOSE lit whatever DUMP SETPOINT reads, until the heatup presses AUTO at Hot Standby; left at 120 psi (827 kPa) AUTO would walk the plant back down at about 60 °F per hour (33.3 °C per hour).

**S-6. Small mismatches between the words and the board.**
- Step 14a says "If SCRAM reads SCRAMMED / PRESS TO RESET". The button read "SCRAM / PRESS TO ARM" and 14a was already ticked. It was harmless, but those words were never on the board.
- After step 4, the STEAM DUMP status kept reading RAMPING at SG PRESS 125–127 psi (862–876 kPa) against a 120 psi (827 kPa) setpoint, through step 6.
- The pressure line on the chart lagged the PRIMARY PRESSURE tile by about 75 psi (517 kPa) (chart 1677 psi (11.56 MPa), tile 1601 psi (11.04 MPa) at the end of step 6).
**Measured:** 14a: graded on `scrammed`, met on arrival for a standalone cooldown, conditional wording ("If SCRAM reads …"). RAMPING: `control_state.steam_dump_ramping` with the valve tag at 1 % or more, typical seed 42, from 60.3 plant-min (step 4) to 265.1 (step 8 entry); step 4 ends at 262.9. Chart lag: not measured.
**Verdict:** 14a refuted as a defect (wording unchanged); RAMPING refuted as a defect — 4b's note now says it reads RAMPING for about 2 plant-minutes after step 4; the chart lag is not measured.

## 3. Per-step log

| Step | First sentence | What I did | Time to satisfy | Continue lit? | Notes / confusion |
|---|---|---|---|---|---|
| 1 | "Add the boron a cold core needs before any cooling starts." | Typed 938 in the BORON 0-2500 ppm box and pressed Enter. BORON STATUS read BORATING. Pressed 600×. | 1b had already passed at my first poll (BORON CHEM 880, T+00:55:32), about 2 s of wall time. | Yes | #warpInfo: "Step done — the walkthrough set the speed back to 1×." By the time step 2 started the clock read T+01:34:40, so roughly 39 more plant-minutes ran after "set back to 1×". Seen, cause unknown. |
| 2 | "Bring pressure under the point where the low-pressure protection can be blocked." | SET PZR PRESSURE 1900 + Enter, at 1×. | ~30 s wall (2248 → 1968 psi (15.50 → 13.57 MPa)) | Yes, at 1968 psi | #warpInfo on entry: "The walkthrough set the speed to 1× for the next action." I did not catch "Pressure Relief Valve Open": I wasn't polling alarms here, and the final list showed only Pressurizer Pressure Low and Turbine Trip / Low Steam Demand. Pressure fell on PZR SPRAY 100 %. |
| 3 | "Block the protection that would read the cooldown as a leak." | TRIP BLOCKS → BLOCK on PZR PRESS LO-LO → BLOCK on SI REACTOR TRIP → STOP on ECCS. | ~5 s | Yes | Both rows read BLOCKED. See S-4. The panel covered part of the board but not the ECCS card. |
| 4 | "Cool the plant on the steam dump to where residual heat removal (RHR) can take over." | 4a was already ticked. Typed 120 in DUMP SETPOINT + Enter. The walkthrough set 600× itself. | ~24 s wall, about 3 h 07 plant (547 → 346 °F (286.1 → 174.4 °C)) | Yes | #warpInfo: "The walkthrough set the speed to 600× — watch the chart.", then "Step done — the walkthrough set the speed back to 1×." All three alarms the step named appeared and were labelled "step 4". About 64 °F per hour (35.6 °C per hour), matching the text's "about 60". |
| 5 | "Take the pressure setpoint to the bottom of its range." | SET PZR PRESSURE 1700 + Enter. | ~12 s wall, at 1765 psi (12.17 MPa) | Yes | "Pressure Relief Valve Open" came in at 04:57:34 and cleared by 04:57:46, matching "about ten plant-seconds". Unmentioned alarm: "Pressurizer Pressure Very Low — expected, plant depressurized" (04:57:42). The tile header changed to "LO TRIP BLKD". |
| 6 | "Hand pressure control from the heaters to the spray." | HEATER OFF; typed 50 in the SPRAY box + Enter; SPRAY MANUAL; pressed 5×. | ~35 s wall (1720 → 1601 psi (11.86 → 11.04 MPa)), about 3.5 psi a second (24 kPa a second) | Yes | #warpInfo on its own: "Held at real time — the plant needs you here". 6b stayed unticked for about a second after the clicks, then ticked. |
| 7 | "Isolate the accumulators while pressure is inside their window." | Clicked the glowing valve symbol above the ACCUMULATORS tile at 1517 psi (10.46 MPa). | ~1 s | Yes | Easy: the valve was highlighted, and the hint "left of ECCS INJ FLOW" was exact. The tile read ISOLATED. |
| 8 | "Bring pressure under the RHR limit on the spray." | Waited. The walkthrough set 60× itself. | ~6 s wall (704 → 411 psi (4.85 → 2.83 MPa)) | Yes | Margin fell 149 → 105, so "stays well above 100 °F" held. PRESSURIZER LEVEL 26–27 %. |
| 9 | "Put RHR in service as the cooldown loop." | ALIGN at 403 psi (2.78 MPa); HX SPLIT 7 + Enter. | ~3 s | Yes | Fine. |
| 10 | "Take the reactor coolant pumps off now that RHR is circulating." | Pressed OFF above RCP FLOW. | ~14 s wall (RCP FLOW 110 → 46 %) | Yes | Unmentioned alarm: "Reactor Coolant Pumps Secured" (05:11:12). "Shutdown Cooling Not In Service" cleared. |
| 11 | "Cool on RHR into Mode 5, inside the 100 °F per hour limit." | HX SPLIT 8. The walkthrough set 60×; at margin 47 it set 10× itself. **Pressed SPRAY OFF at margin 44 °F (24.4 °C), pressure 146 psi (1.01 MPa), PZR level 27 %, T+05:26:59.** The walkthrough then set 600×. | ~36 s wall, about 2 h 09 plant (338 → 198 °F (170.0 → 92.2 °C)) | Yes, at 198 °F (92.2 °C) | #warpInfo, in order: "The walkthrough set the speed to 60×." → "The walkthrough set the speed to 10× for the next action." → "The walkthrough set the speed to 600×." → "Step done — the walkthrough set the speed back to 1×." Cooldown Rate High never came in. COOLDOWN RATE read −22 to −61 °F/hr (−12.2 to −33.9 °C/hr) when I looked. After spray off, pressure rose to 313–359 psi (2.16–2.48 MPa). Then my own stray 600× press (S-3). |
| 12 | "Shut the spray now that the plant is cold." | Nothing: already ticked ("if step 11 has not already"). | 0 | Yes | Fine. |
| 13 | "Confirm the plant is in Mode 5, Cold Shutdown." | Nothing: all five checks were ticked on arrival. | 0 | Yes | Pressure 410 psi (2.83 MPa) against the text's "about 290 to 370" (S-2). |
| 14 | "Leave the plant lined up for the next heatup." | FAST; INSERT under SHUTDOWN once; CLOSE on STEAM DUMP; DUMP SETPOINT 1020 + Enter. The walkthrough set 60×. | ~8 s wall, ~7 plant-min (shutdown rods 627 → 0) | Yes | 14a was ticked on arrival. See S-5 and S-6. Final card: "Mode 5, Cold Shutdown: water below 199 °F, RHR carrying the plant, … the steam dump closed at 1020 psi." |

**Places I did something the text did not say:**
- Step 6: I chose 5× because the step said so; that is in the text. The walkthrough did not set 5× itself.
- After step 11 completed: one 600× press that the text did not call for (S-3).
- Every other step was done exactly as written.

**Every #warpInfo text seen:**
- "Step done — the walkthrough set the speed back to 1×."
- "The walkthrough set the speed to 1× for the next action."
- "The walkthrough set the speed to 600× — watch the chart."
- "Held at real time — the plant needs you here"
- "The walkthrough set the speed to 60×."
- "The walkthrough set the speed to 10× for the next action."
- "The walkthrough set the speed to 600×."

**Alarms the steps did not mention:**
- "Pressurizer Pressure Very Low — expected, plant depressurized" (step 5).
- "Reactor Coolant Pumps Secured" (step 10).
- "Turbine Secured — no steam demand" (step 4, 04:53:55).
- "Pressurizer Pressure Low — expected, plant depressurized" also showed at 04:53:55 while pressure was still about 1890 psi (13.03 MPa), so "depressurized" read oddly.

## 4. Words and numbers I could not find on the board

- "SCRAMMED / PRESS TO RESET" (step 14a). The board showed "SCRAM / PRESS TO ARM".
- "1972 psi" (step 2). It is not printed on the TRIP BLOCKS rows, which show 1775 and 1715 psi (12.24 and 11.82 MPa) instead.
- I did not observe "Pressure Relief Valve Open" in step 2; I was not polling the alarm list there.
- Everything else the steps named was found under its exact words on the first try: BORON card 0-2500 ppm box, BORON STATUS, BORON CHEM, SET PZR PRESSURE, TRIP BLOCKS, PZR PRESS LO-LO, SI REACTOR TRIP, ECCS STOP, STEAM DUMP AUTO / STM PRESS, DUMP SETPOINT, HEATER OFF, SPRAY box, MANUAL, the accumulator valve symbol, ALIGN, HX SPLIT, RCP FLOW OFF, COOLDOWN RATE, FAST, INSERT under SHUTDOWN, CLOSE.

## 5. What the text got right

- Every control name matched the board label exactly, and each one was found on the first try.
- Step 4's "about 20 seconds" at 600× was right: 24 s.
- Step 6's "about 3 psi a second" was right: 3.5 (24 kPa a second).
- Step 7's location hint ("just above the ACCUMULATORS tile, left of ECCS INJ FLOW") plus the glowing symbol made a diagram click trivial.
- Step 11's split into wait for 47 → cut off below 45 → never before 45, together with the automatic drop to 10× at 47, made the one judgement step easy to hit (44 °F (24.4 °C)).
- The "expected" alarm notes in steps 4 and 5 matched what came in, and the step-4 alarms were tagged "step 4" in the list.
- Steps 12, 13 and 14a say "if not already" and were pre-ticked, so a player who had already done them is not made to act twice.
- The completion summary lists the final lineup in plain words.
