# Lower power

**Walkthrough id: `pwr_lower_power`  ·  5 steps** (the trim step merged into step 2, #825, 2026-11-03)

> This is the LIVE step file: the sim's `pwr_lower_power` walkthrough was brought down to it on
> 2026-09-24 (the owner: "Adopt the format for the other walkthroughs."). Edit it freely — it is
> the step text, and it is what the sim is brought down to. The 2026-09-25 reword below was
> brought down the same day (see the Notes, bring-down record 2026-09-25).
>
> **The format** (OWNER RULING, 2026-09-24: "I like putting the why where you put it. i choose
> a."; the model is `02_mode3_to_mode1.md` steps 1–3). Line one of a step is WHAT the step
> accomplishes, never how. Directly under it, one italic line says WHY. Each lettered substep is
> HOW: it opens with a verb, and it is its own check-off, drawn `()`. **Suggested time warp**
> appears once per step, or under a substep only when the substeps differ. A Note follows the
> warp it belongs to. Background closes the step. Agent notes go at the END of the file, never
> between the steps.

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

> **2026-12-28, the way down in stages (owner: "we should change the default turbine rate to 2mw/min instead of 5").** Newer than the text below, which is the one-addition form. Each stage raises the boron
> target and lowers Load together: +25 and 75 MW (the first 25 in step 1), +25 and 50, +20 and 30, +15 and 15, all at Load rate 2; five taps when ΔREF leaves ±5.0 °F (±2.8 °C). MEASURED, full stack,
> 100 to 15 MW: typical player seeds 42 / 7 / 123: 55.5 / 53.9 / 54.2 plant-minutes, 20 / 25 / 25 taps, lowest pressure 2210 psi (15.24 MPa), no alarm, rods 586 to 591 at the end. The one addition at
> rate 2: 63 minutes, 49 taps, ΔREF −9 to +13 °F, SG pressure high; from a fresh climb 118 taps, −12 to +25 °F, four alarms. The rods alone: 180 taps.

---

1. Start adding boron before you lower the load.

*Lowering power strengthens the reaction. Boron holds it back but takes time to act, so it starts first.*

()1a. Set the boron target in the BORON card's box and press Enter: 680 ppm if BORON CHEM reads below 650. Otherwise, add 30 to the BORON CHEM reading.

Suggested time warp: 1×.

Background

Lowering power is the reverse of raising it. As the fuel and the water cool, the reaction gets stronger, so something has to hold it back. Boron does part of that, and the rods do the rest.

[HIGHLIGHTED: Boron Target (pulsing); Boron Status, Boron Concentration (steady)]


2. Lower the turbine's load and let the reactor follow it down.

*The reactor follows the turbine, so lower the load first and insert the rods second.*

()2a. Type 75 in LOAD, press Enter. While OUTPUT falls, check once a plant-minute: if AVG COOLANT TEMPERATURE reads 577 °F or more, tap INSERT 3 times.

Suggested time warp: 10×.

Note: At the turbine card's RATE of 5 MW/min, OUTPUT comes down in 5 plant-minutes (30 seconds at 10×) and the steam dump stays shut. A faster RATE makes the steam dump ready to open (its card reads ARMED), and step 5 resets it. INSERT is in the CONTROL column. The inserts keep AVG COOLANT TEMPERATURE under about 593 °F. You may see three alarms as OUTPUT nears 75 MW: Pressurizer Level Above Program, Pressurizer Level High and Coolant Temperature Above Program. The water is hot, so it takes up more room. This is normal, and they clear once the inserts cool the water.

()2b. Once OUTPUT reaches 75 MW, leave LOAD alone for 2 plant-minutes. Check once a plant-minute: if AVG COOLANT TEMPERATURE reads 577 °F or more, tap INSERT 3 times.

Suggested time warp: 10×.

()2c. Keep tapping INSERT 3 times each plant-minute until AVG COOLANT TEMPERATURE reads below 577 °F.

Suggested time warp: 10×.

Note: This takes about 20 to 30 taps in all, counting the ones made while OUTPUT was falling. If you insert faster, PRIMARY PRESSURE falls toward 1775 psi, where low pressure trips the reactor. You may see an alarm: Pressurizer Pressure Low. The water shrinks as it cools, so pressure falls. This is normal.

()2d. Check REACTOR POWER has followed down below 80 % and OUTPUT still reads about 75 MW.

Suggested time warp: 10×.

()2e. Check RATE on the turbine card still reads 5 MW/min or less, the rate this procedure uses, then press Continue promptly.

Note: If the load falls faster than 5 MW/min, the plant takes it for a lost load and makes the steam dump ready to open (Industry: C-7, the loss-of-load arming signal). The dump then opens and holds REACTOR POWER up while the coolant runs hot.

Suggested time warp: 10×.

Background

When the turbine draws less steam, less heat leaves the reactor water. The water warms, and warmer water lowers reactor power by itself. If you insert rods first, the reactor makes less heat than the turbine is still taking, and the plant cools too far.

[HIGHLIGHTED: Load Setpoint, Insert, Load Rate (pulsing); Turbine Load, Tavg, Reactor Power, Generator Output (steady)]


3. Lower the load to 50 MW, then insert rods to lower AVG COOLANT TEMPERATURE.

*Each stage is the same two moves: turbine first, rods second.*

()3a. Type 50 in LOAD, press Enter. While OUTPUT falls, check once a plant-minute: if AVG COOLANT TEMPERATURE reads 569 °F or more, tap INSERT 5 times.

Suggested time warp: 10×.

Note: OUTPUT comes down in 5 plant-minutes. The inserts keep AVG COOLANT TEMPERATURE under about 582 °F. You may see an alarm: Pressurizer Pressure Low. The water shrinks as it cools, so pressure falls. This is normal, and it clears by itself as PRIMARY PRESSURE recovers.

()3b. Once OUTPUT reaches 50 MW, leave LOAD alone for 2 plant-minutes. Check once a plant-minute: if AVG COOLANT TEMPERATURE reads 569 °F or more, tap INSERT 5 times.

Suggested time warp: 10×.

()3c. Keep tapping INSERT 5 times each plant-minute until AVG COOLANT TEMPERATURE reads below 569 °F.

Suggested time warp: 10×.

Note: If AVG COOLANT TEMPERATURE reads below 559 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.

()3d. Check REACTOR POWER has followed the load down below 70 %.

Suggested time warp: 10×.

Suggested time warp: 10×.

Background

STEAM GENERATOR LEVEL falls and recovers each time the load drops. That is normal, and SG FEED in AUTO handles it. COOLDOWN RATE (under the ECCS card) reads below zero for most of steps 3 to 5, down to about −95 °F/hr, because the inserts are cooling the water on purpose, from 580 °F toward about 550 °F. The end of step 5 brings it back near zero.

[HIGHLIGHTED: Load Setpoint, Insert, Load Rate (pulsing); Turbine Load, Tavg, Reactor Power (steady)]


4. Lower the load to 30 MW, then insert rods to lower AVG COOLANT TEMPERATURE.

*The band where AVG COOLANT TEMPERATURE reads green gets lower as the load falls, so the rods keep going in.*

()4a. Type 2 in RATE and 30 in LOAD, pressing Enter after each. While OUTPUT falls, check once a plant-minute: if AVG COOLANT TEMPERATURE reads 562 °F or more, tap INSERT 5 times.

Suggested time warp: 10×.

Note: At 2 MW/min, OUTPUT comes down in 10 plant-minutes. At low load the reactor is slower to follow the turbine. At 5 MW/min the coolant gets hot enough to light the steam generator pressure alarm (SG PRESS HI). The inserts keep AVG COOLANT TEMPERATURE under about 570 °F. You may see an alarm: Pressurizer Pressure Low. This is normal.

()4b. Once OUTPUT reaches 30 MW, leave LOAD alone for 2 plant-minutes. Check once a plant-minute: if AVG COOLANT TEMPERATURE reads 562 °F or more, tap INSERT 5 times.

Suggested time warp: 10×.

()4c. Keep tapping INSERT 5 times each plant-minute until AVG COOLANT TEMPERATURE reads below 562 °F.

Suggested time warp: 10×.

Note: If AVG COOLANT TEMPERATURE reads below 552 °F, leave the rods: the boron is still cooling the water, and the next load drop warms it.

()4d. Check REACTOR POWER has followed the load down below 45 %.

Suggested time warp: 10×.

()4e. Check RATE on the turbine card reads 2 MW/min or less.

Suggested time warp: 10×.

Background

The band is where AVG COOLANT TEMPERATURE belongs at the present load. It is about 5 °F either side of a target that falls from 580 °F at full load toward 547 °F at no load. Inside the band the tile's number reads green. If the plant stays hot at low load, the extra heat goes to the condenser through the steam dump. PRESSURIZER LEVEL falls too, from about 60 % at full load to about 30 % by the end of step 5, because the water shrinks as it cools and the target level falls with it.

[HIGHLIGHTED: Load Setpoint, Insert, Load Rate (pulsing); Turbine Load, Tavg, Reactor Power (steady)]


5. Lower the load to 15 MW, then insert rods to lower AVG COOLANT TEMPERATURE.

*15 MW, about 11 to 16 % power, is where the shutdown walkthrough trips the reactor.*

()5a. Leave RATE at 2. Type 15 in LOAD, press Enter. While OUTPUT falls, check once a plant-minute: if AVG COOLANT TEMPERATURE reads 557 °F or more, tap INSERT 4 times.

Suggested time warp: 10×.

Note: OUTPUT comes down in 8 plant-minutes. Use INSERT in the CONTROL column, as in steps 2 to 4. The inserts keep AVG COOLANT TEMPERATURE under about 562 °F. If it gets hotter than that, the steam generator pressure alarm lights (SG PRESS HI).

()5b. Once OUTPUT reaches 15 MW, leave LOAD alone for 2 plant-minutes. Check once a plant-minute: if AVG COOLANT TEMPERATURE reads 557 °F or more, tap INSERT 4 times.

Suggested time warp: 10×.

()5c. Check AVG COOLANT TEMPERATURE reads below 557 °F. If not, keep tapping INSERT 4 times each plant-minute.

Suggested time warp: 10×.

Note: This takes about 5 to 40 taps in all, counting the ones made while OUTPUT was falling.

()5d. Check AVG COOLANT TEMPERATURE reads 547 °F or more and COOLDOWN RATE (under the ECCS card) reads between −30 and +30 °F/hr. If not, tap WITHDRAW 5 times in one go (CONTROL column), then wait a plant-minute, until both hold.

Suggested time warp: 10×.

Note: If COOLDOWN RATE reads below −30 °F/hr here, the last inserts left REACTOR POWER below what 15 MW of load needs. The water keeps cooling until you withdraw the rods a little.

()5e. If the steam dump card reads ARMED, wait for AUTO to turn yellow (the dumps have shut), then press it to return it to normal: it turns green and the status reads TAVG. If it already reads TAVG, go on.

Suggested time warp: 10×.

Note: If the load is cut faster than 5 MW/min, the steam dump becomes ready to open (ARMED) and stays that way until AUTO resets it. If you leave it ARMED and the coolant gets hot later, the dump opens and REACTOR POWER rises. Industry: this resets C-7, the loss-of-load arming signal, at the steam dump mode selector.

()5f. Check RATE on the turbine card still reads 2 MW/min or less.

Note: RATE stays at 2 until you change it. At 2, OUTPUT changes 2.5 times slower than at the usual 5.

Suggested time warp: 10×.

Background

A scram, a fast shutdown, from full power changes the metal's temperature suddenly and stresses it. At about 11 to 16 % power the change is gentle, and the steam generator still has steam to send to the condenser afterwards.

[HIGHLIGHTED: Load Setpoint, Insert, Withdraw, Steam Dump — Auto, Load Rate (pulsing); Turbine Load, Tavg, Reactor Power, Residual Heat Removal (RHR), Steam Dump Status (steady)]


---|---|---|---|
| 3 | 40 (five plant-minutes after the drop) | 72 / 74 / 74 | about 40 to 75 |
| 4 | 0 — the boration alone brings it in | 62 / 60 / 64 | about 20 to 65 |
| 5 | 0 | 45 / 45 / 46 | about 10 to 45 |
| 6 | 0 | 36 / 38 / 38 | about 6 to 40 |

The count depends on how long the player has let the boration work, so a single number is wrong
on one route or the other. His number is kept as the low end. The alternative is "Up to about
N steps", which is truer at the low end (the replay needs none in 4 to 6) but drops his figure.

**Leg length.** The `purpose` said "About 1 plant-hour"; MEASURED 6.0 to 6.7 plant-minutes on the
prompt player route (three seeds), 24.0 on a player who inserts first and then waits, 29.2 on one who never
inserts after step 3, and 47.5 on the authored replay. It now reads "About 7 to 50 plant-minutes".

**Grading — no value moved.** Every row is the one the sim graded before, regrouped under his
substeps (load rows under 4a/5a/6a, the Tavg row under 4b/5b/6b; the power row became a
check-off of the load substep). Step 1's bare command observation became a command-kind check-off
with the same payload: measured not met at entry, met 2 s after the press. That brought it into
`run_checklist_pwr2`'s #697 sweep of command check-offs with nothing observable behind them; it
joins `pwr_raise_power` step 3, the same boron press, on the documented list. The board already
publishes the BORON target (the automation channel's `setpoint`), but the checklist grader cannot
read it, so grading the box's state instead of the press would be a runtime change. Every row reads the
channel the tile draws (`tavg_c` → the `tavg` instrument, `power_pct` → power range, `mwe_output`
→ the generator instrument). The Tavg thresholds are the band's own top edge, the colour change
he tells the player to watch, which is why they sit off the whole-degree render boundary; a
reading of "576" always ticks 3a and "577" may, so nothing can strand.

**Entry states, MEASURED** (the hollow-step trap): steps 2 to 5 have no row met on arrival on any
route. Step 6's `Reactor below 40 %` row is met on arrival everywhere (24.4 to 26.5 %); the step
is not hollow, because the OUTPUT band still needs the LOAD press. On the authored replay 6b is
met on arrival too (554.8 °F), because after the full waits the boration has done the trim.

**Order — `accs_ordered` NOT added, MEASURED.** A player who inserts FIRST in steps 4 to 6 (20,
10, 6 steps) and then sets LOAD does not get a hollow tick: in step 4 the tile read 573.6 °F after
the 20 steps, 5.0 °F above the row, which ticked only at +542 s once the boration brought it in.

**Deleted:** step 1's authored `wait_hint` (the 36-plant-minute boration figure). It was agent
prose, not in this file, and 1a now prints its own speed line; the measurement stays in the code
comment.

**SPEED PROVENANCE**

| substep | rung | provenance |
|---|---|---|
| 1a | 1× | carried: the 30 s rule on `hold: 30` gives 1×; an instant press |
| 2a | 10× | carried: the 30 s rule on `hold: 300`, which is what the step plays at today; the rows tick 14 plant-seconds after the press (MEASURED) |
| 3a | 5× | MEASURED: the tile's band top to band floor is 43 rod steps at MED, 54 plant-seconds — 11 s of wall clock at 5×, 5.4 s at 10×. The usable window is shorter than the span, because the tile lags the rods: a stop at the floor crossing went on to read 551.9 °F, 14.9 °F under the band floor. 10× would leave under about 5 s. |
| 4a, 5a, 6a | 10× | pick, the same action as 2a; the rows tick 5 to 10 plant-seconds after the press (MEASURED). The step-level 30 s rule would have played these at 60× (`hold` 720/600/900). |
| 4b, 5b, 6b | 5× | MEASURED, same yardstick as 3a: band spans 38, 37 and 50 rod steps (47, 46, 62 plant-seconds): 9.2 to 12.5 s at 5×, 4.6 to 6.2 s at 10× |

`tools/glance_rung.js pwr_lower_power 1 6` (the power-glance yardstick) was run too; nothing in
this leg is decided by it, because no substep asks the player to read REACTOR POWER inside a
window. Its step 3 table records the replay's rod pull: 40 steps in 49.9 plant-seconds, 10.0 s of
wall clock at 5×.

### 2026-12-18 — 5a's OUTPUT row held 30 s (lane/turbinelag, the steam-path lag), no text change

Generator output now trails the turbine valves (owner rulings 2026-12-18, "1" and "Let's make it a 5 second lag"), so OUTPUT crosses the 13–17 MW band's top edge about 3 s later on the RATE-2 walk. At 0.033 MW a plant-second the wattmeter's noise straddles the edge for about 20 s, and typical_seed7 ticked the "OUTPUT settled near 15 MW" row and un-ticked it 3 s later (routes_e). The row now needs the band held 30 plant-s (`hold_s: 30`, the ΔREF rows' form): "settled" means stay, not touch. Measurements in the commit.

### 2026-12-18 — #959 round 2: RATE 2 for the last two drops (lane/ratebox)

At RATE 5 the step-4 margin was narrow both ways (6 taps: SG PRESS HI on two chains; 7: PZR PRESS LOW; an extra set of taps: COOLDOWN RATE HI). Steps 4 and 5 now type RATE 2: step 4 taps 5 at 562 °F, step 5 taps 4 a plant-minute at 555 °F (the half-minute rule retired). MEASURED, seed 42: chains' step-5 steam 1005–1014 psia (alarm 1063; was 1032–1056), typical step-5 cooldown −42 °F/hr (was −90); step 4 with 6 taps, or inserting from 561 or 559 °F, raised nothing (worst −97 °F/hr). RATE 3 raised SG PRESS HI on all four chains in step 5. Card reads MW/min, as the box does; C-7 explained in plain words.

### 2026-12-18 — #959: the walked load (lane/ratebox)

LOAD is typed once per step and walks at the turbine card's RATE (5 MWe/min, owner ruling 2026-12-18), so C-7 never arms and the steam dump no longer carries the heat a whole 5 MW cut handed it. The one entry and the old 5-MW-a-plant-minute stair give the same plant to the decimal (MEASURED, chain:climb seed 42). On the old taps (5 at 562 °F in step 4, 3 at 557 °F in step 5) every chain raised SG PRESS HIGH (7.33 MPa, 1063 psia) in steps 4 and 5: chain:climb peaked 573.4 and 565.5 °F; the alarm sits at about 572 °F at 30 MW and about 562 °F at 15 MW. Card now: 4 at 8 taps; 5 adds 4 taps every half plant-minute while LOAD walks and the tile reads 554 °F or more, then 3 a plant-minute from 557. MEASURED, seed 42 (route runner): chains peak 565.5–566.9 °F in step 4 and 557.1–560.0 °F / 1032–1056 psia in step 5 (chain:chain the highest, 7 psi under the alarm — thin); typical seeds 42 / 7 / 123 bottom at −90 / −91 / −90 °F/hr in step 5 against the −100 alarm. Every lower-power route and all four chains complete with no forbidden alarm. Rejected, MEASURED: a 553 °F walk stop (31 psi chain margin, but COOLDOWN RATE HI at −103 °F/hr on insert_x2); 10 taps in step 4 (the climb chain entered 5 at 553 °F and still alarmed); more boron on the climb path (+45 to +80 ppm: either alarm, or Tavg 514 °F); heavier taps after the walk (COOLDOWN RATE HI on the chains). Injections: lower_no_row_overtaken_2's route re-aimed 566 → 564 °F (red again); lower_old_taps_5 re-formed on the walked card (−115 °F/hr, red); new lower_old_taps_walked (the old 5/3 taps on chain:climb, SG PRESS HIGH, red); lower_last_step_unsettled and lower_latch_steady_form retired (blind on every form measured; reasons in the route runner).

### 2026-12-09 — two routes, two boron targets (#870)

*(OWNER RULING, 2026-12-11, #879: asked to lower the target from 719 to 680 ppm, "yes")* 680 from the preset; from the climb or the hold 920 becomes BORON CHEM plus 30 (agent, measured). Steps 3 and 4 tap 5 at a time, step 5 taps 10 for the cuts to 25 and 20 MW and 5 after (10 throughout left the core short of power: AVG COOLANT TEMPERATURE fell 8 to 17 °F in the 5 plant-minutes after the card, COOLDOWN RATE HI and PZR PRESS LOW up), and 5d and 5e are a 547 °F floor and a steady plant-minute, each with a WITHDRAW recovery.

*(OWNER RULINGS, 2026-12-09, #870: "Fix the startup boron plan (Recommended)", then "Re-derive low-power IC (Recommended)")* 1b takes 719 from the preset and 920 from the climb; the row grades the number for the plant BORON CHEM shows. Peaks re-measured (the 920 ppm plant answers temperature less). The insertion-limit note is gone: bank 519-582 against a limit of 55-210, MEASURED on no route.

### 2026-12-18 — #942: step 5 taps 3 and 3; the band, MW, BORON ON

Step 5's 10 taps after the cuts to 25 and 20, then 5, became 3 and 3: MEASURED, typical seeds 42 / 7 / 123, COOLDOWN RATE bottomed at −94.6 / −107.8 / −106.4 °F/hr before (COOLDOWN RATE HI at 7 and 123) and −77.2 / −81.4 / −77.4 after; every route completes, 12 to 30 taps in step 5. The route gate forbids the alarm in step 5. "The band" is defined in degrees and by the green number; loads read MW; step 1's BORON ON note and stale 1a are gone (the button went 2026-12-14).

### 2026-12-11 — the plant after the last tick (layman pass on dac2aa99)

The layman finished at 9.0 and 9.6 % power under 15 MWe; AVG COOLANT TEMPERATURE fell 553 -> 545 °F in 60 to 82 s and COOLDOWN RATE HI and PZR PRESS LOW came in after the card. The route gate stopped at the last tick. Now: 10 taps only after the cuts to 25 and 20, 5 after the last cut (5b, 5c); 5e waits for a steady plant-minute (about 1.5 °F a plant-minute or less) with a WITHDRAW recovery; the 547 °F floor (5d) is a band so it cannot latch on a falling plant; the REACTOR POWER below 40 % row is gone (met on arrival, and against "about 11 to 16 %"). Steps 2-4 gain a lettered wait (b, "leave LOAD alone for 2 plant-minutes", with the taps), so the card never greys the row the player is doing; "the top of its green band" is dropped (the number is still grey when the row ticks).

MEASURED, routes harness, preset / after the climb / after the hold, cuts 1, 2, 3 plant-minutes apart, seeds 42, 7, 123, 1 (36 runs), then 5 plant-minutes untouched: no COOLDOWN RATE HI, PZR PRESS LOW or SG PRESS HIGH after the card on any; worst rate tile -95 °F/hr (preset, 1-minute cuts; was -107 with the alarm); end power 11.8 to 14.8 %; step 5 taps 20 to 40. SG PRESS HIGH in step 5: none. PZR PRESS LOW still comes in during step 5 after the climb at 2- and 3-minute cuts (2149-2150 psia against 2150), and after the hold at 3-minute cuts on seed 7: the slow player, not the 1-minute one. The shutdown walkthrough straight on (chain): completes, 14.5 % at its start, no trip before its scram. The gate: verdict `after` on every lower-power route and the new `climb` chain; injection `lower_last_step_unsettled` (the old 10-tap, no-wait card) reds it with COOLDOWN RATE HI at +109 s.

**Review round 3, same day.** 5e's Tavg `steady` row (1.5 °F a plant-minute) ticked with the plant still cooling at -91 to -96 °F/hr. 5d and 5e merged into one check graded on the COOLDOWN RATE readout (RHR card, the channel the alarm acts on, new param `tavg_rate_ind_c_per_hr`): WITHDRAW until 547 °F or more and COOLDOWN RATE between −30 and +30 °F/hr. MEASURED, three ways in, cuts 45 s / 1 / 2 / 3 plant-minutes apart, seeds 42 / 7 / 3 / 123, inserts every plant-minute (48 runs), 10 plant-minutes untouched: no COOLDOWN RATE HI, PZR PRESS LOW or SG PRESS HIGH after the card; end power 11.1 to 16.3 %. With cuts 45 s apart COOLDOWN RATE HI still comes in during step 5 on the preset and has cleared by the last tick. Tavg 10 plant-minutes after: preset 538 to 549 °F, after the climb 545 to 560, after the hold 547 to 553. **No card text holds 547 °F for 10 untouched plant-minutes:** every way in drifts 0.5 to 1 °F a plant-minute after the card, the players who finished at 555 °F included; on the preset xenon climbs from 107 to 111 % of equilibrium over those 10 minutes (boron flat at 680 ppm). The outcome line already says so. A player tapping every 30 s, against the card's minute, raises COOLDOWN RATE HI during step 5 on most preset runs and some climb and hold runs, and spends up to 55 withdraws recovering. PZR LEVEL DEV HIGH in step 2 after the climb (590 °F, cleared in 4 s) is the climb's seam, caution only; not forbidden.

**Confirming layman pass, same day (text).** COOLDOWN RATE is the readout under the ECCS card, not in the RHR column; each insert trigger reads "N °F or more" against its "below N °F" stop (577, 569, 562, 557); 5d draws both conditions as rows, says "If both already hold, go on". A 60 s mean on the readout (it jumped -71 -> -20 -> -44 °F/hr) was measured and NOT kept: it ticked earlier, on readings from before the last taps (after the climb, seeds 7 / 123: complete at 4.4 plant-min, then PZR PRESS LOW and COOLDOWN RATE HI after the card). Shutdown Part 2's "REACTOR POWER stays near 10 %" now reads "about 10 to 16 %": 9.6 % from its own start (`low_power`), 11 to 16 % from this card.

### Owner rulings — 2026-09-24 (workbench-j), no text change

- **Rod counts:** OWNER RULING 2026-09-24, selected "Keep the ranges" (option selection, option text not verbatim) — the agent-edited ranges above stand as written.
- **Durations:** OWNER RULING 2026-09-24, selected "Accept all" — the measured durations in the step text stand.
- **Goal lines:** OWNER RULING 2026-09-24, selected "Accept as drafted" — the agent-drafted goal lines above are accepted.

### Reconcile record — 2026-09-25, `exp/v5-ct` scratch lane (layman pass 4)

**AGENT-DRAFTED FOR OWNER REVIEW.** Measured with `run_walkthrough_routes`, preset
(`hot_full_power`) and chain, seed 42.

- **3a, 4b, 5b, 6b: "Hold INSERT at MED until …" → "Insert at MED in pulls of about 5 steps, half a
  plant-minute apart, until …"**, and 3a's note adds that the tile trails the rods. Power at the
  bottom of each step, pulses vs holding straight through: preset 71.0 / 44.7 / 26.2 / 9.8 % vs
  70.2 / 43.8 / 22.8 / 8.7 %; chain 64.8 / 44.4 / 24.9 / 12.5 % vs 64.3 / 39.1 / 20.4 / 7.5 %.
  Pulled steps with pulses: preset 25 / 50 / 35 / 25, chain 15 / 35 / 30 / 25, so step 3's "About
  40 to 75" became "About 15 to 75". The reviewer's 49 at step 3 was inside the old range; his 59
  at step 5 was not.
- **Step 2's note adds "Go on to it as soon as this step ticks…".** Step 2 ticks at 0.4 plant-min
  on both routes.
- **The 593 °F the reviewer saw is the chain seam, not this card**: the chained leg starts at
  589.8 °F and peaks at 600.3 °F whether INSERT is held, pulsed, or held then pulsed (preset peak
  584.2 °F). See `03_raise_power.md`'s record.
- **Open question B (one-sided rows labelled "inside its band") is left as is**: a two-sided row
  would ask for a withdrawal against the boration that step 1 started.

### Reword record — 2026-09-25, `exp/w6-lower` scratch lane: the what / why / how format

*OWNER RULING, 2026-09-24, selected "Yes, all five" (option text: "Opus agents restyle heatup,
raise, lower, shutdown and cooldown to match, using your Mode 3 → Mode 1 steps 1–3 as the model.
Measured numbers stay; the gates and a layman pass confirm.")*, applying the format of
`02_mode3_to_mode1.md` record (h). Also *OWNER RULING, 2026-09-24, selected "Take all defaults"*:
a temperature check-off that says "inside its band" but grades one side reads "below X °F" at the
row's graded edge. That settles the previous record's open question B. **STEP FILE ONLY — the
`pwr_lower_power` pool is NOT brought down** (phase 2, after the runtime support for this shape
lands on develop).

**Tally.** 6 steps (unchanged), 9 lettered substeps → **15**, 15 check-off lines → **15**. Every
check-off row is now its own substep; no row was added or removed, so **no substep lacks an
existing grading row**. Mapping (pool row → substep): step 1 boron command → 1a; step 2
`mwe_output ~75` → 2a, `power_pct < 95` → 2b; step 3 `tavg_c < 302.7` → 3a, `power_pct < 80` →
3b, `mwe_output ~75` → 3c; steps 4/5/6 load row → a, power row → b, Tavg row → c.

**Phase 2 must:** give each former `cont: true` power / output row its own `ask` (the substep
line above); move 4b/5b/6b's Tavg asks to 4c/5c/6c; relabel the four Tavg rows. Graded edges, from
the pool: 302.7 °C = 576.9 °F, 298.1 °C = 568.6 °F, 294.4 °C = 561.9 °F, 291.6 °C = 556.9 °F.

**Lines whose meaning changed (agent-drafted, for review):**
- **Step 4's Tavg check-off: "below 568 °F" → "below 569 °F".** The old label mis-rounded its
  own threshold (568.58 °F). No grading value moves; the text now matches the graded edge, and a
  whole-degree reading of "568" always ticks, "569" may — the same relation as 577 / 562 / 557.
- **"inside its band" dropped** from all four Tavg check-offs, per the ruling; each now reads
  "below X °F, the top of the green band" so the colour cue he told the player to watch stays in
  the line. 3a's old action "back inside the green band on its tile" is the same row and got the
  same wording.
- **2b and 3b now print the graded power edge** (95 %, 80 %). His labels "Reactor following the
  load down" / "Reactor followed down to about 73 %" did not; a substep that is its own check-off
  says what ticks it, as 02's do.
- **6b split**: "Reactor below 40 % and falling as the boration finishes (rod trims take it to
  about 15 %)" → check-off "Check REACTOR POWER reads below 40 %." plus a Note carrying the rest.
- **1a**: "On the BORON card set 719 and press Enter." → "Set 719 on the BORON card and press
  Enter." (verb first); its Note now follows the warp line.
- **2a's "Leave the rods alone for now"** moved into 2b, which opens with it.
- **The six WHY lines are new**, drawn from each step's own Background (step 6's from the
  shutdown hand-off in 6c's note).

**Unchanged:** every measured number (rod-step ranges, "about five plant-minutes", the 578 / 547 °F
band ends, 73 %, 15 %), every speed (1a 1×; 2 10×; 3 5×; a/b 10×, c 5× in 4–6 — the substeps
differ, so the warp sits under each group), the "pulls of about 5 steps, half a plant-minute
apart" wording, the goal lines, Background and HIGHLIGHTED lines.

**NOT verified:** nothing was stepped — this is text only; whether the tile's whole-degree draw
matches the 569 °F wording at step 4 on the player route is inherited from the 2026-09-24 record's
render-boundary argument, not re-measured. No layman pass yet.

### Bring-down record — 2026-09-25, `exp/p2-lower` scratch lane (phase 2)

The `pwr_lower_power` pool now carries this file's wording word for word (script-compared: step
line, italic why, every substep, every warp line, every Note and Background, in the card's draw
order). **No predicate, threshold or grading row moved**; every row is its own lettered substep,
so the four former `cont` power rows and step 3's OUTPUT row each carry their own `ask`.

- **Warp placement.** Step 3's 5× is authored once on the step and its Note is the step Note. Step 2
  and steps 4-6 put the shared 10× on substep b (substep a falls back to the step's own rung,
  10×), so the line draws once, under b, as written here. Step 2's Note sits on 2b rather than
  on the step because `run_style`'s vague-word check reads "as soon as" as the vague "soon" on a
  step Note (it does not scan substep notes).
- **Clock change, not a grading change:** steps 3-6 now carry a step rung (5×, 10×, 10×, 10×).
  Before, a step with every row met fell back to the 30 s rule on its `hold` — 10× for step 3,
  60× for steps 4-6.
- **Check-off labels** now read the tile names and the graded edge: `REACTOR POWER below 95 %`
  (80, 70, 45, 40), `OUTPUT settled near N MW`, `OUTPUT still near 75 MW`, and
  `AVG COOLANT TEMPERATURE below 577 °F` (569, 562, 557).

### Cross-leg quality pass — 2026-09-25, workbench-f

- **1a says the unit**: "Set 719 ppm on the BORON card and press Enter." (was "Set 719"); label
  `BORON target set to 719` → `BORON target reads 719 ppm`. Grading unchanged.
- **2b's note**: "Go on to it as soon as this step ticks" → "Go on to it the moment this step
  ticks". `run_style` W12 now scans substep notes and flags "soon"; the meaning is unchanged.
- **Step 3's Background: "programme" → "program".**
- **`act_first` not authored, and a gap it cannot close.** 4c/5c/6c ("Insert at MED…", 5×) are
  the step's first ROD presses, but the step's `cmd` is `set_load_target`, which 4a already sent,
  so the speed-the-action hold is spent and 4c opens at 5×. `act_first` waits for a press of the
  STEP's cmd family, so on 4c it would hold 1× until another LOAD press — never. Reported, not
  changed.

### One boron ON check; 4c-6c at 5× accepted — 2026-09-25, workbench-f

*OWNER RULING, 2026-09-25, selected "Take all defaults" (option selection, not verbatim; relayed by the coordinator)*:
- Item 3: 1a's Note now reads "Check ON is lit on the BORON card first. If ON is not lit, press
  ON, then set the target: pressing ON resets the target to the current reading. …". The old Note
  ("Press ON only if it is not already lit") sat under the target instruction, so a player with ON
  unlit pressed it after typing 719 and lost the target — the cooldown's 1a/1b trap (ON
  re-captures the target from the analyzer, INHERITED from the cooldown bring-down).
- Item 5: 4c/5c/6c opening at 5× before the first insert (entry above) is ACCEPTED as is.

### Layman pass 5 record — 2026-09-25, workbench-g (AGENT-DRAFTED: step 3's pressure sentence)

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-25_LAYMAN_PASS5.md`. PRIMARY PRESSURE floors, chain route, steps 3/4/5/6: 2059 / 1992 / 1934 / 1889 psia; the reviewer 1947 / 1902 / 1853 / 1819 psi; the low-pressure trip is 1775 psi. Pressurizer Pressure Low raised in step 3; the PORV-open alarm in step 2. The note states the measured range; whether the sag is prototypical is an open ruling (#653).

### Rod pace record — 2026-09-25, workbench-h (OWNER RULING (2026-09-25), selected "C: both, B first" — option text, not verbatim: "B now: the card slows to 'about 3 steps, one plant-minute apart'")

3a/4c/5c/6c read "about 3 steps, one plant-minute apart" (were "about 5 steps, half a plant-minute
apart"); step 3's pressure sentence and the `purpose` leg length were re-measured. MEASURED, full
stack, the route gate's typical route at 3 steps per 60 s with step 3's 40-step command NOT sent:

| route | PRIMARY PRESSURE floor, steps 3/4/5/6 (psia) | rods inserted, steps 3/4/5/6 | leg length |
|---|---|---|---|
| `hot_full_power` preset | 2210 / 2205 / 2203 / 2206 | 27 / 30 / 21 / 15 | 29.6 plant-min |
| chain (after raise power) | 2001 / 1938 / 1936 / 1941 | 21 / 24 / 18 / 12 | 24.1 plant-min |
| chain, OLD pace (5 per 30 s) | 2032 / 1949 / 1885 / 1848 | — | — |

Tavg falls about 3.5 °F/min (1.9 °C/min) at the new pace against about 7 °F/min at the old; the
design ramp (5 %/min) is about 1.55 °F/min on this plant's program. The rod-count ranges in the
Notes (15-75, 20-65, 10-45, 6-40) still hold every measured count. `purpose` now "About 25 to 50
plant-minutes". Why the chained plant sags ~260 psi deeper than the preset: a stratified layer of
insurge water in the pressurizer (`Diagnostic/TUNING_LOG.md` 2026-09-25-workbench-h).

**Superseded the same session by the pressurizer layer-mixing term** (`DESIGN_COMPANION.md` §8.37,
tau 600 s): chain floors steps 3/4/5/6 **2145 / 2158 / 2147 / 2140 psia**, leg 23.5 plant-min; the
pressure sentence now reads "about 2140 psi after the raise-power walkthrough". The table above is
the plant without the term.


### Layman pass 7 record — 2026-09-26, workbench-b (AGENT-DRAFTED: step 2's aim, 2a, 2b, its note; 3's range)

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS7.md` S-5. A LOAD cut lands at once on
PWR2 (raises only are rate-limited), so "over about five plant-minutes" was the card's, not the
plant's. On the chain the one 25 MWe cut peaked the tile at 595.3 °F with six alarms in steps 2-3;
5 MWe a plant-minute with 3-step inserts above 577 °F peaked 581.8 °F with none (rods held still:
590.8 °F). Load still leads every cut. 3's range "15 to 75" became "5 to 75" (6-15 measured).
Steps 4-6 are the same shape and were not reworked (step 4, chain: 587.9 °F, two alarms).


### Steps 4-6 walked — 2026-09-26, workbench-c (the owner selected "Walk them too"; wording AGENT-DRAFTED)

*(Owner, 2026-09-26, the option he selected: "5 MW per plant-minute with inserts, the same pace as
step 2. That is the sourced 5 %-a-minute design ramp, and it gives the whole leg one pace.")*
4a/5a/6a walk LOAD 5 MW a plant-minute; 4b/5b/6b insert 3 steps after each cut above the band top
the c row names (569 / 562 / 557 °F); c keeps the same pulls until the tile reads under it. OUTPUT
rows +/-2 MW (at +/-5 the 55 MW tread met the 50 MW row and un-ticked it). Measured,
`run_walkthrough_routes` seed 42, peak AVG COOLANT TEMPERATURE per step, one cut -> walked:

| step | chain | preset (`hot_full_power`) | rods inserted, walked (chain / preset) |
|---|---|---|---|
| 4 | 585.4 -> 576.5 °F; PZR PRESS HIGH + SG PRESS HIGH -> none | 576.6 -> 578.2 °F | 21 / 27 |
| 5 | 574.6 -> 568.0 °F; SG PRESS HIGH (+ PZR PRESS LOW) -> none | 567.8 -> 570.0 °F | 15 / 21 |
| 6 | 563.8 -> 561.5 °F; none -> none | 561.1 -> 563.2 °F | 12 / 15 |

The notes' "under about 580 / 572 / 565 °F" cover the hotter preset. Leg: 22.6 plant-min chained,
29.3 preset (purpose now "about 20 to 50"). The replay's `ramp` walks at the card's pace (points
60 s apart, then holds the target); its trim is still the boration, 0 steps.


### Layman pass 8 record — 2026-09-26, workbench-d (AGENT-DRAFTED: grading at the render floor)

- The four "below X °F" Tavg rows (3a, 4c, 5c, 6c) grade X - 0.5 °F now (302.49 / 298.05 / 294.16 /
  291.38 °C), so the tile reads X-1 or less when the row ticks; the reviewer saw Continue lit at
  "562" against "below 562". This reverses the record above's "'569' may tick". Labels unchanged.
- Rod totals widened to what was measured: 4 15 to 25 (18/18/21), 5 10 to 20 (12/18/18), 6 10 to
  20 (18/9/12). Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS8.md`.

### Re-walk record — 2026-09-26, `exp/807e1` (#807 item 2, the boron makeup-path holdup)

Re-measured on the holdup plant (seeds 42/7/123 and the chain) and re-authored to it; highlights moved
to the pressed button (`Load Setpoint`, `Boron ON`, `Turbine — Latch`, `Insert`) with the card on the
steady ring. Every number and why: `Diagnostic/TUNING_LOG.md`, session `2026-09-26-develop-h`.

### One-cut sentences cut — 2026-09-27, `exp/rc8w` (the chain now hands this leg a TAVG-mode dump)

Mode 3 to Mode 1 step 14c now leaves STEAM DUMP AUTO in TAVG, as the standalone ICs already boot. On that
chain (seed 42) one cut peaks 584.8 °F at step 2 (walked: 584.7), 576.3 at step 4 (walked 577.3) and 567.9
at step 5 (walked 567.9), **no alarm on any**: a step over 10 % arms C-7 and the loss-of-load dump carries
it, while the 5 MW walk does not arm it. The 2b/4b/5b sentences "taken in one cut ... climbs to about
595/585/575 °F and brings in the alarms" were false on this plant and are cut. What the notes still claim
holds: the walk with its 3-step inserts off peaks 589.3 °F at step 2 against "under about 587". **Superseded 2026-12-14:** after #884 the card's walk peaks 588.3 °F against "under about 593", and the walk without inserts scatters 588.3–596.4 °F by stair shape, so the injection (`lower_no_inserts_2`) pinned a bifurcation and was retired; the peak comparison is proven by a synthetic self-test.

### Concise pass — 2026-10-02 (#819)

2026-10-02 (#819): concise pass, owner directive 2026-10-01 ("we dont need to hide the background. we just need to clean up the steps and subtext to be more streamlined and concise."). Words/step 212 -> 161 (1270 -> 964 over 6 steps; step line through Background, HIGHLIGHTED lines excluded). No predicate, target, band, hold, command, highlight or step/substep count changed; the pool is brought down word for word (script compare). Step 1 aim "must" -> "has to" (W16). RE-MEASURED 2026-10-02, seed 42, live checklist typical route, full stack (run_walkthrough_routes --leg=pwr_lower_power and --leg=chain): step 3 PRIMARY PRESSURE floor 2212 psia standalone, 2207 psia chained after raise power, so the 2140 figure in the layer-mixing record above is superseded and "about 2200 psi" stands. Rods inserted, steps 2/3/4/5/6: standalone 15/18/27/18/15, chained 15/9/24/18/12, against the notes 10 to 20 (3), 20 to 30 (4), about 20 (5), 10 to 15 (6); chained step 3 sits one step under its range, left as an "about".

### #825 record — 2026-11-03, `exp/825wt` (owner playtest of 1.8.4-rc9)

- **Step 3 folded into step 2; steps 4-6 renumbered 3-5.** Owner: "is step 3 redundant because it says to insert rods in step 2 or is step 2b redundant?" — step 3 was the tail of 2b's inserts, and steps 4-6 already carried the pair as one step. Old 2b graded REACTOR POWER < 95 % and ticked 0.77 plant-min in, after the first of five cuts.
- **Every load step is ordered and waits for no LOAD cut for 2 plant-minutes** (`stopped` on the LOAD target; an OUTPUT-steady window was tried first and ticked 4-12 s after a slow cutter's last cut) (owner: "it saw the temperature was below 577 and check it off before it raised above 577"): the trim row cannot tick before the cuts are done and the last cut's heat has arrived; the power check comes after the trim. MEASURED trim ticks (typical seed 42 / slow-cut): step 2 at 10.15 / 12.18 plant-min, 576.2 / 576.0 °F; 3 at 9.50 / 11.10, 568.0 / 568.4 °F; 4 at 6.50 / 8.05, 560.7 / 561.1 °F; 5 at 4.33 / 5.40, 555.9 / 556.5 °F; LOAD at its target in every case.
- **10× (owner: "steps 2, , 5, 6 should be 10x warp", read as old 2, 4, 5, 6) with taps, not held MED pulls** — a held 3-step insert is 0.4 s of wall at 10×.

### Length and RATE, 2026-12-24 (lane/rc1)

MEASURED, route runner, seed 42: 37.9 plant-minutes from the menu, 40.1 after the climb, 38.4 after the hold. The purpose says "About 40 plant-minutes" (was "20 to 50"; RATE 5 and 2 alone need 35.5). Raise Power leaves RATE at 1; step 2's first line, "RATE does not read 5. Type 5 in RATE", shows then. The route runner did not play that line: at RATE 1 the chains lit Cooldown Rate High and Coolant Temperature Below Program in step 2 and ticked its first check on the relief at 12 to 13 plant-minutes. Playing it: own tick at 1.1 to 1.9, neither alarm.
