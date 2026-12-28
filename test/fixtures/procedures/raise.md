### Raise power

Take the plant from 10 MW to full power, 100 MW. You lower the boron first, then set the turbine's Load to 90 MW and later to 100. The falling boron warms the water. The rods correct what is left: you move them when ΔREF, a reading under CONTROL, goes out of its range. About 65 plant-minutes.

**1 Before you start**

- 1.1 Reactor at power: Reactor power above 9 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 Control rods below 600 of 627: this procedure follows "Start the reactor", not a power preset.
- 1.4 Boron above 900 ppm, the first number you type.
- 1.5 IR HIGH FLUX reads BLOCKED.
- 1.6 PR HIGH (LOW SETPT) reads BLOCKED.

**2 Steps**

**2.1 Check the plant is ready. The turbine now sets the power. The boron and the rods set the water temperature.**

- 2.1.1 Startup tab: check AUTO is lit under SG FEED.
- 2.1.2 Startup tab: press TRIP BLOCKS to open the list. Check that the IR HIGH FLUX and PR HIGH (LOW SETPT) rows read BLOCKED. Do not press the BLOCKED buttons: a press takes the block off.
- 2.1.3 Press TRIP BLOCKS again to close the list.
- 2.1.4 If IR HIGH FLUX does not read BLOCKED, press BLOCK on that row once.
- 2.1.5 If PR HIGH (LOW SETPT) does not read BLOCKED, press BLOCK on that row once.
- 2.1.6 If TRIP is lit, press LATCH on the Startup tab.
- 2.1.7 Check Output reads 8 MW or more.
- 2.1.8 If LOAD reads below 10, type 10 in LOAD and press Enter.

**2.2 Lower the boron a little and let the water warm up before you raise the load.**

- 2.2.1 Press SLOW under CONTROL.
- 2.2.2 At power tab: type 2 in RATE and press Enter.
- 2.2.3 Type 900 in the BORON box and press Enter.
- 2.2.4 Wait for ΔREF, under CONTROL, to read above +5.0.

**2.3 Raise the load to 90 MW and lower the boron again.**

- 2.3.1 If TRIP is lit, press LATCH on the At power tab.
- 2.3.2 If RATE on the At power tab does not read 2, type 2 in it and press Enter.
- 2.3.3 Type 90 in LOAD and press Enter. Do not wait: the falling boron warms the water, and the higher load takes that heat away.
- 2.3.4 Type 860 in the BORON box and press Enter.
- 2.3.5 If SLOW is not lit, press SLOW under CONTROL.
- 2.3.6 *Continuous action.* Keep ΔREF between −7.0 and +7.0. In range, leave the rods alone.
- 2.3.7 Wait for Output to read 90 MW and for ΔREF to stay in range for 15 plant-seconds. Leave RATE at 2 MW/min.
- 2.3.8 If ΔREF is below −7.0, hold WITHDRAW until it reads above −5.0, then let go.
- 2.3.9 If the plant lowered Load because the water was too hot and ΔREF is high, hold INSERT until it reads below +5.0, then let go.
- 2.3.10 After LOAD reads 90: if ΔREF is above +7.0, hold INSERT until it reads below +5.0, then let go.

**2.4 Raise the last 10 MW at half speed.**

- 2.4.1 If TRIP is lit, press LATCH on the At power tab.
- 2.4.2 If BORON does not read 860, type 860 in it and press Enter.
- 2.4.3 At power tab: type 1 in RATE and press Enter.
- 2.4.4 Type 100 in LOAD and press Enter. Do not wait: less boron and the rods you withdraw warm the water, and the higher load takes that heat away.
- 2.4.5 If SLOW is not lit, press SLOW under CONTROL.
- 2.4.6 *Continuous action.* Keep ΔREF between 0.0 and +7.0. In range, leave the rods alone.
- 2.4.7 Wait for Output to read 100 MW and for ΔREF to stay in range for 15 plant-seconds. Leave BORON at 860 ppm.
- 2.4.8 If ΔREF is below 0.0, hold WITHDRAW until it reads above +2.0, then let go.
- 2.4.9 If the plant lowered Load because the water was too hot and ΔREF is high, hold INSERT until it reads below +5.0, then let go.
- 2.4.10 After LOAD reads 100: if ΔREF is above +7.0, hold INSERT until it reads below +5.0, then let go.

