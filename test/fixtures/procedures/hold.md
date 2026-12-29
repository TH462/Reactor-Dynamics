### Hold power

Keep the plant steady at any load. After every change of load, the amount of xenon, a gas that absorbs neutrons, rises or falls for a day or more. More xenon cools the water, and less xenon warms it. You make up for it with small changes of the boron. ΔREF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (−) the temperature that fits the load.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 8 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 AUTO is lit under SG FEED on the At power tab.
- 1.4 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 Bring the water to the temperature that fits the load.** (At power tab, top of the control panel)

- 2.1.1 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.1.2 If ΔREF reads +5.0 or more, tap INSERT 5 times, wait 1 plant-minute and read ΔREF again.
- 2.1.3 If ΔREF reads −5.0 or less and CONTROL reads below 619, tap WITHDRAW 5 times, wait 1 plant-minute and read ΔREF again.
- 2.1.4 At power tab: if ΔREF reads −5.0 or less and CONTROL reads 619 or more, the rods are almost all the way out: type a number 10 lower than the one in the BORON box instead, press Enter, and wait 10 plant-minutes.
- 2.1.5 Wait for BORON to read HOLD (the boron has reached the number you typed), with ΔREF in range.

**2.2 Look every 15 plant-minutes and correct the boron.** (At power tab)

- 2.2.1 In this step leave the rods alone. Correct with the boron only.
- 2.2.2 Wait 15 plant-minutes, then read ΔREF.
- 2.2.3 If Xenon on the Indications tab reads below 80 %, use 5 instead of 10 in the next two lines.
- 2.2.4 At power tab: if ΔREF reads −4.0 or less, type a number 10 lower than the one in the BORON box and press Enter.
- 2.2.5 If ΔREF reads +4.0 or more, type a number 10 higher than the one in the BORON box and press Enter.
- 2.2.6 If ΔREF falls below −5.0 in the first hour at a low load, keep to this step. It can fall to about −14.0 and then comes back.
- 2.2.7 Repeat step 2.2 for as long as you hold the load.

**3 If something goes wrong**

**3.1 If the SHUTDOWN number is falling, or has stopped below 627.** (Startup tab)

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.2 If LETDOWN reads ISOLATED.** (At power tab)

Letdown is the pipe that takes water out of the reactor's water loop. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.2.1 At power tab: press OPEN under LETDOWN.

**3.3 If IR HIGH FLUX or PR HIGH (LOW SETPT) does not read BLOCKED in the TRIP BLOCKS list.** (At power tab)

These two are automatic shutdowns of the reactor that are meant for startup only. A block switches one off. Both blocks release by themselves when Reactor power falls below 8 %. Without the blocks the reactor shuts down at 25 % on the way up.

- 3.3.1 At power tab: press TRIP BLOCKS, then press BLOCK on the IR HIGH FLUX row and on the PR HIGH (LOW SETPT) row.
- 3.3.2 If a row does not read BLOCKED, wait a plant-minute and repeat.

**3.4 If the reactor trips.**

- 3.4.1 Stop here. These steps work only while the reactor runs. Go back to All procedures: the ones that fit the plant now are marked.

You can leave this load at any time: with "Raise power", "Lower power" or, at 15 MW, "Shut the reactor down".
