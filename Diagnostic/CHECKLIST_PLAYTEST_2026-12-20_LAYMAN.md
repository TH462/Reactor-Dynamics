> **Record, not policy.** Layman pass, 2026-12-20, Startup Part 1 (pwr_heatup) and Shutdown Part 3 (pwr_cooldown) on develop 422a6817 (Alpha 1.11.3-rc11), headless Chromium 1600x1000. 2 of 2 legs completed first time, 14 of 14 steps each, Continue lit on every step. Stuck points: S-1 cooldown 11c spray cut-off tight at 60x (narrowed: early is the risk, 45 down to 40 °F is safe); S-2 Mode 5 with the shutdown bank out (confirmed, wording only: Mode 5 is temperature and boron); S-3 Condenser Hotwell Level High unexplained (confirmed); S-4 heatup 10a 'rise' not seen (narrowed: the tile opens step 10 at 137.4 °F and does climb); S-5 cooldown 2 relief alarm missing (narrowed: in and out in 26.5 s, before Continue lit); S-6 600x 'watch' steps too fast (narrowed: cooldown 4 is 20.4 s of wall and the chart keeps it; refuted that the TRIP BLOCKS flash can be missed: it latches until the panel is opened). Also confirmed: the heatup 8c -> 8d clock drop to 1x printed no cause (code read: no branch for a drop on an unmet step), and Main Menu's 'step 13, saved just now' after the leg finished at step 14 (the autosave runs every 30 s of wall and on pagehide only). Every S-n carries its **Measured:** and **Verdict:** lines from the verification pass (routes harness and probes, seed 42). Fixes: lane/lay1220, `Diagnostic/TUNING_LOG.md` 2026-12-20-develop-a.

# Layman playthrough — develop 422a6817 (Alpha 1.11.3-rc11)

Persona: intelligent layman, knows pumps and valves. Learned only from the walkthrough card and the board.
Driven headless at 1600x1000. Screenshots: /private/tmp/claude-502/s/491163302323/scratchpad/lay1220/shots/ (names cited below). No page errors logged.

## 1. Outcome

| Leg | Result | Steps completed | The one thing that mattered |
|---|---|---|---|
| pwr_heatup (Startup Part 1) | Finished, Complete card shown | 14 / 14 | The step 9 location hint ("just above the ACCUMULATORS tile, left of ECCS INJ FLOW") is the only way to find the unlabelled accumulator valve symbol. With it, I found it on the first try. |
| pwr_cooldown (Shutdown Part 3) | Finished, Complete card shown | 14 / 14 | Step 11's spray cut-off, "when SUBCOOLING MARGIN reads below 45 °F", is the one timed action. At the suggested 60× the margin fell from 47 to 43 °F between two looks about 0.7 s of wall time apart. I pressed OFF at 43 °F and it was accepted. |

I never had to do anything the text did not say. Continue lit on every step. No step got stuck.

## 2. Stuck points, ranked

Nothing blocked progress. Below are the places where a real layman could stumble or lose trust, most severe first.

**S-1 — Cooldown step 11c: the timed spray cut-off is tight at the suggested speed.**
- Text: "When SUBCOOLING MARGIN reads below 45 °F, press OFF under SPRAY on the PRESSURIZER (PZR) card." with "Suggested time warp: 60×: at 600× the margin can fall 10 °F between two glances." and "Shut the spray much earlier than 45 °F and pressure climbs back over the RHR limit."
- What I did: HX SPLIT 8, then 60×. I read the board about every 0.7 s. The margin went 93 → 59 °F in 9 s of wall time, then 47 → 43 °F between two reads. I pressed OFF at 43 °F (T+04:48:20; PRIMARY PRESSURE 142 psi, COOLDOWN RATE −84 °F/hr). All three items ticked.
- What would have unstuck me: say how late is too late (for example "anywhere from 45 to 40 °F is fine"), or suggest 10× for the final approach. A human glancing every 2–3 s at 60× sees 10 °F or more go by.

