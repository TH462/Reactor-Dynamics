# Hold full power

**Walkthrough id: `pwr_hold_power`  ·  5 steps** (#932, 2026-12-10)

> Same format as `03_raise_power.md`. Starts where the climb ends.

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

---

Opening, above the first step: The plant is at full power, 100 MW. In this part you hold it there while xenon, a gas that absorbs neutrons, builds up and cools the water: you lower the boron three times, and between the dilutions you move the control rods when the water gets too warm or too cool. The one reading to keep is AVG COOLANT TEMPERATURE, between 575 and 588 °F.

1. Lower the boron before xenon cools the water.

- 1.1 Press SLOW beside the rods.
- 1.2 Check REACTOR POWER reads near 100 % and OUTPUT 100 MW.
- 1.3 Keep AVG COOLANT TEMPERATURE between 575 and 588 °F.
  - If the water is below 575 °F, hold WITHDRAW until it reads 575 °F, then let go.
  - If the water is above 588 °F, hold INSERT until it reads 588 °F, then let go.
- 1.4 Lower the BORON target by 10 ppm. If it reads 860, type 850 and press Enter.
- Only if: The BORON target is over 50 ppm from BORON CHEM. Type BORON CHEM minus 10 and press Enter.

Checks: REACTOR POWER near 100 % · OUTPUT 100 MW · AVG COOLANT TEMPERATURE 575 to 588 °F · BORON target lowered 10 ppm

Suggested time warp: 1×.

More: A dilution takes about 25 plant-minutes to have its full effect, so start now. GOVERNOR shows how far the turbine's steam valves are open.

REACTOR POWER counts only fission. Part of the core's heat is decay heat, which comes from what earlier fissions left behind. Just after you reach full power, that part is still building up, so fission runs near 101 % to make up the difference. It falls to 100 % over the next plant-day.

The turbine sets the power. With LOAD steady at 100 MWe, rods and boron change the temperature, not the megawatts, as long as the water stays warm enough. Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall.


2. Keep the water between 575 and 588 °F while the boron falls.

- Only if: SLOW is not lit. Press SLOW beside the rods. Until then the clock stays at 10× or less.
- 2.1 Keep AVG COOLANT TEMPERATURE between 575 and 588 °F until BORON STATUS reads HOLD.
  - If the water is below 575 °F, hold WITHDRAW until it reads 575 °F, then let go.
  - If the water is above 588 °F, hold INSERT until it reads 588 °F, then let go.
- Only if: The BORON target is over 50 ppm from BORON CHEM. Type BORON CHEM minus 10 and press Enter.

Checks: BORON STATUS reads HOLD · AVG COOLANT TEMPERATURE 575 to 588 °F

Suggested time warp: 60×.

More: The dilution takes about 25 plant-minutes to have its full effect. The rods often stay where they are in this step. HOLD means the dilution is finished.

Xenon absorbs neutrons. The turbine keeps taking 100 MWe, so as xenon builds up, the water cools. Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to drop. You could withdraw rods to warm the water, but they have only about 25 steps left.

Less boron also warms the water, and the boron can fall for days. So the boron does the slow work, and the rods only correct what is left.


3. Keep the water between 575 and 588 °F while xenon cools it.

- Only if: SLOW is not lit. Press SLOW beside the rods. Until then the clock stays at 10× or less.
- 3.1 Keep AVG COOLANT TEMPERATURE between 575 and 588 °F until CONTROL ROD POSITION reads 600 or more and the water 580 °F or less.
  - If the water is below 575 °F, hold WITHDRAW until it reads 575 °F, then let go.
  - If the water is above 588 °F, hold INSERT until it reads 588 °F, then let go.
- Only if: The BORON target is over 50 ppm from BORON CHEM. Type BORON CHEM minus 10 and press Enter.

Checks: CONTROL ROD POSITION 600 or more · AVG COOLANT TEMPERATURE 575 to 580 °F

Suggested time warp: 60×.

More: Rods change the temperature in about a plant-minute, but they can only move so far. The rods stop by themselves above 103 % REACTOR POWER. Keep holding: they move again when the power falls below it.

If you do nothing, xenon cools the water about 17 °F a plant-hour. Each time the water leaves its range you withdraw the rods a little. When the rods are back near the top and the water has cooled to 580 °F, there is room for the next dilution.


4. Lower the boron again, and keep the water between 575 and 588 °F.

- 4.1 Lower the BORON target by 20 ppm. If it reads 845, type 825 and press Enter.
- Only if: SLOW is not lit. Press SLOW beside the rods. Until then the clock stays at 10× or less.
- 4.2 Keep AVG COOLANT TEMPERATURE between 575 and 588 °F until every check below is ticked.
  - If the water is below 575 °F, hold WITHDRAW until it reads 575 °F, then let go.
  - If the water is above 588 °F, hold INSERT until it reads 588 °F, then let go.
- Only if: The BORON target is over 50 ppm from BORON CHEM. Type BORON CHEM minus 20 and press Enter.

Checks: BORON target lowered 20 ppm · BORON STATUS reads HOLD · CONTROL ROD POSITION 600 or more · AVG COOLANT TEMPERATURE 575 to 580 °F

Suggested time warp: 60×.

More: The falling boron warms the water first, so you may insert the rods. Then xenon cools it, and you withdraw them again.

Most xenon is not made directly. Fission makes iodine, and the iodine turns into xenon over the following hours. So the xenon keeps building long after power stops changing.


5. Do the same once more, and keep the water between 575 and 588 °F.

- 5.1 Lower the BORON target by 20 ppm. If it reads 825, type 805 and press Enter.
- Only if: SLOW is not lit. Press SLOW beside the rods. Until then the clock stays at 10× or less.
- 5.2 Keep AVG COOLANT TEMPERATURE between 575 and 588 °F until every check below is ticked. Xenon cools it to 584 °F.
  - If the water is below 575 °F, hold WITHDRAW until it reads 575 °F, then let go.
  - If the water is above 588 °F, hold INSERT until it reads 588 °F, then let go.
- Only if: Water below 575 °F, rods near the top. Lower the BORON target by 10 ppm, once.
- Only if: The BORON target is over 50 ppm from BORON CHEM. Type BORON CHEM minus 20 and press Enter.

Checks: BORON target lowered 20 ppm · BORON STATUS reads HOLD · CONTROL ROD POSITION 600 or more · OUTPUT 100 MW · REACTOR POWER near 100 % · AVG COOLANT TEMPERATURE 575 to 584 °F

Suggested time warp: 60×.

More: At the end the plant is back where it started, with less boron.

Xenon stops building up when it is removed as fast as it is made. One plant-day after you reach full power, it is nine tenths of the way there. Until then the job stays the same: boron for changes over hours, rods for changes over minutes.


---

## Agent notes

- **2026-12-25, one range, SLOW, one clock speed (this version).** Owner: "changing from 60x to 5x while inserting rods make me overshoot. I find that a higher time warp but a slow speed rod insertion is still quick but overshoots less." and "Step 3 is a bit confusing. I think i only got through hold full power because i know the plant." Every step keeps 575 to 588 °F; a rule ends at a reading, not at a count; `moving_speed` is gone. MEASURED, routes harness and the phone-line player, seeds 42/7/1/2, chained and from the menu: 3 to 6 holds in the whole part, 573.4 to 590.2 °F, 198 to 251 plant-minutes, 201 to 261 s at the card's speeds. A player who is 3 s late to press and 1.5 s late to let go is inside those numbers. The notes below that name INSERT 10, WITHDRAW 3, 584, 577 or 5× are the version before it.
- **MED under a held button at 60×:** the layer takes the clock to 10× (`_slowRods`), and the next line asks for SLOW. A player who never presses SLOW is not carried on: the card keeps asking.

- **Owner, 2026-12-10:** "12 dilutions is still a huge number of steps. Is there any way to just do it in a few dilutions and just follow it with the rods?" Three dilutions, rods by hand; it ends at about 4 plant-hours, not a plant-day. The earlier build took 21 to 22.
- **Start.** Initial condition `full_power_fresh`: the plant the climb (#931) leaves, 580.7–582.3 °F, bank 598–601, boron target 855 ppm on seeds 42/7/123. A late player arrives with the bank near 619 and a lower target, the dilution still arriving (route `chain:hold_late`). The dilution rows grade the press, not the number, so that player still makes all three.
- **Typical ride** (routes harness, a look every 5 wall-seconds at 60×): 3 dilutions, 4 to 5 INSERT and 14 to 18 WITHDRAW presses, 574–588 °F, done at 4.0 to 4.2 plant-hours on seeds 42/7/123.
- **The first dilution is 10 ppm because xenon has hardly started.** Hands off from 580 °F right after the climb: 12 ppm peaks at 589, 16 ppm at 593, 21 ppm trips on overtemperature-ΔT at 0.5 h. Later ones are safer: 20 ppm hands off in step 4 peaks at 590, no trip.
- **Missed pulls:** 90 plant-minutes away in step 3 comes back to 557 °F and finishes; after the third dilution nothing is touched for 5.5 h and the plant is at 506 °F, still running.
- **INSERT 10, WITHDRAW 3:** a 5-step pull is cut to 3 or 4 by the 103 % rod stop. 15-step inserts save two presses and dip the plant to 582 in one go.
- **600 is the trigger** because the bank starts at 599. 605 and 610 cost 5 and 15 more plant-minutes.
- **2, 3 and 4 grade the hot side only** so a cold plant is never stranded: the next dilution is what warms it (route `cold_start`: 563 °F, bank 620).
- **2a grades the rods moving in** (8 steps in 10 plant-minutes), relieved by BORON STATUS at HOLD. It used to grade 572–588 °F, which was green on entry, so a player could finish with no INSERT.
- **5× while the rods move** (`moving_speed`): MED is 0.8 steps a plant-second, 48 a wall-second at 60×.
- **Left alone** (from 577 °F, no dilution): 563 °F at 1 h, 542 at 2 h, 516 at 3 h; safety injection trip at 4.2 h.
- **Xenon and iodine as taught:** DOE-HDBK-1019/2-93, Vol 2 ("5% of xenon comes directly from fission and 95% comes from the decay of iodine").

> **Record (2026-12-13, #873, lane/turbp).** 1a's OUTPUT 100 MW is relieved when GOVERNOR reads 100 % (graded on the GOVERNOR instrument at 99 %, held only while it still reads it): the late start (cold_start, MEASURED 95.9 MWe at 567.2 °F, bank 627) has no rod left to pull and stranded there. The two Background lines that said rods and boron never change the megawatts now name the limit: the valves reach full travel at Tavg 574.4 °F (MEASURED engine-direct, 785.4 psia (5.415 MPa), bank 582), then OUTPUT falls about 0.56 MWe per °F. 1b's floor (575 °F, graded 574.5) sits 0.1 °F above that point and still reads 100 MW; OUTPUT stays at or above 99.5 MW down to about 573.5 °F.

### Step 3 after the five-step Raise Power, 2026-12-24 (lane/rc1)

MEASURED, chain:hold, seed 42: Raise Power ends with the bank at 607, step 2 takes it to 597, and step 3's first 3 taps reach 600. The first check's relief ("the rods are already near the top") stood at 600, so it ticked before the water had answered. It is 606 now: the check ticks when the water has warmed 1 °F, 1.2 plant-minutes later. From the menu the bank starts at 599 and step 3 takes four withdrawals.
