### Start the reactor

Start the reactor from Mode 3, Hot Standby. Make it critical, which means the chain reaction keeps itself going. Raise power past 5 % into Mode 1, At Power, then start making electricity with the turbine. About 2 to 2½ plant-hours.

**1 Prerequisites**

- 1.1 Hot: Coolant temp 544 to 549 °F.
- 1.2 At pressure: Primary pressure 2200 to 2270 psi.
- 1.3 Reactor shut down: Reactor power below 1 %.
- 1.4 Coolant pumps running: Coolant flow above 90 %.
- 1.5 Control rods all the way in: CONTROL reads 0 of 627.
- 1.6 Shutdown rods all the way out: SHUTDOWN on the Reactor tab reads 627 of 627.
- 1.7 Main feed not shut off: RESTORE under SG FEED on the Secondary tab is dark.
- 1.8 Little xenon left from the last run: Xenon below 20 % on the Indications tab. Xenon is a gas that absorbs neutrons.
- 1.9 No water being lost: Pressurizer level above 20 %.
- 1.10 Main steam valve open: on the Secondary tab the button beside MSIV reads CLOSE. The button names what a press would do, so CLOSE means the valve is open.
- 1.11 Condenser ready to take steam: STEAM DUMP on the Secondary tab reads neither NO VACUUM nor NO CIRC WTR (no cooling water for the condenser).

**2 Steps**

**2.1 Confirm the plant is in Mode 3, Hot Standby.** (Primary tab and Reactor tab and Safety tab, diagram)

- 2.1.1 Check Coolant temp reads 544 to 549 °F.
- 2.1.2 Check Primary pressure reads 2200 to 2270 psi.
- 2.1.3 On the diagram: check Coolant flow reads 90 % or more. In a small window the percentage stands beside RCP on the Primary tab.
- 2.1.4 Check Startup rate reads −0.02 to +0.02.
- 2.1.5 Reactor tab: check SHUTDOWN reads 627 of 627.
- 2.1.6 Safety tab: check AUTO is lit under ECCS (the emergency cooling pumps).

**2.2 Set boron to 920 ppm.** (Reactor tab, diagram)

- 2.2.1 Type 920 in the BORON box and press Enter.
- 2.2.2 Wait for Boron on the diagram to read 910 to 930 ppm and BORON to read HOLD (the boron has reached the number you typed).

**2.3 Get the steam generator (SG) ready before the reactor goes critical.** (Secondary tab)

- 2.3.1 Check AUTO is lit under AUX FEED. If not, press it.
- 2.3.2 Check AUX FEED reads RUNNING or HOLDING (pump on, valve shut).
- 2.3.3 Check AUTO is lit under STEAM DUMP. If not, press it.
- 2.3.4 Check DUMP SETPOINT reads 1020 psi.

**2.4 Plot the first 1/M point. Each point compares the neutron count at the start with the count now, at one rod position. The line through the points predicts the rod position where the reactor goes critical.** (Reactor tab)

- 2.4.1 Press 1/M PLOT, then Plot point. Then close the window with its ✕.

**2.5 Plot the second 1/M point after the first rod withdrawal.** (Reactor tab, top of the control panel, diagram)

- 2.5.1 Press FAST, then hold WITHDRAW under CONTROL until Source range reads 7.0e2 (700 counts a second) or more (near CONTROL 380 to 410).
- 2.5.2 Watch Source range on the diagram for half a plant-minute. The number jumps up and down by about a tenth. Go on when it reads 7.0e2 or more most of the time. If it reads lower most of the time, tap WITHDRAW once and watch again.
- 2.5.3 Wait for Startup rate to read +0.03 or less, then press 1/M PLOT, then Plot point. Then close the window with its ✕, because it covers gauges.

**2.6 Plot the third 1/M point.** (Reactor tab, top of the control panel, diagram)

- 2.6.1 Press MED, then hold WITHDRAW under CONTROL until Source range reads 1.4e3 or more (near CONTROL 435 to 455).
- 2.6.2 Watch Source range on the diagram for half a plant-minute. The number jumps up and down by about a tenth. Go on when it reads 1.4e3 or more most of the time. If it reads lower most of the time, tap WITHDRAW once and watch again.
- 2.6.3 Wait for Startup rate to read +0.03 or less, then press 1/M PLOT, then Plot point.
- 2.6.4 Read the predicted rod position in the 1/M PLOT window. Then close the window with its ✕.