**Measured:** routes-harness probe, seed 42, OFF pressed at set margins: 50 °F (5 °F early) -> PRIMARY PRESSURE 416 psia (2.87 MPa), over the 400 psia RHR limit, LTOP lifts, the leg strands at 11b; 45 down to 40 °F -> harmless, 334 psia at 40 °F; 35 °F -> the vessel head flashes, PRESSURIZER LEVEL 27.7 -> 47.2 % and the level deviation alarm; 30 °F -> Low Subcooling Margin as well. Near 45 °F the margin falls about 1.5-2 °F a plant-minute, so the 45-40 °F window is about 3 plant-minutes: 3 s of wall at 60x.

**Verdict:** narrowed — the tight window is real, but late is not the danger the reviewer feared (down to 40 °F is safe); early is. Fixed: 11c says 'Anywhere from 45 down to 40 °F is fine; never before 45 °F' and runs at 10x (about 18 s of wall for the window); 11b says 5 °F early is enough to go over the RHR limit.

**S-2 — Cooldown step 13 says Mode 5, Cold Shutdown while the shutdown bank is still fully withdrawn.**
- Text: "Confirm the plant is in Mode 5, Cold Shutdown." All checks ticked. Then step 14b: "If SHUTDOWN ROD POSITION already reads 0 of 627, the bank is in. Otherwise press FAST … click INSERT under SHUTDOWN once".
- What I did: SHUTDOWN ROD POSITION read 627 of 627 at step 14, so the bank had been out the whole cooldown. I inserted it as told. Heatup step 1d had taught me that cold shutdown means both banks read 0.
- What would have unstuck me: one line at step 13 or 14 saying the shutdown bank is still out on purpose and goes in now. Otherwise a layman thinks they missed a step.

**Measured:** wording only. Ginna TS Bases (ML20339A221 l.14058): 'MODE 5 (≤ 200ºF)'; NUREG-1431 Bases (ML12100A228 l.7378): 'only the shutdown banks may be withdrawn in MODE 3, 4, or 5'. Step 14 inserts the bank on every route.

**Verdict:** confirmed (a wording gap, not a plant defect). Fixed: step 13's note says the bank can still read 627 and why.

**S-3 — An alarm that no step explains: "Condenser Hotwell Level High".**
- It came in at T+02:09:18 during cooldown step 4 ("Cool the plant on the steam dump …") and stayed. Step 4 lists only "Low Coolant Temperature and Shutdown Cooling Not In Service come in: expected."
- What I did: ignored it. Nothing on the card mentions it.
- What would have unstuck me: add it to step 4's expected-alarm line, or say what to do about it.

**Measured:** routes harness, typical, seed 42: hotwell 52.4 -> 58.40 % 71.6 plant-min into step 4 (Tavg 476 °F), peak 60.18 %, 58.334 % at the leg's end against the 58.33 % setpoint; it never clears. The dump's steam condenses into the hotwell while aux feed draws the storage tank 75.6 -> 61.8 %; the reject then returns the excess and parks the level on the setpoint.

**Verdict:** confirmed. Fixed: 4c's note names it and says why; the tile carries the step tag (`predicts_alarms`). The alarm setpoint equals the reject start (both 58.33 %, WTSM ratios UNVERIFIED for Ginna): logged in TUNING_LOG as a candidate, not changed.

**S-4 — Heatup step 10a describes a rise I never saw.**
- Text: "Watch SUBCOOLING MARGIN rise to its 149 °F top, then start to fall."
- What I did: nothing; it ticked. SUBCOOLING MARGIN already read 149 °F when the leg loaded (shot 02_heatup_start), so there was no rise to watch.
- What would have unstuck me: "SUBCOOLING MARGIN sits at its 149 °F top, then starts to fall."

**Measured:** routes harness, typical, seed 42: 149.4 °F is the tile's limit (instrument range -28..83 °C). The reviewer's 149 was at the leg's load; step 10 opens at 137.4 °F, reaches the top about 24 plant-min in, sits there about 73 plant-min (the true margin peaks 174 °F), then falls to 72 °F at 542 °F.

**Verdict:** narrowed — the rise happens, but it starts below the top. Fixed: 10a says it climbs to 149 °F, the top of its scale, sits there, then falls.

**S-5 — Cooldown step 2's expected alarm was not in the list when I looked.**
- Text: "Pressure Relief Valve Open and Pressurizer Pressure Low come in: expected."
- What I did: when Continue lit (30 s at 1×), the list showed only Pressurizer Pressure Low and Turbine Trip / Low Steam Demand. "Pressure Relief Valve Open" did come in at step 5, where step 5 says it comes "again".
- What would have unstuck me: "may come in briefly". As written, "again" at step 5 refers to an alarm I never saw.

