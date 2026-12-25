# Raise power

**Walkthrough id: `pwr_raise_power`  ·  10 steps**

> This is the LIVE step file: the sim's `pwr_raise_power` walkthrough was brought down to it on
> 2026-09-24 (the owner, after the Mode 3 to Mode 1 leg was ported: "Adopt the format for the
> other walkthroughs."). Edit it freely — it is the step text, and it is what the sim is brought
> down to.
>
> **The format** (the what / why / how shape, ruled 2026-09-24 and quoted verbatim in
> `02_mode3_to_mode1.md` record (h)). Line one of a step is WHAT it accomplishes; under it, one italic line says WHY.
> Each substep is HOW: it opens with a verb and is its own check-off, drawn `()`. The suggested
> time warp is given once per step, or per substep where they differ; a Note follows what it
> explains; Background closes the step. Agent notes go at the END of the file, never between the
> steps. **Phase 1**: this file is restyled, the sim's pool is not yet (2026-09-25 reword record).

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

---

1. Confirm the plant is ready to raise power.

*The plant is as the startup left it: reactor running, turbine making electricity, startup trips blocked.*

()1a. Check REACTOR POWER reads about 10 %. Above 5 % is Mode 1, At Power.

()1b. Check SG FEED AUTO is lit.

()1c. Check IR HIGH FLUX and PR HIGH (LOW SETPT) both read BLOCKED on TRIP BLOCKS.

Suggested time warp: 1×.

Background

Both startup trips must be blocked. A trip is an automatic shutdown. If these two are active, the reactor trips at 25 %, or at 35 %.

[HIGHLIGHTED: Reactor Power, SG Feed AUTO, Trip Blocks (steady)]


2. Make sure the turbine is running and taking steam.

*Raising LOAD does nothing until the turbine takes steam.*

()2a. Check the TURBINE-GENERATOR card shows LATCH lit and TRIP not lit. If it reads TRIP, press LATCH.

()2b. Check OUTPUT reads 8 MW or more. If it stays at 0 MW, set LOAD to 10 MW.

Suggested time warp: 1×.

Note: LATCH does not work while the cause of the trip remains. The card names the cause.

Background

A tripped turbine takes no steam, so the heat goes to the steam dumps instead.

[HIGHLIGHTED: Turbine — Latch, Load Setpoint (pulsing); Turbine Load, Generator Output (steady)]


3. Start diluting the boron, which provides most of the power increase.

*The dilution takes about 45 plant-minutes, so it starts first.*

()3a. Set the boron target to 855 ppm: type it in the BORON card's 0-2500 ppm box and press Enter.

Suggested time warp: 1×.

Note: BORON CHEM starts near 920 ppm and falls while you do the next steps. Do not wait for it.

Background

As the fuel and water heat up, they weaken the reaction, and something has to make up for it. The rods alone would run out of travel before full power. Real plants lower the boron to do most of the work and use the rods for small adjustments. The dilution slows down as it nears the target.

[HIGHLIGHTED: Boron Target (pulsing); Boron Status, Boron Concentration (steady)]


4. Raise the load to 15 MWe: LOAD first, rods second.

*The turbine sets the power. The rods then set the water temperature.*

()4a. Check RATE on the turbine card reads 5 MW/min or less. If it reads more, type 5 and press Enter.

Note: At low power, a faster rate can empty the pressurizer.

()4b. Wait until ΔREF, beside the rod drives, reads within ±1.5 °F. If it is above +1.0, tap INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 10×.

Note: ΔREF is how far AVG COOLANT TEMPERATURE is from its target. After the startup it reads about −9 °F. If it is below −1.5, leave the rods alone: the falling boron warms the water in about 5 plant-minutes. If IR HIGH FLUX or PR HIGH (LOW SETPT) stops reading BLOCKED on TRIP BLOCKS, block it again once REACTOR POWER reads 9 % or more.

()4c. Set LOAD to 15 MW.

Suggested time warp: 1×.

()4d. Wait for OUTPUT to reach 15 MW.

Suggested time warp: 10×.

Note: You may see an alarm here: Pressurizer Pressure Low. The water shrinks as it cools, so pressure falls. This is normal.

()4e. Leave the rods alone until ΔREF has fallen 2 °F.

Suggested time warp: 5×.

Note: The target temperature rises with the load, and the water takes time to catch up.

()4f. Bring ΔREF back between −1.5 and +5.0 °F for half a plant-minute. If it is below −1.5, tap WITHDRAW; if above +5.0, tap INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 5×.

Note: This usually takes 2 to 4 plant-minutes. Go on even if ΔREF is still rising, because the next LOAD increase uses that heat. If you stop here, press ⏸ (Pause), or keep tapping INSERT whenever ΔREF reads above +5.0 °F. If LETDOWN reads ISOLATED, press OPEN as soon as PRESSURIZER LEVEL is above 20 %.

Background

Raising LOAD draws more steam, which cools the reactor water. Cooler water strengthens the reaction, so power rises with the turbine. Withdrawing rods then warms the water back up, and so does the falling boron from step 3.

Real plants switch rod control to automatic near 15 %. This simulator keeps the rods manual on purpose.

[HIGHLIGHTED: Load Setpoint, Rod Speed — Normal, Withdraw, Insert, Load Rate (pulsing); Turbine Load, Tavg, Generator Output, ΔREF, Boron Concentration (steady)]


5. Raise the load to 30 MWe: LOAD first, rods second.

*Two smaller load increases cool the water less than one large one.*

()5a. Set LOAD to 30 MW.

Suggested time warp: 1×.

()5b. Wait for OUTPUT to reach 30 MW. If ΔREF is below −1.5, tap WITHDRAW, one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 10× while OUTPUT rises.

Note: You may see an alarm here: Pressurizer Pressure Low. This is normal. One plant-minute is 6 seconds at 10×.

()5c. Bring ΔREF back between −1.5 and +5.0 °F for half a plant-minute. If it is below −1.5, tap WITHDRAW; if above +5.0, tap INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 5×.

Note: If you stop here, press ⏸ (Pause), or keep tapping INSERT whenever ΔREF reads above +5.0 °F. In every stage, keep AVG COOLANT TEMPERATURE under 590 °F, because high temperature trips the reactor. If LETDOWN reads ISOLATED, press OPEN as soon as PRESSURIZER LEVEL is above 20 %. You may see two alarms: Heatup Rate High, and Steam Generator Pressure High until the ATMOS DUMP opens near 1055 psi. This is normal, and they clear by themselves.

Background

Cooler water shrinks, so PRIMARY PRESSURE and PRESSURIZER LEVEL fall until the water warms again. One move from 10 to 30 MWe with the rods left alone would take the level under 17 %, where letdown shuts off.

[HIGHLIGHTED: Load Setpoint, Withdraw, Insert (pulsing); Turbine Load, Tavg, Generator Output, Reactor Power, ΔREF (steady)]


6. Raise the load to 50 MWe the same way.

()6a. Set LOAD to 50 MW.

Suggested time warp: 1×.

()6b. Wait for OUTPUT to reach 50 MW. ΔREF falls because the target temperature rises with the turbine's load. If it is below −1.5, tap WITHDRAW, one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 10× while OUTPUT rises.

Note: If you step away, press ⏸ (Pause) first. With the clock running and no one at the rods, the reactor can trip.

()6c. Bring ΔREF back between −1.5 and +5.0 °F for half a plant-minute. If it is below −1.5, tap WITHDRAW; if above +5.0, tap INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 5×.

Note: If LETDOWN reads ISOLATED, press OPEN as soon as PRESSURIZER LEVEL is above 20 %. If letdown stays shut, the warming water fills the pressurizer and trips the reactor. If you stop here, press ⏸ (Pause). If you leave the clock running, tap INSERT whenever ΔREF reads above +5.0 °F. You may see three alarms: Pressurizer Pressure Low as the turbine draws more steam and cools the water, Heatup Rate High as the water warms back up, and Steam Generator Pressure High if the water is still warm from the last LOAD increase. This is normal, and each one clears by itself.

Background

Cold water shrinks, so PRIMARY PRESSURE falls in each stage until the rods warm the water again. Xenon starts building up now. It is a gas the reaction makes, and it absorbs neutrons. Boron makes up for it over hours, and rods over minutes.

[HIGHLIGHTED: Load Setpoint, Withdraw, Insert (pulsing); Turbine Load, Tavg, Generator Output, Reactor Power, ΔREF (steady)]


7. Wait for the boron to fall, then raise the load to 75 MWe.

*Lower boron now means the rods do not run out of travel later.*

()7a. Wait for BORON CHEM to read 885 ppm or below, or for ΔREF to read above +5.0 °F. The falling boron warms the water, and the next LOAD increase uses that heat.

Suggested time warp: 10× while the boron falls.

Note: If LETDOWN reads ISOLATED, press OPEN as soon as PRESSURIZER LEVEL is above 20 %. If it stays shut, the warming water fills the pressurizer and trips the reactor.

()7b. Set LOAD to 75 MW.

Suggested time warp: 1×.

()7c. Wait for OUTPUT to reach 75 MW. ΔREF falls because the target temperature rises with the turbine's load. If it is below −1.5, tap WITHDRAW, one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 10× while OUTPUT rises.

Note: You may see four alarms here: Pressurizer Pressure Low as the turbine draws more steam and cools the water, Coolant Temperature Below Program when ΔREF falls to −20 °F, then Heatup Rate High and Pressurizer Level Below Program as the water warms back up. This is normal, and they clear by themselves.

()7d. Bring ΔREF back between −1.5 and +5.0 °F for half a plant-minute. If it is below −1.5, tap WITHDRAW; if above +5.0, tap INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 5×.

Note: If you stop here, press ⏸ (Pause). If you leave the clock running, tap INSERT whenever ΔREF reads above +5.0 °F.

Background

CONTROL ROD POSITION already reads about 545 of 627, and the rest of the power increase uses about 50 more steps. Falling boron strengthens the reaction, so the rods can stay lower and keep travel to use later.

[HIGHLIGHTED: Load Setpoint, Withdraw, Insert (pulsing); ΔREF, Boron Concentration, Control Rod Position, Turbine Load, Tavg, Generator Output, Reactor Power (steady)]


8. Raise the load to 90 MWe the same way.

*The rods stop withdrawing at 103 % REACTOR POWER, so do most of the withdrawing here, below that.*

()8a. Set LOAD to 90 MW.

Suggested time warp: 1×.

()8b. Wait for OUTPUT to reach 90 MW. ΔREF falls because the target temperature rises with the turbine's load. If it is below −1.5, tap WITHDRAW, one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 10× while OUTPUT rises.

Note: You may see two alarms here: Pressurizer Pressure Low as the water cools and shrinks, and Heatup Rate High as it warms back up. This is normal, and they clear by themselves.

()8c. Bring ΔREF back between −1.5 and +5.0 °F for half a plant-minute. If it is below −1.5, tap WITHDRAW; if above +5.0, tap INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute.

Suggested time warp: 5×.

Note: If LOAD changes by itself, the plant lowered it because the water was too hot. Hold INSERT until ΔREF is back in its range, then set LOAD again.

Background

Above 103 % power the plant stops the rods from withdrawing. At 115 % it trips the reactor. A LOAD of 100 MWe puts REACTOR POWER near 101 %, so you do the withdrawing before that.

[HIGHLIGHTED: Load Setpoint, Withdraw, Insert (pulsing); Turbine Load, Tavg, Generator Output, Reactor Power, ΔREF (steady)]


9. Warm the plant at 95 MWe, then raise the load to 100 MWe.

*If the water is warm enough first, you do not need to withdraw rods at full load.*

()9a. Set LOAD to 95 MW.

Suggested time warp: 1×.

()9b. Wait for BORON CHEM to read 860 ppm or below.

Suggested time warp: 10×.

()9c. Warm the water: tap WITHDRAW until ΔREF reads +7.0 °F, one tap per degree short, up to 8 in one go, then wait a plant-minute. At CONTROL ROD POSITION 619 or more, lower the boron target 20 ppm instead.

Suggested time warp: 5×.

Note: Keep AVG COOLANT TEMPERATURE under 590 °F. After the taps, wait at 10× for ΔREF +7.0 °F, up to 40 plant-minutes. Lower the target another 20 ppm only if ΔREF is still short. You may see two alarms: Pressurizer Pressure Low because the LOAD increase cooled the water, and Heatup Rate High as your WITHDRAW taps warm it. This is normal. GOVERNOR shows how far the turbine's steam valves are open. If it reads 100 % and OUTPUT is short of LOAD, the water is too cool to carry the load, and this warm-up brings OUTPUT up.

()9d. Wait for OUTPUT to reach 95 MW.

Suggested time warp: 10× while OUTPUT rises.

()9e. Set LOAD to 100 MW.

Suggested time warp: 1×.

()9f. Wait for OUTPUT to reach 100 MW.

Suggested time warp: 10× while OUTPUT rises.

()9g. Check CONTROL ROD POSITION reads 619 or below, so the rods can still move both ways. If it reads above 619, tap INSERT until it does.

Background

At full load the rods stop withdrawing at 103 % power, so you withdraw them at 95 MWe instead. The last 5 MWe cools the water about 5 °F, to near 580 °F, the target temperature at full power.

[HIGHLIGHTED: Load Setpoint, Rod Speed — Normal, Withdraw (pulsing); Turbine Load, Tavg, Generator Output, Boron Concentration, Control Rod Position, ΔREF (steady)]


10. Confirm full power, with ΔREF within ±1.5 °F.

*You are finished when ΔREF stays in its range at full load.*

()10a. Check REACTOR POWER reads near 100 % and OUTPUT 100 MW.

()10b. Hold ΔREF within ±1.5 for 5 plant-minutes. If below −1.0, tap WITHDRAW; above +1.0, INSERT: one tap per degree off, up to 8 in one go, then wait a plant-minute. Above 100.5 % REACTOR POWER, limit WITHDRAW to one tap.

Note: The rods stop withdrawing at 103 % REACTOR POWER. If a tap does nothing, wait a plant-minute and tap again. If ΔREF stays below −1.0 °F with CONTROL ROD POSITION at 619 or more, set LOAD to 95 MW, warm to ΔREF +7.0 °F as in step 9, then set LOAD to 100 MW. You may see an alarm: Pressurizer Pressure Low, because the last LOAD increase cooled the water. This is normal.

Suggested time warp: 5×.

Note: This walkthrough ends here. The plant will cool as xenon builds up, and diluting the boron makes up for it.

Background

REACTOR POWER reads near 101 % because it counts only fission, the splitting of atoms. What is left after fission also gives off heat, called decay heat. That has not built up yet, so fission makes up the difference.

[HIGHLIGHTED: Insert, Withdraw, Rod Speed — Normal (pulsing); Reactor Power, Generator Output, Tavg, ΔREF (steady)]


## Notes — agent record, NOT step text

### 2026-12-23 — step 4 split in two (lane/raise4)

Owner feedback: "Startup Part 3 step 4 is very long.  consider breaking it up. -Tim". 4a to 4f stay step 4 (15 MWe); 4g to 4i are step 5a to 5c (30 MWe); old steps 5 to 9 are 6 to 10. Actions, order and grades unchanged. New text: both goal lines, 5's italic line and Background, the Pressurizer Pressure Low note on 4d, the pause sentences in 4f. The records below use the old numbers. Numbers: TUNING_LOG 2026-12-23-develop-t.

### 2026-12-23 — steps 8 and 9 name Pressurizer Pressure Low (lane/raise4, after lane/phys)

Re-measured on the pressurizer that loses heat: 4b about −9 °F (−8 before), 4e 1 to 2 plant-minutes longer (2 to 5), step 6's rods about 545 (550). 8c and 9b name Pressurizer Pressure Low. Step 9 declares it, so the clock keeps 5×: 65 s of real time, was 274. Numbers: TUNING_LOG 2026-12-23-develop-s.

### 2026-12-23 — steps 4 to 7: the climb band (lane/raise4)

4f, 4i, 5c, 6d and 7c grade ΔREF between −1.5 and +5.0 °F (−0.8 and +2.8 °C) for 30 plant-seconds; they were held within ±1.5 °F (±0.8 °C) for 2 plant-minutes. 4b waits at 10×, was 5×. Step 9 keeps the narrow band. Why: step 3's dilution warms the water about 3 °F (1.7 °C) a plant-minute, so the old hold made the reader insert rods against it. MEASURED, real seconds at the card's speeds: step 4 was 286–291 (menu start) and 446 (after the startup), now 90–95 and 118–127. Numbers and rejected designs: TUNING_LOG 2026-12-23-develop-r.

### 2026-12-19 — 9c: one WITHDRAW tap a set above 101 % (#963 round 2, lane/tapsets)

9c's ask ends "Above 101 % REACTOR POWER, tap WITHDRAW once."; its note opens "At 103 % REACTOR POWER the rods stop withdrawing, so near full power go one tap at a time." Why: at full load REACTOR POWER reads 101.4–101.6 % (fission only, no decay heat yet) and a 2-tap set met the 103 % power-range rod stop (#931's complaint) on 2/15 typical seeds and 4/15 chained. MEASURED with the clause, 15 seeds each: 0 cuts, step-9 power peak 102.14–102.34 %, end Tavg 579.6–580.4 °F, no step-9 alarm. Numbers: TUNING_LOG 2026-12-19-develop-f, round 2.

