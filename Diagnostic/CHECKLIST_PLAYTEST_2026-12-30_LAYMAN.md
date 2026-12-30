> **Record, not policy.** One fresh-context pass of 2026-12-30 on `tmp/1.13` at 5a4aba31, new board: six walkthroughs on a desktop (57 of 57 steps) and Three Mile Island on a phone (to its end). Fixed on the same day: S-1 (TAGGED did nothing
> on a phone), S-2 (the clock stopped for an alarm that came and went and not for the one waited for), S-3 (the help box), S-4 (Water left), S-5 (the due key out of sight), S-6 (Coolant flow ticked at 78 %), S-8, S-9, S-11.
> **Corrected by measurement:** S-4 said four readings are nowhere on the board; three of them are drawn and lit while their check is due. S-11 said the SHUTDOWN heading was wrong; the number does stand on that tab. S-10 was not reproduced.
> The numbers beside **Measured** are the coordinator's, everything else is the player's own account.

# Layman playthrough, build 1.13.0-rc1 (5a4aba31), 2026-12-30 (wall times UTC)

## 1. Outcome

| Part | Result | Steps completed | The one thing that mattered |
|---|---|---|---|
| A, desktop, six walkthroughs, one continuous plant | COMPLETE, cold shutdown -> 100 MW -> cold shutdown in 36 min wall (17:06-17:42), 17 h plant, no Rewind | 14/14, 17/17, 5/5, 5/5, 2/2, 14/14 (57/57) | The panel sets the time warp itself and outlines the control it wants. The only place I had to fight the plant was the last step of Shutdown Part 1 |
| B, phone, Three Mile Island | COMPLETE, "the plant is stable, with the fuel damaged as in 1979", 23 min wall | all 12 of the player's steps, two of them late | The first thing the player must do ("tap the yellow tag") points at a button that does nothing |

How far to trust this: I played through a script that reads the screen text and presses at screen positions. It holds buttons and watches numbers more exactly than a person does, so "worked as written" on the rod steps is the favourable case. One breach of the rules: at S-1, after four dead taps, I read the hidden hover title of the TAGGED button, which a phone player never sees. S-1 was then repeated from a fresh start.
Screenshots: desk/shots and phone/shots.

## 2. Stuck points and defects

**S-1 HIGH. Phone, TMI, 8 min, the player's first step.** "At 8 min, tap the yellow tag, then press OPEN: the auxiliary feed valve. / Your step, 8 min, Secondary tab"
- What I did: opened Secondary (outlined for me), tapped the yellow TAGGED button (outlined in cyan). Four taps in the first run, one more in a second run from a fresh start.
- What I saw: nothing. No change, no message. The tag that works is an orange dash of about 12x6 pixels on the diagram, which shrinks when a tab is open; it has no outline. One tap there turned TAGGED into OPEN. The full step says "click the yellow tag" and does not say "in the drawing" either.
- What would have unstuck me: let TAGGED take the tag off, or say "tap the yellow tag on the valve in the drawing" and outline that one.
- Shots: b7_b, b9_0, b9_a, c4_b.
- **Measured:** `verify_row_lights_ui.js` TAG on 390x844 and 1728x1000: with the tag hung, a tap on TAGGED sent nothing; the tag in the drawing is about 12x6 px on a phone.
- **Verdict:** confirmed. On a phone the key itself takes the tag off now, and says so; the desktop is unchanged (there the tag is large enough to click).

**S-2 MEDIUM. Phone, TMI, ~10 h 45 min.** "When the hydrogen alarm or the coolant pump is on, press CLOSE beside Block valve."
- What I did: rode at 60x watching the bar and the six gauges.
- What I saw: from 7:51 to 8:17 the speed fell to 1x eight times, "Now 1x: new alarm", with nothing for me to do. The alarm I was waiting for came at 10:20:11; the speed stayed at 60x and the bar did not change. I found it at 10:51 by opening Alarms, where it is called "Containment Hydrogen Above Flammability Limit".
- What would have unstuck me: stop at 1x for the alarm the step waits for, and say in the bar that it is on.
- Shot: b30_a. Seen once, not repeated.
- **Measured:** two rides at 60x with the list played on time: Subcooling Lost took the clock 10 times (seed 42) and 9 times (seed 7) between 7 h 48 and 8 h 16; the hydrogen alarm at 10 h 10 did not take it, because another alarm already stood on the board.
- **Verdict:** confirmed, twice. A due row names its alarms (`stops`): each stops the clock once, on a lit board too. After: one stop at 7 h 48 and one at 10 h 10 on both seeds; `run_start_row_stops.js`.

