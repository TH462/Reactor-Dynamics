# Pressure control

**Walkthrough id: `pwr_pressure_control`  ·  6 steps** (#878, 2026-12-22)

> Same format as `03b_hold_power.md`. Stands alone: no leg hands over to it and it hands over to none.

---

1. Switch both pressure controls off and see that pressure holds.

*Take AUTO out of the way first, so every change after this is yours.*

()1a. Press OFF under HEATER on the PRESSURIZER (PZR) card.

()1b. Press OFF under SPRAY on the same card.

()1c. Watch PRIMARY PRESSURE for a plant-minute: it holds near 2235 psi.

Suggested time warp: 10×.

Background

The pressurizer is a tank with water below and steam on top, and that steam sets the pressure for the whole coolant loop. Boil some water and pressure rises. Condense some steam and it falls. With neither happening, it stays put.


2. Spray pressure down to 2200 psi.

*Spray is fast: this takes about half a plant-minute.*

()2a. Press MANUAL under SPRAY. The box reads 50 %.

()2b. When PRIMARY PRESSURE reads 2200 psi, press OFF under SPRAY.

Note: Stopped early? Press MANUAL again. If the Pressurizer Pressure Low alarm lights, near 2150 psi, press OFF at once: the next step brings pressure back.

()2c. Check SUBCOOLING MARGIN fell with it: from 43 °F to 41 °F or lower.

Background

Spray is cooler loop water showered into the steam. The steam condenses and pressure drops. At lower pressure water boils at a lower temperature, so SUBCOOLING MARGIN, the gap between the coolant and boiling, shrinks too. Keeping that gap is what pressure control is for.


3. Bring pressure back with the heaters.

*The same press on the other column, going the other way.*

()3a. Press MANUAL under HEATER. The box reads 50 %.

()3b. Wait until PRIMARY PRESSURE reads 2235 psi: about 4 plant-minutes.

Note: Pressure not climbing? Press MANUAL under HEATER again. The heaters stay on until you change them. Go on to the next step when Continue lights.

Suggested time warp: 10×.

Background

The heaters have to boil water to make steam, and that is slow. At 50 % the spray moved pressure about 70 psi a plant-minute. At 50 % the heaters move it about 10. So a pressure drop is quick to cause and slow to undo.


4. Hand both controls to AUTO.

*AUTO works the same two tools you just used.*

()4a. Press AUTO under HEATER.

()4b. Press AUTO under SPRAY.

Background

AUTO compares pressure with the number in the SET PZR PRESSURE box. Near that number or below it, the heaters run. Well above it, the spray opens. In between, both stay off, so they never fight each other.


5. Lower the setpoint and watch AUTO spray.

*You choose the pressure. AUTO chooses the tool.*

()5a. Type 2180 in the SET PZR PRESSURE box and press Enter.

()5b. Watch the SPRAY column open by itself and PRIMARY PRESSURE fall to 2215 psi or lower.

Note: Spray not opening? Press AUTO under SPRAY.

Background

The spray shuts again before pressure reaches the setpoint. On this plant, pressure settles about 20 psi above it, near 2205 psi, and stays there with both tools idle.


6. Put the setpoint back and watch AUTO heat.

*Leave the plant the way you found it.*

()6a. Type 2235 in the SET PZR PRESSURE box and press Enter.

()6b. Wait until PRIMARY PRESSURE reads 2230 psi or higher: about 5 plant-minutes.

Note: Pressure not climbing? Press AUTO under HEATER.

Suggested time warp: 10×.

Background

The heaters start hard, then ease off as pressure closes on the setpoint. AUTO is as slow going up as you were: it has the same heaters.

---

## Agent notes

- **Every number here is full stack, `hot_full_power`, seeds 42 / 7 / 123** (2026-12-22, #878) unless it says otherwise.
- **Both controls OFF:** 2234 to 2237 psi for 3 plant-minutes.
- **Spray at 50 %:** about 72 psi a plant-minute. From 2235 psi the tile reads 2200 at 28 plant-seconds, and 2180 at 45.
- **The margin on the spray stop.** Pressurizer Pressure Low (14.82 MPa, 2149 psi) lights 71 plant-seconds after the press on all three seeds: 43 after the tile first reads 2200, at 1×. Route `spray_slow_30` stops 30 plant-seconds late with no alarm. A stop at 2160 psi has no such room (injection `press_stop_2160`).
- **Spray left open and nobody there:** Pressurizer Pressure Low at 71 s, OTDT approach at 269 to 274 s, reactor trip at 342 to 350 s, safety injection at 383 to 386 s after the press.
- **Heaters at 50 %:** about 10 psi a plant-minute, 2197 to 2235 psi in 4.3 plant-minutes. At 100 %, about 19.
- **Heaters left at 50 % (seed 42):** Pressurizer Pressure High 10.5 plant-minutes after the press, the relief valve lifts at 13 and then holds 2319 to 2328 psi; no trip in 47 plant-minutes. Pressing AUTO after 20 more plant-minutes still finishes the leg (route `heaters_left_on`).
- **AUTO does not bring pressure down from a little high.** Handed over at 2256 psi, AUTO turned the heaters off, left the spray shut, and pressure stayed at 2256 to 2259 for 3.5 plant-minutes. The spray opens 25 psi above the setpoint. So no step says AUTO corrects a high reading; step 5 moves the setpoint instead.
- **Where a lowered setpoint parks (seed 42, from 2244 psi):** 2200 gives 2221 to 2225 psi, 2190 gives 2211 to 2216, 2180 gives 2201 to 2206. 2180 was picked because the fall is plain to see (about 35 psi), and the row grades 2215, never the setpoint (injection `press_grade_setpoint_5`).
- **Back to 2235:** 2230 psi is reached 4 to 5 plant-minutes after the entry; it goes on drifting up to about 2244.
- **Typical ride:** 12 plant-minutes, no alarm, seeds 42 / 7 / 123.
