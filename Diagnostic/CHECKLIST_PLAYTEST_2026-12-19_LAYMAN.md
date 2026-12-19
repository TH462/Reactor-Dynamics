> **Record, not policy.** Layman pass, 2026-12-19, raise power and lower power on develop 4360b9b2 (Alpha 1.11.3-rc4), headless Chromium 1600x1000. 2 of 2 legs completed: raise power on attempt 2, after a step-5 reactor trip; lower power first time. Stuck points: S-1 ΔREF readout covered by the ROD MG button (confirmed, #964); S-2 'one tap per degree off, a plant-minute apart' read literally trips the reactor in step 4 (confirmed, #963); S-3 step-5 trip needs both a late letdown reopen and an uncapped burst (narrowed, #963); S-4 Rewind after a trip returns to the start of the previous step, 62.9 plant-min lost (confirmed, by design under the 2026-09-08 ruling; banner wording is with the owner); S-5 step 8 peaks 4.4 °F under 590 °F (confirmed, LOW); S-6 plant-minute timing (narrowed: the board shows a plant clock). Refuted: the end card's 'about 600 of 627' is right (the typical route ends at bank 596/597; the reviewer's 566 came from their own extra boron cut). Every S-n carries its **Measured:** and **Verdict:** lines from the verification pass on develop 1b0aa9c3 (routes harness seeds 42/7, probe routes, headless board geometry).

# Layman playthrough: pwr_raise_power, then pwr_lower_power

Build: develop 4360b9b2 (the header reads "Alpha 1.11.3-rc4 TEST BUILD"). Headless page, 1600x1000 viewport.
Wall time: 15:25 to 16:43 UTC, 78 minutes. About 95 tool calls.

Setup note: the driver page was sitting at `about:blank`, not at the shell. I navigated it to
`ui/shell.html?engine=pwr2` myself (shot `a3_load.png`). After that the Main Menu was already open, as the brief said.

How I drove it: Main Menu → Walkthroughs → `▶ Start` on "Startup Part 3" (`pwr_raise_power`). When that finished,
the panel's own **"Or: Shutdown Part 1 ▸"** button carried the plant straight into `pwr_lower_power`.
For the rod work I wrote a loop that read the board once per plant-minute and tapped
`WITHDRAW`/`INSERT` (CONTROL column) the number of times the step said. A **tap** is a 120 ms mouse-down/up.

## 1. Outcome

| Leg | Result | Steps completed | The one thing that mattered |
|---|---|---|---|
| pwr_raise_power (Startup Part 3) | **Complete on the second attempt** (reached "✓ Walkthrough complete" at T+01:58 on the replayed clock) | 9 of 9 | The rod rule "one tap per degree off, a plant-minute apart" is ambiguous in steps 4 and 5. It is also read off a **ΔREF** number I could not see: the SCRAM and ROD MG buttons cover the ΔREF tile. On the first try I misread the rule and fell behind, and the reactor tripped on **Reactor Trip — Hi Pressurizer Level** in step 5. Rewind then put me back at the **start of step 4**, so about an hour of plant time was lost. |
| pwr_lower_power (Shutdown Part 1) | **Complete, first attempt** | 5 of 5 | The text is concrete: "each plant-minute AVG COOLANT TEMPERATURE reads 577 °F or more, tap INSERT 3 times". It names a number on the biggest tile and a fixed tap count. Nothing stopped me. |

## 2. Stuck points, ranked

### S-1 (worst): ΔREF, the number every rod instruction runs on, cannot be read on the board
- **Step:** Raise power, steps 4 to 9 (every rod sub-step).
- **Text:** "4a ✓ Check **ΔREF on ROD CONTROL** reads within ±1.5 °F before LOAD moves." Step 9 again: "Hold ΔREF within ±1.5 °F for 5 plant-minutes".
- **What I did:** I looked on the ROD CONTROL card for "ΔREF". The card shows only `SCRAM / PRESS TO ARM`, `ROD MG TRIP`, `CONTROL WITHDRAW/INSERT`, `SHUTDOWN WITHDRAW/INSERT`, `SLOW MED FAST`, `1/M PLOT`, `TRIP BLOCKS`. A tiny "ΔF" fragment pokes out between SCRAM and ROD MG (zoom: `b8b_rodcard.png`). When the value goes off-band it becomes a yellow "HI ΔREF" / "LO ΔREF" badge that still has **no number** (`b12_4e.png`, `b18_5c.png`). The page does hold the tile (text "ΔREF -0.2 °F" at about x=131, y=171), but it sits underneath the SCRAM and ROD MG buttons. Two ways to work it out:
  - **Step 4 only:** the panel prints a helper line, "AVG COOLANT TEMPERATURE 550°F | TREF (TAVG PROGRAM) 550°F". I subtracted one from the other.
  - **Steps 5 to 9:** that helper line is gone. A player has to subtract the "Tref (Tavg program)" trend lane at the bottom from the AVG COOLANT TEMPERATURE tile. Nothing tells them to. I used the page's hidden ΔREF value for the rest of the leg. A real player could not have done that.
- **What would have unstuck me:** ΔREF drawn as a readable number on the ROD CONTROL card. Failing that, the "AVG COOLANT TEMPERATURE | TREF" helper line on every rod step, not just step 4.

**Measured:** `s1.js` and `s1b.js` read DOM boxes and run `elementFromPoint` over a 2 px grid across the readout. The layout is the same at every size: the board scales, so this is a defect in board coordinates, not in one viewport.

| Viewport | Readout box (in band) | ROD MG button | Readout area covered by ROD MG | Readout area visible |
|---|---|---|---|---|
| 1600×1000 | 137–200 × 171–186 (945 px²) | 144–200 × 172–212 | 784 px² (83 %) | **9.7 %** in band ("ΔREF 0.0 °F"); 34 % off band ("ΔREF +23.0 °F", the longer string runs left into the gap and onto SCRAM, 392 px²) |
| 1920×1080 | 149–229 × 181–198 | text-span overlap 398 px² | — | top element at the readout's centre = ROD MG |
| 1366×768 | 95–143 × 114–125 | text-span overlap 140 px² | — | top element at the readout's centre = ROD MG |

- **A number is drawn in band and off band.** `bdTrefDev` always renders "ΔREF ±x.x °F", one decimal (`pwr_board_wiring.js:1807`). It is the button above it that hides it. Screenshots `s1_*_inband.png` and `s1_*_offband.png` show only "ΔR" or "ΔF" between SCRAM and ROD MG, matching the reviewer's `b8b_rodcard.png`.
- **Why no gate caught it:** `verify_readout_alarm`'s collision check tests against text classes only (`.bd-text`, `.bd-value`, …), never board buttons. The readout-under-button overlap therefore passes it. This is a hollow check.
- **Helper line:** in the built pool, only step 4 carries `pair: ["tavg","tref"]` (that line is "AVG COOLANT TEMPERATURE … | TREF …"). Steps 5–9 have no `pair`. ΔREF is the graded quantity in 4a/4e/4h, 5c, 6d, 7c, 8c and 9c, and appears as text in 18 asks.

**Verdict:** confirmed. I did not reproduce the off-band HI/LO badge itself, because my probe raised no ΔREF alarm. The reviewer's `b18_5c.png` shows it as "LO ΔRE" over SCRAM.

### S-2: "one tap per degree off, a plant-minute apart" can be read two ways; the wrong reading wrecks the climb
- **Step:** Raise power, 4a/4e/4g/4h, 5b/5c, 6c/6d, 7b/7c, 9b.
- **Text:** "4e · Bring ΔREF back within ±1.5 °F and keep it there for 2 plant-minutes: below −1.0 tap WITHDRAW, above +1.0 tap INSERT, **one tap per degree off, a plant-minute apart.**"
- **What I did:** First reading: **one tap each plant-minute** while off-band. Over 20 plant-minutes ΔREF went from −13.5 to **+18.7 °F**. Rods moved 507 → 494. REACTOR POWER reached **26 %** against a 15 MW LOAD, and the ADV (the valve that vents steam to the air) went 100 % open. Alarms: "Coolant Temperature Above Program", "Steam Generator Pressure High". AVG COOLANT TEMPERATURE peaked at **581 °F**; step 4 warns the trip is at 590 °F. Shots: `b12_4e.png`.
  Second reading: **N taps in one go, where N is the degrees off, then wait a plant-minute.** That recovered the plant (4e ticked at T+00:47). Step **6a** is the first place the text confirms this reading: "Wait a plant-minute between **sets of taps**." That is two steps too late.
  Even the right reading overshoots. On the replay, ΔREF swung −9.5 → +8.7 °F (4e) and −6.5 → +7.9 °F (4h). Each change shows on ΔREF "a minute or two later", so the next plant-minute's set lands before the last one has shown.
- **What would have unstuck me:** Step 4 saying "tap N times at once, where N is how many degrees ΔREF is off; then wait a plant-minute before the next set", worded as 6a words it.

**Measured, wording:**
- The phrase "one tap per degree off, a plant-minute apart" is in 4a, 4e, 4g, 4h, 5b, 5c, 6c, 6d, 7b, 7c and 9c. In 8c it reads "one tap per degree short".
- "sets of taps" occurs once, in step **6a's note**: "Wait a plant-minute between sets of taps."
- 4e's note: "A tap shows on ΔREF a minute or two later, so tapping faster overshoots."

**Measured, behaviour** (`run_walkthrough_routes` typical route, seed 42 / seed 7):

| Reading | Result | Step 4 ΔREF range | Step 4 peak Tavg | ADV peak | Pressurizer level |
|---|---|---|---|---|---|
| Harness: N = round(\|ΔREF\|) taps a set, one set per plant-minute | complete, 68.2 / 72.6 plant-min | −14.8 … +10.1 °F | 566.4 °F | 21.5 % | 22.1–45.7 % |
| Literal: one tap per plant-minute (`WR_DCAP=1`) | **trip in step 4, cause `sg_lolo_level`**, at 58.9 / 59.8 plant-min | −14.1 … **+27.3** °F | 578.6 °F | **100 %** | 20.3–60.0 % |

On the literal route, 53 inserts against 5 withdrawals. It raised `sg_press_high` and `tavg_dev_high`, the same alarms the reviewer saw.

**Verdict:** confirmed. The reviewer's +18.7 °F, ADV 100 % and peak 581 °F came off this route before the trip. Even the harness reading overshoots, to +10.1 °F in step 4, as the reviewer saw on the replay (+8.7 / +7.9 °F).

### S-3: Step 5 of raise power has no temperature readout, and the first try ended in a trip
- **Step:** Raise power step 5, "5. Take the second stage to 50 MWe the same way."
- **Text:** "5c ○ Bring ΔREF within ±1.5 °F and hold it there for 2 plant-minutes … If LETDOWN reads ISOLATED, press OPEN once PRESSURIZER LEVEL is above 20 %: left shut, the warming water fills the pressurizer and trips the reactor."
- **What I did (first attempt):** "The same way" meant I expected the step 4 helper line. It was not there, and ΔREF itself is unreadable (S-1). My readout got nothing and I made no taps. ΔREF fell to **−41 °F** and AVG COOLANT TEMPERATURE to **522 °F LO**. LETDOWN went **ISOLATED** (pressurizer level dipped below 17 %). Alarms: "Low Coolant Temperature", "Coolant Temperature Below Program" (`b18_5c.png`). At T+01:31 I pressed LETDOWN `OPEN` (level was 50 %). Then I made the 42 WITHDRAW taps the rule gives for −42 °F. The water warmed fast, and at T+01:34:09 the alarms showed **"Reactor Trip — Hi Pressurizer Level"** and "Turbine Trip / Low Steam Demand" (`b21.png`).
  After the trip, **5c showed ✓** (the tripped plant's temperature sat in band). The red banner said: "The reactor has tripped. This walkthrough cannot carry on from here … Press ⏪ Rewind step to go back to before the trip".
- **What would have unstuck me:** On step 5, a readable ΔREF plus one line saying "a big ΔREF is fixed over several plant-minutes, never in one burst". The one-tap-per-degree rule taken literally at −42 °F is what tripped the plant.

**Measured, wording:** there is no cap on taps anywhere in raise power. At −42 °F the rule as written means 42 taps. 5c's note gives the letdown cue ("press OPEN once PRESSURIZER LEVEL is above 20 %: left shut, the warming water fills the pressurizer and trips the reactor"), but not the pacing caution, which is in 4e only.

**Measured, behaviour** (`ver1/h/wr2.js`, seed 42): every probe enters step 5 from the typical step 4. "Cold" probes insert 40 extra steps at step 5 entry to match the reviewer's bank of 441. That gives a ΔREF minimum of −58.1 °F, Tavg 505.8 °F, and letdown isolated 1.4 min into the step. All probes make no taps for 34 plant-min (`late_s` 2040).

| Taps after 34 min | Letdown | Outcome |
|---|---|---|
| burst, ≈58 taps | reopened at the 20 % cue | **complete** (98.0 min); pressure low 1773 psia (12.22 MPa) |
| burst | reopened late, with the burst (the reviewer's sequence) | **trip `hi_pzr_level`**, step 5, level 6.5 → 88.8 % |
| sets capped at 5 | reopened late, with the first set | **complete** (102.4 min); level peaked at 87.0 % |
| burst | never reopened | trip `hi_pzr_level` |
| sets capped at 5 | never reopened | trip `hi_pzr_level` |
| none | never reopened (typical entry, no cold start) | trip `hi_pzr_level` in step 5 |
| none, or 1 per minute | reopened | **strand**: step 5 not met after 60 plant-min, Tavg 520 °F |

**Verdict:** narrowed. With the letdown handled the reviewer's way, the burst decides it: ≈58 taps trips, 5-tap sets do not. With the 20 % cue followed promptly, even the burst survives. Letdown left shut trips with or without taps. So the cause is both, as the reviewer suspected, and either one alone is enough to prevent it.

### S-4: After a trip, Rewind step goes back one step further than the trip
- **Step:** Raise power step 5, after the trip.
- **Text:** the banner, "Press ⏪ Rewind step to go back to before the trip".
- **What I did:** I pressed `⏪ Rewind step` once. It took me to the **start of step 4** (clock T+00:00:36), not the start of step 5 (T+00:57). Step 4's 1 hour of plant time and about 15 minutes of wall time had to be redone. The brief says this is by design ("back to the start of the previous step"). The banner's "before the trip" does not tell the player they will lose a whole finished step.
- **What would have unstuck me:** A banner saying "Rewind step goes back to the start of step 4" (or a rewind to the start of the current step).

**Measured:**
- The button sends `rewind {steps: 2, exact: true}` (`ui/app.js:12287`). Its tooltip reads "the start of the previous step". That is the 2026-09-08 owner ruling (#660 items 17–18).
- Probe `v_cold_burst_rw` (trip in step 5) found: before the rewind, t = 63.19 plant-min, step 5. After, t = 0.28 plant-min, **step 4**, plant untripped.
- On the typical route that is 62.9 plant-min lost: step 4's 27.3 plus step 5 up to the trip. Probe `v_none_noltdn_rw` gave the same landing (78.44 → 0.28 min).
- The trip banner (`app.js:6005`) says only "go back to before the trip".

**Verdict:** confirmed. Rewind behaves as designed. The banner understates what is lost.

### S-5 (minor): Step 8 sends you looking for a rod number the text itself repeats
- **Step:** Raise power 8c.
- **Text:** "tap WITHDRAW until ΔREF reads +7.0 °F, one tap per degree short, a plant-minute apart. At CONTROL ROD POSITION 619 or more, lower the boron target 20 ppm instead."
- **What I did:** My reader grabbed "619" from the panel text itself instead of the board tile. The tile actually read about 566 /627 (`c14_end.png`). So I lowered the boron target 855 → 835 instead of tapping WITHDRAW. That was **not what a careful player would do**: the board said 566. This one is my scaffolding error, not a text defect. ΔREF still reached +7.0 °F by dilution alone in about 25 plant-minutes (T+01:17 → T+01:42), and the step passed. Worth knowing: at that point AVG COOLANT TEMPERATURE was **586 °F**, 4 °F under the 590 °F trip step 4 warned about. Step 8 does not repeat that warning.
- **What would have unstuck me:** Nothing for the text itself. Step 8 could carry the 590 °F warning, since this is where the plant runs closest to it.

**Measured:** step-8 peak Tavg on the typical route is **585.6 °F** (307.6 °C) at seed 42 and 585.5 °F at seed 7. Across four probe routes it was 585.3–585.5 °F. The margin to 590 °F is **4.4 °F (2.4 °C)**. Steps 8–9 hold the leg's lowest OTΔT margin (overtemperature ΔT trip), 0.204–0.230 of rated ΔT. 590 °F appears only in 4h's note; 8c asks for ΔREF +7.0 °F.

**Verdict:** confirmed. 586 °F is the card's own target, and the typical route lands within 0.5 °F of the reviewer.

### S-6 (minor): the speed changes under you
- **Steps:** Raise power 5, 7; lower power 2.
- **What I saw:** `#warpInfo` showed "Dropped to real time — new alarm: Pressurizer Pressure High" (raise step 5). It also showed "The walkthrough set the speed to 10×" and "A wait whose length depends on the plant — fast-forwarding at 5×". The "Walkthrough sets time warp" box is ticked by default. The speed switches 1× ↔ 10× ↔ 5× between sub-steps, so "a plant-minute" is 60 s, 6 s or 12 s of wall time depending on the moment. A player timing taps by the wall clock will not pace them right. Lower power step 2: the speed went from 1× to 10× while I waited, so I made only 6 INSERT taps where the text says "About 20 to 30 taps in all". The step still passed.
- **What would have unstuck me:** A plant-minute counter, or the panel saying "one plant-minute = N seconds at the current speed". The panel says this once, in raise 4g: "One plant-minute is 6 seconds at 10×".

**Measured:**
- The board shows the plant clock `T+hh:mm:ss` with seconds, top right of the side panel (`b18_5c.png`: "T+01:26:58").
- "One plant-minute is N seconds" appears once in the pool (4g: "6 seconds at 10×").
- Lower power from its own starting condition, seed 42:

| Route | Step 2 taps | Step 2 peak Tavg | Result |
|---|---|---|---|
| typical | 27 | 583.6 °F | complete |
| two sets of 3 (`v_two_sets_2`) | 6 | 586.8 °F | complete |
| no taps (`v_no_taps_2`) | 0 | 587.7 °F | complete; step 3 then needs 40 taps |

All three stay under the card's "under about 593 °F".

**Verdict:** narrowed. A plant clock is visible; what is missing is a per-minute cue. "20 to 30 taps" matches the card's own pace (27), but step 2 does not need it: 6 or 0 taps still pass.

## 3. Per-step log

Clock is the sim's `T+hh:mm:ss`. The raise-power clock restarted at the Rewind.

### pwr_raise_power, "Startup Part 3 — Mode 1, At Power — power ascension to 100 %"

**Step 1, "1. Confirm the plant the startup handed over is ready to climb."** On load: REACTOR POWER 9.6 %, SG FEED AUTO lit, TRIP BLOCKS shown. 1a/1b/1c already ✓. Continue lit at once (T+00:00:02). Did nothing. Shot `b1_start.png`. Note: the clock was already running when the leg started.

**Step 2, "2. Make sure the turbine is on line and taking steam."** 2a (LATCH lit) and 2b (OUTPUT 8 MW or more) already ✓. Continue lit at once. Shot `b2_s2.png`.

**Step 3, "3. Start the boron dilution that carries most of the climb."** Found "the BORON card's 0-2500 ppm box" at once (the card header reads `0-2500 ppm`, box shows 917). Typed 855 + Enter. Ticked immediately. The scanner line confirmed: "Boron target … AUTO — diluting — 61.5 ppm to go". 1 action, under 10 s wall. Shot `b5_boron.png`.

**Step 4, "4. Take the first stage to 30 MWe in two moves, load leading and rods following."**
- 4a ✓ on entry (ΔREF −0.2, hidden). Looked for ΔREF on ROD CONTROL: **could not find it** (S-1, `b8b_rodcard.png`). Used the panel helper line instead.
- 4b: LOAD box (`0–100 MW`) → 15 + Enter. ✓. Warp went to 10× on its own.
- 4c/4d ticked by T+00:04 (ΔREF went to −9.5).
- 4e, first attempt: one tap per plant-minute (S-2) → +18.7 °F by T+00:23. Changed to N taps per degree → in band; 4e ✓ at T+00:47:29.
- 4f LOAD 30 → 4g/4h/4i ✓, **Continue lit T+00:56:59**.
- Wall about 25 min for the first attempt.
- **Replay after the Rewind:** 4e ✓ at T+00:16:09, Continue lit at T+00:35:20 (about 7 min wall). WITHDRAW sets of 6, 10, 2 taps, then INSERT sets of 7, 9, 6, 3. Shots `b6_s4.png`, `b12_4e.png`, `b15_4h.png`, `c1_4e.png`, `c2_4h.png`.

**Step 5, "5. Take the second stage to 50 MWe the same way."**
- **First attempt:** tripped (S-3), shots `b18_5c.png`, `b21.png`. Rewind (S-4), `b22_rewind.png`.
- **Replay:** LOAD 50 at T+00:37:31. WITHDRAW sets of 3, 11, 13, 5, then INSERT 3, 3. Continue lit T+00:48:40, 11 plant-min, about 3 min wall. Shot `c4_5c.png`.

**Step 6, "6. Let the dilution catch up, then take the third stage to 75 MWe."** 6a (BORON CHEM ≤ 885 ppm) already ✓. LOAD 75. WITHDRAW sets of 5, 11, 16, 16, 4. Continue lit T+00:59:30, about 10 plant-min. 6a's "Wait a plant-minute between sets of taps" is the first line that settles S-2. Shot `c6_6d.png`.

**Step 7, "7. Take the fourth stage to 90 MWe the same way."** LOAD 90. WITHDRAW sets of 5, 12, 13, 3, 2. Warp dropped to 1× once, for about 4.5 plant-min. Continue lit T+01:11:51. The text says "pulls get smaller" near the 103 % rod stop but gives the same one-tap-per-degree rule. I followed it, and power stayed under the stop. Shot `c8_7c.png`.

**Step 8, "8. Warm the plant at 95 MWe, then take the last stage to full load."**
- LOAD 95. 8a ✓, 8b (BORON CHEM ≤ 860) ✓ by T+01:17.
- 8c: ΔREF was −10 °F. I lowered the boron target to 835 (my mistake, S-5) and waited. ΔREF reached +7.0 at T+01:42, AVG COOLANT TEMPERATURE 586 °F. 8c/8d ✓ at T+01:43.
- LOAD 100 → OUTPUT 100 and 8g (rods ≤ 619: tile read about 566) ✓, Continue lit T+01:48.
- About 35 plant-min. Shots `c10_s8.png`, `c11_s8b.png`.

**Step 9, "9. Confirm full power, with ΔREF held in its band."** 9a ✓ (OUTPUT 100 MW). Held ΔREF +1.1 → −0.3 with one set of 2 INSERT taps. The panel counted "Holding in the band… 5 of 300 plant-seconds". Continue lit T+01:57:54. Pressed it: "✓ Walkthrough complete" at REACTOR POWER 100.8 %, AVG COOLANT TEMPERATURE 580 °F, PRIMARY PRESSURE 2223 psi, PRESSURIZER LEVEL 61 %, rods 566 /627, BORON CHEM 836 ppm. The summary card says "CONTROL ROD POSITION about 600 of 627 at the card's pace"; mine was 566. Offered "Next: Hold Full Power ▸" and "Or: Shutdown Part 1 ▸". Shot `c14_end.png`.

### pwr_lower_power, "Shutdown Part 1 — Mode 1, At Power — load rampdown to 15 MW"

Taken from the "Or: Shutdown Part 1 ▸" button, so it continued **my** plant: the clock carried on at T+01:58 and BORON CHEM was 836.

**Step 1, "1. Start adding boron before any load comes off."** "680 ppm if BORON CHEM reads below 650. Otherwise, add 30 to the BORON CHEM reading." BORON CHEM read 836, so I typed 866 + Enter. ✓, Continue lit at once. Shots `d1_lower_start.png`, `d2_boron.png`.

**Step 2, "2. Take the first load off the turbine and let the reactor follow it down."** Typed 75 in LOAD. Rule: each plant-minute, if AVG COOLANT TEMPERATURE ≥ 577 °F, tap INSERT 3 times. Only 2 sets went in: my plant-minute wait was based on 1× and the warp went to 10× (S-6). AVG COOLANT TEMPERATURE peaked at 581 °F. 2a–2e ✓, Continue lit T+02:10:19, 11 plant-min. Shot `d4_s2.png`.

**Step 3, "3. Take the load down to 50 MW, then trim AVG COOLANT TEMPERATURE after it."** LOAD 50, then INSERT ×5 each plant-minute at ≥ 569 °F: 7 sets, 35 taps. Peak 582 °F (the text: "hold AVG COOLANT TEMPERATURE under about 582 °F"). Continue lit T+02:22:01, about 11 plant-min, 4 min wall. Shot `d6_s3.png`.

**Step 4, "4. Take the load down to 30 MW, then trim AVG COOLANT TEMPERATURE after it."** RATE 2 + Enter (box `1–200 MW/min`), LOAD 30 + Enter. INSERT ×5 at ≥ 562 °F: 8 sets. Peak 566 °F (text: under about 570). Continue lit T+02:37:05, 13 plant-min. Shot `d8_s4.png`.

**Step 5, "5. Take the load down to 15 MW, then trim AVG COOLANT TEMPERATURE after it."**
- LOAD 15. INSERT ×4 at ≥ 555 °F: 8 sets, 32 taps (the text: "About 5 to 40").
- Then COOLDOWN RATE (found under the ECCS card) read **−51 °F/hr**, so per 5d I made two sets of WITHDRAW ×5. It came back to 0 °F/hr.
- The steam dump never read ARMED (still TAVG), so 5e passed as written.
- Continue lit T+02:50:10, 12 plant-min. Pressed it: "✓ Walkthrough complete". Plant at about 15.6 % power, 554 °F. Shots `d10_s5.png`, `d11_end.png`.
- Small oddity: under 5a, before LOAD was typed, the panel read "Waiting for the band — the 30-plant-second count starts when the reading is inside it". The step never says which band.

## 4. Words and numbers the walkthrough named, against the board

| Walkthrough says | On the board |
|---|---|
| "ΔREF on ROD CONTROL" (raise 4a, 4d, 4e, 4g, 4h, 5b, 5c, 6a, 6c, 6d, 7b, 7c, 8c, 9b) | Not readable. The tile sits under SCRAM / ROD MG; only a "ΔF" corner shows, and a yellow "HI ΔREF"/"LO ΔREF" badge with no number when off-band. |
| "AVG COOLANT TEMPERATURE … TREF (TAVG PROGRAM)" helper line | In the panel on raise step 4 only. Not on steps 5–9. TREF otherwise only as the "Tref (Tavg program)" trend lane, when that lane is showing. |
| "the BORON card's 0-2500 ppm box" | Found: header `0-2500 ppm`, box with `ppm` unit. |
| "BORON CHEM" | Found: `BORON CHEM 917 ppm` on the BORON card. |
| "LOAD", "RATE", "OUTPUT", "GOVERNOR", "LATCH", "TRIP" | Found on the TURBINE-GENERATOR card. |
| "LETDOWN reads ISOLATED … press OPEN" | Found: LETDOWN card, `OPEN` / `SHUT`, status `ISOLATED` / `NORMAL` at the bottom. |
| "INSERT is in the CONTROL column" | Found: ROD CONTROL → `CONTROL` column `WITHDRAW` / `INSERT`. |
| "COOLDOWN RATE (under the ECCS card)" | Found: `COOLDOWN RATE −6 °F/hr` under the ECCS buttons. |
| "steam dump card reads ARMED … AUTO … TAVG" | STEAM DUMP card shows `TAVG` status and `AUTO / MAN / CLOSE`. Never saw ARMED. |
| "IR HIGH FLUX and PR HIGH (LOW SETPT) … BLOCKED on TRIP BLOCKS" | `TRIP BLOCKS` button found; its contents were not opened (step pre-ticked). |
| "CONTROL ROD POSITION 619" | Found: `CONTROL ROD POSITION 566 /627`. |
| "103 % rod stop" (raise 7, 8) | Nothing on the board names it. |
| "a plant-minute" | No plant-minute counter. Only the `T+hh:mm:ss` clock; the speed changes underneath (S-6). |

## 5. What the text got right

- Raise 3: names the box by its printed header ("0-2500 ppm") and says "press Enter".
- Raise 4 helper line "AVG COOLANT TEMPERATURE 550°F | TREF (TAVG PROGRAM) 550°F" was the only way to see ΔREF.
- Raise 4: warns of the 590 °F trip and the 17 % letdown cut-off before either matters.
- Raise 5: "left shut, the warming water fills the pressurizer and trips the reactor" is exactly what happened.
- Raise 6a: "Wait a plant-minute between sets of taps" settles the tap rule.
- Raise 9 shows a live "Holding in the band… 5 of 300 plant-seconds" counter.
- The trip banner says plainly that the walkthrough cannot continue and what to press.
- Finishing a leg offers the next one ("Or: Shutdown Part 1 ▸") on the same plant.
- Lower 1: "add 30 to the BORON CHEM reading" is an exact, computable instruction.
- Lower 2–5: each rule names a temperature on the biggest tile and a fixed tap count; no hidden number needed.
- Lower 2–5 give the peak temperature to expect (593 / 582 / 570 / 562 °F), and the run stayed under each.
- Lower 4: says why RATE drops to 2 ("at 5 MW/min the coolant runs hot enough to raise … SG PRESS HI").
- Lower 5: gives a recovery for overshooting ("If COOLDOWN RATE reads below −30 … tap WITHDRAW 5 times"), and it worked in two sets.
- Lower 5: "COOLDOWN RATE (under the ECCS card)" says where to find the number.
- Every step names its suggested warp, and the warp box set it automatically.

## Not verified
- I did not open TRIP BLOCKS or check the IR/PR block states myself; they were pre-ticked.
- The ΔREF tile overlap was seen at 1600x1000 in headless Edge only. It may lay out differently at other sizes.
- My tap loop read the board once per plant-minute. A human tapping by eye would pace differently, especially as the warp changes.