**2.5 Let the plant settle at 100 MW.**

- 2.5.1 If TRIP is lit, press LATCH on the At power tab.
- 2.5.2 If LOAD reads below 100, type 100 in LOAD and press Enter.
- 2.5.3 If CONTROL reads 619 or higher and ΔREF is below −5.0, lower BORON by 50 ppm, once. Then wait up to 40 plant-minutes for ΔREF to rise.
- 2.5.4 If SLOW is not lit, press SLOW under CONTROL.
- 2.5.5 *Continuous action.* Keep ΔREF between −5.0 and +3.0. In range, leave the rods alone.
- 2.5.6 Wait for ΔREF to stay in range for 5 plant-minutes without a break, with Output at 100 MW and Reactor power near 100 %.
- 2.5.7 If ΔREF is below −5.0, hold WITHDRAW until it reads above −3.0, then let go.
- 2.5.8 If LOAD reads below 100 and the water is too hot and ΔREF is high, hold INSERT until it reads below +2.0, then let go.
- 2.5.9 If ΔREF is above +3.0, hold INSERT until it reads below +2.0, then let go.

**3 If something goes wrong**

**3.1 If Shutdown rods are going in.**

They can trip the reactor.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. They come back out by themselves.

**3.2 If Shutdown rods are not all the way out.**

- 3.2.1 Startup tab: press WITHDRAW under SHUTDOWN once. They go out by themselves.

**3.3 If IR HIGH FLUX does not read BLOCKED.** (In steps 2.2 to 2.5)

It can trip the reactor.

- 3.3.1 Startup tab: press TRIP BLOCKS, then BLOCK on that row once.

**3.4 If PR HIGH (LOW SETPT) does not read BLOCKED.** (In steps 2.2 to 2.5)

It can trip the reactor.

- 3.4.1 Startup tab: press TRIP BLOCKS, then BLOCK on that row once.

**3.5 If Coolant temp is almost 590 °F.** (In steps 2.2 to 2.5)

The plant trips on high temperature before it trips on high power.

- 3.5.1 Tap INSERT 8 times, then wait a plant-minute.
- 3.5.2 Repeat until Coolant temp reads below 577 °F.

**3.6 If BORON is too high.** (In steps 2.3 to 2.5)

With this much boron the water cools as the load rises, and the rods cannot make up for it.

- 3.6.1 Type 860 in the BORON box and press Enter.

**3.7 If the water is getting too warm.** (In steps 2.2 and 2.3)

There is less boron, so the water warms up. The turbine must take more steam to cool it.

- 3.7.1 Type 90 in LOAD and press Enter.

**3.8 If LETDOWN reads ISOLATED.**

Letdown takes water out. With it shut, the warming water fills the pressurizer and trips the reactor.

- 3.8.1 At power tab: press OPEN under LETDOWN.

**3.9 If the two startup trips are no longer blocked.**

Both blocks release by themselves when Reactor power falls below 8 %. Without them the reactor trips at 25 % on the way up.

- 3.9.1 Startup tab: press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row.
- 3.9.2 Press BLOCK on the PR HIGH (LOW SETPT) row.
- 3.9.3 If a row does not read BLOCKED, wait a plant-minute and repeat.

**3.10 If the alarm "Pressurizer Pressure Low" comes on.** (In step 2.3)

- 3.10.1 Leave it, because the higher load cools the water. Cooler water shrinks, so the pressure falls until the lower boron and the rods warm it. This holds only while Primary pressure reads above 2040 psi.

**3.11 If the reactor trips.**

- 3.11.1 Stop here. The steps above need a reactor that runs.

The plant is at full power: Output 100 MW. Xenon, a gas that absorbs neutrons, now builds up and cools the water. The next procedure goes on with this same plant.