### 2026-12-19 — a set of taps, capped at 8; letdown "as soon as"; 590 °F in 8c (#963, lane/tapsets)

Every ΔREF rule (4a, 4e, 4g, 4h, 5b, 5c, 6a, 6c, 6d, 7b, 7c, 8c, 9c) now reads "one tap per degree off, up to 8 in one go, then wait a plant-minute" (8c: "per degree short"); 6a's note "Wait a plant-minute between sets of taps." is folded into its ask and cut. 4e, 4h, 5c: "press OPEN as soon as PRESSURIZER LEVEL is above 20 %"; in 5c that sentence now leads the note. 8c's note opens "Keep AVG COOLANT TEMPERATURE under 590 °F. After the taps, wait at 10× …" (4g's ruled caution; no setpoint — the nearest protection is the overtemperature ΔT rod stop and runback, DERIVED near 595–598 °F at 95–100 % power). The 40-word ask cap (run_checklist_pwr2 #741 sweep) cost two cuts: 4a "Below the band, leave the rods while BORON CHEM falls: the dilution warms the water." -> "Below it, leave the rods while BORON CHEM falls." (the note keeps the dilution); 8c "Warm the water ahead of full load:" -> "Warm the water:"; the 590 °F clause had no room in 8c's ask, so it went to the note.

Why (layman 2026-12-19): "one tap per degree off, a plant-minute apart" read as one tap a plant-minute trips step 4 on SG LO-LO at 58.9 / 59.8 plant-min (seeds 42 / 7, MEASURED, route `literal_pace` on the old card). The cap, MEASURED seeds 42/7/123/1/2 (routes harness, WR_DCAP sweep): typical route completes at every cap, 67.8–72.6 plant-min uncapped, 70.5–74.4 at 8, 83.6–86.9 at 5; step-8 Tavg peak 585.3–585.9 °F at every cap. Cold late step 5 (30 steps in at entry, no taps or letdown for 34 plant-min; route `cold_late_5`): uncapped trips on PZR level high 5/5 (63.3–63.6 plant-min); 8 completes 5/5, PZR peak 85.2–85.8 % against 87 %; 10 completes, 85.7–86.7 %; 5 and 6 trip on low pressure in the wait (their slower step 4 hands step 5 another plant). At 20 steps in all caps complete (uncapped PZR peak 85.9–86.2 %, 8: 81.1–81.5 %). Numbers and the step-9 rod-stop lottery: Diagnostic/TUNING_LOG.md, 2026-12-19-develop-f.

### 2026-12-19 — 4a: below the band, leave the rods (#962, lane/step4)

4a's ask is now "Check ΔREF on ROD CONTROL reads within ±1.5 °F before LOAD moves. Below the band, leave the rods while BORON CHEM falls: the dilution warms the water. Above +1.0 tap INSERT, one tap per degree off, a plant-minute apart." Its note adds "From the startup walkthrough it reads about −8 °F, and the dilution brings it into the band in about 5 plant-minutes." Why: the chain arrives at ΔREF −7.9 °F (−4.4 °C) with step 3's dilution already warming it; the old WITHDRAW taps (14 steps) left the water climbing 2–3 °F (1.1–1.7 °C) a plant-minute when LOAD went in, so 4d was relieved on 6/10 seeds and HEATUP RATE HI lit on 6/10. MEASURED, heatup -> startup -> raise, seeds 42/7/123/1/2/3/4/5/6/8: 4a ticks 4.8–5.4 plant-min in, power low 9.4–9.5 % (P-10 8 %), 4d earned 10/10, no HEATUP RATE HI (rate peak 69–96 °F/hr (38–53 °C/hr) against 100 (55.6)), no trip (98 °F/hr worst over the critic's 17 seeds). Its pulse is INSERT only, above +1.0 °F (critic round 1). Menu start: 4a met at entry, unchanged. Numbers and rejected variants: Diagnostic/TUNING_LOG.md, 2026-12-19-develop-c.

### 2026-12-19 — 4a no longer held: the 2026-12-18 hold tripped the chain (lane/holdgrace)

4a's ask and label are back to the pre-2026-12-18 text ("Check ΔREF on ROD CONTROL reads within ±1.5 °F before LOAD moves: …", "ΔREF within ±1.5 °F"), no `hold_s`. Held, the INSERT taps chased the chained plant's warm-up overshoot before LOAD: step-4 power fell to 6.3–7.8 %, under P-10 (8 %), the IR HIGH FLUX block dropped, and the LOAD raise tripped the reactor at 25 % on 6 of 10 seeds (CI run 50477520108 too). MEASURED unheld, heatup -> startup -> raise, seeds 42/7/123/1/2/3/4/5/6/8: 10/10 complete, step-4 power low 9.4–9.5 %, block held throughout. The cost, as before the hold: ΔREF peaks +10.5 to +13.4 °F after LOAD (Tavg up to 569.9 °F), 4d is `overtaken` on 6 seeds, HEATUP RATE HI on 6. Menu start, typical route, 7 seeds: leg 67.8–72.6 plant-min; overpull_60 72.9, late_pull_7 73.3; "About 70" stands.

### 2026-12-19 — the holds forgive readout noise; purpose 75 -> 70 plant-minutes (lane/holdgrace)

A `hold_s` row restarted its count on ONE out-of-band reading. ΔREF's readout noise is white, sigma 0.298 °F a 0.5 plant-s sample at 5× (reviewer, MEASURED), and the card says to tap only past ±1.0 °F, so a plant at +1.0 °F against the 1.55 °F edge restarted a 120 s hold on every try. The hold now forgives a spell of 2 plant-s or less outside the band (`InstructorLayer.HOLD_GRACE_S`); the count starts, and first ticks, only on an in-band reading. No step text changed. Typical route, 7 seeds: leg 69.5–73.3 plant-min (was 77.0–88.7), 4e ticks 11.9–19.3 min into step 4 (was 18–32); overpull_60 73.6, late_pull_7 69.9. The purpose line now says "About 70 plant-minutes". The card's progress line says "Waiting for the band" until the reading is in it.

### 2026-12-18 — 4a held 2 plant-minutes before LOAD (#960, e99d3575), recorded late

4a's ask went from "Check ΔREF on ROD CONTROL reads within ±1.5 °F before LOAD moves: …" to "Bring ΔREF on ROD CONTROL within ±1.5 °F and hold it there for 2 plant-minutes before LOAD moves: below −1.0 tap WITHDRAW, above +1.0 tap INSERT, one tap per degree off, a plant-minute apart.", and its label from "ΔREF within ±1.5 °F" to "ΔREF held within ±1.5 °F for 2 plant-minutes" (`hold_s: 120`). Why: the chain arrives 8 °F cold and a one-step difference in 4a's pull sent ΔREF to +4.56 °F after LOAD (the `overtaken` relief) and Tavg to 570.7 °F; held, the overshoot is tapped back before LOAD. Measurements in the commit. The step body above still shows the pre-2026-12-14 Tavg form of 4a/4e/4h; the live card is `ui/manual_procedures.js`.

### 2026-12-10 — warm before the last load increase (#931)

*(OWNER RULING, 2026-12-10, #931, on "I'd have it warm the plant before the last load increase and finish mid-band, leaving the 103% limit alone": "Yes")* Step 8 stops at 95 MWe, warms to 586 °F (308 °C), then takes LOAD to 100; step 9 ends on the settled temperature. Boron target 855 (was 860). Numbers: Diagnostic/TUNING_LOG.md, 2026-12-10-develop-a.

### 2026-12-09 — the climb from 507 / 920 ppm (#870)

*(OWNER RULINGS, 2026-12-09, #870: "Fix the startup boron plan (Recommended)", then "Re-derive low-power IC (Recommended)")* Boron target 860 (was 660). MEASURED: ends at bank 602 (menu) / 603 (chain), was 309 against an insertion limit of 439. The 885 ppm wait in step 6, with rods in against the dilution, keeps the bank off 627: without it the bank pins there in steps 7 and 8. The two insertion-limit alarms no longer come in. Wording is the agent's. Notes below that quote 660 / 663 / 719 ppm or bank 222-351 are history.


### Reconcile record — 2026-09-24, `exp/wt-raise` scratch lane (ported to the owner's step format)

*The previous file (the old format: step line = action, lettered lines = check-off labels) is in
git history: `git show HEAD~1:Blueprint/walkthrough_steps/03_raise_power.md`. It had no Notes.*

**Tally.** 12 step lines (count unchanged; no split, no fold), 17 lettered substeps, 33 check-off
lines. Every step number is unchanged, so every `pwr_raise_power:<n>` key in the tests still
names the same step.

**GOAL LINES — AGENT-DRAFTED FOR OWNER REVIEW** (all twelve are new; his old step line is now
each step's `a` action, word for word):

1. Confirm the plant the startup handed over is ready to climb.
2. Make sure the turbine is on line and taking steam.
3. Start the boron dilution that carries most of the climb.
4. Take the first stage to 30 MWe, rods leading and load following.
5. Take the second stage to 50 MWe the same way.
6. Take the third stage to 75 MWe the same way.
7. Take the fourth stage to 90 MWe with a smaller pull.
8. Take the last stage to full load and settle the temperature near 580 °F.
9. Confirm full power, with the boron dilution done.
10. Start giving back the reactivity xenon takes, rods first.
11. Give boron its first small dose as xenon builds.
12. Hold full power on program while xenon builds.

**How his words were restructured.**
- **Steps 4-8 split his step line at "then trim"**: `a` = "Hold WITHDRAW at MED about N steps,
  set LOAD to M MWe." (his words, his order: rods first, as his Background requires), `b` = "Trim
  AVG COOLANT TEMPERATURE into its band." (his old lettered line). His old lettered list read
  LOAD first and WITHDRAW third — that was the sim's drawing order, copied, and it contradicted
  his step line; the step line wins.
- **Why the pull and the LOAD share one substep.** The pull has no gradeable row of its own: the
  bank enters at 222-238 from the startup leg (INHERITED, its reconcile record), so no fixed
  CONTROL ROD POSITION reads "about 30 steps out" on every route, and the "Reactor following"
  row cannot sit under the pull alone — REACTOR POWER only reaches it once LOAD is in (MEASURED
  below). Three substeps with the power row under the pull would show an unticked pull the
  player might answer by pulling more.
- **Notes moved into the substep they belong to.** Step 4's note: its first sentence (MED) to 4a,
  the rest (the band, the direction, the 590 °F caution) to 4b. Step 7's note: its first sentence
  (the band, the smaller pulls) to 7a, the runback contingency to 7b. Every other step's note is
  its only substep's note. No sentence of his was changed or dropped.
- **Two check-off labels are new** (the `obs` form drew none): 1a "Plant in Mode 1, At Power" and
  12a "Still at full load, 100 MWe" (the same words steps 10 and 11 already use for the same row).
- **Three authored `wait_hint` strings came out of the pool**: step 3's ("The dilution keeps
  working between stages. Start it now.") and step 10's ("Xenon takes about two days to level
  off. Keep the pulls small.") both repeat their substep's note; step 11's moved into 11a's speed
  line. Steps with a `hold` of 180 s or more set `wait_hint: false`, so the app's generated speed
  line does not print a second rung under the substep's own.

**Grading: NO PREDICATE CHANGED.** Every `p`/`op`/`v`/`tol`, every `cmd`, `hold`, `past`,
`hl`/`hl_watch`, `control`/`target`, and the leg's `from`/`precond`/`prereq` are as they were.
What changed is structural only: steps 1 and 12 moved from the `obs` form's single `acc` to a
one-row `accs` (same predicate), and rows became `cont` check-offs of their substep. The stage
steps stay UNORDERED (no `accs_ordered`): the "Reactor following" and "Generator" rows need the
LOAD, and the power row can cross before the generator row (MEASURED, stage 5: power at 203 s,
generator at 252 s), so an ordered step could latch in the wrong order or wait.

**Measured 2026-09-24 on the full stack** (`low_power` IC, the shipped replay for steps 1-3, then
a player driving each stage; seeds 42 and 7; every row read on the TILE's instrument channel —
`instruments.tavg`, `.mwe_output`, `.power_range` — not `paramValue`'s truth):

| stage | pull (MEASURED, glance_rung) | LOAD -> "Generator" row | all rows met | AVG COOLANT TEMPERATURE at step entry | peak after LOAD |
|---|---|---|---|---|---|
| 4 (30 MWe) | 37.4 s at 1×, 7.5 s at 5× | 207-213 s | 225-264 s | 550.2-550.9 °F | 565.7 °F |
| 5 (50 MWe) | 39.9 s / 8.0 s | 211-216 s | 225-262 s | 562.2-564.2 °F | 579.8 °F |
| 6 (75 MWe) | 43.6 s / 8.7 s | 257-267 s | 281-314 s | 576.3-578.8 °F | **591.8 °F** |
| 7 (90 MWe) | 22.3 s / 4.5 s | 124-144 s | 157-159 s | 581.6-584.0 °F | 589.4 °F |
| 8 (100 MWe) | 11.1 s / 2.2 s | 101-110 s | 121-127 s | 581.4-583.6 °F | 586.5 °F |

Routes: rods first (his order) with a crude trim (2-step taps toward the band centre every
60 s), rods first with no trim at all, and LOAD first. **All three complete every stage; none
strands.** The untrimmed route leaves the bank at 351, the same as the replay (INHERITED
figure, re-measured here).

**TWO FINDINGS THIS PORT DID NOT FIX (grading unchanged, by the brief):**
- **Every `b` substep is met at step entry.** The temperature bands are wide (26-33 °F) and the
  previous stage's trim leaves the plant inside the next one (the entry column above). So `b`
  draws ticked before the player trims. The STEP is not hollow — it completes only when every row
  is true together, after LOAD — but the substep's tick is.
- **Stage 6 peaks over his own 590 °F caution on his own order**: 591.2 °F (seed 42, crude
  trim) and 591.8 °F (seed 7, no trim), 589.7 °F on the LOAD-first route. No trip on any route.

**SPEED PROVENANCE.**

| substep | rung | provenance |
|---|---|---|
| 1a, 2a, 3a, 9a, 12a | 1× | instant press or read (the rule: instant presses are 1×); 2a is a pick for the rare tripped-turbine route, where OUTPUT returns about 240 s after LATCH (INHERITED, #664) |
| 4a-8a | 1×, then 10× in `speed_text` | 1× MEASURED: at MED one rod step is 1.25 s of wall clock at 1× and 0.25 s at 5× (glance_rung), so only 1× leaves ~5 s to stop inside "about N steps". 10× CARRIED OVER: the 30 s rule on the steps' `hold: 480` gave 10×, and OUTPUT takes 101-267 plant-seconds after LOAD (MEASURED above) |
| 4b-8b | 5× | a PICK: a trim tap is one step at any rung, and a held INSERT (7b) runs 4 steps a wall-second at 5×, 8 at 10× |
| 10a | 1× | MEASURED: the 6-step pull is 7.3 s at 1× and 1.5 s at 5× (glance_rung). The old `hold: 3600` put the step on a 600× WARP rung by the 30 s rule; that line is now suppressed |
| 11a | 10× | CARRIED OVER (30 s rule on `hold: 600`) and MEASURED: worst true REACTOR POWER change in one 2.5 s glance 0.359 % at 10× (glance_rung) |

**Not verified.** No layman or browser playthrough of this leg in the new format. `glance_rung`
traces only a step's own `cmd` (the rod pull) and never issues the LOAD, so its power columns for
steps 4-8 are a rods-only plant and were not used. The 5× trim rung is a pick, not measured
against a player's trim. The tripped-turbine route through 2a was not re-run.

### Reconcile record — 2026-09-24 (b), load first

**Rulings.** *(OWNER RULING 2026-09-24, option selection, "Load first"; option text not
verbatim)*: "Rewrite steps 4–8: set LOAD, then withdraw rods to bring AVG COOLANT TEMPERATURE back
to program. This matches the sourced procedure and gives a lower peak (589.7 °F)." **"Relax the
caution"** for the "keep under 590 °F" caution (4b's note). Two more selections recorded here,
no text change: **"Accept all"** (the suggested time warps) and **"Accept as drafted"** (the goal
lines). The goal-line rewrite this ruling forces on steps 4-8 supersedes "Accept as drafted" for
those lines only.

**Source.** NRC Westinghouse Technology Systems Manual Section 19.0 Plant Operations, ADAMS
ML11223A342, Appendix 19-1 "Plant Startup from Cold Shutdown", step 22: "Increase generator load
at the desired rate while maintaining Tavg with manual rod control."

**Every rewritten line (old → new).**
- purpose: "Rods lead, turbine follows: pull rods, raise LOAD to match, then trim AVG COOLANT
  TEMPERATURE back into its band." → "The turbine leads, rods follow: raise LOAD, then withdraw
  rods to bring AVG COOLANT TEMPERATURE back into its band."
- 4 goal: "…rods leading and load following." → "…load leading and rods following."
- 4a–8a: "Hold WITHDRAW at MED about N steps, set LOAD to M MWe." → "Set LOAD to M MWe."
  (30 / 50 / 75 / 90 / 100 MWe; the load, generator and power check-offs stay under `a`).
- 4b–7b: "Trim AVG COOLANT TEMPERATURE into its band." → "Hold WITHDRAW at MED about K steps to
  bring AVG COOLANT TEMPERATURE back into its band." K = 20 / 20 / 35 / 25 (the pull was 30 / 32
  / 35 / 18).
- 8b: "Trim AVG COOLANT TEMPERATURE onto 578 °F." → "Hold WITHDRAW at MED about 20 steps to
  settle AVG COOLANT TEMPERATURE on 578 °F." (the pull was about 9).
- 4a's note "MED is the middle rod speed…" moved to the front of 4b's note (it is about the pull).
  7a's note "The band is near 575 °F… stops the rods." moved to the front of 7b's note.
- Suggested time warp: every `a` is now 1× (an instant press); every `b` is "1× for the pull; 10×
  once it is done, while OUTPUT and the temperature settle." (was: `a` 1× then 10×, `b` 5×).
- 4 Background: "Pulling rods first raises power and warms the water; raising LOAD then draws
  more steam and cools it back. Doing it in that order means the temperature is approached from
  above rather than dragged from below." → "Raising LOAD draws more steam and cools the water;
  colder water adds reactivity, so REACTOR POWER follows the turbine up by itself, but the
  temperature sags on the way. Pulling rods then warms the water back up into its band. Doing it
  in that order, the rods answer what the temperature gauge shows instead of guessing ahead of the
  turbine."
- 5 Background: "Same order as the last stage: rods, then LOAD, then trim." → "Same order as the
  last stage: LOAD, then rods."
- 6 Background: "If the temperature reads below the band, you led with LOAD instead of rods: pull
  more steps before you add more megawatts." → "If the temperature is still below the band once
  the pull is done, the pull was short: withdraw a few more steps before you add more megawatts."
- 8 Background: "A small pull, then the last 10 MWe of LOAD, then the trim." → "The last 10 MWe
  of LOAD, then a smaller pull to bring the temperature back up."
- 10's first check-off: "CONTROL ROD POSITION above 355" → "above 351" (see Grading).
- Outside this file, word for word in both places: `02_mode3_to_mode1.md` step 18's Background
  and the pool's `pwr_startup` last step, "From here the climb to full power is rods leading and
  the turbine following." → "…is the turbine leading and the rods following."

**Kept, still true under load first:** the 5-8 goal lines (7's "smaller pull": 25 after 35), 6's
first two sentences, 7's whole Background and runback note, 8's last two sentences.

**The caution stays at 590 °F.** Relaxed by ruling; the measurement does not need a higher
number. No load-first route comes within 7 °F of it: player 579.6 °F, the card's literal counts
582.6 °F (table). The 589.7 °F in the ruling's option text was the previous record's load-first
route, on the old pull counts.

**Grading.** Row order and every predicate unchanged (accs[3] is still the temperature row).
- **Steps 4-8 are now `accs_ordered`.** The temperature row can tick only once LOAD, OUTPUT and
  REACTOR POWER are in. Before, it was met at entry on every stage, so `b` drew ticked before the
  player pulled (the previous record's finding). Now it is met at entry on no stage, both routes,
  both seeds, and every row is met at the same second as on the unordered run.
- **Step 10: `> 355` → `> 351`.** The replay's climb now arrives at 347, where 10a's 6-step pull
  reaches 353 and the step stranded on every route of `run_walkthrough_routes` (180 plant-min,
  bank 353). 351 is arrival + 4, the rule the old bound was set by. A player's own climb arrives
  at 348 / 352; from 352 the row is met at entry and the step still waits on its temperature row.
- **"Reactor following" can be met with no pull at all.** LOAD alone: REACTOR POWER 32.1 % at
  stage 4 and 51.5 % at stage 5, the temperature falling 549.7 → 544.2 °F and 549.4 → 541.8 °F.
  A player who never pulls finishes stage 4 by 0.1 °F over its 549.5 °F floor and is held at
  stage 5 with every row but the temperature ticked. That is what `b` grades now.
- **The replay:** the step `cmd` is the LOAD; the pull is `replay_then` on accs[0], one tick
  later (`test/procedures_harness.js` now reads a cmd row as met once issued; before, only a
  bagged row could name the milestone).

**Measured 2026-09-24 (b)**, full stack, `low_power`, live checklist, TILE channels, seeds 42 / 7
(`inbox/rp_load/measure.js`, local). PLAYER = LOAD, then WITHDRAW at MED while the tile reads more
than 0.5 °F under its band centre. CARD = LOAD and the card's K in one go (what the replay and
the route gate do).

| stage | route | rod steps | AVG COOLANT TEMP at entry | trough after LOAD | peak | every row met |
|---|---|---|---|---|---|---|
| 4 (30 MWe) | player | 22 / 21 | 549.7 / 549.4 °F | 549.3 / 549.4 °F | 558.0 / 557.8 °F | 227 / 231 s |
| | card (20) | 20 | 549.7 / 549.4 | 549.3 / 549.4 | 558.9 / 558.8 | 231 / 231 s |
| 5 (50 MWe) | player | 20 / 17 | 557.9 / 555.9 | 556.9 / 556.1 | 563.0 / 563.5 | 234 / 232 s |
| | card (20) | 20 | 556.7 / 556.7 | 556.4 / 556.6 | 568.0 / 568.1 | 230 / 232 s |
| 6 (75 MWe) | player | 35 / 38 | 563.0 / 562.5 | 563.1 / 562.2 | 572.0 / 571.9 | 290 / 288 s |
| | card (35) | 35 | 564.4 / 564.4 | 563.9 / 564.0 | 581.7 / 581.5 | 290 / 288 s |
| 7 (90 MWe) | player | 26 / 28 | 571.0 / 571.2 | 570.6 / 570.4 | 575.9 / 576.0 | 159 / 163 s |
| | card (25) | 25 | 571.9 / 572.3 | 570.8 / 570.1 | 580.8 / 580.5 | 163 / 163 s |
| 8 (100 MWe) | player | 18 / 21 | 575.4 / 576.1 | 575.6 / 575.7 | 579.3 / 579.6 | 130 / 126 s |
| | card (20) | 20 | 577.3 / 576.0 | 575.5 / 575.6 | 582.6 / 582.4 | 129 / 124 s |

"About K steps" is the player's count rounded. Bank at the end of stage 8: player 348 / 352, card
347. The pull at MED is 1.25 s a step of wall clock at 1× (the previous record's glance_rung
figure), so 20 steps is about 25 s and 35 about 44 s — DERIVED, not re-measured.

**For comparison, same harness, seed 42:** the OLD authored route (rods 30/32/35/18/9 and LOAD in
the same tick) peaks 590.3 °F at stage 6; rods FIRST, LOAD once the bank stops, peaks 579.9 °F
there. So the lower peak comes from pulling to what the gauge shows, not from the order alone: the
card's literal 35 steps after LOAD peaks 581.7 °F, higher than rods-first with the same 35.

**Not verified.** No layman or browser playthrough. `b`'s 1× / 10× rung is carried from the old
`a` line, not re-run through glance_rung. The player model chases the tile band centre with
1-step MED taps; a player who holds WITHDRAW for the stated count is the "card" row. "About 1
plant-hour" in the purpose was not re-measured. The tripped-turbine route through step 2 was not
re-run. `Manuals/01` still reads "Rule of thumb: Rods lead up; turbine leads down." — not edited
here (it goes through the manual revision process).

### Reconcile record — 2026-09-25, workbench lane (cross-leg review, no ruling needed)

- Board words, extending the 2026-09-24 startup ruling ("use the board's"): check-off, precondition
  and prerequisite strings say "MW" (the OUTPUT tile and LOAD box print MW), and the trip-block rows
  "read BLOCKED" (the panel button's word). Goal lines, Background and `target` keep "MWe".
- Step 10 `target` "coming up off 351" → "off 347", and the pool `outcome` "about 357 of 627" →
  "about 353". MEASURED 2026-09-25, `run_walkthrough_routes --leg=pwr_raise_power --route=typical`:
  bank 347 at step 9, 353 after step 10's 6-step pull, 353 at the leg's end (26.8 plant-min). 351
  stays as step 10's graded floor (arrival + 4, record (b)).

### Reconcile record — 2026-09-25, `exp/v5-ct` scratch lane (layman pass 4, the chained plant)

**AGENT-DRAFTED FOR OWNER REVIEW — every line below changed his text or his grading.** Measured with
`run_walkthrough_routes` (live checklist, full stack, seed 42): the preset route (`low_power`) and
the new **chain** route (all six legs on one plant, the way "Next ▸" hands it over).

- **Why the chain differs.** The preset carries 10 %-power xenon; the startup hands over a
  xenon-free plant at 718.7 ppm, so step 3's move is 59 ppm, not 24, and BORON reaches 660 about
  33 plant-min after it is set (659.8 ppm at +15 min into step 10, measured). Step 3a's note
  now says so.
- **4b–8b: "Hold WITHDRAW at MED until AVG COOLANT TEMPERATURE is back in its band, about N
  steps."** (was "Hold WITHDRAW at MED about N steps to bring …"). 4b's note adds "Read the gauge,
  not the count…". The OLD card's fixed counts on the chain trip the reactor on
  overtemperature-delta-T at step 9, 45.2 plant-min (injection `chain_count_pulls`). A gauge-follower
  nets 21 / 16 / 25 / 22 / 12 steps on the chain and 23 / 12 / 37 / 28 / 19 on the preset.
- **Step 8: the "CONTROL ROD POSITION above 300" check-off is gone**, and 8b gains a note on the
  103 % rod stop (engines/pwr2/pwr2_protection.js, power range high flux rod stop, "power range
  power > 103%", ML11223A252). The bank reached 318 (chain) and 346 (preset) on the gauge route,
  so the row did not strand there; it stranded the reviewer at 299 after his own 3-step pull at
  stage 6. With the temperature row and a fixed boron, it adds nothing but a route.
- **Step 9: BORON row `< 680` → `< 663`** (label unchanged, "down to its 660 ppm setting"), and 9a's
  note adds "Come from the startup walkthrough … hold INSERT a few steps whenever it rises above
  its band." Chain: 9.0 plant-min in the step, 12 steps inserted, Tavg 578.0–581.1 °F. Preset: 0.1
  min, nothing to insert.
- **Step 10: "CONTROL ROD POSITION above 351" → a command check-off, "Rods withdrawn a few steps"**
  (any control-rod press ticks it, INSERT included: the runtime matches the rod family, not the
  direction). Target "coming up off 347" → "coming up". The old row on the chain strands at the
  3-hour bound (injection `chain_step10_bank`); the reviewer needed 16 pulls over about 5
  plant-hours. "ROD LIMIT LO-LO is lit" → "The Control Rods — Insertion Limit alarm (ROD LIMIT
  LO-LO) is up" (the Learning and Industry labels in `layers/control/pwr_control.js`).
- **Step 11:** "not the whole 43" → "not the whole 43 ppm still to come (660 down to 617)".

**Not fixed, needs a ruling (the chain seam).** Steps 10–11 pull 6 steps and dose 10 ppm on a
xenon-free chained plant that is already on its band: the leg ends at 589.7 °F (preset: 583.4 °F),
and lowering power from there peaks at 600.3 °F. Either the preset is rebuilt xenon-free (engine
initial condition) so this leg's numbers are measured on the plant the startup hands over, or steps
10–11 become conditional on the temperature being below the band.

**Not verified.** No browser or layman re-run of this text. Seed 42 only for the chain.

### Reword and re-measure record — 2026-09-25, `exp/w6-raise` scratch lane

**Two OWNER RULINGS, 2026-09-24, option selections (option text, not verbatim — Hard Rule 11):**
**"Rebuild the preset"** ("Make the low-power starting condition match what the startup walkthrough
actually hands over (no xenon), and re-measure raise power's numbers.") and **"Yes, all five"**
(restyle this file into the what / why / how shape of `02_mode3_to_mode1.md` record (h)).

**A. The preset.** `low_power` (`engines/pwr2/pwr2_engine.js`) now seeds iodine and xenon at zero
and the bank at 222. MEASURED at the start of this leg on the chained route (heatup, then startup,
one service, seed 42): xenon 0.008 % of full-power equilibrium, bank 222, 718.7 ppm, 10.0 MWe,
Tavg 547.6 °F and still rising (STARTUP RATE +0.05 DPM). The rebuilt preset boots 718.5 ppm at
the programme Tavg, 550.3 °F, and holds 550.5 → 550.0 °F over its first hour. Before: 17.2 %
xenon, bank 227, 683.8 ppm.

**Numbers, re-measured** (`run_walkthrough_routes`, live checklist, full stack, seed 42; preset
route vs chain route; the two now agree):

| | before (preset / chain) | after (preset / chain) |
|---|---|---|
| step 3 move | 24 / 59 ppm | **59 / 59 ppm** |
| 719 → 660 ppm arrives | — | 663 ppm at 24.1 plant-min, 660.5 at 25.2 (preset, dilution alone) |
| gauge-route net pull, stages 4–8 | 23/12/37/28/19 (old record) / 21/16/25/22/12 | **23/12/24/22/12 / 21/16/25/22/12** |
| step 9 time, rods inserted | 0.1 min, 0 / 9.0 min, 12 | **8.1 min, 9 / 9.0 min, 12** |
| bank after step 9 / after step 10 / leg end | 346 / 357 / 358 · 306 / 315 / 318 | **306 / 316 / 318 · 306 / 315 / 318** |
| leg end Tavg, time | 586.0 °F, 27.2 min / 589.7 °F, 36.8 min | **589.7 °F, 35.5 min / 589.7 °F, 36.8 min** |

Text moved with it, word for word in this file and the pool: 3a note "near 719, not 684 … about 35
plant-minutes" → "near 719, so the move is 59 ppm … about 25"; 3 Background "this 24 ppm move takes
about ten plant-minutes, and a 10 ppm trim later takes about the same again" → "this 59 ppm move
takes about 25 plant-minutes, and a 10 ppm trim later takes about ten"; the stage counts 20/20/35/25/20
→ **20/15/25/20/10** (the gauge route's nets, rounded); 9a note drops "Come from the startup
walkthrough and"; 10 Background "about 250 steps … roughly 56 °F" → "about 290 steps … roughly
110 °F"; 11 Background "about 250 steps" → "about 290"; 11a note "to near 587 °F; xenon then takes
it back down" → "to near 590 °F; xenon takes hours to take it back"; 12 Background "the first 56 °F"
→ "the first 110 °F or so"; pool `outcome` "about 353 of 627 … about 250 steps, roughly 56 °F" →
"about 318 … about 290 steps, roughly 110 °F".
- **The 110 °F**: static reactivity, `hot_full_power` state, bank 318 → 606 = **1907 pcm**, at the
  plant's own 9.98 pcm/ppm and 0.567 °F/ppm. **The old 56 °F was wrong on the old preset too**: the
  same calculation gives 353 → 606 = 1600 pcm = **91 °F**. It had multiplied the steps by the
  top-of-bank worth (0.22 °F a step), which its own pool comment said is 2.3× too small at 357.
- Step 9's `< 663` BORON row and step 10's "near 580 °F" row are unchanged; both routes meet them.

**MEASURED, NOT FIXED — NEEDS A RULING: steps 10–11 overheat a xenon-free plant, now on BOTH
routes.** After the leg completes (preset, no further input): 589.7 °F → **601.6 °F at +19.5
plant-min**, and the plant **runs the turbine back from 100 to 80.7 MW** (6 min after the leg ends),
holding ~601 °F for the hour measured. Counter-case, the same route with steps 10 and 11 deleted:
Tavg **579.7 °F** 30 plant-min after step 9, on its band. So "lifts about 5 °F … xenon takes hours
to take it back" is true as far as it goes; what it leaves out is the runback. The previous record's
option (b), making 10–11 conditional on the temperature being below its band, is the fix; it was
not selected because (a) was expected to settle it, and it does not.

**The authored replay** (`run_checklist_pwr2`, fixed pulls): on the xenon-free preset its old
20/20/35/25/20 pulls trip the reactor on overtemperature-delta-T at step 8 (the `chain_count_pulls`
finding, now on the preset too). Its `replay_then` pulls moved to the card's **20/15/25/20/10**: no
trip, every stage row met. **One red left, tracked, pending the ruling above:** step 10's
temperature row reads **586.9 °F** at the end of the replay's hour, over the row's 585.3 °F edge —
the same steps 10–11 overheating. A replay-only INSERT at step 9 cannot fire (step 9 has no hold).

**B. The restyle (phase 1, this file only; the pool keeps its old shape).** 12 steps, numbering
unchanged; every step gains a one-line italic WHY (agent-drafted, for owner review); every substep
opens with a verb and is its own check-off. Check-offs **32 → 32**: four new (1b, 1c, 3a, 12b) and four pairs of rows now share one check-off (4c, 5c, 6c, 10b). Time warp: once per step, per substep in 4–8 (1× / 1× / 10×). "MWe" kept in goal
lines (ruled "leave"); board strings say MW.

**Substep ↔ grading row, for the phase-2 bring-down:**
- 1a = the Mode 1 row. **1b, 1c: no row — need an acceptance in phase 2.**
- 2a = `turbine_tripped`; 2b = `mwe_output > 8`.
- **3a: no row — needs an acceptance in phase 2** (ON lit); 3b = the `set_auto_setpoint 660` cmd row.
- 4a–6a = the LOAD cmd row; 4b–6b = the temperature row; **4c–6c = TWO rows each** (generator,
  reactor following) on one check-off. ⚠ In the pool these two rows sit BEFORE the temperature row
  in `accs_ordered`, so the substep order (pull, then check) and the grading order disagree: phase 2
  must move one of them.
- 7a = LOAD; 7b = temperature; 7c = generator (same ordering note).
- 8a = LOAD; 8b = temperature; 8c = generator; 8d = `control_bank_steps < 600` (same ordering note).
- 9a = `power_pct > 96` (OUTPUT has no row of its own); 9b = `boron_ppm < 663`; 9c = the temperature row.
- 10a = the rod-press cmd row; **10b = two rows** (load, temperature) on one check-off.
- 11a = `boron_ppm < 655`; 11b = the load row.
- 12a = the load row. **12b: no row — needs an acceptance in phase 2.**

**Manuals** (pending Rev 22, items (h) and (i)): `09` §11.0's `low_power` column (bank 222, boron
719, xenon 0; the gated rows re-booted by `run_manual_setpoints`) and `12` §7.3's 30 MWe load-ramp
table, re-measured on the new preset: Tavg low 534.9 → **533.0 °F** (4 min 35 s), level low
21.7 → **20.6 %** (3.6 points clear of the 17 % cut), settling 536.0 → **534.4 °F**; the old preset
re-run on the same script reproduces the old figures (534.8 °F, 21.5 %).

**Not verified.** Seed 42 only. No browser or layman playthrough of the restyled text (the pool
does not carry it yet). Decay heat is still seeded at the 10 % equilibrium (0.60 %) where the
startup hands over 0.29 %; the routes converged without it, so it was left. The WHY lines are
drafted, not measured claims, except step 3's 25 plant-minutes.

### Ruling and bring-down record — 2026-09-25 (b), `exp/w6-raise` scratch lane (phase 2)

**OWNER RULING 2026-09-24/25, option selection "Make them conditional"** (option text, not
verbatim: "Pull or dose only when AVG COOLANT TEMPERATURE is below its band; the check-off becomes
'on band and at full load'."). Steps 10 and 11 now ask for a pull or a dose ONLY below the band;
both grade the temperature row (near 580 °F, 574.5 to 585.3) and the load row, and carry
`press_expected` (a real conditional press). The replay issues nothing on either (was a 6-step pull
and a 650 ppm dose). 11a's "set the BORON target 10 ppm lower" replaces "set 650"; 12b now says
"part-way out, below 600" and grades it, since the bank no longer rises by instruction.

**Measured** (`run_walkthrough_routes`, seed 42, full stack, live checklist):

| | preset | chain |
|---|---|---|
| leg ends | **580.5 °F**, bank 306, 25.7 plant-min | **581.2 °F**, bank 309, 27.0 plant-min |
| steps 10–12 | met on arrival, 0.1 min each (listed `entry_met`) | same |
| lower power peak (chain) | — | **593.0 °F** (was 600.3 °F) |

The runback is gone: with 10–11 asking for nothing on an on-band plant, the leg's end is the plant
of the earlier "10–11 deleted" run, 579.7 °F 30 plant-min on and no turbine cut (record (a) above).
Gauge-route net pulls, stages 4–8: preset 24/9/28/18/14, chain 27/12/26/18/13 (card "about"
20/15/25/20/10, unchanged).

**Phase 2: the pool brought down to this file.** Every step has `aim` (the italic line) and the
step-level `speed_text` where its substeps share a rung (1–3, 9–12); 4–8 keep per-substep speeds.
Script-compared, file vs pool: text, aim, every substep `ask`, notes, speed lines and Background —
**identical, 12 steps** (the comparator was injected with three edits and reported 7 differences).
- **The four new check-offs are graded**: 1b `feed_coupled`, 1c `ir_high_blocked` +
  `pr_low_setpoint_blocked`, 3a `boron_auto_on`, 12b `tavg_c` + `control_bank_steps < 600`.
  Injection-proved on the live runtime from `low_power`: SG FEED to MANUAL unticks 1b, each
  unblock unticks 1c, and 3b stays unmet until the press.
- **The 4–8 ordering is resolved by making 4b–8b a rod-press row** (`rod_nudge`, any control-rod
  press), and moving the temperature row into c under the OUTPUT check, graded after it. Grading
  order now equals text order: LOAD, pull, then OUTPUT / power / temperature. Measured: a LOAD
  with no pull leaves 4b unmet after 300 plant-seconds (rows 1 0 0 0 0).
- 3b is cmd + `p` (`boron_target_ppm ~ 660`), so the #697 sweep no longer reads 3a's lamp as the
  press's own state; `pwr_raise_power:3` leaves its no-observable-state list.
- Retired injection `band_transient_pass`: with the temperature row a `cont` graded after OUTPUT,
  the transient tick it guarded cannot light Continue, and no placement of a narrowed band made it
  tick at all on the xenon-free plant (measured four ways). `no_latch_9a` still proves the detector.
- "a few steps" (run_style W12) → "3 steps at a time" (9) and "3 to 6 steps" (10): the gauge route
  inserts in 3-step pulls, 9 to 12 in all.

**Not verified.** Seed 42 only. No layman or browser playthrough of the reworded text
(`verify_e2e_ui` and `verify_manual_follow` pass). The stage counts were not re-rounded to the new
nets (stage 5 measures 9 / 12 against "about 15").

### Cross-leg quality pass — 2026-09-25, workbench-f

- **Step 1: trips are "blocked"** *(OWNER RULING, 2026-09-25: "A", on the pass-5 text: the
  startup trips are "blocked", matching the panel's BLOCKED)*. The italic line now ends "with its
  startup trips blocked"; the Background says "Both startup trips have to be blocked. Left live,
  the climb trips at 25 %, then 35 %." ("Left live" is `pwr_startup` 15/16's wording.)
- **Step 12: "programme" → "program"** (US spelling, as everywhere else on the card).
- **Pool-only labels name the tile**: `Generator at N MW` → `OUTPUT N MW`, `Generator above 8 MW` →
  `OUTPUT above 8 MW`, `Load target set to N MW` → `LOAD set to N MW`, `Reactor following, near
  N %` → `REACTOR POWER near N %`, `Still at full load, 100 MW` → `OUTPUT still 100 MW`, `BORON set
  to 660 ppm` → `BORON target reads 660 ppm` (the cooldown's and startup's form). Grading unchanged.
- **`act_first` not authored.** 4c-8c (10×) are checks, not presses; 4b-8b are presses at 1×.

### One boron ON check — 2026-09-25, workbench-f

*OWNER RULING, 2026-09-25, selected "Take all defaults" (option selection, not verbatim; relayed by the coordinator)*, item 3: the boron ON check reads the same in every leg. 3a is now "Check ON is lit on the
BORON card. If ON is not lit, press ON." (was "Check BORON ON is lit. If it is not, press ON.").
The cooldown's 1a wording minus its "BORON STATUS reads BORATING" clause: this leg dilutes (the
status reads DILUTING), and since the cooldown's ON-first swap the status only moves after the
target is set, so the clause went to the cooldown's target substep. Grading unchanged.

### Layman pass 5 record — 2026-09-25, workbench-g

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-25_LAYMAN_PASS5.md`. 4b's note: "The gauge keeps rising about 2 to 5 °F after you let go" — chain route overshoot after release, stages 1-5: 5.3 / 5.0 / 3.2 / 2.6 / 1.8 °F; the reviewer's stage 1 went to 563 °F. The tile's green band is real at power (17 of 178 px, `#74dc9c`, headless capture at 580 °F). 9b now reads "663 ppm or below", its grading threshold (`< 663`, pass 4's settling margin); it had said 660 and ticked with the tile on 663.

### Layman pass 6 — 2026-09-26, workbench-a (AGENT-DRAFTED, not owner-ruled)

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS6.md`. 8c grades 573–583 °F (was 563–592): "settle on 578" was ticking at 564–567. 10a names 575 °F and says repeat until it reads 575 or more (it graded 574.5–585.3 against "its band", which steps 8–9 had defined as 563–592). The conditional ruling (2026-09-25, "Make them conditional") stands: an on-band plant is met on arrival. The OWNER may prefer different wording — this is the agent's. 5b forewarns Approaching Insertion Limit. Bank arithmetic: "about 300 steps" (routes end 297–308; reviewer 296).


### Layman pass 7 record — 2026-09-26, workbench-b (AGENT-DRAFTED: 4b-8c)

Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS7.md`. 4b-8b were a press-only "Rods
withdrawn" check-off; with stage 4 ending hot (562.8 °F) stage 5 never sagged below its band and 5b
waited on a press the text argued against. Each `b` is now the temperature check-off 4c-8c carried
(bands unchanged), conditional as 10-11 are (ruling 2026-09-25, "Make them conditional"), and paced
"in pulls of about 5 steps, one plant-minute apart": tile rise after release 2.1-2.6 °F against
5.0-7.5 °F held (reviewer 13 °F). Counts 20 / 20 / 25 / 15 / 15 (stage 5: preset 15, chain 20). 5b forewarns
Pressurizer Pressure Low, 6b Insertion Limit. Suggested speed 5×. The wording is the agent's.

### Layman pass 8 record — 2026-09-26, workbench-d (AGENT-DRAFTED: wording only)

- Rod estimates widened to what was measured (two layman rounds + the chain gate): 4b 5 to 20
  (5/15/15), 5b about 10 (10/10/10), 6b 20 to 25 (20/20/25), 8b 15 to 25 (25/13/25). 7b unchanged.
- 4b-7b Notes say the check-off band is wider than the green band ("aim for the green, not the
  tick"): the reviewer ticked 6 at 559-560 °F against a green band near 570.
- 12's Note no longer promises a wait the card does not make: on the chain, 10-12 tick in 0.1
  plant-min each at 580 °F, which is honest under the conditional-step ruling. Record: `Diagnostic/CHECKLIST_PLAYTEST_2026-09-26_LAYMAN_PASS8.md`.

### Xenon steps removed — 2026-09-26, workbench-e (owner directive and selection, quoted below)

*(OWNER DIRECTIVE, 2026-09-26: "I don't think dealing with xenon should be a part of these
walkthroughs. That's for a different walkthrough.")* Then the owner selected option **"C"** (option
text, not his words — Hard Rule 11): replace steps 10-12 with ONE closing note, no action asked,
pointing to a future xenon walkthrough; keep the explanation-only mentions (stage 5's and step 9's
Background). **This supersedes the 2026-09-25 "Make them conditional" ruling on steps 10-11.**

- Steps 10 (rod give-back), 11 (first boron dose) and 12 (hold full power while xenon builds) are
  gone; the leg is 9 steps and ends on step 9.
- Step 9's Note gains the closing sentence; its Background drops "The next step is how you get from
  here to there." The end card (`outcome`) says xenon is a separate walkthrough.
- Step 12's check-offs were already graded earlier, so none moved: OUTPUT 100 MW (9a), CONTROL ROD
  POSITION below 600 (8d), the temperature (8b 573-583 °F, 9c 563-592 °F).
- Route gate: `entry_met` '#10'/'#11', the chain's '#10' band-floor pull and injection
  `chain_step10_bank` retired with their step; `raise_old_settle_band` keeps its step-8 half.

### Re-walk record — 2026-09-26, `exp/807e1` (#807 item 2, the boron makeup-path holdup)

Re-measured on the holdup plant (seeds 42/7/123 and the chain) and re-authored to it; highlights moved
to the pressed button (`Load Setpoint`, `Boron ON`, `Turbine — Latch`, `Insert`) with the card on the
steady ring. Every number and why: `Diagnostic/TUNING_LOG.md`, session `2026-09-26-develop-h`.

### Review fix — 2026-09-26 (807g, #807 read-only review item 5)

Step 3's goal line "BORON reads 660 ppm" -> "BORON target reads 660 ppm" (step 3 sets the box; the
concentration arrives about 45 plant-minutes later), and step 9's "BORON at or below 660 ppm" -> "BORON
663 ppm or below", the number 9b grades. MEASURED, typical route: 9b ticks on 662.8 / 661.9 ppm (seeds
42 / 7), which the whole-ppm tile draws as 663 / 662. Grading unchanged.

### Concise pass — 2026-10-02 (#819)

2026-10-02 (#819): concise pass, owner directive 2026-10-01 ("we dont need to hide the background. we just need to clean up the steps and subtext to be more streamlined and concise."). Words/step 216 -> 156 (1946 -> 1403 over 9 steps; step line through Background, HIGHLIGHTED lines excluded). No predicate, target, band, hold, command, highlight or step/substep count changed; the pool is brought down word for word (script compare). pool-only paragraph kept: step 4 Background "Real plants switch rod control to automatic near 15 %; this simulator keeps rods manual by design." (was in the pool, missing from this file). Step 1 note removed (draft).

> **Record (2026-12-13, #873, lane/turbp).** The governor valves now limit the steam, so a cool plant cannot reach its load: the GOVERNOR goes to 100 % and OUTPUT stops short. 8b–8d reordered: the OUTPUT 95 MW wait now follows the warm-up, because the pulls belong to the warm-up row and a xenon-cooled plant (dawdle_8, MEASURED 50.9 MWe at 473.6 °F, bank 577) stranded on the OUTPUT row when it came first. 8f (OUTPUT 100 MW) is relieved when GOVERNOR reads 100 % (graded on the GOVERNOR instrument at 99 %, which a pinned valve reads 99.53 to 100; it holds only while the governor still reads it, so an earlier pinned spell cannot skip the row on a plant since warmed); step 9's note is the way back for the player who skipped the warm-up (cool_landing, MEASURED 96.5 MWe at 568.1 °F).

### Step 4, Continue left lit for hours, 2026-12-24 (lane/rc1)

A tick now goes off when OUTPUT sinks again. MEASURED, route `dawdle_5` (110 plant-minutes on a lit Continue, seed 42): xenon cools the water, all rods are out at 627, OUTPUT reads 96.4 MW and step 4 had no way on. Its last check is relieved when the GOVERNOR is at 100 % and OUTPUT reads 95 MW or more, or the rods stand at 619 or more; step 5 warms the plant, and the leg completes. The tick passes to the relief without a gap, so Continue stays lit (route `pause_5`: step 5 went dark after 44 plant-minutes before). Injection `raise_no_relief_4`.