**S-3 MEDIUM. Desktop, Shutdown Part 1, step 5.** "If dREF is above +5.0, tap INSERT 5 times" and "if COOLDOWN reads below -30 F/hr (for example -50), tap WITHDRAW 5 times."
- What I did: obeyed whichever line applied, then waited a plant-minute, nine times.
- What I saw: the two rules chased each other. INSERT at +5.1 gave COOLDOWN -35 a minute later; WITHDRAW twice gave +5.5, then +7.9; INSERT three times gave COOLDOWN -55. It settled after 14 plant-minutes (the step says about 13) and 5.5 min wall. A yellow box then said "Repeat while COOLDOWN reads below +30 F/hr. Stop when Coolant temp reads 555 F", numbers that are not the step's (-30 to +30, 547 to 557), and it stayed up with COOLDOWN at 0 and Continue lit.
- What would have unstuck me: which rule wins when both could apply, whether the COOLDOWN rule counts while the load is still falling, and a box that goes away when its condition ends.
- Shot: l5_b.
- **Measured:** the rule behind the yellow box repeats while the rate is below +30 °F/hr (+16.7 °C/hr) and Coolant temp below 555 °F (290.6 °C), and clears after five minutes above −28 °F/hr and 553 °F.
- **Verdict:** narrowed. The box's words were not the step's; it now says the rule and what the step needs. The two rules of the step do take turns; they settle, and the step says about 13 plant-minutes. The delay before the box goes is deliberate.

**S-4 MEDIUM. Desktop, checks on readings that are not on the board.** "Primary tab: check Letdown reads above 0 gpm." (Startup 1, step 11); "reads ARMED and Water left 100 %" (steps 9 and 14; Shutdown 3, step 13); "Check Steam to air reads 0 %" (step 14); "Check Steam dump reads 0 %" (step 5).
- What I did: looked on the named tab and the diagram, found none, pressed Continue on the green tick.
- What I saw: LETDOWN says NORMAL / OPEN / SHUT with no gpm; "Water left" absent; "To air AUTO"; "Steam dump CLOSE". After the run I pressed "All" under Readings, top left of the diagram: Letdown, Water left, To air 0 % and Steam dump 0 % are all there. No step mentions that switch.
- What would have unstuck me: show the reading while its step is due, or say "press All under Readings".
- Shots: h11, h9_done, h13_next, h5, z_all.
- **Measured:** every check of every walkthrough made due with Readings on Main, 19 readings: LETDOWN in gpm, Steam dump and Steam to air are drawn and lit while their check is due. "Water left" was not, in 5 checks of 3 steps. In a low window (1366x700) Cooldown rate was not either, and its tab was not marked.
- **Verdict:** narrowed to "Water left" and that low window. Both fixed; `verify_due_reading_ui.js` READ.

**S-5 MEDIUM. Phone, TMI: the control is off the panel and the bar does not say so.** "At 1 h 13 min, press OFF beside Coolant pump. / Your step, 1 h 13 min"
- What I did: looked at the open Emergency tab.
- What I saw: no Coolant pump. It is the last row, two finger strokes down. At 2 h 18 min, "press CLOSE beside Block valve", that row was half hidden at the top edge and the first whole CLOSE in view belonged to Steam valve.
- What would have unstuck me: scroll the due row into view.
- Shots: b17_a, b19_a, b22_e.
- **Measured:** on 390x844 the key of the due row lay 262 px under the edge of the open tab.
- **Verdict:** confirmed. The tab scrolls once to the key when it opens or the row changes, never under a finger; `verify_due_reading_ui.js` INTO SIGHT.

