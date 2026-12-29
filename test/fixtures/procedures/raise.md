### Raise power

Take the plant from 10 MW to full power, 100 MW. You lower the boron first, then set the turbine's Load to 90 MW and later to 100. The falling boron warms the water. The rods correct what is left: you move them when ΔREF goes out of its range. ΔREF is a reading under SCRAM. It shows how far Coolant temp is above (+) or below (−) the temperature that fits the load. About 65 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 9 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 Control rods below 600 of 627. The steps fit the plant that "Start the reactor" leaves, not a plant loaded at power.
- 1.4 Boron above 900 ppm. Step 2.2 lowers it to 900.
- 1.5 AUTO is lit under SG FEED on the At power tab.
- 1.6 At pressure: Primary pressure above 2150 psi.
- 1.7 IR HIGH FLUX reads BLOCKED in the TRIP BLOCKS list on the Startup tab.
- 1.8 PR HIGH (LOW SETPT) reads BLOCKED in the TRIP BLOCKS list on the Startup tab.

**2 Steps**

**2.1 Check the plant is ready. The turbine now sets the power. The boron and the rods set the water temperature.** (Top of the control panel, diagram)

- 2.1.1 At power tab: check AUTO is lit under SG FEED.
- 2.1.2 Startup tab: press TRIP BLOCKS to open the list. Check that the IR HIGH FLUX and PR HIGH (LOW SETPT) rows read BLOCKED. If a row reads BLOCK, press it once. Do not press a row that reads BLOCKED: a press takes the block off.
- 2.1.3 Press TRIP BLOCKS again to close the list.
- 2.1.4 Check Output reads 8 MW or more.
- 2.1.5 If LOAD reads below 10, type 10 in LOAD and press Enter.

**2.2 Lower the boron a little and let the water warm up before you raise the load.** (Top of the control panel)

- 2.2.1 Press SLOW under CONTROL.
- 2.2.2 At power tab: type 2 in RATE (how fast LOAD changes, in MW a minute) and press Enter.
- 2.2.3 At power tab: type 900 in the BORON box and press Enter.
- 2.2.4 Wait for ΔREF, under SCRAM, to read above +5.0.

**2.3 Raise the load to 90 MW and lower the boron again.** (Top of the control panel, diagram)

- 2.3.1 If RATE on the At power tab does not read 2, type 2 in it and press Enter.
- 2.3.2 Type 90 in LOAD and press Enter. Do not wait: the falling boron warms the water, and the higher load takes that heat away.
- 2.3.3 At power tab: type 860 in the BORON box and press Enter.
- 2.3.4 *Continuous action.* Keep ΔREF between −7.0 and +7.0. It falls fastest in the first 10 plant-minutes, so look at it often then. In range, leave the rods alone.
- 2.3.5 Wait for Output to read 90 MW and for ΔREF to stay in range for 15 plant-seconds. Leave RATE at 2 MW/min.
- 2.3.6 If ΔREF is below −7.0, hold WITHDRAW until it reads above −5.0, then let go.
- 2.3.7 After LOAD reads 90: if ΔREF is above +7.0, hold INSERT until it reads below +5.0, then let go.

**2.4 Raise the last 10 MW at half speed.** (Top of the control panel, diagram)

- 2.4.1 If BORON on the At power tab does not read 860, type 860 in it and press Enter.
- 2.4.2 At power tab: type 1 in RATE and press Enter.
- 2.4.3 Type 100 in LOAD and press Enter. Do not wait: less boron and the rods you withdraw warm the water, and the higher load takes that heat away.
- 2.4.4 *Continuous action.* Keep ΔREF between 0.0 and +7.0. In range, leave the rods alone.
- 2.4.5 Wait for Output to read 100 MW and for ΔREF to stay in range for 15 plant-seconds. Leave BORON at 860 ppm.
- 2.4.6 If ΔREF is below 0.0, hold WITHDRAW until it reads above +2.0, then let go.
- 2.4.7 After LOAD reads 100: if ΔREF is above +7.0, hold INSERT until it reads below +5.0, then let go.