**2.7 Plot the fourth 1/M point after a shorter rod withdrawal.** (Reactor tab, top of the control panel, diagram)

- 2.7.1 Press MED, then hold WITHDRAW until CONTROL reads 465.
- 2.7.2 Watch Source range on the diagram for half a plant-minute. The number jumps up and down by about a tenth. Go on when it reads 3.0e3 or more most of the time.
- 2.7.3 If it stays lower for two plant-minutes, tap WITHDRAW once and wait again.
- 2.7.4 Wait for Startup rate to read +0.03 or less, then press 1/M PLOT, then Plot point. Then close the window with its ✕, because it covers gauges.

**2.8 Plot the last 1/M point. Step 2.10 uses its prediction.** (Reactor tab, top of the control panel, diagram)

- 2.8.1 Press SLOW, because MED trips the reactor here. Then hold WITHDRAW under CONTROL until Source range reads 7.0e3 or more (near CONTROL 485).
- 2.8.2 Watch Source range on the diagram for half a plant-minute. The number jumps up and down by about a tenth. Go on when it reads 7.0e3 or more most of the time.
- 2.8.3 Wait for Startup rate to read 0.00 to +0.03, then press 1/M PLOT, then Plot point.
- 2.8.4 Read the predicted rod position in the 1/M PLOT window and note it for steps 2.10 and 2.11. Then close the window with its ✕.
- 2.8.5 If Source range passes 2.0e4, the rods went too far: press MED (safe here, because the rods go in), insert to 485, then plot once Startup rate rises back to 0.00 or more.

**2.9 Block the source range trip, which would shut the reactor down as the count rises. The plant allows the block once Intermediate range reads 1.0e-10 A.** (Reactor tab, diagram)

- 2.9.1 Check Intermediate range reads 1.0e-10 A or more and Source range still shows a count. Intermediate range is the number in A (amperes) under Reactor power. In 1.0e-10, read the part after the e: −10 is ten times more than −11.
- 2.9.2 Press TRIP BLOCKS, then BLOCK on the SR HIGH FLUX row (SR is Source range).
- 2.9.3 Check Source range shows no number any more, then press TRIP BLOCKS to close the list.

**2.10 Make the reactor critical: the chain reaction keeps itself going. Hold Startup rate at +0.3 to +1.0.** (Reactor tab, top of the control panel, diagram)

- 2.10.1 Press SLOW, then hold WITHDRAW until CONTROL reads 3 steps less than the 1/M prediction. Without a prediction, stop when Startup rate reads +0.3. Then wait a plant-minute.
- 2.10.2 Hold WITHDRAW at SLOW until Startup rate reads +0.5.
- 2.10.3 Leave the rods alone until Startup rate stays at +0.3 to +1.0 for a plant-minute. Then go on within 5 plant-minutes, because power keeps rising.
- 2.10.4 If Startup rate reads below +0.3 after the plant-minute, tap WITHDRAW once and wait again.
- 2.10.5 *Continuous action.* Keep Startup rate at +1.0 or less.
- 2.10.6 If Startup rate reads above +1.0, tap INSERT 8 times. Then wait a plant-minute.

**2.11 Hold Intermediate range near 1.0e-8 A. Find the rod position where power neither rises nor falls.** (Reactor tab, top of the control panel, diagram)

- 2.11.1 Wait for Intermediate range to read 9.0e-9 A or more. That is just under 1.0e-8. If it stops lower, tap WITHDRAW.
- 2.11.2 Press MED, then hold INSERT until CONTROL reads the 1/M prediction. Without a prediction, insert about 16 steps.
- 2.11.3 Wait for Startup rate to stay at −0.02 to +0.02 with the rods still for two plant-minutes.
- 2.11.4 If Startup rate reads above +0.02, tap INSERT once and wait two plant-minutes again.
- 2.11.5 If Startup rate reads below −0.02, tap WITHDRAW once and wait two plant-minutes again.
- 2.11.6 When Startup rate has stayed at −0.02 to +0.02 for two plant-minutes, read CONTROL. This is the rod position where the reactor is critical. It is normally within 3 steps of the 1/M prediction.

