### Raise power

Take the plant from its load to any higher one, up to 100 MW, in stages of 25 MW or less. In each stage you change two numbers in opposite directions: BORON goes DOWN, LOAD goes UP. You lower BORON first: less boron lets the reactor make more heat, so the water warms. Then you raise LOAD, and the turbine takes that heat away. The rods correct what is left. ΔREF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (−) the temperature that fits the load. A stage takes about 20 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 9 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 Not at full load yet: LOAD reads below 100 MW.
- 1.4 Water warm enough: ΔREF, under SCRAM, reads above −5.0.
- 1.5 AUTO is lit under SG FEED on the Secondary tab.
- 1.6 At pressure: Primary pressure above 2150 psi.
- 1.7 IR HIGH FLUX, an automatic shutdown meant for startup only, reads BLOCKED in the TRIP BLOCKS list on the Reactor tab.
- 1.8 PR HIGH (LOW SETPT), another one meant for startup only, reads BLOCKED in the TRIP BLOCKS list on the Reactor tab.

**2 Steps**

**2.1 BORON goes down first, and the water warms up.** (Secondary tab and Reactor tab, top of the control panel)

- 2.1.1 If the load has fallen by more than 50 MW in the last 2 plant-hours, hold it for 2 plant-hours first, with "Hold power".
- 2.1.2 Choose the next load: at most 25 MW above the number in LOAD.
- 2.1.3 Secondary tab: if RATE (how fast LOAD changes, in MW a minute) does not read 2, type 2 in it and press Enter.
- 2.1.4 Reactor tab: lower the BORON number: read it, type a lower one in the BORON box and press Enter. The new number must be LOWER than the old one. Before you press Enter, the BORON card must read WILL DILUTE: stronger reaction. Example, 50 to 70 MW with CONTROL at 580: 20 lower, so 700 becomes 680. This table gives the change:

  | Load change | BORON lower by | if CONTROL reads 600 or more |
  | --- | --- | --- |
  | 25 MW | 25 ppm | 38 ppm |
  | 20 MW | 20 ppm | 30 ppm |
  | 15 MW | 15 ppm | 23 ppm |
  | any other | 1 ppm for each MW | 1.5 ppm for each MW |

- 2.1.5 Wait for ΔREF to read +3.0 or more.

**2.2 Raise the load and keep the water at its temperature.** (Reactor tab, top of the control panel, diagram)

- 2.2.1 Type the new load in LOAD and press Enter.
- 2.2.2 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.2.3 If ΔREF reads +5.0 or more, tap INSERT 5 times, wait 1 plant-minute and read ΔREF again.
- 2.2.4 If ΔREF reads −5.0 or less and CONTROL reads below 619, tap WITHDRAW 5 times, wait 1 plant-minute and read ΔREF again.
- 2.2.5 Reactor tab: if ΔREF reads −5.0 or less and CONTROL reads 619 or more, the rods are almost all the way out: type a number 10 lower than the one in the BORON box instead, press Enter, and wait 10 plant-minutes.
- 2.2.6 Wait for Output to reach the new load and for ΔREF to stay in range for 2 plant-minutes.

**2.3 Go on to the next stage, or stay at this load.**

- 2.3.1 If you want a higher load, repeat steps 2.1 and 2.2.
- 2.3.2 At the load you want, go to "Hold power" within 15 plant-minutes.

**3 If something goes wrong**

**3.1 If ΔREF falls to −5.0 while you wait for +3.0, or CONTROL climbs toward 627 (the rods are almost all the way out).** (In steps 2.1 and 2.2. Reactor tab, top of the control panel, diagram)

Look at the BORON number you typed in line 2.1.4. A higher one than before went the wrong way: more boron cools the water, and the rods must come out to make up for it.

- 3.1.1 If you typed a lower number, the boron is right: leave it, and keep ΔREF in range with the rods as in step 2.2. The next lines are not for you.
- 3.1.2 Reactor tab: if you typed a higher number, correct the BORON box: take the change from the table, double it and take it off the number in the box now. Type the result and press Enter. Before you press Enter, the BORON card must read WILL DILUTE: stronger reaction. Example, 20 MW: the table says 20, the box reads 720, so type 680.
- 3.1.3 Leave LOAD where it is, and keep ΔREF in range with the rods as in step 2.2.
- 3.1.4 If Reactor power fell below 8 %, set the two trip blocks again, as in 3.4.
- 3.1.5 Wait for BORON to read HOLD, then go back to line 2.1.5.

**3.2 If TRIP is lit beside LOAD.** (Secondary tab, top of the control panel)

The turbine has tripped: its steam valves are shut, so it slows down and makes no electricity. LATCH makes it ready to take steam again.

- 3.2.1 Secondary tab: press LATCH. Then type your load in LOAD again and press Enter.

**3.3 If LOAD reads less than the number you typed.** (In step 2.2. Top of the control panel)

The plant lowered it because the water was too hot.

- 3.3.1 Tap INSERT 5 times, wait a plant-minute, and repeat until ΔREF reads below +5.0.
- 3.3.2 Type your number in LOAD again and press Enter.

**3.4 If IR HIGH FLUX or PR HIGH (LOW SETPT) does not read BLOCKED in the TRIP BLOCKS list.** (Reactor tab)

These two are automatic shutdowns of the reactor that are meant for startup only. A block switches one off. Both blocks release by themselves when Reactor power falls below 8 %. Without the blocks the reactor shuts down at 25 % on the way up.

- 3.4.1 Reactor tab: press TRIP BLOCKS, then press BLOCK on the IR HIGH FLUX row and on the PR HIGH (LOW SETPT) row.
- 3.4.2 If a row does not read BLOCKED, wait a plant-minute and repeat.

**3.5 If the SHUTDOWN number is falling, or has stopped below 627.** (Reactor tab)

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.5.1 Reactor tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.6 If LETDOWN reads ISOLATED.** (Primary tab)

Letdown is the pipe that takes water out of the reactor's water loop. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.6.1 Primary tab: press OPEN under LETDOWN.

**3.7 If the alarm "Pressurizer Pressure Low" comes on.** (In step 2.2. Top of the control panel, diagram)

The higher load cools the water. Cooler water shrinks, so the pressure falls. A lower load takes less heat out of the water, so it warms and the pressure rises again. While the load rises the pressure can dip to about 2040 psi and come back by itself, so the limit here is 2036 psi.

- 3.7.1 Leave it only while Primary pressure reads above 2036 psi. It goes out by itself once Primary pressure recovers.
- 3.7.2 If Primary pressure reads 2036 psi or less, type a number in LOAD that is 10 lower than Output, press Enter, and keep ΔREF in range with the rods as in step 2.2.

**3.8 If the reactor trips.**

- 3.8.1 Stop here. These steps work only while the reactor runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at the load you chose. The amount of xenon, a gas that absorbs neutrons, keeps changing for a day or more, and the water temperature moves with it. Next: "Hold power".
