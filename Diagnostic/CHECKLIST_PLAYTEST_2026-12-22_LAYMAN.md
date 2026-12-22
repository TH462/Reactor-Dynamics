> **Record, not policy.** Layman pass on the two #878 preview legs, 2026-12-22, `lane/legs` 80036628. Both completed, no strand, no
> alarm; played by a fresh Opus agent that saw only the page. Coordinator verdicts, checked by reading the code and the leg's measured rides:
>
> - **S-1 narrowed.** The chart is right: in Learning mode it plots the true level (`sideOf` in `ui/app.js`), the tile the gauge. Rides on three
>   seeds have the true level falling to 63.1 % as the gauge rises 1.5 to 2.3 points. The card never said so: notes added to 4b and 6a.
> - **S-2 confirmed, narrowed.** 6b now names its band, 480 to 520 gpm. The shared "Waiting for the band" line (`ui/app.js`) is unchanged.
> - **S-3, S-4, S-5, S-6 confirmed** (wording): fixed in 6a/6b, 3c, step 2's background, 5a.
> - **S-7:** LOAD rows now say type and Enter; pressure step 5 says 20 to 25 psi (parks at 2201 to 2206 on 2180); pressure step 6 has its own chart. Not changed: flows chart in %.

# Layman playthrough: Pressure Control, Steam Generator Level

Build on screen: Alpha 1.11.3-rc24. Three runs. All plant numbers below were read off the board during play. Screenshots are in `shots/`.

## 1. Outcome

| Walkthrough | Result | Steps | Wall time | The one thing that mattered |
|---|---|---|---|---|
| Pressure Control | Finished, never stuck | 6 of 6 | 3 min 20 s (menu says "About 10 minutes") | Nothing stopped me. The control to press glows, and the number to wait for is a big tile with the same name. |
| Steam Generator Level, normal pace | Finished, never stuck | 6 of 6 | 6 min 7 s | In step 4 the big tile shows the level rising while the chart below shows "SG Level" falling. That is the one thing the step is about. |
| Steam Generator Level, slow (about 25 to 55 s reading before acting) | Finished, no alarm, no trip | 6 of 6 | 12 min 8 s | Level was down to 50 % when I pressed AUTO in step 5. AUTO recovered it. |

Continue lit on every step. I never needed Rewind or any hint line ("Stopped early?", "Level not climbing?").

## 2. Stuck points and confusions, by severity

No stuck points. These are confusions.

### S-1. The chart contradicts the gauge at the moment of the lesson (SG Level, step 4; again in step 6)
Text: "Leave the feed alone and watch STEAM GENERATOR LEVEL: it rises a point or two for about half a plant-minute."

The tile did that. The chart strip labelled "SG Level", which the walkthrough itself had put on screen, went the other way:

| Slow run, clock | STEAM GENERATOR LEVEL tile | "SG Level" chart value |
|---|---|---|
| 08:41 (LOAD just set) | 67 | 67 |
| 09:00 | 69 | 66 |
| 09:12 | 69 | 64 |
| 09:24 | 67 | 63 |
| 09:58 | 60 | 58 |

Step 6, the reverse: at 15:09 the tile had dipped to 63 while the chart read 67. In the normal run, at 05:19, the tile read 68 with an up arrow and the chart read 64 (`s4-swell.png`); also `z4-swell.png`, `s6-dip.png`.

- What I did: followed the tile, because the text used its exact name.
- What I thought: one of the two is broken. My guess afterwards is that the chart shows the real water and the tile shows the fooled gauge, but nothing on screen says so.
- What would have unstuck me: either the chart draws the same reading as the tile, or one sentence says the chart shows the real water and the tile shows the gauge.

### S-2. "Waiting for the band": what band? (SG Level, step 6a and 6b)
Text: "Waiting for the band — the 10-plant-second count starts when the reading is inside it", shown under 6a before I had touched anything. Later: "Holding in the band… 5 of 90 plant-seconds — started again when it left the band".

- The step gives no band, no limits, and does not say which reading. In 6a I assumed it meant the level. The count started while the level was still falling (64), as output reached about 51 to 52 MW, so it probably means the output. That is a guess.
- In 6b the 90-second count restarted once in the normal run and twice in the slow run. The level tile read 65 to 67 throughout, so it looked satisfied. FEED FLOW was dipping to about 472 to 478, which I think is the cause.
- What I did: waited. It cleared by itself.
- What would have unstuck me: name the reading and its limits, for example "FEED FLOW must stay between X and Y gpm for 90 plant-seconds".