**2.12 Raise power to about 1 %, where the water starts to warm.** (Top of the control panel, diagram)

- 2.12.1 Press SLOW, then tap WITHDRAW under CONTROL once a plant-minute. Read Startup rate just before each tap, and stop when that number is +0.15 or more.
- 2.12.2 If the 1/M PLOT window is open, close it with its ✕.
- 2.12.3 Leave the rods alone until Reactor power reads 1.0 % or more. The percentage is the small number under the one in A. For more than half of the wait it stays at 0.0 %. This is normal.
- 2.12.4 If Startup rate is above +0.4, tap INSERT 8 times, then wait half a plant-minute.
- 2.12.5 Wait for Startup rate to fall to +0.10 or less. Keep Reactor power at 5 % or less. Then go on within 5 plant-minutes: the steam generator is losing water.

**2.13 Start main feed, then put Auxiliary feed on standby.** (Secondary tab, diagram)

- 2.13.1 Type 50 in the SG FEED box (50 gpm) and press Enter.
- 2.13.2 When Reactor power reads 1.5 % or more, type 100 in the SG FEED box and press Enter. If the level stops rising before that, do it then.
- 2.13.3 Wait for Steam gen. level to read 60 %.
- 2.13.4 Press AUTO under SG FEED. It reads TO 65 % while it brings the level up, then HOLDING. You need not wait for HOLDING.
- 2.13.5 Press STOP under AUX FEED, then CONFIRM? within 3 seconds if the button asks.
- 2.13.6 Press AUTO under AUX FEED. In AUTO it stays off for now, and starts by itself if Steam gen. level falls too low.

**2.14 Raise power past 5 %, into Mode 1, At Power.** (Top of the control panel, diagram)

- 2.14.1 Press SLOW, then tap WITHDRAW under CONTROL twice (2 steps).
- 2.14.2 Wait one plant-minute while Startup rate rises and falls back.
- 2.14.3 Repeat lines 2.14.1 and 2.14.2 until Reactor power reads above 5 % (about 4 times).

**2.15 Start the turbine and let reactor power rise to match it.** (Secondary tab, top of the control panel, diagram)

- 2.15.1 Secondary tab: press LATCH.
- 2.15.2 Type 10 in LOAD and press Enter.
- 2.15.3 Wait for Output to read 8 to 12 MW.
- 2.15.4 Secondary tab: when Output reads 8 MW or more, press AUTO under STEAM DUMP, which is now yellow. STEAM DUMP then reads HOLDS TEMP.
- 2.15.5 If Coolant temp falls to about 540 °F and Pressurizer level to about 21 %, leave the rods alone. This is normal: the turbine now takes more heat than the reactor makes, and cooler water takes up less room. ΔREF, the reading under SCRAM, falls to about −11.0. It shows how far Coolant temp is from the temperature that fits the load. The level may fall this far: letdown shuts by itself only below 17 %.

**2.16 Block the two startup trips, which would shut the reactor down at 25 % and 35 %.** (Reactor tab, diagram)

- 2.16.1 Wait for Reactor power to read 8.5 % or more.
- 2.16.2 Press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row (IR is Intermediate range).
- 2.16.3 Leave the SR HIGH FLUX row alone. Its red RELEASE? is normal.
- 2.16.4 Press BLOCK on the PR HIGH (LOW SETPT) row (PR is power range).
- 2.16.5 If a block does not stay on, Reactor power is still too low. Wait for it to read 8.5 % or more and press BLOCK again.
- 2.16.6 Check both rows read BLOCKED, then press TRIP BLOCKS to close the list.

**2.17 Confirm the plant is in Mode 1, At Power.** (Top of the control panel, diagram)

- 2.17.1 Check Reactor power reads above 9 %.
- 2.17.2 Check Output reads near 10 MW and LOAD reads 10 MW.
- 2.17.3 If LOAD does not read 10, type 10 in LOAD and press Enter.

**3 If something goes wrong**

**3.1 If the SHUTDOWN number is falling, or has stopped below 627.** (Reactor tab)

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once.

- 3.1.1 Reactor tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.2 If SR HIGH FLUX does not read BLOCKED.** (In steps 2.10 to 2.15. Reactor tab)