**S-6 MEDIUM. Desktop, Startup Part 1, step 1: ticked before it is true.** "Coolant flow then reads above 90 %."
- What I did: pressed ON under RCP.
- What I saw: action ticked and Continue lit with Coolant flow at 80 %; 84 % after Continue. The same, smaller, in Startup 2 step 12: "until Reactor power reads 1.0 % or more" ticked at 0.9 %.
- What would have unstuck me: not stuck, but it teaches that the numbers in the text do not matter.
- Shots: h1_done, h2, s12_b.
- **Measured:** the check read the pump's meter, which reads high in cold water: it ticked 11 s after ON with 78 to 80 % drawn (seeds 42 and 7).
- **Verdict:** confirmed for the coolant flow: it grades the flow as the board draws it now (`coolant_flow_pct`), cold and hot: about three seconds later. "1.0 % or more" ticks from 0.95, which the gauge rounds to 1.0: left (owner's rule on render bands, #749).

**S-7 LOW. Phone, TMI: long waits without help on speed.** "press STOP ... / Your step, ~3 h 50 min"
- What I did: rode at 60x. What I saw: 4:18 to 7:30 took 3.7 min wall, 7:31 to 10:51 4.5 min. The bar never suggests a speed and the plant does not slow when a step's condition comes true, so I passed ~3 h 50 min and pressed STOP at 4:18 (partly my own inattention).
- What would have unstuck me: the automatic warp Part A has.
- **Measured:** not measured.
- **Verdict:** not taken up: the player's own wish for an automatic speed in a scenario, not a defect.

**S-8 LOW. Desktop, Startup 2, step 9: names.** "Check Intermediate range reads 1.0e-10 A or more" and "Check Source range reads a dash"
- What I saw: no "Intermediate range" on the board; the only number in A was in the Reactor power gauge. After BLOCK there is no dash: the "Source" dial is replaced by one called "Interm.".
- What would have unstuck me: "Reactor power, in A" and "the Source dial changes to Interm.". Shots: s9_a, s9_b.
- **Measured:** on the desktop the dial is "Source", the ampere figure stands under Reactor power, and after BLOCK "Interm." stands in Source's place. A phone draws both, Source as a dash.
- **Verdict:** confirmed. The sentences say where the ampere figure is and that Source range shows no number any more, which is true on both.

**S-9 LOW. Desktop, "Needs attention" contradicts the step.** Startup 1, steps 11 and 12.
- What I saw: "Steam dump: close" at the foot of the panel while step 12 says press AUTO. It reads as an order. In Shutdown 3 it lists "Safety injection: stop" after the step told me to stop it. Shots: h11_next, k4_done.
- What would have unstuck me: "is closed", or leaving out what the step itself asked for.
- **Measured:** the box wrote the word on the lit key: CLOSE, STOP, START.
- **Verdict:** confirmed. It says closed, stopped, running.

**S-10 LOW. Desktop, Shutdown Part 1, step 5: speed stood at 1x.** From 11:03:50 to 11:06:50 the plant ran at 1x with no line under the buttons, though the step had run at 10x. I waited three plant-minutes in real time. Cause unknown to me. What would have unstuck me: the line saying why, or "press 10x while you wait".
- **Measured:** not reproduced; no ride was made for it.
- **Verdict:** open. Nothing was changed.

**S-11 LOW. Desktop, headings name the wrong place.** "Secondary tab: Check TRIP is lit ... LOAD" and "Reactor tab: Press SCRAM twice": these are above the tabs, always visible. "Check SHUTDOWN reads 627 of 627" (Startup 2, step 1) names no tab and is not on the one that was open. Shots: h3, s1.
- **Measured:** the heading of Startup Part 1 step 3 was chosen by a line that is shown only after a slip (UNLOAD). SHUTDOWN, for Shutdown Part 1 step 1, does stand on the Reactor tab.
- **Verdict:** confirmed for Startup Part 1 step 3 and Startup Part 2 step 1, refuted for SCRAM. A line that is shown only at need names its own tab and no longer the heading's.

**S-12 LOW. Desktop, Continue lit with an action still open or not done.** Startup 3, step 1: "Step done. Press Continue." while action 2 (look at TRIP BLOCKS) was highlighted and unticked. Shutdown 3, step 1: "Type 938 in the BORON box" ticked on arrival with boron at 945. Shots: p1, k1.
- **Measured:** both are as built: a look-only action does not hold Continue, and boron within the step's band counts as done.
- **Verdict:** as built, left.

**S-13 LOW. Desktop, long steps.** The "STEP n OF 14" line scrolls out of the panel, and in Shutdown 3 step 11 the rules and the numbered actions cannot be seen together. After the spray was shut, pressure climbed from 327 back to 377 psi past the gauge's blue "329" mark; the reason comes only in the next step. Shots: h2, k11_b.
- **Measured:** not measured.
- **Verdict:** not taken up.

## 3. Per-step log

(Written during play. "Nowhere on the board" means with Readings on Main, as the game starts; see S-4.)

## Part A - Startup Part 1 (heatup)
- Menu: each walkthrough row must be expanded before a Start button appears (a3_wt.png). Walkthrough started already playing at 1x. The highlighted controls (cyan outline on tab + button) make finding things easy.
- 1/14 "Start the reactor coolant pumps." 1x. Checked readings, Primary, ON under RCP. Continue lit after ~20 s. wall 17:06:31, plant 00:00:33. No trouble. Note flow tile read 84 % in the shot taken just after Continue (h2.png) though step says above 90 % - see h1_done.png.
- 1/14 DEFECT: action 5 "Coolant flow then reads above 90 %" ticked and Continue lit while the tile read 80 % (h1_done.png), 84 % after pressing Continue (h2.png).
- 2/14 "Withdraw the shutdown bank all the way out." FAST, WITHDRAW once, 60x. Lit at plant 00:09:24, wall 17:06:58. Speed was set back to 1x by itself and said so. On long steps the "STEP n OF 14" line is scrolled out of the panel (h2.png).
- 3/14 "Confirm the turbine is tripped" already all ticked on arrival. LOAD, TRIP are not on the Secondary tab named in the heading but in the always-visible TURBINE-GENERATOR box (h3.png).
- 4/14 "Set auxiliary feed to AUTO" done, lit in 2 s. "AUX FEED ... HOLDING" found.
- 5/14 "Confirm the steam dump is closed" pre-ticked. "Check Steam dump reads 0 %": no 0 % anywhere; diagram says "Steam dump CLOSE", tab says "CLOSED" (h5.png). LOW.
- 6/14 letdown OPEN, 7/14 spray AUTO: lit in ~2 s each.
- 8/14 "Let the pumps heat the plant to 330 °F, then raise pressure to 665 psi." HX SPLIT 0, heater OFF; a banner "Speeding up to 600x until Coolant temp is at 330 °F / Stay at 1x" appears by itself (Auto warp is on). It dropped to 1x at 330 °F by itself; AUTO heater pressed at 03:05. 23 s wall. Very clear.
- 8/14 finished 04:02:39 plant, wall 17:08:15; line under speeds: "Held at real time for the accumulator valve. This is planned."
- 9/14 "Open the valve to the accumulators" OPEN pressed, lit in 4 s. "reads ARMED and Water left 100 %": ARMED is there; "Water left" is nowhere on tab, diagram shows "Accumulator 665 psi" (h9_done.png). LOW.
- 10/14 "Let the pumps heat the plant to 542 °F." nothing to do; auto 600x; lit 06:36:06, wall 17:08:47. Subcooling peaked 113 as the text said (~115), fell to 75.
- 11/14 letdown check pre-ticked.
- 11/14 "Primary tab: check Letdown reads above 0 gpm": NOT FOUND. LETDOWN box says only NORMAL / OPEN / SHUT; the diagram's Letdown gpm line (shown in step 8, h8_a.png) is not drawn now (h11.png). I pressed Continue on the green tick without being able to check.
- 11-12/14 A box "Needs attention: Steam dump: close / Secondary" appears at panel bottom during step 11; step 12 then says press AUTO. A layman reads "Steam dump: close" as an order to close it (h11_next.png). LOW.
- 12/14 dump AUTO: lit in 5 s.
- 13/14 "Raise Primary pressure..." 2235 typed; auto 600x; lit 07:19:51 plant, wall 17:09:19.
- 14/14 "Confirm the plant is in Mode 3": "Check Steam to air reads 0 %": board label is "To air AUTO", no 0 %; "Water left 100 %" again not on board (h13_next.png).
- 14/14 lit 07:20:25, wall 17:09:24. COMPLETE, offers "Next: Startup Part 2 / Start" (h14_next.png). Part 1 took ~4 min wall.

## Startup Part 2
- 1/17 confirm Mode 3: pre-ticked, plant clock carried on (07:20:32): one continuous plant. "Check SHUTDOWN reads 627" names no tab (it is on Reactor). LOW (s1.png)
- 2/17 boron 920: typed, auto 600x, lit 07:52:33, wall 17:09:49. The line under the speeds explained it. 3/17 pre-ticked.
- 4/17 first 1/M point: plot window opened over the right of the diagram and 2.5 gauges (s4_b.png); closed with its X. Fine.
- 5/17 "Plot the second 1/M point": held WITHDRAW 33 s of wall time without letting go at the speed the walkthrough chose (10x), CONTROL 390, 7.0e2.
- 5/17 prediction 507 (s5_plot.png). 6/17: MED to 438, prediction 499 (s6_plot.png).
- 7/17 "until CONTROL reads 465": I let go at 464, one step short; action 1 stayed open while the count waited; one tap completed it. Fine. The 30-second average is a small grey number at the right of the action (s7_a.png), findable.
- 8/17 last 1/M: SLOW, held 40 s wall, CONTROL 486, waited ~24 s, prediction 494 (s8_plot.png). 
- 9/17 "Check Intermediate range reads 1.0e-10 A or more": nothing on the board is called Intermediate range. The only amps number is in the "Reactor power" gauge (3.6e-10 A). I guessed that one; it was ticked for me (s9_a.png). LOW/MED.
- 9/17 "Check Source range reads a dash": there is no dash; the "Source" dial is replaced by one called "Interm." (s9_b.png). LOW.
- 10/17 "Make the reactor critical": withdrew to 491 (panel had computed "3 steps short of the predicted 494" from my plot, nice), waited, held to +0.50 at CONTROL 508. Rate settled 0.41. Lit 08:18:23, wall 17:14:10.
- 11/17 "Hold power near 1.0e-8 A": MED INSERT, let go at 493; lit without further taps at 08:21:12, wall 17:15:00.
- 12/17 "Raise power to about 1 %": 6 taps, one a plant-minute, worked exactly as written; waited 22 plant-min. Lit 08:50:42, wall 17:16:15. DEFECT small: "until Reactor power reads 1.0 % or more" ticked with 0.9 % on the gauge (s12_b.png).
- 13/17 "Start main feed": as written; CONFIRM? prompt appeared as promised. Lit 08:55:35, wall 17:17:16.
- 14/17 "Raise power past 5 %": 5 rounds of 2 taps (text says about 4). Lit 09:01:07, wall 17:19. 
- 15/17 "Start the turbine": LATCH, LOAD 10; Output 8 at 09:05:08; AUTO turned yellow as the text said.
- 16/17 trip blocks: as written, both BLOCKED. Red "RELEASE?" was foretold. 17/17 lit at "9.0 %" (text "above 9 %"). COMPLETE 09:07:53, wall 17:21:04. Part 2 took 12 min wall.

## Startup Part 3
- 1/5 "Check the plant is ready": Continue lit and "Step done. Press Continue." on arrival while action 2 (check TRIP BLOCKS) was still open and highlighted (p1.png). Did it anyway. LOW.
- 2/5 boron 900: as written, auto 60x, lit at dREF +5 at 09:16:58, wall 17:21:39.
- 3/5 "Raise the load to 90 MW": worked as written. dREF fell below -7 four times (09:42, 09:48, 09:53...), each time speed dropped by itself to 10x with "Do the line marked Now"; held WITHDRAW 15-20 s each. CONTROL ended 571. Lit 09:57:02, wall 17:23:25.
- 4/5 "Raise the last 10 MW at half speed": did the yellow "Now" line first, then RATE 1, LOAD 100. Three withdrawals; CONTROL ended 612; power peaked 102.6 % (text warns rods stop at 103 %). Lit 10:09:22, wall 17:24:28.
- 5/5 settle: no action needed; lit 10:14:31, wall 17:24:42. COMPLETE at 100 MW. Part 3 took 3.6 min wall. End card offers two next: "Hold Full Power" (highlighted) or "Shutdown Part 1" (p5_next.png); took Shutdown Part 1.

## Shutdown Part 1 (lower power)
- 1/5 boron 885 lit in 3 s. 2/5 "Lower the load to 75 MW": it noticed RATE was 1 (left from Startup Part 3) and showed "Now: RATE ... does not read 2. Type 2". One 5-tap WITHDRAW, one 5-tap INSERT. Lit 10:29:24, wall 17:26:36. Good.
- 3/5 50 MW: no rod moves needed, dREF -4.5..+4.7. Lit 10:44:05, wall 17:28:17. 4/5 30 MW: no rod moves, lit 10:56:14, wall 17:29:41. (10x suggested: ~95 s wall per stage of staring.)
- 5/5 "Raise the boron once more and lower the load to 15 MW. Steady the temperature." The hardest step so far. Lit 11:10:32, wall 17:35:10 (5.5 min wall). I tapped 5 rods nine times, in both directions: dREF +5.1 INSERT; one plant-min later COOLDOWN -35 so WITHDRAW 5 (load still falling); COOLDOWN -49 WITHDRAW 5; +5.5 INSERT; +7.9 INSERT; +6.3 INSERT; COOLDOWN -35, -55, -54 WITHDRAW x3. The two rules chased each other; dREF swung -3.6..+7.9.
  The speed also stood at 1x for ~3 min wall here (11:03:50-11:06:50) with nothing under the buttons; I waited the "plant-minute" in real time.
  A yellow box appeared under the step: "COOLDOWN is below -30 °F/hr and the load is steady... Tap WITHDRAW 5 times in one go... Repeat while COOLDOWN reads below +30 °F/hr. Stop when Coolant temp reads 555 °F." It stayed on screen when COOLDOWN read 0 and Continue was lit (l5_b.png), and its numbers (+30, 555) are not the step's (-30, 547 to 557).

## Shutdown Part 2
- 1/2 "Shut the reactor down": headed "Reactor tab" but SCRAM is above the tabs, always visible. Two presses, lit in 3 s. 
- 2/2 "Check Steam pressure stays at 1015 to 1025 psi": no reading labelled "Steam pressure" in the diagram; the unlabelled psi inside the boiler drawing is it (d1_next.png). The same box says "Needs attention: Auxiliary feed: running". LOW.
- 2/2 lit 11:11:23, wall 17:35:48. COMPLETE.

## Shutdown Part 3 (cooldown)
- 1/14 "Type 938 in the BORON box": ticked without typing (boron was 945 from Shutdown Part 1); Continue lit on arrival, pressed it without typing 938 (k1.png).
- 2/14 "Lower the pressure": 1900 typed; lit 11:12:03, wall 17:36:29.
- 3/14 two BLOCKs and ECCS STOP: as written, lit 11:12:15. "Needs attention: Safety injection: stop" and "Auxiliary feed: running" then stay at the panel's bottom although the step asked for exactly that (k4_done.png). LOW.
- 4/14 "Cool the plant with the steam dump": 120 typed, auto 600x, lit 14:33:39 (3 h 21 min plant), wall 17:37:17 (27 s).
- 5/14 .. 10/14: 1700, heater OFF, spray 50 MANUAL, accumulators CLOSE (lit 14:34:43, pressure 1591, 3 plant-min of margin at 1x), wait to 409 psi, RHR 7 + ALIGN, RCP OFF, aux feed STOP. All as written, lit 14:49:23, wall 17:38:42.
- 11/14 "Cool to Mode 5": rules worked: HX 11 -> 14 -> 17 -> 20, COOLDOWN stayed -48..-70; spray OFF at 327 psi. Lit 17:05:49, wall 17:41:21 (2.5 min wall). The step is longer than the panel: the continuous-action rules and the numbered actions cannot be seen together. Pressure climbed back to 377 while the gauge kept its blue "329" target (k11_b.png) - explained only in the NEXT step's More information. LOW.
- 12-14/14 as written. COMPLETE at 17:06:06 plant, wall 17:41:38. Whole of Part A: cold -> 100 MW -> cold in 36 min wall on one plant; no step needed a Rewind.

# PART B - phone, Three Mile Island
- Main Menu > Scenarios > Three Mile Island > Start: easy (a1-a3.png). Plant runs at 1x immediately (T+00:00:02, wall 17:41:57). Bar under plant: "Tap here and press Start the accident."
- Opened the full list with a tap on the bar: plant pauses ("Plant paused while this is open"), 4 strokes to the end, 4 strokes back to the top. Reads fine; the time column and underlined steps make it clear which are mine. "Start the accident" pressed, wall 17:42:31.
- Bar "Watch the main feed pumps and the turbine stop." / "Watch, 0 s"; then "Watch the control rods drop in" (9 s); "Watch Primary pressure fall to about 1,700 psi" (3 min). All matched. The 5 s step (relief valve opens) never appeared in the bar (only my poll rate, ~0.5 s, as a caveat).
- Speed: the "1x" button opens a panel; picking a speed closes it. I tapped where Close had been and hit the diagram, which opened another tab: easy slip. New alarms put the speed back to 1x and say "Now 1x: new alarm" (b4_0.png).
- "At 8 min, tap the yellow tag, then press OPEN: the auxiliary feed valve." shown from 2:33 on. At 8:01 the TAGGED button had a cyan outline (b5_end.png).
- 8 min step, STUCK ~1 min: tapped the yellow "TAGGED" button (outlined in cyan, the only thing on the panel that says tag) 4 times, at 2 places, 0.1 s to a real press: nothing changes, no message (b6_a, b7_b, b8_a.png). To find out whether my taps missed I read that one button's hover title ("Click the tag in the drawing, then this button works"): a phone never shows that. CAVEAT: that was more than a player sees. The tag meant is a 15-pixel yellow shape on the shrunken diagram.
- Tapped a 12x6-pixel orange dash on the shrunken drawing at 8:43: only then TAGGED became OPEN (b9_0.png, b9_a.png). It had no outline; the dead TAGGED button had one.
- Pressed OPEN: worked, 70 gpm. Bar moved to "At 8 min, press STOP under Safety injection. If it reads CONFIRM?, press it again. / Your step, 8 min, Emergency tab". Clear; STOP outlined (b11_a.png).
- STOP + CONFIRM? as promised; "Watch Subcooling fall to 0: the water boils" (moved on at Subcool 1).
- List re-opened at 10:19: it scrolls itself to the due step, which is cyan with a side bar, done ones green with a tick (b14_open.png). Two finger strokes took me to "~10 h 45 min" (b14_far.png). No "back to current step" button there, but Close then a tap on the bar returns to the due step. Plant stands still meanwhile. Good.
- Rode 60x to 1 h 13 min (bar gives the clock time to stop at; the speed did not drop by itself there; I overshot to 1:14:16). "press OFF beside Coolant pump": no Coolant pump visible; bar names no tab and gives no "scroll down" (b17_a.png). I was already on the right tab (Emergency); the row is below the fold.
- Coolant pump is the last row of Emergency, two finger strokes down (b19_a.png).
- OFF worked at once. "Watch the water in the reactor fall below the top of the fuel" / "Watch the reactor until about 2 h 10 min": watched at 60x (delivered ~50x); the drawing of the reactor is about 45 px wide on the shrunken diagram (b21*.png). Speed dropped with "Now 1x: core too hot" at 2:13:44.
- "At 2 h 18 min, press CLOSE beside Block valve": row was half hidden at the top edge of the panel, first fully visible CLOSE is "Steam valve" (b22_e.png). Pressed the outlined one at 2:20:34.
- Block valve Shut; waited to 3 h 20 (60x), scrolled up, START under Safety injection pressed 3:21:18, wall 17:52:43.
- "Pressurizer level 100 %, Primary pressure over 1,300 psi: press STOP under Safety injection. / Your step, ~3 h 50 min". MY SLIP: I was riding 60x with only the clock in mind and passed it; pressure was 1832 at 3:55. Stopped at 4:10:28 with 1462 psi. The 60x ride drops to 1x only for new alarms, not when a step's condition becomes true.
- STOP+CONFIRM? at 4:18:20; Subcool already read 0 so I pressed START right after, as the next line says.
- Injection START at 4:18:29 reads 0 gpm for a while. Waited 4:18 -> 7:30:46 at 60x: 3.7 min wall of nothing to do; the bar never suggests a speed (Part A does). Pressure stayed about 1370-1400.
- 7:31:00 OPEN beside Block valve: worked. Bar: "When the hydrogen alarm or the coolant pump is on, press CLOSE beside Block valve. / ~10 h 45 min".
  60x ride 7:31 -> 10:51 (4.5 min wall). Between 7:51 and 8:17 the speed dropped to 1x EIGHT times, "Now 1x: new alarm", with nothing asked of me; the same coolant-boiling alarm going off and on (alarm list: Subcooling Lost 08:15:48).
  The one alarm I was told to wait for, "Containment Hydrogen Above Flammability Limit", came at 10:20:11 and the speed did NOT drop and the bar did not change; I found it 31 plant-minutes later by opening Alarms (b30_a.png). The bar says "hydrogen alarm"; the alarm tile's name has no short cue to it.
- CLOSE block valve 10:51:23; bar led to "Primary pressure tab"; AUTO under Heaters 10:51:34. 60 plant-min at 60x (1.2 min wall): Subcool 0 -> 57, Pressurizer 100 -> 28.
- 11:51:41 STOP + CONFIRM?, then ON beside Coolant pump (two strokes down). Bar: "Tap here for the result. / Scenario finished". Result under the list: "the plant is stable, with the fuel damaged as in 1979..." Finished wall 18:05:05, 23 min after Start.

- Second start of the scenario (18:05:44), only to repeat S-1: the 5 s line "Watch Primary pressure jump. The relief valve (PORV) opens and sticks open." does appear. Main Menu offered "Continue - Three Mile Island, saved just now", and Start asked "This restarts the plant. Your current plant will be lost."

## 4. Words and numbers not found on the board

| Text says | Board has |
|---|---|
| Letdown reads above 0 gpm (Primary tab) | LETDOWN NORMAL / OPEN / SHUT; gpm only with Readings: All, or while the diagram happens to draw it |
| Water left 100 % (Safety tab) | not on the tab; only with Readings: All |
| Steam to air 0 % | "To air AUTO"; ATMOS DUMP on the Secondary tab; "To air 0 %" with Readings: All |
| Steam dump reads 0 % | "Steam dump CLOSE" / "CLOSED"; the 0 % was drawn from step 9 on |
| Intermediate range | amps in the Reactor power gauge; later "Interm." |
| Source range / "reads a dash" | "Source"; it disappears instead |
| Steam pressure 1015 to 1025 psi | an unlabelled psi inside the boiler drawing; labelled only on the chart |
| "the yellow tag" (phone) | a yellow TAGGED button that does nothing, and an orange dash in the drawing |
| "the hydrogen alarm" (phone) | "Containment Hydrogen Above Flammability Limit", in the Alarms list only |

## 5. What worked

- Cyan outlines on the tab, then on the button: I rarely had to search.
- Auto warp speeds up, says what it waits for, and returns to 1x for the next action.
- The 1/M plot: predictions 507, 499, 494, and step 10 then said "step 491 (3 steps short of the predicted 494)" from my own plot.
- "Continuous action" with a yellow Now line and a drop to 10x carried me from 10 to 100 MW.
- "Now: RATE ... does not read 2" caught a setting left over from Startup Part 3.
- Expected alarms are listed in advance with the reason and when they go out.
- One plant through all six walkthroughs, each offering the next.
- Phone: the list opens at the due step in cyan with done steps ticked, pauses the plant, scrolls with a finger; Close and a tap on the bar bring you back to the due step.
- Phone: the bar names the tab when you are not on it and outlines it; CONFIRM? is announced.
- Apart from S-1 and S-2 the short line alone was enough for every step; I never needed the full step to act.