### S-3. 6a ticks before the thing it tells you to watch has happened (SG Level, step 6a)
Text: "Watch STEAM GENERATOR LEVEL dip about 3 points, then climb back."
- The tick came with the level at its lowest (63 to 64), and the speed went to 5x by itself, so the climb back passed quickly.
- What would have unstuck me: move "then climb back" into 6b.

### S-4. 3c says the level stops climbing, but Continue lights while it is still climbing (SG Level, step 3c)
Text: "Type 500 and press Enter. The level stops climbing."
- Continue lit with FEED FLOW at 516 against STEAM FLOW 502 and the up arrow still showing (`s3-a.png`). FEED FLOW takes about 20 plant-seconds to reach what you type; no step says so.
- What would have unstuck me: "The pumps take about 20 plant-seconds to get there."

### S-5. "trips" is never explained (SG Level, steps 2 and 4)
Text: "A low level trips the reactor at 17 %" and "Left alone, the reactor trips about 6 plant-minutes after the load change."
- I guessed it means an automatic shutdown. TRIP is also a button on the TURBINE-GENERATOR card, which muddies it.
- What would have unstuck me: "shuts the reactor down automatically (a trip)" the first time.

### S-6. Going straight on is urgent, but step 5 does not repeat it (SG Level, steps 4c and 5)
Text: "then go straight on to the next step."
- Reading at a slow pace cost 10 points: 60 % when Continue lit, 50 % when I pressed AUTO. Step 5's card does not mention that the level is still dropping while you read it. No harm done.
- What would have unstuck me: open step 5 with "The level is still falling: press AUTO first, then read."

### S-7. Small ones
- Step 4b says "Set LOAD to 60 MW" and 6a "Set LOAD to 50 MW", with no "type" or "press Enter"; every other number box step says both. I typed and pressed Enter.
- The SG Level chart shows Steam Flow and Feed Flow in % while the text and the card use gpm. 50 % turned out to be about 500 gpm; I worked that out myself.
- Pressure step 5 background: "pressure settles about 20 psi above it, near 2205 psi". The setpoint is 2180, so that is 25. Continue lights at 2215, so I moved on at 2210 and never saw it settle.
- Pressure step 6 is about the heaters, but the chart still shows "PZR Spray Flow", a flat zero.
- Pressure steps 2 to 3: SUBCOOLING MARGIN on the chart read 1 °F below the tile (40 against 41, 42 against 43).
- SG step 4: other things moved that the text does not mention. AVG COOLANT TEMPERATURE went from 563 to 557, an amber "ΔREF -9.1 °F" appeared, and PRIMARY PRESSURE fell to 2190. I wondered if I had broken something.
- The end-of-walkthrough summary for SG Level is cut off below the fold ("scroll for more"), so the takeaway is easy to miss (`s7-end.png`).

## 3. Per-step log

### Pressure Control
| Step | What I did | Plant time | Notes |
|---|---|---|---|
| 1. "Switch both pressure controls off and see that pressure holds." | OFF under HEATER, OFF under SPRAY, waited | about 1 min | Both found at once; they glow. Speed went to 10x and back to 1x by itself, with a line saying so. I had also clicked 10x; not needed. Pressure 2236 to 2237. `p1-start`, `p1-b` |
| 2. "Spray pressure down to 2200 psi." | MANUAL under SPRAY; OFF at 2200 | 28 s | Box went to 50 by itself, as told. Margin 43 to 41. `p2-spraying`, `p2-a` |
| 3. "Bring pressure back with the heaters." | MANUAL under HEATER, waited | about 4 min | 2199 to 2236. Matches "about 4 plant-minutes". `p3-a` |
| 4. "Hand both controls to AUTO." | AUTO, AUTO | 15 s | `p4-start` |
| 5. "Lower the setpoint and watch AUTO spray." | Typed 2180, Enter | about 25 s | Spray box went to 49 % by itself, pressure fell to 2215. `p5-spray`, `p5-a` |
| 6. "Put the setpoint back and watch AUTO heat." | Typed 2235, Enter, waited | about 3.5 min | Text says about 5. Heaters went to 100 %, then eased to 16 %. `p6-heat`, `p7-end` |

### Steam Generator Level, normal pace
Starting it from the menu asked "This restarts the plant. Your current plant will be lost." Clear.

