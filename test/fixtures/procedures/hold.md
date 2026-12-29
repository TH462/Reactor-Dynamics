### Hold power

Keep the plant steady at any load. After every change of load xenon, a gas that absorbs neutrons, grows or shrinks for a day or more, and it cools or warms the water. You make up for it with small changes of the boron. ΔREF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (−) the temperature that fits the load.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 8 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 AUTO is lit under SG FEED on the At power tab.
- 1.4 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 Bring the water to the temperature that fits the load.** (Top of the control panel)

- 2.1.1 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.1.2 If ΔREF reads +5.0 or more, tap INSERT 5 times.
- 2.1.3 If ΔREF reads −5.0 or less and CONTROL reads below 619, tap WITHDRAW 5 times.
- 2.1.4 After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.1.5 If ΔREF reads −5.0 or less and CONTROL reads 619 or more, the rods are almost all the way out: type a number 10 lower in the BORON box instead, press Enter, and wait 10 plant-minutes.
- 2.1.6 Wait for BORON to read HOLD (the boron has reached the number you typed), with ΔREF in range.

**2.2 Look every 15 plant-minutes and correct the boron.** (Top of the control panel)

- 2.2.1 Wait 15 plant-minutes, then read ΔREF.
- 2.2.2 If Xenon on the Indications tab reads below 80 %, use 5 instead of 10 in the next two lines.
- 2.2.3 If ΔREF reads −4.0 or less, type a number 10 lower in the BORON box and press Enter.
- 2.2.4 If ΔREF reads +4.0 or more, type a number 10 higher in the BORON box and press Enter.
- 2.2.5 Repeat step 2.2 for as long as you hold the load.

**3 If something goes wrong**

**3.1 If SHUTDOWN is counting down, or has stopped below 627.**

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.2 If LETDOWN reads ISOLATED.**

Letdown takes water out. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.2.1 At power tab: press OPEN under LETDOWN.

**3.3 If IR HIGH FLUX or PR HIGH (LOW SETPT) does not read BLOCKED in the TRIP BLOCKS list.**

Both blocks release by themselves when Reactor power falls below 8 %. Without them the reactor trips at 25 % on the way up.

- 3.3.1 At power tab: press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row.
- 3.3.2 Press BLOCK on the PR HIGH (LOW SETPT) row.
- 3.3.3 If a row does not read BLOCKED, wait a plant-minute and repeat.

**3.4 If the reactor trips.**

- 3.4.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

You can leave this load at any time: with "Raise power", "Lower power" or, at 15 MW, "Shut the reactor down".
