### Heat the plant up

Take the plant from Mode 5, Cold Shutdown to Mode 3, Hot Standby using the heat of the reactor coolant pumps alone. The reactor stays shut down the whole time. About 7½ plant-hours.

**1 Before you start**

- 1.1 Plant cold: Coolant temp below 200 °F.
- 1.2 Depressurized: Primary pressure below 725 psi.
- 1.3 Reactor shut down: Reactor power 0 %.
- 1.4 Reactor coolant pumps off: Coolant flow below 50 %.

**2 Steps**

**2.1 Start the reactor coolant pumps.**

- 2.1.1 Check Coolant temp reads below 200 °F.
- 2.1.2 Check Primary pressure reads below 725 psi.
- 2.1.3 Heatup, cooldown tab: check OFF is lit under RCP.
- 2.1.4 Startup tab: check CONTROL and SHUTDOWN both read 0 of 627.
- 2.1.5 Heatup, cooldown tab: press ON under RCP. Coolant flow then reads above 90 %.

**2.2 Withdraw the shutdown bank all the way out. The boron in the water keeps the reactor shut down.** (Startup tab)

- 2.2.1 If SCRAM reads SCRAMMED, press it once to reset it.
- 2.2.2 Press FAST under CONTROL, then WITHDRAW under SHUTDOWN once. The SHUTDOWN number then counts up. A second press stops the rods.
- 2.2.3 Wait for SHUTDOWN to read 615 or more of 627.

**2.3 Confirm the turbine is tripped (shut off from steam).** (Startup tab)

- 2.3.1 Check TRIP is lit. Do not press it.
- 2.3.2 If LOAD does not read 0, press UNLOAD.
- 2.3.3 Check Output reads 0 MW.

**2.4 Set auxiliary feed to AUTO so it holds the steam generator's water level.** (Startup tab)

- 2.4.1 Press AUTO under AUX FEED WATER, so it reads HOLDING or RUNNING.

**2.5 Confirm the steam dump is closed, so the heat stays in the plant.** (Heatup, cooldown tab)

- 2.5.1 Check CLOSE is lit under STEAM DUMP. If not, press it.
- 2.5.2 Check Steam dump reads 0 %.

**2.6 Open letdown, the way water leaves the plant, before rising pressure closes the other way out.** (Startup tab)

- 2.6.1 Press OPEN under LETDOWN.

**2.7 Turn on pressurizer spray before the heaters start raising pressure.** (Heatup, cooldown tab)

- 2.7.1 Press AUTO under SPRAY. Nothing else changes yet.

**2.8 Let the pumps heat the plant to 330 °F, then raise pressure to 665 psi.**

- 2.8.1 Heatup, cooldown tab: type 0 in HX SPLIT and press Enter, so RHR stops cooling the water.
- 2.8.2 Heatup, cooldown tab: press OFF under HEATER, unless it is already lit.
- 2.8.3 Leave the heaters off until Coolant temp reads 330 °F. With the heaters on sooner, the relief valve opens again and again.
- 2.8.4 Heatup, cooldown tab: press AUTO under HEATER.
- 2.8.5 Wait for Primary pressure to read 665 psi. Keep Subcooling (how far the water is below boiling) above 20 °F.

**2.9 Open the valve to the accumulators, the emergency water tanks, between 665 and 1615 psi.** (Heatup, cooldown tab)

- 2.9.1 Press OPEN beside ACCUMULATORS, so it reads ARMED and Water left 100 %.

**2.10 Let the pumps heat the plant to 542 °F.**

- 2.10.1 Subcooling first rises to about 115 °F. Wait for Subcooling to fall while Coolant temp rises.
- 2.10.2 Wait for Coolant temp to read 542 °F.
- 2.10.3 Do not move the rods or change BORON, so that the reactor stays shut down.

**2.11 Confirm water still leaves through letdown now that RHR has closed.**

- 2.11.1 Heatup, cooldown tab: check ISOLATE is lit under RHR.
- 2.11.2 Startup tab: check Letdown reads above 0 gpm.
- 2.11.3 Startup tab: if OPEN is not lit under LETDOWN, press OPEN.

**2.12 Set the steam dump to hold steam pressure at 1020 psi.** (Heatup, cooldown tab)

- 2.12.1 Check DUMP SETPOINT reads 1020 psi.
- 2.12.2 If DUMP SETPOINT does not read 1020 psi, type 1020 in it and press Enter.
- 2.12.3 Press AUTO under STEAM DUMP.

**2.13 Raise Primary pressure to normal operating pressure.**

- 2.13.1 Heatup, cooldown tab: check AUTO is lit under ECCS. If not, press AUTO.
- 2.13.2 Heatup, cooldown tab: type 2235 in SET PZR PRESSURE and press Enter.
- 2.13.3 Heatup, cooldown tab: check AUTO is lit under HEATER. If not, press AUTO.
- 2.13.4 Wait for Primary pressure to read above 2200 psi.
- 2.13.5 If TRIP BLOCKS on the Heatup, cooldown tab flashes, leave it alone. The plant has removed the blocks by itself, and that is what this pressure needs.