**Measured:** routes harness, seed 42: step 2's relief valve open 25.6 plant-s; the alarm clears 26.5 s after it came in; the row is met 2.2 s later, before the reviewer's 30 s look. Step 5: valve open 9.2 s, alarm 10.2 s (the card said 'about five').

**Verdict:** narrowed — the alarm comes, and is gone before Continue lights. Fixed: step 2 says it clears about 25 plant-seconds later; step 5 says about ten plant-seconds.

**S-6 — The time-warp steps are so fast that the "watch" instructions cannot be watched.**
- Cooldown step 4c: "Watch SG PRESS and AVG COOLANT TEMPERATURE fall together, on the tiles and the chart". About 3.3 plant-hours went by in 24 s of wall time at 600×.
- Heatup step 13: "Near 1985 psi TRIP BLOCKS flashes amber … Open it to read why." The whole climb took 3 s at 600× and I never saw the flash.
- Not blocking, but the teaching moment is gone in a blink. Suggest a lower speed where the step wants you to look at something.

**Measured:** cooldown 4 is 203.6 plant-min = 20.4 s of wall at 600x; the 4 h chart window holds the whole fall. TRIP BLOCKS: the cue is latched (`tbUnacked`, CSS `bdMsgFlash` 1 s infinite) until the panel is opened; the blocks are released at 1984.5 psia (13.68 MPa) true, 12 plant-min into heatup step 13.

**Verdict:** narrowed (cooldown 4) / refuted (the flash cannot be missed: it keeps flashing). Fixed: 4c's speed line says 'about 20 seconds; the chart keeps the whole fall'; 13d says TRIP BLOCKS flashes until you open it, and names the ROD CONTROL card.

## 3. Per-step log

Wall times are from my polling. Plant clock in T+. "Pre-satisfied" means Continue was already lit when the step appeared.

### pwr_heatup — Startup Part 1

| Step | First sentence | What I did | Time to satisfy | Continue | Notes / shots |
|---|---|---|---|---|---|
| 1 | "Start the reactor coolant pumps." | ON beside RCP FLOW | 12 s at 1× | lit | Clock was already running. 02, 03 |
| 2 | "Withdraw the shutdown bank all the way out." | FAST, WITHDRAW under SHUTDOWN once, 60× | 9 s (T+00:09:14) | lit | Clock dropped to 1×: "Step done — the walkthrough set the speed back to 1×." 05, 05b |
| 3 | "Confirm the turbine is tripped." | nothing | pre-satisfied | lit | 06 |
| 4 | "Put auxiliary feed in AUTO to hold steam generator level." | AUTO on AUX FEED WATER | 2 s | lit | Card header read HOLDING. 08, 10 |
| 5 | "Confirm the steam dump is closed." | nothing | pre-satisfied | lit | 09 |
| 6 | "Open letdown before the pressure climb shuts the residual heat removal (RHR) path." | OPEN on LETDOWN | 2 s | lit | 11 |
| 7 | "Put pressurizer spray in service before the heaters start the climb." | AUTO under SPRAY | 2 s | lit | 12 |
| 8 | "Heat to 330 °F on the pumps, then raise PRIMARY PRESSURE to the 665 psi accumulator window on the heaters." | 8a/8b pre-satisfied. Waited for 8c. 8d: AUTO under HEATER. 8e: pressed 600× | 8c in 8 s (T+02:38:06, Tavg 330, 349 psi). 8e in 3 s (T+03:04:14, 665 psi) | lit | On arrival: "The walkthrough set the speed to 600×." After 8c the clock DROPPED TO 1× AND #warpInfo WAS BLANK (no cause named). After 8e: "Held at real time — the plant needs you here". 13, 14, 15 |
| 9 | "Open the accumulator valve while PRIMARY PRESSURE is inside its window." | Clicked the unlabelled valve symbol above ACCUMULATORS, found by the hint | instant | lit | The symbol has no label; the hint sentence is what found it. 16, 17, 18 |
| 10 | "Heat the plant to 542 °F on pump heat alone." | waited | 16 s (T+06:11:00, Tavg 542, 1706 psi) | lit | "The walkthrough set the speed to 600× — watch the chart.", then "Step done — the walkthrough set the speed back to 1×." See S-4. 19, 20 |
| 11 | "Confirm letdown still flows now that RHR has shut." | nothing | pre-satisfied | lit | 21 |
| 12 | "Hand SG PRESS to the steam dump to hold." | AUTO on STEAM DUMP | 2 s | lit | 22, 23 |
| 13 | "Bring PRIMARY PRESSURE up to normal operating pressure." | Typed 2235 + Enter in SET PZR PRESSURE, then 600× | 3 s (T+06:32:30, 2202 psi) | lit | Never saw TRIP BLOCKS flash (S-6). 23b, 24 |
| 14 | "Confirm Hot Standby: hot, at pressure, reactor shut down." | waited | about 25 s | lit | "The walkthrough set the speed to 10×." 14e showed "Watching it settle… 12 of 30 plant-seconds of readings". Closing text: "Plant at Mode 3, Hot Standby … Boron is still at the cold concentration near 938 ppm; the startup walkthrough begins by diluting it." Offered "Next: Startup Part 2 ▸". 25, 26, 26b |