Without the block, this trip shuts the reactor down as power rises.

- 3.2.1 Reactor tab: press TRIP BLOCKS, then BLOCK on that row once.

**3.3 If IR HIGH FLUX or PR HIGH (LOW SETPT) does not read BLOCKED.** (In step 2.17. Reactor tab)

Without the block, this trip shuts the reactor down as power rises.

- 3.3.1 Reactor tab: press TRIP BLOCKS, then BLOCK on the IR HIGH FLUX row, if it does not read BLOCKED.
- 3.3.2 Do the same on the PR HIGH (LOW SETPT) row, if it does not read BLOCKED.

**3.4 If SG FEED reads ISOLATED.** (In steps 2.13 to 2.17. Secondary tab)

Steam gen. level went too high, so the plant shut main feed off. A number typed in the SG FEED box does nothing now, and the level will fall.

- 3.4.1 Secondary tab: press RESTORE under SG FEED, then AUTO.
- 3.4.2 If SG FEED still reads ISOLATED a plant-minute later, repeat.

**3.5 If the turbine has tripped.** (In steps 2.15 to 2.17. Secondary tab, top of the control panel, diagram)

It takes no steam, so Output stays at 0.

- 3.5.1 Secondary tab: press LATCH once.
- 3.5.2 Type 10 in LOAD and press Enter.
- 3.5.3 Wait for Output to read 8 MW.

**3.6 If Reactor power is above 9 % before Output reads 8 MW.** (In steps 2.13 to 2.15. Top of the control panel, diagram)

The turbine takes little or no steam yet. The feed may not keep up, and the reactor trips when Steam gen. level falls to 17 %.

- 3.6.1 Tap INSERT 10 times in one go, then wait a plant-minute.
- 3.6.2 Repeat until Reactor power reads under 7 %.

**3.7 If Reactor power is above 5 % before AUTO is lit under SG FEED.** (In steps 2.12 and 2.13. Secondary tab, top of the control panel, diagram)

More power boils more water, so the steam generator cannot fill.

- 3.7.1 Type 100 in the SG FEED box on the Secondary tab and press Enter.
- 3.7.2 Tap INSERT 5 times in one go, wait a plant-minute, and repeat until Reactor power reads under 5 %.

**3.8 If AUTO is not lit under SG FEED.** (In steps 2.14 to 2.17. Secondary tab)

AUTO holds Steam gen. level near 65 % while the power changes. A number typed in the SG FEED box switches AUTO off.

- 3.8.1 Secondary tab: press AUTO under SG FEED.

**3.9 If Steam gen. level is falling.** (In steps 2.12 and 2.13. Secondary tab, top of the control panel, diagram)

Auxiliary feed cannot replace the steam the reactor now makes. At 17 % the reactor trips.

- 3.9.1 Type 100 in the SG FEED box on the Secondary tab and press Enter.
- 3.9.2 Tap INSERT 5 times in one go, wait a plant-minute, and repeat until Reactor power reads under 5 %.
- 3.9.3 Wait for Steam gen. level to pass 34 %.

**3.10 If LETDOWN reads ISOLATED.** (In steps 2.12 to 2.17. Primary tab)

Letdown takes water out. It shuts by itself when Pressurizer level falls under 17 %. If it stays shut, the level rises until the reactor trips.

- 3.10.1 Primary tab: press OPEN under LETDOWN.

**3.11 If the alarm "Turbine Trip / Low Steam Demand" comes on.** (In steps 2.1 to 2.15)

- 3.11.1 Leave it, because the turbine is not running yet. It goes out in step 2.15, when the turbine takes steam.

**3.12 If the alarm "Condenser Hotwell Level High" comes on.** (In steps 2.12 and 2.13)

- 3.12.1 Leave it, because the steam dump carries heat away, and its steam turns back to water in the condenser.

**3.13 If the reactor trips.**

- 3.13.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

The reactor is critical in Mode 1, At Power, and Output reads 10 MW. SR HIGH FLUX, IR HIGH FLUX and PR HIGH (LOW SETPT) are all blocked. While you wait here, Coolant temp stays at about 540 to 544 °F and Pressurizer level moves between 21 and 29 %. This is normal. "Raise power" begins by warming the water.