| Step | What I did | Plant time | Notes |
|---|---|---|---|
| 1. "Take the feed pumps in hand and match feed to steam." | MAN, typed 500, Enter | 30 s | Level drifted from 65 to 67 meanwhile. `s1-b`, `s1-c` |
| 2. "Feed less and let the level fall." | Typed 450, Enter, waited | about 1 min 45 s | 67 to 60. `s2-start` |
| 3. "Feed more to bring it back, then stop it at 65 %." | 550, waited, 500 | about 2 min | Dipped to 59 first. Speed dropped to 1x at 65 so I could act: helpful. S-4. `s3-start`, `s3-a` |
| 4. "Raise the load and watch the level go the wrong way first." | RATE 30, LOAD 60, hands off | about 70 s | Tile 66 to 68, then 60. S-1. `s4-swell`, `s4-a` |
| 5. "Give the feed pumps back to AUTO." | AUTO, waited | about 2.5 min | Feed jumped to at least 740, level settled at 67. `s5-start`, `s5-a` |
| 6. "Lower the load and leave AUTO to it." | LOAD 50, waited, RATE 5 | about 4 min | S-2, S-3. `s6-start`, `s6-dip`, `s6-a`, `s7-end` |

### Steam Generator Level, slow
| Step | Delay before acting | What the delay did |
|---|---|---|
| 1 | about 35 s, then 12 s | FEED FLOW read 469 when I took over instead of 523. The note "it may not read 500" covered it. |
| 2 | 40 s | None. Level held at 65. |
| 3 | 45 s, then 35 s before typing 500 | Level sank to 56 before I typed 550, and reached 67 to 68 before it held. "A level near 70 % is fine" reassured me. |
| 4 | 45 s, 12 s between boxes, 25 s after Continue lit | Swell 67 to 69. Level 56 when I moved on. |
| 5 | 45 s | Level 50 when I pressed AUTO (S-6). Feed reached at least 813; settled at 68. No alarm. `z5-before` |
| 6 | 45 s | The 90-second count restarted twice (S-2). About 4.5 plant-minutes. |

### What I had to do that the text did not say
- Press Enter after typing LOAD (4b, 6a).
- Select the old number in a box before typing over it.
- Confirm "Restart plant" when starting the second walkthrough.

## 4. Words and numbers I could not find on the board

Every control was found by its exact words at the first look. What did not match:

| The walkthrough says | On the board |
|---|---|
| "the band" (6a, 6b) | Nothing called a band; no limits given |
| "the SG FEED box" | The box has no label of its own; it sits beside RESTORE. It glows, so I found it |
| FEED FLOW and STEAM FLOW in gpm | gpm on the card, % on the chart |
| STEAM GENERATOR LEVEL rising | Rising on the tile, falling on the "SG Level" chart |
| "near 2205 psi" (Pressure 5) | Not reached before Continue; I left at 2210 |
| "trips the reactor at 17 %" | No 17 marked on the level tile |

## 5. What each one taught me

**Pressure Control.** A tank called the pressurizer, part water and part steam, sets the pressure for the whole coolant loop. Spraying cooler water into the steam condenses it and drops the pressure in seconds; electric heaters boil water to raise it, and that takes minutes. Pressure matters because it keeps the coolant from boiling, and SUBCOOLING MARGIN is how far away boiling is. AUTO uses the same two tools to chase the number you type. I am guessing at why boiling in the loop would be bad: it is never said.

**Steam Generator Level.** Water goes in as feed and leaves as steam; if the two match, the level holds wherever it is, and a small mismatch slowly adds up. When you suddenly draw more steam, the water froths and the gauge goes up although there is less water, then it falls fast. So an operator should not react to the first movement; AUTO avoids the mistake by watching the flows too. Dropping the load does the reverse. I am guessing that a "trip" is an automatic shutdown, and that the chart was showing real water while the tile showed the fooled gauge.

## 6. What the text got right

- Pressure 1: "With neither happening, it stays put." I saw exactly that.
- Pressure 2: "The box reads 50 %." It did, so I knew my press had worked.
- Pressure 3: comparing 70 psi a minute with 10 is the best line in the walkthrough, and I had just seen both.
- Pressure 4: "AUTO works the same two tools you just used." Took the mystery out of AUTO.
- Pressure 5: "You choose the pressure. AUTO chooses the tool."
- Pressure 6: "AUTO is as slow going up as you were: it has the same heaters."
- SG 1: "Level is what is left over." The whole idea in five words.
- SG 2: "A small mismatch adds up." I saw it happen.
- SG 3: "A level near 70 % is fine" kept me calm when I was slow.
- SG 4: "The gauge shows froth before it shows water." I understood swell from that alone.
- SG 5: "It may pass 65 % by a few points and ease back." It went to 67 or 68, and I did not worry.
- SG 6: "This is the same trick backwards."
- Both: glowing controls, and the speed changing by itself with a line saying so.