**2.5 Let the plant settle at 100 MW.** (Top of the control panel, diagram)

- 2.5.1 If LOAD reads below 100, type 100 in LOAD and press Enter.
- 2.5.2 If CONTROL reads 619 or higher and ΔREF is below −5.0, lower BORON on the At power tab by 50 ppm, once: read the number in the BORON box, type a number 50 lower and press Enter. Then wait up to 40 plant-minutes for ΔREF to rise.
- 2.5.3 *Continuous action.* Keep ΔREF between −5.0 and +3.0. In range, leave the rods alone.
- 2.5.4 Wait for ΔREF to stay in range for 5 plant-minutes without a break, with Output at 100 MW and Reactor power near 100 %.
- 2.5.5 If ΔREF is below −5.0, hold WITHDRAW until it reads above −3.0, then let go.
- 2.5.6 If LOAD reads less than 100, the plant lowered it because the water was too hot. Hold INSERT until ΔREF reads below +2.0, then let go. Then type 100 in LOAD again and press Enter.
- 2.5.7 If ΔREF is above +3.0, hold INSERT until it reads below +2.0, then let go.

**3 If something goes wrong**

**3.1 If TRIP is lit.** (In steps 2.1, 2.3, 2.4 and 2.5)

- 3.1.1 Press LATCH on the At power tab.

**3.2 If SLOW is not lit.** (In steps 2.3 to 2.5. Top of the control panel)

- 3.2.1 Press SLOW under CONTROL.

**3.3 If LOAD reads less than the number you typed.** (In steps 2.3 and 2.4. Top of the control panel)

The plant lowered it because the water was too hot.

- 3.3.1 Hold INSERT until ΔREF reads below +5.0, then let go. Then type your number in LOAD again and press Enter.

**3.4 If SHUTDOWN is counting down, or has stopped below 627.**

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.4.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.5 If Coolant temp reads 589 °F or more.** (In steps 2.2 to 2.5. Top of the control panel, diagram)

The plant trips on high temperature before it trips on high power.

- 3.5.1 Tap INSERT 8 times, then wait a plant-minute.
- 3.5.2 Repeat until Coolant temp reads below 577 °F.

**3.6 If BORON reads above 880 with LOAD above 10, and the number in the BORON box is not 860.** (In steps 2.3 to 2.5. Top of the control panel)

With this much boron the water cools as the load rises, and the rods cannot make up for it.

- 3.6.1 At power tab: type 860 in the BORON box and press Enter.

**3.7 If Coolant temp reads above 562 °F and LOAD still reads 10.** (In steps 2.2 and 2.3. Top of the control panel, diagram)

There is less boron, so the water warms up. The turbine must take more steam to cool it.

- 3.7.1 Type 90 in LOAD and press Enter.

**3.8 If LETDOWN reads ISOLATED.**

Letdown takes water out. With it shut, the warming water fills the pressurizer and trips the reactor.

- 3.8.1 At power tab: press OPEN under LETDOWN.

**3.9 If IR HIGH FLUX or PR HIGH (LOW SETPT) does not read BLOCKED in the TRIP BLOCKS list.**

Both blocks release by themselves when Reactor power falls below 8 %. Without them the reactor trips at 25 % on the way up.

- 3.9.1 At power tab: press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row.
- 3.9.2 Press BLOCK on the PR HIGH (LOW SETPT) row.
- 3.9.3 If a row does not read BLOCKED, wait a plant-minute and repeat.

**3.10 If the alarm "Pressurizer Pressure Low" comes on.** (In step 2.3. Diagram)

- 3.10.1 Leave it, because the higher load cools the water. Cooler water shrinks, so the pressure falls until the lower boron and the rods warm it. This holds only while Primary pressure reads above 2036 psi.

**3.11 If the reactor trips.**

- 3.11.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at full power: Output 100 MW. Xenon, a gas that absorbs neutrons, now builds up and cools the water. Next: "Hold full power", on this same plant.
