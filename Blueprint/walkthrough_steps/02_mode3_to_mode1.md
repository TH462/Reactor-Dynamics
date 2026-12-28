# Mode 3, Hot Standby to Mode 1, At Power

**Walkthrough id: `pwr\\\_startup`  ·  17 steps**

> This is the LIVE step file: the sim's `pwr\\\_startup` walkthrough was brought down to it on
> 2026-09-23 (the owner: "Implement the new version of the walk-through for the mode 3 to 1
> start up"). Edit it freely — it is the step text, and it is what the sim is brought down to.
>
> \\\*\\\*The format\\\*\\\* (OWNER RULING, 2026-09-24: "I like putting the why where you put it. i choose
> a."). Line one of a step is WHAT the step accomplishes, never how. Directly under it, one
> italic line says WHY. Each lettered substep is HOW: it opens with a verb, and it is its own
> check-off, drawn `()`. \\\*\\\*Suggested time warp\\\*\\\* appears once per step, or under a substep
> only when the substeps differ. A Note follows the warp it belongs to. Background closes the
> step. Agent notes go at the END of the file, never between the steps.

\---

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

1. Verify the plant is in Hot Standby (Mode 3).

()1a. Check AVG COOLANT TEMPERATURE reads 544 to 549 °F.

()1b. Check PRIMARY PRESSURE reads 2200 to 2270 psi.

()1c. Check RCP FLOW reads about 100 %.

()1d. Check STARTUP RATE reads 0.00 DPM.

()1e. Check SHUTDOWN ROD POSITION reads 627 of 627.

()1f. Check the AUTO light on the ECCS card is lit.

Suggested time warp: 1×.

Note: Expect an alarm: Turbine Trip / Low Steam Demand. The turbine is not running yet. This is normal.

Background

In Hot Standby (Mode 3) the plant is at operating temperature and pressure with the reactor shut down. The pumps are running and the shutdown rods are fully out.

[HIGHLIGHTED: Startup Rate, Tavg, Primary Pressure, Reactor Coolant Pumps (RCP), Boron Concentration, HPI/LPI (steady)]


2. Set boron to 920 ppm, the concentration this startup needs.

*Boron decides how far out the rods are when the reactor goes critical, the point where the chain reaction keeps itself going.*

()2a. Set the boron target to 920 ppm: type it in the BORON card's 0-2500 ppm box and press Enter.

()2b. Wait for BORON CHEM to read 910 to 930 ppm.

()2c. Wait for BORON STATUS to read HOLD.

Suggested time warp: 600×.

Note: If you came from the Mode 5 to Mode 3 walkthrough, this lowers boron from 938 ppm and takes about 35 plant-minutes. If you started from the menu, it raises boron from 719 ppm and takes about 70.

Background

Boron absorbs neutrons, so its concentration decides where the rods are when the reactor goes critical. At 920 ppm that is near step 492 of 627. The last group of rods is then part of the way up, with plenty of rod still above the core to shut the reactor down. With too little boron, the reactor goes critical while the rods are still deep in the core. Boron works slowly and sets the starting point. Rods work fast and do the fine adjusting. Real crews never use both at once to strengthen the reaction, so the rods stay still while boron changes.

[HIGHLIGHTED: Boron Target (pulsing); Boron Status, Boron Concentration (steady)]


3. Get the steam generator (SG) ready before the reactor goes critical.

*Once the reactor makes power, its heat has to leave through the steam generator.*

()3a. Check that AUTO is lit on the AUX FEED WATER card and that the card reads RUNNING (feeding) or HOLDING (pump running, valve shut because the level is high enough). If not, press AUTO on that card.

()3b. Check STEAM DUMP AUTO is lit and DUMP SETPOINT reads 1020 psi. If AUTO is not lit, press AUTO.

Suggested time warp: 1×.

Background

In AUTO the steam dump holds steam pressure at 1020 psi. Water boils at 547 °F at that pressure, so the reactor water stays at 547 °F too. Auxiliary feed replaces the water that boils away, up to about 1 % power. Above that, main feed takes over.

[HIGHLIGHTED: AFW — Auto, Steam Dump — Auto (pulsing); SG Level, SG Pressure, Dump Setpoint (steady)]


4. Plot the first 1/M point before any rod moves.

*The 1/M plot predicts where the reactor goes critical. Every later point divides this first count by a new one.*

()4a. Press 1/M PLOT on the ROD CONTROL card, then press Plot point.

Suggested time warp: 1×.

Note: Close the 1/M PLOT window with its ✕ between points, because it covers STEAM GENERATOR LEVEL and the pause button.

Background

1/M is the starting SOURCE RANGE count divided by the current one. SOURCE RANGE counts neutrons each second. As the count rises, 1/M falls toward zero. The rod position where the line would reach zero is where the reactor goes critical. The panel draws its line through the last three points.

[HIGHLIGHTED: 1/M Plot Tool, Plot point (pulsing); Source Range (steady)]


5. Plot the second 1/M point after the first rod withdrawal.

*The second point gives the plot its first prediction of where the reactor goes critical.*

()5a. Press FAST, hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e2 or more. If the 30-second average shown below stays under 7.0e2, tap WITHDRAW once and wait half a plant-minute; repeat until it reaches 7.0e2.

Note: Keep the button held down. The CONTROL rods stop when you let go, unlike the SHUTDOWN rods. Expect the count near CONTROL ROD POSITION 380 to 410, after about 5 plant-minutes of rod motion, or about 35 seconds at 10×. 7.0e2 is 700 counts a second.

()5b. Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point.

Note: This takes about half a plant-minute after the rods stop.

Suggested time warp: 10×. The clock changes by itself once the rods start moving.

Background

Only the SOURCE RANGE count shows how close a shut-down reactor is to critical. Rod position does not. The first two points usually predict a rod position that is too high, because each rod step has little effect near the bottom of the core.

[HIGHLIGHTED: Rod Speed — Fast, Withdraw, Plot point (pulsing); Source Range, Startup Rate, Control Rod Position (steady)]


6. Plot the third 1/M point.

*Each point closer to critical brings the prediction nearer the real position.*

()6a. Press MED, then hold CONTROL WITHDRAW until SOURCE RANGE reads 1.4e3 or more.

Note: Expect it near CONTROL ROD POSITION 435 to 455. If the 30-second average stays too low, tap WITHDRAW once, wait half a plant-minute, and repeat.

()6b. Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point, and read the predicted rod position.

Note: This takes about half a plant-minute after the rods stop.

Suggested time warp: 10×. The clock changes by itself once the rods start moving.

Background

Close to critical each rod step has a bigger effect, so the line gets steeper and the predicted rod position usually moves lower. It can move higher first if an early point was plotted while the count was jumping. The prediction is now usually within about 8 steps of the real position.

[HIGHLIGHTED: Rod Speed — Normal, Withdraw, Plot point (pulsing); Source Range, Startup Rate, Control Rod Position (steady)]


7. Plot the fourth 1/M point after a shorter rod withdrawal.

*Near critical each rod step has a bigger effect, so each withdrawal gets shorter.*

()7a. Press MED, then hold CONTROL WITHDRAW until CONTROL ROD POSITION reads 465. Wait for SOURCE RANGE to read 3.0e3 or more.

Note: At MED the rods move faster than the count can follow, so stop on the rod position. The count keeps rising for one to two plant-minutes after that. If it then stays under 3.0e3, tap WITHDRAW once and wait again.

()7b. Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point, and read the prediction again.

Suggested time warp: 5× while the rods move, then 10×. The clock changes by itself.

Background

While STARTUP RATE is still falling, the count is still rising. A point plotted then puts the predicted rod position too high. The prediction is now close enough to use, so this wait matters.

[HIGHLIGHTED: Rod Speed — Normal, Withdraw, Plot point (pulsing); Control Rod Position, Source Range, Startup Rate (steady)]


8. Plot the last 1/M point. Step 10 uses its prediction.

*This point decides where you stop the rods, so it gets the longest wait.*

()8a. Press SLOW, then hold CONTROL WITHDRAW until SOURCE RANGE reads 7.0e3 or more.

Note: Check that SLOW is lit first: at MED the reactor trips here. Expect 7.0e3 near CONTROL ROD POSITION 485. Keep the clock at 5× while you hold the button. At a faster speed the rods go too far before the count shows it. If SOURCE RANGE passes 2.0e4, the rods went too far: press MED, insert to 485, then plot once STARTUP RATE rises back to 0.00 or more.

()8b. Wait for STARTUP RATE to read +0.03 or less, then press 1/M PLOT, then Plot point, and note the predicted critical rod position.

Suggested time warp: 5× while the rods move, then 10×. The clock changes by itself.

Note: The wait for +0.03 takes about 3 to 4 plant-minutes.

Background

This is the last point because another long withdrawal would go past critical. After this, the rods move in small steps. STARTUP RATE shows how fast the chain reaction is growing. Any reading that stays above zero with the rods still means it is growing.

[HIGHLIGHTED: Rod Speed — Slow, Withdraw, Plot point (pulsing); Source Range, Startup Rate, Control Rod Position (steady)]


9. Block the source range trip once the plant gives permission (P-6).

*A trip is an automatic shutdown. Once the reactor is critical, the count passes this trip's limit within minutes.*

()9a. Check INTER RANGE reads 1.0e-10 A or more while SOURCE RANGE still shows its count.

()9b. Press TRIP BLOCKS on the ROD CONTROL card, then BLOCK on the SR HIGH FLUX row (SR is SOURCE RANGE). Check it reads BLOCKED and SOURCE RANGE reads a dash, then press TRIP BLOCKS to close.

Note: If you skip this, the reactor trips on SR HIGH FLUX about 2 plant-minutes after the rods start moving in the next step.

Suggested time warp: 1×.

Background

SOURCE RANGE counts single neutrons and trips the reactor above 1.0e5 counts a second. When INTER RANGE reads 1.0e-10 A, both gauges can see the reactor, so the plant lets you block that trip. The panel shows this as P-6 PERMISSIVE. On a real plant P-6 usually comes after the reactor is critical. This core has a strong neutron source, so it comes earlier, near rod position 465.

[HIGHLIGHTED: Trip Blocks (pulsing); Intermediate Range, Source Range (steady)]


10. Make the reactor critical and set STARTUP RATE between +0.3 and +1.0.

*The prediction is accurate to about three steps, so stop the rods that far short of it.*

()10a. Press SLOW, then hold CONTROL WITHDRAW until CONTROL ROD POSITION is 3 steps short of the predicted position. If 10a is already ticked, leave the rods and go to 10b.

Suggested time warp: 5×.

()10b. Hold WITHDRAW at SLOW until STARTUP RATE reads +0.5, then let go. A plant-minute later it should read +0.3 to +1.0: if lower, tap WITHDRAW once; if higher, tap INSERT once.

Suggested time warp: 10×.

Note: Expect to hold WITHDRAW for about 10 to 15 seconds at 10×.

Background

Critical means the chain reaction keeps itself going. A crew declares it when STARTUP RATE stays steady above zero with the rods still. Below about 1 % power nothing slows the reaction by itself, so how far past critical you stop the rods decides how fast power rises. Crews keep the rate under 1.0, usually near 0.5.

[HIGHLIGHTED: Withdraw, Rod Speed — Slow (pulsing); Startup Rate, Source Range, Control Rod Position (steady)]


11. Hold power steady near 1.0e-8 A and write down the critical rod position.

*Insert the rods back to the critical position, and power stays level.*

()11a. Wait for INTER RANGE to read 1.0e-8 A.

Suggested time warp: 1×.

Note: This takes about 2 plant-minutes after step 10. If INTER RANGE settles lower, tap WITHDRAW until it rises past 1.0e-8 A.

()11b. Insert the CONTROL RODS until STARTUP RATE holds between −0.02 and +0.02; this will be near the critical point indicated on the 1/M Startup Plot. Press MED, hold INSERT about 16 steps. Then above +0.02 tap INSERT; below −0.02, WITHDRAW.

Suggested time warp: 5×. While you wait for a reading you can press 10× yourself. A tap still moves the rods one step.

Note: Read STARTUP RATE two plant-minutes after the rods stop. The 1/M Startup Plot is accurate to about three steps, too high or too low. Expect INTER RANGE to settle near 1.0e-8 to 2.0e-8 A, or higher if you start inserting late or stop early.

()11c. Write down CONTROL ROD POSITION, the critical rod position, and compare it with the 1/M prediction.

Background

At 1.0e-8 A power is too low to warm the water, so only the rods change the reaction. STARTUP RATE at 0 with the rods still means the reactor is exactly critical. A reactor just short of critical also settles at 0 here, which is why step 10 went past critical first.

[HIGHLIGHTED: Insert, Rod Speed — Normal (pulsing); Intermediate Range, Startup Rate, Control Rod Position (steady)]


12. Raise power to about 1 %, where the reactor starts to warm the water.

*From about 1 % the reactor warms the water, and warmer water slows the rise in power.*

()12a. Close the 1/M PLOT window with its ✕. Press SLOW. Tap WITHDRAW one step at a time. Read STARTUP RATE about 70 plant-seconds after each tap, and stop when it holds above +0.15.

Suggested time warp: 10×.

Note: Do not tap while you wait for the reading. Every tap starts the plant-minute over.

()12b. Leave the rods alone until REACTOR POWER reads 1.0 % or more.

Suggested time warp: 60×.

Note: Expect this to take 20 to 26 plant-minutes. REACTOR POWER reads 0.0 % for most of that time. You may see an alarm: Condenser Hotwell Level High. The steam dump carries heat away, and its steam turns back to water in the condenser. This is normal.

()12c. Wait for STARTUP RATE to fall to +0.10 or less.
   Note: Press Continue within 5 plant-minutes. Power is still rising, and auxiliary feed cannot hold STEAM GENERATOR LEVEL for long.

Suggested time warp: 10×.

Background

Warmer water slows this reactor. Once power is high enough to warm the water, STARTUP RATE falls even with the rods still. Operators call this the point of adding heat. INTER RANGE shows power rising long before REACTOR POWER does, because it can read power ten thousand times lower.

[HIGHLIGHTED: Rod Speed — Slow, Withdraw (pulsing); Startup Rate, Intermediate Range, Reactor Power, Control Rod Position (steady)]


13. Start main feed, then stop auxiliary feed.

*Auxiliary feed can supply the steam generator only up to about 1 % power.*

()13a. Type 50 in the gpm box beside RESTORE on the SG FEED card, or 100 if REACTOR POWER already reads 1.5 % or more. Wait for STEAM GENERATOR LEVEL to reach 60 %.

Suggested time warp: 10×.

Note: If REACTOR POWER reads above 5 %, type 100, then tap INSERT 5 times in one go, then wait a plant-minute, until it reads under 5 %, about 30 taps in all. If STEAM GENERATOR LEVEL stops rising for 3 plant-minutes, type 100.

()13b. Press AUTO on the SG FEED card and check AUTO is lit.

Suggested time warp: 1×.

Note: The card then reads HOLDING.

()13c. Press STOP on the AUX FEED WATER card and check STOP is lit. The pump stops.

Suggested time warp: 1×.

()13d. Press AUTO on the AUX FEED WATER card and check the card reads STANDBY. The pump stays off, and it starts by itself if main feed is lost.

Suggested time warp: 1×.

Suggested time warp: 10×.

Background

The heat the reactor makes now leaves as steam, and every bit of steam is water the steam generator loses. At about 1 % power it loses as much as auxiliary feed can supply, so the large main feed pumps have to take over. The new water is colder than the water in the steam generator. A lot of it at once would cool the reactor water, and cooler water strengthens the reaction, so power would rise although nobody touched the rods. That is why the level goes up slowly here. AUTO also raises it slowly, up to 65 %. You do the first part by hand to see how feed and level belong together.

[HIGHLIGHTED: SG Feed Rate, SG Feed AUTO, AFW — Stop, AFW — Auto (pulsing); SG Level, Feed Pumps, Feed Flow, AFW, Reactor Power (steady)]


14. Raise power past 5 %, into Mode 1, At Power.

*Mode 1 begins at 5 %, and the steps after this one need more power than that.*

()14a. Press SLOW. Tap WITHDRAW twice (2 steps), then wait one plant-minute while STARTUP RATE rises and falls back. Repeat until REACTOR POWER reads above 5 %.

Suggested time warp: 5×.

Note: Expect about 4 withdrawals over 3 to 5 plant-minutes.

Suggested time warp: 5×.

Background

Warmer water now limits power. Each rod step raises power about half a percent, and then it settles at the new level.

[HIGHLIGHTED: Rod Speed — Slow, Withdraw (pulsing); Startup Rate, Intermediate Range, Control Rod Position (steady)]


15. Start the turbine and let reactor power rise to match it.

*From here, raising the turbine's load raises reactor power, with no rod motion.*

()15a. Press LATCH on the TURBINE-GENERATOR card.

Suggested time warp: 1×.

()15b. Set LOAD to 10 MW and wait for OUTPUT to read 8 MW or more.

Suggested time warp: 10×.

Note: AVG COOLANT TEMPERATURE falls to about 540 °F. This is normal. The next walkthrough warms it.

()15c. AUTO on the STEAM DUMP card turns yellow once the turbine is running. Press the yellow AUTO to return it to normal: it turns green and its status reads TAVG.

Suggested time warp: 1×.

Background

LATCH gets the turbine ready to take steam. As the generator's load rises, it draws more steam and the reactor water cools. Cooler water strengthens the reaction, so reactor power rises with the turbine, to about 10 %. This link between turbine and reactor is the most important idea in how the plant works.

[HIGHLIGHTED: Turbine — Latch, Load Setpoint, Steam Dump — Auto (pulsing); Turbine Load, Generator Output, Steam Dump Status (steady)]


16. Block the two startup trips, IR HIGH FLUX and PR HIGH (LOW SETPT).

*If they stay active, these trips shut the reactor down at 25 % and 35 % on the way up.*

()16a. Wait for REACTOR POWER to read 8.5 % or more.

Suggested time warp: 1×.

()16b. Press TRIP BLOCKS on the ROD CONTROL card and BLOCK on the IR HIGH FLUX row (IR is INTER RANGE). Check the row reads BLOCKED.

Suggested time warp: 1×.

Note: If BLOCK is dark or the block does not stay on, let power rise and press it again. The red RELEASE? on the SR HIGH FLUX row is normal. Leave that row alone.

()16c. Press BLOCK on the PR HIGH (LOW SETPT) row (PR is POWER RANGE). Check both rows read BLOCKED, then press TRIP BLOCKS to close.

Suggested time warp: 1×.

Background

Two trips protect the reactor only during a startup, at 25 % and 35 % power. They would shut it down on the way to full power, so you block each one with its own press. The plant turns them back on if power falls. Above 8 % power the 115 % trip protects against power rising out of control, so neither is needed. Blocking one never blocks the other.

[HIGHLIGHTED: Trip Blocks (pulsing); Reactor Power (steady)]


17. Confirm the plant is in Mode 1, At Power.

*This check catches a trip block that did not stay on, or a generator that is not making electricity.*

()17a. Check REACTOR POWER reads above 9 %.

()17b. Check OUTPUT reads near 10 MW.

Suggested time warp: 1×.

Background

The reactor is critical, the generator is making electricity, and both startup trips are blocked. From here to full power, you raise the turbine's load and then move the rods to match.

[HIGHLIGHTED: Reactor Power, Generator Output (steady)]


## Notes — agent record, NOT step text

### 2026-12-09 — the 920 ppm startup (#870)

*(OWNER RULINGS, 2026-12-09, #870: "Fix the startup boron plan (Recommended)", then "Re-derive low-power IC (Recommended)")* Step 2 sets 920 ppm, was 719; critical at 492 (bank D 96 of 231), was 208 with bank D on the bottom. All rod windows re-measured (383 / 436 / 466 / 484, P-6 at 464, critical 491.8, end 507). Step 18 starts the climb's dilution, 920 → 860. The ruling's first option said "lower boron before the approach"; that is backwards (less boron puts criticality LOWER) and was carried out as borating to 920. Notes below that argue from 719 / 208 / 213 / 222 are history.


**2026-09-27 — #809 items 10-12 (owner playtest of 1.8.0-rc9).** Step 11 leads with the goal (STARTUP RATE held at 0, rods still) and gives "about 12 steps" as what step 10 pulled past critical; the BORON CHEM write-down (11c) is replaced by the critical rod position against the 1/M prediction (boron held 719 ppm since step 2 — a declared departure; real crews record a boron sample, WTSM 19 p.19-8). 12b plays at 60× (owner's words). 13a is shorter, "leave the rods alone" is gone, and each of 13's three controls lights only in its own substep. Measurements and sources: `ui/manual_procedures.js` at steps 11-13.

**2026-09-27-develop-d — #808 item A: the feed transfer.** New step 13 (old 13-17 renumbered 14-18; older records below use the old numbers). Step 3a grades AUX FEED RUNNING. Owner "Yes" to the proposal; MAN-then-AUTO and the ~1 % placement are the coordinator's call, 2026-09-27. Sources and the measured transfer numbers: `ui/manual_procedures.js` at the step.

**2026-09-27-develop-a — the source-range block, the level-off at 1.0e-8 A, and four sourced additions.**
*(OWNER RULING, 2026-09-26: he replied "B" to "B: A, plus a manual source-range block at P-6", where A = "9b
becomes 'tap until STARTUP RATE is steady between +0.3 and +1.0' (sourced: 0.5 typical, 1.0 limit); a new step
levels power at 1×10⁻⁸ A in the intermediate range and records the critical rod position and boron.")* Sources:
`inbox/sources/startup/EVIDENCE.md` rows 12-21, `inbox/sources/startup_rest/COMPARISON.md` A6, A8, B8, B9.

* **Steps 9-12 rebuilt.** 9 blocks the SR trip at P-6 (new); 10 is the approach with 10b's band; 11 levels at
  1.0e-8 A and records rods and boron (new); 12 raises power to the point of adding heat from the level-off (old
  10, 11 and 12 merged). 13-17 keep their numbers.
* **Declared ordering difference.** Every source orders critical, then P-6, then the block. This core's source
  lights P-6 subcritical (control rod ~198, ~3,100 counts a second; critical ~207), so the block comes after the
  last 1/M point and before the final pulls.
* **10b departs from the ruling's literal "tap".** MEASURED: taps a plant-minute apart from the 3-short mark first
  read +0.3 at bank 217 after 13.6 plant-minutes, with INTER RANGE already 1.2e-7 A, a decade past the level
  point. A SLOW hold to +0.5 then taps to trim reaches the band in ~3 plant-minutes at 7e-9 A.
* **SOURCE RANGE no longer "switches itself off".** Every sentence saying so is gone; the block does it.
* **1e** (shutdown rods 627 of 627, WTSM App. 19-1 C.7), **step 2's reactivity rule** (text only, Robinson
  GP-003 5.4.4/5.4.5 via SOER 07-1), **14c** (steam dump to TAVG once the turbine is on line, WTSM §19.4), and a
  raise-power step 4 Background line on rods staying manual (OWNER DIRECTIVE 2026-08-30: "I want to keep rod
  control manual").
* Measured numbers for every step: `Diagnostic/TUNING_LOG.md` 2026-09-27-develop-a.


*Drafted 2026-09-22 on the workbench lane from the develop working copy of `02\\\_mode3\\\_to\\\_mode1.md`
(the newest text, carrying the owner's step 5 example). Nothing here is instruction to a player.*

**WHAT THIS DRAFT CHANGES AGAINST `02\\\_mode3\\\_to\\\_mode1.md`, by the owner's numbered feedback:**

* **(3) Steps 8 and 9 at 10×, not 60×.** Step 8 was 60× only because the built pool's `hold: 600`
makes the app GENERATE a 60× line; the authored hint already said "come back to 10×". Here the
rung is authored 10× on 8a. Step 9's pull (9a) is 1× and its waits (9b) are 10×, which keeps
the old note's "back to 1× before you move a rod again".
* **(4) A speed on every substep**, including the instant presses (1×) — struck those if they read
as noise; the rule was applied literally so you can see what it costs.
* **(5) Old step 9 split.** New step 9 is the approach (9a pull to 3 short, 9b tap-and-wait, with
the reading-remedies note). New step 10 is the climb from critical (INTER RANGE 1.0e-7 A and
REACTOR POWER 0.1 %, the old step's two check-offs) with the "watch INTER RANGE, not REACTOR
POWER" lesson and the SCRAM-reset line. Every number from the old 1,222-character note is still on
one of the two cards; none were deleted.
* **(6) Old step 11 folded into new step 11's note** (the step whose acceptance is REACTOR POWER
0.5 %, where the old note already said SOURCE RANGE switches itself off). The "close the 1/M
window" instruction and old step 11's detector sentence moved with it; the Background gained one
sentence for the detector.
* **Count stays 17**: one split (+1), one fold (−1).

**SPEED PROVENANCE — which rungs are MEASURED and which are picks.** The pool has ONE clock per
STEP (`wait\\\_speed`, snapped to the ladder by `ui/app.js`), so a per-SUBSTEP speed has no runtime
field yet; bringing this down to the sim means either a new per-row field or the substeps
becoming steps. Until then the line is prose only.

|substep|rung here|provenance|
|-|-|-|
|5a|5×|OWNER, the 2026-09-22 example|
|6a|5×|my pick, same shape as 5a (63-step rung, 300 s settle)|
|7a|5×|OWNER RULING, 2026-09-24 ("7a 5×, 8b 10×") — SUPERSEDES the earlier 10× "my pick" row below: a 25-step window at 10× measured \~3 s of wall time (layman pass 3, #653 S-2), too fast to release on|
|8a|10×|OWNER, item 3|
|5a, 6a, 7a|**10×**|**SUPERSEDES the 5a/6a/7a 5× rows above.** *OWNER, 2026-09-26 (#807 item 9): "steps 5, 6 7 should be at 10x."* One step-level "Suggested time warp: 10×" line each since 807b|
|8b|10×|OWNER RULING, 2026-09-24 ("7a 5×, 8b 10×") — 8b now carries the "wait for +0.03 or less, then plot" rate-wait (rod-window-leads reword), a real 3.0-3.5 plant-minute wait; measured 8.0 steps/wall-second at 10× vs 4.0 at 5× for MED|
|9a|1×|the old step 9 note ("come back to 1× before you move a rod again")|
|9b|**60×**|**SUPERSEDES the 10× below for 9b.** *OWNER, 2026-09-26 (release blocker): "waiting 5 plant minutes at 10x can take too long. suggest 60x speed for step 9b."* A tap is still exactly one step at 60× (MEASURED, develop-k); a press held 0.5 s is 2 steps, 1 s is 7, hence "1× before every tap"|
|9b, 10a|10×|OWNER, item 3; matches the pool's MEASURED `wait\\\_speed: 10` on old step 9 (`tools/glance\\\_rung.js`, #796)|
|11a|5×|the pool's MEASURED `wait\\\_speed: 5` on old step 10|
|12a|10×|the 30 s rule on the pool's `hold: 240` (#796 restored the rung)|
|13a|5×|the pool's MEASURED `wait\\\_speed: 5`|
|14b|10×|the 30 s rule on `hold: 240`|
|everything else|1×|instant presses and observe steps|

**None of the new substep windows has been run through `tools/glance\\\_rung.js`** — it grades pool
steps, and these substeps are not in the pool. Run it on the split steps 9 and 10 when they are
built; the rung is a ceiling and a 2.5 s glance is the yardstick.

**CHECK-OFFS THAT HAVE NO GRADABLE FIELD TODAY** (the sim will need one, or the row becomes prose):
9a "Rods stopped 3 steps short of the 1/M prediction" — RESOLVED 2026-09-24, see THE 9a GAP below. 3a "SG FEED reads AUTO" grades on `feed\\\_coupled` already. Step 1's two rows are the pool's
existing `tavg\\\_c \\\~ 286 ± 1.5 °C` (544 to 549 °F) plus a pressure band the pool does not grade.
Step 17's two rows replace the pool's single `plant\\\_mode \\\~ 1`.

**Backslash escaping was not carried over.** The old file's `\\\\.` and `\\\\\\\[` are its editor's
round-trip, not content; this file is written clean so the format itself can be read.

\---

### Reconcile record — 2026-09-23, workbench lane (brought down to the sim)

*The draft above is now the live file; `ui/manual\\\_procedures.js` `pwr\\\_startup` (the PWR2 pool)
carries it. The previous live file's own Notes are in git history
(`git show HEAD\\\~1:Blueprint/walkthrough\\\_steps/02\\\_mode3\\\_to\\\_mode1.md`).*

**Two corrections to the draft's notes above.** (1) "a per-SUBSTEP speed has no runtime field
yet" is stale: `accs\\\[].wait\\\_speed` / `speed\\\_text` landed the same day (commit 8cb79600) and every
substep here now sets its own rung. (2) Step 1's shipped acceptance was `tavg\\\_c \\\~ 286 ± 8 °C`
(532 to 561 °F), not ± 1.5; his 544-549 °F band is a narrowing, measured below.

**Tally.** 17 step lines, 23 lettered substeps, 27 check-off lines.

* **Taken from his text:** all 17 step lines (the sim's step line was the action; it is now his
goal line), all 23 substep actions, 17 substep Notes, 23 speed lines (19 bare rungs, 4 prose:
2a, 9b, 11a, 12a), 17 Backgrounds, and the check-off wording of the new rows (1, 9a, 9b, 11,
13, 17).
* **Matched, unchanged:** the check-off labels of steps 2-8, 10, 12, 14-16 were already his
words; 13 of 17 Backgrounds were already his (5, 9, 10, 11 changed — 5 gained "the criticality
point", 9 lost its INTER RANGE sentence to 10, 10 is new, 11 gained the detector sentence);
every `cmd`, `overtaken`, `implied\\\_by`, render-band floor, `control`, `target` and `past`.
* **Deleted:** every step-level `note` (moved into its substep); from step 5's note the rod-speed
and early-plot sentences ("MED moves 48 steps a minute…", "plot all four rungs early and the
predicted critical position comes out about five rod steps too far out…"), which are not in his
5a; the authored speed hints on 7 and 8 (his rungs replace them); the whole old step 11 (folded
into 11's note); old 9's "Put the clock on 10× … come back to 1×" sentence (now 9b's rung line).
Steps whose substeps carry their own speed line also stop printing the app's generated ⏩ line,
which would have said the same rung twice.

**Grading changes, per step.**

|step|before|now|measured (full stack, `hot\\\_zero\\\_power`, seed 42 unless said)|
|-|-|-|-|
|1|AVG COOLANT TEMPERATURE 532-561 °F|his 544-549 °F **plus** PRIMARY PRESSURE 2200-2270 psi|preset: 546.3-548.2 °F, 2235-2242 psi, both met 296/300 broadcasts (rest = debounce); the chained route from Mode 5 passes too (`run\\\_procedures\\\_chain` 50/50)|
|9|(the climb's rows)|9a rods not moved for 60 s → a hidden "still for 300 s" row → 9b STARTUP RATE 0.05 to 1.00, in order|never completes on a subcritical bank (202, 206, 207 on seeds 42 and 7); completes at bank 208 (+2.8 / +7.9 pcm) and on the authored creep to 213 at +383 s|
|10|—|old 9's two rows, unchanged|hold 1800 split 480 + 1320; power 0.1 % INHERITED at 964-1170 s into step 10|
|11|REACTOR POWER > 0.5 %|≥ 0.45 % (the tile's "0.5" floor)|met 1 s in on the replay (arrives at 0.83 %)|
|old 11|SOURCE RANGE switched off|removed|secures 165 s after the creep (INHERITED), \~1,300 s before 0.1 % — 11's own row cannot be met with it still on|
|13|> 5 %|≥ 5.05 % (the tile's "5.1" floor)|`> 5` at +45 s, `≥ 5.05` at +47 s|
|14|unordered|ordered: LATCH, then OUTPUT > 8 MWe|the second cannot be true before the first; no route lost|
|17|Mode 1|REACTOR POWER ≥ 10.05 % and OUTPUT 8.51 to 11.49 MWe (tile floors of "above 10" and "near 10")|10.48-11.43 %, 8.65-10.92 MWe over the 600 s after step 16; both met 5 s in|

**No band of his was changed.** Every number he wrote is the number on the card. The one number
that is mine is 9b's 0.05 floor: his line says "positive", and his note calls 0.01 "stopped
short" and 0.15 "as written". 0.05 is the lowest floor that, with the five-minute dwell, never
ticked a subcritical core in the table above; a four-minute dwell did (bank 207, seed 7,
−5.1 pcm, at +281 s).

**THE 9a GAP — RESOLVED 2026-09-24** (owner option selected that day: "Build a way for the sim to
read the 1/M prediction so '3 short' can be checked (new work); keep the cap."). It was: the
prediction existed only in the 1/M panel, so 9a ticked on "the rods have stopped" from any
position. Now each Plot point press sends its sample down, the instructor keeps the same table
through one shared fit (`RD.OneOverMCore`, layers/instructor\_layer.js), and 9a also needs CONTROL
ROD POSITION at or below the prediction the panel PRINTS minus 3 — the instrument, not true
critical. Measured, live runtime, plots at banks 0/84/156/185/197, 120 s settles
(`run\\\_checklist\\\_pwr2` §2am):

|seed|prediction|stop at prediction|2 short|3 short|step completes (tap policy)|
|-|-|-|-|-|-|
|42|211|never|never|+63 s after the stop|+387 s|
|7|210|never|never|+63 s after the stop|+1296 s|

Further short still ticks. With no prediction printed (never plotted, one point, Clear, a rewind
past the last point) 9a ticks on the stop alone and the card says "The 1/M plot shows no
prediction, so this ticks once the rods have been still a plant-minute." — a row waiting on a
number the panel does not print would strand the player. The authored replay plotted mid-burst
and predicted 213, so its single +11 pull stopped AT the prediction; it is now +8 (bank 210),
then +3 once 9a latches, so the rest of the leg still starts from 213 (a stop at 210 alone left
REACTOR POWER at 0.003 % / 0.001 % at the end of step 10's 1320 s hold, seeds 42 / 7).

**Speeds 6a and 7a** ("my pick" above), run through `tools/glance\\\_rung.js`: the power-glance
yardstick reads 0.000 % at every rung (the core is subcritical), so it cannot decide these. The
number that does is wall clock per rod step at MED: 0.25 s at 5× (6a), 0.12 s at 10× (7a) — the
same 0.12 s as his own 8a at 10×. Kept as written. Step 10 at 10× moves true power 0.086 % per
glance (0.186 % was accepted for the same window before the split).

**SUPERSEDED for 7a, 2026-09-24** — see the "Reconcile record — 2026-09-24 (f)" section below and
the SPEED PROVENANCE table above: the owner ruled 7a to 5× directly (measured too fast at 10× for
a 25-step window, layman pass 3 #653 S-2). 6a is unaffected.

\---

### Carried over — the previous live file's agent record (verbatim, 2026-09-18 to 2026-09-22)

*Kept because it holds the dated owner rulings behind the step text; its step numbers are the OLD ones (old 9 = new 9 + 10, old 10 = new 11, old 11 folded into 11).*



*Moved out of the steps 2026-09-17 (OWNER, 2026-09-17: "the .md files with the text from the
walkthroughs are almost unreadable now with all the notes... keep the text clean so i can easily
edit them."). Nothing here is instruction to a player. Add new notes HERE.*

**THE FILE IS THE AUTHORITY FOR THIS WALKTHROUGH.** The built pool (`ui/manual\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\_procedures.js`) comes DOWN to the step text above. Highlights are the exception: a step with no highlight entry there keeps the highlights the pool has, per your standing instruction. Split out of `Blueprint/WALKTHROUGH\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\_STEPS\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\_OWNER.md` on 2026-09-15 *(OWNER DIRECTIVE, 2026-09-15: "I want to be able to manually review and edit the steps for the walkthroughs easier. can you make a folder within blueprints/ and create a new file for each walkthrough.")*.

**THE TICK AND CIRCLE MARKS IN THIS FILE CARRY NO MEANING** *(OWNER, 2026-09-17: "The tick vs circle in my writing was because I was copy/pasting from the sim and what needed up in the document was whatever state it happened to be in the sim at the time. It has no special meaning.")*. A row drawn with a tick was simply a row that happened to be CHECKED OFF on his screen when he copied it; a circle was one that was not. **Do not read them as authored intent, do not preserve them, and never change a step's kind to match one.** The step's kind is decided by what it asks the player to do — action or verify — not by the glyph. The same goes for the backslash escaping throughout: that is his editor's round-trip, not content. Leave it; do not "clean" it.

REVISED 2026-09-17, BACKGROUNDS. Every Background rewritten to the Mode 5 → 3 voice: plant-concept first, why this action here, 2–3 sentences, no instruction, no walkthrough commentary. Step 9's agent dump (length/gate argument, measurement table, "two things not said") moved here from the card. Steps 10–17 pasted from the built pool so the remaining Backgrounds have a home; their step lines are the pool's, not a fresh authoring. The built pool is not updated until he says to bring the sim down to this file.

Moved off step 9's card:

**THE LENGTH BARELY MOVED AND THAT IS A GATE, NOT A CHOICE.** 2,103 → 2,023 characters. `run\\\\\\\\\\\\\\\_style`'s W-detail check caps a details paragraph at three sentences, so Background could take only the core and the rest had to stay in the note. A real shrink needs either that cap relaxed for Background, or the actions turned into lettered `accs\\\\\\\\\\\\\\\_ordered` rungs the way steps 5–8 now are — a grading change that owes its own measurement. Recommendation: the `accs\\\\\\\\\\\\\\\_ordered` rungs.

ONE REMEDY WAS ADDED (#653 S-10): the note gave three remedies for a startup rate too HIGH and none for too LOW. The reviewer settled at +0.01 decades per minute with PERIOD reading 2,391 s and stalled. On-plan figures: about 0.15 settled, PERIOD 150 to 200 s; under 60 s means too far out.

|after the rods stop|+11 creep → bank 213 (+5)|+19 creep → bank 221 (+13)|
|-|-|-|
|STARTUP RATE at 12 s|0.255|0.568|
|STARTUP RATE settled|0.163|0.525|
|PERIOD settled|158 s|49 s|
|REACTOR POWER first reads 0.1 %|1396 s (23.3 plant-minutes)|400 s (6.7 plant-minutes)|
|INTER RANGE over that window|9.7e-10 → 2.5e-6 A|3.3e-9 → 5.7e-4 A|
|power levels at|about 4 %|7.0 %|

Two things deliberately NOT said, because they did not reproduce: the first reading after a single TAP is **1.3×** the settled value (0.137 → 0.187 → 0.16), not the seven times an earlier report proposed — that seven came from a continuous withdrawal, not a tap; and power arrives about **three** times sooner when over-withdrawn, not six. There is also no startup-rate rod block on this plant, so the step never implies one exists.

REVISED 2026-09-15 (#653 S-7): the step said "Press ACKNOWLEDGE"; the board control is labelled **ACK** (and `Ack All`).

REVISED 2026-09-15 *(OWNER RULING, 2026-09-14: "Drop the number entirely")*. The old background said "boron is already near 719 ppm", which is true of one route and wrong about the other — MEASURED: the Hot Standby preset boots at 718.9 ppm, the chained route from the Mode 5 to Mode 3 walkthrough arrives at 917.8 ppm. The step now sends the player to BORON CHEM instead of naming a value.

REVISED 2026-09-15, TWO DEFECTS ON ONE CARD. **(#759)** the old sentence *"Plot point does nothing until the counts are steady"* was FALSE — measured, an out-of-turn press adds real points at rod position 0 and only `Clear` removes them *(OWNER RULING, 2026-09-15: selected "Fix the text AND say why (Recommended)")*; the card's one-line reason on an out-of-turn press is ui/app.js and is not this file's half. **(#653 S-5)** the ⏩ line is GENERATED from the step's 300 s hold and already said "set the speed control to 10×"; the authored hint said 10× a second time in the same line, so the card read *"About 5 plant-minutes at 1× — set the speed control to 10x. Set the speed control to 10x if you don't want to wait…"*. The authored hint is deleted; only the generated line remains.

REVISED 2026-09-15 (#653 S-5): same duplication as step 5 — the authored hint repeated the generated line's 10×. Deleted.

REVISED 2026-09-15, TWO DEFECTS. **(#653 S-11)** *"and the settle takes longer at every rung"* was an unmeasured claim in player copy: measured on the built pool, **all four settle rungs on steps 5–8 carry IDENTICAL acceptances** — `startup\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\_rate \\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\\~0 ±0.02`, then counts `steady` at 3 % over a 120 s window. The PLANT does settle more slowly nearer criticality (your own observation, verified above: counts-steady at 223 / 226 / 281 / 507 s), but the live durations were not re-measured in this pass, so the sentence is removed rather than replaced with a number nobody has taken. **(#653 S-5)** this step's hold is 420 s, so the GENERATED line offers **60×** while the authored hint said **10×** — one line, two speeds, and 60× is wrong for the rod pull this step opens with (the rung is 25 steps wide, 180 to 205, and MED is 48 steps a minute at 1× — this file's own step-5 figure — i.e. 48 a second at 60×). The hint now says which rung is for which half.

REVISED 2026-09-17, STEPS 5–8 — THE THIRD LINE ON ALL FOUR RUNGS IS NOW "RODS STOPPED", NOT "COUNTS STEADY" *(OWNER RULING, 2026-09-17: selected "Gate on rods stopped + startup rate" from three options — gate on rod-stop plus startup rate, remove the steady row and keep startup rate alone, or keep the steady row)*. Both of the old rows were PROXIES for "you have stopped pulling", and one route defeats both: MEASURED, one bank step withdrawn every 20 s satisfies the startup-rate row with the rods still moving at rungs 5 and 6, and the counts-steady row with the rods still moving at rung 5 — and rung 6 is inside the panel's trailing-three fit window. The counts-steady row also bought 0.6 of a bank step for 445 s of waiting, against a ladder whose own spread is 2 steps. The new line reads the fact itself: the bank has not moved for a minute. A MINUTE is not a round number — measured at taps of 2 / 5 / 10 / 20 / 30 / 45 / 60 / 75 s, the line can be satisfied with the rods still moving if and only if the tap cadence is at or above its own quiet time, so the quiet time IS the slowest tap cadence the rung refuses, and 60 s is three times the slowest dribble that defeated the old rows. It costs 47 s at rung 5, 2 s at rung 6 and nothing at rungs 7 and 8, where the startup rate is the longer wait. The `hold` values (300 / 300 / 420 / 600) are unchanged.

REVISED 2026-09-15 *(OWNER RULING, 2026-09-14: "Rewrite both")*. The step's settle went from 150 s to 600 s. MEASURED on this tree, the authored ladder with the panel's own trailing-three fit, four seeds, against a true critical of control bank 208 of 627: at a 150 s settle the final prediction reads 210.6 to 211.7 (+2.6 to +3.7 steps high); at 600 s it reads 208.0 to 209.0 (0 to +1). The error was never the fit — the counts are only about two-thirds of the way up when a 150 s hold expires.

REVISED 2026-09-15, THE NOTE SPLIT BY KIND (#653 S-12 and S-10). MEASURED on the built pool before the edit: note **2,103 characters**, Background 502, step text 107 — eleven numeric thresholds and three conditional remedies at the same visual weight as the five actions. The 2026-09-15 layman reviewer read it twice, retained the lesson ("watch INTER RANGE, not REACTOR POWER") and **lost the action** ("stop 3 steps short"), which is the wrong half to lose. The note now carries only what the player DOES and the readings that tell them to do something else; everything that explains the plant moved to the END of the note, behind "Behind the readings:". **Nothing was deleted — every number is still on this step.**

REVISED 2026-09-15 *(OWNER RULING, 2026-09-14: "Rewrite both")*, answering "the rate the power climbs seems to be is nothing until it suddenly shoots up in power if the user has pulled the rods out too far. It could be we need to explain how to use the intermediate range better."

MEASURED on this tree, full stack, the authored route driven end to end (ladder at MED with the new 600 s last settle, then the creep at SLOW), true critical control bank 208 of 627:



RECONCILED 2026-09-18 — THE SIM WAS BROUGHT DOWN TO THIS FILE. 17 steps in, 17 out: no step added, none dropped, none re-ordered. **20 fields changed** — one step line (step 1), two notes (steps 1 and 9, both pure trailing deletions) and **all 17 Backgrounds**. Everything else already matched byte for byte and was left alone: every lettered acceptance row on steps 5–8, 12 and 14, every ⏩ line, and step 9's "Watch for:" line. The runtime plumbing this file does not carry — `acc`, `accs`, `accs\\\\\\\\\\\\\\\_ordered`, `cmd`, `hold`, `overtaken`, `hl`, `hl\\\\\\\\\\\\\\\_watch` — was not touched, so every highlight the pool had it still has.

ONE LINE OF YOURS DID NOT FIT A GATE AND WAS SHORTENED BY THREE WORDS. Your step 1 reads "Verify the plant is hot and shut down: … Reactor Coolant Pump (RCP) FLOW on." — **23 words** against `run\\\\\\\\\\\\\\\_style`'s scored 20-word cap on a step's instruction line. The old line sat at exactly 20 and spelling the pump out costs three. What ships is "Verify hot and shut down: … Reactor Coolant Pump (RCP) FLOW on." — your addition kept, the filler "the plant is" cut. Same remedy as Mode 5 → 3 steps 4 and 6. If you want the longer opening back, a clause has to move into the italic note instead.

STEPS 5–8 DESCRIBE THE SHIPPED GRADING CORRECTLY — checked, because they were re-gated the day before. The third row on all four rungs grades on the bank not having moved for a minute, not on the counts flattening, and your rows say exactly that.

WHAT THE DELETIONS COST, so it is on the record and not rediscovered as a defect: step 1's note lost its "BORON CHEM is the live loop concentration…" tail and its Background lost the boron clause; step 9's note lost the "Behind the readings:" instrument-teaching tail (2,023 → 1,222 characters); step 15's Background lost "This one also clears a rod stop at 20 %." Nothing else left the leg.

REFRESHED FROM THE SIM 2026-09-21 — DIRECTION FLIPPED FOR ONE PASS *(OWNER, 2026-09-21: "update
the .md files to what is in the sim for the walkthrough steps")*. Written FROM the built pool
(`ui/manual\\\\\\\_procedures.js`, id `pwr\\\\\\\_startup`), not the other way round. 17 steps in, 17 out. Format
is the one 03–06 carry; the same renderer reproduces those four byte for byte. It does NOT render
the panel's done-when (`✓ When …` / `○ When …`), the ⏩ speed hint or a hand-written HIGHLIGHT line —
none of the three is a field this file can set. **The banner at the top still stands for normal
work: you edit here, the pool comes down.** This pass was the exception you asked for.

**YOUR LINES THAT THE REFRESH REPLACED.** Left of the arrow is what this file said, right is what
ships:

* step 1 — "Verify **the plant is** hot and shut down: …" → "Verify hot and shut down: …". Already on the record below: your line is 23 words against `run\\\\\\\_style`'s scored 20-word cap, and the filler was cut to keep your "Reactor Coolant Pump (RCP)".
* step 2 done-when — you struck "(BORON CHEM after a sample)" from "Boron in the loop (BORON CHEM after a sample) 679 to 759 ppm". That parenthetical is the `boron\\\\\\\_ppm` label in `ui/app.js` (\~line 4255), not a step field, and was not changed.
* step 4 — "**Before moving the control rod group:** press 1/M PLOT…" → "**Before any rod moves:** press 1/M PLOT…". This was your 2026-09-21 edit; commit a4f6c9dd recorded it as owed to the pool and it was still owed when this refresh ran, so the refresh took it back out.
* steps 5–8 — your four rungs read "**Raise SOURCE RANGE past** 7.0e2 / 1.4e3 / 3.0e3 / 7.0e3, **stop the rods, let STARTUP RATE fall to zero / settle**, then plot…". What ships is "**Hold WITHDRAW** (at MED, step 5) **until SOURCE RANGE passes** …. Let STARTUP RATE fall to zero, then plot…". Same four thresholds and the same order; the difference is that yours names the reading to raise and the pool's names the button to hold.

Two of these — step 4 and the step 2 done-when — are the divergence a4f6c9dd flagged rather than
resolved. It is now resolved in the sim's favour BY THIS REFRESH, which is what you asked for; if
you want the other resolution instead, re-edit the step above and say so, and the pool comes down.



\---

### Reconcile record — 2026-09-23 (d), workbench lane: four owner rulings on the layman playtest

*The four rulings below are **selections** from options put to him in a question dialog on
2026-09-23. The quoted text is the OPTION he selected, not his own words (Hard Rule 11). Every
change is in this file AND in `ui/manual\\\_procedures.js`; measurements are the live checklist runtime,
full stack, `hot\\\_zero\\\_power`, seeds 42 and 7, unless marked INHERITED.*

**1. Step 17 — OWNER RULING (2026-09-23): selected "Keep 10 MWe, grade 9 %"** (option text: "Text
says power ends 'near 10 %'; step 17 is checked at 9 %. The first trip block needs power above
10 %, so step 15 gets tight.").

* 17a and its check-off now read "above 9 %", graded at 9.05 % (where the tile first prints "9.1").
* "near 11 %" → "near 10 %" in step 13's note and target; "about 11 %" → "about 10 %" in step 14's Background.
* Measured at LOAD 10 MWe, 1200 to 2400 s after LOAD, eight routes (rod stops 209 to 225): power
settles at 9.67 to 10.66 %. The old 10.05 floor was met only on the load overshoot. The new floor
ticks 4 to 10 s after step 17 opens on every route, including a player who reaches it 20
plant-minutes late.
* **CHANGED BEYOND THE RULING — for your review.** Step 15's line and note, and step 13's note and
Background, said "above 10 %". They now say **"above 9 ½ %"**. Why: on your own route (stop at 213,
then +13) power settles at 9.69 to 9.84 %. It reads "10" only during the load overshoot and
never again, so "do this the moment REACTOR POWER is above 10 %" is a cue a player can miss for
good. Measured: a player who presses once the tile reads 9.5 gets the block on the first press on
all five routes, and both blocks are still set 600 to 2400 s after LOAD. The block also held when
pressed 20 plant-minutes late at 9.73 %. Step 15's note already said the block "goes out again"
only below about 9 ½ %. The next leg's 9 % entry check still clears (lowest reading 9.67 %).

**2. Step 9b — OWNER RULING (2026-09-23): selected "Reword".**

* 9b now reads "Repeat until it reads +0.06 or more five minutes after the tap". The note gains
"0.02 to 0.05: one more step out." (24 words, under the 30-word cap.)
* **CHANGED BEYOND THE RULING:** the check-off label "STARTUP RATE positive and steady with the rods
stopped" became "STARTUP RATE +0.06 to +1.00 with the rods stopped". The old label named the
"positive" that the ruling retired. The band is graded at 0.055 to 1.005, which is exactly what
the tile prints as +0.06 to +1.00.

**3. Step 12 — OWNER RULING (2026-09-23): selected "Grade real level-off"** (option text: grade
"REACTOR POWER steady" in place of the rate row, and "near 4 %" becomes "near 3 %").

* The STARTUP RATE row is replaced by "REACTOR POWER steady, no longer rising". It is graded as
under 3 % change between the two halves of a 300-second window, and it cannot tick before
300 s.
* 12a now says "near 3 %".
* Measured check-off times after step 12 opens:

|route|checks off|power level|
|-|-|-|
|your route (stop at 213, no tap)|+1105 s / +1168 s|2.9 / 2.6 %|
|the sim's replay (215)|+982 s|4.0 %|
|the reviewer's route (210)|+1390 s / +1402 s|1.4 / 1.1 %|
|209|+1369 s|0.9 %|

Before this change it ticked at +3 s at 209 and 210.

* **CHANGED BEYOND THE RULING:** the note sentence "The step checks off once the rate is under 0.10,
which comes about fifteen minutes before power finally levels" described the old grading and now
reads "The step checks off once REACTOR POWER has held still for five plant-minutes". "About twenty
plant-minutes after the rods stop" now reads "…after this step opens": measured, 16 to 23 minutes
from the step opening, but about 45 minutes from the rods stopping on your route.
* The insert branch completes. A player who inserts until power comes back under 5 % stops 3 steps
in, at 216, and the step checks off at +535 s. **Known limit:** after a blind 14-step insert
(219 → 205, or 225 → 211) the steady row can tick at the turnover, where power stops rising and
starts falling (+468 s at 2.4 % and falling; +301 s). The step still completes, just early. Keeping
the rate row as well would have LOCKED the 219 case: a subcritical core decays with the rate
steady at −0.05.

**4. Three text gaps — OWNER RULING (2026-09-23): selected "Add all three".** AGENT-ADDED lines, for
your review:

* 5a note: "STARTUP RATE is back to 0.00 about half a plant-minute after the rods stop." Measured:
the tile reads 0.00 at +26 s and +28 s after the 94-step pull stops. The later rungs are slower
(step 6 +80/+85 s, 7 +203/+181 s, 8 +431/+419 s), so step 6's "see step 5" now points at a
shorter wait than step 6's own.
* 9a note: "At SLOW the rods move about one step every 8 plant-seconds, so a short hold at 1× moves
nothing." Measured 7.0 to 7.3 s per step (11 steps in 79 s).
* 16a: "Press TRIP BLOCKS to open the panel again, then press BLOCK on the PR HIGH (LOW SETPT) row and
close the panel." Its note gains "Any click outside the panel closes it, Continue included, so it
is shut when this step opens."

RULED 2026-09-24 — two text changes, selections from options put to the owner (option text, not verbatim words). Step 12's insert branch: selected "Insert until under 5 %" — "about 14 steps" became "until REACTOR POWER reads under 5 %" (measured by the 2026-09-23-d pass: stops after 3–5 steps and completes correctly; a blind 14-step insert let the level-off row tick while power was still falling). Step 6: selected "Own number" — "see step 5" became "about a minute and a half after the rods stop" (measured +80/+85 s on seeds 42/7).

\---

### Reconcile record — 2026-09-24 (e), workbench lane: five owner rulings on the 2026-09-24 layman pass 2 (#653)

*Selections from options put to him in a question dialog on 2026-09-24. The quoted option text is
what he selected, not his own words (Hard Rule 11). Changed in this file AND in
`ui/manual\\\_procedures.js`'s `pwr\\\_startup` pool. Measurements are `Diagnostic/CHECKLIST\\\_PLAYTEST\\\_2026-09-24\\\_LAYMAN\\\_PASS2.md`.*

**1. Selected "Add a 0.06–0.10 band".**

* 9b note gains "0.06 to 0.10: fine, power just arrives later and levels lower (about 1 to 1½ %)."
before → after: unchanged text, sentence appended.
* Step 10 note: "about twenty-five plant-minutes" → "about twenty-five to thirty-five plant-minutes"
(owner's authored \~25 min; the 0.06–0.10 route measured \~35 min).
* Step 12 action line: "near 3 %" → "near 1 to 3 %" (authored route \~2.6–2.9 %; the 0.06–0.10 route
measured 0.9–1.5 %).
* No other line in steps 10–13 had a measured bound for both routes in the report, so none else
was touched (step 11's "About 15 plant-minutes" has only the shallow-route number, \~17 min — left
as is; NOT verified for the authored route).

**2. Step 13 note — selected "Reword".** "Power settles near 10 % from here." → "Power climbs toward
8 to 10 %, and past 9 ½ % once the turbine takes load in the next step." The rest of the note
("It needs to: the turbine's startup trips cannot be blocked...") is unchanged; still true. Step
13's pool `target` field carried the same claim ("settling near 10 %") and was moved to match
("climbing toward 8 to 10 %") for consistency — that field has no MD counterpart, so it is not a
ruling item, but leaving it stale would contradict the reworded note.

**3. Selected "Take all" — six items:**

* 9b note gains "SOURCE RANGE switches itself off above 1.0e5 and its tile goes blank; INTER RANGE
carries the reading."
* 9a note gains "It ticks after the rods have been still for a plant-minute."
* Step 6 goal line: "the fit now prints its first prediction" → "the prediction tightens" (also the
pool's step 6 `text` field, the only other place the claim appeared).
* "Hold WITHDRAW" → "Hold CONTROL WITHDRAW" on steps 5a, 6a, 7a, 8a, 9a, 13a (every substep asking
for a hold on the control bank). "Tap WITHDRAW" (9b, 11a) was left as written — the ruling named
the "Hold WITHDRAW" phrase, and S-8's confusion was specifically about the held pull. Verified
against `ui/diagram/board/pwr\\\_board\\\_wiring.js`: both rod-group WITHDRAW buttons carry the bare
label "WITHDRAW" (tooltip-distinguished as "(control bank)" / "(shutdown bank)"), so "CONTROL
WITHDRAW" names the button by its card column, matching S-8's own suggested fix.
* "lit" → "reads BLOCKED" for every TRIP BLOCKS row reference: steps 15a, 16a (note and both
check-offs), 17a note, and the pool's `target` fields on steps 15 and 16. Verified against
`pwr\\\_board\\\_wiring.js` line 3841: the row's own text is `blocked ? 'BLOCKED' : 'BLOCK'` — there is
no "lit" state on this control.
* Steps 5–8: "Let STARTUP RATE fall to zero" / "fall all the way to zero" → "Let STARTUP RATE fall
to about +0.01 to +0.03" (S-4, confirmed deliberate grading — the rate parks at +0.01 to +0.03
and the row grades on rod-stop, not on the rate reaching literal zero).

**4. Selected "Add all three" (word/on-board gaps, item 6 of the dialog):**

* Step 1 note: dropped ", short form TURB TRIP" — verified against `layers/control/pwr\\\_control.js`:
the alarm's `label\\\_industry` is `'TURB TRIP'`, real, but it is the Industry-register form of the
row and is not printed alongside the Learning label the step already names; claiming it as a
"short form" on the list the player sees was the S-7 confusion.
* Step 3a: "Check SG FEED reads AUTO." → "Check the SG FEED AUTO button is lit." Check-off "SG FEED
reads AUTO" → "SG FEED AUTO lit (card reads HOLDING)". Verified against
`ui/diagram/board/pwr\\\_board\\\_wiring.js`: the SG FEED card's corner status word is the literal
string `'HOLDING'` when feed is engaged and healthy (lines 393/417/5431); the card never draws
the word "AUTO" as its status — only the AUTO button itself lights.
* Step 15a note: "because the permissive is read off the power-range meter" → "because the block's
automatic permission — the panel calls it P-10 PERMISSIVE — is read off the power-range meter."
Verified against `pwr\\\_board\\\_wiring.js` lines 3114/3116: both startup-trip rows on the TRIP BLOCKS
panel print `(P-10 PERMISSIVE)`; P-11 belongs to the unrelated pressure-trip rows elsewhere on the
same panel and is not named here.
* Steps 7 and 8 ("rung"): "a shorter rung" → "a shorter pull", "the last short rung" → "the last
short pull", "This rung is only 25 steps wide" → "This pull is only 25 steps wide". No on-board
control uses the word "rung"; it was narrative shorthand only.
* Step 14: "10 MWe" → "10 MW" (goal-line target, check-off, and the pool's `target`/`label` fields);
step 17: same, "near 10 MWe" → "near 10 MW". Verified: the board's LOAD box and OUTPUT tile both
print "MW", never "MWe" (S-10; `mwe\\\_output` is the engine's internal channel name, not a rendered
string).

**NOT changed, and why.** "permissive" and P-10/P-11 in step 16 were left alone — step 16's text
never uses the word "permissive", so there was nothing to gloss there; both its rows share step
15's P-10, already explained on first use. Step 9a's check-off label and grading are untouched per
the coordinator's instruction (another agent is re-grading it). Step 11's "About 15 plant-minutes"
was not converted to a range — the report gives only the shallow-route number (\~17 min) for this
particular row, no authored-route figure to pair it with.

\---

### Reconcile record — 2026-09-24 (f), workbench lane: six owner rulings on the 2026-09-24 layman

pass 3 (#653) and its comment

*Selections from options put to him in a question dialog on 2026-09-24. The quoted option text is
what he selected, not his own words (Hard Rule 11). Changed in this file AND in
`ui/manual\\\_procedures.js`'s `pwr\\\_startup` pool. Measurements are
`Diagnostic/CHECKLIST\\\_PLAYTEST\\\_2026-09-24\\\_LAYMAN\\\_PASS3.md` and the #653 comment
(github.com/TH462/Reactor-Dynamics/issues/653#issuecomment-5816333693), used verbatim per the
coordinator's numbers — none re-measured in this pass.*

**1. Selected "Take all" (S-4 timing gaps, S-7 wording, S-8 wording):**

* Step 10 note: "about twenty-five to thirty-five plant-minutes" → "about 45 to 60 plant-minutes
after a read of 0.06 to 0.10; under 10 if you tapped on to about 0.15". Matches the report's own
numbers: the 0.06-0.10 route measures step 10 at 45.4-56.7 min; the as-written \~0.15 route
measures 5.7-8.0 min (both seeds).
* Step 11 note: "About 15 plant-minutes." → "About 20 to 25 plant-minutes (about 7 after a 0.15
approach)." Matches: the 0.06-0.10 route measures step 11 at 20.0-24.8 min; the \~0.15 route
measures 7.1-7.7 min.
* Step 15: "power-range meter" → "REACTOR POWER" (S-7: not a board label). "IR HIGH FLUX" glossed
once, at its first appearance (15a's action line): "IR HIGH FLUX (IR is INTER RANGE)". Not
repeated on step 15's check-off or step 17's note, which both name it a second time.
* Step 1 note: "counts should be steady" → "counts should be wandering around one level, not
climbing" (S-8: SOURCE RANGE flickers 4.9e2-5.5e2 with nothing moving; a layman read the noise
as "not steady").

**2. Selected "Rod window leads" (S-1, steps 5-8, two stop rules on one card).**
The rod-position window is now the STOP RULE in each pull substep's action line; the SOURCE RANGE
count is a confirmation, "should read about … or more". "Wait for STARTUP RATE +0.03 or less,
then plot" now appears once per step, in the plot substep (5b/6b/7b/8b), replacing the old
"Let STARTUP RATE fall to about +0.01 to +0.03" clause that sat on the pull substep. "back to
0.00"/"back to zero" is removed from steps 5 and 8's notes (both described a threshold the rate
does not literally reach — it parks at +0.01 to +0.03 — and the new "+0.03 or less" language is
the actual gate).

|substep|before (`ask` / relevant note text)|after|
|-|-|-|
|5a|"Hold CONTROL WITHDRAW at MED until SOURCE RANGE passes 7.0e2. Let STARTUP RATE fall to about +0.01 to +0.03." / note: "Stop when CONTROL ROD POSITION reads about 80 to 100. STARTUP RATE is back to 0.00 about half a plant-minute after the rods stop."|"Hold CONTROL WITHDRAW at MED until CONTROL ROD POSITION is 80 to 100. SOURCE RANGE should read about 7.0e2 or more." / no note|
|5b|"Press Plot point to plot the second point."|"Wait for STARTUP RATE +0.03 or less, then press Plot point to plot the second point." / note: "STARTUP RATE reaches +0.03 or less about half a plant-minute after the rods stop."|
|6a|"Hold CONTROL WITHDRAW until SOURCE RANGE passes 1.4e3. Let STARTUP RATE fall to about +0.01 to +0.03." / note: "Stop when CONTROL ROD POSITION reads about 150 to 175 steps. Wait for the rate before you plot: about a minute and a half after the rods stop."|"Hold CONTROL WITHDRAW until CONTROL ROD POSITION is 150 to 175. SOURCE RANGE should read about 1.4e3 or more." / no note|
|6b|"Press Plot point, then read the predicted rod position the panel prints."|"Wait for STARTUP RATE +0.03 or less, then press Plot point and read the predicted rod position the panel prints." / note: "STARTUP RATE reaches +0.03 or less about half a plant-minute after the rods stop."|
|7a|"Hold CONTROL WITHDRAW until SOURCE RANGE passes 3.0e3. Let STARTUP RATE fall to about +0.01 to +0.03." / note: "Stop when CONTROL ROD POSITION reads about 180 to 205 steps. This pull is only 25 steps wide, so watch the position, not the clock."|"Hold CONTROL WITHDRAW until CONTROL ROD POSITION is 180 to 205. SOURCE RANGE should read about 3.0e3 or more." / note: "This pull is only 25 steps wide, so watch the position, not the clock."|
|7b|"Press Plot point, then read the prediction again."|"Wait for STARTUP RATE +0.03 or less, then press Plot point and read the prediction again."|
|8a|"Hold CONTROL WITHDRAW until SOURCE RANGE passes 7.0e3. Let STARTUP RATE fall to about +0.01 to +0.03." / note: "Stop when CONTROL ROD POSITION reads about 195 to 205 steps. This is the point the prediction is built on, so give it the time: STARTUP RATE takes about six plant-minutes to come back to zero here, and a point plotted before it does throws the predicted position further out than it is."|"Hold CONTROL WITHDRAW until CONTROL ROD POSITION is 195 to 205. SOURCE RANGE should read about 7.0e3 or more." / note: "This is the point the prediction is built on, so give it the time: STARTUP RATE takes about three to three and a half plant-minutes to reach +0.03 here, and a point plotted before it does throws the predicted position further out than it is."|
|8b|"Press Plot point, then note the critical rod position the 1/M panel predicts."|"Wait for STARTUP RATE +0.03 or less, then press Plot point and note the critical rod position the 1/M panel predicts."|

The "about six plant-minutes to come back to zero" figure on step 8 is corrected to "about three to
three and a half plant-minutes to reach +0.03": the ruling's own instruction (fix step 8's timing
to match the "+0.03 or less" gate) and the task's measured figure of 3.0-3.5 plant-minutes.

**Grading is UNCHANGED on all eight rows** — `p`/`op`/`v` (`sr\\\_counts\\\_cps >= 695/1350/2950/6950`)
stay the grading predicates for 5a-8a; the check-off `label` text ("SOURCE RANGE reads … or more")
is left as written, since it is a factual reading and does not itself claim to be the stop rule.
**Grading question for the owner, not decided here:** whether the check-off `label` on 5a-8a should
also be reworded to read as a confirmation (e.g. "… confirmed" or similar) now that the action line
leads with the rod-position window — left as is per the instruction to reword the label only if it
falsely claims to be the stop rule, which it does not.

**3. Selected "7a 5×, 8b 10×" (S-2, a 25-step window at 10× is \~3 s of wall time).**

* 7a: `wait\\\_speed` 10× → 5×; "Suggested time warp" line "10×." → "5×."
* 8b: `wait\\\_speed` 1× → 10×, with the new "wait for the rate" ask above giving the line a reason to
need one — the plot substep is now a real 3.0-3.5 plant-minute wait, not an instant press.
Measured: 8.0 steps per wall-second at 10× vs 4.0 at 5× for MED.
* Speed-provenance table above updated (7a, new 8b row); the older "Speeds 6a and 7a" paragraph
gained a superseding pointer rather than being rewritten, since it is a historical record of the
2026-09-23 pick that this ruling replaces for 7a only.

**4. Selected "Take all" (S-6, step 13, "about 13 steps" took 18).**

* 13a: "Press SLOW, then hold WITHDRAW until REACTOR POWER passes 5 %, about 13 steps." →
"Press SLOW, then hold CONTROL WITHDRAW for about 13 steps, then release and wait: power passes
5 % a few minutes later." Grading is unchanged (`power\\\_pct >= 5.05`, "REACTOR POWER above 5 %").
* **CHANGED BEYOND THE RULING, a correction found during this pass:** the previous ("d") reconcile
record claimed 13a already read "Hold CONTROL WITHDRAW" (part of the "Hold WITHDRAW → Hold
CONTROL WITHDRAW" rewording on steps 5a/6a/7a/8a/9a/13a), but the file and the pool both still
read bare "hold WITHDRAW" on 13a — that record was written but the edit was never applied to this
step. This pass's rewrite adds "CONTROL" as originally ruled, fixing the gap while it was open
for this step anyway.

**5. Selected "Reword" (option: step 15's card).** Already covered under item 1 above (the "power-
range meter" → "REACTOR POWER" swap and the "IR" gloss) — filed together here since both came off
the same S-7 finding.

**6. Selected "Keep both" (a question on the "Past the mark" card line and 9a's "at least 3 short"
grading).** No text or code change: the `ui/app.js`-drawn "Past the mark: the 1/M plot predicts
step …" card line stays exactly as built, and 9a's `below\\\_1m: 3` grading — which already accepts
ANY stop at or below prediction-minus-3, i.e. "at least 3 short" — is unchanged. Recorded here only
because a ruling was asked for and given; nothing in the sim or this file moved.



### Reconcile record — 2026-09-24 (g), rp_start lane: step 9b grades a SETTLED rate

*Coordinator's call on a grading defect (no owner ruling asked): `test/run_walkthrough_routes.js`
found the typical route stranding at step 10. Changed in this file AND in `ui/manual_procedures.js`'s
`pwr_startup` pool.*

**The defect (MEASURED, typical route, seed 42).** 9b passed on ONE read of STARTUP RATE 0.069 at
bank 208, taken 5 plant-minutes after the pull while the rate was still falling (0.048 at 10 min,
0.024 at 40). Step 10's climb to 0.05 % then took 127.3 plant-minutes against this card's "45 to 60".
The card's own note already said "Read the rate only once it has stopped falling"; the grading did not.

**The grading change.** A hidden `steady` row on STARTUP RATE (half-window means within 5 % over a
trailing 240 s) sits between the hidden five-minute dwell and the drawn rate row. One more conjunct:
it cannot make a sub-critical bank complete. Measured per fixed bank (first meet after the last rod
motion): 208 never (it must be tapped on — settles 0.022); 209 +13.2 min at 0.062; 210 +12.6 min at
0.089; 211 +10.4 min at 0.115; 213 +8.8 min at 0.179. Typical route now: reads 208/0.069 (wait),
208/0.048 (tap), 209/0.059 (tap), 210/0.084, done. Removing the row re-opens the strand (mutation
`no_settle_9` in the route gate). Step 9's replay `hold` 480 → 720 s.

**Text changed (four lines; everything else as written):**
- 9b action: "Repeat until it reads +0.06 or more five minutes after the tap." → "Repeat until it
  reads +0.06 or more once it has stopped falling."
- 9b note, first sentence: "Read the rate only once it has stopped falling, about five minutes after
  the last tap." → "Read the rate only once it has stopped falling, about ten plant-minutes after the
  last tap — the check-off waits for that too." (measured 7-12 min after the last rod motion)
- 9b check-off: "STARTUP RATE +0.06 to +1.00 with the rods stopped" → "STARTUP RATE +0.06 to +1.00
  and steady, with the rods stopped"
- Step 10 note: "about 45 to 60 plant-minutes after a read of 0.06 to 0.10; under 10 if you tapped on
  to about 0.15" → "about 30 to 60 …; under 15 …". Measured step 10: 31.1 min (seed 42, read 0.084),
  45.5 (seed 7, read 0.063), 56.6 (fixed bank 209, read 0.062); 0.1-2.6 min on a tap-to-0.15 route,
  14.2 min on a single pull to 213.
- Step 11 note: "About 20 to 25 plant-minutes (about 7 after a 0.15 approach)." → "About 15 to 25
  plant-minutes (about 5 to 7 after a 0.15 approach)." Measured 14.4 / 20.6 min (seeds 42 / 7) and
  6.0 / 5.0 min on the tap-to-0.15 route.

### Reword record — 2026-09-24 (h), develop lane: the what / why / how format

*OWNER RULING, 2026-09-24: "I like putting the why where you put it. i choose a. using this
standard, and the standards first three steps as examples of how i want things worded, adjust all
the steps in the mode 3-1 file."* Option (a) = a one-line italic WHY under each step's first line;
every substep opens with a verb and is its own check-off; time warp once per step unless the
substeps differ. The owner's own edits to steps 1-3 are the wording model.

* Check-offs are now the substep lines themselves. Count 31 -> 32: the only new one is **3b**
(steam dump AUTO, Dump SP 1020 psi), which has NO acceptance in the sim yet.
* MEASURED for 3b (PWR2 `hot\_zero\_power`, full stack, `measure\_stack.js`, 10 plant-min): dump
AUTO in pressure mode, steam pressure 1020 psi (7.03 MPa), dump 0 to 1.95 % open, Tavg 547.0 to
547.3 °F, SG level 65 %. NOT measured: the dump lineup on the chained route from Mode 5.
* First lines that carried HOW were cut to WHAT (5-8, 9-11, 13, 15, 16). Step 9's old first line,
"to the edge of criticality without going past it", contradicted 9b, which takes it critical.
* Step 13: "the turbine's startup trips" -> "the two startup trips". They are reactor trips
(IR HIGH FLUX, PR HIGH LOW SETPT), step 15/16.
* Step 9b's note became a list, one reading per line. No number changed.

* **Ported onto this rewording, 2026-09-25**: workbench's record (g) text changes (9b settled
  rate; step 10 "30 to 60 / under 15"; step 11 "15 to 25 / 5 to 7"; step 17 "the turbine leading
  and the rods following", which also removes the step 14 vs 17 contradiction). Workbench's
  record (g) itself lives on that lane and lands at the merge.
* 3b's "Dump SP" -> "DUMP SETPOINT": the board draws "DUMP" / "SETPOINT" beside box
  `ims31tq7mgc` (bring-down agent, read off the board source). Highlight ids: press `SG Feed AUTO`,
  `imrppqg6mcc`; watch SG Level, `imrr1gwi93j` (SG Pressure), `ims31tq7mgc`.
* Step 2 note: "several plant-hours" -> about 1½ (pool MEASURED 88.4 plant-min, 917.6 -> 718.7
  ppm on the chained route; the preset boots at 718.9 ppm, already in band).
* Chained-route dump, PARTLY measured (seed 42, heatup replay stopped at 7834 s, Tavg 309.4 degF):
  AUTO, pressure mode, setpoint 1019.6 psi (7.03 MPa). No later heatup step commands the dump.

### Bring-down record — 2026-09-25 (i), develop lane: the reworded steps 1-17 in the sim

*Every step's first line, italic WHY (new pool field `aim`, drawn under the first line and above
the substeps), substeps, warps, Notes and Background are in `ui/manual_procedures.js`
`pwr_startup`. 32 check-offs. Shortened, not waived — where the sim could not take a line as
written, this is what it does instead:*

* **1c "RCP FLOW reads ON".** The RCP FLOW tile prints a percentage, not the word ON. Graded on
  that tile (the RCS flow channel) at 90 % or more, the low-flow trip setpoint; its done-when reads
  "RCP FLOW 90 % or more: the pumps are running". MEASURED 100.2 % (preset), 100.5 % (chained).
* **1d "STARTUP RATE reads 0.00 DPM"** is graded on −0.02 to +0.02 (the heatup's last step uses
  the same band), not on the tile's "0.00" band. MEASURED after the chained arrival: the reading
  swings −0.014 to +0.015 and is inside the "0.00" band on only 476 of 600 samples, so the strict
  band would flicker. A tick-once latch was tried and rejected: the gate's replay reads this step
  once (+0.02), and giving it ticks shifted the rest of the leg's replay enough to redden four
  later checks.
* **2a / 2b** grade the BORON card's ON lamp and target box (new read-only params
  `boron_auto_on`, `boron_target_ppm`, off the channel the board draws them from). Step 2 is
  ordered: ON, then the target, then the wash, because pressing ON after the target cancels the
  dose. Target band 718.5-719.5 ppm (the box draws whole ppm). "ON" glows through a new board
  label, `Boron ON`.
* **3b** grades the STEAM DUMP AUTO lamp and DUMP SETPOINT in the whole-psi band of 1020
  (1019.5-1020.5 psi). MEASURED at the chained arrival (`run_walkthrough_routes` pwr_heatup,
  typical and pressure_sp_high routes, seed 42): AUTO, pressure mode, setpoint 1019.6 psi (7.03
  MPa) flat for 600 s, dump 0.8-1.3 % open, Tavg 547.3 °F. Same constant on the preset.
* **14b, 17b: "MW" is "MWe"** in the sim (style rule N6).
* **9b's Note** is one reading per line, each opened with "•" (the card draws text, not markdown).
* **A warp shared by every substep draws once**, after the substeps and before the Note (steps 1,
  2, 3, 8, 10, 12, 17); a substep's own warp now draws ABOVE its Note, as the file orders them.

### Carried from workbench — 2026-09-25 (j), develop lane: the 8b sentence

*OWNER, 2026-09-24: selected "Accept" on the agent-drafted rewrites, which named "one added
sentence in startup 8b".* The sentence, "The rate step 9 asks for shows a little further out:
measured, anywhere from 2 steps short of the prediction to 3 past it.", was in workbench
47a9791c and was lost when develop's bring-down (i) was taken in the workbench merge; re-added to
8b's note here and in the pool. MEASURED by workbench (`run_walkthrough_routes` typical route,
seeds 1-10): 9b ticked at the prediction +0, -2, +3, +3, -1, -1, +1, -1, 0, +2 steps.

### Definitions — 2026-09-25 (k), develop lane: layman pass 5 S-2/S-3

*OWNER RULING, 2026-09-25: "A" — add plain definitions where each term is first used.* Step 1
note defines DPM; 9b's note defines PERIOD; step 10's note says three decades is a thousandfold;
step 16's note expands PR and LOW SETPT. Built pool, before: PERIOD, DPM, "decades" and PR
defined nowhere (`Diagnostic/CHECKLIST_PLAYTEST_2026-09-25_LAYMAN.md`).

### 9b speed — 2026-09-25 (l), develop lane: layman pass 5 S-1

The "speed the wait, not the action" hold (`cklActionPending`, ui/app.js) is per STEP: 9a's hold
spent step 9's `cmd_seen` (rod family), so 9b opened on its 10× before the first tap (reviewer:
~13 plant-minutes). 9b's head now authors `act_first: true`; the instructor reports the head that
was active when a rod-family press landed (`cmd_head`), and auto holds 1× until it names 9b.
MEASURED in `verify_flags_ui` on the real leg (service-driven): 9b on entry 10× before, 1× after;
10× 2 s after the first tap. No other startup head has the shape (5-7 open on the first rod press
of the step; 5b-8b are Plot point, a different family, at 1×; 11 is `wait_first`; 14b's
`set_load_target` is unseen until pressed).

### Layman pass 5 text fixes — 2026-09-25 (m), develop lane: S-8/S-9/S-11/S-12

*OWNER RULING, 2026-09-25: "A".* 1c now asks "RCP FLOW reads about 100 %" (the tile prints a
percent, never ON; grading unchanged at 89.5 % or more). The completion outcome says the two
startup trips are "blocked", matching the panel's BLOCKED (was "switched off"; the one pool
occurrence in this leg). Step 1's Note adds that the Turbine Trip / Low Steam Demand alarm is
expected with the turbine off line — MEASURED, `measure_stack --plant=pwr2 --ic=hot_zero_power`:
`steam_demand_low` [inst] and `turbine_tripped` true at 0, 6 and 12 s. S-12 (board OUTPUT prints
"MW") NOT changed: the unit is `unit: "MW"` on `imrppeh5hkb` in the imported design export
`ui/diagram/board/pwr_board_data.js` (LOAD input `imro8rmka2y` carries the same), and the
2026-09-24 "use the board's" ruling is exempted in `run_style` N6 against it.

### MW restored — 2026-09-25 (n), develop lane: steps 14 and 17 say the board's "MW"

*OWNER RULING, 2026-09-24: "'MWe' vs the board's 'MW' (use the board's)"* (selections from
"Take all", recorded at `run_style` `bare_megawatt`). Bring-down (i) turned 14b/17b and step 14's
target to "MWe" on the belief that N6 forced it; it does not — the exemption covers step 14's
target by exact phrase and `scanSteps` never reads `accs`. The layman pass 5 then saw "MWe" in
the text against "MW" on the tile (S-9). Pool restored to the step file's "MW"; nothing else
changed.

### Style fixes — 2026-09-25 (workbench-f): two substep notes the W12 scan now reaches

`run_style` W12 (vague quantifiers) did not read `accs[].note`; it does now, and two of this leg's
notes failed it. Minimal rewording, nothing else changed:
- 13a: "Power passes 5 % a few minutes after the rods stop" → "about a plant-minute after". MEASURED
  on the route gate (seed 42): step 13 takes 2.7 plant-min on the typical, pass-3 and chained
  routes, of which the 13-step SLOW pull is about 1.7 (8 plant-s a step, INHERITED from 9a's note).
- 15a: "Do this as soon as REACTOR POWER is above 9½ %" → "Do this the moment REACTOR POWER is
  above 9½ %".

### 13a made unambiguous — 2026-09-25 (workbench-f, second pass, at develop's request)

"about a plant-minute after the rods stop" → "about a plant-minute after you release WITHDRAW".
The split: step 13 takes 2.7 plant-min on the typical, pass-3 and chained routes (MEASURED, route
gate seed 42); the 13-step SLOW pull is 13 / (8 steps a plant-minute) = 97.5 plant-s, 1.6 min
(`ROD_SPEEDS.slow`, pwr2_engine.js); so power passes 5 % about 1.1 plant-min after release. The
sentence describes the time after release, not the whole step. The 13a and 15a edits were already
in this file (record above), word for word with the pool (script compare, 0 mismatches).

### Consistency batch — 2026-09-25 (o), develop lane

*OWNER, 2026-09-25: selected "Take all defaults" on the workbench's cross-leg consistency batch
(relayed by the workbench session).* 2a now reads like cooldown 1a ("Check ON is lit … If ON is
not lit, press ON."; no BORON STATUS word, since the dilution status was not measured here);
14b's check-off label says the tile's name, "OUTPUT above 8 MW". Grading unchanged.

### Workbench layman pass 5 — 2026-09-25 (p), develop lane

Verified by the workbench (route gate chain, seed 42; #653 comment 5839874334). (1) "reads high,
never low" is REFUTED: prediction 209 vs critical 210 on the gate route, 207 vs 210 on the layman's;
step 9's why line and 8b's note now say "within about three steps" (measured -2 to +3). (2) The layman's step 5 stall was the
dilution tail (BORON 749 ppm, still diluting): 5b's note says so. (4) 5a/6a/7a held at 1x until the
pull, as designed (the step's `cmd` is `rod_nudge`); the warp line now says 5x arrives by itself once
the rods move. (3), step 7's window 180-205 containing step 8's 195-205, is put to the owner.

### Step 7 window — 2026-09-25 (q), develop lane

*OWNER RULING, 2026-09-25: "A"* — step 7's window 180 to 205 becomes **180 to 194**, so it no longer
contains step 8's 195 to 205 (workbench pass 5, finding 3). MEASURED (`measure_stack`, pwr2
`hot_zero_power`, one pull, 12 plant-min settle): SOURCE RANGE 2,864 cps at bank 180 (under the
3.0e3 check-off) and 5,747 at 194, so the check-off is met from about 182 up. Grading unchanged;
`run_walkthrough_routes` step 7 `top` 205 -> 194.

### 9b's wait — 2026-09-26 (r), develop lane

Workbench layman pass 6 S-3 (route gate, seed 42; #653 comment 5843888039): 9b said "wait about
five plant-minutes" while its own note says about ten, and the check-off needs the rods still
300 s plus a STARTUP RATE steady over 240 s (settles 7 to 12 min after the last rod motion,
record (g)). A player reading every 5 minutes went 206 -> 210 in 5 reads, 26.5 plant-min; the
layman took 68 min and 6 taps, ending 3 past the prediction. The action line now says ten, as the
note does. Grading unchanged.

### 5a at the top of its window — 2026-09-26 (s), develop lane

Workbench layman pass 7 S-2 (#653 comment 5845240644): step 2 ticks at 759 ppm with the dilution
still running, so a player can reach bank 100 with SOURCE RANGE at 6.1e2 to 7.0e2 and sit there
(the layman: about 5 plant-min). 5a's note now says to stop at 100 and let the dilution finish.
Step 2's 679-759 ppm band is the owner's number and is unchanged.

### Step 2's band — 2026-09-26 (t), develop lane

*OWNER RULING, 2026-09-26: "B"* — 2c's band 679-759 ppm becomes **709-729 ppm** (graded 719 ±
10.49, the whole-ppm tile's edges), so step 5 starts after the dilution rather than 40 ppm into
its tail. MEASURED (`run_walkthrough_routes` chain, seed 42): step 2 now 93.0 plant-min on the
chained plant (the note's "about 1½ plant-hours" holds); step 5 clears at bank 80, SOURCE RANGE
713 cps, 2.2 plant-min; step 7 stops at bank 182. Route gate 128/0/128. The 5a/5b dilution notes
(records p, s) stay: a 10 ppm tail can still show.

### #807 review fixes — 2026-09-26 (807int), develop lane

Record: `Diagnostic/TUNING_LOG.md` 2026-09-26-develop-e.
- **2d added: "Wait for BORON STATUS to read HOLD."** The board word reads MIXING while ≥ 1 ppm of a
  finished dose is still in the VCT / charging line. Chained (seed 42): step 2 103.0 → 124.0
  plant-min; the approach then starts on settled boron (step 9 prediction 213 → 211, criticality at
  213 both). From the Hot Standby preset nothing is in transit and 2d reads HOLD on arrival. Note
  re-stated: "about 2 plant-hours … about 1¾ to reach 729 ppm, then about 20 plant-minutes of MIXING".
- **9b note: "Expect about 6 to 8 taps from 3 short, so 35 to 45 plant-minutes."** Measured,
  `run_walkthrough_routes` typical routes: 206 → 213 (7 taps), 207 → 213 (6), chained 208 → 213 (5).
- SPEED PROVENANCE: 5a/6a/7a row superseded by the owner's #807 item 9 (10×).

### #807 items 8-10 — 2026-09-26 (807b), develop lane

Owner playtest of 1.8.0-rc6. Full record and every number: `Diagnostic/TUNING_LOG.md`
2026-09-26-develop-d.
- **5a window 80-100 → 90-110** (item 8, "It barely hit 7.0e2 cps at 100 steps"). SOURCE RANGE at
  719 ppm: 724 at 80, 772 at 90, 830 at 100, 899 at 110; at 729 ppm 712 at 100, 763 at 110. The 5a
  note's "reaches 100" became "reaches 110". Route gate `#5` to 90, top 110.
- **Steps 5-7 at 10× for both substeps** (item 9, "steps 5, 6 7 should be at 10x"): one step-level
  "Suggested time warp" line each, replacing the 5× / 1× substep lines and the 2026-09-24 (f) 7a
  5× selection. 7a's note adds "under 2 seconds of holding at 10×" (14 steps at 48 a plant-minute).
- **9b: one target** (item 10). Action "Tap WITHDRAW one step, wait five plant-minutes, and read
  STARTUP RATE. Repeat until it reads +0.15 or more."; the seven-bullet note cut to three
  sentences; graded `>=` 0.145 (latches) behind the hidden 300 s rods-still row; the hidden
  `steady` row removed. Why the old check went dark: record in the TUNING_LOG entry.
- Notes re-stated on the new route (three seeds): 8 "3 to 4 steps past the predicted position";
  10 "after the +0.15 of step 9 that takes about 2 to 6 plant-minutes"; 11 "about 6 to 7
  plant-minutes".
- **Not changed, awaiting the owner:** an IR hand-over step (item 10's question) and starting the
  climb to 5 % from the startup rate (item 11) — measurements in the TUNING_LOG entry.

### #807 item 11, count is the target, 1/M clear — 2026-09-26 (807f), develop lane

Record and every number: `Diagnostic/TUNING_LOG.md` 2026-09-26-develop-f.
- **Steps 5-8: the SOURCE RANGE count is the target.** OWNER, 2026-09-26, workbench session, verbatim:
  "What will be off in the current walkthrough is the rod position windows. These windows would be off
  if the user has the wrong boron concentration too so we may want to think giving explicit windows or
  clarify what those windows are for." Then he SELECTED "Guide, count is the target (Recommended)"
  (option text: "The SOURCE RANGE count is the target. The window becomes 'about where this lands on a
  fresh core at 719 ppm'. One line explains it shifts with boron and recent power. If the count is
  short at the window top, keep tapping one step at a time and let the rate settle. The safety limit
  stays the 1/M prediction minus 3, which tracks the real core."). A selection, relayed via the
  workbench session; he confirmed the relay in the develop session. **Supersedes the 2026-09-24 (f)
  "Rod window leads" selection.** The window numbers in the notes are re-measured on the count-led
  route (four seeds + chain): 77-79 / 153-154 / 191-192 / 205, so 5a's "90 to 110" became "75 to 80";
  the tops (110 / 175 / 194 / 205) stay as the point to switch to single taps. The count rows grade a
  30 s trailing mean (`mean_s: 30`) — the tile's noise is 4.5 %, and five raw readings latched 5a with
  the count settled at 672 cps.
- **Steps 12-13: from the point of adding heat to 5 % in 2-step pulls** (#807 item 11; the owner asked,
  the coordinator recommended yes). DECLARED DEPARTURE, sourced: NRC HRTD Westinghouse Technology
  manual ch. 19, ML11223A342 p. 19-8: "the control rods are positioned to increase power to the point
  of adding heat, approximately one percent power as indicated on the power range instruments, and then
  to stabilize power at about two percent", because "the motor-driven (nonsafety-grade) auxiliary
  feedwater pump can supply only about two percent of rated feed flow" while the main feed pump is
  started. This walkthrough has no feed-pump work at that point (SG FEED is in AUTO from step 3), so the
  2 % hold is dropped; the point of adding heat (~1 %) stays as the cue. Source copy: RD_backshop
  `inbox/sources/ML11223A342.txt`.
- **The 1/M plot clears when this walkthrough starts** (layman pass 8 S-1): procedure flag `clear_1m`.
  No text change — the panel prints "new startup walkthrough — plot cleared".

### Review fixes — 2026-09-26 (807g, #807 read-only review items 1-3)

- **5a-8a notes: the check-off waits for the count to STAY at the target.** The rows grade a 30 s mean,
  and a player who lets go at the first flicker saw the tile touch 7.0e2 while the step stayed dark. Each
  note now says so and gives the way on: tap one step and wait half a plant-minute (5, 6), or tap and let
  STARTUP RATE settle (7, 8). MEASURED, route `flicker_release_5` (let go at bank 69, 660 cps): 5 taps,
  ticks at bank 74 on a 695 cps mean, 4.8 plant-min in the step (was 12.1 on the old unguided hold-again).
- **Window tops are now the landing range** (the owner's "about where this lands ... short at the window
  top, keep tapping" selection): the fallback reads "short at 80 / 155 / 192 / 205", not 110 / 175 / 194.
  Typical route unchanged by it (lands 77 / 153 / 191 / 205 at seed 42, same as before).
- **13a: "Tap WITHDRAW twice (2 steps)", and the rate wait names its lag**: "STARTUP RATE rises for a
  while after the taps: wait for it to peak and fall back to +0.10 or less." Grading unchanged (`power_pct
  >= 5.05`); the route now pulls only after the rate has come off its post-tap peak. MEASURED, seed 42:
  identical to the old reader (5 pulls, 4.7 plant-min, peak STARTUP RATE 0.25 DPM), because at SLOW the
  rate is already over +0.10 by the time the rods stop — so the wording fixes the reading, not the route.

### Layman pass 14 + pass-13 review — 2026-09-28 (develop), #809

- **Brought down from the built pool** (this file had lagged pass 13): 5a "70 to 80"; 5b-8b "press 1/M
  PLOT, then Plot point"; 13b's HOLDING note; 16 split into 16a (wait) and 16b (press).
- **8: 5× while the rods move, then 10×** *(OWNER RULING, 2026-09-28, option D: "In step 8 5x while the
  rods move.")*. Field `moving_speed: 5`. MED is 0.8 steps a plant-second, so a hold let go half a
  wall-second after 205 lands at 209 at 10× and 207 at 5×. MEASURED, typical route seed 42, pull to:
  205 completes (step 8 7.0 plant-min); 207 completes (rho +0.3 pcm, step 8 13.1 plant-min); 208 and 209
  TRIP on SR HIGH FLUX inside step 8.
- **14a: "then wait one plant-minute while STARTUP RATE rises and falls back"** (S-1). The old "+0.10 or
  less" cue never fired for a player who waited out each pull (the tile peaked at +0.06 to +0.07; 3 pulls,
  16 plant-min). MEASURED on the new route: 4 pulls, 3.42 / 3.44 plant-min (typical / pass-3 base, seed
  42), 4.00 (seed 7); peak STARTUP RATE 0.17-0.18. Note now "about 4 pulls and 3 to 4 plant-minutes".
- **16a at 8.5 %, not 9.5 %** (review item 3). The "goes out again by itself between 8 and 9½ %" note
  predates the 2.0 s P-10 revoke confirmation (#752). MEASURED: blocked at 8.46-8.47 % on both routes
  and seed 7, still BLOCKED at every sample through 17 and 18. 16b gains one line on the SR HIGH FLUX
  row's release warning (S-5), which is standing and true at this power (run_pwr2_board pins it).
- **4a note: the window covers the upper right of the board, pause button included** (S-6).
- **5b-8b: the plot press waits for its cue** (S-3): `hl_when` STARTUP RATE under +0.035 keeps the 1/M PLOT
  / Plot point pulse dark until the tile reads +0.03. MEASURED before: the pulse lit 1.5 (7b) and 6 (8b)
  plant-minutes early, at +0.11 and +0.18. Display only, grading unchanged.

### Concise pass — 2026-10-02 (#819)

2026-10-02 (#819): concise pass, owner directive 2026-10-01 ("we dont need to hide the background. we just need to clean up the steps and subtext to be more streamlined and concise."). Words/step 237 -> 162 (4257 -> 2918 over 18 steps; step line through Background, HIGHLIGHTED lines excluded). No predicate, target, band, hold, command, highlight or step/substep count changed; the pool is brought down word for word (script compare). develop text carried in (pool wins): step 2 Background keeps the doubling pause and the "roughly triples: expected" reassurance (one sentence each); step 10 10b at 10× with its own warp line, "about 10 to 15 seconds", "12 to 14 steps"; step 17 Background "Above 8 %". Step 18 note removed (draft). Step 3 aim "must" -> "has to" (W16). Step 9 note keeps "about 2 plant-minutes after the rods start moving in the next step": run_walkthrough_routes reads that number off the note (no_sr_block, 1.5x it) and the draft's "into the next step" lost it.

### #824 — 2026-11-02 (exp/824): step 8 recovery sentence, step 12a overtaken, steps 8 and 12 brought to the pool

- **8a note, last sentence — AGENT-DRAFTED** *(OWNER RULING, 2026-11-02: "Yes to adding the recover step to step 8.")*: "If SOURCE RANGE passes 2.0e4, the rods went too far: press MED, insert to 202, then plot once STARTUP RATE climbs back to 0.00 or more." Read "recover step" as a recovery INSTRUCTION on step 8, not a new graded substep: a conditional check-off would strand the typical player, who never overshoots. **The band (corrected in critic round 1; the first draft had the direction backwards):** 10a stops at the prediction minus 3, so a HIGH prediction is the danger side (#748): the stop must sit at or below the first critical bank, prediction <= critical + 3 (band top set by the coordinator, critic round 2, 2026-11-03; step 10's aim says the rods stop short of the PREDICTION, and 10b pulls on past critical). A LOW one is the slow side, below the step's "never below" record. Inserting to 202 and plotting at once reads low (205 against 207), because the count is still falling; waiting for STARTUP RATE to climb back to 0.00 plots it on its way back up, as 8a's own point is. MEASURED (routes harness, seeds 42 / 7, let-go 5 / 6 / 7 / 10 steps past the 7.0e3 bank, recovery 30 / 60 / 120 plant-s after SOURCE RANGE first draws 2.0e4, a text reader and a player who plots on 8b's pulse): each run to step 10: 48 of 48 no trip; prediction 207 against a true critical 207 (seed 42) and 209 against 208 (seed 7), all in the band; the gate rides 10 past / 60 s on seed 42 to the end of the leg for both readers and completes; step 8 takes 7.9-17.0 plant-min (typical 4.1-5.5). The typical route reads 209 / 207 on seeds 42, 123 and 1 (+2) and 211 / 208 on seed 7 (+3, the band's top); gated on seeds 42 and 7. The cue never fires on the typical route (SOURCE RANGE peaks 13,949 / 13,221). NOT COVERED: 20 past, where SR HIGH FLUX trips 21 plant-s after the release. Without the sentence: 6 past trips on seed 7; 7 / 10 / 20 past trip 10.5 / 4.6 / 0.35 plant-min after the release. Rejected, measured: 185 / under 5.0e3 / "do 8a again" (the first draft: seed 7 210-212, one at +4, out of the band); 192 / under 5.5e3 or 6.0e3 (strands and -1). Gated: `run_walkthrough_routes` overshoot_8_recover (10 past, 60 s, plots on the pulse) reads the sentence off the card; `must_complete` and the two-sided `plot_band`.
- **8b's pulse (critic round 1).** The rate-only cue (`< 0.035`) latched when a recovery INSERT drove STARTUP RATE negative, and Plot point pulsed through the insert and after it (MEASURED on the first draft: plotting on it at 185 read 198 / 200 against 207 / 208, mid-insert 212 against 207). Now `hl_when` is STARTUP RATE 0 to +0.035, and ui/app.js gives no cue while any rod moves and takes the latch back on a move (the tile swings through +0.017 mid-insert). Both halves are needed: without the motion rule the new band still plots mid-insert (212); with the motion rule and the old band it plots on the falling count (198).
- **12a: row-level `overtaken` at REACTOR POWER 1.0 %** (a routine call, stated to the owner 2026-11-02). A player who stops short (+0.12, bank 211) saw REACTOR POWER reach 1.0 % with Continue dark and tripped on SG LO-LO at 62 plant-min (seed 7: 67). Graded at 12b's own render floor. MEASURED: the stop-short route now completes, 12a stood down at 36.8 plant-min into step 12 (seed 7), leg 79.9 / 80.5 plant-min (seeds 42 / 7); the typical route still ticks 12a on its own read at 5.9 plant-min (gated `own_row` 12/1).
- **Drift: this file was stale, the pool is what ships.** The #819 subtext cut (c29f20ab, 2026-10-03; OWNER RULING 2026-10-02: "i want to get rid of the subtext. check the step off not the subtext.") cut "Plotting before +0.03 puts the prediction too far out." and "Real crews climb gently here, between +0.1 and +0.2." from the pool only; the 2026-10-15 cycle-pass edits (52dd2377, 38558766) changed 8a/8b in the pool only. Steps 8 and 12 now match the pool word for word. NOT DONE: 17 other pool strings in steps 2-17 still differ from this file (same cause); nothing was added back to the pool.

### Owner in-sim reports — 2026-11-06 (develop-a, scratch exp/rpt1105wt): 11b inserts to the 1/M critical point, 12a "holds above +0.15"

The owner's reports of 2026-11-05 (mw3hghrs, mw3hnwr6, mw3hpst7), verbatim: "walkthrough startup part 2 step 11b should suggest to lower steps to the critical point indicated on the 1/m startup plot instead of suggesting about 12 steps. this is much more accurate."; "walktrhough startup part 2 step 11b should say "Insert the CONTROL RODS until STARTUP RATE holds between -0.02 and +0.02; this will be near the critical point indicated on the 1/m Startup Plot."; "walkthrough startup part 2 step 12a should say "...and stop when it holds above +0.15.""

- **11b** leads with his sentence (minus signs, and "1/M Startup Plot", the window's own title). With a prediction printed the card writes the number in (`ask_1m` + the new display-only `show_1m`: the grade is unchanged, STARTUP RATE −0.02 to +0.02 with the rods still two plant-minutes): "...near the critical point indicated on the 1/M Startup Plot. Press MED, hold INSERT to step 209. Then above +0.02 tap INSERT; below −0.02, WITHDRAW." (40 words, the owner-format ask cap; the read timing moved to the note). No prediction (Clear pressed): the plain ask keeps "about 12 steps", since the plot has no point to indicate.
- **MEASURED, the gap (run_walkthrough_routes, every pwr_startup route, seed 42 unless named; prediction minus the bank 11b ticks on).** On the old 12-step count: +2 on typical, base and 12 of the 18 mistake routes that reach 11b with a prediction (209 vs 207); +3 on typical_seed7 (211 vs 208), flicker_release_5 and rewind_mid_10; +5 on plot_early (212 vs 207); −1 on both overshoot_8_recover routes (207 vs 208). "Near" holds everywhere (largest +5). The plot reads HIGH (its safe side), so the trims stay in the text.
- **MEASURED, the new route (insert to the printed number, then the two-minute reads).** Typical: 219 → 209, reads +0.063 / +0.038 / +0.015, two INSERT taps, 11b ticks at 207 after 6.9 plant-min (2.7 on the old count), INTER RANGE 1.4e-8 A (was 8.7e-9). Base 6.9 min, 1.2e-8 A. Seed 7: 220 → 211, three taps, 208, 9.0 min, 1.9e-8 A. plot_early: 212, five taps, 13.4 min, 5.4e-8 A. overshoot_8_recover: 207, no tap, 2.6 min. The note now says the rods usually end two or three steps below the number and INTER RANGE levels between 1.0e-8 and 2.0e-8 A. Routes: `level_short_11` re-aimed (stops 2 short of the number: 211, four taps, 11.0 min, 2.8e-8 A) and `level_past_11` added (3 past it: 206, settles −0.019, 2.8 min).
- **12a** "stop when it reads +0.15 or more" → "stop when it holds above +0.15". The grade stays `>=` 0.145 with the rods still a plant-minute — the floor of the tile's drawn "+0.15" (#749) — so a tile reading exactly +0.15 for the minute ticks the row although "above" literally excludes it; the check-off resolves it.