**2.14 Confirm the plant is in Mode 3, Hot Standby.**

- 2.14.1 Check Coolant temp reads 544 to 549 °F.
- 2.14.2 Check Primary pressure reads 2200 to 2270 psi.
- 2.14.3 If SET PZR PRESSURE on the Heatup, cooldown tab does not read 2235 psi, type 2235 in it and press Enter.
- 2.14.4 Check Steam to air reads 0 % and Steam pressure near 1020 psi.
- 2.14.5 Check Source range is steady and Startup rate reads −0.02 to +0.02.
- 2.14.6 Check CONTROL reads 0 and BORON reads HOLD.
- 2.14.7 Check Reactor power reads below 1 %.
- 2.14.8 Heatup, cooldown tab: check the accumulator reads ARMED and Water left 100 %.
- 2.14.9 If the accumulator reads ISOLATED, press OPEN beside ACCUMULATORS.
- 2.14.10 If Reactor power reads above 0 %, stop. Check CONTROL and BORON.

**3 If something goes wrong**

**3.1 If Shutdown rods are going in.** (In steps 2.3 to 2.14)

They have to stay out.

- 3.1.1 Startup tab: press WITHDRAW under SHUTDOWN once. They come back out by themselves.

**3.2 If Shutdown rods are not all the way out.** (In steps 2.3 to 2.14)

- 3.2.1 Startup tab: press WITHDRAW under SHUTDOWN once. They go out by themselves.

**3.3 If Subcooling is under 5 °F.** (In steps 2.8 to 2.14)

The water is about to boil, or already boiling. Primary pressure is too low for water this hot. The heaters raise it.

- 3.3.1 Heatup, cooldown tab: press AUTO under HEATER.
- 3.3.2 Leave Heaters in AUTO and wait for Subcooling to pass 20 °F.

**3.4 If Primary pressure is above 1615 psi and Accumulator still reads ISOLATED.** (In steps 2.9 and 2.10)

The tanks add water by themselves if the plant loses pressure. They cannot do it while their valve is shut.

- 3.4.1 Heatup, cooldown tab: press OPEN beside ACCUMULATORS now.

**3.5 If the heaters are on too early.** (In steps 2.1 to 2.8)

Coolant temp is still under 330 °F. If the heaters raise Primary pressure to 425 psi now, the relief valve opens again and again.

- 3.5.1 Heatup, cooldown tab: press OFF under HEATER.

**3.6 If the heaters are not in AUTO.** (In steps 2.8 to 2.10)

The water keeps warming but Primary pressure does not rise with it, so the water gets closer to boiling.

- 3.6.1 Heatup, cooldown tab: press AUTO under HEATER.

**3.7 If the alarm "Condenser Hotwell Level High" is on from the start.**

- 3.7.1 Leave it, because the condenser still holds extra water from the steam dumped in the last cooldown.

**3.8 If the alarms "Low Coolant Temperature", "Pressurizer Pressure Low", "Pressurizer Pressure Very Low" or "Turbine Trip / Low Steam Demand" come on at 350 °F.** (In steps 2.8 to 2.10)

- 3.8.1 Leave them, because the plant enters Mode 3, Hot Standby. It is not at its normal temperature and pressure yet, and the turbine is off.

**3.9 If the alarm "Accumulators Still Lined Up — RCS Below Their Isolation Pressure" comes on when the valve opens.** (In steps 2.9 and 2.10)

- 3.9.1 Leave it, because Primary pressure is still under 1615 psi. It goes out by itself above that, in step 2.10.

**3.10 If the alarm "Pressurizer Level Above Program" comes on near 400 °F.** (In steps 2.10 to 2.13)

- 3.10.1 Leave it, because water takes up more room as it warms, so the level rises. Leave it alone while Subcooling stays high: level control lets the extra water out, and the alarm goes out by itself, in step 2.13 at the latest. This holds only while Pressurizer level reads below 75 %.

**3.11 If the alarms "Pressurizer Pressure Low", "Pressurizer Pressure Very Low" or "Turbine Trip / Low Steam Demand" are on since step 2.8.** (In steps 2.11 to 2.13)

- 3.11.1 Leave them, because Primary pressure is not at its normal value until step 2.13, and the turbine is off.

**3.12 If the alarm "Turbine Trip / Low Steam Demand" is on since step 2.8.** (In step 2.14)

- 3.12.1 Leave it, because the turbine is off on purpose.

The plant is in Mode 3, Hot Standby: hot, at pressure, with the reactor shut down. The control bank never moved. Boron is still near 938 ppm, the amount a cold plant needs. "Start the reactor" begins by lowering it.
