### Lower power

Take the plant from its load to any lower one, down to 15 MW, in stages of 25 MW or less. In each stage you change two numbers in opposite directions: BORON goes UP, LOAD goes DOWN. More boron slows the reactor down, so it makes less heat. The rods correct what is left. ΔREF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (−) the temperature that fits the load. A stage takes about 15 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 10 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 Above the lowest load: LOAD reads above 15 MW.
- 1.4 AUTO is lit under SG FEED on the At power tab.
- 1.5 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 BORON goes up, LOAD goes down.** (At power tab, top of the control panel)

- 2.1.1 Choose the next load: at most 25 MW below the number in LOAD, and not below 15 MW.
- 2.1.2 At power tab: if RATE (how fast LOAD changes, in MW a minute) does not read 2, type 2 in it and press Enter.
- 2.1.3 If ΔREF reads −5.0 or less, the water is cool already, and more boron would cool it further: skip line 2.1.4.
- 2.1.4 At power tab: raise the BORON number: read it, type a higher one in the BORON box and press Enter. The new number must be HIGHER than the old one. Example, 100 to 80 MW: 20 higher, so 613 becomes 633. This table gives the change:

  | Load change | BORON higher by |
  | --- | --- |
  | 25 MW | 25 ppm |
  | 20 MW | 20 ppm |
  | 15 MW | 15 ppm |
  | any other | 1 ppm for each MW |

- 2.1.5 Type the new load in LOAD and press Enter. Do not wait for the boron.
- 2.1.6 *Continuous action.* Do not press UNLOAD under RATE. It takes the whole load off at once: the reactor still makes its heat, and nothing takes it away fast enough. At 100 MW the reactor tripped within 8 seconds. With LOAD, the load falls slowly enough for the reactor to follow.

**2.2 Keep the water at its temperature while the load falls.** (At power tab, top of the control panel, diagram)

- 2.2.1 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone. After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.2.2 If ΔREF reads +5.0 or more, tap INSERT 5 times.
- 2.2.3 If ΔREF reads −5.0 or less and CONTROL reads below 619, tap WITHDRAW 5 times.
- 2.2.4 At power tab: if ΔREF reads −5.0 or less and CONTROL reads 619 or more, the rods are almost all the way out: type a number 10 lower than the one in the BORON box instead, press Enter, and wait 10 plant-minutes. This is the only case in this procedure where BORON goes down.
- 2.2.5 Wait for Output to reach the new load and for ΔREF to stay in range for 2 plant-minutes.

**2.3 Go on to the next stage, or stay at this load.**

- 2.3.1 If you want a lower load, repeat steps 2.1 and 2.2.
- 2.3.2 At the load you want, go to "Hold power" within 15 plant-minutes. At 15 MW you can go to "Shut the reactor down" instead.

**3 If something goes wrong**

**3.1 If CONTROL falls by 40 or more in one stage (the rods go far in).** (In step 2.2. At power tab, top of the control panel)

Look at the BORON number you typed in line 2.1.4. A lower one than before went the wrong way: less boron warms the water, and the rods must go in to make up for it.

- 3.1.1 If you typed a higher number, the boron is right: leave it, and keep ΔREF in range with the rods as in step 2.2. The next lines are not for you.
- 3.1.2 At power tab: if you typed a lower number, type a number in the BORON box that is higher than the one in the box now by twice the change in the table, and press Enter. Example, 20 MW: the box reads 593, so type 633.
- 3.1.3 Leave LOAD where it is, and keep ΔREF in range with the rods as in step 2.2. ΔREF can fall to about −14.0 before it comes back.
- 3.1.4 Wait for BORON to read HOLD, with ΔREF in range.

**3.2 If the SHUTDOWN number is falling, or has stopped below 627.** (Startup tab)

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.2.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.3 If LETDOWN reads ISOLATED.** (At power tab)

Letdown is the pipe that takes water out of the reactor's water loop. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.3.1 At power tab: press OPEN under LETDOWN.

**3.4 If the alarm "Pressurizer Pressure Low" comes on.** (In step 2.2. Top of the control panel, diagram)

The boron cools the water. Cooler water shrinks, so the pressure falls. A lower load takes less heat out of the water, so it warms and the pressure rises again.

- 3.4.1 Leave it only while Primary pressure reads above 2100 psi. It goes out by itself once Primary pressure recovers.
- 3.4.2 If Primary pressure reads 2100 psi or less, type a number in LOAD that is 10 lower than Output, press Enter, and keep ΔREF in range with the rods as in step 2.2.

**3.5 If the reactor trips.**

- 3.5.1 Stop here. These steps work only while the reactor runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at the load you chose. Xenon, a gas that absorbs neutrons, keeps changing for hours. Next: "Hold power", or at 15 MW "Shut the reactor down".