### pwr_cooldown — Shutdown Part 3

Starting it from Main Menu brought up a confirm box: "This restarts the plant. Your current plant will be lost." with a [Restart plant] button. The Main Menu's top bar read "▶ Continue — Startup Part 1, step 13, saved just now", although Part 1 had just completed at step 14 (shot 27). The time-warp area showed a checked box, "Walkthrough sets time warp" (shot 28).

| Step | First sentence | What I did | Time to satisfy | Continue | Notes / shots |
|---|---|---|---|---|---|
| 1 | "Add the boron a cold core needs before any cooling starts." | Typed 938 + Enter in the BORON box, then 600× | 6 s (T+00:55:24) | lit | BORON STATUS read "BORATING 183→"; the "183→" is never explained. 28, 29, 29b |
| 2 | "Bring pressure under the point where the low-pressure protection can be blocked." | Typed 1900 + Enter in SET PZR PRESSURE, stayed at 1× | 30 s | lit | See S-5. 30, 31 |
| 3 | "Block the protection that would read the cooldown as a leak." | TRIP BLOCKS, then BLOCK on PZR PRESS LO-LO, BLOCK on SI REACTOR TRIP, STOP on ECCS | 4 s | lit | The panel is dense with jargon ("P-11 PERMISSIVE", "2 AVAILABLE TO BLOCK NOW · 3 WAITING ON ITS PERMISSIVE"), but the two named rows had the only lit BLOCK buttons. 32, 33, 34, 34b |
| 4 | "Cool the plant on the steam dump to where residual heat removal (RHR) can take over." | Typed 120 + Enter in DUMP SETPOINT, then 600× | 24 s (T+04:18:15, Tavg 346, SG PRESS 127) | lit | "The walkthrough set the speed to 600× — watch the chart.", then "…set the speed back to 1×." The unexplained "Condenser Hotwell Level High" alarm came in during this step (S-3). 35, 36, 36b |
| 5 | "Take the pressure setpoint to the bottom of its range." | Typed 1700 + Enter | 12 s at 1× (1762 psi) | lit | Pressure Relief Valve Open came in as promised. 37, 38 |
| 6 | "Hand pressure control from the heaters to the spray." | OFF under HEATER; typed 50 + Enter in the spray box; MANUAL under SPRAY; 5× | 9 s (1597 psi) | lit | 6b ticked a moment after the click, not instantly. Clock dropped to 1×: "Held at real time — the plant needs you here". 39, 40, 40b |
| 7 | "Isolate the accumulators while pressure is inside their window." | Clicked the same valve symbol | instant | lit | 41, 42 |
| 8 | "Bring pressure under the RHR limit on the spray." | waited | 6 s (T+04:31:33, 411 psi) | lit | "The walkthrough set the speed to 60×." Highest PRESSURIZER LEVEL seen: 28 %. 42b, 43 |
| 9 | "Put RHR in service as the cooldown loop." | ALIGN; typed 7 + Enter in HX SPLIT (it had read 100 %) | 2 s | lit | 44, 45 |
| 10 | "Take the reactor coolant pumps off now that RHR is circulating." | OFF beside the RCP | 14 s | lit | 46, 47 |
| 11 | "Cool on RHR into Mode 5, inside the 100 °F per hour limit." | Typed 8 + Enter in HX SPLIT; 60×; SPRAY OFF at 43 °F; then waited | 11b/11c about 15 s. 11d within one 3 s read (T+06:41:32, Tavg 198) | lit | After 11c: "The walkthrough set the speed to 600×." No Cooldown Rate High alarm. See S-1. 47b, 48, 49 |
| 12 | "Shut the spray now that the plant is cold." | nothing | pre-satisfied | lit | 50 |
| 13 | "Confirm the plant is in Mode 5, Cold Shutdown." | nothing | pre-satisfied | lit | See S-2. 51 |
| 14 | "Leave the plant lined up for the next heatup." | FAST, INSERT under SHUTDOWN once, CLOSE on STEAM DUMP, typed 1020 + Enter in DUMP SETPOINT, 60× | 6 s (T+06:50:45) | lit | Closing text: "Mode 5, Cold Shutdown: … both rod banks in, the steam dump closed at 1020 psi." Offered "Next: Startup Part 1 ▸". 52, 53, 53b, 54 |

