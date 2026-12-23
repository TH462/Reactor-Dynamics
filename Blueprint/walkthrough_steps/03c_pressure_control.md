# Pressure control

**Walkthrough id: `pwr_pressure_control`  ·  6 steps** (#878, 2026-12-22)

> Same format as `03b_hold_power.md`. Stands alone: no leg hands over to it and it hands over to none.

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

---

1. Switch both pressure controls off and see that pressure holds.

*Turn AUTO off first, so every change after this is one you made.*

()1a. Press OFF under HEATER on the PRESSURIZER (PZR) card.

()1b. Press OFF under SPRAY on the same card.

()1c. Watch PRIMARY PRESSURE for a plant-minute: it holds near 2235 psi.

Suggested time warp: 10×.

Suggested time warp: 1×.

Background

The pressurizer is a tank with water below and steam on top, and that steam sets the pressure for the whole coolant loop. Boil some water and pressure rises. Condense some steam and it falls. If neither happens, the pressure slowly falls, because the tank loses a little heat to the room.

[HIGHLIGHTED: Pressurizer Heater — Off, Pressurizer Spray — Off (pulsing); Pressurizer Heaters (PZR), Pressurizer Spray (PZR), Primary Pressure, Subcooling Margin (steady)]


2. Lower the pressure to 2200 psi with spray.

*Spray works fast. This takes about half a plant-minute.*

()2a. Press MANUAL under SPRAY. The box reads 50 %.

()2b. When PRIMARY PRESSURE reads 2200 psi, press OFF under SPRAY.

Note: If you pressed OFF too early and pressure stays above 2205 psi, press MANUAL again, then press OFF at 2200 psi. If an alarm lights near 2150 psi, Pressurizer Pressure Low, pressure has gone too low. Press OFF at once. The next step brings pressure back.

()2c. Check SUBCOOLING MARGIN fell with it: from 43 °F to 41 °F or lower.

Suggested time warp: 1×.

Background

Spray is cooler water from the coolant loop, sprayed into the steam. The steam condenses and pressure drops. Water boils at a lower temperature when its pressure is lower, so SUBCOOLING MARGIN, the gap between the coolant and boiling, shrinks too. The purpose of pressure control is to keep that gap.

[HIGHLIGHTED: Pressurizer Spray — Manual, Pressurizer Spray — Off (pulsing); Pressurizer Spray (PZR), Primary Pressure, Subcooling Margin (steady)]


3. Raise the pressure again with the heaters.

*You press the same button under HEATER, and pressure moves the other way.*

()3a. Press MANUAL under HEATER. The box reads 50 %.

Suggested time warp: 1×.

()3b. Wait until PRIMARY PRESSURE reads 2235 psi: about 4 plant-minutes.

Suggested time warp: 10×.

Note: If pressure is not rising, press MANUAL under HEATER again. The heaters stay on until you change them. Go on to the next step when Continue lights.

Background

The heaters have to boil water to make steam, and that is slow. At 50 % the spray lowered pressure about 70 psi a plant-minute. At 50 % the heaters raise it only about 10. So pressure drops quickly and comes back slowly.

[HIGHLIGHTED: Pressurizer Heater — Manual (pulsing); Pressurizer Heaters (PZR), Primary Pressure, Subcooling Margin (steady)]


4. Switch both controls to AUTO.

*AUTO uses the same heaters and spray you just used.*

()4a. Press AUTO under HEATER.

()4b. Press AUTO under SPRAY.

Suggested time warp: 1×.

Background

AUTO compares pressure with the number in the SET PZR PRESSURE box, called the setpoint. Near that number or below it, the heaters run. Well above it, the spray opens. In between, both stay off, so they never work against each other.

[HIGHLIGHTED: Pressurizer Heater — Auto, Pressurizer Spray — Auto (pulsing); Pressurizer Heaters (PZR), Pressurizer Spray (PZR) (steady)]


5. Lower the setpoint, the pressure AUTO aims for, and watch AUTO spray.

*You choose the pressure. AUTO chooses between the heaters and the spray.*

()5a. Type 2180 in the SET PZR PRESSURE box and press Enter.

Suggested time warp: 1×.

()5b. Watch the SPRAY column open by itself and PRIMARY PRESSURE fall to 2215 psi or lower.

Suggested time warp: 1×.

Note: If the spray does not open, press AUTO under SPRAY.

Background

The spray shuts again before pressure reaches the setpoint. On this plant, pressure settles 20 to 25 psi above it, near 2205 psi. The tank slowly loses heat to the room, so the pressure then drifts down to 2180 psi over about half an hour, as the heaters come on to hold it there.

[HIGHLIGHTED: Pressure SP (pulsing); Pressurizer Spray (PZR), Primary Pressure (steady)]


6. Put the setpoint back and watch AUTO use the heaters.

*Leave the plant the way you found it.*

()6a. Type 2235 in the SET PZR PRESSURE box and press Enter.

Suggested time warp: 1×.

()6b. Wait until PRIMARY PRESSURE reads 2230 psi or higher: about 5 plant-minutes.

Suggested time warp: 10×.

Note: If pressure is not rising, press AUTO under HEATER.

Background

AUTO turns the heaters up, then eases them back as pressure nears the setpoint. Pressure rises slowly, as it did when you worked the heaters by hand, because AUTO has the same heaters.

[HIGHLIGHTED: Pressure SP (pulsing); Pressurizer Heaters (PZR), Primary Pressure (steady)]


---

## Agent notes

- **Every number here is full stack, `hot_full_power`, seeds 42 / 7 / 123** (2026-12-22, #878) unless it says otherwise.
- **Both controls OFF:** 2234 to 2237 psi for 3 plant-minutes.
- **Spray at 50 %:** about 72 psi a plant-minute. From 2235 psi the tile reads 2200 at 28 plant-seconds, and 2180 at 45.
- **The row grades 2205 psi, 5 above the number it prints** (2026-12-23). The hot steel of the pressurizer boils a little water when the spray stops, so pressure turns back up: a player who pressed OFF at the first 2200 came to rest at 2202 to 2207 psi and stranded (seed 42). Route `spray_off_2204` (its injection retired with the heat loss, #855, which cures the strand by itself). Holds with 17 kW of heat lost to the room as well (a trial, #855).
- **The margin on the spray stop.** Pressurizer Pressure Low (14.82 MPa, 2149 psi) lights 71 plant-seconds after the press on all three seeds: 43 after the tile first reads 2200, at 1×. Route `spray_slow_30` stops 30 plant-seconds late with no alarm. A stop at 2160 psi has no such room (injection `press_stop_2160`).
- **Spray left open and nobody there:** Pressurizer Pressure Low at 71 s, OTDT approach at 269 to 274 s, reactor trip at 342 to 350 s, safety injection at 383 to 386 s after the press.
- **Heaters at 50 %:** about 10 psi a plant-minute, 2197 to 2235 psi in 4.3 plant-minutes. At 100 %, about 19.
- **Heaters left at 50 % (seed 42):** Pressurizer Pressure High 10.5 plant-minutes after the press, the relief valve lifts at 13 and then holds 2319 to 2328 psi; no trip in 47 plant-minutes. Pressing AUTO after 20 more plant-minutes still finishes the leg (route `heaters_left_on`).
- **AUTO does not bring pressure down from a little high.** Handed over at 2256 psi, AUTO turned the heaters off, left the spray shut, and pressure stayed at 2256 to 2259 for 3.5 plant-minutes. The spray opens 25 psi above the setpoint. So no step says AUTO corrects a high reading; step 5 moves the setpoint instead.
- **Where a lowered setpoint parks (seed 42, from 2244 psi):** 2200 gives 2221 to 2225 psi, 2190 gives 2211 to 2216, 2180 gives 2201 to 2206. 2180 was picked because the fall is plain to see (about 35 psi), and the row grades 2215, never the setpoint (injection `press_grade_setpoint_5`).
- **Back to 2235:** 2230 psi is reached 4 to 5 plant-minutes after the entry; it goes on drifting up to about 2244.
- **Typical ride:** 12 plant-minutes, no alarm, seeds 42 / 7 / 123.
