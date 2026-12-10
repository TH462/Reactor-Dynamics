# Hold full power

**Walkthrough id: `pwr_hold_power`  ·  6 steps** (#932, 2026-12-10)

> Same format as `03_raise_power.md`. Starts where the climb ends.

---

1. Read the plant at full power, then start the first dilution.

*Xenon is about to cool the plant, and boron takes half a plant-hour to answer.*

()1a. Check REACTOR POWER reads 100 to 103 % and OUTPUT 100 MW.

()1b. Check AVG COOLANT TEMPERATURE reads 575 to 584 °F. If not, tap the rods once a plant-minute: INSERT 3 when hotter, WITHDRAW 2 when colder.

()1c. Lower the boron target to 850: type it in the BORON card's box and press Enter. If it already reads less, leave it.

Suggested time warp: 1×.

Background

REACTOR POWER counts fission only. Part of the core's heat is decay heat, from what earlier fissions left behind. After a fresh climb that part is still building, so fission runs near 101 % to make up the difference. It drifts down to 100 % over the next plant-day.

The turbine sets the power. With LOAD steady at 100 MWe, rods and boron change the temperature, not the megawatts.



2. Let the first dose arrive.

*A dose travels through tanks and pipes first, so it keeps arriving after BORON STATUS stops counting.*

()2a. Wait for BORON CHEM to read 853 ppm or below.

()2b. Wait for BORON STATUS to read HOLD: the whole dose has arrived.

Suggested time warp: 60×.

Note: About 25 plant-minutes after you set the target. AVG COOLANT TEMPERATURE rises about 4 °F, then the xenon pulls it down again.

Background

Xenon is a gas the fission makes, and it soaks up neutrons. The turbine still takes 100 MWe, so the water cools until colder water adds back what the xenon took. Taking out some boron does the same job and leaves the water warm.



3. Keep up with the xenon, down to 800 ppm.

*One small dose at a time keeps the temperature in its green band.*

()3a. Whenever AVG COOLANT TEMPERATURE reads below 579 °F and BORON STATUS reads HOLD, lower the boron target by 10 ppm. Repeat until BORON CHEM reads 800 ppm or below.

()3b. Keep AVG COOLANT TEMPERATURE between 572 and 588 °F. If it leaves, tap the rods once a plant-minute: INSERT 5 when hotter, WITHDRAW 2 when colder.

Suggested time warp: 60×.

Note: About 5 doses in 4 plant-hours.

Background

Left alone, this plant cools about 17 °F an hour now and trips in about 4 hours. Each 10 ppm dose buys about 40 plant-minutes. Two doses on top of each other overshoot: unless rods catch it, the water heats until the reactor trips.



4. Trim the temperature with the rods.

*Rods act at once but run out of travel; boron is slow and has plenty left.*

()4a. Tap WITHDRAW 5 times at MED and watch AVG COOLANT TEMPERATURE rise 1 °F or more.

()4b. Check CONTROL ROD POSITION reads 619 or below. If it reads more, tap INSERT until it does.

Suggested time warp: 10×.

Note: The rods will not withdraw while REACTOR POWER is above 103 %. If they stop, wait a plant-minute and tap again.

Background

Rods warm the water in about a plant-minute; boron takes half a plant-hour. But only about 20 steps are left above you, and pulling rods alone would use them up in an hour. So boron carries the xenon and the rods make small corrections.



5. Carry on through the fastest xenon, down to 700 ppm.

*The same rule; the xenon is building at its fastest.*

()5a. Keep the same rule: below 579 °F with BORON STATUS at HOLD, lower the target 10 ppm. Repeat until BORON CHEM reads 750 ppm or below.

()5b. Keep going until BORON CHEM reads 700 ppm or below.

()5c. Keep AVG COOLANT TEMPERATURE between 572 and 588 °F, trimming with the rods as before.

Suggested time warp: 60×.

Note: About 10 doses in 8 plant-hours, counting both.

Background

Most xenon is not made directly. Fission makes iodine, and the iodine turns into xenon over the following hours, so the xenon keeps building long after power stops changing. It grows fastest about 4 plant-hours in. Past 700 ppm the doses start to spread out.



6. Show that the plant holds by itself.

*A plant is steady when it needs almost nothing from you.*

()6a. Keep the same rule until BORON STATUS has read HOLD for 3 plant-hours in a row.

()6b. Check AVG COOLANT TEMPERATURE reads between 574 and 586 °F.

()6c. Check OUTPUT reads 100 MW and REACTOR POWER near 100 %.

Suggested time warp: 600×; drop to 60× if it outruns you.

Note: About 6 more doses, 1 to 3 plant-hours apart.

Background

Xenon stops building when it is used up as fast as it is made. After a plant-day it is about nine tenths of the way there. The gap between doses has grown from 40 plant-minutes to more than 3 plant-hours, and two or three more doses over the next day finish the job.

---

## Agent notes

- **Start.** Initial condition `full_power_fresh`: the plant the climb (#931) leaves, which ends at 580.7–582.3 °F, bank 598–601, boron target 855 ppm on seeds 42/7/123. A late player arrives with the bank near 619 and a lower target, the dilution still arriving (route `chain:hold_late`). The climb's card allows 577–583; 1b grades 575–584, clear of the climb's own top; the first dose, 5 ppm, peaks 4 °F higher. Typing 850 over a lower target adds boron and cools a late plant to 535 °F (measured; it recovers), so 1c says to leave it.
- **Left alone** (from 577 °F, 860 ppm, the climb's end before #931): 577 → 563 °F at 1 h, 542 at 2 h, 516 at 3 h; safety injection trip at 4.2 h (486 °F).
- **Xenon, % of final:** 11 at 2 h, 24 at 4, 47 at 8, 64 at 12, 81 at 18, 90 at 24, 98 at 40, 99 at 48. Critical boron 855 → 800 (4 h) → 745 (8) → 700 (12) → 640 (25) → 610 (48).
- **Why one plant-day means stable:** at 24 h the plant goes 3 hours between doses, against 40 minutes at the start. The second day moves 30 ppm in two or three doses and teaches nothing new.
- **Why 579 °F and 10 ppm:** a 10 ppm dose peaks 6–7 °F above where it starts, 25–30 plant-min later, so 579 lands under 588. 578 rides 574–584, 580 rides 576–587. 20 ppm hands off from 579 trips on overtemperature-delta-T 34 min after the dose.
- **The rod rule is asymmetric** because the two sides are: INSERT 3 let a 30 ppm overdose trip; INSERT 5 holds it at 593. WITHDRAW is 2 because the rod stop is at 103 %.
- **4a is graded on the temperature with the rods** (`moves`, 0.39 °C inside 90 plant-s with 2 steps of travel). 3 taps on a falling plant moved the tile 1 °F and no more, so the ask is 5.
- **Xenon and iodine as taught:** DOE-HDBK-1019/2-93, Vol 2 ("5% of xenon comes directly from fission and 95% comes from the decay of iodine").
