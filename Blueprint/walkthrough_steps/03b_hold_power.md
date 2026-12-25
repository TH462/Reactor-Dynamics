# Hold full power

**Walkthrough id: `pwr_hold_power`  ·  5 steps** (#932, 2026-12-10)

> Same format as `03_raise_power.md`. Starts where the climb ends.

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

---

1. Read the plant at full power, then start the first dilution.

*Xenon, a gas the reaction makes, is about to cool the plant. Boron takes half a plant-hour to have an effect, so start now.*

()1a. Check REACTOR POWER reads near 100 % and OUTPUT 100 MW. If OUTPUT is short with GOVERNOR at 100 %, the water is too cool to carry the load: the dilution in this step brings it back.

Note: GOVERNOR shows how far the turbine's steam valves are open.

()1b. Check AVG COOLANT TEMPERATURE reads 575 to 584 °F. If not, tap the rods once a plant-minute: INSERT 3 when hotter, WITHDRAW 2 when colder.

()1c. Lower the boron target by 10 ppm: type the new number in the BORON card's box and press Enter.

Suggested time warp: 1×.

Background

REACTOR POWER counts only fission. Part of the core's heat is decay heat, which comes from what earlier fissions left behind. Just after you reach full power, that part is still building up, so fission runs near 101 % to make up the difference. It falls to 100 % over the next plant-day.

The turbine sets the power. With LOAD steady at 100 MWe, rods and boron change the temperature, not the megawatts, as long as the water stays warm enough. Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to fall.

[HIGHLIGHTED: Boron Target, Insert, Withdraw, Rod Speed — Normal (pulsing); Reactor Power, Generator Output, Tavg, Boron Status, Boron Concentration (steady)]


2. Insert the rods as the dilution warms the water.

*The dilution takes about 25 plant-minutes to have its full effect.*

()2a. When AVG COOLANT TEMPERATURE reads above 584 °F, hold INSERT at MED until CONTROL ROD POSITION reads 10 steps lower. Repeat every 5 plant-minutes until it reads 584 °F or below.

()2b. Keep doing that until BORON STATUS reads HOLD, which means the dilution is finished.

Note: If the water reads below 572 °F and the rods are near the top, lower the boron target another 10 ppm.

Suggested time warp: 60×; it drops to 5× while the rods move.

Background

Xenon absorbs neutrons. The turbine keeps taking 100 MWe, so as xenon builds up, the water cools. Below about 574 °F the GOVERNOR reaches 100 % and OUTPUT starts to drop. You could withdraw rods to warm the water, but they have only about 25 steps left.

Less boron also warms the water. So dilute more than you need now, and insert the rods to cancel the extra. Every step you insert now is a step you can withdraw later.

[HIGHLIGHTED: Insert, Rod Speed — Normal (pulsing); Tavg, Control Rod Position, Boron Status (steady)]


3. Withdraw the rods as xenon cools the water.

*Rods change the temperature in about a plant-minute, but they can only move so far.*

()3a. When AVG COOLANT TEMPERATURE reads below 577 °F, tap WITHDRAW 3 times at MED and watch it rise 1 °F or more.

Note: If CONTROL ROD POSITION already reads 600 or more, do not withdraw. The step finishes once the water reads 580 °F or below. The rods stop by themselves above 103 % REACTOR POWER. If that happens, wait a plant-minute. A missed withdrawal does no harm, because the plant takes hours to cool enough to trip.

()3b. Do the same each time it falls below 577 °F, until CONTROL ROD POSITION reads 600 or more and the water is at 580 °F or below.

Suggested time warp: 60×; it drops to 5× while the rods move.

Background

The dilution let you insert the rods. Now you withdraw them to make up for the xenon. If you do nothing, the water cools about 17 °F an hour, and each 3-step withdrawal makes up for about 6 plant-minutes of that. When the rods are back near the top, it is time to dilute again.

[HIGHLIGHTED: Withdraw, Rod Speed — Normal (pulsing); Tavg, Control Rod Position, Reactor Power (steady)]


4. Dilute again. Insert the rods, then withdraw them.

*Each dilution lets you insert the rods, so you can withdraw them later to hold the temperature.*

()4a. Lower the boron target by 20 ppm.

()4b. Above 584 °F, INSERT 10 steps, as before, until BORON STATUS reads HOLD.

()4c. Below 577 °F, WITHDRAW 3 steps, as before, until CONTROL ROD POSITION reads 600 or more and the water is at 580 °F or below.

Suggested time warp: 60×; it drops to 5× while the rods move.

Background

Most xenon is not made directly. Fission makes iodine, and the iodine turns into xenon over the following hours. So the xenon keeps building long after power stops changing.

[HIGHLIGHTED: Boron Target, Insert, Withdraw, Rod Speed — Normal (pulsing); Tavg, Control Rod Position, Boron Status (steady)]


5. Do it one more time, by yourself.

*You dilute, insert the rods and withdraw them, and the plant is back where it started.*

()5a. Lower the boron target by 20 ppm again.

()5b. Use the rods as before until BORON STATUS reads HOLD.

()5c. Keep using the rods until CONTROL ROD POSITION reads 600 or more and AVG COOLANT TEMPERATURE reads 572 to 584 °F.

Note: If the water reads below 572 °F and the rods are near the top, lower the boron target another 10 ppm.

()5d. Check OUTPUT still reads 100 MW and REACTOR POWER near 100 %.

Suggested time warp: 60×; it drops to 5× while the rods move.

Background

Xenon stops building up when it is used up as fast as it is made. One plant-day after you reach full power, it is nine tenths of the way there. Until then the job stays the same: boron for changes over hours, rods for changes over minutes.

[HIGHLIGHTED: Boron Target, Insert, Withdraw, Rod Speed — Normal (pulsing); Tavg, Control Rod Position, Boron Status, Generator Output, Reactor Power (steady)]


---

## Agent notes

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
