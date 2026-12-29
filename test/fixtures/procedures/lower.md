### Lower power

Bring the plant down from full power to low power in four stages. In each stage you raise the boron, lower the turbine's Load right away and let the reactor follow it down. The rods keep ΔREF between −5.0 and +5.0. About 60 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 10 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 LOAD reads above 75 MW. Step 2.2 lowers it to 75.
- 1.4 Coolant temp above 560 °F.
- 1.5 AUTO is lit under SG FEED on the At power tab.
- 1.6 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 Raise the boron for the first stage.** (Top of the control panel)

- 2.1.1 Raise BORON by 25 ppm, 1 ppm for each MW you take off: read the number in the BORON box, type a number 25 higher and press Enter.

**2.2 Lower the load to 75 MW. The reactor follows the turbine.** (Top of the control panel, diagram)

- 2.2.1 If RATE (how fast LOAD changes) on the At power tab does not read 2 MW/min, type 2 in it and press Enter.
- 2.2.2 If the BORON box and Boron on the diagram differ by more than 50 ppm, type the diagram's number plus 25 in the BORON box and press Enter.
- 2.2.3 Type 75 in LOAD and press Enter. Do not wait for the boron: it arrives while the load falls.
- 2.2.4 Watch Reactor power fall along with Output.
- 2.2.5 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.2.6 Wait for Output to be steady near 75 MW, with ΔREF in range. Leave Load alone for 2 plant-minutes. Leave RATE at 2 MW/min or less.
- 2.2.7 If ΔREF reads above +5.0 at 75 MW, tap INSERT 5 times under CONTROL.
- 2.2.8 If ΔREF reads below −5.0 at 75 MW, tap WITHDRAW 5 times under CONTROL.
- 2.2.9 After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.2.10 Wait for Reactor power to read below 80 %.

**2.3 Raise the boron again and lower the load to 50 MW.** (Top of the control panel, diagram)

- 2.3.1 Raise BORON by 25 ppm, 1 ppm for each MW you take off: read the number in the BORON box, type a number 25 higher and press Enter.
- 2.3.2 Type 50 in LOAD and press Enter.
- 2.3.3 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.3.4 Wait for Output to be steady near 50 MW, with ΔREF in range. Leave Load alone for 2 plant-minutes.
- 2.3.5 If ΔREF reads above +5.0 at 50 MW, tap INSERT 5 times under CONTROL.
- 2.3.6 If ΔREF reads below −5.0 at 50 MW, tap WITHDRAW 5 times under CONTROL.
- 2.3.7 After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.3.8 Wait for Reactor power to read below 70 %.

**2.4 Raise the boron again and lower the load to 30 MW.** (Top of the control panel, diagram)

- 2.4.1 Raise BORON by 20 ppm, 1 ppm for each MW you take off: read the number in the BORON box, type a number 20 higher and press Enter.
- 2.4.2 Type 30 in LOAD and press Enter.
- 2.4.3 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.4.4 Wait for Output to stay near 30 MW for 10 plant-seconds, with ΔREF in range. Leave Load alone for 2 plant-minutes.
- 2.4.5 If ΔREF reads above +5.0 at 30 MW, tap INSERT 5 times under CONTROL.
- 2.4.6 If ΔREF reads below −5.0 at 30 MW, tap WITHDRAW 5 times under CONTROL.
- 2.4.7 After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.4.8 Wait for Reactor power to read below 45 %.

**2.5 Raise the boron once more and lower the load to 15 MW. Steady the temperature.** (Top of the control panel, diagram)

- 2.5.1 Raise BORON by 15 ppm, 1 ppm for each MW you take off: read the number in the BORON box, type a number 15 higher and press Enter.
- 2.5.2 Type 15 in LOAD and press Enter.
- 2.5.3 *Continuous action.* Keep ΔREF between −5.0 and +5.0. In range, leave the rods alone.
- 2.5.4 Wait for Output to stay near 15 MW for 30 plant-seconds, with ΔREF in range. Leave Load alone for 2 plant-minutes. Leave RATE on the At power tab at 2 MW/min or less.
- 2.5.5 If ΔREF reads above +5.0 at 15 MW, tap INSERT 5 times under CONTROL.
- 2.5.6 If ΔREF reads below −5.0 at 15 MW, tap WITHDRAW 5 times under CONTROL.
- 2.5.7 After each set of taps, wait a plant-minute, then read ΔREF again.
- 2.5.8 Heatup, cooldown tab: if COOLDOWN (how fast Coolant temp changes; minus means cooling) reads below −30 °F/hr (for example −50), tap WITHDRAW 5 times.
- 2.5.9 If CONTROL reads 619 or higher and ΔREF is still below −5.0, lower BORON by 50 ppm, once. Then wait up to 40 plant-minutes for the water to warm.
- 2.5.10 Heatup, cooldown tab: wait for COOLDOWN to read between −30 and +30 °F/hr.
- 2.5.11 Then check Coolant temp reads 547 to 557 °F and COOLDOWN reads −30 to +30 °F/hr.

**3 If something goes wrong**

**3.1 If SHUTDOWN is counting down, or has stopped below 627.**

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.2 If Steam pressure is above 1035 psi.** (In steps 2.4 and 2.5. Top of the control panel, diagram)

The water is too hot for this load. The steam generator pressure alarm lights if it gets hotter.

- 3.2.1 Tap INSERT 5 times, then wait a plant-minute.
- 3.2.2 Repeat until Steam pressure reads below 1015 psi.

**3.3 If STEAM DUMP reads ARMED.** (In steps 2.2 to 2.5. Top of the control panel)

If the water gets hot now, the dump opens and holds Reactor power up.

- 3.3.1 If Dump on the diagram reads above 0 %, tap INSERT 5 times and wait a plant-minute. Repeat until it reads 0 %, or is gone: it is shown only while the steam dump is open.
- 3.3.2 Startup tab: when AUTO under STEAM DUMP turns yellow, press AUTO.
- 3.3.3 If STEAM DUMP still reads ARMED a plant-minute later, repeat.

**3.4 If LETDOWN reads ISOLATED.**

Letdown takes water out. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.4.1 At power tab: press OPEN under LETDOWN.

**3.5 If the reactor trips.**

- 3.5.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at 15 MW, Reactor power is about 11 to 16 %, and Coolant temp is in its band. Go straight on to "Shut the reactor down". If you wait here, the plant slowly cools below its band.