**Notices on the card other than step text:** only "Step done — press Continue." and "Watching it settle… 12 of 30 plant-seconds of readings". No coloured warning box appeared on either leg.

**Times the clock dropped to 1× by itself:**
- Heatup 2: named a cause.
- Heatup 8c: blank status line, no cause.
- Heatup 8e: "Held at real time — the plant needs you here".
- Heatup 10, 13, 14: named a cause.
- Cooldown 1, 4, 8, 11: named a cause.
- Cooldown 6: "Held at real time — the plant needs you here".

## 4. Words and numbers: walkthrough vs board

Every control name the text used was on the board under that exact wording: ON/OFF by RCP FLOW, FAST, WITHDRAW/INSERT under SHUTDOWN, TRIP, UNLOAD, AUX FEED WATER AUTO, HOLDING, STEAM DUMP CLOSE/AUTO, DUMP SETPOINT, LETDOWN OPEN, SPRAY/HEATER AUTO/MANUAL/OFF, HX SPLIT, ACCUMULATORS ISOLATED/100 %, SET PZR PRESSURE, ECCS AUTO/STOP, TRIP BLOCKS, PZR PRESS LO-LO, SI REACTOR TRIP, BLOCK, BORON STATUS, BORON CHEM, the 0-2500 ppm box, ALIGN, COOLDOWN RATE, STM PRESS. The gaps:

| Walkthrough says | Board shows |
|---|---|
| "the accumulator valve" | An unlabelled valve symbol. Only the hint sentence locates it. |
| "Watch SUBCOOLING MARGIN rise to its 149 °F top" | It already read 149 °F at the start of the leg. |
| "Pressure Relief Valve Open … come in: expected" (cooldown 2) | Not in the alarm list when Continue lit. |
| Nothing about "Condenser Hotwell Level High" | That alarm sat in the list from cooldown step 4 to the end. |
| "check BORON STATUS reads BORATING" | "BORATING 183→". The trailing number and arrow are never explained. |
| "Near 1985 psi TRIP BLOCKS flashes amber" | Not seen; 600× crossed it in under 3 s. |

## 5. What the text got right

- Location hints for unlabelled things ("above RCP FLOW", "just above the ACCUMULATORS tile, left of ECCS INJ FLOW") made every click findable on the first try.
- "type it … press Enter" is spelled out on every number box, so no entry failed to commit.
- "Click WITHDRAW only once; a second click stops the bank" warned off the obvious mistake.
- Expected alarms are listed by name before they arrive (heatup 8, 10; cooldown 4, 5), so the alarm pile was not alarming.
- The automatic speed changes always announce themselves on the status line, with one exception (heatup 8c).
- Each step's one-line "why" (for example "A brake goes in service before the climb it has to stop.") gives a layman a reason, not just an order.
- Cooldown 11 warns both ways: shut the spray too early and pressure climbs; at 600× you overshoot.
- The closing text of each leg says the end state in plain words and offers the next leg.
