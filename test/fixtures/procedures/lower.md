### Lower power

Take the plant from its load to any lower one, down to 15 MW, in stages of 25 MW or less. In each stage you raise the BORON number and lower the turbine's LOAD at the same time: more boron slows the reactor down. The rods correct what is left. ΔREF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (−) the temperature that fits the load. A stage takes about 15 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 10 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 Above the lowest load: LOAD reads above 15 MW.
- 1.4 AUTO is lit under SG FEED on the At power tab.
- 1.5 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 Raise the BORON number and lower the load.** (Top of the control panel)

- 2.1.1 Choose the next load: at most 25 MW below the number in LOAD, and not below 15 MW.
- 2.1.2 At power tab: if RATE (how fast LOAD changes, in MW a minute) does not read 2, type 2 in it and press Enter.
- 2.1.3 If ΔREF reads −5.0 or less, the water is cool already: leave out line 2.1.4.
- 2.1.4 Raise the BORON number: read it, type a higher one in the BORON box and press Enter. Example, 100 to 80 MW: 20 higher, so 613 becomes 633. This table gives the change:

  | Load change | BORON higher by |
  | --- | --- |
  | 25 MW | 25 ppm |
  | 20 MW | 20 ppm |
  | 15 MW | 15 ppm |
  | any other | 1 ppm for each MW |

- 2.1.5 Type the new load in LOAD and press Enter. Do not wait for the boron.

**2.2 Keep the water at its temperature while the load falls.** (Top of the control panel, diagram)

- 2.2.1 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.2.2 If ΔREF reads +5.0 or more, tap INSERT 5 times.
- 2.2.3 If ΔREF reads −5.0 or less and CONTROL reads below 619, tap WITHDRAW 5 times.
- 2.2.4 After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.2.5 If ΔREF reads −5.0 or less and CONTROL reads 619 or more, the rods are almost all the way out: type a number 10 lower in the BORON box instead, press Enter, and wait 10 plant-minutes.
- 2.2.6 Wait for Output to reach the new load and for ΔREF to stay in range for 2 plant-minutes.

**2.3 Go on to the next stage, or stay at this load.**

- 2.3.1 If you want a lower load, repeat steps 2.1 and 2.2.
- 2.3.2 At the load you want, go to "Hold power" within 15 plant-minutes. At 15 MW you can go to "Shut the reactor down" instead.

**3 If something goes wrong**

**3.1 If the rods run far in: CONTROL falls by 40 or more in one stage.** (In step 2.2. Top of the control panel)

Look at the BORON number. If you lowered it in this stage, the boron went the wrong way: less boron warms the water, and the rods must go in to make up for it.

- 3.1.1 Type a number higher by twice the change in the table, and press Enter. Example, 20 MW: 40 higher.
- 3.1.2 Leave LOAD where it is, and keep ΔREF in range with the rods as in step 2.2. ΔREF can fall to about −14.0 before it comes back.
- 3.1.3 Wait for BORON to read HOLD, with ΔREF in range.

**3.2 If SHUTDOWN is counting down, or has stopped below 627.**

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.2.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.3 If LETDOWN reads ISOLATED.**

Letdown takes water out. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.3.1 At power tab: press OPEN under LETDOWN.

**3.4 If the alarm "Pressurizer Pressure Low" comes on.** (In step 2.2. Diagram)

- 3.4.1 Leave it, because the water shrinks as it cools, so the pressure falls. It goes out by itself once Primary pressure recovers. This holds only while Primary pressure reads above 2100 psi.

**3.5 If the reactor trips.**

- 3.5.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at the load you chose. Xenon, a gas that absorbs neutrons, keeps changing for hours. Next: "Hold power", or at 15 MW "Shut the reactor down".
