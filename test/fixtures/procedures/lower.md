### Lower power

Bring the plant down from full power to low power in stages. In each stage you lower the turbine's Load first and let the reactor follow it down. Then you insert rods so Coolant temp does not stay above its band, the range where its number reads green. About 40 plant-minutes.

**1 Prerequisites**

- 1.1 Reactor at power: Reactor power above 10 %.
- 1.2 Turbine running: Output above 5 MW.
- 1.3 LOAD reads above 75 MW. Step 2.2 lowers it to 75.
- 1.4 Coolant temp above 560 °F.
- 1.5 AUTO is lit under SG FEED on the At power tab.
- 1.6 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 Start adding boron before you lower the load.** (At power tab, diagram)

- 2.1.1 Type 680 in the BORON box, or Boron on the diagram plus 30 if that is more. Press Enter.

**2.2 Lower the load to 75 MW. The reactor follows the turbine.** (Top of the control panel, diagram)

- 2.2.1 If RATE (how fast LOAD changes, in MW a minute) on the At power tab does not read 5, type 5 in it and press Enter.
- 2.2.2 Type 75 in LOAD and press Enter.
- 2.2.3 Watch Reactor power fall while Coolant temp rises.
- 2.2.4 *Continuous action.* After LOAD reads 75: bring Coolant temp below 577 °F and keep it there.
- 2.2.5 Wait for Output to be steady near 75 MW, with Coolant temp in range. Leave Load alone for 2 plant-minutes. Leave RATE at 5 MW/min or less.
- 2.2.6 If Coolant temp reads 577 °F or more, tap INSERT 3 times under CONTROL.
- 2.2.7 After each set of taps, wait a plant-minute, then read Coolant temp again.
- 2.2.8 Wait for Reactor power to read below 80 %.

**2.3 Lower the load to 50 MW. Insert rods to cool the water.** (Top of the control panel, diagram)

- 2.3.1 Type 50 in LOAD and press Enter.
- 2.3.2 *Continuous action.* After LOAD reads 50: bring Coolant temp below 569 °F and keep it there.
- 2.3.3 Wait for Output to be steady near 50 MW, with Coolant temp in range. Leave Load alone for 2 plant-minutes.
- 2.3.4 If Coolant temp reads 569 °F or more, tap INSERT 5 times under CONTROL.
- 2.3.5 After each set of taps, wait a plant-minute, then read Coolant temp again.
- 2.3.6 Wait for Reactor power to read below 70 %.
- 2.3.7 If Coolant temp reads below 559 °F, leave the rods. The next load drop warms the water.

**2.4 Lower the load to 30 MW at 2 MW/min. At low load the reactor is slower to follow.** (Top of the control panel, diagram)

- 2.4.1 At power tab: type 2 in RATE and press Enter.
- 2.4.2 Type 30 in LOAD and press Enter.
- 2.4.3 *Continuous action.* After LOAD reads 30: bring Coolant temp below 562 °F and keep it there.
- 2.4.4 Wait for Output to stay near 30 MW for 10 plant-seconds, with Coolant temp in range. Leave Load alone for 2 plant-minutes.
- 2.4.5 If Coolant temp reads 562 °F or more, tap INSERT 5 times under CONTROL.
- 2.4.6 After each set of taps, wait a plant-minute, then read Coolant temp again.
- 2.4.7 Wait for Reactor power to read below 45 %.
- 2.4.8 If Coolant temp reads below 552 °F, leave the rods. The next load drop warms the water.

**2.5 Lower the load to 15 MW. Steady the temperature.** (Top of the control panel, diagram)

- 2.5.1 Type 15 in LOAD and press Enter.
- 2.5.2 *Continuous action.* After LOAD reads 15: keep Coolant temp between 547 and 557 °F.
- 2.5.3 Wait for Output to stay near 15 MW for 30 plant-seconds, with Coolant temp in range. Leave Load alone for 2 plant-minutes. Leave RATE on the At power tab at 2 MW/min or less.
- 2.5.4 If Coolant temp reads 557 °F or more, tap INSERT 4 times under CONTROL.
- 2.5.5 Heatup, cooldown tab: if COOLDOWN (how fast Coolant temp changes; minus means cooling) reads below −30 °F/hr (for example −50), tap WITHDRAW 5 times.
- 2.5.6 If Coolant temp reads below 547 °F, tap WITHDRAW 5 times.
- 2.5.7 After each set of taps, wait a plant-minute, then read Coolant temp and, on the Heatup, cooldown tab, COOLDOWN.
- 2.5.8 If CONTROL reads 619 or higher and Coolant temp is still below 547 °F, lower BORON on the At power tab by 50 ppm, once. Then wait up to 40 plant-minutes for the water to warm.
- 2.5.9 If RATE on the At power tab reads above 2, type 2 in it and press Enter.
- 2.5.10 Heatup, cooldown tab: wait for COOLDOWN to read between −30 and +30 °F/hr.
- 2.5.11 Then check Coolant temp reads 547 to 561 °F and COOLDOWN reads −30 to +30 °F/hr. Above 557 °F is fine here, up to 561 °F, once the temperature holds steady.

**3 If something goes wrong**

**3.1 If SHUTDOWN is counting down, or has stopped below 627.**

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.2 If Steam pressure is above 1035 psi.** (In steps 2.4 and 2.5. Top of the control panel, diagram)

The water is too hot for this load. The steam generator pressure alarm lights if it gets hotter.

- 3.2.1 Tap INSERT 5 times, then wait a plant-minute.
- 3.2.2 Repeat until Steam pressure reads below 1015 psi.

**3.3 If STEAM DUMP reads ARMED.** (In steps 2.2 to 2.5)

If the water gets hot now, the dump opens and holds Reactor power up.

- 3.3.1 Wait until Dump on the diagram reads 0 %, or is gone: it is shown only while the steam dump is open.
- 3.3.2 Startup tab: when AUTO under STEAM DUMP turns yellow, press AUTO.
- 3.3.3 If STEAM DUMP still reads ARMED a plant-minute later, repeat.

**3.4 If LETDOWN reads ISOLATED.**

Letdown takes water out. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.4.1 At power tab: press OPEN under LETDOWN.

**3.5 If the alarm "Pressurizer Pressure Low" comes on.** (In steps 2.2 to 2.4. Diagram)

- 3.5.1 Leave it, because the water shrinks as it cools, so the pressure falls. It goes out by itself once Primary pressure recovers. This holds only while Primary pressure reads above 2100 psi.

**3.6 If the reactor trips.**

- 3.6.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at 15 MW, Reactor power is about 11 to 16 %, and Coolant temp is in its band. Go straight on to "Shut the reactor down". If you wait here, the plant slowly cools below its band.
